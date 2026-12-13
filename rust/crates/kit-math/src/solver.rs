use std::fmt;

use num_bigint::BigInt;
use num_integer::Integer;
use num_traits::{Signed, ToPrimitive};
use serde::{Deserialize, Serialize};

use crate::{Complex, MathError, Poly, RadicalSum, Rational, Value};

/// Exact real interval `(low, high)` with optional open/closed endpoints and ±infinity.
#[derive(Clone, PartialEq, Eq, Hash, Debug, Serialize, Deserialize)]
pub struct Interval {
    pub low: Option<Rational>,
    pub low_closed: bool,
    pub high: Option<Rational>,
    pub high_closed: bool,
}

impl Interval {
    pub fn new(
        low: Option<Rational>,
        low_closed: bool,
        high: Option<Rational>,
        high_closed: bool,
    ) -> Result<Self, MathError> {
        if low.is_none() && low_closed {
            return Err(MathError::DomainError("-infinity endpoint must be open".into()));
        }
        if high.is_none() && high_closed {
            return Err(MathError::DomainError("+infinity endpoint must be open".into()));
        }
        if let (Some(a), Some(b)) = (&low, &high) {
            if a > b || (a == b && !(low_closed && high_closed)) {
                return Err(MathError::DomainError("empty or inverted interval".into()));
            }
        }
        Ok(Self {
            low,
            low_closed,
            high,
            high_closed,
        })
    }

    pub fn contains(&self, x: &Rational) -> bool {
        let ok_low = match &self.low {
            None => true,
            Some(a) => if self.low_closed { x >= a } else { x > a },
        };
        let ok_high = match &self.high {
            None => true,
            Some(b) => if self.high_closed { x <= b } else { x < b },
        };
        ok_low && ok_high
    }

    pub fn intersect(&self, other: &Self) -> Option<Self> {
        let (low, low_closed) = match (&self.low, &other.low) {
            (None, None) => (None, false),
            (Some(a), None) => (Some(a.clone()), self.low_closed),
            (None, Some(b)) => (Some(b.clone()), other.low_closed),
            (Some(a), Some(b)) => {
                if a > b {
                    (Some(a.clone()), self.low_closed)
                } else if b > a {
                    (Some(b.clone()), other.low_closed)
                } else {
                    (Some(a.clone()), self.low_closed && other.low_closed)
                }
            }
        };
        let (high, high_closed) = match (&self.high, &other.high) {
            (None, None) => (None, false),
            (Some(a), None) => (Some(a.clone()), self.high_closed),
            (None, Some(b)) => (Some(b.clone()), other.high_closed),
            (Some(a), Some(b)) => {
                if a < b {
                    (Some(a.clone()), self.high_closed)
                } else if b < a {
                    (Some(b.clone()), other.high_closed)
                } else {
                    (Some(a.clone()), self.high_closed && other.high_closed)
                }
            }
        };
        Self::new(low, low_closed, high, high_closed).ok()
    }

    /// An interval as a stated answer writes it: an inequality in one letter, x > 3, 3 < x, -2 \le x < 2 or x \geq 3,
    /// interval notation, (3, \infty) or [-2, 2), or every number, all real numbers. None where it is none of these.
    pub fn read(stated: &str) -> Option<Self> {
        let mut s = stated.trim().replace("\\(", "").replace("\\)", "").replace('$', "");
        for (from, to) in [
            ("\\geqslant", ">="), ("\\leqslant", "<="), ("\\geq", ">="), ("\\leq", "<="), ("\\ge", ">="), ("\\le", "<="),
            ("\\gt", ">"), ("\\lt", "<"), ("≥", ">="), ("≤", "<="), ("\\infty", "inf"), ("∞", "inf"), ("−", "-"),
            ("\\left", ""), ("\\right", ""), ("\\,", ""),
        ] {
            s = s.replace(from, to);
        }
        let s: String = s.chars().filter(|c| !c.is_whitespace()).collect();
        let lower = s.to_lowercase();
        if matches!(lower.as_str(), "allrealnumbers" | "everyrealnumber" | "\\mathbb{r}" | "ℝ" | "(-inf,inf)") {
            return Self::new(None, false, None, false).ok();
        }
        let number = |t: &str| -> Option<Option<Rational>> {
            match t {
                "inf" | "+inf" | "-inf" => Some(None),
                _ => Rational::parse(t).ok().map(Some),
            }
        };
        // Interval notation.
        if let (Some(open), Some(close)) = (s.chars().next(), s.chars().last()) {
            if matches!(open, '(' | '[') && matches!(close, ')' | ']') && s.len() > 2 {
                if let Some((a, b)) = s[1..s.len() - 1].split_once(',') {
                    if let (Some(low), Some(high)) = (number(a), number(b)) {
                        if (low.is_some() || a == "-inf") && (high.is_some() || b != "-inf") {
                            return Self::new(low, open == '[', high, close == ']').ok();
                        }
                    }
                }
            }
        }
        // An inequality: what is between its signs, and the signs.
        let mut parts: Vec<String> = Vec::new();
        let mut signs: Vec<&str> = Vec::new();
        let mut cur = String::new();
        let chars: Vec<char> = s.chars().collect();
        let mut i = 0;
        while i < chars.len() {
            let two = (chars[i], chars.get(i + 1).copied());
            let sign = match two {
                ('<', Some('=')) => Some(("<=", 2)),
                ('>', Some('=')) => Some((">=", 2)),
                ('<', _) => Some(("<", 1)),
                ('>', _) => Some((">", 1)),
                _ => None,
            };
            match sign {
                Some((op, len)) => {
                    parts.push(std::mem::take(&mut cur));
                    signs.push(op);
                    i += len;
                }
                None => {
                    cur.push(chars[i]);
                    i += 1;
                }
            }
        }
        parts.push(cur);
        let letter = |t: &str| t.chars().count() == 1 && t.chars().all(|c| c.is_ascii_alphabetic());
        let flip = |op: &str| match op {
            "<" => ">",
            ">" => "<",
            "<=" => ">=",
            _ => "<=",
        };
        // The letter on the left of one sign, against a number.
        let one = |op: &str, v: &str| -> Option<Self> {
            let v = Rational::parse(v).ok()?;
            match op {
                ">" => Self::new(Some(v), false, None, false).ok(),
                ">=" => Self::new(Some(v), true, None, false).ok(),
                "<" => Self::new(None, false, Some(v), false).ok(),
                _ => Self::new(None, false, Some(v), true).ok(),
            }
        };
        match (parts.as_slice(), signs.as_slice()) {
            ([l, v], [op]) if letter(l) && !letter(v) => one(op, v),
            ([v, l], [op]) if letter(l) && !letter(v) => one(flip(op), v),
            ([a, l, b], [op1, op2]) if letter(l) => {
                let (a, b) = (Rational::parse(a).ok()?, Rational::parse(b).ok()?);
                let less = |op: &str| op.starts_with('<');
                if less(op1) && less(op2) {
                    Self::new(Some(a), *op1 == "<=", Some(b), *op2 == "<=").ok()
                } else if !less(op1) && !less(op2) {
                    Self::new(Some(b), *op2 == ">=", Some(a), *op1 == ">=").ok()
                } else {
                    None
                }
            }
            _ => None,
        }
    }

    pub fn format_latex(&self) -> String {
        let l = if self.low_closed { "[" } else { "(" };
        let r = if self.high_closed { "]" } else { ")" };
        let a = match &self.low {
            Some(v) => v.format_latex(false),
            None => "-\\infty".to_string(),
        };
        let b = match &self.high {
            Some(v) => v.format_latex(false),
            None => "\\infty".to_string(),
        };
        format!("{l}{a}, {b}{r}")
    }
}

impl fmt::Display for Interval {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let l = if self.low_closed { '[' } else { '(' };
        let r = if self.high_closed { ']' } else { ')' };
        let a = match &self.low {
            Some(v) => v.to_string(),
            None => "-∞".to_string(),
        };
        let b = match &self.high {
            Some(v) => v.to_string(),
            None => "∞".to_string(),
        };
        write!(f, "{l}{a}, {b}{r}")
    }
}

/// Find exact roots of a polynomial `p(x) = 0`:
/// - Deflates exact rational roots via the Rational Root Theorem.
/// - Solves remaining linear or quadratic factor exactly via quadratic formula
///   (returning `Rational`, `RadicalSum`, or optionally `Complex` when `allow_complex = true`).
pub fn solve_poly(poly: &Poly, allow_complex: bool) -> Result<Vec<Value>, MathError> {
    if poly.is_zero() {
        return Err(MathError::DomainError(
            "zero polynomial has infinitely many roots".into(),
        ));
    }
    let mut rem = poly.clone();
    let mut roots: Vec<Value> = Vec::new();

    // Peel off x = 0 roots first.
    while rem.coeffs.first().is_some_and(|c| c.is_zero()) {
        push_unique(&mut roots, Value::Rational(Rational::zero()));
        rem = Poly::new(rem.var, rem.coeffs[1..].to_vec());
    }

    // Peel off rational roots via Rational Root Theorem while degree >= 3 (or to keep rational roots exact).
    while rem.degree().unwrap_or(0) >= 3 {
        let Some(root) = find_rational_root(&rem) else {
            break;
        };
        push_unique(&mut roots, Value::Rational(root.clone()));
        let factor = Poly::new(rem.var, vec![-root, Rational::one()]);
        let (q, r) = rem.div_rem(&factor)?;
        debug_assert!(r.is_zero());
        rem = q;
    }

    match rem.degree().unwrap_or(0) {
        0 => {}
        1 => {
            let b = rem.coeffs[0].clone();
            let a = rem.coeffs[1].clone();
            let r = (-b).checked_div(&a)?;
            push_unique(&mut roots, Value::Rational(r));
        }
        2 => {
            let c = rem.coeffs[0].clone();
            let b = rem.coeffs[1].clone();
            let a = rem.coeffs[2].clone();
            let disc = b.clone() * b.clone() - Rational::from_i64(4) * a.clone() * c.clone();
            let two_a = Rational::from_i64(2) * a.clone();
            if disc.is_zero() {
                let r = (-b).checked_div(&two_a)?;
                push_unique(&mut roots, Value::Rational(r));
            } else if !disc.is_negative() {
                let sqrt_d = RadicalSum::sqrt_rational(&disc)?;
                let neg_b = RadicalSum::from_rational(-b);
                let denom = RadicalSum::from_rational(two_a);
                let r1 = neg_b.sub(&sqrt_d).div(&denom)?;
                let r2 = neg_b.add(&sqrt_d).div(&denom)?;
                for r in [r1, r2] {
                    let val = match r.as_rational() {
                        Some(q) => Value::Rational(q),
                        None => Value::Radical(r),
                    };
                    push_unique(&mut roots, val);
                }
            } else if allow_complex {
                let pos_d = -disc;
                let Some(im_num) = pos_d.exact_sqrt() else {
                    return Err(MathError::DomainError(
                        "non-rational imaginary radical roots require radical-complex extension".into(),
                    ));
                };
                let re_part = (-b).checked_div(&two_a)?;
                let im_part = im_num.checked_div(&two_a)?.abs();
                push_unique(&mut roots, Value::Complex(Complex::new(re_part.clone(), -im_part.clone())));
                push_unique(&mut roots, Value::Complex(Complex::new(re_part, im_part)));
            }
        }
        deg => {
            return Err(MathError::DomainError(format!(
                "irreducible degree-{deg} polynomial has no closed-form rational/quadratic roots"
            )));
        }
    }

    // Rational factors come out in trial order. The final quadratic may have a
    // negative leading coefficient. Insert its (at most two) surds by certified comparison.
    if roots.len() > 1 && !matches!(roots.last(), Some(Value::Complex(_))) {
        let first_surd = roots.partition_point(|v| v.as_rational().is_some());
        roots[..first_surd].sort_by(|a, b| a.as_rational().cmp(&b.as_rational()));
        for i in first_surd..roots.len() {
            let mut j = i;
            while j > 0 && crate::approx::compare(&roots[j], &roots[j - 1])?.is_lt() {
                roots.swap(j, j - 1);
                j -= 1;
            }
        }
    }
    Ok(roots)
}

fn push_unique(list: &mut Vec<Value>, v: Value) {
    if !list.contains(&v) {
        list.push(v);
    }
}

fn find_rational_root(poly: &Poly) -> Option<Rational> {
    // Clear denominators so all coefficients are integers.
    let mut denom_lcm = BigInt::from(1u8);
    for c in &poly.coeffs {
        denom_lcm = denom_lcm.lcm(c.denom());
    }
    let scale = Rational::new(denom_lcm, BigInt::from(1u8)).ok()?;
    let int_poly = poly.scale(&scale);
    let a0 = int_poly.coeffs.first()?.numer().abs().to_u64()?;
    let an = int_poly.coeffs.last()?.numer().abs().to_u64()?;
    if a0 == 0 || an == 0 || a0 > 1_000_000 || an > 1_000_000 {
        return None;
    }
    let p_divs = positive_divisors(a0);
    let q_divs = positive_divisors(an);
    for p in &p_divs {
        for q in &q_divs {
            if num_integer::gcd(*p, *q) != 1 {
                continue;
            }
            for sign in [1i64, -1i64] {
                let cand = Rational::from_ratio(sign * (*p as i64), *q as i64).ok()?;
                if poly.eval(&cand).is_zero() {
                    return Some(cand);
                }
            }
        }
    }
    None
}

fn positive_divisors(n: u64) -> Vec<u64> {
    let mut low = Vec::new();
    let mut high = Vec::new();
    let mut d = 1u64;
    while d.saturating_mul(d) <= n {
        if n % d == 0 {
            low.push(d);
            if d != n / d {
                high.push(n / d);
            }
        }
        d += 1;
    }
    high.reverse();
    low.extend(high);
    low
}

/// Solve a linear inequality `a*x + b <op> 0` (`op` in `"<"`, `"<="`, `">"`, `">="`).
pub fn solve_linear_inequality(a: &Rational, b: &Rational, op: &str) -> Result<Interval, MathError> {
    if a.is_zero() {
        return Err(MathError::DomainError(
            "linear inequality requires nonzero leading coefficient".into(),
        ));
    }
    let bound = (-b.clone()).checked_div(a)?;
    let flipped = a.is_negative();
    let eff = match (op, flipped) {
        ("<", false) | (">", true) => "<",
        ("<=", false) | (">=", true) => "<=",
        (">", false) | ("<", true) => ">",
        (">=", false) | ("<=", true) => ">=",
        _ => {
            return Err(MathError::DomainError(format!(
                "inequality operator must be <, <=, >, or >=, got {op:?}"
            )))
        }
    };
    match eff {
        "<" => Interval::new(None, false, Some(bound), false),
        "<=" => Interval::new(None, false, Some(bound), true),
        ">" => Interval::new(Some(bound), false, None, false),
        ">=" => Interval::new(Some(bound), true, None, false),
        _ => unreachable!(),
    }
}

#[cfg(test)]
mod interval_reading {
    use super::*;

    fn r(n: i64) -> Option<Rational> {
        Some(Rational::from_i64(n))
    }

    #[test]
    fn an_interval_is_read_as_it_is_stated() {
        let above = Interval::new(r(3), false, None, false).unwrap();
        for stated in ["x > 3", "3 < x", "\\(x \\gt 3\\)", "(3, \\infty)", "(3, ∞)"] {
            assert_eq!(Interval::read(stated), Some(above.clone()), "{stated}");
        }
        assert_eq!(Interval::read("x \\geq 3"), Interval::new(r(3), true, None, false).ok());
        assert_eq!(Interval::read("-2 \\le x < 2"), Interval::new(r(-2), true, r(2), false).ok());
        assert_eq!(Interval::read("2 > x >= -2"), Interval::new(r(-2), true, r(2), false).ok());
        assert_eq!(Interval::read("all real numbers"), Interval::new(None, false, None, false).ok());
        assert_eq!(Interval::read("x > y"), None);
        assert_eq!(Interval::read("-2 < x > 2"), None);
        assert!(Value::Interval(above).matches_answer("x > 3", Some(crate::ShowAs::Math), None).unwrap());
    }
}
