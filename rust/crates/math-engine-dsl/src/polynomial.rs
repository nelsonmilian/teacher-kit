//! Classroom procedures on a single polynomial or a rational function.
use crate::{
    analysis::{at, variable},
    classroom::number,
    DslError,
};
use math_engine_core::{
    approx::compare, solve_poly, Comparison, Function, Point, Poly, Quotient, Rational as Q,
    Sparse, Value,
};
type Result<T> = std::result::Result<T, DslError>;
fn bad(msg: &str) -> DslError {
    DslError::Runtime(msg.into())
}
fn poly(v: &Value, letter: char) -> Result<Poly> {
    Ok(match v {
        Value::Rational(q) => Poly::constant(letter, q.clone()),
        Value::Poly(p) if p.degree().unwrap_or(0) == 0 => {
            Poly::constant(letter, p.leading().cloned().unwrap_or_else(Q::zero))
        }
        Value::Poly(p) if p.var == letter && p.coeffs.len() <= 33 => p.clone(),
        _ => return Err(bad("Use a polynomial of the same letter.")),
    })
}
pub fn quotient(v: &Value) -> Result<Quotient> {
    Ok(Quotient::from_value(v, variable(v)?.unwrap_or('x'))?)
}
fn zero_at(p: &Poly, root: &Value) -> Result<bool> {
    Ok(compare(&at(&Value::Poly(p.clone()), root)?, &number(0))?.is_eq())
}
pub fn solve(f: &Value) -> Result<Value> {
    let letter = variable(f)?.ok_or_else(|| bad("An equation needs a variable."))?;
    // Isolate an absolute value or square root before squaring. Its other
    // side must be nonnegative at every surviving candidate.
    if let Value::Function(t) = f {
        let parts = match (t.op.as_str(), t.args.as_slice()) {
            ("-" | "+", [Value::Function(g), other]) if matches!(g.op.as_str(), "abs" | "sqrt") => {
                poly(other, letter)
                    .ok()
                    .and_then(|b| poly(&g.args[0], letter).ok().map(|a| (g, a, if t.op == "+" { b.neg() } else { b })))
            }
            ("-" | "+", [other, Value::Function(g)]) if matches!(g.op.as_str(), "abs" | "sqrt") => {
                poly(other, letter)
                    .ok()
                    .and_then(|b| poly(&g.args[0], letter).ok().map(|a| (g, a, if t.op == "+" { b.neg() } else { b })))
            }
            ("abs" | "sqrt", _) => poly(&t.args[0], letter).ok().map(|a| (t, a, Poly::zero(letter))),
            _ => None,
        };
        if let Some((g, a, b)) = parts {
            let lhs = if g.op == "abs" { a.mul(&a)? } else { a };
            let candidates = solve_poly(&lhs.sub(&b.mul(&b)?)?, false)?;
            let mut roots = Vec::new();
            let rhs = Value::Poly(b);
            for x in candidates {
                if !compare(&at(&rhs, &x)?, &number(0))?.is_lt() {
                    roots.push(x)
                }
            }
            return Ok(Value::Set(roots));
        }
    }
    let Ok(q) = quotient(f) else {
        return Ok(Value::Set(crate::critical::solve_exact(f, letter)?));
    };
    let mut roots = Vec::new();
    'candidate: for x in solve_poly(&q.top, false)? {
        for excluded in &q.excluded {
            if zero_at(excluded, &x)? {
                if let Value::Rational(ref r) = x {
                    let den: Vec<_> = excluded.coeffs.iter().map(Q::to_ratio).collect();
                    math_engine_core::certified!(
                        math_engine_core::school::poly::check_domain_excluded(&den, &r.to_ratio()),
                        "excluded root failed proved domain exclusion check"
                    );
                }
                continue 'candidate;
            }
        }
        roots.push(x)
    }
    Ok(Value::Set(roots))
}
fn multiplicity(p: &Poly, x: &Value) -> Result<(usize, Value)> {
    if p.is_zero() || !x.is_number() {
        return Err(bad("Use a nonzero polynomial and a number."));
    }
    let mut next = p.clone();
    for k in 0..=p.coeffs.len() {
        let v = at(&Value::Poly(next.clone()), x)?;
        if !crate::eval::values_equal(&v, &number(0))? {
            return Ok((k, v));
        }
        next = next.derivative();
    }
    Err(bad("Could not determine multiplicity."))
}
fn exact_point(x: Value, y: Value) -> Value {
    match (&x, &y) {
        (Value::Rational(a), Value::Rational(b)) => Value::Point(Point::new(a.clone(), b.clone())),
        _ => math_engine_core::Structured::ExactPoint { x, y }.value(),
    }
}
fn turns(p: &Poly, name: &str) -> Result<Value> {
    let mut slope = p.derivative();
    if name == ".inflections" {
        slope = slope.derivative()
    }
    let mut out = Vec::new();
    if slope.degree().unwrap_or(0) > 0 {
        for x in solve_poly(&slope, false)? {
            // An odd multiplicity changes the derivative's sign. The next
            // nonzero derivative gives its sign immediately to the right.
            let (times, next) = multiplicity(&slope, &x)?;
            if times % 2 == 0 {
                continue;
            }
            let rising = compare(&next, &number(0))?.is_gt();
            if (name == ".maxima" && rising) || (name == ".minima" && !rising) {
                continue;
            }
            let y = at(&Value::Poly(p.clone()), &x)?;
            out.push(exact_point(x, y));
        }
    }
    Ok(Value::List(out))
}
pub fn vertex(p: &Poly) -> Result<Value> {
    if p.degree() != Some(2) {
        return Err(bad("A vertex requires a quadratic."));
    }
    let x = (-p.coeffs[1].clone()).checked_div(&(p.coeffs[2].clone() * Q::from_i64(2)))?;
    let y = p.eval(&x);
    Ok(Value::Point(Point::new(x, y)))
}
pub fn holes(a: &Value, b: &Value) -> Result<Value> {
    let letter = variable(b)?.ok_or_else(|| bad("The denominator must be nonconstant."))?;
    let (a, b) = (poly(a, letter)?, poly(b, letter)?);
    let q =
        Quotient::polynomial(a, letter)?.combine("/", Quotient::polynomial(b.clone(), letter)?)?;
    let shared = b.div_rem(&q.bottom)?.0;
    let b_ratios: Vec<_> = b.coeffs.iter().map(Q::to_ratio).collect();
    let mut out = Vec::new();
    for x in solve_poly(&shared, false)? {
        if zero_at(&q.bottom, &x)? {
            continue;
        }
        if let Value::Rational(ref r) = x {
            math_engine_core::certified!(
                math_engine_core::school::poly::check_domain_excluded(&b_ratios, &r.to_ratio()),
                "rational hole failed proved domain exclusion check"
            );
        }
        let y = crate::eval::eval_binary(
            crate::ast::BinOp::Div,
            at(&Value::Poly(q.top.clone()), &x)?,
            at(&Value::Poly(q.bottom.clone()), &x)?,
        )?;
        out.push(exact_point(x, y))
    }
    Ok(Value::Set(out))
}
pub fn asymptotes(v: &Value) -> Result<Value> {
    let q = quotient(v)?;
    if q.bottom.degree() == Some(0) {
        return Ok(Value::Set(vec![]));
    }
    let mut out = Vec::new();
    let var = q.bottom.var;
    let den_ratios: Vec<_> = q.bottom.coeffs.iter().map(Q::to_ratio).collect();
    for x in solve_poly(&q.bottom, false)? {
        if let Value::Rational(ref r) = x {
            math_engine_core::certified!(
                math_engine_core::school::poly::check_domain_excluded(&den_ratios, &r.to_ratio()),
                "vertical asymptote failed proved domain exclusion check"
            );
        }
        out.push(math_engine_core::equation::make(
            &Value::Poly(Poly::variable(var)),
            &x,
        )?);
    }
    let line = q.top.div_rem(&q.bottom)?.0;
    if line.degree().unwrap_or(0) <= 1 {
        let other = if var == 'y' { 'x' } else { 'y' };
        out.push(Value::Comparison(Comparison::new(
            Sparse::variable(other),
            "=",
            Sparse::from_poly(&line),
        )?))
    }
    Ok(Value::Set(out))
}
pub fn term(args: &[Value]) -> Result<Value> {
    let terms = crate::classroom::list(&args[0])?;
    if !(3..=34).contains(&terms.len()) {
        return Err(bad("Give 3 to 34 terms."));
    }
    let start = args
        .get(1)
        .map(crate::data::rational)
        .transpose()?
        .unwrap_or_else(Q::one);
    let values = terms
        .iter()
        .map(crate::data::rational)
        .collect::<std::result::Result<Vec<_>, _>>()?;
    let mut row = values.clone();
    let mut firsts = Vec::new();
    while row.len() > 1 {
        firsts.push(row[0].clone());
        row = row
            .windows(2)
            .map(|pair| pair[1].clone() - pair[0].clone())
            .collect();
    }
    let steps = Poly::new('n', vec![-start.clone(), Q::one()]);
    if !row[0].is_zero() {
        // A geometric progression plus a constant has geometric differences.
        // A fourth term is needed to check a nonzero shift.
        let ratio = (values[2].clone() - values[1].clone())
            .checked_div(&(values[1].clone() - values[0].clone()))?;
        let shift = (values[1].clone() - ratio.clone() * values[0].clone())
            .checked_div(&(Q::one() - ratio.clone()))?;
        if ratio.is_zero()
            || (!shift.is_zero() && values.len() < 4)
            || !start.is_integer()
            || !values.windows(2).all(|v| {
                v[1].clone() - shift.clone() == (v[0].clone() - shift.clone()) * ratio.clone()
            })
        {
            return Err(bad(
                "The terms do not confirm a polynomial or geometric rule.",
            ));
        }
        let q = |v| Value::Rational(v);
        let fun = |op, a, b| Function::new(op, vec![a, b]).map(Value::Function);
        let power = fun("^", q(ratio), Value::Poly(steps))?;
        let factor = values[0].clone() - shift.clone();
        let scaled = if factor.is_one() {
            power
        } else {
            fun("*", q(factor), power)?
        };
        return Ok(if shift.is_zero() {
            scaled
        } else {
            fun("+", scaled, q(shift))?
        });
    }
    let mut out = Poly::zero('n');
    let mut choose = Poly::constant('n', Q::one());
    for (i, diff) in firsts.into_iter().enumerate() {
        out = out.add(&choose.scale(&diff))?;
        let next = steps.sub(&Poly::constant('n', Q::from_i64(i as i64)))?;
        choose = choose
            .mul(&next)?
            .scale(&Q::one().checked_div(&Q::from_i64(i as i64 + 1))?);
    }
    Ok(Value::Poly(out))
}

pub fn method(name: &str, vals: &[Value]) -> Result<Value> {
    let p = Sparse::from_value(&vals[0])?;
    let args = &vals[1..];
    match (name, args) {
        (".standard", []) => {
            return Ok(if p.degree() == 0 {
                Value::Rational(p.coefficient(""))
            } else {
                math_engine_core::Structured::Standard { whole: p }.value()
            })
        }
        (".degree", []) => return Ok(number(p.degree() as i64)),
        (".degree", [Value::Text(var)]) => {
            return Ok(number(
                p.degree_in(math_engine_core::symbols::one(var).ok_or_else(|| bad("Use a variable."))?)
                    as i64,
            ))
        }
        (".termCount", []) => return Ok(number(p.term_count() as i64)),
        (".constant", []) => return Ok(Value::Rational(p.coefficient(""))),
        (".name", _) => {
            let es = crate::classroom::language(args.first())? == "es";
            let count = p.term_count();
            if count == 0 {
                return Err(bad("The zero polynomial has no name by degree."));
            }
            let degree = p.degree();
            let labels = if es {
                [
                    "constante",
                    "lineal",
                    "cuadrático",
                    "cúbico",
                    "cuártico",
                    "quíntico",
                ]
            } else {
                [
                    "constant",
                    "linear",
                    "quadratic",
                    "cubic",
                    "quartic",
                    "quintic",
                ]
            };
            let terms = if es {
                ["", "monomio", "binomio", "trinomio", "polinomio"]
            } else {
                ["", "monomial", "binomial", "trinomial", "polynomial"]
            };
            let label = terms[count.min(4)];
            return Ok(Value::Text(match labels.get(degree) {
                None if es => format!("{label} de grado {degree}"),
                None => format!("{label} of degree {degree}"),
                Some(d) if es => format!("{label} {d}"),
                Some(d) => format!("{d} {label}"),
            }));
        }
        (".at", [Value::Record(values)]) => {
            let left = p.substitute(values)?;
            return Ok(if left.degree() == 0 {
                Value::Rational(left.coefficient(""))
            } else {
                left.into_value('x')
            });
        }
        _ => {}
    }
    let Value::Poly(p) = &vals[0] else {
        return Err(bad("Use a polynomial in one variable."));
    };
    Ok(match (name, args) {
        (".at", [x]) => at(&vals[0], x)?,
        (".coef", [n]) => Value::Rational(
            p.coeffs
                .get(crate::eval::expect_nonneg_usize(n)?)
                .cloned()
                .unwrap_or_else(Q::zero),
        ),
        (".multiplicity", [x]) => number(multiplicity(p, x)?.0 as i64),
        (".turningPoints" | ".maxima" | ".minima" | ".inflections", []) => turns(p, name)?,
        (".leading", []) => Value::Rational(p.leading().cloned().unwrap_or_else(Q::zero)),
        (".roots" | ".complexRoots", []) => Value::Set(solve_poly(p, name == ".complexRoots")?),
        (".vertexForm", []) => {
            let Value::Point(point) = vertex(p)? else {
                return Err(bad("A vertex requires a quadratic."));
            };
            math_engine_core::Structured::Vertex {
                var: p.var,
                a: p.coeffs[2].clone(),
                h: point.x,
                k: point.y,
            }
            .value()
        }
        (".quotient" | ".remainder" | ".dividedBy", [v]) => {
            let by = poly(v, p.var)?;
            let (q, r) = p.div_rem(&by)?;
            if name == ".dividedBy" && !r.is_zero() {
                if q.is_zero() {
                    return Ok(Value::Function(Function::new(
                        "/",
                        vec![Value::Poly(r), Value::Poly(by)],
                    )?));
                }
                return Ok(math_engine_core::Structured::Divided {
                    quotient: q,
                    remainder: r,
                    by,
                }
                .value());
            }
            let value = if name == ".remainder" { r } else { q };
            if value.degree().unwrap_or(0) == 0 {
                Value::Rational(value.leading().cloned().unwrap_or_else(Q::zero))
            } else {
                Value::Poly(value)
            }
        }
        _ => return Err(bad("Invalid polynomial method arguments.")),
    })
}

/// A matrix has one row per equation and the right-hand sides in the last
/// column. Isolated equations use the same sign and domain tests as solve(f).
pub fn solutions(args: &[Value]) -> Result<Value> {
    match args {
        [f @ (Value::Function(_) | Value::Fraction(_))] => solve(f),
        [Value::Algebraic(_)] => crate::coefficients::method(".roots", args),
        [Value::Poly(p)] => Ok(Value::Set(solve_poly(p, false)?)),
        [Value::List(rows)] => {
            let n = rows.len();
            let invalid = || bad("Provide one augmented row per variable, up to 16 variables.");
            if !(1..=16).contains(&n) {
                return Err(invalid());
            }
            let mut a = Vec::with_capacity(n);
            let mut b = Vec::with_capacity(n);
            for row in rows {
                let items = crate::classroom::list(row)?;
                if items.len() != n + 1 {
                    return Err(invalid());
                }
                let mut qs = items
                    .iter()
                    .map(crate::data::rational)
                    .collect::<std::result::Result<Vec<_>, _>>()?;
                if qs.iter().any(|q| q.bits() > 256) {
                    return Err(invalid());
                }
                b.push(qs.pop().ok_or_else(invalid)?);
                a.push(qs);
            }
            let roots = math_engine_core::Matrix::new(a)?.solve_linear(&b)?;
            Ok(Value::List(
                roots.into_iter().map(Value::Rational).collect(),
            ))
        }
        [Value::Text(kind), a, b] if kind == "sqrt" || kind == "abs" => {
            let x = variable(a)?
                .or(variable(b)?)
                .ok_or_else(|| bad("An equation needs a variable."))?;
            let lhs = Value::Function(Function::new(kind, vec![Value::Poly(poly(a, x)?)])?);
            solve(&Value::Function(Function::new(
                "-",
                vec![lhs, Value::Poly(poly(b, x)?)],
            )?))
        }
        [Value::Text(kind), a, b, c] if kind == "ratio" => {
            let x = variable(a)?
                .or(variable(b)?)
                .or(variable(c)?)
                .ok_or_else(|| bad("An equation needs a variable."))?;
            let (a, b, c) = (poly(a, x)?, poly(b, x)?, poly(c, x)?);
            if b.is_zero() {
                return Err(bad("The denominator cannot be zero."));
            }
            let mut roots = Vec::new();
            for root in solve_poly(&a.sub(&b.mul(&c)?)?, false)? {
                if !zero_at(&b, &root)? {
                    roots.push(root)
                }
            }
            Ok(Value::Set(roots))
        }
        _ => Err(bad(
            "Solve a polynomial, an augmented system or an isolated sqrt, abs or ratio equation.",
        )),
    }
}

fn falling(p: &Sparse, count: u64) -> Result<Sparse> {
    if count > 40 {
        return Err(bad("Use a symbolic count from 0 to 40."));
    }
    let mut product = Sparse::constant(Q::one());
    for i in 0..count {
        product = product.mul(&p.add(&Sparse::constant(Q::from_i64(-(i as i64))))?)?;
    }
    Ok(product)
}
pub fn counting(method: &str, args: &[Value]) -> Result<Value> {
    let p = Sparse::from_value(&args[0])?;
    if p.degree() == 0 {
        let n = crate::eval::expect_nonneg_u64(&Value::Rational(p.coefficient("")))?;
        let count = || crate::eval::expect_nonneg_u64(&args[1]);
        return Ok(Value::Rational(match method {
            "factorial" => math_engine_core::factorial(n)?,
            "arrange" => math_engine_core::arrange(n, count()?)?,
            _ => math_engine_core::choose(n, count()?)?,
        }));
    }
    if method == "factorial" {
        return Ok(Value::Model {
            name: method.into(),
            args: args.to_vec(),
        });
    }
    let count = crate::eval::expect_nonneg_u64(&args[1])?;
    let mut result = falling(&p, count)?;
    if method == "choose" {
        result = result.scale(&Q::one().checked_div(&math_engine_core::factorial(count)?)?)?
    }
    Ok(result.into_value('n'))
}

pub fn factorial_ratio(a: &Value, b: &Value) -> Result<Value> {
    use num_traits::ToPrimitive;
    let read = |v: &Value| -> Result<Sparse> {
        if let Value::Model { name, args } = v {
            if name == "factorial" {
                return Ok(Sparse::from_value(&args[0])?);
            }
        }
        Err(bad(
            "A symbolic factorial can be divided by another factorial.",
        ))
    };
    let (a, b) = (read(a)?, read(b)?);
    let gap = a.add(&b.neg())?;
    let q = gap.coefficient("");
    if gap.degree() != 0 || !q.is_integer() {
        return Err(bad("Factorial arguments must differ by a whole number."));
    }
    let n = q
        .numer()
        .to_i64()
        .ok_or_else(|| bad("Factorial arguments are too far apart."))?;
    if n == 0 {
        return Ok(number(1));
    }
    if n > 0 {
        return Ok(falling(&a, n as u64)?.into_value('n'));
    }
    let denominator = falling(&b, n.unsigned_abs())?.into_value('n');
    crate::analysis::combine(crate::ast::BinOp::Div, number(1), denominator)
}
