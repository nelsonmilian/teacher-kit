//! Compound sets, sequences, finance, function tables, and affine models.
use super::fraction::{from_u128_pair, is_zero, Ratio};
use super::order::{check_order, CmpOp};

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum SetOp {
    Union,
    Intersect,
    Diff,
}

/// r raised to the natural power k.
fn pow_ratio(r: &Ratio, k: u32) -> Ratio {
    if k == 0 {
        from_u128_pair(1, 1)
    } else {
        r.clone() * pow_ratio(r, k - 1)
    }
}

/// True when every fraction in the slice has a nonzero denominator.
fn all_valid(xs: &[Ratio]) -> bool {
    if xs.is_empty() {
        return true;
    }
    if is_zero(&xs[0].bottom) {
        return false;
    }
    all_valid(&xs[1..])
}

/// True when x0, y0 and every pair in the two equal-length slices agree with
/// single-valuedness on x0.
fn pair_consistent(x0: &Ratio, y0: &Ratio, xs: &[Ratio], ys: &[Ratio]) -> bool {
    if xs.is_empty() {
        return true;
    }
    let x = &xs[0];
    let y = &ys[0];
    if x0.clone() == x.clone() && !(y0.clone() == y.clone()) {
        return false;
    }
    pair_consistent(x0, y0, &xs[1..], &ys[1..])
}

/// True when no two entries in the table have equal x and different y.
fn table_consistent(xs: &[Ratio], ys: &[Ratio]) -> bool {
    if xs.is_empty() {
        return true;
    }
    if !pair_consistent(&xs[0], &ys[0], &xs[1..], &ys[1..]) {
        return false;
    }
    table_consistent(&xs[1..], &ys[1..])
}

/// Bounded interval membership check (`compound`):
/// True when lo, hi, x are valid and:
/// - `lo < x` (if !lo_inc) or `lo <= x` (if lo_inc)
/// - `x < hi` (if !hi_inc) or `x <= hi` (if hi_inc)
/// Returns `Ok(in_interval)` or `Err(())` if any fraction has zero denominator.
pub fn check_interval_mem(
    lo: &Ratio,
    lo_inc: bool,
    hi: &Ratio,
    hi_inc: bool,
    x: &Ratio,
) -> Result<bool, ()> {
    if is_zero(&lo.bottom) || is_zero(&hi.bottom) || is_zero(&x.bottom) {
        return Err(());
    }
    let low_ok = if lo_inc {
        check_order(lo, x, CmpOp::Le)
    } else {
        check_order(lo, x, CmpOp::Lt)
    };
    let high_ok = if hi_inc {
        check_order(x, hi, CmpOp::Le)
    } else {
        check_order(x, hi, CmpOp::Lt)
    };
    Ok(low_ok && high_ok)
}

/// Compound set operation truth check (`compound`):
/// True when `result == match op { Union => a || b, Intersect => a && b, Diff => a && !b }`.
pub fn check_compound_op(op: SetOp, in_a: bool, in_b: bool, result: bool) -> bool {
    let expected = match op {
        SetOp::Union => in_a || in_b,
        SetOp::Intersect => in_a && in_b,
        SetOp::Diff => in_a && !in_b,
    };
    result == expected
}

/// Arithmetic sequence term & sum certificate (`sequence`):
/// True when a0, d, term, sum are valid, `term == a0 + n * d`, and
/// `2 * sum == (n + 1) * (a0 + term)` (n is 0-based index, so n+1 terms: a0..an).
pub fn check_arith_seq(a0: &Ratio, d: &Ratio, n: u32, term: &Ratio, sum: &Ratio) -> bool {
    if is_zero(&a0.bottom)
        || is_zero(&d.bottom)
        || is_zero(&term.bottom)
        || is_zero(&sum.bottom)
    {
        return false;
    }
    let n_ratio = from_u128_pair(n as u128, 1);
    let n_plus_one = from_u128_pair(1, 1) + n_ratio.clone();
    let expected_term = a0.clone() + n_ratio * d.clone();
    let twice_sum = from_u128_pair(2, 1) * sum.clone();
    let endpoints = n_plus_one * (a0.clone() + term.clone());
    (term.clone() == expected_term) && (twice_sum == endpoints)
}

/// Geometric sequence term & sum certificate (`sequence`):
/// Using recursive `pow_ratio(r, k)`:
/// True when a0, r, term, sum are valid, `term == a0 * r^n`, and:
/// - if `r == 1`: `sum == (n + 1) * a0`
/// - if `!(r == 1)`: `sum * (1 - r) == a0 * (1 - r^(n + 1))`.
pub fn check_geom_seq(a0: &Ratio, r: &Ratio, n: u32, term: &Ratio, sum: &Ratio) -> bool {
    if is_zero(&a0.bottom)
        || is_zero(&r.bottom)
        || is_zero(&term.bottom)
        || is_zero(&sum.bottom)
    {
        return false;
    }
    let one = from_u128_pair(1, 1);
    let r_n = pow_ratio(r, n);
    let expected_term = a0.clone() * r_n.clone();
    if !(term.clone() == expected_term) {
        return false;
    }
    if r.clone() == one {
        let n_plus_one = from_u128_pair(1, 1) + from_u128_pair(n as u128, 1);
        sum.clone() == n_plus_one * a0.clone()
    } else {
        let r_n1 = r_n * r.clone();
        (sum.clone() * (one.clone() - r.clone())) == (a0.clone() * (one - r_n1))
    }
}

/// Simple interest certificate (`finance`):
/// True when principal, rate, time, interest, amount are valid,
/// principal >= 0, rate >= 0, time >= 0,
/// `interest == principal * rate * time`, and `amount == principal + interest`.
pub fn check_simple_interest(
    principal: &Ratio,
    rate: &Ratio,
    time: &Ratio,
    interest: &Ratio,
    amount: &Ratio,
) -> bool {
    if is_zero(&principal.bottom)
        || is_zero(&rate.bottom)
        || is_zero(&time.bottom)
        || is_zero(&interest.bottom)
        || is_zero(&amount.bottom)
    {
        return false;
    }
    let zero = from_u128_pair(0, 1);
    if !check_order(principal, &zero, CmpOp::Ge) {
        return false;
    }
    if !check_order(rate, &zero, CmpOp::Ge) {
        return false;
    }
    if !check_order(time, &zero, CmpOp::Ge) {
        return false;
    }
    let expected_interest = principal.clone() * rate.clone() * time.clone();
    let expected_amount = principal.clone() + interest.clone();
    (interest.clone() == expected_interest) && (amount.clone() == expected_amount)
}

/// Compound interest certificate (`finance`):
/// Given per-period growth factor `factor = 1 + rate / periods_per_year` (`factor > 0`)
/// and total compounding periods `periods: u32`:
/// True when principal, factor, amount are valid, principal >= 0, factor > 0,
/// and `amount == principal * factor^periods`.
pub fn check_compound_interest(
    principal: &Ratio,
    factor: &Ratio,
    periods: u32,
    amount: &Ratio,
) -> bool {
    if is_zero(&principal.bottom) || is_zero(&factor.bottom) || is_zero(&amount.bottom) {
        return false;
    }
    let zero = from_u128_pair(0, 1);
    if !check_order(principal, &zero, CmpOp::Ge) {
        return false;
    }
    if !check_order(factor, &zero, CmpOp::Gt) {
        return false;
    }
    let expected_amount = principal.clone() * pow_ratio(factor, periods);
    amount.clone() == expected_amount
}

/// Function table single-valuedness & average rate of change (`function`):
/// `check_function_table(xs, ys)`: True when `xs.len() == ys.len()`, all entries valid,
/// and for every `i, j`: `xs[i] == xs[j] -> ys[i] == ys[j]`.
pub fn check_function_table(xs: &[Ratio], ys: &[Ratio]) -> bool {
    if xs.len() != ys.len() {
        return false;
    }
    if !all_valid(xs) || !all_valid(ys) {
        return false;
    }
    table_consistent(xs, ys)
}

/// Average rate of change of a function between (x1, y1) and (x2, y2) (`function`):
/// True when all 5 valid, x1 != x2, and y2 - y1 == rate * (x2 - x1).
pub fn check_avg_rate(
    x1: &Ratio,
    y1: &Ratio,
    x2: &Ratio,
    y2: &Ratio,
    rate: &Ratio,
) -> bool {
    if is_zero(&x1.bottom)
        || is_zero(&y1.bottom)
        || is_zero(&x2.bottom)
        || is_zero(&y2.bottom)
        || is_zero(&rate.bottom)
    {
        return false;
    }
    if x1.clone() == x2.clone() {
        return false;
    }
    let delta_y = y2.clone() - y1.clone();
    let delta_x = x2.clone() - x1.clone();
    delta_y == rate.clone() * delta_x
}

/// Structured linear-model expression certificate (`express`):
/// True when rate, x, base, total are valid and `total == rate * x + base`.
pub fn check_affine_model(rate: &Ratio, x: &Ratio, base: &Ratio, total: &Ratio) -> bool {
    if is_zero(&rate.bottom)
        || is_zero(&x.bottom)
        || is_zero(&base.bottom)
        || is_zero(&total.bottom)
    {
        return false;
    }
    let expected = rate.clone() * x.clone() + base.clone();
    total.clone() == expected
}

#[cfg(test)]
mod tests;
