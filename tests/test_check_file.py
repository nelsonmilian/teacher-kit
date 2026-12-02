"""A pack is a TOML file of problems. Every stated answer must match what its checks work out."""
import subprocess
import sys
from pathlib import Path

import pytest

import check_pack

SCRIPT = Path(check_pack.__file__)

RIGHT = '''
[[problem]]
id = "p1"
level = "practice"
answer = "1 2/5"
check = "answer = Fraction(3, 5) + Fraction(4, 5)"
'''


def pack(tmp_path, body):
    path = tmp_path / "pack.toml"
    path.write_text(body, encoding="utf-8")
    return path


def test_problem_whose_check_agrees_passes(tmp_path):
    [result] = check_pack.check_file(pack(tmp_path, RIGHT))
    assert result.ok


def test_wrong_stated_answer_fails_and_names_both_values(tmp_path):
    [result] = check_pack.check_file(pack(tmp_path, RIGHT.replace("1 2/5", "7/10")))
    assert not result.ok
    assert "7/10" in result.notes[0] and "7/5" in result.notes[0]


def test_second_check_that_disagrees_fails(tmp_path):
    [result] = check_pack.check_file(pack(tmp_path, RIGHT + 'cross_check = "answer = Fraction(7, 10)"\n'))
    assert not result.ok


def test_challenge_problem_needs_a_second_check(tmp_path):
    [result] = check_pack.check_file(pack(tmp_path, RIGHT.replace("practice", "challenge")))
    assert not result.ok
    assert "cross_check" in result.notes[0]


def test_check_that_breaks_fails_the_problem_and_says_why(tmp_path):
    [result] = check_pack.check_file(pack(tmp_path, RIGHT.replace("Fraction(3, 5) + Fraction(4, 5)", "1 // 0")))
    assert not result.ok
    assert "ZeroDivisionError" in result.notes[0]


def test_text_answers_match_whatever_the_capitals(tmp_path):
    body = '[[problem]]\nid = "p1"\nlevel = "practice"\nanswer = "tuesday"\ncheck = "answer = [\'Monday\', \'Tuesday\'][8 % 7]"\n'
    [result] = check_pack.check_file(pack(tmp_path, body))
    assert result.ok


def test_whole_number_written_without_quotes_is_accepted(tmp_path):
    body = '[[problem]]\nid = "p1"\nlevel = "practice"\nanswer = 55\ncheck = "answer = sum(range(1, 11))"\n'
    [result] = check_pack.check_file(pack(tmp_path, body))
    assert result.ok


def test_decimal_written_without_quotes_is_refused_because_it_would_be_a_float(tmp_path):
    body = '[[problem]]\nid = "p1"\nlevel = "practice"\nanswer = 0.1\ncheck = "answer = Fraction(1, 10)"\n'
    with pytest.raises(check_pack.PackError, match="quotes"):
        check_pack.check_file(pack(tmp_path, body))


def test_two_problems_with_one_id_are_refused(tmp_path):
    with pytest.raises(check_pack.PackError, match="p1"):
        check_pack.check_file(pack(tmp_path, RIGHT + RIGHT))


def test_problem_without_a_check_is_refused(tmp_path):
    with pytest.raises(check_pack.PackError, match="check"):
        check_pack.check_file(pack(tmp_path, '[[problem]]\nid = "p1"\nlevel = "practice"\nanswer = "3"\n'))


def test_pack_with_no_problems_is_refused(tmp_path):
    with pytest.raises(check_pack.PackError, match="no problems"):
        check_pack.check_file(pack(tmp_path, 'title = "empty"\n'))


def test_command_line_exits_0_when_every_answer_agrees(tmp_path):
    done = subprocess.run([sys.executable, str(SCRIPT), str(pack(tmp_path, RIGHT))], capture_output=True, text=True)
    assert done.returncode == 0
    assert "p1" in done.stdout


def test_command_line_exits_1_when_an_answer_is_wrong(tmp_path):
    wrong = pack(tmp_path, RIGHT.replace("1 2/5", "7/10"))
    done = subprocess.run([sys.executable, str(SCRIPT), str(wrong)], capture_output=True, text=True)
    assert done.returncode == 1
    assert "7/10" in done.stdout


def test_check_that_only_restates_the_answer_is_refused(tmp_path):
    body = '[[problem]]\nid = "p1"\nlevel = "practice"\nanswer = "7/5"\ncheck = "answer = Fraction(7, 5)"\n'
    [result] = check_pack.check_file(pack(tmp_path, body))
    assert not result.ok
    assert "work the answer out" in result.notes[0]


def test_check_that_restates_a_plain_number_is_refused(tmp_path):
    body = '[[problem]]\nid = "p1"\nlevel = "practice"\nanswer = "6"\ncheck = "answer = 6"\n'
    [result] = check_pack.check_file(pack(tmp_path, body))
    assert not result.ok


def test_second_check_that_copies_the_first_is_refused(tmp_path):
    body = RIGHT + 'cross_check = "answer = Fraction(3, 5) + Fraction(4, 5)"\n'
    [result] = check_pack.check_file(pack(tmp_path, body))
    assert not result.ok
    assert "different" in result.notes[0]


def test_benchmark_code_that_does_not_exist_is_refused(tmp_path):
    with pytest.raises(check_pack.PackError, match="MA.6.AR.9.9"):
        check_pack.check_file(pack(tmp_path, 'benchmarks = ["MA.6.AR.9.9"]\n' + RIGHT))


def test_real_benchmark_code_is_accepted(tmp_path):
    [result] = check_pack.check_file(pack(tmp_path, 'benchmarks = ["MA.4.FR.2.2"]\n' + RIGHT))
    assert result.ok
