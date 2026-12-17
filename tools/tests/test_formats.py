import pytest

from affairz_tools.pyq.formats import detect_format

NUMBERS = ["1 only", "2 only", "Both 1 and 2", "Neither 1 nor 2"]
LISTS = ["1, 2 and 3", "1 and 3 only", "2 and 3 only", "1, 2 and 4"]


@pytest.mark.parametrize("stem,options,expected", [
    ("Given below are two statements, one is labelled as\nAssertion (A) and other as Reason (R):\nAssertion (A): x\nReason (R): y", ["Both true", "A true R false"], "ASSERTION_REASON"),
    ("Match List-I with List-II and select the correct answer using the codes given below the lists:", ["3 2 1 4", "2 3 4 1"], "MATCH_FOLLOWING"),
    ("Which one of the following is NOT correctly\nmatched ?", ["Synthetic - A", "Synthetic - B"], "MATCH_FOLLOWING"),
    ("Arrange the following events in chronological order of their commencement:\nI. A\nII. B", ["I, II", "II, I"], "CHRONOLOGY"),
    ("Consider the following statements:\n1. Synthetic one\n2. Synthetic two\nWhich of the statements given above is/are correct?", NUMBERS, "MULTIPLE_STATEMENTS"),
    ("Consider the following with reference to the Synthetic scheme:\n1. a 2. b 3. c\nWhich of the above are correct?", LISTS, "MULTIPLE_STATEMENTS"),
    ("Which of the following statement(s) is/are correct about the Synthetic Act?", NUMBERS, "MULTIPLE_STATEMENTS"),
    ("In which year was the Synthetic Programme launched?", ["2017", "2018", "2019", "2020"], "SINGLE_CORRECT"),
    ("Who is the author of the Synthetic book?", ["Alpha", "Beta", "Gamma", "Delta"], "SINGLE_CORRECT"),
])
def test_detects_the_question_pattern(stem, options, expected):
    assert detect_format(stem, options) == expected


def test_a_number_in_the_options_alone_does_not_make_it_statement_based():
    assert detect_format("How many synthetic cities are covered?", ["4", "6", "8", "10"]) == "SINGLE_CORRECT"


def test_empty_text_defaults_to_single_correct():
    assert detect_format("", []) == "SINGLE_CORRECT"
