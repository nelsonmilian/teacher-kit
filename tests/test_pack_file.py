"""Before a page is built, the pack file itself is checked: everything a page needs is there and well formed."""
import json
import re
import tomllib
from pathlib import Path

import pytest

import pack_file

GOOD = '''
format_version = 2
langs = ["en", "es"]

[[standard]]
code = "4.NF.B.3.a"
from = "Synthetic Fractions Fixture"
text = "Add fractions with like denominators."

[example]
answer = "1"
check = "F(2, 5) + F(3, 5)"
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
check = "F(3, 5) + F(4, 5)"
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


def write(tmp_path, body, versioned=True):
    """The pack in a file. A pack must say which version of the format it is in, and one that does not is given
    format_version = 2 here, the version the kit reads, unless versioned is False."""
    path = tmp_path / "pack.toml"
    named = re.search(r"^format_version\s*=", body, re.M)
    path.write_text(body if named or not versioned else "format_version = 2\n" + body, encoding="utf-8")
    return path


CITE = '[[standard]]\ncode = "4.NF.B.3.a"\nfrom = "Synthetic Fractions Fixture"\ntext = "Add fractions with like denominators."'
FL_CITE = 'cite = { "us-fl.best-math-2025" = ["MA.4.FR.2.2"] }'
GOOD_FL = GOOD.replace(CITE, FL_CITE)


def cites(*codes, practices=()):
    """A pack's citations of Florida's codes, written on one line as format version 2 reads them: practices are cited
    beside its standards."""
    return 'cite = { "us-fl.best-math-2025" = [' + ", ".join(f'"{code}"' for code in codes + tuple(practices)) + "] }"


def cited(path):
    """The codes a pack cites, each framework's in turn, as pack_file.py resolves them."""
    _, citations = pack_file.load_cited(path)
    return [code["code"] for group in citations["groups"] for part in ("standards", "practices") for code in group.get(part, {}).get("codes", [])]


def test_a_good_pack_loads(tmp_path):
    assert pack_file.load(write(tmp_path, GOOD))["problem"][0]["id"] == "p1"


@pytest.mark.data("standards:us-fl.best-math-2025")
@pytest.mark.parametrize("change, message", [
    (lambda s: s.replace('check = "F(3, 5) + F(4, 5)"\n', ""), "check"),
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
        pack_file.load(write(tmp_path, change(GOOD_FL)))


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
format_version = 2
standard = [{ code = "4.NF.B.3.a", from = "Synthetic Fractions Fixture", text = "Add fractions with like denominators." }]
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
check = "F(2, 5) + F(3, 5)"
[example.text]
ht = "Ana mache 2/5 mil, apre sa 3/5 mil. Konbyen li mache antou?"
[example.steps]
ht = ["Konte senkyèm yo: 2 + 3 = 5 senkyèm.", "5 senkyèm fè yon antye."]

[[problem]]
id = "p1"
level = "practice"
form = "direct"
answer = "1 2/5"
check = "F(3, 5) + F(4, 5)"
[problem.text]
ht = "Maya kouri 3/5 mil, apre sa 4/5 mil."
[problem.hints]
ht = ["A.", "B.", "C."]
[problem.solution]
ht = ["3 senkyèm ak 4 senkyèm fè 7 senkyèm.", "7 senkyèm se {} mil."]
[problem.work]
ht = "Desine de distans yo sou yon sèl ba senkyèm."
"""

HAITIAN_FL = HAITIAN.replace(
    'standard = [{ code = "4.NF.B.3.a", from = "Synthetic Fractions Fixture", text = "Add fractions with like denominators." }]',
    FL_CITE,
)



def test_a_pack_in_english_alone_loads_and_says_so():
    import tempfile
    with tempfile.TemporaryDirectory() as folder:
        pack = pack_file.load(write(__import__("pathlib").Path(folder), only_english(GOOD)))
    assert pack["langs"] == ["en"]


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_pack_in_a_language_the_kit_does_not_ship_loads_with_its_words(tmp_path):
    assert pack_file.load(write(tmp_path, HAITIAN_FL))["langs"] == ["ht"]


def test_a_pack_in_another_language_must_give_every_word_the_sheet_prints(tmp_path):
    with pytest.raises(pack_file.PackError, match=r"words\.ht.*showWork"):
        pack_file.load(write(tmp_path, HAITIAN.replace('showWork = "Montre travay ou:"\n', "")))
    with pytest.raises(pack_file.PackError, match=r"\[words\.ht\]"):
        pack_file.load(write(tmp_path, HAITIAN[:HAITIAN.index("[words.ht]")] + HAITIAN[HAITIAN.index("[example]"):]))


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_grade_words_keep_a_place_for_the_number(tmp_path):
    with pytest.raises(pack_file.PackError, match=r"grade.*\{\}"):
        pack_file.load(write(tmp_path, HAITIAN_FL.replace('"Kontni klas {}"', '"Kontni klas"')))


def test_two_languages_side_by_side_need_both_everywhere(tmp_path):
    body = GOOD.replace('es = "Maya corrió 3/5 de milla y luego 4/5."\n', "")
    with pytest.raises(pack_file.PackError, match=r"\bes\b"):
        pack_file.load(write(tmp_path, body))


@pytest.mark.parametrize("langs, message", [
    ('["en", "es", "ht", "fr", "pt"]', "one to 4"),
    ('["english"]', "language code"),
    ('[]', "one to 4"),
    ('["en", "en"]', "twice"),
])
def test_langs_is_one_to_four_language_codes(tmp_path, langs, message):
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, GOOD.replace('langs = ["en", "es"]', f"langs = {langs}")))


def test_a_teachers_theme_needs_a_name_only_in_the_packs_own_languages(tmp_path):
    body = only_english(GOOD) + CUSTOM.replace('es = "Repostería"\n', "")
    assert pack_file.load(write(tmp_path, body))["theme"]["name"] == {"en": "Baking"}


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_pack_may_name_a_benchmark_from_kindergarten_to_grade_2(tmp_path):
    for code in ("MA.K.NSO.1.1", "MA.1.FR.1.1", "MA.2.GR.2.2"):
        assert cited(write(tmp_path, GOOD_FL.replace('"MA.4.FR.2.2"', f'"{code}"'))) == [code]
    with pytest.raises(pack_file.PackError, match="MA.K.NSO.9.9 is not a code of us-fl.best-math-2025"):
        pack_file.load(write(tmp_path, GOOD_FL.replace('"MA.4.FR.2.2"', '"MA.K.NSO.9.9"')))


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_grade_a_pack_states_is_the_grade_of_a_benchmark_it_cites(tmp_path):
    # A grade 3 sheet that cites only a high school benchmark has one of the two wrong.
    with pytest.raises(pack_file.PackError, match=r"grade = 3 is the grade of the content, and none of the pack's standards is a grade 3 standard: "
                                                  r"MA\.4\.FR\.2\.2 is grade 4\. Cite the standards the content meets, or state the grade they are from\."):
        pack_file.load(write(tmp_path, "grade = 3\n" + GOOD_FL))
    with pytest.raises(pack_file.PackError, match=r"none of the pack's standards is a kindergarten standard: MA\.912\.AR\.1\.2 is high school"):
        pack_file.load(write(tmp_path, 'grade = "K"\n' + GOOD_FL.replace('"MA.4.FR.2.2"', '"MA.912.AR.1.2"')))
    # The grade of the benchmark, a skill cited beside the one it builds on, and a pack that states no grade.
    assert pack_file.load(write(tmp_path, "grade = 4\n" + GOOD_FL))["grade"] == 4
    assert pack_file.load(write(tmp_path, "grade = 5\n" + GOOD_FL.replace('["MA.4.FR.2.2"]', '["MA.4.FR.2.2", "MA.5.FR.2.1"]')))["grade"] == 5
    assert "grade" not in pack_file.load(write(tmp_path, GOOD_FL))
    assert pack_file.load(write(tmp_path, "grade = 912\n" + GOOD_FL.replace('"MA.4.FR.2.2"', '"MA.912.AR.1.2"')))["grade"] == 912
    assert pack_file.load(write(tmp_path, 'grade = "K"\n' + GOOD_FL.replace('"MA.4.FR.2.2"', '"MA.K.NSO.1.1"')))["grade"] == "K"


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_command_line_prints_each_benchmark_in_short_to_be_read_against_the_problems(tmp_path, capsys):
    # Whether a problem is the work its benchmark asks for is not something a program can say: the reader is shown both.
    assert pack_file.main([str(write(tmp_path, "grade = 5\n" + GOOD_FL.replace('["MA.4.FR.2.2"]', '["MA.4.FR.2.2", "MA.5.FR.2.1"]')))]) == 0
    said = capsys.readouterr().out
    assert "Its standards, in short. Read each against the problems: no program can say whether they are the work it asks for." in said
    assert re.search(r"^  MA\.4\.FR\.2\.2 \(grade 4\): \S.{20,}$", said, re.M) and re.search(r"^  MA\.5\.FR\.2\.1 \(grade 5\): \S.{20,}$", said, re.M), said
    assert pack_file.main([str(write(tmp_path, GOOD_FL.replace(FL_CITE + "\n", "")))]) == 0
    assert "Its standards" not in capsys.readouterr().out


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_kindergarten_pack_in_another_language_gives_the_word_for_kindergarten(tmp_path):
    kinder = 'grade = "K"\n' + HAITIAN_FL.replace('"MA.4.FR.2.2"', '"MA.K.NSO.1.1"')
    with pytest.raises(pack_file.PackError, match=r"words\.ht.*missing: kindergarten"):
        pack_file.load(write(tmp_path, kinder))
    body = kinder.replace('trap = "Ak erè a"\n', 'trap = "Ak erè a"\nkindergarten = "Kontni jadendanfan"\n')
    assert pack_file.load(write(tmp_path, body))["grade"] == "K"
    assert pack_file.load(write(tmp_path, "grade = 4\n" + HAITIAN_FL))      # and no other grade needs it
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
    features = pack_file.WORDS_BY_FEATURE
    # lookFor is printed under an open problem and under a checked one that says what to look for: one word for both.
    words = [word for feature, group in features.items() for word in group
             if not (feature == "look_for_on_a_checked_problem" and word in features["open"])]
    assert json.loads(done.stdout) == sorted(words)


def test_a_teachers_theme_named_in_one_language_is_refused_for_a_two_language_pack(tmp_path):
    with pytest.raises(pack_file.PackError, match=r"name.*\bes\b"):
        pack_file.load(write(tmp_path, GOOD + CUSTOM.replace('es = "Repostería"\n', "")))
    with pytest.raises(pack_file.PackError, match=r"practice.*\bes\b"):
        pack_file.load(write(tmp_path, GOOD + CUSTOM + '[theme.levels.practice]\nen = "Mix"\n'))


# ---------- how many problems, of what forms, and whether they catch the gap ----------

TRAP = "F(3 + 4, 5 + 5)"   # adds the denominators too: 3/5 + 4/5 = 7/10


def pack_of(*problems, focus=True):
    """An English pack with one problem per (level, form, trap) given, aimed at a gap when focus is True."""
    body = "format_version = 2\n" + CITE + "\n"
    if focus:
        body += '[focus]\nen = "Adds the denominators as well as the numerators."\n'
    body += GOOD[GOOD.index("[example]"):GOOD.index("[[problem]]")]
    for number, (level, form, trap) in enumerate(problems, 1):
        body += (f'[[problem]]\nid = "p{number}"\nlevel = "{level}"\nform = "{form}"\nanswer = "1 2/5"\n'
                 'check = "F(3, 5) + F(4, 5)"\n' + (f'trap = "{trap}"\n' if trap else "") +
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
    ('{ box = [4, 3, 0] }', "an edge of the box is a number above 0"),
    ('{ box = [4, 3.5, 2] }', "write an edge of the box 3.5 in quotes"),
    ('{ box = ["?", "?", 2] }', 'only one edge can be "\\?"'),
    ('{ box = [4, 3, 2], fill = "water" }', "empty, layer or full"),
    ('{ box = [4, 3, "?"], fill = "full" }', "show the answer"),
    ('{ box = [4, 3, 2], colour = "red" }', "box, fill, unit, cube, diagonal, floor_diagonal, water, join and alt"),
    # A box of unit cubes is whole edges from 1 to 20: fill goes with that one, and with nothing added to it.
    ('{ box = [4, 3, 21], fill = "full" }', "fill shows the unit cubes of a box whose edges are whole numbers from 1 to 20"),
    ('{ box = ["2 1/2", 3, 2], fill = "layer" }', "fill shows the unit cubes"),
    ('{ box = [4, 3, 2], fill = "layer", unit = "cm" }', "takes no other setting beside it"),
    ('{ box = [4, 3, 2], join = "side" }', "join says how two or three boxes are joined"),
    ('{ box = [[4, 3, 2]] }', "Two or three boxes joined are a list of them"),
    ('{ box = [[4, 3, 2], [2, 3, 2]], water = 1 }', "boxes that are joined take unit and join only"),
    ('{ box = [4, 3, 2], cube = "3/4" }', "Each edge of the box is a whole number of them"),
    ('{ box = [4, 3, 12], diagonal = "14" }', "With these edges it is 13, not 14"),
    ('{ box = [4, 3, 12], floor_diagonal = "6" }', "With these edges it is 5, not 6"),
    ('{ box = [4, 3, 2], water = 5 }', "no deeper than the box is high"),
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
    ('{ shape = [[0, 0], [6, 0], [0, 5]], colour = "red" }', "shape, grid, sides, dashed, open, curved, symmetry and alt"),
    ('{ line = [2, 0] }', "the smaller number first"),
    ('{ line = [0, 1], step = "1/3", labels = ["1/2"] }', "is not on a tick"),
    ('{ line = [0, 100] }', "at most 40"),
    ('{ line = [0, 2], step = 0.25 }', "in quotes"),
    ('{ line = [0, 2], points = [3] }', "between 0 and 2"),
    ('{ line = [0, 2], hops = [[0, 0]] }', "hop"),
    ('{ strip = [] }', "one to six rows"),
    ('{ strip = [{ parts = [] }] }', "1 to 12 parts"),
    ('{ strip = [{ parts = [[0, "x"]] }] }', "more than 0"),
    ('{ strip = [{ parts = [[2, "2"]], colour = "red" }] }', "parts, name and total"),
    ('{ shaded = "3/0" }', "such as"),
    ('{ shaded = "30/5" }', "at most 4 wholes"),
    ('{ shaded = "3/5", as = "star" }', "bar, strips, circle, grid, triangle, square, pentagon, hexagon or octagon"),
    ('{ table = [["x", 1]] }', "2 to 13 rows of 2 to 13 cells"),
    ('{ table = [["x", 1], ["y", 2, 3]] }', "the same number of cells"),
    ('{ table = [["x", 1], ["y", 2]], headers = "bottom" }', "left, top or both"),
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
    ('{ objects = -1 }', "objects is a whole number from 0 to 20"),
    ('{ objects = 25 }', "objects is a whole number from 0 to 20"),
    ('{ objects = "7" }', "objects is a whole number from 0 to 20"),
    ('{ objects = [3, 0], scatter = true }', "an empty group is an empty plate"),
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
    ('{ objects = 7, colour = "red" }', "objects, as, row, scatter, crossed, mark, any and alt"),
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
    ('{ tally = 0 }', "from 1 to 60"),
    ('{ tally = [["dogs", 7]] }', "2 to 6 rows"),
    ('{ tally = [["dogs", 70], ["cats", 2]] }', "from 0 to 60"),
    ('{ tally = [["dogs"], ["cats", 2]] }', "2 to 6 rows"),
    ('{ tally = 7, title = "Pets" }', "title is for a chart"),
    ('{ pictograph = [["dogs", 4]] }', "2 to 6 rows"),
    ('{ pictograph = [["dogs", 5], ["cats", 4]], each = 3 }', "5 is not a number of pictures at 3 each that the page can draw"),
    ('{ pictograph = [["dogs", 25], ["cats", 4]], each = 2 }', "at most 12 pictures in a row. 25 at 2 each is 12.5"),
    ('{ pictograph = [["dogs", 30], ["cats", 4]] }', "at most 12 pictures"),
    ('{ pictograph = [["dogs", 4], ["cats", 4]], each = 0 }', "each is how many"),
    ('{ pictograph = [["dogs", 4], ["cats", 4]], as = ["star", "heart"] }', "as is what to draw"),
    ('{ pictograph = [["dogs", 4], ["cats", 4]], as = "big star" }', "every picture in a chart is one size"),
    ('{ clock = "25:00" }', "clock is a time, in quotes"),
    ('{ clock = "3:60" }', "clock is a time, in quotes"),
    ('{ clock = "13:05 p.m." }', "clock is a time, in quotes"),
    ('{ clock = 3 }', "clock is a time, in quotes"),
    ('{ clock = "3:30", as = "lcd" }', 'as = "digital" shows the time on a display'),
    ('{ money = [] }', "1 to 12"),
    ('{ money = ["peso"] }', "penny, nickel, dime, quarter, half dollar or dollar coin"),
    ('{ money = ["£1", 1], currency = "pound" }', "a note is 5, 10, 20 or 50, a number of pounds"),
    ('{ money = ["quarter"], currency = "yen" }', "dollar, euro or pound"),
    ('{ money = ["quarter"], values = "no" }', "values is true or false"),
    ('{ money = [2] }', "1, 5, 10, 20, 50 or 100"),
    ('{ money = ["dime", true] }', "penny, nickel, dime, quarter, half dollar or dollar coin"),
    ('{ ruler = 0 }', "from 1 to 30"),
    ('{ ruler = 35 }', "from 1 to 30"),
    ('{ ruler = 8, life_size = "in" }', "at most 6 in long"),
    ('{ ruler = 6, life_size = "feet" }', "life_size prints the ruler at its true size"),
    ('{ ruler = 6, as = "crayon" }', "it goes with measure"),
    ('{ ruler = 6, measure = [0, 4], as = "unicorn" }', "'unicorn' is not a thing the kit draws"),
    ('{ ruler = 6, marks = "1/3" }', "1/2"),
    ('{ ruler = 30, marks = "1/16" }', "at most 320"),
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
    # A graph, a chart or a diagram among the things to pick from or to match.
    ('{ pick = [{ plane = [[-4, 4], [-4, 4]], curves = [{ fn = "x^2 - 2" }] }, { plane = [[-4, 4], [-4, 4]], curves = [{ fn = "2 - x^2" }] }] }', "1"),
    ('{ pick = [{ box_plot = [2, 5, 7, 9, 12], scale = [0, 14], step = 2 }, { bar_graph = [["a", 3], ["b", 5]] }, { normal_curve = [0, 1] }, { table = [["x", 1], ["y", 2]] }] }', "2"),
    ('{ match = [[{ plane = [[-3, 3], [-3, 3]], curves = [{ fn = "x" }] }, { sign_chart = "x", at = [0] }], [{ card = 1 }, { card = 2 }]] }', "2, 1"),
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
    ('{ pick = ["apple", { pattern = ["heart", "star", "?"] }] }', "1", "a small picture of its own, one of: objects, ten_frame"),
    ('{ pick = ["apple", { pick = ["dog", "cat"] }] }', "1", "a small picture of its own, one of: objects, ten_frame"),
    ('{ pick = ["apple", { pick = ["fish", "cat"] }] }', "1", "a small picture of its own"),
    ('{ pick = ["apple", { objects = 30 }] }', "1", "objects is a whole number from 0 to 20"),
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
    ('{ pattern = ["red circle", "blue square", "?", 3] }', "red circle", "a pattern is things or it is numbers"),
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


def test_every_picture_a_pack_can_ask_for_is_checked():
    import pack_figures
    # By the function named for it, as a tool that is read, or as a whole number from so many to so many.
    unchecked = [kind for kind in pack_figures.PICTURES if not pack_figures.PICTURE_CHECKS[kind] and kind not in pack_figures.WHOLE]
    assert not unchecked, unchecked
    assert set(pack_figures.WHOLE) <= set(pack_figures.PICTURES)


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
    (("open = true\n", 'open = true\ncheck = "1 + 1"\n'), "the check of an open problem is code that works out the numbers its key shows and keeps each"),
    (("open = true\n", "open = true\ntrap = '1 + 1'\n"), "open.*no answer for a program to work out"),
    (("open = true\n", 'open = "yes"\n'), "open is true or false"),
    (("[problem.look_for]\n", "[problem.other]\n"), "look_for"),
    (('es = ["Prueba más de un par de fracciones.", "Dice que sumar una cantidad mayor que cero siempre da más."]\n', ""), r"look_for.*\bes\b"),
    (('en = ["Tries more than one pair of fractions.", "Says that adding an amount more than zero always makes more."]', "en = []"), "one to four"),
])
def test_a_broken_open_problem_is_refused_with_a_reason(tmp_path, change, message):
    assert OPEN.count(change[0]) == 1
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, GOOD + OPEN.replace(*change)))


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_pack_in_another_language_needs_the_words_for_an_open_problem_only_when_it_has_one(tmp_path):
    ht = "\n".join(re.sub(r"^en = ", "ht = ", line) for line in OPEN.splitlines() if not line.startswith("es = ")) + "\n"
    with pytest.raises(pack_file.PackError, match=r"missing: lookFor, notChecked"):
        pack_file.load(write(tmp_path, HAITIAN_FL + ht))
    words = 'lookFor = "Sa pou w chèche"\nnotChecked = "Pa gen pwogram ki verifye repons sa a."\n'
    body = HAITIAN_FL.replace('trap = "Ak erè a"\n', 'trap = "Ak erè a"\n' + words) + ht
    assert pack_file.load(write(tmp_path, body))["problem"][1]["open"] is True
    assert pack_file.load(write(tmp_path, HAITIAN_FL))                   # and none is needed without one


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
    counted = GOOD.replace('answer = "1 2/5"\ncheck = "F(3, 5) + F(4, 5)"',
                           'answer = "7"\ncheck = "F(figure.objects)"\nfigure = { objects = 7 }')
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
    (None, '{ shaded = "9/2", colour = "red" }', "key_figure.*shaded, as, across, unequal and alt"),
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
DRAWN_FROM = {"ten_frame": "7", "clock": "3:30", "protractor": "65", "bar_graph": "40", "histogram": "12",
              # An expression of the key's picture is the answer itself.
              "fn": "y = 2x - 3", "relation": "x^2 + y^2 = 25", "where": "x >= 2", "sign_chart": "-1, 3"}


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
check = "figure.objects"
figure = { objects = 4, as = "frog" }
choices = [3, 4, 5]
[problem.text]
en = "Count the frogs. Circle the number."
[problem.hints]
en = ["Touch each frog as you count."]

[[problem]]
id = "blue"
answer = "1, 3"
check = 'map(filter(range(len(figure.pick)), "i", contains(figure.pick[i], "blue")), "i", i + 1)'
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
    ('sheet = "young"', 'sheet = "young"\nin_colour = "yes"', "in_colour is true or false"),
    ('figure = { objects = 4, as = "frog" }\n', '', "frogs needs a picture: a young sheet shows what it asks about"),
    ('en = "Count the frogs. Circle the number."', 'en = "' + "Count the frogs and then count them again. " * 3 + '"', "at most 80 characters"),
    ('en = ["Touch each frog as you count."]', 'en = ["a", "b", "c", "d"]', "at most three hints"),
    ('answer = "4"\n', '', "Problem 1 has no answer"),
    ('check = "figure.objects"\n', '', "Problem 1 has no check"),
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


def test_a_sheet_copied_in_colour_says_so_and_its_pictures_drop_their_textures(tmp_path):
    assert pack_file.load(write(tmp_path, YOUNG.replace('sheet = "young"', 'sheet = "young"\nin_colour = true')))["in_colour"] is True


def test_a_young_sheet_may_still_name_levels_forms_and_a_solution(tmp_path):
    body = YOUNG.replace('id = "frogs"', 'id = "frogs"\nlevel = "practice"\nform = "direct"').replace(
        '[problem.hints]\nen = ["Touch each frog as you count."]', '[problem.solution]\nen = ["Count: 1, 2, 3, {}."]')
    assert pack_file.load(write(tmp_path, body))["problem"][0]["solution"]["en"] == ["Count: 1, 2, 3, {}."]


def test_the_things_of_a_young_sheet_are_refused_on_the_sheet_for_older_children(tmp_path):
    # Choices are for both sheets: things to circle on a young one, and lettered answers on one with a grid.
    with pytest.raises(pack_file.PackError, match='for_adult is the line at the foot of a young sheet'):
        pack_file.load(write(tmp_path, 'for_adult = { en = "x", es = "x" }\n' + GOOD))


def test_a_pre_k_pack_in_another_language_gives_the_word_for_pre_k_and_for_the_adult(tmp_path):
    words = "\n".join(f'{key} = "x {{}}"' if key == "grade" else f'{key} = "x"' for key in pack_file.WORDS + pack_file.WORDS_BY_FEATURE["open"])
    body = YOUNG.replace('grade = "K"', 'grade = "PK"').replace('langs = ["en"]', 'langs = ["ht"]').replace("\nen = ", "\nht = ")
    with pytest.raises(pack_file.PackError, match=r"\[words.ht\] is missing: preK, forAdult"):
        pack_file.load(write(tmp_path, body + "\n[words.ht]\n" + words))
    assert pack_file.load(write(tmp_path, body + "\n[words.ht]\n" + words + '\npreK = "Kontni preskolè"\nforAdult = "Pou granmoun nan"'))


def young_pack_in_the_guide():
    guide = (Path(pack_file.__file__).resolve().parent.parent / "reference" / "pack-format.md").read_text(encoding="utf-8")
    section = guide.split("\n## A sheet for young children\n", 1)[1].split("\n## ", 1)[0]
    return section, section.split("```toml\n", 1)[1].split("```", 1)[0]


@pytest.mark.data("standards:us-fl.best-math-2025")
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


# ---------- a book for young children: a cover, chapters, a line of the story on each page ----------

BOOK = '''
grade = "K"
sheet = "book"
langs = ["en"]
format_version = 2
cite = { "us-fl.best-math-2025" = ["MA.K.NSO.1.1", "MA.K.GR.1.1"] }

[title]
en = "Lila counts"

[cover]
figure = { scene = [{ thing = "house", at = [3, 2], size = 3 }], room = [6, 4] }
subtitle = { en = "Count and draw" }

[[chapter]]
id = "count"
title = { en = "Counting" }
cite = { "us-fl.best-math-2025" = ["MA.K.NSO.1.1"] }

[[chapter]]
id = "shapes"
title = { en = "Shapes" }
cite = { "us-fl.best-math-2025" = ["MA.K.GR.1.1"] }

[[problem]]
id = "frogs"
chapter = "count"
answer = "4"
check = "figure.objects"
figure = { objects = 4, as = "frog" }
choices = [3, 4, 5]
story = { en = "Lila meets frogs by the pond." }
text = { en = "Count the frogs. Circle the number." }
for_adult = { en = "Counting to 4." }

[[problem]]
id = "circles"
chapter = "shapes"
answer = "1, 3"
check = 'map(filter(range(len(figure.pick)), "i", contains(figure.pick[i], "circle")), "i", i + 1)'
figure = { pick = ["circle", "square", "circle"] }
text = { en = "Circle the circles." }
'''


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_book_keeps_the_rules_of_a_young_sheet_and_adds_a_cover_and_chapters(tmp_path):
    pack = pack_file.load(write(tmp_path, BOOK))
    assert pack_file.is_book(pack) and pack_file.is_young(pack)
    assert [chapter["id"] for chapter in pack["chapter"]] == ["count", "shapes"]
    assert pack["problem"][0]["story"]["en"] == "Lila meets frogs by the pond."


@pytest.mark.data("standards:us-fl.best-math-2025")
@pytest.mark.parametrize("old, new, message", [
    ('subtitle = { en = "Count and draw" }', 'subtitle = { en = "Count and draw" }\ncolour = "red"', r"\[cover\]"),
    ('figure = { scene = [{ thing = "house", at = [3, 2], size = 3 }], room = [6, 4] }', 'figure = { pie = 3 }', "The cover"),
    ('subtitle = { en = "Count and draw" }', 'subtitle = { en = "' + "Count and draw. " * 16 + '" }', "at most 240 characters"),
    ('id = "shapes"', 'id = "count"', "Chapter 2 needs an id of its own"),
    ('title = { en = "Shapes" }', 'title = { en = "' + "Shapes and more shapes " * 3 + '" }', "at most 60 characters"),
    ('title = { en = "Shapes" }', '', "Chapter shapes needs title in en"),
    ('["MA.K.GR.1.1"] }\n\n[[problem]]', '["MA.K.GR.1.2"] }\n\n[[problem]]', "Chapter shapes works to MA.K.GR.1.2, which the pack does not cite"),
    ('cite = { "us-fl.best-math-2025" = ["MA.K.GR.1.1"] }\n\n[[problem]]', 'cite = {}\n\n[[problem]]', "MA.K.GR.1.1, and no chapter works to it"),
    ('chapter = "count"', 'chapter = "castle"', "Problem frogs needs chapter, the id of the chapter its page is in: count, shapes"),
    ('chapter = "count"', 'chapter = "shapes"', "Chapter count has no pages"),
    ('id = "circles"\nchapter = "shapes"', 'id = "circles"\nchapter = "count"', "Chapter shapes has no pages"),
    ('en = "Lila meets frogs by the pond."', 'en = "' + "Lila meets frogs by the pond. " * 7 + '"', "at most 200 characters"),
    ('for_adult = { en = "Counting to 4." }', 'for_adult = { en = "' + "Counting to four. " * 14 + '" }', "at most 240 characters"),
    ('sheet = "book"', 'sheet = "young"', r'\[cover\] belongs to a book'),
])
def test_a_broken_book_is_refused_with_a_reason(tmp_path, old, new, message):
    assert old in BOOK
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, BOOK.replace(old, new)))


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_books_chapters_come_in_order_and_its_page_lines_belong_to_a_book(tmp_path):
    swapped = BOOK.replace('id = "count"', 'id = "first"').replace('id = "shapes"', 'id = "count"').replace('id = "first"', 'id = "shapes"')
    with pytest.raises(pack_file.PackError, match="out of turn"):
        pack_file.load(write(tmp_path, swapped))
    with pytest.raises(pack_file.PackError, match="no \\[\\[chapter\\]\\] tables to name"):
        pack_file.load(write(tmp_path, BOOK.split("[[chapter]]", 1)[0] + "[[problem]]" + BOOK.split("[[problem]]", 1)[1]))
    young = YOUNG.replace('id = "frogs"', 'id = "frogs"\nstory = { en = "Once." }')
    with pytest.raises(pack_file.PackError, match='story belongs to a page of a book'):
        pack_file.load(write(tmp_path, young))


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_guides_book_loads_and_every_answer_in_it_is_confirmed(tmp_path):
    import shutil
    import subprocess
    guide = (Path(pack_file.__file__).resolve().parent.parent / "reference" / "pack-format.md").read_text(encoding="utf-8")
    section = guide.split("\n## A book for young children\n", 1)[1].split("\n## ", 1)[0]
    path = write(tmp_path, section.split("```toml\n", 1)[1].split("```", 1)[0])
    pack = pack_file.load(path)
    assert pack_file.is_book(pack) and pack.get("cover") and len(pack["chapter"]) >= 2
    for word in ("`[cover]`", "`subtitle`", "`[[chapter]]`", "`story`", "`for_adult`", "`--lang", "`in_colour = true`", "`belongsTo`"):
        assert word.strip("`") in section, word
    if shutil.which("node"):
        root = Path(pack_file.__file__).resolve().parent.parent
        done = subprocess.run(["node", str(root / "src" / "check_answers.mjs"), str(path)], capture_output=True, text=True)
        assert done.returncode == 0, done.stdout


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_book_cover_inlines_local_image_and_outline_and_refuses_bad_covers(tmp_path):
    assets = tmp_path / "assets"
    assets.mkdir()
    (assets / "cover.png").write_bytes(TINY_PNG)
    (assets / "cover-outline.png").write_bytes(TINY_PNG)
    (assets / "huge.png").write_bytes(TINY_PNG + b"\x00" * (pack_file.IMAGE_BANNER_MAX_BYTES + 1))
    cover_fig = 'figure = { scene = [{ thing = "house", at = [3, 2], size = 3 }], room = [6, 4] }'
    with_img = BOOK.replace(cover_fig, 'image = "assets/cover.png"\noutline = "assets/cover-outline.png"\nalt = "Lila and Pip"')
    pack = pack_file.load(write(tmp_path, with_img))
    assert pack["cover"]["image"].startswith("data:image/png;base64,")
    assert pack["cover"]["outline"].startswith("data:image/png;base64,")
    assert pack["cover"]["alt"] == "Lila and Pip"
    for snippet, message in (
        (cover_fig + '\nimage = "assets/cover.png"', "figure or image.*not both"),
        (cover_fig + '\noutline = "assets/cover-outline.png"', "goes with image"),
        (cover_fig + '\nalt = "A house"', "alt goes with image"),
        ('image = "assets/missing.png"', "not found"),
        ('image = "../outside.png"', "relative path inside the pack's folder"),
        ('image = "https://example.com/c.png"', "not a URL"),
        ('image = "assets/huge.png"', "over the 1.5 MB limit"),
    ):
        with pytest.raises(pack_file.PackError, match=message):
            pack_file.load(write(tmp_path, BOOK.replace(cover_fig, snippet)))
    # A book page may also carry an optional storybook illustration [problem.art], refused on non-book sheets.
    with_art = BOOK.replace('id = "frogs"', 'id = "frogs"\nart = { image = "assets/cover.png", outline = "assets/cover-outline.png", alt = "Frogs by the pond" }')
    pack_art = pack_file.load(write(tmp_path, with_art))
    assert pack_art["problem"][0]["art"]["image"].startswith("data:image/png;base64,")
    assert pack_art["problem"][0]["art"]["outline"].startswith("data:image/png;base64,")
    with pytest.raises(pack_file.PackError, match='art belongs to a page of a book'):
        pack_file.load(write(tmp_path, YOUNG.replace('id = "frogs"', 'id = "frogs"\nart = { image = "assets/cover.png" }')))
    with pytest.raises(pack_file.PackError, match="give image"):
        pack_file.load(write(tmp_path, BOOK.replace('id = "frogs"', 'id = "frogs"\nart = { outline = "assets/cover-outline.png" }')))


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
    ("".join(thing(name="thing" + "abcdefghijklmnopqrstuvwxy"[n]) for n in range(25)), "at most 24 things"),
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
    # Built-in illustrated objects (like duck) can be themed with an image stamp; geometric shapes cannot.
    duck_override = '\n[things.duck]\nimage = "assets/elf.png"\noutline = "assets/elf-outline.png"\n'
    pack_duck = pack_file.load(write(tmp_path, acted('{ objects = 3, as = "duck", mark = "color", any = 2 }', "2") + duck_override))
    assert pack_duck["things"]["duck"]["outline"].startswith("data:image/png;base64,")
    for shape in ("triangle", "cube", "circle"):
        with pytest.raises(pack_file.PackError, match="geometric shape the kit draws and cannot be replaced"):
            pack_file.load(write(tmp_path, GOOD + f'\n[things.{shape}]\nimage = "assets/elf.png"\n'))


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
    ('{ match = [["apple", "fish"], ["fish", "apple"]], mark = "color" }', "a match picture takes match, as and alt only"),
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


@pytest.mark.data("standards:us-fl.best-math-2025")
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
    ('{ scene = [{ label = "multiples of 4", at = [2, 1] }, { label = "(-√3/2, -1/2)", at = [4, 3] }] }', None),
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
    ('{ scene = [] }', None, "scene is 1 to 80 things"),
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
    ('{ scene = [{ label = "a label far too long to stand in it", at = [1, 1] }] }', None, "at most 24 characters"),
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
    ('{ scene = [' + HOUSE + '], mark = "circle", any = 1 }', "1", "takes scene, room, grid, mark and alt only"),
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


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_pack_can_cite_a_standard_from_anywhere_with_its_wording(tmp_path):
    pack = pack_file.load(write(tmp_path, GOOD_FL + STANDARD))
    assert pack["standard"][0]["code"] == "K.CC.B.4"
    alone = GOOD_FL.replace(FL_CITE + "\n", "") + STANDARD.replace('code = "K.CC.B.4"\n', "")
    assert pack_file.load(write(tmp_path, alone))["standard"][0]["from"].startswith("Common Core")


@pytest.mark.data("standards:us-fl.best-math-2025")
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
    body = standard + GOOD_FL if standard.startswith("standard =") else GOOD_FL + standard
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, body))


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_code_that_is_not_floridas_is_pointed_to_the_way_to_find_its_framework(tmp_path):
    with pytest.raises(pack_file.PackError, match=r"K\.CC\.B\.4 is not a code of us-fl\.best-math-2025.*--framework"):
        pack_file.load(write(tmp_path, GOOD.replace(CITE, cites("K.CC.B.4"))))


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_pack_in_another_language_that_cites_such_a_standard_gives_the_word_for_standards(tmp_path):
    words = "\n".join(f'{key} = "x {{}}"' if key == "grade" else f'{key} = "x"' for key in pack_file.WORDS)
    haitian = re.sub(r"(?m)^(\s*)es = ", r"\1ht = ", re.sub(r"(?m)^\s*en = .*\n", "", GOOD_FL)).replace('langs = ["en", "es"]', 'langs = ["ht"]')
    assert pack_file.load(write(tmp_path, haitian + "\n[words.ht]\n" + words))
    with pytest.raises(pack_file.PackError, match=r"\[words.ht\] is missing: standards"):
        pack_file.load(write(tmp_path, haitian + STANDARD + "\n[words.ht]\n" + words))
    assert pack_file.load(write(tmp_path, haitian + STANDARD + "\n[words.ht]\n" + words + '\nstandards = "Estanda yo"'))


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_guide_shows_how_to_cite_a_standard_from_anywhere(tmp_path):
    guide = (Path(pack_file.__file__).resolve().parent.parent / "reference" / "pack-format.md").read_text(encoding="utf-8")
    section = guide.split("\n## Standards\n", 1)[1].split("\n## ", 1)[0]
    blocks = re.findall(r"```toml\n(.*?)```", section, re.S)
    shown = next(block for block in blocks if "[[standard]]" in block)
    assert pack_file.load(write(tmp_path, GOOD + shown))["standard"][0]["from"]
    # The [cite] it shows is read as it is written: format version 2, with codes from two frameworks.
    cited = tomllib.loads(next(block for block in blocks if "[cite]" in block))
    assert cited["format_version"] == 2
    body = GOOD.replace(CITE + "\n", "")
    table = "\n[cite]\n" + "".join(f"{json.dumps(framework)} = {json.dumps(codes)}\n" for framework, codes in cited["cite"].items())
    _, citations = pack_file.load_cited(write(tmp_path, body + table))
    assert [group["framework"] for group in citations["groups"]] == list(cited["cite"])
    assert "--grade PK" in section and "never" in section, "it says where pre-K standards are, and not to write a code from memory"


# ---------- a spinner ----------

@pytest.mark.parametrize("figure", ['{ spinner = [1, 2] }', '{ spinner = ["red", "blue", "red", "green"] }',
                                    '{ spinner = ["apple", "blue fish", 3, "yellow", 5, 6, 7, 8] }'])
def test_a_spinner_is_accepted(tmp_path, figure):
    assert "spinner" in pack_file.load(write(tmp_path, with_box(figure)))["problem"][0]["figure"]


@pytest.mark.parametrize("figure, message", [
    ('{ spinner = [1] }', "spinner lists its 2 to 12 parts"),
    ('{ spinner = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13] }', "spinner lists its 2 to 12 parts"),
    ('{ spinner = [1, 2, 3], sizes = [2, 1] }', "sizes says how large each part of the spinner is"),
    ('{ spinner = [1, 2, 3], sizes = [2, 1, 0] }', "sizes says how large each part of the spinner is"),
    ('{ spinner = [1, 2, 3], sizes = [2, 1, "1"] }', "sizes says how large each part of the spinner is"),
    ('{ spinner = [1, 2], sizes = [99, 1] }', "less than a fortieth of it, too thin to see"),
    ('{ spinner = 4 }', "spinner lists its 2 to 12 parts"),
    ('{ spinner = [1, 2.5] }', "spinner lists its 2 to 12 parts"),
    ('{ spinner = [1, { card = 2 }] }', "spinner lists its 2 to 12 parts"),
    ('{ spinner = [1, "dragon"] }', "is not a thing the kit draws"),
    ('{ spinner = [1, 2], mark = "circle" }', "a spinner picture takes spinner, sizes and alt only"),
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
    (lambda s: s.replace("across = 4", "across = 4\nshape = \"round\""), "Material 1 takes pieces, across, copies, cut, title, note, match and fair only"),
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
    words = "\n".join(f'{key} = "x {{}}"' if key == "grade" else f'{key} = "x"' for key in pack_file.WORDS + sum((pack_file.WORDS_BY_FEATURE[feature] for feature in ("open", "kindergarten", "young_for_adult")), ()))
    with pytest.raises(pack_file.PackError, match=r"\[words.ht\] is missing: activity, goal, need, how, ask, watch, easier, harder, minutes, materials, cutOut"):
        pack_file.load(write(tmp_path, haitian + "\n[words.ht]\n" + words))
    more = "\n".join(f'{key} = "x"' for key in pack_file.WORDS_BY_FEATURE["activity"] + pack_file.WORDS_BY_FEATURE["material"])
    with pytest.raises(pack_file.PackError, match=r"\[words.ht\] minutes needs \{\} where the number goes"):
        pack_file.load(write(tmp_path, haitian + "\n[words.ht]\n" + words + "\n" + more))
    assert pack_file.load(write(tmp_path, haitian + "\n[words.ht]\n" + words + "\n" + more.replace('minutes = "x"', 'minutes = "x {}"')))


def test_the_answer_checker_says_a_pack_with_no_worksheet_has_no_answers_to_check(tmp_path):
    import subprocess
    script = Path(pack_file.__file__).with_name("check_answers.mjs")
    hands = YOUNG.split("[[problem]]", 1)[0] + ACTIVITY + CARDS
    done = subprocess.run(["node", str(script), str(write(tmp_path, hands))], capture_output=True, text=True)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "No answers to check: this pack has no worksheet. The math in its cards and pages to print was read." in done.stdout
    assert "0 of 0" not in done.stdout


def hands_on_pack_in_the_guide():
    guide = (Path(pack_file.__file__).resolve().parent.parent / "reference" / "pack-format.md").read_text(encoding="utf-8")
    section = guide.split("\n## Things to do and things to print\n", 1)[1].split("\n## ", 1)[0]
    return section, section.split("```toml\n", 1)[1].split("```", 1)[0]


@pytest.mark.data("standards:us-fl.best-math-2025", "standards:us-fl.early-learning-math-2017")
def test_the_guides_hands_on_pack_loads_and_the_guide_names_every_setting(tmp_path):
    section, body = hands_on_pack_in_the_guide()
    pack = pack_file.load(write(tmp_path, body))
    assert "problem" not in pack and pack["activity"] and len(pack["material"]) >= 2
    _, citations = pack_file.load_cited(write(tmp_path, body))
    [group] = citations["groups"]
    assert group["framework"] == "us-fl.early-learning-math-2017" and group["standards"]["codes"][0]["code"].startswith("V."), \
        "it cites a pre-K standard, from the catalog of Florida's standards for four-year-olds"
    for setting in pack_file.MATERIAL + pack_file.ACTIVITY:
        assert f"`{setting}`" in section, f"the guide does not explain {setting}"
    assert "No program checks" in section


def test_the_command_line_says_what_a_pack_holds(tmp_path, capsys):
    assert pack_file.main([str(write(tmp_path, GOOD))]) == 0
    assert "The pack is well formed: 1 problem. check_answers.mjs checks every answer, and build_page.py checks them again as it builds the page." in capsys.readouterr().out
    hands = YOUNG.split("[[problem]]", 1)[0] + ACTIVITY + CARDS + BOARD
    assert pack_file.main([str(write(tmp_path, hands))]) == 0
    said = capsys.readouterr().out
    assert "The pack is well formed: 1 activity card, 2 pages to print." in said and "problem" not in said
    assert "no program reads the rest of what they ask: build the page and look at them." in said
    assert pack_file.main([str(write(tmp_path, YOUNG + ACTIVITY))]) == 0
    assert "3 problems, 1 activity card. check_answers.mjs checks every answer, and build_page.py checks them again as it builds the page." in capsys.readouterr().out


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
    '{ bar_graph = [["2020", 520], ["2021", 540]], from = 500, step = 10, top = 550 }',
    '{ bar_graph = [["a", 250000], ["b", 400000]], step = 100000 }',
    # A plane drawn from the math, with ends and steps in π or in fractions, a log axis, and how each thing is drawn.
    '{ plane = [["-2π", "2π"], [-3, 3]], step = ["π/2", 1], curves = [{ fn = "2 sin(x)", name = "y = 2 sin x" }] }',
    '{ plane = [[-6, 6], [-6, 6]], curves = [{ fn = "y = 1/(x - 2)" }, { fn = 3, dashed = true }], lines = [[2, -6, 2, 6, "dashed", "x = 2"]] }',
    '{ plane = [[-4, 4], [-2, 6]], curves = [{ fn = "x + 3", to = 1, ends = ["arrow", "open"] }, { fn = "x^2", from = 1, ends = "closed" }] }',
    '{ plane = [[-4, 4], [-2, 6]], curves = [{ fn = "sqrt(x)", from = "(1 + √5)/2", to = "π" }, { poly = [0, 0, 0, 0, 0, 1], from = -1, to = 1 }] }',
    '{ plane = [[-5, 5], [-5, 5]], curves = [{ relation = "x^2 + y^2 = 9" }, { relation = "x^2/16 - y^2/4 = 1", dashed = true, name = "H" }] }',
    '{ plane = [[-4, 4], [-4, 4]], curves = [{ x = "3 cos(t)", y = "2 sin(t)", t = [0, "2π"], arrows = true }] }',
    '{ plane = [[-5, 5], [-5, 5]], curves = [{ r = "2 + 2 cos(θ)" }, { r = "theta/2", theta = [0, "2π"], ends = ["closed", "none"] }] }',
    '{ plane = [[-5, 5], [-5, 5]], rays = [[1, 2, 4, 4, "open"], [0, 0, -1, 0, "closed", "dashed", "r"]], segments = [[-4, -2, 1, 2, "closed", "open"], [0, 0, 3, -2, "arrow", "v"]], points = [[1, 3, "open"], [2, 2, "B", "closed"]] }',
    '{ plane = [[-5, 5], [-5, 5]], shade = [{ where = ["y <= 2x + 1", "y > -x", "0 <= x <= 3"] }, { where = ["x^2 + y^2 < 4"], edges = false }] }',
    '{ plane = [[0, 4], [0, 8]], curves = [{ fn = "x^2/2" }], shade = [{ between = ["x^2/2", 0], from = 1, to = 3 }] }',
    '{ plane = [[0, 4], [0, 8]], rectangles = { fn = "x^2/2", from = 0, to = 4, count = 8, at = "trapezoid" } }',
    '{ plane = [[-3, 3], [-3, 3]], slope_field = "dy/dx = x - y" }',
    '{ plane = [[0, 5], [1, 1000]], scale = ["linear", "log"], curves = [{ fn = "4^x" }] }',
    '{ plane = [["0.01", 100], ["0.1", 1000]], scale = ["log", "log"], points = [[1, 10, "A"]] }',
    '{ plane = [[0, 2], [0, 2]], step = ["1/2", "0.25"], points = [["1/2", "3/2", "P"]] }',
    '{ plane = [[1990, 2030], [0, 500000]], step = [5, 50000], axes = ["Year", "People living in the town"] }',
    '{ plane = [[0, 10], [0, 10]], points = [' + ", ".join(f"[{n % 10}, {n // 6}]" for n in range(60)) + '] }',
    # The kinds of graph and diagram past the plane.
    '{ line_graph = [["Jan", 12], ["Feb", 15], ["Mar", 9]], step = 3, title = "Price ($)", axes = ["Month", "Dollars"] }',
    '{ line_graph = [["2019", 520, 505], ["2020", 540, 515]], from = 500, step = 10, top = 550, legend = ["North", "South"] }',
    '{ line_graph = [["Mon", "2.5"], ["Tue", ""], ["Wed", "1.75"]], step = "0.5", top = 4 }',
    '{ polar = 5, points = [[3, "2π/3", "A"], [2, "45°", "open"], [0, 0]], curves = [{ r = "2 + 2 cos(θ)", name = "c" }] }',
    '{ polar = 8, step = 2, spokes = 8, angles = "degrees" }',
    '{ unit_circle = "7π/6" }',
    '{ unit_circle = "150°", coordinates = true, triangle = true, name = "P" }',
    '{ unit_circle = ["0°", "30°", "45°", "60°", "90°", "π", "-π/2"], coordinates = true }',
    '{ normal_curve = [70, 4], shade = [74, 78] }',
    '{ normal_curve = ["3.2", "0.4"], shade = [["-inf", "2.9"], ["3.5", "inf", "tail"]], title = "Weights (kg)" }',
    '{ normal_curve = [0, 1], labels = "z", shade = [[-inf, 1]] }',
    '{ sign_chart = "3x^2 - 6x - 9", at = [-1, 3], name = "f′(x)", arrows = true }',
    '{ sign_chart = "(x - 2)/(x + 1)", at = [-1, 2], signs = false }',
    '{ sign_chart = "cos(x)", at = ["π/2", "3π/2"], from = 0, to = "2π" }',
    '{ space = [4, 5, 4], points = [[2, 3, 4, "P"], [-1, 0, 2, "open"]] }',
    '{ space = [4, 4, 4], step = 2, segments = [[0, 0, 0, 2, 4, 2, "arrow", "v"], [0, 0, 0, 4, 0, 2, "arrow", "dashed"]] }',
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
    ('{ bar_graph = [["dogs", 7], ["cats", 2.5]] }', 'write the height of a bar 2.5 in quotes, "2.5"'),
    ('{ bar_graph = [["dogs", 7], ["cats", "many"]] }', "the height of a bar is a number such as 3"),
    ('{ bar_graph = [["dogs", 7], ["cats", 2000000000]] }', "a bar stands for a number up to a billion, above 0 or below it"),
    ('{ bar_graph = [["dogs", 7], ["cats", -40]] }', "a scale from -40 to 7 in steps of 1 would have 47 lines"),
    ('{ bar_graph = [["dogs", 7], ["cats", -4]], from = 2 }', "from is where the scale starts when no bar is below it"),
    ('{ bar_graph = [["dogs", "2.5"], ["cats", 60]] }', "would have 60 lines, and a bar graph has at most 12. Use a larger step, such as step = 10."),
    ('{ bar_graph = [["dogs", "0.2"], ["cats", "4.5"]], step = "0.1" }', 'Use a larger step, such as step = "0.5".'),
    ('{ bar_graph = [["dogs", 7], ["cats", 4]], unit = "dollars" }', "unit is written with every number of the scale"),
    ('{ bar_graph = [["dogs", 7], ["cats", 4]], unit = 5 }', "unit is written with every number of the scale"),
    ('{ bar_graph = [["dogs", 7], ["cats", 4]], stacked = true }', "stacked = true stacks the numbers of a name into one bar"),
    ('{ bar_graph = [["dogs", 7], ["cats", 4]], stacked = "yes" }', "stacked is true or false"),
    ('{ bar_graph = [["dogs", 7, 2], ["cats", 4, 1]], stacked = true }', "legend names what each bar of a name stands for"),
    ('{ bar_graph = [["dogs", 7, -2], ["cats", 4, 1]], stacked = true, legend = ["a", "b"] }', "a part of a stacked bar stands for a number that is 0 or more"),
    ('{ bar_graph = [["dogs", 7, 2, 1, 1, 1], ["cats", 4, 1, 1, 1, 1]], stacked = true, legend = ["a", "b", "c", "d", "e"] }', "bar_graph is 2 to 8 bars"),
    ('{ bar_graph = [["dogs", 7, 2, 1, 1], ["cats", 4, 1, 1, 1]], legend = ["a", "b", "c", "d"] }', "bar_graph is 2 to 8 bars"),
    ('{ bar_graph = [["dogs", 7, 2], ["cats", 4, 1]], legend = ["a", "b"], share = true }', "share = true draws every stacked bar as 100%, so it goes with stacked = true"),
    ('{ bar_graph = [["dogs", 7, 2], ["cats", 0, 0]], legend = ["a", "b"], stacked = true, share = true }', "the numbers of each name add up to more than 0"),
    ('{ bar_graph = [["dogs", 7, 2], ["cats", 4, 1]], legend = ["a", "b"], stacked = true, share = true, top = 50 }', "with share = true the scale runs from 0% to 100%"),
    ('{ bar_graph = [["dogs", 7, 2], ["cats", 4, 1]], legend = ["a", "b"], stacked = true, share = true, step = 30 }', "with share = true the scale runs from 0% to 100%"),
    ('{ bar_graph = [["dogs", 7, 2], ["cats", 4, 1]], legend = ["a", "b"], stacked = true, share = true, unit = "%" }', "with share = true the scale is in percent already, so it takes no unit"),
    ('{ bar_graph = [["dogs", 7, 9], ["cats", 4, 1]], legend = ["a", "b"], stacked = true, top = 10 }', "and at least the tallest bar, 16"),
    ('{ bar_graph = [["2020", 520], ["2021", 480]], from = 500, step = 10 }', "from is where the scale starts when that is not 0"),
    ('{ bar_graph = [["2020", 520], ["2021", 540]], from = 500, step = 15, top = 550 }', "top is the number the scale ends on: a whole number of steps of 15 above 500"),
    ('{ bar_graph = [["2020", 520], ["2021", 540]], from = 500 }', "would have 40 lines"),
    ('{ bar_graph = [["dogs", 7], ["cats", 4]], step = 0 }', "step is what each line of the scale counts"),
    ('{ bar_graph = [["dogs", 70], ["cats", 4]] }', "would have 70 lines"),
    ('{ bar_graph = [["dogs", 7], ["cats", 4]], top = 5 }', "top is the number the scale ends on"),
    ('{ bar_graph = [["dogs", 7], ["cats", 4]], step = 2, top = 9 }', "top is the number the scale ends on"),
    ('{ bar_graph = [["dogs", 0], ["cats", 0]] }', "Every bar is 0, so say where the scale ends"),
    ('{ bar_graph = [["dogs", 7], ["cats", 4]], axes = "Pets" }', "axes names the two sides of the graph"),
    ('{ bar_graph = [["dogs", 7], ["cats", 4]], joined = "yes" }', "joined is true or false"),
    ('{ bar_graph = [["dogs", 7], ["cats", 4]], each = 2 }', "a bar_graph picture takes bar_graph, step, top, from, title, axes, joined, flat, legend, unit, stacked, share and alt only"),
    ('{ line_plot = [1, 2], step = 1 }', "scale is where its number line starts and ends"),
    ('{ line_plot = [1, 2], scale = [6, 0] }', "scale gives the smaller number first"),
    ('{ line_plot = [1, 7], scale = [0, 6] }', "7 is not between 0 and 6"),
    ('{ line_plot = [1, "1/2"], scale = [0, 6] }', "1/2 is not on a tick"),
    ('{ line_plot = [1, 2], scale = [0, 61] }', "at most 60 of them"),
    ('{ line_plot = 3, scale = [0, 6] }', "line_plot lists its data"),
    ('{ line_plot = [' + ", ".join(["2"] * 41) + '], scale = [0, 6] }', "at most 40 marks over one number"),
    ('{ line_plot = [' + ", ".join(["1", "2", "3"] * 101) + '], scale = [0, 6] }', "line_plot lists its data, up to 300 numbers"),
    ('{ line_plot = [[1, 2], [2, 3]], scale = [0, 6] }', "names says which of the line plots is which"),
    ('{ line_plot = [[1, 2], [2, 3]], names = ["Before"], scale = [0, 6] }', "names says which of the line plots is which, in turn from the top: 2 of them here"),
    ('{ line_plot = [[1], [2], [3], [4]], names = ["a", "b", "c", "d"], scale = [0, 6] }', "Two or three plots on one scale"),
    ('{ line_plot = [1, 2], names = ["Before"], scale = [0, 6] }', "names goes with two or more line plots on one scale"),
    ('{ line_plot = [[1, 2], [2, 9]], names = ["Before", "After"], scale = [0, 6] }', "9 is not between 0 and 6"),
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
    ('{ plane = [[0, 10], [0, 10]], lines = [' + ", ".join(f"[0, 0, 1, {n}]" for n in range(1, 10)) + '] }', "lines is up to 8"),
    ('{ plane = [[0, 10], [0, 10]], curves = [{ poly = [1] }] }', "poly lists 2 to 12 numbers"),
    ('{ plane = [[0, 10], [0, 10]], curves = [{ through = [[1, 1]] }] }', "through lists 2 to 200 points"),
    ('{ plane = [[0, 10], [0, 10]], curves = [{ poly = [0, 1], through = [[1, 1], [2, 2]] }] }', "a curve is one of { poly = [...] }"),
    # What a plane draws from the math: the shape of each setting is looked at here, and the page reads the math.
    ('{ plane = [[0, 10], [0, 10]], curves = [{ fn = "" }] }', "fn, a function of x is written as math in quotes"),
    ('{ plane = [[0, 10], [0, 10]], curves = [{ fn = "import os; x" }] }', "fn, a function of x is written as math in quotes"),
    ('{ plane = [[0, 10], [0, 10]], curves = [{ fn = "{}" }] }', 'holds "{}", the checked answer. That goes on the key'),
    ('{ plane = [[0, 10], [0, 10]], curves = [{ fn = "x", colour = "red" }] }', "a curve is one of { poly = [...] }"),
    ('{ plane = [[0, 10], [0, 10]], curves = [{ fn = "x", from = 4, to = 2 }] }', "a curve runs from its from to its to"),
    ('{ plane = [[0, 10], [0, 10]], curves = [{ fn = "x", ends = "round" }] }', "ends says what is at the two ends of a curve"),
    ('{ plane = [[0, 10], [0, 10]], curves = [{ fn = "x", dashed = "yes" }] }', "dashed is true or false"),
    ('{ plane = [[0, 10], [0, 10]], curves = [{ relation = "x^2 + y^2" }] }', "relation is an equation in x and y"),
    ('{ plane = [[0, 10], [0, 10]], curves = [{ relation = "x + y = 9", arrows = true }] }', "relation is an equation in x and y"),
    ('{ plane = [[0, 10], [0, 10]], curves = [{ x = "t + 1" }] }', "a path traced as t goes on gives x and y as functions of t"),
    ('{ plane = [[0, 10], [0, 10]], curves = [{ x = "t + 1", y = "t^2", t = [3, 1] }] }', "a path traced as t goes on gives x and y as functions of t"),
    ('{ plane = [[-5, 5], [-5, 5]], curves = [{ r = "2 cos(θ)", theta = ["π", 0] }] }', "theta is [from, to]"),
    ('{ plane = [[0, 10], [0, 10]], points = [[1, 2, "open", "dashed"]] }', "a point is [x, y] or [x, y, name]"),
    ('{ plane = [[0, 10], [0, 10]], points = [[1, 2, "A", "B"]] }', "a point is [x, y] or [x, y, name]"),
    ('{ plane = [[0, 10], [0, 10]], segments = [[1, 1, 2, 2, "open", "closed", "open"]] }', "a segment is [x1, y1, x2, y2], between two different points"),
    ('{ plane = [[0, 10], [0, 10]], rays = [[1, 1, 1, 1]] }', "a ray is [x1, y1, x2, y2], from its first point through the second"),
    ('{ plane = [[0, 10], [0, 10]], rays = [[1, 1, 2, 2, "arrow"]] }', "a ray is [x1, y1, x2, y2], from its first point through the second"),
    ('{ plane = [[0, 10], [0, 10]], lines = [[1, 1, 2, 2, "open"]] }', "a line is [x1, y1, x2, y2], two different points it passes through"),
    ('{ plane = [[0, 10], [0, 10]], shade = [{ where = ["y = 2x"] }] }', "has no <, >, ≤ or ≥"),
    ('{ plane = [[0, 10], [0, 10]], shade = [{ where = [] }] }', "shade is up to 4 regions"),
    ('{ plane = [[0, 10], [0, 10]], shade = [{ between = ["x"] }] }', "shade is up to 4 regions"),
    ('{ plane = [[0, 10], [0, 10]], shade = [{ between = ["x", "x^2"], from = 3, to = 1 }] }', "a shaded region runs from its from to its to"),
    ('{ plane = [[0, 10], [0, 10]], rectangles = { fn = "x", from = 0, to = 4 } }', "rectangles is the rectangles under a graph"),
    ('{ plane = [[0, 10], [0, 10]], rectangles = { fn = "x", from = 0, to = 4, count = 60 } }', "rectangles is the rectangles under a graph"),
    ('{ plane = [[0, 10], [0, 10]], rectangles = { fn = "x", from = 0, to = 14, count = 4 } }', "rectangles is the rectangles under a graph"),
    ('{ plane = [[0, 10], [0, 10]], rectangles = { fn = "x", from = 0, to = 4, count = 4, at = "top" } }', "rectangles is the rectangles under a graph"),
    ('{ plane = [[0, 10], [0, 10]], slope_field = ["x"] }', "slope_field, the slope at (x, y) is written as math in quotes"),
    ('{ plane = [[0, 10], [0, 10]], scale = "log" }', "scale says how each axis counts"),
    ('{ plane = [[0, 10], [0, 500]], scale = ["linear", "log"] }', "an axis that counts in powers of ten runs from one power of ten to a larger one"),
    ('{ plane = [[0, 10], [1, 100]], scale = ["linear", "log"], slope_field = "x" }', "rectangles and a slope field are drawn on a plane whose axes count evenly"),
    ('{ plane = [["-2π", 6], [-2, 2]], step = ["π/2", 1] }', "an axis counts in ones or in πs"),
    ('{ plane = [["-2π", "2π"], [-2, 2]] }', "an axis counts in ones or in πs"),
    ('{ plane = [[0, "2000000000"], [0, 10]], step = ["200000000", 1] }', "no end past a billion"),
    # The new kinds of graph and diagram.
    ('{ line_graph = [["Jan", 12]] }', "line_graph is 2 to 12 points"),
    ('{ line_graph = [["Jan", 12], ["Feb", 15]], legend = ["a", "b"] }', "legend goes with two or three numbers to a name"),
    ('{ line_graph = [["Jan", 12, 3], ["Feb", 15, 4]] }', "legend names what each line stands for"),
    ('{ line_graph = [["Jan", 12], ["Feb", 15]], step = 0 }', "step is what each line of the scale counts, a number above 0"),
    ('{ line_graph = [["Jan", 12], ["Feb", 15]], from = 13 }', "the scale runs from 13 to top in whole steps of 1"),
    ('{ line_graph = [["Jan", 120], ["Feb", 150]] }', "a line graph has at most 12"),
    ('{ line_graph = [["Jan", ""], ["Feb", ""]] }', "Nothing is above where the scale starts"),
    ('{ polar = 0 }', "polar is how far out the grid reaches"),
    ('{ polar = 30 }', "polar is how far out the grid reaches"),
    ('{ polar = 5, spokes = 7 }', "spokes is how many spokes the grid has"),
    ('{ polar = 5, angles = "turns" }', "angles says how the angle at the end of each spoke is written"),
    ('{ polar = 5, points = [[6, "π/2"]] }', "is 6 from the middle, and the grid reaches 5"),
    ('{ polar = 5, points = [[3, 90]] }', 'is written with its degree sign, such as "150°"'),
    ('{ polar = 5, curves = [{ fn = "x" }] }', "curves is up to 4 polar curves"),
    ('{ unit_circle = 150 }', 'is written with its degree sign, such as "150°"'),
    ('{ unit_circle = ["30°", "390°"] }', "no two of them end at the same point"),
    ('{ unit_circle = ["30°", "60°"], triangle = true }', "triangle and name go with one angle"),
    ('{ unit_circle = "30°", coordinates = "yes" }', "coordinates is true or false"),
    ('{ normal_curve = [70] }', "normal_curve is [mean, standard deviation]"),
    ('{ normal_curve = [70, 0] }', "normal_curve is [mean, standard deviation]"),
    ('{ normal_curve = [70, 4], shade = [78, 74] }', "shade is a region under the curve"),
    ('{ normal_curve = [70, 4], shade = [[74, 78, "13.5%", "more"]] }', "shade is a region under the curve"),
    ('{ normal_curve = [70, 4], labels = "sigma" }', "labels says what is written along the line"),
    ('{ sign_chart = "", at = [1] }', "sign_chart, the expression whose sign is charted is written as math in quotes"),
    ('{ sign_chart = "x - 1", at = [1, 1] }', "at lists the numbers the line is cut at"),
    ('{ sign_chart = "x - 1", at = [1], from = 2, to = 5 }', "from and to are the ends of the line"),
    ('{ sign_chart = "x - 1", at = [1], signs = "no" }', "signs is true or false"),
    ('{ space = [4, 5] }', "space is how far the x, y and z axes reach"),
    ('{ space = [4, 5, 40] }', "space is how far the x, y and z axes reach"),
    ('{ space = [4, 5, 4], points = [[2, 3]] }', "a point is [x, y, z] or [x, y, z, name]"),
    ('{ space = [4, 5, 4], points = [[2, 3, 9]] }', "is past the end of an axis"),
    ('{ space = [4, 5, 4], segments = [[0, 0, 0, 0, 0, 0]] }', "a segment is [x1, y1, z1, x2, y2, z2], between two different points"),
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


@pytest.mark.parametrize("answer, key_figure, where, drawn", [
    # "{}" for an expression of the key's picture is the checked answer: the pack is handed on with the answer
    # written there, so the page and the answer check both draw and read the answer itself.
    ("y = 2x - 3", '{ plane = [[-5, 5], [-5, 5]], curves = [{ fn = "{}" }] }', ("curves", 0, "fn"), "y = 2x - 3"),
    ("x^2 + y^2 = 25", '{ plane = [[-6, 6], [-6, 6]], curves = [{ relation = "{}" }] }', ("curves", 0, "relation"), "x^2 + y^2 = 25"),
    ("x >= 2", '{ plane = [[-5, 5], [-5, 5]], shade = [{ where = ["{}"] }] }', ("shade", 0, "where", 0), "x >= 2"),
    ("-1, 3", '{ sign_chart = "3x^2 - 6x - 9", at = "{}" }', ("at",), [-1, 3]),
    ("x = -1 or x = 3", '{ sign_chart = "3x^2 - 6x - 9", at = "{}", arrows = true }', ("at",), [-1, 3]),
    ("4", '{ sign_chart = "x - 4", at = "{}" }', ("at",), [4]),
    ("π/2, 3π/2", '{ sign_chart = "cos(x)", at = "{}", from = 0, to = "2π" }', ("at",), ["π/2", "3π/2"]),
])
def test_an_expression_of_the_keys_picture_can_be_the_checked_answer(tmp_path, answer, key_figure, where, drawn):
    body = GOOD.replace('answer = "1 2/5"\n', f'answer = "{answer}"\nshow_as = "math"\nkey_figure = {key_figure}\n')
    key = pack_file.load(write(tmp_path, body))["problem"][0]["key_figure"]
    for step in where:
        key = key[step]
    assert key == drawn


@pytest.mark.parametrize("figure, key_figure, message", [
    # The answer goes in whole, and on the key: not inside a longer expression, and not on the worksheet.
    (None, '{ plane = [[-5, 5], [-5, 5]], curves = [{ fn = "y = {}" }] }', 'holds "{}", the checked answer. That goes on the key, and alone'),
    ('{ plane = [[-5, 5], [-5, 5]], curves = [{ fn = "{}" }] }', None, 'holds "{}", the checked answer. That goes on the key, and alone'),
    ('{ plane = [[-5, 5], [-5, 5]], shade = [{ where = ["{}"] }] }', None, 'holds "{}", the checked answer'),
])
def test_the_answer_in_an_expression_of_a_picture_goes_on_the_key_and_whole(tmp_path, figure, key_figure, message):
    with pytest.raises(pack_file.PackError, match=re.escape(message)):
        pack_file.load(write(tmp_path, with_pictures(figure, key_figure)))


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
    ('{ circle_graph = [["dogs", 6], ["cats", 0]] }', "a part of a circle graph stands for a number above 0, up to a billion"),
    ('{ circle_graph = [["dogs", 6], ["cats", -2]] }', "a part of a circle graph stands for a number above 0, up to a billion"),
    ('{ circle_graph = [["dogs", 6], ["cats", 2.5]] }', 'write the size of a part 2.5 in quotes, "2.5"'),
    ('{ circle_graph = [["dogs", 999], ["cats", 1]] }', "less than half a percent of it, too thin to see"),
    ('{ circle_graph = [["dogs", 6], ["cats", 4]], unit = "percent" }', "unit is written with each part's number"),
    ('{ circle_graph = [["dogs", 6], ["cats", 4]], unit = "%", numbers = false }', "It goes with the numbers, so not with numbers = false"),
    ('{ circle_graph = [["dogs", 6], ["cats", 4]], numbers = "no" }', "numbers is true or false"),
    ('{ circle_graph = [["dogs", 6], ["cats", 4]], step = 2 }', "a circle_graph picture takes circle_graph, numbers, title, unit and alt only"),
    ('{ box_plot = [2, 5, 7, 9], scale = [0, 14] }', "box_plot is its five numbers"),
    ('{ box_plot = [2, 9, 7, 5, 12], scale = [0, 14] }', "box_plot is its five numbers"),
    ('{ box_plot = [2, 5, 7, 9, 12] }', "scale is where its number line starts and ends"),
    ('{ box_plot = [2, 5, 7, 9, 20], scale = [0, 14] }', "20 is not between 0 and 14"),
    ('{ box_plot = [2, 5, 7, 9, 12], scale = [0, 140] }', "at most 60 of them"),
    ('{ box_plot = [[2, 5, 7, 9, 12]], scale = [0, 14] }', "Two to four of them on one scale are a list of such lists, with names"),
    ('{ box_plot = [[2, 5, 7, 9, 12], [3, 5, 8, 9]], names = ["A", "B"], scale = [0, 14] }', "box_plot is its five numbers"),
    ('{ box_plot = [[2, 5, 7, 9, 12], [3, 9, 8, 5, 13]], names = ["A", "B"], scale = [0, 14] }', "box_plot is its five numbers"),
    ('{ box_plot = [[2, 5, 7, 9, 12], [3, 5, 8, 9, 13]], scale = [0, 14] }', "names says which of the box plots is which, in turn from the top: 2 of them here"),
    ('{ box_plot = [2, 5, 7, 9, 12], names = ["A"], scale = [0, 14] }', "names goes with two or more box plots on one scale"),
    ('{ box_plot = [30, 38, 45, 52, 60], outliers = 10, scale = [0, 90], step = 10 }', "outliers lists the values that lie far outside"),
    ('{ box_plot = [30, 38, 45, 52, 60], outliers = [], scale = [0, 90], step = 10 }', "outliers lists the values that lie far outside"),
    ('{ box_plot = [30, 38, 45, 52, 60], outliers = [20], scale = [0, 90], step = 10 }', "20 is marked as an outlier, and it is not one. With quartiles of 38 and 52, an outlier is below 17 or above 73"),
    ('{ box_plot = [10, 38, 45, 52, 60], outliers = [85], scale = [0, 90], step = 10 }', "with outliers marked, a whisker ends at the last value that is not an outlier"),
    ('{ box_plot = [30, 38, 45, 52, 60], outliers = [95], scale = [0, 90], step = 10 }', "95 is not between 0 and 90"),
    ('{ box_plot = [[30, 38, 45, 52, 60], [30, 38, 45, 52, 60]], names = ["A", "B"], outliers = [10], scale = [0, 90], step = 10 }', "With several box plots it is a list for each in turn"),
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
    '{ line = [-5, 5], labels = "all", shade = [["all"]] }',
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
    ('{ line = [-5, 5], shade = [["all"], [3, "right"]] }', "shade is up to 3 parts of the line"),
    ('{ line = [-5, 5], shade = [["all", "open"]] }', "shade is up to 3 parts of the line"),
    ('{ line = [-5, 5], shade = [["every"]] }', "shade is up to 3 parts of the line"),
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
    ('{ solid = "sphere", radius = 3, height = 8 }', "a sphere takes radius, diameter, unit and cut only"),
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
         .replace('check = "F(3, 5) + F(4, 5)"',
                  'check = "F(given.first) + F(given.second)"\n[problem.given]\nfirst = "3/5"\nsecond = "4/5"')
         .replace("Maya ran 3/5 of a mile and then 4/5 of a mile.", "Maya ran {given.first} of a mile and then {given.second} of a mile.")
         .replace("Maya corrió 3/5 de milla y luego 4/5.", "Maya corrió {given.first} de milla y luego {given.second}."))
KEEPS = (GOOD
         .replace('check = "F(3, 5) + F(4, 5)"', """check = '''
keep("fifths", 3 + 4)
F(3, 5) + F(4, 5)
'''""")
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
    (lambda s: s.replace('keep("fifths", 3 + 4)\n', ""), r'its solution writes \{kept\.fifths\}, and its check keeps no value by that name.*keep\("fifths", value\)'),
    (lambda s: s.replace("Maya ran 3/5 of a mile", "Maya ran {kept.fifths} of a mile"), r"its text writes \{kept\.fifths\}.*not in what the student is asked"),
    (lambda s: s.replace('en = "Draw both distances', 'en = "{kept.fifths}: draw both distances'), r"its work writes \{kept\.fifths\}"),
    (lambda s: s.replace("{kept.fifths} fifths.", "{kept.fifths } fifths."), "a place that is not written as one"),
])
def test_a_place_for_a_kept_value_that_cannot_be_filled_is_refused(tmp_path, change, message):
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, change(KEEPS)))


def test_the_worked_example_takes_givens_and_kept_values_too(tmp_path):
    body = (GOOD.replace('check = "F(2, 5) + F(3, 5)"',
                         """check = 'keep("total", F(given.first) + F(given.second))'\n[example.given]\nfirst = "2/5"\nsecond = "3/5\"""")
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


def test_python_and_the_page_agree_on_how_answers_show_and_the_engine_reads_every_name():
    import json, subprocess
    script = "var K = require('./web/core.js'); console.log(JSON.stringify(K.SHOW_AS))"
    root = Path(pack_file.__file__).resolve().parent.parent
    done = subprocess.run(["node", "-e", script], capture_output=True, text=True, cwd=root)
    if done.returncode != 0:
        pytest.skip("node is not installed")
    assert sorted(json.loads(done.stdout)) == sorted(pack_file.SHOW_AS)
    # Each name a check can use is one the math engine reads, as a value or as a call; figure and given are a problem's own.
    read = ("import { loadMathEngineWasm } from './src/math_engine.mjs'; const k = await loadMathEngineWasm();"
            "const names = JSON.parse(process.argv[1]); console.log(JSON.stringify(names.filter((n) => {"
            "const bare = k.evalDsl(n), called = k.evalDsl(n + '()');"
            "return /unknown identifier/.test(bare.error || '') && /unknown function/.test(called.error || ''); })))")
    names = [name for name in pack_file.CHECK_NAMES if name not in ("figure", "given")]
    unread = subprocess.run(["node", "--input-type=module", "-e", read, json.dumps(names)], capture_output=True, text=True, cwd=root)
    assert unread.returncode == 0 and json.loads(unread.stdout) == [], unread.stdout + unread.stderr
    schema = pack_file.schema()
    assert schema["show_as"] == list(pack_file.SHOW_AS) and schema["check_names"] == list(pack_file.CHECK_NAMES)
    assert set(schema["places"]) == {"{}", "{given.NAME}", "{kept.NAME}", "{answer.N}", "{answer.a}"}
    assert schema["math"]["operations"] == ["isolate", "power_roots", "add_like_fractions"]
    # A generated lesson names no standard: what it works to is cited in [cite].
    isolate, powers, fracs = schema["math"]["isolate"], schema["math"]["power_roots"], schema["math"]["add_like_fractions"]
    for lesson in (isolate, powers, fracs):
        assert "benchmark" not in lesson["optional"] and "legacy" not in lesson
    assert isolate["optional"] == ["variable", "domain", "prompt", "graph", "require_steps", "steps"]
    assert powers["required"] == ["statement"] and powers["forms"] == ["x^2=p", "x^3=q"]
    assert powers["max_magnitude"] == 2**32 - 1
    assert set(schema["response"]["kinds"]) == {"integer", "fraction", "decimal", "money", "mixed", "scientific", "set", "list", "expanded", "factored", "isolated", "equation"}
    assert schema["response"]["equation"] == ["form", "variable", "side"]
    for field in ("problem_fields", "part_fields"):
        assert {"math", "response"} <= set(schema[field])


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_equation_response_validation(tmp_path):
    base = '''
cite = { "us-fl.best-math-2025" = ["MA.3.AR.2.1"] }
langs = ["en"]

[example]
answer = "5n = 30"
check = 'Equation(P("n") * 5, 30)'
[example.text]
en = "Restate 30 / 5 = n."
[example.steps]
en = ["Divide 30 by 5.", "Write 5n = 30."]

[[problem]]
id = "p1"
level = "practice"
form = "direct"
answer = "6n = 24"
show_as = "math"
response = { kind = "equation", form = "product", variable = "n", side = "left" }
check = 'Equation(P("n") * 6, 24)'
[problem.text]
en = "Restate 24 / 6 = n."
[problem.hints]
en = ["A.", "B.", "C."]
[problem.solution]
en = ["S1.", "Write {}."]
[problem.work]
en = "Show work."
'''
    pack = pack_file.load(write(tmp_path, base))
    assert pack["problem"][0]["response"] == {"kind": "equation", "form": "product", "variable": "n", "side": "left"}
    for form in ("slope_intercept", "proportional"):
        ok_pack = pack_file.load(write(tmp_path, base.replace('form = "product"', f'form = "{form}"', 1)))
        assert ok_pack["problem"][0]["response"]["form"] == form
    bad_cases = [
        ('form = "product"', 'form = "sum"', "response.form"),
        ('side = "left"', 'side = "top"', "response.side"),
        ('variable = "n"', 'variable = "nn"', "response.variable"),
        ('variable = "n"', 'variable = 1', "response.variable"),
        ('show_as = "math"\n', "", 'show_as = "math"'),
        ('show_as = "math"\n', 'show_as = "math"\nwithin = 1\n', "without within"),
    ]
    for old, new, match in bad_cases:
        with pytest.raises(pack_file.PackError, match=match):
            pack_file.load(write(tmp_path, base.replace(old, new, 1)))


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
    # The answer with its sign or its unit is the answer still, and so is one typed among other changes.
    ('{ table = [["angle", "A"], ["size", "?"]] }', '{ table = [["angle", "A"], ["size", "72°"]] }', "72", r"key_figure has '72°' where the picture on the worksheet has '\?', and that is the answer, typed in by hand\. Write \"\{\}°\" there"),
    ('{ table = [["side", "a"], ["long", "?"]] }', '{ table = [["side", "a"], ["long", "13 cm"]] }', "13", r'typed in by hand\. Write "\{\} cm" there'),
    ('{ table = [["thing", "hat"], ["cost", "?"]] }', '{ table = [["thing", "hat"], ["cost", "$13"]] }', "13", r'typed in by hand\. Write "\$\{\}" there'),
    ('{ table = [["cups", "2", "4", "6"], ["eggs", "3", "", "?"]] }', '{ table = [["cups", "2", "4", "6"], ["eggs", "3", "6", "9"]] }', "9", r"key_figure has '9' where the picture on the worksheet has '\?', and that is the answer, typed in by hand"),
    (BARS % 0, (BARS % '"{}"').replace("top = 35", "top = 20"), "25", r'at least the tallest bar, 25.*That is with the answer, 25, drawn where it has "\{\}"'),
    ("{ ten_frame = 0 }", '{ ten_frame = "{}" }', "25", r'That is with the answer, 25, drawn where it has "\{\}"'),
])
def test_an_answer_typed_on_the_key_by_hand_or_one_that_cannot_be_drawn_is_refused(tmp_path, figure, key_figure, answer, message):
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, drawn(figure, key_figure, answer)))


def test_a_key_picture_that_shows_something_other_than_the_answer_is_left_to_the_checks(tmp_path):
    """Ten filled where seven were, for "how many more make ten?": the checks look at a number like that, not the pack file."""
    assert pack_file.load(write(tmp_path, drawn("{ ten_frame = 7 }", "{ ten_frame = 10 }", "3")))["problem"][0]["key_figure"] == {"ten_frame": 10}


@pytest.mark.parametrize("figure, key_figure, answer", [
    # A key that already has a place for the answer may hold a number equal to it somewhere else.
    ('{ table = [["blue", "3", "", "?"], ["white", "4", "", "12"]] }', '{ table = [["blue", "3", "6", "{}"], ["white", "4", "9", "12"]] }', "9"),
    ('{ table = [["angle", "?"], ["other", ""]] }', '{ table = [["angle", "{}°"], ["other", "72°"]] }', "72"),
    # A number that only holds the answer's digits is another number, and words are words.
    ('{ table = [["angle", "A"], ["size", "?"]] }', '{ table = [["angle", "A"], ["size", "172°"]] }', "72"),
    ('{ table = [["angle", "A"], ["size", "?"]] }', '{ table = [["angle", "A"], ["size", "72 and 18"]] }', "72"),
])
def test_a_number_on_the_key_that_is_not_the_answer_typed_by_hand_is_left_to_the_checks(tmp_path, figure, key_figure, answer):
    assert pack_file.load(write(tmp_path, drawn(figure, key_figure, answer)))["problem"][0]["key_figure"]


# ---------- the answer checker, on the command line ----------

ALGEBRA = Path(__file__).resolve().parent / "fixtures" / "algebra_pack.toml"


def checked(path):
    import shutil
    import subprocess
    if shutil.which("node") is None:
        pytest.skip("node is not installed")
    return subprocess.run(["node", str(Path(pack_file.__file__).with_name("check_answers.mjs")), str(path)], capture_output=True, text=True)


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_answer_checker_confirms_answers_with_letters_and_roots_and_every_solution(tmp_path):
    done = checked(ALGEBRA)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "4 of 4 answers confirmed." in done.stdout and "look" not in done.stdout, done.stdout
    assert re.search(r"^  ok    p3   \(the gap gives 2x\^\{2\} - 8\)$", done.stdout, re.M), done.stdout
    # Dividing both sides by x loses the solution 0: an answer that leaves it out is not confirmed.
    lost = checked(write(tmp_path, ALGEBRA.read_text(encoding="utf-8").replace('answer = "0, 3"', 'answer = "3"')))
    assert lost.returncode == 1 and "The pack states 3 but check gives 0, 3." in lost.stdout, lost.stdout


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_answer_checker_says_look_and_fails_for_a_number_the_problem_does_not_state(tmp_path):
    text = ALGEBRA.read_text(encoding="utf-8")
    assert text.count("check = 'root(given.area)'") == 1
    body = text.replace("check = 'root(given.area)'", "check = 'root(4) * root(3)'")
    done = checked(write(tmp_path, body))
    assert done.returncode == 1, done.stdout
    assert re.search(r"^  look  p2$\n^        check uses 4, 3, which the problem does not state", done.stdout, re.M), done.stdout
    assert "4 of 4 answers confirmed. 1 problem has a number nothing checked: look at it again before you build the page." in done.stdout
    # A number the problem takes as known is said to be, and then it is not doubted.
    known = checked(write(tmp_path, body.replace("root(4) * root(3)", "root(known(4)) * root(given.area / known(4))")))
    assert known.returncode == 0 and "takes as known: 4" in known.stdout, known.stdout
    # And a check that reads none of what the problem gives is asked what the given is for.
    unread = checked(write(tmp_path, body.replace("root(4) * root(3)", "root(known(4)) * root(known(3))")))
    assert unread.returncode == 1 and "The problem gives area, and no check reads it." in unread.stdout, unread.stdout


TIES = Path(__file__).resolve().parent / "fixtures" / "ties_pack.toml"


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_answer_checker_holds_the_words_the_picture_and_the_check_to_one_problem(tmp_path):
    # An expression given once and read by the check, a ray, a point, a line and a box plot the key draws from the
    # answer, a number given to be left out, an area in square units, and two languages that state the same numbers.
    assert len(pack_file.load(TIES)["problem"]) == 8
    done = checked(TIES)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "9 of 9 answers confirmed." in done.stdout and "look" not in done.stdout and "FAIL" not in done.stdout, done.stdout
    text = TIES.read_text(encoding="utf-8")

    def changed(old, new):
        assert text.count(old) == 1, old
        return checked(write(tmp_path, text.replace(old, new)))
    # The key's ray turned the other way, its point moved, its line through another point and its box plot off by one
    # are each refused: the key's picture has to show the answer. The ray's message names no problem, so each refusal
    # is held to the problem whose picture was changed. The line is the last thing this test asks.
    for old, new, problem, said in (
            ('shade = [[3, "right", "open"]]', 'shade = [[3, "left", "open"]]', "ray", "key_figure shades x < 3, and the answer is x > 3. The key's picture has to show the answer"),
            ('points = [[1, 3, "{}"]]', 'points = [[3, 1, "{}"]]', "meet", "key_figure plots (3, 1), and the answer is (1, 3).")):
        done = changed(old, new)
        assert done.returncode == 1 and f"FAIL  {problem}" in done.stdout and said in done.stdout, (new, done.stdout)
    done = changed("box_plot = [61, 70, 75, 84, 90]", "box_plot = [61, 72, 75, 84, 90]")
    assert done.returncode == 1 and "key_figure draws a box plot of 61, 72, 75, 84, 90, and the five numbers of given.times are 61, 70, 75, 84, 90." in done.stdout, done.stdout
    # A given nothing reads, a unit of length for an area, and a number that differs between the languages are looked at again.
    for old, new, said in (
            ("check = '''\nextra(given.blue)\ngiven.shirts * given.price\n'''", "check = 'given.shirts * given.price'", "The problem gives blue, and no check reads it."),
            ('[problem.unit]\nen = "cm²"\nes = "cm²"', '[problem.unit]\nen = "cm"\nes = "cm"', 'asks for an area, and the unit of the answer is "cm". An area is in square units: "cm²".'),
            ("Siete corredores hicieron estos tiempos", "8 corredores hicieron estos tiempos", "The text states 8 in es and not in en.")):
        done = changed(old, new)
        assert done.returncode == 1 and "  look  " in done.stdout and "FAIL" not in done.stdout and said in done.stdout, (new, done.stdout)
    # The key's line through another point is refused like the ray and the point: it does not draw the answer.
    done = changed("lines = [[0, 1, 2, 5]]", "lines = [[0, 1, 2, 4]]")
    assert done.returncode == 1 and "FAIL  through" in done.stdout, done.stdout
    assert "key_figure draws a line through (0, 1) and (2, 4), and the answer is y = 2x + 1, which does not pass through (2, 4)." in done.stdout, done.stdout


LOGS = Path(__file__).resolve().parent / "fixtures" / "logs_pack.toml"


@pytest.mark.data("standards:us-fl.best-math-2025")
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
    # A check that leaves out the rounding the problem asks for is told how to round it.
    assert body.count("rounded(10 * log(given.times, 10), 0.1)") == 1
    raw = checked(write(tmp_path, body.replace("rounded(10 * log(given.times, 10), 0.1)", "10 * log(given.times, 10)")))
    assert raw.returncode == 1 and "The pack states 25.4 but check gives " in raw.stdout, raw.stdout
    assert "the pack states it rounded. Where the problem asks for a rounded decimal, round it: rounded(value, 0.1)." in raw.stdout, raw.stdout


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_logarithm_that_is_not_a_fraction_is_kept_exact_and_not_handed_back_as_a_near_miss(tmp_path):
    # The log base 3 of 240 is 4.99 and no fraction. It was refused; it is now kept as it is, so the stated 5 is
    # set beside the exact log and is not confirmed.
    body = LOGS.read_text(encoding="utf-8").replace("value = 243", "value = 240")
    done = checked(write(tmp_path, body))
    assert done.returncode == 1, done.stdout
    assert "The pack states 5 but check gives \\frac{\\ln 240}{\\ln 3}." in done.stdout, done.stdout
    assert "4 of 5 answers confirmed." in done.stdout, done.stdout
    # Stated as the log it is, in either usual writing, it is confirmed. As a decimal it is not.
    for stated in ("\\log_3 240", "\\frac{\\ln 240}{\\ln 3}"):
        right = checked(write(tmp_path, body.replace('answer = "5"', "answer = '" + stated + "'\nshow_as = \"math\"", 1)))
        assert right.returncode == 0 and "5 of 5 answers confirmed." in right.stdout, stated + "\n" + right.stdout
    near = checked(write(tmp_path, body.replace('answer = "5"', 'answer = "4.989"', 1)))
    assert near.returncode == 1 and "The pack states 4.989 but check gives \\frac{\\ln 240}{\\ln 3}." in near.stdout, near.stdout


RATIONAL = Path(__file__).resolve().parent / "fixtures" / "rational_pack.toml"


@pytest.mark.data("standards:us-fl.best-math-2025")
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


@pytest.mark.data("standards:us-fl.best-math-2025")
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


@pytest.mark.data("standards:us-fl.best-math-2025")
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


@pytest.mark.data("standards:us-fl.best-math-2025")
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


@pytest.mark.data("standards:us-fl.best-math-2025")
@pytest.mark.parametrize("stated, wrong, message", [
    # The same number with a root left to simplify, or two roots left to add, is not written out.
    (r"answer = '4 + 3\sqrt{2} + \sqrt{10}'", r"answer = '4 + \sqrt{18} + \sqrt{10}'", r"The pack states 4 + \sqrt{18} + \sqrt{10} but check gives 4 + 3\sqrt{2} + \sqrt{10}."),
    (r"answer = '2\sqrt{3} + 5\sqrt{2}'", r"answer = '\sqrt{12} + \sqrt{50}'", r"but check gives 5\sqrt{2} + 2\sqrt{3}."),
    (r"answer = '5\sqrt[3]{2}'", r"answer = '\sqrt[3]{16} + \sqrt[3]{54}'", r"The pack states \sqrt[3]{16} + \sqrt[3]{54} but check gives 5\sqrt[3]{2}."),
    (r"answer = '\frac{8\pi}{3} - 4\sqrt{3}'", r"answer = '\frac{8\pi}{3} - \sqrt{48}'", r"but check gives \frac{8\pi}{3} - 4\sqrt{3}."),
    (r"answer = '1 + \sqrt{2}'", r"answer = '\sqrt{3 + 2\sqrt{2}}'", r"The pack states \sqrt{3 + 2\sqrt{2}} but check gives 1 + \sqrt{2}."),
    (r"answer = '2\sqrt{2 - \sqrt{2}}'", r"answer = '\sqrt{8 - 4\sqrt{2}}'", r"but check gives 2\sqrt{2 - \sqrt{2}}."),
    # A fraction with π in it is in lowest terms, and has no root of a number below.
    (r"answer = '\frac{5}{\pi}'", r"answer = '\frac{10}{2\pi}'", r"The pack states \frac{10}{2\pi} but check gives \frac{5}{\pi}."),
    (r"answer = '\frac{\pi + 2}{\pi}'", r"answer = '\frac{6\pi + 12}{6\pi}'", r"but check gives \frac{\pi + 2}{\pi}."),
    (r"answer = '5\sqrt{\frac{2}{\pi}}'", r"answer = '\sqrt{\frac{50}{\pi}}'", r"but check gives \frac{5\sqrt{2}}{\sqrt{\pi}}."),
    (r"answer = '\frac{3\sqrt{2} + 2\sqrt{3} - \sqrt{30}}{2}'", r"answer = '\frac{6}{\sqrt{2} + \sqrt{3} + \sqrt{5}}'", r"but check gives \frac{3\sqrt{2}}{2} + \sqrt{3} - \frac{\sqrt{30}}{2}."),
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


@pytest.mark.data("standards:us-fl.best-math-2025")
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


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_root_that_does_not_come_out_is_still_told_from_what_it_equals(tmp_path):
    # The engine keeps √(π² + 9) as it is, and still tells it from π + 3, by squaring.
    body = ROOTS.read_text(encoding="utf-8")
    check = "check = 'root(F(given.a).add(root(given.c).mul(given.b)))'"
    assert body.count(check) == 1 and body.count(r"answer = '1 + \sqrt{2}'") == 1
    kept = "check = 'root(PI^2 + given.a^2)'"
    done = checked(write(tmp_path, body.replace(check, kept).replace(r"answer = '1 + \sqrt{2}'", r"answer = '\sqrt{\pi^2 + 9}'")))
    assert done.returncode == 0 and "  ok    inside" in done.stdout, done.stdout
    off = checked(write(tmp_path, body.replace(check, kept).replace(r"answer = '1 + \sqrt{2}'", r"answer = '\pi + 3'")))
    assert off.returncode == 1 and "FAIL  inside" in off.stdout and r"The pack states \pi + 3 but check gives \sqrt{\pi^{2} + 9}." in off.stdout, off.stdout


COMPLEX = Path(__file__).resolve().parent / "fixtures" / "complex_trig_pack.toml"


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_answer_checker_confirms_complex_numbers_exact_trigonometry_and_every_solution(tmp_path):
    # Complex numbers multiplied, divided and raised to a power, the root of a number below zero, complex roots of a
    # quadratic and of a cubic, exact sines and cosines, a vector from its length and angle, the angle back from a
    # cosine, every solution in a stretch, and every solution there is, with a whole number k.
    done = checked(COMPLEX)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "18 of 18 answers confirmed." in done.stdout and "look" not in done.stdout, done.stdout
    # A gap gives an answer of the same kind, and a different one.
    for line in (r"  ok    product   (the gap gives -7 + 2i)", r"  ok    root   (the gap gives 4\sqrt{3})", "  ok    quadratic   (the gap gives -1, 5)",
                 r"  ok    circle   (the gap gives \frac{\sqrt{3}}{2})", r"  ok    sum   (the gap gives \frac{1}{2} + \frac{\sqrt{2}}{2})",
                 r"  ok    interval   (the gap gives \frac{2\pi}{3})", r"  ok    double   (the gap gives \frac{\pi}{6}, \frac{\pi}{3})"):
        assert line in done.stdout, (line, done.stdout)


@pytest.mark.data("standards:us-fl.best-math-2025")
@pytest.mark.parametrize("stated, wrong, message", [
    # A complex number that is wrong, or is not written out as a + bi.
    (r"answer = '23 + 2i'", r"answer = '-7 + 2i'", "The pack states -7 + 2i but check gives 23 + 2i."),
    (r"answer = '23 + 2i'", r"answer = '8 + 2i - 15i^2'", "but check gives 23 + 2i."),
    (r"answer = '\frac{7}{25} + \frac{26}{25}i'", r"answer = '\frac{5 + 2i}{3 - 4i}'", r"but check gives \frac{7}{25} + \frac{26}{25}i."),
    (r"answer = '\frac{7}{25} + \frac{26}{25}i'", r"answer = '\frac{14 + 52i}{50}'", r"but check gives \frac{7}{25} + \frac{26}{25}i."),
    (r"answer = '4i\sqrt{3}'", r"answer = '\sqrt{-48}'", r"The pack states \sqrt{-48} but check gives 4i \sqrt{3}."),
    (r"answer = '4i\sqrt{3}'", r"answer = 'i\sqrt{48}'", r"but check gives 4i \sqrt{3}."),
    (r"answer = '4i\sqrt{3}'", r"answer = '4\sqrt{3}'", r"but check gives 4i \sqrt{3}."),
    (r'answer = "-1"', r'answer = "-i"', "The pack states -i but check gives -1."),
    # One root of two, the real roots where the complex ones go, or one root too few.
    (r"answer = '2 \pm 3i'", r"answer = '2 + 3i'", r"The pack states 2 + 3i but check gives 2 - 3i, 2 + 3i."),
    (r"answer = '2 \pm 3i'", r"answer = '5, -1'", "but check gives 2 - 3i, 2 + 3i."),
    (r"answer = '2, -1 \pm i\sqrt{3}'", r"answer = '2'", r"but check gives 2, -1 - i \sqrt{3}, -1 + i \sqrt{3}."),
    (r"answer = '2, -1 \pm i\sqrt{3}'", r"answer = '2, 1 \pm i\sqrt{3}'", "The pack states"),
    # A sine or a cosine with the wrong sign, as a decimal, or added where the formula goes.
    (r"answer = '-\frac{\sqrt{3}}{2}'", r"answer = '\frac{\sqrt{3}}{2}'", r"but check gives -\frac{\sqrt{3}}{2}."),
    (r"answer = '-\frac{\sqrt{3}}{2}'", r"answer = '-0.866'", r"but check gives -\frac{\sqrt{3}}{2}."),
    (r"answer = '\frac{\sqrt{6} + \sqrt{2}}{4}'", r"answer = '\frac{\sqrt{2} + 1}{2}'", r"but check gives \frac{\sqrt{2}}{4} + \frac{\sqrt{6}}{4}."),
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


@pytest.mark.data("standards:us-fl.best-math-2025")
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


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_check_that_takes_radians_for_degrees_is_told_what_an_angle_is(tmp_path):
    # In the kit's language a plain number handed to sin is in degrees and a multiple of PI is in radians, so sin(75)
    # is the sine of 75° and is confirmed. The same angle in radians with its π left out, 5/12, is read as 5/12 of a
    # degree, which has no exact value: the refusal says the angle it was read as, in degrees.
    body = COMPLEX.read_text(encoding="utf-8")
    check = "check = 'sin(degrees(given.a + given.b))'"
    assert body.count(check) == 1
    done = checked(write(tmp_path, body.replace(check, "check = 'sin(given.a + given.b)'")))
    assert done.returncode == 0 and "18 of 18 answers confirmed." in done.stdout, done.stdout
    done = checked(write(tmp_path, body.replace(check, "check = 'sin((given.a + given.b) / 180)'")))
    assert done.returncode == 1 and "FAIL  sum" in done.stdout, done.stdout
    assert "check could not be used. exact trig needs a multiple of 3/4°, got 5/12°" in done.stdout, done.stdout


POLYNOMIAL = Path(__file__).resolve().parent / "fixtures" / "polynomial_pack.toml"


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_answer_checker_confirms_division_zeros_turning_points_limits_and_forms_of_polynomials(tmp_path):
    # Long division written out, a remainder, the count of a repeated zero, a factor that repeats, a polynomial's name
    # and leading coefficient, every antiderivative, limits at a hole, from one side and far out, vertex form, the rule
    # of a sequence, turning points, asymptotes, a hole, a difference quotient, and factorials with a letter.
    done = checked(POLYNOMIAL)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "21 of 21 answers confirmed." in done.stdout and "look" not in done.stdout, done.stdout
    # A gap gives an answer of the same kind, and a different one.
    for line in (r"  ok    divide   (the gap gives 2x - 1 + \frac{4}{x - 3})", "  ok    remainder   (the gap gives 11)", "  ok    multiplicity   (the gap gives 1)",
                 "  ok    leading   (the gap gives 7)", "  ok    integral   (the gap gives 2x^{3} - 2x^{2} + 3x)", "  ok    far   (the gap gives 1/3)",
                 r"  ok    vertex   (the gap gives 3(x + 2)^{2} + 7)", "  ok    side   (the gap gives ∞)", "  ok    quotient   (the gap gives 2x - 4)"):
        assert line in done.stdout, (line, done.stdout)


@pytest.mark.data("standards:us-fl.best-math-2025")
@pytest.mark.parametrize("stated, wrong, message", [
    # A division left as one fraction, with too much left over, with the quotient alone, or with another remainder.
    (r"answer = '2x^2 + 6x + 11 + \frac{40}{x - 3}'", r"answer = '\frac{2x^3 - 7x + 7}{x - 3}'", r"but check gives 2x^{2} + 6x + 11 + \frac{40}{x - 3}."),
    (r"answer = '2x^2 + 6x + 11 + \frac{40}{x - 3}'", r"answer = '2x^2 + 6x + \frac{11x + 7}{x - 3}'", "The pack states"),
    (r"answer = '2x^2 + 6x + 11 + \frac{40}{x - 3}'", r"answer = '2x^2 + 6x + 11'", "The pack states"),
    (r"answer = '2x^2 + 6x + 11 + \frac{40}{x - 3}'", r"answer = '2x^2 + 6x + 11 + \frac{40}{x + 3}'", "The pack states"),
    (r"answer = '2x^2 + 6x + 11 + \frac{40}{x - 3}'", r"answer = '2x^2 + 6x + 11 R 4'", "The pack states"),
    (r'answer = "-21"', r'answer = "11"', "The pack states 11 but check gives -21."),
    (r'answer = "2"', r'answer = "1"', "The pack states 1 but check gives 2."),
    # A factor that repeats written once, or multiplied out.
    (r"answer = '(x^2 + 3)^2'", r"answer = '(x^2 + 3)(x^2 + 3)'", r"but check gives (x^2 + 3)^{2}."),
    (r"answer = '(x^2 + 3)^2'", r"answer = 'x^4 + 6x^2 + 9'", r"but check gives (x^2 + 3)^{2}."),
    (r'answer = "quartic trinomial"', r'answer = "cubic trinomial"', "The pack states cubic trinomial but check gives quartic trinomial."),
    (r'answer = "-2"', r'answer = "7"', "The pack states 7 but check gives -2."),
    # An antiderivative with no constant, with two, or with the wrong one.
    (r"answer = '2x^3 - 2x^2 + 3x + C'", r"answer = '2x^3 - 2x^2 + 3x'", r"but check gives 2x^{3} - 2x^{2} + 3x + C."),
    (r"answer = '2x^3 - 2x^2 + 3x + C'", r"answer = '2x^3 - 2x^2 + 3x + 2C'", "The pack states"),
    (r"answer = '2x^3 - 2x^2 + 3x + C'", r"answer = '12x - 4 + C'", "The pack states"),
    # A limit taken where the bottom is zero, on the wrong side, or by the wrong terms.
    (r"answer = '\frac{4}{3}'", r"answer = '0'", "The pack states 0 but check gives"),
    (r"answer = '-\infty'", r"answer = '\infty'", r"The pack states \infty but check gives -∞."),
    (r"answer = '-\infty'", r"answer = 'does not exist'", "but check gives -∞."),
    (r'answer = "3"', r'answer = "0"', "The pack states 0 but check gives 3."),
    # Vertex form with the wrong number, the wrong sign, or not in vertex form.
    (r"answer = '3(x + 2)^2 - 5'", r"answer = '3(x + 2)^2 + 7'", r"but check gives 3(x + 2)^2 - 5."),
    (r"answer = '3(x + 2)^2 - 5'", r"answer = '3(x - 2)^2 - 5'", "The pack states"),
    (r"answer = '3(x + 2)^2 - 5'", r"answer = '3x^2 + 12x + 7'", "The pack states"),
    (r"answer = '3(x + 2)^2 - 5'", r"answer = '3(x^2 + 4x) + 7'", "The pack states"),
    # A rule with like terms left, or another rule.
    (r"answer = '2n^2 + n + 1'", r"answer = '2n^2 + 2n - n + 1'", r"but check gives 2n^{2} + n + 1."),
    (r"answer = '2n^2 + n + 1'", r"answer = '7n - 3'", "The pack states"),
    # Turning points, asymptotes and a hole: one missing, or in the wrong place.
    (r"answer = '(1, 5), (3, 1)'", r"answer = '(1, 5)'", "but check gives (1, 5), (3, 1)."),
    (r"answer = '(1, 5), (3, 1)'", r"answer = '1, 3'", "The pack states"),
    (r"answer = 'x = 1, y = x + 4'", r"answer = 'x = 1'", "but check gives x = 1, y = x + 4."),
    (r"answer = 'x = 1, y = x + 4'", r"answer = 'x = 1, y = x + 3'", "The pack states"),
    (r"answer = '(3, 6)'", r"answer = '(3, 0)'", "The pack states (3, 0) but check gives (3, 6)."),
    # A difference quotient with h gone too soon, and factorials that were not cancelled.
    (r"answer = '2x + h - 4'", r"answer = '2x - 4'", "The pack states 2x - 4 but check gives h + 2x - 4."),
    (r"answer = 'n^2 + n'", r"answer = '\frac{(n + 1)!}{(n - 1)!}'", "but check gives n^{2} + n."),
    (r"answer = '\frac{n^2 - 3n}{2}'", r"answer = '\frac{n^2 - n}{2}'", "The pack states"),
])
def test_a_polynomial_answer_that_is_wrong_or_not_in_the_form_asked_is_not_confirmed(tmp_path, stated, wrong, message):
    body = POLYNOMIAL.read_text(encoding="utf-8")
    assert body.count(stated) == 1, stated
    done = checked(write(tmp_path, body.replace(stated, wrong)))
    assert done.returncode == 1 and message in done.stdout, done.stdout


@pytest.mark.data("standards:us-fl.best-math-2025")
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


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_form_built_by_hand_is_refused_when_it_is_not_the_polynomial_worked_out(tmp_path):
    # .as() hands a form back only once it is seen to come to the polynomial, so a check cannot state one that does not.
    body = POLYNOMIAL.read_text(encoding="utf-8")
    check = "check = 'P(given.a, given.b, given.c).vertexForm()'"
    assert body.count(check) == 1
    built = """check = 'P(given.a, given.b, given.c).as(Sum(Product(given.a, Power(Sum("x", given.b / (2 * given.a)), 2)), given.c))'"""
    done = checked(write(tmp_path, body.replace(check, built)))
    assert done.returncode == 1 and "  FAIL  vertex" in done.stdout, done.stdout
    assert "check could not be used. 3(x + 2)^{2} + 7 is not 3x^2 + 12x + 7 written another way: it comes to 3x^2 + 12x + 19." in done.stdout, done.stdout


FACTORING = Path(__file__).resolve().parent / "fixtures" / "factoring_pack.toml"


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_answer_checker_confirms_factoring_in_any_degree_and_in_several_letters_and_the_roots_it_gives(tmp_path):
    # What the terms share, squares, trinomials, cubes and grouping in several letters; a quartic and a sixth power
    # factored all the way; only the common factor; over the reals and over the complex numbers; and equations and an
    # inequality solved from the factoring, with a root of a root and every complex solution.
    done = checked(FACTORING)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "21 of 21 answers confirmed." in done.stdout and "look" not in done.stdout, done.stdout
    for line in ("  ok    shared   (the gap gives 5ab(3a - 2b))", "  ok    squares   (the gap gives (2x - 5y)^{2})", "  ok    trinomial   (the gap gives (x + 5y)(x - 3y))",
                 "  ok    cubes   (the gap gives (2x + 3y)^{3})", "  ok    quartic   (the gap gives (x^{2} - 4)(x^{2} - 9))", r"  ok    four   (the gap gives \sqrt{2}, \sqrt{5})",
                 "  ok    every   (the gap gives 2)"):
        assert line in done.stdout, (line, done.stdout)


@pytest.mark.data("standards:us-fl.best-math-2025")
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
    (r"answer = '(a + b + c)^2'", r"answer = '(a + b + c)(a + b + c)'", "but check gives (a + b + c)^{2}."),
    (r"answer = '(xy + 4ab)(xy - 4ab)'", r"answer = '(xy - 4ab)^2'", "The pack states"),
    # A quartic or a sixth power left with factors that still factor.
    (r"answer = '(x + 3)(x + 2)(x - 2)(x - 3)'", r"answer = '(x^2 - 4)(x^2 - 9)'", "but check gives (x - 2)(x + 2)(x + 3)(x - 3)."),
    (r"answer = '(x + 3)(x + 2)(x - 2)(x - 3)'", r"answer = '(x + 2)(x - 2)(x^2 - 9)'", "The pack states"),
    (r"answer = '(x + 1)(x - 1)(x^2 + 4)'", r"answer = '(x^2 - 1)(x^2 + 4)'", "but check gives (x - 1)(x + 1)(x^2 + 4)."),
    (r"answer = '(x + 1)(x - 1)(x^2 + 4)'", r"answer = '(x + 1)(x - 1)(x + 2)(x - 2)'", "The pack states"),
    (r"answer = '(x + 2)(x - 2)(x^2 + 2x + 4)(x^2 - 2x + 4)'", r"answer = '(x^3 - 8)(x^3 + 8)'", "but check gives (x - 2)(x + 2)(x^2 - 2x + 4)(x^2 + 2x + 4)."),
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
    (r"answer = '2, -1 + i\sqrt{3}, -1 - i\sqrt{3}'", r"answer = '2'", r"but check gives 2, -1 - i \sqrt{3}, -1 + i \sqrt{3}."),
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


@pytest.mark.data("standards:us-fl.best-math-2025")
@pytest.mark.parametrize("stated, other", [
    # Each of these says the same factoring another usual way: brackets in another order, terms turned round, a sign moved.
    (r"answer = '6xy(2x + 3y)'", r"answer = '6yx(3y + 2x)'"),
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


@pytest.mark.data("standards:us-fl.best-math-2025")
@pytest.mark.parametrize("check, other, message", [
    # A cubic that does not factor has complex roots that are not written with radicals: refused, with where to turn.
    ("check = 'P(1, 0, 0, -given.c).roots()'", "check = 'P(1, 0, -given.c, 1).complexRoots()'", "Cannot find these roots exactly: x^3 - 54x + 1 cannot be factored, and its roots are not written with roots here. zeros finds them as decimals: zeros(p, -10, 10)."),
    # Over the reals in two letters would put a root beside a letter.
    ("(given.p * x ^ 2 - given.q * y ^ 2).factored()", '(given.p * x ^ 2 - given.q * y ^ 2).factored("reals")',
     'factored("reals") takes a polynomial in one letter other than i, and this has x and y.'),
    ('(given.a * x ^ 3 - given.b * x).factored("gcf")', '(given.a * x ^ 3 - given.b * x).factored("all")', "Use gcf, common, reals or complex when choosing a factorization."),
])
def test_a_factoring_the_engine_cannot_write_is_refused_with_the_reason(tmp_path, check, other, message):
    body = FACTORING.read_text(encoding="utf-8")
    assert body.count(check) == 1, check
    done = checked(write(tmp_path, body.replace(check, other)))
    assert done.returncode == 1 and message in done.stdout, done.stdout


LETTERS = Path(__file__).resolve().parent / "fixtures" / "letters_pack.toml"


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_answer_checker_confirms_formulas_with_pi_a_root_or_a_greek_letter_beside_a_letter(tmp_path):
    # π and a root as the number in front of a letter, in a formula scaled, multiplied out, rearranged, put in lowest
    # terms and factored; a Greek letter and a letter with a number below it; a radius found from an area; and
    # x^4 + 9 over the reals, whose factors have a root beside the letter.
    done = checked(LETTERS)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "12 of 12 answers confirmed." in done.stdout and "look" not in done.stdout, done.stdout
    for line in (r"  ok    sphere   (the gap gives 4\pi r^3)", r"  ok    triangle   (the gap gives \frac{3\sqrt{3}}{2}s^2)", "  ok    square   (the gap gives x^{2} + 12)",
                 "  ok    value   (the gap gives -21)", "        keeps square = 9, product = -12", r"  ok    circle   (the gap gives \frac{C^2}{2\pi})",
                 r"  ok    sector   (the gap gives \frac{1}{2}r^2s)", r"  ok    cancel   (the gap gives \frac{3\pi}{2}r)", r"  ok    midpoint   (the gap gives x_2 = \frac{1}{2}M - x_1)"):
        assert line in done.stdout, (line, done.stdout)


@pytest.mark.data("standards:us-fl.best-math-2025")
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
    (r"answer = '\frac{1}{2}rs'", r"answer = '\frac{1}{2}r^2s'", r"but check gives \frac{rs}{2}."),
    (r"answer = '\frac{1}{2}rs'", r"answer = '\frac{1}{2}r\theta'", "The pack states"),
    (r"answer = '\frac{3r}{2}'", r"answer = '\frac{3\pi}{2}r'", r"The pack states \frac{3\pi}{2}r but check gives \frac{3}{2}r."),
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
    (r"answer = '(x^2 + \sqrt{6}x + 3)(x^2 - \sqrt{6}x + 3)'", r"answer = 'x^4 + 9'", r"but check gives (x^2 + \sqrt{6}x + 3)(x^2 - \sqrt{6}x + 3)."),
    (r"answer = '(x^2 + \sqrt{6}x + 3)(x^2 - \sqrt{6}x + 3)'", r"answer = '(x^2 + 3)^2'", "The pack states"),
    (r"answer = '(x^2 + \sqrt{6}x + 3)(x^2 - \sqrt{6}x + 3)'", r"answer = '(x^2 + 6x + 3)(x^2 - 6x + 3)'", "The pack states"),
])
def test_a_formula_with_pi_or_a_root_dropped_or_not_simplified_is_not_confirmed(tmp_path, stated, wrong, message):
    body = LETTERS.read_text(encoding="utf-8")
    assert body.count(stated) == 1, stated
    done = checked(write(tmp_path, body.replace(stated, wrong)))
    assert done.returncode == 1 and message in done.stdout, done.stdout


@pytest.mark.data("standards:us-fl.best-math-2025")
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


@pytest.mark.data("standards:us-fl.best-math-2025")
@pytest.mark.parametrize("check, other, message", [
    # π is the number PI and no letter, and a Greek letter's name takes its backslash.
    ('let r = C / (given.k * PI)', 'let r = C / (given.k * P("π"))', 'check could not be used. π is the number PI and not a letter: PI * P("r") ^ 2 is πr^2.'),
    ('let t = P("\\\\theta")\nkeep(', 'let t = P("theta")\nkeep(', r'A Greek letter is written with a backslash or as itself: P("\\theta").'),
    # Roots past a quadratic, and a vertex, are worked out in whole numbers and fractions, and say so when they meet π
    # beside a letter.
    ('check = \'(PI * P("r") ^ 2 - given.area).roots()[1]\'', 'check = \'(PI * P("r") ^ 3 - given.area).roots()[0]\'',
     r"check could not be used. Cannot find the roots of \pi r^3 - 50 here: past degree 2 that is worked out in whole "
     r"numbers and fractions, and this has a root or π beside a letter that its terms do not all hold."),
    ('check = \'(PI * P("r") ^ 2 - given.area).roots()[1]\'', 'check = \'(PI * P("r") ^ 2 - given.area).vertex()\'',
     r"Cannot find the vertex of \pi r^2 - 50 here: that is worked out in whole numbers and fractions, and this has a root or π beside a letter."),
])
def test_a_check_that_takes_pi_for_a_letter_or_asks_what_is_worked_in_whole_numbers_is_refused_with_the_reason(tmp_path, check, other, message):
    body = LETTERS.read_text(encoding="utf-8")
    assert body.count(check) == 1, check
    done = checked(write(tmp_path, body.replace(check, other)))
    assert done.returncode == 1 and message in done.stdout, done.stdout


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_given_of_0_in_front_of_a_letter_prints_a_term_that_is_not_there_and_is_reported(tmp_path):
    # {given.k}θ with k = 0 prints 0θ. The checker says which given it is and what to do.
    body = LETTERS.read_text(encoding="utf-8")
    assert body.count("a = 1\nk = 4\nt = -3") == 1 and body.count('answer = "-3"') == 1
    done = checked(write(tmp_path, body.replace("a = 1\nk = 4\nt = -3", "a = 1\nk = 0\nt = -3").replace('answer = "-3"', 'answer = "9"')))
    assert done.returncode == 1 and "  FAIL  value" in done.stdout, done.stdout
    assert ("{given.k} is written in front of a letter or a bracket, and it is 0, so it prints a term that is not there, such as 0x. "
            "Leave that term out of what is written, or use another number.") in done.stdout, done.stdout


FUNCTIONS = Path(__file__).resolve().parent / "fixtures" / "functions_pack.toml"


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_answer_checker_confirms_answers_that_are_not_polynomials(tmp_path):
    # A trigonometric expression simplified, a sine model, a polar equation, derivatives by the product and chain
    # rules, a limit, an exact area, an antiderivative by parts, a root of letters, a formula solved for a letter that
    # is squared, growth with the letter in the power and the time to double, an nth term and the sum of a geometric
    # sequence, |x| moved about, an inverse with a root, powers that are fractions, and an integral and a sum left as
    # they are written.
    done = checked(FUNCTIONS)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "21 of 21 answers confirmed." in done.stdout and "look" not in done.stdout, done.stdout
    for line in (r"  ok    identity   (the gap gives \tan x)", r"  ok    tide   (the gap gives d = 2\sin(\frac{\pi}{12}t) + 7)", r"  ok    polar   (the gap gives r = 8\cos(\theta))",
                 "  ok    product   (the gap gives 3x)", r"  ok    chain   (the gap gives 5\cos(4x))", r"  ok    limit   (the gap gives \frac{\sqrt{7}}{7})", "  ok    area   (the gap gives -1)",
                 r"  ok    parts   (the gap gives \frac{1}{2}x^{2}\sin x)", r"  ok    radical   (the gap gives 25x^{2}\sqrt{2x})", r"  ok    radius   (the gap gives r = \frac{V}{\pi h})",
                 r"  ok    growth   (the gap gives N = 800(\frac{1}{20})^{t})", "  ok    double   (the gap gives 20)", r"  ok    sequence   (the gap gives a_n = 4\cdot 5^{n})",
                 r"  ok    series   (the gap gives 3\cdot 2^{n - 1})", "  ok    vee   (the gap gives y = 5 - 2|x - 3|)", r"  ok    inverse   (the gap gives f^{-1}(x) = \sqrt{x} - 4)",
                 r"  ok    power   (the gap gives \sqrt[9]{x^5})", r"  ok    rootslope   (the gap gives 4\sqrt{x})", r"  ok    riemann   (the gap gives \int_{0}^{3} x^{3}\,dx)",
                 r"  ok    sigma   (the gap gives \sum_{i=1}^{n} (3i + 4))"):
        assert line in done.stdout, (line, done.stdout)


@pytest.mark.data("standards:us-fl.best-math-2025")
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


@pytest.mark.data("standards:us-fl.best-math-2025")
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


@pytest.mark.data("standards:us-fl.best-math-2025")
@pytest.mark.parametrize("check, other, message", [
    # What is past the engine is refused by name, and says what to do.
    ("(x * cos(x)).integral()", "cos(x ^ 2).integral()", "check could not be used. No elementary antiderivative in this class."),
    ("check = '(given.k / P(\"x\")).integral(given.a, given.b)'", "check = '(given.k / P(\"x\")).integral(-given.a, given.b)'",
     "check could not be used. The integration interval includes an excluded input."),
    ("check = '(given.k / P(\"x\")).integral(given.a, given.b)'", "check = '(given.k / P(\"x\")).integral(given.a, \"inf\")'",
     "This area has no value: it grows without end, so the integral diverges."),
    ("check = 'sigma(given.first * pow(given.ratio, P(\"k\")), \"k\", 0, P(\"n\") - 1)'", "check = 'sigma(given.first * pow(given.ratio, P(\"k\")), \"k\", 0, \"inf\")'",
     "check could not be used. An infinite geometric series needs a ratio of magnitude below one."),
    ("check = '(given.c * root(P(\"x\"))).derivative()'", "check = 'ln(P(\"x\") - given.c).at(given.c)'", "check could not be used. ln needs a positive real number"),
])
def test_a_check_that_asks_what_is_past_the_engine_is_refused_with_the_reason(tmp_path, check, other, message):
    body = FUNCTIONS.read_text(encoding="utf-8")
    assert body.count(check) == 1, check
    done = checked(write(tmp_path, body.replace(check, other)))
    assert done.returncode == 1 and message in done.stdout, done.stdout


ANSWERS = Path(__file__).resolve().parent / "fixtures" / "answers_pack.toml"


@pytest.mark.data("standards:us-fl.best-math-2025")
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


@pytest.mark.data("standards:us-fl.best-math-2025")
@pytest.mark.parametrize("stated, wrong, message", [
    # The same point with its numbers the other way round is another point.
    (r"answer = '\left(\frac{1}{2}, 4\right)'", r"answer = '\left(4, \frac{1}{2}\right)'", r"The pack states \left(4, \frac{1}{2}\right) but check gives (\frac{1}{2}, 4)."),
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


@pytest.mark.data("standards:us-fl.best-math-2025")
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


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_problem_can_give_a_set_of_data_as_one_list(tmp_path):
    pack = pack_file.load(ANSWERS)
    median = next(problem for problem in pack["problem"] if problem["id"] == "median")
    assert median["given"] == {"laps": [12, 31, 105, 8, 64]} and "{given.laps}" in median["text"]["en"]
    # Every value of the list is a number the problem states: one the list does not hold is still doubted.
    body = ANSWERS.read_text(encoding="utf-8")
    assert body.count("check = '''Data(given.laps).median()'''") == 1
    off = checked(write(tmp_path, body.replace("check = '''Data(given.laps).median()'''", "check = '''Data(given.laps).median() + 7 - 7'''")))
    assert off.returncode == 1 and re.search(r"^  look  median$\n^        check uses 7, which the problem does not state", off.stdout, re.M), off.stdout
    # A list is printed whole where its place is, so a problem that leaves it out is told.
    with pytest.raises(pack_file.PackError, match=r"given laps is not printed in its text in en"):
        pack_file.load(write(tmp_path, body.replace("Five runners took {given.laps} seconds.", "Five runners ran.")))


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_answer_checker_prints_what_a_check_kept(tmp_path):
    done = checked(Path(pack_file.__file__).resolve().parent.parent / "samples" / "trig-tree-shadow" / "pack.toml")
    assert done.returncode == 0 and "        keeps hyp_squared = 289, opp_squared = 64, difference = 225, adjacent = 15" in done.stdout, done.stdout


# ---------- faults the audit of 2026-12-05 found ----------

@pytest.mark.parametrize("change, message", [
    # A slip in a field's name used to drop the field without a word: the page then printed 25/2 for $12.50.
    (lambda s: s.replace('level = "practice"', 'level = "practice"\nshow_ass = "mixed"'),
     "Problem p1 has show_ass, which is not one of its fields, so it would be ignored. Did you mean show_as?"),
    (lambda s: s.replace('level = "practice"', 'level = "practice"\nunits = { en = "miles" }'), "Problem p1 has units.*Did you mean unit?"),
    (lambda s: s.replace('level = "practice"', 'level = "practice"\ncross_chek = "7"'), "Did you mean cross_check?"),
    (lambda s: s.replace('level = "practice"', 'level = "practice"\ntrapp = "7"'), "Did you mean trap?"),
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


BIG = GOOD.replace('check = "F(3, 5) + F(4, 5)"\n[problem.text]\nen = "Maya ran 3/5 of a mile and then 4/5 of a mile."\nes = "Maya corrió 3/5 de milla y luego 4/5."',
                   'check = "F(3, 5) + F(4, 5)"\n[problem.given]\nn = 12345678901234567\n[problem.text]\n'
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
    # Every number a check works with is exact, however large: the given and twice it keep all their digits.
    for check in ("F(given.n) * 2", "2 * given.n"):
        exact = checked(write(tmp_path, quoted.replace('check = "F(3, 5) + F(4, 5)"\n[problem.given]', f'check = "{check}"\n[problem.given]')))
        assert exact.returncode == 0 and "2 of 2 answers confirmed." in exact.stdout, exact.stdout


LABELS = Path(__file__).resolve().parent / "fixtures" / "labels_pack.toml"


@pytest.mark.data("standards:us-fl.best-math-2025")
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
                                                   r'number, write the number, or "\{\}" for the answer: a number written there is held to the answer and to the values the check kept\.'):
        pack_file.load(write(tmp_path, body.replace(old, 'key_figure = { shape = [[0, 0], ["{kept.around}", 0], ["{given.long}", "{given.wide}"], [0, "{given.wide}"]]')))


# ---------- a worked example worded like a problem, and number words in another language ----------

SEATS = '''
format_version = 2
standard = [{ code = "4.OA.A.2", from = "Synthetic Multiply Fixture", text = "Multiply to solve word problems." }]
langs = ["en"]

[example]
answer = "12"
check = "given.rows * given.seats"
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
check = "given.rows * given.seats"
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
format_version = 2
standard = [{ code = "4.NF.A.1", from = "Synthetic Bars Fixture", text = "Understand shaded fractions." }]
langs = ["en"]

[example]
answer = "3/4"
check = "F(figure.shaded)"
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
check = "F(figure.shaded)"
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
        .replace('check = "given.rows * given.seats"\n[example.given]\nrows = 3\nseats = 4\n', 'check = "3 * 4"\n')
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


MANGOES = HAITIAN_FL.replace('answer = "1 2/5"\ncheck = "F(3, 5) + F(4, 5)"', 'answer = "15"\ncheck = "3 * 5"') \
    .replace('ht = "Maya kouri 3/5 mil, apre sa 4/5 mil."', 'ht = "Gen twa bwat ak senk mango nan chak bwat. Konbyen mango ki genyen?"') \
    .replace('ht = ["3 senkyèm ak 4 senkyèm fè 7 senkyèm.", "7 senkyèm se {} mil."]', 'ht = ["Gen menm kantite mango nan chak bwat.", "Miltipliye yo: {} mango."]')
NUMBER_WORDS = '\n[number_words.ht]\ntwa = 3\nsenk = 5\n"ven senk" = 25\n'


@pytest.mark.data("standards:us-fl.best-math-2025")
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


@pytest.mark.data("standards:us-fl.best-math-2025")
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


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_number_words_are_for_a_language_the_kit_does_not_read_itself(tmp_path):
    with pytest.raises(pack_file.PackError, match="number_words is a table per language of the words for numbers"):
        pack_file.load(write(tmp_path, 'number_words = "twa"\n' + MANGOES))
    with pytest.raises(pack_file.PackError, match=r"The math engine reads number words in es itself\. \[number_words\] is for another language\."):
        pack_file.load(write(tmp_path, GOOD_FL + "\n[number_words.es]\ntres = 3\n"))


STATED = Path(__file__).resolve().parent / "fixtures" / "stated_pack.toml"


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_answer_checker_confirms_checks_written_the_plain_way_with_nothing_to_look_at_again(tmp_path):
    # A percent used as its decimal, the number in a shape's name, a number said in words or set in type, work in a
    # template, text with other spacing, the problem's own number in another form, an order, facts the kit looks
    # up, significant figures, a polynomial at an expression and the end of a range: none refused, none doubted.
    done = checked(STATED)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "21 of 21 answers confirmed." in done.stdout and "look" not in done.stdout and "FAIL" not in done.stdout, done.stdout
    for line in ("  ok    sale   (the gap gives $55.00)", "  ok    pentagon\n        takes as known: 180", "  ok    order   (the gap gives 0.5, 0.45, 0.405)",
                 "  ok    shifted   (the gap gives a^{2} + 3a + 1)", "  ok    coins", "  ok    ticket", "  ok    area", "  ok    stadium", "  ok    flour"):
        assert line in done.stdout, (line, done.stdout)
    # The only fact marked known in the whole pack is the 180 of an angle sum: the rest is stated or looked up.
    assert done.stdout.count("takes as known") == 1, done.stdout


FORMS = Path(__file__).resolve().parent / "fixtures" / "forms_pack.toml"
NUMBERS_ES = Path(__file__).resolve().parent / "fixtures" / "numbers_es_pack.toml"
NUMBERS_AR = Path(__file__).resolve().parent / "fixtures" / "numbers_ar_pack.toml"


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_answer_checker_confirms_answers_stated_the_way_the_key_is_to_print_them(tmp_path):
    # A fraction not in lowest terms built as written, the zero a rounded number ends in, commas at the thousands,
    # whole dollars, a fraction of a cent, euros, cents, a degree sign, two lists, a unit by count, line breaks and
    # a long decimal: each is confirmed as stated, and what a gap gives is named the same way.
    assert len(pack_file.load(FORMS)["problem"]) == 14
    done = checked(FORMS)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "15 of 15 answers confirmed." in done.stdout and "look" not in done.stdout and "FAIL" not in done.stdout, done.stdout
    for line in ("  ok    twelfths   (the gap gives 3/12)", "  ok    tenths", "  ok    rounded   (the gap gives 3.9)", "  ok    savings",
                 "  ok    bills   (the gap gives $30)", "  ok    ounce", "  ok    euros", "  ok    coins", "  ok    angle\n        takes as known: 180",
                 "  ok    lunch", "  ok    halves", "  ok    boat   (the gap gives 144)", "  ok    plans", "  ok    tiny"):
        assert line in done.stdout, (line, done.stdout)
    # The writing is checked: the same fraction in lowest terms is not the answer to "with denominator 12".
    text = FORMS.read_text(encoding="utf-8")
    done = checked(write(tmp_path, text.replace('answer = "9/12"', 'answer = "3/4"')))
    assert done.returncode == 1 and "FAIL  twelfths   (the gap gives 3/12)\n        The pack states 3/4 but check gives 9/12." in done.stdout, done.stdout
    # And a check that gives a plain number says nothing of how the stated fraction is written.
    assert text.count("Fraction(3, 4).over(given.bottom)") == 1
    done = checked(write(tmp_path, text.replace("Fraction(3, 4).over(given.bottom)", "3 / 4 * given.bottom / given.bottom")))
    assert done.returncode == 1, done.stdout
    assert "The pack states 9/12, which is not in lowest terms, and check gives the number 3/4: a number says nothing of how it is written." in done.stdout, done.stdout
    assert "Fraction(3, 4).over(12)" in done.stdout, done.stdout


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_answer_checker_reads_a_pack_whose_language_writes_its_numbers_another_way(tmp_path):
    # A decimal comma with a point at the thousands, and a language with its own digits: answer and given are
    # written the language's way, its text is read that way, and every answer is confirmed.
    for path, lines in ((NUMBERS_ES, ("  ok    pasos   (the gap gives 2.505)", "  ok    precio\n        keeps total = 3.75", "  ok    mitades", "  ok    recta")),
                        (NUMBERS_AR, ("  ok    seats   (the gap gives ٧)", "  ok    apples", "  ok    half   (the gap gives ٣٠)", "  ok    pupils"))):
        assert len(pack_file.load(path)["problem"]) == 4
        done = checked(path)
        assert done.returncode == 0, done.stdout + done.stderr
        assert "5 of 5 answers confirmed." in done.stdout and "look" not in done.stdout and "FAIL" not in done.stdout, done.stdout
        for line in lines:
            assert line in done.stdout, (line, done.stdout)
    # A wrong answer is still caught, read the language's way. The pack's answer is named as the pack writes it.
    text = NUMBERS_ES.read_text(encoding="utf-8")
    assert text.count('answer = "12.500"') == 1
    done = checked(write(tmp_path, text.replace('answer = "12.500"', 'answer = "12.505"')))
    assert done.returncode == 1 and "FAIL  pasos   (the gap gives 2.505)\n        The pack states 12.505 but check gives 12500." in done.stdout, done.stdout
    arabic = NUMBERS_AR.read_text(encoding="utf-8")
    assert arabic.count('answer = "١٢"') == 1
    done = checked(write(tmp_path, arabic.replace('answer = "١٢"', 'answer = "١٣"')))
    assert done.returncode == 1 and "FAIL  seats   (the gap gives ٧)\n        The pack states ١٣ but check gives 12." in done.stdout, done.stdout
    # Without the table the same answers are not what the checks give, 12.500 is twelve and a half, and the pack
    # is told how to say that its language writes them so. This is the last thing this test asks.
    assert text.count('[numbers.es]\ndecimal = ","\n') == 1
    done = checked(write(tmp_path, text.replace('[numbers.es]\ndecimal = ","\n', "")))
    how = "If that is how the pack's language writes its numbers, the pack says so and they are read that way: [numbers.es] with decimal = \",\"."
    assert done.returncode == 1 and "The pack states 12.500 but check gives 12500. " + how in done.stdout, done.stdout
    assert "given.litros is 2,5, which check cannot read as a number. " + how in done.stdout, done.stdout


UNIT = GOOD + "[problem.unit]\n"


@pytest.mark.parametrize("unit", [
    'en = "miles"\nes = "millas"\n',
    'en = { one = "mile", other = "miles" }\nes = { one = "milla", other = "millas" }\n',
    'en = { one = "mile", other = "miles", fraction = "of a mile" }\nes = "millas"\n',
    'en = { zero = "miles", one = "mile", two = "miles", few = "miles", many = "miles", other = "miles" }\nes = "millas"\n',
])
def test_a_unit_is_a_word_in_each_language_or_a_word_for_each_count(tmp_path, unit):
    assert pack_file.load(write(tmp_path, UNIT + unit))["problem"][0]["unit"]["es"]


@pytest.mark.parametrize("unit, message", [
    ('en = { one = "mile" }\nes = "millas"\n', r'Problem p1: the unit in en needs other, the word for a count none of its other words is for: \{ one = "hour", other = "hours" \}\.'),
    ('en = { one = "mile", lots = "miles", other = "miles" }\nes = "millas"\n', r"Problem p1: the unit in en has lots\. A unit's words go by zero, one, two, few, many, other or fraction\."),
    ('en = { one = "mile", other = 2 }\nes = "millas"\n', r'Problem p1: unit gives the unit in each language, as en = "miles", or with a word for one and a word for any other count'),
    ('en = { }\nes = "millas"\n', r"Problem p1: unit gives the unit in each language"),
    ('en = ["mile", "miles"]\nes = "millas"\n', r"Problem p1: unit gives the unit in each language"),
    ('en = { one = "mile", other = " " }\nes = "millas"\n', r"Problem p1: unit gives the unit in each language"),
])
def test_a_unit_by_count_that_cannot_be_used_is_refused_with_a_reason(tmp_path, unit, message):
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, UNIT + unit))


@pytest.mark.parametrize("table", [
    '[numbers.es]\ndecimal = ","\n',
    '[numbers.es]\ndecimal = ","\nthousands = " "\n',
    '[numbers.es]\ndecimal = ","\nthousands = ""\n',
    '[numbers.en]\nthousands = "\'"\n',
    '[numbers.es]\ndecimal = "٫"\nthousands = "٬"\ndigits = "٠١٢٣٤٥٦٧٨٩"\n',
    '[numbers.es]\ndigits = "०१२३४५६७८९"\n',
])
def test_a_pack_says_how_a_language_writes_its_numbers(tmp_path, table):
    assert pack_file.load(write(tmp_path, GOOD.replace("\n[example]", "\n" + table + "\n[example]", 1)))["numbers"]


@pytest.mark.data("standards:us-fl.best-math-2025")
@pytest.mark.parametrize("table, message", [
    ('numbers = ","\n', r'numbers is a table per language of how it writes a number, where that is not 1,234\.5: \[numbers\.es\] with decimal = ","\.'),
    ('[numbers.fr]\ndecimal = ","\n', r"\[numbers\.fr\] is for a language this pack is not in\. langs is en, es\."),
    ('[numbers]\nes = ","\n', r'\[numbers\.es\] says how the language writes a number: decimal = ",", thousands = "\." and, where its digits are not 0 to 9, digits = "٠١٢٣٤٥٦٧٨٩"\.'),
    ('[numbers.es]\ncomma = true\n', r"\[numbers\.es\] has comma\. It takes decimal, thousands and digits\."),
    ('[numbers.es]\ndecimal = ";"\n', r'\[numbers\.es\] decimal is the mark before the decimal places: "\.", "," or "٫"\.'),
    ('[numbers.es]\ndecimal = ","\nthousands = "x"\n', r"\[numbers\.es\] thousands is the mark at the thousands"),
    ('[numbers.es]\ndecimal = ","\nthousands = ","\n', r"\[numbers\.es\] uses ',' for the decimal mark and for the thousands\. Give thousands another mark, or \"\" for none\."),
    ('[numbers.es]\nthousands = "."\n', r"\[numbers\.es\] uses '\.' for the decimal mark and for the thousands"),
    ('[numbers.es]\ndigits = "٠١٢٣٤٥٦٧٨"\n', r"\[numbers\.es\] digits is the language's ten digits in order, from zero to nine"),
    ('[numbers.es]\ndigits = "١٠٢٣٤٥٦٧٨٩"\n', r"\[numbers\.es\] digits is the language's ten digits in order"),
    ('[numbers.es]\ndigits = "abcdefghij"\n', r"\[numbers\.es\] digits is the language's ten digits in order"),
    ('[numbers.es]\ndigits = 10\n', r"\[numbers\.es\] digits is the language's ten digits in order"),
])
def test_a_way_of_writing_numbers_that_cannot_be_read_is_refused_with_a_reason(tmp_path, table, message):
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, GOOD_FL.replace("\n[example]", "\n" + table + "\n[example]", 1)))


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_pack_says_which_way_a_language_is_written_when_the_kit_does_not_know(tmp_path):
    assert pack_file.load(write(tmp_path, HAITIAN_FL.replace('[words.ht]\n', '[words.ht]\ndirection = "ltr"\n')))["words"]["ht"]["direction"] == "ltr"
    assert pack_file.load(write(tmp_path, HAITIAN_FL.replace('[words.ht]\n', '[words.ht]\ndirection = "rtl"\n')))["words"]["ht"]["direction"] == "rtl"
    with pytest.raises(pack_file.PackError, match=r'\[words\.ht\] direction is "rtl" for a language written from right to left, or "ltr"\.'):
        pack_file.load(write(tmp_path, HAITIAN_FL.replace('[words.ht]\n', '[words.ht]\ndirection = "right"\n')))
    # The Arabic fixture says nothing of it: the kit knows which way Arabic runs.
    assert "direction" not in pack_file.load(NUMBERS_AR)["words"]["ar"]


def test_a_label_written_as_math_is_measured_as_it_is_drawn(tmp_path):
    shape = '[problem.figure]\nshape = [[0, 0], [5, 0], [5, 3], [0, 3]]\nsides = ["{}", "x + 2", "", ""]\n'
    # x^{2} + 5x + 6 is 14 characters typed and 11 drawn, and \\sqrt{3}/2 is 10 typed and 4 drawn.
    for label in ("x^{2} + 5x + 6", "\\\\sqrt{3}/2 cm", "\\\\frac{1}{2} \\\\pi r^{2}", "\\\\(x^{2}\\\\) cm"):
        assert pack_file.load(write(tmp_path, GOOD + shape.replace("{}", label)))["problem"][0]["figure"]["sides"][0]
    for label in ("x^{2} + 5x + 600", "thirteen long", "\\\\sqrt{3}/2 of a mile"):
        with pytest.raises(pack_file.PackError, match=r'is a label of at most 12 characters, such as "6 cm" or "\?"\.'):
            pack_file.load(write(tmp_path, GOOD + shape.replace("{}", label)))


# ---------- more than one answer to a problem ----------

SEVERAL = Path(__file__).resolve().parent / "fixtures" / "several_pack.toml"
SEVERAL_ES = Path(__file__).resolve().parent / "fixtures" / "several_es_pack.toml"
ONE = only_english(GOOD)


def answering(lines, body=GOOD, answer='answer = "1 2/5"\n'):
    """GOOD with more lines under its problem's answer, or with that answer written another way."""
    assert body.count('answer = "1 2/5"\n') == 1
    return body.replace('answer = "1 2/5"\n', answer + lines)


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_answer_checker_confirms_a_pack_whose_problems_have_more_than_one_answer(tmp_path):
    # Two worked examples, the first solved two ways. Choices with a letter each, and a problem that takes every
    # choice that fits. Two known mistakes on one problem. An answer with an explanation to read, one that varies,
    # one that is about right, a problem in three parts and a list answer printed thing by thing.
    pack = pack_file.load(SEVERAL)
    assert len(pack["example"]) == 2 and len(pack["example"][0]["method"]) == 2 and len(pack["problem"]) == 7
    done = checked(SEVERAL)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "10 of 10 answers confirmed. 1 open problem has no answer to check" in done.stdout and "FAIL" not in done.stdout, done.stdout
    for line in ("  ok    example\n        keeps tens = 150, ones = 60, double = 30, half = 7", "  ok    example2", "  ok    greatest   (the gap gives 5/12; 7/10)",
                 "  ok    multiples   (the gap gives 18, 26, 42, 54, 64)", "  ok    seats   (the gap gives 13)", "  ok    between", "  ok    cans   (the gap gives 700)",
                 "  ok    garden.a   (the gap gives 13)", "  ok    garden.b\n        keeps area = 40", "  open  garden.c", "  ok    split   (the gap gives 12, 12)"):
        assert line in done.stdout, (line, done.stdout)
    text = SEVERAL.read_text(encoding="utf-8")

    def changed(old, new):
        assert text.count(old) == 1, old
        return checked(write(tmp_path, text.replace(old, new)))
    # One part that is wrong fails alone.
    done = changed('answer = "40"', 'answer = "41"')
    assert done.returncode == 1 and "FAIL  garden.b\n        The pack states 41 but check gives 40." in done.stdout and "  ok    garden.a" in done.stdout, done.stdout
    # A choice that is not the answer, an answer further off than within allows, and a wrong answer the check takes.
    done = changed('choices = ["5/12", "3/4", "7/10", "2/3"]', 'choices = ["5/12", "4/5", "7/10", "2/3"]')
    assert done.returncode == 1 and "None of the choices is the answer, 3/4." in done.stdout, done.stdout
    done = changed('within = "50"', 'within = "10"')
    assert done.returncode == 1 and "The pack states about 900, and takes 890 to 910, but check gives 885." in done.stdout, done.stdout
    done = changed('wrong = ["2/5", "3/5", "7/10", "1/5"]', 'wrong = ["2/5", "9/20", "7/10", "1/5"]')
    assert done.returncode == 1 and "check takes 9/20, which the pack lists as wrong. It has to refuse every answer that is not right." in done.stdout, done.stdout
    # Two mistakes that lead to one answer could not be told apart on the key: the second trap picks by twice the
    # bottom number, which picks what the first trap picks.
    done = changed('map(fractions, "f", f.top)', 'map(fractions, "f", f.bottom * 2)')
    assert done.returncode == 1 and "FAIL  greatest" in done.stdout, done.stdout
    assert "trap 1 and trap 2 both give 5/12, so the key could not tell the two mistakes apart." in done.stdout, done.stdout


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_answer_checker_confirms_answers_that_are_words_in_each_language_of_the_pack(tmp_path):
    # A day of the week, even or odd and yes or no: stated in English and in Spanish, and worked out in each.
    assert len(pack_file.load(SEVERAL_ES)["problem"]) == 4
    done = checked(SEVERAL_ES)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "5 of 5 answers confirmed." in done.stdout and "FAIL" not in done.stdout, done.stdout
    for line in ("  ok    example\n        takes as known: 7", "  ok    day   (the gap gives Thursday / jueves)\n        keeps left = 4", "  ok    parity", "  ok    greater",
                 "  ok    pencils   (the gap gives 15)"):
        assert line in done.stdout, (line, done.stdout)
    text = SEVERAL_ES.read_text(encoding="utf-8")
    done = checked(write(tmp_path, text.replace('answer = { en = "Friday", es = "viernes" }', 'answer = { en = "Friday", es = "jueves" }')))
    assert done.returncode == 1 and "In es: The pack states jueves but check gives viernes." in done.stdout, done.stdout
    done = checked(write(tmp_path, text.replace('es = ["par", "impar"]', 'es = ["impar", "par"]')))
    assert done.returncode == 1 and "The answer is choice B in en and A in es. Give the choices in the same order in each language" in done.stdout, done.stdout


TRAPS = ('[[problem.trap]]\ngives = "F(3 + 4, 5 + 5)"\nmistake = { en = "adds the bottoms too", es = "suma también los denominadores" }\n'
         '[[problem.trap]]\ngives = "F(3 * 4, 5 * 5)"\nmistake = { en = "multiplies", es = "multiplica" }\n')


def test_each_known_mistake_of_a_problem_has_a_table_of_its_own(tmp_path):
    traps = pack_file.load(write(tmp_path, GOOD + TRAPS))["problem"][0]["trap"]
    assert [trap["gives"] for trap in traps] == ["F(3 + 4, 5 + 5)", "F(3 * 4, 5 * 5)"]
    assert traps[1]["mistake"] == {"en": "multiplies", "es": "multiplica"}
    # A pack aimed at a gap counts a problem with trap tables as one that catches it.
    body = pack_of(("practice", "direct", TRAP), ("stretch", "missing", None), ("challenge", "always", None))
    assert body.count("[[problem]]") == 3
    tables = '[[problem.trap]]\ngives = "F(3 + 4, 5 + 5)"\nmistake = { en = "adds the bottoms too" }\n'
    assert pack_file.load(write(tmp_path, body + tables))


@pytest.mark.parametrize("old, new, message", [
    ('gives = "F(3 * 4, 5 * 5)"\n', '', r"Problem p1, trap 2 has no gives: the code that works out what this mistake leads to"),
    (', es = "multiplica"', '', r"Problem p1, trap 2 needs mistake in es: a few words that say what the mistake is"),
    ('mistake = { en = "multiplies"', 'why = "x"\nmistake = { en = "multiplies"', r"Problem p1, trap 2.*why"),
    ('"multiplies"', '"' + "multiplies " * 12 + '"', r"Problem p1, trap 2: mistake in en is a few words, at most 120 characters\."),
    ('gives = "F(3 * 4, 5 * 5)"', 'gives = 12', r"Problem p1, trap 2 has no gives"),
])
def test_a_table_for_a_known_mistake_that_is_not_whole_is_refused_with_a_reason(tmp_path, old, new, message):
    assert TRAPS.count(old) == 1
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, GOOD + TRAPS.replace(old, new)))


def test_a_problem_has_at_most_four_known_mistakes_and_a_trap_is_code_or_tables(tmp_path):
    with pytest.raises(pack_file.PackError, match=r"For several known mistakes it is one to four \[\[problem\.trap\]\] tables, each with gives"):
        pack_file.load(write(tmp_path, GOOD + TRAPS * 3))
    with pytest.raises(pack_file.PackError, match=r"Problem p1: trap is code that works out the answer the gap gives"):
        pack_file.load(write(tmp_path, answering("trap = 7\n")))


def test_a_sheet_with_a_grid_can_give_answers_to_choose_from(tmp_path):
    assert pack_file.load(write(tmp_path, answering('choices = ["1 2/5", "7/10", "2/5"]\n')))["problem"][0]["choices"] == ["1 2/5", "7/10", "2/5"]
    assert pack_file.load(write(tmp_path, answering('choices = [1, 2, 3]\n')))["problem"][0]["choices"] == ["1", "2", "3"]   # a whole number is read as it is written
    words = answering('choices = { en = ["even", "odd"], es = ["par", "impar"] }\n', answer='answer = { en = "odd", es = "impar" }\n')
    assert pack_file.load(write(tmp_path, words))["problem"][0]["choices"]["es"] == ["par", "impar"]


@pytest.mark.parametrize("lines, answer, message", [
    ('choices = ["1 2/5"]\n', None, r"Problem p1: choices is two to six answers to choose from, each in quotes or a whole number"),
    ('choices = ["a", "b", "c", "d", "e", "f", "g"]\n', None, r"Problem p1: choices is two to six answers to choose from"),
    ('choices = "1 2/5"\n', None, r"Problem p1: choices is two to six answers to choose from"),
    ('choices = ["1 2/5", "7/10", "1 2/5"]\n', None, r"Problem p1: two of its choices are the same\. Each choice is a different answer\."),
    ('choices = ["1 2/5", "7/10"]\nwithin = "1"\n', None, r"Problem p1: choices are answers of which one is right, so they do not go with varies or within\."),
    ('choices = [1.5, 2]\n', None, r'Problem p1: write the choice 1\.5 in quotes, "1\.5", so it is read exactly\.'),
    ('choices = { en = ["even", "odd"], es = ["par", "impar"] }\n', None, r"Choices in each language go with an answer in each language"),
    ('choices = { en = ["even", "odd"] }\n', 'answer = { en = "odd", es = "impar" }\n', r"there is a list for each of the pack's languages"),
    ('choices = { en = ["even", "odd"], es = ["par", "impar", "otro"] }\n', 'answer = { en = "odd", es = "impar" }\n',
     r"Problem p1: its choices are the same number of answers in each language, in the same order, so that one letter is the answer in both\."),
])
def test_choices_that_are_not_a_few_different_answers_are_refused_with_a_reason(tmp_path, lines, answer, message):
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, answering(lines, answer=answer or 'answer = "1 2/5"\n')))


def test_an_open_problem_takes_no_choices_and_nothing_else_that_goes_with_an_answer(tmp_path):
    with pytest.raises(pack_file.PackError, match=r"Problem p2 is open, so it has no answer to choose: take out choices\."):
        pack_file.load(write(tmp_path, GOOD + OPEN.replace("open = true\n", 'open = true\nchoices = ["yes", "no"]\n')))
    for lines in ('varies = true\n', 'wrong = ["1/2"]\n', 'within = "1"\n'):
        with pytest.raises(pack_file.PackError, match=rf"Problem p2 is open, so it has no answer for a program to work out: take out {lines.split(' ')[0]}\."):
            pack_file.load(write(tmp_path, GOOD + OPEN.replace("open = true\n", "open = true\n" + lines)))


def test_an_answer_that_is_a_word_is_given_in_each_language(tmp_path):
    pack = pack_file.load(write(tmp_path, answering("", answer='answer = { en = "odd", es = "impar" }\n')))
    assert pack["problem"][0]["answer"] == {"en": "odd", "es": "impar"}
    assert pack_file.load(write(tmp_path, answering('show_as = "text"\n', answer='answer = { en = "odd", es = "impar" }\n')))


@pytest.mark.parametrize("answer, lines, message", [
    ('answer = { en = "odd" }\n', '', r'Problem p1: an answer given in each language has one for each of the pack\'s languages, as answer = \{ en = "Friday", es = "viernes" \}\. '
                                      r'Its check is handed language, the one being checked'),
    ('answer = { en = "odd", es = "impar", fr = "impair" }\n', '', r"an answer given in each language has one for each of the pack's languages"),
    ('answer = { en = "7", es = "7" }\n', '', r"Problem p1: its answer is a number in each language\. A number is stated once, and \[numbers\.<code>\] says how a language writes its numbers"),
    ('answer = { en = "odd", es = "impar" }\n', 'show_as = "math"\n', r'Problem p1: an answer given in each language is words, so it is shown as text: take out show_as'),
    ('answer = { en = "odd", es = "impar" }\n', 'within = "1"\n', r"Problem p1: within goes with an answer that is a number, and an answer in each language is words\."),
    ('answer = { en = "odd", es = "impar" }\n', 'varies = true\nwrong = ["even"]\n', r"Problem p1: where answers vary, the answer is one example, stated once and not in each language\."),
    ('answer = 1.4\n', '', r'Problem p1: write the answer in quotes, "1\.4", so it is read exactly\.'),
    ('answer = ["odd"]\n', '', r'Problem p1: answer is what the key prints, in quotes or a whole number: answer = "3/4"\. Words can be given in each language'),
])
def test_an_answer_in_each_language_that_is_not_words_in_every_one_is_refused_with_a_reason(tmp_path, answer, lines, message):
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, answering(lines, answer=answer)))


STARTS = (GOOD.replace('en = "Maya ran 3/5 of a mile and then 4/5 of a mile."', 'en = "On {given.start} Maya ran 3/5 of a mile and then 4/5 of a mile."')
          .replace('es = "Maya corrió 3/5 de milla y luego 4/5."', 'es = "El {given.start} Maya corrió 3/5 de milla y luego 4/5."')
          + '[problem.given]\nstart = { en = "Monday", es = "lunes" }\n')


def test_a_word_that_differs_by_language_is_given_in_each(tmp_path):
    assert pack_file.load(write(tmp_path, STARTS))["problem"][0]["given"]["start"] == {"en": "Monday", "es": "lunes"}


@pytest.mark.parametrize("old, new, message", [
    ('start = { en = "Monday", es = "lunes" }', 'start = { en = "Monday" }',
     r'Problem p1: a given that differs by language is a word in each of the pack\'s languages and no other, as start = \{ en = "Monday", es = "lunes" \}\.'),
    ('start = { en = "Monday", es = "lunes" }', 'start = { en = "Monday", es = "lunes", fr = "lundi" }', r"a given that differs by language is a word in each of the pack's languages and no other"),
    ('start = { en = "Monday", es = "lunes" }', 'start = { en = "Monday", es = 2 }', r"a given that differs by language is a word in each of the pack's languages"),
    ('start = { en = "Monday", es = "lunes" }', 'start = { en = "2.5", es = "2,5" }',
     r"Problem p1: its given start is a number in each language\. A number is given once: \[numbers\.<code>\] says how a language writes it"),
    ('start = { en = "Monday", es = "lunes" }', 'start = { en = "Monday", es = "" }', r"Problem p1: given is the numbers the problem gives"),
    ('es = "El {given.start} Maya corrió', 'es = "Maya corrió', r"Problem p1: its given start is not printed in its text in es, nor in its picture\."),
    ('[problem.given]', '[problem.figure]\nshape = [[0, 0], [5, 0], [5, 3], [0, 3]]\nsides = ["{given.start}", "", "", ""]\n[problem.given]',
     r"its figure writes \{given\.start\}, a word given in each language\. A picture is the same in every language"),
])
def test_a_given_in_each_language_that_is_not_a_word_in_every_one_is_refused_with_a_reason(tmp_path, old, new, message):
    assert STARTS.count(old) == 1, old
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, STARTS.replace(old, new)))


def test_a_unit_is_given_in_every_language_of_the_pack_or_in_none(tmp_path):
    with pytest.raises(pack_file.PackError, match=r"Problem p1: its unit is given in en and not in es, so the answer would print with its unit in one language and "
                                                  r"without it in the other\. Give the unit in each of the pack's languages\."):
        pack_file.load(write(tmp_path, GOOD + '[problem.unit]\nen = "miles"\n'))
    assert pack_file.load(write(tmp_path, GOOD + '[problem.unit]\nen = "miles"\nes = "millas"\n'))


def test_a_problem_whose_answers_vary_gives_one_and_lists_some_that_are_wrong(tmp_path):
    problem = pack_file.load(write(tmp_path, answering('varies = true\nwrong = ["1/2", 3]\n')))["problem"][0]
    assert problem["varies"] is True and problem["wrong"] == ["1/2", "3"]   # a whole number is read as it is written


@pytest.mark.parametrize("lines, message", [
    ('varies = "yes"\n', r"Problem p1: varies is true where the problem has many right answers, and is left out otherwise\."),
    ('varies = true\n', r'Problem p1: where answers vary \(varies = true\), answer is one right answer, for example, and wrong lists one to six answers that are not right'),
    ('varies = true\nwrong = []\n', r"wrong lists one to six answers that are not right"),
    ('varies = true\nwrong = ["1", "2", "3", "4", "5", "6", "7"]\n', r"wrong lists one to six answers that are not right"),
    ('varies = true\nwrong = [1.5]\n', r"wrong lists one to six answers that are not right, each in quotes or a whole number"),
    ('wrong = ["1/2"]\n', r"Problem p1: wrong lists answers that are not right for a problem whose answers vary \(varies = true\)\."),
    ('varies = true\nwrong = ["1/2"]\nwithin = "1"\n', r"Problem p1: within is for one answer that is about right, and varies for many right answers\. Use one\."),
])
def test_answers_that_vary_without_a_wrong_answer_to_refuse_are_refused_with_a_reason(tmp_path, lines, message):
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, answering(lines)))


def test_an_answer_that_is_about_right_says_how_far_off_it_may_be(tmp_path):
    assert pack_file.load(write(tmp_path, answering('within = "0.5"\n')))["problem"][0]["within"] == "0.5"
    each = answering('within = ["0.5", "5"]\n').replace('answer = "1 2/5"', 'answer = "3.5, 50"')
    assert pack_file.load(write(tmp_path, each))["problem"][0]["within"] == ["0.5", "5"]


@pytest.mark.parametrize("lines, message", [
    ('within = 0.5\n', r'Problem p1: within is how far from the stated answer an answer may be and still be taken, a number above 0 in quotes: within = "0\.5"\.'),
    ('within = "0"\n', r"Problem p1: within is how far from the stated answer an answer may be"),
    ('within = "-1"\n', r"Problem p1: within is how far from the stated answer an answer may be"),
    ('within = "near"\n', r"Problem p1: within is how far from the stated answer an answer may be"),
    ('within = []\n', r"Problem p1: within is how far from the stated answer an answer may be"),
    ('show_as = "text"\nwithin = "1"\n', r"Problem p1: within goes with an answer that is a number, and this one is shown as text\."),
    ('within = ["1", "2"]\n', r"Problem p1: within has 2 numbers and the answer states 1\. Give one for all, or one for each\."),
])
def test_a_distance_that_is_not_a_number_above_zero_is_refused_with_a_reason(tmp_path, lines, message):
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, answering(lines)))


PARTS = ONE[:ONE.index("[[problem]]")] + '''[[problem]]
id = "garden"
level = "practice"
form = "direct"
[problem.given]
long = 8
wide = 5
[problem.text]
en = "A garden is {given.long} m long and {given.wide} m wide."
[[problem.part]]
answer = "26"
check = "2 * (given.long + given.wide)"
trap = "given.long + given.wide"
[problem.part.text]
en = "How long is its fence?"
[[problem.part]]
answer = "40"
check = "given.long * given.wide"
[problem.part.text]
en = "What is its area?"
[[problem.part]]
open = true
[problem.part.text]
en = "Which is more? Explain."
[problem.part.look_for]
en = ["Says they measure different things."]
[problem.hints]
en = ["A.", "B.", "C."]
[problem.solution]
en = ["The fence is {answer.a} m.", "The area is {answer.b} square metres."]
[problem.work]
en = "Label each part."
'''


def test_a_problem_can_ask_its_question_in_parts_each_with_an_answer_of_its_own(tmp_path):
    problem = pack_file.load(write(tmp_path, PARTS))["problem"][0]
    assert [part.get("answer") for part in problem["part"]] == ["26", "40", None]
    assert "answer" not in problem and problem["part"][0]["trap"] == "given.long + given.wide"
    # The key's picture can hold the answer of a part, as a number where the picture wants one.
    table = PARTS.replace('form = "direct"\n', 'form = "direct"\nkey_figure = { table = [["fence", "{answer.a}"], ["area", "{answer.b}"]] }\n')
    assert pack_file.load(write(tmp_path, table))["problem"][0]["key_figure"]["table"][1] == ["area", "{answer.b}"]
    assert pack_file._answers_for(problem) == {"a": "26", "b": "40"}
    assert pack_file._answer_in({"table": [["fence", "{answer.a}"], ["area", "{answer.b}"]]}, None, {"a": "26", "b": "40"}) == {"table": [["fence", 26], ["area", 40]]}


@pytest.mark.parametrize("old, new, message", [
    ('form = "direct"\n', 'form = "direct"\nopen = true\n',
     r"Problem garden is open and has parts\. Leave open out of the problem, and say open = true in each part that has no answer for a program to work out\."),
    ('form = "direct"\n', 'form = "direct"\nanswer = "26"\ncheck = "26"\n',
     r"Problem garden has parts, and each part has an answer and a check of its own: move answer, check into the parts, as \[\[problem\.part\]\] tables\."),
    ('[problem.part.text]\nen = "What is its area?"\n', '', r"Problem garden, part \(b\) has no text in en: what this part asks\."),
    ('open = true\n', 'open = true\nanswer = "5"\n', r"Problem garden, part \(c\) is open, so it has no answer for a program to work out: take out answer\. The key prints its look_for lines instead\."),
    ('answer = "40"\ncheck = "given.long * given.wide"\n', 'answer = "40"\n',
     r"Problem garden, part \(b\) has no check\. A part with no answer for a program to work out says open = true\."),
    ('answer = "40"\n', 'answer = "40"\nshow_as = "sum"\n', r"Problem garden, part \(b\) has show_as 'sum'\. Use one of: "),
    ('answer = "40"\n', 'answer = "40"\nhints = "x"\n', r"Problem garden, part \(b\).*hints"),
    ('[problem.part.look_for]\nen = ["Says they measure different things."]\n', '', r"Problem garden, part \(c\).*look_for"),
    ('"The area is {answer.b} square metres."', '"The area is 40 square metres."',
     r"Problem garden: the solution in en states the answer of each part, and it does not state that of \(b\)\. Write \{answer\.b\} where the answer of part \(b\) goes"),
    ('"The area is {answer.b} square metres."', '"The area is {answer.b}, so {}."',
     r"Problem garden: its solution in en has \{\}, the one answer of a problem, and this one has an answer for each part\. Write \{answer\.a\} for part \(a\), and so on\."),
    ('en = ["A.", "B.", "C."]', 'en = ["A.", "Is it {answer.a}?", "C."]',
     r"Problem garden: its hints writes \{answer\.a\}\. An answer is printed on the key only: in the steps of the solution and in key_figure\."),
    ('"The fence is {answer.a} m."', '"The fence is {answer.a} m, not {answer.d}."', r"writes \{answer\.d\}, the answer of part \(d\), and it has no part \(d\) with an answer\."),
    ('"The fence is {answer.a} m."', '"The fence is {answer.a} m, and {answer.c}."', r"writes \{answer\.c\}, the answer of part \(c\), and it has no part \(c\) with an answer\."),
    ('"The fence is {answer.a} m."', '"The fence is {answer.a} m, or {answer.1}."', r"writes \{answer\.1\}, and this problem has an answer for each part: write \{answer\.a\} for part \(a\), and so on\."),
    ('form = "direct"\n', 'form = "direct"\nkey_figure = { table = [["fence", "{}"]] }\n',
     r"Problem garden, key_figure: \{\} is the one answer of a problem, and this one has an answer for each part\. Write \{answer\.a\} where the answer of part \(a\) goes"),
    ('id = "garden"', 'id = "garden.1"', r'Problem 1: id is a short name in quotes with no point in it, such as "p1"\. A point sets off the letter of a part: p1\.a\.'),
])
def test_parts_that_are_not_each_whole_are_refused_with_a_reason(tmp_path, old, new, message):
    assert PARTS.count(old) == 1, old
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, PARTS.replace(old, new)))


def test_a_problem_has_two_to_eight_parts_and_a_young_sheet_has_none(tmp_path):
    one = PARTS[:PARTS.index('[[problem.part]]\nanswer = "40"')] + PARTS[PARTS.index("[problem.hints]"):]
    with pytest.raises(pack_file.PackError, match=r"Problem garden: part is two to eight \[\[problem\.part\]\] tables, lettered \(a\), \(b\), \(c\) in the order they are given\."):
        pack_file.load(write(tmp_path, one))
    part = '[[problem.part]]\nanswer = "1"\ncheck = "1"\n[problem.part.text]\nen = "How many?"\n'
    with pytest.raises(pack_file.PackError, match=r"a young sheet asks one thing at a time\. Give each part as an activity of its own\."):
        pack_file.load(write(tmp_path, YOUNG + part * 2))
    # Every part open: the key prints what to look for in each, and there is no solution to end on an answer.
    opened = PARTS.replace('answer = "26"\ncheck = "2 * (given.long + given.wide)"\ntrap = "given.long + given.wide"\n',
                           'open = true\nlook_for = { en = ["Adds all four sides."] }\n')
    opened = opened.replace('answer = "40"\ncheck = "given.long * given.wide"\n', 'open = true\nlook_for = { en = ["Multiplies."] }\n')
    with pytest.raises(pack_file.PackError, match=r"Problem garden: every one of its parts is open, so the key prints what to look for in each in place of a solution: take out solution\."):
        pack_file.load(write(tmp_path, opened))


SPLIT = ONE.replace('answer = "1 2/5"', 'answer = "9, 15"').replace(
    'en = ["3 fifths and 4 fifths are 7 fifths.", "7 fifths is 1 whole and 2 fifths: {} miles."]', 'en = ["Half of 18 is {answer.1}.", "The other is {answer.2}."]')


def test_a_list_answer_is_stated_thing_by_thing_where_the_key_has_a_place_for_each(tmp_path):
    assert SPLIT.count("{answer.1}") == 1
    assert pack_file.load(write(tmp_path, SPLIT))["problem"][0]["solution"]["en"][1] == "The other is {answer.2}."
    drawn_ = SPLIT.replace('answer = "9, 15"\n', 'answer = "9, 15"\nfigure = { bond = [24, "?", "?"] }\nkey_figure = { bond = [24, "{answer.1}", "{answer.2}"] }\n')
    problem = pack_file.load(write(tmp_path, drawn_))["problem"][0]
    # Where the picture wants a number, the loaded pack holds each thing in its place, read from the stated answer.
    assert pack_file._answers_for(problem) == {"1": "9", "2": "15"} and problem["key_figure"] == {"bond": ["24", "9", "15"]}
    assert pack_file._answer_in({"bond": [24, "{answer.1}", "{answer.2}"]}, "9, 15", {"1": "9", "2": "15"}) == {"bond": [24, 9, 15]}
    # A place for a thing the answer does not state stays as written, for the rule below to refuse.
    assert pack_file._answer_in({"bond": [24, "{answer.3}", "{}"]}, "9", {}) == {"bond": [24, "{answer.3}", 9]}


@pytest.mark.parametrize("old, new, message", [
    ('"The other is {answer.2}."', '"The other is {answer.2}, then {answer.3}."',
     r"Problem p1: its solution writes \{answer\.3\}, the thing numbered 3 of a list answer, and the answer states 2\. \{\} is the whole answer\."),
    ('"The other is {answer.2}."', '"The other is 15."',
     r"Problem p1: the last step of the solution in en states the answer\. Write \{\} where the answer goes, and the key prints the checked answer there\. "
     r"Or state each of its 2 things in its place: \{answer\.1\}, \{answer\.2\} and so on\."),
    ('"The other is {answer.2}."', '"The other is {answer.2}, part {answer.a}."', r"Problem p1: its solution writes \{answer\.a\}, the answer of part \(a\), and this problem has no parts\."),
    ('"The other is {answer.2}."', '"The other is {answer.2}, {answer.x1}."',
     r"Problem p1: its solution has a place for an answer that is not written as one\. Write \{answer\.1\} for the first thing a list answer states"),
    ('en = ["A.", "B.", "C."]', 'en = ["A.", "B.", "Is it {answer.1}?"]', r"Problem p1: its hints writes \{answer\.1\}\. An answer is printed on the key only"),
    ('en = "Maya ran 3/5 of a mile and then 4/5 of a mile."', 'en = "Maya ran {answer.1} miles."', r"Problem p1: its text writes \{answer\.1\}\. An answer is printed on the key only"),
])
def test_a_place_for_an_answer_that_the_problem_does_not_have_is_refused_with_a_reason(tmp_path, old, new, message):
    assert SPLIT.count(old) == 1, old
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, SPLIT.replace(old, new)))


SECOND = '''[[example]]
answer = "2"
check = "F(6, 5) + F(4, 5)"
[example.text]
en = "Leo walked 6/5 of a mile, then 4/5 of a mile. How far in all?"
es = "Leo caminó 6/5 de milla y luego 4/5. ¿Cuánto en total?"
[example.steps]
en = ["Count the fifths: 6 + 4 = 10 fifths.", "10 fifths make {}."]
es = ["Cuenta los quintos: 6 + 4 = 10 quintos.", "10 quintos forman {}."]

'''
TWICE = GOOD.replace("[example]", "[[example]]", 1).replace("[[problem]]", SECOND + "[[problem]]", 1)
EXAMPLE_STEPS = ('[example.steps]\nen = ["Count the fifths: 2 + 3 = 5 fifths.", "5 fifths make one whole."]\n'
         'es = ["Cuenta los quintos: 2 + 3 = 5 quintos.", "5 quintos forman un entero."]\n')
METHODS = '''[[example.method]]
name = { en = "Count fifths", es = "Cuenta quintos" }
steps = { en = ["2 + 3 = 5 fifths.", "5 fifths make one whole."], es = ["2 + 3 = 5 quintos.", "5 quintos forman un entero."] }
[[example.method]]
name = { en = "On a number line", es = "En una recta" }
steps = { en = ["Start at 2/5.", "Jump 3/5 to land on 1."], es = ["Empieza en 2/5.", "Salta 3/5 y llegas a 1."] }
'''


def test_a_sheet_shows_one_worked_example_or_two(tmp_path):
    assert GOOD.count(EXAMPLE_STEPS) == 1
    examples = pack_file.load(write(tmp_path, TWICE))["example"]
    assert [example["answer"] for example in examples] == ["1", "2"]
    with pytest.raises(pack_file.PackError, match=r"A worksheet shows one worked example, or two: \[example\], or \[\[example\]\] given twice\."):
        pack_file.load(write(tmp_path, TWICE.replace("[[problem]]", SECOND.replace("Leo", "Sam") + "[[problem]]", 1)))
    same = SECOND.replace("Leo walked 6/5 of a mile, then 4/5 of a mile. How far in all?", "Ana walked 2/5 of a mile, then 3/5 of a mile. How far in all?")
    with pytest.raises(pack_file.PackError, match=r"The two worked examples have the same text in en\. Give the second its own numbers\. "
                                                  r"To solve one problem two ways, give one example two methods: \[\[example\.method\]\]\."):
        pack_file.load(write(tmp_path, GOOD.replace("[example]", "[[example]]", 1).replace("[[problem]]", same + "[[problem]]", 1)))
    # Each is checked as the one example is.
    with pytest.raises(pack_file.PackError, match=r"The second worked example has no check\."):
        pack_file.load(write(tmp_path, TWICE.replace('check = "F(6, 5) + F(4, 5)"\n', "")))


def test_a_worked_example_can_solve_its_problem_two_ways_side_by_side(tmp_path):
    example = pack_file.load(write(tmp_path, GOOD.replace(EXAMPLE_STEPS, METHODS)))["example"]
    assert [method["name"]["en"] for method in example["method"]] == ["Count fifths", "On a number line"] and "steps" not in example


@pytest.mark.parametrize("methods, message", [
    (EXAMPLE_STEPS + METHODS, r"The worked example has steps and methods\. With two methods side by side, each method has its own steps: take out the example's steps\."),
    (METHODS[:METHODS.index("[[example.method]]", 5)], r"The worked example: method is two \[\[example\.method\]\] tables, the same problem solved two ways"),
    (METHODS + METHODS[:METHODS.index("[[example.method]]", 5)], r"The worked example: method is two \[\[example\.method\]\] tables"),
    (METHODS.replace(', es = "En una recta"', ''), r'The worked example, method 2 needs a name in es, at most 40 characters, such as "Partial products"\.'),
    (METHODS.replace('"Count fifths"', '"' + "Count fifths " * 4 + '"'), r"The worked example, method 1 needs a name in en, at most 40 characters"),
    (METHODS.replace('en = ["2 + 3 = 5 fifths.", "5 fifths make one whole."]', 'en = ["5 fifths make one whole."]'), r"The worked example, method 1 needs two to five steps in en\."),
    (METHODS.replace('name = { en = "Count fifths"', 'title = "x"\nname = { en = "Count fifths"'), r"The worked example, method 1.*title"),
])
def test_two_methods_that_are_not_each_whole_are_refused_with_a_reason(tmp_path, methods, message):
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, GOOD.replace(EXAMPLE_STEPS, methods)))


def test_a_checked_problem_can_say_what_to_look_for_in_its_explanation(tmp_path):
    body = GOOD + '[problem.look_for]\nen = ["Counts fifths."]\nes = ["Cuenta quintos."]\n'
    assert pack_file.load(write(tmp_path, body))["problem"][0]["look_for"]["es"] == ["Cuenta quintos."]
    with pytest.raises(pack_file.PackError, match=r"Problem p1.*look_for"):
        pack_file.load(write(tmp_path, GOOD + '[problem.look_for]\nen = ["Counts fifths."]\n'))


@pytest.mark.data("standards:us-fl.best-math-2025")
@pytest.mark.parametrize("lines, missing, words", [
    ('[problem.look_for]\nht = ["Konte senkyèm yo."]\n', "lookFor, explanation", 'lookFor = "Sa pou w chèche"\nexplanation = "Yon pwogram verifye repons lan, pa eksplikasyon an."\n'),
    ('varies = true\nwrong = ["1/2"]\n', "varies, forExample", 'varies = "Repons yo ka diferan."\nforExample = "Pa egzanp"\n'),
    ('within = "1"\n', "about, accept", 'about = "anviwon {}"\naccept = "aksepte {low} rive {high}"\n'),
])
def test_a_pack_in_another_language_gives_the_words_for_these_answers_only_when_it_has_one(tmp_path, lines, missing, words):
    body = HAITIAN_FL + lines if lines.startswith("[") else answering(lines, HAITIAN_FL)
    with pytest.raises(pack_file.PackError, match=rf"\[words\.ht\] is missing: {missing}\."):
        pack_file.load(write(tmp_path, body))
    assert pack_file.load(write(tmp_path, body.replace('trap = "Ak erè a"\n', 'trap = "Ak erè a"\n' + words)))
    assert pack_file.load(write(tmp_path, HAITIAN_FL))                   # and none is needed without one


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_words_for_an_answer_that_is_about_right_keep_places_for_its_numbers(tmp_path):
    body = answering('within = "1"\n', HAITIAN_FL)
    with pytest.raises(pack_file.PackError, match=r'\[words\.ht\] accept needs \{low\} and \{high\} where the least and the greatest answer taken go, such as "accept \{low\} to \{high\}"\.'):
        pack_file.load(write(tmp_path, body.replace('trap = "Ak erè a"\n', 'trap = "Ak erè a"\nabout = "anviwon {}"\naccept = "aksepte"\n')))
    with pytest.raises(pack_file.PackError, match=r"\[words\.ht\] about needs \{\}"):
        pack_file.load(write(tmp_path, body.replace('trap = "Ak erè a"\n', 'trap = "Ak erè a"\nabout = "anviwon"\naccept = "aksepte {low} rive {high}"\n')))


def test_python_and_the_page_agree_on_the_letters_of_parts_and_on_what_the_schema_says_of_these_answers():
    import json, subprocess
    script = "var K = require('./web/core.js'); console.log(JSON.stringify([K.PART_LETTERS, K.CHOICE_LETTERS]))"
    root = Path(pack_file.__file__).resolve().parent.parent
    done = subprocess.run(["node", "-e", script], capture_output=True, text=True, cwd=root)
    if done.returncode != 0:
        pytest.skip("node is not installed")
    parts, choices = json.loads(done.stdout)
    assert parts == pack_file.PART_LETTERS and len(choices) >= pack_file.CHOICES_MOST
    schema = pack_file.schema()
    assert schema["part_fields"] == list(pack_file.PART_FIELDS) and schema["trap_fields"] == list(pack_file.TRAP_FIELDS)
    assert schema["method_fields"] == list(pack_file.METHOD_FIELDS)
    assert set(schema["check_names_when"]) == {"language", "answer", "fits"}
    for field in ("varies", "wrong", "within", "part"):
        assert field in schema["problem_fields"], field


def several_in_the_guide():
    guide = (Path(pack_file.__file__).resolve().parent.parent / "reference" / "pack-format.md").read_text(encoding="utf-8")
    section = guide.split("\n## More than one answer to a problem\n", 1)[1].split("\n## ", 1)[0]
    return section, section.split("```\n")[1::2]


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_guides_problems_with_more_than_one_answer_load_and_every_answer_in_them_is_confirmed(tmp_path):
    # The guide's examples are what a pack is copied from: each is put in a pack as it stands and checked.
    section, (choices, traps, day, varies, parts, methods) = several_in_the_guide()

    def problem(pid, form, lines, text, given="", tables=""):
        return (f'[[problem]]\nid = "{pid}"\nlevel = "practice"\nform = "{form}"\n' + lines + tables + given +
                f'[problem.text]\nen = "{text}"\n[problem.hints]\nen = ["A.", "B.", "C."]\n[problem.solution]\nen = ["So {{}}."]\n'
                '[problem.work]\nen = "Show it."\n')

    body = ('format_version = 2\ncite = { "us-fl.best-math-2025" = ["MA.4.FR.1.4"] }\n[example]\nanswer = "210"\n'
            "check = '''\nkeep(\"tens\", given.a * known(10))\nkeep(\"ones\", given.a * (given.b - known(10)))\nkeep(\"double\", given.a * 2)\n"
            "keep(\"half\", given.b / 2)\ngiven.a * given.b\n'''\n"
            '[example.given]\na = 15\nb = 14\n[example.text]\nen = "Find {given.a} × {given.b} two ways."\n' + methods +
            problem("pick", "compare", choices, "Which of these fractions is the greatest?") +
            problem("sum", "missing", 'answer = "7/12"\ncheck = "F(given.a) + F(given.b)"\n', "Add {given.a} and {given.b}.",
                    given='[problem.given]\na = "1/4"\nb = "1/3"\n', tables=traps) +
            problem("between", "always", varies, "Write a fraction between {given.low} and {given.high}.", given='[problem.given]\nlow = "2/5"\nhigh = "3/5"\n') +
            parts)
    pack = pack_file.load(write(tmp_path, body))
    assert [len(item.get("part", [])) for item in pack["problem"]] == [0, 0, 0, 3] and len(pack["example"]["method"]) == 2
    done = checked(tmp_path / "pack.toml")
    assert done.returncode == 0 and "6 of 6 answers confirmed. 1 open problem has no answer to check" in done.stdout, done.stdout + done.stderr
    for line in ("  ok    pick", "  ok    sum   (the gap gives 2/7; 1/12)", "  ok    between", "  ok    garden.a   (the gap gives 13)", "  ok    garden.b", "  open  garden.c"):
        assert line in done.stdout, (line, done.stdout)
    # The answer in each language goes in a pack with two.
    both = (GOOD[:GOOD.index("[[problem]]")] + '[[problem]]\nid = "day"\nlevel = "practice"\nform = "direct"\n' + day +
            '[problem.given]\nmore = 11\nstart = { en = "Monday", es = "lunes" }\n[problem.text]\nen = "Today is {given.start}. What day will it be in {given.more} days?"\n'
            'es = "Hoy es {given.start}. ¿Qué día será dentro de {given.more} días?"\n[problem.hints]\nen = ["A.", "B.", "C."]\nes = ["A.", "B.", "C."]\n'
            '[problem.solution]\nen = ["It will be {}."]\nes = ["Será {}."]\n[problem.work]\nen = "Count on."\nes = "Cuenta."\n')
    assert pack_file.load(write(tmp_path, both))["problem"][0]["answer"] == {"en": "Friday", "es": "viernes"}
    done = checked(tmp_path / "pack.toml")
    assert done.returncode == 0 and "2 of 2 answers confirmed." in done.stdout and "  ok    day" in done.stdout, done.stdout + done.stderr
    # Every field and every word the section names is one the kit has.
    for field in ("choices", "trap", "varies", "wrong", "within", "look_for", "part"):
        assert (f"`{field}`" in section or f"`[[problem.{field}]]`" in section) and field in pack_file.PROBLEM_FIELDS, field
    for word in sum((pack_file.WORDS_BY_FEATURE[feature] for feature in ("look_for_on_a_checked_problem", "varies", "within")), ()):
        assert f"`{word}`" in section, word
    for name in ("AnyOrder", "Ordered", "greatest", "least"):
        assert name in pack_file.CHECK_NAMES, name


# ---------- graphs drawn from the math ----------

# A picture draws a graph from the function itself, and the answer check reads every expression of a picture the
# way the page reads it to draw: one that cannot be read, or that draws nothing, is not handed out. On the key,
# "{}" for an expression draws the checked answer, and an expression typed there by hand is compared with it.
GRAPHS = Path(__file__).resolve().parent / "fixtures" / "graphs_pack.toml"


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_answer_checker_confirms_answers_read_from_graphs_the_kit_draws():
    # Zeros read from a graph, a line and a circle the key draws from the answer, a value at a jump, a point of the
    # unit circle, a share under a normal curve, where a function rises from the sign chart of its derivative, a
    # line graph, a bar graph on a scale that starts above 0, rectangles under a graph, a graph to pick, a point in
    # space, and a slope field to sketch on. And three answers a graph asks for: the rule of a function in pieces,
    # the inequality a shaded region stands for, and one written from words, which the key shades.
    done = checked(GRAPHS)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "15 of 15 answers confirmed. 1 open problem has no answer to check" in done.stdout and "look" not in done.stdout, done.stdout
    for line in ("  ok    example", "  ok    line   (the gap gives y = -3x + 2)", "  ok    circle   (the gap gives x^2 + y^2 = 7)", "  ok    jump   (the gap gives 4)",
                 r"  ok    rule   (the gap gives \begin{cases}-x + 2 & x < 0 \\ x^{2} - 1 & x \ge 0\end{cases})", r"  ok    region   (the gap gives y \ge 2x + 1)",
                 r"  ok    tickets   (the gap gives 5x + 3y < 60)",
                 r"  ok    corner   (the gap gives (\frac{1}{2}, -\frac{\sqrt{3}}{2}))", "  ok    share   (the gap gives 0.977)", "  ok    rising   (the gap gives -1 < x < 3)",
                 "  ok    drop   (the gap gives 6)", "  ok    twice   (the gap gives 2)", "  ok    left   (the gap gives 15)", "  ok    which", r"  ok    far   (the gap gives \sqrt{13})", "  open  field"):
        assert line in done.stdout, (line, done.stdout)


LINE_KEY = 'key_figure = { plane = [[-5, 5], [-5, 5]], curves = [{ fn = "{}" }] }'
CIRCLE_KEY = 'curves = [{ relation = "{}" }] }'
TICKETS_KEY = 'shade = [{ where = ["{}"] }] }'


@pytest.mark.data("standards:us-fl.best-math-2025")
@pytest.mark.parametrize("old, new, said", [
    # The key draws another graph than the answer.
    (LINE_KEY, LINE_KEY.replace('"{}"', '"2x + 3"'), "key_figure draws the curve y = 2x + 3, and the answer is y = 2x - 3: the two differ near"),
    (LINE_KEY, LINE_KEY.replace('"{}"', '"-2x - 3"'), "key_figure draws the curve y = -2x - 3, and the answer is y = 2x - 3"),
    (CIRCLE_KEY, CIRCLE_KEY.replace('"{}"', '"x^2 + y^2 = 16"'), "key_figure draws the curve x^2 + y^2 = 16, and the answer is x^2 + y^2 = 25"),
    (CIRCLE_KEY, CIRCLE_KEY.replace('"{}"', '"(x - 1)^2 + y^2 = 25"'), "and the answer is x^2 + y^2 = 25: the two differ near"),
    (CIRCLE_KEY, CIRCLE_KEY.replace('"{}"', '"x^2 + y^2 <= 25"'), "a relation is one equation in x and y"),
    # A region the key shades that is not where the answer holds, and one that is no inequality at all.
    (TICKETS_KEY, TICKETS_KEY.replace('"{}"', '"5x + 3y >= 60"'), "key_figure shades where 5x + 3y >= 60, and the answer is 5x + 3y \\le 60: the two differ at"),
    (TICKETS_KEY, TICKETS_KEY.replace('"{}"', '"3x + 5y <= 60"'), "key_figure shades where 3x + 5y <= 60, and the answer is 5x + 3y \\le 60"),
    # An inequality stated the other way round, or without its edge, and a piece stated with the wrong end.
    ("answer = 'y \\le 2x + 1'", "answer = 'y \\ge 2x + 1'", "The pack states y \\ge 2x + 1 but check gives y \\le 2x + 1."),
    ("answer = 'y \\le 2x + 1'", "answer = 'y < 2x + 1'", "The pack states y < 2x + 1 but check gives y \\le 2x + 1."),
    ("answer = '5x + 3y \\le 60'", "answer = '3x + 5y \\le 60'", "The pack states 3x + 5y \\le 60 but check gives 5x + 3y \\le 60."),
    ("2 - x & x \\le 0 \\\\ x^2 - 1 & x > 0", "2 - x & x < 0 \\\\ x^2 - 1 & x \\ge 0", "but check gives \\begin{cases}-x + 2 & x \\le 0 \\\\ x^{2} - 1 & x > 0\\end{cases}."),
    ("2 - x & x \\le 0 \\\\ x^2 - 1 & x > 0", "2 - x & x \\le 0 \\\\ x^2 + 1 & x > 0", "but check gives \\begin{cases}-x + 2 & x \\le 0"),
    # An expression the page could not read, and so would draw as nothing.
    ('curves = [{ fn = "x + 3", to = 1,', 'curves = [{ fn = "x + (3", to = 1,', 'The worksheet\'s picture draws a curve from "x + (3", and it cannot be read as math.'),
    ('curves = [{ fn = "x + 3", to = 1,', 'curves = [{ fn = "kx + 3", to = 1,', "it has the letter k, and what is drawn here is written with x alone"),
    ('curves = [{ fn = "x + 3", to = 1,', 'curves = [{ fn = "floor(x) + 3", to = 1,', "it has floor, which is not drawn here"),
    ('slope_field = "x - y"', 'slope_field = "x - "', 'The worksheet\'s picture draws a slope field from "x - ", and it cannot be read as math.'),
    ('curves = [{ fn = "2 - x^2" }]', 'curves = [{ fn = "2 - x^" }]', 'The worksheet\'s picture draws a curve from "2 - x^", and it cannot be read as math.'),
    ('figure = { sign_chart = "{given.slope}", at = [-1, 3], name = "f′(x)", signs = false }', 'figure = { sign_chart = "{given.slope} +", at = [-1, 3], name = "f′(x)", signs = false }',
     "The worksheet's picture draws a sign chart from"),
    # A graph none of which is on its plane, a region that is nowhere on it, and a sign chart that leaves out a number.
    ('curves = [{ fn = "x^2/2" }], rectangles', 'curves = [{ fn = "x^2/2 + 40" }], rectangles', "none of it lies on the plane, which runs from 0 to 4 across and from 0 to 8 up."),
    ('curves = [{ fn = "x^2/2" }], rectangles', 'curves = [{ relation = "x^2 + y^2 = 400" }], rectangles', 'draws a curve from "x^2 + y^2 = 400", and none of it lies on the plane'),
    ('curves = [{ fn = "x^2/2" }], rectangles', 'curves = [{ x = "t - 9", y = "t", t = [0, 4] }], rectangles', 'draws a path from "x = t - 9, y = t", and none of it lies on the plane'),
    ('curves = [{ fn = "x^2/2" }], rectangles', 'shade = [{ where = ["y > 9", "x > 1"] }], rectangles', "shades where y > 9 and x > 1, and that is nowhere on the plane"),
    ('at = [-1, 3], name = "f′(x)", signs = false', 'at = [-1], name = "f′(x)", signs = false', "it changes sign near"),
])
def test_a_graph_the_page_could_not_draw_or_that_is_not_the_answer_is_not_confirmed(tmp_path, old, new, said):
    body = GRAPHS.read_text(encoding="utf-8")
    assert body.count(old) == 1, old
    done = checked(write(tmp_path, body.replace(old, new)))
    assert done.returncode == 1 and said in done.stdout and "Do not hand this pack out." in done.stdout, done.stdout


@pytest.mark.data("standards:us-fl.best-math-2025")
@pytest.mark.parametrize("old, new", [
    # The answer typed by hand as the function it is, the same circle written another way, and the same line as an equation.
    (LINE_KEY, LINE_KEY.replace('"{}"', '"2x - 3"')),
    (LINE_KEY, LINE_KEY.replace('"{}"', '"f(x) = 2(x - 1) - 1"')),
    (LINE_KEY, LINE_KEY.replace('curves = [{ fn = "{}" }]', 'curves = [{ relation = "2x - y = 3" }]')),
    (CIRCLE_KEY, CIRCLE_KEY.replace('"{}"', '"y^2 = 25 - x^2"')),
    # The region typed by hand as the inequality it is, solved for y, and the answers stated another way.
    (TICKETS_KEY, TICKETS_KEY.replace('"{}"', '"y <= 20 - 5x/3"')),
    (TICKETS_KEY, TICKETS_KEY.replace('"{}"', '"5x + 3y <= 60"')),
    ("answer = 'y \\le 2x + 1'", "answer = '2x - y \\ge -1'"),
    ("2 - x & x \\le 0 \\\\ x^2 - 1 & x > 0", "x^2 - 1, & \\text{if } x > 0 \\\\ 2 - x, & \\text{otherwise}"),
])
def test_a_graph_typed_on_the_key_that_is_the_answer_is_confirmed(tmp_path, old, new):
    body = GRAPHS.read_text(encoding="utf-8")
    assert body.count(old) == 1, old
    done = checked(write(tmp_path, body.replace(old, new)))
    assert done.returncode == 0 and "15 of 15 answers confirmed." in done.stdout and "look" not in done.stdout, done.stdout


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_piece_to_print_that_the_page_could_not_draw_is_said(tmp_path):
    body = GRAPHS.read_text(encoding="utf-8") + '''
[[material]]
across = 2
cut = false
pieces = [{ plane = [[-4, 4], [-4, 4]], curves = [{ fn = "x^2 - 2" }] }, { plane = [[-4, 4], [-4, 4]], curves = [{ fn = "x^2 -" }] }]
[material.title]
en = "Two graphs to sort"
'''
    done = checked(write(tmp_path, body))
    assert done.returncode == 1 and "FAIL  material 1" in done.stdout and 'A piece draws a curve from "x^2 -", and it cannot be read as math.' in done.stdout, done.stdout
    assert checked(write(tmp_path, body.replace('"x^2 -"', '"2 - x^2"'))).returncode == 0


# ---------- boxes of any size, more solids, cube buildings, nets, tiles and diagrams built from their points ----------

@pytest.mark.parametrize("figure", [
    '{ box = ["2 1/2", 3, 4], unit = "ft" }', '{ box = [25, "?", 15], unit = "cm" }', '{ box = ["?", 3, 21] }', '{ box = ["l", "w", "h"] }',
    '{ box = ["2 1/2", "1 1/2", 2], cube = "1/2", unit = "in" }', '{ box = [4, 3, 12], diagonal = "?", floor_diagonal = "5" }',
    '{ box = [4, 3, 12], diagonal = "13" }', '{ box = [20, 15, 30], water = 20, unit = "cm" }',
    '{ box = [[4, 3, 5], [6, 3, 2]], unit = "cm" }', '{ box = [[6, 4, 2], [3, 4, 3]], join = "top" }',
    '{ solid = "hemisphere", radius = 3 }', '{ solid = "hemisphere", diameter = 10, flip = true, water = 2 }',
    '{ solid = "frustum", radius = 5, top = 2, height = 4, slant = 5 }', '{ solid = "pyramid", sides = 6, base = 4, height = 9 }',
    '{ solid = "pyramid", base = [8, 6], height = 4, slant = [5, "5.66"] }', '{ solid = "prism", triangle = [4, 5, 3], length = 10, height = 3 }',
    '{ solid = "prism", trapezoid = [8, 4, 3], length = 10 }', '{ solid = "prism", sides = 6, base = 3, height = 8, oblique = true }',
    '{ solid = "cone", radius = "r", height = "h", slant = "l" }', '{ solid = "cone", radius = 4, height = 10, flip = true, water = ["h", "r"] }',
    '{ solid = "cylinder", radius = 3, height = 8, cut = "slanted" }', '{ solid = "pyramid", base = 6, height = 7, cut = "perpendicular" }',
    '{ solid = "stack", stack = [{ solid = "cone", radius = 3, height = 8, flip = true }, { solid = "hemisphere", radius = 3 }], unit = "cm" }',
    '{ solid = "stack", stack = [{ box = [6, 6, 6] }, { solid = "pyramid", base = 6, height = 4 }] }',
    '{ solid = "row", row = [{ solid = "sphere", radius = 2 }, { solid = "sphere", radius = 3 }, { solid = "sphere", radius = 5 }] }',
    '{ solid = "row", row = [{ solid = "prism", triangle = [3, 5, 4], length = 6 }, { box = [2, 1, 3] }] }',
    '{ solid = "slices", between = ["sqrt(x)", 0], from = 0, to = 4, slice = "semicircle" }',
    '{ cubes = [[2, 1, 1], [1, 0, 0]] }', '{ cubes = [[3]], view = "top" }',
    '{ net = "box", edges = [2, 3, "?"], unit = "cm" }', '{ net = "cube", edge = 3, labels = false }', '{ net = "cylinder", radius = 3, height = 8, around = "?" }',
    '{ net = "cone", radius = 3, slant = 5 }', '{ net = "pyramid", base = [8, 6], slant = [5, "5.66"] }', '{ net = "pyramid", sides = 3, base = 4, slant = 4 }',
    '{ net = "prism", triangle = [3, 5, 4], length = 7 }', '{ net = [[0, 1, 0], [1, 1, 1], [0, 1, 0], [0, 1, 0]] }',
    '{ tiles = [{ tile = "small triangle" }, { tile = "small triangle", join = [1, 2, 2] }], show = "outline" }',
    '{ tiles = [{ tile = "hexagon" }, { tile = "rectangle", size = [2, 1], at = [3, 0], turn = 30, colour = "red" }], loose = true }',
    '{ geometry = [{ triangle = "ABC", sides = [3, 4], angle = 90 }, { right = "BAC" }, { segment = "BC", label = "?", ticks = 1 }] }',
    '{ geometry = [{ circle = "O", radius = 3, as = "hidden" }, { point = "A", on = "O", turn = 30 }, { dot = "A" }, { text = "A", at = [1, 1] }], to_scale = false }',
    '{ plane = [[0, 10], [0, 10]], points = [[2, 2, "A"], [8, 2, "B"]], cells = true }',
    '{ plane = [[0, 5], [-3, 3]], shade = [{ between = ["sqrt(x)", 0], from = 0, to = 4 }], revolve = "y = -1", slice = 3, shell = "1/2" }',
])
def test_a_wider_box_a_solid_a_building_a_net_tiles_or_a_diagram_is_accepted(tmp_path, figure):
    assert pack_file.load(write(tmp_path, with_box(figure)))["problem"][0]["figure"]


@pytest.mark.parametrize("figure, message", [
    ('{ solid = "hemisphere", radius = 3, height = 4 }', "a hemisphere takes radius, diameter, unit, water, cut and flip only"),
    ('{ solid = "frustum", radius = 5, height = 6 }', "a frustum needs radius or diameter, and top and height"),
    ('{ solid = "frustum", radius = 5, top = 2, height = 4, slant = 6 }', "With these it is 5, not 6"),
    ('{ solid = "pyramid", sides = 7, base = 4, height = 9 }', "sides is how many sides the regular base has: 3, 5, 6 or 8"),
    ('{ solid = "pyramid", base = 6, height = 4, slant = [5, 5] }', "slant is one number. A pyramid on a base that is not square has two"),
    ('{ solid = "pyramid", base = [8, 6], height = 4, slant = [5, 6] }', "at the middle of the side edge. With these it is 5.66, not 6"),
    ('{ solid = "prism", triangle = [1, 2, 5], length = 10 }', "no triangle has the sides 1, 2 and 5"),
    ('{ solid = "prism", triangle = [3, 4, 5], trapezoid = [8, 4, 3], length = 10 }', "a prism is given one way"),
    ('{ solid = "prism", triangle = [4, 5, 3], height = 4, length = 10 }', "With these sides it is 3, not 4"),
    ('{ solid = "prism", sides = 6, base = 3, height = 8, length = 4 }', "takes no length"),
    ('{ solid = "prism", triangle = [3, 4, 5], length = 10, oblique = true }', "oblique leans a solid that stands on its base"),
    ('{ solid = "sphere", radius = 3, flip = true }', "a sphere takes radius, diameter, unit and cut only"),
    ('{ solid = "hemisphere", radius = 3, water = 2 }', "water stands in a hemisphere that is a bowl: flip = true"),
    ('{ solid = "cylinder", radius = 3, height = 8, water = 9 }', "no deeper than the solid is high"),
    ('{ solid = "pyramid", base = 6, height = 4, water = 2 }', "a pyramid takes base, height, slant, sides, unit, cut and oblique only"),
    ('{ solid = "cone", radius = 3, height = 8, cut = "sideways" }', 'cut is how a flat sheet cuts the cone: "parallel" to its base'),
    ('{ solid = "pyramid", base = 6, height = 4, cut = "slanted" }', "The shape a slanted cut leaves on a pyramid depends on where it runs"),
    ('{ solid = "hemisphere", radius = 3, cut = "slanted" }', "The shape a slanted cut leaves on a hemisphere depends on where it runs"),
    ('{ solid = "cylinder", radius = 3, height = 8, cut = "parallel", water = 2 }', "a solid is drawn with a cut or with water, not both"),
    ('{ solid = "cylinder", radius = 3, height = 8, cut = "parallel", oblique = true }', "a solid is drawn with a cut or with a lean, not both"),
    ('{ solid = "stack", stack = [{ solid = "cone", radius = 3, height = 8 }] }', "stack lists two or three solids from the bottom up"),
    ('{ solid = "stack", radius = 3, stack = [{ solid = "cone", radius = 3, height = 8 }, { solid = "hemisphere", radius = 3 }] }', "a stack takes solid, stack and unit only"),
    ('{ solid = "stack", stack = [{ solid = "cylinder", radius = 3, height = 8 }, { solid = "sphere", radius = 3 }] }', "solid 2 of the stack: solid is one of: cylinder, cone, pyramid, prism, hemisphere, frustum"),
    ('{ solid = "stack", stack = [{ solid = "cylinder", radius = 3, height = 8, cut = "parallel" }, { solid = "cone", radius = 3, height = 4 }] }', "solid 1 of the stack: a cylinder takes radius, diameter, height and oblique only"),
    ('{ solid = "stack", stack = [{ box = [6, 6, 4] }, { solid = "prism", base = 6, height = 3, length = 6 }] }', "a prism in a stack stands on a regular base"),
    ('{ solid = "stack", stack = [{ box = [6, 6, 4], fill = "full" }, { solid = "pyramid", base = 6, height = 3 }] }', "a box in a stack is its three edges and nothing else"),
    ('{ solid = "row", row = [{ solid = "sphere", radius = 2 }] }', "row lists two or three solids from left to right"),
    ('{ solid = "row", row = [{ solid = "sphere", radius = 2 }, { solid = "row", row = [] }] }', "solid 2 of the row: solid is one of"),
    ('{ solid = "slices", between = ["sqrt(x)"], from = 0, to = 4 }', "a solid of slices stands on the region between two graphs"),
    ('{ solid = "slices", between = ["sqrt(x)", 0], from = 4, to = 0 }', "from is less than to"),
    ('{ solid = "slices", between = ["sqrt(x)", 0], from = 0, to = 4, slice = "circle" }', "slice is the shape of every slice"),
    ('{ solid = "slices", between = ["sqrt(x)", 0], from = 0, to = 4, unit = "cm" }', "a solid of slices takes between, from, to and slice only"),
    ('{ cubes = [[2, 1], [1]] }', "cubes is the layout of a solid of unit cubes"),
    ('{ cubes = [[0, 0]] }', "cubes is the layout of a solid of unit cubes"),
    ('{ cubes = [[7]] }', "0 to 6"),
    ('{ cubes = [[2, 1]], view = "back" }', 'view draws the squares seen from one side'),
    ('{ net = "blob" }', "net is the solid whose faces are laid flat, one of: box, cube, cylinder, cone, pyramid, prism"),
    ('{ net = "box" }', "the net of a box needs edges"),
    ('{ net = "box", edges = [2, 3] }', "edges is three numbers"),
    ('{ net = "box", edges = [2, 3, 4], radius = 3 }', "the net of a box takes edges, unit and labels only"),
    ('{ net = "box", edges = [2, "?", "?"] }', 'only one measurement can be "?"'),
    ('{ net = "cone", radius = 5, slant = 3 }', "the slant height of a cone is longer than its radius"),
    ('{ net = "pyramid", base = 6, slant = 3 }', "the faces would not meet over the base"),
    ('{ net = "pyramid", base = 6, slant = [5, 5] }', "slant is one number"),
    ('{ net = "pyramid", sides = 4, base = 6, slant = 5 }', "sides is how many sides the regular base of the pyramid has: 3, 5 or 6"),
    ('{ net = "prism", triangle = [1, 2, 5], length = 4 }', "no triangle has the sides 1, 2 and 5"),
    ('{ net = [[0, 1, 0], [1, 2, 1]] }', "a net of squares is one to six rows from the top"),
    ('{ net = [[1, 1], [1, 1]], unit = "cm" }', "a net of squares takes no other setting"),
    ('{ tiles = [] }', "tiles lists one to forty tiles"),
    ('{ tiles = [{ at = [0, 0] }] }', "tiles lists one to forty tiles"),
    ('{ tiles = [{ tile = "hexagon", size = 2 }] }', "size is [across, up], for a rectangle or a right triangle"),
    ('{ tiles = [{ tile = "hexagon" }, { tile = "triangle", join = [1, 2], at = [0, 0] }] }', "a tile is set against another with join, or by at and turn, not both"),
    ('{ tiles = [{ tile = "hexagon" }, { tile = "triangle", join = [1] }] }', "join is [tile, its side] or [tile, its side, this tile's side]"),
    ('{ tiles = [{ tile = "hexagon", colour = "teal" }] }', "colour is one of: red, orange"),
    ('{ tiles = [{ tile = "hexagon", spin = 3 }] }', "a tile takes tile, at, turn, join, slide, flip, colour and size, and not spin"),
    ('{ tiles = [{ tile = "hexagon" }], show = "shadow" }', 'show is "tiles", each in its colour'),
    ('{ tiles = [{ tile = "hexagon" }], loose = 1 }', "loose is true or false"),
    ('{ geometry = [] }', "geometry"),
    ('{ geometry = [{ triangle = "ABC", sides = [3, 4, 5], segment = "AB" }] }', "one"),
    ('{ geometry = [{ segment = "AB", ticks = 4 }] }', "ticks"),
    ('{ geometry = [{ triangle = "ABC", sides = [3, 4, 5] }], to_scale = "no" }', "to_scale"),
    ('{ plane = [[0, 10], [0, 10]], points = [[2, 2, "A"]], cells = true }', "cells = true draws the cell about each of the plane's points"),
    ('{ plane = [[0, 5], [-3, 3]], revolve = "x-axis" }', "revolve is the line what is shaded turns about"),
    ('{ plane = [[0, 5], [-3, 3]], shade = [{ between = ["sqrt(x)", 0], from = 0, to = 4 }], revolve = "the x axis" }', "revolve is the line what is shaded turns about"),
    ('{ plane = [[0, 5], [-3, 3]], shade = [{ between = ["sqrt(x)", 0], from = 0, to = 4 }], slice = 3 }', "slice goes with revolve"),
])
def test_a_broken_solid_building_net_tiles_or_diagram_is_refused_with_a_reason(tmp_path, figure, message):
    with pytest.raises(pack_file.PackError, match=re.escape(message)):
        pack_file.load(write(tmp_path, with_box(figure)))


# ---------- diagrams and solids drawn from their measures ----------

# A picture builds a diagram from its measures, and draws a box of any size, solids one on another or side by
# side, water, a cut, a solid of unit cubes, a net, tiles, the cells about sites and a region turned about a line.
# A check reads the picture it is about, and a picture the kit cannot hold to its numbers is not handed out.
SHAPES = Path(__file__).resolve().parent / "fixtures" / "shapes_pack.toml"


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_answer_checker_confirms_answers_read_from_diagrams_and_solids_the_kit_draws():
    # A side and an angle of a triangle, a tangent, a square less a circle, water in a tank, a box packed with small
    # cubes, the line through a box, a cone on a cylinder, two similar cylinders, the shape a cut leaves, a solid of
    # cubes and its view from above, the net of a box, squares that do not fold into a cube, pattern blocks, the
    # nearest of three wells, a region turned about an axis, a solid of square slices, and a cone filling with water.
    done = checked(SHAPES)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "18 of 18 answers confirmed. 1 open problem has no answer to check" in done.stdout and "look" not in done.stdout, done.stdout
    for line in ("  ok    example", "  ok    third   (the gap gives 115)", "  ok    tangent   (the gap gives 2)", r"  ok    hole   (the gap gives 16 - 2\pi)", "  ok    tank   (the gap gives 9000)",
                 "  ok    packed", "  ok    corner   (the gap gives 17)", r"  ok    silo   (the gap gives 108\pi)", "  ok    twice   (the gap gives 2)", "  ok    sliced   (the gap gives triangle)",
                 "  ok    built   (the gap gives 4)", "  ok    above   (the gap gives 4)", "  ok    wrap   (the gap gives 24)", "  ok    folds", "  ok    blocks", "  ok    wells",
                 "  ok    turned   (the gap gives 8)", "  ok    slices", "  open  filling"):
        assert line in done.stdout, (line, done.stdout)


OUTLINE = '{ tile = "rhombus", join = [1, 1] }, { tile = "triangle", join = [2, 2] }], show = "outline" }'


@pytest.mark.data("standards:us-fl.best-math-2025")
@pytest.mark.parametrize("old, new, said", [
    # A mark or a label the diagram contradicts: a right angle that is not one, a side and an angle with other measures.
    ('{ right = "ABC" }, { segment = "AB", label = "5 cm" }', '{ right = "BAC" }, { segment = "AB", label = "5 cm" }',
     "The worksheet's picture: step 2 of the diagram: the angle BAC is drawn at 67.38°, so it does not take the mark of a right angle."),
    ('{ segment = "AB", label = "5 cm" }', '{ segment = "AB", label = "6 cm" }', "AB is labelled 6 and BC 12, and BC is drawn 2.4 times as long as AB, not 2 times."),
    ('{ angle = "BAC", label = "40°" }', '{ angle = "BAC", label = "50°" }', "the angle BAC is labelled 50° and drawn at 40°."),
    ('{ right = "OTP" }', '{ right = "OPT" }', "step 7 of the diagram: the angle OPT is drawn at 36.87°, so it does not take the mark of a right angle."),
    # A step that cannot be built: sides that make no triangle, a tangent from inside the circle, a circle no step draws.
    ("sides = [5, 12, 13] }", "sides = [5, 12, 20] }", "step 1 of the diagram: no triangle has sides 5, 12, 20: the two shorter together are no longer than the longest."),
    ('{ point = "P", at = [5, 0] }', '{ point = "P", at = [2, 0] }', "step 3 of the diagram: no tangent runs to the circle from a point on it or inside it."),
    ('less = ["circle O"]', 'less = ["circle Q"]', "step 4 of the diagram: it builds on the circle Q, which no step before it draws."),
    # A box and a solid whose numbers do not go together.
    ('figure = { box = [20, 15, 30], water = 12, unit = "cm" }', 'figure = { box = [20, 15, 30], water = 40, unit = "cm" }', "Problem tank: water is how deep the water stands in the box, which is no deeper than the box is high."),
    ('diagonal = "?", floor_diagonal = "5"', 'diagonal = "?", floor_diagonal = "6"', "With these edges it is 5, not 6."),
    ('cube = "1/2"', 'cube = "2/3"', "Each edge of the box is a whole number of them, at most 40."),
    ('base = 4, height = 9, cut = "parallel"', 'base = 4, height = 9, cut = "slanted"', "The shape a slanted cut leaves on a pyramid depends on where it runs, so the kit draws none."),
    ('flip = true, water = ["h", "r"], unit = "ft"', 'flip = true, water = 12, unit = "ft"', "Problem filling: water is how deep the water stands, which is no deeper than the solid is high."),
    # A layout, a net and tiles that are not what they say.
    ("figure = { cubes = [[2, 1, 1], [1, 0, 0]] }", "figure = { cubes = [[2, 1, 1], [1, 0]] }", "Problem built: cubes is the layout of a solid of unit cubes"),
    ('figure = { net = "box", edges = [2, 3, 4], unit = "cm" }', 'figure = { net = "box", edges = [2, 3], unit = "cm" }', "Problem wrap: edges is three numbers, such as edges = [3, 4, 5]."),
    (OUTLINE, OUTLINE.replace("join = [1, 1]", "at = [5, 5]"), "The worksheet's picture: the tiles of the picture do not make one shape: they leave a gap, or some lie apart or meet only at a corner."),
    (OUTLINE, OUTLINE.replace("join = [1, 1]", "at = [0, 0]"), "The worksheet's picture: tiles 1 and 2 of the picture lie one on the other. Tiles lie side by side."),
    # A plane with cells or a turned region that cannot be drawn as asked.
    ("cells = true", 'cells = "yes"', "Problem wells: cells = true draws the cell about each of the plane's points"),
    ('revolve = "x-axis", slice = 3', 'revolve = "sideways", slice = 3', "Problem turned: revolve is the line what is shaded turns about"),
    ('revolve = "x-axis", slice = 3', 'revolve = "x-axis", slice = 9', "The worksheet's picture has slice = 9, and nothing that is shaded lies there."),
    ('between = ["2 - x/2", 0], from = 0, to = 4, slice = "square"', 'between = ["2 - x/", 0], from = 0, to = 4, slice = "square"', 'The worksheet\'s picture draws a solid from "2 - x/", and it cannot be read as math.'),
    ('between = ["2 - x/2", 0], from = 0, to = 4, slice = "square"', 'between = ["2 - x/2", 0], from = 0, to = 4, slice = "star"', "Problem slices: slice is the shape of every slice"),
    # What the kit looks up is not what the pack states, and a place that is as near one site as another.
    ('answer = "hexagon"', 'answer = "triangle"', "The pack states triangle but check gives hexagon."),
    ('answer = "no"', 'answer = "yes"', "The pack states yes but check gives no."),
    ('answer = "5"\ncheck = \'building(figure.cubes).cubes\'', 'answer = "6"\ncheck = \'building(figure.cubes).cubes\'', "The pack states 6 but check gives 5."),
    ("check = 'nearest(figure.points, [7, 4])[2]'", "check = 'nearest(figure.points, [5, 3])[2]'", "nearest: two sites are equally near (5, 3), which is on the edge between their cells."),
])
def test_a_diagram_or_a_solid_the_kit_cannot_hold_to_its_numbers_is_not_confirmed(tmp_path, old, new, said):
    body = SHAPES.read_text(encoding="utf-8")
    assert body.count(old) == 1, old
    done = checked(write(tmp_path, body.replace(old, new)))
    assert done.returncode == 1 and said in done.stdout and ("Do not hand this pack out." in done.stdout or "PACK NOT READY" in done.stdout), done.stdout


# ---------- data displays beyond their first limits ----------

CHART_TO_12 = "[" + ", ".join("[" + ", ".join('"×"' if row == column == 0 else str(row * column or row or column) for column in range(13)) + "]" for row in range(13)) + "]"


@pytest.mark.parametrize("figure", [
    '{ table = [["", "Walk", "Bus"], ["Grade 6", 12, 18], ["Grade 7", 20, 10]], headers = "both" }',
    '{ table = ' + CHART_TO_12 + ', headers = "both" }',
    '{ pictograph = [["red", 7], ["blue", 4]], each = 2, as = "star" }',
    '{ pictograph = [["Mon", 10], ["Tue", 25], ["Wed", 35]], each = 20 }',
    '{ spinner = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] }',
    '{ spinner = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] }',
    '{ spinner = ["red", "blue", "green"], sizes = [3, 2, 1] }',
    '{ bar_graph = [["0", "1/8"], ["1", "3/8"], ["2", "3/8"], ["3", "1/8"]], step = "1/8", joined = true }',
    '{ bar_graph = [["Mon", "2.5"], ["Tue", "-1.5"], ["Wed", 4], ["Thu", -3]] }',
    '{ bar_graph = [["Mon", 3], ["Tue", -2], ["Wed", 5]], flat = true }',
    '{ bar_graph = [["Rent", "950.50"], ["Food", 420]], step = 250, unit = "$" }',
    '{ bar_graph = [["A", "62.5"], ["B", "37.5"]], step = 25, top = 100, unit = "%" }',
    '{ bar_graph = [["2019", 400000], ["2020", 1250000]], step = 250000 }',
    '{ bar_graph = [["Grade 6", 12, 18], ["Grade 7", 20, 10]], step = 5, legend = ["Dog", "Cat"], stacked = true }',
    '{ bar_graph = [["Grade 6", 12, 18], ["Grade 7", 20, 10]], legend = ["Dog", "Cat"], stacked = true, share = true }',
    '{ bar_graph = [["North", 3, 4, 2, 1], ["South", 2, 2, 5, 3]], legend = ["Q1", "Q2", "Q3", "Q4"], stacked = true, flat = true, step = 2 }',
    '{ circle_graph = [["Rent", "62.5"], ["Food", 25], ["Other", "12.5"]], unit = "%" }',
    '{ circle_graph = [["Rent", "950.50"], ["Food", "420.25"]], unit = "$" }',
    '{ box_plot = [30, 38, 45, 52, 60], outliers = [10, 85], scale = [0, 90], step = 10 }',
    '{ box_plot = [[2, 4, 7, 9, 12], [4, 5, 8, 11, 14]], names = ["Class A", "Class B"], scale = [0, 14], step = 2 }',
    '{ box_plot = [[30, 40, 45, 50, 60], [35, 45, 55, 60, 70], [20, 30, 35, 45, 60]], names = ["A", "B", "C"], outliers = [[10], [], [80, 85]], scale = [0, 90], step = 10 }',
    '{ line_plot = [[1, 2, 2, 3], [2, 3, 3, 4, 5]], names = ["Before", "After"], scale = [0, 6] }',
    '{ line_plot = [' + ", ".join(str(n % 9) for n in range(300)) + '], scale = [0, 8] }',
    '{ line_plot = [1, 2, 2], scale = [0, 60] }',
    '{ line_plot = ["-2.5", "-2", "0", "4.5"], scale = [-5, 5], step = "0.25" }',
    '{ histogram = [3, 7, 12, 9, 4], edges = [140, 145, 150, 155, 160, 165], step = 2, axes = ["Height (cm)", "Students"] }',
    '{ histogram = [30, 40, 25], edges = [0, 10, 30, 35], density = true }',
    '{ histogram = [3, 7, "", 9, 4], edges = [140, 145, 150, 155, 160, 165], step = 2, top = 12 }',
    '{ histogram = [1, 2, 4, 6, 9, 12, 15, 17, 18, 18, 17, 15, 12, 9, 6, 4, 2, 1, 1, 1], edges = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100], step = 2, title = "Scores" }',
    '{ histogram = [4, 6], edges = ["0.5", "1.5", "2.5"] }',
    '{ histogram = ["0.15", "0.35", "0.3", "0.2"], edges = [0, 10, 20, 30, 40], step = "0.05", axes = ["Minutes", "Share of the calls"] }',
    '{ histogram = ["1/8", "3/8", "3/8", "1/8"], edges = [0, 1, 2, 3, 4], step = "1/8" }',
    '{ stem_leaf = [34, 41, 45, 52, 58, 58, 63], title = "Scores" }',
    '{ stem_leaf = ["3.4", "4.1", "4.5"], leaf = "0.1" }',
    '{ stem_leaf = [120, 130, 250], leaf = 10 }',
    '{ stem_leaf = [[34, 41, 45], [38, 47, 47]], names = ["Class A", "Class B"] }',
    '{ gantt = [["Dig", 0, 3], ["Pour", 3, 5], ["Frame", 5, 12]], unit = "days" }',
    '{ gantt = [["Dig", 0, "2.5"], ["Pour", "2.5", 5]], step = "0.5" }',
    '{ gantt = ["A 3", "B 2 A", "C 4 A", "D 5 B C"], critical = true, unit = "weeks", title = "A shed" }',
])
def test_a_data_display_beyond_its_first_limits_is_accepted(tmp_path, figure):
    kind = figure.split()[1]
    assert kind in pack_file.load(write(tmp_path, with_box(figure)))["problem"][0]["figure"]


@pytest.mark.parametrize("figure, message", [
    ('{ table = ' + CHART_TO_12.replace(", 144]", "]") + ' }', "the same number of cells"),
    ('{ table = ' + CHART_TO_12[:-1] + ", " + CHART_TO_12[1:].split("], ")[0] + ']] }', "table is 2 to 13 rows of 2 to 13 cells"),
    ('{ table = ' + CHART_TO_12.replace("144", '"a gross of them"') + ' }', "a cell of a table more than 10 cells wide"),
    ('{ histogram = [3], edges = [0, 10] }', "histogram is how many fall in each class, 2 to 20 numbers of 0 or more"),
    ('{ histogram = [3, 7.5], edges = [0, 10, 20] }', "write the count of a class 7.5 in quotes"),
    ('{ histogram = [3, "many"], edges = [0, 10, 20] }', "the count of a class is a number such as 3"),
    ('{ histogram = [3, -7], edges = [0, 10, 20] }', "histogram is how many fall in each class, 2 to 20 numbers of 0 or more"),
    ('{ histogram = [3, 7] }', "edges is where the classes begin and end, in order: one more number than there are classes, 3 here"),
    ('{ histogram = [3, 7], edges = [0, 10] }', "edges is where the classes begin and end"),
    ('{ histogram = [3, 7], edges = [0, 10, 10] }', "edges go up from each one to the next"),
    ('{ histogram = [3, 7], edges = [0, 10, 5.5] }', "write an edge of a class 5.5 in quotes"),
    ('{ histogram = [3, 7], edges = [0, 1, 100] }', "the narrowest class is less than a fortieth of the whole scale"),
    ('{ histogram = [3, 7], edges = [0, 10, 30] }', "the classes are not all as wide as one another"),
    ('{ histogram = [3, 7], edges = [0, 10, 20], density = "yes" }', "density is true or false"),
    ('{ histogram = [3, 70], edges = [0, 10, 20] }', "would have 70 lines, and a histogram has at most 12. Use a larger step, such as step = 10."),
    ('{ histogram = [3, 7], edges = [0, 10, 20], step = 0 }', "step is what each line of the scale counts"),
    ('{ histogram = [3, 7], edges = [0, 10, 20], top = 5 }', "top is the number the scale ends on: a whole number of steps of 1, and at least the tallest bar, 7"),
    ('{ histogram = ["", ""], edges = [0, 10, 20] }', "no bar is drawn, so say where the scale ends, such as top = 10"),
    ('{ histogram = [3, 7], edges = [0, 10, 20], axes = "Height" }', "axes names the two sides of the histogram"),
    ('{ histogram = [3, 7], edges = [0, 10, 20], joined = true }', "a histogram picture takes histogram, edges, density, step, top, title, axes and alt only"),
    ('{ stem_leaf = [] }', "stem_leaf lists its data, 1 to 80 numbers"),
    ('{ stem_leaf = 34 }', "stem_leaf lists its data, 1 to 80 numbers"),
    ('{ stem_leaf = [[34], [41], [45]], names = ["a", "b", "c"] }', "Two lists, with names, are a back-to-back plot"),
    ('{ stem_leaf = [34, "41.5"] }', "the value 41.5 is not a whole number of leaves of 1, from 0 up"),
    ('{ stem_leaf = [34, -41] }', "the value -41 is not a whole number of leaves of 1, from 0 up"),
    ('{ stem_leaf = [34, 41], leaf = 5 }', 'leaf is what the last digit of a value counts: 1, 10, 100, "0.1" or "0.01"'),
    ('{ stem_leaf = [34, 41], leaf = 0.1 }', 'leaf is what the last digit of a value counts'),
    ('{ stem_leaf = [34, 410] }', "the data runs over 39 stems, from 3 to 41, and a stem-and-leaf plot has at most 15"),
    ('{ stem_leaf = [' + ", ".join(["34"] * 21) + '] }', "a stem has at most 20 leaves on one side"),
    ('{ stem_leaf = [[34, 41], [38, 47]] }', "names says which of the sides of the plot is which, in turn from the left: 2 of them here"),
    ('{ stem_leaf = [34, 41], names = ["Class A"] }', "names goes with two or more sides of the plot on one scale"),
    ('{ stem_leaf = [34, 41], scale = [0, 50] }', "a stem_leaf picture takes stem_leaf, leaf, names, title and alt only"),
    ('{ gantt = [["Dig", 0, 3]] }', "gantt is 2 to 12 jobs"),
    ('{ gantt = "A 3" }', "gantt is 2 to 12 jobs"),
    ('{ gantt = [["Dig", 0, 3], ["Pour", 3]] }', "gantt is 2 to 12 jobs"),
    ('{ gantt = [["Dig", 0, 3], "B 2 Dig"] }', "gantt is 2 to 12 jobs"),
    ('{ gantt = ["A 3", "B two A"] }', "gantt is 2 to 12 jobs"),
    ('{ gantt = [["Dig", 0, 3], ["Pour", 5, 3]] }', "a job starts at 0 or later and ends after it starts, by 10000 at the latest. Not 5 to 3."),
    ('{ gantt = [["Dig", 0, 3], ["Pour", 3, 4.5]] }', "write the end of a job 4.5 in quotes"),
    ('{ gantt = [["Dig", 0, 3], ["Pour", 3, 5]], step = 0 }', "step is what each line of the scale counts, a number above 0. Left out, the page picks one."),
    ('{ gantt = [["Dig", 0, 3], ["Pour", 3, 5]], critical = true }', 'The page finds them, so it goes with jobs given as "B 2 A"'),
    ('{ gantt = ["A 3", "B 2 A"], critical = "yes" }', "critical is true or false"),
    ('{ gantt = ["A 3", "B 2 A"], axes = ["Weeks", "Jobs"] }', "a gantt picture takes gantt, step, unit, critical, title and alt only"),
])
def test_a_broken_table_histogram_stem_and_leaf_plot_or_chart_of_jobs_is_refused_with_a_reason(tmp_path, figure, message):
    with pytest.raises(pack_file.PackError, match=re.escape(message)):
        pack_file.load(write(tmp_path, with_box(figure)))


DATA = Path(__file__).resolve().parent / "fixtures" / "data_pack.toml"


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_answer_checker_confirms_answers_read_from_data_displays_the_kit_draws():
    # A two-way table, a segmented bar, bars below 0, bars of fractions, a histogram, one with a bar to draw and one
    # of unequal classes, box plots with outliers and side by side, two line plots and one of a hundred runs, a
    # back-to-back stem-and-leaf plot, two charts of jobs, a pictograph with parts of a picture, spinners of unequal
    # and of ten parts, a circle graph of decimals and a table of every sum of two dice.
    done = checked(DATA)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "20 of 20 answers confirmed." in done.stdout and "look" not in done.stdout, done.stdout
    for line in ("  ok    example", "  ok    walkers   (the gap gives 9/20)", "  ok    segment   (the gap gives 45/2)", "  ok    below   (the gap gives -1)", "  ok    heads   (the gap gives 3/8)",
                 "  ok    classes   (the gap gives 12)", "  ok    bar   (the gap gives 23)", "  ok    density   (the gap gives 2)", "  ok    whisker   (the gap gives 85)",
                 "  ok    spread   (the gap gives 0)", "  ok    shift   (the gap gives 1)", "  ok    runs   (the gap gives 7/100)", "  ok    leaves   (the gap gives 5)",
                 "  ok    spare   (the gap gives 7)", "  ok    overlap   (the gap gives 6)", "  ok    apples   (the gap gives 5/4)", "  ok    wheel   (the gap gives 1/3)",
                 "  ok    digits   (the gap gives 2/5)", "  ok    budget   (the gap gives 600)", "  ok    dice"):
        assert line in done.stdout, (line, done.stdout)


JOBS = 'figure = { gantt = ["A 3", "B 2 A", "C 4 A", "D 5 B C", "E 1 D"], unit = "weeks" }'
SHED = 'gantt = [["Dig", 0, 3], ["Pour", 3, 5], ["Frame", 5, 12], ["Wire", 8, 11]], unit = "days"'


@pytest.mark.data("standards:us-fl.best-math-2025")
@pytest.mark.parametrize("old, new, said", [
    # Jobs that cannot be set out, and a scale of time of too many lines.
    (JOBS, JOBS.replace("B 2 A", "B 2 Z"), "The worksheet's picture: the jobs of the chart cannot be set out. The job B waits on Z, which is not one of the jobs."),
    (SHED, SHED.replace(', unit = "days"', ', step = "0.25", unit = "days"'), "The worksheet's picture: a scale of time from 0 to 12 in steps of 0.25 would have more than 24 lines. Use a larger step, such as step = 1, or leave step out."),
    (SHED, SHED.replace('["Pour", 3, 5]', '["Pour", 5, 3]'), "Problem overlap: a job starts at 0 or later and ends after it starts, by 10000 at the latest. Not 5 to 3."),
    (SHED, SHED.replace(', unit = "days"', ', critical = true, unit = "days"'), 'Problem overlap: critical is true or false'),
    # A box plot that is not the plot of the list beside it: an outlier left out, one that is none, a whisker that
    # runs on to an outlier, a quartile that is not the list's.
    ("outliers = [10, 85]", "outliers = [10]", "The worksheet's picture draws a box plot of 30, 38, 45, 52, 60 with 10 marked as outliers, and the five numbers of given.scores are 30, 38, 45, 52, 60, with 10, 85 beyond them."),
    ("outliers = [10, 85]", "outliers = [20, 85]", "Problem whisker: 20 is marked as an outlier, and it is not one. With quartiles of 38 and 52, an outlier is below 17 or above 73"),
    ("box_plot = [30, 38, 45, 52, 60], outliers = [10, 85]", "box_plot = [10, 38, 45, 52, 60], outliers = [85]", "and the whiskers here end at 10 and 60."),
    ("box_plot = [30, 38, 45, 52, 60], outliers = [10, 85]", "box_plot = [30, 40, 45, 52, 60], outliers = [10, 85]", "The worksheet's picture draws a box plot of 30, 40, 45, 52, 60 with 10, 85 marked as outliers"),
    ('names = ["Class A", "Class B"], scale = [0, 14]', "scale = [0, 14]", "Problem spread: names says which of the box plots is which, in turn from the top: 2 of them here"),
    # A histogram whose classes and counts do not go together.
    ("density = true, ", "", "Problem density: the classes are not all as wide as one another, so a bar as tall as its count would mislead."),
    ("edges = [0, 10, 30, 35]", "edges = [0, 10, 30]", "Problem density: edges is where the classes begin and end, in order: one more number than there are classes, 4 here"),
    ("edges = [0, 10, 30, 35]", "edges = [0, 30, 10, 35]", "Problem density: edges go up from each one to the next"),
    # The key's bar is as tall as the answer, so an answer taller than the scale is caught there.
    ('answer = "12"\ncheck', 'answer = "23"\ncheck', 'Problem bar, key_figure: top is the number the scale ends on: a whole number of steps of 2, and at least the tallest bar, 23.'),
    # A stem-and-leaf plot, a segmented bar, a spinner, a pictograph, a circle graph, a table and two line plots.
    ("stem_leaf = [34, 41, 45, 52, 58, 58, 63]", 'stem_leaf = [34, 41, 45, 52, 58, 58, "63.5"]', "The worked example: the value 63.5 is not a whole number of leaves of 1, from 0 up."),
    ("stem_leaf = [34, 41, 45, 52, 58, 58, 63]", "stem_leaf = [34, 41, 45, 52, 58, 58, 630]", "The worked example: the data runs over 61 stems, from 3 to 63, and a stem-and-leaf plot has at most 15."),
    ('names = ["Class A", "Class B"] }', 'names = ["Class A"] }', "Problem leaves: names says which of the sides of the plot is which, in turn from the left: 2 of them here"),
    ('legend = ["Walk", "Bus"], stacked = true', "stacked = true", "Problem segment: legend names what each bar of a name stands for, in turn: 2 of them here"),
    ("sizes = [3, 2, 1]", "sizes = [3, 2]", "Problem wheel: sizes says how large each part of the spinner is, a whole number from 1 to 100 for each of its 3 parts in turn"),
    ('["Wed", 25]', '["Wed", 27]', "Problem apples: 27 is not a number of pictures at 20 each that the page can draw."),
    ('["Other", "12.5"]], unit = "%"', '["Other", 0]], unit = "%"', "Problem budget: a part of a circle graph stands for a number above 0"),
    ('unit = "°C"', 'unit = "degrees"', 'Problem below: unit is written with every number of the scale: "$" before it, and "%" or another unit of up to 4 characters after it'),
    ('[6, 7, 8, 9, 10, 11, 12]], headers = "both"', '[6, 7, 8, 9, 10, 11, 12]], headers = "sides"', "Problem dice: headers is left, top or both"),
    ('names = ["Before", "After"], ', "", "Problem shift: names says which of the line plots is which, in turn from the top: 2 of them here"),
    # A stated answer that is not what the data gives, and a check that asks for a job the chart does not have.
    ('answer = "60"', 'answer = "85"', "The pack states 85 but check gives 60."),
    ("check = 'Schedule(figure.gantt).slack(\"B\")'", "check = 'Schedule(figure.gantt).slack(\"Z\")'", 'check could not be used. This schedule has no job named "Z".'),
])
def test_a_data_display_the_kit_cannot_hold_to_its_data_is_not_confirmed(tmp_path, old, new, said):
    body = DATA.read_text(encoding="utf-8")
    assert body.count(old) == 1, old
    done = checked(write(tmp_path, body.replace(old, new)))
    assert done.returncode == 1 and said in done.stdout, done.stdout
    assert "Do not hand this pack out." in done.stdout or "PACK NOT READY" in done.stdout or "look at it again before you build the page" in done.stdout, done.stdout


# --- diagrams of structure ---

TOWNS = '["AB 7", "AC 9", "AF 14", "BC 10", "BD 15", "CD 11", "CF 2", "DE 6", "EF 9"]'
DRAWS = ('[{ to = "R", p = "3/5", then = [{ to = "R", p = "2/4" }, { to = "B", p = "2/4" }] }, '
         '{ to = "B", p = "2/5", then = [{ to = "R", p = "3/4" }, { to = "B", p = "1/4" }] }]')


@pytest.mark.parametrize("figure", [
    '{ network = ' + TOWNS + ' }',
    '{ network = ' + TOWNS + ', highlight = "tree" }',
    '{ network = ' + TOWNS + ', shortest = ["A", "E"] }',
    '{ network = ["AB 4", "BC 2", "AC 5"], highlight = ["AB", "BC"], weights = false }',
    '{ network = ["Ana Ben 4", "Ben Cal 2.5", "Ana Cal 5"], places = { Ana = [0, 0], Ben = [4, 0], Cal = [2, 3] } }',
    '{ network = [["A", "B", 4], ["B", "C"]], arrows = true }',
    '{ network = ["A 3", "B 2", "C 4 A", "D 1 A B"], as = "jobs" }',
    '{ network = ["A 3", "B 2", "C 4 A", "D 1 A B"], as = "jobs", critical = true }',
    '{ venn = ["Soccer", "Basketball"] }',
    '{ venn = ["Soccer", "Basketball"], inside = { A = 15, AB = 7, B = 11, none = "?" } }',
    '{ venn = ["Math", "Art", "Music"], inside = { A = 12, B = 9, C = 5, AB = 4, AC = 3, BC = 2, ABC = 1, none = 6 }, shade = "(A or B) and not C" }',
    '{ venn = ["multiples of 4", "multiples of 6"], inside = { A = [4, 8, 16, 20], AB = [12, 24], B = [6, 18] } }',
    '{ venn = ["A", "B"], shade = ["A", "AB"] }',
    '{ venn = [{ en = "Even", es = "Par" }, { en = "Prime", es = "Primo" }], shade = "A ∩ B" }',
    '{ chips = [4, 6] }',
    '{ chips = [4, 6], pairs = 4 }',
    '{ chips = [0, 20] }',
    '{ algebra_tiles = "x^2 - 3x + 4" }',
    '{ algebra_tiles = ["2x + 1", "x - 2"] }',
    '{ algebra_tiles = ["2x + 3", "7"], as = "equation" }',
    '{ algebra_tiles = ["x + 2", "x + 3"], as = "product" }',
    '{ algebra_tiles = ["x + 2", "x + 3"], as = "product", inside = false }',
    '{ tree = ' + DRAWS + ' }',
    '{ tree = ' + DRAWS + ', ends = true }',
    '{ tree = [{ to = "H", then = [{ to = "H" }, { to = "T" }] }, { to = "T", then = [{ to = "H" }, { to = "T" }] }] }',
    '{ tree = [{ to = { en = "rain", es = "lluvia" }, p = "0.3" }, { to = { en = "dry", es = "seco" }, p = "?" }] }',
    '{ factor_tree = 60 }',
    '{ factor_tree = 360, split = [36, 10], blank = "ends" }',
    '{ factor_tree = 84, blank = "all" }',
    '{ mapping = [[1, 4], [2, 5], [1, 6]], names = ["Input", "Output"] }',
    '{ mapping = [["a", 1], ["b", 2]], arrows = false }',
    '{ machine = ["× 3", "+ 2"], in = 4, out = "?" }',
    '{ machine = ["?"], in = [1, 2, 3], out = [5, 10, "?"], names = ["in", "out"] }',
    '{ machine = ["- 5", "÷ 2", "^ 2"] }',
    '{ circuit = "(p and q) or not r" }',
    '{ circuit = "(p and q) nor r", inputs = { p = 1, q = 0, r = 0 }, out = "?", names = true }',
    '{ circuit = "p xor q", out = "X" }',
    '{ number_pyramid = [["?"], ["", ""], [3, 5, 4]] }',
    '{ number_pyramid = [[""], ["", ""], [3, 5, 4]], solved = true }',
    '{ number_pyramid = [[20], [8, ""], ["", 5, ""]] }',
    '{ number_pyramid = [[""], ["1/2", "3/4"]] }',
    '{ pascal = 6 }',
    '{ pascal = 8, blank = [[4, 2], [6, 3]] }',
    '{ pascal = 13, highlight = [[12, 6]] }',
])
def test_a_diagram_of_structure_is_accepted(tmp_path, figure):
    kind = figure.split()[1]
    assert kind in pack_file.load(write(tmp_path, with_box(figure)))["problem"][0]["figure"]


@pytest.mark.parametrize("figure, message", [
    ('{ network = [] }', "network is 1 to 24 roads, each its two ends and then its length"),
    ('{ network = ["A"] }', "network is 1 to 24 roads"),
    ('{ network = [["A", "B", 4, 5]] }', "network is 1 to 24 roads"),
    ('{ network = ["AB 4"], as = "tasks" }', 'as = "jobs" makes network a project'),
    ('{ network = ["AB 4"], critical = true }', 'critical goes with a network of jobs, as = "jobs".'),
    ('{ network = ["AB 4"], places = { A = [0, 0], B = [1] } }', "places says where each place of the network stands, across and then up"),
    ('{ network = ["AB 4"], arrows = "yes" }', "arrows is true or false: whether each road is an arrow from its first end to its second."),
    ('{ network = ["AB 4"], weights = 0 }', "weights is true or false: whether each road has its length written on it."),
    ('{ network = ["AB 4"], highlight = "path" }', 'highlight draws roads heavy: the ones it names by their two ends'),
    ('{ network = ["AB 4"], shortest = ["A"] }', "shortest draws the shortest way between two places heavy"),
    ('{ network = ["AB 4"], loops = true }', "a network picture takes network, places, arrows, weights, highlight, shortest, as, critical and alt only"),
    ('{ network = ["A 3"], as = "jobs" }', "a network of jobs is 2 to 12 jobs"),
    ('{ network = ["A 3", "B two A"], as = "jobs" }', "a network of jobs is 2 to 12 jobs"),
    ('{ network = ["A 3", "B 2 A"], as = "jobs", arrows = true }', "a network of jobs takes network, as and critical only."),
    ('{ network = ["A 3", "B 2 A"], as = "jobs", critical = "yes" }', "critical is true or false"),
    ('{ venn = ["A"] }', "venn names its two or three sets"),
    ('{ venn = ["A", "B", "C", "D"] }', "venn names its two or three sets"),
    ('{ venn = ["A", "a name that runs on too long"] }', "the name of a set"),
    ('{ venn = ["A", "B"], inside = { ABC = 3 } }', "The parts of this one are A, B, AB, none: AB is in both sets"),
    ('{ venn = ["A", "B", "C"], inside = { D = 3 } }', "AB is in the first two sets only, ABC in all three"),
    ('{ venn = ["A", "B"], inside = { A = [1, 2, 3, 4, 5, 6, 7, 8, 9] } }', "a list of up to 8 things that belong there"),
    ('{ venn = ["A", "B"], inside = { A = "a long label" } }', "what a part of the diagram holds"),
    ('{ venn = ["A", "B"], shade = ["C"] }', 'shade lists the parts to shade, from A, B, AB, none'),
    ('{ venn = ["A", "B"], shade = 3 }', "shade is a statement about the sets, written with A, B, C and the words and, or and not"),
    ('{ venn = ["A", "B"], total = 40 }', "a venn picture takes venn, inside, shade and alt only"),
    ('{ chips = [4] }', "chips is how many positive chips and how many negative ones, each from 0 to 20"),
    ('{ chips = [4, 21] }', "chips is how many positive chips and how many negative ones"),
    ('{ chips = [0, 0] }', "chips is how many positive chips and how many negative ones"),
    ('{ chips = [4, 6], pairs = 5 }', "pairs is how many zero pairs are ringed, a positive chip with a negative one: a whole number from 1 to 4 here"),
    ('{ chips = [0, 6], pairs = 1 }', "pairs rings zero pairs, a positive chip with a negative one, and these chips are all of one kind."),
    ('{ algebra_tiles = 5 }', "algebra_tiles is an expression in one letter"),
    ('{ algebra_tiles = ["x", "x", "x", "x", "x"] }', "or a list of up to 4 of them"),
    ('{ algebra_tiles = "x + 2", as = "product" }', "Each takes a list of two expressions."),
    ('{ algebra_tiles = ["x + 2", "x + 3"], as = "area" }', 'as = "equation" sets two expressions on the two sides of a mat'),
    ('{ algebra_tiles = ["x + 2", "x + 3"], inside = false }', 'inside is true or false: whether a product of tiles shows the tiles inside its rectangle. It goes with as = "product".'),
    ('{ match = [["1/2"], ["0.5"]], as = "text" }', "2 to 8"),
    ('{ match = [["1/2", "1/4"], ["0.25", "0.5"]], as = "words" }', 'as = "text"'),
    ('{ tree = [{ to = "R" }] }', "A point has 2 to 6 branches, a tree at most 4 stages and 16 ends"),
    ('{ tree = [{ p = "1/2" }, { to = "B", p = "1/2" }] }', "tree is its branches, each with where it leads, its chance and the branches after it"),
    ('{ tree = [{ to = "R", chance = "1/2" }, { to = "B" }] }', "tree is its branches"),
    ('{ tree = [{ to = "R", p = "a half of them" }, { to = "B" }] }', "the chance on a branch is a number or a label of at most 8 characters"),
    ('{ tree = [{ to = "a branch with a long name" }, { to = "B" }] }', "where a branch leads"),
    ('{ tree = ' + DRAWS + ', ends = "yes" }', "ends is true or false: whether the chance of each whole way through is written at its end"),
    ('{ tree = [' + ", ".join('{ to = "a", then = [{ to = "x" }, { to = "y" }, { to = "z" }, { to = "w" }] }' for n in range(5)) + '] }', "a tree is drawn with at most 16 ends."),
    ('{ factor_tree = 3 }', "factor_tree is the whole number at the top of the tree, from 4 to 100000"),
    ('{ factor_tree = "60" }', "factor_tree is the whole number at the top of the tree"),
    ('{ factor_tree = 60, split = [60] }', "split says how the number at the top is split first, two whole numbers above 1 whose product it is"),
    ('{ factor_tree = 60, blank = "primes" }', 'blank leaves numbers of the tree out, to write in: blank = "ends" its prime factors, or blank = "all" everything under the top.'),
    ('{ mapping = [] }', "mapping is 1 to 12 pairs, each an input and its output"),
    ('{ mapping = [[1, 2, 3]] }', "mapping is 1 to 12 pairs"),
    ('{ mapping = [[1, ""]] }', "each input and each output of a mapping is written out: none is empty."),
    ('{ mapping = [[1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1], [8, 1], [9, 1]] }', "a mapping diagram has at most 8 different inputs."),
    ('{ mapping = [[1, 4]], names = ["Input"] }', 'names is what is written over the two ovals, such as names = ["Input", "Output"].'),
    ('{ mapping = [[1, 4]], arrows = "no" }', "arrows is true or false: whether the arrows are drawn. With arrows = false the student draws them."),
    ('{ machine = [] }', "machine is 1 to 4 rules in turn, each a sign and a number"),
    ('{ machine = ["× 3", "+ 2", "- 1", "÷ 2", "+ 5"] }', "machine is 1 to 4 rules in turn"),
    ('{ machine = ["× 3"], in = [1, 2], out = 6 }', "in and out are one number each, or two lists of the same length"),
    ('{ machine = ["× 3"], in = [1, 2], out = [3, 6, 9] }', "in and out are one number each, or two lists of the same length"),
    ('{ machine = ["× 3"], in = [1, 2, 3, 4, 5, 6, 7] }', "in is one number, or a list of up to 6, one under another."),
    ('{ machine = ["× 3"], in = "a great many" }', "what goes in is a number or a label of at most 10 characters"),
    ('{ machine = ["× 3"], names = ["in"] }', "names is what is written over what goes in and over what comes out"),
    ('{ circuit = "p" }', "circuit is a statement of logic, as a check gives it to Logic"),
    ('{ circuit = "p and q", inputs = { p = 2 } }', "inputs gives inputs of the circuit their values, 0 or 1"),
    ('{ circuit = "p and q", inputs = { pq = 1 } }', "inputs gives inputs of the circuit their values, 0 or 1"),
    ('{ circuit = "p and q", out = "the output" }', "what is written where the circuit ends"),
    ('{ circuit = "p and q", names = "all" }', "names is true or false: whether each gate has its name written in it."),
    ('{ number_pyramid = [[1]] }', "number_pyramid is its rows of bricks from the top down, 2 to 6 rows with one brick more in each"),
    ('{ number_pyramid = [[""], [3, 5, 4]] }', "number_pyramid is its rows of bricks from the top down"),
    ('{ number_pyramid = [[""], ["", ""]] }', "a number pyramid gives some of its bricks. This one gives none."),
    ('{ number_pyramid = [[""], [3, "five"]] }', "a brick"),
    ('{ number_pyramid = [[""], [3, 5]], solved = 1 }', "solved is true or false: whether the page writes in every empty brick, as on a key."),
    ('{ pascal = 1 }', "pascal is how many rows of Pascal's triangle to draw, from 2 to 13"),
    ('{ pascal = 14 }', "pascal is how many rows of Pascal's triangle to draw"),
    ('{ pascal = 6, blank = [[6, 2]] }', "blank leaves numbers out, to write in, up to 12 of them, each by its row and its place in the row, both counted from 0"),
    ('{ pascal = 6, highlight = [[4, 5]] }', "highlight tints numbers, up to 12 of them"),
    ('{ pascal = 6, rows = 6 }', "a pascal picture takes pascal, blank, highlight and alt only"),
])
def test_a_broken_diagram_of_structure_is_refused_with_a_reason(tmp_path, figure, message):
    with pytest.raises(pack_file.PackError, match=re.escape(message)):
        pack_file.load(write(tmp_path, with_box(figure)))


@pytest.mark.parametrize("figure, answer", [
    ('{ match = [["2(x + 3)", "x + x", "3/4"], ["2x", "0.75", "2x + 6"]], as = "text" }', "3, 1, 2"),
    ('{ match = [["1/2", "1/4"], ["0.25", "0.5", "0.75"]], as = "text" }', "2, 1"),
    ('{ match = [["x^{2}", "\\\\sqrt{9}"], ["3", "x \\\\cdot x"]], as = "text" }', "2, 1"),
])
def test_written_things_to_match_are_accepted_with_an_answer_that_says_which_goes_with_which(tmp_path, figure, answer):
    body = GOOD.replace('answer = "1 2/5"\n', f'answer = "{answer}"\nfigure = {figure}\n')
    assert pack_file.load(write(tmp_path, body))["problem"][0]["figure"]["as"] == "text"


@pytest.mark.parametrize("figure, answer, message", [
    ('{ match = [["1/2", "1/4"], ["0.25", "0.5"]], as = "text" }', "1 2/5", "its picture is two columns to match, so its answer gives one number for each thing on the left"),
    ('{ match = [["1/2", "1/4"], ["0.25", "0.5"]], as = "text" }', "2, 3", "its picture is two columns to match"),
    ('{ match = [["1/2", "a label that runs on and on, too long to print"], ["0.25", "0.5"]], as = "text" }', "2, 1", "30"),
])
def test_written_things_to_match_with_an_answer_that_does_not_fit_them_are_refused(tmp_path, figure, answer, message):
    body = GOOD.replace('answer = "1 2/5"\n', f'answer = "{answer}"\nfigure = {figure}\n')
    with pytest.raises(pack_file.PackError, match=re.escape(message)):
        pack_file.load(write(tmp_path, body))


STRUCTURE = Path(__file__).resolve().parent / "fixtures" / "structure_pack.toml"


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_answer_checker_confirms_answers_read_from_diagrams_of_structure():
    # A tree with its chances and one with the chance of each way on the key, a Venn diagram of two sets and one of
    # three with parts shaded, a network with its shortest tree and its shortest way, chips with their zero pairs,
    # a product of algebra tiles, two columns to match, a factor tree, a mapping diagram, a function machine run
    # backwards, a logic circuit, a number pyramid, Pascal's triangle and a network of jobs.
    done = checked(STRUCTURE)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "16 of 16 answers confirmed." in done.stdout and "look" not in done.stdout, done.stdout
    for line in ("  ok    example", "  ok    differ   (the gap gives 4/15)", "  ok    neither   (the gap gives 0)", "  ok    shaded   (the gap gives 31)", "  ok    tree", "  ok    way   (the gap gives 23)",
                 "  ok    chips   (the gap gives 2)", "  ok    product   (the gap gives x^{2} + 6)", "  ok    pairs", "  ok    primes", "  ok    function", "  ok    machine   (the gap gives 44)",
                 "  ok    circuit   (the gap gives 0)", "  ok    top   (the gap gives 12)", "  ok    pascal   (the gap gives 6)", "  ok    project"):
        assert line in done.stdout, (line, done.stdout)


TOP = 'figure = { number_pyramid = [["?"], ["", ""], [3, 5, 4]] }'
TOP_KEY = 'key_figure = { number_pyramid = [[""], ["", ""], [3, 5, 4]], solved = true }'
GATES = 'figure = { circuit = "(p and q) nor r", inputs = { p = 1, q = 0, r = 0 }, out = "?", names = true }'
RULES = 'figure = { machine = ["× 3", "+ 2"], in = "?", out = 14 }'


@pytest.mark.data("standards:us-fl.best-math-2025")
@pytest.mark.parametrize("old, new, said", [
    # A tree whose chances do not add up, a set the diagram does not have, and a part it does not have.
    ('p = "3/5" }, { to = "B", p = "2/5" }] }, { to = "B", p = "2/6", then = [{ to = "R", p = "4/5" }, { to = "B", p = "1/5" }] }] }\nkey_figure',
     'p = "3/5" }, { to = "B", p = "1/5" }] }, { to = "B", p = "2/6", then = [{ to = "R", p = "4/5" }, { to = "B", p = "1/5" }] }] }\nkey_figure',
     "The worksheet's picture: the branches after R have chances of 3/5 and 1/5, which add up to 4/5 and not to 1."),
    ('shade = "(A or B) and not C"', 'shade = "(A or D) and not C"', "The worksheet's picture: shade speaks of D, and the sets of this diagram are A, B and C, in the order they are named."),
    ('inside = { A = 15, AB = 7, B = 11, none = "?" }', 'inside = { A = 15, AB = 7, B = 11, ABC = "?" }', "Problem neither: inside says what each part of the diagram holds"),
    # A road and a place the network does not have, and a job that waits on one that is not there.
    ('highlight = "tree"', 'highlight = ["AE"]', "key_figure: highlight names a road from A to E, and the network has none."),
    ('shortest = ["A", "E"]', 'shortest = ["A", "Z"]', 'key_figure: shortest marks the shortest way between two places. This network has no place named "Z". Its places are A, B, C, D, E, F.'),
    ('"G 1 E F"], as = "jobs" }', '"G 1 E Z"], as = "jobs" }', "The worksheet's picture: the jobs of the network cannot be set out. The job G waits on Z, which is not one of the jobs."),
    # Chips and tiles the page cannot draw.
    ('figure = { chips = [4, 6] }', 'figure = { chips = [4, 26] }', "Problem chips: chips is how many positive chips and how many negative ones, each from 0 to 20"),
    ('key_figure = { chips = [4, 6], pairs = 4 }', 'key_figure = { chips = [4, 6], pairs = 5 }', "Problem chips, key_figure: pairs is how many zero pairs are ringed"),
    ('figure = { algebra_tiles = ["x + 2", "x + 3"], as = "product", inside = false }', 'figure = { algebra_tiles = ["x^2 + 2", "x + 3"], as = "product", inside = false }',
     "The worksheet's picture: the two sides of a product of tiles are each at most 4 of the letter and 9 units, with no square, and x^2 + 2 is more."),
    # Things to match that have no match, and an answer that joins them wrong.
    ('"0.75", "2x + 6"]], as = "text" }', '"0.8", "2x + 6"]], as = "text" }', 'check could not be used. pairing: nothing in the second column is equal to thing 3 of the first, "3/4".'),
    ('answer = "3, 1, 2"', 'answer = "1, 3, 2"', "The pack states 1, 3, 2 and check gives 3, 1, 2: the same answers in another order."),
    # A factor tree of a prime, and a first split that is not one.
    ('figure = { factor_tree = 84, blank = "all" }', 'figure = { factor_tree = 83, blank = "all" }', "The worksheet's picture: 83 is prime, so a factor tree of it has nothing to split."),
    ('key_figure = { factor_tree = 84 }', 'key_figure = { factor_tree = 84, split = [5, 17] }', "key_figure: split says how 84 is split first: two whole numbers above 1 whose product is 84, as split = [2, 42]."),
    ('figure = { mapping = [[1, 4], [2, 5], [1, 6]], names = ["Input", "Output"] }', 'figure = { mapping = [[1, 4], [2, 5], [1, 6, 7]], names = ["Input", "Output"] }', "Problem function: mapping is 1 to 12 pairs"),
    # A rule that is none, a machine that shows what its rules do not give, and a key that writes another number.
    (RULES, RULES.replace('"+ 2"', '"plus 2"'), 'The worksheet\'s picture: a rule of the machine is a sign and a number: ["× 3", "+ 2"]. The signs are + - × ÷ and ^. "plus 2" is not one.'),
    (RULES, RULES.replace('in = "?"', "in = 5"), "The worksheet's picture: the machine shows 5 going in and 14 coming out, and its rules turn 5 into 17."),
    ('key_figure = { machine = ["× 3", "+ 2"], in = "{}", out = 14 }', 'key_figure = { machine = ["× 3", "+ 2"], in = "{}", out = 15 }', "key_figure: the machine shows 4 going in and 15 coming out, and its rules turn 4 into 14."),
    # A statement with no gate, a value for an input the circuit does not have, and an output its gates do not give.
    (GATES, GATES.replace("nor r", "-> r"), "The worksheet's picture: a circuit has no gate for if-then. Write the statement with not, and, or, xor, nand and nor: p -> q is (not p) or q."),
    (GATES, GATES.replace("r = 0", "s = 0"), "The worksheet's picture: inputs gives a value for s, and the circuit has no input of that name. Its inputs are p, q and r."),
    (GATES, GATES.replace('out = "?"', "out = 0"), "The worksheet's picture: the circuit shows an output of 0, and with these inputs its gates give 1."),
    # Bricks that leave more than one pyramid, bricks no pyramid has, and a key that types in a brick that is wrong.
    (TOP, TOP.replace("[3, 5, 4]", '[3, "", 4]'), "check could not be used. bricks: these bricks do not settle the others: more than one pyramid has them. Give one more brick."),
    (TOP_KEY, TOP_KEY.replace('[[""]', "[[16]"), "key_figure: no number pyramid has these bricks: each brick is the sum of the two under it."),
    (TOP_KEY, 'key_figure = { number_pyramid = [["{}"], [9, 8], [3, 5, 4]] }', "key_figure: no number pyramid has these bricks: a brick of row 2 is 9, and the two under it add up to 8."),
    (TOP_KEY, 'key_figure = { number_pyramid = [[17], [8, 9], [3, 5, 4]] }', 'Problem top: its key_figure has 17 where the picture on the worksheet has \'?\', and that is the answer, typed in by hand. Write "{}" there'),
    ('figure = { pascal = 6, blank = [[5, 2]] }', 'figure = { pascal = 6, blank = [[6, 2]] }', "Problem pascal: blank leaves numbers out, to write in"),
    # A stated answer that is not what the diagram gives.
    ('answer = "33"', 'answer = "35"', "The pack states 35 but cross_check gives 33."),
    ('answer = "no"', 'answer = "yes"', "The pack states yes but check gives no."),
    ('answer = "17"', 'answer = "12"', "The pack states 12 but check gives 17."),
])
def test_a_diagram_the_kit_cannot_hold_to_what_it_shows_is_not_confirmed(tmp_path, old, new, said):
    body = STRUCTURE.read_text(encoding="utf-8")
    assert body.count(old) == 1, old
    done = checked(write(tmp_path, body.replace(old, new)))
    assert done.returncode == 1 and said in done.stdout, done.stdout
    assert "Do not hand this pack out." in done.stdout or "PACK NOT READY" in done.stdout or "look at it again before you build the page" in done.stdout, done.stdout


@pytest.mark.data("standards:us-fl.best-math-2025")
@pytest.mark.parametrize("key", [
    'key_figure = { number_pyramid = [["{}"], ["", ""], [3, 5, 4]] }',
    'key_figure = { number_pyramid = [["{}"], [8, 9], [3, 5, 4]] }',
    'key_figure = { number_pyramid = [["{}"], ["", ""], [3, 5, 4]], solved = true }',
])
def test_a_key_that_writes_the_answer_or_the_bricks_into_its_pyramid_is_confirmed(tmp_path, key):
    # The brick that holds the answer is a brick of the pyramid, and bricks the worksheet's bricks settle are worked
    # out by the kit: a key that types them in right has typed in nothing that was not checked.
    body = STRUCTURE.read_text(encoding="utf-8")
    assert body.count(TOP_KEY) == 1
    done = checked(write(tmp_path, body.replace(TOP_KEY, key)))
    assert done.returncode == 0 and "16 of 16 answers confirmed." in done.stdout and "look" not in done.stdout, done.stdout + done.stderr


# --- number and measurement pictures for the younger grades ---

@pytest.mark.parametrize("figure", [
    '{ line = ["9:45", "11:20"], labels = "all", points = [["9:45", "start"]], hops = [["9:45", "10:00", "15"]] }',
    '{ line = ["11:30", "1:30"], step = 30, labels = "all" }',
    '{ line = ["13:00", "18:00"], step = 30, labels = ["13:00", "18:00"] }',
    '{ line = ["9:00", "11:00"], step = 15, shade = [["9:30", "10:15"]] }',
    '{ line = [0, 20], step = 4, labels = "all", double = [0, 5], double_labels = [0, 1, 2, 3, 4], double_blank = [5], names = ["eggs", "cups"] }',
    '{ line = [0, 60], step = 10, labels = "all", blank = [40], double = [0, 9], double_labels = "all", double_unit = "$", names = ["miles", "cost"] }',
    '{ line = [0, 20], step = 5, labels = "all", unit = "$" }',
    '{ line = [-20, 10], step = 5, labels = "all", upright = true, points = [[-12, "diver"]] }',
    '{ line = [0, 100], step = 10, labels = "all", unit = "%", blank = [30, 70] }',
    '{ line = [-3, 3], step = "1/4", points = [-2, "-1 1/2", "-3/4", 0, "0.5", "1 1/4", 2, "2.5", "-2.75", "2.75", "0.25", "-0.25"] }',
    '{ clock = "7:15 p.m." }', '{ clock = "15:40" }', '{ clock = "10:05 a.m.", as = "digital" }', '{ clock = "", as = "digital" }',
    '{ money = ["penny", "half dollar", "dollar coin", 5] }', '{ money = ["quarter", "dime"], values = false }',
    '{ money = ["€2", "50c", 5], currency = "euro" }', '{ money = ["£1", "20p", 10], currency = "pound" }',
    '{ ruler = 30, unit = "cm" }', '{ ruler = 4, marks = "1/16", measure = [1, "2 5/16"], as = "paperclip" }',
    '{ ruler = 6, life_size = "in", marks = "1/8", measure = [0, "2 3/8"], as = "crayon" }', '{ ruler = 15, life_size = "cm", marks = "1/10" }',
    '{ ruler = 30, unit = "cm", measure = [[0, 17], [0, 9]], as = ["green leaf", "fish"] }',
    '{ span = 5, of = "crayon", with = "cube" }', '{ span = 12 }',
    '{ shaded = "3/4", as = "grid" }', '{ shaded = "0.37" }', '{ shaded = "45%" }', '{ shaded = "43/100" }', '{ shaded = "1.25" }',
    '{ shaded = "5/6", as = "grid", across = 2 }', '{ shaded = "3/4", as = "square" }', '{ shaded = "5/6", as = "triangle" }',
    '{ shaded = "1/4", unequal = true }', '{ shaded = "1/3", as = "circle", unequal = true }',
    '{ fraction_wall = [1, 2, 3, 4, 5, 6, 8, 10, 12], shade = ["1/6", "1/8"] }', '{ fraction_wall = [1, 2, 4], labels = "first" }',
    '{ area_model = [23, 14] }', '{ area_model = ["x + 3", "x + 2"], products = true }', '{ area_model = ["2/3", "1/4"] }',
    '{ area_model = [[10, 10, 3], 6] }', '{ area_model = [23, 14], as = "lattice" }', '{ area_model = ["2.4", "1 1/2"] }',
    '{ thermometer = 23, scale = [-10, 40], marks = 5, unit = "°C" }', '{ thermometer = "", scale = [0, 50] }',
    '{ beaker = 350, scale = [0, 500], step = 100, marks = 4, unit = "mL" }', '{ beaker = "1.5", scale = [0, 2], step = "0.5" }',
    '{ dial = "3.5", scale = [0, 10], marks = 2, unit = "kg", as = "scale" }', '{ dial = "", scale = [0, 120], step = 20 }',
    '{ balance = [["apple"], ["cube", "cube", "cube"]], tilt = "left" }', '{ balance = [["x", "x", "1"], ["7"]] }',
    '{ calendar = "2027-03", marked = [12, 25] }', '{ calendar = "2026-08", start = "monday" }', '{ calendar = [30, "wednesday"], title = "June" }',
    '{ dice = 5 }', '{ dice = [1, 2, 3, 4, 5, 6] }', '{ domino = [3, 5] }', '{ domino = [[3, 5], [0, 9]] }',
    '{ fingers = 7 }', '{ fingers = 0, hands = 2 }', '{ beads = [7, 5] }', '{ cube_train = [2, 3, 1], upright = true }',
    '{ trace = 3, times = 5 }', '{ trace = "A" }', '{ growing = [[1], [1, 2], [1, 2, 3], "?"] }', '{ growing = [[1], [1, 3, 1]], align = "middle", labels = false }',
    '{ objects = [3, 0], as = "apple" }', '{ objects = 0 }', '{ path = 10, from = 20, step = -1, missing = [17, 16] }', '{ path = 12, from = 5, step = 5 }',
    '{ shape = [[0, 0], [4, 0], [4, 3], [1, 4]], open = true }', '{ shape = [[0, 0], [4, 0], [5, 3], [2, 5], [0, 3]], curved = true }',
    '{ shape = [[0, 0], [2, 0], [4, 0]], open = true }', '{ tally = 47 }', '{ tally = [["dogs", 52], ["cats", 60]] }',
])
def test_a_picture_for_the_younger_grades_is_accepted(tmp_path, figure):
    kind = figure.split()[1]
    assert kind in pack_file.load(write(tmp_path, with_box(figure)))["problem"][0]["figure"]


@pytest.mark.parametrize("figure, message", [
    ('{ line = ["9:45", "11:20"], step = 7 }', "From 9:45 to 11:20 in steps of 7 minutes does not"),
    ('{ line = ["9:45", "11:20"], points = ["8:00"] }', "the point 8:00 is not between 9:45 and 11:20"),
    ('{ line = ["9:45", "11:20"], points = [3] }', 'this line runs from one time to another, so the point is a time on it, such as "9:45", not 3'),
    ('{ line = ["9:45", "11:20"], unit = "$" }', "a line of times takes no unit"),
    ('{ line = [0, 20], step = 4, double = [0, 5], double_labels = ["2.5"] }', "the label 2.5 is not on a tick of the second scale"),
    ('{ line = [0, 20], step = 4, double = [0, 5], points = [4] }', "a double number line is two scales and their numbers. It takes no points"),
    ('{ line = [0, 20], step = 4, double = [3, 3] }', "the two ends of the second scale are different numbers"),
    ('{ line = [0, 20], step = 4, double_labels = "all" }', "double_labels goes with double"),
    ('{ line = [0, 20], step = 5, unit = "dollars" }', "unit is written with every number of the line"),
    ('{ line = [-20, 10], step = 5, upright = "yes" }', "upright is true or false"),
    ('{ line = [0, 100], step = 10, blank = [35] }', "each number in blank is on a tick of its scale, and is listed once"),
    ('{ line = [0, 100], step = 10, blank = [30, 30] }', "each number in blank is on a tick of its scale, and is listed once"),
    ('{ line = [-3, 3], step = "1/4", points = [-3, -2, -1, 0, 1, 2, 3, "0.5", "1.5", "2.5", "-0.5", "-1.5", "-2.5"] }', "points is up to 12 dots on the line"),
    ('{ clock = "13:05 p.m." }', "clock is a time, in quotes"),
    ('{ clock = "", as = "lcd" }', 'as = "digital" shows the time on a display'),
    ('{ money = ["£1", 1], currency = "pound" }', "a note is 5, 10, 20 or 50, a number of pounds. Not 1"),
    ('{ money = ["quarter"], currency = "euro" }', "a coin is 1c, 2c, 5c, 10c, 20c, 50c, €1 or €2"),
    ('{ money = ["quarter"], currency = "yen" }', "currency is whose money it is: dollar, euro or pound"),
    ('{ money = ["quarter"], values = "no" }', "values is true or false"),
    ('{ ruler = 31 }', "a whole number from 1 to 30"),
    ('{ ruler = 30, marks = "1/16" }', "a ruler has at most 320 marks, and 30 units marked in parts of 1/16 has 480"),
    ('{ ruler = 16, life_size = "cm" }', "a ruler at its true size is at most 15 cm long"),
    ('{ ruler = 6, life_size = "mm" }', "life_size prints the ruler at its true size"),
    ('{ ruler = 6, as = "crayon" }', "as says what thing is laid along the ruler, so it goes with measure"),
    ('{ span = 13 }', "span is how many units long the thing is, a whole number from 1 to 12"),
    ('{ span = 4, of = "dragon" }', "of is the thing that is measured"),
    ('{ span = 4, with = 3 }', "with is the unit it is measured with, a thing by name"),
    ('{ shaded = "43/100", as = "bar" }', "A whole has at most 24 parts, or 100 on a grid"),
    ('{ shaded = "0.375" }', "a decimal of tenths or hundredths"),
    ('{ shaded = "5/6", as = "grid", across = 4 }', "across is how many columns the grid has, a whole number that the parts fill in whole rows"),
    ('{ shaded = "5/6", across = 2 }', 'across is how many columns a grid has, so it goes with as = "grid"'),
    ('{ shaded = "2/3", as = "square" }', "a square is cut from its middle to its corners and to the middles of its sides, into 1, 2, 4 or 8 equal parts. Not 3"),
    ('{ shaded = "1/4", as = "star" }', "as is how the whole is cut: bar, strips, circle, grid, triangle, square, pentagon, hexagon or octagon"),
    ('{ shaded = "1/4", unequal = "yes" }', "unequal is true or false"),
    ('{ fraction_wall = [1] }', "It has 2 to 12 rows, each once"),
    ('{ fraction_wall = [1, 2, 2] }', "It has 2 to 12 rows, each once"),
    ('{ fraction_wall = [1, 2, 17] }', "from 1 to 16"),
    ('{ fraction_wall = [1, 2, 4], shade = ["1/3"] }', "Each is a row of this wall, named once"),
    ('{ fraction_wall = [1, 2, 4], shade = ["1/4", "3/4"] }', "Each is a row of this wall, named once"),
    ('{ fraction_wall = [1, 2, 4], labels = "some" }', 'labels is true, false or "first"'),
    ('{ area_model = [23] }', "area_model is the two things multiplied, [across, down]"),
    ('{ area_model = [23, [1, 2, 3, 4, 5]] }', "a list of 1 to 4 parts"),
    ('{ area_model = [23, 14], as = "grid" }', 'as = "lattice" draws the lattice of digits of two whole numbers'),
    ('{ area_model = ["x + 3", 14], as = "lattice" }', "a lattice multiplies two whole numbers of up to 4 digits"),
    ('{ area_model = [23, 14], products = "yes" }', "products is true or false"),
    ('{ thermometer = 23 }', "a thermometer has a scale: scale = [low, high]"),
    ('{ thermometer = 50, scale = [-10, 40] }', "the reading 50 is not on the scale, which runs from -10 to 40"),
    ('{ thermometer = 20, scale = [40, -10] }', "scale is [low, high], the smaller number first"),
    ('{ beaker = 300, scale = [0, 500], step = 30 }', "from 0 to 500 in steps of 30 does not"),
    ('{ beaker = 300, scale = [0, 500], marks = 11 }', "marks is how many parts smaller marks cut each step into"),
    ('{ dial = 3, scale = [0, 10], as = "clock" }', 'as = "scale" draws the dial as a weighing scale'),
    ('{ dial = 3, scale = [0, 10], unit = "kilograms" }', "the unit of a dial"),
    ('{ balance = [["apple"]] }', "balance is what lies in its two pans, [left, right]"),
    ('{ balance = [[], []] }', "balance is what lies in its two pans, [left, right]"),
    ('{ balance = [["apple"], ["cube"]], tilt = "down" }', 'tilt is the side of the balance that goes down, "left" or "right"'),
    ('{ calendar = "2027-13" }', 'calendar is a month of a year, calendar = "2027-03"'),
    ('{ calendar = [32, "monday"] }', 'calendar is a month of a year, calendar = "2027-03"'),
    ('{ calendar = [30, "someday"] }', 'calendar is a month of a year, calendar = "2027-03"'),
    ('{ calendar = "2027-02", marked = [30] }', "marked is up to 10 days of the month to ring, each from 1 to 28 and once"),
    ('{ calendar = "2027-02", start = "tuesday" }', 'start is the day each week of the calendar begins on, "sunday" or "monday"'),
    ('{ dice = 7 }', "dice is the dots on a die, 1 to 6"),
    ('{ dice = [1, 2, 3, 4, 5, 6, 1] }', "a list of up to six dice"),
    ('{ domino = [3, 10] }', "domino is the dots on its two halves, each 0 to 9"),
    ('{ domino = [3] }', "domino is the dots on its two halves, each 0 to 9"),
    ('{ fingers = 11 }', "fingers is how many fingers are held up, a whole number from 0 to 10"),
    ('{ fingers = 7, hands = 1 }', "One hand holds up at most 5 fingers"),
    ('{ beads = [12, 12] }', "a string holds at most 20 beads, and this one has 24"),
    ('{ beads = 0 }', "beads is how many beads are on the string"),
    ('{ cube_train = [4, 3], upright = 1 }', "upright is true or false"),
    ('{ cube_train = [10, 11] }', "a train holds at most 20 cubes, and this one has 21"),
    ('{ trace = "two words" }', "trace is what the child goes over with a pencil"),
    ('{ trace = 3, times = 9 }', "times is how many times it is printed along the line to go over"),
    ('{ trace = "12345", times = 3 }', "at most 12 characters in all"),
    ('{ growing = [[1]] }', "growing is 2 to 6 figures of a pattern that grows"),
    ('{ growing = [[1], "?", "?"] }', "a pattern that grows shows at least two figures before it asks for one"),
    ('{ growing = [[1], [1, 11]] }', "A figure has up to 10 columns of 0 to 10 tiles"),
    ('{ growing = [[1], [1, 2]], align = "top" }', 'align is where each column of tiles stands: "bottom", on one line, or "middle"'),
    ('{ objects = [3, 0], scatter = true }', "an empty group is an empty plate"),
    ('{ objects = -1 }', "objects is a whole number from 0 to 20"),
    ('{ path = 10, from = -1 }', "from is the number in the first box of the path, a whole number from 0 to 1000"),
    ('{ path = 10, step = 0 }', "step is how far each box is from the one before"),
    ('{ path = 10, from = 5, step = -1 }', "this path counts back past 0, to -4"),
    ('{ path = 10, from = 20, step = -1, missing = [5] }', "each a number of the path (20 to 11) and each once, such as missing = [19, 11]"),
    ('{ shape = [[0, 0], [4, 0], [4, 3]], open = "yes" }', "open is true or false"),
    ('{ shape = [[0, 0], [4, 0], [4, 3]], curved = true, sides = ["a", "b", "c"] }', "a curved figure is one to look at and to sort. It takes no sides and no grid"),
    ('{ shape = [[0, 0], [2, 0], [4, 0]] }', "the shape encloses nothing"),
    ('{ tally = 61 }', "tally is a whole number from 1 to 60"),
    ('{ strip = [{ parts = [[1, "1"]] }, { parts = [[1, "1"]] }, { parts = [[1, "1"]] }, { parts = [[1, "1"]] }, { parts = [[1, "1"]] }, { parts = [[1, "1"]] }, { parts = [[1, "1"]] }] }', "strip is one to six rows"),
])
def test_a_broken_picture_for_the_younger_grades_is_refused_with_a_reason(tmp_path, figure, message):
    with pytest.raises(pack_file.PackError, match=re.escape(message)):
        pack_file.load(write(tmp_path, with_box(figure)))


@pytest.mark.parametrize("figure, answer, message", [
    ('{ pick = [{ label = "three" }, { label = "five" }, { label = "3:00" }] }', "1", None),
    ('{ pick = [{ line = [0, 10], points = [7] }, { line = [0, 10], points = [4] }] }', "1", None),
    ('{ match = [[{ clock = "3:00" }, { clock = "6:30" }], [{ label = "6:30" }, { label = "3:00" }]] }', "2, 1", None),
    ('{ pattern = [2, 4, 6, "?", 10, "?"] }', "8, 12", None),
    ('{ pick = [{ box = [4, 3, 2] }, { box = [3, 3, 3] }] }', "2", None),
    ('{ pick = [{ label = "" }, { label = "five" }] }', "1", "a thing to pick or to match that is written says something"),
    ('{ pick = [{ label = "three", at = [1, 1] }, 4] }', "1", "a thing to pick or to match is a thing by name"),
    ('{ pattern = [2, 4, 6, "?"] }', "eight", 'its picture is a pattern with 1 "?"'),
    ('{ pattern = [2, "star", 6, "?"] }', "8", "a pattern is things or it is numbers, not both in one row"),
])
def test_written_things_and_numerals_are_things_a_child_picks_matches_or_continues(tmp_path, figure, answer, message):
    body = acted(figure, answer)
    if message is None:
        assert pack_file.load(write(tmp_path, body))["problem"][0]["figure"]
    else:
        with pytest.raises(pack_file.PackError, match=re.escape(message)):
            pack_file.load(write(tmp_path, body))


TOOLS = Path(__file__).resolve().parent / "fixtures" / "tools_pack.toml"


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_answer_checker_confirms_answers_read_from_tools_money_time_and_parts_of_a_whole():
    # A line of times, a double number line, a clock in the evening, coins of the dollar and of the pound, units laid
    # end to end, hundredths, a fraction wall, area models of numbers, expressions and fractions and a lattice, a
    # thermometer, a jug, a scale, a balance, a calendar, a pattern that grows, dice and a path that counts back.
    done = checked(TOOLS)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "21 of 21 answers confirmed." in done.stdout and "look" not in done.stdout, done.stdout
    for line in ("  ok    example", "  ok    minutes", "  ok    evening", "  ok    coins   (the gap gives 4)", "  ok    pence   (the gap gives 5)",
                 "  ok    partial   (the gap gives 212)", "  ok    binomials", "  ok    lattice", "  ok    jug   (the gap gives 350)", "  ok    friday", "  ok    back"):
        assert line in done.stdout, (line, done.stdout)


@pytest.mark.data("standards:us-fl.best-math-2025")
@pytest.mark.parametrize("old, new, message", [
    # A check that reads the clock's hour and not the time on a 24-hour clock gives the 12-hour hour.
    ("""check = 'Time(figure.clock).as("24")'""", """check = '''\nlet t = Time(figure.clock)\njoin([t.hour, t.minute], ":")\n'''""", "The pack states 19:15 but check gives 7:15."),
    # The worksheet's area model says 23 × 14, so an answer the cells do not add up to is stopped.
    ('answer = "322"', 'answer = "312"', "The pack states 312 but check gives 322."),
    # A reading off the scale of its tool is no picture.
    ('figure = { dial = "3.5", scale = [0, 10], marks = 2, unit = "kg", as = "scale" }', 'figure = { dial = "13.5", scale = [0, 10], marks = 2, unit = "kg", as = "scale" }', "the reading 13.5 is not on the scale"),
])
def test_a_tool_or_a_model_that_does_not_bear_the_answer_out_is_not_confirmed(tmp_path, old, new, message):
    body = TOOLS.read_text(encoding="utf-8")
    assert body.count(old) == 1, old
    done = checked(write(tmp_path, body.replace(old, new)))
    assert done.returncode != 0 and message in done.stdout + done.stderr, done.stdout + done.stderr


# ---------- reasons: proofs, shapes by name, patterns to ring, angles known by a number ----------

REASONS = Path(__file__).resolve().parent / "fixtures" / "reasoning_pack.toml"
RINGS = Path(__file__).resolve().parent / "fixtures" / "rings_pack.toml"


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_reasons_and_rings_packs_load_and_every_answer_and_proof_in_them_is_confirmed():
    for path, count in ((REASONS, 7), (RINGS, 3)):
        pack_file.load(path)
        done = checked(path)
        assert done.returncode == 0 and f"{count} of {count} answers confirmed." in done.stdout, done.stdout + done.stderr


@pytest.mark.parametrize("old, new, message", [
    ('proof_show = "statements"', 'proof_show = "statements"\nanswer = "x"', r"is a proof: .* Take out answer"),
    ('proof_show = "statements"', 'proof_show = "both"', r"proof_show is what the worksheet prints"),
    ('''  ['\\(\\angle 1 \\cong \\angle 3\\)', "Definition of congruent angles"],''', '''  ['\\(\\angle 1 \\cong \\angle 3\\)'],''', r"proof is two to 24 lines"),
    ('''  ['\\(AB = CB\\)', "Given"],''', '''  ['\\(AB = CB\\)', ""],''', r"the reason on line 1 of the proof is words or math"),
    ('''prove = '\\(\\angle 1 \\cong \\angle 3\\)'\n''', "", r"Problem 1 has no prove"),
    ('''figure = { shape = "hexagon" }''', '''figure = { shape = "dragon" }''', r"a regular polygon by name: triangle"),
    ('''figure = { shape = "hexagon" }''', '''figure = { shape = "hexagon", grid = true }''', r"takes sides and symmetry, and no grid"),
    ('''key_figure = { shape = "hexagon", symmetry = true }''', '''key_figure = { shape = [[0, 0], [4, 0], [2, 3]], open = true, symmetry = true }''', r"closed"),
    ('''{ angle = "AOC", name = "1" }''', '''{ angle = "AOC", name = "1", label = "1" }''', r"a name or a label, not both"),
])
def test_a_proof_a_shape_by_name_or_an_angle_name_that_is_not_well_formed_is_refused(tmp_path, old, new, message):
    body = REASONS.read_text(encoding="utf-8")
    assert body.count(old) == 1, old
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, body.replace(old, new)))


@pytest.mark.parametrize("old, new, message", [
    ('"heart", "heart"], ask = "unit" }', '"heart", "?"], ask = "unit" }', r'shows every thing, with no "\?"'),
    ('ask = "unit" }', 'ask = "repeat" }', r'ask is "unit" or "mistake"'),
    ('ask = "unit" }', 'ask = "unit", ring = "unit" }', r"and no ring"),
    ('answer = "star, heart, heart"', 'answer = "heart, star, heart"', r"names the things of that part, as the pattern starts"),
    ('answer = "5"', 'answer = "9"', r"the place of that thing, counted from 1"),
    ('ring = "unit" }', 'ring = "all" }', r'ring is "unit"'),
    ('"heart", "?"], ring', '"heart", "heart"], ring', r"answer names the thing that goes at each one"),
])
def test_a_pattern_to_ring_that_is_not_well_formed_is_refused(tmp_path, old, new, message):
    body = RINGS.read_text(encoding="utf-8")
    assert body.count(old) == 1, old
    with pytest.raises(pack_file.PackError, match=message):
        pack_file.load(write(tmp_path, body.replace(old, new)))


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_young_sheet_takes_no_proof_and_a_pattern_takes_up_to_twelve_things(tmp_path):
    body = RINGS.read_text(encoding="utf-8")
    asked = 'answer = "heart"\ncheck = \'Pattern(figure.pattern).missing\'\n'
    assert body.count(asked) == 1
    proof = body.replace(asked, 'prove = "x = 4"\nproof = [["x + 1 = 5", "Given"], ["x = 4", "Subtraction property"]]\n')
    with pytest.raises(pack_file.PackError, match=r"a young sheet asks one thing at a time, and a proof is many"):
        pack_file.load(write(tmp_path, proof))
    twelve = '["star", "heart", "star", "heart", "star", "heart", "star", "heart", "star", "heart", "star", "?"]'
    long = body.replace('["star", "heart", "heart", "star", "heart", "?"]', twelve).replace('answer = "heart"', 'answer = "heart"', 1)
    pack_file.load(write(tmp_path, long))
    with pytest.raises(pack_file.PackError, match=r"three to twelve things"):
        pack_file.load(write(tmp_path, body.replace('["star", "heart", "heart", "star", "heart", "?"]', twelve.replace('["star", ', '["heart", "star", '))))


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_proof_pack_needs_the_words_of_its_table_in_a_language_the_kit_has_none_for(tmp_path):
    body = REASONS.read_text(encoding="utf-8").replace("grade = 912", 'grade = 912\nlangs = ["fr"]').replace("\nen = ", "\nfr = ")
    with pytest.raises(pack_file.PackError, match=r"statement"):
        pack_file.load(write(tmp_path, body))
    # Given, they are words the kit uses, and the pack loads: every word it knows, in French.
    french = re.sub(r"(?<![\w.])en = ", "fr = ", body)
    known = dict.fromkeys(word for group in pack_file.WORDS_BY_FEATURE.values() for word in group)
    words = "".join(f'{word} = "{word} {{}} {{low}} {{high}}"\n' for word in known)
    assert pack_file.load(write(tmp_path, french + "\n[words.fr]\n" + words))["words"]["fr"]["proofChecked"]


# ---------- math typed on a page, an open problem's key, cards to match and spinners, items without a page ----------

def node_checks(*arguments):
    import subprocess
    return subprocess.run(["node", str(Path(pack_file.__file__).with_name("check_answers.mjs")), *map(str, arguments)], capture_output=True, text=True)


def test_an_equation_of_numbers_in_a_problems_words_that_does_not_hold_is_a_look_and_its_latex_is_read(tmp_path):
    slip = GOOD.replace('en = ["A.", "B.", "C."]', 'en = ["A.", "3 + 4 = 8.", "C."]', 1)
    done = node_checks(write(tmp_path, slip))
    assert done.returncode == 1 and "Hint 2 (en) writes 3 + 4 = 8, where 3 + 4 is 7." in done.stdout, done.stdout
    broken = GOOD.replace('en = ["A.", "B.", "C."]', "en = ['A.', 'Find \\(\\frac{3}{5\\).', 'C.']", 1)
    done = node_checks(write(tmp_path, broken))
    assert done.returncode == 1 and "FAIL  p1" in done.stdout and "leaves a brace open" in done.stdout, done.stdout
    quoted = GOOD.replace('en = ["A.", "B.", "C."]', "en = ['A.', 'Sam says \"3 + 4 = 8\". Is he right?', 'C.']", 1)
    assert node_checks(write(tmp_path, quoted)).returncode == 0


def test_an_open_problem_may_keep_what_its_key_shows_and_a_number_nothing_ties_to_its_words_is_a_look(tmp_path):
    kept = OPEN.replace('open = true\n', 'open = true\ncheck = \'keep("half", F(1, 2));\'\n').replace(
        '"Tries more than one pair of fractions."', '"Tries more than one pair, such as {kept.half} and {kept.half}."')
    pack = pack_file.load(write(tmp_path, GOOD + kept))
    assert pack["problem"][1]["check"]
    done = node_checks(write(tmp_path, GOOD + kept))
    assert done.returncode == 0 and re.search(r"^  open  p2$", done.stdout, re.M), done.stdout
    typed = OPEN.replace('"Tries more than one pair of fractions."', '"Finds that 1/3 + 1/4 is 7/12."')
    done = node_checks(write(tmp_path, GOOD + typed))
    assert done.returncode == 1 and re.search(r"^  look  p2$", done.stdout, re.M), done.stdout
    assert "look_for (en) says 3, 4, 7 and 12, which the problem does not state, and nothing worked them out." in done.stdout, done.stdout
    assert "1 open problem shows something nothing checked: look at it again." in done.stdout
    with pytest.raises(pack_file.PackError, match="has no answer for a program to work out: take out answer"):
        pack_file.load(write(tmp_path, GOOD + OPEN.replace("open = true\n", 'open = true\nanswer = "1"\n')))


def hands(material):
    return YOUNG.split("[[problem]]", 1)[0] + material


def test_cards_to_match_show_one_number_a_set_and_a_fair_spinner_gives_each_outcome_the_same_chance(tmp_path):
    pairs = '''
[[material]]
match = 2
pieces = [7, { ten_frame = 7 }, { label = { en = "three" } }, { five_frame = 3 }, { label = "3/4" }, { shaded = "3/4" }, { label = "35¢" }, { money = ["quarter", "dime"] }]
[material.title]
en = "Pairs"
'''
    assert pack_file.load(write(tmp_path, hands(pairs)))["material"][0]["match"] == 2
    for change, words in ((("{ five_frame = 3 }", "{ five_frame = 4 }"), "pieces 3 to 4 are a set to match, and they show 3 and 4"),
                          (("match = 2", "match = 3"), "match = 3 takes the pieces 3 at a time, and it has 8"),
                          (("{ label = \"35¢\" }", "\"red apple\""), "piece 7: the math engine reads no one number"),
                          (("match = 2", "match = 5"), "match is how many pieces show the same thing, 2 to 4")):
        with pytest.raises(pack_file.PackError, match=re.escape(words)):
            pack_file.load(write(tmp_path, hands(pairs.replace(*change))))
    fair = '''
[[material]]
cut = false
fair = true
pieces = [{ path = 10 }, { spinner = ["red", "blue", "red", "blue"] }]
[material.title]
en = "The board and the spinner"
'''
    assert pack_file.load(write(tmp_path, hands(fair)))["material"][0]["fair"] is True
    with pytest.raises(pack_file.PackError, match=re.escape("the spinner gives red 1/2, blue 1/4 and green 1/4 of the turns, so it is not fair")):
        pack_file.load(write(tmp_path, hands(fair.replace('"blue", "red", "blue"', '"blue", "red", "green"'))))
    with pytest.raises(pack_file.PackError, match="is about the spinners on the page, and it has none"):
        pack_file.load(write(tmp_path, hands(fair.replace(', { spinner = ["red", "blue", "red", "blue"] }', ""))))


def test_the_words_of_an_activity_card_are_read_for_their_math(tmp_path):
    slip = hands(ACTIVITY.replace('"Put 2 counters under the cup."', '"Put 2 + 2 = 5 counters under the cup."'))
    done = node_checks(write(tmp_path, slip))
    assert done.returncode == 1 and "look  activity 1" in done.stdout and "What to do, line 1 writes 2 + 2 = 5, where 2 + 2 is 4." in done.stdout, done.stdout
    assert "No answers to check: this pack has no worksheet." in done.stdout


def test_items_written_in_a_chat_are_checked_without_a_page(tmp_path):
    items = tmp_path / "items.toml"
    items.write_text('''lines = ["She added across: \\"2/3 + 1/4 = 3/7\\".", "Common denominator: 8/12 + 3/12 = 11/12."]

[[item]]
id = "retry"
text = "Find 2/3 + 1/6."
answer = "5/6"
check = 'F(2, 3) + F(1, 6)'
''', encoding="utf-8")
    done = node_checks("--items", items)
    assert done.returncode == 0 and "ok    retry" in done.stdout and "1 of 1 answers confirmed." in done.stdout, done.stdout + done.stderr
    items.write_text(items.read_text(encoding="utf-8").replace('answer = "5/6"', 'answer = "3/9"').replace("11/12.", "12/12."), encoding="utf-8")
    done = node_checks("--items", items)
    assert done.returncode == 1 and "FAIL  retry" in done.stdout and "Line 2 writes 8/12 + 3/12 = 12/12" in done.stdout, done.stdout
    assert "Put them right before you give them." in done.stdout
    items.write_text('[[item]]\nid = "retry"\ntext = "Find 2/3 + 1/6."\nanswer = "5/6"\n', encoding="utf-8")
    done = node_checks("--items", items)
    assert done.returncode == 1 and "ITEMS NOT READY. Item retry has no check." in done.stdout, done.stdout


def test_items_may_be_checked_by_the_dsl_and_may_vary(tmp_path):
    items = tmp_path / "items.toml"
    items.write_text('''checker = "dsl"
lines = ["Then \\\\(60 + 60 = 2\\\\text{ hours}\\\\) and \\\\(3 + 4 = 8\\\\text{ apples}\\\\)."]

[[item]]
id = "retry"
text = "Find {given.a} + {given.b}."
given = { a = "2/3", b = "1/6" }
answer = "5/6"
check = 'given.a + given.b'

[[item]]
id = "between"
text = "Name a fraction between 1/3 and 1/2."
answer = "2/5"
varies = true
wrong = ["1/2", "1/4"]
check = 'answer > 1/3 && answer < 1/2'
''', encoding="utf-8")
    done = node_checks("--items", items)
    # The lines are words, not an answer: two answers are counted, and only the false equation is said.
    assert "ok    retry" in done.stdout and "ok    between" in done.stdout and "2 of 2 answers confirmed." in done.stdout, done.stdout
    assert "3 + 4 = 8 apples, where 3 + 4 is 7" in done.stdout and "60 + 60" not in done.stdout, done.stdout
    assert pack_file.check_items({"checker": "dsl", "item": [{"text": "Find 1 + 1.", "answer": "2", "check": "1 + 1"}]})["checker"] == "dsl"
    with pytest.raises(pack_file.PackError, match=r'checker is "dsl" or left out'):
        pack_file.check_items({"checker": "rust", "item": [{"text": "Find 1 + 1.", "answer": "2", "check": "1 + 1"}]})


def test_a_lesson_or_a_story_is_read_for_the_math_it_shows(tmp_path):
    # A lesson is played through once with nothing drawn, and every text it shows is read; its checked values and facts
    # are worked out by the Rust engine. A mistake shown on purpose is still printed, and not held to being true.
    lesson = tmp_path / "lesson.js"
    lesson.write_text('export const checked = { values: { whole: "2/3 + 1/3" }, facts: [["2/3 + 1/3 == 1", "2/3 + 1/3 = 1"]] };\n'
                      'export default async function lesson(k, M) {\n  await k.say("Two thirds and one third.", "Dos tercios y un tercio.");\n'
                      '  const sum = await k.tex("\\\\frac{2}{3} + \\\\frac{1}{3} = \\\\frac{3}{6}");\n'
                      '  const idea = await k.tex("\\\\frac{2 + 1}{3 + 3} = \\\\frac{3}{5}", { mistake: true });\n'
                      '  await k.say("So it is " + k.values.whole.text + ".", "Es " + k.values.whole.text + ".");\n}\n', encoding="utf-8")
    pack = write(tmp_path, GOOD)
    done = node_checks(pack, "--lesson", lesson)
    assert done.returncode == 1 and "shows 2/3 + 1/3 = 3/6, where 2/3 + 1/3 is 1" in done.stdout and "3/5" not in done.stdout, done.stdout
    lesson.write_text(lesson.read_text(encoding="utf-8").replace("\\\\frac{3}{6}", "1"), encoding="utf-8")
    done = node_checks(pack, "--lesson", lesson)
    assert done.returncode == 0 and "ok    2/3 + 1/3 = 1" in done.stdout, done.stdout
    assert "The Rust engine confirms its 1 fact and works out its 1 value. Every equation of numbers the lesson shows holds" in done.stdout
    story = tmp_path / "story.js"
    story.write_text('export const checked = { facts: [["1/2 == 2/4", "a half is two quarters"], ["1/2 + 1/3 == 2/5", "the wrong sum"]] };\n'
                     'export default function story(S) {\n'
                     '  return { beats: [{ dur: 2, en: "So 2/5 + 1/5 = 3/10.", es: "Así." }], camera: [[0, 640, 360, 1]],\n'
                     '    math: { sum: ["\\\\frac{2}{5} + \\\\frac{1}{5} = \\\\frac{3}{5}", "#000"] }, draw: function () {} };\n}\n', encoding="utf-8")
    done = node_checks(pack, "--story", story)
    assert done.returncode == 1 and 'the fact "the wrong sum" is not true: 1/2 + 1/3 == 2/5 is false' in done.stdout, done.stdout
    story.write_text(story.read_text(encoding="utf-8").replace(', ["1/2 + 1/3 == 2/5", "the wrong sum"]', ""), encoding="utf-8")
    done = node_checks(pack, "--story", story)
    assert done.returncode == 1 and "step 1 (en) says 2/5 + 1/5 = 3/10" in done.stdout and "math sum" not in done.stdout, done.stdout


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_pack_cites_floridas_thinking_and_reasoning_practices_and_access_points(tmp_path):
    # A practice is cited beside the standards, and the page lists it under the framework's practices.
    _, citations = pack_file.load_cited(write(tmp_path, GOOD_FL.replace(FL_CITE, cites("MA.4.FR.2.2", practices=["MA.K12.MTR.6.1"]))))
    [group] = citations["groups"]
    assert [code["code"] for code in group["practices"]["codes"]] == ["MA.K12.MTR.6.1"]
    assert [code["code"] for code in group["standards"]["codes"]] == ["MA.4.FR.2.2"]
    # An access point is cited as a benchmark is, and has its benchmark's grade.
    assert cited(write(tmp_path, "grade = 4\n" + GOOD_FL.replace('"MA.4.FR.2.2"', '"MA.4.FR.2.AP.2"'))) == ["MA.4.FR.2.AP.2"]
    with pytest.raises(pack_file.PackError, match=r"grade = 5 is the grade of the content.*MA\.4\.FR\.2\.AP\.2 is grade 4"):
        pack_file.load(write(tmp_path, "grade = 5\n" + GOOD_FL.replace('"MA.4.FR.2.2"', '"MA.4.FR.2.AP.2"')))
    # A practice that is not one of the seven is refused, and a code is a list of codes in quotes.
    with pytest.raises(pack_file.PackError, match=r"MA\.K12\.MTR\.8\.1 is not a code of us-fl\.best-math-2025"):
        pack_file.load(write(tmp_path, GOOD_FL.replace(FL_CITE, cites("MA.4.FR.2.2", practices=["MA.K12.MTR.8.1"]))))
    with pytest.raises(pack_file.PackError, match=r'\[cite\] "us-fl\.best-math-2025" is a list of the codes cited from it'):
        pack_file.load(write(tmp_path, GOOD_FL.replace(FL_CITE, 'cite = { "us-fl.best-math-2025" = "MA.K12.MTR.6.1" }')))


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_pack_in_another_language_gives_the_word_that_heads_its_practices(tmp_path):
    body = GOOD.replace(CITE, cites("MA.4.FR.2.2", practices=["MA.K12.MTR.6.1"]))
    words = "\n".join(f'{key} = "x {{}}"' if key == "grade" else f'{key} = "x"' for key in pack_file.WORDS)
    haitian = re.sub(r"^es = ", "ht = ", body.replace('langs = ["en", "es"]', 'langs = ["en", "ht"]'), flags=re.M) + "\n[words.ht]\n" + words + "\n"
    with pytest.raises(pack_file.PackError, match=r"practices"):
        pack_file.load(write(tmp_path, haitian))
    assert cited(write(tmp_path, haitian + 'practices = "x"\n')) == ["MA.4.FR.2.2", "MA.K12.MTR.6.1"]


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_well_formed_pack_prints_its_practices_in_words(tmp_path):
    import subprocess
    import sys
    from pathlib import Path
    path = write(tmp_path, GOOD.replace(CITE, cites("MA.4.FR.2.2", practices=["MA.K12.MTR.6.1"])))
    done = subprocess.run([sys.executable, str(Path(pack_file.__file__)), str(path)], capture_output=True, text=True)
    assert "  MA.K12.MTR.6.1: Check whether a solution is reasonable." in done.stdout, done.stdout


def test_a_picture_may_say_in_words_what_it_shows_in_each_language(tmp_path):
    figure = 'figure = { shaded = "7/5", alt = { en = "Two bars cut in fifths; 7 parts shaded.", es = "Dos barras en quintos; 7 partes sombreadas." } }\n'
    body = GOOD.replace("[problem.text]\n", figure + "[problem.text]\n", 1)
    pack = pack_file.load(write(tmp_path, body))
    assert pack["problem"][0]["figure"]["alt"]["es"] == "Dos barras en quintos; 7 partes sombreadas."
    for wrong in ('{ en = "Two bars." }', '"Two bars."', '{ en = "", es = "Dos." }', '{ en = "' + "x" * 301 + '", es = "Dos." }'):
        with pytest.raises(pack_file.PackError, match=r"alt says in words what the picture shows.*in each of the pack's languages"):
            pack_file.load(write(tmp_path, GOOD.replace("[problem.text]\n", f'figure = {{ shaded = "7/5", alt = {wrong} }}\n[problem.text]\n', 1)))
    # A pack in one language may give it as plain text; a table is read as it is and takes none.
    one = GOOD.replace('langs = ["en", "es"]', 'langs = ["en"]').replace("[problem.text]\n", 'figure = { clock = "3:30", alt = "A clock." }\n[problem.text]\n', 1)
    assert pack_file.load(write(tmp_path, one))["problem"][0]["figure"]["alt"] == "A clock."
    with pytest.raises(pack_file.PackError, match=r"a table picture takes table and headers only"):
        pack_file.load(write(tmp_path, GOOD.replace("[problem.text]\n", 'figure = { table = [[1, 2]], alt = { en = "A.", es = "A." } }\n[problem.text]\n', 1)))


def three_languages(body):
    """The pack in English, Spanish and Haitian Creole: the Haitian text here is the Spanish, as the numbers are all a
    test reads, and its sheet's words are given."""
    words = "\n".join(f'{key} = "x {{}}"' if key == "grade" else f'{key} = "x"' for key in pack_file.WORDS)
    tripled = re.sub(r"^es = (.*)$", r"es = \1\nht = \1", body.replace('langs = ["en", "es"]', 'langs = ["en", "es", "ht"]'), flags=re.M)
    return tripled + "\n[words.ht]\n" + words + "\n"


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_one_pack_may_be_written_in_up_to_four_languages_each_checked(tmp_path):
    assert pack_file.load(write(tmp_path, three_languages(GOOD_FL)))["langs"] == ["en", "es", "ht"]
    # Every text is in every language: a third language is checked like the first two.
    lacking = three_languages(GOOD_FL).replace('ht = "Maya corrió 3/5 de milla y luego 4/5."\n', "", 1)
    with pytest.raises(pack_file.PackError, match=r"\bht\b"):
        pack_file.load(write(tmp_path, lacking))
    with pytest.raises(pack_file.PackError, match=r"langs lists the languages the pack is written in, one to 4.*build_page\.py --langs picks which"):
        pack_file.load(write(tmp_path, GOOD_FL.replace('langs = ["en", "es"]', 'langs = ["en", "es", "ht", "pt", "vi"]')))


DRILL = (Path(__file__).parent / "fixtures" / "drill_pack.toml").read_text(encoding="utf-8")


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_drill_sheet_is_short_facts_each_with_its_answer_and_check_and_nothing_else(tmp_path):
    pack = pack_file.load(write(tmp_path, DRILL))
    assert pack["sheet"] == "drill" and pack["minutes"] == 3 and len(pack["problem"]) == 16
    # A fact takes no hints, solution, work line, picture or worked example, and its text is short.
    first = '[[problem]]\nid = "f1"\nanswer = "12"\ncheck = \'2 * 6\'\n'
    assert DRILL.count(first) == 1
    for extra, words in (('[problem.hints]\nen = ["A.", "B.", "C."]\nes = ["A.", "B.", "C."]\n', "takes no hints"),
                         ('work = { en = "Draw.", es = "Dibuja." }\n', "takes no work"),
                         ("figure = { objects = 12 }\n", "takes no figure")):
        with pytest.raises(pack_file.PackError, match=rf"Problem f1: a drill sheet is a page of short facts.*{words}"):
            pack_file.load(write(tmp_path, DRILL.replace(first, first + extra, 1)))
    with pytest.raises(pack_file.PackError, match=r"a fact on a drill sheet is short.*at most 40 characters in en"):
        pack_file.load(write(tmp_path, DRILL.replace("en = '\\(2 \\times 6 =\\)'", "en = 'Two rows of six chairs: how many chairs in all?'", 1)))
    with pytest.raises(pack_file.PackError, match=r"so it has no worked example: take out \[example\]"):
        pack_file.load(write(tmp_path, DRILL + '\n[example]\nanswer = "1"\ncheck = "1"\n[example.text]\nen = "1"\nes = "1"\n'))
    with pytest.raises(pack_file.PackError, match=r"a whole number of minutes from 1 to 20"):
        pack_file.load(write(tmp_path, DRILL.replace("minutes = 3", "minutes = 45")))
    with pytest.raises(pack_file.PackError, match=r'minutes is the time a drill sheet \(sheet = "drill"\) gives'):
        pack_file.load(write(tmp_path, "minutes = 3\n" + GOOD))
    with pytest.raises(pack_file.PackError, match=r'sheet is "young", for children who do not read yet, "book", for a book of such pages.*"drill"'):
        pack_file.load(write(tmp_path, DRILL.replace('sheet = "drill"', 'sheet = "quiz"')))
    many = DRILL + "".join(f'\n[[problem]]\nid = "m{n}"\nanswer = "{n}"\ncheck = "{n}"\n[problem.text]\nen = "{n} + 0 ="\nes = "{n} + 0 ="\n' for n in range(1, 90))
    with pytest.raises(pack_file.PackError, match=r"at most 100 facts, and this one has 105"):
        pack_file.load(write(tmp_path, many))
    # A drill sheet in another language gives the words of its time and its chart of scores.
    words = "\n".join(f'{key} = "x {{}}"' if key == "grade" else f'{key} = "x"' for key in pack_file.WORDS)
    haitian = re.sub(r"^es = ", "ht = ", DRILL.replace('langs = ["en", "es"]', 'langs = ["en", "ht"]'), flags=re.M)
    with pytest.raises(pack_file.PackError, match=r"time, tries"):
        pack_file.load(write(tmp_path, haitian + "\n[words.ht]\n" + words + '\npractices = "x"\n'))


VERSIONS = (Path(__file__).parent / "fixtures" / "versions_pack.toml").read_text(encoding="utf-8")


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_pack_gives_a_second_version_of_its_sheet_with_other_numbers_and_each_is_checked(tmp_path):
    first = pack_file.load(write(tmp_path, VERSIONS))
    assert (first["version"], first["versions"]) == ("A", ["A", "B"])
    assert [problem["answer"] for problem in first["problem"]] == ["84", "9"] and "version" not in first["problem"][0]
    second = pack_file.load(write(tmp_path, VERSIONS), "B")
    assert [problem["answer"] for problem in second["problem"]] == ["104", "12"]
    assert second["problem"][0]["given"] == {"rows": 13, "seats": 8} and second["version"] == "B"
    assert second["problem"][0]["hints"] == first["problem"][0]["hints"], "its words are the problem's"
    with pytest.raises(pack_file.PackError, match=r"--version C: this pack has versions A, B\."):
        pack_file.load(write(tmp_path, VERSIONS), "C")
    with pytest.raises(pack_file.PackError, match=r"--version B: this pack has one version"):
        pack_file.load(write(tmp_path, GOOD), "B")
    hall = '[[problem.version]]\ngiven = { rows = 13, seats = 8 }\nanswer = "104"\n'
    for changed, message in (
            (hall.replace('answer = "104"\n', ""), r"Problem hall, version B: state the answer its own numbers lead to"),
            (hall.replace("rows = 13, ", ""), r"Problem hall, version B: give its own value of each of the problem's givens, rows, seats"),
            (hall + "[problem.version.text]\nen = \"x\"\nes = \"x\"\n", r"Problem hall, version B: a version changes .* and not text"),
            (hall + '[[problem.version]]\ngiven = { rows = 2, seats = 3 }\nanswer = "6"\n', r"Every problem with versions gives the same number of them")):
        with pytest.raises(pack_file.PackError, match=message):
            pack_file.load(write(tmp_path, VERSIONS.replace(hall, changed)))
    # A version is checked like the pack: a wrong number in it is caught, and named by its version.
    with pytest.raises(pack_file.PackError, match=r"^Version B: "):
        pack_file.load(write(tmp_path, VERSIONS.replace("given = { total = 168, seats = 14 }", "given = { total = 168, seats = true }")))


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_answer_checker_checks_every_version_and_names_the_one_that_fails(tmp_path):
    import subprocess
    script = Path(pack_file.__file__).with_name("check_answers.mjs")
    done = subprocess.run(["node", str(script), str(write(tmp_path, VERSIONS))], capture_output=True, text=True)
    assert done.returncode == 0 and done.stdout.count("3 of 3 answers confirmed.") == 2 and "(version B)" in done.stdout, done.stdout
    wrong = subprocess.run(["node", str(script), str(write(tmp_path, VERSIONS.replace('answer = "104"', 'answer = "105"')))], capture_output=True, text=True)
    assert wrong.returncode == 1, wrong.stdout
    assert re.search(r"\(version B\)\n(?:.*\n)*?  FAIL  hall", wrong.stdout) and "2 of 3 answers confirmed." in wrong.stdout, wrong.stdout


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_layout_options_and_custom_css_and_script_are_validated_and_inlined(tmp_path):
    tiny_png = (
        b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
        b"\x08\x06\x00\x00\x00\x1f\x15\xc4\x89\x00\x00\x00\nIDATx\x9cc\x00\x01"
        b"\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
    )
    (tmp_path / "custom.css").write_text(".kit-sheet.book .say { letter-spacing: 0.02em; }\n", encoding="utf-8")
    (tmp_path / "layout.js").write_text("export default function layout(book, kit) { return kit.cover(); }\n", encoding="utf-8")
    assets = tmp_path / "assets"
    assets.mkdir()
    (assets / "chap.png").write_bytes(tiny_png)

    # Regular worksheet accepts orientation, css, one_per_page and work_space, rejects book-only layout keys.
    ws = pack_file.load(write(tmp_path, GOOD + '\n[layout]\norientation = "landscape"\none_per_page = true\nwork_space = "blank"\ncss = "custom.css"\n'))
    assert ws["layout"]["orientation"] == "landscape"
    assert ws["layout"]["one_per_page"] is True
    assert ws["layout"]["work_space"] == "blank"
    assert "letter-spacing" in ws["layout"]["css_text"]
    with pytest.raises(pack_file.PackError, match=r"one_per_page is true or false"):
        pack_file.load(write(tmp_path, GOOD + '\n[layout]\none_per_page = "yes"\n'))
    with pytest.raises(pack_file.PackError, match=r"work_space is one of grid, blank, lined, none"):
        pack_file.load(write(tmp_path, GOOD + '\n[layout]\nwork_space = "dots"\n'))
    with pytest.raises(pack_file.PackError, match=r'\[layout\]\.style belongs to a book'):
        pack_file.load(write(tmp_path, GOOD + '\n[layout]\nstyle = "storybook"\n'))

    # Book accepts full [layout] + optional chapter art.
    book_toml = '''
grade = "K"
sheet = "book"
langs = ["en"]
format_version = 2
cite = { "us-fl.best-math-2025" = ["MA.K.NSO.1.1"] }

[title]
en = "My Book"

[layout]
orientation = "landscape"
style = "storybook"
frame = "double"
art_position = "left"
chapter_pages = true
answers_per_page = 6
css = "custom.css"
script = "layout.js"

[[chapter]]
id = "one"
cite = { "us-fl.best-math-2025" = ["MA.K.NSO.1.1"] }
title = { en = "One" }
art = { image = "assets/chap.png", alt = { en = "Chapter one art" } }

[[problem]]
id = "p1"
chapter = "one"
answer = "3"
check = "figure.objects"
figure = { objects = 3, as = "apple" }
text = { en = "Count the apples." }
'''
    loaded = pack_file.load(write(tmp_path, book_toml))
    assert loaded["layout"]["orientation"] == "landscape"
    assert loaded["layout"]["style"] == "storybook"
    assert loaded["layout"]["frame"] == "double"
    assert loaded["layout"]["art_position"] == "left"
    assert loaded["layout"]["chapter_pages"] is True
    assert loaded["layout"]["answers_per_page"] == 6
    assert loaded["chapter"][0]["art"]["image"].startswith("data:image/png;base64,")

    # Invalid layout values are rejected with clear messages.
    for old, snippet, msg in (
        ('orientation = "landscape"', 'orientation = "diagonal"', r'orientation is "portrait" or "landscape"'),
        ('style = "storybook"', 'style = "neon"', r"style is one of classic, storybook, playful, minimal"),
        ('frame = "double"', 'frame = "gold"', r"frame is one of none, line, double, rounded, dashed"),
        ('art_position = "left"', 'art_position = "center"', r"art_position is one of auto, top, bottom, left, right"),
        ('chapter_pages = true', 'chapter_pages = "yes"', r"chapter_pages is true or false"),
        ('answers_per_page = 6', 'answers_per_page = 5', r"answers_per_page is 4, 6, 9"),
    ):
        with pytest.raises(pack_file.PackError, match=msg):
            pack_file.load(write(tmp_path, book_toml.replace(old, snippet)))

    # Unsafe CSS and JS are rejected.
    (tmp_path / "bad.css").write_text("@import url('https://evil.example/a.css');", encoding="utf-8")
    with pytest.raises(pack_file.PackError, match=r"disallowed directive"):
        pack_file.load(write(tmp_path, book_toml.replace('css = "custom.css"', 'css = "bad.css"')))
    (tmp_path / "remote.css").write_text(".x { background: url(https://evil.example/a.png); }", encoding="utf-8")
    with pytest.raises(pack_file.PackError, match=r"points outside the page"):
        pack_file.load(write(tmp_path, book_toml.replace('css = "custom.css"', 'css = "remote.css"')))
    (tmp_path / "bad_layout.js").write_text("export default function layout(book, kit) { fetch('https://x'); return kit.cover(); }", encoding="utf-8")
    with pytest.raises(pack_file.PackError, match=r"forbidden API"):
        pack_file.load(write(tmp_path, book_toml.replace('script = "layout.js"', 'script = "bad_layout.js"')))
    (tmp_path / "no_export.js").write_text("function layout(book) { return ''; }", encoding="utf-8")
    with pytest.raises(pack_file.PackError, match=r"export default function layout"):
        pack_file.load(write(tmp_path, book_toml.replace('script = "layout.js"', 'script = "no_export.js"')))

    # Schema exposes layout options.
    live = pack_file.schema()
    assert "layout" in live["pack_fields"]
    assert live["layout"]["orientations"] == ["portrait", "landscape"]
    assert "storybook" in live["layout"]["book_styles"]
    assert "script" in live["layout"]["fields"]


LETTERED = '''{top}
[[item]]
id = "root"
text = "Simplify the square root of x squared."
answer = "x"
show_as = "math"
check = 'root(P("x")^2)'
{item}
'''


def test_a_letter_said_to_be_above_zero_is_worked_with_as_the_book_says_and_any_other_is_any_real_number(tmp_path):
    items = tmp_path / "items.toml"
    for top, item, ready in [("", "", False), ('letters = { x = "positive" }', "", True), ("", 'letters = { x = "positive" }', True),
                             ('letters = { y = "positive" }', "", False)]:
        items.write_text(LETTERED.format(top=top, item=item), encoding="utf-8")
        done = node_checks("--items", items)
        assert (done.returncode == 0) == ready, (top, item, done.stdout)
        if not ready:
            # The root of x squared is |x|, not x, where nothing says x is above zero.
            assert "The item states x but check gives" in done.stdout, done.stdout


@pytest.mark.parametrize("letters, message", [
    ({}, "letters says which letters"),
    ([], "letters says which letters"),
    ({"xy": "positive"}, "'xy' in letters is not a letter"),
    ({"e": "positive"}, "not e, i or π"),
    ({"π": "positive"}, "not e, i or π"),
    ({"2": "positive"}, "not a letter"),
    ({"x": "nonnegative"}, '"positive", a number above zero'),
    ({"x": True}, '"positive", a number above zero'),
])
def test_letters_name_single_letters_each_said_to_be_positive(tmp_path, letters, message):
    item = {"text": "Find x.", "answer": "x", "check": 'P("x")'}
    for where in ("file", "item"):
        whole = {"item": [{**item, "letters": letters}]} if where == "item" else {"letters": letters, "item": [item]}
        with pytest.raises(pack_file.PackError, match=re.escape(message)):
            pack_file.check_items(whole)
    with pytest.raises(pack_file.PackError, match=re.escape(message)):
        pack_file._check_letters({"letters": letters}, "The pack")


def test_letters_may_be_said_for_a_pack_a_problem_a_part_or_the_worked_example():
    for fields in (pack_file.PACK_FIELDS, pack_file.PROBLEM_FIELDS, pack_file.PART_FIELDS, pack_file.EXAMPLE_FIELDS,
                   pack_file.ITEMS_FIELDS, pack_file.ITEM_FIELDS):
        assert "letters" in fields
    said = pack_file.check_items({"letters": {"x": "positive", "θ": "positive"}, "item": [{"text": "Find x.", "answer": "x", "check": 'P("x")'}]})
    assert said["letters"] == {"x": "positive", "θ": "positive"}
    assert pack_file.schema()["letters"]["kinds"] == ["positive"]


@pytest.mark.data("standards:us-fl.best-math-2025")
@pytest.mark.parametrize("two_examples", [False, True])
def test_picture_givens_read_through_labels_confirm_in_student_build(tmp_path, two_examples):
    import build_page

    body = LABELS.read_text(encoding="utf-8")
    reads = 'F(split(figure.sides[0], " ")[0]) * F(split(figure.sides[1], " ")[0])'
    body = body.replace("given.long * given.wide", reads).replace(
        'keep("around", 2 * (given.long + given.wide))',
        'keep("around", 2 * (F(split(figure.sides[0], " ")[0]) + F(split(figure.sides[1], " ")[0])))')
    if two_examples:
        start, end = body.index("[example]"), body.index("[[problem]]")
        example = body[start:end].replace("[example]", "[[example]]")
        second = example.replace('answer = "6"', 'answer = "10"').replace("long = 3", "long = 5")
        second = second.replace("How many square centimeters does the rectangle cover?", "What is the area of this rectangle?")
        second = second.replace("6 square centimeters", "10 square centimeters")
        body = body[:start] + example + second + body[end:]
    path = write(tmp_path, body)
    done = checked(path)
    assert done.returncode == 0, done.stdout
    count = 5 if two_examples else 4
    assert f"{count} of {count} answers confirmed." in done.stdout
    page = build_page.build(path, students=True)
    assert "8 cm" in page and "7 cm" in page
    assert "{given.long}" not in page and "{given.wide}" not in page


@pytest.mark.parametrize("figure, check", [
    ('dice = ["{given.a}", "{given.b}"]', "sum(figure.dice)"),
    ('bond = ["?", "{given.a}", "{given.b}"]', "F(figure.bond[1]) + F(figure.bond[2])"),
    ('bar_graph = [["A", "{given.a}"], ["B", "{given.b}"]], step = 1, top = 8',
     "figure.bar_graph[0][1] + figure.bar_graph[1][1]"),
])
def test_chat_item_reads_givens_from_validated_numeric_figure(tmp_path, figure, check):
    path = write(tmp_path, f"""
[[item]]
text = "Find the total."
answer = "9"
given = {{ a = 4, b = 5 }}
figure = {{ {figure} }}
check = '{check}'
""")
    done = node_checks("--items", path)
    assert done.returncode == 0, done.stdout
    assert "1 of 1 answers confirmed." in done.stdout


def test_picture_givens_not_read_by_the_check_still_raise_a_doubt(tmp_path):
    path = write(tmp_path, """
[[item]]
text = "Find the total on the first two dice."
answer = "9"
given = { a = 4, b = 5, spare = 6 }
figure = { dice = ["{given.a}", "{given.b}", "{given.spare}"] }
check = '''
let dots = figure.dice
dots[0] + dots[1]
'''
""")
    done = node_checks("--items", path)
    assert done.returncode == 1
    assert "The problem gives spare, and no check reads it." in done.stdout, done.stdout
    assert "The problem gives a" not in done.stdout


def test_nested_chart_givens_do_not_credit_an_unused_scale_with_the_same_value(tmp_path):
    path = write(tmp_path, """
[[item]]
text = "Find the total across the bars."
answer = "12"
given = { a = 4, b = 8, scale = 4 }
figure = { bar_graph = [["A", "{given.a}"], ["B", "{given.b}"]], step = "{given.scale}", top = 12 }
check = '''
let bars = figure.bar_graph
let i = 0
bars[i][1] + bars[i + 1][1]
'''
""")
    done = node_checks("--items", path)
    assert done.returncode == 1
    assert "The problem gives scale, and no check reads it." in done.stdout, done.stdout


def test_multipart_checks_read_the_givens_in_the_shared_picture(tmp_path):
    body = PARTS.replace('[problem.given]', 'figure = { shape = [[0, 0], [8, 0], [8, 5], [0, 5]], sides = ["{given.long}", "{given.wide}", "", ""] }\n[problem.given]')
    body = body.replace('A garden is {given.long} m long and {given.wide} m wide.', 'A garden has the dimensions shown, in meters.')
    body = body.replace('2 * (given.long + given.wide)', '2 * (F(figure.sides[0]) + F(figure.sides[1]))')
    body = body.replace('given.long * given.wide', 'F(figure.sides[0]) * F(figure.sides[1])')
    path = write(tmp_path, body)
    done = checked(path)
    assert done.returncode == 0, done.stdout


def test_chat_figure_templates_preserve_label_normalization_and_validate_the_filled_picture():
    item = {"text": "Find the total.", "answer": "9", "check": "F(figure.bond[1]) + F(figure.bond[2])",
            "figure": {"bond": ["?", "{given.a}", "{given.b}"]}, "given": {"a": 4, "b": 5}}
    result = pack_file.check_items({"item": [item]})["problem"][0]
    assert result["figure"]["bond"] == ["?", "4", "5"]
    assert result["_figure_template"] == item["figure"]
    item["figure"] = {"dice": ["{given.a}", "{given.b}"]}
    item["given"]["b"] = 7
    with pytest.raises(pack_file.PackError, match="dice is the dots on a die"):
        pack_file.check_items({"item": [item]})
    item["_figure_template"] = {"dice": ["{given.a}", "{given.b}"]}
    with pytest.raises(pack_file.PackError, match="_figure_template"):
        pack_file.check_items({"item": [item]})


# --- What a pack writes in a language of its own, and the places it fills in -------------------------------------

@pytest.mark.data("standards:us-fl.best-math-2025")
def test_cards_to_match_read_number_words_a_pack_gives_for_its_own_language(tmp_path):
    cards = '\n[[material]]\nmatch = 2\npieces = [{ label = "twa" }, 3, { label = "ven senk" }, 25]\n[material.title]\nht = "Pè yo"\n'
    printed = MANGOES.replace("[words.ht]\n", '[words.ht]\nmaterials = "Pou enprime"\ncutOut = "Koupe chak moso."\n', 1) + NUMBER_WORDS
    assert pack_file.load(write(tmp_path, printed + cards))["material"][0]["match"] == 2
    with pytest.raises(pack_file.PackError, match=re.escape("pieces 1 to 2 are a set to match, and they show 5 and 3")):
        pack_file.load(write(tmp_path, printed + cards.replace('"twa"', '"senk"')))
    with pytest.raises(pack_file.PackError, match="the math engine reads no one number"):
        pack_file.load(write(tmp_path, printed + cards.replace('"twa"', '"kat"')))


@pytest.mark.parametrize("change, said", [
    (lambda s: s.replace('en = "Maya ran 3/5 of a mile and then 4/5 of a mile."', 'en = "Maya ran 3/5 of a mile and then 4/5 of a mile: {}."'),
     "its text has {}, the place where the key prints the checked answer, and the answer is printed in solution and key_figure only"),
    (lambda s: s.replace('en = ["A.", "B.", "C."]', 'en = ["A {}.", "B.", "C."]', 1), "its hints has {}"),
    (lambda s: s.replace('en = "Draw both distances on one bar of fifths."', 'en = "Draw {} on one bar of fifths."'), "its work has {}"),
    (lambda s: s.replace('en = "Maya ran 3/5 of a mile and then 4/5 of a mile."', 'en = "Maya ran { } of a mile."'), "its text has { }"),
    (lambda s: s.replace('en = ["A.", "B.", "C."]', 'en = ["Look at {math}.", "B.", "C."]', 1), "its hints has {math}, which nothing fills in"),
    (lambda s: s.replace('en = "Maya ran 3/5 of a mile and then 4/5 of a mile."', 'en = "Find { math }."'), "its text has { math }, which nothing fills in"),
    (lambda s: s.replace('en = "Maya ran 3/5 of a mile and then 4/5 of a mile."', 'en = "Find {math}."'), "its text has {math}, which nothing fills in"),
])
def test_a_place_the_kit_fills_in_is_written_only_where_it_is_filled_in(tmp_path, change, said):
    """{} and {math} anywhere else would print on the page as they are written."""
    with pytest.raises(pack_file.PackError, match=re.escape(said)):
        pack_file.load(write(tmp_path, change(GOOD)))


def test_latex_braces_are_latex_and_not_places(tmp_path):
    body = GOOD.replace('en = "Maya ran 3/5 of a mile and then 4/5 of a mile."', "en = 'Maya ran \\(\\frac{3}{5}\\) of a mile and then \\(\\frac{4}{5}\\) of a mile.'")
    assert "frac{3}{5}" in pack_file.load(write(tmp_path, body))["problem"][0]["text"]["en"]


def test_a_list_answer_may_state_more_than_nine_things_and_each_has_its_place(tmp_path):
    answer = ", ".join(str(n) for n in range(1, 12))
    body = GOOD.replace('answer = "1 2/5"\ncheck = "F(3, 5) + F(4, 5)"', f'answer = "{answer}"\ncheck = "range(1, 12)"') \
        .replace('"3 fifths and 4 fifths are 7 fifths."', '"The tenth is {answer.10} and the eleventh {answer.11}."') \
        .replace('"3 quintos y 4 quintos son 7 quintos."', '"El décimo es {answer.10} y el undécimo {answer.11}."')
    assert pack_file.load(write(tmp_path, body))["problem"][0]["answer"] == answer
    with pytest.raises(pack_file.PackError, match=re.escape("writes {answer.12}, the thing numbered 12 of a list answer, and the answer states 11")):
        pack_file.load(write(tmp_path, body.replace("{answer.11}", "{answer.12}")))


def test_every_unknown_field_and_every_problem_that_is_wrong_is_said_at_once(tmp_path):
    with pytest.raises(pack_file.PackError) as caught:
        pack_file.load(write(tmp_path, "colour = 1\nsize = 2\n" + GOOD))
    assert "has colour, which is not one of its fields" in str(caught.value) and "has size, which is not one of its fields" in str(caught.value)
    second = GOOD[GOOD.index("[[problem]]"):].replace('id = "p1"', 'id = "p2"').replace('level = "practice"', 'level = "hard"')
    with pytest.raises(pack_file.PackError) as caught:
        pack_file.load(write(tmp_path, GOOD.replace('form = "direct"', 'form = "sideways"') + second))
    said = str(caught.value)
    assert said.startswith("problem[p1].form: Problem p1 has form 'sideways'") and "problem[p2].level: Problem p2 has level 'hard'" in said


def test_the_grade_helpers_are_one_for_the_pack_and_the_plan():
    import lesson_plan
    import shared
    assert pack_file.is_pre_k is lesson_plan.is_pre_k is shared.is_pre_k
    assert pack_file.is_kindergarten is lesson_plan.is_kindergarten is shared.is_kindergarten
    assert [shared.is_high_school(grade) for grade in ("HS", "hs", 912, "912", 9, 12, "K")] == [True, True, True, True, False, False, False]


ITEM = {"id": "retry", "text": {"en": "Find 2/3 + 1/6."}, "answer": "5/6", "check": "F(2, 3) + F(1, 6)"}


def test_an_item_writes_its_places_only_where_they_are_filled_in():
    assert pack_file.check_items({"langs": ["en"], "item": [ITEM]})["problem"][0]["answer"] == "5/6"
    for text, said in (("Find {}.", "its text has {}"), ("Find {answer.1}.", "writes {answer.1}"),
                       ("Find {math}.", "its text has {math}, which nothing fills in"), ("Find {kept.sum}.", "its text writes {kept.sum}")):
        with pytest.raises(pack_file.PackError, match=re.escape(said)):
            pack_file.check_items({"langs": ["en"], "item": [dict(ITEM, text={"en": text})]})


def test_an_items_file_naming_a_lessons_benchmark_is_refused_and_told_to_cite_it():
    lesson = {"math": {"operation": "isolate", "statement": "3x + 2 = 5", "benchmark": "MA.7.AR.2.2"}}
    for items in ({"format_version": 2, "item": [lesson]}, {"item": [lesson]}):
        with pytest.raises(pack_file.PackError, match=re.escape("math.benchmark is how format version 1 named the Florida benchmark")):
            pack_file.check_items(items)
    with pytest.raises(pack_file.PackError, match=re.escape("format_version = 1, which this kit no longer reads")):
        pack_file.check_items({"format_version": 1, "item": [{"math": {"operation": "isolate", "statement": "3x + 2 = 5"}}]})


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_pack_or_a_book_written_in_format_version_one_is_refused_and_told_how_to_cite(tmp_path):
    for old in ('benchmarks = ["MA.4.FR.2.2"]', 'practices = ["MA.K12.MTR.6.1"]'):
        with pytest.raises(pack_file.PackError, match=r"is how format version 1 cited Florida's codes.*\[cite\] \"us-fl\.best-math-2025\""):
            pack_file.load(write(tmp_path, GOOD_FL.replace(FL_CITE, FL_CITE + "\n" + old)))
    with pytest.raises(pack_file.PackError, match=r"says first which version of the format it is written in: put format_version = 2 at the top"):
        pack_file.load(write(tmp_path, GOOD_FL.replace("format_version = 2\n", ""), versioned=False))
    with pytest.raises(pack_file.PackError, match=r"Chapter count's benchmarks is how format version 1"):
        pack_file.load(write(tmp_path, BOOK.replace('title = { en = "Counting" }\n', 'title = { en = "Counting" }\nbenchmarks = ["MA.K.NSO.1.1"]\n')))


@pytest.mark.parametrize("change, said", [
    (('es = ["A.", "B.", "C."]\n[problem.solution]', 'es = ["A.", "B."]\n[problem.solution]'), "problem[p1].hints.es: Problem p1 needs three hints in es."),
    (('es = "Maya corrió 3/5 de milla y luego 4/5."\n', ''), "problem[p1].text.es: Problem p1 has no text in es."),
    (('level = "practice"', 'level = "hard"'), "problem[p1].level: Problem p1 has level 'hard'."),
    (('form = "direct"', 'form = "sideways"'), "problem[p1].form: Problem p1 has form 'sideways'."),
    (('en = "Draw both distances on one bar of fifths."\n', ''), "problem[p1].work.en: Problem p1 needs a work line in en"),
    (('en = ["3 fifths and 4 fifths are 7 fifths.", "7 fifths is 1 whole and 2 fifths: {} miles."]',
      'en = ["3 fifths and 4 fifths are 7 fifths.", "7 fifths is 1 whole and 2 fifths."]'),
     "problem[p1].solution.en: Problem p1: the last step of the solution in en states the answer."),
    (('en = ["A.", "B.", "C."]', 'en = ["A {math}.", "B.", "C."]'), "problem[p1].hints: Problem p1: its hints has {math}"),
    (('form = "direct"', 'form = "direct"\ncolour = 1'), "problem[p1]: Problem p1 has colour, which is not one of its fields"),
    (('en = ["Count the fifths: 2 + 3 = 5 fifths.", "5 fifths make one whole."]', 'en = ["Count the fifths: {answer.9}."]'),
     "example: The worked example: its steps writes {answer.9}"),
])
def test_what_is_wrong_with_a_problem_is_said_at_the_path_of_its_field(tmp_path, change, said):
    # A message says first where the field it is about is: problem[p1].hints.es is the Spanish hints of problem p1.
    with pytest.raises(pack_file.PackError) as caught:
        pack_file.load(write(tmp_path, GOOD.replace(*change)))
    assert str(caught.value).startswith(said), caught.value
    assert caught.value.at == said.split(": ", 1)[0]


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_field_path_comes_after_the_version_and_never_before_the_format_version(tmp_path):
    # A version names itself first, then the field; the format version, and the pack as a whole, have no field path.
    with pytest.raises(pack_file.PackError, match=r"^Version B: problem\[\w+\]"):
        pack_file.load(write(tmp_path, VERSIONS.replace("given = { total = 168, seats = 14 }", "given = { total = 168, seats = true }")))
    with pytest.raises(pack_file.PackError) as caught:
        pack_file.load(write(tmp_path, GOOD.replace("format_version = 2", "format_version = 3")))
    assert caught.value.at is None and str(caught.value).startswith("pack.toml is written in format_version = 3"), caught.value
    with pytest.raises(pack_file.PackError) as caught:
        pack_file.load(write(tmp_path, "paper = \"legal\"\n" + GOOD))
    assert caught.value.at is None and str(caught.value).startswith("paper is"), caught.value
    # Two problems wrong: each is said at its own path, in turn.
    second = GOOD[GOOD.index("[[problem]]"):].replace('id = "p1"', 'id = "p2"').replace('level = "practice"', 'level = "hard"')
    with pytest.raises(pack_file.PackError) as caught:
        pack_file.load(write(tmp_path, GOOD.replace('es = ["A.", "B.", "C."]', 'es = ["A."]') + second))
    assert re.match(r"problem\[p1\]\.hints\.es: .* problem\[p2\]\.level: ", str(caught.value)), caught.value


def test_an_items_file_says_where_an_item_is_wrong(tmp_path):
    path = tmp_path / "items.toml"
    path.write_text('format_version = 2\nlangs = ["en", "es"]\n[[item]]\nid = "retry"\ntext = "Find 2 + 2."\nanswer = "4"\ncheck = "2 + 2"\n',
                    encoding="utf-8")
    with pytest.raises(pack_file.PackError) as caught:
        pack_file.load_items(path)
    assert str(caught.value).startswith("item[retry].text: Item retry: text is what the item asks"), caught.value


def test_legacy_math_placeholder_is_refused_in_every_printed_and_accessible_field(tmp_path):
    # Exact reproduction on MA.K.NSO.1.1.toml: title.en and figure.alt.en.
    root = Path(__file__).resolve().parent.parent
    k8 = (root / "tests" / "fixtures" / "k8" / "MA.K.NSO.1.1.toml").read_text(encoding="utf-8")
    for old, new, field in (
        ('en = "Count a group and write the number"', 'en = "Count {math}"', "title.en"),
        ('alt = { en = "Some frogs, spread about." }', 'alt = { en = "Some {math} frogs." }', "figure.alt"),
    ):
        with pytest.raises(pack_file.PackError, match=r"\{math\}.*nothing fills in") as caught:
            pack_file.load(write(tmp_path, k8.replace(old, new, 1), versioned=False))
        assert field in str(caught.value), (field, str(caught.value))

    # Other printed/accessible fields: focus, figure table cell, inside LaTeX without macro, choices, trap.mistake.
    cases = [
        (GOOD.replace('langs = ["en", "es"]', 'langs = ["en", "es"]\nfocus = { en = "Adding {math}.", es = "Sumando." }'), "focus"),
        (GOOD.replace('en = "Maya ran 3/5 of a mile and then 4/5 of a mile."',
                      "en = 'Maya ran \\({math}\\) of a mile.'"), "text"),
        (GOOD.replace('form = "direct"', 'form = "direct"\nfigure = { table = [["{math}", 1], ["b", 2]] }'), "figure"),
        (GOOD.replace('form = "direct"', 'form = "direct"\nchoices = ["{math}", "1 2/5", "3/5", "4/5"]'), "choices"),
        (GOOD.replace('form = "direct"', 'form = "direct"\ntrap = [{ gives = "F(7, 10)", mistake = { en = "Adds { math }.", es = "Suma." } }]'), "trap"),
    ]
    for body, field in cases:
        assert body != GOOD, field
        with pytest.raises(pack_file.PackError, match=r"\{\s*math\s*\}.*nothing fills in") as caught:
            pack_file.load(write(tmp_path, body))
        assert field in str(caught.value), (field, str(caught.value))

    # Items file: figure.alt and lines.
    with pytest.raises(pack_file.PackError, match=r"\{math\}"):
        pack_file.check_items({"langs": ["en"], "item": [dict(ITEM, figure={"objects": 3, "as": "apple", "alt": {"en": "Three {math} apples."}})]})
    with pytest.raises(pack_file.PackError, match=r"\{math\}"):
        pack_file.check_items({"langs": ["en"], "item": [ITEM], "lines": ["Review {math} carefully."]})

    # Positive controls: legitimate LaTeX macros (\text{math}, \frac{3}{5}) and supported placeholders still pass.
    ok_latex = GOOD.replace('en = "Maya ran 3/5 of a mile and then 4/5 of a mile."',
                            "en = 'Maya did \\(\\text{math}\\) with \\(\\frac{3}{5}\\).'")
    assert pack_file.load(write(tmp_path, ok_latex))


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_custom_things_state_is_isolated_per_call_across_packs_items_and_plans(tmp_path):
    import base64
    import copy
    import lesson_plan

    # Minimal 1x1 PNG for an image-only custom thing (no outline).
    png = base64.b64decode(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
    )
    (tmp_path / "gem.png").write_bytes(png)

    sunflake_def = '\n[things.sunflake]\nmain = "yellow"\nparts = [["main", 0, 0, 6]]\n'
    gem_img_def = '\n[things.gem]\nimage = "gem.png"\n'
    gem_parts_def = '\n[things.gem]\nmain = "blue"\nparts = [["main", 0, 0, 6]]\n'

    sunflake_item = {"langs": ["en"], "item": [dict(ITEM, figure={"objects": 3, "as": "sunflake"})]}

    # 1. Before any custom pack: unknown thing fails in items.
    with pytest.raises(pack_file.PackError, match="sunflake"):
        pack_file.check_items(sunflake_item)

    # 2. Valid pack defining sunflake (parts) and gem (image without outline) succeeds for legal uses (including scene, key_figure).
    legal_pack = GOOD.replace(
        'form = "direct"',
        'form = "direct"\nfigure = { scene = [{ thing = "sunflake", at = [2, 2] }] }\nkey_figure = { objects = 3, as = "sunflake" }',
    )
    assert pack_file.load(write(tmp_path, legal_pack + sunflake_def + gem_img_def))

    # Coloring image-only gem inside that pack fails for missing outline.
    bad_color = (
        'format_version = 2\nlangs = ["en"]\nsheet = "young"\ngrade = "K"\n'
        '[cite]\n"us-fl.best-math-2025" = ["MA.K.NSO.1.1"]\n'
        '[title]\nen = "Color gems"\n' + gem_img_def +
        '[[problem]]\nid = "p1"\nanswer = "2"\ncheck = "2"\n'
        'figure = { objects = 3, as = "gem", mark = "color", any = 2 }\n'
        'text = { en = "Color 2 gems." }\n'
    )
    with pytest.raises(pack_file.PackError, match="no outline"):
        pack_file.load(write(tmp_path, bad_color, versioned=False))

    # 3. Rejected pack that defined [things.sunflake] before raising must not leak sunflake.
    broken_pack = 'paper = "legal"\n' + GOOD + sunflake_def
    with pytest.raises(pack_file.PackError):
        pack_file.load(write(tmp_path, broken_pack))

    # 4. Standalone items still refuses sunflake (no leak!).
    with pytest.raises(pack_file.PackError, match="sunflake"):
        pack_file.check_items(sunflake_item)

    # 5. Lesson plan visual AND quick check figure still refuse sunflake (no leak!).
    base_plan = {
        "format_version": 2, "langs": ["en"], "grade": 4,
        "cite": {"us-fl.best-math-2025": ["MA.4.FR.2.2"]},
        "title": {"en": "Fractions"}, "goal": {"en": "Add fifths."},
        "success": {"en": ["Add fractions."]}, "materials": {"en": ["Strips."]},
        "method": "explicit", "who": "class", "minutes": 20, "start": {"en": "Review."},
        "step": [
            {"phase": "teach", "minutes": 5, "do": {"en": "Model."}},
            {"phase": "guided", "minutes": 5, "do": {"en": "Practice together."}},
            {"phase": "independent", "minutes": 5, "do": {"en": "Work alone."}},
            {"phase": "check", "minutes": 5, "do": {"en": "Exit ticket."}},
        ],
        "mistake": [{"seen": {"en": "Adds denominators."}, "move": {"en": "Show bars."}}],
        "support": {"en": "Use strips."}, "stretch": {"en": "Try mixed numbers."}, "next": {"en": "Subtract."},
        "check": {"text": {"en": "Find 1/5 + 2/5."}, "answer": "3/5", "check": "F(1, 5) + F(2, 5)"},
    }
    plan_visual = copy.deepcopy(base_plan)
    plan_visual["visual"] = [{"caption": {"en": "Three shapes."}, "figure": {"objects": 3, "as": "sunflake"}}]
    with pytest.raises(lesson_plan.PlanError, match="sunflake"):
        lesson_plan.check(plan_visual)

    plan_quick = copy.deepcopy(base_plan)
    plan_quick["check"]["figure"] = {"objects": 3, "as": "sunflake"}
    with pytest.raises(lesson_plan.PlanError, match="sunflake"):
        lesson_plan.check(plan_quick)

    # 6. Another pack without [things.sunflake] still refuses sunflake.
    with pytest.raises(pack_file.PackError, match="sunflake"):
        pack_file.load(write(tmp_path, legal_pack))

    # 7. Another pack defining [things.gem] WITH parts (outline available) allows coloring gem (no _no_outline leak!).
    color_gem_young = (
        'format_version = 2\nlangs = ["en"]\nsheet = "young"\ngrade = "K"\n'
        '[cite]\n"us-fl.best-math-2025" = ["MA.K.NSO.1.1"]\n'
        '[title]\nen = "Color gems"\n' + gem_parts_def +
        '[[problem]]\nid = "p1"\nanswer = "2"\ncheck = "2"\n'
        'figure = { objects = 3, as = "gem", mark = "color", any = 2 }\n'
        'text = { en = "Color 2 gems." }\n'
    )
    assert pack_file.load(write(tmp_path, color_gem_young, versioned=False))


def test_malformed_figure_lists_raise_pack_error_not_type_error():
    import pack_figures
    with pytest.raises(pack_file.PackError, match="currency"):
        pack_figures.check_figure({"money": ["quarter"], "currency": ["dollar"]}, "Problem p1", ["en"])
    with pytest.raises(pack_file.PackError, match="life_size"):
        pack_figures.check_figure({"ruler": 5, "unit": "in", "life_size": ["in"]}, "Problem p1", ["en"])


def test_picture_validator_registry_is_explicit_complete_and_matches_js_renderers():
    import subprocess
    import pack_figures
    root = Path(__file__).resolve().parent.parent
    # Every picture kind has an explicit validation path (either WHOLE_ONLY or a callable in PICTURE_CHECKS).
    assert set(pack_figures.PICTURE_CHECKS) == set(pack_figures.PICTURES)
    for kind in pack_figures.PICTURES:
        if kind in pack_figures.WHOLE_ONLY:
            assert kind in pack_figures.WHOLE and pack_figures.PICTURE_CHECKS[kind] is None
        else:
            assert callable(pack_figures.PICTURE_CHECKS[kind]), f"{kind} has no validator"
    # Matches the 69 JS figure renderers plus the separate box renderer in web/pages.js.
    done = subprocess.run(
        ["node", "-e", "require('./web/core.js'); console.log(JSON.stringify(require('./web/figures.js').KINDS))"],
        capture_output=True, text=True, cwd=root, check=True,
    )
    js_kinds = set(json.loads(done.stdout))
    assert js_kinds | {"box"} == set(pack_file.PICTURES) and "box" not in js_kinds


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_work_rows_validates_bounds_sheet_kind_and_loads_decimals_sample(tmp_path):
    root = Path(__file__).resolve().parent.parent
    assert pack_file.load(root / "samples" / "decimals-first-look" / "pack.toml")["problem"][2]["work_rows"] == 12
    for good in (4, 12, 24):
        raw = GOOD.replace('level = "practice"\n', f'level = "practice"\nwork_rows = {good}\n', 1)
        assert pack_file.load(write(tmp_path, raw))["problem"][0]["work_rows"] == good
    for bad in (3, 25, 12.0, True, "12"):
        raw = GOOD.replace('level = "practice"\n', f'level = "practice"\nwork_rows = {json.dumps(bad)}\n', 1)
        with pytest.raises(pack_file.PackError, match="work_rows"):
            pack_file.load(write(tmp_path, raw))
    young = (root / "samples" / "counting-to-five" / "pack.toml").read_text(encoding="utf-8").replace('id = "frogs"\n', 'id = "frogs"\nwork_rows = 8\n', 1)
    with pytest.raises(pack_file.PackError, match="work_rows"):
        pack_file.load(write(tmp_path, young))


def test_dsl_registry_matches_rust_builtins_bidirectionally():
    root = Path(__file__).resolve().parent.parent
    builtins_rs = (root / "rust" / "crates" / "math-engine-dsl" / "src" / "builtins.rs").read_text(encoding="utf-8")
    arity_block = builtins_rs.split("const ARITY")[1].split("const FLAGS")[0]
    all_names = sorted(set(re.findall(r'"([^"]+)"', arity_block)))
    rust_plain = {n for n in all_names if "." not in n}
    rust_static = {n for n in all_names if "." in n and not n.startswith(".")}
    rust_methods = {n[1:] for n in all_names if n.startswith(".")}

    reg = pack_file.schema()["dsl_registry"]
    constants = set(reg["constants"])
    context_objs = {"figure", "given"}
    context_fns = set(reg["context"]) - context_objs
    core = set(reg["core_verified"])
    utilities = set(reg["public_utilities"])
    school = set(reg["public_school_helpers"])
    aliases = set(reg["aliases"])
    buckets = [core, context_fns, utilities, school, aliases]
    for i, a in enumerate(buckets):
        for b in buckets[i + 1:]:
            assert not (a & b), f"duplicate registry classification: {a & b}"
    assert core | context_fns | utilities | school | aliases == rust_plain
    assert core | constants | context_objs | context_fns == set(pack_file.CHECK_NAMES)
    assert set(reg["static_methods"]) == rust_static
    primary_methods = set(reg["methods"])
    unindexed_methods = set(reg["unindexed_methods"])
    assert not (primary_methods & unindexed_methods)
    assert primary_methods | unindexed_methods == rust_methods
