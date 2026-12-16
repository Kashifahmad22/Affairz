import math

from affairz_tools.evaluation.bm25 import Bm25Index
from affairz_tools.evaluation.metrics import ndcg_at_k, precision_at_k, recall_at_k, reciprocal_rank, roc_auc
from affairz_tools.evaluation.tokenize import tokens


def test_recall_rr_precision():
    assert recall_at_k(["a", "b", "c"], {"c", "d"}, 2) == 0.0
    assert recall_at_k(["a", "b", "c"], {"c", "d"}, 3) == 0.5
    assert reciprocal_rank(["x", "y"], {"y"}) == 0.5
    assert reciprocal_rank(["x"], {"y"}) == 0.0
    assert precision_at_k(["a", "b", "c", "d"], {"a", "c"}, 4) == 0.5


def test_ndcg():
    assert ndcg_at_k(["a", "b"], {"a": 3, "b": 1}, 10) == 1.0
    expected = (1 / math.log2(2) + 3 / math.log2(3)) / (3 + 1 / math.log2(3))
    assert math.isclose(ndcg_at_k(["b", "a"], {"a": 3, "b": 1}, 10), expected)
    assert ndcg_at_k(["z"], {"a": 3}, 10) == 0.0


def test_roc_auc():
    assert roc_auc([0.9, 0.1], [True, False]) == 1.0
    assert roc_auc([0.1, 0.9], [True, False]) == 0.0
    assert roc_auc([1, 1], [True, False]) == 0.5
    assert roc_auc([1, 1], [True, True]) is None
    assert roc_auc([1, 2], [False, False]) is None


def test_tokens_keep_devanagari_and_drop_stopwords():
    assert tokens("The Synthetic RIVER-basin, और नदी बेसिन!") == ["synthetic", "river", "basin", "नदी", "बेसिन"]


def test_bm25_rank_order_and_tie_break():
    index = Bm25Index({"b": "zzz", "a": "zzz", "c": "quokka habitat quokka"})
    ranked = index.rank("quokka")
    assert ranked[0][0] == "c"
    assert [r[0] for r in index.rank("nothing")] == ["a", "b", "c"]


def test_ndcg_ideal_longer_than_k():
    gains = {"a": 3, "b": 3, "c": 3}
    expected = (3 + 3 / math.log2(3)) / (3 + 3 / math.log2(3))
    assert math.isclose(ndcg_at_k(["a", "b"], gains, 2), expected)
    assert ndcg_at_k(["c", "x"], gains, 2) < 1.0


def test_bm25_numeric_score():
    # d1 = "alpha beta", d2 = "beta gamma delta": N=2, n(alpha)=1, avgdl=2.5
    index = Bm25Index({"d1": "alpha beta", "d2": "beta gamma delta"})
    idf = math.log(1 + (2 - 1 + 0.5) / (1 + 0.5))
    expected = idf * 1 * 2.5 / (1 + 1.5 * (1 - 0.75 + 0.75 * (2 / 2.5)))
    score = dict(index.rank("alpha"))["d1"]
    assert math.isclose(score, expected)
    assert round(score, 4) == 0.7617  # hand-computed: 0.693147*2.5/2.275
