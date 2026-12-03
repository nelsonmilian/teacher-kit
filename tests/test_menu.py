"""The animation menu: the tables in the animation guide read as data, and the page of pictures made from them."""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import build_menu  # noqa: E402

GALLERY = ROOT / "docs" / "animation-menu"


def test_every_row_of_the_guides_tables_is_an_option():
    options = build_menu.options()
    names = [option["name"] for option in options]
    assert len(options) >= 60, len(options)
    for name in ("Number line", "A pen draws it", "One shape turns into another", "Box", "Zoom in on one place"):
        assert name in names, name
    assert {option["kind"] for option in options} == {"Picture", "Motion"}
    assert all(option["codes"] and option["section"] for option in options)


def test_a_table_headed_picture_holds_pictures_and_one_headed_motion_holds_motions():
    kinds = {option["name"]: option["kind"] for option in build_menu.options()}
    assert kinds["Number line"] == "Picture"
    assert kinds["Box"] == "Picture"          # under Solids, which has a table of each kind
    assert kinds["A solid turns"] == "Motion"
    assert kinds["A pen draws it"] == "Motion"


def test_every_option_has_a_file_name_of_its_own():
    files = [option["file"] for option in build_menu.options()]
    assert len(set(files)) == len(files)
    for option in build_menu.options():
        ending = ".png" if option["kind"] == "Picture" else ".gif"
        assert re.fullmatch(r"[a-z0-9-]+" + re.escape(ending), option["file"]), option["file"]


def test_what_an_option_suits_is_the_first_sentence_of_its_row_in_words_a_teacher_reads_without_code():
    # The first sentence of the guide's middle column says what the part is good for. Anything after it tells the
    # assistant how to use the part, which a teacher does not need.
    for option in build_menu.options():
        assert option["suits"].endswith("."), option["name"]
        assert "`" not in option["suits"], (option["name"], option["suits"])
    suits = {option["name"]: option["suits"] for option in build_menu.options()}
    assert suits["Number line"] == "Counting on and back, negative numbers, rounding."
    assert suits["Two things swap"] == "Order does not matter: 3 × 5 and 5 × 3."
    assert suits["Your own drawing"] == "The thing the lesson is about: a coin, an apple, a slice."
    assert suits["Sphere"] == "A ball."


def test_the_lesson_that_plays_the_menu_runs_each_options_code_as_the_guide_writes_it():
    options = build_menu.options()
    lesson = build_menu.lesson(options)
    assert "export default async function lesson(k, M) {" in lesson
    for option in options:
        for code in option["codes"]:
            assert code in lesson, option["name"]


def test_a_motion_starts_with_what_it_acts_on_already_on_the_stage_and_brings_the_rest_itself():
    on_stage = {option["name"]: option["on_stage"] for option in build_menu.options()}
    assert on_stage["Wiggles"] == ["eq"]
    assert on_stage["A pen draws it"] == []                       # the pen draws the shape onto the stage
    assert on_stage["One shape turns into another"] == ["shape"]  # the other shape arrives by the change
    assert on_stage["A solid fades in"] == []
    assert on_stage["A solid turns"] == ["solid"]


def test_the_menu_page_is_in_step_with_the_guide_and_every_picture_it_shows_is_in_the_repo():
    # Change a table in the guide and this fails until `python3 tools/build_menu.py` has made the page again.
    options = build_menu.options()
    again = "the guide's tables have changed: run python3 tools/build_menu.py"
    assert (GALLERY / "README.md").read_text(encoding="utf-8") == build_menu.page(options), again
    for option in options:
        assert (GALLERY / option["file"]).is_file(), f"{option['file']}: {again}"


def test_the_menu_page_names_every_option_beside_its_picture():
    options = build_menu.options()
    page = build_menu.page(options)
    for option in options:
        assert f'<img src="{option["file"]}"' in page, option["name"]
        assert f"<b>{option['name']}</b>" in page, option["name"]
    assert "`" not in page.split("\n## ", 1)[1], "the menu is for teachers: no code in it"


def test_the_readme_shows_only_pictures_the_menu_still_has():
    # A picture's file name comes from its row's name in the guide, so renaming a row could leave the README showing nothing.
    shown = re.findall(r"docs/animation-menu/[\w.-]+", (ROOT / "README.md").read_text(encoding="utf-8"))
    assert "docs/animation-menu/README.md" in shown, "the README links to the menu"
    assert len(shown) >= 4, "and shows a few of its pictures"
    for path in shown:
        assert (ROOT / path).is_file(), path
