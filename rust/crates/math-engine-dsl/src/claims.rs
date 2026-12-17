//! Decidable claims over real intervals, integer progressions and complete residue systems.
use crate::classroom::{error, text};
use math_engine_core::{roots, Interval, MathError, Poly, Rational, Value};
use num_integer::Integer;
use num_traits::ToPrimitive;
use std::cmp::Ordering;

type Result<T> = std::result::Result<T, MathError>;

#[derive(Default)]
struct Integers {
    low: Option<i64>,
    high: Option<i64>,
    parity: Option<i64>,
}

fn integer(v: &Value) -> Result<i64> {
    v.as_rational()
        .filter(|q| q.is_integer())
        .and_then(|q| q.numer().to_i64())
        .filter(|n| n.unsigned_abs() <= 9_007_199_254_740_991)
        .ok_or_else(|| error("Expected a whole number in range."))
}
fn bounds(a: &Value, b: &Value) -> Result<(i64, i64)> {
    let (a, b) = (integer(a)?, integer(b)?);
    if b < a || b - a > 200_000 {
        return Err(error(
            "Use increasing integer endpoints at most 200000 apart.",
        ));
    }
    Ok((a, b))
}
enum Domain {
    Real(Interval),
    Discrete(Integers),
}
fn domain(v: Option<&Value>, default: &str) -> Result<Domain> {
    let s = match v {
        Some(Value::Interval(iv)) => return Ok(Domain::Real(iv.clone())),
        Some(Value::List(ls) | Value::Tuple(ls)) if ls.len() == 2 => {
            let (a, b) = bounds(&ls[0], &ls[1])?;
            return Ok(Domain::Discrete(Integers {
                low: Some(a),
                high: Some(b),
                parity: None,
            }));
        }
        Some(v) => text(v)?.trim(),
        None => default,
    };
    let mut z = Integers::default();
    let zero = Some(Rational::zero());
    match s {
        "integer" | "integers" => {}
        "whole" | "whole numbers" => z.low = Some(0),
        "counting" | "natural" | "positive integer" | "positive integers" | "natural numbers" => {
            z.low = Some(1)
        }
        "negative integer" | "negative integers" => z.high = Some(-1),
        "even" | "odd" | "even numbers" | "odd numbers" => {
            z.parity = Some(i64::from(s.starts_with("odd")))
        }
        "real" | "reals" | "real numbers" => {
            return Ok(Domain::Real(Interval::new(None, false, None, false)?))
        }
        "positive" | "nonnegative" => {
            return Ok(Domain::Real(Interval::new(
                zero,
                s == "nonnegative",
                None,
                false,
            )?))
        }
        "negative" => return Ok(Domain::Real(Interval::new(None, false, zero, false)?)),
        _ => return Err(error("Unknown claim domain.")),
    }
    Ok(Domain::Discrete(z))
}

fn poly(v: &Value, var: char) -> Result<Poly> {
    let p = match v {
        Value::Poly(p) => p.clone(),
        Value::Rational(n) => Poly::constant(var, n.clone()),
        Value::Text(t) => math_engine_core::parse_linear_poly(
            t,
            t.chars().find(char::is_ascii_alphabetic).unwrap_or(var),
        )?,
        _ => return Err(error("Use polynomials with rational coefficients.")),
    };
    if p.degree().unwrap_or(0) > 16 || p.coeffs.iter().any(|v| v.bits() > 128) {
        return Err(error("The polynomial is too large for a claim."));
    }
    Ok(p)
}

fn verdict(truths: impl IntoIterator<Item = bool>, es: bool) -> Result<Value> {
    let (mut yes, mut no) = (false, false);
    for b in truths {
        yes |= b;
        no |= !b;
    }
    let i = match (yes, no) {
        (true, false) => 0,
        (true, true) => 1,
        (false, true) => 2,
        _ => return Err(error("Empty domain.")),
    };
    let words = if es {
        ["siempre", "a veces", "nunca"]
    } else {
        ["always", "sometimes", "never"]
    };
    Ok(Value::Verdict(words[i].into()))
}

fn attained(p: &Poly, d: Domain) -> Result<Vec<Ordering>> {
    if p.degree().unwrap_or(0) == 0 {
        return Ok(vec![p.eval(&Rational::zero()).cmp(&Rational::zero())]);
    }
    let z = match d {
        Domain::Real(iv) => {
            return roots::signs(
                p,
                iv.low.as_ref(),
                iv.low_closed,
                iv.high.as_ref(),
                iv.high_closed,
            )
        }
        Domain::Discrete(z) => z,
    };
    // Between successive real roots the sign is constant. Inspect the closest
    // integer of either parity on both sides of each root, and each finite end.
    let row = roots::Sturm::new(p)?;
    let mut near = vec![0];
    near.extend(z.low);
    near.extend(z.high);
    for root in row.rounded(&(-row.bound.clone()), &row.bound, 0)? {
        near.push(
            root.numer()
                .to_i64()
                .filter(|n| n.unsigned_abs() < i64::MAX as u64 - 4)
                .ok_or_else(|| error("Integer root bound too large."))?,
        );
    }
    Ok(near
        .into_iter()
        .flat_map(|n| n - 2..=n + 2)
        .filter(|&k| {
            z.low.is_none_or(|a| k >= a)
                && z.high.is_none_or(|b| k <= b)
                && z.parity.is_none_or(|r| k.rem_euclid(2) == r)
        })
        .map(|n| p.eval(&Rational::from_i64(n)).cmp(&Rational::zero()))
        .collect())
}

pub fn decide(name: &str, args: &[Value]) -> Result<Value> {
    let (args, es) = match args {
        [args @ .., Value::Text(lang)] if lang == "en" || lang == "es" => (args, lang == "es"),
        _ => (args, false),
    };
    match (name, args) {
        ("claim_divisors", [v, a, b]) => {
            let n = integer(v)?;
            let (a, b) = bounds(a, b)?;
            if a <= 0 {
                return Err(error("Divisors must be positive."));
            }
            verdict((a..=b).map(|k| n % k == 0), es)
        }
        ("claim", [a, op, b, rest @ ..]) if rest.len() <= 1 => {
            let mut left = poly(a, 'x')?;
            let mut right = poly(b, left.var)?;
            if left.degree().unwrap_or(0) == 0 {
                left.var = right.var;
            } else if right.degree().unwrap_or(0) == 0 {
                right.var = left.var;
            }
            let gap = left.sub(&right)?;
            let holds: fn(Ordering) -> bool = match text(op)?.trim() {
                "=" | "==" => Ordering::is_eq,
                "!=" | "≠" => Ordering::is_ne,
                "<" => Ordering::is_lt,
                ">" => Ordering::is_gt,
                "≤" | "<=" => Ordering::is_le,
                "≥" | ">=" => Ordering::is_ge,
                _ => return Err(error("Unknown relation in claim.")),
            };
            verdict(
                attained(&gap, domain(rest.first(), "real")?)?
                    .into_iter()
                    .map(holds),
                es,
            )
        }
        ("divides", [by, v, rest @ ..]) if rest.len() <= 1 => {
            let m = integer(by)?;
            if m <= 0 {
                return Err(error("Divisor must be positive."));
            }
            if v.as_rational().is_some() {
                return Ok(Value::Bool(integer(v)? % m == 0));
            }
            let p = poly(v, 'x')?;
            let Domain::Discrete(z) = domain(rest.first(), "integer")? else {
                return Err(error("Divisibility needs an integer domain."));
            };
            // m times the LCM of the denominators is a period for the residue
            // of an integer-valued polynomial. Restricting parity doubles the step.
            let step = if z.parity.is_some() { 2 } else { 1 };
            let (start, count) = if let (Some(a), Some(b)) = (z.low, z.high) {
                (a, b - a + 1)
            } else {
                let lcm = p
                    .coeffs
                    .iter()
                    .fold(num_bigint::BigInt::from(1), |l, q| l.lcm(q.denom()));
                let period = lcm
                    .to_i64()
                    .and_then(|l| l.checked_mul(m))
                    .filter(|l| *l <= 200_000)
                    .ok_or_else(|| error("Too many residues to check."))?;
                (z.low.or(z.parity).unwrap_or(0), period)
            };
            let mut tests = Vec::new();
            for i in 0..count {
                let n = if z.high == Some(-1) && z.low.is_none() {
                    -1 - i
                } else {
                    start + i * step
                };
                let q = p.eval(&Rational::from_i64(n));
                if !q.is_integer() {
                    return Err(error("The expression must be integer-valued throughout."));
                }
                tests.push((q.numer() % m) == num_bigint::BigInt::from(0));
            }
            verdict(tests, es)
        }
        _ => Err(error("Wrong arguments for this claim.")),
    }
}
