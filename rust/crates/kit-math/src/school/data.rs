//! Association, inference, and data plotting scale checkers for exact school math.
use core::cmp::Ordering;

use super::fraction::{from_u128_pair, is_zero, Ratio};
use super::order::{check_order, CmpOp};
use super::Scalar;

/// True when every fraction in `xs` has a nonzero denominator.
fn all_valid(xs: &[Ratio]) -> bool {
    if xs.is_empty() {
        return true;
    }
    !is_zero(&xs[0].bottom) && all_valid(&xs[1..])
}

/// The sum of all fractions in `xs`.
fn sum_ratios(xs: &[Ratio]) -> Ratio {
    if xs.is_empty() {
        return from_u128_pair(0, 1);
    }
    xs[0].clone() + sum_ratios(&xs[1..])
}

/// `Σ (xs[i] - xm)^2`.
fn sxx_ratios(xs: &[Ratio], xm: &Ratio) -> Ratio {
    if xs.is_empty() {
        return from_u128_pair(0, 1);
    }
    let d = xs[0].clone() - xm.clone();
    d.clone() * d + sxx_ratios(&xs[1..], xm)
}

/// `Σ (xs[i] - xm) * (ys[i] - ym)`.
fn sxy_ratios(xs: &[Ratio], ys: &[Ratio], xm: &Ratio, ym: &Ratio) -> Ratio {
    if xs.is_empty() {
        return from_u128_pair(0, 1);
    }
    let dx = xs[0].clone() - xm.clone();
    let dy = ys[0].clone() - ym.clone();
    dx * dy + sxy_ratios(&xs[1..], &ys[1..], xm, ym)
}

/// Single-point linear regression residual certificate:
/// True when all 5 fractions are valid and residual = y - (slope * x + intercept).
pub fn check_residual(
    x: &Ratio,
    y: &Ratio,
    slope: &Ratio,
    intercept: &Ratio,
    residual: &Ratio,
) -> bool {
    if is_zero(&x.bottom)
        || is_zero(&y.bottom)
        || is_zero(&slope.bottom)
        || is_zero(&intercept.bottom)
        || is_zero(&residual.bottom)
    {
        return false;
    }
    let predicted = slope.clone() * x.clone() + intercept.clone();
    (y.clone() - predicted) == *residual
}

/// Exact ordinary least-squares (LSRL) normal-equations certificate.
pub fn check_lsrl(
    xs: &[Ratio],
    ys: &[Ratio],
    x_bar: &Ratio,
    y_bar: &Ratio,
    slope: &Ratio,
    intercept: &Ratio,
) -> bool {
    if xs.is_empty() || xs.len() != ys.len() {
        return false;
    }
    if is_zero(&x_bar.bottom)
        || is_zero(&y_bar.bottom)
        || is_zero(&slope.bottom)
        || is_zero(&intercept.bottom)
    {
        return false;
    }
    if !all_valid(xs) || !all_valid(ys) {
        return false;
    }
    let n = from_u128_pair(xs.len() as u128, 1);
    if !((n.clone() * x_bar.clone()) == sum_ratios(xs)) {
        return false;
    }
    if !((n.clone() * y_bar.clone()) == sum_ratios(ys)) {
        return false;
    }
    let sxx = sxx_ratios(xs, x_bar);
    let sxy = sxy_ratios(xs, ys, x_bar, y_bar);
    if !matches!(sxx.cmp_zero(), Ordering::Greater) {
        return false;
    }
    if !((slope.clone() * sxx) == sxy) {
        return false;
    }
    *y_bar == (slope.clone() * x_bar.clone() + intercept.clone())
}

/// Sample-proportion confidence interval and population scaling certificate.
pub fn check_sample_inference(
    sample_k: u128,
    sample_n: u128,
    pop_size: u128,
    p_hat: &Ratio,
    margin: &Ratio,
    lo: &Ratio,
    hi: &Ratio,
    pop_est: &Ratio,
) -> bool {
    if sample_n == 0 || sample_k > sample_n {
        return false;
    }
    if is_zero(&p_hat.bottom)
        || is_zero(&margin.bottom)
        || is_zero(&lo.bottom)
        || is_zero(&hi.bottom)
        || is_zero(&pop_est.bottom)
    {
        return false;
    }
    let n = from_u128_pair(sample_n, 1);
    let k = from_u128_pair(sample_k, 1);
    if !((p_hat.clone() * n.clone()) == k) {
        return false;
    }
    if matches!(margin.cmp_zero(), Ordering::Less) {
        return false;
    }
    if !(*lo == (p_hat.clone() - margin.clone())) {
        return false;
    }
    if !(*hi == (p_hat.clone() + margin.clone())) {
        return false;
    }
    (pop_est.clone() * n) == (k * from_u128_pair(pop_size, 1))
}

/// True when every value has a nonzero denominator and lies within `[min_val, max_val]`.
fn values_in_range(values: &[Ratio], min_val: &Ratio, max_val: &Ratio) -> bool {
    if values.is_empty() {
        return true;
    }
    let v = &values[0];
    if is_zero(&v.bottom) {
        return false;
    }
    check_order(min_val, v, CmpOp::Le)
        && check_order(v, max_val, CmpOp::Le)
        && values_in_range(&values[1..], min_val, max_val)
}

/// Chart / axis scale and data-range certificate.
pub fn check_plot_axis(
    min_val: &Ratio,
    max_val: &Ratio,
    step: &Ratio,
    ticks: u128,
    values: &[Ratio],
) -> bool {
    if ticks == 0 {
        return false;
    }
    if is_zero(&min_val.bottom) || is_zero(&max_val.bottom) || is_zero(&step.bottom) {
        return false;
    }
    if !matches!(step.cmp_zero(), Ordering::Greater) {
        return false;
    }
    if !((min_val.clone() + from_u128_pair(ticks, 1) * step.clone()) == *max_val) {
        return false;
    }
    values_in_range(values, min_val, max_val)
}

/// Sum a slice of counts with checked addition.
fn sum_bins(bins: &[u128], acc: u128) -> Option<u128> {
    if bins.is_empty() {
        return Some(acc);
    }
    let Some(next) = acc.checked_add(bins[0]) else {
        return None;
    };
    sum_bins(&bins[1..], next)
}

/// Histogram / bar-chart bin conservation certificate.
pub fn check_bin_counts(bins: &[u128], total: u128) -> bool {
    match sum_bins(bins, 0) {
        Some(v) => v == total,
        None => false,
    }
}

#[cfg(test)]
mod tests;
