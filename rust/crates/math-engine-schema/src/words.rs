//! What a problem's words say, read beside what its check worked out: equations in any line that do not hold, a
//! unit or an operation the question asks for that the answer does not have, languages that state different
//! numbers, givens and pictures no check reads, a picture that gives the answer away, a solution left out, a
//! rounding place, a unit fact, and the places the words fill from the check. A port of the page engine's checks of
//! the same names (web/core.js), with the code they suggest written in the DSL.
//!
//! What a page draws and typesets, its pictures and its LaTeX, is checked by the page engine that draws them.

use std::collections::{BTreeMap, BTreeSet, HashSet};
use std::sync::OnceLock;

use math_engine_dsl::{Kept, bare, pieces, plain_math, read_poly, segments, solutions, typed_holding, typed_wrong, unquoted, Piece};
use math_engine_core::rational::written_unit;
use math_engine_core::unit::Unit;
use math_engine_core::{from_local, Exact, NumberMarks, Poly, Rational, ShowAs, Structured, Value};
use regex_lite::Regex;
use serde_json::Value as JsonValue;

use crate::stated::{drawn_in, drawn_words_in, marks_in, numbers_in, plain, set_plain, written_in, Stated};

/// A pattern of these checks. One that does not compile matches nothing, so a check is skipped and never stops the
/// run; the test below compiles every one.
fn re(pattern: &str) -> Regex {
    Regex::new(pattern).unwrap_or_else(|_| Regex::new(r"[^\s\S]").expect("a pattern that matches nothing"))
}

macro_rules! regex {
    ($p:expr) => {{
        static R: OnceLock<Regex> = OnceLock::new();
        R.get_or_init(|| re($p))
    }};
}

use crate::stated::counting_number as counted;

/// Where the words show a value the problem gives or the check keeps: {given.speed}, {kept.total}.
fn placeholder() -> &'static Regex {
    regex!(r"\{(given|kept)\.([a-z][a-z0-9_]*)\}")
}

fn tens(n: &str) -> bool {
    n.len() > 1 && n.starts_with('1') && n[1..].chars().all(|c| c == '0')
}

fn listed(items: &[String]) -> String {
    match items.len() {
        0 => String::new(),
        1 => items[0].clone(),
        2 => format!("{} and {}", items[0], items[1]),
        n => format!("{} and {}", items[..n - 1].join(", "), items[n - 1]),
    }
}

/// Add a text that is not there yet: a note or a doubt is said once.
pub(crate) fn push_once(out: &mut Vec<String>, text: String) {
    if !out.contains(&text) {
        out.push(text);
    }
}

fn lines_of(value: Option<&JsonValue>) -> Vec<String> {
    match value {
        Some(JsonValue::String(s)) => vec![s.clone()],
        Some(JsonValue::Array(items)) => items.iter().filter_map(|i| i.as_str().map(str::to_string)).collect(),
        _ => Vec::new(),
    }
}

fn text_langs(problem: &JsonValue) -> Vec<String> {
    problem.get("text").and_then(JsonValue::as_object).map(|m| m.keys().cloned().collect()).unwrap_or_default()
}

fn text_in(problem: &JsonValue, language: &str) -> Vec<String> {
    lines_of(problem.get("text").and_then(|t| t.get(language)))
}

/// A problem's words in one language, read once for every check of them: its lines as written, its given in that
/// language, and each line with the given written in.
struct Reading {
    language: String,
    lines: Vec<String>,
    given: Option<JsonValue>,
    filled: Vec<String>,
}

/// A problem's words in each language it is written in.
fn readings(problem: &JsonValue) -> Vec<Reading> {
    text_langs(problem)
        .into_iter()
        .map(|language| {
            let given = given_for(problem.get("given"), &language);
            let lines = text_in(problem, &language);
            let filled = lines.iter().map(|l| fill(l, given.as_ref(), &Kept::new(), None)).collect();
            Reading { language, lines, given, filled }
        })
        .collect()
}

/// A given written per language, start = { en = "Monday", es = "lunes" }, is the word in the language asked for.
pub fn given_for(given: Option<&JsonValue>, language: &str) -> Option<JsonValue> {
    given.map(|g| given_in_language(g, language, None, None))
}

/// A problem's given as one language reads it: a table of the languages gives that language's value, or its first
/// where it has none, at any depth. `langs` names the languages, so a table of other keys is kept as a table; with
/// none named, a table in the given is a table of the languages. `marks`, where the language writes its numbers its
/// own way (2,5 for 2.5), reads each text the kit's way, for a check to compute with.
pub(crate) fn given_in_language(
    given: &JsonValue,
    language: &str,
    langs: Option<&[String]>,
    marks: Option<&math_engine_core::NumberMarks>,
) -> JsonValue {
    fn walk(v: &JsonValue, language: &str, langs: Option<&[String]>, marks: Option<&math_engine_core::NumberMarks>) -> JsonValue {
        match v {
            JsonValue::String(s) => JsonValue::String(match marks {
                Some(m) => from_local(s, m),
                None => s.clone(),
            }),
            JsonValue::Array(items) => JsonValue::Array(items.iter().map(|i| walk(i, language, langs, marks)).collect()),
            JsonValue::Object(map) => {
                let per_language = !map.is_empty() && langs.is_none_or(|langs| map.keys().all(|k| langs.contains(k)));
                if per_language {
                    let one = map.get(language).or_else(|| map.values().next()).expect("a table that is not empty");
                    return walk(one, language, langs, marks);
                }
                JsonValue::Object(map.iter().map(|(k, v)| (k.clone(), walk(v, language, langs, marks))).collect())
            }
            other => other.clone(),
        }
    }
    match given {
        JsonValue::Object(map) => {
            JsonValue::Object(map.iter().map(|(k, v)| (k.clone(), walk(v, language, langs, marks))).collect())
        }
        other => other.clone(),
    }
}

/* ---------- the units a school problem measures in ---------- */

pub struct UnitRow {
    pub family: &'static str,
    pub size: i64,
    pub name: &'static str,
}

const UNIT_TABLE: &[(&str, i64, &[&str])] = &[
    ("length", 1, &["in", "inch", "inches", "pulgada", "pulgadas", "pulg"]),
    ("length", 12, &["ft", "foot", "feet", "pie", "pies"]),
    ("length", 36, &["yd", "yard", "yards", "yarda", "yardas"]),
    ("length", 63360, &["mi", "mile", "miles", "milla", "millas"]),
    ("metric length", 1, &["mm", "millimeter", "millimeters", "millimetre", "millimetres", "milimetro", "milimetros"]),
    ("metric length", 10, &["cm", "centimeter", "centimeters", "centimetre", "centimetres", "centimetro", "centimetros"]),
    ("metric length", 1000, &["m", "meter", "meters", "metre", "metres", "metro", "metros"]),
    ("metric length", 1000000, &["km", "kilometer", "kilometers", "kilometre", "kilometres", "kilometro", "kilometros"]),
    ("weight", 1, &["oz", "ounce", "ounces", "onza", "onzas"]),
    ("weight", 16, &["lb", "lbs", "pound", "pounds", "libra", "libras"]),
    ("weight", 32000, &["T", "ton", "tons", "tonelada", "toneladas"]),
    ("mass", 1, &["mg", "milligram", "milligrams", "miligramo", "miligramos"]),
    ("mass", 1000, &["g", "gram", "grams", "gramo", "gramos"]),
    ("mass", 1000000, &["kg", "kilogram", "kilograms", "kilogramo", "kilogramos"]),
    ("capacity", 1, &["fl oz", "fluid ounce", "fluid ounces", "onza liquida", "onzas liquidas"]),
    ("capacity", 8, &["c", "cup", "cups", "taza", "tazas"]),
    ("capacity", 16, &["pt", "pint", "pints", "pinta", "pintas"]),
    ("capacity", 32, &["qt", "quart", "quarts", "cuarto", "cuartos"]),
    ("capacity", 128, &["gal", "gallon", "gallons", "galon", "galones"]),
    ("metric capacity", 1, &["mL", "milliliter", "milliliters", "millilitre", "millilitres", "mililitro", "mililitros"]),
    ("metric capacity", 1000, &["L", "liter", "liters", "litre", "litres", "litro", "litros"]),
    ("time", 1, &["s", "sec", "second", "seconds", "segundo", "segundos", "seg"]),
    ("time", 60, &["min", "minute", "minutes", "minuto", "minutos"]),
    ("time", 3600, &["h", "hr", "hrs", "hour", "hours", "hora", "horas"]),
    ("time", 86400, &["d", "day", "days", "dia", "dias"]),
    ("time", 604800, &["wk", "week", "weeks", "semana", "semanas"]),
    ("months", 1, &["mo", "month", "months", "mes", "meses"]),
    ("months", 12, &["yr", "year", "years", "ano", "anos"]),
];

/// The unit a word names, as the page engine's UNITS table holds it: by its words in small letters.
pub fn unit_named(word: &str) -> Option<UnitRow> {
    let word = word.to_lowercase();
    UNIT_TABLE.iter().find(|(_, _, names)| names.iter().any(|n| n.to_lowercase() == word)).map(|(family, size, names)| UnitRow {
        family,
        size: *size,
        name: names[0],
    })
}

const UNIT_WORDS_EN: &str = "inch inches foot feet yard yards mile miles millimeter millimeters millimetre millimetres \
    centimeter centimeters centimetre centimetres meter meters metre metres kilometer kilometers kilometre kilometres \
    ounce ounces pound pounds ton tons milligram milligrams gram grams kilogram kilograms cup cups pint pints quart \
    quarts gallon gallons milliliter milliliters millilitre millilitres liter liters litre litres seconds minute minutes \
    hour hours day days week weeks month months year years";
const UNIT_WORDS_ES: &str = "pulgada pulgadas pie pies yarda yardas milla millas milimetro milimetros centimetro \
    centimetros metro metros kilometro kilometros onza onzas libra libras tonelada toneladas miligramo miligramos gramo \
    gramos kilogramo kilogramos taza tazas pinta pintas galon galones mililitro mililitros litro litros segundos minuto \
    minutos hora horas dia dias semana semanas mes meses ano anos";
const UNIT_SIGNS: &[&str] = &["mm", "cm", "m", "km", "mg", "g", "kg", "ml", "l", "ft", "yd", "mi", "oz", "lb", "min", "h", "hr"];

fn unit_words(language: &str) -> Vec<&'static str> {
    match language {
        "en" => UNIT_WORDS_EN.split_whitespace().collect(),
        "es" => UNIT_WORDS_ES.split_whitespace().collect(),
        _ => Vec::new(),
    }
}

/// The unit of an answer, its power and how it is written: "sq ft" is feet squared.
struct Measure {
    unit: UnitRow,
    power: u8,
    word: String,
}

fn measured(word: &str) -> Option<Measure> {
    let text = bare(word);
    let square = regex!(r"²|\^\{?2\}?|\b(?:square|sq|cuadrad[oa]s?)\b");
    let cubic = regex!(r"³|\^\{?3\}?|\b(?:cubic|cu|cubic[oa]s?)\b");
    let power = if square.is_match(&text) { 2 } else if cubic.is_match(&text) { 3 } else { 1 };
    let base = regex!(r"[²³]|\^\{?[23]\}?|\b(?:square|sq|cubic|cu|cuadrad[oa]s?|cubic[oa]s?)\b").replace_all(&text, " ");
    let base = base.split_whitespace().collect::<Vec<_>>().join(" ");
    unit_named(&base).map(|unit| Measure { unit, power, word: word.trim().to_string() })
}

fn unit_in(problem: &JsonValue, language: &str) -> String {
    let mut unit = problem.get("unit");
    if let Some(JsonValue::Object(by)) = unit {
        unit = by.get(language);
    }
    if let Some(JsonValue::Object(forms)) = unit {
        unit = forms.get("other");
    }
    unit.and_then(JsonValue::as_str).unwrap_or("").to_string()
}

/* ---------- filling a line with a problem's values ---------- */

/// A number in the kit's writing, 2.5, the way a language writes it, 2,5.
fn to_local(number: &str, marks: Option<&NumberMarks>) -> String {
    match marks {
        Some(m) if m.decimal != "." && Rational::parse(number.trim()).is_ok() => number.replace('.', &m.decimal),
        _ => number.to_string(),
    }
}

fn given_text(value: &JsonValue, in_math: bool, marks: Option<&NumberMarks>) -> String {
    match value {
        JsonValue::Array(items) => {
            let comma = marks.is_some_and(|m| m.decimal == ",");
            items.iter().map(|i| given_text(i, in_math, marks)).collect::<Vec<_>>().join(if comma { "; " } else { ", " })
        }
        JsonValue::Number(n) => to_local(&plain_number(&n.to_string()), marks),
        JsonValue::String(s) => {
            let raw = s.trim();
            if in_math {
                if let Some((sign, whole, top, bottom)) = mixed_parts(raw) {
                    return format!("{sign}{whole}\\frac{{{top}}}{{{bottom}}}");
                }
            }
            to_local(raw, marks)
        }
        JsonValue::Bool(b) => b.to_string(),
        _ => String::new(),
    }
}

/// 1e3 and 2.50 written as a reader writes them: 1000 and 2.5.
fn plain_number(text: &str) -> String {
    Rational::parse(text).ok().and_then(|r| Value::Rational(r).format_as(Some(ShowAs::Decimal)).ok()).unwrap_or_else(|| text.to_string())
}

fn mixed_parts(raw: &str) -> Option<(String, String, String, String)> {
    let caps = regex!(r"^(-?)(?:(\d+) )?(\d+)/(\d+)$").captures(raw)?;
    Some((
        caps[1].to_string(),
        caps.get(2).map_or(String::new(), |m| m.as_str().to_string()),
        caps[3].to_string(),
        caps[4].to_string(),
    ))
}

/// In math a value is one group after ^ _ } or a command that reads the next group: x^{given.n}, \sqrt{kept.r}.
fn grouped_at(before: &str) -> bool {
    const SIGNS: &[&str] = &[
        "times", "div", "cdot", "pm", "mp", "le", "ge", "leq", "geq", "lt", "gt", "ne", "neq", "approx", "to", "quad",
        "qquad", "ldots", "cdots",
    ];
    let b = before.trim_end();
    if b.ends_with(['^', '_', '}']) || regex!(r"\\sqrt\s*\[[^\]]*\]$").is_match(b) {
        return true;
    }
    regex!(r"\\([A-Za-z]+)$").captures(b).is_some_and(|c| !SIGNS.contains(&&c[1]))
}

fn in_front_at(before: &str, after: &str) -> bool {
    // A letter, a bracket, a root, π or another Greek letter: \\theta and θ as much as x.
    let greek = after.starts_with(|c: char| matches!(c, 'α'..='ω' | 'Α'..='Ω'))
        || regex!(r"^\\([A-Za-z]+)").captures(after).is_some_and(|c| math_engine_core::symbols::is_greek(&c[1]));
    (greek || regex!(r"^(?:[A-Za-z(]|\\(?:left\s*\(|sqrt|pi)(?:[^A-Za-z]|$))").is_match(after))
        && !before.ends_with(|c: char| c.is_ascii_digit() || c == '.')
}

/// A value written into math so that what stands around it reads as its value does: x + {given.c} is x + (-3), and
/// {given.a}x is x where a is 1.
fn in_math(piece: String, before: &str, after: &str) -> String {
    if grouped_at(before) {
        return format!("{{{piece}}}");
    }
    let negative = piece.starts_with('-');
    if in_front_at(before, after) {
        if piece == "1" {
            return String::new();
        }
        if piece == "-1" {
            return "-".into();
        }
    }
    let after_sign = regex!(r"(?:[-+×÷·/*=]|\\(?:times|cdot|div))\s*$").is_match(before);
    let before_power = after.trim_start().starts_with('^');
    let sum = regex!(r".\s*[+-]").is_match(&piece);
    let times_around = regex!(r"(?:[×÷·/*]|\\(?:times|cdot|div))\s*$").is_match(before)
        || regex!(r"^\s*(?:[×÷·/*]|\\(?:times|cdot|div))").is_match(after)
        || before.trim_end().ends_with(|c: char| c.is_ascii_alphanumeric() || c == ')');
    if (negative && (after_sign || before_power)) || (sum && (times_around || before.trim_end().ends_with('-'))) || (before_power && !regex!(r"^[0-9.]+$|^[A-Za-z]$").is_match(&piece)) {
        return format!("({piece})");
    }
    piece
}

/// A line with the problem's own values written in: {given.eggs}, and {kept.groups} that its check worked out.
pub fn fill(text: &str, given: Option<&JsonValue>, kept: &Kept, marks: Option<&NumberMarks>) -> String {
    let place = placeholder();
    let mut out = String::new();
    let mut math = false;
    let mut rest = text;
    loop {
        let mark = rest.find(if math { "\\)" } else { "\\(" });
        let part = match mark {
            Some(at) => &rest[..at],
            None => rest,
        };
        let mut last = 0;
        let mut piece_out = String::new();
        for caps in place.captures_iter(part) {
            let whole = caps.get(0).unwrap();
            let before = format!("{}{}", piece_out, &part[last..whole.start()]);
            let after = &part[whole.end()..];
            let name = &caps[2];
            let set = if &caps[1] == "given" {
                given.and_then(|g| g.get(name)).map(|v| {
                    if math {
                        in_math(given_text(v, true, None), &before, after)
                    } else {
                        given_text(v, false, marks)
                    }
                })
            } else {
                kept.get(name).map(|k| {
                    if math {
                        in_math(k.tex.clone(), &before, after)
                    } else if k.math {
                        format!("\\({}\\)", k.tex)
                    } else if k.number {
                        to_local(&k.formatted, marks)
                    } else {
                        k.formatted.clone()
                    }
                })
            };
            piece_out = before;
            piece_out.push_str(&set.unwrap_or_else(|| whole.as_str().to_string()));
            last = whole.end();
        }
        piece_out.push_str(&part[last..]);
        // A number in math is written the language's way as well, so the line reads as one language.
        if math {
            if let Some(m) = marks.filter(|m| m.decimal != ".") {
                piece_out = regex!(r"(\d)\.(\d)").replace_all(&piece_out, format!("${{1}}{}${{2}}", m.decimal)).into_owned();
            }
        }
        out.push_str(&piece_out);
        match mark {
            Some(at) => {
                out.push_str(&rest[at..at + 2]);
                rest = &rest[at + 2..];
                math = !math;
            }
            None => break,
        }
    }
    out
}

/* ---------- every line of words a problem has ---------- */

pub struct Line {
    pub where_: String,
    pub place: String,
    pub language: Option<String>,
    pub text: String,
    pub shown: bool,
    /// The part of a problem the line is in, from 0, where it is in one.
    pub part: Option<usize>,
}

const NOT_WORDS: &[&str] = &[
    "id", "level", "form", "open", "siblings", "check", "cross_check", "show_as", "unit", "varies", "within", "given",
    "numbers", "said", "young", "example", "of", "letter", "letters", "language", "proof_show", "part",
];

fn place_name(place: &str) -> String {
    match place {
        "text" => "The words",
        "hints" => "Hint",
        "solution" => "The solution, step",
        "steps" => "The shown steps, line",
        "key_steps" => "key_steps, line",
        "look_for" => "look_for, line",
        "work" => "The work line",
        "answer" => "The answer",
        "trap" => "A known mistake",
        "choices" => "A choice",
        "wrong" => "A wrong answer",
        "figure" => "The worksheet's picture",
        "key_figure" => "key_figure",
        "proof" => "The proof, line",
        "prove" => "What the proof proves",
        "method" => "A method's steps",
        "title" => "The title",
        "focus" => "The focus",
        "for_adult" => "The line for the adult",
        "goal" => "The goal",
        "need" => "What to gather, line",
        "how" => "What to do, line",
        "ask" => "What to ask, line",
        "watch" => "What to watch for",
        "easier" => "How to make it easier",
        "harder" => "How to make it harder",
        "note" => "The note",
        "pieces" => "A piece",
        other => other,
    }
    .to_string()
}

/// Every string a problem, an activity or a page holds as words, with where it is and its language.
pub fn texts_of(holder: &JsonValue, prefix: &str, langs: &[String]) -> Vec<Line> {
    let mut out = Vec::new();
    let mistake = holder.get("form").and_then(JsonValue::as_str) == Some("mistake");
    #[allow(clippy::too_many_arguments)]
    fn walk(
        value: &JsonValue,
        place: &str,
        language: Option<&str>,
        at: Option<usize>,
        shown: bool,
        prefix: &str,
        langs: &[String],
        out: &mut Vec<Line>,
    ) {
        match value {
            JsonValue::String(s) => {
                let name = place_name(place);
                let numbered = regex!(r", (step|line)$|^Hint$|^A piece$").is_match(&name);
                let counted = match (numbered, at) {
                    (true, Some(i)) => format!(" {}", i + 1),
                    _ => String::new(),
                };
                let name = if prefix.is_empty() {
                    name
                } else {
                    let mut c = name.chars();
                    format!("{prefix}{}{}", c.next().map(|f| f.to_lowercase().to_string()).unwrap_or_default(), c.as_str())
                };
                out.push(Line {
                    where_: format!("{name}{counted}"),
                    place: place.to_string(),
                    language: language.map(str::to_string),
                    text: s.clone(),
                    shown,
                    part: None,
                });
            }
            JsonValue::Array(items) => {
                for (i, item) in items.iter().enumerate() {
                    walk(item, place, language, Some(i), shown, prefix, langs, out);
                }
            }
            JsonValue::Object(map) => {
                for (key, inner) in map {
                    if key == "gives" {
                        continue;
                    }
                    let lang = if langs.iter().any(|l| l == key) { Some(key.as_str()) } else { language };
                    walk(inner, place, lang, at, shown, prefix, langs, out);
                }
            }
            _ => {}
        }
    }
    let JsonValue::Object(map) = holder else { return out };
    for (key, value) in map {
        if NOT_WORDS.contains(&key.as_str()) {
            continue;
        }
        let shown = ["trap", "choices", "wrong", "focus"].contains(&key.as_str()) || (mistake && (key == "text" || key == "steps"));
        walk(value, key, None, None, shown, prefix, langs, &mut out);
    }
    if let Some(JsonValue::Array(parts)) = map.get("part") {
        for (i, part) in parts.iter().enumerate() {
            let letter = PART_LETTERS.chars().nth(i).unwrap_or('?');
            for mut line in texts_of(part, &format!("Part ({letter}), "), langs) {
                line.part = Some(i);
                out.push(line);
            }
        }
    }
    out
}

pub const PART_LETTERS: &str = "abcdefgh";

fn in_which(line: &Line, lines: &[Line]) -> String {
    match &line.language {
        Some(l) if lines.iter().any(|o| o.language.as_ref().is_some_and(|ol| ol != l)) => format!("{} ({l})", line.where_),
        _ => line.where_.clone(),
    }
}

/// What a line has written into it: the problem's given in that language, what its check kept, and its answer.
pub struct Fills<'a> {
    pub given: Option<JsonValue>,
    pub kept: &'a Kept,
    pub answer: Option<String>,
}

const TYPED_SKIP: &[&str] = &["answer", "figure", "key_figure", "proof", "pieces"];

/// The equations of numbers each line writes that do not hold, with its values written in: doubts, since a line may
/// show a mistake on purpose.
pub fn typed_doubts<'k>(
    lines: &[Line],
    fills: impl Fn(&Line) -> Fills<'k>,
    marks: impl Fn(Option<&str>) -> Option<NumberMarks>,
) -> Vec<String> {
    typed_doubts_by_part(lines, fills, marks).into_iter().map(|(_, d)| d).collect()
}

/// The same doubts, each with the part of the problem its line is in.
pub fn typed_doubts_by_part<'k>(
    lines: &[Line],
    fills: impl Fn(&Line) -> Fills<'k>,
    marks: impl Fn(Option<&str>) -> Option<NumberMarks>,
) -> Vec<(Option<usize>, String)> {
    let mut out: Vec<(Option<usize>, String)> = Vec::new();
    for line in lines {
        if line.shown || TYPED_SKIP.contains(&line.place.as_str()) {
            continue;
        }
        let f = fills(line);
        let m = marks(line.language.as_deref());
        let mut text = fill(&line.text, f.given.as_ref(), f.kept, m.as_ref());
        if let Some(answer) = &f.answer {
            let read = match &m {
                Some(marks) => from_local(answer, marks),
                None => answer.clone(),
            };
            if text.contains("{}") && Rational::parse(read.trim()).is_ok() {
                text = text.replace("{}", answer.trim());
            }
        }
        for said in typed_wrong(&text, m.as_ref()) {
            let doubt = format!(
                "{} writes {said}. Put the line right; where it shows a mistake on purpose, put the equation in \
                 quotation marks, as someone's words.",
                in_which(line, lines)
            );
            if !out.iter().any(|(_, d)| *d == doubt) {
                out.push((line.part, doubt));
            }
        }
    }
    out
}

/* ---------- the numbers a value writes ---------- */

struct Number {
    text: String,
    value: Rational,
}

/// The numbers a value on a picture or in words writes: 81 in "81°", 4.5 in "$4.50", 1 3/4 whole. A place the page
/// fills, {kept.half}, is no number.
fn numbers_on(value: &JsonValue) -> Vec<Number> {
    match value {
        JsonValue::Number(n) => Rational::parse(&n.to_string()).map(|v| vec![Number { text: n.to_string(), value: v }]).unwrap_or_default(),
        JsonValue::String(s) => numbers_on_text(s),
        _ => Vec::new(),
    }
}

fn numbers_on_text(s: &str) -> Vec<Number> {
    let text = regex!(r"\{[^{}]*\}").replace_all(s, " ").replace(['−', '–'], "-");
    let text = regex!(r"(\d),(\d{3})").replace_all(&text, "$1$2").into_owned();
    let mut out = Vec::new();
    for caps in regex!(r"(?:^|[^\w.])(-?\d+ \d+/\d+|-?\d+/\d+|-?\d+(?:\.\d+)?)").captures_iter(&text) {
        let token = caps[1].to_string();
        if let Ok(value) = Rational::parse(token.trim()) {
            out.push(Number { text: token, value });
        }
    }
    out
}

/* ---------- reading a check's code ---------- */

fn mentions(codes: &[&str], name: &str) -> bool {
    codes.iter().any(|code| {
        let all = pieces(code);
        all.iter().enumerate().any(|(i, p)| p.word() == Some(name) && (i == 0 || all[i - 1].mark() != Some(".")))
    })
}

fn wrote_in(codes: &[&str]) -> HashSet<String> {
    let mut wrote = HashSet::new();
    for code in codes {
        for piece in pieces(code) {
            match piece {
                Piece::Number(n) => {
                    wrote.insert(plain(&n));
                }
                Piece::Text(t) => wrote.extend(written_in(&t).iter().map(|n| plain(n))),
                _ => {}
            }
        }
    }
    wrote
}

/* ---------- what a problem gives that no check reads ---------- */

fn places_in_picture(figure: Option<&JsonValue>) -> Vec<(String, String)> {
    let mut out = Vec::new();
    fn walk(v: &JsonValue, out: &mut Vec<(String, String)>) {
        match v {
            JsonValue::String(s) => {
                for c in placeholder().captures_iter(s) {
                    out.push((c[1].to_string(), c[2].to_string()));
                }
            }
            JsonValue::Array(items) => items.iter().for_each(|i| walk(i, out)),
            JsonValue::Object(map) => map.values().for_each(|i| walk(i, out)),
            _ => {}
        }
    }
    if let Some(f) = figure {
        walk(f, &mut out);
    }
    out
}

/// Paths consumed by check and cross_check, with the source of an already filled picture.
pub struct PictureReads<'a> {
    pub template: Option<&'a JsonValue>,
    pub paths: &'a BTreeSet<String>,
}

/// A check takes a given through the picture only where it reads the field that prints it.
/// A whole list passed to sum reads all its members. A subscript reads only the selected one.
fn read_picture(problem: &JsonValue, picture: &PictureReads, read: &mut HashSet<String>) {
    let (Some(figure), Some(given)) = (problem.get("figure"), problem.get("given")) else { return };
    let template = picture.template.unwrap_or(figure);
    let mut held = HashSet::new();
    fn visit(source: &JsonValue, shown: &JsonValue, given: &JsonValue, read: &mut HashSet<String>, held: &mut HashSet<String>) {
        match (source, shown) {
            (JsonValue::Array(a), JsonValue::Array(b)) => {
                for (s, v) in a.iter().zip(b) {
                    visit(s, v, given, read, held);
                }
            }
            (JsonValue::Object(a), JsonValue::Object(b)) => {
                for (k, s) in a {
                    if let Some(v) = b.get(k) {
                        visit(s, v, given, read, held);
                    }
                }
            }
            (JsonValue::String(s), _) if s.contains("{given.") => {
                // Python's label validator writes a numeric label as a string. The evaluator
                // must still receive the actual validated value, even if the source is stale.
                let expected = math_engine_dsl::given_in_picture(source, Some(given));
                if shown == source || shown == &expected || (expected.is_number() && shown.as_str() == Some(&expected.to_string())) {
                    for (kind, name) in places_in_picture(Some(source)) {
                        if kind == "given" {
                            read.insert(name);
                        }
                    }
                }
            }
            // A literal expression can also be held whole in a graph.
            (JsonValue::String(s), _) if source == shown => { held.insert(s.trim().to_string()); }
            _ => {}
        }
    }
    for pointer in picture.paths {
        // A list that was only counted reads a given where one placeholder filled the whole of it, and no label in it.
        let (counted, mut path) = match pointer.strip_prefix('#') {
            Some(path) => (true, path),
            None => (false, pointer.as_str()),
        };
        // A single placeholder may have supplied a whole array, e.g. dice = "{given.rolls}".
        while template.pointer(path).is_none() {
            let Some((parent, _)) = path.rsplit_once('/') else { break };
            path = parent;
        }
        if let (Some(source), Some(shown)) = (template.pointer(path), figure.pointer(path)) {
            if !counted || source.is_string() {
                visit(source, shown, given, read, &mut held);
            }
        }
    }
    for (name, value) in given.as_object().into_iter().flatten() {
        if let Some(s) = value.as_str().map(str::trim) {
            if s.chars().count() >= 3 && held.contains(s) {
                read.insert(name.clone());
            }
        }
    }
}

fn unread_givens(problem: &JsonValue, working: &[&str], picture: &PictureReads) -> Option<String> {
    let JsonValue::Object(given) = problem.get("given")? else { return None };
    if working.is_empty() {
        return None;
    }
    let mut read: HashSet<String> = HashSet::new();
    for code in working {
        let all = pieces(code);
        for (i, piece) in all.iter().enumerate() {
            if piece.word() != Some("given") || (i > 0 && all[i - 1].mark() == Some(".")) {
                continue;
            }
            match (all.get(i + 1), all.get(i + 2)) {
                (Some(Piece::Mark(".")), Some(Piece::Word(w))) => {
                    read.insert(w.clone());
                }
                (Some(Piece::Mark("[")), Some(Piece::Text(t))) => {
                    read.insert(t.clone());
                }
                _ => return None,
            }
        }
    }
    read_picture(problem, picture, &mut read);
    // So is one whose number a check writes out.
    let wrote = wrote_in(working);
    let unread: Vec<String> = given
        .iter()
        .filter(|(name, value)| {
            let values: Vec<&JsonValue> = match value {
                JsonValue::Array(items) => items.iter().collect(),
                other => vec![other],
            };
            let numbers: Vec<Number> = values.iter().flat_map(|v| numbers_on(v)).collect();
            !read.contains(*name) && !numbers.is_empty() && !numbers.iter().all(|n| numbers_in(&n.text).iter().all(|t| wrote.contains(&plain(t))))
        })
        .map(|(name, _)| name.clone())
        .collect();
    if unread.is_empty() {
        return None;
    }
    Some(format!(
        "The problem gives {}, and no check reads {}. A number the problem gives is one its answer comes from: read \
         given.{} in the check. Where it is there to be left out, as in a problem that asks which number is not \
         needed, the check says so on a line of its own: extra(given.{}).",
        listed(&unread),
        if unread.len() > 1 { "them" } else { "it" },
        unread[0],
        unread[0]
    ))
}

/// What a problem states without its picture: its words, its givens and its choices.
fn words_only(told_without_figure: &Stated) -> &Stated {
    told_without_figure
}

fn picture_ignored(problem: &JsonValue, working: &[&str], told: &Stated) -> Option<String> {
    let figure = problem.get("figure").filter(|f| f.is_object())?;
    if working.is_empty() || mentions(working, "figure") || figure.get("box_plot").is_some() {
        return None;
    }
    let told = words_only(told);
    let wrote = wrote_in(working);
    let (mut only, mut used, mut shown) = (Vec::<String>::new(), false, HashSet::<String>::new());
    for value in drawn_in(figure) {
        for number in numbers_on_text(&value) {
            let tokens: Vec<String> = numbers_in(&number.text).iter().map(|t| plain(t)).collect();
            shown.extend(tokens.iter().cloned());
            if tokens.iter().all(|t| told.has(t) || counted(t)) {
                continue;
            }
            if tokens.iter().any(|t| wrote.contains(t)) {
                used = true;
            }
            push_once(&mut only, number.text);
        }
    }
    let mut unshown: Vec<String> = told.numbers.iter().filter(|t| !counted(t) && !shown.contains(*t)).cloned().collect();
    unshown.sort();
    if only.is_empty() || used || unshown.is_empty() {
        return None;
    }
    let first: Vec<String> = only.iter().take(4).cloned().collect();
    Some(format!(
        "The picture shows {}{}, which the problem's words do not state, and the words state {}, which the picture \
         does not show. No check reads the picture or uses {}. Where the picture is what the problem is about, the \
         check reads it: figure. Where a label only repeats a number of the words, write it from a given, \
         \"{{given.long}} cm\", so the two cannot differ.",
        listed(&first),
        if only.len() > 4 { " and more" } else { "" },
        listed(&unshown.iter().take(4).cloned().collect::<Vec<_>>()),
        if only.len() > 1 { "any of its numbers" } else { "its number" }
    ))
}

fn works_out(code: &str) -> bool {
    const WORKS: &[&str] = &["add", "sub", "mul", "div", "pow", "sum", "plus", "minus", "times", "prod"];
    pieces(code).iter().any(|p| p.mark().is_some_and(|m| ["+", "-", "*", "/", "%", "^"].contains(&m)) || p.word().is_some_and(|w| WORKS.contains(&w)))
}

fn picture_shows_answer(problem: &JsonValue, working: &[&str], answers: &[String], told: &Stated, example: bool) -> Option<String> {
    let figure = problem.get("figure").filter(|f| f.is_object())?;
    if example || problem.get("varies").and_then(JsonValue::as_bool) == Some(true) || working.is_empty() || !working.iter().any(|c| works_out(c)) {
        return None;
    }
    let printed = drawn_words_in(figure);
    if printed.iter().any(|t| t.contains(['?', '□', '…']) || t.contains("__") || t.contains("...")) {
        return None;
    }
    let mut right = Vec::new();
    for answer in answers {
        let mut items = vec![answer.trim().to_string()];
        items.extend(math_engine_core::value::answer_items(answer));
        for one in items {
            if let Ok(v) = Rational::parse(one.trim()) {
                if !(v == Rational::from_i64(0) || v == Rational::from_i64(1) || v == Rational::from_i64(2)) {
                    right.push(v);
                }
            }
        }
    }
    let mut shown = Vec::new();
    for text in &printed {
        for number in numbers_on_text(text) {
            if !right.contains(&number.value) || numbers_in(&number.text).iter().all(|t| told.has(&plain(t))) {
                continue;
            }
            push_once(&mut shown, number.text);
        }
    }
    if shown.is_empty() {
        return None;
    }
    Some(format!(
        "The worksheet's picture shows {}, and that is the answer, so the picture gives it away. Write \"?\" where \
         the answer goes, and show it on the key: key_figure with \"{{}}\" in that place. If it is another number \
         that happens to be the same, change one of the two.",
        listed(&shown)
    ))
}

/* ---------- what the question asks ---------- */

/// The unit a question asks for, as it says it, and its power: 2 where it says square, 3 where it says cubic, and 0
/// where it says neither.
fn unit_asked(words: &str, language: &str) -> Option<(UnitRow, String, u8)> {
    let names = unit_words(language);
    let patterns: &[&Regex] = match language {
        "en" => &[
            regex!(r"\bhow many (?:more |fewer |total |whole |full )*(?:(square|cubic) )?([a-z]+)\b"),
            regex!(r"\bin (?:(square|cubic) )?([a-z]+)\s*\?"),
        ],
        "es" => &[
            regex!(r"\bcuant[oa]s (?:mas |menos )?([a-z]+)(?: (cuadrad[oa]s|cubic[oa]s))?\b"),
            regex!(r"\ben ([a-z]+)(?: (cuadrad[oa]s|cubic[oa]s))?\s*\?"),
        ],
        _ => &[],
    };
    for pattern in patterns {
        for caps in pattern.captures_iter(words) {
            let one = caps.get(1).map_or("", |m| m.as_str());
            let two = caps.get(2).map_or("", |m| m.as_str());
            let (word, how) = if names.contains(&one) { (one, two) } else { (two, one) };
            if word.is_empty() || !names.contains(&word) {
                continue;
            }
            let said = match (how.is_empty(), language) {
                (true, _) => word.to_string(),
                (false, "es") => format!("{word} {how}"),
                (false, _) => format!("{how} {word}"),
            };
            let power = if how.is_empty() { 0 } else if how.starts_with("square") || how.starts_with("cuadrad") { 2 } else { 3 };
            return unit_named(word).map(|u| (u, said, power));
        }
    }
    None
}

/// The sign a word for money or an angle stands for: cents ¢, dollars $, degrees °.
fn sign_named(word: &str) -> Option<&'static str> {
    match bare(word).as_str() {
        "¢" | "cent" | "cents" | "centavo" | "centavos" => Some("¢"),
        "$" | "dollar" | "dollars" | "dolar" | "dolares" => Some("$"),
        "°" | "degree" | "degrees" | "grado" | "grados" => Some("°"),
        _ => None,
    }
}

/// The sign a question asks for in its words: "How many cents", "in dollars", "¿Cuántos centavos", or degrees in a
/// question about an angle that names no price.
fn sign_asked(words: &str) -> Option<&'static str> {
    if let Some(caps) = regex!(r"\b(?:how many|cuantos|in|en) (cents?|centavos?|dollars?|dolares?)\b").captures(words) {
        return sign_named(&caps[1]);
    }
    let angle = regex!(r"\b(?:angle|angulo)\b").is_match(words)
        && regex!(r"(?:°|\bdegrees?\b|\bgrados?\b)").is_match(words)
        && !regex!(r"(?:price|cost|precio|cuesta)").is_match(words);
    angle.then_some("°")
}

/// A key written with ¢, $ or ° where the question asks for another of them: "How many cents" with the key "$47".
/// A unit the pack declares and the engine reads is set beside the key's sign where the check is compared.
fn sign_doubts(problem: &JsonValue) -> Vec<String> {
    let mut out = Vec::new();
    for language in text_langs(problem) {
        let answer = match problem.get("answer") {
            Some(JsonValue::Object(by)) => by.get(&language),
            other => other,
        };
        let Some(sign) = answer.and_then(JsonValue::as_str).and_then(written_unit) else { continue };
        let declared = unit_in(problem, &language);
        if !declared.is_empty() && Unit::parse(&declared).is_ok() {
            continue;
        }
        let words = bare(&text_in(problem, &language).join(" "));
        let Some(asked) = sign_named(&declared).or_else(|| sign_asked(&words)) else { continue };
        if asked != sign {
            out.push(format!("The {language} question asks for {asked} and the answer uses {sign}. Check the unit."));
        }
    }
    out
}

fn unit_doubts(problem: &JsonValue) -> Vec<String> {
    let mut out = sign_doubts(problem);
    if problem.get("unit").is_none() {
        return out;
    }
    for language in text_langs(problem) {
        let word = unit_in(problem, &language);
        let Some(measure) = (!word.is_empty()).then(|| measured(&word)).flatten() else { continue };
        let words = bare(&text_in(problem, &language).join(" "));
        if let Some((asked, said, power)) = unit_asked(&words, &language) {
            if asked.name != measure.unit.name || (power != 0 && power != measure.power) {
                out.push(format!(
                    "The {language} text asks for {said}, and the unit of the answer is \"{}\". The answer is in the unit \
                     the question asks for.",
                    measure.word
                ));
                continue;
            }
        }
        if !measure.unit.family.ends_with("length") {
            continue;
        }
        let (area, volume) = match language.as_str() {
            "en" => (
                regex!(r"\b(?:what is|find|calculate|work out) (?:the |its )?(?:total |surface )?area\b"),
                regex!(r"\b(?:what is|find|calculate|work out) (?:the |its )?volume\b"),
            ),
            "es" => (
                regex!(r"\b(?:cual es|halla|hallar|encuentra|calcula|calcular) (?:el |su )?area\b"),
                regex!(r"\b(?:cual es|halla|hallar|encuentra|calcula|calcular) (?:el |su )?volumen\b"),
            ),
            _ => continue,
        };
        if area.is_match(&words) && measure.power != 2 {
            out.push(format!(
                "The {language} text asks for an area, and the unit of the answer is \"{}\". An area is in square units: \"{}²\".",
                measure.word, measure.unit.name
            ));
        } else if volume.is_match(&words) && measure.power != 3 {
            out.push(format!(
                "The {language} text asks for a volume, and the unit of the answer is \"{}\". A volume is in cubic units: \"{}³\".",
                measure.word, measure.unit.name
            ));
        }
    }
    out
}

struct Asks {
    area: &'static Regex,
    perimeter: &'static Regex,
    quotient: Vec<&'static Regex>,
    asked_quotient: Vec<&'static Regex>,
    difference: Vec<&'static Regex>,
    all: &'static Regex,
    product: Vec<&'static Regex>,
    scaling: Vec<&'static Regex>,
    each: &'static Regex,
    groups: &'static Regex,
    how_many: &'static str,
    cut: &'static str,
}

fn asks(language: &str) -> Option<Asks> {
    Some(match language {
        "en" => Asks {
            area: regex!(r"\barea\b"),
            perimeter: regex!(r"\bperimeter\b"),
            quotient: vec![regex!(r"\b(?:equally|evenly)\b"), regex!(r"\bhow many times\b")],
            asked_quotient: vec![regex!(r"\b(?:in|on|to|for|into) each\b"), regex!(r"\b(?:does|did|will|would|can|could|should|do) each\b")],
            difference: vec![
                regex!(r"\bhow (?:many|much) (?:[a-z]+ )?(?:more|fewer|less)\b"),
                regex!(r"\bhow much (?:longer|shorter|taller|older|younger|heavier|lighter|farther|further|higher|lower|bigger|smaller|greater|warmer|colder|faster|slower|wider|deeper)\b"),
                regex!(r"\b(?:are|is|were|was|be|has|have|had) (?:still )?left\b"),
                regex!(r"\bleft over\b"),
                regex!(r"\bremain(?:s|ing)?\b"),
                regex!(r"\bdifference\b"),
            ],
            all: regex!(r"\b(?:in all|altogether|all together|in total|total|combined|are there|is there)\b"),
            product: vec![regex!(r"\b\d+(?:\.\d+)? [a-z]+s of \d")],
            scaling: vec![regex!(r"\btimes as (?:many|much|long|tall|far|heavy|old|big|wide|high)\b")],
            each: regex!(r"\b(?:each|every)\b"),
            groups: regex!(r"\b(?:in|into) ([a-z]+s) of \d"),
            how_many: r"\bhow many ",
            cut: "if",
        },
        "es" => Asks {
            area: regex!(r"\barea\b"),
            perimeter: regex!(r"\bperimetro\b"),
            quotient: vec![regex!(r"\b(?:en partes iguales|a partes iguales|por igual|equitativamente)\b"), regex!(r"\bcuantas veces\b")],
            asked_quotient: vec![
                regex!(r"\b(?:en|a|para) cada\b"),
                regex!(r"\bcada (?:uno|una|amigo|amiga|nino|nina|persona|estudiante|alumno|alumna|equipo|grupo|bolsa|caja|fila)\b"),
            ],
            difference: vec![regex!(r"\bcuant[oa]s? (?:[a-z]+ )?(?:mas|menos)\b"), regex!(r"\b(?:quedan|queda|sobran|sobra|restan)\b"), regex!(r"\bdiferencia\b")],
            all: regex!(r"\b(?:en total|en todo|juntos|juntas|hay)\b"),
            product: vec![regex!(r"\b\d+(?:\.\d+)? [a-z]+s de \d")],
            scaling: vec![regex!(r"\bveces (?:mas|tantos|tantas)\b")],
            each: regex!(r"\bcada\b"),
            groups: regex!(r"\b(?:en) ([a-z]+s) de \d"),
            how_many: r"\bcuant[oa]s ",
            cut: "si",
        },
        _ => return None,
    })
}

/// The question a problem asks, its main clause alone: "If each box holds 6, how many do 4 boxes hold?" asks "how
/// many do 4 boxes hold".
fn question_in(words: &str, cut: &str) -> String {
    let chars: Vec<char> = words.chars().collect();
    let mut sentences = Vec::new();
    let mut cur = String::new();
    let mut i = 0;
    while i < chars.len() {
        let c = chars[i];
        cur.push(c);
        if matches!(c, '.' | '?' | '!') && chars.get(i + 1).is_none_or(|n| n.is_whitespace()) {
            sentences.push(cur.trim().to_string());
            cur.clear();
        }
        i += 1;
    }
    if !cur.trim().is_empty() {
        sentences.push(cur.trim().to_string());
    }
    let asked: Vec<&String> = sentences.iter().filter(|s| s.contains('?')).collect();
    let question = asked.last().copied().or(sentences.last()).cloned().unwrap_or_default();
    let question = question.trim_start_matches(['¿', '¡', ' ']).to_string();
    let lead = re(&format!(r"^{cut}[^,]*,\s*"));
    let inner = re(&format!(r"[,\s]+{cut}\b[\s\S]*$"));
    let q = lead.replace(&question, "").into_owned();
    inner.replace(&q, "").into_owned()
}

fn reference_after_comparison(text: &str) -> Option<(String, bool, bool)> {
    // Detect multiplicative or additive comparison sentences:
    //   "<S> ... times as <adj> [noun] as [a/an/the] <O>"
    //   "<S> ... twice as <adj> [noun] as [a/an/the] <O>"
    //   "<S> ... times more [noun] than [a/an/the] <O>"
    //   "<S> ... <k> [unit] taller/longer/more/... than [a/an/the] <O>"
    // Returns (reference_noun, is_multiplicative, larger_is_subject).
    let mult_as = regex!(r"\b(?:times|twice)\s+as\s+(?:many|much|long|tall|far|heavy|old|big|wide|high|fast|expensive|great|large|small|short)(?:\s+[a-z]+)?\s+as\s+(?:(?:a|an|the)\s+)?([a-z]+)");
    if let Some(c) = mult_as.captures(text) {
        return Some((c[1].to_string(), true, true));
    }
    let mult_more = regex!(r"\b(?:times|twice)\s+(?:more|greater|larger|bigger|taller|longer|older|heavier|higher|wider|farther|further)(?:\s+[a-z]+)?\s+than\s+(?:(?:a|an|the)\s+)?([a-z]+)");
    if let Some(c) = mult_more.captures(text) {
        return Some((c[1].to_string(), true, true));
    }
    let add_more = regex!(r"\b(?:more|taller|longer|older|heavier|farther|further|higher|wider|bigger|larger|greater|faster|warmer|deeper)(?:\s+[a-z]+)?\s+than\s+(?:(?:a|an|the)\s+)?([a-z]+)");
    if let Some(c) = add_more.captures(text) {
        return Some((c[1].to_string(), false, true));
    }
    let add_less = regex!(r"\b(?:fewer|less|shorter|younger|lighter|lower|smaller|slower|colder|narrower)(?:\s+[a-z]+)?\s+than\s+(?:(?:a|an|the)\s+)?([a-z]+)");
    if let Some(c) = add_less.captures(text) {
        return Some((c[1].to_string(), false, false));
    }
    None
}

fn operation_asked(words: &str, language: &str) -> Option<(&'static str, String)> {
    let reading = asks(language)?;
    let question = question_in(words, reading.cut);
    let statement = &words[..words.rfind(question.as_str()).unwrap_or(0)];
    let first = |patterns: &[&Regex], text: &str| patterns.iter().find_map(|p| p.find(text).map(|m| m.as_str().to_string()));
    if let Some(hit) = reading.area.find(&question) {
        if !reading.perimeter.is_match(&question) {
            return Some(("area", hit.as_str().to_string()));
        }
    }
    if let Some(hit) = reading.perimeter.find(&question) {
        if !reading.area.is_match(&question) {
            return Some(("perimeter", hit.as_str().to_string()));
        }
    }
    if let Some(hit) = first(&reading.quotient, words).or_else(|| first(&reading.asked_quotient, &question)) {
        return Some(("quotient", hit));
    }
    if let Some(grouped) = reading.groups.captures(statement) {
        if re(&format!(r"{}{}\b", reading.how_many, regex_lite::escape(&grouped[1]))).is_match(&question) {
            return Some(("quotient", grouped[0].to_string()));
        }
    }
    let has_scaling_stmt = language == "en"
        && regex!(r"\b(?:times|twice)\s+(?:as\s+(?:many|much|long|tall|far|heavy|old|big|wide|high)|more\b)").is_match(statement);
    if let Some(hit) = first(&reading.difference, &question) {
        // Two-step comparison: multiplicative statement followed by a "how much taller/more" question.
        if has_scaling_stmt && regex!(r"\bhow\s+(?:much|many)\s+(?:[a-z]+\s+)?(?:more|fewer|less|longer|shorter|taller|older|younger|heavier|lighter|farther|further|higher|lower|bigger|smaller|greater)\b").is_match(&question) {
            return Some(("two_step_diff", hit));
        }
        return Some(("difference", hit));
    }
    if language == "en" {
        if let Some((ref_noun, is_mult, larger_is_subj)) = reference_after_comparison(statement) {
            let asks_ref = re(&format!(r"\b{}\b", regex_lite::escape(&ref_noun))).is_match(&question);
            if is_mult {
                let hit = regex!(r"\b(?:times|twice)\s+(?:as\s+[a-z]+|more)").find(statement).map(|m| m.as_str().to_string()).unwrap_or_else(|| "times".into());
                return Some((if asks_ref { "quotient" } else { "product" }, hit));
            }
            let hit = regex!(r"\b(?:more|fewer|less|taller|shorter|longer|older|younger|heavier|lighter|higher|lower|bigger|smaller|larger|greater|farther|further|wider|faster|slower|warmer|colder|deeper)\b[^.,?!]*\bthan\b")
                .find(statement)
                .map(|m| m.as_str().to_string())
                .unwrap_or_else(|| "than".into());
            let op = match (larger_is_subj, asks_ref) {
                (true, true) | (false, false) => "difference",
                (true, false) | (false, true) => "sum",
            };
            return Some((op, hit));
        }
    }
    if let Some(hit) = first(&reading.scaling, words) {
        return Some(("scaling", hit));
    }
    if let Some(hit) = first(&reading.product, words) {
        return Some(("product", hit));
    }
    if let Some(hit) = reading.each.find(statement) {
        if reading.all.is_match(&question) {
            return Some(("product", hit.as_str().to_string()));
        }
    }
    None
}

fn operation_doubts(read: &[Reading], worked: &Value) -> Vec<String> {
    let Value::Rational(answered) = worked else { return Vec::new() };
    let (mut asked, mut numbers, mut language, mut clash, mut decimal, mut twice) =
        (None::<(&str, String)>, None::<Vec<Rational>>, String::new(), false, false, false);
    for one in read {
        let code = one.language.clone();
        if asks(&code).is_none() {
            continue;
        }
        if one.lines.iter().any(|l| l.contains("\\(") || l.contains("\\[") || l.contains("$$")) {
            continue;
        }
        let written = one.filled.join(" ");
        let read_txt = regex!(r"(\d),(\d{3})").replace_all(&bare(&written), "$1$2").into_owned();
        let Some(found) = operation_asked(&read_txt, &code) else { continue };
        match &asked {
            Some(a) if a.0 != found.0 => {
                clash = true;
                continue;
            }
            Some(_) => continue,
            None => {}
        }
        asked = Some(found);
        language = code.clone();
        twice = code == "en" && regex!(r"\btwice\b").is_match(&read_txt);
        let stated = numbers_on_text(&written);
        decimal = stated.iter().any(|n| n.text.contains('.'));
        numbers = Some(stated.into_iter().map(|n| n.value).collect());
    }
    let (Some((name, said_words)), Some(mut numbers)) = (asked, numbers) else { return Vec::new() };
    if twice && numbers.len() == 1 {
        numbers.push(Rational::from_i64(2));
    }
    let zero = Rational::from_i64(0);
    if clash || numbers.len() != 2 || numbers.iter().any(|n| *n == zero) {
        return Vec::new();
    }
    let (a, b) = (numbers[0].clone(), numbers[1].clone());
    let (big, small) = if a >= b { (a.clone(), b.clone()) } else { (b.clone(), a.clone()) };
    let two = Rational::from_i64(2);
    let said = |v: &Rational| {
        let value = Value::Rational(v.clone());
        value.format_as(if decimal { Some(ShowAs::Decimal) } else { None }).unwrap_or_else(|_| value.to_string())
    };
    if name == "two_step_diff" {
        let prod = a.clone() * b.clone();
        if *answered == prod {
            let expected = (prod.clone() - big.clone()).abs();
            return vec![format!(
                "The {language} words ask a two-step comparison (\"{said_words}\"), and the check's answer, {}, stops at the product {} × {}. \
                 Subtract the smaller quantity {} to find the difference: {}.",
                said(answered),
                said(&a),
                said(&b),
                said(&big),
                said(&expected)
            )];
        }
        return Vec::new();
    }
    let mut results: Vec<(&str, Rational)> = vec![
        ("sum", a.clone() + b.clone()),
        ("difference", big.clone() - small.clone()),
        ("product", a.clone() * b.clone()),
        ("quotient", match big.clone() / small.clone() {
            Ok(q) => q,
            Err(_) => return Vec::new(),
        }),
    ];
    let measured_ask = name == "area" || name == "perimeter";
    if measured_ask {
        results.push(("perimeter", (a.clone() + b.clone()) * two.clone()));
        if let Ok(half) = a.clone() * b.clone() / two.clone() {
            results.push(("half", half));
        }
    }
    let right: &[&str] = match name {
        "area" => &["product", "half"],
        "perimeter" => &["perimeter"],
        "scaling" => &["product", "quotient"],
        other => &[if other == "sum" { "sum" } else { other }],
    };
    let gives: Vec<&str> = results.iter().filter(|(_, v)| v == answered).map(|(n, _)| *n).collect();
    if gives.is_empty() || gives.iter().any(|g| right.contains(g)) {
        return Vec::new();
    }
    let get = |n: &str| results.iter().find(|(k, _)| *k == n).map(|(_, v)| v.clone()).unwrap_or_else(|| zero.clone());
    let named = |n: &str| match n {
        "sum" => "the sum",
        "difference" => "the difference",
        "product" => "the product",
        "quotient" => "the quotient",
        "perimeter" => "twice the sum",
        _ => "half the product",
    };
    let should = match name {
        "area" => format!(
            "The area of a rectangle {} by {} is {}, and of a right triangle with those legs {}.",
            said(&a),
            said(&b),
            said(&get("product")),
            said(&get("half"))
        ),
        "perimeter" => format!("The perimeter of a rectangle {} by {} is {}.", said(&a), said(&b), said(&get("perimeter"))),
        "scaling" => format!("Their product is {} and their quotient is {}.", said(&get("product")), said(&get("quotient"))),
        other => format!("Their {other} is {}.", said(&get(other))),
    };
    vec![format!(
        "The {language} words ask for {} (\"{said_words}\"), and the check's answer, {}, is {} of {} and {}. {should} A \
         check works out the problem its words ask: read the question, then what the check returns.",
        if measured_ask {
            format!("the {name}")
        } else if name == "scaling" {
            "a comparison by multiplication or division".to_string()
        } else {
            format!("a {name}")
        },
        said(answered),
        named(gives[0]),
        said(&a),
        said(&b)
    )]
}

/* ---------- expressions printed and typed apart ---------- */

fn poly_plain(p: &Poly) -> String {
    plain_math(&p.format_latex())
}

/// A statement of logic as the kit reads it, with its letters in order, or None for words that are not one or for a
/// letter alone: (p \land q) \to p and (p and q) -> p are both read.
fn statement(written: &str) -> Option<String> {
    let Ok(Value::List(letters)) = math_engine_core::logic::logic(written, "letters", &[]) else { return None };
    let letters: Vec<String> = letters.iter().map(Value::to_string).collect();
    let lone = letters.len() == 1 && written.trim() == letters[0];
    (!lone).then(|| letters.join(","))
}

/// A statement of logic printed in LaTeX, written with its signs: (p \land q) \to p is (p ∧ q) → p.
fn statement_plain(written: &str) -> String {
    let signed = regex!(r"\\(leftrightarrow|Leftrightarrow|iff|rightarrow|Rightarrow|implies|to|land|wedge|lor|vee|lnot|neg|oplus)\b")
        .replace_all(written, |caps: &regex_lite::Captures| {
            match &caps[1] {
                "leftrightarrow" | "Leftrightarrow" | "iff" => "↔ ",
                "rightarrow" | "Rightarrow" | "implies" | "to" => "→ ",
                "land" | "wedge" => "∧ ",
                "lor" | "vee" => "∨ ",
                "oplus" => "⊕ ",
                _ => "¬",
            }
        });
    plain_math(&signed).replace("¬ ", "¬")
}

fn same_statement(one: &str, other: &str) -> bool {
    matches!(math_engine_core::logic::logic(one, "matches", &[Value::Text(other.to_string())]), Ok(Value::Bool(true)))
}

fn printed_ties(read: &[Reading], codes: &[(String, String)]) -> Vec<String> {
    let mut printed: Vec<(Poly, String)> = Vec::new();
    // Statements of logic printed, each with its letters: a check that types another one is asked about it.
    let mut statements: Vec<(String, String)> = Vec::new();
    let mut seen = HashSet::new();
    for one in read {
        for filled in &one.filled {
            for (math, inner) in segments(&filled) {
                if !math || !seen.insert(inner.clone()) {
                    continue;
                }
                if let Some(letters) = statement(&inner) {
                    statements.push((letters, inner.trim().to_string()));
                    continue;
                }
                for side in regex!(r"=|<|>|≤|≥|≠|\\(?:le|ge|lt|gt|leq|geq|neq?|to|rightarrow|approx)\b|, |;").split(&inner) {
                    if let Some((_, poly)) = (!side.trim().is_empty()).then(|| read_poly(side)).flatten() {
                        printed.push((poly, side.trim().to_string()));
                    }
                }
            }
        }
    }
    let mut out = Vec::new();
    if printed.is_empty() && statements.is_empty() {
        return out;
    }
    for (name, code) in codes {
        let all = pieces(code);
        for (i, piece) in all.iter().enumerate() {
            if let (Some("Logic"), Some("("), Some(Piece::Text(typed)), Some(")"), false) = (
                piece.word(),
                all.get(i + 1).and_then(Piece::mark),
                all.get(i + 2),
                all.get(i + 3).and_then(Piece::mark),
                i > 0 && all[i - 1].mark() == Some("."),
            ) {
                let Some(letters) = statement(typed) else { continue };
                if statements.iter().any(|(_, written)| same_statement(typed, written)) {
                    continue;
                }
                if let Some((_, written)) = statements.iter().find(|(other, _)| *other == letters) {
                    push_once(
                        &mut out,
                        format!(
                            "{name} writes {typed}, and the problem prints {}: another statement. Give it once, in a given, \
                             and the words and the check read the same one: {{given.s}} in the text and Logic(given.s) in the check.",
                            statement_plain(written)
                        ),
                    );
                }
                continue;
            }
            if printed.is_empty() || piece.word() != Some("P") || all.get(i + 1).and_then(Piece::mark) != Some("(") || (i > 0 && all[i - 1].mark() == Some(".")) {
                continue;
            }
            let (mut numbers, mut sign, mut fine) = (Vec::new(), "", true);
            let mut j = i + 2;
            while j < all.len() && all[j].mark() != Some(")") {
                let before = all[j - 1].mark();
                let next = all.get(j + 1).and_then(Piece::mark);
                if all[j].mark() == Some("-") && sign.is_empty() && matches!(before, Some("(" | ",")) {
                    sign = "-";
                    j += 1;
                    continue;
                }
                if let (Some(n), Some("," | ")")) = (all[j].number(), next) {
                    numbers.push(format!("{sign}{n}"));
                    sign = "";
                    j += if next == Some(",") { 2 } else { 1 };
                    continue;
                }
                fine = false;
                break;
            }
            if !fine || numbers.len() < 2 {
                continue;
            }
            let Ok(coeffs) = numbers.iter().map(|n| Rational::parse(n)).collect::<Result<Vec<_>, _>>() else { continue };
            let typed = Poly::new('x', coeffs.into_iter().rev().collect());
            let near = |other: &Poly| {
                let (a, b) = (&typed.coeffs, &other.coeffs);
                if a.len() != b.len() {
                    return "far";
                }
                let differ = a.iter().zip(b).filter(|(x, y)| x != y).count();
                if differ == 0 {
                    "same"
                } else if differ == 1 || a.iter().zip(b).all(|(x, y)| x == y || -x.clone() == *y) {
                    "near"
                } else {
                    "far"
                }
            };
            if printed.iter().any(|(p, _)| near(p) == "same") {
                continue;
            }
            if let Some((_, written)) = printed.iter().find(|(p, _)| near(p) == "near") {
                push_once(
                    &mut out,
                    format!(
                        "{name} builds {}, and the problem prints {}: a sign or a number differs. Give the expression once, \
                         in a given, and the words and the check read the same one: e = \"{}\" under [problem.given], \
                         \\({{given.e}}\\) in the text and P(given.e) in the check.",
                        poly_plain(&typed),
                        plain_math(written),
                        plain_math(written)
                    ),
                );
            }
        }
    }
    out
}

/* ---------- languages that say the same problem ---------- */

struct Read {
    language: String,
    digits: Stated,
    words: Stated,
    order: Vec<String>,
    places: BTreeSet<String>,
    amounts: BTreeMap<String, BTreeMap<String, String>>,
}

fn languages_agree(problem: &JsonValue, numbers: Option<&JsonValue>, said: Option<&JsonValue>) -> Vec<String> {
    let langs = text_langs(problem);
    if langs.len() < 2 {
        return Vec::new();
    }
    let place = placeholder();
    let read: Vec<Read> = langs
        .iter()
        .map(|language| {
            let marks = marks_in(numbers, language);
            let names = unit_words(language);
            let mut r = Read {
                language: language.clone(),
                digits: Stated::default(),
                words: Stated::default(),
                order: Vec::new(),
                places: BTreeSet::new(),
                amounts: BTreeMap::new(),
            };
            for line in text_in(problem, language) {
                for c in place.captures_iter(&line) {
                    if &c[1] == "given" {
                        r.places.insert(c[2].to_string());
                    }
                }
                let typed = place.replace_all(&line, " ").into_owned();
                let local = marks.as_ref().map_or(typed.clone(), |m| from_local(&typed, m));
                let marked = place.replace_all(&line, |c: &regex_lite::Captures| if &c[1] == "given" { format!("⟦{}⟧", &c[2]) } else { " ".into() }).into_owned();
                let marked = marks.as_ref().map_or(marked.clone(), |m| from_local(&marked, m));
                for c in regex!(r"(\d+(?:[.,]\d+)*|⟦[a-z0-9_]+⟧)\s?([A-Za-z\x{00c0}-\x{024f}]+)").captures_iter(&marked) {
                    let key = bare(&c[2]);
                    if let Some(unit) = unit_named(&key) {
                        if names.contains(&key.as_str()) || UNIT_SIGNS.contains(&key.as_str()) {
                            let of = if c[1].starts_with('⟦') { c[1].to_string() } else { plain(&c[1]) };
                            r.amounts.entry(of).or_default().insert(unit.name.to_string(), c[2].to_string());
                        }
                    }
                }
                r.digits.state_all(&local);
                r.words.state_words(&typed, language, said.and_then(|s| s.get(language)));
                r.order.extend(numbers_in(&set_plain(&local)).iter().map(|t| plain(t)));
            }
            r
        })
        .collect();
    let mut out = Vec::new();
    let first = &read[0];
    for other in &read[1..] {
        let lacking = |one: &Read, two: &Read| {
            let mut found: Vec<String> = one
                .digits
                .numbers
                .iter()
                .filter(|n| !counted(n) && !two.digits.has(n) && !two.words.has(n) && one.order.contains(n))
                .cloned()
                .collect();
            found.sort_by_key(|n| one.order.iter().position(|o| o == n));
            found
        };
        let (here, there) = (lacking(first, other), lacking(other, first));
        if !here.is_empty() || !there.is_empty() {
            let rows: Vec<String> = [(&here, first, other), (&there, other, first)]
                .iter()
                .filter(|(row, _, _)| !row.is_empty())
                .map(|(row, a, b)| format!("{} in {} and not in {}", listed(row), a.language, b.language))
                .collect();
            out.push(format!(
                "The text states {}. Each language says the same problem, so each states the same numbers.",
                rows.join(", and ")
            ));
            continue;
        }
        let named: Vec<(&String, &Read, &Read)> = first
            .places
            .iter()
            .filter(|n| !other.places.contains(*n))
            .map(|n| (n, first, other))
            .chain(other.places.iter().filter(|n| !first.places.contains(*n)).map(|n| (n, other, first)))
            .collect();
        if let Some((name, a, b)) = named.first() {
            out.push(format!(
                "The text prints {{given.{name}}} in {} and not in {}. Each language says the same problem, so each \
                 prints the same givens.",
                a.language, b.language
            ));
            continue;
        }
        let mut sorted_a = first.order.clone();
        sorted_a.sort();
        let mut sorted_b = other.order.clone();
        sorted_b.sort();
        if first.order != other.order && sorted_a == sorted_b {
            out.push(format!(
                "The numbers come in another order in {} ({}) than in {} ({}). If the two say the same thing, state the \
                 numbers once, as givens, and each language prints the same number for the same thing: {{given.apples}}.",
                other.language,
                other.order.join(", "),
                first.language,
                first.order.join(", ")
            ));
            continue;
        }
        for (of, mine) in &first.amounts {
            let Some(theirs) = other.amounts.get(of) else { continue };
            if mine.keys().any(|u| theirs.contains_key(u)) {
                continue;
            }
            let said = |units: &BTreeMap<String, String>| {
                let name = if of.starts_with('⟦') { format!("{{given.{}}}", of.trim_matches(['⟦', '⟧'])) } else { of.clone() };
                format!("{name} {}", units.values().next().cloned().unwrap_or_default())
            };
            out.push(format!(
                "The text says {} in {} and {} in {}: two units for one amount. Each language gives the same amounts in \
                 the same units.",
                said(mine),
                first.language,
                said(theirs),
                other.language
            ));
            break;
        }
    }
    out
}

/* ---------- an answer that leaves solutions out, a sign typed, a verdict tried ---------- */

fn equations_in(text: &str) -> Vec<(String, String, String)> {
    let mut spans: Vec<String> = Vec::new();
    let rest = regex!(r"\\\((.*?)\\\)").replace_all(text, |c: &regex_lite::Captures| {
        spans.push(c[1].to_string());
        " ; ".to_string()
    });
    for piece in regex!(r"[;?!]|[.,](?:\s|$)").split(&rest) {
        let Some(at) = piece.find('=') else { continue };
        if piece[at + 1..].contains('=') {
            continue;
        }
        let keep = |w: &&str| !regex!(r"[A-Za-z\x{00c0}-\x{024f}]{2,}").is_match(w) && regex!(r"^[0-9A-Za-z^(){}+\-−*/.·×]+$").is_match(w);
        let mut left: Vec<&str> = piece[..at].split_whitespace().rev().take_while(|w| keep(w)).collect();
        left.reverse();
        let right: Vec<&str> = piece[at + 1..].split_whitespace().take_while(|w| keep(w)).collect();
        spans.push(format!("{} = {}", left.join(" "), right.join(" ")));
    }
    let mut found = Vec::new();
    for span in spans {
        let sides: Vec<&str> = span.split('=').collect();
        if sides.len() != 2 || sides[0].trim().is_empty() || sides[1].trim().is_empty() || regex!(r"[<>≤≥]|\\(?:le|ge|lt|gt|ne)\b").is_match(&span) {
            continue;
        }
        found.push((span.split_whitespace().collect::<Vec<_>>().join(" "), sides[0].to_string(), sides[1].to_string()));
    }
    found
}

fn single_equation_solution(worked: &Value) -> Option<(Option<String>, Value)> {
    let is_scalar = |v: &Value| v.is_number() || Exact::from_value(v).is_ok();
    if is_scalar(worked) {
        return Some((None, worked.clone()));
    }
    let extract_var = |v: &Value| -> Option<String> {
        match v {
            Value::Text(s) if s.len() == 1 && s.chars().all(|c| c.is_ascii_alphabetic()) => Some(s.clone()),
            Value::Poly(p) if p.degree() == Some(1) && p.coeffs.len() == 2 && p.coeffs[0].is_zero() && p.coeffs[1] == Rational::one() => {
                Some(p.var.to_string())
            }
            _ => None,
        }
    };
    match worked {
        Value::Structured(item) => {
            let Structured::Equation { left, right, .. } = item.as_ref() else { return None };
            if let (Some(var), true) = (extract_var(left), is_scalar(right)) {
                return Some((Some(var), right.clone()));
            }
            if let (Some(var), true) = (extract_var(right), is_scalar(left)) {
                return Some((Some(var), left.clone()));
            }
            None
        }
        Value::Comparison(c) if c.op == "=" => {
            let as_scalar = |v: Value| match v {
                Value::Poly(ref p) if p.degree().unwrap_or(0) == 0 => {
                    Value::Rational(p.coeffs.first().cloned().unwrap_or_else(Rational::zero))
                }
                other => other,
            };
            let lv = as_scalar(c.left.clone().into_value('x'));
            let rv = as_scalar(c.right.clone().into_value('x'));
            if let (Some(var), true) = (extract_var(&lv), is_scalar(&rv)) {
                return Some((Some(var), rv));
            }
            if let (Some(var), true) = (extract_var(&rv), is_scalar(&lv)) {
                return Some((Some(var), lv));
            }
            None
        }
        _ => None,
    }
}

struct RootFilter {
    allowed: Vec<Value>,
    explicit_sign: Option<&'static str>,
    narrowed_explicitly: bool,
    any_one: bool,
}

fn exact_cmp_val(a: &Value, b: &Value) -> Option<std::cmp::Ordering> {
    let ea = Exact::from_value(a).ok()?;
    let eb = Exact::from_value(b).ok()?;
    ea.add(&eb.neg()).ok()?.sign().ok()
}

fn filter_root_cmp(roots: Vec<Value>, op: &str, bound: &Rational) -> Vec<Value> {
    let bval = Value::Rational(bound.clone());
    roots
        .into_iter()
        .filter(|r| match exact_cmp_val(r, &bval) {
            Some(std::cmp::Ordering::Less) => matches!(op, "<" | "<=" | "!="),
            Some(std::cmp::Ordering::Equal) => matches!(op, "<=" | ">="),
            Some(std::cmp::Ordering::Greater) => matches!(op, ">" | ">=" | "!="),
            None => true,
        })
        .collect()
}

fn filter_roots_for_prompt(
    words: &str,
    eq_var: &str,
    raw_constraint: Option<&str>,
    roots: &[Value],
) -> RootFilter {
    let mut allowed = roots.to_vec();
    let mut explicit_sign: Option<&'static str> = None;
    let mut narrowed_explicitly = false;
    let mut any_one = false;

    if let Some(c) = raw_constraint {
        match c {
            "positive" => {
                allowed = filter_root_cmp(allowed, ">", &Rational::zero());
                explicit_sign = Some("positive");
                narrowed_explicitly = true;
            }
            "nonnegative" => {
                allowed = filter_root_cmp(allowed, ">=", &Rational::zero());
                explicit_sign = Some("nonnegative");
                narrowed_explicitly = true;
            }
            "negative" => {
                allowed = filter_root_cmp(allowed, "<", &Rational::zero());
                explicit_sign = Some("negative");
                narrowed_explicitly = true;
            }
            _ => {}
        }
    }

    // Drop attributed sentences ("Sam says ...", "Ana claims ...") so someone else's claim does not filter roots.
    let attrib = regex!(r"(?i)\b(?:says|said|claims|claimed|thinks|thought|argues|argued|believes|believed|dice|afirma|cree)\b");
    let non_attrib_sentences: Vec<String> = regex!(r"[.?!;\n]+")
        .split(words)
        .filter(|s| !s.trim().is_empty() && !attrib.is_match(s))
        .map(|s| s.to_string())
        .collect();
    let non_attrib = non_attrib_sentences.join(". ");
    let norm = non_attrib
        .replace(r"\(", " ")
        .replace(r"\)", " ")
        .replace(r"\geq", ">=")
        .replace(r"\ge", ">=")
        .replace('≥', ">=")
        .replace(r"\leq", "<=")
        .replace(r"\le", "<=")
        .replace('≤', "<=")
        .replace(r"\neq", "!=")
        .replace(r"\ne", "!=")
        .replace('≠', "!=")
        .replace(r"\lt", "<")
        .replace(r"\gt", ">")
        .replace(['−', '–'], "-");

    let v = regex_lite::escape(eq_var);
    let num_pat = r"-?\d+(?:\.\d+)?(?:/\d+)?";
    let re_left = re(&format!(r"(?i)(?:^|[^A-Za-z]){v}\s*(>=|<=|!=|<|>)\s*({num_pat})(?:$|[^0-9A-Za-z/])"));
    for caps in re_left.captures_iter(&norm) {
        if let Ok(q) = Rational::parse(&caps[2]) {
            allowed = filter_root_cmp(allowed, &caps[1], &q);
            narrowed_explicitly = true;
        }
    }
    let re_right = re(&format!(r"(?i)(?:^|[^0-9A-Za-z/])({num_pat})\s*(>=|<=|!=|<|>)\s*{v}(?:$|[^A-Za-z])"));
    for caps in re_right.captures_iter(&norm) {
        if let Ok(q) = Rational::parse(&caps[1]) {
            let flipped = match &caps[2] {
                "<" => ">",
                "<=" => ">=",
                ">" => "<",
                ">=" => "<=",
                other => other,
            };
            allowed = filter_root_cmp(allowed, flipped, &q);
            narrowed_explicitly = true;
        }
    }
    let re_neq_words = re(&format!(r"(?i)\b{v}\s+(?:is\s+not|not\s+equal\s+to|no\s+es|distint[oa]\s+de)\s+({num_pat})"));
    for caps in re_neq_words.captures_iter(&norm) {
        if let Ok(q) = Rational::parse(&caps[1]) {
            allowed = filter_root_cmp(allowed, "!=", &q);
            narrowed_explicitly = true;
        }
    }
    if re(&format!(r"(?i)(?:\b{v}\s+is\s+non-?zero\b|\bnon-?zero\s+{v}\b)")).is_match(&norm) {
        allowed = filter_root_cmp(allowed, "!=", &Rational::zero());
        narrowed_explicitly = true;
    }
    if re(&format!(r"(?i)(?:\b{v}\s+is\s+non-?negative\b|\bnon-?negative\s+{v}\b)")).is_match(&norm) {
        allowed = filter_root_cmp(allowed, ">=", &Rational::zero());
        if explicit_sign.is_none() {
            explicit_sign = Some("nonnegative");
        }
        narrowed_explicitly = true;
    }
    if re(&format!(r"(?i)\b{v}\s+is\s+positive\b")).is_match(&norm) {
        allowed = filter_root_cmp(allowed, ">", &Rational::zero());
        explicit_sign = Some("positive");
        narrowed_explicitly = true;
    }
    if re(&format!(r"(?i)\b{v}\s+is\s+negative\b")).is_match(&norm) {
        allowed = filter_root_cmp(allowed, "<", &Rational::zero());
        explicit_sign = Some("negative");
        narrowed_explicitly = true;
    }

    // Prose sign restrictions tied to a solution/root/value/number/variable (not "positive attitude").
    let target_noun = r"(?:solutions?|roots?|values?|numbers?|answers?|soluci[oó]n(?:es)?|ra[ií]ces|ra[ií]z|valor(?:es)?|n[uú]meros?)";
    let nonneg_tied = re(&format!(r"(?i)(?:\bnon-?negative\s+{target_noun}\b|\b{target_noun}\s+no\s+negativ[oa]s?\b|\bnon-?negative\s+{v}\b)"));
    let pos_tied = re(&format!(r"(?i)(?:\bpositiv[eoa]s?\s+{target_noun}\b|\b{target_noun}\s+positiv[eoa]s?\b)"));
    let neg_tied = re(&format!(r"(?i)(?:\bnegativ[eoa]s?\s+{target_noun}\b|\b{target_noun}\s+negativ[eoa]s?\b)"));
    let both_pos_neg = regex!(r"(?i)\b(?:positive\s+and\s+(?:the\s+)?negative|negative\s+and\s+(?:the\s+)?positive|positiv[oa]s?\s+y\s+(?:la\s+|el\s+)?negativ[oa]s?)\b");
    let inclusive_neg = regex!(r"(?i)\b(?:not\s+forget|don'?t\s+forget|remember|include|including|also|all)\b");

    let has_pos_tied = pos_tied.is_match(&non_attrib);
    let has_neg_tied = neg_tied.is_match(&non_attrib);
    let has_both = both_pos_neg.is_match(&non_attrib) || (has_pos_tied && has_neg_tied);

    if !has_both {
        if nonneg_tied.is_match(&non_attrib) {
            allowed = filter_root_cmp(allowed, ">=", &Rational::zero());
            if explicit_sign.is_none() {
                explicit_sign = Some("nonnegative");
            }
            narrowed_explicitly = true;
        } else if has_pos_tied && explicit_sign.is_none() {
            allowed = filter_root_cmp(allowed, ">", &Rational::zero());
            explicit_sign = Some("positive");
            narrowed_explicitly = true;
        } else if has_neg_tied && explicit_sign.is_none() {
            let neg_suppressed = non_attrib_sentences
                .iter()
                .any(|s| neg_tied.is_match(s) && inclusive_neg.is_match(s));
            if !neg_suppressed {
                allowed = filter_root_cmp(allowed, "<", &Rational::zero());
                explicit_sign = Some("negative");
                narrowed_explicitly = true;
            }
        }
    }

    // Physical non-negative context: only when the prompt asks for the quantity or binds `eq_var` directly to it.
    if explicit_sign.is_none() && !has_both {
        let phys_noun = r"(?:side(?:\s+length)?|length|width|height|radius|diameter|distance|perimeter|area|volume|time)";
        let asks_phys = re(&format!(r"(?i)\b(?:how\s+(?:long|tall|wide|far)|how\s+many\s+(?:seconds|meters|feet|inches|cm|hours|minutes)|(?:find|solve\s+for)\s+(?:the\s+)?{phys_noun})\b"));
        let binds_var = re(&format!(
            r"(?i)(?:\b{phys_noun}\s+{v}\b|\b{v}\s+(?:seconds|meters|feet|inches|cm|km|mi|hours|minutes|units)\b|\b{v}\s+is\s+(?:the\s+|a\s+)?{phys_noun}\b)"
        ));
        if asks_phys.is_match(&non_attrib) || binds_var.is_match(&non_attrib) {
            allowed = filter_root_cmp(allowed, ">=", &Rational::zero());
        }
    }

    // Extremum and "one solution" prose.
    if regex!(r"(?i)\b(?:largest|greatest|larger|mayor)\b").is_match(&non_attrib) && allowed.len() >= 2 {
        if let Some(max_r) = allowed
            .iter()
            .max_by(|a, b| exact_cmp_val(a, b).unwrap_or(std::cmp::Ordering::Equal))
            .cloned()
        {
            allowed = vec![max_r];
            narrowed_explicitly = true;
        }
    } else if regex!(r"(?i)\b(?:smallest|least|smaller|menor)\b").is_match(&non_attrib) && allowed.len() >= 2 {
        if let Some(min_r) = allowed
            .iter()
            .min_by(|a, b| exact_cmp_val(a, b).unwrap_or(std::cmp::Ordering::Equal))
            .cloned()
        {
            allowed = vec![min_r];
            narrowed_explicitly = true;
        }
    }
    if regex!(r"(?i)\b(?:find|give|name|state)\s+one\s+solution\b|\bone\s+solution\b|\buna\s+soluci[oó]n\b").is_match(&non_attrib) {
        any_one = true;
    }

    RootFilter { allowed, explicit_sign, narrowed_explicitly, any_one }
}

fn dropped_solution(raw: &JsonValue, read: &[Reading], worked: &Value) -> Option<String> {
    let solve = regex!(r"(?i)\b(?:solve|solutions?|roots|zeros|resuelve|resuelva|resolver|soluci[oó]n(?:es)?|ra[ií]ces|ceros)\b");
    let complex_ask = regex!(r"(?i)\b(?:complex|imaginary|complej[oa]s?|imaginari[oa]s?)\b");
    let list_or_pair = regex!(r"(?i)\b(?:classify|order|compare|pair|pairs|both|list|rational|irrational|polar)\b");
    let letters = raw.get("letters").and_then(JsonValue::as_object);
    let set_items: Option<&[Value]> = match worked {
        Value::Set(items) | Value::List(items) => Some(items.as_slice()),
        _ => None,
    };
    let single = single_equation_solution(worked);

    for one in read {
        let words = fill(&one.lines.join(" "), one.given.as_ref(), &Kept::new(), None);
        if complex_ask.is_match(&words) {
            continue;
        }
        if let Some(items) = set_items {
            if items.iter().any(|x| {
                matches!(x, Value::Complex(c) if !c.is_real())
                    || matches!(x, Value::Exact(e) if !e.is_real())
                    || Exact::from_value(x).is_ok_and(|e| !e.is_real())
            }) {
                continue;
            }
        }
        let eqs = equations_in(&words);
        // Principal square-root guard: fire only when a prompt requests a single square-root radical
        // (not a list/classification/comparison/polar pair) and the worked result is an exact opposite ± pair.
        if eqs.is_empty() && !solve.is_match(&words) {
            if let Some(items) = set_items {
                if items.len() == 2 && !list_or_pair.is_match(&words) {
                    if let (Ok(e0), Ok(e1)) = (Exact::from_value(&items[0]), Exact::from_value(&items[1])) {
                        let opposite_pair = e0.is_real()
                            && e1.is_real()
                            && !e0.is_zero()
                            && e0.add(&e1).is_ok_and(|s| s.is_zero());
                        let sq_root_count = regex!(r"(?:\\sqrt\s*\{|√\s*(?:[0-9(]|\{))")
                            .find_iter(&words)
                            .count();
                        if opposite_pair && sq_root_count == 1 {
                            return Some(
                                "A radical sign asks for the single principal (nonnegative) root, not a set of multiple values.".into(),
                            );
                        }
                    }
                }
            }
            continue;
        }
        if !solve.is_match(&words) {
            continue;
        }
        for (written, left, right) in eqs {
            let Some((eq_var, roots)) = solutions(&left, &right) else { continue };
            let raw_constraint = letters.and_then(|m| m.get(&eq_var)).and_then(JsonValue::as_str);
            let rf = filter_roots_for_prompt(&words, &eq_var, raw_constraint, &roots);
            let allowed = rf.allowed;
            let matches_any = |list: &[Value], v: &Value| list.iter().any(|r| math_engine_dsl::eval::values_equal(r, v).unwrap_or(false));
            if let Some((ref var_opt, ref single_val)) = single {
                if let Some(v) = var_opt {
                    if v != &eq_var {
                        continue;
                    }
                }
                if roots.is_empty() {
                    return Some(format!(
                        "The problem asks to solve {written}, which has no real solution, and the answer gives {single_val}."
                    ));
                }
                if rf.any_one {
                    if !matches_any(&allowed, single_val) {
                        let all_s: Vec<String> = allowed.iter().map(|r| r.to_string()).collect();
                        return Some(format!(
                            "The problem asks for one solution of {written} ({}), and the answer gives {single_val}.",
                            all_s.join(" or ")
                        ));
                    }
                } else if allowed.len() == 1 && !matches_any(&allowed, single_val) && matches_any(&roots, single_val) {
                    let kind = rf.explicit_sign.unwrap_or("restricted");
                    return Some(format!(
                        "The problem asks for a {kind} solution of {written}, and the answer gives {single_val}, which violates that restriction. Expected {}.",
                        allowed[0]
                    ));
                } else if allowed.len() >= 2 && matches_any(&allowed, single_val) {
                    let others: Vec<String> = allowed.iter().map(|r| r.to_string()).collect();
                    return Some(format!(
                        "The problem asks to solve {written}, which has {} solutions, {}, and the answer gives one. For every \
                         solution the check returns them all, as solve(P(...)) does, and the pack states them all: {}. Where one \
                         is wanted, the problem's words say which, as \"the positive solution\" does.",
                        allowed.len(),
                        others.join(" and "),
                        others.join(", ")
                    ));
                }
            } else if let Some(items) = set_items {
                if rf.narrowed_explicitly && allowed.len() < roots.len() && allowed.len() == 1 {
                    if items.len() > 1 || items.iter().any(|x| !matches_any(&allowed, x)) {
                        let kind = rf.explicit_sign.unwrap_or("restricted");
                        return Some(format!(
                            "The problem asks for the {kind} solution of {written}, which is {} alone, not a set containing other values.",
                            allowed[0]
                        ));
                    }
                } else if rf.narrowed_explicitly && allowed.len() < roots.len() {
                    if let Some(bad) = items.iter().find(|x| !matches_any(&allowed, x)) {
                        let valid_s: Vec<String> = allowed.iter().map(|r| r.to_string()).collect();
                        return Some(format!(
                            "The answer for {written} includes {bad}, which violates the problem's restriction (valid solution{}: {}).",
                            if valid_s.len() == 1 { "" } else { "s" },
                            if valid_s.is_empty() { "none".into() } else { valid_s.join(", ") }
                        ));
                    }
                } else if let Some(bad) = items.iter().find(|x| !matches_any(&roots, x)) {
                    let valid_s: Vec<String> = roots.iter().map(|r| r.to_string()).collect();
                    return Some(format!(
                        "The answer for {written} includes {bad}, which is not a real solution of the original equation (valid solution{}: {}).",
                        if valid_s.len() == 1 { "" } else { "s" },
                        if valid_s.is_empty() { "none".into() } else { valid_s.join(", ") }
                    ));
                }
            }
        }
    }
    None
}

fn typed_sign(check: &str, worked: &Value) -> Option<String> {
    let Value::Text(worked) = worked else { return None };
    if !regex!(r"^\s*\\?[A-Za-z]+\s*(?:<=?|>=?|≤|≥|\\(?:le|ge|lt|gt|leq|geq)\b)\s*\S").is_match(worked) {
        return None;
    }
    let mut signs = BTreeSet::new();
    for piece in pieces(check) {
        let Some(text) = piece.text() else { continue };
        for m in regex!(r"<=?|>=?|≤|≥|\\(?:le|ge|lt|gt|leq|geq)\b").find_iter(text) {
            signs.insert(if regex!(r"^(?:<|≤|\\l)").is_match(m.as_str()) { "below" } else { "above" });
        }
    }
    (signs.len() == 1).then(|| {
        format!(
            "check types the sign of {} itself, so nothing worked out which way it points: dividing by a number below \
             zero turns it. Have the kit solve the inequality: (-2 * P(\"x\")).where(\">\", 6) is x < -3, and so is \
             solve_ineq(-2, -6, \">\"), which solves a·x + b > 0.",
            worked.trim()
        )
    })
}

fn verdict_doubt(worked: &Value) -> Option<String> {
    let Value::Text(worked) = worked else { return None };
    const VERDICTS: &[&str] = &["always", "sometimes", "never", "siempre", "a veces", "nunca"];
    VERDICTS.contains(&worked.trim().to_lowercase().as_str()).then(|| {
        format!(
            "check gives {} from cases it works through itself, and nothing the kit decides. Trying cases proves \
             sometimes at best, and never always or never, so a check like this can confirm a false always. \
             Use always(), claim(), claim_divisors() or divides() to decide it.",
            worked.trim()
        )
    })
}

/* ---------- a count the picture asks for ---------- */

fn count_out_note(problem: &JsonValue, read: &[Reading], check: &str, numbers: Option<&JsonValue>, said: Option<&JsonValue>) -> Option<String> {
    let figure = problem.get("figure").filter(|f| f.is_object())?;
    let all = pieces(check);
    if !all.iter().enumerate().any(|(i, p)| p.word() == Some("any") && i > 0 && all[i - 1].mark() == Some(".")) {
        return None;
    }
    let mut counts: Vec<JsonValue> = Vec::new();
    fn walk(v: &JsonValue, counts: &mut Vec<JsonValue>) {
        match v {
            JsonValue::Array(items) => items.iter().for_each(|i| walk(i, counts)),
            JsonValue::Object(map) => {
                if let Some(any) = map.get("any") {
                    match any {
                        JsonValue::Array(items) => counts.extend(items.iter().cloned()),
                        other => counts.push(other.clone()),
                    }
                }
                map.iter().filter(|(k, _)| *k != "any").for_each(|(_, i)| walk(i, counts));
            }
            _ => {}
        }
    }
    walk(figure, &mut counts);
    let as_text = |v: &JsonValue| match v {
        JsonValue::String(s) => s.clone(),
        other => other.to_string(),
    };
    for one in read {
        let language = &one.language;
        let marks = marks_in(numbers, language);
        let mut set = Stated::default();
        let mut digits = Vec::new();
        for words in &one.filled {
            if let Some(m) = &marks {
                set.state_all(&from_local(&words, m));
            }
            set.state_all(&words);
            set.state_words(&words, &language, said.and_then(|s| s.get(&language)));
            digits.extend(numbers_in(&set_plain(&words)));
        }
        let missing: Vec<String> = counts.iter().map(as_text).filter(|c| !set.has(&plain(c))).collect();
        if set.numbers.is_empty() || missing.is_empty() {
            continue;
        }
        let shown = if counts.len() > 1 { JsonValue::Array(counts.clone()).to_string() } else { counts[0].to_string() };
        return Some(format!(
            "The picture asks for {} to be marked (any = {shown}), and the {language} text does not say {}{}. The number in \
             the words and the number in the picture have to be the same.",
            listed(&counts.iter().map(as_text).collect::<Vec<_>>()),
            listed(&missing),
            if digits.is_empty() { String::new() } else { format!(": it says {}", listed(&digits)) }
        ));
    }
    None
}

/* ---------- the place a problem rounds to ---------- */

fn place_phrase(phrase: &str) -> Option<(&'static str, usize)> {
    const PHRASES: &[(&[&str], &str)] = &[
        (&["hundred", "million"], "100000000"),
        (&["hundred", "millions"], "100000000"),
        (&["ten", "million"], "10000000"),
        (&["ten", "millions"], "10000000"),
        (&["hundred", "thousandth"], "0.00001"),
        (&["hundred", "thousandths"], "0.00001"),
        (&["ten", "thousandth"], "0.0001"),
        (&["ten", "thousandths"], "0.0001"),
        (&["hundred", "thousand"], "100000"),
        (&["hundred", "thousands"], "100000"),
        (&["ten", "thousand"], "10000"),
        (&["ten", "thousands"], "10000"),
        (&["centena", "de", "millon"], "100000000"),
        (&["centenas", "de", "millon"], "100000000"),
        (&["decena", "de", "millon"], "10000000"),
        (&["decenas", "de", "millon"], "10000000"),
        (&["unidad", "de", "millon"], "1000000"),
        (&["unidades", "de", "millon"], "1000000"),
        (&["centena", "de", "millar"], "100000"),
        (&["centenas", "de", "millar"], "100000"),
        (&["centena", "de", "mil"], "100000"),
        (&["centenas", "de", "mil"], "100000"),
        (&["decena", "de", "millar"], "10000"),
        (&["decenas", "de", "millar"], "10000"),
        (&["decena", "de", "mil"], "10000"),
        (&["decenas", "de", "mil"], "10000"),
        (&["unidad", "de", "millar"], "1000"),
        (&["unidades", "de", "millar"], "1000"),
        (&["unidad", "de", "mil"], "1000"),
        (&["unidades", "de", "mil"], "1000"),
        (&["diez", "milesima"], "0.0001"),
        (&["diez", "milesimas"], "0.0001"),
        (&["cien", "milesima"], "0.00001"),
        (&["cien", "milesimas"], "0.00001"),
    ];
    let words: Vec<&str> = phrase.split_whitespace().collect();
    for (pat, step) in PHRASES {
        if words.len() >= pat.len() && &words[..pat.len()] == *pat {
            return Some((step, pat.join(" ").len()));
        }
    }
    let first = words.first()?;
    place_word(first).map(|step| (step, first.len()))
}

fn place_word(word: &str) -> Option<&'static str> {
    Some(match word {
        "millionth" | "millionths" | "millonesima" | "millonesimas" => "0.000001",
        "cienmilesima" | "cienmilesimas" => "0.00001",
        "diezmilesima" | "diezmilesimas" => "0.0001",
        "thousandth" | "thousandths" | "milesima" | "milesimas" => "0.001",
        "hundredth" | "hundredths" | "cent" | "penny" | "centesima" | "centesimas" | "centavo" | "centimo" => "0.01",
        "tenth" | "tenths" | "decima" | "decimas" => "0.1",
        "whole" | "integer" | "one" | "ones" | "unit" | "dollar" | "unidad" | "unidades" | "entero" | "enteros" => "1",
        "ten" | "tens" | "decena" | "decenas" => "10",
        "hundred" | "hundreds" | "centena" | "centenas" => "100",
        "thousand" | "thousands" | "millar" | "millares" => "1000",
        "million" | "millions" | "millon" | "millones" => "1000000",
        "billion" | "billions" => "1000000000",
        _ => return None,
    })
}

fn places_named(problem: &JsonValue) -> Vec<String> {
    let mut out = Vec::new();
    for language in text_langs(problem) {
        let text = format!(" {} ", regex!(r"[^a-z0-9.,]+").replace_all(&bare(&text_in(problem, &language).join(" ")), " "));
        for c in regex!(r" (?:nearest|closest) (\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|[a-z]+(?: [a-z]+){0,2})").captures_iter(&text) {
            let m = c.get(1).unwrap();
            let w = m.as_str();
            let (step, matched_end) = if w.starts_with(|ch: char| ch.is_ascii_digit()) {
                let cleaned = plain(&w.replace(',', "").trim_end_matches('.'));
                (Some(cleaned).filter(|s| s.chars().any(|ch| ('1'..='9').contains(&ch))), m.end())
            } else if let Some((s, len)) = place_phrase(w) {
                let end = m.start() + len;
                // Guard "nearest one park" so an ordinary noun after "one" is not read as rounding to 1.
                if s == "1" && w.split_whitespace().next() == Some("one") {
                    let tail = text[end..].trim_start();
                    let next_word = tail.split_whitespace().next().unwrap_or("");
                    if !next_word.is_empty()
                        && next_word.chars().all(|ch| ch.is_ascii_alphabetic())
                        && !matches!(next_word, "place" | "whole" | "integer" | "unit" | "or")
                    {
                        continue;
                    }
                }
                (Some(s.to_string()), end)
            } else {
                continue;
            };
            // "Which ten is 3 nearest: 0 or 10?" offers two answers and names no place, and nothing is rounded to 0.
            let choice = text[matched_end..].strip_prefix(" or ").is_some_and(|rest| rest.starts_with(|ch: char| ch.is_ascii_digit()));
            if let Some(s) = step.filter(|_| !choice) {
                push_once(&mut out, s);
            }
        }
        // "Round ... to the ten thousands place." / "to the 10,000 place" without the word "nearest".
        for c in regex!(r" to the (\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|[a-z]+(?: [a-z]+){0,2}) place\b").captures_iter(&text) {
            let w = &c[1];
            let step = if w.starts_with(|ch: char| ch.is_ascii_digit()) {
                let cleaned = plain(&w.replace(',', "").trim_end_matches('.'));
                Some(cleaned).filter(|s| s.chars().any(|ch| ('1'..='9').contains(&ch)))
            } else {
                place_phrase(w).map(|(s, _)| s.to_string())
            };
            if let Some(s) = step {
                push_once(&mut out, s);
            }
        }
        for c in regex!(r" (\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|(?:centenas?|decenas?|unidades?) de (?:millar|mil|millon)|[a-z]+ [a-z]+|[a-z]+) mas (?:cercan[oa]|proxim[oa]) ").captures_iter(&text) {
            let w = &c[1];
            let step = if w.starts_with(|ch: char| ch.is_ascii_digit()) {
                let cleaned = plain(&w.replace(',', "").trim_end_matches('.'));
                Some(cleaned).filter(|s| s.chars().any(|ch| ('1'..='9').contains(&ch)))
            } else if let Some((s, _)) = place_phrase(w) {
                Some(s.to_string())
            } else {
                w.split_whitespace().last().and_then(place_word).map(str::to_string)
            };
            if let Some(s) = step {
                push_once(&mut out, s);
            }
        }
        for c in regex!(r" (\d|[a-z]+) (?:decimal places?|decimals|decimales|cifras decimales|lugares decimales) ").captures_iter(&text) {
            let s = match &c[1] {
                "one" | "1" | "un" | "una" => "0.1",
                "two" | "2" | "dos" => "0.01",
                "three" | "3" | "tres" => "0.001",
                _ => continue,
            };
            push_once(&mut out, s.to_string());
        }
    }
    out
}

/// The step 10^-places is, as a plain number: round(x, 2) rounds to 0.01.
fn step_of(places: i64) -> String {
    if places >= 0 {
        if places == 0 { "1".into() } else { format!("0.{}1", "0".repeat(places as usize - 1)) }
    } else {
        format!("1{}", "0".repeat((-places) as usize))
    }
}

fn places_of(step: &str) -> Option<i64> {
    let zeros = |digits: &str| digits.bytes().all(|b| b == b'0');
    if let Some(rest) = step.strip_prefix("0.") {
        return rest.strip_suffix('1').filter(|before| zeros(before)).map(|_| rest.len() as i64);
    }
    step.strip_prefix('1').filter(|after| zeros(after)).map(|after| -(after.len() as i64))
}

/// The place each round( ) and rounded( ) in a check rounds to, where it is written out: round(x, 2) and
/// rounded(x, 0.01) both round to 0.01. None where any of them is worked out.
fn steps_rounded(code: &str) -> Option<Vec<String>> {
    let all = pieces(code);
    let mut out = Vec::new();
    for (i, piece) in all.iter().enumerate() {
        let by_step = piece.word() == Some("rounded");
        if !(by_step || piece.word() == Some("round")) || all.get(i + 1).and_then(Piece::mark) != Some("(") || (i > 0 && all[i - 1].mark() == Some(".")) {
            continue;
        }
        let mut depth = 0;
        let mut parts: Vec<Vec<&Piece>> = vec![Vec::new()];
        for p in &all[i + 1..] {
            match p.mark() {
                Some("(" | "[" | "{") => {
                    depth += 1;
                    if depth == 1 {
                        continue;
                    }
                }
                Some(")" | "]" | "}") => {
                    depth -= 1;
                    if depth == 0 {
                        break;
                    }
                }
                Some(",") if depth == 1 => {
                    parts.push(Vec::new());
                    continue;
                }
                _ => {}
            }
            parts.last_mut().unwrap().push(p);
        }
        match parts.get(1).map(|s| s.as_slice()) {
            None => out.push("1".to_string()),
            Some([Piece::Number(n)]) if by_step => out.push(plain(n)),
            Some(_) if by_step => return None,
            Some([Piece::Number(n)]) => out.push(step_of(n.parse().ok()?)),
            Some([Piece::Mark("-"), Piece::Number(n)]) => out.push(step_of(-n.parse::<i64>().ok()?)),
            _ => return None,
        }
    }
    Some(out)
}

fn place_doubt(problem: &JsonValue, name: &str, code: &str) -> Option<String> {
    let asked = places_named(problem);
    let steps = steps_rounded(code)?;
    if asked.len() != 1 || steps.is_empty() || steps.contains(&asked[0]) {
        return None;
    }
    let percent = problem.get("show_as").and_then(JsonValue::as_str) == Some("percent")
        || problem.get("answer").and_then(JsonValue::as_str).is_some_and(|a| a.trim_end().ends_with('%'));
    if percent {
        if let Some(p) = places_of(&asked[0]) {
            if steps.contains(&step_of(p + 2)) {
                return None;
            }
        }
    }
    let by_step = regex!(r"\brounded\s*\(").is_match(code);
    let how = match places_of(&asked[0]) {
        Some(places) if !by_step => format!("round(value, {places})"),
        _ => format!("rounded(value, {})", asked[0]),
    };
    Some(format!(
        "The problem asks to round to {}, and {name} rounds to {}. Round to the place the problem names: {how}.",
        asked[0],
        steps.join(" and to ")
    ))
}

/* ---------- facts a problem takes as known ---------- */

/// Each two units of one kind, the larger first, where the larger is a whole number of the smaller: 1 ft is 12 in.
/// `row` gives the unit each named one is.
fn unit_pairs<'u, T>(named: impl IntoIterator<Item = &'u T>, row: impl Fn(&T) -> &UnitRow) -> Vec<(&'u T, &'u T, i64)>
where
    T: 'u,
{
    let mut list: Vec<&T> = named.into_iter().collect();
    list.sort_by(|a, b| row(b).size.cmp(&row(a).size));
    let mut pairs = Vec::new();
    for (i, big) in list.iter().enumerate() {
        for small in &list[i + 1..] {
            if row(big).size % row(small).size == 0 {
                pairs.push((*big, *small, row(big).size / row(small).size));
            }
        }
    }
    pairs
}

/// A coin's worth in cents, from its name: nickel or nickels is 5.
fn coin_worth(word: &str) -> Option<i64> {
    match word {
        "nickel" | "nickels" => Some(5),
        "dime" | "dimes" => Some(10),
        "quarter" | "quarters" => Some(25),
        _ => None,
    }
}

struct Fact {
    kind: String,
    number: String,
    names: String,
    says: String,
    kit: String,
    coin: bool,
}

fn facts_named(problem: &JsonValue) -> Vec<Fact> {
    let mut units: BTreeMap<&'static str, BTreeMap<&'static str, (UnitRow, String)>> = BTreeMap::new();
    let mut coins: BTreeMap<String, i64> = BTreeMap::new();
    let mut read = |text: &str, language: &str| {
        let names = unit_words(language);
        for word in regex!(r"[^a-z]+").split(&bare(text)) {
            if !names.contains(&word) {
                continue;
            }
            if let Some(unit) = unit_named(word) {
                units.entry(unit.family).or_default().entry(unit.name).or_insert_with(|| (unit, word.to_string()));
            }
        }
        if language != "en" {
            return;
        }
        let words: Vec<String> = regex!(r"[^a-z]+").split(&bare(text)).map(str::to_string).collect();
        let money = words.iter().any(|w| regex!(r"^(?:cents?|coins?|nickels?|dimes?|penny|pennies)$").is_match(w));
        for w in &words {
            let Some(worth) = coin_worth(w) else { continue };
            if money || !w.starts_with("quarter") {
                coins.insert(w.trim_end_matches('s').to_string(), worth);
            }
        }
    };
    for language in text_langs(problem) {
        read(&text_in(problem, &language).join(" "), &language);
        let unit = unit_in(problem, &language);
        if !unit.is_empty() {
            read(&unit, &language);
        }
    }
    let mut facts = Vec::new();
    for (family, named) in &units {
        for (big, small, each) in unit_pairs(named.values(), |u| &u.0) {
            let number = each.to_string();
            facts.push(Fact {
                kind: family.to_string(),
                number: number.clone(),
                names: format!("{} and {}", small.1, big.1),
                says: format!("1 {} is {number} {}", big.0.name, small.0.name),
                kit: format!("qty(1, \"{}\") / qty(1, \"{}\")", big.0.name, small.0.name),
                coin: false,
            });
        }
    }
    for (name, worth) in coins {
        facts.push(Fact {
            kind: format!("coin {name}"),
            number: worth.to_string(),
            names: format!("a {name}"),
            says: format!("a {name} is {worth} cents"),
            kit: String::new(),
            coin: true,
        });
    }
    facts
}

/// The answer in one unit and the problem's amounts in another of the same kind, with nothing that turns one into the
/// other: the page engine's unconvertedDoubts. The amounts' units are those written after a number in the text and the
/// picture's unit; "in" alone after a number is left out, since 5 in all is no length. A check that works in units
/// (qty, unit) has them held to the answer's by the engine, and is left to it.
fn unconverted_doubts(problem: &JsonValue, code: &str, told: &Stated) -> Vec<String> {
    let languages = text_langs(problem);
    let Some(answer) = languages.iter().find_map(|l| {
        let word = unit_in(problem, l);
        (!word.is_empty()).then(|| measured(&word)).flatten()
    }) else {
        return Vec::new();
    };
    let mut named: Vec<UnitRow> = Vec::new();
    let mut add = |word: &str| {
        if let Some(one) = measured(word) {
            if one.unit.family == answer.unit.family && !named.iter().any(|u| u.name == one.unit.name) {
                named.push(one.unit);
            }
        }
    };
    if let Some(JsonValue::String(unit)) = problem.get("figure").and_then(|f| f.get("unit")) {
        add(unit);
    }
    let after = regex!(r"(?:\d|\})\s*(?:\\\)\s*)?(?:\\(?:text|mathrm)\s*\{\s*)?((?:sq\.?|square|cu\.?|cubic)\s+)?([A-Za-zÀ-ÿ]+\.?)(\s*\})?");
    for language in &languages {
        let words = text_in(problem, language).join(" ");
        for caps in after.captures_iter(&words) {
            if bare(&caps[2]) == "in" && caps.get(3).is_none() {
                continue;
            }
            add(&format!("{}{}", caps.get(1).map_or("", |m| m.as_str()), &caps[2]));
        }
    }
    if named.is_empty() || named.iter().any(|u| u.name == answer.unit.name) {
        return Vec::new();
    }
    let all = pieces(code);
    let mut wrote = HashSet::new();
    for (i, piece) in all.iter().enumerate() {
        if let Piece::Number(n) = piece {
            wrote.insert(plain(n));
        }
        if let Some(w) = piece.word() {
            if matches!(w, "qty" | "unit" | "Amount") && all.get(i + 1).and_then(Piece::mark) == Some("(") {
                return Vec::new();
            }
        }
    }
    let from = &named[0];
    let (big, small) = if from.size > answer.unit.size { (from, &answer.unit) } else { (&answer.unit, from) };
    let each = big.size / small.size;
    if big.size % small.size != 0 {
        return Vec::new();
    }
    let numbers: Vec<String> = [each, each.pow(u32::from(answer.power))].iter().filter(|n| **n > 1).map(|n| n.to_string()).collect();
    if numbers.is_empty() || numbers.iter().any(|n| wrote.contains(n) || told.has(n)) {
        return Vec::new();
    }
    vec![format!(
        "The problem gives its amounts in {}, and the answer is in {}. check never turns one into the other: 1 {} is {each} {}. \
         Use the fact, or have the kit do it: unit(qty(1, \"{}\"), \"{}\"). Or give the answer in {}.",
        from.name, answer.word, big.name, small.name, from.name, answer.unit.name, from.name
    )]
}

fn fact_doubts(problem: &JsonValue, codes: &[(String, String)], told: &Stated) -> Vec<String> {
    let facts = facts_named(problem);
    let mut out = Vec::new();
    if facts.is_empty() {
        return out;
    }
    let percent = text_langs(problem).iter().any(|l| regex!(r"(?i)%|percent|per cent|por ciento").is_match(&text_in(problem, l).join(" ")));
    let numbers: Vec<&String> = facts.iter().map(|f| &f.number).collect();
    for (name, code) in codes {
        let all = pieces(code);
        let (mut wrote, mut called, mut taken, mut tens_used) = (HashSet::new(), HashSet::new(), Vec::<String>::new(), Vec::<String>::new());
        let mut in_known = 0usize;
        for (i, piece) in all.iter().enumerate() {
            if let Some(w) = piece.word() {
                if all.get(i + 1).and_then(Piece::mark) == Some("(") {
                    called.insert(w.to_string());
                }
            }
            let written: Vec<String> = match piece {
                Piece::Number(n) => vec![plain(n)],
                Piece::Text(t) => written_in(t).iter().map(|n| plain(n)).collect(),
                _ => Vec::new(),
            };
            wrote.extend(written.iter().cloned());
            if piece.mark() == Some("(") && i > 0 && all[i - 1].word() == Some("known") {
                in_known += 1;
                continue;
            }
            if in_known > 0 {
                if piece.mark() == Some(")") {
                    in_known -= 1;
                }
                for n in &written {
                    if !counted(n) && !numbers.contains(&n) && !taken.contains(n) {
                        taken.push(n.clone());
                    }
                }
                continue;
            }
            if let Piece::Number(n) = piece {
                let p = plain(n);
                if tens(&p) && !told.has(&p) && !(percent && p == "100") && !tens_used.contains(&p) {
                    tens_used.push(p);
                }
            }
        }
        let mut kinds: Vec<&String> = Vec::new();
        for f in &facts {
            if !kinds.contains(&&f.kind) {
                kinds.push(&f.kind);
            }
        }
        for kind in kinds {
            let mine: Vec<&Fact> = facts.iter().filter(|f| &f.kind == kind).collect();
            let coin = mine[0].coin;
            let metric = mine.iter().all(|f| tens(&f.number));
            let used = (!coin && (called.contains("qty") || called.contains("unit")))
                || mine.iter().any(|f| wrote.contains(&f.number))
                || (metric && wrote.iter().filter(|n| tens(n)).count() > 1);
            let odd: Vec<String> = if coin {
                taken.clone()
            } else {
                taken.iter().cloned().chain(tens_used.iter().filter(|n| !mine.iter().any(|f| &f.number == *n)).cloned()).collect()
            };
            if used || odd.is_empty() {
                continue;
            }
            let fact = mine[0];
            let number = &odd[0];
            let known = taken.contains(number);
            let lookup = if fact.kit.is_empty() { String::new() } else { format!(", or the kit can look it up: {}", fact.kit) };
            out.push(format!(
                "The problem names {}, and {}. {name} never uses {}: it {}. If it {}, it needs the {}{lookup}. If the {number} \
                 is another fact, {}",
                fact.names,
                fact.says,
                fact.number,
                if known { format!("takes {number} as known") } else { format!("uses {number}, which the problem does not state") },
                if coin { "counts what the coin is worth" } else { "turns one into the other" },
                fact.number,
                if known {
                    "say which in a comment beside it.".to_string()
                } else {
                    format!("mark it as known: known({number}).")
                }
            ));
        }
    }
    out
}

/// A fact a check names is checked where the kit holds it: known(14, "ounces in a pound") is refused, since a pound is
/// 16 ounces, and known(10, "cents in a nickel"), since a nickel is 5 cents. A name with no unit or coin the kit
/// holds, or with units of more than one pair, is left as it is said.
fn named_fact_notes(codes: &[(String, String)]) -> Vec<String> {
    let mut out = Vec::new();
    for (_, code) in codes {
        let all = pieces(code);
        for at in 0..all.len() {
            let (Some("known"), Some("("), Some(Piece::Number(number)), Some(","), Some(Piece::Text(name)), Some(")")) = (
                all[at].word(),
                all.get(at + 1).and_then(Piece::mark),
                all.get(at + 2),
                all.get(at + 3).and_then(Piece::mark),
                all.get(at + 4),
                all.get(at + 5).and_then(Piece::mark),
            ) else {
                continue;
            };
            let (Ok(value), true) = (Rational::parse(number), at == 0 || all[at - 1].mark() != Some(".")) else { continue };
            let words: Vec<String> = regex!(r"[^a-z]+").split(&bare(name)).map(str::to_string).collect();
            let mut units: BTreeMap<&'static str, BTreeMap<&'static str, UnitRow>> = BTreeMap::new();
            for word in &words {
                if unit_words("en").contains(&word.as_str()) || unit_words("es").contains(&word.as_str()) {
                    if let Some(unit) = unit_named(word) {
                        units.entry(unit.family).or_default().entry(unit.name).or_insert(unit);
                    }
                }
            }
            let pairs: Vec<(&str, &str, i64)> = units
                .values()
                .flat_map(|named| unit_pairs(named.values(), |u| u))
                .map(|(big, small, each)| (big.name, small.name, each))
                .collect();
            let said = format!("known({number}, \"{name}\")");
            if let [(big, small, each)] = pairs.as_slice() {
                let each_q = Rational::from_i64(*each);
                if value != each_q && value.clone() * each_q != Rational::from_i64(1) {
                    push_once(&mut out, format!(
                        "{said}: 1 {big} is {each} {small}. Use that number, or have the kit turn one into the other: \
                         unit(qty(1, \"{big}\"), \"{small}\")."
                    ));
                }
                continue;
            }
            let coin = words.iter().find_map(|w| Some((w.trim_end_matches('s').to_string(), coin_worth(w)?)));
            if let (true, Some((coin, worth))) = (pairs.is_empty() && words.iter().any(|w| w == "cent" || w == "cents"), coin) {
                if value != Rational::from_i64(worth) {
                    push_once(&mut out, format!("{said}: a {coin} is {worth} cents. The kit looks it up: coin(\"{coin}\")."));
                }
            }
        }
    }
    out
}

/* ---------- the places words fill from the problem ---------- */

const WRITTEN: &[&str] = &["text", "work", "hints", "solution", "steps", "key_steps", "look_for"];
const KEPT_IN: &[&str] = &["hints", "solution", "steps", "key_steps"];

pub(crate) fn picture_place_notes(
    figure: Option<&JsonValue>,
    given: Option<&JsonValue>,
    is_key: bool,
    check_kept: impl Fn(&str) -> Option<String>,
    out: &mut Vec<String>,
) {
    let has_given = |name: &str| given.and_then(|g| g.get(name)).is_some();
    let where_ = if is_key { "key_figure" } else { "figure" };
    for (kind, name) in places_in_picture(figure) {
        let written = format!("{{{kind}.{name}}}");
        if kind == "given" {
            if !has_given(&name) {
                push_once(out, format!("{written} is written in the problem's {where_}, and the problem's given has no {name}."));
            }
        } else if !is_key {
            push_once(
                out,
                format!("{written} is written in the problem's figure. A value a check kept is printed on the key: write it in key_figure."),
            );
        } else if let Some(msg) = check_kept(&name) {
            push_once(out, msg);
        }
    }
}

pub fn place_notes(problem: &JsonValue, kept: Option<&Kept>) -> Vec<String> {
    let mut out = Vec::new();
    let open = problem.get("open").and_then(JsonValue::as_bool) == Some(true);
    let given = problem.get("given");
    let has_given = |name: &str| given.and_then(|g| g.get(name)).is_some();
    let place = placeholder();
    for field in WRITTEN {
        let Some(JsonValue::Object(table)) = problem.get(*field) else { continue };
        for value in table.values() {
            for line in lines_of(Some(value)) {
                // A 0 written in front of a letter or a bracket prints a term that is not there: 0x.
                for math in regex!(r"\\\(([\s\S]*?)\\\)").captures_iter(&line) {
                    let math = &math[1];
                    for c in place.captures_iter(math) {
                        let whole = c.get(0).unwrap();
                        let zero = if &c[1] == "given" {
                            given.and_then(|g| g.get(&c[2])).is_some_and(|v| {
                                let t = match v {
                                    JsonValue::String(s) => s.trim().to_string(),
                                    other => other.to_string(),
                                };
                                regex!(r"^-?0+(?:\.0+)?$").is_match(&t)
                            })
                        } else {
                            kept.and_then(|k| k.get(&c[2])).is_some_and(|k| k.formatted == "0")
                        };
                        let before = &math[..whole.start()];
                        if zero && !grouped_at(before) && in_front_at(before, &math[whole.end()..]) {
                            push_once(
                                &mut out,
                                format!(
                                    "{{{}.{}}} is written in front of a letter or a bracket, and it is 0, so it prints a term \
                                     that is not there, such as 0x. Leave that term out of what is written, or use another number.",
                                    &c[1], &c[2]
                                ),
                            );
                        }
                    }
                }
                for c in place.captures_iter(&line) {
                    let written = format!("{{{}.{}}}", &c[1], &c[2]);
                    let where_ = format!("the problem's {field}");
                    if &c[1] == "given" {
                        if !has_given(&c[2]) {
                            push_once(&mut out, format!("{written} is written in {where_}, and the problem's given has no {}.", &c[2]));
                        }
                    } else if !KEPT_IN.contains(field) && !(open && *field == "look_for") {
                        push_once(&mut out, format!("{written} is written in {where_}. A value a check kept goes in the steps of a solution or in a hint."));
                    } else if kept.is_some_and(|k| !k.contains_key(&c[2])) {
                        push_once(
                            &mut out,
                            format!(
                                "{written} is written in {where_}, and check keeps no value by that name. In check, write \
                                 keep(\"{}\", value).",
                                &c[2]
                            ),
                        );
                    }
                }
            }
        }
    }
    picture_place_notes(problem.get("figure"), given, false, |_| None, &mut out);
    // The key's picture may print a given and a value the check kept, as a number or words.
    picture_place_notes(
        problem.get("key_figure"),
        given,
        true,
        |name| {
            let kept = kept?;
            match kept.get(name) {
                None => Some(format!(
                    "{{kept.{name}}} is written in the problem's key_figure, and check keeps no value by that name. In check, \
                     write keep(\"{name}\", value)."
                )),
                Some(entry) if entry.math => Some(format!(
                    "{{kept.{name}}} is written in the problem's key_figure, and {} is math. A picture's label prints a number \
                     or words: keep a number for it.",
                    entry.formatted
                )),
                Some(_) => None,
            }
        },
        &mut out,
    );
    out
}

const OPEN_TIES: &str = "Write a number the words give as {given.name}, and one worked out as {kept.name}, kept by the \
    problem's check. Where the problem has one answer, give it answer and check, and where any of several answers is \
    right, varies = true with a check that tests one.";

/// A number an open problem's look_for says that the problem does not state, nothing worked out and no equation that
/// holds writes: typed in, and checked by nothing. kept: what its check kept; siblings: what the other parts answer.
pub fn open_doubts(problem: &JsonValue, kept: &Kept, siblings: &[String], told: &Stated, numbers: Option<&JsonValue>, langs: &[String]) -> Vec<String> {
    let mut vouched: HashSet<String> = HashSet::new();
    for entry in kept.values() {
        for token in numbers_in(&entry.formatted) {
            vouched.insert(plain(&token));
        }
    }
    for answer in siblings {
        for token in numbers_in(answer) {
            vouched.insert(plain(&token));
        }
    }
    let Some(JsonValue::Object(lines)) = problem.get("look_for") else { return Vec::new() };
    let mut odd: Vec<(String, Vec<String>)> = Vec::new();
    for (language, said) in lines {
        let marks = marks_in(numbers, language);
        let given = given_for(problem.get("given"), language);
        let mut mine: Vec<String> = Vec::new();
        for line in lines_of(Some(said)) {
            let mut text = unquoted(&fill(&line, given.as_ref(), kept, marks.as_ref()));
            if let Some(m) = &marks {
                text = from_local(&text, m);
            }
            let mut held: HashSet<String> = HashSet::new();
            for written in typed_holding(&text, None) {
                for token in numbers_in(&written) {
                    held.insert(plain(&token));
                }
            }
            let words: Vec<String> = segments(&text)
                .into_iter()
                .map(|(math, part)| {
                    if math {
                        let bare_of_commands = regex!(r"\\[A-Za-z]+").replace_all(&part, "");
                        if bare_of_commands.chars().any(|c| c.is_ascii_alphabetic()) { " ".to_string() } else { part }
                    } else {
                        part
                    }
                })
                .collect::<Vec<_>>()
                .join(" ")
                .split_whitespace()
                .filter(|word| {
                    let w = regex!(r"\\(?:frac|dfrac|tfrac|times|cdot|div|sqrt)").replace_all(word, "");
                    !w.chars().any(|c| c.is_ascii_alphabetic() || ('\u{c0}'..='\u{24f}').contains(&c))
                })
                .map(str::to_string)
                .collect();
            for token in numbers_in(&set_plain(&words.join(" "))) {
                let key = plain(&token);
                if told.numbers.contains(&key) || vouched.contains(&key) || held.contains(&key) || counted(&key) {
                    continue;
                }
                if !mine.contains(&token) {
                    mine.push(token);
                }
            }
        }
        if !mine.is_empty() {
            odd.push((language.clone(), mine));
        }
    }
    let many = lines.len() > 1 && langs.len() > 1;
    odd.into_iter()
        .map(|(language, tokens)| {
            format!(
                "look_for{} says {}, which the problem does not state, and nothing worked {} out. {OPEN_TIES}",
                if many { format!(" ({language})") } else { String::new() },
                listed(&tokens),
                if tokens.len() > 1 { "them" } else { "it" }
            )
        })
        .collect()
}

/// The ties that belong to a whole problem, its parts taken together: a given no check reads, a picture no check
/// looks at, a picture that shows the answer, and two languages that state different numbers. working: the code of
/// every check and second way it has; answers: every answer it states.
pub fn shared_ties(
    problem: &JsonValue,
    working: &[&str],
    picture: &PictureReads,
    answers: &[String],
    told_without_figure: &Stated,
    numbers: Option<&JsonValue>,
    number_words: Option<&JsonValue>,
    example: bool,
) -> Vec<String> {
    let mut out = Vec::new();
    for doubt in [
        unread_givens(problem, working, picture),
        picture_ignored(problem, working, told_without_figure),
        picture_shows_answer(problem, working, answers, told_without_figure, example),
    ]
    .into_iter()
    .flatten()
    {
        out.push(doubt);
    }
    out.extend(languages_agree(problem, numbers, number_words));
    out
}

/* ---------- all of it, for one problem ---------- */

/// One problem as the words checks see it.
pub struct Seen<'a> {
    /// The problem as the pack writes it, with nothing left out.
    pub raw: &'a JsonValue,
    pub langs: &'a [String],
    pub numbers: Option<&'a JsonValue>,
    pub number_words: Option<&'a JsonValue>,
    /// What check worked out, and what it kept. None where check did not run.
    pub worked: Option<&'a Value>,
    pub kept: Option<&'a Kept>,
    /// check, cross_check and each trap, by name.
    pub codes: Vec<(String, String)>,
    pub picture: PictureReads<'a>,
    /// Every number the problem states, and those it states without its picture.
    pub told: &'a Stated,
    pub told_without_figure: &'a Stated,
    pub example: bool,
    /// One part of a problem in parts: its lines and what the parts share are read once, for the whole problem.
    pub part: bool,
}

#[derive(Default)]
pub struct Said {
    pub notes: Vec<String>,
    pub doubts: Vec<String>,
}

pub fn problem_words(seen: &Seen) -> Said {
    let mut said = Said::default();
    let raw = seen.raw;
    let empty = Kept::new();
    let kept = seen.kept.unwrap_or(&empty);

    // The equations of every line, with the line's given, kept values and answer written in.
    let lines = texts_of(raw, "", seen.langs);
    let answer = raw.get("answer").cloned();
    let given = raw.get("given").cloned();
    let numbers = seen.numbers.cloned();
    let first = seen.langs.first().cloned().unwrap_or_else(|| "en".into());
    if !seen.part { said.doubts.extend(typed_doubts(
        &lines,
        |line| {
            let language = line.language.clone().unwrap_or_else(|| first.clone());
            Fills {
                given: given_for(given.as_ref(), &language),
                kept,
                answer: match &answer {
                    Some(JsonValue::String(s)) => Some(s.clone()),
                    Some(JsonValue::Object(by)) => by.get(&language).and_then(JsonValue::as_str).map(str::to_string),
                    _ => None,
                },
            }
        },
        |language| marks_in(numbers.as_ref(), language.unwrap_or(&first)),
    )); }

    said.notes.extend(place_notes(raw, seen.kept));

    let working: Vec<&str> = seen.codes.iter().filter(|(n, _)| n == "check" || n == "cross_check").map(|(_, c)| c.as_str()).collect();
    if let Some((_, check)) = seen.codes.iter().find(|(n, _)| n == "check") {
        // The problem's words in each language, read once for the checks below.
        let read = readings(raw);
        if let Some(note) = count_out_note(raw, &read, check, seen.numbers, seen.number_words) {
            said.notes.push(note);
        }
        said.notes.extend(named_fact_notes(&seen.codes));
        said.doubts.extend(fact_doubts(raw, &seen.codes, seen.told));
        said.doubts.extend(unconverted_doubts(raw, check, seen.told));
        for (name, code) in seen.codes.iter().filter(|(n, _)| n == "check" || n == "cross_check") {
            if let Some(d) = place_doubt(raw, name, code) {
                said.doubts.push(d);
            }
        }
        said.doubts.extend(unit_doubts(raw));
        if let Some(worked) = seen.worked {
            said.doubts.extend(operation_doubts(&read, worked));
        }
        said.doubts.extend(printed_ties(&read, &seen.codes));
        let answers: Vec<String> = match raw.get("answer") {
            Some(JsonValue::String(s)) => vec![s.clone()],
            Some(JsonValue::Object(by)) => by.values().filter_map(JsonValue::as_str).map(str::to_string).collect(),
            _ => Vec::new(),
        };
        if !seen.part {
            said.doubts.extend(shared_ties(raw, &working, &seen.picture, &answers, seen.told_without_figure, seen.numbers, seen.number_words, seen.example));
        }
        if let Some(worked) = seen.worked {
            for doubt in [dropped_solution(raw, &read, worked), typed_sign(check, worked), verdict_doubt(worked)].into_iter().flatten() {
                said.doubts.push(doubt);
            }
        }
    }
    let mut unique = Vec::new();
    for d in said.doubts {
        push_once(&mut unique, d);
    }
    said.doubts = unique;
    said
}

/// The words a pack prints outside its problems: its title, focus and line for the adult, each activity and each
/// page to print, and the lines of a lesson plan. Each holder with something to say is one result.
pub fn pack_words(pack: &JsonValue, lines: Option<&JsonValue>, langs: &[String]) -> Vec<(String, Vec<String>)> {
    let mut holders: Vec<(String, Vec<Line>)> = Vec::new();
    let mut head = serde_json::Map::new();
    for key in ["title", "focus", "for_adult"] {
        if let Some(v) = pack.get(key) {
            head.insert(key.to_string(), v.clone());
        }
    }
    holders.push(("the pack".into(), texts_of(&JsonValue::Object(head), "", langs)));
    for (key, id) in [("activity", "activity"), ("material", "material")] {
        if let Some(JsonValue::Array(items)) = pack.get(key) {
            for (at, item) in items.iter().enumerate() {
                holders.push((format!("{id} {}", at + 1), texts_of(item, "", langs)));
            }
        }
    }
    if let Some(JsonValue::Array(planned)) = lines {
        let mut all = Vec::new();
        for one in planned {
            let Some(text) = one.get("text") else { continue };
            let wrap = serde_json::json!({ "text": text });
            for mut line in texts_of(&wrap, "", langs) {
                line.where_ = one.get("where").and_then(JsonValue::as_str).unwrap_or("A line").to_string();
                line.place = "plan".into();
                line.shown = one.get("shown").and_then(JsonValue::as_bool).unwrap_or(false);
                all.push(line);
            }
        }
        holders.push(("the lines".into(), all));
    }
    let numbers = pack.get("numbers").cloned();
    let none = Kept::new();
    let empty = &none;
    let first = langs.first().cloned().unwrap_or_else(|| "en".into());
    holders
        .into_iter()
        .filter_map(|(id, lines)| {
            let doubts = typed_doubts(&lines, |_| Fills { given: None, kept: empty, answer: None }, |l| marks_in(numbers.as_ref(), l.unwrap_or(&first)));
            (!doubts.is_empty()).then_some((id, doubts))
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_pattern_compiles() {
        let source = include_str!("words.rs");
        let found = Regex::new(r#"(?:regex!|re)\((?:&format!\()?r"((?:[^"\\]|\\.)*)""#).unwrap();
        let mut count = 0;
        for caps in found.captures_iter(source) {
            let pattern = caps[1]
                .replace("{cut}", "if")
                .replace("{v}", "x")
                .replace("{num_pat}", r"-?\d+(?:\.\d+)?(?:/\d+)?")
                .replace("{target_noun}", r"(?:solutions?|roots?|values?|numbers?|answers?)")
                .replace("{phys_noun}", r"(?:length|width|height|radius|time)")
                .replace("{}", "x");
            if pattern.contains("(?:regex!") {
                continue;
            }
            Regex::new(&pattern).unwrap_or_else(|e| panic!("{pattern}: {e}"));
            count += 1;
        }
        assert!(count > 50, "{count}");
    }

    #[test]
    fn questions_and_operations_are_read() {
        assert_eq!(question_in("if each box holds 6, how many do 4 boxes hold?", "if"), "how many do 4 boxes hold?");
        assert_eq!(operation_asked("a hall has 6 rows of 7 chairs. how many chairs are there?", "en").map(|a| a.0), Some("product"));
        assert_eq!(operation_asked("12 cookies are shared equally by 3 friends. how many does each get?", "en").map(|a| a.0), Some("quotient"));
        assert_eq!(steps_rounded("round(x * 3, 2)"), Some(vec!["0.01".to_string()]));
        assert_eq!(steps_rounded("round(x)"), Some(vec!["1".to_string()]));
        assert_eq!(steps_rounded("round(x, given.p)"), None);
        assert_eq!(steps_rounded("rounded(given.n, 10) + rounded(x, 0.01) + rounded(y)"), Some(vec!["10".to_string(), "0.01".to_string(), "1".to_string()]));
        assert_eq!(steps_rounded("rounded(x, given.step)"), None);
        assert_eq!((places_of("100"), places_of("1"), places_of("0.01"), places_of("15"), places_of("200"), places_of("0.11")), (Some(-2), Some(0), Some(2), None, None, None));
    }

    #[test]
    fn a_place_is_read_from_the_problem_and_a_choice_of_answers_is_not() {
        let named = |text: &str| places_named(&serde_json::json!({"text": {"en": text}}));
        assert_eq!(named("Round 38 to the nearest ten."), ["10"]);
        assert_eq!(named("Round 38 to the nearest 5."), ["5"]);
        assert_eq!(named("Round 3.14159 to two decimal places."), ["0.01"]);
        assert_eq!(named("Which ten is 3 nearest: 0 or 10?"), [] as [&str; 0]);
        assert_eq!(named("Which hundred is 260 nearest: 200 or 300?"), [] as [&str; 0]);
        assert_eq!(named("Is 0.4 nearest 0?"), [] as [&str; 0]);
        let doubt = |text: &str, check: &str| place_doubt(&serde_json::json!({"text": {"en": text}}), "check", check);
        assert_eq!(doubt("Round 38 to the nearest hundred.", "rounded(given.n, 10)").as_deref(),
            Some("The problem asks to round to 100, and check rounds to 10. Round to the place the problem names: rounded(value, 100)."));
        assert_eq!(doubt("Round 38 to the nearest hundred.", "round(given.n, -1)").as_deref(),
            Some("The problem asks to round to 100, and check rounds to 10. Round to the place the problem names: round(value, -2)."));
        assert_eq!(doubt("Round 38 to the nearest 5.", "round(given.n, -1)").as_deref(),
            Some("The problem asks to round to 5, and check rounds to 10. Round to the place the problem names: rounded(value, 5)."));
        assert_eq!(doubt("Round 38 to the nearest ten.", "rounded(given.n, 10)"), None);
        assert_eq!(doubt("Which ten is 3 nearest: 0 or 10?", "rounded(given.n, 10)"), None);

        // G3: compound multi-word and comma-grouped numeric places (TX/CA/MA).
        assert_eq!(named("Round 38,472,915 to the nearest ten thousand."), ["10000"]);
        assert_eq!(named("Round 672,915 to the nearest hundred thousand."), ["100000"]);
        assert_eq!(named("Round 38,472,915 to the nearest 10,000."), ["10000"]);
        assert_eq!(named("Round 672,915 to the nearest 100,000."), ["100000"]);
        assert_eq!(named("Round 672,915 to the nearest 1,000."), ["1000"]);
        assert_eq!(named("Round 1.23456 to the nearest ten thousandth."), ["0.0001"]);
        assert_eq!(named("Round 1.234567 to the nearest hundred thousandth."), ["0.00001"]);
        assert_eq!(named("Round 38,472,915 to the nearest ten million."), ["10000000"]);
        assert_eq!(named("Round 672,915 to the nearest hundred thousandth."), ["0.00001"]);
        assert_eq!(named("Which ten thousand is 38,472 nearest: 30,000 or 40,000?"), [] as [&str; 0]);
        assert_eq!(named("Which 10,000 is 38,472 nearest: 30,000 or 40,000?"), [] as [&str; 0]);
        let named_es = |text: &str| places_named(&serde_json::json!({"text": {"es": text}}));
        assert_eq!(named_es("Redondea 38 472 915 a la decena de millar más cercana."), ["10000"]);
        assert_eq!(named_es("Redondea 672 915 a la centena de mil más cercana."), ["100000"]);
        assert_eq!(named_es("Redondea 38 472 915 al 10,000 más cercano."), ["10000"]);
        assert!(doubt("Round 38,472,915 to the nearest ten thousand.", "rounded(given.n, 10)").is_some_and(|d| d.contains("10000")));
        assert_eq!(doubt("Round 38,472,915 to the nearest ten thousand.", "rounded(given.n, 10000)"), None);
    }

    #[test]
    fn g4_dropped_solution_catches_equations_and_respects_domain_constraints() {
        let raw_unrestricted = serde_json::json!({"text": {"en": "Solve \\(x^2 = 25\\)."}});
        let read_unrestricted = readings(&raw_unrestricted);
        let eq_val = Value::Structured(Box::new(Structured::Equation {
            left: Value::Text("x".into()),
            right: Value::Rational(Rational::from_i64(5)),
            branch: None,
        }));
        let d = dropped_solution(&raw_unrestricted, &read_unrestricted, &eq_val);
        assert!(d.as_deref().is_some_and(|s| s.contains("-5 and 5")), "{d:?}");

        // Constrained positive-only task must stay silent.
        let raw_pos = serde_json::json!({"text": {"en": "Solve \\(x^2 = 25\\)."}, "letters": {"x": "positive"}});
        let read_pos = readings(&raw_pos);
        assert_eq!(dropped_solution(&raw_pos, &read_pos, &eq_val), None);

        // Rational-exponent equation x^(2/3) = 4 has two real roots (-8 and 8).
        let raw_rat = serde_json::json!({"text": {"en": "Solve \\(x^{2/3} = 4\\)."}});
        let read_rat = readings(&raw_rat);
        let eq8 = Value::Structured(Box::new(Structured::Equation {
            left: Value::Text("x".into()),
            right: Value::Rational(Rational::from_i64(8)),
            branch: None,
        }));
        let d_rat = dropped_solution(&raw_rat, &read_rat, &eq8);
        assert!(d_rat.as_deref().is_some_and(|s| s.contains("-8 and 8")), "{d_rat:?}");

        // Principal square-root guard: reject ± values for single radical evaluation, preserve lists & pairs.
        let raw_sqrt = serde_json::json!({"text": {"en": "What is \\(\\sqrt{25}\\)?"}});
        let read_sqrt = readings(&raw_sqrt);
        let pm_items = vec![Value::Rational(Rational::from_i64(-5)), Value::Rational(Rational::from_i64(5))];
        assert!(dropped_solution(&raw_sqrt, &read_sqrt, &Value::Set(pm_items.clone())).is_some());
        assert!(dropped_solution(&raw_sqrt, &read_sqrt, &Value::List(pm_items)).is_some());
        assert_eq!(dropped_solution(&raw_sqrt, &read_sqrt, &Value::Rational(Rational::from_i64(5))), None);

        let raw_classify = serde_json::json!({"text": {"en": "Is each number rational? Write true or false for each, in order: \\(\\sqrt{36}\\), \\(\\sqrt{40}\\), \\(\\sqrt{49}\\), \\(\\sqrt{50}\\)."}});
        assert_eq!(
            dropped_solution(&raw_classify, &readings(&raw_classify), &Value::List(vec![
                Value::Bool(true), Value::Bool(false), Value::Bool(true), Value::Bool(false),
            ])),
            None
        );

        let raw_ties = serde_json::json!({"text": {"en": "Write <, > or = for each pair, in order: \\(\\sqrt{16}\\) and 4; \\(\\sqrt{2}\\) and 1.5; \\(\\sqrt[3]{-27}\\) and -3."}});
        assert_eq!(
            dropped_solution(&raw_ties, &readings(&raw_ties), &Value::List(vec![
                Value::Text("=".into()), Value::Text("<".into()), Value::Text("=".into()),
            ])),
            None
        );

        let raw_polar = serde_json::json!({"text": {"en": "A point has Cartesian coordinates (2\\(\\sqrt{3}\\), 2). Give both polar coordinate pairs (r, \\(\\theta\\)) that represent this same point with 0 ≤ \\(\\theta\\) < 2\\(\\pi\\) (one with r > 0 and one with r < 0), as a set."}});
        assert_eq!(
            dropped_solution(&raw_polar, &readings(&raw_polar), &Value::List(vec![
                Value::Text("(4, pi/6)".into()), Value::Text("(-4, 7pi/6)".into()),
            ])),
            None
        );

        // Contract-check root/radical/complex controls.
        let five = Value::Rational(Rational::from_i64(5));
        let zero_five = Value::Set(vec![Value::Rational(Rational::from_i64(0)), five.clone()]);
        let neg3_3 = Value::Set(vec![Value::Rational(Rational::from_i64(-3)), Value::Rational(Rational::from_i64(3))]);
        let check_d = |text: &str, worked: &Value| {
            let r = serde_json::json!({"text": {"en": text}});
            dropped_solution(&r, &readings(&r), worked)
        };
        assert_eq!(check_d("Solve \\(x^2 = 5x\\) for \\(x \\ge 0\\).", &zero_five), None);
        assert_eq!(check_d("Solve \\(x^2 = 25\\) for \\(x \\ge 0\\).", &five), None);
        assert!(check_d("Solve \\(x^2 = 25\\), where \\(x > -6\\).", &five).is_some());
        assert!(check_d("Solve \\(x^2 = 25\\), where x is not 0.", &five).is_some());
        assert_eq!(check_d("Solve \\(x^2 = 5x\\), where x is not 0.", &five), None);
        assert_eq!(check_d("Solve \\(x^2 = 25\\), where x is nonnegative.", &five), None);
        assert_eq!(check_d("Halla la solución positiva de \\(x^2 = 25\\).", &five), None);
        assert!(check_d("Keep a positive attitude. Solve \\(x^2 = 25\\).", &five).is_some());
        assert!(check_d("Sam says the positive solution is enough. Is he right? Solve \\(x^2 = 25\\).", &five).is_some());
        assert_eq!(check_d("A ball falls for t seconds and \\(t^2 = 25\\). Solve for the time t.", &five), None);
        assert_eq!(check_d("Solve \\(x^2 = 9\\). Give the positive and the negative solution.", &neg3_3), None);
        assert_eq!(check_d("Solve \\(x^2 = 9\\). Do not forget negative solutions.", &neg3_3), None);
        assert_eq!(check_d("After a lesson on distance, Ana sees \\(x^2 = 9\\). Solve the equation.", &neg3_3), None);
        assert_eq!(
            check_d(
                "Find \\(\\sqrt{25}\\) and \\(\\sqrt{49}\\), in order.",
                &Value::List(vec![five.clone(), Value::Rational(Rational::from_i64(7))]),
            ),
            None
        );
        assert_eq!(
            check_d(
                "Find all 3 complex solutions of \\(x^3 = 8\\).",
                &Value::List(vec![
                    Value::Rational(Rational::from_i64(2)),
                    Value::Text("-1 - i\\sqrt{3}".into()),
                    Value::Text("-1 + i\\sqrt{3}".into()),
                ]),
            ),
            None
        );
    }

    #[test]
    fn g12_inverse_multiplicative_comparison_requires_quotient_and_flags_multiply_or_add() {
        let text = "A tree is 48 feet tall. It is 6 times as tall as a bush. How tall is the bush?";
        let raw = serde_json::json!({"text": {"en": text}});
        let read = readings(&raw);
        assert!(operation_doubts(&read, &Value::Rational(Rational::from_i64(8))).is_empty());
        let bad_mul = operation_doubts(&read, &Value::Rational(Rational::from_i64(288)));
        assert!(!bad_mul.is_empty() && bad_mul[0].contains("quotient"), "{bad_mul:?}");
        let bad_sum = operation_doubts(&read, &Value::Rational(Rational::from_i64(54)));
        assert!(!bad_sum.is_empty() && bad_sum[0].contains("quotient"), "{bad_sum:?}");
    }
}
