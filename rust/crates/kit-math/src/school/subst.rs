//! Parameterized rational expression evaluation, relation checking and missing-value checking.
use super::fraction::{from_u128_pair, is_zero, Ratio, ZeroDivisor};
use super::Scalar;
use core::cmp::Ordering;

pub enum SubstExpr {
    Lit(u128, u128),
    Var(usize),
    Neg(Box<SubstExpr>),
    Add(Box<SubstExpr>, Box<SubstExpr>),
    Sub(Box<SubstExpr>, Box<SubstExpr>),
    Mul(Box<SubstExpr>, Box<SubstExpr>),
    Div(Box<SubstExpr>, Box<SubstExpr>),
}

pub struct EvalErr;

#[derive(Clone, Copy, Eq, PartialEq)]
pub enum RelOp {
    Eq,
    Ne,
    Lt,
    Le,
    Gt,
    Ge,
}

#[derive(Clone, Copy, Eq, PartialEq)]
pub enum ArithOp {
    Add,
    Sub,
    Mul,
    Div,
}

/// Evaluate `expr` with variable lookup `env[idx]`.
pub fn eval_subst(expr: SubstExpr, env: &[Ratio]) -> Result<Ratio, EvalErr> {
    match expr {
        SubstExpr::Lit(num, den) => {
            if den == 0 {
                return Err(EvalErr);
            }
            Ok(from_u128_pair(num, den))
        }
        SubstExpr::Var(idx) => {
            if idx >= env.len() {
                return Err(EvalErr);
            }
            let v = &env[idx];
            if is_zero(&v.bottom) {
                return Err(EvalErr);
            }
            Ok(v.clone())
        }
        SubstExpr::Neg(inner) => Ok(-eval_subst(*inner, env)?),
        SubstExpr::Add(left, right) => Ok(eval_subst(*left, env)? + eval_subst(*right, env)?),
        SubstExpr::Sub(left, right) => Ok(eval_subst(*left, env)? - eval_subst(*right, env)?),
        SubstExpr::Mul(left, right) => Ok(eval_subst(*left, env)? * eval_subst(*right, env)?),
        SubstExpr::Div(left, right) => {
            let lv = eval_subst(*left, env)?;
            let rv = eval_subst(*right, env)?;
            match lv.quotient(rv) {
                Ok(q) => Ok(q),
                Err(ZeroDivisor) => Err(EvalErr),
            }
        }
    }
}

/// Check a relation between two parameterized expressions on `env`.
/// Domain errors on either side return `Err` before the truth is decided.
pub fn check_relation_subst(
    lhs: SubstExpr,
    op: RelOp,
    rhs: SubstExpr,
    env: &[Ratio],
) -> Result<bool, EvalErr> {
    let lv = eval_subst(lhs, env)?;
    let rv = eval_subst(rhs, env)?;
    let ord = (lv - rv).cmp_zero();
    Ok(match (op, ord) {
        (RelOp::Eq, Ordering::Equal) => true,
        (RelOp::Ne, Ordering::Less) => true,
        (RelOp::Ne, Ordering::Greater) => true,
        (RelOp::Lt, Ordering::Less) => true,
        (RelOp::Le, Ordering::Less) => true,
        (RelOp::Le, Ordering::Equal) => true,
        (RelOp::Gt, Ordering::Greater) => true,
        (RelOp::Ge, Ordering::Greater) => true,
        (RelOp::Ge, Ordering::Equal) => true,
        _ => false,
    })
}

/// Single-operation missing-value checker for `left op right = result`.
pub fn check_missing(op: ArithOp, left: &Ratio, right: &Ratio, result: &Ratio) -> bool {
    if is_zero(&left.bottom) || is_zero(&right.bottom) || is_zero(&result.bottom) {
        return false;
    }
    match op {
        ArithOp::Add => (left.clone() + right.clone()) == *result,
        ArithOp::Sub => (left.clone() - right.clone()) == *result,
        ArithOp::Mul => (left.clone() * right.clone()) == *result,
        ArithOp::Div => !is_zero(&right.top) && (result.clone() * right.clone()) == *left,
    }
}

#[cfg(test)]
mod tests;
