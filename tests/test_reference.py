"""The reference data packs (when installed) and authoring guides."""
import json
from pathlib import Path

import pytest

import kit_data

REFERENCE = Path(__file__).parent.parent / "reference"


def _scan():
    return kit_data.scan_profile()


def graph():
    return json.loads(_scan()["topics"]["data_path"].read_text(encoding="utf-8"))["topics"]


def topic_files():
    return sorted((_scan()["topics"]["pack_dir"] / "topics").glob("*.json"))


@pytest.mark.data("topics")
def test_graph_holds_the_math_topics_from_kindergarten_up():
    assert len(graph()) > 400
    assert min(topic["ages"][1] for topic in graph().values()) <= 6


@pytest.mark.data("topics")
def test_everything_a_topic_builds_on_is_itself_in_the_graph():
    topics = graph()
    for topic in topics.values():
        for needed, strength in topic["needs"]:
            assert needed in topics and strength in ("hard", "soft")


@pytest.mark.data("topics")
def test_every_topic_file_entry_has_what_the_skills_read():
    topics = graph()
    assert topic_files()
    for path in topic_files():
        for topic in json.loads(path.read_text(encoding="utf-8")):
            assert topic["id"] in topics
            assert topic["name"] and topic["description"] and len(topic["ages"]) == 2
            for mistake in topic["mistakes"]:
                assert mistake["pattern"]


@pytest.mark.data("topics")
def test_reaches_grade_8_content():
    assert max(topic["ages"][1] for topic in graph().values()) >= 14


def test_notice_keeps_skill_mit_notices_and_sources_credits_marble():
    notice = (REFERENCE / "NOTICE.md").read_text(encoding="utf-8")
    assert "Matt Pocock" in notice and "Jane Street" in notice and "MIT licence" in notice
    marble = kit_data.sources_by_id()["topics:marble"]
    assert "Marble" in marble["licence"]["credit"]
    assert "ODbL" in marble["licence"]["name"] and "CC BY-SA 4.0" in marble["licence"]["name"]
    assert marble["edition"].startswith("acac33d")


def best():
    """Florida's B.E.S.T. from the installed profile pack."""
    catalog = json.loads(_scan()["standards"]["us-fl.best-math-2025"]["data_path"].read_text(encoding="utf-8"))
    strands = {domain["name"]: domain["code"] for domain in catalog["domains"]}
    grade = lambda levels: 0 if levels == ["K"] else 912 if levels == ["9", "10", "11", "12"] else int(levels[0])
    return dict(source=catalog["source"], strands={domain["code"]: domain["name"] for domain in catalog["domains"]},
                standards={cluster["code"]: cluster for cluster in catalog["clusters"]},
                benchmarks=[dict(code=entry["code"], grade=grade(entry["levels"]), strand=strands[entry["domain"]],
                                 standard=entry["code"].rsplit(".", 1)[0], summary=entry["text"])
                            for entry in catalog["entries"] if entry["kind"] == "standard"])


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_best_map_has_every_benchmark_the_official_document_defines_from_kindergarten_to_high_school():
    per_grade = {}
    for benchmark in best()["benchmarks"]:
        per_grade[benchmark["grade"]] = per_grade.get(benchmark["grade"], 0) + 1
    assert per_grade == {0: 22, 1: 26, 2: 27, 3: 34, 4: 39, 5: 36, 6: 40, 7: 34, 8: 40, 912: 337}


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_benchmarks_are_listed_in_grade_order_from_kindergarten():
    grades = [benchmark["grade"] for benchmark in best()["benchmarks"]]
    assert grades == sorted(grades) and best()["benchmarks"][0]["code"] == "MA.K.NSO.1.1"


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_every_benchmark_entry_is_consistent_with_its_own_code():
    reference = best()
    for benchmark in reference["benchmarks"]:
        _, grade, strand, *_ = benchmark["code"].split(".")
        assert (0 if grade == "K" else int(grade)) == benchmark["grade"] and strand == benchmark["strand"]
        assert strand in reference["strands"] and benchmark["standard"] in reference["standards"]
        assert 0 < len(benchmark["summary"].split()) <= 25


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_best_map_says_where_it_came_from():
    assert "fldoe.org" in best()["source"]["url"]


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_every_standard_has_a_name_a_description_a_page_and_at_least_one_benchmark():
    reference = best()
    used = {benchmark["standard"] for benchmark in reference["benchmarks"]}
    assert set(reference["standards"]) == used
    assert all(one["name"] and one["text"] and "#page=" in one["url"] for one in reference["standards"].values())
    assert {"MA.K.NSO.1", "MA.1.FR.1", "MA.2.GR.2"} <= used


def alignment():
    return json.loads(_scan()["alignment"]["us-fl.best-math-2025"]["data_path"].read_text(encoding="utf-8"))


@pytest.mark.data("standards:us-fl.best-math-2025", "alignment:us-fl.best-math-2025")
def test_floridas_links_between_benchmarks_reach_back_to_kindergarten():
    links = alignment()["benchmarks"]
    codes = {benchmark["code"] for benchmark in best()["benchmarks"]}
    assert set(links) <= codes and all(set(lists["previous"]) | set(lists["next"]) <= codes for lists in links.values())
    assert "MA.K.NSO.2.1" in links["MA.1.NSO.1.1"]["previous"]
    assert any(code.startswith("MA.2.") for code in links["MA.3.NSO.1.1"]["previous"])
    early = [code for code in codes if code.split(".")[1] in ("K", "1", "2")]
    assert all(code in links for code in early)


@pytest.mark.data("alignment:us-fl.best-math-2025")
def test_the_alignment_names_the_guide_of_every_grade_from_kindergarten_to_grade_8():
    guides = " ".join(alignment()["source"]["guides"])
    for grade in ("K", "1", "2", "3", "4", "5", "6", "7", "8"):
        assert f"Grade-{grade}" in guides, grade


def fenced(name, language):
    """The first code block of one kind in a guide."""
    text = (REFERENCE / name).read_text(encoding="utf-8")
    return text.split(f"```{language}\n", 1)[1].split("```", 1)[0]


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_example_pack_in_the_guide_is_well_formed_and_its_answers_check(tmp_path):
    import shutil
    import subprocess
    import pack_file
    example = tmp_path / "example.toml"
    example.write_text(fenced("pack-format.md", "toml"), encoding="utf-8")
    assert pack_file.load(example)["problem"][0]["id"] == "p1"
    if shutil.which("node"):
        script = Path(pack_file.__file__).with_name("check_answers.mjs")
        done = subprocess.run(["node", str(script), str(example)], capture_output=True, text=True)
        assert done.returncode == 0, done.stdout


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_example_lesson_in_the_guide_is_valid_javascript_that_builds_into_a_page(tmp_path):
    import shutil
    import subprocess
    import build_page
    lesson = tmp_path / "lesson.mjs"
    lesson.write_text(fenced("animation-guide.md", "js"), encoding="utf-8")
    if shutil.which("node"):
        done = subprocess.run(["node", "--check", str(lesson)], capture_output=True, text=True)
        assert done.returncode == 0, done.stderr
    pack = tmp_path / "pack.toml"
    pack.write_text(fenced("pack-format.md", "toml"), encoding="utf-8")
    assert "window.KIT_LESSON = async function lesson(k, M)" in build_page.build(pack, lesson)


@pytest.mark.data("standards:us-fl.best-math-2025", "topics", "topics-map:us-fl.best-math-2025")
def test_every_benchmark_is_mapped_to_at_most_three_real_topics():
    mapping = json.loads(_scan()["topics_map"]["us-fl.best-math-2025"]["data_path"].read_text(encoding="utf-8"))
    codes = [benchmark["code"] for benchmark in best()["benchmarks"]]
    assert list(mapping) == codes
    for code, ids in mapping.items():
        assert len(ids) <= 3 and len(set(ids)) == len(ids), code
        assert all(i in graph() for i in ids), code


@pytest.mark.data("topics-map:us-fl.best-math-2025")
def test_most_benchmarks_have_lesson_ideas():
    mapping = json.loads(_scan()["topics_map"]["us-fl.best-math-2025"]["data_path"].read_text(encoding="utf-8"))
    assert sum(1 for ids in mapping.values() if ids) >= 200


@pytest.mark.data("topics", "topics-map:us-fl.best-math-2025")
def test_benchmarks_from_kindergarten_to_grade_2_have_lesson_ideas_for_their_own_ages():
    mapping = json.loads(_scan()["topics_map"]["us-fl.best-math-2025"]["data_path"].read_text(encoding="utf-8"))
    early = {code: ids for code, ids in mapping.items() if code.split(".")[1] in ("K", "1", "2")}
    assert len(early) == 75 and sum(1 for ids in early.values() if ids) >= 65
    assert all(graph()[i]["ages"][0] <= 8 for ids in early.values() for i in ids)
