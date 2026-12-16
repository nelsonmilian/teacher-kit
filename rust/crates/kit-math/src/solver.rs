use std::fmt;

use num_bigint::BigInt;
use num_integer::Integer;
use num_traits::{Signed, ToPrimitive};
use serde::{Deserialize, Serialize};

use crate::{trig, Exact, MathError, Poly, RadicalSum, Rational, Value};

mod factors;
pub(crate) use factors::rational_parts;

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
        let out = ok_low && ok_high;
        if let (Some(a), Some(b)) = (&self.low, &self.high) {
            assert_eq!(
                crate::school::series::check_interval_mem(
                    &a.to_ratio(),
                    self.low_closed,
                    &b.to_ratio(),
                    self.high_closed,
                    &x.to_ratio(),
                ),
                Ok(out),
                "interval membership failed proved check"
            );
        }
        out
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
/// - Solves linear and quadratic factors and equations in a single power of x.
/// - Returns an error if it cannot produce the complete requested set.
pub fn solve_poly(poly: &Poly, allow_complex: bool) -> Result<Vec<Value>, MathError> {
    if poly.is_zero() {
        return Err(MathError::DomainError(
            "zero polynomial has infinitely many roots".into(),
        ));
    }
    let mut rem = poly.clone();
    let mut roots: Vec<Value> = Vec::new();

    // Peel off x = 0 roots first.
    let zeros = rem.coeffs.iter().take_while(|c| c.is_zero()).count();
    if zeros > 0 {
        roots.push(Value::Rational(Rational::zero()));
        rem.coeffs.drain(..zeros);
    }

    // Prefer y = x^n before removing rational roots: division by x-1 would
    // hide the structure of x^6-1, losing four of its complex roots.
    while rem.degree().unwrap_or(0) >= 3 {
        // Test the original variable first. A real zero in y need not
        // give a real zero in x if y = x².
        if !allow_complex && factors::no_real_roots(&rem)? {
            return ordered(roots);
        }
        if let Some(values) = power_roots(&rem, allow_complex)? {
            roots.extend(values);
            return ordered(roots);
        }
        if let Some(root) = find_rational_root(&rem) {
            roots.push(Value::Rational(root.clone()));
            let factor = Poly::new(rem.var, vec![-root, Rational::one()]);
            let (q, r) = rem.div_rem(&factor)?;
            debug_assert!(r.is_zero());
            rem = q;
            continue;
        }
        if let Some((factor, quotient)) = factors::split(&rem) {
            roots.extend(solve_poly(&factor, allow_complex)?);
            rem = quotient;
            continue;
        }
        if allow_complex {
            if let Some(values) = factors::from_binomial(&rem)? {
                roots.extend(values);
                return ordered(roots);
            }
        }
        break;
    }

    match rem.degree().unwrap_or(0) {
        0 => {}
        1 => {
            let b = rem.coeffs[0].clone();
            let a = rem.coeffs[1].clone();
            let r = (-b).checked_div(&a)?;
            roots.push(Value::Rational(r));
        }
        2 => {
            let c = rem.coeffs[0].clone();
            let b = rem.coeffs[1].clone();
            let a = rem.coeffs[2].clone();
            let disc = b.clone() * b.clone() - Rational::from_i64(4) * a.clone() * c.clone();
            assert!(
                crate::school::poly::check_quadratic_disc(
                    &a.to_ratio(),
                    &b.to_ratio(),
                    &c.to_ratio(),
                    &disc.to_ratio(),
                ),
                "quadratic discriminant failed proved check"
            );
            let two_a = Rational::from_i64(2) * a.clone();
            if disc.is_zero() {
                let r = (-b.clone()).checked_div(&two_a)?;
                assert!(
                    crate::school::poly::check_quadratic_root(
                        &a.to_ratio(),
                        &b.to_ratio(),
                        &c.to_ratio(),
                        &r.to_ratio(),
                    ),
                    "double quadratic root failed proved check"
                );
                assert!(
                    crate::school::poly::check_quadratic_vieta(
                        &a.to_ratio(),
                        &b.to_ratio(),
                        &c.to_ratio(),
                        &r.to_ratio(),
                        &r.to_ratio(),
                    ),
                    "double quadratic Vieta failed proved check"
                );
                roots.push(Value::Rational(r));
            } else if !disc.is_negative() {
                let sqrt_d = RadicalSum::sqrt_rational(&disc)?;
                let neg_b = RadicalSum::from_rational(-b.clone());
                let denom = RadicalSum::from_rational(two_a);
                let r1 = neg_b.sub(&sqrt_d).div(&denom)?;
                let r2 = neg_b.add(&sqrt_d).div(&denom)?;
                if let (Some(q1), Some(q2)) = (r1.as_rational(), r2.as_rational()) {
                    assert!(
                        crate::school::poly::check_quadratic_root(
                            &a.to_ratio(),
                            &b.to_ratio(),
                            &c.to_ratio(),
                            &q1.to_ratio(),
                        ) && crate::school::poly::check_quadratic_root(
                            &a.to_ratio(),
                            &b.to_ratio(),
                            &c.to_ratio(),
                            &q2.to_ratio(),
                        ) && crate::school::poly::check_quadratic_vieta(
                            &a.to_ratio(),
                            &b.to_ratio(),
                            &c.to_ratio(),
                            &q1.to_ratio(),
                            &q2.to_ratio(),
                        ),
                        "rational quadratic roots failed proved root/Vieta checks"
                    );
                }
                for r in [r1, r2] {
                    let val = match r.as_rational() {
                        Some(q) => Value::Rational(q),
                        None => Value::Radical(r),
                    };
                    roots.push(val);
                }
            } else if allow_complex {
                let real = Exact::rational((-b).checked_div(&two_a)?);
                let imag = Exact::from_value(&Exact::nth_root(&(-disc), 2)?)?
                    .scale(&Rational::one().checked_div(&two_a.abs())?)?;
                roots.push(Exact::complex(&real, &imag.neg())?.into_value());
                roots.push(Exact::complex(&real, &imag)?.into_value());
            }
        }
        deg => {
            return Err(MathError::DomainError(format!(
                "cannot find all roots of the remaining degree-{deg} polynomial exactly"
            )));
        }
    }
    ordered(roots)
}

/// Substitute y = x^n and solve the smaller polynomial in y.
/// A real solve takes only the real branches. For complex solutions use all
/// n rotations, including when the real target is negative.
fn power_roots(poly: &Poly, complex: bool) -> Result<Option<Vec<Value>>, MathError> {
    let n = poly
        .coeffs
        .iter()
        .enumerate()
        .skip(1)
        .filter(|(_, c)| !c.is_zero())
        .fold(0usize, |g, (j, _)| g.gcd(&j));
    if !(2..=64).contains(&n) {
        return Ok(None);
    }
    let reduced = Poly::new(poly.var, poly.coeffs.iter().step_by(n).cloned().collect());
    let targets = solve_poly(&reduced, complex)?;
    let mut roots = vec![];
    for target in targets {
        let t = Exact::from_value(&target)?;
        if !t.is_real() {
            let length = t.mul(&t.conj())?.root(2)?;
            let u = t.part(false);
            let below = t.part(true).sign()?.is_lt();
            if n > 2 {
                // The inverse checks the proposed angle exactly. An unsupported
                // angle stops the solve before any subset of roots can escape.
                let cosine = u.div(&length)?.into_value();
                let degrees = trig::inverse_angle("acos", &cosine)?.to_degrees()?;
                let phase = if below { -degrees } else { degrees };
                rotations(&mut roots, &length.root(n as u32)?, phase, n)?;
                continue;
            }
            // For u + iv the two square roots are ±(a+ib), with
            // a² = (|z|+u)/2 and b² = (|z|-u)/2. Choose the sign of b
            // from v so their product has the correct imaginary part.
            let half = Rational::from_ratio(1, 2)?;
            let a = length.add(&u)?.scale(&half)?.root(2)?;
            let b = length.add(&u.neg())?.scale(&half)?.root(2)?;
            let b = if below { b.neg() } else { b };
            let z = Exact::complex(&a, &b)?;
            roots.push(z.neg().into_value());
            roots.push(z.into_value());
            continue;
        }
        let sign = t.sign()?;
        if sign.is_eq() {
            roots.push(Value::Rational(Rational::zero()));
            continue;
        }
        if !complex && n % 2 == 0 && sign.is_lt() {
            continue;
        }
        let radius = match &target {
            Value::Rational(q) => Exact::from_value(&Exact::nth_root(&q.abs(), n as u64)?)?,
            _ if sign.is_lt() => t.neg().root(n as u32)?,
            _ => t.root(n as u32)?,
        };
        if !complex {
            if n % 2 == 0 || sign.is_lt() {
                roots.push(radius.neg().into_value());
            }
            if sign.is_gt() {
                roots.push(radius.into_value());
            }
            continue;
        }
        rotations(&mut roots, &radius, Rational::from_i64(if sign.is_lt() { 180 } else { 0 }), n)?;
    }
    Ok(Some(roots))
}

fn rotations(roots: &mut Vec<Value>, radius: &Exact, phase: Rational, n: usize) -> Result<(), MathError> {
    let step = Rational::from_ratio(360, n as i64)?;
    let first = phase.checked_div(&Rational::from_i64(n as i64))?;
    for j in 0..n {
        let angle = first.clone() + step.clone() * Rational::from_i64(j as i64);
        let (y, x) = trig::sin_cos(&angle)?;
        roots.push(radius.mul(&Exact::complex(&x, &y)?)?.into_value());
    }
    Ok(())
}

// An equal root can arrive in two forms from different factors, such
// as 1+√2 and ∛(7+5√2). Use the same exact comparison for insertion and
// deduplication. A comparison that cannot be certified fails the solve.
fn insert_distinct<T>(
    items: &mut Vec<T>,
    value: T,
    compare: impl Fn(&T, &T) -> Result<std::cmp::Ordering, MathError>,
) -> Result<(), MathError> {
    use std::cmp::Ordering;
    let (mut lo, mut hi) = (0, items.len());
    while lo < hi {
        let mid = lo + (hi - lo) / 2;
        match compare(&value, &items[mid])? {
            Ordering::Equal => return Ok(()),
            Ordering::Less => hi = mid,
            Ordering::Greater => lo = mid + 1,
        }
    }
    items.insert(lo, value);
    Ok(())
}

// Ascending real roots, then non-real roots ordered left to right and bottom to top.
fn ordered(roots: Vec<Value>) -> Result<Vec<Value>, MathError> {
    if roots.len() <= 1 {
        return Ok(roots);
    }
    let mut real = Vec::with_capacity(roots.len());
    let mut others = Vec::new();
    for root in roots {
        if root.is_real_number() {
            insert_distinct(&mut real, root, crate::approx::compare)?;
        } else {
            let z = Exact::from_value(&root)?;
            let entry = (z.part(false).into_value(), z.part(true).into_value(), root);
            insert_distinct(&mut others, entry, |a, b| {
                let re = crate::approx::compare(&a.0, &b.0)?;
                if re.is_eq() {
                    crate::approx::compare(&a.1, &b.1)
                } else {
                    Ok(re)
                }
            })?;
        }
    }
    real.extend(others.into_iter().map(|(_, _, root)| root));
    Ok(real)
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
        if n.is_multiple_of(d) {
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
    let cmp_op = match op {
        "<" => crate::school::order::CmpOp::Lt,
        "<=" => crate::school::order::CmpOp::Le,
        ">" => crate::school::order::CmpOp::Gt,
        ">=" => crate::school::order::CmpOp::Ge,
        _ => unreachable!(),
    };
    let sample = match eff {
        "<" | "<=" => bound.clone() - Rational::one(),
        ">" | ">=" => bound.clone() + Rational::one(),
        _ => unreachable!(),
    };
    assert!(
        crate::school::geometry::check_halfplane(
            &a.to_ratio(),
            &b.to_ratio(),
            &Rational::zero().to_ratio(),
            cmp_op,
            &sample.to_ratio(),
            &Rational::one().to_ratio(),
        ),
        "linear inequality sample failed proved halfplane check"
    );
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
