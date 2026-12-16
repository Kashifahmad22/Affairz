from .bm25 import Bm25Index
from .common import K1, B, RunResult, question_text
from .metrics import GAINS, ndcg_at_k, recall_at_k, reciprocal_rank


def run_linking(export: dict) -> RunResult:
    questions = {q["id"]: q for q in export["questions"]}
    articles = {a["id"]: a for a in export["articles"]}
    index = Bm25Index({qid: question_text(q) for qid, q in questions.items()}, K1, B)
    labels: dict[str, dict[str, str]] = {}
    for j in export["judgments"]:
        if j["label"] in GAINS and j["currentAffairId"] in articles and j["pyqQuestionId"] in questions:
            labels.setdefault(j["currentAffairId"], {})[j["pyqQuestionId"]] = j["label"]
    sums = {"recall@5": 0.0, "recall@10": 0.0, "mrr": 0.0, "ndcg@10": 0.0}
    misses: list[dict] = []
    for article_id in sorted(labels):
        ranking = index.rank(articles[article_id]["text"])
        ranked = [qid for qid, _ in ranking]
        rank_of = {qid: (pos, score) for pos, (qid, score) in enumerate(ranking, start=1)}
        relevant = set(labels[article_id])
        gains = {qid: GAINS[label] for qid, label in labels[article_id].items()}
        sums["recall@5"] += recall_at_k(ranked, relevant, 5)
        sums["recall@10"] += recall_at_k(ranked, relevant, 10)
        sums["mrr"] += reciprocal_rank(ranked, relevant)
        sums["ndcg@10"] += ndcg_at_k(ranked, gains, 10)
        for qid in sorted(relevant):
            pos, score = rank_of[qid]
            if pos > 10:
                misses.append({"currentAffairId": article_id, "pyqQuestionId": qid, "label": labels[article_id][qid], "rank": pos, "score": round(score, 6)})
    n = len(labels)
    # With no judged articles there is nothing to score: omit the metric keys rather than report 0.0.
    metrics = {key: value / n for key, value in sums.items()} if n else {}
    metrics["articles_evaluated"] = n
    summary = {"articles": len(articles), "questions": len(questions), "judgments": len(export["judgments"]), "articlesEvaluated": n}
    return RunResult("LINKING", "bm25", {"k1": K1, "b": B, "cutoffs": [5, 10]}, summary, metrics, misses)
