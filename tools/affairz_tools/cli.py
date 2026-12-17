import csv
from datetime import datetime
import json
import subprocess
from pathlib import Path

import httpx
import typer

from .api_client import AffairzClient, ApiError
from .config import load_settings
from .csv_import import ANSWER_KEY_KINDS, CsvImportError, pyq_csv_to_document
from .hashing import sha256_file
from .ai.base import PYQ_FORMATS, TAG_SUBJECTS, AiOutputError, AiProviderError
from .ai.registry import get_provider
from .magazine.split import pdf_text, split_magazine
from .article.draft import build_article_document, build_article_item, now_iso, read_source_text
from .config import ConfigError
from .pdf.ocr import OcrUnavailable, PdfUnreadable, page_count, render_pages_png
from .pdf.text import HINDI_NOT_EXTRACTED, read_pages
from .pyq.answer_key import has_answer_entries, parse_answer_key_full
from .pyq.build import build_document, extract_with_ai
from .pyq.key_csv import KeyCsvError, coverage_error, parse_key_csv
from .pyq.parse import parse_mains, parse_prelims
from .evaluation.backtest import combine, run_backtest
from .evaluation.export import fetch_export
from .evaluation.linking import run_linking
from .schema import validate_document

MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # the API's express.json limit

app = typer.Typer(help="Affairz extraction, drafting and evaluation toolkit.", no_args_is_help=True, pretty_exceptions_show_locals=False)
pyq_app = typer.Typer(help="PYQ helpers.", no_args_is_help=True, pretty_exceptions_show_locals=False)
app.add_typer(pyq_app, name="pyq")
eval_app = typer.Typer(help="Linking and backtest evaluation.", no_args_is_help=True, pretty_exceptions_show_locals=False)
app.add_typer(eval_app, name="eval")


def _fail(message: str) -> "typer.Exit":
    typer.echo(message, err=True)
    return typer.Exit(1)


@app.command("import")
def import_cmd(file: Path = typer.Argument(..., exists=True, dir_okay=False)) -> None:
    """Validate an import document and upload it to the admin review queue."""
    try:
        raw = file.read_bytes()
        doc = json.loads(raw.decode("utf-8"))
    except (OSError, ValueError) as error:
        raise _fail(f"Cannot read {file}: {type(error).__name__}: {error}")
    errors = validate_document(doc)
    if errors:
        for error in errors:
            typer.echo(error, err=True)
        raise typer.Exit(1)
    if len(raw) > MAX_UPLOAD_BYTES:
        raise _fail(f"{file} is {len(raw)} bytes; the API accepts at most {MAX_UPLOAD_BYTES} bytes. Split the document.")
    try:
        result = AffairzClient(load_settings()).post_import(doc)
        batch_id, duplicates = result["batch"]["id"], result["flaggedDuplicates"]
    except ApiError as error:
        raise _fail(f"Upload failed: {error}")
    except httpx.HTTPError as error:
        raise _fail(f"Cannot reach the API: {type(error).__name__}")
    except (KeyError, TypeError):
        raise _fail("Upload failed: unexpected response shape from API")
    typer.echo(f"Batch: {batch_id}")
    typer.echo(f"Items: {len(doc['items'])}")
    typer.echo(f"Duplicates: {duplicates}")


@pyq_app.command("from-csv")
def from_csv(
    csv_file: Path = typer.Argument(..., exists=True, dir_okay=False),
    year: int = typer.Option(...),
    stage: str = typer.Option(..., help="PRELIMS or MAINS"),
    paper_code: str = typer.Option(...),
    held_on: str = typer.Option(..., help="YYYY-MM-DD"),
    answer_key_kind: str = typer.Option("NONE", help="PROVISIONAL, FINAL, UNOFFICIAL or NONE (required when the CSV has answers)"),
    out: Path = typer.Option(..., "-o", "--out"),
) -> None:
    """Convert a PYQ CSV to an import document."""
    kind, stage = answer_key_kind.upper(), stage.upper()
    if kind not in ANSWER_KEY_KINDS:
        raise _fail(f"--answer-key-kind must be one of {', '.join(ANSWER_KEY_KINDS)}")
    paper = {"year": year, "stage": stage, "paperCode": paper_code, "heldOn": held_on, "answerKeyKind": kind}
    try:
        doc = pyq_csv_to_document(csv_file, paper)
    except (CsvImportError, UnicodeDecodeError, csv.Error) as error:
        for line in getattr(error, "errors", [f"{csv_file}: {error}"]):
            typer.echo(line, err=True)
        raise typer.Exit(1)
    errors = validate_document(doc)
    if errors:
        for error in errors:
            typer.echo(error, err=True)
        raise typer.Exit(1)
    out.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    typer.echo(f"Wrote {len(doc['items'])} items to {out}")



@pyq_app.command("apply-tags")
def apply_tags_cmd(tags_file: Path = typer.Argument(..., exists=True, dir_okay=False, help="Output of `affairz pyq tag`")) -> None:
    """Save AI-draft tags onto the imported questions in the app (never publishes, never touches answers)."""
    try:
        doc = json.loads(tags_file.read_text(encoding="utf-8"))
        payload = {"meta": {k: doc["meta"][k] for k in ("year", "stage", "paperCode", "tagMethod")},
                   "tags": [{k: t[k] for k in ("questionNumber", "format", "subject", "currentAffairsLevel", "caType", "reason", "confidence") if t.get(k) is not None} for t in doc["tags"]]}
    except (OSError, ValueError, KeyError, TypeError) as error:
        raise _fail(f"Cannot read {tags_file}: {type(error).__name__}: {error}")
    try:
        result = AffairzClient(load_settings()).post_tags(payload)
    except ApiError as error:
        raise _fail(f"Upload failed: {error}")
    except httpx.HTTPError as error:
        raise _fail(f"Cannot reach the API: {type(error).__name__}")
    typer.echo(f"{result['paper']}: applied {result['applied']}, kept reviewed {result['skippedReviewed']}, not found {result['notFound']}, "
               f"subject set {result['subjectSet']}, subject kept {result['subjectKept']}, unknown subjects {result['subjectUnknown']}")


@pyq_app.command("read-key-boxes")
def read_key_boxes_cmd(
    scan: Path = typer.Argument(..., exists=True, dir_okay=False, help="Commission key-booklet scan (the correct option boxed in both columns)"),
    out: Path = typer.Option(..., "--out", help="Review CSV to write (question_number,answer,note); also writes <out>.questions.json"),
    series: str = typer.Option("", help="Booklet series label, recorded in the sidecar only"),
    english_column: str = typer.Option("auto", "--english-column", help="left, right or auto"),
    dpi: int = typer.Option(300, help="Render resolution; thresholds scale from 300"),
    workers: int = typer.Option(3, help="Pages read in parallel"),
) -> None:
    """Read the commission's boxed correct options from a key-booklet scan (a deliberate exception to 'never read marks').

    Only for commission key scans you supply. English and Hindi boxes must agree; disagreements, missing or
    multiple boxes leave the answer empty with a note. Always review the CSV.
    """
    from .pdf.ocr import OcrUnavailable
    from .pyq.key_boxes import read_key_boxes, write_outputs

    if english_column.lower() not in ("auto", "left", "right"):
        raise _fail("--english-column must be left, right or auto")
    try:
        rows, general = read_key_boxes(scan, dpi, english_column.lower(), workers, progress=lambda p, n: typer.echo(f"page {p}/{n}", err=True))
    except (OcrUnavailable, PdfUnreadable) as error:
        raise _fail(str(error))
    meta = {"scanSha256": sha256_file(scan), "series": series, "dpi": dpi, "notes": general}
    csv_path, sidecar = write_outputs(rows, out, meta)
    counts = {s: sum(1 for r in rows if r.status == s) for s in ("confident", "one-column", "blank")}
    typer.echo(f"Questions read: {len(rows)}; confident (both columns agree): {counts['confident']}; one column only: {counts['one-column']}; blank: {counts['blank']}")
    for note in general:
        typer.echo(f"WARNING: {note}", err=True)
    typer.echo(f"Wrote {csv_path} and {sidecar} - review every row before use")


@pyq_app.command("map-key")
def map_key_cmd(
    key_questions: Path = typer.Option(..., "--key-questions", exists=True, dir_okay=False, help="<key>.questions.json from read-key-boxes"),
    key: Path = typer.Option(..., "--key", exists=True, dir_okay=False, help="Key CSV (question_number,answer,note) of the key booklet"),
    import_json: Path = typer.Option(..., "--import", exists=True, dir_okay=False, help="Extracted import JSON of the target booklet"),
    out: Path = typer.Option(..., "--out", help="Mapped CSV in the import's question numbering"),
) -> None:
    """Carry a key from one booklet set to a differently ordered set of the same paper, by question and option text."""
    from .pyq.key_map import load_import_questions, load_key_answers, load_key_questions, map_key, write_mapped_csv

    rows = map_key(load_key_questions(key_questions), load_key_answers(key), load_import_questions(import_json))
    write_mapped_csv(rows, out)
    answered = sum(1 for r in rows if r.answer)
    typer.echo(f"Mapped {answered} of {len(rows)} questions; the rest are left empty with a note. Wrote {out} - review before use")


@pyq_app.command("key-review")
def key_review_cmd(
    scan: Path = typer.Argument(..., exists=True, dir_okay=False, help="The commission key scan the reader was run on"),
    key: Path = typer.Option(..., "--key", exists=True, dir_okay=False, help="Key CSV written by read-key-boxes"),
    key_questions: Path = typer.Option(..., "--key-questions", exists=True, dir_okay=False, help="<key>.questions.json written by read-key-boxes"),
    compare: list[str] = typer.Option([], "--compare", help="Another key CSV to show as a hint, as LABEL=path (e.g. PW=pw.csv). Repeatable"),
    title: str = typer.Option("Answer key review", help="Page title"),
    dpi: int = typer.Option(110, min=60, max=200, help="Page image resolution (higher is sharper and larger)"),
    out: Path = typer.Option(..., "--out", help="Review page to write (one self-contained HTML file)"),
) -> None:
    """Build a page for checking a read key against the scan, page by page. The picture is the authority; answers export as a key CSV."""
    import io

    from .pdf.ocr import OcrUnavailable, render_pages_png
    from .pyq.key_review import build_review_html, load_review_questions

    from PIL import Image

    compare_paths: dict[str, Path] = {}
    for spec in compare:
        label, _, raw = spec.partition("=")
        if not label or not raw or not Path(raw).is_file():
            raise _fail(f"--compare must be LABEL=path to an existing CSV, got {spec!r}")
        compare_paths[label] = Path(raw)
    questions, missing = load_review_questions(key, key_questions, compare_paths)
    pages: dict[int, bytes] = {}
    try:
        for number, png in render_pages_png(scan, dpi=dpi):
            buffer = io.BytesIO()
            Image.open(io.BytesIO(png)).convert("RGB").save(buffer, format="JPEG", quality=70)
            pages[number] = buffer.getvalue()
    except (OcrUnavailable, PdfUnreadable) as error:
        raise _fail(str(error))
    out.write_text(build_review_html(title, pages, questions, missing, list(compare_paths)), encoding="utf-8")
    typer.echo(f"Wrote {out} ({out.stat().st_size // 1024} KB): {len(pages)} pages, {len(questions)} questions found, {len(missing)} numbers to read off the page yourself")


@pyq_app.command("tag")
def tag_cmd(
    import_file: Path = typer.Argument(..., exists=True, dir_okay=False, help="Extracted PYQ import JSON"),
    out: Path = typer.Option(..., "-o", "--out", help="Tags file to write; an existing file is reused as a cache so reruns are free"),
    limit: int = typer.Option(0, "--limit", min=0, help="Tag only the first N questions (a cheap trial run)"),
) -> None:
    """Tag each question with an AI provider: subject, current-affairs level and type. Output is an AI draft for review."""
    import json

    from .pyq.tagging import tag_document

    doc = json.loads(import_file.read_text(encoding="utf-8"))
    if doc.get("kind") != "PYQ":
        raise _fail("This is not a PYQ import file")
    provider = _require_provider()
    cache: dict[str, dict] = {}
    if out.exists():
        for tag in json.loads(out.read_text(encoding="utf-8")).get("tags", []):
            if "error" not in tag and "contentHash" in tag:
                cache[tag["contentHash"]] = {k: tag[k] for k in ("subject", "currentAffairsLevel", "caType", "reason", "confidence")}
    try:
        result = tag_document(doc, provider, cache, limit or None, checkpoint=lambda partial: out.write_text(json.dumps(partial, ensure_ascii=False, indent=1), encoding="utf-8"), progress=lambda i, n: typer.echo(f"{i}/{n}", err=True) if i % 25 == 0 or i == n else None)
    except AiProviderError as error:
        raise _fail(f"AI provider error: {error}. Progress so far is saved in {out}; run the same command again to resume.")
    out.write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
    bad = sum(1 for t in result["tags"] if "error" in t)
    typer.echo(f"Tagged {len(result['tags']) - bad} questions ({bad} could not be tagged). Wrote {out}. AI draft: review before use.")


@pyq_app.command("profile")
def profile_cmd(
    tag_files: list[Path] = typer.Argument(..., exists=True, dir_okay=False, help="Tags files from `pyq tag`"),
    out: Path = typer.Option(..., "-o", "--out", help="Markdown report to write (aggregates only)"),
) -> None:
    """Aggregate tag files into the current-affairs pattern profile."""
    import json

    from .pyq.tagging import build_profile, render_profile_markdown

    profile = build_profile([json.loads(path.read_text(encoding="utf-8")) for path in tag_files])
    out.write_text(render_profile_markdown(profile), encoding="utf-8")
    out.with_suffix(".json").write_text(json.dumps(profile, ensure_ascii=False, indent=1), encoding="utf-8")
    typer.echo(f"Profile of {profile['total']} questions ({profile['currentAffairsTotal']} current affairs). Wrote {out}")


def _require_provider():
    try:
        provider = get_provider(load_settings())
    except (ConfigError, AiProviderError) as error:
        raise _fail(f"AI configuration error: {error}")
    if provider is None:
        raise _fail("AI_PROVIDER is none (the default). Set AI_PROVIDER=gemini and GEMINI_API_KEY to use AI features.")
    return provider


def _read(pdf: Path, ocr: bool, warnings: list[str], keep_text=None, english_column: str = "auto"):
    try:
        pages, skipped = read_pages(pdf, ocr=ocr, keep_text=keep_text, english_column=english_column)
    except Exception as error:  # pypdf raises assorted errors on corrupt files
        raise _fail(f"Cannot read PDF {pdf}: {type(error).__name__}: {error}")
    warnings.extend(f"{pdf.name}: {message}" for message in skipped)
    if not pages:
        for message in warnings:
            typer.echo(f"Warning: {message}", err=True)
        raise _fail(f"No readable pages in {pdf}")
    return pages


@pyq_app.command("extract")
def extract(
    pdf: Path = typer.Argument(..., exists=True, dir_okay=False),
    year: int = typer.Option(...),
    stage: str = typer.Option(..., help="PRELIMS or MAINS"),
    paper_code: str = typer.Option(...),
    held_on: str = typer.Option(..., help="YYYY-MM-DD"),
    series: str = typer.Option(None, help="Booklet series, e.g. A; also selects the series in a multi-series answer key"),
    answer_key: Path = typer.Option(None, "--answer-key", exists=True, dir_okay=False, help="Answer key PDF (Prelims)"),
    answer_key_csv: Path = typer.Option(None, "--answer-key-csv", exists=True, dir_okay=False, help="Third-party answer key table, columns question_number,answer,note (Prelims; instead of --answer-key)"),
    key_kind: str = typer.Option("NONE", "--key-kind", help="PROVISIONAL, FINAL, UNOFFICIAL or NONE (required with --answer-key or --answer-key-csv)"),
    max_pages: int = typer.Option(60, "--max-pages", min=1, help="Page limit for --extractor ai (each page is one model call)"),
    extractor: str = typer.Option("text", help="text (PDF text layer, OCR fallback) or ai"),
    ocr: bool = typer.Option(True, "--ocr/--no-ocr", help="OCR pages that have little or no text layer"),
    english_column: str = typer.Option("auto", "--english-column", help="left, right or auto: which column of a two-column bilingual page is English"),
    out: Path = typer.Option(..., "-o", "--out"),
) -> None:
    """Extract PYQs from an official PDF into an import document for review."""
    stage, kind, extractor = stage.upper(), key_kind.upper(), extractor.lower()
    series = series.strip().upper() if series else None
    if stage not in ("PRELIMS", "MAINS"):
        raise _fail("--stage must be PRELIMS or MAINS")
    if kind not in ANSWER_KEY_KINDS:
        raise _fail(f"--key-kind must be one of {', '.join(ANSWER_KEY_KINDS)}")
    if extractor not in ("text", "ai"):
        raise _fail("--extractor must be text or ai")
    english_column = english_column.lower()
    if english_column not in ("auto", "left", "right"):
        raise _fail("--english-column must be auto, left or right")
    provider = None
    if extractor == "ai":
        provider = _require_provider()
    if answer_key and answer_key_csv:
        raise _fail("--answer-key and --answer-key-csv cannot be used together")
    has_key = bool(answer_key or answer_key_csv)
    if has_key and kind == "NONE":
        raise _fail("--answer-key and --answer-key-csv require --key-kind PROVISIONAL, FINAL or UNOFFICIAL")
    if has_key and stage == "MAINS":
        raise _fail("Mains papers have no answer key")
    paper = {"year": year, "stage": stage, "paperCode": paper_code, "heldOn": held_on, "answerKeyKind": kind if has_key else "NONE"}
    if series:
        paper["bookletSeries"] = series
    general: list[str] = []
    pages = _read(pdf, ocr, general, english_column=english_column) if provider is None else []
    key: dict[int, str] | None = None
    key_notes: list[str] = []
    if answer_key:
        parsed = parse_answer_key_full(_read(answer_key, ocr, general, keep_text=has_answer_entries))
        chosen = None
        if not parsed.series:
            raise _fail(f"No answers found in {answer_key}")
        if parsed.labels() and series is None:
            raise _fail(f"{answer_key} has several answer-key series ({', '.join(parsed.labels())}); pass --series")
        if series in parsed.series:
            chosen = parsed.series[series]
        elif parsed.labels():
            raise _fail(f"Series {series} not found in {answer_key}; found {', '.join(parsed.labels())}")
        else:  # a key without series headers
            chosen = parsed.series[None]
            if series:
                general.append(f"{answer_key.name}: key has no series headers; applied to series {series}")
        key, key_notes = chosen.answers, chosen.warnings
        key_entries = len(chosen.answers) + len(chosen.withdrawn) + len(chosen.conflicts)
        if parsed.unrecognised:
            shown = "; ".join(repr(line) for line in parsed.unrecognised[:3])
            general.append(f"{answer_key.name}: {len(parsed.unrecognised)} line(s) with digits not recognised as answers, e.g. {shown}")
        paper["answerKeySha256"] = sha256_file(answer_key)
    if answer_key_csv:
        try:
            parsed_csv = parse_key_csv(answer_key_csv)
        except KeyCsvError as error:
            for message in error.errors:
                typer.echo(message, err=True)
            raise typer.Exit(1)
        key, key_notes, key_entries = parsed_csv.answers, parsed_csv.warnings, parsed_csv.rows
        paper["answerKeySha256"] = sha256_file(answer_key_csv)
        if series:
            general.append(f"{answer_key_csv.name}: a CSV key has no series; applied to series {series}")
    if provider is not None:
        try:
            pages_total = page_count(pdf)
            if pages_total > max_pages:
                raise _fail(f"{pdf} has {pages_total} pages, more than --max-pages {max_pages}. Pass a larger --max-pages or split the PDF.")
            questions = extract_with_ai(provider, render_pages_png(pdf), stage)
        except (AiOutputError, AiProviderError, OcrUnavailable, PdfUnreadable) as error:
            raise _fail(f"AI extraction failed: {error}")
        general.append("AI-extracted: every item is marked AI and needs careful human review")
    else:
        english_only = any(m.endswith(HINDI_NOT_EXTRACTED) for m in general)
        questions = parse_prelims(pages, english_only) if stage == "PRELIMS" else parse_mains(pages, english_only)
    if not questions:
        raise _fail(f"No questions found in {pdf}")
    build_notes: list[str] = []
    doc = build_document(questions, paper, pdf, key, build_notes)
    errors = validate_document(doc)
    if errors:
        for error in errors:
            typer.echo(error, err=True)
        raise typer.Exit(1)
    per_question: dict[int, list[str]] = {q.number: list(q.warnings) for q in questions}
    for note in key_notes:
        number = int(note[1 : note.index(":")])
        if number in per_question:
            per_question[number].append(note)
        else:
            general.append(f"{(answer_key or answer_key_csv).name}: {note}")
    for note in build_notes:
        per_question[int(note[1 : note.index(":")])].append(note)
    if key is not None:
        if answer_key_csv:
            applied = sum(1 for item in doc["items"] if "answerLabel" in item)
            problem = coverage_error(applied, len(doc["items"]))
            if problem:
                raise _fail(problem)
        highest = max(per_question)
        if key_entries < highest:
            general.append(f"answer key has {key_entries} entries but the paper has questions up to Q{highest}")
        extracted = set(per_question)
        stray = sorted((set(key) | {int(n[1 : n.index(":")]) for n in key_notes}) - extracted)
        if stray:
            general.append(f"answer key has entries for questions that were not extracted: {stray}")
        covered = set(key) | {int(n[1 : n.index(":")]) for n in key_notes}
        for number in sorted(extracted - covered):
            per_question[number].append(f"Q{number}: no answer found in key")
    flagged = {q.number for q in questions if per_question[q.number] or (q.confidence is None or q.confidence < 0.6)}
    for message in general:
        typer.echo(f"Warning: {message}", err=True)
    for number in sorted(per_question):
        for message in per_question[number]:
            typer.echo(f"Warning: {message}", err=True)
    out.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    typer.echo(f"Wrote {len(doc['items'])} items to {out} ({len(flagged)} flagged for review)")


article_app = typer.Typer(help="Article drafting.", no_args_is_help=True, pretty_exceptions_show_locals=False)
app.add_typer(article_app, name="article")


@article_app.command("draft")
def article_draft(
    files: list[Path] = typer.Argument(..., exists=True, dir_okay=False, help="Source article files (.txt, .html)"),
    source: str = typer.Option(..., "--source", help="Source name as registered in the admin"),
    url: list[str] = typer.Option(..., "--url", help="Original URL; repeat once per FILE, in order"),
    published_at: str = typer.Option(..., "--published-at", help="ISO date-time with offset, e.g. 2026-01-05T06:00:00Z"),
    kind: str = typer.Option("EDITORIAL", "--kind", help="EDITORIAL, NEWS or EXPLAINER"),
    subject: list[str] = typer.Option([], "--subject", help="Subject names the AI may suggest from (repeatable)"),
    out: Path = typer.Option(..., "-o", "--out"),
) -> None:
    """Draft an article import document. With AI_PROVIDER=gemini the draft is AI-written and marked; otherwise placeholders."""
    kind = kind.upper()
    if kind not in ("EDITORIAL", "NEWS", "EXPLAINER"):
        raise _fail("--kind must be EDITORIAL, NEWS or EXPLAINER")
    try:
        if datetime.fromisoformat(published_at.replace("Z", "+00:00")).tzinfo is None:
            raise ValueError
    except ValueError:
        raise _fail("--published-at must be an ISO date-time with a timezone, e.g. 2026-01-05T06:00:00Z")
    if len(url) != len(files):
        raise _fail(f"Give one --url per file ({len(files)} files, {len(url)} URLs)")
    try:
        provider = get_provider(load_settings())
    except (ConfigError, AiProviderError) as error:
        raise _fail(f"AI configuration error: {error}")
    if provider is None:
        typer.echo("Warning: AI_PROVIDER is none; writing placeholder drafts to be written by hand.", err=True)
    items = []
    retrieved = now_iso()
    for file, link in zip(files, url):
        try:
            text = read_source_text(file)
            items.append(build_article_item(text, source_name=source, original_url=link, published_at=published_at, retrieved_at=retrieved, content_kind=kind, provider=provider, subjects=subject))
        except (OSError, UnicodeDecodeError, ValueError, AiProviderError) as error:  # AiOutputError is a ValueError
            raise _fail(f"{file}: {error}")
    doc = build_article_document(source, items)
    errors = validate_document(doc)
    if errors:
        for error in errors:
            typer.echo(error, err=True)
        raise typer.Exit(1)
    out.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if provider is None:
        typer.echo(f"Wrote {len(items)} items to {out} (placeholder drafts, not AI-written; must be edited before approval)")
    else:
        typer.echo(f"Wrote {len(items)} items to {out} (AI-drafted; review before approval)")


magazine_app = typer.Typer(help="Monthly magazine helpers (facts only, own wording; the magazine text never leaves this machine).", no_args_is_help=True, pretty_exceptions_show_locals=False)
app.add_typer(magazine_app, name="magazine")


@magazine_app.command("draft")
def magazine_draft(
    pdf: Path = typer.Argument(..., exists=True, dir_okay=False, help="Monthly current-affairs magazine PDF"),
    source: str = typer.Option(..., "--source", help="Source name as registered in the admin"),
    url: str = typer.Option(..., "--url", help="Link back to the magazine or its publisher (https)"),
    published_at: str = typer.Option(..., "--published-at", help="Issue date as ISO date-time with offset, e.g. 2026-01-31T00:00:00Z"),
    out: Path = typer.Option(..., "-o", "--out", help="Article import document to write; <out>.progress.json lets a stopped run resume"),
    limit: int = typer.Option(0, "--limit", help="Only draft the first N items (0 = all)"),
) -> None:
    """Draft one AI-written, own-wording article per magazine item, with its kind and likely question styles. The magazine text is NOT included in the output."""
    try:
        if datetime.fromisoformat(published_at.replace("Z", "+00:00")).tzinfo is None:
            raise ValueError
    except ValueError:
        raise _fail("--published-at must be an ISO date-time with a timezone, e.g. 2026-01-31T00:00:00Z")
    try:
        provider = get_provider(load_settings())
    except (ConfigError, AiProviderError) as error:
        raise _fail(f"AI configuration error: {error}")
    if provider is None:
        raise _fail("Set AI_PROVIDER=gemini: this command writes AI drafts and has no placeholder mode.")
    try:
        sections = split_magazine(pdf_text(pdf))
    except (OSError, subprocess.CalledProcessError) as error:
        raise _fail(f"Cannot read {pdf}: {error}")
    if limit:
        sections = sections[:limit]
    progress_path = out.with_suffix(".progress.json")
    done: dict = json.loads(progress_path.read_text(encoding="utf-8")) if progress_path.exists() else {}
    retrieved, failed = now_iso(), []
    for index, section in enumerate(sections, 1):
        if section["number"] in done:
            continue
        try:
            item = build_article_item(f"{section['title']}\n\n{section['text']}", source_name=source, original_url=url, published_at=published_at, retrieved_at=retrieved, content_kind="EXPLAINER", provider=provider, subjects=list(TAG_SUBJECTS))
        except (ValueError, AiProviderError) as error:  # AiOutputError is a ValueError
            failed.append((section["number"], str(error)[:120]))
            typer.echo(f"{index}/{len(sections)} {section['number']} FAILED: {str(error)[:100]}", err=True)
            continue
        item.pop("sourceText", None)  # Option A: facts and own wording only; the magazine's text stays local
        item["magazineSection"] = section["section"]
        done[section["number"]] = item
        progress_path.write_text(json.dumps(done, ensure_ascii=False), encoding="utf-8")
        typer.echo(f"{index}/{len(sections)} {section['number']} {section['title'][:50]}", err=True)
    items = [{k: v for k, v in item.items() if k != "magazineSection"} for item in done.values()]
    if not items:
        raise _fail("No items were drafted.")
    doc = build_article_document(source, items)
    errors = validate_document(doc)
    if errors:
        for error in errors[:10]:
            typer.echo(error, err=True)
        raise typer.Exit(1)
    out.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    typer.echo(f"Wrote {len(items)} AI-drafted items to {out}; {len(failed)} could not be drafted{': ' + '; '.join(f'{n} ({why})' for n, why in failed[:5]) if failed else ''}. Review before approval.")


@magazine_app.command("questions")
def magazine_questions(
    articles: Path = typer.Argument(..., exists=True, dir_okay=False, help="Output of `affairz magazine draft`"),
    out: Path = typer.Option(..., "-o", "--out", help="Article import document with practiceQuestions added; <out>.progress.json lets a stopped run resume"),
    per_item: int = typer.Option(5, "--per-item", min=1, max=5, help="Most questions to write per item, one per style, starting with its most likely styles"),
    limit: int = typer.Option(0, "--limit", help="Only the first N items (0 = all)"),
) -> None:
    """Write AI practice questions for each drafted item, from our own rewrite only. They are drafts: a person reviews them before approval."""
    try:
        provider = get_provider(load_settings())
        doc = json.loads(articles.read_text(encoding="utf-8"))
    except (ConfigError, AiProviderError, OSError, ValueError) as error:
        raise _fail(f"Cannot start: {error}")
    if provider is None or not hasattr(provider, "write_practice_questions"):
        raise _fail("Set AI_PROVIDER=gemini: this command writes AI drafts and has no placeholder mode.")
    items = doc["items"][:limit] if limit else doc["items"]
    progress_path = out.with_suffix(".progress.json")
    done: dict = json.loads(progress_path.read_text(encoding="utf-8")) if progress_path.exists() else {}
    skipped = []
    for index, item in enumerate(items, 1):
        key = item["headlineEn"]
        if key in done:
            continue
        formats = question_styles(item, per_item)
        try:
            done[key] = provider.write_practice_questions(item, formats)
        except (ValueError, AiProviderError) as error:
            skipped.append((index, str(error)[:100]))
            typer.echo(f"{index}/{len(items)} FAILED: {str(error)[:100]}", err=True)
            continue
        progress_path.write_text(json.dumps(done, ensure_ascii=False), encoding="utf-8")
        typer.echo(f"{index}/{len(items)} {len(done[key])} questions: {key[:50]}", err=True)
    result = {**doc, "items": [{**item, "practiceQuestions": done[item["headlineEn"]]} if done.get(item["headlineEn"]) else item for item in items]}
    errors = validate_document(result)
    if errors:
        for error in errors[:10]:
            typer.echo(error, err=True)
        raise typer.Exit(1)
    out.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    total = sum(len(i.get("practiceQuestions", [])) for i in result["items"])
    typer.echo(f"Wrote {len(result['items'])} items with {total} AI-drafted practice questions to {out}; {len(skipped)} items failed. Review before approval.")


def question_styles(item: dict, count: int, already: tuple = ()) -> list[str]:
    """Styles to write for an item, most likely first, then the rest of the five, skipping styles it already has."""
    likely = [f for f in (item.get("likelyFormats") or []) if f in PYQ_FORMATS]
    order = list(dict.fromkeys([*likely, "MULTIPLE_STATEMENTS", "SINGLE_CORRECT", *PYQ_FORMATS]))
    return [f for f in order if f not in already][:count]


@magazine_app.command("more-questions")
def magazine_more_questions(
    articles: Path = typer.Argument(..., exists=True, dir_okay=False, help="Output of `affairz magazine draft`"),
    have: Path = typer.Option(..., "--have", exists=True, dir_okay=False, help="The import document whose questions already exist (output of `magazine questions`)"),
    out: Path = typer.Option(..., "-o", "--out", help="Questions-only document to upload in Admin > Question drafts; <out>.progress.json lets a stopped run resume"),
    per_item: int = typer.Option(5, "--per-item", min=1, max=5, help="Aim for this many questions per item in total"),
    limit: int = typer.Option(0, "--limit", help="Only the first N items (0 = all)"),
) -> None:
    """Top up items that already have questions: write one new question in each style they do not have yet, from our own rewrite only."""
    try:
        provider = get_provider(load_settings())
        doc = json.loads(articles.read_text(encoding="utf-8"))
        existing = json.loads(have.read_text(encoding="utf-8"))
    except (ConfigError, AiProviderError, OSError, ValueError) as error:
        raise _fail(f"Cannot start: {error}")
    if provider is None or not hasattr(provider, "write_practice_questions"):
        raise _fail("Set AI_PROVIDER=gemini: this command writes AI drafts and has no placeholder mode.")
    held = {i["headlineEn"]: [q["format"] for q in i.get("practiceQuestions", [])] for i in existing.get("items", [])}
    items = doc["items"][:limit] if limit else doc["items"]
    progress_path = out.with_suffix(".progress.json")
    done: dict = json.loads(progress_path.read_text(encoding="utf-8")) if progress_path.exists() else {}
    skipped = []
    for index, item in enumerate(items, 1):
        key = item["headlineEn"]
        if key in done:
            continue
        have_styles = held.get(key, [])
        formats = question_styles(item, max(per_item - len(have_styles), 0), tuple(have_styles))
        if not formats:
            done[key] = []
            continue
        try:
            done[key] = provider.write_practice_questions(item, formats)
        except (ValueError, AiProviderError) as error:
            skipped.append((index, str(error)[:100]))
            typer.echo(f"{index}/{len(items)} FAILED: {str(error)[:100]}", err=True)
            continue
        progress_path.write_text(json.dumps(done, ensure_ascii=False), encoding="utf-8")
        typer.echo(f"{index}/{len(items)} {len(done[key])} new questions: {key[:50]}", err=True)
    result = {"formatVersion": 1, "kind": "ARTICLE_QUESTIONS", "items": [{"headlineEn": i["headlineEn"], "practiceQuestions": done[i["headlineEn"]]} for i in items if done.get(i["headlineEn"])]}
    out.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    total = sum(len(i["practiceQuestions"]) for i in result["items"])
    typer.echo(f"Wrote {total} new AI-drafted questions for {len(result['items'])} items to {out}; {len(skipped)} items failed. They are drafts: review them in Admin > Question drafts before students see them.")


def _fetch_and_post(run_fn, dry_run: bool) -> None:
    try:
        client = AffairzClient(load_settings())
        export = fetch_export(client)
        run = run_fn(export)
        if getattr(run, "kind", None) == "LINKING" and run.metrics.get("articles_evaluated") == 0:
            raise _fail("No judgments yet; label some article/question pairs first.")
        body = run.to_body()
        if dry_run:
            typer.echo(json.dumps(body, ensure_ascii=False, indent=2, default=str))
            return
        run_id = client.post_run(body)
    except ApiError as error:
        raise _fail(f"Evaluation failed: {error}")
    except httpx.HTTPError as error:
        raise _fail(f"Cannot reach the API: {type(error).__name__}")
    except (KeyError, TypeError, ValueError, AttributeError) as error:
        raise _fail(f"Evaluation failed: unexpected data ({type(error).__name__}: {error})")
    typer.echo(f"Run: {run_id}")


@eval_app.command("linking")
def eval_linking(dry_run: bool = typer.Option(False, "--dry-run", help="Print the run instead of posting it")) -> None:
    """Evaluate BM25 article-to-question linking against admin judgments."""
    _fetch_and_post(run_linking, dry_run)


@eval_app.command("backtest")
def eval_backtest(
    stage: str = typer.Option(..., help="PRELIMS or MAINS"),
    year: list[int] = typer.Option(..., "--year", help="Exam year; repeat for several"),
    method: str = typer.Option(..., help="bm25 or frequency"),
    dry_run: bool = typer.Option(False, "--dry-run", help="Print the run instead of posting it"),
) -> None:
    """Backtest whether editorials published before an exam predicted its questions.

    A run is posted even if every year is untestable (the rows say why).
    """
    stage, method = stage.upper(), method.lower()
    if stage not in ("PRELIMS", "MAINS"):
        raise _fail("--stage must be PRELIMS or MAINS")
    if method not in ("bm25", "frequency"):
        raise _fail("--method must be bm25 or frequency")
    years = sorted(set(year))

    def run(export: dict):
        return combine([run_backtest(export, y, stage, method) for y in years], stage, method, export)

    _fetch_and_post(run, dry_run)
