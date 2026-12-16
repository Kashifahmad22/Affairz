import re
from dataclasses import dataclass, field

from ..pdf.text import PageText

_LABEL = r"[A-Da-d]"
# One answer cell: '1 (c)', '1-c', '1. C', or a withdrawn/dropped marker ('5 *', '5 --', '5-W', '5 (a/b)').
_VALUE = (
    rf"(?:\(\s*(?P<paren>{_LABEL})\s*\)"
    rf"|\(\s*(?P<multi>{_LABEL}(?:\s*/\s*{_LABEL})+)\s*\)"
    r"|\(\s*(?P<wparen>(?i:w)|\*|--+)\s*\)"
    rf"|[-.:–]\s*(?P<dash>{_LABEL})(?!\w)"
    r"|[-.:–]?\s*(?P<bare>\*|--+|(?i:w)(?!\w)))"
)
_ENTRY = rf"(?P<num>\d{{1,3}})\s*{_VALUE}"
ENTRY = re.compile(_ENTRY)
# A line counts as answers only when it is made entirely of entries ('Paper 12-A' is a header, not Q12).
_PLAIN = re.sub(r"\?P<\w+>", "?:", _ENTRY)
ANSWER_LINE = re.compile(rf"^\s*{_PLAIN}(?:[\s,;|]+{_PLAIN})*\s*$")
SERIES_HEADER = re.compile(r"\b(?:series|set|booklet)\s*[:\-]?\s*([A-D])\s*$", re.IGNORECASE)

WITHDRAWN = "WITHDRAWN"


@dataclass
class SeriesKey:
    answers: dict[int, str] = field(default_factory=dict)
    withdrawn: set[int] = field(default_factory=set)
    conflicts: set[int] = field(default_factory=set)
    warnings: list[str] = field(default_factory=list)


@dataclass
class AnswerKey:
    series: dict[str | None, SeriesKey]  # None = entries that appear before any series header
    unrecognised: list[str] = field(default_factory=list)  # lines with digits that are neither headers nor answer entries

    def labels(self) -> list[str]:
        return sorted(s for s in self.series if s is not None)


def _value(match: re.Match) -> str:
    if match.group("paren") or match.group("dash"):
        return (match.group("paren") or match.group("dash")).upper()
    return WITHDRAWN


def has_answer_entries(text: str) -> bool:
    return any(ANSWER_LINE.match(line) for line in text.splitlines())


def parse_answer_key_full(pages: list[PageText]) -> AnswerKey:
    seen: dict[str | None, dict[int, list[str]]] = {}
    current: str | None = None
    unrecognised: list[str] = []
    for page in pages:
        for line in page.text.splitlines():
            header = SERIES_HEADER.search(line)
            if header:
                current = header.group(1).upper()
                continue
            if not ANSWER_LINE.match(line):
                if any(c.isdigit() for c in line):
                    unrecognised.append(line.strip())
                continue
            for match in ENTRY.finditer(line):
                seen.setdefault(current, {}).setdefault(int(match.group("num")), []).append(_value(match))
    result: dict[str | None, SeriesKey] = {}
    for series, numbers in seen.items():
        key = SeriesKey()
        for number, values in sorted(numbers.items()):
            distinct = set(values)
            if len(distinct) > 1:
                key.conflicts.add(number)
                key.warnings.append(f"Q{number}: conflicting answers in key ({', '.join(sorted(distinct))}); answer not applied")
            elif values[0] == WITHDRAWN:
                key.withdrawn.add(number)
                key.warnings.append(f"Q{number}: answer withdrawn/dropped in key")
            else:
                key.answers[number] = values[0]
        result[series] = key
    return AnswerKey(result, unrecognised)


def parse_answer_key(pages: list[PageText]) -> dict[int, str]:
    """Answer labels of a key with a single (or no) series header; use parse_answer_key_full for several series."""
    key = parse_answer_key_full(pages)
    merged: dict[int, str] = {}
    for series in key.series.values():
        merged.update(series.answers)
    return merged
