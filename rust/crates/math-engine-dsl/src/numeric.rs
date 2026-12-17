//! Inexact intermediates can only leave an expression through an explicit round.
//! Keep lower and upper bounds through arithmetic, including a denominator test.
use super::classroom::error;
use crate::ast::BinOp;
use math_engine_core::{approx, MathError, PiExpr, Rational as Q, Value};
use num_traits::ToPrimitive;
type Result<T> = std::result::Result<T, MathError>;

pub fn is_estimate(v: &Value) -> bool {
    matches!(v,Value::Model{name,..} if name=="estimate")
}
pub fn interval(a: Q, b: Q) -> Result<Value> {
    if a > b || a.bits().max(b.bits()) > math_engine_core::MAX_BITS {
        return Err(error("Invalid or oversized numerical enclosure."));
    }
    Ok(Value::Model {
        name: "estimate".into(),
        args: vec![Value::Rational(a), Value::Rational(b)],
    })
}
fn bounds(v: &Value) -> Result<(Q, Q)> {
    if let Value::Model { name, args } = v {
        if name == "estimate" {
            if let [Value::Rational(a), Value::Rational(b)] = args.as_slice() {
                return Ok((a.clone(), b.clone()));
            }
        }
    }
    if let Value::Function(f) = v {
        let measured = match (f.op.as_str(), f.args.as_slice()) {
            ("neg", [a]) => negate(a)?,
            ("+", [a, b]) => binary(BinOp::Add, a, b)?,
            ("-", [a, b]) => binary(BinOp::Sub, a, b)?,
            ("*", [a, b]) => binary(BinOp::Mul, a, b)?,
            ("/", [a, b]) => binary(BinOp::Div, a, b)?,
            ("^", [a, b]) => binary(BinOp::Pow, a, b)?,
            (op @ ("sin" | "cos" | "tan" | "sec" | "csc" | "cot"), [a]) => radians(op, a)?,
            // The area under tan x from 2 to 3 is ln|cos 2| - ln|cos 3|: a log of a size of a cosine.
            ("abs", [a]) => {
                let (lo, hi) = bounds(a)?;
                if !lo.is_negative() {
                    interval(lo, hi)?
                } else if hi.is_negative() || hi.is_zero() {
                    interval(-hi, -lo)?
                } else {
                    interval(Q::zero(), (-lo).max(hi))?
                }
            }
            ("ln", [a]) => {
                let (lo, hi) = bounds(a)?;
                let (lo, hi) = approx::ln_bounds(&lo, &hi, 45)
                    .ok_or_else(|| error("A log takes a number above zero."))?;
                interval(lo, hi)?
            }
            _ => return Err(error("Give each variable a value before rounding.")),
        };
        return bounds(&measured);
    }
    approx::bounds(v, 45).ok_or_else(|| error("Expected a bounded real number."))
}
pub fn real(v: &Value) -> Result<f64> {
    let (a, b) = bounds(v)?;
    let x = (a + b)
        .to_f64_approx()
        .filter(|x| x.is_finite())
        .ok_or_else(|| error("Real input out of range."))?;
    Ok(x / 2.0)
}
/// Numerical methods carry a guard around the estimate. Decline a result if
/// that guard straddles the rounding boundary, including near singularities.
pub fn guarded(x: f64, guard: f64) -> Result<Value> {
    if !x.is_finite() || !guard.is_finite() || guard < 0.0 || x.abs() > 1e12 {
        return Err(error("Numerical result outside the supported range."));
    }
    let r = guard.max(64.0 * f64::EPSILON * (1. + x.abs()));
    interval(
        Q::parse_exponent_form(&(x - r).to_string())?,
        Q::parse_exponent_form(&(x + r).to_string())?,
    )
}
pub fn round(v: &Value, places: i32) -> Result<Value> {
    let (a, b) = bounds(v)?;
    let r = approx::round_rational(&a, places)?;
    if approx::round_rational(&b, places)? != r {
        return Err(error(
            "The numerical bounds do not agree at this precision.",
        ));
    }
    Ok(Value::Rational(r))
}
pub fn negate(v: &Value) -> Result<Value> {
    let (a, b) = bounds(v)?;
    interval(-b, -a)
}
pub fn binary(op: BinOp, x: &Value, y: &Value) -> Result<Value> {
    use BinOp::*;
    let (a, b) = bounds(x)?;
    let (c, d) = bounds(y)?;
    match op {
        Add => interval(a + c, b + d),
        Sub => interval(a - d, b - c),
        Mul | Div => {
            let (c, d) = if matches!(op, Div) {
                if c <= Q::zero() && d >= Q::zero() {
                    return Err(error("Numerical denominator includes zero."));
                }
                (Q::one().checked_div(&d)?, Q::one().checked_div(&c)?)
            } else {
                (c, d)
            };
            let mut ends = [a.clone() * c.clone(), a * d.clone(), b.clone() * c, b * d];
            ends.sort();
            interval(ends[0].clone(), ends[3].clone())
        }
        Pow if c == d && c.is_integer() => {
            let n = c
                .numer()
                .to_i32()
                .filter(|n| n.unsigned_abs() <= 32)
                .ok_or_else(|| error("Unsupported numerical exponent."))?;
            if a.bits().max(b.bits()) * u64::from(n.unsigned_abs()) > math_engine_core::MAX_BITS {
                return Err(error("Numerical power too large."));
            }
            let has_zero = a <= Q::zero() && b >= Q::zero();
            if has_zero && n <= 0 {
                return Err(error("Power is undefined at zero."));
            }
            let (u, v) = (a.pow_i32(n)?, b.pow_i32(n)?);
            let low = if has_zero && n % 2 == 0 {
                Q::zero()
            } else {
                u.clone().min(v.clone())
            };
            interval(low, u.max(v))
        }
        _ => Err(error(
            "Round an approximate value before using this operation.",
        )),
    }
}

// On [0, π/2] the alternating Taylor remainders are bounded by the
// first omitted term. Use integer fixed-point arithmetic with directed
// rounding at each recurrence, avoiding ever-growing factorial denominators.
fn sin_cos(x: &Q, cosine: bool) -> Result<(Q, Q)> {
    let scale = Q::from_i64(10).pow_i32(48)?;
    let truncate = |r: Q, up: bool| -> Result<Q> {
        let v = r * scale.clone();
        Q::new(if up { v.ceil() } else { v.floor() }, scale.numer().clone())
    };
    let mut l = if cosine {
        Q::one()
    } else {
        truncate(x.clone(), false)?
    };
    let mut h = if cosine {
        Q::one()
    } else {
        truncate(x.clone(), true)?
    };
    let (mut total_l, mut total_h) = (l.clone(), h.clone());
    let square = x.clone() * x.clone();
    for j in 1..=28 {
        let n = 2 * j + i64::from(!cosine);
        let k = square.checked_div(&Q::from_i64(n * (n - 1)))?;
        l = truncate(l * k.clone(), false)?;
        h = truncate(h * k, true)?;
        if j % 2 == 1 {
            total_l = total_l - h.clone();
            total_h = total_h - l.clone();
        } else {
            total_l = total_l + l.clone();
            total_h = total_h + h.clone();
        }
    }
    Ok((total_l - h, total_h))
}
pub fn trig(name: &str, angle: &Q) -> Result<Value> {
    if angle.bits() > 512 {
        return Err(error("Angle too large."));
    }
    let cycle = Q::from_i64(360);
    let turns = angle.checked_div(&cycle)?.floor();
    let mut x = angle.clone() - Q::new(turns, 1.into())? * cycle;
    let neg_s = x > Q::from_i64(180);
    if neg_s {
        x = Q::from_i64(360) - x
    }
    let neg_c = x > Q::from_i64(90);
    if neg_c {
        x = Q::from_i64(180) - x
    }
    let (pi_l, pi_h) =
        approx::bounds(&Value::Pi(PiExpr::pi()), 60).ok_or_else(|| error("Could not bound π."))?;
    let t = x.checked_div(&Q::from_i64(180))?;
    let (lo, hi) = (pi_l * t.clone(), pi_h * t);
    let value = |cosine: bool, negative: bool| -> Result<Value> {
        let (l, h) = if cosine {
            (sin_cos(&hi, true)?.0, sin_cos(&lo, true)?.1)
        } else {
            (sin_cos(&lo, false)?.0, sin_cos(&hi, false)?.1)
        };
        if negative {
            interval(-h, -l)
        } else {
            interval(l, h)
        }
    };
    trig_result(name, || value(false, neg_s), || value(true, neg_c))
}

fn radians(name: &str, angle: &Value) -> Result<Value> {
    use num_integer::Integer;
    let (a, b) = bounds(angle)?;
    if a.bits().max(b.bits()) > 2048 {
        return Err(error("Radian argument exceeds the work limit."));
    }
    let (p, q) =
        approx::bounds(&Value::Pi(PiExpr::pi()), 60).ok_or_else(|| error("Could not bound π."))?;
    let half = Q::from_ratio(1, 2)?;
    let mid = (a.clone() + b.clone()) * half.clone();
    let pi = (p.clone() + q.clone()) * half.clone();
    let k = (mid.checked_div(&pi)? + half.clone()).floor();
    let flip = k.is_odd();
    let n = Q::new(k, 1.into())?;
    let x = mid - n.clone() * pi;
    // Both sin and cos are 1-Lipschitz. Include uncertainty of the
    // argument and of every half-turn removed before summing the series.
    let spread = (b - a + (q - p) * n.abs()) * half;
    let estimate = |cosine| {
        let (lo, hi) = sin_cos(&x.abs(), cosine)?;
        let (lo, hi) = if flip ^ (!cosine && x.is_negative()) {
            (-hi, -lo)
        } else {
            (lo, hi)
        };
        interval(lo - spread.clone(), hi + spread.clone())
    };
    trig_result(name, || estimate(false), || estimate(true))
}

fn trig_result(
    name: &str,
    sin: impl Fn() -> Result<Value>,
    cos: impl Fn() -> Result<Value>,
) -> Result<Value> {
    let one = Value::Rational(Q::one());
    match name {
        "sin" => sin(),
        "cos" => cos(),
        "tan" => binary(BinOp::Div, &sin()?, &cos()?),
        "cot" => binary(BinOp::Div, &cos()?, &sin()?),
        "csc" => binary(BinOp::Div, &one, &sin()?),
        "sec" => binary(BinOp::Div, &one, &cos()?),
        _ => Err(error("Unknown trigonometric function.")),
    }
}

pub fn rounded(args: &[Value]) -> Result<Value> {
    let step = super::data::rational(&args[1])?;
    if step <= Q::zero() {
        return Err(error("Use a positive rounding step."));
    }
    let way = args.get(2).map(crate::classroom::text).transpose()?;
    let decide = |x: &Q| -> Result<Q> {
        let units = x.checked_div(&step)?;
        let count = match way {
            Some("up") => Q::new(units.ceil(), 1.into())?,
            Some("down") => Q::new(units.floor(), 1.into())?,
            None => approx::round_rational(&units, 0)?,
            _ => return Err(error("Use up, down or omit the rounding direction.")),
        };
        Ok(count * step.clone())
    };
    if is_estimate(&args[0]) || matches!(args[0], Value::Function(_)) {
        let (a, b) = bounds(&args[0])?;
        let out = decide(&a)?;
        if out != decide(&b)? {
            return Err(error("The endpoints round differently."));
        }
        return Ok(Value::Rational(out));
    }
    Ok(Value::Rational(approx::settle(
        &args[0],
        "round to a multiple",
        decide,
    )?))
}
pub fn divisors(args: &[Value]) -> Result<Value> {
    let n = args[0]
        .as_rational()
        .filter(|q| q.is_integer())
        .and_then(|q| q.numer().to_u64())
        .filter(|n| *n > 0 && *n <= 10_000_000_000)
        .ok_or_else(|| error("Use a positive whole number up to ten billion."))?;
    let small = match args.get(1).map(crate::classroom::text).transpose()? {
        Some("small") => true,
        None => false,
        _ => return Err(error("Use small for only the smaller member of each pair.")),
    };
    let (mut low, mut high) = (vec![], vec![]);
    for d in 1..=n.isqrt() {
        if n.is_multiple_of(d) {
            low.push(crate::classroom::number(d as i64));
            if !small && d != n / d {
                high.push(crate::classroom::number((n / d) as i64));
            }
        }
    }
    low.extend(high.into_iter().rev());
    Ok(Value::List(low))
}

pub fn scientific(x: &Value) -> Result<Value> {
    let (mantissa, power) = super::data::rational(x)?.scientific_parts()?;
    Ok(Value::Record(std::collections::BTreeMap::from([
        ("mantissa".into(), Value::Rational(mantissa)),
        ("power".into(), crate::classroom::number(power)),
    ])))
}

pub fn significant(args: &[Value]) -> Result<Value> {
    let n = args[1]
        .as_rational()
        .filter(|q| q.is_integer())
        .and_then(|q| q.numer().to_i32())
        .filter(|n| (1..=40).contains(n))
        .ok_or_else(|| error("Use 1 to 40 significant figures."))?;
    let step = |value: &Q| -> Result<Q> {
        if value.is_zero() {
            return Ok(Q::one());
        }
        let x = value.abs();
        let mut exponent = x.numer().to_string().len() as i32 - x.denom().to_string().len() as i32;
        let ten = Q::from_i64(10);
        if x < ten.pow_i32(exponent)? {
            exponent -= 1;
        }
        ten.pow_i32(exponent - n + 1)
    };
    let scale = if is_estimate(&args[0]) {
        let (a, b) = bounds(&args[0])?;
        let left = step(&a)?;
        if left != step(&b)? || (a < Q::zero() && b > Q::zero()) {
            return Err(error("Cannot establish the correct significant digit."));
        }
        left
    } else {
        approx::settle(&args[0], "count significant figures", step)?
    };
    let mut rounded_args = args.to_vec();
    rounded_args[1] = Value::Rational(scale);
    rounded(&rounded_args)
}
