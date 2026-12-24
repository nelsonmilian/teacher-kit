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
        # tests/test_build_docs.py names temporary fixture files written under tmp_path, not repo guides.
        if name == "tests/test_build_docs.py":
            continue
        if Path(name).suffix not in {".md", ".py", ".mjs", ".js", ".toml", ".json", ".rs", ".html", ".txt"}:
            continue
        path = ROOT / name
        if not path.is_file():
            continue
        for number, line in enumerate(path.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
            # dist/signoff/to-fix.md is a gitignored runtime output path, not a repo guide.
            scanned = line.replace("dist/signoff/to-fix.md", "dist/signoff/to-fix")
            missing += [f"{name}:{number} names {guide}" for guide in named.findall(scanned) if guide not in guides]
    assert not missing, "Guides named but not in the repo:\n" + "\n".join(missing)


def test_a_link_in_a_lessons_string_is_not_read_as_a_comment_hiding_the_code_after_it():
    # // in a string is part of the string: the rest of its line is still code, and still checked.
    with pytest.raises(pack_file.PackError, match="unsupported"):
        build_page.check_lesson_source('export default async function lesson(k, M) { await k.say("See https://example.org"); new M.BarChart({}); }')
    assert build_page._strip_js_comments('a("x // y"); // gone\nb(`${1} // z`); /* gone */ c()') == 'a("x // y"); \nb(`${1} // z`);  c()'


def test_a_comment_inside_a_template_strings_interpolation_is_taken_out_too():
    # A word in a comment in ${ } is no call: it is taken out with the comment, as anywhere else in the code.
    assert build_page._strip_js_comments("k.say(`${ /* new M.BarChart */ n } and ${ m // note\n }`)") == "k.say(`${  n } and ${ m \n }`)"
    # A brace in a string or a comment in ${ } does not end it, and the text of its strings goes where strings go.
    assert build_page._code_only('k.say(`a ${ { b: "}" }.b /* } */ } c`); F(2)') == 'k.say(  { b: "" }.b   ``); F(2)'
    build_page.check_lesson_source("export default async function lesson(k, M) { await k.say(`${ /* new M.BarChart */ 1 }`); }")
    with pytest.raises(pack_file.PackError, match="unsupported"):
        build_page.check_lesson_source("export default async function lesson(k, M) { await k.say(`${ new M.BarChart({}) }`); }")


# A lesson or a story that breaks each rule of play_rules.json: (kind, source, languages of its pack).
_BROKEN_PLAY = [
    ("lesson", "export async function lesson(k, M) { }", 1),
    ("lesson", "export default async function lesson(k, M) { new M.BarChart({}); new M.Flash(); }", 1),
    ("lesson", 'export default async function lesson(k, M) { new M.Text({ text: "hi" }); new M.MathTex("x"); }', 1),
    ("lesson", "export default async function lesson(k, M) { k.scene.camera.frame.scale(2); }", 1),
    ("lesson", 'export default async function lesson(k, M) { await k.tex("2p + 1 = 7"); }', 1),
    ("lesson", 'export default async function lesson(k, M) { await k.say("Only English."); }', 2),
    ("lesson", "export default async function lesson(k, M) { const half = F(1, 2); await k.say(`${k.value(half)}`); }", 1),
    ("lesson", "export default async function lesson(k, M) { }\nexport const extra = 1;", 1),
    ("story", "export default function story(S) { return { beats: [], camera: [] }; }", 1),
    ("story", 'export default function story(S) { return { look: "neon", beats: [], camera: [], draw() {} }; }', 1),
    ("story", 'export default function story(S) { return { beats: [], camera: [[0, 640, 360, 1, "bounce"]], draw() {} }; }', 1),
    ("story", "export default function story(S) { const x = S.F(1, 2); return { beats: [], camera: [], draw() {} }; }", 1),
]


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_checker_run_alone_holds_a_lesson_and_a_story_to_every_rule_the_page_builder_does(tmp_path):
    # check_answers.mjs run alone, with --lesson or --story, says what build_page.py says first, and runs nothing.
    packs = {1: ROOT / "samples" / "decimals-first-look" / "pack.toml", 2: ROOT / "samples" / "counting-to-five" / "pack.toml"}
    for count, pack in packs.items():
        cases = [(at, kind, source) for at, (kind, source, langs) in enumerate(_BROKEN_PLAY) if langs == count]
        command = ["node", str(ROOT / "src" / "check_answers.mjs"), str(pack)]
        for at, kind, source in cases:
            path = tmp_path / f"case{at}.{kind}.js"
            path.write_text(source, encoding="utf-8")
            command += [f"--{kind}", str(path)]
        done = subprocess.run(command, capture_output=True, text=True, cwd=ROOT, timeout=300)
        assert done.returncode == 1, done.stdout + done.stderr
        blocks = re.split(r"^(?=\S*case\d+\.(?:lesson|story)\.js$)", done.stdout, flags=re.M)
        said = {re.match(r"\S*case(\d+)\.", block).group(1): block for block in blocks if re.match(r"\S*case\d+\.", block)}
        for at, kind, source in cases:
            check = build_page.check_story_source if kind == "story" else build_page.check_lesson_source
            with pytest.raises(pack_file.PackError) as built:
                check(source) if kind == "story" else check(source, lang_count=count)
            fails = re.findall(r"^  FAIL  (.*)$", said[str(at)], re.M)
            assert fails and fails[0] == str(built.value), f"case {at}: {fails} against {built.value}"
            assert "could not be read" not in said[str(at)] and "confirms its" not in said[str(at)], "a file that breaks a rule is not run"


def test_the_page_builder_and_the_checker_hold_a_lesson_and_a_story_to_the_rules_in_one_file():
    rules = json.loads((ROOT / "src" / "play_rules.json").read_text(encoding="utf-8"))
    checker = (ROOT / "src" / "check_answers.mjs").read_text(encoding="utf-8")
    assert 'readFileSync(join(here, "play_rules.json")' in checker and "export\\\\s+default" not in checker
    assert "M.BarChart" not in checker and "scene.camera" not in checker and "MathTex" not in checker, "the rules are in play_rules.json"
    assert set(rules["patterns"]) <= set(build_page.PLAY_RULES["patterns"]) and "_ENGINE_RE" not in (ROOT / "src" / "build_page.py").read_text()
    assert build_page.STORY_LOOKS == tuple(rules["story_looks"]) and build_page.STORY_EASES == tuple(rules["story_eases"])
    stage = (ROOT / "web" / "stage.js").read_text(encoding="utf-8")
    assert re.search(r"var LOOKS = (\[[^\]]*\])", stage).group(1) == json.dumps(rules["story_looks"]).replace('", "', '", "')
    eases = re.search(r"var ease = \{(.*?)\n  \};", stage, re.S).group(1)
    assert sorted(re.findall(r"^\s*(\w+): function", eases, re.M)) == sorted(rules["story_eases"]), "the eases a story may name are the ones the stage draws"


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_play_rules_align_unicode_and_dollar_identifier_boundaries_across_python_and_node(tmp_path):
    """cafeFlash, caféFlash, $Flash, Flash$, caféM.Text, $k.F and caféF() are ordinary JS identifiers,
    not banned manim APIs or engine calls; real banned calls and punctuation-bounded Flash still fail
    identically in both Python (build_page) and Node (check_answers.mjs)."""
    pack = ROOT / "samples" / "decimals-first-look" / "pack.toml"
    allowed_snippets = [
        "export default async function lesson(k, M) { const cafeFlash = 1; await k.say(`${cafeFlash}`); }",
        "export default async function lesson(k, M) { const caféFlash = 1; await k.say(`${caféFlash}`); }",
        "export default async function lesson(k, M) { const $Flash = 1; const Flash$ = 2; await k.say(`${$Flash + Flash$}`); }",
        "export default async function lesson(k, M) { const caféM = { Text: 1 }; const $k = { F: () => 1 }; const caféF = () => 1; await k.say(`${caféM.Text + $k.F() + caféF()}`); }",
    ]
    refused_snippets = [
        ("export default async function lesson(k, M) { new M.Flash(); }", "unsupported"),
        ("export default async function lesson(k, M) { const x = [Flash]; await k.say(`${x}`); }", "unsupported"),
        ('export default async function lesson(k, M) { new M.Text({ text: "hi" }); }', "k.label and k.tex"),
        ("export default async function lesson(k, M) { k.F(1, 2); }", "works math out"),
    ]

    for i, src in enumerate(allowed_snippets):
        build_page.check_lesson_source(src)
        path = tmp_path / f"ok{i}.lesson.js"
        path.write_text(src, encoding="utf-8")
        done = subprocess.run(["node", str(ROOT / "src" / "check_answers.mjs"), str(pack), "--lesson", str(path)],
                              capture_output=True, text=True, cwd=ROOT, timeout=60)
        assert done.returncode == 0, f"allowed[{i}] rejected by Node:\n{done.stdout}\n{done.stderr}"

    for i, (src, match) in enumerate(refused_snippets):
        with pytest.raises(pack_file.PackError, match=match) as py_err:
            build_page.check_lesson_source(src)
        path = tmp_path / f"bad{i}.lesson.js"
        path.write_text(src, encoding="utf-8")
        done = subprocess.run(["node", str(ROOT / "src" / "check_answers.mjs"), str(pack), "--lesson", str(path)],
                              capture_output=True, text=True, cwd=ROOT, timeout=60)
        assert done.returncode == 1, f"refused[{i}] accepted by Node:\n{done.stdout}\n{done.stderr}"
        fails = re.findall(r"^  FAIL  (.*)$", done.stdout, re.M)
        assert fails and fails[0] == str(py_err.value), f"refused[{i}]: Node {fails} vs Python {py_err.value}"
