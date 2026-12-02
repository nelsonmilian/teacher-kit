"""A check is a few lines of Python that work the answer out. It may only do arithmetic."""
from fractions import Fraction

import pytest

import check_pack


def test_check_code_gives_its_answer():
    assert check_pack.run_check("answer = Fraction(3, 5) + Fraction(4, 5)") == Fraction(7, 5)


def test_whole_number_answer_comes_back_exact():
    assert check_pack.run_check("answer = sum(range(1, 11))") == Fraction(55)


def test_text_answer_comes_back_as_text():
    assert check_pack.run_check("answer = 'Tuesday'") == "Tuesday"


def test_counting_every_case_with_itertools_is_allowed():
    code = "answer = len([order for order in itertools.permutations('ABC')])"
    assert check_pack.run_check(code) == Fraction(6)


def test_float_answer_is_refused_because_it_is_not_exact():
    with pytest.raises(check_pack.CheckError, match="float"):
        check_pack.run_check("answer = 7 / 5")


def test_true_or_false_answer_is_refused():
    with pytest.raises(check_pack.CheckError, match="number or text"):
        check_pack.run_check("answer = 3 > 2")


def test_check_that_sets_no_answer_is_refused():
    with pytest.raises(check_pack.CheckError, match="answer"):
        check_pack.run_check("total = 3 + 4")


def test_import_is_refused():
    with pytest.raises(check_pack.CheckError, match="import"):
        check_pack.run_check("import os\nanswer = 1")


def test_hidden_attribute_is_refused():
    with pytest.raises(check_pack.CheckError, match="underscore"):
        check_pack.run_check("answer = (1).__class__")


def test_error_inside_the_check_is_reported():
    with pytest.raises(check_pack.CheckError, match="ZeroDivisionError"):
        check_pack.run_check("answer = 1 // 0")


def test_endless_check_is_stopped():
    with pytest.raises(check_pack.CheckError, match="stopped"):
        check_pack.run_check("while True:\n    pass", timeout=1)


def test_searching_for_the_first_case_that_fits_is_allowed():
    assert check_pack.run_check("answer = next(n for n in range(1, 20) if n * n == 49)") == Fraction(7)
