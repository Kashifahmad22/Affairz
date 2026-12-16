HINDI_SHARE = 0.3


def _is_devanagari(c: str) -> bool:
    # Includes vowel signs (matras), excludes the danda punctuation U+0964-0965.
    return "\u0900" <= c <= "\u097f" and c not in "\u0964\u0965"


def _is_hindi(line: str) -> bool:
    letters = [c for c in line if c.isalpha() or "ऀ" <= c <= "ॿ" and c.isalnum()]
    if not letters:
        return False
    devanagari = sum(1 for c in letters if "ऀ" <= c <= "ॿ")
    return devanagari / len(letters) >= HINDI_SHARE


def split_languages(block: str) -> tuple[str | None, str | None]:
    """Split a bilingual block line by line into (hindi, english); None when a side is empty."""
    hindi: list[str] = []
    english: list[str] = []
    for line in block.splitlines():
        if not line.strip():
            continue
        (hindi if _is_hindi(line) else english).append(line.strip())
    return ("\n".join(hindi) or None, "\n".join(english) or None)
