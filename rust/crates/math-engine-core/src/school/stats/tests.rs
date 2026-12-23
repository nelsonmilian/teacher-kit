use super::{
    check_cond_prob, check_factorial, check_mad, check_mean, check_perm_comb, check_prob_event,
    check_quartiles, check_relative_freq, check_sorted_median, check_two_way_cell, check_variance,
};
use crate::school::fraction::Ratio;

fn q(num: u32, den: u32) -> Ratio {
    Ratio {
        negative: false,
        top: vec![num],
        bottom: vec![den],
    }
}

fn zero() -> Ratio {
    q(0, 1)
}

fn one() -> Ratio {
    q(1, 1)
}

fn half() -> Ratio {
    q(1, 2)
}

#[test]
fn relative_freq_basic_and_unreduced() {
    assert!(check_relative_freq(3, 5, &q(3, 5)));
    assert!(check_relative_freq(0, 5, &zero()));
    assert!(check_relative_freq(5, 5, &one()));
    // Unreduced 6/10 represents the same frequency as 3/5.
    assert!(check_relative_freq(3, 5, &q(6, 10)));
    assert!(!check_relative_freq(3, 5, &q(3, 4)));
    assert!(!check_relative_freq(3, 5, &q(4, 5)));
}

#[test]
fn relative_freq_rejects_bad_counts_and_denominators() {
    assert!(!check_relative_freq(1, 0, &zero()));
    assert!(!check_relative_freq(6, 5, &q(6, 5)));
    assert!(!check_relative_freq(3, 5, &q(1, 0)));
}

#[test]
fn mean_exact_odd_and_even() {
    let data = vec![q(1, 1), q(2, 1), q(3, 1)];
    assert!(check_mean(&data, &q(2, 1)));

    let even = vec![q(1, 1), q(2, 1)];
    assert!(check_mean(&even, &q(3, 2)));

    let fractions = vec![q(1, 2), q(1, 2)];
    assert!(check_mean(&fractions, &half()));
}

#[test]
fn mean_rejects_empty_invalid_and_wrong() {
    assert!(!check_mean(&[], &zero()));
    let data = vec![q(1, 1), q(2, 1), q(3, 1)];
    assert!(!check_mean(&data, &q(5, 2)));
    let bad_entry = vec![q(1, 1), q(2, 0)];
    assert!(!check_mean(&bad_entry, &q(3, 2)));
    assert!(!check_mean(&data, &q(2, 0)));
}

#[test]
fn variance_population_and_sample() {
    let data = vec![
        q(2, 1),
        q(4, 1),
        q(4, 1),
        q(4, 1),
        q(5, 1),
        q(5, 1),
        q(7, 1),
        q(9, 1),
    ];
    let mean = q(5, 1);
    // Sum of squared deviations is 32: population variance 32/8 = 4, sample 32/7.
    assert!(check_variance(&data, &mean, 8, &q(4, 1)));
    assert!(check_variance(&data, &mean, 7, &q(32, 7)));
    assert!(!check_variance(&data, &mean, 8, &q(32, 7)));
    assert!(!check_variance(&data, &mean, 7, &q(4, 1)));
}

#[test]
fn variance_rejects_zero_denom_and_invalid_parts() {
    let data = vec![q(1, 1), q(3, 1)];
    let mean = q(2, 1);
    // Squared deviations sum to 2.
    assert!(check_variance(&data, &mean, 2, &q(1, 1)));
    assert!(!check_variance(&data, &mean, 0, &q(1, 1)));
    assert!(!check_variance(&data, &mean, 2, &q(1, 0)));
    assert!(!check_variance(&data, &q(2, 0), 2, &q(1, 1)));
    let bad_data = vec![q(1, 0), q(3, 1)];
    assert!(!check_variance(&bad_data, &mean, 2, &q(1, 1)));
}

#[test]
fn median_odd() {
    let sorted = vec![q(1, 1), q(2, 1), q(3, 1)];
    assert!(check_sorted_median(&sorted, &q(2, 1)));
    assert!(!check_sorted_median(&sorted, &q(1, 1)));

    let single = vec![q(7, 1)];
    assert!(check_sorted_median(&single, &q(7, 1)));
}

#[test]
fn median_even() {
    let sorted = vec![q(1, 1), q(2, 1), q(3, 1), q(4, 1)];
    assert!(check_sorted_median(&sorted, &q(5, 2)));
    assert!(!check_sorted_median(&sorted, &q(2, 1)));

    let pair = vec![q(1, 1), q(3, 1)];
    assert!(check_sorted_median(&pair, &q(2, 1)));
    // Unreduced median 4/2 is the same value as 2.
    assert!(check_sorted_median(&pair, &q(4, 2)));
}

#[test]
fn median_rejects_unsorted_and_invalid() {
    let unsorted = vec![q(3, 1), q(1, 1), q(2, 1)];
    assert!(!check_sorted_median(&unsorted, &q(2, 1)));

    let unsorted_even = vec![q(1, 1), q(4, 1), q(3, 1), q(2, 1)];
    assert!(!check_sorted_median(&unsorted_even, &q(5, 2)));

    assert!(!check_sorted_median(&[], &zero()));

    let bad_entry = vec![q(1, 1), q(2, 0), q(3, 1)];
    assert!(!check_sorted_median(&bad_entry, &q(2, 1)));

    let sorted = vec![q(1, 1), q(2, 1), q(3, 1)];
    assert!(!check_sorted_median(&sorted, &q(2, 0)));
}

#[test]
fn prob_event_basic() {
    assert!(check_prob_event(3, 5, &q(3, 5), &q(2, 5)));
    assert!(check_prob_event(0, 5, &zero(), &one()));
    assert!(check_prob_event(5, 5, &one(), &zero()));
    // Unreduced 6/10 and 4/10 still sum to 1.
    assert!(check_prob_event(3, 5, &q(6, 10), &q(4, 10)));
    assert!(!check_prob_event(3, 5, &q(3, 5), &q(3, 5)));
    assert!(!check_prob_event(3, 5, &q(2, 5), &q(3, 5)));
}

#[test]
fn prob_event_rejects_bad_total_and_denominators() {
    assert!(!check_prob_event(0, 0, &zero(), &one()));
    assert!(!check_prob_event(6, 5, &q(6, 5), &q(1, 5)));
    assert!(!check_prob_event(3, 5, &q(3, 0), &q(2, 5)));
    assert!(!check_prob_event(3, 5, &q(3, 5), &q(2, 0)));
}

#[test]
fn cond_prob_independent() {
    // P(A) = 1/2, P(B) = 1/2, P(A and B) = 1/4, P(A | B) = 1/2.
    assert!(check_cond_prob(&half(), &half(), &q(1, 4), &half(), true));
    // Independent but flagged dependent.
    assert!(!check_cond_prob(&half(), &half(), &q(1, 4), &half(), false));
}

#[test]
fn cond_prob_dependent() {
    // P(A) = 1/2, P(B) = 1/2, P(A and B) = 1/3, P(A | B) = 2/3.
    assert!(check_cond_prob(&half(), &half(), &q(1, 3), &q(2, 3), false));
    assert!(!check_cond_prob(&half(), &half(), &q(1, 3), &q(2, 3), true));
    // Wrong conditional probability.
    assert!(!check_cond_prob(&half(), &half(), &q(1, 3), &half(), false));
    // P(A and B) exceeds P(B).
    assert!(!check_cond_prob(&half(), &half(), &q(2, 3), &q(4, 3), false));
}

#[test]
fn cond_prob_boundary_and_rejections() {
    // P(B) = 1, P(A and B) = P(A) = 1/2, P(A | B) = 1/2: event A inside all of B.
    assert!(check_cond_prob(&half(), &one(), &half(), &half(), true));
    // P(B) = 0 is refused.
    assert!(!check_cond_prob(&half(), &zero(), &zero(), &half(), false));
    // P(B) > 1 is refused.
    assert!(!check_cond_prob(&half(), &q(3, 2), &half(), &half(), true));
    // P(A) > 1 is refused.
    assert!(!check_cond_prob(&q(3, 2), &half(), &half(), &one(), true));
    // Zero denominators are refused.
    assert!(!check_cond_prob(&q(1, 0), &half(), &q(1, 4), &half(), true));
    assert!(!check_cond_prob(&half(), &q(1, 0), &q(1, 4), &half(), true));
    assert!(!check_cond_prob(&half(), &half(), &q(1, 0), &half(), true));
    assert!(!check_cond_prob(&half(), &half(), &q(1, 4), &q(1, 0), true));
}

#[test]
fn factorial_small_and_zero() {
    assert!(check_factorial(0, 1));
    assert!(check_factorial(1, 1));
    assert!(check_factorial(2, 2));
    assert!(check_factorial(3, 6));
    assert!(check_factorial(4, 24));
    assert!(check_factorial(5, 120));
    assert!(!check_factorial(4, 25));
    assert!(!check_factorial(0, 0));
}

#[test]
fn factorial_rejects_overflow() {
    // 34! fits in u128; 35! overflows and must be rejected for any claimed value.
    assert!(check_factorial(35, 0) == false);
    assert!(check_factorial(35, u128::MAX) == false);
    assert!(check_factorial(u32::MAX, 1) == false);
}

#[test]
fn perm_comb_basic() {
    // P(5, 2) = 20 and C(5, 2) = 10.
    assert!(check_perm_comb(5, 2, 120, 6, 2, 20, 10));
    // k = 0: one arrangement and one combination.
    assert!(check_perm_comb(5, 0, 120, 120, 1, 1, 1));
    // k = n.
    assert!(check_perm_comb(5, 5, 120, 1, 120, 120, 1));
}

#[test]
fn perm_comb_rejects_k_greater_than_n() {
    assert!(!check_perm_comb(5, 6, 120, 1, 720, 0, 0));
}

#[test]
fn perm_comb_rejects_wrong_values() {
    assert!(!check_perm_comb(5, 2, 121, 6, 2, 20, 10));
    assert!(!check_perm_comb(5, 2, 120, 7, 2, 20, 10));
    assert!(!check_perm_comb(5, 2, 120, 6, 3, 20, 10));
    assert!(!check_perm_comb(5, 2, 120, 6, 2, 19, 10));
    assert!(!check_perm_comb(5, 2, 120, 6, 2, 20, 9));
}

#[test]
fn perm_comb_rejects_checked_mul_overflow() {
    // Both products overflow u128, so `checked_mul` returns None and the check fails.
    assert!(!check_perm_comb(5, 2, 120, 6, 2, u128::MAX, 10));
    assert!(!check_perm_comb(5, 2, 120, 6, 2, 20, u128::MAX));
}

#[test]
fn mad_exact_and_rejections() {
    // [2, 4, 4, 4, 5, 5, 7, 9]: mean = 5, |x-5| = [3,1,1,1,0,0,2,4], sum = 12, MAD = 12/8 = 3/2
    let data = vec![q(2, 1), q(4, 1), q(4, 1), q(4, 1), q(5, 1), q(5, 1), q(7, 1), q(9, 1)];
    assert!(check_mad(&data, &q(5, 1), &q(3, 2)));
    assert!(check_mad(&data, &q(5, 1), &q(12, 8)));
    assert!(!check_mad(&data, &q(5, 1), &q(1, 1)));
    // Wrong mean must be rejected even if mad matched deviations from wrong mean.
    assert!(!check_mad(&data, &q(4, 1), &q(13, 8)));
    assert!(!check_mad(&[], &zero(), &zero()));
    assert!(!check_mad(&data, &q(5, 1), &q(3, 0)));
}

#[test]
fn quartiles_exclusive_and_inclusive() {
    // Odd length [1, 2, 3, 4, 5]:
    // exclusive: lower=[1,2] -> 3/2, med=3, upper=[4,5] -> 9/2, iqr=3
    // inclusive: lower=[1,2,3] -> 2, med=3, upper=[3,4,5] -> 4, iqr=2
    let odd = vec![q(1, 1), q(2, 1), q(3, 1), q(4, 1), q(5, 1)];
    assert!(check_quartiles(&odd, false, &q(3, 2), &q(3, 1), &q(9, 2), &q(3, 1)));
    assert!(check_quartiles(&odd, true, &q(2, 1), &q(3, 1), &q(4, 1), &q(2, 1)));
    // Cross-convention rejection
    assert!(!check_quartiles(&odd, false, &q(2, 1), &q(3, 1), &q(4, 1), &q(2, 1)));
    assert!(!check_quartiles(&odd, true, &q(3, 2), &q(3, 1), &q(9, 2), &q(3, 1)));
    // Even length [1, 2, 3, 4]: exclusive == inclusive (Q1=3/2, Q2=5/2, Q3=7/2, IQR=2)
    let even = vec![q(1, 1), q(2, 1), q(3, 1), q(4, 1)];
    assert!(check_quartiles(&even, false, &q(3, 2), &q(5, 2), &q(7, 2), &q(2, 1)));
    assert!(check_quartiles(&even, true, &q(3, 2), &q(5, 2), &q(7, 2), &q(2, 1)));
    // Rejections: length < 2, unsorted, wrong iqr, bad denominator
    assert!(!check_quartiles(&[q(5, 1)], false, &q(5, 1), &q(5, 1), &q(5, 1), &zero()));
    let unsorted = vec![q(3, 1), q(1, 1), q(2, 1), q(4, 1)];
    assert!(!check_quartiles(&unsorted, false, &q(3, 2), &q(5, 2), &q(7, 2), &q(2, 1)));
    assert!(!check_quartiles(&odd, false, &q(3, 2), &q(3, 1), &q(9, 2), &q(2, 1)));
    assert!(!check_quartiles(&odd, false, &q(3, 2), &q(3, 1), &q(9, 2), &q(3, 0)));
}

#[test]
fn two_way_cell_exact_and_rejections() {
    // cell=12, row=30, col=40, grand=100 -> joint=3/25, row_cond=2/5, col_cond=3/10
    assert!(check_two_way_cell(12, 30, 40, 100, &q(3, 25), &q(2, 5), &q(3, 10)));
    assert!(!check_two_way_cell(12, 30, 40, 100, &q(2, 5), &q(2, 5), &q(3, 10)));
    assert!(!check_two_way_cell(12, 110, 40, 100, &q(12, 100), &q(12, 110), &q(3, 10)));
    assert!(!check_two_way_cell(12, 30, 110, 100, &q(12, 100), &q(2, 5), &q(12, 110)));
    assert!(!check_two_way_cell(12, 0, 40, 100, &q(3, 25), &zero(), &q(3, 10)));
    assert!(!check_two_way_cell(35, 30, 40, 100, &q(35, 100), &q(35, 30), &q(35, 40)));
}
