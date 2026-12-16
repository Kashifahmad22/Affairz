import re
import unicodedata

# Word characters plus Devanagari combining marks (matras are category Mn/Mc and not matched by \w).
_SPLIT = re.compile(r"[^\wऀ-ॿ]+|[।॥_]+")

STOP_WORDS = frozenset(
    "the of and to in is are was were be been for on at by with as it its this that these those from or an not no "
    "which what who whom will would can could has have had do does did but if than then so such into over under "
    "के की का में है हैं को से पर और या एक यह वह था थे थी कि ने भी तो इस उस लिए".split()
)


def tokens(text: str) -> list[str]:
    normalised = unicodedata.normalize("NFKC", text or "").lower()
    return [t for t in _SPLIT.split(normalised) if len(t) >= 2 and t not in STOP_WORDS]
