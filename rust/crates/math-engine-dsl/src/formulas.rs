//! Invert a single chain of operations in a formula. The independent side
//! may contain parameters. A many-to-one function needs an explicit branch.
use crate::{
    analysis::{binary, node, scalar, unary},
    classroom::number,
    DslError,
};
use math_engine_core::{equation, symbols, Algebraic, Exact, PiExpr, Structured, Value};
use num_traits::ToPrimitive;
use std::collections::BTreeSet;

type Result<T> = std::result::Result<T, DslError>;
fn bad(s: &str) -> DslError {
    DslError::Runtime(s.into())
}

pub fn variables(v: &Value) -> Result<BTreeSet<char>> {
    let mut vars = BTreeSet::new();
    fn collect(v: &Value, names: &mut BTreeSet<char>) -> Result<()> {
        match v {
            Value::Function(f) => {
                for child in &f.args {
                    collect(child, names)?
                }
            }
            Value::Poly(p) => {
                if p.degree().unwrap_or(0) > 0 {
                    names.insert(p.var);
                }
            }
            Value::Fraction(f) => names.extend(f.variables()),
            Value::Algebraic(f) => names.extend(f.variables()),
            Value::Multi(_) => names.extend(Algebraic::from_value(v)?.variables()),
            _ if v.is_real_number() => {}
            _ => return Err(bad("Use a real expression.")),
        }
        Ok(())
    }
    collect(v, &mut vars)?;
    Ok(vars)
}

pub fn log(x: Value, b: Value) -> Result<Value> {
    let base = Exact::from_value(&b)?.ln()?;
    if base.is_zero() {
        return Err(bad("A logarithm cannot have base one."));
    }
    if x.is_real_number() {
        return Ok(Exact::from_value(&x)?.ln()?.div(&base)?.into_value());
    }
    node("log", vec![x, b])
}

fn in_range(op: &str, arg: &Value) -> Result<()> {
    if !arg.is_real_number() {
        return Err(bad(
            "Give an angle in the principal range of the inverse function.",
        ));
    }
    let pi = Exact::from_value(&Value::Pi(PiExpr::pi()))?;
    let half = pi.div(&Exact::from_value(&number(2))?)?;
    let a = Exact::from_value(arg)?;
    let ok = match op {
        "acos" => !a.sign()?.is_lt() && !a.add(&pi.neg())?.sign()?.is_gt(),
        "asin" => !a.add(&half)?.sign()?.is_lt() && !a.add(&half.neg())?.sign()?.is_gt(),
        "atan" => a.add(&half)?.sign()?.is_gt() && a.add(&half.neg())?.sign()?.is_lt(),
        _ => false,
    };
    if ok {
        Ok(())
    } else {
        Err(bad(
            "Angle outside the principal range of the inverse function.",
        ))
    }
}

fn real_power(x: Value, k: i32) -> Result<Value> {
    if let Ok(p) = Algebraic::from_value(&x) {
        return Ok(p.pow(k)?.into_value());
    }
    binary("^", x, number(k.into()))
}

fn inverse_power(x: Value, p: &Value) -> Result<Value> {
    let q = p
        .as_rational()
        .ok_or_else(|| bad("Use an integer power or a single root."))?;
    if q.is_integer() {
        let d = q
            .numer()
            .to_i32()
            .filter(|d| *d != 0 && d.unsigned_abs() <= 32)
            .ok_or_else(|| bad("Choose a nonzero power up to 32."))?;
        let v = if d < 0 { real_power(x, -1)? } else { x };
        return Ok(equation::principal(v, d.unsigned_abs() as usize)?);
    }
    if q.numer() != &1.into() {
        return Err(bad("Undo a root and a power separately."));
    }
    let d = q
        .denom()
        .to_i32()
        .filter(|n| *n <= 60)
        .ok_or_else(|| bad("Root index too large."))?;
    if d % 2 == 0 && x.is_real_number() && Exact::from_value(&x)?.sign()?.is_lt() {
        return Err(bad("A principal even root cannot be negative."));
    }
    real_power(x, d)
}

fn undo(op: &str, value: Value) -> Result<Value> {
    match op {
        "neg" => unary("neg", value),
        "exp" => unary("ln", value),
        "ln" => unary("exp", value),
        "sqrt" => inverse_power(
            value,
            &Value::Rational(math_engine_core::Rational::from_ratio(1, 2)?),
        ),
        "asin" | "acos" | "atan" => {
            in_range(op, &value)?;
            unary(&op[1..], value)
        }
        _ => Err(bad(
            "This function needs a choice of branch or several solutions.",
        )),
    }
}

fn divide(top: Value, bottom: Value) -> Result<Value> {
    if bottom.is_real_number() && Exact::from_value(&bottom)?.sign()?.is_eq() {
        return Err(bad("A step in this rearrangement would divide by zero."));
    }
    if let (Ok(a), Ok(b)) = (Algebraic::from_value(&top), Algebraic::from_value(&bottom)) {
        return Ok(a.combine("/", b)?.into_value());
    }
    binary("/", top, bottom)
}

fn peel(mut expr: Value, mut out: Value, x: char) -> Result<Value> {
    // Each step removes one node. Do not expand two dependent branches
    // or silently throw away the original restrictions of a quotient.
    for _ in 0..=32 {
        let Value::Function(f) = &expr else { break };
        if f.quotient().is_some() {
            break;
        }
        let mut next = &f.args[0];
        out = if let Some(rhs) = f.args.get(1) {
            let flip = variables(rhs)?.contains(&x);
            let fixed = if flip {
                std::mem::replace(&mut next, rhs)
            } else {
                rhs
            };
            if variables(fixed)?.contains(&x) {
                return Err(bad("The letter occurs on both branches."));
            }
            let a = scalar(fixed.clone());
            match (f.op.as_str(), flip) {
                ("+", _) => binary("-", out, a)?,
                ("-", false) => binary("+", out, a)?,
                ("-", true) => binary("-", a, out)?,
                ("*", _) => divide(out, a)?,
                ("/", false) => {
                    if a.is_real_number() && Exact::from_value(&a)?.sign()?.is_eq() {
                        return Err(bad("Division by zero."));
                    }
                    binary("*", out, a)?
                }
                ("/", true) => {
                    if a.is_real_number() && Exact::from_value(&a)?.sign()?.is_eq() {
                        return Err(bad("A zero numerator cannot determine the denominator."));
                    }
                    divide(a, out)?
                }
                ("^", true) => log(out, a)?,
                ("^", false) => inverse_power(out, &a)?,
                ("log", false) => binary("^", a, out)?,
                _ => return Err(bad("This operation has no supported inverse.")),
            }
        } else {
            undo(&f.op, out)?
        };
        expr = next.clone();
    }
    let f = Algebraic::from_value(&expr)?;
    if let Ok(b) = Algebraic::from_value(&out) {
        let (d, value) = f.combine("-", b)?.isolate_power(x)?;
        return Ok(equation::principal(value.into_value(), d)?);
    }
    let p = f.as_polynomial()?;
    if !f.excluded.is_empty() || p.degree_in(x) != 1 {
        return Err(bad(
            "Use a linear expression on the inside of the function.",
        ));
    }
    let coeff = |k| Algebraic::polynomial(p.coefficient_in(x, k)).into_value();
    divide(binary("-", out, coeff(0))?, coeff(1))
}

pub fn isolate(eq: &Value, name: &str, called: Option<&str>) -> Result<Value> {
    let Value::Structured(item) = eq else {
        return Ok(equation::isolate(eq, name, called)?);
    };
    let Structured::Equation { left, right } = item.as_ref() else {
        return Err(bad("Use an equation."));
    };
    let general = |v: &Value| matches!(v,Value::Function(f) if f.quotient().is_none());
    if !general(left) && !general(right) {
        return Ok(equation::isolate(eq, name, called)?);
    }
    let x = symbols::one(name).ok_or_else(|| bad("Solve for one letter."))?;
    let solved = match (
        variables(left)?.contains(&x),
        variables(right)?.contains(&x),
    ) {
        (true, false) => peel(left.clone(), right.clone(), x)
            .or_else(|_| crate::critical::solve_unique(left, right, x))?,
        (false, true) => peel(right.clone(), left.clone(), x)
            .or_else(|_| crate::critical::solve_unique(left, right, x))?,
        (true, true) => crate::critical::solve_unique(left, right, x)?,
        (false, false) => return Err(bad("Use a formula with the letter on one side only.")),
    };
    Ok(equation::make(
        &Value::Text(called.unwrap_or(name).into()),
        &solved,
    )?)
}

/// Compare rational functions on their original domains. A matching
/// expression tree also proves equality. An exact counterexample can
/// disprove an identity but no number of matching samples can prove one.
pub fn equal(a: &Value, b: &Value) -> Result<bool> {
    if a == b {
        return Ok(true);
    }
    if let (Ok(f), Ok(g)) = (Algebraic::from_value(a), Algebraic::from_value(b)) {
        return Ok(f.same_value(&g)? && f.same_domain(&g));
    }
    if math_engine_core::expression::same_functions(a, b) {
        return Ok(true);
    }
    let vars = variables(a)?
        .union(&variables(b)?)
        .copied()
        .collect::<BTreeSet<_>>();
    if vars.len() == 1 {
        for x in [0, 1, -1, 2, -2] {
            let at = |f: &Value| crate::analysis::at(f, &number(x));
            if let (Ok(f), Ok(g)) = (at(a), at(b)) {
                if f.is_real_number() && g.is_real_number() && !crate::eval::values_equal(&f, &g)? {
                    return Ok(false);
                }
            }
        }
    }
    Err(bad("Cannot prove equality of these two functions."))
}

/// Keep an elementary function as one term and compute a common
/// denominator for sums, products and divisions of such terms.
pub fn parts(v: &Value) -> Result<(Value, Value)> {
    if v.is_real_number() {
        return Ok((v.clone(), number(1)));
    }
    if let Ok(f) = Algebraic::from_value(v) {
        let (a, b) = f.displayed()?;
        return Ok((
            Algebraic::polynomial(a).into_value(),
            Algebraic::polynomial(b).into_value(),
        ));
    }
    let Value::Function(f) = v else {
        return Err(bad("Expected a function."));
    };
    match (f.op.as_str(), f.args.as_slice()) {
        ("neg", [y]) => {
            let (a, b) = parts(y)?;
            Ok((unary("neg", a)?, b))
        }
        (s @ ("+" | "-" | "*" | "/"), [y, z]) => {
            let (a, b) = parts(y)?;
            let (c, d) = parts(z)?;
            let mul = |a, b| binary("*", a, b);
            Ok(match s {
                "*" => (mul(a, c)?, mul(b, d)?),
                "/" => (mul(a, d)?, mul(b, c)?),
                _ if b == d => (binary(s, a, c)?, b),
                _ => (
                    binary(s, mul(a, d.clone())?, mul(c, b.clone())?)?,
                    mul(b, d)?,
                ),
            })
        }
        ("^", [base, Value::Rational(power)]) if power.is_integer() => {
            let n = power
                .numer()
                .to_i32()
                .filter(|i| i.unsigned_abs() <= 32)
                .ok_or_else(|| bad("Power out of range."))?;
            let (mut a, mut b) = parts(base)?;
            if n < 0 {
                std::mem::swap(&mut a, &mut b)
            }
            Ok((real_power(a, n.abs())?, real_power(b, n.abs())?))
        }
        _ => Ok((v.clone(), number(1))),
    }
}

/// The coordinates in an unnamed tuple correspond to the variables
/// in alphabetical order. Records can specify them in either order.
pub fn contains(rule: &Value, input: &Value) -> Result<Value> {
    let Value::Comparison(c) = rule else {
        return Err(bad("Use a comparison."));
    };
    let p = c.left.add(&c.right.neg())?;
    let f = Algebraic::polynomial(math_engine_core::Terms::from_sparse(&p));
    let names = f.variables();
    let record = match input {
        Value::Record(map) => map.clone(),
        _ => {
            let parts = match input {
                v if v.is_real_number() => vec![v.clone()],
                Value::Structured(s) => match &**s {
                    Structured::ExactPoint { x, y } => vec![x.clone(), y.clone()],
                    _ => return Err(bad("Use a point.")),
                },
                _ => math_engine_core::Coordinates::from_value(input)?
                    .parts
                    .into_iter()
                    .map(Value::Rational)
                    .collect(),
            };
            if parts.len() != names.len() {
                return Err(bad("Use a number for every variable."));
            }
            names
                .iter()
                .map(|&x| symbols::show(x, false))
                .zip(parts)
                .collect()
        }
    };
    if record.len() != names.len() || record.values().any(|v| !v.is_real_number()) {
        return Err(bad("Name one real value per variable."));
    }
    let result = f.at(&record)?;
    if !result.variables().is_empty() {
        return Err(bad("Name every variable."));
    }
    let sign = result.top.leading().sign()?;
    Ok(Value::Bool(match c.op.as_str() {
        "=" => sign.is_eq(),
        "≠" => !sign.is_eq(),
        "<" => sign.is_lt(),
        ">" => sign.is_gt(),
        "≤" => !sign.is_gt(),
        "≥" => !sign.is_lt(),
        _ => return Err(bad("Unknown inequality.")),
    }))
}
