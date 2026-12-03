"""Before a page is built, the pack file itself is checked: everything a page needs is there and well formed."""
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


def test_python_and_the_page_agree_on_the_words_a_sheet_prints():
    import json
    import subprocess
    from pathlib import Path
    root = Path(pack_file.__file__).resolve().parent.parent
    script = ("require('./web/core.js'); require('./web/themes.js'); const P = require('./web/pages.js');"
              "console.log(JSON.stringify(Object.keys(P.WORDS.en).sort()))")
    done = subprocess.run(["node", "-e", script], cwd=root, capture_output=True, text=True, check=True)
    assert json.loads(done.stdout) == sorted(pack_file.WORDS)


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
                 '[problem.hints]\nen = ["A.", "B.", "C."]\n[problem.work]\nen = "Draw both on one bar of fifths."\n')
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
    ('{ fill = "full" }', "three"),
    ('{ box = [4, 3, 2], fill = "water" }', "empty, layer or full"),
    ('{ box = [4, 3, "?"], fill = "full" }', "show the answer"),
    ('{ box = [4, 3, 2], colour = "red" }', "box and fill"),
    ('"a box"', "box and fill"),
])
def test_a_broken_box_picture_is_refused_with_a_reason(tmp_path, figure, message):
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, with_box(figure)))


def test_the_worked_examples_box_picture_is_checked_too(tmp_path):
    body = GOOD.replace('answer = "1"\n', 'answer = "1"\nfigure = { box = [4, 3] }\n')
    with pytest.raises(pack_file.PackError, match="The worked example.*three"):
        pack_file.load(write(tmp_path, body))
