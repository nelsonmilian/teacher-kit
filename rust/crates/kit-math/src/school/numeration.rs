//! Place value, representation, count, and partition checkers for exact school arithmetic.
use super::fraction::{from_u128_pair, is_zero, Ratio};

/// Evaluate base-10 digits given least-significant first.
fn eval_base10(digits_lsb: &[u8], place: u128, acc: u128) -> Option<u128> {
    if digits_lsb.is_empty() {
        return Some(acc);
    }
    let d = digits_lsb[0];
    if d > 9 {
        return None;
    }
    let Some(term) = (d as u128).checked_mul(place) else {
        return None;
    };
    let Some(next_acc) = acc.checked_add(term) else {
        return None;
    };
    if digits_lsb.len() == 1 {
        return Some(next_acc);
    }
    let Some(next_place) = place.checked_mul(10) else {
        return None;
    };
    eval_base10(&digits_lsb[1..], next_place, next_acc)
}

/// True when `digits_lsb` expands in base 10 to `out`.
pub fn check_place_value(digits_lsb: &[u8], out: u128) -> bool {
    match eval_base10(digits_lsb, 1, 0) {
        Some(v) => v == out,
        None => false,
    }
}

/// True when `±(whole + num/den) = out` with a proper fraction and a valid output denominator.
pub fn check_mixed_number(
    negative: bool,
    whole: u128,
    num: u128,
    den: u128,
    out: &Ratio,
) -> bool {
    if den == 0 || num >= den || is_zero(&out.bottom) {
        return false;
    }
    let w = from_u128_pair(whole, 1);
    let f = from_u128_pair(num, den);
    let sum = w + f;
    let expected = if negative { -sum } else { sum };
    expected == *out
}

/// `10^exp` when it fits in `u128`.
fn pow10_u128(exp: u8) -> Option<u128> {
    if exp == 0 {
        return Some(1);
    }
    let Some(prev) = pow10_u128(exp - 1) else {
        return None;
    };
    prev.checked_mul(10)
}

/// True when `±digits / 10^scale = out` and `out` has a nonzero denominator.
pub fn check_decimal_rep(negative: bool, digits: u128, scale: u8, out: &Ratio) -> bool {
    if is_zero(&out.bottom) {
        return false;
    }
    let Some(den) = pow10_u128(scale) else {
        return false;
    };
    let mag = from_u128_pair(digits, den);
    let expected = if negative { -mag } else { mag };
    expected == *out
}

/// Sum a slice of counts with checked addition.
fn sum_slice(groups: &[u128], acc: u128) -> Option<u128> {
    if groups.is_empty() {
        return Some(acc);
    }
    let Some(next) = acc.checked_add(groups[0]) else {
        return None;
    };
    sum_slice(&groups[1..], next)
}

/// True when the sum of `groups` equals `total`.
pub fn check_count_sum(groups: &[u128], total: u128) -> bool {
    match sum_slice(groups, 0) {
        Some(v) => v == total,
        None => false,
    }
}

/// True when `total` divided into `parts` equal shares gives `share`.
pub fn check_partition(total: &Ratio, parts: u128, share: &Ratio) -> bool {
    if parts == 0 || is_zero(&total.bottom) || is_zero(&share.bottom) {
        return false;
    }
    (share.clone() * from_u128_pair(parts, 1)) == *total
}

#[cfg(test)]
mod tests;
