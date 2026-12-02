"""A confirmed pack becomes a printable worksheet and a separate answer key. An unconfirmed pack becomes nothing."""
import subprocess
import sys
from pathlib import Path

import pytest

import check_pack
import make_worksheet

SCRIPT = Path(make_worksheet.__file__)

PACK = '''
grade = 4
[title]
en = "Adding fifths"
es = "Sumar quintos"
[focus]
en = "Adds the denominators too."
es = "Suma tambien los denominadores."

[[problem]]
id = "p1"
level = "practice"
answer = "7/5"
show_as = "mixed"
check = "answer = Fraction(3, 5) + Fraction(4, 5)"
[problem.unit]
en = "miles"
es = "millas"
[problem.text]
en = "Maya ran 3/5 of a mile, then 4/5 of a mile. How far in all? <b>"
es = "Maya corrio 3/5 de milla y luego 4/5 de milla. Cuanto en total?"
[problem.hints]
en = ["First hint.", "Second hint.", "Third hint."]
es = ["Primera pista.", "Segunda pista.", "Tercera pista."]

[[problem]]
id = "p2"
level = "challenge"
answer = "777"
check = "answer = 7 * 111"
cross_check = "answer = 700 + 70 + 7"
[problem.text]
en = "What is seven times one hundred eleven?"
es = "Cuanto es siete por ciento once?"
[problem.hints]
en = ["A.", "B.", "C."]
es = ["A.", "B.", "C."]
'''


@pytest.fixture
def pack(tmp_path):
    path = tmp_path / "pack.toml"
    path.write_text(PACK, encoding="utf-8")
    return path


def read(folder, name):
    return (folder / name).read_text(encoding="utf-8")


def test_fraction_in_text_is_stacked_the_way_school_writes_it():
    html = make_worksheet.stack_fractions("ran 3/5 of a mile")
    assert html == 'ran <span class="frac"><span>3</span><span>5</span></span> of a mile'


def test_mixed_number_keeps_its_whole_part_beside_the_stack():
    html = make_worksheet.stack_fractions("1 2/5")
    assert html == '1<span class="frac"><span>2</span><span>5</span></span>'


def test_text_from_the_pack_cannot_inject_html():
    assert make_worksheet.stack_fractions("a <b> c") == "a &lt;b&gt; c"


def test_both_pages_are_written(pack, tmp_path):
    made = make_worksheet.build(pack, tmp_path / "out")
    assert sorted(path.name for path in made) == ["answer-key.html", "worksheet.html"]


def test_worksheet_has_the_problems_but_no_answers_or_hints(pack, tmp_path):
    make_worksheet.build(pack, tmp_path / "out")
    sheet = read(tmp_path / "out", "worksheet.html")
    assert "seven times one hundred eleven" in sheet
    assert "777" not in sheet
    assert "First hint." not in sheet
    assert "Adds the denominators" not in sheet


def test_key_shows_the_answer_in_the_form_asked_for_with_its_unit(pack, tmp_path):
    make_worksheet.build(pack, tmp_path / "out")
    key = read(tmp_path / "out", "answer-key.html")
    assert make_worksheet.stack_fractions("1 2/5") + " miles" in key
    assert "777" in key


def test_key_has_all_three_hints_and_the_gap_the_pack_targets(pack, tmp_path):
    make_worksheet.build(pack, tmp_path / "out")
    key = read(tmp_path / "out", "answer-key.html")
    assert all(hint in key for hint in ("First hint.", "Second hint.", "Third hint."))
    assert "Adds the denominators too." in key


def test_spanish_pages_use_the_spanish_text(pack, tmp_path):
    make_worksheet.build(pack, tmp_path / "out", lang="es")
    sheet = read(tmp_path / "out", "worksheet.html")
    assert "Sumar quintos" in sheet and "Maya corrio" in sheet
    assert "Maya ran" not in sheet
    assert "millas" in read(tmp_path / "out", "answer-key.html")


def test_side_by_side_pages_carry_both_languages(pack, tmp_path):
    make_worksheet.build(pack, tmp_path / "out", lang="both")
    sheet = read(tmp_path / "out", "worksheet.html")
    assert "Maya ran" in sheet and "Maya corrio" in sheet


def test_pack_with_a_wrong_answer_makes_no_pages(pack, tmp_path):
    pack.write_text(PACK.replace('answer = "7/5"', 'answer = "7/10"'), encoding="utf-8")
    with pytest.raises(make_worksheet.NotConfirmed, match="p1"):
        make_worksheet.build(pack, tmp_path / "out")
    assert not (tmp_path / "out").exists()


def test_problem_with_no_text_in_the_language_asked_for_is_refused(pack, tmp_path):
    pack.write_text(PACK.replace('es = "Cuanto es siete por ciento once?"\n', ""), encoding="utf-8")
    with pytest.raises(check_pack.PackError, match="p2"):
        make_worksheet.build(pack, tmp_path / "out", lang="es")


def test_problem_with_fewer_than_three_hints_is_refused(pack, tmp_path):
    pack.write_text(PACK.replace('en = ["A.", "B.", "C."]', 'en = ["A.", "B."]'), encoding="utf-8")
    with pytest.raises(check_pack.PackError, match="three hints"):
        make_worksheet.build(pack, tmp_path / "out")


def test_command_line_writes_the_pages_and_exits_0(pack, tmp_path):
    done = subprocess.run([sys.executable, str(SCRIPT), str(pack), "--out", str(tmp_path / "out"), "--lang", "both"],
                          capture_output=True, text=True)
    assert done.returncode == 0, done.stdout + done.stderr
    assert (tmp_path / "out" / "answer-key.html").exists()


def test_command_line_exits_1_and_writes_nothing_for_a_wrong_answer(pack, tmp_path):
    pack.write_text(PACK.replace('answer = "777"', 'answer = "778"'), encoding="utf-8")
    done = subprocess.run([sys.executable, str(SCRIPT), str(pack), "--out", str(tmp_path / "out")],
                          capture_output=True, text=True)
    assert done.returncode == 1
    assert not (tmp_path / "out").exists()


def themed(pack, text):
    """Put a top-level line at the start of the test pack."""
    pack.write_text(text + "\n" + PACK, encoding="utf-8")


def test_a_pack_with_no_theme_is_drawn_in_the_classic_look(pack, tmp_path):
    make_worksheet.build(pack, tmp_path / "out")
    sheet = read(tmp_path / "out", "worksheet.html")
    assert "theme-classic" in sheet and "Practice" in sheet


def test_football_level_names_appear_on_the_worksheet(pack, tmp_path):
    themed(pack, 'theme = "football"')
    make_worksheet.build(pack, tmp_path / "out")
    sheet = read(tmp_path / "out", "worksheet.html")
    assert "theme-football" in sheet and "Warm-up" in sheet and "Overtime" in sheet


def test_spanish_pages_use_the_themes_spanish_level_names(pack, tmp_path):
    themed(pack, 'theme = "football"')
    make_worksheet.build(pack, tmp_path / "out", lang="es")
    assert "Tiempo extra" in read(tmp_path / "out", "worksheet.html")


def test_a_pack_that_names_an_unknown_theme_makes_no_pages(pack, tmp_path):
    themed(pack, 'theme = "dinosaurs"')
    with pytest.raises(check_pack.PackError, match="dinosaurs"):
        make_worksheet.build(pack, tmp_path / "out")
    assert not (tmp_path / "out").exists()


def test_a_themes_own_colour_reaches_the_page(pack, tmp_path):
    pack.write_text(PACK + '\n[theme]\nbase = "classic"\naccent = "#AA3300"\n', encoding="utf-8")
    make_worksheet.build(pack, tmp_path / "out")
    assert "#AA3300" in read(tmp_path / "out", "worksheet.html")


def test_the_worksheet_answer_line_carries_the_unit(pack, tmp_path):
    make_worksheet.build(pack, tmp_path / "out")
    assert "miles" in read(tmp_path / "out", "worksheet.html")


def test_the_worksheet_has_a_score_box_out_of_the_number_of_problems(pack, tmp_path):
    make_worksheet.build(pack, tmp_path / "out")
    assert "/ 2" in read(tmp_path / "out", "worksheet.html")


def test_the_key_lists_every_answer_at_a_glance_in_order(pack, tmp_path):
    make_worksheet.build(pack, tmp_path / "out")
    key = read(tmp_path / "out", "answer-key.html")
    glance = key.split('class="glance"', 1)[1].split("</section>", 1)[0]
    first, second = make_worksheet.stack_fractions("1 2/5"), "777"
    assert first in glance and second in glance and glance.index(first) < glance.index(second)


def test_colours_and_grids_print_instead_of_being_dropped_by_the_browser(pack, tmp_path):
    make_worksheet.build(pack, tmp_path / "out")
    sheet = read(tmp_path / "out", "worksheet.html")
    assert "print-color-adjust: exact" in sheet and "size: letter" in sheet


def test_challenge_problems_get_more_room_to_work_than_practice(pack, tmp_path):
    make_worksheet.build(pack, tmp_path / "out")
    sheet = read(tmp_path / "out", "worksheet.html")
    assert "--space: 1.5in" in sheet and "--space: 2.5in" in sheet
