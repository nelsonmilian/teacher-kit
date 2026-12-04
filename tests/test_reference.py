"""The reference data shipped with the kit: topics with common mistakes, and what each topic builds on."""
import json
from pathlib import Path

REFERENCE = Path(__file__).parent.parent / "reference"


def graph():
    return json.loads((REFERENCE / "graph.json").read_text(encoding="utf-8"))["topics"]


def topic_files():
    return sorted((REFERENCE / "topics").glob("*.json"))


def test_graph_holds_the_math_topics_from_kindergarten_up():
    assert len(graph()) > 400
    # Kindergarten is about ages 5 to 6: topics a child is usually done with by then are in the graph too.
    assert min(topic["ages"][1] for topic in graph().values()) <= 6


def test_everything_a_topic_builds_on_is_itself_in_the_graph():
    topics = graph()
    for topic in topics.values():
        for needed, strength in topic["needs"]:
            assert needed in topics and strength in ("hard", "soft")


def test_every_topic_file_entry_has_what_the_skills_read():
    topics = graph()
    assert topic_files()
    for path in topic_files():
        for topic in json.loads(path.read_text(encoding="utf-8")):
            assert topic["id"] in topics
            assert topic["name"] and topic["description"] and len(topic["ages"]) == 2
            for mistake in topic["mistakes"]:
                assert mistake["pattern"]


def test_reaches_grade_8_content():
    assert max(topic["ages"][1] for topic in graph().values()) >= 14


def test_notice_credits_the_source_and_names_both_licences():
    notice = (REFERENCE / "NOTICE.md").read_text(encoding="utf-8")
    assert "Marble" in notice and "ODbL" in notice and "CC BY-SA 4.0" in notice and "acac33d" in notice


def best():
    return json.loads((REFERENCE / "best-math.json").read_text(encoding="utf-8"))


def test_best_map_has_every_benchmark_the_official_document_defines_from_kindergarten_to_high_school():
    per_grade = {}
    for benchmark in best()["benchmarks"]:
        per_grade[benchmark["grade"]] = per_grade.get(benchmark["grade"], 0) + 1
    # Kindergarten is grade 0 in the data, so grades sort; its codes are Florida's own, MA.K.
    assert per_grade == {0: 22, 1: 26, 2: 27, 3: 34, 4: 39, 5: 36, 6: 40, 7: 34, 8: 40, 912: 342}


def test_benchmarks_are_listed_in_grade_order_from_kindergarten():
    grades = [benchmark["grade"] for benchmark in best()["benchmarks"]]
    assert grades == sorted(grades) and best()["benchmarks"][0]["code"] == "MA.K.NSO.1.1"


def test_every_benchmark_entry_is_consistent_with_its_own_code():
    reference = best()
    for benchmark in reference["benchmarks"]:
        _, grade, strand, *_ = benchmark["code"].split(".")  # high school codes are MA.912, kindergarten MA.K
        assert (0 if grade == "K" else int(grade)) == benchmark["grade"] and strand == benchmark["strand"]
        assert strand in reference["strands"] and benchmark["standard"] in reference["standards"]
        assert benchmark["code"].startswith(benchmark["standard"] + ".")
        assert 0 < len(benchmark["summary"].split()) <= 25


def test_best_map_says_where_it_came_from():
    assert "fldoe.org" in best()["source"]["url"]


def test_every_standard_has_a_name_a_description_a_page_and_at_least_one_benchmark():
    reference = best()
    used = {benchmark["standard"] for benchmark in reference["benchmarks"]}
    assert set(reference["standards"]) == used == set(reference["standard_descriptions"]) == set(reference["standard_pages"])
    assert {"MA.K.NSO.1", "MA.1.FR.1", "MA.2.GR.2"} <= used


def alignment():
    return json.loads((REFERENCE / "best-alignment.json").read_text(encoding="utf-8"))


def test_floridas_links_between_benchmarks_reach_back_to_kindergarten():
    links = alignment()["benchmarks"]
    codes = {benchmark["code"] for benchmark in best()["benchmarks"]}
    assert set(links) <= codes and all(set(lists["previous"]) | set(lists["next"]) <= codes for lists in links.values())
    # The grade 1 guide lists what counting to 120 builds on in kindergarten, and the grade 3 guide what it rests on in grade 2.
    assert "MA.K.NSO.2.1" in links["MA.1.NSO.1.1"]["previous"]
    assert any(code.startswith("MA.2.") for code in links["MA.3.NSO.1.1"]["previous"])
    early = [code for code in codes if code.split(".")[1] in ("K", "1", "2")]
    assert all(code in links for code in early)


def test_the_alignment_names_the_guide_of_every_grade_from_kindergarten_to_grade_8():
    guides = " ".join(alignment()["source"]["guides"])
    for grade in ("K", "1", "2", "3", "4", "5", "6", "7", "8"):
        assert f"Grade-{grade}" in guides, grade


def fenced(name, language):
    """The first code block of one kind in a guide."""
    text = (REFERENCE / name).read_text(encoding="utf-8")
    return text.split(f"```{language}\n", 1)[1].split("```", 1)[0]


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


def test_every_benchmark_is_mapped_to_at_most_three_real_topics():
    mapping = json.loads((REFERENCE / "best-topics.json").read_text(encoding="utf-8"))
    codes = [benchmark["code"] for benchmark in best()["benchmarks"]]
    assert list(mapping) == codes
    for code, ids in mapping.items():
        assert len(ids) <= 3 and len(set(ids)) == len(ids), code
        assert all(i in graph() for i in ids), code


def test_most_benchmarks_have_lesson_ideas():
    mapping = json.loads((REFERENCE / "best-topics.json").read_text(encoding="utf-8"))
    assert sum(1 for ids in mapping.values() if ids) >= 200


def test_benchmarks_from_kindergarten_to_grade_2_have_lesson_ideas_for_their_own_ages():
    mapping = json.loads((REFERENCE / "best-topics.json").read_text(encoding="utf-8"))
    early = {code: ids for code, ids in mapping.items() if code.split(".")[1] in ("K", "1", "2")}
    assert len(early) == 75 and sum(1 for ids in early.values() if ids) >= 65
    # A topic matched to one of these starts by age 8 at the latest: an idea for older students is no match.
    assert all(graph()[i]["ages"][0] <= 8 for ids in early.values() for i in ids)
