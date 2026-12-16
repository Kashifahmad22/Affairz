from dataclasses import dataclass, field
from datetime import timedelta
from typing import Literal

from .bm25 import Bm25Index
from .common import CUTOFFS, K1, B, MIN_CANDIDATES, WINDOW_DAYS, RunResult, parse_when, question_text
from .metrics import precision_at_k, roc_auc
from .tokenize import tokens

TOP_N_SCORES = 5
MIN_SUBJECT_SHARE = 0.5

__doc__ = """Predictability backtest.

Definitions:
- Window: 365 days strictly before the earliest heldOn among year Y's questions of the stage (ruling R3).
- bm25 score: sum of the article's top 5 BM25 scores against earlier questions. This is length-biased
  towards longer articles (longer text matches more terms); the formula is plan-mandated and unchanged.
- Ties in score are broken by publishedAt descending, then id (neutral, deterministic) for both methods.
- coverage@10: share of year-Y questions judged related to at least one CANDIDATE article that are linked
  to a top-10 article. Questions whose only related articles fall outside the window are unreachable and are
  reported separately as relatedOutsideWindow; they do not lower coverage.
- frequency: candidatesWithSubject counts candidates whose subjects have history; below 50% a `note` is added.
"""


@dataclass
class BacktestResult:
    year: int
    stage: str
    method: str
    row: dict
    misses: list[dict] = field(default_factory=list)


def _untestable(year: int, stage: str, method: str, reason: str, candidates: int = 0, undated: int = 0) -> BacktestResult:
    row = {"year": year, "stage": stage, "status": "untestable", "reason": reason, "candidates": candidates}
    if undated:
        row["questionsWithoutDate"] = undated
    return BacktestResult(year, stage, method, row)


def run_backtest(export: dict, year: int, stage: str, method: Literal["bm25", "frequency"]) -> BacktestResult:
    questions = [q for q in export["questions"] if q["stage"] == stage]
    year_questions = [q for q in questions if q["year"] == year]
    # Hand-entered papers may have no heldOn; without it a question cannot anchor a window.
    target = [q for q in year_questions if q.get("heldOn")]
    undated = len(year_questions) - len(target)
    history = [q for q in questions if q["year"] < year]
    if not year_questions:
        return _untestable(year, stage, method, f"no {stage} questions for {year}")
    if not target:
        return _untestable(year, stage, method, f"no exam date recorded for {undated} question(s)", undated=undated)
    # Ruling R3: the earliest heldOn among that year's questions of this stage anchors the window.
    held_on = min(parse_when(q["heldOn"]) for q in target)
    start = held_on - timedelta(days=WINDOW_DAYS)
    candidates = [a for a in export["articles"] if start <= parse_when(a["publishedAt"]) < held_on]
    if len(candidates) < MIN_CANDIDATES:
        return _untestable(year, stage, method, f"only {len(candidates)} editorials before the exam", len(candidates), undated)
    if not history:
        return _untestable(year, stage, method, f"no {stage} questions before {year} to learn from", len(candidates), undated)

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
    published = {a["id"]: parse_when(a["publishedAt"]).timestamp() for a in candidates}
    ranked = sorted(scores, key=lambda aid: (-scores[aid], -published[aid], aid))
    row: dict = {"year": year, "stage": stage, "status": "ok", "candidates": len(candidates), "positives": len(positives)}
    if undated:
        row["questionsWithoutDate"] = undated
    for k in CUTOFFS:
        row[f"precision@{k}"] = precision_at_k(ranked, positives, k)
    reachable = set().union(*(links[aid] for aid in positives)) if positives else set()
    all_related = set().union(*links.values()) if links else set()
    row["relatedOutsideWindow"] = len(all_related - reachable)
    covered = set().union(*(links[aid] for aid in ranked[:10] if aid in positives)) if positives else set()
    row["coverage@10"] = len(covered) / len(reachable) if reachable else None
    if method == "frequency":
        with_subject = sum(1 for a in candidates if any(sid in years_by_subject for sid in a.get("subjectIds", [])))
        row["candidatesWithSubject"] = with_subject
        if with_subject < MIN_SUBJECT_SHARE * len(candidates):
            row["note"] = f"only {with_subject} of {len(candidates)} candidates have a subject with history; frequency scores are mostly ties"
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
