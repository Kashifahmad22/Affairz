from affairz_tools.pyq.bilingual import split_languages


def test_splits_hindi_and_english_lines():
    hindi, english = split_languages("१. संश्लेषित प्रश्न?\nSynthetic question?")
    assert hindi == "१. संश्लेषित प्रश्न?"
    assert english == "Synthetic question?"


def test_returns_none_for_missing_language():
    assert split_languages("Synthetic only") == (None, "Synthetic only")
    assert split_languages("संश्लेषित केवल") == ("संश्लेषित केवल", None)
    assert split_languages("  \n ") == (None, None)


def test_mixed_line_below_threshold_is_english():
    # 2 Devanagari letters out of 20 letters is under 30%.
    hindi, english = split_languages("Synthetic term of का art")
    assert hindi is None and english == "Synthetic term of का art"
