"""Every sample in the repository must hold up: answers confirmed, both languages, a lesson that lays out cleanly.

CI runs this on each change, then publishes the samples as the project's website.
"""
import importlib.util
from pathlib import Path

import pytest

import check_pack
import make_worksheet

SAMPLES = sorted(path.parent for path in (Path(__file__).parent.parent / "samples").glob("*/pack.toml"))


def test_there_are_samples_for_grade_4_content_and_for_middle_school_content():
    grades = {check_pack.load_pack(sample / "pack.toml")["grade"] for sample in SAMPLES}
    assert 4 in grades and grades & {6, 7, 8}


@pytest.mark.parametrize("sample", SAMPLES, ids=lambda sample: sample.name)
def test_every_answer_in_the_sample_is_confirmed(sample):
    for result in check_pack.check_file(sample / "pack.toml"):
        assert result.ok, f"{result.id}: {result.notes}"


@pytest.mark.parametrize("sample", SAMPLES, ids=lambda sample: sample.name)
def test_the_sample_names_its_benchmarks_and_prints_in_both_languages(sample, tmp_path):
    assert check_pack.load_pack(sample / "pack.toml")["benchmarks"]
    assert len(make_worksheet.build(sample / "pack.toml", tmp_path, lang="both")) == 2


@pytest.mark.parametrize("sample", [sample for sample in SAMPLES if (sample / "lesson.py").exists()], ids=lambda sample: sample.name)
@pytest.mark.parametrize("lang", ["en", "es", "both"])
def test_the_sample_lesson_lays_out_cleanly_in_each_language(sample, lang, tmp_path, monkeypatch):
    manim = pytest.importorskip("manim")
    import render_lesson
    source = (sample / "lesson.py").read_text(encoding="utf-8")
    monkeypatch.setenv("KIT_LANG", lang)
    monkeypatch.delenv("KIT_LAYOUT_REPORT", raising=False)
    space = {}
    exec(source, space)
    with manim.tempconfig({"dry_run": True, "media_dir": str(tmp_path), "verbosity": "ERROR", "progress_bar": "none"}):
        scene = space[render_lesson.scene_names(source)[0]]()
        scene.render()
    assert scene.layout_problems == []
    assert scene.confirmed


def test_at_least_one_sample_has_a_lesson():
    assert any((sample / "lesson.py").exists() for sample in SAMPLES)


def test_there_is_a_sample_drawn_in_a_theme_other_than_classic():
    import themes
    assert any(themes.resolve(check_pack.load_pack(sample / "pack.toml").get("theme"))["name"] != "classic" for sample in SAMPLES)
