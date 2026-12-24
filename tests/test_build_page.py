"""A pack and its lesson become one HTML page that needs nothing installed."""
import json
import re
import subprocess
import sys
from pathlib import Path

import pytest

import build_page
import pack_file

SCRIPT = Path(build_page.__file__)

PACK = '''
grade = 6
format_version = 2
standard = [{ code = "6.RP.A.2", from = "Synthetic Ratios Fixture", text = "Understand unit rate." }]
theme = "football"
[title]
en = "Game plan"
es = "Plan de juego"
[example]
answer = "10"
check = "F(15, 3) * 2"
[example.text]
en = "2 passing plays for every 3 running plays. How many with 15 running plays?"
es = "2 de pase por cada 3 de carrera. ¿Cuántas con 15 de carrera?"
[example.steps]
en = ["15 is 5 sets of 3.", "5 sets of 2 is 10."]
es = ["15 son 5 grupos de 3.", "5 grupos de 2 son 10."]
[[problem]]
id = "p1"
level = "practice"
form = "direct"
answer = "15"
check = "F(20, 4) * 3"
[problem.text]
en = 'With 20 running plays, how many passing plays? \\(\\frac{3}{4} = \\frac{p}{20}\\) </script>'
es = "Con 20 jugadas de carrera, ¿cuántas de pase?"
[problem.hints]
en = ["A.", "B.", "C."]
es = ["A.", "B.", "C."]
[problem.solution]
en = ["20 is 5 sets of 4.", "5 sets of 3 is {}."]
es = ["20 son 5 grupos de 4.", "5 grupos de 3 son {}."]
[problem.work]
en = "Make a ratio table."
es = "Haz una tabla de razones."
'''
LESSON = '''export const checked = {
  values: { three: "3/4" },
  facts: [["3/4 == 15/20", "3/4 = 15/20"]],
};

export default async function lesson(k, M) {
  const eq = await k.tex(k.values.three.latex);
  await k.show(eq);
  await k.say("Three quarters.", "Tres cuartos.");
}
'''


PACK_FL = PACK.replace(
    'standard = [{ code = "6.RP.A.2", from = "Synthetic Ratios Fixture", text = "Understand unit rate." }]',
    'cite = { "us-fl.best-math-2025" = ["MA.6.AR.3.3"] }',
)


def page_of(html):
    """What a page carries, drawn when it was built: each tab in each language, its theme, its words. A long picture
    is carried once, and put back here wherever a tab shows it, as the page puts it back."""
    def carried(name):
        return re.search(rf'<script type="application/json" id="{name}">(.*?)</script>', html, re.S).group(1).replace("<\\/", "</")
    images = json.loads(carried("kit-images"))
    return json.loads(re.sub(r"@kit-image:(\d+)@", lambda found: images[int(found.group(1))], carried("kit-page")))


def pack_in(html):
    """The pack a page carries: only a page with a box to answer on screen does, to read each answer against."""
    found = re.search(r'<script type="application/json" id="kit-pack">(.*?)</script>', html, re.S)
    return json.loads(found.group(1).replace("<\\/", "</")) if found else None


@pytest.fixture
def files(tmp_path):
    (tmp_path / "pack.toml").write_text(PACK, encoding="utf-8")
    (tmp_path / "lesson.js").write_text(LESSON, encoding="utf-8")
    return tmp_path


def test_a_lesson_page_carries_what_its_build_worked_out_and_none_of_the_engine(files):
    # The build checks every answer and draws each tab in each language: the key holds the checked answer.
    html = build_page.build(files / "pack.toml", files / "lesson.js")
    page = page_of(html)
    assert page["status"] in ("ok", "look") and sorted(page["modes"]) == ["en"]
    assert page["tabs"] == ["lesson", "worksheet", "key", "checks"]
    assert '<span class="checked">15</span>' in page["modes"]["en"]["key"] or ">15<" in page["modes"]["en"]["key"]
    # The lesson's math was worked out by the Rust engine as the page was built, and every text it shows was read: the
    # page carries what came out, and plays the lesson with no engine.
    assert page["values"] == {"three": {"text": "3/4", "latex": "\\frac{3}{4}", "number": 0.75}}
    assert page["facts"] == ["3/4 = 15/20"]
    # The page is in English: the build reads the texts it shows, and the lesson's Spanish is never shown.
    assert sorted(page["read"]) == ["Three quarters.", "\\frac{3}{4}"]
    for part in ("KitLesson", "window.KIT_LESSON = async function lesson(k, M)", "const checked = {"):
        assert part in html
    assert not re.search(r"^\s*export\b", html, re.M), "a page is plain scripts: the lesson exports nothing"
    for part in ('id="kit-core"', "root.KitCore", "root.KitPages = api", "root.KitFigures = api", "root.KitThemes = api",
                 "root.KitView = api", "KitChecks.run", 'id="kit-interpreter"'):
        assert part not in html
    assert pack_in(html) is None, "the pack stays with the build"


@pytest.mark.parametrize(("change", "refused"), [
    # Something untrue on the stage, in LaTeX or in words.
    (lambda lesson: lesson.replace("k.values.three.latex", '"\\\\frac{3}{4} = \\\\frac{4}{3}"'), r'k.tex "\\frac\{3\}\{4\} = \\frac\{4\}\{3\}" shows 3/4 = 4/3, and 3/4 is not 4/3'),
    (lambda lesson: lesson.replace('"Three quarters."', '"Three quarters: 3/4 = 0.7."'), r"k.say \"Three quarters: 3/4 = 0.7.\" shows 3/4 = 0.7"),
    # A fact that is not true, a value that cannot be worked out, a value that is a fact, a name not declared.
    (lambda lesson: lesson.replace('"3/4 == 15/20"', '"3/4 == 16/20"'), r'the fact "3/4 = 15/20" is not true: 3/4 == 16/20 is false'),
    (lambda lesson: lesson.replace('three: "3/4"', 'three: "3/0"'), r"checked.values.three: 3/0 could not be worked out"),
    (lambda lesson: lesson.replace('three: "3/4"', 'three: "3/4 == 3/4"'), r"is true or false. Put it in checked.facts"),
    (lambda lesson: lesson.replace("k.values.three.latex", "k.values.four.latex"), r"k.values has no four: declare it in checked.values"),
    # A text made from where a shape landed, which the build cannot know.
    (lambda lesson: lesson.replace('"Three quarters."', '"It is " + eq.width + " wide."'), r"made from the picture as it plays"),
])
def test_a_lesson_whose_math_is_wrong_or_unread_makes_no_page(files, change, refused):
    (files / "lesson.js").write_text(change(LESSON), encoding="utf-8")
    with pytest.raises(pack_file.PackError, match=r"(?s)The lesson would show something untrue.*" + refused):
        build_page.build(files / "pack.toml", files / "lesson.js")


@pytest.mark.parametrize("use", ['k.confirm(true, "yes");', "const half = k.F(1, 2);", "const { F } = k;", "const half = F(1, 2);",
                                 'k.value(3, "decimal");', "export const other = 1;"])
def test_a_lesson_that_would_work_math_out_as_it_plays_is_refused(files, use):
    (files / "lesson.js").write_text(LESSON.replace("  const eq =", f"  {use}\n  const eq =") if "export" not in use else use + "\n" + LESSON,
                                     encoding="utf-8")
    refused = "exports its function and its checked" if "export" in use else "works math out as it plays.*export const checked"
    with pytest.raises(pack_file.PackError, match=refused):
        build_page.build(files / "pack.toml", files / "lesson.js")


def test_a_lesson_may_name_f_in_its_words(files):
    # F( in a string is a word, not a call: a lesson about functions can write F(x).
    (files / "lesson.js").write_text(LESSON.replace('"Three quarters.", "Tres cuartos."', '"Call it F(x).", `Llámala ${"F"}(x).`'), encoding="utf-8")
    assert "Call it F(x)." in page_of(build_page.build(files / "pack.toml", files / "lesson.js"))["read"]


def test_a_page_with_nothing_to_work_out_as_it_runs_carries_none_of_the_engine(files):
    # Its answers were checked, and its tabs drawn, when it was built: it needs no engine, no interpreter and no
    # Rust engine to show them.
    html = build_page.build(files / "pack.toml")
    for part in ('id="kit-core"', "root.KitCore", 'id="kit-interpreter"', 'id="math-engine-wasm"', "root.KitPages = api", "KitChecks"):
        assert part not in html
    assert page_of(html)["status"] in ("ok", "look")
    assert len(html.encode("utf-8")) < 200_000, "a page with no lesson stays small"


def test_text_that_looks_like_a_closing_script_tag_cannot_break_the_page(files):
    html = build_page.build(files / "pack.toml", files / "lesson.js")
    assert html.count("</script>") == html.count("<script")


def test_a_page_whose_answer_is_not_confirmed_says_so_and_hides_its_sheets(files):
    (files / "wrong.toml").write_text(PACK.replace('answer = "15"', 'answer = "16"'), encoding="utf-8")
    page = page_of(build_page.build(files / "wrong.toml"))
    assert page["status"] == "failed"
    for kind in ("worksheet", "key"):
        assert page["modes"]["en"][kind] == '<p class="kit-bad">Some answers were not confirmed. The worksheet and key are hidden until they are fixed.</p>'
    assert "The pack states 16" in page["modes"]["en"]["checks"]


def test_the_page_loads_scripts_only_from_jsdelivr(files):
    html = build_page.build(files / "pack.toml", files / "lesson.js")
    addresses = set(re.findall(r"https://[^\s\"'`)<>]+", html))
    allowed = (
        "https://cdn.jsdelivr.net/npm/",
        "https://fonts.googleapis.com",
        "https://fonts.gstatic.com",
        "https://cpalmsmediaprod.blob.core.windows.net/uploads/docs/standards/best/ma/",
        "https://cdn.fldoe.org/core/fileparse.php/20573/urlt/",
    )
    assert any(a.startswith("https://cdn.jsdelivr.net/npm/manim-web@") for a in addresses)
    assert all(a.startswith(allowed) for a in addresses), sorted(a for a in addresses if not a.startswith(allowed))


def test_a_full_page_and_an_artifact_page(files):
    full = build_page.build(files / "pack.toml", files / "lesson.js")
    part = build_page.build(files / "pack.toml", files / "lesson.js", fragment=True)
    assert full.startswith("<!doctype html>") and "<body" in full
    assert not re.search(r"<!doctype|<html[\s>]|<head[\s>]|<body[\s>]", part, re.I)
    assert part.startswith("<title>Game plan")


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_page_is_titled_in_the_language_it_opens_in(files):
    """So a tab, and a PDF printed from the page, are named in the page's language."""
    import html as markup
    from test_pack_file import three_languages
    (files / "three.toml").write_text(three_languages('langs = ["en", "es"]\n' + PACK_FL), encoding="utf-8")
    titles = pack_file.load(files / "three.toml")["title"]
    assert titles["es"] != titles["en"]
    assert f"<title>{markup.escape(titles['es'])}</title>" in build_page.build(files / "three.toml", lang="es")
    assert f"<title>{markup.escape(titles['en'])}</title>" in build_page.build(files / "three.toml", lang="both")


def test_a_pack_without_a_lesson_still_makes_a_page(files):
    html = build_page.build(files / "pack.toml", None)
    assert "window.KIT_LESSON = async function" not in html and 'id="kit-page"' in html


def test_a_lesson_must_be_one_default_function(files):
    (files / "lesson.js").write_text("const x = 1;\n", encoding="utf-8")
    with pytest.raises(pack_file.PackError, match="export default async function"):
        build_page.build(files / "pack.toml", files / "lesson.js")


def test_command_line_writes_the_page(files):
    out = files / "out" / "page.html"
    done = subprocess.run([sys.executable, str(SCRIPT), str(files / "pack.toml"), "--lesson", str(files / "lesson.js"),
                           "--out", str(out)], capture_output=True, text=True)
    assert done.returncode == 0, done.stdout + done.stderr
    assert out.read_text(encoding="utf-8").startswith("<!doctype html>")


def test_command_line_exits_1_and_writes_nothing_for_a_broken_pack(files):
    (files / "pack.toml").write_text(PACK.replace('check = "F(20, 4) * 3"\n', ""), encoding="utf-8")
    out = files / "page.html"
    done = subprocess.run([sys.executable, str(SCRIPT), str(files / "pack.toml"), "--out", str(out)], capture_output=True, text=True)
    assert done.returncode == 1 and "check" in done.stdout
    assert not out.exists()


STORY = '''export const checked = {
  values: { half: "1/2" },
  facts: [["1/2 + 1/3 == 5/6", "1/2 + 1/3 = 5/6"]],
};

export default function story(S) {
  const width = 400 * S.values.half.number;
  return {
    beats: [{ dur: 3, en: "Half and a third.", es: "Un medio y un tercio." }],
    camera: [[0, 640, 360, 1]],
    math: { half: ["\\\\frac{1}{2}", "#1F8A7A"] },
    draw(g, t, a) { g.fillStyle = "#FBE3B6"; g.fillRect(0, 0, width, 720); S.math(g, "half", 600, 360, 80); },
  };
}
'''


def test_a_story_lesson_plays_on_the_story_stage(files):
    (files / "story.js").write_text(STORY, encoding="utf-8")
    html = build_page.build(files / "pack.toml", story_path=files / "story.js")
    assert "window.KIT_STORY = function story(S)" in html and "KitStage" in html
    assert "window.KIT_LESSON = async function" not in html
    # Its math was worked out and read as the page was built, and the page plays it with none of the engine.
    page = page_of(html)
    assert page["values"]["half"]["number"] == 0.5 and page["facts"] == ["1/2 + 1/3 = 5/6"]
    assert sorted(page["read"]) == ["Half and a third.", "\\frac{1}{2}"]
    assert 'id="kit-core"' not in html and "root.KitCore" not in html


@pytest.mark.parametrize(("change", "refused"), [
    (lambda story: story.replace('"1/2 + 1/3 == 5/6"', '"1/2 + 1/3 == 2/5"'), r'the fact "1/2 \+ 1/3 = 5/6" is not true'),
    (lambda story: story.replace('en: "Half and a third."', 'en: "Half and a third: 1/2 + 1/3 = 2/5."'), r"step 1 \(en\) says 1/2 \+ 1/3 = 2/5"),
    (lambda story: story.replace('"\\\\frac{1}{2}"', '"\\\\frac{1}{2} = 0.6"'), r"math half shows 1/2 = 0.6"),
    (lambda story: story.replace("S.values.half.number", "S.values.third.number"), r"S.values has no third"),
])
def test_a_story_whose_math_is_wrong_makes_no_page(files, change, refused):
    (files / "story.js").write_text(change(STORY), encoding="utf-8")
    with pytest.raises(pack_file.PackError, match=r"(?s)The story would show something untrue.*" + refused):
        build_page.build(files / "pack.toml", story_path=files / "story.js")


def test_a_story_that_would_work_math_out_as_it_plays_is_refused(files):
    (files / "story.js").write_text(STORY.replace("  const width =", '  S.confirm(S.F(1, 2).eq(S.F(2, 4)), "1/2 = 2/4");\n  const width ='), encoding="utf-8")
    with pytest.raises(pack_file.PackError, match=r"story.js works math out as it plays \(S.F, S.confirm\)"):
        build_page.build(files / "pack.toml", story_path=files / "story.js")


def test_a_story_must_be_one_default_function(files):
    (files / "story.js").write_text("const x = 1;\n", encoding="utf-8")
    with pytest.raises(pack_file.PackError, match="export default function story"):
        build_page.build(files / "pack.toml", story_path=files / "story.js")


def test_a_page_has_a_lesson_or_a_story_not_both(files):
    (files / "story.js").write_text(STORY, encoding="utf-8")
    with pytest.raises(pack_file.PackError, match="one or the other"):
        build_page.build(files / "pack.toml", files / "lesson.js", story_path=files / "story.js")


def test_command_line_builds_a_story_page(files):
    (files / "story.js").write_text(STORY, encoding="utf-8")
    out = files / "page.html"
    result = subprocess.run([sys.executable, str(SCRIPT), str(files / "pack.toml"), "--story", str(files / "story.js"), "--out", str(out)],
                            capture_output=True, text=True)
    assert result.returncode == 0, result.stdout + result.stderr
    assert "window.KIT_STORY" in out.read_text(encoding="utf-8")


def test_math_is_typeset_by_mathjax_loaded_from_jsdelivr(files):
    html = build_page.build(files / "pack.toml", None)
    assert "https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-svg-full.js" in html and "KitTypeset" in html


def test_a_story_page_does_not_need_manim_web_to_typeset(files):
    (files / "story.js").write_text(STORY, encoding="utf-8")
    html = build_page.build(files / "pack.toml", story_path=files / "story.js")
    stage = html[html.index("KitStage"):]
    assert "renderLatexToSVG" not in stage and "loadManim" not in stage


def test_the_page_has_a_place_for_activity_cards_and_for_pages_to_print(files):
    html = build_page.build(files / "pack.toml")
    assert 'id="kit-panel-activity" hidden><div id="kit-activity"></div>' in html
    assert 'id="kit-panel-materials" hidden><div id="kit-materials"></div>' in html


def test_the_page_inlines_banner_and_thing_image_stamps_as_data_uris(tmp_path):
    tiny_png = (
        b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
        b"\x08\x06\x00\x00\x00\x1f\x15\xc4\x89\x00\x00\x00\nIDATx\x9cc\x00\x01"
        b"\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
    )
    assets = tmp_path / "assets"
    assets.mkdir()
    (assets / "banner.png").write_bytes(tiny_png)
    (assets / "elf.png").write_bytes(tiny_png)
    pack_toml = '''
grade = "K"
sheet = "young"
langs = ["en"]
format_version = 2
standard = [{ code = "K.CC.A.1", from = "Synthetic Counting Fixture", text = "Count to 100." }]

[theme]
base = "classic"
banner = "assets/banner.png"

[title]
en = "Elf workshop"

[things.elf]
image = "assets/elf.png"

[[problem]]
id = "count"
answer = "3"
check = "figure.objects"
figure = { objects = 3, as = "elf" }
[problem.text]
en = "Count the elves."
'''
    pack_path = tmp_path / "pack.toml"
    pack_path.write_text(pack_toml, encoding="utf-8")
    html = build_page.build(pack_path)
    sheet = page_of(html)["modes"]["en"]["worksheet"]
    assert '<div class="banner"><img src="data:image/png;base64,' in sheet
    assert sheet.count("data:image/png;base64,") >= 4, "the banner and the three elves"
    check_script = SCRIPT.with_name("check_answers.mjs")
    done = subprocess.run(["node", str(check_script), str(pack_path)], capture_output=True, text=True)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "1 of 1 answers confirmed." in done.stdout


def test_the_sheets_print_on_the_printers_paper_unless_the_pack_or_the_build_names_one(files):
    def carried(html):
        found = re.search(r"@page \{ size: (\S+); ", page_of(html)["theme"]["css"])
        return found.group(1) if found else None
    assert carried(build_page.build(files / "pack.toml")) is None
    assert carried(build_page.build(files / "pack.toml", paper="a4")) == "A4"
    (files / "a4.toml").write_text('paper = "a4"\n' + PACK, encoding="utf-8")
    assert carried(build_page.build(files / "a4.toml")) == "A4"
    assert carried(build_page.build(files / "a4.toml", paper="letter")) == "letter"
    with pytest.raises(build_page.PackError, match=r"--paper legal: the sheets print on letter or a4"):
        build_page.build(files / "pack.toml", paper="legal")
    (files / "legal.toml").write_text('paper = "legal"\n' + PACK, encoding="utf-8")
    with pytest.raises(build_page.PackError, match=r'paper is "letter" or "a4"'):
        build_page.build(files / "legal.toml")


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_page_shows_one_or_two_of_a_packs_languages_and_the_build_picks_which(files):
    from test_pack_file import three_languages
    (files / "three.toml").write_text(three_languages('langs = ["en", "es"]\n' + PACK_FL), encoding="utf-8")
    first_two = page_of(build_page.build(files / "three.toml"))
    assert first_two["langs"] == ["en", "es"] and first_two["order"] == ["en", "es", "ht"] and sorted(first_two["modes"]) == ["both", "en", "es"]
    creole = page_of(build_page.build(files / "three.toml", langs=["en", "ht"], lang="ht"))
    assert creole["langs"] == ["en", "ht"] and creole["opening"] == "ht" and sorted(creole["modes"]) == ["both", "en", "ht"]
    assert creole["modes"]["en"]["key"] == first_two["modes"]["en"]["key"], "one pack, so one key"
    assert page_of(build_page.build(files / "three.toml", langs=["ht"]))["langs"] == ["ht"]
    assert page_of(build_page.build(files / "pack.toml")).get("order") is None, "a page in all of the pack's languages needs no order"
    for wrong in (["en", "pt"], ["en", "es", "ht"], ["en", "en"]):
        with pytest.raises(build_page.PackError, match=r"a page shows one or two of the pack's languages, which are en, es, ht"):
            build_page.build(files / "three.toml", langs=wrong)
    with pytest.raises(build_page.PackError, match=r"--lang es: the page is in en and ht"):
        build_page.build(files / "three.toml", langs=["en", "ht"], lang="es")
    # A lesson says each line in each of the pack's languages, in its order, wherever the page is in two of them.
    (files / "three.js").write_text(LESSON.replace('k.say("Three quarters.", "Tres cuartos.")', 'k.say("Three quarters.", "Tres cuartos.", "Twa ka.")'), encoding="utf-8")
    assert "Twa ka." in build_page.build(files / "three.toml", files / "three.js", langs=["en", "ht"])


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_page_is_one_version_of_a_pack_with_versions(tmp_path):
    fixture = Path(__file__).parent / "fixtures" / "versions_pack.toml"
    second = page_of(build_page.build(fixture, version="B"))["modes"]["en"]
    assert "13 rows of 8 seats" in second["worksheet"] and ">104<" in second["key"] and "Version B" in second["worksheet"]
    assert "Version A" in page_of(build_page.build(fixture))["modes"]["en"]["worksheet"]
    with pytest.raises(build_page.PackError, match=r"--version E"):
        build_page.build(fixture, version="E")


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_page_for_students_carries_its_worksheet_drawn_and_none_of_its_answers(tmp_path):
    fixture = Path(__file__).parent / "fixtures" / "versions_pack.toml"
    html = build_page.build(fixture, students=True)
    drawn = page_of(html)
    assert drawn["status"] == "drawn" and drawn["tabs"] == ["worksheet"] and sorted(drawn["modes"]) == ["both", "en", "es"]
    assert pack_in(html) is None and "results" not in drawn and 'id="kit-core"' not in html
    assert all("key" not in mode and "checks" not in mode for mode in drawn["modes"].values())
    assert "A hall has 12 rows of 7 seats" in drawn["modes"]["en"]["worksheet"] and "Una sala tiene 12 filas" in drawn["modes"]["both"]["worksheet"]
    assert ">84<" not in json.dumps(drawn), "no answer on the page"
    assert "13 rows of 8 seats" in page_of(build_page.build(fixture, students=True, version="B"))["modes"]["en"]["worksheet"]
    # A pack with an answer not confirmed makes no page for students.
    (tmp_path / "wrong.toml").write_text(fixture.read_text(encoding="utf-8").replace('answer = "84"', 'answer = "85"'), encoding="utf-8")
    with pytest.raises(build_page.PackError, match=r"A page for students is built from a pack whose every answer is confirmed.*hall: The pack states 85"):
        build_page.build(tmp_path / "wrong.toml", students=True)


@pytest.mark.data("standards:us-fl.best-math-2025")
@pytest.mark.answer_box
def test_a_page_to_answer_on_screen_carries_the_pack_and_the_engine_that_reads_it():
    # On screen, the whole pack and the minimal self-contained Rust/WASM grader (never web/core.js).
    fixture = Path(__file__).parent / "fixtures" / "versions_pack.toml"
    html = build_page.build(fixture, students=True, on_screen=True)
    typed = pack_in(html)
    assert typed["on_screen"] is True and typed["problem"][0]["answer"] == "84"
    assert 'id="kit-grader"' in html and 'id="kit-grader-wasm"' in html and 'id="kit-core"' not in html
    assert page_of(html)["hints"]["es"]["hall"][0] == "Cada fila tiene el mismo número de asientos."
    with pytest.raises(build_page.PackError, match=r"--on-screen is for a page for students"):
        build_page.build(fixture, on_screen=True)
    young = Path(__file__).parent.parent / "samples" / "counting-to-five" / "pack.toml"
    with pytest.raises(build_page.PackError, match=r"A young sheet is answered on paper"):
        build_page.build(young, students=True, on_screen=True)


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_build_supports_orientation_css_and_custom_book_layout_script(tmp_path):
    book_toml = '''
grade = "K"
sheet = "book"
langs = ["en"]
format_version = 2
standard = [{ code = "K.CC.A.1", from = "Synthetic Counting Fixture", text = "Count to 100." }]

[title]
en = "Custom Layout Book"

[[problem]]
id = "apples"
answer = "3"
check = "figure.objects"
figure = { objects = 3, as = "apple" }
text = { en = "Count the apples." }
'''
    pack_path = tmp_path / "pack.toml"
    pack_path.write_text(book_toml, encoding="utf-8")
    css_path = tmp_path / "custom.css"
    css_path.write_text(".kit-sheet.book .say { color: #333333; }\n", encoding="utf-8")
    layout_path = tmp_path / "custom_layout.js"
    layout_path.write_text(
        'export default function layout(book, kit) {\n'
        '  return { className: "custom-zine", css: ".custom-zine .say { font-style: italic; }",\n'
        '           pages: [kit.cover(), ...book.items.map((it) => kit.page(it.text + it.fitFigure(), "zine-page", { problemId: it.id }))] };\n'
        '}\n',
        encoding="utf-8",
    )
    html = build_page.build(pack_path, orientation="landscape", css_path=css_path, layout_path=layout_path)
    data = page_of(html)
    assert "size: letter landscape" in data["theme"]["css"] or "landscape" in data["theme"]["css"]
    assert "#333333" in data["theme"]["css"]
    # The book's own layout draws its pages when the page is built: the page carries what it drew, not the layout.
    assert "custom-zine" in data["modes"]["en"]["worksheet"] and "zine-page" in data["modes"]["en"]["worksheet"]
    assert "window.KIT_LAYOUT" not in html

    # So does a page for students.
    student_html = build_page.build(pack_path, orientation="landscape", layout_path=layout_path, students=True)
    sdata = page_of(student_html)
    assert sdata["status"] == "drawn" and "landscape" in sdata["theme"]["css"]
    assert "custom-zine" in sdata["modes"]["en"]["worksheet"] and "zine-page" in sdata["modes"]["en"]["worksheet"]
    assert "window.KIT_LAYOUT = function layout" not in student_html

    # Invalid CLI flags fail cleanly.
    with pytest.raises(build_page.PackError, match=r"--orientation sideways"):
        build_page.build(pack_path, orientation="sideways")
    regular = Path(__file__).parent / "fixtures" / "versions_pack.toml"
    with pytest.raises(build_page.PackError, match=r"--layout is for a book"):
        build_page.build(regular, layout_path=layout_path)


def test_story_script_inlines_local_images_and_rejects_escape_paths(files):
    tiny_png = (
        b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
        b"\x08\x06\x00\x00\x00\x1f\x15\xc4\x89\x00\x00\x00\nIDATx\x9cc\x00\x01"
        b"\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
    )
    assets = files / "assets"
    assets.mkdir()
    (assets / "bg.png").write_bytes(tiny_png)
    story_src = (
        'export default function story(S) {\n'
        '  return {\n'
        '    images: { bg: "assets/bg.png" },\n'
        '    beats: [{ dur: 4, en: "Look.", es: "Mira." }],\n'
        '    camera: [[0, 640, 360, 1]],\n'
        '    draw(g) { S.image(g, "bg", 0, 0, 1280, 720); }\n'
        '  };\n'
        '}\n'
    )
    (files / "story.js").write_text(story_src, encoding="utf-8")
    html = build_page.build(files / "pack.toml", story_path=files / "story.js")
    assert '"data:image/png;base64,' in html and "assets/bg.png" not in html

    (files / "bad_story.js").write_text(story_src.replace("assets/bg.png", "../outside.png"), encoding="utf-8")
    with pytest.raises(build_page.PackError, match=r"relative path inside"):
        build_page.build(files / "pack.toml", story_path=files / "bad_story.js")


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_page_says_the_language_it_opens_in(files):
    """Before its script runs, the document is in the language the page opens in, for a reader and a printer."""
    assert build_page.build(files / "pack.toml").startswith('<!doctype html>\n<html lang="en">')
    from test_pack_file import three_languages
    (files / "three.toml").write_text(three_languages('langs = ["en", "es"]\n' + PACK_FL), encoding="utf-8")
    assert build_page.build(files / "three.toml", lang="es").startswith('<!doctype html>\n<html lang="es">')
    assert build_page.build(files / "three.toml", lang="both").startswith('<!doctype html>\n<html lang="en">')
