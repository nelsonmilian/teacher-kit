"""Before any student work is read, a scan looks for things that could identify the student."""
import subprocess
import sys
from pathlib import Path

import privacy_scan

SCRIPT = Path(privacy_scan.__file__)
CLEAN = "3/5 + 4/5 = 7/10 because 3 + 4 = 7 and 5 + 5 = 10. Maya ran 7/10 of a mile."


def kinds(text):
    return [finding.kind for finding in privacy_scan.scan(text)]


def test_plain_math_work_passes_even_when_the_problem_names_a_character():
    assert privacy_scan.scan(CLEAN) == []


def test_labelled_name_is_found():
    assert kinds("Name: Jordan Rivera\n3/5 + 4/5 = 7/10") == ["name"]


def test_labelled_name_in_spanish_is_found():
    assert kinds("Nombre: Lucia\n12 x 3 = 36") == ["name"]


def test_blank_name_line_is_not_a_name():
    assert privacy_scan.scan("Name: ________   Date: ______\n2 + 2 = 4") == []


def test_student_introducing_themselves_is_found():
    assert kinds("My name is Sam and I think the answer is 12.") == ["name"]


def test_email_address_is_found():
    assert kinds("send to someone@example.org please") == ["email"]


def test_phone_number_is_found():
    assert kinds("call 305-555-0142 after class") == ["phone"]


def test_labelled_student_number_is_found():
    assert kinds("Student ID: 0458812\n7 x 8 = 56") == ["id number"]


def test_date_of_birth_is_found():
    assert kinds("DOB 03/14/2016") == ["date of birth"]


def test_birthday_with_date_clue_still_triggers_stop():
    cases = [
        "birthday: 04/12/2015",
        "birthday 4/12",
        "birthday May 3",
        "birthday is May 3rd",
        "birthday 2014-01-02",
        "cumpleaños: 12 de mayo",
        "cumpleaños 04/12/2015",
        "born on March 2",
        "DOB: 2014-01-02",
        "date of birth",
        "d.o.b. 01/02/2015",
        "May 3 is my birthday",
        "04/12/2015 birthday",
        "birthday in 2015",
        "cumpleaños es el 12 de mayo",
    ]
    for text in cases:
        findings = privacy_scan.scan(text)
        assert [f.kind for f in findings] == ["date of birth"] and all(f.stop for f in findings), text


def test_birthday_without_date_clue_passes():
    cases = [
        "Leo gets 12 cards for his birthday and 9 more later.",
        "Para su cumpleaños Leo recibió 12 cartas y 9 más después.",
        "Her birthday party had 24 cupcakes split among 6 kids.",
        "Each birthday may have 4 balloons.",
        "Leo ate 3/5 of his birthday cake.",
        "In 2024 Maya spent 1/4 of her birthday money on 3 books.",
    ]
    for text in cases:
        assert privacy_scan.scan(text) == [], text


def test_teacher_name_is_found():
    assert kinds("Ms. Alvarez, period 3\n9 x 9 = 81") == ["teacher or class"]


def test_long_run_of_digits_is_only_a_thing_to_look_at():
    [finding] = privacy_scan.scan("1000000 + 1 = 1000001? no wait 10000000")
    assert finding.kind == "long number" and not finding.stop


def test_finding_gives_the_line_but_never_repeats_the_private_value():
    [finding] = privacy_scan.scan("3 + 4 = 7\nName: Jordan Rivera")
    assert finding.line == 2
    assert "Jordan" not in str(finding) and "Rivera" not in str(finding)


def test_command_line_exits_1_when_something_must_be_removed(tmp_path):
    work = tmp_path / "work.txt"
    work.write_text("Name: Jordan Rivera\n3/5 + 4/5 = 7/10", encoding="utf-8")
    done = subprocess.run([sys.executable, str(SCRIPT), str(work)], capture_output=True, text=True)
    assert done.returncode == 1
    assert "line 1" in done.stdout and "Jordan" not in done.stdout


def test_command_line_exits_0_for_clean_work(tmp_path):
    work = tmp_path / "work.txt"
    work.write_text(CLEAN, encoding="utf-8")
    done = subprocess.run([sys.executable, str(SCRIPT), str(work)], capture_output=True, text=True)
    assert done.returncode == 0
    assert "Nothing found" in done.stdout
