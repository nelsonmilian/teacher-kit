"""Turn a confirmed pack into a printable worksheet and a separate answer key.

    python3 make_worksheet.py PACK.toml --out FOLDER --lang en|es|both

Every answer is checked first. If any check disagrees, no page is written.
The answer printed on the key is produced by code from the checked value.
The pages are drawn in the pack's theme (see themes.py) and print on US letter paper.
"""
from __future__ import annotations

import argparse
import html
import re
import sys
from pathlib import Path

import check_pack
import themes
from check_pack import PackError


class NotConfirmed(Exception):
    """At least one answer in the pack was not confirmed, so no pages were made."""


LANGUAGES = {"en": ("en",), "es": ("es",), "both": ("en", "es")}

# Inches of grid to work in, by level.
SPACE = {"practice": 1.5, "stretch": 1.9, "challenge": 2.5}

WORDS = {
    "en": {
        "worksheet": "Worksheet", "key": "Answer key", "name": "Name", "date": "Date", "answer": "Answer",
        "hint": "Hint", "gap": "What this set works on", "grade": "Grade {} content",
        "benchmarks": "Florida B.E.S.T. benchmarks", "solution": "One way to solve it",
        "glance": "Answers at a glance", "directions": "Show your work in the grid under each problem.",
        "confirmed": "Every answer on this key was worked out by a program and matched before this page was made. "
                     "The wording of the problems was not checked by a program. Read each one before you hand it out.",
    },
    "es": {
        "worksheet": "Hoja de trabajo", "key": "Clave de respuestas", "name": "Nombre", "date": "Fecha",
        "answer": "Respuesta", "hint": "Pista", "gap": "Lo que se practica en este conjunto",
        "grade": "Contenido de grado {}", "benchmarks": "Puntos de referencia B.E.S.T. de Florida",
        "solution": "Una manera de resolverlo",
        "glance": "Respuestas de un vistazo", "directions": "Muestra tu trabajo en la cuadrícula debajo de cada problema.",
        "confirmed": "Un programa calculó y comprobó cada respuesta de esta clave antes de crear esta página. "
                     "Ningún programa revisó la redacción de los problemas. Lea cada uno antes de entregarlo.",
    },
}

STYLE = """
@page { size: letter; margin: .45in .5in; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; background: var(--desk); color: var(--ink); font: 11.5pt/1.5 var(--body);
  -webkit-print-color-adjust: exact; print-color-adjust: exact; }
h1, h2, p { margin: 0; }
.sheet { max-width: 8.5in; margin: .35in auto; background: #FFFFFF; padding: .55in .6in .45in;
  border-radius: 4px; box-shadow: 0 1px 2px rgba(20,30,40,.08), 0 14px 36px rgba(20,30,40,.12); }

.masthead { display: flex; align-items: center; justify-content: space-between; gap: .25in; }
.titles { display: flex; flex-direction: column; gap: .05in; min-width: 0; }
.kicker { font: 600 8.5pt/1.2 var(--body); letter-spacing: .1em; text-transform: uppercase; color: var(--muted); }
h1 { font: var(--display-weight) 24pt/1.1 var(--display); letter-spacing: var(--display-tracking); color: var(--accent); text-wrap: balance; }
.title-es { font: var(--display-weight) 14pt/1.2 var(--display); letter-spacing: var(--display-tracking); color: var(--accent2); }
.emblem { flex: none; width: 1.05in; }
.emblem svg { display: block; width: 100%; height: auto; }
.strip { height: .32in; margin: .16in 0 .2in; border-radius: 6px; overflow: hidden; }

.who { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr) auto; gap: .28in; align-items: end; margin-bottom: .12in; }
.field { display: flex; align-items: flex-end; gap: .08in; font: 600 9.5pt/1.2 var(--body); color: var(--muted); }
.field .line { flex: 1; height: .28in; border-bottom: 1.5px solid var(--ink); }
.score { display: flex; align-items: center; gap: .08in; padding: .05in .12in; border: 1.5px solid var(--accent); border-radius: 8px;
  font: var(--display-weight) 10pt/1 var(--display); letter-spacing: var(--display-tracking); color: var(--accent); white-space: nowrap; }
.score .box { width: .42in; height: .3in; background: #FFFFFF; border: 1.5px solid var(--accent); border-radius: 4px; }
.directions { font-size: 9.5pt; color: var(--muted); margin-bottom: .04in; }

ol.problems { list-style: none; margin: 0; padding: 0; }
li.problem { display: grid; grid-template-columns: .44in minmax(0, 1fr); gap: 0 .16in; padding: .17in 0;
  border-top: 1px solid var(--grid-strong); break-inside: avoid; }
li.problem:first-child { border-top: 0; }
.num { width: .42in; height: .42in; display: grid; place-items: center; background: var(--accent); color: #FFFFFF;
  border-radius: var(--badge-radius); font: var(--display-weight) 15pt/1 var(--display); }
.body { display: flex; flex-direction: column; gap: .09in; min-width: 0; }
.level { align-self: flex-start; display: inline-flex; align-items: center; gap: .07in; padding: .045in .11in; border-radius: 999px;
  background: var(--tint); color: var(--accent); font: 600 8pt/1 var(--body); letter-spacing: .08em; text-transform: uppercase; }
.pips { display: inline-flex; gap: 2.5px; }
.pips i { width: 6px; height: 6px; border-radius: 50%; border: 1.3px solid var(--accent); }
.pips i.on { background: var(--accent); }
.cols { display: grid; grid-template-columns: repeat(var(--languages), minmax(0, 1fr)); gap: .04in .3in; }
.langs-2 .cols > [lang="es"] { color: color-mix(in srgb, var(--accent2) 62%, var(--ink)); }
.work { height: var(--space); border: 1.5px solid var(--grid-strong); border-radius: 8px; background-color: #FFFFFF;
  background-image: linear-gradient(var(--grid) 1px, transparent 1px), linear-gradient(90deg, var(--grid) 1px, transparent 1px);
  background-size: .25in .25in; background-position: -1px -1px; }
.answer-line { display: flex; justify-content: flex-end; align-items: flex-end; gap: .08in; font: 600 10pt/1.2 var(--body); }
.answer-line .blank { width: 1.6in; height: .3in; border-bottom: 1.5px solid var(--ink); }
.answer-line .unit { color: var(--muted); font-weight: 500; }

.focus { background: var(--tint); border-radius: 10px; padding: .14in .18in; margin-bottom: .16in; }
.label { font: 600 8.5pt/1.2 var(--body); letter-spacing: .1em; text-transform: uppercase; color: var(--accent); margin-bottom: .06in; }
.glance { margin-bottom: .06in; }
.glance ol { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: .08in .12in; }
.glance li { display: flex; align-items: center; gap: .07in; padding: .03in .13in .03in .03in; border: 1.5px solid var(--grid-strong);
  border-radius: 999px; font-weight: 600; }
.glance .num { width: .3in; height: .3in; font-size: 10.5pt; }
.key li.problem .text { color: var(--muted); font-size: 10.5pt; }
.answer { font: 600 13pt/1.35 var(--body); color: var(--accent); }
.hints { display: flex; flex-direction: column; gap: .03in; font-size: 10pt; }
.hints b { color: var(--accent); font-weight: 600; margin-right: .05in; }
.solution { font-size: 10pt; font-style: italic; }
.small { font-size: 9pt; color: var(--muted); }
.note { margin-top: .16in; }

.foot { display: flex; justify-content: space-between; gap: .2in; margin-top: .2in; padding-top: .08in;
  border-top: 1px solid var(--grid-strong); font-size: 8pt; color: var(--muted); }

.frac { display: inline-flex; flex-direction: column; vertical-align: middle; text-align: center; font-size: .82em; line-height: 1.15; margin: 0 .12em; }
.frac span:first-child { border-bottom: 1.5px solid currentColor; padding: 0 .22em; }
.frac span:last-child { padding: 0 .22em; }

@media screen and (max-width: 720px) {
  .sheet { margin: 0; padding: .3in .22in; border-radius: 0; box-shadow: none; }
  .cols, .who { grid-template-columns: minmax(0, 1fr); }
  .emblem { width: .75in; }
  h1 { font-size: 19pt; }
}
@media print {
  body { background: #FFFFFF; }
  .sheet { margin: 0; padding: 0; max-width: none; border-radius: 0; box-shadow: none; }
}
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


def _in_each(languages, pick, tag="p", css="", cell_css=""):
    """One block per language, side by side when there are two."""
    cell_class = f' class="{cell_css}"' if cell_css else ""
    cells = "".join(f'<{tag} lang="{language}"{cell_class}>{pick(language)}</{tag}>' for language in languages)
    return f'<div class="cols{" " + css if css else ""}">{cells}</div>'


def _both(languages, pick):
    """A short label in each language, joined with a slash."""
    return " / ".join(html.escape(pick(language), quote=False) for language in languages)


def _answer(problem, language):
    value = check_pack.parse_answer(problem["answer"])
    unit = problem.get("unit", {}).get(language, "")
    shown = stack_fractions(check_pack.show(value, problem.get("show_as")))
    return shown + (" " + html.escape(unit, quote=False) if unit else "")


def _level(theme, level, languages):
    filled = check_pack.LEVELS.index(level) + 1
    pips = "".join(f'<i class="{"on" if number < filled else ""}"></i>' for number in range(3))
    return f'<span class="level"><span class="pips">{pips}</span>{_both(languages, lambda l: theme["levels"][level][l])}</span>'


def _masthead(pack, theme, languages, kind, fallback_title):
    kicker = _both(languages, lambda l: WORDS[l][kind])
    if "grade" in pack:
        kicker += " · " + _both(languages, lambda l: WORDS[l]["grade"].format(pack["grade"]))
    titles = [pack.get("title", {}).get(language, fallback_title) for language in languages]
    second = f'<p class="title-es" lang="es">{stack_fractions(titles[1])}</p>' if len(titles) > 1 else ""
    return (f'<header class="masthead"><div class="titles"><p class="kicker">{kicker}</p>'
            f'<h1 lang="{languages[0]}">{stack_fractions(titles[0])}</h1>{second}</div>'
            f'<div class="emblem">{theme["emblem"]}</div></header>\n{theme["strip"]}')


def _footer(pack, theme, languages):
    left = html.escape(" · ".join(pack.get("benchmarks", [])))
    right = f"Math Challenge Kit · {_both(languages, lambda l: theme['label'][l])}"
    return f'<footer class="foot"><span>{left}</span><span>{right}</span></footer>'


def _page(pack, theme, languages, kind, body, fallback_title):
    title = " / ".join(pack.get("title", {}).get(language, fallback_title) for language in languages)
    label = " / ".join(WORDS[language][kind] for language in languages)
    return (
        f'<!doctype html>\n<html lang="{languages[0]}">\n<head>\n<meta charset="utf-8">\n'
        f'<meta name="viewport" content="width=device-width, initial-scale=1">\n'
        f"<title>{html.escape(title)} · {html.escape(label)}</title>\n"
        f'<link rel="preconnect" href="https://fonts.googleapis.com">\n'
        f'<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
        f'<link rel="stylesheet" href="{themes.font_link(theme)}">\n'
        f"<style>{themes.css_variables(theme)}\n{STYLE}{theme['css']}</style>\n</head>\n"
        f'<body class="theme-{theme["name"]} langs-{len(languages)}" style="--languages: {len(languages)}">\n'
        f'<main class="sheet">\n{body}\n</main>\n</body>\n</html>\n'
    )


def _worksheet(pack, theme, languages, fallback_title):
    count = len(pack["problem"])
    who = (f'<section class="who">'
           f'<div class="field">{_both(languages, lambda l: WORDS[l]["name"])}<span class="line"></span></div>'
           f'<div class="field">{_both(languages, lambda l: WORDS[l]["date"])}<span class="line"></span></div>'
           f'<div class="score">{_both(languages, lambda l: theme["score"][l])}<span class="box"></span>/ {count}</div></section>')
    directions = _in_each(languages, lambda l: WORDS[l]["directions"], css="directions")
    items = []
    for number, problem in enumerate(pack["problem"], 1):
        text = _in_each(languages, lambda l: stack_fractions(problem["text"][l]), css="text")
        unit = _both(languages, lambda l: problem.get("unit", {}).get(l, "")) if problem.get("unit") else ""
        answer = (f'<div class="answer-line">{_both(languages, lambda l: WORDS[l]["answer"])}'
                  f'<span class="blank"></span>{f"<span class=unit>{unit}</span>" if unit else ""}</div>')
        items.append(f'<li class="problem"><span class="num">{number}</span><div class="body">'
                     f'{_level(theme, problem["level"], languages)}{text}'
                     f'<div class="work" style="--space: {SPACE[problem["level"]]}in"></div>{answer}</div></li>')
    body = (_masthead(pack, theme, languages, "worksheet", fallback_title) + who + directions
            + '<ol class="problems">\n' + "\n".join(items) + "\n</ol>" + _footer(pack, theme, languages))
    return _page(pack, theme, languages, "worksheet", body, fallback_title)


def _answer_key(pack, theme, languages, fallback_title):
    parts = [_masthead(pack, theme, languages, "key", fallback_title)]
    if pack.get("focus"):
        parts.append('<section class="focus">' + _in_each(
            languages, lambda l: f'<span class="label">{WORDS[l]["gap"]}</span><br>' + stack_fractions(pack["focus"].get(l, ""))) + "</section>")
    glance = "".join(f'<li><span class="num">{number}</span>{_answer(problem, languages[0])}</li>'
                     for number, problem in enumerate(pack["problem"], 1))
    parts.append(f'<section class="glance"><p class="label">{_both(languages, lambda l: WORDS[l]["glance"])}</p><ol>{glance}</ol></section>')
    items = []
    for number, problem in enumerate(pack["problem"], 1):
        text = _in_each(languages, lambda l: stack_fractions(problem["text"][l]), css="text")
        answer = _in_each(languages, lambda l: f'{WORDS[l]["answer"]}: {_answer(problem, l)}', css="answer")
        hints = _in_each(languages, lambda l: "".join(
            f"<span><b>{WORDS[l]['hint']} {index}</b>{stack_fractions(hint)}</span>"
            for index, hint in enumerate(problem["hints"][l], 1)), tag="div", cell_css="hints")
        solution = ""
        if problem.get("solution"):
            solution = _in_each(languages, lambda l: f"{WORDS[l]['solution']}: " + stack_fractions(problem["solution"].get(l, "")), css="solution")
        items.append(f'<li class="problem"><span class="num">{number}</span><div class="body">'
                     f'{_level(theme, problem["level"], languages)}{text}{answer}{hints}{solution}</div></li>')
    parts.append('<ol class="problems key">\n' + "\n".join(items) + "\n</ol>")
    if pack.get("benchmarks"):
        parts.append(f'<p class="small">{_both(languages, lambda l: WORDS[l]["benchmarks"])}: {html.escape(", ".join(pack["benchmarks"]))}</p>')
    parts.append(_in_each(languages, lambda l: WORDS[l]["confirmed"], css="small note"))
    parts.append(_footer(pack, theme, languages))
    return _page(pack, theme, languages, "key", "\n".join(parts), fallback_title)


def build(pack_path, out_folder, lang="en"):
    """Check the pack, then write worksheet.html and answer-key.html. Return the two paths."""
    languages = LANGUAGES[lang]
    pack = check_pack.load_pack(pack_path)
    failed = [result for result in check_pack.check_file(pack_path) if not result.ok]
    if failed:
        lines = [f"{result.id}: {' '.join(result.notes)}" for result in failed]
        raise NotConfirmed("No pages were made. These answers were not confirmed:\n" + "\n".join(lines))
    _words(pack, languages)
    theme = themes.resolve(pack.get("theme"))
    fallback_title = Path(pack_path).stem.replace("-", " ").capitalize()
    pages = {
        "worksheet.html": _worksheet(pack, theme, languages, fallback_title),
        "answer-key.html": _answer_key(pack, theme, languages, fallback_title),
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
