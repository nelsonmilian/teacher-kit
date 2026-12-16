use super::{
    check_count_sum, check_decimal_rep, check_mixed_number, check_partition, check_place_value,
};
use crate::school::fraction::{from_u128_pair, Ratio};

#[test]
fn place_value_expands_digits_and_rejects_invalid_and_overflowing_inputs() {
    assert!(check_place_value(&[6, 0, 2, 4], 4206));
    assert!(check_place_value(&[], 0));
    assert!(!check_place_value(&[10], 10));
    assert!(!check_place_value(&[6, 0, 2, 4], 4205));
    let zeros = [0u8; 40];
    assert!(!check_place_value(&zeros, 0));
}

#[test]
fn mixed_number_checks_sign_improper_fractions_and_zero_denominators() {
    assert!(check_mixed_number(false, 2, 3, 4, &from_u128_pair(11, 4)));
    let neg_out = -from_u128_pair(11, 4);
    assert!(check_mixed_number(true, 2, 3, 4, &neg_out));
    assert!(!check_mixed_number(false, 2, 4, 4, &from_u128_pair(3, 1)));
    assert!(!check_mixed_number(false, 2, 5, 4, &from_u128_pair(13, 4)));
    assert!(!check_mixed_number(false, 2, 3, 0, &from_u128_pair(11, 4)));
    let invalid = Ratio { negative: false, top: vec![11], bottom: vec![0] };
    assert!(!check_mixed_number(false, 2, 3, 4, &invalid));
}

#[test]
fn decimal_rep_checks_scale_sign_overflow_and_wrong_values() {
    assert!(check_decimal_rep(false, 75, 2, &from_u128_pair(3, 4)));
    let neg_out = -from_u128_pair(5, 4);
    assert!(check_decimal_rep(true, 125, 2, &neg_out));
    assert!(!check_decimal_rep(false, 0, 39, &from_u128_pair(0, 1)));
    assert!(!check_decimal_rep(false, 75, 2, &from_u128_pair(4, 5)));
    let invalid = Ratio { negative: false, top: vec![3], bottom: vec![0] };
    assert!(!check_decimal_rep(false, 75, 2, &invalid));
}

#[test]
fn count_sum_adds_groups_and_rejects_overflow_and_wrong_totals() {
    assert!(check_count_sum(&[3, 4, 5], 12));
    assert!(check_count_sum(&[], 0));
    assert!(!check_count_sum(&[u128::MAX, 1], 0));
    assert!(!check_count_sum(&[3, 4, 5], 11));
}

#[test]
fn partition_checks_equal_shares_and_rejects_zero_parts_and_invalid_ratios() {
    assert!(check_partition(&from_u128_pair(3, 1), 4, &from_u128_pair(3, 4)));
    assert!(check_partition(&from_u128_pair(1, 2), 3, &from_u128_pair(1, 6)));
    assert!(!check_partition(&from_u128_pair(3, 1), 0, &from_u128_pair(3, 4)));
    let invalid = Ratio { negative: false, top: vec![3], bottom: vec![0] };
    assert!(!check_partition(&invalid, 4, &from_u128_pair(3, 4)));
    assert!(!check_partition(&from_u128_pair(3, 1), 4, &invalid));
    assert!(!check_partition(&from_u128_pair(3, 1), 4, &from_u128_pair(1, 2)));
}
