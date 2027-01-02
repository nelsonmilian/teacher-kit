//! Exact decisions about numbers that have no exact decimal: whether √2 < 1.415, what π · 25 is to the nearest tenth.
//! Each value is held between two rationals that close in on it, and a question is answered only once both ends give
//! the same answer, so a rounding or a comparison is never a guess made from a computer's approximation.

use num_bigint::BigInt;
use num_traits::One;

use crate::{MathError, PiExpr, RadicalSum, Rational, Value};

/// π to 210 places (mpmath). Its first `k` places, cut there, give a lower bound; one more in the last place an upper.
const PI_PLACES: &str = "141592653589793238462643383279502884197169399375105820974944592307816406286208998628034825342117067982148086513282306647093844609550582231725359408128481117450284102701938521105559644622948954930381964428810975";

/// The places tried, one after another: questions about school numbers settle in the first.
pub(crate) const PLACES: [u32; 5] = [12, 30, 60, 120, 200];

fn ten_pow(k: u32) -> BigInt {
    BigInt::from(10u8).pow(k)
}

pub(crate) fn pi_bounds(k: u32) -> (Rational, Rational) {
    let digits = format!("3{}", &PI_PLACES[..k as usize]);
    let n: BigInt = digits.parse().expect("digits of pi");
    let d = ten_pow(k);
    let lo = Rational::new(n.clone(), d.clone()).expect("nonzero");
    let hi = Rational::new(n + BigInt::one(), d).expect("nonzero");
    (lo, hi)
}

/// c · [lo, hi], the ends swapped where c is below zero.
fn scale(c: &Rational, lo: Rational, hi: Rational) -> (Rational, Rational) {
    if c.is_negative() {
        (c.clone() * hi, c.clone() * lo)
    } else {
        (c.clone() * lo, c.clone() * hi)
    }
}

fn radical_bounds(r: &RadicalSum, k: u32) -> (Rational, Rational) {
    let mut lo = Rational::zero();
    let mut hi = Rational::zero();
    for (n, c) in &r.terms {
        if *n == 1 {
            lo = lo + c.clone();
            hi = hi + c.clone();
            continue;
        }
        let d = ten_pow(k);
        let s = (BigInt::from(*n) * &d * &d).sqrt();
        let a = Rational::new(s.clone(), d.clone()).expect("nonzero");
        let b = Rational::new(s + BigInt::one(), d).expect("nonzero");
        let rad = Rational::new(BigInt::from(*n), BigInt::one()).expect("nonzero");
        crate::certified!(
            crate::school::exponents::check_sqrt_bracket(
                &rad.to_ratio(),
                &a.to_ratio(),
                &b.to_ratio(),
            ),
            "radical_bounds failed proved sqrt bracket check"
        );
        let (x, y) = scale(c, a, b);
        lo = lo + x;
        hi = hi + y;
    }
    (lo, hi)
}

fn pi_expr_bounds(p: &PiExpr, k: u32) -> (Rational, Rational) {
    let (a, b) = pi_bounds(k);
    let (x, y) = scale(&p.pi_coeff, a, b);
    (p.rational.clone() + x, p.rational.clone() + y)
}

/// Enclose a real value using `k` places of working precision. A small
/// denominator may require a second attempt with more places.
pub fn bounds(v: &Value, k: u32) -> Option<(Rational, Rational)> {
    match v {
        Value::Rational(r) => Some((r.clone(), r.clone())),
        Value::Radical(r) => Some(radical_bounds(r, k)),
        Value::Pi(p) => Some(pi_expr_bounds(p, k)),
        Value::Exact(x) => x.bounds(k),
        Value::RealRoot(r) => r.bounds(k),
        _ => None,
    }
}

/// ln of every number from lo to hi, both above zero, between two rationals: `k` places of working precision.
pub fn ln_bounds(lo: &Rational, hi: &Rational, k: u32) -> Option<(Rational, Rational)> {
    crate::exact::bounds::ln_range(lo, hi, k)
}

fn undecided(what: &str) -> MathError {
    MathError::DomainError(format!("could not decide {what} from 200 places of each number"))
}

/// If `v` is a nonnegative rational `q` or a nonnegative single-term square root `c * sqrt(n)`,
/// return its exact squared radicand `q^2` or `c^2 * n` so `sqrt(radicand) == v`.
fn nonneg_sqrt_radicand(v: &Value) -> Option<Rational> {
    match v {
        Value::Rational(q) if !q.is_negative() => Some(q.clone() * q.clone()),
        Value::Radical(r) => {
            if r.terms.is_empty() {
                return Some(Rational::zero());
            }
            if r.terms.len() == 1 {
                let (&n, c) = r.terms.iter().next().unwrap();
                if !c.is_negative() {
                    let n_rat = Rational::new(BigInt::from(n), BigInt::one()).ok()?;
                    return Some(c.clone() * c.clone() * n_rat);
                }
            }
            None
        }
        _ => None,
    }
}

/// Order two real numbers. An equality requires an exact proof. Overlapping
/// bounds at the precision limit leave the comparison undecided.
pub fn compare(a: &Value, b: &Value) -> Result<std::cmp::Ordering, MathError> {
    use std::cmp::Ordering;
    if let (Value::Rational(x), Value::Rational(y)) = (a, b) {
        return Ok(x.cmp(y));
    }
    // A complex number with no imaginary part is the real number it is: Complex(3, 0) < 4. Any other complex number
    // has no place in an order, so it is refused with what can be compared instead.
    match (a, b) {
        (Value::Complex(z), _) if z.is_real() => return compare(&Value::Rational(z.re.clone()), b),
        (_, Value::Complex(z)) if z.is_real() => return compare(a, &Value::Rational(z.re.clone())),
        _ => {}
    }
    if let Some(z) = [a, b].into_iter().find(|v| v.is_number() && !v.is_real_number()) {
        return Err(MathError::TypeError(format!(
            "{z} is a complex number, and complex numbers have no order: none is larger or smaller than another. \
             Compare a part or the size: Complex(1, 2).re() < 3, or Complex(1, 2).abs() < 3."
        )));
    }
    if let (Some(ra), Some(rb)) = (nonneg_sqrt_radicand(a), nonneg_sqrt_radicand(b)) {
        let ord = ra.cmp(&rb);
        let op = match ord {
            Ordering::Less => crate::school::order::CmpOp::Lt,
            Ordering::Equal => crate::school::order::CmpOp::Eq,
            Ordering::Greater => crate::school::order::CmpOp::Gt,
        };
        crate::certified!(
            crate::school::exponents::check_sqrt_order(&ra.to_ratio(), op, &rb.to_ratio()),
            "sqrt order comparison failed proved check"
        );
        return Ok(ord);
    }
    if let (Value::RealRoot(x), Value::RealRoot(y)) = (a, b) {
        return x.cmp_root(y);
    }
    if let (Value::RealRoot(x), Value::Rational(q)) = (a, b) {
        return Ok(x.cmp_rational(q));
    }
    if let (Value::Rational(q), Value::RealRoot(x)) = (a, b) {
        return Ok(x.cmp_rational(q).reverse());
    }
    if matches!(a, Value::RealRoot(_)) || matches!(b, Value::RealRoot(_)) {
        if !a.is_real_number() || !b.is_real_number() {
            return Err(MathError::TypeError("only real numbers can be ordered".into()));
        }
        for k in PLACES {
            let (Some((alo, ahi)), Some((blo, bhi))) = (bounds(a, k), bounds(b, k)) else {
                continue;
            };
            if ahi < blo {
                return Ok(Ordering::Less);
            }
            if bhi < alo {
                return Ok(Ordering::Greater);
            }
        }
        return Err(undecided("the order"));
    }
    if matches!(a, Value::Exact(_)) || matches!(b, Value::Exact(_)) {
        if !a.is_real_number() || !b.is_real_number() {
            return Err(MathError::TypeError("only real numbers can be ordered".into()));
        }
        let d = crate::Exact::from_value(a)?.add(&crate::Exact::from_value(b)?.neg())?;
        return d.sign();
    }
    let diff = match (a, b) {
        (Value::Radical(x), Value::Radical(y)) => Some(Value::Radical(x.sub(y))),
        (Value::Radical(x), Value::Rational(y)) => Some(Value::Radical(x.sub(&RadicalSum::from_rational(y.clone())))),
        (Value::Rational(x), Value::Radical(y)) => Some(Value::Radical(RadicalSum::from_rational(x.clone()).sub(y))),
        (Value::Pi(x), Value::Pi(y)) => Some(Value::Pi(x.sub(y))),
        (Value::Pi(x), Value::Rational(y)) => Some(Value::Pi(x.sub(&PiExpr::from_rational(y.clone())))),
        (Value::Rational(x), Value::Pi(y)) => Some(Value::Pi(PiExpr::from_rational(x.clone()).sub(y))),
        _ => None,
    };
    if let Some(d) = diff {
        let zero = match &d {
            Value::Radical(r) => r.is_zero(),
            Value::Pi(p) => p.is_zero(),
            _ => false,
        };
        if zero {
            return Ok(Ordering::Equal);
        }
        for k in PLACES {
            let (lo, hi) = bounds(&d, k).ok_or_else(|| undecided("the order"))?;
            if hi.is_negative() {
                return Ok(Ordering::Less);
            }
            if !lo.is_negative() && !lo.is_zero() {
                return Ok(Ordering::Greater);
            }
        }
        return Err(undecided("the order"));
    }
    if bounds(a, 1).is_none() || bounds(b, 1).is_none() {
        return Err(MathError::TypeError(format!("cannot compare {} and {}", a.type_name(), b.type_name())));
    }
    // A sum of roots and an expression in π: never equal (π is not a sum of square roots), so their bounds part.
    for k in PLACES {
        let (alo, ahi) = bounds(a, k).unwrap();
        let (blo, bhi) = bounds(b, k).unwrap();
        if ahi < blo {
            return Ok(Ordering::Less);
        }
        if bhi < alo {
            return Ok(Ordering::Greater);
        }
    }
    Err(undecided("the order"))
}

/// x to the nearest 10^-places (places may be below zero: −2 rounds to the nearest hundred), halves away from zero,
/// as the page engine rounds.
pub fn round_rational(x: &Rational, places: i32) -> Result<Rational, MathError> {
    let unit = Rational::from_i64(10).pow_i32(-places)?;
    let scaled = x.checked_div(&unit)?;
    let half = Rational::from_ratio(1, 2)?;
    let n = if scaled.is_negative() {
        -((-scaled.clone()) + half).floor()
    } else {
        (scaled + half).floor()
    };
    let out = Rational::new(n.clone(), BigInt::one())? * unit.clone();
    Rational::assert_round_half_away_checked(x, &unit, &n, &out);
    Ok(out)
}

/// A value rounded, floored or ceiled to a rational, decided only where every bound gives the same result.
pub fn settle(v: &Value, what: &str, f: impl Fn(&Rational) -> Result<Rational, MathError>) -> Result<Rational, MathError> {
    if let Value::Rational(r) = v {
        return f(r);
    }
    for k in PLACES {
        let Some((lo, hi)) = bounds(v, k) else {
            if v.is_real_number() {
                continue;
            }
            return Err(MathError::TypeError(format!("cannot take {what} of {}", v.type_name())));
        };
        let (a, b) = (f(&lo)?, f(&hi)?);
        if a == b {
            return Ok(a);
        }
    }
    Err(undecided(what))
}

pub fn round_value(v: &Value, places: i32) -> Result<Rational, MathError> {
    settle(v, "the rounding", |r| round_rational(r, places))
}

pub fn floor_value(v: &Value) -> Result<Rational, MathError> {
    settle(v, "the floor", |r| Ok(r.floor_checked()))
}

pub fn ceil_value(v: &Value) -> Result<Rational, MathError> {
    settle(v, "the ceiling", |r| Ok(r.ceil_checked()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cmp::Ordering;

    fn sqrt(n: i64) -> Value {
        Value::Radical(RadicalSum::sqrt_rational(&Rational::from_i64(n)).unwrap())
    }

    #[test]
    fn rounds_and_compares_numbers_with_no_exact_decimal() {
        let area = Value::Pi(PiExpr::pi_multiple(Rational::from_i64(25)));
        assert_eq!(round_value(&area, 1).unwrap().format_decimal().unwrap(), "78.5");
        assert_eq!(round_value(&area, 2).unwrap().format_decimal().unwrap(), "78.54");
        assert_eq!(round_value(&sqrt(2), 3).unwrap().format_decimal().unwrap(), "1.414");
        assert_eq!(floor_value(&sqrt(50)).unwrap(), Rational::from_i64(7));
        assert_eq!(ceil_value(&sqrt(50)).unwrap(), Rational::from_i64(8));
        assert_eq!(round_rational(&Rational::from_i64(1250), -2).unwrap(), Rational::from_i64(1300));
        assert_eq!(round_rational(&Rational::from_i64(-1250), -2).unwrap(), Rational::from_i64(-1300));
        assert_eq!(compare(&sqrt(2), &Value::Rational(Rational::from_i64(2))).unwrap(), Ordering::Less);
        assert_eq!(compare(&Value::Pi(PiExpr::pi()), &Value::Rational(Rational::from_i64(3))).unwrap(), Ordering::Greater);
        assert_eq!(compare(&Value::Pi(PiExpr::pi()), &sqrt(10)).unwrap(), Ordering::Less);
        assert_eq!(compare(&sqrt(8), &Value::Radical(RadicalSum::sqrt_rational(&Rational::from_i64(2)).unwrap().add(&RadicalSum::sqrt_rational(&Rational::from_i64(2)).unwrap()))).unwrap(), Ordering::Equal);
    }

    #[test]
    fn a_log_of_numbers_from_one_end_to_the_other_is_held_between_two_rationals() {
        let q = |n: i64, d: i64| Rational::new(n.into(), d.into()).unwrap();
        let (lo, hi) = ln_bounds(&q(1, 2), &q(3, 1), 20).unwrap();
        // ln(1/2) = -0.693147180559945..., ln 3 = 1.098612288668109...
        assert!(lo <= q(-693_147_180_559_945, 1_000_000_000_000_000) && lo > q(-693_147_180_559_946, 1_000_000_000_000_000));
        assert!(hi >= q(1_098_612_288_668_109, 1_000_000_000_000_000) && hi < q(1_098_612_288_668_110, 1_000_000_000_000_000));
        assert_eq!(ln_bounds(&q(1, 1), &q(1, 1), 20), Some((Rational::zero(), Rational::zero())));
        assert!(ln_bounds(&q(0, 1), &q(1, 1), 20).is_none());
        assert!(ln_bounds(&q(-1, 1), &q(1, 1), 20).is_none());
    }
}
