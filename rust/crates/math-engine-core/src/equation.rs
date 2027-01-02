//! Equations whose sides include a rational function, a named quantity or
//! an exact nonrational value. Keep labels separate from free variables.
use crate::{symbols, Comparison, Fraction, MathError, Poly, Sparse, Structured, Value};
type Result<T> = std::result::Result<T, MathError>;
fn bad(s: &str) -> MathError {
    MathError::DomainError(s.into())
}

pub fn parse_label(s: &str) -> Option<String> {
    label(s)
}

fn label(s: &str) -> Option<String> {
    if s.len() > 128 {
        return None;
    }
    let t = s
        .split_whitespace()
        .collect::<String>()
        .replace('′', "'")
        .replace('″', "''")
        .replace("\\dfrac", "\\frac")
        .replace("\\tfrac", "\\frac")
        .replace("^-1(", "^{-1}(");
    if t == "ŷ" || t == "\\hat{y}" {
        return Some("\\hat{y}".into());
    }
    if let Some((a, b)) = t
        .strip_prefix("\\frac{d")
        .and_then(|s| s.strip_suffix('}'))
        .and_then(|s| s.split_once("}{d"))
        .or_else(|| t.strip_prefix('d').and_then(|s| s.split_once("/d")))
    {
        let (a, b) = (symbols::one(a)?, symbols::one(b)?);
        return Some(format!(
            "\\frac{{d{}}}{{d{}}}",
            symbols::show(a, true),
            symbols::show(b, true)
        ));
    }
    let (head, arg) = if let Some((f, x)) = t.strip_suffix(')').and_then(|s| s.split_once('(')) {
        (f, format!("({})", symbols::show(symbols::one(x)?, true)))
    } else {
        (t.as_str(), String::new())
    };
    let suffix = ["^{-1}", "'''", "''", "'"]
        .into_iter()
        .find(|s| head.ends_with(s))
        .unwrap_or("");
    if arg.is_empty() && (suffix.is_empty() || suffix == "^{-1}") {
        return None;
    }
    let name = symbols::one(&head[..head.len() - suffix.len()])?;
    Some(format!("{}{suffix}{arg}", symbols::show(name, true)))
}
fn side(v: &Value, left: bool) -> Result<Value> {
    match v {
        Value::Text(s) => {
            if let Some(c) = symbols::one(s) {
                return Ok(Value::Poly(Poly::variable(c)));
            }
            if left {
                if let Some(name) = label(s) {
                    return Ok(Value::Text(name));
                }
            }
            Err(bad(
                "Use a letter, a function name or a computed expression in Equation.",
            ))
        }
        Value::Poly(_)
        | Value::Multi(_)
        | Value::Fraction(_)
        | Value::Algebraic(_)
        | Value::Factored(_)
        | Value::Function(_) => Ok(v.clone()),
        // A side written as a model writes it, Product(7, "n") for 7 × n, or a vertex form, is kept as it is written.
        Value::Structured(item)
            if matches!(
                item.as_ref(),
                Structured::Expression { .. } | Structured::Vertex { .. }
            ) =>
        {
            Ok(v.clone())
        }
        x if x.is_number() => Ok(v.clone()),
        _ => Err(bad("Use a mathematical quantity on each side of Equation.")),
    }
}
pub fn make(left: &Value, right: &Value) -> Result<Value> {
    let left = side(left, true)?;
    let right = side(right, false)?;
    if !matches!(left, Value::Text(_)) && left.is_number() && right.is_number() {
        return Err(bad("Use a variable in an equation."));
    }
    if !matches!(left, Value::Text(_)) {
        if let (Ok(a), Ok(b)) = (Sparse::from_value(&left), Sparse::from_value(&right)) {
            return Ok(Value::Comparison(Comparison::new(a, "=", b)?));
        }
    }
    Ok(Structured::Equation { left, right, branch: None }.value())
}
pub fn make_with_branch(left: &Value, right: &Value, branch: Option<String>) -> Result<Value> {
    if branch.is_none() {
        return make(left, right);
    }
    let left = side(left, true)?;
    let right = side(right, false)?;
    if !matches!(left, Value::Text(_)) && left.is_number() && right.is_number() {
        return Err(bad("Use a variable in an equation."));
    }
    Ok(Structured::Equation { left, right, branch }.value())
}
pub(crate) fn matches(left: &Value, right: &Value, raw: &str) -> bool {
    let Some((a, b)) = raw.split_once('=') else {
        return false;
    };
    if b.contains('=') {
        return false;
    }
    let both = |a: &str, b: &str| {
        let same = match left {
            Value::Text(s) => label(a).as_ref() == Some(s),
            _ => left.matches_answer(a.trim(), None, None).unwrap_or(false),
        };
        same && right.matches_answer(b.trim(), None, None).unwrap_or(false)
    };
    let preserve_form = matches!(right, Value::Factored(_))
        || matches!(right, Value::Structured(item) if matches!(item.as_ref(), Structured::Vertex { .. }));
    // The same equation with its sides the other way round, 6 sin θ = r for r = 6 sin θ. A name such as f(x) stays
    // on the left. Do not bypass vertex/factored form via cleared().
    both(a, b)
        || (!matches!(left, Value::Text(_)) && both(b, a))
        || (!preserve_form && (same_model(left, right, a, b) || cleared(left, right, a, b)))
}
/// An equation with a letter below a line, x/y = 3 for 1/y = 3/x, is this one once each line is cleared.
fn cleared(left: &Value, right: &Value, a: &str, b: &str) -> bool {
    let gap = || Fraction::from_value(left)?.combine("-", Fraction::from_value(right)?);
    !matches!(left, Value::Text(_)) && gap().is_ok_and(|gap| crate::expression::same_cleared(&gap, a, b))
}
/// An equation with a side written as a model writes it, 7 × n = 56, is the same one stated another way when it says
/// the same of its one letter, however it is arranged: 56 ÷ n = 7 and n × 7 = 56, but not 7 + n = 56.
fn same_model(left: &Value, right: &Value, a: &str, b: &str) -> bool {
    let written = |v: &Value| match v {
        Value::Structured(item) => match item.as_ref() {
            Structured::Expression { notation } => Some((notation.text.clone(), true)),
            _ => None,
        },
        Value::Rational(q) => Some((q.to_string(), false)),
        _ => None,
    };
    let (Some((l, one)), Some((r, two))) = (written(left), written(right)) else { return false };
    let letters = l.chars().chain(r.chars()).filter(|c| c.is_alphabetic()).collect::<std::collections::BTreeSet<_>>();
    let [letter] = letters.into_iter().collect::<Vec<_>>()[..] else { return false };
    let gap = |l: &str, r: &str| crate::expression::equation_gap(l, r, letter).filter(|p| p.degree().is_some());
    let (Some(mine), Some(stated)) = ((one || two).then(|| gap(&l, &r)).flatten(), gap(a.trim(), b.trim())) else {
        return false;
    };
    let (Some(x), Some(y)) = (mine.leading(), stated.leading()) else { return false };
    x.checked_div(y).is_ok_and(|k| stated.scale(&k) == mine)
}
/// The formula helper takes a principal root. The equation solver and
/// polynomial root APIs keep all real solutions, including both signs.
pub fn principal(value: Value, degree: usize) -> Result<Value> {
    if degree == 1 {
        return Ok(value);
    }
    if !(2..=60).contains(&degree) {
        return Err(bad("Use a root index from 2 to 60."));
    }
    if value.is_real_number() {
        return Ok(crate::Exact::from_value(&value)?
            .root(degree as u32)?
            .into_value());
    }
    if let Value::Fraction(ref f) = value {
        if f.top.term_count() == 0 {
            return Ok(value);
        }
    }
    if let Value::Algebraic(mut alg) = value.clone() {
        if alg.top.degree() == 0 && alg.bottom.degree() == 0 {
            let ratio = if alg.top.is_zero() {
                crate::Exact::rational(crate::Rational::zero())
            } else {
                alg.top.leading().div(&alg.bottom.leading())?
            };
            let rooted = ratio.root(degree as u32)?;
            alg.top = crate::Terms::number(rooted);
            alg.bottom = crate::Terms::number(crate::Exact::rational(crate::Rational::one()));
            return Ok(Value::Algebraic(alg));
        }
    }
    let f = if degree == 2 {
        crate::Function::new("sqrt", vec![value])?
    } else {
        let p = Value::Rational(crate::Rational::from_ratio(1, degree as i64)?);
        crate::Function::new("^", vec![value, p])?
    };
    Ok(Value::Function(f))
}
pub fn principal_branch_note(lhs_name: &str, rhs: &Value, degree: usize, var: char) -> Option<String> {
    if degree < 2 || degree % 2 != 0 || crate::assume::positive(var) {
        return None;
    }
    match rhs {
        Value::Rational(q) if q.is_zero() => return None,
        Value::Fraction(f) if f.top.term_count() == 0 => return None,
        Value::Algebraic(a) if a.top.is_zero() => return None,
        v if v.is_real_number() && crate::Exact::from_value(v).ok().is_some_and(|e| e.is_zero()) => {
            return None;
        }
        _ => {}
    }
    if rhs.is_real_number() {
        let ex = crate::Exact::from_value(rhs).ok()?;
        let neg = ex.neg().into_value();
        return Some(format!(
            "principal branch only; other real branch: {lhs_name} = {neg} (use solve(...) for all real solutions)"
        ));
    }
    if let Value::Fraction(f) = rhs {
        if f.top.degree() == 0 && f.bottom.degree() == 0 {
            let q = f.top.coefficient("").checked_div(&f.bottom.coefficient("")).ok()?;
            let neg = -q;
            return Some(format!(
                "principal branch only; other real branch: {lhs_name} = {neg} (use solve(...) for all real solutions)"
            ));
        }
    }
    if let Value::Algebraic(a) = rhs {
        if a.top.degree() == 0 && a.bottom.degree() == 0 {
            let ex = a.top.leading().div(&a.bottom.leading()).ok()?;
            let neg = ex.neg().into_value();
            return Some(format!(
                "principal branch only; other real branch: {lhs_name} = {neg} (use solve(...) for all real solutions)"
            ));
        }
    }
    Some(format!(
        "principal (nonnegative) branch only; negative real branch {lhs_name} = -{rhs} also satisfies the equation (use solve(...) for all real solutions)"
    ))
}
fn rearranged(f: &crate::Algebraic, c: char) -> Result<(Value, usize)> {
    let (degree, power) = f.isolate_power(c)?;
    Ok((principal(power.into_value(), degree)?, degree))
}
pub fn isolate(eq: &Value, name: &str, called: Option<&str>) -> Result<Value> {
    let c = symbols::one(name).ok_or_else(|| bad("Solve for a single letter."))?;
    let lhs_name = called.unwrap_or(name);
    let difference = match eq {
        Value::Comparison(e) => {
            if called.is_none() {
                if let Ok(solved) = e.solved_for(name) {
                    return Ok(Value::Comparison(solved));
                }
            }
            if e.op != "=" {
                return Err(bad("An inequality needs a coefficient of known sign."));
            }
            Fraction::polynomial(e.left.add(&e.right.neg())?)
        }
        Value::Structured(item) => {
            let Structured::Equation { left, right, .. } = item.as_ref() else {
                return Err(bad("Use an equation."));
            };
            if matches!(left, Value::Text(_)) {
                return Err(bad("Use a free letter on the left."));
            }
            if [left, right].iter().any(|x| {
                matches!(x, Value::Algebraic(_))
                    || x.is_real_number() && !matches!(x, Value::Rational(_))
            }) {
                let d = crate::Algebraic::from_value(left)?
                    .combine("-", crate::Algebraic::from_value(right)?)?;
                let (solved, degree) = rearranged(&d, c)?;
                let branch = principal_branch_note(lhs_name, &solved, degree, c);
                return make_with_branch(&Value::Text(lhs_name.to_owned()), &solved, branch);
            }
            Fraction::from_value(left)?.combine("-", Fraction::from_value(right)?)?
        }
        _ => return Err(bad("Use an equation.")),
    };
    let (solved, degree) = if difference.top.degree_in(c) > 1 {
        let d = crate::Algebraic::from_value(&Value::Fraction(Box::new(difference)))?;
        rearranged(&d, c)?
    } else {
        (difference.isolate(c)?.into_value()?, 1)
    };
    let branch = principal_branch_note(lhs_name, &solved, degree, c);
    make_with_branch(&Value::Text(lhs_name.to_owned()), &solved, branch)
}
