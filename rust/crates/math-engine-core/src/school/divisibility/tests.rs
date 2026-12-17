//! The division and factor checkers against exact values and against wrong certificates.
use super::*;

#[test]
fn a_division_certificate_holds_exactly_when_the_remainder_is_in_range() {
    assert!(check_div_rem(17, 5, 3, 2));
    assert!(check_div_rem(0, 5, 0, 0));
    assert!(check_div_rem(5, 5, 1, 0));
    assert!(!check_div_rem(17, 5, 3, 3), "the remainder equals the divisor");
    assert!(!check_div_rem(17, 5, 2, 7));
    assert!(!check_div_rem(17, 0, 0, 0), "the divisor is zero");
    assert!(!check_div_rem(17, 5, 3, 1), "the remainder is wrong");
    assert!(!check_div_rem(u128::MAX, u128::MAX, u128::MAX, 1), "the product overflows");
    assert!(!check_div_rem(u128::MAX, u128::MAX, 1, u128::MAX - 1), "the sum overflows");
}

#[test]
fn a_divisibility_witness_holds_exactly_when_the_product_is_the_dividend() {
    assert!(check_divides(6, 42, 7));
    assert!(check_divides(0, 0, 0));
    assert!(check_divides(1, 1, 1));
    assert!(!check_divides(0, 5, 0), "zero does not divide a nonzero number");
    assert!(!check_divides(6, 42, 8), "the quotient is wrong");
    assert!(!check_divides(u128::MAX, u128::MAX, 2), "the product overflows");
}

#[test]
fn a_gcd_certificate_accepts_only_the_greatest_common_divisor() {
    // 48 = 6 * 8 and 18 = 6 * 3. The Bézout witness is 2 * 8 - 5 * 3 = 1: s = 2, t = 5.
    assert!(check_gcd(48, 18, 6, 8, 3, 2, 5, true));
    assert!(check_gcd(18, 48, 6, 3, 8, 5, 2, false));
    assert!(check_gcd(0, 7, 7, 0, 1, 0, 1, false));
    assert!(check_gcd(0, 0, 0, 0, 0, 0, 0, true));
    assert!(check_gcd(1, 1, 1, 1, 1, 1, 0, true));
    // A common divisor that is not the greatest one has no Bézout witness: 16 and 6 share 2.
    assert!(!check_gcd(48, 18, 3, 16, 6, 1, 1, true));
    assert!(!check_gcd(48, 18, 3, 16, 6, 1, 1, false));
    assert!(!check_gcd(48, 18, 0, 0, 0, 1, 1, true));
    assert!(!check_gcd(0, 0, 1, 0, 0, 0, 0, true));
    assert!(!check_gcd(48, 18, 6, 8, 3, 2, 5, false), "the witness has the wrong sign");
    assert!(!check_gcd(48, 18, 6, 8, 4, 2, 5, true), "the second quotient is wrong");
    assert!(!check_gcd(48, 18, 6, 8, 3, u128::MAX, u128::MAX, true), "the witness overflows");
}

#[test]
fn an_lcm_certificate_accepts_only_the_least_common_multiple() {
    // lcm(12, 18) = 36, gcd = 6, qa = 2, qb = 3, and 2 * 2 - 1 * 3 = 1.
    assert!(check_lcm(12, 18, 6, 36, 2, 3, 2, 1, true));
    assert!(check_lcm(18, 12, 6, 36, 3, 2, 1, 2, false));
    assert!(!check_lcm(12, 18, 6, 72, 2, 3, 2, 1, true), "the multiple is too large");
    assert!(!check_lcm(12, 18, 6, 12, 2, 3, 2, 1, true), "the multiple is too small");
    assert!(!check_lcm(12, 18, 3, 36, 4, 6, 1, 1, true), "the GCD witness is wrong");
    assert!(check_lcm(0, 5, 0, 0, 0, 0, 0, 0, true));
    assert!(check_lcm(5, 0, 0, 0, 0, 0, 0, 0, true));
    assert!(!check_lcm(0, 5, 0, 5, 0, 0, 0, 0, true));
    // gcd(u128::MAX, 2) = 1 with witness 1 * u128::MAX - BIG_T * 2 = 1, and u128::MAX * 2 overflows.
    let big_t: u128 = (u128::MAX - 1) / 2;
    assert!(!check_lcm(u128::MAX, 2, 1, u128::MAX, u128::MAX, 2, 1, big_t, true), "the product overflows");
}

#[test]
fn a_factor_product_holds_exactly_when_every_factor_is_nontrivial() {
    assert!(check_factor_product(12, &[2, 2, 3]));
    assert!(check_factor_product(1, &[]));
    assert!(check_factor_product(30, &[2, 3, 5]));
    assert!(check_factor_product(8, &[8]));
    assert!(!check_factor_product(12, &[1, 12]), "a factor is one");
    assert!(!check_factor_product(12, &[2, 2, 4]), "the product is wrong");
    assert!(!check_factor_product(12, &[2, 2, 3, 1]), "a factor is one");
    assert!(!check_factor_product(2, &[1, 2]), "a factor is one");
    assert!(!check_factor_product(u128::MAX, &[u128::MAX, 2]), "the product overflows");
    assert!(!check_factor_product(0, &[0]), "a factor is zero");
}

#[test]
fn a_parity_witness_holds_exactly_when_the_half_is_right() {
    assert!(check_parity(4, true, 2));
    assert!(check_parity(5, false, 2));
    assert!(check_parity(0, true, 0));
    assert!(check_parity(1, false, 0));
    assert!(!check_parity(4, true, 3));
    assert!(!check_parity(4, false, 2), "an even number is not odd");
    assert!(!check_parity(5, true, 2), "an odd number is not even");
    assert!(!check_parity(0, false, 0), "zero is even");
    assert!(!check_parity(u128::MAX, true, u128::MAX), "the product overflows");
    assert!(!check_parity(u128::MAX, false, u128::MAX / 2 + 1), "the product overflows");
    assert!(check_parity(u128::MAX - 1, true, u128::MAX / 2));
    assert!(check_parity(u128::MAX, false, u128::MAX / 2));
}
