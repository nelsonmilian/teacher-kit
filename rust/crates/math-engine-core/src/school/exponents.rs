//! Exact power, radical, scientific-notation, Pythagoras, and real-order certificates
//! on exact `Ratio` values.
//!
//! Each checker is a total boolean function: it first refuses zero denominators, then tests
//! exact rational equalities or order bounds built from the proved `order` and `fraction`
//! checkers.
use super::fraction::{from_u128_pair, is_zero, Ratio};
use super::order::{check_abs, check_order, CmpOp};

/// Natural-number power by recursion, so the definition carries a clean induction in Lean.
fn pow_nat(base: &Ratio, exp: u32) -> Ratio {
    if exp == 0 {
        from_u128_pair(1, 1)
    } else {
        base.clone() * pow_nat(base, exp - 1)
    }
}

/// Exact integer power checker:
/// - All fractions are valid; if `exp_neg` or `exp_mag == 0`, then `base != 0`.
/// - If `!exp_neg`: `out = base ^ exp_mag`.
/// - If `exp_neg`: `out * base ^ exp_mag = 1`.
pub fn check_int_pow(base: &Ratio, exp_neg: bool, exp_mag: u32, out: &Ratio) -> bool {
    if is_zero(&base.bottom) || is_zero(&out.bottom) {
        return false;
    }
    if exp_neg {
        if is_zero(&base.top) {
            return false;
        }
        let power = pow_nat(base, exp_mag);
        return (out.clone() * power) == from_u128_pair(1, 1);
    }
    if exp_mag == 0 {
        if is_zero(&base.top) {
            return false;
        }
    }
    let power = pow_nat(base, exp_mag);
    power == *out
}

/// Exact radical simplification / product certificate:
/// True when `a`, `b`, `coeff`, `rem` are valid, all are non-negative, and
/// `a * b = coeff^2 * rem` (so `√a * √b = coeff * √rem` in `ℝ≥0`).
pub fn check_radical_product(a: &Ratio, b: &Ratio, coeff: &Ratio, rem: &Ratio) -> bool {
    if is_zero(&a.bottom)
        || is_zero(&b.bottom)
        || is_zero(&coeff.bottom)
        || is_zero(&rem.bottom)
    {
        return false;
    }
    let zero = from_u128_pair(0, 1);
    if !check_order(a, &zero, CmpOp::Ge)
        || !check_order(b, &zero, CmpOp::Ge)
        || !check_order(coeff, &zero, CmpOp::Ge)
        || !check_order(rem, &zero, CmpOp::Ge)
    {
        return false;
    }
    let coeff_sq = coeff.clone() * coeff.clone();
    (a.clone() * b.clone()) == (coeff_sq * rem.clone())
}

/// Principal square root rational bracketing:
/// True when `radicand`, `lo`, `hi` are valid and non-negative and
/// `lo^2 <= radicand <= hi^2` (so `lo <= √radicand <= hi` in `ℝ`).
pub fn check_sqrt_bracket(radicand: &Ratio, lo: &Ratio, hi: &Ratio) -> bool {
    if is_zero(&radicand.bottom) || is_zero(&lo.bottom) || is_zero(&hi.bottom) {
        return false;
    }
    let zero = from_u128_pair(0, 1);
    if !check_order(radicand, &zero, CmpOp::Ge)
        || !check_order(lo, &zero, CmpOp::Ge)
        || !check_order(hi, &zero, CmpOp::Ge)
    {
        return false;
    }
    let lo_sq = lo.clone() * lo.clone();
    let hi_sq = hi.clone() * hi.clone();
    check_order(&lo_sq, radicand, CmpOp::Le)
        && check_order(radicand, &hi_sq, CmpOp::Le)
}

/// Compare two principal square roots / rational-vs-sqrt order:
/// True when `a`, `b` are valid and non-negative and `a op b` holds
/// (so `√a op √b` holds in `ℝ`).
pub fn check_sqrt_order(a: &Ratio, op: CmpOp, b: &Ratio) -> bool {
    if is_zero(&a.bottom) || is_zero(&b.bottom) {
        return false;
    }
    let zero = from_u128_pair(0, 1);
    if !check_order(a, &zero, CmpOp::Ge) || !check_order(b, &zero, CmpOp::Ge) {
        return false;
    }
    check_order(a, b, op)
}

/// Scientific notation certificate:
/// True when `sig`, `out` are valid, `1 <= |sig| < 10`, and:
/// - If `!exp_neg`: `out = sig * 10^exp_mag`.
/// - If `exp_neg`: `out * 10^exp_mag = sig`.
pub fn check_scientific(sig: &Ratio, exp_neg: bool, exp_mag: u32, out: &Ratio) -> bool {
    if is_zero(&sig.bottom) || is_zero(&out.bottom) {
        return false;
    }
    let abs_sig = if sig.negative {
        -sig.clone()
    } else {
        sig.clone()
    };
    if !check_abs(sig, &abs_sig) {
        return false;
    }
    let one = from_u128_pair(1, 1);
    let ten = from_u128_pair(10, 1);
    if !check_order(&one, &abs_sig, CmpOp::Le) || !check_order(&abs_sig, &ten, CmpOp::Lt) {
        return false;
    }
    let scale = pow_nat(&ten, exp_mag);
    if exp_neg {
        (out.clone() * scale) == *sig
    } else {
        (sig.clone() * scale) == *out
    }
}

/// Pythagorean theorem right-triangle certificate:
/// True when `a`, `b`, `c` are valid, `a > 0`, `b > 0`, `c > 0`, and `a^2 + b^2 == c^2`.
pub fn check_pythagoras(a: &Ratio, b: &Ratio, c: &Ratio) -> bool {
    if is_zero(&a.bottom) || is_zero(&b.bottom) || is_zero(&c.bottom) {
        return false;
    }
    let zero = from_u128_pair(0, 1);
    if !check_order(a, &zero, CmpOp::Gt)
        || !check_order(b, &zero, CmpOp::Gt)
        || !check_order(c, &zero, CmpOp::Gt)
    {
        return false;
    }
    let left = a.clone() * a.clone() + b.clone() * b.clone();
    // Mutation site: negate the final equality (or drop the `c > 0` guard) to break the
    // Pythagorean certificate while keeping the type and total function shape.
    let right = c.clone() * c.clone();
    left == right
}

#[cfg(test)]
mod tests;
