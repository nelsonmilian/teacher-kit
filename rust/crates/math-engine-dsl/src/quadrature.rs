//! Adaptive Simpson integration with an interval bound on the fourth derivative.
//! Taylor coefficients through order four bound every point of a panel, including
//! points between the samples. Never integrate across an unresolved singularity.
use crate::numeric::{guarded, real};
use crate::DslError;
use math_engine_core::{roots::signs, Rational as Q, Value};
use std::cmp::Ordering::Less;

#[derive(Clone, Copy)]
struct Span(f64, f64);
const ZERO: Span = Span(0., 0.);
const ONE: Span = Span(1., 1.);
impl Span {
    fn wide(a: f64, b: f64) -> Self {
        let r = 8. * f64::EPSILON * a.abs().max(b.abs()) + f64::MIN_POSITIVE;
        Self(a - r, b + r)
    }
    fn times(self, n: f64) -> Self {
        self * Span(n, n)
    }
    fn magnitude(self) -> f64 {
        self.0.abs().max(self.1.abs())
    }
    fn inverse(self) -> Option<Self> {
        if self.0 <= 0. && self.1 >= 0. {
            return None;
        }
        Some(Self::wide(1. / self.1, 1. / self.0))
    }
}
impl std::ops::Add for Span {
    type Output = Self;
    fn add(self, b: Self) -> Self {
        Self::wide(self.0 + b.0, self.1 + b.1)
    }
}
impl std::ops::Neg for Span {
    type Output = Self;
    fn neg(self) -> Self {
        Self(-self.1, -self.0)
    }
}
impl std::ops::Mul for Span {
    type Output = Self;
    fn mul(self, b: Self) -> Self {
        let ends = [self.0 * b.0, self.0 * b.1, self.1 * b.0, self.1 * b.1];
        Self::wide(
            ends.into_iter().fold(f64::INFINITY, f64::min),
            ends.into_iter().fold(f64::NEG_INFINITY, f64::max),
        )
    }
}

type Series = [Span; 5];
fn constant(x: f64) -> Series {
    [Span::wide(x, x), ZERO, ZERO, ZERO, ZERO]
}
fn product(a: Series, b: Series) -> Series {
    std::array::from_fn(|n| (0..=n).fold(ZERO, |s, i| s + a[i] * b[n - i]))
}
fn reciprocal(a: Series) -> Option<Series> {
    let mut r = [ZERO; 5];
    r[0] = a[0].inverse()?;
    for n in 1..5 {
        r[n] = -r[0] * (1..=n).fold(ZERO, |s, k| s + a[k] * r[n - k]);
    }
    Some(r)
}

fn exp_series(a: Series) -> Series {
    let mut out = [ZERO; 5];
    out[0] = Span::wide(a[0].0.exp(), a[0].1.exp());
    for n in 1..5 {
        out[n] = (1..=n)
            .fold(ZERO, |s, i| s + a[i].times(i as f64) * out[n - i])
            .times(1. / n as f64);
    }
    out
}
fn ln_series(a: Series) -> Option<Series> {
    if a[0].0 <= 0. {
        return None;
    }
    let mut out = [ZERO; 5];
    out[0] = Span::wide(a[0].0.ln(), a[0].1.ln());
    let inv = reciprocal(a)?;
    for n in 1..5 {
        out[n] = (1..=n)
            .fold(ZERO, |s, i| s + a[i].times(i as f64) * inv[n - i])
            .times(1. / n as f64);
    }
    Some(out)
}
/// u^p for a power p that is not whole, as e^(p ln u): only where u is above zero, for its slopes have no bound
/// where it comes to zero.
fn power_series(a: Series, p: f64) -> Option<Series> {
    Some(exp_series(ln_series(a)?.map(|s| s.times(p))))
}

// Compile once. Repeatedly converting exact coefficients inside each panel
// dominates the cost for high-degree expressions.
enum Expr {
    Constant(f64),
    Poly(Vec<f64>),
    Call(String, Vec<Expr>),
    /// What is under a root, shown exactly to be at least zero from one end to the other: 1 - x^2 from 0 to 1.
    /// Its least value on a panel is then never below zero, whatever rounding says.
    Sure(Box<Expr>),
}
impl Expr {
    /// The function, with each polynomial under a root that is shown exactly to be at least zero between
    /// the ends marked so.
    fn on(v: &Value, ends: Option<(&Q, &Q)>) -> Option<Self> {
        let mut out = Self::new(v)?;
        if let Some((a, b)) = ends {
            out.settle(v, a, b);
        }
        Some(out)
    }
    fn settle(&mut self, v: &Value, a: &Q, b: &Q) {
        let (Self::Call(op, children), Value::Function(f)) = (self, v) else {
            return;
        };
        let root = op == "sqrt" || op == "^" && f.args[1].as_rational().is_some_and(|q| !q.is_integer() && !q.is_negative());
        for (child, arg) in children.iter_mut().zip(&f.args) {
            child.settle(arg, a, b);
        }
        if let (true, Value::Poly(p)) = (root, &f.args[0]) {
            if signs(p, Some(a), true, Some(b), true).is_ok_and(|s| !s.contains(&Less)) {
                let inner = std::mem::replace(&mut children[0], Self::Constant(0.));
                children[0] = Self::Sure(Box::new(inner));
            }
        }
    }
    fn new(v: &Value) -> Option<Self> {
        Some(match v {
            Value::Poly(p) if p.coeffs.len() <= 65 => Self::Poly(
                p.coeffs
                    .iter()
                    .map(|q| q.to_f64_approx())
                    .collect::<Option<_>>()?,
            ),
            Value::Function(f) if f.op == "identity" && f.args.len() == 1 => Self::new(&f.args[0])?,
            Value::Function(f)
                if matches!(
                    f.op.as_str(),
                    "+" | "-"
                        | "*"
                        | "/"
                        | "^"
                        | "exp"
                        | "ln"
                        | "sqrt"
                        | "neg"
                        | "sin"
                        | "cos"
                        | "tan"
                        | "sec"
                        | "cot"
                        | "csc"
                ) =>
            {
                if f.op == "^" && f.args[1].as_rational().is_none() {
                    return None;
                }
                Self::Call(
                    f.op.clone(),
                    f.args.iter().map(Self::new).collect::<Option<_>>()?,
                )
            }
            // A polynomial, or one over another, with a root or π among its numbers, as πx^3 - x.
            Value::Algebraic(f) => {
                let letters = f.variables();
                if letters.len() != 1 {
                    return None;
                }
                let x = letters.first()?.to_string();
                let numbers = |p: &math_engine_core::Terms| -> Option<Self> {
                    let all = (0..=p.degree()).map(|i| real(&p.coefficient(&x.repeat(i)).into_value()).ok());
                    Some(Self::Poly(all.collect::<Option<_>>()?))
                };
                Self::Call("/".into(), vec![numbers(&f.top)?, numbers(&f.bottom)?])
            }
            _ => Self::Constant(real(v).ok()?),
        })
    }
    /// The least and greatest values on a panel, and nothing of the slopes: where a slope has no bound, as
    /// that of the root of 1 - x^2 at 1, the panel's area is still between its width times each.
    fn range(&self, x: Span) -> Option<Span> {
        let (op, children) = match self {
            Self::Constant(v) => return Some(Span::wide(*v, *v)),
            Self::Poly(coeff) => {
                return Some(coeff.iter().rev().fold(ZERO, |p, &q| p * x + Span::wide(q, q)));
            }
            Self::Sure(inner) => {
                let r = inner.range(x)?;
                return Some(Span(r.0.max(0.), r.1.max(0.)));
            }
            Self::Call(s, c) => (s.as_str(), c),
        };
        let a = children[0].range(x)?;
        let angle = |t: f64| Span::wide((t - (a.1 - a.0)).max(-1.), (t + (a.1 - a.0)).min(1.));
        let out = match op {
            "neg" => -a,
            "exp" => Span::wide(a.0.exp(), a.1.exp()),
            "ln" if a.0 > 0. => Span::wide(a.0.ln(), a.1.ln()),
            "sqrt" if a.0 >= 0. => Span::wide(a.0.sqrt(), a.1.sqrt()),
            "sin" => angle(a.0.sin()),
            "cos" => angle(a.0.cos()),
            "tan" => angle(a.0.sin()) * angle(a.0.cos()).inverse()?,
            "cot" => angle(a.0.cos()) * angle(a.0.sin()).inverse()?,
            "sec" => angle(a.0.cos()).inverse()?,
            "csc" => angle(a.0.sin()).inverse()?,
            "^" => {
                let Self::Constant(n) = children[1] else {
                    return None;
                };
                if n.fract() != 0. {
                    if n.abs() > 32. || a.0 < 0. || n < 0. && a.0 <= 0. {
                        return None;
                    }
                    let (low, high) = (a.0.powf(n), a.1.powf(n));
                    Span::wide(low.min(high), low.max(high))
                } else {
                    if n.abs() > 32. || n == 0. && a.0 <= 0. && a.1 >= 0. {
                        return None;
                    }
                    let base = if n < 0. { a.inverse()? } else { a };
                    (0..n.abs() as usize).fold(ONE, |p, _| p * base)
                }
            }
            "+" | "-" | "*" | "/" => {
                let b = children[1].range(x)?;
                match op {
                    "+" => a + b,
                    "-" => a + (-b),
                    "*" => a * b,
                    _ => a * b.inverse()?,
                }
            }
            _ => return None,
        };
        (out.0.is_finite() && out.1.is_finite()).then_some(out)
    }
    fn eval(&self, x: Span) -> Option<Series> {
        let (op, children) = match self {
            Self::Constant(v) => return Some(constant(*v)),
            Self::Sure(inner) => return inner.eval(x),
            Self::Poly(coeff) => {
                let mut p = [ZERO; 5];
                for &q in coeff.iter().rev() {
                    for n in (1..=4).rev() {
                        p[n] = p[n] * x + p[n - 1];
                    }
                    p[0] = p[0] * x + Span::wide(q, q);
                }
                return Some(p);
            }
            Self::Call(s, c) => (s.as_str(), c),
        };
        let a = children[0].eval(x)?;
        let mut out = [ZERO; 5];
        match op {
            "neg" => out = a.map(std::ops::Neg::neg),
            "exp" => out = exp_series(a),
            "ln" => out = ln_series(a)?,
            "sqrt" => out = power_series(a, 0.5)?,
            "sin" | "cos" | "tan" | "sec" | "cot" | "csc" => {
                let mut sin = [ZERO; 5];
                let mut cos = [ZERO; 5];
                let w = a[0].1 - a[0].0;
                let bound = |t: f64| Span::wide((t - w).max(-1.), (t + w).min(1.));
                sin[0] = bound(a[0].0.sin());
                cos[0] = bound(a[0].0.cos());
                for n in 1..5 {
                    for k in 1..=n {
                        let term = a[k].times(k as f64 / n as f64);
                        sin[n] = sin[n] + term * cos[n - k];
                        cos[n] = cos[n] + (-term) * sin[n - k];
                    }
                }
                out = match op {
                    "sin" => sin,
                    "cos" => cos,
                    "tan" => product(sin, reciprocal(cos)?),
                    "cot" => product(cos, reciprocal(sin)?),
                    "sec" => reciprocal(cos)?,
                    _ => reciprocal(sin)?,
                }
            }
            "^" => {
                let Self::Constant(n) = children[1] else {
                    return None;
                };
                if n.fract() != 0. && n.abs() <= 32. {
                    return power_series(a, n);
                }
                if n.abs() > 32. || n.fract() != 0. || n == 0. && a[0].0 <= 0. && a[0].1 >= 0. {
                    return None;
                }
                let base = if n < 0. { reciprocal(a)? } else { a };
                out[0] = ONE;
                for _ in 0..n.abs() as usize {
                    out = product(out, base);
                }
            }
            _ => {
                let b = children[1].eval(x)?;
                out = match op {
                    "+" => std::array::from_fn(|i| a[i] + b[i]),
                    "-" => std::array::from_fn(|i| a[i] + (-b[i])),
                    "*" => product(a, b),
                    "/" => product(a, reciprocal(b)?),
                    _ => return None,
                }
            }
        }
        out.iter()
            .all(|p| p.0.is_finite() && p.1.is_finite())
            .then_some(out)
    }
}
fn failure() -> DslError {
    DslError::Runtime("Cannot bound this integral continuously to the requested precision.".into())
}
/// Where f crosses zero between a and b, each crossing held between two decimals, without writing f out as one
/// polynomial. A panel is set aside only where its bounds show that f keeps one sign on it, or that its slope keeps one
/// sign and f has the same sign at both ends. A crossing is counted only on a panel where the slope keeps one sign, so f
/// crosses there once, and then halved down to where the decimals end. A panel these do not settle, as one with a zero
/// that only touches, or a break, leaves the whole question unanswered: None.
pub fn crossings(f: &Value, a: &Q, b: &Q) -> Option<Vec<(f64, f64)>> {
    use std::cmp::Ordering::{self, Greater};
    let expr = Expr::on(f, Some((a, b)))?;
    let (a, b) = (real(&Value::Rational(a.clone())).ok()?, real(&Value::Rational(b.clone())).ok()?);
    if !(a < b) {
        return None;
    }
    let sign_of = |v: Span| -> Option<Ordering> {
        if v.0 > 0. {
            Some(Greater)
        } else if v.1 < 0. {
            Some(Less)
        } else {
            None
        }
    };
    let at = |x: f64| expr.eval(Span::wide(x, x)).map(|s| s[0]);
    // The zero on [l, r], where f has the sign `left` at l and the slope never comes to 0, halved down.
    let refine = |mut l: f64, mut r: f64, left: Ordering, slope: Span| -> Option<(f64, f64)> {
        let least = slope.0.abs().min(slope.1.abs());
        for _ in 0..1100 {
            let mid = (l + r) / 2.;
            if mid <= l || mid >= r {
                break;
            }
            let value = at(mid)?;
            match sign_of(value) {
                Some(s) if s == left => l = mid,
                Some(_) => r = mid,
                // Too near zero for its sign to be known: the zero is within |f(mid)| / least |slope| of mid.
                None => {
                    let reach = value.0.abs().max(value.1.abs()) / least * (1. + 1e-9) + f64::MIN_POSITIVE;
                    return Some(((mid - reach).max(l), (mid + reach).min(r)));
                }
            }
        }
        Some((l, r))
    };
    let mut found = Vec::new();
    let mut panels = vec![(a, b, 0u32)];
    let mut budget = 8192;
    while let Some((l, r, depth)) = panels.pop() {
        budget -= 1;
        if budget == 0 {
            return None;
        }
        if let Some(s) = expr.eval(Span::wide(l, r)) {
            if sign_of(s[0]).is_some() {
                continue;
            }
            if sign_of(s[1]).is_some() {
                match (sign_of(at(l)?), sign_of(at(r)?)) {
                    (Some(x), Some(y)) if x == y => continue,
                    (Some(x), Some(_)) => {
                        found.push(refine(l, r, x, s[1])?);
                        continue;
                    }
                    _ => {}
                }
            }
        }
        // Split off the middle, so that a zero at a simple fraction, as 1/2 of [0, 1], is inside a panel and not at
        // its end, where its sign could never be told.
        let mid = l + (r - l) * 0.4876543;
        if depth >= 60 || mid <= l || mid >= r {
            return None;
        }
        panels.push((l, mid, depth + 1));
        panels.push((mid, r, depth + 1));
    }
    found.sort_by(|x, y| x.0.total_cmp(&y.0));
    Some(found)
}

/// The sign of f at x where its bounds there settle it: None where they do not, or where f has no value.
pub fn sign_at(f: &Value, x: f64) -> Option<std::cmp::Ordering> {
    let v = Expr::new(f)?.eval(Span::wide(x, x))?[0];
    if v.0 > 0. {
        Some(std::cmp::Ordering::Greater)
    } else if v.1 < 0. {
        Some(Less)
    } else {
        None
    }
}

/// Check a closed interval, bisecting when an interval bound alone cannot
/// rule out a pole. No point samples are used to assert continuity.
pub fn regular(f: &Value, a: &Value, b: &Value) -> bool {
    let (Some(expr), Ok(a), Ok(b)) = (Expr::new(f), real(a), real(b)) else {
        return false;
    };
    let mut panels = vec![(a.min(b), a.max(b), 0)];
    let mut budget = 4096;
    while let Some((l, r, depth)) = panels.pop() {
        budget -= 1;
        if budget == 0 {
            return false;
        }
        if expr.eval(Span::wide(l, r)).is_some() {
            continue;
        }
        let mid = (l + r) / 2.;
        if depth >= 24 || mid <= l || mid >= r {
            return false;
        }
        panels.push((l, mid, depth + 1));
        panels.push((mid, r, depth + 1));
    }
    true
}
pub fn integrate(f: &Value, a: &Value, b: &Value) -> Result<Value, DslError> {
    let ends = match (a, b) {
        (Value::Rational(a), Value::Rational(b)) => Some(if a <= b { (a, b) } else { (b, a) }),
        _ => None,
    };
    let expr = Expr::on(f, ends).ok_or_else(failure)?;
    let (a, b) = (real(a)?, real(b)?);
    let width = (b - a).abs();
    let mut panels = vec![(a.min(b), a.max(b), 0)];
    let mut sum = ZERO;
    let mut count = 0;
    while let Some((l, r, depth)) = panels.pop() {
        count += 1;
        if count > 32768 || depth > 32 {
            return Err(failure());
        }
        let mid = (l + r) / 2.;
        let h = r - l;
        if let Some(bounds) = expr.eval(Span::wide(l, r)) {
            let error = bounds[4].magnitude() * h.powi(5) / 120.;
            if error <= 1e-10 * h / width.max(1.) {
                let point = |x| {
                    expr.eval(Span::wide(x, x))
                        .map(|v| v[0])
                        .ok_or_else(failure)
                };
                let estimate = (point(l)? + point(mid)?.times(4.) + point(r)?).times(h / 6.);
                sum = sum + estimate + Span(-error, error);
                continue;
            }
        }
        // Near a point where the slope has no bound the panels get small, and then the least and greatest
        // values bound the area well enough: each such panel adds at most a fixed small error.
        if let Some(v) = expr.range(Span::wide(l, r)) {
            if h * (v.1 - v.0) <= 2e-11 * width.max(1.) {
                sum = sum + v.times(h);
                continue;
            }
        }
        if mid <= l || mid >= r {
            return Err(failure());
        }
        panels.push((l, mid, depth + 1));
        panels.push((mid, r, depth + 1));
    }
    let center = (sum.0 + sum.1) * 0.5;
    Ok(guarded(
        if a > b { -center } else { center },
        (sum.1 - sum.0) * 0.5,
    )?)
}
