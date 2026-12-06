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
benchmarks = ["MA.6.AR.3.3"]
theme = "football"
[title]
en = "Game plan"
es = "Plan de juego"
[example]
answer = "10"
check = "return F(15, 3).mul(2);"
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
check = "return F(20, 4).mul(3);"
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
LESSON = '''export default async function lesson(k, M) {
  const eq = await k.tex("\\\\frac{3}{4}");
  await k.show(eq);
  await k.say("Three quarters.", "Tres cuartos.");
}
'''


@pytest.fixture
def files(tmp_path):
    (tmp_path / "pack.toml").write_text(PACK, encoding="utf-8")
    (tmp_path / "lesson.js").write_text(LESSON, encoding="utf-8")
    return tmp_path


def test_the_page_carries_the_pack_and_the_kit(files):
    html = build_page.build(files / "pack.toml", files / "lesson.js")
    data = re.search(r'<script type="application/json" id="kit-pack">(.*?)</script>', html, re.S).group(1)
    assert json.loads(data.replace("<\\/", "</"))["problem"][0]["answer"] == "15"
    for part in ("KitCore", "KitThemes", "KitPages", "KitLesson", "window.KIT_LESSON = async function lesson(k, M)"):
        assert part in html


def test_the_page_can_draw_a_packs_pictures_before_it_builds_the_sheets(files):
    # web/pages.js draws a pack's pictures with web/figures.js, so the page must load that one first.
    html = build_page.build(files / "pack.toml", files / "lesson.js")
    assert "root.KitFigures = api" in html
    assert html.index("root.KitFigures = api") < html.index("root.KitPages = api")


def test_text_that_looks_like_a_closing_script_tag_cannot_break_the_page(files):
    html = build_page.build(files / "pack.toml", files / "lesson.js")
    assert html.count("</script>") == html.count("<script")


def test_the_page_loads_scripts_only_from_jsdelivr(files):
    html = build_page.build(files / "pack.toml", files / "lesson.js")
    addresses = set(re.findall(r"https://[^\s\"'`)<>]+", html))
    allowed = ("https://cdn.jsdelivr.net/npm/", "https://fonts.googleapis.com", "https://fonts.gstatic.com")
    assert any(a.startswith("https://cdn.jsdelivr.net/npm/manim-web@") for a in addresses)
    assert all(a.startswith(allowed) for a in addresses), sorted(a for a in addresses if not a.startswith(allowed))


def test_a_full_page_and_an_artifact_page(files):
    full = build_page.build(files / "pack.toml", files / "lesson.js")
    part = build_page.build(files / "pack.toml", files / "lesson.js", fragment=True)
    assert full.startswith("<!doctype html>") and "<body" in full
    assert not re.search(r"<!doctype|<html[\s>]|<head[\s>]|<body[\s>]", part, re.I)
    assert part.startswith("<title>Game plan")


def test_a_pack_without_a_lesson_still_makes_a_page(files):
    html = build_page.build(files / "pack.toml", None)
    assert "window.KIT_LESSON = async function" not in html and "KitPages" in html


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
    (files / "pack.toml").write_text(PACK.replace('check = "return F(20, 4).mul(3);"\n', ""), encoding="utf-8")
    out = files / "page.html"
    done = subprocess.run([sys.executable, str(SCRIPT), str(files / "pack.toml"), "--out", str(out)], capture_output=True, text=True)
    assert done.returncode == 1 and "check" in done.stdout
    assert not out.exists()


STORY = '''export default function story(S) {
  S.confirm(S.F(1, 2).add(S.F(1, 3)).eq(S.F(5, 6)), "1/2 + 1/3 = 5/6");
  return {
    beats: [{ dur: 3, en: "Half and a third.", es: "Un medio y un tercio." }],
    camera: [[0, 640, 360, 1]],
    math: { half: ["\\\\frac{1}{2}", "#1F8A7A"] },
    draw(g, t, a) { g.fillStyle = "#FBE3B6"; g.fillRect(0, 0, 1280, 720); S.math(g, "half", 600, 360, 80); },
  };
}
'''


def test_a_story_lesson_plays_on_the_story_stage(files):
    (files / "story.js").write_text(STORY, encoding="utf-8")
    html = build_page.build(files / "pack.toml", story_path=files / "story.js")
    assert "window.KIT_STORY = function story(S)" in html and "KitStage" in html
    assert "window.KIT_LESSON = async function" not in html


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
benchmarks = ["MA.K.NSO.1.1"]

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
check = "return figure.objects;"
figure = { objects = 3, as = "elf" }
[problem.text]
en = "Count the elves."
'''
    pack_path = tmp_path / "pack.toml"
    pack_path.write_text(pack_toml, encoding="utf-8")
    html = build_page.build(pack_path)
    data = json.loads(re.search(r'<script type="application/json" id="kit-pack">(.*?)</script>', html, re.S).group(1))
    assert data["theme"]["banner"].startswith("data:image/png;base64,")
    assert data["things"]["elf"]["image"].startswith("data:image/png;base64,")
    check_script = SCRIPT.with_name("check_answers.mjs")
    done = subprocess.run(["node", str(check_script), str(pack_path)], capture_output=True, text=True)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "1 of 1 answers confirmed." in done.stdout
