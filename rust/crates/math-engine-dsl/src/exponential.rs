//! Exact real monotonicity solver for exponential equations and inequalities.
//! Covers single-term `c * b^(u(x)) + k <op> 0` and two-term `c1 * b1^(u1(x)) <op> c2 * b2^(u2(x))`
//! over strictly positive real bases (`b > 0`). Nonpositive bases are explicitly refused.
use math_engine_core::{approx, Exact, MathError, Poly, Rational as Q, Region, Value};

use crate::DslError;

type Result<T> = std::result::Result<T, DslError>;

#[derive(Clone)]
struct ExpTerm {
    coeff: Exact,
    base: Value,
    exp: Poly,
}

fn nonpos_base_err() -> DslError {
    DslError::Math(MathError::DomainError(
        "Exponential monotonicity solver requires a strictly positive real base (b > 0).".into(),
    ))
}

fn normalize_op(op: &str) -> Option<&'static str> {
    Some(match op {
        "<" => "<",
        "<=" | "≤" => "<=",
        ">" => ">",
        ">=" | "≥" => ">=",
        "=" | "==" => "=",
        "!=" | "≠" => "!=",
        _ => return None,
    })
}

fn flip_op(op: &'static str) -> &'static str {
    match op {
        "<" => ">",
        "<=" => ">=",
        ">" => "<",
        ">=" => "<=",
        other => other,
    }
}

fn is_const_real(v: &Value) -> bool {
    v.is_real_number()
}

fn poly_in(v: &Value, var: char) -> Option<Poly> {
    match v {
        Value::Poly(p) if p.var == var && p.degree().unwrap_or(0) >= 1 => Some(p.clone()),
        _ => None,
    }
}

fn extract_exp_term(v: &Value, var: char) -> Option<ExpTerm> {
    let Value::Function(f) = v else { return None };
    match (f.op.as_str(), f.args.as_slice()) {
        ("identity", [a]) => extract_exp_term(a, var),
        ("neg", [a]) => {
            let mut t = extract_exp_term(a, var)?;
            t.coeff = t.coeff.neg();
            Some(t)
        }
        ("^", [base, exp]) if is_const_real(base) => {
            let p = poly_in(exp, var)?;
            Some(ExpTerm {
                coeff: Exact::rational(Q::one()),
                base: base.clone(),
                exp: p,
            })
        }
        ("exp", [exp]) => {
            let p = poly_in(exp, var)?;
            Some(ExpTerm {
                coeff: Exact::rational(Q::one()),
                base: Value::Exact(Exact::e()),
                exp: p,
            })
        }
        ("*", [a, b]) => {
            if is_const_real(a) {
                let mut t = extract_exp_term(b, var)?;
                t.coeff = Exact::from_value(a).ok()?.mul(&t.coeff).ok()?;
                Some(t)
            } else if is_const_real(b) {
                let mut t = extract_exp_term(a, var)?;
                t.coeff = t.coeff.mul(&Exact::from_value(b).ok()?).ok()?;
                Some(t)
            } else {
                None
            }
        }
        ("/", [a, b]) if is_const_real(b) => {
            let denom = Exact::from_value(b).ok()?;
            if denom.is_zero() {
                return None;
            }
            let mut t = extract_exp_term(a, var)?;
            t.coeff = t.coeff.div(&denom).ok()?;
            Some(t)
        }
        _ => None,
    }
}

enum ExpShape {
    OneVsConst(ExpTerm, Exact),
    TwoTerms(ExpTerm, ExpTerm),
}

fn decompose_diff(v: &Value, var: char) -> Option<ExpShape> {
    if let Some(t) = extract_exp_term(v, var) {
        return Some(ExpShape::OneVsConst(t, Exact::rational(Q::zero())));
    }
    let Value::Function(f) = v else { return None };
    match (f.op.as_str(), f.args.as_slice()) {
        ("identity", [a]) => decompose_diff(a, var),
        ("neg", [a]) => match decompose_diff(a, var)? {
            ExpShape::OneVsConst(mut t, c) => {
                t.coeff = t.coeff.neg();
                Some(ExpShape::OneVsConst(t, c.neg()))
            }
            ExpShape::TwoTerms(mut t1, mut t2) => {
                t1.coeff = t1.coeff.neg();
                t2.coeff = t2.coeff.neg();
                Some(ExpShape::TwoTerms(t1, t2))
            }
        },
        ("+", [a, b]) => {
            if let (Some(t), true) = (extract_exp_term(a, var), is_const_real(b)) {
                return Some(ExpShape::OneVsConst(t, Exact::from_value(b).ok()?.neg()));
            }
            if let (true, Some(t)) = (is_const_real(a), extract_exp_term(b, var)) {
                return Some(ExpShape::OneVsConst(t, Exact::from_value(a).ok()?.neg()));
            }
            if let (Some(t1), Some(mut t2)) = (extract_exp_term(a, var), extract_exp_term(b, var)) {
                t2.coeff = t2.coeff.neg();
                return Some(ExpShape::TwoTerms(t1, t2));
            }
            None
        }
        ("-", [a, b]) => {
            if let (Some(t), true) = (extract_exp_term(a, var), is_const_real(b)) {
                return Some(ExpShape::OneVsConst(t, Exact::from_value(b).ok()?));
            }
            if let (true, Some(mut t)) = (is_const_real(a), extract_exp_term(b, var)) {
                t.coeff = t.coeff.neg();
                return Some(ExpShape::OneVsConst(t, Exact::from_value(a).ok()?.neg()));
            }
            if let (Some(t1), Some(t2)) = (extract_exp_term(a, var), extract_exp_term(b, var)) {
                return Some(ExpShape::TwoTerms(t1, t2));
            }
            None
        }
        _ => None,
    }
}

fn eval_rel_ord(ord: std::cmp::Ordering, op: &'static str) -> bool {
    match op {
        "<" => ord.is_lt(),
        "<=" => !ord.is_gt(),
        ">" => ord.is_gt(),
        ">=" => !ord.is_lt(),
        "=" => ord.is_eq(),
        "!=" => !ord.is_eq(),
        _ => false,
    }
}

fn solve_poly_vs_exact(u: &Poly, k_val: &Value, op: &'static str, var: char) -> Result<Option<Region>> {
    if let Value::Rational(kq) = k_val {
        let diff = u.sub(&Poly::constant(var, kq.clone()))?;
        return Ok(Some(Region::solve(&diff, op)?));
    }
    if u.degree() == Some(1) {
        let a = u.coeffs[1].clone();
        let c = u.coeffs[0].clone();
        let num = Exact::from_value(k_val)?.add(&Exact::rational(-c))?;
        let x0 = num.div(&Exact::rational(a.clone()))?.into_value();
        let eff_op = if a.is_negative() { flip_op(op) } else { op };
        return Ok(Some(Region::ray(var, x0, eff_op)?));
    }
    Ok(None)
}

fn check_positive_base(base: &Value) -> Result<()> {
    let zero = Value::Rational(Q::zero());
    if !approx::compare(base, &zero)?.is_gt() {
        return Err(nonpos_base_err());
    }
    Ok(())
}

fn solve_one_vs_const(term: ExpTerm, rhs: Exact, mut op: &'static str, var: char) -> Result<Option<Region>> {
    check_positive_base(&term.base)?;
    if term.coeff.is_zero() {
        let ord = Exact::rational(Q::zero()).add(&rhs.neg())?.sign()?;
        return Ok(Some(if eval_rel_ord(ord, op) {
            Region::all(var)
        } else {
            Region::empty(var)
        }));
    }
    let coeff_sign = term.coeff.sign()?;
    let target = rhs.div(&term.coeff)?;
    if coeff_sign.is_lt() {
        op = flip_op(op);
    }
    let one = Value::Rational(Q::one());
    let base_cmp_one = approx::compare(&term.base, &one)?;
    let target_sign = target.sign()?;
    if base_cmp_one.is_eq() {
        let ord = Exact::rational(Q::one()).add(&target.neg())?.sign()?;
        return Ok(Some(if eval_rel_ord(ord, op) {
            Region::all(var)
        } else {
            Region::empty(var)
        }));
    }
    if !target_sign.is_gt() {
        let holds_all = matches!(op, ">" | ">=" | "!=");
        return Ok(Some(if holds_all {
            Region::all(var)
        } else {
            Region::empty(var)
        }));
    }
    let k = target
        .ln()?
        .div(&Exact::from_value(&term.base)?.ln()?)?
        .into_value();
    let eff_op = if base_cmp_one.is_lt() { flip_op(op) } else { op };
    solve_poly_vs_exact(&term.exp, &k, eff_op, var)
}

fn solve_two_terms(t1: ExpTerm, t2: ExpTerm, mut op: &'static str, var: char) -> Result<Option<Region>> {
    check_positive_base(&t1.base)?;
    check_positive_base(&t2.base)?;
    let s1 = t1.coeff.sign()?;
    let s2 = t2.coeff.sign()?;
    if s1.is_eq() {
        return solve_one_vs_const(t2, Exact::rational(Q::zero()), flip_op(op), var);
    }
    if s2.is_eq() {
        return solve_one_vs_const(t1, Exact::rational(Q::zero()), op, var);
    }
    if s1.is_gt() && s2.is_lt() {
        return Ok(Some(if matches!(op, ">" | ">=" | "!=") {
            Region::all(var)
        } else {
            Region::empty(var)
        }));
    }
    if s1.is_lt() && s2.is_gt() {
        return Ok(Some(if matches!(op, "<" | "<=" | "!=") {
            Region::all(var)
        } else {
            Region::empty(var)
        }));
    }
    let (c1, c2) = if s1.is_lt() {
        op = flip_op(op);
        (t1.coeff.neg(), t2.coeff.neg())
    } else {
        (t1.coeff, t2.coeff)
    };
    let ln_b1 = Exact::from_value(&t1.base)?.ln()?;
    let ln_b2 = Exact::from_value(&t2.base)?.ln()?;
    let ln_c_ratio = c2.div(&c1)?.ln()?;
    // Try rational base-ratio reduction first so higher-degree polynomials work cleanly too.
    if ln_c_ratio.is_zero() {
        if !ln_b2.is_zero() {
            if let Value::Rational(r) = ln_b1.div(&ln_b2)?.into_value() {
                let lhs_p = t1.exp.scale(&r);
                let diff = lhs_p.sub(&t2.exp)?;
                let eff_op = if ln_b2.sign()?.is_lt() { flip_op(op) } else { op };
                return Ok(Some(Region::solve(&diff, eff_op)?));
            }
        } else if !ln_b1.is_zero() {
            let eff_op = if ln_b1.sign()?.is_lt() { flip_op(op) } else { op };
            return Ok(Some(Region::solve(&t1.exp, eff_op)?));
        } else {
            return Ok(Some(if eval_rel_ord(std::cmp::Ordering::Equal, op) {
                Region::all(var)
            } else {
                Region::empty(var)
            }));
        }
    }
    if t1.exp.degree().unwrap_or(0) > 1 || t2.exp.degree().unwrap_or(0) > 1 {
        return Ok(None);
    }
    let (a1, d1) = (
        t1.exp.coeffs.get(1).cloned().unwrap_or_else(Q::zero),
        t1.exp.coeffs.first().cloned().unwrap_or_else(Q::zero),
    );
    let (a2, d2) = (
        t2.exp.coeffs.get(1).cloned().unwrap_or_else(Q::zero),
        t2.exp.coeffs.first().cloned().unwrap_or_else(Q::zero),
    );
    // (a1*ln(b1) - a2*ln(b2)) * x <op> ln(c2/c1) + d2*ln(b2) - d1*ln(b1)
    let slope = ln_b1
        .scale(&a1)?
        .add(&ln_b2.scale(&a2)?.neg())?;
    let rhs = ln_c_ratio
        .add(&ln_b2.scale(&d2)?)?
        .add(&ln_b1.scale(&d1)?.neg())?;
    let slope_sign = slope.sign()?;
    if slope_sign.is_eq() {
        let ord = rhs.neg().sign()?;
        return Ok(Some(if eval_rel_ord(ord, op) {
            Region::all(var)
        } else {
            Region::empty(var)
        }));
    }
    let x0 = rhs.div(&slope)?.into_value();
    let eff_op = if slope_sign.is_lt() { flip_op(op) } else { op };
    Ok(Some(Region::ray(var, x0, eff_op)?))
}

/// Solve an exponential equation or inequality `lhs <op> rhs` over the reals.
pub fn try_solve_ineq(lhs: &Value, rhs: &Value, op: &str, var: char) -> Result<Option<Region>> {
    let Some(op) = normalize_op(op) else {
        return Ok(None);
    };
    let shape = match (extract_exp_term(lhs, var), extract_exp_term(rhs, var)) {
        (Some(t), None) if is_const_real(rhs) => {
            Some(ExpShape::OneVsConst(t, Exact::from_value(rhs)?))
        }
        (None, Some(t)) if is_const_real(lhs) => {
            let mut t = t;
            t.coeff = t.coeff.neg();
            Some(ExpShape::OneVsConst(t, Exact::from_value(lhs)?.neg()))
        }
        (Some(t1), Some(t2)) => Some(ExpShape::TwoTerms(t1, t2)),
        _ => {
            let diff = crate::analysis::combine(crate::ast::BinOp::Sub, lhs.clone(), rhs.clone())?;
            decompose_diff(&diff, var)
        }
    };
    match shape {
        Some(ExpShape::OneVsConst(term, c)) => solve_one_vs_const(term, c, op, var),
        Some(ExpShape::TwoTerms(t1, t2)) => solve_two_terms(t1, t2, op, var),
        None => Ok(None),
    }
}

/// Solve an exponential equation `f(var) = 0` over the reals.
pub fn try_solve_eq(f: &Value, var: char) -> Result<Option<Value>> {
    let Some(shape) = decompose_diff(f, var) else {
        return Ok(None);
    };
    let region = match shape {
        ExpShape::OneVsConst(term, c) => solve_one_vs_const(term, c, "=", var)?,
        ExpShape::TwoTerms(t1, t2) => solve_two_terms(t1, t2, "=", var)?,
    };
    let Some(r) = region else {
        return Ok(None);
    };
    if r.is_all() {
        return Ok(Some(Value::Region(r)));
    }
    if r.is_empty() {
        return Ok(Some(Value::Set(vec![])));
    }
    if let Some(points) = r.as_point_set() {
        return Ok(Some(Value::Set(points)));
    }
    Ok(Some(Value::Region(r)))
}
