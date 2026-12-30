"""Built pages run in a real browser, under the same limits an artifact has.

The browser gate is a smoke test: one built page of each artifact (a lesson, a story, a teacher page, a printable sheet,
a drill, a book, an activity card, a plan and the standards map), one page of each family of drawing (fractions,
algebra, graphs, shapes and solids, data, the early years, money and time), the tier boundary, the check that a lesson
or a story shows only what its build read, a page with no network and the layout checks. The rest, page by page and
variant by variant, is the sweep (marked sweep): python3 tools/check.py --sweep runs it, and --release does. The math
on each page was checked when it was built, by the Rust engine, Python and Node, whose own tests run on every gate.

The page reports on itself in attributes on <html>: data-kit-checks, data-kit-typeset, data-kit-lesson, data-kit-layout.
These tests need the network (the page loads manim-web from jsdelivr) and a browser: the pinned
chrome-headless-shell from tools/get_chrome.py, or KIT_CHROME. Without one they fail and say how to get it, so a
commit cannot go through with its browser tests quietly skipped.
"""
import functools
import html
import http.server
import json
import re
import socketserver
import sys
import subprocess
import threading
from pathlib import Path

import pytest

import build_page
import pack_file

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

# A viewer with no network: the page may load nothing but itself, and may not run code from text. Its answers were
# checked when it was built, so its key still shows. Its math cannot be drawn, and the page has to say so.
SHUT = ("default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; "
        "img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self'; worker-src 'self' blob:")
# A viewer with no workers, put before the page's own scripts.
NO_WORKER = "<script>window.Worker = undefined;</script>"

pytestmark = [
    pytest.mark.browser,
    pytest.mark.data(
        "standards:us-fl.best-math-2025",
        "standards:us-fl.early-learning-math-2017",
        "standards:us-ca.ccssm-2013",
        "standards:us-ma.frameworks-math-2017",
        "standards:us-tx.teks-math-2025",
        "alignment:us-fl.best-math-2025",
        "prerequisites:us-fl.early-learning-math-2017",
        "topics",
        "topics-map:us-fl.best-math-2025",
    ),
]


def smoke(cases, kept):
    """The cases the smoke gate runs, those kept; each other one is marked for the sweep (pytest.mark.sweep)."""
    return [case if kept(case) else pytest.param(*(case if isinstance(case, tuple) else (case,)), marks=pytest.mark.sweep)
            for case in cases]

def printed(html):
    """The words a piece of the page prints: its markup taken away. (Math that ends "= {}" keeps an empty group in
    its source, inside a tag, for the space after the equals sign.)"""
    return re.sub(r"<[^>]*>", "", re.sub(r"<script.*?</script>", "", html, flags=re.S))


@pytest.fixture(scope="module")
def server(tmp_path_factory):
    if CHROME is None:
        pytest.fail(get_chrome.MISSING, pytrace=False)
    folder = tmp_path_factory.mktemp("pages")
    # Each page is built the first time a test opens it, and kept: a run builds only the pages its tests open.
    pages, made, lock = {}, {}, threading.RLock()

    def lazy(name, build):
        pages[name] = build

    def built(name):
        with lock:
            if name not in made:
                made[name] = pages[name]()
                target = folder / name
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_text(made[name], encoding="utf-8")
            return made[name]

    for sample in SAMPLES:
        lesson, story = sample / "lesson.js", sample / "story.js"
        lazy(f"{sample.name}.html", lambda sample=sample, lesson=lesson, story=story: build_page.build(
            sample / "pack.toml", lesson if lesson.exists() else None, story_path=story if story.exists() else None))
    # The examples in the two guides, put together: what Claude copies from must itself play cleanly.
    guide = folder / "guide"
    guide.mkdir()
    (guide / "pack.toml").write_text(fenced("pack-format.md", "toml"), encoding="utf-8")
    (guide / "lesson.js").write_text(fenced("animation-guide.md", "js"), encoding="utf-8")
    lazy("guide-example.html", lambda: build_page.build(guide / "pack.toml", guide / "lesson.js"))
    # The default pack: a worksheet and a key, with no lesson. The kit is a toolkit; a lesson is made only when wanted.
    lazy("guide-plain.html", lambda: build_page.build(guide / "pack.toml"))
    # The guide's pack that draws things of its own: a candle, a pencil and a cupcake.
    (guide / "own.toml").write_text(fenced("pack-format.md", "toml", after="## A thing of your own"), encoding="utf-8")
    lazy("guide-own.html", lambda: build_page.build(guide / "own.toml"))
    # The guide's pack with no worksheet: an activity card, a board and a spinner, and cards to cut out.
    (guide / "hands.toml").write_text(fenced("pack-format.md", "toml", after="## Things to do and things to print"), encoding="utf-8")
    lazy("guide-hands.html", lambda: build_page.build(guide / "hands.toml"))
    (guide / "story.js").write_text((ROOT / "tests" / "fixtures" / "example_story.js").read_text(encoding="utf-8"), encoding="utf-8")
    lazy("guide-story.html", lambda: build_page.build(guide / "pack.toml", story_path=guide / "story.js"))
    # A story with chalk math cut by the edge of the picture: the layout check must see it.
    (guide / "cut.js").write_text(CUT_STORY, encoding="utf-8")
    lazy("cut-story.html", lambda: build_page.build(guide / "pack.toml", story_path=guide / "cut.js"))
    # Shader pictures: the guide's example, and one with a slip in its shader code.
    (guide / "shader.js").write_text(fenced("animation-guide.md", "js", after="## Shader pictures"), encoding="utf-8")
    lazy("guide-shader.html", lambda: build_page.build(guide / "pack.toml", guide / "shader.js"))
    (guide / "broken.js").write_text(BROKEN_SHADER, encoding="utf-8")
    lazy("broken-shader.html", lambda: build_page.build(guide / "pack.toml", guide / "broken.js"))
    # The guide's menu of pictures and motions: its second lesson, and every line of its tables as one lesson.
    (guide / "second.js").write_text(fenced("animation-guide.md", "js", after="### A lesson that looks different"), encoding="utf-8")
    lazy("guide-second.html", lambda: build_page.build(guide / "pack.toml", guide / "second.js"))
    (guide / "menu.js").write_text(build_menu.lesson(build_menu.options()), encoding="utf-8")
    lazy("guide-menu.html", lambda: build_page.build(guide / "pack.toml", guide / "menu.js"))
    import build_map
    lazy("standards-map.html", lambda: build_map.build())
    # Pages for students: the worksheet drawn when the page was built, with no answers on the page, and the whole
    # pack with a box to answer each problem on screen. And a drill sheet, its key the answers at a glance.
    versions = ROOT / "tests" / "fixtures" / "versions_pack.toml"
    lazy("students.html", lambda: build_page.build(versions, students=True))
    lazy("students-on-screen.html", lambda: build_page.build(versions, students=True, on_screen=True))
    lazy("drill.html", lambda: build_page.build(ROOT / "tests" / "fixtures" / "drill_pack.toml"))
    # The same pages, and a lesson and a story, with a probe of what each loaded as it ran; and the lesson and the story
    # with none of the texts their build read, which they may then not show.
    for name in (*TEACHER_ARTIFACTS, "students-on-screen"):
        lazy(f"tier/{name}.html", lambda name=name: built(f"{name}.html").replace("</body>", TIER + "</body>"))
    for name in ("fractions-same-denominator", "fractions-dino-dig"):
        lazy(f"unread/{name}.html", lambda name=name: nothing_read(built(f"{name}.html")))
    # Customizable book layouts: landscape orientation + CSS override, and a completely custom layout.js script.
    princess_pack = ROOT / "samples" / "princess-drawing-book" / "pack.toml"
    custom_css = guide / "book_custom.css"
    custom_css.write_text(".kit-sheet.book .say { letter-spacing: 0.01em; }\n", encoding="utf-8")
    custom_layout = guide / "book_custom_layout.js"
    custom_layout.write_text(
        'export default function layout(book, kit) {\n'
        '  const spreads = book.items.slice(0, 3).map((item) =>\n'
        '    kit.page(\'<div class="custom-spread"><div class="left">\' + item.story + item.text + item.art + \'</div><div class="right">\' + item.fitFigure(4.5, 5) + item.writeBox + item.choices + \'</div></div>\', "activity custom-page", { problemId: item.id })\n'
        '  );\n'
        '  return {\n'
        '    className: "custom-spread-book",\n'
        '    css: ".custom-spread-book .custom-spread { display: grid; grid-template-columns: 1fr 1fr; gap: .3in; flex: 1; align-items: center; }",\n'
        '    pages: [kit.cover(), ...spreads, kit.answers(6)]\n'
        '  };\n'
        '}\n',
        encoding="utf-8",
    )
    lazy("book-landscape.html", lambda: build_page.build(princess_pack, lang="en", orientation="landscape", css_path=custom_css))
    lazy("book-custom-layout.html", lambda: build_page.build(princess_pack, lang="en", orientation="landscape", layout_path=custom_layout))
    # A pack in a language the kit does not ship its own words in (the text is the pack tests', not a classroom's).
    from test_pack_file import HAITIAN
    (guide / "haitian.toml").write_text(HAITIAN, encoding="utf-8")
    lazy("haitian.html", lambda: build_page.build(guide / "haitian.toml"))
    # Algebra: answers with a letter or a root in them, numbers the problems give by name, and every solution of an
    # equation. And the same pack with one check that uses numbers its problem does not state.
    algebra = (ROOT / "tests" / "fixtures" / "algebra_pack.toml").read_text(encoding="utf-8")
    (guide / "algebra.toml").write_text(algebra, encoding="utf-8")
    lazy("algebra.html", lambda: build_page.build(guide / "algebra.toml"))
    assert DOUBTED[0] in algebra
    (guide / "doubted.toml").write_text(algebra.replace(*DOUBTED), encoding="utf-8")
    lazy("doubted.html", lambda: build_page.build(guide / "doubted.toml"))
    # Logarithms: powers found exactly, and a decimal rounded as its problem asks.
    (guide / "logs.toml").write_text((ROOT / "tests" / "fixtures" / "logs_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
    lazy("logs.html", lambda: build_page.build(guide / "logs.toml"))
    # Pictures whose labels carry the problem's given numbers and what its check kept. Served also from /shut/, where
    # the page may load nothing from the network, and with no worker.
    (guide / "labels.toml").write_text((ROOT / "tests" / "fixtures" / "labels_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
    lazy("labels.html", lambda: build_page.build(guide / "labels.toml"))
    lazy("shut/labels.html", lambda: built("labels.html"))
    lazy("no-worker.html", lambda: built("labels.html").replace("<script", NO_WORKER + "<script", 1))
    # Answers that are more than a number (a point, a set, an interval, a time, a matrix) and standard methods.
    (guide / "answers.toml").write_text((ROOT / "tests" / "fixtures" / "answers_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
    lazy("answers.html", lambda: build_page.build(guide / "answers.toml"))
    # One polynomial over another, in lowest terms.
    (guide / "rational.toml").write_text((ROOT / "tests" / "fixtures" / "rational_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
    lazy("rational.html", lambda: build_page.build(guide / "rational.toml"))
    # Exact answers with several roots, roots of any kind and π anywhere.
    (guide / "roots.toml").write_text((ROOT / "tests" / "fixtures" / "roots_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
    lazy("roots.html", lambda: build_page.build(guide / "roots.toml"))
    # Complex numbers, exact sines and cosines, and every solution of a trigonometric equation.
    (guide / "complex.toml").write_text((ROOT / "tests" / "fixtures" / "complex_trig_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
    lazy("complex.html", lambda: build_page.build(guide / "complex.toml"))
    # Polynomials divided, their repeated zeros, turning points, limits and forms.
    (guide / "polynomial.toml").write_text((ROOT / "tests" / "fixtures" / "polynomial_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
    lazy("polynomial.html", lambda: build_page.build(guide / "polynomial.toml"))
    # Factoring in any degree and in several letters, and the roots it gives.
    (guide / "factoring.toml").write_text((ROOT / "tests" / "fixtures" / "factoring_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
    lazy("factoring.html", lambda: build_page.build(guide / "factoring.toml"))
    # π or a root beside a letter, Greek letters and letters with a number below, and givens written inside
    # expressions.
    (guide / "letters.toml").write_text((ROOT / "tests" / "fixtures" / "letters_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
    lazy("letters.html", lambda: build_page.build(guide / "letters.toml"))
    # Answers that are not polynomials: a sine, a log, a power with the letter in it, a root of a letter, |x|, and
    # their derivatives, areas and limits.
    (guide / "functions.toml").write_text((ROOT / "tests" / "fixtures" / "functions_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
    lazy("functions.html", lambda: build_page.build(guide / "functions.toml"))
    # Checks written the plain way, which were once refused or doubted: a percent as its decimal, a number in words or
    # set in type, work inside a template, facts the kit looks up and the rest. And a pack
    # in another language whose problem writes its numbers as words, with its number words and without them.
    (guide / "stated.toml").write_text((ROOT / "tests" / "fixtures" / "stated_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
    from test_pack_file import MANGOES, NUMBER_WORDS
    (guide / "mangoes.toml").write_text(MANGOES + NUMBER_WORDS, encoding="utf-8")
    (guide / "unsaid.toml").write_text(MANGOES, encoding="utf-8")
    for name in ("stated", "mangoes", "unsaid"):
        lazy(f"{name}.html", lambda name=name: build_page.build(guide / f"{name}.toml"))
    # Answers printed the way their pack states them, and two packs whose language writes its numbers another way:
    # a decimal comma, and digits of its own in a language written from right to left.
    for name in ("forms", "numbers_es", "numbers_ar"):
        (guide / f"{name}.toml").write_text((ROOT / "tests" / "fixtures" / f"{name}_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
        lazy(f"{name}.html", lambda name=name: build_page.build(guide / f"{name}.toml"))
    # Problems whose words, picture and check are tied to one another: an expression given once, the key's picture
    # set beside the answer, a number given to be left out.
    (guide / "ties.toml").write_text((ROOT / "tests" / "fixtures" / "ties_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
    lazy("ties.html", lambda: build_page.build(guide / "ties.toml"))
    # Graphs drawn from the math: a function, a circle, a unit circle, a normal curve, a sign chart, a line graph,
    # rectangles under a graph, graphs to pick from, axes in space and a slope field.
    (guide / "graphs.toml").write_text((ROOT / "tests" / "fixtures" / "graphs_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
    lazy("graphs.html", lambda: build_page.build(guide / "graphs.toml"))
    # Diagrams and solids drawn from their measures: a triangle, a tangent, a box with water, solids one on another
    # and side by side, a cut, unit cubes, nets, tiles, cells and a region turned about an axis.
    (guide / "shapes.toml").write_text((ROOT / "tests" / "fixtures" / "shapes_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
    lazy("shapes.html", lambda: build_page.build(guide / "shapes.toml"))
    # Data displays drawn from their data: a two-way table, bars stacked and below 0, histograms, box plots with their
    # outliers, line plots, a stem-and-leaf plot, charts of jobs, a pictograph, spinners and a circle graph.
    (guide / "data.toml").write_text((ROOT / "tests" / "fixtures" / "data_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
    lazy("data.html", lambda: build_page.build(guide / "data.toml"))
    # Diagrams of structure set out from what a check reads: trees, Venn diagrams, networks of places and of jobs,
    # chips, algebra tiles, two columns to match, a factor tree, a mapping, a machine, a circuit, a number pyramid
    # and Pascal's triangle.
    (guide / "structure.toml").write_text((ROOT / "tests" / "fixtures" / "structure_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
    lazy("structure.html", lambda: build_page.build(guide / "structure.toml"))
    # Reasons: proofs read line by line, shapes by name with their lines of symmetry, claims, arguments; and patterns
    # to ring on a young sheet.
    for name in ("reasoning", "rings"):
        (guide / f"{name}.toml").write_text((ROOT / "tests" / "fixtures" / f"{name}_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
        lazy(f"{name}.html", lambda name=name: build_page.build(guide / f"{name}.toml"))
    # Tools that are read, money, time and parts of a whole, set out from what a check reads.
    (guide / "tools.toml").write_text((ROOT / "tests" / "fixtures" / "tools_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
    lazy("tools.html", lambda: build_page.build(guide / "tools.toml"))
    # A pack with math to draw, where the typesetter cannot be loaded.
    lazy("shut/ties.html", lambda: built("ties.html"))
    # Problems with more than one answer to them: choices, parts, several known mistakes, answers that vary or are
    # about right, two worked examples, and a pack whose answers are words in each of its two languages.
    for name in ("several", "several_es"):
        (guide / f"{name}.toml").write_text((ROOT / "tests" / "fixtures" / f"{name}_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
        lazy(f"{name}.html", lambda name=name: build_page.build(guide / f"{name}.toml"))
    # Every picture a worksheet can draw, with a script added that measures them once they are drawn.
    (guide / "pictures.toml").write_text(picture_pack(), encoding="utf-8")
    lazy("pictures.html", lambda: build_page.build(guide / "pictures.toml").replace("</body>", MEASURE + "</body>"))
    # Lesson plans: every sample's, and the format guide's example.
    import lesson_plan
    for plan in sorted((ROOT / "samples").glob("*/plan.toml")):
        lazy(f"plan-{plan.parent.name}.html", lambda plan=plan: lesson_plan.build(plan))
    aq_plan = ROOT / "samples" / "aquarium-surface-and-volume" / "plan.toml"
    for alt_layout in ("guide", "edition"):
        lazy(f"plan-aq-{alt_layout}.html", lambda alt_layout=alt_layout: lesson_plan.build(aq_plan, layout=alt_layout))
    (guide / "plan.toml").write_text((ROOT / "tests" / "fixtures" / "example_plan.toml").read_text(encoding="utf-8"), encoding="utf-8")
    lazy("plan-guide.html", lambda: lesson_plan.build(guide / "plan.toml"))
    # The same plan with a quick check whose answer is math, which the page typesets once it is confirmed.
    (guide / "plan-root.toml").write_text(
        (ROOT / "tests" / "fixtures" / "example_plan.toml").read_text(encoding="utf-8")
        .replace("text.en = 'What is \\(\\frac{2}{3} + \\frac{1}{4}\\)?'", "text.en = 'Simplify \\(\\sqrt{12}\\).'")
        .replace('answer = "11/12"\nshow_as = "fraction"\ncheck = \'F(2, 3).add(F(1, 4))\'', 'answer = "2\\\\sqrt{3}"\nshow_as = "math"\ncheck = \'root(12)\''),
        encoding="utf-8")
    assert "check = 'root(12)'" in (guide / "plan-root.toml").read_text(encoding="utf-8")
    lazy("plan-root.html", lambda: lesson_plan.build(guide / "plan-root.toml"))
    # The same plan with a quick check that has given numbers, a picture and a unit.
    (guide / "plan-rope.toml").write_text(
        (ROOT / "tests" / "fixtures" / "example_plan.toml").read_text(encoding="utf-8")
        .replace("text.en = 'What is \\(\\frac{2}{3} + \\frac{1}{4}\\)?'", "text.en = 'A rope is {given.long} m long. Cut it into {given.parts} equal pieces. How long is each piece?'")
        .replace('answer = "11/12"\nshow_as = "fraction"\ncheck = \'F(2, 3).add(F(1, 4))\'',
                 'answer = "3/4"\nshow_as = "fraction"\nunit = { en = "m" }\ncheck = \'given.long / given.parts\'\ngiven = { long = 3, parts = 4 }\n'
                 'figure = { strip = [{ parts = [[1, "?"], [1, ""], [1, ""], [1, ""]], total = "{given.long} m" }] }'),
        encoding="utf-8")
    assert "check = 'given.long / given.parts'" in (guide / "plan-rope.toml").read_text(encoding="utf-8") and "strip" in (guide / "plan-rope.toml").read_text(encoding="utf-8")
    lazy("plan-rope.html", lambda: lesson_plan.build(guide / "plan-rope.toml"))
    # An open problem whose check keeps what its key shows, a number written into the key's picture.
    (guide / "open-kept.toml").write_text(OPEN_KEPT, encoding="utf-8")
    lazy("open-kept.html", lambda: build_page.build(guide / "open-kept.toml"))
    # The guide's plan with no network.
    lazy("shut/plan-guide.html", lambda: built("plan-guide.html"))

    class Handler(http.server.SimpleHTTPRequestHandler):
        def do_GET(self):
            name = self.path.split("?", 1)[0].split("#", 1)[0].lstrip("/")
            if name in pages:
                try:
                    built(name)
                except Exception as error:
                    BUILD_FAILURES.append(f"{name} could not be built: {type(error).__name__}: {error}")
                    self.send_error(500)
                    return
            super().do_GET()

        def end_headers(self):
            self.send_header("Content-Security-Policy", SHUT if self.path.startswith("/shut/") else CSP)
            super().end_headers()

        def log_message(self, *args):
            pass

    class Server(socketserver.ThreadingTCPServer):
        daemon_threads = True

    httpd = Server(("127.0.0.1", 0), functools.partial(Handler, directory=str(folder)))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{httpd.server_address[1]}"
    httpd.shutdown()


CUT_STORY = """export default function story(S) {
  return {
    beats: [{ dur: 4, en: "A board.", es: "Un pizarrón." }],
    camera: [[0, 640, 360, 1]],
    math: { cut: ["203 \\\\times 4 = 812", "#F4F0E6", { strut: false }] },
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


# Every picture the pack guide shows, one to a problem, in two languages side by side (the longest labels a sheet
# prints), and one more whose words are all wide letters.
PICTURE_PACK = """format_version = 2
langs = ["en", "es"]
default_lang = "both"
[example]
answer = "5"
check = "2 + 3"
[example.text]
en = "Two and three."
es = "Dos y tres."
[example.steps]
en = ["Start at 2.", "Count on 3."]
es = ["Empieza en 2.", "Cuenta 3 más."]
"""
PICTURE_PROBLEM = """
[[problem]]
id = "p{n}"
level = "practice"
form = "{form}"
{answer}
{where} = {figure}
{given}[problem.text]
en = "Twice {n}.{shown}"
es = "El doble de {n}.{shown}"
[problem.hints]
en = ["A.", "B.", "C."]
es = ["A.", "B.", "C."]
[problem.solution]
en = ['Twice {n} is \\({n} + {n}\\).', 'The picture gives \\({{}}\\), which is {{}}.']
es = ['El doble de {n} es \\({n} + {n}\\).', 'El dibujo da \\({{}}\\), o sea {{}}.']
[problem.work]
en = "Use the picture."
es = "Usa el dibujo."
"""
# An open problem, which no program checks, showing a solution with a blank to fill in.
OPEN_PROBLEM = """
[[problem]]
id = "open"
level = "stretch"
form = "always"
open = true
[problem.text]
en = "Is twice a whole number always even? Explain."
es = "¿El doble de un número entero siempre es par? Explica."
[problem.steps]
en = ["Twice 3 is ___.", "Twice 4 is ___."]
es = ["El doble de 3 es ___.", "El doble de 4 es ___."]
[problem.look_for]
en = ["Tries several numbers.", "Says the doubles pair up, so nothing is left over."]
es = ["Prueba varios números.", "Dice que los dobles forman parejas, así que no sobra nada."]
[problem.hints]
en = ["A.", "B.", "C."]
es = ["A.", "B.", "C."]
[problem.work]
en = "Use words and a drawing."
es = "Usa palabras y un dibujo."
"""
# Run in the page once its sheets are drawn: is any word on a picture outside the picture, or any picture wider than the sheet?
MEASURE = """<script>
(function () {
  var root = document.documentElement, tries = 0;
  function measure() {
    var panel = "#kit-panel-" + (root.dataset.kitTab === "key" ? "key" : "worksheet");      // the one on show
    var sheet = document.querySelector(panel + " .sheet").getBoundingClientRect(), bad = [];
    var pictures = document.querySelectorAll(panel + " svg.figure, " + panel + " svg.box-figure, " + panel + " table.figure");
    pictures.forEach(function (picture) {
      var place = picture.getBoundingClientRect();
      if (!place.width) { bad.push("not drawn"); }
      if (place.right > sheet.right + 0.5 || place.left < sheet.left - 0.5) { bad.push("wider than the sheet"); }
      if (!picture.viewBox) { return; }
      var box = picture.viewBox.baseVal;
      picture.querySelectorAll("text").forEach(function (text) {
        // Where the word is in the picture's own units, through any group that moves or turns it: a small picture
        // set down in a scene is drawn inside a group, and getBBox alone answers in that group's units.
        var b = text.getBBox(), through = picture.getScreenCTM().inverse().multiply(text.getScreenCTM());
        var corners = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].map(function (corner) {
          return new DOMPoint(corner[0], corner[1]).matrixTransform(through);
        });
        var xs = corners.map(function (corner) { return corner.x; }), ys = corners.map(function (corner) { return corner.y; }), slack = 0.01;
        if (Math.min.apply(null, xs) < box.x - slack || Math.min.apply(null, ys) < box.y - slack ||
            Math.max.apply(null, xs) > box.x + box.width + slack || Math.max.apply(null, ys) > box.y + box.height + slack) { bad.push("cut: " + text.textContent); }
      });
    });
    root.setAttribute("data-kit-pictures", pictures.length + " " + (bad.length ? bad.join("; ") : "ok"));
    // Every shape a rule fills by its class is filled: a counter, a plotted point, a part of a spinner, the closed
    // end of an inequality. One left hollow means the rule for hollow shapes has outranked the rule for its class.
    var filled = ".counter, .point, .sector, .end, .column, .pin, .dot, .coin, .bill, .block, .cell, .bond, .card, .ruler, .part, circle.thing, rect.thing, ellipse.thing, path.thing";
    var seen = {}, hollow = {};
    document.querySelectorAll(panel + " svg.figure").forEach(function (picture) {
      picture.querySelectorAll(filled).forEach(function (shape) {
        var name = shape.getAttribute("class").split(" ")[0];
        seen[name] = true;
        if (getComputedStyle(shape).fill === "none") { hollow[name] = true; }
      });
    });
    root.setAttribute("data-kit-filled", Object.keys(seen).length + " " + (Object.keys(hollow).sort().join(",") || "ok"));
  }
  (function wait() {
    if (root.dataset.kitTypeset === "done" || ++tries > 600) { document.fonts.ready.then(measure); } else { setTimeout(wait, 50); }
  })();
})();
</script>"""


# A check that reaches the right answer with numbers worked out in someone's head: 12 is 4 times 3.
DOUBTED = ("check = 'root(given.area)'", "check = 'root(4) * root(3)'")


def answered(n, answer=None, figure=None):
    """The answer and check of a problem that is here only for its picture to be measured: twice n, or the answer
    its picture is drawn with, which the check hands back from a given its words print. The check names the sheet's
    picture, as one that reads it does: one that never looks at it is asked why."""
    first = re.match(r"\{\s*(\w+)", figure) if figure else None
    reads = f"let drawn = figure.{first.group(1)}\n" if first else ""
    if answer is None:
        return f"answer = \"{2 * n}\"\ncheck = '''\n{reads}{n} + {n}\n'''", "", ""
    # An inequality is built, as a real check builds one: a check that types its sign is asked which way it points.
    unequal = re.fullmatch(r"([a-z]) ([<>]=?) (\d+)", str(answer))
    worked = f'Inequality(P("{unequal.group(1)}"), "{unequal.group(2)}", given.drawn)' if unequal else "given.drawn"
    drawn = unequal.group(3) if unequal else answer if re.fullmatch(r"\d+", str(answer)) else f'"{answer}"'
    math = "show_as = \"math\"\n" if re.search(r"[a-z].*[=<>]", str(answer)) else ""
    return (f"answer = \"{answer}\"\n{math}check = '''\n{reads}{worked}\n'''", f"[problem.given]\ndrawn = {drawn}\n", " {given.drawn}")


def picture_pack():
    from test_pack_file import pictures_in_the_guide, answer_in_the_guide, answer_drawn_in
    guide = pictures_in_the_guide()[0]
    shown = pictures_in_the_guide()[1] + ['{ strip = [{ name = "Omar WWW", parts = [[4, "MMMM WWWW"], [9, "9 white"]], total = "MMMM WWWW mmmm" }] }',
                                          '{ shape = [[0, 0], [6, 0], [6, 4], [0, 4]], sides = ["MMMM WWWW mm", "WWWW MMMM mm", "MMMM WWWW mm", "WWWW MMMM mm"] }',
                                          '{ line = [0, 1], points = [[0, "WWWW MMMM mm"], [1, "MMMM WWWW mm"]], hops = [[0, 1, "MMMM WWWW mm"]] }']
    pack = PICTURE_PACK
    # A picture the child answers on comes with the answer that finishes it: the key circles, joins or draws it.
    for n, figure in enumerate(shown, 1):
        answer, given, says = answered(n, answer_in_the_guide(guide, figure), figure)
        pack += PICTURE_PROBLEM.format(n=n, answer=answer, where="figure", figure=figure, given=given,
                                       form=("direct", "missing", "compare")[n % 3], shown=says)
    # The pictures the guide shows for a key, each on a problem that has none on its worksheet.
    finished = re.findall(r"^key_figure = (\{.*\})(?:\s+#.*)?$", guide, re.M)
    for n, figure in enumerate(finished, len(shown) + 1):
        # A number the key's picture shows is one its problem states, or the checks would say that nothing checked it.
        numbers = ", ".join(dict.fromkeys(re.findall(r"\d+(?:\.\d+)?", re.sub(r'"[^"]*[A-Za-z][^"]*"', "", figure))))
        # An expression the key's picture is drawn from is one the problem states too, as a problem about it does.
        stated = re.search(r'sign_chart = "([^"{}]+)"', figure)
        # A picture the key draws from the answer, with "{}" where a number goes, takes an answer that fits it.
        # On a number line "{}" names a point, so the answer is where that point is.
        named = re.search(r'line = .*points = \[\["([^"]+)", "\{\}"', figure)
        answer, given, says = answered(n, named.group(1) if named else answer_drawn_in(figure))
        pack += PICTURE_PROBLEM.format(n=n, answer=answer, where="key_figure", figure=figure, given=given, form="direct",
                                       shown=(f" ({numbers})" if numbers else "") + (f" \\\\({stated.group(1)}\\\\)" if stated else "") + says)
    # One problem whose check reads its own picture: the answer is the number of objects drawn.
    counted = PICTURE_PROBLEM.format(n=0, answer='answer = "7"\ncheck = "F(figure.objects)"', where="figure", figure="{ objects = 7 }",
                                     given="", form="direct", shown="")
    return pack + counted.replace('id = "p0"', 'id = "counted"') + OPEN_PROBLEM


def fenced(name, language, after=""):
    text = (ROOT / "reference" / name).read_text(encoding="utf-8")
    if after:
        text = text.split(after, 1)[1]
    return text.split(f"```{language}\n", 1)[1].split("```", 1)[0]


# What each artifact the agent makes for a teacher loaded as it ran: the engine, the code that reads a box to answer
# on screen, the pack for it, and the boxes. A page built to answer on screen loads all of it (docs/architecture-tiers.md).
TEACHER_ARTIFACTS = ("guide-plain", "students", "drill", "princess-drawing-book", "plan-guide", "fractions-same-denominator",
                     "fractions-dino-dig")
TIER = """<script>
document.documentElement.dataset.kitTier = JSON.stringify({ engine: typeof window.KitCore, grader: typeof window.KitGrader,
  wasm: !!document.getElementById("kit-grader-wasm"), box: typeof window.KitOnScreen,
  pack: !!document.getElementById("kit-pack"), boxes: document.querySelectorAll(".on-screen").length });
</script>"""


def nothing_read(page):
    """The page with none of the texts its build read: a lesson or a story may then show nothing it writes."""
    found = re.search(r'<script type="application/json" id="kit-page">(.*?)</script>', page, re.S)
    data = json.loads(found.group(1))
    assert data["read"], "the build read the texts the page plays"
    data["read"] = []
    return page[:found.start(1)] + build_page._json_safe(json.dumps(data, ensure_ascii=False)) + page[found.end(1):]


# A page the server could not build, said by the open_page that asked for it.
BUILD_FAILURES = []


def open_page(url):
    # --no-sandbox: on CI's Linux machines Chrome cannot start its own sandbox and would draw nothing.
    done = subprocess.run([str(CHROME), "--headless=new", "--no-sandbox", "--disable-dev-shm-usage", "--enable-logging=stderr", "--v=0",
                           "--virtual-time-budget=240000",
                           "--dump-dom", url], capture_output=True, text=True, timeout=600)
    if BUILD_FAILURES:
        raise AssertionError(BUILD_FAILURES.pop(0))
    attributes = dict(re.findall(r'data-kit-([\w-]+)="([^"]*)"', re.search(r"<html[^>]*>", done.stdout).group(0)))
    errors = [line for line in done.stderr.splitlines() if "CONSOLE" in line and re.search(r"Uncaught|Refused|Error", line)]
    return attributes, errors, done.stdout


@pytest.mark.parametrize("sample", smoke(SAMPLES, lambda sample: sample.name in ("fractions-same-denominator", "princess-drawing-book")),
                         ids=lambda sample: sample.name)
def test_the_page_confirms_every_answer_typesets_its_math_and_runs_its_lesson(server, sample):
    pack = pack_file.load(sample / "pack.toml")
    attributes, errors, dom = open_page(f"{server}/{sample.name}.html#checks")
    assert errors == [], errors
    # Its answers were checked, by the engine its pack names, when the page was built.
    assert attributes.get("checks") == "ok" and attributes.get("checked-with") == "build", attributes
    assert attributes.get("typeset") == "done", attributes
    key = re.sub(r"<script.*?</script>", "", dom.split('id="kit-panel-key"', 1)[1].split('id="kit-panel-', 1)[0], flags=re.S)
    if pack_file.is_young(pack):
        # A sheet for young children: the page tells the adult to read the directions aloud, and says nothing of a
        # grid, because the sheet has none. Its key shows the page finished, with something circled or joined.
        shown = printed(re.sub(r"<script.*?</script>", "", dom, flags=re.S))
        aloud = "the direction aloud" if pack.get("sheet") == "book" else "Read each direction aloud"
        assert aloud in shown and "in the grid" not in shown, shown[:1500]
        drawn = {kind for problem in pack["problem"] for kind in (problem.get("figure") or {})}
        for kind, mark in (("pick", 'class="ring"'), ("match", 'class="join"'), ("pattern", 'class="blank checked"')):
            assert kind not in drawn or mark in key, f"the key finishes its {kind} picture"
        assert any(mark in key for mark in ('class="ring"', 'class="join"', 'class="blank checked"'))
        assert "{}" not in printed(key), "every {} was given its answer"
        return
    # The page tells the teacher what the materials are for and where students show their work.
    work_space = (pack.get("layout") or {}).get("work_space", "grid")
    if work_space == "grid":
        assert "Students show their work in the grid under each problem" in dom
    else:
        assert "Show your work" in dom
    # The key works every problem that has an answer through in steps, and each solution ends on its checked answer.
    answers = [problem for problem in pack["problem"] if not problem.get("open")]
    solutions = re.findall(r'<ol lang="en" class="solution">(.*?)</ol>', key, flags=re.S)
    assert len(solutions) == len(answers), (len(solutions), len(answers))
    assert all('checked' in steps.rsplit("<li>", 1)[1] for steps in solutions), "the last step of each holds the checked answer"
    assert "{}" not in printed(key), "every {} was given its answer"
    if (sample / "lesson.js").exists():
        assert attributes.get("lesson") == "done", (attributes, re.search(r'id="kit-lesson-status"[^>]*>([^<]*)', dom).group(1))
        assert attributes.get("layout") == "ok", re.findall(r'<li class="bad">(Step \d+[^<]*)', dom)


@pytest.mark.parametrize("sample", smoke([s for s in SAMPLES if (s / "story.js").exists()], lambda sample: sample.name == "fractions-dino-dig"),
                         ids=lambda sample: sample.name)
def test_a_story_plays_to_the_end_with_clean_words_and_never_stands_still(server, sample):
    attributes, errors, dom = open_page(f"{server}/{sample.name}.html#checks")
    assert errors == [], errors
    assert attributes.get("lesson") == "done", (attributes, re.search(r'id="kit-lesson-status"[^>]*>([^<]*)', dom).group(1))
    assert attributes.get("layout") == "ok", re.findall(r'<li class="bad">(Step \d+[^<]*)', dom)
    motion = [float(m) for m in attributes["motion"].split(",")]
    assert min(motion) >= 0.3, motion


@pytest.mark.sweep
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


@pytest.mark.sweep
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


@pytest.mark.sweep
def test_the_guides_shader_example_plays_cleanly(server):
    attributes, errors, dom = open_page(f"{server}/guide-shader.html#checks")
    assert errors == [], errors
    assert attributes.get("lesson") == "done", (attributes, re.search(r'id="kit-lesson-status"[^>]*>([^<]*)', dom).group(1))
    assert attributes.get("layout") == "ok", re.findall(r'<li class="bad">(Step \d+[^<]*)', dom)


@pytest.mark.sweep
def test_the_guides_second_lesson_plays_cleanly(server):
    attributes, errors, dom = open_page(f"{server}/guide-second.html#checks")
    assert errors == [], errors
    assert attributes.get("lesson") == "done", (attributes, re.search(r'id="kit-lesson-status"[^>]*>([^<]*)', dom).group(1))
    assert attributes.get("layout") == "ok", re.findall(r'<li class="bad">(Step \d+[^<]*)', dom)


@pytest.mark.sweep
def test_every_line_in_the_guides_menu_of_pictures_and_motions_plays(server):
    rows = len(build_menu.options())
    assert rows >= 60, rows
    attributes, errors, dom = open_page(f"{server}/guide-menu.html#checks")
    assert errors == [], errors
    assert attributes.get("lesson") == "done", (attributes.get("menu-row"), re.search(r'id="kit-lesson-status"[^>]*>([^<]*)', dom).group(1))
    assert attributes.get("menu-row", "").startswith(f"{rows}. "), attributes.get("menu-row")


@pytest.mark.sweep
def test_a_shader_that_does_not_compile_stops_its_lesson_and_says_why(server):
    attributes, errors, dom = open_page(f"{server}/broken-shader.html#checks")
    assert errors == [], errors
    assert attributes.get("lesson") == "stopped", attributes
    assert "The shader did not compile" in dom and "colr" in dom.split("The shader did not compile")[1][:200]


def florida_standards():
    import json
    catalog = json.loads((ROOT / "reference" / "standards" / "us-fl.best-math-2025.json").read_text(encoding="utf-8"))
    return catalog["clusters"]


def test_the_standards_map_draws_every_standard_and_opens_one_from_its_address(server):
    attributes, errors, dom = open_page(f"{server}/standards-map.html#us-fl.best-math-2025/MA.6.AR.3")
    assert errors == [], errors
    html_tag = re.search(r"<html[^>]*>", dom).group(0)
    assert 'data-map="ready"' in html_tag
    assert f'data-map-standards="{len(florida_standards())}"' in html_tag
    assert "Ratios and unit rates" in dom.split('id="map-detail"')[1][:4000]
    # The old hyphenated Florida bookmark is not a valid address any more.
    _, errors, dom = open_page(f"{server}/standards-map.html#MA-6-AR-3")
    assert errors == [], errors
    assert re.search(r'<aside class="panel" id="map-panel"[^>]*\bhidden\b', dom)


@pytest.mark.sweep
def test_the_standards_map_opens_another_framework_from_its_address_without_its_wording(server):
    import sys
    from urllib.parse import quote
    sys.path.insert(0, str(ROOT / "src"))
    import build_map
    import lookup
    california = lookup.catalog("us-ca.ccssm-2013")
    found = build_map.framework(california, {})
    first = next(iter(found["standards"]))
    key = found["details"][first]["key"]
    _, errors, dom = open_page(f"{server}/standards-map.html#{quote(california.id, safe='')}/{quote(key, safe='')}")
    assert errors == [], errors
    assert re.findall(r'<option value="\d+"[^>]*>([^<]+)</option>', dom) == [lookup.catalog(one).data["short_name"] for one in lookup.installed()]
    panel = dom.split('id="map-detail"')[1].split("</aside>")[0]
    codes = [row["code"] for row in found["benchmarks"] if row["standard"] == first]
    assert all(code in panel for code in codes) and "Its wording is in the source" in panel
    # Its terms keep its words off a page: no standard's wording is anywhere on the map.
    assert not any(entry["text"] in dom for entry in california.entries if entry["kind"] == "standard" and len(entry["text"]) > 30)
    assert 'data-view="connections"' in dom and re.search(r'<div class="seg views"[^>]*hidden', dom)


def test_standards_map_bookmarks_survive_reorder_single_build_punctuation_and_tx_footer(tmp_path):
    """Stable lossless bookmarks survive framework reorder, single-framework builds, reversed entries,
    punctuation (hyphens, slashes, percents, §), reload, missing/ambiguous targets, and minimal cards;
    Texas Independent Study suppresses the choose-a-level practice prompt."""
    import copy
    import json
    import sys
    from urllib.parse import quote
    sys.path.insert(0, str(ROOT / "src"))
    import build_map
    import lookup

    # 1. Normal map vs swapped CA/MA order vs single-framework CA map: CA K.CC.1 bookmark always opens CA K.CC.1.
    full_html = build_map.build({})
    m = re.search(r'<script type="application/json" id="map-data">(.*?)</script>', full_html, re.S)
    payload = json.loads(m.group(1).replace("<\\/", "</"))
    ca_fw = next(fw for fw in payload["frameworks"] if fw["id"] == "us-ca.ccssm-2013")
    kcc1_cluster = next(b["standard"] for b in ca_fw["benchmarks"] if b["code"] == "K.CC.1")
    kcc1_key = ca_fw["details"][kcc1_cluster]["key"]
    ca_hash = f"#{quote(ca_fw['id'], safe='')}/{quote(kcc1_key, safe='')}"

    swapped = copy.deepcopy(payload)
    ci = next(i for i, fw in enumerate(swapped["frameworks"]) if fw["id"] == "us-ca.ccssm-2013")
    mi = next(i for i, fw in enumerate(swapped["frameworks"]) if fw["id"] == "us-ma.frameworks-math-2017")
    swapped["frameworks"][ci], swapped["frameworks"][mi] = swapped["frameworks"][mi], swapped["frameworks"][ci]
    # Also reverse CA entries in swapped map to verify entry-order stability.
    ca_raw = json.loads((lookup.STANDARDS / "us-ca.ccssm-2013.json").read_text(encoding="utf-8"))
    swapped["frameworks"][mi] = build_map.framework(lookup.Catalog({**ca_raw, "entries": list(reversed(ca_raw["entries"]))}), {})

    swap_html = full_html[:m.start(1)] + json.dumps(swapped, ensure_ascii=False).replace("</", "<\\/") + full_html[m.end(1):]
    single_html = build_map.build({}, frameworks=["us-ca.ccssm-2013"])
    p_full, p_swap, p_single = tmp_path / "full.html", tmp_path / "swap.html", tmp_path / "single.html"
    p_full.write_text(full_html, encoding="utf-8")
    p_swap.write_text(swap_html, encoding="utf-8")
    p_single.write_text(single_html, encoding="utf-8")

    for page in (p_full, p_swap, p_single):
        _, errors, dom = open_page(page.as_uri() + ca_hash)
        assert errors == [], (page.name, errors)
        panel = dom.split('id="map-detail"')[1].split("</aside>")[0]
        assert "K.CC.1" in panel and "AII.N-CN.A.1" not in panel, (page.name, panel[:400])

    # Old positional #f2-C143, missing framework/code, and malformed % escapes stay safely closed.
    for bad_hash in ("#f2-C143", "#us-ca.ccssm-2013/NO-SUCH-CODE", "#unknown.fw-2026/K.CC.1", "#%E0%A4%A/bad",
                     "#MA-6-AR-3", "#connections-MA-6-AR-3", "#MA-4-FR-2", "#MA-K-NSO-1"):
        _, errors, dom = open_page(p_swap.as_uri() + bad_hash)
        assert errors == [], (bad_hash, errors)
        assert re.search(r'<aside class="panel" id="map-panel"[^>]*\bhidden\b', dom), bad_hash

    # Hyphenated MA code and Texas § code open and round-trip cleanly.
    ma_hash = f"#{quote('us-ma.frameworks-math-2017', safe='')}/{quote('AI.N-RN.A.1', safe='')}"
    _, errors, dom = open_page(p_full.as_uri() + ma_hash)
    assert errors == [], errors
    assert "AI.N-RN.A.1" in dom.split('id="map-detail"')[1].split("</aside>")[0]

    tx_hash = f"#{quote('us-tx.teks-math-2025', safe='')}/{quote('§111.2(b)(2)(A)', safe='')}"
    _, errors, dom = open_page(p_full.as_uri() + tx_hash)
    assert errors == [], errors
    assert "§111.2(b)(2)(A)" in dom.split('id="map-detail"')[1].split("</aside>")[0]

    # Minimal valid entry with slashes/percent in code renders a titled card, opens on click, and reloads from its hash.
    minimal = {
        "schema_version": 1, "id": "test.punct-2026", "name": "Punct", "short_name": "Punct",
        "jurisdiction": "US-XX", "edition": "2026", "headings": {"standards": {"en": "Standards"}},
        "source": {"document": "Doc", "url": "https://example.org/doc", "retrieved": "2026-12-19"},
        "entries": [{"kind": "standard", "code": "A-1/2%3", "text": "Minimal punctuated standard."}],
    }
    min_fw = build_map.framework(lookup.Catalog(minimal), {})
    min_html = full_html[:m.start(1)] + json.dumps({"frameworks": [min_fw]}, ensure_ascii=False).replace("</", "<\\/") + full_html[m.end(1):]
    click_probe = """<script>window.addEventListener("load", () => {
      const btn = document.querySelector(".card-open");
      if (btn) btn.click();
      document.documentElement.setAttribute("data-kit-open", String(!document.getElementById("map-panel").hidden));
      document.documentElement.setAttribute("data-kit-hash", location.hash);
    });</script>"""
    p_min = tmp_path / "min.html"
    p_min.write_text(min_html.replace("</html>", click_probe + "</html>"), encoding="utf-8")
    attrs, errors, _ = open_page(p_min.as_uri())
    assert errors == [] and attrs.get("open") == "true" and attrs.get("hash") == "#test.punct-2026/A-1%2F2%253", attrs
    p_min_plain = tmp_path / "min-reload.html"
    p_min_plain.write_text(min_html, encoding="utf-8")
    _, errors, dom = open_page(p_min_plain.as_uri() + attrs["hash"])
    assert errors == [] and "A-1/2%3" in dom.split('id="map-detail"')[1].split("</aside>")[0]

    # Texas footer: all-level view says "Some levels", Independent Study has no choose-a-level prompt, grade 3 shows practices.
    tx_at = lookup.installed().index("us-tx.teks-math-2025")
    tx_probe = """<script>window.addEventListener("load", () => {
      const root = document.documentElement, foot = () => document.getElementById("map-foot").textContent;
      const sel = document.getElementById("map-framework");
      sel.value = "TX_AT"; sel.dispatchEvent(new Event("change", { bubbles: true }));
      root.setAttribute("data-kit-all", String(foot().includes("Some levels") && foot().includes("choose a level to see them") && !foot().includes("Each of its levels")));
      document.querySelector('#map-grades [data-grade="Independent Study in Mathematics"]').click();
      root.setAttribute("data-kit-ism", String(!foot().includes("choose a level to see them") && !document.querySelector("#map-foot .map-practices")));
      document.querySelector('#map-grades [data-grade="K"]').click();
      root.setAttribute("data-kit-k", String(!!document.querySelector("#map-foot .map-practices") && foot().includes("§111.2(b)(1)(A)")));
    });</script>""".replace("TX_AT", str(tx_at))
    p_tx = tmp_path / "tx.html"
    p_tx.write_text(full_html.replace("</html>", tx_probe + "</html>"), encoding="utf-8")
    attrs, errors, _ = open_page(p_tx.as_uri())
    assert errors == [] and {k: attrs.get(k) for k in ("all", "ism", "k")} == {"all": "true", "ism": "true", "k": "true"}, attrs


@pytest.mark.sweep
def test_the_standards_map_shows_a_levels_own_practices_when_the_level_is_chosen(tmp_path):
    import sys
    sys.path.insert(0, str(ROOT / "src"))
    import build_map
    import lookup
    at = lookup.installed().index("us-tx.teks-math-2025")
    script = """<script>
    window.addEventListener("load", () => {
      const root = document.documentElement, foot = () => document.getElementById("map-foot");
      const check = (ok, name) => { if (ok) root.setAttribute("data-kit-" + name, "yes"); };
      const select = document.getElementById("map-framework");
      select.value = "AT";
      select.dispatchEvent(new Event("change", { bubbles: true }));
      check(foot().textContent.includes("choose a level to see them") && !foot().querySelector(".map-practices"), "levels");
      document.querySelector('#map-grades [data-grade="3"]').click();
      const own = foot().querySelector(".map-practices");
      check(own && own.querySelectorAll("a").length === 7 && own.textContent.includes("grade 3") &&
            own.textContent.includes("§111.5(b)(1)(A)"), "grade");
      document.querySelector('#map-grades [data-grade="all"]').click();
      check(!foot().querySelector(".map-practices"), "all");
    });
    </script>""".replace("AT", str(at))
    page = tmp_path / "standards-map.html"
    page.write_text(build_map.build().replace("</html>", script + "</html>"), encoding="utf-8")
    attributes, errors, _ = open_page(page.as_uri())
    assert errors == [], errors
    assert {k: attributes.get(k) for k in ("levels", "grade", "all")} == dict.fromkeys(("levels", "grade", "all"), "yes"), attributes

@pytest.mark.sweep
def test_an_open_standard_draws_how_it_connects(server):
    _, errors, dom = open_page(f"{server}/standards-map.html#us-fl.best-math-2025/MA.4.FR.2")
    assert errors == [], errors
    panel = dom.split('id="map-detail"')[1].split("</aside>")[0]
    assert 'class="pn sel" data-node="MA.4.FR.2"' in panel
    assert 'data-node="MA.3.FR.1"' in panel and 'data-node="MA.5.FR.2"' in panel
    assert "Two steps on" in panel


@pytest.mark.sweep
def test_a_crowded_standard_keeps_its_diagram_to_one_step_each_way(server):
    _, errors, dom = open_page(f"{server}/standards-map.html#us-fl.best-math-2025/MA.6.AR.3")
    assert errors == [], errors
    panel = dom.split('id="map-detail"')[1].split("</aside>")[0]
    assert 'class="pn sel" data-node="MA.6.AR.3"' in panel
    assert "Two steps" not in panel


@pytest.mark.sweep
def test_the_connections_view_draws_the_early_learning_links_and_says_they_are_the_projects(server):
    _, errors, dom = open_page(f"{server}/standards-map.html#connections/us-fl.early-learning-math-2017/V.A.4")
    assert errors == [], errors
    graph = graph_of(dom)
    assert graph.count("data-gnode=") == 23 and graph.count('class="ge ') == 24 and graph.count('class="ge soft') == 14
    assert graph.count('class="glabel"') == 6, "each component is named once"
    assert 'data-chain-up="3"' in graph and 'data-chain-down="8"' in graph
    assert "not an official Florida alignment" in graph and "the guides list" not in graph
    _, errors, dom = open_page(f"{server}/standards-map.html#us-fl.early-learning-math-2017/V.A.4")
    panel = dom.split('id="map-detail"')[1].split("</aside>")[0]
    assert errors == [] and "Needed first." in panel and "(Guide p. 13 and 17)" in panel and "Helps." in panel and "V.A.4" in panel and "V.A.7" not in panel.split("bench-head")[1]


def graph_of(dom):
    return dom.split('id="map-graph"')[1].split('id="map-foot"')[0]


@pytest.mark.sweep
def test_the_connections_view_draws_every_standard_and_every_link(server):
    import sys
    sys.path.insert(0, str(ROOT / "src"))
    import build_map
    _, errors, dom = open_page(f"{server}/standards-map.html#connections")
    assert errors == [], errors
    assert 'data-map-view="connections"' in re.search(r"<html[^>]*>", dom).group(0)
    graph = graph_of(dom)
    assert graph.count("data-gnode=") == len(florida_standards())
    assert graph.count('class="ge ') == len(build_map.data()["frameworks"][0]["links"])


@pytest.mark.sweep
def test_the_connections_view_gives_kindergarten_and_each_grade_to_8_a_column(server):
    _, errors, dom = open_page(f"{server}/standards-map.html#connections")
    assert errors == [], errors
    heads = re.findall(r'<text class="ghead"[^>]*>([^<]+)</text>', graph_of(dom))
    assert heads[:9] == ["Kindergarten"] + [f"Grade {n}" for n in range(1, 9)], heads
    assert not re.search(r"Grade (K|0|NaN)\b", dom)
    chips = re.findall(r'data-grade="([^"]+)"[^>]*>([^<]+)<', dom)
    assert chips[:3] == [("all", "All grades"), ("K", "Kindergarten"), ("1", "Grade 1")], chips[:3]


@pytest.mark.sweep
def test_a_kindergarten_standard_opens_from_its_address_and_is_called_kindergarten(server):
    _, errors, dom = open_page(f"{server}/standards-map.html#us-fl.best-math-2025/MA.K.NSO.1")
    assert errors == [], errors
    panel = dom.split('id="map-detail"')[1].split("</aside>")[0]
    assert "MA.K.NSO.1 · Kindergarten ·" in panel and "Counting objects" in panel
    assert "MA.K.NSO.1.1" in panel and "Count up to 20 objects" in panel and "Grade" not in panel.split("</header>")[0]


@pytest.mark.sweep
def test_choosing_a_standard_lights_its_whole_chain_back_and_forward(server):
    _, errors, dom = open_page(f"{server}/standards-map.html#connections/us-fl.best-math-2025/MA.6.AR.3")
    assert errors == [], errors
    graph = graph_of(dom)
    # From Florida's guides: 6.AR.3 rests on 38 standards, back to kindergarten, and opens up 53; 5.FR.1 comes directly before it.
    assert 'data-chain-up="38"' in graph and 'data-chain-down="53"' in graph
    assert re.search(r'class="gn[^"]*\bup\b[^"]*" data-gnode="MA\.K\.NSO\.1"', graph)
    assert re.search(r'class="gn[^"]*\bup\b[^"]*\bnext\b[^"]*" data-gnode="MA\.5\.FR\.1"', graph)
    assert re.search(r'class="gn[^"]*\bdown\b[^"]*" data-gnode="MA\.7\.AR\.3"', graph)
    assert re.search(r'class="gn[^"]*\bsel\b[^"]*" data-gnode="MA\.6\.AR\.3"', graph)


OPEN_KEPT = """format_version = 2
langs = ["en"]
example = false

[[problem]]
id = "story"
level = "practice"
form = "direct"
open = true
given = { a = 3, b = 4 }
check = 'keep("sum", given.a + given.b);'
figure = { bond = ["?", "{given.a}", "{given.b}"] }
key_figure = { bond = ["{kept.sum}", "{given.a}", "{given.b}"] }
text = { en = "Make up a story for {given.a} + {given.b}, and finish the number bond." }
look_for = { en = ["A story that puts {given.a} things and {given.b} things together, {kept.sum} in all."] }
hints = { en = ["Who has some things?", "Who brings more?", "How many now?"] }
work = { en = "Write the story under the bond." }
"""


@pytest.mark.sweep
def test_a_plan_page_draws_its_quick_checks_picture_with_the_numbers_it_states(server):
    attributes, errors, dom = open_page(f"{server}/plan-rope.html")
    assert errors == [] and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", (errors, attributes)
    quick = dom.split('id="kit-plan-quick"')[1].split("</section>")[0]
    assert 'class="kit-quick"' in quick and "figure-strip" in quick, quick[:600]
    assert "A rope is 3 m long. Cut it into 4 equal pieces." in printed(quick) and "3 m" in printed(quick)
    answer = re.search(r'<p id="kit-plan-answer"[^>]*>(.*?)</p>', dom, re.S).group(1)
    assert " m" in printed(answer), answer


@pytest.mark.sweep
def test_an_open_problems_key_shows_what_its_check_kept(server):
    attributes, errors, dom = open_page(f"{server}/open-kept.html#key")
    assert errors == [] and attributes.get("checks") == "ok", (errors, attributes)
    key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
    assert "figure-bond" in key and ">7<" in key.split("figure-bond")[1].split("</svg>")[0], key[:800]
    assert "7 in all" in printed(key)
    checks = dom.split('id="kit-checks"')[1].split("</ul>")[0]
    assert "open: no answer to check, the teacher reads the response" in checks and "Look again" not in checks


PLANS = ["plan-guide"] + [f"plan-{plan.parent.name}" for plan in sorted((ROOT / "samples").glob("*/plan.toml"))]


@pytest.mark.parametrize("name", smoke(PLANS, lambda name: name == "plan-guide"))
def test_a_plan_page_works_out_its_quick_check_and_typesets_its_math(server, name):
    attributes, errors, dom = open_page(f"{server}/{name}.html")
    assert attributes.get("checks") == "ok", attributes
    assert attributes.get("typeset") == "done", attributes
    assert not errors, errors
    answer = re.search(r'<p id="kit-plan-answer"[^>]*>(.*?)</p>', dom, re.S)
    assert answer and "hidden" not in re.search(r'<p id="kit-plan-answer"[^>]*>', dom).group(0)


@pytest.mark.sweep
@pytest.mark.parametrize("page_name,layout_class", [
    ("plan-aquarium-surface-and-volume", "plan-layout-editorial"),
    ("plan-aq-guide", "plan-layout-guide"),
    ("plan-aq-edition", "plan-layout-edition"),
])
def test_plan_layouts_render_visual_figures_and_pass_checks(server, page_name, layout_class):
    attributes, errors, dom = open_page(f"{server}/{page_name}.html")
    assert errors == [] and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", (page_name, errors, attributes)
    assert layout_class in dom
    assert "[object Object]" not in dom
    assert 'data-kit-visual="1"><svg' in dom or 'data-kit-visual="0"><svg' in dom, page_name


@pytest.mark.sweep
def test_a_plan_page_typesets_the_answer_of_its_quick_check(server):
    # The answer is put on the page once it is confirmed, and the page says its math is done only after it is set.
    for name, source, plain in (("plan-root", r"2\sqrt{3}", "2√3"), ("plan-guide", r"\frac{11}{12}", "11/12")):
        attributes, errors, dom = open_page(f"{server}/{name}.html")
        assert errors == [] and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", (name, errors, attributes)
        answer = re.search(r'<span id="kit-plan-answer-value">(.*?)</span></p>', dom, re.S).group(1)
        found = re.fullmatch(r'<span class="tex done" data-tex="([^"]*)">(<svg.*</svg>)</span>', answer, re.S)
        assert found and html.unescape(found.group(1)) == source, (name, answer[:300])
        assert f'aria-label="{plain}"' in found.group(2) and "\\" not in printed(answer) and "merror" not in answer, (name, answer[:300])


@pytest.mark.sweep
def test_answers_are_printed_the_way_their_pack_states_them(server):
    for path, how in (("forms.html", "build"),):
        attributes, errors, dom = open_page(f"{server}/{path}#key")
        assert errors == [], (path, errors)
        assert attributes.get("checked-with") == how and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", (path, attributes)
        checks = dom.split('id="kit-checks"')[1].split("</ul>")[0]
        assert checks.count('<li class="ok">') == 15 and "Look again" not in checks, (path, checks[:1500])
        key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
        text = printed(key)
        said = [answer.strip() for answer in re.findall(r"Answer: (.*?)(?=The gap gives|Hint 1)", text)]
        # Each answer as its pack writes it: the zero a rounded number ends in, commas, the sign of the money and
        # whether it has cents, a degree sign, a list item by item, a unit that agrees and a long decimal.
        for answer in ("4.0", "$1,628.89", "$35", "$0.129", "€230.30", "47¢", "72°", "$1.25, $2.50", "1 hour", "7 games", "0.0000000000004"):
            assert answer in said, path + ": " + answer + " is not among " + " | ".join(said)
        typeset = [html.unescape(source) for source in re.findall(r'data-tex="([^"]*)"', key)]
        # A fraction not in lowest terms is typeset as written, and so is what its gap gives.
        for answer in (r"\frac{9}{12}", r"\frac{3}{12}", r"2\frac{6}{10}", r"\frac{1}{2}, \frac{3}{4}"):
            assert answer in typeset, (path, answer, typeset)
        for gap in ("The gap gives: 3.9", "The gap gives: $30", "The gap gives: 144 hours"):
            assert gap in text, (path, gap)
        assert "merror" not in key and "data-mjx-error" not in key and "{}" not in text, path
        # A line break in a problem's words is kept on the sheet.
        sheet = dom.split('id="kit-worksheet"')[1].split('id="kit-panel-key"')[0]
        assert "Plan A: $21 to join, then $5 a game.<br>Plan B: $8 a game.<br><br>After how many games" in sheet, path
        # Beside the blank, a unit by count is the word for many.
        assert ">hours<" in sheet and ">hour<" not in sheet and ">games<" in sheet, path
        # The worked example's last step takes its checked answer, a fraction left as the example writes it.
        assert r"\frac{6}{8}" in [html.unescape(source) for source in re.findall(r'data-tex="([^"]*)"', sheet)] and "{}" not in printed(sheet), path


@pytest.mark.sweep
def test_a_problem_with_more_than_one_answer_is_confirmed_and_printed(server):
    for path, how in (("several.html", "build"),):
        attributes, errors, dom = open_page(f"{server}/{path}#key")
        assert errors == [], (path, errors)
        assert attributes.get("checked-with") == how and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", (path, attributes)
        checks = dom.split('id="kit-checks"')[1].split("</ul>")[0]
        # Two examples, six answers of problems, two parts with an answer and one part that is open.
        assert checks.count('<li class="ok">') == 11 and "Look again" not in checks, (path, checks[:1500])
        listed = printed(checks)
        for line in ("example2 confirmed", "greatest · compare confirmed; the gap gives 5/12; 7/10", "multiples · cases confirmed; the gap gives 18, 26, 42, 54, 64",
                     "garden.a · direct confirmed; the gap gives 13", "garden.b · direct confirmed", "garden.c · direct open: no answer to check", "split · backwards confirmed; the gap gives 12, 12"):
            assert line in listed, (path, line, listed)
        key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
        text = re.sub(r"\s+", " ", printed(key))
        typeset = [html.unescape(source) for source in re.findall(r'data-tex="([^"]*)"', key)]
        # The list at the top: a letter for a choice, every letter that fits, an example, what is accepted, and each part.
        glance = text.split("Answers at a glance")[1].split("Practice")[0]
        for said in ("1B ", "2A, C, D 18, 42, 54", "342 chairs", "4for example ", "5about 900 cans (accept 850 to 950)", "6(a) 26 m (b) 40 m²", "79, 15"):
            assert said in glance, (path, said, glance)
        # Choices: the letter of the answer, the letter each known mistake leads to with the words for the mistake,
        # and the right ones filled in on the key.
        for said in ("The gap gives: A picks the greatest bottom number", "The gap gives: C picks the greatest top number", "Answer: A, C, D 18, 42, 54",
                     "The gap gives: A, B, C, D, E 18, 26, 42, 54, 64 circles every even number"):
            assert said in text, (path, said)
        assert key.count('<li class="right">') == 4 and r"\frac{3}{4}" in typeset and r"\frac{5}{12}" in typeset, path
        # An answer with an explanation to read, answers that vary, and an answer that is about right.
        assert "Answer: 42 chairsThe gap gives: 13 chairsWhat to look forSays the chairs are in 6 equal groups of 7." in text, path
        assert text.count("A program checked the answer, not the explanation.") == 1 and "Answers vary. For example:" in text, path
        assert "Answer: about 900 cans (accept 850 to 950)The gap gives: 700 cans" in text, path
        # Parts: each with its answer, what its gap gives or what to look for, and one solution that states each answer.
        assert ("(a)How long is the fence that goes all the way round it?Answer: 26 mThe gap gives: 13 m(b)What is its area?Answer: 40 m²(c)A second garden") in text, path
        assert "No program can check this one." in text and "The fence is 2 × (8 + 5) = 26 m.The area is 8 × 5 = 40 m²." in text, path
        # The key's pictures hold the answer of each part, and each thing of a list answer, in its own place.
        assert "fence (m)26area (m²)40" in text and "24915Answer: 9, 15" in text and "Half of 18 is 9.The other is 9 + 6 = 15." in text, path
        assert "merror" not in key and "data-mjx-error" not in key and "{}" not in text and "{answer." not in text, path
        sheet = dom.split('id="kit-worksheet"')[1].split('id="kit-panel-key"')[0]
        words = re.sub(r"\s+", " ", printed(sheet))
        # Two worked examples, the first solved two ways side by side, and the second stating both things of its answer.
        assert sheet.count('<section class="example">') == 2 and sheet.count('<div class="method">') == 2, path
        assert "Partial products15 × 10 = 15015 × 4 = 60150 + 60 = 210" in words and "Double and halve" in words and "30 × 7 = 210" in words, (path, words[:900])
        assert "So 23 boxes are filled and 4 pencils are left over." in words, path
        # The sheet prints choices to circle and letters its parts, and gives nothing away.
        assert sheet.count('<ol class="options">') == 2 and '<li class="right">' not in sheet, path
        assert [found for found in re.findall(r'<span class="part">\((.)\)</span>', sheet)] == ["a", "b", "c"], path
        assert "{}" not in words and "{answer." not in words, path


@pytest.mark.sweep
def test_answers_that_are_words_are_confirmed_and_printed_in_each_language(server):
    for folder, how in (("", "build"),):
        attributes, errors, dom = open_page(f"{server}/{folder}several_es.html#key")
        assert errors == [], (folder, errors)
        assert attributes.get("checked-with") == how and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", (folder, attributes)
        checks = dom.split('id="kit-checks"')[1].split("</ul>")[0]
        assert checks.count('<li class="ok">') == 5 and "day · direct confirmed; the gap gives Thursday / jueves" in printed(checks), (folder, printed(checks))
        key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
        text = re.sub(r"\s+", " ", printed(key))
        # The answer, what the gap gives and the last step of the solution, each in its own language.
        for said in ("Answer: FridayRespuesta: viernes", "The gap gives: ThursdayEl error da: jueves", "Count on from Monday: it will be Friday.", "Cuenta a partir del lunes: será viernes.",
                     "4 days are left.", "Quedan 4 días.", "Aeven / parBodd / impar", "Answer: B oddRespuesta: B impar", "Answer: yesRespuesta: sí", "Así que la respuesta es sí.",
                     "Answer: 36 pencilsRespuesta: 36 lápices", "The gap gives: 15 pencilsEl error da: 15 lápices",
                     "A program checked the answer, not the explanation. Read the student's thinking.Un programa revisó la respuesta, no la explicación."):
            assert said in text, (folder, said, text[:2500])
        glance = text.split("Respuestas de un vistazo")[1].split("Practice")[0]
        assert "1Friday / viernes" in glance and "2B odd / impar" in glance and "3yes / sí" in glance, (folder, glance)
        assert key.count('<li class="right">') == 1 and "{}" not in text, folder
        sheet = dom.split('id="kit-worksheet"')[1].split('id="kit-panel-key"')[0]
        words = re.sub(r"\s+", " ", printed(sheet))
        # The worked example's answer is in each language too, and so is the day each problem gives.
        assert "It will be Thursday." in words and "Será jueves." in words and "{}" not in words, (folder, words[:900])
        assert "Today is Tuesday." in words and "Hoy es martes." in words and "Today is Monday." in words and "Hoy es lunes." in words, (folder, words[:900])
        assert "{given." not in words and "{given." not in text and "[object" not in words + text, folder


@pytest.mark.sweep
def test_a_language_that_writes_its_numbers_another_way_is_read_and_printed_that_way(server):
    for folder, how in (("", "build"),):
        attributes, errors, dom = open_page(f"{server}/{folder}numbers_es.html#key")
        assert errors == [], (folder, errors)
        assert attributes.get("checked-with") == how and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", (folder, attributes)
        assert dom.split('id="kit-checks"')[1].split("</ul>")[0].count('<li class="ok">') == 5, folder
        key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
        text = printed(key)
        said = [answer.strip() for answer in re.findall(r"Respuesta: (.*?)(?=La brecha|El error|Pista 1)", text)]
        for answer in ("12.500 pasos", "3,75 €", "1,25; 3,75", "2,5"):
            assert answer in said, folder + ": " + answer + " is not among " + " | ".join(said)
        # What the gap gives is written the same way, and so are the numbers on the picture and in math.
        assert "2.505 pasos" in text and "2,505" not in text, folder
        ticks = re.findall(r"<text[^>]*>([^<]*)</text>", key.split('class="figure figure-line"')[1].split("</svg>")[0])
        assert ticks[:5] == ["0", "0,5", "1", "1,5", "2"], (folder, ticks)
        assert any(source == r"2{,}50 \times 1{,}5 = 3{,}75" for source in (html.unescape(found) for found in re.findall(r'data-tex="([^"]*)"', key))), folder

        attributes, errors, dom = open_page(f"{server}/{folder}numbers_ar.html#key")
        assert errors == [], (folder, errors)
        assert attributes.get("checked-with") == how and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", (folder, attributes)
        assert dom.split('id="kit-checks"')[1].split("</ul>")[0].count('<li class="ok">') == 5, folder
        key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
        # The sheet runs from right to left, and its numbers, the numbers of its problems included, are in its digits.
        assert re.search(r'<article class="kit-sheet[^"]*" data-kind="key" dir="rtl"', key), folder
        assert '<span class="num">١</span>' in key and '<span class="num">٤</span>' in key and '<span class="num">1</span>' not in key, folder
        text = printed(key)
        for answer in ("١٢ مقعدًا", "١٠ دنانير", "٧٫٥", "١٬٥٠٠"):
            assert answer in text, (folder, answer)
        assert "@counter-style kit-digits-ar" in key, folder


def test_a_pack_with_no_lesson_opens_on_its_worksheet_with_every_answer_confirmed(server):
    attributes, errors, dom = open_page(f"{server}/guide-plain.html")
    assert attributes.get("tab") == "worksheet", attributes
    assert attributes.get("checks") == "ok" and attributes.get("typeset") == "done", attributes
    assert not errors, errors
    assert 'data-tab="lesson"' not in re.search(r'<div class="kit-seg" role="tablist" id="kit-tabs">(.*?)</div>', dom, re.S).group(1)


@pytest.mark.sweep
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


@pytest.mark.sweep
def test_the_key_says_what_answer_the_gap_gives_and_the_checks_name_each_form(server):
    # The guide's example has traps on p1 and p2.
    attributes, errors, dom = open_page(f"{server}/guide-plain.html")
    assert attributes.get("checks") == "ok" and attributes.get("checked-with") == "build", attributes
    assert not errors, errors
    key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
    assert re.findall(r"The gap gives: (\d+)", key) == ["8", "9"]
    checks = dom.split('id="kit-checks"')[1]
    assert "<b>p1</b> · direct confirmed; the gap gives 8" in checks
    assert "<b>p3</b> · compare confirmed<" in checks


@pytest.mark.sweep
def test_the_key_prints_the_values_a_check_kept_in_the_steps_of_its_solution(server):
    # The trigonometry sample's last problem works out the adjacent side on the way, and its solution prints it.
    attributes, errors, dom = open_page(f"{server}/trig-tree-shadow.html#key")
    assert errors == [] and attributes.get("checks") == "ok" and attributes.get("checked-with") == "build", (attributes, errors)
    key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
    assert 'data-tex="17^2 - 8^2 = 289 - 64 = 225"' in key and 'data-tex="\\sqrt{225} = 15"' in key
    assert "so the adjacent side is 15." in printed(key)
    assert "{kept." not in key and "{given." not in key
    assert "{kept." not in dom.split('id="kit-worksheet"')[1].split('id="kit-panel-key"')[0]
    checks = dom.split('id="kit-checks"')[1].split("</ul>")[0]      # the list alone, not the page's script after it
    assert "<b>p6</b> · backwards confirmed<" in checks and "Look again" not in checks


def test_answers_with_a_letter_or_a_root_are_checked_and_typeset_and_no_solution_is_dropped(server):
    attributes, errors, dom = open_page(f"{server}/algebra.html#key")
    assert errors == [], errors
    assert attributes.get("checks") == "ok" and attributes.get("checked-with") == "build" and attributes.get("typeset") == "done", attributes
    key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
    # The numbers each problem gives are written into its text, in words and in math.
    assert 'data-tex="x^2 = 3x"' in key and "an area of 12 square centimeters" in printed(key) and 'data-tex="2x^2 - 8"' in key
    for answer in ('data-tex="2\\sqrt{3}"', 'data-tex="2(x + 2)(x - 2)"'):
        assert answer in key, answer
    assert "Answer: 0, 3" in printed(key) and "Answer: 2, 3" in printed(dom.split('id="kit-worksheet"')[1].split('id="kit-panel-key"')[0])
    assert "{given." not in key and "{kept." not in key
    checks = dom.split('id="kit-checks"')[1].split("</ul>")[0]
    assert "<b>p1</b> · direct confirmed; the gap gives 3<" in checks
    assert "<b>p3</b> · missing confirmed; the gap gives 2x^2 - 8<" in checks
    assert "Look again" not in checks


@pytest.mark.sweep
def test_logarithms_and_a_rounded_decimal_are_checked(server):
    attributes, errors, dom = open_page(f"{server}/logs.html#key")
    assert errors == [], errors
    assert attributes.get("checks") == "ok" and attributes.get("checked-with") == "build" and attributes.get("typeset") == "done", attributes
    key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
    assert "Answer: 25.4 decibels" in printed(key) and "Answer: 5" in printed(key), printed(key)[:1500]
    for answer in ('data-tex="\\frac{4}{3}"', 'data-tex="-\\frac{5}{2}"', 'data-tex="\\log_{3} 243"'):
        assert answer in key, answer
    checks = dom.split('id="kit-checks"')[1].split("</ul>")[0]
    assert "<b>p2</b> · backwards confirmed; the gap gives 3/4<" in checks
    assert "<b>p4</b> · missing confirmed; the gap gives 5/2<" in checks
    assert "Look again" not in checks


@pytest.mark.sweep
def test_a_check_that_uses_a_number_its_problem_does_not_state_is_listed_to_look_at_and_the_sheets_still_show(server):
    attributes, errors, dom = open_page(f"{server}/doubted.html#checks")
    assert errors == [], errors
    # The answer itself checked, so the sheets show. But the page does not say "ok": a person has something to look at.
    assert attributes.get("checks") == "look", attributes
    checks = dom.split('id="kit-checks"')[1].split("</ul>")[0]
    assert re.search(r"<b>p2</b> · backwards confirmed<br><span class=\"kit-doubt\">Look again: check uses 4, 3, which the problem does not state", checks), checks[:1500]
    assert '<p class="kit-look">Every answer matched its check, but something in this pack was checked by nothing. Look again at: problem 2.</p>' in checks
    assert "Every answer was worked out by code and matched." not in checks
    key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
    assert 'data-tex="2\\sqrt{3}"' in key
    # The key says so too, where the teacher reads the answers, in place of saying every answer was confirmed.
    assert '<p class="kit-sheet-note kit-look">Look again before you use this key.' in key and "Look again at: problem 2.</p>" in key
    assert "Every answer here was worked out by code and matched" not in key
    # A pack with no doubt in it still says every answer was confirmed.
    attributes, errors, dom = open_page(f"{server}/algebra.html#key")
    key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
    assert attributes.get("checks") == "ok" and "Every answer here was worked out by code and matched" in key and "kit-look" not in key


@pytest.mark.sweep
def test_a_pictures_labels_print_the_given_numbers_and_the_keys_print_what_the_check_kept(server):
    attributes, errors, dom = open_page(f"{server}/labels.html#key")
    assert errors == [], errors
    assert attributes.get("checks") == "ok" and attributes.get("checked-with") == "build" and attributes.get("typeset") == "done", attributes
    sheet = dom.split('id="kit-worksheet"')[1].split('id="kit-panel-key"')[0]
    key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
    labels = lambda part: re.findall(r"<text[^>]*>([^<]*)</text>|<t[dh][^>]*>([^<]*)</t[dh]>", part)
    words = lambda part: [a or b for a, b in labels(part)]
    # Nothing prints as it was typed, braces and all.
    assert "{given." not in sheet + key and "{kept." not in sheet + key
    assert words(sheet) == ["3 cm", "2 cm", "8 cm", "7 cm", "?", "6 m", "side", "9", "around", "?", "area", "?"], words(sheet)
    # The key's pictures carry the checked answer and what each check kept on the way.
    assert words(key) == ["8 cm", "7 cm", "30 around", "9 m", "6 m", "side", "9", "around", "36", "area", "81"], words(key)
    assert "The distance around, 30 cm, is another thing." in printed(key)


@pytest.mark.sweep
def test_one_polynomial_over_another_is_confirmed_in_lowest_terms(server):
    # The engine takes out what a top and a bottom share, in one letter or two, and the same answers come out when the page is built.
    for path, how in (("rational.html", "build"),):
        attributes, errors, dom = open_page(f"{server}/{path}#key")
        assert errors == [], (path, errors)
        assert attributes.get("checked-with") == how and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", (path, attributes)
        key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
        typeset = [html.unescape(source) for source in re.findall(r'data-tex="([^"]*)"', key)]
        # Each answer is typeset as the pack states it, and what a gap gives as the engine writes it.
        for answer in (r"\frac{x - 3}{x + 2}", r"\frac{7x - 7}{(x + 2)(x - 5)}", "2x^2 - 4x", r"\frac{x(x - 1)}{2}", r"\frac{x}{x - 2}",
                       r"\frac{3ab}{2a + 3b}", r"f^{-1}(x) = \frac{4x + 2}{3 - x}", r"q = \frac{fp}{p - f}", r"\frac{-2x^2 - 2x + 6}{(x^2 + 3)^2}",
                       r"\frac{-9}{5x + 6}", r"\frac{7}{2x - 3}", r"\frac{3}{5}"):
            assert answer in typeset, (path, answer, typeset)
        assert "merror" not in key and "data-mjx-error" not in key, path
        checks = dom.split('id="kit-checks"')[1].split("</ul>")[0]
        assert checks.count('<li class="ok">') == 11 and "Look again" not in checks, (path, checks[:1500])
        assert re.search(r'<li class="ok"><b>example</b>[^<]*confirmed', checks), (path, checks[:300])      # the worked example at the top


@pytest.mark.sweep
def test_exact_answers_with_roots_and_pi_are_confirmed(server):
    # Two different roots at once, a cube root, a root inside a root and π under a fraction: the engine holds each
    # exactly, and the same answers come out when the page is built.
    for path, how in (("roots.html", "build"),):
        attributes, errors, dom = open_page(f"{server}/{path}#key")
        assert errors == [], (path, errors)
        assert attributes.get("checked-with") == how and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", (path, attributes)
        key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
        typeset = [html.unescape(source) for source in re.findall(r'data-tex="([^"]*)"', key)]
        # Each answer is typeset as the pack states it, and what a gap gives as the engine writes it.
        for answer in (r"4 + 3\sqrt{2} + \sqrt{10}", r"2\sqrt{3} + 5\sqrt{2}", r"5\sqrt[3]{2}", r"\sqrt[4]{125}",
                       r"3.14, \pi, \frac{22}{7}, \sqrt{10}", r"3\pi\sqrt{34}", r"\frac{5}{\pi}", r"5\sqrt{\frac{2}{\pi}}", r"\frac{\pi + 2}{\pi}",
                       r"\frac{8\pi}{3} - 4\sqrt{3}", r"1 + \sqrt{2}", r"\frac{3\sqrt{2} + 2\sqrt{3} - \sqrt{30}}{2}", r"2\sqrt{2 - \sqrt{2}}",
                       r"4 + 2\sqrt{7}", r"\sqrt[3]{70}", r"5\sqrt[3]{5}", r"\frac{10}{\pi}"):
            assert answer in typeset, (path, answer, typeset)
        assert "merror" not in key and "data-mjx-error" not in key, path
        checks = dom.split('id="kit-checks"')[1].split("</ul>")[0]
        assert checks.count('<li class="ok">') == 15 and "Look again" not in checks, (path, checks[:1500])
        assert re.search(r'<li class="ok"><b>example</b>[^<]*confirmed', checks), (path, checks[:300])      # the worked example at the top


@pytest.mark.sweep
def test_complex_numbers_and_exact_trigonometry_are_confirmed(server):
    # A complex quotient, complex roots stated with ±, exact sines and cosines, solutions in a stretch and every
    # solution with a whole number k: the same answers come out when the page is built.
    for path, how in (("complex.html", "build"),):
        attributes, errors, dom = open_page(f"{server}/{path}#key")
        assert errors == [], (path, errors)
        assert attributes.get("checked-with") == how and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", (path, attributes)
        key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
        typeset = [" ".join(html.unescape(source).split()) for source in re.findall(r'data-tex="([^"]*)"', key)]
        # Each answer is typeset as the pack states it, a degree sign typed plainly among them, and what a gap
        # gives as the engine writes it.
        for answer in (r"23 + 2i", r"\frac{7}{25} + \frac{26}{25}i", r"4i\sqrt{3}", r"2 \pm 3i", r"-\frac{\sqrt{3}}{2}", r"\frac{\sqrt{6} + \sqrt{2}}{4}",
                       r"\langle -6\sqrt{3}, 6 \rangle", r"\frac{2\pi}{3}, \frac{4\pi}{3}", r"\frac{\pi}{6}, \frac{\pi}{3}, \frac{7\pi}{6}, \frac{4\pi}{3}",
                       r"-3\sqrt{2} + 3i\sqrt{2}", r"135^\circ + 180^\circ k", r"\frac{\pi}{6}, \frac{\pi}{2}, \frac{5\pi}{6}",
                       r"x = \frac{\pi}{3} + 2\pi k, x = \frac{2\pi}{3} + 2\pi k", r"2, -1 \pm i\sqrt{3}",
                       r"-7 + 2i", r"4\sqrt{3}", r"-1, 5", r"\frac{\sqrt{3}}{2}", r"\frac{1}{2} + \frac{\sqrt{2}}{2}", r"\frac{2\pi}{3}"):
            assert answer in typeset, (path, answer, typeset)
        assert "merror" not in key and "data-mjx-error" not in key, path
        checks = dom.split('id="kit-checks"')[1].split("</ul>")[0]
        assert checks.count('<li class="ok">') == 18 and "Look again" not in checks, (path, checks[:1500])
        assert re.search(r'<li class="ok"><b>example</b>[^<]*confirmed', checks), (path, checks[:300])      # the worked example at the top


@pytest.mark.sweep
def test_polynomials_divided_turned_and_taken_to_a_limit_are_confirmed(server):
    # A division written out, a factor that repeats, every antiderivative, limits, vertex form, the rule of a sequence,
    # turning points, asymptotes and a hole: the same answers come out when the page is built.
    for path, how in (("polynomial.html", "build"),):
        attributes, errors, dom = open_page(f"{server}/{path}#key")
        assert errors == [], (path, errors)
        assert attributes.get("checked-with") == how and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", (path, attributes)
        key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
        typeset = [" ".join(html.unescape(source).split()) for source in re.findall(r'data-tex="([^"]*)"', key)]
        # Each answer is typeset as the pack states it, and what a gap gives as the engine writes it.
        for answer in (r"2x^2 + 6x + 11 + \frac{40}{x - 3}", r"(x^2 + 3)^2", r"2x^3 - 2x^2 + 3x + C", r"\frac{4}{3}", r"3(x + 2)^2 - 5", r"2n^2 + n + 1",
                       r"(1, 5), (3, 1)", r"-\infty", r"x = 1, y = x + 4", r"(3, 6)", r"2x + h - 4", r"n^2 + n", r"\frac{n^2 - 3n}{2}", r"\frac{32}{3}",
                       r"2x - 1 + \frac{4}{x - 3}", r"2x^{3} - 2x^{2} + 3x", r"3(x + 2)^{2} + 7", r"\infty", r"2x - 4"):
            assert answer in typeset, (path, answer, typeset)
        assert "merror" not in key and "data-mjx-error" not in key, path
        # What is stated in words or as a plain number is printed as it is written.
        words = printed(key)
        for answer in ("quartic trinomial", "-21", "-6, 6"):
            assert answer in words, (path, answer, words[:1500])
        checks = dom.split('id="kit-checks"')[1].split("</ul>")[0]
        assert checks.count('<li class="ok">') == 21 and "Look again" not in checks, (path, checks[:1500])
        assert re.search(r'<li class="ok"><b>example</b>[^<]*confirmed', checks), (path, checks[:300])      # the worked example at the top


@pytest.mark.sweep
def test_factoring_in_any_degree_and_in_several_letters_is_confirmed(server):
    # What the terms share, squares, cubes and grouping in several letters, a quartic and a sixth power factored all the
    # way, factoring over the reals and the complex numbers, and the roots it gives: the factoring modulo a prime and the
    # lifting behind it give the same answers when the page is built.
    for path, how in (("factoring.html", "build"),):
        attributes, errors, dom = open_page(f"{server}/{path}#key")
        assert errors == [], (path, errors)
        assert attributes.get("checked-with") == how and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", (path, attributes)
        key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
        typeset = [" ".join(html.unescape(source).split()) for source in re.findall(r'data-tex="([^"]*)"', key)]
        # Each answer is typeset as the pack states it, and what a gap gives as the engine writes it.
        for answer in ("5ab(3a - 2b + 1)", "(2x + 5y)(2x - 5y)", "(x + 3y)(x - 5y)", "(3a - 2b)(x + 2y)", "(2x + 3y)(4x^2 - 6xy + 9y^2)",
                       "(a + b + c)^2", "(xy + 4ab)(xy - 4ab)", "(x + 3)(x + 2)(x - 2)(x - 3)", "(x + 1)(x - 1)(x^2 + 4)", "(x + 2)(x - 2)(x^2 + 2x + 4)(x^2 - 2x + 4)",
                       "(x^2 + 2x + 2)(x^2 - 2x + 2)", "6x(x^2 - 4)", r"(x + 2\sqrt{3})(x - 2\sqrt{3})", "(x + 3 + 2i)(x + 3 - 2i)",
                       r"-\sqrt{5}, -\sqrt{2}, \sqrt{2}, \sqrt{5}", r"3\sqrt[3]{2}", r"2, -1 + i\sqrt{3}, -1 - i\sqrt{3}",
                       r"\sqrt{3} + \sqrt{2}, \sqrt{3} - \sqrt{2}, \sqrt{2} - \sqrt{3}, -\sqrt{2} - \sqrt{3}", r"-\sqrt{3} < x < -\sqrt{2} \text{ or } \sqrt{2} < x < \sqrt{3}",
                       "5ab(3a - 2b)", "(2x - 5y)^{2}", "(x + 5y)(x - 3y)", "(2x + 3y)^{3}", "(x^{2} - 4)(x^{2} - 9)", r"\sqrt{2}, \sqrt{5}"):
            assert answer in typeset, (path, answer, typeset)
        assert "merror" not in key and "data-mjx-error" not in key, path
        # What is stated as a plain number is printed as it is written.
        assert "-2" in printed(key), path
        checks = dom.split('id="kit-checks"')[1].split("</ul>")[0]
        assert checks.count('<li class="ok">') == 21 and "Look again" not in checks, (path, checks[:1500])
        assert re.search(r'<li class="ok"><b>example</b>[^<]*confirmed', checks), (path, checks[:300])      # the worked example at the top


@pytest.mark.sweep
def test_formulas_with_pi_a_root_or_a_greek_letter_are_confirmed_and_printed(server):
    # π and a root as the number in front of a letter, a Greek letter, a letter with a number below it, and x^4 + 9
    # over the reals: the same answers when the page is built. And each
    # given is printed as the expression reads: a 1 in front of a letter left out, a number below zero in brackets.
    for path, how in (("letters.html", "build"),):
        attributes, errors, dom = open_page(f"{server}/{path}#key")
        assert errors == [], (path, errors)
        assert attributes.get("checked-with") == how and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", (path, attributes)
        key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
        typeset = [" ".join(html.unescape(source).split()) for source in re.findall(r'data-tex="([^"]*)"', key)]
        # Each answer is typeset as the pack states it, and what a gap gives as the engine writes it.
        for answer in (r"36\pi r^3", r"9\sqrt{3}s^2", r"x^2 + 4\sqrt{3}x + 12", r"\frac{C^2}{4\pi}", r"\frac{1}{2}rs", r"\frac{3r}{2}", "x_2 = 2M - x_1",
                       r"2\pi r(r + h)", r"\frac{5\sqrt{2}}{\sqrt{\pi}}", r"(x^2 + \sqrt{6}x + 3)(x^2 - \sqrt{6}x + 3)",
                       r"4\pi r^3", r"\frac{3\sqrt{3}}{2}s^2", "x^{2} + 12", r"\frac{C^2}{2\pi}", r"\frac{1}{2}r^2s", r"\frac{3\pi}{2}r", r"x_2 = \frac{1}{2}M - x_1"):
            assert answer in typeset, (path, answer, typeset)
        # The steps of a solution put a number below zero in brackets where the letter was, and after a sign.
        for step in (r"(-3)^2 + 4 \cdot (-3)", r"(-3)^2 = 9", r"4 \cdot (-3) = -12", r"9 + (-12) = {}"):
            assert step in typeset, (path, step, typeset)
        assert "merror" not in key and "data-mjx-error" not in key, path
        assert "Answer: -3" in printed(key), path
        checks = dom.split('id="kit-checks"')[1].split("</ul>")[0]
        assert checks.count('<li class="ok">') == 12 and "Look again" not in checks, (path, checks[:1500])
        # On the worksheet a given of 1 in front of a letter is left out, and one that stands alone is written as it is.
        attributes, errors, dom = open_page(f"{server}/{path}#worksheet")
        assert errors == [] and attributes.get("typeset") == "done", (path, errors, attributes)
        sheet = dom.split('id="kit-worksheet"')[1].split('id="kit-panel-key"')[0]
        asked = [html.unescape(source) for source in re.findall(r'data-tex="([^"]*)"', sheet)]
        for math in (r"\theta^2 + 4\theta", r"\theta = -3", r"(x + 2\sqrt{3})^2", r"\frac{4}{3}\pi R^3", "3r", r"\frac{\sqrt{3}}{4}a^2", r"C = 2\pi r", r"\pi r^{2}",
                     r"2\pi r^{2} + 2\pi rh", r"M = \frac{x_1 + x_2}{2}", "x^4 + 9", "6x^2", r"V = \frac{1}{3}\pi r^{2}h"):
            assert math in asked, (path, math, asked)
        assert not any("1x" in math or r"1\theta" in math for math in asked), (path, asked)
        assert "merror" not in sheet and "data-mjx-error" not in sheet, path


@pytest.mark.sweep
def test_answers_that_are_not_polynomials_are_confirmed_and_printed(server):
    # A trigonometric expression, a sine model, derivatives, a limit, an exact area, an antiderivative, a root of
    # letters, a formula solved for a squared letter, growth and the time to double, a geometric sequence and its sum,
    # |x|, an inverse, fraction powers, and an integral and a sum left as written: the same answers when the page is built.
    for path, how in (("functions.html", "build"),):
        attributes, errors, dom = open_page(f"{server}/{path}#key")
        assert errors == [], (path, errors)
        assert attributes.get("checked-with") == how and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", (path, attributes)
        key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
        typeset = [" ".join(html.unescape(source).split()) for source in re.findall(r'data-tex="([^"]*)"', key)]
        # Each answer is typeset as the pack states it, and what a gap gives as the engine writes it.
        for answer in (r"\cot x", r"d = 2\sin\left(\frac{\pi t}{6}\right) + 7", r"r = 8\sin\theta", r"3x^2\ln x + x^2", r"20\cos 4x", r"\frac{\sqrt{7}}{14}", r"3\ln 3",
                       r"x\sin x + \cos x + C", r"5x^2\sqrt{2x}", r"r = \sqrt{\frac{V}{\pi h}}", "N = 800(1.05)^t", r"t = \frac{\ln 2}{\ln 1.05}", r"a_n = 4 \cdot 5^{n-1}", r"3 \cdot 2^n - 3",
                       "y = -2|x + 3| + 5", r"f^{-1}(x) = \sqrt{x - 6} + 2", "x^2", r"\frac{4}{\sqrt{x}}", r"\int_2^5 x^3\,dx", r"\sum_{i=1}^{n} (3i + 1)",
                       r"\tan x", r"d = 2\sin(\frac{\pi}{12}t) + 7", r"r = 8\cos(\theta)", r"5\cos(4x)", r"\frac{\sqrt{7}}{7}", r"\frac{1}{2}x^{2}\sin x", r"25x^{2}\sqrt{2x}", r"r = \frac{V}{\pi h}",
                       r"N = 800(\frac{1}{20})^{t}", r"a_n = 4\cdot 5^{n}", r"3\cdot 2^{n - 1}", "y = 5 - 2|x - 3|", r"f^{-1}(x) = \sqrt{x} - 4", r"\sqrt[9]{x^5}", r"4\sqrt{x}", r"\int_{0}^{3} x^{3}\,dx",
                       r"\sum_{i=1}^{n} (3i + 4)"):
            assert answer in typeset, (path, answer, typeset)
        assert "merror" not in key and "data-mjx-error" not in key, path
        checks = dom.split('id="kit-checks"')[1].split("</ul>")[0]
        assert checks.count('<li class="ok">') == 21 and "Look again" not in checks, (path, checks[:1500])
        assert re.search(r'<li class="ok"><b>double</b>[^<]*two ways', checks) or re.search(r'<li class="ok"><b>double</b>', checks), (path, checks[:1500])
        # The worksheet typesets what each problem asks with its givens in place.
        attributes, errors, dom = open_page(f"{server}/{path}#worksheet")
        assert errors == [] and attributes.get("typeset") == "done", (path, errors, attributes)
        sheet = dom.split('id="kit-worksheet"')[1].split('id="kit-panel-key"')[0]
        asked = [html.unescape(source) for source in re.findall(r'data-tex="([^"]*)"', sheet)]
        for math in (r"2^x = 11", r"x\ln 2 = \ln 11", r"\csc x \cos x", "x^2 + y^2 = 8y", r"f(x) = x^{3}\ln x", r"y = 5\sin {4}x", r"\lim_{x \to 0} \frac{\sqrt{x + 7} - \sqrt{7}}{x}", r"y = \frac{3}{x}", r"\int x\cos x\,dx",
                     r"\sqrt{50x^{5}}", r"V = \pi r^{2}h", r"f(x) = (x - 2)^2 + 6", r"x^{\frac{1}{3}} \cdot x^{\frac{5}{3}}", r"y = 8\sqrt{x}",
                     r"\lim_{n \to \infty} \sum_{i=1}^{n} \left(2 + \frac{3i}{n}\right)^{3} \cdot \frac{3}{n}"):
            assert math in asked, (path, math, "\n".join(asked))
        assert "merror" not in sheet and "data-mjx-error" not in sheet, path


@pytest.mark.sweep
def test_checks_written_the_plain_way_are_confirmed_with_nothing_to_look_at(server):
    for path, how in (("stated.html", "build"),):
        attributes, errors, dom = open_page(f"{server}/{path}#key")
        assert errors == [], (path, errors)
        assert attributes.get("checked-with") == how and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", (path, attributes)
        checks = dom.split('id="kit-checks"')[1].split("</ul>")[0]
        assert checks.count('<li class="ok">') == 21 and "Look again" not in checks, (path, checks[:1500])
        key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
        assert "Every answer here was worked out by code and matched" in key and "kit-look" not in key, path
        text = printed(key)
        # The key prints each answer in the form its pack states, and what the gaps give.
        said = re.findall(r"Answer: (.*?)(?=The gap gives|Hint 1)", text)
        for answer in ("$60.00", "232", "108", "30", "13,000", "12 square cm", "300+20+5", "0.625", "0.405, 0.45, 0.5", "6", "41", "96", "0.0000000715", "21"):
            assert answer in said, path + ": " + answer + " is not among " + " | ".join(said)
        typeset = [" ".join(html.unescape(source).split()) for source in re.findall(r'data-tex="([^"]*)"', key)]
        for answer in (r"\frac{7}{12}", r"7\frac{1}{2}", r"\frac{3}{4}", r"\frac{1}{2}", "x^3 + 3x^2 + 3x + 1", "a^2 + 5a + 4", "a^{2} + 3a + 1"):
            assert answer in typeset, (path, answer, typeset)
        assert "The gap gives: $55.00" in text and "merror" not in key and "data-mjx-error" not in key, path
    # Number words a pack gives for its own language are read when the page is built.
    for folder, how in (("", "build"),):
        attributes, errors, dom = open_page(f"{server}/{folder}mangoes.html#checks")
        assert errors == [] and attributes.get("checked-with") == how and attributes.get("checks") == "ok", (folder, errors, attributes)
        attributes, errors, dom = open_page(f"{server}/{folder}unsaid.html#checks")
        assert errors == [] and attributes.get("checked-with") == how and attributes.get("checks") == "look", (folder, errors, attributes)
        assert "check uses 3, 5, which the problem does not state" in dom.split('id="kit-checks"')[1].split("</ul>")[0], folder


@pytest.mark.sweep
def test_problems_tied_to_their_picture_and_their_givens_are_confirmed(server):
    for path, how in (("ties.html", "build"),):
        attributes, errors, dom = open_page(f"{server}/{path}#key")
        assert errors == [], (path, errors)
        assert attributes.get("checked-with") == how and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", (path, attributes)
        checks = dom.split('id="kit-checks"')[1].split("</ul>")[0]
        assert checks.count('<li class="ok">') == 9 and "Look again" not in checks, (path, printed(checks)[:1500])
        key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
        assert "kit-look" not in key and "merror" not in key and "data-mjx-error" not in key, path
        typeset = [html.unescape(source) for source in re.findall(r'data-tex="([^"]*)"', key)]
        # An expression and a statement of logic given once print as math, and the answers worked from them.
        for math in ("3(2x - 4) + 5x", "11x - 12", r"(p \land q) \to p", "x > 3", "(1, 3)", "y = 2x + 1"):
            assert math in typeset, (path, math, typeset)
        text = re.sub(r"\s+", " ", printed(key))
        # The number given to be left out is printed in the words, and what using it gives is named.
        assert "3 of the shirts in the shop are blue." in text and "The gap gives: $43.00" in text and "Answer: 28 cm²" in text, (path, text[:2500])
        assert "Respuesta: sí" in text and "Answer: 70, 84" in text, (path, text[:2500])
        # The key draws the ray, the two lines through the point and the box plot.
        assert key.count("<svg") >= 5, (path, key.count("<svg"))


def test_graphs_drawn_from_the_math_are_read_and_drawn(server):
    for path, how in (("graphs.html", "build"),):
        attributes, errors, dom = open_page(f"{server}/{path}#key")
        assert errors == [], (path, errors)
        assert attributes.get("checked-with") == how and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", (path, attributes)
        checks = dom.split('id="kit-checks"')[1].split("</ul>")[0]
        assert checks.count('<li class="ok">') == 16 and "Look again" not in checks and "open: no answer to check" in checks, (path, printed(checks)[:1500])
        key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
        assert "kit-look" not in key and "merror" not in key and "data-mjx-error" not in key, path
        # Every kind of graph is drawn on the key, each as its own picture.
        for kind in ("plane", "unit_circle", "normal_curve", "sign_chart", "line_graph", "bar_graph", "pick", "space"):
            assert f'class="figure figure-{kind}"' in key, (path, kind)
        # The key draws the line and the circle from the checked answers, and the curves are there to see.
        assert key.count('<path class="graph"') >= 8, (path, key.count('<path class="graph"'))
        text = re.sub(r"\s+", " ", printed(key))
        # A rule in pieces and two inequalities are typeset as stated, and the key shades where the inequality holds.
        typeset = [html.unescape(source) for source in re.findall(r'data-tex="([^"]*)"', key)]
        for math in (r"\begin{cases} 2 - x & x \le 0 \\ x^2 - 1 & x > 0 \end{cases}", r"y \le 2x + 1", r"5x + 3y \le 60"):
            assert math in typeset, (path, math, typeset)
        assert key.count('<path class="region"') >= 3, (path, key.count('<path class="region"'))
        # The point of the unit circle with its exact numbers, the share under the curve, and the signs the kit worked out.
        assert "P (-√3/2, 1/2)" in text and "0.136" in text, (path, text[:3000])
        assert key.count('<text class="sign"') == 3 and key.count('class="slab"') == 4 and 'class="slope"' in key, path
        # The graph that is the answer is circled among the four to pick from.
        assert 'class="ring"' in key, path
    # The worksheet leaves the signs of the chart for the student, and shows the hollow dot where a piece ends.
    attributes, errors, dom = open_page(f"{server}/graphs.html#worksheet")
    sheet = dom.split('id="kit-worksheet"')[1].split('id="kit-key"')[0]
    assert errors == [] and 'class="figure figure-sign_chart"' in sheet and '<text class="sign"' not in sheet, errors
    assert 'class="point open"' in sheet and "P (-√3/2, 1/2)" not in re.sub(r"\s+", " ", printed(sheet))


def test_diagrams_and_solids_are_built_from_their_measures(server):
    for path, how in (("shapes.html", "build"),):
        attributes, errors, dom = open_page(f"{server}/{path}#key")
        assert errors == [], (path, errors)
        assert attributes.get("checked-with") == how and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", (path, attributes)
        checks = dom.split('id="kit-checks"')[1].split("</ul>")[0]
        assert checks.count('<li class="ok">') == 19 and "Look again" not in checks and "open: no answer to check" in checks, (path, printed(checks)[:1500])
        key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
        assert "kit-look" not in key and "merror" not in key and "data-mjx-error" not in key, path
        # Every kind of picture is drawn on the key, each as its own.
        for kind in ("geometry", "box", "solid", "cubes", "net", "tiles", "plane"):
            assert f'class="figure figure-{kind}"' in key, (path, kind)
        # The diagrams carry their marks: the right angle where the tangent meets the radius, the one inside the box,
        # and the arcs of a triangle's three angles.
        assert key.count('<path class="corner"') == 2 and key.count('<path class="arc"') == 3, (path, key.count('<path class="corner"'), key.count('<path class="arc"'))
        # Water in the tank and in the cone, the cubes the box is packed with, the cut through the pyramid and the eight slices.
        assert key.count('class="water') == 4 and key.count('<line class="unit"') == 18, (path, key.count('class="water'), key.count('<line class="unit"'))
        assert key.count('<polygon class="cut"') == 9 and key.count('<polygon class="plane"') == 2, (path, key.count('<polygon class="cut"'))
        # The solid of five cubes shows four tops, and its view from above three squares. The two nets have six faces each.
        assert key.count('<polygon class="iso-top"') == 4 and key.count('<rect class="iso-front"') == 3 and key.count('<rect class="net-face"') == 12, path
        # The key sets the three tiles in their colours where the worksheet shows only the outline they make.
        assert key.count('<polygon class="tile c-') == 3 and '<polygon class="tile bare"' not in key, path
        # The cells about the three wells, and the region turned about the axis with its slice.
        assert key.count('<polygon class="cell"') == 3 and key.count('<path class="region turned"') == 1 and key.count('<ellipse class="rim"') == 2 and key.count('<rect class="slab"') == 2, path
        text = re.sub(r"\s+", " ", printed(key))
        typeset = [html.unescape(source) for source in re.findall(r'data-tex="([^"]*)"', key)]
        for math in (r"16 - \pi", r"84\pi", r"8\pi"):
            assert math in typeset, (path, math, typeset)
        for words in ("Answer: 65", "Answer: 3600", "Answer: hexagon", "Answer: no", "Answer: B", "The cut leaves a hexagon.", "4 layers hold 60 cubes."):
            assert words in text, (path, words, text[:3000])
    # The worksheet shows the outline of the tiles and not the tiles, and the edge the problem asks for as "?".
    attributes, errors, dom = open_page(f"{server}/shapes.html#worksheet")
    sheet = dom.split('id="kit-worksheet"')[1].split('id="kit-key"')[0]
    assert errors == [] and sheet.count('<polygon class="tile bare"') == 1 and '<polygon class="tile c-' not in sheet, errors
    assert 'class="figure figure-geometry"' in sheet and "Answer: 65" not in re.sub(r"\s+", " ", printed(sheet))


def test_data_displays_are_drawn_from_their_data(server):
    def drawn(page, kind):
        # A picture can carry a class besides its kind: textured, where its colours carry textures too.
        return re.findall(r'<svg class="figure figure-' + kind + r'[ "].*?</svg>', page, re.S)

    for path, how in (("data.html", "build"),):
        attributes, errors, dom = open_page(f"{server}/{path}#key")
        assert errors == [], (path, errors)
        assert attributes.get("checked-with") == how and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", (path, attributes)
        checks = dom.split('id="kit-checks"')[1].split("</ul>")[0]
        assert checks.count('<li class="ok">') == 20 and "Look again" not in checks, (path, printed(checks)[:1500])
        key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
        assert "kit-look" not in key and "merror" not in key and "data-mjx-error" not in key, path
        # Every kind of display is drawn on the key, each as its own.
        counts = {kind: len(drawn(key, kind)) for kind in ("bar_graph", "histogram", "box_plot", "line_plot", "stem_leaf", "gantt", "pictograph", "spinner", "circle_graph")}
        assert counts == {"bar_graph": 3, "histogram": 3, "box_plot": 2, "line_plot": 2, "stem_leaf": 1, "gantt": 2, "pictograph": 1, "spinner": 2, "circle_graph": 1}, (path, counts)
        assert key.count('<table class="figure figure-table">') == 2 and "figure-table dense" not in key, path
        # The segmented bars stand one part on another, and a bar below 0 hangs from the line at 0.
        stacked, below, chance = drawn(key, "bar_graph")
        assert stacked.count('<rect class="column"') == 3 and stacked.count('<rect class="column second"') == 3, path
        assert ">-5°C<" in below and ">4°C<" in below and ">3/8<" in chance, path
        # The key draws the bar the worksheet leaves out, as tall as the answer.
        assert [one.count('<rect class="column"') for one in drawn(key, "histogram")] == [5, 5, 3], path
        # Two outliers beyond the whiskers, two box plots on one scale, a hundred dots, and two plots one over the other.
        marked, beside = drawn(key, "box_plot")
        assert marked.count('<circle class="outlier"') == 2 and beside.count('<rect class="column"') == 2 and beside.count('<line class="median"') == 2, path
        two, runs = drawn(key, "line_plot")
        assert two.count('<g transform="translate(0 ') == 2 and two.count('<path class="ex"') == 14 and runs.count('<circle class="dot"') == 100, path
        # The key marks the jobs with no time to spare. Parts of a picture, and parts of a spinner of unequal sizes.
        planned, given = drawn(key, "gantt")
        assert planned.count('<rect class="column second"') == 4 and planned.count('<rect class="column"') == 1 and given.count('<rect class="column"') == 4, path
        assert key.count('<svg class="portion"') == 3 and key.count('<svg class="portion" ') == len(re.findall(r'<svg class="portion"[^>]* overflow="hidden">', key)), path
        unequal, ten = drawn(key, "spinner")
        assert unequal.count('<path class="sector') == 3 and "A80 80 0 0 1 0 80 Z" in unequal and ten.count('<path class="sector') == 10, path
        text = re.sub(r"\s+", " ", printed(key))
        typeset = [html.unescape(source) for source in re.findall(r'data-tex="([^"]*)"', key)]
        for math in (r"\frac{3}{5}", r"\frac{9}{50}", r"\frac{5}{36}"):
            assert math in typeset, (path, math, typeset)
        for words in ("Answer: 45", "Answer: 9", "Answer: 25", "Answer: 12", "Answer: 40", "Answer: 60", "Answer: 6", "Answer: 2", "Answer: 900", "3 | 8 = 38", "Rent 62.5%"):
            assert words in text, (path, words, text[:3000])
    # The worksheet leaves the bar for the student and does not mark the jobs, and it shows the worked example's plot.
    attributes, errors, dom = open_page(f"{server}/data.html#worksheet")
    sheet = dom.split('id="kit-worksheet"')[1].split('id="kit-key"')[0]
    assert errors == [] and [one.count('<rect class="column"') for one in drawn(sheet, "histogram")] == [5, 4, 3], errors
    assert all('<rect class="column second"' not in one for one in drawn(sheet, "gantt")) and len(drawn(sheet, "stem_leaf")) == 2
    assert "3 | 4 = 34" in re.sub(r"\s+", " ", printed(sheet)) and "Answer: 12" not in re.sub(r"\s+", " ", printed(sheet))


@pytest.mark.sweep
def test_diagrams_of_structure_are_set_out_from_what_a_check_reads(server):
    def drawn(page, kind):
        # A picture can carry a class besides its kind: textured, where its colours carry textures too.
        return re.findall(r'<svg class="figure figure-' + kind + r'[ "].*?</svg>', page, re.S)

    kinds = ("tree", "venn", "network", "chips", "algebra_tiles", "match", "factor_tree", "mapping", "machine", "circuit", "number_pyramid", "pascal")
    for path, how in (("structure.html", "build"),):
        attributes, errors, dom = open_page(f"{server}/{path}#key")
        assert errors == [], (path, errors)
        assert attributes.get("checked-with") == how and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", (path, attributes)
        checks = dom.split('id="kit-checks"')[1].split("</ul>")[0]
        assert checks.count('<li class="ok">') == 16 and "Look again" not in checks, (path, printed(checks)[:1500])
        key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
        assert "kit-look" not in key and "merror" not in key and "data-mjx-error" not in key, path
        # Every kind of diagram is drawn on the key, each as its own.
        counts = {kind: len(drawn(key, kind)) for kind in kinds}
        assert counts == {"tree": 1, "venn": 2, "network": 3, "chips": 1, "algebra_tiles": 1, "match": 1, "factor_tree": 1, "mapping": 1, "machine": 1, "circuit": 1,
                          "number_pyramid": 1, "pascal": 1}, (path, counts)
        # The chance of each whole way through the tree stands at its end, multiplied out by the page.
        tree = drawn(key, "tree")[0]
        assert tree.count('<line class="road"') == 6 and tree.count('<line class="dashed"') == 0 and tree.count('<line class="bar"') == 10, path
        assert ">R:<" in tree and ">B:<" in tree, path     # each way's last name leads to its chance, with no line between
        # The answer stands outside the two sets, and the parts a statement names are shaded in the three.
        two, three = drawn(key, "venn")
        assert two.count('<circle class="ring-set"') == 2 and re.search(r'<text class="checked"[^>]*>7</text>', two) and 'class="venn-on"' not in two, path
        assert three.count('<circle class="ring-set"') == 3 and three.count('<path class="venn-on"') == 3, path
        # The page finds the shortest tree, the shortest way and the jobs with no time to spare, and draws them heavy.
        tree_of, way, jobs = drawn(key, "network")
        assert [tree_of.count('<line class="heavy"'), tree_of.count('<line class="road"')] == [5, 4] and tree_of.count('<circle class="bond"') == 6, path
        assert [way.count('<line class="heavy"'), way.count('<line class="road"')] == [3, 6], path
        assert jobs.count('<rect class="bond critical"') == 4 and jobs.count('<rect class="bond"') == 3 and jobs.count('<polygon class="heavy-head"') == 3, path
        # Zero pairs ringed, the tiles of the product inside its rectangle, and a line from each thing to its match.
        assert drawn(key, "chips")[0].count('<rect class="ring"') == 4 and drawn(key, "chips")[0].count('<circle class="chip minus"') == 6, path
        tiles = drawn(key, "algebra_tiles")[0]
        assert [tiles.count('<rect class="atile t-square"'), tiles.count('<rect class="atile t-strip"'), tiles.count('<rect class="atile t-one"')] == [1, 7, 11], path
        assert drawn(key, "match")[0].count('<line class="join"') == 3, path
        # The whole factor tree, the number that went into the machine, the output of the circuit, the bricks and
        # the number of Pascal's triangle.
        assert drawn(key, "factor_tree")[0].count('<circle class="bond"') == 4 and 'class="blank"' not in drawn(key, "factor_tree")[0], path
        assert drawn(key, "mapping")[0].count('<polygon class="arrow"') == 3, path
        assert re.search(r'<text class="checked"[^>]*>4</text>', drawn(key, "machine")[0]), path
        circuit = drawn(key, "circuit")[0]
        assert circuit.count('<path class="gate"') == 2 and circuit.count('<text class="gate-name"') == 2 and re.search(r'<text class="checked"[^>]*>1</text>', circuit), path
        assert drawn(key, "number_pyramid")[0].count('<rect class="brick on"') == 3 and ">17<" in drawn(key, "number_pyramid")[0], path
        assert drawn(key, "pascal")[0].count('<rect class="brick on"') == 1 and 'class="blank"' not in drawn(key, "pascal")[0], path
        text = re.sub(r"\s+", " ", printed(key))
        typeset = [html.unescape(source) for source in re.findall(r'data-tex="([^"]*)"', key)]
        for math in (r"\frac{8}{15}", "x^2 + 5x + 6", r"2^2 \times  3 \times  7"):
            assert math in typeset, (path, math, typeset)
        for words in ("Answer: 7", "Answer: 25", "Answer: 33", "Answer: 20", "Answer: -2", "Answer: no", "Answer: 4", "Answer: 1", "Answer: 17", "Answer: 10", "Answer: 13"):
            assert words in text, (path, words, text[:3000])
    # The worksheet leaves for the student what the key fills in: no heavy roads, no ringed pairs, an empty
    # rectangle, no lines between the columns, an empty factor tree, boxes for the answers and empty bricks.
    attributes, errors, dom = open_page(f"{server}/structure.html#worksheet")
    sheet = dom.split('id="kit-worksheet"')[1].split('id="kit-key"')[0]
    assert errors == [] and {kind: len(drawn(sheet, kind)) for kind in kinds} == {"tree": 2, "venn": 2, "network": 3, "chips": 1, "algebra_tiles": 1, "match": 1,
                                                                                 "factor_tree": 1, "mapping": 1, "machine": 1, "circuit": 1, "number_pyramid": 1, "pascal": 1}, errors
    assert all('class="heavy"' not in one and "critical" not in one for one in drawn(sheet, "network")) and all('class="dashed"' not in one for one in drawn(sheet, "tree"))
    assert 'class="ring"' not in drawn(sheet, "chips")[0] and 'class="join"' not in drawn(sheet, "match")[0]
    tiles = drawn(sheet, "algebra_tiles")[0]
    assert 'class="atile t-square"' not in tiles and tiles.count('<rect class="atile t-strip"') == 2 and tiles.count('<rect class="blank"') == 1
    assert drawn(sheet, "factor_tree")[0].count('class="blank"') == 6 and drawn(sheet, "number_pyramid")[0].count('<rect class="brick on"') == 0
    assert all(one.count('<rect class="blank"') == 1 for one in (drawn(sheet, "machine")[0], drawn(sheet, "circuit")[0], drawn(sheet, "pascal")[0]))
    assert 'class="checked"' not in sheet and "Answer: 17" not in re.sub(r"\s+", " ", printed(sheet))


def test_a_page_runs_no_code_from_text_and_needs_no_worker_to_show_its_key(server):
    # A viewer that forbids a page to build code from text (the rules every page here is served under) and gives it
    # no worker: the page shows the key its build checked, and says nothing could not be checked.
    attributes, errors, dom = open_page(f"{server}/no-worker.html#key")
    assert errors == [], errors
    assert attributes.get("checks") == "ok" and attributes.get("checked-with") == "build", attributes
    key = printed(dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0])
    assert "The distance around, 30 cm, is another thing." in key and "could not be checked" not in printed(dom), key[:800]


def test_a_page_with_no_network_still_shows_its_checked_answers_and_says_its_math_could_not_be_drawn(server):
    # The answers were checked when the page was built: nothing is downloaded to show them.
    attributes, errors, dom = open_page(f"{server}/shut/labels.html#key")
    assert all("Refused to load" in e for e in errors), errors
    assert attributes.get("checked-with") == "build" and attributes.get("checks") == "ok", attributes
    assert "The distance around, 30 cm, is another thing." in printed(dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0])
    assert "could not be drawn" not in printed(dom), "a sheet with no math on it has nothing to say about math"
    # A sheet with math: the typesetter is not there, and the page says so in place of saying its math is done.
    attributes, errors, dom = open_page(f"{server}/shut/ties.html#key")
    assert all("Refused to load" in e for e in errors), errors
    assert attributes.get("checked-with") == "build" and attributes.get("checks") == "ok" and attributes.get("typeset") == "unavailable", attributes
    for box in ("kit-worksheet", "kit-key"):
        sheet = dom.split(f'id="{box}"')[1].split('id="kit-panel-')[0]
        assert sheet.count('class="kit-sheet-note kit-bad kit-no-math"') == 1, box
        # Its math is there as it was written, and none of it is marked as drawn.
        assert "The math on this page could not be drawn" in printed(sheet) and 'class="tex"' in sheet and not re.search(r'class="tex[^"]*\bdone\b', sheet), box
    attributes, errors, dom = open_page(f"{server}/shut/plan-guide.html")
    assert attributes.get("checks") == "ok" and attributes.get("typeset") == "unavailable", attributes
    assert len(re.findall(r'<p class="[^"]*kit-no-math">', re.sub(r"<script.*?</script>", "", dom, flags=re.S))) == 1 and "could not be drawn" in printed(dom)


@pytest.mark.sweep
def test_answers_with_a_structure_are_confirmed_and_printed(server):
    # A point, a set, an inequality, an equation, a time, a matrix and the rest: each check builds the answer as what
    # it is, and the same answers come out when the page is built.
    for path, how in (("answers.html", "build"),):
        attributes, errors, dom = open_page(f"{server}/{path}#key")
        assert errors == [], (path, errors)
        assert attributes.get("checked-with") == how and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", (path, attributes)
        key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
        typeset = [" ".join(html.unescape(source).split()) for source in re.findall(r'data-tex="([^"]*)"', key)]
        # What is stated as math is typeset as the pack states it, and so is what each gap gives.
        for answer in (r"\left(\frac{1}{2}, 4\right)", r"\{1, 2, 4, 5, 8\}", r"x \ge \frac{7}{2}", r"(-\infty, -3) \cup (3, \infty)", "y = 2x - 3",
                       r"2^3 \times 3 \times 7", r"8.4 \times 10^{7}", r"0.\overline{45}", r"\begin{bmatrix} 5 & 1 \\ 4 & 6 \end{bmatrix}",
                       r"\lnot q \to \lnot p", r"(5, 6)", r"\{2\}", r"x \le \frac{7}{2}", r"y = \frac{5}{4}x - \frac{9}{4}", r"4.21 \times 10^{4}", r"q \to p", r"7 \times n = 56", "7 + n = 56"):
            assert answer in typeset, (path, answer, typeset)
        assert "merror" not in key and "data-mjx-error" not in key, path
        # What is stated in words is printed as it is written.
        words = printed(key)
        for answer in ("Answer: {HH, HT, TH, TT}", "Answer: 5,000 + 60 + 2", "Answer: 2:05 p.m.",
                       "The gap gives: 9:15 a.m.", "Answer: 2 h 25 min", "Answer: 9 R 3", "Answer: 3:4", "The gap gives: 4:3",
                       "Answer: even: 4, 10; odd: 7, 9, 13", "Answer: four hundred seven", "Answer: XXIX", "Answer: 31 seconds", "Answer: 6",
                       "Answer: 126", "The gap gives: 3024", "Answer: 8", "Answer: 0.9332", "Answer: -2.11, 0.25, 1.86", "Answer: (2, -1, 3)",
                       # A set of data and a network are each given as one list, printed whole in the problem's words.
                       "Five runners took 12, 31, 105, 8, 64 seconds.", "lengths in meters: AB 30, AC 45, BC 10, BD 60, CD 40, DE 25, CE 70.",
                       "Answer: A, B, C, D", "The gap gives: A, B, C, D, E", "Answer: 15, 2, 2, 1", "The gap gives: 16, 2, 1, 1", "Answer: D",
                       "Answer: 10"):
            assert answer in words, (path, answer, words[:3000])
        checks = dom.split('id="kit-checks"')[1].split("</ul>")[0]
        assert checks.count('<li class="ok">') == 40 and "Look again" not in checks, (path, checks[:1500])
        # In the list of checks a gap's answer is read as plain words, not as LaTeX.
        for gap in ("the gap gives (5, 6)<", "the gap gives {2}<", "the gap gives x ≤ 7/2<", "the gap gives q → p<", "the gap gives 4.21 × 10^4<"):
            assert gap in checks, (path, gap, checks[:1500])


def test_every_picture_the_guide_shows_is_drawn_whole_with_no_word_cut_by_its_edge(server):
    # Measured in the browser, in the sheet's own font: the code that draws a picture can only estimate how wide words are.
    attributes, errors, dom = open_page(f"{server}/pictures.html#worksheet")
    assert errors == [], errors
    assert attributes.get("checks") == "ok" and attributes.get("typeset") == "done", attributes
    count, _, verdict = attributes.get("pictures", "0 not measured").partition(" ")
    assert verdict == "ok", verdict
    assert int(count) >= 80, count          # every line of the guide, the three of wide letters, and the one that is counted
    # A shape that takes its colour from its class is filled with it: counters, points, parts of a spinner, bars.
    kinds, _, hollow = attributes.get("filled", "0 not measured").partition(" ")
    assert hollow == "ok", f"printed hollow: {hollow}"
    assert int(kinds) >= 12, kinds


@pytest.mark.sweep
def test_an_open_problem_passes_the_checks_as_open_and_the_key_says_what_to_look_for(server):
    attributes, errors, dom = open_page(f"{server}/pictures.html#checks")
    assert errors == [], errors
    assert attributes.get("checks") == "ok", attributes
    assert re.search(r"<b>open</b> · always open: no answer to check, the teacher reads the response</li>", dom), re.findall(r"<b>open</b>[^<]*", dom)
    # A check can read its problem's picture, here under an artifact's rules, where the interpreter runs it.
    assert attributes.get("checked-with") == "build" and "<b>counted</b> · direct confirmed<" in dom, re.findall(r"<b>counted</b>[^<]*", dom)
    assert "What to look for / Qué buscar" in dom and "No program can check this one." in dom
    assert dom.count('<span class="fill"></span>.</li>') == 8   # two blanks, in two languages, on the worksheet and on the key


@pytest.mark.sweep
def test_the_key_draws_its_finished_pictures_whole_with_the_checked_answer_in_them(server):
    attributes, errors, dom = open_page(f"{server}/pictures.html#key")
    assert errors == [], errors
    assert attributes.get("checks") == "ok" and attributes.get("typeset") == "done", attributes
    count, _, verdict = attributes.get("pictures", "0 not measured").partition(" ")
    assert verdict == "ok", verdict
    assert int(count) >= 88, count          # every picture of the worksheet, and the ones only the key has
    assert attributes.get("filled", "not measured").endswith(" ok"), attributes.get("filled")
    sheet, key = dom.split('id="kit-panel-key"', 1)
    assert "{}" not in printed(key), "every {} was given its answer"
    assert 'class="checked"' in key
    # The pictures a child answers on are finished from the checked answer: things circled, rows joined, a box filled.
    assert key.count('class="ring"') >= 4 and key.count('class="join"') >= 6 and key.count('class="blank checked"') >= 4, (
        key.count('class="ring"'), key.count('class="join"'), key.count('class="blank checked"'))
    # A thing to color is plain on the worksheet and colored in on the key, and a thing to cross out is crossed there.
    assert 'class="thing plain' in sheet and key.count('class="thing plain') < sheet.count('class="thing plain')
    # The guide crosses out six things, each with two strokes: the one that does not belong in a row, and five stars to count.
    assert key.count('class="strike"') == 2 * 6 and 'class="strike"' not in sheet


@pytest.mark.sweep
def test_a_pack_that_draws_things_of_its_own_shows_them_and_the_key_colors_the_answer(server):
    # The guide's example: "Color the tallest candle", where the kit has no candle.
    attributes, errors, dom = open_page(f"{server}/guide-own.html#key")
    assert errors == [], errors
    assert attributes.get("checks") == "ok" and attributes.get("typeset") == "done", attributes
    sheet = dom.split('id="kit-worksheet"')[1].split('id="kit-panel-key"')[0]
    key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
    # Three candles with no colour for the child to color, and on the key the tallest is colored in.
    assert sheet.count('<g class="thing plain c-red">') == 3
    assert key.count('<g class="thing plain c-red">') == 2 and key.count('<g class="thing c-red">') == 1
    # The pencils and the cupcakes are drawn from the pack's own parts, and the longest pencil is circled.
    assert sheet.count('class="l c-brown"') == 3 and sheet.count('<g class="thing c-blue">') == 4
    assert key.count('class="ring"') == 2      # round the longest pencil, and round the number of cupcakes


def test_a_pack_with_no_worksheet_opens_on_its_activity_card_and_draws_its_pages_to_print(server):
    attributes, errors, dom = open_page(f"{server}/guide-hands.html")
    assert errors == [], errors
    assert attributes.get("tab") == "activity" and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", attributes
    tabs = re.search(r'<div class="kit-seg" role="tablist" id="kit-tabs">(.*?)</div>', dom, re.S).group(1)
    assert re.findall(r'data-tab="(\w+)"', tabs) == ["activity", "materials"], "no worksheet, key or checks to show"
    card = dom.split('id="kit-activity"')[1].split('id="kit-panel-materials"')[0]
    assert "Walk the path to 10" in card and "What to do" in card and "Watch and listen for" in card
    pages = dom.split('id="kit-materials"')[1].split('id="kit-panel-worksheet"')[0]
    assert pages.count('data-kind="materials"') == 2
    assert 'class="figure figure-path"' in pages and pages.count('<path class="sector"') == 4
    assert pages.count('<div class="piece">') == 12 and pages.count('class="figure figure-five_frame"') == 5
    # A standard for four-year-olds, from its own catalog, is named at the foot of each page with a link to its source.
    assert len(re.findall(r'<footer class="foot"><span><a class="cite-link" href="https://flbt5\.floridaearlylearning\.com/[^"]*" '
                          r'target="_blank" rel="noopener">V\.A\.3</a></span>', pages)) == 2
    assert re.search(r'<div id="kit-worksheet"[^>]*></div>', dom), "nothing is drawn where a worksheet would be"


def test_tools_money_time_and_parts_of_a_whole_are_set_out_from_what_a_check_reads(server):
    def drawn(page, kind):
        return re.findall(r'<svg class="figure figure-' + kind + r'[ "].*?</svg>', page, re.S)

    kinds = ("line", "clock", "money", "span", "shaded", "fraction_wall", "area_model", "thermometer", "beaker", "dial", "balance", "calendar", "growing", "dice", "path")
    every = {"line": 2, "clock": 1, "money": 2, "span": 1, "shaded": 1, "fraction_wall": 1, "area_model": 4, "thermometer": 1, "beaker": 1, "dial": 1, "balance": 1,
             "calendar": 1, "growing": 1, "dice": 1, "path": 1}
    for path, how in (("tools.html", "build"),):
        attributes, errors, dom = open_page(f"{server}/{path}#key")
        assert errors == [], (path, errors)
        assert attributes.get("checked-with") == how and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", (path, attributes)
        checks = dom.split('id="kit-checks"')[1].split("</ul>")[0]
        assert checks.count('<li class="ok">') == 21 and "Look again" not in checks, (path, printed(checks)[:1500])
        key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
        assert "kit-look" not in key and "merror" not in key, path
        assert {kind: len(drawn(key, kind)) for kind in kinds} == every, (path, {kind: len(drawn(key, kind)) for kind in kinds})
        # The key fills in what the worksheet leaves: the box of the double line, the cells of the area models, the
        # lattice's digits and the numbers left out of the path.
        double = drawn(key, "line")[1]
        assert re.search(r'<text class="checked"[^>]*>5</text>', double), path
        models = drawn(key, "area_model")
        assert all(re.search(r'<text class="checked"[^>]*>' + cell + "</text>", models[0]) for cell in ("200", "30", "80", "12")), path
        assert re.search(r'<text class="checked"[^>]*>x²</text>', models[1]) and models[2].count('<line class="hatch"') > 4 and '<rect class="am-ring"' in models[2], path
        assert len(re.findall(r'<text class="checked"', models[3])) == 6 * 2 + 5, path
        assert len(re.findall(r'<text class="checked"[^>]*>1[67]</text>', drawn(key, "path")[0])) == 2, path
        # Coins with no value on them, and the pound's coins with seven sides; 37 of 100 squares; the ringed day.
        bare, pounds = drawn(key, "money")
        assert "¢" not in bare and bare.count('<circle class="coin') == 4 and pounds.count('<polygon class="coin') == 3, path
        assert drawn(key, "shaded")[0].count('<rect class="part on"') == 37 and drawn(key, "calendar")[0].count('<circle class="day-ring"') == 1, path
        text = re.sub(r"\s+", " ", printed(key))
        for words in ("Answer: 95", "Answer: 19:15", "Answer: 41", "Answer: 176", "Answer: 0.37", "Answer: 322", "Answer: 17,208", "Answer: Friday", "Answer: 13", "Answer: 17, 16"):
            assert words in text, (path, words, text[:3000])
    # The worksheet leaves the cells, the box and the numbers of the path empty for the student.
    attributes, errors, dom = open_page(f"{server}/tools.html#worksheet")
    sheet = dom.split('id="kit-worksheet"')[1].split('id="kit-key"')[0]
    assert errors == [] and {kind: len(drawn(sheet, kind)) for kind in kinds} == every, errors
    assert 'class="checked"' not in "".join(drawn(sheet, "area_model") + drawn(sheet, "line") + drawn(sheet, "path"))
    assert ">200<" not in drawn(sheet, "area_model")[0] and ">17<" not in drawn(sheet, "path")[0]


@pytest.mark.sweep
def test_a_proof_a_shape_by_name_and_a_ringed_pattern_are_confirmed_and_drawn(server):
    for path, how in (("reasoning.html", "build"),):
        attributes, errors, dom = open_page(f"{server}/{path}#key")
        assert errors == [], (path, errors)
        assert attributes.get("checked-with") == how and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", (path, attributes)
        checks = dom.split('id="kit-checks"')[1].split("</ul>")[0]
        assert checks.count('<li class="ok">') == 7 and "Look again" not in checks, (path, printed(checks)[:1500])
        key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
        assert "kit-look" not in key and "merror" not in key and "data-mjx-error" not in key, path
        # Each proof is a table on the key, whole, with the line that says a program read it.
        assert key.count('<table class="proof">') == 2 and "Linear pair" in key and "SSS" in key and "checked that it follows by its reason" in key, path
        # The hexagon's six lines of symmetry are on the key and not on the worksheet.
        assert len(re.findall(r'class="mirror checked"', key)) == 6, path
    attributes, errors, dom = open_page(f"{server}/reasoning.html#worksheet")
    sheet = dom.split('id="kit-worksheet"')[1].split('id="kit-key"')[0]
    assert errors == [] and sheet.count('<table class="proof">') == 2 and "Linear pair" not in sheet and 'class="mirror' not in sheet
    for path, how in (("rings.html", "build"),):
        attributes, errors, dom = open_page(f"{server}/{path}#key")
        assert errors == [] and attributes.get("checked-with") == how and attributes.get("checks") == "ok", (path, errors, attributes)
        key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
        # The unit and the mistake are ringed where the checked answers say, and the third pattern's ring is the kit's.
        assert len(re.findall(r'class="ring checked"', key)) == 3, path


def drawn_part(dom):
    """The page as drawn: its markup, without the scripts and styles it carries."""
    return re.sub(r"<(script|style)\b.*?</\1>", "", dom, flags=re.S)


def test_a_page_for_students_shows_its_worksheet_drawn_with_no_answers_and_typesets_it(server):
    attributes, errors, dom = open_page(f"{server}/students.html")
    assert errors == [], errors
    assert attributes.get("checks") == "drawn" and attributes.get("typeset") == "done", attributes
    shown = drawn_part(dom)
    assert "A hall has 12 rows of 7 seats" in shown and 'class="on-screen"' not in shown and 'id="kit-key"></div>' not in shown.replace(" ", "")
    assert re.findall(r'data-tab="(\w+)"', shown.split('id="kit-tabs"', 1)[1].split("</nav>", 1)[0].split("</div>", 1)[0]) == ["worksheet"]
    assert "Answer: 84" not in shown and ">84<" not in shown


def test_what_the_agent_hands_a_teacher_loads_no_engine_and_no_box_as_it_runs(server):
    # The tier boundary as the page runs (docs/architecture-tiers.md): a teacher page, a printable sheet, a drill, a
    # book, a plan, a lesson and a story load no engine, no code that reads a box and no pack, and draw no box. The
    # page built to answer on screen, and only it, loads them.
    for name in (*TEACHER_ARTIFACTS, "students-on-screen"):
        attributes, errors, dom = open_page(f"{server}/tier/{name}.html")
        assert errors == [], (name, errors)
        loaded = json.loads(html.unescape(attributes["tier"]))
        if name == "students-on-screen":
            assert loaded == {"engine": "undefined", "grader": "object", "wasm": True, "box": "function",
                              "pack": True, "boxes": 2}, loaded
        else:
            assert loaded == {"engine": "undefined", "grader": "undefined", "wasm": False, "box": "undefined",
                              "pack": False, "boxes": 0}, (name, loaded)


def test_a_lesson_or_a_story_stops_at_a_text_its_build_did_not_read(server):
    # As it plays, a lesson or a story shows only the texts its build read (step 2 of docs/architecture-tiers.md). Given
    # none, a lesson stops at the first thing it says, and a story does not start.
    for name, state in (("fractions-same-denominator", "stopped"), ("fractions-dino-dig", "failed")):
        attributes, errors, dom = open_page(f"{server}/unread/{name}.html#checks")
        assert errors == [], (name, errors)
        assert attributes.get("lesson") == state, (name, attributes)
        status = html.unescape(re.search(r'id="kit-lesson-status"[^>]*>([^<]*)', dom).group(1))
        assert "a text the page's build did not read" in status, (name, status)


@pytest.mark.sweep
@pytest.mark.answer_box
def test_a_page_to_answer_on_screen_confirms_its_answers_and_gives_each_problem_a_box(server):
    attributes, errors, dom = open_page(f"{server}/students-on-screen.html")
    assert errors == [], errors
    assert attributes.get("checks") == "ok" and attributes.get("typeset") == "done", attributes
    shown = drawn_part(dom)
    assert shown.count('class="on-screen"') == 2 and shown.count('class="check-typed">Check</button>') == 2
    assert 'aria-label="Your answer to problem 2"' in shown


@pytest.mark.answer_box
@pytest.mark.parametrize(("source", "attempts"), smoke([
    ("tests/fixtures/forms_pack.toml", [
        ("twelfths", "9/12", "yes"), ("twelfths", "3/4", "no", "12"),
        ("coins", "47¢", "yes"), ("coins", "$47", "no"), ("angle", "$72", "no")]),
    ("tests/fixtures/algebra_pack.toml", [("p1", "3, 0", "yes"), ("p1", "0, 0", "no")]),
    ("tests/fixtures/several_pack.toml", [
        ("multiples", "D, C, A", "yes"), ("multiples", "D, C, C", "no"),
        ("cans", "850", "yes"), ("cans", "849", "no")]),
    ("tests/fixtures/numbers_es_pack.toml", [
        ("pasos", "12.500", "yes"), ("pasos", "12500", "yes"), ("pasos", "25/2", "no"),
        ("mitades", "1,25; 3,75", "yes"), ("mitades", "3,75; 1,25", "no")]),
    ("tests/fixtures/numbers_ar_pack.toml", [("seats", "١٢", "yes"), ("half", "٧٫٥", "yes"), ("half", "75", "no")]),
    ("tests/fixtures/equivalence_pack.toml", [
        ("equivalent", "2(x+1)", "yes"), ("equivalent", "(2x^2+2x)/x", "no"),
        ("expand", "6+3x", "yes"), ("expand", "3(x+2)", "no", "Expand"),
        ("factor", "(2+x)(x-2)", "yes"), ("factor", "x^2-4", "no", "factored"),
        ("periods", "-π/2+πn", "yes"), ("periods", "π/2+2πk", "no"),
        ("constant", "K+x³", "yes"), ("constant", "x³", "no")]),
    ("tests/fixtures/exact_numbers_pack.toml", [
        ("pi", "π²", "yes"), ("pi", "π³", "no"), ("pi", "9.87", "no"), ("logs", "3", "yes"),
        ("cube", "∛2", "yes"), ("cube", "2^(1/3)", "yes"), ("cube", "√2", "no"),
        ("complex", "±i√2", "yes"), ("complex", "√2i, -√2i", "yes"),
        ("complex", "i√2", "no"), ("complex", "i√2, i√2", "no")]),
    *[(f"tests/fixtures/{name}.toml", [
        ("said", "x", "yes"), ("said", "|x|", "yes"), ("said", "sqrt(x^2)", "yes"), ("said", "-x", "no"),
        ("any", "|x|", "yes"), ("any", "sqrt(x^2)", "yes"), ("any", "x", "no")]) for name in ("positive_letters_pack", "positive_letters_dsl_pack")],
    ("tests/fixtures/domain_pack.toml", [
        ("hole", "3", "no"), ("hole", "2", "yes"), ("hole", "2, 3", "no"), ("both", "3, 2", "yes")]),
    ("samples/decimals-first-look/pack.toml", [
        ("p1", "0.4", "yes"), ("p1", "2/5", "no", "decimal"), ("p1", "40%", "no", "decimal")]),
    ("samples/trig-first-look/pack.toml", [
        ("p2", "3/5", "yes"), ("p2", "6/10", "no", "Simplify"), ("p2", "0.6", "no", "fraction")]),
    ("tests/fixtures/k8/MA.3.AR.2.1.toml", [
        ("rows", "6 × n = 24", "yes"), ("rows", "n = 4", "no", "equivalent equation"),
        ("rows", "n = 24/6", "no", "equivalent equation"), ("rows", "12n = 48", "no", "equivalent equation"),
        ("rows", "4", "no"), ("rows", "24n = 6", "no"),
        ("boxes", "5n = 30", "yes"), ("boxes", "30 = 5n", "no", "equivalent equation"),
        ("bags", "36 = 12n", "yes"), ("bags", "n = 3", "no", "equivalent equation")]),
], lambda case: case[0] in ("tests/fixtures/forms_pack.toml", "tests/fixtures/k8/MA.3.AR.2.1.toml")))
def test_check_button_uses_the_verified_answer_and_the_requested_form(tmp_path, source, attempts):
    if CHROME is None:
        pytest.fail(get_chrome.MISSING, pytrace=False)
    page = build_page.build(ROOT / source, students=True, on_screen=True)
    # Click the actual student controls once the worker has supplied the verified answers.
    probe = """<script>
    function tryAnswers() {
      const root = document.documentElement;
      if (!root.dataset.kitChecks) return;
      ready.disconnect();
      const results = ATTEMPTS.map(([id, text]) => {
        const box = document.querySelector('.on-screen[data-item="' + id + '"]');
        box.querySelector('input').value = text;
        box.querySelector('.check-typed').click();
        return [box.dataset.right, box.querySelector('.said').textContent, box.querySelector('.hints-shown').textContent];
      });
      root.dataset.probe = JSON.stringify(results);
    }
    const ready = new MutationObserver(tryAnswers);
    ready.observe(document.documentElement, {attributes:true, attributeFilter:['data-kit-checks']});
    tryAnswers();
    </script>""".replace("ATTEMPTS", json.dumps([a[:2] for a in attempts]))
    target = tmp_path / "page.html"
    target.write_text(page.replace("</body>", probe + "</body>"), encoding="utf-8")
    attributes, errors, dom = open_page(target.as_uri() + "#worksheet")
    assert not errors and attributes.get("checks") == "ok", (errors, attributes)
    results = json.loads(html.unescape(re.search(r'data-probe="([^"]+)"', dom)[1]))
    for attempt, (right, feedback, hints) in zip(attempts, results, strict=True):
        assert right == attempt[2], (attempt, feedback)
        if len(attempt) > 3:
            assert attempt[3] in feedback and not hints, (attempt, feedback, hints)


def test_a_drill_sheet_confirms_its_facts_and_its_key_is_the_answers_at_a_glance(server):
    attributes, errors, dom = open_page(f"{server}/drill.html#key")
    assert errors == [], errors
    assert attributes.get("checks") == "ok" and attributes.get("typeset") == "done", attributes
    shown = drawn_part(dom)
    drill = shown.split('<ol class="drill"', 1)[1].split("</ol>", 1)[0]
    assert drill.count("<li>") == 16 and 'class="glance"' in shown and 'class="problems key"' not in shown


@pytest.mark.sweep
def test_customizable_landscape_and_layout_script_books_render_cleanly_in_chrome(server):
    attributes, errors, dom = open_page(f"{server}/book-landscape.html#worksheet")
    assert errors == [], errors
    assert attributes.get("checks") == "ok" and attributes.get("typeset") == "done", attributes
    assert "size: letter landscape;" in dom
    assert "letter-spacing: 0.01em;" in dom
    shown = drawn_part(dom)
    assert "book " in shown and "landscape" in shown and "with-art art-left" in shown
    assert '--ans-cols: 3; --ans-rows: 2' in shown

    attributes, errors, dom = open_page(f"{server}/book-custom-layout.html#worksheet")
    assert errors == [], errors
    assert attributes.get("checks") == "ok" and attributes.get("typeset") == "done", attributes
    assert "custom-spread-book" in dom and ".custom-spread-book .custom-spread" in dom
    shown = drawn_part(dom)
    assert shown.count('class="page activity custom-page"') == 3
    assert 'data-problem="crowns"' in shown and 'data-problem="trace_three"' in shown


@pytest.mark.sweep
def test_linear_lesson_teacher_key_and_printable_sheet(tmp_path):
    if CHROME is None:
        pytest.fail(get_chrome.MISSING, pytrace=False)
    source = ROOT / "tests/fixtures/ma7_linear.toml"
    paper = build_page.build(source, students=True)
    assert 'id="kit-pack"' not in paper and '"derivation"' not in paper and "One ticket cost" not in paper
    teacher = tmp_path / "teacher.html"
    teacher.write_text(build_page.build(source), encoding="utf-8")
    attrs, errors, dom = open_page(teacher.as_uri() + "#key")
    assert not errors and attrs.get("checks") == "ok" and attrs.get("typeset") == "done", (errors, attrs)
    shown = drawn_part(dom)
    assert "Check by substitution" in shown and "reverse the inequality" in shown and "before the adjustment" in shown


@pytest.mark.sweep
@pytest.mark.answer_box
def test_linear_lesson_on_screen_reads_each_step_a_student_types(tmp_path):
    if CHROME is None:
        pytest.fail(get_chrome.MISSING, pytrace=False)
    page = build_page.build(ROOT / "tests/fixtures/ma7_linear.toml", students=True, on_screen=True)
    probe = """<script>
    const root = document.documentElement;
    const box = id => document.querySelector('.on-screen[data-item="' + id + '"]');
    function grade(id, values) {
      const b = box(id);
      for (const [field, value] of Object.entries(values)) {
        const c = b.querySelector('.typed-' + field);
        if (!c) return ['missing ' + field];
        c.value = value;
        c.dispatchEvent(new Event('input',{bubbles:true}));
      }
      b.querySelector('.check-typed').click();
      const solution = b.querySelector('details');
      return [b.dataset.right, b.querySelector('.said').textContent, solution && !solution.hidden];
    }
    const results = [
      grade('balance', {answer:'3x+2=5'}), grade('balance', {answer:'x=1'}),
      grade('total', {model:'x=6', answer:'x=6', meaning:'price'}),
      grade('total', {model:'5+3x=23', meaning:'tickets'}), grade('total', {meaning:'price'}),
      grade('reverse', {answer:'x<=-5/4', at:'-1.25', direction:'right', dot:'closed'}),
      grade('reverse', {direction:'left', dot:'open'}), grade('reverse', {at:'-\\\\frac{5}{4}',dot:'closed'}),
      grade('difference', {model:'15-y<14',answer:'y>1',at:'1',direction:'right',dot:'open'}),
      grade('fraction', {model:'-3/4*(z-2/3)=7/2',answer:'z=-4'}),
      grade('group', {model:'3(t+2)=24',answer:'t=6',meaning:'price'}),
      grade('noon', {model:'6-1.5t=3',answer:'t=2',meaning:'hours'}),
      grade('noon', {meaning:'rate'}),
      grade('forecast', {model:'1.5(u-0.5)=-3',answer:'u=-1.5',meaning:'rate'})
    ];
    const drawn = document.querySelectorAll('.student-ray .end').length;
    const paperOnly = Array.from(document.querySelectorAll('.kit-sheet .who, .kit-sheet .directions')).every(node => node.getClientRects().length === 0);
    document.querySelector('button[data-lang="es"]').click();
    results.push(grade('reverse', {answer:'x<=-5/4', at:'-1.25', direction:'right', dot:'closed'}));
    results.push(grade('reverse', {direction:'left'}));
    root.dataset.probe = JSON.stringify({results,drawn,paperOnly});
    </script>"""
    target = tmp_path / "on-screen.html"
    target.write_text(page.replace("</body>", probe + "</body>"), encoding="utf-8")
    attrs, errors, dom = open_page(target.as_uri() + "#worksheet")
    assert not errors and attrs.get("checks") == "ok", (errors, attrs)
    data = json.loads(html.unescape(re.search(r'data-probe="([^"]+)"', dom)[1]))
    attempts = data["results"]
    assert [row[0] for row in attempts] == ["no", "yes", "no", "no", "yes", "no", "no", "yes", "yes", "yes", "yes", "no", "yes", "yes", "no", "yes"], attempts
    assert all(revealed == (right == "yes") for right, _, revealed in attempts)
    assert "alone" in attempts[0][1] and "model" in attempts[2][1] and "quantity" in attempts[3][1]
    assert "endpoint" in attempts[5][1] and "extremo" in attempts[-2][1] and "Correcto" in attempts[-1][1]
    assert data["drawn"] == 2
    assert data["paperOnly"]


@pytest.mark.sweep
def test_grade_eight_lesson_teacher_key_and_printable_sheet(tmp_path):
    if CHROME is None:
        pytest.fail(get_chrome.MISSING, pytrace=False)
    source = ROOT / "tests/fixtures/ma8_ar2.toml"
    teacher = tmp_path / "ma8-key.html"
    teacher.write_text(build_page.build(source), encoding="utf-8")
    attrs, errors, dom = open_page(teacher.as_uri() + "#key")
    assert not errors and attrs.get("checks") == "ok" and attrs.get("typeset") == "done", (errors, attrs)
    shown = drawn_part(dom)
    for text in ("every real number", "no solution", "distance from zero",
                 "have the same square", "only one real cube root"):
        assert text.lower() in shown.lower(), text
    paper = build_page.build(source, students=True)
    assert 'id="kit-pack"' not in paper and '"derivation"' not in paper and "distance from zero" not in paper


@pytest.mark.sweep
@pytest.mark.answer_box
def test_grade_eight_lesson_on_screen_accepts_exact_sets_and_requires_both_graph_parts(tmp_path):
    if CHROME is None:
        pytest.fail(get_chrome.MISSING, pytrace=False)
    page = build_page.build(ROOT / "tests/fixtures/ma8_ar2.toml", students=True, on_screen=True)
    probe = """<script>
    (async () => {
    if (window.KitGrader && window.KitGrader.readyPromise) await window.KitGrader.readyPromise;
    const results = [];
    function grade(id, answer, graph = {}) {
      const b = document.querySelector('.on-screen[data-item="' + id + '"]');
      for (const [field,value] of Object.entries({answer, ...graph})) {
        const c = b.querySelector('.typed-' + field);
        c.value = value;
        c.dispatchEvent(new Event('input',{bubbles:true}));
      }
      b.querySelector('.check-typed').click();
      results.push([id, answer, b.dataset.right, !b.querySelector('details').hidden]);
    }
    grade("balance","3x+2=5x+6"); grade("balance","x=-2");
    grade("every","x=1"); grade("every","all real numbers");
    grade("none","no solution");
    grade("ray","x>=1/4"); grade("ray","x>=1/4",{at:"0.25",direction:"right",dot:"closed"});
    grade("square","15"); grade("square","±15");
    grade("cube","±5"); grade("cube","-5");
    grade("zero","0,0"); grade("zero","0");
    grade("root","±3.464101615"); grade("root","±√12");
    document.querySelector('button[data-lang="es"]').click();
    grade("every","todos los números reales"); grade("none","sin solución"); grade("root","±2√3");
    document.documentElement.dataset.probe = JSON.stringify(results);
    })();
    </script>"""
    page_file = tmp_path / "ma8-student.html"
    page_file.write_text(page.replace("</body>", probe + "</body>"), encoding="utf-8")
    attrs, errors, dom = open_page(page_file.as_uri() + "#worksheet")
    assert not errors and attrs.get("checks") == "ok", (errors, attrs)
    results = json.loads(html.unescape(re.search(r'data-probe="([^"]+)"', dom)[1]))
    assert [r[2] for r in results] == ["no","yes","no","yes","yes","no","yes","no","yes",
                                      "no","yes","no","yes","no","yes","yes","yes","yes"], results
    assert all(revealed == (right == "yes") for _, _, right, revealed in results)


@pytest.mark.answer_box
def test_on_screen_grader_runs_offline_and_fails_closed_when_wasm_unavailable(tmp_path):
    if CHROME is None:
        pytest.fail(get_chrome.MISSING, pytrace=False)
    page = build_page.build(ROOT / "tests/fixtures/forms_pack.toml", students=True, on_screen=True)
    probe = """<script>
    (async () => {
      if (window.KitGrader && window.KitGrader.readyPromise) await window.KitGrader.readyPromise;
      const box = document.querySelector('.on-screen[data-item="twelfths"]');
      box.querySelector('input').value = "9/12";
      box.querySelector('.check-typed').click();
      const first = [box.dataset.right || "", box.querySelector('.said').textContent];
      box.querySelector('input').value = "3/4";
      box.querySelector('.check-typed').click();
      const second = [box.dataset.right || "", box.querySelector('.said').textContent];
      document.documentElement.dataset.probe = JSON.stringify({
        core: typeof window.KitCore,
        ready: !!(window.KitGrader && window.KitGrader.ready),
        first,
        second,
      });
    })();
    </script>"""
    # 1. Offline (file:// with no CDN URLs reachable): Rust/WASM grader grades right & form feedback cleanly.
    offline = page.replace("https://", "http://127.0.0.1:1/")
    f_ok = tmp_path / "offline-ok.html"
    f_ok.write_text(offline.replace("</body>", probe + "</body>"), encoding="utf-8")
    attrs, errors, dom = open_page(f_ok.as_uri() + "#worksheet")
    assert attrs.get("checks") == "ok", (errors, attrs)
    data = json.loads(html.unescape(re.search(r'data-probe="([^"]+)"', dom)[1]))
    assert data["core"] == "undefined" and data["ready"] is True, data
    assert data["first"][0] == "yes" and data["second"][0] == "no" and "12" in data["second"][1], data

    # 2. Corrupt embedded WASM and missing WASM tag both fail closed to cannotCheck with zero JS fallback.
    corrupt = re.sub(
        r'(<script type="application/octet-stream" id="kit-grader-wasm">)[^<]*(</script>)',
        r'\1bm90LXZhbGlkLXdhc20=\2',
        offline,
    )
    missing = re.sub(r'<script type="application/octet-stream" id="kit-grader-wasm">[^<]*</script>', "", offline)
    for label, broken_html in (("corrupt", corrupt), ("missing", missing)):
        f_bad = tmp_path / f"offline-{label}.html"
        f_bad.write_text(broken_html.replace("</body>", probe + "</body>"), encoding="utf-8")
        attrs_b, _, dom_b = open_page(f_bad.as_uri() + "#worksheet")
        assert attrs_b.get("checks") == "ok", (label, attrs_b)
        bad = json.loads(html.unescape(re.search(r'data-probe="([^"]+)"', dom_b)[1]))
        assert bad["ready"] is False and bad["first"][0] == "" and "could not be checked" in bad["first"][1].lower(), (label, bad)


@pytest.mark.answer_box
def test_on_screen_boxes_clear_stale_feedback_guard_empty_and_grade_units(tmp_path):
    if CHROME is None:
        pytest.fail(get_chrome.MISSING, pytrace=False)

    # 1. Ordinary answer boxes (no <details>): stale verdict clears while preserving tries & hints;
    #    empty/whitespace submissions prompt without costing attempts or revealing hints; declared units grade cleanly.
    nso_page = build_page.build(ROOT / "tests/fixtures/k8/MA.6.NSO.1.2.toml", students=True, on_screen=True)
    nso_probe = """<script>
    (async () => {
      if (window.KitGrader && window.KitGrader.readyPromise) await window.KitGrader.readyPromise;
      const box = id => document.querySelector('.on-screen[data-item="' + id + '"]');
      const snap = b => ({
        right: b.dataset.right || "",
        said: b.querySelector('.said').textContent,
        tries: b.dataset.tries || "0",
        hints: b.querySelectorAll('.hints-shown p').length,
      });
      const w = box('warmer'), wi = w.querySelector('input');
      // Empty click & whitespace Enter
      wi.value = ""; w.querySelector('.check-typed').click();
      const emptyClick = snap(w);
      wi.value = "   "; wi.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      const emptyEnter = snap(w);
      // Wrong try shows Hint 1 and sets tries = 1
      wi.value = "-9"; w.querySelector('.check-typed').click();
      const wrongTry = snap(w);
      // Edit clears stale verdict & color while preserving tries & Hint 1
      wi.value = "-4"; wi.dispatchEvent(new Event('input', { bubbles: true }));
      const afterEdit = snap(w);
      // Clearing to whitespace and pressing Enter prompts without costing try #2 or showing Hint 2
      wi.value = "  "; wi.dispatchEvent(new Event('input', { bubbles: true }));
      wi.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      const emptyAfterWrong = snap(w);
      // Declared temperature units
      wi.value = "-4 °C"; w.querySelector('.check-typed').click();
      const warmerRight = snap(w);
      wi.value = "-4"; wi.dispatchEvent(new Event('input', { bubbles: true }));
      const warmerEditAfterRight = snap(w);
      wi.value = "-4 °F"; w.querySelector('.check-typed').click();
      const warmerF = snap(w);
      wi.value = "-4° °C"; w.querySelector('.check-typed').click();
      const warmerDoubled = snap(w);
      // Declared currency units
      const d = box('debt'), di = d.querySelector('input');
      di.value = "-50 dollars"; d.querySelector('.check-typed').click();
      const debtRight = snap(d);
      di.value = "-50"; di.dispatchEvent(new Event('input', { bubbles: true }));
      const debtEdit = snap(d);
      di.value = "-$50 dollars"; d.querySelector('.check-typed').click();
      const debtDoubled = snap(d);
      di.value = "-50 cents"; d.querySelector('.check-typed').click();
      const debtCents = snap(d);
      document.documentElement.dataset.probe = JSON.stringify({
        emptyClick, emptyEnter, wrongTry, afterEdit, emptyAfterWrong,
        warmerRight, warmerEditAfterRight, warmerF, warmerDoubled,
        debtRight, debtEdit, debtDoubled, debtCents,
      });
    })();
    </script>"""
    nso_file = tmp_path / "nso-on-screen.html"
    nso_file.write_text(nso_page.replace("</body>", nso_probe + "</body>"), encoding="utf-8")
    attrs, errors, dom = open_page(nso_file.as_uri() + "#worksheet")
    assert not errors and attrs.get("checks") == "ok", (errors, attrs)
    nso = json.loads(html.unescape(re.search(r'data-probe="([^"]+)"', dom)[1]))
    assert nso["emptyClick"] == {"right": "", "said": "Enter an answer first.", "tries": "0", "hints": 0}, nso
    assert nso["emptyEnter"] == {"right": "", "said": "Enter an answer first.", "tries": "0", "hints": 0}, nso
    assert nso["wrongTry"]["right"] == "no" and nso["wrongTry"]["tries"] == "1" and nso["wrongTry"]["hints"] == 1, nso
    assert nso["afterEdit"] == {"right": "", "said": "", "tries": "1", "hints": 1}, nso
    assert nso["emptyAfterWrong"] == {"right": "", "said": "Enter an answer first.", "tries": "1", "hints": 1}, nso
    assert nso["warmerRight"]["right"] == "yes", nso
    assert nso["warmerEditAfterRight"]["right"] == "" and nso["warmerEditAfterRight"]["said"] == "", nso
    assert nso["warmerF"]["right"] == "no" and nso["warmerDoubled"]["right"] == "no", nso
    assert nso["debtRight"]["right"] == "yes", nso
    assert nso["debtEdit"]["right"] == "" and nso["debtEdit"]["said"] == "", nso
    assert nso["debtDoubled"]["right"] == "no" and nso["debtCents"]["right"] == "no", nso

    # 2. Composite .linear-response controls & ES empty submission prompt + SELECT change clearing
    lin_page = build_page.build(ROOT / "tests/fixtures/ma7_linear.toml", students=True, on_screen=True)
    lin_probe = """<script>
    (async () => {
      if (window.KitGrader && window.KitGrader.readyPromise) await window.KitGrader.readyPromise;
      const box = id => document.querySelector('.on-screen[data-item="' + id + '"]');
      const snap = b => {
        const det = b.querySelector('details');
        return {
          right: b.dataset.right || "",
          said: b.querySelector('.said').textContent,
          tries: b.dataset.tries || "0",
          detHidden: det ? det.hidden : null,
          detOpen: det ? det.open : null,
        };
      };
      const t = box('total');
      t.querySelector('.check-typed').click();
      const allEmpty = snap(t);
      t.querySelector('.typed-model').value = "5+3x=23";
      t.querySelector('.typed-answer').value = "   ";
      t.querySelector('.typed-answer').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      const modelOnly = snap(t);
      t.querySelector('.typed-answer').value = "x=6";
      t.querySelector('.typed-meaning').value = "price";
      t.querySelector('.check-typed').click();
      const rightAll = snap(t);
      t.querySelector('details').open = true;
      t.querySelector('.typed-meaning').value = "tickets";
      t.querySelector('.typed-meaning').dispatchEvent(new Event('change', { bubbles: true }));
      const afterSelectChange = snap(t);
      // Ray preview updates on edit and clears verdict
      const r = box('reverse');
      r.querySelector('.typed-answer').value = "x<=-5/4";
      r.querySelector('.typed-at').value = "-1.25";
      r.querySelector('.typed-direction').value = "left";
      r.querySelector('.typed-dot').value = "closed";
      r.querySelector('.check-typed').click();
      const revRight = snap(r);
      r.querySelector('.typed-direction').value = "right";
      r.querySelector('.typed-direction').dispatchEvent(new Event('change', { bubbles: true }));
      const revAfterChange = snap(r);
      const revRayCount = r.closest('.body').querySelectorAll('.student-ray .end').length;
      // Spanish empty prompt
      document.querySelector('button[data-lang="es"]').click();
      const b = box('balance');
      b.querySelector('.typed-answer').value = "";
      b.querySelector('.check-typed').click();
      const esEmpty = snap(b);
      document.documentElement.dataset.probe = JSON.stringify({
        allEmpty, modelOnly, rightAll, afterSelectChange, revRight, revAfterChange, revRayCount, esEmpty,
      });
    })();
    </script>"""
    lin_file = tmp_path / "lin-on-screen.html"
    lin_file.write_text(lin_page.replace("</body>", lin_probe + "</body>"), encoding="utf-8")
    attrs_l, errors_l, dom_l = open_page(lin_file.as_uri() + "#worksheet")
    assert not errors_l and attrs_l.get("checks") == "ok", (errors_l, attrs_l)
    lin = json.loads(html.unescape(re.search(r'data-probe="([^"]+)"', dom_l)[1]))
    assert lin["allEmpty"] == {"right": "", "said": "Enter an answer first.", "tries": "0", "detHidden": True, "detOpen": False}, lin
    assert lin["modelOnly"] == {"right": "", "said": "Enter an answer first.", "tries": "0", "detHidden": True, "detOpen": False}, lin
    assert lin["rightAll"]["right"] == "yes" and lin["rightAll"]["detHidden"] is False, lin
    assert lin["afterSelectChange"] == {"right": "", "said": "", "tries": "0", "detHidden": True, "detOpen": False}, lin
    assert lin["revRight"]["right"] == "yes", lin
    assert lin["revAfterChange"]["right"] == "" and lin["revAfterChange"]["said"] == "" and lin["revRayCount"] == 1, lin
    assert lin["esEmpty"] == {"right": "", "said": "Escribe una respuesta primero.", "tries": "0", "detHidden": True, "detOpen": False}, lin


@pytest.mark.answer_box
def test_bilingual_on_screen_preserves_work_and_selects_number_format(tmp_path):
    if CHROME is None:
        pytest.fail(get_chrome.MISSING, pytrace=False)

    def read_probe(dom, label, attrs, errors):
        m = re.search(r'data-probe="([^"]+)"', dom)
        if not m:
            err = re.search(r'data-probe-error="([^"]+)"', dom)
            html_tag = re.search(r"<html[^>]*>", dom)
            pytest.fail(
                f"{label}: missing data-probe; probeError={html.unescape(err[1]) if err else None!r}; "
                f"attrs={attrs!r}; errors={errors!r}; html={html_tag[0] if html_tag else None!r}"
            )
        return json.loads(html.unescape(m[1]))

    def make_pack(langs, path):
        es = langs[0] == "es"
        val_owed, val_debt = ("1250,5", "-1250,5") if es else ("1250.5", "-1250.5")
        val_below, val_cold = ("3,5", "-3,5") if es else ("3.5", "-3.5")
        val_a, val_b, val_road = ("1,5", "1,25", "2,75") if es else ("1.5", "1.25", "2.75")
        path.write_text(f"""format_version = 2
checker = "dsl"
langs = {json.dumps(langs)}
grade = 6
example = false

[cite]
"us-fl.best-math-2025" = ["MA.6.NSO.1.2"]

[title]
en = "Units in two languages"
es = "Unidades en dos idiomas"

[numbers.es]
decimal = ","

[[problem]]
id = "debt"
level = "practice"
form = "direct"
answer = "{val_debt}"
unit = {{ en = "dollars", es = "dólares" }}
given = {{ owed = "{val_owed}" }}
check = '0 - given.owed'
trap = 'given.owed'
text = {{ en = "Sam owes {{given.owed}} dollars.", es = "Sam debe {{given.owed}} dólares." }}
work = {{ en = "Work it out.", es = "Resuélvelo." }}
hints = {{ en = ["Debt is negative.", "Check the sign.", "Write the negative value."], es = ["La deuda es negativa.", "Revisa el signo.", "Escribe el valor negativo."] }}
solution = {{ en = ["The answer is {{}}."], es = ["La respuesta es {{}}."] }}

[[problem]]
id = "cold"
level = "practice"
form = "direct"
answer = "{val_cold}"
unit = {{ en = "°C", es = "°C" }}
given = {{ below = "{val_below}" }}
check = '0 - given.below'
trap = 'given.below'
text = {{ en = "It is {{given.below}} degrees Celsius below zero.", es = "Está {{given.below}} grados Celsius bajo cero." }}
work = {{ en = "Work it out.", es = "Resuélvelo." }}
hints = {{ en = ["Below zero is negative.", "Check the sign.", "Keep the decimal."], es = ["Bajo cero es negativo.", "Revisa el signo.", "Conserva el decimal."] }}
solution = {{ en = ["The answer is {{}}."], es = ["La respuesta es {{}}."] }}

[[problem]]
id = "road"
level = "practice"
form = "missing"
answer = "{val_road}"
unit = {{ en = "km", es = "km" }}
given = {{ a = "{val_a}", b = "{val_b}" }}
check = 'given.a + given.b'
trap = 'given.a - given.b'
text = {{ en = "A path is {{given.a}} km and {{given.b}} km.", es = "Un camino mide {{given.a}} km y {{given.b}} km." }}
work = {{ en = "Work it out.", es = "Resuélvelo." }}
hints = {{ en = ["Add both parts.", "Line up the decimal.", "Combine carefully."], es = ["Suma ambas partes.", "Alinea la coma decimal.", "Combina con cuidado."] }}
solution = {{ en = ["The answer is {{}}."], es = ["La respuesta es {{}}."] }}

[[problem]]
id = "flour"
level = "practice"
form = "pattern"
answer = "1250"
unit = {{ en = "g", es = "g" }}
given = {{ bags = 5, each = 250 }}
check = 'given.bags * given.each'
trap = 'given.bags + given.each'
text = {{ en = "{{given.bags}} bags of {{given.each}} g.", es = "{{given.bags}} bolsas de {{given.each}} g." }}
work = {{ en = "Work it out.", es = "Resuélvelo." }}
hints = {{ en = ["Multiply.", "Five times 250.", "Check the zeros."], es = ["Multiplica.", "Cinco por 250.", "Revisa los ceros."] }}
solution = {{ en = ["The answer is {{}}."], es = ["La respuesta es {{}}."] }}

[[problem]]
id = "juice"
level = "practice"
form = "missing"
answer = "350"
unit = {{ en = "mL", es = "mL" }}
given = {{ a = 200, b = 150 }}
check = 'given.a + given.b'
trap = 'given.a - given.b'
text = {{ en = "{{given.a}} mL and {{given.b}} mL.", es = "{{given.a}} mL y {{given.b}} mL." }}
work = {{ en = "Work it out.", es = "Resuélvelo." }}
hints = {{ en = ["Add them.", "200 + 150.", "Keep mL."], es = ["Súmalos.", "200 + 150.", "Conserva mL."] }}
solution = {{ en = ["The answer is {{}}."], es = ["La respuesta es {{}}."] }}
""", encoding="utf-8")
        return path

    # 1. en_first: in-memory preservation across language switch + explicit format picker in EN + ES + bilingual glance
    en_pack = make_pack(["en", "es"], tmp_path / "en_first.toml")
    en_page = build_page.build(en_pack, students=True, on_screen=True, lang="both")
    en_probe = """<script>
    (async () => {
      if (window.KitGrader && window.KitGrader.readyPromise) await window.KitGrader.readyPromise;
      const box = id => document.querySelector('.on-screen[data-item="' + id + '"]');
      const snap = id => {
        const b = box(id);
        return {
          val: b.querySelector('input').value,
          right: b.dataset.right || "",
          said: b.querySelector('.said').textContent,
          tries: b.dataset.tries || "0",
          hints: [...b.querySelectorAll('.hints-shown p')].map(p => p.textContent),
        };
      };
      const bar = () => {
        const el = document.querySelector('.kit-number-format');
        return el ? {
          active: el.dataset.activeFormat || "",
          text: el.textContent,
          buttons: [...el.querySelectorAll('button')].map(b => [b.dataset.numberLang, b.getAttribute('aria-pressed'), b.textContent]),
        } : null;
      };
      const type = (id, v) => { const i = box(id).querySelector('input'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); };
      const check = id => box(id).querySelector('.check-typed').click();

      const openBar = bar();
      // Switch to Spanish single-language view
      document.querySelector('button[data-lang="es"]').click();
      const esBar = bar();
      type('debt', '-1250,5 dólares'); check('debt');
      type('road', '2.750 km'); check('road'); check('road');
      type('flour', '1.250 g'); // typed only, not checked
      const esBefore = { debt: snap('debt'), road: snap('road'), flour: snap('flour') };

      // Switch to English: ALL typed work, tries, and earned hints preserved; foreign text shows notice and never penalizes
      document.querySelector('button[data-lang="en"]').click();
      const enBar = bar();
      const enAfterSwitch = { debt: snap('debt'), road: snap('road'), flour: snap('flour') };
      check('debt'); const debtEnUnchanged = snap('debt');
      check('flour'); const flourEnUnchanged = snap('flour');
      type('flour', '1.250 g'); check('flour'); const flourEnDot = snap('flour').right;
      type('flour', '1,250 g'); check('flour'); const flourEnComma = snap('flour').right;

      // Switch to EN + ES (both): retains work + stays on English format, then explicitly switch format to Spanish
      document.querySelector('button[data-lang="both"]').click();
      const bothEnBar = bar();
      const bothPrompts = document.querySelectorAll('.kit-sheet p.text, .kit-sheet .cols').length > 0;
      document.querySelector('.kit-number-format button[data-number-lang="es"]').click();
      const bothEsBar = bar();
      const afterFmtSwitch = { debt: snap('debt'), road: snap('road'), flour: snap('flour') };
      check('flour'); const flourEsUnchanged = snap('flour');
      // Check ambiguous separators and Spanish decimal under explicit Spanish format in EN + ES mode
      type('cold', '-3,5°C'); check('cold'); const coldEs = snap('cold').right;
      type('flour', '1,250 g'); check('flour'); const flourEsComma = snap('flour').right;
      type('flour', '1.250 g'); check('flour'); const flourEsDot = snap('flour').right;
      type('road', '2.750 km'); check('road'); const roadEsDot = snap('road').right;
      type('debt', '-1250,5 dólares'); check('debt'); const debtEs = snap('debt').right;

      document.documentElement.dataset.probe = JSON.stringify({
        openBar, esBar, esBefore, enBar, enAfterSwitch, debtEnUnchanged, flourEnUnchanged,
        flourEnDot, flourEnComma,
        bothEnBar, bothPrompts, bothEsBar, afterFmtSwitch, flourEsUnchanged,
        coldEs, flourEsComma, flourEsDot, roadEsDot, debtEs,
      });
    })();
    </script>"""
    en_notice = "Written in Español. Edit this answer or switch back to Español to check it."
    es_notice = "Escrito en English. Edita esta respuesta o vuelve a English para comprobarla."
    en_file = tmp_path / "en-first.html"
    en_file.write_text(en_page.replace("</body>", en_probe + "</body>"), encoding="utf-8")
    attrs, errors, dom = open_page(en_file.as_uri() + "#worksheet")
    assert not errors and attrs.get("checks") == "ok", (errors, attrs)
    d = read_probe(dom, "en_first", attrs, errors)
    assert d["openBar"]["active"] == "en" and [b[0] for b in d["openBar"]["buttons"]] == ["en", "es"], d["openBar"]
    assert d["esBar"]["active"] == "es" and d["esBar"]["buttons"] == [], d["esBar"]
    assert d["esBefore"]["debt"]["right"] == "yes" and d["esBefore"]["road"]["tries"] == "2" and len(d["esBefore"]["road"]["hints"]) == 2, d["esBefore"]
    assert d["enBar"]["active"] == "en" and "1,234.5" in d["enBar"]["text"], d["enBar"]
    assert d["enAfterSwitch"]["debt"] == {"val": "-1250,5 dólares", "right": "", "said": en_notice, "tries": "0", "hints": []}, d["enAfterSwitch"]
    assert d["enAfterSwitch"]["road"]["val"] == "2.750 km" and d["enAfterSwitch"]["road"]["right"] == "" and d["enAfterSwitch"]["road"]["said"] == en_notice and d["enAfterSwitch"]["road"]["tries"] == "2" and len(d["enAfterSwitch"]["road"]["hints"]) == 2, d["enAfterSwitch"]
    assert "Add both parts." in d["enAfterSwitch"]["road"]["hints"][0], d["enAfterSwitch"]["road"]["hints"]
    assert d["enAfterSwitch"]["flour"] == {"val": "1.250 g", "right": "", "said": en_notice, "tries": "0", "hints": []}, d["enAfterSwitch"]
    assert d["debtEnUnchanged"] == {"val": "-1250,5 dólares", "right": "", "said": en_notice, "tries": "0", "hints": []}, d["debtEnUnchanged"]
    assert d["flourEnUnchanged"] == {"val": "1.250 g", "right": "", "said": en_notice, "tries": "0", "hints": []}, d["flourEnUnchanged"]
    assert d["flourEnDot"] == "no" and d["flourEnComma"] == "yes", d
    assert d["bothEnBar"]["active"] == "en" and d["bothPrompts"] is True, d
    assert d["bothEsBar"]["active"] == "es" and d["afterFmtSwitch"]["debt"] == {"val": "-1250,5 dólares", "right": "yes", "said": "¡Correcto!", "tries": "0", "hints": []}, d["afterFmtSwitch"]
    assert d["afterFmtSwitch"]["flour"] == {"val": "1,250 g", "right": "", "said": es_notice, "tries": "1", "hints": []}, d["afterFmtSwitch"]
    assert d["flourEsUnchanged"] == d["afterFmtSwitch"]["flour"], d["flourEsUnchanged"]
    assert (d["coldEs"], d["flourEsComma"], d["flourEsDot"], d["roadEsDot"], d["debtEs"]) == ("yes", "no", "yes", "no", "yes"), d

    # 2. Reversed pack order (es_first) opens in both mode with Spanish format active
    es_pack = make_pack(["es", "en"], tmp_path / "es_first.toml")
    es_page = build_page.build(es_pack, students=True, on_screen=True, lang="both")
    es_probe = """<script>
    (async () => {
      if (window.KitGrader && window.KitGrader.readyPromise) await window.KitGrader.readyPromise;
      const box = id => document.querySelector('.on-screen[data-item="' + id + '"]');
      const snap = id => {
        const b = box(id);
        return [b.querySelector('input').value, b.dataset.right || "", b.querySelector('.said').textContent, b.dataset.tries || "0"];
      };
      const type = (id, v) => { const i = box(id).querySelector('input'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); };
      const check = id => box(id).querySelector('.check-typed').click();
      const openActive = document.querySelector('.kit-number-format').dataset.activeFormat;
      const order = [...document.querySelectorAll('.kit-number-format button')].map(b => b.dataset.numberLang);
      type('cold', '-3,5°C'); check('cold'); const coldEs = box('cold').dataset.right;
      type('flour', '1,250 g'); check('flour'); const flourEsComma = box('flour').dataset.right;
      document.querySelector('.kit-number-format button[data-number-lang="en"]').click();
      const afterClear = [snap('cold'), snap('flour')];
      check('flour'); const flourEnUnchanged = snap('flour');
      type('flour', '1,250 g'); check('flour'); const flourEnComma = box('flour').dataset.right;
      type('cold', '-3,5°C'); check('cold'); const coldEnComma = box('cold').dataset.right;
      document.documentElement.dataset.probe = JSON.stringify({ openActive, order, coldEs, flourEsComma, afterClear, flourEnUnchanged, flourEnComma, coldEnComma });
    })();
    </script>"""
    es_file = tmp_path / "es-first.html"
    es_file.write_text(es_page.replace("</body>", es_probe + "</body>"), encoding="utf-8")
    attrs_r, errors_r, dom_r = open_page(es_file.as_uri() + "#worksheet")
    assert not errors_r and attrs_r.get("checks") == "ok", (errors_r, attrs_r)
    r = read_probe(dom_r, "es_first", attrs_r, errors_r)
    assert r == {
        "openActive": "es", "order": ["es", "en"], "coldEs": "yes", "flourEsComma": "no",
        "afterClear": [["-3,5°C", "", en_notice, "0"], ["1,250 g", "", en_notice, "1"]],
        "flourEnUnchanged": ["1,250 g", "", en_notice, "1"],
        "flourEnComma": "yes", "coldEnComma": "no",
    }, r

    # 3. Teacher key glance in both orders + single-language controls
    for pack, mode, expected in (
        (en_pack, "both", ("-1250.5 dollars / -1250,5 dólares", "-3.5°C / -3,5°C", "350 mL")),
        (es_pack, "both", ("-1250,5 dólares / -1250.5 dollars", "-3,5°C / -3.5°C", "350 mL")),
        (en_pack, "en", ("-1250.5 dollars", "-3.5°C", "350 mL")),
        (en_pack, "es", ("-1250,5 dólares", "-3,5°C", "350 mL")),
    ):
        kp = build_page.build(pack, lang=mode)
        kf = tmp_path / f"key-{pack.stem}-{mode}.html"
        kf.write_text(kp, encoding="utf-8")
        ka, ke, kdom = open_page(kf.as_uri() + "#key")
        assert not ke and ka.get("checks") == "ok", (pack.stem, mode, ke, ka)
        glance = re.sub(r"\s+", " ", printed(kdom.split('class="glance"')[1].split("</section>")[0]))
        for part in expected:
            assert part in glance, (pack.stem, mode, part, glance)
        if mode != "both":
            assert "/" not in glance, (pack.stem, mode, glance)

    # 4. Negative controls: single-language and identical-format bilingual packs render NO format bar
    for ctrl_path in (ROOT / "tests/fixtures/k8/MA.6.NSO.1.2.toml", ROOT / "tests/fixtures/ma7_linear.toml"):
        cp = build_page.build(ctrl_path, students=True, on_screen=True)
        cf = tmp_path / f"ctrl-{ctrl_path.stem}.html"
        cf.write_text(cp.replace("</body>", '<script>document.documentElement.dataset.hasbar=String(!!document.querySelector(".kit-number-format"));</script></body>'), encoding="utf-8")
        ca, ce, cdom = open_page(cf.as_uri() + "#worksheet")
        assert not ce and ca.get("checks") == "ok", (ctrl_path.stem, ce, ca)
        assert 'data-hasbar="false"' in cdom, ctrl_path.stem

    # 5. R2/R4 real several_es_pack.toml: ES word answers never penalize across EN or EN + ES switches
    sev_page = build_page.build(ROOT / "tests/fixtures/several_es_pack.toml", students=True, on_screen=True)
    sev_probe = """<script>
    (async () => {
      if (window.KitGrader && window.KitGrader.readyPromise) await window.KitGrader.readyPromise;
      const ids = ["day", "parity", "greater", "pencils"];
      const box = id => document.querySelector('.on-screen[data-item="' + id + '"]');
      const snapAll = () => Object.fromEntries(ids.map(id => {
        const b = box(id);
        return [id, {
          val: b.querySelector('input').value,
          right: b.dataset.right || "",
          said: b.querySelector('.said').textContent,
          tries: b.dataset.tries || "0",
          hints: b.querySelectorAll('.hints-shown p').length,
        }];
      }));
      const type = (id, v) => { const i = box(id).querySelector('input'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); };
      const checkAll = () => ids.forEach(id => box(id).querySelector('.check-typed').click());

      document.querySelector('button[data-lang="es"]').click();
      type("day", "viernes"); type("parity", "impar"); type("greater", "sí"); type("pencils", "36 lápices");
      checkAll();
      const esRight = snapAll();

      document.querySelector('button[data-lang="en"]').click();
      const enAfter = snapAll();
      checkAll();
      const enRecheck = snapAll();

      document.querySelector('button[data-lang="both"]').click();
      checkAll();
      const bothRecheck = snapAll();

      document.querySelector('button[data-lang="es"]').click();
      const esBack = snapAll();
      checkAll();
      const esBackRecheck = snapAll();

      document.querySelector('button[data-lang="en"]').click();
      type("day", "Friday"); type("parity", "odd"); type("greater", "yes"); type("pencils", "36 pencils");
      checkAll();
      const enEdited = snapAll();

      document.documentElement.dataset.probe = JSON.stringify({ esRight, enAfter, enRecheck, bothRecheck, esBack, esBackRecheck, enEdited });
    })();
    </script>"""
    sev_file = tmp_path / "several-es.html"
    sev_file.write_text(sev_page.replace("</body>", sev_probe + "</body>"), encoding="utf-8")
    sa, se, sdom = open_page(sev_file.as_uri() + "#worksheet")
    assert not se and sa.get("checks") == "ok", (se, sa)
    sv = read_probe(sdom, "several_es", sa, se)
    es_vals = {"day": "viernes", "parity": "impar", "greater": "sí", "pencils": "36 lápices"}
    for id_, val in es_vals.items():
        assert sv["esRight"][id_]["right"] == "yes" and sv["esRight"][id_]["tries"] == "0" and sv["esRight"][id_]["hints"] == 0, (id_, sv["esRight"])
        for stage in ("enAfter", "enRecheck", "bothRecheck"):
            assert sv[stage][id_] == {"val": val, "right": "", "said": en_notice, "tries": "0", "hints": 0}, (stage, id_, sv[stage][id_])
        for stage in ("esBack", "esBackRecheck"):
            assert sv[stage][id_]["val"] == val and sv[stage][id_]["right"] == "yes" and sv[stage][id_]["said"] == "¡Correcto!" and sv[stage][id_]["tries"] == "0" and sv[stage][id_]["hints"] == 0, (stage, id_, sv[stage][id_])
        assert sv["enEdited"][id_]["right"] == "yes" and sv["enEdited"][id_]["tries"] == "0", (id_, sv["enEdited"][id_])

    # 6. R3 decimal comma 1,5: ES right -> EN notice (no reinterpretation, no try) -> back to ES right -> EN edit right
    dec_pack = tmp_path / "dec_r3.toml"
    dec_pack.write_text("""format_version = 2
checker = "dsl"
langs = ["en", "es"]
grade = 6
example = false

[cite]
"us-fl.best-math-2025" = ["MA.6.NSO.1.2"]

[title]
en = "Decimal switch"
es = "Cambio decimal"

[numbers.es]
decimal = ","

[[problem]]
id = "dec"
level = "practice"
form = "direct"
answer = "1.5"
given = { a = 3, b = 2 }
check = 'given.a / given.b'
trap = 'given.a * given.b'
text = { en = "Divide {given.a} by {given.b}.", es = "Divide {given.a} entre {given.b}." }
work = { en = "Write as a decimal.", es = "Escribe como decimal." }
hints = { en = ["Half of 3.", "Between 1 and 2.", "One and a half."], es = ["La mitad de 3.", "Entre 1 y 2.", "Uno y medio."] }
solution = { en = ["The quotient is {}."], es = ["El cociente es {}."] }
""", encoding="utf-8")
    dec_page = build_page.build(dec_pack, students=True, on_screen=True)
    dec_probe = """<script>
    (async () => {
      if (window.KitGrader && window.KitGrader.readyPromise) await window.KitGrader.readyPromise;
      const b = () => document.querySelector('.on-screen[data-item="dec"]');
      const snap = () => ({
        val: b().querySelector('input').value,
        right: b().dataset.right || "",
        said: b().querySelector('.said').textContent,
        tries: b().dataset.tries || "0",
        hints: b().querySelectorAll('.hints-shown p').length,
      });
      const type = v => { const i = b().querySelector('input'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); };
      const check = () => b().querySelector('.check-typed').click();

      document.querySelector('button[data-lang="es"]').click();
      type("1,5"); check(); const esRight = snap();
      document.querySelector('button[data-lang="en"]').click();
      const enAfter = snap();
      check(); const enRecheck = snap();
      document.querySelector('button[data-lang="es"]').click();
      const esBack = snap();
      check(); const esBackRecheck = snap();
      document.querySelector('button[data-lang="en"]').click();
      type("1.5"); check(); const enEdited = snap();

      document.documentElement.dataset.probe = JSON.stringify({ esRight, enAfter, enRecheck, esBack, esBackRecheck, enEdited });
    })();
    </script>"""
    dec_file = tmp_path / "dec-r3.html"
    dec_file.write_text(dec_page.replace("</body>", dec_probe + "</body>"), encoding="utf-8")
    da, de, ddom = open_page(dec_file.as_uri() + "#worksheet")
    assert not de and da.get("checks") == "ok", (de, da)
    dc = read_probe(ddom, "dec_r3", da, de)
    assert dc["esRight"]["right"] == "yes" and dc["esRight"]["tries"] == "0" and dc["esRight"]["hints"] == 0, dc
    assert dc["enAfter"] == {"val": "1,5", "right": "", "said": en_notice, "tries": "0", "hints": 0}, dc
    assert dc["enRecheck"] == {"val": "1,5", "right": "", "said": en_notice, "tries": "0", "hints": 0}, dc
    assert dc["esBack"]["val"] == "1,5" and dc["esBack"]["right"] == "yes" and dc["esBack"]["said"] == "¡Correcto!" and dc["esBack"]["tries"] == "0" and dc["esBack"]["hints"] == 0, dc
    assert dc["esBackRecheck"]["val"] == "1,5" and dc["esBackRecheck"]["right"] == "yes" and dc["esBackRecheck"]["tries"] == "0" and dc["esBackRecheck"]["hints"] == 0, dc
    assert dc["enEdited"]["right"] == "yes" and dc["enEdited"]["tries"] == "0", dc

    # 7. Decimal-comma list switch protection (mirrors ribbon 1,25; 3,75 & steps 12.500)
    list_pack = tmp_path / "list_es_en.toml"
    list_pack.write_text("""format_version = 2
checker = "dsl"
langs = ["es", "en"]
default_lang = "both"
grade = 5
example = false

[cite]
"us-fl.best-math-2025" = ["MA.5.NSO.2.3", "MA.4.M.2.2"]

[title]
en = "Decimal lists in two languages"
es = "Listas decimales en dos idiomas"

[numbers.es]
decimal = ","

[[problem]]
id = "ribbon"
level = "stretch"
form = "cases"
answer = "1,25; 3,75"
check = '[given.ribbon / 4, given.ribbon * 3 / 4]'
[problem.given]
ribbon = 5
[problem.text]
en = "A ribbon is {given.ribbon} meters long and is cut into two pieces (1/4 and 3/4)."
es = "Una cinta de {given.ribbon} metros se corta en dos trozos (1/4 y 3/4)."
[problem.work]
en = "Divide into quarters."
es = "Divide en cuartos."
[problem.hints]
en = ["Find 1/4 of 5.", "Divide 5 by 4.", "Multiply by 3."]
es = ["Halla 1/4 de 5.", "Divide 5 entre 4.", "Multiplica por 3."]
[problem.solution]
en = ["Pieces: {} meters."]
es = ["Trozos: {} metros."]

[[problem]]
id = "steps"
level = "practice"
form = "direct"
answer = "12.500"
unit = { en = { one = "step", other = "steps" }, es = { one = "paso", other = "pasos" } }
check = 'given.daily * 5'
trap = 'given.daily + 5'
[problem.given]
daily = "2.500"
[problem.text]
en = "Ana walks {given.daily} steps each day for 5 days."
es = "Ana da {given.daily} pasos cada día durante 5 días."
[problem.work]
en = "Multiply."
es = "Multiplica."
[problem.hints]
en = ["5 groups.", "Multiply by 5.", "Check zeros."]
es = ["5 grupos.", "Multiplica por 5.", "Revisa ceros."]
[problem.solution]
en = ["Total: {} steps."]
es = ["Total: {} pasos."]
""", encoding="utf-8")
    list_page = build_page.build(list_pack, students=True, on_screen=True, lang="both")
    list_probe = """<script>
    (async () => {
      if (window.KitGrader && window.KitGrader.readyPromise) await window.KitGrader.readyPromise;
      const box = id => document.querySelector('.on-screen[data-item="' + id + '"]');
      const snap = id => {
        const b = box(id);
        return { val: b.querySelector('input').value, right: b.dataset.right || "", said: b.querySelector('.said').textContent, tries: b.dataset.tries || "0", hints: b.querySelectorAll('.hints-shown p').length };
      };
      const type = (id, v) => { const i = box(id).querySelector('input'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); };
      const check = id => box(id).querySelector('.check-typed').click();
      type("ribbon", "1,25; 3,75"); check("ribbon");
      type("steps", "12.500 pasos"); check("steps");
      const esRight = { ribbon: snap("ribbon"), steps: snap("steps") };
      document.querySelector('button[data-lang="en"]').click();
      check("ribbon"); check("steps");
      const enRecheck = { ribbon: snap("ribbon"), steps: snap("steps") };
      document.querySelector('button[data-lang="es"]').click();
      const esBack = { ribbon: snap("ribbon"), steps: snap("steps") };
      document.querySelector('button[data-lang="en"]').click();
      type("ribbon", "1.25, 3.75"); check("ribbon");
      type("steps", "12,500 steps"); check("steps");
      const enEdited = { ribbon: snap("ribbon"), steps: snap("steps") };
      document.documentElement.dataset.probe = JSON.stringify({ esRight, enRecheck, esBack, enEdited });
    })();
    </script>"""
    list_file = tmp_path / "list-es-en.html"
    list_file.write_text(list_page.replace("</body>", list_probe + "</body>"), encoding="utf-8")
    la, le, ldom = open_page(list_file.as_uri() + "#worksheet")
    assert not le and la.get("checks") == "ok", (le, la)
    lv = read_probe(ldom, "list_es_en", la, le)
    for id_, val in (("ribbon", "1,25; 3,75"), ("steps", "12.500 pasos")):
        assert lv["esRight"][id_]["right"] == "yes" and lv["esRight"][id_]["tries"] == "0", (id_, lv)
        assert lv["enRecheck"][id_] == {"val": val, "right": "", "said": en_notice, "tries": "0", "hints": 0}, (id_, lv)
        assert lv["esBack"][id_]["right"] == "yes" and lv["esBack"][id_]["said"] == "¡Correcto!" and lv["esBack"][id_]["tries"] == "0", (id_, lv)
        assert lv["enEdited"][id_]["right"] == "yes" and lv["enEdited"][id_]["tries"] == "0", (id_, lv)

    # 8. Linear decimal comma in browser + composite per-input switch protection (select toggle & partial edit)
    comma_pack = tmp_path / "comma.toml"
    comma_pack.write_text("""format_version = 2
checker = "dsl"
example = false
grade = 7
langs = ["en", "es"]

[cite]
"us-fl.best-math-2025" = ["MA.7.AR.2.1", "MA.7.AR.2.2"]

[title]
en = "Decimals in a linear problem"
es = "Decimales en un problema lineal"

[numbers.es]
decimal = ","

[[problem]]
id = "dec"
level = "practice"
form = "direct"
math = { operation = "isolate", statement = "2x<=-2.5", graph = true }

[[problem]]
id = "model"
level = "stretch"
form = "compare"
math = { operation = "isolate", statement = "1.5x+2=5", prompt = "words" }
""", encoding="utf-8")
    comma_page = build_page.build(comma_pack, students=True, on_screen=True)
    comma_probe = """<script>
    (async () => {
      try {
        if (window.KitGrader && window.KitGrader.readyPromise) await window.KitGrader.readyPromise;
        const box = id => document.querySelector('.on-screen[data-item="' + id + '"]');
        const setVal = (id, cls, v) => { const el = box(id).querySelector(cls); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
        const setSel = (id, cls, v) => { const el = box(id).querySelector(cls); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); };
        const lineBounds = id => {
          const svg = box(id).closest('.body').querySelector('svg.figure-line');
          const pts = [...svg.querySelectorAll('text')]
            .map(t => ({ x: Number(t.getAttribute('x')), v: Number(t.textContent.trim().replace(/[−–]/g, '-')) }))
            .filter(p => Number.isFinite(p.x) && Number.isFinite(p.v))
            .sort((a, b) => a.x - b.x);
          return pts.length >= 2 ? [pts[0], pts[pts.length - 1]] : null;
        };
        const rayAt = id => {
          const svg = box(id).closest('.body').querySelector('svg.figure-line');
          const c = svg && svg.querySelector('.student-ray .end');
          const ends = c && lineBounds(id);
          if (!ends) return null;
          const [lo, hi] = ends;
          return Number((lo.v + (Number(c.getAttribute('cx')) - lo.x) / (hi.x - lo.x) * (hi.v - lo.v)).toFixed(4));
        };
        const snap = id => {
          const b = box(id);
          return { right: b.dataset.right || "", said: b.querySelector('.said').textContent, tries: b.dataset.tries || "0", ray: rayAt(id) };
        };
        // Part A: ES decimal comma directly in solution, endpoint, and model
        document.querySelector('button[data-lang="es"]').click();
        const bounds = (lineBounds("dec") || []).map(p => p.v);
        setVal("dec", ".typed-answer", "x<=-1,25");
        setVal("dec", ".typed-at", "-1,25");
        setSel("dec", ".typed-direction", "left");
        setSel("dec", ".typed-dot", "closed");
        box("dec").querySelector(".check-typed").click();
        const esDecRight = snap("dec");
        setVal("dec", ".typed-answer", "x<=-1.250");
        box("dec").querySelector(".check-typed").click();
        const esDecDotWrong = snap("dec");
        setVal("model", ".typed-model", "1,5x+2=5");
        setVal("model", ".typed-answer", "x=2,0");
        box("model").querySelector(".check-typed").click();
        const esModelRight = snap("model");

        // Part B: EN x<=-5/4 with endpoint -1.250 -> switch to ES -> toggle direction -> edit ONLY solution
        document.querySelector('button[data-lang="en"]').click();
        setVal("dec", ".typed-answer", "x<=-5/4");
        setVal("dec", ".typed-at", "-1.250");
        setSel("dec", ".typed-direction", "left");
        setSel("dec", ".typed-dot", "closed");
        box("dec").querySelector(".check-typed").click();
        const enStart = snap("dec");
        document.querySelector('button[data-lang="es"]').click();
        const esSwitched = snap("dec");
        setSel("dec", ".typed-direction", "right");
        setSel("dec", ".typed-direction", "left");
        box("dec").querySelector(".check-typed").click();
        const afterToggle = snap("dec");
        // Partial edit: change ONLY solution, leaving EN -1.250 endpoint untouched
        setVal("dec", ".typed-answer", "x<=-1,25");
        box("dec").querySelector(".check-typed").click();
        const afterPartialEdit = snap("dec");
        // Now edit endpoint to ES -1,25 and check
        setVal("dec", ".typed-at", "-1,25");
        box("dec").querySelector(".check-typed").click();
        const afterBothEdited = snap("dec");
        // Switch back to EN briefly to confirm no stale Right! after earlier direction toggle
        document.querySelector('button[data-lang="en"]').click();
        const enEndNoStale = snap("dec");

        document.documentElement.dataset.probe = JSON.stringify({
          bounds, esDecRight, esDecDotWrong, esModelRight,
          enStart, esSwitched, afterToggle, afterPartialEdit, afterBothEdited, enEndNoStale,
        });
      } catch (err) {
        document.documentElement.dataset.probeError = String(err && err.stack || err);
      }
    })();
    </script>"""
    comma_file = tmp_path / "comma.html"
    comma_file.write_text(comma_page.replace("</body>", comma_probe + "</body>"), encoding="utf-8")
    ca2, ce2, cdom2 = open_page(comma_file.as_uri() + "#worksheet")
    assert not ce2 and ca2.get("checks") == "ok", (ce2, ca2)
    cv = read_probe(cdom2, "comma", ca2, ce2)
    assert cv["bounds"] == [-5, 2], cv
    assert cv["esDecRight"]["right"] == "yes" and cv["esDecRight"]["ray"] == -1.25, cv
    assert cv["esDecDotWrong"]["right"] == "no", cv
    assert cv["esModelRight"]["right"] == "yes", cv
    assert cv["enStart"]["right"] == "yes" and cv["enStart"]["ray"] == -1.25, cv
    start_tries = cv["enStart"]["tries"]
    assert cv["esSwitched"]["right"] == "" and cv["esSwitched"]["said"] == es_notice and cv["esSwitched"]["ray"] == -1.25, cv
    assert cv["afterToggle"]["right"] == "" and cv["afterToggle"]["said"] == es_notice and cv["afterToggle"]["tries"] == start_tries and cv["afterToggle"]["ray"] == -1.25, cv
    assert cv["afterPartialEdit"]["right"] == "" and cv["afterPartialEdit"]["said"] == es_notice and cv["afterPartialEdit"]["tries"] == start_tries and cv["afterPartialEdit"]["ray"] == -1.25, cv
    assert cv["afterBothEdited"]["right"] == "yes" and cv["afterBothEdited"]["tries"] == start_tries and cv["afterBothEdited"]["ray"] == -1.25, cv
    assert cv["enEndNoStale"]["right"] == "" and cv["enEndNoStale"]["said"] == en_notice, cv
