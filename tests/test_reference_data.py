"""The reference metadata as data: data.json and sources.json hold to their schemas in both the repository and the
plugin, with zero data packs installed, and parity checks against installed packs pass when they are installed."""
import copy
import json
import re
from pathlib import Path

import pytest

import build_map
import kit_data
import lookup

ROOT = Path(__file__).parent.parent
SOURCE, PLUGIN = ROOT / "reference", ROOT / "plugins" / "teacher-kit" / "reference"
KNOWN = {"$schema", "$id", "$defs", "$ref", "title", "type", "const", "enum", "pattern", "minLength", "minimum", "minItems", "maxItems",
         "minProperties", "required", "properties", "additionalProperties", "items", "prefixItems"}
TYPES = {"string": str, "integer": int, "boolean": bool, "array": list, "object": dict, "null": type(None)}
ALL_SCHEMAS = {
    "schemas/alignment.schema.json",
    "schemas/benchmark-topics.schema.json",
    "schemas/data.schema.json",
    "schemas/pack.schema.json",
    "schemas/prerequisites.schema.json",
    "schemas/sources.schema.json",
    "schemas/standards-index.schema.json",
    "schemas/topic-graph.schema.json",
    "schemas/topics.schema.json",
    "standards/schema.json",
}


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


def test_every_json_file_in_reference_is_metadata_or_schema_only(folder):
    listed = {name for one in datasets(folder).values() for name in one["files"]}
    there = {path.relative_to(folder).as_posix() for path in folder.rglob("*.json")}
    assert there == listed | ALL_SCHEMAS | {"data.json"}


def test_sources_manifest_records_licences_and_urls(folder):
    sources = read(folder / "sources.json")
    schema = read(folder / "schemas/sources.schema.json")
    assert problems(sources, schema, schema) == []
    by_id = {one["id"]: one for one in sources["packs"]}
    marble = by_id["topics:marble"]["licence"]
    assert marble["share_alike"] is True and marble["credit"] == "Marble os-taxonomy"
    assert {"https://opendatacommons.org/licenses/odbl/1-0/", "https://creativecommons.org/licenses/by-sa/4.0/"} <= set(marble["urls"])
    for pid in ("standards:us-ca.ccssm-2013", "standards:us-ma.frameworks-math-2017", "standards:us-tx.teks-math-2025", "topics:marble"):
        assert by_id[pid]["download_url"] is None


def test_the_schemas_refuse_a_slip():
    synth = ROOT / "tests/fixtures/synthetic-data/data-packs"
    for rel_file, schema_name, spoil in (
        ("prerequisites/us-zz.sample-2026/prerequisites.json", "schemas/prerequisites.schema.json", lambda one: one["links"][0].update(strength="maybe")),
        ("prerequisites/us-zz.sample-2026/prerequisites.json", "schemas/prerequisites.schema.json", lambda one: one["links"][0].pop("why")),
        ("topics/synthetic/graph.json", "schemas/topic-graph.schema.json", lambda one: next(iter(one["topics"].values()))["needs"].append(["mt_x"])),
        ("topics/synthetic/topics/fractions.json", "schemas/topics.schema.json", lambda one: one[0].update(ages=[3])),
    ):
        schema, held = read(SOURCE / schema_name), copy.deepcopy(read(synth / rel_file))
        assert problems(held, schema, schema) == []
        spoil(held)
        assert problems(held, schema, schema), rel_file
    manifest_schema, manifest = read(SOURCE / "schemas/data.schema.json"), copy.deepcopy(read(SOURCE / "data.json"))
    assert problems(manifest, manifest_schema, manifest_schema) == []
    sources_schema, sources = read(SOURCE / "schemas/sources.schema.json"), copy.deepcopy(read(SOURCE / "sources.json"))
    assert problems(sources, sources_schema, sources_schema) == []
    for bad_urls in ([], ["http://example.com"]):
        bad_sources = copy.deepcopy(sources)
        next(p for p in bad_sources["packs"] if p["id"] == "topics:marble")["licence"]["urls"] = bad_urls
        assert problems(bad_sources, sources_schema, sources_schema), bad_urls


@pytest.mark.data(
    "standards:us-fl.best-math-2025",
    "standards:us-fl.early-learning-math-2017",
    "prerequisites:us-fl.early-learning-math-2017",
    "alignment:us-fl.best-math-2025",
    "topics",
    "topics-map:us-fl.best-math-2025",
)
def test_an_app_that_reads_installed_packs_alone_gets_what_the_map_shows():
    scan = kit_data.scan_profile()
    drawn = {one["id"]: one for one in build_map.data()["frameworks"]}
    el_links = read(scan["prerequisites"][lookup.EARLY]["data_path"])["links"]
    assert {(o["from"], o["to"], o["strength"], o["why"], o["basis"]) for o in el_links} == {tuple(o) for o in drawn[lookup.EARLY]["links"]}
    for fw_id, info in scan["standards"].items():
        book = read(info["data_path"])
        shown = [(e["code"], e["text"] if book.get("text_on_pages", True) else "") for e in book["entries"] if e["kind"] == "standard"]
        assert shown == [(one["code"], one["summary"]) for one in drawn[fw_id]["benchmarks"]], fw_id
    matched = {code: ids for code, ids in read(scan["topics_map"][lookup.FLORIDA]["data_path"]).items() if ids}
    assert matched == {one["code"]: one["topics"] for one in drawn[lookup.FLORIDA]["benchmarks"] if one["topics"]}


def test_the_guide_names_what_is_there():
    text = (SOURCE / "DATA.md").read_text(encoding="utf-8")
    fields = read(SOURCE / "schemas" / "data.schema.json")["properties"]["datasets"]["items"]["required"]
    assert all(f"`{name}`" in text for name in fields if name not in ("title", "description"))
    assert all(token in text for token in ("sources.json", "kit_data.py", "alignment", "prerequisites", "topics"))
