"""Before a page is built, the pack file itself is checked: everything a page needs is there and well formed."""
import re
from pathlib import Path

import pytest

import pack_file

GOOD = '''
benchmarks = ["MA.4.FR.2.2"]
langs = ["en", "es"]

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
form = "direct"
answer = "1 2/5"
check = "return F(3, 5).add(F(4, 5));"
[problem.text]
en = "Maya ran 3/5 of a mile and then 4/5 of a mile."
es = "Maya corrió 3/5 de milla y luego 4/5."
[problem.hints]
en = ["A.", "B.", "C."]
es = ["A.", "B.", "C."]
[problem.solution]
en = ["3 fifths and 4 fifths are 7 fifths.", "7 fifths is 1 whole and 2 fifths: {} miles."]
es = ["3 quintos y 4 quintos son 7 quintos.", "7 quintos es 1 entero y 2 quintos: {} millas."]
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



# ---------- languages: any language the students read, one or two of them ----------

def only_english(body):
    """GOOD with every Spanish line taken out and no langs line: English alone."""
    lines = [line for line in body.splitlines() if not line.startswith("es = ") and not line.startswith("langs = ")]
    return "\n".join(lines) + "\n"


HAITIAN = """
benchmarks = ["MA.4.FR.2.2"]
langs = ["ht"]

[words.ht]
language = "Kreyòl ayisyen"
worksheet = "Fèy egzèsis"
key = "Repons yo"
name = "Non"
date = "Dat"
answer = "Repons"
hint = "Endis"
gap = "Sa fèy sa a travay"
grade = "Kontni klas {}"
highSchool = "Kontni lekòl segondè"
benchmarks = "Referans B.E.S.T. Florid"
solution = "Yon fason pou rezoud li"
glance = "Repons yo an rezime"
example = "Men kijan"
showWork = "Montre travay ou:"
directions = "Montre travay ou nan griy ki anba chak pwoblèm."
confirmed = "Yon pwogram kalkile epi verifye chak repons lè paj la louvri."
practice = "Pratik"
stretch = "Yon ti pa anplis"
challenge = "Defi"
score = "Pwen"
theme = "Klasik"
trap = "Ak erè a"

[example]
answer = "1"
check = "return F(2, 5).add(F(3, 5));"
[example.text]
ht = "Ana mache 2/5 mil, apre sa 3/5 mil. Konbyen li mache antou?"
[example.steps]
ht = ["Konte senkyèm yo: 2 + 3 = 5 senkyèm.", "5 senkyèm fè yon antye."]

[[problem]]
id = "p1"
level = "practice"
form = "direct"
answer = "1 2/5"
check = "return F(3, 5).add(F(4, 5));"
[problem.text]
ht = "Maya kouri 3/5 mil, apre sa 4/5 mil."
[problem.hints]
ht = ["A.", "B.", "C."]
[problem.solution]
ht = ["3 senkyèm ak 4 senkyèm fè 7 senkyèm.", "7 senkyèm se {} mil."]
[problem.work]
ht = "Desine de distans yo sou yon sèl ba senkyèm."
"""


def test_a_pack_in_english_alone_loads_and_says_so():
    import tempfile
    with tempfile.TemporaryDirectory() as folder:
        pack = pack_file.load(write(__import__("pathlib").Path(folder), only_english(GOOD)))
    assert pack["langs"] == ["en"]


def test_a_pack_in_a_language_the_kit_does_not_ship_loads_with_its_words(tmp_path):
    assert pack_file.load(write(tmp_path, HAITIAN))["langs"] == ["ht"]


def test_a_pack_in_another_language_must_give_every_word_the_sheet_prints(tmp_path):
    with pytest.raises(pack_file.PackError, match=r"words\.ht.*showWork"):
        pack_file.load(write(tmp_path, HAITIAN.replace('showWork = "Montre travay ou:"\n', "")))
    with pytest.raises(pack_file.PackError, match=r"\[words\.ht\]"):
        pack_file.load(write(tmp_path, HAITIAN[:HAITIAN.index("[words.ht]")] + HAITIAN[HAITIAN.index("[example]"):]))


def test_the_grade_words_keep_a_place_for_the_number(tmp_path):
    with pytest.raises(pack_file.PackError, match=r"grade.*\{\}"):
        pack_file.load(write(tmp_path, HAITIAN.replace('"Kontni klas {}"', '"Kontni klas"')))


def test_two_languages_side_by_side_need_both_everywhere(tmp_path):
    body = GOOD.replace('es = "Maya corrió 3/5 de milla y luego 4/5."\n', "")
    with pytest.raises(pack_file.PackError, match=r"\bes\b"):
        pack_file.load(write(tmp_path, body))


@pytest.mark.parametrize("langs, message", [
    ('["en", "es", "ht"]', "one or two"),
    ('["english"]', "language code"),
    ('[]', "one or two"),
    ('["en", "en"]', "twice"),
])
def test_langs_is_one_or_two_language_codes(tmp_path, langs, message):
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, GOOD.replace('langs = ["en", "es"]', f"langs = {langs}")))


def test_a_teachers_theme_needs_a_name_only_in_the_packs_own_languages(tmp_path):
    body = only_english(GOOD) + CUSTOM.replace('es = "Repostería"\n', "")
    assert pack_file.load(write(tmp_path, body))["theme"]["name"] == {"en": "Baking"}


def test_a_pack_may_name_a_benchmark_from_kindergarten_to_grade_2(tmp_path):
    for code in ("MA.K.NSO.1.1", "MA.1.FR.1.1", "MA.2.GR.2.2"):
        assert pack_file.load(write(tmp_path, GOOD.replace('"MA.4.FR.2.2"', f'"{code}"')))["benchmarks"] == [code]
    with pytest.raises(pack_file.PackError, match="from kindergarten to high school: MA.K.NSO.9.9"):
        pack_file.load(write(tmp_path, GOOD.replace('"MA.4.FR.2.2"', '"MA.K.NSO.9.9"')))


def test_a_kindergarten_pack_in_another_language_gives_the_word_for_kindergarten(tmp_path):
    kinder = 'grade = "K"\n' + HAITIAN
    with pytest.raises(pack_file.PackError, match=r"words\.ht.*missing: kindergarten"):
        pack_file.load(write(tmp_path, kinder))
    body = kinder.replace('trap = "Ak erè a"\n', 'trap = "Ak erè a"\nkindergarten = "Kontni jadendanfan"\n')
    assert pack_file.load(write(tmp_path, body))["grade"] == "K"
    assert pack_file.load(write(tmp_path, "grade = 4\n" + HAITIAN))      # and no other grade needs it
    assert pack_file.is_kindergarten("K") and pack_file.is_kindergarten("k") and pack_file.is_kindergarten(0)
    assert not pack_file.is_kindergarten(1) and not pack_file.is_kindergarten(912) and not pack_file.is_kindergarten(None)


def test_python_and_the_page_agree_on_the_words_a_sheet_prints():
    import json
    import subprocess
    from pathlib import Path
    root = Path(pack_file.__file__).resolve().parent.parent
    script = ("require('./web/core.js'); require('./web/themes.js'); const P = require('./web/pages.js');"
              "console.log(JSON.stringify(Object.keys(P.WORDS.en).sort()))")
    done = subprocess.run(["node", "-e", script], cwd=root, capture_output=True, text=True, check=True)
    assert json.loads(done.stdout) == sorted(pack_file.WORDS + pack_file.WORDS_OPEN + pack_file.WORDS_KINDERGARTEN)


def test_a_teachers_theme_named_in_one_language_is_refused_for_a_two_language_pack(tmp_path):
    with pytest.raises(pack_file.PackError, match=r"name.*\bes\b"):
        pack_file.load(write(tmp_path, GOOD + CUSTOM.replace('es = "Repostería"\n', "")))
    with pytest.raises(pack_file.PackError, match=r"practice.*\bes\b"):
        pack_file.load(write(tmp_path, GOOD + CUSTOM + '[theme.levels.practice]\nen = "Mix"\n'))


# ---------- how many problems, of what forms, and whether they catch the gap ----------

TRAP = "return F(3 + 4, 5 + 5);"   # adds the denominators too: 3/5 + 4/5 = 7/10


def pack_of(*problems, focus=True):
    """An English pack with one problem per (level, form, trap) given, aimed at a gap when focus is True."""
    body = 'benchmarks = ["MA.4.FR.2.2"]\n'
    if focus:
        body += '[focus]\nen = "Adds the denominators as well as the numerators."\n'
    body += GOOD[GOOD.index("[example]"):GOOD.index("[[problem]]")]
    for number, (level, form, trap) in enumerate(problems, 1):
        body += (f'[[problem]]\nid = "p{number}"\nlevel = "{level}"\nform = "{form}"\nanswer = "1 2/5"\n'
                 'check = "return F(3, 5).add(F(4, 5));"\n' + (f'trap = "{trap}"\n' if trap else "") +
                 '[problem.text]\nen = "Maya ran 3/5 of a mile and then 4/5 of a mile."\n'
                 '[problem.hints]\nen = ["A.", "B.", "C."]\n[problem.solution]\nen = ["7 fifths is {} miles."]\n'
                 '[problem.work]\nen = "Draw both on one bar of fifths."\n')
    return only_english(body)


def test_a_pack_aimed_at_a_gap_with_every_level_and_two_traps_loads(tmp_path):
    body = pack_of(("practice", "direct", TRAP), ("stretch", "missing", TRAP), ("challenge", "always", None))
    pack = pack_file.load(write(tmp_path, body))
    assert [p.get("trap") for p in pack["problem"]] == [TRAP, TRAP, None]


def test_a_pack_aimed_at_a_gap_needs_two_problems_that_catch_it(tmp_path):
    body = pack_of(("practice", "direct", TRAP), ("stretch", "missing", None), ("challenge", "always", None))
    with pytest.raises(pack_file.PackError, match=r"at least two problems need a trap"):
        pack_file.load(write(tmp_path, body))


def test_a_pack_aimed_at_a_gap_needs_a_problem_at_every_level(tmp_path):
    body = pack_of(("practice", "direct", TRAP), ("practice", "missing", TRAP), ("challenge", "always", None))
    with pytest.raises(pack_file.PackError, match=r"no stretch problem"):
        pack_file.load(write(tmp_path, body))


def test_a_challenge_set_aims_at_no_gap_so_it_needs_no_trap_and_may_be_all_challenge(tmp_path):
    body = pack_of(("challenge", "backwards", None), ("challenge", "cases", None), ("challenge", "most", None), focus=False)
    assert len(pack_file.load(write(tmp_path, body))["problem"]) == 3


def test_every_problem_names_its_form(tmp_path):
    with pytest.raises(pack_file.PackError, match=r"Problem p1 has no form"):
        pack_file.load(write(tmp_path, GOOD.replace('form = "direct"\n', "")))


def test_a_form_the_kit_does_not_know_is_refused(tmp_path):
    with pytest.raises(pack_file.PackError, match=r"riddle.*direct"):
        pack_file.load(write(tmp_path, GOOD.replace('form = "direct"', 'form = "riddle"')))


def test_six_problems_need_at_least_three_different_forms(tmp_path):
    body = pack_of(("practice", "direct", TRAP), ("practice", "direct", TRAP), ("practice", "direct", None),
                   ("stretch", "missing", None), ("stretch", "missing", None), ("challenge", "missing", None))
    with pytest.raises(pack_file.PackError, match=r"only 2 forms.*at least 3"):
        pack_file.load(write(tmp_path, body))


def test_two_problems_need_two_different_forms(tmp_path):
    body = pack_of(("challenge", "cases", None), ("challenge", "cases", None), focus=False)
    with pytest.raises(pack_file.PackError, match=r"only 1 form.*at least 2"):
        pack_file.load(write(tmp_path, body))


def test_a_trap_is_code_that_works_out_the_wrong_answer(tmp_path):
    with pytest.raises(pack_file.PackError, match=r"p1.*trap"):
        pack_file.load(write(tmp_path, GOOD.replace('form = "direct"', 'form = "direct"\ntrap = 7')))


def test_the_pack_guide_explains_every_form():
    from pathlib import Path
    guide = (Path(pack_file.__file__).resolve().parent.parent / "reference" / "pack-format.md").read_text(encoding="utf-8")
    for form in pack_file.FORMS:
        assert f"`{form}`" in guide, form


# A problem may carry a picture of a box: the pack gives its measurements and the page draws it.
def with_box(figure):
    return GOOD.replace('answer = "1 2/5"\n', f'answer = "1 2/5"\nfigure = {figure}\n')


@pytest.mark.parametrize("figure", ['{ box = [4, 3, 2] }', '{ box = [4, 3, 2], fill = "full" }', '{ box = [4, 3, "?"], fill = "layer" }'])
def test_a_box_picture_is_accepted(tmp_path, figure):
    assert pack_file.load(write(tmp_path, with_box(figure)))["problem"][0]["figure"]["box"][:2] == [4, 3]


@pytest.mark.parametrize("figure, message", [
    ('{ box = [4, 3] }', "three"),
    ('{ box = [4, 3, 0] }', "three"),
    ('{ box = [4, 3, 21] }', "three"),
    ('{ box = [4, 3.5, 2] }', "three"),
    ('{ box = ["?", 3, 2] }', "three"),
    ('{ box = [4, 3, 2], fill = "water" }', "empty, layer or full"),
    ('{ box = [4, 3, "?"], fill = "full" }', "show the answer"),
    ('{ box = [4, 3, 2], colour = "red" }', "box and fill"),
])
def test_a_broken_box_picture_is_refused_with_a_reason(tmp_path, figure, message):
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, with_box(figure)))


def test_the_worked_examples_box_picture_is_checked_too(tmp_path):
    body = GOOD.replace('answer = "1"\n', 'answer = "1"\nfigure = { box = [4, 3] }\n')
    with pytest.raises(pack_file.PackError, match="The worked example.*three"):
        pack_file.load(write(tmp_path, body))


# Other pictures: a flat shape, a number line, a strip diagram, a shaded fraction and a table. Each is given by its
# numbers and drawn by the page, like the box.
STRIP = '{ strip = [{ name = "flour", parts = [[2, "2"], [2, "2"]], total = "4" }, { name = "eggs", parts = [[3, "3"], [3, "?"]] }] }'


@pytest.mark.parametrize("figure, kind", [
    ('{ shape = [[0, 0], [6, 0], [6, 2], [4, 2], [4, 5], [0, 5]], grid = true }', "shape"),
    ('{ shape = [[0, 0], [8, 0], [3, 4]], sides = ["8 cm", "", ""], dashed = [[3, 0, 3, 4, "4 cm"]] }', "shape"),
    ('{ shape = [[0, 0], [4.5, 0], [4.5, 3], [0, 3]], sides = [4.5, "?", "", ""] }', "shape"),
    ('{ line = [0, 2], step = "1/4", labels = [0, 1, 2], points = ["3/4", ["1 1/2", "A"]] }', "line"),
    ('{ line = [-5, 5] }', "line"),
    ('{ line = [0, 1], step = "0.1", labels = "all", hops = [["0.2", "0.5", "+0.3"], ["0.5", "0.4"]] }', "line"),
    (STRIP, "strip"),
    ('{ strip = [{ parts = [[12, "12"], [18, "?"]], total = "30" }] }', "strip"),
    ('{ shaded = "3/5" }', "shaded"),
    ('{ shaded = ["1/2", "2/4", "7/4"], as = "circle" }', "shaded"),
    ('{ shaded = "0/8" }', "shaded"),
    ('{ table = [["cups", 2, 4, "?"], ["eggs", 3, 6, 9]] }', "table"),
    ('{ table = [["x", "y"], [1, "3/4"], [2, "?"]], headers = "top" }', "table"),
])
def test_a_picture_of_each_other_kind_is_accepted(tmp_path, figure, kind):
    assert kind in pack_file.load(write(tmp_path, with_box(figure)))["problem"][0]["figure"]


@pytest.mark.parametrize("figure, message", [
    ('"a box"', "names one picture"),
    ('{ fill = "full" }', "names one picture"),
    ('{ box = [4, 3, 2], shaded = "1/2" }', "names one picture"),
    ('{ shape = [[0, 0], [6, 0]] }', "3 to 12 corners"),
    ('{ shape = [[0, 0], [3, 0], [6, 0]] }', "encloses nothing"),
    ('{ shape = [[0, 0], [30, 0], [0, 5]] }', "from 0 to 24"),
    ('{ shape = [[0, 0], [6.3, 0], [0, 5]] }', "whole numbers or halves"),
    ('{ shape = [[0, 0], [6, 0], [0, 5]], sides = ["6", "5"] }', "one label for each side"),
    ('{ shape = [[0, 0], [6, 0], [0, 5]], grid = "yes" }', "grid is true or false"),
    ('{ shape = [[0, 0], [6, 0], [0, 5]], dashed = [[0, 0, 3]] }', "dashed"),
    ('{ shape = [[0, 0], [6, 0], [0, 5]], colour = "red" }', "shape, grid, sides and dashed"),
    ('{ line = [2, 0] }', "the smaller number first"),
    ('{ line = [0, 1], step = "1/3", labels = ["1/2"] }', "is not on a tick"),
    ('{ line = [0, 100] }', "at most 40"),
    ('{ line = [0, 2], step = 0.25 }', "in quotes"),
    ('{ line = [0, 2], points = [3] }', "between 0 and 2"),
    ('{ line = [0, 2], hops = [[0, 0]] }', "hop"),
    ('{ strip = [] }', "one to three rows"),
    ('{ strip = [{ parts = [] }] }', "1 to 12 parts"),
    ('{ strip = [{ parts = [[0, "x"]] }] }', "more than 0"),
    ('{ strip = [{ parts = [[2, "2"]], colour = "red" }] }', "parts, name and total"),
    ('{ shaded = "3/0" }', "such as"),
    ('{ shaded = "30/5" }', "at most 4 wholes"),
    ('{ shaded = "3/5", as = "star" }', "bar or circle"),
    ('{ table = [["x", 1]] }', "2 to 6 rows"),
    ('{ table = [["x", 1], ["y", 2, 3]] }', "the same number of cells"),
    ('{ table = [["x", 1], ["y", 2]], headers = "bottom" }', "left or top"),
    ('{ shape = [[0, 0], [6, 0], [0, 5]], sides = ["a label far too long", "", ""] }', "12 characters"),
])
def test_a_broken_picture_of_any_kind_is_refused_with_a_reason(tmp_path, figure, message):
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, with_box(figure)))


# Words on a picture can be given in each of the pack's languages, so a two-language pack is not left with one.
@pytest.mark.parametrize("figure", [
    '{ table = [[{ en = "cups", es = "tazas" }, 2, 4], [{ en = "eggs", es = "huevos" }, 3, "?"]] }',
    '{ shape = [[0, 0], [6, 0], [0, 4]], sides = [{ en = "6 feet", es = "6 pies" }, "", ""] }',
    '{ strip = [{ name = { en = "flour", es = "harina" }, parts = [[2, "2"]], total = { en = "2 cups", es = "2 tazas" } }] }',
    '{ line = [0, 2], points = [[1, { en = "home", es = "casa" }]], hops = [[0, 1, { en = "1 mile", es = "1 milla" }]] }',
])
def test_a_label_on_a_picture_can_be_given_in_each_of_the_packs_languages(tmp_path, figure):
    assert pack_file.load(write(tmp_path, with_box(figure)))["problem"][0]["figure"]


@pytest.mark.parametrize("figure, message", [
    ('{ table = [[{ en = "cups" }, 2, 4], ["y", 3, "?"]] }', r"in each of the pack's languages.*\bes\b"),
    ('{ table = [[{ en = "cups", es = 7 }, 2, 4], ["y", 3, "?"]] }', r"in each of the pack's languages.*\bes\b"),
    ('{ shape = [[0, 0], [6, 0], [0, 4]], sides = [{ en = "6 feet", es = "seis pies de largo" }, "", ""] }', "12 characters"),
])
def test_a_label_missing_one_of_the_packs_languages_is_refused(tmp_path, figure, message):
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, with_box(figure)))


def pictures_in_the_guide():
    guide = (Path(pack_file.__file__).resolve().parent.parent / "reference" / "pack-format.md").read_text(encoding="utf-8")
    section = guide.split("\n## Pictures\n", 1)[1].split("\n## ", 1)[0]
    return section, re.findall(r"^figure = (\{.*\})(?:\s+#.*)?$", section, re.M)


def test_every_picture_the_guide_shows_is_one_the_kit_accepts_and_the_guide_shows_every_kind(tmp_path):
    section, shown = pictures_in_the_guide()
    assert len(shown) >= 12, shown
    kinds = set()
    for figure in shown:
        kinds.update(pack_file.load(write(tmp_path, with_box(figure)))["problem"][0]["figure"])
    assert set(pack_file.PICTURES) <= kinds, set(pack_file.PICTURES) - kinds
    for kind, settings in pack_file.PICTURES.items():
        for setting in settings:
            assert f"`{setting}`" in section or f"{setting} = " in section, f"the guide does not show {setting} of a {kind} picture"


def test_python_and_the_page_agree_on_the_pictures_a_pack_can_ask_for():
    import json
    import subprocess
    root = Path(pack_file.__file__).resolve().parent.parent
    script = "require('./web/core.js'); console.log(JSON.stringify(require('./web/figures.js').KINDS))"
    done = subprocess.run(["node", "-e", script], cwd=root, capture_output=True, text=True, check=True)
    assert ["box"] + json.loads(done.stdout) == list(pack_file.PICTURES)


# ---------- problems with no single answer, a sheet with no worked example, and a solution shown to study ----------

# An open problem asks for an explanation, a drawing or an example of the student's own. No program can work its
# answer out, so it has none: the key says what to look for, and the teacher reads the response.
OPEN = """
[[problem]]
id = "p2"
level = "stretch"
form = "always"
open = true
[problem.text]
en = "Is the sum of two fractions always more than each of them? Explain how you know."
es = "¿La suma de dos fracciones siempre es mayor que cada una? Explica cómo lo sabes."
[problem.look_for]
en = ["Tries more than one pair of fractions.", "Says that adding an amount more than zero always makes more."]
es = ["Prueba más de un par de fracciones.", "Dice que sumar una cantidad mayor que cero siempre da más."]
[problem.hints]
en = ["A.", "B.", "C."]
es = ["A.", "B.", "C."]
[problem.work]
en = "Use words and a drawing."
es = "Usa palabras y un dibujo."
"""


def test_an_open_problem_needs_no_answer_and_no_check(tmp_path):
    pack = pack_file.load(write(tmp_path, GOOD + OPEN))
    assert pack["problem"][1]["open"] is True and "answer" not in pack["problem"][1]


@pytest.mark.parametrize("change, message", [
    (("open = true\n", 'open = true\nanswer = "yes"\n'), "open.*no answer for a program to work out"),
    (("open = true\n", 'open = true\ncheck = "return 1 + 1;"\n'), "open.*no answer for a program to work out"),
    (("open = true\n", "open = true\ntrap = 'return 1 + 1;'\n"), "open.*no answer for a program to work out"),
    (("open = true\n", 'open = "yes"\n'), "open is true or false"),
    (("[problem.look_for]\n", "[problem.other]\n"), "look_for"),
    (('es = ["Prueba más de un par de fracciones.", "Dice que sumar una cantidad mayor que cero siempre da más."]\n', ""), r"look_for.*\bes\b"),
    (('en = ["Tries more than one pair of fractions.", "Says that adding an amount more than zero always makes more."]', "en = []"), "one to four"),
])
def test_a_broken_open_problem_is_refused_with_a_reason(tmp_path, change, message):
    assert OPEN.count(change[0]) == 1
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, GOOD + OPEN.replace(*change)))


def test_a_checked_problem_cannot_carry_what_to_look_for(tmp_path):
    body = GOOD + '[problem.look_for]\nen = ["Counts fifths."]\nes = ["Cuenta quintos."]\n'
    with pytest.raises(pack_file.PackError, match="look_for.*open"):
        pack_file.load(write(tmp_path, body))


def test_a_pack_in_another_language_needs_the_words_for_an_open_problem_only_when_it_has_one(tmp_path):
    ht = "\n".join(re.sub(r"^en = ", "ht = ", line) for line in OPEN.splitlines() if not line.startswith("es = ")) + "\n"
    with pytest.raises(pack_file.PackError, match=r"missing: lookFor, notChecked"):
        pack_file.load(write(tmp_path, HAITIAN + ht))
    words = 'lookFor = "Sa pou w chèche"\nnotChecked = "Pa gen pwogram ki verifye repons sa a."\n'
    body = HAITIAN.replace('trap = "Ak erè a"\n', 'trap = "Ak erè a"\n' + words) + ht
    assert pack_file.load(write(tmp_path, body))["problem"][1]["open"] is True
    assert pack_file.load(write(tmp_path, HAITIAN))                   # and none is needed without one


# A sheet for trying a problem before being shown how has no worked example. The pack says so, so it is not an oversight.
def without_example(body):
    start, end = body.index("[example]"), body.index("[[problem]]")
    return body[:start] + body[end:]


def test_a_pack_can_say_it_has_no_worked_example(tmp_path):
    body = without_example(GOOD).replace('langs = ["en", "es"]\n', 'langs = ["en", "es"]\nexample = false\n')
    assert pack_file.load(write(tmp_path, body))["example"] is False


def test_a_pack_that_only_forgets_its_worked_example_is_told_both_ways_out(tmp_path):
    with pytest.raises(pack_file.PackError, match=r"worked example.*example = false"):
        pack_file.load(write(tmp_path, without_example(GOOD)))
    with pytest.raises(pack_file.PackError, match=r"worked example.*example = false"):
        pack_file.load(write(tmp_path, without_example(GOOD).replace('langs = ["en", "es"]\n', 'langs = ["en", "es"]\nexample = true\n')))


# A problem can show a solution on the sheet, for the student to study, finish or correct.
STEPS = """[problem.steps]
en = ["3 fifths and 4 fifths are ___ fifths.", "7 fifths is 1 whole and ___ fifths."]
es = ["3 quintos y 4 quintos son ___ quintos.", "7 quintos es 1 entero y ___ quintos."]
"""


def test_a_problem_can_show_a_solution_to_study_or_finish(tmp_path):
    assert len(pack_file.load(write(tmp_path, GOOD + STEPS))["problem"][0]["steps"]["en"]) == 2


@pytest.mark.parametrize("change, message", [
    (('es = ["3 quintos y 4 quintos son ___ quintos.", "7 quintos es 1 entero y ___ quintos."]\n', ""), r"steps.*\bes\b"),
    (('en = ["3 fifths and 4 fifths are ___ fifths.", "7 fifths is 1 whole and ___ fifths."]', "en = []"), "one to eight"),
    (('en = ["3 fifths and 4 fifths are ___ fifths.", "7 fifths is 1 whole and ___ fifths."]', 'en = "Count."'), "one to eight"),
])
def test_a_problems_shown_solution_is_checked(tmp_path, change, message):
    assert STEPS.count(change[0]) == 1
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, GOOD + STEPS.replace(*change)))


def test_the_answer_checker_counts_only_answers_a_program_can_check_and_names_the_open_problems(tmp_path):
    import subprocess
    script = Path(pack_file.__file__).with_name("check_answers.mjs")
    done = subprocess.run(["node", str(script), str(write(tmp_path, GOOD + OPEN))], capture_output=True, text=True)
    assert done.returncode == 0, done.stdout + done.stderr
    assert re.search(r"^  open  p2$", done.stdout, re.M), done.stdout
    assert "2 of 2 answers confirmed. 1 open problem has no answer to check: the teacher reads the response." in done.stdout, done.stdout


# ---------- the picture on the key: how the finished work looks ----------

def with_pictures(figure=None, key_figure=None, body=GOOD):
    lines = "".join(f"{name} = {value}\n" for name, value in (("figure", figure), ("key_figure", key_figure)) if value)
    return body.replace('answer = "1 2/5"\n', 'answer = "1 2/5"\n' + lines)


@pytest.mark.parametrize("figure, key_figure", [
    ('{ shaded = ["0/5", "0/5"] }', '{ shaded = ["3/5", "4/5"] }'),
    ('{ table = [["x", 1, ""], ["y", 3, "?"]] }', '{ table = [["x", 1, 2], ["y", 3, "{}"]] }'),
    (None, '{ line = [0, 2], step = "1/5", labels = [0, 1, 2], points = [["1 2/5", "{}"]] }'),
    ('{ strip = [{ parts = [[3, "3/5"], [4, "4/5"]], total = "?" }] }',
     '{ strip = [{ parts = [[3, "3/5"], [4, "4/5"]], total = { en = "{} miles", es = "{} millas" } }] }'),
])
def test_a_problem_can_carry_the_finished_picture_for_the_key(tmp_path, figure, key_figure):
    problem = pack_file.load(write(tmp_path, with_pictures(figure, key_figure)))["problem"][0]
    assert "key_figure" in problem and ("figure" in problem) == bool(figure)


@pytest.mark.parametrize("figure, key_figure, message", [
    ('{ table = [["x", 1], ["y", "{}"]] }', None, r"\{\} is where the key prints the checked answer.*key_figure"),
    (None, '{ shaded = "9/2", colour = "red" }', "key_figure.*shaded and as"),
    (None, '{ box = [4, 3] }', "key_figure.*three"),
])
def test_a_broken_picture_for_the_key_is_refused_with_a_reason(tmp_path, figure, key_figure, message):
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, with_pictures(figure, key_figure)))


def test_an_open_problems_key_picture_has_no_checked_answer_to_print(tmp_path):
    shown = OPEN.replace("open = true\n", 'open = true\nkey_figure = { shaded = ["1/2", "1/4"] }\n')
    assert "key_figure" in pack_file.load(write(tmp_path, GOOD + shown))["problem"][1]
    marked = OPEN.replace("open = true\n", 'open = true\nkey_figure = { table = [["x", 1], ["y", "{}"]] }\n')
    with pytest.raises(pack_file.PackError, match=r"open.*no checked answer.*\{\}"):
        pack_file.load(write(tmp_path, GOOD + marked))


def test_every_key_picture_the_guide_shows_is_one_the_kit_accepts(tmp_path):
    section = pictures_in_the_guide()[0]
    shown = re.findall(r"^key_figure = (\{.*\})(?:\s+#.*)?$", section, re.M)
    assert len(shown) >= 3 and any("{}" in figure for figure in shown), shown
    for figure in shown:
        assert pack_file.load(write(tmp_path, with_pictures(None, figure)))["problem"][0]["key_figure"]


# ---------- the shown solution on the key: finished ----------

KEY_STEPS = """[problem.key_steps]
en = ["3 fifths and 4 fifths are 7 fifths.", "7 fifths is 1 whole and 2 fifths."]
es = ["3 quintos y 4 quintos son 7 quintos.", "7 quintos es 1 entero y 2 quintos."]
"""


def test_a_shown_solution_can_be_given_finished_for_the_key(tmp_path):
    assert len(pack_file.load(write(tmp_path, GOOD + STEPS + KEY_STEPS))["problem"][0]["key_steps"]["es"]) == 2


@pytest.mark.parametrize("body, message", [
    (GOOD + KEY_STEPS, r"key_steps.*steps.*finished.*no steps"),
    (GOOD + STEPS + KEY_STEPS.replace("are 7 fifths", "are ___ fifths"), r"key_steps.*finished.*blank"),
    (GOOD + STEPS + KEY_STEPS.replace('es = ["3 quintos y 4 quintos son 7 quintos.", "7 quintos es 1 entero y 2 quintos."]\n', ""), r"key_steps.*\bes\b"),
])
def test_a_finished_solution_that_is_not_one_is_refused_with_a_reason(tmp_path, body, message):
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, body))


def test_the_guide_shows_a_finished_solution_the_kit_accepts(tmp_path):
    guide = (Path(pack_file.__file__).resolve().parent.parent / "reference" / "pack-format.md").read_text(encoding="utf-8")
    section = guide.split("\n## A solution to study, finish or correct\n", 1)[1].split("\n## ", 1)[0]
    shown = re.findall(r"```\n(\[problem\.(?:key_)?steps\]\n.*?)```", section, re.S)
    assert len(shown) == 2 and "[problem.key_steps]" in shown[1], shown
    both = "".join(shown)
    for language in ("es",):          # the guide shows one language; the pack here is in two
        both = re.sub(r"^en = (\[.*?^\])$", lambda m: m.group(0) + f"\n{language} = " + m.group(1), both, flags=re.S | re.M)
    assert "key_steps" in pack_file.load(write(tmp_path, GOOD + both))["problem"][0]


# ---------- one way to solve it: every checked problem has a solution in steps, for the key ----------

SOLUTION = """[problem.solution]
en = ["3 fifths and 4 fifths are 7 fifths.", "7 fifths is 1 whole and 2 fifths: {} miles."]
es = ["3 quintos y 4 quintos son 7 quintos.", "7 quintos es 1 entero y 2 quintos: {} millas."]
"""


def test_the_pack_that_loads_has_a_solution_in_steps_for_its_problem(tmp_path):
    assert SOLUTION in GOOD
    assert pack_file.load(write(tmp_path, GOOD))["problem"][0]["solution"]["en"][-1].endswith("{} miles.")


@pytest.mark.parametrize("change, message", [
    ((SOLUTION, ""), r"Problem p1 needs a solution.*step.*key"),
    ((SOLUTION, '[problem.solution]\nen = "7 fifths is {} miles."\nes = "7 quintos son {} millas."\n'), r"solution.*one to eight"),
    (('es = ["3 quintos y 4 quintos son 7 quintos.", "7 quintos es 1 entero y 2 quintos: {} millas."]\n', ""), r"solution.*\bes\b"),
    (("1 whole and 2 fifths: {} miles.", "1 whole and 2 fifths: 1 2/5 miles."), r"last step.*solution.*en.*\{\}.*checked answer"),
    (('"3 fifths and 4 fifths are 7 fifths.", ', '"A.", "B.", "C.", "D.", "E.", "F.", "G.", "H.", '), r"solution.*one to eight"),
])
def test_a_problem_whose_solution_is_missing_or_does_not_end_on_the_answer_is_refused(tmp_path, change, message):
    assert GOOD.count(change[0]) == 1
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, GOOD.replace(*change)))


def test_an_open_problem_has_what_to_look_for_and_no_solution(tmp_path):
    assert "solution" not in pack_file.load(write(tmp_path, GOOD + OPEN))["problem"][1]
    with pytest.raises(pack_file.PackError, match=r"open.*look_for.*take out solution"):
        pack_file.load(write(tmp_path, GOOD + OPEN + '[problem.solution]\nen = ["Because."]\nes = ["Porque."]\n'))
