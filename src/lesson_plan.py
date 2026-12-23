"""Check a lesson plan the teacher decided, and build it as a printable page.

    python3 lesson_plan.py check PLAN.toml
    python3 lesson_plan.py build PLAN.toml [--out PLAN.html] [--layout editorial|guide|edition] [--fragment]
    python3 lesson_plan.py --json PLAN.toml        (the quick check, for check_answers.mjs --plan)

The interview that leads to a plan is in the lesson-plan skill. This script only makes sure the plan holds
together: the minutes add up, the lesson ends with a quick check whose answer code works out, each code it cites
is in a catalog the kit has and any other standard comes with its wording, every text is in each language the plan lists, the steps follow the shape of the chosen method,
and nothing in it identifies a student.
It uses only what ships with Python 3.11 or newer.
"""
from __future__ import annotations

import argparse
import html
import json
import re
import subprocess
import sys
import tomllib
from pathlib import Path

import pack_file
import privacy_scan
import lookup
from shared import PACK_RULES, code_safe as _code_safe, is_high_school, is_kindergarten, is_pre_k, json_safe as _json_safe, strings
from lookup import check_standards, format_version, unknown_fields

HERE = Path(__file__).resolve().parent
REFERENCE = HERE.parent / "reference"
WEB = HERE / "web" if (HERE / "web").exists() else HERE.parent / "web"
# What the page carries: its plan and its quick check were checked and drawn when it was built.
PARTS = ("typeset.js", "plan.js")

# Selectable zero-border print & screen layout templates (shared via src/pack_rules.json).
LAYOUTS = tuple(PACK_RULES["plan"]["layouts"])
CHECKERS = tuple(PACK_RULES["checkers"])
LAYOUT_FONTS = {
    "editorial": "https://fonts.googleapis.com/css2?family=DM+Sans:ital,wght@0,400;0,500;0,700;1,400&family=Instrument+Serif:ital@0;1&display=swap",
    "guide": "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400&display=swap",
    "edition": "https://fonts.googleapis.com/css2?family=DM+Sans:ital,wght@0,400;0,500;0,700;1,400&family=Outfit:wght@600;700;800&display=swap",
}
FONTS = LAYOUT_FONTS["editorial"]

_CODE = re.compile(r"^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$")
WHO = {"class": ("A class", "Una clase"), "group": ("A small group", "Un grupo pequeño"), "one": ("One student", "Un estudiante")}

# The teaching methods a plan can follow. check() holds the order of steps each one asks for.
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
    "en": {"goal": "Goal", "success": "How you will know", "start": "Where they start", "benchmarks": "Standards",
           "standards": "Standards", "from": "From",
           "practices": "Thinking and reasoning practised", "materials": "Materials", "flow": "The lesson", "min": "min",
           "ask": "Ask", "listen": "Listen for", "skills": "Skill map", "skillsNote": "Levels: 0 unaware, 1 heard of it, 2 can follow along, "
           "3 can do with help, 4 can do alone, 5 can teach it. A level is raised only after two separate checks, one of them from memory.",
           "target": "target", "mistakes": "Mistakes to watch for", "seen": "What you see", "move": "What to do",
           "support": "Support", "stretch": "Stretch", "next": "What comes next", "quickCheck": "Quick check at the end", "answer": "Answer",
           "checking": "Working the answer out.", "confirmed": "The answer was worked out by code when this page was built.",
           "notOk": "The answer could not be confirmed. Fix the plan's check before using it.",
           "method": "Method", "print": "To print, use your browser's Print command. If you are viewing it in chat, open the file in a browser tab first."},
    "es": {"goal": "Objetivo", "success": "Cómo lo sabrá", "start": "Punto de partida", "benchmarks": "Estándares",
           "standards": "Estándares", "from": "De",
           "practices": "Razonamiento que se practica", "materials": "Materiales", "flow": "La lección", "min": "min",
           "ask": "Pregunte", "listen": "Escuche si", "skills": "Mapa de habilidades", "skillsNote": "Niveles: 0 no lo conoce, 1 lo ha oído, "
           "2 lo sigue, 3 lo hace con ayuda, 4 lo hace solo, 5 lo puede enseñar. Un nivel sube solo tras dos comprobaciones separadas, una de memoria.",
           "target": "meta", "mistakes": "Errores que vigilar", "seen": "Lo que verá", "move": "Qué hacer",
           "support": "Apoyo", "stretch": "Reto", "next": "Lo que sigue", "quickCheck": "Comprobación rápida al final", "answer": "Respuesta",
           "checking": "Calculando la respuesta.", "confirmed": "Un programa calculó y comprobó la respuesta al crear esta página.",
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
                       **{key: pair[_i] for table in (METHODS, WHO, PHASES) for key, pair in table.items()}}
# The words every plan page prints. The rest go with what a plan has: standards from a catalog, a standard from
# anywhere else, a grade that has a name where the others have a number.
SOME_PLANS = ("benchmarks", "standards", "from")
PAGE_WORDS = tuple(key for key in WORDS["en"] if key not in SOME_PLANS) + ("language", "grade", "highSchool")


def needed_words(plan, standards=False, practices=()):
    """The words this plan's page prints, in every language. Kindergarten and pre-K have names, so only their plans
    need those words, and a heading is needed only by a plan that has something to put under it. standards: whether
    it cites a standard from a catalog in [cite]; practices: the codes of the practices it cites there, each named in words."""
    used = [plan.get("method"), plan.get("who")] + [step.get("phase") for step in plan.get("step", [])] + list(practices)
    used += ["kindergarten"] if is_kindergarten(plan.get("grade")) else []
    used += ["preK"] if is_pre_k(plan.get("grade")) else []
    used += ["benchmarks"] if standards else []
    used += ["standards", "from"] if plan.get("standard") else []
    return list(dict.fromkeys(PAGE_WORDS + tuple(key for key in used if isinstance(key, str))))


def word(plan, lang, key):
    return (plan.get("words", {}).get(lang, {}) or {}).get(key) or BUILT_IN.get(lang, {}).get(key, "")


# TOML turns \f, \b and \t in a double-quoted string into control characters, so "\frac" would become a form feed.
_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")
_MATH = re.compile(r"\\\((.+?)\\\)", re.S)


class PlanError(Exception):
    """The plan does not hold together yet. The message says everything that needs fixing."""


def _order(phases, wanted):
    """True when the wanted phases each appear, in this order (by first appearance)."""
    if not all(phase in phases for phase in wanted):
        return False
    firsts = [phases.index(phase) for phase in wanted]
    return firsts == sorted(firsts)


# Every field a plan and its tables can have. Any other name is refused: a misspelled one would be left out without a word.
PLAN_FIELDS = ("format_version", "checker", "langs", "grade", "cite", "standard", "layout", "cover", "preview", "visual",
               "title", "goal", "success", "materials", "method",
               "who", "minutes", "start", "step", "subskill", "mistake", "support", "stretch", "check", "next", "words")
STEP_FIELDS = ("phase", "minutes", "do", "ask", "listen")
MISTAKE_FIELDS = ("seen", "move")
SUBSKILL_FIELDS = ("target", "start")          # and its name, in each of the plan's languages
VISUAL_FIELDS = ("caption", "figure", "image")
QUICK_FIELDS = ("text", "answer", "check", "cross_check", "show_as", "given", "figure", "unit", "letters")


def check(plan, base_dir=None):
    """Return the plan if it holds together. Otherwise raise PlanError listing everything to fix. Its format version is
    read first, and a plan written for another version is not read further. cited(plan) gives what it cites, each
    framework's codes."""
    _, said = format_version(plan, "The plan")
    if said:
        raise PlanError(f"- {said}")
    wrong = [lookup.legacy_field(field) for field in lookup.LEGACY_FIELDS if field in plan]
    wrong += unknown_fields({key: value for key, value in plan.items() if key not in lookup.LEGACY_FIELDS}, PLAN_FIELDS, "The plan")
    for name, fields in (("step", STEP_FIELDS), ("mistake", MISTAKE_FIELDS), ("visual", VISUAL_FIELDS)):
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

    if "checker" in plan and plan["checker"] not in CHECKERS:
        wrong.append('checker is "dsl" or left out: a check is written in the math engine\'s language (reference/math-engine.md), '
                     'and JavaScript checks are no longer run.')
    if "layout" in plan and plan["layout"] not in LAYOUTS:
        wrong.append(f"layout must be one of: {', '.join(LAYOUTS)}.")
    for img_field in ("cover", "preview"):
        if img_field in plan:
            try:
                plan[img_field] = pack_file.resolve_image(plan[img_field], base_dir, img_field, pack_file.IMAGE_BANNER_MAX_BYTES)
            except pack_file.PackError as error:
                wrong.append(str(error))

    if "visual" in plan:
        visuals = plan.get("visual")
        if not isinstance(visuals, list) or not 1 <= len(visuals) <= 3:
            wrong.append("visual holds 1 to 3 [[visual]] entries (each with caption plus either figure or image).")
        else:
            for number, vis in enumerate(visuals, 1):
                if not isinstance(vis, dict):
                    wrong.append(f"Visual {number} must be a table.")
                    continue
                text(vis.get("caption"), f"Visual {number} (caption)")
                has_fig, has_img = "figure" in vis, "image" in vis
                if has_fig == has_img:
                    wrong.append(f"Visual {number} needs either figure or image (not both or neither).")
                elif has_fig:
                    try:
                        pack_file.check_figure(vis["figure"], f"Visual {number}", langs)
                    except pack_file.PackError as error:
                        wrong.append(str(error))
                elif has_img:
                    try:
                        vis["image"] = pack_file.resolve_image(vis["image"], base_dir, f"Visual {number} (image)", pack_file.IMAGE_BANNER_MAX_BYTES)
                    except pack_file.PackError as error:
                        wrong.append(str(error))

    for name in ("title", "goal", "start", "support", "stretch", "next"):
        text(plan.get(name), name)
    for name in ("success", "materials"):
        text(plan.get(name), name, many=True)

    if not isinstance(plan.get("method"), str) or plan.get("method") not in METHODS:
        wrong.append(f"method must be one of: {', '.join(METHODS)}.")
    if not isinstance(plan.get("who"), str) or plan.get("who") not in WHO:
        wrong.append(f"who must be one of: {', '.join(WHO)}.")
    cite, said = lookup.citations(plan)
    wrong += said
    try:
        resolved = [entry for _, entries in lookup.resolve(cite) for entry in entries]
        mismatch = lookup.grade_and_citations(plan.get("grade"), cite, "the plan")
    except lookup.CatalogError as error:
        wrong.append(str(error))
        resolved, mismatch = [], None
    content = [entry for entry in resolved if entry["kind"] in lookup.CONTENT]
    practices = [entry["code"] for entry in resolved if entry["kind"] == "practice"]
    if not content and not plan.get("standard") and not said and not any(field in plan for field in lookup.LEGACY_FIELDS):
        wrong.append("The plan needs at least one standard it teaches to: a code in [cite] from a framework the kit has, or "
                     "a [[standard]] table for a standard from anywhere else, with from and text. A practice is how the "
                     "work is done, and is cited beside a standard, not in place of one.")
    if mismatch:
        wrong.append(mismatch)
    wrong += check_standards(plan.get("standard"))

    steps = plan.get("step") or []
    if not steps:
        wrong.append("The plan has no steps.")
    for number, step in enumerate(steps, 1):
        if not isinstance(step, dict):
            wrong.append(f"Step {number} must be a table.")
            continue
        if not isinstance(step.get("phase"), str) or step.get("phase") not in PHASES:
            wrong.append(f"Step {number}: phase must be one of: {', '.join(PHASES)}.")
        if not isinstance(step.get("minutes"), int) or step["minutes"] < 1:
            wrong.append(f"Step {number}: minutes must be a whole number of at least 1.")
        text(step.get("do"), f"Step {number} (do)")
        if "ask" in step:
            text(step["ask"], f"Step {number} (ask)", many=True)
        if "listen" in step:
            text(step["listen"], f"Step {number} (listen)")
    total = plan.get("minutes")
    added = sum(step.get("minutes", 0) for step in steps if isinstance(step, dict) and isinstance(step.get("minutes"), int))
    if not isinstance(total, int) or not 10 <= total <= 120:
        wrong.append("minutes, the length of the lesson, must be a whole number from 10 to 120.")
    elif steps and added != total:
        wrong.append(f"The steps add up to {added} minutes, but the lesson is {total}.")
    phases = [step.get("phase") for step in steps if isinstance(step, dict)]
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
    figure_template = None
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
        if "letters" in quick:
            try:
                pack_file.check_letters(quick, "The quick check")
            except pack_file.PackError as error:
                wrong.append(str(error))
        # Its given numbers, its picture and its unit, read as a pack reads a problem's. A place in its text is read
        # whether or not it gives any numbers: {given.name} with no given would print as it is written.
        if isinstance(quick.get("text"), dict):
            problem = {**quick, "id": "check", "level": "practice"}
            try:
                pack_file.check_unit(problem, "The quick check", langs)
                given = pack_file.check_given(problem, "The quick check", langs, written=("text",), kept_in=(), stated_in=("text",))
                pack_file.check_answer_places(problem, "The quick check", ())
                pack_file.write_given(problem, given, "The quick check")
                if "figure" in problem:
                    pack_file.check_figure(problem["figure"], "The quick check", langs)
                    quick["figure"] = problem["figure"]
                    figure_template = problem.get("_figure_template")
            except pack_file.PackError as error:
                wrong.append(str(error))

    # Only the quick check is filled in from what a check works out. A place anywhere else in the plan would print as
    # it is written, and {math} is refused across every printed and accessible field (including words and LaTeX).
    for where, value in strings({key: plan[key] for key in plan if key not in ("check", "words")}):
        found = re.search(r"\{\s*(given|kept|answer)\b[^{}]*\}", pack_file.strip_latex(value))
        if found:
            wrong.append(f"{where.lstrip('.')} has {found[0]}, a place that only the quick check ([check]) has filled in. "
                         "Write the number or the words themselves.")
            break
    for where, value in strings(plan):
        if where in (".check.check", ".check.cross_check"):
            continue
        found = pack_file.find_math_placeholder(value)
        if found:
            wrong.append(f"{where.lstrip('.')} has {found}, which nothing fills in, so it would print as it is written. "
                         "Write the math itself, in \\( \\).")
            break
    for _, value in strings(plan):
        if _CONTROL.search(value):
            wrong.append("Some text has a control character in it. Write LaTeX such as \\frac in single quotes ('...'), where a backslash stays a backslash.")
            break
    # Skip scanning base64 data URIs for privacy false positives.
    text_only = [s for _, s in strings(plan) if not s.startswith("data:image/")]
    stops = sorted({finding.kind for finding in privacy_scan.scan("\n".join(text_only)) if finding.stop})
    if stops:
        wrong.append(f"The plan has something that could identify a student or family ({', '.join(stops)}). Take it out.")

    for lang in langs:
        if lang in BUILT_IN:
            continue
        given = (plan.get("words") or {}).get(lang) or {}
        missing = [key for key in needed_words(plan, bool(content), practices)
                   if not (isinstance(given.get(key), str) and given[key].strip())]
        if missing:
            wrong.append(f"The kit does not ship its words in {lang}. Give them in [words.{lang}]; missing: {', '.join(missing)}.")
        elif "{}" not in given["grade"]:
            wrong.append(f"[words.{lang}] grade needs {{}} where the grade number goes.")

    if wrong:
        raise PlanError("\n".join(f"- {line}" for line in dict.fromkeys(wrong)))
    if figure_template is not None:
        quick["_figure_template"] = figure_template
    plan.setdefault("langs", ["en"])
    plan.setdefault("layout", "editorial")
    return plan


def cited(plan):
    """What a checked plan cites, each framework's codes, in [cite]."""
    return lookup.citations(plan)[0]


def load(path):
    try:
        with open(path, "rb") as file:
            plan = tomllib.load(file)
    except tomllib.TOMLDecodeError as error:
        raise PlanError(f"- {path} is not valid TOML. {error}") from None
    return check(plan, base_dir=Path(path).resolve().parent)


def quick_check(plan):
    """The quick check, shaped like a pack's problem, so the code that checks a pack checks it as the page is built; and every
    other line of the plan, whose math the same code reads."""
    quick = plan["check"]
    problem = {"id": "check", "level": "practice", "answer": quick["answer"], "check": quick["check"]}
    # With its text, the checks can also say when the check uses a number the question does not state.
    if isinstance(quick.get("text"), dict):
        problem["text"] = quick["text"]
    for key in ("show_as", "cross_check", "given", "figure", "unit", "letters", "_figure_template"):
        if key in quick:
            problem[key] = quick[key]
    out = {"langs": plan.get("langs", ["en"]), "problem": [problem], "lines": plan_lines(plan)}
    out["checker"] = "dsl"
    return out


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
    for number, vis in enumerate(plan.get("visual") or [], 1):
        add(f"Visual {number} (caption)", vis.get("caption"))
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


def _build_parts(plan):
    """Pre-render shared semantic fragments so every template displays 100% of what the teacher decided."""
    grade = plan.get("grade")

    def level_in(lang):
        if is_kindergarten(grade):
            return word(plan, lang, "kindergarten")
        if is_pre_k(grade):
            return word(plan, lang, "preK")
        if not grade:
            return None
        return word(plan, lang, "highSchool") if is_high_school(grade) else word(plan, lang, "grade").replace("{}", str(grade))

    def meta_list(lang):
        return [x for x in (level_in(lang), f"{plan['minutes']} {word(plan, lang, 'min')}",
                            word(plan, lang, plan["who"]), word(plan, lang, plan["method"])) if x]

    meta_line = _each(plan, lambda lang: " &middot; ".join(html.escape(x) for x in meta_list(lang)))
    meta_short = _each(plan, lambda lang: " &middot; ".join(
        html.escape(x) for x in (level_in(lang), f"{plan['minutes']} {word(plan, lang, 'min')}", word(plan, lang, plan["who"])) if x))
    method_text = _each(plan, lambda lang: html.escape(word(plan, lang, plan["method"])))

    # What the plan cites, framework by framework as the kit lists them: each framework's standards under its
    # heading, with their links, then each standard from a [[standard]] table, then every practice under the plan's word.
    groups = lookup.resolve(cited(plan))
    content = [(book, entry) for book, entries in groups for entry in entries if entry["kind"] in lookup.CONTENT]
    bench_codes = " &middot; ".join(
        [html.escape(entry["code"]) for _, entry in content]
        + [html.escape(s["code"]) for s in plan.get("standard", []) if s.get("code")]
    )

    def said_in_each(pick):
        """One text where it is the same in each of the plan's languages, as a standard's summary often is; else one
        element per language."""
        texts = {lang: pick(lang) for lang in plan["langs"]}
        return html.escape(texts[plan["langs"][0]]) if len(set(texts.values())) == 1 else _each(plan, lambda lang: html.escape(texts[lang]))

    benchmarks_list = ""
    for book, entries in groups:
        mine = [entry for entry in entries if entry["kind"] in lookup.CONTENT]
        if not mine:
            continue
        own = {lang: {"benchmarks": word(plan, lang, "benchmarks")} for lang in plan["langs"]}
        benchmarks_list += (
            f'<div class="plan-ref-block"><h3>{_each(plan, lambda lang: html.escape(lookup.heading(book, "standards", lang, own)))}</h3><ul class="ref-list">'
            + "".join(
                f'<li><a href="{html.escape(book.link(entry))}" target="_blank" rel="noopener"><b>{html.escape(entry["code"])}</b></a> '
                f'{said_in_each(lambda lang: book.summary(entry, lang))}</li>'
                for entry in mine
            )
            + "</ul></div>"
        )
    standards_list = ""
    if plan.get("standard"):
        standards_list = (
            f'<div class="plan-ref-block"><h3>{_words(plan, "standards")}</h3><ul class="ref-list">'
            + "".join(
                f'<li>{"<b>" + html.escape(g["code"]) + "</b> " if g.get("code") else ""}{html.escape(g["text"])} '
                f'<small class="from">{_words(plan, "from")}: {html.escape(g["from"])}</small></li>'
                for g in plan.get("standard", [])
            )
            + "</ul></div>"
        )
    practices = [(book, entry) for book, entries in groups for entry in entries if entry["kind"] == "practice"]
    practices_list = ""
    if practices:
        practices_list = (
            f'<div class="plan-ref-block"><h3>{_words(plan, "practices")}</h3><ul class="ref-list">'
            + "".join(f'<li><b>{html.escape(entry["code"])}</b> '
                      f'{_each(plan, lambda lang: html.escape(word(plan, lang, entry["code"]) or book.summary(entry, lang)))}</li>'
                      for book, entry in practices)
            + "</ul></div>"
        )
    refs_html = f'<div class="plan-refs">{benchmarks_list}{standards_list}{practices_list}</div>'

    steps = []
    cum = 0
    for idx, step in enumerate(plan["step"], 1):
        ask_html = ""
        if "ask" in step:
            ask_html = (
                f'<div class="step-ask"><span class="cue-lbl">{_words(plan, "ask")}</span>'
                + _each(plan, lambda lang: "<ul>" + "".join(f"<li>{_rich(q)}</li>" for q in step["ask"][lang]) + "</ul>", "div")
                + "</div>"
            )
        listen_html = ""
        if "listen" in step:
            listen_html = f'<p class="step-listen"><span class="cue-lbl">{_words(plan, "listen")}</span> {_each(plan, _t(step["listen"]))}</p>'
        steps.append({
            "num": f"{idx:02d}",
            "clock": f"00:{cum:02d}",
            "minutes": step["minutes"],
            "phase": step["phase"],
            "phase_html": _words(plan, step["phase"]),
            "min_html": _words(plan, "min"),
            "do_html": _each(plan, _t(step["do"]), "p"),
            "ask_html": ask_html,
            "listen_html": listen_html,
        })
        cum += step["minutes"]

    skills_html = ""
    if plan.get("subskill"):
        skills_html = (
            f'<section class="plan-part plan-skills"><h2>{_words(plan, "skills")}</h2>'
            f'<p class="skills-note">{_words(plan, "skillsNote")}</p><table class="skills"><tbody>'
            + "".join(
                f'<tr><td>{_each(plan, _t(s))}</td><td class="level">'
                f'{"".join("<i class=on></i>" if n < s.get("target", 4) else "<i></i>" for n in range(5))}'
                f' <small>{_words(plan, "target")} {s.get("target", 4)}/5</small></td></tr>'
                for s in plan["subskill"]
            )
            + "</tbody></table></section>"
        )

    mistakes_html = "".join(
        f'<div class="mistake-item">'
        f'<p class="mistake-seen"><span class="sr-cue">{_words(plan, "seen")}:</span> {_each(plan, _t(m["seen"]))}</p>'
        f'<p class="mistake-move"><span class="sr-cue">{_words(plan, "move")}:</span> {_each(plan, _t(m["move"]))}</p>'
        f"</div>"
        for m in plan["mistake"]
    )

    given = plan["check"].get("given") or {}
    def filled(lang):
        return _rich(re.sub(
            r"\{given\.([a-z][a-z0-9_]*)\}",
            lambda place: ", ".join(map(str, given[place[1]])) if isinstance(given.get(place[1]), list)
            else str(given.get(place[1], place[0])) if not isinstance(given.get(place[1]), dict)
            else str(given[place[1]].get(lang, place[0])),
            plan["check"]["text"][lang],
        ))
    exit_section = (
        f'<section class="plan-part plan-exit">'
        f'<h2>{_words(plan, "quickCheck")}</h2>'
        f'<div id="kit-plan-quick"><p>{_each(plan, filled)}</p></div>'
        f'<div class="exit-foot">'
        f'<p id="kit-plan-answer" hidden><b>{_words(plan, "answer")}:</b> <span id="kit-plan-answer-value"></span></p>'
        f'<p id="kit-plan-status" class="status">{_words(plan, "checking")}</p>'
        f'</div></section>'
    )

    visuals = []
    for idx, vis in enumerate(plan.get("visual") or []):
        if "image" in vis:
            media = f'<img class="visual-img" src="{html.escape(vis["image"])}" alt="">'
        else:
            media = f'<div class="plan-visual-fig" data-kit-visual="{idx}"></div>'
        visuals.append(f'<figure class="visual-plate">{media}<figcaption>{_each(plan, _t(vis["caption"]))}</figcaption></figure>')

    toggle = ""
    if len(plan["langs"]) == 2:
        names = [(lang, word(plan, lang, "language")) for lang in plan["langs"]] + [("both", " + ".join(plan["langs"]).upper())]
        toggle = (
            '<div class="kit-seg plan-lang" role="group" aria-label="Language">'
            + "".join(f'<button type="button" data-lang="{code}">{html.escape(name)}</button>' for code, name in names)
            + "</div>"
        )

    title_alt = html.escape(plan["title"][plan["langs"][0]])
    cover_html = f'<img class="cover-art" src="{html.escape(plan["cover"])}" alt="{title_alt}">' if plan.get("cover") else ""
    preview_html = f'<img class="preview-art" src="{html.escape(plan["preview"])}" alt="{title_alt}">' if plan.get("preview") else ""

    return {
        "title": _each(plan, _t(plan["title"])),
        "goal": _each(plan, _t(plan["goal"])),
        "success": _lines(plan, plan["success"]),
        "materials": _lines(plan, plan["materials"]),
        "start": _each(plan, _t(plan["start"])),
        "support": _each(plan, _t(plan["support"])),
        "stretch": _each(plan, _t(plan["stretch"])),
        "next": _each(plan, _t(plan["next"])),
        "meta_line": meta_line,
        "meta_short": meta_short,
        "method_text": method_text,
        "bench_codes": bench_codes,
        "steps": steps,
        "skills": skills_html,
        "mistakes": mistakes_html,
        "exit": exit_section,
        "refs": refs_html,
        "visuals": visuals,
        "toggle": toggle,
        "cover": cover_html,
        "preview": preview_html,
        "total_min": f'{plan["minutes"]} {_words(plan, "min")}',
    }


def _render_step_list(steps, variant="editorial"):
    out = []
    for s in steps:
        if variant == "editorial":
            out.append(
                f'<div class="step-item">'
                f'<div class="step-top"><span class="step-m">{s["minutes"]}m</span><span class="step-p">{s["phase_html"]}</span></div>'
                f'<div class="step-do">{s["do_html"]}</div>{s["ask_html"]}{s["listen_html"]}</div>'
            )
        elif variant == "guide":
            out.append(
                f'<div class="step-item">'
                f'<div class="step-top"><span class="step-m">{s["minutes"]} {s["min_html"]}</span><span class="step-p">{s["phase_html"]}</span></div>'
                f'<div class="step-do">{s["do_html"]}</div>{s["ask_html"]}{s["listen_html"]}</div>'
            )
        else:
            out.append(
                f'<div class="step-item">'
                f'<div class="step-top"><span class="step-m">{s["minutes"]}m</span><span class="step-p">{s["phase_html"]}</span></div>'
                f'<div class="step-do">{s["do_html"]}</div>{s["ask_html"]}{s["listen_html"]}</div>'
            )
    return "".join(out)


def _body_editorial(plan, p):
    """Editorial Magazine Monograph: 3 spacious portrait sheets on warm paper, zero borders."""
    pacing_rows = "".join(
        f'<li><span class="pace-m">{s["minutes"]}m</span> <span class="pace-p">{s["phase_html"]}</span></li>'
        for s in p["steps"]
    )
    has_plates = bool(p["visuals"] or p["preview"])
    side_plates = "".join(p["visuals"])
    if p["preview"] and not p["visuals"]:
        side_plates = f'<figure class="visual-plate">{p["preview"]}</figure>'

    if has_plates:
        p2_content = (
            f'<div class="ed-script-grid">'
            f'<div class="ed-steps">{_render_step_list(p["steps"], "editorial")}{p["skills"]}</div>'
            f'<aside class="ed-plates">{side_plates}'
            f'<div class="ed-adapt">'
            f'<section class="plan-part"><h2>{_words(plan, "support")}</h2><p>{p["support"]}</p></section>'
            f'<section class="plan-part"><h2>{_words(plan, "stretch")}</h2><p>{p["stretch"]}</p></section>'
            f'</div></aside></div>'
        )
        p3_adapt = ""
    else:
        p2_content = (
            f'<div class="ed-steps ed-steps-wide">{_render_step_list(p["steps"], "editorial")}</div>'
            f'{p["skills"]}'
        )
        p3_adapt = (
            f'<div class="ed-cols2 ed-adapt-row">'
            f'<section class="plan-part"><h2>{_words(plan, "support")}</h2><p>{p["support"]}</p></section>'
            f'<section class="plan-part"><h2>{_words(plan, "stretch")}</h2><p>{p["stretch"]}</p></section>'
            f'</div>'
        )

    return f"""<div class="kit-wrap plan plan-layout-editorial">
  <article class="plan-page ed-cover">
    <div class="page-main">
      <div class="page-top"><span class="kicker">{p["meta_line"]}</span><div class="top-right"><span class="kicker muted">{p["bench_codes"]}</span>{p["toggle"]}</div></div>
      <h1>{p["title"]}</h1>
      <p class="goal-deck"><span class="sr-cue">{_words(plan, "goal")}:</span> {p["goal"]}</p>
      {p["cover"]}
      <div class="ed-brief-grid">
        <section class="plan-part"><h2>{_words(plan, "success")}</h2>{p["success"]}</section>
        <section class="plan-part"><h2>{_words(plan, "materials")}</h2>{p["materials"]}</section>
        <section class="plan-part"><h2>{_words(plan, "flow")}</h2><ul class="pace-list">{pacing_rows}</ul></section>
      </div>
    </div>
    <footer class="page-foot"><span><span class="sr-cue">{_words(plan, "start")}:</span> {p["start"]}</span><span>01</span></footer>
  </article>

  <article class="plan-page ed-flow">
    <div class="page-main">
      <div class="page-top"><span class="kicker">{_words(plan, "flow")}</span><span class="kicker muted">{p["total_min"]}</span></div>
      {p2_content}
    </div>
    <footer class="page-foot"><span>{p["title"]}</span><span>02</span></footer>
  </article>

  <article class="plan-page ed-close">
    <div class="page-main">
      <div class="page-top"><span class="kicker">{_words(plan, "mistakes")}</span><span class="kicker muted">{p["bench_codes"]}</span></div>
      <section class="plan-part ed-mistakes"><h2>{_words(plan, "mistakes")}</h2><div class="mistakes-list">{p["mistakes"]}</div></section>
      {p3_adapt}
      <div class="ed-exit-plate">{p["exit"]}</div>
      {p["refs"]}
    </div>
    <footer class="page-foot"><span><b>{_words(plan, "next")}:</b> {p["next"]}</span><span>03</span></footer>
  </article>
  <p class="kit-print">{_words(plan, "print")}</p>
</div>"""


def _body_guide(plan, p):
    """Apple Education Teacher Guide: 3 airy landscape 11x8.5 spreads on crisp white, zero borders."""
    toc_rows = "".join(
        f'<div class="toc-row"><span class="toc-m">{s["minutes"]} {s["min_html"]}</span>'
        f'<span class="toc-p">{s["phase_html"]}</span><span class="toc-c">{s["clock"]}</span></div>'
        for s in p["steps"]
    )
    split = max(1, (len(p["steps"]) + 1) // 2)
    first_half, second_half = p["steps"][:split], p["steps"][split:]

    skills_placed = False
    if len(p["visuals"]) >= 2:
        p2_body = (
            f'<div class="g-act-grid">'
            f'<div>{_render_step_list(first_half, "guide")}</div>'
            f'<div class="g-plate-wrap">{p["visuals"][0]}</div>'
            f'</div>'
            f'<div class="g-act-grid g-act-second">'
            f'<div class="g-plate-wrap g-plate-warm">{p["visuals"][1]}</div>'
            f'<div>{_render_step_list(second_half, "guide")}</div>'
            f'</div>'
        )
    elif len(p["visuals"]) == 1 or p["preview"]:
        single_visual = p["visuals"][0] if p["visuals"] else f'<figure class="visual-plate">{p["preview"]}</figure>'
        p2_body = (
            f'<div class="g-act-grid">'
            f'<div>{_render_step_list(p["steps"], "guide")}</div>'
            f'<div class="g-plate-wrap">{single_visual}</div>'
            f'</div>'
        )
    else:
        # The skill map closes the second column, under the later steps, so a plan with many subskills keeps the sheet.
        p2_body = (
            f'<div class="g-act-grid g-two-col-steps">'
            f'<div>{_render_step_list(first_half, "guide")}</div>'
            f'<div>{_render_step_list(second_half, "guide")}{p["skills"]}</div>'
            f'</div>'
        )
        skills_placed = True

    return f"""<div class="kit-wrap plan plan-layout-guide">
  <article class="plan-page g-cover{' g-has-art' if p['cover'] else ''}">
    {p["cover"]}
    <div class="g-p1-body">
      <div class="g-p1-left">
        <div class="g-eyebrow-row"><span class="g-eyebrow">{p["meta_line"]}</span>{p["toggle"]}</div>
        <h1>{p["title"]}</h1>
        <p class="goal-deck"><span class="sr-cue">{_words(plan, "goal")}:</span> {p["goal"]}</p>
        <div class="g-prep-cols">
          <section class="plan-part"><h2>{_words(plan, "materials")}</h2>{p["materials"]}</section>
          <section class="plan-part"><h2>{_words(plan, "success")}</h2>{p["success"]}</section>
        </div>
      </div>
      <div class="g-p1-right">
        <section class="plan-part"><h2>{_words(plan, "flow")} &middot; {p["total_min"]}</h2><div class="g-toc">{toc_rows}</div></section>
        <p class="g-start-note">{p["bench_codes"]}<br><span class="sr-cue">{_words(plan, "start")}:</span> {p["start"]}</p>
      </div>
    </div>
  </article>

  <article class="plan-page g-spread">
    <div class="page-main">
      <div class="g-nav"><h2>{_words(plan, "flow")}</h2><span class="g-eyebrow">{p["total_min"]}</span></div>
      {p2_body}
      {'' if skills_placed else p["skills"]}
    </div>
    <footer class="page-foot"><span>{p["title"]}</span><span>2</span></footer>
  </article>

  <article class="plan-page g-spread">
    <div class="page-main">
      <div class="g-nav"><h2>{_words(plan, "mistakes")} &amp; {_words(plan, "quickCheck")}</h2><span class="g-eyebrow">{p["bench_codes"]}</span></div>
      <div class="g-close-grid">
        <div>
          <section class="plan-part"><h2>{_words(plan, "mistakes")}</h2><div class="mistakes-list">{p["mistakes"]}</div></section>
          <div class="g-prep-cols g-adapt-cols">
            <section class="plan-part"><h2>{_words(plan, "support")}</h2><p>{p["support"]}</p></section>
            <section class="plan-part"><h2>{_words(plan, "stretch")}</h2><p>{p["stretch"]}</p></section>
          </div>
          {p["refs"]}
        </div>
        <div class="g-exit-plate">{p["exit"]}</div>
      </div>
    </div>
    <footer class="page-foot"><span><b>{_words(plan, "next")}:</b> {p["next"]}</span><span>3</span></footer>
  </article>
  <p class="kit-print">{_words(plan, "print")}</p>
</div>"""


def _body_edition(plan, p):
    """Amplify-inspired Teacher Edition: 3 airy portrait sheets (At a Glance, Annotated Script, Diagnostics & Exit Key)."""
    # Group lesson steps into 3 natural visual pacing phases for the Page 1 glance strip.
    steps = p["steps"]
    exit_step = steps[-1:]
    body_steps = steps[:-1]
    launch_steps = [s for s in body_steps if s["phase"] in ("open", "review", "diagnose")]
    core_steps = [s for s in body_steps if s["phase"] not in ("open", "review", "diagnose")]
    if not launch_steps and body_steps:
        launch_steps, core_steps = body_steps[:1], body_steps[1:]
    if not core_steps and len(launch_steps) > 1:
        core_steps, launch_steps = launch_steps[1:], launch_steps[:1]

    def sum_min(group):
        return sum(s["minutes"] for s in group)

    def summarize_group(group):
        return "".join(f'<div class="g-mini-step"><b>{s["phase_html"]}</b> ({s["minutes"]}m)</div>' for s in group)

    thumb_launch = p["cover"] if p["cover"] else ""
    thumb_core = p["preview"] if p["preview"] else (p["visuals"][0] if p["visuals"] else "")
    thumb_exit = '<div class="g-exit-thumb"><div class="plan-visual-fig" data-kit-quick-thumb="1"></div></div>' if plan["check"].get("figure") else ""

    # Page 2 right-side visual panel: student sheet preview + optional visual anchor plate, never squished with exit/standards.
    right_blocks = []
    if p["preview"]:
        right_blocks.append(f'<div class="ed2-sheet-preview">{p["preview"]}</div>')
    if p["visuals"]:
        anchor = p["visuals"][1] if (p["preview"] and len(p["visuals"]) >= 2) else p["visuals"][0]
        right_blocks.append(f'<div class="ed2-anchor">{anchor}</div>')
        if not p["preview"] and len(p["visuals"]) >= 2:
            right_blocks.append(f'<div class="ed2-anchor ed2-anchor-cool">{p["visuals"][1]}</div>')
    p2_right_html = "".join(right_blocks)

    return f"""<div class="kit-wrap plan plan-layout-edition">
  <article class="plan-page ed2-page">
    <header class="ed2-band">
      <div>
        <div class="ed2-kicker">{p["meta_short"]}</div>
        <h1>{p["title"]}</h1>
      </div>
      <div class="ed2-band-right"><div class="ed2-meta-r">{p["method_text"]}<br>{p["bench_codes"]}</div>{p["toggle"]}</div>
    </header>
    <div class="ed2-pad">
      <div class="page-main">
        <section class="plan-part ed2-goal-bar"><h2>{_words(plan, "goal")}</h2><p class="goal-txt">{p["goal"]}</p></section>
        <div class="ed2-glance">
          <div class="ed2-col ed2-warm">
            <div><div class="ed2-col-head"><strong>{launch_steps[0]["phase_html"] if launch_steps else _words(plan, "flow")}</strong><span>{sum_min(launch_steps)}m</span></div>{summarize_group(launch_steps)}</div>
            {thumb_launch}
          </div>
          <div class="ed2-col ed2-main">
            <div><div class="ed2-col-head"><strong>{core_steps[0]["phase_html"] if core_steps else _words(plan, "flow")}</strong><span>{sum_min(core_steps)}m</span></div>{summarize_group(core_steps)}</div>
            {thumb_core}
          </div>
          <div class="ed2-col ed2-exit">
            <div><div class="ed2-col-head"><strong>{exit_step[0]["phase_html"]}</strong><span>{sum_min(exit_step)}m</span></div>{summarize_group(exit_step)}</div>
            {thumb_exit}
          </div>
        </div>
        <div class="ed2-cols2 ed2-p1-prep">
          <section class="plan-part"><h2>{_words(plan, "success")}</h2>{p["success"]}</section>
          <div>
            <section class="plan-part ed2-check-list"><h2>{_words(plan, "materials")}</h2>{p["materials"]}</section>
            <section class="plan-part ed2-mt"><h2>{_words(plan, "start")}</h2><p class="muted-p">{p["start"]}</p></section>
          </div>
        </div>
      </div>
      <footer class="page-foot"><span>{p["title"]}</span><span>1 / 3</span></footer>
    </div>
  </article>

  <article class="plan-page ed2-page">
    <header class="ed2-band ed2-band-sm">
      <div><div class="ed2-kicker">{_words(plan, "flow")}</div><h2 class="ed2-p2-h">{p["title"]}</h2></div>
      <div class="ed2-band-right"><div class="ed2-meta-r">{p["total_min"]} &middot; {p["method_text"]}</div></div>
    </header>
    <div class="ed2-pad">
      <div class="page-main">
        <div class="ed2-p2-grid{' ed2-no-preview' if not p2_right_html else ''}">
          <div>
            {_render_step_list(p["steps"], "edition")}
            {p["skills"]}
          </div>
          {f'<div class="ed2-p2-right">{p2_right_html}</div>' if p2_right_html else ""}
        </div>
      </div>
      <footer class="page-foot"><span>{p["title"]}</span><span>2 / 3</span></footer>
    </div>
  </article>

  <article class="plan-page ed2-page">
    <header class="ed2-band ed2-band-sm">
      <div><div class="ed2-kicker">{_words(plan, "mistakes")} &amp; {_words(plan, "quickCheck")}</div><h2 class="ed2-p2-h">{p["title"]}</h2></div>
      <div class="ed2-band-right"><div class="ed2-meta-r">{p["bench_codes"]}</div></div>
    </header>
    <div class="ed2-pad">
      <div class="page-main">
        <section class="plan-part ed2-p3-mistakes"><h2>{_words(plan, "mistakes")}</h2><div class="mistakes-list ed2-mistakes-rows">{p["mistakes"]}</div></section>
        <div class="ed2-cols2 ed2-p3-diff">
          <section class="plan-part ed2-diff-box ed2-diff-sup"><h2>{_words(plan, "support")}</h2><p>{p["support"]}</p></section>
          <section class="plan-part ed2-diff-box ed2-diff-str"><h2>{_words(plan, "stretch")}</h2><p>{p["stretch"]}</p></section>
        </div>
        <div class="ed2-exit-panel">{p["exit"]}</div>
        {p["refs"]}
      </div>
      <footer class="page-foot"><span><b>{_words(plan, "next")}:</b> {p["next"]}</span><span>3 / 3</span></footer>
    </div>
  </article>
  <p class="kit-print">{_words(plan, "print")}</p>
</div>"""


def body(plan, layout=None):
    chosen = layout or plan.get("layout") or "editorial"
    if chosen not in LAYOUTS:
        raise PlanError(f"- layout must be one of: {', '.join(LAYOUTS)}.")
    parts = _build_parts(plan)
    if chosen == "guide":
        return _body_guide(plan, parts)
    if chosen == "edition":
        return _body_edition(plan, parts)
    return _body_editorial(plan, parts)


def _drawn(data):
    """Check the plan's quick check and the math in its words, and draw its quick check, pictures and answer, as
    check_answers.mjs --plan-page does: the page carries what was drawn and none of the engine that drew it."""
    cmd = ["node", str(HERE / "check_answers.mjs"), "--plan-page"]
    try:
        done = subprocess.run(cmd, input=json.dumps(data, ensure_ascii=False), capture_output=True, text=True, timeout=600)
        found = json.loads(done.stdout)
    except (OSError, subprocess.TimeoutExpired, ValueError) as error:
        raise PlanError(f"- The quick check is checked when the page is built, and it could not be: {error}") from None
    if "page" not in found:
        raise PlanError(f"- The page could not be drawn: {' '.join(found.get('said', []))}")
    return found["page"]


def build(path, fragment=False, layout=None):
    plan = load(path)
    chosen = layout or plan.get("layout") or "editorial"
    if chosen not in LAYOUTS:
        raise PlanError(f"- layout must be one of: {', '.join(LAYOUTS)}.")
    title = plan["title"][plan["langs"][0]]
    visual_figs = [vis.get("figure") if "figure" in vis else None for vis in (plan.get("visual") or [])]
    quick = quick_check(plan)
    data = {
        "langs": plan["langs"],
        "layout": chosen,
        "words": {lang: {key: word(plan, lang, key) for key in ("checking", "confirmed", "notOk")} for lang in plan["langs"]},
        "visuals": visual_figs,
        **quick,
    }
    data["drawn"] = _drawn(data)
    pack_file.forget_figure_templates(data)
    scripts = [f"<script>{_code_safe((WEB / name).read_text(encoding='utf-8'))}</script>" for name in PARTS]
    page_size = "11in 8.5in" if chosen == "guide" else "8.5in 11in"
    head = "\n".join([
        f"<title>{html.escape(title)}</title>",
        '<link rel="preconnect" href="https://fonts.googleapis.com">',
        '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
        f'<link rel="stylesheet" href="{LAYOUT_FONTS[chosen]}">',
        f"<style>{(WEB / 'app.css').read_text(encoding='utf-8')}\n{(WEB / 'plan.css').read_text(encoding='utf-8')}\n"
        + f"@page {{ size: {page_size}; margin: 0; }}\n"
        + "".join(f':root[data-lang="{lang}"] .plan [lang]:not([lang="{lang}"]) {{ display: none; }}\n' for lang in plan["langs"])
        + "</style>",
    ])
    page = "\n".join([body(plan, layout=chosen), f'<script type="application/json" id="kit-plan">{_json_safe(json.dumps(data, ensure_ascii=False))}</script>', *scripts])
    if fragment:
        return head + "\n" + page + "\n"
    # The plan opens in its first language; plan.js keeps the document's language in step as it is switched.
    return (f'<!doctype html>\n<html lang="{html.escape(plan["langs"][0])}">\n<head>\n<meta charset="utf-8">\n'
            '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
            f"{head}\n</head>\n<body>\n{page}\n</body>\n</html>\n")


def schema():
    """Return the live lesson plan schema derived directly from the validator's constants."""
    return {
        "who": list(WHO),
        "methods": list(METHODS),
        "layouts": list(LAYOUTS),
        "checkers": list(CHECKERS),
        "phases": list(PHASES),
        "format_versions": list(lookup.FORMAT_VERSIONS),
        "cite": {"frameworks": pack_file.installed_frameworks(), "example": {lookup.FLORIDA: ["MA.6.AR.1.1", "MA.K12.MTR.6.1"]},
                 "needs": "a content standard: a standard or access point in [cite], or a [[standard]] table"},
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
        "visual_fields": list(VISUAL_FIELDS),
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
    parser.add_argument("--layout", choices=LAYOUTS, help="build: override layout template (editorial, guide, or edition)")
    parser.add_argument("--fragment", action="store_true", help="build: write the page as an artifact, with no <html>, <head> or <body>")
    options = parser.parse_args(arguments)
    try:
        if options.command == "check":
            plan = load(options.plan)
            print(f"The plan holds together: {len(plan['step'])} steps, {plan['minutes']} minutes. "
                  "Its quick check's answer is worked out when its page is built.")
            return 0
        page = build(options.plan, options.fragment, layout=options.layout)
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
