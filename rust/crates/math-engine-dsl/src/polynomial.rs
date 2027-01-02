//! Classroom procedures on a single polynomial or a rational function.
use crate::helpers::bad;
use crate::{
    analysis::{at, variable},
    classroom::number,
    DslError,
};
use math_engine_core::{
    approx::compare, solve_poly, Comparison, Exact, Function, Point, Poly, Quotient, Rational as Q,
    Sparse, Value,
};
use num_integer::Integer;
use num_traits::ToPrimitive;
type Result<T> = std::result::Result<T, DslError>;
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
    // Compose exact classroom primitives for log sums/differences, two-radical,
    // multi-absolute-value, and rational-exponent equations, always verifying
    // every surviving candidate against the original domain and equation.
    if let Some(sol) = crate::trig_solve::try_solve_trig(f, letter)? {
        return Ok(sol);
    }
    if let Some(sol) = crate::exponential::try_solve_eq(f, letter)? {
        return Ok(sol);
    }
    if let Some(roots) = try_solve_logs(f, letter)? {
        return Ok(Value::Set(roots));
    }
    if let Some(roots) = try_solve_radicals(f, letter)? {
        return Ok(Value::Set(roots));
    }
    if let Some(roots) = try_solve_abs(f, letter)? {
        return Ok(Value::Set(roots));
    }
    if let Some(roots) = try_solve_rational_exp(f, letter)? {
        return Ok(Value::Set(roots));
    }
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

fn sort_dedup_real(mut values: Vec<Value>) -> Result<Vec<Value>> {
    for i in 1..values.len() {
        let mut j = i;
        while j > 0 && compare(&values[j - 1], &values[j])?.is_gt() {
            values.swap(j - 1, j);
            j -= 1;
        }
    }
    let mut out: Vec<Value> = Vec::with_capacity(values.len());
    for v in values {
        let dup = match out.last() {
            Some(prev) => compare(prev, &v)?.is_eq(),
            None => false,
        };
        if !dup {
            out.push(v);
        }
    }
    Ok(out)
}

fn flatten_signed_terms<'a>(v: &'a Value, sign: i8, out: &mut Vec<(i8, &'a Value)>, depth: usize) {
    if depth > 32 {
        out.push((sign, v));
        return;
    }
    if let Value::Function(f) = v {
        match (f.op.as_str(), f.args.as_slice()) {
            ("neg", [a]) => {
                flatten_signed_terms(a, -sign, out, depth + 1);
                return;
            }
            ("+", [a, b]) => {
                flatten_signed_terms(a, sign, out, depth + 1);
                flatten_signed_terms(b, sign, out, depth + 1);
                return;
            }
            ("-", [a, b]) => {
                flatten_signed_terms(a, sign, out, depth + 1);
                flatten_signed_terms(b, -sign, out, depth + 1);
                return;
            }
            _ => {}
        }
    }
    out.push((sign, v));
}

fn split_rat_factor<'a>(term: &'a Value) -> (Q, &'a Value) {
    if let Value::Function(f) = term {
        if f.op == "neg" && f.args.len() == 1 {
            let (c, inner) = split_rat_factor(&f.args[0]);
            return (-c, inner);
        }
        if f.op == "*" && f.args.len() == 2 {
            if let Some(q) = f.args[0].as_rational() {
                let (c, inner) = split_rat_factor(&f.args[1]);
                return (q.clone() * c, inner);
            }
            if let Some(q) = f.args[1].as_rational() {
                let (c, inner) = split_rat_factor(&f.args[0]);
                return (q.clone() * c, inner);
            }
        }
    }
    (Q::one(), term)
}

fn satisfies_domain(expr: &Value, x: &Value, depth: usize) -> Result<bool> {
    if depth > 32 {
        return Err(bad("Expression too deep."));
    }
    match expr {
        v if v.is_real_number() => Ok(true),
        Value::Poly(_) | Value::Multi(_) => Ok(true),
        Value::Fraction(_) | Value::Algebraic(_) => match at(expr, x) {
            Ok(v) => Ok(v.is_real_number()),
            Err(DslError::Math(math_engine_core::MathError::DivisionByZero)) => Ok(false),
            Err(e) => Err(e),
        },
        Value::Function(f) => match (f.op.as_str(), f.args.as_slice()) {
            ("neg" | "abs" | "exp" | "sin" | "cos" | "atan", [u]) => {
                satisfies_domain(u, x, depth + 1)
            }
            ("+" | "-" | "*", [u, v]) => {
                Ok(satisfies_domain(u, x, depth + 1)? && satisfies_domain(v, x, depth + 1)?)
            }
            ("/", [u, v]) => {
                if !satisfies_domain(u, x, depth + 1)? || !satisfies_domain(v, x, depth + 1)? {
                    return Ok(false);
                }
                let dv = at(v, x)?;
                Ok(!compare(&dv, &number(0))?.is_eq())
            }
            ("ln", [u]) => {
                if !satisfies_domain(u, x, depth + 1)? {
                    return Ok(false);
                }
                let uv = at(u, x)?;
                Ok(compare(&uv, &number(0))?.is_gt())
            }
            ("log", [u, b]) => {
                if !satisfies_domain(u, x, depth + 1)? || !satisfies_domain(b, x, depth + 1)? {
                    return Ok(false);
                }
                let bv = at(b, x)?;
                if !compare(&bv, &number(0))?.is_gt() || compare(&bv, &number(1))?.is_eq() {
                    return Ok(false);
                }
                let uv = at(u, x)?;
                Ok(compare(&uv, &number(0))?.is_gt())
            }
            ("sqrt", [u]) => {
                if !satisfies_domain(u, x, depth + 1)? {
                    return Ok(false);
                }
                let uv = at(u, x)?;
                Ok(!compare(&uv, &number(0))?.is_lt())
            }
            ("^", [u, exp]) => {
                if !satisfies_domain(u, x, depth + 1)? || !satisfies_domain(exp, x, depth + 1)? {
                    return Ok(false);
                }
                if let Some(q) = exp.as_rational() {
                    let uv = at(u, x)?;
                    let ord = compare(&uv, &number(0))?;
                    if q.is_zero() {
                        return Ok(!ord.is_eq());
                    }
                    if q.is_integer() {
                        return Ok(!q.is_negative() || !ord.is_eq());
                    }
                    let even = q.denom().is_even();
                    return Ok(if q.is_negative() {
                        if even {
                            ord.is_gt()
                        } else {
                            !ord.is_eq()
                        }
                    } else if even {
                        !ord.is_lt()
                    } else {
                        true
                    });
                }
                let uv = at(u, x)?;
                Ok(compare(&uv, &number(0))?.is_gt())
            }
            _ => Err(bad("Unsupported operation in domain check.")),
        },
        _ => Err(bad("Unsupported expression in domain check.")),
    }
}

fn filter_verified_roots(f: &Value, candidates: Vec<Value>) -> Result<Option<Vec<Value>>> {
    let candidates = sort_dedup_real(candidates)?;
    let mut roots = Vec::new();
    for x in candidates {
        match satisfies_domain(f, &x, 0) {
            Ok(false) => continue,
            Ok(true) => {}
            Err(_) => return Ok(None),
        }
        match at(f, &x) {
            Ok(val) if val.is_real_number() => {
                if compare(&val, &number(0))?.is_eq() {
                    roots.push(x);
                }
            }
            Ok(_) | Err(_) => return Ok(None),
        }
    }
    Ok(Some(roots))
}

fn poly_within_limit(p: &Poly) -> bool {
    p.degree().unwrap_or(0) <= 16 && p.coeffs.iter().all(|q| q.bits() <= 128)
}

fn try_solve_logs(f: &Value, letter: char) -> Result<Option<Vec<Value>>> {
    let mut terms = Vec::new();
    flatten_signed_terms(f, 1, &mut terms, 0);
    let mut ln_base: Option<Exact> = None;
    let mut log_terms: Vec<(i32, Quotient)> = Vec::new();
    let mut const_sum = Exact::rational(Q::zero());

    for (sign, raw_term) in terms {
        if crate::formulas::variables(raw_term)?.is_empty() && raw_term.is_real_number() {
            let mut c = Exact::from_value(raw_term)?;
            if sign < 0 {
                c = c.neg();
            }
            const_sum = const_sum.add(&c)?;
            continue;
        }
        let (coeff, inner) = split_rat_factor(raw_term);
        let scaled = coeff * Q::from_i64(sign as i64);
        if scaled.is_zero() {
            continue;
        }
        if !scaled.is_integer() {
            return Ok(None);
        }
        let Some(k) = scaled.numer().to_i32().filter(|k| k.unsigned_abs() <= 6) else {
            return Ok(None);
        };
        let Value::Function(g) = inner else {
            return Ok(None);
        };
        let (arg, this_base) = match (g.op.as_str(), g.args.as_slice()) {
            ("ln", [a]) => (a, Exact::rational(Q::one())),
            ("log", [a, b]) if b.is_real_number() => {
                let bv = Exact::from_value(b)?;
                if !bv.sign()?.is_gt() {
                    return Ok(None);
                }
                let lb = bv.ln()?;
                if lb.is_zero() {
                    return Err(bad("A logarithm requires a positive base other than one."));
                }
                (a, lb)
            }
            _ => return Ok(None),
        };
        match &ln_base {
            None => ln_base = Some(this_base),
            Some(prev) => {
                if !prev.add(&this_base.clone().neg())?.is_zero() {
                    return Ok(None);
                }
            }
        }
        let Ok(arg_q) = Quotient::from_value(arg, letter) else {
            return Ok(None);
        };
        if arg_q.top.is_zero() || arg_q.bottom.is_zero() {
            return Ok(None);
        }
        log_terms.push((k, arg_q));
    }

    if log_terms.is_empty() {
        return Ok(None);
    }
    let Some(ln_base) = ln_base else {
        return Ok(None);
    };

    let mut combined = Quotient::polynomial(Poly::constant(letter, Q::one()), letter)?;
    for (k, arg_q) in log_terms {
        let piece = match arg_q.pow(k.abs()) {
            Ok(p) => p,
            Err(_) => return Ok(None),
        };
        let op = if k > 0 { "*" } else { "/" };
        combined = match combined.combine(op, piece) {
            Ok(c) => c,
            Err(_) => return Ok(None),
        };
    }

    // Solve combined = exp(-const_sum * ln_base).
    let rhs_log = const_sum.neg().mul(&ln_base)?;
    let Ok(target_exact) = rhs_log.exp() else {
        return Ok(None);
    };
    let target_val = target_exact.clone().into_value();

    let candidates = if let Value::Rational(q) = &target_val {
        let eq = combined.top.sub(&combined.bottom.scale(q))?;
        if eq.is_zero() || !poly_within_limit(&eq) || !poly_within_limit(&combined.bottom) {
            return Ok(None);
        }
        solve_poly(&eq, false)?
    } else if combined.top.degree().unwrap_or(0) <= 2 && combined.bottom.degree().unwrap_or(0) <= 2
    {
        let diff = Value::Function(Function::new(
            "-",
            vec![
                Value::Poly(combined.top.clone()),
                Value::Function(Function::new(
                    "*",
                    vec![target_val, Value::Poly(combined.bottom.clone())],
                )?),
            ],
        )?);
        let Ok(xs) = crate::critical::solve_exact(&diff, letter) else {
            return Ok(None);
        };
        xs
    } else {
        return Ok(None);
    };

    let candidates = sort_dedup_real(candidates)?;
    let mut roots = Vec::new();
    for x in candidates {
        match satisfies_domain(f, &x, 0) {
            Ok(false) => continue,
            Ok(true) => {}
            Err(_) => return Ok(None),
        }
        match at(f, &x) {
            Ok(val) if val.is_real_number() => {
                if let Ok(ord) = compare(&val, &number(0)) {
                    if ord.is_eq() {
                        roots.push(x);
                    }
                    continue;
                }
            }
            _ => {}
        }
        // When transcendental log evaluation lacks sign precision (e.g. ln(1+√5)+ln(√5-1)-ln(4)),
        // certify the exact algebraic relation combined.top(x) == target * combined.bottom(x)
        // after `satisfies_domain` has already verified every original log argument > 0.
        let top_v = at(&Value::Poly(combined.top.clone()), &x)?;
        let bot_v = at(&Value::Poly(combined.bottom.clone()), &x)?;
        if compare(&bot_v, &number(0))?.is_eq() {
            continue;
        }
        let lhs_e = Exact::from_value(&top_v)?;
        let rhs_e = target_exact.clone().mul(&Exact::from_value(&bot_v)?)?;
        if lhs_e.add(&rhs_e.neg())?.is_zero() {
            roots.push(x);
        }
    }
    Ok(Some(roots))
}

fn try_solve_radicals(f: &Value, letter: char) -> Result<Option<Vec<Value>>> {
    let mut terms = Vec::new();
    flatten_signed_terms(f, 1, &mut terms, 0);
    let mut poly_sum = Poly::zero(letter);
    let mut rads: Vec<(Q, Poly)> = Vec::new();
    let mut saw_sqrt = false;

    for (sign, raw_term) in terms {
        let (coeff, inner) = split_rat_factor(raw_term);
        let scaled = coeff * Q::from_i64(sign as i64);
        if scaled.is_zero() {
            continue;
        }
        if let Value::Function(g) = inner {
            if g.op == "sqrt" && g.args.len() == 1 {
                let Ok(radicand) = poly(&g.args[0], letter) else {
                    return Ok(None);
                };
                saw_sqrt = true;
                if let Some((c, _)) = rads.iter_mut().find(|(_, p)| *p == radicand) {
                    *c = c.clone() + scaled;
                } else {
                    rads.push((scaled, radicand));
                }
                continue;
            }
        }
        let Ok(p) = poly(inner, letter) else {
            return Ok(None);
        };
        poly_sum = poly_sum.add(&p.scale(&scaled))?;
    }

    if !saw_sqrt {
        return Ok(None);
    }
    rads.retain(|(c, _)| !c.is_zero());
    if rads.len() > 2 {
        return Ok(None);
    }

    let eq = match rads.as_slice() {
        [] => poly_sum,
        [(c, u)] => {
            let lhs = u.scale(&(c.clone() * c.clone()));
            lhs.sub(&poly_sum.mul(&poly_sum)?)?
        }
        [(c1, u), (c2, v)] => {
            if poly_sum.is_zero() {
                u.scale(&(c1.clone() * c1.clone()))
                    .sub(&v.scale(&(c2.clone() * c2.clone())))?
            } else {
                // c1 * sqrt(u) = -c2 * sqrt(v) - p
                // => c1^2 * u - c2^2 * v - p^2 = 2 * c2 * p * sqrt(v)
                // => (2 * c2 * p)^2 * v - (c1^2 * u - c2^2 * v - p^2)^2 = 0
                let rem = u
                    .scale(&(c1.clone() * c1.clone()))
                    .sub(&v.scale(&(c2.clone() * c2.clone())))?
                    .sub(&poly_sum.mul(&poly_sum)?)?;
                let coeff = poly_sum.scale(&(Q::from_i64(2) * c2.clone()));
                coeff.mul(&coeff)?.mul(v)?.sub(&rem.mul(&rem)?)?
            }
        }
        _ => return Ok(None),
    };

    if eq.is_zero() || !poly_within_limit(&eq) {
        return Ok(None);
    }
    let candidates = solve_poly(&eq, false)?;
    filter_verified_roots(f, candidates)
}

fn try_solve_abs(f: &Value, letter: char) -> Result<Option<Vec<Value>>> {
    let mut terms = Vec::new();
    flatten_signed_terms(f, 1, &mut terms, 0);
    let mut poly_sum = Poly::zero(letter);
    let mut abs_terms: Vec<(Q, Poly)> = Vec::new();
    let mut saw_abs = false;

    for (sign, raw_term) in terms {
        let (coeff, inner) = split_rat_factor(raw_term);
        let scaled = coeff * Q::from_i64(sign as i64);
        if scaled.is_zero() {
            continue;
        }
        if let Value::Function(g) = inner {
            if g.op == "abs" && g.args.len() == 1 {
                let Ok(arg) = poly(&g.args[0], letter) else {
                    return Ok(None);
                };
                saw_abs = true;
                if let Some((c, _)) = abs_terms.iter_mut().find(|(_, p)| *p == arg) {
                    *c = c.clone() + scaled;
                } else {
                    abs_terms.push((scaled, arg));
                }
                continue;
            }
        }
        let Ok(p) = poly(inner, letter) else {
            return Ok(None);
        };
        poly_sum = poly_sum.add(&p.scale(&scaled))?;
    }

    if !saw_abs {
        return Ok(None);
    }
    abs_terms.retain(|(c, _)| !c.is_zero());
    if abs_terms.len() > 4 {
        return Ok(None);
    }

    let mut candidates = Vec::new();
    let cases = 1usize << abs_terms.len();
    for mask in 0..cases {
        let mut eq = poly_sum.clone();
        for (i, (c, u)) in abs_terms.iter().enumerate() {
            let s = if (mask >> i) & 1 == 0 {
                c.clone()
            } else {
                -c.clone()
            };
            eq = eq.add(&u.scale(&s))?;
        }
        if eq.is_zero() || !poly_within_limit(&eq) {
            return Ok(None);
        }
        if eq.degree().unwrap_or(0) > 0 {
            candidates.extend(solve_poly(&eq, false)?);
        }
    }

    filter_verified_roots(f, candidates)
}

fn try_solve_rational_exp(f: &Value, letter: char) -> Result<Option<Vec<Value>>> {
    let mut terms = Vec::new();
    flatten_signed_terms(f, 1, &mut terms, 0);
    let mut pow_term: Option<(Q, Poly, i32, u32)> = None;
    let mut const_sum = Exact::rational(Q::zero());

    for (sign, raw_term) in terms {
        if crate::formulas::variables(raw_term)?.is_empty() && raw_term.is_real_number() {
            let mut c = Exact::from_value(raw_term)?;
            if sign < 0 {
                c = c.neg();
            }
            const_sum = const_sum.add(&c)?;
            continue;
        }
        if pow_term.is_some() {
            return Ok(None);
        }
        let (coeff, inner) = split_rat_factor(raw_term);
        let scaled = coeff * Q::from_i64(sign as i64);
        if scaled.is_zero() {
            continue;
        }
        let Value::Function(g) = inner else {
            return Ok(None);
        };
        if g.op != "^" || g.args.len() != 2 {
            return Ok(None);
        }
        let Ok(base) = poly(&g.args[0], letter) else {
            return Ok(None);
        };
        if base.degree().unwrap_or(0) == 0 {
            return Ok(None);
        }
        let Some(exp) = g.args[1].as_rational() else {
            return Ok(None);
        };
        if exp.is_integer() || exp.is_zero() {
            return Ok(None);
        }
        let Some(m) = exp.numer().to_i32().filter(|m| *m != 0 && m.unsigned_abs() <= 12) else {
            return Ok(None);
        };
        let Some(n) = exp.denom().to_u32().filter(|n| (2..=12).contains(n)) else {
            return Ok(None);
        };
        pow_term = Some((scaled, base, m, n));
    }

    let Some((coeff, base, m, n)) = pow_term else {
        return Ok(None);
    };
    let mut rhs = const_sum.neg().div(&Exact::rational(coeff))?;
    let rhs_sign = rhs.sign()?;
    let m_abs = if m < 0 {
        if rhs_sign.is_eq() {
            return Ok(Some(Vec::new()));
        }
        rhs = Exact::rational(Q::one()).div(&rhs)?;
        m.unsigned_abs()
    } else {
        m as u32
    };

    let targets: Vec<Value> = match rhs.sign()? {
        std::cmp::Ordering::Equal => vec![number(0)],
        std::cmp::Ordering::Less => {
            if m_abs.is_even() || n.is_even() {
                return Ok(Some(Vec::new()));
            }
            let pos = rhs.neg().root(m_abs)?.pow(n as i32)?;
            vec![pos.neg().into_value()]
        }
        std::cmp::Ordering::Greater => {
            let pos = rhs.root(m_abs)?.pow(n as i32)?;
            if m_abs.is_even() && n.is_odd() {
                vec![pos.clone().neg().into_value(), pos.into_value()]
            } else {
                vec![pos.into_value()]
            }
        }
    };

    let mut candidates = Vec::new();
    for t in targets {
        if let Value::Rational(q) = &t {
            let eq = base.sub(&Poly::constant(letter, q.clone()))?;
            if !poly_within_limit(&eq) {
                return Ok(None);
            }
            candidates.extend(solve_poly(&eq, false)?);
        } else if base.degree() == Some(1) {
            let a = Exact::rational(base.coeffs[1].clone());
            let b = Exact::rational(base.coeffs[0].clone());
            let x = Exact::from_value(&t)?.add(&b.neg())?.div(&a)?;
            candidates.push(x.into_value());
        } else {
            let diff = Value::Function(Function::new("-", vec![Value::Poly(base.clone()), t])?);
            let Ok(xs) = crate::critical::solve_exact(&diff, letter) else {
                return Ok(None);
            };
            candidates.extend(xs);
        }
    }

    filter_verified_roots(f, candidates)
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
pub(crate) fn exact_point(x: Value, y: Value) -> Value {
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
    const TWO: &str = "holes takes the top and the bottom as they are written, before anything cancels: \
                       holes(P(1, 0, -1), P(1, -1)) finds the hole of (x^2 - 1)/(x - 1) at (1, 2).";
    let letter = variable(b)?
        .ok_or_else(|| bad(&format!("The denominator must be nonconstant. {TWO}")))?;
    let (a, b) = (
        poly(a, letter).map_err(|_| bad(&format!("The top must be a polynomial in {letter}. {TWO}")))?,
        poly(b, letter)?,
    );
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
/// Work done in whole numbers and fractions, refused by name where a root or π stands beside a letter, with the way
/// round it shown on πx: `example` finishes "take it out first and work with the rest: ...".
pub fn beside_a_letter(doing: &str, v: &Value, example: &str) -> Option<DslError> {
    fn exact_inside(v: &Value) -> bool {
        match v {
            Value::Function(f) => f.args.iter().any(exact_inside),
            Value::Poly(_) | Value::Multi(_) | Value::Fraction(_) | Value::Rational(_) => false,
            other => crate::coefficients::exact(other),
        }
    }
    if !exact_inside(v) || crate::formulas::variables(v).ok()?.is_empty() {
        return None;
    }
    let tex = v.to_latex(None).unwrap_or_else(|| v.to_string());
    Some(bad(&format!(
        "Cannot {doing} {tex} here: that is worked out in whole numbers and fractions, and this has a root or π \
         beside a letter. Where the root or π multiplies the whole of it, take it out first and work with the \
         rest: {example}"
    )))
}
/// A polynomial method that works in whole numbers and fractions, refused where a root or π stands beside a letter.
pub fn plain_only(method: &str, v: &Value) -> DslError {
    let turns;
    let (doing, example) = match method {
        ".turningPoints" | ".maxima" | ".minima" | ".inflections" => {
            let (doing, plain, times_pi) = match method {
                ".turningPoints" => ("find the turning points of", "(-1, 2), (1, -2)", "(-1, 2π), (1, -2π)"),
                ".maxima" => ("find the maxima of", "(-1, 2)", "(-1, 2π)"),
                ".minima" => ("find the minima of", "(1, -2)", "(1, -2π)"),
                _ => ("find the inflection points of", "(0, 0)", "(0, 0)"),
            };
            turns = format!(
                "those of πx^3 - 3πx are where those of x^3 - 3x are, with the y-values times π: \
                 (P(\"x\") ^ 3 - 3 * P(\"x\")){method}() is {plain}, so for πx^3 - 3πx it is {times_pi}."
            );
            (doing, turns.as_str())
        }
        ".multiplicity" => (
            "count a root of",
            "1 is a root of π(x - 1)^2 as many times as of (x - 1)^2: ((P(\"x\") - 1) ^ 2).multiplicity(1) is 2.",
        ),
        ".quotient" | ".remainder" | ".dividedBy" => (
            "divide",
            "πx^2 + π divided by x - 1 is π times x^2 + 1 divided by x - 1, quotient and remainder alike: \
             (P(\"x\") ^ 2 + 1).quotient(P(\"x\") - 1) is x + 1 and its .remainder(P(\"x\") - 1) is 2, so for \
             πx^2 + π they are π(x + 1) and 2π.",
        ),
        _ => (
            if method == ".vertex" { "find the vertex of" } else { "find the vertex form of" },
            "πx^2 - 4πx is π times x^2 - 4x, whose vertex is (P(\"x\") ^ 2 - 4 * P(\"x\")).vertex(), (2, -4): \
             so πx^2 - 4πx has its vertex at (2, -4π) and is π(x - 2)^2 - 4π.",
        ),
    };
    beside_a_letter(doing, v, example).unwrap_or_else(|| {
        let tex = v.to_latex(None).unwrap_or_else(|| v.to_string());
        bad(&format!(
            "Cannot {doing} {tex} here: that takes a polynomial in one letter whose numbers are whole numbers and \
             fractions."
        ))
    })
}
pub fn asymptotes(v: &Value) -> Result<Value> {
    let q = quotient(v).map_err(|e| {
        beside_a_letter(
            "find the asymptotes of",
            v,
            "the asymptotes of πx/(x - 2) are those of x/(x - 2), with the y-values times π.",
        )
        .unwrap_or(e)
    })?;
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
        let count = values.len();
        let neither = || {
            bad(&format!(
                "The terms do not confirm a polynomial or geometric rule. Any {count} numbers fit a polynomial of \
                 degree {}, so its differences have to come out the same at least once, and these never do; nor \
                 does each step multiply by one ratio, with or without a number added. Give more terms, or work \
                 a term out from the ones before it: where each is the sum of the two before, the next after a \
                 list t of six is t[4] + t[5].",
                count - 1
            ))
        };
        // A geometric progression plus a constant has geometric differences.
        // A fourth term is needed to check a nonzero shift. Equal first terms, or a ratio of one, are no such rule.
        let first_step = values[1].clone() - values[0].clone();
        if first_step.is_zero() {
            return Err(neither());
        }
        let ratio = (values[2].clone() - values[1].clone()).checked_div(&first_step)?;
        if ratio.is_one() {
            return Err(neither());
        }
        let shift = (values[1].clone() - ratio.clone() * values[0].clone())
            .checked_div(&(Q::one() - ratio.clone()))?;
        if ratio.is_zero()
            || (!shift.is_zero() && values.len() < 4)
            || !start.is_integer()
            || !values.windows(2).all(|v| {
                v[1].clone() - shift.clone() == (v[0].clone() - shift.clone()) * ratio.clone()
            })
        {
            return Err(neither());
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
        (".name", _) => return self::name(p.degree(), p.term_count(), args),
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
fn solve_comparison_system(eqs: &[Value], vars: Option<&[Value]>) -> Result<Option<Value>> {
    if eqs.is_empty()
        || eqs.len() > 16
        || !eqs.iter().all(|v| matches!(v, Value::Comparison(c) if c.op == "="))
    {
        return Ok(None);
    }
    let mut found = std::collections::BTreeSet::new();
    let mut polys = Vec::with_capacity(eqs.len());
    for eq in eqs {
        let Value::Comparison(c) = eq else { unreachable!() };
        let p = c.left.add(&c.right.neg())?;
        if p.degree() > 1 {
            return Err(bad("Use linear equations."));
        }
        found.extend(p.variables());
        polys.push(p);
    }
    let ordered_vars: Vec<char> = match vars {
        Some(vs) => {
            let mut out = Vec::with_capacity(vs.len());
            for v in vs {
                let s = crate::classroom::text(v)?;
                let ch = math_engine_core::symbols::one(s)
                    .ok_or_else(|| bad("Use single-letter variable names."))?;
                if out.contains(&ch) {
                    return Err(bad("Use distinct variable names."));
                }
                out.push(ch);
            }
            out
        }
        None => found.iter().copied().collect(),
    };
    if ordered_vars.len() != eqs.len()
        || !found.is_subset(&ordered_vars.iter().copied().collect())
    {
        return Err(bad("Give one linear equation per variable."));
    }
    let mut a = Vec::with_capacity(eqs.len());
    let mut b = Vec::with_capacity(eqs.len());
    for p in &polys {
        let row: Vec<Q> = ordered_vars
            .iter()
            .map(|v| p.coefficient(&v.to_string()))
            .collect();
        let rhs = -p.coefficient("");
        if row.iter().chain([&rhs]).any(|q| q.bits() > 256) {
            return Err(bad("Coefficients are too large."));
        }
        a.push(row);
        b.push(rhs);
    }
    match math_engine_core::Matrix::new(a)?.solve_linear_system(&b)? {
        math_engine_core::LinearSolution::Unique(sol) => {
            if sol.len() == 2 {
                Ok(Some(Value::Point(Point::new(sol[0].clone(), sol[1].clone()))))
            } else {
                Ok(Some(Value::List(sol.into_iter().map(Value::Rational).collect())))
            }
        }
        math_engine_core::LinearSolution::Inconsistent => Ok(Some(Value::Set(vec![]))),
        math_engine_core::LinearSolution::Parametric {
            particular,
            directions,
            ..
        } => Ok(Some(math_engine_core::Matrix::parametric_value(
            &particular,
            &directions,
            &[],
        )?)),
    }
}

pub fn solutions(args: &[Value]) -> Result<Value> {
    match args {
        [Value::Comparison(c)] => {
            let diff = c.left.add(&c.right.neg())?;
            let vars = diff.variables();
            if vars.len() != 1 {
                return Err(bad(
                    "Solve takes an equation or inequality in one variable; use .solvedFor(\"x\") to rearrange a formula.",
                ));
            }
            let var = *vars.iter().next().unwrap();
            let p = diff.univariate(var)?;
            if c.op == "=" {
                Ok(Value::Set(solve_poly(&p, false)?))
            } else if matches!(c.op.as_str(), "<" | "<=" | "≤" | ">" | ">=" | "≥") {
                Ok(Value::Region(math_engine_core::Region::solve(&p, &c.op)?))
            } else {
                Err(bad("Solve takes an equation (=) or an inequality (<, <=, >, >=)."))
            }
        }
        [Value::Structured(item)]
            if matches!(
                item.as_ref(),
                math_engine_core::Structured::Equation { .. }
            ) =>
        {
            let math_engine_core::Structured::Equation { left, right, .. } = item.as_ref() else {
                unreachable!()
            };
            let diff =
                crate::analysis::combine(crate::ast::BinOp::Sub, left.clone(), right.clone())?;
            solutions(&[diff])
        }
        [Value::Structured(item)]
            if matches!(
                item.as_ref(),
                math_engine_core::Structured::Inequality { .. }
            ) =>
        {
            let math_engine_core::Structured::Inequality { left, op, right } = item.as_ref() else {
                unreachable!()
            };
            crate::eval::solve_inequality(left, right, &Value::Text(op.clone()))
        }
        [f @ (Value::Function(_) | Value::Fraction(_))] => solve(f),
        [Value::Algebraic(_)] => crate::coefficients::method(".roots", args),
        [Value::Poly(p)] => Ok(Value::Set(solve_poly(p, false)?)),
        [Value::List(eqs), Value::List(vars)] => {
            if let Some(sol) = solve_comparison_system(eqs, Some(vars))? {
                return Ok(sol);
            }
            Err(bad("Solve a polynomial, an augmented system or an isolated sqrt, abs or ratio equation."))
        }
        [Value::List(rows)] => {
            if let Some(sol) = solve_comparison_system(rows, None)? {
                return Ok(sol);
            }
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
            match math_engine_core::Matrix::new(a)?.solve_linear_system(&b)? {
                math_engine_core::LinearSolution::Unique(roots) => Ok(Value::List(
                    roots.into_iter().map(Value::Rational).collect(),
                )),
                math_engine_core::LinearSolution::Inconsistent => Ok(Value::Set(vec![])),
                math_engine_core::LinearSolution::Parametric {
                    particular,
                    directions,
                    ..
                } => Ok(math_engine_core::Matrix::parametric_value(
                    &particular,
                    &directions,
                    &[],
                )?),
            }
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
            let den: Vec<_> = b.coeffs.iter().map(Q::to_ratio).collect();
            let mut roots = Vec::new();
            for root in solve_poly(&a.sub(&b.mul(&c)?)?, false)? {
                if zero_at(&b, &root)? {
                    if let Value::Rational(ref r) = root {
                        math_engine_core::certified!(
                            math_engine_core::school::poly::check_domain_excluded(&den, &r.to_ratio()),
                            "ratio excluded root failed proved domain exclusion check"
                        );
                    }
                    continue;
                }
                roots.push(root)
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
/// choose(n, k) and arrange(n, k) of whole numbers. Picking more than there are is no count: choose(3, 5) is a
/// mistake in the check, not a way to write 0.
pub fn picked(method: &str, n: u64, k: u64) -> Result<Value> {
    if k > n {
        let (what, example) = if method == "arrange" {
            ("arrange", "arrange(5, 3) is 60")
        } else {
            ("choose from", "choose(5, 3) is 10")
        };
        return Err(bad(&format!(
            "{method}({n}, {k}): there are only {n} things to {what}. The first number is how many there are and \
             the second how many are picked, at most the first: {example}."
        )));
    }
    Ok(Value::Rational(if method == "arrange" {
        math_engine_core::arrange(n, k)?
    } else {
        math_engine_core::choose(n, k)?
    }))
}
pub fn counting(method: &str, args: &[Value]) -> Result<Value> {
    let p = Sparse::from_value(&args[0])?;
    if p.degree() == 0 {
        let n = crate::eval::expect_nonneg_u64(&Value::Rational(p.coefficient("")))?;
        if method == "factorial" {
            return Ok(Value::Rational(math_engine_core::factorial(n)?));
        }
        return picked(method, n, crate::eval::expect_nonneg_u64(&args[1])?);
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

/// A factorial with a letter in it is held until another factorial divides it; any other arithmetic says so.
pub fn factorial_held(n: &Value) -> DslError {
    let text = n.to_string();
    let shown = if text.contains(' ') { format!("({text})") } else { text };
    bad(&format!(
        "{shown}! cannot be worked out while it has a letter in it. Divide it by another factorial first: \
         factorial(n) / factorial(n - 2) is n^2 - n. Then work with what that gives: \
         factorial(n) / factorial(n - 2) * 3 is 3n^2 - 3n."
    ))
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

/// A polynomial's name by its degree and its number of terms: a quadratic binomial, or in Spanish binomio cuadrático.
/// The numbers in it do not matter, so πx^2 + π is named as x^2 + 1 is.
pub fn name(degree: usize, count: usize, args: &[Value]) -> Result<Value> {
    let es = crate::classroom::language(args.first())? == "es";
    if count == 0 {
        return Err(bad("The zero polynomial has no name by degree."));
    }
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
    Ok(Value::Text(match labels.get(degree) {
        None if es => format!("{label} de grado {degree}"),
        None => format!("{label} of degree {degree}"),
        Some(d) if es => format!("{label} {d}"),
        Some(d) => format!("{d} {label}"),
    }))
}

#[cfg(test)]
mod tests {
    use crate::run;
    use math_engine_core::{Rational as Q, Value};

    fn solved(src: &str) -> Vec<Value> {
        match run(src, None, None)
            .unwrap_or_else(|e| panic!("{src}: {e}"))
            .value
        {
            Value::Set(xs) => xs,
            other => panic!("{src}: expected set, got {other}"),
        }
    }

    fn ints(xs: &[i64]) -> Vec<Value> {
        xs.iter().map(|&n| Value::Rational(Q::from_i64(n))).collect()
    }

    #[test]
    fn solves_same_base_log_equations_without_extraneous_roots() {
        assert_eq!(solved(r#"solve(log(P("x"),2)+log(P("x-2"),2)-3)"#), ints(&[4]));
        assert_eq!(solved(r#"solve(ln(P("x"))+ln(P("x-2"))-ln(3))"#), ints(&[3]));
        assert_eq!(solved(r#"solve(ln(P("2x+1"))-ln(P("x+4")))"#), ints(&[3]));
        assert_eq!(solved(r#"solve(log(P("x-1"),3)+log(P("x+1"),3)-1)"#), ints(&[2]));
        assert_eq!(solved(r#"solve(ln(P("x-3"))-ln(P("2x-1")))"#), ints(&[]));
        assert_eq!(solved(r#"solve(ln(P("x")*P("x-2"))-ln(3))"#), ints(&[-1, 3]));
        assert_eq!(solved(r#"solve(2*ln(P("x"))-ln(P("x+2")))"#), ints(&[2]));
    }

    #[test]
    fn solves_one_and_two_radical_equations_without_extraneous_roots() {
        assert_eq!(solved(r#"solve(sqrt(P("x+5"))-sqrt(P("x"))-1)"#), ints(&[4]));
        assert_eq!(solved(r#"solve(sqrt(P("x-1"))-sqrt(P("2x-9")))"#), ints(&[8]));
        assert_eq!(solved(r#"solve(sqrt(P("3x+1"))-sqrt(P("x+4"))-1)"#), ints(&[5]));
        assert_eq!(solved(r#"solve(sqrt(P("x+7"))-P("x")-1)"#), ints(&[2]));
        assert_eq!(solved(r#"solve(sqrt(P("x"))+2)"#), ints(&[]));
        assert_eq!(solved(r#"solve(sqrt(P("x+1"))-sqrt(P("x+2")))"#), ints(&[]));
    }

    #[test]
    fn solves_abs_equations_by_case_splitting() {
        assert_eq!(
            solved(r#"solve(abs(P("2x-5"))-abs(P("x+1")))"#),
            vec![
                Value::Rational(Q::from_ratio(4, 3).unwrap()),
                Value::Rational(Q::from_i64(6)),
            ]
        );
        assert_eq!(solved(r#"solve(abs(P("x-3"))-P("2x"))"#), ints(&[1]));
        assert_eq!(solved(r#"solve(abs(P("x"))+3)"#), ints(&[]));
    }

    #[test]
    fn solves_rational_exponent_equations() {
        assert_eq!(solved(r#"solve(P("x")^F(2,3)-4)"#), ints(&[-8, 8]));
        assert_eq!(solved(r#"solve(P("x")^F(2,3)+4)"#), ints(&[]));
        assert_eq!(solved(r#"solve(root(P("x-1"),3)-2)"#), ints(&[9]));
        assert_eq!(solved(r#"solve(P("x")^F(3,2)-8)"#), ints(&[4]));
        assert_eq!(solved(r#"solve(P("x")^F(3,2)+8)"#), ints(&[]));
        assert_eq!(solved(r#"solve(P("x")^F(-2,3)-F(1,4))"#), ints(&[-8, 8]));
    }
}
