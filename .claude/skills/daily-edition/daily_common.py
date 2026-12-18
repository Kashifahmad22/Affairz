"""Helpers to assemble a daily newspaper import document (own-wording notes only; never newspaper text)."""
import json

TZ_PUB = "T00:00:00Z"
FORMATS = {"S": "SINGLE_CORRECT", "M": "MULTIPLE_STATEMENTS", "A": "ASSERTION_REASON", "T": "MATCH_FOLLOWING", "C": "CHRONOLOGY"}


def q(fmt, question, options, correct, why):
    """options: list of 4 strings (labels A-D assigned); correct: 'A'..'D'."""
    labels = "ABCDE"
    return {
        "format": FORMATS[fmt],
        "questionEn": question,
        "options": [{"label": labels[i], "textEn": text} for i, text in enumerate(options)],
        "correctLabel": correct,
        "explanationEn": why,
    }


def mk_article(paper_name, paper_url, edition_date, retrieved_at, headline, page, summary, content, facts, subjects, ca_type, kind, questions, section=None):
    src = f"Source: {paper_name}, Delhi edition, {edition_label_date(edition_date)}, p. {page}" + (f" ({section})" if section else "") + "."
    formats = []
    for question in questions:
        if question["format"] not in formats:
            formats.append(question["format"])
    return {
        "headlineEn": headline,
        "summaryEn": summary,
        "contentEn": content.strip() + "\n\n" + src,
        "importantFacts": facts,
        "contentKind": kind,
        "originalUrl": paper_url,
        "publishedAt": edition_date + TZ_PUB,
        "retrievedAt": retrieved_at,
        "suggestedSubjects": subjects,
        "caType": ca_type,
        "likelyFormats": formats[:3],
        "practiceQuestions": questions,
        "aiDrafted": True,
    }


def edition_label_date(iso):
    months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    y, m, d = iso.split("-")
    return f"{int(d)} {months[int(m) - 1]} {y}"


def balance(items, seed):
    """Deterministically rotate single-correct options so the answer key is not skewed to A/B.
    Skips ordered options (numbers, years, Article numbers) and statement-combination options."""
    import random, re
    rng = random.Random(seed)
    for item in items:
        for question in item["practiceQuestions"]:
            if question["format"] != "SINGLE_CORRECT":
                continue
            texts = [o["textEn"] for o in question["options"]]
            if sum(bool(re.match(r"^(article |section )?[\d$]", t.lower())) for t in texts) >= 3:
                continue
            old = "ABCDE".index(question["correctLabel"])
            order = list(range(len(texts)))
            rng.shuffle(order)
            question["options"] = [{"label": "ABCDE"[i], "textEn": texts[j]} for i, j in enumerate(order)]
            question["correctLabel"] = "ABCDE"[order.index(old)]
    return items


def write(path, source_name, edition, items):
    balance(items, source_name)
    doc = {"formatVersion": 1, "kind": "ARTICLE", "toolVersion": "daily-edition-1", "source": {"name": source_name}, "edition": edition, "items": items}
    with open(path, "w", encoding="utf-8") as handle:
        json.dump(doc, handle, indent=2, ensure_ascii=False)
        handle.write("\n")
    return doc
