"""Every sample holds up: well formed, every answer confirmed, both languages, themed, and a lesson where promised.

The browser tests (test_pages_in_browser.py) open each sample page and check what the page itself reports.
"""
import shutil
import subprocess
import tomllib
from pathlib import Path

import pytest

import lesson_plan
import pack_file

ROOT = Path(__file__).parent.parent
SAMPLES = sorted(path.parent for path in (ROOT / "samples").glob("*/pack.toml"))


def test_there_are_samples_for_grade_4_content_and_for_middle_school_content():
    grades = {pack_file.load(sample / "pack.toml")["grade"] for sample in SAMPLES}
    assert 4 in grades and grades & {6, 7, 8}


def test_there_are_football_and_soccer_samples_and_one_with_a_theme_of_its_own():
    themes = [pack_file.load(sample / "pack.toml").get("theme") for sample in SAMPLES]
    names = {theme if isinstance(theme, str) else "custom" for theme in themes if theme}
    assert {"football", "soccer", "custom"} <= names


def test_at_least_one_sample_has_a_lesson_with_symbolic_steps():
    lessons = [(sample / "lesson.js").read_text(encoding="utf-8") for sample in SAMPLES if (sample / "lesson.js").exists()]
    assert any("k.morph(" in lesson for lesson in lessons)


def _standards(path):
    """The standards a sample cites, as the catalogs resolved them: [(framework, code)]."""
    _, citations = pack_file.load_cited(path)
    return [(group["framework"], entry["code"]) for group in citations["groups"] for entry in group.get("standards", {}).get("codes", [])]


@pytest.mark.parametrize("sample", SAMPLES, ids=lambda sample: sample.name)
def test_the_sample_is_well_formed_and_names_the_standards_it_works_to(sample):
    warnings = []
    pack, citations = pack_file.load_cited(sample / "pack.toml", warnings=warnings)
    assert citations["format_version"] == 2 and warnings == [], "the samples show the format the guides teach, with nothing legacy"
    assert _standards(sample / "pack.toml") or pack.get("standard")


@pytest.mark.parametrize("plan", sorted(ROOT.glob("samples/*/plan.toml")), ids=lambda plan: plan.parent.name)
def test_each_sample_plan_is_written_in_version_two(plan):
    warnings = []
    lesson_plan.load(plan, warnings=warnings)
    assert tomllib.loads(plan.read_text(encoding="utf-8"))["format_version"] == 2 and warnings == []


def test_one_sample_has_things_to_do_and_to_print_and_works_to_a_standard_from_outside_the_benchmarks():
    packs = [(sample, pack_file.load(sample / "pack.toml")) for sample in SAMPLES]
    hands = [(sample, pack) for sample, pack in packs if pack.get("activity") and pack.get("material")]
    assert hands, "a sample with an activity card and pages to print"
    assert any(("us-fl.early-learning-math-2017", "V.D.1") in _standards(sample / "pack.toml") and pack_file.is_pre_k(pack.get("grade"))
               for sample, pack in hands), "for pre-K, citing its standard from Florida's early learning catalog"
    hands = [pack for _, pack in hands]
    assert any(isinstance(problem.get("figure", {}).get("mark"), list) for pack in hands for problem in pack.get("problem", [])), \
        "its sheet has the child mark things in more than one way"


@pytest.mark.skipif(shutil.which("node") is None, reason="needs Node")
def test_every_answer_in_every_sample_is_confirmed():
    done = subprocess.run(["node", str(ROOT / "src" / "check_answers.mjs"), *[str(s / "pack.toml") for s in SAMPLES]],
                          capture_output=True, text=True)
    assert done.returncode == 0, done.stdout


@pytest.mark.skipif(shutil.which("node") is None, reason="needs Node")
def test_at_least_one_sample_tells_its_lesson_as_a_story():
    assert any((sample / "story.js").exists() for sample in SAMPLES)


@pytest.mark.parametrize("script", [s / name for s in SAMPLES for name in ("lesson.js", "story.js") if (s / name).exists()],
                         ids=lambda path: f"{path.parent.name}/{path.name}")
def test_the_lesson_is_valid_javascript(script, tmp_path):
    copy = tmp_path / "lesson.mjs"
    copy.write_text(script.read_text(encoding="utf-8"), encoding="utf-8")
    done = subprocess.run(["node", "--check", str(copy)], capture_output=True, text=True)
    assert done.returncode == 0, done.stderr


@pytest.mark.parametrize("sample", SAMPLES, ids=lambda sample: sample.name)
def test_the_sample_keeps_its_pictures_in_its_own_folder(sample):
    """Its worksheet, its lesson or story as it plays, its plan, and a book in each of its languages to print:
    tools/build_sample_pictures.py makes them."""
    pack = pack_file.load(sample / "pack.toml")
    wanted = ["worksheet.png"] + [picture for source, picture in (("lesson.js", "lesson.gif"), ("story.js", "story.gif"),
                                                                  ("plan.toml", "plan.png"), ("plan.toml", "plan.pdf")) if (sample / source).exists()]
    wanted += [f"book-{lang}.pdf" for lang in pack["langs"]] if pack_file.is_book(pack) else []
    missing = [picture for picture in wanted if not (sample / picture).exists()]
    assert not missing, f"run python3 tools/build_sample_pictures.py {sample.name} for {', '.join(missing)}"
