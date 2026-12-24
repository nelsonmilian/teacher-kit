"""The reference as data: what data.json says is there is there, holds to its schema and joins up, in the repository and
in the plugin, so an app can be built on it with none of the kit's code."""
import copy
import json
import re
from pathlib import Path

import pytest

import build_map
import lookup

ROOT = Path(__file__).parent.parent
SOURCE, PLUGIN = ROOT / "reference", ROOT / "plugins" / "teacher-kit" / "reference"
EARLY = "prerequisites:" + lookup.EARLY
KNOWN = {"$schema", "$id", "$defs", "$ref", "title", "type", "const", "enum", "pattern", "minLength", "minimum", "minItems", "maxItems",
         "minProperties", "required", "properties", "additionalProperties", "items", "prefixItems"}
TYPES = {"string": str, "integer": int, "boolean": bool, "array": list, "object": dict, "null": type(None)}


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def problems(value, rule, root, at="$"):
    """What is wrong with a value, held to the part of JSON Schema these schemas use. Any other word in one fails."""
    if rule is False:
        return [f"{at} should not be there"]
    if rule is True:
        return []
    assert set(rule) <= KNOWN, set(rule) - KNOWN
    if "$ref" in rule:
        return problems(value, root["$defs"][rule["$ref"].rsplit("/", 1)[1]], root, at)
    kinds = [rule["type"]] if isinstance(rule.get("type"), str) else rule.get("type", [])
    if kinds and not any(isinstance(value, TYPES[one]) and not (one == "integer" and isinstance(value, bool)) for one in kinds):
        return [f"{at} is {type(value).__name__}, not {kinds}"]
    wrong = []
    if ("const" in rule and value != rule["const"]) or ("enum" in rule and value not in rule["enum"]):
        wrong.append(f"{at} is {value!r}")
    if isinstance(value, str) and (len(value) < rule.get("minLength", 0) or ("pattern" in rule and not re.search(rule["pattern"], value))):
        wrong.append(f"{at} is {value!r}")
    if isinstance(value, int) and value < rule.get("minimum", value):
        wrong.append(f"{at} is {value}")
    if isinstance(value, dict):
        fields, more = rule.get("properties", {}), rule.get("additionalProperties", True)
        wrong += [f"{at} has no {name}" for name in rule.get("required", []) if name not in value]
        wrong += [f"{at} is empty"] if len(value) < rule.get("minProperties", 0) else []
        for name, one in value.items():
            wrong += problems(one, fields.get(name, more), root, f"{at}.{name}")
    if isinstance(value, list):
        if not rule.get("minItems", 0) <= len(value) <= rule.get("maxItems", len(value)):
            wrong.append(f"{at} has {len(value)} items")
        first = rule.get("prefixItems", [])
        for number, one in enumerate(value):
            wrong += problems(one, first[number] if number < len(first) else rule.get("items", True), root, f"{at}[{number}]")
    return wrong


def reach(value, path):
    """Every value a join's path names: [] each item, [0] the first, {key} and {value} each key and value, .name a field."""
    values = [value]
    for step in re.findall(r"\[\]|\[0\]|\{key\}|\{value\}|[^.\[\]{}]+", path):
        values = [found for one in values for found in (one if step == "[]" else [one[0]] if step == "[0]" else list(one) if step == "{key}"
                                                        else list(one.values()) if step == "{value}" else [one[step]])]
    return values


@pytest.fixture(params=[SOURCE, PLUGIN], ids=["repository", "plugin"])
def folder(request):
    return request.param


def datasets(folder):
    return {one["id"]: one for one in read(folder / "data.json")["datasets"]}


def test_every_dataset_is_there_and_holds_to_its_schema(folder):
    manifest = read(folder / "data.json")
    schema = read(folder / manifest["schema"])
    assert problems(manifest, schema, schema) == []
    assert (folder / manifest["guide"]).is_file() and (folder / manifest["notice"]).is_file()
    assert len(datasets(folder)) == len(manifest["datasets"]), "an id is given twice"
    for one in manifest["datasets"]:
        schema = read(folder / one["schema"])
        for name in one["files"]:
            held = read(folder / name)
            assert problems(held, schema, schema) == [], name
            if isinstance(held, dict) and "schema_version" in held:
                assert held["schema_version"] == one["version"], name


def test_every_data_file_is_in_the_manifest(folder):
    listed = {name for one in datasets(folder).values() for name in one["files"]}
    schemas = {one["schema"] for one in datasets(folder).values()} | {"schemas/data.schema.json", "schemas/pack.schema.json"}
    there = {path.relative_to(folder).as_posix() for path in folder.rglob("*.json")}
    assert there == listed | schemas | {"data.json"}


def test_every_join_reaches_a_key(folder):
    held = datasets(folder)
    values = lambda one, path: [found for name in held[one]["files"] for found in reach(read(folder / name), path)]
    tried = 0
    for one in held.values():
        for join in one["joins"]:
            mine, keys = values(one["id"], join["field"]), set(values(join["dataset"], join["key"]))
            assert mine and set(mine) <= keys, (one["id"], join)
            tried += 1
    assert tried == 11


def test_the_manifest_says_what_the_files_say():
    held = datasets(SOURCE)
    frameworks = [name.partition(":")[2] for name in held if name.startswith("standards:")]
    assert frameworks == lookup.installed(), "a framework in standards/index.json has a dataset in data.json, in the same order"
    for framework in frameworks:
        one, book = held[f"standards:{framework}"], read(SOURCE / f"standards/{framework}.json")
        assert (one["framework"], one["title"], one["edition"]) == (framework, book["name"], book["edition"])
        assert one["source"] == {"name": book["source"]["document"], "url": book["source"]["url"]}
        assert ("not its text" in one["description"]) == (book.get("text_on_pages") is False)
        assert one["description"].startswith(f"{sum(entry['kind'] == 'standard' for entry in book['entries'])} standards")
    assert held[EARLY]["origin"] == "project" and "not an official Florida alignment" in held[EARLY]["description"]
    assert all(held[name]["licence"]["share_alike"] and held[name]["licence"]["credit"] for name in ("topics", "topic-graph", "benchmark-topics"))
    odbl = "https://opendatacommons.org/licenses/odbl/1-0/"
    cc_by_sa = "https://creativecommons.org/licenses/by-sa/4.0/"
    for name in ("topics", "topic-graph"):
        licence = held[name]["licence"]
        assert licence["url"] in licence["urls"]
        assert {odbl, cc_by_sa} <= set(licence["urls"])
    assert held["topics"]["description"].startswith(f"{len(read(SOURCE / 'graph.json')['topics'])} topics")


def test_the_short_topics_are_the_topics():
    whole = {one["id"]: one for path in (SOURCE / "topics").glob("*.json") for one in read(path)}
    short = read(SOURCE / "graph.json")["topics"]
    assert short == {key: {**{name: one[name] for name in ("name", "domain", "ages")}, "needs": [[need["id"], need["strength"]] for need in one["needs"]]}
                     for key, one in whole.items()}


def test_the_schemas_refuse_a_slip():
    for name, spoil in (("early-learning-prerequisites.json", lambda one: one["links"][0].update(strength="maybe")),
                        ("early-learning-prerequisites.json", lambda one: one["links"][0].pop("why")),
                        ("best-alignment.json", lambda one: one["benchmarks"]["MA.6.AR.3.2"].update(after=[])),
                        ("best-topics.json", lambda one: one.update({"MA.6.AR.3.2": ["a", "b", "c", "d"]})),
                        ("graph.json", lambda one: next(iter(one["topics"].values()))["needs"].append(["mt_x"])),
                        ("topics/algebra.json", lambda one: one[0].update(ages=[3])),
                        ("standards/index.json", lambda one: one.update(schema_version=2))):
        one = next(one for one in datasets(SOURCE).values() if name in one["files"])
        schema, held = read(SOURCE / one["schema"]), copy.deepcopy(read(SOURCE / name))
        assert problems(held, schema, schema) == []
        spoil(held)
        assert problems(held, schema, schema), name
    manifest_schema, manifest = read(SOURCE / "schemas/data.schema.json"), copy.deepcopy(read(SOURCE / "data.json"))
    assert problems(manifest, manifest_schema, manifest_schema) == []
    for bad_urls in ([], ["http://example.com"]):
        bad_manifest = copy.deepcopy(manifest)
        next(d for d in bad_manifest["datasets"] if d["id"] == "topics")["licence"]["urls"] = bad_urls
        assert problems(bad_manifest, manifest_schema, manifest_schema), bad_urls


def test_an_app_that_reads_the_files_alone_gets_what_the_map_shows(folder):
    # The app's half reads data.json and what it names, as DATA.md says to, and none of the kit's code.
    held = datasets(folder)
    load = lambda name: read(folder / held[name]["files"][0])
    drawn = {one["id"]: one for one in build_map.data()["frameworks"]}
    links = {(one["from"], one["to"], one["strength"], one["why"], one["basis"]) for one in load(EARLY)["links"]}
    assert links == {tuple(one) for one in drawn[lookup.EARLY]["links"]}
    for name in load("frameworks")["frameworks"]:
        book = load(f"standards:{name}")
        shown = [(entry["code"], entry["text"] if book.get("text_on_pages", True) else "") for entry in book["entries"] if entry["kind"] == "standard"]
        assert shown == [(one["code"], one["summary"]) for one in drawn[name]["benchmarks"]], name
    matched = {code: ids for code, ids in load("benchmark-topics").items() if ids}
    assert matched == {one["code"]: one["topics"] for one in drawn[lookup.FLORIDA]["benchmarks"] if one["topics"]}


def test_the_guide_names_what_is_there():
    text = (SOURCE / "DATA.md").read_text(encoding="utf-8")
    fields = read(SOURCE / "schemas" / "data.schema.json")["properties"]["datasets"]["items"]["required"]
    assert all(f"`{name}`" in text for name in fields if name not in ("title", "description"))
    assert all(f"`{name}`" in text for name in ("alignment", EARLY, "topics", "topic-graph"))
