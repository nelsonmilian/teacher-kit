//! Order, equivalence, and absolute value checks for exact fractions.
use super::fraction::{is_zero, Ratio};
use super::Scalar;
use core::cmp::Ordering;

#[derive(Clone, Copy, Eq, PartialEq)]
pub enum CmpOp {
    Eq,
    Ne,
    Lt,
    Le,
    Gt,
    Ge,
}

/// True when both fractions have nonzero denominators and `a` compares to `b` as `expected`.
pub fn check_ordering(a: &Ratio, b: &Ratio, expected: Ordering) -> bool {
    if is_zero(&a.bottom) || is_zero(&b.bottom) {
        return false;
    }
    let diff = a.clone() - b.clone();
    let ord = diff.cmp_zero();
    match (ord, expected) {
        (Ordering::Less, Ordering::Less) => true,
        (Ordering::Equal, Ordering::Equal) => true,
        (Ordering::Greater, Ordering::Greater) => true,
        _ => false,
    }
}

/// True when both fractions have nonzero denominators and `a` compares to `b` as `op` requires.
pub fn check_order(a: &Ratio, b: &Ratio, op: CmpOp) -> bool {
    if is_zero(&a.bottom) || is_zero(&b.bottom) {
        return false;
    }
    let diff = a.clone() - b.clone();
    let ord = diff.cmp_zero();
    // Mutation site: change the `Le` arm to `matches!(ord, Ordering::Less | Ordering::Greater)`
    // or drop `Ordering::Equal` from it to break the less-or-equal check.
    match op {
        CmpOp::Eq => matches!(ord, Ordering::Equal),
        CmpOp::Ne => matches!(ord, Ordering::Less | Ordering::Greater),
        CmpOp::Lt => matches!(ord, Ordering::Less),
        CmpOp::Le => matches!(ord, Ordering::Less | Ordering::Equal),
        CmpOp::Gt => matches!(ord, Ordering::Greater),
        CmpOp::Ge => matches!(ord, Ordering::Greater | Ordering::Equal),
    }
}

/// True when both fractions have nonzero denominators and represent the same value,
/// including unreduced representations such as `2/4` and `3/6`.
pub fn check_equiv(a: &Ratio, b: &Ratio) -> bool {
    if is_zero(&a.bottom) || is_zero(&b.bottom) {
        return false;
    }
    *a == *b
}

/// True when both fractions have nonzero denominators and `out` is the absolute value of `a`.
pub fn check_abs(a: &Ratio, out: &Ratio) -> bool {
    if is_zero(&a.bottom) || is_zero(&out.bottom) {
        return false;
    }
    let ord = a.cmp_zero();
    // Mutation site: change the `Less` arm to `Ordering::Less => *a == *out`
    // to drop the sign flip and break absolute value for negative inputs.
    match ord {
        Ordering::Less => (-a.clone()) == *out,
        Ordering::Equal | Ordering::Greater => *a == *out,
    }
}

#[cfg(test)]
mod tests;
