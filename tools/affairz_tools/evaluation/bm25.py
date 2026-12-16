import math
from collections import Counter

from .tokenize import tokens


class Bm25Index:
    def __init__(self, docs: dict[str, str], k1: float = 1.5, b: float = 0.75):
        self.k1, self.b = k1, b
        self._tf = {doc_id: Counter(tokens(text)) for doc_id, text in docs.items()}
        self._len = {doc_id: sum(tf.values()) for doc_id, tf in self._tf.items()}
        self._n = len(docs)
        self._avg = (sum(self._len.values()) / self._n) if self._n else 0.0
        df: Counter = Counter()
        for tf in self._tf.values():
            df.update(tf.keys())
        self._idf = {t: math.log(1 + (self._n - c + 0.5) / (c + 0.5)) for t, c in df.items()}

    def score(self, query_terms: list[str], doc_id: str) -> float:
        tf, length = self._tf[doc_id], self._len[doc_id]
        norm = self.k1 * (1 - self.b + self.b * (length / self._avg if self._avg else 0.0))
        total = 0.0
        for term in set(query_terms):
            f = tf.get(term, 0)
            if f:
                total += self._idf[term] * f * (self.k1 + 1) / (f + norm)
        return total

    def rank(self, query: str) -> list[tuple[str, float]]:
        terms = tokens(query)
        scored = [(doc_id, self.score(terms, doc_id)) for doc_id in self._tf]
        return sorted(scored, key=lambda item: (-item[1], item[0]))
