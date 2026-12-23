use math_engine_core::algebra::Sparse;
use math_engine_core::expression::{polynomial_family_student, same_shape, same_terms};
use math_engine_core::logic::logic;
use math_engine_core::text::same_math;
use math_engine_core::{
    Coordinates, Expression, Matrix, Poly, Rational, Region, Structured, Value, Writing,
};
use serde_json::Value as JsonValue;

use crate::algebra::{
    algebra_equiv, has_disallowed_algebra_chars, normalize_math, reverse_op, split_relation,
};
use crate::numbers::{
    empty_answer, expand_superscripts, has_currency_degree_or_percent, localize_numeric_tokens,
    marks_in, parse_quotient_remainder, read_endpoint_rational, same_fraction_sum, split_top,
    written_number, NumForm,
};
use crate::types::{GradeOptions, GradeProblem, GradeResult, MathTask};

pub const CHOICE_LETTERS: &str = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/// If `text` is a bare parenthesized numeric/expression tuple `(a, b)` or `(a, b, c)`
/// (not an interval containing infinity or union), return its arity (`2` or `3`).
pub fn point_tuple_dims(text: &str) -> Option<usize> {
    let t = crate::algebra::strip_outer_math_delimiters(text)
        .replace("\\left", "")
        .replace("\\right", "");
    let inner = t.trim().strip_prefix('(')?.strip_suffix(')')?;
    if inner.contains(['(', ')', '∞', '∪']) || inner.contains("\\infty") || inner.contains("\\cup") {
        return None;
    }
    let parts = split_top(inner, false);
    matches!(parts.len(), 2 | 3).then_some(parts.len())
}

/// Convert coordinate assignments like `x = 3, y = 2` (or `y = 2, x = 3`) into a canonical
/// parenthesized tuple `(3, 2)` for matching against a point key of dimension `dims` (2 or 3).
/// Rejects duplicate axes, wrong/missing axes, extra axes, and currency/degree/percent marks.
pub fn assigned_point_tuple(text: &str, dims: usize) -> Option<String> {
    let axes: &[char] = match dims {
        2 => &['x', 'y'],
        3 => &['x', 'y', 'z'],
        _ => return None,
    };
    if text.len() > 512 || has_currency_degree_or_percent(text) {
        return None;
    }
    let s = crate::algebra::strip_outer_math_delimiters(text);
    let raw_items = split_top(s, true);
    let items: Vec<String> = if raw_items.len() == 1 {
        let one = raw_items[0].as_str();
        // Accept "x = 3 and y = 2" (never "or").
        if let Some((a, b)) = one.split_once(" and ").or_else(|| one.split_once(" y ")) {
            vec![a.trim().to_string(), b.trim().to_string()]
        } else {
            raw_items
        }
    } else {
        raw_items
    };
    if items.len() != dims {
        return None;
    }
    let mut coords: Vec<Option<String>> = vec![None; dims];
    for item in items {
        let (lhs, op, rhs) = split_relation(&item)?;
        if op != "=" {
            return None;
        }
        let l = lhs.trim();
        let mut chars = l.chars();
        let (Some(ch), None) = (chars.next(), chars.next()) else {
            return None;
        };
        let slot = axes.iter().position(|&a| a == ch)?;
        if coords[slot].is_some() {
            return None;
        }
        let val = rhs.trim();
        if val.is_empty() {
            return None;
        }
        coords[slot] = Some(val.to_string());
    }
    let ordered: Vec<String> = coords.into_iter().collect::<Option<Vec<String>>>()?;
    Some(format!("({})", ordered.join(", ")))
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct IsolatedRel {
    pub sign: &'static str,
    pub value: Rational,
}

/// Parse an isolated single-variable relation like `x = 4`, `4 = x`, `t >= -3/2`, `-3/2 <= t`.
/// Always normalizes so `variable` is on the left. Rejects currency, degree, percent, and oversized text.
pub fn isolated_relation(text: &str, variable: &str) -> Option<IsolatedRel> {
    if text.len() > 512 || has_currency_degree_or_percent(text) {
        return None;
    }
    let norm = math_engine_core::linear::normalize_latex_relation(text);
    let (lhs, op, rhs) = split_relation(&norm)?;
    if lhs != variable && rhs != variable {
        return None;
    }
    let swap = rhs == variable;
    let num_str = if swap { &lhs } else { &rhs };
    let trimmed_num = num_str.trim();
    // Unwrap outer parens left by normalize_latex_relation around \frac{a}{b} -> ((a)/(b)).
    let unwrapped = trimmed_num
        .strip_prefix('(')
        .and_then(|r| r.strip_suffix(')'))
        .unwrap_or(trimmed_num)
        .trim();
    if unwrapped.contains(['(', ')', '+', '*', '÷']) || unwrapped.contains("\\div") {
        return None;
    }
    if unwrapped.trim_start_matches(['-', '−']).contains(['-', '−']) {
        return None;
    }
    let num = written_number(unwrapped)?;
    if num.sign.is_some() || num.form == NumForm::Percent {
        return None;
    }
    Some(IsolatedRel {
        sign: if swap { reverse_op(op) } else { op },
        value: num.value,
    })
}

/// Check that a student's equation/inequality model matches the original problem statement
/// without already being solved/isolated.
pub fn model_matches(text: &str, input: &[String], variable: &str) -> bool {
    if text.len() > 512 || has_currency_degree_or_percent(text) {
        return false;
    }
    if isolated_relation(text, variable).is_some() {
        return false;
    }
    let joined = input.join(" ");
    let (Some((ml, mop, mr)), Some((ol, oop, or))) =
        (split_relation(text), split_relation(&joined))
    else {
        return false;
    };
    let side_ok = |expr: &str, given: &str| -> bool {
        // Must have the same letter set and be algebraically equivalent
        let el = extract_vars(expr);
        let gl = extract_vars(given);
        if el != gl {
            return false;
        }
        algebra_equiv(expr, given, None, true, false) == Some(true)
    };
    (mop == oop && side_ok(&ml, &ol) && side_ok(&mr, &or))
        || (mop == reverse_op(oop) && side_ok(&ml, &or) && side_ok(&mr, &ol))
}

fn extract_vars(s: &str) -> std::collections::BTreeSet<char> {
    let mut set = std::collections::BTreeSet::new();
    let norm = normalize_math(s, false);
    for ch in norm.chars() {
        if ch.is_ascii_alphabetic() {
            set.insert(ch);
        }
    }
    set
}

pub fn ray_matches(
    shade: Option<&[String]>,
    expected: Option<&JsonValue>,
    numbers: Option<&JsonValue>,
    lang: &str,
) -> bool {
    let (Some(got), Some(exp)) = (shade, expected.and_then(JsonValue::as_array)) else {
        return false;
    };
    if got.len() != 3 || exp.len() != 3 {
        return false;
    }
    let (Some(exp_dir), Some(exp_end)) = (exp[1].as_str(), exp[2].as_str()) else {
        return false;
    };
    if got[1] != exp_dir || got[2] != exp_end {
        return false;
    }
    let Some(got_at) = read_endpoint_rational(&got[0], numbers, lang) else {
        return false;
    };
    let exp_str = match &exp[0] {
        JsonValue::String(s) => s.clone(),
        JsonValue::Number(n) => n.to_string(),
        _ => return false,
    };
    let Some(exp_at) = Rational::parse_written(&exp_str).ok() else {
        return false;
    };
    got_at == exp_at
}

fn normalize_statement_compact(s: &str) -> String {
    let mut out = s.replace('÷', "/");
    for (from, to) in [
        ("−", "-"),
        ("–", "-"),
        ("\\leq", "≤"),
        ("\\geq", "≥"),
        ("\\le", "≤"),
        ("\\ge", "≥"),
        ("<=", "≤"),
        (">=", "≥"),
        ("\\times", "*"),
        ("×", "*"),
        ("\\cdot", "*"),
        ("·", "*"),
        ("\\left", ""),
        ("\\right", ""),
    ] {
        out = out.replace(from, to);
    }
    out.chars().filter(|c| !c.is_whitespace()).collect()
}

/// Grade a linear equation/inequality isolate task including model, meaning, and number-line shade.
pub fn linear_grade(
    task: &MathTask,
    required: &IsolatedRel,
    variable: &str,
    options: &GradeOptions,
) -> &'static str {
    let Some(result) = &options.result else {
        return "notYet";
    };
    let Some(d) = result.derivation.as_ref().and_then(JsonValue::as_object) else {
        return "notYet";
    };
    if !result.is_ok() || d.get("variable").and_then(JsonValue::as_str) != Some(variable) {
        return "notYet";
    }
    let Some(steps) = d.get("steps").and_then(JsonValue::as_array) else {
        return "notYet";
    };
    if steps.is_empty() {
        return "notYet";
    }
    let Some(input_arr) = d.get("input").and_then(JsonValue::as_array) else {
        return "notYet";
    };
    let input: Vec<String> = input_arr
        .iter()
        .filter_map(JsonValue::as_str)
        .map(String::from)
        .collect();
    if input.len() != input_arr.len() {
        return "notYet";
    }
    let stmt = task.statement.as_deref().unwrap_or("");
    if normalize_statement_compact(stmt) != normalize_statement_compact(&input.concat()) {
        return "notYet";
    }
    let Some(last_after) = steps
        .last()
        .and_then(|s| s.get("after"))
        .and_then(JsonValue::as_array)
    else {
        return "notYet";
    };
    let after_joined = last_after
        .iter()
        .filter_map(JsonValue::as_str)
        .collect::<Vec<_>>()
        .join(" ");
    let Some(end) = isolated_relation(&after_joined, variable) else {
        return "notYet";
    };
    if end.sign != required.sign || end.value != required.value {
        return "notYet";
    }
    let lang = options.language.as_deref().unwrap_or("en");
    let marks = marks_in(options.numbers.as_ref(), lang);
    let model_plain = options
        .model
        .as_deref()
        .map(|m| localize_numeric_tokens(m, marks.as_ref()));
    if let Some(prompt) = task.prompt.as_deref() {
        if prompt != "symbols" {
            let m = model_plain.as_deref().unwrap_or("");
            if !model_matches(m, &input, variable) {
                return "model";
            }
        }
        if prompt == "tickets" && options.meaning.as_deref() != Some("price") {
            return "meaning";
        }
        if prompt == "temperature" && options.meaning.as_deref() != Some("rate") {
            return "meaning";
        }
    }
    if task.graph == Some(true)
        && !ray_matches(
            options.shade.as_deref(),
            d.get("shade"),
            options.numbers.as_ref(),
            lang,
        )
    {
        return "graph";
    }
    "right"
}

/// Extract the choice list for a problem in the active language.
pub fn choices_of(problem: &GradeProblem, lang: &str) -> Vec<String> {
    let Some(raw) = &problem.choices else {
        return vec![];
    };
    let arr = match raw {
        JsonValue::Array(a) => a,
        JsonValue::Object(map) => match map
            .get(lang)
            .or_else(|| map.get("en"))
            .or_else(|| map.values().next())
        {
            Some(JsonValue::Array(a)) => a,
            _ => return vec![],
        },
        _ => return vec![],
    };
    arr.iter()
        .filter_map(|v| match v {
            JsonValue::String(s) => Some(s.clone()),
            JsonValue::Number(n) => Some(n.to_string()),
            JsonValue::Object(m) => m
                .get(lang)
                .or_else(|| m.get("en"))
                .or_else(|| m.values().next())
                .and_then(JsonValue::as_str)
                .map(String::from),
            _ => None,
        })
        .collect()
}

/// Compute the canonical choice letter(s) corresponding to `answer_text` in `choices` (mirrors `chosenLetters`).
pub fn chosen_letters(choices: &[String], answer_text: &str, form: &str) -> String {
    if choices.is_empty() {
        return String::new();
    }
    let find_matches = |item: &str| -> Vec<usize> {
        let mut hits = Vec::new();
        for (i, choice) in choices.iter().enumerate() {
            let letter = CHOICE_LETTERS.as_bytes().get(i).map(|b| (*b as char).to_string());
            let same = letter
                .as_deref()
                .is_some_and(|l| item.trim().eq_ignore_ascii_case(l))
                || match form {
                    "math" => same_math(item, choice),
                    _ => {
                        math_engine_core::text::as_read(item)
                            == math_engine_core::text::as_read(choice)
                            && math_engine_core::text::capitals_agree(item, choice)
                    }
                };
            if same {
                hits.push(i);
            }
        }
        hits
    };
    // First check if the entire answer string matches a single choice directly (e.g. a sequence "2, 3").
    let whole_hits = find_matches(answer_text);
    if whole_hits.len() == 1 {
        return CHOICE_LETTERS
            .chars()
            .nth(whole_hits[0])
            .map(|c| c.to_string())
            .unwrap_or_default();
    }
    let items = crate::numbers::items_stated(answer_text);
    if items.is_empty() {
        return String::new();
    }
    let mut picked = Vec::with_capacity(items.len());
    for item in &items {
        let hits = find_matches(item);
        if hits.len() != 1 {
            return String::new();
        }
        picked.push(hits[0]);
    }
    picked
        .into_iter()
        .filter_map(|i| CHOICE_LETTERS.chars().nth(i))
        .map(|c| c.to_string())
        .collect::<Vec<_>>()
        .join(", ")
}

/// Match unbounded limit answers (`∞`, `-∞`, `infinity`, `-infinity`, `\infty`) and `does not exist` / `DNE`.
pub fn match_limit_answer(key: &str, student: &str) -> Option<bool> {
    if student.len() > 512 {
        return None;
    }
    let norm = |s: &str| -> String {
        s.trim()
            .replace("\\(", "")
            .replace("\\)", "")
            .replace("\\infty", "∞")
            .replace(['−', '–'], "-")
            .split_whitespace()
            .collect::<Vec<_>>()
            .join(" ")
            .to_lowercase()
    };
    let k = norm(key);
    let compact_k: String = k.chars().filter(|c| !c.is_whitespace()).collect();
    if matches!(compact_k.as_str(), "∞" | "+∞" | "-∞") {
        if has_currency_degree_or_percent(student) {
            return Some(false);
        }
        let s = norm(student);
        let compact_s: String = s.chars().filter(|c| !c.is_whitespace()).collect();
        let want_neg = compact_k.starts_with('-');
        let ok = if want_neg {
            matches!(
                compact_s.as_str(),
                "-∞" | "-inf" | "-infinity" | "-infinito"
            )
        } else {
            matches!(
                compact_s.as_str(),
                "∞" | "+∞" | "inf" | "+inf" | "infinity" | "+infinity" | "infinito" | "+infinito"
            )
        };
        return Some(ok);
    }
    let is_dne = |s: &str| {
        let low = math_engine_core::text::unwrapped(s, math_engine_core::text::WORDS)
            .trim()
            .trim_end_matches('.')
            .to_lowercase();
        matches!(
            low.as_str(),
            "does not exist" | "dne" | "no existe" | "undefined" | "indefinido"
        )
    };
    if is_dne(key) {
        return Some(is_dne(student));
    }
    None
}

/// Match a `Region` or `Interval` (from `worked` if available, or parsed from `key`).
pub fn match_region(
    worked: Option<&Value>,
    key: &str,
    student: &str,
    isolate_var: Option<char>,
) -> Option<bool> {
    if student.len() > 512 || has_currency_degree_or_percent(student) {
        return Some(false);
    }
    let mut region = match worked {
        Some(Value::Region(r)) => r.clone(),
        Some(Value::Interval(iv)) => Region::from_interval(iv, isolate_var.unwrap_or('x')),
        _ => Region::parse_text(key, isolate_var)?,
    };
    if let Some(v) = isolate_var {
        region = region.renamed(v);
    }
    Some(region.matches(student))
}

/// Match matrix, coordinates, point, vector, clock, or ratio from `worked` or legacy adapter fields.
pub fn match_typed_object(result: &GradeResult, worked: Option<&Value>, student: &str) -> Option<bool> {
    if !result.is_ok() {
        return None;
    }
    // Matrix
    if let Some(Value::Matrix(m)) = worked {
        if has_currency_degree_or_percent(student) {
            return Some(false);
        }
        return Some(m.matches(student));
    }
    if let Some(rows) = &result.matrix {
        if has_currency_degree_or_percent(student) {
            return Some(false);
        }
        let parsed: Option<Vec<Vec<Rational>>> = rows
            .iter()
            .map(|r| {
                r.iter()
                    .map(|c| {
                        let s = match c {
                            JsonValue::String(s) => s.clone(),
                            JsonValue::Number(n) => n.to_string(),
                            _ => return None,
                        };
                        Rational::parse_written(&s).ok()
                    })
                    .collect()
            })
            .collect();
        if let Some(data) = parsed {
            if let Ok(m) = Matrix::new(data) {
                return Some(m.matches(student));
            }
        }
        return Some(false);
    }

    // Coordinates / Point / Vector (including single-element Set([Point]))
    let coord = match worked {
        Some(Value::Point(_) | Value::Vector(_) | Value::Coordinates(_)) => {
            Coordinates::from_value(worked.unwrap()).ok()
        }
        Some(Value::Set(items)) if items.len() == 1 && matches!(items[0], Value::Point(_)) => {
            Coordinates::from_value(&items[0]).ok()
        }
        _ => result.coordinates.as_ref().and_then(|c| {
            let parts: Option<Vec<Rational>> = c
                .parts
                .iter()
                .map(|p| {
                    let s = match p {
                        JsonValue::String(s) => s.clone(),
                        JsonValue::Number(n) => n.to_string(),
                        _ => return None,
                    };
                    Rational::parse_written(&s).ok()
                })
                .collect();
            Some(Coordinates {
                vector: c.vector,
                parts: parts?,
            })
        }),
    };
    if let Some(c) = coord {
        if has_currency_degree_or_percent(student) {
            return Some(false);
        }
        if c.matches(student) {
            return Some(true);
        }
        if !c.vector {
            if let Some(tuple) = assigned_point_tuple(student, c.parts.len()) {
                return Some(c.matches(&tuple));
            }
        }
        return Some(false);
    }

    // Division with quotient and remainder (Written)
    if let Some(Value::Written(Writing::Division {
        quotient,
        remainder,
    })) = worked
    {
        if has_currency_degree_or_percent(student) {
            return Some(false);
        }
        if !quotient.is_integer() || !remainder.is_integer() {
            return Some(false);
        }
        return Some(
            parse_quotient_remainder(student)
                .is_some_and(|(q, r)| q == *quotient.numer() && r == *remainder.numer()),
        );
    }

    // Clock & Ratio (Written)
    if let Some(Value::Written(w @ (Writing::Time { .. } | Writing::Ratio { .. }))) = worked {
        return Some(w.matches(student));
    }
    if let Some(clk) = &result.clock {
        // Reconstruct a clock via Writing::new("Time", ...) using minutes/style
        let mins = clk.minutes.rem_euclid(1440);
        let h = mins / 60;
        let m = mins % 60;
        let args = match clk.style.as_str() {
            "24" => vec![
                Value::Text(format!("{h:02}:{m:02}")),
                Value::Text("24".into()),
            ],
            "12" => {
                let (h12, ap) = if h == 0 {
                    (12, "a.m.")
                } else if h < 12 {
                    (h, "a.m.")
                } else if h == 12 {
                    (12, "p.m.")
                } else {
                    (h - 12, "p.m.")
                };
                vec![Value::Text(format!("{h12}:{m:02} {ap}"))]
            }
            _ => {
                let h12 = if h % 12 == 0 { 12 } else { h % 12 };
                vec![Value::Text(format!("{h12}:{m:02}"))]
            }
        };
        if let Ok(w) = Writing::new("Time", &args) {
            return Some(w.matches(student));
        }
        return Some(false);
    }
    if let Some(ratio_vals) = &result.ratio {
        let parts: Option<Vec<Value>> = ratio_vals
            .iter()
            .map(|v| {
                let s = match v {
                    JsonValue::String(s) => s.clone(),
                    JsonValue::Number(n) => n.to_string(),
                    _ => return None,
                };
                Some(Value::Rational(Rational::parse_written(&s).ok()?))
            })
            .collect();
        if let Some(args) = parts {
            if let Ok(w) = Writing::new("Ratio", &args) {
                return Some(w.matches(student));
            }
        }
        return Some(false);
    }
    None
}

/// Strip a single trailing or leading free integration constant `+ C` / `C + ...` / `C - ...`.
fn strip_constant_of_integration<'a>(s: &'a str, vars: &[String]) -> Option<String> {
    let clean = expand_superscripts(s)
        .replace(['−', '–', '—'], "-")
        .trim()
        .to_string();
    let is_const = |c: char| matches!(c, 'c' | 'C' | 'k' | 'K') && !vars.iter().any(|v| v == &c.to_string());
    // Trailing `+ C`
    if let Some(last) = clean.chars().last() {
        if is_const(last) {
            let before = clean[..clean.len() - last.len_utf8()].trim_end();
            if let Some(body) = before.strip_suffix('+') {
                let body = body.trim();
                if !body.is_empty() {
                    return Some(body.to_string());
                }
            }
        }
    }
    // Leading `C + ...` or `C - ...`
    if let Some(first) = clean.chars().next() {
        if is_const(first) {
            let after = clean[first.len_utf8()..].trim_start();
            if let Some(rest) = after.strip_prefix('+') {
                let rest = rest.trim();
                if !rest.is_empty() {
                    return Some(rest.to_string());
                }
            } else if let Some(rest) = after.strip_prefix('-') {
                let rest = rest.trim();
                if !rest.is_empty() {
                    return Some(format!("-{rest}"));
                }
            }
        }
    }
    None
}

/// Match structured types (`expression`, `vertex`, `standard`, `divided`, `sigma`, `integral`,
/// `exact_point`, `exact_vector`, `formula`, `periodic`, `primitive`, `pieces`, `groups`).
pub fn structured_fits(
    kind: &str,
    answer: &str,
    student: &str,
    form: &str,
    result: &GradeResult,
    worked: Option<&Value>,
) -> bool {
    if answer.len() > 2048 || student.len() > 2048 {
        return false;
    }
    // Extract inner Structured value if present (including single-element Set([ExactPoint]))
    let inner_struct: Option<&Structured> = match worked {
        Some(Value::Structured(s)) => Some(s.as_ref()),
        Some(Value::Set(items)) if items.len() == 1 => match &items[0] {
            Value::Structured(s) => Some(s.as_ref()),
            _ => None,
        },
        _ => None,
    };

    match kind {
        "expression" => {
            if let Some(Structured::Expression { notation }) = inner_struct {
                return notation.matches(&normalize_math(student, false))
                    || same_fraction_sum(student, &notation.text);
            }
            let norm_a = normalize_math(answer, false);
            let norm_s = normalize_math(student, false);
            let expr = Expression {
                text: norm_a.clone(),
                latex: norm_a,
                precedence: 0,
                total: None,
                digits: None,
            };
            expr.matches(&norm_s)
                || same_shape(answer, student)
                || same_fraction_sum(student, answer)
        }
        "vertex" => {
            if let Some(s @ Structured::Vertex { .. }) = inner_struct {
                return s.matches(&normalize_math(student, false));
            }
            same_terms(&normalize_math(answer, false), &normalize_math(student, false))
        }
        "standard" => {
            if let Some(s @ Structured::Standard { .. }) = inner_struct {
                return s.matches(&normalize_math(student, false));
            }
            // Fallback: check equivalence AND standard form via core presentation::standard
            let nk = normalize_math(answer, false);
            let ns = normalize_math(student, false);
            if algebra_equiv(&ns, &nk, None, false, false) != Some(true) {
                return false;
            }
            Sparse::read(&nk).is_ok_and(|p| Structured::Standard { whole: p }.matches(&ns))
        }
        "divided" => {
            if has_disallowed_algebra_chars(student) {
                return false;
            }
            let ns = normalize_math(student, false);
            if let Some(s @ Structured::Divided { .. }) = inner_struct {
                return s.matches(&ns);
            }
            if let Some(parts) = &result.division {
                if parts.len() == 3 {
                    let read_poly = |s: &str| -> Option<Poly> {
                        let sp = Sparse::read(&normalize_math(s, false)).ok()?;
                        let var = sp.variables().into_iter().next().unwrap_or('x');
                        sp.univariate(var).ok()
                    };
                    if let (Some(q), Some(r), Some(d)) =
                        (read_poly(&parts[0]), read_poly(&parts[1]), read_poly(&parts[2]))
                    {
                        return Structured::Divided {
                            quotient: q,
                            remainder: r,
                            by: d,
                        }
                        .matches(&ns);
                    }
                }
            }
            false
        }
        "sigma" | "integral" => {
            if let Some(s @ Structured::Notation { .. }) = inner_struct {
                return s.matches(&normalize_math(student, answer.contains('π') || answer.contains("\\pi")));
            }
            false
        }
        "exact_point" | "exact_vector" => {
            let is_vec = kind == "exact_vector";
            let has_pi = answer.contains('π') || answer.contains("\\pi");
            let ns = normalize_math(student, has_pi);
            if let Some(s @ (Structured::ExactPoint { .. } | Structured::ExactVector { .. })) = inner_struct {
                if s.matches(&ns) {
                    return true;
                }
            }
            let unwrap_tuple = |raw: &str| -> Option<Vec<String>> {
                let t = raw
                    .trim()
                    .replace("\\left", "")
                    .replace("\\right", "")
                    .replace("\\langle", "⟨")
                    .replace("\\rangle", "⟩");
                let inner = t
                    .trim()
                    .strip_prefix('(')
                    .and_then(|r| r.strip_suffix(')'))
                    .or_else(|| {
                        if !is_vec {
                            return None;
                        }
                        t.trim()
                            .strip_prefix('⟨')
                            .and_then(|r| r.strip_suffix('⟩'))
                            .or_else(|| t.trim().strip_prefix('<').and_then(|r| r.strip_suffix('>')))
                    })?;
                let items = split_top(inner, false);
                if items.len() >= 2 {
                    Some(items)
                } else {
                    None
                }
            };
            let want_vals: Option<Vec<Value>> = match inner_struct {
                Some(Structured::ExactPoint { x, y }) => Some(vec![x.clone(), y.clone()]),
                Some(Structured::ExactVector { parts }) => Some(parts.clone()),
                _ => {
                    let na = normalize_math(answer, has_pi);
                    unwrap_tuple(&na).and_then(|ps| {
                        ps.iter()
                            .map(|p| {
                                if let Ok(q) = Rational::parse_written(p.trim()) {
                                    Some(Value::Rational(q))
                                } else {
                                    math_engine_core::Exact::parse_written(p.trim())
                                        .map(|e| e.into_value())
                                }
                            })
                            .collect()
                    })
                }
            };
            let Some(want_vals) = want_vals else {
                return false;
            };
            let assigned_ns = if !is_vec && !has_currency_degree_or_percent(student) {
                assigned_point_tuple(student, want_vals.len()).map(|t| normalize_math(&t, has_pi))
            } else {
                None
            };
            if let Some(ref ans_ns) = assigned_ns {
                if let Some(s @ Structured::ExactPoint { .. }) = inner_struct {
                    if s.matches(ans_ns) {
                        return true;
                    }
                }
            }
            let Some(got_parts) =
                unwrap_tuple(&ns).or_else(|| assigned_ns.as_deref().and_then(unwrap_tuple))
            else {
                return false;
            };
            if got_parts.len() != want_vals.len() {
                return false;
            }
            want_vals.iter().zip(got_parts.iter()).all(|(w, g)| {
                let g = g.trim();
                if let Some(q) = w.as_rational() {
                    if let Some(wg) = written_number(g) {
                        return wg.sign.is_none() && wg.value == *q;
                    }
                }
                math_engine_core::Exact::matches_student(w, g)
                    || crate::algebra::same_printed_number(
                        g,
                        &w.format_latex(None).unwrap_or_else(|_| w.to_string()),
                        Some(w),
                        false,
                    )
            })
        }
        "formula" => {
            let source = match worked {
                Some(Value::Formula(f)) => f.as_str(),
                _ => answer,
            };
            logic(source, "matches", &[Value::Text(student.to_string())])
                == Ok(Value::Bool(true))
        }
        "periodic" => {
            if empty_answer(answer) {
                return empty_answer(student);
            }
            if has_currency_degree_or_percent(student) && !student.contains('°') {
                return false;
            }
            if let Some(s @ Structured::Periodic { .. }) = inner_struct {
                if s.matches(student) {
                    return true;
                }
                let has_pi = answer.contains('π') || answer.contains("\\pi");
                let norm = normalize_math(student, has_pi);
                if s.matches(&norm) {
                    return true;
                }
                if norm.contains('*')
                    && !norm
                        .as_bytes()
                        .windows(2)
                        .any(|w| w[0] == b'*' && w[1].is_ascii_digit())
                {
                    return s.matches(&norm.replace('*', " "));
                }
                return false;
            }
            false
        }
        "primitive" => {
            let has_pi = answer.contains('π') || answer.contains("\\pi");
            let ns = normalize_math(student, has_pi);
            let na = normalize_math(answer, has_pi);
            // 1. If worked is Structured::Primitive, use student-friendly antiderivative checks!
            if let Some(Structured::Primitive {
                whole, variable, ..
            }) = inner_struct
            {
                if let Ok(p) = Sparse::from_value(whole) {
                    return polynomial_family_student(&p, &ns);
                }
                let vars: Vec<String> = variable.iter().map(|c| c.to_string()).collect();
                let Some(got_body) = strip_constant_of_integration(&ns, &vars) else {
                    return false;
                };
                if let Some(true) =
                    math_engine_core::expression::same_symbolic_value(whole, &got_body, true)
                {
                    return true;
                }
                if let Some(want_body) = strip_constant_of_integration(&na, &vars) {
                    if algebra_equiv(&got_body, &want_body, Some(whole), true, true) == Some(true) {
                        return true;
                    }
                }
                return false;
            }
            // 2. Fallback when no worked Value is attached (mocked result)
            let vars = result.primitive_letters.clone().unwrap_or_default();
            if let Some(want_body) = strip_constant_of_integration(&na, &vars) {
                if let Ok(p) = Sparse::read(&want_body) {
                    if polynomial_family_student(&p, &ns) {
                        return true;
                    }
                }
                if let Some(got_body) = strip_constant_of_integration(&ns, &vars) {
                    if algebra_equiv(&got_body, &want_body, None, true, true) == Some(true) {
                        return true;
                    }
                    return same_math(&got_body, &want_body);
                }
            }
            false
        }
        "pieces" => {
            if let Some(Structured::Pieces { pieces, .. }) = inner_struct {
                return match_pieces_student(pieces, student);
            }
            false
        }
        "groups" => {
            if let Some(Structured::Groups { groups }) = inner_struct {
                return match_groups_student(groups, student, form);
            }
            match_groups_text(answer, student, form)
        }
        "inequality" => {
            if let Some(s @ Structured::Inequality { left, op, right }) = inner_struct {
                if s.matches(student) {
                    return true;
                }
                if algebra_equiv(student, answer, worked, false, false) == Some(true) {
                    return true;
                }
                let flipped = match op.as_str() {
                    "<" => ">",
                    "<=" | "≤" => ">=",
                    ">" => "<",
                    ">=" | "≥" => "<=",
                    other => other,
                };
                let as_poly = |v: &Value, var: char| -> Option<Poly> {
                    match v {
                        Value::Rational(q) => Some(Poly::constant(var, q.clone())),
                        Value::Poly(p) if p.degree().unwrap_or(0) == 0 => Some(Poly::constant(
                            var,
                            p.leading().cloned().unwrap_or_else(Rational::zero),
                        )),
                        Value::Poly(p) if p.var == var => Some(p.clone()),
                        _ => None,
                    }
                };
                let single_var = |v: &Value| -> Option<char> {
                    match v {
                        Value::Poly(p) if p.degree().unwrap_or(0) > 0 => Some(p.var),
                        Value::Function(f) if f.op == "abs" && f.args.len() == 1 => match &f.args[0] {
                            Value::Poly(p) if p.degree().unwrap_or(0) > 0 => Some(p.var),
                            _ => None,
                        },
                        _ => None,
                    }
                };
                if let Some(var) = single_var(left).or_else(|| single_var(right)) {
                    let region = match (left, right) {
                        (Value::Function(a), other) if a.op == "abs" && a.args.len() == 1 => {
                            if let (Some(u), Some(b)) = (as_poly(&a.args[0], var), as_poly(other, var)) {
                                Region::solve_abs(&u, &b, op).ok()
                            } else {
                                None
                            }
                        }
                        (other, Value::Function(a)) if a.op == "abs" && a.args.len() == 1 => {
                            if let (Some(u), Some(b)) = (as_poly(&a.args[0], var), as_poly(other, var)) {
                                Region::solve_abs(&u, &b, flipped).ok()
                            } else {
                                None
                            }
                        }
                        (l, r) => {
                            if let (Some(pl), Some(pr)) = (as_poly(l, var), as_poly(r, var)) {
                                pl.sub(&pr).ok().and_then(|d| Region::solve(&d, op).ok())
                            } else {
                                None
                            }
                        }
                    };
                    if let Some(r) = region {
                        return match_region(Some(&Value::Region(r)), answer, student, None) == Some(true);
                    }
                }
            }
            false
        }
        _ => false,
    }
}

fn match_pieces_student(pieces: &[(Value, Region)], raw: &str) -> bool {
    let mut s = raw.trim();
    if let Some((lead, body)) = s.split_once('=') {
        if !lead.contains(['<', '>', '≤', '≥', ';', '&']) && !lead.contains(" if ") {
            s = body.trim();
        }
    }
    let tex = s.starts_with("\\begin{cases}");
    if tex {
        let Some(body) = s
            .strip_prefix("\\begin{cases}")
            .and_then(|t| t.strip_suffix("\\end{cases}"))
        else {
            return false;
        };
        s = body;
    }
    let rows: Vec<&str> = if tex {
        s.split("\\\\").collect()
    } else {
        s.split(';').collect()
    };
    if rows.len() != pieces.len() {
        return false;
    }
    let mut open: Vec<&(Value, Region)> = pieces.iter().collect();
    let mut rest_rule: Option<&str> = None;
    for row in rows {
        let otherwise = [
            "otherwise",
            "\\text{otherwise}",
            "en otro caso",
            "de lo contrario",
        ]
        .iter()
        .find_map(|w| row.trim().strip_suffix(w).map(|r| (r, "otherwise")));
        let Some((rule, domain)) = [
            "&", " if ", " when ", " for ", " where ", " si ", " cuando ", " para ",
        ]
        .iter()
        .find_map(|sep| row.split_once(sep))
        .or(otherwise)
        .or_else(|| row.rsplit_once(','))
        else {
            return false;
        };
        let rule = rule.trim().trim_end_matches(',');
        let mut domain = domain.trim();
        if let Some((word, after)) = domain.strip_prefix("\\text{").and_then(|t| t.split_once('}')) {
            let w = word.trim();
            if w == "otherwise"
                || (after.trim().is_empty() && matches!(w, "en otro caso" | "de lo contrario"))
            {
                domain = "otherwise";
            } else if matches!(w, "if" | "when" | "for" | "where" | "si" | "cuando" | "para") {
                domain = after.trim();
            }
        }
        if domain == "otherwise" {
            if rest_rule.is_some() {
                return false;
            }
            rest_rule = Some(rule);
            continue;
        }
        let Some(i) = open.iter().position(|(v, r)| {
            !has_currency_degree_or_percent(domain)
                && r.matches(domain)
                && piece_rule_matches(v, rule)
        }) else {
            return false;
        };
        open.remove(i);
    }
    if let Some(rule) = rest_rule {
        let [(v, _)] = open.as_slice() else {
            return false;
        };
        return piece_rule_matches(v, rule);
    }
    open.is_empty()
}

fn piece_rule_matches(v: &Value, student_rule: &str) -> bool {
    let key_str = v.format_latex(None).unwrap_or_else(|_| v.to_string());
    let req = crate::types::GradeRequest {
        problem: GradeProblem {
            answer: Some(JsonValue::String(key_str)),
            show_as: Some("math".into()),
            ..Default::default()
        },
        typed: JsonValue::String(student_rule.to_string()),
        options: GradeOptions {
            result: Some(GradeResult {
                ok: Some(true),
                worked: serde_json::to_value(v).ok(),
                ..Default::default()
            }),
            ..Default::default()
        },
    };
    crate::grade_typed_inner(&req) == Some("right")
}

fn match_groups_student(groups: &[(Option<String>, Vec<Value>)], raw: &str, form: &str) -> bool {
    // Try core Structured::Groups first (handles named labels like "Primes 2, 3, 5" too)
    if (Structured::Groups {
        groups: groups.to_vec(),
    })
    .matches(raw)
    {
        return true;
    }
    let key_str = Structured::Groups {
        groups: groups.to_vec(),
    }
    .format(false);
    match_groups_text(&key_str, raw, form)
}

fn match_groups_text(answer: &str, student: &str, form: &str) -> bool {
    let parse_groups = |s: &str| -> Vec<(String, String)> {
        let mut parts: Vec<String> = s
            .trim()
            .split([';', '\n'])
            .map(|p| p.trim().to_string())
            .filter(|p| !p.is_empty())
            .collect();
        if parts.len() == 1 && parts[0].starts_with(['{', '(', '[']) {
            parts = split_top(&parts[0], false);
        }
        parts
            .into_iter()
            .map(|p| {
                if let Some(at) = p.find([':', '=']) {
                    let name = p[..at].trim().to_lowercase();
                    let items = p[at + 1..].trim().to_string();
                    if !name.is_empty() && !items.is_empty() {
                        return (name, items);
                    }
                }
                (String::new(), p)
            })
            .collect()
    };
    let mut expected = parse_groups(answer);
    let entered = parse_groups(student);
    if expected.is_empty() || expected.len() != entered.len() || expected.len() > 64 {
        return false;
    }
    for (e_name, e_items) in entered {
        let Some(at) = expected.iter().position(|(w_name, w_items)| {
            w_name == &e_name && {
                let req = crate::types::GradeRequest {
                    problem: GradeProblem {
                        answer: Some(JsonValue::String(w_items.clone())),
                        show_as: Some(form.to_string()),
                        ..Default::default()
                    },
                    typed: JsonValue::String(e_items.clone()),
                    options: GradeOptions {
                        result: Some(GradeResult {
                            ok: Some(true),
                            any_order: Some(true),
                            ..Default::default()
                        }),
                        ..Default::default()
                    },
                };
                crate::grade_typed_inner(&req) == Some("right")
            }
        }) else {
            return false;
        };
        expected.remove(at);
    }
    true
}
