//! Ratio, rate, percent, and rounding certificates on exact `Ratio` values.
//!
//! Each checker is a total boolean function: it first refuses zero denominators (and zero
//! divisors where required), then tests an exact cross-multiplied equality or a rounding bound.
use super::fraction::{from_u128_pair, is_zero, Ratio};
use super::Scalar;
use core::cmp::Ordering;

/// True when all four fractions have nonzero denominators, `b` and `d` are nonzero, and
/// `a : b = c : d` (that is, `a * d = c * b`).
pub fn check_proportion(a: &Ratio, b: &Ratio, c: &Ratio, d: &Ratio) -> bool {
    if is_zero(&a.bottom)
        || is_zero(&b.bottom)
        || is_zero(&c.bottom)
        || is_zero(&d.bottom)
        || is_zero(&b.top)
        || is_zero(&d.top)
    {
        return false;
    }
    (a.clone() * d.clone()) == (c.clone() * b.clone())
}

/// True when all three fractions have nonzero denominators, `den` is nonzero, and
/// `rate = num / den` (that is, `rate * den = num`).
pub fn check_unit_rate(num: &Ratio, den: &Ratio, rate: &Ratio) -> bool {
    if is_zero(&num.bottom) || is_zero(&den.bottom) || is_zero(&rate.bottom) || is_zero(&den.top) {
        return false;
    }
    (rate.clone() * den.clone()) == *num
}

/// True when all three fractions have nonzero denominators, `whole` is nonzero, and
/// `part / whole = rate / 100` (that is, `part * 100 = whole * rate`).
pub fn check_percent(part: &Ratio, whole: &Ratio, rate: &Ratio) -> bool {
    if is_zero(&part.bottom)
        || is_zero(&whole.bottom)
        || is_zero(&rate.bottom)
        || is_zero(&whole.top)
    {
        return false;
    }
    let hundred = from_u128_pair(100, 1);
    (part.clone() * hundred) == (whole.clone() * rate.clone())
}

/// True when `out` is `k * step` for the signed integer `k = (k_neg, k_mag)` with `step > 0`,
/// and `out` is the half-away-from-zero rounding of `x` to a multiple of `step`.
pub fn check_round_half_away(
    x: &Ratio,
    step: &Ratio,
    k_neg: bool,
    k_mag: u128,
    out: &Ratio,
) -> bool {
    if is_zero(&x.bottom) || is_zero(&step.bottom) || is_zero(&out.bottom) {
        return false;
    }
    if !matches!(step.cmp_zero(), Ordering::Greater) {
        return false;
    }
    let mut k = from_u128_pair(k_mag, 1);
    if k_neg {
        k = -k;
    }
    if !((k * step.clone()) == *out) {
        return false;
    }
    let half = step.clone() * from_u128_pair(1, 2);
    let diff = x.clone() - out.clone();
    let lo = diff.clone() + half.clone();
    let hi = half - diff;
    match x.cmp_zero() {
        Ordering::Less => {
            matches!(lo.cmp_zero(), Ordering::Greater)
                && !matches!(hi.cmp_zero(), Ordering::Less)
        }
        Ordering::Equal | Ordering::Greater => {
            !matches!(lo.cmp_zero(), Ordering::Less)
                && matches!(hi.cmp_zero(), Ordering::Greater)
        }
    }
}

#[cfg(test)]
mod tests;
