//! Exact binomial probabilities and explicitly rounded continuous distributions.
use super::classroom::error;
use super::numeric::{guarded, real};
use math_engine_core::{Exact, MathError, Rational as Q, Value};
use num_traits::ToPrimitive;
use std::f64::consts::PI;
type Result<T> = std::result::Result<T, MathError>;

fn integer(x: &Value) -> Result<i64> {
    x.as_rational()
        .filter(|q| q.is_integer())
        .and_then(|q| q.numer().to_i64())
        .ok_or_else(|| error("Expected a whole number."))
}
fn binomial(source: &[Value], method: &str, args: &[Value]) -> Result<Value> {
    let n = integer(&source[0])?;
    let p = source[1]
        .as_rational()
        .ok_or_else(|| error("Expected a rational probability."))?;
    if !(0..=2000).contains(&n)
        || p.is_negative()
        || p > &Q::one()
        || p.bits() * n as u64 > math_engine_core::MAX_BITS
    {
        return Err(error(
            "Use up to 2000 trials and a probability between 0 and 1.",
        ));
    }
    let q = Q::one() - p.clone();
    let mean = p.clone() * Q::from_i64(n);
    let variance = mean.clone() * q.clone();
    let (low, high) = match (method, args) {
        ("mean", []) => return Ok(Value::Rational(mean)),
        ("variance", []) => return Ok(Value::Rational(variance)),
        ("sd", []) => return Exact::nth_root(&variance, 2),
        ("exactly", [k]) => (integer(k)?, integer(k)?),
        ("atMost", [k]) => (0, integer(k)?),
        ("atLeast", [k]) => (integer(k)?, n),
        ("between", [a, b]) => (integer(a)?, integer(b)?),
        _ => return Err(error("Unknown binomial method or wrong argument count.")),
    };
    let (low, high) = (low.max(0), high.min(n));
    if low > high {
        return Ok(Value::Rational(Q::zero()));
    }
    if p.is_zero() || q.is_zero() {
        let k = if p.is_zero() { 0 } else { n };
        return Ok(Value::Rational(Q::from_i64(i64::from(
            (low..=high).contains(&k),
        ))));
    }
    // Advance adjacent probabilities, without recomputing a factorial at every k.
    let mut term = q.pow_i32(n as i32)?;
    let odds = p.checked_div(&q)?;
    let mut sum = Q::zero();
    for k in 0..=high {
        if k >= low {
            sum = sum + term.clone();
        }
        if k < high {
            term = term * odds.clone() * Q::from_ratio(n - k, k + 1)?;
        }
    }
    Ok(Value::Rational(sum))
}

fn standard(z: f64) -> f64 {
    if z.abs() > 8.3 {
        return if z < 0. { 0. } else { 1. };
    }
    let mut term = z;
    let mut sum = z;
    for i in 1..400 {
        term *= z * z / f64::from(2 * i + 1);
        sum += term;
        if term.abs() < 1e-17 * sum.abs() {
            break;
        }
    }
    0.5 + sum * (-z * z / 2.).exp() / (2. * PI).sqrt()
}

// Lanczos' approximation to ln Γ, followed by the convergent series or
// continued fraction on the side with the smaller tail.
fn ln_gamma(z: f64) -> f64 {
    if z < 0.5 {
        return (PI / (PI * z).sin()).ln() - ln_gamma(1. - z);
    }
    let coefficients = [
        676.5203681218851,
        -1259.1392167224028,
        771.3234287776531,
        -176.6150291621406,
        12.507343278686905,
        -0.13857109526572012,
        9.984369578019572e-6,
        1.5056327351493116e-7,
    ];
    let mut sum = 0.9999999999998099;
    for (i, c) in coefficients.iter().enumerate() {
        sum += c / (z + i as f64);
    }
    let t = z + 6.5;
    (2. * PI).ln() / 2. + (z - 0.5) * t.ln() - t + sum.ln()
}
fn protected(x: f64) -> f64 {
    if x.abs() < 1e-300 {
        1e-300
    } else {
        x
    }
}
fn gamma(a: f64, x: f64) -> Result<f64> {
    if x <= 0. {
        return Ok(0.);
    }
    let front = (-x + a * x.ln() - ln_gamma(a)).exp();
    if x < a + 1. {
        let mut term = 1. / a;
        let mut sum = term;
        for i in 1..10_000 {
            term *= x / (a + f64::from(i));
            sum += term;
            if term.abs() < sum.abs() * 2e-16 {
                return Ok(sum * front);
            }
        }
    } else {
        let mut b = x + 1. - a;
        let mut c = 1e300;
        let mut d = 1. / b;
        let mut h = d;
        for i in 1..10_000 {
            let i = f64::from(i);
            let an = i * (a - i);
            b += 2.;
            d = 1. / protected(an * d + b);
            c = protected(b + an / c);
            h *= c * d;
            if (c * d - 1.).abs() < 5e-16 {
                return Ok(1. - front * h);
            }
        }
    }
    Err(error("The incomplete gamma series did not converge."))
}
fn beta(x: f64, a: f64, b: f64) -> Result<f64> {
    if x <= 0. {
        return Ok(0.);
    }
    if x >= 1. {
        return Ok(1.);
    }
    let flip = x > (a + 1.) / (a + b + 2.);
    let (x, a, b) = if flip { (1. - x, b, a) } else { (x, a, b) };
    let front =
        (ln_gamma(a + b) - ln_gamma(a) - ln_gamma(b) + a * x.ln() + b * (-x).ln_1p()).exp() / a;
    let mut c = 1.;
    let mut d = 1. / protected(1. - (a + b) * x / (a + 1.));
    let mut h = d;
    for m in 1..10_000 {
        let m = f64::from(m);
        let t = a + 2. * m;
        let even = m * (b - m) * x / ((t - 1.) * t);
        let odd = -(a + m) * (a + b + m) * x / (t * (t + 1.));
        for k in [even, odd] {
            d = 1. / protected(1. + k * d);
            c = protected(1. + k / c);
            h *= c * d;
        }
        if (c * d - 1.).abs() < 5e-16 {
            return Ok(if flip { 1. - front * h } else { front * h });
        }
    }
    Err(error("The incomplete beta fraction did not converge."))
}
pub fn distribution(name: &str, source: &[Value], method: &str, args: &[Value]) -> Result<Value> {
    if name == "binomial" {
        return binomial(source, method, args);
    }
    let a = source.first().map(real).transpose()?.unwrap_or(0.);
    let b = source.get(1).map(real).transpose()?.unwrap_or(1.);
    let middle = match name {
        "normal" if b > 0. => Some(a),
        "tDist" if (0.01..=10000.).contains(&a) => Some(0.),
        "chiSquare" if (0.01..=10000.).contains(&a) => None,
        "fDist" if (0.01..=10000.).contains(&a) && (0.01..=10000.).contains(&b) => None,
        _ => {
            return Err(error(
                "Use a positive standard deviation or supported positive degrees of freedom.",
            ))
        }
    };
    let cdf = |x: f64| -> Result<f64> {
        let p = match name {
            "normal" => standard((x - a) / b),
            "tDist" => {
                let tail = 0.5 * beta(a / (a + x * x), a / 2., 0.5)?;
                if x > 0. {
                    1. - tail
                } else {
                    tail
                }
            }
            "chiSquare" => gamma(a / 2., x / 2.)?,
            _ if x <= 0. => 0.,
            _ => beta(a * x / (a * x + b), a / 2., b / 2.)?,
        };
        if !(-1e-10..=1.0000000001).contains(&p) {
            return Err(error("Probability out of range."));
        }
        Ok(p.clamp(0., 1.))
    };
    let guard = if name == "normal" { 2e-14 } else { 1e-10 };
    let result = match (method, args) {
        ("below", [x]) => cdf(real(x)?)?,
        ("above", [x]) => 1. - cdf(real(x)?)?,
        ("between" | "outside", [l, r]) => {
            let (l, r) = (real(l)?, real(r)?);
            if l > r {
                return Err(error("Put the lower bound first."));
            }
            let p = cdf(r)? - cdf(l)?;
            if method == "between" {
                p
            } else {
                1. - p
            }
        }
        ("beyond", [x]) => {
            let m =
                middle.ok_or_else(|| error("Two-sided tails require a symmetric distribution."))?;
            2. * cdf(m - (real(x)? - m).abs())?
        }
        ("cutoff", [p]) => {
            let p = real(p)?;
            if p <= guard || p >= 1. - guard {
                return Err(error("Percentile too close to an endpoint."));
            }
            let invert = |area: f64| -> Result<f64> {
                let mut l = if middle.is_some() { -1e12 } else { 0. };
                let mut r = 1e12;
                if cdf(l)? > area || cdf(r)? < area {
                    return Err(error("Quantile out of range."));
                }
                for _ in 0..120 {
                    let mid = (l + r) / 2.;
                    if mid == l || mid == r {
                        break;
                    }
                    if cdf(mid)? < area {
                        l = mid
                    } else {
                        r = mid
                    }
                }
                Ok((l + r) / 2.)
            };
            let (lo, hi) = (invert(p - guard)?, invert(p + guard)?);
            return guarded((lo + hi) / 2., hi - lo);
        }
        _ => return Err(error("Unknown probability query.")),
    };
    guarded(result, guard * 2.)
}
