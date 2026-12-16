use super::{
    check_complex_add, check_complex_conj, check_complex_div, check_complex_mul,
    check_complex_norm_sq, check_complex_sub,
};
use crate::school::fraction::Ratio;

fn r(negative: bool, top: Vec<u32>, bottom: Vec<u32>) -> Ratio {
    Ratio { negative, top, bottom }
}

fn zero() -> Ratio {
    r(false, vec![0], vec![1])
}

fn neg_zero() -> Ratio {
    r(true, vec![0], vec![5])
}

fn bad_empty() -> Ratio {
    r(false, vec![1], vec![])
}

fn bad_zero_den() -> Ratio {
    r(false, vec![1], vec![0])
}

#[test]
fn add_positive_negative_zero_and_fractional() {
    // (2 + i) + (3 + 4i) = 5 + 5i
    assert!(check_complex_add(
        &r(false, vec![2], vec![1]),
        &r(false, vec![1], vec![1]),
        &r(false, vec![3], vec![1]),
        &r(false, vec![4], vec![1]),
        &r(false, vec![5], vec![1]),
        &r(false, vec![5], vec![1]),
    ));
    // (-2 + 5i) + (3 - 4i) = 1 + i
    assert!(check_complex_add(
        &r(true, vec![2], vec![1]),
        &r(false, vec![5], vec![1]),
        &r(false, vec![3], vec![1]),
        &r(true, vec![4], vec![1]),
        &r(false, vec![1], vec![1]),
        &r(false, vec![1], vec![1]),
    ));
    // (1/2 + 3/4 i) + (1/3 + 1/2 i) = 5/6 + 5/4 i
    assert!(check_complex_add(
        &r(false, vec![1], vec![2]),
        &r(false, vec![3], vec![4]),
        &r(false, vec![1], vec![3]),
        &r(false, vec![1], vec![2]),
        &r(false, vec![5], vec![6]),
        &r(false, vec![5], vec![4]),
    ));
    // Unreduced output is accepted: 5/6 = 10/12, 5/4 = 15/12
    assert!(check_complex_add(
        &r(false, vec![1], vec![2]),
        &r(false, vec![3], vec![4]),
        &r(false, vec![1], vec![3]),
        &r(false, vec![1], vec![2]),
        &r(false, vec![10], vec![12]),
        &r(false, vec![15], vec![12]),
    ));
    // Zero and signed zero: (0 + 0i) + (2/3 - 0i) = 2/3 + 0i
    assert!(check_complex_add(
        &zero(),
        &neg_zero(),
        &r(false, vec![2], vec![3]),
        &zero(),
        &r(false, vec![2], vec![3]),
        &neg_zero(),
    ));
}

#[test]
fn add_rejects_wrong_outputs_and_zero_denominators() {
    // Wrong real part.
    assert!(!check_complex_add(
        &r(false, vec![2], vec![1]),
        &r(false, vec![1], vec![1]),
        &r(false, vec![3], vec![1]),
        &r(false, vec![4], vec![1]),
        &r(false, vec![6], vec![1]),
        &r(false, vec![5], vec![1]),
    ));
    // Wrong imaginary part.
    assert!(!check_complex_add(
        &r(false, vec![2], vec![1]),
        &r(false, vec![1], vec![1]),
        &r(false, vec![3], vec![1]),
        &r(false, vec![4], vec![1]),
        &r(false, vec![5], vec![1]),
        &r(false, vec![6], vec![1]),
    ));
    let a = r(false, vec![2], vec![1]);
    let b = r(false, vec![3], vec![1]);
    let five = r(false, vec![5], vec![1]);
    // Every position with a bad denominator is refused.
    assert!(!check_complex_add(&bad_empty(), &a, &b, &a, &five, &five));
    assert!(!check_complex_add(&bad_zero_den(), &a, &b, &a, &five, &five));
    assert!(!check_complex_add(&a, &bad_empty(), &b, &a, &five, &five));
    assert!(!check_complex_add(&a, &bad_zero_den(), &b, &a, &five, &five));
    assert!(!check_complex_add(&a, &a, &bad_empty(), &a, &five, &five));
    assert!(!check_complex_add(&a, &a, &bad_zero_den(), &a, &five, &five));
    assert!(!check_complex_add(&a, &a, &b, &bad_empty(), &five, &five));
    assert!(!check_complex_add(&a, &a, &b, &bad_zero_den(), &five, &five));
    assert!(!check_complex_add(&a, &a, &b, &a, &bad_empty(), &five));
    assert!(!check_complex_add(&a, &a, &b, &a, &bad_zero_den(), &five));
    assert!(!check_complex_add(&a, &a, &b, &a, &five, &bad_empty()));
    assert!(!check_complex_add(&a, &a, &b, &a, &five, &bad_zero_den()));
}

#[test]
fn sub_positive_negative_zero_and_fractional() {
    // (5 + 5i) - (2 + 3i) = 3 + 2i
    assert!(check_complex_sub(
        &r(false, vec![5], vec![1]),
        &r(false, vec![5], vec![1]),
        &r(false, vec![2], vec![1]),
        &r(false, vec![3], vec![1]),
        &r(false, vec![3], vec![1]),
        &r(false, vec![2], vec![1]),
    ));
    // (2 - 3i) - (5 + i) = -3 - 4i
    assert!(check_complex_sub(
        &r(false, vec![2], vec![1]),
        &r(true, vec![3], vec![1]),
        &r(false, vec![5], vec![1]),
        &r(false, vec![1], vec![1]),
        &r(true, vec![3], vec![1]),
        &r(true, vec![4], vec![1]),
    ));
    // (1/2 + 3/4 i) - (1/6 + 1/4 i) = 1/3 + 1/2 i
    assert!(check_complex_sub(
        &r(false, vec![1], vec![2]),
        &r(false, vec![3], vec![4]),
        &r(false, vec![1], vec![6]),
        &r(false, vec![1], vec![4]),
        &r(false, vec![1], vec![3]),
        &r(false, vec![1], vec![2]),
    ));
    // Zero: (0 + 0i) - (0 + 0i) = 0 + 0i with signed zeros.
    assert!(check_complex_sub(
        &zero(),
        &neg_zero(),
        &zero(),
        &r(false, vec![0], vec![7]),
        &neg_zero(),
        &zero(),
    ));
}

#[test]
fn sub_rejects_wrong_outputs_and_zero_denominators() {
    let a = r(false, vec![2], vec![1]);
    let b = r(false, vec![5], vec![1]);
    let c = r(true, vec![3], vec![1]);
    // Wrong real part: 2 - 5 = -3, not +3.
    assert!(!check_complex_sub(&a, &zero(), &b, &zero(), &r(false, vec![3], vec![1]), &zero()));
    // Wrong imaginary part.
    assert!(!check_complex_sub(
        &a,
        &r(false, vec![4], vec![1]),
        &b,
        &r(false, vec![1], vec![1]),
        &c,
        &r(false, vec![2], vec![1]),
    ));
    let five = r(false, vec![5], vec![1]);
    assert!(!check_complex_sub(&bad_empty(), &a, &b, &a, &c, &c));
    assert!(!check_complex_sub(&bad_zero_den(), &a, &b, &a, &c, &c));
    assert!(!check_complex_sub(&a, &bad_empty(), &b, &a, &c, &c));
    assert!(!check_complex_sub(&a, &bad_zero_den(), &b, &a, &c, &c));
    assert!(!check_complex_sub(&a, &a, &bad_empty(), &a, &five, &c));
    assert!(!check_complex_sub(&a, &a, &bad_zero_den(), &a, &five, &c));
    assert!(!check_complex_sub(&a, &a, &b, &bad_empty(), &c, &c));
    assert!(!check_complex_sub(&a, &a, &b, &bad_zero_den(), &c, &c));
    assert!(!check_complex_sub(&a, &a, &b, &a, &bad_empty(), &c));
    assert!(!check_complex_sub(&a, &a, &b, &a, &bad_zero_den(), &c));
    assert!(!check_complex_sub(&a, &a, &b, &a, &c, &bad_empty()));
    assert!(!check_complex_sub(&a, &a, &b, &a, &c, &bad_zero_den()));
}

#[test]
fn mul_positive_negative_zero_and_fractional() {
    // (3 + 4i) * (1 + 2i) = (3 - 8) + (6 + 4)i = -5 + 10i
    assert!(check_complex_mul(
        &r(false, vec![3], vec![1]),
        &r(false, vec![4], vec![1]),
        &r(false, vec![1], vec![1]),
        &r(false, vec![2], vec![1]),
        &r(true, vec![5], vec![1]),
        &r(false, vec![10], vec![1]),
    ));
    // (2 - 3i) * (-4 + i) = (-8 + 3) + (2 + 12)i = -5 + 14i
    assert!(check_complex_mul(
        &r(false, vec![2], vec![1]),
        &r(true, vec![3], vec![1]),
        &r(true, vec![4], vec![1]),
        &r(false, vec![1], vec![1]),
        &r(true, vec![5], vec![1]),
        &r(false, vec![14], vec![1]),
    ));
    // (1/2 + 3/4 i) * (1/2 - 1/2 i) = (1/4 + 3/8) + (-1/4 + 3/8)i = 5/8 + 1/8 i
    assert!(check_complex_mul(
        &r(false, vec![1], vec![2]),
        &r(false, vec![3], vec![4]),
        &r(false, vec![1], vec![2]),
        &r(true, vec![1], vec![2]),
        &r(false, vec![5], vec![8]),
        &r(false, vec![1], vec![8]),
    ));
    // i * i = -1 + 0i
    assert!(check_complex_mul(
        &zero(),
        &r(false, vec![1], vec![1]),
        &zero(),
        &r(false, vec![1], vec![1]),
        &r(true, vec![1], vec![1]),
        &neg_zero(),
    ));
    // (2 + 3i) * (0 + 0i) = 0 + 0i
    assert!(check_complex_mul(
        &r(false, vec![2], vec![1]),
        &r(false, vec![3], vec![1]),
        &neg_zero(),
        &zero(),
        &zero(),
        &neg_zero(),
    ));
}

#[test]
fn mul_rejects_wrong_outputs_and_zero_denominators() {
    let a_re = r(false, vec![3], vec![1]);
    let a_im = r(false, vec![4], vec![1]);
    let b_re = r(false, vec![1], vec![1]);
    let b_im = r(false, vec![2], vec![1]);
    // Real part has the wrong sign (+5 instead of -5).
    assert!(!check_complex_mul(
        &a_re,
        &a_im,
        &b_re,
        &b_im,
        &r(false, vec![5], vec![1]),
        &r(false, vec![10], vec![1]),
    ));
    // Imaginary part wrong.
    assert!(!check_complex_mul(
        &a_re,
        &a_im,
        &b_re,
        &b_im,
        &r(true, vec![5], vec![1]),
        &r(false, vec![9], vec![1]),
    ));
    let neg_five = r(true, vec![5], vec![1]);
    let ten = r(false, vec![10], vec![1]);
    assert!(!check_complex_mul(&bad_empty(), &a_im, &b_re, &b_im, &neg_five, &ten));
    assert!(!check_complex_mul(&bad_zero_den(), &a_im, &b_re, &b_im, &neg_five, &ten));
    assert!(!check_complex_mul(&a_re, &bad_empty(), &b_re, &b_im, &neg_five, &ten));
    assert!(!check_complex_mul(&a_re, &bad_zero_den(), &b_re, &b_im, &neg_five, &ten));
    assert!(!check_complex_mul(&a_re, &a_im, &bad_empty(), &b_im, &neg_five, &ten));
    assert!(!check_complex_mul(&a_re, &a_im, &bad_zero_den(), &b_im, &neg_five, &ten));
    assert!(!check_complex_mul(&a_re, &a_im, &b_re, &bad_empty(), &neg_five, &ten));
    assert!(!check_complex_mul(&a_re, &a_im, &b_re, &bad_zero_den(), &neg_five, &ten));
    assert!(!check_complex_mul(&a_re, &a_im, &b_re, &b_im, &bad_empty(), &ten));
    assert!(!check_complex_mul(&a_re, &a_im, &b_re, &b_im, &bad_zero_den(), &ten));
    assert!(!check_complex_mul(&a_re, &a_im, &b_re, &b_im, &neg_five, &bad_empty()));
    assert!(!check_complex_mul(&a_re, &a_im, &b_re, &b_im, &neg_five, &bad_zero_den()));
}

#[test]
fn div_positive_negative_zero_and_fractional() {
    // 10 / (2 + i) = 4 - 2i
    assert!(check_complex_div(
        &r(false, vec![10], vec![1]),
        &zero(),
        &r(false, vec![2], vec![1]),
        &r(false, vec![1], vec![1]),
        &r(false, vec![4], vec![1]),
        &r(true, vec![2], vec![1]),
    ));
    // (6 + 0i) / (3 + 0i) = 2 + 0i
    assert!(check_complex_div(
        &r(false, vec![6], vec![1]),
        &zero(),
        &r(false, vec![3], vec![1]),
        &neg_zero(),
        &r(false, vec![2], vec![1]),
        &zero(),
    ));
    // (-5 + 10i) / (1 + 2i) = 3 + 4i
    assert!(check_complex_div(
        &r(true, vec![5], vec![1]),
        &r(false, vec![10], vec![1]),
        &r(false, vec![1], vec![1]),
        &r(false, vec![2], vec![1]),
        &r(false, vec![3], vec![1]),
        &r(false, vec![4], vec![1]),
    ));
    // (5/8 + 1/8 i) / (1/2 - 1/2 i) = 1/2 + 3/4 i
    assert!(check_complex_div(
        &r(false, vec![5], vec![8]),
        &r(false, vec![1], vec![8]),
        &r(false, vec![1], vec![2]),
        &r(true, vec![1], vec![2]),
        &r(false, vec![1], vec![2]),
        &r(false, vec![3], vec![4]),
    ));
    // Zero divided by nonzero: 0 / i = 0
    assert!(check_complex_div(
        &zero(),
        &neg_zero(),
        &zero(),
        &r(false, vec![1], vec![1]),
        &zero(),
        &neg_zero(),
    ));
}

#[test]
fn div_rejects_zero_divisor_wrong_outputs_and_zero_denominators() {
    // Division by 0 + 0i is refused, even when the output is 0.
    assert!(!check_complex_div(
        &zero(),
        &zero(),
        &zero(),
        &zero(),
        &zero(),
        &zero(),
    ));
    // Signed zeros in the divisor are still zero.
    assert!(!check_complex_div(
        &r(false, vec![1], vec![1]),
        &zero(),
        &neg_zero(),
        &r(false, vec![0], vec![7]),
        &zero(),
        &zero(),
    ));
    // Wrong output: 10 / (2 + i) is not 4 + 2i.
    assert!(!check_complex_div(
        &r(false, vec![10], vec![1]),
        &zero(),
        &r(false, vec![2], vec![1]),
        &r(false, vec![1], vec![1]),
        &r(false, vec![4], vec![1]),
        &r(false, vec![2], vec![1]),
    ));
    // Wrong output: 10 / (2 + i) is not 3 - 2i.
    assert!(!check_complex_div(
        &r(false, vec![10], vec![1]),
        &zero(),
        &r(false, vec![2], vec![1]),
        &r(false, vec![1], vec![1]),
        &r(false, vec![3], vec![1]),
        &r(true, vec![2], vec![1]),
    ));
    let a_re = r(false, vec![10], vec![1]);
    let b_re = r(false, vec![2], vec![1]);
    let b_im = r(false, vec![1], vec![1]);
    let o_re = r(false, vec![4], vec![1]);
    let o_im = r(true, vec![2], vec![1]);
    assert!(!check_complex_div(&bad_empty(), &zero(), &b_re, &b_im, &o_re, &o_im));
    assert!(!check_complex_div(&bad_zero_den(), &zero(), &b_re, &b_im, &o_re, &o_im));
    assert!(!check_complex_div(&a_re, &bad_empty(), &b_re, &b_im, &o_re, &o_im));
    assert!(!check_complex_div(&a_re, &bad_zero_den(), &b_re, &b_im, &o_re, &o_im));
    assert!(!check_complex_div(&a_re, &zero(), &bad_empty(), &b_im, &o_re, &o_im));
    assert!(!check_complex_div(&a_re, &zero(), &bad_zero_den(), &b_im, &o_re, &o_im));
    assert!(!check_complex_div(&a_re, &zero(), &b_re, &bad_empty(), &o_re, &o_im));
    assert!(!check_complex_div(&a_re, &zero(), &b_re, &bad_zero_den(), &o_re, &o_im));
    assert!(!check_complex_div(&a_re, &zero(), &b_re, &b_im, &bad_empty(), &o_im));
    assert!(!check_complex_div(&a_re, &zero(), &b_re, &b_im, &bad_zero_den(), &o_im));
    assert!(!check_complex_div(&a_re, &zero(), &b_re, &b_im, &o_re, &bad_empty()));
    assert!(!check_complex_div(&a_re, &zero(), &b_re, &b_im, &o_re, &bad_zero_den()));
}

#[test]
fn conj_positive_negative_zero_and_fractional() {
    // conj(3/4 + 5/2 i) = 3/4 - 5/2 i
    assert!(check_complex_conj(
        &r(false, vec![3], vec![4]),
        &r(false, vec![5], vec![2]),
        &r(false, vec![3], vec![4]),
        &r(true, vec![5], vec![2]),
    ));
    // conj(1 - 2i) = 1 + 2i
    assert!(check_complex_conj(
        &r(false, vec![1], vec![1]),
        &r(true, vec![2], vec![1]),
        &r(false, vec![1], vec![1]),
        &r(false, vec![2], vec![1]),
    ));
    // conj(0 + 0i) = 0 + 0i with signed zeros.
    assert!(check_complex_conj(&zero(), &neg_zero(), &neg_zero(), &zero()));
    // Unreduced real part accepted: 1/2 = 2/4.
    assert!(check_complex_conj(
        &r(false, vec![1], vec![2]),
        &r(false, vec![3], vec![4]),
        &r(false, vec![2], vec![4]),
        &r(true, vec![3], vec![4]),
    ));
}

#[test]
fn conj_rejects_wrong_outputs_and_zero_denominators() {
    let re = r(false, vec![3], vec![4]);
    let im = r(false, vec![5], vec![2]);
    // Output did not flip the imaginary sign.
    assert!(!check_complex_conj(&re, &im, &re, &im));
    // Output changed the real part.
    assert!(!check_complex_conj(
        &re,
        &im,
        &r(false, vec![1], vec![4]),
        &r(true, vec![5], vec![2]),
    ));
    let out_re = re.clone();
    let out_im = r(true, vec![5], vec![2]);
    assert!(!check_complex_conj(&bad_empty(), &im, &out_re, &out_im));
    assert!(!check_complex_conj(&bad_zero_den(), &im, &out_re, &out_im));
    assert!(!check_complex_conj(&re, &bad_empty(), &out_re, &out_im));
    assert!(!check_complex_conj(&re, &bad_zero_den(), &out_re, &out_im));
    assert!(!check_complex_conj(&re, &im, &bad_empty(), &out_im));
    assert!(!check_complex_conj(&re, &im, &bad_zero_den(), &out_im));
    assert!(!check_complex_conj(&re, &im, &out_re, &bad_empty()));
    assert!(!check_complex_conj(&re, &im, &out_re, &bad_zero_den()));
}

#[test]
fn norm_sq_positive_negative_zero_and_fractional() {
    // 3^2 + 4^2 = 25
    assert!(check_complex_norm_sq(
        &r(false, vec![3], vec![1]),
        &r(false, vec![4], vec![1]),
        &r(false, vec![25], vec![1]),
    ));
    // (-3)^2 + 4^2 = 25
    assert!(check_complex_norm_sq(
        &r(true, vec![3], vec![1]),
        &r(false, vec![4], vec![1]),
        &r(false, vec![25], vec![1]),
    ));
    // (1/2)^2 + (3/4)^2 = 1/4 + 9/16 = 13/16
    assert!(check_complex_norm_sq(
        &r(false, vec![1], vec![2]),
        &r(false, vec![3], vec![4]),
        &r(false, vec![13], vec![16]),
    ));
    // Unreduced result accepted: 13/16 = 26/32
    assert!(check_complex_norm_sq(
        &r(false, vec![1], vec![2]),
        &r(false, vec![3], vec![4]),
        &r(false, vec![26], vec![32]),
    ));
    // 0^2 + 0^2 = 0 with signed zeros.
    assert!(check_complex_norm_sq(&neg_zero(), &zero(), &neg_zero()));
}

#[test]
fn norm_sq_rejects_wrong_outputs_and_zero_denominators() {
    let re = r(false, vec![3], vec![1]);
    let im = r(false, vec![4], vec![1]);
    // Wrong magnitude.
    assert!(!check_complex_norm_sq(&re, &im, &r(false, vec![24], vec![1])));
    // Cross term wrongly subtracted instead of added: 3^2 - 4^2 = -7.
    assert!(!check_complex_norm_sq(&re, &im, &r(true, vec![7], vec![1])));
    // (1/2)^2 + (3/4)^2 is not 1/2.
    assert!(!check_complex_norm_sq(
        &r(false, vec![1], vec![2]),
        &r(false, vec![3], vec![4]),
        &r(false, vec![1], vec![2]),
    ));
    let out = r(false, vec![25], vec![1]);
    assert!(!check_complex_norm_sq(&bad_empty(), &im, &out));
    assert!(!check_complex_norm_sq(&bad_zero_den(), &im, &out));
    assert!(!check_complex_norm_sq(&re, &bad_empty(), &out));
    assert!(!check_complex_norm_sq(&re, &bad_zero_den(), &out));
    assert!(!check_complex_norm_sq(&re, &im, &bad_empty()));
    assert!(!check_complex_norm_sq(&re, &im, &bad_zero_den()));
}
