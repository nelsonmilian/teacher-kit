"""Check a lesson plan the teacher decided, and build it as a printable page.

    python3 lesson_plan.py check PLAN.toml
    python3 lesson_plan.py build PLAN.toml [--out PLAN.html] [--fragment]
    python3 lesson_plan.py --json PLAN.toml        (the quick check, for check_answers.mjs --plan)

The interview that leads to a plan is in the lesson-plan skill. This script only makes sure the plan holds
together: the minutes add up, the lesson ends with a quick check whose answer code works out, each benchmark
is Florida's and any other standard comes with its wording, every text is in each language the plan lists, the steps follow the shape of the chosen method,
and nothing in it identifies a student. reference/plan-format.md describes the file.
It uses only what ships with Python 3.11 or newer.
"""
from __future__ import annotations

import argparse
import html
import json
import re
import sys
import tomllib
from pathlib import Path

import pack_file
import privacy_scan
from lookup import OTHER_STANDARDS, PRACTICES, check_standards, florida_codes, grade_and_benchmarks, unknown_fields

HERE = Path(__file__).resolve().parent
REFERENCE = HERE.parent / "reference"
WEB = HERE / "web" if (HERE / "web").exists() else HERE.parent / "web"
PARTS = ("core.js", "themes.js", "figures.js", "pages.js", "typeset.js", "checks.js", "plan.js")
FONTS = "https://fonts.googleapis.com/css2?family=Lexend:wght@400;500;600&display=swap"
_CODE = re.compile(r"^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$")
WHO = {"class": ("A class", "Una clase"), "group": ("A small group", "Un grupo pequeño"), "one": ("One student", "Un estudiante")}

# The teaching methods a plan can follow. reference/teaching-methods.md says when each fits and where it comes from.
METHODS = {
    "explicit": ("Explicit instruction: I do, we do, you do", "Enseñanza explícita: yo hago, hacemos juntos, tú haces"),
    "worked-examples": ("Worked examples", "Ejemplos resueltos"),
    "problem-first": ("Problem first, then discuss", "Primero el problema, después la discusión"),
    "socratic": ("Socratic tutoring", "Tutoría socrática"),
    "cra": ("Concrete, pictures, symbols", "Concreto, dibujos, símbolos"),
}
PHASES = {
    "open": ("Opening", "Inicio"), "review": ("Review", "Repaso"), "diagnose": ("Diagnostic questions", "Preguntas diagnósticas"),
    "teach": ("Teach", "Enseñar"), "examples": ("Worked examples", "Ejemplos resueltos"), "explore": ("Explore", "Explorar"),
    "discuss": ("Discuss", "Discutir"), "guided": ("Guided practice", "Práctica guiada"), "questions": ("Questioning", "Preguntas"),
    "concrete": ("Concrete", "Concreto"), "pictures": ("Pictures", "Dibujos"), "symbols": ("Symbols", "Símbolos"),
    "independent": ("On their own", "Por su cuenta"), "check": ("Quick check", "Comprobación rápida"),
}
WORDS = {
    "en": {"goal": "Goal", "success": "How you will know", "start": "Where they start", "benchmarks": "Florida B.E.S.T. benchmarks",
           "standards": "Standards", "from": "From",
           "practices": "Thinking and reasoning practised", "materials": "Materials", "flow": "The lesson", "min": "min",
           "ask": "Ask", "listen": "Listen for", "skills": "Skill map", "skillsNote": "Levels: 0 unaware, 1 heard of it, 2 can follow along, "
           "3 can do with help, 4 can do alone, 5 can teach it. A level is raised only after two separate checks, one of them from memory.",
           "target": "target", "mistakes": "Mistakes to watch for", "seen": "What you see", "move": "What to do",
           "support": "Support", "stretch": "Stretch", "next": "What comes next", "quickCheck": "Quick check at the end", "answer": "Answer",
           "checking": "Working the answer out.", "confirmed": "The answer was worked out by code when this page opened.",
           "notOk": "The answer could not be confirmed. Fix the plan's check before using it.",
           "method": "Method", "print": "To print, use your browser's Print command. If you are viewing it in chat, open the file in a browser tab first."},
    "es": {"goal": "Objetivo", "success": "Cómo lo sabrá", "start": "Punto de partida", "benchmarks": "Puntos de referencia B.E.S.T. de Florida",
           "standards": "Estándares", "from": "De",
           "practices": "Razonamiento que se practica", "materials": "Materiales", "flow": "La lección", "min": "min",
           "ask": "Pregunte", "listen": "Escuche si", "skills": "Mapa de habilidades", "skillsNote": "Niveles: 0 no lo conoce, 1 lo ha oído, "
           "2 lo sigue, 3 lo hace con ayuda, 4 lo hace solo, 5 lo puede enseñar. Un nivel sube solo tras dos comprobaciones separadas, una de memoria.",
           "target": "meta", "mistakes": "Errores que vigilar", "seen": "Lo que verá", "move": "Qué hacer",
           "support": "Apoyo", "stretch": "Reto", "next": "Lo que sigue", "quickCheck": "Comprobación rápida al final", "answer": "Respuesta",
           "checking": "Calculando la respuesta.", "confirmed": "Un programa calculó y comprobó la respuesta al abrir esta página.",
           "notOk": "No se pudo comprobar la respuesta. Corrija la comprobación del plan antes de usarlo.",
           "method": "Método", "print": "Para imprimir, use el comando Imprimir del navegador. Si está viendo el archivo en el chat, ábralo primero en una pestaña del navegador."},
}
# Every word a plan page can print, for the two languages the kit ships them in. A plan in any other language
# gives its own in [words.<code>]: the page's words, plus the names of its method, its "who", the phases it uses
# and the practices it names (each keyed by its id or code).
BUILT_IN = {}
for _i, _lang in enumerate(("en", "es")):
    BUILT_IN[_lang] = {**WORDS[_lang], "language": ("English", "Español")[_i],
                       "grade": ("Grade {} content", "Contenido de grado {}")[_i],
                       "highSchool": ("High school content", "Contenido de bachillerato (high school)")[_i],
                       "kindergarten": ("Kindergarten content", "Contenido de kínder")[_i],
                       "preK": ("Pre-K content", "Contenido de prekínder")[_i],
                       **{key: pair[_i] for table in (METHODS, WHO, PHASES, PRACTICES) for key, pair in table.items()}}
# The words every plan page prints. The rest go with what a plan has: Florida benchmarks, a standard from
# anywhere else, a grade that has a name where the others have a number.
SOME_PLANS = ("benchmarks", "standards", "from")
PAGE_WORDS = tuple(key for key in WORDS["en"] if key not in SOME_PLANS) + ("language", "grade", "highSchool")


def is_kindergarten(grade):
    """Whether a plan's grade is kindergarten: written "K", as in Florida's codes (MA.K), or 0, as the reference numbers it."""
    return str(grade).strip().upper() in ("K", "0")


def is_pre_k(grade):
    """Whether a plan's grade is pre-K, content for four-year-olds: written "PK"."""
    return str(grade).strip().upper() == "PK"


def needed_words(plan):
    """The words this plan's page prints, in every language. Kindergarten and pre-K have names, so only their plans
    need those words, and a heading is needed only by a plan that has something to put under it."""
    used = [plan.get("method"), plan.get("who")] + [step.get("phase") for step in plan.get("step", [])] + list(plan.get("practices", []))
    used += ["kindergarten"] if is_kindergarten(plan.get("grade")) else []
    used += ["preK"] if is_pre_k(plan.get("grade")) else []
    used += ["benchmarks"] if plan.get("benchmarks") else []
    used += ["standards", "from"] if plan.get("standard") else []
    return list(dict.fromkeys(PAGE_WORDS + tuple(key for key in used if isinstance(key, str))))


def word(plan, lang, key):
    return (plan.get("words", {}).get(lang, {}) or {}).get(key) or BUILT_IN.get(lang, {}).get(key, "")


# TOML turns \f, \b and \t in a double-quoted string into control characters, so "\frac" would become a form feed.
_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")
_MATH = re.compile(r"\\\((.+?)\\\)", re.S)


class PlanError(Exception):
    """The plan does not hold together yet. The message says everything that needs fixing."""


def _benchmarks():
    path = REFERENCE / "best-math.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None


def _strings(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, dict):
        for inner in value.values():
            yield from _strings(inner)
    elif isinstance(value, list):
        for inner in value:
            yield from _strings(inner)


def _order(phases, wanted):
    """True when the wanted phases each appear, in this order (by first appearance)."""
    if not all(phase in phases for phase in wanted):
        return False
    firsts = [phases.index(phase) for phase in wanted]
    return firsts == sorted(firsts)


# Every field a plan and its tables can have. Any other name is refused: a misspelled one would be left out without a word.
PLAN_FIELDS = ("langs", "grade", "benchmarks", "standard", "practices", "title", "goal", "success", "materials", "method",
               "who", "minutes", "start", "step", "subskill", "mistake", "support", "stretch", "check", "next", "words")
STEP_FIELDS = ("phase", "minutes", "do", "ask", "listen")
MISTAKE_FIELDS = ("seen", "move")
SUBSKILL_FIELDS = ("target", "start")          # and its name, in each of the plan's languages
QUICK_FIELDS = ("text", "answer", "check", "cross_check", "show_as", "given", "figure", "unit")


def check(plan):
    """Return the plan if it holds together. Otherwise raise PlanError listing everything to fix."""
    wrong = unknown_fields(plan, PLAN_FIELDS, "The plan")
    for name, fields in (("step", STEP_FIELDS), ("mistake", MISTAKE_FIELDS)):
        for number, entry in enumerate(plan.get(name) if isinstance(plan.get(name), list) else [], 1):
            wrong += unknown_fields(entry, fields, f"{name.capitalize()} {number}")
    wrong += unknown_fields(plan.get("check"), QUICK_FIELDS, "The quick check")
    langs = plan.get("langs", ["en"])
    if not isinstance(langs, list) or not 1 <= len(langs) <= 2:
        wrong.append('langs lists the one or two languages the plan is in, such as langs = ["en"] or langs = ["es"].')
        langs = ["en"]
    elif not all(isinstance(lang, str) and _CODE.match(lang) for lang in langs):
        wrong.append("langs: each entry is a language code, such as en, es, ht, pt or vi.")
        langs = ["en"]

    def text(value, where, many=False):
        for lang in langs:
            got = value.get(lang) if isinstance(value, dict) else None
            ok = (isinstance(got, list) and got and all(isinstance(x, str) and x.strip() for x in got)) if many else (isinstance(got, str) and got.strip())
            if not ok:
                wrong.append(f"{where} needs {'a list of lines' if many else 'text'} in {lang}.")

    for name in ("title", "goal", "start", "support", "stretch", "next"):
        text(plan.get(name), name)
    for name in ("success", "materials"):
        text(plan.get(name), name, many=True)

    if plan.get("method") not in METHODS:
        wrong.append(f"method must be one of: {', '.join(METHODS)}.")
    if plan.get("who") not in WHO:
        wrong.append(f"who must be one of: {', '.join(WHO)}.")
    records = florida_codes(REFERENCE)
    codes = plan.get("benchmarks") or []
    if not codes and not plan.get("standard"):
        wrong.append("The plan needs at least one standard: a Florida B.E.S.T. benchmark code in benchmarks, or a "
                     "[[standard]] table for a standard from anywhere else, with from and text.")
    misplaced = [code for code in codes if code in PRACTICES]
    if misplaced:
        wrong.append(f"{', '.join(misplaced)}: a thinking and reasoning practice, not a benchmark. Cite it in practices.")
    if records is not None:
        unknown = [code for code in codes if code not in records and code not in PRACTICES]
        if unknown:
            wrong.append(f"Not a Florida B.E.S.T. math benchmark from kindergarten to high school: {', '.join(unknown)}. "
                         f"{OTHER_STANDARDS}")
        mismatch = grade_and_benchmarks(plan.get("grade"), codes, records, "the plan")
        if mismatch:
            wrong.append(mismatch)
    wrong += check_standards(plan.get("standard"))
    unknown = [code for code in plan.get("practices", []) if code not in PRACTICES]
    if unknown:
        wrong.append(f"Not one of Florida's seven thinking and reasoning practices (MA.K12.MTR.1.1 to 7.1): {', '.join(unknown)}.")

    steps = plan.get("step") or []
    if not steps:
        wrong.append("The plan has no steps.")
    for number, step in enumerate(steps, 1):
        if step.get("phase") not in PHASES:
            wrong.append(f"Step {number}: phase must be one of: {', '.join(PHASES)}.")
        if not isinstance(step.get("minutes"), int) or step["minutes"] < 1:
            wrong.append(f"Step {number}: minutes must be a whole number of at least 1.")
        text(step.get("do"), f"Step {number} (do)")
        if "ask" in step:
            text(step["ask"], f"Step {number} (ask)", many=True)
        if "listen" in step:
            text(step["listen"], f"Step {number} (listen)")
    total = plan.get("minutes")
    added = sum(step.get("minutes", 0) for step in steps if isinstance(step.get("minutes"), int))
    if not isinstance(total, int) or not 10 <= total <= 120:
        wrong.append("minutes, the length of the lesson, must be a whole number from 10 to 120.")
    elif steps and added != total:
        wrong.append(f"The steps add up to {added} minutes, but the lesson is {total}.")
    phases = [step.get("phase") for step in steps]
    if steps and phases[-1] != "check":
        wrong.append("The lesson must end with the quick check: make the last step's phase \"check\".")

    method = plan.get("method")
    if method == "explicit" and not _order(phases, ["teach", "guided", "independent"]):
        wrong.append("Explicit instruction goes teach, then guided, then independent: model it, do it together, then let them do it alone.")
    if method == "worked-examples" and not _order(phases, ["examples", "independent"]):
        wrong.append("With worked examples, the examples come before independent work.")
    if method == "problem-first" and not (_order(phases, ["explore", "discuss"]) and ("teach" not in phases or _order(phases, ["explore", "teach"]))):
        wrong.append("Problem first means explore comes before any teaching, and a discuss step follows it.")
    if method == "cra" and not _order(phases, ["concrete", "pictures", "symbols"]):
        wrong.append("Concrete, pictures, symbols: the three phases go concrete, then pictures, then symbols.")
    if method == "socratic":
        if plan.get("who") == "class":
            wrong.append("Socratic tutoring asks one question at a time and waits: it is for one student or a small group, not a class.")
        if "diagnose" not in phases[:2]:
            wrong.append("Socratic tutoring starts with a diagnostic: make the first or second step's phase \"diagnose\".")
        skills = plan.get("subskill") or []
        if not 2 <= len(skills) <= 10:
            wrong.append("Socratic tutoring tracks the topic as 2 to 10 subskills: add [[subskill]] entries.")
        for number, skill in enumerate(skills, 1):
            wrong += unknown_fields(skill, SUBSKILL_FIELDS + tuple(langs), f"Subskill {number}")
            text(skill, f"Subskill {number}")
            for key in ("target", "start"):
                if key in skill and (not isinstance(skill[key], int) or not 0 <= skill[key] <= 5):
                    wrong.append(f"Subskill {number}: {key} is a level from 0 to 5.")

    mistakes = plan.get("mistake") or []
    if not mistakes:
        wrong.append("Name at least one mistake to watch for, with what it looks like and what to do: add a [[mistake]].")
    for number, mistake in enumerate(mistakes, 1):
        text(mistake.get("seen"), f"Mistake {number} (seen)")
        text(mistake.get("move"), f"Mistake {number} (move)")

    quick = plan.get("check")
    if not isinstance(quick, dict):
        wrong.append("The plan needs a [check]: the quick check at the end, with its text, answer and a check that works the answer out in code.")
    else:
        text(quick.get("text"), "The quick check")
        if "answer" not in quick:
            wrong.append("The quick check has no answer.")
        elif isinstance(quick["answer"], float):
            wrong.append(f"The quick check: write the answer in quotes, \"{quick['answer']}\", so it is read exactly.")
        else:
            quick["answer"] = str(quick["answer"])
        if not quick.get("check"):
            wrong.append("The quick check needs a check: code that works the answer out, as in a pack.")
        # Its given numbers, its picture and its unit, read as a pack reads a problem's.
        if any(key in quick for key in ("given", "figure", "unit")) and isinstance(quick.get("text"), dict):
            problem = {**quick, "id": "check", "level": "practice"}
            try:
                pack_file._check_unit(problem, "The quick check", langs)
                if "figure" in problem:
                    pack_file._check_figure(problem["figure"], "The quick check", langs)
                given = pack_file._check_given(problem, "The quick check", langs, written=("text",), kept_in=(), stated_in=("text",))
                pack_file._write_given(problem, given, "The quick check")
                if "figure" in problem:
                    quick["figure"] = problem["figure"]
            except pack_file.PackError as error:
                wrong.append(str(error))

    for value in _strings(plan):
        if _CONTROL.search(value):
            wrong.append("Some text has a control character in it. Write LaTeX such as \\frac in single quotes ('...'), where a backslash stays a backslash.")
            break
    stops = sorted({finding.kind for finding in privacy_scan.scan("\n".join(_strings(plan))) if finding.stop})
    if stops:
        wrong.append(f"The plan has something that could identify a student or family ({', '.join(stops)}). Take it out.")

    for lang in langs:
        if lang in BUILT_IN:
            continue
        given = (plan.get("words") or {}).get(lang) or {}
        missing = [key for key in needed_words(plan) if not (isinstance(given.get(key), str) and given[key].strip())]
        if missing:
            wrong.append(f"The kit does not ship its words in {lang}. Give them in [words.{lang}]; missing: {', '.join(missing)}.")
        elif "{}" not in given["grade"]:
            wrong.append(f"[words.{lang}] grade needs {{}} where the grade number goes.")

    if wrong:
        raise PlanError("\n".join(f"- {line}" for line in dict.fromkeys(wrong)))
    plan.setdefault("langs", ["en"])
    plan.setdefault("practices", [])
    plan.setdefault("benchmarks", [])
    return plan


def load(path):
    try:
        with open(path, "rb") as file:
            plan = tomllib.load(file)
    except tomllib.TOMLDecodeError as error:
        raise PlanError(f"- {path} is not valid TOML. {error}") from None
    return check(plan)


def quick_check(plan):
    """The quick check, shaped like a pack's problem, so the same code checks it in Node and in the page; and every
    other line of the plan, whose math the same code reads."""
    quick = plan["check"]
    problem = {"id": "check", "level": "practice", "answer": quick["answer"], "check": quick["check"]}
    # With its text, the checks can also say when the check uses a number the question does not state.
    if isinstance(quick.get("text"), dict):
        problem["text"] = quick["text"]
    for key in ("show_as", "cross_check", "given", "figure", "unit"):
        if key in quick:
            problem[key] = quick[key]
    return {"langs": plan.get("langs", ["en"]), "problem": [problem], "lines": plan_lines(plan)}


def plan_lines(plan):
    """Every line of words the plan prints but its quick check, with where it is: the checks work out each equation
    of numbers in them and read their LaTeX. What a mistake looks like (seen) shows the mistake on purpose."""
    langs, out = plan.get("langs", ["en"]), []

    def add(where, table, shown=False):
        if not isinstance(table, dict):
            return
        lists = {lang: table[lang] if isinstance(table[lang], list) else [table[lang]] for lang in langs if lang in table}
        most = max((len(lines) for lines in lists.values()), default=0)
        for at in range(most):
            text = {lang: lines[at] for lang, lines in lists.items() if at < len(lines) and isinstance(lines[at], str)}
            if text:
                out.append({"where": where + (f", line {at + 1}" if most > 1 else ""), "text": text, **({"shown": True} if shown else {})})

    for key, where in (("title", "The title"), ("goal", "The goal"), ("success", "Success"), ("start", "The start"), ("materials", "Materials")):
        add(where, plan.get(key))
    for number, step in enumerate(plan.get("step") or [], 1):
        for key in ("do", "ask", "listen"):
            add(f"Step {number} ({key})", step.get(key))
    for number, skill in enumerate(plan.get("subskill") or [], 1):
        add(f"Subskill {number}", {lang: skill[lang] for lang in langs if lang in skill})
    for number, mistake in enumerate(plan.get("mistake") or [], 1):
        add(f"Mistake {number} (seen)", mistake.get("seen"), shown=True)
        add(f"Mistake {number} (move)", mistake.get("move"))
    for key, where in (("support", "Support"), ("stretch", "Stretch"), ("next", "What comes next")):
        add(where, plan.get(key))
    return out


# ---------- the page ----------

def _rich(text):
    """Text made safe, with \\( ... \\) math marked for the page to typeset, as pack pages do."""
    out, last = [], 0
    for match in _MATH.finditer(text):
        out.append(html.escape(text[last:match.start()]))
        source = match.group(1)
        plain = re.sub(r"\\frac\{(\d+)\}\{(\d+)\}", r"\1/\2", source)
        out.append(f'<span class="tex" data-tex="{html.escape(source)}">{html.escape(plain)}</span>')
        last = match.end()
    out.append(html.escape(text[last:]))
    return "".join(out)


def _each(plan, pick, tag="span"):
    """One element per language, so the page can show English, Spanish or both."""
    return "".join(f'<{tag} lang="{lang}"{" class=\"l2\"" if i else ""}>{pick(lang)}</{tag}>' for i, lang in enumerate(plan["langs"]))


def _t(value):
    return lambda lang: _rich(value[lang])


def _words(plan, key):
    return _each(plan, lambda lang: html.escape(word(plan, lang, key)))


def _lines(plan, value):
    return _each(plan, lambda lang: "<ul>" + "".join(f"<li>{_rich(x)}</li>" for x in value[lang]) + "</ul>", "div")


def body(plan):
    reference = _benchmarks() or {"benchmarks": [], "source": {}}
    # An access point's page is in Florida's Access Points, not the standards: its record names its own document.
    summaries = florida_codes(REFERENCE) or {}
    pdf = reference.get("source", {}).get("pdf", "")
    grade = plan.get("grade")

    def level_in(lang):
        if is_kindergarten(grade):
            return word(plan, lang, "kindergarten")
        if is_pre_k(grade):
            return word(plan, lang, "preK")
        if not grade:
            return None
        return word(plan, lang, "highSchool") if grade == 912 else word(plan, lang, "grade").replace("{}", str(grade))

    def meta_in(lang):
        level = level_in(lang)
        return [level, word(plan, lang, plan["who"]), f"{plan['minutes']} min", word(plan, lang, plan["method"])]
    meta = _each(plan, lambda lang: " · ".join(html.escape(x) for x in meta_in(lang) if x))

    def section(key, inner, css=""):
        return f'<section class="plan-part {css}"><h2>{_words(plan, key)}</h2>{inner}</section>'

    benchmarks = "<ul>" + "".join(
        f'<li><a href="{html.escape(summaries[c].get("pdf", pdf))}#page={summaries[c]["page"]}" target="_blank" rel="noopener"><b>{c}</b></a> {html.escape(summaries[c]["summary"])}</li>'
        if c in summaries and summaries[c].get("page") else f"<li><b>{c}</b> {html.escape(summaries.get(c, {}).get('summary', ''))}</li>"
        for c in plan["benchmarks"]) + "</ul>"
    # A standard from anywhere else is printed as the plan gives it: its code if it has one, its wording, and whose it is.
    standards = "<ul>" + "".join(
        f'<li>{"<b>" + html.escape(given["code"]) + "</b> " if given.get("code") else ""}{html.escape(given["text"])} '
        f'<small class="from">{_words(plan, "from")}: {html.escape(given["from"])}</small></li>'
        for given in plan.get("standard", [])) + "</ul>"
    practices = "<ul>" + "".join(f"<li><b>{c}</b> {_words(plan, c)}</li>" for c in plan["practices"]) + "</ul>"

    rows = []
    for step in plan["step"]:
        extra = ""
        if "ask" in step:
            extra += f'<div class="ask"><b>{_words(plan, "ask")}</b>' + _each(plan, lambda lang: "<ul>" + "".join(
                f"<li>{_rich(q)}</li>" for q in step["ask"][lang]) + "</ul>", "div") + "</div>"
        if "listen" in step:
            extra += f'<p class="listen"><b>{_words(plan, "listen")}</b> {_each(plan, _t(step["listen"]))}</p>'
        rows.append(f'<tr><td class="min">{step["minutes"]} {_words(plan, "min")}</td><td class="phase">{_words(plan, step["phase"])}</td>'
                    f'<td>{_each(plan, _t(step["do"]), "p")}{extra}</td></tr>')
    flow = f'<table class="flow"><tbody>{"".join(rows)}</tbody></table>'

    skills = ""
    if plan.get("subskill"):
        skills = section("skills", f'<p class="note">{_words(plan, "skillsNote")}</p><table class="skills"><tbody>' + "".join(
            f'<tr><td>{_each(plan, _t(s))}</td><td class="level">{"".join("<i class=on></i>" if n < s.get("target", 4) else "<i></i>" for n in range(5))}'
            f' <small>{_words(plan, "target")} {s.get("target", 4)}/5</small></td></tr>' for s in plan["subskill"]) + "</tbody></table>")

    mistakes = "".join(f'<div class="mistake"><p><b>{_words(plan, "seen")}</b> {_each(plan, _t(m["seen"]))}</p>'
                       f'<p><b>{_words(plan, "move")}</b> {_each(plan, _t(m["move"]))}</p></div>' for m in plan["mistake"])
    # The quick check's words with its given numbers written in. The page writes them again as a pack's page does,
    # math and all, beside the check's picture, once its script runs.
    given = plan["check"].get("given") or {}
    def filled(lang):
        return _rich(re.sub(r"\{given\.([a-z][a-z0-9_]*)\}", lambda place: ", ".join(map(str, given[place[1]])) if isinstance(given.get(place[1]), list)
                            else str(given.get(place[1], place[0])) if not isinstance(given.get(place[1]), dict) else str(given[place[1]].get(lang, place[0])),
                            plan["check"]["text"][lang]))
    quick = (f'<div id="kit-plan-quick"><p>{_each(plan, filled)}</p></div>'
             f'<p id="kit-plan-answer" hidden><b>{_words(plan, "answer")}:</b> <span id="kit-plan-answer-value"></span></p>'
             f'<p id="kit-plan-status" class="status">{_words(plan, "checking")}</p>')
    toggle = ""
    if len(plan["langs"]) == 2:
        names = [(lang, word(plan, lang, "language")) for lang in plan["langs"]] + [("both", " + ".join(plan["langs"]).upper())]
        toggle = ('<div class="kit-seg" role="group" aria-label="Language">' +
                  "".join(f'<button type="button" data-lang="{code}">{html.escape(name)}</button>' for code, name in names) + "</div>")
    return f"""<div class="kit-wrap plan">
  <header class="kit-head"><div><h1>{_each(plan, _t(plan["title"]))}</h1><p class="meta">{meta}</p></div>{toggle}</header>
  <article class="plan-sheet">
    <div class="plan-grid">
      {section("goal", f'<p class="goal">{_each(plan, _t(plan["goal"]))}</p>')}
      {section("success", _lines(plan, plan["success"]))}
      {section("start", f'<p>{_each(plan, _t(plan["start"]))}</p>')}
      {section("materials", _lines(plan, plan["materials"]))}
    </div>
    {section("flow", flow, "wide")}
    {skills}
    {section("mistakes", mistakes, "wide")}
    <div class="plan-grid">
      {section("support", f'<p>{_each(plan, _t(plan["support"]))}</p>')}
      {section("stretch", f'<p>{_each(plan, _t(plan["stretch"]))}</p>')}
    </div>
    {section("quickCheck", quick, "wide")}
    <div class="plan-grid">
      {section("benchmarks", benchmarks) if plan["benchmarks"] else ""}
      {section("standards", standards) if plan.get("standard") else ""}
      {section("practices", practices) if plan["practices"] else ""}
    </div>
    {section("next", f'<p>{_each(plan, _t(plan["next"]))}</p>', "wide")}
  </article>
  <p class="kit-print">{_words(plan, "print")}</p>
</div>"""


def _interpreter():
    """The interpreter that runs the answer checks where a viewer forbids a page to run code (sval, MIT), under its
    licence. It is text to the page, which hands it to the worker that runs the checks: so they need no network."""
    licence = (WEB / "sval.LICENSE").read_text(encoding="utf-8")
    return f'<script type="text/plain" id="kit-interpreter">/*\n{licence}*/\n{_code_safe((WEB / "sval.min.js").read_text(encoding="utf-8"))}</script>'


def _code_safe(text):
    return re.sub(r"</(script)", r"<\\/\1", text, flags=re.I).replace("<!--", "<\\!--")


def _json_safe(text):
    return text.replace("</", "<\\/").replace("<!--", "<\\u0021--")


def build(path, fragment=False):
    plan = load(path)
    title = plan["title"][plan["langs"][0]]
    data = {"langs": plan["langs"], "words": {lang: {key: word(plan, lang, key) for key in ("checking", "confirmed", "notOk")}
                                              for lang in plan["langs"]}, **quick_check(plan)}
    scripts = [f'<script id="kit-core">{_code_safe((WEB / "core.js").read_text(encoding="utf-8"))}</script>']
    scripts.append(_interpreter())
    scripts += [f"<script>{_code_safe((WEB / name).read_text(encoding='utf-8'))}</script>" for name in PARTS[1:]]
    head = "\n".join([
        f"<title>{html.escape(title)}</title>",
        '<link rel="preconnect" href="https://fonts.googleapis.com">',
        '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
        f'<link rel="stylesheet" href="{FONTS}">',
        f"<style>{(WEB / 'app.css').read_text(encoding='utf-8')}\n{(WEB / 'plan.css').read_text(encoding='utf-8')}\n"
        + "".join(f':root[data-lang="{lang}"] .plan [lang]:not([lang="{lang}"]) {{ display: none; }}\n' for lang in plan["langs"])
        + "</style>",
    ])
    page = "\n".join([body(plan), f'<script type="application/json" id="kit-plan">{_json_safe(json.dumps(data, ensure_ascii=False))}</script>', *scripts])
    if fragment:
        return head + "\n" + page + "\n"
    return ('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
            '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
            f"{head}\n</head>\n<body>\n{page}\n</body>\n</html>\n")


def schema():
    """Return the live lesson plan schema derived directly from the validator's constants."""
    return {
        "who": list(WHO),
        "methods": list(METHODS),
        "phases": list(PHASES),
        "practices": list(PRACTICES),
        "minutes": {"min": 10, "max": 120, "must_equal_sum_of_steps": True},
        "last_phase": "check",
        "method_rules": {
            "explicit": {"order": ["teach", "guided", "independent"]},
            "worked-examples": {"order": ["examples", "independent"]},
            "problem-first": {"order": ["explore", "discuss"], "explore_before": ["teach"]},
            "cra": {"order": ["concrete", "pictures", "symbols"]},
            "socratic": {"forbid_who": ["class"], "diagnose_in_first_two": True, "subskills": [2, 10], "levels": [0, 5]},
        },
        "built_in_langs": list(BUILT_IN),
        "plan_fields": list(PLAN_FIELDS),
        "step_fields": list(STEP_FIELDS),
        "mistake_fields": list(MISTAKE_FIELDS),
        "subskill_fields": list(SUBSKILL_FIELDS) + ["a name in each of the plan's languages"],
        "quick_check_fields": list(QUICK_FIELDS),
        "words": {"always": list(PAGE_WORDS), "conditional": list(SOME_PLANS) + ["kindergarten", "preK"]},
    }


def main(arguments):
    if arguments == ["--schema"]:
        print(json.dumps(schema(), indent=2, ensure_ascii=False))
        return 0
    if len(arguments) == 2 and arguments[0] == "--json":
        try:
            print(json.dumps(quick_check(load(arguments[1])), ensure_ascii=False))
        except (PlanError, OSError) as error:
            print(f"PLAN NOT READY.\n{error}")
            return 1
        return 0
    parser = argparse.ArgumentParser(description="Check a lesson plan, or build it as a page.")
    parser.add_argument("command", choices=("check", "build"))
    parser.add_argument("plan")
    parser.add_argument("--out", help="build: where to write the page (default: next to the plan, as plan.html)")
    parser.add_argument("--fragment", action="store_true", help="build: write the page as an artifact, with no <html>, <head> or <body>")
    options = parser.parse_args(arguments)
    try:
        if options.command == "check":
            plan = load(options.plan)
            print(f"The plan holds together: {len(plan['step'])} steps, {plan['minutes']} minutes. "
                  "The page works out the quick check's answer when it opens.")
            return 0
        page = build(options.plan, options.fragment)
    except (PlanError, OSError) as error:
        print(f"PLAN NOT READY. Fix these and check again:\n{error}")
        return 1
    out = Path(options.out) if options.out else Path(options.plan).with_name("plan.html")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(page, encoding="utf-8")
    print(f"{out}  ({len(page.encode('utf-8')) // 1024} KB)")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
