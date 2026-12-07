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
    assert json.loads(done.stdout) == sorted(pack_file.WORDS + pack_file.WORDS_OPEN + pack_file.WORDS_KINDERGARTEN +
                                             pack_file.WORDS_PRE_K + pack_file.WORDS_YOUNG + pack_file.WORDS_STANDARD +
                                             pack_file.WORDS_ACTIVITY + pack_file.WORDS_MATERIAL)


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


# The pictures of the early years: objects to count, a ten frame, base-ten blocks, a number bond, tally marks, a
# pictograph, a clock, money and a ruler.
@pytest.mark.parametrize("figure, kind", [
    ('{ objects = 7 }', "objects"),
    ('{ objects = 14, row = 5, as = "star" }', "objects"),
    ('{ objects = [4, 3] }', "objects"),
    ('{ objects = [3, 5, 2], as = ["circle", "star", "square"], scatter = true }', "objects"),
    ('{ objects = 7, crossed = 2 }', "objects"),
    ('{ objects = 20, scatter = true, crossed = 20 }', "objects"),
    ('{ objects = 5, as = "red circle" }', "objects"),
    ('{ objects = 4, as = "apple" }', "objects"),
    ('{ objects = [3, 2], as = ["big blue fish", "small yellow duck"] }', "objects"),
    ('{ objects = 6, as = "small hexagon", scatter = true }', "objects"),
    ('{ objects = 3, as = "big cube", crossed = 1 }', "objects"),
    ('{ ten_frame = 7 }', "ten_frame"),
    ('{ ten_frame = [8, 5] }', "ten_frame"),
    ('{ ten_frame = 0, frames = 2 }', "ten_frame"),
    ('{ ten_frame = 9, crossed = 3 }', "ten_frame"),
    ('{ blocks = 134 }', "blocks"),
    ('{ blocks = [0, 13, 4] }', "blocks"),
    ('{ bond = [8, 5, 3] }', "bond"),
    ('{ bond = ["?", 5, 3, ""] }', "bond"),
    ('{ tally = 7 }', "tally"),
    ('{ tally = [["dogs", 7], ["cats", 4], ["fish", 0]], title = "Our pets" }', "tally"),
    ('{ pictograph = [["dogs", 4], ["cats", 3]] }', "pictograph"),
    ('{ pictograph = [["red", 8], ["blue", 0]], each = 2, as = "star", title = "Votes" }', "pictograph"),
    ('{ pictograph = [["dogs", 4], ["cats", 3]], as = "green apple" }', "pictograph"),
    ('{ clock = "3:30" }', "clock"),
    ('{ clock = "12:05" }', "clock"),
    ('{ clock = "" }', "clock"),
    ('{ money = ["quarter", "dime", "dime", "penny"] }', "money"),
    ('{ money = [10, 5, 1, "nickel"] }', "money"),
    ('{ ruler = 6 }', "ruler"),
    ('{ ruler = 12, unit = "cm", measure = [0, 7] }', "ruler"),
    ('{ ruler = 6, unit = "in", marks = "1/2", measure = [[0, "3 1/2"], [1, 5]] }', "ruler"),
    ('{ ruler = 15, marks = "1/10", measure = [0, "9.4"] }', "ruler"),
])
def test_a_picture_of_the_early_years_is_accepted(tmp_path, figure, kind):
    assert kind in pack_file.load(write(tmp_path, with_box(figure)))["problem"][0]["figure"]


@pytest.mark.parametrize("figure, message", [
    ('{ objects = 0 }', "objects is a whole number from 1 to 20"),
    ('{ objects = 25 }', "objects is a whole number from 1 to 20"),
    ('{ objects = "7" }', "objects is a whole number from 1 to 20"),
    ('{ objects = [4] }', "two to five"),
    ('{ objects = [4, 3, 2, 1, 2, 3] }', "two to five"),
    ('{ objects = 7, as = "dragon" }', "'dragon' is not a thing the kit draws. The things: circle, square, rectangle"),
    ('{ objects = 7, as = "circle red" }', "'red' is not a thing the kit draws"),
    ('{ objects = 7, as = "teal circle" }', "The colours: red, orange, yellow"),
    ('{ objects = 7, as = "huge circle" }', "big or small before that"),
    ('{ objects = 7, as = "red blue circle" }', "The colours: red, orange, yellow"),
    ('{ objects = 7, as = "red big circle" }', "big or small before that"),
    ('{ objects = 7, as = 3 }', "as is what to draw"),
    ('{ objects = [3, 2], as = ["circle", "dragon"] }', "'dragon' is not a thing the kit draws"),
    ('{ objects = [3, 2], as = ["circle"] }', "one for each group"),
    ('{ objects = [3, 2], row = 5 }', "row is for one group"),
    ('{ objects = 7, row = 12 }', "from 2 to 10"),
    ('{ objects = 7, scatter = "yes" }', "scatter is true or false"),
    ('{ objects = [15, 10], scatter = true }', "at most 20"),
    ('{ objects = 12, scatter = true, row = 5 }', "one or the other"),
    ('{ objects = 7, crossed = 8 }', "from 1 to 7"),
    ('{ objects = [4, 3], crossed = 2 }', "crossed is for one group"),
    ('{ objects = 7, colour = "red" }', "objects, as, row, scatter, crossed, mark and any"),
    ('{ ten_frame = 21 }', "from 0 to 20"),
    ('{ ten_frame = [8, 5, 2] }', "from 0 to 20"),
    ('{ ten_frame = [15, 9] }', "from 0 to 20"),
    ('{ ten_frame = 14, frames = 1 }', "14 counters need two frames"),
    ('{ ten_frame = 4, frames = 3 }', "frames is 1 or 2"),
    ('{ ten_frame = 0, crossed = 1 }', "crossed"),
    ('{ blocks = 0 }', "from 1 to 999"),
    ('{ blocks = 1000 }', "from 1 to 999"),
    ('{ blocks = [1, 30, 2] }', "9 hundreds, 20 tens and 20 ones"),
    ('{ blocks = [0, 0, 0] }', "9 hundreds, 20 tens and 20 ones"),
    ('{ bond = [8, 5] }', "the whole and its two or three parts"),
    ('{ bond = [8, 5, "three" ] }', "4 characters"),
    ('{ tally = 0 }', "from 1 to 30"),
    ('{ tally = [["dogs", 7]] }', "2 to 6 rows"),
    ('{ tally = [["dogs", 40], ["cats", 2]] }', "from 0 to 30"),
    ('{ tally = [["dogs"], ["cats", 2]] }', "2 to 6 rows"),
    ('{ tally = 7, title = "Pets" }', "title is for a chart"),
    ('{ pictograph = [["dogs", 4]] }', "2 to 6 rows"),
    ('{ pictograph = [["dogs", 5], ["cats", 4]], each = 2 }', "5 is not a whole number of pictures"),
    ('{ pictograph = [["dogs", 30], ["cats", 4]] }', "at most 12 pictures"),
    ('{ pictograph = [["dogs", 4], ["cats", 4]], each = 0 }', "each is how many"),
    ('{ pictograph = [["dogs", 4], ["cats", 4]], as = ["star", "heart"] }', "as is what to draw"),
    ('{ pictograph = [["dogs", 4], ["cats", 4]], as = "big star" }', "every picture in a chart is one size"),
    ('{ clock = "13:00" }', "12-hour clock"),
    ('{ clock = "3:60" }', "12-hour clock"),
    ('{ clock = "0:30" }', "12-hour clock"),
    ('{ clock = 3 }', "12-hour clock"),
    ('{ money = [] }', "1 to 12"),
    ('{ money = ["half dollar"] }', "penny, nickel, dime or quarter"),
    ('{ money = [2] }', "1, 5, 10, 20, 50 or 100"),
    ('{ money = ["dime", true] }', "penny, nickel, dime or quarter"),
    ('{ ruler = 0 }', "from 1 to 20"),
    ('{ ruler = 25 }', "from 1 to 20"),
    ('{ ruler = 6, marks = "1/3" }', "1/2"),
    ('{ ruler = 20, marks = "1/10" }', "at most 160"),
    ('{ ruler = 6, measure = [4, 2] }', "smaller number first"),
    ('{ ruler = 6, measure = [0, 7] }', "smaller number first"),
    ('{ ruler = 6, measure = [[0, 2], [0, 3], [0, 4]] }', "one or two"),
    ('{ ruler = 6, measure = [0, 3.5] }', "in quotes"),
    ('{ ruler = 6, unit = "centimetres" }', "8 characters"),
])
def test_a_broken_picture_of_the_early_years_is_refused_with_a_reason(tmp_path, figure, message):
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, with_box(figure)))


@pytest.mark.parametrize("figure", [
    '{ tally = [[{ en = "dogs", es = "perros" }, 3], [{ en = "cats", es = "gatos" }, 2]], title = { en = "Pets", es = "Mascotas" } }',
    '{ pictograph = [[{ en = "red", es = "rojo" }, 2], [{ en = "blue", es = "azul" }, 1]], title = { en = "Votes", es = "Votos" } }',
    '{ ruler = 4, unit = { en = "inches", es = "pulgadas" } }',
])
def test_words_on_a_picture_of_the_early_years_can_be_given_in_each_language(tmp_path, figure):
    assert pack_file.load(write(tmp_path, with_box(figure)))["problem"][0]["figure"]


def test_a_number_bond_on_the_key_can_hold_the_checked_answer(tmp_path):
    body = with_box('{ bond = [8, 5, "?"] }').replace('figure = { bond', 'key_figure = { bond = [8, 5, "{}"] }\nfigure = { bond')
    assert pack_file.load(write(tmp_path, body))["problem"][0]["key_figure"]["bond"][2] == "{}"
    with pytest.raises(pack_file.PackError, match="belongs in key_figure"):
        pack_file.load(write(tmp_path, with_box('{ bond = [8, 5, "{}"] }')))


# Pictures a child answers on, before they can read: a five frame, a number card, a number path, things to pick
# from, two rows to match and a pattern. The key marks the checked answer on the last three, so the answer of a
# problem with one says what to mark.
def acted(figure, answer):
    return GOOD.replace('answer = "1 2/5"\n', f'answer = "{answer}"\nfigure = {figure}\n')


@pytest.mark.parametrize("figure, answer", [
    ('{ five_frame = 3 }', "3"),
    ('{ five_frame = 0 }', "0"),
    ('{ card = 8 }', "8"),
    ('{ path = 5 }', "5"),
    ('{ path = 10, missing = [4, 7] }', "4"),
    ('{ pick = ["blue fish", "red apple", "blue car"] }', "1, 3"),
    ('{ pick = [{ objects = 3, as = "frog" }, { objects = 5, as = "frog" }] }', "2"),
    ('{ pick = [3, 4, 5, { ten_frame = 7 }, { card = 2 }, { five_frame = 1 }] }', "2"),
    ('{ match = [["apple", "fish", "ball"], ["ball", "apple", "fish"]] }', "2, 3, 1"),
    ('{ match = [[{ objects = 2, as = "duck" }, { objects = 3, as = "frog" }, { objects = 2, as = "cat" }], [{ card = 3 }, { card = 2 }]] }', "2, 1, 2"),
    ('{ pattern = ["red circle", "blue square", "red circle", "blue square", "?"] }', "red circle"),
    ('{ pattern = ["star", "star", "heart", "star", "star", "?", "?"] }', "heart, star"),
    ('{ pattern = ["big frog", "small frog", "big frog", "?"] }', "small frog"),
])
def test_a_picture_a_child_answers_on_is_accepted(tmp_path, figure, answer):
    assert pack_file.load(write(tmp_path, acted(figure, answer)))["problem"][0]["answer"] == answer


@pytest.mark.parametrize("figure, answer, message", [
    ('{ five_frame = 6 }', "6", "from 0 to 5"),
    ('{ card = 11 }', "11", "from 0 to 10"),
    ('{ path = 2 }', "2", "from 3 to 20"),
    ('{ path = 5, missing = [6] }', "6", "missing lists the numbers to leave out"),
    ('{ path = 5, missing = [] }', "5", "missing lists the numbers to leave out"),
    ('{ path = 5, missing = [2, 2] }', "2", "missing lists the numbers to leave out"),
    ('{ pick = ["apple"] }', "1", "two to six things"),
    ('{ pick = ["apple", "dragon"] }', "1", "'dragon' is not a thing the kit draws"),
    ('{ pick = ["apple", 200] }', "1", "a whole number from 0 to 100"),
    ('{ pick = ["apple", { ruler = 6 }] }', "1", "a small picture of its own, one of: objects, ten_frame"),
    ('{ pick = ["apple", { pick = ["fish", "cat"] }] }', "1", "a small picture of its own"),
    ('{ pick = ["apple", { objects = 30 }] }', "1", "objects is a whole number from 1 to 20"),
    ('{ pick = ["apple", "fish", "cat"] }', "1 2/5", "its answer says which ones to circle"),
    ('{ pick = ["apple", "fish", "cat"] }', "4", "This row has 3 things"),
    ('{ pick = ["apple", "fish", "cat"] }', "3, 1", "in order"),
    ('{ pick = ["apple", "fish", "cat"] }', "1, 1", "its answer says which ones to circle"),
    ('{ pick = ["apple", "fish", "cat"] }', "0", "its answer says which ones to circle"),
    ('{ match = [["apple", "fish"]] }', "1, 2", "two rows of things"),
    ('{ match = ["apple", "fish"] }', "1, 2", "two rows of things"),
    ('{ match = [["apple"], ["fish", "apple"]] }', "2", "two to five things"),
    ('{ match = [["apple", "fish"], ["fish", "dragon"]] }', "2, 1", "'dragon' is not a thing the kit draws"),
    ('{ match = [["apple", "fish", "ball"], ["ball", "apple", "fish"]] }', "2, 3", "one number for each thing above"),
    ('{ match = [["apple", "fish", "ball"], ["ball", "apple", "fish"]] }', "2, 3, 4", "3 above and 3 below"),
    ('{ match = [["apple", "fish", "ball"], ["ball", "apple", "fish"]] }', "apple", "one number for each thing above"),
    ('{ pattern = ["red circle", "blue square", "red circle"] }', "red circle", 'needs a "\\?"'),
    ('{ pattern = ["red circle", "?", "?", "?", "?"] }', "red circle", 'needs a "\\?"'),
    ('{ pattern = ["red circle", "?", "?"] }', "red circle, red circle", "at least two things"),
    ('{ pattern = ["red circle", "blue square", "?", 3] }', "red circle", "three to ten things in a row"),
    ('{ pattern = ["red circle", "blue dragon", "?"] }', "red circle", "'dragon' is not a thing the kit draws"),
    ('{ pattern = ["red circle", "blue square", "red circle", "?"] }', "blue dragon", "its answer names the thing"),
    ('{ pattern = ["red circle", "blue square", "red circle", "?"] }', "7", "its answer names the thing"),
    ('{ pattern = ["star", "heart", "star", "?", "?"] }', "heart", "its answer names the thing"),
])
def test_a_broken_picture_a_child_answers_on_is_refused_with_a_reason(tmp_path, figure, answer, message):
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, acted(figure, answer)))


def test_the_answer_marks_the_picture_on_the_key_so_it_fits_the_keys_picture(tmp_path):
    # The sheet shows a group to count and the key the same group among others, circled.
    body = acted('{ objects = 3, as = "frog" }', "2").replace("figure = {", 'key_figure = { pick = [2, 3, 4] }\nfigure = {')
    assert pack_file.load(write(tmp_path, body))["problem"][0]["answer"] == "2"
    with pytest.raises(pack_file.PackError, match="This row has 3 things"):
        pack_file.load(write(tmp_path, body.replace('answer = "2"', 'answer = "5"')))


def test_python_and_the_page_agree_on_the_things_to_count_their_colours_and_sizes_and_the_coins():
    import json
    import subprocess
    root = Path(pack_file.__file__).resolve().parent.parent
    script = ("require('./web/core.js'); var f = require('./web/figures.js'); "
              "console.log(JSON.stringify([f.THINGS, f.COLOURS, f.SIZES, f.COINS]))")
    done = subprocess.run(["node", "-e", script], cwd=root, capture_output=True, text=True, check=True)
    assert json.loads(done.stdout) == [list(pack_file.THINGS), list(pack_file.COLOURS), list(pack_file.SIZES), list(pack_file.COINS)]


def pictures_in_the_guide():
    guide = (Path(pack_file.__file__).resolve().parent.parent / "reference" / "pack-format.md").read_text(encoding="utf-8")
    section = guide.split("\n## Pictures\n", 1)[1].split("\n## ", 1)[0]
    return section, re.findall(r"^figure = (\{.*\})(?:\s+#.*)?$", section, re.M)


def answer_in_the_guide(section, figure):
    """The answer the guide writes on the line above a picture the child answers on, or None for any other picture."""
    above = re.search(r'^answer = "([^"]*)".*\n' + re.escape(f"figure = {figure}"), section, re.M)
    return above.group(1) if above else None


def test_every_picture_the_guide_shows_is_one_the_kit_accepts_and_the_guide_shows_every_kind(tmp_path):
    section, shown = pictures_in_the_guide()
    assert len(shown) >= 30, shown
    kinds = set()
    for figure in shown:
        answer = answer_in_the_guide(section, figure)
        body = with_box(figure) if answer is None else acted(figure, answer)
        kinds.update(pack_file.load(write(tmp_path, body))["problem"][0]["figure"])
    # Every picture a child answers on is shown with the answer that finishes it.
    assert sum(1 for figure in shown if answer_in_the_guide(section, figure)) >= 9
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


def test_the_answer_checker_lets_a_check_read_its_problems_picture(tmp_path):
    import subprocess
    script = Path(pack_file.__file__).with_name("check_answers.mjs")
    counted = GOOD.replace('answer = "1 2/5"\ncheck = "return F(3, 5).add(F(4, 5));"',
                           'answer = "7"\ncheck = "return F(figure.objects);"\nfigure = { objects = 7 }')
    assert "figure.objects" in counted
    done = subprocess.run(["node", str(script), str(write(tmp_path, counted))], capture_output=True, text=True)
    assert done.returncode == 0 and "2 of 2 answers confirmed." in done.stdout, done.stdout + done.stderr
    wrong = subprocess.run(["node", str(script), str(write(tmp_path, counted.replace("objects = 7", "objects = 9")))], capture_output=True, text=True)
    assert wrong.returncode == 1 and "The pack states 7 but check gives 9." in wrong.stdout, wrong.stdout + wrong.stderr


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


# An answer that fits each picture the guide draws from the answer: one with "{}" where a number goes.
DRAWN_FROM = {"ten_frame": "7", "clock": "3:30", "protractor": "65", "bar_graph": "40"}


def answer_drawn_in(figure):
    """The answer to give a key picture from the guide that has "{}" where a number goes, or None for any other."""
    return next((answer for kind, answer in DRAWN_FROM.items() if f"{kind} =" in figure and '"{}"' in figure), None)


def test_every_key_picture_the_guide_shows_is_one_the_kit_accepts(tmp_path):
    section = pictures_in_the_guide()[0]
    shown = re.findall(r"^key_figure = (\{.*\})(?:\s+#.*)?$", section, re.M)
    assert len(shown) >= 3 and any("{}" in figure for figure in shown), shown
    # A picture with "{}" where a number goes is drawn from the answer, so it is loaded with an answer that fits it.
    assert sum(answer_drawn_in(figure) is not None for figure in shown) >= 3, shown
    for figure in shown:
        answer = answer_drawn_in(figure)
        body = with_pictures(None, figure).replace('answer = "1 2/5"', f'answer = "{answer or "1 2/5"}"')
        loaded = pack_file.load(write(tmp_path, body))["problem"][0]["key_figure"]
        assert loaded and (answer is None or "{}" not in str(loaded)), figure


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


# ---------- a sheet for young children, who do not read yet ----------

YOUNG = '''
grade = "K"
sheet = "young"
langs = ["en"]

[title]
en = "Count to five"

[for_adult]
en = "Counting up to 5 things. Read each direction aloud."

[[problem]]
id = "frogs"
answer = "4"
check = "return figure.objects;"
figure = { objects = 4, as = "frog" }
choices = [3, 4, 5]
[problem.text]
en = "Count the frogs. Circle the number."
[problem.hints]
en = ["Touch each frog as you count."]

[[problem]]
id = "blue"
answer = "1, 3"
check = "return figure.pick.map(function (t, i) { return /blue/.test(t) ? i + 1 : 0; }).filter(Boolean).join(', ');"
figure = { pick = ["blue fish", "red apple", "blue car"] }
[problem.text]
en = "Circle the blue things."

[[problem]]
id = "draw"
open = true
[problem.text]
en = "Draw 2 apples."
[problem.look_for]
en = ["Two things, however they are drawn."]
'''


def test_a_young_sheet_needs_no_example_level_form_hints_solution_or_work_line(tmp_path):
    pack = pack_file.load(write(tmp_path, YOUNG))
    assert pack["sheet"] == "young" and [problem["id"] for problem in pack["problem"]] == ["frogs", "blue", "draw"]
    assert "level" not in pack["problem"][0] and "example" not in pack


@pytest.mark.parametrize("old, new, message", [
    ('sheet = "young"', 'sheet = "tiny"', 'sheet is "young"'),
    ('figure = { objects = 4, as = "frog" }\n', '', "frogs needs a picture: a young sheet shows what it asks about"),
    ('en = "Count the frogs. Circle the number."', 'en = "' + "Count the frogs and then count them again. " * 3 + '"', "at most 80 characters"),
    ('en = ["Touch each frog as you count."]', 'en = ["a", "b", "c", "d"]', "at most three hints"),
    ('answer = "4"\n', '', "Problem 1 has no answer"),
    ('check = "return figure.objects;"\n', '', "Problem 1 has no check"),
    ('choices = [3, 4, 5]', 'choices = [3, 5, 6]', "one of its choices is its answer, 4"),
    ('choices = [3, 4, 5]', 'choices = [4, 4, 5]', "one of its choices is its answer, 4"),
    ('choices = [3, 4, 5]', 'choices = [4]', "two to four"),
    ('choices = [3, 4, 5]', 'choices = [3, 4, 5, 6, 7]', "two to four"),
    ('choices = [3, 4, 5]', 'choices = [3, 4, "dragon"]', "'dragon' is not a thing the kit draws"),
    ('choices = [3, 4, 5]', 'choices = [3, 4, { objects = 5 }]', "a choice is a whole number from 0 to 100 or a thing by name"),
    ('figure = { pick = ["blue fish", "red apple", "blue car"] }', 'figure = { pick = ["blue fish", "red apple", "blue car"] }\nchoices = [1, 3]',
     "blue is answered on its picture, so it takes no choices"),
    ('open = true', 'open = true\nchoices = [1, 2]', "draw is open"),
    ('[problem.hints]', '[problem.work]\nen = "Count."\n[problem.hints]', "a young sheet prints no work line: take out work"),
    ('[for_adult]', '[example]\nanswer = "1"\n[for_adult]', "A young sheet has no worked example"),
    ('en = "Counting up to 5 things. Read each direction aloud."', 'es = "Contar."', "for_adult needs its line in en"),
    ('id = "frogs"', 'id = "frogs"\nlevel = "easy"', "has level 'easy'"),
    ('id = "frogs"', 'id = "frogs"\nform = "poem"', "has form 'poem'"),
])
def test_a_broken_young_sheet_is_refused_with_a_reason(tmp_path, old, new, message):
    assert old in YOUNG
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, YOUNG.replace(old, new)))


def test_a_young_sheet_may_still_name_levels_forms_and_a_solution(tmp_path):
    body = YOUNG.replace('id = "frogs"', 'id = "frogs"\nlevel = "practice"\nform = "direct"').replace(
        '[problem.hints]\nen = ["Touch each frog as you count."]', '[problem.solution]\nen = ["Count: 1, 2, 3, {}."]')
    assert pack_file.load(write(tmp_path, body))["problem"][0]["solution"]["en"] == ["Count: 1, 2, 3, {}."]


def test_the_things_of_a_young_sheet_are_refused_on_the_sheet_for_older_children(tmp_path):
    with pytest.raises(pack_file.PackError, match='choices is for a young sheet'):
        pack_file.load(write(tmp_path, GOOD.replace('id = "p1"', 'id = "p1"\nchoices = [1, 2]')))
    with pytest.raises(pack_file.PackError, match='for_adult is the line at the foot of a young sheet'):
        pack_file.load(write(tmp_path, 'for_adult = { en = "x", es = "x" }\n' + GOOD))


def test_a_pre_k_pack_in_another_language_gives_the_word_for_pre_k_and_for_the_adult(tmp_path):
    words = "\n".join(f'{key} = "x {{}}"' if key == "grade" else f'{key} = "x"' for key in pack_file.WORDS + pack_file.WORDS_OPEN)
    body = YOUNG.replace('grade = "K"', 'grade = "PK"').replace('langs = ["en"]', 'langs = ["ht"]').replace("\nen = ", "\nht = ")
    with pytest.raises(pack_file.PackError, match=r"\[words.ht\] is missing: preK, forAdult"):
        pack_file.load(write(tmp_path, body + "\n[words.ht]\n" + words))
    assert pack_file.load(write(tmp_path, body + "\n[words.ht]\n" + words + '\npreK = "Kontni preskolè"\nforAdult = "Pou granmoun nan"'))


def young_pack_in_the_guide():
    guide = (Path(pack_file.__file__).resolve().parent.parent / "reference" / "pack-format.md").read_text(encoding="utf-8")
    section = guide.split("\n## A sheet for young children\n", 1)[1].split("\n## ", 1)[0]
    return section, section.split("```toml\n", 1)[1].split("```", 1)[0]


def test_the_guides_young_sheet_loads_and_every_answer_in_it_is_confirmed(tmp_path):
    import shutil
    import subprocess
    section, body = young_pack_in_the_guide()
    path = write(tmp_path, body)
    pack = pack_file.load(path)
    assert pack_file.is_young(pack) and len(pack["problem"]) >= 4
    # It shows each way a child answers: choices, a box to write in, a picture to answer on, and a drawing.
    assert any("choices" in problem for problem in pack["problem"]) and any(problem.get("open") for problem in pack["problem"])
    assert any("pick" in (problem.get("figure") or {}) for problem in pack["problem"])
    for word in ("`choices`", "`key_figure`", "`open = true`", "`unit`", "for_adult", '"PK"'):
        assert word in section, word
    if shutil.which("node"):
        root = Path(pack_file.__file__).resolve().parent.parent
        done = subprocess.run(["node", str(root / "src" / "check_answers.mjs"), str(path)], capture_output=True, text=True)
        assert done.returncode == 0, done.stdout


# ---------- a thing a pack draws itself, heights and lengths to compare, and ways to mark ----------

CANDLE = '''
[things.candle]
main = "yellow"
tall = [-3, 11]
parts = [
  ["main", "M -3.4 -3 L 3.4 -3 L 3.4 11 L -3.4 11 Z"],
  ["line", "M 0 -3 L 0 -5.2"],
  ["orange", "M 0 -11 C 3.6 -8.4 2.8 -5.6 0 -5.2 C -2.8 -5.6 -3.6 -8.4 0 -11 Z"],
  ["ink", 0, 4, 1],
  ["light blue", 0, 8, 3, 1.5],
]
'''


def thing(parts='[["main", 0, 0, 5]]', name="candle", more='main = "yellow"'):
    return f"\n[things.{name}]\n{more}\nparts = {parts}\n"


@pytest.mark.parametrize("figure, answer", [
    ('{ objects = 3, as = "candle" }', "3"),
    ('{ objects = 3, as = "big red candle" }', "3"),
    ('{ pick = ["candle", "apple"] }', "1"),
    ('{ pick = ["candle", "candle", "candle"], tall = [1, 2, 1.5], mark = "color" }', "2"),
    ('{ match = [["candle", "fish"], ["fish", "candle"]] }', "2, 1"),
    ('{ pattern = ["candle", "star", "candle", "?"] }', "star"),
    ('{ pattern = ["star", "small candle", "star", "?"] }', "small candle"),
])
def test_a_pack_can_use_a_thing_it_draws_itself_wherever_a_thing_is_named(tmp_path, figure, answer):
    pack = pack_file.load(write(tmp_path, acted(figure, answer) + CANDLE))
    assert pack["things"]["candle"]["main"] == "yellow" and len(pack["things"]["candle"]["parts"]) == 5


def test_a_thing_no_one_draws_is_refused_and_the_reason_says_a_pack_can_draw_its_own(tmp_path):
    with pytest.raises(pack_file.PackError, match="'rocket' is not a thing the kit draws.*this pack's own: candle.*A thing of your own"):
        pack_file.load(write(tmp_path, acted('{ objects = 3, as = "rocket" }', "3") + CANDLE))
    with pytest.raises(pack_file.PackError, match="'candle' is not a thing the kit draws.*A thing of your own"):
        pack_file.load(write(tmp_path, acted('{ objects = 3, as = "candle" }', "3")))
    # One pack's things are not the next pack's.
    pack_file.load(write(tmp_path, acted('{ objects = 3, as = "candle" }', "3") + CANDLE))
    with pytest.raises(pack_file.PackError, match="'candle' is not a thing the kit draws"):
        pack_file.load(write(tmp_path, acted('{ objects = 3, as = "candle" }', "3")))


@pytest.mark.parametrize("things, message", [
    (thing(name="apple"), "apple is already a thing the kit draws"),
    (thing(name="red"), "red already means something"),
    (thing(name="big"), "big already means something"),
    (thing(name="main"), "main already means something"),
    (thing(name="soft"), "soft already means something"),
    (thing(name="thin"), "thin already means something"),
    (thing(name="Candle"), "one word of 2 to 16 small letters"),
    (thing(name='"my candle"'), "one word of 2 to 16 small letters"),
    (thing(more=""), "main is the colour it has"),
    (thing(more='main = "teal"'), "main is the colour it has"),
    (thing(more='main = "yellow"\nflame = 1'), "takes main, parts, image, outline, tall and long only"),
    (thing(parts="[]"), "parts is 1 to 48 parts"),
    (thing(parts="[" + ", ".join(['["main", 0, 0, 1]'] * 49) + "]"), "parts is 1 to 48 parts"),
    (thing(parts='[["shiny", 0, 0, 5]]'), "part 1 is filled with 'shiny'"),
    (thing(parts='[["light ink", 0, 0, 5]]'), "part 1 is filled with 'light ink'"),
    (thing(parts='[["soft line", "M 0 0 L 5 5"]]'), "soft removes the outline"),
    (thing(parts='[["soft dashed", "M 0 0 L 5 5"]]'), "soft removes the outline"),
    (thing(parts='[["soft thin red", 0, 0, 5]]'), "part 1 is filled with 'soft thin red'"),
    (thing(parts='[["light #FF0000", 0, 0, 5]]'), "part 1 is filled with 'light #FF0000'"),
    (thing(parts='[["#FFF", 0, 0, 5]]'), "part 1 is filled with '#FFF'"),
    (thing(parts='[["main", 0, 0, 5], ["ink", 0, 0]]'), "part 2 is"),
    (thing(parts='[["ink", "0", 0, 1]]'), "part 1 is"),
    (thing(parts='[["ink", 0, 0, 0]]'), "part 1 is"),
    (thing(parts='[["ink", 10, 0, 3]]'), "part 1 reaches outside"),
    (thing(parts='[["ink", 0, -9, 4, 3]]'), "part 1 reaches outside"),
    (thing(parts='[["main", "M 0 0 L 12 0 L 0 5 Z"]]'), "part 1 reaches outside"),
    (thing(parts='[["main", "m 0 0 l 5 5"]]'), "part 1: a path"),
    (thing(parts='[["main", "M 0 0 L 5"]]'), "part 1: a path"),
    (thing(parts='[["main", "M 0 0 H 5"]]'), "part 1: a path"),
    (thing(parts='[["main", "L 0 0 L 5 5"]]'), "part 1: a path"),
    (thing(parts='[["main", "M 0 0 C 1 1 2 2 L 5 5"]]'), "part 1: a path"),
    (thing(parts='[["main", "M 0,0 L 5,5"]]'), "part 1: a path"),
    (thing(parts='[["main", "M 0 0 L 5 5\\"/><script>"]]'), "part 1: a path"),
    (thing(more='main = "yellow"\ntall = [5, 2]'), "tall is the part of it that grows"),
    (thing(more='main = "yellow"\nlong = [0]'), "long is the part of it that grows"),
    (thing(more='main = "yellow"\ntall = [-12, 5]'), "tall is the part of it that grows"),
    ("".join(thing(name="thing" + "abcdefghijklm"[n]) for n in range(13)), "at most 12 things"),
])
def test_a_broken_thing_of_a_packs_own_is_refused_with_a_reason(tmp_path, things, message):
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, GOOD + things))


def test_a_packs_own_thing_supports_soft_thin_hex_fills_and_up_to_48_parts(tmp_path):
    rich_parts = (
        '[["#FAD0A9", 0, 0, 6], ["soft #F58DA0", -3, 2, 1.5, 1], ["soft dark", "M 0 0 L 4 0 L 4 4 Z"], '
        '["thin line", "M -2 3 Q 0 5 2 3"], ["thin #F5C542", 0, -5, 1.5], ["soft white", -2, -1, 0.5]]'
    )
    pack = pack_file.load(write(tmp_path, acted('{ objects = 2, as = "elf" }', "2") + thing(parts=rich_parts, name="elf", more='main = "green"')))
    assert len(pack["things"]["elf"]["parts"]) == 6
    many = "[" + ", ".join(['["main", 0, 0, 1]'] * 30) + "]"
    pack48 = pack_file.load(write(tmp_path, acted('{ objects = 1, as = "elf" }', "1") + thing(parts=many, name="elf", more='main = "green"')))
    assert len(pack48["things"]["elf"]["parts"]) == 30


# Minimal valid 1x1 PNG, JPEG header, and WebP header bytes for image tests.
TINY_PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x06\x00\x00\x00\x1f\x15\xc4\x89\x00\x00\x00\nIDATx\x9cc\x00\x01"
    b"\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
)
TINY_JPEG = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9"
TINY_WEBP = b"RIFF\x14\x00\x00\x00WEBPVP8 \x08\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00"


def test_theme_banner_inlines_local_png_jpeg_and_webp(tmp_path):
    assets = tmp_path / "assets"
    assets.mkdir()
    for name, raw, mime in (("b.png", TINY_PNG, "image/png"), ("b.jpg", TINY_JPEG, "image/jpeg"), ("b.webp", TINY_WEBP, "image/webp")):
        (assets / name).write_bytes(raw)
        theme = f'\n[theme]\nbase = "classic"\nbanner = "assets/{name}"\n'
        pack = pack_file.load(write(tmp_path, GOOD + theme))
        assert pack["theme"]["banner"].startswith(f"data:{mime};base64,")


def test_theme_banner_refuses_traversal_urls_missing_oversized_and_fake_images(tmp_path):
    (tmp_path / "outside.png").write_bytes(TINY_PNG)
    sub = tmp_path / "pack"
    sub.mkdir()
    (sub / "fake.png").write_text('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', encoding="utf-8")
    (sub / "huge.png").write_bytes(TINY_PNG + b"\x00" * (pack_file.IMAGE_BANNER_MAX_BYTES + 1))
    bad_cases = [
        ("../outside.png", "relative path inside the pack's folder"),
        ("/etc/passwd", "relative path inside the pack's folder"),
        ("https://example.com/b.png", "not a URL"),
        ("missing.png", "not found"),
        ("fake.png", "not a PNG, JPEG or WebP"),
        ("huge.png", "over the 1.5 MB limit"),
        ("data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=", "not SVG"),
        ("data:image/png;base64,aGVsbG8=", "does not match"),
    ]
    for value, message in bad_cases:
        theme = f'\n[theme]\nbase = "classic"\nbanner = "{value}"\n'
        with pytest.raises(pack_file.PackError, match=message):
            pack_file.load(write(sub, GOOD + theme))


def test_image_stamp_thing_inlines_and_enforces_coloring_outline_guard(tmp_path):
    assets = tmp_path / "assets"
    assets.mkdir()
    (assets / "elf.png").write_bytes(TINY_PNG)
    (assets / "elf-outline.png").write_bytes(TINY_PNG)
    stamp_only = '\n[things.elf]\nimage = "assets/elf.png"\n'
    pack = pack_file.load(write(tmp_path, acted('{ objects = 4, as = "elf" }', "4") + stamp_only))
    assert pack["things"]["elf"]["image"].startswith("data:image/png;base64,")
    # Non-colouring marks (circle, cross, box) work on an image-only stamp.
    pack_file.load(write(tmp_path, acted('{ objects = 4, as = "elf", mark = "circle", any = 2 }', "2") + stamp_only))
    # Colouring marks refuse an image-only stamp that has neither outline nor vector parts.
    for figure, answer in (
        ('{ objects = 4, as = "elf", mark = "color", any = 2 }', "2"),
        ('{ pick = ["elf", "elf"], mark = "red" }', "1"),
        ('{ scene = [{ thing = "elf", at = [1, 1] }], mark = "color" }', "1"),
    ):
        with pytest.raises(pack_file.PackError, match="colour image with no outline"):
            pack_file.load(write(tmp_path, acted(figure, answer) + stamp_only))
    # Adding outline allows colouring on objects, pick, and scene.
    with_outline = '\n[things.elf]\nimage = "assets/elf.png"\noutline = "assets/elf-outline.png"\n'
    pack_outline = pack_file.load(write(tmp_path, acted('{ objects = 4, as = "elf", mark = "color", any = 2 }', "2") + with_outline))
    assert pack_outline["things"]["elf"]["outline"].startswith("data:image/png;base64,")
    # Adding vector parts also allows colouring without a separate outline raster.
    with_parts = '\n[things.elf]\nmain = "green"\nimage = "assets/elf.png"\nparts = [["main", 0, 0, 5]]\n'
    pack_file.load(write(tmp_path, acted('{ pick = ["elf", "elf"], mark = "color" }', "1") + with_parts))


def test_image_stamp_refuses_bad_paths_oversized_and_orphan_outline(tmp_path):
    (tmp_path / "big.png").write_bytes(TINY_PNG + b"\x00" * (pack_file.IMAGE_STAMP_MAX_BYTES + 1))
    (tmp_path / "elf.png").write_bytes(TINY_PNG)
    for snippet, message in (
        ('\n[things.elf]\nmain = "green"\n', "give parts .* or image"),
        ('\n[things.elf]\nmain = "green"\nparts = [["main", 0, 0, 5]]\noutline = "elf.png"\n', "goes with image"),
        ('\n[things.elf]\nimage = "big.png"\n', "over the 350 KB limit"),
        ('\n[things.elf]\nimage = "../elf.png"\n', "relative path inside the pack's folder"),
    ):
        with pytest.raises(pack_file.PackError, match=message):
            pack_file.load(write(tmp_path, GOOD + snippet))


@pytest.mark.parametrize("figure, answer", [
    ('{ pick = ["tree", "tree", "tree"], tall = [1, 2, 1.5] }', "2"),
    ('{ pick = ["fish", "fish"], long = [1, 2.5] }', "2"),
    ('{ pick = ["tree", "tree", "tree"], tall = [1, 3, 2], mark = "color" }', "2"),
    ('{ pick = ["apple", "fish", "apple"], mark = "cross" }', "2"),
    ('{ pick = ["apple", "fish"], mark = "circle" }', "2"),
])
def test_things_to_pick_from_can_be_sized_to_compare_and_marked_in_other_ways(tmp_path, figure, answer):
    assert pack_file.load(write(tmp_path, acted(figure, answer)))["problem"][0]["answer"] == answer


@pytest.mark.parametrize("figure, message", [
    ('{ pick = ["apple", "fish"], mark = "tick" }', "mark is how the child marks the ones that fit: circle, cross, box, color, a colour by name, or number"),
    ('{ pick = ["apple", 4], mark = "color" }', "only a thing by name can be coloured in"),
    ('{ pick = ["apple", { objects = 3 }], mark = "color" }', "only a thing by name can be coloured in"),
    ('{ pick = ["tree", "tree", "tree"], tall = [1, 2] }', "tall gives one number for each thing"),
    ('{ pick = ["tree", "tree"], tall = [0.5, 2] }', "from 1 to 3"),
    ('{ pick = ["tree", "tree"], tall = [1, 4] }', "from 1 to 3"),
    ('{ pick = ["tree", "tree"], tall = [1, true] }', "from 1 to 3"),
    ('{ pick = ["tree", "tree"], long = "2" }', "long gives one number for each thing"),
    ('{ pick = ["tree", 4], tall = [1, 2] }', "only a thing by name can be drawn taller or longer"),
    ('{ pick = ["tree", "tree"], tall = [1, 2], long = [1, 2] }', "tall or long, not both"),
    ('{ match = [["apple", "fish"], ["fish", "apple"]], mark = "color" }', "a match picture takes match only"),
])
def test_a_broken_size_or_way_to_mark_is_refused_with_a_reason(tmp_path, figure, message):
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, acted(figure, "2" if "match" not in figure else "2, 1")))


def test_python_and_the_page_agree_on_how_a_part_is_filled_and_how_a_child_marks():
    import json
    import subprocess
    root = Path(pack_file.__file__).resolve().parent.parent
    script = "require('./web/core.js'); var f = require('./web/figures.js'); console.log(JSON.stringify([f.PAINTS, f.WAYS]))"
    done = subprocess.run(["node", "-e", script], cwd=root, capture_output=True, text=True, check=True)
    assert json.loads(done.stdout) == [list(pack_file.PAINTS), list(pack_file.WAYS)]


def things_in_the_guide():
    guide = (Path(pack_file.__file__).resolve().parent.parent / "reference" / "pack-format.md").read_text(encoding="utf-8")
    section = guide.split("\n## A thing of your own\n", 1)[1].split("\n## ", 1)[0]
    return section, section.split("```toml\n", 1)[1].split("```", 1)[0]


def test_the_guides_pack_that_draws_its_own_things_loads_and_every_answer_in_it_is_confirmed(tmp_path):
    import shutil
    import subprocess
    section, body = things_in_the_guide()
    path = write(tmp_path, body)
    pack = pack_file.load(path)
    assert len(pack["things"]) >= 3
    # Every thing it draws is used, one grows taller and one longer, and a child is asked to color.
    used = " ".join(text for _, text in pack_file._strings(pack["problem"], ""))
    for name, thing in pack["things"].items():
        assert name in used, name
    assert any("tall" in thing for thing in pack["things"].values()) and any("long" in thing for thing in pack["things"].values())
    figures = [problem["figure"] for problem in pack["problem"]]
    assert any(figure.get("mark") == "color" and "tall" in figure for figure in figures) and any("long" in figure for figure in figures)
    # The guide says what every fill is, and shows every shape.
    for word in pack_file.PAINTS + ("`tall`", "`long`", "a circle", "an oval", "a path"):
        assert word in section, word
    if shutil.which("node"):
        root = Path(pack_file.__file__).resolve().parent.parent
        done = subprocess.run(["node", str(root / "src" / "check_answers.mjs"), str(path)], capture_output=True, text=True)
        assert done.returncode == 0, done.stdout


# ---------- more ways to mark: a box, a colour by name, several at once, a number to write, any so many ----------

@pytest.mark.parametrize("figure, answer", [
    ('{ pick = ["square", "circle", "rectangle"], mark = "box" }', "1, 3"),
    ('{ pick = ["apple", "apple", "apple"], mark = "blue" }', "2"),
    ('{ pick = ["circle", "square", "circle", "square"], mark = ["circle", "cross"] }', "1, 3; 2, 4"),
    ('{ pick = ["tree", "tree", "tree"], tall = [1, 3, 2], mark = ["blue", "red"] }', "2; 1"),
    ('{ pick = ["circle", "square", "star"], mark = ["circle", "cross", "box"] }', "1; 2; 3"),
    ('{ pick = ["tree", "tree", "tree"], tall = [2, 1, 3], mark = "number" }', "2, 1, 3"),
    ('{ pick = [{ objects = 3 }, { objects = 5 }], mark = "number" }', "3, 5"),
    ('{ pick = ["apple", "apple", "apple", "apple", "apple"], mark = "color", any = 3 }', "3"),
    ('{ pick = ["apple", "apple", "apple", "apple", "apple"], mark = ["red", "green"], any = [3, 2] }', "3; 2"),
    ('{ pick = ["apple", "apple", "apple"], any = 2 }', "2"),
    ('{ objects = 12, as = "flower", mark = "circle", any = 7 }', "7"),
    ('{ objects = [3, 5, 2], as = ["circle", "star", "square"], scatter = true, mark = "cross" }', "4, 5, 6, 7, 8"),
    ('{ objects = [3, 2], as = ["circle", "square"], mark = ["circle", "box"] }', "1, 2, 3; 4, 5"),
    ('{ objects = 5, as = "apple", mark = "red" }', "1, 2"),
])
def test_a_picture_can_be_marked_in_more_ways(tmp_path, figure, answer):
    assert pack_file.load(write(tmp_path, acted(figure, answer)))["problem"][0]["answer"] == answer


@pytest.mark.parametrize("figure, answer, message", [
    ('{ pick = ["apple", "fish"], mark = [] }', "1", "mark is how the child marks"),
    ('{ pick = ["apple", "fish"], mark = ["circle"] }', "1", "a list of two or three"),
    ('{ pick = ["apple", "fish"], mark = ["circle", "cross", "box", "red"] }', "1", "a list of two or three"),
    ('{ pick = ["apple", "fish"], mark = ["circle", "circle"] }', "1; 2", "each way once"),
    ('{ pick = ["apple", "fish"], mark = ["circle", "number"] }', "1; 2", "number stands alone"),
    ('{ pick = ["apple", 4], mark = "red" }', "1", "only a thing by name can be coloured in"),
    ('{ pick = ["apple", 4], mark = ["circle", "red"] }', "1; 2", "only a thing by name can be coloured in"),
    ('{ pick = ["apple", "fish"], any = "yes" }', "1", "any is how many of the things to mark"),
    ('{ pick = ["apple", "fish"], any = true }', "1", "any is how many of the things to mark"),
    ('{ pick = ["apple", "fish"], any = 0 }', "0", "any is how many of the things to mark"),
    ('{ pick = ["apple", "apple", "apple"], any = 2 }', "3", 'so its answer is how many to mark: answer = "2"'),
    ('{ pick = ["apple", "apple", "apple"], mark = ["red", "green"], any = [2, 1] }', "1; 2", 'so its answer is how many to mark: answer = "2; 1"'),
    ('{ pick = ["tree", "tree"], mark = "number", any = 2 }', "1, 2", "any goes with marks"),
    ('{ pick = ["circle", "square", "circle"], mark = ["circle", "cross"] }', "1, 3", "gives the places for each in turn"),
    ('{ pick = ["circle", "square", "circle"], mark = ["circle", "cross"] }', "1, 3; 3", "No thing takes two marks"),
    ('{ pick = ["circle", "square", "circle"], mark = ["circle", "cross"] }', "1, 3; 4", "This picture has 3 things"),
    ('{ pick = ["circle", "square", "circle"], mark = ["circle", "cross"] }', "3, 1; 2", "in order"),
    ('{ pick = ["tree", "tree", "tree"], mark = "number" }', "1, 2", "one number for each of its 3 things"),
    ('{ pick = ["tree", "tree", "tree"], mark = "number" }', "1, 2, 300", "one number for each of its 3 things"),
    ('{ pick = ["apple", "apple", "apple"], any = 4 }', "4", "at most 3 in all"),
    ('{ pick = ["apple", "apple", "apple"], any = 2 }', "1, 2", "how many to mark"),
    ('{ pick = ["apple", "apple", "apple"], mark = ["red", "green"], any = 2 }', "2", "one number for each way"),
    ('{ pick = ["apple", "apple", "apple"], mark = ["red", "green"], any = [2, 2] }', "2; 2", "at most 3 in all"),
    ('{ objects = 5, mark = "number" }', "1", "a number to write goes with things to pick from"),
    ('{ objects = 5, any = 3 }', "3", "any goes with mark"),
    ('{ objects = 5, mark = "circle" }', "6", "This picture has 5 things"),
    ('{ objects = 5, mark = "circle" }', "five", "its answer says which ones to mark"),
    ('{ objects = 5, mark = "tick" }', "1", "mark is how the child marks"),
    ('{ pick = ["apple", { objects = 3, mark = "circle" }] }', "1", "a picture inside another is not marked"),
])
def test_a_broken_mark_or_an_answer_that_does_not_say_what_to_mark_is_refused(tmp_path, figure, answer, message):
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, acted(figure, answer)))


def test_objects_a_child_marks_take_no_choices_on_a_young_sheet(tmp_path):
    pack = YOUNG.replace('figure = { objects = 4, as = "frog" }', 'figure = { objects = 4, as = "frog", mark = "circle", any = 4 }')
    with pytest.raises(pack_file.PackError, match="is answered on its picture, so it takes no choices"):
        pack_file.load(write(tmp_path, pack))


# ---------- a scene: things set down where the pack says ----------

HOUSE = '{ thing = "house", at = [3, 2], size = 3 }, { thing = "ball", at = [3, 0.5] }, { thing = "cat", at = [6, 2], turn = 90 }'


@pytest.mark.parametrize("figure, answer", [
    ('{ scene = [' + HOUSE + '] }', None),
    ('{ scene = [{ thing = "big red ball", at = [0, 0] }] }', None),
    ('{ scene = [{ thing = "fish", at = [4, 1], long = 5, tall = 1.5 }, { label = "A", at = [1, 2] }, { line = [0, 0, 6, 0] }, '
     '{ line = [0, 1, 6, 1], as = "dashed" }, { line = [0, 2, 6, 2], as = "arrow" }, { ten_frame = 7, at = [3, 4] }, { card = 3, at = [8, 4] }] }', None),
    ('{ scene = [{ thing = "ball", at = [1, 1] }], room = [8, 4], grid = true }', None),
    ('{ scene = [{ thing = "ball", at = [12.5, 1] }], room = [14, 10] }', None),
    ('{ scene = [' + HOUSE + '], mark = "circle" }', "2"),
    ('{ scene = [' + HOUSE + '], mark = ["red", "cross"] }', "2; 3"),
    ('{ scene = [{ label = "x", at = [0, 0] }, ' + HOUSE + ', { objects = 3, at = [9, 1] }], mark = "box" }', "2, 5"),
    ('{ pick = [{ scene = [' + HOUSE + '] }, { scene = [{ thing = "ball", at = [1, 1] }] }] }', "1"),
])
def test_a_scene_is_accepted(tmp_path, figure, answer):
    body = with_box(figure) if answer is None else acted(figure, answer)
    assert "scene" in str(pack_file.load(write(tmp_path, body))["problem"][0]["figure"])


@pytest.mark.parametrize("figure, answer, message", [
    ('{ scene = [] }', None, "scene is 1 to 40 things"),
    ('{ scene = ["ball"] }', None, "each a table"),
    ('{ scene = [{ at = [1, 1] }] }', None, "says what it is"),
    ('{ scene = [{ thing = "ball", label = "A", at = [1, 1] }] }', None, "says what it is"),
    ('{ scene = [{ thing = "ball" }] }', None, "at is where"),
    ('{ scene = [{ thing = "ball", at = [1] }] }', None, "at is where"),
    ('{ scene = [{ thing = "ball", at = [20, 1] }] }', None, "from 0 to 14 across and from 0 to 10 up"),
    ('{ scene = [{ thing = "ball", at = [9, 1] }], room = [8, 4] }', None, "from 0 to 8 across and from 0 to 4 up"),
    ('{ scene = [{ thing = "dragon", at = [1, 1] }] }', None, "'dragon' is not a thing the kit draws"),
    ('{ scene = [{ thing = "ball", at = [1, 1], size = 0 }] }', None, "size is how many units across"),
    ('{ scene = [{ thing = "ball", at = [1, 1], size = 20 }] }', None, "size is how many units across"),
    ('{ scene = [{ thing = "ball", at = [1, 1], turn = "left" }] }', None, "turn is so many degrees"),
    ('{ scene = [{ thing = "ball", at = [1, 1], tall = 9 }] }', None, "from 1 to 8"),
    ('{ scene = [{ thing = "ball", at = [1, 1], color = "red" }] }', None, "takes thing, at, size, turn, tall and long only"),
    ('{ scene = [{ label = "a label too long for it", at = [1, 1] }] }', None, "at most 12 characters"),
    ('{ scene = [{ label = "A", at = [1, 1], size = 2 }] }', None, "takes label and at only"),
    ('{ scene = [{ line = [0, 0, 6] }] }', None, "line is"),
    ('{ scene = [{ line = [0, 0, 6, 0], as = "dotted" }] }', None, 'as is "dashed" or "arrow"'),
    ('{ scene = [{ ruler = 6, at = [1, 1] }] }', None, "says what it is"),
    ('{ scene = [{ scene = [{ thing = "ball", at = [1, 1] }], at = [1, 1] }] }', None, "says what it is"),
    ('{ scene = [{ objects = 3, mark = "circle", at = [1, 1] }] }', None, "a picture inside another is not marked"),
    ('{ scene = [{ thing = "ball", at = [1, 1] }], room = [0, 4] }', None, "room is"),
    ('{ scene = [{ thing = "ball", at = [1, 1] }], room = [8, 40] }', None, "room is"),
    ('{ scene = [{ thing = "ball", at = [1, 1] }], grid = true }', None, "grid rules the room"),
    ('{ scene = [{ thing = "ball", at = [1, 1] }], room = [8, 4], grid = "yes" }', None, "grid is true or false"),
    ('{ scene = [' + HOUSE + '], mark = "number" }', "1, 2, 3", "a number to write goes with things to pick from"),
    ('{ scene = [' + HOUSE + ', { card = 3, at = [8, 4] }], mark = "color" }', "1", "only a thing by name can be coloured in"),
    ('{ scene = [' + HOUSE + '], mark = "circle", any = 1 }', "1", "takes scene, room, grid and mark only"),
    ('{ scene = [' + HOUSE + ', { label = "x", at = [0, 0] }], mark = "circle" }', "4", "place 4 in the scene is a label or a line"),
    ('{ scene = [' + HOUSE + '], mark = "circle" }', "4", "This picture has 3 things"),
])
def test_a_broken_scene_is_refused_with_a_reason(tmp_path, figure, answer, message):
    with pytest.raises(pack_file.PackError, match=re.escape(message)):
        pack_file.load(write(tmp_path, with_box(figure) if answer is None else acted(figure, answer)))


def test_a_scene_can_hold_a_thing_the_pack_draws_itself(tmp_path):
    figure = '{ scene = [{ thing = "candle", at = [1, 1], tall = 2 }, { thing = "red candle", at = [3, 1] }], mark = "circle" }'
    pack = pack_file.load(write(tmp_path, acted(figure, "1") + CANDLE))
    assert pack["problem"][0]["figure"]["scene"][0]["thing"] == "candle"


# ---------- a standard from anywhere: another state's, a pre-K framework, a school's own ----------

STANDARD = """
[[standard]]
code = "K.CC.B.4"
from = "Common Core State Standards for Mathematics"
text = "Understand the relationship between numbers and quantities; connect counting to cardinality."
"""
FLORIDAS = re.search(r"^benchmarks = .*$", GOOD, re.M).group(0)


def test_a_pack_can_cite_a_standard_from_anywhere_with_its_wording(tmp_path):
    pack = pack_file.load(write(tmp_path, GOOD + STANDARD))
    assert pack["standard"][0]["code"] == "K.CC.B.4"
    alone = GOOD.replace(FLORIDAS, "benchmarks = []") + STANDARD.replace('code = "K.CC.B.4"\n', "")
    assert pack_file.load(write(tmp_path, alone))["standard"][0]["from"].startswith("Common Core")


@pytest.mark.parametrize("standard, message", [
    ('standard = "K.CC.B.4"\n', "standard is one to six"),
    ('[[standard]]\ncode = "K.CC.B.4"\ntext = "Count."\n', "from says whose standard it is"),
    ('[[standard]]\nfrom = "Common Core"\n', "text is the standard's own wording"),
    ('[[standard]]\nfrom = "Common Core"\ntext = ""\n', "text is the standard's own wording"),
    ('[[standard]]\nfrom = "Common Core"\ntext = "' + "x" * 601 + '"\n', "at most 600 characters"),
    ('[[standard]]\ncode = 4\nfrom = "Common Core"\ntext = "Count."\n', "code is the standard's code"),
    ('[[standard]]\ncode = "' + "K" * 41 + '"\nfrom = "Common Core"\ntext = "Count."\n', "at most 40 characters"),
    ('[[standard]]\nfrom = "Common Core"\ntext = "Count."\ngrade = "K"\n', "takes code, from and text only"),
    ('[[standard]]\nfrom = "Common Core"\ntext = "Count."\n' * 7, "standard is one to six"),
])
def test_a_broken_standard_is_refused_with_a_reason(tmp_path, standard, message):
    body = standard + GOOD if standard.startswith("standard =") else GOOD + standard
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, body))


def test_a_code_that_is_not_floridas_is_pointed_to_the_table_for_other_standards(tmp_path):
    with pytest.raises(pack_file.PackError, match=r"K\.CC\.B\.4.*A standard from anywhere else goes in a \[\[standard\]\] table"):
        pack_file.load(write(tmp_path, GOOD.replace(FLORIDAS, 'benchmarks = ["K.CC.B.4"]')))


def test_a_pack_in_another_language_that_cites_such_a_standard_gives_the_word_for_standards(tmp_path):
    words = "\n".join(f'{key} = "x {{}}"' if key == "grade" else f'{key} = "x"' for key in pack_file.WORDS)
    haitian = re.sub(r"(?m)^(\s*)es = ", r"\1ht = ", re.sub(r"(?m)^\s*en = .*\n", "", GOOD)).replace('langs = ["en", "es"]', 'langs = ["ht"]')
    assert pack_file.load(write(tmp_path, haitian + "\n[words.ht]\n" + words))
    with pytest.raises(pack_file.PackError, match=r"\[words.ht\] is missing: standards"):
        pack_file.load(write(tmp_path, haitian + STANDARD + "\n[words.ht]\n" + words))
    assert pack_file.load(write(tmp_path, haitian + STANDARD + "\n[words.ht]\n" + words + '\nstandards = "Estanda yo"'))


def test_the_guide_shows_how_to_cite_a_standard_from_anywhere(tmp_path):
    guide = (Path(pack_file.__file__).resolve().parent.parent / "reference" / "pack-format.md").read_text(encoding="utf-8")
    section = guide.split("\n## Standards\n", 1)[1].split("\n## ", 1)[0]
    shown = re.search(r"```toml\n(.*?)```", section, re.S).group(1)
    assert pack_file.load(write(tmp_path, GOOD + shown))["standard"][0]["from"]
    assert "--grade PK" in section and "never" in section, "it says where pre-K standards are, and not to write a code from memory"


# ---------- a spinner ----------

@pytest.mark.parametrize("figure", ['{ spinner = [1, 2] }', '{ spinner = ["red", "blue", "red", "green"] }',
                                    '{ spinner = ["apple", "blue fish", 3, "yellow", 5, 6, 7, 8] }'])
def test_a_spinner_is_accepted(tmp_path, figure):
    assert "spinner" in pack_file.load(write(tmp_path, with_box(figure)))["problem"][0]["figure"]


@pytest.mark.parametrize("figure, message", [
    ('{ spinner = [1] }', "spinner lists its 2 to 8 equal parts"),
    ('{ spinner = [1, 2, 3, 4, 5, 6, 7, 8, 9] }', "spinner lists its 2 to 8 equal parts"),
    ('{ spinner = 4 }', "spinner lists its 2 to 8 equal parts"),
    ('{ spinner = [1, 2.5] }', "spinner lists its 2 to 8 equal parts"),
    ('{ spinner = [1, { card = 2 }] }', "spinner lists its 2 to 8 equal parts"),
    ('{ spinner = [1, "dragon"] }', "is not a thing the kit draws"),
    ('{ spinner = [1, 2], mark = "circle" }', "a spinner picture takes spinner only"),
])
def test_a_broken_spinner_is_refused_with_a_reason(tmp_path, figure, message):
    with pytest.raises(pack_file.PackError, match=re.escape(message)):
        pack_file.load(write(tmp_path, with_box(figure)))


# ---------- pages to print and use with the hands: cards to cut out, a board, a mat ----------

CARDS = """
[[material]]
across = 4
copies = 2
pieces = [1, 2, 3, { card = 1 }, { card = 2 }, { card = 3 }, "red apple", { label = { en = "three" } }]
[material.title]
en = "Number cards and dot cards"
[material.note]
en = "Print on card. Cut along the dashed lines."
"""
BOARD = """
[[material]]
cut = false
pieces = [{ path = 10 }, { spinner = [1, 2] }]
[material.title]
en = "The board and the spinner"
"""


def test_a_pack_can_have_pages_of_pieces_to_cut_out_and_boards_to_use_whole(tmp_path):
    pack = pack_file.load(write(tmp_path, YOUNG + CARDS + BOARD))
    assert [len(material["pieces"]) for material in pack["material"]] == [8, 2]
    assert pack["material"][1]["cut"] is False


@pytest.mark.parametrize("change, message", [
    (lambda s: s.replace("pieces = [1, 2, 3,", "pieces = [1, 2, 3.5,"), "Material 1: a piece is a thing by name"),
    (lambda s: s.replace('"red apple"', '"red dragon"'), "'dragon' is not a thing the kit draws"),
    (lambda s: s.replace("{ card = 1 }", "{ card = 11 }"), "Material 1, piece 4: card is the number"),
    (lambda s: s.replace("{ card = 1 }", '{ pick = ["apple", "fish"] }'), "a piece is a thing by name"),
    (lambda s: s.replace("{ card = 1 }", '{ objects = 3, mark = "circle" }'), "a piece is not marked"),
    (lambda s: s.replace('{ label = { en = "three" } }', '{ label = { es = "tres" } }'), "is given in each of the pack's languages and no other"),
    (lambda s: s.replace('{ label = { en = "three" } }', '{ label = { en = "' + "x" * 25 + '" } }'), "at most 24 characters"),
    (lambda s: s.replace("pieces = [1, 2, 3, { card = 1 }, { card = 2 }, { card = 3 }, \"red apple\", { label = { en = \"three\" } }]", "pieces = []"),
     "pieces lists 1 to 48"),
    (lambda s: s.replace("across = 4", "across = 7"), "across is how many pieces go in a row, a whole number from 1 to 6"),
    (lambda s: s.replace("copies = 2", "copies = 0"), "copies is how many times to print the set, a whole number from 1 to 6"),
    (lambda s: s.replace("copies = 2", "copies = 2\ncut = 1"), "cut is true or false"),
    (lambda s: s.replace("[material.title]\nen = \"Number cards and dot cards\"\n", ""), "Material 1 needs a title in en"),
    (lambda s: s.replace("across = 4", "across = 4\nshape = \"round\""), "Material 1 takes pieces, across, copies, cut, title and note only"),
    (lambda s: s + CARDS * 6, "a pack has at most 6"),
    (lambda s: s.replace("copies = 2", "copies = 6").replace("pieces = [1, 2, 3,", "pieces = [" + "4, " * 40 + "1, 2, 3,"), "more than 96 pieces"),
])
def test_a_broken_page_of_pieces_is_refused_with_a_reason(tmp_path, change, message):
    with pytest.raises(pack_file.PackError, match=re.escape(message)):
        pack_file.load(write(tmp_path, YOUNG + change(CARDS)))


# ---------- an activity for an adult to lead, on a card ----------

ACTIVITY = """
[[activity]]
minutes = 10
[activity.title]
en = "Hide and count"
[activity.goal]
en = "Say how many are in a small group without counting them one by one."
[activity.need]
en = ["5 counters", "a cup"]
[activity.how]
en = ["Put 2 counters under the cup.", "Lift the cup for a moment. Ask how many.", "Change the number and play again."]
[activity.ask]
en = ["How many did you see?", "How do you know?"]
[activity.watch]
en = "A child who counts each one by pointing is not yet seeing the group at a glance."
[activity.easier]
en = "Stay with 1, 2 and 3."
[activity.harder]
en = "Go up to 5, or show two small groups."
"""


def test_a_pack_can_have_activity_cards_for_the_adult(tmp_path):
    pack = pack_file.load(write(tmp_path, YOUNG + ACTIVITY))
    assert pack["activity"][0]["how"]["en"][0].startswith("Put 2")
    bare = re.sub(r"\[activity\.(ask|watch|easier|harder)\]\nen = .*\n", "", ACTIVITY).replace("minutes = 10\n", "")
    assert pack_file.load(write(tmp_path, YOUNG + bare))["activity"][0].get("ask") is None


@pytest.mark.parametrize("change, message", [
    (lambda s: s.replace('[activity.title]\nen = "Hide and count"\n', ""), "Activity 1 needs a title in en"),
    (lambda s: s.replace("[activity.goal]\nen = \"Say how many are in a small group without counting them one by one.\"\n", ""), "Activity 1 needs a goal in en"),
    (lambda s: s.replace('en = ["5 counters", "a cup"]', 'en = "5 counters"'), "Activity 1 needs need in en"),
    (lambda s: s.replace('en = ["Put 2 counters under the cup.", "Lift the cup for a moment. Ask how many.", "Change the number and play again."]', 'en = []'),
     "Activity 1 needs how in en"),
    (lambda s: s.replace('en = ["How many did you see?", "How do you know?"]', 'en = [' + '"Why?", ' * 9 + ']'), "at most 8 lines"),
    (lambda s: s.replace("minutes = 10", "minutes = 0"), "minutes is about how long it takes, a whole number from 1 to 60"),
    (lambda s: s.replace("minutes = 10", 'minutes = 10\nlevel = "practice"'), "Activity 1 takes title, goal, need, how, ask, watch, easier, harder and minutes only"),
    (lambda s: s * 7, "a pack has at most 6"),
])
def test_a_broken_activity_card_is_refused_with_a_reason(tmp_path, change, message):
    with pytest.raises(pack_file.PackError, match=re.escape(message)):
        pack_file.load(write(tmp_path, YOUNG + change(ACTIVITY)))


def test_a_pack_can_be_things_to_do_and_to_cut_out_with_no_worksheet(tmp_path):
    top = YOUNG.split("[[problem]]", 1)[0]
    pack = pack_file.load(write(tmp_path, top + ACTIVITY + CARDS))
    assert "problem" not in pack and pack["activity"] and pack["material"]
    with pytest.raises(pack_file.PackError, match="has nothing in it: no problems, no activity and no material"):
        pack_file.load(write(tmp_path, top))
    older = GOOD.split("[example]", 1)[0]
    assert pack_file.load(write(tmp_path, older + ACTIVITY.replace('en = ', 'es = "x"\nen = ').replace('es = "x"\nen = [', 'es = ["x"]\nen = [')))


def test_a_pack_in_another_language_with_cards_or_pages_to_cut_out_gives_their_words(tmp_path):
    haitian = (YOUNG + ACTIVITY + CARDS).replace('langs = ["en"]', 'langs = ["ht"]').replace("\nen = ", "\nht = ").replace("{ en = ", "{ ht = ")
    words = "\n".join(f'{key} = "x {{}}"' if key == "grade" else f'{key} = "x"' for key in pack_file.WORDS + pack_file.WORDS_OPEN + pack_file.WORDS_KINDERGARTEN + pack_file.WORDS_YOUNG)
    with pytest.raises(pack_file.PackError, match=r"\[words.ht\] is missing: activity, goal, need, how, ask, watch, easier, harder, minutes, materials, cutOut"):
        pack_file.load(write(tmp_path, haitian + "\n[words.ht]\n" + words))
    more = "\n".join(f'{key} = "x"' for key in pack_file.WORDS_ACTIVITY + pack_file.WORDS_MATERIAL)
    with pytest.raises(pack_file.PackError, match=r"\[words.ht\] minutes needs \{\} where the number goes"):
        pack_file.load(write(tmp_path, haitian + "\n[words.ht]\n" + words + "\n" + more))
    assert pack_file.load(write(tmp_path, haitian + "\n[words.ht]\n" + words + "\n" + more.replace('minutes = "x"', 'minutes = "x {}"')))


def test_the_answer_checker_says_a_pack_with_no_worksheet_has_no_answers_to_check(tmp_path):
    import subprocess
    script = Path(pack_file.__file__).with_name("check_answers.mjs")
    hands = YOUNG.split("[[problem]]", 1)[0] + ACTIVITY + CARDS
    done = subprocess.run(["node", str(script), str(write(tmp_path, hands))], capture_output=True, text=True)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "No answers to check: this pack has no worksheet. No program checks an activity card or a page to print." in done.stdout
    assert "0 of 0" not in done.stdout


def hands_on_pack_in_the_guide():
    guide = (Path(pack_file.__file__).resolve().parent.parent / "reference" / "pack-format.md").read_text(encoding="utf-8")
    section = guide.split("\n## Things to do and things to print\n", 1)[1].split("\n## ", 1)[0]
    return section, section.split("```toml\n", 1)[1].split("```", 1)[0]


def test_the_guides_hands_on_pack_loads_and_the_guide_names_every_setting(tmp_path):
    section, body = hands_on_pack_in_the_guide()
    pack = pack_file.load(write(tmp_path, body))
    assert "problem" not in pack and pack["activity"] and len(pack["material"]) >= 2
    assert pack["standard"][0]["code"].startswith("V."), "it cites a pre-K standard, in a [[standard]] table"
    for setting in pack_file.MATERIAL + pack_file.ACTIVITY:
        assert f"`{setting}`" in section, f"the guide does not explain {setting}"
    assert "No program checks" in section


def test_the_command_line_says_what_a_pack_holds(tmp_path, capsys):
    assert pack_file.main([str(write(tmp_path, GOOD))]) == 0
    assert "The pack is well formed: 1 problem. The page checks every answer when it opens." in capsys.readouterr().out
    hands = YOUNG.split("[[problem]]", 1)[0] + ACTIVITY + CARDS + BOARD
    assert pack_file.main([str(write(tmp_path, hands))]) == 0
    said = capsys.readouterr().out
    assert "The pack is well formed: 1 activity card, 2 pages to print." in said and "problem" not in said
    assert "No program checks an activity card or a page to print: build the page and look at them." in said
    assert pack_file.main([str(write(tmp_path, YOUNG + ACTIVITY))]) == 0
    assert "3 problems, 1 activity card. The page checks every answer when it opens." in capsys.readouterr().out


# ---------- graphs drawn from data, a plane with axes, a chart of numbers, and geometry set down in a scene ----------

@pytest.mark.parametrize("figure", [
    '{ bar_graph = [["dogs", 7], ["cats", 4]] }',
    '{ bar_graph = [["Mon", 20], ["Tue", 35], ["Wed", 0]], step = 10, top = 50, title = "Books read", axes = ["Day", "Books"] }',
    '{ bar_graph = [["0-9", 3], ["10-19", 6], ["20-29", 4]], joined = true }',
    '{ bar_graph = [["a", 0], ["b", 0]], top = 10, step = 2 }',
    '{ bar_graph = [["red", 3], ["blue", 5]], title = { en = "Our colors", es = "Nuestros colores" }, axes = [{ en = "Color", es = "Color" }, "n"] }',
    '{ line_plot = [1, 2, 2, 3, 3, 3, 5], scale = [0, 6] }',
    '{ line_plot = ["1/2", "1/2", "3/4", 1, "1 1/4"], scale = [0, 2], step = "1/4", title = "Leaf lengths" }',
    '{ line_plot = [], scale = [0, 10] }',
    '{ plane = [[0, 10], [0, 10]] }',
    '{ plane = [[-5, 5], [-5, 5]], points = [[2, 3, "A"], [-4, 1, "B"], [0, -2], ["1/2", "2.5"]] }',
    '{ plane = [[0, 10], [0, 50]], step = [1, 5], axes = ["Hours", "Miles"], lines = [[0, 0, 2, 10]] }',
    '{ plane = [[-4, 4], [-5, 5]], curves = [{ poly = [-4, 0, 1] }], segments = [[-2, 0, 2, 0]] }',
    '{ plane = [[-4, 4], [-2, 6]], curves = [{ through = [[-4, 4], [0, 0], [4, 4]] }, { poly = ["0.5", 1] }] }',
    '{ number_chart = [1, 100] }',
    '{ number_chart = [1, 120], missing = [34, 57, 99], shade = [10, 20, 30] }',
    '{ number_chart = [0, 49], across = 5 }',
])
def test_a_graph_a_plane_or_a_chart_of_numbers_is_accepted(tmp_path, figure):
    kind = figure.split()[1]
    assert kind in pack_file.load(write(tmp_path, with_box(figure)))["problem"][0]["figure"]


@pytest.mark.parametrize("figure, message", [
    ('{ bar_graph = [["dogs", 7]] }', "bar_graph is 2 to 8 bars"),
    ('{ bar_graph = "dogs" }', "bar_graph is 2 to 8 bars"),
    ('{ bar_graph = [["dogs", 7], ["cats", 2.5]] }', "a bar stands for a whole number from 0 to 10000"),
    ('{ bar_graph = [["dogs", 7], ["cats", -1]] }', "a bar stands for a whole number from 0 to 10000"),
    ('{ bar_graph = [["dogs", 7], ["cats", 4]], step = 0 }', "step is what each line of the scale counts"),
    ('{ bar_graph = [["dogs", 70], ["cats", 4]] }', "would have 70 lines"),
    ('{ bar_graph = [["dogs", 7], ["cats", 4]], top = 5 }', "top is the number the scale ends on"),
    ('{ bar_graph = [["dogs", 7], ["cats", 4]], step = 2, top = 9 }', "top is the number the scale ends on"),
    ('{ bar_graph = [["dogs", 0], ["cats", 0]] }', "Every bar is 0, so say where the scale ends"),
    ('{ bar_graph = [["dogs", 7], ["cats", 4]], axes = "Pets" }', "axes names the two sides of the graph"),
    ('{ bar_graph = [["dogs", 7], ["cats", 4]], joined = "yes" }', "joined is true or false"),
    ('{ bar_graph = [["dogs", 7], ["cats", 4]], each = 2 }', "a bar_graph picture takes bar_graph, step, top, title, axes, joined, flat and legend only"),
    ('{ line_plot = [1, 2], step = 1 }', "scale is where its number line starts and ends"),
    ('{ line_plot = [1, 2], scale = [6, 0] }', "scale gives the smaller number first"),
    ('{ line_plot = [1, 7], scale = [0, 6] }', "7 is not between 0 and 6"),
    ('{ line_plot = [1, "1/2"], scale = [0, 6] }', "1/2 is not on a tick"),
    ('{ line_plot = [1, 2], scale = [0, 60] }', "at most 24 of them"),
    ('{ line_plot = 3, scale = [0, 6] }', "line_plot lists its data"),
    ('{ line_plot = [' + ", ".join(["2"] * 11) + '], scale = [0, 6] }', "at most 10 marks over one number"),
    ('{ line_plot = [1, 1.5], scale = [0, 6] }', 'write a value 1.5 in quotes'),
    ('{ plane = [0, 10] }', "plane is [[x from, x to], [y from, y to]]"),
    ('{ plane = [[0, 10], [5, 5]] }', "plane is [[x from, x to], [y from, y to]]"),
    ('{ plane = [[0, 100], [0, 10]] }', "at most 20 of them"),
    ('{ plane = [[0, 10], [0, 10]], step = 3 }', "step is [x step, y step]"),
    ('{ plane = [[0, 10], [0, 10]], step = [3, 1] }', "must cut the plane into whole steps"),
    ('{ plane = [[0, 10], [0, 10]], points = [[11, 2]] }', "is not on the plane"),
    ('{ plane = [[0, 10], [0, 10]], points = [[1, 2, 3, 4]] }', "a point is [x, y] or [x, y, name]"),
    ('{ plane = [[0, 10], [0, 10]], points = [[1.5, 2]] }', "write x 1.5 in quotes"),
    ('{ plane = [[0, 10], [0, 10]], segments = [[1, 1, 1, 1]] }', "a segment is [x1, y1, x2, y2], between two different points"),
    ('{ plane = [[0, 10], [0, 10]], lines = [[1, 1, 2]] }', "a line is [x1, y1, x2, y2], two different points it passes through"),
    ('{ plane = [[0, 10], [0, 10]], lines = [[0, 0, 1, 1], [0, 0, 1, 2], [0, 0, 1, 3], [0, 0, 1, 4], [0, 0, 1, 5]] }', "lines is up to 4"),
    ('{ plane = [[0, 10], [0, 10]], curves = [{ poly = [1] }] }', "poly lists 2 to 5 numbers"),
    ('{ plane = [[0, 10], [0, 10]], curves = [{ through = [[1, 1]] }] }', "through lists 2 to 60 points"),
    ('{ plane = [[0, 10], [0, 10]], curves = [{ poly = [0, 1], through = [[1, 1], [2, 2]] }] }', "a curve is { poly = [...] } or { through = [...] }"),
    ('{ plane = [[0, 10], [0, 10]], axes = ["x"] }', "axes names the two axes"),
    ('{ number_chart = [1, 500] }', "at most 120 numbers"),
    ('{ number_chart = [10, 1] }', "number_chart is [from, to]"),
    ('{ number_chart = 100 }', "number_chart is [from, to]"),
    ('{ number_chart = [1, 100], across = 1 }', "across is how many numbers go in a row"),
    ('{ number_chart = [1, 100], missing = [101] }', "missing lists numbers of the chart"),
    ('{ number_chart = [1, 100], missing = [5, 5] }', "missing lists numbers of the chart"),
    ('{ number_chart = [1, 100], shade = "tens" }', "shade lists numbers of the chart"),
])
def test_a_broken_graph_plane_or_chart_of_numbers_is_refused_with_a_reason(tmp_path, figure, message):
    with pytest.raises(pack_file.PackError, match=re.escape(message)):
        pack_file.load(write(tmp_path, with_box(figure)))


@pytest.mark.parametrize("figure, key_figure", [
    ('{ bar_graph = [["dogs", 7], ["cats", 0]], top = 10 }', '{ bar_graph = [["dogs", 7], ["cats", 4]], top = 10 }'),
    ('{ line_plot = [], scale = [0, 6] }', '{ line_plot = [1, 2, 2], scale = [0, 6] }'),
    ('{ plane = [[0, 10], [0, 10]] }', '{ plane = [[0, 10], [0, 10]], points = [[3, 4, "{}"]] }'),
    ('{ number_chart = [1, 100], missing = [34] }', '{ number_chart = [1, 100], shade = [34] }'),
])
def test_a_graph_left_for_the_student_can_be_drawn_finished_on_the_key(tmp_path, figure, key_figure):
    problem = pack_file.load(write(tmp_path, with_pictures(figure, key_figure)))["problem"][0]
    assert "key_figure" in problem and "figure" in problem


GEOMETRY = [
    '{ polygon = [[1, 1], [5, 1], [2, 4]] }',
    '{ polygon = [[1, 1], [3, 1], [3, 3], [1, 3]], fill = "blue" }, { polygon = [[3, 1], [5, 1], [5, 3], [3, 3]], as = "dashed" }',
    '{ circle = 2, at = [3, 3] }, { dot = "O", at = [3, 3] }, { line = [3, 3, 5, 3] }, { label = "4 cm", at = [4, 3.4] }',
    '{ circle = 1.5, at = [3, 3], fill = "yellow", as = "dashed" }, { dot = "", at = [3, 3] }',
    '{ arc = [0, 40], at = [1, 1], rays = 4 }, { label = "40°", at = [2.4, 1.5] }',
    '{ arc = [0, 90], at = [1, 1], as = "square", size = 0.4 }, { arc = [-30, 200], at = [5, 3], size = 1 }',
]


@pytest.mark.parametrize("items", GEOMETRY)
def test_a_scene_takes_a_shape_by_its_corners_a_circle_an_arc_and_a_dot(tmp_path, items):
    assert "scene" in pack_file.load(write(tmp_path, with_box("{ scene = [" + items + "] }")))["problem"][0]["figure"]


def test_a_shape_a_circle_or_an_angle_in_a_scene_can_be_marked(tmp_path):
    angles = '{ arc = [0, 40], at = [1, 1], rays = 2 }, { arc = [0, 90], at = [5, 1], rays = 2 }, { polygon = [[8, 1], [10, 1], [9, 3]] }, { circle = 1, at = [12, 2] }'
    figure = "{ scene = [" + angles + '], mark = "circle" }'
    assert "scene" in pack_file.load(write(tmp_path, acted(figure, "2")))["problem"][0]["figure"]
    with pytest.raises(pack_file.PackError, match="only a thing by name can be coloured in"):
        pack_file.load(write(tmp_path, acted(figure.replace('"circle" }', '"color" }'), "2")))


@pytest.mark.parametrize("items, message", [
    ('{ polygon = [[1, 1], [5, 1]] }', "polygon is 3 to 12 corners"),
    ('{ polygon = [[1, 1], [5, 1], [50, 4]] }', "polygon is 3 to 12 corners"),
    ('{ polygon = [[1, 1], [5, 1], [2, 4]], fill = "sparkly" }', "fill is a colour by name"),
    ('{ polygon = [[1, 1], [5, 1], [2, 4]], as = "arrow" }', 'as is "dashed"'),
    ('{ polygon = [[1, 1], [5, 1], [2, 4]], at = [1, 1] }', "a polygon takes polygon, fill and as only"),
    ('{ circle = 0, at = [3, 3] }', "circle is its radius"),
    ('{ circle = 2 }', "at is where its middle goes"),
    ('{ circle = 2, at = [3, 3], size = 2 }', "a circle takes circle, at, fill and as only"),
    ('{ arc = [40, 0], at = [1, 1] }', "arc is [from, to]"),
    ('{ arc = [0, 400], at = [1, 1] }', "arc is [from, to]"),
    ('{ arc = [0, 40], at = [1, 1], as = "square" }', 'as = "square" is the mark of a right angle'),
    ('{ arc = [0, 40], at = [1, 1], rays = 0 }', "rays is how long its two sides are drawn"),
    ('{ arc = [0, 40], at = [1, 1], size = 9 }', "size is how far from the point the arc is drawn"),
    ('{ arc = [0, 40], at = [1, 1], fill = "red" }', "an arc takes arc, at, size, rays and as only"),
    ('{ dot = 3, at = [1, 1] }', "dot is the point's name"),
    ('{ dot = "A", at = [1, 1], size = 2 }', "a dot takes dot and at only"),
])
def test_a_broken_shape_circle_arc_or_dot_in_a_scene_is_refused_with_a_reason(tmp_path, items, message):
    with pytest.raises(pack_file.PackError, match=re.escape(message)):
        pack_file.load(write(tmp_path, with_box("{ scene = [" + items + "] }")))


@pytest.mark.parametrize("figure", [
    '{ circle_graph = [["dogs", 6], ["cats", 4], ["fish", 2]] }',
    '{ circle_graph = [["walk", 50], ["bus", 30], ["car", 20]], numbers = false, title = "How we get to school" }',
    '{ circle_graph = [[{ en = "dogs", es = "perros" }, 1], ["b", 1], ["c", 1], ["d", 1], ["e", 1], ["f", 1], ["g", 1], ["h", 1]] }',
    '{ box_plot = [2, 5, 7, 9, 12], scale = [0, 14], step = 2 }',
    '{ box_plot = ["1.5", "2.5", 3, "4.5", 6], scale = [0, 6], title = "Hours of sleep" }',
    '{ box_plot = [3, 3, 5, 8, 8], scale = [0, 10] }',
])
def test_a_circle_graph_or_a_box_plot_is_accepted(tmp_path, figure):
    kind = figure.split()[1]
    assert kind in pack_file.load(write(tmp_path, with_box(figure)))["problem"][0]["figure"]


@pytest.mark.parametrize("figure, message", [
    ('{ circle_graph = [["dogs", 6]] }', "circle_graph is 2 to 8 parts"),
    ('{ circle_graph = [["dogs", 6], ["cats", 0]] }', "a part of a circle graph stands for a whole number from 1 to 10000"),
    ('{ circle_graph = [["dogs", 6], ["cats", 4]], numbers = "no" }', "numbers is true or false"),
    ('{ circle_graph = [["dogs", 6], ["cats", 4]], step = 2 }', "a circle_graph picture takes circle_graph, numbers and title only"),
    ('{ box_plot = [2, 5, 7, 9], scale = [0, 14] }', "box_plot is its five numbers"),
    ('{ box_plot = [2, 9, 7, 5, 12], scale = [0, 14] }', "box_plot is its five numbers"),
    ('{ box_plot = [2, 5, 7, 9, 12] }', "scale is where its number line starts and ends"),
    ('{ box_plot = [2, 5, 7, 9, 20], scale = [0, 14] }', "20 is not between 0 and 14"),
    ('{ box_plot = [2, 5, 7, 9, 12], scale = [0, 140] }', "at most 24 of them"),
    ('{ box_plot = [2, 5, 7.5, 9, 12], scale = [0, 14] }', "write a value 7.5 in quotes"),
])
def test_a_broken_circle_graph_or_box_plot_is_refused_with_a_reason(tmp_path, figure, message):
    with pytest.raises(pack_file.PackError, match=re.escape(message)):
        pack_file.load(write(tmp_path, with_box(figure)))



# ---------- a bar graph on its side or with several bars to a name, an inequality on a line, a protractor, a solid ----------

@pytest.mark.parametrize("figure", [
    '{ bar_graph = [["dogs", 7], ["cats", 4]], flat = true }',
    '{ bar_graph = [["Mon", 20, 15], ["Tue", 35, 30]], step = 5, legend = ["Grade 3", "Grade 4"] }',
    '{ bar_graph = [["Mon", 2, 1, 3], ["Tue", 3, 3, 0]], legend = ["a", { en = "b", es = "b" }, "c"], flat = true }',
    '{ line = [-5, 5], shade = [[3, "right", "open"]] }',
    '{ line = [-5, 5], shade = [[-1, 3, "open", "closed"]] }',
    '{ line = [0, 10], shade = [[2, "left"], [7, "right", "open"]] }',
    '{ line = [0, 2], step = "1/4", shade = [["1/2", "1 1/2"]] }',
    '{ protractor = 40 }',
    '{ protractor = [30, 100] }',
    '{ protractor = "" }',
    '{ protractor = 130, from = "left" }',
    '{ protractor = 180 }',
    '{ solid = "cylinder", radius = 3, height = 8, unit = "cm" }',
    '{ solid = "cylinder", diameter = 6, height = "?" }',
    '{ solid = "cone", radius = 3, height = 4, slant = 5, unit = "cm" }',
    '{ solid = "sphere", radius = "2.5", unit = "in" }',
    '{ solid = "sphere", diameter = 12 }',
    '{ solid = "pyramid", base = 6, height = 4, slant = 5, unit = "m" }',
    '{ solid = "pyramid", base = [6, 4], height = "?" }',
    '{ solid = "prism", base = 6, height = 4, length = 10, unit = { en = "feet", es = "pies" } }',
    '{ solid = "cone", radius = 2, height = 3, slant = "3.6" }',
    '{ solid = "cone", radius = "?", height = 4, slant = 5 }',
    '{ solid = "pyramid", base = [6, 8], height = 3, slant = 5 }',
])
def test_the_four_pictures_that_were_missing_are_accepted(tmp_path, figure):
    kind = figure.split()[1]
    assert kind in pack_file.load(write(tmp_path, with_box(figure)))["problem"][0]["figure"]


@pytest.mark.parametrize("figure, message", [
    ('{ bar_graph = [["Mon", 20, 15], ["Tue", 35]], legend = ["a", "b"] }', "bar_graph is 2 to 8 bars"),
    ('{ bar_graph = [["Mon", 20, 15], ["Tue", 35, 30]] }', "legend names what each bar of a name stands for"),
    ('{ bar_graph = [["Mon", 20, 15], ["Tue", 35, 30]], legend = ["a"] }', "legend names what each bar of a name stands for"),
    ('{ bar_graph = [["Mon", 20], ["Tue", 35]], legend = ["a"] }', "legend goes with two or three numbers to a name"),
    ('{ bar_graph = [["Mon", 20, 15], ["Tue", 35, 30]], legend = ["a", "b"], joined = true }', "joined is for one bar to a name"),
    ('{ bar_graph = [["Mon", 2], ["Tue", 3]], flat = "yes" }', "flat is true or false"),
    ('{ line = [-5, 5], shade = [[3]] }', "shade is up to 3 parts of the line"),
    ('{ line = [-5, 5], shade = [[3, "up"]] }', "shade is up to 3 parts of the line"),
    ('{ line = [-5, 5], shade = [[3, 1]] }', "shade is up to 3 parts of the line"),
    ('{ line = [-5, 5], shade = [[3, "right", "ajar"]] }', "shade is up to 3 parts of the line"),
    ('{ line = [-5, 5], shade = [[3, "right", "open", "open"]] }', "shade is up to 3 parts of the line"),
    ('{ line = [-5, 5], shade = [[30, "right"]] }', "30 is not between -5 and 5"),
    ('{ line = [-5, 5], shade = "x > 3" }', "shade is up to 3 parts of the line"),
    ('{ protractor = 200 }', "protractor is the angle to read"),
    ('{ protractor = 40.5 }', "protractor is the angle to read"),
    ('{ protractor = [100, 30] }', "protractor is the angle to read"),
    ('{ protractor = [30, 100, 120] }', "protractor is the angle to read"),
    ('{ protractor = 40, from = "top" }', 'from is "left" or "right"'),
    ('{ solid = "blob", radius = 3 }', "solid is one of: cylinder, cone, sphere, pyramid, prism"),
    ('{ solid = "cylinder", radius = 3 }', "a cylinder needs radius or diameter, and height"),
    ('{ solid = "cylinder", radius = 3, diameter = 6, height = 8 }', "give radius or diameter, not both"),
    ('{ solid = "sphere", radius = 3, height = 8 }', "a sphere takes radius, diameter and unit only"),
    ('{ solid = "cone", radius = 0, height = 4 }', "radius is a number above 0"),
    ('{ solid = "cone", radius = 3.5, height = 4 }', "write radius 3.5 in quotes"),
    ('{ solid = "cone", radius = "?", height = "?" }', 'only one measurement can be "?"'),
    ('{ solid = "pyramid", base = [6, 4, 2], height = 4 }', "base is the side of a square base, or [length, width]"),
    ('{ solid = "prism", base = 6, height = 4 }', "a prism needs base, height and length"),
    ('{ solid = "prism", base = [6, 4], height = 4, length = 10 }', "base is the base of its triangle, one number"),
    ('{ solid = "cone", radius = 3, height = 4, slant = 6 }', "With these it is 5, not 6"),
    ('{ solid = "pyramid", base = 6, height = 4, slant = 4 }', "With these it is 5, not 4"),
    ('{ solid = "cylinder", radius = 3, height = 8, unit = "centimetres" }', "the unit is a label of at most 8 characters"),
    ('{ bar_graph = [["a", 1, 2, 3], ["b", 1, 2, 3], ["c", 1, 2, 3], ["d", 1, 2, 3], ["e", 1, 2, 3]], legend = ["x", "y", "z"] }',
     "at most 12 bars in all"),
])
def test_a_broken_one_of_the_four_is_refused_with_a_reason(tmp_path, figure, message):
    with pytest.raises(pack_file.PackError, match=re.escape(message)):
        pack_file.load(write(tmp_path, with_box(figure)))


# ---------- the numbers a problem gives, and the values its check keeps ----------

GIVEN = (GOOD
         .replace('check = "return F(3, 5).add(F(4, 5));"',
                  'check = "return F(given.first).add(given.second);"\n[problem.given]\nfirst = "3/5"\nsecond = "4/5"')
         .replace("Maya ran 3/5 of a mile and then 4/5 of a mile.", "Maya ran {given.first} of a mile and then {given.second} of a mile.")
         .replace("Maya corrió 3/5 de milla y luego 4/5.", "Maya corrió {given.first} de milla y luego {given.second}."))
KEEPS = (GOOD
         .replace('check = "return F(3, 5).add(F(4, 5));"', """check = 'keep("fifths", 3 + 4); return F(3, 5).add(F(4, 5));'""")
         .replace("3 fifths and 4 fifths are 7 fifths.", "3 fifths and 4 fifths are {kept.fifths} fifths.")
         .replace("3 quintos y 4 quintos son 7 quintos.", "3 quintos y 4 quintos son {kept.fifths} quintos."))


def test_a_problem_names_the_numbers_it_gives_and_its_text_prints_them(tmp_path):
    problem = pack_file.load(write(tmp_path, GIVEN))["problem"][0]
    assert problem["given"] == {"first": "3/5", "second": "4/5"}
    whole = GIVEN.replace('first = "3/5"', "first = 3").replace("{given.first} of a mile", "{given.first} miles")
    assert pack_file.load(write(tmp_path, whole))["problem"][0]["given"]["first"] == 3


@pytest.mark.parametrize("change, message", [
    (lambda s: s.replace("Maya corrió {given.first} de milla", "Maya corrió 3/5 de milla"), r"given first is not printed in its text in es.*\{given\.first\}"),
    (lambda s: s.replace('first = "3/5"', "first = 0.6"), r'write the given first in quotes, first = "0\.6"'),
    (lambda s: s.replace('first = "3/5"', 'First = "3/5"'), "A name is small letters"),
    (lambda s: s.replace('first = "3/5"', "first = [3, [5]]"), "A value is a whole number, or in quotes"),
    (lambda s: s.replace('first = "3/5"', "first = []"), "A value is a whole number, or in quotes"),
    (lambda s: s.replace('first = "3/5"', "first = [3, 0.5]"), r'write 0\.5 in the given first in quotes, "0\.5"'),
    (lambda s: s.replace('first = "3/5"', "first = [" + ", ".join(str(n) for n in range(61)) + "]"), "a list of up to 60"),
    (lambda s: s.replace('first = "3/5"', "first = true"), "A value is a whole number, or in quotes"),
    (lambda s: s.replace('first = "3/5"', 'first = "\\\\frac{3}{5}"'), "A value is a whole number, or in quotes"),
    (lambda s: s.replace("{given.second} of a mile", "{given.third} of a mile"), r"its text writes \{given\.third\}, and its given has no third"),
    (lambda s: s.replace("{given.second} of a mile", "{ given.second } of a mile"), "a place that is not written as one"),
    (lambda s: s.replace('second = "4/5"', 'second = "4/5"\n' + "".join(f"n{i} = {i}\n" for i in range(11))), "at most 12"),
])
def test_a_given_that_is_not_one_is_refused_with_a_reason(tmp_path, change, message):
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, change(GIVEN)))


def test_a_solution_and_a_hint_can_print_a_value_the_check_kept(tmp_path):
    assert "{kept.fifths}" in pack_file.load(write(tmp_path, KEEPS))["problem"][0]["solution"]["en"][0]
    hinted = KEEPS.replace('en = ["A.", "B.", "C."]', 'en = ["A.", "B.", "There are {kept.fifths} fifths."]')
    assert pack_file.load(write(tmp_path, hinted))


@pytest.mark.parametrize("change, message", [
    (lambda s: s.replace('keep("fifths", 3 + 4); ', ""), r'its solution writes \{kept\.fifths\}, and its check keeps no value by that name.*keep\("fifths", value\)'),
    (lambda s: s.replace("Maya ran 3/5 of a mile", "Maya ran {kept.fifths} of a mile"), r"its text writes \{kept\.fifths\}.*not in what the student is asked"),
    (lambda s: s.replace('en = "Draw both distances', 'en = "{kept.fifths}: draw both distances'), r"its work writes \{kept\.fifths\}"),
    (lambda s: s.replace("{kept.fifths} fifths.", "{kept.fifths } fifths."), "a place that is not written as one"),
])
def test_a_place_for_a_kept_value_that_cannot_be_filled_is_refused(tmp_path, change, message):
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, change(KEEPS)))


def test_the_worked_example_takes_givens_and_kept_values_too(tmp_path):
    body = (GOOD.replace('check = "return F(2, 5).add(F(3, 5));"',
                         """check = 'return keep("total", F(given.first).add(given.second));'\n[example.given]\nfirst = "2/5"\nsecond = "3/5\"""")
            .replace("Ana walked 2/5 of a mile, then 3/5 of a mile.", "Ana walked {given.first} of a mile, then {given.second} of a mile.")
            .replace("Ana caminó 2/5 de milla y luego 3/5.", "Ana caminó {given.first} de milla y luego {given.second}.")
            .replace("5 fifths make one whole.", "5 fifths make {kept.total} whole.").replace("5 quintos forman un entero.", "5 quintos forman {kept.total} entero."))
    assert pack_file.load(write(tmp_path, body))["example"]["given"] == {"first": "2/5", "second": "3/5"}
    with pytest.raises(pack_file.PackError, match=r"The worked example: its given second is not printed in its text in es"):
        pack_file.load(write(tmp_path, body.replace("luego {given.second}.", "luego 3/5.")))


def test_a_young_sheets_direction_is_measured_as_it_prints(tmp_path):
    """A given's name can be longer than its number: the length that counts is the one a child hears."""
    assert pack_file._filled("Count {given.how_many_frogs_there_are} frogs.", {"how_many_frogs_there_are": 3}) == "Count 3 frogs."
    assert pack_file._filled("{kept.total} and {given.none}", {}) == "{kept.total} and {given.none}"


def test_an_answer_can_be_stated_as_math_and_no_other_form_is_made_up(tmp_path):
    math = GOOD.replace('answer = "1 2/5"', "answer = '2\\sqrt{3}'\nshow_as = \"math\"")
    assert pack_file.load(write(tmp_path, math))["problem"][0]["show_as"] == "math"
    with pytest.raises(pack_file.PackError, match="show_as 'latex'. Use one of: integer.*math"):
        pack_file.load(write(tmp_path, GOOD.replace('answer = "1 2/5"', 'answer = "1 2/5"\nshow_as = "latex"')))


def test_python_and_the_page_agree_on_how_answers_show_what_a_check_can_use_and_where_values_print():
    import json, subprocess
    script = "var K = require('./web/core.js'); console.log(JSON.stringify([K.SHOW_AS, K.CHECK_NAMES, K.WRITTEN, K.KEPT_IN]))"
    root = Path(pack_file.__file__).resolve().parent.parent
    done = subprocess.run(["node", "-e", script], capture_output=True, text=True, cwd=root)
    if done.returncode != 0:
        pytest.skip("node is not installed")
    show_as, names, written, kept_in = json.loads(done.stdout)
    assert sorted(show_as) == sorted(pack_file.SHOW_AS)
    assert sorted(names) == sorted(pack_file.CHECK_NAMES)
    assert written == list(pack_file.WRITTEN) and kept_in == list(pack_file.KEPT_IN)
    schema = pack_file.schema()
    assert schema["show_as"] == list(pack_file.SHOW_AS) and schema["check_names"] == list(pack_file.CHECK_NAMES)
    assert set(schema["places"]) == {"{}", "{given.NAME}", "{kept.NAME}"}


# ---------- the key's picture, drawn from the answer ----------

BARS = '{ bar_graph = [["Mon", 20], ["Tue", 25], ["Wed", %s]], step = 5, top = 35 }'


def drawn(figure, key_figure, answer="25"):
    return with_pictures(figure, key_figure).replace('answer = "1 2/5"', f'answer = "{answer}"')


@pytest.mark.parametrize("figure, key_figure, answer, where, value", [
    (BARS % 0, BARS % '"{}"', "25", lambda key: key["bar_graph"][2][1], 25),
    ("{ ten_frame = 0 }", '{ ten_frame = "{}" }', "7", lambda key: key["ten_frame"], 7),
    ('{ line_plot = ["1/2", 1], scale = [0, 2], step = "1/4" }', '{ line_plot = ["1/2", 1, "{}"], scale = [0, 2], step = "1/4" }', "1 1/4",
     lambda key: key["line_plot"][2], "1 1/4"),
    (None, '{ clock = "{}" }', "3:30", lambda key: key["clock"], "3:30"),
    # A time of day stated with its half of the day: the clock's hands show the time, which has no a.m. or p.m. on it.
    (None, '{ clock = "{}" }', "2:05 p.m.", lambda key: key["clock"], "2:05"),
    (None, '{ clock = "{}" }', "11:40 AM", lambda key: key["clock"], "11:40"),
])
def test_the_key_draws_its_picture_from_the_answer_where_it_says_so(tmp_path, figure, key_figure, answer, where, value):
    problem = pack_file.load(write(tmp_path, drawn(figure, key_figure, answer)))["problem"][0]
    assert where(problem["key_figure"]) == value and type(where(problem["key_figure"])) is type(value)


def test_an_answer_written_on_a_label_of_the_key_is_left_for_the_page_to_mark(tmp_path):
    body = drawn('{ bond = [8, 5, "?"] }', '{ bond = [8, 5, "{}"] }', "13")
    assert pack_file.load(write(tmp_path, body))["problem"][0]["key_figure"]["bond"][2] == "{}"


@pytest.mark.parametrize("figure, key_figure, answer, message", [
    (BARS % 0, BARS % 25, "25", r"key_figure has 25 where the picture on the worksheet has 0, and that is the answer, typed in by hand\. Write \"\{\}\""),
    ("{ ten_frame = 0 }", "{ ten_frame = 7 }", "7", r"typed in by hand"),
    ('{ line_plot = [1, 2, 2], scale = [0, 4] }', '{ line_plot = [1, 2, 2, 3], scale = [0, 4] }', "3", r"key_figure has 3 added to the picture on the worksheet"),
    ('{ bond = [8, 5, "?"] }', '{ bond = [8, 5, "13"] }', "13", r"typed in by hand"),
    (BARS % 0, (BARS % '"{}"').replace("top = 35", "top = 20"), "25", r'at least the tallest bar, 25.*That is with the answer, 25, drawn where it has "\{\}"'),
    ("{ ten_frame = 0 }", '{ ten_frame = "{}" }', "25", r'That is with the answer, 25, drawn where it has "\{\}"'),
])
def test_an_answer_typed_on_the_key_by_hand_or_one_that_cannot_be_drawn_is_refused(tmp_path, figure, key_figure, answer, message):
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, drawn(figure, key_figure, answer)))


def test_a_key_picture_that_shows_something_other_than_the_answer_is_left_to_the_checks(tmp_path):
    """Ten filled where seven were, for "how many more make ten?": the checks look at a number like that, not the pack file."""
    assert pack_file.load(write(tmp_path, drawn("{ ten_frame = 7 }", "{ ten_frame = 10 }", "3")))["problem"][0]["key_figure"] == {"ten_frame": 10}


# ---------- the answer checker, on the command line ----------

ALGEBRA = Path(__file__).resolve().parent / "fixtures" / "algebra_pack.toml"


def checked(path):
    import shutil
    import subprocess
    if shutil.which("node") is None:
        pytest.skip("node is not installed")
    return subprocess.run(["node", str(Path(pack_file.__file__).with_name("check_answers.mjs")), str(path)], capture_output=True, text=True)


def test_the_answer_checker_confirms_answers_with_letters_and_roots_and_every_solution(tmp_path):
    done = checked(ALGEBRA)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "4 of 4 answers confirmed." in done.stdout and "look" not in done.stdout, done.stdout
    assert re.search(r"^  ok    p3   \(the gap gives 2x\^2 - 8\)$", done.stdout, re.M), done.stdout
    # Dividing both sides by x loses the solution 0: an answer that leaves it out is not confirmed.
    lost = checked(write(tmp_path, ALGEBRA.read_text(encoding="utf-8").replace('answer = "0, 3"', 'answer = "3"')))
    assert lost.returncode == 1 and "The pack states 3 but check gives 0, 3." in lost.stdout, lost.stdout


def test_the_answer_checker_says_look_and_fails_for_a_number_the_problem_does_not_state(tmp_path):
    body = ALGEBRA.read_text(encoding="utf-8").replace("check = 'return root(given.area);'", "check = 'return root(4).mul(root(3));'")
    done = checked(write(tmp_path, body))
    assert done.returncode == 1, done.stdout
    assert re.search(r"^  look  p2$\n^        check uses 4, 3, which the problem does not state", done.stdout, re.M), done.stdout
    assert "4 of 4 answers confirmed. 1 problem has a number nothing checked: look at it again before you build the page." in done.stdout
    # A number the problem takes as known is said to be, and then it is not doubted.
    known = checked(write(tmp_path, body.replace("root(4).mul(root(3))", "root(known(4)).mul(root(known(3)))")))
    assert known.returncode == 0 and "takes as known: 4, 3" in known.stdout, known.stdout


LOGS = Path(__file__).resolve().parent / "fixtures" / "logs_pack.toml"


def test_the_answer_checker_confirms_exact_logarithms_and_a_decimal_rounded_as_the_problem_asks(tmp_path):
    done = checked(LOGS)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "5 of 5 answers confirmed." in done.stdout and "look" not in done.stdout, done.stdout
    # Swapping the base and the number is a gap the pack names, and it gives a different answer.
    assert re.search(r"^  ok    p2   \(the gap gives 3/4\)$", done.stdout, re.M), done.stdout
    body = LOGS.read_text(encoding="utf-8")
    # A decimal rounded the wrong way is not confirmed, and both are printed as decimals.
    up = checked(write(tmp_path, body.replace('answer = "25.4"', 'answer = "25.5"')))
    assert up.returncode == 1 and "The pack states 25.5 but check gives 25.4." in up.stdout, up.stdout
    # A check that hands back the decimal as the computer holds it is told how to round it.
    raw = checked(write(tmp_path, body.replace("return rounded(10 * Math.log10(given.times), 0.1);", "return 10 * Math.log10(given.times);")))
    assert raw.returncode == 1 and re.search(r"The answer 25\.44\d+ is not exact\. .* round it: rounded\(value, 0\.01\)", raw.stdout), raw.stdout


def test_a_logarithm_that_is_not_a_fraction_is_kept_exact_and_not_handed_back_as_a_near_miss(tmp_path):
    # The log base 3 of 240 is 4.99 and no fraction. It was refused; it is now kept as it is, so the stated 5 is
    # set beside the exact log and is not confirmed.
    body = LOGS.read_text(encoding="utf-8").replace("value = 243", "value = 240")
    done = checked(write(tmp_path, body))
    assert done.returncode == 1, done.stdout
    assert "The pack states 5 but check gives \\log_{3} 240." in done.stdout, done.stdout
    assert "4 of 5 answers confirmed." in done.stdout, done.stdout
    # Stated as the log it is, in either usual writing, it is confirmed. As a decimal it is not.
    for stated in ("\\log_3 240", "\\frac{\\ln 240}{\\ln 3}"):
        right = checked(write(tmp_path, body.replace('answer = "5"', "answer = '" + stated + "'\nshow_as = \"math\"", 1)))
        assert right.returncode == 0 and "5 of 5 answers confirmed." in right.stdout, stated + "\n" + right.stdout
    near = checked(write(tmp_path, body.replace('answer = "5"', 'answer = "4.989"', 1)))
    assert near.returncode == 1 and "The pack states 4.989 but check gives \\log_{3} 240." in near.stdout, near.stdout


RATIONAL = Path(__file__).resolve().parent / "fixtures" / "rational_pack.toml"


def test_the_answer_checker_confirms_one_polynomial_over_another_in_lowest_terms(tmp_path):
    # Simplify, add, multiply, divide, a fraction inside a fraction, two letters, a value, an inverse, a formula solved
    # for a letter under a fraction, and a derivative. Each check divides one polynomial by another, and the engine
    # takes out what the top and the bottom share.
    done = checked(RATIONAL)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "11 of 11 answers confirmed." in done.stdout and "look" not in done.stdout, done.stdout
    # A gap gives an answer of the same kind, and a different one.
    for line in (r"  ok    simplify   (the gap gives \frac{-9}{5x + 6})", r"  ok    add   (the gap gives \frac{7}{2x - 3})"):
        assert line in done.stdout, (line, done.stdout)


@pytest.mark.parametrize("stated, wrong, message", [
    # The same value with a factor left in the top and the bottom is not in lowest terms.
    (r"answer = '\frac{x - 3}{x + 2}'", r"answer = '\frac{x^2 - 9}{x^2 + 5x + 6}'", r"The pack states \frac{x^2 - 9}{x^2 + 5x + 6} but check gives \frac{x - 3}{x + 2}."),
    (r"answer = '\frac{x - 3}{x + 2}'", r"answer = '\frac{2x - 6}{2x + 4}'", r"but check gives \frac{x - 3}{x + 2}."),
    (r"answer = '\frac{x - 3}{x + 2}'", r"answer = '1 - \frac{5}{x + 2}'", r"but check gives \frac{x - 3}{x + 2}."),
    # The sum of two fractions is one fraction, and not the two left as they were.
    (r"answer = '\frac{7x - 7}{(x + 2)(x - 5)}'", r"answer = '\frac{3}{x + 2} + \frac{4}{x - 5}'", r"but check gives \frac{7x - 7}{x^2 - 3x - 10}."),
    (r"answer = '\frac{7x - 7}{(x + 2)(x - 5)}'", r"answer = '\frac{7}{2x - 3}'", r"The pack states \frac{7}{2x - 3} but check gives"),
    # A factor that two letters share is found: the answer with it left in is refused.
    (r"answer = '\frac{3ab}{2a + 3b}'", r"answer = '\frac{6a^2b - 9ab^2}{4a^2 - 9b^2}'", r"but check gives \frac{3ab}{2a + 3b}."),
    (r"answer = '\frac{x}{x - 2}'", r"answer = '\frac{x}{x + 2}'", r"The pack states \frac{x}{x + 2} but check gives \frac{x}{x - 2}."),
    (r"answer = 'f^{-1}(x) = \frac{4x + 2}{3 - x}'", r"answer = 'f^{-1}(x) = \frac{4x + 2}{x - 3}'", r"but check gives f^{-1}(x) = \frac{-4x - 2}{x - 3}."),
    (r"answer = 'q = \frac{fp}{p - f}'", r"answer = 'q = \frac{fp}{p + f}'", "The pack states"),
])
def test_one_polynomial_over_another_that_is_stated_wrong_or_not_in_lowest_terms_is_not_confirmed(tmp_path, stated, wrong, message):
    body = RATIONAL.read_text(encoding="utf-8")
    assert body.count(stated) == 1, stated
    done = checked(write(tmp_path, body.replace(stated, wrong)))
    assert done.returncode == 1 and message in done.stdout, done.stdout


@pytest.mark.parametrize("stated, other", [
    # Each of these says the same answer another usual way, and is confirmed as it is written.
    (r"answer = '\frac{x - 3}{x + 2}'", r"answer = '\dfrac{x-3}{x+2}'"),
    (r"answer = '\frac{x - 3}{x + 2}'", r"answer = '\frac{3 - x}{-x - 2}'"),
    (r"answer = '\frac{7x - 7}{(x + 2)(x - 5)}'", r"answer = '\frac{7x - 7}{x^2 - 3x - 10}'"),
    (r"answer = '\frac{7x - 7}{(x + 2)(x - 5)}'", r"answer = '\frac{7(x - 1)}{(x - 5)(x + 2)}'"),
    (r"answer = '\frac{x(x - 1)}{2}'", r"answer = '\frac{x^2 - x}{2}'"),
    (r"answer = '\frac{-2x^2 - 2x + 6}{(x^2 + 3)^2}'", r"answer = '\frac{-2x^2 - 2x + 6}{x^4 + 6x^2 + 9}'"),
    (r"answer = '\frac{-2x^2 - 2x + 6}{(x^2 + 3)^2}'", r"answer = '-\frac{2x^2 + 2x - 6}{(x^2 + 3)^2}'"),
    (r"answer = 'f^{-1}(x) = \frac{4x + 2}{3 - x}'", r"answer = 'f^{-1}(x) = -\frac{4x + 2}{x - 3}'"),
])
def test_one_polynomial_over_another_is_confirmed_however_its_lowest_terms_are_written(tmp_path, stated, other):
    body = RATIONAL.read_text(encoding="utf-8")
    assert body.count(stated) == 1, stated
    done = checked(write(tmp_path, body.replace(stated, other)))
    assert done.returncode == 0 and "11 of 11 answers confirmed." in done.stdout, done.stdout


ROOTS = Path(__file__).resolve().parent / "fixtures" / "roots_pack.toml"


def test_the_answer_checker_confirms_exact_answers_with_several_roots_any_root_and_pi_anywhere(tmp_path):
    # Two different roots at once, π beside a root, a cube root and a fourth root, a power that is a fraction, a root
    # inside a root that comes out and one that does not, π under a fraction, and an order among √10, π and 22/7.
    done = checked(ROOTS)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "15 of 15 answers confirmed." in done.stdout and "look" not in done.stdout, done.stdout
    # A gap gives an answer of the same kind, and a different one.
    for line in (r"  ok    perimeter   (the gap gives 4 + 2\sqrt{7})", r"  ok    cube   (the gap gives \sqrt[3]{70})", r"  ok    power   (the gap gives 5\sqrt[3]{5})",
                 r"  ok    radius   (the gap gives \frac{10}{\pi})", r"  ok    segment   (the gap gives \frac{8\pi}{3})"):
        assert line in done.stdout, (line, done.stdout)


@pytest.mark.parametrize("stated, wrong, message", [
    # The same number with a root left to simplify, or two roots left to add, is not written out.
    (r"answer = '4 + 3\sqrt{2} + \sqrt{10}'", r"answer = '4 + \sqrt{18} + \sqrt{10}'", r"The pack states 4 + \sqrt{18} + \sqrt{10} but check gives 4 + 3\sqrt{2} + \sqrt{10}."),
    (r"answer = '2\sqrt{3} + 5\sqrt{2}'", r"answer = '\sqrt{12} + \sqrt{50}'", r"but check gives 5\sqrt{2} + 2\sqrt{3}."),
    (r"answer = '5\sqrt[3]{2}'", r"answer = '\sqrt[3]{16} + \sqrt[3]{54}'", r"The pack states \sqrt[3]{16} + \sqrt[3]{54} but check gives 5\sqrt[3]{2}."),
    (r"answer = '\frac{8\pi}{3} - 4\sqrt{3}'", r"answer = '\frac{8\pi}{3} - \sqrt{48}'", r"but check gives \frac{8\pi - 12\sqrt{3}}{3}."),
    (r"answer = '1 + \sqrt{2}'", r"answer = '\sqrt{3 + 2\sqrt{2}}'", r"The pack states \sqrt{3 + 2\sqrt{2}} but check gives 1 + \sqrt{2}."),
    (r"answer = '2\sqrt{2 - \sqrt{2}}'", r"answer = '\sqrt{8 - 4\sqrt{2}}'", r"but check gives 2\sqrt{2 - \sqrt{2}}."),
    # A fraction with π in it is in lowest terms, and has no root of a number below.
    (r"answer = '\frac{5}{\pi}'", r"answer = '\frac{10}{2\pi}'", r"The pack states \frac{10}{2\pi} but check gives \frac{5}{\pi}."),
    (r"answer = '\frac{\pi + 2}{\pi}'", r"answer = '\frac{6\pi + 12}{6\pi}'", r"but check gives \frac{2 + \pi}{\pi}."),
    (r"answer = '5\sqrt{\frac{2}{\pi}}'", r"answer = '\sqrt{\frac{50}{\pi}}'", r"but check gives \frac{5\sqrt{2}}{\sqrt{\pi}}."),
    (r"answer = '\frac{3\sqrt{2} + 2\sqrt{3} - \sqrt{30}}{2}'", r"answer = '\frac{6}{\sqrt{2} + \sqrt{3} + \sqrt{5}}'", r"but check gives \frac{3\sqrt{2} + 2\sqrt{3} - \sqrt{30}}{2}."),
    # Another number is another number: the wrong root, the wrong sign inside, a decimal for π, the wrong order.
    (r"answer = '2\sqrt{3} + 5\sqrt{2}'", r"answer = '\sqrt{62}'", r"The pack states \sqrt{62} but check gives"),
    (r"answer = '5\sqrt[3]{2}'", r"answer = '5\sqrt{2}'", r"The pack states 5\sqrt{2} but check gives 5\sqrt[3]{2}."),
    (r"answer = '\sqrt[4]{125}'", r"answer = '\sqrt[3]{625}'", r"but check gives \sqrt[4]{125}."),
    (r"answer = '2\sqrt{2 - \sqrt{2}}'", r"answer = '2\sqrt{2 + \sqrt{2}}'", r"but cross_check gives 2\sqrt{2 - \sqrt{2}}."),
    (r"answer = '\frac{5}{\pi}'", r"answer = '1.59'", r"but check gives \frac{5}{\pi}."),
    (r"answer = '3.14, \pi, \frac{22}{7}, \sqrt{10}'", r"answer = '3.14, \frac{22}{7}, \pi, \sqrt{10}'", "The pack states"),
])
def test_an_exact_answer_with_roots_or_pi_that_is_wrong_or_not_written_out_is_not_confirmed(tmp_path, stated, wrong, message):
    body = ROOTS.read_text(encoding="utf-8")
    assert body.count(stated) == 1, stated
    done = checked(write(tmp_path, body.replace(stated, wrong)))
    assert done.returncode == 1 and message in done.stdout, done.stdout


@pytest.mark.parametrize("stated, other", [
    # Each of these says the same answer another usual way: its terms in another order, its fraction in front or
    # over all, a mark typed plain, a power for a root.
    (r"answer = '4 + 3\sqrt{2} + \sqrt{10}'", r"answer = '\sqrt{10} + 3\sqrt{2} + 4'"),
    (r"answer = '5\sqrt[3]{2}'", r"answer = '5∛2'"),
    (r"answer = '\sqrt[4]{125}'", r"answer = '5^{3/4}'"),
    (r"answer = '3\pi\sqrt{34}'", r"answer = '3\sqrt{34}\pi'"),
    (r"answer = '\frac{5}{\pi}'", r"answer = '5/\pi'"),
    (r"answer = '5\sqrt{\frac{2}{\pi}}'", r"answer = '\frac{5\sqrt{2}}{\sqrt{\pi}}'"),
    (r"answer = '5\sqrt{\frac{2}{\pi}}'", r"answer = '\frac{5\sqrt{2\pi}}{\pi}'"),
    (r"answer = '\frac{\pi + 2}{\pi}'", r"answer = '1 + \frac{2}{\pi}'"),
    (r"answer = '\frac{8\pi}{3} - 4\sqrt{3}'", r"answer = '\frac{8\pi - 12\sqrt{3}}{3}'"),
    (r"answer = '\frac{8\pi}{3} - 4\sqrt{3}'", r"answer = '\frac{8}{3}\pi - 4\sqrt{3}'"),
    (r"answer = '\frac{3\sqrt{2} + 2\sqrt{3} - \sqrt{30}}{2}'", r"answer = '\frac{3\sqrt{2}}{2} + \sqrt{3} - \frac{\sqrt{30}}{2}'"),
    (r"answer = '2\sqrt{2 - \sqrt{2}}'", r"answer = '2\sqrt{2-\sqrt{2}}'"),
])
def test_an_exact_answer_with_roots_or_pi_is_confirmed_however_it_is_written_out(tmp_path, stated, other):
    body = ROOTS.read_text(encoding="utf-8")
    assert body.count(stated) == 1, stated
    done = checked(write(tmp_path, body.replace(stated, other)))
    assert done.returncode == 0 and "15 of 15 answers confirmed." in done.stdout, done.stdout


def test_a_root_of_a_square_that_does_not_come_out_is_still_told_from_what_it_equals(tmp_path):
    # The engine keeps √(π² + 12π + 36) as it is, and still proves that it is π + 6, by squaring.
    body = ROOTS.read_text(encoding="utf-8")
    check = "check = 'return root(F(given.a).add(root(given.c).mul(given.b)));'"
    assert body.count(check) == 1 and body.count(r"answer = '1 + \sqrt{2}'") == 1
    square = "check = 'return root(PI.add(given.a).pow(2));'"
    done = checked(write(tmp_path, body.replace(check, square).replace(r"answer = '1 + \sqrt{2}'", r"answer = '\pi + 3'")))
    assert done.returncode == 0 and "  ok    inside" in done.stdout, done.stdout
    off = checked(write(tmp_path, body.replace(check, square).replace(r"answer = '1 + \sqrt{2}'", r"answer = '\pi + 2'")))
    assert off.returncode == 1 and r"The pack states \pi + 2 but check gives \sqrt{9 + 6\pi + \pi^2}." in off.stdout, off.stdout


COMPLEX = Path(__file__).resolve().parent / "fixtures" / "complex_trig_pack.toml"


def test_the_answer_checker_confirms_complex_numbers_exact_trigonometry_and_every_solution(tmp_path):
    # Complex numbers multiplied, divided and raised to a power, the root of a number below zero, complex roots of a
    # quadratic and of a cubic, exact sines and cosines, a vector from its length and angle, the angle back from a
    # cosine, every solution in a stretch, and every solution there is, with a whole number k.
    done = checked(COMPLEX)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "18 of 18 answers confirmed." in done.stdout and "look" not in done.stdout, done.stdout
    # A gap gives an answer of the same kind, and a different one.
    for line in (r"  ok    product   (the gap gives -7 + 2i)", r"  ok    root   (the gap gives 4\sqrt{3})", "  ok    quadratic   (the gap gives -1, 5)",
                 r"  ok    circle   (the gap gives \frac{\sqrt{3}}{2})", r"  ok    sum   (the gap gives \frac{1 + \sqrt{2}}{2})",
                 r"  ok    interval   (the gap gives \frac{2\pi}{3})", r"  ok    double   (the gap gives \frac{\pi}{6}, \frac{\pi}{3})"):
        assert line in done.stdout, (line, done.stdout)


@pytest.mark.parametrize("stated, wrong, message", [
    # A complex number that is wrong, or is not written out as a + bi.
    (r"answer = '23 + 2i'", r"answer = '-7 + 2i'", "The pack states -7 + 2i but check gives 23 + 2i."),
    (r"answer = '23 + 2i'", r"answer = '8 + 2i - 15i^2'", "but check gives 23 + 2i."),
    (r"answer = '\frac{7}{25} + \frac{26}{25}i'", r"answer = '\frac{5 + 2i}{3 - 4i}'", r"but check gives \frac{7}{25} + \frac{26}{25}i."),
    (r"answer = '\frac{7}{25} + \frac{26}{25}i'", r"answer = '\frac{14 + 52i}{50}'", r"but check gives \frac{7}{25} + \frac{26}{25}i."),
    (r"answer = '4i\sqrt{3}'", r"answer = '\sqrt{-48}'", r"The pack states \sqrt{-48} but check gives 4i\sqrt{3}."),
    (r"answer = '4i\sqrt{3}'", r"answer = 'i\sqrt{48}'", r"but check gives 4i\sqrt{3}."),
    (r"answer = '4i\sqrt{3}'", r"answer = '4\sqrt{3}'", r"but check gives 4i\sqrt{3}."),
    (r'answer = "-1"', r'answer = "-i"', "The pack states -i but check gives -1."),
    # One root of two, the real roots where the complex ones go, or one root too few.
    (r"answer = '2 \pm 3i'", r"answer = '2 + 3i'", r"The pack states 2 + 3i but check gives 2 - 3i, 2 + 3i."),
    (r"answer = '2 \pm 3i'", r"answer = '5, -1'", "but check gives 2 - 3i, 2 + 3i."),
    (r"answer = '2, -1 \pm i\sqrt{3}'", r"answer = '2'", r"but check gives 2, -1 - i\sqrt{3}, -1 + i\sqrt{3}."),
    (r"answer = '2, -1 \pm i\sqrt{3}'", r"answer = '2, 1 \pm i\sqrt{3}'", "The pack states"),
    # A sine or a cosine with the wrong sign, as a decimal, or added where the formula goes.
    (r"answer = '-\frac{\sqrt{3}}{2}'", r"answer = '\frac{\sqrt{3}}{2}'", r"but check gives -\frac{\sqrt{3}}{2}."),
    (r"answer = '-\frac{\sqrt{3}}{2}'", r"answer = '-0.866'", r"but check gives -\frac{\sqrt{3}}{2}."),
    (r"answer = '\frac{\sqrt{6} + \sqrt{2}}{4}'", r"answer = '\frac{\sqrt{2} + 1}{2}'", r"but check gives \frac{\sqrt{2} + \sqrt{6}}{4}."),
    (r"answer = '\langle -6\sqrt{3}, 6 \rangle'", r"answer = '\langle 6, -6\sqrt{3} \rangle'", "The pack states"),
    (r'answer = "135"', r'answer = "45"', "The pack states 45 but check gives 135."),
    # Solutions in a stretch: one missing, one too many, one in the wrong quarter.
    (r"answer = '\frac{2\pi}{3}, \frac{4\pi}{3}'", r"answer = '\frac{2\pi}{3}'", r"but check gives \frac{2\pi}{3}, \frac{4\pi}{3}."),
    (r"answer = '\frac{2\pi}{3}, \frac{4\pi}{3}'", r"answer = '\frac{\pi}{3}, \frac{5\pi}{3}'", "The pack states"),
    (r"answer = '\frac{\pi}{6}, \frac{\pi}{3}, \frac{7\pi}{6}, \frac{4\pi}{3}'", r"answer = '\frac{\pi}{6}, \frac{\pi}{3}'", "The pack states"),
    (r"answer = '\frac{\pi}{6}, \frac{\pi}{2}, \frac{5\pi}{6}'", r"answer = '\frac{\pi}{6}, \frac{5\pi}{6}'", r"but check gives \frac{\pi}{6}, \frac{\pi}{2}, \frac{5\pi}{6}."),
    # Every solution: the wrong step, a family missing, no degree sign, or no k at all.
    (r"answer = '135° + 180°k'", r"answer = '135° + 360°k'", r"The pack states 135° + 360°k but check gives 135^\circ + 180^\circ k."),
    (r"answer = '135° + 180°k'", r"answer = '135 + 180k'", r"but check gives 135^\circ + 180^\circ k."),
    (r"answer = '135° + 180°k'", r"answer = '\frac{3\pi}{4} + \pi k'", r"but check gives 135^\circ + 180^\circ k."),
    (r"answer = 'x = \frac{\pi}{3} + 2\pi k, x = \frac{2\pi}{3} + 2\pi k'", r"answer = 'x = \frac{\pi}{3} + 2\pi k'", r"but check gives \frac{\pi}{3} + 2\pi k, \frac{2\pi}{3} + 2\pi k."),
    (r"answer = 'x = \frac{\pi}{3} + 2\pi k, x = \frac{2\pi}{3} + 2\pi k'", r"answer = 'x = \frac{\pi}{3} + \pi k, x = \frac{2\pi}{3} + \pi k'", "The pack states"),
    (r"answer = 'x = \frac{\pi}{3} + 2\pi k, x = \frac{2\pi}{3} + 2\pi k'", r"answer = '\frac{\pi}{3}, \frac{2\pi}{3}'", "The pack states"),
])
def test_a_complex_or_trigonometric_answer_that_is_wrong_or_not_written_out_is_not_confirmed(tmp_path, stated, wrong, message):
    body = COMPLEX.read_text(encoding="utf-8")
    assert body.count(stated) == 1, stated
    done = checked(write(tmp_path, body.replace(stated, wrong)))
    assert done.returncode == 1 and message in done.stdout, done.stdout


@pytest.mark.parametrize("stated, other", [
    # Each of these says the same answer another usual way.
    (r"answer = '23 + 2i'", r"answer = '2i + 23'"),
    (r"answer = '\frac{7}{25} + \frac{26}{25}i'", r"answer = '\frac{7 + 26i}{25}'"),
    (r"answer = '\frac{7}{25} + \frac{26}{25}i'", r"answer = '0.28 + 1.04i'"),
    (r"answer = '4i\sqrt{3}'", r"answer = '4\sqrt{3}i'"),
    (r"answer = '4i\sqrt{3}'", r"answer = '4√3 i'"),
    (r"answer = '2 \pm 3i'", r"answer = '2 + 3i, 2 - 3i'"),
    (r"answer = '2 \pm 3i'", r"answer = '2 ± 3i'"),
    (r"answer = '2, -1 \pm i\sqrt{3}'", r"answer = '-1 + i\sqrt{3}, -1 - i\sqrt{3}, 2'"),
    (r"answer = '2, -1 \pm i\sqrt{3}'", r"answer = '2, -1 \pm \sqrt{3}i'"),
    (r"answer = '-3\sqrt{2} + 3i\sqrt{2}'", r"answer = '3i\sqrt{2} - 3\sqrt{2}'"),
    (r"answer = '\frac{\sqrt{6} + \sqrt{2}}{4}'", r"answer = '\frac{\sqrt{2} + \sqrt{6}}{4}'"),
    (r"answer = '\langle -6\sqrt{3}, 6 \rangle'", r"answer = '⟨-6√3, 6⟩'"),
    (r"answer = '\frac{2\pi}{3}, \frac{4\pi}{3}'", r"answer = '4π/3, 2π/3'"),
    (r"answer = '135° + 180°k'", r"answer = '135^\circ + 180^\circ k'"),
    (r"answer = '135° + 180°k'", r"answer = 'x = 315° + 180°n'"),
    (r"answer = '135° + 180°k'", r"answer = '135° + 360°k, 315° + 360°k'"),
    (r"answer = 'x = \frac{\pi}{3} + 2\pi k, x = \frac{2\pi}{3} + 2\pi k'", r"answer = '\frac{2\pi}{3} + 2k\pi, \frac{\pi}{3} + 2k\pi'"),
    (r"answer = 'x = \frac{\pi}{3} + 2\pi k, x = \frac{2\pi}{3} + 2\pi k'", r"answer = 'π/3 + 2πn, 2π/3 + 2πn'"),
    (r"answer = 'x = \frac{\pi}{3} + 2\pi k, x = \frac{2\pi}{3} + 2\pi k'", r"answer = '\frac{\pi}{3} + 2\pi k, \frac{2\pi}{3} + 2\pi k, k \in \mathbb{Z}'"),
])
def test_a_complex_or_trigonometric_answer_is_confirmed_however_it_is_written_out(tmp_path, stated, other):
    body = COMPLEX.read_text(encoding="utf-8")
    assert body.count(stated) == 1, stated
    done = checked(write(tmp_path, body.replace(stated, other)))
    assert done.returncode == 0 and "18 of 18 answers confirmed." in done.stdout, done.stdout


def test_a_check_that_takes_degrees_for_radians_is_told_what_an_angle_is(tmp_path):
    # sin(75) is the sine of 75 radians, which has no exact value: the refusal names degrees().
    body = COMPLEX.read_text(encoding="utf-8")
    check = "check = 'return sin(degrees(given.a + given.b));'"
    assert body.count(check) == 1
    done = checked(write(tmp_path, body.replace(check, "check = 'return sin(given.a + given.b);'")))
    assert done.returncode == 1 and "sin takes an angle in radians that is a fraction of π: sin(PI.div(6)), or sin(degrees(30))." in done.stdout, done.stdout


POLYNOMIAL = Path(__file__).resolve().parent / "fixtures" / "polynomial_pack.toml"


def test_the_answer_checker_confirms_division_zeros_turning_points_limits_and_forms_of_polynomials(tmp_path):
    # Long division written out, a remainder, the count of a repeated zero, a factor that repeats, a polynomial's name
    # and leading coefficient, every antiderivative, limits at a hole, from one side and far out, vertex form, the rule
    # of a sequence, turning points, asymptotes, a hole, a difference quotient, and factorials with a letter.
    done = checked(POLYNOMIAL)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "21 of 21 answers confirmed." in done.stdout and "look" not in done.stdout, done.stdout
    # A gap gives an answer of the same kind, and a different one.
    for line in (r"  ok    divide   (the gap gives 2x - 1 + \frac{4}{x - 3})", "  ok    remainder   (the gap gives 11)", "  ok    multiplicity   (the gap gives 1)",
                 "  ok    leading   (the gap gives 7)", "  ok    integral   (the gap gives 2x^3 - 2x^2 + 3x)", "  ok    far   (the gap gives 1/3)",
                 r"  ok    vertex   (the gap gives 3(x + 2)^{2} + 7)", r"  ok    side   (the gap gives \infty)", "  ok    quotient   (the gap gives 2x - 4)"):
        assert line in done.stdout, (line, done.stdout)


@pytest.mark.parametrize("stated, wrong, message", [
    # A division left as one fraction, with too much left over, with the quotient alone, or with another remainder.
    (r"answer = '2x^2 + 6x + 11 + \frac{40}{x - 3}'", r"answer = '\frac{2x^3 - 7x + 7}{x - 3}'", r"but check gives 2x^2 + 6x + 11 + \frac{40}{x - 3}."),
    (r"answer = '2x^2 + 6x + 11 + \frac{40}{x - 3}'", r"answer = '2x^2 + 6x + \frac{11x + 7}{x - 3}'", "The pack states"),
    (r"answer = '2x^2 + 6x + 11 + \frac{40}{x - 3}'", r"answer = '2x^2 + 6x + 11'", "The pack states"),
    (r"answer = '2x^2 + 6x + 11 + \frac{40}{x - 3}'", r"answer = '2x^2 + 6x + 11 + \frac{40}{x + 3}'", "The pack states"),
    (r"answer = '2x^2 + 6x + 11 + \frac{40}{x - 3}'", r"answer = '2x^2 + 6x + 11 R 4'", "The pack states"),
    (r'answer = "-21"', r'answer = "11"', "The pack states 11 but check gives -21."),
    (r'answer = "2"', r'answer = "1"', "The pack states 1 but check gives 2."),
    # A factor that repeats written once, or multiplied out.
    (r"answer = '(x^2 + 3)^2'", r"answer = '(x^2 + 3)(x^2 + 3)'", r"but check gives (x^2 + 3)^2."),
    (r"answer = '(x^2 + 3)^2'", r"answer = 'x^4 + 6x^2 + 9'", r"but check gives (x^2 + 3)^2."),
    (r'answer = "quartic trinomial"', r'answer = "cubic trinomial"', "The pack states cubic trinomial but check gives quartic trinomial."),
    (r'answer = "-2"', r'answer = "7"', "The pack states 7 but check gives -2."),
    # An antiderivative with no constant, with two, or with the wrong one.
    (r"answer = '2x^3 - 2x^2 + 3x + C'", r"answer = '2x^3 - 2x^2 + 3x'", r"but check gives 2x^3 - 2x^2 + 3x + C."),
    (r"answer = '2x^3 - 2x^2 + 3x + C'", r"answer = '2x^3 - 2x^2 + 3x + 2C'", "The pack states"),
    (r"answer = '2x^3 - 2x^2 + 3x + C'", r"answer = '12x - 4 + C'", "The pack states"),
    # A limit taken where the bottom is zero, on the wrong side, or by the wrong terms.
    (r"answer = '\frac{4}{3}'", r"answer = '0'", "The pack states 0 but check gives"),
    (r"answer = '-\infty'", r"answer = '\infty'", r"The pack states \infty but check gives -\infty."),
    (r"answer = '-\infty'", r"answer = 'does not exist'", r"but check gives -\infty."),
    (r'answer = "3"', r'answer = "0"', "The pack states 0 but check gives 3."),
    # Vertex form with the wrong number, the wrong sign, or not in vertex form.
    (r"answer = '3(x + 2)^2 - 5'", r"answer = '3(x + 2)^2 + 7'", r"but check gives 3(x + 2)^2 - 5."),
    (r"answer = '3(x + 2)^2 - 5'", r"answer = '3(x - 2)^2 - 5'", "The pack states"),
    (r"answer = '3(x + 2)^2 - 5'", r"answer = '3x^2 + 12x + 7'", "The pack states"),
    (r"answer = '3(x + 2)^2 - 5'", r"answer = '3(x^2 + 4x) + 7'", "The pack states"),
    # A rule with like terms left, or another rule.
    (r"answer = '2n^2 + n + 1'", r"answer = '2n^2 + 2n - n + 1'", r"but check gives 2n^2 + n + 1."),
    (r"answer = '2n^2 + n + 1'", r"answer = '7n - 3'", "The pack states"),
    # Turning points, asymptotes and a hole: one missing, or in the wrong place.
    (r"answer = '(1, 5), (3, 1)'", r"answer = '(1, 5)'", "but check gives (1, 5), (3, 1)."),
    (r"answer = '(1, 5), (3, 1)'", r"answer = '1, 3'", "The pack states"),
    (r"answer = 'x = 1, y = x + 4'", r"answer = 'x = 1'", "but check gives x = 1, y = x + 4."),
    (r"answer = 'x = 1, y = x + 4'", r"answer = 'x = 1, y = x + 3'", "The pack states"),
    (r"answer = '(3, 6)'", r"answer = '(3, 0)'", "The pack states (3, 0) but check gives (3, 6)."),
    # A difference quotient with h gone too soon, and factorials that were not cancelled.
    (r"answer = '2x + h - 4'", r"answer = '2x - 4'", "The pack states 2x - 4 but check gives h + 2x - 4."),
    (r"answer = 'n^2 + n'", r"answer = '\frac{(n + 1)!}{(n - 1)!}'", "but check gives n^2 + n."),
    (r"answer = '\frac{n^2 - 3n}{2}'", r"answer = '\frac{n^2 - n}{2}'", "The pack states"),
])
def test_a_polynomial_answer_that_is_wrong_or_not_in_the_form_asked_is_not_confirmed(tmp_path, stated, wrong, message):
    body = POLYNOMIAL.read_text(encoding="utf-8")
    assert body.count(stated) == 1, stated
    done = checked(write(tmp_path, body.replace(stated, wrong)))
    assert done.returncode == 1 and message in done.stdout, done.stdout


@pytest.mark.parametrize("stated, other", [
    # Each of these says the same answer another usual way.
    (r"answer = '2x^2 + 6x + 11 + \frac{40}{x - 3}'", r"answer = '\frac{40}{x - 3} + 2x^2 + 6x + 11'"),
    (r"answer = '2x^2 + 6x + 11 + \frac{40}{x - 3}'", r"answer = '2x^2 + 6x + 11 R 40'"),
    (r"answer = '2x^2 + 6x + 11 + \frac{40}{x - 3}'", r"answer = '11 + 6x + 2x^2 - \frac{40}{3 - x}'"),
    (r"answer = '(x^2 + 3)^2'", r"answer = '(3 + x^2)^2'"),
    (r"answer = '2x^3 - 2x^2 + 3x + C'", r"answer = 'C + 3x - 2x^2 + 2x^3'"),
    (r"answer = '2x^3 - 2x^2 + 3x + C'", r"answer = '2x^3-2x^2+3x+c'"),
    (r"answer = '\frac{4}{3}'", r"answer = '4/3'"),
    (r"answer = '-\infty'", r"answer = '-∞'"),
    (r"answer = '3(x + 2)^2 - 5'", r"answer = '-5 + 3(x + 2)^2'"),
    (r"answer = '3(x + 2)^2 - 5'", r"answer = '3\left(x + 2\right)^{2} - 5'"),
    (r"answer = '2n^2 + n + 1'", r"answer = '1 + n + 2n^2'"),
    (r"answer = '(1, 5), (3, 1)'", r"answer = '(3, 1), (1, 5)'"),
    (r"answer = 'x = 1, y = x + 4'", r"answer = 'y = x + 4, x = 1'"),
    (r"answer = 'x = 1, y = x + 4'", r"answer = 'x = 1, y = 4 + x'"),
    (r"answer = '2x + h - 4'", r"answer = 'h + 2x - 4'"),
    (r"answer = 'n^2 + n'", r"answer = 'n + n^2'"),
    (r"answer = '\frac{n^2 - 3n}{2}'", r"answer = '\frac{1}{2}n^2 - \frac{3}{2}n'"),
    (r"answer = '\frac{n^2 - 3n}{2}'", r"answer = '\frac{n^2}{2} - \frac{3n}{2}'"),
    (r"answer = '-6, 6'", r"answer = '±6'"),
])
def test_a_polynomial_answer_is_confirmed_in_any_order_and_with_its_fractions_either_way(tmp_path, stated, other):
    body = POLYNOMIAL.read_text(encoding="utf-8")
    assert body.count(stated) == 1, stated
    done = checked(write(tmp_path, body.replace(stated, other)))
    assert done.returncode == 0 and "21 of 21 answers confirmed." in done.stdout, done.stdout


def test_a_form_built_by_hand_is_refused_when_it_is_not_the_polynomial_worked_out(tmp_path):
    # .as() hands a form back only once it is seen to come to the polynomial, so a check cannot state one that does not.
    body = POLYNOMIAL.read_text(encoding="utf-8")
    check = "check = 'return P(given.a, given.b, given.c).vertexForm();'"
    assert body.count(check) == 1
    built = """check = 'return P(given.a, given.b, given.c).as(Sum(Product(given.a, Power(Sum("x", given.b / (2 * given.a)), 2)), given.c));'"""
    done = checked(write(tmp_path, body.replace(check, built)))
    assert done.returncode == 1 and "is not 3x^2 + 12x + 7 written another way: it comes to 3x^2 + 12x + 19." in done.stdout, done.stdout


FACTORING = Path(__file__).resolve().parent / "fixtures" / "factoring_pack.toml"


def test_the_answer_checker_confirms_factoring_in_any_degree_and_in_several_letters_and_the_roots_it_gives(tmp_path):
    # What the terms share, squares, trinomials, cubes and grouping in several letters; a quartic and a sixth power
    # factored all the way; only the common factor; over the reals and over the complex numbers; and equations and an
    # inequality solved from the factoring, with a root of a root and every complex solution.
    done = checked(FACTORING)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "21 of 21 answers confirmed." in done.stdout and "look" not in done.stdout, done.stdout
    for line in ("  ok    shared   (the gap gives 5ab(3a - 2b))", "  ok    squares   (the gap gives (2x - 5y)^2)", "  ok    trinomial   (the gap gives (x + 5y)(x - 3y))",
                 "  ok    cubes   (the gap gives (2x + 3y)^3)", "  ok    quartic   (the gap gives (x^2 - 4)(x^2 - 9))", r"  ok    four   (the gap gives \sqrt{2}, \sqrt{5})",
                 "  ok    every   (the gap gives 2)"):
        assert line in done.stdout, (line, done.stdout)


@pytest.mark.parametrize("stated, wrong, message", [
    # What the terms share taken out in part, or with the 1 lost.
    (r"answer = '6xy(2x + 3y)'", r"answer = 'xy(12x + 18y)'", "but check gives 6xy(2x + 3y)."),
    (r"answer = '6xy(2x + 3y)'", r"answer = '6x(2xy + 3y^2)'", "The pack states"),
    (r"answer = '6xy(2x + 3y)'", r"answer = '12x^2y + 18xy^2'", "The pack states"),
    (r"answer = '5ab(3a - 2b + 1)'", r"answer = '5ab(3a - 2b)'", "but check gives 5ab(3a - 2b + 1)."),
    (r"answer = '5ab(3a - 2b + 1)'", r"answer = 'ab(15a - 10b + 5)'", "The pack states"),
    # A difference of squares as a square, with the numbers not rooted, or left alone.
    (r"answer = '(2x + 5y)(2x - 5y)'", r"answer = '(2x - 5y)^2'", "but check gives (2x + 5y)(2x - 5y)."),
    (r"answer = '(2x + 5y)(2x - 5y)'", r"answer = '(4x + 25y)(4x - 25y)'", "The pack states"),
    (r"answer = '(2x + 5y)(2x - 5y)'", r"answer = '4x^2 - 25y^2'", "The pack states"),
    (r"answer = '(x + 3y)(x - 5y)'", r"answer = '(x - 3y)(x + 5y)'", "but check gives (x + 3y)(x - 5y)."),
    (r"answer = '(x + 3y)(x - 5y)'", r"answer = '(x + 3)(x - 5)'", "The pack states"),
    # Grouping stopped half way.
    (r"answer = '(3a - 2b)(x + 2y)'", r"answer = '3a(x + 2y) - 2b(x + 2y)'", "but check gives (3a - 2b)(x + 2y)."),
    (r"answer = '(3a - 2b)(x + 2y)'", r"answer = '(3a + 2b)(x - 2y)'", "The pack states"),
    (r"answer = '(2x + 3y)(4x^2 - 6xy + 9y^2)'", r"answer = '(2x + 3y)^3'", "but check gives (2x + 3y)(4x^2 - 6xy + 9y^2)."),
    (r"answer = '(2x + 3y)(4x^2 - 6xy + 9y^2)'", r"answer = '(2x + 3y)(4x^2 + 6xy + 9y^2)'", "The pack states"),
    (r"answer = '(a + b + c)^2'", r"answer = '(a + b + c)(a + b + c)'", "but check gives (a + b + c)^2."),
    (r"answer = '(xy + 4ab)(xy - 4ab)'", r"answer = '(xy - 4ab)^2'", "The pack states"),
    # A quartic or a sixth power left with factors that still factor.
    (r"answer = '(x + 3)(x + 2)(x - 2)(x - 3)'", r"answer = '(x^2 - 4)(x^2 - 9)'", "but check gives (x + 3)(x + 2)(x - 2)(x - 3)."),
    (r"answer = '(x + 3)(x + 2)(x - 2)(x - 3)'", r"answer = '(x + 2)(x - 2)(x^2 - 9)'", "The pack states"),
    (r"answer = '(x + 1)(x - 1)(x^2 + 4)'", r"answer = '(x^2 - 1)(x^2 + 4)'", "but check gives (x + 1)(x - 1)(x^2 + 4)."),
    (r"answer = '(x + 1)(x - 1)(x^2 + 4)'", r"answer = '(x + 1)(x - 1)(x + 2)(x - 2)'", "The pack states"),
    (r"answer = '(x + 2)(x - 2)(x^2 + 2x + 4)(x^2 - 2x + 4)'", r"answer = '(x^3 - 8)(x^3 + 8)'", "but check gives (x + 2)(x - 2)(x^2 - 2x + 4)(x^2 + 2x + 4)."),
    (r"answer = '(x + 2)(x - 2)(x^2 + 2x + 4)(x^2 - 2x + 4)'", r"answer = '(x^2 - 4)(x^4 + 4x^2 + 16)'", "The pack states"),
    (r"answer = '(x^2 + 2x + 2)(x^2 - 2x + 2)'", r"answer = 'x^4 + 4'", "but check gives (x^2 - 2x + 2)(x^2 + 2x + 2)."),
    (r"answer = '(x^2 + 2x + 2)(x^2 - 2x + 2)'", r"answer = '(x^2 + 2)^2'", "The pack states"),
    # Only the common factor was asked for: factoring on, or taking out less, is another answer.
    (r"answer = '6x(x^2 - 4)'", r"answer = '6x(x + 2)(x - 2)'", "but check gives 6x(x^2 - 4)."),
    (r"answer = '6x(x^2 - 4)'", r"answer = '6(x^3 - 4x)'", "The pack states"),
    (r"answer = '6x(x^2 - 4)'", r"answer = 'x(6x^2 - 24)'", "The pack states"),
    # Over the reals with the root not simplified, with no root, or not factored; over the complex numbers with a sign wrong.
    (r"answer = '(x + 2\sqrt{3})(x - 2\sqrt{3})'", r"answer = '(x + \sqrt{12})(x - \sqrt{12})'", r"but check gives (x + 2\sqrt{3})(x - 2\sqrt{3})."),
    (r"answer = '(x + 2\sqrt{3})(x - 2\sqrt{3})'", r"answer = '(x + 6)(x - 6)'", "The pack states"),
    (r"answer = '(x + 2\sqrt{3})(x - 2\sqrt{3})'", r"answer = 'x^2 - 12'", "The pack states"),
    (r"answer = '(x + 3 + 2i)(x + 3 - 2i)'", r"answer = '(x - 3 + 2i)(x - 3 - 2i)'", "but check gives (x + 3 + 2i)(x + 3 - 2i)."),
    (r"answer = '(x + 3 + 2i)(x + 3 - 2i)'", r"answer = 'x^2 + 6x + 13'", "The pack states"),
    # Solutions lost: the negative roots, the complex ones, or a root not in simplest form.
    (r"answer = '-\sqrt{5}, -\sqrt{2}, \sqrt{2}, \sqrt{5}'", r"answer = '\sqrt{2}, \sqrt{5}'", r"but check gives -\sqrt{5}, -\sqrt{2}, \sqrt{2}, \sqrt{5}."),
    (r"answer = '-\sqrt{5}, -\sqrt{2}, \sqrt{2}, \sqrt{5}'", r"answer = '\pm 2, \pm 5'", "The pack states"),
    (r"answer = '3\sqrt[3]{2}'", r"answer = '\sqrt[3]{54}'", r"but check gives 3\sqrt[3]{2}."),
    (r"answer = '3\sqrt[3]{2}'", r"answer = '3\sqrt{2}'", "The pack states"),
    (r"answer = '2, -1 + i\sqrt{3}, -1 - i\sqrt{3}'", r"answer = '2'", r"but check gives 2, -1 - i\sqrt{3}, -1 + i\sqrt{3}."),
    (r"answer = '2, -1 + i\sqrt{3}, -1 - i\sqrt{3}'", r"answer = '2, -1 + i\sqrt{3}'", "The pack states"),
    (r'answer = "-2"', r'answer = "2"', "The pack states 2 but check gives -2."),
    (r"answer = '\sqrt{3} + \sqrt{2}, \sqrt{3} - \sqrt{2}, \sqrt{2} - \sqrt{3}, -\sqrt{2} - \sqrt{3}'", r"answer = '\sqrt{3} + \sqrt{2}, \sqrt{3} - \sqrt{2}'", "The pack states"),
    (r"answer = '-\sqrt{3} < x < -\sqrt{2} \text{ or } \sqrt{2} < x < \sqrt{3}'", r"answer = '\sqrt{2} < x < \sqrt{3}'", "The pack states"),
    (r"answer = '-\sqrt{3} < x < -\sqrt{2} \text{ or } \sqrt{2} < x < \sqrt{3}'", r"answer = '-\sqrt{3} < x < \sqrt{3}'", "The pack states"),
])
def test_a_factoring_that_is_wrong_or_left_part_of_the_way_is_not_confirmed(tmp_path, stated, wrong, message):
    body = FACTORING.read_text(encoding="utf-8")
    assert body.count(stated) == 1, stated
    done = checked(write(tmp_path, body.replace(stated, wrong)))
    assert done.returncode == 1 and message in done.stdout, done.stdout


@pytest.mark.parametrize("stated, other", [
    # Each of these says the same factoring another usual way: brackets in another order, terms turned round, a sign moved.
    (r"answer = '6xy(2x + 3y)'", r"answer = '6yx(3y + 2x)'"),
    (r"answer = '6xy(2x + 3y)'", r"answer = '(2x + 3y)6xy'"),
    (r"answer = '5ab(3a - 2b + 1)'", r"answer = '5ab(1 + 3a - 2b)'"),
    (r"answer = '5ab(3a - 2b + 1)'", r"answer = '-5ab(2b - 3a - 1)'"),
    (r"answer = '(2x + 5y)(2x - 5y)'", r"answer = '(2x - 5y)(2x + 5y)'"),
    (r"answer = '(2x + 5y)(2x - 5y)'", r"answer = '-(5y - 2x)(5y + 2x)'"),
    (r"answer = '(x + 3y)(x - 5y)'", r"answer = '(x - 5y)(x + 3y)'"),
    (r"answer = '(3a - 2b)(x + 2y)'", r"answer = '(x + 2y)(3a - 2b)'"),
    (r"answer = '(3a - 2b)(x + 2y)'", r"answer = '(2b - 3a)(-x - 2y)'"),
    (r"answer = '(2x + 3y)(4x^2 - 6xy + 9y^2)'", r"answer = '(9y^2 - 6xy + 4x^2)(3y + 2x)'"),
    (r"answer = '(a + b + c)^2'", r"answer = '(c + b + a)^{2}'"),
    (r"answer = '(xy + 4ab)(xy - 4ab)'", r"answer = '-(4ab + xy)(4ab - xy)'"),
    (r"answer = '(x + 3)(x + 2)(x - 2)(x - 3)'", r"answer = '(x - 2)(x + 2)(x - 3)(x + 3)'"),
    (r"answer = '(x + 1)(x - 1)(x^2 + 4)'", r"answer = '(x^2 + 4)(x - 1)(x + 1)'"),
    # A second way that hands back the factors it found is as free about their order as the check is.
    (r"answer = '(x + 2)(x - 2)(x^2 + 2x + 4)(x^2 - 2x + 4)'", r"answer = '(x - 2)(x^2 + 2x + 4)(x + 2)(x^2 - 2x + 4)'"),
    (r"answer = '(x^2 + 2x + 2)(x^2 - 2x + 2)'", r"answer = '(2 - 2x + x^2)(x^2 + 2x + 2)'"),
    (r"answer = '6x(x^2 - 4)'", r"answer = '6x(-4 + x^2)'"),
    (r"answer = '(x + 2\sqrt{3})(x - 2\sqrt{3})'", r"answer = '(x - 2\sqrt{3})(x + 2\sqrt{3})'"),
    (r"answer = '(x + 2\sqrt{3})(x - 2\sqrt{3})'", r"answer = '(x - 2√3)(2√3 + x)'"),
    (r"answer = '(x + 3 + 2i)(x + 3 - 2i)'", r"answer = '(x + 3 - 2i)(x + 3 + 2i)'"),
    (r"answer = '-\sqrt{5}, -\sqrt{2}, \sqrt{2}, \sqrt{5}'", r"answer = '\sqrt{5}, -\sqrt{5}, \sqrt{2}, -\sqrt{2}'"),
    (r"answer = '-\sqrt{5}, -\sqrt{2}, \sqrt{2}, \sqrt{5}'", r"answer = '\pm\sqrt{2}, \pm\sqrt{5}'"),
    (r"answer = '2, -1 + i\sqrt{3}, -1 - i\sqrt{3}'", r"answer = '-1 - \sqrt{3}i, 2, -1 + \sqrt{3}i'"),
    (r"answer = '\sqrt{3} + \sqrt{2}, \sqrt{3} - \sqrt{2}, \sqrt{2} - \sqrt{3}, -\sqrt{2} - \sqrt{3}'", r"answer = '\sqrt{2} + \sqrt{3}, -\sqrt{2} - \sqrt{3}, \sqrt{2} - \sqrt{3}, \sqrt{3} - \sqrt{2}'"),
    (r"answer = '-\sqrt{3} < x < -\sqrt{2} \text{ or } \sqrt{2} < x < \sqrt{3}'", r"answer = '(-\sqrt{3}, -\sqrt{2}) \cup (\sqrt{2}, \sqrt{3})'"),
])
def test_a_factoring_is_confirmed_with_its_brackets_in_any_order_and_its_solutions_in_any_order(tmp_path, stated, other):
    body = FACTORING.read_text(encoding="utf-8")
    assert body.count(stated) == 1, stated
    done = checked(write(tmp_path, body.replace(stated, other)))
    assert done.returncode == 0 and "21 of 21 answers confirmed." in done.stdout, done.stdout


@pytest.mark.parametrize("check, other, message", [
    # A cubic that does not factor has roots that are not written with roots: refused, with where to turn.
    ("check = 'return P(1, 0, 0, -given.c).roots();'", "check = 'return P(1, 0, -given.c, 1).roots();'", "Cannot find these roots exactly: x^3 - 54x + 1 cannot be factored, and its roots are not written with roots here. zeros finds them as decimals: zeros(p, -10, 10)."),
    # Over the reals in two letters would put a root beside a letter.
    ("""check = 'var x = P("x"), y = P("y"); return x.pow(2).mul(given.p).sub(y.pow(2).mul(given.q)).factored();'""",
     """check = 'var x = P("x"), y = P("y"); return x.pow(2).mul(given.p).sub(y.pow(2).mul(given.q)).factored("reals");'""", 'factored("reals") takes a polynomial in one letter, and this has x and y.'),
    ("""check = 'var x = P("x"); return x.pow(3).mul(given.a).sub(x.mul(given.b)).factored("gcf");'""",
     """check = 'var x = P("x"); return x.pow(3).mul(given.a).sub(x.mul(given.b)).factored("common");'""", 'factored takes nothing, to factor completely over the whole numbers, or one of "gcf", "reals" and "complex"'),
])
def test_a_factoring_the_engine_cannot_write_is_refused_with_the_reason(tmp_path, check, other, message):
    body = FACTORING.read_text(encoding="utf-8")
    assert body.count(check) == 1, check
    done = checked(write(tmp_path, body.replace(check, other)))
    assert done.returncode == 1 and message in done.stdout, done.stdout


LETTERS = Path(__file__).resolve().parent / "fixtures" / "letters_pack.toml"


def test_the_answer_checker_confirms_formulas_with_pi_a_root_or_a_greek_letter_beside_a_letter(tmp_path):
    # π and a root as the number in front of a letter, in a formula scaled, multiplied out, rearranged, put in lowest
    # terms and factored; a Greek letter and a letter with a number below it; a radius found from an area; and
    # x^4 + 9 over the reals, whose factors have a root beside the letter.
    done = checked(LETTERS)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "12 of 12 answers confirmed." in done.stdout and "look" not in done.stdout, done.stdout
    for line in (r"  ok    sphere   (the gap gives 4\pi r^3)", r"  ok    triangle   (the gap gives \frac{3\sqrt{3}}{2}s^2)", "  ok    square   (the gap gives x^2 + 12)",
                 "  ok    value   (the gap gives -21)", "        keeps square = 9, product = -12", r"  ok    circle   (the gap gives \frac{C^2}{2\pi})",
                 r"  ok    sector   (the gap gives \frac{1}{2}r^2s)", r"  ok    cancel   (the gap gives \frac{3\pi}{2}r)", r"  ok    midpoint   (the gap gives x_2 = \frac{1}{2}M - x_1)"):
        assert line in done.stdout, (line, done.stdout)


@pytest.mark.parametrize("stated, wrong, message", [
    # π or the root dropped, the number not cubed or squared, or the number left unsimplified.
    (r"answer = '36\pi r^3'", r"answer = '4\pi r^3'", r"The pack states 4\pi r^3 but check gives 36\pi r^3."),
    (r"answer = '36\pi r^3'", r"answer = '36r^3'", "The pack states"),
    (r"answer = '36\pi r^3'", r"answer = '\frac{108\pi r^3}{3}'", "The pack states"),
    (r"answer = '36\pi r^3'", r"answer = '113.1r^3'", "The pack states"),
    (r"answer = '9\sqrt{3}s^2'", r"answer = '\frac{3\sqrt{3}}{2}s^2'", r"but check gives 9\sqrt{3}s^2."),
    (r"answer = '9\sqrt{3}s^2'", r"answer = '\sqrt{243}s^2'", "The pack states"),
    (r"answer = '9\sqrt{3}s^2'", r"answer = '9\sqrt{3}s'", "The pack states"),
    (r"answer = '9\sqrt{3}s^2'", r"answer = '27s^2'", "The pack states"),
    # A square with its middle term lost, or with the root left out of it.
    (r"answer = 'x^2 + 4\sqrt{3}x + 12'", r"answer = 'x^2 + 12'", r"but check gives x^2 + 4\sqrt{3}x + 12."),
    (r"answer = 'x^2 + 4\sqrt{3}x + 12'", r"answer = 'x^2 + 4x + 12'", "The pack states"),
    (r"answer = 'x^2 + 4\sqrt{3}x + 12'", r"answer = 'x^2 + \sqrt{48}x + 12'", "The pack states"),
    (r"answer = 'x^2 + 4\sqrt{3}x + 12'", r"answer = '(x + 2\sqrt{3})^2'", "The pack states"),
    ('answer = "-3"', 'answer = "-21"', "The pack states -21 but check gives -3."),
    # A formula rearranged with π lost, squared in part, or not in lowest terms.
    (r"answer = '\frac{C^2}{4\pi}'", r"answer = '\frac{C^2}{2\pi}'", r"but check gives \frac{C^2}{4\pi}."),
    (r"answer = '\frac{C^2}{4\pi}'", r"answer = '\frac{C^2}{4}'", "The pack states"),
    (r"answer = '\frac{C^2}{4\pi}'", r"answer = '\frac{\pi C^2}{4\pi^2}'", "The pack states"),
    (r"answer = '\frac{1}{2}rs'", r"answer = '\frac{1}{2}r^2s'", r"but check gives \frac{1}{2}rs."),
    (r"answer = '\frac{1}{2}rs'", r"answer = '\frac{1}{2}r\theta'", "The pack states"),
    (r"answer = '\frac{3r}{2}'", r"answer = '\frac{3\pi}{2}r'", r"The pack states \frac{3\pi}{2}r but check gives \frac{3r}{2}."),
    (r"answer = '\frac{3r}{2}'", r"answer = '\frac{6r}{4}'", "The pack states"),
    (r"answer = '\frac{3r}{2}'", r"answer = '\frac{6\pi r^2}{4\pi r}'", "The pack states"),
    # A letter with another number below it is another letter.
    (r"answer = 'x_2 = 2M - x_1'", r"answer = 'x_2 = \frac{1}{2}M - x_1'", "but check gives x_2 = 2M - x_1."),
    (r"answer = 'x_2 = 2M - x_1'", r"answer = 'x_2 = 2M - x_2'", "The pack states"),
    (r"answer = 'x_2 = 2M - x_1'", r"answer = 'x_2 = 2M - x'", "The pack states"),
    (r"answer = 'h = \frac{3V}{\pi r^2}'", r"answer = 'h = \frac{3V}{r^2}'", r"but check gives h = \frac{3V}{\pi r^2}."),
    (r"answer = 'h = \frac{3V}{\pi r^2}'", r"answer = 'h = \frac{V}{3\pi r^2}'", "The pack states"),
    # Factored in part, or with π left inside; a radius with the root not simplified; x^4 + 9 not factored.
    (r"answer = '2\pi r(r + h)'", r"answer = '2\pi(r^2 + rh)'", r"but check gives 2\pi r(h + r)."),
    (r"answer = '2\pi r(r + h)'", r"answer = '2r(\pi r + \pi h)'", "The pack states"),
    (r"answer = '2\pi r(r + h)'", r"answer = '2\pi r^2 + 2\pi rh'", "The pack states"),
    (r"answer = '\frac{5\sqrt{2}}{\sqrt{\pi}}'", r"answer = '\frac{\sqrt{50}}{\sqrt{\pi}}'", r"but check gives \frac{5\sqrt{2}}{\sqrt{\pi}}."),
    (r"answer = '\frac{5\sqrt{2}}{\sqrt{\pi}}'", r"answer = '\frac{50}{\pi}'", "The pack states"),
    (r"answer = '\frac{5\sqrt{2}}{\sqrt{\pi}}'", r"answer = '3.99'", "The pack states"),
    (r"answer = '(x^2 + \sqrt{6}x + 3)(x^2 - \sqrt{6}x + 3)'", r"answer = 'x^4 + 9'", r"but check gives (x^2 - \sqrt{6}x + 3)(x^2 + \sqrt{6}x + 3)."),
    (r"answer = '(x^2 + \sqrt{6}x + 3)(x^2 - \sqrt{6}x + 3)'", r"answer = '(x^2 + 3)^2'", "The pack states"),
    (r"answer = '(x^2 + \sqrt{6}x + 3)(x^2 - \sqrt{6}x + 3)'", r"answer = '(x^2 + 6x + 3)(x^2 - 6x + 3)'", "The pack states"),
])
def test_a_formula_with_pi_or_a_root_dropped_or_not_simplified_is_not_confirmed(tmp_path, stated, wrong, message):
    body = LETTERS.read_text(encoding="utf-8")
    assert body.count(stated) == 1, stated
    done = checked(write(tmp_path, body.replace(stated, wrong)))
    assert done.returncode == 1 and message in done.stdout, done.stdout


@pytest.mark.parametrize("stated, other", [
    # The same answer written another usual way: π or the root after the letter, over the whole fraction, as its own
    # mark, the terms turned round, the sides of an equation swapped.
    (r"answer = '36\pi r^3'", r"answer = '36r^3\pi'"),
    (r"answer = '36\pi r^3'", r"answer = '36πr^3'"),
    (r"answer = '9\sqrt{3}s^2'", r"answer = '9s^2\sqrt{3}'"),
    (r"answer = '9\sqrt{3}s^2'", r"answer = '9√3s^2'"),
    (r"answer = 'x^2 + 4\sqrt{3}x + 12'", r"answer = '12 + 4\sqrt{3}x + x^2'"),
    (r"answer = 'x^2 + 4\sqrt{3}x + 12'", r"answer = 'x^2 + 4x\sqrt{3} + 12'"),
    (r"answer = '\frac{C^2}{4\pi}'", r"answer = '\frac{1}{4\pi}C^2'"),
    (r"answer = '\frac{1}{2}rs'", r"answer = '\frac{rs}{2}'"),
    (r"answer = '\frac{1}{2}rs'", r"answer = '\frac{sr}{2}'"),
    (r"answer = '\frac{3r}{2}'", r"answer = '\frac{3}{2}r'"),
    (r"answer = '\frac{3r}{2}'", r"answer = '1.5r'"),
    (r"answer = 'x_2 = 2M - x_1'", r"answer = 'x_2 = -x_1 + 2M'"),
    (r"answer = 'x_2 = 2M - x_1'", r"answer = '2M - x_{1} = x_{2}'"),
    (r"answer = 'h = \frac{3V}{\pi r^2}'", r"answer = 'h = \frac{3V}{r^2\pi}'"),
    (r"answer = '2\pi r(r + h)'", r"answer = '2\pi r(h + r)'"),
    (r"answer = '2\pi r(r + h)'", r"answer = '2πr(r + h)'"),
    (r"answer = '\frac{5\sqrt{2}}{\sqrt{\pi}}'", r"answer = '\frac{5\sqrt{2\pi}}{\pi}'"),
    (r"answer = '(x^2 + \sqrt{6}x + 3)(x^2 - \sqrt{6}x + 3)'", r"answer = '(x^2 - \sqrt{6}x + 3)(3 + \sqrt{6}x + x^2)'"),
])
def test_a_formula_with_pi_or_a_root_is_confirmed_in_its_usual_writings(tmp_path, stated, other):
    body = LETTERS.read_text(encoding="utf-8")
    assert body.count(stated) == 1, stated
    done = checked(write(tmp_path, body.replace(stated, other)))
    assert done.returncode == 0 and "12 of 12 answers confirmed." in done.stdout, done.stdout


@pytest.mark.parametrize("check, other, message", [
    # π is the number PI and no letter, and a Greek letter's name takes its backslash.
    ('check = \'var C = P("C"), r = C.div(PI.mul(given.k)); return r.pow(given.p).mul(PI);\'', 'check = \'var C = P("C"), r = C.div(P("π").mul(given.k)); return r.pow(given.p).mul(PI);\'',
     'π is the number PI and not a letter: P("r").pow(2).mul(PI) is πr^2.'),
    (r'var t = P("\\theta"); keep(', 'var t = P("theta"); keep(', r'A Greek letter is written with a backslash or as itself: P("\\theta").'),
    # Work done in whole numbers and fractions says so when it meets π beside a letter.
    ('check = \'return P("r").pow(2).mul(PI).sub(given.area).roots()[1];\'', 'check = \'return P("r").pow(3).mul(PI).sub(given.area).roots()[0];\'',
     r"Cannot find the roots of \pi r^3 - 50 here: that is worked out in whole numbers and fractions, and this has a root or π beside a letter."),
    ('check = \'return P("r").pow(2).mul(PI).sub(given.area).roots()[1];\'', 'check = \'return P("r").pow(2).mul(PI).sub(given.area).vertex();\'',
     r"Cannot find the vertex of \pi r^2 - 50 here: that is worked out in whole numbers and fractions, and this has a root or π beside a letter."),
])
def test_a_check_that_takes_pi_for_a_letter_or_asks_what_is_worked_in_whole_numbers_is_refused_with_the_reason(tmp_path, check, other, message):
    body = LETTERS.read_text(encoding="utf-8")
    assert body.count(check) == 1, check
    done = checked(write(tmp_path, body.replace(check, other)))
    assert done.returncode == 1 and message in done.stdout, done.stdout


def test_a_given_of_0_in_front_of_a_letter_prints_a_term_that_is_not_there_and_is_reported(tmp_path):
    # {given.k}θ with k = 0 prints 0θ. The checker says which given it is and what to do.
    body = LETTERS.read_text(encoding="utf-8")
    assert body.count("a = 1\nk = 4\nt = -3") == 1 and body.count('answer = "-3"') == 1
    done = checked(write(tmp_path, body.replace("a = 1\nk = 4\nt = -3", "a = 1\nk = 0\nt = -3").replace('answer = "-3"', 'answer = "9"')))
    assert done.returncode == 1 and "  FAIL  value" in done.stdout, done.stdout
    assert ("{given.k} is written in front of a letter or a bracket, and it is 0, so it prints a term that is not there, such as 0x. "
            "Leave that term out of what is written, or use another number.") in done.stdout, done.stdout


FUNCTIONS = Path(__file__).resolve().parent / "fixtures" / "functions_pack.toml"


def test_the_answer_checker_confirms_answers_that_are_not_polynomials(tmp_path):
    # A trigonometric expression simplified, a sine model, a polar equation, derivatives by the product and chain
    # rules, a limit, an exact area, an antiderivative by parts, a root of letters, a formula solved for a letter that
    # is squared, growth with the letter in the power and the time to double, an nth term and the sum of a geometric
    # sequence, |x| moved about, an inverse with a root, powers that are fractions, and an integral and a sum left as
    # they are written.
    done = checked(FUNCTIONS)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "21 of 21 answers confirmed." in done.stdout and "look" not in done.stdout, done.stdout
    for line in (r"  ok    identity   (the gap gives \tan x)", r"  ok    tide   (the gap gives d = 2\sin\left(\frac{\pi t}{12}\right) + 7)", r"  ok    polar   (the gap gives r = 8\cos\theta)",
                 "  ok    product   (the gap gives 3x)", r"  ok    chain   (the gap gives 5\cos 4x)", r"  ok    limit   (the gap gives \frac{\sqrt{7}}{7})", "  ok    area   (the gap gives -1)",
                 r"  ok    parts   (the gap gives \frac{1}{2}x^2\sin x)", r"  ok    radical   (the gap gives 25x^2\sqrt{2x})", r"  ok    radius   (the gap gives r = \frac{V}{\pi h})",
                 r"  ok    growth   (the gap gives N = 800 \cdot 0.05^{t})", "  ok    double   (the gap gives 20)", r"  ok    sequence   (the gap gives a_n = 4 \cdot 5^{n})",
                 r"  ok    series   (the gap gives 3 \cdot 2^{n - 1})", "  ok    vee   (the gap gives y = 5 - 2|x - 3|)", r"  ok    inverse   (the gap gives f^{-1}(x) = \sqrt{x} - 4)",
                 r"  ok    power   (the gap gives \sqrt[9]{x^5})", r"  ok    rootslope   (the gap gives 4\sqrt{x})", r"  ok    riemann   (the gap gives \int_{0}^{3} x^3\,dx)",
                 r"  ok    sigma   (the gap gives \sum_{i=1}^{n} \left(3i + 4\right))"):
        assert line in done.stdout, (line, done.stdout)


@pytest.mark.parametrize("stated, wrong", [
    # The question restated, a rule misapplied, a number or a sign off, a decimal for an exact value, a factor left
    # under a root, logs left apart, the constant left off, one piece of a function with bars, a sum after a sigma
    # with no brackets.
    (r"answer = 'x = \log_2 11'", r"answer = 'x = \log_{11} 2'"),
    (r"answer = 'x = \log_2 11'", r"answer = 'x = 3.46'"),
    (r"answer = 'x = \log_2 11'", r"answer = 'x = \frac{11}{2}'"),
    (r"answer = '\cot x'", r"answer = '\csc x \cos x'"),
    (r"answer = '\cot x'", r"answer = '\tan x'"),
    (r"answer = '\cot x'", r"answer = '\cos x'"),
    (r"answer = '\cot x'", r"answer = '\frac{\cos x}{\sin x}'"),
    (r"answer = 'd = 2\sin\left(\frac{\pi t}{6}\right) + 7'", r"answer = 'd = 2\sin\left(\frac{\pi t}{12}\right) + 7'"),
    (r"answer = 'd = 2\sin\left(\frac{\pi t}{6}\right) + 7'", r"answer = 'd = 7\sin\left(\frac{\pi t}{6}\right) + 2'"),
    (r"answer = 'd = 2\sin\left(\frac{\pi t}{6}\right) + 7'", r"answer = 'd = 2\cos\left(\frac{\pi t}{6}\right) + 7'"),
    (r"answer = 'd = 2\sin\left(\frac{\pi t}{6}\right) + 7'", r"answer = 'd = 2\sin\left(\frac{t}{6}\right) + 7'"),
    (r"answer = 'r = 8\sin\theta'", r"answer = 'r = 8\cos\theta'"),
    (r"answer = 'r = 8\sin\theta'", r"answer = 'r = 4\sin\theta'"),
    (r"answer = 'r = 8\sin\theta'", r"answer = 'r^2 = 8r\sin\theta'"),
    (r"answer = '3x^2\ln x + x^2'", r"answer = '3x^2\ln x + x^3'"),
    (r"answer = '3x^2\ln x + x^2'", r"answer = '3x'"),
    (r"answer = '3x^2\ln x + x^2'", r"answer = '3x^2\ln x + \frac{x^3}{x}'"),
    (r"answer = '20\cos 4x'", r"answer = '5\cos 4x'"),
    (r"answer = '20\cos 4x'", r"answer = '20\cos x'"),
    (r"answer = '20\cos 4x'", r"answer = '-20\cos 4x'"),
    (r"answer = '20\cos 4x'", r"answer = '20\sin 4x'"),
    (r"answer = '\frac{\sqrt{7}}{14}'", r"answer = '\frac{\sqrt{7}}{7}'"),
    (r"answer = '\frac{\sqrt{7}}{14}'", r"answer = '0'"),
    (r"answer = '\frac{\sqrt{7}}{14}'", r"answer = '0.189'"),
    (r"answer = '3\ln 3'", r"answer = '3\ln 4'"),
    (r"answer = '3\ln 3'", r"answer = '3\ln 6 - 3\ln 2'"),
    (r"answer = '3\ln 3'", r"answer = '3.296'"),
    (r"answer = '3\ln 3'", r"answer = '-1'"),
    (r"answer = 'x\sin x + \cos x + C'", r"answer = 'x\sin x - \cos x + C'"),
    (r"answer = 'x\sin x + \cos x + C'", r"answer = 'x\sin x + \cos x'"),
    (r"answer = 'x\sin x + \cos x + C'", r"answer = '\frac{1}{2}x^2\sin x + C'"),
    (r"answer = '5x^2\sqrt{2x}'", r"answer = '\sqrt{50x^5}'"),
    (r"answer = '5x^2\sqrt{2x}'", r"answer = '5x^2\sqrt{2}'"),
    (r"answer = '5x^2\sqrt{2x}'", r"answer = '25x^2\sqrt{2x}'"),
    (r"answer = '5x^2\sqrt{2x}'", r"answer = '5x\sqrt{2x^3}'"),
    (r"answer = 'r = \sqrt{\frac{V}{\pi h}}'", r"answer = 'r = \frac{V}{\pi h}'"),
    (r"answer = 'r = \sqrt{\frac{V}{\pi h}}'", r"answer = 'r = \sqrt{\frac{V}{h}}'"),
    (r"answer = 'r = \sqrt{\frac{V}{\pi h}}'", r"answer = 'r = \frac{\sqrt{V}}{\pi h}'"),
    (r"answer = 'N = 800(1.05)^t'", r"answer = 'N = 800(0.05)^t'"),
    (r"answer = 'N = 800(1.05)^t'", r"answer = 'N = 800(1.5)^t'"),
    (r"answer = 'N = 800(1.05)^t'", r"answer = 'N = 800 + 1.05t'"),
    (r"answer = 'N = 800(1.05)^t'", r"answer = 'N = 800(1.05)t'"),
    (r"answer = 't = \frac{\ln 2}{\ln 1.05}'", r"answer = 't = 20'"),
    (r"answer = 't = \frac{\ln 2}{\ln 1.05}'", r"answer = 't = 14.2'"),
    (r"answer = 't = \frac{\ln 2}{\ln 1.05}'", r"answer = 't = \frac{\ln 1.05}{\ln 2}'"),
    (r"answer = 'a_n = 4 \cdot 5^{n-1}'", r"answer = 'a_n = 4 \cdot 5^n'"),
    (r"answer = 'a_n = 4 \cdot 5^{n-1}'", r"answer = 'a_n = 20^{n-1}'"),
    (r"answer = 'a_n = 4 \cdot 5^{n-1}'", r"answer = 'a_n = 5 \cdot 4^{n-1}'"),
    (r"answer = '3 \cdot 2^n - 3'", r"answer = '3 \cdot 2^{n-1}'"),
    (r"answer = '3 \cdot 2^n - 3'", r"answer = '3 \cdot 2^n'"),
    (r"answer = '3 \cdot 2^n - 3'", r"answer = '6^n - 3'"),
    (r"answer = 'y = -2|x + 3| + 5'", r"answer = 'y = -2|x - 3| + 5'"),
    (r"answer = 'y = -2|x + 3| + 5'", r"answer = 'y = 2|x + 3| + 5'"),
    (r"answer = 'y = -2|x + 3| + 5'", r"answer = 'y = -2x - 1'"),
    (r"answer = 'y = -2|x + 3| + 5'", r"answer = 'y = 2x + 11'"),
    (r"answer = 'f^{-1}(x) = \sqrt{x - 6} + 2'", r"answer = 'f^{-1}(x) = \sqrt{x} - 4'"),
    (r"answer = 'f^{-1}(x) = \sqrt{x - 6} + 2'", r"answer = 'f^{-1}(x) = \sqrt{x + 6} + 2'"),
    (r"answer = 'f^{-1}(x) = \sqrt{x - 6} + 2'", r"answer = 'f^{-1}(x) = (x - 6)^2 + 2'"),
    (r"answer = 'x^2'", r"answer = 'x^{5/9}'"),
    (r"answer = 'x^2'", r"answer = 'x^6'"),
    (r"answer = 'x^2'", r"answer = 'x^{1/3}x^{5/3}'"),
    (r"answer = '\frac{4}{\sqrt{x}}'", r"answer = '4\sqrt{x}'"),
    (r"answer = '\frac{4}{\sqrt{x}}'", r"answer = '\frac{8}{\sqrt{x}}'"),
    (r"answer = '\frac{4}{\sqrt{x}}'", r"answer = '\frac{4}{x}'"),
    (r"answer = '\int_2^5 x^3\,dx'", r"answer = '\int_0^3 x^3\,dx'"),
    (r"answer = '\int_2^5 x^3\,dx'", r"answer = '\int_2^5 x^2\,dx'"),
    (r"answer = '\int_2^5 x^3\,dx'", r"answer = '\int_2^5 3x^3\,dx'"),
    (r"answer = '\int_2^5 x^3\,dx'", r"answer = '\frac{609}{4}'"),
    (r"answer = '\sum_{i=1}^{n} (3i + 1)'", r"answer = '\sum_{i=1}^{n} (3i + 4)'"),
    (r"answer = '\sum_{i=1}^{n} (3i + 1)'", r"answer = '\sum_{i=0}^{n} (3i + 1)'"),
    (r"answer = '\sum_{i=1}^{n} (3i + 1)'", r"answer = '\sum_{i=1}^{n} 3i + 1'"),
])
def test_an_answer_that_is_not_a_polynomial_restated_misworked_or_in_decimals_is_not_confirmed(tmp_path, stated, wrong):
    body = FUNCTIONS.read_text(encoding="utf-8")
    assert body.count(stated) == 1, stated
    done = checked(write(tmp_path, body.replace(stated, wrong)))
    assert done.returncode == 1 and "The pack states" in done.stdout and "20 of 21 answers confirmed." in done.stdout, done.stdout


@pytest.mark.parametrize("stated, other", [
    # The same answer in another usual writing: its terms turned round, factored, a log in another base, a root as a
    # fraction power, bars typed another way, another letter under an integral or a sigma, the range of a sum moved.
    (r"answer = 'x = \log_2 11'", r"answer = 'x = \frac{\ln 11}{\ln 2}'"),
    (r"answer = 'x = \log_2 11'", r"answer = 'x = \frac{\log 11}{\log 2}'"),
    (r"answer = '\cot x'", r"answer = '\cot(x)'"),
    (r"answer = 'd = 2\sin\left(\frac{\pi t}{6}\right) + 7'", r"answer = 'd = 7 + 2\sin\frac{\pi t}{6}'"),
    (r"answer = 'd = 2\sin\left(\frac{\pi t}{6}\right) + 7'", r"answer = 'd = 2\sin\left(\frac{\pi}{6}t\right) + 7'"),
    (r"answer = 'd = 2\sin\left(\frac{\pi t}{6}\right) + 7'", r"answer = 'd = 2\cos\left(\frac{\pi t}{6} - \frac{\pi}{2}\right) + 7'"),
    (r"answer = 'r = 8\sin\theta'", r"answer = 'r = 8\sin θ'"),
    (r"answer = 'r = 8\sin\theta'", r"answer = '8\sin\theta = r'"),
    (r"answer = '3x^2\ln x + x^2'", r"answer = 'x^2 + 3x^2\ln x'"),
    (r"answer = '3x^2\ln x + x^2'", r"answer = 'x^2(3\ln x + 1)'"),
    (r"answer = '20\cos 4x'", r"answer = '20\cos(4x)'"),
    (r"answer = '\frac{\sqrt{7}}{14}'", r"answer = '\frac{1}{14}\sqrt{7}'"),
    (r"answer = '3\ln 3'", r"answer = '\ln 27'"),
    (r"answer = '3\ln 3'", r"answer = '3\ln(3)'"),
    (r"answer = 'x\sin x + \cos x + C'", r"answer = '\cos x + x\sin x + C'"),
    (r"answer = 'x\sin x + \cos x + C'", r"answer = 'x\sin x + \cos x + K'"),
    (r"answer = '5x^2\sqrt{2x}'", r"answer = '5x^2\sqrt{2}\sqrt{x}'"),
    (r"answer = '5x^2\sqrt{2x}'", r"answer = '5\sqrt{2}x^{5/2}'"),
    (r"answer = 'r = \sqrt{\frac{V}{\pi h}}'", r"answer = 'r = \frac{\sqrt{V}}{\sqrt{\pi h}}'"),
    (r"answer = 'r = \sqrt{\frac{V}{\pi h}}'", r"answer = 'r = \frac{\sqrt{\pi hV}}{\pi h}'"),
    (r"answer = 'N = 800(1.05)^t'", r"answer = 'N = 800 \cdot 1.05^t'"),
    (r"answer = 'N = 800(1.05)^t'", r"answer = 'N = 800\left(\frac{21}{20}\right)^t'"),
    (r"answer = 't = \frac{\ln 2}{\ln 1.05}'", r"answer = 't = \log_{1.05} 2'"),
    (r"answer = 't = \frac{\ln 2}{\ln 1.05}'", r"answer = 't = \frac{\log 2}{\log 1.05}'"),
    (r"answer = 'a_n = 4 \cdot 5^{n-1}'", r"answer = 'a_n = 4(5)^{n-1}'"),
    (r"answer = 'a_n = 4 \cdot 5^{n-1}'", r"answer = 'a_n = \frac{4}{5} \cdot 5^n'"),
    (r"answer = '3 \cdot 2^n - 3'", r"answer = '3(2^n - 1)'"),
    (r"answer = '3 \cdot 2^n - 3'", r"answer = '-3 + 3 \cdot 2^n'"),
    (r"answer = 'y = -2|x + 3| + 5'", r"answer = 'y = 5 - 2|x + 3|'"),
    (r"answer = 'y = -2|x + 3| + 5'", r"answer = 'y = -2\left|x + 3\right| + 5'"),
    (r"answer = 'f^{-1}(x) = \sqrt{x - 6} + 2'", r"answer = 'f^{-1}(x) = 2 + \sqrt{x - 6}'"),
    (r"answer = '\frac{4}{\sqrt{x}}'", r"answer = '4x^{-1/2}'"),
    (r"answer = '\frac{4}{\sqrt{x}}'", r"answer = '\frac{4\sqrt{x}}{x}'"),
    (r"answer = '\int_2^5 x^3\,dx'", r"answer = '\int_2^5 t^3\,dt'"),
    (r"answer = '\int_2^5 x^3\,dx'", r"answer = '\int_{2}^{5} x^{3} dx'"),
    (r"answer = '\sum_{i=1}^{n} (3i + 1)'", r"answer = '\sum_{k=1}^{n} (3k + 1)'"),
    (r"answer = '\sum_{i=1}^{n} (3i + 1)'", r"answer = '\sum_{i=0}^{n-1} (3i + 4)'"),
])
def test_an_answer_that_is_not_a_polynomial_is_confirmed_in_its_usual_writings(tmp_path, stated, other):
    body = FUNCTIONS.read_text(encoding="utf-8")
    assert body.count(stated) == 1, stated
    done = checked(write(tmp_path, body.replace(stated, other)))
    assert done.returncode == 0 and "21 of 21 answers confirmed." in done.stdout, done.stdout


@pytest.mark.parametrize("check, other, message", [
    # What is past the engine is refused by name, and says what to do.
    ("check = 'var x = P(\"x\"); return x.mul(cos(x)).integral();'", "check = 'var x = P(\"x\"); return cos(x.pow(2)).integral();'",
     r"The antiderivative of \cos x^2 is past what is worked out here. For an area, integral(f, low, high) works it in decimals to round."),
    ("check = 'return P(given.k).div(P(\"x\")).integral(given.a, given.b);'", "check = 'return P(given.k).div(P(\"x\")).integral(-given.a, given.b);'",
     r"Between -2 and 6 this function breaks off, so the area is not its antiderivative at the two ends. Split it where it breaks, or work in decimals."),
    ("check = 'return P(given.k).div(P(\"x\")).integral(given.a, given.b);'", "check = 'return P(given.k).div(P(\"x\")).integral(given.a, Infinity);'",
     "This area has no value: it grows without end, so the integral diverges."),
    ("check = 'return sigma(pow(given.ratio, P(\"k\")).mul(given.first), \"k\", 0, P(\"n\").sub(1));'", "check = 'return sigma(pow(given.ratio, P(\"k\")).mul(given.first), \"k\", 0, Infinity);'",
     "This sum has no value: its ratio is 2, and the terms do not shrink."),
    ("check = 'return root(P(\"x\")).mul(given.c).derivative();'", "check = 'return ln(P(\"x\").sub(given.c)).at(given.c);'", "The log of 0 is not a number"),
])
def test_a_check_that_asks_what_is_past_the_engine_is_refused_with_the_reason(tmp_path, check, other, message):
    body = FUNCTIONS.read_text(encoding="utf-8")
    assert body.count(check) == 1, check
    done = checked(write(tmp_path, body.replace(check, other)))
    assert done.returncode == 1 and message in done.stdout, done.stdout


ANSWERS = Path(__file__).resolve().parent / "fixtures" / "answers_pack.toml"


def test_the_answer_checker_confirms_answers_that_are_more_than_one_number(tmp_path):
    # A point, a set, an inequality, an equation, a time, an amount in units, a remainder, a ratio, a matrix, a statement
    # in logic, a number in words, and what the standard methods give: each check builds the answer as what it is.
    done = checked(ANSWERS)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "40 of 40 answers confirmed." in done.stdout and "look" not in done.stdout, done.stdout
    # A gap the pack names gives an answer of the same kind, and a different one.
    for line in (r"  ok    point   (the gap gives \left(5, 6\right))".replace("\\left(5, 6\\right)", "(5, 6)"), "  ok    time   (the gap gives 9:15 a.m.)",
                 "  ok    ratio   (the gap gives 4:3)", "  ok    truth   (the gap gives T, F, F, F)", "  ok    tables   (the gap gives 7)"):
        assert line in done.stdout, (line, done.stdout)


@pytest.mark.parametrize("stated, wrong, message", [
    # The same point with its numbers the other way round is another point.
    (r"answer = '\left(\frac{1}{2}, 4\right)'", r"answer = '\left(4, \frac{1}{2}\right)'", r"The pack states \left(4, \frac{1}{2}\right) but check gives \left(\frac{1}{2}, 4\right)."),
    (r"answer = '\{1, 2, 4, 5, 8\}'", r"answer = '\{1, 2, 4, 5\}'", r"but check gives \{1, 2, 4, 5, 8\}."),
    (r"answer = 'x \ge \frac{7}{2}'", r"answer = 'x > \frac{7}{2}'", r"but check gives x \ge \frac{7}{2}."),
    ("answer = 'y = 2x - 3'", "answer = 'y = 2x + 3'", "The pack states y = 2x + 3 but check gives y = 2x - 3."),
    ("answer = '7 × n = 56'", "answer = '7 + n = 56'", "The pack states 7 + n = 56 but check gives"),
    ("answer = '2:05 p.m.'", "answer = '2:05 a.m.'", "The pack states 2:05 a.m. but check gives 2:05 p.m."),
    ("answer = '2 h 25 min'", "answer = '2 h 45 min'", "but check gives 2 h 25 min."),
    ("answer = '9 R 3'", "answer = '9 R 2'", "The pack states 9 R 2 but check gives 9 R 3."),
    ("answer = '3:4'", "answer = '4:3'", "The pack states 4:3 but check gives 3:4."),
    ("answer = 'even: 4, 10; odd: 7, 9, 13'", "answer = 'even: 4, 10, 7; odd: 9, 13'", "but check gives even: 4, 10; odd: 7, 9, 13."),
    ("answer = 'four hundred seven'", "answer = 'four hundred seventy'", "but check gives four hundred seven."),
    ("answer = 'XXIX'", "answer = 'XXXI'", "The pack states XXXI but check gives XXIX."),
    (r"answer = '0.\overline{45}'", r"answer = '0.\overline{54}'", "The pack states"),
    (r"answer = '8.4 \times 10^{7}'", r"answer = '8.4 \times 10^{6}'", "The pack states"),
])
def test_an_answer_of_another_kind_that_is_stated_wrong_is_not_confirmed(tmp_path, stated, wrong, message):
    body = ANSWERS.read_text(encoding="utf-8")
    assert body.count(stated) == 1, stated
    done = checked(write(tmp_path, body.replace(stated, wrong)))
    assert done.returncode == 1 and message in done.stdout, done.stdout


@pytest.mark.parametrize("stated, other", [
    # Each of these says the same answer another usual way, and is confirmed as it is written.
    (r"answer = '\left(\frac{1}{2}, 4\right)'\nshow_as = \"math\"".replace("\\n", "\n").replace('\\"', '"'), "answer = '(0.5, 4)'"),
    (r"answer = 'x \ge \frac{7}{2}'", r"answer = '\left[\frac{7}{2}, \infty\right)'"),
    ("answer = 'y = 2x - 3'", "answer = '2x - y = 3'"),
    ("answer = '7 × n = 56'", "answer = '56 ÷ n = 7'"),
    ("answer = '2:05 p.m.'", "answer = '2:05 PM'"),
    ("answer = '2 h 25 min'", "answer = '2 hours 25 minutes'"),
    ("answer = '9 R 3'", "answer = '9 remainder 3'"),
    ("answer = '3:4'", "answer = '3 to 4'"),
    ("answer = 'even: 4, 10; odd: 7, 9, 13'", "answer = 'odd: 13, 9, 7; even: 10, 4'"),
])
def test_an_answer_of_another_kind_is_confirmed_however_it_is_usually_written(tmp_path, stated, other):
    body = ANSWERS.read_text(encoding="utf-8")
    assert body.count(stated) == 1, stated
    done = checked(write(tmp_path, body.replace(stated, other)))
    assert done.returncode == 0 and "40 of 40 answers confirmed." in done.stdout, done.stdout


def test_a_problem_can_give_a_set_of_data_as_one_list(tmp_path):
    pack = pack_file.load(ANSWERS)
    median = next(problem for problem in pack["problem"] if problem["id"] == "median")
    assert median["given"] == {"laps": [12, 31, 105, 8, 64]} and "{given.laps}" in median["text"]["en"]
    # Every value of the list is a number the problem states: one the list does not hold is still doubted.
    body = ANSWERS.read_text(encoding="utf-8")
    off = checked(write(tmp_path, body.replace("return Data(given.laps).median();", "return Data(given.laps).median().add(7).sub(7);")))
    assert off.returncode == 1 and re.search(r"^  look  median$\n^        check uses 7, which the problem does not state", off.stdout, re.M), off.stdout
    # A list is printed whole where its place is, so a problem that leaves it out is told.
    with pytest.raises(pack_file.PackError, match=r"given laps is not printed in its text in en"):
        pack_file.load(write(tmp_path, body.replace("Five runners took {given.laps} seconds.", "Five runners ran.")))


def test_the_answer_checker_prints_what_a_check_kept(tmp_path):
    done = checked(Path(pack_file.__file__).resolve().parent.parent / "samples" / "trig-tree-shadow" / "pack.toml")
    assert done.returncode == 0 and "        keeps hyp_squared = 289, opp_squared = 64, difference = 225, adjacent = 15" in done.stdout, done.stdout


# ---------- faults the audit of 2026-12-05 found ----------

@pytest.mark.parametrize("change, message", [
    # A slip in a field's name used to drop the field without a word: the page then printed 25/2 for $12.50.
    (lambda s: s.replace('level = "practice"', 'level = "practice"\nshow_ass = "mixed"'),
     "Problem p1 has show_ass, which is not one of its fields, so it would be ignored. Did you mean show_as?"),
    (lambda s: s.replace('level = "practice"', 'level = "practice"\nunits = { en = "miles" }'), "Problem p1 has units.*Did you mean unit?"),
    (lambda s: s.replace('level = "practice"', 'level = "practice"\ncross_chek = "return 7;"'), "Did you mean cross_check?"),
    (lambda s: s.replace('level = "practice"', 'level = "practice"\ntrapp = "return 7;"'), "Did you mean trap?"),
    (lambda s: s.replace('level = "practice"', 'level = "practice"\nkey_figur = { line = [0, 2] }'), "Did you mean key_figure?"),
    (lambda s: s.replace("[problem.hints]", "[problem.hint]"), "Problem p1 has hint.*Did you mean hints?"),
    (lambda s: s.replace('level = "practice"', 'level = "practice"\npoints = 2'), r"Problem p1 has points, which is not one of its fields, so it would be ignored\. Its fields are: id, level, form"),
    (lambda s: 'themee = "soccer"\n' + s, "pack.toml has themee.*Did you mean theme?"),
    (lambda s: 'lang = ["en", "es"]\n' + s.replace('langs = ["en", "es"]\n', ""), "pack.toml has lang, .*Did you mean langs?"),
    (lambda s: s.replace('[example]\nanswer = "1"', '[example]\nanswer = "1"\nshow_ass = "integer"'), "The worked example has show_ass.*Did you mean show_as?"),
])
def test_a_field_the_kit_does_not_know_is_refused_and_the_nearest_name_is_offered(tmp_path, change, message):
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, change(GOOD)))


def test_every_field_a_pack_in_the_repo_uses_is_one_the_validator_knows():
    import tomllib
    root = Path(__file__).resolve().parent.parent
    packs = sorted(root.glob("samples/*/pack.toml")) + sorted((root / "tests" / "fixtures").glob("*_pack.toml"))
    assert len(packs) >= 15
    for path in packs:
        pack = tomllib.loads(path.read_text(encoding="utf-8"))
        assert set(pack) <= set(pack_file.PACK_FIELDS), path
        for problem in pack.get("problem", []):
            assert set(problem) <= set(pack_file.PROBLEM_FIELDS), path
        if isinstance(pack.get("example"), dict):
            assert set(pack["example"]) <= set(pack_file.EXAMPLE_FIELDS), path
    assert pack_file.schema()["problem_fields"] == list(pack_file.PROBLEM_FIELDS)


BIG = GOOD.replace('check = "return F(3, 5).add(F(4, 5));"\n[problem.text]\nen = "Maya ran 3/5 of a mile and then 4/5 of a mile."\nes = "Maya corrió 3/5 de milla y luego 4/5."',
                   'check = "return F(3, 5).add(F(4, 5));"\n[problem.given]\nn = 12345678901234567\n[problem.text]\n'
                   'en = "Maya ran 3/5 of a mile and then 4/5 of a mile, {given.n} steps."\nes = "Maya corrió 3/5 de milla y luego 4/5, {given.n} pasos."')


def test_a_whole_number_too_large_to_reach_the_page_exactly_is_written_in_quotes(tmp_path):
    assert "n = 12345678901234567" in BIG
    # Bare, it would reach the page as 12,345,678,901,234,568.
    with pytest.raises(pack_file.PackError, match=r'given\.n is 12345678901234567, a whole number too large to reach the page exactly: past '
                                                   r'9,007,199,254,740,991 .* Write it in quotes, "12345678901234567"'):
        pack_file.load(write(tmp_path, BIG))
    pack = pack_file.load(write(tmp_path, BIG.replace("n = 12345678901234567", 'n = "12345678901234567"')))
    assert pack["problem"][0]["given"]["n"] == "12345678901234567"
    # The largest number that does arrive exactly is still taken bare.
    assert pack_file.load(write(tmp_path, BIG.replace("12345678901234567", "9007199254740991")))["problem"][0]["given"]["n"] == 2 ** 53 - 1


def test_the_answer_checker_works_a_large_given_exactly_and_prints_it_with_its_commas(tmp_path):
    quoted = BIG.replace("n = 12345678901234567", 'n = "12345678901234567"').replace('answer = "1 2/5"', 'answer = "24691357802469134"')
    exact = checked(write(tmp_path, quoted.replace('check = "return F(3, 5).add(F(4, 5));"\n[problem.given]', 'check = "return F(given.n).mul(2);"\n[problem.given]')))
    assert exact.returncode == 0 and "2 of 2 answers confirmed." in exact.stdout, exact.stdout
    # Plain arithmetic on it loses digits, and is refused where it used to be confirmed with the wrong ones.
    plain = checked(write(tmp_path, quoted.replace('check = "return F(3, 5).add(F(4, 5));"\n[problem.given]', 'check = "return 2 * given.n;"\n[problem.given]')))
    assert plain.returncode == 1 and "is past 9,007,199,254,740,991, where plain arithmetic stops being exact" in plain.stdout, plain.stdout


LABELS = Path(__file__).resolve().parent / "fixtures" / "labels_pack.toml"


def test_a_given_written_in_a_picture_is_the_number_the_text_and_the_check_read(tmp_path):
    # It used to print as it was typed, braces and all, so a pack typed the number twice and the two could differ.
    pack = pack_file.load(LABELS)
    first, second, third = pack["problem"]
    # Alone in a setting, the given is the number itself, and the picture is drawn from it. In a label it is written among the words.
    assert first["figure"] == {"shape": [[0, 0], [8, 0], [8, 7], [0, 7]], "sides": ["8 cm", "7 cm", "", ""]}
    assert pack["example"]["figure"]["sides"] == ["3 cm", "2 cm", "", ""]
    assert third["figure"]["table"][0] == ["side", "9"]
    # On the key, a value the check kept stays for the page to write in once the checks have run, beside the answer at {}.
    assert first["key_figure"]["sides"] == ["8 cm", "7 cm", "{kept.around} around", ""]
    assert third["key_figure"]["table"][1:] == [["around", "{kept.around}"], ["area", "{}"]]
    # A given the picture prints is stated, though the text does not print it: the first problem's text has no number in it.
    assert "{given" not in first["text"]["en"] and first["given"] == {"long": 8, "wide": 7}
    done = checked(LABELS)
    assert done.returncode == 0 and "4 of 4 answers confirmed." in done.stdout and "look" not in done.stdout, done.stdout
    assert "keeps around = 30" in done.stdout and "keeps around = 36" in done.stdout, done.stdout


@pytest.mark.parametrize("old, new, message", [
    ('sides = ["{given.long} cm", "{given.wide} cm", "", ""] }\nkey_figure', 'sides = ["{given.length} cm", "{given.wide} cm", "", ""] }\nkey_figure',
     r"Problem p1: its figure writes \{given.length\}, and its given has no length\."),
    ('"{kept.around} around"', '"{kept.round} around"', r'Problem p1: its key_figure writes \{kept.round\}, and its check keeps no value by that name\. In check, write keep\("round", value\)\.'),
    ('sides = ["{given.long} cm", "{given.wide} cm", "", ""] }\nkey_figure', 'sides = ["{given.long} cm", "{kept.around}", "", ""] }\nkey_figure',
     r"Problem p1: its figure writes \{kept.around\}\. A value a check kept is printed on the key: write it in key_figure\."),
    ('"{given.wide} m", "", ""] }\nkey_figure', '"{ given.wide } m", "", ""] }\nkey_figure', "Problem p2: its figure has a place that is not written as one"),
    # Where the key's picture takes a number, a kept value cannot stand: its size is not known until the checks run.
    ('key_figure = { shape = [[0, 0], [9, 0], [9, 6], [0, 6]], sides = ["{} m"', 'key_figure = { shape = [[0, 0], ["{kept.long}", 0], [9, 6], [0, 6]], sides = ["{} m"',
     r"its key_figure writes \{kept.long\}, and its check keeps no value by that name"),
    ('[problem.given]\narea = 54\nwide = 6', '[problem.given]\narea = 54\nwide = 6\nspare = 4', "Problem p2: its given spare is not printed in its text in en, nor in its picture"),
])
def test_a_place_in_a_picture_that_names_nothing_is_refused_with_a_reason(tmp_path, old, new, message):
    body = LABELS.read_text(encoding="utf-8")
    assert body.count(old) == 1, old
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, body.replace(old, new)))


def test_a_kept_value_cannot_stand_where_the_keys_picture_takes_a_number(tmp_path):
    body = LABELS.read_text(encoding="utf-8")
    old = 'key_figure = { shape = [[0, 0], ["{given.long}", 0], ["{given.long}", "{given.wide}"], [0, "{given.wide}"]]'
    assert body.count(old) == 1
    with pytest.raises(pack_file.PackError, match=r'A value a check kept can be written in a label of the key\'s picture\. Where the picture takes a '
                                                   r'number, write the number, or "\{\}" for the answer\.'):
        pack_file.load(write(tmp_path, body.replace(old, 'key_figure = { shape = [[0, 0], ["{kept.around}", 0], ["{given.long}", "{given.wide}"], [0, "{given.wide}"]]')))


# ---------- a worked example worded like a problem, and number words in another language ----------

SEATS = '''
benchmarks = ["MA.4.FR.2.2"]
langs = ["en"]

[example]
answer = "12"
check = "return given.rows * given.seats;"
[example.given]
rows = 3
seats = 4
[example.text]
en = "There are {given.rows} rows of {given.seats} seats. How many seats are there?"
[example.steps]
en = ["Each row has the same number of seats.", "Multiply the rows by the seats in a row: {}."]

[[problem]]
id = "p1"
level = "practice"
form = "direct"
answer = "35"
check = "return given.rows * given.seats;"
[problem.given]
rows = 5
seats = 7
[problem.text]
en = "There are {given.rows} rows of {given.seats} seats. How many seats are there?"
[problem.hints]
en = ["A.", "B.", "C."]
[problem.solution]
en = ["Each row has the same number of seats.", "Multiply the rows by the seats in a row: {}."]
[problem.work]
en = "Draw the rows."
'''
BARS_ASKED = '''
benchmarks = ["MA.4.FR.2.2"]
langs = ["en"]

[example]
answer = "3/4"
check = "return F(figure.shaded);"
figure = { shaded = "3/4" }
[example.text]
en = "What fraction of the bar is shaded?"
[example.steps]
en = ["Count the equal parts of the bar.", "Count the shaded parts: {}."]

[[problem]]
id = "p1"
level = "practice"
form = "direct"
answer = "2/5"
check = "return F(figure.shaded);"
figure = { shaded = "2/5" }
[problem.text]
en = "What fraction of the bar is shaded?"
[problem.hints]
en = ["A.", "B.", "C."]
[problem.solution]
en = ["Count the equal parts of the bar.", "Count the shaded parts: {}."]
[problem.work]
en = "Count the parts."
'''
SAME_TEXT = "Problem p1 has the same text as the worked example in en. Give the worked example its own numbers."


def test_a_worked_example_worded_like_a_problem_is_its_own_where_its_numbers_are(tmp_path):
    # The two are compared as the page prints them, each with its own givens written in.
    assert pack_file.load(write(tmp_path, SEATS))["example"]["given"] == {"rows": 3, "seats": 4}
    same = SEATS.replace("rows = 5\nseats = 7", "rows = 3\nseats = 4").replace('answer = "35"', 'answer = "12"')
    with pytest.raises(pack_file.PackError, match=re.escape(SAME_TEXT)):
        pack_file.load(write(tmp_path, same))
    # The numbers may also be written in the words, and then the same words are the same problem.
    typed = SEATS.replace("{given.rows} rows of {given.seats} seats", "3 rows of 4 seats", 1) \
        .replace('check = "return given.rows * given.seats;"\n[example.given]\nrows = 3\nseats = 4\n', 'check = "return 3 * 4;"\n')
    assert pack_file.load(write(tmp_path, typed))
    with pytest.raises(pack_file.PackError, match=re.escape(SAME_TEXT)):
        pack_file.load(write(tmp_path, typed.replace("rows = 5\nseats = 7", "rows = 3\nseats = 4").replace('answer = "35"', 'answer = "12"')))


def test_a_worked_example_worded_like_a_problem_is_its_own_where_its_picture_is(tmp_path):
    assert pack_file.load(write(tmp_path, BARS_ASKED))["problem"][0]["figure"] == {"shaded": "2/5"}
    same = BARS_ASKED.replace('figure = { shaded = "2/5" }', 'figure = { shaded = "3/4" }').replace('answer = "2/5"', 'answer = "3/4"')
    with pytest.raises(pack_file.PackError, match=re.escape(SAME_TEXT)):
        pack_file.load(write(tmp_path, same))
    # A picture on one of the two alone is not a picture question asked twice: the words are the problem.
    with pytest.raises(pack_file.PackError, match=re.escape(SAME_TEXT)):
        pack_file.load(write(tmp_path, GOOD.replace(
            'en = "Maya ran 3/5 of a mile and then 4/5 of a mile."', 'en = "Ana walked 2/5 of a mile, then 3/5 of a mile. How far in all?"',
        ).replace('answer = "1 2/5"\n', 'answer = "1 2/5"\nfigure = { shaded = "7/5" }\n')))
    import shutil, subprocess
    if shutil.which("node"):
        root = Path(pack_file.__file__).resolve().parent.parent
        for body in (SEATS, BARS_ASKED):
            done = subprocess.run(["node", str(root / "src" / "check_answers.mjs"), str(write(tmp_path, body))], capture_output=True, text=True)
            assert done.returncode == 0 and "2 of 2 answers confirmed." in done.stdout, done.stdout


MANGOES = HAITIAN.replace('answer = "1 2/5"\ncheck = "return F(3, 5).add(F(4, 5));"', 'answer = "15"\ncheck = "return 3 * 5;"') \
    .replace('ht = "Maya kouri 3/5 mil, apre sa 4/5 mil."', 'ht = "Gen twa bwat ak senk mango nan chak bwat. Konbyen mango ki genyen?"') \
    .replace('ht = ["3 senkyèm ak 4 senkyèm fè 7 senkyèm.", "7 senkyèm se {} mil."]', 'ht = ["Gen menm kantite mango nan chak bwat.", "Miltipliye yo: {} mango."]')
NUMBER_WORDS = '\n[number_words.ht]\ntwa = 3\nsenk = 5\n"ven senk" = 25\n'


def test_a_pack_gives_the_number_words_of_a_language_the_kit_does_not_read_numbers_in(tmp_path):
    assert "Gen twa bwat" in MANGOES and 'answer = "15"' in MANGOES
    pack = pack_file.load(write(tmp_path, MANGOES + NUMBER_WORDS))
    assert pack["number_words"] == {"ht": {"twa": 3, "senk": 5, "ven senk": 25}}
    assert "number_words" in pack_file.PACK_FIELDS
    import shutil, subprocess
    if shutil.which("node"):
        script = Path(pack_file.__file__).with_name("check_answers.mjs")
        told = subprocess.run(["node", str(script), str(write(tmp_path, MANGOES + NUMBER_WORDS))], capture_output=True, text=True)
        assert told.returncode == 0 and "ok    p1" in told.stdout and "look" not in told.stdout, told.stdout
        # Without its words the pack's three and five are numbers the problem does not state.
        untold = subprocess.run(["node", str(script), str(write(tmp_path, MANGOES))], capture_output=True, text=True)
        assert untold.returncode == 1 and "look  p1" in untold.stdout and "check uses 3, 5, which the problem does not state" in untold.stdout, untold.stdout


@pytest.mark.parametrize("table, message", [
    ('\n[number_words.pt]\n"três" = 3\n', r"\[number_words.pt\] is for a language this pack is not in\. langs is ht\."),
    ('\n[number_words]\n', r'number_words is a table per language of the words for numbers: \[number_words.pt\] with "três" = 3\.'),
    ('\n[number_words]\nht = 3\n', r'\[number_words.ht\] lists a word in quotes and its number on each line, such as "três" = 3\.'),
    ('\n[number_words.ht]\n', r"\[number_words.ht\] lists a word in quotes and its number on each line"),
    ('\n[number_words.ht]\ntwa = "3"\n', r'\[number_words.ht\] twa needs a whole number, such as "três" = 3\.'),
    ('\n[number_words.ht]\ntwa = 3.5\n', r"\[number_words.ht\] twa needs a whole number"),
    ('\n[number_words.ht]\ntwa = -3\n', r"\[number_words.ht\] twa needs a whole number"),
    ('\n[number_words.ht]\ntwa = true\n', r"\[number_words.ht\] twa needs a whole number"),
    ('\n[number_words.ht]\n"3x" = 3\n', r"\[number_words.ht\] has '3x', which is not a word\."),
    ('\n[number_words.ht]\n"twa!" = 3\n', r"\[number_words.ht\] has 'twa!', which is not a word\."),
])
def test_number_words_that_are_not_words_and_numbers_are_refused_with_a_reason(tmp_path, table, message):
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, MANGOES + table))


def test_number_words_are_for_a_language_the_kit_does_not_read_itself(tmp_path):
    with pytest.raises(pack_file.PackError, match="number_words is a table per language of the words for numbers"):
        pack_file.load(write(tmp_path, 'number_words = "twa"\n' + MANGOES))
    with pytest.raises(pack_file.PackError, match=r"The kit reads number words in es itself\. \[number_words\] is for another language\."):
        pack_file.load(write(tmp_path, GOOD + "\n[number_words.es]\ntres = 3\n"))


STATED = Path(__file__).resolve().parent / "fixtures" / "stated_pack.toml"


def test_the_answer_checker_confirms_checks_written_the_plain_way_with_nothing_to_look_at_again(tmp_path):
    # A percent used as its decimal, the number in a shape's name, a number said in words or set in type, work in a
    # template, text with other spacing, the problem's own number in another form, an order, facts the kit looks
    # up, significant figures, a polynomial at an expression and the end of a range: none refused, none doubted.
    done = checked(STATED)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "21 of 21 answers confirmed." in done.stdout and "look" not in done.stdout and "FAIL" not in done.stdout, done.stdout
    for line in ("  ok    sale   (the gap gives $55.00)", "  ok    pentagon\n        takes as known: 180", "  ok    order   (the gap gives 1/2, 9/20, 81/200)",
                 "  ok    shifted   (the gap gives a^2 + 3a + 1)", "  ok    coins", "  ok    ticket", "  ok    area", "  ok    stadium", "  ok    flour"):
        assert line in done.stdout, (line, done.stdout)
    # The only fact marked known in the whole pack is the 180 of an angle sum: the rest is stated or looked up.
    assert done.stdout.count("takes as known") == 1, done.stdout
