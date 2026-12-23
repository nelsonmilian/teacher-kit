use math_engine_core::algebra::{Factored, Sparse, Terms};
use math_engine_core::equation::parse_label;
use math_engine_core::expression::{
    algebraic_matches, is_common_factored, same_exact_poly_texts, same_factored_texts,
    same_symbolic_relation, same_symbolic_texts_opts, same_symbolic_value,
};
use math_engine_core::{Complex, Exact, Rational, Value};

use crate::numbers::{expand_superscripts, has_currency_degree_or_percent};
use crate::types::ResponseRule;

/// Reject oversized inputs, currency/degree/percent marks, and LaTeX text macros in algebra grading.
pub fn has_disallowed_algebra_chars(raw: &str) -> bool {
    raw.len() > 512
        || has_currency_degree_or_percent(raw)
        || raw.contains("\\text")
        || raw.contains("\\mathrm")
        || raw.contains("\\operatorname")
}

/// Strip matching outer `\(...\)` delimiters if present.
pub fn strip_outer_math_delimiters(s: &str) -> &str {
    let t = s.trim();
    if let Some(inner) = t.strip_prefix(r"\(").and_then(|r| r.strip_suffix(r"\)")) {
        inner.trim()
    } else {
        t
    }
}

/// Replace standalone word `pi` (not preceded by letter or `\` and not followed by letter) with `π`.
pub fn replace_standalone_pi(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = String::with_capacity(s.len());
    let mut i = 0;
    while i < bytes.len() {
        if i + 2 <= bytes.len() && &bytes[i..i + 2] == b"pi" {
            let prev_ok = i == 0 || (!bytes[i - 1].is_ascii_alphabetic() && bytes[i - 1] != b'\\');
            let next_ok = i + 2 == bytes.len() || !bytes[i + 2].is_ascii_alphabetic();
            if prev_ok && next_ok {
                out.push('π');
                i += 2;
                continue;
            }
        }
        let ch = s[i..].chars().next().unwrap();
        out.push(ch);
        i += ch.len_utf8();
    }
    out
}

/// Rewrite `root(arg, n)` calls (with integer index n >= 2) into `√[n](arg)`.
pub fn rewrite_root_calls(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut rest = s;
    while let Some(pos) = rest.find("root(") {
        let before = &rest[..pos];
        let prev_ok = before
            .bytes()
            .last()
            .is_none_or(|b| !b.is_ascii_alphabetic() && b != b'\\');
        if !prev_ok {
            out.push_str(&rest[..pos + 5]);
            rest = &rest[pos + 5..];
            continue;
        }
        let after_open = &rest[pos + 5..];
        let mut depth = 1i32;
        let mut comma_at = None;
        let mut close_at = None;
        for (idx, ch) in after_open.char_indices() {
            match ch {
                '(' => depth += 1,
                ')' => {
                    depth -= 1;
                    if depth == 0 {
                        close_at = Some(idx);
                        break;
                    }
                }
                ',' if depth == 1 && comma_at.is_none() => comma_at = Some(idx),
                _ => {}
            }
        }
        if let (Some(c), Some(end)) = (comma_at, close_at) {
            let arg = after_open[..c].trim();
            let idx_str = after_open[c + 1..end].trim();
            if let Ok(n) = idx_str.parse::<u8>() {
                if (2..=60).contains(&n) && !arg.is_empty() {
                    out.push_str(before);
                    out.push_str(&format!("√[{n}]({arg})"));
                    rest = &after_open[end + 1..];
                    continue;
                }
            }
        }
        out.push_str(&rest[..pos + 5]);
        rest = &rest[pos + 5..];
    }
    out.push_str(rest);
    out
}

/// Parenthesize a tight numeric fraction immediately after `\div` or `÷` so `x \div 2/3` reads as `x/(2/3)`
/// while chained slashes `x/2/3` stay left-associative `(x/2)/3`.
fn group_div_fraction(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut rest = s;
    loop {
        let next_cmd = rest.find("\\div");
        let next_sym = rest.find('÷');
        let hit = match (next_cmd, next_sym) {
            (Some(a), Some(b)) if a <= b => Some((a, 4usize)),
            (Some(_), Some(b)) => Some((b, '÷'.len_utf8())),
            (Some(a), None) => Some((a, 4usize)),
            (None, Some(b)) => Some((b, '÷'.len_utf8())),
            (None, None) => None,
        };
        let Some((pos, len)) = hit else {
            out.push_str(rest);
            break;
        };
        out.push_str(&rest[..pos]);
        out.push('/');
        rest = &rest[pos + len..];
        let trimmed = rest.trim_start();
        let ws = rest.len() - trimmed.len();
        let num_len = trimmed.bytes().take_while(|b| b.is_ascii_digit()).count();
        if num_len > 0 && trimmed.as_bytes().get(num_len) == Some(&b'/') {
            let after_slash = &trimmed[num_len + 1..];
            let den_len = after_slash.bytes().take_while(|b| b.is_ascii_digit()).count();
            if den_len > 0
                && !after_slash
                    .as_bytes()
                    .get(den_len)
                    .is_some_and(|b| matches!(b, b'/' | b'^'))
            {
                out.push_str(&rest[..ws]);
                out.push('(');
                out.push_str(&trimmed[..num_len + 1 + den_len]);
                out.push(')');
                rest = &rest[ws + num_len + 1 + den_len..];
                continue;
            }
        }
    }
    out
}

/// Normalize Unicode/LaTeX math syntax into the canonical grammar accepted by `math-engine-core`.
pub fn normalize_math(raw: &str, replace_pi: bool) -> String {
    let mut s = expand_superscripts(strip_outer_math_delimiters(raw));
    s = group_div_fraction(&s);
    s = s
        .replace(['−', '–', '—'], "-")
        .replace('∛', "√[3]")
        .replace('∜', "√[4]")
        .replace('⋅', "*")
        .replace('·', "*")
        .replace('×', "*")
        .replace("\\left", "")
        .replace("\\right", "")
        .replace("\\dfrac", "\\frac")
        .replace("\\tfrac", "\\frac")
        .replace("\\,", " ")
        .replace("\\;", " ")
        .replace("\\:", " ")
        .replace("\\!", "");
    s = rewrite_root_calls(&s);
    if replace_pi {
        s = replace_standalone_pi(&s);
    }
    s
}

/// Detect whether `s` contains an elementary function, root, absolute value, `e^`, or fractional/variable exponent.
pub fn has_elementary_marker(s: &str) -> bool {
    let lower = s;
    for kw in [
        "sin", "cos", "tan", "sec", "cot", "csc", "exp", "ln", "log", "sqrt", "cbrt", "abs",
        "lvert", "√", "∛", "∜", "|",
    ] {
        if lower.contains(kw) {
            return true;
        }
    }
    // Check `e^` (not preceded by a letter)
    let bytes = s.as_bytes();
    for i in 0..bytes.len() {
        if bytes[i] == b'e'
            && (i == 0 || !bytes[i - 1].is_ascii_alphabetic())
            && bytes[i + 1..]
                .iter()
                .find(|b| !b.is_ascii_whitespace())
                == Some(&b'^')
        {
            return true;
        }
        if bytes[i] == b'^' {
            let tail = s[i + 1..].trim_start();
            let inner = tail
                .strip_prefix('{')
                .and_then(|r| r.split_once('}').map(|(a, _)| a))
                .or_else(|| {
                    tail.strip_prefix('(')
                        .and_then(|r| r.split_once(')').map(|(a, _)| a))
                })
                .unwrap_or_else(|| tail.split_whitespace().next().unwrap_or(""));
            if inner.contains('/')
                || inner.contains('.')
                || inner.chars().any(char::is_alphabetic)
            {
                return true;
            }
        }
    }
    false
}

/// True if `s` contains a 5+ ASCII letter word outside LaTeX commands and known math function names.
pub fn has_long_word(s: &str) -> bool {
    let chars: Vec<char> = s.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        if chars[i] == '\\' {
            i += 1;
            while i < chars.len() && chars[i].is_ascii_alphabetic() {
                i += 1;
            }
            continue;
        }
        if chars[i].is_ascii_alphabetic() {
            let start = i;
            while i < chars.len() && chars[i].is_ascii_alphabetic() {
                i += 1;
            }
            let word: String = chars[start..i].iter().collect();
            if word.len() >= 5
                && !matches!(
                    word.as_str(),
                    "arcsin" | "arccos" | "arctan" | "floor" | "ceiling"
                )
            {
                return true;
            }
            continue;
        }
        i += 1;
    }
    false
}

pub fn reverse_op(op: &str) -> &'static str {
    match op {
        "=" => "=",
        "<" => ">",
        ">" => "<",
        "≤" => "≥",
        "≥" => "≤",
        _ => "=",
    }
}

/// Split an equation or inequality at its single top-level relation operator (`=`, `<`, `>`, `≤`, `≥`).
pub fn split_relation(raw: &str) -> Option<(String, &'static str, String)> {
    let mut s = strip_outer_math_delimiters(raw).to_string();
    for (from, to) in [
        ("\\leqslant", "≤"),
        ("\\geqslant", "≥"),
        ("\\leq", "≤"),
        ("\\geq", "≥"),
        ("\\le", "≤"),
        ("\\ge", "≥"),
        ("\\neq", "≠"),
        ("\\ne", "≠"),
        ("\\lt", "<"),
        ("\\gt", ">"),
        ("<=", "≤"),
        (">=", "≥"),
        ("!=", "≠"),
    ] {
        s = s.replace(from, to);
    }
    if s.contains('≠') {
        return None;
    }
    let mut found: Option<(usize, &'static str, usize)> = None;
    let mut depth = 0i32;
    for (idx, ch) in s.char_indices() {
        match ch {
            '(' | '[' | '{' => depth += 1,
            ')' | ']' | '}' => depth = (depth - 1).max(0),
            '=' | '<' | '>' | '≤' | '≥' if depth == 0 => {
                if found.is_some() {
                    return None;
                }
                let op = match ch {
                    '=' => "=",
                    '<' => "<",
                    '>' => ">",
                    '≤' => "≤",
                    '≥' => "≥",
                    _ => unreachable!(),
                };
                found = Some((idx, op, ch.len_utf8()));
            }
            _ => {}
        }
    }
    let (idx, op, len) = found?;
    let left = s[..idx].trim();
    let right = s[idx + len..].trim();
    if left.is_empty() || right.is_empty() {
        return None;
    }
    Some((left.to_string(), op, right.to_string()))
}

fn is_single_plain_letter(s: &str) -> bool {
    let t = s.trim();
    let mut chars = t.chars();
    match (chars.next(), chars.next()) {
        (Some(c), None) => c.is_ascii_alphabetic(),
        _ => false,
    }
}

/// Whether `s` contains any free variable (ignoring known math functions, `\commands`, `pi`/`π`, `e`, `i`).
pub fn has_non_constant_letter(s: &str) -> bool {
    let chars: Vec<char> = s.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        if chars[i] == '\\' {
            i += 1;
            let start = i;
            while i < chars.len() && chars[i].is_ascii_alphabetic() {
                i += 1;
            }
            let cmd: String = chars[start..i].iter().collect();
            if !matches!(
                cmd.as_str(),
                "frac"
                    | "dfrac"
                    | "tfrac"
                    | "sqrt"
                    | "pi"
                    | "ln"
                    | "log"
                    | "exp"
                    | "sin"
                    | "cos"
                    | "tan"
                    | "sec"
                    | "csc"
                    | "cot"
                    | "arcsin"
                    | "arccos"
                    | "arctan"
                    | "left"
                    | "right"
                    | "lvert"
                    | "rvert"
                    | "cdot"
                    | "times"
                    | "div"
                    | "pm"
                    | "mp"
                    | "abs"
                    | ""
            ) {
                return true;
            }
            continue;
        }
        if chars[i].is_ascii_alphabetic() {
            let start = i;
            while i < chars.len() && chars[i].is_ascii_alphabetic() {
                i += 1;
            }
            let word: String = chars[start..i].iter().collect();
            if matches!(
                word.as_str(),
                "sin"
                    | "cos"
                    | "tan"
                    | "sec"
                    | "csc"
                    | "cot"
                    | "asin"
                    | "acos"
                    | "atan"
                    | "arcsin"
                    | "arccos"
                    | "arctan"
                    | "ln"
                    | "log"
                    | "exp"
                    | "sqrt"
                    | "cbrt"
                    | "abs"
                    | "pi"
                    | "e"
                    | "i"
            ) {
                continue;
            }
            return true;
        }
        if chars[i].is_alphabetic() && chars[i] != 'π' {
            return true;
        }
        i += 1;
    }
    false
}

/// Compare two closed exact constant expressions (roots, π, e, i, logs, trig of constants).
/// When `any_form` is false, rejects unsimplified writings like `ππ`, `1π²`, `π²+0`, `√(3+2√2)`.
/// When `any_form` is true (e.g. `power_roots` or `Structured::Equivalent`), accepts unsimplified exact forms
/// like `√18`, `√2 + 2√2`, `6/√2`, `∛(-8)` while still rejecting decimal approximations and domain-changing terms.
pub fn same_printed_number(
    student: &str,
    key: &str,
    worked: Option<&Value>,
    any_form: bool,
) -> bool {
    if student.len() > 512
        || key.len() > 512
        || has_currency_degree_or_percent(student)
        || has_currency_degree_or_percent(key)
    {
        return false;
    }
    let has_pi = key.contains('π') || key.contains("\\pi");
    let norm_key = normalize_math(key, has_pi);
    let norm_student = normalize_math(student, has_pi);
    if has_non_constant_letter(&norm_key) || has_non_constant_letter(&norm_student) {
        return false;
    }
    let combined = format!("{norm_key} {norm_student}");
    let has_transcendental = ["ln", "log", "sin", "cos", "tan", "sec", "csc", "cot", "asin", "acos", "atan"]
        .iter()
        .any(|k| combined.contains(k));

    if has_transcendental {
        if let Some(true) = same_symbolic_texts_opts(&norm_key, &norm_student, false, true, false) {
            return true;
        }
        if let Some(v) = worked {
            if let Some(true) = same_symbolic_value(v, &norm_student, false) {
                return true;
            }
        }
        return false;
    }

    if any_form {
        if let (Some(a), Some(b)) = (
            Exact::parse_written(&norm_key),
            Exact::parse_written(&norm_student),
        ) {
            if a.add(&b.neg()).is_ok_and(|d| d.is_zero()) {
                return true;
            }
        }
        if let Some(true) = same_symbolic_texts_opts(&norm_key, &norm_student, false, true, false) {
            return true;
        }
        return false;
    }

    // Strict exact constant matching: reject unsimplified ππ, 1π², π²+0, etc.
    if let Some(v) = worked {
        if matches!(
            v,
            Value::Exact(_) | Value::Radical(_) | Value::Pi(_) | Value::Complex(_)
        ) && Exact::matches_student(v, &norm_student)
        {
            return true;
        }
    }
    if let Ok(kc) = Complex::parse(&norm_key) {
        if let Ok(sc) = Complex::parse(&norm_student) {
            return kc == sc && Complex::written_out(&norm_student);
        }
    }
    if let Some(ex) = Exact::parse_written(&norm_key) {
        let val = ex.into_value();
        if Exact::matches_student(&val, &norm_student) {
            return true;
        }
    }
    false
}

/// Evaluate a polynomial expression with `i` treated as the imaginary unit (`i² = -1`),
/// returning its real polynomial part iff its imaginary part vanishes identically.
fn real_product_poly(text: &str) -> Option<Sparse> {
    let p = Sparse::read(text).ok()?;
    let deg_i = p.degree_in('i');
    if deg_i == 0 {
        return Some(p);
    }
    // Split p = sum_k c_k * i^k and reduce modulo i^2 = -1
    let mut real = Sparse::default();
    let mut imag = Sparse::default();
    let vars = p.variables();
    // Use replace_letter or extract powers of 'i' by substituting via Term breakdown:
    // Actually Sparse doesn't expose raw map; let's compute via `Terms` or build polynomial via `Sparse::coefficient`?
    // Wait: we can use `Terms::from_sparse(&p)` which has `coefficient_in('i', k)`!
    let _ = vars;
    let t = Terms::from_sparse(&p);
    for k in 0..=deg_i {
        let slice = t.coefficient_in('i', k).rational()?;
        let term = match k % 4 {
            0 => slice,
            1 => {
                imag = imag.add(&slice).ok()?;
                continue;
            }
            2 => slice.neg(),
            3 => {
                imag = imag.add(&slice.neg()).ok()?;
                continue;
            }
            _ => unreachable!(),
        };
        real = real.add(&term).ok()?;
    }
    if imag.term_count() == 0 {
        Some(real)
    } else {
        None
    }
}

/// Compare two complex-factored expressions modulo `i² = -1`, requiring zero imaginary part.
pub fn complex_product_equiv(student: &str, key: &str, worked: Option<&Value>) -> bool {
    let norm_s = normalize_math(student, false);
    if let Some(Value::Factored(f)) = worked {
        if f.matches_student(&norm_s) {
            return true;
        }
    }
    let norm_k = normalize_math(key, false);
    if let Some(eq) = same_exact_poly_texts(&norm_k, &norm_s, true) {
        return eq;
    }
    let want = match worked {
        Some(Value::Factored(f)) => Some(f.value().clone()),
        _ => real_product_poly(&norm_k),
    };
    let Some(want_poly) = want else {
        return false;
    };
    let Some(got_poly) = real_product_poly(&norm_s) else {
        return false;
    };
    want_poly == got_poly
}

/// Compare a labeled formula (`f(x) = ...`, `f^{-1}(x) = ...`, `dy/dx = ...`, `r = \sqrt{A/\pi}`, `x = \log_3 2`).
/// Returns `Some(bool)` when the key is a labeled or isolated-letter formula; `None` to fall through to general algebra.
pub fn formula_fits(student: &str, key: &str, worked: Option<&Value>) -> Option<bool> {
    if has_disallowed_algebra_chars(key) || !key.contains('=') {
        return None;
    }
    if key.contains(['<', '>', '≤', '≥', '≠']) {
        return None;
    }
    let (kl_raw, kr_raw) = key.split_once('=')?;
    if kr_raw.contains('=') {
        return None;
    }
    let (mut k_lhs, mut k_rhs) = (kl_raw.trim(), kr_raw.trim());
    let norm_label = |s: &str| parse_label(&expand_superscripts(s));
    let mut label = norm_label(k_lhs);
    if label.is_none() {
        if let Some(r_label) = norm_label(k_rhs) {
            std::mem::swap(&mut k_lhs, &mut k_rhs);
            label = Some(r_label);
        }
    }
    let plain_var = label.is_none() && is_single_plain_letter(k_lhs);
    if label.is_none() && !plain_var {
        return None;
    }
    if has_disallowed_algebra_chars(student) {
        return if label.is_some() { Some(false) } else { None };
    }
    let Some((sl_raw, sr_raw)) = student.split_once('=') else {
        return if label.is_some() { Some(false) } else { None };
    };
    if sr_raw.contains('=') {
        return if label.is_some() { Some(false) } else { None };
    }
    let (mut s_lhs, mut s_rhs) = (sl_raw.trim(), sr_raw.trim());
    let matches_side = |side: &str| -> bool {
        if let Some(ref lbl) = label {
            norm_label(side).as_deref() == Some(lbl.as_str())
        } else {
            side.trim() == k_lhs
        }
    };
    if matches_side(s_rhs) && !matches_side(s_lhs) {
        std::mem::swap(&mut s_lhs, &mut s_rhs);
    }
    if !matches_side(s_lhs) {
        return if label.is_some() { Some(false) } else { None };
    }
    // Extract worked RHS if worked is Structured::Equation { left, right }
    let rhs_worked = match worked {
        Some(Value::Structured(s)) => match s.as_ref() {
            math_engine_core::Structured::Equation { right, .. } => Some(right),
            _ => None,
        },
        _ => None,
    };
    let has_pi = k_rhs.contains('π') || k_rhs.contains("\\pi");
    let nk = normalize_math(k_rhs, has_pi);
    let ns = normalize_math(s_rhs, has_pi);
    let euler_e = has_elementary_marker(&nk) || has_elementary_marker(&ns);
    if let Some(true) = same_symbolic_texts_opts(&nk, &ns, false, euler_e, !euler_e) {
        return Some(true);
    }
    if let Some(rv) = rhs_worked {
        if let Some(true) = same_symbolic_value(rv, &ns, false) {
            return Some(true);
        }
    }
    if !has_non_constant_letter(&nk) && same_printed_number(&ns, &nk, rhs_worked, false) {
        return Some(true);
    }
    if label.is_some() {
        Some(math_engine_core::text::same_math(s_rhs, k_rhs))
    } else if euler_e {
        // Plain single-variable formula with elementary RHS (e.g. r = sqrt(A/pi), x = log_3 2, t = ln(A/P)/r)
        Some(false)
    } else {
        None
    }
}

/// Exact domain-aware algebraic equivalence between student answer and key (equations, inequalities, polynomials,
/// rational expressions, and elementary functions).
/// Returns `None` if `key` is not an algebraic expression with variables (or cannot be parsed as algebra).
pub fn algebra_equiv(
    student: &str,
    key: &str,
    worked: Option<&Value>,
    allow_constant: bool,
    up_to_constant: bool,
) -> Option<bool> {
    if has_disallowed_algebra_chars(key) {
        return None;
    }
    let has_pi = key.contains('π') || key.contains("\\pi");
    let nk_full = normalize_math(key, has_pi);
    if has_long_word(&nk_full) {
        return None;
    }
    if let Some((kl, kop, kr)) = split_relation(&nk_full) {
        if has_disallowed_algebra_chars(student) {
            return Some(false);
        }
        let ns_full = normalize_math(student, has_pi);
        let Some((sl, sop, sr)) = split_relation(&ns_full) else {
            return Some(false);
        };
        let euler_e = has_elementary_marker(&nk_full) || has_elementary_marker(&ns_full);
        return Some(
            same_symbolic_relation(&kl, kop, &kr, &sl, sop, &sr, euler_e).unwrap_or(false),
        );
    }
    if !allow_constant && !has_non_constant_letter(&nk_full) {
        return None;
    }
    if has_disallowed_algebra_chars(student) {
        return Some(false);
    }
    let ns_full = normalize_math(student, has_pi);
    if split_relation(&ns_full).is_some() || has_long_word(&ns_full) {
        return Some(false);
    }
    let euler_e = has_elementary_marker(&nk_full) || has_elementary_marker(&ns_full);
    let allow_trivial = !euler_e;
    if let Some(res) = same_symbolic_texts_opts(&nk_full, &ns_full, up_to_constant, euler_e, allow_trivial) {
        return Some(res);
    }
    // If key didn't parse as text but worked is symbolic, try worked directly
    if let Some(v) = worked {
        if matches!(
            v,
            Value::Poly(_)
                | Value::Multi(_)
                | Value::Fraction(_)
                | Value::Algebraic(_)
                | Value::Function(_)
        ) {
            return Some(same_symbolic_value(v, &ns_full, up_to_constant).unwrap_or(false));
        }
    }
    None
}

/// Check whether a student expression satisfies a requested algebraic form (`"expanded"` or `"factored"`).
pub fn check_algebra_form(
    student: &str,
    key: &str,
    worked: Option<&Value>,
    kind: &str,
    factor_mode: Option<&str>,
) -> bool {
    if has_disallowed_algebra_chars(student) {
        return false;
    }
    let has_pi = key.contains('π') || key.contains("\\pi");
    let ns = normalize_math(student, has_pi);
    let nk = normalize_math(key, has_pi);
    match kind {
        "expanded" => match worked {
            Some(Value::Poly(p)) => Sparse::from_poly(p).expanded(&ns),
            Some(Value::Multi(p)) => p.expanded(&ns),
            Some(Value::Factored(f)) => f.value().expanded(&ns),
            Some(Value::Fraction(f)) if f.bottom.degree() == 0 => {
                f.as_polynomial().is_ok_and(|p| p.expanded(&ns))
            }
            Some(Value::Algebraic(a)) => algebraic_matches(a, &ns, true),
            _ => Sparse::read(&nk).is_ok_and(|p| p.expanded(&ns)),
        },
        "factored" => {
            if let Some(Value::Factored(f)) = worked {
                if factor_mode == Some("common") && f.mode() != Some("common") {
                    return is_common_factored(&ns, f.value());
                }
                return f.matches_student(&ns);
            }
            if factor_mode == Some("common") {
                return Sparse::read(&nk).is_ok_and(|p| is_common_factored(&ns, &p));
            }
            let base_poly = if factor_mode == Some("complex") {
                real_product_poly(&nk)
            } else {
                Sparse::read(&nk).ok()
            };
            if let Some(poly) = base_poly {
                let terms = Terms::from_sparse(&poly);
                if Factored::complete(&terms, factor_mode).is_ok_and(|f| f.matches_student(&ns)) {
                    return true;
                }
            }
            let has_complex = factor_mode == Some("complex") || nk.contains('i');
            same_factored_texts(&nk, &ns, has_complex).unwrap_or(false)
        }
        _ => false,
    }
}

/// Compare an exact constant (or fraction/integer, including signed denominators like `3/-4` or `3/(-4)`)
/// when parsing a standard written number failed. Always refuses zero denominators.
pub fn parse_exact_rational(raw: &str) -> Option<Rational> {
    if raw.contains('÷') || raw.contains("\\div") {
        return None;
    }
    let norm = normalize_math(raw, false);
    if let Ok(q) = Rational::parse_written(&norm) {
        return Some(q);
    }
    if let Some((num_s, den_s)) = norm.split_once('/') {
        let num_t = num_s.trim().trim_start_matches('(').trim_end_matches(')').trim();
        let den_t = den_s.trim().trim_start_matches('(').trim_end_matches(')').trim();
        if !num_t.contains('/') && !den_t.contains('/') {
            if let (Ok(n), Ok(d)) = (Rational::parse_written(num_t), Rational::parse_written(den_t)) {
                if let Ok(q) = n.checked_div(&d) {
                    return Some(q);
                }
            }
        }
    }
    Exact::parse_written(&norm).and_then(|e| e.as_scalar())
}

/// Grade an equation-form response: requires mathematical equivalence AND exact AST form agreement.
pub fn grade_equation_form(
    student: &str,
    key: &str,
    worked: Option<&Value>,
    rule: &ResponseRule,
) -> &'static str {
    if has_disallowed_algebra_chars(student) || has_disallowed_algebra_chars(key) {
        return "notYet";
    }
    let has_pi = key.contains('π') || key.contains("\\pi");
    let ns_full = normalize_math(student, has_pi);
    let nk_full = normalize_math(key, has_pi);
    let (Some((sl, sop, sr)), Some((kl, kop, kr))) =
        (split_relation(&ns_full), split_relation(&nk_full))
    else {
        return "notYet";
    };
    if sop != "=" || kop != "=" {
        return "notYet";
    }
    if algebra_equiv(student, key, worked, false, false) != Some(true) {
        return "notYet";
    }
    let var = match rule.variable.as_deref() {
        None => None,
        Some(s) => {
            let mut chars = s.chars();
            match (chars.next(), chars.next()) {
                (Some(c), None) if c.is_ascii_alphabetic() => Some(c),
                _ => return "notYet",
            }
        }
    };
    if math_engine_core::expression::equation_form_matches(
        &sl,
        &sr,
        &kl,
        &kr,
        rule.form.as_deref(),
        var,
        rule.side.as_deref(),
    ) {
        "right"
    } else {
        "equation"
    }
}
