"""A lesson plan the teacher decided, in a file the kit can check and print.

The interview is in the skill. This tests the file it ends in: that the plan holds together (minutes, order,
benchmarks, languages, the method's own shape), that it identifies no student, and that the page shows all of it.
"""
import copy
import json
import re
import shutil
import subprocess
import sys
import tomllib
from pathlib import Path

import pytest

import lesson_plan
from lesson_plan import PlanError

ROOT = Path(__file__).resolve().parent.parent
SCRIPT = Path(lesson_plan.__file__)


def T(text):
    return {"en": text}


# A small plan that holds together: a class, explicit instruction, 30 minutes.
GOOD = {
    "format_version": 2, "grade": 5, "standard": [{"code": "5.NF.A.1", "from": "Synthetic Fractions Fixture", "text": "Add fractions with unlike denominators."}], "langs": ["en"],
    "who": "class", "minutes": 30, "method": "explicit",
    "title": T("Adding fractions with unlike denominators"),
    "goal": T("Add two fractions with different denominators by renaming them first."),
    "success": {"en": ["Renames both fractions before adding.", "Explains why the denominators must match."]},
    "start": T("They add fractions with like denominators."),
    "materials": {"en": ["Fraction strips"]},
    "step": [
        {"phase": "open", "minutes": 5, "do": T("Two quick like-denominator sums on the board.")},
        {"phase": "teach", "minutes": 8, "do": T("Model 1/2 + 1/3 with strips, thinking aloud."), "ask": {"en": ["Can we add halves and thirds as they are?"]}},
        {"phase": "guided", "minutes": 7, "do": T("Two problems together; every student answers on a whiteboard.")},
        {"phase": "independent", "minutes": 6, "do": T("Four problems alone.")},
        {"phase": "check", "minutes": 4, "do": T("One question on a slip of paper.")},
    ],
    "mistake": [{"seen": T("Adds tops and bottoms: 1/2 + 1/3 = 2/5."), "move": T("Ask whether 2/5 is more or less than 1/2.")}],
    "support": T("Keep the strips out."), "stretch": T("Three fractions at once."), "next": T("Subtracting."),
    "check": {"text": T("What is \\(\\frac{1}{2} + \\frac{1}{3}\\)?"), "answer": "5/6", "show_as": "fraction",
              "check": "F(1, 2) + F(1, 3)"},
}


def plan(**changes):
    """GOOD with the changes made: a change to None takes the field out."""
    p = copy.deepcopy(GOOD)
    p.update(changes)
    return {key: value for key, value in p.items() if value is not None}


def plan_fl(**changes):
    """GOOD citing Florida B.E.S.T. instead of [[standard]], for Florida-specific tests."""
    p = copy.deepcopy(GOOD)
    p.pop("standard", None)
    p["cite"] = {"us-fl.best-math-2025": ["MA.5.FR.2.1", "MA.K12.MTR.2.1"]}
    p.update(changes)
    return {key: value for key, value in p.items() if value is not None}


def florida(*codes):
    """A plan's citations of Florida's codes, standards and practices together, as format version 2 writes them."""
    return {"us-fl.best-math-2025": list(codes)}


def steps(*phases_minutes):
    return [{"phase": phase, "minutes": minutes, "do": T("Something to do.")} for phase, minutes in phases_minutes]


def refused(p, words):
    with pytest.raises(PlanError) as caught:
        lesson_plan.check(p)
    assert re.search(words, str(caught.value), re.I), str(caught.value)


def fenced(name):
    text = (ROOT / "reference" / name).read_text(encoding="utf-8")
    return re.search(r"```toml\n(.*?)```", text, re.S).group(1)


# ---------- plans that hold together ----------

def test_a_plan_that_holds_together_passes():
    assert lesson_plan.check(plan())["method"] == "explicit"


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_sample_plan_passes():
    lesson_plan.load(ROOT / "samples" / "trig-first-look" / "plan.toml")


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_example_plan_fixture_passes():
    lesson_plan.load(ROOT / "tests" / "fixtures" / "example_plan.toml")


# ---------- the shape every plan has ----------

def test_the_minutes_of_the_steps_add_up_to_the_lesson():
    refused(plan(minutes=35), r"add up to 30.*35")


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_benchmark_must_be_a_real_code():
    refused(plan(cite=florida("MA.5.FR.9.9")), r"MA\.5\.FR\.9\.9 is not a code of us-fl\.best-math-2025")


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_grade_a_plan_states_is_the_grade_of_a_benchmark_it_cites():
    refused(plan_fl(grade=3), r"grade = 3 is the grade of the content, and none of the plan's standards is a grade 3 standard: MA\.5\.FR\.2\.1 is grade 5\.")
    refused(plan_fl(grade="K"), r"none of the plan's standards is a kindergarten standard")
    # A benchmark of the grade beside one it builds on, a plan with standards from elsewhere and no benchmark, and pre-K.
    lesson_plan.check(plan_fl(grade=5, cite=florida("MA.4.FR.2.2", "MA.5.FR.2.1")))
    lesson_plan.check(plan_fl(grade=3, cite=None, standard=OTHER))


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_plan_may_name_a_benchmark_from_kindergarten_to_grade_2():
    for grade, code in (("K", "MA.K.NSO.1.1"), (1, "MA.1.FR.1.1"), (2, "MA.2.GR.2.2")):
        lesson_plan.check(plan(grade=grade, cite=florida(code)))
    refused(plan(cite=florida("MA.K.NSO.9.9")), r"MA\.K\.NSO\.9\.9 is not a code of us-fl\.best-math-2025")


def test_a_plan_written_in_format_version_one_is_refused_and_told_how_to_cite():
    refused(plan(format_version=None), r"says first which version of the format it is written in: put format_version = 2 at the top")
    refused(plan(format_version=1), r"format_version = 1, which this kit no longer reads")
    for field in ("benchmarks", "practices"):
        refused(plan(**{field: ["MA.5.FR.2.1"]}), rf"{field} is how format version 1 cited Florida's codes.*\[cite\]")


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_practice_must_be_one_of_floridas_seven():
    refused(plan(cite=florida("MA.5.FR.2.1", "MA.K12.MTR.8.1")), r"MTR\.8\.1")


def test_the_method_who_and_phase_must_be_known():
    refused(plan(method="lecture"), r"method")
    refused(plan(who="everyone"), r"who")
    p = plan()
    p["step"][1]["phase"] = "magic"
    refused(p, r"phase")


def test_the_lesson_ends_with_the_quick_check():
    p = plan()
    p["step"] = p["step"][:-1] + [{"phase": "independent", "minutes": 4, "do": T("More problems.")}]
    refused(p, r"end.*check")


def test_the_quick_check_is_worked_out_by_code():
    p = plan()
    del p["check"]["check"]
    refused(p, r"check.*code|work.*out")


def test_every_text_is_written_in_every_language_the_plan_lists():
    p = plan(langs=["en", "es"])
    refused(p, r"es")


def test_a_plan_names_at_least_one_mistake_to_watch_for():
    refused(plan(mistake=[]), r"mistake")


def test_a_plan_with_a_students_details_is_refused():
    p = plan()
    p["start"] = T("Email the parent at someone@example.com first.")
    refused(p, r"email")
    p = plan()
    p["step"][0]["do"] = T("Say: my name is on the board.")
    refused(p, r"name")


# ---------- each method's own shape ----------

def test_explicit_instruction_models_then_guides_then_lets_go():
    refused(plan(step=steps(("open", 5), ("guided", 8), ("teach", 7), ("independent", 6), ("check", 4))), r"teach.*guided.*independent")


def test_problem_first_puts_the_problem_before_the_teaching():
    refused(plan(method="problem-first", step=steps(("open", 5), ("teach", 8), ("explore", 7), ("discuss", 6), ("check", 4))), r"explore.*before")
    lesson_plan.check(plan(method="problem-first", step=steps(("open", 5), ("explore", 10), ("discuss", 7), ("independent", 4), ("check", 4))))


def test_worked_examples_come_before_working_alone():
    refused(plan(method="worked-examples", step=steps(("open", 5), ("independent", 8), ("examples", 7), ("guided", 6), ("check", 4))), r"examples.*before")


def test_concrete_pictures_symbols_go_in_that_order():
    refused(plan(method="cra", step=steps(("open", 5), ("symbols", 8), ("pictures", 7), ("concrete", 6), ("check", 4))), r"concrete.*pictures.*symbols")


SOCRATIC = dict(method="socratic", who="one", subskill=[{"en": "Name the hypotenuse", "target": 4}, {"en": "Name opposite and adjacent", "target": 4}],
                step=steps(("open", 3), ("diagnose", 7), ("questions", 16), ("check", 4)))


def test_socratic_tutoring_passes_for_one_student():
    lesson_plan.check(plan(**SOCRATIC))


def test_socratic_tutoring_is_for_one_student_or_a_small_group():
    refused(plan(**{**SOCRATIC, "who": "class"}), r"one student or a small group")


def test_socratic_tutoring_starts_with_a_diagnostic_and_tracks_subskills():
    refused(plan(**{**SOCRATIC, "step": steps(("open", 3), ("questions", 23), ("check", 4))}), r"diagnos")
    refused(plan(**{**SOCRATIC, "subskill": [{"en": "Only one", "target": 4}]}), r"subskill")
    refused(plan(**{**SOCRATIC, "subskill": [{"en": "A", "target": 7}, {"en": "B", "target": 4}]}), r"level.*0 to 5|target")


# ---------- the page ----------

def page_of(p, tmp_path):
    (tmp_path / "plan.toml").write_text(toml_of(p), encoding="utf-8")
    return lesson_plan.build(tmp_path / "plan.toml")


def toml_of(p):
    """A small TOML writer for the test plans: enough for strings, numbers, lists and tables."""
    def value(v):
        if isinstance(v, str):
            return json.dumps(v, ensure_ascii=False)
        if isinstance(v, (int, float)):
            return str(v)
        if isinstance(v, list):
            return "[" + ", ".join(value(x) for x in v) + "]"
        if isinstance(v, dict):
            return "{" + ", ".join(f"{json.dumps(k)} = {value(x)}" for k, x in v.items()) + "}"
        raise TypeError(v)
    return "\n".join(f"{json.dumps(k)} = {value(v)}" for k, v in p.items()) + "\n"


def test_the_writer_used_here_round_trips():
    assert tomllib.loads(toml_of(GOOD)) == GOOD


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_page_shows_everything_the_teacher_decided(tmp_path):
    page = page_of(plan_fl(), tmp_path)
    for text in ["Adding fractions with unlike denominators", "renaming them first", "Renames both fractions", "Fraction strips",
                 "Model 1/2 + 1/3 with strips", "Can we add halves and thirds", "Adds tops and bottoms", "Keep the strips out",
                 "Three fractions at once", "Subtracting", "Explicit instruction"]:
        assert text in page, text
    assert "MA.5.FR.2.1" in page and "mathbeststandardsfinal.pdf#page=" in page
    assert "more than one way" in page                     # the practice, in words
    assert re.search(r"\b30 min\b", page)                    # the total time


def test_the_quick_checks_answer_stays_hidden_until_the_page_has_worked_it_out(tmp_path):
    page = page_of(plan(), tmp_path)
    assert re.search(r'id="kit-plan-answer"[^>]*hidden', page)
    data = json.loads(re.search(r'<script type="application/json" id="kit-plan">(.*?)</script>', page, re.S).group(1))
    assert data["problem"][0]["check"] == GOOD["check"]["check"]


def test_a_socratic_plan_shows_its_skill_map(tmp_path):
    page = page_of(plan(**SOCRATIC), tmp_path)
    assert "Name the hypotenuse" in page and "Skill map" in page


def test_a_plan_in_two_languages_offers_both(tmp_path):
    p = plan(langs=["en", "es"])
    def both(value):
        if isinstance(value, dict) and "en" in value and set(value) <= {"en", "target"}:
            text = value["en"]
            return {**value, "es": [x + " (es)" for x in text] if isinstance(text, list) else text + " (es)"}
        if isinstance(value, dict):
            return {k: both(v) for k, v in value.items()}
        if isinstance(value, list):
            return [both(v) for v in value]
        return value
    p = both(p)
    page = page_of(p, tmp_path)
    assert "Renames both fractions before adding. (es)" in page and 'data-lang="both"' in page


# ---------- the command ----------

def test_the_check_command_says_ok_or_says_what_to_fix(tmp_path):
    good = tmp_path / "good.toml"
    good.write_text(toml_of(plan()), encoding="utf-8")
    ok = subprocess.run([sys.executable, str(SCRIPT), "check", str(good)], capture_output=True, text=True)
    assert ok.returncode == 0 and "holds together" in ok.stdout
    bad = tmp_path / "bad.toml"
    bad.write_text(toml_of(plan(minutes=35)), encoding="utf-8")
    no = subprocess.run([sys.executable, str(SCRIPT), "check", str(bad)], capture_output=True, text=True)
    assert no.returncode == 1 and "PLAN NOT READY" in no.stdout and "35" in no.stdout


def test_the_build_command_writes_the_page(tmp_path):
    source = tmp_path / "plan.toml"
    source.write_text(toml_of(plan()), encoding="utf-8")
    out = tmp_path / "plan.html"
    run = subprocess.run([sys.executable, str(SCRIPT), "build", str(source), "--out", str(out)], capture_output=True, text=True)
    assert run.returncode == 0 and out.read_text(encoding="utf-8").startswith("<!doctype html>")


@pytest.mark.skipif(not shutil.which("node"), reason="node is not installed")
def test_node_works_out_the_quick_check_the_same_way_the_page_does(tmp_path):
    source = tmp_path / "plan.toml"
    source.write_text(toml_of(plan()), encoding="utf-8")
    run = subprocess.run(["node", str(ROOT / "src" / "check_answers.mjs"), "--plan", str(source)], capture_output=True, text=True)
    assert run.returncode == 0 and "ok" in run.stdout
    wrong = plan()
    wrong["check"]["answer"] = "2/5"
    source.write_text(toml_of(wrong), encoding="utf-8")
    run = subprocess.run(["node", str(ROOT / "src" / "check_answers.mjs"), "--plan", str(source)], capture_output=True, text=True)
    assert run.returncode == 1 and "FAIL" in run.stdout
    # A quick check is read against the operation its words name, as a pack's problem is.
    added = plan()
    added["check"] = {"text": {"en": "A hall has 3 rows of 4 seats. How many seats are in the hall?"}, "answer": "7", "check": "3 + 4"}
    source.write_text(toml_of(added), encoding="utf-8")
    run = subprocess.run(["node", str(ROOT / "src" / "check_answers.mjs"), "--plan", str(source)], capture_output=True, text=True)
    assert run.returncode == 1 and 'The en words ask for a product ("3 rows of 4")' in run.stdout, run.stdout + run.stderr


def test_a_plan_page_carries_its_quick_check_checked_and_none_of_the_engine(tmp_path):
    # The quick check is checked, and its answer drawn, when the page is built: the page needs no engine to show it.
    page = page_of(plan(), tmp_path)
    for part in ('id="kit-core"', 'id="kit-interpreter"', 'id="math-engine-wasm"', "root.KitPages = api", "KitChecks"):
        assert part not in page
    data = json.loads(re.search(r'<script type="application/json" id="kit-plan">(.*?)</script>', page, re.S).group(1).replace("<\\/", "</"))
    assert data["drawn"]["results"][0]["ok"] is True and data["drawn"]["answer"]
    assert len(page.encode("utf-8")) < 200_000


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_kindergarten_plan_is_called_kindergarten_and_never_grade_k(tmp_path):
    page = page_of(plan(grade="K", cite=florida("MA.K.NSO.1.1")), tmp_path)
    assert "Kindergarten content" in page and "Grade K" not in page
    assert "Grade 5 content" in page_of(plan(), tmp_path)
    spanish = plan(grade="K", cite=florida("MA.K.NSO.1.1"), langs=["es"])
    spanish = json.loads(json.dumps(spanish).replace('"en":', '"es":'))
    assert "Contenido de kínder" in page_of(spanish, tmp_path)


# ---------- any language the teacher plans in ----------

def in_haitian(p):
    """The GOOD plan with its text in Haitian Creole (stand-in words for the test), and the words the page needs."""
    def swap(value):
        if isinstance(value, dict) and set(value) == {"en"}:
            text = value["en"]
            return {"ht": [f"ht {x}" for x in text] if isinstance(text, list) else f"ht {text}"}
        if isinstance(value, dict):
            return {k: swap(v) for k, v in value.items()}
        if isinstance(value, list):
            return [swap(v) for v in value]
        return value
    out = swap(copy.deepcopy(p))
    out["langs"] = ["ht"]
    out["words"] = {"ht": dict(HT_PLAN_WORDS)}
    return out


HT_PLAN_WORDS = {
    "language": "Kreyòl ayisyen", "goal": "Objektif", "success": "Kijan w ap konnen", "start": "Kote yo kòmanse",
    "benchmarks": "Referans B.E.S.T. Florid", "practices": "Rezònman yo pratike", "materials": "Materyèl", "flow": "Leson an",
    "min": "min", "ask": "Mande", "listen": "Koute", "skills": "Kat konpetans", "skillsNote": "Nivo: 0 a 5.", "target": "sib",
    "mistakes": "Erè pou veye", "seen": "Sa w wè", "move": "Sa pou w fè", "support": "Sipò", "stretch": "Defi",
    "next": "Sa k ap vini", "quickCheck": "Ti verifikasyon nan fen", "check": "Ti verifikasyon", "answer": "Repons", "checking": "N ap kalkile repons lan.",
    "confirmed": "Yon pwogram kalkile repons lan.", "notOk": "Repons lan pa t ka verifye.", "method": "Metòd",
    "print": "Pou enprime, sèvi ak kòmand Enprime navigatè a.", "grade": "Kontni klas {}", "highSchool": "Kontni lekòl segondè",
    "explicit": "Ansèyman eksplisit", "class": "Yon klas",
    "open": "Ouvèti", "teach": "Anseye", "guided": "Pratik gide", "independent": "Pou kont yo",
    "MA.K12.MTR.2.1": "Montre konpreyansyon nan reprezante yon pwoblèm plizyè fason.",
}


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_plan_in_a_language_the_kit_does_not_ship_builds_with_its_own_words(tmp_path):
    p = in_haitian(plan_fl())
    lesson_plan.check(copy.deepcopy(p))
    page = page_of(p, tmp_path)
    for word in ["Objektif", "Ansèyman eksplisit", "Yon klas", "Pratik gide", "Kontni klas 5", "ht Adding fractions"]:
        assert word in page, word


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_plan_in_another_language_must_name_every_word_its_page_prints(tmp_path):
    p = in_haitian(plan_fl())
    del p["words"]["ht"]["guided"]          # a phase this plan uses
    refused(p, r"words\.ht.*guided")
    p = in_haitian(plan_fl())
    del p["words"]["ht"]["MA.K12.MTR.2.1"]  # a practice this plan names
    refused(p, r"words\.ht.*MTR\.2\.1")


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_kindergarten_plan_in_another_language_gives_the_word_for_kindergarten(tmp_path):
    p = in_haitian(plan_fl(grade="K", cite=florida("MA.K.NSO.1.1")))
    refused(p, r"words\.ht.*kindergarten")
    p["words"]["ht"]["kindergarten"] = "Kontni jadendanfan"
    lesson_plan.check(copy.deepcopy(p))
    assert "Kontni jadendanfan" in page_of(p, tmp_path)
    lesson_plan.check(in_haitian(plan_fl()))                    # and a plan for another grade does not need it


def test_a_plan_lists_one_or_two_language_codes():
    refused(plan(langs=["en", "es", "ht"]), r"one or two")
    refused(plan(langs=["english"]), r"language code")


OTHER = [{"code": "K.CC.B.4", "from": "Common Core State Standards for Mathematics", "text": "Connect counting to cardinality."}]


def test_a_plan_can_work_to_a_standard_from_anywhere_given_with_its_wording(tmp_path):
    lesson_plan.check(plan(cite=None, standard=OTHER))
    lesson_plan.check(plan(standard=OTHER))
    page = page_of(plan(cite=None, standard=OTHER), tmp_path)
    assert "K.CC.B.4" in page and "Common Core State Standards for Mathematics" in page and "Connect counting to cardinality." in page
    assert "<script>alert" not in page_of(plan(standard=[{"from": "<script>alert(1)</script>", "text": "Count."}]), tmp_path)


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_plan_needs_a_standard_of_some_kind_and_a_whole_one():
    refused(plan_fl(cite=None), r"needs at least one standard")
    refused(plan_fl(standard=[{"code": "K.CC.B.4", "text": "Count."}]), r"from says whose standard it is")
    refused(plan_fl(standard=[{"from": "Common Core"}]), r"text is the standard's own wording")
    refused(plan_fl(cite=florida("K.CC.B.4")), r"K\.CC\.B\.4 is not a code of us-fl\.best-math-2025.*--framework")


def test_a_plan_can_be_for_pre_k(tmp_path):
    early = [{"code": "V.A.5", "from": "Florida Early Learning and Developmental Standards, 4 Years Old to Kindergarten (2017)",
              "text": "Make a group of a given number of objects and count it, to 10 and beyond."}]
    page = page_of(plan(grade="PK", cite=None, standard=early), tmp_path)
    assert "Pre-K content" in page and "Grade PK" not in page


def test_a_plan_accepts_a_standard_from_anywhere_and_schema_lists_pre_k():
    other = [{"code": "K.CC.B.4", "from": "Common Core State Standards for Mathematics",
              "text": "Understand the relationship between numbers and quantities; connect counting to cardinality."}]
    lesson_plan.check(plan(cite=None, standard=other))
    assert "preK" in lesson_plan.schema()["words"]["conditional"]


def test_a_field_the_kit_does_not_know_is_refused_in_a_plan_and_in_each_of_its_tables():
    # A slip in a name used to drop the field without a word; so did a quick check's given, which no page prints.
    for change, message in [
        (lambda p: p.update(matrials=p.pop("materials")), "The plan has matrials, which is not one of its fields, so it would be ignored. Did you mean materials?"),
        (lambda p: p["step"][0].update(minute=5), "Step 1 has minute.*Did you mean minutes?"),
        (lambda p: p["mistake"][0].update(sen=T("x")), "Mistake 1 has sen.*Did you mean seen?"),
        (lambda p: p["check"].update(hints={"en": ["Add."]}), r"The quick check has hints, which is not one of its fields, so it would be ignored\. Its fields are: text, answer, check, cross_check, show_as, given, figure, unit"),
        (lambda p: p["check"].update(show_ass="mixed"), "The quick check has show_ass.*Did you mean show_as?"),
    ]:
        plan = copy.deepcopy(GOOD)
        change(plan)
        with pytest.raises(PlanError, match=message):
            lesson_plan.check(plan)
    assert lesson_plan.schema()["quick_check_fields"] == ["text", "answer", "check", "cross_check", "show_as", "given", "figure", "unit", "letters"]


# ---------- the math in a plan's words, and a quick check with given numbers, a picture and a unit ----------

def plan_checks(p, tmp_path):
    source = tmp_path / "plan.toml"
    source.write_text(toml_of(p), encoding="utf-8")
    return subprocess.run(["node", str(ROOT / "src" / "check_answers.mjs"), "--plan", str(source)], capture_output=True, text=True)


@pytest.mark.skipif(not shutil.which("node"), reason="node is not installed")
def test_an_equation_of_numbers_in_a_plans_lines_is_worked_out_and_the_mistake_it_describes_is_left_alone(tmp_path):
    # GOOD's mistake is seen as 1/2 + 1/3 = 2/5: wrong on purpose, and left as it is.
    assert plan_checks(plan(), tmp_path).returncode == 0
    slip = plan()
    slip["step"][1]["do"] = T("Model 1/2 + 1/3 = 2/5 with strips, thinking aloud.")
    run = plan_checks(slip, tmp_path)
    assert run.returncode == 1 and "look  the lines" in run.stdout, run.stdout
    assert "Step 2 (do) writes 1/2 + 1/3 = 2/5, where 1/2 + 1/3 is 5/6." in run.stdout, run.stdout
    broken = plan(support=T("Keep the \\(\\frac{1}{2\\) strips out."))
    run = plan_checks(broken, tmp_path)
    assert run.returncode == 1 and "FAIL  the lines" in run.stdout and "Support has LaTeX a page cannot typeset" in run.stdout, run.stdout


ROPE = {"text": T("A rope is {given.long} m long. Cut it into {given.parts} equal pieces. How long is each piece?"), "answer": "3/4",
        "show_as": "fraction", "unit": {"en": "m"}, "given": {"long": 3, "parts": 4}, "check": "F(given.long, given.parts)",
        "figure": {"strip": [{"parts": [[1, "?"], [1, ""], [1, ""], [1, ""]], "total": "{given.long} m"}]}}


def test_a_quick_check_takes_given_numbers_a_picture_and_a_unit(tmp_path):
    rope = lesson_plan.check(plan(check=copy.deepcopy(ROPE)))
    asked = lesson_plan.quick_check(rope)["problem"][0]
    assert asked["given"] == {"long": 3, "parts": 4} and asked["unit"] == {"en": "m"} and "strip" in asked["figure"]
    page = page_of(plan(check=copy.deepcopy(ROPE)), tmp_path)
    assert "A rope is 3 m long. Cut it into 4 equal pieces." in page, "the page prints the numbers before its script runs"
    loose = copy.deepcopy(ROPE)
    loose["given"]["extra"] = 5
    refused(plan(check=loose), r"given extra is not printed in its text")
    if shutil.which("node"):
        run = plan_checks(plan(check=copy.deepcopy(ROPE)), tmp_path)
        assert run.returncode == 0 and "ok    check" in run.stdout, run.stdout + run.stderr


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_plan_cites_an_access_point_with_a_link_to_its_own_page(tmp_path):
    page = page_of(plan(cite=florida("MA.5.FR.2.AP.1b")), tmp_path)
    assert '<a href="https://cdn.fldoe.org/core/fileparse.php/20573/urlt/5-5.pdf#page=39"' in page and "An access point of MA.5.FR.2.1" in page


TINY_PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\xcf\xc0"
    b"\x00\x00\x03\x01\x01\x00\x18\xdd\x8d\xb0\x00\x00\x00\x00IEND\xaeB`\x82"
)


def test_plan_supports_selectable_layout_templates_and_refuses_unknown(tmp_path):
    assert lesson_plan.schema()["layouts"] == ["editorial", "guide", "edition"]
    assert lesson_plan.schema()["visual_fields"] == ["caption", "figure", "image"]
    for chosen, page_rule in (("editorial", "size: 8.5in 11in"), ("guide", "size: 11in 8.5in"), ("edition", "size: 8.5in 11in")):
        page = page_of(plan(layout=chosen), tmp_path)
        assert f"plan-layout-{chosen}" in page and page_rule in page
    # CLI / build() layout override switches templates without modifying plan.toml.
    source = tmp_path / "override.toml"
    source.write_text(toml_of(plan(layout="editorial")), encoding="utf-8")
    overridden = lesson_plan.build(source, layout="guide")
    assert "plan-layout-guide" in overridden and "size: 11in 8.5in" in overridden
    refused(plan(layout="poster"), r"layout must be one of: editorial, guide, edition")


def test_plan_validates_and_inlines_cover_preview_and_visual_plates(tmp_path):
    assets = tmp_path / "assets"
    assets.mkdir()
    (assets / "art.png").write_bytes(TINY_PNG)
    p = plan(
        layout="edition",
        cover="assets/art.png",
        preview="assets/art.png",
        visual=[
            {"caption": T("Net diagram"), "figure": {"net": "box", "edges": [4, 3, 2], "unit": "ft"}},
            {"caption": T("Custom plate"), "image": "assets/art.png"},
        ],
    )
    page = page_of(p, tmp_path)
    assert "data:image/png;base64," in page and "Net diagram" in page and "Custom plate" in page
    data = json.loads(re.search(r'<script type="application/json" id="kit-plan">(.*?)</script>', page, re.S).group(1))
    assert data["visuals"][0]["net"] == "box" and data["visuals"][1] is None
    # Reject invalid image paths and invalid visual specs.
    with pytest.raises(PlanError, match="relative path|outside"):
        lesson_plan.check(plan(cover="../secret.png"), base_dir=tmp_path)
    with pytest.raises(PlanError, match="either figure or image"):
        lesson_plan.check(plan(visual=[{"caption": T("Empty")}]), base_dir=tmp_path)
    with pytest.raises(PlanError, match="either figure or image"):
        lesson_plan.check(plan(visual=[{"caption": T("Both"), "image": "assets/art.png", "figure": {"net": "box", "edges": [2, 2, 2]}}]), base_dir=tmp_path)


@pytest.mark.skipif(not shutil.which("node"), reason="node is not installed")
def test_a_quick_check_may_say_its_letters_are_above_zero(tmp_path):
    source = tmp_path / "plan.toml"
    for letters, ready in [(None, False), ({"x": "positive"}, True)]:
        p = plan()
        p["check"] = {"text": T("Simplify the square root of x squared."), "answer": "x", "show_as": "math", "check": 'root(P("x")^2)'}
        if letters:
            p["check"]["letters"] = letters
        assert lesson_plan.quick_check(lesson_plan.check(p))["problem"][0].get("letters") == letters
        source.write_text(toml_of(p), encoding="utf-8")
        run = subprocess.run(["node", str(ROOT / "src" / "check_answers.mjs"), "--plan", str(source)], capture_output=True, text=True)
        assert (run.returncode == 0) == ready, (letters, run.stdout + run.stderr)
    p = plan()
    p["check"]["letters"] = {"x": "whole"}
    with pytest.raises(PlanError, match='"positive", a number above zero'):
        lesson_plan.check(p)


def test_quick_check_reads_givens_from_a_numeric_picture(tmp_path):
    quick = {
        "text": T("Find the total on the dice."),
        "answer": "9",
        "given": {"a": 4, "b": 5},
        "figure": {"dice": ["{given.a}", "{given.b}"]},
        "check": "sum(figure.dice)",
    }
    p = plan(check=quick)
    run = plan_checks(p, tmp_path)
    assert run.returncode == 0, run.stdout + run.stderr
    assert "ok    check" in run.stdout
    page = page_of(p, tmp_path)
    assert '"dice": [4, 5]' in page
    assert "{given.a}" not in page and "{given.b}" not in page


# ---------- the places a plan fills in ----------

def test_the_quick_check_has_its_places_read_whether_or_not_it_gives_numbers():
    refused(plan(check={**GOOD["check"], "text": T("What is {given.top} + 1/3?")}), r"writes \{given\.top\}, and its given has no top")
    refused(plan(check={**GOOD["check"], "text": T("What is 1/2 + 1/3? {}")}), r"its text has \{\}")
    refused(plan(check={**GOOD["check"], "text": T("What is 1/2 + 1/3, {answer.1}?")}), r"writes \{answer\.1\}")


def test_a_place_outside_the_quick_check_is_refused_and_not_printed_as_written():
    p = plan()
    p["step"][1]["do"] = T("Model {given.top} with strips.")
    refused(p, r"step\[1\]\.do\.en has \{given\.top\}, a place that only the quick check")
    p = plan()
    p["mistake"][0]["move"] = T("Ask whether {math} is more than 1/2.")
    refused(p, r"mistake\[0\]\.move\.en has \{math\}")
    p = plan()
    p["step"][1]["do"] = T("Model \\(\\frac{1}{2}\\) with strips.")
    assert lesson_plan.check(p)


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_plan_in_high_school_is_named_high_school_whether_written_hs_or_912():
    for grade in ("HS", 912):
        page = lesson_plan.body(lesson_plan.check(plan(grade=grade, cite=florida("MA.912.AR.1.1"))))
        assert "High school content" in page and "Grade HS" not in page and "Grade 912" not in page


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_plan_page_says_the_language_it_opens_in():
    # Built where it lives: its cover picture sits beside it, as a sample's assets do.
    assert lesson_plan.build(str(ROOT / "samples" / "trig-first-look" / "plan.toml")).startswith(
        '<!doctype html>\n<html lang="en">'
    )


def test_legacy_math_placeholder_is_refused_in_plan_words_check_figure_and_latex():
    p = plan()
    p["check"]["figure"] = {"objects": 3, "as": "apple", "alt": T("Three {math} apples.")}
    refused(p, r"\{math\}")
    p = plan()
    p["check"]["figure"] = {"table": [["{math}", 1], ["b", 2]]}
    refused(p, r"\{math\}")
    p = plan()
    p["goal"] = T("Find \\({math}\\) with strips.")
    refused(p, r"goal\.en has \{math\}")
    p = plan()
    p["words"] = {"en": {"goal": "Goal {math}"}}
    refused(p, r"words\.en\.goal has \{math\}")
    # Legitimate LaTeX \text{math} still passes.
    p = plan()
    p["goal"] = T("Show \\(\\text{math}\\) with \\(\\frac{1}{2}\\).")
    assert lesson_plan.check(p)


def test_malformed_plan_list_fields_raise_plan_error_not_type_error():
    refused(plan(method=["explicit"]), r"method must be one of")
    refused(plan(who=["class"]), r"who must be one of")
    p = plan()
    p["step"][0]["phase"] = ["teach"]
    refused(p, r"Step 1: phase must be one of")
