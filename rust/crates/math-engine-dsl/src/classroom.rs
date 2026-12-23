//! Statically named operations. A method cannot reach outside its receiver's type.
use math_engine_core::{Comparison, Factored, MathError, Sparse, Value};

pub(crate) use crate::helpers::error;
pub(crate) fn number(n: i64) -> Value {
    Value::Rational(math_engine_core::Rational::from_i64(n))
}
pub(crate) fn text(v: &Value) -> Result<&str, MathError> {
    crate::helpers::text_of(v).ok_or_else(|| error("Expected a text argument."))
}
pub(crate) fn language(v: Option<&Value>) -> Result<&str, MathError> {
    match v.map(text).transpose()?.unwrap_or("en") {
        s @ ("en" | "es") => Ok(s),
        _ => Err(error("Use en or es.")),
    }
}
/// The items of a list, a tuple or a set.
pub(crate) fn list(value: &Value) -> Result<&[Value], MathError> {
    crate::helpers::items_of(value)
        .ok_or_else(|| MathError::TypeError(format!("Expected a list, received {}.", value.type_name())))
}

pub(crate) fn apply(name: &str, vals: Vec<Value>) -> Result<Value, MathError> {
    if let Some(method) = name.strip_prefix('.') {
        let (target, args) = vals
            .split_first()
            .ok_or_else(|| MathError::TypeError("Missing receiver.".into()))?;
        if let Value::Matrix(m) = target {
            let index = |v: &Value| {
                crate::eval::expect_nonneg_usize(v)
                    .ok()
                    .and_then(|i| i.checked_sub(1))
                    .ok_or_else(|| error("Matrix entries are counted from 1."))
            };
            return Ok(match (method, args) {
                ("entry", [r, c]) => {
                    let i = index(r)?;
                    let j = index(c)?;
                    Value::Rational(
                        m.data
                            .get(i)
                            .and_then(|row| row.get(j))
                            .cloned()
                            .ok_or_else(|| error("Entry outside the matrix."))?,
                    )
                }
                ("rank", []) => number(m.rank()? as i64),
                ("solutionType", []) => Value::Text(m.solution_type()?.into()),
                ("det", []) => Value::Rational(m.det()?),
                ("transpose", []) => Value::Matrix(m.transpose()),
                ("inverse", []) => Value::Matrix(m.inverse()?),
                ("mul", [Value::Matrix(b)]) => Value::Matrix(m.mul(b)?),
                ("mul", [Value::Rational(k)]) => Value::Matrix(m.scale(k)),
                ("add", [Value::Matrix(b)]) => Value::Matrix(m.add(b)?),
                ("sub", [Value::Matrix(b)]) => Value::Matrix(m.sub(b)?),
                _ => return Err(error("Invalid matrix operation.")),
            });
        }
        if matches!(
            target,
            Value::Point(_) | Value::Vector(_) | Value::Coordinates(_)
        ) {
            return math_engine_core::Coordinates::from_value(target)?.apply(method, args);
        }
        if let (Value::Comparison(c), "standard") = (target, method) {
            return Ok(Value::Comparison(c.standard()?));
        }
        if method == "factored" {
            let mode = args.first().map(text).transpose()?;
            let p = math_engine_core::Algebraic::from_value(target)?;
            return Ok(Value::Factored(Factored::complete(
                p.as_polynomial()?,
                mode,
            )?));
        }
        if let Value::Formula(s) = target {
            return math_engine_core::logic::logic(s, method, args);
        }
        if let Value::Written(w) = target {
            return w.apply(method, args);
        }
        if let Value::Model { name, args: source } = target {
            match name.as_str() {
                "Tree" if method == "chance" => return crate::models::chance(source, args),
                "Tree" if method == "paths" => return Ok(Value::List(source.clone())),
                "normal" | "tDist" | "chiSquare" | "fDist" | "binomial" => {
                    return crate::probability::distribution(name, source, method, args)
                }
                "Data" => return crate::data::data(method, source, args),
                "TwoWay" => return crate::data::two_way(method, source, args),
                "Relation" => return crate::data::relation(&source[0], method, args),
                "Regression" if method == "equation" => {
                    let coefficient = |x: &Value| match args.first() {
                        Some(step) => crate::data::rational(&crate::numeric::rounded(&[
                            x.clone(),
                            step.clone(),
                        ])?),
                        None => crate::data::rational(x),
                    };
                    return line(coefficient(&source[0])?, coefficient(&source[1])?);
                }
                "Regression" if method == "at" => {
                    let m = crate::data::rational(&source[0])?;
                    let x = crate::data::rational(&args[0])?;
                    let b = crate::data::rational(&source[1])?;
                    return Ok(Value::Rational(math_engine_core::affine_model(&m, &x, &b)));
                }
                "Pattern" if method == "at" => {
                    return crate::facts::pattern(list(&source[0])?, "at", args.first())
                }
                "Shape" if method == "is" => {
                    return crate::shapes::shape(
                        &source[0],
                        Some((text(&args[0])?, args.get(1).map(text).transpose()?)),
                    )
                }
                // A network's roads have no order of their own: a set of them, as subsets() gives, is a network too.
                "Network" => {
                    let roads = match &source[0] {
                        Value::Set(roads) => roads.as_slice(),
                        other => list(other)?,
                    };
                    return crate::discrete::network(roads, method, args);
                }
                "Schedule" => return crate::discrete::schedule(list(&source[0])?, method, args),
                "Election" => return crate::election::election(list(&source[0])?, method, args),
                _ => {}
            }
        }
        return Err(MathError::TypeError(format!(
            "{} has no method .{method}().",
            target.type_name()
        )));
    }
    match name {
        "normal" | "tDist" | "chiSquare" | "fDist" | "binomial" => Ok(Value::Model {
            name: name.into(),
            args: vals,
        }),
        "packed" | "apportion" | "power" => crate::allocation::allocation(name, &vals),
        "bricks" => crate::pyramid::bricks(&vals[0]),
        "record" => crate::data::record(&vals),
        "study" | "sampling" => crate::data::design(name, &vals),
        "divisors" => crate::numeric::divisors(&vals),
        "rounded" => crate::numeric::rounded(&vals),
        "significant" => crate::numeric::significant(&vals),
        "scientific" => crate::numeric::scientific(&vals[0]),
        "pairing" => crate::models::pairing(&vals[0]),
        "weekday" => crate::models::weekday(&vals),
        "Tree" => crate::models::tree(&vals[0]),
        "Machine" => Ok(Value::Model {
            name: name.into(),
            args: vals,
        }),
        "words" | "ordinal" | "number" | "roman" => crate::vocabulary::vocabulary(name, &vals),
        "Data" => crate::data::data("", &vals, &[]),
        "TwoWay" => crate::data::two_way("", &vals, &[]),
        "Relation" => crate::data::relation(&vals[0], "", &[]),
        "corners" => crate::data::corners(list(&vals[0])?),
        "greatest" | "least" => crate::data::pick(name, &vals),
        // Each point a line is drawn through is on it, by the proved point-on-line check.
        "Line" => match &vals[..] {
            [Value::Point(pt), other] => {
                let through = match other {
                    Value::Point(q) if pt == q => {
                        return Err(error("Two distinct points determine a line."))
                    }
                    Value::Point(q) if pt.x == q.x => {
                        return Ok(Value::Comparison(Comparison::new(
                            Sparse::variable('x'),
                            "=",
                            Sparse::constant(pt.vertical_through(q)?),
                        )?))
                    }
                    Value::Point(q) => pt.line_through(q)?,
                    Value::Rational(m) => pt.line_with_slope(m),
                    _ => return Err(error("Line takes a point, then another point or a slope.")),
                };
                let [b, m] = through.coeffs.as_slice() else {
                    let b = through.coeffs.first().cloned().unwrap_or_else(math_engine_core::Rational::zero);
                    return line(math_engine_core::Rational::zero(), b);
                };
                line(m.clone(), b.clone())
            }
            _ => Err(error("Line starts with a point.")),
        },
        "Equation" => math_engine_core::equation::make(&vals[0], &vals[1]),
        "Inequality" => {
            let op = text(&vals[1])?;
            if op == "=" {
                return Err(error("Use Equation for equality."));
            }
            let (a, b) = match vals.as_slice() {
                [Value::Comparison(c), _] if c.op == "=" => (c.left.clone(), c.right.clone()),
                [a, _, b] => (Sparse::from_value(a)?, Sparse::from_value(b)?),
                _ => return Err(error("Use a left side, sign and right side.")),
            };
            Ok(Value::Comparison(Comparison::new(a, op, b)?))
        }
        "Shape" => {
            crate::shapes::shape(&vals[0], None)?;
            Ok(Value::Model {
                name: name.into(),
                args: vals,
            })
        }
        "always" => crate::shapes::always(&vals),
        "claim" | "claim_divisors" | "divides" => crate::claims::decide(name, &vals),
        "Logic" => math_engine_core::logic::logic(text(&vals[0])?, "", &[]),
        "inference" | "follows" => math_engine_core::logic::infer(
            list(&vals[0])?,
            &vals[1],
            language(vals.get(2))?,
            name == "follows",
        ),
        "coin" | "sides" | "polygon" | "solid" | "cut" => crate::facts::fact(name, &vals),
        "Time" | "Fraction" | "Mixed" | "divide" | "Amount" | "Ratio" => {
            Ok(Value::Written(math_engine_core::Writing::new(name, &vals)?))
        }
        "Pattern" | "Network" | "Schedule" | "Election" => {
            if !(name == "Network" && matches!(vals[0], Value::Set(_))) {
                list(&vals[0])?;
            }
            Ok(Value::Model {
                name: name.into(),
                args: vals,
            })
        }
        "building" | "folds" | "nearest" | "voronoi" | "image" => {
            crate::spatial::spatial(name, &vals)
        }
        _ => Err(MathError::DomainError(format!("unknown function '{name}'"))),
    }
}

fn line(m: math_engine_core::Rational, b: math_engine_core::Rational) -> Result<Value, MathError> {
    Ok(Value::Comparison(Comparison::new(
        Sparse::variable('y'),
        "=",
        Sparse::variable('x').scale(&m)?.add(&Sparse::constant(b))?,
    )?))
}
