"""Standards catalogs and the citations a pack, a plan or a chapter makes from them (docs/standards-language-design.md,
Phases 1 and 2). A citation says what the work is for: it is checked against the kit's catalogs, printed with its
framework's heading and link, and never handed to the math engine, whose lessons are the same whatever they are for."""
import json
import re
import shutil
import subprocess
import sys
import tomllib
from pathlib import Path

import pytest

import build_page
import lesson_plan
import lookup
import pack_file
from lesson_plan import PlanError

ROOT = Path(__file__).resolve().parent.parent
STANDARDS = ROOT / "reference" / "standards"
FL, EARLY, CA, MA, TX = ("us-fl.best-math-2025", "us-fl.early-learning-math-2017", "us-ca.ccssm-2013",
                         "us-ma.frameworks-math-2017", "us-tx.teks-math-2025")
node = pytest.mark.skipif(not shutil.which("node"), reason="node is not installed")

# A small pack with no citation in it: each test gives it its own.
BODY = '''
langs = ["en", "es"]
example = false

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


def write(tmp_path, head, name="pack.toml"):
    path = tmp_path / name
    path.write_text(head + BODY, encoding="utf-8")
    return path


def cite(**frameworks):
    return "cite = { " + ", ".join(f"{json.dumps(framework)} = {json.dumps(codes)}" for framework, codes in frameworks.items()) + " }\n"


def v2(*cited):
    return "format_version = 2\n" + "".join(cited)


def mechanical(text):
    """A format version 1 pack written as version 2, as a teacher's assistant would: format_version = 2 at the top,
    and each Florida code it cites in benchmarks and practices in [cite] instead, in the same order."""
    data = tomllib.loads(text)
    codes = list(data.get("benchmarks", [])) + list(data.get("practices", []))
    for field in ("benchmarks", "practices"):
        text = re.sub(rf"^{field} = \[.*?\]\n", "", text, count=1, flags=re.M | re.S)
    text = re.sub(r"^benchmarks = (\[.*?\])", rf'cite = {{ "{FL}" = \1 }}', text, flags=re.M | re.S)
    return f"format_version = 2\ncite = {{ \"{FL}\" = {json.dumps(codes)} }}\n" + text


# --- The catalogs ---------------------------------------------------------------------------------------------------

def test_the_kit_has_the_five_frameworks_of_phase_one_in_the_order_a_page_prints_them():
    assert lookup.installed() == [FL, EARLY, CA, MA, TX]
    assert sorted(path.stem for path in STANDARDS.glob("us-*.json")) == sorted(lookup.installed())


def test_every_catalog_is_whole_and_holds_to_its_schema():
    for framework in lookup.installed():
        data = json.loads((STANDARDS / f"{framework}.json").read_text(encoding="utf-8"))
        assert lookup.catalog_problems(data, framework) == [], framework
        book = lookup.catalog(framework)
        assert book.id == framework and len(book.by_code) == len(book.entries) > 0


def test_the_checks_in_lookup_are_the_schema_field_for_field():
    schema = json.loads((STANDARDS / "schema.json").read_text(encoding="utf-8"))
    assert set(schema["properties"]) == set(lookup.CATALOG_FIELDS)
    assert set(schema["required"]) == set(lookup.CATALOG_REQUIRED)
    assert set(schema["properties"]["source"]["properties"]) == set(lookup.SOURCE_FIELDS)
    assert set(schema["properties"]["source"]["required"]) == set(lookup.SOURCE_REQUIRED)
    entry = schema["$defs"]["entry"]
    assert set(entry["properties"]) == set(lookup.ENTRY_FIELDS) and set(entry["required"]) == set(lookup.ENTRY_REQUIRED)
    assert set(entry["properties"]["kind"]["enum"]) == set(lookup.KINDS)
    assert set(lookup.ENTRY_FIELDS) - set(entry["required"]) == set(lookup._ENTRY_TYPES)
    assert schema["properties"]["schema_version"]["const"] == lookup.CATALOG_VERSION


def test_floridas_catalogs_are_built_from_the_florida_reference_and_kept_in_step_with_it():
    done = subprocess.run([sys.executable, str(ROOT / "tools" / "build_catalogs.py"), "--check"], capture_output=True, text=True)
    assert done.returncode == 0, done.stdout + done.stderr
    book, records = lookup.catalog(FL), lookup.florida_codes()
    assert {entry["code"] for entry in book.entries if entry["kind"] in lookup.CONTENT} == set(records)
    assert [entry["code"] for entry in book.entries if entry["kind"] == "practice"] == list(lookup.PRACTICES)
    for code, record in records.items():
        entry = book.by_code[code]
        assert entry["text"] == record["summary"], code
        assert entry["levels"] == sorted(lookup.grade_levels(record["grade"]), key=lambda level: (len(level), level)), code
    assert len(lookup.catalog(EARLY).entries) == len(lookup.load_early()["standards"]) == 23


def test_every_catalog_has_its_headings_in_english_and_spanish():
    for framework in lookup.installed():
        book = lookup.catalog(framework)
        parts = ["standards"] + (["practices"] if any(entry["kind"] == "practice" for entry in book.entries) else [])
        for part in parts:
            assert book.heading(part, "en") and book.heading(part, "es"), (framework, part)
    headings = [lookup.catalog(framework).heading(part, lang) for framework in (CA, MA) for part in ("standards", "practices")
                for lang in ("en", "es")]
    assert len(set(headings)) == len(headings), "no two frameworks share a heading, so a page tells their codes apart"


@pytest.fixture
def folder(tmp_path):
    """A copy of the kit's catalogs to break."""
    copy = tmp_path / "standards"
    shutil.copytree(STANDARDS, copy)
    yield copy
    lookup._index.cache_clear()
    lookup._catalog.cache_clear()


def test_a_missing_catalog_is_said_and_not_let_through(folder):
    (folder / f"{CA}.json").unlink()
    with pytest.raises(lookup.CatalogError, match=rf"catalog for {re.escape(CA)} is missing.*Reinstall the kit"):
        lookup.catalog(CA, folder)
    _, wrong = lookup.read_cite({CA: ["4.NF.3.a"]}, "", folder)
    assert len(wrong) == 1 and "is missing" in wrong[0]
    (folder / "index.json").unlink()
    lookup._index.cache_clear()
    with pytest.raises(lookup.CatalogError, match=r"catalogs are missing"):
        lookup.installed(folder)


@pytest.mark.parametrize("breaking, said", [
    (lambda data: "{not json", "is not usable: Expecting"),
    (lambda data: {**data, "schema_version": 2}, "schema_version is 2"),
    (lambda data: {**data, "entries": data["entries"] + [data["entries"][0]]}, "the code of an entry before it"),
    (lambda data: {**data, "entries": [{**data["entries"][0], "kind": "lesson"}] + data["entries"][1:]}, "kind 'lesson'"),
    (lambda data: {**data, "entries": [{**data["entries"][0], "url": "http://example.org"}] + data["entries"][1:]}, "a url that is not"),
    (lambda data: {**data, "id": "us-ca.other-2013"}, "its id is 'us-ca.other-2013'"),
    (lambda data: {**data, "extra": 1}, "extra, which is not a field"),
])
def test_a_corrupt_catalog_is_refused_whole(folder, breaking, said):
    path = folder / f"{CA}.json"
    data = breaking(json.loads(path.read_text(encoding="utf-8")))
    path.write_text(data if isinstance(data, str) else json.dumps(data), encoding="utf-8")
    with pytest.raises(lookup.CatalogError, match=re.escape(said)):
        lookup.catalog(CA, folder)


def test_an_unknown_framework_a_wrong_edition_and_an_unknown_code_each_say_what_to_do():
    found, wrong = lookup.read_cite({"us-ny.next-gen-math-2017": ["NY-4.NF.3"]})
    assert found == {} and len(wrong) == 1 and "[[standard]] table" in wrong[0]
    assert "is not a framework the kit has" in wrong[0] and all(framework in wrong[0] for framework in lookup.installed())
    _, wrong = lookup.read_cite({"us-fl.best-math-2020": ["MA.4.FR.2.2"]})
    assert wrong == [f"us-fl.best-math-2020 is not an edition the kit has: it has {FL}. Cite the edition the work is "
                     f"written to; another edition needs a kit that has it."]
    found, wrong = lookup.read_cite({CA: ["4.NF.3", "4.NF.3.a"]})
    assert found == {CA: ["4.NF.3.a"]} and len(wrong) == 1
    assert wrong[0].startswith(f"4.NF.3 is not a code of {CA}") and "Codes of that form: 4.NF.3.a, 4.NF.3.b" in wrong[0]


# --- The format version ---------------------------------------------------------------------------------------------

@pytest.mark.parametrize("given", ["format_version = 3\n", 'format_version = "2"\n', "format_version = 0\n"])
def test_the_format_version_is_read_first_and_a_wrong_one_is_the_only_thing_said(tmp_path, given):
    # The rest of this pack is wrong too, in ways a kit that reads version 3 might not think wrong.
    with pytest.raises(pack_file.PackError) as caught:
        pack_file.load(write(tmp_path, given + 'cite = "everything"\nnot_a_field = 1\n'))
    assert str(caught.value).startswith(("pack.toml is written in format_version = 3", "format_version is the version")), caught.value
    assert "cite" not in str(caught.value) and "not_a_field" not in str(caught.value)
    plan = dict(_plan(), format_version=tomllib.loads(given)["format_version"], unknown=1)
    with pytest.raises(PlanError) as caught:
        lesson_plan.check(plan)
    assert str(caught.value).count("\n- ") == 0 and "format_version" in str(caught.value)


def test_a_file_that_does_not_say_its_format_version_is_version_one(tmp_path):
    loaded, citations = pack_file.load_cited(write(tmp_path, 'benchmarks = ["MA.4.FR.2.2"]\n'))
    assert citations["format_version"] == 1 and loaded["benchmarks"] == ["MA.4.FR.2.2"] and "citations" not in loaded
    with pytest.raises(pack_file.PackError, match=r"\[cite\] is format version 2"):
        pack_file.load(write(tmp_path, cite(**{FL: ["MA.4.FR.2.2"]})))


def test_an_items_file_may_say_its_format_version(tmp_path):
    items = {"langs": ["en"], "item": [{"id": "a", "answer": "3", "check": "1 + 2", "text": {"en": "1 + 2"}}]}
    assert pack_file.check_items(dict(items, format_version=2), "items")
    with pytest.raises(pack_file.PackError, match="format_version = 9"):
        pack_file.check_items(dict(items, format_version=9), "items")


# --- Citing in version 2 ---------------------------------------------------------------------------------------------

def test_a_version_two_pack_may_cite_more_than_six_codes_from_several_frameworks(tmp_path):
    many = {FL: ["MA.4.FR.2.2", "MA.4.FR.2.1", "MA.4.FR.2.3", "MA.K12.MTR.2.1"], CA: ["4.NF.3.a", "4.NF.3.c", "4.NF.3.d", "MP.4"],
            MA: ["4.NF.B.3.a"]}
    loaded, citations = pack_file.load_cited(write(tmp_path, v2(cite(**many))))
    groups = citations["groups"]
    assert [group["framework"] for group in groups] == [FL, CA, MA], "grouped by framework in the kit's order"
    assert [entry["code"] for entry in groups[1]["standards"]["codes"]] == ["4.NF.3.a", "4.NF.3.c", "4.NF.3.d"]
    assert [entry["code"] for entry in groups[1]["practices"]["codes"]] == ["MP.4"]
    assert [entry["code"] for entry in groups[0]["standards"]["codes"]] == ["MA.4.FR.2.2", "MA.4.FR.2.1", "MA.4.FR.2.3"]
    assert not {"benchmarks", "practices", "cite", "format_version"} & set(loaded), "nothing cited is written back as version 1"


def test_a_version_two_pack_is_warned_once_for_each_field_version_one_cites_in(tmp_path):
    warnings = []
    head = v2(cite(**{CA: ["4.NF.3.a"]})) + 'benchmarks = ["MA.4.FR.2.2"]\npractices = ["MA.K12.MTR.2.1"]\n'
    _, citations = pack_file.load_cited(write(tmp_path, head), warnings=warnings)
    assert len(warnings) == 2 and warnings[0].startswith("benchmarks is the format version 1 way") and "practices" in warnings[1]
    assert [group["framework"] for group in citations["groups"]] == [FL, CA]
    warnings = []
    pack_file.load(write(tmp_path, 'benchmarks = ["MA.4.FR.2.2"]\n'), warnings=warnings)
    assert warnings == [], "a version 1 pack is not warned"
    with pytest.raises(pack_file.PackError, match=r"MA\.4\.FR\.2\.2 is cited twice"):
        pack_file.load(write(tmp_path, v2(cite(**{FL: ["MA.4.FR.2.2"]})) + 'benchmarks = ["MA.4.FR.2.2"]\n'))


def test_a_lesson_naming_its_benchmark_in_math_is_warned_in_version_two():
    pack = {"format_version": 2, "cite": {FL: ["MA.4.FR.2.2"]}, "problem": [{"id": "p", "math": {"benchmark": "MA.4.FR.2.2"}}]}
    warnings = []
    pack_file._read_cited(pack, "pack.toml", warnings)
    assert len(warnings) == 1 and warnings[0].startswith("math.benchmark is the format version 1 way")


def test_the_grade_is_held_to_each_catalogs_levels(tmp_path):
    with pytest.raises(pack_file.PackError, match=rf"none of the pack's standards is a grade 3 standard: 4\.NF\.3\.a is grade 4 \({CA}\)"):
        pack_file.load(write(tmp_path, "grade = 3\n" + v2(cite(**{CA: ["4.NF.3.a"]}))))
    assert pack_file.load(write(tmp_path, "grade = 4\n" + v2(cite(**{CA: ["4.NF.3.a"], MA: ["4.NF.B.3.a"]}))))
    # A course's standard has no grade to be held to, and Florida's high school band is each of grades 9 to 12.
    course = next(entry["code"] for entry in lookup.catalog(MA).entries if entry.get("course") and not entry.get("levels"))
    assert pack_file.load(write(tmp_path, "grade = 3\n" + v2(cite(**{MA: [course]}))))
    assert lookup.grade_and_citations(9, {FL: ["MA.912.AR.1.1"]}, 2, "the pack") is None
    assert "is high school" in lookup.grade_and_citations(9, {FL: ["MA.912.AR.1.1"]}, 1, "the pack"), "version 1 is as it was"
    # Pre-K content cites Florida's standards for four-year-olds.
    assert lookup.grade_and_citations("PK", {EARLY: ["V.A.1"]}, 2, "the pack") is None
    assert "pre-K standard" in lookup.grade_and_citations("PK", {FL: ["MA.K.NSO.1.1"]}, 2, "the pack")


def test_the_same_code_in_two_frameworks_is_two_citations(tmp_path):
    _, citations = pack_file.load_cited(write(tmp_path, "grade = 4\n" + v2(cite(**{CA: ["4.NF.3.a", "MP.1"], MA: ["4.NF.B.3.a", "MP.1"]}))))
    ca, ma = citations["groups"]
    assert ca["practices"]["codes"][0]["code"] == ma["practices"]["codes"][0]["code"] == "MP.1"
    assert ca["standards"]["codes"][0] == {"code": "4.NF.3.a", "kind": "standard", "levels": ["4"],
                                           "link": lookup.catalog(CA).link(lookup.catalog(CA).by_code["4.NF.3.a"])}, \
        "California's wording is not carried: its terms are not settled"
    assert ma["standards"]["codes"][0]["kind"] == "standard" and "summary" not in ma["standards"]["codes"][0]
    assert ca["practices"]["codes"][0]["link"] != ma["practices"]["codes"][0]["link"]
    assert ca["practices"]["heading"]["en"] == "California Standards for Mathematical Practice"
    assert ma["practices"]["heading"]["en"] == "Massachusetts Standards for Mathematical Practice"
    assert ca["practices"]["heading"]["es"] != ma["practices"]["heading"]["es"]


def book(cited, chapters):
    """A two-page book citing what is given, with a chapter for each page."""
    page = '''
[[problem]]
id = "{id}"
chapter = "{chapter}"
answer = "4"
check = 'figure.objects'
figure = {{ objects = 4, as = "big star", row = 2 }}
story = {{ en = "Stars on a high shelf." }}
for_adult = {{ en = "Count with them." }}
text = {{ en = "How many stars?" }}
'''
    heads = "".join(f'\n[[chapter]]\nid = "{cid}"\ntitle = {{ en = "{cid}" }}\n{line}' for cid, line in chapters)
    return ('format_version = 2\ngrade = "K"\nsheet = "book"\nlangs = ["en"]\n' + cited + heads
            + "".join(page.format(id=f"p{n}", chapter=cid) for n, (cid, _) in enumerate(chapters, 1)))


def test_a_chapter_works_to_a_framework_and_code_together(tmp_path):
    both = cite(**{CA: ["K.CC.1", "MP.1"], MA: ["K.CC.A.1", "MP.1"]})
    good = book(both, [("one", cite(**{CA: ["K.CC.1"], MA: ["MP.1"]})), ("two", cite(**{MA: ["K.CC.A.1"]}))])
    path = tmp_path / "pack.toml"
    path.write_text(good, encoding="utf-8")
    loaded, citations = pack_file.load_cited(path)
    assert [(one["framework"], one["code"]) for one in citations["chapters"]["one"]] == [(CA, "K.CC.1"), (MA, "MP.1")]
    assert "cite" not in loaded["chapter"][0] and "benchmarks" not in loaded["chapter"][0], "nothing of it goes to the engine"
    # MP.1 is Massachusetts' in chapter one: California's MP.1 is not cited there, and a chapter cites only what the pack does.
    path.write_text(book(cite(**{CA: ["K.CC.1"], MA: ["K.CC.A.1"]}),
                         [("one", cite(**{CA: ["K.CC.1"], MA: ["MP.1"]})), ("two", cite(**{MA: ["K.CC.A.1"]}))]), encoding="utf-8")
    with pytest.raises(pack_file.PackError, match=r"Chapter one works to MP\.1, which the pack does not cite"):
        pack_file.load(path)
    # Where every chapter says what it works to, each standard the pack cites is some chapter's; a practice need not be.
    path.write_text(book(both, [("one", cite(**{CA: ["K.CC.1"]})), ("two", "cite = {}\n")]), encoding="utf-8")
    with pytest.raises(pack_file.PackError, match=r"The pack cites K\.CC\.A\.1, and no chapter works to it"):
        pack_file.load(path)
    path.write_text(book(both, [("one", cite(**{CA: ["K.CC.1"]})), ("two", "")]), encoding="utf-8")
    assert pack_file.load(path), "a chapter that says nothing leaves the pack's citations as they are"


# --- The math engine reads the math alone (Phase 2) ----------------------------------------------------------------

# Generated lessons of every kind the engine makes, each with no word of what it is for.
LESSONS = """
checker = "dsl"
example = false
langs = ["en", "es"]
""" + "".join(f"""
[[problem]]
id = "{name}"
level = "practice"
form = "{("direct", "cases", "backwards")[at % 3]}"
math = {{ operation = "{operation}", statement = "{statement}"{extra} }}
""" for at, (name, operation, statement, extra) in enumerate([
    ("one-step", "isolate", "x + 2 = 5", ""),
    ("two-step", "isolate", "3x+5=23", ', prompt = "tickets"'),
    ("both-sides", "isolate", "3x+2=5x+6", ""),
    ("every", "isolate", "2(x+1)=2x+2", ""),
    ("ray", "isolate", "14>15-x", ', prompt = "words", graph = true'),
    ("plain-ray", "isolate", "1/2>=-2/3*(x-1)", ", graph = false"),
    ("drawn-ray", "isolate", "1/2>=-2/3*(x-1)", ", graph = true"),
    ("roots", "power_roots", "x^2=12", ""),
]))


@node
def test_a_lesson_is_the_same_with_no_citation_a_florida_citation_or_a_california_one(tmp_path, monkeypatch):
    heads = {
        "none": "",
        "florida": v2(cite(**{FL: ["MA.7.AR.2.1", "MA.7.AR.2.2", "MA.8.AR.2.1", "MA.8.AR.2.2", "MA.8.AR.2.3"]})),
        "california": v2(cite(**{CA: ["7.EE.4.a", "7.EE.4.b", "8.EE.7.b", "8.EE.2"]})),
        # Format version 1, with a code on a lesson that names some other benchmark: read by no one.
        "version one": 'benchmarks = ["MA.6.NSO.1.1"]\n',
    }
    sent, run = [], subprocess.run

    def watched(command, *args, **kwargs):
        if command[-1:] == ["lesson-pack"]:
            sent.append(json.loads(kwargs["input"]))
        return run(command, *args, **kwargs)

    monkeypatch.setattr(pack_file.subprocess, "run", watched)
    packs, results = {}, {}
    for name, head in heads.items():
        text = head + LESSONS
        if name == "version one":
            text = text.replace('operation = "isolate"', 'operation = "isolate", benchmark = "MA.7.AR.2.1"')
        path = tmp_path / f"{name}.toml"
        path.write_text(text, encoding="utf-8")
        packs[name] = pack_file.for_engine(pack_file.load(path))
        checked = subprocess.run(["node", str(ROOT / "src" / "math_engine.mjs"), "pack-json"], input=json.dumps(packs[name]),
                                 capture_output=True, text=True)
        assert checked.returncode == 0, checked.stdout + checked.stderr
        results[name] = json.loads(checked.stdout)
    # What each lesson is asked, said, hinted, worked and drawn, and what the engine certifies of it, are the same.
    plain = packs["none"]
    assert [p["id"] for p in plain["problem"]] == ["one-step", "two-step", "both-sides", "every", "ray", "plain-ray", "drawn-ray", "roots"]
    for name in heads:
        assert packs[name] == plain, name
        assert results[name] == results["none"], name
    assert all("benchmark" not in p["math"] for p in plain["problem"])
    # The engine was handed the same request each time, with nothing cited in it.
    assert len(sent) == len(heads) and all(request == sent[0] for request in sent)
    assert not {"benchmarks", "practices", "standard", "cite", "format_version"} & set(sent[0])
    assert all("benchmark" not in problem["math"] for problem in sent[0]["problem"])
    by_id = {p["id"]: p for p in plain["problem"]}
    assert by_id["one-step"]["answer"] == "x = 3"
    # A two-step inequality computes whether its ray is drawn or not; only the audit asks for the graph.
    assert by_id["plain-ray"]["answer"] == by_id["drawn-ray"]["answer"] == "x ≥ 1/4"
    assert "key_figure" not in by_id["plain-ray"] and by_id["drawn-ray"]["key_figure"]["shade"] == [["1/4", "right", "closed"]]
    certified = {r["id"]: r["derivation"] for r in results["none"]}
    assert certified["plain-ray"] == certified["drawn-ray"] and "benchmark" not in certified["one-step"]
    assert "benchmark" not in certified["roots"] and certified["roots"]["exponent"] == 2


# --- Florida packs and plans as they were --------------------------------------------------------------------------

# The samples are written in format version 2. These are three of them as format version 1 wrote them, kept so that
# version 1 is read as it always was: each beside its sample's own folder, for its pictures and its lesson.
SAMPLES = ["aquarium-surface-and-volume", "princess-drawing-book", "counting-to-five"]
VERSION_ONE = ROOT / "tests" / "fixtures" / "format_v1"


@node
@pytest.mark.parametrize("sample", SAMPLES)
def test_a_florida_pack_written_in_version_two_is_the_same_to_the_engine_and_on_its_page(tmp_path, sample):
    source = ROOT / "samples" / sample / "pack.toml"
    shutil.copytree(source.parent, tmp_path / sample, ignore=shutil.ignore_patterns("*.pdf", "*.gif", "*.html", "worksheet.png", "plan.png"))
    old, new, kept = tmp_path / sample / "pack-v1.toml", tmp_path / sample / "pack-v2.toml", tmp_path / sample / "pack.toml"
    old.write_text((VERSION_ONE / f"{sample}.pack.toml").read_text(encoding="utf-8"), encoding="utf-8")
    new.write_text(mechanical(old.read_text(encoding="utf-8")), encoding="utf-8")
    assert "format_version = 2" in kept.read_text(encoding="utf-8"), "the sample itself is written in version 2"
    warnings = []
    one, two, three = pack_file.load(old), pack_file.load(new, warnings=warnings), pack_file.load(kept, warnings=warnings)
    assert warnings == []
    assert pack_file.for_engine(one) == pack_file.for_engine(two) == pack_file.for_engine(three), "the math engine is handed the same pack"
    assert not {"citations", "format_version", "cite", "benchmarks", "practices"} & set(pack_file.for_engine(one))
    assert not {"citations", "format_version", "cite"} & set(two)
    pages = []
    for path in (old, new, kept):
        page = build_page.build(str(path))
        data = json.loads(re.search(r'id="kit-page">(.*?)</script>', page, re.S).group(1).replace("<\\/", "</"))
        pages.append(data)
    assert pages[0]["modes"] == pages[1]["modes"] == pages[2]["modes"]
    assert pages[0]["citations"]["groups"] == pages[1]["citations"]["groups"] == pages[2]["citations"]["groups"]
    assert [one["citations"]["format_version"] for one in pages] == [1, 2, 2]
    assert pages[1]["citations"]["kit"] == json.loads((ROOT / "plugins/teacher-kit/.claude-plugin/plugin.json").read_text())["version"]


@node
def test_the_math_engine_reading_a_pack_file_itself_refuses_version_two_by_name(tmp_path):
    path = write(tmp_path, v2(cite(**{FL: ["MA.4.FR.2.2"]})))
    plan = tmp_path / "plan.toml"
    plan.write_text(f'format_version = 2\ncite = {{ "{FL}" = ["MA.5.FR.2.1"] }}\n', encoding="utf-8")
    for command, file in (("validate", path), ("pack", path), ("plan", plan)):
        done = subprocess.run(["node", str(ROOT / "src" / "math_engine.mjs"), command, str(file)], capture_output=True, text=True)
        said = done.stdout + done.stderr
        assert done.returncode != 0 and "format_version = 2" in said and "format version 1 only" in said, (command, said)
        assert "unknown field" not in said, "the field is named as a later version's, never as a mistake"


@node
def test_a_pack_citing_only_california_builds_with_nothing_of_floridas(tmp_path):
    path = write(tmp_path, "grade = 4\n" + v2(cite(**{CA: ["4.NF.3.a", "MP.2"]})))
    loaded = pack_file.load(path)
    engine = pack_file.for_engine(loaded)
    assert "benchmarks" not in engine and "practices" not in engine
    page = build_page.build(str(path))
    data = json.loads(re.search(r'id="kit-page">(.*?)</script>', page, re.S).group(1).replace("<\\/", "</"))
    shown = json.dumps(data["modes"], ensure_ascii=False)
    assert "Florida" not in shown and "MA.K12" not in shown and "B.E.S.T." not in shown
    assert "California Common Core standards" in shown and "Estándares Common Core de California" in shown
    assert "California Standards for Mathematical Practice" in shown
    link = lookup.catalog(CA).link(lookup.catalog(CA).by_code["4.NF.3.a"])
    assert link.startswith("https://") and json.dumps(link)[1:-1] in shown
    # California's terms are not confirmed for printing its wording: its pages print the code and the link.
    assert "joining and separating parts" not in shown


def _shown(path):
    """What a built page shows, every tab in every language, as text."""
    page = build_page.build(str(path))
    data = json.loads(re.search(r'id="kit-page">(.*?)</script>', page, re.S).group(1).replace("<\\/", "</"))
    return json.dumps(data["modes"], ensure_ascii=False)


def _lookup(*arguments):
    return subprocess.run([sys.executable, str(ROOT / "src" / "lookup.py"), *arguments], capture_output=True, text=True)


@node
def test_a_pack_citing_only_massachusetts_builds_with_nothing_of_floridas(tmp_path):
    path = write(tmp_path, "grade = 4\n" + v2(cite(**{MA: ["4.NF.B.3.a", "MP.2"]})))
    engine = pack_file.for_engine(pack_file.load(path))
    assert not {"benchmarks", "practices", "cite", "citations"} & set(engine)
    shown = _shown(path)
    assert "Florida" not in shown and "B.E.S.T." not in shown
    assert "Massachusetts Mathematics Framework standards" in shown and "Estándares del marco de matemáticas de Massachusetts" in shown
    assert "Massachusetts Standards for Mathematical Practice" in shown and "4.NF.B.3.a" in shown
    # Massachusetts' terms are not confirmed for printing its wording either.
    assert lookup.catalog(MA).data["text_on_pages"] is False


def test_massachusetts_pre_k_standards_are_held_to_pre_k():
    assert lookup.grade_and_citations("PK", {MA: ["PK.CC.A.1"]}, 2, "the pack") is None
    assert "pre-K" in lookup.grade_and_citations(4, {MA: ["PK.CC.A.1"]}, 2, "the pack")
    found = _lookup("benchmark", "count", "--grade", "PK", "--framework", MA)
    assert found.returncode == 0 and re.search(r"^PK\.CC\.", found.stdout, re.M) and "(pre-K, " in found.stdout


@node
def test_a_pack_citing_only_texas_builds_with_its_rule_codes(tmp_path):
    path = write(tmp_path, "grade = 4\n" + v2(cite(**{TX: ["§111.6(b)(3)(E)", "§111.6(b)(1)(A)"]})))
    engine = pack_file.for_engine(pack_file.load(path))
    assert not {"benchmarks", "practices", "cite", "citations"} & set(engine)
    shown = _shown(path)
    assert "Florida" not in shown
    assert "Texas Essential Knowledge and Skills for Mathematics: " in shown and "§111.6(b)(3)(E)" in shown
    # Texas' process standards are its practices: they print under their own heading, after its standards.
    lines = re.findall(r'<p class=\\"small\\">(Texas [^:]+): <a[^>]*>([^<]+)</a>', shown)
    assert lines[:2] == [("Texas Essential Knowledge and Skills for Mathematics", "§111.6(b)(3)(E)"),
                         ("Texas mathematical process standards", "§111.6(b)(1)(A)")]
    assert lookup.catalog(TX).data["text_on_pages"] is True


def test_texas_levels_courses_and_process_standards():
    book = lookup.catalog(TX)
    process = [entry for entry in book.entries if entry.get("domain") == "Mathematical process standards"]
    assert process and all(entry["kind"] == "practice" for entry in process)
    assert all(entry["kind"] != "practice" for entry in book.entries if entry.get("domain") != "Mathematical process standards")
    # A grade 6 student expectation of the 2025 Middle School Advanced Mathematics course is held to grade 6.
    assert book.by_code["§111.29(c)(2)(A)"]["course"] == "Middle School Advanced Mathematics"
    assert lookup.grade_and_citations(6, {TX: ["§111.29(c)(2)(A)"]}, 2, "the pack") is None
    assert lookup.grade_and_citations(4, {TX: ["§111.29(c)(2)(A)"]}, 2, "the pack")
    # A high school course's expectation has no grade, so no grade is held against it: 9, HS or Florida's 912.
    assert "levels" not in book.by_code["§111.39(c)(2)(A)"] and book.by_code["§111.39(c)(2)(A)"]["course"] == "Algebra I"
    for grade in (9, "HS", 912, 3):
        assert lookup.grade_and_citations(grade, {TX: ["§111.39(c)(2)(A)"]}, 2, "the pack") is None
    # HS is the high school band, as 912 is.
    assert lookup.grade_levels("HS") == lookup.grade_levels(912) == {"9", "10", "11", "12"}
    assert lookup.grade_and_citations("HS", {CA: ["A-SSE.1.a"]}, 2, "the pack") is None
    found = _lookup("benchmark", "fractions", "--grade", "4", "--framework", TX)
    assert found.returncode == 0 and "§111.6(b)(3)(E)" in found.stdout and "(grade 4, " in found.stdout
    assert f'"{TX}"' in _lookup("frameworks").stdout or TX in _lookup("frameworks").stdout


def test_a_texas_plan_needs_a_student_expectation_beside_its_process_standards():
    only = _plan(format_version=2, grade=4, cite={TX: ["§111.6(b)(1)(A)"]})
    del only["benchmarks"], only["practices"]
    with pytest.raises(PlanError, match=r"needs at least one standard it teaches to.*A practice is how the work is done"):
        lesson_plan.check(only)
    both = dict(only, cite={TX: ["§111.6(b)(3)(E)", "§111.6(b)(1)(A)"]})
    page = lesson_plan.body(lesson_plan.check(both))
    refs = page[page.index('class="plan-refs"'):]
    assert refs.index("Texas Essential Knowledge") < refs.index("§111.6(b)(3)(E)") < refs.index("§111.6(b)(1)(A)")
    assert "Florida" not in refs


@node
def test_a_framework_the_kit_never_had_needs_its_catalog_and_no_code(tmp_path, folder, monkeypatch):
    """A new framework, anywhere, is its catalog file and a line in index.json: nothing in the code names one."""
    custom = "test.custom-math-2026"
    (folder / f"{custom}.json").write_text(json.dumps({
        "schema_version": 1, "id": custom, "name": "Custom Mathematics Standards", "short_name": "Custom math",
        "jurisdiction": "GB-ENG", "edition": "2026",
        "headings": {"standards": {"en": "Custom mathematics standards", "es": "Estándares de matemáticas propios"},
                     "practices": {"en": "Custom ways of working", "es": "Formas de trabajar propias"}},
        "source": {"document": "A school's own standards", "url": "https://example.org/standards", "retrieved": "2026-12-19"},
        "text_on_pages": True,
        "entries": [
            {"code": "Y4.F.1", "kind": "standard", "text": "Add fractions with the same denominator.", "levels": ["4"]},
            {"code": "Y4.F.2", "kind": "standard", "text": "Compare fractions.", "levels": ["4"]},
            {"code": "WW.1", "kind": "practice", "text": "Explain a method."},
        ]}), encoding="utf-8")
    index = json.loads((folder / "index.json").read_text(encoding="utf-8"))
    (folder / "index.json").write_text(json.dumps(dict(index, frameworks=index["frameworks"] + [custom])), encoding="utf-8")
    monkeypatch.setattr(lookup, "STANDARDS", folder)
    lookup._index.cache_clear()
    assert lookup.installed()[-1] == custom
    plain = pack_file.for_engine(pack_file.load(write(tmp_path, "grade = 4\n", "plain.toml")))
    path = write(tmp_path, "grade = 4\n" + v2(cite(**{custom: ["Y4.F.1", "WW.1"]})))
    loaded, citations = pack_file.load_cited(path)
    assert pack_file.for_engine(loaded) == plain, "the engine is handed the same math, cited or not"
    [group] = citations["groups"]
    assert group["framework"] == custom and [one["code"] for one in group["standards"]["codes"]] == ["Y4.F.1"]
    assert [one["code"] for one in group["practices"]["codes"]] == ["WW.1"]
    shown = _shown(path)
    assert "Custom mathematics standards: " in shown and "Estándares de matemáticas propios" in shown and "Custom ways of working" in shown
    assert "https://example.org/standards" in shown and "Florida" not in shown
    with pytest.raises(pack_file.PackError, match=r"Y4\.F\.9"):
        pack_file.load(write(tmp_path, "grade = 4\n" + v2(cite(**{custom: ["Y4.F.9"]})), "unknown.toml"))
    with pytest.raises(pack_file.PackError, match=r"grade 4|for grade|levels|grade"):
        pack_file.load(write(tmp_path, "grade = 7\n" + v2(cite(**{custom: ["Y4.F.1"]})), "grade.toml"))


def _plan(**changes):
    from test_lesson_plan import plan
    return plan(**changes)


def test_a_plan_cites_in_version_two_and_needs_a_standard_beside_its_practices():
    p = _plan(format_version=2, cite={FL: ["MA.5.FR.2.1", "MA.K12.MTR.2.1"]})
    del p["benchmarks"], p["practices"]
    assert lesson_plan.check(p)
    only = _plan(format_version=2, cite={FL: ["MA.K12.MTR.2.1"], CA: ["MP.1"]})
    del only["benchmarks"], only["practices"]
    with pytest.raises(PlanError, match=r"needs at least one standard it teaches to.*A practice is how the work is done"):
        lesson_plan.check(only)
    assert lesson_plan.check(dict(only, standard=[{"from": "Our school", "text": "Add fractions."}]))
    warnings = []
    lesson_plan.check(_plan(format_version=2), warnings=warnings)
    assert len(warnings) == 2


def test_a_florida_plan_written_in_version_two_prints_the_same(tmp_path):
    source = ROOT / "samples" / "aquarium-surface-and-volume" / "plan.toml"
    text = (VERSION_ONE / "aquarium-surface-and-volume.plan.toml").read_text(encoding="utf-8")
    old, new, kept = tmp_path / "old" / "plan.toml", tmp_path / "new" / "plan.toml", tmp_path / "kept" / "plan.toml"
    for path, body in ((old, text), (new, mechanical(text)), (kept, source.read_text(encoding="utf-8"))):
        path.parent.mkdir()
        path.write_text(body, encoding="utf-8")
        for asset in source.parent.glob("assets"):
            shutil.copytree(asset, path.parent / "assets")
    assert lesson_plan.body(lesson_plan.load(old)) == lesson_plan.body(lesson_plan.load(new)) == lesson_plan.body(lesson_plan.load(kept))


def test_a_plan_citing_two_frameworks_prints_each_under_its_own_heading():
    p = _plan(format_version=2, langs=["en", "es"], cite={CA: ["5.NF.1", "MP.1"], FL: ["MA.5.FR.2.1"]})
    del p["benchmarks"], p["practices"]
    for key in ("title", "goal", "start", "support", "stretch", "next"):
        p[key] = dict(p[key], es=p[key]["en"])
    for key in ("success", "materials"):
        p[key] = dict(p[key], es=p[key]["en"])
    for step in p["step"]:
        step["do"]["es"] = step["do"]["en"]
        if "ask" in step:
            step["ask"]["es"] = step["ask"]["en"]
    for mistake in p["mistake"]:
        mistake["seen"]["es"], mistake["move"]["es"] = mistake["seen"]["en"], mistake["move"]["en"]
    p["check"]["text"]["es"] = p["check"]["text"]["en"]
    page = lesson_plan.body(lesson_plan.check(p))
    refs = page[page.index('class="plan-refs"'):]
    florida, california = refs.index("Florida B.E.S.T. benchmarks"), refs.index("California Common Core standards")
    assert florida < refs.index("MA.5.FR.2.1") < california < refs.index("5.NF.1") < refs.index("Thinking and reasoning practised") < refs.index("MP.1")
    assert "Estándares Common Core de California" in refs and "Puntos de referencia B.E.S.T. de Florida" in refs


# --- Packaging and the command line -------------------------------------------------------------------------------

def test_the_plugin_carries_every_catalog_its_list_and_its_schema():
    copies = ROOT / "plugins" / "teacher-kit" / "reference" / "standards"
    for name in ["index.json", "schema.json"] + [f"{framework}.json" for framework in lookup.installed()]:
        assert (copies / name).read_bytes() == (STANDARDS / name).read_bytes(), name


def test_the_command_line_lists_the_frameworks_and_searches_one():
    script = ROOT / "src" / "lookup.py"
    listed = subprocess.run([sys.executable, str(script), "frameworks"], capture_output=True, text=True, check=True).stdout
    assert [line.split()[0] for line in listed.splitlines()[:5]] == lookup.installed()
    found = subprocess.run([sys.executable, str(script), "benchmark", "ratio", "--grade", "6", "--framework", CA],
                           capture_output=True, text=True, check=True).stdout
    assert found.startswith("6.RP.1  ") and f'cite = {{ "{CA}" = ["6.RP.1"] }}' in found
    wrong = subprocess.run([sys.executable, str(script), "benchmark", "ratio", "--framework", "us-ny.math-2017"], capture_output=True, text=True)
    assert wrong.returncode == 1 and "is not a framework the kit has" in wrong.stdout


def test_the_schemas_name_the_format_versions_and_the_frameworks():
    for schema in (pack_file.schema(), lesson_plan.schema()):
        assert schema["format_versions"] == [1, 2] and schema["cite"]["frameworks"] == lookup.installed()
