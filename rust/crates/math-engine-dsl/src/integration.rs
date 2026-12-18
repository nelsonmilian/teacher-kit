//! Bounded elementary integration. Each rule returns an exact expression.
//! A definite integral additionally needs a proof about the original domain.
use crate::analysis::{at, binary, infinity, scalar, slope, unary};
use crate::{classroom::number as n, DslError};
use math_engine_core::{approx, roots::signs, Poly, Quotient, Rational as Q, Value};
use num_traits::ToPrimitive;
use std::cmp::Ordering::{Equal, Greater, Less};
type Result<T> = std::result::Result<T, DslError>;

/// The words of a refusal no rule here takes: `analysis::anti` adds the function's name and what to write instead.
pub(crate) const UNSUPPORTED: &str = "No elementary antiderivative in this class.";
fn unsupported() -> DslError {
    DslError::Runtime(UNSUPPORTED.into())
}
fn add(a: Value, b: Value) -> Result<Value> {
    binary("+", a, b)
}
fn sub(a: Value, b: Value) -> Result<Value> {
    binary("-", a, b)
}
fn mul(a: Value, b: Value) -> Result<Value> {
    binary("*", a, b)
}
fn div(a: Value, b: Value) -> Result<Value> {
    binary("/", a, b)
}
fn pow(a: Value, b: Value) -> Result<Value> {
    binary("^", a, b)
}
fn neg(a: Value) -> Result<Value> {
    sub(n(0), a)
}
fn positive(x: &Value) -> bool {
    match x {
        Value::Function(f) if f.op == "exp" => true,
        Value::Function(f) if f.op == "+" || f.op == "*" => f.args.iter().all(positive),
        Value::Poly(p) => signs(p, None, false, None, false).is_ok_and(|s| s == [Greater]),
        x if x.is_real_number() => approx::compare(x, &n(0)).is_ok_and(|s| s == Greater),
        _ => false,
    }
}
fn log_abs(x: Value) -> Result<Value> {
    unary("ln", if positive(&x) { x } else { unary("abs", x)? })
}

/// Splitting a numerator into a multiple of the derivative and a
/// constant leaves just ∫1/(u²+d)^k for an irreducible quadratic.
fn reciprocal_quadratic(f: &Poly, power: usize) -> Result<Value> {
    let b = f.coeffs[1].clone();
    let d = Q::from_i64(4) * f.coeffs[0].clone() - b.clone() * b;
    if d.is_zero() {
        return Err(unsupported());
    }
    let root = unary("sqrt", Value::Rational(d.abs()))?;
    let u = Value::Poly(f.derivative());
    let mut integral = if d.is_negative() {
        let ratio = div(sub(u.clone(), root.clone())?, add(u.clone(), root.clone())?)?;
        div(log_abs(ratio)?, root)?
    } else {
        div(
            mul(n(2), unary("atan", div(u.clone(), root.clone())?)?)?,
            root,
        )?
    };
    // ∫f^(-k) = (f'/f^(k-1) + (4k-6) ∫f^(1-k)) / ((k-1) d)
    for k in 2..=power as i64 {
        let first = div(u.clone(), pow(Value::Poly(f.clone()), n(k - 1))?)?;
        integral = div(
            add(first, mul(n(4 * k - 6), integral)?)?,
            mul(n(k - 1), Value::Rational(d.clone()))?,
        )?;
    }
    Ok(integral)
}
fn rational(q: Quotient) -> Result<Value> {
    let (whole, parts) = q.partial_fractions()?;
    let mut out = scalar(Value::Poly(whole.antiderivative()?));
    for term in parts {
        let f = term.factor;
        let (a, b) = term.numerator.div_rem(&f.derivative())?;
        if a.degree().unwrap_or(0) > 0 {
            return Err(unsupported());
        }
        if let Some(scale) = a.leading() {
            let argument = Value::Poly(f.clone());
            let k = 1 - term.power as i64;
            let integral = if k != 0 {
                div(div(n(1), pow(argument, n(-k))?)?, n(k))?
            } else if f.degree() == Some(1) {
                // Prefer ln|2x+1| to ln|x+1/2|. They differ by a constant.
                let m = Q::new(f.coeffs[0].denom().clone(), 1.into())?;
                log_abs(Value::Poly(f.scale(&m)))?
            } else {
                log_abs(argument)?
            };
            out = add(out, mul(Value::Rational(scale.clone()), integral)?)?;
        }
        if let Some(c) = b.leading() {
            if f.degree() != Some(2) || b.degree() != Some(0) {
                return Err(unsupported());
            }
            out = add(
                out,
                mul(
                    Value::Rational(c.clone()),
                    reciprocal_quadratic(&f, term.power)?,
                )?,
            )?;
        }
    }
    Ok(out)
}

/// Return (u, G(u)) with dG/du = factor, before including du/dx.
fn outer(factor: &Value) -> Result<(&Value, Value)> {
    let Value::Function(f) = factor else {
        return Err(unsupported());
    };
    let u = &f.args[0];
    let g = match f.op.as_str() {
        "sin" => neg(unary("cos", u.clone())?)?,
        "cos" => unary("sin", u.clone())?,
        "exp" => factor.clone(),
        "ln" => sub(mul(u.clone(), factor.clone())?, u.clone())?,
        "tan" => neg(log_abs(unary("cos", u.clone())?)?)?,
        "cot" => log_abs(unary("sin", u.clone())?)?,
        "abs" => div(mul(u.clone(), factor.clone())?, n(2))?,
        "sqrt" => div(mul(mul(n(2), u.clone())?, factor.clone())?, n(3))?,
        "^" if u.is_real_number() && positive(u) => {
            if *u == n(1) {
                return Ok((&f.args[1], f.args[1].clone()));
            }
            return Ok((&f.args[1], div(factor.clone(), unary("ln", u.clone())?)?));
        }
        "^" => {
            if let Value::Function(t) = u {
                if f.args[1] == n(2) {
                    let v = &t.args[0];
                    match t.op.as_str() {
                        "sec" => return Ok((v, unary("tan", v.clone())?)),
                        "csc" => return Ok((v, neg(unary("cot", v.clone())?)?)),
                        "sin" | "cos" => {
                            let product = mul(unary("sin", v.clone())?, unary("cos", v.clone())?)?;
                            let first =
                                binary(if t.op == "sin" { "-" } else { "+" }, v.clone(), product)?;
                            return Ok((v, div(first, n(2))?));
                        }
                        _ => {}
                    }
                }
            }
            let exponent = f.args[1].as_rational().ok_or_else(unsupported)?.clone() + Q::one();
            if exponent.is_zero() {
                log_abs(u.clone())?
            } else {
                let scale = Value::Rational(exponent);
                div(pow(u.clone(), scale.clone())?, scale)?
            }
        }
        _ => return Err(unsupported()),
    };
    Ok((u, g))
}

/// Only a proven constant ratio can be pulled out of a substitution.
fn ratio(multiplier: &Value, u: &Value, var: char) -> Result<Value> {
    let du = scalar(slope(u, var)?);
    let a = scalar(multiplier.clone());
    if du == n(0) {
        return Err(unsupported());
    }
    if a.is_real_number() && du.is_real_number() {
        return div(a, du);
    }
    if a == du || math_engine_core::expression::same_functions(&a, &du) {
        return Ok(n(1));
    }
    // A multiplier that is no polynomial over another, as 1 against the slope cos x of sin x, is no constant ratio.
    let quotient = |v: &Value| Quotient::from_value(v, var).map_err(|_| unsupported());
    let q = quotient(&a)?.combine("/", quotient(&du)?)?;
    if q.top.degree().unwrap_or(0) != 0 || q.bottom.degree() != Some(0) {
        return Err(unsupported());
    }
    Ok(scalar(Value::Poly(q.top)))
}

fn substitution(multiplier: &Value, factor: &Value, var: char) -> Result<Value> {
    let (u, g) = outer(factor)?;
    mul(ratio(multiplier, u, var)?, g)
}

fn parts(p: &Value, factor: &Value, var: char) -> Result<Value> {
    let (Value::Poly(p), Value::Function(f)) = (p, factor) else {
        return Err(unsupported());
    };
    if p.var != var
        || p.degree().unwrap_or(0) > 8
        || !matches!(f.op.as_str(), "sin" | "cos" | "exp")
    {
        return Err(unsupported());
    }
    let u = &f.args[0];
    let rate = scalar(slope(u, var)?);
    if !rate.is_real_number() || rate == n(0) {
        return Err(unsupported());
    }
    let mut p = p.clone();
    let mut op = f.op.as_str();
    let mut weight = n(1);
    let mut out = n(0);
    while !p.is_zero() {
        let minus = op == "sin";
        op = match op {
            "exp" => "exp",
            "sin" => "cos",
            _ => "sin",
        };
        weight = div(if minus { neg(weight)? } else { weight }, rate.clone())?;
        let head = mul(weight.clone(), scalar(Value::Poly(p.clone())))?;
        out = add(out, mul(head, unary(op, u.clone())?)?)?;
        weight = neg(weight)?;
        p = p.derivative();
    }
    Ok(out)
}

/// The highest whole power of a sine or cosine taken by reduction: past it the terms grow past what a key prints.
const TRIG_POWER: i64 = 16;

/// ∫sinⁿu and ∫cosⁿu for a whole n from 3 to 16, where u is a line in the letter, by the reduction formulas
/// ∫sinⁿu du = -sinⁿ⁻¹u cos u / n + (n - 1)/n ∫sinⁿ⁻²u du and ∫cosⁿu du = cosⁿ⁻¹u sin u / n + (n - 1)/n ∫cosⁿ⁻²u du,
/// down to u for n even or to -cos u or sin u for n odd. None where f is no such power.
fn trig_power(f: &math_engine_core::Function, var: char) -> Result<Option<Value>> {
    let ("^", [Value::Function(base), Value::Rational(power)]) = (f.op.as_str(), f.args.as_slice()) else {
        return Ok(None);
    };
    let sine = base.op == "sin";
    if !sine && base.op != "cos" || !power.is_integer() {
        return Ok(None);
    }
    let Some(power) = power.numer().to_i64().filter(|k| (3..=TRIG_POWER).contains(k)) else {
        return Ok(None);
    };
    let u = &base.args[0];
    let rate = scalar(slope(u, var)?);
    if !rate.is_real_number() || rate == n(0) {
        return Ok(None);
    }
    let (sin, cos) = (unary("sin", u.clone())?, unary("cos", u.clone())?);
    let (same, other) = if sine { (sin.clone(), cos.clone()) } else { (cos.clone(), sin.clone()) };
    // Each term with its number worked out: the k-th carries the product of (j - 1)/j for the powers above it.
    let over = match &rate {
        Value::Rational(q) => Q::one().checked_div(q)?,
        _ => Q::one(),
    };
    let mut carried = over;
    let mut out = n(0);
    let mut k = power;
    while k >= 2 {
        let c = carried.clone().checked_div(&Q::from_i64(k))?;
        let c = if sine { -c } else { c };
        out = add(out, mul(Value::Rational(c), mul(pow(same.clone(), n(k - 1))?, other.clone())?)?)?;
        carried = carried * Q::from_ratio(k - 1, k)?;
        k -= 2;
    }
    let last = match (k, sine) {
        (0, _) => mul(Value::Rational(carried), u.clone())?,
        (_, true) => mul(Value::Rational(-carried), cos)?,
        (_, false) => mul(Value::Rational(carried), sin)?,
    };
    let out = add(out, last)?;
    Ok(Some(if matches!(rate, Value::Rational(_)) { out } else { div(out, rate)? }))
}

pub fn rule(v: &Value, var: char) -> Result<Value> {
    if let Ok(q) = Quotient::from_value(v, var) {
        return rational(q);
    }
    let Value::Function(f) = v else {
        return Err(unsupported());
    };
    if let Some(g) = trig_power(f, var)? {
        return Ok(g);
    }
    match f.op.as_str() {
        "*" => {
            let (a, b) = (&f.args[0], &f.args[1]);
            for (left, right) in [(a, b), (b, a)] {
                if let Ok(g) = substitution(left, right, var).or_else(|_| parts(left, right, var)) {
                    return Ok(g);
                }
            }
        }
        "/" => {
            let (a, b) = (&f.args[0], &f.args[1]);
            if let Ok(scale) = ratio(a, b, var) {
                return mul(scale, log_abs(b.clone())?);
            }
            if let Value::Function(g) = b {
                if g.op == "sqrt" {
                    let scale = ratio(a, &g.args[0], var)?;
                    return mul(mul(n(2), scale)?, b.clone());
                }
                if g.op == "*" {
                    for (i, j) in [(0, 1), (1, 0)] {
                        let x = &g.args[i];
                        let mult = div(a.clone(), g.args[j].clone())?;
                        if let Ok(scale) = ratio(&mult, x, var) {
                            return mul(scale, log_abs(x.clone())?);
                        }
                    }
                }
            }
            // ∫u u' = u²/2, including ln(x)/x.
            if let Ok(scale) = ratio(&div(n(1), b.clone())?, a, var) {
                return mul(scale, div(pow(a.clone(), n(2))?, n(2))?);
            }
        }
        _ => return substitution(&n(1), v, var),
    }
    Err(unsupported())
}

fn invalid() -> DslError {
    DslError::Runtime("Cannot verify a finite integral over the entire interval.".into())
}

struct Bounds {
    lo: Option<Q>,
    hi: Option<Q>,
}
impl Bounds {
    fn new(l: &Value, r: &Value) -> Result<Self> {
        let direction = |x: &Value| infinity(x).unwrap_or(0);
        let forward = match direction(l).cmp(&direction(r)) {
            Equal if direction(l) != 0 => return Err(invalid()),
            Equal => approx::compare(l, r)? != Greater,
            s => s == Less,
        };
        let (a, b) = if forward { (l, r) } else { (r, l) };
        let lo = if infinity(a).is_some() {
            None
        } else {
            Some(approx::bounds(a, 40).ok_or_else(invalid)?.0)
        };
        let hi = if infinity(b).is_some() {
            None
        } else {
            Some(approx::bounds(b, 40).ok_or_else(invalid)?.1)
        };
        Ok(Self { lo, hi })
    }
    fn signs(&self, p: &Poly) -> Result<Vec<std::cmp::Ordering>> {
        Ok(signs(p, self.lo.as_ref(), true, self.hi.as_ref(), true)?)
    }
    fn nonnegative(&self, x: &Value, allow_endpoint_zero: bool) -> Result<bool> {
        let Value::Poly(p) = x else {
            return Ok(positive(x));
        };
        let s = self.signs(p)?;
        if s.contains(&Less) {
            return Ok(false);
        }
        if !s.contains(&Equal) {
            return Ok(true);
        }
        Ok(allow_endpoint_zero && p.degree() == Some(1) && s.contains(&Greater))
    }

    /// Only allow singular endpoints with an explicit integrable local
    /// form. A domain hole inside the interval always fails closed.
    fn valid(&self, f: &Value, improper: bool) -> Result<bool> {
        if f.is_real_number() || matches!(f, Value::Poly(_) | Value::Multi(_)) {
            return Ok(true);
        }
        if let Value::Algebraic(p) = f {
            return Ok(p.excluded.is_empty() && p.as_polynomial().is_ok());
        }
        if let Ok(q) = crate::polynomial::quotient(f) {
            for d in q.excluded.iter().chain([&q.bottom]) {
                if self.signs(d)?.contains(&Equal) {
                    return Ok(false);
                }
            }
            return Ok(true);
        }
        let Value::Function(t) = f else {
            return Ok(false);
        };
        let a = &t.args[0];
        match t.op.as_str() {
            "neg" | "exp" | "sin" | "cos" | "abs" | "atan" => self.valid(a, false),
            "+" | "-" | "*" => Ok(self.valid(a, false)? && self.valid(&t.args[1], false)?),
            "ln" => Ok(self.valid(a, false)? && self.nonnegative(a, improper)?),
            "sqrt" if matches!(a, Value::Poly(_)) => {
                let Value::Poly(p) = a else { unreachable!() };
                Ok(!self.signs(p)?.contains(&Less))
            }
            "/" => {
                let b = &t.args[1];
                if !self.valid(a, false)? {
                    return Ok(false);
                }
                if let Value::Function(g) = b {
                    if g.op == "sqrt" {
                        return Ok(self.valid(&g.args[0], false)?
                            && self.nonnegative(&g.args[0], improper)?);
                    }
                }
                Ok(self.valid(b, false)? && positive(b))
            }
            "^" => {
                let exponent = &t.args[1];
                if !self.valid(a, false)? || !self.valid(exponent, false)? {
                    return Ok(false);
                }
                if let Some(p) = exponent.as_rational() {
                    if p.is_integer() && !p.is_negative() && !p.is_zero() {
                        return Ok(true);
                    }
                    return self.nonnegative(
                        a,
                        !p.is_integer() && (!p.is_negative() || improper && *p > Q::from_i64(-1)),
                    );
                }
                Ok(positive(a))
            }
            _ => Ok(false),
        }
    }
}

/// What an area out to no end says where it grows without end.
pub(crate) const DIVERGES: &str = "This area has no value: it grows without end, so the integral diverges.";

fn tail(g: &Value, x: &Value) -> Result<Value> {
    if let Ok(value) = crate::analysis::limit(g, x, None) {
        if value.is_real_number() {
            return Ok(value);
        }
        // An antiderivative that grows without end at an end that has none: the area there has no value.
        if infinity(&value).is_some() {
            return Err(DslError::Runtime(DIVERGES.into()));
        }
    }
    let Value::Function(f) = g else {
        return Err(invalid());
    };
    match f.op.as_str() {
        "+" | "-" | "*" | "/" => binary(&f.op, tail(&f.args[0], x)?, tail(&f.args[1], x)?),
        "neg" => neg(tail(&f.args[0], x)?),
        "exp" | "atan" => {
            let limit = crate::analysis::limit(&f.args[0], x, None)?;
            match (f.op.as_str(), infinity(&limit)) {
                ("exp", Some(-1)) => Ok(n(0)),
                ("atan", Some(sign)) => Ok(Value::Pi(math_engine_core::PiExpr::pi_multiple(
                    Q::from_ratio(i64::from(sign), 2)?,
                ))),
                (_, None) if limit.is_real_number() => unary(&f.op, limit),
                _ => Err(invalid()),
            }
        }
        _ => Err(invalid()),
    }
}
/// Where f breaks off between the two ends: something it divides by, or what a log or a root is taken of, is unbroken
/// from one end to the other and has one sign at one end and the other sign at the other, so it comes to 0 between
/// them. Said with the ends, the part that comes to 0, and what to write instead. None where no such part is found.
pub fn breaks_off(f: &Value, l: &Value, r: &Value) -> Option<DslError> {
    fn parts(v: &Value, out: &mut Vec<Value>) {
        let Value::Function(t) = v else { return };
        let inside = |op: &str| unary(op, t.args[0].clone()).ok();
        let part = match (t.op.as_str(), t.args.as_slice()) {
            ("/", [_, b]) => Some(b.clone()),
            // A negative power divides by its base, and an even root has no value below 0; an odd root goes through.
            ("^", [a, p])
                if p.as_rational().is_some_and(|q| {
                    q.is_negative() || !q.is_integer() && q.denom() % 2u8 == 0u8.into()
                }) =>
            {
                Some(a.clone())
            }
            ("ln" | "sqrt", [a]) => Some(a.clone()),
            ("sec" | "tan", _) => inside("cos"),
            ("csc" | "cot", _) => inside("sin"),
            _ => None,
        };
        out.extend(part);
        for arg in &t.args {
            parts(arg, out);
        }
    }
    let mut found = Vec::new();
    parts(f, &mut found);
    let (a, b) = (crate::numeric::real(l).ok()?, crate::numeric::real(r).ok()?);
    let part = found.into_iter().find(|d| {
        crate::formulas::variables(d).is_ok_and(|names| !names.is_empty())
            && crate::quadrature::regular(d, l, r)
            && matches!(
                (crate::quadrature::sign_at(d, a), crate::quadrature::sign_at(d, b)),
                (Some(x), Some(y)) if x != y && x != Equal && y != Equal
            )
    })?;
    let show = |v: &Value| v.to_latex(None).unwrap_or_else(|| v.to_string());
    Some(DslError::Runtime(format!(
        "Between {} and {} this function breaks off, where {} is 0, so the area is not its antiderivative at the two \
         ends. Split it where it breaks: each part, as integral(f, low, high) with ends on one side of the break, is \
         an area of its own or has none.",
        show(l),
        show(r),
        show(&part)
    )))
}
pub fn check_parameters(f: &Value, l: &Value, r: &Value, var: char) -> Result<()> {
    let names = crate::formulas::variables(f)?;
    if !names.contains(&var) || matches!(f, Value::Multi(_) | Value::Poly(_)) {
        return Ok(());
    }
    if names.len() == 1 {
        if Bounds::new(l, r)?.valid(f, false)? || crate::quadrature::regular(f, l, r) {
            return Ok(());
        }
    } else if let Value::Function(t) = f {
        if matches!(
            t.op.as_str(),
            "+" | "-" | "*" | "neg" | "exp" | "sin" | "cos" | "abs"
        ) || t.op == "/" && !crate::formulas::variables(&t.args[1])?.contains(&var)
        {
            for arg in &t.args {
                check_parameters(arg, l, r, var)?
            }
            return Ok(());
        }
    }
    Err(invalid())
}
pub fn definite(f: &Value, g: &Value, l: &Value, r: &Value) -> Result<Value> {
    let bounds = Bounds::new(l, r)?;
    if !bounds.valid(f, true)? && !crate::quadrature::regular(f, l, r) {
        return Err(invalid());
    }
    let endpoint = |x: &Value| -> Result<Value> {
        if infinity(x).is_some() {
            return tail(g, x);
        }
        if let Value::Function(t) = f {
            // lim u ln u = 0 as u approaches zero from the right.
            if t.op == "ln" && at(&t.args[0], x)? == n(0) {
                return Ok(n(0));
            }
        }
        at(g, x)
    };
    sub(endpoint(r)?, endpoint(l)?)
}
