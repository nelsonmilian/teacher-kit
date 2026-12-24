"""The website is the sample pages, built by the same code that builds a teacher's page, with a front page."""
import html
import sys
from pathlib import Path

import pytest

pytestmark = pytest.mark.data("standards:us-fl.best-math-2025", "standards:us-fl.early-learning-math-2017")

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "tools"))

import build_site  # noqa: E402
import pack_file  # noqa: E402

SAMPLES = sorted(path.parent for path in (ROOT / "samples").glob("*/pack.toml"))


def test_every_sample_gets_its_own_page(tmp_path):
    build_site.build(ROOT / "samples", tmp_path)
    for sample in SAMPLES:
        page = (tmp_path / f"{sample.name}.html").read_text(encoding="utf-8")
        assert page.startswith("<!doctype html>") and 'id="kit-page"' in page


def test_the_front_page_links_every_sample_and_its_tabs(tmp_path):
    build_site.build(ROOT / "samples", tmp_path)
    front = (tmp_path / "index.html").read_text(encoding="utf-8")
    for sample in SAMPLES:
        pack = pack_file.load(sample / "pack.toml")
        assert html.escape(pack["title"]["en"]) in front and f'href="{sample.name}.html#key"' in front
        # The tab a book is printed from is called Book on its page, and so on the front page.
        tab = "Book" if pack_file.is_book(pack) else "Worksheet"
        assert f'href="{sample.name}.html#worksheet">{tab}</a>' in front


def test_a_sample_with_a_lesson_opens_on_it(tmp_path):
    build_site.build(ROOT / "samples", tmp_path)
    assert "window.KIT_LESSON = async function" in (tmp_path / "football-game-plan.html").read_text(encoding="utf-8")


def test_the_front_page_counts_the_answers_a_program_checks_and_not_the_open_problems(tmp_path):
    problems = [problem for sample in SAMPLES for problem in pack_file.load(sample / "pack.toml")["problem"]]
    assert any(problem.get("open") for problem in problems), "a sample shows an open problem"
    total = sum(1 for problem in problems if not problem.get("open"))
    assert build_site.build(ROOT / "samples", tmp_path) == total
    assert f"{total} answers" in (tmp_path / "index.html").read_text(encoding="utf-8")


def test_the_site_has_the_standards_map_and_links_it(tmp_path):
    build_site.build(ROOT / "samples", tmp_path)
    assert 'id="map-data"' in (tmp_path / "standards-map.html").read_text(encoding="utf-8")
    assert 'href="standards-map.html"' in (tmp_path / "index.html").read_text(encoding="utf-8")


def test_the_front_page_names_the_level_of_a_sample_in_words():
    assert build_site.level_name(6) == "Grade 6 content" and build_site.level_name(912) == "High school content"
    assert build_site.level_name("K") == "Kindergarten content"
    assert build_site.level_name("PK") == "Pre-K content"


def test_the_front_page_says_what_each_sample_is_for(tmp_path):
    # A young sheet has no `focus`: what it practises is in its line for the adult.
    build_site.build(ROOT / "samples", tmp_path)
    front = (tmp_path / "index.html").read_text(encoding="utf-8")
    assert "<p></p>" not in front
    young = [pack for pack in map(pack_file.load, (sample / "pack.toml" for sample in SAMPLES)) if pack_file.is_young(pack)]
    assert young, "a sample is a sheet for young children"
    for pack in young:
        assert build_site.html.escape(pack["for_adult"]["en"]) in front


PRE_K = '''
format_version = 2
grade = "PK"
sheet = "young"
langs = ["en"]

[title]
en = "Count to three"

[for_adult]
en = "Counting up to 3 things. Read the direction aloud."

[[problem]]
id = "frogs"
answer = "3"
check = "return figure.objects;"
figure = { objects = 3, as = "frog" }
choices = [2, 3]
[problem.text]
en = "Count the frogs. Circle the number."
'''


def test_a_sample_that_names_no_benchmark_has_no_stray_separator_on_the_front_page(tmp_path):
    # A pre-K pack names none: the kit holds no standards for four-year-olds.
    (tmp_path / "samples" / "count-to-three").mkdir(parents=True)
    (tmp_path / "samples" / "count-to-three" / "pack.toml").write_text(PRE_K, encoding="utf-8")
    build_site.build(tmp_path / "samples", tmp_path / "site")
    front = (tmp_path / "site" / "index.html").read_text(encoding="utf-8")
    assert '<p class="meta">Pre-K content</p>' in front


HANDS = PRE_K.split("[[problem]]", 1)[0] + """
[[activity]]
[activity.title]
en = "Hide and count"
[activity.goal]
en = "Say how many are in a small group at a glance."
[activity.need]
en = ["5 counters", "a cup"]
[activity.how]
en = ["Put 2 counters under the cup.", "Lift the cup for a moment. Ask how many."]

[[material]]
pieces = [1, 2, 3]
[material.title]
en = "Number cards"
"""


def test_a_sample_with_no_worksheet_links_what_it_has_and_adds_no_answers(tmp_path):
    (tmp_path / "samples" / "hide-and-count").mkdir(parents=True)
    (tmp_path / "samples" / "hide-and-count" / "pack.toml").write_text(HANDS, encoding="utf-8")
    assert build_site.build(tmp_path / "samples", tmp_path / "site") == 0
    front = (tmp_path / "site" / "index.html").read_text(encoding="utf-8")
    assert 'href="hide-and-count.html#activity">Activity card</a>' in front and 'href="hide-and-count.html#materials">To print</a>' in front
    assert "hide-and-count.html#worksheet" not in front and "hide-and-count.html#key" not in front


def test_high_school_is_named_whether_it_is_written_hs_or_912():
    assert build_site.level_name("HS") == build_site.level_name(912) == "High school content"
    assert build_site.level_name(10) == "Grade 10 content" and build_site.level_name("") == ""
