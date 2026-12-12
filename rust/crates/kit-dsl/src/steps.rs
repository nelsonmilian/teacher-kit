use std::collections::BTreeMap;

use kit_math::{from_local, NumberMarks, Value};

use crate::eval::{values_equal, KeptEntry};

/// Audit every inline `\(...\)` numeric equation in solution/example steps after filling
/// `{kept.name}`, `{given.name}`, and `{}` with checked values.
/// Returns a list of human-readable doubt messages for any equation that does not hold.
pub fn audit_step_equations(
    steps: &[String],
    answer: &str,
    kept: &BTreeMap<String, KeptEntry>,
    given: Option<&serde_json::Value>,
    marks: Option<&NumberMarks>,
) -> Vec<String> {
    let mut doubts = Vec::new();
    for (idx, raw) in steps.iter().enumerate() {
        let filled = fill_placeholders(raw, answer, kept, given);
        // Read the language's way: 2,5 is 2.5 where the decimal mark is a comma.
        let filled = match marks {
            Some(m) => from_local(&filled, m),
            None => filled,
        };
        for math in extract_inline_latex(&filled) {
            if let Some(msg) = check_equation_chain(&math) {
                doubts.push(format!("step {}: {} (in `{}`)", idx + 1, msg, math));
            }
        }
    }
    doubts
}

fn fill_placeholders(
    text: &str,
    answer: &str,
    kept: &BTreeMap<String, KeptEntry>,
    given: Option<&serde_json::Value>,
) -> String {
    let mut out = text.replace("{}", answer);
    for (k, entry) in kept {
        out = out.replace(&format!("{{kept.{k}}}"), &entry.formatted);
    }
    if let Some(serde_json::Value::Object(map)) = given {
        for (k, v) in map {
            let s = match v {
                serde_json::Value::String(s) => s.clone(),
                other => other.to_string(),
            };
            out = out.replace(&format!("{{given.{k}}}"), &s);
        }
    }
    out
}

/// The math a step writes, \( ... \) and \[ ... \]. Math inside quotation marks is someone's words quoted, a
/// mistake a student made, and is not claimed to hold.
fn extract_inline_latex(text: &str) -> Vec<String> {
    let mut spans = Vec::new();
    let mut i = 0;
    while i < text.len() {
        let rest = &text[i..];
        let open = [("\\(", "\\)"), ("\\[", "\\]")]
            .iter()
            .filter_map(|(o, c)| rest.find(o).map(|at| (at, *o, *c)))
            .min_by_key(|(at, _, _)| *at);
        let Some((at, o, c)) = open else { break };
        let start = i + at + o.len();
        let Some(len) = text[start..].find(c) else { break };
        if !quoted(&text[..i + at]) {
            spans.push(text[start..start + len].to_string());
        }
        i = start + len + c.len();
    }
    spans
}

/// Whether a quotation is open at the end of `before`: an odd count of straight double quotes, or a “ not yet
/// closed by a ”.
fn quoted(before: &str) -> bool {
    let straight = before.matches('"').count() % 2 == 1;
    let curly = before.rfind('“').is_some_and(|o| before.rfind('”').is_none_or(|c| c < o));
    straight || curly
}

fn check_equation_chain(latex: &str) -> Option<String> {
    if !latex.contains('=') {
        return None;
    }
    let latex = latex.replace("\\left", "").replace("\\right", "");
    // Inequalities, approximations and "is not" make no claim that two sides are equal.
    let claims_other = ["\\neq", "\\ne", "\\approx", "\\le", "\\ge", "\\leq", "\\geq", "\\lt", "\\gt", "\\sim", "\\equiv"]
        .iter()
        .any(|cmd| {
            latex.match_indices(cmd).any(|(at, _)| {
                !latex[at + cmd.len()..].starts_with(|c: char| c.is_ascii_alphabetic())
            })
        })
        || latex.contains(['<', '>', '≈', '≠', '≤', '≥']);
    if claims_other {
        return None;
    }
    let cleaned = strip_latex_text(&latex);
    let sides: Vec<&str> = cleaned.split('=').map(str::trim).collect();
    if sides.len() < 2 {
        return None;
    }
    let mut evaluated: Vec<(usize, Value)> = Vec::new();
    for (i, side) in sides.iter().enumerate() {
        if let Some(val) = eval_numeric_latex(side) {
            evaluated.push((i, val));
        }
    }
    for pair in evaluated.windows(2) {
        let (i, a) = &pair[0];
        let (j, b) = &pair[1];
        if *j == i + 1 && !values_equal(a, b).unwrap_or(true) {
            return Some(format!("equation does not hold: {a} != {b}"));
        }
    }
    None
}

/// Words in math go, and a power written on them with them: \text{ ft}^2.
fn strip_latex_text(latex: &str) -> String {
    let mut out = String::with_capacity(latex.len());
    let mut rest = latex;
    loop {
        let next = ["\\text{", "\\mathrm{", "\\textrm{", "\\mbox{"]
            .iter()
            .filter_map(|cmd| rest.find(cmd).map(|at| (at, cmd.len())))
            .min_by_key(|(at, _)| *at);
        let Some((idx, len)) = next else { break };
        out.push_str(&rest[..idx]);
        rest = &rest[idx + len..];
        let Some(end) = rest.find('}') else { break };
        rest = &rest[end + 1..];
        for power in ["^{2}", "^{3}", "^2", "^3"] {
            if let Some(r) = rest.strip_prefix(power) {
                rest = r;
                break;
            }
        }
    }
    out.push_str(rest);
    out
}

/// Evaluate a pure numeric LaTeX expression (integers, decimals, `\frac{a}{b}`, mixed `a\frac{b}{c}`,
/// `+`, `-`, `\times`, `\cdot`, `\div`, parentheses). Returns `None` if it contains variables.
fn eval_numeric_latex(src: &str) -> Option<Value> {
    let norm = normalize_latex_arith(src)?;
    let expr = crate::parse(&norm).ok()?;
    let outcome = crate::Evaluator::new(None, None).eval_program(&expr).ok()?;
    match outcome.value {
        v @ (Value::Rational(_) | Value::Radical(_) | Value::Pi(_)) => Some(v),
        _ => None,
    }
}

fn normalize_latex_arith(src: &str) -> Option<String> {
    let mut s = src
        .replace("\\dfrac", "\\frac")
        .replace("\\tfrac", "\\frac")
        .replace("{,}", "")
        .replace("\\$", "")
        .replace('$', "")
        .replace("\\left", "")
        .replace("\\right", "")
        .replace("\\times", "*")
        .replace("\\cdot", "*")
        .replace("\\div", "/")
        .replace("\\,", " ")
        .replace('×', "*")
        .replace('÷', "/")
        .replace('−', "-");

    // Expand mixed numbers like `5\frac{1}{4}` -> `(5 + (1)/(4))` and standalone `\frac{a}{b}` -> `((a)/(b))`.
    loop {
        let Some(pos) = s.find("\\frac") else {
            break;
        };
        let after = &s[pos + 5..];
        let (num, rest1) = read_braced(after)?;
        let (den, rest2) = read_braced(rest1)?;
        let before = &s[..pos];
        let trimmed_before = before.trim_end();
        // Check if preceded immediately by an integer (mixed number like `3\frac{1}{2}`).
        let mut digit_start = trimmed_before.len();
        for (idx, ch) in trimmed_before.char_indices().rev() {
            if ch.is_ascii_digit() {
                digit_start = idx;
            } else {
                break;
            }
        }
        let has_whole = digit_start < trimmed_before.len()
            && !trimmed_before[..digit_start]
                .chars()
                .last()
                .is_some_and(|c| c.is_ascii_alphabetic() || c == '.');
        if has_whole {
            let prefix = &trimmed_before[..digit_start];
            let whole = &trimmed_before[digit_start..];
            s = format!("{prefix}({whole} + ({num})/({den})){rest2}");
        } else {
            s = format!("{before}(({num})/({den})){rest2}");
        }
    }

    // \sqrt{n} is sqrt(n), \pi is PI, a braced power is a bracketed one.
    loop {
        let Some(pos) = s.find("\\sqrt") else { break };
        let (inner, rest) = read_braced(&s[pos + 5..])?;
        s = format!("{}(sqrt({inner})){rest}", &s[..pos]);
    }
    s = s.replace("\\pi", "(PI)").replace('π', "(PI)").replace("^{", "^(").replace('{', "(").replace('}', ")");
    let s = ungroup_thousands(&s);
    // Mixed numbers like `5 1/4` -> `(5 + 1/4)`, wherever they stand.
    let s = rewrite_plain_mixed(&s);

    // Strip trailing unit words if a side ends with e.g. `sq ft`, `cu ft`, `ft`, `in`.
    let trimmed = s.trim();
    let trimmed = strip_trailing_unit_words(trimmed);

    // Insert implicit multiplication for `2(4*3)` -> `2*(4*3)`.
    let trimmed = insert_implicit_mul(trimmed);

    // If any letter remains beyond sqrt and PI, it's symbolic (not purely numeric).
    if trimmed.replace("sqrt", "").replace("PI", "").chars().any(|c| c.is_ascii_alphabetic() || c == '\\') {
        return None;
    }
    if trimmed.trim().is_empty() {
        return None;
    }
    Some(trimmed)
}

fn read_braced(s: &str) -> Option<(String, &str)> {
    let s = s.trim_start();
    if !s.starts_with('{') {
        return None;
    }
    let mut depth = 0usize;
    for (i, ch) in s.char_indices() {
        match ch {
            '{' => depth += 1,
            '}' => {
                depth -= 1;
                if depth == 0 {
                    return Some((s[1..i].to_string(), &s[i + 1..]));
                }
            }
            _ => {}
        }
    }
    None
}

/// `5 1/4` is the mixed number 5 1/4 wherever it stands: a whole number, a space and a fraction of digits.
fn rewrite_plain_mixed(s: &str) -> String {
    let chars: Vec<char> = s.chars().collect();
    let mut out = String::new();
    let mut i = 0;
    let digits_at = |from: usize| -> usize {
        let mut j = from;
        while j < chars.len() && chars[j].is_ascii_digit() {
            j += 1;
        }
        j
    };
    while i < chars.len() {
        let starts = chars[i].is_ascii_digit() && (i == 0 || !(chars[i - 1].is_ascii_digit() || chars[i - 1] == '.' || chars[i - 1] == '/'));
        if starts {
            let w = digits_at(i);
            if chars.get(w) == Some(&' ') {
                let n = digits_at(w + 1);
                if n > w + 1 && chars.get(n) == Some(&'/') {
                    let d = digits_at(n + 1);
                    let ends = d > n + 1 && !chars.get(d).is_some_and(|c| c.is_ascii_digit() || *c == '.' || *c == '/');
                    if ends {
                        let whole: String = chars[i..w].iter().collect();
                        let frac: String = chars[w + 1..d].iter().collect();
                        out.push_str(&format!("({whole} + {frac})"));
                        i = d;
                        continue;
                    }
                }
            }
            out.extend(&chars[i..w]);
            i = w;
            continue;
        }
        out.push(chars[i]);
        i += 1;
    }
    out
}

/// 1,250 is one number: a comma between a digit and three more groups thousands.
fn ungroup_thousands(s: &str) -> String {
    let chars: Vec<char> = s.chars().collect();
    let mut out = String::new();
    for (i, &c) in chars.iter().enumerate() {
        if c == ',' && i > 0 && chars[i - 1].is_ascii_digit()
            && chars.get(i + 1..i + 4).is_some_and(|r| r.iter().all(char::is_ascii_digit))
            && !chars.get(i + 4).is_some_and(char::is_ascii_digit)
        {
            continue;
        }
        out.push(c);
    }
    out
}

fn strip_trailing_unit_words(s: &str) -> &str {
    for suffix in ["sq ft", "cu ft", "sq in", "cu in", "sq cm", "cu cm", "sq m", "cu m", "ft", "in", "cm", "m"] {
        if let Some(head) = s.strip_suffix(suffix) {
            let trimmed = head.trim_end();
            if trimmed
                .chars()
                .last()
                .is_some_and(|c| c.is_ascii_digit() || c == ')')
            {
                return trimmed;
            }
        }
    }
    s
}

fn insert_implicit_mul(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 4);
    let mut prev: Option<char> = None;
    for ch in s.chars() {
        if ch == '(' && prev.is_some_and(|p| p.is_ascii_digit() || p == ')') {
            out.push('*');
        }
        out.push(ch);
        if !ch.is_whitespace() {
            prev = Some(ch);
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn audit(step: &str) -> Vec<String> {
        audit_step_equations(&[step.to_string()], "", &BTreeMap::new(), None, None)
    }

    #[test]
    fn false_equations_are_doubted_wherever_they_are_written() {
        assert_eq!(audit(r"\(2 \times (5 \times 3) = 31\text{ sq ft}\)").len(), 1);
        assert_eq!(audit(r"\[\dfrac{3}{4} + \dfrac{1}{4} = 2\]").len(), 1);
        assert_eq!(audit(r"\(\left(2 + 3\right) \times 4 = 21\)").len(), 1);
        assert_eq!(audit(r"\(1,250 + 250 = 1,600\)").len(), 1);
        assert_eq!(audit(r"\(2 1/2 + 1 = 4\)").len(), 1);
        assert_eq!(audit(r"\(\sqrt{8} = 3\)").len(), 1);
    }

    #[test]
    fn true_equations_and_other_claims_pass() {
        assert!(audit(r"\(2 \times 15 = 30\text{ ft}^2\)").is_empty());
        assert!(audit(r"\(\sqrt{8} = 2\sqrt{2}\)").is_empty());
        assert!(audit(r"\(1,250 + 250 = 1,500\)").is_empty());
        assert!(audit(r"\(2 1/2 + 1 = 3 1/2\)").is_empty());
        assert!(audit(r"\(\pi \times 5^{2} = 25\pi\)").is_empty());
        assert!(audit(r"\(3.14 \approx \pi\)").is_empty());
        assert!(audit(r"\(x \le 5\)").is_empty());
        assert!(audit(r#"A student who says "\(5 \times 3 \times 2 = 31\)" got it wrong."#).is_empty());
        assert!(audit(r"A student who says “\(5 \times 3 = 16\)” got it wrong.").is_empty());
    }

    #[test]
    fn a_decimal_comma_is_read_the_language_way() {
        let marks = NumberMarks { decimal: ",".into(), thousands: ".".into(), digits: None };
        let doubts = |s: &str| audit_step_equations(&[s.to_string()], "", &BTreeMap::new(), None, Some(&marks));
        assert!(doubts(r"\(2,5 \times 3 = 7,5\)").is_empty());
        assert_eq!(doubts(r"\(2,5 \times 3 = 8,5\)").len(), 1);
    }
}
