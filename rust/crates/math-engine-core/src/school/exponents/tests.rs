use super::{
    check_int_pow, check_pythagoras, check_radical_product, check_scientific, check_sqrt_bracket,
    check_sqrt_order,
};
use crate::school::fraction::Ratio;
use crate::school::order::CmpOp;

fn r(negative: bool, top: Vec<u32>, bottom: Vec<u32>) -> Ratio {
    Ratio { negative, top, bottom }
}

fn num(n: u32) -> Ratio {
    r(false, vec![n], vec![1])
}

fn frac(top: u32, bottom: u32) -> Ratio {
    r(false, vec![top], vec![bottom])
}

#[test]
fn int_pow_positive_zero_and_negative() {
    // 2^3 = 8
    assert!(check_int_pow(&num(2), false, 3, &num(8)));
    assert!(!check_int_pow(&num(2), false, 3, &num(9)));
    // 2^0 = 1
    assert!(check_int_pow(&num(2), false, 0, &num(1)));
    // 0^0 refused, 0^1 = 0 accepted
    assert!(!check_int_pow(&num(0), false, 0, &num(1)));
    assert!(check_int_pow(&num(0), false, 1, &num(0)));
    // 0^-1 refused
    assert!(!check_int_pow(&num(0), true, 1, &num(1)));
    // 2^-2 = 1/4
    assert!(check_int_pow(&num(2), true, 2, &frac(1, 4)));
    assert!(!check_int_pow(&num(2), true, 2, &num(4)));
    // unreduced equivalent output accepted: 2/8 == 1/4
    assert!(check_int_pow(&num(2), true, 2, &frac(2, 8)));
    // (1/2)^2 = 1/4
    assert!(check_int_pow(&frac(1, 2), false, 2, &frac(1, 4)));
}

#[test]
fn int_pow_rejects_zero_denominators() {
    assert!(!check_int_pow(&r(false, vec![1], vec![]), false, 1, &num(1)));
    assert!(!check_int_pow(&r(false, vec![1], vec![0]), false, 1, &num(1)));
    assert!(!check_int_pow(&num(2), false, 1, &r(false, vec![2], vec![])));
    assert!(!check_int_pow(&num(2), false, 1, &r(false, vec![2], vec![0])));
}

#[test]
fn radical_product_simplification() {
    // √12 = 2√3, i.e. 12 * 1 = 2^2 * 3
    assert!(check_radical_product(&num(12), &num(1), &num(2), &num(3)));
    // √2 * √3 = 1 * √6
    assert!(check_radical_product(&num(2), &num(3), &num(1), &num(6)));
    // √8 * √2 = 4 * 1
    assert!(check_radical_product(&num(8), &num(2), &num(4), &num(1)));
    // wrong remainder
    assert!(!check_radical_product(&num(12), &num(1), &num(2), &num(2)));
    // wrong coefficient
    assert!(!check_radical_product(&num(12), &num(1), &num(3), &num(3)));
}

#[test]
fn radical_product_rejects_negatives_and_zero_denominators() {
    assert!(!check_radical_product(&r(true, vec![2], vec![1]), &num(1), &num(1), &num(2)));
    assert!(!check_radical_product(&num(2), &r(true, vec![1], vec![1]), &num(1), &num(2)));
    assert!(!check_radical_product(&num(2), &num(1), &r(true, vec![1], vec![1]), &num(2)));
    assert!(!check_radical_product(&num(2), &num(1), &num(1), &r(true, vec![2], vec![1])));
    assert!(!check_radical_product(&r(false, vec![2], vec![]), &num(1), &num(1), &num(2)));
    assert!(!check_radical_product(&num(2), &num(1), &num(1), &r(false, vec![2], vec![0])));
}

#[test]
fn sqrt_bracket_accepts_and_rejects() {
    // 1.41 <= √2 <= 1.42
    assert!(check_sqrt_bracket(&num(2), &frac(141, 100), &frac(142, 100)));
    // exact square: 5 <= √25 <= 5
    assert!(check_sqrt_bracket(&num(25), &num(5), &num(5)));
    // 1.41 <= √2 but upper bound 1.41 fails
    assert!(!check_sqrt_bracket(&num(2), &frac(141, 100), &frac(141, 100)));
    // lower bound too high
    assert!(!check_sqrt_bracket(&num(2), &frac(142, 100), &frac(143, 100)));
    // negative radicand refused
    assert!(!check_sqrt_bracket(&r(true, vec![2], vec![1]), &num(0), &num(2)));
    // negative bounds refused
    assert!(!check_sqrt_bracket(&num(2), &r(true, vec![1], vec![1]), &num(2)));
    assert!(!check_sqrt_bracket(&num(2), &num(1), &r(true, vec![2], vec![1])));
}

#[test]
fn sqrt_bracket_rejects_zero_denominators() {
    assert!(!check_sqrt_bracket(&r(false, vec![2], vec![]), &num(1), &num(2)));
    assert!(!check_sqrt_bracket(&num(2), &r(false, vec![1], vec![0]), &num(2)));
    assert!(!check_sqrt_bracket(&num(2), &num(1), &r(false, vec![2], vec![0])));
}

#[test]
fn sqrt_order_comparisons() {
    // √2 < √3
    assert!(check_sqrt_order(&num(2), CmpOp::Lt, &num(3)));
    assert!(!check_sqrt_order(&num(3), CmpOp::Lt, &num(2)));
    assert!(!check_sqrt_order(&num(2), CmpOp::Lt, &num(2)));
    // equality and non-strict bounds
    assert!(check_sqrt_order(&num(2), CmpOp::Eq, &num(2)));
    assert!(check_sqrt_order(&num(4), CmpOp::Eq, &num(4)));
    assert!(check_sqrt_order(&num(2), CmpOp::Le, &num(2)));
    assert!(check_sqrt_order(&num(2), CmpOp::Ge, &num(2)));
    assert!(check_sqrt_order(&num(3), CmpOp::Gt, &num(2)));
    assert!(!check_sqrt_order(&num(2), CmpOp::Gt, &num(3)));
    // unreduced equality
    assert!(check_sqrt_order(&frac(2, 4), CmpOp::Eq, &frac(3, 6)));
    // negative operand refused
    assert!(!check_sqrt_order(&r(true, vec![2], vec![1]), CmpOp::Lt, &num(3)));
    assert!(!check_sqrt_order(&num(2), CmpOp::Lt, &r(true, vec![3], vec![1])));
}

#[test]
fn sqrt_order_rejects_zero_denominators() {
    assert!(!check_sqrt_order(&r(false, vec![2], vec![]), CmpOp::Lt, &num(3)));
    assert!(!check_sqrt_order(&num(2), CmpOp::Eq, &r(false, vec![2], vec![0])));
}

#[test]
fn scientific_notation_accepted() {
    // 3.5e4 = 35000 with sig = 7/2
    assert!(check_scientific(&frac(7, 2), false, 4, &num(35000)));
    // unreduced sig accepted: 35/10
    assert!(check_scientific(&frac(35, 10), false, 4, &num(35000)));
    // -2.5e-3 = -1/400 with sig = -5/2
    assert!(check_scientific(
        &r(true, vec![5], vec![2]),
        true,
        3,
        &r(true, vec![1], vec![400]),
    ));
    // 1 <= |sig| < 10 boundary: 1e2 = 100
    assert!(check_scientific(&num(1), false, 2, &num(100)));
    // 9.9e0 = 9.9
    assert!(check_scientific(&frac(99, 10), false, 0, &frac(99, 10)));
}

#[test]
fn scientific_notation_rejects_bad_mantissa_and_result() {
    // 0.5e2: |sig| < 1 refused
    assert!(!check_scientific(&frac(1, 2), false, 2, &num(50)));
    // 10e1: |sig| < 10 refused
    assert!(!check_scientific(&num(10), false, 1, &num(100)));
    // -0.5e2 refused
    assert!(!check_scientific(&r(true, vec![1], vec![2]), false, 2, &r(true, vec![50], vec![1])));
    // wrong output
    assert!(!check_scientific(&frac(7, 2), false, 4, &num(3500)));
    assert!(!check_scientific(&frac(7, 2), true, 4, &num(35000)));
    // zero denominator refused
    assert!(!check_scientific(&r(false, vec![7], vec![]), false, 1, &num(70)));
    assert!(!check_scientific(&frac(7, 2), false, 1, &r(false, vec![70], vec![0])));
}

#[test]
fn pythagorean_triples() {
    assert!(check_pythagoras(&num(3), &num(4), &num(5)));
    assert!(check_pythagoras(&num(4), &num(3), &num(5)));
    assert!(check_pythagoras(&num(5), &num(12), &num(13)));
    // scaled triple: 6-8-10
    assert!(check_pythagoras(&num(6), &num(8), &num(10)));
    // non-triples
    assert!(!check_pythagoras(&num(3), &num(4), &num(6)));
    assert!(!check_pythagoras(&num(5), &num(12), &num(12)));
}

#[test]
fn pythagoras_rejects_nonpositive_and_zero_denominators() {
    assert!(!check_pythagoras(&num(0), &num(4), &num(4)));
    assert!(!check_pythagoras(&num(3), &num(0), &num(3)));
    assert!(!check_pythagoras(&num(3), &num(4), &num(0)));
    assert!(!check_pythagoras(&r(true, vec![3], vec![1]), &num(4), &num(5)));
    assert!(!check_pythagoras(&r(false, vec![3], vec![]), &num(4), &num(5)));
    assert!(!check_pythagoras(&num(3), &r(false, vec![4], vec![0]), &num(5)));
    assert!(!check_pythagoras(&num(3), &num(4), &r(false, vec![5], vec![])));
}
