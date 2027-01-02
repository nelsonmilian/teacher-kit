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
use crate::helpers::bad;

type Result<T> = std::result::Result<T, DslError>;
pub fn variables(v: &Value) -> Result<BTreeSet<char>> {
    let mut vars = BTreeSet::new();
    fn collect(v: &Value, names: &mut BTreeSet<char>) -> Result<()> {
        match v {
            Value::Function(f) => {
                for child in f.args.iter().chain(&f.positive) {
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
        // Only 0 has a size of 0.
        "abs" if value.is_real_number() && Exact::from_value(&value)?.is_zero() => Ok(value),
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

/// What peeling one side finds: the letter on its own, or why it has no one value, however the equation is solved.
enum Peeled {
    Solved { value: Value, even_degree: usize },
    NoOneValue(DslError),
}

/// Why the letter x, inside `op` that comes to `value`, has no one value: an inverse asked for an angle it never
/// gives (no x has an arcsine of 2), or a function many numbers give the same value (every turn has an angle with a
/// sine of 1/2), or an inverse whose other side has a letter, which may stand for an angle it never gives (atan x = y).
/// None where none is known.
fn no_one_value(op: &str, value: &Value, x: char) -> Option<DslError> {
    let lettered = !value.is_real_number() && variables(value).is_ok_and(|v| !v.is_empty());
    if !value.is_real_number() && !lettered {
        return None;
    }
    let x = symbols::show(x, false);
    let against = |at: i64| math_engine_core::approx::compare(value, &number(at)).ok();
    let no_solution = |who: &str, what: &str, holds: &str| {
        format!("No {who} has {what} of {value}: {holds}, so this equation has no solution.")
    };
    // Every angle, written with the inverse's .all, and an example of it.
    let every = |inverse: &str, example: &str| {
        format!(
            "For every angle use {inverse}.all: {example}, and .within(0, 2 * PI) keeps the ones from 0 up to 2π."
        )
    };
    let why = match op {
        "asin" | "acos" | "atan" if lettered => {
            let (range, example) = match op {
                "asin" => ("from -π/2 to π/2", "Equation(asin(x), PI / 6).solvedFor(\"x\") is x = 1/2"),
                "acos" => ("from 0 to π", "Equation(acos(x), PI / 3).solvedFor(\"x\") is x = 1/2"),
                _ => ("between -π/2 and π/2", "Equation(atan(x), PI / 4).solvedFor(\"x\") is x = 1"),
            };
            format!(
                "{x} is inside {op} here, and the other side has a letter. {op} gives only angles {range}, so {x} is \
                 {} of the other side only where that is one of them. solvedFor undoes {op} where the other side is a \
                 number: {example}.",
                &op[1..]
            )
        }
        "asin" | "acos" | "atan" if in_range(op, value).is_err() => match op {
            "asin" => no_solution("number", "an arcsine", "an arcsine is an angle from -π/2 to π/2"),
            "acos" => no_solution("number", "an arccosine", "an arccosine is an angle from 0 to π"),
            _ => no_solution("number", "an arctangent", "an arctangent is an angle between -π/2 and π/2, never either one"),
        },
        "sin" | "cos" if !lettered && (against(1)?.is_gt() || against(-1)?.is_lt()) => {
            let word = if op == "sin" { "a sine" } else { "a cosine" };
            no_solution("angle", word, &format!("{word} is from -1 to 1"))
        }
        "sin" => format!(
            "{x} is inside sin here, and every turn has angles with the same sine, so {x} has more than one value. {}",
            every("asin", "asin.all(1 / 2) is π/6 + 2πk, 5π/6 + 2πk")
        ),
        "cos" => format!(
            "{x} is inside cos here, and every turn has angles with the same cosine, so {x} has more than one value. {}",
            every("acos", "acos.all(1 / 2) is π/3 + 2πk, 5π/3 + 2πk")
        ),
        "tan" => format!(
            "{x} is inside tan here, and every half turn has an angle with the same tangent, so {x} has more than one value. {}",
            every("atan", "atan.all(1) is π/4 + πk")
        ),
        "sec" | "csc" | "cot" => {
            let (of, inverse, example) = match op {
                "sec" => ("cos", "acos", "sec x = 2 is acos.all(1 / 2), π/3 + 2πk, 5π/3 + 2πk"),
                "csc" => ("sin", "asin", "csc x = 2 is asin.all(1 / 2), π/6 + 2πk, 5π/6 + 2πk"),
                _ => ("tan", "atan", "cot x = 1 is atan.all(1), π/4 + πk"),
            };
            format!(
                "{x} is inside {op} here, and {op} of an angle is 1 over its {of}, which every turn has angles for, so {x} \
                 has more than one value. For every angle use {inverse}.all of 1 over the value: {example}."
            )
        }
        "abs" if lettered => format!(
            "{x} is inside | | here, and the other side has a letter. Two numbers have each size above 0, so {x} has \
             two values where the other side is above 0, one where it is 0, and none where it is below. solve gives the \
             values where the other side is a number: solve(abs(x - 3) - 2) is 1, 5."
        ),
        "abs" if against(0)?.is_lt() => no_solution("number", "a size", "| | is never below 0"),
        "abs" if against(0)?.is_gt() => format!(
            "{x} is inside | | here, and two numbers have each size, so {x} has two values. solve gives both: \
             solve(abs(x - 3) - 2) is 1, 5."
        ),
        _ => return None,
    };
    Some(bad(&why))
}

fn peel(mut expr: Value, mut out: Value, x: char) -> Result<Peeled> {
    let mut even_degree = 0usize;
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
                ("^", false) => {
                    if let Some(q) = a.as_rational() {
                        if q.is_integer() {
                            if let Some(d) = q.numer().to_i32().filter(|d| *d != 0 && d.unsigned_abs() % 2 == 0) {
                                even_degree = d.unsigned_abs() as usize;
                            }
                        }
                    }
                    inverse_power(out, &a)?
                }
                ("log", false) => binary("^", a, out)?,
                _ => return Err(bad("This operation has no supported inverse.")),
            }
        } else {
            if let Some(why) = no_one_value(&f.op, &out, x) {
                return Ok(Peeled::NoOneValue(why));
            }
            undo(&f.op, out)?
        };
        expr = next.clone();
    }
    let f = Algebraic::from_value(&expr)?;
    if let Ok(b) = Algebraic::from_value(&out) {
        let (d, value) = f.combine("-", b)?.isolate_power(x)?;
        if d >= 2 && d % 2 == 0 {
            even_degree = d;
        }
        return Ok(Peeled::Solved {
            value: equation::principal(value.into_value(), d)?,
            even_degree,
        });
    }
    let p = f.as_polynomial()?;
    if !f.excluded.is_empty() || p.degree_in(x) != 1 {
        return Err(bad(
            "Use a linear expression on the inside of the function.",
        ));
    }
    let coeff = |k| Algebraic::polynomial(p.coefficient_in(x, k)).into_value();
    Ok(Peeled::Solved {
        value: divide(binary("-", out, coeff(0))?, coeff(1))?,
        even_degree,
    })
}

/// Why x is not put on its own where undoing one step at a time is stuck and the equation has other letters too: the
/// solver works on an equation in one letter. None where x is its only letter.
fn other_letters(left: &Value, right: &Value, x: char) -> Option<DslError> {
    let mut others = variables(left).ok()?;
    others.extend(variables(right).ok()?);
    others.remove(&x);
    if others.is_empty() {
        return None;
    }
    let others = others.iter().map(|c| symbols::show(*c, false)).collect::<Vec<_>>().join(", ");
    let x = symbols::show(x, false);
    Some(bad(&format!(
        "{x} is not put on its own here by undoing one step at a time, and the solver takes an equation with no letter \
         but {x}, and this one has {others} as well. solvedFor(\"{x}\") works where each step undoes: \
         Equation(sqrt(x), y).solvedFor(\"x\") is x = y^2."
    )))
}

pub fn isolate(eq: &Value, name: &str, called: Option<&str>) -> Result<Value> {
    let Value::Structured(item) = eq else {
        return Ok(equation::isolate(eq, name, called)?);
    };
    let Structured::Equation { left, right, .. } = item.as_ref() else {
        return Err(bad("Use an equation."));
    };
    let general = |v: &Value| matches!(v,Value::Function(f) if f.quotient().is_none());
    if !general(left) && !general(right) {
        return Ok(equation::isolate(eq, name, called)?);
    }
    let x = symbols::one(name).ok_or_else(|| bad("Solve for one letter."))?;
    // Undo the side with the letter step by step; where that is stuck, the solver works on the whole. Where it finds
    // the letter has no one value, that is the answer, and is said.
    let solver = || {
        crate::critical::solve_unique(left, right, x)
            .map(|v| (v, 0usize))
            .map_err(|e| other_letters(left, right, x).unwrap_or(e))
    };
    let peeled = |side: &Value, other: &Value| match peel(side.clone(), other.clone(), x) {
        Ok(Peeled::Solved { value, even_degree }) => Ok((value, even_degree)),
        Ok(Peeled::NoOneValue(why)) => Err(why),
        Err(_) => solver(),
    };
    let (solved, even_degree) = match (
        variables(left)?.contains(&x),
        variables(right)?.contains(&x),
    ) {
        (true, false) => peeled(left, right)?,
        (false, true) => peeled(right, left)?,
        (true, true) => solver()?,
        (false, false) => return Err(bad("Use a formula with the letter on one side only.")),
    };
    let lhs_name = called.unwrap_or(name);
    let branch = if even_degree >= 2 {
        equation::principal_branch_note(lhs_name, &solved, even_degree, x)
    } else {
        None
    };
    Ok(equation::make_with_branch(
        &Value::Text(lhs_name.into()),
        &solved,
        branch,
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
        // Whole numbers, and angles where sines and cosines have exact values: one point where both sides have a
        // value and the two differ is a proof that they are not the same function, as sin x · 10^-50 is not 0.
        let angles = [(1, 6), (1, 4), (1, 3), (-1, 6), (2, 3)].map(|(p, q)| {
            Value::Pi(PiExpr::pi_multiple(math_engine_core::Rational::from_ratio(p, q).expect("nonzero")))
        });
        for x in [0, 1, -1, 2, -2].map(number).into_iter().chain(angles) {
            let at = |f: &Value| crate::analysis::at(f, &x);
            if let (Ok(f), Ok(g)) = (at(a), at(b)) {
                if f.is_real_number()
                    && g.is_real_number()
                    && matches!(crate::eval::values_equal(&f, &g), Ok(false))
                {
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
