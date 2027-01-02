//! Construct and use typed answers. No evaluation of student-supplied code.
use crate::classroom::list;
use crate::{analysis, DslError};
use math_engine_core::{Periodic, Region, Structured, Value};
use crate::helpers::bad;
type Result<T> = std::result::Result<T, DslError>;
fn simple(items: &[Value]) -> Result<Vec<Value>> {
    if items.len() > 512 {
        return Err(bad("Use at most 512 values."));
    }
    items
        .iter()
        .map(|x| match x {
            Value::List(_)
            | Value::Set(_)
            | Value::Tuple(_)
            | Value::Record(_)
            | Value::Model { .. }
            | Value::Structured(_) => Err(bad("Give individual answers.")),
            Value::Text(s) => Ok(math_engine_core::Rational::parse(s)
                .map(Value::Rational)
                .unwrap_or_else(|_| x.clone())),
            _ => Ok(x.clone()),
        })
        .collect()
}

pub fn groups(v: &Value) -> Result<Value> {
    let mut groups = Vec::new();
    if let Value::Record(map) = v {
        for (name, vs) in map {
            if name.is_empty() || name.contains([';', ':', '=']) || name.len() > 100 {
                return Err(bad("Give each group a short label."));
            }
            groups.push((Some(name.clone()), simple(list(vs)?)?))
        }
    } else {
        for vs in list(v)? {
            groups.push((None, simple(list(vs)?)?))
        }
    }
    if !(1..=64).contains(&groups.len()) {
        return Err(bad("Use 1 to 64 groups."));
    }
    let sizes: Vec<u128> = groups.iter().map(|(_, items)| items.len() as u128).collect();
    let total: u128 = sizes.iter().copied().sum();
    math_engine_core::certified!(
        math_engine_core::school::numeration::check_count_sum(&sizes, total),
        "Groups count total failed proved check"
    );
    Ok(Structured::Groups { groups }.value())
}

pub fn sequence(name: &str, vs: &[Value]) -> Result<Value> {
    let items = simple(match vs {
        [Value::List(items) | Value::Tuple(items) | Value::Set(items)] => items.as_slice(),
        other => other,
    })?;
    let ordered = name == "Ordered";
    if items.len() < if ordered { 1 } else { 2 } {
        return Err(bad("Give the answers to put in order."));
    }
    Ok(Structured::Sequence { ordered, items }.value())
}

pub fn primitive(f: &Value, name: Option<&Value>) -> Result<Value> {
    let mut variable = name.map(analysis::named).transpose()?;
    let whole = if let Some(var) = variable {
        analysis::primitive(f, var).map_err(|why| analysis::past(f, why))?
    } else {
        analysis::anti(f)?
    };
    if variable.is_none() {
        variable = analysis::variable(&whole)?
    }
    let used = crate::formulas::variables(&whole)?;
    let constant = ['C', 'K', 'c', 'k']
        .into_iter()
        .find(|c| !used.contains(c))
        .ok_or_else(|| bad("Rename a parameter to leave room for the integration constant."))?;
    Ok(Structured::Primitive {
        whole,
        constant,
        variable,
    }
    .value())
}
pub fn piecewise(args: &[Value]) -> Result<Value> {
    let (name, items) = match args {
        [Value::Text(s), rest @ ..] => {
            let compact = s.split_whitespace().collect::<String>();
            if !matches!(compact.as_bytes(),[a] if a.is_ascii_alphabetic())
                && !matches!(compact.as_bytes(),[a,b'(',x,b')'] if a.is_ascii_alphabetic() && x.is_ascii_alphabetic())
            {
                return Err(bad("Give the function a name such as f(x)."));
            }
            (compact, rest)
        }
        _ => (String::new(), args),
    };
    const PIECES: &str = "Piecewise takes its pieces, each a rule and where it holds: \
        Piecewise([P(\"x\") + 1, P(\"x\").where(\"<\", 2)], [5, P(\"x\").where(\">=\", 2)])";
    let items = match items {
        [Value::List(v)] if v.iter().all(|piece| matches!(piece, Value::List(_))) => v.as_slice(),
        // One rule and where it holds is one piece, not a list of pieces.
        [Value::List(_)] => {
            return Err(bad(&format!(
                "{PIECES}. This is one piece; a function with one rule is that rule alone."
            )))
        }
        items => items,
    };
    if !(2..=8).contains(&items.len()) {
        return Err(bad(&format!("Give two to eight pieces. {PIECES}.")));
    }
    let mut pairs = vec![];
    let mut letter = name.chars().nth(2);
    for item in items {
        let [rule, where_] = list(item)? else {
            return Err(bad("Each piece needs a rule and its region."));
        };
        let variable = analysis::variable(rule)?;
        let region_letter = match where_ {
            Value::Region(r) => Some(r.variable()),
            _ => None,
        };
        for v in [variable, region_letter].into_iter().flatten() {
            if letter.is_some_and(|l| l != v) {
                return Err(bad("Use the same variable for all pieces."));
            }
            letter = Some(v);
        }
        pairs.push((rule, where_));
    }
    let mut pieces: Vec<(Value, Region)> = vec![];
    for (rule, where_) in pairs {
        let domain = match where_ {
            Value::Interval(iv) => Region::from_interval(iv, letter.unwrap_or('x')),
            Value::Region(r) => r.clone(),
            _ => return Err(bad("Give each piece an interval or solved inequality.")),
        };
        if domain.is_empty() {
            return Err(bad("A piece has an empty domain."));
        }
        for (_, prev) in &pieces {
            if prev.overlaps(&domain)? {
                return Err(bad("Two pieces overlap."));
            }
        }
        pieces.push((rule.clone(), domain));
    }
    Ok(Structured::Pieces { name, pieces }.value())
}
pub fn periodic(name: &str, args: &[Value]) -> Result<Value> {
    let series = match name {
        "Every" => Periodic::every(args)?,
        name => Periodic::inverse(name.trim_end_matches(".all"), &args[0])?,
    };
    Ok(Structured::Periodic { series }.value())
}
pub fn apply(v: &Structured, name: &str, args: &[Value]) -> Result<Value> {
    match v {
        Structured::Notation {
            sigma,
            var,
            whole,
            lo,
            hi,
        } if name == ".value" && args.is_empty() => {
            if *sigma {
                analysis::sigma(
                    whole,
                    &Value::Text(math_engine_core::symbols::show(*var, false)),
                    lo,
                    hi,
                )
            } else {
                analysis::integrate_in(whole, lo, hi, *var)
            }
        }
        Structured::Expression { notation } => crate::notation::method(notation, name, args),
        Structured::Pieces { pieces, .. } if name == ".at" => {
            for (rule, domain) in pieces {
                if domain.contains(&args[0])? {
                    return analysis::at(rule, &args[0]);
                }
            }
            Err(bad("No piece covers this value."))
        }
        Structured::Periodic { series } if name == ".within" => Ok(series.within(args)?),
        Structured::Periodic { series } => Ok(Structured::Periodic {
            series: series.transform(name.trim_start_matches('.'), args)?,
        }
        .value()),
        Structured::ExactVector { parts } => exact_vector_method(parts, name, args),
        Structured::Equation { left, right, branch } if name == ".at" && args.len() == 1 => {
            use std::collections::BTreeMap;
            let map: BTreeMap<String, Value> = match &args[0] {
                Value::Record(m) => m.clone(),
                v => {
                    let lv = match left {
                        Value::Text(s) => math_engine_core::symbols::one(s),
                        Value::Poly(p)
                            if p.coeffs.len() == 2 && p.coeffs[0].is_zero() && p.coeffs[1].is_one() =>
                        {
                            Some(p.var)
                        }
                        _ => None,
                    };
                    let lvars = if matches!(left, Value::Text(_)) {
                        Default::default()
                    } else {
                        crate::formulas::variables(left)?
                    };
                    let rvars = if matches!(right, Value::Text(_)) {
                        Default::default()
                    } else {
                        crate::formulas::variables(right)?
                    };
                    let target = if let Some(lch) = lv {
                        if rvars.len() == 1 && !rvars.contains(&lch) {
                            *rvars.iter().next().unwrap()
                        } else {
                            let mut all = lvars.clone();
                            all.extend(&rvars);
                            if all.len() == 1 {
                                *all.iter().next().unwrap()
                            } else {
                                return Err(bad("Pass record(\"a\", value) to substitute into an equation with multiple variables."));
                            }
                        }
                    } else {
                        let mut all = lvars.clone();
                        all.extend(&rvars);
                        if all.len() == 1 {
                            *all.iter().next().unwrap()
                        } else {
                            return Err(bad("Pass record(\"a\", value) to substitute into an equation with multiple variables."));
                        }
                    };
                    BTreeMap::from([(math_engine_core::symbols::show(target, false), v.clone())])
                }
            };
            let subst_side = |side: &Value| -> Result<Value> {
                if matches!(side, Value::Text(_)) || side.is_real_number() {
                    return Ok(side.clone());
                }
                let vars = crate::formulas::variables(side)?;
                let filtered: BTreeMap<String, Value> = map
                    .iter()
                    .filter(|(k, _)| math_engine_core::symbols::one(k).is_some_and(|c| vars.contains(&c)))
                    .map(|(k, v)| (k.clone(), v.clone()))
                    .collect();
                if filtered.is_empty() {
                    return Ok(side.clone());
                }
                let rec = Value::Record(filtered.clone());
                match side {
                    Value::Fraction(_) => crate::fractions::at(side, &rec)
                        .map_err(|e| crate::limits::undefined_at(side, &rec, e)),
                    Value::Function(f) if f.quotient().is_some() => {
                        if filtered.len() == 1 {
                            let val = filtered.values().next().unwrap();
                            if matches!(val, Value::Poly(_) | Value::Multi(_)) {
                                crate::fractions::at(side, &rec)
                                    .map_err(|e| crate::limits::undefined_at(side, &rec, e))
                            } else {
                                crate::analysis::at(side, val)
                                    .map_err(|e| crate::limits::undefined_at(side, val, e))
                            }
                        } else {
                            crate::analysis::substitute(side, &rec)
                        }
                    }
                    Value::Function(_) => crate::analysis::substitute(side, &rec),
                    Value::Algebraic(_) => crate::coefficients::at(side, &rec),
                    Value::Poly(_) | Value::Multi(_) => {
                        if filtered.values().any(crate::coefficients::exact) {
                            crate::coefficients::at(side, &rec)
                        } else {
                            crate::polynomial::method(".at", &[side.clone(), rec])
                        }
                    }
                    _ => Err(bad("Cannot substitute into this equation side.")),
                }
            };
            let new_left = subst_side(left)?;
            let new_right = subst_side(right)?;
            if !matches!(new_left, Value::Text(_)) && new_left.is_number() && new_right.is_number() {
                Ok(Value::Bool(crate::eval::values_equal(&new_left, &new_right)?))
            } else {
                Ok(math_engine_core::equation::make_with_branch(
                    &new_left,
                    &new_right,
                    branch.clone(),
                )?)
            }
        }
        Structured::Parametric { parts, params } if name == ".at" && args.len() == 1 => {
            let env = match &args[0] {
                Value::Record(map) => Value::Record(map.clone()),
                v if params.len() == 1 => Value::Record(std::collections::BTreeMap::from([(
                    math_engine_core::symbols::show(params[0], false),
                    v.clone(),
                )])),
                _ => {
                    return Err(bad(
                        "Pass a single value for a one-parameter family, or record(...) naming each parameter.",
                    ));
                }
            };
            let mut vals = Vec::with_capacity(parts.len());
            for p in parts {
                let v = match p {
                    Value::Rational(_) => p.clone(),
                    Value::Poly(poly) if params.len() == 1 && !matches!(&args[0], Value::Record(_)) => {
                        analysis::at(p, &args[0])?
                    }
                    Value::Poly(poly) => {
                        let key = math_engine_core::symbols::show(poly.var, false);
                        let Value::Record(ref map) = env else { unreachable!() };
                        if let Some(sub) = map.get(&key) {
                            analysis::at(p, sub)?
                        } else {
                            p.clone()
                        }
                    }
                    _ => analysis::substitute(p, &env)?,
                };
                vals.push(v);
            }
            if vals.len() == 2 && vals.iter().all(|v| matches!(v, Value::Rational(_))) {
                let (Value::Rational(x), Value::Rational(y)) = (&vals[0], &vals[1]) else {
                    unreachable!()
                };
                Ok(Value::Point(math_engine_core::Point::new(x.clone(), y.clone())))
            } else if vals.len() == 2 && vals.iter().all(Value::is_real_number) {
                Ok(Structured::ExactPoint {
                    x: vals.remove(0),
                    y: vals.remove(0),
                }
                .value())
            } else {
                Ok(Value::List(vals))
            }
        }
        Structured::ExactPoint { .. } => Err(bad(&format!(
            "{} is not a method of a point here. A point with a coordinate that is not a fraction, as (1, √2), takes \
             slope, distance and midpoint: Point(1, sqrt(2)).distance(Point(4, 6)), and .x and .y are its coordinates.",
            name.trim_start_matches('.')
        ))),
        _ => Err(bad("Invalid method for this answer.")),
    }
}

fn exact_vector_parts(v: &Value) -> Result<Vec<math_engine_core::Exact>> {
    match v {
        Value::Structured(s) => match s.as_ref() {
            Structured::ExactVector { parts } => parts.iter().map(|x| Ok(math_engine_core::Exact::from_value(x)?)).collect(),
            _ => Err(bad("Use a vector of the same dimension.")),
        },
        Value::Vector(u) => Ok(vec![
            math_engine_core::Exact::rational(u.dx.clone()),
            math_engine_core::Exact::rational(u.dy.clone()),
        ]),
        Value::Coordinates(c) if c.vector => Ok(c
            .parts
            .iter()
            .cloned()
            .map(math_engine_core::Exact::rational)
            .collect()),
        _ => Err(bad("Use a vector of the same dimension.")),
    }
}

fn exact_vector_value(parts: Vec<math_engine_core::Exact>) -> Value {
    let vals: Vec<Value> = parts.into_iter().map(math_engine_core::Exact::into_value).collect();
    if vals.iter().all(|v| matches!(v, Value::Rational(_))) {
        let qs: Vec<math_engine_core::Rational> = vals
            .into_iter()
            .map(|v| match v {
                Value::Rational(q) => q,
                _ => unreachable!(),
            })
            .collect();
        if qs.len() == 2 {
            return Value::Vector(math_engine_core::Vector2::new(qs[0].clone(), qs[1].clone()));
        }
        return Value::Coordinates(math_engine_core::Coordinates {
            parts: qs,
            vector: true,
        });
    }
    Structured::ExactVector { parts: vals }.value()
}

fn exact_vector_method(parts: &[Value], name: &str, args: &[Value]) -> Result<Value> {
    use math_engine_core::Exact;
    let mine: Vec<Exact> = parts
        .iter()
        .map(|x| Ok(Exact::from_value(x)?))
        .collect::<Result<_>>()?;
    match (name, args) {
        (".add" | ".sub", [other]) => {
            let theirs = exact_vector_parts(other)?;
            if mine.len() != theirs.len() {
                return Err(bad("Use vectors of the same dimension."));
            }
            let out = mine
                .iter()
                .zip(&theirs)
                .map(|(a, b)| Ok(if name == ".add" { a.add(b)? } else { a.add(&b.neg())? }))
                .collect::<Result<Vec<_>>>()?;
            Ok(exact_vector_value(out))
        }
        (".times", [scalar]) => {
            let k = Exact::from_value(scalar)?;
            let out = mine
                .iter()
                .map(|a| Ok(a.mul(&k)?))
                .collect::<Result<Vec<_>>>()?;
            Ok(exact_vector_value(out))
        }
        (".dot", [other]) => {
            let theirs = exact_vector_parts(other)?;
            if mine.len() != theirs.len() {
                return Err(bad("Use vectors of the same dimension."));
            }
            let mut total = Exact::rational(math_engine_core::Rational::zero());
            for (a, b) in mine.iter().zip(&theirs) {
                total = total.add(&a.mul(b)?)?;
            }
            Ok(total.into_value())
        }
        (".cross", [other]) => {
            let theirs = exact_vector_parts(other)?;
            if mine.len() != theirs.len() || !(2..=3).contains(&mine.len()) {
                return Err(bad("cross takes two vectors in two or three dimensions."));
            }
            let det = |i: usize, j: usize| -> Result<Exact> {
                Ok(mine[i].mul(&theirs[j])?.add(&mine[j].mul(&theirs[i])?.neg())?)
            };
            if mine.len() == 2 {
                Ok(det(0, 1)?.into_value())
            } else {
                Ok(exact_vector_value(vec![det(1, 2)?, det(2, 0)?, det(0, 1)?]))
            }
        }
        (".length", []) => {
            let mut total = Exact::rational(math_engine_core::Rational::zero());
            for a in &mine {
                total = total.add(&a.mul(a)?)?;
            }
            Ok(total.root(2)?.into_value())
        }
        _ => Err(bad("Invalid method for this answer.")),
    }
}

pub fn region(name: &str, vals: &[Value]) -> Result<Value> {
    let letter = vals
        .iter()
        .find_map(|v| {
            if let Value::Region(r) = v {
                Some(r.variable())
            } else {
                None
            }
        })
        .unwrap_or('x');
    let region = |v: &Value| match v {
        Value::Region(r) => Ok(r.clone()),
        Value::Interval(iv) => Ok(Region::from_interval(iv, letter)),
        _ => Err(bad("Use intervals or inequality solutions.")),
    };
    let mut out = region(&vals[0])?;
    match name {
        ".or" | ".and" => out = out.combine(&region(&vals[1])?, name == ".or")?,
        ".of" => {
            let letter = crate::classroom::text(&vals[1])?.trim();
            let c = math_engine_core::symbols::one(letter).ok_or_else(|| bad("Use a single variable."))?;
            out = out.renamed(c);
        }
        ".has" if vals[1].is_real_number() => return Ok(Value::Bool(out.contains(&vals[1])?)),
        ".except" => {
            let xs = match &vals[1..] {
                [Value::List(items) | Value::Set(items)] => items.as_slice(),
                items => items,
            };
            if xs.len() > 128 {
                return Err(bad("Exclude at most 128 numbers."));
            }
            for x in xs {
                out = out.excluding(x)?
            }
        }
        _ => return Err(bad("Invalid interval operation.")),
    }
    Ok(Value::Region(out))
}
