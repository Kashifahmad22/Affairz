"""Template for one batch of articles (copy to data/derived/daily/<paper>_partN.py). Own wording only; never paste newspaper text."""
from daily_common import q, mk_article

P, U = "The Hindu", "https://www.thehindu.com/"          # or "The Indian Express", "https://indianexpress.com/"
D, R = "2026-12-18", "2026-12-18T09:30:00Z"              # edition date, retrieval time
def art(*a, **k): return mk_article(P, U, D, R, *a, **k)

ITEMS1 = [
art("Our own headline", 8,                                # page number
    "Two-sentence summary in our own words.",
    """Context: ... (our notes: what happened, why it matters)

Mains angle: (1) ... (2) ... (3) ...

Static link: ... (Articles, Acts, years, bodies)""",
    ["Exact fact 1", "Exact fact 2", "Exact fact 3"],      # importantFacts (3-6)
    ["Indian Polity & Governance"],                       # subject names from the catalogue only
    "LAW_OR_BODY", "NEWS",                                # caType, contentKind (NEWS/EDITORIAL/EXPLAINER)
    [q("S", "Single-correct question?", ["Opt 1", "Opt 2", "Opt 3", "Opt 4"], "B", "One-line explanation."),
     q("M", "Consider the following statements:\n1. ...\n2. ...\nWhich is correct?", ["1 only", "2 only", "Both", "Neither"], "C", "Why."),
     # formats: S single, M multi-statement, A assertion-reason, T match, C chronology
    ]),
]
