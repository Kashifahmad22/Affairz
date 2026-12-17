"""Intelligence layer, step 1: tag every previous-year question (subject, current-affairs level and type) with an AI provider, then
aggregate the tags into a pattern profile of how the commission asks current affairs.

Tags are AI drafts for a person to review; they never change an import file. The profile holds aggregates only, no question text."""
from __future__ import annotations

import hashlib
from collections import Counter
from datetime import datetime, timezone

from ..ai.base import SUBJECTS, AiOutputError, AiProvider, check_question_tag

LEVEL_LABELS = {0: "static", 1: "static concept with a news hook", 2: "pure current event"}


def content_hash(item: dict) -> str:
    options = "|".join((o.get("textEn") or "") for o in item.get("options") or [])
    return hashlib.sha256(f"{(item.get('questionEn') or '').strip()}||{options}".encode("utf-8")).hexdigest()[:24]


def tag_document(doc: dict, provider: AiProvider, cache: dict[str, dict] | None = None, limit: int | None = None, progress=None) -> dict:
    """Classify each question of one import document. `cache` maps content hash to an earlier good tag so reruns cost nothing."""
    cache = cache if cache is not None else {}
    paper = doc["paper"]
    held_on = paper["heldOn"]
    tags: list[dict] = []
    items = doc["items"][:limit] if limit else doc["items"]
    for index, item in enumerate(items):
        key = content_hash(item)
        base = {"questionNumber": item["questionNumber"], "format": item["format"], "contentHash": key}
        if key in cache:
            tags.append({**base, **cache[key]})
        else:
            question = {"questionNumber": item["questionNumber"], "format": item["format"], "questionEn": item.get("questionEn", ""),
                        "options": [{"label": o["label"], "textEn": o.get("textEn", "")} for o in item.get("options") or []]}
            try:
                tag = check_question_tag(provider.classify_question(question, held_on, list(SUBJECTS)))
            except AiOutputError as error:  # a bad answer is recorded for review, never repaired; provider/network errors stop the run
                tags.append({**base, "error": str(error)})
                tag = None
            if tag is not None:
                cache[key] = tag
                tags.append({**base, **tag})
        if progress:
            progress(index + 1, len(items))
    meta = {"year": paper["year"], "stage": paper["stage"], "paperCode": paper["paperCode"], "heldOn": held_on, "answerKeyKind": paper.get("answerKeyKind", "NONE"),
            "tagMethod": "AI-draft", "reviewed": False, "provider": getattr(provider, "name", "unknown"), "taggedAt": datetime.now(timezone.utc).isoformat(timespec="seconds")}
    return {"meta": meta, "tags": tags}


def build_profile(results: list[dict]) -> dict:
    """Aggregate tagged papers. Counts only; questions that could not be tagged are counted separately."""
    total = errors = current = 0
    by_year: dict[str, dict] = {}
    levels, by_type, by_format, by_subject, subject_totals = Counter(), Counter(), Counter(), Counter(), Counter()
    for result in results:
        year = str(result["meta"]["year"])
        row = by_year.setdefault(year, {"total": 0, "currentAffairs": 0, "pureEvents": 0})
        for tag in result["tags"]:
            if "error" in tag:
                errors += 1
                continue
            total += 1
            row["total"] += 1
            level = tag["currentAffairsLevel"]
            levels[level] += 1
            subject_totals[tag["subject"]] += 1
            if level >= 1:
                current += 1
                row["currentAffairs"] += 1
                by_type[tag["caType"]] += 1
                by_format[tag["format"]] += 1
                by_subject[tag["subject"]] += 1
                if level == 2:
                    row["pureEvents"] += 1
    return {"total": total, "currentAffairsTotal": current, "untagged": errors, "levels": {str(k): v for k, v in sorted(levels.items())},
            "byYear": dict(sorted(by_year.items())), "caByType": dict(by_type.most_common()), "caByFormat": dict(by_format.most_common()),
            "caBySubject": dict(by_subject.most_common()), "subjectTotals": dict(subject_totals.most_common())}


def _pct(part: int, whole: int) -> str:
    return f"{100 * part / whole:.0f}%" if whole else "n/a"


def render_profile_markdown(profile: dict) -> str:
    total, current = profile["total"], profile["currentAffairsTotal"]
    lines = ["# Current-affairs pattern profile (PYQ)", "",
             "Aggregates from AI-draft tags (`tagMethod=AI-draft`, `reviewed=false` until a person confirms). No question text appears here.", "",
             f"Questions tagged: {total} (could not tag: {profile['untagged']}).", "",
             f"**Current-affairs share:** {current} of {total} ({_pct(current, total)}).", "", "## By level", "", "| Level | Meaning | Count | Share |", "|---|---|---|---|"]
    for level, count in profile["levels"].items():
        lines.append(f"| {level} | {LEVEL_LABELS[int(level)]} | {count} | {_pct(count, total)} |")
    lines += ["", "## By year", "", "| Year | Questions | Current affairs | Share | Pure events |", "|---|---|---|---|---|"]
    for year, row in profile["byYear"].items():
        lines.append(f"| {year} | {row['total']} | {row['currentAffairs']} | {_pct(row['currentAffairs'], row['total'])} | {row['pureEvents']} |")
    for title, key in (("What kind of current-affairs item is asked", "caByType"), ("In which question format current affairs is asked", "caByFormat"), ("Which subjects carry the current affairs", "caBySubject")):
        lines += ["", f"## {title}", "", "| Value | Count | Share of current affairs |", "|---|---|---|"]
        for value, count in profile[key].items():
            lines.append(f"| {value} | {count} | {_pct(count, current)} |")
    return "\n".join(lines) + "\n"
