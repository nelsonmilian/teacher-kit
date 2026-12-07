"""Every sample page runs in a real browser, under the same limits an artifact has.

The page reports on itself in attributes on <html>: data-kit-checks, data-kit-typeset, data-kit-lesson, data-kit-layout.
These tests need the network (the page loads manim-web from jsdelivr) and a browser: the pinned
chrome-headless-shell from tools/get_chrome.py, or KIT_CHROME. Without one they fail and say how to get it, so a
commit cannot go through with its browser tests quietly skipped.
"""
import functools
import html
import http.server
import re
import socketserver
import sys
import subprocess
import threading
import time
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

pytestmark = [pytest.mark.browser]

# Chrome's virtual time (see open_page) stands still only while the page itself waits on the network. A page runs its
# answer checks in a worker and gives them 5 seconds. With nothing else for the page to wait on, virtual time runs those
# 5 seconds off in a few real milliseconds: whether the worker had loaded the interpreter and run the checks by then
# was a race, which a busy machine or a pack with more to work out lost. So the server adds this script to every page
# it serves. Until the checks have reported, the page waits on one short request after another, each HOLD_SLICE real
# seconds long, with a moment of virtual time between two of them: what a worker posted while virtual time stood still
# is handed to the page only once it moves. The checks' 5 seconds then last some 135 such waits, about 15 real
# seconds, and a check that never ends is still stopped.
HOLD_SLICE = 0.1
HOLD = """<script>
(function () {
  var root = document.documentElement, waits = 0;
  function hold() {
    if (root.hasAttribute("data-kit-checks") || ++waits > 400) { return; }
    fetch("/hold", { cache: "no-store" }).then(again, again);
  }
  function again() { setTimeout(hold, 25); }
  if (document.getElementById("kit-core")) { hold(); }
})();
</script>"""


def printed(html):
    """The words a piece of the page prints: its markup taken away. (Math that ends "= {}" keeps an empty group in
    its source, inside a tag, for the space after the equals sign.)"""
    return re.sub(r"<[^>]*>", "", re.sub(r"<script.*?</script>", "", html, flags=re.S))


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
    # The guide's pack that draws things of its own: a candle, a pencil and a cupcake.
    (guide / "own.toml").write_text(fenced("pack-format.md", "toml", after="## A thing of your own"), encoding="utf-8")
    (folder / "guide-own.html").write_text(build_page.build(guide / "own.toml"), encoding="utf-8")
    # The guide's pack with no worksheet: an activity card, a board and a spinner, and cards to cut out.
    (guide / "hands.toml").write_text(fenced("pack-format.md", "toml", after="## Things to do and things to print"), encoding="utf-8")
    (folder / "guide-hands.html").write_text(build_page.build(guide / "hands.toml"), encoding="utf-8")
    (guide / "story.js").write_text((ROOT / "tests" / "fixtures" / "example_story.js").read_text(encoding="utf-8"), encoding="utf-8")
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
    # Algebra: answers with a letter or a root in them, numbers the problems give by name, and every solution of an
    # equation. And the same pack with one check that uses numbers its problem does not state.
    algebra = (ROOT / "tests" / "fixtures" / "algebra_pack.toml").read_text(encoding="utf-8")
    (guide / "algebra.toml").write_text(algebra, encoding="utf-8")
    (folder / "algebra.html").write_text(build_page.build(guide / "algebra.toml"), encoding="utf-8")
    assert DOUBTED[0] in algebra
    (guide / "doubted.toml").write_text(algebra.replace(*DOUBTED), encoding="utf-8")
    (folder / "doubted.html").write_text(build_page.build(guide / "doubted.toml"), encoding="utf-8")
    # Logarithms: powers found exactly, and a decimal rounded as its problem asks.
    (guide / "logs.toml").write_text((ROOT / "tests" / "fixtures" / "logs_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
    (folder / "logs.html").write_text(build_page.build(guide / "logs.toml"), encoding="utf-8")
    # Pictures whose labels carry the problem's given numbers and what its check kept; and checks that make a
    # function on each turn of a loop, which the interpreter runs wrongly unless the page rewrites the loop first.
    for name in ("labels", "loops"):
        (guide / f"{name}.toml").write_text((ROOT / "tests" / "fixtures" / f"{name}_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
        (folder / f"{name}.html").write_text(build_page.build(guide / f"{name}.toml"), encoding="utf-8")
    # The loops again, with a check that names things of its own after helpers. It is served twice: under an
    # artifact's rules, and from /own/ with no rules, where the page runs the checks itself as a file opened from disk does.
    loops = (ROOT / "tests" / "fixtures" / "loops_pack.toml").read_text(encoding="utf-8")
    assert SHADOWED[0] in loops
    (guide / "shadowed.toml").write_text(loops.replace(*SHADOWED), encoding="utf-8")
    (folder / "own").mkdir()
    for where in (folder, folder / "own"):
        (where / "shadowed.html").write_text(build_page.build(guide / "shadowed.toml"), encoding="utf-8")
    # Answers that are more than a number (a point, a set, an interval, a time, a matrix) and standard methods, served
    # the same two ways.
    (guide / "answers.toml").write_text((ROOT / "tests" / "fixtures" / "answers_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
    for where in (folder, folder / "own"):
        (where / "answers.html").write_text(build_page.build(guide / "answers.toml"), encoding="utf-8")
    # One polynomial over another, in lowest terms, served the same two ways.
    (guide / "rational.toml").write_text((ROOT / "tests" / "fixtures" / "rational_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
    for where in (folder, folder / "own"):
        (where / "rational.html").write_text(build_page.build(guide / "rational.toml"), encoding="utf-8")
    # Exact answers with several roots, roots of any kind and π anywhere, served the same two ways.
    (guide / "roots.toml").write_text((ROOT / "tests" / "fixtures" / "roots_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
    for where in (folder, folder / "own"):
        (where / "roots.html").write_text(build_page.build(guide / "roots.toml"), encoding="utf-8")
    # Complex numbers, exact sines and cosines, and every solution of a trigonometric equation, served the same two ways.
    (guide / "complex.toml").write_text((ROOT / "tests" / "fixtures" / "complex_trig_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
    for where in (folder, folder / "own"):
        (where / "complex.html").write_text(build_page.build(guide / "complex.toml"), encoding="utf-8")
    # Polynomials divided, their repeated zeros, turning points, limits and forms, served the same two ways.
    (guide / "polynomial.toml").write_text((ROOT / "tests" / "fixtures" / "polynomial_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
    for where in (folder, folder / "own"):
        (where / "polynomial.html").write_text(build_page.build(guide / "polynomial.toml"), encoding="utf-8")
    # Factoring in any degree and in several letters, and the roots it gives, served the same two ways.
    (guide / "factoring.toml").write_text((ROOT / "tests" / "fixtures" / "factoring_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
    for where in (folder, folder / "own"):
        (where / "factoring.html").write_text(build_page.build(guide / "factoring.toml"), encoding="utf-8")
    # π or a root beside a letter, Greek letters and letters with a number below, and givens written inside
    # expressions, served the same two ways.
    (guide / "letters.toml").write_text((ROOT / "tests" / "fixtures" / "letters_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
    for where in (folder, folder / "own"):
        (where / "letters.html").write_text(build_page.build(guide / "letters.toml"), encoding="utf-8")
    # Answers that are not polynomials: a sine, a log, a power with the letter in it, a root of a letter, |x|, and
    # their derivatives, areas and limits, served the same two ways.
    (guide / "functions.toml").write_text((ROOT / "tests" / "fixtures" / "functions_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
    for where in (folder, folder / "own"):
        (where / "functions.html").write_text(build_page.build(guide / "functions.toml"), encoding="utf-8")
    # Checks written the plain way, which were once refused or doubted: a percent as its decimal, a number in words or
    # set in type, work inside a template, facts the kit looks up and the rest, served the same two ways. And a pack
    # in another language whose problem writes its numbers as words, with its number words and without them.
    (guide / "stated.toml").write_text((ROOT / "tests" / "fixtures" / "stated_pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
    from test_pack_file import MANGOES, NUMBER_WORDS
    (guide / "mangoes.toml").write_text(MANGOES + NUMBER_WORDS, encoding="utf-8")
    (guide / "unsaid.toml").write_text(MANGOES, encoding="utf-8")
    for where in (folder, folder / "own"):
        for name in ("stated", "mangoes", "unsaid"):
            (where / f"{name}.html").write_text(build_page.build(guide / f"{name}.toml"), encoding="utf-8")
    # Every picture a worksheet can draw, with a script added that measures them once they are drawn.
    (guide / "pictures.toml").write_text(picture_pack(), encoding="utf-8")
    (folder / "pictures.html").write_text(build_page.build(guide / "pictures.toml").replace("</body>", MEASURE + "</body>"), encoding="utf-8")
    # Lesson plans: every sample's, and the format guide's example.
    import lesson_plan
    for plan in sorted((ROOT / "samples").glob("*/plan.toml")):
        (folder / f"plan-{plan.parent.name}.html").write_text(lesson_plan.build(plan), encoding="utf-8")
    (guide / "plan.toml").write_text((ROOT / "tests" / "fixtures" / "example_plan.toml").read_text(encoding="utf-8"), encoding="utf-8")
    (folder / "plan-guide.html").write_text(lesson_plan.build(guide / "plan.toml"), encoding="utf-8")

    class Handler(http.server.SimpleHTTPRequestHandler):
        def do_GET(self):
            path = self.path.split("?")[0].split("#")[0]
            if path == "/hold":
                time.sleep(HOLD_SLICE)
                self.send_response(204)
                self.end_headers()
                return
            file = Path(self.translate_path(path))
            if path.endswith(".html") and file.is_file():
                before, body, after = file.read_text(encoding="utf-8").rpartition("</body>")
                page = (before + HOLD + body + after).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", self.guess_type(str(file)))
                self.send_header("Content-Length", str(len(page)))
                self.end_headers()
                self.wfile.write(page)
                return
            super().do_GET()

        def end_headers(self):
            if not self.path.startswith("/own/"):
                self.send_header("Content-Security-Policy", CSP)
            super().end_headers()

        def log_message(self, *args):
            pass

    class Server(socketserver.ThreadingTCPServer):
        daemon_threads = True      # a request held open must not keep the next page waiting

    httpd = Server(("127.0.0.1", 0), functools.partial(Handler, directory=str(folder)))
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


# Every picture the pack guide shows, one to a problem, in two languages side by side (the longest labels a sheet
# prints), and one more whose words are all wide letters.
PICTURE_PACK = """langs = ["en", "es"]
default_lang = "both"
[example]
answer = "5"
check = "return 2 + 3;"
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
answer = "{answer}"
check = "return {n} * 2;"
figure = {figure}
[problem.text]
en = "Twice {n}."
es = "El doble de {n}."
[problem.hints]
en = ["A.", "B.", "C."]
es = ["A.", "B.", "C."]
[problem.solution]
en = ['Twice {n} is \\({n} + {n}\\).', 'That is \\(2 \\times {n} = {{}}\\), which is {{}}.']
es = ['El doble de {n} es \\({n} + {n}\\).', 'Es \\(2 \\times {n} = {{}}\\), o sea {{}}.']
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
DOUBTED = ("check = 'return root(given.area);'", "check = 'return root(4).mul(root(3));'")
# A check that gives things of its own the names of helpers: range, P and sum.
SHADOWED = ("""var total = 0;
for (let row = 1; row <= given.rows; row++) { total += given.seats; }
return total;""", """const range = given.rows, P = given.seats;
let sum = 0;
for (let row = 1; row <= range; row++) { sum += P; }
return sum;""")


def hands_back(answer):
    """A check for a problem that is here only for its picture to be measured: it hands the answer back, marked as
    known, since the problem's few words do not state its numbers and the page would say to look again."""
    written = f"String(known({answer}))" if re.fullmatch(r"\d+", str(answer)) else f"known('{answer}')"
    return f"""check = "return {written}.split(', ').join(', ');\""""


def picture_pack():
    from test_pack_file import pictures_in_the_guide
    shown = pictures_in_the_guide()[1] + ['{ strip = [{ name = "Omar WWW", parts = [[4, "MMMM WWWW"], [9, "9 white"]], total = "MMMM WWWW mmmm" }] }',
                                          '{ shape = [[0, 0], [6, 0], [6, 4], [0, 4]], sides = ["MMMM WWWW mm", "WWWW MMMM mm", "MMMM WWWW mm", "WWWW MMMM mm"] }',
                                          '{ line = [0, 1], points = [[0, "WWWW MMMM mm"], [1, "MMMM WWWW mm"]], hops = [[0, 1, "MMMM WWWW mm"]] }']
    pack = PICTURE_PACK + "".join(PICTURE_PROBLEM.format(n=n, figure=figure, answer=2 * n, form=("direct", "missing", "compare")[n % 3])
                                  for n, figure in enumerate(shown, 1))
    # A picture the child answers on comes with the answer that finishes it: the key circles, joins or draws it.
    # Its check here only has to hand that answer back, since these problems are for measuring the pictures.
    from test_pack_file import answer_in_the_guide
    for n, figure in enumerate(shown, 1):
        answer = answer_in_the_guide(pictures_in_the_guide()[0], figure)
        if answer is not None:
            pack = pack.replace(f'answer = "{2 * n}"\ncheck = "return {n} * 2;"\nfigure = {figure}\n',
                                f'answer = "{answer}"\n{hands_back(answer)}\nfigure = {figure}\n')
    # The pictures the guide shows for a key, each on a problem that has none on its worksheet.
    finished = re.findall(r"^key_figure = (\{.*\})(?:\s+#.*)?$", pictures_in_the_guide()[0], re.M)
    from test_pack_file import answer_drawn_in
    for n, figure in enumerate(finished, len(shown) + 1):
        problem = PICTURE_PROBLEM.format(n=n, figure=figure, answer=2 * n, form="direct").replace("figure = ", "key_figure = ", 1)
        # A picture the key draws from the answer, with "{}" where a number goes, takes an answer that fits it.
        answer = answer_drawn_in(figure)
        if answer is not None:
            problem = problem.replace(f'answer = "{2 * n}"\ncheck = "return {n} * 2;"',
                                      f'answer = "{answer}"\n{hands_back(answer)}')
            assert f'answer = "{answer}"' in problem, problem
        pack += problem
    # One problem whose check reads its own picture: the answer is the number of objects drawn.
    counted = PICTURE_PROBLEM.format(n=0, figure="{ objects = 7 }", answer=7, form="direct")
    return pack + counted.replace('id = "p0"', 'id = "counted"').replace('check = "return 0 * 2;"', 'check = "return F(figure.objects);"') + OPEN_PROBLEM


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
    key = re.sub(r"<script.*?</script>", "", dom.split('id="kit-panel-key"', 1)[1].split('id="kit-panel-', 1)[0], flags=re.S)
    pack = pack_file.load(sample / "pack.toml")
    if pack_file.is_young(pack):
        # A sheet for young children: the page tells the adult to read the directions aloud, and says nothing of a
        # grid, because the sheet has none. Its key shows the page finished, with something circled or joined.
        assert "Read each direction aloud" in dom and "in the grid" not in printed(dom.split('id="kit-pack"', 1)[0])
        drawn = {kind for problem in pack["problem"] for kind in (problem.get("figure") or {})}
        for kind, mark in (("pick", 'class="ring"'), ("match", 'class="join"'), ("pattern", 'class="blank checked"')):
            assert kind not in drawn or mark in key, f"the key finishes its {kind} picture"
        assert any(mark in key for mark in ('class="ring"', 'class="join"', 'class="blank checked"'))
        assert "{}" not in printed(key), "every {} was given its answer"
        return
    # The page tells the teacher what the materials are for and where students show their work.
    assert "Students show their work in the grid under each problem" in dom
    # The key works every problem that has an answer through in steps, and each solution ends on its checked answer.
    answers = [problem for problem in pack["problem"] if not problem.get("open")]
    solutions = re.findall(r'<ol lang="en" class="solution">(.*?)</ol>', key, flags=re.S)
    assert len(solutions) == len(answers), (len(solutions), len(answers))
    assert all('checked' in steps.rsplit("<li>", 1)[1] for steps in solutions), "the last step of each holds the checked answer"
    assert "{}" not in printed(key), "every {} was given its answer"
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


def test_the_connections_view_gives_kindergarten_and_each_grade_to_8_a_column(server):
    _, errors, dom = open_page(f"{server}/standards-map.html#connections")
    assert errors == [], errors
    heads = re.findall(r'<text class="ghead"[^>]*>([^<]+)</text>', graph_of(dom))
    assert heads[:9] == ["Kindergarten"] + [f"Grade {n}" for n in range(1, 9)], heads
    assert not re.search(r"Grade (K|0|NaN)\b", dom)
    chips = re.findall(r'data-grade="([^"]+)"[^>]*>([^<]+)<', dom)
    assert chips[:3] == [("all", "All grades"), ("0", "Kindergarten"), ("1", "Grade 1")], chips[:3]


def test_a_kindergarten_standard_opens_from_its_address_and_is_called_kindergarten(server):
    _, errors, dom = open_page(f"{server}/standards-map.html#MA-K-NSO-1")
    assert errors == [], errors
    panel = dom.split('id="map-detail"')[1].split("</aside>")[0]
    assert "MA.K.NSO.1 · Kindergarten ·" in panel and "Counting objects" in panel
    assert "MA.K.NSO.1.1" in panel and "Count up to 20 objects" in panel and "Grade" not in panel.split("</header>")[0]


def test_choosing_a_standard_lights_its_whole_chain_back_and_forward(server):
    _, errors, dom = open_page(f"{server}/standards-map.html#connections-MA-6-AR-3")
    assert errors == [], errors
    graph = graph_of(dom)
    # From Florida's guides: 6.AR.3 rests on 38 standards, back to kindergarten, and opens up 53; 5.FR.1 comes directly before it.
    assert 'data-chain-up="38"' in graph and 'data-chain-down="53"' in graph
    assert re.search(r'class="gn[^"]*\bup\b[^"]*" data-gnode="MA\.K\.NSO\.1"', graph)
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


def test_the_key_prints_the_values_a_check_kept_in_the_steps_of_its_solution(server):
    # The trigonometry sample's last problem works out the adjacent side on the way, and its solution prints it.
    attributes, errors, dom = open_page(f"{server}/trig-tree-shadow.html#key")
    assert errors == [] and attributes.get("checks") == "ok" and attributes.get("checked-with") == "sval", (attributes, errors)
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
    assert attributes.get("checks") == "ok" and attributes.get("checked-with") == "sval" and attributes.get("typeset") == "done", attributes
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


def test_logarithms_and_a_rounded_decimal_are_checked_where_the_page_cannot_run_code_itself(server):
    attributes, errors, dom = open_page(f"{server}/logs.html#key")
    assert errors == [], errors
    assert attributes.get("checks") == "ok" and attributes.get("checked-with") == "sval" and attributes.get("typeset") == "done", attributes
    key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
    assert "Answer: 25.4 decibels" in printed(key) and "Answer: 5" in printed(key), printed(key)[:1500]
    for answer in ('data-tex="\\frac{4}{3}"', 'data-tex="-\\frac{5}{2}"', 'data-tex="\\log_{3} 243"'):
        assert answer in key, answer
    checks = dom.split('id="kit-checks"')[1].split("</ul>")[0]
    assert "<b>p2</b> · backwards confirmed; the gap gives 3/4<" in checks
    assert "<b>p4</b> · missing confirmed; the gap gives 5/2<" in checks
    assert "Look again" not in checks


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


def test_a_pictures_labels_print_the_given_numbers_and_the_keys_print_what_the_check_kept(server):
    attributes, errors, dom = open_page(f"{server}/labels.html#key")
    assert errors == [], errors
    assert attributes.get("checks") == "ok" and attributes.get("checked-with") == "sval" and attributes.get("typeset") == "done", attributes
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


def test_a_function_made_on_each_turn_of_a_loop_keeps_its_own_turn_where_the_interpreter_runs_the_checks(server):
    # The interpreter gave every such function the loop's last turn, so the key printed other values than the
    # command line had: 16 seats by the end of the first row, and a gap answer of 8.
    attributes, errors, dom = open_page(f"{server}/loops.html#key")
    assert errors == [], errors
    assert attributes.get("checks") == "ok" and attributes.get("checked-with") == "sval", attributes
    key = printed(dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0])
    assert "By the end of the first row there are 4 seats, and by the end of the second, 8." in key, key[:1500]
    assert "The rows have 2, 4, 6 and 8 seats." in key and "Together that is 20 seats." in key
    checks = dom.split('id="kit-checks"')[1].split("</ul>")[0]
    assert "<b>p1</b> · direct confirmed; the gap gives 7<" in checks, checks[:800]


def test_a_check_may_name_its_own_things_after_helpers_wherever_the_page_runs_it(server):
    # "const P = ..." in a check was an error only where the page runs code itself: there the helpers were the
    # arguments of the very function the check's own names were declared in.
    for path, how in (("own/shadowed.html", "native"), ("shadowed.html", "sval")):
        attributes, errors, dom = open_page(f"{server}/{path}#key")
        assert errors == [], (path, errors)
        assert attributes.get("checked-with") == how and attributes.get("checks") == "ok", (path, attributes)
        key = printed(dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0])
        assert "By the end of the first row there are 4 seats" in key and "Answer: 12 seats" in key, (path, key[:800])
        checks = dom.split('id="kit-checks"')[1].split("</ul>")[0]
        assert re.search(r'<li class="ok"><b>example</b>[^<]*confirmed', checks), (path, checks[:300])      # the check with the names


def test_one_polynomial_over_another_is_confirmed_in_lowest_terms_wherever_the_page_runs_its_checks(server):
    # The engine takes out what a top and a bottom share, in one letter or two, and the same answers come out where
    # the page runs the checks itself and where the interpreter does.
    for path, how in (("own/rational.html", "native"), ("rational.html", "sval")):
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


def test_exact_answers_with_roots_and_pi_are_confirmed_wherever_the_page_runs_its_checks(server):
    # Two different roots at once, a cube root, a root inside a root and π under a fraction: the engine holds each
    # exactly, and the same answers come out where the page runs the checks itself and where the interpreter does.
    for path, how in (("own/roots.html", "native"), ("roots.html", "sval")):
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


def test_complex_numbers_and_exact_trigonometry_are_confirmed_wherever_the_page_runs_its_checks(server):
    # A complex quotient, complex roots stated with ±, exact sines and cosines, solutions in a stretch and every
    # solution with a whole number k: the same answers come out where the page runs the checks itself and where the
    # interpreter does.
    for path, how in (("own/complex.html", "native"), ("complex.html", "sval")):
        attributes, errors, dom = open_page(f"{server}/{path}#key")
        assert errors == [], (path, errors)
        assert attributes.get("checked-with") == how and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", (path, attributes)
        key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
        typeset = [html.unescape(source) for source in re.findall(r'data-tex="([^"]*)"', key)]
        # Each answer is typeset as the pack states it, a degree sign typed plainly among them, and what a gap
        # gives as the engine writes it.
        for answer in (r"23 + 2i", r"\frac{7}{25} + \frac{26}{25}i", r"4i\sqrt{3}", r"2 \pm 3i", r"-\frac{\sqrt{3}}{2}", r"\frac{\sqrt{6} + \sqrt{2}}{4}",
                       r"\langle -6\sqrt{3}, 6 \rangle", r"\frac{2\pi}{3}, \frac{4\pi}{3}", r"\frac{\pi}{6}, \frac{\pi}{3}, \frac{7\pi}{6}, \frac{4\pi}{3}",
                       r"-3\sqrt{2} + 3i\sqrt{2}", r"135^\circ + 180^\circ k", r"\frac{\pi}{6}, \frac{\pi}{2}, \frac{5\pi}{6}",
                       r"x = \frac{\pi}{3} + 2\pi k, x = \frac{2\pi}{3} + 2\pi k", r"2, -1 \pm i\sqrt{3}",
                       r"-7 + 2i", r"4\sqrt{3}", r"-1, 5", r"\frac{\sqrt{3}}{2}", r"\frac{1 + \sqrt{2}}{2}", r"\frac{2\pi}{3}"):
            assert answer in typeset, (path, answer, typeset)
        assert "merror" not in key and "data-mjx-error" not in key, path
        checks = dom.split('id="kit-checks"')[1].split("</ul>")[0]
        assert checks.count('<li class="ok">') == 18 and "Look again" not in checks, (path, checks[:1500])
        assert re.search(r'<li class="ok"><b>example</b>[^<]*confirmed', checks), (path, checks[:300])      # the worked example at the top


def test_polynomials_divided_turned_and_taken_to_a_limit_are_confirmed_wherever_the_page_runs_its_checks(server):
    # A division written out, a factor that repeats, every antiderivative, limits, vertex form, the rule of a sequence,
    # turning points, asymptotes and a hole: the same answers come out where the page runs the checks itself and where
    # the interpreter does.
    for path, how in (("own/polynomial.html", "native"), ("polynomial.html", "sval")):
        attributes, errors, dom = open_page(f"{server}/{path}#key")
        assert errors == [], (path, errors)
        assert attributes.get("checked-with") == how and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", (path, attributes)
        key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
        typeset = [html.unescape(source) for source in re.findall(r'data-tex="([^"]*)"', key)]
        # Each answer is typeset as the pack states it, and what a gap gives as the engine writes it.
        for answer in (r"2x^2 + 6x + 11 + \frac{40}{x - 3}", r"(x^2 + 3)^2", r"2x^3 - 2x^2 + 3x + C", r"\frac{4}{3}", r"3(x + 2)^2 - 5", r"2n^2 + n + 1",
                       r"(1, 5), (3, 1)", r"-\infty", r"x = 1, y = x + 4", r"(3, 6)", r"2x + h - 4", r"n^2 + n", r"\frac{n^2 - 3n}{2}", r"\frac{32}{3}",
                       r"2x - 1 + \frac{4}{x - 3}", r"2x^3 - 2x^2 + 3x", r"3(x + 2)^{2} + 7", r"\infty", r"2x - 4"):
            assert answer in typeset, (path, answer, typeset)
        assert "merror" not in key and "data-mjx-error" not in key, path
        # What is stated in words or as a plain number is printed as it is written.
        words = printed(key)
        for answer in ("quartic trinomial", "-21", "-6, 6"):
            assert answer in words, (path, answer, words[:1500])
        checks = dom.split('id="kit-checks"')[1].split("</ul>")[0]
        assert checks.count('<li class="ok">') == 21 and "Look again" not in checks, (path, checks[:1500])
        assert re.search(r'<li class="ok"><b>example</b>[^<]*confirmed', checks), (path, checks[:300])      # the worked example at the top


def test_factoring_in_any_degree_and_in_several_letters_is_confirmed_wherever_the_page_runs_its_checks(server):
    # What the terms share, squares, cubes and grouping in several letters, a quartic and a sixth power factored all the
    # way, factoring over the reals and the complex numbers, and the roots it gives: the factoring modulo a prime and the
    # lifting behind it give the same answers where the page runs the checks itself and where the interpreter does.
    for path, how in (("own/factoring.html", "native"), ("factoring.html", "sval")):
        attributes, errors, dom = open_page(f"{server}/{path}#key")
        assert errors == [], (path, errors)
        assert attributes.get("checked-with") == how and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", (path, attributes)
        key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
        typeset = [html.unescape(source) for source in re.findall(r'data-tex="([^"]*)"', key)]
        # Each answer is typeset as the pack states it, and what a gap gives as the engine writes it.
        for answer in ("5ab(3a - 2b + 1)", "(2x + 5y)(2x - 5y)", "(x + 3y)(x - 5y)", "(3a - 2b)(x + 2y)", "(2x + 3y)(4x^2 - 6xy + 9y^2)",
                       "(a + b + c)^2", "(xy + 4ab)(xy - 4ab)", "(x + 3)(x + 2)(x - 2)(x - 3)", "(x + 1)(x - 1)(x^2 + 4)", "(x + 2)(x - 2)(x^2 + 2x + 4)(x^2 - 2x + 4)",
                       "(x^2 + 2x + 2)(x^2 - 2x + 2)", "6x(x^2 - 4)", r"(x + 2\sqrt{3})(x - 2\sqrt{3})", "(x + 3 + 2i)(x + 3 - 2i)",
                       r"-\sqrt{5}, -\sqrt{2}, \sqrt{2}, \sqrt{5}", r"3\sqrt[3]{2}", r"2, -1 + i\sqrt{3}, -1 - i\sqrt{3}",
                       r"\sqrt{3} + \sqrt{2}, \sqrt{3} - \sqrt{2}, \sqrt{2} - \sqrt{3}, -\sqrt{2} - \sqrt{3}", r"-\sqrt{3} < x < -\sqrt{2} \text{ or } \sqrt{2} < x < \sqrt{3}",
                       "5ab(3a - 2b)", "(2x - 5y)^2", "(x + 5y)(x - 3y)", "(2x + 3y)^3", "(x^2 - 4)(x^2 - 9)", r"\sqrt{2}, \sqrt{5}"):
            assert answer in typeset, (path, answer, typeset)
        assert "merror" not in key and "data-mjx-error" not in key, path
        # What is stated as a plain number is printed as it is written.
        assert "-2" in printed(key), path
        checks = dom.split('id="kit-checks"')[1].split("</ul>")[0]
        assert checks.count('<li class="ok">') == 21 and "Look again" not in checks, (path, checks[:1500])
        assert re.search(r'<li class="ok"><b>example</b>[^<]*confirmed', checks), (path, checks[:300])      # the worked example at the top


def test_formulas_with_pi_a_root_or_a_greek_letter_are_confirmed_and_printed_wherever_the_page_runs_its_checks(server):
    # π and a root as the number in front of a letter, a Greek letter, a letter with a number below it, and x^4 + 9
    # over the reals: the same answers where the page runs the checks itself and where the interpreter does. And each
    # given is printed as the expression reads: a 1 in front of a letter left out, a number below zero in brackets.
    for path, how in (("own/letters.html", "native"), ("letters.html", "sval")):
        attributes, errors, dom = open_page(f"{server}/{path}#key")
        assert errors == [], (path, errors)
        assert attributes.get("checked-with") == how and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", (path, attributes)
        key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
        typeset = [html.unescape(source) for source in re.findall(r'data-tex="([^"]*)"', key)]
        # Each answer is typeset as the pack states it, and what a gap gives as the engine writes it.
        for answer in (r"36\pi r^3", r"9\sqrt{3}s^2", r"x^2 + 4\sqrt{3}x + 12", r"\frac{C^2}{4\pi}", r"\frac{1}{2}rs", r"\frac{3r}{2}", "x_2 = 2M - x_1",
                       r"2\pi r(r + h)", r"\frac{5\sqrt{2}}{\sqrt{\pi}}", r"(x^2 + \sqrt{6}x + 3)(x^2 - \sqrt{6}x + 3)",
                       r"4\pi r^3", r"\frac{3\sqrt{3}}{2}s^2", "x^2 + 12", r"\frac{C^2}{2\pi}", r"\frac{1}{2}r^2s", r"\frac{3\pi}{2}r", r"x_2 = \frac{1}{2}M - x_1"):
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


def test_answers_that_are_not_polynomials_are_confirmed_and_printed_wherever_the_page_runs_its_checks(server):
    # A trigonometric expression, a sine model, derivatives, a limit, an exact area, an antiderivative, a root of
    # letters, a formula solved for a squared letter, growth and the time to double, a geometric sequence and its sum,
    # |x|, an inverse, fraction powers, and an integral and a sum left as written: the same answers where the page
    # runs the checks itself and where the interpreter does.
    for path, how in (("own/functions.html", "native"), ("functions.html", "sval")):
        attributes, errors, dom = open_page(f"{server}/{path}#key")
        assert errors == [], (path, errors)
        assert attributes.get("checked-with") == how and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", (path, attributes)
        key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
        typeset = [html.unescape(source) for source in re.findall(r'data-tex="([^"]*)"', key)]
        # Each answer is typeset as the pack states it, and what a gap gives as the engine writes it.
        for answer in (r"\cot x", r"d = 2\sin\left(\frac{\pi t}{6}\right) + 7", r"r = 8\sin\theta", r"3x^2\ln x + x^2", r"20\cos 4x", r"\frac{\sqrt{7}}{14}", r"3\ln 3",
                       r"x\sin x + \cos x + C", r"5x^2\sqrt{2x}", r"r = \sqrt{\frac{V}{\pi h}}", "N = 800(1.05)^t", r"t = \frac{\ln 2}{\ln 1.05}", r"a_n = 4 \cdot 5^{n-1}", r"3 \cdot 2^n - 3",
                       "y = -2|x + 3| + 5", r"f^{-1}(x) = \sqrt{x - 6} + 2", "x^2", r"\frac{4}{\sqrt{x}}", r"\int_2^5 x^3\,dx", r"\sum_{i=1}^{n} (3i + 1)",
                       r"\tan x", r"d = 2\sin\left(\frac{\pi t}{12}\right) + 7", r"r = 8\cos\theta", r"5\cos 4x", r"\frac{\sqrt{7}}{7}", r"\frac{1}{2}x^2\sin x", r"25x^2\sqrt{2x}", r"r = \frac{V}{\pi h}",
                       r"N = 800 \cdot 0.05^{t}", r"a_n = 4 \cdot 5^{n}", r"3 \cdot 2^{n - 1}", "y = 5 - 2|x - 3|", r"f^{-1}(x) = \sqrt{x} - 4", r"\sqrt[9]{x^5}", r"4\sqrt{x}", r"\int_{0}^{3} x^3\,dx",
                       r"\sum_{i=1}^{n} \left(3i + 4\right)"):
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


def test_checks_written_the_plain_way_are_confirmed_with_nothing_to_look_at_wherever_the_page_runs_them(server):
    for path, how in (("own/stated.html", "native"), ("stated.html", "sval")):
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
        typeset = [html.unescape(source) for source in re.findall(r'data-tex="([^"]*)"', key)]
        for answer in (r"\frac{7}{12}", r"7\frac{1}{2}", r"\frac{3}{4}", r"\frac{1}{2}", "x^3 + 3x^2 + 3x + 1", "a^2 + 5a + 4", "a^2 + 3a + 1"):
            assert answer in typeset, (path, answer, typeset)
        assert "The gap gives: $55.00" in text and "merror" not in key and "data-mjx-error" not in key, path
    # Number words a pack gives for its own language are read where the page runs the checks, both ways.
    for folder, how in (("own/", "native"), ("", "sval")):
        attributes, errors, dom = open_page(f"{server}/{folder}mangoes.html#checks")
        assert errors == [] and attributes.get("checked-with") == how and attributes.get("checks") == "ok", (folder, errors, attributes)
        attributes, errors, dom = open_page(f"{server}/{folder}unsaid.html#checks")
        assert errors == [] and attributes.get("checked-with") == how and attributes.get("checks") == "look", (folder, errors, attributes)
        assert "check uses 3, 5, which the problem does not state" in dom.split('id="kit-checks"')[1].split("</ul>")[0], folder


def test_answers_with_a_structure_are_confirmed_and_printed_wherever_the_page_runs_its_checks(server):
    # A point, a set, an inequality, an equation, a time, a matrix and the rest: each check builds the answer as what
    # it is, and the same answers come out where the page runs the checks itself and where the interpreter does.
    for path, how in (("own/answers.html", "native"), ("answers.html", "sval")):
        attributes, errors, dom = open_page(f"{server}/{path}#key")
        assert errors == [], (path, errors)
        assert attributes.get("checked-with") == how and attributes.get("checks") == "ok" and attributes.get("typeset") == "done", (path, attributes)
        key = dom.split('id="kit-key"')[1].split('id="kit-panel-checks"')[0]
        typeset = [html.unescape(source) for source in re.findall(r'data-tex="([^"]*)"', key)]
        # What is stated as math is typeset as the pack states it, and so is what each gap gives.
        for answer in (r"\left(\frac{1}{2}, 4\right)", r"\{1, 2, 4, 5, 8\}", r"x \ge \frac{7}{2}", r"(-\infty, -3) \cup (3, \infty)", "y = 2x - 3",
                       r"2^3 \times 3 \times 7", r"8.4 \times 10^{7}", r"0.\overline{45}", r"\begin{bmatrix} 5 & 1 \\ 4 & 6 \end{bmatrix}",
                       r"\lnot q \to \lnot p", r"(5, 6)", r"\{2\}", r"x \le \frac{7}{2}", r"y = \frac{5}{4}x - \frac{9}{4}", r"4.21 \times 10^{4}", r"q \to p"):
            assert answer in typeset, (path, answer, typeset)
        assert "merror" not in key and "data-mjx-error" not in key, path
        # What is stated in words is printed as it is written.
        words = printed(key)
        for answer in ("Answer: {HH, HT, TH, TT}", "Answer: 7 × n = 56", "The gap gives: 7 + n = 56", "Answer: 5,000 + 60 + 2", "Answer: 2:05 p.m.",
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


def test_an_open_problem_passes_the_checks_as_open_and_the_key_says_what_to_look_for(server):
    attributes, errors, dom = open_page(f"{server}/pictures.html#checks")
    assert errors == [], errors
    assert attributes.get("checks") == "ok", attributes
    assert re.search(r"<b>open</b> · always open: no answer to check, the teacher reads the response</li>", dom), re.findall(r"<b>open</b>[^<]*", dom)
    # A check can read its problem's picture, here under an artifact's rules, where the interpreter runs it.
    assert attributes.get("checked-with") == "sval" and "<b>counted</b> · direct confirmed<" in dom, re.findall(r"<b>counted</b>[^<]*", dom)
    assert "What to look for / Qué buscar" in dom and "No program can check this one." in dom
    assert dom.count('<span class="fill"></span>.</li>') == 8   # two blanks, in two languages, on the worksheet and on the key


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
    # A standard from outside Florida's benchmarks is named at the foot of each page.
    assert pages.count('<footer class="foot"><span>V.A.3</span>') == 2
    assert re.search(r'<div id="kit-worksheet"[^>]*></div>', dom), "nothing is drawn where a worksheet would be"
