"""Mechanically enforced repository lints and invariants moved out of prose into executable tests."""
import ast
import json
import re
import subprocess
import sys
from pathlib import Path

import pytest

import build_page
import lesson_plan
import pack_file
import privacy_scan

ROOT = Path(__file__).parent.parent
KEBAB = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
SNAKE_FUNC = re.compile(r"^_*[a-z][a-z0-9_]*_*$")


def test_sample_and_skill_folders_use_lowercase_hyphenated_names():
    parents = [
        ROOT / "samples",
        ROOT / "plugins" / "teacher-kit" / "skills",
        *(ROOT / "components").glob("*/skills"),
    ]
    for parent in parents:
        for folder in sorted(parent.iterdir()):
            if folder.is_dir():
                assert KEBAB.match(folder.name), f"Folder must be lowercase-hyphenated: {folder.relative_to(ROOT)}"


def test_python_sources_use_four_spaces_no_tabs_and_snake_case_functions():
    for folder in ("src", "tools"):
        for path in sorted((ROOT / folder).glob("*.py")):
            source = path.read_text(encoding="utf-8")
            assert "\t" not in source, f"Tab indentation in {path.relative_to(ROOT)}"
            tree = ast.parse(source)
            for node in ast.walk(tree):
                if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                    assert SNAKE_FUNC.match(node.name), f"{path.relative_to(ROOT)}:{node.lineno} def {node.name} is not snake_case"
    for path in sorted((ROOT / "tests").glob("*.py")):
        assert "\t" not in path.read_text(encoding="utf-8"), f"Tab indentation in {path.relative_to(ROOT)}"


def test_javascript_sources_use_spaces_not_tabs():
    js_files = list((ROOT / "web").rglob("*.js")) + list((ROOT / "web").rglob("*.mjs")) + list((ROOT / "src").glob("*.mjs"))
    for path in sorted(js_files):
        assert "\t" not in path.read_text(encoding="utf-8"), f"Tab indentation in {path.relative_to(ROOT)}"


def test_committed_samples_contain_no_student_identifying_information():
    for path in sorted((ROOT / "samples").glob("*/*.toml")):
        stops = [finding for finding in privacy_scan.scan(path.read_text(encoding="utf-8")) if finding.stop]
        assert not stops, f"{path.relative_to(ROOT)}: {stops}"


def test_pack_file_rejects_student_identifying_information(tmp_path):
    from test_pack_file import GOOD, write
    bad = GOOD.replace("Maya ran", "Student: Maya ran")
    with pytest.raises(pack_file.PackError, match="identify a student"):
        pack_file.load(write(tmp_path, bad))


def test_pack_file_rejects_example_text_duplicated_in_problem(tmp_path):
    from test_pack_file import GOOD, write
    bad = GOOD.replace(
        'en = "Maya ran 3/5 of a mile and then 4/5 of a mile."',
        'en = "Ana walked 2/5 of a mile, then 3/5 of a mile. How far in all?"',
    )
    with pytest.raises(pack_file.PackError, match="same text as the worked example"):
        pack_file.load(write(tmp_path, bad))


def test_pack_and_plan_schema_cli_matches_live_constants():
    done_pack = subprocess.run([sys.executable, str(ROOT / "src" / "pack_file.py"), "--schema"], capture_output=True, text=True)
    assert done_pack.returncode == 0, done_pack.stderr
    pack_schema = json.loads(done_pack.stdout)
    assert set(pack_schema["pictures"]) == set(pack_file.PICTURES)
    assert pack_schema["forms"] == list(pack_file.FORMS)
    assert pack_schema["things"] == list(pack_file.THINGS)

    done_plan = subprocess.run([sys.executable, str(ROOT / "src" / "lesson_plan.py"), "--schema"], capture_output=True, text=True)
    assert done_plan.returncode == 0, done_plan.stderr
    plan_schema = json.loads(done_plan.stdout)
    assert plan_schema["methods"] == list(lesson_plan.METHODS)
    assert plan_schema["phases"] == list(lesson_plan.PHASES)


@pytest.mark.parametrize("snippet, match", [
    ('export default async function lesson(k, M) { new M.BarChart({}); }', "unsupported"),
    ('export default async function lesson(k, M) { new M.ValueTracker(0); }', "unsupported"),
    ('export default async function lesson(k, M) { new M.Text({ text: "hi" }); }', "k.label and k.tex"),
    ('export default async function lesson(k, M) { k.scene.camera.frame.scale(2); }', "k.zoom"),
    ('export default async function lesson(k, M) { await k.tex("2p + 1 = 7"); }', "italic p"),
])
def test_build_page_catches_forbidden_lesson_patterns(snippet, match):
    with pytest.raises(pack_file.PackError, match=match):
        build_page.check_lesson_source(snippet)


def test_build_page_allows_latex_commands_starting_with_p():
    build_page.check_lesson_source(
        'export default async function lesson(k, M) { await k.tex("\\\\pi r^2 + \\\\text{cups}"); await k.say("Area"); }'
    )


@pytest.mark.parametrize("snippet, match", [
    ('export default function story(S) { return { beats: [], camera: [] }; }', "draw"),
    ('export default function story(S) { return { look: "neon", beats: [], camera: [], draw() {} }; }', "unknown look"),
    ('export default function story(S) { return { beats: [], camera: [[0, 640, 360, 1, "bounce"]], draw() {} }; }', "camera ease"),
])
def test_build_page_catches_invalid_story_patterns(snippet, match):
    with pytest.raises(pack_file.PackError, match=match):
        build_page.check_story_source(snippet)


def test_all_sample_lessons_and_stories_pass_static_checks_and_declare_their_math():
    # The agent learns from the samples: each declares its math for the build to work out, and works none out as it plays.
    for path in sorted((ROOT / "samples").glob("*/lesson.js")):
        source = path.read_text(encoding="utf-8")
        build_page.check_lesson_source(source)
        assert "export const checked = {" in source, f"{path.relative_to(ROOT)} must declare its math in checked"
    for path in sorted((ROOT / "samples").glob("*/story.js")):
        source = path.read_text(encoding="utf-8")
        build_page.check_story_source(source)
        assert "export const checked = {" in source, f"{path.relative_to(ROOT)} must declare its math in checked"


def test_build_page_catches_single_language_say_in_bilingual_pack():
    with pytest.raises(pack_file.PackError, match="2 languages"):
        build_page.check_lesson_source(
            'export default async function lesson(k, M) { await k.say("Only English."); }',
            lang_count=2,
        )
    build_page.check_lesson_source(
        'export default async function lesson(k, M) { await k.say("English.", "Español."); }',
        lang_count=2,
    )


def test_pack_format_has_no_stale_picture_contradiction():
    guide = ROOT / "reference" / "pack-format.md"
    text = guide.read_text(encoding="utf-8")
    assert "It draws no graph on axes, no bar graph" not in text, "Stale contradiction in reference/pack-format.md"


def test_no_broken_internal_markdown_links():
    link_re = re.compile(r"\]\(([^)#:]+\.md)(?:#[^)]*)?\)")
    for path in (ROOT / "README.md", ROOT / "CONTRIBUTING.md", ROOT / "AGENTS.md"):
        text = path.read_text(encoding="utf-8")
        for target in link_re.findall(text):
            resolved = (path.parent / target).resolve()
            assert resolved.exists(), f"Broken markdown link in {path.name}: {target}"


def test_every_guide_a_source_names_is_in_the_repo():
    # A guide named in a comment, a skill or a docstring must still exist: a guide that was removed leaves the
    # agent, or the next reader, looking for it. The changelog keeps the names of guides that are gone, and the
    # skill copies are checked through their sources.
    tracked = subprocess.run(["git", "ls-files"], cwd=ROOT, capture_output=True, text=True, check=True).stdout.split()
    guides = {Path(name).name for name in tracked if name.endswith(".md")}
    named = re.compile(r"[A-Za-z0-9_-]+\.md\b")
    missing = []
    for name in tracked:
        if name == "CHANGELOG.md" or name.startswith(("plugins/", "tests/fixtures/")):
            continue
        if Path(name).suffix not in {".md", ".py", ".mjs", ".js", ".toml", ".json", ".rs", ".html", ".txt"}:
            continue
        path = ROOT / name
        if not path.is_file():
            continue
        for number, line in enumerate(path.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
            missing += [f"{name}:{number} names {guide}" for guide in named.findall(line) if guide not in guides]
    assert not missing, "Guides named but not in the repo:\n" + "\n".join(missing)


def test_a_link_in_a_lessons_string_is_not_read_as_a_comment_hiding_the_code_after_it():
    # // in a string is part of the string: the rest of its line is still code, and still checked.
    with pytest.raises(pack_file.PackError, match="unsupported"):
        build_page.check_lesson_source('export default async function lesson(k, M) { await k.say("See https://example.org"); new M.BarChart({}); }')
    assert build_page._strip_js_comments('a("x // y"); // gone\nb(`${1} // z`); /* gone */ c()') == 'a("x // y"); \nb(`${1} // z`);  c()'


def test_the_page_builder_and_the_checker_hold_a_lesson_and_a_story_to_the_rules_in_one_file():
    rules = json.loads((ROOT / "src" / "play_rules.json").read_text(encoding="utf-8"))
    checker = (ROOT / "src" / "check_answers.mjs").read_text(encoding="utf-8")
    assert 'readFileSync(join(here, "play_rules.json")' in checker and "export\\\\s+default" not in checker
    assert build_page.STORY_LOOKS == tuple(rules["story_looks"]) and build_page.STORY_EASES == tuple(rules["story_eases"])
    stage = (ROOT / "web" / "stage.js").read_text(encoding="utf-8")
    assert re.search(r"var LOOKS = (\[[^\]]*\])", stage).group(1) == json.dumps(rules["story_looks"]).replace('", "', '", "')
    eases = re.search(r"var ease = \{(.*?)\n  \};", stage, re.S).group(1)
    assert sorted(re.findall(r"^\s*(\w+): function", eases, re.M)) == sorted(rules["story_eases"]), "the eases a story may name are the ones the stage draws"
