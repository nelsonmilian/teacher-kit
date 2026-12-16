//! Frequency, summary statistics, probability, and combinatorics certificates on exact `Ratio` values.
//!
//! Every checker is a total boolean function. It first refuses zero denominators (and bad
//! counts or factorials), then tests an exact cross-multiplied equality or relational chain.
use super::fraction::{from_u128_pair, is_zero, Ratio};
use super::order::{check_order, CmpOp};

/// True when every fraction in `data` has a nonzero denominator.
fn all_valid(data: &[Ratio]) -> bool {
    if data.is_empty() {
        return true;
    }
    if is_zero(&data[0].bottom) {
        return false;
    }
    all_valid(&data[1..])
}

/// Sum of `data` added onto `acc`.
fn sum_ratios(data: &[Ratio], acc: Ratio) -> Option<Ratio> {
    if data.is_empty() {
        return Some(acc);
    }
    let next = acc + data[0].clone();
    sum_ratios(&data[1..], next)
}

/// Sum of `(x - mean)^2` over `data`, added onto `acc`.
fn sum_sq_dev(data: &[Ratio], mean: &Ratio, acc: Ratio) -> Option<Ratio> {
    if data.is_empty() {
        return Some(acc);
    }
    let diff = data[0].clone() - mean.clone();
    let next = acc + (diff.clone() * diff);
    sum_sq_dev(&data[1..], mean, next)
}

/// True when every entry has a nonzero denominator and `s` is non-decreasing.
fn is_sorted_valid(s: &[Ratio]) -> bool {
    if s.is_empty() {
        return true;
    }
    if is_zero(&s[0].bottom) {
        return false;
    }
    if s.len() > 1 {
        if !check_order(&s[0], &s[1], CmpOp::Le) {
            return false;
        }
    }
    is_sorted_valid(&s[1..])
}

/// `n!` as `u128`, or `None` when the product overflows.
fn factorial_u128(n: u32) -> Option<u128> {
    if n > 34 {
        return None;
    }
    if n == 0 {
        return Some(1);
    }
    let Some(prev) = factorial_u128(n - 1) else {
        return None;
    };
    prev.checked_mul(n as u128)
}

/// Relative frequency certificate:
/// True when `total > 0`, `count <= total`, `rel_freq` is valid, and
/// `rel_freq * total == count`.
pub fn check_relative_freq(count: u128, total: u128, rel_freq: &Ratio) -> bool {
    if total == 0 || count > total || is_zero(&rel_freq.bottom) {
        return false;
    }
    (rel_freq.clone() * from_u128_pair(total, 1)) == from_u128_pair(count, 1)
}

/// Exact arithmetic mean certificate:
/// True when `data` is non-empty, every entry and `mean` are valid,
/// and `(data.len() as u128) * mean == sum(data)`.
pub fn check_mean(data: &[Ratio], mean: &Ratio) -> bool {
    if data.is_empty() || is_zero(&mean.bottom) || !all_valid(data) {
        return false;
    }
    // Mutation site: change the final `==` to `!=` in
    // `(n * mean.clone()) == acc` to invert the mean certificate and break every
    // valid mean assertion in the unit tests.
    let acc = match sum_ratios(data, from_u128_pair(0, 1)) {
        Some(total) => total,
        None => return false,
    };
    let n = from_u128_pair(data.len() as u128, 1);
    (n * mean.clone()) == acc
}

/// Exact variance certificate (population: denom = n; sample: denom = n - 1):
/// True when `denom > 0`, every entry of `data`, `mean`, and `var` are valid,
/// and `denom * var == sum((data[i] - mean)^2)`.
pub fn check_variance(data: &[Ratio], mean: &Ratio, denom: u128, var: &Ratio) -> bool {
    if denom == 0 || is_zero(&mean.bottom) || is_zero(&var.bottom) || !all_valid(data) {
        return false;
    }
    let acc = match sum_sq_dev(data, mean, from_u128_pair(0, 1)) {
        Some(total) => total,
        None => return false,
    };
    (from_u128_pair(denom, 1) * var.clone()) == acc
}

/// Sorted-slice median certificate:
/// True when `sorted` is non-empty, every entry and `median` are valid,
/// `sorted` is non-decreasing (`sorted[i] <= sorted[i+1]`), and:
/// - if `sorted.len() % 2 == 1`: `median == sorted[mid]`
/// - if `sorted.len() % 2 == 0`: `2 * median == sorted[mid - 1] + sorted[mid]`.
pub fn check_sorted_median(sorted: &[Ratio], median: &Ratio) -> bool {
    if sorted.is_empty() || is_zero(&median.bottom) {
        return false;
    }
    if !is_sorted_valid(sorted) {
        return false;
    }
    let n = sorted.len();
    let mid = n / 2;
    if n % 2 == 1 {
        sorted[mid] == *median
    } else {
        (from_u128_pair(2, 1) * median.clone())
            == (sorted[mid - 1].clone() + sorted[mid].clone())
    }
}

/// Probability event & complement certificate:
/// True when `total > 0`, `favorable <= total`, `p` and `p_comp` are valid,
/// `p * total == favorable`, and `p + p_comp == 1` (which also forces `0 <= p <= 1`).
pub fn check_prob_event(
    favorable: u128,
    total: u128,
    p: &Ratio,
    p_comp: &Ratio,
) -> bool {
    if total == 0 || favorable > total || is_zero(&p.bottom) || is_zero(&p_comp.bottom) {
        return false;
    }
    let one = from_u128_pair(1, 1);
    ((p.clone() * from_u128_pair(total, 1)) == from_u128_pair(favorable, 1))
        && ((p.clone() + p_comp.clone()) == one)
}

/// Conditional probability & independence certificate:
/// True when p_a, p_b, p_ab, p_a_given_b are valid, `0 < p_b <= 1`, `0 <= p_a <= 1`,
/// `0 <= p_ab <= p_b`, `p_a_given_b * p_b == p_ab`, and `independent == (p_ab == p_a * p_b)`.
pub fn check_cond_prob(
    p_a: &Ratio,
    p_b: &Ratio,
    p_ab: &Ratio,
    p_a_given_b: &Ratio,
    independent: bool,
) -> bool {
    if is_zero(&p_a.bottom)
        || is_zero(&p_b.bottom)
        || is_zero(&p_ab.bottom)
        || is_zero(&p_a_given_b.bottom)
    {
        return false;
    }
    let zero = from_u128_pair(0, 1);
    let one = from_u128_pair(1, 1);
    if !check_order(&zero, p_b, CmpOp::Lt) {
        return false;
    }
    if !check_order(p_b, &one, CmpOp::Le) {
        return false;
    }
    if !check_order(&zero, p_a, CmpOp::Le) {
        return false;
    }
    if !check_order(p_a, &one, CmpOp::Le) {
        return false;
    }
    if !check_order(&zero, p_ab, CmpOp::Le) {
        return false;
    }
    // Mutation site: change `check_order(p_ab, p_b, CmpOp::Le)` to `CmpOp::Lt`
    // to reject valid conditional probabilities where `p_ab == p_b`.
    if !check_order(p_ab, p_b, CmpOp::Le) {
        return false;
    }
    if !((p_a_given_b.clone() * p_b.clone()) == *p_ab) {
        return false;
    }
    independent == (*p_ab == (p_a.clone() * p_b.clone()))
}

/// Exact factorial certificate on u128: `fact == n!` (computed recursively via checked_mul).
pub fn check_factorial(n: u32, fact: u128) -> bool {
    match factorial_u128(n) {
        Some(value) => value == fact,
        None => false,
    }
}

/// Exact permutation & combination certificate on u128:
/// Checks `k <= n`, `fact_n == n!`, `fact_nk == (n - k)!`, `fact_k == k!`,
/// `perm.checked_mul(fact_nk) == Some(fact_n)` (via `match`), and
/// `comb.checked_mul(fact_k) == Some(perm)` (via `match`).
pub fn check_perm_comb(
    n: u32,
    k: u32,
    fact_n: u128,
    fact_nk: u128,
    fact_k: u128,
    perm: u128,
    comb: u128,
) -> bool {
    if k > n {
        return false;
    }
    if !check_factorial(n, fact_n)
        || !check_factorial(n - k, fact_nk)
        || !check_factorial(k, fact_k)
    {
        return false;
    }
    match perm.checked_mul(fact_nk) {
        Some(product) => {
            if product != fact_n {
                return false;
            }
        }
        None => return false,
    }
    match comb.checked_mul(fact_k) {
        Some(product) => product == perm,
        None => false,
    }
}

#[cfg(test)]
mod tests;
