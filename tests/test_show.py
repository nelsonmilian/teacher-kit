"""The answer printed on a key is produced by code from the checked value, in the form the pack asks for."""
from fractions import Fraction

import pytest

import check_pack


def test_whole_number_shows_plain():
    assert check_pack.show(Fraction(12)) == "12"


def test_large_whole_number_gets_commas():
    assert check_pack.show(Fraction(12500)) == "12,500"


def test_fraction_shows_in_simplest_form():
    assert check_pack.show(Fraction(6, 8)) == "3/4"


def test_mixed_number_on_request():
    assert check_pack.show(Fraction(7, 5), "mixed") == "1 2/5"


def test_negative_mixed_number_keeps_its_sign():
    assert check_pack.show(Fraction(-3, 2), "mixed") == "-1 1/2"


def test_mixed_form_of_a_whole_number_is_just_the_number():
    assert check_pack.show(Fraction(3), "mixed") == "3"


def test_mixed_form_of_a_small_fraction_has_no_zero_in_front():
    assert check_pack.show(Fraction(3, 4), "mixed") == "3/4"


def test_decimal_on_request():
    assert check_pack.show(Fraction(15, 4), "decimal") == "3.75"


def test_decimal_smaller_than_one_keeps_its_zero():
    assert check_pack.show(Fraction(1, 20), "decimal") == "0.05"


def test_decimal_that_never_ends_is_refused():
    with pytest.raises(check_pack.PackError, match="decimal"):
        check_pack.show(Fraction(1, 3), "decimal")


def test_money_always_has_two_places():
    assert check_pack.show(Fraction(7, 2), "money") == "$3.50"


def test_money_with_part_of_a_cent_is_refused():
    with pytest.raises(check_pack.PackError, match="cent"):
        check_pack.show(Fraction(1, 8), "money")


def test_percent_on_request():
    assert check_pack.show(Fraction(9, 20), "percent") == "45%"


def test_words_show_as_written():
    assert check_pack.show("Tuesday") == "Tuesday"


def test_unknown_form_is_refused():
    with pytest.raises(check_pack.PackError, match="show_as"):
        check_pack.show(Fraction(1, 2), "roman")


def test_pack_asking_for_a_form_the_answer_cannot_take_fails(tmp_path):
    path = tmp_path / "pack.toml"
    path.write_text('[[problem]]\nid = "p1"\nlevel = "practice"\nanswer = "1/3"\nshow_as = "decimal"\n'
                    'check = "answer = Fraction(1, 3)"\n', encoding="utf-8")
    [result] = check_pack.check_file(path)
    assert not result.ok
    assert "decimal" in result.notes[0]
