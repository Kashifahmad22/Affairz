"""Template: assemble one paper's import file. Copy next to daily_common.py and the part files, edit, run `python3 -I build_<paper>.py`."""
from daily_common import write
from part1 import ITEMS1          # rename to the real part modules (hindu_part1 ...)

items = ITEMS1
def h(prefix):                    # find a headline by its start, so the brief can refer to articles
    for item in items:
        if item["headlineEn"].startswith(prefix): return item["headlineEn"]
    raise KeyError(prefix)

edition = {
  "date": "2026-12-18", "editionLabel": "Delhi edition",
  "snapshot": [ {"line": "One crisp line.", "paper": "GS-II Polity", "headline": h("Our own headline")} ],            # exactly 5
  "staticLinks": [ {"topic": "...", "headline": h("Our own"), "staticConcepts": ["..."], "pyqAngle": "Likely framing: ..."} ],  # 3-4
  "examTraps": [ {"trap": "...", "correct": "..."} ],                                                                          # 1-3
  "mains": [ {"marks": 8, "words": 125, "paper": "GS-V/VI Uttar Pradesh", "questionEn": "...",
              "modelStructure": {"introduction": "...", "corePoints": ["...", "...", "..."], "upContextAndData": "...", "conclusion": "..."}},
             {"marks": 12, "words": 200, "paper": "GS-II Polity", "questionEn": "...", "modelStructure": {"introduction": "...", "corePoints": ["..."], "upContextAndData": "...", "conclusion": "..."}} ],
  "recall": {"fillBlanks": [ {"statement": "A fact with ____ blank.", "answer": "..."} ],                                         # 5
             "matchPairs": [ {"left": "...", "right": "..."} ]},                                                                 # 4
}
write("2026-12-18.the-hindu.import.json", "The Hindu", edition, items)
print(len(items), "articles;", sum(len(i["practiceQuestions"]) for i in items), "questions")
