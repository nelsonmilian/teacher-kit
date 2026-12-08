"""Find a topic or a benchmark in the reference by a few words.

    python3 lookup.py topic adding fractions
    python3 lookup.py benchmark ratio --grade 6
    python3 lookup.py benchmark count --grade K
    python3 lookup.py benchmark count --grade PK
    python3 lookup.py benchmark MA.6.AR.3
    python3 lookup.py benchmark reasonableness
    python3 lookup.py benchmark MA.5.NSO.2.AP
    python3 lookup.py links MA.912.T.1.1

A topic comes with what it builds on and the mistakes children commonly make with it.
Grade PK finds Florida's standards for four-year-olds, which a pack or a plan cites in a [[standard]] table.
A benchmark search also finds Florida's thinking and reasoning practices (MA.K12.MTR), which a pack or a plan cites in
practices, and gives each benchmark's Access Points, for students taught on Florida's alternate standards: a code with
.AP in it finds those. A pack or a plan cites an access point in benchmarks.
links gives the benchmarks Florida's instructional guides list before and after a benchmark.
Ages are the usual ages for the topic: kindergarten is about ages 5 to 6, grade 3 about 8 to 9, grade 8 about 13 to 14.
"""
from __future__ import annotations

import argparse
import difflib
import json
import re
import sys
from pathlib import Path

REFERENCE = Path(__file__).resolve().parent.parent / "reference"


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
                     + (f" Did you mean {close[0]}?" if close else "") + f" Its fields are: {', '.join(known)}.")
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
    parser.add_argument("kind", choices=("topic", "benchmark", "links"))
    parser.add_argument("words", nargs="+")
    parser.add_argument("--grade", type=grade_of, help="benchmarks only: keep one grade: PK, K, 1 to 8, or 912 for high school")
    parser.add_argument("--limit", type=int)
    options = parser.parse_args(arguments)
    query = " ".join(options.words)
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
            print(f"From {early['source']['document']}. These are not B.E.S.T. benchmarks, so a pack or a plan cites one "
                  f"in a [[standard]] table: code, from (the document's name above) and text (the line printed here, "
                  f"or the standard's own wording from {early['source']['url']}).")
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
                      "benchmark is cited; Florida's wording is at the page given.")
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
    if not found:
        print(f"Nothing found for {query!r}. Try fewer or different words.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
