use super::{
    check_bin_counts, check_histogram, check_lsrl, check_plot_axis, check_residual,
    check_sample_inference,
};
use crate::school::fraction::{from_u128_pair, Ratio};

fn invalid() -> Ratio {
    Ratio { negative: false, top: vec![3], bottom: vec![0] }
}

#[test]
fn residual_accepts_positive_negative_and_zero_residuals() {
    // slope 3/2, intercept 2/3 at x = 2: predicted 11/3, y = 4, residual 1/3.
    assert!(check_residual(
        &from_u128_pair(2, 1),
        &from_u128_pair(4, 1),
        &from_u128_pair(3, 2),
        &from_u128_pair(2, 3),
        &from_u128_pair(1, 3),
    ));
    // at x = 1: predicted 3/2 + 2/3 = 13/6, y = 2, residual -1/6.
    let neg = -from_u128_pair(1, 6);
    assert!(check_residual(
        &from_u128_pair(1, 1),
        &from_u128_pair(2, 1),
        &from_u128_pair(3, 2),
        &from_u128_pair(2, 3),
        &neg,
    ));
    // on the line: x = 2, y = 11/3, residual 0.
    assert!(check_residual(
        &from_u128_pair(2, 1),
        &from_u128_pair(11, 3),
        &from_u128_pair(3, 2),
        &from_u128_pair(2, 3),
        &from_u128_pair(0, 1),
    ));
    assert!(!check_residual(
        &from_u128_pair(2, 1),
        &from_u128_pair(4, 1),
        &from_u128_pair(3, 2),
        &from_u128_pair(2, 3),
        &from_u128_pair(2, 3),
    ));
}

#[test]
fn residual_rejects_zero_denominators() {
    let ok = from_u128_pair(1, 2);
    let inv = invalid();
    assert!(!check_residual(&inv, &ok, &ok, &ok, &ok));
    assert!(!check_residual(&ok, &inv, &ok, &ok, &ok));
    assert!(!check_residual(&ok, &ok, &inv, &ok, &ok));
    assert!(!check_residual(&ok, &ok, &ok, &inv, &ok));
    assert!(!check_residual(&ok, &ok, &ok, &ok, &inv));
}

#[test]
fn lsrl_accepts_exact_fit_on_three_points() {
    // [(1, 2), (2, 4), (3, 5)]: x_bar = 2, y_bar = 11/3, slope = 3/2, intercept = 2/3.
    let xs = [from_u128_pair(1, 1), from_u128_pair(2, 1), from_u128_pair(3, 1)];
    let ys = [from_u128_pair(2, 1), from_u128_pair(4, 1), from_u128_pair(5, 1)];
    assert!(check_lsrl(
        &xs,
        &ys,
        &from_u128_pair(2, 1),
        &from_u128_pair(11, 3),
        &from_u128_pair(3, 2),
        &from_u128_pair(2, 3),
    ));
}

#[test]
fn lsrl_rejects_wrong_parameters_constant_x_and_bad_shapes() {
    let xs = [from_u128_pair(1, 1), from_u128_pair(2, 1), from_u128_pair(3, 1)];
    let ys = [from_u128_pair(2, 1), from_u128_pair(4, 1), from_u128_pair(5, 1)];
    // wrong slope
    assert!(!check_lsrl(
        &xs,
        &ys,
        &from_u128_pair(2, 1),
        &from_u128_pair(11, 3),
        &from_u128_pair(1, 1),
        &from_u128_pair(2, 3),
    ));
    // wrong y_bar
    assert!(!check_lsrl(
        &xs,
        &ys,
        &from_u128_pair(2, 1),
        &from_u128_pair(3, 1),
        &from_u128_pair(3, 2),
        &from_u128_pair(2, 3),
    ));
    // wrong intercept
    assert!(!check_lsrl(
        &xs,
        &ys,
        &from_u128_pair(2, 1),
        &from_u128_pair(11, 3),
        &from_u128_pair(3, 2),
        &from_u128_pair(1, 3),
    ));
    // constant x: sxx == 0, rejected even when the line matches.
    let xs_same = [from_u128_pair(1, 1), from_u128_pair(1, 1), from_u128_pair(1, 1)];
    assert!(!check_lsrl(
        &xs_same,
        &ys,
        &from_u128_pair(1, 1),
        &from_u128_pair(11, 3),
        &from_u128_pair(0, 1),
        &from_u128_pair(11, 3),
    ));
    // empty and mismatched lengths
    let empty: [Ratio; 0] = [];
    assert!(!check_lsrl(
        &empty,
        &empty,
        &from_u128_pair(0, 1),
        &from_u128_pair(0, 1),
        &from_u128_pair(0, 1),
        &from_u128_pair(0, 1),
    ));
    let ys_short = [from_u128_pair(2, 1), from_u128_pair(4, 1)];
    assert!(!check_lsrl(
        &xs,
        &ys_short,
        &from_u128_pair(2, 1),
        &from_u128_pair(11, 3),
        &from_u128_pair(3, 2),
        &from_u128_pair(2, 3),
    ));
}

#[test]
fn lsrl_rejects_zero_denominators_in_scalars_and_slice_elements() {
    let xs = [from_u128_pair(1, 1), from_u128_pair(2, 1), from_u128_pair(3, 1)];
    let ys = [from_u128_pair(2, 1), from_u128_pair(4, 1), from_u128_pair(5, 1)];
    let inv = invalid();
    assert!(!check_lsrl(
        &xs,
        &ys,
        &inv,
        &from_u128_pair(11, 3),
        &from_u128_pair(3, 2),
        &from_u128_pair(2, 3),
    ));
    assert!(!check_lsrl(
        &xs,
        &ys,
        &from_u128_pair(2, 1),
        &inv,
        &from_u128_pair(3, 2),
        &from_u128_pair(2, 3),
    ));
    assert!(!check_lsrl(
        &xs,
        &ys,
        &from_u128_pair(2, 1),
        &from_u128_pair(11, 3),
        &inv,
        &from_u128_pair(2, 3),
    ));
    assert!(!check_lsrl(
        &xs,
        &ys,
        &from_u128_pair(2, 1),
        &from_u128_pair(11, 3),
        &from_u128_pair(3, 2),
        &inv,
    ));
    let xs_bad = [from_u128_pair(1, 1), invalid(), from_u128_pair(3, 1)];
    assert!(!check_lsrl(
        &xs_bad,
        &ys,
        &from_u128_pair(2, 1),
        &from_u128_pair(11, 3),
        &from_u128_pair(3, 2),
        &from_u128_pair(2, 3),
    ));
    let ys_bad = [from_u128_pair(2, 1), from_u128_pair(4, 1), invalid()];
    assert!(!check_lsrl(
        &xs,
        &ys_bad,
        &from_u128_pair(2, 1),
        &from_u128_pair(11, 3),
        &from_u128_pair(3, 2),
        &from_u128_pair(2, 3),
    ));
}

#[test]
fn sample_inference_checks_interval_and_population_estimate() {
    // k = 45, n = 100: p_hat = 9/20, margin = 1/20, lo = 2/5, hi = 1/2.
    assert!(check_sample_inference(
        45,
        100,
        2000,
        &from_u128_pair(9, 20),
        &from_u128_pair(1, 20),
        &from_u128_pair(2, 5),
        &from_u128_pair(1, 2),
        &from_u128_pair(900, 1),
    ));
    // zero margin is allowed: lo == hi == p_hat.
    assert!(check_sample_inference(
        45,
        100,
        2000,
        &from_u128_pair(9, 20),
        &from_u128_pair(0, 1),
        &from_u128_pair(9, 20),
        &from_u128_pair(9, 20),
        &from_u128_pair(900, 1),
    ));
}

#[test]
fn sample_inference_rejects_bad_inputs_and_wrong_values() {
    let p = from_u128_pair(9, 20);
    let m = from_u128_pair(1, 20);
    let lo = from_u128_pair(2, 5);
    let hi = from_u128_pair(1, 2);
    let est = from_u128_pair(900, 1);
    // sample_n == 0
    assert!(!check_sample_inference(0, 0, 10, &from_u128_pair(0, 1), &m, &lo, &hi, &est));
    // sample_k > sample_n
    assert!(!check_sample_inference(101, 100, 2000, &p, &m, &lo, &hi, &est));
    // negative margin
    let neg_m = -from_u128_pair(1, 20);
    assert!(!check_sample_inference(
        45,
        100,
        2000,
        &p,
        &neg_m,
        &from_u128_pair(9, 20),
        &from_u128_pair(9, 20),
        &est,
    ));
    // wrong p_hat
    assert!(!check_sample_inference(
        45,
        100,
        2000,
        &from_u128_pair(1, 2),
        &m,
        &lo,
        &hi,
        &est,
    ));
    // wrong endpoints
    assert!(!check_sample_inference(
        45,
        100,
        2000,
        &p,
        &m,
        &from_u128_pair(1, 2),
        &hi,
        &est,
    ));
    assert!(!check_sample_inference(
        45,
        100,
        2000,
        &p,
        &m,
        &lo,
        &from_u128_pair(2, 5),
        &est,
    ));
    // wrong population estimate
    assert!(!check_sample_inference(
        45,
        100,
        2000,
        &p,
        &m,
        &lo,
        &hi,
        &from_u128_pair(901, 1),
    ));
}

#[test]
fn sample_inference_rejects_zero_denominators() {
    let ok = from_u128_pair(1, 2);
    let inv = invalid();
    assert!(!check_sample_inference(1, 2, 10, &inv, &ok, &ok, &ok, &ok));
    assert!(!check_sample_inference(1, 2, 10, &ok, &inv, &ok, &ok, &ok));
    assert!(!check_sample_inference(1, 2, 10, &ok, &ok, &inv, &ok, &ok));
    assert!(!check_sample_inference(1, 2, 10, &ok, &ok, &ok, &inv, &ok));
    assert!(!check_sample_inference(1, 2, 10, &ok, &ok, &ok, &ok, &inv));
}

#[test]
fn plot_axis_accepts_ticks_and_values_within_range() {
    // min = 0, max = 10, step = 2, ticks = 5.
    let vals = [
        from_u128_pair(0, 1),
        from_u128_pair(5, 2),
        from_u128_pair(10, 1),
    ];
    assert!(check_plot_axis(
        &from_u128_pair(0, 1),
        &from_u128_pair(10, 1),
        &from_u128_pair(2, 1),
        5,
        &vals,
    ));
    // empty values list is accepted.
    let empty: [Ratio; 0] = [];
    assert!(check_plot_axis(
        &from_u128_pair(0, 1),
        &from_u128_pair(10, 1),
        &from_u128_pair(2, 1),
        5,
        &empty,
    ));
}

#[test]
fn plot_axis_rejects_bad_ticks_steps_and_out_of_range_values() {
    let min = from_u128_pair(0, 1);
    let max = from_u128_pair(10, 1);
    let step = from_u128_pair(2, 1);
    let empty: [Ratio; 0] = [];
    // ticks == 0
    assert!(!check_plot_axis(&min, &max, &step, 0, &empty));
    // step == 0 and negative step
    assert!(!check_plot_axis(
        &min,
        &from_u128_pair(0, 1),
        &from_u128_pair(0, 1),
        5,
        &empty,
    ));
    let neg_max = -from_u128_pair(10, 1);
    assert!(!check_plot_axis(
        &min,
        &neg_max,
        &-from_u128_pair(2, 1),
        5,
        &empty,
    ));
    // wrong axis endpoint relation
    assert!(!check_plot_axis(&min, &from_u128_pair(9, 1), &step, 5, &empty));
    // below min rejected
    let low = [from_u128_pair(0, 1), -from_u128_pair(1, 2)];
    assert!(!check_plot_axis(&min, &max, &step, 5, &low));
    // above max rejected
    let high = [from_u128_pair(10, 1), from_u128_pair(11, 1)];
    assert!(!check_plot_axis(&min, &max, &step, 5, &high));
}

#[test]
fn plot_axis_rejects_zero_denominators() {
    let ok = from_u128_pair(5, 1);
    let inv = invalid();
    let empty: [Ratio; 0] = [];
    assert!(!check_plot_axis(&inv, &ok, &ok, 1, &empty));
    assert!(!check_plot_axis(&ok, &inv, &ok, 1, &empty));
    assert!(!check_plot_axis(&ok, &ok, &inv, 1, &empty));
    let min = from_u128_pair(0, 1);
    let max = from_u128_pair(10, 1);
    let step = from_u128_pair(2, 1);
    let bad = [from_u128_pair(1, 1), invalid()];
    assert!(!check_plot_axis(&min, &max, &step, 5, &bad));
}

#[test]
fn bin_counts_conserves_sum_and_rejects_overflow() {
    assert!(check_bin_counts(&[3, 4, 5], 12));
    assert!(check_bin_counts(&[], 0));
    assert!(!check_bin_counts(&[3, 4, 5], 11));
    assert!(!check_bin_counts(&[u128::MAX, 1], 0));
    assert!(check_bin_counts(&[u128::MAX], u128::MAX));
}

#[test]
fn histogram_certifies_per_value_bins_and_rejects_misbinning() {
    let min = from_u128_pair(0, 1);
    let max = from_u128_pair(10, 1);
    let step = from_u128_pair(5, 1);
    // [0, 5) has 0, 1, 2; [5, 10] has 5, 6, 10 (boundary 5 belongs to bin 1, 10 to last bin 1).
    let vals = [
        from_u128_pair(0, 1),
        from_u128_pair(1, 1),
        from_u128_pair(5, 1),
        from_u128_pair(10, 1),
    ];
    assert!(check_histogram(&min, &max, &step, &vals, &[0, 0, 1, 1], &[2, 2]));
    // Mis-assigning boundary value 5 to bin 0 fails (non-last bin is right-open).
    assert!(!check_histogram(&min, &max, &step, &vals, &[0, 0, 0, 1], &[3, 1]));
    // Swapping bin counts even when sum == 4 fails.
    assert!(!check_histogram(&min, &max, &step, &vals, &[0, 0, 1, 1], &[3, 1]));
    // Mis-assigning value 1 to bin 1 fails.
    assert!(!check_histogram(&min, &max, &step, &vals, &[0, 1, 1, 1], &[1, 3]));
    // Mismatched bin_of length fails.
    assert!(!check_histogram(&min, &max, &step, &vals, &[0, 0, 1], &[2, 1]));
    // Empty dataset on valid axis succeeds.
    let empty: [Ratio; 0] = [];
    assert!(check_histogram(&min, &max, &step, &empty, &[], &[0, 0]));
    // Zero bins fails.
    assert!(!check_histogram(&min, &min, &step, &empty, &[], &[]));
}
