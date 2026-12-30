use std::collections::BTreeMap;

use math_engine_core::rational::{from_local, NumberMarks, Rational};
use math_engine_core::Exact;
use num_bigint::BigInt;
use num_integer::Integer;
use num_traits::{One, Signed, ToPrimitive, Zero};
use serde_json::Value as JsonValue;

use crate::types::ResponseRule;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum NumForm {
    Integer,
    Fraction,
    Mixed,
    Decimal,
    Money,
    Percent,
    Scientific,
    Repeating,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct WrittenNum {
    pub value: Rational,
    pub form: NumForm,
    pub sign: Option<String>,
    pub written_denom: Option<BigInt>,
    pub mixed_proper: bool,
    pub sig_figs: Option<usize>,
}

pub fn marks_in(numbers: Option<&JsonValue>, lang: &str) -> Option<NumberMarks> {
    let table = numbers?.as_object()?.get(lang)?.as_object()?;
    let decimal = table
        .get("decimal")
        .and_then(JsonValue::as_str)
        .unwrap_or(".")
        .to_string();
    let thousands = table
        .get("thousands")
        .and_then(JsonValue::as_str)
        .map(String::from)
        .unwrap_or_else(|| if decimal == "," { "." } else { "," }.to_string());
    let digits = table
        .get("digits")
        .and_then(JsonValue::as_str)
        .filter(|d| *d != "0123456789" && d.chars().count() == 10)
        .map(|d| d.chars().map(|c| c.to_string()).collect::<Vec<String>>());
    if decimal == "." && thousands == "," && digits.is_none() {
        return None;
    }
    Some(NumberMarks {
        decimal,
        thousands,
        digits,
    })
}

pub fn set_contents(text: &str) -> Option<&str> {
    let trimmed = text.trim();
    for (open, close) in [
        (r"\left\{", r"\right\}"),
        (r"\{", r"\}"),
        ("{", "}"),
        ("⦃", "⦄"),
    ] {
        if let Some(rest) = trimmed.strip_prefix(open).and_then(|s| s.strip_suffix(close)) {
            if !rest.contains(close) {
                return Some(rest);
            }
        }
    }
    None
}

/// Convert localized number(s) in `text` to plain kit notation using `marks` (mirrors JS toPlain).
pub fn to_plain(text: &str, marks: Option<&NumberMarks>) -> String {
    let Some(m) = marks else {
        return text.to_string();
    };
    let convert_one = |part: &str| -> Option<String> {
        let plain = from_local(part.trim(), m);
        written_number(&plain).map(|_| plain)
    };
    let body = set_contents(text).unwrap_or(text);
    let converted = if let Some(one) = convert_one(body) {
        Some(one)
    } else {
        let parts: Vec<&str> = if body.contains(';') {
            body.split(';').collect()
        } else {
            // Split on comma followed by whitespace (avoiding splitting decimal commas like "12,5")
            let mut out = Vec::new();
            let mut start = 0;
            let bytes = body.as_bytes();
            let mut i = 0;
            while i < bytes.len() {
                if bytes[i] == b',' && i + 1 < bytes.len() && bytes[i + 1].is_ascii_whitespace() {
                    out.push(&body[start..i]);
                    i += 1;
                    while i < bytes.len() && bytes[i].is_ascii_whitespace() {
                        i += 1;
                    }
                    start = i;
                } else {
                    i += 1;
                }
            }
            out.push(&body[start..]);
            out
        };
        if parts.len() < 2 {
            None
        } else {
            let mapped: Option<Vec<String>> = parts.into_iter().map(convert_one).collect();
            mapped.map(|v| v.join(", "))
        }
    };
    match converted {
        Some(whole) if body == text => whole,
        Some(whole) => text.replacen(body, &whole, 1),
        None => text.to_string(),
    }
}

const LOCAL_SPACES: [char; 4] = [' ', '\u{a0}', '\u{2009}', '\u{202f}'];

/// Localize maximal numeric tokens in `text` (such as linear solutions, models, and endpoints)
/// using `marks` and `from_local`, without blind global punctuation replacement.
pub fn localize_numeric_tokens(text: &str, marks: Option<&NumberMarks>) -> String {
    let Some(m) = marks else {
        return text.to_string();
    };
    if m.is_plain() {
        return text.to_string();
    }
    let mut input = text.to_string();
    if let Some(digits) = &m.digits {
        for (value, digit) in digits.iter().enumerate() {
            if !digit.is_empty() {
                input = input.replace(digit.as_str(), &value.to_string());
            }
        }
    }
    let mut out = String::with_capacity(input.len());
    let mut i = 0;
    let bytes = input.as_bytes();
    let decimal_is_comma = m.decimal == ",";
    let space_thousands = !m.thousands.is_empty() && m.thousands.trim().is_empty();
    let dot_thousands = m.thousands == "." && m.decimal != ".";
    while i < bytes.len() {
        if bytes[i].is_ascii_digit() {
            let start = i;
            i += 1;
            while i < bytes.len() {
                let rest = &input[i..];
                if bytes[i].is_ascii_digit() {
                    i += 1;
                    continue;
                }
                if decimal_is_comma
                    && rest.starts_with("{,}")
                    && rest.as_bytes().get(3).is_some_and(u8::is_ascii_digit)
                {
                    i += 3;
                    continue;
                }
                if !m.decimal.is_empty()
                    && rest.starts_with(m.decimal.as_str())
                    && rest
                        .as_bytes()
                        .get(m.decimal.len())
                        .is_some_and(u8::is_ascii_digit)
                {
                    i += m.decimal.len();
                    continue;
                }
                if !m.thousands.is_empty() {
                    if space_thousands {
                        if let Some(sp) = rest.chars().next().filter(|c| LOCAL_SPACES.contains(c)) {
                            let after = &rest[sp.len_utf8()..];
                            let run = after.bytes().take_while(u8::is_ascii_digit).count();
                            let tail = &after[run..];
                            if run == 3
                                && !tail.as_bytes().first().is_some_and(u8::is_ascii_digit)
                                && !tail.trim_start().starts_with('/')
                            {
                                i += sp.len_utf8() + run;
                                continue;
                            }
                        }
                    } else if rest.starts_with(m.thousands.as_str())
                        && rest
                            .as_bytes()
                            .get(m.thousands.len())
                            .is_some_and(u8::is_ascii_digit)
                    {
                        i += m.thousands.len();
                        continue;
                    }
                }
                if matches!(bytes[i], b'.' | b',')
                    && bytes.get(i + 1).is_some_and(u8::is_ascii_digit)
                {
                    i += 1;
                    continue;
                }
                break;
            }
            let raw_tok = &input[start..i];
            let tok = if decimal_is_comma && raw_tok.contains("{,}") {
                raw_tok.replace("{,}", ",")
            } else {
                raw_tok.to_string()
            };
            let invalid_mixed_dots = dot_thousands && {
                let mut dot_count = 0usize;
                let mut bad = false;
                let tb = tok.as_bytes();
                for (pos, &b) in tb.iter().enumerate() {
                    if b == b'.' {
                        dot_count += 1;
                        let run = tb[pos + 1..].iter().take_while(|c| c.is_ascii_digit()).count();
                        if run != 3 {
                            bad = true;
                        }
                    }
                }
                dot_count >= 2 && bad
            };
            if invalid_mixed_dots {
                out.push_str(&tok);
            } else {
                out.push_str(&from_local(&tok, m));
            }
        } else {
            let ch = input[i..].chars().next().unwrap();
            out.push(ch);
            i += ch.len_utf8();
        }
    }
    out
}

pub fn has_currency_or_degree(s: &str) -> bool {
    s.chars().any(|c| is_currency_char(c) || c == '°')
}

pub fn has_currency_degree_or_percent(s: &str) -> bool {
    has_currency_or_degree(s) || s.contains('%')
}

/// Convert Unicode superscript exponents (like `10⁸` or `10⁻³`) to `10^8` / `10^-3`.
pub fn expand_superscripts(s: &str) -> String {
    let sup = |c: char| -> Option<char> {
        match c {
            '⁰' => Some('0'),
            '¹' => Some('1'),
            '²' => Some('2'),
            '³' => Some('3'),
            '⁴' => Some('4'),
            '⁵' => Some('5'),
            '⁶' => Some('6'),
            '⁷' => Some('7'),
            '⁸' => Some('8'),
            '⁹' => Some('9'),
            '⁻' => Some('-'),
            '⁺' => Some('+'),
            _ => None,
        }
    };
    let mut out = String::with_capacity(s.len());
    let chars: Vec<char> = s.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        let prev_attached = i > 0 && !chars[i - 1].is_whitespace();
        if prev_attached && sup(chars[i]).is_some() {
            let mut exp = String::new();
            while i < chars.len() {
                if let Some(d) = sup(chars[i]) {
                    exp.push(d);
                    i += 1;
                } else {
                    break;
                }
            }
            if exp.len() == 1 {
                out.push('^');
                out.push_str(&exp);
            } else {
                out.push_str("^{");
                out.push_str(&exp);
                out.push('}');
            }
        } else {
            out.push(chars[i]);
            i += 1;
        }
    }
    out
}

fn is_currency_char(c: char) -> bool {
    matches!(
        c,
        '$' | '¢' | '€' | '£' | '¥' | '₹' | '₩' | '₽' | '₺' | '₫' | '₱' | '฿'
    )
}

fn strip_commas_if_valid_grouping(s: &str) -> Option<String> {
    if !s.contains(',') {
        return Some(s.to_string());
    }
    let parts: Vec<&str> = s.split(',').collect();
    if parts.len() < 2 {
        return None;
    }
    if !(1..=3).contains(&parts[0].len()) || !parts[0].bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    if !parts[1..].iter().all(|p| p.len() == 3 && p.bytes().all(|b| b.is_ascii_digit())) {
        return None;
    }
    Some(parts.concat())
}

fn parse_unsigned_digits(s: &str) -> Option<BigInt> {
    if s.is_empty() || s.len() > 256 || !s.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    s.parse::<BigInt>().ok()
}

fn parse_scientific(s: &str, neg: bool) -> Option<WrittenNum> {
    let expanded = expand_superscripts(s);
    // Split on ×, ·, *, x, X, \times, \cdot, or e/E (without surrounding letters).
    let (coef_raw, exp_raw) = if let Some(at) = expanded.find("\\times") {
        (&expanded[..at], expanded[at + 6..].trim())
    } else if let Some(at) = expanded.find("\\cdot") {
        (&expanded[..at], expanded[at + 5..].trim())
    } else if let Some(at) = expanded.find(['×', '·', '*']) {
        let ch = expanded[at..].chars().next()?;
        (&expanded[..at], expanded[at + ch.len_utf8()..].trim())
    } else if let Some(at) = expanded.find(['x', 'X']) {
        (&expanded[..at], expanded[at + 1..].trim())
    } else if let Some(at) = expanded.find(['e', 'E']) {
        // E-notation: 3.0e8 or 3.0E-4
        let coef = expanded[..at].trim();
        let exp = expanded[at + 1..].trim();
        if coef.is_empty() || exp.is_empty() {
            return None;
        }
        return finish_scientific(coef, exp, neg);
    } else {
        return None;
    };
    let rest = exp_raw.strip_prefix("10")?.trim();
    let rest = rest.strip_prefix('^')?.trim();
    let exp_str = rest
        .strip_prefix('{')
        .and_then(|r| r.strip_suffix('}'))
        .or_else(|| rest.strip_prefix('(').and_then(|r| r.strip_suffix(')')))
        .unwrap_or(rest)
        .trim();
    finish_scientific(coef_raw.trim(), exp_str, neg)
}

fn finish_scientific(coef: &str, exp_str: &str, neg: bool) -> Option<WrittenNum> {
    if coef.is_empty() || exp_str.is_empty() || coef.ends_with('.') {
        return None;
    }
    let exp_clean = exp_str.replace('−', "-");
    let exp_val: i32 = exp_clean.trim().parse().ok()?;
    if !(-200..=200).contains(&exp_val) {
        return None;
    }
    let (front, frac) = coef.split_once('.').unwrap_or((coef, ""));
    if front.is_empty()
        || !front.bytes().all(|b| b.is_ascii_digit())
        || !frac.bytes().all(|b| b.is_ascii_digit())
    {
        return None;
    }
    let sig_figs = if front.len() == 1 && matches!(front.as_bytes()[0], b'1'..=b'9') {
        Some(1 + frac.len())
    } else {
        None
    };
    let digits = format!("{front}{frac}");
    let num = parse_unsigned_digits(&digits)?;
    let scale = exp_val - (frac.len() as i32);
    let ten = Rational::from_i64(10);
    let mut val = Rational::new(num, BigInt::one()).ok()?;
    if scale >= 0 {
        val = val * ten.pow_i32(scale).ok()?;
    } else {
        val = val.checked_div(&ten.pow_i32(-scale).ok()?).ok()?;
    }
    if neg {
        val = -val;
    }
    Some(WrittenNum {
        value: val,
        form: NumForm::Scientific,
        sign: None,
        written_denom: None,
        mixed_proper: false,
        sig_figs,
    })
}

fn normalize_latex_fraction(s: &str) -> Option<String> {
    let body = s
        .replace("\\dfrac", "\\frac")
        .replace("\\tfrac", "\\frac");
    if !body.contains("\\frac") {
        return None;
    }
    let (before, after) = body.split_once("\\frac")?;
    let after = after.trim();
    let rest = after.strip_prefix('{')?;
    let (top, tail) = rest.split_once('}')?;
    let tail = tail.trim().strip_prefix('{')?;
    let bottom = tail.strip_suffix('}')?;
    let (top, bottom) = (top.trim(), bottom.trim());
    let before = before.trim();
    let (top_neg, top_digits) = match top.strip_prefix('-') {
        Some(r) if before.is_empty() => (true, r.trim()),
        _ => (false, top),
    };
    if !top_digits.bytes().all(|b| b.is_ascii_digit())
        || !bottom.bytes().all(|b| b.is_ascii_digit())
        || top_digits.is_empty()
        || bottom.is_empty()
    {
        return None;
    }
    if before.is_empty() {
        if top_neg {
            Some(format!("-{top_digits}/{bottom}"))
        } else {
            Some(format!("{top_digits}/{bottom}"))
        }
    } else if before.bytes().all(|b| b.is_ascii_digit()) {
        Some(format!("{before} {top_digits}/{bottom}"))
    } else {
        None
    }
}

/// Parse a written number preserving its form, currency/angle mark, denominator, and sig figs.
pub fn written_number(raw: &str) -> Option<WrittenNum> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.len() > 256 {
        return None;
    }
    let mut s = crate::algebra::strip_outer_math_delimiters(trimmed).to_string();
    // Replace unicode minus/en-dash with '-' and expand Unicode vulgar fractions (1½ -> 1 1/2, ½ -> 1/2)
    s = expand_vulgar_fractions(&s.replace(['−', '–'], "-"));
    // Strip LaTeX escaped dollar/percent/degree
    s = s
        .replace("\\$", "$")
        .replace("\\%", "%")
        .replace("^{\\circ}", "°")
        .replace("^\\circ", "°")
        .replace("\\circ", "°")
        .replace("\\,", "");

    let mut neg = false;
    let mut sign: Option<String> = None;
    let mut is_percent = false;

    // Leading sign before or after currency mark: -$1.25 or $-1.25
    let mut rest = s.trim();
    if let Some(r) = rest.strip_prefix('-') {
        neg = true;
        rest = r.trim_start();
    } else if let Some(r) = rest.strip_prefix('+') {
        rest = r.trim_start();
    }
    if let Some(first) = rest.chars().next() {
        if is_currency_char(first) {
            sign = Some(first.to_string());
            rest = rest[first.len_utf8()..].trim_start();
            if let Some(r) = rest.strip_prefix('-') {
                if neg {
                    return None;
                }
                neg = true;
                rest = r.trim_start();
            }
        }
    }
    // Trailing currency / degree / percent (reject mixed marks like $47° or $47¢)
    rest = rest.trim_end();
    if let Some(r) = rest.strip_suffix('%') {
        if sign.is_some() {
            return None;
        }
        is_percent = true;
        rest = r.trim_end();
    } else if let Some(r) = rest.strip_suffix('°') {
        if sign.is_some() {
            return None;
        }
        sign = Some("°".into());
        rest = r.trim_end();
    } else if let Some(last) = rest.chars().last() {
        if is_currency_char(last) {
            if sign.is_some() {
                return None;
            }
            sign = Some(last.to_string());
            rest = rest[..rest.len() - last.len_utf8()].trim_end();
        }
    }
    if rest.is_empty() || has_currency_degree_or_percent(rest) {
        return None;
    }

    // Check LaTeX fraction first, then normalize spaces around '/' so "39 / 100" parses as a fraction (not mixed).
    let owned_frac = normalize_latex_fraction(rest);
    let compact_slash = collapse_slash_spaces(owned_frac.as_deref().unwrap_or(rest));
    let body = if !neg && owned_frac.is_some() {
        if let Some(stripped) = compact_slash.strip_prefix('-') {
            neg = true;
            stripped
        } else {
            compact_slash.as_str()
        }
    } else {
        compact_slash.as_str()
    };

    // Repeating decimal: 0.\overline{3}, 0.\bar{3}, 0.333...
    if body.contains("\\overline{") || body.contains("\\bar{") || body.ends_with("...") || body.ends_with('…') {
        let rep_str = if neg {
            format!("-{body}")
        } else {
            body.to_string()
        };
        let val = Rational::parse_written(&rep_str).ok()?;
        let val = if is_percent {
            val.checked_div(&Rational::from_i64(100)).ok()?
        } else {
            val
        };
        return Some(WrittenNum {
            value: val,
            form: if is_percent {
                NumForm::Percent
            } else if sign.as_deref().is_some_and(|m| m != "°") {
                NumForm::Money
            } else {
                NumForm::Repeating
            },
            sign,
            written_denom: None,
            mixed_proper: false,
            sig_figs: None,
        });
    }

    // Scientific notation (only without currency/degree/percent)
    if sign.is_none() && !is_percent {
        if let Some(sci) = parse_scientific(body, neg) {
            return Some(sci);
        }
    }

    // Mixed number: "W N/D"
    if let Some((w_str, frac_str)) = body.split_once(' ') {
        let w_str = w_str.trim();
        let frac_str = frac_str.trim();
        if let Some((t_str, b_str)) = frac_str.split_once('/') {
            let (t_str, b_str) = (t_str.trim(), b_str.trim());
            let w_clean = strip_commas_if_valid_grouping(w_str)?;
            let w = parse_unsigned_digits(&w_clean)?;
            let t = parse_unsigned_digits(t_str)?;
            let b = parse_unsigned_digits(b_str)?;
            if b.is_zero() {
                return None;
            }
            let proper = !w.is_zero() && !t.is_zero() && t < b;
            let total_num = &w * &b + &t;
            let mut val = Rational::new(total_num, b.clone()).ok()?;
            if neg {
                val = -val;
            }
            if is_percent {
                val = val.checked_div(&Rational::from_i64(100)).ok()?;
            }
            return Some(WrittenNum {
                value: val,
                form: if is_percent {
                    NumForm::Percent
                } else if sign.as_deref().is_some_and(|m| m != "°") {
                    NumForm::Money
                } else {
                    NumForm::Mixed
                },
                sign,
                written_denom: Some(b),
                mixed_proper: proper,
                sig_figs: None,
            });
        }
        return None;
    }

    // Simple fraction: "N / D"
    if let Some((t_str, b_str)) = body.split_once('/') {
        let (t_str, b_str) = (t_str.trim(), b_str.trim());
        let t = parse_unsigned_digits(t_str)?;
        let b = parse_unsigned_digits(b_str)?;
        if b.is_zero() {
            return None;
        }
        let mut val = Rational::new(t, b.clone()).ok()?;
        if neg {
            val = -val;
        }
        if is_percent {
            val = val.checked_div(&Rational::from_i64(100)).ok()?;
        }
        return Some(WrittenNum {
            value: val,
            form: if is_percent {
                NumForm::Percent
            } else if sign.as_deref().is_some_and(|m| m != "°") {
                NumForm::Money
            } else {
                NumForm::Fraction
            },
            sign,
            written_denom: Some(b),
            mixed_proper: false,
            sig_figs: None,
        });
    }

    // Decimal or Integer
    let (int_part, frac_part) = if let Some((a, b)) = body.split_once('.') {
        if b.is_empty() || !b.bytes().all(|c| c.is_ascii_digit()) {
            return None;
        }
        (a, Some(b))
    } else {
        (body, None)
    };
    let clean_int = if int_part.is_empty() {
        if frac_part.is_some() {
            "0".to_string()
        } else {
            return None;
        }
    } else {
        strip_commas_if_valid_grouping(int_part)?
    };
    let mut val = if let Some(frac) = frac_part {
        let digits = format!("{clean_int}{frac}");
        let n = parse_unsigned_digits(&digits)?;
        let d = BigInt::from(10u32).pow(u32::try_from(frac.len()).ok()?);
        Rational::new(n, d).ok()?
    } else {
        let n = parse_unsigned_digits(&clean_int)?;
        Rational::new(n, BigInt::one()).ok()?
    };
    if neg {
        val = -val;
    }
    if is_percent {
        val = val.checked_div(&Rational::from_i64(100)).ok()?;
    }
    let form = if is_percent {
        NumForm::Percent
    } else if sign.as_deref().is_some_and(|m| m != "°") {
        NumForm::Money
    } else if frac_part.is_some() {
        NumForm::Decimal
    } else {
        NumForm::Integer
    };
    Some(WrittenNum {
        value: val,
        form,
        sign,
        written_denom: None,
        mixed_proper: false,
        sig_figs: None,
    })
}

/// Read an endpoint (like `-5/4`, `0.25`, `1 1/2`, `2,5` in Spanish) as an exact Rational.
pub fn read_endpoint_rational(text: &str, numbers: Option<&JsonValue>, lang: &str) -> Option<Rational> {
    let trimmed = text.trim();
    if trimmed.is_empty() || trimmed.len() > 256 {
        return None;
    }
    let marks = marks_in(numbers, lang);
    let plain = localize_numeric_tokens(trimmed, marks.as_ref());
    let w = written_number(&plain)?;
    if w.sign.is_some() || w.form == NumForm::Percent {
        return None;
    }
    Some(w.value)
}

pub fn rational_to_f64(q: &Rational) -> Option<f64> {
    let n = q.numer().to_f64()?;
    let d = q.denom().to_f64()?;
    if d == 0.0 || !n.is_finite() || !d.is_finite() {
        return None;
    }
    Some(n / d)
}

pub fn required_form(rule: &ResponseRule, read: Option<&WrittenNum>) -> &'static str {
    match rule.kind.as_str() {
        "list" | "set" => "right",
        "integer" => match read {
            Some(r) if r.form == NumForm::Integer => "right",
            _ => "integer",
        },
        "decimal" => match read {
            Some(r) if r.form == NumForm::Decimal => "right",
            _ => "decimal",
        },
        "money" => match read {
            Some(r) if r.form == NumForm::Money => "right",
            _ => "money",
        },
        "scientific" => match read {
            Some(r)
                if r.form == NumForm::Scientific
                    && r.sig_figs.is_some()
                    && rule.figures.is_none_or(|f| r.sig_figs == Some(f)) =>
            {
                "right"
            }
            _ => "scientific",
        },
        "mixed" => match read {
            Some(r)
                if r.form == NumForm::Mixed
                    && !r.value.is_integer()
                    && r.value.abs() > Rational::one()
                    && r.mixed_proper =>
            {
                "right"
            }
            _ => "mixed",
        },
        "fraction" => match read {
            Some(r) if r.form == NumForm::Fraction => {
                let bottom = r.written_denom.as_ref().unwrap_or_else(|| r.value.denom());
                if let Some(req_d) = rule.denominator {
                    if *bottom != BigInt::from(req_d) {
                        return "denominator";
                    }
                }
                if rule.simplified == Some(true) && bottom != r.value.denom() {
                    return "simplify";
                }
                "right"
            }
            _ => "fraction",
        },
        other => match other {
            "expanded" => "expanded",
            "factored" => "factored",
            "isolated" => "isolated",
            _ => "notYet",
        },
    }
}

/// Parse `within` tolerances against the stated answer into exact rational [low, high] intervals.
pub fn parse_within_ranges(within: &JsonValue, answer: &str) -> Option<Vec<(Rational, Rational)>> {
    let raw_list: Vec<&JsonValue> = match within {
        JsonValue::Array(arr) => arr.iter().collect(),
        single => vec![single],
    };
    let mut near = Vec::with_capacity(raw_list.len());
    for item in raw_list {
        let s = match item {
            JsonValue::String(s) => s.clone(),
            JsonValue::Number(n) => n.to_string(),
            _ => return None,
        };
        let q = written_number(&s).map(|w| w.value)?;
        if q <= Rational::zero() {
            return None;
        }
        near.push(q);
    }
    let items = items_stated(answer);
    let mut bounds = Vec::with_capacity(items.len());
    for item in &items {
        bounds.push(answer_item_bounds(item)?);
    }
    if near.len() != 1 && near.len() != bounds.len() {
        return None;
    }
    Some(
        bounds
            .into_iter()
            .enumerate()
            .map(|(i, (lo, hi))| {
                let by = &near[if near.len() == 1 { 0 } else { i }];
                (lo - by.clone(), hi + by.clone())
            })
            .collect(),
    )
}

/// Exact rational bounds for one stated answer item: the exact value for a rational, and
/// outward-rounded rational bounds for an exact irrational such as `2\sqrt{3}` or `\pi`.
fn answer_item_bounds(item: &str) -> Option<(Rational, Rational)> {
    if let Some(w) = written_number(item) {
        return Some((w.value.clone(), w.value));
    }
    let norm = crate::algebra::normalize_math(item, false);
    let exact = Exact::parse_written(&norm)?;
    exact.bounds(30)
}

/// Split top-level comma/semicolon-separated items outside parentheses, brackets, braces, and LaTeX groups.
pub fn split_top(text: &str, preserve_thousands: bool) -> Vec<String> {
    let s = text.trim();
    if s.is_empty() {
        return vec![];
    }
    let chars: Vec<char> = s.chars().collect();
    let mut parts = Vec::new();
    let mut depth = 0i32;
    let mut start = 0usize;
    let mut i = 0usize;
    while i < chars.len() {
        let c = chars[i];
        match c {
            '(' | '[' | '{' | '⟨' | '⦃' => depth += 1,
            ')' | ']' | '}' | '⟩' | '⦄' => depth = (depth - 1).max(0),
            ',' | ';' if depth == 0 => {
                // Keep thousands commas like 1,250 intact when preserve_thousands is true
                let is_thousands = c == ','
                    && preserve_thousands
                    && i > 0
                    && chars[i - 1].is_ascii_digit()
                    && i + 3 < chars.len()
                    && chars[i + 1].is_ascii_digit()
                    && chars[i + 2].is_ascii_digit()
                    && chars[i + 3].is_ascii_digit()
                    && (i + 4 >= chars.len() || !chars[i + 4].is_ascii_digit());
                if !is_thousands {
                    let piece: String = chars[start..i].iter().collect();
                    parts.push(piece.trim().to_string());
                    start = i + 1;
                }
            }
            _ => {}
        }
        i += 1;
    }
    let tail: String = chars[start..].iter().collect();
    parts.push(tail.trim().to_string());
    parts
}

pub fn items_stated(text: &str) -> Vec<String> {
    let s = text.trim();
    let parts = split_top(s, true);
    if parts.len() > 1 {
        parts
    } else {
        vec![s.to_string()]
    }
}

pub fn empty_answer(text: &str) -> bool {
    let s = text.trim().to_lowercase();
    let compact: String = s.chars().filter(|c| !c.is_whitespace()).collect();
    matches!(
        compact.as_str(),
        "{}" | "\\{\\}" | "∅" | "\\emptyset" | "\\emptyset{}" | "\\varnothing" | "\\varnothing{}"
    ) || matches!(
        s.as_str(),
        "no solution"
            | "no solutions"
            | "no real solution"
            | "no real solutions"
            | "sin solución real"
            | "sin solucion real"
            | "ninguna solución real"
            | "ninguna solucion real"
            | "sin solución"
            | "sin solucion"
            | "ninguna"
            | "ninguna solución"
            | "ninguna solucion"
    )
}

/// Expand leading `±` or `\pm` on items of an unordered set: `±3` -> `["-3", "3"]`.
pub fn either_sign(items: Vec<String>) -> Vec<String> {
    let mut out = Vec::with_capacity(items.len());
    for item in items {
        let t = item.trim();
        let body = t
            .strip_prefix("±")
            .or_else(|| t.strip_prefix("\\pm"))
            .map(str::trim);
        if let Some(rest) = body {
            if !rest.is_empty() {
                out.push(format!("-{rest}"));
                out.push(rest.to_string());
                continue;
            }
        }
        out.push(item);
    }
    out
}

/// Exact unordered numeric set comparison: assigns explicit unit/currency/angle marks before bare numbers
/// and preserves exact multiplicity (mirrors numericSetFits).
pub fn numeric_set_fits(
    expected: &[String],
    parts: &[String],
    implied: Option<&str>,
    distinct: bool,
) -> Option<bool> {
    let wants: Vec<WrittenNum> = expected.iter().map(|s| written_number(s)).collect::<Option<_>>()?;
    let got: Vec<WrittenNum> = parts.iter().map(|s| written_number(s)).collect::<Option<_>>()?;

    struct Bucket {
        signs: Vec<String>,
        bare: usize,
    }
    let mut by_value: BTreeMap<String, Bucket> = BTreeMap::new();
    for w in &wants {
        let id = w.value.to_string();
        let mark = w
            .sign
            .as_deref()
            .or(implied)
            .unwrap_or("")
            .to_string();
        let bucket = by_value.entry(id).or_insert_with(|| Bucket {
            signs: Vec::new(),
            bare: 0,
        });
        let duplicate = !bucket.signs.is_empty()
            && (mark.is_empty()
                || bucket.signs.iter().any(|s| s.is_empty())
                || bucket.signs.iter().any(|s| s == &mark));
        if distinct && duplicate {
            return Some(false);
        }
        bucket.signs.push(mark);
    }

    for g in &got {
        let id = g.value.to_string();
        let Some(bucket) = by_value.get_mut(&id) else {
            return Some(false);
        };
        if bucket.signs.len() <= bucket.bare {
            return Some(false);
        }
        let mark = g.sign.as_deref().unwrap_or("");
        if mark.is_empty() && g.form != NumForm::Percent {
            bucket.bare += 1;
            if distinct && bucket.bare != 1 {
                return Some(false);
            }
        } else if let Some(at) = bucket.signs.iter().position(|s| s == mark) {
            bucket.signs.remove(at);
        } else {
            return Some(false);
        }
    }
    Some(true)
}

/// Check if a written fraction's numerator and denominator are strictly coprime in lowest terms.
pub fn is_lowest_fraction(top: &BigInt, bottom: &BigInt) -> bool {
    bottom > &BigInt::one() && top.abs().gcd(bottom).is_one()
}

fn expand_vulgar_fractions(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for ch in s.chars() {
        let frac = match ch {
            '¼' => Some("1/4"),
            '½' => Some("1/2"),
            '¾' => Some("3/4"),
            '⅐' => Some("1/7"),
            '⅑' => Some("1/9"),
            '⅒' => Some("1/10"),
            '⅓' => Some("1/3"),
            '⅔' => Some("2/3"),
            '⅕' => Some("1/5"),
            '⅖' => Some("2/5"),
            '⅗' => Some("3/5"),
            '⅘' => Some("4/5"),
            '⅙' => Some("1/6"),
            '⅚' => Some("5/6"),
            '⅛' => Some("1/8"),
            '⅜' => Some("3/8"),
            '⅝' => Some("5/8"),
            '⅞' => Some("7/8"),
            _ => None,
        };
        if let Some(f) = frac {
            if out.chars().last().is_some_and(|p| p.is_ascii_digit()) {
                out.push(' ');
            }
            out.push_str(f);
        } else {
            out.push(ch);
        }
    }
    out
}

fn collapse_slash_spaces(s: &str) -> String {
    if !s.contains('/') {
        return s.to_string();
    }
    let mut parts = s.split('/');
    let mut out = parts.next().unwrap_or("").trim_end().to_string();
    for p in parts {
        out.push('/');
        out.push_str(p.trim_start());
    }
    out
}

/// Parse a quotient-remainder answer like `3 R 1`, `3R1`, `3 r 1`, `3 remainder 1`,
/// `3 residuo 1`, or `3 resto 1` into exact integer `(quotient, remainder)`.
/// Requires an explicit remainder marker so bare `3` and decimals like `3.1` return `None`.
pub fn parse_quotient_remainder(raw: &str) -> Option<(BigInt, BigInt)> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.len() > 128 || has_currency_degree_or_percent(trimmed) {
        return None;
    }
    let s = crate::algebra::strip_outer_math_delimiters(trimmed)
        .replace(['−', '–'], "-")
        .to_lowercase();
    let s = s.trim();
    let q_end = s
        .bytes()
        .take_while(|b| b.is_ascii_digit() || *b == b',')
        .count();
    if q_end == 0 {
        return None;
    }
    let q_clean = strip_commas_if_valid_grouping(&s[..q_end])?;
    let quotient = parse_unsigned_digits(&q_clean)?;
    let rest = s[q_end..].trim_start();
    let after_marker = ["remainder", "residuo", "resto", "rem", "r"]
        .iter()
        .find_map(|m| {
            let tail = rest.strip_prefix(m)?;
            let tail = if matches!(*m, "rem" | "r") {
                tail.strip_prefix('.').unwrap_or(tail)
            } else {
                tail
            };
            if tail.chars().next().is_some_and(char::is_alphabetic) {
                return None;
            }
            Some(tail)
        })?;
    let r_str = after_marker.trim();
    if r_str.is_empty() || !r_str.bytes().all(|b| b.is_ascii_digit() || b == b',') {
        return None;
    }
    let r_clean = strip_commas_if_valid_grouping(r_str)?;
    let remainder = parse_unsigned_digits(&r_clean)?;
    Some((quotient, remainder))
}

/// Parse a sum (or difference) of two or more simple integer fractions written as
/// plain `a/b` or LaTeX `\frac{a}{b}` / `\dfrac{a}{b}` / `\tfrac{a}{b}`, preserving exact
/// unreduced `(signed_numerator, denominator)` terms as a sorted multiset.
/// Returns `None` for single fractions (`3/5`), variables, decimals, mixed numbers, or zero denominators.
pub fn parse_fraction_sum(raw: &str) -> Option<Vec<(BigInt, BigInt)>> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.len() > 512 || has_currency_degree_or_percent(trimmed) {
        return None;
    }
    let s = crate::algebra::strip_outer_math_delimiters(trimmed)
        .replace(['−', '–'], "-")
        .replace("\\dfrac", "\\frac")
        .replace("\\tfrac", "\\frac")
        .replace("\\left", "")
        .replace("\\right", "")
        .replace("\\,", "")
        .replace("\\;", "")
        .replace("\\:", "")
        .replace("\\!", "");

    fn take_digits(input: &str) -> Option<(BigInt, &str)> {
        let s = input.trim_start();
        let len = s.bytes().take_while(u8::is_ascii_digit).count();
        if len == 0 {
            return None;
        }
        let val = parse_unsigned_digits(&s[..len])?;
        Some((val, &s[len..]))
    }

    fn take_fraction(input: &str) -> Option<(BigInt, BigInt, &str)> {
        let s = input.trim_start();
        if let Some(after) = s.strip_prefix("\\frac") {
            let rest = after.trim_start().strip_prefix('{')?;
            let (n_neg, rest) = match rest.trim_start().strip_prefix('-') {
                Some(r) => (true, r),
                None => (false, rest),
            };
            let (mut n, rest) = take_digits(rest)?;
            if n_neg {
                n = -n;
            }
            let rest = rest.trim_start().strip_prefix('}')?;
            let rest = rest.trim_start().strip_prefix('{')?;
            let (d, rest) = take_digits(rest)?;
            let rest = rest.trim_start().strip_prefix('}')?;
            if d.is_zero() {
                return None;
            }
            return Some((n, d, rest));
        }
        let (n, rest) = take_digits(s)?;
        let rest = rest.trim_start().strip_prefix('/')?;
        let (d, rest) = take_digits(rest)?;
        if d.is_zero() {
            return None;
        }
        Some((n, d, rest))
    }

    let mut rest = s.as_str();
    let mut terms = Vec::new();
    let mut first = true;
    loop {
        rest = rest.trim_start();
        if rest.is_empty() {
            break;
        }
        let neg = if let Some(after) = rest.strip_prefix('+') {
            rest = after;
            false
        } else if let Some(after) = rest.strip_prefix('-') {
            rest = after;
            true
        } else if first {
            false
        } else {
            return None;
        };
        first = false;
        let (mut n, d, tail) = take_fraction(rest)?;
        if neg {
            n = -n;
        }
        terms.push((n, d));
        rest = tail;
    }
    if terms.len() < 2 {
        return None;
    }
    terms.sort();
    Some(terms)
}

/// True when both `student` and `key` are pure sums/differences of 2+ exact integer fractions
/// with identical unreduced `(signed_numerator, denominator)` terms (order-independent).
pub fn same_fraction_sum(student: &str, key: &str) -> bool {
    let (Some(k), Some(s)) = (parse_fraction_sum(key), parse_fraction_sum(student)) else {
        return false;
    };
    k == s
}
