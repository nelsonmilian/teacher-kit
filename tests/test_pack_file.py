"""Before a page is built, the pack file itself is checked: everything a page needs is there and well formed."""
import pytest

import pack_file

GOOD = '''
benchmarks = ["MA.4.FR.2.2"]

[example]
answer = "1"
check = "return F(2, 5).add(F(3, 5));"
[example.text]
en = "Ana walked 2/5 of a mile, then 3/5 of a mile. How far in all?"
es = "Ana caminó 2/5 de milla y luego 3/5. ¿Cuánto en total?"
[example.steps]
en = ["Count the fifths: 2 + 3 = 5 fifths.", "5 fifths make one whole."]
es = ["Cuenta los quintos: 2 + 3 = 5 quintos.", "5 quintos forman un entero."]

[[problem]]
id = "p1"
level = "practice"
answer = "1 2/5"
check = "return F(3, 5).add(F(4, 5));"
[problem.text]
en = "Maya ran 3/5 of a mile and then 4/5 of a mile."
es = "Maya corrió 3/5 de milla y luego 4/5."
[problem.hints]
en = ["A.", "B.", "C."]
es = ["A.", "B.", "C."]
[problem.work]
en = "Draw both distances on one bar of fifths."
es = "Dibuja las dos distancias en una barra de quintos."
'''


def write(tmp_path, body):
    path = tmp_path / "pack.toml"
    path.write_text(body, encoding="utf-8")
    return path


def test_a_good_pack_loads(tmp_path):
    assert pack_file.load(write(tmp_path, GOOD))["problem"][0]["id"] == "p1"


@pytest.mark.parametrize("change, message", [
    (lambda s: s.replace('check = "return F(3, 5).add(F(4, 5));"\n', ""), "check"),
    (lambda s: s.replace('level = "practice"', 'level = "hard"'), "level"),
    (lambda s: s + s[s.index("[[problem]]"):], "p1"),
    (lambda s: s.replace('answer = "1 2/5"', "answer = 0.5"), "quotes"),
    (lambda s: s.replace('"MA.4.FR.2.2"', '"MA.6.AR.9.9"'), "MA.6.AR.9.9"),
    (lambda s: 'theme = "dinosaurs"\n' + s, "dinosaurs"),
    (lambda s: s.replace('es = "Maya corrió 3/5 de milla y luego 4/5."\n', ""), "es"),
    (lambda s: s.replace('en = ["A.", "B.", "C."]', 'en = ["A.", "B."]', 1), "three hints"),
    (lambda s: 'title = "no problems"\n', "no problems"),
    (lambda s: s.replace(s[s.index("[example]"):s.index("[[problem]]")], ""), "worked example"),
    (lambda s: s.replace('en = ["Count the fifths: 2 + 3 = 5 fifths.", "5 fifths make one whole."]', 'en = ["Just one step."]'), "two to five steps"),
    (lambda s: s.replace('es = "Dibuja las dos distancias en una barra de quintos."\n', ""), "work"),
])
def test_a_broken_pack_is_refused_with_a_reason(tmp_path, change, message):
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, change(GOOD)))


def test_latex_in_a_double_quoted_string_is_caught_before_it_is_silently_mangled(tmp_path):
    # In TOML "\frac" turns into a form-feed character followed by "rac". The kit says so instead of printing it.
    body = GOOD.replace('en = "Maya ran 3/5 of a mile and then 4/5 of a mile."', 'en = "Maya ran \\frac{3}{5} of a mile."')
    with pytest.raises(pack_file.PackError, match="single quotes"):
        pack_file.load(write(tmp_path, body))


def test_python_and_the_page_agree_on_the_themes():
    import json, subprocess
    from pathlib import Path
    script = "console.log(JSON.stringify(Object.keys(require('./web/themes.js').THEMES)))"
    root = Path(pack_file.__file__).resolve().parent.parent
    done = subprocess.run(["node", "-e", script], capture_output=True, text=True, cwd=root)
    if done.returncode != 0:
        pytest.skip("node is not installed")
    assert json.loads(done.stdout) == list(pack_file.THEMES)


CUSTOM = """
[theme]
base = "classic"
accent = "#8E3B5E"
font = "Baloo 2"
strip = "band"
emblem = '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="30" fill="#F7B6C8"/></svg>'
[theme.name]
en = "Baking"
es = "Repostería"
"""


def test_a_teachers_own_theme_is_accepted(tmp_path):
    assert pack_file.load(write(tmp_path, GOOD + CUSTOM))["theme"]["font"] == "Baloo 2"


@pytest.mark.parametrize("change, message", [
    (lambda s: s.replace('strip = "band"', 'strip = "lasers"'), "strip"),
    (lambda s: s.replace('font = "Baloo 2"', 'font = "Baloo<script>"'), "font"),
    (lambda s: s.replace('<circle cx="50" cy="50" r="30" fill="#F7B6C8"/>', "<script>alert(1)</script>"), "picture"),
    (lambda s: s.replace('accent = "#8E3B5E"', 'sparkle = "yes"'), "sparkle"),
])
def test_a_broken_theme_is_refused_with_a_reason(tmp_path, change, message):
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, GOOD + change(CUSTOM)))
