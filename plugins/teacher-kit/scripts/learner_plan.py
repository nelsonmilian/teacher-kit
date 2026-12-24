"""Keep a record of where one learner is. Only the teacher moves it.

    python3 learner_plan.py new S07 plan-S07.json
    python3 learner_plan.py mark plan-S07.json TOPIC_ID secure --and-before
    python3 learner_plan.py next plan-S07.json
    python3 learner_plan.py before TOPIC_ID
    python3 learner_plan.py show plan-S07.json
    python3 learner_plan.py likes plan-S07.json football

The plan is one small file that the teacher keeps. It is named by a code the teacher chooses,
never by the student's name. The kit suggests what could come next. It never changes a status itself.
"""
from __future__ import annotations

import argparse
import datetime
import json
import os
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))
import kit_data  # noqa: E402

REFERENCE = HERE.parent / "reference"
STATUSES = ("not-started", "working", "secure")
# A code has a digit in it, which a name does not: S07, B-12, K4.
_CODE = re.compile(r"^(?=.*\d)[A-Za-z0-9-]{2,12}$")


class PlanError(Exception):
    """The plan cannot be made or changed the way that was asked."""


def new_plan(code):
    if not _CODE.match(code):
        raise PlanError("Name the plan with a short code that has a digit in it, such as S07. Never use a student's name.")
    return {"schema": 1, "learner": code, "topics": {}, "log": []}


_LIKE = re.compile(r"^[^\W\d_]+(?:[ '-][^\W\d_]+){0,2}$")


def like(plan, thing):
    """Record something the learner likes, such as football or space, so packs can be written about it."""
    thing = " ".join(str(thing).split()).lower()
    if len(thing) > 30 or not _LIKE.match(thing):
        raise PlanError("Write what the learner likes in a few words, such as football or space.")
    likes = plan.setdefault("likes", [])
    if thing not in likes:
        likes.append(thing)
    return plan


def _must_come_before(topic, graph):
    """Everything a topic cannot be learned without, however far back."""
    found, queue = [], [topic]
    while queue:
        for needed, strength in graph[queue.pop(0)]["needs"]:
            if strength == "hard" and needed not in found:
                found.append(needed)
                queue.append(needed)
    return found


def mark(plan, topic, status, graph, today=None, and_before=False):
    """Record the teacher's judgement about one topic. With and_before, what it must build on is secured too."""
    if topic not in graph:
        raise PlanError(f"There is no topic {topic}.")
    if status not in STATUSES:
        raise PlanError(f"The status must be one of: {', '.join(STATUSES)}.")
    today = today or datetime.date.today().isoformat()
    earlier = _must_come_before(topic, graph) if and_before and status == "secure" else []
    for each in [*reversed(earlier), topic]:
        if each != topic and plan["topics"].get(each, {}).get("status") == "secure":
            continue
        plan["topics"][each] = {"status": status, "since": today}
        plan["log"].append({"date": today, "topic": each, "status": status})
    return plan


def _status(plan, topic):
    return plan["topics"].get(topic, {}).get("status", "not-started")


def next_topics(plan, graph, limit=8):
    """Topics the learner is ready for: everything each one must build on is secure. Topics in progress come first."""
    secure = {topic for topic in plan["topics"] if _status(plan, topic) == "secure"}
    ready = []
    for topic, entry in graph.items():
        if topic in secure:
            continue
        working = _status(plan, topic) == "working"
        must_haves_met = all(needed in secure for needed, strength in entry["needs"] if strength == "hard")
        follows_on = any(needed in secure for needed, _ in entry["needs"])
        if working or (must_haves_met and follows_on):
            ready.append({"id": topic, "name": entry["name"], "ages": entry["ages"], "status": _status(plan, topic)})
    ready.sort(key=lambda topic: (topic["status"] != "working", topic["ages"][0]))
    return ready[:limit]


def before(topic, graph):
    """What a topic builds on, nearest first. Useful when a topic is shaky and the cause may lie further back."""
    if topic not in graph:
        raise PlanError(f"There is no topic {topic}.")
    found, seen, queue = [], {topic}, [topic]
    while queue:
        for needed, strength in graph[queue.pop(0)]["needs"]:
            if needed not in seen:
                seen.add(needed)
                queue.append(needed)
                found.append({"id": needed, "name": graph[needed]["name"], "ages": graph[needed]["ages"], "strength": strength})
    return found


def _read(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def _write(path, plan):
    Path(path).write_text(json.dumps(plan, indent=1) + "\n", encoding="utf-8")


def _line(topic, extra=""):
    return f"  {topic['id']}  {topic['name']}  (ages {topic['ages'][0]} to {topic['ages'][1]}){extra}"


def _default_graph_path() -> Path | None:
    pack = kit_data.scan_profile().get("topics")
    if pack and pack["data_path"].is_file():
        return pack["data_path"]
    if kit_data.repo_fallback_enabled():
        repo_graph = REFERENCE / "graph.json"
        if repo_graph.is_file():
            return repo_graph
    return None


def _load_graph(graph_arg: str | None) -> dict:
    if graph_arg is not None:
        path = Path(graph_arg)
        if not path.is_file():
            raise PlanError(f"Topics graph not found: {path}.")
        return _read(path)["topics"]
    path = _default_graph_path()
    if path is None:
        raise PlanError("topics:marble is not installed (no topics pack found). Run `python3 scripts/kit_data.py install --from PATH` for a local topics pack.")
    return _read(path)["topics"]


def main(arguments):
    parser = argparse.ArgumentParser(description="Keep a record of where one learner is.")
    parser.add_argument("--graph", default=None)
    parser.add_argument("--profile", help="data profile directory (default: KIT_PROFILE or ~/.teacher-kit)")
    commands = parser.add_subparsers(dest="command", required=True)
    new = commands.add_parser("new"); new.add_argument("code"); new.add_argument("file")
    marking = commands.add_parser("mark"); marking.add_argument("file"); marking.add_argument("topic")
    marking.add_argument("status", choices=STATUSES); marking.add_argument("--and-before", action="store_true")
    following = commands.add_parser("next"); following.add_argument("file"); following.add_argument("--limit", type=int, default=8)
    earlier = commands.add_parser("before"); earlier.add_argument("topic")
    showing = commands.add_parser("show"); showing.add_argument("file")
    liking = commands.add_parser("likes"); liking.add_argument("file"); liking.add_argument("thing", nargs="+")
    options = parser.parse_args(arguments)
    if options.profile:
        os.environ["KIT_PROFILE"] = options.profile
    try:
        if options.command == "new":
            if Path(options.file).exists():
                raise PlanError(f"{options.file} already exists. It was left alone.")
            _write(options.file, new_plan(options.code))
            print(f"Made {options.file}. Keep this file: it is the only record of the plan.")
        elif options.command == "likes":
            plan = like(_read(options.file), " ".join(options.thing))
            _write(options.file, plan)
            print("Likes: " + ", ".join(plan["likes"]))
        elif options.command == "show":
            plan = _read(options.file)
            print(f"Plan {plan['learner']}")
            if plan.get("likes"):
                print("Likes: " + ", ".join(plan["likes"]))
            graph = None
            try:
                graph = _load_graph(options.graph)
            except PlanError:
                if plan.get("topics"):
                    print("(No topics pack installed; showing saved topic ids only.)")
            for status in ("working", "secure"):
                for topic, entry in plan["topics"].items():
                    if entry["status"] == status:
                        if graph and topic in graph:
                            print(_line({"id": topic, **graph[topic]}, f"  {status} since {entry['since']}"))
                        else:
                            print(f"  {topic}  {status} since {entry['since']}")
        elif options.command == "mark":
            graph = _load_graph(options.graph)
            plan = mark(_read(options.file), options.topic, options.status, graph, and_before=options.and_before)
            _write(options.file, plan)
            print(f"{graph[options.topic]['name']} is now marked {options.status}.")
        elif options.command == "next":
            graph = _load_graph(options.graph)
            ready = next_topics(_read(options.file), graph, options.limit)
            print("Ready for next:" if ready else "Nothing to suggest yet. Mark what the learner already has secure first.")
            for topic in ready:
                print(_line(topic, "  in progress" if topic["status"] == "working" else ""))
        elif options.command == "before":
            graph = _load_graph(options.graph)
            print(f"{graph[options.topic]['name'] if options.topic in graph else options.topic} builds on:")
            for topic in before(options.topic, graph):
                print(_line(topic, "" if topic["strength"] == "hard" else "  (helps, not required)"))
    except (PlanError, OSError, ValueError) as error:
        print(error)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
