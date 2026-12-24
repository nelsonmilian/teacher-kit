"""Find a topic or a standard in the reference by a few words.

    python3 lookup.py topic adding fractions
    python3 lookup.py benchmark ratio --grade 6
    python3 lookup.py benchmark count --grade K
    python3 lookup.py benchmark count --grade PK
    python3 lookup.py benchmark MA.6.AR.3
    python3 lookup.py benchmark reasonableness
    python3 lookup.py benchmark MA.5.NSO.2.AP
    python3 lookup.py links MA.912.T.1.1
    python3 lookup.py frameworks
    python3 lookup.py benchmark ratio --grade 6 --framework us-ca.ccssm-2013

Add --json to any command for structured JSON on stdout.

A topic comes with what it builds on and the mistakes children commonly make with it.
frameworks lists the standards frameworks the kit has, by the id a file cites them under in [cite]. benchmark searches
one of them, --framework, by its words or the start of a code: Florida's B.E.S.T. when it is not given, and Florida's
standards for four-year-olds with --grade PK. A standard comes with its access points where its framework has them
(Florida writes them for students taught on its alternate standards: a code with .AP in it finds those), and a search
finds the framework's practices too, such as Florida's thinking and reasoning practices (MA.K12.MTR), which a file cites
beside a standard. links gives the benchmarks Florida's instructional guides list before and after a benchmark, and for one of
Florida's standards for four-year-olds (V.A.4) the links this project wrote, with a reason for each.
Ages are the usual ages for the topic: kindergarten is about ages 5 to 6, grade 3 about 8 to 9, grade 8 about 13 to 14.
"""
from __future__ import annotations

import argparse
import difflib
import functools
import json
import os
import re
import sys
import unicodedata
from pathlib import Path

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))
import kit_data  # noqa: E402

REFERENCE = HERE.parent / "reference"
# The standards catalogs: one JSON file for each framework and edition, named by its id, and index.json, which lists
# the frameworks the kit has in the order a page prints them. reference/standards/schema.json is their schema.
STANDARDS = REFERENCE / "standards"


def unknown_fields(table, known, whose):
    """What to say about each name in a table of a pack or a plan that is not one of its fields. Such a name is
    refused: a misspelled field would be left out without a word, and what it was meant to set would not happen."""
    lines = []
    for name in table if isinstance(table, dict) else ():
        if name in known:
            continue
        # A near miss is a slip in spelling. Anything further off is another word, and no name is offered for it.
        close = difflib.get_close_matches(str(name), known, n=1, cutoff=0.8)
        lines.append(f"{whose} has {name}, which is not one of its fields, so it would be ignored."
                     + (f" Did you mean {close[0]}?" if close else "") + f" Its fields are: {', '.join(known)}."
                     + ("" if close else " A field this kit does not know may be a newer kit's: update the kit if the file was written for one."))
    return lines


def _using_explicit_standards(folder=None):
    return folder is not None or bool(os.environ.get("KIT_STANDARDS_DIR"))


def _profile_scan():
    return kit_data.scan_profile()


def _topics_dir(folder=REFERENCE):
    if Path(folder).resolve() == REFERENCE.resolve():
        pack = _profile_scan().get("topics")
        if pack:
            tdir = pack["pack_dir"] / "topics"
            return tdir if tdir.is_dir() else None
        if not kit_data.repo_fallback_enabled():
            return None
    tdir = Path(folder) / "topics"
    return tdir if tdir.is_dir() else None


def topics_available(folder=REFERENCE):
    tdir = _topics_dir(folder)
    return bool(tdir and any(tdir.glob("*.json")))


def load_topics(folder=REFERENCE):
    tdir = _topics_dir(folder)
    if not tdir:
        return []
    topics = []
    for path in sorted(tdir.glob("*.json")):
        topics += json.loads(path.read_text(encoding="utf-8"))
    return topics


# Words a teacher may look one of Florida's thinking and reasoning practices up by, beside its own.
PRACTICE_WORDS = {
    "MA.K12.MTR.1.1": "perseverance persevere effort effortful struggle collaborate together",
    "MA.K12.MTR.2.1": "represent representations models pictures multiple ways",
    "MA.K12.MTR.3.1": "fluency fluent procedures efficient accurate flexible",
    "MA.K12.MTR.4.1": "discourse discussion discuss reflect explain justify communicate",
    "MA.K12.MTR.5.1": "patterns structure generalize connect",
    "MA.K12.MTR.6.1": "reasonableness reasonable estimate estimation check assess solutions answers",
    "MA.K12.MTR.7.1": "real world contexts apply modeling application",
}
_LITTLE = {"a", "an", "and", "as", "at", "by", "for", "from", "in", "is", "of", "on", "or", "the", "to", "with"}


def _alignment_file(folder=REFERENCE, framework=None):
    fw = framework or FLORIDA
    if Path(folder).resolve() == REFERENCE.resolve():
        pack = _profile_scan()["alignment"].get(fw)
        if pack:
            return json.loads(pack["data_path"].read_text(encoding="utf-8"))
        if not kit_data.repo_fallback_enabled():
            return {}
    if fw == FLORIDA:
        path = Path(folder) / "best-alignment.json"
        return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    return {}


def load_alignment(folder=REFERENCE, framework=None):
    return _alignment_file(folder, framework).get("benchmarks", {})


def _grade_bounds(code, book):
    entry = book.by_code.get(code)
    levels = entry.get("levels") if entry else None
    if not levels:
        return None
    ranks = [_level_rank(level) for level in levels]
    return (min(ranks), max(ranks)) if all(rank < 99 for rank in ranks) else None


def _runs_backward(before_code, after_code, book):
    """True when before_code is strictly higher in grade than after_code (a guide error the map also drops)."""
    before_bounds = _grade_bounds(before_code, book)
    after_bounds = _grade_bounds(after_code, book)
    return bool(before_bounds and after_bounds and before_bounds[0] > after_bounds[1])


def _split_links(code, alignment, book):
    """Split a benchmark's links into those listed by its own guide and those listed only by the other benchmark's
    guide: (own_before, other_before, own_after, other_after), each a list of catalog entries. Links that run backward
    in grade (as Florida's geometry guide does for MA.912.GR.2.5 -> MA.7.AR.2.2) are dropped, matching the map."""
    lists = alignment.get(code, {"previous": [], "next": []})
    own_before_codes = [other for other in dict.fromkeys(lists["previous"]) if not _runs_backward(other, code, book)]
    own_after_codes = [other for other in dict.fromkeys(lists["next"]) if not _runs_backward(code, other, book)]
    own_before_set, own_after_set = set(own_before_codes), set(own_after_codes)
    other_before_codes = sorted(other for other, other_lists in alignment.items()
                                if code in other_lists["next"] and other not in own_before_set
                                and not _runs_backward(other, code, book))
    other_after_codes = sorted(other for other, other_lists in alignment.items()
                               if code in other_lists["previous"] and other not in own_after_set
                               and not _runs_backward(code, other, book))
    named = lambda codes: [book.by_code.get(c, {"code": c, "text": ""}) for c in codes]
    return named(own_before_codes), named(other_before_codes), named(own_after_codes), named(other_after_codes)


def _topic_attribution(folder=REFERENCE):
    """Source and licence metadata for the installed topics pack, or reference/data.json when present."""
    note = "AI-written and not empirically validated: suggestions for a teacher to weigh, never a verdict on a child."
    if Path(folder).resolve() == REFERENCE.resolve():
        pack = _profile_scan().get("topics")
        if pack:
            meta = pack["meta"]
            source = {
                "name": meta["licence"].get("credit") or meta["id"],
                "url": meta.get("official_url") or "",
                **({"edition": meta["edition"]} if meta.get("edition") else {}),
                "note": note,
            }
            return source, meta["licence"]
    manifest = Path(folder) / "data.json"
    if manifest.is_file():
        data = json.loads(manifest.read_text(encoding="utf-8"))
        entry = next((one for one in data.get("datasets", []) if one.get("id") == "topics"), None)
        if entry:
            source = {**entry["source"], **({"edition": entry["edition"]} if entry.get("edition") else {}), "note": note}
            return source, entry["licence"]
    return {"name": "local topics pack", "url": "", "note": note}, {
        "name": "See installed topics pack",
        "url": None,
        "share_alike": False,
        "credit": None,
    }


def links(code, alignment, book):
    """What a benchmark builds on and what it leads to, combining both directions of Florida's guides: (before, after),
    each a list of the catalog's entries. A code the catalog does not have is kept, with no text, rather than dropped."""
    own_before, other_before, own_after, other_after = _split_links(code, alignment, book)
    return own_before + other_before, own_after + other_after


PREREQUISITES = {}
STRENGTHS = ("hard", "soft")


def load_prerequisites(framework, folder=REFERENCE):
    """The prerequisite links this project wrote for a framework's standards, checked, or None where it has none.
    Unlike Florida's own lists, which are taken as printed, a slip in these is ours, so it is refused."""
    if Path(folder).resolve() == REFERENCE.resolve():
        pack = _profile_scan()["prerequisites"].get(framework)
        if pack:
            data = json.loads(pack["data_path"].read_text(encoding="utf-8"))
            wrong = prerequisite_problems(data, catalog(framework))
            if wrong:
                raise CatalogError(f"{pack['data_path'].name} is not usable: {wrong[0]}")
            return data
        if not kit_data.repo_fallback_enabled():
            return None
    name = PREREQUISITES.get(framework)
    if not name:
        return None
    path = Path(folder) / name
    if not path.is_file():
        raise CatalogError(f"The kit's prerequisite links for {framework} are missing: {name}. Run `python3 scripts/kit_data.py install prerequisites:{framework}`.")
    data = json.loads(path.read_text(encoding="utf-8"))
    wrong = prerequisite_problems(data, catalog(framework))
    if wrong:
        raise CatalogError(f"{name} is not usable: {wrong[0]}")
    return data


def _has_prerequisites(framework):
    if framework in _profile_scan()["prerequisites"]:
        return True
    if kit_data.repo_fallback_enabled() and framework in PREREQUISITES:
        return (REFERENCE / PREREQUISITES[framework]).is_file()
    return False


def _has_alignment(framework):
    if framework in _profile_scan()["alignment"]:
        return True
    if kit_data.repo_fallback_enabled() and framework == FLORIDA:
        return (REFERENCE / "best-alignment.json").is_file()
    return False


def _frameworks_with_links():
    ids = []
    scan = _profile_scan()
    for fw in list(scan["alignment"]) + list(scan["prerequisites"]):
        if fw not in ids:
            ids.append(fw)
    if kit_data.repo_fallback_enabled():
        if FLORIDA not in ids and (REFERENCE / "best-alignment.json").is_file():
            ids.append(FLORIDA)
        for fw, name in PREREQUISITES.items():
            if fw not in ids and (REFERENCE / name).is_file():
                ids.append(fw)
    return ids


def prerequisite_problems(data, book):
    """What is wrong with a file of prerequisite links: a line for each, none when it is right."""
    codes = [entry["code"] for entry in book.entries if entry["kind"] == "standard"]
    wrong = [] if data.get("framework") == book.id else [f"it is for {data.get('framework')}, not {book.id}."]
    if list(data.get("names", {})) != codes or not all(_text(name) for name in data["names"].values()):
        wrong.append("names has a short name for each standard, in the catalog's order.")
    source = data.get("source", {})
    if source.get("project") is not True or not (_text(source.get("name")) and _text(source.get("note"))) or not data.get("links"):
        wrong.append("it has links, and a source with project = true and a name and note that say whose they are.")
    seen, before = set(), {}
    for link in data.get("links", []):
        pair = (link.get("from"), link.get("to"))
        who = f"the link {pair[0]} to {pair[1]}"
        wrong += [f"{who} names {code}, which is not a standard of {book.id}." for code in pair if code not in codes]
        if pair[0] == pair[1] or pair in seen:
            wrong.append(f"{who} is from a standard to itself, or is listed twice.")
        if link.get("strength") not in STRENGTHS:
            wrong.append(f"{who} has strength {link.get('strength')!r}: it is one of {', '.join(STRENGTHS)}.")
        wrong += [f"{who} has no {name}." for name in ("why", "basis") if not _text(link.get(name))]
        seen.add(pair)
        before.setdefault(pair[1], set()).add(pair[0])
    left = {code for pair in seen for code in pair}
    while left:
        ready = {code for code in left if not before.get(code, set()) & left}
        if not ready:
            wrong.append(f"its links run in a circle among {', '.join(sorted(map(str, left)))}.")
            break
        left -= ready
    return wrong


OTHER_STANDARDS = ('A standard from anywhere else goes in a [[standard]] table, with its wording: another state\'s, '
                   'Common Core, a pre-K framework, a school\'s own. The format guide shows one under "Standards".')


def check_standards(standards):
    """A standard from anywhere but Florida's B.E.S.T. mathematics, as the teacher gave it: whose it is and its own
    wording, with its code if it has one. No list is here to check it against, so the page prints it as given.
    Returns what is wrong with them, a line for each."""
    if standards is None:
        return []
    if not (isinstance(standards, list) and 1 <= len(standards) <= 6 and all(isinstance(standard, dict) for standard in standards)):
        return ['standard is one to six [[standard]] tables, each with from and text, and code if the standard has one.']
    wrong = []
    for number, standard in enumerate(standards, 1):
        who = f"Standard {number}"
        if set(standard) - {"code", "from", "text"}:
            wrong.append(f"{who} takes code, from and text only.")
        code = standard.get("code", "")
        if not isinstance(code, str) or ("code" in standard and not code.strip()) or len(code) > 40:
            wrong.append(f"{who}: code is the standard's code as its own document writes it, in quotes and at most 40 "
                         f"characters. Leave it out when the standard has none.")
        source = standard.get("from")
        if not (isinstance(source, str) and source.strip()) or len(source) > 120:
            wrong.append(f'{who}: from says whose standard it is, such as from = "Common Core State Standards for '
                         f'Mathematics", in at most 120 characters.')
        text = standard.get("text")
        if not (isinstance(text, str) and text.strip()) or len(text) > 600:
            wrong.append(f"{who}: text is the standard's own wording, or the teacher's summary of it, in at most 600 characters.")
    return wrong


# Standards catalogs and the citations a pack, a plan or a chapter makes from them. A citation names a framework by
# its id, edition and all, and a code in its catalog: it says what the work is for, and never what the math engine
# accepts or how it works. Whether the work covers the standard is for the audit (tools/standard_audit) to say.
FLORIDA = "us-fl.best-math-2025"
EARLY = "us-fl.early-learning-math-2017"
PREREQUISITES[EARLY] = "early-learning-prerequisites.json"
# The versions of the content format the kit reads. 2 cites standards in [cite]; 1, which cited Florida's codes in
# benchmarks and practices, is no longer read.
FORMAT_VERSIONS = (2,)
FORMAT_VERSION = FORMAT_VERSIONS[-1]
# Version of lookup.py --json output shapes, distinct from FORMAT_VERSION for pack/plan TOML files.
JSON_VERSION = 1
# The fields format version 1 cited Florida's codes in, each refused by name: [cite] says what they said.
LEGACY_FIELDS = ("benchmarks", "practices")
CATALOG_VERSION = 1
KINDS = ("standard", "access_point", "practice")
CONTENT = ("standard", "access_point")
# reference/standards/schema.json, field by field: a test keeps the two the same.
# Where a framework is from: a country's ISO 3166 code, then a region's and any smaller part's (US, US-FL, GB-ENG).
JURISDICTION = r"[A-Z]{2}(-[A-Z0-9]+)*"
CATALOG_FIELDS = ("schema_version", "id", "name", "short_name", "jurisdiction", "edition", "headings", "source",
                  "text_on_pages", "domains", "clusters", "entries")
CATALOG_REQUIRED = ("schema_version", "id", "name", "short_name", "jurisdiction", "edition", "headings", "source", "entries")
SOURCE_FIELDS = ("document", "url", "pdf", "practices_url", "standards_export", "standards_page", "subchapters",
                 "retrieved", "note", "license")
SOURCE_REQUIRED = ("document", "url", "retrieved")
HEADING_FIELDS = ("standards", "practices")
ENTRY_FIELDS = ("code", "kind", "text", "levels", "course", "courses", "domain", "cluster", "category", "footnote",
                "modeling", "ca_addition", "subchapter", "adopted", "url", "parent", "translations")
ENTRY_REQUIRED = ("code", "kind", "text")
# A catalog may list its domains, each with a short code, in the order a page lists them, and its clusters (the groups
# its standards come in, such as Florida's MA.6.AR.3), each with its code and what is said of it. An entry is in the
# cluster of its domain and cluster name and its levels or course.
DOMAIN_FIELDS = ("code", "name")
CLUSTER_FIELDS = ("code", "name", "levels", "course", "domain", "text", "url")
CLUSTER_REQUIRED = ("code", "name", "domain")
# What a page heads a framework's codes with where its catalog has no heading in the page's language and the pack
# gives none in its [words]: the pack's own word, benchmarks or practices, comes first in any other language.
FALLBACK_HEADINGS = {"standards": {"en": "Standards", "es": "Estándares"}, "practices": {"en": "Practices", "es": "Prácticas"}}
HEADING_WORDS = {"standards": "benchmarks", "practices": "practices"}


class CatalogError(ValueError):
    """A framework a file cites is not one the kit has, or its catalog is missing or unusable. The message says which,
    and what to do."""


class Catalog:
    """One framework's catalog, checked: its entries by code, its headings and where its codes link to."""

    def __init__(self, data):
        self.data, self.id, self.name = data, data["id"], data["name"]
        self.entries = data["entries"]
        self.by_code = {entry["code"]: entry for entry in self.entries}
        self.text_on_pages = data.get("text_on_pages", True)
        self.clusters = {_placed_in(cluster): cluster for cluster in data.get("clusters", [])}
        self.clusters_by_code = {cluster["code"]: cluster for cluster in data.get("clusters", [])}

    def cluster(self, entry):
        """The catalog's record of the cluster an entry is in, or None where it lists no clusters or not that one."""
        return self.clusters.get(_placed_in(entry))

    def link(self, entry):
        """Where a page links a code: its place in the source, or the source itself."""
        return entry.get("url") or self.data["source"]["url"]

    def heading(self, part, lang):
        return (self.data["headings"].get(part) or {}).get(lang)

    def summary(self, entry, lang):
        """What a page may print beside a code in a language: the entry's own text, where the source's terms allow it."""
        own = (entry.get("translations") or {}).get(lang)
        if own:
            return own
        return entry["text"] if self.text_on_pages else ""


def _placed_in(entry):
    """Where an entry or a cluster sits: its levels or its course, its domain and its cluster's name."""
    return (tuple(entry.get("levels") or ()), entry.get("course"), entry.get("domain"), entry.get("cluster", entry.get("name")))


def _edition_free(framework):
    return re.sub(r"-\d{4}$", "", str(framework))


@functools.lru_cache(maxsize=None)
def _index(folder):
    path = Path(folder) / "index.json"
    if not path.is_file():
        raise CatalogError(f"The kit's standards catalogs are missing: {path} is not there. Reinstall the kit: no "
                           f"citation can be checked without them.")
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as error:
        raise CatalogError(f"The kit's list of standards catalogs, {path}, is not usable: {error}. Reinstall the kit.") from None
    frameworks = data.get("frameworks") if isinstance(data, dict) else None
    if not (isinstance(data, dict) and data.get("schema_version") == CATALOG_VERSION and isinstance(frameworks, list)
            and frameworks and all(isinstance(one, str) and one for one in frameworks) and len(set(frameworks)) == len(frameworks)):
        raise CatalogError(f'The kit\'s list of standards catalogs, {path}, is not usable: it is {{"schema_version": 1, '
                           f'"frameworks": [the ids, each once]}}. Reinstall the kit.')
    return tuple(frameworks)


def standards_dir(folder=None):
    """Where standards catalogs live: explicit folder, else KIT_STANDARDS_DIR when set, else STANDARDS."""
    if folder is not None:
        return Path(folder)
    override = os.environ.get("KIT_STANDARDS_DIR")
    return Path(override) if override else STANDARDS


def _repo_frameworks():
    if not kit_data.repo_fallback_enabled():
        return []
    path = STANDARDS / "index.json"
    if not path.is_file():
        return []
    try:
        return list(_index(str(STANDARDS)))
    except CatalogError:
        return []


def installed(folder=None):
    """The frameworks available, by id, in the order a page prints them.
    Explicit folder or KIT_STANDARDS_DIR overrides profile and repository fallback strictly (for tests/audit)."""
    if _using_explicit_standards(folder):
        return list(_index(str(standards_dir(folder))))
    order = []
    scan = _profile_scan()
    active = kit_data.active_framework()
    if active and active in scan["standards"]:
        order.append(active)
    for fw in sorted(scan["standards"]):
        if fw not in order:
            order.append(fw)
    for fw in _repo_frameworks():
        if fw not in order:
            order.append(fw)
    return order


@functools.lru_cache(maxsize=None)
def _catalog_versioned(path, framework, mtime_ns, text_default):
    path = Path(path)
    if not path.is_file():
        raise CatalogError(f"The kit's catalog for {framework} is missing: {path.name} is not in {path.parent}. "
                           f"{kit_data.missing_pack_message(f'standards:{framework}')}")
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as error:
        raise CatalogError(f"The kit's catalog for {framework}, {path.name}, is not usable: {error}.") from None
    wrong = catalog_problems(data, framework)
    if wrong:
        more = f" ({len(wrong) - 1} more like it)" if len(wrong) > 1 else ""
        raise CatalogError(f"The kit's catalog for {framework}, {path.name}, is not usable: {wrong[0]}{more}")
    if "text_on_pages" not in data and text_default is not None:
        data = dict(data, text_on_pages=text_default)
    return Catalog(data)


def catalog(framework, folder=None):
    """One framework's catalog, checked. Raise CatalogError where the kit does not have it, or its file is missing or
    unusable: a citation is never let through unchecked."""
    if _using_explicit_standards(folder):
        base = standards_dir(folder)
        known = installed(base)
        if framework not in known:
            editions = [one for one in known if _edition_free(one) == _edition_free(framework)]
            if editions:
                raise CatalogError(f"{framework} is not an edition the kit has: it has {', '.join(editions)}. Cite the edition "
                                   f"the work is written to; another edition needs a kit that has it.")
            raise CatalogError(f"{framework} is not a framework the kit has. It has {', '.join(known)}: lookup.py frameworks "
                               f"lists them. {OTHER_STANDARDS}")
        return _catalog(str(base / f"{framework}.json"), framework)

    scan = _profile_scan()
    if framework in scan["standards"]:
        info = scan["standards"][framework]
        path = info["data_path"]
        text_default = info["meta"].get("text_on_pages", False) if info.get("origin") == "local" else None
        return _catalog_versioned(str(path), framework, path.stat().st_mtime_ns, text_default)

    repo_known = _repo_frameworks()
    if framework in repo_known:
        path = STANDARDS / f"{framework}.json"
        if path.is_file():
            return _catalog_versioned(str(path), framework, path.stat().st_mtime_ns, True)

    known = installed()
    editions = [one for one in known if _edition_free(one) == _edition_free(framework)]
    if editions:
        raise CatalogError(f"{framework} is not an edition the kit has: it has {', '.join(editions)}. Cite the edition "
                           f"the work is written to; another edition needs a kit that has it.")
    if known:
        raise CatalogError(f"{framework} is not a framework the kit has (standards:{framework} is not installed). "
                           f"It has {', '.join(known)}: lookup.py frameworks lists them. "
                           f"Run `python3 scripts/kit_data.py install standards:{framework}`, or use a [[standard]] table. "
                           f"{OTHER_STANDARDS}")
    raise CatalogError(f"{framework} is not installed (no standards frameworks are installed). "
                       f"Run `python3 scripts/kit_data.py install standards:{framework}`, or use a [[standard]] table. "
                       f"{OTHER_STANDARDS}")


@functools.lru_cache(maxsize=None)
def _catalog(path, framework):
    path = Path(path)
    if not path.is_file():
        raise CatalogError(f"The kit's catalog for {framework} is missing: {path.name} is not in {path.parent}. Reinstall "
                           f"the kit: what is cited from {framework} cannot be checked without it.")
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as error:
        raise CatalogError(f"The kit's catalog for {framework}, {path.name}, is not usable: {error}. Reinstall the kit.") from None
    wrong = catalog_problems(data, framework)
    if wrong:
        more = f" ({len(wrong) - 1} more like it)" if len(wrong) > 1 else ""
        raise CatalogError(f"The kit's catalog for {framework}, {path.name}, is not usable: {wrong[0]}{more} Reinstall the kit.")
    return Catalog(data)


def _lang_text(value):
    return isinstance(value, dict) and bool(value) and all(isinstance(text, str) and text for text in value.values())


def _text(value):
    return isinstance(value, str) and bool(value.strip())


# Each optional field of an entry, and what it has to be.
_ENTRY_TYPES = {
    "levels": lambda v: isinstance(v, list) and bool(v) and all(_text(one) for one in v),
    "course": _text, "domain": _text, "cluster": _text, "footnote": _text, "subchapter": _text, "adopted": _text,
    "courses": lambda v: isinstance(v, list) and all(_text(one) for one in v),
    "category": lambda v: _text(v) or (isinstance(v, list) and all(_text(one) for one in v)),
    "modeling": lambda v: isinstance(v, bool), "ca_addition": lambda v: isinstance(v, bool),
    "url": lambda v: isinstance(v, str) and v.startswith("https://"),
    "parent": _text, "translations": _lang_text,
}


def catalog_problems(data, framework=None):
    """What is wrong with a catalog, held to reference/standards/schema.json: a line for each, none when it is right."""
    if not isinstance(data, dict):
        return ["it is not a JSON object."]
    if data.get("schema_version") != CATALOG_VERSION:
        return [f"its schema_version is {data.get('schema_version')!r}, and this kit reads catalogs of schema_version "
                f"{CATALOG_VERSION}."]
    wrong = [f"it has {name}, which is not a field of a catalog." for name in data if name not in CATALOG_FIELDS]
    wrong += [f"it has no {name}." for name in CATALOG_REQUIRED if name not in data]
    if not re.fullmatch(r"[a-z0-9-]+(\.[a-z0-9-]+)+", str(data.get("id", ""))) or (framework and data.get("id") != framework):
        wrong.append(f"its id is {data.get('id')!r}, and the file is named for {framework}.")
    for name in ("name", "short_name", "edition"):
        if name in data and not _text(data[name]):
            wrong.append(f"its {name} is not a line of text.")
    if "jurisdiction" in data and not re.fullmatch(JURISDICTION, str(data["jurisdiction"])):
        wrong.append("its jurisdiction is not a code such as US, US-FL or GB-ENG: a country's two letters, then its parts.")
    headings = data.get("headings")
    if "headings" in data and not (isinstance(headings, dict) and "standards" in headings and set(headings) <= set(HEADING_FIELDS)
                                   and all(_lang_text(value) for value in headings.values())):
        wrong.append('its headings are {"standards": {"en": "..."}}, and "practices" too where it has practices.')
    source = data.get("source")
    if "source" in data and not (isinstance(source, dict) and set(source) <= set(SOURCE_FIELDS)
                                 and all(_text(source.get(name)) for name in SOURCE_REQUIRED)
                                 and re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(source.get("retrieved", "")))):
        wrong.append("its source needs document, url and retrieved (a date such as 2026-12-18), and has no other fields "
                     f"than {', '.join(SOURCE_FIELDS)}.")
    if "text_on_pages" in data and not isinstance(data["text_on_pages"], bool):
        wrong.append("its text_on_pages is true or false.")
    domains, clusters = data.get("domains"), data.get("clusters")
    if "domains" in data and not (isinstance(domains, list) and domains and all(
            isinstance(one, dict) and set(one) == set(DOMAIN_FIELDS) and all(_text(one[name]) for name in DOMAIN_FIELDS)
            for one in domains)):
        wrong.append('its domains are a list of {"code": "NSO", "name": "Number Sense and Operations"}.')
    if "clusters" in data and not (isinstance(clusters, list) and clusters and all(
            isinstance(one, dict) and set(one) <= set(CLUSTER_FIELDS) and all(_text(one.get(name)) for name in CLUSTER_REQUIRED)
            and all(_ENTRY_TYPES[name](one[name]) for name in ("levels", "course", "url") if name in one)
            and ("text" not in one or _text(one["text"])) for one in clusters)):
        wrong.append(f"its clusters are a list of objects with {', '.join(CLUSTER_REQUIRED)}, and optionally "
                     f"{', '.join(name for name in CLUSTER_FIELDS if name not in CLUSTER_REQUIRED)}.")
    entries = data.get("entries")
    if "entries" in data and not (isinstance(entries, list) and entries):
        return wrong + ["its entries are a list of one or more."]
    codes = set()
    normalized_codes = {}
    for number, entry in enumerate(entries or [], 1):
        if not isinstance(entry, dict):
            wrong.append(f"entry {number} is not an object.")
            continue
        who = f"entry {number} ({entry.get('code', 'no code')})"
        wrong += [f"{who} has {name}, which is not a field of an entry." for name in entry if name not in ENTRY_FIELDS]
        wrong += [f"{who} has no {name}." for name in ENTRY_REQUIRED if not _text(entry.get(name))]
        if entry.get("kind") not in KINDS:
            wrong.append(f"{who} has kind {entry.get('kind')!r}: it is one of {', '.join(KINDS)}.")
        wrong += [f"{who} has a {name} that is not what the schema says." for name, right in _ENTRY_TYPES.items()
                  if name in entry and not right(entry[name])]
        raw_code = entry.get("code")
        if raw_code in codes:
            wrong.append(f"{who} has the code of an entry before it.")
        elif isinstance(raw_code, str):
            norm = unicodedata.normalize("NFC", raw_code).casefold()
            if norm in normalized_codes:
                wrong.append(f"{who} collides under Unicode normalization or case-folding with {normalized_codes[norm]}.")
            else:
                normalized_codes[norm] = raw_code
        codes.add(raw_code)
    wrong += [f"entry {entry.get('code')} has parent {entry['parent']}, which is not a code in the catalog."
              for entry in entries or [] if isinstance(entry, dict) and "parent" in entry and entry["parent"] not in codes]
    return wrong


def format_version(table, whose, required=True):
    """The version of the format a pack, a plan or an items file is written in, read before anything else in it. A pack
    and a plan say it; an items file, which cites nothing, may leave it out (required=False). Returns (version, None), or
    (None, what is wrong): a file written for another version is not read any further, so that is the only thing said
    about it."""
    table = table if isinstance(table, dict) else {}
    if "format_version" not in table and not required:
        return FORMAT_VERSION, None
    version = table.get("format_version")
    if version is None:
        return None, (f"{whose} says first which version of the format it is written in: put format_version = "
                      f"{FORMAT_VERSION} at the top of the file, and cite its standards in [cite]. {_VERSION_ONE}")
    if isinstance(version, bool) or not isinstance(version, int) or version < 1:
        return None, (f"format_version is the version of the format {whose} is written in, a whole number: "
                      f"format_version = {FORMAT_VERSION}.")
    if version < FORMAT_VERSION:
        return None, (f"{whose} is written in format_version = {version}, which this kit no longer reads. Write "
                      f"format_version = {FORMAT_VERSION} at the top of the file. {_VERSION_ONE}")
    if version > FORMAT_VERSION:
        return None, (f"{whose} is written in format_version = {version}, and this kit reads format version "
                      f"{FORMAT_VERSION}. A newer kit reads it: update the kit.")
    return version, None


_VERSION_ONE = (f'Codes format version 1 listed in benchmarks and practices go in [cite], under the framework\'s id: '
                f'[cite] "{FLORIDA}" = ["MA.6.AR.1.1", "MA.K12.MTR.6.1"]. lookup.py frameworks lists the ids.')


def legacy_field(field, where=""):
    """What a file is told of a field format version 1 cited Florida's codes in, which is refused."""
    place = f"{where} " if where else ""
    return (f"{place}{field} is how format version 1 cited Florida's codes, and this kit no longer reads it: cite them "
            f'in [cite] instead, under "{FLORIDA}", as in [cite] "{FLORIDA}" = ["MA.6.AR.1.1"].')


def _codes_like(code, known):
    """Codes of the catalog's of the same form as one it does not have: those that begin as it does, longest start
    first, or else the closest in spelling."""
    longer = [one for one in known if one.startswith(code)]
    if longer:
        return longer[:6]
    starts = [match.end() for match in re.finditer(r"[.\-()§]", code)]
    for end in reversed(starts):
        alike = [one for one in known if one.startswith(code[:end])]
        if alike:
            return alike[:6]
    return difflib.get_close_matches(code, known, n=4, cutoff=0.6)


def unknown_code(code, book):
    like = _codes_like(code, list(book.by_code))
    return (f"{code} is not a code of {book.id}, {book.name}." + (f" Codes of that form: {', '.join(like)}." if like else "")
            + f" lookup.py benchmark WORDS --framework {book.id} finds a code by its words.")


def _said(whose, line):
    return f"{whose}: {line}" if whose else line


def read_cite(cite, whose="", folder=None):
    """A [cite] table, framework id = [codes]. Returns ({framework: [code, ...]}, what is wrong, a line for each)."""
    shape = (f'[cite] names each framework by its id and lists the codes cited from it: "{FLORIDA}" = ["MA.6.AR.1.1"]. '
             f"lookup.py frameworks lists the ids.")
    if not isinstance(cite, dict) or not cite:
        return {}, [_said(whose, shape)]
    out, wrong = {}, []
    for framework, codes in cite.items():
        if not (isinstance(codes, list) and codes and all(_text(code) for code in codes)):
            wrong.append(_said(whose, f'[cite] "{framework}" is a list of the codes cited from it, each in quotes. {shape}'))
            continue
        try:
            book = catalog(framework, folder)
        except CatalogError as error:
            wrong.append(_said(whose, str(error)))
            continue
        twice = sorted({code for code in codes if codes.count(code) > 1})
        if twice:
            wrong.append(_said(whose, f'[cite] "{framework}" lists {", ".join(twice)} more than once.'))
        wrong += [_said(whose, unknown_code(code, book)) for code in codes if code not in book.by_code]
        known = [code for code in dict.fromkeys(codes) if code in book.by_code]
        if known:
            out[framework] = known
    return out, wrong


def citations(table, folder=None):
    """What a pack or a plan cites from the catalogs, in [cite]. Returns ({framework: [code, ...]}, what is wrong)."""
    if not isinstance(table, dict) or "cite" not in table:
        return {}, []
    return read_cite(table["cite"], "", folder)


def resolve(cite, folder=None):
    """Each cited code's catalog record, grouped by framework in the order the kit lists its frameworks, each group
    with its codes in the order they are cited: [(catalog, [entry, ...])]."""
    if not cite:
        return []
    order = installed(folder)
    return [(catalog(framework, folder), [catalog(framework, folder).by_code[code] for code in cite[framework]])
            for framework in sorted(cite, key=order.index)]


def cites_practices(cite, folder=None):
    return any(entry["kind"] == "practice" for _, entries in resolve(cite, folder) for entry in entries)


def grade_levels(grade):
    """The levels a grade stands for, as catalogs write them: K for kindergarten (also 0), PK, 1 to 12, and high school
    as one band, HS or 912 as Florida's codes write it, which is levels 9 to 12."""
    text = str(grade).strip().upper()
    return {"K"} if text in ("K", "0") else {"9", "10", "11", "12"} if text in ("HS", "912") else {text}


def level_name(levels):
    names = {"K": "kindergarten", "PK": "pre-K"}
    if set(levels) == {"9", "10", "11", "12"}:
        return "high school"
    if len(levels) == 1:
        return names.get(levels[0], f"grade {levels[0]}")
    return "levels " + ", ".join(levels)


def grade_and_citations(grade, cite, what, folder=None):
    """grade is the grade of the content, and a catalog says which levels each of its standards is for. Where none of
    the standards and access points cited is for the grade, one of the two is wrong: a grade 3 sheet that cites a high
    school standard. Standards of two grades may stand together, as a skill and the one it builds on do; practices do
    not count, and neither does a standard whose framework gives it no levels, as a high school course's."""
    if grade is None:
        return None
    leveled = [(book, entry) for book, entries in resolve(cite, folder) for entry in entries
               if entry["kind"] in CONTENT and entry.get("levels")]
    if not leveled or any(grade_levels(grade) & set(entry["levels"]) for _, entry in leveled):
        return None
    mine = level_name(sorted(grade_levels(grade), key=lambda level: (len(level), level)))
    named = ", ".join(f"{entry['code']} is {level_name(entry['levels'])}" + ("" if book.id == FLORIDA else f" ({book.id})")
                      for book, entry in leveled)
    return (f"grade = {grade!r} is the grade of the content, and none of {what}'s standards is a {mine} standard: {named}. "
            f"Cite the standards the content meets, or state the grade they are from.")


def _level_rank(level):
    return -1 if level == "PK" else 0 if level == "K" else int(level) if level.isdigit() else 99


def band(entry):
    """The level or course an entry is of, as one key: its level (K, 6), its band of levels (9-12), its course, or
    its course and level together."""
    levels = entry.get("levels") or []
    run = "-".join((levels[0], levels[-1])) if len(levels) > 1 else levels[0] if levels else ""
    return f"{entry['course']}: {run}" if entry.get("course") and run else entry.get("course") or run


def band_label(key):
    """Compact band label shared across the map and audit: formats numeric/level ranges like 9-12 as
    9–12, preserves hyphenated course names like Pre-Calculus, and labels an empty band as 'Standards'."""
    if not key:
        return "Standards"
    if ": " in key:
        course, run = key.rsplit(": ", 1)
        return f"{course}: {band_label(run)}"
    low, sep, high = key.partition("-")
    if sep and _level_rank(low) < 99 and _level_rank(high) < 99:
        return f"{low}–{high}"
    return key


def band_name(key):
    """A band's name, in words: pre-K, kindergarten, grade 6, high school (9-12), grades 7 to 12, or the course's."""
    if not key:
        return "standards"
    if ": " in key:
        course, run = key.rsplit(": ", 1)
        return f"{course}, {band_name(run)}"
    low, sep, high = key.partition("-")
    if sep and _level_rank(low) < 99 and _level_rank(high) < 99:
        return "high school" if (low, high) == ("9", "12") else f"grades {low} to {high}"
    return {"PK": "pre-K", "K": "kindergarten"}.get(key, f"grade {key}" if key.isdigit() else key)


def outline(book):
    """A catalog's standards laid out as the map and the audit read them: (bands, domains,
    clusters, rows). bands: each level or course a standard is of, {key: name}, levels first in their order, then
    courses as the catalog gives them; a single level before a band of them. domains: {code: name}, the catalog's own codes in its order where it lists them,
    else D1, D2 in the order they come. clusters: {code: {name, band, domain, text, url}}, the catalog's own where it
    lists them, else C1, C2. rows: each standard, {code, text, band, domain, cluster, url, page}, in the catalog's order;
    page is its page in its document, where its link gives one."""
    standards = [entry for entry in book.entries if entry["kind"] == "standard"]
    keys = list(dict.fromkeys(band(entry) for entry in standards))
    leveled = sorted(
        (key for key in keys if key and ": " not in key and all(_level_rank(part) < 99 for part in key.split("-", 1))),
        key=lambda key: ("-" in key, _level_rank(key.split("-", 1)[0]), _level_rank(key.split("-", 1)[-1])),
    )
    bands = {key: band_name(key) for key in leveled + [key for key in keys if key not in leveled]}
    named = {one["name"]: one["code"] for one in book.data.get("domains", [])}
    used_domains, next_domain = set(named.values()), 1
    for entry in standards:
        if entry.get("domain") and entry["domain"] not in named:
            while f"D{next_domain}" in used_domains:
                next_domain += 1
            code = f"D{next_domain}"
            named[entry["domain"]] = code
            used_domains.add(code)
    domains = {code: name for name, code in named.items()}
    used_clusters, next_cluster = set(book.clusters_by_code), 1
    clusters, rows = {}, []
    for entry in standards:
        own = book.cluster(entry)
        code = own["code"] if own else next((key for key, one in clusters.items() if one["at"] == _placed_in(entry)), None)
        if code is None:
            while f"C{next_cluster}" in used_clusters:
                next_cluster += 1
            code = f"C{next_cluster}"
            used_clusters.add(code)
        if code not in clusters:
            clusters[code] = {"name": (own or {}).get("name") or entry.get("cluster") or entry.get("domain") or bands[band(entry)] or entry["code"],
                              "band": band(entry), "domain": named.get(entry.get("domain"), ""),
                              "text": (own or {}).get("text", ""), "url": (own or {}).get("url", ""), "at": _placed_in(entry)}
        page = re.search(r"#page=(\d+)$", entry.get("url", ""))
        rows.append({"code": entry["code"], "text": entry["text"], "band": band(entry), "domain": named.get(entry.get("domain"), ""),
                     "cluster": code, "url": book.link(entry), "page": int(page.group(1)) if page else None})
    for one in clusters.values():
        del one["at"]
    return bands, domains, clusters, rows


def heading(book, part, lang, words=None):
    """What a page heads a framework's standards or practices with in a language: the catalog's heading, or the pack's
    own word for it, or the kit's."""
    own = ((words or {}).get(lang) or {}).get(HEADING_WORDS[part])
    return book.heading(part, lang) or own or FALLBACK_HEADINGS[part].get(lang) or book.heading(part, "en") or FALLBACK_HEADINGS[part]["en"]


def kit_version():
    """The kit's version, as its plugin.json gives it: beside the scripts in the plugin, or in the repository."""
    here = Path(__file__).resolve().parent.parent
    for path in (here / ".claude-plugin" / "plugin.json", here / "plugins" / "teacher-kit" / ".claude-plugin" / "plugin.json"):
        if path.is_file():
            try:
                return str(json.loads(path.read_text(encoding="utf-8")).get("version", ""))
            except (OSError, ValueError):
                return ""
    return ""


def snapshot(cite, langs, words=None, chapters=None, folder=None):
    """What a page prints of the citations, resolved once and carried in the page, so it needs no catalog: grouped by
    framework, each framework's heading in each language, and each code with its kind, its link, its levels and its
    summary in each language where its catalog lets a page print it. chapters: each chapter's citations, by its id,
    for a book."""
    def codes(book, entries):
        out = []
        for entry in entries:
            record = {"code": entry["code"], "kind": entry["kind"], "link": book.link(entry)}
            if entry.get("levels"):
                record["levels"] = entry["levels"]
            # A catalog's text is in English; its translations, where it has them, in other languages.
            summary = {**({"en": entry["text"]} if book.text_on_pages else {}), **(entry.get("translations") or {})}
            summary = {lang: text for lang, text in summary.items() if lang in langs}
            if summary:
                record["summary"] = summary
            out.append(record)
        return out
    groups = []
    for book, entries in resolve(cite, folder):
        group = {"framework": book.id}
        for part, kinds in (("standards", CONTENT), ("practices", ("practice",))):
            mine = [entry for entry in entries if entry["kind"] in kinds]
            if mine:
                group[part] = {"heading": {lang: heading(book, part, lang, words) for lang in langs}, "codes": codes(book, mine)}
        groups.append(group)
    out = {"format_version": FORMAT_VERSION, "kit": kit_version(), "groups": groups}
    if chapters:
        out["chapters"] = {cid: [dict(code, framework=book.id) for book, entries in resolve(cited, folder) for code in codes(book, entries)]
                           for cid, cited in chapters.items()}
    return out


def _words(text):
    return re.findall(r"[a-z0-9]+", text.casefold())


def _strength(words, wanted):
    """2 when the word itself or its plural is there, 1 when a longer word starts with it, 0 otherwise.

    So "fraction" finds "fractions", "ratio" finds "ratios" ahead of "rational", and never finds "operations".
    """
    if any(word in (wanted, wanted + "s", wanted + "es") for word in words):
        return 2
    return 1 if any(word.startswith(wanted) for word in words) else 0


def _rank(query, entries, name_of, rest_of):
    """Entries that have every word come first. If none has them all, any word will do. A word in the name counts double."""
    wanted = _words(query)
    scored = []
    for position, entry in enumerate(entries):
        name, rest = _words(name_of(entry)), _words(rest_of(entry))
        in_name = [_strength(name, word) for word in wanted]
        in_rest = [_strength(rest, word) for word in wanted]
        found = sum(1 for first, second in zip(in_name, in_rest) if first or second)
        if found:
            scored.append((found, 2 * sum(in_name) + sum(in_rest), -position, entry))
    if any(found == len(wanted) for found, *_ in scored):
        scored = [item for item in scored if item[0] == len(wanted)]
    scored.sort(key=lambda item: item[:3], reverse=True)
    return [entry for *_, entry in scored]


def find_topics(query, topics, limit=5):
    return _rank(query, topics, lambda topic: topic["name"], lambda topic: topic["description"] + " " + topic["domain"])[:limit]


PRE_K = "PK"


def grade_of(text):
    """A grade as the reference numbers it: K is 0, grades 1 to 8 are themselves, and 912 is high school. PK, the
    year before kindergarten, has standards of its own and stays PK."""
    text = str(text).strip().upper()
    if text == PRE_K:
        return PRE_K
    if text == "K":
        return 0
    if text.isdigit() and (int(text) <= 8 or int(text) == 912):
        return int(text)
    raise argparse.ArgumentTypeError(f"{text!r} is not a grade. Use PK, K, 1 to 8, or 912 for high school.")


def _fits(entry, grade):
    """Whether an entry is of a grade, as grade_of reads it. High school (912) keeps a course's standards too, which
    have no grade, and a practice of no level and no course is of every grade."""
    if grade is None or (entry["kind"] == "practice" and not entry.get("levels") and not entry.get("course")):
        return True
    return bool(grade_levels(grade) & set(entry.get("levels") or [])) or (grade == 912 and not entry.get("levels") and bool(entry.get("course")))


def find_in_catalog(query, book, grade=None, limit=12):
    """A framework's standards and access points that match the words, or whose code starts with them. grade: keep
    those of one grade, as grade_of reads it."""
    entries = [entry for entry in book.entries if entry["kind"] in CONTENT and _fits(entry, grade)]
    asked = query.strip().upper()
    if any(entry["code"].upper().startswith(asked) for entry in entries):
        return [entry for entry in entries if entry["code"].upper().startswith(asked)][:limit]
    return _rank(query, entries, lambda entry: entry["text"],
                 lambda entry: " ".join(str(entry.get(name, "")) for name in ("code", "domain", "cluster", "course")))[:limit]


def find_practices(query, book, grade=None):
    """A framework's practices whose words hold every word asked, beside the words a teacher may look one up by, or
    every practice for practice and practices, or those whose code starts with the words."""
    practices = [entry for entry in book.entries if entry["kind"] == "practice" and _fits(entry, grade)]
    asked = query.strip().upper()
    if asked in ("PRACTICE", "PRACTICES"):
        return practices
    if any(entry["code"].upper().startswith(asked) for entry in practices):
        return [entry for entry in practices if entry["code"].upper().startswith(asked)]
    wanted = [word for word in _words(query) if word not in _LITTLE]
    if not wanted:
        return []
    words = lambda entry: _words(" ".join((entry["text"], entry.get("domain", ""), PRACTICE_WORDS.get(entry["code"], ""),
                                           "mtr" if entry["code"].startswith("MA.K12.MTR.") else "")))
    return [entry for entry in practices if all(_strength(words(entry), word) for word in wanted)]


def cite_line(framework, code="CODE"):
    """How a format version 2 file cites a code, on one line of TOML."""
    return f'cite = {{ "{framework}" = ["{code}"] }}'


def _find_code(raw_code, framework=None):
    """Resolve a standard code across one framework or every installed framework, preserving its canonical casing."""
    books = [catalog(framework)] if framework else [catalog(fw) for fw in installed()]
    norm = unicodedata.normalize("NFC", raw_code).casefold()
    found = []
    for book in books:
        if raw_code in book.by_code:
            found.append((book, book.by_code[raw_code]))
            continue
        for code, entry in book.by_code.items():
            if unicodedata.normalize("NFC", code).casefold() == norm:
                found.append((book, entry))
                break
    return found


def _frameworks_data():
    """Structured metadata for every installed framework."""
    rows = []
    for framework in installed():
        book = catalog(framework)
        rows.append({
            "id": framework,
            "name": book.name,
            "short_name": book.data["short_name"],
            "jurisdiction": book.data["jurisdiction"],
            "edition": book.data["edition"],
            "text_on_pages": book.text_on_pages,
            "counts": {kind: sum(entry["kind"] == kind for entry in book.entries) for kind in KINDS},
            "has_links": _has_alignment(framework) or _has_prerequisites(framework),
            "source": {"document": book.data["source"]["document"], "url": book.data["source"]["url"]},
        })
    return {"json_version": JSON_VERSION, "command": "frameworks", "pack_format_version": FORMAT_VERSION, "frameworks": rows}


def _print_frameworks():
    known = installed()
    if not known:
        print("None installed. Run `python3 scripts/kit_data.py list` to see available packs, "
              "`kit_data.py install --framework ID` to install one, or paste standards in `[[standard]]`.")
        return
    for framework in known:
        book = catalog(framework)
        kinds = {kind: sum(entry["kind"] == kind for entry in book.entries) for kind in KINDS}
        counted = ", ".join(f"{number} {kind.replace('_', ' ')}{'s' if number != 1 else ''}" for kind, number in kinds.items() if number)
        print(f"{framework}  {book.name} ({counted})")
    example_fw = FLORIDA if FLORIDA in known else known[0]
    example_code = "MA.6.AR.1.1" if example_fw == FLORIDA else catalog(example_fw).entries[0]["code"]
    print(f"A file cites from these by id, with format_version = {FORMAT_VERSION}: {cite_line(example_fw, example_code)}, or the "
          f"same in a [cite] table. lookup.py benchmark WORDS --framework ID finds a code. A standard from anywhere else "
          f"goes in a [[standard]] table, with its wording.")


def _page(entry):
    """Where an entry's own wording is, in short: its page in its document, or its link."""
    page = re.search(r"#page=(\d+)$", entry.get("url", ""))
    return f"page {page.group(1)}" if page else entry.get("url", "")


def _catalog_data(query, framework, grade, limit):
    """Structured search results for a framework catalog."""
    book = catalog(framework)
    cap = limit or 12
    found = find_in_catalog(query, book, grade, cap)
    points = {}
    for entry in book.entries:
        if entry["kind"] == "access_point" and entry.get("parent"):
            points.setdefault(entry["parent"], []).append(entry)
    matches = []
    for entry in found:
        item = {
            "code": entry["code"],
            "kind": entry["kind"],
            "text": entry["text"],
            "link": book.link(entry),
            "where": lookup_where(entry),
        }
        for field in ("levels", "course", "domain", "cluster"):
            if field in entry:
                item[field] = entry[field]
        item["access_points"] = [
            {"code": point["code"], "text": point["text"], "link": book.link(point), "page": _page(point)}
            for point in points.get(entry["code"], [])
        ]
        parent = book.by_code.get(entry.get("parent"))
        if entry["kind"] == "access_point" and parent:
            item["parent"] = parent["code"]
            item["parent_text"] = parent["text"]
        matches.append(item)
    practice_items = []
    for entry in find_practices(query, book, grade)[:cap]:
        item = {
            "code": entry["code"],
            "kind": entry["kind"],
            "text": entry["text"],
            "link": book.link(entry),
            "where": lookup_where(entry),
        }
        for field in ("levels", "course", "domain"):
            if field in entry:
                item[field] = entry[field]
        practice_items.append(item)
    return {
        "json_version": JSON_VERSION,
        "command": "benchmark",
        "pack_format_version": FORMAT_VERSION,
        "query": query,
        "framework": framework,
        "framework_name": book.name,
        "grade": None if grade is None else ("K" if grade == 0 else str(grade)),
        "text_on_pages": book.text_on_pages,
        "source": {"document": book.data["source"]["document"], "url": book.data["source"]["url"]},
        "matches": matches,
        "practices": practice_items,
    }


def _print_catalog(query, framework, grade, limit):
    """Print what a framework has for the words: its standards and access points, each standard's access points, and
    its practices. Returns what was found."""
    book = catalog(framework)
    found = find_in_catalog(query, book, grade, limit or 12)
    # What is printed here is for whoever writes the file, so it is the catalog's text whether or not a page may print it.
    shown = lambda entry: entry["text"]
    points = {}
    for entry in book.entries:
        if entry["kind"] == "access_point" and entry.get("parent"):
            points.setdefault(entry["parent"], []).append(entry)
    for entry in found:
        parent = book.by_code.get(entry.get("parent"))
        if entry["kind"] == "access_point" and parent:
            print(f"{entry['code']}  an access point of {parent['code']}, which is: {shown(parent)}  (the access point's "
                  f"wording: {book.link(entry)})")
            continue
        where = lookup_where(entry)
        print(f"{entry['code']}  {shown(entry)}" + (f"  ({where})" if where else ""))
        if points.get(entry["code"]):
            print("  Access points: " + ", ".join(f"{point['code']} ({_page(point)})" for point in points[entry["code"]]))
    if any(entry["kind"] == "access_point" or points.get(entry["code"]) for entry in found):
        print("An access point is for students taught on alternate standards, and is cited as a standard is. Its own "
              "wording is at the page given.")
    practices = find_practices(query, book, grade)
    if practices:
        heading = book.heading("practices", "en") or "Practices"
        print(f"{heading}, which a file cites beside a standard, never alone:")
        for entry in practices[:limit or 12]:
            print(f"{entry['code']}  {shown(entry)}" + (f"  ({book.link(entry)})" if book.text_on_pages and entry.get("url") else ""))
    found = found + practices
    if found:
        print(f"From {book.data['source']['document']} ({book.data['source']['url']}). A format_version = {FORMAT_VERSION} "
              f"file cites one as {cite_line(framework, found[0]['code'])}.")
    return found


def lookup_where(entry):
    """Where an entry sits in its framework, in short: its grade or course, and its domain and cluster."""
    said = [level_name(entry["levels"])] if entry.get("levels") else [entry["course"]] if entry.get("course") else []
    said += [entry[name] for name in ("domain", "cluster") if entry.get(name)]
    return ", ".join(said)


def _print_topic(topic):
    print(f"{topic['id']}  {topic['name']}  (ages {topic['ages'][0]} to {topic['ages'][1]}, {topic['domain']})")
    print(f"  What it is: {topic['description']}")
    for line in topic["evidence"]:
        print(f"  Shows they have it: {line}")
    if topic["needs"]:
        print("  Builds on: " + "; ".join(f"{need['name']} [{need['id']}, {need['strength']}]" for need in topic["needs"]))
    print("  Common mistakes:" + ("" if topic["mistakes"] else " none recorded"))
    for mistake in topic["mistakes"]:
        print(f"   - {mistake['pattern']}")
        if mistake.get("shows_as"):
            print(f"     Shows up as: {mistake['shows_as']}")
        if mistake.get("next_move"):
            print(f"     A next move: {mistake['next_move']}")
    print()


def _error_print(message, as_json):
    print(message, file=sys.stderr if as_json else sys.stdout)


def _links_command(raw_code, framework, as_json):
    known = installed()
    if not known and not framework:
        _error_print("No standards packs are installed. Run `python3 scripts/kit_data.py install --framework ID`, "
                     "or paste the standard in `[[standard]]`.", as_json)
        return 1
    try:
        matches = _find_code(raw_code, framework)
    except CatalogError as error:
        _error_print(error, as_json)
        return 1
    if not matches:
        message = (unknown_code(raw_code, catalog(framework)) if framework
                   else f"{raw_code} is not a code in any framework the kit has. lookup.py benchmark WORDS finds a code by its words.")
        _error_print(message, as_json)
        return 1
    linked = next(((book, entry) for book, entry in matches if _has_prerequisites(book.id) or _has_alignment(book.id)), None)
    if linked and _has_prerequisites(linked[0].id):
        book, entry = linked
        code = entry["code"]
        early = load_prerequisites(book.id)
        texts = book.by_code
        if as_json:
            payload = {
                "json_version": JSON_VERSION,
                "command": "links",
                "code": code,
                "framework": book.id,
                "framework_name": book.name,
                "has_links": True,
                "before": [
                    {"code": link["from"], "text": texts[link["from"]]["text"], "link": book.link(texts[link["from"]]),
                     "strength": link["strength"], "why": link["why"], "basis": link["basis"]}
                    for link in early["links"] if link["to"] == code
                ],
                "after": [
                    {"code": link["to"], "text": texts[link["to"]]["text"], "link": book.link(texts[link["to"]]),
                     "strength": link["strength"], "why": link["why"], "basis": link["basis"]}
                    for link in early["links"] if link["from"] == code
                ],
                "source": early["source"],
            }
            print(json.dumps(payload, indent=2, ensure_ascii=False))
            return 0
        for heading, mine, other in (("Builds on:", "to", "from"), ("Leads to:", "from", "to")):
            found = [link for link in early["links"] if link[mine] == code]
            if found:
                print(heading)
            for link in found:
                print(f"  {link[other]}  {texts[link[other]]['text']}")
                print(f"      {'Needed first' if link['strength'] == 'hard' else 'Helps'}: {link['why']}")
        print(f"{early['source']['name']}. {early['source']['note']}")
        return 0
    if linked and _has_alignment(linked[0].id):
        book, entry = linked
        code = entry["code"]
        raw_alignment = _alignment_file(framework=book.id)
        alignment = raw_alignment.get("benchmarks", {})
        source = raw_alignment.get("source", {})
        own_before, other_before, own_after, other_after = _split_links(code, alignment, book)
        if as_json:
            item = lambda b, who: {
                "code": b["code"],
                "text": b["text"],
                "link": book.link(b) if b["code"] in book.by_code else "",
                "listed_by": who,
            }
            payload = {
                "json_version": JSON_VERSION,
                "command": "links",
                "code": code,
                "framework": book.id,
                "framework_name": book.name,
                "has_links": True,
                "before": [item(b, "own") for b in own_before] + [item(b, "other") for b in other_before],
                "after": [item(b, "own") for b in own_after] + [item(b, "other") for b in other_after],
                "source": source,
            }
            if entry["kind"] == "access_point" and entry.get("parent"):
                payload["parent"] = entry["parent"]
            print(json.dumps(payload, indent=2, ensure_ascii=False))
            return 0
        if not (own_before or other_before or own_after or other_after):
            if entry["kind"] == "access_point" and entry.get("parent"):
                print(f"Florida's guides list no benchmarks before or after {code} (an access point of {entry['parent']}; run links on {entry['parent']} for its benchmark links).")
            else:
                print(f"Florida's guides list no benchmarks before or after {code}.")
        for heading, own_list, other_list in (("Builds on:", own_before, other_before), ("Leads to:", own_after, other_after)):
            if own_list or other_list:
                print(heading)
                for benchmark in own_list:
                    print(f"  {benchmark['code']}  {benchmark['text']}".rstrip())
                if other_list:
                    print("  Listed only in the other benchmark's guide:")
                    for benchmark in other_list:
                        print(f"  {benchmark['code']}  {benchmark['text']}".rstrip())
        print("From Florida's B.E.S.T. instructional guides (B1G-M). Florida says these lists are not complete.")
        return 0
    linked_frameworks = _frameworks_with_links()
    links_note = (f"Links are available for {' and '.join(linked_frameworks)}." if linked_frameworks
                  else "No alignment or prerequisites link pack is installed.")
    if len(matches) == 1:
        book, entry = matches[0]
        message = f"The kit has no links between standards for {book.id} ({book.name}). {links_note}"
        payload = {
            "json_version": JSON_VERSION,
            "command": "links",
            "code": entry["code"],
            "framework": book.id,
            "framework_name": book.name,
            "frameworks": [book.id],
            "has_links": False,
            "before": [],
            "after": [],
            "message": message,
        }
    else:
        ids = [book.id for book, _ in matches]
        code = matches[0][1]["code"]
        message = f"{code} is in {' and '.join(ids)}; the kit has no links between standards for those frameworks. {links_note}"
        payload = {
            "json_version": JSON_VERSION,
            "command": "links",
            "code": code,
            "framework": None,
            "framework_name": None,
            "frameworks": ids,
            "has_links": False,
            "before": [],
            "after": [],
            "message": message,
        }
    if as_json:
        print(json.dumps(payload, indent=2, ensure_ascii=False))
    else:
        print(message)
    return 0


def _pick_benchmark_framework(options):
    if options.framework:
        return options.framework, None
    known = installed()
    if not known:
        return None, (f"No standards packs are installed. Run `python3 scripts/kit_data.py install --framework ID`, "
                      f"or paste the standard in `[[standard]]`.")
    if len(known) == 1:
        return known[0], None
    if options.grade == PRE_K and EARLY in known:
        return EARLY, None
    active = kit_data.active_framework()
    if active and active in known:
        return active, None
    if FLORIDA in known:
        return FLORIDA, None
    return None, f"Specify --framework ID (installed: {', '.join(known)})."


def main(arguments):
    parser = argparse.ArgumentParser(description="Find a topic or a standard in the reference.")
    parser.add_argument("kind", choices=("topic", "benchmark", "links", "frameworks"))
    parser.add_argument("words", nargs="*")
    parser.add_argument("--grade", type=grade_of, help="benchmarks only: keep one grade: PK, K, 1 to 8, or 912 for high school")
    parser.add_argument("--framework", help=f"benchmark and links: the framework to use, by its id (lookup.py frameworks "
                                            f"lists them): for benchmark, active or sole installed framework when set")
    parser.add_argument("--limit", type=int)
    parser.add_argument("--profile", help="data profile directory (default: KIT_PROFILE or ~/.teacher-kit)")
    parser.add_argument("--json", action="store_true", dest="as_json", help="print structured JSON to stdout instead of text")
    options = parser.parse_args(arguments)
    if options.profile:
        os.environ["KIT_PROFILE"] = options.profile
    if not _using_explicit_standards():
        for path, err in _profile_scan()["broken"]:
            print(f"Warning: skipped broken data pack {path}: {err}", file=sys.stderr)
    query = " ".join(options.words)
    if options.kind == "frameworks":
        if options.as_json:
            print(json.dumps(_frameworks_data(), indent=2, ensure_ascii=False))
        else:
            _print_frameworks()
        return 0
    if not options.words:
        parser.error(f"{options.kind} needs words to look for")
    if options.kind == "topic":
        if not topics_available():
            _error_print("topics:marble is not installed (no topics pack found). Run `python3 scripts/kit_data.py install --from PATH` for a local topics pack.", options.as_json)
            return 1
        found = find_topics(query, load_topics(), options.limit or 3)
        if options.as_json:
            source, licence = _topic_attribution()
            payload = {"json_version": JSON_VERSION, "command": "topic", "query": query, "source": source,
                       "licence": licence, "topics": found}
            print(json.dumps(payload, indent=2, ensure_ascii=False))
            return 0
        for topic in found:
            _print_topic(topic)
    elif options.kind == "links":
        return _links_command(query.strip(), options.framework, options.as_json)
    else:
        framework, pick_error = _pick_benchmark_framework(options)
        if pick_error:
            _error_print(pick_error, options.as_json)
            return 1
        try:
            if options.as_json:
                print(json.dumps(_catalog_data(query, framework, options.grade, options.limit), indent=2, ensure_ascii=False))
                return 0
            found = _print_catalog(query, framework, options.grade, options.limit)
        except CatalogError as error:
            _error_print(error, options.as_json)
            return 1
        if not found:
            print(f"Nothing found for {query!r} in {framework}. Try fewer or different words.")
        return 0
    if not found:
        print(f"Nothing found for {query!r}. Try fewer or different words.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
