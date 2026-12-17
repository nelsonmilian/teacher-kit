//! The fractions of the proved core against the `num` library, which is used here as a second opinion only.
use super::*;
use crate::school::lesson::Number;
use crate::school::Scalar;
use core::cmp::Ordering;
use num_bigint::{BigInt, BigUint, Sign};
use num_rational::BigRational;
use num_traits::{Signed, Zero};

fn theirs(f: &Ratio) -> BigRational {
    let sign = if f.negative { Sign::Minus } else { Sign::Plus };
    let top = BigInt::from_biguint(sign, BigUint::new(f.top.clone()));
    BigRational::new(top, BigInt::from(BigUint::new(f.bottom.clone())))
}

fn ours(q: &BigRational) -> Ratio {
    Ratio {
        negative: q.is_negative(),
        top: q.numer().magnitude().to_u32_digits(),
        bottom: q.denom().magnitude().to_u32_digits(),
    }
}

/// Whole numbers of one to five digits in base 2^32, with the edges of a digit among them.
fn wholes() -> Vec<BigUint> {
    let mut seed: u64 = 0x9E37_79B9_7F4A_7C15;
    let mut next = || {
        seed = seed.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
        (seed >> 32) as u32
    };
    let mut out: Vec<BigUint> = [0u128, 1, 2, 3, 7, 10, 4294967295, 4294967296, 4294967297, u64::MAX as u128, 1 << 64, u128::MAX]
        .iter()
        .map(|n| BigUint::from(*n))
        .collect();
    for digits in 1..=5 {
        for _ in 0..3 {
            out.push(BigUint::new((0..digits).map(|_| next()).collect()));
        }
        out.push(BigUint::new(vec![u32::MAX; digits]));
    }
    out
}

/// Fractions of both signs over those whole numbers, zero among them.
fn samples() -> Vec<BigRational> {
    let wholes = wholes();
    let mut out = Vec::new();
    for (i, top) in wholes.iter().enumerate() {
        let bottom = &wholes[(i * 7 + 3) % wholes.len()];
        if bottom.is_zero() {
            continue;
        }
        let q = BigRational::new(BigInt::from(top.clone()), BigInt::from(bottom.clone()));
        out.push(-q.clone());
        out.push(q);
    }
    out
}

#[test]
fn sums_differences_and_products_are_the_exact_ones() {
    let samples = samples();
    assert!(samples.len() > 50);
    for a in &samples {
        for b in &samples {
            assert_eq!(theirs(&(ours(a) + ours(b))), a + b, "{a} + {b}");
            assert_eq!(theirs(&(ours(a) - ours(b))), a - b, "{a} - {b}");
            assert_eq!(theirs(&(ours(a) * ours(b))), a * b, "{a} * {b}");
        }
        assert_eq!(theirs(&-ours(a)), -a, "-{a}");
        assert_eq!(theirs(&ours(a).clone()), *a);
    }
}

#[test]
fn a_quotient_is_exact_and_a_zero_divisor_is_refused() {
    let samples = samples();
    for a in &samples {
        for b in &samples {
            match ours(a).quotient(ours(b)) {
                Ok(q) => assert_eq!(theirs(&q), a / b, "{a} / {b}"),
                Err(ZeroDivisor) => assert!(b.is_zero(), "{a} / {b}"),
            }
        }
    }
    let zero = Ratio { negative: true, top: vec![0, 0], bottom: vec![5] };
    assert!(Ratio::natural(1).quotient(zero).is_err());
}

#[test]
fn the_sign_is_read_from_the_value_so_a_negative_zero_is_zero() {
    for a in &samples() {
        assert_eq!(ours(a).cmp_zero(), a.cmp(&BigRational::zero()), "{a}");
    }
    let zero = Ratio { negative: true, top: vec![0, 0, 0], bottom: vec![9, 1] };
    assert!(zero.cmp_zero() == Ordering::Equal);
    assert!(Ratio { negative: true, top: vec![0, 1], bottom: vec![1] }.cmp_zero() == Ordering::Less);
}

#[test]
fn two_fractions_are_equal_when_their_values_are() {
    let samples = samples();
    for a in &samples {
        for b in &samples {
            assert_eq!(ours(a) == ours(b), a == b, "{a} = {b}");
        }
    }
    // Not reduced, with digits of zero at the high end, and with the sign on a zero.
    let half = Ratio { negative: false, top: vec![1], bottom: vec![2] };
    let same = Ratio { negative: false, top: vec![u32::MAX, 0, 0], bottom: vec![u32::MAX - 1, 1, 0] };
    assert!(half == same);
    let plus = Ratio { negative: false, top: vec![], bottom: vec![1] };
    let minus = Ratio { negative: true, top: vec![0], bottom: vec![3] };
    assert!(plus == minus);
    assert!(!(half == plus));
}

#[test]
fn a_whole_number_of_any_128_bit_size_is_read_exactly() {
    for n in [0u128, 1, 4294967295, 4294967296, u64::MAX as u128, 1 << 64, 1 << 96, u128::MAX - 1, u128::MAX] {
        let read = Ratio::natural(n);
        assert_eq!(theirs(&read), BigRational::from_integer(BigInt::from(n)), "{n}");
        assert!(!read.negative);
    }
}

#[test]
fn a_long_chain_of_operations_stays_exact() {
    // (a + b) * (a - b) = a*a - b*b, through values that outgrow any machine word.
    let samples = samples();
    for pair in samples.windows(2) {
        let (a, b) = (&pair[0], &pair[1]);
        let left = (ours(a) + ours(b)) * (ours(a) - ours(b));
        let right = ours(a) * ours(a) - ours(b) * ours(b);
        assert!(left == right, "{a}, {b}");
        assert_eq!(theirs(&left), (a + b) * (a - b));
    }
}

#[test]
fn arithmetic_checkers_accept_exact_results_and_reject_wrong_or_invalid_ones() {
    let invalid = Ratio { negative: false, top: vec![1], bottom: vec![0, 0] };
    let zero_pos = Ratio { negative: false, top: vec![], bottom: vec![1] };
    let zero_neg = Ratio { negative: true, top: vec![0, 0], bottom: vec![7] };
    let half = Ratio { negative: false, top: vec![1], bottom: vec![2] };
    let half_unreduced = Ratio { negative: false, top: vec![3, 0], bottom: vec![6, 0] };
    let third = Ratio { negative: false, top: vec![1], bottom: vec![3] };
    let five_sixths = Ratio { negative: false, top: vec![5], bottom: vec![6] };
    let sixth = Ratio { negative: false, top: vec![1], bottom: vec![6] };
    let three_halves = Ratio { negative: false, top: vec![3], bottom: vec![2] };

    assert!(check_same(&half, &half_unreduced));
    assert!(check_same(&zero_pos, &zero_neg));
    assert!(!check_same(&half, &third));
    assert!(!check_same(&invalid, &invalid));
    assert!(!check_same(&half, &invalid));

    assert!(check_sum(&half, &third, &five_sixths));
    assert!(!check_sum(&half, &third, &sixth));
    assert!(!check_sum(&invalid, &third, &five_sixths));
    assert!(!check_sum(&half, &invalid, &five_sixths));
    assert!(!check_sum(&half, &third, &invalid));

    assert!(check_difference(&half, &third, &sixth));
    assert!(!check_difference(&half, &third, &five_sixths));
    assert!(!check_difference(&half, &third, &invalid));

    assert!(check_product(&half, &third, &sixth));
    assert!(!check_product(&half, &third, &five_sixths));
    assert!(!check_product(&half, &third, &invalid));

    assert!(check_quotient(&half, &third, &three_halves));
    assert!(!check_quotient(&half, &third, &sixth));
    assert!(!check_quotient(&half, &zero_pos, &zero_pos));
    assert!(!check_quotient(&zero_pos, &zero_neg, &zero_pos));
    assert!(!check_quotient(&half, &third, &invalid));

    assert!(check_zero_divisor(&zero_pos));
    assert!(check_zero_divisor(&zero_neg));
    assert!(!check_zero_divisor(&half));
    assert!(!check_zero_divisor(&invalid));

    let samples = samples();
    for pair in samples.windows(2) {
        let (a, b) = (&pair[0], &pair[1]);
        let (ra, rb) = (ours(a), ours(b));
        let sum = ours(&(a + b));
        let diff = ours(&(a - b));
        let prod = ours(&(a * b));
        let wrong_sum = ours(&(a + b + BigRational::from_integer(1.into())));
        assert!(check_sum(&ra, &rb, &sum));
        assert!(!check_sum(&ra, &rb, &wrong_sum));
        assert!(check_difference(&ra, &rb, &diff));
        assert!(check_product(&ra, &rb, &prod));
        if b.is_zero() {
            assert!(check_zero_divisor(&rb));
            assert!(!check_quotient(&ra, &rb, &zero_pos));
        } else {
            assert!(!check_zero_divisor(&rb));
            let quot = ours(&(a / b));
            assert!(check_quotient(&ra, &rb, &quot));
            let wrong_quot = ours(&(a / b + BigRational::from_integer(1.into())));
            assert!(!check_quotient(&ra, &rb, &wrong_quot));
        }
    }
}
