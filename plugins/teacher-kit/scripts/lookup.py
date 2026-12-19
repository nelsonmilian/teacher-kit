"""Find a topic or a benchmark in the reference by a few words.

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

A topic comes with what it builds on and the mistakes children commonly make with it.
Grade PK finds Florida's standards for four-year-olds, which a pack or a plan cites in a [[standard]] table.
A benchmark search also finds Florida's thinking and reasoning practices (MA.K12.MTR), which a pack or a plan cites in
practices, and gives each benchmark's Access Points, for students taught on Florida's alternate standards: a code with
.AP in it finds those. A pack or a plan cites an access point in benchmarks.
links gives the benchmarks Florida's instructional guides list before and after a benchmark.
frameworks lists the standards frameworks the kit has, by the id a file cites them under in [cite], and --framework
searches one of them: Florida's B.E.S.T. when it is not given.
Ages are the usual ages for the topic: kindergarten is about ages 5 to 6, grade 3 about 8 to 9, grade 8 about 13 to 14.
"""
from __future__ import annotations

import argparse
import difflib
import functools
import json
import re
import sys
from pathlib import Path

REFERENCE = Path(__file__).resolve().parent.parent / "reference"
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


def load_topics(folder=REFERENCE):
    topics = []
    for path in sorted((Path(folder) / "topics").glob("*.json")):
        topics += json.loads(path.read_text(encoding="utf-8"))
    return topics


def load_benchmarks(folder=REFERENCE):
    return json.loads((Path(folder) / "best-math.json").read_text(encoding="utf-8"))


def load_early(folder=REFERENCE):
    """Florida's Mathematical Thinking standards for four-year-olds, with where they come from."""
    return json.loads((Path(folder) / "early-learning-math.json").read_text(encoding="utf-8"))


# Florida's Mathematical Thinking and Reasoning standards, in this project's own words. Florida expects them in every lesson.
PRACTICES = {
    "MA.K12.MTR.1.1": ("Take part in effortful learning, alone and with others.", "Participar en un aprendizaje exigente, solo y con otros."),
    "MA.K12.MTR.2.1": ("Show understanding by representing a problem in more than one way.", "Mostrar comprensión representando un problema de más de una manera."),
    "MA.K12.MTR.3.1": ("Complete tasks with fluency.", "Completar tareas con fluidez."),
    "MA.K12.MTR.4.1": ("Discuss and reflect on their own and others' mathematical thinking.", "Discutir y reflexionar sobre el razonamiento matemático propio y ajeno."),
    "MA.K12.MTR.5.1": ("Use patterns and structure to understand and connect ideas.", "Usar patrones y estructura para entender y conectar ideas."),
    "MA.K12.MTR.6.1": ("Check whether a solution is reasonable.", "Comprobar si una solución es razonable."),
    "MA.K12.MTR.7.1": ("Apply mathematics to real-world settings.", "Aplicar las matemáticas a situaciones reales."),
}
# Words a teacher may look a practice up by, beside its own.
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


def load_access(folder=REFERENCE):
    """Florida's Access Points, each with the benchmark it is the access point of and its page in Florida's document,
    and the page of each thinking and reasoning practice in the standards document. None where the file is not there."""
    path = Path(folder) / "best-access.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None


def florida_codes(folder=REFERENCE):
    """Every Florida code a pack or a plan may cite in benchmarks, by its code, with its grade and what it says in short:
    the B.E.S.T. benchmarks, and their Access Points, which Florida writes for students taught on its alternate
    standards. An access point has its benchmark's grade, says which benchmark it is for, and has its own page and
    document, where its wording is. None where best-math.json is not there."""
    path = Path(folder) / "best-math.json"
    if not path.exists():
        return None
    records = {benchmark["code"]: benchmark for benchmark in json.loads(path.read_text(encoding="utf-8"))["benchmarks"]}
    access = load_access(folder) or {}
    for code, point in access.get("access_points", {}).items():
        parent = records.get(point["benchmark"])
        if parent:
            records[code] = {"code": code, "grade": parent["grade"], "strand": parent["strand"], "standard": parent["standard"],
                             "benchmark": parent["code"], "page": point["page"], "pdf": access["source"]["access_points"],
                             "summary": f"An access point of {parent['code']}, for students taught on Florida's alternate "
                                        f"standards. {parent['code']} is: {parent['summary']} The access point's own wording "
                                        f"is on page {point['page']} of Florida's Access Points."}
    return records


def find_practices(query):
    """Florida's thinking and reasoning practices whose words hold every word asked, or all seven for MTR, practices or
    the start of their codes."""
    asked = query.strip().upper()
    if asked in ("MTR", "PRACTICE", "PRACTICES") or asked.startswith("MA.K12"):
        return [code for code in PRACTICES if code.startswith(asked) or not asked.startswith("MA.")]
    wanted = [word for word in _words(query) if word not in _LITTLE]
    if not wanted:
        return []
    return [code for code in PRACTICES
            if all(_strength(_words(PRACTICES[code][0] + " " + PRACTICE_WORDS[code]), word) for word in wanted)]


def load_alignment(folder=REFERENCE):
    path = Path(folder) / "best-alignment.json"
    return json.loads(path.read_text(encoding="utf-8"))["benchmarks"] if path.exists() else {}


def links(code, alignment, benchmarks):
    """What a benchmark builds on and what it leads to, as Florida's guides list them: (before, after)."""
    known = {benchmark["code"]: benchmark for benchmark in benchmarks}
    lists = alignment.get(code, {"previous": [], "next": []})
    named = lambda codes: [known.get(c, {"code": c, "summary": ""}) for c in codes]
    return named(lists["previous"]), named(lists["next"])


def grade_name(grade):
    return "kindergarten" if grade == 0 else "high school" if grade == 912 else f"grade {grade}"


def grade_and_benchmarks(grade, codes, benchmarks, what):
    """grade is the grade of the content, and a Florida benchmark is of one grade. Where none of the benchmarks cited
    is of the grade stated, one of the two is wrong: a grade 3 sheet that cites a high school benchmark. Benchmarks
    of two grades may stand together, as a skill and the one it builds on do. benchmarks: each code's record."""
    if grade is None or str(grade).strip().upper() == "PK" or not codes or any(code not in benchmarks for code in codes):
        return None
    mine = 0 if str(grade).strip().upper() in ("K", "0") else grade
    theirs = [benchmarks[code]["grade"] for code in codes]
    if any(str(one) == str(mine) for one in theirs):
        return None
    cited = ", ".join(f"{code} is {grade_name(benchmarks[code]['grade'])}" for code in codes)
    return (f"grade = {grade!r} is the grade of the content, and none of {what}'s benchmarks is a {grade_name(mine)} "
            f"benchmark: {cited}. Cite the benchmarks the content meets, or state the grade they are from.")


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
# The versions of the content format the kit reads. 1 is the first, with Florida's codes in benchmarks and practices;
# 2 adds [cite], and reads benchmarks, practices and math.benchmark with a warning until version 3 takes them out.
FORMAT_VERSIONS = (1, 2)
CATALOG_VERSION = 1
KINDS = ("standard", "access_point", "practice")
CONTENT = ("standard", "access_point")
# reference/standards/schema.json, field by field: a test keeps the two the same.
# Where a framework is from: a country's ISO 3166 code, then a region's and any smaller part's (US, US-FL, GB-ENG).
JURISDICTION = r"[A-Z]{2}(-[A-Z0-9]+)*"
CATALOG_FIELDS = ("schema_version", "id", "name", "short_name", "jurisdiction", "edition", "headings", "source",
                  "text_on_pages", "entries")
CATALOG_REQUIRED = ("schema_version", "id", "name", "short_name", "jurisdiction", "edition", "headings", "source", "entries")
SOURCE_FIELDS = ("document", "url", "pdf", "practices_url", "standards_export", "standards_page", "subchapters",
                 "retrieved", "note", "license")
SOURCE_REQUIRED = ("document", "url", "retrieved")
HEADING_FIELDS = ("standards", "practices")
ENTRY_FIELDS = ("code", "kind", "text", "levels", "course", "courses", "domain", "cluster", "category", "footnote",
                "modeling", "ca_addition", "subchapter", "adopted", "url", "parent", "translations")
ENTRY_REQUIRED = ("code", "kind", "text")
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


def installed(folder=None):
    """The frameworks the kit has, by id, in the order a page prints them. folder is where the catalogs are; left out,
    the kit's own (STANDARDS), read when it is called, so a framework is added with its file and index.json alone."""
    return list(_index(str(folder or STANDARDS)))


def catalog(framework, folder=None):
    """One framework's catalog, checked. Raise CatalogError where the kit does not have it, or its file is missing or
    unusable: a citation is never let through unchecked."""
    known = installed(folder)
    if framework not in known:
        editions = [one for one in known if _edition_free(one) == _edition_free(framework)]
        if editions:
            raise CatalogError(f"{framework} is not an edition the kit has: it has {', '.join(editions)}. Cite the edition "
                               f"the work is written to; another edition needs a kit that has it.")
        raise CatalogError(f"{framework} is not a framework the kit has. It has {', '.join(known)}: lookup.py frameworks "
                           f"lists them. {OTHER_STANDARDS}")
    return _catalog(str(Path(folder or STANDARDS) / f"{framework}.json"), framework)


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
    entries = data.get("entries")
    if "entries" in data and not (isinstance(entries, list) and entries):
        return wrong + ["its entries are a list of one or more."]
    codes = set()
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
        if entry.get("code") in codes:
            wrong.append(f"{who} has the code of an entry before it.")
        codes.add(entry.get("code"))
    wrong += [f"entry {entry.get('code')} has parent {entry['parent']}, which is not a code in the catalog."
              for entry in entries or [] if isinstance(entry, dict) and "parent" in entry and entry["parent"] not in codes]
    return wrong


def format_version(table, whose):
    """The version of the format a pack, a plan or an items file is written in, read before anything else in it: 1
    where it does not say. Returns (version, None), or (None, what is wrong): a file written for a newer kit is not read
    any further, so that is the only thing said about it."""
    version = table.get("format_version", 1) if isinstance(table, dict) else 1
    newest = FORMAT_VERSIONS[-1]
    if isinstance(version, bool) or not isinstance(version, int) or version < 1:
        return None, (f"format_version is the version of the format {whose} is written in, a whole number such as "
                      f"format_version = {newest}. Without it, a file is read as version 1.")
    if version > newest:
        return None, (f"{whose} is written in format_version = {version}, and this kit reads format versions "
                      f"{', '.join(map(str, FORMAT_VERSIONS[:-1]))} and {newest}. A newer kit reads it: update the kit.")
    return version, None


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


def read_florida(table, kind, folder=None):
    """benchmarks and practices, the fields format version 1 cites Florida's B.E.S.T. codes in: benchmarks its
    benchmarks and their access points, practices its thinking and reasoning practices. kind: "pack" or "plan", whose
    words differ. Returns ({FLORIDA: [code, ...]} or {}, what is wrong)."""
    benchmarks, practices = table.get("benchmarks", []), table.get("practices", [])
    if not benchmarks and not practices:
        return {}, []
    wrong = []
    if not (isinstance(benchmarks, list) and all(isinstance(code, str) for code in benchmarks)):
        return {}, ['benchmarks lists the Florida B.E.S.T. codes the work is for, each in quotes: benchmarks = ["MA.6.AR.1.1"].']
    # A pack has always been held to citing each practice once; a plan never was, and is not.
    twice = kind == "pack" and isinstance(practices, list) and len(set(map(str, practices))) != len(practices)
    if not isinstance(practices, list) or not all(isinstance(code, str) for code in practices) or twice:
        return {}, ['practices lists the thinking and reasoning practices the work uses, each once: practices = '
                    '["MA.K12.MTR.6.1"]. lookup.py benchmark MTR prints the seven.']
    try:
        book = catalog(FLORIDA, folder)
    except CatalogError as error:
        return {}, [str(error)]
    kind_of = lambda code: book.by_code.get(code, {}).get("kind")
    misplaced = [code for code in benchmarks if kind_of(code) == "practice"]
    if misplaced:
        wrong.append(f"{', '.join(misplaced)}: a thinking and reasoning practice, not a benchmark. Cite it in practices"
                     + (f', beside the benchmarks: practices = ["{misplaced[0]}"].' if kind == "pack" else "."))
    unknown = [code for code in benchmarks if kind_of(code) not in CONTENT and kind_of(code) != "practice"]
    if unknown:
        wrong.append(f"Not a Florida B.E.S.T. math benchmark from kindergarten to high school: {', '.join(unknown)}. {OTHER_STANDARDS}")
    unknown = [code for code in practices if kind_of(code) != "practice"]
    if unknown:
        wrong.append(f"Not one of Florida's seven thinking and reasoning practices (MA.K12.MTR.1.1 to 7.1): {', '.join(unknown)}.")
    codes = list(dict.fromkeys([code for code in benchmarks if kind_of(code) in CONTENT]
                               + [code for code in practices if kind_of(code) == "practice"]))
    return ({FLORIDA: codes} if codes else {}), wrong


def legacy_warning(field, where=""):
    """What a format version 2 file is told, once, for each field version 1 cites Florida's codes in."""
    place = f"{where} " if where else ""
    return (f"{place}{field} is the format version 1 way to cite Florida's codes. It is read for now, and format "
            f'version 3 takes it out: cite them in [cite] instead, under "{FLORIDA}".')


def citations(table, version, kind, folder=None, warnings=None):
    """What a pack or a plan cites from the catalogs: [cite] in format version 2, and Florida's codes in benchmarks and
    practices, which version 2 still reads with a warning. kind: "pack" or "plan". Returns ({framework: [code, ...]},
    what is wrong); each warning goes on warnings, a list."""
    wrong, cite = [], {}
    if "cite" in table:
        if version < 2:
            return {}, ["[cite] is format version 2: put format_version = 2 at the top of the file to cite from the catalogs."]
        cite, wrong = read_cite(table["cite"], "", folder)
    florida, said = read_florida(table, kind, folder)
    wrong += said
    if version >= 2 and warnings is not None:
        warnings += [legacy_warning(field) for field in ("benchmarks", "practices") if table.get(field)]
    for framework, codes in florida.items():
        both = [code for code in codes if code in cite.get(framework, [])]
        if both:
            wrong.append(f"{', '.join(both)} is cited twice: in [cite] and in benchmarks or practices. Cite it once, in [cite].")
        cite[framework] = list(dict.fromkeys(cite.get(framework, []) + codes))
    return cite, wrong


def resolve(cite, folder=None):
    """Each cited code's catalog record, grouped by framework in the order the kit lists its frameworks, each group
    with its codes in the order they are cited: [(catalog, [entry, ...])]."""
    if not cite:
        return []
    order = installed(folder)
    return [(catalog(framework, folder), [catalog(framework, folder).by_code[code] for code in cite[framework]])
            for framework in sorted(cite, key=order.index)]


def florida_codes_cited(cite, folder=None):
    """The Florida codes a citation makes, split as format version 1 lists them: (benchmarks, practices). A plan names
    Florida's practices in the kit's own words (lesson_plan.needed_words). The math engine reads none of them."""
    if FLORIDA not in cite:
        return [], []
    book = catalog(FLORIDA, folder)
    codes = cite[FLORIDA]
    return ([code for code in codes if book.by_code[code]["kind"] in CONTENT],
            [code for code in codes if book.by_code[code]["kind"] == "practice"])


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


def grade_and_citations(grade, cite, version, what, folder=None):
    """grade is the grade of the content, and a catalog says which levels each of its standards is for. Where none of
    the standards and access points cited is for the grade, one of the two is wrong: a grade 3 sheet that cites a high
    school standard. Standards of two grades may stand together, as a skill and the one it builds on do; practices do
    not count, and neither does a standard whose framework gives it no levels, as a high school course's. Format
    version 1 does not hold a pre-K file to it."""
    if grade is None or (version < 2 and str(grade).strip().upper() == "PK"):
        return None
    leveled = [(book, entry) for book, entries in resolve(cite, folder) for entry in entries
               if entry["kind"] in CONTENT and entry.get("levels")]
    # Format version 1 held a grade to Florida's own: a grade 9 file citing a high school benchmark was refused, and
    # still is. Version 2 asks only that the grade be one of a standard's levels.
    meets = (lambda levels: grade_levels(grade) == set(levels)) if version < 2 else (lambda levels: grade_levels(grade) & set(levels))
    if not leveled or any(meets(entry["levels"]) for _, entry in leveled):
        return None
    noun = "benchmark" if version < 2 else "standard"
    mine = level_name(sorted(grade_levels(grade), key=lambda level: (len(level), level)))
    named = ", ".join(f"{entry['code']} is {level_name(entry['levels'])}" + ("" if book.id == FLORIDA or version < 2 else f" ({book.id})")
                      for book, entry in leveled)
    return (f"grade = {grade!r} is the grade of the content, and none of {what}'s {noun}s is a {mine} {noun}: {named}. "
            f"Cite the {noun}s the content meets, or state the grade they are from.")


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


def snapshot(cite, version, langs, words=None, chapters=None, folder=None):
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
    out = {"format_version": version, "kit": kit_version(), "groups": groups}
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


def find_early(query, standards, limit=12):
    """Florida's standards for four-year-olds that match the words, or whose code starts with them (V.D)."""
    if re.fullmatch(r"V(\.[A-F](\.\d)?)?", query.upper()):
        return [standard for standard in standards if standard["code"].startswith(query.upper())][:limit]
    return _rank(query, standards, lambda standard: standard["summary"], lambda standard: standard["component"])[:limit]


def find_in_catalog(query, book, grade=None, limit=12):
    """A framework's entries that match the words, or whose code starts with them. grade: keep those of one grade, as
    grade_of reads it; high school (912) keeps a course's standards too, which have no grade."""
    entries = book.entries
    if grade is not None:
        levels = grade_levels(grade)
        entries = [entry for entry in entries
                   if (levels & set(entry.get("levels") or [])) or (grade == 912 and not entry.get("levels") and entry.get("course"))]
    asked = query.strip().upper()
    if any(entry["code"].upper().startswith(asked) for entry in entries):
        return [entry for entry in entries if entry["code"].upper().startswith(asked)][:limit]
    return _rank(query, entries, lambda entry: entry["text"],
                 lambda entry: " ".join(str(entry.get(name, "")) for name in ("code", "domain", "cluster", "course")))[:limit]


def cite_line(framework, code="CODE"):
    """How a format version 2 file cites a code, on one line of TOML."""
    return f'cite = {{ "{framework}" = ["{code}"] }}'


def _print_frameworks():
    for framework in installed():
        book = catalog(framework)
        kinds = {kind: sum(entry["kind"] == kind for entry in book.entries) for kind in KINDS}
        counted = ", ".join(f"{number} {kind.replace('_', ' ')}{'s' if number != 1 else ''}" for kind, number in kinds.items() if number)
        print(f"{framework}  {book.name} ({counted})")
    print(f"A format_version = 2 file cites from these by id: {cite_line(FLORIDA, 'MA.6.AR.1.1')}, or the same in a [cite] "
          f"table. lookup.py benchmark WORDS --framework ID finds a code. A standard from anywhere else goes in a "
          f"[[standard]] table, with its wording.")


def _print_catalog(query, framework, grade, limit):
    book = catalog(framework)
    found = find_in_catalog(query, book, grade, limit or 12)
    for entry in found:
        where = lookup_where(entry)
        print(f"{entry['code']}  {entry['text']}" + (f"  ({where})" if where else ""))
    if found:
        practice = next((entry["code"] for entry in found if entry["kind"] == "practice"), None)
        standard = next((entry["code"] for entry in found if entry["kind"] in CONTENT), None)
        print(f"From {book.data['source']['document']} ({book.data['source']['url']}). A format_version = 2 file cites one as "
              f"{cite_line(framework, standard or practice)}"
              + (": a practice is cited beside a standard, never alone." if practice else "."))
    return found


def lookup_where(entry):
    """Where an entry sits in its framework, in short: its grade or course, and its domain."""
    said = [level_name(entry["levels"])] if entry.get("levels") else [entry["course"]] if entry.get("course") else []
    said += [entry["domain"]] if entry.get("domain") else []
    return ", ".join(said)


def find_benchmarks(query, benchmarks, grade=None, limit=12):
    if grade is not None:
        benchmarks = [benchmark for benchmark in benchmarks if benchmark["grade"] == grade]
    if query.upper().startswith("MA."):
        return [benchmark for benchmark in benchmarks if benchmark["code"].startswith(query.upper())][:limit]
    return _rank(query, benchmarks, lambda benchmark: benchmark["summary"], lambda benchmark: benchmark["code"])[:limit]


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


def main(arguments):
    parser = argparse.ArgumentParser(description="Find a topic or a benchmark in the reference.")
    parser.add_argument("kind", choices=("topic", "benchmark", "links", "frameworks"))
    parser.add_argument("words", nargs="*")
    parser.add_argument("--grade", type=grade_of, help="benchmarks only: keep one grade: PK, K, 1 to 8, or 912 for high school")
    parser.add_argument("--framework", help=f"benchmarks only: the framework to search, by its id (lookup.py frameworks "
                                            f"lists them): {FLORIDA} when not given")
    parser.add_argument("--limit", type=int)
    options = parser.parse_args(arguments)
    query = " ".join(options.words)
    if options.kind == "frameworks":
        _print_frameworks()
        return 0
    if not options.words:
        parser.error(f"{options.kind} needs words to look for")
    framework = options.framework or (EARLY if options.grade == PRE_K else FLORIDA)
    if framework not in (FLORIDA, EARLY) and options.kind == "benchmark":
        try:
            found = _print_catalog(query, framework, options.grade, options.limit)
        except CatalogError as error:
            print(error)
            return 1
        if not found:
            print(f"Nothing found for {query!r} in {framework}. Try fewer or different words.")
        return 0
    if framework == EARLY:
        options.grade = PRE_K
    if options.kind == "links":
        code = options.words[0].upper()
        before, after = links(code, load_alignment(), load_benchmarks()["benchmarks"])
        if not before and not after:
            print(f"Florida's guides list no benchmarks before or after {code}.")
        for heading, found in (("Builds on:", before), ("Leads to:", after)):
            if found:
                print(heading)
                for benchmark in found:
                    print(f"  {benchmark['code']}  {benchmark['summary']}".rstrip())
        print("From Florida's B.E.S.T. instructional guides (B1G-M). Florida says these lists are not complete.")
        return 0
    if options.kind == "topic":
        found = find_topics(query, load_topics(), options.limit or 3)
        for topic in found:
            _print_topic(topic)
    elif options.grade == PRE_K:
        early = load_early()
        found = find_early(query, early["standards"], options.limit or 12)
        for standard in found:
            print(f"{standard['code']}  {standard['summary']}  ({standard['component']})")
        if found:
            print(f"From {early['source']['document']}. These are not B.E.S.T. benchmarks: a format_version = 2 file cites "
                  f"one as {cite_line(EARLY, found[0]['code'])}. A format version 1 file cites one in a [[standard]] table: "
                  f"code, from (the document's name above) and text (the line printed here, or the standard's own "
                  f"wording from {early['source']['url']}).")
    else:
        reference = load_benchmarks()
        access = load_access() or {"access_points": {}, "source": {}, "practice_pages": {}}
        named = {benchmark["code"]: benchmark for benchmark in reference["benchmarks"]}
        if ".AP" in query.upper():
            found = [code for code in access["access_points"] if code.startswith(query.strip().upper())][:options.limit or 12]
            for code in found:
                point = access["access_points"][code]
                print(f"{code}  an access point of {point['benchmark']}, which is: {named.get(point['benchmark'], {}).get('summary', '')}  "
                      f"(the access point's wording: {access['source']['access_points']}#page={point['page']})")
            if found:
                print("Access points are for students taught on Florida's alternate standards. Cite one in benchmarks, as a "
                      f"benchmark is cited, or in a format_version = 2 file as {cite_line(FLORIDA, found[0])}; Florida's "
                      "wording is at the page given.")
        else:
            points = {}
            for code, point in access["access_points"].items():
                points.setdefault(point["benchmark"], []).append(f"{code} (page {point['page']})")
            found = find_benchmarks(query, reference["benchmarks"], options.grade, options.limit or 12)
            for benchmark in found:
                print(f"{benchmark['code']}  {benchmark['summary']}  ({reference['standards'].get(benchmark['standard'], '')})")
                if benchmark["code"] in points:
                    print("  Access points: " + ", ".join(points[benchmark["code"]]))
            if any(benchmark["code"] in points for benchmark in found):
                print(f"Access points are for students taught on Florida's alternate standards; cite one in benchmarks. "
                      f"Their wording is on the page given of {access['source']['access_points']}")
            practices = find_practices(query) if options.grade is None or options.grade != PRE_K else []
            if practices:
                print("Florida's thinking and reasoning practices, which every lesson is to use. Cite them in practices, beside "
                      "the benchmarks:")
                for code in practices:
                    page = access["practice_pages"].get(code)
                    print(f"{code}  {PRACTICES[code][0]}" + (f"  (Florida's wording: {reference['source']['pdf']}#page={page})" if page else ""))
            found = found + practices
            if found:
                print(f"A format_version = 2 file cites each of these, benchmarks, access points and practices alike, as "
                      f"{cite_line(FLORIDA, found[0] if isinstance(found[0], str) else found[0]['code'])}.")
    if not found:
        print(f"Nothing found for {query!r}. Try fewer or different words.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
