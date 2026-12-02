"""The reference data shipped with the kit: topics with common mistakes, and what each topic builds on."""
import json
from pathlib import Path

REFERENCE = Path(__file__).parent.parent / "reference"


def graph():
    return json.loads((REFERENCE / "graph.json").read_text(encoding="utf-8"))["topics"]


def topic_files():
    return sorted((REFERENCE / "topics").glob("*.json"))


def test_graph_holds_the_math_topics_for_ages_8_and_up():
    assert len(graph()) > 400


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
    return json.loads((REFERENCE / "best-math-3-8.json").read_text(encoding="utf-8"))


def test_best_map_has_every_benchmark_the_official_document_defines_for_grades_3_to_8():
    per_grade = {}
    for benchmark in best()["benchmarks"]:
        per_grade[benchmark["grade"]] = per_grade.get(benchmark["grade"], 0) + 1
    assert per_grade == {3: 34, 4: 39, 5: 36, 6: 40, 7: 34, 8: 40}


def test_every_benchmark_entry_is_consistent_with_its_own_code():
    reference = best()
    for benchmark in reference["benchmarks"]:
        _, grade, strand, *_ = benchmark["code"].split(".")
        assert int(grade) == benchmark["grade"] and strand == benchmark["strand"]
        assert strand in reference["strands"] and benchmark["standard"] in reference["standards"]
        assert benchmark["code"].startswith(benchmark["standard"] + ".")
        assert 0 < len(benchmark["summary"].split()) <= 25


def test_best_map_says_where_it_came_from():
    assert "fldoe.org" in best()["source"]["url"]


def fenced(name, language):
    """The first code block of one kind in a guide."""
    text = (REFERENCE / name).read_text(encoding="utf-8")
    return text.split(f"```{language}\n", 1)[1].split("```", 1)[0]


def test_the_example_pack_in_the_guide_really_passes_the_checker(tmp_path):
    import check_pack
    example = tmp_path / "example.toml"
    example.write_text(fenced("pack-format.md", "toml"), encoding="utf-8")
    assert all(result.ok for result in check_pack.check_file(example))


def test_the_example_lesson_in_the_guide_really_runs_with_a_clean_layout(tmp_path, monkeypatch):
    import pytest
    manim = pytest.importorskip("manim")
    monkeypatch.setenv("KIT_LANG", "both")
    monkeypatch.delenv("KIT_LAYOUT_REPORT", raising=False)
    space = {}
    exec(fenced("animation-guide.md", "python"), space)
    with manim.tempconfig({"dry_run": True, "media_dir": str(tmp_path), "verbosity": "ERROR", "progress_bar": "none"}):
        scene = space["ScalingARecipe"]()
        scene.render()
    assert scene.layout_problems == []
    assert scene.confirmed == ["9 eggs need 6 cups of flour"]
