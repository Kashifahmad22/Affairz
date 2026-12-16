from dataclasses import dataclass, field
from datetime import timedelta
from typing import Literal

from .bm25 import Bm25Index
from .common import CUTOFFS, K1, B, MIN_CANDIDATES, WINDOW_DAYS, RunResult, parse_when, question_text
from .metrics import precision_at_k, roc_auc
from .tokenize import tokens

TOP_N_SCORES = 5


@dataclass
class BacktestResult:
    year: int
    stage: str
    method: str
    row: dict
    misses: list[dict] = field(default_factory=list)


def _untestable(year: int, stage: str, method: str, reason: str, candidates: int = 0) -> BacktestResult:
    return BacktestResult(year, stage, method, {"year": year, "stage": stage, "status": "untestable", "reason": reason, "candidates": candidates})


def run_backtest(export: dict, year: int, stage: str, method: Literal["bm25", "frequency"]) -> BacktestResult:
    questions = [q for q in export["questions"] if q["stage"] == stage]
    target = [q for q in questions if q["year"] == year]
    history = [q for q in questions if q["year"] < year]
    if not target:
        return _untestable(year, stage, method, f"no {stage} questions for {year}")
    # Ruling R3: the earliest heldOn among that year's questions of this stage anchors the window.
    held_on = min(parse_when(q["heldOn"]) for q in target)
    start = held_on - timedelta(days=WINDOW_DAYS)
    candidates = [a for a in export["articles"] if start <= parse_when(a["publishedAt"]) < held_on]
    if len(candidates) < MIN_CANDIDATES:
        return _untestable(year, stage, method, f"only {len(candidates)} editorials before the exam", len(candidates))
    if not history:
        return _untestable(year, stage, method, f"no {stage} questions before {year} to learn from", len(candidates))

    if method == "bm25":
        index = Bm25Index({q["id"]: question_text(q) for q in history}, K1, B)
        scores = {}
        for a in candidates:
            terms = tokens(a["text"])
            top = sorted((index.score(terms, q["id"]) for q in history), reverse=True)[:TOP_N_SCORES]
            scores[a["id"]] = sum(top)
    else:
        years_by_subject: dict[str, set[int]] = {}
        for q in history:
            if q.get("subjectId"):
                years_by_subject.setdefault(q["subjectId"], set()).add(q["year"])
        scores = {}
        for a in candidates:
            seen: set[int] = set()
            for sid in a.get("subjectIds", []):
                seen |= years_by_subject.get(sid, set())
            scores[a["id"]] = float(len(seen))

    target_ids = {q["id"] for q in target}
    candidate_ids = {a["id"] for a in candidates}
    links: dict[str, set[str]] = {}
    for j in export["judgments"]:
        if j["label"] != "NOT_RELATED" and j["pyqQuestionId"] in target_ids:
            links.setdefault(j["currentAffairId"], set()).add(j["pyqQuestionId"])
    positives = {aid for aid in links if aid in candidate_ids}
    ranked = [aid for aid, _ in sorted(scores.items(), key=lambda item: (-item[1], item[0]))]
    row: dict = {"year": year, "stage": stage, "status": "ok", "candidates": len(candidates), "positives": len(positives)}
    for k in CUTOFFS:
        row[f"precision@{k}"] = precision_at_k(ranked, positives, k)
    related_questions = set().union(*links.values()) if links else set()
    top10 = set(ranked[:10])
    covered = set().union(*(links[aid] for aid in top10 if aid in links)) if links else set()
    row["coverage@10"] = len(covered) / len(related_questions) if related_questions else None
    row["auc"] = roc_auc([scores[aid] for aid in ranked], [aid in positives for aid in ranked])
    row = {k: v for k, v in row.items() if v is not None}
    misses = [
        {"year": year, "stage": stage, "currentAffairId": aid, "rank": ranked.index(aid) + 1, "score": round(scores[aid], 6)}
        for aid in sorted(positives) if ranked.index(aid) >= 10
    ]
    return BacktestResult(year, stage, method, row, misses)


def combine(results: list[BacktestResult], stage: str, method: str, export: dict) -> RunResult:
    summary = {"articles": len(export["articles"]), "questions": len(export["questions"]), "judgments": len(export["judgments"])}
    params = {"stage": stage, "years": [r.year for r in results], "windowDays": WINDOW_DAYS, "minCandidates": MIN_CANDIDATES, "cutoffs": list(CUTOFFS)}
    if method == "bm25":
        params.update({"k1": K1, "b": B, "topScores": TOP_N_SCORES})
    return RunResult("BACKTEST", method, params, summary, {"years": [r.row for r in results]}, [m for r in results for m in r.misses])
