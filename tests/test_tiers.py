"""What the agent hands a teacher, and what it may carry: the tiers in docs/architecture-tiers.md.

Every artifact the agent makes for a teacher has its math worked out and checked when it is built, and carries no
engine to work math out as it runs and nothing that grades a typed answer. Answering on screen is kept as it is and
offered to no one, in files of its own that only its own page loads. Where an artifact does not keep to its tier yet,
NOT_YET names it with the step of the plan that ends it, and the test holds that list to exactly what is true: a step
done takes its lines out, and nothing new joins.
"""
import re
from pathlib import Path

import pytest

import build_page
import lesson_plan

ROOT = Path(__file__).resolve().parent.parent
FIXTURES = ROOT / "tests" / "fixtures"
SAMPLES = ROOT / "samples"

# What answering on screen puts in a page: the engine that works an answer out as the page runs, the whole pack to
# read a typed answer against, a box to type in (drawn inside the page's data, so its quotes are escaped), what the
# page says of a typed answer, and the code that reads the box.
CARRIES = {
    "the engine": 'id="kit-core"',
    "the pack": 'id="kit-pack"',
    "a box to answer": 'class=\\"on-screen\\"',
    "the words of a box": '"checkTyped":',
    "the code that reads a box": "function answerTyped",
}

# Each artifact the agent makes for a teacher, built as the agent builds it.
ARTIFACTS = {
    "a teacher page": lambda: build_page.build(FIXTURES / "versions_pack.toml"),
    "a printable student sheet": lambda: build_page.build(FIXTURES / "versions_pack.toml", students=True),
    "a book for young children": lambda: build_page.build(SAMPLES / "princess-drawing-book" / "pack.toml", lang="en"),
    "a lesson plan": lambda: lesson_plan.build(FIXTURES / "example_plan.toml"),
    "a lesson": lambda: build_page.build(SAMPLES / "fractions-same-denominator" / "pack.toml",
                                         SAMPLES / "fractions-same-denominator" / "lesson.js"),
    "a story": lambda: build_page.build(SAMPLES / "fractions-dino-dig" / "pack.toml",
                                        story_path=SAMPLES / "fractions-dino-dig" / "story.js"),
}

# Steps 2 and 3 are done (docs/architecture-tiers.md): every artifact keeps to its tier.
NOT_YET = {}


def carried(html):
    return {name for name, mark in CARRIES.items() if mark in html}


@pytest.mark.parametrize("artifact", ARTIFACTS)
def test_what_the_agent_hands_a_teacher_carries_no_engine_and_no_grader(artifact):
    expected = {name for (which, name) in NOT_YET if which == artifact}
    assert carried(ARTIFACTS[artifact]()) == expected, (
        f"{artifact} carries what answering on screen needs; see docs/architecture-tiers.md. Known, with the step "
        f"that ends it: {sorted(expected) or 'nothing'}")


def test_the_frozen_page_to_answer_on_screen_carries_all_of_it():
    # The marks find what they look for: the one page built to answer on screen carries every one of them.
    html = build_page.build(FIXTURES / "versions_pack.toml", students=True, on_screen=True)
    assert carried(html) == set(CARRIES)


GRADER = re.compile(r"\b(gradeTyped|gradeTypedIn|typedFits|structuredFits)\b")
# Who reads a typed answer: the engine that defines the reading, the frozen box in web/onscreen.js, and two audits
# that ask the box only when it is on (KIT_ANSWER_BOX=1, docs/architecture-tiers.md). The box's own tests in web/test
# are the rest. The skills' copies of web/ are kept equal to it by tools/sync_skills.py.
GRADER_CALLERS = {"web/core.js", "web/onscreen.js", "tools/standard_audit/example_report.mjs", "tools/verify_cases.mjs"}


def test_only_the_frozen_box_its_audits_and_its_tests_read_a_typed_answer():
    found = set()
    for top in ("src", "web", "tools", "tests", "components", "rust/crates"):
        for path in (ROOT / top).rglob("*"):
            if path.suffix in (".py", ".js", ".mjs", ".rs") and path.is_file() and path != Path(__file__).resolve():
                if GRADER.search(path.read_text(encoding="utf-8", errors="replace")):
                    found.add(path.relative_to(ROOT).as_posix())
    assert {name for name in found if not name.startswith("web/test/")} == GRADER_CALLERS


# Answering on screen in its own files (step 3): the box, its styles and its words are drawn only in
# web/onscreen_draw.js, which the build loads only for a pack built to answer on screen, and only web/onscreen.js,
# which only that page carries, reads the box and the pack in the page. Taking it away is deleting the two.
OWN_FILES = {
    "web/onscreen_draw.js": ['class="on-screen', ".kit-sheet .on-screen", "onScreenNote", "checkTyped:", "linear-screen"],
    "web/onscreen.js": ['"kit-pack"', "function answerTyped", "function labelTyped", "function previewRay"],
}


def test_answering_on_screen_is_in_files_of_its_own():
    for path in sorted((ROOT / "web").glob("*.js")):
        name, text = path.relative_to(ROOT).as_posix(), path.read_text(encoding="utf-8")
        for owner, marks in OWN_FILES.items():
            for mark in marks:
                assert (mark in text) == (name == owner), f"{name} {'lacks' if name == owner else 'has'} {mark!r}"
    # Each is loaded once, and only for a page built to answer on screen.
    build = (ROOT / "src" / "build_page.py").read_text(encoding="utf-8")
    assert build.count("'onscreen.js'") == 1 and "onscreen_draw" not in build
    assert re.search(r"    if on_screen:\n        scripts\.append\(f\"<script>\{_code_safe\(\(WEB / 'onscreen\.js'\)", build)
    draw = (ROOT / "src" / "check_answers.mjs").read_text(encoding="utf-8")
    assert draw.count('"onscreen_draw.js"') == 2
    assert 'if (parsed.on_screen) vm.runInContext(readFileSync(join(web, "onscreen_draw.js"), "utf8")' in draw


def test_no_skill_offers_answering_on_screen():
    # The agent offers artifacts, and answering on screen is not one of them: no skill names it, and the format
    # guide, which still says how it is built, says it is built only when asked for.
    for skill in sorted(ROOT.glob("components/*/skills/*/SKILL.md")):
        assert not re.search(r"on.screen", skill.read_text(encoding="utf-8"), re.I), skill.relative_to(ROOT)
    guide = (ROOT / "reference" / "pack-format.md").read_text(encoding="utf-8")
    paragraphs = [p for p in guide.split("\n\n") if "--on-screen" in p]
    assert paragraphs and all("only when asked" in p for p in paragraphs)
