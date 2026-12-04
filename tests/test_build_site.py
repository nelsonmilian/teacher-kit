"""The website is the sample pages, built by the same code that builds a teacher's page, with a front page."""
import sys
from pathlib import Path

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "tools"))

import build_site  # noqa: E402
import pack_file  # noqa: E402

SAMPLES = sorted(path.parent for path in (ROOT / "samples").glob("*/pack.toml"))


def test_every_sample_gets_its_own_page(tmp_path):
    build_site.build(ROOT / "samples", tmp_path)
    for sample in SAMPLES:
        page = (tmp_path / f"{sample.name}.html").read_text(encoding="utf-8")
        assert page.startswith("<!doctype html>") and 'id="kit-pack"' in page


def test_the_front_page_links_every_sample_and_its_tabs(tmp_path):
    build_site.build(ROOT / "samples", tmp_path)
    front = (tmp_path / "index.html").read_text(encoding="utf-8")
    for sample in SAMPLES:
        title = pack_file.load(sample / "pack.toml")["title"]["en"]
        assert title in front and f'href="{sample.name}.html#key"' in front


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
