HINDI_SHARE = 0.3
_DEVANAGARI_START, _DEVANAGARI_END = "ऀ", "ॿ"
_DANDA = "।॥"  # sentence punctuation, not letters


def _is_devanagari(c: str) -> bool:
    # Includes vowel signs (matras) and Devanagari digits.
    return _DEVANAGARI_START <= c <= _DEVANAGARI_END and c not in _DANDA


def _is_hindi(line: str) -> bool:
    """A line is Hindi when at least 30% of its letters are Devanagari."""
    letters = [c for c in line if c.isalpha() or _is_devanagari(c)]
    if not letters:
        return False
    return sum(1 for c in letters if _is_devanagari(c)) / len(letters) >= HINDI_SHARE


def split_languages(block: str) -> tuple[str | None, str | None]:
    """Split a bilingual block line by line into (hindi, english); None when a side is empty."""
    hindi: list[str] = []
    english: list[str] = []
    for line in block.splitlines():
        if not line.strip():
            continue
        (hindi if _is_hindi(line) else english).append(line.strip())
    return ("\n".join(hindi) or None, "\n".join(english) or None)
