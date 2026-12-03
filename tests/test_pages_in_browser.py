"""Every sample page runs in a real browser, under the same limits an artifact has.

The page reports on itself in attributes on <html>: data-kit-checks, data-kit-typeset, data-kit-lesson, data-kit-layout.
These tests need the network (the page loads manim-web from jsdelivr) and a browser: the pinned
chrome-headless-shell from tools/get_chrome.py, or KIT_CHROME. Without one they fail and say how to get it, so a
commit cannot go through with its browser tests quietly skipped.
"""
import functools
import http.server
import re
import socketserver
import sys
import subprocess
import threading
from pathlib import Path

import pytest

import build_page

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import build_menu  # noqa: E402
import get_chrome  # noqa: E402

SAMPLES = sorted(path.parent for path in (ROOT / "samples").glob("*/pack.toml"))
CHROME = get_chrome.find()
# The limits an artifact page runs under: scripts only from a few CDNs, no data fetched from anywhere else.
CSP = ("default-src 'self'; script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net/npm/ "
       "https://unpkg.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; "
       "img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self'; worker-src 'self' blob:")

pytestmark = [pytest.mark.browser]


@pytest.fixture(scope="module")
def server(tmp_path_factory):
    if CHROME is None:
        pytest.fail(get_chrome.MISSING, pytrace=False)
    folder = tmp_path_factory.mktemp("pages")
    for sample in SAMPLES:
        lesson, story = sample / "lesson.js", sample / "story.js"
        page = build_page.build(sample / "pack.toml", lesson if lesson.exists() else None,
                                story_path=story if story.exists() else None)
        (folder / f"{sample.name}.html").write_text(page, encoding="utf-8")
    # The examples in the two guides, put together: what Claude copies from must itself play cleanly.
    guide = folder / "guide"
    guide.mkdir()
    (guide / "pack.toml").write_text(fenced("pack-format.md", "toml"), encoding="utf-8")
    (guide / "lesson.js").write_text(fenced("animation-guide.md", "js"), encoding="utf-8")
    (folder / "guide-example.html").write_text(build_page.build(guide / "pack.toml", guide / "lesson.js"), encoding="utf-8")
    # The default pack: a worksheet and a key, with no lesson. The kit is a toolkit; a lesson is made only when wanted.
    (folder / "guide-plain.html").write_text(build_page.build(guide / "pack.toml"), encoding="utf-8")
    (guide / "story.js").write_text(fenced("story-guide.md", "js"), encoding="utf-8")
    (folder / "guide-story.html").write_text(build_page.build(guide / "pack.toml", story_path=guide / "story.js"), encoding="utf-8")
    # A story with chalk math cut by the edge of the picture: the layout check must see it.
    (guide / "cut.js").write_text(CUT_STORY, encoding="utf-8")
    (folder / "cut-story.html").write_text(build_page.build(guide / "pack.toml", story_path=guide / "cut.js"), encoding="utf-8")
    # Shader pictures: the guide's example, and one with a slip in its shader code.
    (guide / "shader.js").write_text(fenced("animation-guide.md", "js", after="## Shader pictures"), encoding="utf-8")
    (folder / "guide-shader.html").write_text(build_page.build(guide / "pack.toml", guide / "shader.js"), encoding="utf-8")
    (guide / "broken.js").write_text(BROKEN_SHADER, encoding="utf-8")
    (folder / "broken-shader.html").write_text(build_page.build(guide / "pack.toml", guide / "broken.js"), encoding="utf-8")
    # The guide's menu of pictures and motions: its second lesson, and every line of its tables as one lesson.
    (guide / "second.js").write_text(fenced("animation-guide.md", "js", after="### A lesson that looks different"), encoding="utf-8")
    (folder / "guide-second.html").write_text(build_page.build(guide / "pack.toml", guide / "second.js"), encoding="utf-8")
    (guide / "menu.js").write_text(build_menu.lesson(build_menu.options()), encoding="utf-8")
    (folder / "guide-menu.html").write_text(build_page.build(guide / "pack.toml", guide / "menu.js"), encoding="utf-8")
    import build_map
    (folder / "standards-map.html").write_text(build_map.build(), encoding="utf-8")
    # A pack in a language the kit does not ship its own words in (the text is the pack tests', not a classroom's).
    from test_pack_file import HAITIAN
    (guide / "haitian.toml").write_text(HAITIAN, encoding="utf-8")
    (folder / "haitian.html").write_text(build_page.build(guide / "haitian.toml"), encoding="utf-8")
    # Lesson plans: every sample's, and the format guide's example.
    import lesson_plan
    for plan in sorted((ROOT / "samples").glob("*/plan.toml")):
        (folder / f"plan-{plan.parent.name}.html").write_text(lesson_plan.build(plan), encoding="utf-8")
    (guide / "plan.toml").write_text(fenced("plan-format.md", "toml"), encoding="utf-8")
    (folder / "plan-guide.html").write_text(lesson_plan.build(guide / "plan.toml"), encoding="utf-8")

    class Handler(http.server.SimpleHTTPRequestHandler):
        def end_headers(self):
            self.send_header("Content-Security-Policy", CSP)
            super().end_headers()

        def log_message(self, *args):
            pass

    httpd = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(Handler, directory=str(folder)))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{httpd.server_address[1]}"
    httpd.shutdown()


CUT_STORY = """export default function story(S) {
  return {
    beats: [{ dur: 4, en: "A board.", es: "Un pizarrón." }],
    camera: [[0, 640, 360, 1]],
    math: { cut: ["23 \\\\times 4 = 812", "#F4F0E6", { strut: false }] },
    draw(g, t, a) {
      g.fillStyle = "#2E3B35"; g.fillRect(0, 0, 1280, 720);
      g.fillStyle = "rgba(255,255,255,0.3)"; S.circle(g, 640 + Math.sin(a * 3) * 300, 360, 60);
      S.math(g, "cut", 1150, 360, 60, { chalk: true });
    },
  };
}
"""


BROKEN_SHADER = """export default async function lesson(k, M) {
  k.add(k.shader({ width: 2, height: 2, code: "vec4 paint(vec2 p) { return colr; }" }));
  await k.say("Never reached.");
}
"""


def fenced(name, language, after=""):
    text = (ROOT / "reference" / name).read_text(encoding="utf-8")
    if after:
        text = text.split(after, 1)[1]
    return text.split(f"```{language}\n", 1)[1].split("```", 1)[0]


def open_page(url):
    # --no-sandbox: on CI's Linux machines Chrome cannot start its own sandbox and would draw nothing.
    done = subprocess.run([str(CHROME), "--headless=new", "--no-sandbox", "--disable-dev-shm-usage", "--enable-logging=stderr", "--v=0",
                           "--virtual-time-budget=240000",
                           "--dump-dom", url], capture_output=True, text=True, timeout=600)
    attributes = dict(re.findall(r'data-kit-([\w-]+)="([^"]*)"', re.search(r"<html[^>]*>", done.stdout).group(0)))
    errors = [line for line in done.stderr.splitlines() if "CONSOLE" in line and re.search(r"Uncaught|Refused|Error", line)]
    return attributes, errors, done.stdout


@pytest.mark.parametrize("sample", SAMPLES, ids=lambda sample: sample.name)
def test_the_page_confirms_every_answer_typesets_its_math_and_runs_its_lesson(server, sample):
    attributes, errors, dom = open_page(f"{server}/{sample.name}.html#checks")
    assert errors == [], errors
    assert attributes.get("checks") == "ok", attributes
    # The artifact-like rules above forbid eval, so the checks must have run in the sval interpreter.
    assert attributes.get("checked-with") == "sval", attributes
    assert attributes.get("typeset") == "done", attributes
    # The page tells the teacher what the materials are for and where students show their work.
    assert "Students show their work in the grid under each problem" in dom
    if (sample / "lesson.js").exists():
        assert attributes.get("lesson") == "done", (attributes, re.search(r'id="kit-lesson-status"[^>]*>([^<]*)', dom).group(1))
        assert attributes.get("layout") == "ok", re.findall(r'<li class="bad">(Step \d+[^<]*)', dom)


@pytest.mark.parametrize("sample", [s for s in SAMPLES if (s / "story.js").exists()], ids=lambda sample: sample.name)
def test_a_story_plays_to_the_end_with_clean_words_and_never_stands_still(server, sample):
    attributes, errors, dom = open_page(f"{server}/{sample.name}.html#checks")
    assert errors == [], errors
    assert attributes.get("lesson") == "done", (attributes, re.search(r'id="kit-lesson-status"[^>]*>([^<]*)', dom).group(1))
    assert attributes.get("layout") == "ok", re.findall(r'<li class="bad">(Step \d+[^<]*)', dom)
    motion = [float(m) for m in attributes["motion"].split(",")]
    assert min(motion) >= 0.3, motion


@pytest.mark.parametrize("look", ["flat", "sketch", "paper"])
def test_a_story_plays_cleanly_in_every_look(server, look):
    attributes, errors, dom = open_page(f"{server}/multiplication-garden.html?look={look}#checks")
    assert errors == [], errors
    assert attributes.get("look") == look, attributes
    assert attributes.get("lesson") == "done" and attributes.get("layout") == "ok", attributes


def test_the_layout_check_sees_chalk_math_cut_by_the_edge(server):
    attributes, errors, dom = open_page(f"{server}/cut-story.html#checks")
    assert errors == [], errors
    assert attributes.get("layout") == "problems", attributes
    assert "cut by the edge · cut" in dom.replace("&middot;", "·")


def test_the_story_guides_example_plays_cleanly(server):
    attributes, errors, dom = open_page(f"{server}/guide-story.html#checks")
    assert errors == [], errors
    assert attributes.get("lesson") == "done", (attributes, re.search(r'id="kit-lesson-status"[^>]*>([^<]*)', dom).group(1))
    assert attributes.get("layout") == "ok", re.findall(r'<li class="bad">(Step \d+[^<]*)', dom)
    assert min(float(m) for m in attributes["motion"].split(",")) >= 0.3, attributes["motion"]


def test_the_guides_example_pack_and_lesson_play_cleanly(server):
    attributes, errors, dom = open_page(f"{server}/guide-example.html#checks")
    assert errors == [], errors
    assert attributes.get("checks") == "ok" and attributes.get("lesson") == "done", attributes
    assert attributes.get("layout") == "ok", re.findall(r'<li class="bad">(Step \d+[^<]*)', dom)


def test_the_guides_shader_example_plays_cleanly(server):
    attributes, errors, dom = open_page(f"{server}/guide-shader.html#checks")
    assert errors == [], errors
    assert attributes.get("lesson") == "done", (attributes, re.search(r'id="kit-lesson-status"[^>]*>([^<]*)', dom).group(1))
    assert attributes.get("layout") == "ok", re.findall(r'<li class="bad">(Step \d+[^<]*)', dom)


def test_the_guides_second_lesson_plays_cleanly(server):
    attributes, errors, dom = open_page(f"{server}/guide-second.html#checks")
    assert errors == [], errors
    assert attributes.get("lesson") == "done", (attributes, re.search(r'id="kit-lesson-status"[^>]*>([^<]*)', dom).group(1))
    assert attributes.get("layout") == "ok", re.findall(r'<li class="bad">(Step \d+[^<]*)', dom)


def test_every_line_in_the_guides_menu_of_pictures_and_motions_plays(server):
    rows = len(build_menu.options())
    assert rows >= 60, rows
    attributes, errors, dom = open_page(f"{server}/guide-menu.html#checks")
    assert errors == [], errors
    assert attributes.get("lesson") == "done", (attributes.get("menu-row"), re.search(r'id="kit-lesson-status"[^>]*>([^<]*)', dom).group(1))
    assert attributes.get("menu-row", "").startswith(f"{rows}. "), attributes.get("menu-row")


def test_a_shader_that_does_not_compile_stops_its_lesson_and_says_why(server):
    attributes, errors, dom = open_page(f"{server}/broken-shader.html#checks")
    assert errors == [], errors
    assert attributes.get("lesson") == "stopped", attributes
    assert "The shader did not compile" in dom and "colr" in dom.split("The shader did not compile")[1][:200]


def test_the_standards_map_draws_every_standard_and_opens_one_from_its_address(server):
    import json
    attributes, errors, dom = open_page(f"{server}/standards-map.html#MA-6-AR-3")
    assert errors == [], errors
    html_tag = re.search(r"<html[^>]*>", dom).group(0)
    assert 'data-map="ready"' in html_tag
    standards = json.loads((ROOT / "reference" / "best-math.json").read_text(encoding="utf-8"))["standards"]
    assert f'data-map-standards="{len(standards)}"' in html_tag
    assert "Ratios and unit rates" in dom.split('id="map-detail"')[1][:4000]


def test_an_open_standard_draws_how_it_connects(server):
    _, errors, dom = open_page(f"{server}/standards-map.html#MA-4-FR-2")
    assert errors == [], errors
    panel = dom.split('id="map-detail"')[1].split("</aside>")[0]
    assert 'class="pn sel" data-node="MA.4.FR.2"' in panel
    assert 'data-node="MA.3.FR.1"' in panel and 'data-node="MA.5.FR.2"' in panel
    assert "Two steps on" in panel


def test_a_crowded_standard_keeps_its_diagram_to_one_step_each_way(server):
    _, errors, dom = open_page(f"{server}/standards-map.html#MA-6-AR-3")
    assert errors == [], errors
    panel = dom.split('id="map-detail"')[1].split("</aside>")[0]
    assert 'class="pn sel" data-node="MA.6.AR.3"' in panel
    assert "Two steps" not in panel


def graph_of(dom):
    return dom.split('id="map-graph"')[1].split('id="map-foot"')[0]


def test_the_connections_view_draws_every_standard_and_every_link(server):
    import json
    import sys
    sys.path.insert(0, str(ROOT / "src"))
    import build_map
    _, errors, dom = open_page(f"{server}/standards-map.html#connections")
    assert errors == [], errors
    assert 'data-map-view="connections"' in re.search(r"<html[^>]*>", dom).group(0)
    graph = graph_of(dom)
    standards = json.loads((ROOT / "reference" / "best-math.json").read_text(encoding="utf-8"))["standards"]
    assert graph.count("data-gnode=") == len(standards)
    assert graph.count('class="ge ') == len(build_map.data(build_map.mapping_on_disk())["links"])


def test_choosing_a_standard_lights_its_whole_chain_back_and_forward(server):
    _, errors, dom = open_page(f"{server}/standards-map.html#connections-MA-6-AR-3")
    assert errors == [], errors
    graph = graph_of(dom)
    # From Florida's guides: 6.AR.3 rests on 19 standards and opens up 53; 5.FR.1 comes directly before it.
    assert 'data-chain-up="19"' in graph and 'data-chain-down="53"' in graph
    assert re.search(r'class="gn[^"]*\bup\b[^"]*\bnext\b[^"]*" data-gnode="MA\.5\.FR\.1"', graph)
    assert re.search(r'class="gn[^"]*\bdown\b[^"]*" data-gnode="MA\.7\.AR\.3"', graph)
    assert re.search(r'class="gn[^"]*\bsel\b[^"]*" data-gnode="MA\.6\.AR\.3"', graph)


PLANS = ["plan-guide"] + [f"plan-{plan.parent.name}" for plan in sorted((ROOT / "samples").glob("*/plan.toml"))]


@pytest.mark.parametrize("name", PLANS)
def test_a_plan_page_works_out_its_quick_check_and_typesets_its_math(server, name):
    attributes, errors, dom = open_page(f"{server}/{name}.html")
    assert attributes.get("checks") == "ok", attributes
    assert attributes.get("typeset") == "done", attributes
    assert not errors, errors
    answer = re.search(r'<p id="kit-plan-answer"[^>]*>(.*?)</p>', dom, re.S)
    assert answer and "hidden" not in re.search(r'<p id="kit-plan-answer"[^>]*>', dom).group(0)


def test_a_pack_with_no_lesson_opens_on_its_worksheet_with_every_answer_confirmed(server):
    attributes, errors, dom = open_page(f"{server}/guide-plain.html")
    assert attributes.get("tab") == "worksheet", attributes
    assert attributes.get("checks") == "ok" and attributes.get("typeset") == "done", attributes
    assert not errors, errors
    assert 'data-tab="lesson"' not in re.search(r'<div class="kit-seg" role="tablist" id="kit-tabs">(.*?)</div>', dom, re.S).group(1)


def test_a_pack_in_a_language_the_kit_does_not_ship_prints_its_own_words(server):
    attributes, errors, dom = open_page(f"{server}/haitian.html")
    assert attributes.get("checks") == "ok" and attributes.get("typeset") == "done", attributes
    assert not errors, errors
    assert 'lang="ht"' in re.search(r"<html[^>]*>", dom).group(0)
    # Look in the drawn worksheet only: the pack's own data is also on the page, as JSON.
    sheet = dom.split('id="kit-worksheet"')[1].split('id="kit-panel-key"')[0]
    for word in ["Men kijan", "Montre travay ou:", "Pratik", "Non", "Maya kouri"]:
        assert word in sheet, word
    assert "Name" not in sheet and "Show your work" not in sheet
    assert re.search(r'id="kit-langs"[^>]*hidden', dom)      # one language: no language buttons


def test_the_key_says_what_answer_the_gap_gives_and_the_checks_name_each_form(server):
    # The guide's example has traps on p1 and p2. Under the artifact-like rules the checks run in sval.
    attributes, errors, dom = open_page(f"{server}/guide-plain.html")
    assert attributes.get("checks") == "ok" and attributes.get("checked-with") == "sval", attributes
    assert not errors, errors
    key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
    assert re.findall(r"The gap gives: (\d+)", key) == ["8", "9"]
    checks = dom.split('id="kit-checks"')[1]
    assert "<b>p1</b> · direct confirmed; the gap gives 8" in checks
    assert "<b>p3</b> · compare confirmed<" in checks
