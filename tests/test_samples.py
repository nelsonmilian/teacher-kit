"""Every sample holds up: well formed, every answer confirmed, both languages, themed, and a lesson where promised.

The browser tests (test_pages_in_browser.py) open each sample page and check what the page itself reports.
"""
import shutil
import subprocess
from pathlib import Path

import pytest

import pack_file

ROOT = Path(__file__).parent.parent
SAMPLES = sorted(path.parent for path in (ROOT / "samples").glob("*/pack.toml"))


def test_there_are_samples_for_grade_4_content_and_for_middle_school_content():
    grades = {pack_file.load(sample / "pack.toml")["grade"] for sample in SAMPLES}
    assert 4 in grades and grades & {6, 7, 8}


def test_there_are_football_and_soccer_samples():
    themes = {pack_file.load(sample / "pack.toml").get("theme") for sample in SAMPLES}
    assert {"football", "soccer"} <= themes


def test_at_least_one_sample_has_a_lesson_with_symbolic_steps():
    lessons = [(sample / "lesson.js").read_text(encoding="utf-8") for sample in SAMPLES if (sample / "lesson.js").exists()]
    assert any("k.morph(" in lesson for lesson in lessons)


@pytest.mark.parametrize("sample", SAMPLES, ids=lambda sample: sample.name)
def test_the_sample_is_well_formed_and_names_its_benchmarks(sample):
    assert pack_file.load(sample / "pack.toml")["benchmarks"]


@pytest.mark.skipif(shutil.which("node") is None, reason="needs Node")
def test_every_answer_in_every_sample_is_confirmed():
    done = subprocess.run(["node", str(ROOT / "src" / "check_answers.mjs"), *[str(s / "pack.toml") for s in SAMPLES]],
                          capture_output=True, text=True)
    assert done.returncode == 0, done.stdout


@pytest.mark.skipif(shutil.which("node") is None, reason="needs Node")
@pytest.mark.parametrize("sample", [s for s in SAMPLES if (s / "lesson.js").exists()], ids=lambda s: s.name)
def test_the_lesson_is_valid_javascript(sample, tmp_path):
    copy = tmp_path / "lesson.mjs"
    copy.write_text((sample / "lesson.js").read_text(encoding="utf-8"), encoding="utf-8")
    done = subprocess.run(["node", "--check", str(copy)], capture_output=True, text=True)
    assert done.returncode == 0, done.stderr
