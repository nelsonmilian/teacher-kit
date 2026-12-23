//! Polynomial quotients with more than one free letter. A function of a
//! single letter retains its original tree for limits and quadrature.
use crate::{analysis, ast::BinOp, DslError};
use math_engine_core::{Fraction, Sparse, Value};
use num_traits::ToPrimitive;
use crate::helpers::bad;
type Result<T> = std::result::Result<T, DslError>;
pub fn mixed(op: BinOp, a: &Value, b: &Value) -> bool {
    if [a, b]
        .iter()
        .any(|v| matches!(v,Value::Function(f) if f.quotient().is_none()))
    {
        return false;
    }
    if matches!(a, Value::Fraction(_)) || matches!(b, Value::Fraction(_)) {
        return true;
    }
    if op != BinOp::Div && !matches!(a, Value::Function(_)) && !matches!(b, Value::Function(_)) {
        return matches!(a, Value::Multi(_))
            && op == BinOp::Pow
            && b.as_rational().is_some_and(|q| q.is_negative());
    }
    if matches!(a, Value::Multi(_)) || matches!(b, Value::Multi(_)) {
        return true;
    }
    matches!((analysis::variable(a),analysis::variable(b)),(Ok(Some(x)),Ok(Some(y))) if x!=y)
}

pub fn binary(op: BinOp, a: &Value, b: &Value) -> Result<Value> {
    use BinOp::*;
    let left = Fraction::from_value(a)?;
    if op == Pow {
        let n = b
            .as_rational()
            .filter(|q| q.is_integer())
            .and_then(|q| q.numer().to_i32())
            .ok_or_else(|| bad("A rational expression needs a small integer exponent."))?;
        return Ok(left.pow(n)?.into_value()?);
    }
    let right = Fraction::from_value(b)?;
    let op = match op {
        Add => "+",
        Sub => "-",
        Mul => "*",
        Div => "/",
        Eq | Ne => {
            if !left.excluded.is_empty() || !right.excluded.is_empty() {
                return Err(bad(
                    "A quotient with an excluded value cannot be compared with == or !=. \
                     Use .quotient(d) for polynomial division, or f.eq(g) to compare rational functions with their excluded points.",
                ));
            }
            return Ok(Value::Bool(left.equivalent(&right) == (op == Eq)));
        }
        _ => return Err(bad("Give values to the variables before comparing.")),
    };
    Ok(left.combine(op, right)?.into_value()?)
}
fn letter(f: &Fraction) -> Result<char> {
    let vars = f.variables();
    if vars.len() != 1 {
        return Err(bad(
            "Name each variable when giving its value or taking a partial derivative.",
        ));
    }
    Ok(*vars.first().unwrap())
}
pub fn at(f: &Value, x: &Value) -> Result<Value> {
    let f = Fraction::from_value(f)?;
    let result = match x {
        Value::Record(map) => f.at(map)?,
        _ => f.at(&std::collections::BTreeMap::from([(
            math_engine_core::symbols::show(letter(&f)?, false),
            x.clone(),
        )]))?,
    };
    Ok(result.into_value()?)
}
pub fn part(v: &Value, top: bool) -> Result<Value> {
    if matches!(v,Value::Function(f) if f.quotient().is_none()) {
        let (a, b) = crate::formulas::parts(v)?;
        return Ok(if top { a } else { b });
    }
    let (p, x) = if matches!(v, Value::Function(_) | Value::Fraction(_)) {
        let f = Fraction::from_value(v)?;
        (if top { f.top } else { f.bottom }, 'x')
    } else {
        let p = Sparse::from_value(v)?;
        (
            if top {
                p
            } else {
                Sparse::constant(math_engine_core::Rational::one())
            },
            'x',
        )
    };
    Ok(p.into_value(x))
}
