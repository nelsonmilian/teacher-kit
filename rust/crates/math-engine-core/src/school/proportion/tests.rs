use super::*;

fn n(top: u128, bottom: u128) -> Ratio {
    from_u128_pair(top, bottom)
}

fn zero_bottom(top: u128) -> Ratio {
    Ratio {
        negative: false,
        top: crate::school::fraction::whole(top),
        bottom: vec![0],
    }
}

#[test]
fn proportions_hold_when_cross_products_agree() {
    // 2/3 = 4/6
    assert!(check_proportion(&n(2, 1), &n(3, 1), &n(4, 1), &n(6, 1)));
    // -3/4 = 6/-8
    assert!(check_proportion(&(-n(3, 1)), &n(4, 1), &n(6, 1), &(-n(8, 1))));
    // 0/5 = 0/7
    assert!(check_proportion(&n(0, 5), &n(5, 1), &n(0, 7), &n(7, 1)));
    // 2/3 != 3/4
    assert!(!check_proportion(&n(2, 1), &n(3, 1), &n(3, 1), &n(4, 1)));
    // zero denominator refused
    assert!(!check_proportion(&n(2, 1), &zero_bottom(3), &n(4, 1), &n(6, 1)));
    assert!(!check_proportion(&n(2, 1), &n(3, 1), &n(4, 1), &zero_bottom(6)));
}

#[test]
fn unit_rates_hold_when_rate_times_den_is_num() {
    // 150 miles / 3 hr = 50
    assert!(check_unit_rate(&n(150, 1), &n(3, 1), &n(50, 1)));
    // (3/4) / (1/2) = 3/2
    assert!(check_unit_rate(&n(3, 4), &n(1, 2), &n(3, 2)));
    // zero divisor refused
    assert!(!check_unit_rate(&n(150, 1), &zero_bottom(1), &n(50, 1)));
    // wrong rate rejected
    assert!(!check_unit_rate(&n(150, 1), &n(3, 1), &n(49, 1)));
}

#[test]
fn percents_hold_when_part_times_hundred_is_whole_times_rate() {
    // 3/4 = 75%
    assert!(check_percent(&n(3, 4), &n(1, 1), &n(75, 1)));
    // 1/8 = 12.5%
    assert!(check_percent(&n(1, 8), &n(1, 1), &n(25, 2)));
    // 150/100 = 150%
    assert!(check_percent(&n(150, 1), &n(100, 1), &n(150, 1)));
    // whole = 0 refused (both valid 0/1 and invalid 0/0)
    assert!(!check_percent(&n(3, 4), &n(0, 1), &n(75, 1)));
    assert!(!check_percent(&n(3, 4), &n(0, 0), &n(75, 1)));
    // wrong rate rejected
    assert!(!check_percent(&n(3, 4), &n(1, 1), &n(70, 1)));
}

#[test]
fn rounding_half_away_accepts_the_right_side_only() {
    // 2.5 to step 1 -> 3
    assert!(check_round_half_away(&n(5, 2), &n(1, 1), false, 3, &n(3, 1)));
    assert!(!check_round_half_away(&n(5, 2), &n(1, 1), false, 2, &n(2, 1)));

    // -2.5 to step 1 -> -3
    assert!(check_round_half_away(&(-n(5, 2)), &n(1, 1), true, 3, &(-n(3, 1))));
    assert!(!check_round_half_away(&(-n(5, 2)), &n(1, 1), true, 2, &(-n(2, 1))));

    // 3.145 to step 1/100 -> 3.15
    let x = n(629, 200);
    assert!(check_round_half_away(&x, &n(1, 100), false, 315, &n(315, 100)));
    assert!(!check_round_half_away(&x, &n(1, 100), false, 314, &n(314, 100)));

    // 0 to step 1 -> 0
    assert!(check_round_half_away(&n(0, 1), &n(1, 1), false, 0, &n(0, 1)));
    assert!(!check_round_half_away(&n(0, 1), &n(1, 1), false, 1, &n(1, 1)));

    // step <= 0 rejected
    assert!(!check_round_half_away(&n(2, 1), &n(0, 1), false, 2, &n(0, 1)));
    assert!(!check_round_half_away(&n(2, 1), &(-n(1, 1)), true, 2, &(-n(2, 1))));

    // zero denominators rejected
    assert!(!check_round_half_away(&zero_bottom(1), &n(1, 1), false, 1, &n(1, 1)));
    assert!(!check_round_half_away(&n(2, 1), &zero_bottom(1), false, 2, &n(2, 1)));
    assert!(!check_round_half_away(&n(2, 1), &n(1, 1), false, 2, &zero_bottom(2)));
}
