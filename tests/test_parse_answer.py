"""The answer a pack states is read as an exact value, never as a rounded one."""
from fractions import Fraction

import pytest

import check_pack


def test_whole_number_is_read_exactly():
    assert check_pack.parse_answer("12") == Fraction(12)


def test_fraction_is_read_exactly():
    assert check_pack.parse_answer("7/5") == Fraction(7, 5)


def test_mixed_number_is_read_as_one_value():
    assert check_pack.parse_answer("1 2/5") == Fraction(7, 5)


def test_negative_mixed_number_keeps_its_sign():
    assert check_pack.parse_answer("-1 1/2") == Fraction(-3, 2)


def test_decimal_is_read_exactly_not_as_a_float():
    assert check_pack.parse_answer("0.1") == Fraction(1, 10)


def test_words_stay_words():
    assert check_pack.parse_answer("Tuesday") == "Tuesday"


def test_zero_denominator_is_refused():
    with pytest.raises(check_pack.PackError):
        check_pack.parse_answer("3/0")
