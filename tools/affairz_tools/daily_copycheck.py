"""Local guard: prove a daily-edition import file does not copy newspaper wording.

Compares word shingles of every text field in an import JSON against the local
newspaper text (never uploaded). Exit code 1 if any shingle of N words matches.

    python -I -m affairz_tools.daily_copycheck IMPORT.json PAPER_TEXT.txt [--n 8]
"""
import argparse
import json
import re
import sys


def words(text):
    return re.findall(r"[a-z0-9]+(?:[.'][a-z0-9]+)*", text.lower())


def shingles(tokens, n):
    return {" ".join(tokens[i:i + n]) for i in range(len(tokens) - n + 1)}


def strings(node):
    if isinstance(node, str):
        yield node
    elif isinstance(node, dict):
        for value in node.values():
            yield from strings(value)
    elif isinstance(node, list):
        for value in node:
            yield from strings(value)


def find_copies(document, source_text, n=8):
    """Return output sentences containing at least one n-word run found in the source."""
    # Source text from PDFs breaks lines and hyphens, so squash all whitespace and soft hyphens first.
    source = shingles(words(re.sub(r"-\s*\n\s*", "", source_text)), n)
    hits = []
    for text in strings(document):
        tokens = words(text)
        for run in shingles(tokens, n) & source:
            hits.append((run, text[:80]))
    return hits


def main(argv=None):
    parser = argparse.ArgumentParser()
    parser.add_argument("import_file")
    parser.add_argument("paper_text")
    parser.add_argument("--n", type=int, default=8)
    args = parser.parse_args(argv)
    with open(args.import_file, encoding="utf-8") as handle:
        document = json.load(handle)
    with open(args.paper_text, encoding="utf-8", errors="replace") as handle:
        source_text = handle.read()
    hits = find_copies(document, source_text, args.n)
    for run, context in hits[:20]:
        print(f"COPY? '{run}'  in: {context}")
    print(f"{len(hits)} shared {args.n}-word runs")
    return 1 if hits else 0


if __name__ == "__main__":
    sys.exit(main())
