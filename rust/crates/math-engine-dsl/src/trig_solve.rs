//! Complete periodic real solution families for single-trig equations in radians:
//! `c * trig(a*x + b) + k = 0`, preserving excluded pole families for `tan`/`cot`/`sec`/`csc`.
use math_engine_core::{
    approx, trig, MathError, Periodic, PiExpr, Rational as Q, Structured, Value,
};

use crate::DslError;

type Result<T> = std::result::Result<T, DslError>;

struct TrigExpr<'a> {
    name: &'a str,
    arg: &'a Value,
    coeff: Value,
}

fn is_const_real(v: &Value) -> bool {
    v.is_real_number()
}

fn extract_trig_term(v: &Value) -> Option<TrigExpr<'_>> {
    let Value::Function(f) = v else { return None };
    match (f.op.as_str(), f.args.as_slice()) {
        ("identity", [a]) => extract_trig_term(a),
        ("neg", [a]) => {
            let mut t = extract_trig_term(a)?;
            t.coeff = crate::eval::eval_unary(crate::ast::UnaryOp::Neg, t.coeff).ok()?;
            Some(t)
        }
        (name @ ("sin" | "cos" | "tan" | "csc" | "sec" | "cot"), [arg]) => Some(TrigExpr {
            name,
            arg,
            coeff: Value::Rational(Q::one()),
        }),
        ("*", [a, b]) => {
            if is_const_real(a) {
                let mut t = extract_trig_term(b)?;
                t.coeff = crate::eval::eval_binary(crate::ast::BinOp::Mul, a.clone(), t.coeff).ok()?;
                Some(t)
            } else if is_const_real(b) {
                let mut t = extract_trig_term(a)?;
                t.coeff = crate::eval::eval_binary(crate::ast::BinOp::Mul, t.coeff, b.clone()).ok()?;
                Some(t)
            } else {
                None
            }
        }
        ("/", [a, b]) if is_const_real(b) => {
            let mut t = extract_trig_term(a)?;
            t.coeff = crate::eval::eval_binary(crate::ast::BinOp::Div, t.coeff, b.clone()).ok()?;
            Some(t)
        }
        _ => None,
    }
}

/// Extract `(a, b)` such that `arg = a * var + b`, with nonzero rational `a` and
/// rational or `PiExpr` `b`.
fn affine_arg(arg: &Value, var: char) -> Option<(Q, Value)> {
    match arg {
        Value::Poly(p) if p.var == var && p.degree() == Some(1) => {
            Some((p.coeffs[1].clone(), Value::Rational(p.coeffs[0].clone())))
        }
        Value::Algebraic(alg) if alg.excluded.is_empty() && alg.bottom.degree() == 0 => {
            let p = alg.as_polynomial().ok()?;
            if p.degree() != 1 || p.variables().into_iter().any(|c| c != var) {
                return None;
            }
            let a_val = p.coefficient(&var.to_string()).into_value();
            let b_val = p.coefficient("").into_value();
            let Value::Rational(a) = a_val else {
                return None;
            };
            if a.is_zero() || !matches!(b_val, Value::Rational(_) | Value::Pi(_)) {
                return None;
            }
            Some((a, b_val))
        }
        Value::Function(f) => match (f.op.as_str(), f.args.as_slice()) {
            ("identity", [inner]) => affine_arg(inner, var),
            ("+", [l, r]) => {
                if let (Some((a, b)), true) = (affine_arg(l, var), matches!(r, Value::Rational(_) | Value::Pi(_))) {
                    let nb = crate::eval::eval_binary(crate::ast::BinOp::Add, b, r.clone()).ok()?;
                    Some((a, nb))
                } else if let (true, Some((a, b))) = (matches!(l, Value::Rational(_) | Value::Pi(_)), affine_arg(r, var)) {
                    let nb = crate::eval::eval_binary(crate::ast::BinOp::Add, l.clone(), b).ok()?;
                    Some((a, nb))
                } else {
                    None
                }
            }
            ("-", [l, r]) => {
                if let (Some((a, b)), true) = (affine_arg(l, var), matches!(r, Value::Rational(_) | Value::Pi(_))) {
                    let nb = crate::eval::eval_binary(crate::ast::BinOp::Sub, b, r.clone()).ok()?;
                    Some((a, nb))
                } else if let (true, Some((a, b))) = (matches!(l, Value::Rational(_) | Value::Pi(_)), affine_arg(r, var)) {
                    let nb = crate::eval::eval_binary(crate::ast::BinOp::Sub, l.clone(), b).ok()?;
                    Some((-a, nb))
                } else {
                    None
                }
            }
            ("*", [l, r]) => {
                if let (Value::Rational(k), Some((a, b))) = (l, affine_arg(r, var)) {
                    if k.is_zero() { return None; }
                    let nb = crate::eval::eval_binary(crate::ast::BinOp::Mul, Value::Rational(k.clone()), b).ok()?;
                    Some((k.clone() * a, nb))
                } else if let (Some((a, b)), Value::Rational(k)) = (affine_arg(l, var), r) {
                    if k.is_zero() { return None; }
                    let nb = crate::eval::eval_binary(crate::ast::BinOp::Mul, b, Value::Rational(k.clone())).ok()?;
                    Some((a * k.clone(), nb))
                } else {
                    None
                }
            }
            ("/", [l, Value::Rational(k)]) if !k.is_zero() => {
                let (a, b) = affine_arg(l, var)?;
                let na = a.checked_div(k).ok()?;
                let nb = crate::eval::eval_binary(crate::ast::BinOp::Div, b, Value::Rational(k.clone())).ok()?;
                Some((na, nb))
            }
            ("neg", [inner]) => {
                let (a, b) = affine_arg(inner, var)?;
                let nb = crate::eval::eval_unary(crate::ast::UnaryOp::Neg, b).ok()?;
                Some((-a, nb))
            }
            _ => None,
        },
        _ => None,
    }
}

fn decompose(f: &Value) -> Option<(TrigExpr<'_>, Value)> {
    if let Some(t) = extract_trig_term(f) {
        return Some((t, Value::Rational(Q::zero())));
    }
    let Value::Function(func) = f else { return None };
    match (func.op.as_str(), func.args.as_slice()) {
        ("identity", [a]) => decompose(a),
        ("+", [a, b]) => {
            if let (Some(t), true) = (extract_trig_term(a), is_const_real(b)) {
                let k = crate::eval::eval_unary(crate::ast::UnaryOp::Neg, b.clone()).ok()?;
                return Some((t, k));
            }
            if let (true, Some(t)) = (is_const_real(a), extract_trig_term(b)) {
                let k = crate::eval::eval_unary(crate::ast::UnaryOp::Neg, a.clone()).ok()?;
                return Some((t, k));
            }
            None
        }
        ("-", [a, b]) => {
            if let (Some(t), true) = (extract_trig_term(a), is_const_real(b)) {
                return Some((t, b.clone()));
            }
            if let (true, Some(mut t)) = (is_const_real(a), extract_trig_term(b)) {
                t.coeff = crate::eval::eval_unary(crate::ast::UnaryOp::Neg, t.coeff).ok()?;
                let k = crate::eval::eval_unary(crate::ast::UnaryOp::Neg, a.clone()).ok()?;
                return Some((t, k));
            }
            None
        }
        _ => None,
    }
}

/// Solve `c * trig(a*x + b) + k = 0` in radians as a complete `Structured::Periodic`
/// family (or `Set([])` when no real solution exists).
pub fn try_solve_trig(f: &Value, var: char) -> Result<Option<Value>> {
    let Some((term, rhs_num)) = decompose(f) else {
        return Ok(None);
    };
    let Some((a, b)) = affine_arg(term.arg, var) else {
        return Ok(None);
    };
    if a.is_zero() {
        return Ok(None);
    }
    let rhs = crate::eval::eval_binary(crate::ast::BinOp::Div, rhs_num, term.coeff)?;
    let zero = Value::Rational(Q::zero());
    let rhs_is_zero = approx::compare(&rhs, &zero)?.is_eq();
    let pi = Value::Pi(PiExpr::pi());
    let half_pi = Value::Pi(PiExpr {
        rational: Q::zero(),
        pi_coeff: Q::from_ratio(1, 2)?,
    });

    let (inv_name, target, poles) = match term.name {
        "sin" => ("asin", rhs, None),
        "cos" => ("acos", rhs, None),
        "tan" => ("atan", rhs, Some(Periodic::every(&[half_pi, pi])?)),
        "csc" => {
            if rhs_is_zero {
                return Ok(Some(Value::Set(vec![])));
            }
            let inv = crate::eval::eval_binary(crate::ast::BinOp::Div, Value::Rational(Q::one()), rhs)?;
            ("asin", inv, Some(Periodic::every(&[zero, pi])?))
        }
        "sec" => {
            if rhs_is_zero {
                return Ok(Some(Value::Set(vec![])));
            }
            let inv = crate::eval::eval_binary(crate::ast::BinOp::Div, Value::Rational(Q::one()), rhs)?;
            ("acos", inv, Some(Periodic::every(&[half_pi, pi])?))
        }
        "cot" => {
            if rhs_is_zero {
                ("acos", zero.clone(), Some(Periodic::every(&[zero, pi])?))
            } else {
                let inv = crate::eval::eval_binary(crate::ast::BinOp::Div, Value::Rational(Q::one()), rhs)?;
                ("atan", inv, Some(Periodic::every(&[zero, pi])?))
            }
        }
        _ => return Ok(None),
    };

    // Outside [-1, 1] for sin/cos has no real solutions.
    if inv_name != "atan" && target.is_real_number() {
        let one = Value::Rational(Q::one());
        let neg_one = Value::Rational(-Q::one());
        if approx::compare(&target, &one)?.is_gt() || approx::compare(&target, &neg_one)?.is_lt() {
            return Ok(Some(Value::Set(vec![])));
        }
    }
    // Check that the target has an exact inverse angle; otherwise defer to caller refusal.
    if trig::inverse_angle(inv_name, &target).is_err() {
        return Ok(None);
    }
    let mut series = Periodic::inverse(inv_name, &target)?;
    if series.starts.is_empty() {
        return Ok(Some(Value::Set(vec![])));
    }
    let b_nonzero = match &b {
        Value::Rational(q) => !q.is_zero(),
        Value::Pi(p) => !p.is_zero(),
        _ => false,
    };
    let transform_affine = |mut s: Periodic| -> Result<Periodic> {
        if b_nonzero {
            s = s.transform("sub", std::slice::from_ref(&b))?;
        }
        if !a.is_one() {
            s = s.transform("div", &[Value::Rational(a.clone())])?;
        }
        Ok(s)
    };
    series = transform_affine(series)?;
    if let Some(p) = poles {
        let p = transform_affine(p)?;
        for start in &series.starts {
            if p.contains_point(start)? {
                return Err(DslError::Math(MathError::DomainError(
                    "Candidate solution falls on an excluded pole of the trig function.".into(),
                )));
            }
        }
        series = series.with_excluded(vec![format!("{var} ≠ {}", p.format(false))]);
    }
    Ok(Some(Structured::Periodic { series }.value()))
}
