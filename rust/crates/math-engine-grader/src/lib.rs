#![forbid(unsafe_code)]

//! Unified typed mathematical grader for Teacher Kit.
//!
//! Sole production authority for grading typed student answers, exact equivalence,
//! domain-aware symbolic comparison, and requested answer forms across native CLI,
//! Node verification, and opt-in offline browser answer-box pages.

pub mod algebra;
pub mod numbers;
pub mod structured;
pub mod types;
pub mod units;

use math_engine_core::assume;
use math_engine_core::certify;
use math_engine_core::text::{as_read, capitals_agree, same_math};
use math_engine_core::{Rational, Value};
use serde_json::Value as JsonValue;

use crate::algebra::{
    algebra_equiv, check_algebra_form, complex_product_equiv, formula_fits, grade_equation_form,
    parse_exact_rational, replace_standalone_pi, same_printed_number, split_relation,
};
use crate::numbers::{
    either_sign, empty_answer, has_currency_degree_or_percent, has_currency_or_degree,
    items_stated, localize_numeric_tokens, marks_in, numeric_set_fits, parse_quotient_remainder,
    parse_within_ranges, rational_to_f64, read_endpoint_rational, required_form,
    same_fraction_sum, set_contents, to_plain, written_number, NumForm,
};
use crate::structured::{
    assigned_point_tuple, choices_of, chosen_letters, isolated_relation, linear_grade,
    match_limit_answer, match_region, match_typed_object, point_tuple_dims, structured_fits,
};
pub use crate::types::{
    ClockData, CoordData, EndpointRequest, EndpointResponse, GradeOptions, GradeProblem,
    GradeRequest, GradeResponse, GradeResult, MathTask, ResponseRule,
};
use crate::units::{sign_of_unit, strip_matching_unit_for_answer, unit_in, unit_variants_in};

/// Extract the active language's string representation of `problem.answer`.
fn answer_string(raw: &JsonValue, lang: &str, source: &str) -> Option<String> {
    match raw {
        JsonValue::String(s) => Some(s.clone()),
        JsonValue::Number(n) => Some(n.to_string()),
        JsonValue::Bool(b) => Some(if *b { "true" } else { "false" }.to_string()),
        JsonValue::Object(map) => map
            .get(source)
            .or_else(|| map.get(lang))
            .or_else(|| map.get("en"))
            .or_else(|| map.values().next())
            .and_then(|v| answer_string(v, lang, source)),
        _ => None,
    }
}

fn typed_string(raw: &JsonValue) -> String {
    match raw {
        JsonValue::String(s) => s.clone(),
        JsonValue::Number(n) => n.to_string(),
        JsonValue::Bool(b) => if *b { "true" } else { "false" }.to_string(),
        _ => String::new(),
    }
}


/// Numeric equality, held to the proved fraction checker: the plain comparison and the
/// proved check must agree before the grade is returned.
fn same_value(a: &Rational, b: &Rational) -> bool {
    let same = a == b;
    let checked = math_engine_core::school::fraction::check_same(&a.to_ratio(), &b.to_ratio());
    math_engine_core::certified!(
        checked == same,
        "grader equality failed proved check"
    );
    same
}

/// Inclusive range membership, held to the proved ordering checker.
fn within_range(val: &Rational, low: &Rational, high: &Rational) -> bool {
    let inside = val >= low && val <= high;
    let checked = math_engine_core::school::order::check_order(
        &val.to_ratio(),
        &low.to_ratio(),
        math_engine_core::school::order::CmpOp::Ge,
    ) && math_engine_core::school::order::check_order(
        &val.to_ratio(),
        &high.to_ratio(),
        math_engine_core::school::order::CmpOp::Le,
    );
    math_engine_core::certified!(
        checked == inside,
        "grader range check failed proved check"
    );
    inside
}

fn form_of(problem: &GradeProblem, answer: &str) -> String {
    let read_form = written_number(answer).map(|w| match w.form {
        NumForm::Integer => "integer",
        NumForm::Fraction => "fraction",
        NumForm::Mixed => "mixed",
        NumForm::Decimal => "decimal",
        NumForm::Money => "money",
        NumForm::Percent => "percent",
        NumForm::Scientific => "scientific",
        NumForm::Repeating => "repeating",
    });
    match problem.show_as.as_deref() {
        None => read_form.unwrap_or("").to_string(),
        Some("math") if matches!(read_form, Some("scientific" | "repeating")) => {
            read_form.unwrap().to_string()
        }
        Some(said) => said.to_string(),
    }
}

const TENS: &[&str] = &["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const COUNTS: &[&str] = &[
    "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen",
    "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty",
];
const PARTS: &[&str] = &[
    "half", "halves", "third", "thirds", "fourth", "fourths", "fifth", "fifths", "sixth", "sixths", "seventh",
    "sevenths", "eighth", "eighths", "ninth", "ninths", "tenth", "tenths", "eleventh", "elevenths", "twelfth",
    "twelfths",
];

/// Text with room for a hyphen that is only spelling: seventy-five inside a number said in words, nine-eighths where
/// it is the whole answer, and x-axis. Every other hyphen stays, since it can carry the value: three
/// hundred-thousandths is not three hundred thousandths, and twenty one-fifths is not twenty-one fifths.
fn hyphens_as_room(text: &str) -> String {
    let read = as_read(text);
    let words: Vec<&str> = read.split(' ').collect();
    let whole = words.len() == 1;
    let open = |word: &str| match word.split_once('-') {
        Some((tens, one)) if TENS.contains(&tens) && COUNTS[..9].contains(&one) => format!("{tens} {one}"),
        Some((count, part)) if whole && COUNTS.contains(&count) && PARTS.contains(&part) => format!("{count} {part}"),
        Some((letter, "axis")) if letter.len() == 1 => format!("{letter} axis"),
        _ => word.to_string(),
    };
    words.into_iter().map(open).collect::<Vec<_>>().join(" ")
}

fn same_one(part: &str, item: &str, form: &str) -> bool {
    if as_read(part) == as_read(item) && capitals_agree(part, item) {
        return true;
    }
    if form != "math" {
        return hyphens_as_room(part) == hyphens_as_room(item) && capitals_agree(part, item);
    }
    if same_math(part, item) {
        return true;
    }
    // Expand tightly-attached Unicode superscripts (leaving "π ²" rejected!) and √n -> \sqrt{n}.
    let prep = |s: &str| -> String {
        let exp = crate::numbers::expand_superscripts(s);
        let mut out = String::with_capacity(exp.len());
        let chars: Vec<char> = exp.chars().collect();
        let mut i = 0;
        while i < chars.len() {
            if chars[i] == '√' && i + 1 < chars.len() && chars[i + 1].is_ascii_alphanumeric() {
                out.push_str("\\sqrt{");
                i += 1;
                while i < chars.len() && chars[i].is_ascii_digit() {
                    out.push(chars[i]);
                    i += 1;
                }
                if out.ends_with('{') && i < chars.len() {
                    out.push(chars[i]);
                    i += 1;
                }
                out.push('}');
            } else {
                out.push(chars[i]);
                i += 1;
            }
        }
        out
    };
    same_math(&prep(part), &prep(item))
}

fn match_tuple_item(part: &str, item: &str, form: &str) -> Option<bool> {
    let unwrap = |s: &str| -> Option<Vec<String>> {
        let t = s
            .trim()
            .replace("\\left", "")
            .replace("\\right", "");
        let inner = t.trim().strip_prefix('(')?.strip_suffix(')')?;
        if inner.contains('(') || inner.contains(')') {
            return None;
        }
        let parts = crate::numbers::split_top(inner, false);
        (parts.len() >= 2).then_some(parts)
    };
    let want = unwrap(item)?;
    let Some(got) = unwrap(part) else {
        return Some(false);
    };
    if want.len() != got.len() {
        return Some(false);
    }
    Some(want.iter().zip(got.iter()).all(|(w, g)| {
        if let (Some(wn), Some(gn)) = (written_number(w), written_number(g)) {
            wn.sign == gn.sign && wn.value == gn.value
        } else {
            same_one(g, w, form) || same_printed_number(g, w, None, false)
        }
    }))
}

/// The prompt with each `{given.a}` as its value in brackets, so the name of a given is never read as a letter the
/// problem asks for. One with no value here is `#`, which no equation can be read with.
fn prompt_text_of(problem: &GradeProblem, lang: &str) -> Option<String> {
    let raw = raw_prompt_of(problem, lang)?;
    let mut out = String::with_capacity(raw.len());
    let mut rest = raw.as_str();
    while let Some(at) = ["{given.", "{kept."].iter().filter_map(|mark| rest.find(mark)).min() {
        out.push_str(&rest[..at]);
        let Some(end) = rest[at..].find('}') else {
            break;
        };
        let name = rest[at + 1..at + end].trim_start_matches("given.");
        let value = problem.given.as_ref().and_then(|g| g.get(name)).map_or("#", String::as_str);
        out.push_str(&format!("({value})"));
        rest = &rest[at + end + 1..];
    }
    out.push_str(rest);
    Some(out)
}

fn raw_prompt_of(problem: &GradeProblem, lang: &str) -> Option<String> {
    match problem.text.as_ref()? {
        JsonValue::String(s) => Some(s.clone()),
        JsonValue::Object(map) => {
            let v = map.get(lang).or_else(|| map.values().next())?;
            match v {
                JsonValue::String(s) => Some(s.clone()),
                JsonValue::Array(items) => {
                    let parts: Vec<&str> = items.iter().filter_map(JsonValue::as_str).collect();
                    (!parts.is_empty()).then(|| parts.join(" "))
                }
                _ => None,
            }
        }
        _ => None,
    }
}

fn asked_variable_in_prompt(prompt: &str) -> Option<char> {
    // Strip \( and \) delimiters before matching explicit variable questions/namings.
    let clean = prompt.replace(r"\(", " ").replace(r"\)", " ");
    let lower = clean.to_lowercase();
    let is_delim = |c: Option<char>, tail: &str| -> bool {
        match c {
            None => true,
            Some(ch) if matches!(ch, '?' | '.' | ',' | ';' | ':' | ')' | '=') => true,
            Some(ch) if ch.is_whitespace() => {
                let after = tail.trim_start();
                after.is_empty()
                    || after.starts_with(['?', '.', ',', ';', ':', ')', '='])
                    || ["if ", "when ", "where ", "in ", "si ", "cuando ", "donde "]
                        .iter()
                        .any(|kw| after.starts_with(kw))
            }
            _ => false,
        }
    };
    // Priority 1: explicit naming or question ("call it g", "what is x?", "¿cuánto vale x?", "solve for y").
    for pat in [
        "call it ",
        "llámalo ",
        "llámala ",
        "llamalo ",
        "llamala ",
        "what is ",
        "cuánto vale ",
        "cuanto vale ",
        "valor de ",
        "value of ",
        "solve for ",
        "despeja ",
        "find ",
        "halla ",
        "encuentra ",
        "determine ",
    ] {
        let mut rest = lower.as_str();
        while let Some(at) = rest.find(pat) {
            let tail = rest[at + pat.len()..].trim_start();
            let mut chars = tail.chars();
            if let Some(ch) = chars.next().filter(|c| c.is_ascii_lowercase()) {
                let after_ch = &tail[ch.len_utf8()..];
                let next = after_ch.chars().next();
                let article_a = ch == 'a' && !prompt.contains(r"\(a\)");
                if !article_a && is_delim(next, after_ch) {
                    return Some(ch);
                }
            }
            rest = &rest[at + pat.len()..];
        }
    }
    // Priority 2: "solve" / "resuelve" / "resuelva" followed by a single-variable equation.
    for pat in ["solve ", "resuelve ", "resuelva "] {
        let mut rest = lower.as_str();
        while let Some(at) = rest.find(pat) {
            let tail = &rest[at + pat.len()..];
            let seg = tail
                .split(['?', '!', ';'])
                .next()
                .unwrap_or(tail)
                .trim_end_matches('.');
            if let Some((lhs, _)) = seg.split_once('=') {
                let mut vars = std::collections::BTreeSet::new();
                for word in seg.split(|c: char| !c.is_ascii_alphabetic()) {
                    if word.len() == 1 {
                        vars.insert(word.as_bytes()[0] as char);
                    }
                }
                if !lhs.trim().is_empty() && vars.len() == 1 {
                    return vars.into_iter().next();
                }
            }
            rest = &rest[at + pat.len()..];
        }
    }
    // Priority 3: "for <letter>" only at end-of-string or before punctuation (ignores "for n friends").
    let mut rest = lower.as_str();
    while let Some(at) = rest.find("for ") {
        let tail = rest[at + 4..].trim_start();
        let mut chars = tail.chars();
        if let Some(ch) = chars.next().filter(|c| c.is_ascii_lowercase() && *c != 'a') {
            let next = chars.next();
            if next.is_none() || matches!(next, Some('.' | '?' | ',' | ';' | ':' | ')')) {
                return Some(ch);
            }
        }
        rest = &rest[at + 4..];
    }
    None
}

/// Whether `letter = value` makes an equation of the prompt true: `n = 8` for "What makes \\(n \\times 7 = 56\\) true?".
/// Only an equation in that one letter counts, and not one that just names a value, such as `x = -52`.
fn solves_prompt_equation(prompt: &str, letter: char, value: &str) -> bool {
    // A mixed number stands as one fraction: 1 1/2 in brackets beside a sign would not read as one value.
    let value = written_number(value).map_or(value.to_string(), |w| w.value.to_string());
    prompt.split(r"\(").skip(1).filter_map(|tail| tail.split(r"\)").next()).any(|seg| {
        let Some((lhs, "=", rhs)) = split_relation(seg) else {
            return false;
        };
        let alone = letter.to_string();
        if lhs.trim() == alone || rhs.trim() == alone {
            return false;
        }
        let mut found = false;
        let mut put = |side: &str| -> Option<String> {
            let cs: Vec<char> = side.chars().collect();
            let mut out = String::new();
            let mut i = 0;
            while i < cs.len() {
                let from = i;
                if cs[i] == '\\' {
                    i += 1;
                }
                while i < cs.len() && cs[i].is_alphabetic() {
                    i += 1;
                }
                if i == from {
                    out.push(cs[i]);
                    i += 1;
                    continue;
                }
                let word: String = cs[from..i].iter().collect();
                if word.starts_with('\\') {
                    out.push_str(&word);
                } else if word == alone {
                    found = true;
                    out.push_str(&format!("({value})"));
                } else {
                    return None;
                }
            }
            Some(out)
        };
        let (Some(l), Some(r)) = (put(&lhs), put(&rhs)) else {
            return false;
        };
        found && same_printed_number(&l, &r, None, true)
    })
}

/// Whether the prompt asks for a quantity by a name that has a letter of its own: k for a constant of
/// proportionality, m for a slope, b for a y-intercept, and x or y for that coordinate. The letter must not already
/// stand for something else in the prompt, as m does where it counts months.
fn asked_by_name(prompt: &str, letter: char) -> bool {
    let low = prompt.replace(r"\(", "").replace(r"\)", "").to_lowercase();
    let words = low.split_whitespace().collect::<Vec<_>>().join(" ");
    let asked = |name: &str| {
        ["what is ", "find ", "read "].iter().any(|ask| {
            ["the ", "its ", "the true "].iter().any(|which| words.contains(&format!("{ask}{which}{name}")))
        })
    };
    let used = words
        .split(|c: char| !c.is_ascii_alphanumeric())
        .any(|word| word.len() == 1 && word.starts_with(letter));
    match letter {
        'k' => asked("constant of proportionality"),
        'm' => !used && asked("slope"),
        'b' => !used && asked("y-intercept"),
        'x' | 'y' => asked(&format!("{letter}-coordinate")),
        _ => false,
    }
}

fn strip_single_var_eq(text: &str) -> Option<(char, String)> {
    let (lhs, op, rhs) = split_relation(text)?;
    if op != "=" {
        return None;
    }
    let l = lhs.trim();
    let r = rhs.trim();
    let is_var = |s: &str| s.len() == 1 && s.as_bytes()[0].is_ascii_alphabetic();
    if is_var(l) && !r.is_empty() && !r.contains(';') {
        Some((l.as_bytes()[0] as char, r.to_string()))
    } else if is_var(r) && !l.is_empty() && !l.contains(';') {
        Some((r.as_bytes()[0] as char, l.to_string()))
    } else {
        None
    }
}

fn has_region_markers(answer: &str) -> bool {
    if answer.contains(['<', '>', '≤', '≥', '≠', '∞', '∪', '[', ']', '∅']) {
        return true;
    }
    for tok in [
        "\\le", "\\ge", "\\lt", "\\gt", "\\cup", "\\infty", "\\ne", " or ", " o ",
    ] {
        if answer.contains(tok) {
            return true;
        }
    }
    false
}

fn normalize_choice_letters(s: &str) -> String {
    let mut chars: Vec<char> = s
        .chars()
        .filter(|c| !c.is_whitespace() && *c != ',')
        .flat_map(char::to_uppercase)
        .collect();
    chars.sort_unstable();
    chars.into_iter().collect()
}

fn collect_positive_letters(req: &GradeRequest) -> std::collections::BTreeSet<char> {
    let mut merged = std::collections::BTreeMap::<String, String>::new();
    if let Some(outer) = &req.options.letters {
        for (k, v) in outer {
            merged.insert(k.clone(), v.clone());
        }
    }
    if let Some(inner) = &req.problem.letters {
        for (k, v) in inner {
            merged.insert(k.clone(), v.clone());
        }
    }
    merged
        .into_iter()
        .filter(|(_, v)| v == "positive")
        .filter_map(|(k, _)| math_engine_core::symbols::one(&k))
        .collect()
}

/// Public entry point: grade one typed student response with fail-closed certification scope
/// and positive-letter assumptions from `options.letters` merged with `problem.letters`.
pub fn grade_typed(req: &GradeRequest) -> GradeResponse {
    let graded = grade_as_typed(req);
    if graded.grade.as_deref() != Some("notYet") {
        return graded;
    }
    let Some(bare) = without_sentence_marks(&typed_string(&req.typed)) else {
        return graded;
    };
    let mut again = req.clone();
    again.typed = JsonValue::String(bare);
    grade_as_typed(&again)
}

/// The answer without the marks of a sentence around it: `17.` and `= 17` are 17. `None` where there are none to take
/// off. The dots of `0.33...` stay, and so does an equals sign before another sign, which may itself be the answer.
fn without_sentence_marks(typed: &str) -> Option<String> {
    let typed = typed.trim();
    let mut bare = typed;
    if let Some(rest) = bare.strip_suffix('.').filter(|rest| !rest.ends_with(['.', '…'])) {
        bare = rest.trim_end();
    }
    if let Some(rest) = bare.strip_prefix('=').map(str::trim_start) {
        if !rest.starts_with(['=', '<', '>', '≤', '≥', '≠']) {
            bare = rest;
        }
    }
    (bare != typed && !bare.is_empty()).then(|| bare.to_string())
}

fn grade_as_typed(req: &GradeRequest) -> GradeResponse {
    let positive = collect_positive_letters(req);
    let graded = certify::scope(|| {
        if positive.is_empty() {
            grade_typed_inner(req)
        } else {
            assume::with_positive(positive, || grade_typed_inner(req))
        }
    });
    match graded {
        Ok((Some(code), _)) => GradeResponse::of(code),
        Ok((None, _)) => GradeResponse::none(),
        Err(_) => GradeResponse::none(),
    }
}

/// Parse an exact rational endpoint (for number-line answer boxes).
pub fn read_endpoint(req: &EndpointRequest) -> EndpointResponse {
    let lang = req.language.as_deref().unwrap_or("en");
    let graded = certify::scope(|| read_endpoint_rational(&req.text, req.numbers.as_ref(), lang));
    match graded {
        Ok((Some(q), _)) => EndpointResponse {
            ok: true,
            value: rational_to_f64(&q),
            exact: Some(q.to_string()),
        },
        _ => EndpointResponse {
            ok: false,
            value: None,
            exact: None,
        },
    }
}

/// Split power-roots answers on `or`/`and` (or Spanish `o`/`y` when not the equation variable),
/// rejecting leading, trailing, or doubled conjunctions, and strip an optional matching variable assignment.
fn strip_power_root_variable(text: &str, variable: Option<&str>) -> Option<String> {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return None;
    }
    if let Some(var) = variable {
        if let Some((lhs, op, rhs)) = split_relation(trimmed) {
            if op == "=" {
                let lhs = lhs.trim();
                let rhs = rhs.trim();
                if lhs == var {
                    return (!rhs.is_empty()).then(|| rhs.to_string());
                }
                if rhs == var {
                    return (!lhs.is_empty()).then(|| lhs.to_string());
                }
            }
        }
    }
    Some(trimmed.to_string())
}

fn power_root_parts(text: &str, variable: Option<&str>) -> Option<Vec<String>> {
    let mut out = Vec::new();
    for item in items_stated(text) {
        let mut current: Vec<&str> = Vec::new();
        let mut saw_conj = false;
        for token in item.split_whitespace() {
            let is_conj = token.eq_ignore_ascii_case("or")
                || token.eq_ignore_ascii_case("and")
                || (token.eq_ignore_ascii_case("o")
                    && !variable.is_some_and(|v| v.eq_ignore_ascii_case("o")))
                || (token.eq_ignore_ascii_case("y")
                    && !variable.is_some_and(|v| v.eq_ignore_ascii_case("y")));
            if is_conj {
                if current.is_empty() {
                    return None;
                }
                out.push(current.join(" "));
                current.clear();
                saw_conj = true;
            } else {
                current.push(token);
            }
        }
        if saw_conj && current.is_empty() {
            return None;
        }
        if !current.is_empty() {
            out.push(current.join(" "));
        }
    }
    out.into_iter()
        .map(|item| strip_power_root_variable(&item, variable))
        .collect()
}

pub(crate) fn grade_typed_inner(req: &GradeRequest) -> Option<&'static str> {
    let problem = &req.problem;
    if problem.open == Some(true)
        || problem
            .proof
            .as_ref()
            .is_some_and(|v| !v.is_null() && *v != JsonValue::Bool(false))
        || problem.varies == Some(true)
    {
        return None;
    }
    let raw_answer = problem.answer.as_ref()?;
    if raw_answer.is_null() {
        return None;
    }

    let raw_typed = typed_string(&req.typed);
    let mut text = raw_typed.trim().to_string();
    if text.is_empty() || text.len() > 4096 {
        return Some("notYet");
    }

    let options = &req.options;
    let lang = options
        .language
        .as_deref()
        .or(problem.language.as_deref())
        .unwrap_or("en");
    let source = problem
        .language
        .as_deref()
        .or(options.source_language.as_deref())
        .unwrap_or(lang);

    let mut answer_str = answer_string(raw_answer, lang, source)?;
    let mut within_val = problem.within.clone();

    let empty_result = GradeResult::default();
    let result = options.result.as_ref().unwrap_or(&empty_result);
    let worked: Option<Value> = result.worked_value();
    let response = problem
        .response
        .clone()
        .or_else(|| result.effective_response());

    let asked_unit = unit_in(problem.unit.as_ref(), lang);
    let unit_variants = unit_variants_in(problem.unit.as_ref(), lang);
    let plain_answer_for_kind = if options.numbers.is_some() && problem.show_as.as_deref() != Some("text") {
        let src_marks = marks_in(options.numbers.as_ref(), source);
        to_plain(&answer_str, src_marks.as_ref())
    } else {
        answer_str.clone()
    };
    let is_scalar_numeric_answer = problem.show_as.as_deref() != Some("text")
        && !matches!(
            worked,
            Some(Value::Written(
                math_engine_core::Writing::Ratio { .. } | math_engine_core::Writing::Time { .. }
            )) | Some(Value::Text(_))
                | Some(Value::List(_))
                | Some(Value::Set(_))
                | Some(Value::Tuple(_))
        )
        && items_stated(&plain_answer_for_kind).len() == 1
        && !plain_answer_for_kind.contains(':')
        && (written_number(&plain_answer_for_kind).is_some()
            || parse_exact_rational(&plain_answer_for_kind).is_some()
            || plain_answer_for_kind.contains('π')
            || plain_answer_for_kind.contains("\\pi"));

    text = strip_matching_unit_for_answer(&text, &unit_variants, is_scalar_numeric_answer);

    if options.numbers.is_some() && problem.show_as.as_deref() != Some("text") {
        let usr_marks = marks_in(options.numbers.as_ref(), lang);
        answer_str = plain_answer_for_kind;
        text = to_plain(&text, usr_marks.as_ref());
        if let Some(w) = &within_val {
            let src_marks = marks_in(options.numbers.as_ref(), source);
            within_val = Some(localize_within(w, src_marks.as_ref()));
        }
    }

    // 1. Isolated linear relation or literal formula (with optional model / meaning / graph sub-checks)
    if let Some(rule) = &response {
        if rule.kind == "isolated" {
            let var = rule.variable.as_deref().unwrap_or("x");
            let usr_marks = marks_in(options.numbers.as_ref(), lang);
            let src_marks = marks_in(options.numbers.as_ref(), source);
            let ans_iso = localize_numeric_tokens(&answer_str, src_marks.as_ref());
            let txt_iso = localize_numeric_tokens(&text, usr_marks.as_ref());
            let Some(required) = isolated_relation(&ans_iso, var) else {
                // Literal formula isolation (e.g. r = (A - P)/(Pt)): require var alone on one side,
                // absent from the other, and algebraically equivalent to the key.
                let var_ch = math_engine_core::symbols::one(var);
                if let Some(vc) = var_ch {
                    if math_engine_core::linear::isolated(&ans_iso, vc) {
                        if !math_engine_core::linear::isolated(&txt_iso, vc) {
                            return Some("notYet");
                        }
                        let ans_norm = math_engine_core::linear::normalize_latex_relation(&ans_iso);
                        let txt_norm = math_engine_core::linear::normalize_latex_relation(&txt_iso);
                        if algebra_equiv(&txt_norm, &ans_norm, worked.as_ref(), false, false)
                            == Some(true)
                        {
                            return Some("right");
                        }
                    }
                }
                return Some("notYet");
            };
            let Some(submitted) = isolated_relation(&txt_iso, var) else {
                let eq_req = GradeRequest {
                    problem: GradeProblem {
                        answer: Some(JsonValue::String(ans_iso)),
                        show_as: Some("math".into()),
                        ..Default::default()
                    },
                    typed: JsonValue::String(txt_iso),
                    options: GradeOptions {
                        result: Some(GradeResult {
                            ok: Some(true),
                            ..Default::default()
                        }),
                        ..Default::default()
                    },
                };
                return Some(if grade_typed_inner(&eq_req) == Some("right") {
                    "isolated"
                } else {
                    "notYet"
                });
            };
            if submitted.sign != required.sign || submitted.value != required.value {
                return Some("notYet");
            }
            if let Some(task) = &problem.math {
                if task.operation.as_deref() == Some("isolate") {
                    return Some(linear_grade(task, &required, var, options));
                }
            }
            return Some("right");
        }
        if rule.kind == "equation" {
            return Some(grade_equation_form(&text, &answer_str, worked.as_ref(), rule));
        }
    }

    let form = form_of(problem, &answer_str);
    let choices = choices_of(problem, lang);
    let letters = if choices.is_empty() {
        String::new()
    } else {
        chosen_letters(&choices, &answer_str, &form)
    };
    if !letters.is_empty()
        && normalize_choice_letters(&text) == normalize_choice_letters(&letters)
    {
        return Some("right");
    }

    let range = within_val
        .as_ref()
        .and_then(|w| parse_within_ranges(w, &answer_str));
    let braced = set_contents(&answer_str).is_some();

    // 2. Structured answers (expression, vertex, standard, divided, sigma, integral, exact_point,
    // exact_vector, formula, periodic, primitive, pieces, groups)
    let structure = result.effective_structure();
    if result.is_ok()
        && structure.is_some()
        && letters.is_empty()
        && response.is_none()
        && range.is_none()
        && !(braced
            && matches!(
                structure.as_deref(),
                Some("exact_point" | "exact_vector")
            ))
    {
        let kind = structure.as_deref().unwrap();
        return Some(
            if structured_fits(kind, &answer_str, &text, &form, result, worked.as_ref()) {
                "right"
            } else {
                "notYet"
            },
        );
    }

    // 3. Typed non-scalar objects: Matrix, Coordinates/Point/Vector (when not braced), Clock, Ratio
    if result.is_ok() && letters.is_empty() && response.is_none() && range.is_none() {
        let is_coord = matches!(
            worked.as_ref(),
            Some(Value::Point(_) | Value::Vector(_) | Value::Coordinates(_))
        ) || matches!(
            worked.as_ref(),
            Some(Value::Set(items)) if items.len() == 1 && matches!(items[0], Value::Point(_))
        ) || result.coordinates.is_some();
        if !(braced && is_coord) {
            if let Some(ok) = match_typed_object(result, worked.as_ref(), &text) {
                return Some(if ok { "right" } else { "notYet" });
            }
        }
    }

    // 4. Unbounded limits (∞, -∞) and DNE
    if result.is_ok()
        && range.is_none()
        && letters.is_empty()
        && response.is_none()
        && choices.is_empty()
        && text.len() <= 512
    {
        if let Some(ok) = match_limit_answer(&answer_str, &text) {
            return Some(if ok { "right" } else { "notYet" });
        }
    }

    let distinct = letters.contains(',') || result.worked_kind() == Some("set");
    let unordered = range.is_none()
        && match &response {
            Some(r) => r.kind == "set",
            None => distinct || (letters.is_empty() && result.effective_any_order()),
        };

    // 4b. Quotient-remainder answers like `3 R 1` when no response rule overrides it
    if response.is_none()
        && form != "text"
        && letters.is_empty()
        && choices.is_empty()
        && range.is_none()
        && !result.effective_region()
    {
        if let Some(want_qr) = parse_quotient_remainder(&answer_str) {
            return Some(if parse_quotient_remainder(&text) == Some(want_qr) {
                "right"
            } else {
                "notYet"
            });
        }
    }

    // 4c. Scalar/number key accepting single-letter assignment like `x = 4` (never bypasses response rules)
    // A rule that asks for a form of number still judges what stands after the sign: `n = 43/20` is not a decimal.
    if response.as_ref().is_none_or(|r| {
        matches!(
            r.kind.as_str(),
            "integer" | "decimal" | "fraction" | "mixed" | "money" | "percent" | "scientific"
        )
    }) && is_scalar_numeric_answer
        && !answer_str.contains('=')
        && letters.is_empty()
        && choices.is_empty()
        && result.effective_structure().is_none()
        && !result.effective_region()
        && !matches!(
            worked,
            Some(
                Value::Written(
                    math_engine_core::Writing::Division { .. }
                        | math_engine_core::Writing::Amount { .. }
                ) | Value::Point(_)
                    | Value::Vector(_)
                    | Value::Coordinates(_)
                    | Value::Matrix(_)
                    | Value::Region(_)
                    | Value::Interval(_)
                    | Value::Structured(_)
                    | Value::Poly(_)
                    | Value::Multi(_)
                    | Value::Factored(_)
                    | Value::Fraction(_)
                    | Value::Algebraic(_)
                    | Value::Function(_)
                    | Value::Formula(_)
            )
        )
        && !crate::algebra::has_non_constant_letter(&crate::algebra::normalize_math(
            &answer_str,
            answer_str.contains('π') || answer_str.contains("\\pi"),
        ))
    {
        if let Some((var_ch, rhs)) = strip_single_var_eq(&text) {
            if let Some(prompt) = prompt_text_of(problem, lang) {
                let letter = var_ch.to_ascii_lowercase();
                if asked_variable_in_prompt(&prompt) != Some(letter)
                    && !solves_prompt_equation(&prompt, var_ch, &rhs)
                    && !asked_by_name(&prompt, letter)
                {
                    return Some("notYet");
                }
            }
            text = if options.numbers.is_some() {
                let usr_marks = marks_in(options.numbers.as_ref(), lang);
                to_plain(&rhs, usr_marks.as_ref())
            } else {
                rhs
            };
        }
    }

    // 4e. Labelled/form equation & inequality protection when `response` is omitted.
    if response.is_none()
        && form == "math"
        && letters.is_empty()
        && choices.is_empty()
        && range.is_none()
    {
        let ans_norm = math_engine_core::linear::normalize_latex_relation(&answer_str);
        let txt_norm = math_engine_core::linear::normalize_latex_relation(&text);
        if let Some(Value::Structured(s)) = worked.as_ref() {
            if let math_engine_core::Structured::Equation { left, right, .. } = s.as_ref() {
                if matches!(right, Value::Factored(_))
                    || matches!(right, Value::Structured(inner) if matches!(inner.as_ref(), math_engine_core::Structured::Vertex { .. }))
                {
                    let ans_has_eq = ans_norm.contains('=');
                    let txt_has_eq = txt_norm.contains('=');
                    if ans_has_eq && txt_has_eq {
                        if let (Some((_kl, kr)), Some((tl, tr))) =
                            (ans_norm.split_once('='), txt_norm.split_once('='))
                        {
                            let right_ok = if matches!(right, Value::Factored(_)) {
                                algebra_equiv(tr.trim(), kr.trim(), Some(right), true, false)
                                    == Some(true)
                                    && tr.contains('(')
                                    && tr.contains(')')
                                    && !tr.contains('+')
                                        || (matches!(right, Value::Factored(_))
                                            && right
                                                .matches_answer(tr.trim(), None, None)
                                                .unwrap_or(false))
                            } else {
                                right
                                    .matches_answer(tr.trim(), None, None)
                                    .unwrap_or(false)
                            };
                            let left_ok = left
                                .matches_answer(tl.trim(), None, None)
                                .unwrap_or(false);
                            return Some(if left_ok && right_ok {
                                "right"
                            } else {
                                "notYet"
                            });
                        }
                    }
                    return Some(if s.matches(&text) { "right" } else { "notYet" });
                }
            }
        }
        if let Some(Value::Comparison(c)) = worked.as_ref() {
            if c.op == "=" {
                if let Some((kl, kop, kr)) = split_relation(&ans_norm) {
                    if kop == "=" {
                        let k_var = if kl.len() == 1 && kl.as_bytes()[0].is_ascii_alphabetic() {
                            Some(kl.as_bytes()[0] as char)
                        } else if kr.len() == 1 && kr.as_bytes()[0].is_ascii_alphabetic() {
                            Some(kr.as_bytes()[0] as char)
                        } else {
                            None
                        };
                        if let Some(vc) = k_var {
                            // Labelled key `x = 4` accepts bare `4` (and plain/LaTeX fractions like `8/2`),
                            // while full equation submissions fall through to ordinary equivalence.
                            let vs = vc.to_string();
                            if let Some(req_iso) = isolated_relation(&ans_norm, &vs) {
                                if !txt_norm.contains('=') {
                                    if has_currency_degree_or_percent(&text) {
                                        return Some("notYet");
                                    }
                                    let bare = Rational::parse_written(txt_norm.trim()).ok().or_else(|| {
                                        written_number(text.trim())
                                            .filter(|w| w.sign.is_none() && w.form != NumForm::Percent)
                                            .map(|w| w.value)
                                    });
                                    if bare == Some(req_iso.value) {
                                        return Some("right");
                                    }
                                    return Some("notYet");
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // 4f. An ordered list typed as a point: `(2, 5)` for the key `2, 5`, and `x = 2, y = 5` where the prompt asks for
    // x, then y. The order still counts, and a key with brackets of its own is matched as it stands.
    if !unordered
        && response.is_none()
        && range.is_none()
        && letters.is_empty()
        && choices.is_empty()
        && !result.effective_region()
        && !answer_str.contains(['(', '[', '{', '<', '>', '='])
        && items_stated(&answer_str).len() >= 2
    {
        let dims = items_stated(&answer_str).len();
        let typed = text.trim();
        let inner = typed.strip_prefix('(').and_then(|t| t.strip_suffix(')'));
        if let Some(inner) = inner.filter(|t| !t.contains(['(', ')'])) {
            text = inner.trim().to_string();
        } else if dims == 2
            && prompt_text_of(problem, lang)
                .is_some_and(|p| p.replace(r"\(", "").replace(r"\)", "").contains("x, then y"))
        {
            if let Some(point) = assigned_point_tuple(typed, 2) {
                text = point[1..point.len() - 1].to_string();
            }
        }
    }

    // 5. Empty sets
    if unordered && empty_answer(&answer_str) {
        return Some(if empty_answer(&text) {
            "right"
        } else {
            "notYet"
        });
    }

    // 6. Regions / Intervals (checked before splitting lists so unions like `x < -1 or x > 3` stay intact)
    let linear_eq_identity = is_linear_equation_identity_context(problem, result);
    if form == "math"
        && range.is_none()
        && letters.is_empty()
        && choices.is_empty()
        && response.is_none()
        && text.len() <= 512
        && !has_currency_degree_or_percent(&text)
        && (result.effective_region() || has_region_markers(&answer_str) || linear_eq_identity)
    {
        if linear_eq_identity && is_universal_region(worked.as_ref(), &answer_str) {
            let low = math_engine_core::text::unwrapped(&text, math_engine_core::text::WORDS)
                .split_whitespace()
                .collect::<Vec<_>>()
                .join(" ")
                .to_lowercase();
            let low = low.strip_suffix('.').unwrap_or(&low);
            if matches!(
                low,
                "infinitely many"
                    | "infinitely many solutions"
                    | "infinite solutions"
                    | "infinitas"
                    | "infinitas soluciones"
            ) {
                return Some("right");
            }
        }
        let isolate_var = if problem
            .math
            .as_ref()
            .and_then(|m| m.operation.as_deref())
            == Some("isolate")
        {
            result
                .derivation
                .as_ref()
                .and_then(|d| d.get("variable"))
                .and_then(JsonValue::as_str)
                .and_then(math_engine_core::symbols::one)
        } else {
            None
        };
        if let Some(ok) = match_region(worked.as_ref(), &answer_str, &text, isolate_var) {
            if isolate_var.is_some() {
                return Some(if ok { "right" } else { "notYet" });
            }
            if ok {
                return Some("right");
            }
        }
    }

    // 7. Split into scalar/list/set items
    let expected_raw = if unordered {
        set_contents(&answer_str).unwrap_or(&answer_str)
    } else {
        &answer_str
    };
    let parts_raw = if unordered {
        set_contents(&text).unwrap_or(&text)
    } else {
        &text
    };
    let is_power_roots = problem
        .math
        .as_ref()
        .and_then(|m| m.operation.as_deref())
        == Some("power_roots")
        && result.is_ok()
        && unordered;
    let power_var = if is_power_roots {
        result
            .derivation
            .as_ref()
            .and_then(|d| d.get("variable"))
            .and_then(JsonValue::as_str)
            .and_then(math_engine_core::symbols::one)
            .map(|c| c.to_string())
    } else {
        None
    };
    let mut expected = items_stated(expected_raw);
    let mut parts = if is_power_roots {
        let Some(p) = power_root_parts(parts_raw, power_var.as_deref()) else {
            return Some("notYet");
        };
        p
    } else if !unordered
        && response.is_none()
        && form != "text"
        && letters.is_empty()
        && choices.is_empty()
        && range.is_none()
        && !result.effective_region()
        && expected.len() == 1
        && !has_currency_degree_or_percent(&text)
    {
        if let Some(tuple) =
            point_tuple_dims(&expected[0]).and_then(|dims| assigned_point_tuple(&text, dims))
        {
            vec![tuple]
        } else {
            items_stated(parts_raw)
        }
    } else {
        items_stated(parts_raw)
    };
    if unordered {
        expected = either_sign(expected);
        parts = either_sign(parts);
    }
    if expected.len() != parts.len() {
        return Some("notYet");
    }

    let implied = sign_of_unit(&asked_unit);
    if unordered && form != "text" {
        if let Some(ok) = numeric_set_fits(
            &expected,
            &parts,
            implied.as_deref(),
            distinct || response.is_some(),
        ) {
            return Some(if ok { "right" } else { "notYet" });
        }
    }

    let shape_kind: Option<&'static str> = response.as_ref().and_then(|r| match r.kind.as_str() {
        "expanded" => Some("expanded"),
        "factored" => Some("factored"),
        _ => None,
    });
    let factor_mode = result.effective_factor_mode();
    let any_form = result.effective_any_form();

    let mut form_grade: &'static str = "right";
    let mut match_item = |part_in: &str, item: &str, idx: usize| -> bool {
        if is_power_roots {
            return same_printed_number(part_in, item, None, true);
        }
        let part_owned;
        let part = if form == "math"
            && letters.is_empty()
            && (item.contains('π') || item.contains("\\pi"))
        {
            part_owned = replace_standalone_pi(part_in);
            part_owned.as_str()
        } else {
            part_in
        };
        let want = if form != "text" {
            written_number(item)
        } else {
            None
        };
        let Some(want) = want else {
            if let Some(rng) = &range {
                if letters.is_empty() && choices.is_empty() && !has_currency_or_degree(part) {
                    let val = written_number(part)
                        .map(|g| g.value)
                        .or_else(|| parse_exact_rational(part));
                    if let Some(val) = val {
                        let (low, high) = &rng[idx];
                        return within_range(&val, low, high);
                    }
                }
                return false;
            }
            if form == "math" && range.is_none() && letters.is_empty() && choices.is_empty() {
                if let Some(ok) = match_tuple_item(part, item, &form) {
                    return ok;
                }
                if let Some(ok) = formula_fits(part, item, worked.as_ref()) {
                    return ok;
                }
                let has_imag_i = {
                    let b = item.as_bytes();
                    (0..b.len()).any(|k| {
                        b[k] == b'i'
                            && (k == 0 || (!b[k - 1].is_ascii_alphabetic() && b[k - 1] != b'\\'))
                            && (k + 1 == b.len() || !b[k + 1].is_ascii_alphabetic())
                    })
                };
                if shape_kind.is_some()
                    && (factor_mode.as_deref() == Some("complex")
                        || (shape_kind == Some("factored") && worked.is_none() && has_imag_i))
                {
                    if !complex_product_equiv(part, item, worked.as_ref()) {
                        return false;
                    }
                    if let Some(sk) = shape_kind {
                        if !check_algebra_form(
                            part,
                            item,
                            worked.as_ref(),
                            sk,
                            factor_mode.as_deref(),
                        ) {
                            form_grade = sk;
                        }
                    }
                    return true;
                }
                if let Some(eq) = algebra_equiv(part, item, worked.as_ref(), false, false) {
                    if !eq {
                        return false;
                    }
                    if let Some(sk) = shape_kind {
                        if !check_algebra_form(
                            part,
                            item,
                            worked.as_ref(),
                            sk,
                            factor_mode.as_deref(),
                        ) {
                            form_grade = sk;
                        }
                    }
                    return true;
                }
            }
            return same_one(part, item, &form)
                || (form == "math"
                    && range.is_none()
                    && letters.is_empty()
                    && choices.is_empty()
                    && same_fraction_sum(part, item))
                || (result.is_ok()
                    && form == "math"
                    && range.is_none()
                    && letters.is_empty()
                    && same_printed_number(part, item, worked.as_ref(), any_form));
        };

        let got = written_number(part);
        let expected_sign = want.sign.as_deref().or(implied.as_deref());
        if let Some(g) = &got {
            if (g.sign.is_some() && g.sign.as_deref() != expected_sign)
                || (expected_sign.is_some() && g.form == NumForm::Percent)
            {
                return false;
            }
        } else if has_currency_or_degree(part) {
            return false;
        }
        let val = got
            .map(|g| g.value)
            .or_else(|| parse_exact_rational(part));
        let Some(val) = val else {
            return any_form
                && range.is_none()
                && letters.is_empty()
                && expected_sign.is_none()
                && same_printed_number(part, item, worked.as_ref(), true);
        };
        if let Some(rng) = &range {
            let (low, high) = &rng[idx];
            within_range(&val, low, high)
        } else {
            same_value(&val, &want.value)
        }
    };

    let all_ok = if !unordered {
        parts
            .iter()
            .enumerate()
            .all(|(i, p)| match_item(p, &expected[i], i))
    } else {
        let mut remaining = expected;
        parts.iter().all(|p| {
            let Some(at) = remaining.iter().position(|it| match_item(p, it, 0)) else {
                return false;
            };
            remaining.remove(at);
            true
        })
    };

    if !all_ok {
        return Some("notYet");
    }
    if shape_kind.is_some() {
        return Some(form_grade);
    }
    if let Some(rule) = &response {
        return Some(required_form(rule, written_number(&text).as_ref()));
    }
    Some("right")
}

fn is_linear_equation_identity_context(problem: &GradeProblem, result: &GradeResult) -> bool {
    let (Some(task), Some(d)) = (&problem.math, &result.derivation) else { return false };
    if !result.is_ok() || task.operation.as_deref() != Some("isolate") || d["outcome"] != "all" {
        return false;
    }
    let Some(statement) = task.statement.as_deref() else { return false };
    let Ok(parts) = math_engine_core::linear::statement_parts(statement) else { return false };
    parts[1] == "=" && d["input"].as_array().is_some_and(|input| {
        input.len() == parts.len() && input.iter().zip(parts).all(|(a, b)| a == &b)
    })
}

fn is_universal_region(worked: Option<&Value>, answer_str: &str) -> bool {
    match worked {
        Some(Value::Region(r)) => r.is_all(),
        Some(Value::Interval(iv)) => iv.low.is_none() && iv.high.is_none(),
        None => math_engine_core::Region::parse_text(answer_str, None).is_some_and(|r| r.is_all()),
        _ => false,
    }
}

fn localize_within(
    v: &JsonValue,
    marks: Option<&math_engine_core::NumberMarks>,
) -> JsonValue {
    match v {
        JsonValue::String(s) => JsonValue::String(to_plain(s, marks)),
        JsonValue::Array(arr) => {
            JsonValue::Array(arr.iter().map(|x| localize_within(x, marks)).collect())
        }
        other => other.clone(),
    }
}

#[cfg(test)]
mod equation_form_tests {
    use super::*;
    use serde_json::json;

    fn grade(problem: JsonValue, typed: &str) -> Option<String> {
        let req: GradeRequest = serde_json::from_value(json!({
            "problem": problem,
            "typed": typed,
            "options": {}
        }))
        .expect("valid GradeRequest");
        grade_typed(&req).grade
    }

    #[test]
    fn equation_form_rows_boxes_bags_and_ordinary_equations() {
        // rows: 6n = 24, form: product, variable: n
        let rows = json!({
            "answer": "6n = 24",
            "show_as": "math",
            "response": {"kind": "equation", "form": "product", "variable": "n"}
        });
        for ok in [
            "6n=24",
            "6*n=24",
            "n*6=24",
            "6 × n = 24",
            "n × 6 = 24",
            "6 · n = 24",
            "6 ⋅ n = 24",
            "6(n)=24",
            "(6)(n)=24",
            "24=6n",
        ] {
            assert_eq!(grade(rows.clone(), ok).as_deref(), Some("right"), "rows accept {ok}");
        }
        for wrong_form in [
            "n=4",
            "n=24/6",
            r"n=\frac{24}{6}",
            "12n=48",
            "6n-24=0",
            "6n=2*12",
            r"6n=\frac{48}{2}",
            "2*3*n=24",
            "1*6*n=24",
            "6n+0=24",
        ] {
            assert_eq!(
                grade(rows.clone(), wrong_form).as_deref(),
                Some("equation"),
                "rows form mismatch {wrong_form}"
            );
        }
        for wrong_val in ["24n=6", "6+n=24", "6m=24", "4", "6n<24"] {
            assert_eq!(
                grade(rows.clone(), wrong_val).as_deref(),
                Some("notYet"),
                "rows wrong {wrong_val}"
            );
        }

        // boxes: 5n = 30, form: product, variable: n, side: left
        let boxes = json!({
            "answer": "5n = 30",
            "show_as": "math",
            "response": {"kind": "equation", "form": "product", "variable": "n", "side": "left"}
        });
        for ok in ["5n=30", "5*n=30", "n*5=30", "5 × n = 30"] {
            assert_eq!(grade(boxes.clone(), ok).as_deref(), Some("right"), "boxes accept {ok}");
        }
        for wrong_form in ["30=5n", "n=6", "n=30/5", "10n=60"] {
            assert_eq!(
                grade(boxes.clone(), wrong_form).as_deref(),
                Some("equation"),
                "boxes form mismatch {wrong_form}"
            );
        }
        for wrong_val in ["30n=5", "5n=10", "6"] {
            assert_eq!(
                grade(boxes.clone(), wrong_val).as_deref(),
                Some("notYet"),
                "boxes wrong {wrong_val}"
            );
        }

        // bags: 12n = 36, form: product, variable: n
        let bags = json!({
            "answer": "12n = 36",
            "show_as": "math",
            "response": {"kind": "equation", "form": "product", "variable": "n"}
        });
        for ok in ["12n=36", "n*12=36", "36=12n"] {
            assert_eq!(grade(bags.clone(), ok).as_deref(), Some("right"), "bags accept {ok}");
        }
        for wrong_form in ["n=3", "n=36/12", "24n=72"] {
            assert_eq!(
                grade(bags.clone(), wrong_form).as_deref(),
                Some("equation"),
                "bags form mismatch {wrong_form}"
            );
        }
        for wrong_val in ["36n=12", "12+n=36", "3"] {
            assert_eq!(
                grade(bags.clone(), wrong_val).as_deref(),
                Some("notYet"),
                "bags wrong {wrong_val}"
            );
        }

        // Ordinary equation WITHOUT response preserves equivalence grading
        let ordinary = json!({"answer": "6n = 24", "show_as": "math"});
        assert_eq!(grade(ordinary.clone(), "n=4").as_deref(), Some("right"));
        assert_eq!(grade(ordinary, "12n=48").as_deref(), Some("right"));

        // Unknown/malformed form, side, or variable fail closed (never "right")
        for bad_rule in [
            json!({"kind": "equation", "form": "bogus", "variable": "n"}),
            json!({"kind": "equation", "form": "product", "variable": "n", "side": "middle"}),
            json!({"kind": "equation", "form": "product", "variable": "nn"}),
            json!({"kind": "equation", "form": "product", "variable": "1"}),
            json!({"kind": "equation", "form": "product", "variable": ""}),
        ] {
            let prob = json!({"answer": "6n = 24", "show_as": "math", "response": bad_rule});
            assert_ne!(
                grade(prob, "6n=24").as_deref(),
                Some("right"),
                "bad rule must fail closed"
            );
        }
    }

    #[test]
    fn slope_intercept_and_proportional_equation_grading() {
        // MA.8.AR.3.3 cases
        let cases_si = [
            ("y = 2x + 3", None, vec!["y = 2x + 3", "y = 3 + 2x", "2x + 3 = y"], vec!["2x - y = -3", "y - 3 = 2x", "y = 2(x + 1.5)"], vec!["y = 3x + 2", "2x + 3", "y < 2x + 3"]),
            ("y = 15x + 20", None, vec!["y = 15x + 20", "y = 20 + 15x"], vec!["15x - y = -20", "y - 20 = 15x"], vec!["y = 20x + 15"]),
            ("y = -3x + 4", None, vec!["y = -3x + 4", "y = 4 - 3x"], vec!["3x + y = 4", "y - 4 = -3x"], vec!["y = 4x - 3"]),
            ("y = 3x - 2", Some("left"), vec!["y = 3x - 2", "y = -2 + 3x", "y = 3x − 2"], vec!["3x - y = 2", "3x - 2 = y"], vec!["y = 3x + 2"]),
        ];
        for (answer, side, accepts, form_rejects, wrongs) in cases_si {
            let mut rule = json!({"kind": "equation", "form": "slope_intercept", "variable": "y"});
            if let Some(s) = side {
                rule["side"] = json!(s);
            }
            let prob = json!({"answer": answer, "show_as": "math", "response": rule});
            for ok in accepts {
                assert_eq!(grade(prob.clone(), ok).as_deref(), Some("right"), "{answer} accept {ok}");
            }
            for bad_form in form_rejects {
                assert_eq!(grade(prob.clone(), bad_form).as_deref(), Some("equation"), "{answer} form {bad_form}");
            }
            for wrong in wrongs {
                assert_eq!(grade(prob.clone(), wrong).as_deref(), Some("notYet"), "{answer} wrong {wrong}");
            }
        }

        // MA.7.AR.4.4 cases
        let cases_prop = [
            ("y = 7x", "y", vec!["y = 7x", "y = 7 x", "y = 7*x", "7x = y"], vec!["x = y/7", "7x - y = 0", "y = 7x + 0"], vec!["y = 12x", "7x"]),
            (r"h = \frac{1}{8}e", "h", vec![r"h = \frac{1}{8}e", "h = e/8", r"h = \frac{e}{8}", "h = 1/8 e", "h = (1/8)e", "h = 0.125e"], vec!["e = 8h", "h = (2/16)e"], vec!["h = 8e"]),
            ("p = 12m", "p", vec!["p = 12m", "p = 12 m", "12m = p"], vec!["m = p/12", "p = (36/3)m"], vec!["p = m/12"]),
        ];
        for (answer, var, accepts, form_rejects, wrongs) in cases_prop {
            let prob = json!({
                "answer": answer,
                "show_as": "math",
                "response": {"kind": "equation", "form": "proportional", "variable": var}
            });
            for ok in accepts {
                assert_eq!(grade(prob.clone(), ok).as_deref(), Some("right"), "{answer} accept {ok}");
            }
            for bad_form in form_rejects {
                assert_eq!(grade(prob.clone(), bad_form).as_deref(), Some("equation"), "{answer} form {bad_form}");
            }
            for wrong in wrongs {
                assert_eq!(grade(prob.clone(), wrong).as_deref(), Some("notYet"), "{answer} wrong {wrong}");
            }
        }

        // Ordinary equations without response keep full equivalence
        assert_eq!(grade(json!({"answer": "y = 2x + 3", "show_as": "math"}), "2x - y = -3").as_deref(), Some("right"));
        assert_eq!(grade(json!({"answer": "y = 7x", "show_as": "math"}), "x = y/7").as_deref(), Some("right"));
        assert_eq!(grade(json!({"answer": "y = -3x + 4", "show_as": "math"}), "y = -(3x - 4)").as_deref(), Some("right"));
        assert_eq!(grade(json!({"answer": "y = 2x + 3", "show_as": "math"}), "y = -(-3 - 2x)").as_deref(), Some("right"));

        // S5 F1: undistributed group negation rejected regardless of ordering, harmless parens/signed constants kept
        let si_table = json!({"answer": "y = 2x + 3", "show_as": "math", "response": {"kind": "equation", "form": "slope_intercept", "variable": "y"}});
        let si_swap = json!({"answer": "y = -3x + 4", "show_as": "math", "response": {"kind": "equation", "form": "slope_intercept", "variable": "y"}});
        let si_neg = json!({"answer": "y = 3x - 2", "show_as": "math", "response": {"kind": "equation", "form": "slope_intercept", "variable": "y", "side": "left"}});
        for (prob, bad) in [
            (&si_table, "y = -(-3 - 2x)"),
            (&si_table, "y = -(-2x - 3)"),
            (&si_table, "y = -(-(2x + 3))"),
            (&si_swap, "y = -(3x - 4)"),
            (&si_swap, "y = -(-4 + 3x)"),
            (&si_neg, "y = -(2 - 3x)"),
        ] {
            assert_eq!(grade(prob.clone(), bad).as_deref(), Some("equation"), "F1 reject {bad}");
        }
        for (prob, ok) in [
            (&si_table, "y = (2x + 3)"),
            (&si_table, "y = 2x - (-3)"),
            (&si_swap, "y = -3x + 4"),
            (&si_swap, "y = (-3)x + 4"),
            (&si_swap, "y = 4 - (3x)"),
            (&si_neg, "y = 3x + (-2)"),
        ] {
            assert_eq!(grade(prob.clone(), ok).as_deref(), Some("right"), "F1 accept {ok}");
        }
    }

    #[test]
    fn declared_scalar_units_accept_aliases_and_reject_wrong_or_doubled() {
        let cases: &[(&str, &str, &[&str], &[&str])] = &[
            // Currency: dollars
            (
                "-50",
                "dollars",
                &[
                    "-50",
                    "-50 dollars",
                    "-50 dollar",
                    "-50 dólares",
                    "-50 USD",
                    "-$50",
                    "$-50",
                    "-50$",
                    "-50 $",
                    "−50 dollars",
                ],
                &[
                    "-50 cents",
                    "-50¢",
                    "-50 euros",
                    "-50€",
                    "-50 £",
                    "-50 yen",
                    "-50 pounds",
                    "-50 ft",
                    "-50%",
                    "-$50 dollars",
                    "$-50 dollars",
                    "-50 $ dollars",
                    "-50 dollars $",
                    "-50 dollars dollars",
                    "-$50$",
                    "−$50 dollars",
                    "-50% dollars",
                ],
            ),
            // Other distinct currencies
            ("-50", "euros", &["-50 euros", "-50 EUR", "-50€"], &["-50 dollars", "-€50 euros", "-50 euros euros"]),
            ("-50", "cents", &["-50 cents", "-50¢"], &["-50 dollars", "-50¢ cents"]),
            ("-50", "£", &["-50 GBP", "-50 pounds sterling", "-£50"], &["-50 dollars", "-£50 GBP"]),
            ("-50", "yen", &["-50 yen", "-50¥"], &["-50 dollars", "-50¥ yen"]),
            // Temperature: Celsius
            (
                "-4",
                "°C",
                &[
                    "-4",
                    "-4 °C",
                    "-4°C",
                    "-4° C",
                    r"-4^{\circ}C",
                    r"-4^\circ C",
                    "-4 C",
                    "-4 celsius",
                    "-4 degrees",
                    "-4°",
                    "-4 degrees C",
                    "-4 degrees Celsius",
                    "-4 grados",
                    "-4 grados Celsius",
                    "−4 °C",
                ],
                &[
                    "-4 °F",
                    "-4°F",
                    "-4 F",
                    "-4 fahrenheit",
                    "-4 K",
                    "-4 kelvin",
                    "-4 cups",
                    "-4 ft",
                    "-$4",
                    "-4%",
                    "-4° °C",
                    "-4 ° °C",
                    "-4 °C °C",
                    "-4° degrees",
                    "-4 °C degrees",
                    "-4 degrees °C",
                    "-4 C C",
                    r"-4^{\circ}^{\circ}C",
                    "-4 C°",
                ],
            ),
            // Temperature: Fahrenheit
            (
                "-4",
                "°F",
                &["-4 °F", "-4°F", "-4 F", "-4 fahrenheit", "-4 degrees", "-4°"],
                &["-4 °C", "-4°C", "-4 C", "-4 celsius", "-4 K", "-4° °F", "-4 °F °F"],
            ),
            // Temperature: Kelvin
            (
                "300",
                "K",
                &["300 K", "300 kelvin"],
                &["300 °C", "300 °F", "300°", "300 degrees", "300 K K"],
            ),
            // Angle degrees
            (
                "90",
                "degrees",
                &["90", "90°", "90 degrees", "90 deg", "90 grados", r"90^{\circ}"],
                &["90 °C", "90 C", "90 °F", "90 F", "90 K", "90° °", "90° degrees", "90 degrees degrees"],
            ),
            // Collision protections: cups vs Celsius, lb/pounds vs GBP/dollars
            ("3", "cups", &["3 c", "3 cups"], &["3 °C", "3 celsius"]),
            ("3", "c", &["3 c", "3 cups"], &["3 °C", "3 celsius"]),
            ("36", "lb", &["36 lb", "36 pounds"], &["36 £", "36 dollars"]),
            ("36", "pounds", &["36 lb", "36 pounds"], &["36 £", "36 dollars"]),
            // Measured doubled/currency guard
            ("18", "cm", &["18 cm"], &["18 cm cm", "$18 cm"]),
            // Composite / non-scalar units accept exact suffix only (never partial/broad stripping)
            ("100", "dollars per hour", &["100", "100 dollars per hour"], &["100 dollars"]),
            ("100", "thousand dollars", &["100", "100 thousand dollars"], &["100 dollars"]),
            ("5", "apples", &["5", "5 apples"], &["5 pears", "5apples", "5 apples apples", "$5 apples"]),
        ];
        for &(answer, unit, accepts, rejects) in cases {
            let prob = json!({"answer": answer, "unit": {"en": unit}});
            for &ok in accepts {
                assert_eq!(grade(prob.clone(), ok).as_deref(), Some("right"), "unit={unit} accept={ok}");
            }
            for &bad in rejects {
                assert_eq!(grade(prob.clone(), bad).as_deref(), Some("notYet"), "unit={unit} reject={bad}");
            }
        }
        // Zero percent must be rejected on °C
        assert_eq!(grade(json!({"answer": "0", "unit": {"en": "°C"}}), "0%").as_deref(), Some("notYet"));
        // No unit field: do NOT strip broadly
        assert_eq!(grade(json!({"answer": "-50"}), "-50 dollars").as_deref(), Some("notYet"));
        assert_eq!(grade(json!({"answer": "-4"}), "-4 °C").as_deref(), Some("notYet"));
        // response.kind = "money" still demands currency sign and rejects doubled unit
        let money_prob = json!({"answer": "$12.50", "unit": {"en": "dollars"}, "response": {"kind": "money"}});
        assert_eq!(grade(money_prob.clone(), "$12.50").as_deref(), Some("right"));
        assert_eq!(grade(money_prob.clone(), "12.50").as_deref(), Some("money"));
        assert_eq!(grade(money_prob.clone(), "12.50 dollars").as_deref(), Some("money"));
        assert_eq!(grade(money_prob, "$12.50 dollars").as_deref(), Some("notYet"));
        // Localized Spanish decimals with declared units
        let es_numbers = json!({"es": {"decimal": ",", "thousands": "."}});
        let grade_es = |prob: JsonValue, typed: &str| {
            let req = serde_json::from_value(json!({
                "problem": prob,
                "typed": typed,
                "options": {"language": "es", "sourceLanguage": "en", "numbers": es_numbers, "result": {"ok": true}}
            }))
            .unwrap();
            grade_typed_inner(&req)
        };
        assert_eq!(grade_es(json!({"answer": "-50.5", "unit": {"es": "dólares"}}), "-50,5 dólares"), Some("right"));
        assert_eq!(grade_es(json!({"answer": "-4.5", "unit": {"es": "°C"}}), "-4,5 °C"), Some("right"));

        // Additional B2 evidence: exact declared suffix on scalar numeric answers (no noun dictionary)
        let exact_cases: &[(&str, &str, &[&str], &[&str])] = &[
            ("15", "apples", &["15", "15 apples"], &["15 pencils", "15 kg", "15 apples apples", "$15 apples", "15apples", "999 apples"]),
            ("850 4/9", "pencils", &["850 4/9", "850 4/9 pencils"], &["850 4/9 pens"]),
            ("15", "cups of sugar", &["15", "15 cups of sugar"], &["15 cups"]),
            ("3", "fill-ups", &["3", "3 fill-ups"], &["3 fill-up"]),
            ("1", "full bundle", &["1", "1 full bundle"], &["1 bundle"]),
            ("15", "feet per minute", &["15", "15 feet per minute"], &["15 feet", "15 ft"]),
            ("9", "dollars per hour", &["9", "9 dollars per hour"], &["$9 dollars per hour", "€9 dollars per hour", "9 dollars"]),
            ("1/30", "gallons per mile", &["1/30", "1/30 gallons per mile"], &["1/30 gallons"]),
            ("166 2/3", "words per minute", &["166 2/3", "166 2/3 words per minute"], &["166 2/3 words"]),
            ("-5", "meters each minute", &["-5", "-5 meters each minute"], &["5 meters each minute", "-5 meters"]),
            ("145", "thousand dollars", &["145", "145 thousand dollars"], &["145 dollars", "$145 thousand dollars", "€145 thousand dollars", "$145"]),
            // Supported aliases: acre, generic unit / square units, Unicode ℃/℉
            ("1/6", "acre", &["1/6 acre", "1/6 acres", "1/6 ac", r"\frac{1}{6} acre"], &["1/6 sq m", "1/6 sq acre", "1/6 kg"]),
            ("15", "square units", &["15 square units", "15 sq units", "15 units²", "15 units^2"], &["15 units", "15 cubic units", "15 sq ft"]),
            ("20", "units", &["20 units", "20 unit"], &["20 square units"]),
            ("16", "unit segments", &["16", "16 unit segments"], &["16 units"]),
            ("-4", "°C", &["-4 ℃", "-4℃"], &["-4 ℉", "-4° ℃", "-4℃ °C", "-4 c", "-4 °c"]),
            ("-4", "°F", &["-4 ℉", "-4℉"], &["-4 f", "-4 °f"]),
            ("300", "K", &["300 K"], &["300 k"]),
            // Case-sensitive SI / unit symbols
            ("425", "mL", &["425 mL", "425 ml", "425 Milliliters"], &["425 ML", "425 Ml", "425 mL mL"]),
            ("45.42", "L", &["45.42 L", "45.42 l", "45.42 Liters"], &["45.42 mL", "45.42 kL"]),
            ("46", "m", &["46 m", "46 Meters"], &["46 M", "46 mm", "46 m m"]),
            ("3250", "g", &["3250 g", "3250 Grams"], &["3250 G", "3250 g g"]),
            ("4 5/12", "h", &["4 5/12 h", "4 5/12 Hours"], &["4 5/12 H", "4 5/12 h h"]),
            ("92", "ft", &["92 ft"], &["92 ft ft"]),
            ("5", "d", &["5 d", "5 Days"], &["5 D"]),
            ("5", "mg", &["5 mg"], &["5 Mg", "5 MG"]),
            ("5", "mm", &["5 mm"], &["5 Mm", "5 MM"]),
            ("5", "s", &["5 s"], &["5 S"]),
            ("3", "cups", &["3 c"], &["3 C"]),
        ];
        for &(answer, unit, accepts, rejects) in exact_cases {
            let prob = json!({"answer": answer, "unit": {"en": unit}});
            for &ok in accepts {
                assert_eq!(grade(prob.clone(), ok).as_deref(), Some("right"), "b2 unit={unit} accept={ok}");
            }
            for &bad in rejects {
                assert_eq!(grade(prob.clone(), bad).as_deref(), Some("notYet"), "b2 unit={unit} reject={bad}");
            }
        }
        // Descriptive percent (show_as = "decimal")
        let pct_prob = json!({"answer": "9.4", "show_as": "decimal", "unit": {"en": "percent"}});
        assert_eq!(grade(pct_prob.clone(), "9.4").as_deref(), Some("right"));
        assert_eq!(grade(pct_prob.clone(), "9.4 percent").as_deref(), Some("right"));
        for bad in ["9.4% percent", "9.4%", "9.4 ft"] {
            assert_eq!(grade(pct_prob.clone(), bad).as_deref(), Some("notYet"), "percent reject={bad}");
        }
        // Explicit currency with non-currency rate (MA.6.AR.3.2 price)
        let price_prob = json!({"answer": "$1.50", "show_as": "money", "response": {"kind": "money"}, "unit": {"en": "per pound"}});
        assert_eq!(grade(price_prob.clone(), "$1.50").as_deref(), Some("right"));
        assert_eq!(grade(price_prob.clone(), "$1.50 per pound").as_deref(), Some("right"));
        assert_eq!(grade(price_prob.clone(), "1.50 per pound").as_deref(), Some("money"));
        for bad in ["€1.50 per pound", "$$1.50 per pound", "$1.50 dollars per pound", "$1.50 per pound per pound"] {
            assert_eq!(grade(price_prob.clone(), bad).as_deref(), Some("notYet"), "price reject={bad}");
        }
        // Explicit singular/plural object declaration
        let plural_prob = json!({"answer": "1", "unit": {"en": {"one": "apple", "other": "apples"}}});
        assert_eq!(grade(plural_prob.clone(), "1 apple").as_deref(), Some("right"));
        assert_eq!(grade(plural_prob.clone(), "1 apples").as_deref(), Some("right"));
        assert_eq!(grade(plural_prob, "1 pear").as_deref(), Some("notYet"));
        // Measures with \pi
        let pi_prob = json!({"answer": r"12\pi", "show_as": "math", "unit": {"en": "sq in"}});
        for ok in [r"12\pi", r"12\pi sq in", r"12 \pi sq in", "12π sq in"] {
            assert_eq!(grade(pi_prob.clone(), ok).as_deref(), Some("right"), "pi accept={ok}");
        }
        for bad in [r"12\pi sq cm", r"12\pi in", r"12\pi kg"] {
            assert_eq!(grade(pi_prob.clone(), bad).as_deref(), Some("notYet"), "pi reject={bad}");
        }
        // Unchanged list, ratio, and bare-answer contracts
        let list_prob = json!({"answer": "5, 8, 11", "unit": {"en": "cubes"}});
        assert_eq!(grade(list_prob.clone(), "5, 8, 11").as_deref(), Some("right"));
        assert_eq!(grade(list_prob.clone(), "5, 8, 11 cubes").as_deref(), Some("notYet"));
        assert_eq!(grade(list_prob, "5 cubes, 8 cubes, 11 cubes").as_deref(), Some("notYet"));
        let ratio_prob = json!({"answer": "3:2", "show_as": "text", "unit": {"en": "miles to hours"}});
        assert_eq!(grade(ratio_prob.clone(), "3:2").as_deref(), Some("right"));
        assert_eq!(grade(ratio_prob, "3:2 miles to hours").as_deref(), Some("notYet"));
        let bare_prob = json!({"answer": "10, -8"});
        assert_eq!(grade(bare_prob.clone(), "10, -8").as_deref(), Some("right"));
        assert_eq!(grade(bare_prob, "10 ft, -8 ft").as_deref(), Some("notYet"));
    }

    #[test]
    fn linear_locale_numeric_tokens_preserve_exactness_and_grouping() {
        let es_numbers = json!({"es": {"decimal": ",", "thousands": "."}});
        let fr_numbers = json!({"fr": {"decimal": ",", "thousands": " "}});
        let grade_case = |prob: JsonValue, typed: &str, opts: JsonValue| {
            let req = serde_json::from_value(json!({
                "problem": prob,
                "typed": typed,
                "options": opts
            }))
            .unwrap();
            grade_typed_inner(&req)
        };
        let dec_prob = json!({
            "answer": "x ≤ -5/4",
            "show_as": "math",
            "response": {"kind": "isolated", "variable": "x"},
            "math": {"operation": "isolate", "statement": "2x <= -2.5", "graph": true}
        });
        let dec_res = json!({
            "ok": true,
            "derivation": {
                "variable": "x",
                "input": ["2x", "≤", "-2.5"],
                "steps": [{"after": ["x", "≤", "-5/4"]}],
                "shade": ["-5/4", "left", "closed"]
            }
        });
        let whole_prob = json!({
            "answer": "x ≤ -3",
            "show_as": "math",
            "response": {"kind": "isolated", "variable": "x"},
            "math": {"operation": "isolate", "statement": "2x <= -6", "graph": true}
        });
        let whole_res = json!({
            "ok": true,
            "derivation": {
                "variable": "x",
                "input": ["2x", "≤", "-6"],
                "steps": [{"after": ["x", "≤", "-3"]}],
                "shade": ["-3", "left", "closed"]
            }
        });
        let thou_prob = json!({
            "answer": "x ≤ -1250",
            "show_as": "math",
            "response": {"kind": "isolated", "variable": "x"},
            "math": {"operation": "isolate", "statement": "x <= -1250", "graph": true}
        });
        let thou_res = json!({
            "ok": true,
            "derivation": {
                "variable": "x",
                "input": ["x", "≤", "-1250"],
                "steps": [{"after": ["x", "≤", "-1250"]}],
                "shade": ["-1250", "left", "closed"]
            }
        });
        let model_prob = json!({
            "answer": "x = 2",
            "show_as": "math",
            "response": {"kind": "isolated", "variable": "x"},
            "math": {"operation": "isolate", "statement": "1.5x+2=5", "prompt": "words"}
        });
        let model_res = json!({
            "ok": true,
            "derivation": {
                "variable": "x",
                "input": ["1.5x + 2", "=", "5"],
                "steps": [{"after": ["x", "=", "2"]}]
            }
        });
        let big_model_prob = json!({
            "answer": "x = 2",
            "show_as": "math",
            "response": {"kind": "isolated", "variable": "x"},
            "math": {"operation": "isolate", "statement": "1500x+2=3002", "prompt": "words"}
        });
        let big_model_res = json!({
            "ok": true,
            "derivation": {
                "variable": "x",
                "input": ["1500x + 2", "=", "3002"],
                "steps": [{"after": ["x", "=", "2"]}]
            }
        });

        let es_opts = |shade: JsonValue, model: Option<&str>, result: &JsonValue| {
            let mut o = json!({"language": "es", "sourceLanguage": "en", "numbers": es_numbers, "result": result, "shade": shade});
            if let Some(m) = model { o["model"] = json!(m); }
            o
        };
        let en_opts = |shade: JsonValue, model: Option<&str>, result: &JsonValue| {
            let mut o = json!({"language": "en", "sourceLanguage": "en", "numbers": es_numbers, "result": result, "shade": shade});
            if let Some(m) = model { o["model"] = json!(m); }
            o
        };

        // ES solutions
        for &(typed, expected) in &[
            ("x<=-1,25", "right"), ("x≤-1,25", "right"), ("-1,25>=x", "right"),
            ("x<=-1,250", "right"), ("x<=-5/4", "right"), ("x<=-1.25", "right"),
            ("2x<=-2,5", "isolated"), ("2x<=-2.500", "notYet"),
            ("x<=-1.250", "notYet"), ("x<=-1,250.5", "notYet"),
            ("x<=-1.250.25", "notYet"), ("x<=-1,5", "notYet"),
        ] {
            assert_eq!(
                grade_case(dec_prob.clone(), typed, es_opts(json!(["-1,25", "left", "closed"]), None, &dec_res)),
                Some(expected), "es dec sol {typed}"
            );
        }
        assert_eq!(grade_case(whole_prob.clone(), "x<=-3,0", es_opts(json!(["-3,0", "left", "closed"]), None, &whole_res)), Some("right"));
        assert_eq!(grade_case(thou_prob.clone(), "x<=-1.250", es_opts(json!(["-1.250", "left", "closed"]), None, &thou_res)), Some("right"));
        assert_eq!(grade_case(thou_prob.clone(), "x<=-1.250,0", es_opts(json!(["-1.250,0", "left", "closed"]), None, &thou_res)), Some("right"));
        assert_eq!(grade_case(thou_prob.clone(), "x<=-1,250", es_opts(json!(["-1.250", "left", "closed"]), None, &thou_res)), Some("notYet"));
        // ES endpoints
        assert_eq!(grade_case(dec_prob.clone(), "x<=-1,25", es_opts(json!(["-1,250", "left", "closed"]), None, &dec_res)), Some("right"));
        assert_eq!(grade_case(dec_prob.clone(), "x<=-1,25", es_opts(json!(["-1.250", "left", "closed"]), None, &dec_res)), Some("graph"));
        assert_eq!(grade_case(dec_prob.clone(), "x<=-1,25", es_opts(json!(["-1.250.25", "left", "closed"]), None, &dec_res)), Some("graph"));
        assert_eq!(grade_case(dec_prob.clone(), "x<=-1,25", es_opts(json!(["-5/4", "left", "closed"]), None, &dec_res)), Some("right"));
        // ES models
        for &(model, sol, expected) in &[
            ("1,5x+2=5", "x=2,0", "right"), ("1,5*x+2=5", "x=2", "right"),
            ("5=1,5x+2", "x=2", "right"), ("1{,}5x+2=5", "x=2", "right"),
            ("3/2x+2=5", "x=2", "right"), ("1,500x+2=5", "x=2", "right"),
            ("1.500x+2=5", "x=2", "model"), ("1,25x+2=5", "x=2", "model"),
        ] {
            assert_eq!(
                grade_case(model_prob.clone(), sol, es_opts(json!(null), Some(model), &model_res)),
                Some(expected), "es model {model} / {sol}"
            );
        }
        assert_eq!(grade_case(big_model_prob.clone(), "x=2", es_opts(json!(null), Some("1.500x+2=3002"), &big_model_res)), Some("right"));
        assert_eq!(grade_case(big_model_prob.clone(), "x=2", es_opts(json!(null), Some("1,500x+2=3002"), &big_model_res)), Some("model"));
        // EN & ES-no-table controls
        assert_eq!(grade_case(dec_prob.clone(), "x<=-1,25", en_opts(json!(["-5/4", "left", "closed"]), None, &dec_res)), Some("notYet"));
        assert_eq!(grade_case(dec_prob.clone(), "x<=-1,250", en_opts(json!(["-5/4", "left", "closed"]), None, &dec_res)), Some("notYet"));
        assert_eq!(grade_case(dec_prob.clone(), "x<=-1.25", en_opts(json!(["-1.250", "left", "closed"]), None, &dec_res)), Some("right"));
        assert_eq!(grade_case(thou_prob.clone(), "x<=-1,250", en_opts(json!(["-1,250", "left", "closed"]), None, &thou_res)), Some("right"));
        assert_eq!(grade_case(model_prob.clone(), "x=2", en_opts(json!(null), Some("1,5x+2=5"), &model_res)), Some("model"));
        assert_eq!(grade_case(model_prob.clone(), "x=2", en_opts(json!(null), Some("1.5x+2=5"), &model_res)), Some("right"));
        // Space-thousands controls (fr)
        let fr_marks = marks_in(Some(&fr_numbers), "fr");
        assert_eq!(localize_numeric_tokens("x <= -1 250,5", fr_marks.as_ref()), "x <= -1,250.5");
        assert_eq!(localize_numeric_tokens("x <= -1 1/4", fr_marks.as_ref()), "x <= -1 1/4");
        assert_eq!(localize_numeric_tokens("1 500x + 2 = 5", fr_marks.as_ref()), "1,500x + 2 = 5");
        assert_eq!(localize_numeric_tokens("x <= 1 250/3", fr_marks.as_ref()), "x <= 1 250/3");
        // Grouped decimal-comma in model
        let forecast_prob = json!({
            "answer": "u = -3/2",
            "show_as": "math",
            "response": {"kind": "isolated", "variable": "u"},
            "math": {"operation": "isolate", "statement": "1.5(u-0.5)=-3", "prompt": "words"}
        });
        let forecast_res = json!({
            "ok": true,
            "derivation": {
                "variable": "u",
                "input": ["1.5(u - 0.5)", "=", "-3"],
                "steps": [{"after": ["u", "=", "-3/2"]}]
            }
        });
        assert_eq!(grade_case(forecast_prob, "u=-1,5", es_opts(json!(null), Some("1,5(u-0,5)=-3"), &forecast_res)), Some("right"));
        // Mixed-dot endpoint rejected cleanly
        let es_marks = marks_in(Some(&es_numbers), "es");
        assert_eq!(localize_numeric_tokens("x <= -1.250,5", es_marks.as_ref()), "x <= -1,250.5");
        assert_eq!(localize_numeric_tokens("x <= -1.250.25", es_marks.as_ref()), "x <= -1.250.25");
        assert_eq!(read_endpoint_rational("-1.250.25", Some(&es_numbers), "es"), None);
    }
}

#[cfg(test)]
mod g9_grader_tests {
    use super::*;
    use serde_json::json;

    fn grade(problem: JsonValue, typed: &str, options: JsonValue) -> Option<String> {
        let req: GradeRequest = serde_json::from_value(json!({
            "problem": problem,
            "typed": typed,
            "options": options
        }))
        .expect("valid GradeRequest");
        grade_typed(&req).grade
    }

    #[test]
    fn scalar_key_accepts_single_letter_assignment_without_bypassing_response() {
        let prob = json!({"answer": "4"});
        assert_eq!(grade(prob.clone(), "x = 4", json!({})).as_deref(), Some("right"));
        assert_eq!(grade(prob.clone(), "x=4", json!({})).as_deref(), Some("right"));
        assert_eq!(grade(prob.clone(), "n = 4", json!({})).as_deref(), Some("right"));
        assert_eq!(grade(prob.clone(), "x = 5", json!({})).as_deref(), Some("notYet"));
        assert_eq!(grade(prob.clone(), "x = y = 4", json!({})).as_deref(), Some("notYet"));
        assert_eq!(grade(prob.clone(), "2x = 8", json!({})).as_deref(), Some("notYet"));
        assert_eq!(grade(prob.clone(), "x < 4", json!({})).as_deref(), Some("notYet"));
        assert_eq!(grade(prob, "x = 4, y = 2", json!({})).as_deref(), Some("notYet"));

        // Explicit response rules must NOT be bypassed
        let eq_prob = json!({
            "answer": "4",
            "response": {"kind": "integer"}
        });
        assert_eq!(grade(eq_prob.clone(), "x = 4", json!({})).as_deref(), Some("right"));
        assert_eq!(grade(eq_prob, "x = 8/2", json!({})).as_deref(), Some("integer"));
        let iso_prob = json!({
            "answer": "x = 4",
            "show_as": "math",
            "response": {"kind": "isolated", "variable": "x"}
        });
        assert_eq!(grade(iso_prob.clone(), "x = 4", json!({})).as_deref(), Some("right"));
        assert_eq!(grade(iso_prob.clone(), "y = 4", json!({})).as_deref(), Some("notYet"));
        assert_eq!(grade(iso_prob, "2x = 8", json!({})).as_deref(), Some("isolated"));
        let eq_form_prob = json!({
            "answer": "6n = 24",
            "show_as": "math",
            "response": {"kind": "equation", "form": "product", "variable": "n"}
        });
        assert_eq!(grade(eq_form_prob, "n = 4", json!({})).as_deref(), Some("equation"));

        // Fraction key with worked Writing::Fraction still enforces denominator rule
        let frac_prob = json!({"answer": "3/4"});
        let frac_opts = json!({
            "result": {
                "ok": true,
                "worked": {"kind": "written", "value": {"form": "fraction", "negative": false, "whole": null, "top": "3", "bottom": "4"}}
            }
        });
        assert_eq!(grade(frac_prob.clone(), "x = 3/4", frac_opts.clone()).as_deref(), Some("right"));
        assert_eq!(grade(frac_prob, "x = 6/8", frac_opts).as_deref(), Some("denominator"));
    }

    #[test]
    fn point_key_accepts_coordinate_assignments() {
        let bare = json!({"answer": "(3, 2)"});
        let math = json!({"answer": "(3, 2)", "show_as": "math"});
        let coord_opts = json!({
            "result": {"ok": true, "coordinates": {"vector": false, "parts": ["3", "2"]}}
        });
        let exact_opts = json!({
            "result": {"ok": true, "structure": "exact_point"}
        });
        for (prob, opts) in [
            (&bare, &json!({})),
            (&math, &json!({})),
            (&math, &coord_opts),
            (&math, &exact_opts),
        ] {
            for ok in ["(3, 2)", "x = 3, y = 2", "x=3, y=2", "y = 2, x = 3"] {
                assert_eq!(grade(prob.clone(), ok, opts.clone()).as_deref(), Some("right"), "accept {ok}");
            }
            for bad in ["x = 2, y = 3", "x = 3, y = 5", "x = 3, x = 2", "x = 3", "a = 3, b = 2"] {
                assert_eq!(grade(prob.clone(), bad, opts.clone()).as_deref(), Some("notYet"), "reject {bad}");
            }
        }
        // Vectors must never accept x = 3, y = 2
        let vec_opts = json!({
            "result": {"ok": true, "coordinates": {"vector": true, "parts": ["3", "2"]}}
        });
        assert_eq!(grade(math.clone(), "x = 3, y = 2", vec_opts).as_deref(), Some("notYet"));
        // Intervals must never accept x = 3, y = 2
        let iv_opts = json!({"result": {"ok": true, "region": true}});
        assert_eq!(grade(math, "x = 3, y = 2", iv_opts).as_deref(), Some("notYet"));
    }

    #[test]
    fn quotient_remainder_grades_exact_integers_and_spellings() {
        let prob = json!({"answer": "3 R 1"});
        let div_opts = json!({
            "result": {
                "ok": true,
                "worked": {"kind": "written", "value": {"form": "division", "quotient": "3", "remainder": "1"}}
            }
        });
        for opts in [json!({}), div_opts] {
            for ok in [
                "3 R 1",
                "3 remainder 1",
                "3R1",
                "3 r 1",
                "3 r. 1",
                "3 rem 1",
                "3 residuo 1",
                "3 resto 1",
            ] {
                assert_eq!(grade(prob.clone(), ok, opts.clone()).as_deref(), Some("right"), "accept {ok}");
            }
            for bad in ["3", "3 R 2", "4 R 1", "3.1", "3 R 1.0", "3 ratio 1"] {
                assert_eq!(grade(prob.clone(), bad, opts.clone()).as_deref(), Some("notYet"), "reject {bad}");
            }
        }
    }

    #[test]
    fn latex_fraction_sum_accepts_plain_slash_and_rejects_collapsed() {
        let prob = json!({
            "answer": r"\frac{1}{5} + \frac{1}{5} + \frac{1}{5}",
            "show_as": "math"
        });
        let expr_opts = json!({"result": {"ok": true, "structure": "expression"}});
        let worked_expr_opts = json!({
            "result": {
                "ok": true,
                "worked": {
                    "kind": "structured",
                    "value": {
                        "form": "expression",
                        "notation": {
                            "text": r"\frac{1}{5} + \frac{1}{5} + \frac{1}{5}",
                            "latex": r"\frac{1}{5} + \frac{1}{5} + \frac{1}{5}",
                            "precedence": 1,
                            "total": null,
                            "digits": null
                        }
                    }
                }
            }
        });
        for opts in [json!({}), expr_opts, worked_expr_opts] {
            for ok in [
                r"\frac{1}{5} + \frac{1}{5} + \frac{1}{5}",
                "1/5 + 1/5 + 1/5",
                "1/5+1/5+1/5",
            ] {
                assert_eq!(grade(prob.clone(), ok, opts.clone()).as_deref(), Some("right"), "accept {ok}");
            }
            for bad in ["3/5", "1/5 + 2/5", "2/10 + 1/5 + 1/5", "1/5 + 1/5", "1/5 - 1/5 + 1/5"] {
                assert_eq!(grade(prob.clone(), bad, opts.clone()).as_deref(), Some("notYet"), "reject {bad}");
            }
        }
    }

    #[test]
    fn plain_fraction_equivalence_preserved_and_division_operator_refused() {
        for (key, ok_inputs) in [
            ("1", &["5/5", "1/1"][..]),
            ("6", &["24/4", "12/2"][..]),
            ("12", &["36/3"][..]),
            ("20", &["40/2"][..]),
            ("2", &["8/4", "2/1"][..]),
            ("3", &["3/1"][..]),
            ("-2", &["-2/1"][..]),
            ("48", &["48/1", "96/2", "96 / 2", "96/2 cm"][..]),
            ("0", &["0/5"][..]),
        ] {
            let prob = json!({"answer": key, "unit": {"en": "cm"}});
            for input in ok_inputs {
                let p = if input.ends_with(" cm") {
                    prob.clone()
                } else {
                    json!({"answer": key})
                };
                assert_eq!(grade(p, input, json!({})).as_deref(), Some("right"), "key={key} input={input}");
            }
        }

        // Asking for x accepts x = 96/2; labelled key x = 4 accepts bare 8/2.
        let asked_x = json!({"answer": "48", "text": {"en": "What is x?"}});
        assert_eq!(grade(asked_x, "x = 96/2", json!({})).as_deref(), Some("right"));
        let labelled = json!({
            "answer": "x = 4",
            "show_as": "math"
        });
        let labelled_opts = json!({
            "result": {
                "ok": true,
                "worked": {"kind": "comparison", "value": {"left": {"x": "1"}, "op": "=", "right": {"": "4"}}}
            }
        });
        assert_eq!(grade(labelled.clone(), "8/2", labelled_opts.clone()).as_deref(), Some("right"));
        assert_eq!(grade(labelled.clone(), "8 / 2", labelled_opts.clone()).as_deref(), Some("right"));
        assert_eq!(grade(labelled.clone(), r"\frac{8}{2}", labelled_opts.clone()).as_deref(), Some("right"));
        assert_eq!(grade(labelled.clone(), "x+3=7", json!({
            "result": {
                "ok": true,
                "derivation": {"variable": "x", "input": ["x + 3", "=", "7"], "steps": [{"after": ["x", "=", "4"]}]},
                "worked": {"kind": "comparison", "value": {"left": {"x": "1"}, "op": "=", "right": {"": "4"}}}
            }
        })).as_deref(), Some("right"));
        for bad in ["8 ÷ 2", r"8 \div 2", "7-3", "2*2", "$4", "400%"] {
            assert_eq!(grade(labelled.clone(), bad, labelled_opts.clone()).as_deref(), Some("notYet"), "labelled bad={bad}");
        }

        // Real Comparison (Line) without response preserves equivalent equations, even with "standard form" in words.
        let line_opts = json!({
            "result": {
                "ok": true,
                "worked": {"kind": "comparison", "value": {"left": {"y": "1"}, "op": "=", "right": {"x": "3", "": "-1"}}}
            }
        });
        let line_prob = json!({"answer": "y = 3x - 1", "show_as": "math", "text": {"en": "Write its equation."}});
        for ok in ["y=3x-1", "3x-y=1", "2y=6x-2", "y-2=3(x-1)"] {
            assert_eq!(grade(line_prob.clone(), ok, line_opts.clone()).as_deref(), Some("right"), "line ok={ok}");
        }
        assert_eq!(grade(line_prob, "y=3x+1", line_opts.clone()).as_deref(), Some("notYet"));
        let std_words = json!({"answer": "3x - y = 1", "show_as": "math", "text": {"en": "Write its equation in standard form."}});
        assert_eq!(grade(std_words, "y=3x-1", line_opts).as_deref(), Some("right"));

        // Literal equation without response preserves equivalent forms.
        let lit_opts = json!({
            "result": {
                "ok": true,
                "worked": {"kind": "comparison", "value": {"left": {"y": "1"}, "op": "=", "right": {"x": "-3/2", "": "7/2"}}}
            }
        });
        let lit_prob = json!({"answer": "y = 7/2 - 3x/2", "show_as": "math", "text": {"en": "Solve 3x + 2y = 7 for y."}});
        for ok in ["y=(7-3x)/2", "2y=7-3x", "3x+2y=7"] {
            assert_eq!(grade(lit_prob.clone(), ok, lit_opts.clone()).as_deref(), Some("right"), "lit ok={ok}");
        }
        assert_eq!(grade(lit_prob, "y=7-3x", lit_opts).as_deref(), Some("notYet"));

        // Comparison inequality without response preserves equivalent inequalities.
        let ineq_opts = json!({
            "result": {
                "ok": true,
                "worked": {"kind": "comparison", "value": {"left": {"w": "4", "": "5"}, "op": "≥", "right": {"": "33"}}}
            }
        });
        let ineq_prob = json!({"answer": "4w + 5 >= 33", "show_as": "math"});
        for ok in ["33<=4w+5", "4w>=28", "w>=7"] {
            assert_eq!(grade(ineq_prob.clone(), ok, ineq_opts.clone()).as_deref(), Some("right"), "ineq ok={ok}");
        }
        for bad in ["w>7", "w<=7"] {
            assert_eq!(grade(ineq_prob.clone(), bad, ineq_opts.clone()).as_deref(), Some("notYet"), "ineq bad={bad}");
        }

        // Scoped Path 4c variable labels from prompt (EN & ES).
        let es_lbl = json!({"answer": "4", "text": {"en": "Resuelve x + 3 = 7. ¿Cuánto vale x?"}});
        assert_eq!(grade(es_lbl.clone(), "x=4", json!({})).as_deref(), Some("right"));
        assert_eq!(grade(es_lbl, "y=4", json!({})).as_deref(), Some("notYet"));
        let for_friends = json!({"answer": "4", "text": {"en": "Ana buys gifts for n friends. She has 7 gifts and gives 3 away. How many are left? Call it g."}});
        assert_eq!(grade(for_friends.clone(), "4", json!({})).as_deref(), Some("right"));
        assert_eq!(grade(for_friends.clone(), "g=4", json!({})).as_deref(), Some("right"));
        assert_eq!(grade(for_friends, "n=4", json!({})).as_deref(), Some("notYet"));
        let no_var = json!({"answer": "4", "text": {"en": "Ana has 7 pens and gives 3 away. How many are left?"}});
        assert_eq!(grade(no_var.clone(), "4", json!({})).as_deref(), Some("right"));
        assert_eq!(grade(no_var, "q=4", json!({})).as_deref(), Some("notYet"));

        // Division operator (÷ / \div) and unevaluated expressions stay rejected.
        for bad in ["96÷2", "96 \\div 2", "6*8", "40+8", "97/2", "48/0"] {
            assert_eq!(grade(json!({"answer": "48"}), bad, json!({})).as_deref(), Some("notYet"), "bad={bad}");
        }
        assert_eq!(grade(json!({"answer": "5/4"}), "10÷8", json!({})).as_deref(), Some("notYet"));
        assert_eq!(grade(json!({"answer": "48", "text": {"en": "What is x?"}}), "x = 96 ÷ 2", json!({})).as_deref(), Some("notYet"));

        // Prompt-substring wording must NOT block equivalent answers when `response` is omitted.
        let no_req = json!({"answer": "5/4", "text": {"en": "Write a fraction equal to 5/4 (need not be in lowest terms)."}});
        assert_eq!(grade(no_req.clone(), "10/8", json!({})).as_deref(), Some("right"));
        assert_eq!(grade(no_req, "1.25", json!({})).as_deref(), Some("right"));

        // Explicit response rules still enforce simplified fraction and integer strictly.
        let simp = json!({"answer": "8/77", "show_as": "fraction", "response": {"kind": "fraction", "simplified": true}});
        assert_eq!(grade(simp.clone(), "8/77", json!({})).as_deref(), Some("right"));
        assert_eq!(grade(simp.clone(), r"\frac{8}{77}", json!({})).as_deref(), Some("right"));
        assert_eq!(grade(simp, "32/308", json!({})).as_deref(), Some("simplify"));
        let int_only = json!({"answer": "2", "show_as": "integer", "response": {"kind": "integer"}});
        assert_eq!(grade(int_only, "14/7", json!({})).as_deref(), Some("integer"));
    }

    #[test]
    fn point_slope_and_center_radius_equation_grading() {
        let ps = json!({
            "answer": "y - 2 = 3(x - 1)",
            "show_as": "math",
            "response": {"kind": "equation", "form": "point_slope", "variable": "y"}
        });
        for ok in ["y - 2 = 3(x - 1)", "3(x - 1) = y - 2", "y-2=3(x-1)"] {
            assert_eq!(grade(ps.clone(), ok, json!({})).as_deref(), Some("right"), "ps ok={ok}");
        }
        for wrong_form in ["y - 5 = 3(x - 2)", "y = 3x - 1", "3x - y = 1", "y - 2 = 3x - 3"] {
            assert_eq!(grade(ps.clone(), wrong_form, json!({})).as_deref(), Some("equation"), "ps form={wrong_form}");
        }
        for wrong_val in ["y - 1 = 3(x - 2)", "y + 2 = 3(x + 1)", "x = 1"] {
            assert_eq!(grade(ps.clone(), wrong_val, json!({})).as_deref(), Some("notYet"), "ps bad={wrong_val}");
        }

        // Default mathematical equivalence preserved when response is omitted.
        let ps_default = json!({"answer": "y - 2 = 3(x - 1)", "show_as": "math"});
        assert_eq!(grade(ps_default.clone(), "y - 5 = 3(x - 2)", json!({})).as_deref(), Some("right"));
        assert_eq!(grade(ps_default, "y = 3x - 1", json!({})).as_deref(), Some("right"));

        let cr = json!({
            "answer": "(x - 2)^2 + (y + 3)^2 = 25",
            "show_as": "math",
            "response": {"kind": "equation", "form": "center_radius"}
        });
        for ok in ["(x - 2)^2 + (y + 3)^2 = 25", "(y + 3)^2 + (x - 2)^2 = 25", "25 = (x - 2)^2 + (y + 3)^2", "(x - 2)^2 + (y + 3)^2 = 5^2"] {
            assert_eq!(grade(cr.clone(), ok, json!({})).as_deref(), Some("right"), "cr ok={ok}");
        }
        for wrong_form in ["x^2 + y^2 - 4x + 6y - 12 = 0", "(x - 2)^2 + (y + 3)^2 - 25 = 0", "2(x - 2)^2 + 2(y + 3)^2 = 50"] {
            assert_eq!(grade(cr.clone(), wrong_form, json!({})).as_deref(), Some("equation"), "cr form={wrong_form}");
        }
        for wrong_val in ["(x + 2)^2 + (y - 3)^2 = 25", "(x - 2)^2 + (y + 3)^2 = 5"] {
            assert_eq!(grade(cr.clone(), wrong_val, json!({})).as_deref(), Some("notYet"), "cr bad={wrong_val}");
        }

        // Default mathematical equivalence preserved when response is omitted.
        let cr_default = json!({"answer": "(x - 2)^2 + (y + 3)^2 = 25", "show_as": "math"});
        assert_eq!(grade(cr_default.clone(), "x^2 + y^2 - 4x + 6y - 12 = 0", json!({})).as_deref(), Some("right"));
        assert_eq!(grade(cr_default, "2(x - 2)^2 + 2(y + 3)^2 = 50", json!({})).as_deref(), Some("right"));
    }
}
