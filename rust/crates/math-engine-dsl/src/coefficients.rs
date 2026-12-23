//! Dispatch when at least one polynomial coefficient needs exact arithmetic
//! beyond a rational number. Reuse the ordinary polynomial path on reduction.
use crate::{ast::BinOp, classroom::text, DslError};
use math_engine_core::{symbols, Algebraic, Exact, Poly, Rational, Structured, Terms, Value};
use num_traits::ToPrimitive;
use std::collections::BTreeMap;
use crate::helpers::bad;
type Result<T> = std::result::Result<T, DslError>;
pub fn exact(v: &Value) -> bool {
    v.is_real_number() && !matches!(v, Value::Rational(_)) || matches!(v, Value::Algebraic(_))
}
pub fn mixed(a: &Value, b: &Value) -> bool {
    fn polynomial(v: &Value) -> bool {
        matches!(
            v,
            Value::Poly(_) | Value::Multi(_) | Value::Fraction(_) | Value::Algebraic(_)
        ) || matches!(v,Value::Function(f) if f.quotient().is_some())
    }
    (exact(a) && polynomial(b))
        || (exact(b) && polynomial(a))
        || (matches!(a, Value::Algebraic(_)) && b.is_number())
        || (matches!(b, Value::Algebraic(_)) && a.is_number())
}
pub fn binary(op: BinOp, a: &Value, b: &Value) -> Result<Value> {
    use BinOp::*;
    let lhs = Algebraic::from_value(a)?;
    if op == Pow {
        let k = b
            .as_rational()
            .filter(|q| q.is_integer())
            .and_then(|q| q.numer().to_i32())
            .ok_or_else(|| bad("Use a small integer exponent."))?;
        return Ok(lhs.pow(k)?.into_value());
    }
    let rhs = Algebraic::from_value(b)?;
    let operation = match op {
        Add => "+",
        Sub => "-",
        Mul => "*",
        Div => "/",
        Eq | Ne => {
            if !lhs.excluded.is_empty() || !rhs.excluded.is_empty() {
                return Err(bad(
                    "A quotient with an excluded value cannot be compared with == or !=. \
                     Use .quotient(d) for polynomial division, or f.eq(g) to compare rational functions with their excluded points.",
                ));
            }
            return Ok(Value::Bool(
                (lhs.same_value(&rhs)? && lhs.same_domain(&rhs)) == (op == Eq),
            ))
        }
        _ => return Err(bad("Evaluate the polynomial before comparing values.")),
    };
    Ok(lhs.combine(operation, rhs)?.into_value())
}
pub fn letter(f: &Algebraic) -> Result<char> {
    let names = f.variables();
    if names.len() != 1 {
        return Err(bad("Name one independent variable."));
    }
    Ok(*names.first().unwrap())
}
pub fn at(v: &Value, arg: &Value) -> Result<Value> {
    let a = Algebraic::from_value(v)?;
    let result = match arg {
        Value::Record(map) => a.at(map)?,
        _ => a.at(&BTreeMap::from([(
            symbols::show(letter(&a)?, false),
            arg.clone(),
        )]))?,
    };
    Ok(result.into_value())
}
fn variable(arg: &Value) -> Result<char> {
    symbols::one(text(arg)?).ok_or_else(|| bad("Use a variable."))
}
pub fn calculus(f: &Algebraic, arg: Option<&Value>, anti: bool) -> Result<Value> {
    let x = match arg {
        Some(a) => variable(a)?,
        None => letter(f)?,
    };
    if !anti {
        return Ok(f.derivative(x)?.into_value());
    }
    if !f.excluded.is_empty() {
        return Err(bad("Check the original domain before integrating."));
    }
    Ok(Algebraic::polynomial(f.as_polynomial()?.antiderivative(x)?).into_value())
}
pub fn method(name: &str, vals: &[Value]) -> Result<Value> {
    let f = Algebraic::from_value(&vals[0])?;
    let num = |x: usize| Value::Rational(Rational::from_i64(x as i64));
    let args = &vals[1..];
    match (name, args) {
        (".at", [v]) => return at(&vals[0], v),
        (".derivative" | ".antiderivative", _) => {
            return calculus(&f, args.first(), name == ".antiderivative")
        }
        (".top" | ".bottom", []) => {
            let (a, b) = f.displayed()?;
            return Ok(Algebraic::polynomial(if name == ".top" { a } else { b }).into_value());
        }
        _ => (),
    }
    let p = f.as_polynomial()?;
    Ok(match (name, args) {
        (".degree", []) => num(p.degree()),
        (".degree", [v]) => num(p.degree_in(variable(v)?)),
        (".termCount", []) => num(p.count()),
        (".leading", []) => p.leading().into_value(),
        (".constant", []) => p.coefficient("").into_value(),
        (".coef", [index]) => {
            let k = crate::eval::expect_nonneg_usize(index)?;
            if k > p.degree() {
                num(0)
            } else {
                p.coefficient(&letter(&f)?.to_string().repeat(k))
                    .into_value()
            }
        }
        (".complexRoots" | ".roots", []) => {
            let x = letter(&f)?;
            let (items, _) = p.zeros(x, name == ".complexRoots")?;
            let mut roots = vec![];
            for root in items {
                let env = BTreeMap::from([(symbols::show(x, false), root.clone())]);
                if !f.excluded.is_empty() {
                    match f.at(&env) {
                        Err(math_engine_core::MathError::DivisionByZero) => continue,
                        Err(e) => return Err(e.into()),
                        Ok(_) => (),
                    }
                }
                roots.push(root)
            }
            Value::Set(roots)
        }
        (".where", [op, rhs]) => {
            if !f.excluded.is_empty() {
                return Err(bad(
                    "An inequality with an excluded point needs a domain check.",
                ));
            }
            let gap = f.clone().combine("-", Algebraic::from_value(rhs)?)?;
            Value::Region(gap.as_polynomial()?.region(letter(&f)?, text(op)?)?)
        }
        _ => return Err(bad("Use a polynomial with real exact coefficients.")),
    })
}
fn point(v: &Value) -> Result<(Exact, Exact)> {
    match v {
        Value::Point(p) => Ok((Exact::rational(p.x.clone()), Exact::rational(p.y.clone()))),
        Value::Structured(item) => match item.as_ref() {
            Structured::ExactPoint { x, y } => Ok((Exact::from_value(x)?, Exact::from_value(y)?)),
            _ => Err(bad("Give a point.")),
        },
        _ => Err(bad("Give a point.")),
    }
}
/// A point with a coordinate that is not a fraction, as (1, √2).
pub fn exact_point(v: &Value) -> bool {
    matches!(v, Value::Structured(item) if matches!(item.as_ref(), Structured::ExactPoint { .. }))
}
/// The slope, distance or midpoint of two points where a coordinate is exact, as (1, √2), worked in exact numbers:
/// `method` is slope, distance, dist or midpoint, with a point before it as a method.
pub fn points(method: &str, a: &Value, b: &Value) -> Result<Value> {
    let name = method.trim_start_matches('.');
    let ((ax, ay), (bx, by)) = match (point(a), point(b)) {
        (Ok(p), Ok(q)) => (p, q),
        _ if method.starts_with('.') => {
            return Err(bad(&format!(
                "{name} takes another point: Point(1, sqrt(2)).{name}(Point(3, 4))."
            )))
        }
        _ => {
            return Err(bad(&format!(
                "{name} takes two points: {name}(Point(1, sqrt(2)), Point(3, 4))."
            )))
        }
    };
    let (dx, dy) = (bx.add(&ax.neg())?, by.add(&ay.neg())?);
    let two = Exact::rational(Rational::from_i64(2));
    Ok(match name {
        "slope" if dx.is_zero() && dy.is_zero() => {
            return Err(bad(&format!("{a} twice is one point, and a slope takes two different points.")))
        }
        "slope" if dx.is_zero() => {
            return Err(bad(&format!(
                "The line through {a} and {b} goes straight up, so it has no slope. Its equation is x = {}.",
                ax.into_value()
            )))
        }
        "slope" => dy.div(&dx)?.into_value(),
        "midpoint" => crate::polynomial::exact_point(
            ax.add(&bx)?.div(&two)?.into_value(),
            ay.add(&by)?.div(&two)?.into_value(),
        ),
        _ => dx.mul(&dx)?.add(&dy.mul(&dy)?)?.root(2)?.into_value(),
    })
}
pub fn line(a: &Value, b: &Value) -> Result<Value> {
    let (x, y) = point(a)?;
    let slope = if b.is_real_number() {
        Exact::from_value(b)?
    } else {
        let (u, v) = point(b)?;
        let (dx, dy) = (u.add(&x.neg())?, v.add(&y.neg())?);
        if dx.is_zero() {
            if dy.is_zero() {
                return Err(bad("A line needs two distinct points."));
            }
            return Ok(math_engine_core::equation::make(
                &Value::Poly(Poly::variable('x')),
                &x.into_value(),
            )?);
        }
        dy.div(&dx)?
    };
    let intercept = y.add(&x.mul(&slope)?.neg())?;
    let p = Terms::variable('x')
        .mul(&Terms::number(slope))?
        .add(&Terms::number(intercept))?;
    Ok(math_engine_core::equation::make(
        &Value::Poly(Poly::variable('y')),
        &Algebraic::polynomial(p).into_value(),
    )?)
}
