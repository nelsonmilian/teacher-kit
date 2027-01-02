//! Exact descriptive statistics, relations and linear objectives on feasible vertices.
use crate::classroom::{error, list, number, text};
use math_engine_core::{
    linear_regression, mad, mean, median, quartiles_with_mode, variance, Exact, MathError, Point,
    Rational as Q, TwoWayTable, Value,
};
use num_traits::ToPrimitive;
use std::collections::BTreeMap;
use Value::{Model, Rational as V};

type Result<T> = std::result::Result<T, MathError>;

pub fn rational(v: &Value) -> Result<Q> {
    match v {
        V(q) => Ok(q.clone()),
        Value::Text(s) => Q::parse(s),
        _ => Err(error("Expected a rational number.")),
    }
}
fn values(args: &[Value]) -> Result<Vec<Q>> {
    let values = match args {
        [Value::List(v)] => v.as_slice(),
        [Model { name, args }] if name == "Data" => args.as_slice(),
        vs => vs,
    };
    if values.is_empty() || values.len() > 10_000 {
        return Err(error("Use a nonempty list of up to 10000 values."));
    }
    values.iter().map(rational).collect()
}
fn nums(xs: impl IntoIterator<Item = Q>) -> Value {
    Value::List(xs.into_iter().map(V).collect())
}
fn sum(xs: &[Q]) -> Q {
    xs.iter().cloned().fold(Q::zero(), |a, b| a + b)
}

pub fn data(method: &str, source: &[Value], args: &[Value]) -> Result<Value> {
    let xs = values(source)?;
    let n = xs.len();
    let mut sorted = xs.clone();
    sorted.sort();
    let (low, high) = (sorted[0].clone(), sorted[n - 1].clone());
    Ok(match (method, args) {
        ("", []) => Model {
            name: "Data".into(),
            args: xs.into_iter().map(V).collect(),
        },
        ("list", []) => nums(xs),
        ("sorted", []) => nums(sorted),
        ("count", []) => number(n as i64),
        ("min", []) => V(low),
        ("max", []) => V(high),
        ("range", []) => V(high - low),
        ("sum", []) => V(sum(&xs)),
        ("mean", []) => V(mean(&xs)?),
        ("median", []) => V(median(&sorted)?),
        // Each value is matched by the proved equivalence check.
        ("frequency", [v]) => {
            let q = rational(v)?;
            number(xs.iter().filter(|&x| x.checked_equiv(&q)).count() as i64)
        }
        ("relativeFrequency", [v]) => {
            let q = rational(v)?;
            let count = xs.iter().filter(|&x| x.checked_equiv(&q)).count() as u64;
            V(math_engine_core::relative_freq(count, n as u64)?)
        }
        ("mode", []) => {
            let mut counts = BTreeMap::new();
            for x in xs {
                *counts.entry(x).or_insert(0usize) += 1;
            }
            let most = counts.values().copied().max().unwrap_or(0);
            if counts.len() > 1 && counts.values().all(|&k| k == most) {
                Value::List(vec![])
            } else {
                nums(
                    counts
                        .into_iter()
                        .filter_map(|(x, c)| (c == most).then_some(x)),
                )
            }
        }
        ("mad", []) => V(mad(&xs)?),
        ("q1" | "q3" | "iqr" | "five" | "outliers" | "whiskers", [])
        | ("q1" | "q3" | "iqr" | "five" | "outliers" | "whiskers", [_]) => {
            let inclusive = match args.first().map(text).transpose()? {
                None => crate::quartiles_inclusive(),
                Some("exclusive") => false,
                Some("inclusive") => true,
                _ => return Err(error("Quartiles use inclusive or exclusive halves.")),
            };
            if n < 2 {
                return Err(error("Quartiles need two values or more."));
            }
            let (a, med, b, iqr) = quartiles_with_mode(&xs, inclusive)?;
            match method {
                "q1" => V(a),
                "q3" => V(b),
                "iqr" => V(iqr),
                "five" => nums([low, a, med, b, high]),
                _ => {
                    let radius = iqr * Q::from_ratio(3, 2)?;
                    let (l, r) = (a - radius.clone(), b + radius);
                    let inside = |x: &Q| x >= &l && x <= &r;
                    if method == "outliers" {
                        nums(sorted.into_iter().filter(|x| !inside(x)))
                    } else {
                        let mid = sorted.into_iter().filter(inside).collect::<Vec<_>>();
                        if mid.is_empty() {
                            return Err(error("No data within the fences."));
                        }
                        nums([mid[0].clone(), mid[mid.len() - 1].clone()])
                    }
                }
            }
        }
        ("variance" | "sd", []) => {
            return Err(error(&format!(
                ".{method}() takes which one is meant: \"sample\" divides by one less than the count, and \
                 \"population\" by the count, as Data([2, 4, 6]).{method}(\"sample\")."
            )))
        }
        ("variance" | "sd", [kind]) => {
            let sample = match text(kind)? {
                "sample" => true,
                "population" => false,
                _ => {
                    return Err(error(&format!(
                        "Specify sample or population: \"sample\" divides by one less than the count, and \
                         \"population\" by the count, as Data([2, 4, 6]).{method}(\"sample\")."
                    )))
                }
            };
            let v = variance(&xs, sample)?;
            if method == "variance" {
                V(v)
            } else {
                Exact::nth_root(&v, 2)?
            }
        }
        ("line" | "r", [_]) => {
            let ys = values(args)?;
            let (m, b) = linear_regression(&xs, &ys)?;
            if method == "line" {
                Model {
                    name: "Regression".into(),
                    args: vec![V(m), V(b)],
                }
            } else {
                // r = slope * sd(x)/sd(y), with the sign of the slope.
                let ratio = variance(&xs, false)?.checked_div(&variance(&ys, false)?)?;
                Exact::rational(ratio).root(2)?.scale(&m)?.into_value()
            }
        }
        _ => return Err(error("Unknown data method or wrong number of arguments.")),
    })
}

fn nonneg_u128(v: &Value) -> Result<u128> {
    let q = rational(v)?;
    if !q.is_integer() || q.is_negative() {
        return Err(error("Expected a non-negative whole number count."));
    }
    q.numer()
        .to_u128()
        .ok_or_else(|| error("Count exceeds supported integer range."))
}

fn index_usize(v: &Value) -> Result<usize> {
    let q = rational(v)?;
    if !q.is_integer() || q.is_negative() {
        return Err(error("Table index must be a non-negative whole number."));
    }
    q.numer()
        .to_usize()
        .ok_or_else(|| error("Table index out of range."))
}

pub fn two_way(method: &str, source: &[Value], args: &[Value]) -> Result<Value> {
    let raw = match source {
        [v] => v,
        _ => return Err(error("TwoWay expects a 2D list of non-negative counts.")),
    };
    let row_vals = list(raw)?;
    let mut rows = Vec::with_capacity(row_vals.len());
    for row_v in row_vals {
        let cells = list(row_v)?;
        let mut row = Vec::with_capacity(cells.len());
        for cell in cells {
            row.push(nonneg_u128(cell)?);
        }
        rows.push(row);
    }
    let table = TwoWayTable::new(rows)?;
    let u128_val = |n: u128| -> Result<Value> {
        Ok(V(Q::new(n.into(), 1.into())?))
    };
    Ok(match (method, args) {
        ("", []) => Model {
            name: "TwoWay".into(),
            args: vec![raw.clone()],
        },
        ("rowTotals", []) => Value::List(
            table
                .row_totals
                .iter()
                .map(|&n| u128_val(n))
                .collect::<Result<Vec<_>>>()?,
        ),
        ("colTotals", []) => Value::List(
            table
                .col_totals
                .iter()
                .map(|&n| u128_val(n))
                .collect::<Result<Vec<_>>>()?,
        ),
        ("total", []) => u128_val(table.grand_total)?,
        ("joint", [r, c]) => V(table.joint(index_usize(r)?, index_usize(c)?)?),
        ("rowCond", [r, c]) => V(table.row_cond(index_usize(r)?, index_usize(c)?)?),
        ("colCond", [r, c]) => V(table.col_cond(index_usize(r)?, index_usize(c)?)?),
        ("rowMarginal", [r]) => V(table.row_marginal(index_usize(r)?)?),
        ("colMarginal", [c]) => V(table.col_marginal(index_usize(c)?)?),
        _ => return Err(error("Unknown TwoWay method or wrong number of arguments.")),
    })
}

pub fn relation(raw: &Value, method: &str, args: &[Value]) -> Result<Value> {
    let rows = list(raw)?;
    if rows.is_empty() || rows.len() > 1024 {
        return Err(error("Use 1 to 1024 input-output pairs."));
    }
    let item = |x: &Value| -> Result<Value> {
        match x {
            V(_) | Value::Bool(_) => Ok(x.clone()),
            Value::Text(s) if !s.trim().is_empty() => Ok(Q::parse(s.trim())
                .map(V)
                .unwrap_or_else(|_| Value::Text(s.trim().into()))),
            _ => Err(error("Each entry must be a number or label.")),
        }
    };
    let selector = args.first().map(item).transpose()?;
    let (mut inputs, mut outputs, mut pairs) = (Vec::new(), Vec::new(), Vec::new());
    for row in rows {
        let [x, y] = list(row)? else {
            return Err(error("Expected a pair."));
        };
        let (x, y) = (item(x)?, item(y)?);
        if !inputs.contains(&x) {
            inputs.push(x.clone())
        }
        if selector.as_ref().is_none_or(|v| v == &x) && !outputs.contains(&y) {
            outputs.push(y.clone())
        }
        if !pairs.contains(&(x.clone(), y.clone())) {
            pairs.push((x, y))
        }
    }
    Ok(match (method, args) {
        ("", []) => Model {
            name: "Relation".into(),
            args: vec![raw.clone()],
        },
        ("inputs", []) => Value::List(inputs),
        ("outputs", [] | [_]) => Value::List(outputs),
        ("domain", []) => Value::Set(inputs),
        ("range", []) => Value::Set(outputs),
        ("function", []) => {
            let is_fn = inputs.len() == pairs.len();
            if pairs
                .iter()
                .all(|(x, y)| matches!((x, y), (V(_), V(_))))
            {
                let xs: Vec<_> = pairs
                    .iter()
                    .map(|(x, _)| match x {
                        V(q) => q.to_ratio(),
                        _ => unreachable!(),
                    })
                    .collect();
                let ys: Vec<_> = pairs
                    .iter()
                    .map(|(_, y)| match y {
                        V(q) => q.to_ratio(),
                        _ => unreachable!(),
                    })
                    .collect();
                math_engine_core::certified!(
                    (math_engine_core::school::series::check_function_table(&xs, &ys)) == (is_fn),
                    "Relation.function() failed proved function-table check",
                );
            }
            Value::Bool(is_fn)
        }
        ("oneToOne", []) => {
            Value::Bool(inputs.len() == pairs.len() && outputs.len() == pairs.len())
        }
        _ => return Err(error("Unknown relation method.")),
    })
}

pub fn corners_with_excluded(rows: &[Value]) -> Result<(Vec<Point>, Vec<Point>)> {
    if !(2..=64).contains(&rows.len()) {
        return Err(error("Use 2 to 64 linear constraints."));
    }
    let lines = rows
        .iter()
        .map(|row| {
            let [a, b, op, c] = list(row)? else {
                return Err(error("A boundary needs [a,b,op,c]."));
            };
            let (cmp, strict) = match text(op)? {
                "<" => (-1, true),
                "<=" | "≤" => (-1, false),
                ">" => (1, true),
                ">=" | "≥" => (1, false),
                "=" => (0, false),
                _ => return Err(error("Unknown relation.")),
            };
            Ok((rational(a)?, rational(b)?, cmp, strict, rational(c)?))
        })
        .collect::<Result<Vec<_>>>()?;
    let mut feasible = std::collections::BTreeSet::new();
    let mut excluded = std::collections::BTreeSet::new();
    for (i, (a, b, _, _, c)) in lines.iter().enumerate() {
        for (d, e, _, _, f) in &lines[i + 1..] {
            // Two boundaries meet where their 2x2 system has one solution: its determinant and its solution are
            // held to the proved checks.
            let system = math_engine_core::Matrix::new(vec![vec![a.clone(), b.clone()], vec![d.clone(), e.clone()]])?;
            if system.det()?.is_zero() {
                continue;
            }
            let at = system.solve_linear(&[c.clone(), f.clone()])?;
            let (x, y) = (at[0].clone(), at[1].clone());
            // Check closure feasibility first, then verify whether every strict boundary holds strictly.
            if lines.iter().all(|(u, v, op, _, w)| {
                let h = (u.clone() * x.clone() + v.clone() * y.clone()).cmp(w);
                h.is_eq() || *op == h as i32
            }) {
                let strictly_feasible = lines.iter().all(|(u, v, op, strict, w)| {
                    let h = (u.clone() * x.clone() + v.clone() * y.clone()).cmp(w);
                    if *strict {
                        *op == h as i32
                    } else {
                        h.is_eq() || *op == h as i32
                    }
                });
                if strictly_feasible {
                    feasible.insert((x, y));
                } else {
                    excluded.insert((x, y));
                }
            }
        }
    }
    if feasible.is_empty() {
        if !excluded.is_empty() {
            return Err(error(
                "All closure corners are excluded by strict inequalities (< or >), so no corner is feasible and no maximum or minimum is attained.",
            ));
        }
        return Err(error(
            "These constraints have no feasible corners (the region is infeasible or has no vertices).",
        ));
    }
    Ok((
        feasible.into_iter().map(|(x, y)| Point::new(x, y)).collect(),
        excluded.into_iter().map(|(x, y)| Point::new(x, y)).collect(),
    ))
}

pub fn corners(rows: &[Value]) -> Result<Value> {
    let (feasible, _) = corners_with_excluded(rows)?;
    Ok(Value::List(feasible.into_iter().map(Value::Point).collect()))
}

pub fn pick_corners(name: &str, feasible: &[Point], excluded: &[Point], rest: &[Value]) -> Result<Value> {
    let Some(weights_val) = rest.first() else {
        return Err(error("Expected numeric values."));
    };
    let [a, b] = list(weights_val)? else {
        return Err(error("Give the two objective weights."));
    };
    let (a, b) = (rational(a)?, rational(b)?);
    let tie = rest.get(1);
    let is_max = name == "greatest";
    let offered: Vec<(Value, Value, bool)> = feasible
        .iter()
        .map(|p| {
            (
                Value::Point(p.clone()),
                V(a.clone() * p.x.clone() + b.clone() * p.y.clone()),
                true,
            )
        })
        .collect();
    let compare = |x: &(Value, Value, bool), y: &(Value, Value, bool)| math_engine_core::approx::compare(&x.1, &y.1);
    let Some(at) = crate::eval::extreme_at(&offered, is_max, compare)? else {
        return Err(error("An empty list has no extrema."));
    };
    let (best_feas_pt, best_feas_score) = (&offered[at].0, &offered[at].1);
    if !excluded.is_empty() {
        let mut best_excl: Option<(Point, Value)> = None;
        for q in excluded {
            let score = V(a.clone() * q.x.clone() + b.clone() * q.y.clone());
            let take = match &best_excl {
                None => true,
                Some((_, cur)) => {
                    let ord = math_engine_core::approx::compare(&score, cur)?;
                    if is_max { ord.is_gt() } else { ord.is_lt() }
                }
            };
            if take {
                best_excl = Some((q.clone(), score));
            }
        }
        if let Some((best_excl_pt, best_excl_score)) = best_excl {
            let ord = math_engine_core::approx::compare(&best_excl_score, best_feas_score)?;
            if (is_max && ord.is_gt()) || (!is_max && ord.is_lt()) {
                let kind = if is_max { "maximum" } else { "minimum" };
                return Err(error(&format!(
                    "{name} has no attained {kind}: the objective reaches {best_excl_score} at excluded boundary vertex {best_excl_pt}, which violates a strict inequality (< or >)."
                )));
            }
            if ord.is_eq() {
                return tie.cloned().ok_or_else(|| {
                    error(&format!(
                        "{name} found a tie: {best_feas_pt} and the boundary toward excluded vertex {best_excl_pt} both come to {best_feas_score}, so neither is the unique {name}. Say what a tie gives: {name}(points, [3, 4], \"Same\")."
                    ))
                });
            }
        }
    }
    let mut tied = None;
    for (i, other) in offered.iter().enumerate() {
        if i != at && other.2 && compare(other, &offered[at])?.is_eq() {
            tied = Some(other.0.clone());
        }
    }
    if let Some(other) = tied {
        return tie.cloned().ok_or_else(|| {
            error(&format!(
                "{name} found a tie: {best_feas_pt} and {other} both come to {best_feas_score}, so neither is the {name}. Say what a tie gives: {name}(points, [3, 4], \"Same\")."
            ))
        });
    }
    Ok(best_feas_pt.clone())
}

pub fn pick(name: &str, args: &[Value]) -> Result<Value> {
    // Each thing offered, with its score and whether another with the same score is a tie.
    let mut offered: Vec<(Value, Value, bool)> = Vec::new();
    let mut offer = |key: Value, score: Value, unique: bool| -> Result<()> {
        offered.push((key, score, unique));
        Ok(())
    };
    let named = matches!(args[0], Value::Record(_));
    let tie = match &args[0] {
        Value::Record(map) => {
            for (key, value) in map {
                offer(Value::Text(key.clone()), value.clone(), true)?;
            }
            args.get(1)
        }
        v => {
            let weights = match args.get(1) {
                Some(v) => {
                    let [a, b] = list(v)? else {
                        return Err(error("Give the two objective weights."));
                    };
                    Some((rational(a)?, rational(b)?))
                }
                None => None,
            };
            let items = match v {
                Value::Set(values) => values.as_slice(),
                _ => list(v)?,
            };
            for v in items {
                if let Some((a, b)) = &weights {
                    let Value::Point(p) = v else {
                        return Err(error("Expected a point."));
                    };
                    offer(
                        v.clone(),
                        V(a.clone() * p.x.clone() + b.clone() * p.y.clone()),
                        true,
                    )?;
                } else if v.is_real_number() {
                    offer(v.clone(), v.clone(), false)?
                } else {
                    return Err(error("Expected numeric values."));
                }
            }
            args.get(2)
        }
    };
    let compare = |a: &(Value, Value, bool), b: &(Value, Value, bool)| math_engine_core::approx::compare(&a.1, &b.1);
    let at = crate::eval::extreme_at(&offered, name == "greatest", compare)?;
    // The last other thing with the best's score, to name in the refusal.
    let mut tied = None;
    if let Some(at) = at {
        for (i, other) in offered.iter().enumerate() {
            if i != at && other.2 && compare(other, &offered[at])?.is_eq() {
                tied = Some(other.0.clone());
            }
        }
    }
    let best = at.map(|at| (offered[at].0.clone(), offered[at].1.clone()));
    if let (Some(other), Some((first, score))) = (tied, &best) {
        return tie.cloned().ok_or_else(|| {
            let how = if named {
                format!(r#"{name}(record("Rosa", 4, "Theo", 4), "Same")"#)
            } else {
                format!(r#"{name}(points, [3, 4], "Same")"#)
            };
            error(&format!(
                "{name} found a tie: {first} and {other} both come to {score}, so neither is the {name}. Say what a \
                 tie gives: {how}."
            ))
        });
    }
    best.map(|(v, _)| v)
        .ok_or_else(|| error("An empty list has no extrema."))
}

pub fn record(args: &[Value]) -> Result<Value> {
    if args.len() % 2 != 0 || args.len() > 128 {
        return Err(error("Give pairs of field names and values."));
    }
    let mut fields = BTreeMap::new();
    for pair in args.chunks_exact(2) {
        let name = text(&pair[0])?;
        if name.is_empty()
            || name.len() > 128
            || fields.insert(name.to_string(), pair[1].clone()).is_some()
        {
            return Err(error("Use distinct, nonempty field names."));
        }
    }
    Ok(Value::Record(fields))
}

pub fn design(name: &str, args: &[Value]) -> Result<Value> {
    let Value::Record(fields) = &args[0] else {
        return Err(error("Describe the study or sample with named features."));
    };
    let kind = |key: &str| matches!(fields.get(key), Some(Value::Bool(true)));
    for (k, v) in fields {
        match (name, k.as_str(), v) {
            ("study", "assigned" | "whole" | "asked", Value::Bool(_))
            | ("sampling", "volunteers" | "easy" | "random" | "every", Value::Bool(_)) => {}
            ("sampling", "groups", Value::Text(s)) if matches!(&s[..], "each" | "whole") => {}
            ("sampling", "every", Value::Rational(q)) if q.is_integer() && q > &Q::zero() => {}
            _ => {
                return Err(error(
                    "Unknown feature or wrong value for the study or sample.",
                ))
            }
        }
    }
    let label = if name == "study" {
        if kind("assigned") {
            ("experiment", "experimento")
        } else if kind("whole") {
            ("census", "censo")
        } else if kind("asked") {
            ("survey", "encuesta")
        } else {
            ("observational study", "estudio observacional")
        }
    } else if kind("volunteers") {
        (
            "voluntary response sample",
            "muestra de respuesta voluntaria",
        )
    } else if kind("easy") {
        ("convenience sample", "muestra por conveniencia")
    } else if kind("every") || matches!(fields.get("every"), Some(Value::Rational(_))) {
        ("systematic sample", "muestra sistemática")
    } else if let Some(Value::Text(group)) = fields.get("groups") {
        if group == "each" {
            ("stratified sample", "muestra estratificada")
        } else {
            ("cluster sample", "muestra por conglomerados")
        }
    } else if kind("random") {
        ("simple random sample", "muestra aleatoria simple")
    } else {
        return Err(error("Describe how the sample was selected."));
    };
    Ok(Value::Text(
        if crate::classroom::language(args.get(1))? == "es" {
            label.1
        } else {
            label.0
        }
        .into(),
    ))
}
