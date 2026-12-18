//! Statically named operations. A method cannot reach outside its receiver's type.
use math_engine_core::{Comparison, Factored, MathError, Sparse, Value};

pub(crate) fn arity(name: &str) -> Option<(usize, Option<usize>)> {
    let n = match name {
        "Network" | "Schedule" | "Election" | "building" | "folds" | "voronoi" => 1,
        "solve" => return Some((1, Some(4))),
        "select" => return Some((2, Some(4))),
        "Fraction" => return Some((1, Some(2))),
        "divisors" => return Some((1, Some(2))),
        "rounded" => return Some((1, Some(3))),
        "Complex.polar" => 2,
        "Complex.root" => 1,
        "significant" => return Some((2, Some(3))),
        "weekday" => return Some((1, Some(2))),
        "Tree" | "pairing" | "scientific" | ".paths" => 1,
        ".out" | ".in" => 2,
        ".chance" => return Some((2, None)),
        "Machine" => return Some((1, None)),
        "Time" => return Some((1, Some(3))),
        ".add" | ".sub" => return Some((2, Some(3))),
        "packed" => return Some((2, Some(3))),
        "apportion" | "power" => 3,
        "bricks" => 1,
        "record" => return Some((0, None)),
        "study" | "sampling" => return Some((1, Some(2))),
        "SetOf" => return Some((0, None)),
        ".subsets" => 1,
        ".has" | ".union" | ".intersect" | ".minus" => 2,
        "nthTerm" => return Some((1, Some(2))),
        "asymptotes" | ".vertex" => 1,
        "rational" | "holes" => 2,
        ".entry" => 3,
        ".rank" | ".solutionType" | ".det" | ".transpose" => 1,
        ".mul" => 2,
        ".cross" | ".dot" | ".midpoint" | ".distance" | ".slope" => 2,
        ".until" => 2,
        "Pattern" | "number" | "roman" => 1,
        "ordinal" | "words" => return Some((1, Some(2))),
        "zeros" | "zero" | "integral" | "maximum" | "minimum" => 3,
        "derivative" | ".derivative" => return Some((1, Some(2))),
        "limit" => return Some((2, Some(4))),
        ".integral" => return Some((1, Some(4))),
        "Every" => return Some((2, Some(3))),
        ".where" => 3,
        "Sum" | "Product" => return Some((1, None)),
        "Difference" | "Quotient" | "Power" => 2,
        "primePowers" | "expanded" | ".places" | ".repeated" => 1,
        "area" => return Some((1, None)),
        "pow" | ".eq" | ".lt" | ".le" | ".gt" | ".ge" | ".mod" | ".coef" | ".multiplicity"
        | ".of" | ".meets" => 2,
        ".solvedFor" => return Some((2, Some(3))),
        ".except" => return Some((2, None)),
        ".floor" | ".ceil" | ".abs" | ".conj" | ".arg" | ".re" | ".im" | ".sign" | ".isWhole"
        | ".turningPoints" | ".maxima" | ".minima" | ".inflections" | ".top" | ".bottom" => 1,
        ".within" => return Some((3, Some(4))),
        "asin.all" | "acos.all" | "atan.all" | ".inDegrees" | "degrees" | "inDegrees"
        | "Groups" => 1,
        ".letter" => 2,
        "Piecewise" => return Some((1, Some(9))),
        "AnyOrder" | "Ordered" => return Some((1, None)),
        "sigma" | "Integral" | "Sigma" => 4,
        ".antiderivative" => return Some((1, Some(2))),
        "normal" => return Some((0, Some(2))),
        "tDist" | "chiSquare" => 1,
        "binomial" | "fDist" | ".exactly" | ".atMost" | ".atLeast" | ".below" | ".above"
        | ".beyond" | ".cutoff" => 2,
        ".between" | ".outside" => 3,
        ".variance" | ".sd" => return Some((1, Some(2))),
        "Data" => return Some((1, None)),
        "greatest" | "least" => return Some((1, Some(3))),
        "Relation" | "corners" | ".function" | ".oneToOne" | ".inputs" | ".domain" | ".range"
        | ".sorted" | ".sum" | ".mean" | ".median" | ".min" | ".max" | ".mode" | ".mad"
        | ".count" => 1,
        ".q1" | ".q3" | ".iqr" | ".five" | ".whiskers" | ".outliers" | ".outputs" => {
            return Some((1, Some(2)))
        }
        ".frequency" | ".relativeFrequency" | ".line" | ".r" | ".at" => 2,
        ".standard" | ".vertexForm" | ".anyForm" => 1,
        ".dividedBy" => 2,
        ".factored" => return Some((1, Some(2))),
        "Equation" | "Line" => 2,
        "Inequality" => return Some((2, Some(3))),
        ".equation" => return Some((1, Some(2))),
        "Shape" => 1,
        "always" | "divides" => return Some((2, Some(4))),
        "claim" => return Some((3, Some(5))),
        "claim_divisors" => return Some((3, Some(4))),
        ".is" => return Some((2, Some(3))),
        "Logic" | ".tex" | ".table" | ".converse" | ".inverse" | ".contrapositive" | ".letters"
        | ".not" | ".always" => 1,
        ".equivalent" | ".matches" | ".implies" | ".and" | ".or" | ".xor" | ".nand" | ".nor"
        | ".iff" | "follows" => 2,
        "inference" => return Some((2, Some(3))),
        "coin" | "sides" | "solid" => 1,
        "polygon" => return Some((1, Some(2))),
        "cut" => return Some((1, Some(3))),
        "Mixed" => 3,
        "divide" | "nearest" => 2,
        "Ratio" => return Some((1, None)),
        "Amount" => return Some((2, None)),
        ".mixed" | ".improper" | ".simplest" | ".decimal" | ".list" => 1,
        ".as" => return Some((2, None)),
        ".over" | ".times" | ".share" | ".to" | ".cmp" => 2,
        "image" => return Some((2, None)),
        ".vertices" | ".odd" | ".total" | ".connected" | ".tree" | ".colors" | ".length"
        | ".critical" | ".majority" | ".plurality" | ".borda" | ".runoff" | ".pairwise"
        | ".condorcet" => 1,
        ".degree" | ".value" | ".name" | ".words" => return Some((1, Some(2))),
        ".quotient" | ".remainder" | ".div" | ".pow" => 2,
        ".leading" | ".constant" | ".termCount" | ".roots" | ".complexRoots" | ".neg" => 1,
        ".placed" | ".job" | ".start" | ".finish" | ".late" | ".slack" | ".first" | ".named" => 2,
        ".points" => return Some((2, Some(3))),
        ".prefer" | ".shortest" => 3,
        _ => return None,
    };
    Some((n, Some(n)))
}

pub(crate) fn error(why: &str) -> MathError {
    MathError::DomainError(why.into())
}
pub(crate) fn number(n: i64) -> Value {
    Value::Rational(math_engine_core::Rational::from_i64(n))
}
pub(crate) fn text(v: &Value) -> Result<&str, MathError> {
    match v {
        Value::Text(s) => Ok(s),
        _ => Err(error("Expected a text argument.")),
    }
}
pub(crate) fn language(v: Option<&Value>) -> Result<&str, MathError> {
    match v.map(text).transpose()?.unwrap_or("en") {
        s @ ("en" | "es") => Ok(s),
        _ => Err(error("Use en or es.")),
    }
}
pub(crate) fn list(value: &Value) -> Result<&[Value], MathError> {
    match value {
        Value::List(v) | Value::Tuple(v) => Ok(v),
        _ => Err(MathError::TypeError(format!(
            "Expected a list, received {}.",
            value.type_name()
        ))),
    }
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
        "Relation" => crate::data::relation(&vals[0], "", &[]),
        "corners" => crate::data::corners(list(&vals[0])?),
        "greatest" | "least" => crate::data::pick(name, &vals),
        "Line" => match &vals[..] {
            [Value::Point(pt), other] => {
                let slope = match other {
                    Value::Point(q) if pt == q => {
                        return Err(error("Two distinct points determine a line."))
                    }
                    Value::Point(q) if pt.x == q.x => {
                        return Ok(Value::Comparison(Comparison::new(
                            Sparse::variable('x'),
                            "=",
                            Sparse::constant(pt.x.clone()),
                        )?))
                    }
                    Value::Point(q) => pt.slope(q)?,
                    Value::Rational(m) => m.clone(),
                    _ => return Err(error("Line takes a point, then another point or a slope.")),
                };
                line(slope.clone(), pt.y.clone() - slope * pt.x.clone())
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
