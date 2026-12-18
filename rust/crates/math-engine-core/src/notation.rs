//! Bound variables can be renamed and a whole summation can be reindexed.
//! Check the translated polynomial and both endpoints, never just the total.
use crate::{Sparse, Value};

fn argument(s: &str) -> Option<(&str, &str)> {
    let s = s.trim_start();
    if let Some(s) = s.strip_prefix('{') {
        let mut depth = 0;
        for (i, c) in s.char_indices() {
            match c {
                '}' if depth == 0 => return Some((&s[..i], &s[i + 1..])),
                '{' => depth += 1,
                '}' => depth -= 1,
                _ => (),
            }
        }
        return None;
    }
    let offset = usize::from(s.starts_with('-'));
    let c = s.get(offset..)?.chars().next()?;
    Some(s.split_at(offset + c.len_utf8()))
}
fn index(s: &str) -> Option<char> {
    crate::symbols::one(s)
}
fn top_sum(s: &str) -> bool {
    let mut depth = 0;
    for (i, c) in s.char_indices() {
        match c {
            '(' | '{' => depth += 1,
            ')' | '}' => depth -= 1,
            '+' | '-' if i > 0 && depth == 0 => return true,
            _ => (),
        }
    }
    false
}
pub fn matches(
    raw: &str,
    sigma: bool,
    var: char,
    f: &Value,
    lo: &Value,
    hi: &Value,
) -> Option<bool> {
    if raw.len() > 2048 {
        return None;
    }
    let s = raw
        .trim()
        .replace("\\limits", "")
        .replace("\\left", "")
        .replace("\\right", "")
        .replace("\\,", " ")
        .replace("\\;", " ")
        .replace("\\mathrm{d}", "d")
        .replace('−', "-");
    let rest = if sigma {
        s.strip_prefix("\\sum")
            .or_else(|| s.strip_prefix(['Σ', '∑']))?
    } else {
        s.strip_prefix("\\int").or_else(|| s.strip_prefix('∫'))?
    }
    .trim_start();
    let reversed = !sigma && rest.starts_with('^');
    let (a, rest) = argument(rest.strip_prefix(if reversed { '^' } else { '_' })?)?;
    let (b, body) = argument(
        rest.trim_start()
            .strip_prefix(if reversed { '_' } else { '^' })?,
    )?;
    let (a, b) = if reversed { (b, a) } else { (a, b) };
    let (letter, low, body) = if sigma {
        let (name, low) = a.split_once('=')?;
        if top_sum(body.trim()) {
            return None;
        }
        (index(name)?, low, body.trim())
    } else {
        let (inside, name) = body.rsplit_once('d')?;
        (index(name)?, a, inside.trim())
    };
    let difference = |raw: &str, bound: &Value| {
        if let (Ok(a), Ok(b)) = (Sparse::read(raw), Sparse::from_value(bound)) {
            return a.add(&b.neg()).ok();
        }
        bound
            .matches_answer(raw, None, None)
            .ok()?
            .then(|| Sparse::constant(crate::Rational::zero()))
    };
    let shift = difference(low, lo)?;
    if shift.degree() > 0 || shift != difference(b, hi)? || (sigma && !shift.integer_coefficients())
    {
        return None;
    }
    if let Ok(expected) = Sparse::from_value(f) {
        let actual = Sparse::read(body).ok()?;
        if letter != var && (actual.degree_in(var) > 0 || expected.degree_in(letter) > 0) {
            return None;
        }
        let moved = actual
            .replace_letter(letter, &Sparse::variable(var).add(&shift).ok()?)
            .ok()?;
        return Some(moved == expected);
    }
    crate::expression::matches_bound(f, body, letter, var, &shift.coefficient(""))
}
pub fn format(tex: bool, sigma: bool, var: char, f: &Value, lo: &Value, hi: &Value) -> String {
    let show = |v: &Value| {
        if tex {
            v.format_latex(None).unwrap_or_else(|_| v.to_string())
        } else {
            v.to_string()
        }
    };
    let (l, h) = (show(lo), show(hi));
    let mut body = show(f);
    let var = crate::symbols::show(var, tex);
    if top_sum(&body) || body.starts_with('-') {
        body = format!("({body})")
    }
    if sigma {
        let mark = if tex { "\\sum" } else { "Σ" };
        format!("{mark}_{{{var}={l}}}^{{{h}}} {body}")
    } else {
        // A thin space before dx, as a book prints it.
        let (mark, gap) = if tex { ("\\int", "\\,") } else { ("∫", " ") };
        format!("{mark}_{{{l}}}^{{{h}}} {body}{gap}d{var}")
    }
}
