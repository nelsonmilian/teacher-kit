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

# What answering on screen puts in a page: the minimal Rust/WASM grader binary and adapter, the whole pack to
# read a typed answer against, a box to type in (drawn inside the page's data, so its quotes are escaped), what the
# page says of a typed answer, and the code that reads the box. No browser page carries web/core.js (kit-core).
CARRIES = {
    "the grader binary": 'id="kit-grader-wasm"',
    "the grader adapter": 'id="kit-grader"',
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

# Every artifact keeps to its tier: Rust is the sole typed grader, embedded only in opt-in --on-screen pages.
NOT_YET = {}


def carried(html):
    return {name for name, mark in CARRIES.items() if mark in html}


@pytest.mark.parametrize("artifact", ARTIFACTS)
@pytest.mark.data("standards:us-fl.best-math-2025")
def test_what_the_agent_hands_a_teacher_carries_no_engine_and_no_grader(artifact):
    expected = {name for (which, name) in NOT_YET if which == artifact}
    html = ARTIFACTS[artifact]()
    assert 'id="kit-core"' not in html and "math_grader.wasm" not in html and "math_engine.wasm" not in html
    assert carried(html) == expected, (
        f"{artifact} carries what answering on screen needs; see docs/architecture-tiers.md. Known, with the step "
        f"that ends it: {sorted(expected) or 'nothing'}")


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_frozen_page_to_answer_on_screen_carries_all_of_it():
    # The opt-in on-screen page carries the minimal Rust/WASM grader and adapter, and never carries web/core.js.
    html = build_page.build(FIXTURES / "versions_pack.toml", students=True, on_screen=True)
    assert carried(html) == set(CARRIES)
    assert 'id="kit-core"' not in html and "root.KitCore" not in html


GRADER = re.compile(r"\b(gradeTyped|gradeTypedIn|typedFits|structuredFits|algebraFits)\b")
# Who reads a typed answer: the Rust/WASM adapter (web/grader.js), the opt-in box in web/onscreen.js, and the standards
# audit that asks the box only when it is on (KIT_ANSWER_BOX=1, docs/architecture-tiers.md). web/core.js has no grader.
GRADER_CALLERS = {"web/grader.js", "web/onscreen.js", "tools/standard_audit/example_report.mjs", "tools/oracle_sympy.py"}


def test_only_the_frozen_box_its_audits_and_its_tests_read_a_typed_answer():
    found = set()
    for top in ("src", "web", "tools", "tests", "components", "rust/crates"):
        for path in (ROOT / top).rglob("*"):
            if path.suffix in (".py", ".js", ".mjs", ".rs") and path.is_file() and path != Path(__file__).resolve():
                if GRADER.search(path.read_text(encoding="utf-8", errors="replace")):
                    found.add(path.relative_to(ROOT).as_posix())
    assert {name for name in found if not name.startswith("web/test/") and name not in {"tests/test_engine_cli.py", "tests/test_grader_correctness.py"}} == GRADER_CALLERS
    core_text = (ROOT / "web" / "core.js").read_text(encoding="utf-8")
    assert not GRADER.search(core_text), "web/core.js must not retain duplicate JS grading logic"
    legacy_matcher = re.compile(
        r"\b(sameOne|sameFactored|sameNumber|sameComplex|samePoly|sameItems|fnLeftToDo|fnMatches|"
        r"sameNotation|readNotation|sturmRow)\b|\.prototype\.matches\b"
    )
    assert not legacy_matcher.search(core_text), "web/core.js must not retain dead legacy JS grading/matcher paths"


def test_dependency_direction_and_source_bundle_parity():
    # Browser runtime files never depend on build-time web/core.js or window.KitCore.
    runtime_js = ("app.js", "typeset.js", "lesson.js", "onscreen.js", "grader.js", "map.js", "plan.js")
    for name in runtime_js:
        text = (ROOT / "web" / name).read_text(encoding="utf-8")
        assert "KitCore" not in text and "core.js" not in text, f"web/{name} must not depend on web/core.js"
    stage_text = (ROOT / "web" / "stage.js").read_text(encoding="utf-8")
    assert "window.KitCore" not in stage_text and 'require("./core.js")' not in stage_text

    # Key runtime/build files and WASM binaries stay byte-identical between source and plugin bundle.
    bundled_web = ROOT / "plugins" / "teacher-kit" / "scripts" / "web"
    for rel in ("core.js", "grader.js", "onscreen.js", "onscreen_draw.js",
                "wasm/math_engine.wasm", "wasm/math_grader.wasm"):
        assert (ROOT / "web" / rel).read_bytes() == (bundled_web / rel).read_bytes(), f"bundle drift in web/{rel}"


def test_grader_adapter_fails_closed_without_js_fallback_when_wasm_is_corrupt():
    import subprocess
    script = r"""
const fs = require("node:fs");
const vm = require("node:vm");
const code = fs.readFileSync("web/grader.js", "utf8");
const fakeDoc = {
  getElementById(id) {
    return id === "kit-grader-wasm" ? { textContent: "not-valid-wasm-bytes" } : null;
  }
};
const ctx = {
  document: fakeDoc,
  atob: s => Buffer.from(s, "base64").toString("binary"),
  Uint8Array, TextEncoder, TextDecoder, WebAssembly, Promise, Error, Object, Array, String, Number, Boolean, JSON,
};
ctx.window = ctx;
ctx.globalThis = ctx;
vm.runInNewContext(code, ctx);
const out = ctx.KitGrader.gradeTyped({ answer: "4" }, "4", { result: { ok: true } });
const ep = ctx.KitGrader.readEndpoint("3/4");
if (ctx.KitGrader.ready !== false || !ctx.KitGrader.error || out !== null || ep !== null) {
  throw new Error("Expected fail-closed null result, got: " + JSON.stringify({ ready: ctx.KitGrader.ready, err: String(ctx.KitGrader.error), out, ep }));
}
console.log("OK");
"""
    done = subprocess.run(["node", "-e", script], cwd=ROOT, text=True, capture_output=True)
    assert done.returncode == 0 and done.stdout.strip() == "OK", done.stderr


def test_grader_adapter_inflates_gzip_embedded_wasm_and_fails_closed_on_corrupt_gzip():
    import subprocess
    script = r"""
const fs = require("node:fs");
const zlib = require("node:zlib");
const vm = require("node:vm");
const code = fs.readFileSync("web/grader.js", "utf8");
const wasm = fs.readFileSync("web/wasm/math_grader.wasm");
function load(tagText) {
  const ctx = {
    document: { getElementById(id) { return id === "kit-grader-wasm" ? { textContent: tagText } : null; } },
    atob: s => Buffer.from(s, "base64").toString("binary"),
    Uint8Array, TextEncoder, TextDecoder, WebAssembly, Promise, Error, Object, Array, String, Number, Boolean, JSON,
    Blob, Response, DecompressionStream,
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.runInNewContext(code, ctx);
  return ctx;
}
(async () => {
  const good = load(zlib.gzipSync(wasm).toString("base64"));
  const ok = await good.KitGrader.readyPromise;
  const grade = good.KitGrader.gradeTyped({ answer: "3/4" }, "6/8", { result: { ok: true } });
  if (!ok || grade !== "right") {
    throw new Error("gzip-embedded grader failed: " + JSON.stringify({ ok, grade, err: good.KitGrader.error }));
  }
  const bad = load(zlib.gzipSync(Buffer.from("not wasm")).toString("base64"));
  const badOk = await bad.KitGrader.readyPromise;
  if (badOk !== false || bad.KitGrader.ready !== false || !bad.KitGrader.error) {
    throw new Error("corrupt gzip grader must fail closed: " + JSON.stringify({ badOk, ready: bad.KitGrader.ready, err: bad.KitGrader.error }));
  }
  const truncated = load(zlib.gzipSync(wasm).toString("base64").slice(0, 200));
  const truncOk = await truncated.KitGrader.readyPromise;
  if (truncOk !== false || truncated.KitGrader.ready !== false || !truncated.KitGrader.error) {
    throw new Error("truncated gzip grader must fail closed: " + JSON.stringify({ truncOk, ready: truncated.KitGrader.ready, err: truncated.KitGrader.error }));
  }
  console.log("OK");
})().catch(e => { console.error(e); process.exit(1); });
"""
    done = subprocess.run(["node", "-e", script], cwd=ROOT, text=True, capture_output=True)
    assert done.returncode == 0 and done.stdout.strip() == "OK", done.stderr


# Answering on screen in its own files: the box, its styles and its words are drawn only in web/onscreen_draw.js,
# web/grader.js is the shared Rust/WASM grader adapter, and only web/onscreen.js reads the box and kit-pack in a page.
OWN_FILES = {
    "web/onscreen_draw.js": ['class="on-screen', ".kit-sheet .on-screen", "onScreenNote", "checkTyped:", "linear-screen"],
    "web/onscreen.js": ['"kit-pack"', "function answerTyped", "function labelTyped", "function previewRay"],
    "web/grader.js": ['"kit-grader-wasm"', "function gradeTyped", "function readEndpoint"],
}


def test_answering_on_screen_is_in_files_of_its_own():
    for path in sorted((ROOT / "web").glob("*.js")):
        name, text = path.relative_to(ROOT).as_posix(), path.read_text(encoding="utf-8")
        for owner, marks in OWN_FILES.items():
            for mark in marks:
                assert (mark in text) == (name == owner), f"{name} {'lacks' if name == owner else 'has'} {mark!r}"
    # Each is loaded once, and only for a page built to answer on screen.
    build = (ROOT / "src" / "build_page.py").read_text(encoding="utf-8")
    assert build.count("'onscreen.js'") == 1 and build.count('"grader.js"') == 1 and "onscreen_draw" not in build
    assert 'core.js' not in build, "build_page.py must not embed web/core.js in browser pages"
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
