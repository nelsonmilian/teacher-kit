use std::collections::{BTreeMap, BTreeSet, HashSet};

use math_engine_dsl::ast::Program;
use math_engine_dsl::{marked_known, parse, run, run_testing, same_working, writes_down, Candidate, Kept, Working};
use math_engine_core::rational::written_unit;
use math_engine_core::value::answer_items;
use math_engine_core::{from_local, MathError, NumberMarks, Rational, ShowAs, Unit, Value};
use serde::{Deserialize, Serialize};
use serde_json::Value as JsonValue;

use crate::statement::Statement;
use crate::stated::{marks_in, reads_off, restated, stated_in, unstated, unstated_doubt, Says};
use crate::words::{pack_words, problem_words, PictureReads, Seen};
use crate::types::{AnswerValue, LangListMap, LangMap, LetterKind, Letters, Level, Pack, Plan, ProblemSpec, Response, TrapField, UnitSpec};

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct ItemCheckResult {
    pub id: String,
    pub ok: bool,
    pub computed: Option<String>,
    pub kept: Kept,
    /// Parts may read different fields of the one picture they share.
    #[serde(skip)]
    pub(crate) figure_reads: BTreeSet<String>,
    pub traps: Vec<JsonValue>,
    /// What each trap gives where it is a plain number, "3/20", or a list of them, beside its writing in `traps`: the
    /// page writes it the way the stated answer is written, 15% beside 75%, in the marks of each language.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub trap_numbers: Vec<JsonValue>,
    /// The facts check and cross_check take as known, as the run says them: 60, or 180 (degrees in a triangle).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub known: Vec<String>,
    pub doubts: Vec<String>,
    pub errors: Vec<String>,
    /// What check worked out, for the drawing engine to set the key's picture beside.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub worked: Option<Value>,
    /// The proved checkers that check passed on its way to the answer, as the Rust source names them.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub certified: Vec<String>,
    /// A replayed, task-bound certificate and the classroom fields it generates.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub derivation: Option<JsonValue>,
    /// Which reader accepted the original linear statement, independent of any proposed steps.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub linear_reader: Option<math_engine_core::linear::LinearReader>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub lesson: Option<JsonValue>,
    /// The problem a part is of: what the parts keep goes under its id.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub of: Option<String>,
    /// An open problem, with no answer to work out, and a proof, read line by line.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub open: bool,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub proof: bool,
    /// The words outside the problems (the pack's title and focus, an activity, a page to print, a plan's lines):
    /// said beside the answers, and not counted as one.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub words: bool,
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
        let generated = matches!(prob.math, Some(Statement::Isolate(_) | Statement::PowerRoots(_)));
        if generated && (pack.checker != Some(crate::CheckerKind::Dsl) || pack.sheet.is_some()) {
            errs.push(format!("problem '{}' needs a standard worksheet and checker = \"dsl\"", prob.id));
        }
        for lang in &langs {
            if !generated && !prob.text.contains_key(lang) {
                errs.push(format!("problem '{}' is missing text in '{lang}'", prob.id));
            }
        }
        if !pack.is_young() && !pack.is_drill() {
            // A proof has no answer to work out a second way: the reasons it gives are its working.
            if prob.level == Some(Level::Challenge)
                && prob.open != Some(true)
                && prob.part.is_none()
                && prob.proof.is_none()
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
                    // An answer that states several things may state each in its place instead: {answer.1}, {answer.2}.
                    let things = langs
                        .iter()
                        .filter_map(|lang| prob.answer.as_ref().and_then(|a| a.as_str_for(lang)))
                        .map(|text| math_engine_core::value::answer_items(&text).len())
                        .min()
                        .unwrap_or(0);
                    for lang in &langs {
                        let steps = sol.get(lang);
                        let last_has_slot = steps
                            .and_then(|s| s.last())
                            .is_some_and(|line| line.contains("{}"));
                        let each_in_place = things > 1
                            && steps.is_some_and(|s| {
                                let said = s.join(" ");
                                (1..=things).all(|at| said.contains(&format!("{{answer.{at}}}")))
                            });
                        if !last_has_slot && !each_in_place {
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

/// Validate a pack's schema and work out every example and problem with the DSL (`math-engine-dsl`): each check, second way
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
    /// A sheet for young children, whose choices are pictures to circle and have no letters.
    young: bool,
    /// The letters the pack says are above zero.
    letters: BTreeSet<char>,
    /// The one language a run is held to, where a problem's answer is worked out in each language.
    only: Option<String>,
    /// Where a run is held to one language: the letter of the choice it takes as the answer there, for the run over
    /// every language to hold one letter for all.
    chose: Option<&'a std::cell::RefCell<Vec<(String, String)>>>,
}

impl Ctx<'_> {
    /// The languages a run holds its answer to: the one it is run in, or every one.
    fn held(&self) -> Vec<&String> {
        match &self.only {
            Some(one) => vec![one],
            None => self.langs.iter().collect(),
        }
    }
}

/// letters = { x = "positive" } as the set of letters above zero.
fn positive_letters(letters: Option<&Letters>) -> BTreeSet<char> {
    letters
        .into_iter()
        .flatten()
        .filter(|(_, kind)| **kind == LetterKind::Positive)
        .filter_map(|(name, _)| {
            let mut chars = name.chars();
            chars.next().filter(|_| chars.next().is_none())
        })
        .collect()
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
    figure_template: Option<&'a JsonValue>,
    given: Option<&'a JsonValue>,
    text: &'a LangMap,
    /// Steps a problem prints on the sheet: they state numbers.
    printed: Option<&'a LangListMap>,
    choices: Option<&'a JsonValue>,
    /// The problem as the pack writes it, for the checks of its words.
    raw: JsonValue,
    example: bool,
    /// within: how far from the stated answer an answer may be.
    within: Option<&'a JsonValue>,
    response: Option<&'a Response>,
    math: Option<&'a Statement>,
    /// Answers vary: each check tests the answer it is handed, and refuses each one wrong lists.
    varies: bool,
    wrong: Option<&'a JsonValue>,
    /// One part of a problem in parts.
    part: bool,
    /// The letters it says are above zero, beside the pack's.
    letters: Option<&'a Letters>,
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

/// A pack's checks, with the lines of a lesson plan it carries (pack.lines, each { where, text, shown }). A pack with
/// versions is checked in each: the first as it is, and each other one with its results named for it.
pub fn check_pack_with(pack: &Pack, lines: Option<&JsonValue>) -> PackCheckReport {
    let count = pack.problem.iter().filter_map(|p| p.version.as_ref().map(Vec::len)).max().unwrap_or(0);
    if count == 0 {
        return check_one(pack, lines);
    }
    let mut report = match with_version(pack, 0) {
        Ok(first) => check_one(&first, lines),
        Err(e) => return PackCheckReport { ok: false, schema_errors: vec![e], results: Vec::new() },
    };
    for at in 1..=count {
        let letter = VERSION_LETTERS.chars().nth(at).unwrap_or('?');
        let other = match with_version(pack, at) {
            Ok(other) => check_one(&other, None),
            Err(e) => {
                report.schema_errors.push(format!("Version {letter}: {e}"));
                continue;
            }
        };
        report.schema_errors.extend(other.schema_errors.into_iter().map(|e| format!("Version {letter}: {e}")));
        let problems: HashSet<&str> = pack.problem.iter().map(|p| p.id.as_str()).collect();
        for mut result in other.results {
            // The words outside the problems are the same in every version.
            let own = result.id.split('.').next().unwrap_or("");
            if problems.contains(own) || result.id.starts_with("example") {
                result.id = format!("{} (version {letter})", result.id);
                report.results.push(result);
            }
        }
    }
    report.ok = report.schema_errors.is_empty() && report.results.iter().all(|r| r.ok && r.doubts.is_empty());
    report
}

const VERSION_LETTERS: &str = "ABCD";

/// The pack as one of its versions, from 0: each problem with versions takes that version's givens, answer, pictures
/// and choices, and the [[problem.version]] tables are gone from it.
fn with_version(pack: &Pack, at: usize) -> Result<Pack, String> {
    let mut out = pack.clone();
    for problem in &mut out.problem {
        let Some(versions) = problem.version.take() else { continue };
        if at == 0 {
            continue;
        }
        let Some(JsonValue::Object(changes)) = versions.get(at - 1) else {
            return Err(format!("Problem {} has no version {}.", problem.id, VERSION_LETTERS.chars().nth(at).unwrap_or('?')));
        };
        let mut raw = serde_json::to_value(&*problem).map_err(|e| e.to_string())?;
        for (key, value) in changes {
            if key == "part" {
                if let (Some(JsonValue::Array(parts)), JsonValue::Array(changed)) = (raw.get_mut("part"), value) {
                    for (part, change) in parts.iter_mut().zip(changed) {
                        if let (JsonValue::Object(part), JsonValue::Object(change)) = (part, change) {
                            for (k, v) in change {
                                part.insert(k.clone(), v.clone());
                            }
                        }
                    }
                }
            } else {
                raw[key] = value.clone();
            }
        }
        *problem = serde_json::from_value(strip_nulls(raw)).map_err(|e| format!("Problem {}: {e}", problem.id))?;
    }
    Ok(out)
}

fn strip_nulls(v: JsonValue) -> JsonValue {
    match v {
        JsonValue::Object(map) => JsonValue::Object(map.into_iter().filter(|(_, v)| !v.is_null()).map(|(k, v)| (k, strip_nulls(v))).collect()),
        JsonValue::Array(items) => JsonValue::Array(items.into_iter().map(strip_nulls).collect()),
        other => other,
    }
}

fn check_one(pack: &Pack, lines: Option<&JsonValue>) -> PackCheckReport {
    let schema_errors = validate_pack_schema(pack);
    let ctx = Ctx {
        langs: pack.languages(),
        numbers: pack.numbers.as_ref(),
        number_words: pack.number_words.as_ref(),
        young: pack.is_young(),
        letters: positive_letters(pack.letters.as_ref()),
        only: None,
        chose: None,
    };
    let mut results = Vec::new();

    if let Some(ex_field) = &pack.example {
        for (idx, ex) in ex_field.items().into_iter().enumerate() {
            let id = if idx == 0 { "example".to_string() } else { format!("example{}", idx + 1) };
            // An example worked more than one way has the steps of each method as its steps.
            let methods: Option<LangListMap> = ex.method.as_ref().filter(|_| ex.steps.is_none()).map(|methods| {
                let mut steps = LangListMap::new();
                for method in methods {
                    for (l, lines) in &method.steps {
                        steps.entry(l.clone()).or_default().extend(lines.iter().cloned());
                    }
                }
                steps
            });
            let item = Item {
                id,
                check: &ex.check,
                cross: ex.cross_check.as_deref(),
                traps: Vec::new(),
                answer: &ex.answer,
                show_as: ex.show_as,
                unit: ex.unit.as_ref(),
                figure: ex.figure.as_ref(),
                figure_template: ex.figure_template.as_ref(),
                given: ex.given.as_ref(),
                text: &ex.text,
                printed: methods.as_ref().or(ex.steps.as_ref()),
                choices: None,
                raw: {
                    // Its steps are what each method shows, read as its own steps too.
                    let mut raw = raw_of(ex);
                    if let (Some(steps), JsonValue::Object(map)) = (&methods, &mut raw) {
                        map.insert("steps".into(), serde_json::to_value(steps).unwrap_or(JsonValue::Null));
                    }
                    raw
                },
                example: true,
                within: None,
                response: None,
                math: None,
                varies: false,
                wrong: None,
                part: false,
                letters: ex.letters.as_ref(),
            };
            results.push(check_item(&item, &ctx));
        }
    }

    for prob in &pack.problem {
        let raw = raw_of(prob);
        let worked = math_engine_core::certify::scope(|| {
            let generated = match &prob.math {
                Some(Statement::Isolate(task)) => Some(crate::linear::check(
                    &prob.id, task, &raw, &ctx.langs, pack.benchmarks.as_deref(), &ctx.letters)),
                Some(Statement::PowerRoots(task)) => Some(crate::power::check(
                    &prob.id, task, &raw, &ctx.langs, pack.benchmarks.as_deref(), &ctx.letters)),
                _ => None,
            };
            if let Some(result) = generated {
                return vec![result.unwrap_or_else(|why| failed(&prob.id, &why))];
            }
            match &prob.part {
                Some(parts) if prob.open != Some(true) && !parts.is_empty() => check_parts(prob, &raw, parts, &ctx),
                _ => vec![check_problem(prob, &raw, &ctx, false, &[])],
            }
        });
        match worked {
            Ok((found, _)) => results.extend(found),
            Err(refused) => results.push(failed(&prob.id, &refused.to_string())),
        }
    }

    // The words a pack prints outside its problems.
    for (id, doubts) in pack_words(&raw_of(pack), lines, &ctx.langs) {
        results.push(ItemCheckResult { id, ok: true, doubts, words: true, ..Default::default() });
    }

    let ok = schema_errors.is_empty() && results.iter().all(|r| r.ok && r.doubts.is_empty());
    PackCheckReport { ok, schema_errors, results }
}

/// One problem, or one part of a problem in parts: a proof, an open problem, or one with an answer to work out.
/// siblings: what the other parts answer, which an open part's key may cite.
fn check_problem(prob: &ProblemSpec, raw: &JsonValue, ctx: &Ctx, part: bool, siblings: &[String]) -> ItemCheckResult {
    if matches!(prob.math, Some(Statement::Isolate(_) | Statement::PowerRoots(_))) {
        return failed(&prob.id, "Generated lessons require a top-level DSL problem.");
    }
    if (prob.response.is_some() || prob.math.is_some()) && (prob.open == Some(true) || prob.proof.is_some() || prob.choices.is_some()
        || prob.varies == Some(true) || prob.show_as == Some(ShowAs::Text) || matches!(prob.answer, Some(AnswerValue::PerLang(_)))) {
        return failed(&prob.id, "needs a fixed written answer to use response or math.");
    }
    if let Some(proof) = &prob.proof {
        let (mut errors, mut doubts) = crate::proof::proof_check(proof, prob.prove.as_ref());
        let said = words_alone(raw, ctx, None, part);
        errors.extend(said.notes);
        doubts.extend(said.doubts);
        return ItemCheckResult { id: prob.id.clone(), ok: errors.is_empty(), doubts, errors, proof: true, ..Default::default() };
    }
    if prob.open == Some(true) {
        return check_open(prob, raw, ctx, part, siblings);
    }
    let (Some(check), Some(answer)) = (&prob.check, &prob.answer) else {
        return failed(
            &prob.id,
            if prob.check.is_none() {
                "has no check, so its answer is not worked out. Give it a check that works the answer out from the \
                 problem's numbers."
            } else {
                "has no answer for the check to confirm."
            },
        );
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
        figure_template: prob.figure_template.as_ref(),
        given: prob.given.as_ref(),
        text: &prob.text,
        printed: prob.steps.as_ref(),
        choices: prob.choices.as_ref(),
        raw: raw.clone(),
        example: false,
        within: prob.within.as_ref(),
        response: prob.response.as_ref(),
        math: prob.math.as_ref(),
        varies: prob.varies == Some(true),
        wrong: prob.wrong.as_ref(),
        part,
        letters: prob.letters.as_ref(),
    };
    check_item(&item, ctx)
}

/// The words of a problem with nothing worked out to read them beside: its lines' equations, and where its values
/// are written.
fn words_alone(raw: &JsonValue, ctx: &Ctx, kept: Option<&Kept>, part: bool) -> crate::words::Said {
    let told = stated_in(&Says { text: Vec::new(), steps: Vec::new(), figure: None, given: None, choices: None, numbers: ctx.numbers, number_words: ctx.number_words });
    problem_words(&Seen {
        raw,
        langs: &ctx.langs,
        numbers: ctx.numbers,
        number_words: ctx.number_words,
        worked: None,
        kept,
        codes: Vec::new(),
        picture: PictureReads { template: None, paths: &BTreeSet::new() },
        told: &told,
        told_without_figure: &told,
        example: false,
        part,
    })
}

/// An open problem asks for an explanation or a drawing. It states no answer, so there is nothing to work out. It may
/// have a check that works out the numbers its key shows and keeps each, for {kept.name} on the key and in what to
/// look for; and a number its key's words show that nothing states or worked out is for a person to look at.
fn check_open(prob: &ProblemSpec, raw: &JsonValue, ctx: &Ctx, part: bool, siblings: &[String]) -> ItemCheckResult {
    let mut errors = Vec::new();
    let mut kept: Option<Kept> = None;
    let given = prob.given.as_ref().map(|g| given_in(g, &ctx.langs[0], ctx));
    if let Some(code) = &prob.check {
        // What it returns is not used, so it need not end with a value.
        let ran = run(code, prob.figure.as_ref(), given.as_ref()).or_else(|first| run(&format!("{code}\n0"), prob.figure.as_ref(), given.as_ref()).map_err(|_| first));
        match ran {
            Err(e) => errors.push(format!("check could not be used. {}", said_error(&e))),
            Ok(out) if out.kept.is_empty() => errors.push(
                "An open problem's check works out the numbers its key shows and keeps each, keep(\"dots\", given.a + given.b), \
                 for {kept.dots} where the key shows it. This one keeps nothing: what it returns is not used."
                    .to_string(),
            ),
            Ok(out) => kept = Some(out.kept),
        }
    }
    let mut doubts = Vec::new();
    if errors.is_empty() {
        let said = words_alone(raw, ctx, kept.as_ref(), part);
        errors.extend(said.notes);
        doubts.extend(said.doubts);
        let lines: Vec<(&str, Vec<&str>)> = prob.text.iter().map(|(l, s)| (l.as_str(), vec![s.as_str()])).collect();
        let told = stated_in(&Says {
            text: lines,
            steps: Vec::new(),
            figure: prob.figure.as_ref(),
            given: given.as_ref(),
            choices: prob.choices.as_ref(),
            numbers: ctx.numbers,
            number_words: ctx.number_words,
        });
        for doubt in crate::words::open_doubts(raw, kept.as_ref().unwrap_or(&Kept::new()), siblings, &told, ctx.numbers, &ctx.langs) {
            if !doubts.contains(&doubt) {
                doubts.push(doubt);
            }
        }
    }
    ItemCheckResult { id: prob.id.clone(), ok: errors.is_empty(), kept: kept.unwrap_or_default(), doubts, errors, open: true, ..Default::default() }
}

/// A problem in parts is checked part by part, each with the words, the picture and the given numbers they share.
/// What the parts share is weighed once, for all of them: a given only part (b) reads is read.
fn check_parts(prob: &ProblemSpec, raw: &JsonValue, parts: &[JsonValue], ctx: &Ctx) -> Vec<ItemCheckResult> {
    let answer_of = |part: &JsonValue| -> Option<String> {
        if part.get("open").and_then(JsonValue::as_bool) == Some(true) {
            return None;
        }
        match part.get("answer")? {
            JsonValue::String(s) => Some(s.clone()),
            JsonValue::Number(n) => Some(n.to_string()),
            JsonValue::Object(by) => by.get(&ctx.langs[0]).or_else(|| by.values().next()).and_then(JsonValue::as_str).map(str::to_string),
            _ => None,
        }
    };
    let mut results: Vec<ItemCheckResult> = Vec::new();
    let mut all_kept = Kept::new();
    for (at, part) in parts.iter().enumerate() {
        let letter = crate::words::PART_LETTERS.chars().nth(at).unwrap_or('?');
        let id = format!("{}.{letter}", prob.id);
        let Some(own) = part.as_object() else {
            results.push(failed(&id, "is not a table. Each [[problem.part]] is one, with its own text and answer."));
            continue;
        };
        // The words all the parts share and then its own, the one picture and the given numbers, and its own answer
        // and check.
        let mut unit = serde_json::Map::new();
        for key in ["level", "form", "figure", "given", "letters"] {
            if let Some(v) = raw.get(key) {
                unit.insert(key.into(), v.clone());
            }
        }
        for (k, v) in own {
            // A part's letters are said beside the problem's.
            if let (Some(JsonValue::Object(mine)), Some(JsonValue::Object(shared))) = (Some(v).filter(|_| k == "letters"), raw.get("letters")) {
                let mut both = shared.clone();
                both.extend(mine.clone());
                unit.insert(k.clone(), JsonValue::Object(both));
                continue;
            }
            unit.insert(k.clone(), v.clone());
        }
        unit.insert("id".into(), JsonValue::String(id.clone()));
        let mut text = serde_json::Map::new();
        for (l, words) in &prob.text {
            let mine = own.get("text").and_then(|t| t.get(l)).and_then(JsonValue::as_str).unwrap_or("");
            text.insert(l.clone(), JsonValue::String([words.as_str(), mine].iter().filter(|s| !s.is_empty()).copied().collect::<Vec<_>>().join(" ")));
        }
        unit.insert("text".into(), JsonValue::Object(text));
        let unit = JsonValue::Object(unit);
        let spec: ProblemSpec = match serde_json::from_value(unit.clone()) {
            Ok(spec) => spec,
            Err(e) => {
                results.push(failed(&id, &format!("could not be read: {e}.")));
                continue;
            }
        };
        let siblings: Vec<String> = parts.iter().enumerate().filter(|(i, _)| *i != at).filter_map(|(_, p)| answer_of(p)).collect();
        let mut result = check_problem(&spec, &raw_of(&spec), ctx, true, &siblings);
        result.of = Some(prob.id.clone());
        for (name, entry) in &result.kept {
            if let Some(mine) = all_kept.get(name) {
                if mine.formatted != entry.formatted {
                    result.errors.push(format!(
                        "Two parts keep {name}: {} and {}. Give each value a name of its own.",
                        mine.formatted, entry.formatted
                    ));
                    result.ok = false;
                }
            }
            all_kept.insert(name.clone(), entry.clone());
        }
        results.push(result);
    }
    if results.is_empty() {
        return results;
    }

    // What the parts share: where their values are written, the lines of the whole problem, and its ties.
    let mut shared = raw.clone();
    if let JsonValue::Object(map) = &mut shared {
        map.remove("part");
    }
    let mut notes = crate::words::place_notes(&shared, Some(&all_kept));
    let first = ctx.langs.first().cloned().unwrap_or_else(|| "en".into());
    let lines = crate::words::texts_of(raw, "", &ctx.langs);
    let kept_of: Vec<Kept> = results.iter().map(|r| r.kept.clone()).collect();
    let given = raw.get("given").cloned();
    let typed = crate::words::typed_doubts_by_part(
        &lines,
        |line| {
            let language = line.language.clone().unwrap_or_else(|| first.clone());
            let (kept, answer) = match line.part {
                Some(i) => (kept_of.get(i).unwrap_or(&all_kept), parts.get(i).and_then(|p| {
                    if p.get("open").and_then(JsonValue::as_bool) == Some(true) {
                        return None;
                    }
                    match p.get("answer")? {
                        JsonValue::String(s) => Some(s.clone()),
                        JsonValue::Object(by) => by.get(&language).and_then(JsonValue::as_str).map(str::to_string),
                        _ => None,
                    }
                })),
                None => (&all_kept, None),
            };
            crate::words::Fills { given: crate::words::given_for(given.as_ref(), &language), kept, answer }
        },
        |language| marks_in(ctx.numbers, language.unwrap_or(&first)),
    );
    for (at, doubt) in typed {
        let owner = at.filter(|i| *i < results.len()).unwrap_or(0);
        if !results[owner].doubts.contains(&doubt) {
            results[owner].doubts.push(doubt);
        }
    }
    let mut working: Vec<&str> = Vec::new();
    let mut answers: Vec<String> = Vec::new();
    for part in parts {
        if part.get("open").and_then(JsonValue::as_bool) == Some(true) {
            continue;
        }
        for name in ["check", "cross_check"] {
            if let Some(code) = part.get(name).and_then(JsonValue::as_str) {
                working.push(code);
            }
        }
        if let Some(answer) = answer_of(part) {
            answers.push(answer);
        }
    }
    let mut whole = shared.clone();
    if let JsonValue::Object(map) = &mut whole {
        let mut words = serde_json::Map::new();
        for (l, text) in &prob.text {
            let mut all = vec![text.clone()];
            for part in parts {
                if let Some(mine) = part.get("text").and_then(|t| t.get(l)).and_then(JsonValue::as_str) {
                    all.push(mine.to_string());
                }
            }
            words.insert(l.clone(), JsonValue::String(all.join(" ")));
        }
        map.insert("text".into(), JsonValue::Object(words));
    }
    let given_read = prob.given.as_ref().map(|g| given_in(g, &ctx.langs[0], ctx));
    let whole_text: Vec<(String, String)> = whole
        .get("text")
        .and_then(JsonValue::as_object)
        .map(|m| m.iter().map(|(l, s)| (l.clone(), s.as_str().unwrap_or("").to_string())).collect())
        .unwrap_or_default();
    let told_without_figure = stated_in(&Says {
        text: whole_text.iter().map(|(l, s)| (l.as_str(), vec![s.as_str()])).collect(),
        steps: Vec::new(),
        figure: None,
        given: given_read.as_ref(),
        choices: None,
        numbers: ctx.numbers,
        number_words: ctx.number_words,
    });
    let mut paths = BTreeSet::new();
    for result in &mut results {
        paths.append(&mut result.figure_reads);
    }
    let picture = PictureReads { template: prob.figure_template.as_ref(), paths: &paths };
    let ties = crate::words::shared_ties(&whole, &working, &picture, &answers, &told_without_figure, ctx.numbers, ctx.number_words, false);
    let lead = results.iter().position(|r| !r.kept.is_empty() || r.computed.is_some()).unwrap_or(0);
    for doubt in ties {
        if !results[lead].doubts.contains(&doubt) {
            results[lead].doubts.push(doubt);
        }
    }
    notes.retain(|n| !results[lead].errors.contains(n));
    if !notes.is_empty() {
        results[lead].errors.extend(notes);
        results[lead].ok = false;
    }
    results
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
        young: false,
        letters: BTreeSet::new(),
        only: None,
        chose: None,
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
            figure_template: None,
            given: chk.given.as_ref(),
            text: &chk.text,
            printed: None,
            choices: None,
            raw: raw_of(chk),
            example: false,
            within: None,
            response: None,
            math: None,
            varies: false,
            wrong: None,
            part: false,
            letters: chk.letters.as_ref(),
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
        ..Default::default()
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

/// A value written the way the stated answer is, where no form is asked for: 8.5 beside a stated 7.6 and not 17/2,
/// 15% beside 75%, 4 1/8 beside 4 1/4, $6.35 beside $2.10. What a trap gives is said so, and what a check gives where
/// it comes to another answer. (The page writes a trap's number with the whole of the answer's writing, its commas,
/// its degree sign and its currency, from `trap_numbers`.)
fn shown_like(v: &Value, show_as: Option<ShowAs>, stated: &str) -> String {
    // A list in any order, or in the order it is built, is said as a list is: 0.5, 0.45, 0.405 where the answer is
    // given in decimals, and not 1/2, 9/20, 81/200.
    if let Value::Structured(s) = v {
        if let math_engine_core::Structured::Sequence { items, .. } = &**s {
            return shown_like(&Value::List(items.clone()), show_as, stated);
        }
    }
    let stated = stated.trim();
    if show_as.is_none() && matches!(v, Value::Rational(_)) && Rational::parse(stated).is_ok() {
        let mixed = {
            let mut parts = stated.trim_start_matches('-').split_whitespace();
            matches!((parts.next(), parts.next(), parts.next()), (Some(whole), Some(rest), None)
                if whole.bytes().all(|b| b.is_ascii_digit()) && rest.contains('/'))
        };
        let form = if stated.contains('%') {
            Some(ShowAs::Percent)
        } else if stated.contains('$') {
            Some(ShowAs::Money)
        } else if mixed {
            Some(ShowAs::Mixed)
        } else if stated.contains('.') {
            Some(ShowAs::Decimal)
        } else {
            None
        };
        if let Some(text) = form.and_then(|form| v.format_as(Some(form)).ok()) {
            return text;
        }
    }
    shown(v, show_as)
}

/// What a trap gives, and what a check gives where it comes to another answer, as the key prints it: a number as the
/// answer is written, which the page writes again from `trap_numbers`, and math in LaTeX, which it typesets:
/// \\frac{\\sqrt{7}}{7}, a rule in cases, a point with a root in it.
fn key_text(v: &Value, show_as: Option<ShowAs>, stated: &str) -> String {
    let typeset = v.is_math()
        || show_as == Some(ShowAs::Math)
        || matches!(v, Value::Point(_) | Value::Coordinates(_) | Value::Vector(_) | Value::Interval(_) | Value::Set(_)) && !plain_number(v).is_null();
    // A stretch of the number line, where the answer states one as inequalities, is written in them: -1 < x < 3.
    if let Value::Region(region) = v {
        if stated.contains(['<', '>', '≤', '≥']) || stated.contains("\\le") || stated.contains("\\ge") {
            return region.format_inequality(true);
        }
    }
    // A set, where the answer writes one in braces, is written in them: \{2\}.
    if let Value::Set(items) = v {
        if !items.is_empty() && (stated.trim_start().starts_with("\\{") || stated.trim_start().starts_with('{')) {
            if let Ok(tex) = v.format_latex(show_as) {
                return format!("\\{{{tex}\\}}");
            }
        }
    }
    if typeset && plain_number(v).is_null() {
        // An expression, an equation or an inequality is said in decimals where the pack writes its numbers so:
        // 2.5x + 10 beside a stated 2.5x + 1, and not \frac{5}{2}x + 10.
        let decimals = matches!(show_as, None | Some(ShowAs::Math))
            && matches!(v, Value::Poly(_) | Value::Multi(_) | Value::Comparison(_))
            && writes_decimals(stated);
        if let Some(tex) = decimals.then(|| v.format_latex(Some(ShowAs::Decimal)).ok()).flatten() {
            return tex;
        }
        if let Ok(tex) = v.format_latex(show_as) {
            return tex;
        }
    }
    shown_like(v, show_as, stated)
}

/// Whether a stated answer writes its numbers as decimals, 2.5x + 10, and no fraction among them.
fn writes_decimals(stated: &str) -> bool {
    let chars: Vec<char> = stated.chars().collect();
    let between = |mark: char| chars.windows(3).any(|w| w[0].is_ascii_digit() && w[1] == mark && w[2].is_ascii_digit());
    between('.') && !between('/') && !stated.contains("frac")
}

/// A value that is a plain number, or a list of them, as text the page reads back: "3/20", ["1/2", "3/4"]. Anything
/// else is null, and is printed as the engine writes it.
fn plain_number(v: &Value) -> JsonValue {
    match v {
        Value::Rational(q) => JsonValue::String(q.to_string()),
        Value::List(items) | Value::Tuple(items) if !items.is_empty() && items.iter().all(|i| matches!(i, Value::Rational(_))) => {
            JsonValue::Array(items.iter().map(plain_number).collect())
        }
        _ => JsonValue::Null,
    }
}

/// Where the pack has not said how its first language writes numbers, and text in it is a number written with a comma
/// for the decimal, 2,5 or 12.500, that fits there read so: how the pack says it writes them. Empty where none fits.
fn writing_hint(ctx: &Ctx, text: &str, fits: impl Fn(&str) -> bool) -> String {
    let Some(lang) = ctx.langs.first() else { return String::new() };
    if ctx.numbers.and_then(|n| n.get(lang.as_str())).is_some() {
        return String::new();
    }
    let marks = |decimal: &str, thousands: &str, digits: Option<&Vec<String>>| math_engine_core::NumberMarks {
        decimal: decimal.into(),
        thousands: thousands.into(),
        digits: digits.cloned(),
    };
    let ways = match own_digits(text) {
        None => vec![(marks(",", ".", None), "decimal = \",\"".to_string())],
        Some(digits) => {
            let said = format!("digits = \"{}\"", digits.concat());
            vec![
                (marks(".", ",", Some(&digits)), said.clone()),
                (marks("٫", "٬", Some(&digits)), format!("{said}, decimal = \"٫\" and thousands = \"٬\"")),
                (marks(",", ".", Some(&digits)), format!("{said} and decimal = \",\"")),
            ]
        }
    };
    ways.into_iter()
        .find(|(way, _)| {
            let plain = math_engine_core::from_local(text, way);
            plain != text && fits(&plain)
        })
        .map(|(_, said)| {
            format!(" If that is how the pack's language writes its numbers, the pack says so and they are read that way: [numbers.{lang}] with {said}.")
        })
        .unwrap_or_default()
}

/// The ten digits a text writes its numbers in, where they are not 0 to 9: ٤٢ is in ٠١٢٣٤٥٦٧٨٩. A language's digits
/// stand ten in a row from its zero.
fn own_digits(text: &str) -> Option<Vec<String>> {
    let own = text.chars().find(|c| c.is_numeric() && !c.is_ascii_digit())?;
    let numeric = |at: u32| char::from_u32(at).is_some_and(char::is_numeric);
    let at = own as u32;
    let (mut start, mut end) = (at, at);
    while start > 0 && numeric(start - 1) {
        start -= 1;
    }
    while numeric(end + 1) {
        end += 1;
    }
    if (end - start + 1) % 10 != 0 {
        return None;
    }
    let zero = at - (at - start) % 10;
    (0..10).map(|i| char::from_u32(zero + i).map(|c| c.to_string())).collect()
}

/// Where the pack states a decimal and a check gives an exact number that is no fraction, within a unit of the
/// decimal's last place, the decimal is that number rounded, and the check is to round it as the problem asks.
fn rounding_hint(worked: &Value, stated: &str) -> Option<String> {
    let (_, places) = stated.trim().split_once('.')?;
    if places.is_empty() || !places.bytes().all(|b| b.is_ascii_digit()) || matches!(worked, Value::Rational(_)) {
        return None;
    }
    let near = Rational::parse(stated.trim()).ok()?;
    let step = Rational::from_ratio(1, 10_i64.checked_pow(u32::try_from(places.len()).ok()?)?).ok()?;
    let (low, high) = math_engine_core::approx::bounds(worked, 64)?;
    let written = format!("0.{}1", "0".repeat(places.len() - 1));
    (low > near.clone() - step.clone() && high < near + step).then(|| {
        format!(" It gives that number exactly, and the pack states it rounded. Where the problem asks for a rounded decimal, round it: rounded(value, {written}).")
    })
}

/// A decimal asked for where the check gives a fraction with none that ends: 1/3 is 0.333…, so the key cannot print it
/// as a decimal until the check rounds it.
fn decimal_hint(worked: &Value, show_as: Option<ShowAs>) -> Option<String> {
    let Value::Rational(r) = worked else { return None };
    (show_as == Some(ShowAs::Decimal) && !r.is_terminating_decimal()).then(|| {
        format!(
            " The problem asks for a decimal (show_as = \"decimal\"), and {r} has none that ends. Round it in the check to the \
             place the problem names, as rounded(value, 0.01) for hundredths, or write its digits repeating with show_as = \"repeating\"."
        )
    })
}

/// How a check gives a fraction as it is written, where that writing is the answer.
const BUILT: &str = "Where the written fraction is the answer, check builds it from the problem's numbers: Fraction(9, 12), \
                     Fraction(3, 4).over(12), Mixed(2, 6, 10).";

fn stated_value(answer: &str) -> Option<Rational> {
    Rational::parse_written(answer).ok()
}

/// A stated fraction not in lowest terms, 6/2, 2 6/10, \frac{2}{4} or 8\frac{4}{6}, with how it reads in lowest terms,
/// where the key prints the fraction the way the pack writes it: where no form is asked for, or math, or the form the
/// fraction is written in. Asked for as a decimal, 2/4 is printed 0.5, and says nothing of how it is written.
fn not_lowest(answer: &str, show_as: Option<ShowAs>) -> Option<String> {
    let own_form = |mixed: bool| match show_as {
        None | Some(ShowAs::Math) => true,
        Some(form) => form == if mixed { ShowAs::Mixed } else { ShowAs::Fraction },
    };
    if let Some(coded) = Rational::parse_coded(answer) {
        return (!coded.lowest && own_form(coded.mixed)).then(|| coded.plainly());
    }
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
    own_form(mixed).then(|| if mixed { value.format_mixed() } else { value.format_fraction() })
}

/// Whether a stated answer is written in LaTeX that the key prints as its code where it is not typeset: a command
/// or a raised or lowered group, \infty, \text{does not exist}, (\frac{1}{2}, 3), x^{2}. A number is not, nor a list
/// of numbers, since the key prints each from its value: \frac{1}{2}, \frac{3}{4}. Where the check keeps how a
/// number is written (as_written), the number is code too: the key would print \frac{9}{12} from its value, 3/4.
fn prints_its_code(answer: &str, as_written: bool) -> bool {
    let chars: Vec<char> = answer.chars().collect();
    let coded = chars.windows(2).any(|w| (w[0] == '\\' && w[1].is_ascii_alphabetic()) || (matches!(w[0], '^' | '_') && w[1] == '{'));
    if !coded || as_written {
        return coded;
    }
    if Rational::parse_written(answer).is_ok() {
        return false;
    }
    // The items between the commas that stand outside every bracket, as the key cuts a list.
    let (mut parts, mut deep, mut from) = (Vec::new(), 0usize, 0usize);
    for (i, c) in chars.iter().enumerate() {
        match c {
            '(' | '[' | '{' => deep += 1,
            ')' | ']' | '}' => deep = deep.saturating_sub(1),
            ',' if deep == 0 => {
                parts.push(chars[from..i].iter().collect::<String>());
                from = i + 1;
            }
            _ => {}
        }
    }
    parts.push(chars[from..].iter().collect::<String>());
    !(parts.len() > 1 && parts.iter().all(|part| Rational::parse_written(part.trim()).is_ok()))
}

/// Whether a check's value keeps how a number is written, as Fraction(9, 12) and text do, alone or in a list.
fn as_written(worked: &Value) -> bool {
    match worked {
        Value::Written(_) | Value::Text(_) => true,
        Value::List(items) | Value::Tuple(items) | Value::Set(items) => items.iter().any(as_written),
        _ => false,
    }
}

/// Whether a stated list of numbers has in it a fraction not in lowest terms that the check did not build as written.
fn list_not_lowest(answer: &str, items: &[Value], show_as: Option<ShowAs>) -> bool {
    let parts = math_engine_core::value::number_items(answer);
    parts.len() > 1
        && parts.iter().all(|part| Rational::parse_written(part).is_ok())
        && parts.iter().any(|part| {
            not_lowest(part, show_as).is_some() && !items.iter().any(|one| matches!(one, Value::Written(w) if w.matches(part)))
        })
}

struct Ran {
    program: Program,
    value: Option<Value>,
    kept: Kept,
    known: Vec<String>,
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
    figure_reads: &mut BTreeSet<String>,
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
    let all = math_engine_dsl::pieces(code);
    let mut missing = false;
    for (i, piece) in all.iter().enumerate() {
        if piece.word() != Some("given") || (i > 0 && all[i - 1].mark() == Some(".")) || all.get(i + 1).and_then(math_engine_dsl::Piece::mark) != Some(".") {
            continue;
        }
        let Some(field) = all.get(i + 2).and_then(math_engine_dsl::Piece::word) else { continue };
        if item.given.and_then(|g| g.get(field)).is_none() {
            let note = format!("{name} reads given.{field}, and the problem's given has no {field}.");
            if !errors.contains(&note) {
                errors.push(note);
            }
            missing = true;
        }
    }
    if missing {
        return Some(Ran { program, value: None, kept: Kept::new(), known: Vec::new() });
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
                let typed = typed_whole(&program);
                errors.push(if is_trap {
                    format!("{name} only writes the wrong answer down. It has to work it out the way a student with the gap would.{typed}")
                } else {
                    format!(
                        "{name} only writes the answer down. It has to work the answer out from the numbers in the problem.{}{typed}",
                        math_engine_dsl::looked_up_facts(&all)
                    )
                });
                return None;
            }
        }
    }
    let outcome = run(code, item.figure, item.given);
    if let Ok(out) = &outcome {
        figure_reads.extend(out.figure_reads.iter().cloned());
    }
    match outcome {
        Ok(out) => match no_answer(&out.value, item.show_as) {
            Some(why) => {
                errors.push(format!("{name} {why}"));
                Some(Ran { program, value: None, kept: out.kept, known: out.known })
            }
            None => Some(Ran { program, value: Some(out.value), kept: out.kept, known: out.known }),
        },
        Err(e) => {
            errors.push(format!("{name} could not be used. {}", said_error(&e)));
            Some(Ran { program, value: None, kept: Kept::new(), known: Vec::new() })
        }
    }
}

/// A stated answer that is one letter equal to something, x = 5 or \theta = 2: the letter and what it equals.
fn lettered(stated: &str) -> Option<(String, String)> {
    let (left, right) = stated.trim().split_once('=')?;
    let (letter, right) = (left.trim(), right.trim());
    let mut chars = letter.chars();
    let greek = chars.next().is_some_and(|c| ('α'..='ω').contains(&c)) && chars.next().is_none();
    let named = letter.trim_start_matches('\\').chars().all(|c| c.is_ascii_alphabetic()) && !letter.trim_start_matches('\\').is_empty();
    ((greek || named) && !right.is_empty() && !right.contains(['=', '<', '>'])).then(|| (letter.to_string(), right.to_string()))
}

/// How the key prints a stated answer that reads as a number, where that is not as it is written: 101101 as 101,101,
/// 0110 as 110, and 6/12 as a fraction. None where it prints as written.
fn printed_as_number(stated: &str) -> Option<String> {
    let text = stated.trim();
    let digits = text.strip_prefix('-').unwrap_or(text);
    if !digits.is_empty() && digits.bytes().all(|b| b.is_ascii_digit()) {
        let plain = digits.trim_start_matches('0');
        let plain = if plain.is_empty() { "0" } else { plain };
        let mut grouped = String::new();
        for (i, c) in plain.chars().enumerate() {
            if plain.len() >= 5 && i > 0 && (plain.len() - i) % 3 == 0 {
                grouped.push(',');
            }
            grouped.push(c);
        }
        let printed = if text.starts_with('-') && plain != "0" { format!("-{grouped}") } else { grouped };
        return (printed != text).then_some(printed);
    }
    let (top, bottom) = text.split_once('/')?;
    not_lowest(text, None).map(|_| format!("the fraction {} over {}", top.trim(), bottom.trim()))
}

/// Where code that only writes its answer down types an expression whole, P("3(2x - 4) + 5x"), and not one letter to
/// build with, P("x") or P("a_1"), or types a statement of logic, Logic("p and q"): how to give it once instead.
fn typed_whole(program: &Program) -> &'static str {
    use math_engine_dsl::ast::{Expr, Stmt};
    fn one_letter(text: &str) -> bool {
        let mut chars = text.chars();
        (chars.next().is_some_and(char::is_alphabetic) && matches!(chars.as_str(), "" | "'" | "''"))
            || text.split_once('_').is_some_and(|(letter, under)| {
                letter.chars().count() == 1
                    && letter.chars().all(char::is_alphabetic)
                    && under.trim_start_matches('{').trim_end_matches('}').chars().all(char::is_alphanumeric)
            })
            || text.strip_prefix('\\').is_some_and(|name| !name.is_empty() && name.chars().all(|c| c.is_ascii_alphabetic()))
    }
    fn typed(e: &Expr, kind: &str) -> bool {
        match e {
            Expr::Call { name, args } if name == kind && matches!(args.as_slice(), [Expr::Str(text)] if kind == "Logic" || !one_letter(text.trim())) => true,
            Expr::Call { args: items, .. } | Expr::List(items) | Expr::Tuple(items) => items.iter().any(|i| typed(i, kind)),
            Expr::Field { target, .. } | Expr::Unary { expr: target, .. } => typed(target, kind),
            Expr::Index { target, index } => typed(target, kind) || typed(index, kind),
            Expr::Binary { left, right, .. } => typed(left, kind) || typed(right, kind),
            Expr::If { cond, then_branch, else_branch } => [cond, then_branch, else_branch].iter().any(|e| typed(e, kind)),
            Expr::Number(_) | Expr::Str(_) | Expr::Bool(_) | Expr::Ident(_) => false,
        }
    }
    let types = |kind: &str| {
        program
            .statements
            .iter()
            .map(|s| match s {
                Stmt::Let { value, .. } | Stmt::Expr(value) => value,
            })
            .chain(std::iter::once(&program.result))
            .any(|e| typed(e, kind))
    };
    if types("P") {
        " An expression the problem prints is given once and read by both: e = \"3(2x - 4) + 5x\" under [problem.given], \
         \\({given.e}\\) in the text and P(given.e) in the check."
    } else if types("Logic") {
        " A statement the problem prints is given once and read by both: s = \"(p and q) -> p\" under [problem.given], \
         \\({given.s}\\) in the text and Logic(given.s) in the check."
    } else {
        ""
    }
}

/// What keeps a value a check gives from being an answer the key prints, said after the check's name: true or false
/// where answers do not vary, an empty list, or a list of lists. A list of answers holds numbers, words or math.
fn no_answer(value: &Value, show_as: Option<ShowAs>) -> Option<String> {
    let items = match value {
        Value::List(items) | Value::Tuple(items) => items.as_slice(),
        one => std::slice::from_ref(one),
    };
    if matches!(value, Value::List(_) | Value::Tuple(_)) && items.is_empty() {
        return Some(
            "gives an empty list, and the key has nothing to print. Where there is no answer, the check says so in words: \
             let modes = Data(given.data).mode(), then if len(modes) == 0 { \"no mode\" } else { modes }. Solutions that \
             are none are the empty set, stated ∅, as solve(p) gives them."
                .into(),
        );
    }
    if matches!(value, Value::List(_) | Value::Tuple(_)) && items.iter().any(|one| matches!(one, Value::List(_) | Value::Tuple(_))) {
        return Some(
            "gives a list of lists. A list of answers holds numbers, words or math, not other lists. Things sorted into \
             groups are Groups([[1, 4], [2, 5]]), stated 1, 4; 2, 5, and a pair is Point(3, 5)."
                .into(),
        );
    }
    // The words true and false, stated as text, are the answer to "true or false?".
    if show_as != Some(ShowAs::Text) && items.iter().any(|one| matches!(one, Value::Bool(_))) {
        return Some(format!(
            "gives true or false ({}), which is an answer only where answers vary (varies = true). Where the problem asks \
             whether something holds, the check chooses the word: if given.a > given.b {{ \"yes\" }} else {{ \"no\" }}. \
             Where the answer is the word true or false, the pack says it is text: show_as = \"text\".",
            shown(value, show_as)
        ));
    }
    None
}

fn quantity_changes_unit(value: &Value, to: &Unit, scale: &Rational) -> bool {
    match value {
        Value::Quantity { unit: from, .. } => from
            .conversion_to(to, "answer")
            .and_then(|k| k.checked_div(scale))
            .is_ok_and(|k| k != Rational::from_i64(1)),
        Value::List(items) | Value::Tuple(items) | Value::Set(items) => {
            items.iter().any(|item| quantity_changes_unit(item, to, scale))
        }
        _ => false,
    }
}

fn converted_note(worked: &Value, unit: Option<&str>, show_as: Option<ShowAs>) -> Option<String> {
    let u = unit?;
    let (to, scale) = Unit::parse_scaled(u).ok()?;
    if !quantity_changes_unit(worked, &to, &scale) {
        return None;
    }
    let converted = worked.in_unit(Some(u)).ok()?;
    Some(format!(", which is {} {u}", shown(&converted, show_as)))
}

#[allow(clippy::too_many_arguments)]
fn unit_error_note(
    name: &str,
    worked: &Value,
    raw: &str,
    show_as: Option<ShowAs>,
    unit: Option<&str>,
    lang: &str,
    multi_lang: bool,
    in_lang: &str,
    err: &MathError,
) -> String {
    let gives = key_text(worked, show_as, raw);
    match (err, unit) {
        (MathError::DimensionMismatch { left, .. }, Some(to)) => format!(
            "The pack states {} {to}{} but {name} gives {gives}: {left} and {to} measure different things.",
            raw.trim(),
            if multi_lang { format!(" (in {lang})") } else { String::new() },
        ),
        // A number of another kind is a different answer, -i where check gives -1, and is said to be one.
        _ if math_engine_core::Complex::parse(raw.trim()).is_ok() => {
            format!("The pack states {}{in_lang} but {name} gives {gives}.", raw.trim())
        }
        _ if err.to_string().contains("parse error") || err.to_string().contains("invalid number") => format!(
            "The pack states {}{in_lang}, which the kit cannot read as an answer, and {name} gives {gives}.",
            raw.trim()
        ),
        _ => format!("{name} could not be compared with the stated answer {}{in_lang}. {}", raw.trim(), said_error(err)),
    }
}

fn worked_unit_str(worked: Option<&Value>) -> Option<String> {
    match worked? {
        Value::Quantity { unit, .. } => Some(unit.to_string()),
        Value::List(items) | Value::Tuple(items) | Value::Set(items) => {
            let mut units = items.iter().map(|v| match v {
                Value::Quantity { unit, .. } => Some(unit),
                _ => None,
            });
            let first = units.next()??;
            units.all(|u| u == Some(first)).then(|| first.to_string())
        }
        _ => None,
    }
}

/// A shared key and all tolerances use the first language. A translated key uses its own marks.
/// Read them once for the check, cross-check, and traps.
struct AnswerKey {
    raw: String,
    plain: String,
    range: Option<Vec<(Rational, Rational)>>,
}

fn read_key(item: &Item, ctx: &Ctx, lang: &str) -> Result<AnswerKey, String> {
    let raw = answer_in(item, lang).ok_or_else(|| format!("The pack states no answer in {lang}."))?;
    let plain = match marks_in(ctx.numbers, lang) {
        Some(marks) if item.show_as != Some(ShowAs::Text) => from_local(&raw, &marks),
        _ => raw.clone(),
    };
    let range = accepted_range(item, &plain, ctx)?;
    Ok(AnswerKey { raw, plain, range })
}

/// A bare number inherits the unit. A written currency or angle mark must agree with it.
fn conflicting_mark(worked: &Value, answer: &str, unit: Option<&str>) -> Option<String> {
    if let Value::List(items) | Value::Tuple(items) | Value::Set(items) = worked {
        return items.iter().zip(answer_items(answer)).find_map(|(v, a)| conflicting_mark(v, &a, unit));
    }
    let mark = written_unit(answer)?;
    let declared = unit.and_then(|s| Unit::parse(s).ok());
    let measured = match worked { Value::Quantity { unit, .. } => Some(unit), _ => None };
    let expected = declared.as_ref().or(measured)?;
    (expected.single() != Some(mark)).then(|| format!("gives an answer in {expected}, but the key uses {mark}. Check the unit."))
}

/// Compare both exact and approximate keys in the requested unit, in every language.
fn compare(name: &str, worked: &Value, item: &Item, ctx: &Ctx, keys: &[AnswerKey], errors: &mut Vec<String>) -> bool {
    let before = errors.len();
    for (i, lang) in ctx.held().into_iter().enumerate() {
        let key = keys.get(i).unwrap_or(&keys[0]);
        let (raw, local) = (key.raw.trim(), key.plain.as_str());
        let unit = unit_in(item, lang);
        let in_lang = if keys.len() > 1 { format!(" (in {lang})") } else { String::new() };
        let verdict = if let Some(conflict) = conflicting_mark(worked, local, unit) {
            errors.push(format!("{name} {conflict}"));
            continue;
        } else if let Some(range) = &key.range {
            near_enough(range, worked, unit)
        } else if matches!(item.response, Some(Response::Expanded {})) {
            match worked {
                Value::Poly(_) | Value::Multi(_) => worked.matches_answer(local, item.show_as, unit),
                Value::Fraction(f) => match f.as_polynomial() {
                    Ok(p) => Ok(p.expanded(local)),
                    Err(_) => Ok(false),
                },
                _ => Ok(false),
            }
        } else if matches!(item.response,Some(Response::Factored{})) && !matches!(worked,Value::Factored(_)){
            Ok(false)
        } else if matches!(item.response, Some(Response::Set {})) && matches!(worked, Value::List(_) | Value::Tuple(_)) {
            // The problem says the answers come in no order: they are stated in any order, each once.
            worked.matches_answer(local, Some(ShowAs::Set), unit)
        } else {
            worked.matches_answer(local, item.show_as, unit)
        };
        // "x = 5" stated against a 5 worked out: the same value, and the key would print the 5 alone.
        let lettered = lettered(local).filter(|(_, right)| {
            key.range.is_none()
                && !matches!(worked, Value::Text(_) | Value::List(_) | Value::Tuple(_) | Value::Set(_) | Value::Written(_))
                && worked.matches_answer(right, item.show_as, unit).unwrap_or(false)
        });
        // The same answers in another order than the check builds them.
        // Not Ordered([a, b]), whose order is the answer.
        let turned = key.range.is_none()
            && matches!(verdict, Ok(false))
            && matches!(worked, Value::List(items) | Value::Tuple(items) if items.len() > 1)
            && worked.matches_answer(local, Some(ShowAs::Set), unit).unwrap_or(false);
        let note = match verdict {
            Ok(true) => continue,
            _ if lettered.is_some() => {
                let (letter, right) = lettered.unwrap_or_default();
                format!(
                    "The pack states {raw}{in_lang} but {name} gives {}. The value is the same. For the key to print the \
                     letter with it, {name} returns Equation(P(\"{}\"), value), with show_as = \"math\". For the number \
                     alone, state answer = \"{}\".",
                    key_text(worked, item.show_as, &right),
                    letter.replace('\\', "\\\\"),
                    right.trim()
                )
            }
            _ if turned => format!(
                "The pack states {raw}{in_lang} and {name} gives {}: the same answers in another order. The key prints what \
                 the pack states, so a list matches in the order {name} builds it. State them in that order. Where the order \
                 does not count, {name} returns AnyOrder([a, b]).",
                key_text(worked, item.show_as, local)
            ),
            Err(e) => {
                let writing = writing_hint(ctx, local, |plain| worked.matches_answer(plain, item.show_as, unit).unwrap_or(false));
                let decimal = decimal_hint(worked, item.show_as).unwrap_or_default();
                unit_error_note(name, worked, raw, item.show_as, unit, lang, ctx.langs.len() > 1, &in_lang, &e) + &decimal + &writing
            }
            Ok(false) => match worked {
                Value::Text(t) if math_engine_core::text::as_read(raw) == math_engine_core::text::as_read(t) => format!(
                    "The pack states {raw}{in_lang} but {name} gives {t}. They differ only in their capitals, which count \
                     in a name of one letter and inside a word: a is not A, and mL is not ML. State the answer the way {name} gives it."
                ),
                _ => {
                    let converted = converted_note(worked, unit, item.show_as);
                    let printed = if converted.is_some() || matches!(worked, Value::Quantity { .. }) {
                        shown(worked, item.show_as)
                    } else {
                        key_text(worked, item.show_as, local)
                    };
                    let value = printed.trim_end_matches('.');
                    let conversion = converted.unwrap_or_default();
                    if let Some(range) = &key.range {
                        let end = |n: &Rational| shown_like(&Value::Rational(n.clone()), item.show_as, local);
                        let ends = range.iter().map(|(lo, hi)| format!("{} to {}", end(lo), end(hi))).collect::<Vec<_>>().join(", ");
                        format!("The pack states about {raw}{in_lang}, and takes {ends}, but {name} gives {value}{conversion}. \
                                 State what {name} works out, rounded as the problem asks, or take answers further off with within.")
                    } else {
                        let rounding = rounding_hint(worked, local).or_else(|| decimal_hint(worked, item.show_as)).unwrap_or_default();
                        let writing = writing_hint(ctx, local, |plain| worked.matches_answer(plain, item.show_as, unit).unwrap_or(false));
                        // "143/2°" put together as text against a stated 71.5°: the same number, and text is compared as
                        // written. Not where the stated answer is a bare 1/2, which against a 6/12 may be a date.
                        let bare_fraction = local.trim().split_once('/').is_some_and(|(top, bottom)| {
                            [top, bottom].iter().all(|part| !part.trim().is_empty() && part.trim().bytes().all(|b| b.is_ascii_digit()))
                        });
                        let as_text = match worked {
                            Value::Text(t) if !bare_fraction => {
                                matches!((Rational::parse_written(t.trim()), Rational::parse_written(local.trim())), (Ok(a), Ok(b)) if a == b)
                            }
                            _ => false,
                        };
                        let as_text = if as_text {
                            format!(
                                " The value is the same, and {name} gives it as text, which is compared as it is written. \
                                 Return the number itself: the key writes it the way the pack states it."
                            )
                        } else {
                            String::new()
                        };
                        format!("The pack states {raw}{in_lang} but {name} gives {value}{conversion}.{rounding}{writing}{as_text}")
                    }
                }
            },
        };
        if !errors[before..].contains(&note) {
            errors.push(note);
        }
    }
    errors.len() == before
}

/// The given as one language reads it: a value given in each language is that language's, and a number written
/// the language's way, "2,5" where the decimal mark is a comma, is read as the number it is.
fn given_in(given: &JsonValue, lang: &str, ctx: &Ctx) -> JsonValue {
    let marks = marks_in(ctx.numbers, lang);
    fn walk(v: &JsonValue, lang: &str, langs: &[String], marks: Option<&math_engine_core::NumberMarks>) -> JsonValue {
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


const CHOICE_LETTERS: &str = "ABCDEFGH";

/// within = "5": the stated answer is about right, and an answer that near to it is taken. One number for every
/// number of a list, or one for each. What comes back is the least and the greatest answer taken, for each.
fn accepted_range(item: &Item, answer: &str, ctx: &Ctx) -> Result<Option<Vec<(Rational, Rational)>>, String> {
    let Some(within) = item.within else { return Ok(None) };
    let how = "within is how far from the stated answer an answer may be, a number above 0: within = \"0.5\", or one for \
               each number of a list, within = [\"0.5\", \"5\"].";
    let list: Vec<&JsonValue> = match within {
        JsonValue::Array(items) => items.iter().collect(),
        one => vec![one],
    };
    let mut near = Vec::new();
    let marks = marks_in(ctx.numbers, &ctx.langs[0]);
    for one in list {
        let text = match one {
            JsonValue::String(s) => marks.as_ref().map(|m| from_local(s, m)).unwrap_or_else(|| s.clone()),
            JsonValue::Number(n) => n.to_string(),
            _ => return Err(how.to_string()),
        };
        match Rational::parse(text.trim()) {
            Ok(v) if v > Rational::zero() => near.push(v),
            _ => return Err(how.to_string()),
        }
    }
    let items: Option<Vec<Rational>> = math_engine_core::value::answer_items(answer).iter().map(|one| Rational::parse_written(one).ok()).collect();
    let Some(items) = items.filter(|i| !i.is_empty()) else {
        return Err(format!("within goes with an answer that is a number or a list of numbers, and the answer is {}.", answer.trim()));
    };
    if near.len() != 1 && near.len() != items.len() {
        return Err(format!("within has {} numbers and the answer has {}. {how}", near.len(), items.len()));
    }
    Ok(Some(
        items
            .into_iter()
            .enumerate()
            .map(|(i, item)| {
                let by = near[if near.len() == 1 { 0 } else { i }].clone();
                (item.clone() - by.clone(), item + by)
            })
            .collect(),
    ))
}

/// Whether what a check worked out is in the range of answers taken, number by number,
/// converting quantities into `expected_unit` (and refusing incompatible units).
fn near_enough(
    range: &[(Rational, Rational)],
    worked: &Value,
    expected_unit: Option<&str>,
) -> Result<bool, MathError> {
    let items = match worked {
        Value::List(items) | Value::Tuple(items) => items.as_slice(),
        one => std::slice::from_ref(one),
    };
    if items.len() != range.len() {
        return Ok(false);
    }
    for (item, (low, high)) in items.iter().zip(range) {
        let converted;
        let amount = if matches!(item, Value::Quantity { .. }) {
            converted = item.in_unit(expected_unit)?;
            &converted
        } else {
            item
        };
        let fits = match amount {
            Value::Rational(q) => low <= q && q <= high,
            Value::Text(_) | Value::Bool(_) => false,
            _ => math_engine_core::approx::compare(amount, &Value::Rational(low.clone())).is_ok_and(|p| p.is_ge())
                && math_engine_core::approx::compare(amount, &Value::Rational(high.clone())).is_ok_and(|p| p.is_le()),
        };
        if !fits { return Ok(false); }
    }
    Ok(true)
}

/// A stated answer as a check that tests answers is handed it: a number, a list of numbers, or its text.
fn candidate(item: &Item, text: &str) -> Candidate {
    let value = if matches!(item.show_as, Some(ShowAs::Text | ShowAs::Math)) {
        Value::Text(text.trim().to_string())
    } else {
        let items: Option<Vec<Rational>> = math_engine_core::value::answer_items(text).iter().map(|one| Rational::parse_written(one).ok()).collect();
        match items {
            Some(mut list) if list.len() == 1 => Value::Rational(list.remove(0)),
            Some(list) if !list.is_empty() => Value::List(list.into_iter().map(Value::Rational).collect()),
            _ => Value::Text(text.trim().to_string()),
        }
    };
    Candidate { value, text: text.trim().to_string(), show_as: item.show_as }
}

/// Where answers vary, a check tests the answer it is handed and says whether it is right.
fn tested(code: &str, item: &Item, handed: Candidate, figure_reads: &mut BTreeSet<String>) -> Result<(bool, Kept, Vec<String>), String> {
    match run_testing(code, item.figure, item.given, handed) {
        Ok(out) => match out.value {
            Value::Bool(b) => {
                figure_reads.extend(out.figure_reads);
                Ok((b, out.kept, out.known))
            }
            _ => Err("Where answers vary (varies = true) a check tests the answer it is handed and returns true or false: \
                      answer > 1/3 && answer < 1/2."
                .to_string()),
        },
        Err(e) => Err(said_error(&e)),
    }
}

/// Where answers vary: each check takes the answer the pack states as an example, and refuses each one the pack lists
/// as wrong, so that it is seen to tell them apart. What check keeps comes back, with the facts it takes as known.
fn vary(name: &str, code: &str, item: &Item, answer: &str, errors: &mut Vec<String>, figure_reads: &mut BTreeSet<String>) -> Option<(Kept, Vec<String>)> {
    let looks = math_engine_dsl::pieces(code).iter().any(|p| matches!(p.word(), Some("answer" | "fits")));
    if !looks {
        errors.push(format!(
            "{name} does not look at the answer. Where answers vary (varies = true), {name} tests the answer it is handed \
             and returns true or false: answer > 1/3 && answer < 1/2."
        ));
        return None;
    }
    let wrong: Vec<String> = match item.wrong {
        Some(JsonValue::Array(items)) => items
            .iter()
            .map(|v| match v {
                JsonValue::String(s) => s.clone(),
                other => other.to_string(),
            })
            .collect(),
        _ => Vec::new(),
    };
    if wrong.is_empty() {
        errors.push(
            "Where answers vary (varies = true) the pack lists answers that are wrong, as wrong = [\"1/2\", \"1/4\"], and each \
             check has to refuse them: that shows it tells a right answer from a wrong one."
                .to_string(),
        );
        return None;
    }
    let kept = match tested(code, item, candidate(item, answer), figure_reads) {
        Err(e) => {
            errors.push(format!("{name} could not be used. {e}"));
            return None;
        }
        Ok((false, ..)) => {
            errors.push(format!("The pack states {} as a right answer, and {name} refuses it.", answer.trim()));
            return None;
        }
        Ok((true, kept, known)) => (kept, known),
    };
    for text in &wrong {
        match tested(code, item, candidate(item, text), figure_reads) {
            Err(e) => errors.push(format!("{name} could not be used on {text}, which the pack lists as wrong. {e}")),
            Ok((true, ..)) => errors.push(format!("{name} takes {text}, which the pack lists as wrong. It has to refuse every answer that is not right.")),
            Ok((false, ..)) => {}
        }
    }
    Some(kept)
}

/// Choices on a sheet with a grid: one choice for each thing the answer states, and no other choice that is right.
/// What comes back is the letters of the choices the answer is, where nothing is wrong with them.
fn choice_notes(
    item: &Item,
    choices: &[String],
    answer: &str,
    unit: Option<&str>,
    marks: Option<&NumberMarks>,
    worked: &Value,
    errors: &mut Vec<String>,
) -> Option<String> {
    let normalize = |s: &str| match marks {
        Some(m) if item.show_as != Some(ShowAs::Text) => from_local(s, m),
        _ => s.to_string(),
    };
    let as_read = |s: &str| math_engine_core::text::as_read(s);
    let sign_agrees = |choice: &str, one: &str| {
        match written_unit(choice) {
            Some(mark) => written_unit(one) == Some(mark),
            None => written_unit(one).is_none() || !choice.trim_end().ends_with('%'),
        }
    };
    let alike = |choice: &str, one: &str| -> bool {
        if !sign_agrees(choice, one) { return false; }
        if item.show_as != Some(ShowAs::Text) {
            let (a, b) = (normalize(choice.trim()), normalize(one.trim()));
            if let (Ok(a), Ok(b)) = (Rational::parse(a.trim()), Rational::parse(b.trim())) {
                return a == b;
            }
        }
        as_read(choice) == as_read(one)
    };
    let text = answer.trim();
    let items: Vec<String> = if choices.iter().any(|c| alike(c, text)) {
        vec![text.to_string()]
    } else {
        math_engine_core::value::answer_items(text)
    };
    let places = |fits: &dyn Fn(&str) -> bool| -> Vec<usize> { choices.iter().enumerate().filter(|(_, c)| fits(c)).map(|(i, _)| i).collect() };
    let found: Vec<Vec<usize>> = items
        .iter()
        .map(|one| {
            let written = places(&|c| as_read(c) == as_read(one));
            if written.is_empty() { places(&|c| alike(c, one)) } else { written }
        })
        .collect();
    let named = |at: usize| format!("{} ({})", CHOICE_LETTERS.chars().nth(at).unwrap_or('?'), choices[at]);
    let before = errors.len();
    for (at, places) in found.iter().enumerate() {
        if places.is_empty() {
            errors.push(format!(
                "None of the choices is the answer, {}. One of them is the answer as the pack states it, and the key prints its letter.",
                items[at]
            ));
        } else if places.len() > 1 {
            errors.push(format!(
                "Choices {} are both the answer, {}, so a student who circles either is right. Change one of them.",
                places.iter().map(|p| named(*p)).collect::<Vec<_>>().join(" and "),
                items[at]
            ));
        }
    }
    if errors.len() != before {
        return None;
    }
    let right: Vec<usize> = found.iter().map(|f| f[0]).collect();
    if let Some((i, _)) = right.iter().enumerate().find(|(i, at)| right[..*i].contains(at)) {
        errors.push(format!("The answer states choice {} twice.", named(right[i])));
        return None;
    }
    let worked_items: Vec<&Value> = match worked {
        Value::List(items) | Value::Tuple(items) | Value::Set(items) => items.iter().collect(),
        one => vec![one],
    };
    for (at, choice) in choices.iter().enumerate() {
        if right.contains(&at) {
            continue;
        }
        let local_choice = normalize(choice);
        let matches_worked = if items.len() == 1 && sign_agrees(choice, &items[0]) {
            worked.matches_answer(&local_choice, item.show_as, unit).unwrap_or(false)
        } else {
            worked_items.iter().zip(&items).any(|(one, key)| {
                sign_agrees(choice, key) && one.matches_answer(&local_choice, item.show_as, unit).unwrap_or(false)
            })
        };
        if items.iter().any(|one| alike(choice, one)) || matches_worked {
            errors.push(format!(
                "Choice {} is the answer too, written another way, so a student who circles it is right and the key says otherwise. Change it.",
                named(at)
            ));
        }
    }
    (errors.len() == before).then(|| right.iter().map(|at| CHOICE_LETTERS.chars().nth(*at).unwrap_or('?').to_string()).collect::<Vec<_>>().join(", "))
}

/// The choices as one language gives them: one list for every language, or a list in each.
fn choices_in(choices: Option<&JsonValue>, lang: &str) -> Vec<String> {
    let text = |v: &JsonValue| match v {
        JsonValue::String(s) => s.clone(),
        other => other.to_string(),
    };
    match choices {
        Some(JsonValue::Array(items)) => items.iter().map(text).collect(),
        Some(JsonValue::Object(by)) => match by.get(lang).or_else(|| by.values().next()) {
            Some(JsonValue::Array(items)) => items.iter().map(text).collect(),
            _ => Vec::new(),
        },
        _ => Vec::new(),
    }
}

/// Check the writing before reducing the fraction. A denominator is part of the task.
fn response_matches(item: &Item, answer: &str) -> bool {
    let Some(rule) = item.response else { return true };
    let text = answer.trim().trim_start_matches(['-', '−']);
    match rule {
        Response::Isolated { variable } => item.show_as == Some(ShowAs::Math) && item.within.is_none()
            && variable.is_ascii_alphabetic() && math_engine_core::linear::isolated(answer, *variable),
        Response::Set {} => {
            // A bare number inherits the unit. Only two distinct explicit marks disambiguate equal magnitudes.
            let values = answer_items(answer);
            let mut members = BTreeMap::<_, HashSet<_>>::new();
            item.within.is_none() && values.iter().all(|a| {
                let id = Rational::parse(a).map(|r| r.to_string()).unwrap_or_else(|_| math_engine_core::text::as_read(a));
                let marks = members.entry(id).or_default();
                let mark = written_unit(a);
                (marks.is_empty() || (mark.is_some() && !marks.contains(&None))) && marks.insert(mark)
            })
        }
        Response::List {} => true,
        Response::Expanded {} | Response::Factored {} => {
            matches!(item.show_as, Some(ShowAs::Math)) && item.within.is_none()
        }
        Response::Scientific { figures } => {
            let Some((coefficient, _)) = text.split_once(['×','·','*','x','X','\\']) else {return false};
            let c = coefficient.trim_end();
            let (front, rest) = c.split_once('.').unwrap_or((c, ""));
            matches!(item.show_as, None | Some(ShowAs::Scientific)) && Rational::parse(answer).is_ok()
                && front.len() == 1 && matches!(front.as_bytes()[0],b'1'..=b'9') && !c.ends_with('.')
                && rest.bytes().all(|b|b.is_ascii_digit()) && text.contains('^')
                && figures.is_none_or(|n| (1..=20).contains(&n) && n as usize == 1 + rest.len())
        }
        Response::Mixed {} => {
            let normalized;
            let mixed_text = if text.contains(r"\frac") || text.contains(r"\dfrac") || text.contains(r"\tfrac") {
                let body = text
                    .replace(r"\dfrac", r"\frac")
                    .replace(r"\tfrac", r"\frac");
                if let Some((w, rest)) = body.split_once(r"\frac") {
                    let r = rest.trim();
                    if let Some((a, b)) = r
                        .strip_prefix('{')
                        .and_then(|s| s.split_once('}'))
                        .and_then(|(num, tail)| {
                            tail.trim()
                                .strip_prefix('{')
                                .and_then(|s| s.strip_suffix('}'))
                                .map(|den| (num.trim(), den.trim()))
                        })
                    {
                        normalized = format!("{} {}/{}", w.trim(), a, b);
                        normalized.as_str()
                    } else {
                        return false;
                    }
                } else {
                    return false;
                }
            } else {
                text
            };
            let Some((whole, fraction)) = mixed_text.split_once(' ') else { return false };
            let Some((top, bottom)) = fraction.split_once('/') else { return false };
            matches!(item.show_as, None | Some(ShowAs::Mixed))
                && [whole, top, bottom].iter().all(|s| s.bytes().all(|c| c.is_ascii_digit()) && !s.trim_start_matches('0').is_empty())
                && Rational::parse(mixed_text).is_ok()
                && Rational::parse(fraction).is_ok_and(|part| part < Rational::one())
        }
        Response::Decimal {} => {
            matches!(item.show_as, None | Some(ShowAs::Decimal)) && Rational::parse(answer).is_ok()
                && text.split_once('.').is_some_and(|(_, digits)| !digits.is_empty() && digits.bytes().all(|c| c.is_ascii_digit()))
                && math_engine_core::rational::written_unit(answer).is_none()
        }
        Response::Money {} => {
            matches!(item.show_as, None | Some(ShowAs::Money))
                && item.within.is_none()
                && Rational::parse(answer).is_ok()
                && written_unit(answer).is_some_and(|mark| mark != "°")
        }
        Response::Fraction { denominator, simplified } => {
            let Some((top, bottom)) = text.split_once('/') else { return false };
            let Ok(value) = Rational::parse(answer) else { return false };
            if !matches!(item.show_as, None | Some(ShowAs::Fraction)) ||
                ![top, bottom].iter().all(|s| !s.is_empty() && s.bytes().all(|c| c.is_ascii_digit())) {
                return false;
            }
            match denominator {
                Some(n) => (1..=9_007_199_254_740_991).contains(n) && *simplified != Some(true)
                    && bottom.parse::<u64>() == Ok(*n),
                None => *simplified != Some(true) || bottom.trim_start_matches('0') == value.denom().to_string(),
            }
        }
    }
}

/// Each check runs with the letters the pack and the item say are above zero.
fn check_item(item: &Item, ctx: &Ctx) -> ItemCheckResult {
    // An answer given in each language is worked out in each, with that language and its givens.
    if ctx.only.is_none() && ctx.langs.len() > 1 && matches!(item.answer, AnswerValue::PerLang(_)) {
        return each_language(item, ctx);
    }
    let mut letters = ctx.letters.clone();
    letters.extend(positive_letters(item.letters));
    // A proved check that fails anywhere in the item refuses the item: nothing it worked out is reported.
    match math_engine_core::certify::scope(|| math_engine_core::assume::with_positive(letters, || check_item_in(item, ctx))) {
        Ok((result, _)) => result,
        Err(refused) => failed(&item.id, &refused.to_string()),
    }
}

/// A problem whose answer is given in each language, and worked out in each: its check is handed `language` and the
/// givens of that language, and what it gives there is held to what the pack states there. A note that holds in
/// every language is said once, and one that holds in one says where.
fn each_language(item: &Item, ctx: &Ctx) -> ItemCheckResult {
    let chosen = std::cell::RefCell::new(Vec::new());
    let each: Vec<(String, ItemCheckResult)> = ctx
        .langs
        .iter()
        .map(|lang| {
            let one = Ctx {
                langs: ctx.langs.clone(),
                numbers: ctx.numbers,
                number_words: ctx.number_words,
                young: ctx.young,
                letters: ctx.letters.clone(),
                only: Some(lang.clone()),
                chose: Some(&chosen),
            };
            (lang.clone(), math_engine_dsl::in_language(lang, || check_item(item, &one)))
        })
        .collect();
    let mut out = each[0].1.clone();
    out.ok = each.iter().all(|(_, r)| r.ok);
    for field in [0, 1] {
        let lines = |r: &ItemCheckResult| -> Vec<String> { if field == 0 { r.errors.clone() } else { r.doubts.clone() } };
        let mut merged: Vec<String> = Vec::new();
        for (lang, result) in &each {
            for line in lines(result) {
                let everywhere = each.iter().all(|(_, other)| lines(other).contains(&line));
                let said = if everywhere { line } else { format!("In {lang}: {line}") };
                if !merged.contains(&said) {
                    merged.push(said);
                }
            }
        }
        if field == 0 { out.errors = merged } else { out.doubts = merged }
    }
    // Where the answer is given in each language, the key prints one letter for both.
    let chosen = chosen.into_inner();
    if out.errors.is_empty() && chosen.iter().any(|(_, letters)| *letters != chosen[0].1) {
        out.ok = false;
        out.errors.push(format!(
            "The answer is choice {}. Give the choices in the same order in each language, so one letter is the answer in both.",
            chosen.iter().map(|(lang, letters)| format!("{letters} in {lang}")).collect::<Vec<_>>().join(" and ")
        ));
    }
    // What a trap gives, in each language where it gives another word in each: Thursday and jueves.
    for (at, first) in each[0].1.traps.clone().into_iter().enumerate() {
        let said: Vec<(&String, Option<&JsonValue>)> = each.iter().map(|(lang, r)| (lang, r.traps.get(at))).collect();
        if said.iter().any(|(_, one)| *one != Some(&first)) && said.iter().all(|(_, one)| one.is_some()) {
            out.traps[at] = JsonValue::Object(said.into_iter().map(|(lang, one)| (lang.clone(), one.cloned().unwrap_or_default())).collect());
        }
    }
    for (_, result) in &each[1..] {
        out.figure_reads.extend(result.figure_reads.iter().cloned());
        for fact in &result.known {
            if !out.known.contains(fact) {
                out.known.push(fact.clone());
            }
        }
    }
    out
}

/// A checked number line for a single real half-line. The diagram's
/// endpoint is read as a rational even when it is a quoted fraction.
fn check_ray(raw: &JsonValue, given: Option<&JsonValue>, value: &Value) -> bool {
    let Some(figure) = raw.get("key_figure").filter(|f| f.get("line").is_some()) else { return true };
    let figure = &math_engine_dsl::given_in_picture(figure, given);
    let Some(shade) = figure.get("shade") else { return true };
    let Value::Region(region) = value else { return true };
    let Some((bound, direction, closed)) = region.rational_ray() else { return true };
    let Some([piece]) = shade.as_array().map(Vec::as_slice) else { return false };
    let Some(row) = piece.as_array() else { return false };
    if !(2..=3).contains(&row.len()) || row[1] != direction { return false; }
    let edge = if closed { "closed" } else { "open" };
    if !row.get(2).map_or(closed, |v| v == edge) { return false; }
    let endpoint = match &row[0] {
        JsonValue::String(s) => s.clone(),
        JsonValue::Number(n) => n.to_string(),
        _ => return false,
    };
    endpoint.len() <= 512 && Rational::parse_written(&endpoint).as_ref() == Ok(bound)
}

fn check_item_in(item: &Item, ctx: &Ctx) -> ItemCheckResult {
    let read_given = item.given.map(|g| given_in(g, ctx.held()[0], ctx));
    let item = &Item { given: read_given.as_ref(), ..item.clone() };
    let mut errors: Vec<String> = Vec::new();
    let mut doubts: Vec<String> = Vec::new();
    let primary = ctx.held()[0].as_str();
    let languages = if let Some(one) = &ctx.only {
        std::slice::from_ref(one)
    } else if matches!(item.answer, AnswerValue::PerLang(_)) {
        &ctx.langs[..]
    } else {
        &ctx.langs[..1]
    };
    let keys = match languages.iter().map(|lang| read_key(item, ctx, lang)).collect::<Result<Vec<_>, _>>() {
        Ok(keys) => keys,
        Err(note) => return ItemCheckResult { id: item.id.clone(), errors: vec![note], ..Default::default() },
    };
    let AnswerKey { raw: answer, plain: local, range } = &keys[0];
    if let Some(task) = item.math {
        let accepts = matches!((task, item.response),
            (_, None) | (Statement::Solve { .. }, Some(Response::Set {}))
            | (Statement::Evaluate { .. }, Some(Response::Decimal {} | Response::Mixed {} | Response::Scientific { .. } | Response::Fraction { .. }))
        );
        if !accepts || item.within.is_some() {
            errors.push("Check math. Give an exact number for evaluate or a set of solutions for solve.".into());
        } else {
            match task.result(item.given) {
                Err(e) => errors.push(format!("Check math. {e}.")),
                Ok(value) if !value.matches_answer(local, item.show_as, None).unwrap_or(false) => {
                    errors.push("Check math. The key must give the exact value or all real solutions in the original domain.".into());
                }
                Ok(_) => {}
            }
        }
    }
    if !keys.iter().all(|key| response_matches(item, &key.plain)) {
        errors.push("Write the key in the requested response form. A set takes exact answers.".into());
    }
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
    if let (Some(form @ (ShowAs::Percent | ShowAs::Money)), Some(value)) = (item.show_as, stated_value(answer)) {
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
            if let (Ok((a, sa)), Ok((b, sb))) = (Unit::parse_scaled(first), Unit::parse_scaled(unit)) {
                let same = a
                    .conversion_to(&b, "unit")
                    .and_then(|k| (k * sa).checked_div(&sb))
                    .is_ok_and(|k| k == Rational::from_i64(1));
                if !same {
                    doubts.push(format!(
                        "The unit is \"{first}\" in {first_lang} and \"{unit}\" in {lang}: two units. Each language gives \
                         the answer in the same one."
                    ));
                }
            }
        }
    }

    // Where answers vary, each check tests the answer it is handed: it is run on the stated answer and on each wrong
    // one, and not compared with anything.
    // The checkers named are the ones check itself passed: a second way, a trap and the key's writing run outside.
    let mut figure_reads = BTreeSet::new();
    let ran = math_engine_core::certify::scope(|| {
        if item.varies {
            let (kept, known) = vary("check", item.check, item, answer, &mut errors, &mut figure_reads).unwrap_or_default();
            parse(item.check).ok().map(|program| Ran { program, value: None, kept, known })
        } else {
            let ran = run_code("check", item.check, item, false, &told, &mut errors, &mut figure_reads);
            // A given written 2,5 is text, which a check cannot work with: where it is a number in the pack's writing,
            // say so.
            if ran.as_ref().is_some_and(|r| r.value.is_none()) {
                for (field, text) in item.given.and_then(JsonValue::as_object).into_iter().flatten().filter_map(|(k, v)| Some((k, v.as_str()?))) {
                    let hint = writing_hint(ctx, text, |plain| Rational::parse(plain).is_ok());
                    if !hint.is_empty() {
                        errors.push(format!("given.{field} is {text}, which check cannot read as a number.{hint}"));
                        break;
                    }
                }
            }
            ran
        }
    });
    let (check, certified) = match ran {
        Ok(found) => found,
        Err(refused) => {
            errors.push(format!("check {refused}"));
            (None, Vec::new())
        }
    };
    let mut computed = None;
    let mut known: Vec<String> = check.as_ref().map(|c| c.known.clone()).unwrap_or_default();
    let mut kept = check.as_ref().map(|c| c.kept.clone()).unwrap_or_default();
    let mut check_ok = false;
    if let Some(Ran { value: Some(worked), kept: k, .. }) = &check {
        if !check_ray(&item.raw, item.given, worked) {
            errors.push("The number-line answer must match the exact bound, direction and open or closed endpoint.".into());
        }
        computed = Some(shown(worked, item.show_as));
        kept = k.clone();
        check_ok = compare("check", worked, item, ctx, &keys, &mut errors);
        if check_ok && range.is_none() {
            if worked.is_math() && item.show_as != Some(ShowAs::Math) {
                errors.push(format!(
                    "The answer {} is math, with a letter, a root or π in it. Add show_as = \"math\", so the key typesets it.",
                    worked.format_latex(None).unwrap_or_else(|_| worked.to_string())
                ));
            } else if !matches!(item.show_as, Some(ShowAs::Math | ShowAs::Text)) && prints_its_code(local, as_written(worked)) {
                errors.push(format!(
                    "The answer {} is written in LaTeX. Add show_as = \"math\", so the key typesets it.",
                    answer.trim()
                ));
            } else if let (Value::Rational(_) | Value::Quantity { .. }, Some(lowest)) = (worked, not_lowest(local, item.show_as)) {
                if !matches!(item.response, Some(Response::Fraction { denominator: Some(_), .. })) {
                    errors.push(format!(
                        "The pack states {}, which is not in lowest terms, and check gives the number {lowest}: a number says \
                         nothing of how it is written. {BUILT} Where it is not, state {lowest}.",
                        answer.trim()
                    ));
                }
            } else if let (Value::Text(text), None | Some(ShowAs::Integer | ShowAs::Fraction | ShowAs::Decimal), Some(prints)) =
                (worked, item.show_as, printed_as_number(local))
            {
                // Text that reads as a number is printed by the key as that number: a date or a numeral in another base
                // would not come out as written.
                errors.push(format!(
                    "check gives the text \"{}\", and the key prints an answer that reads as a number as that number: {prints}. \
                     If the answer is text, such as a date or a numeral in another base, add show_as = \"text\" and the key \
                     prints it as it is written. If it is a number, return it as one: given.a / given.b, or rounded(value, 0.01) \
                     for a decimal.",
                    text.trim()
                ));
            } else if let Value::List(items) | Value::Tuple(items) | Value::Set(items) = worked {
                if list_not_lowest(local, items, item.show_as) {
                    errors.push(format!(
                        "The pack states {}, with a fraction that is not in lowest terms, and check gives numbers: a number \
                         says nothing of how it is written. {BUILT} Where it is not, state each fraction in lowest terms.",
                        answer.trim()
                    ));
                }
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
        let cross = if item.varies {
            let (kept, known) = vary("cross_check", cross_src, item, answer, &mut errors, &mut figure_reads).unwrap_or_default();
            parse(cross_src).ok().map(|program| Ran { program, value: None, kept, known })
        } else {
            run_code("cross_check", cross_src, item, false, &told, &mut errors, &mut figure_reads)
        };
        if let Some(cross) = cross {
            for fact in &cross.known {
                if !known.contains(fact) {
                    known.push(fact.clone());
                }
            }
            if let Some(worked) = &cross.value {
                compare("cross_check", worked, item, ctx, &keys, &mut errors);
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
    let mut trap_numbers: Vec<JsonValue> = Vec::new();
    let mut trap_names: Vec<&str> = Vec::new();
    let before = errors.len();
    let worked_value = check.as_ref().and_then(|c| c.value.as_ref());
    for (name, code) in &item.traps {
        let Some(ran) = run_code(name, code, item, true, &told, &mut errors, &mut BTreeSet::new()) else { continue };
        programs.push((name.clone(), ran.program));
        let Some(wrong) = ran.value else { continue };
        let unit = unit_in(item, primary);
        let target_unit = unit.map(str::to_string).or_else(|| worked_unit_str(worked_value));
        let the = if name == "trap" { "The trap".to_string() } else { format!("Trap{}", &name[4..]) };
        if item.varies {
            // Whether the key takes it as right is what check says of it.
            let text = shown_like(&wrong, item.show_as, answer);
            let handed = Candidate { value: wrong.clone(), text: text.clone(), show_as: item.show_as };
            if matches!(tested(item.check, item, handed, &mut BTreeSet::new()), Ok((true, ..))) {
                errors.push(format!("{the} gives {text}, and check takes that as a right answer, so this problem cannot show the gap."));
                continue;
            }
        } else if let Some(range) = range {
            if near_enough(range, &wrong, target_unit.as_deref()).unwrap_or(false) {
                let converted = converted_note(&wrong, target_unit.as_deref(), item.show_as).unwrap_or_default();
                errors.push(format!(
                    "{the} gives {}{converted}, which is as near the stated answer as within allows, so the key would take it. Change \
                     the numbers so the gap leads further off.",
                    shown_like(&wrong, item.show_as, answer)
                ));
                continue;
            }
        } else {
            let matches_right = wrong.matches_answer(local, item.show_as, target_unit.as_deref()).unwrap_or(false)
                || (check_ok && worked_value.is_some_and(|w| math_engine_dsl::eval::values_equal(&wrong, w).unwrap_or(false)));
            // A list in any order matches however it is turned, so a trap that only puts it in another order is taken
            // for the answer.
            let turned = match &wrong {
                Value::Structured(s) => match &**s {
                    math_engine_core::Structured::Sequence { ordered: false, items } if items.len() > 1 => {
                        !Value::List(items.clone()).matches_answer(local, item.show_as, target_unit.as_deref()).unwrap_or(false)
                    }
                    _ => false,
                },
                _ => false,
            };
            if matches_right && turned {
                errors.push(format!(
                    "{the} gives the same list as the answer in another order, {}, and it is a list whose order does not \
                     count. Where the order is the answer, check and {name} each return a plain list, [a, b], which matches \
                     in its own order only.",
                    key_text(&wrong, item.show_as, answer)
                ));
                continue;
            }
            if matches_right {
                let converted = converted_note(&wrong, target_unit.as_deref(), item.show_as).unwrap_or_default();
                errors.push(format!(
                    "{the} gives the right answer, {}{converted}, so this problem cannot show the gap. Change the numbers so the gap \
                     leads somewhere else.",
                    shown_like(&wrong, item.show_as, answer)
                ));
                continue;
            }
        }
        // One mistake leads to one answer. A plain trap that gives a list of answers of the kind the one answer is, as
        // 2/7, 1/6 where the answer is 7/12, is several mistakes, and which gives which is not said: each gets a table of
        // its own, and the key prints each. A list where the answer is a word or a list is one wrong answer.
        let one_answer = worked_value.filter(|w| !matches!(w, Value::List(_) | Value::Set(_) | Value::Tuple(_)));
        if let (Some(JsonValue::String(_)), Value::List(items) | Value::Set(items), Some(w)) = (item.raw.get("trap"), &wrong, one_answer) {
            if items.len() > 1 && items.iter().all(|one| one.type_name() == w.type_name()) {
                let right = items.iter().any(|one| {
                    one.matches_answer(local, item.show_as, target_unit.as_deref()).unwrap_or(false)
                        || math_engine_dsl::eval::values_equal(one, w).unwrap_or(false)
                });
                errors.push(format!(
                    "trap gives {} answers, {}, where the answer is one{}. One mistake leads to one answer. For several known \
                     mistakes, give each a table of its own: [[problem.trap]] with gives, the code for what that mistake leads \
                     to, and mistake, the words for it in each language. Where one mistake does lead to them all, as keeping a \
                     root that should have been thrown out does, write it as one such table.",
                    items.len(),
                    shown_like(&wrong, item.show_as, answer),
                    if right { ", and one of them is the right answer" } else { "" }
                ));
                continue;
            }
        }
        trap_outputs.push(key_text(&wrong, item.show_as, answer));
        trap_numbers.push(plain_number(&wrong));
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
        picture: PictureReads { template: item.figure_template, paths: &figure_reads },
        told: &told,
        told_without_figure: &no_figure,
        example: item.example,
        part: item.part,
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

    // Choices on a sheet with a grid: the key prints the letter of the one that is the answer, in each language.
    if errors.is_empty() && !ctx.young && item.choices.is_some() {
        if let Some(worked) = worked {
            let mut chosen: Vec<(String, String)> = Vec::new();
            for lang in ctx.held() {
                let choices = choices_in(item.choices, lang);
                if choices.is_empty() {
                    continue;
                }
                let stated = answer_in(item, lang).unwrap_or_default();
                let unit = unit_in(item, lang);
                let marks = marks_in(ctx.numbers, if keys.len() > 1 { lang } else { primary });
                let mut notes = Vec::new();
                if let Some(letters) = choice_notes(item, &choices, &stated, unit, marks.as_ref(), worked, &mut notes) {
                    if let Some(chose) = ctx.chose {
                        chose.borrow_mut().push((lang.clone(), letters.clone()));
                    }
                    chosen.push((lang.clone(), letters));
                }
                for note in notes {
                    let note = if ctx.langs.len() > 1 && matches!(item.choices, Some(JsonValue::Object(_))) { format!("In {lang}: {note}") } else { note };
                    if !errors.contains(&note) {
                        errors.push(note);
                    }
                }
            }
            // Where the answer is given in each language, the key prints one letter for both.
            if errors.is_empty() && matches!(item.answer, AnswerValue::PerLang(_)) && chosen.iter().any(|(_, letters)| *letters != chosen[0].1) {
                errors.push(format!(
                    "The answer is choice {}. Give the choices in the same order in each language, so one letter is the answer in both.",
                    chosen.iter().map(|(lang, letters)| format!("{letters} in {lang}")).collect::<Vec<_>>().join(" and ")
                ));
            }
        }
    }

    ItemCheckResult {
        id: item.id.clone(),
        ok: errors.is_empty(),
        computed,
        kept,
        figure_reads,
        traps: trap_outputs.into_iter().map(JsonValue::String).collect(),
        trap_numbers: if trap_numbers.iter().all(JsonValue::is_null) { Vec::new() } else { trap_numbers },
        known,
        doubts,
        errors,
        worked: worked.cloned(),
        certified,
        ..Default::default()
    }
}
