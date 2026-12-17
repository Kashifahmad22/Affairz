"""A self-contained review page for answer keys read from a commission key scan.

Each scan page is shown next to the questions found on it, with the reader's guess and any comparison keys as hints, so a
person can confirm every answer against the page itself. The page is one local HTML file (images embedded, nothing fetched);
answers are exported as a key CSV (question_number,answer,note). The image on the page is the authority, never the guess."""
from __future__ import annotations

import base64
import csv
import html
import json
from dataclasses import dataclass, field
from pathlib import Path

LETTERS = "ABCD"


@dataclass
class ReviewQuestion:
    number: int
    page: int
    answer: str = ""
    status: str = ""  # confident | one-column | blank
    stem: str = ""
    note: str = ""
    compare: dict[str, str] = field(default_factory=dict)


def _read_key(path: Path) -> dict[int, str]:
    answers: dict[int, str] = {}
    with Path(path).open(encoding="utf-8", newline="") as handle:
        for row in csv.DictReader(handle):
            try:
                answers[int(row["question_number"])] = (row.get("answer") or "").strip().upper()
            except (KeyError, ValueError):
                continue
    return answers


def load_review_questions(key: Path, sidecar: Path, compare: dict[str, Path], total: int = 150) -> tuple[list[ReviewQuestion], list[int]]:
    """Questions found by the reader (with their page) and the numbers it did not find."""
    answers = _read_key(key)
    others = {label: _read_key(path) for label, path in compare.items()}
    known = json.loads(Path(sidecar).read_text(encoding="utf-8"))["questions"]
    questions = []
    for number in sorted(int(n) for n in known):
        item = known[str(number)]
        questions.append(ReviewQuestion(number=number, page=int(item["page"]), answer=answers.get(number, ""), status=item.get("status", ""), stem=item.get("stem", ""),
                                        compare={label: values[number] for label, values in others.items() if values.get(number)}))
    missing = [n for n in range(1, total + 1) if n not in {x.number for x in questions}]
    return questions, missing


def _pages_for_missing(number: int, questions: list[ReviewQuestion]) -> list[int]:
    before = [x for x in questions if x.number < number]
    after = [x for x in questions if x.number > number]
    pages = []
    if before:
        pages.append(max(before, key=lambda x: x.number).page)
    if after:
        pages.append(min(after, key=lambda x: x.number).page)
    return sorted(set(pages))


def _row(q: ReviewQuestion, group: str, label_hint: list[str]) -> str:
    esc = html.escape
    radios = "".join(f'<label class="opt"><input type="radio" name="{group}" value="{letter}" data-q="{q.number}">{letter}</label>' for letter in LETTERS)
    radios += f'<label class="opt unk"><input type="radio" name="{group}" value="" data-q="{q.number}">?</label>'
    hints = []
    if q.answer:
        hints.append(f'<span class="hint guess">Reader: {esc(q.answer)} ({esc(q.status or "guess")})</span>')
    hints += [f'<span class="hint">{esc(label)}: {esc(value)}</span>' for label, value in q.compare.items()]
    return (f'<div class="row s-{esc(q.status or "none")}" data-q="{q.number}" data-status="{esc(q.status)}" data-guess="{esc(q.answer)}">'
            f'<div class="rh"><b>Q{q.number}</b><span class="badge">{esc(q.status or "not found by reader")}</span>{"".join(hints)}</div>'
            f'<div class="stem">{esc(q.stem[:140])}</div><div class="opts">{radios}</div></div>')


_CSS = """body{font:15px system-ui,sans-serif;margin:0;background:#f4f6f5;color:#1a2029}header{position:sticky;top:0;z-index:5;background:#1a2029;color:#fff;padding:10px 16px}
header h1{font-size:16px;margin:0 0 6px}header .bar{display:flex;gap:12px;align-items:center;flex-wrap:wrap;font-size:13px}button{cursor:pointer}
section.pg{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(320px,1fr);gap:16px;padding:16px;border-bottom:2px solid #d8dedb}
.imgwrap{position:sticky;top:64px;align-self:start;max-height:calc(100vh - 80px);overflow:auto;background:#fff;border:1px solid #cfd6d2}
.imgwrap img{width:100%;display:block;cursor:zoom-in}.imgwrap img.zoom{width:200%;cursor:zoom-out}
.row{background:#fff;border:1px solid #d8dedb;border-radius:10px;padding:8px 10px;margin-bottom:8px}.row.done{border-color:#2f7d5b;background:#f0f8f3}
.rh{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.badge{font-size:11px;background:#e8ecea;border-radius:99px;padding:1px 8px}
.s-confident .badge{background:#cfe9da}.s-one-column .badge,.s-blank .badge,.s-none .badge{background:#fbe3c8}
.hint{font-size:12px;color:#55606a}.hint.guess{color:#b4531f;font-weight:600}.stem{font-size:12px;color:#55606a;margin:4px 0}
.opts{display:flex;gap:10px}.opt{display:flex;gap:4px;align-items:center;padding:4px 10px;border:1px solid #cfd6d2;border-radius:99px}
textarea{width:100%;height:160px;font:12px monospace}details{margin:16px}"""

_JS = """
const KEY='affairz-key-review:'+document.title, TOTAL=%TOTAL%;
const saved=JSON.parse(localStorage.getItem(KEY)||'{}');
const rows=[...document.querySelectorAll('.row')];
function numbers(){return [...new Set(rows.map(r=>r.dataset.q))].map(Number).sort((a,b)=>a-b)}
function choiceFor(q){ if(q in saved) return saved[q]; const r=rows.find(r=>r.dataset.q==q); return r&&r.dataset.status==='confident'?r.dataset.guess:null }
function render(){
  rows.forEach(r=>{const c=choiceFor(r.dataset.q); r.classList.toggle('done',c!==null);
    r.querySelectorAll('input').forEach(i=>i.checked=(c!==null&&i.value===c))});
  const lines=['question_number,answer,note']; let answered=0, owner=0;
  for(let n=1;n<=TOTAL;n++){const c=choiceFor(n); const a=c||''; if(a) answered++;
    const note = (n in saved) ? (a?'checked against the page image by the reviewer':'reviewer could not read the answer') : (a?'both columns agreed (reader), not individually checked':'');
    if(n in saved) owner++; lines.push([n,a,note?'"'+note+'"':''].join(','))}
  document.getElementById('out').value=lines.join('\\n');
  document.getElementById('count').textContent=answered+' of '+TOTAL+' answered · '+owner+' checked by you · '+numbers().filter(n=>choiceFor(n)===null).length+' still to check';
}
document.addEventListener('change',e=>{if(e.target.matches('input[type=radio]')){saved[e.target.dataset.q]=e.target.value;localStorage.setItem(KEY,JSON.stringify(saved));render()}});
document.querySelectorAll('.imgwrap img').forEach(i=>i.addEventListener('click',()=>i.classList.toggle('zoom')));
document.getElementById('dl').addEventListener('click',()=>{const b=new Blob([document.getElementById('out').value],{type:'text/csv'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='reviewed_key.csv';a.click()});
document.getElementById('reset').addEventListener('click',()=>{if(confirm('Clear all your answers on this page?')){localStorage.removeItem(KEY);location.reload()}});
render();
"""


def build_review_html(title: str, pages: dict[int, bytes], questions: list[ReviewQuestion], missing: list[int], compare_labels: list[str], total: int = 150) -> str:
    esc = html.escape
    by_page: dict[int, list[tuple[ReviewQuestion, str]]] = {p: [] for p in pages}
    for question in sorted(questions, key=lambda x: x.number):
        by_page.setdefault(question.page, []).append((question, f"q{question.number}"))
    for number in missing:
        for page in _pages_for_missing(number, questions):
            placeholder = ReviewQuestion(number=number, page=page, status="", stem="Question number not found by the reader: read it off the page image")
            by_page.setdefault(page, []).append((placeholder, f"q{number}_{page}"))
    sections = []
    for page in sorted(by_page):
        picture = pages.get(page)
        img = f'<img alt="Key scan page {page}" src="data:image/jpeg;base64,{base64.b64encode(picture).decode()}">' if picture else "<p>No image</p>"
        items = sorted(by_page[page], key=lambda pair: pair[0].number)
        sections.append(f'<section class="pg" id="p{page}"><div class="imgwrap">{img}</div><div><h2>Page {page}</h2>{"".join(_row(q, group, compare_labels) for q, group in items)}</div></section>')
    # a number on two pages gets two row elements that share one answer; the first radio group keeps the plain name q<N>
    return (f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{esc(title)}</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>{_CSS}</style></head><body>'
            f'<header><h1>{esc(title)}</h1><div class="bar"><span id="count"></span><button id="dl">Download CSV</button><button id="reset">Clear my answers</button>'
            '<span>Rows marked <b>confident</b> are pre-filled (both columns agreed). For the rest, the picture is the authority: tick the boxed option, or ? if you cannot tell. Click a page to zoom.</span></div></header>'
            f'{"".join(sections)}<details open><summary>Your key as CSV (copy this, or use Download CSV)</summary><textarea id="out" readonly></textarea></details>'
            f'<script>{_JS.replace("%TOTAL%", str(total))}</script></body></html>')
