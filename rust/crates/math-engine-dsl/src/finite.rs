//! Finite sets of distinct values. Keep the written order for iteration.
use crate::{eval::values_equal, DslError};
use math_engine_core::Value;

fn bad() -> DslError {
    DslError::Runtime("Use a finite set of at most 512 individual values.".into())
}

fn contains(items: &[Value], v: &Value) -> Result<bool, DslError> {
    for x in items {
        if x.type_name() != v.type_name() && !(x.is_number() && v.is_number()) {
            continue;
        }
        if values_equal(x, v)? {
            return Ok(true);
        }
    }
    Ok(false)
}
fn elements(input: &Value) -> Result<&[Value], DslError> {
    match input {
        Value::Set(items) | Value::List(items) | Value::Tuple(items) if items.len() <= 512 => {
            Ok(items)
        }
        _ => Err(bad()),
    }
}
fn extend(xs: &mut Vec<Value>, ys: &[Value]) -> Result<(), DslError> {
    for v in ys {
        if matches!(
            v,
            Value::Record(_)
                | Value::Model { .. }
                | Value::List(_)
                | Value::Set(_)
                | Value::Tuple(_)
        ) {
            return Err(bad());
        }
        if !contains(xs, v)? {
            if xs.len() >= 512 {
                return Err(bad());
            }
            xs.push(v.clone())
        }
    }
    Ok(())
}
pub fn apply(name: &str, args: &[Value]) -> Result<Value, DslError> {
    if name == "SetOf" {
        let mut out = vec![];
        if let [x @ (Value::Set(_) | Value::List(_) | Value::Tuple(_))] = args {
            extend(&mut out, elements(x)?)?
        } else {
            extend(&mut out, args)?
        }
        return Ok(Value::Set(out));
    }
    let [Value::Set(items), rest @ ..] = args else {
        return Err(bad());
    };
    if name == ".list" {
        return Ok(Value::Set(items.clone()));
    }
    if name == ".subsets" {
        if items.len() > 10
            || items.iter().any(|v| {
                matches!(v, Value::List(_) | Value::Set(_) | Value::Tuple(_))
                    || v.size_bits() > 1024
            })
        {
            return Err(DslError::Runtime(
                "Use at most ten small values for a power set.".into(),
            ));
        }
        let sets = (0..(1u32 << items.len()))
            .map(|mask| {
                Value::Set(
                    items
                        .iter()
                        .enumerate()
                        .filter(|(i, _)| mask & (1 << i) != 0)
                        .map(|(_, x)| x.clone())
                        .collect(),
                )
            })
            .collect();
        return Ok(Value::Set(sets));
    }
    let [v] = rest else { return Err(bad()) };
    if name == ".has" {
        return Ok(Value::Bool(contains(items, v)?));
    }
    if items.len() > 512 {
        return Err(bad());
    }
    let other = elements(v)?;
    if name == ".union" {
        let mut out = items.clone();
        extend(&mut out, other)?;
        return Ok(Value::Set(out));
    }
    let mut out = vec![];
    for x in items {
        if contains(other, x)? == (name == ".intersect") {
            out.push(x.clone())
        }
    }
    Ok(Value::Set(out))
}

// A closed set of predicates covers common worksheet filters without letting
// a pack execute callbacks. A row [x,y] tests f(x) against y and returns x.
pub fn select(args: &[Value]) -> Result<Value, DslError> {
    use math_engine_core::{approx::compare, Rational as Q};
    let invalid = || {
        DslError::Runtime(
            "Select with a region, a modulus and residue, or a polynomial and comparison.".into(),
        )
    };
    let source = elements(&args[0])?;
    let mut out = Vec::new();
    match &args[1..] {
        [Value::Text(op), Value::Text(expected)] if op == "=" || op == "!=" => {
            for x in source {
                let Value::Text(actual) = x else {
                    return Err(invalid());
                };
                if (actual == expected) == (op == "=") {
                    out.push(x.clone())
                }
            }
        }
        [Value::Region(region)] => {
            for x in source {
                if region.contains(x)? {
                    out.push(x.clone())
                }
            }
        }
        [Value::Interval(iv)] => {
            let region = math_engine_core::Region::from_interval(iv, 'x');
            for x in source {
                if region.contains(x)? {
                    out.push(x.clone())
                }
            }
        }
        [Value::Text(mode), Value::Rational(m), Value::Rational(r)] if mode == "mod" => {
            if !m.is_integer() || !r.is_integer() || m <= &Q::zero() || r < &Q::zero() || r >= m {
                return Err(invalid());
            }
            for x in source {
                if x.as_rational().ok_or_else(invalid)?.mod_int(m)? == *r {
                    out.push(x.clone())
                }
            }
        }
        [f @ Value::Poly(p), Value::Text(sign), rest @ ..] => {
            if !matches!(
                sign.as_str(),
                "<" | "<=" | "≤" | "=" | "!=" | "≠" | ">=" | "≥" | ">"
            ) || rest.iter().any(|x| !x.is_real_number())
                || p.degree().unwrap_or(0) > 32
                || p.coeffs.iter().any(|q| q.bits() > 256)
            {
                return Err(invalid());
            }
            for v in source {
                let (x, y) = match rest {
                    [rhs] => (v, rhs),
                    [] => match elements(v)? {
                        [x, y] => (x, y),
                        _ => return Err(invalid()),
                    },
                    _ => return Err(invalid()),
                };
                if !x.is_real_number() || !y.is_real_number() || x.size_bits() > 512 {
                    return Err(invalid());
                }
                let order = compare(&crate::analysis::at(f, x)?, y)?;
                let keep = match sign.as_str() {
                    "<" => order.is_lt(),
                    "<=" | "≤" => order.is_le(),
                    "=" => order.is_eq(),
                    "!=" | "≠" => !order.is_eq(),
                    ">=" | "≥" => order.is_ge(),
                    _ => order.is_gt(),
                };
                if keep {
                    out.push(x.clone())
                }
            }
        }
        _ => return Err(invalid()),
    }
    Ok(Value::List(out))
}
