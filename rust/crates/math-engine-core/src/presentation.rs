//! Polynomial answers where mathematical value and requested form both matter.
use crate::{Poly, Quotient, Rational as Q, Sparse};

fn terms(s: &str) -> Option<Vec<&str>> {
    let mut items = Vec::new();
    let (mut depth, mut start) = (0usize, 0);
    for (i, c) in s.char_indices() {
        match c {
            '(' | '{' => depth += 1,
            ')' | '}' => depth = depth.checked_sub(1)?,
            '+' | '-' if i > 0 && depth == 0 => {
                items.push(&s[start..i]);
                start = i;
            }
            _ => (),
        }
    }
    if depth != 0 {
        return None;
    }
    items.push(&s[start..]);
    Some(items)
}
fn plain(s: &str) -> String {
    s.trim()
        .replace("\\left", "")
        .replace("\\right", "")
        .replace('−', "-")
        .replace("\\dfrac", "\\frac")
        .replace("\\tfrac", "\\frac")
}

pub fn standard(p: &Sparse, s: &str) -> bool {
    if !p.expanded(s) {
        return false;
    }
    let s = plain(s);
    let Some(terms) = terms(&s) else { return false };
    if terms.len() != p.term_count() {
        return false;
    }
    let expected = p.format(false);
    let mut left = expected.split(" + ").flat_map(|part| part.split(" - "));
    terms.iter().all(|term| {
        let Some(want) = left.next() else {
            return false;
        };
        let Some(written) = Sparse::read(term).ok() else {
            return false;
        };
        let Some(q) = Sparse::read(want).ok() else {
            return false;
        };
        written == q || written == q.neg()
    })
}

pub fn vertex(var: char, a: &Q, h: &Q, k: &Q, tex: bool) -> String {
    let number = |n: &Q| {
        if tex {
            n.abs().format_latex(false)
        } else {
            n.abs().to_string()
        }
    };
    let mut out = String::new();
    if a.is_negative() {
        out.push('-')
    }
    if !a.abs().is_one() {
        out.push_str(&number(a))
    }
    let var = crate::symbols::show(var, tex);
    if h.is_zero() {
        out.push_str(&var)
    } else {
        out.push_str(&format!(
            "({var} {} {})",
            if h.is_negative() { "+" } else { "-" },
            number(h)
        ))
    }
    out.push_str("^2");
    if !k.is_zero() {
        out.push_str(&format!(
            " {} {}",
            if k.is_negative() { "-" } else { "+" },
            number(k)
        ))
    }
    out
}

/// What a polynomial's numbers are multiplied by to be whole numbers that share no factor: 4 for x/2 + 1/4, and 1/2
/// for 2x + 4.
fn whole_scale(p: &Poly) -> Q {
    use num_integer::Integer;
    let (mut top, mut bottom) = (num_bigint::BigInt::from(0), num_bigint::BigInt::from(1));
    for c in p.coeffs.iter().filter(|c| !c.is_zero()) {
        top = top.gcd(c.numer());
        bottom = bottom.lcm(c.denom());
    }
    Q::new(bottom, top).unwrap_or_else(|_| Q::one())
}

/// A division written out as long division leaves it: the quotient, and what is left over the divisor in whole numbers,
/// with the bottom's first term above zero: x^3 ÷ (2x + 1) leaves -1/8, written - \frac{1}{16x + 8}, and not
/// - \frac{\frac{1}{8}}{2x + 1}.
pub fn divided(q: &Poly, r: &Poly, d: &Poly, tex: bool) -> String {
    let (over, under) = (whole_scale(r), whole_scale(d));
    let front = under.checked_div(&over).unwrap_or_else(|_| Q::one());
    let whole = |p: &Poly, scale: Q| p.mul(&Poly::constant(p.var, scale)).ok();
    let integer = |n: &num_bigint::BigInt| Q::new(n.clone(), num_bigint::BigInt::from(1)).unwrap_or_else(|_| Q::one());
    let parts = whole(r, over * integer(front.numer())).zip(whole(d, under * integer(front.denom())));
    let (r, d) = match parts {
        Some((r, d)) if d.leading().is_some_and(Q::is_negative) => (r.neg(), d.neg()),
        Some(parts) => parts,
        None => (r.clone(), d.clone()),
    };
    let negative = r.leading().is_some_and(Q::is_negative);
    let r = if negative { r.neg() } else { r.clone() };
    let op = if negative { "-" } else { "+" };
    if tex {
        format!(
            "{} {op} \\frac{{{}}}{{{}}}",
            q.format_latex(),
            r.format_latex(),
            d.format_latex()
        )
    } else {
        format!("{q} {op} ({r})/({d})")
    }
}

fn braces(s: &str) -> Option<(&str, &str)> {
    let body = s.trim_start().strip_prefix('{')?;
    let mut depth = 0;
    for (i, c) in body.char_indices() {
        match c {
            '}' if depth == 0 => return Some((&body[..i], &body[i + 1..])),
            '{' => depth += 1,
            '}' => depth -= 1,
            _ => (),
        }
    }
    None
}
fn fraction(part: &str, var: char) -> Option<(Poly, Poly)> {
    let part = part.trim();
    let negative = part.starts_with('-');
    let part = part.strip_prefix(['+', '-']).unwrap_or(part).trim();
    let (a, b) = if let Some(s) = part.strip_prefix("\\frac") {
        let (n, rest) = braces(s)?;
        let (d, rest) = braces(rest)?;
        if !rest.trim().is_empty() {
            return None;
        }
        (n, d)
    } else {
        let (a, b) = part.split_once('/')?;
        let b = b.trim();
        if b.len() != 1 {
            let inside = b.strip_prefix('(')?.strip_suffix(')')?;
            terms(inside)?;
        }
        (a, b)
    };
    let top = Sparse::read(a).ok()?.univariate(var).ok()?;
    let bottom = Sparse::read(b).ok()?.univariate(var).ok()?;
    if bottom.degree().unwrap_or(0) == 0
        || top.degree() >= bottom.degree()
        || !Sparse::from_poly(&top).expanded(a)
        || !Sparse::from_poly(&bottom).expanded(b)
    {
        return None;
    }
    Some((if negative { top.neg() } else { top }, bottom))
}
pub fn matches_divided(q: &Poly, r: &Poly, d: &Poly, s: &str) -> Option<bool> {
    let s = plain(s)
        .replace("\\text{ R }", "R")
        .replace("\\text{R}", "R");
    let wanted = Sparse::from_poly(q);
    for mark in [" R ", " remainder ", " residuo "] {
        if let Some((a, b)) = s.split_once(mark) {
            return Some(
                wanted.expanded(a.trim_end_matches(',')) && Sparse::from_poly(r).expanded(b),
            );
        }
    }
    let mut quotient = String::new();
    let mut parts = None;
    for t in terms(&s)? {
        if let Some((a, b)) = fraction(t, q.var) {
            if parts.is_some() {
                return None;
            }
            parts = Some((a, b))
        } else {
            quotient.push_str(t)
        }
    }
    if !wanted.expanded(&quotient) {
        return None;
    }
    let (a, b) = parts?;
    let low = Quotient::polynomial(r.clone(), q.var)
        .ok()?
        .combine("/", Quotient::polynomial(d.clone(), q.var).ok()?)
        .ok()?;
    let den = Sparse::from_poly(&b);
    if den.ratio(&Sparse::from_poly(d)).is_none()
        && den.ratio(&Sparse::from_poly(&low.bottom)).is_none()
    {
        return None;
    }
    Some(a.mul(d).ok()? == r.mul(&b).ok()?)
}
