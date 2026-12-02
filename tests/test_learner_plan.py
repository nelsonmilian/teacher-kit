"""A plan records where one learner is. Only the teacher moves it. The kit suggests what could come next."""
import json
import subprocess
import sys
from pathlib import Path

import pytest

import learner_plan

SCRIPT = Path(learner_plan.__file__)

GRAPH = {
    "a": {"name": "Counting", "ages": [5, 7], "needs": []},
    "b": {"name": "Adding", "ages": [6, 8], "needs": [["a", "hard"]]},
    "c": {"name": "Multiplying", "ages": [7, 9], "needs": [["b", "hard"]]},
    "d": {"name": "Estimating", "ages": [7, 9], "needs": [["b", "soft"]]},
    "e": {"name": "Ratios", "ages": [10, 13], "needs": [["c", "hard"], ["d", "hard"]]},
}


def ids(topics):
    return [topic["id"] for topic in topics]


def test_new_plan_is_named_by_a_code_and_starts_empty():
    plan = learner_plan.new_plan("S07")
    assert plan["learner"] == "S07" and plan["topics"] == {}


def test_plan_refuses_something_that_looks_like_a_full_name():
    with pytest.raises(learner_plan.PlanError, match="code"):
        learner_plan.new_plan("Jordan Rivera")


def test_plan_refuses_a_first_name():
    with pytest.raises(learner_plan.PlanError, match="code"):
        learner_plan.new_plan("Jordan")


def test_teacher_marks_a_topic_and_the_day_is_recorded():
    plan = learner_plan.new_plan("S07")
    learner_plan.mark(plan, "b", "secure", GRAPH, today="2026-12-02")
    assert plan["topics"]["b"] == {"status": "secure", "since": "2026-12-02"}
    assert plan["log"][-1] == {"date": "2026-12-02", "topic": "b", "status": "secure"}


def test_unknown_topic_is_refused():
    with pytest.raises(learner_plan.PlanError, match="zzz"):
        learner_plan.mark(learner_plan.new_plan("S07"), "zzz", "secure", GRAPH, today="2026-12-02")


def test_unknown_status_is_refused():
    with pytest.raises(learner_plan.PlanError, match="status"):
        learner_plan.mark(learner_plan.new_plan("S07"), "b", "mastered", GRAPH, today="2026-12-02")


def test_marking_with_everything_before_it_also_secures_what_it_must_build_on():
    plan = learner_plan.new_plan("S07")
    learner_plan.mark(plan, "c", "secure", GRAPH, today="2026-12-02", and_before=True)
    assert {topic for topic, entry in plan["topics"].items() if entry["status"] == "secure"} == {"a", "b", "c"}


def test_next_topics_are_the_ones_whose_must_haves_are_secure():
    plan = learner_plan.new_plan("S07")
    learner_plan.mark(plan, "b", "secure", GRAPH, today="2026-12-02", and_before=True)
    assert ids(learner_plan.next_topics(plan, GRAPH)) == ["c", "d"]


def test_a_topic_is_not_offered_while_something_it_must_build_on_is_missing():
    plan = learner_plan.new_plan("S07")
    learner_plan.mark(plan, "c", "secure", GRAPH, today="2026-12-02", and_before=True)
    assert "e" not in ids(learner_plan.next_topics(plan, GRAPH))


def test_a_topic_being_worked_on_comes_first():
    plan = learner_plan.new_plan("S07")
    learner_plan.mark(plan, "b", "secure", GRAPH, today="2026-12-02", and_before=True)
    learner_plan.mark(plan, "d", "working", GRAPH, today="2026-12-03")
    assert ids(learner_plan.next_topics(plan, GRAPH)) == ["d", "c"]


def test_a_new_plan_offers_nothing_until_the_teacher_says_where_the_learner_is():
    assert learner_plan.next_topics(learner_plan.new_plan("S07"), GRAPH) == []


def test_before_lists_what_a_topic_builds_on_nearest_first():
    found = learner_plan.before("e", GRAPH)
    assert [(topic["id"], topic["strength"]) for topic in found] == [("c", "hard"), ("d", "hard"), ("b", "hard"), ("a", "hard")]


def test_command_line_keeps_the_plan_in_a_file_the_teacher_holds(tmp_path):
    plan_file = tmp_path / "plan-S07.json"
    graph_file = tmp_path / "graph.json"
    graph_file.write_text(json.dumps({"topics": GRAPH}), encoding="utf-8")
    def run(*arguments):
        return subprocess.run([sys.executable, str(SCRIPT), "--graph", str(graph_file), *arguments], capture_output=True, text=True)
    assert run("new", "S07", str(plan_file)).returncode == 0
    assert run("mark", str(plan_file), "b", "secure", "--and-before").returncode == 0
    done = run("next", str(plan_file))
    assert done.returncode == 0 and "Multiplying" in done.stdout and "Estimating" in done.stdout
    assert json.loads(plan_file.read_text(encoding="utf-8"))["topics"]["a"]["status"] == "secure"


def test_teacher_records_what_the_learner_likes_once():
    plan = learner_plan.new_plan("S07")
    learner_plan.like(plan, "Football")
    learner_plan.like(plan, "football")
    assert plan["likes"] == ["football"]


def test_a_like_must_be_a_few_words_so_nothing_identifying_creeps_in():
    plan = learner_plan.new_plan("S07")
    for bad in ("305-555-0142", "plays for the Hurricanes youth team every Saturday at nine"):
        with pytest.raises(learner_plan.PlanError, match="few words"):
            learner_plan.like(plan, bad)


def test_an_older_plan_without_likes_can_take_one():
    plan = {"schema": 1, "learner": "S07", "topics": {}, "log": []}
    learner_plan.like(plan, "space")
    assert plan["likes"] == ["space"]


def test_command_line_records_a_like_and_shows_it(tmp_path):
    plan_file = tmp_path / "plan-S07.json"
    graph_file = tmp_path / "graph.json"
    graph_file.write_text(json.dumps({"topics": GRAPH}), encoding="utf-8")
    def run(*arguments):
        return subprocess.run([sys.executable, str(SCRIPT), "--graph", str(graph_file), *arguments], capture_output=True, text=True)
    run("new", "S07", str(plan_file))
    assert run("likes", str(plan_file), "football").returncode == 0
    assert "Likes: football" in run("show", str(plan_file)).stdout
