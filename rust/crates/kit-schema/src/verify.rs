use std::collections::{BTreeMap, HashSet};

use kit_dsl::ast::Program;
use kit_dsl::{marked_known, parse, run, same_working, writes_down, Kept, Working};
use kit_math::{from_local, Rational, ShowAs, Unit, Value};
use serde::{Deserialize, Serialize};
use serde_json::Value as JsonValue;

use crate::stated::{marks_in, reads_off, restated, stated_in, unstated, unstated_doubt, Says};
use crate::words::{pack_words, problem_words, Seen};
use crate::types::{AnswerValue, LangListMap, LangMap, Level, Pack, Plan, TrapField, UnitSpec};

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct ItemCheckResult {
    pub id: String,
    pub ok: bool,
    pub computed: Option<String>,
    pub kept: Kept,
    pub traps: Vec<String>,
    pub doubts: Vec<String>,
    pub errors: Vec<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct PackCheckReport {
    pub ok: bool,
    pub schema_errors: Vec<String>,
    pub results: Vec<ItemCheckResult>,
}

/// Validate pack structural schema (works on every pack, regardless of JS vs DSL checks).
pub fn validate_pack_schema(pack: &Pack) -> Vec<String> {
    let mut errs = Vec::new();
    let langs = pack.languages();

    if let Some(layout) = &pack.layout {
        if !pack.is_book() {
            for (name, present) in [
                ("style", layout.style.is_some()),
                ("frame", layout.frame.is_some()),
                ("art_position", layout.art_position.is_some()),
                ("chapter_pages", layout.chapter_pages.is_some()),
                ("answers_per_page", layout.answers_per_page.is_some()),
                ("script", layout.script.is_some()),
            ] {
                if present {
                    errs.push(format!(
                        "[layout].{name} belongs to a book for young children (sheet = \"book\")."
                    ));
                }
            }
        }
        if let Some(n) = layout.answers_per_page {
            if !matches!(n, 4 | 6 | 9) {
                errs.push(format!("[layout].answers_per_page must be 4, 6, or 9, got {n}."));
            }
        }
    }

    let mut seen_ids = HashSet::new();
    for prob in &pack.problem {
        if !seen_ids.insert(prob.id.clone()) {
            errs.push(format!("duplicate problem id '{}'", prob.id));
        }
        for lang in &langs {
            if !prob.text.contains_key(lang) {
                errs.push(format!("problem '{}' is missing text in '{lang}'", prob.id));
            }
        }
        if !pack.is_young() && !pack.is_drill() {
            if prob.level == Some(Level::Challenge)
                && prob.open != Some(true)
                && prob.part.is_none()
                && prob.cross_check.is_none()
            {
                errs.push(format!(
                    "challenge problem '{}' requires a cross_check",
                    prob.id
                ));
            }
            if let Some(hints) = &prob.hints {
                for lang in &langs {
                    if hints.get(lang).map(Vec::len).unwrap_or(0) != 3 {
                        errs.push(format!(
                            "problem '{}' requires exactly 3 hints in '{lang}'",
                            prob.id
                        ));
                    }
                }
            }
            if prob.open != Some(true) && prob.proof.is_none() && prob.part.is_none() {
                if let Some(sol) = &prob.solution {
                    for lang in &langs {
                        let last_has_slot = sol
                            .get(lang)
                            .and_then(|s| s.last())
                            .is_some_and(|line| line.contains("{}"));
                        if !last_has_slot {
                            errs.push(format!(
                                "problem '{}' final solution step in '{lang}' must include '{{}}'",
                                prob.id
                            ));
                        }
                    }
                }
            }
        }
    }

    errs
}

/// Validate a pack's schema and work out every example and problem with the DSL (`kit-dsl`): each check, second way
/// and trap, in every language the pack is in.
pub fn check_pack_toml(toml_src: &str) -> PackCheckReport {
    let pack: Pack = match toml::from_str(toml_src) {
        Ok(p) => p,
        Err(err) => {
            return PackCheckReport {
                ok: false,
                schema_errors: vec![format!("TOML schema error: {err}")],
                results: Vec::new(),
            };
        }
    };
    check_pack(&pack)
}

/// What every problem of a pack shares: its languages and how each writes its numbers.
struct Ctx<'a> {
    langs: Vec<String>,
    numbers: Option<&'a JsonValue>,
    number_words: Option<&'a JsonValue>,
}

/// One problem, or the worked example, as the checks read it.
#[derive(Clone)]
struct Item<'a> {
    id: String,
    check: &'a str,
    cross: Option<&'a str>,
    traps: Vec<(String, String)>,
    answer: &'a AnswerValue,
    show_as: Option<ShowAs>,
    unit: Option<&'a BTreeMap<String, UnitSpec>>,
    figure: Option<&'a JsonValue>,
    given: Option<&'a JsonValue>,
    text: &'a LangMap,
    /// Steps a problem prints on the sheet: they state numbers.
    printed: Option<&'a LangListMap>,
    choices: Option<&'a JsonValue>,
    /// The problem as the pack writes it, for the checks of its words.
    raw: JsonValue,
    example: bool,
}

/// A problem as JSON, as the pack writes it: what it leaves out is not there.
fn raw_of(value: &impl Serialize) -> JsonValue {
    fn strip(v: JsonValue) -> JsonValue {
        match v {
            JsonValue::Object(map) => JsonValue::Object(map.into_iter().filter(|(_, v)| !v.is_null()).map(|(k, v)| (k, strip(v))).collect()),
            JsonValue::Array(items) => JsonValue::Array(items.into_iter().map(strip).collect()),
            other => other,
        }
    }
    strip(serde_json::to_value(value).unwrap_or(JsonValue::Null))
}

pub fn check_pack(pack: &Pack) -> PackCheckReport {
    check_pack_with(pack, None)
}

/// A pack's checks, with the lines of a lesson plan it carries (pack.lines, each { where, text, shown }).
pub fn check_pack_with(pack: &Pack, lines: Option<&JsonValue>) -> PackCheckReport {
    let schema_errors = validate_pack_schema(pack);
    let ctx = Ctx {
        langs: pack.languages(),
        numbers: pack.numbers.as_ref(),
        number_words: pack.number_words.as_ref(),
    };
    let mut results = Vec::new();

    if let Some(ex_field) = &pack.example {
        for (idx, ex) in ex_field.items().into_iter().enumerate() {
            let id = if idx == 0 { "example".to_string() } else { format!("example{}", idx + 1) };
            if ex.method.is_some() {
                results.push(refused(&id, "an example worked more than one way (method)"));
                continue;
            }
            let item = Item {
                id,
                check: &ex.check,
                cross: ex.cross_check.as_deref(),
                traps: Vec::new(),
                answer: &ex.answer,
                show_as: ex.show_as,
                unit: ex.unit.as_ref(),
                figure: ex.figure.as_ref(),
                given: ex.given.as_ref(),
                text: &ex.text,
                printed: None,
                choices: None,
                raw: raw_of(ex),
                example: true,
            };
            results.push(check_item(&item, &ctx));
        }
    }

    for prob in &pack.problem {
        // What this path does not check yet is refused, never passed over: a problem it skipped would read as
        // confirmed on a page that says every answer was worked out.
        let unchecked = [
            (prob.open == Some(true), "open problems (open = true)"),
            (prob.part.is_some(), "problems in parts"),
            (prob.choices.is_some(), "choices"),
            (prob.varies == Some(true) || prob.wrong.is_some(), "answers that vary (varies = true)"),
            (prob.within.is_some(), "answers that are about right (within)"),
            (prob.key_figure.is_some(), "a picture on the key (key_figure)"),
            (prob.proof.is_some() || prob.prove.is_some(), "proofs"),
            (prob.version.is_some(), "versions of a problem"),
        ];
        if let Some((_, what)) = unchecked.iter().find(|(on, _)| *on) {
            results.push(refused(&prob.id, what));
            continue;
        }
        let (Some(check), Some(answer)) = (&prob.check, &prob.answer) else {
            results.push(failed(
                &prob.id,
                if prob.check.is_none() {
                    "has no check, so its answer is not worked out. Give it a check that works the answer out from the \
                     problem's numbers."
                } else {
                    "has no answer for the check to confirm."
                },
            ));
            continue;
        };
        let traps = match &prob.trap {
            None => Vec::new(),
            Some(TrapField::Expr(code)) => vec![("trap".to_string(), code.clone())],
            Some(TrapField::One(t)) => vec![("trap".to_string(), t.gives.clone())],
            Some(TrapField::Many(list)) => list
                .iter()
                .enumerate()
                .map(|(i, t)| (if list.len() > 1 { format!("trap {}", i + 1) } else { "trap".to_string() }, t.gives.clone()))
                .collect(),
        };
        let item = Item {
            id: prob.id.clone(),
            check,
            cross: prob.cross_check.as_deref(),
            traps,
            answer,
            show_as: prob.show_as,
            unit: prob.unit.as_ref(),
            figure: prob.figure.as_ref(),
            given: prob.given.as_ref(),
            text: &prob.text,
            printed: prob.steps.as_ref(),
            choices: prob.choices.as_ref(),
            raw: raw_of(prob),
            example: false,
        };
        results.push(check_item(&item, &ctx));
    }

    // The words a pack prints outside its problems.
    for (id, doubts) in pack_words(&raw_of(pack), lines, &ctx.langs) {
        results.push(ItemCheckResult { id, ok: true, computed: None, kept: Kept::new(), traps: Vec::new(), doubts, errors: Vec::new() });
    }

    let ok = schema_errors.is_empty() && results.iter().all(|r| r.ok && r.doubts.is_empty());
    PackCheckReport { ok, schema_errors, results }
}

/// Validate a `plan.toml` schema and check its quick-check item if present.
pub fn check_plan_toml(toml_src: &str) -> PackCheckReport {
    let plan: Plan = match toml::from_str(toml_src) {
        Ok(p) => p,
        Err(err) => {
            return PackCheckReport {
                ok: false,
                schema_errors: vec![format!("plan TOML schema error: {err}")],
                results: Vec::new(),
            };
        }
    };
    let ctx = Ctx {
        langs: plan.langs.clone().filter(|l| !l.is_empty()).unwrap_or_else(|| vec!["en".to_string()]),
        numbers: None,
        number_words: None,
    };
    let mut results = Vec::new();
    if let Some(chk) = &plan.check {
        let item = Item {
            id: "check".into(),
            check: &chk.check,
            cross: chk.cross_check.as_deref(),
            traps: Vec::new(),
            answer: &chk.answer,
            show_as: chk.show_as,
            unit: chk.unit.as_ref(),
            figure: chk.figure.as_ref(),
            given: chk.given.as_ref(),
            text: &chk.text,
            printed: None,
            choices: None,
            raw: raw_of(chk),
            example: false,
        };
        results.push(check_item(&item, &ctx));
    }
    let ok = results.iter().all(|r| r.ok && r.doubts.is_empty());
    PackCheckReport { ok, schema_errors: Vec::new(), results }
}

fn failed(id: &str, why: &str) -> ItemCheckResult {
    ItemCheckResult {
        id: id.to_string(),
        ok: false,
        computed: None,
        kept: Kept::new(),
        traps: Vec::new(),
        doubts: Vec::new(),
        errors: vec![format!("{id} {why}")],
    }
}

fn refused(id: &str, what: &str) -> ItemCheckResult {
    ItemCheckResult {
        id: id.to_string(),
        ok: false,
        computed: None,
        kept: Kept::new(),
        traps: Vec::new(),
        doubts: Vec::new(),
        errors: vec![format!(
            "checker = \"dsl\" does not check {what} yet, so this problem is not confirmed. Leave checker out, and the \
             page engine checks the pack."
        )],
    }
}

/// The answer as one language states it, and the unit it is in there.
fn answer_in(item: &Item, lang: &str) -> Option<String> {
    item.answer.as_str_for(lang)
}

fn unit_in<'a>(item: &'a Item, lang: &str) -> Option<&'a str> {
    let map = item.unit?;
    map.get(lang).or_else(|| map.values().next()).and_then(UnitSpec::primary)
}

/// A value in the form the answer is shown in, for a note.
fn shown(v: &Value, show_as: Option<ShowAs>) -> String {
    v.format_as(show_as).unwrap_or_else(|_| v.to_string())
}

/// What the key prints for a stated answer, read as a number.
/// A value written the way the stated answer is: 8.5 beside a stated 7.6, and not 17/2.
fn shown_like(v: &Value, show_as: Option<ShowAs>, stated: &str) -> String {
    if show_as.is_none() && matches!(v, Value::Rational(_)) && stated.trim().contains('.') && Rational::parse(stated.trim()).is_ok() {
        if let Ok(text) = v.format_as(Some(ShowAs::Decimal)) {
            return text;
        }
    }
    shown(v, show_as)
}

fn stated_value(answer: &str) -> Option<Rational> {
    Rational::parse(answer).ok()
}

/// A stated fraction not in lowest terms, 6/2 or 2 6/10, with how it reads in lowest terms.
fn not_lowest(answer: &str) -> Option<String> {
    let a = answer.trim().trim_start_matches(['-', '−']).trim();
    let frac = a.rsplit(' ').next()?;
    let (n, d) = frac.split_once('/')?;
    let (n, d): (u64, u64) = (n.trim().parse().ok()?, d.trim().parse().ok()?);
    if d == 0 {
        return None;
    }
    let (mut x, mut y) = (n, d);
    while y != 0 {
        (x, y) = (y, x % y);
    }
    if x == 1 && d != 1 {
        return None;
    }
    let value = Rational::parse(answer).ok()?;
    let mixed = a.contains(' ');
    Some(if mixed { value.format_mixed() } else { value.format_fraction() })
}

struct Ran {
    program: Program,
    value: Option<Value>,
    kept: Kept,
}

/// Parse and run one piece of code, noting what keeps it from counting.
/// What went wrong, as a sentence: without the engine's label for the kind of error.
fn said_error(e: &impl std::fmt::Display) -> String {
    let text = e.to_string();
    for label in ["runtime error: ", "syntax error: ", "static check error: ", "restatement refused: ", "type error: ", "domain error: ", "parse error: "] {
        if let Some(rest) = text.strip_prefix(label) {
            return rest.to_string();
        }
    }
    text
}

fn run_code(
    name: &str,
    code: &str,
    item: &Item,
    is_trap: bool,
    stated: &crate::stated::Stated,
    errors: &mut Vec<String>,
) -> Option<Ran> {
    if code.trim().is_empty() {
        errors.push(format!(
            "{name} has no code. In a [[problem.trap]] table, gives is the code that works out what the mistake leads to."
        ));
        return None;
    }
    let program = match parse(code) {
        Ok(p) => p,
        Err(e) => {
            errors.push(format!("{name} could not be used. {}", said_error(&e)));
            return None;
        }
    };
    // A given the problem does not have is named, before the check runs into it.
    let all = kit_dsl::pieces(code);
    let mut missing = false;
    for (i, piece) in all.iter().enumerate() {
        if piece.word() != Some("given") || (i > 0 && all[i - 1].mark() == Some(".")) || all.get(i + 1).and_then(kit_dsl::Piece::mark) != Some(".") {
            continue;
        }
        let Some(field) = all.get(i + 2).and_then(kit_dsl::Piece::word) else { continue };
        if item.given.and_then(|g| g.get(field)).is_none() {
            let note = format!("{name} reads given.{field}, and the problem's given has no {field}.");
            if !errors.contains(&note) {
                errors.push(note);
            }
            missing = true;
        }
    }
    if missing {
        return Some(Ran { program, value: None, kept: Kept::new() });
    }
    match writes_down(&program) {
        Working::Worked => {}
        Working::Unused => {
            errors.push(if is_trap {
                format!(
                    "{name} works something out and then returns something else, which is only written down. It has to \
                     work it out the way a student with the gap would."
                )
            } else {
                format!(
                    "{name} works something out and then returns something else, which is only written down, so the \
                     work does not reach the answer. It has to work the answer out from the numbers in the problem, and \
                     return what it worked out."
                )
            });
            return None;
        }
        Working::Written => {
            let lines: Vec<(&str, Vec<&str>)> = item.text.iter().map(|(l, s)| (l.as_str(), vec![s.as_str()])).collect();
            let answer = answer_in(item, "").unwrap_or_default();
            let allowed = if is_trap { reads_off(&program, stated) } else { restated(&program, &lines, &answer) };
            if !allowed {
                errors.push(if is_trap {
                    format!("{name} only writes the wrong answer down. It has to work it out the way a student with the gap would.")
                } else {
                    format!("{name} only writes the answer down. It has to work the answer out from the numbers in the problem.")
                });
                return None;
            }
        }
    }
    match run(code, item.figure, item.given) {
        Ok(out) => Some(Ran { program, value: Some(out.value), kept: out.kept }),
        Err(e) => {
            errors.push(format!("{name} could not be used. {}", said_error(&e)));
            Some(Ran { program, value: None, kept: Kept::new() })
        }
    }
}

/// Whether a worked value is the answer one language states, noting why not.
fn compare(name: &str, worked: &Value, item: &Item, ctx: &Ctx, errors: &mut Vec<String>) -> bool {
    let several = ctx.langs.len() > 1 && matches!(item.answer, AnswerValue::PerLang(_));
    let mut all = true;
    let mut said_once: HashSet<String> = HashSet::new();
    for lang in &ctx.langs {
        let Some(raw) = answer_in(item, lang) else {
            errors.push(format!("The pack states no answer in {lang}."));
            all = false;
            continue;
        };
        let local = match marks_in(ctx.numbers, lang) {
            Some(marks) if item.show_as != Some(ShowAs::Text) => from_local(&raw, &marks),
            _ => raw.clone(),
        };
        let unit = unit_in(item, lang);
        let in_lang = if several { format!(" (in {lang})") } else { String::new() };
        match worked.matches_answer(&local, item.show_as, unit) {
            Ok(true) => {}
            Ok(false) => {
                all = false;
                let note = match worked {
                    Value::Text(t) if kit_math::text::as_read(&raw) == kit_math::text::as_read(t) => format!(
                        "The pack states {}{in_lang} but {name} gives {t}. They differ only in their capitals, which count \
                         in a name of one letter and inside a word: a is not A, and mL is not ML. State the answer the \
                         way {name} gives it.",
                        raw.trim()
                    ),
                    Value::Quantity { amount, unit: from } => {
                        let converted = unit.and_then(|u| Unit::parse(u).ok().map(|to| (u, to))).and_then(|(u, to)| {
                            from.conversion_to(&to, "answer").ok().filter(|k| *k != Rational::from_i64(1)).map(|k| {
                                format!(", which is {} {u}", shown(&Value::Rational(amount.clone() * k), item.show_as))
                            })
                        });
                        format!(
                            "The pack states {}{in_lang} but {name} gives {}{}.",
                            raw.trim(),
                            shown(worked, item.show_as).trim_end_matches('.'),
                            converted.unwrap_or_default()
                        )
                    }
                    _ => format!(
                        "The pack states {}{in_lang} but {name} gives {}.",
                        raw.trim(),
                        shown_like(worked, item.show_as, &local).trim_end_matches('.')
                    ),
                };
                if said_once.insert(note.clone()) {
                    errors.push(note);
                }
            }
            Err(e) => {
                all = false;
                let gives = shown(worked, item.show_as);
                let note = match (worked, unit) {
                    (Value::Quantity { unit: from, .. }, Some(to)) if e.to_string().contains("incompatible units") => format!(
                        "The pack states {} {to}{} but {name} gives {gives}: {} and {to} measure different things.",
                        raw.trim(),
                        if ctx.langs.len() > 1 { format!(" (in {lang})") } else { String::new() },
                        from
                    ),
                    _ if e.to_string().contains("parse error") || e.to_string().contains("invalid number") => format!(
                        "The pack states {}{in_lang}, which the kit cannot read as an answer, and {name} gives {gives}.",
                        raw.trim()
                    ),
                    _ => format!("{name} could not be compared with the stated answer {}{in_lang}. {}", raw.trim(), said_error(&e)),
                };
                if said_once.insert(note.clone()) {
                    errors.push(note);
                }
            }
        }
    }
    all
}

/// The given as one language reads it: a value given in each language is that language's, and a number written
/// the language's way, "2,5" where the decimal mark is a comma, is read as the number it is.
fn given_in(given: &JsonValue, lang: &str, ctx: &Ctx) -> JsonValue {
    let marks = marks_in(ctx.numbers, lang);
    fn walk(v: &JsonValue, lang: &str, langs: &[String], marks: Option<&kit_math::NumberMarks>) -> JsonValue {
        match v {
            JsonValue::String(s) => JsonValue::String(match marks {
                Some(m) => from_local(s, m),
                None => s.clone(),
            }),
            JsonValue::Array(items) => JsonValue::Array(items.iter().map(|i| walk(i, lang, langs, marks)).collect()),
            JsonValue::Object(map) => {
                let per_language = !map.is_empty() && map.keys().all(|k| langs.contains(k));
                if per_language {
                    let one = map.get(lang).or_else(|| map.values().next()).unwrap();
                    return walk(one, lang, langs, marks);
                }
                JsonValue::Object(map.iter().map(|(k, v)| (k.clone(), walk(v, lang, langs, marks))).collect())
            }
            other => other.clone(),
        }
    }
    match given {
        JsonValue::Object(map) => JsonValue::Object(
            map.iter().map(|(k, v)| (k.clone(), walk(v, lang, &ctx.langs, marks.as_ref()))).collect(),
        ),
        other => other.clone(),
    }
}

fn check_item(item: &Item, ctx: &Ctx) -> ItemCheckResult {
    let read_given = item.given.map(|g| given_in(g, &ctx.langs[0], ctx));
    let item = &Item { given: read_given.as_ref(), ..item.clone() };
    let mut errors: Vec<String> = Vec::new();
    let mut doubts: Vec<String> = Vec::new();
    let primary = ctx.langs[0].as_str();
    let answer = answer_in(item, primary).unwrap_or_default();

    let lines: Vec<(&str, Vec<&str>)> = item.text.iter().map(|(l, s)| (l.as_str(), vec![s.as_str()])).collect();
    let printed: Vec<(&str, Vec<&str>)> = item
        .printed
        .map(|m| m.iter().map(|(l, s)| (l.as_str(), s.iter().map(String::as_str).collect())).collect())
        .unwrap_or_default();
    let told = stated_in(&Says {
        text: lines,
        steps: printed,
        figure: item.figure,
        given: item.given,
        choices: item.choices,
        numbers: ctx.numbers,
        number_words: ctx.number_words,
    });

    // A percent is held as a fraction of the whole and money in dollars, so a bare number shown as either prints a
    // hundred times what its writer meant.
    if let (Some(form @ (ShowAs::Percent | ShowAs::Money)), Some(value)) = (item.show_as, stated_value(&answer)) {
        let signed = match form {
            ShowAs::Percent => answer.contains('%') || answer.to_lowercase().contains("percent"),
            _ => answer.contains(['$', '¢', '€', '£']),
        };
        if !signed {
            let prints = Value::Rational(value).format_as(Some(form)).unwrap_or_default();
            errors.push(if form == ShowAs::Percent {
                format!(
                    "The answer {} with show_as = \"percent\" prints as {prints}. State a percent the way the key prints \
                     it, with its sign: answer = \"{prints}\". A check returns a percent as a fraction of the whole: \
                     40 / 100 for 40%.",
                    answer.trim()
                )
            } else {
                format!(
                    "The answer {} with show_as = \"money\" prints as {prints}. State money the way the key prints it, \
                     with its sign: answer = \"{prints}\". A check returns money in dollars: 350 / 100 for $3.50.",
                    answer.trim()
                )
            });
        }
    }

    // Each language gives the answer in one unit.
    let units: Vec<(&str, &str)> = ctx.langs.iter().filter_map(|l| unit_in(item, l).map(|u| (l.as_str(), u))).collect();
    if let Some((first_lang, first)) = units.first() {
        for (lang, unit) in &units[1..] {
            if let (Ok(a), Ok(b)) = (Unit::parse(first), Unit::parse(unit)) {
                let same = a.conversion_to(&b, "unit").is_ok_and(|k| k == Rational::from_i64(1));
                if !same {
                    doubts.push(format!(
                        "The unit is \"{first}\" in {first_lang} and \"{unit}\" in {lang}: two units. Each language gives \
                         the answer in the same one."
                    ));
                }
            }
        }
    }

    let check = run_code("check", item.check, item, false, &told, &mut errors);
    let mut computed = None;
    let mut kept = Kept::new();
    if let Some(Ran { value: Some(worked), kept: k, .. }) = &check {
        computed = Some(shown(worked, item.show_as));
        kept = k.clone();
        if compare("check", worked, item, ctx, &mut errors) {
            if worked.is_math() && item.show_as != Some(ShowAs::Math) {
                errors.push(format!(
                    "The answer {} is math, with a letter, a root or π in it. Add show_as = \"math\", so the key typesets it.",
                    worked.format_latex(None).unwrap_or_else(|_| worked.to_string())
                ));
            } else if let (Value::Rational(_) | Value::Quantity { .. }, Some(lowest)) = (worked, not_lowest(&answer)) {
                errors.push(format!(
                    "The pack states {}, which is not in lowest terms, and check gives the number {lowest}: a number says \
                     nothing of how it is written. State {lowest}.",
                    answer.trim()
                ));
            }
        }
    }

    let mut programs: Vec<(String, Program)> = Vec::new();
    if let Some(ran) = &check {
        programs.push(("check".into(), ran.program.clone()));
    }

    if let Some(cross_src) = item.cross {
        if let (Some(c), Ok(other)) = (&check, parse(cross_src)) {
            if same_working(&c.program, &other) {
                errors.push("cross_check repeats check. It has to reach the answer a different way.".into());
            }
        }
        if let Some(cross) = run_code("cross_check", cross_src, item, false, &told, &mut errors) {
            if let Some(worked) = &cross.value {
                compare("cross_check", worked, item, ctx, &mut errors);
            }
            // A value both ways of working keep has to come out the same.
            for (key, entry) in &cross.kept {
                if let Some(mine) = kept.get(key) {
                    if mine.formatted != entry.formatted {
                        errors.push(format!(
                            "check keeps {key} = {} but cross_check keeps {key} = {}.",
                            mine.formatted, entry.formatted
                        ));
                    }
                }
            }
            programs.push(("cross_check".into(), cross.program));
        }
    }

    // What each known mistake leads to: never the answer, and never what another mistake leads to.
    let mut trap_outputs: Vec<String> = Vec::new();
    let mut trap_names: Vec<&str> = Vec::new();
    let before = errors.len();
    for (name, code) in &item.traps {
        let Some(ran) = run_code(name, code, item, true, &told, &mut errors) else { continue };
        programs.push((name.clone(), ran.program));
        let Some(wrong) = ran.value else { continue };
        let unit = unit_in(item, primary);
        if wrong.matches_answer(&answer, item.show_as, unit).unwrap_or(false) {
            let the = if name == "trap" { "The trap".to_string() } else { format!("Trap{}", &name[4..]) };
            errors.push(format!(
                "{the} gives the right answer, {}, so this problem cannot show the gap. Change the numbers so the gap \
                 leads somewhere else.",
                shown(&wrong, item.show_as)
            ));
            continue;
        }
        trap_outputs.push(shown(&wrong, item.show_as));
        trap_names.push(name);
    }
    if errors.len() == before {
        for (at, one) in trap_outputs.iter().enumerate() {
            if let Some(first) = trap_outputs.iter().position(|o| o == one) {
                if first != at {
                    errors.push(format!(
                        "{} and {} both give {one}, so the key could not tell the two mistakes apart. Change the numbers \
                         so each leads somewhere else.",
                        trap_names[first], trap_names[at]
                    ));
                }
            }
        }
    }

    // A number a check, a second way or a trap writes that the problem does not state may have been worked out in
    // someone's head: a doubt to look at. A fact one of them marks as known is known in the others.
    let facts: Vec<String> = programs.iter().flat_map(|(_, p)| marked_known(p)).collect();
    for (name, program) in &programs {
        let odd = unstated(program, &told, &facts);
        if !odd.is_empty() {
            doubts.push(unstated_doubt(name, &odd));
        }
    }

    // The words, read beside what the check worked out.
    let no_figure = stated_in(&Says {
        text: item.text.iter().map(|(l, s)| (l.as_str(), vec![s.as_str()])).collect(),
        steps: item
            .printed
            .map(|m| m.iter().map(|(l, s)| (l.as_str(), s.iter().map(String::as_str).collect())).collect())
            .unwrap_or_default(),
        figure: None,
        given: item.given,
        choices: item.choices,
        numbers: ctx.numbers,
        number_words: ctx.number_words,
    });
    let mut codes = vec![("check".to_string(), item.check.to_string())];
    if let Some(cross) = item.cross {
        codes.push(("cross_check".into(), cross.to_string()));
    }
    codes.extend(item.traps.iter().cloned());
    let worked = check.as_ref().and_then(|c| c.value.as_ref());
    let said = problem_words(&Seen {
        raw: &item.raw,
        langs: &ctx.langs,
        numbers: ctx.numbers,
        number_words: ctx.number_words,
        worked,
        kept: check.as_ref().filter(|c| c.value.is_some()).map(|_| &kept),
        codes,
        told: &told,
        told_without_figure: &no_figure,
        example: item.example,
    });
    for note in said.notes {
        if !errors.contains(&note) {
            errors.push(note);
        }
    }
    for doubt in said.doubts {
        if !doubts.contains(&doubt) {
            doubts.push(doubt);
        }
    }

    ItemCheckResult {
        id: item.id.clone(),
        ok: errors.is_empty(),
        computed,
        kept,
        traps: trap_outputs,
        doubts,
        errors,
    }
}
