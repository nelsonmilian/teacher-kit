"""Turn a confirmed pack into a printable worksheet and a separate answer key.

    python3 make_worksheet.py PACK.toml --out FOLDER --lang en|es|both

Every answer is checked first. If any check disagrees, no page is written.
The answer printed on the key is produced by code from the checked value.
"""
from __future__ import annotations

import argparse
import html
import re
import sys
from pathlib import Path

import check_pack
from check_pack import PackError


class NotConfirmed(Exception):
    """At least one answer in the pack was not confirmed, so no pages were made."""


LANGUAGES = {"en": ("en",), "es": ("es",), "both": ("en", "es")}

WORDS = {
    "en": {
        "worksheet": "Worksheet", "key": "Answer key", "name": "Name", "date": "Date", "answer": "Answer",
        "hint": "Hint", "gap": "What this set works on", "grade": "Grade {} content",
        "benchmarks": "Florida B.E.S.T. benchmarks", "solution": "One way to solve it",
        "practice": "Practice", "stretch": "Stretch", "challenge": "Challenge",
        "confirmed": "Every answer on this key was worked out by a program and matched before this page was made. "
                     "The wording of the problems was not checked by a program. Read each one before you hand it out.",
    },
    "es": {
        "worksheet": "Hoja de trabajo", "key": "Clave de respuestas", "name": "Nombre", "date": "Fecha",
        "answer": "Respuesta", "hint": "Pista", "gap": "Lo que se practica en este conjunto",
        "grade": "Contenido de grado {}", "benchmarks": "Puntos de referencia B.E.S.T. de Florida",
        "solution": "Una manera de resolverlo",
        "practice": "Práctica", "stretch": "Un paso más", "challenge": "Reto",
        "confirmed": "Un programa calculó y comprobó cada respuesta de esta clave antes de crear esta página. "
                     "Ningún programa revisó la redacción de los problemas. Lea cada uno antes de entregarlo.",
    },
}

STYLE = """
body { font: 13pt/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; color: #111; max-width: 50rem; margin: 2rem auto; padding: 0 1.5rem; }
h1 { font-size: 1.5rem; margin: 0 0 .2rem; text-wrap: balance; }
.kind { color: #555; margin: 0 0 1rem; }
.who { display: flex; gap: 2rem; margin: 0 0 1.5rem; }
.who span { flex: 1; border-bottom: 1px solid #111; padding-bottom: .1rem; }
ol.problems { padding-left: 1.4rem; }
li.problem { margin-bottom: 1.2rem; break-inside: avoid; }
.level { font-size: .8rem; letter-spacing: .06em; text-transform: uppercase; color: #555; margin: 0; }
.cols { display: grid; grid-template-columns: repeat(var(--languages), 1fr); gap: 0 2rem; }
.cols p { margin: .2rem 0; }
.space { min-height: 8rem; }
.answer { font-weight: 650; }
.hints { margin: .2rem 0; padding-left: 1.2rem; color: #333; }
.note { border-top: 1px solid #999; margin-top: 2rem; padding-top: .6rem; font-size: .85rem; color: #444; }
.frac { display: inline-flex; flex-direction: column; vertical-align: middle; text-align: center; font-size: .82em; line-height: 1.15; margin: 0 .15em; }
.frac span:first-child { border-bottom: 1.5px solid currentColor; padding: 0 .25em; }
.frac span:last-child { padding: 0 .25em; }
@media print { body { margin: 0; max-width: none; } }
"""

# A fraction such as 3/5, with an optional whole number in front (1 2/5). Dates such as 3/14/2016 are left alone.
_FRACTION = re.compile(r"(?<![\d/.])(?:(\d+) )?(\d+)/(\d+)(?![\d/])")


def stack_fractions(text):
    """Make text safe for a web page, and write each fraction the way school does: one number over the other."""
    def stacked(match):
        whole, top, bottom = match.groups()
        return f'{whole or ""}<span class="frac"><span>{top}</span><span>{bottom}</span></span>'
    return _FRACTION.sub(stacked, html.escape(text, quote=False))


def _words(pack, languages):
    """Make sure the pack has everything the pages need in each language asked for."""
    for problem in pack["problem"]:
        for language in languages:
            if not problem.get("text", {}).get(language):
                raise PackError(f"Problem {problem['id']} has no text in {language}.")
            if len(problem.get("hints", {}).get(language, [])) != 3:
                raise PackError(f"Problem {problem['id']} needs three hints in {language}.")


def _in_each(languages, pick):
    """One paragraph per language, side by side when there are two."""
    cells = "".join(f'<p lang="{language}">{pick(language)}</p>' for language in languages)
    return f'<div class="cols">{cells}</div>'


def _answer(problem, language):
    value = check_pack.parse_answer(problem["answer"])
    unit = problem.get("unit", {}).get(language, "")
    shown = stack_fractions(check_pack.show(value, problem.get("show_as")))
    return shown + (" " + html.escape(unit, quote=False) if unit else "")


def _page(pack, languages, kind, body, fallback_title):
    title = " / ".join(pack.get("title", {}).get(language, fallback_title) for language in languages)
    heading = " / ".join(WORDS[language][kind] for language in languages)
    if "grade" in pack:
        heading += " · " + " / ".join(WORDS[language]["grade"].format(pack["grade"]) for language in languages)
    return (
        f'<!doctype html>\n<html lang="{languages[0]}">\n<head>\n<meta charset="utf-8">\n'
        f'<meta name="viewport" content="width=device-width, initial-scale=1">\n'
        f"<title>{html.escape(title)} · {html.escape(heading)}</title>\n<style>{STYLE}</style>\n</head>\n"
        f'<body style="--languages: {len(languages)}">\n<h1>{stack_fractions(title)}</h1>\n'
        f'<p class="kind">{html.escape(heading)}</p>\n{body}\n</body>\n</html>\n'
    )


def _worksheet(pack, languages, fallback_title):
    who = "".join(f"<span>{' / '.join(WORDS[language][label] for language in languages)}</span>" for label in ("name", "date"))
    items = []
    for problem in pack["problem"]:
        level = " / ".join(WORDS[language][problem["level"]] for language in languages)
        text = _in_each(languages, lambda language: stack_fractions(problem["text"][language]))
        items.append(f'<li class="problem"><p class="level">{level}</p>{text}<div class="space"></div></li>')
    body = f'<p class="who">{who}</p>\n<ol class="problems">\n' + "\n".join(items) + "\n</ol>"
    return _page(pack, languages, "worksheet", body, fallback_title)


def _answer_key(pack, languages, fallback_title):
    parts = []
    if pack.get("focus"):
        gap = _in_each(languages, lambda language: f"<strong>{WORDS[language]['gap']}:</strong> "
                       + stack_fractions(pack["focus"].get(language, "")))
        parts.append(gap)
    if pack.get("benchmarks"):
        label = " / ".join(WORDS[language]["benchmarks"] for language in languages)
        parts.append(f"<p><strong>{label}:</strong> {html.escape(', '.join(pack['benchmarks']))}</p>")
    items = []
    for problem in pack["problem"]:
        level = " / ".join(WORDS[language][problem["level"]] for language in languages)
        text = _in_each(languages, lambda language: stack_fractions(problem["text"][language]))
        answer = _in_each(languages, lambda language: f'<span class="answer">{WORDS[language]["answer"]}: '
                          f"{_answer(problem, language)}</span>")
        hints = _in_each(languages, lambda language: "".join(
            f"<span>{WORDS[language]['hint']} {number}: {stack_fractions(hint)}</span><br>"
            for number, hint in enumerate(problem["hints"][language], 1)))
        solution = ""
        if problem.get("solution"):
            solution = _in_each(languages, lambda language: f"<em>{WORDS[language]['solution']}:</em> "
                                + stack_fractions(problem["solution"].get(language, "")))
        items.append(f'<li class="problem"><p class="level">{level}</p>{text}{answer}'
                     f'<div class="hints">{hints}</div>{solution}</li>')
    parts.append('<ol class="problems">\n' + "\n".join(items) + "\n</ol>")
    parts.append('<div class="note">' + _in_each(languages, lambda language: WORDS[language]["confirmed"]) + "</div>")
    return _page(pack, languages, "key", "\n".join(parts), fallback_title)


def build(pack_path, out_folder, lang="en"):
    """Check the pack, then write worksheet.html and answer-key.html. Return the two paths."""
    languages = LANGUAGES[lang]
    pack = check_pack.load_pack(pack_path)
    failed = [result for result in check_pack.check_file(pack_path) if not result.ok]
    if failed:
        lines = [f"{result.id}: {' '.join(result.notes)}" for result in failed]
        raise NotConfirmed("No pages were made. These answers were not confirmed:\n" + "\n".join(lines))
    _words(pack, languages)
    fallback_title = Path(pack_path).stem.replace("-", " ").capitalize()
    pages = {
        "worksheet.html": _worksheet(pack, languages, fallback_title),
        "answer-key.html": _answer_key(pack, languages, fallback_title),
    }
    out_folder = Path(out_folder)
    out_folder.mkdir(parents=True, exist_ok=True)
    for name, page in pages.items():
        (out_folder / name).write_text(page, encoding="utf-8")
    return [out_folder / name for name in pages]


def main(arguments):
    parser = argparse.ArgumentParser(description="Turn a confirmed pack into a worksheet and an answer key.")
    parser.add_argument("pack")
    parser.add_argument("--out", default="out", help="folder to write the two pages into")
    parser.add_argument("--lang", choices=sorted(LANGUAGES), default="en", help="en, es, or both side by side")
    options = parser.parse_args(arguments)
    try:
        made = build(options.pack, options.out, options.lang)
    except (NotConfirmed, PackError, OSError) as error:
        print(error)
        return 1
    for path in made:
        print(path)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
