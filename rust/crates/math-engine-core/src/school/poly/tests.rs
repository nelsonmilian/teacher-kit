use super::{
    check_domain_excluded, check_poly_div_rem_at, check_poly_eq, check_poly_eval,
    check_quadratic_disc, check_quadratic_root, check_quadratic_vieta, check_rational_expr_at,
};
use crate::school::fraction::Ratio;

fn r(negative: bool, top: Vec<u32>, bottom: Vec<u32>) -> Ratio {
    Ratio { negative, top, bottom }
}

fn pos(n: u32) -> Ratio {
    r(false, vec![n], vec![1])
}

fn neg(n: u32) -> Ratio {
    r(true, vec![n], vec![1])
}

fn frac(num: u32, den: u32) -> Ratio {
    r(false, vec![num], vec![den])
}

fn bad() -> Ratio {
    r(false, vec![1], vec![0])
}

// ---- check_poly_eval ----

#[test]
fn poly_eval_ascending_coeffs() {
    // 1 + 2x + 3x^2 at x = 2 is 1 + 4 + 12 = 17
    let coeffs = [pos(1), pos(2), pos(3)];
    assert!(check_poly_eval(&coeffs, &pos(2), &pos(17)));
    assert!(!check_poly_eval(&coeffs, &pos(2), &pos(16)));
    // at x = 0 only the constant term survives
    assert!(check_poly_eval(&coeffs, &pos(0), &pos(1)));
    assert!(!check_poly_eval(&coeffs, &pos(0), &pos(0)));
    // at x = 3: 1 + 6 + 27 = 34
    assert!(check_poly_eval(&coeffs, &pos(3), &pos(34)));
}

#[test]
fn poly_eval_linear_rational_and_empty() {
    // 1/2 + (1/2)x at x = 3 is 2
    let coeffs = [frac(1, 2), frac(1, 2)];
    assert!(check_poly_eval(&coeffs, &pos(3), &pos(2)));
    assert!(!check_poly_eval(&coeffs, &pos(3), &frac(3, 2)));
    // empty coefficient slice is the zero polynomial
    let empty: [Ratio; 0] = [];
    assert!(check_poly_eval(&empty, &pos(5), &pos(0)));
    assert!(!check_poly_eval(&empty, &pos(5), &pos(1)));
    // single zero coefficient
    let zero_poly = [pos(0)];
    assert!(check_poly_eval(&zero_poly, &pos(9), &pos(0)));
    // negative value: x^2 - 1 at x = 0 is -1
    let poly = [neg(1), pos(0), pos(1)];
    assert!(check_poly_eval(&poly, &pos(0), &neg(1)));
    assert!(check_poly_eval(&poly, &pos(2), &pos(3)));
}

#[test]
fn poly_eval_rejects_zero_denominators() {
    let coeffs = [pos(1), pos(2)];
    assert!(!check_poly_eval(&coeffs, &bad(), &pos(3)));
    assert!(!check_poly_eval(&coeffs, &pos(1), &bad()));
    let bad_coeffs = [pos(1), bad()];
    assert!(!check_poly_eval(&bad_coeffs, &pos(1), &pos(3)));
    // even a matching zero output is rejected
    let empty: [Ratio; 0] = [];
    assert!(!check_poly_eval(&empty, &bad(), &pos(0)));
}

// ---- check_poly_eq ----

#[test]
fn poly_eq_trailing_zeros() {
    let a = [pos(1), pos(2), pos(0), pos(0)];
    let b = [pos(1), pos(2)];
    assert!(check_poly_eq(&a, &b));
    assert!(check_poly_eq(&b, &a));
    assert!(check_poly_eq(&b, &b));
    let all_zero_a = [pos(0), pos(0)];
    let all_zero_b = [pos(0)];
    assert!(check_poly_eq(&all_zero_a, &all_zero_b));
    let empty: [Ratio; 0] = [];
    assert!(check_poly_eq(&empty, &all_zero_a));
    assert!(check_poly_eq(&all_zero_a, &empty));
    assert!(check_poly_eq(&empty, &empty));
}

#[test]
fn poly_eq_value_and_unreduced() {
    // 1/2 + x equals 2/4 + 2/2 * x
    let a = [frac(1, 2), pos(1)];
    let b = [frac(2, 4), frac(2, 2)];
    assert!(check_poly_eq(&a, &b));
    // different constant
    let c = [pos(1), pos(2), pos(3)];
    let d = [pos(1), pos(2)];
    assert!(!check_poly_eq(&c, &d));
    // nonzero extra trailing coefficient
    assert!(!check_poly_eq(&d, &c));
    // different leading coefficient
    let e = [pos(1), pos(3)];
    let f = [pos(1), pos(2)];
    assert!(!check_poly_eq(&e, &f));
    // sign differs
    let g = [neg(1), pos(1)];
    let h = [pos(1), pos(1)];
    assert!(!check_poly_eq(&g, &h));
}

#[test]
fn poly_eq_rejects_zero_denominators() {
    assert!(!check_poly_eq(&[pos(1), bad()], &[pos(1), pos(2)]));
    assert!(!check_poly_eq(&[pos(1), pos(2)], &[pos(1), bad()]));
    // a zero-denominator zero coefficient is still rejected
    assert!(!check_poly_eq(&[pos(1)], &[pos(1), bad()]));
    assert!(!check_poly_eq(&[pos(1), bad()], &[pos(1)]));
    assert!(!check_poly_eq(&[bad()], &[bad()]));
}

// ---- check_poly_div_rem_at ----

#[test]
fn poly_div_rem_pointwise() {
    // x^2 - 1 = (x + 1)(x - 1) + 0
    let p = [neg(1), pos(0), pos(1)];
    let d = [neg(1), pos(1)];
    let q = [pos(1), pos(1)];
    let zero_r = [pos(0)];
    assert!(check_poly_div_rem_at(&p, &d, &q, &zero_r, &pos(2)));
    assert!(check_poly_div_rem_at(&p, &d, &q, &zero_r, &pos(3)));
    // the remainder may also be the empty slice
    let empty: [Ratio; 0] = [];
    assert!(check_poly_div_rem_at(&p, &d, &q, &empty, &pos(3)));
    // wrong quotient: 1*(x-1) + 0 at x = 2 gives 1, not 3
    assert!(!check_poly_div_rem_at(&p, &d, &[pos(1)], &zero_r, &pos(2)));
    // wrong remainder
    assert!(!check_poly_div_rem_at(&p, &d, &q, &[pos(1)], &pos(2)));
}

#[test]
fn poly_div_rem_with_nonzero_remainder() {
    // x^2 + 1 = x * x + 1
    let p = [pos(1), pos(0), pos(1)];
    let d = [pos(0), pos(1)];
    let q = [pos(0), pos(1)];
    let rem = [pos(1)];
    assert!(check_poly_div_rem_at(&p, &d, &q, &rem, &pos(2)));
    assert!(check_poly_div_rem_at(&p, &d, &q, &rem, &pos(3)));
    assert!(!check_poly_div_rem_at(&p, &d, &q, &[pos(0)], &pos(2)));
}

#[test]
fn poly_div_rem_rejects_zero_divisor_and_bad_inputs() {
    // x^2 - 1 divided by x - 2, evaluated at x = 2: the divisor vanishes
    let p = [neg(1), pos(0), pos(1)];
    let d = [neg(2), pos(1)];
    let q = [pos(2), pos(1)];
    let rem = [pos(3)];
    assert!(!check_poly_div_rem_at(&p, &d, &q, &rem, &pos(2)));
    // the same certificate is fine at x = 3: 8 = 5*1 + 3
    assert!(check_poly_div_rem_at(&p, &d, &q, &rem, &pos(3)));
    // zero polynomial as divisor
    let zero_d = [pos(0)];
    assert!(!check_poly_div_rem_at(&p, &zero_d, &q, &rem, &pos(3)));
    // empty divisor evaluates to zero
    let empty: [Ratio; 0] = [];
    assert!(!check_poly_div_rem_at(&p, &empty, &q, &rem, &pos(3)));
    // zero denominators anywhere are rejected
    let d0 = [neg(1), pos(1)];
    let q0 = [pos(1), pos(1)];
    let r0 = [pos(0)];
    assert!(!check_poly_div_rem_at(&p, &d0, &q0, &r0, &bad()));
    assert!(!check_poly_div_rem_at(&[neg(1), pos(0), bad()], &d0, &q0, &r0, &pos(2)));
    assert!(!check_poly_div_rem_at(&p, &[bad(), pos(1)], &q0, &r0, &pos(2)));
    assert!(!check_poly_div_rem_at(&p, &d0, &[bad()], &r0, &pos(2)));
    assert!(!check_poly_div_rem_at(&p, &d0, &q0, &[bad()], &pos(2)));
}

// ---- check_quadratic_disc ----

#[test]
fn quadratic_disc_cases() {
    // x^2 - 3x + 2: 9 - 8 = 1
    assert!(check_quadratic_disc(&pos(1), &neg(3), &pos(2), &pos(1)));
    assert!(!check_quadratic_disc(&pos(1), &neg(3), &pos(2), &pos(2)));
    // 2x^2 + 5x + 3: 25 - 24 = 1
    assert!(check_quadratic_disc(&pos(2), &pos(5), &pos(3), &pos(1)));
    // x^2 + 1: 0 - 4 = -4
    assert!(check_quadratic_disc(&pos(1), &pos(0), &pos(1), &neg(4)));
    // 2x^2 - 10x + 12: 100 - 96 = 4
    assert!(check_quadratic_disc(&pos(2), &neg(10), &pos(12), &pos(4)));
    // rational coefficients: (1/2)x^2 + x + 1/2 has discriminant 1 - 1 = 0
    assert!(check_quadratic_disc(&frac(1, 2), &pos(1), &frac(1, 2), &pos(0)));
}

#[test]
fn quadratic_disc_rejects_zero_denominators() {
    assert!(!check_quadratic_disc(&bad(), &neg(3), &pos(2), &pos(1)));
    assert!(!check_quadratic_disc(&pos(1), &bad(), &pos(2), &pos(1)));
    assert!(!check_quadratic_disc(&pos(1), &neg(3), &bad(), &pos(1)));
    assert!(!check_quadratic_disc(&pos(1), &neg(3), &pos(2), &bad()));
}

// ---- check_quadratic_root ----

#[test]
fn quadratic_root_cases() {
    // x^2 - 5x + 6 has roots 2 and 3
    assert!(check_quadratic_root(&pos(1), &neg(5), &pos(6), &pos(2)));
    assert!(check_quadratic_root(&pos(1), &neg(5), &pos(6), &pos(3)));
    assert!(!check_quadratic_root(&pos(1), &neg(5), &pos(6), &pos(4)));
    assert!(!check_quadratic_root(&pos(1), &neg(5), &pos(6), &pos(0)));
    // 2x^2 - x - 6 has roots 2 and -3/2
    assert!(check_quadratic_root(&pos(2), &neg(1), &neg(6), &pos(2)));
    let minus_three_halves = r(true, vec![3], vec![2]);
    assert!(check_quadratic_root(&pos(2), &neg(1), &neg(6), &minus_three_halves));
    assert!(!check_quadratic_root(&pos(2), &neg(1), &neg(6), &frac(3, 2)));
    // a repeated root: x^2 - 2x + 1 at 1
    assert!(check_quadratic_root(&pos(1), &neg(2), &pos(1), &pos(1)));
    // rational coefficients: (1/2)x^2 - (1/2) at x = 1
    assert!(check_quadratic_root(&frac(1, 2), &pos(0), &r(true, vec![1], vec![2]), &pos(1)));
}

#[test]
fn quadratic_root_rejects_zero_leading_and_bad_denominators() {
    // a = 0 is not a quadratic
    assert!(!check_quadratic_root(&pos(0), &neg(5), &pos(6), &pos(2)));
    assert!(!check_quadratic_root(&pos(0), &pos(0), &pos(0), &pos(2)));
    assert!(!check_quadratic_root(&bad(), &neg(5), &pos(6), &pos(2)));
    assert!(!check_quadratic_root(&pos(1), &bad(), &pos(6), &pos(2)));
    assert!(!check_quadratic_root(&pos(1), &neg(5), &bad(), &pos(2)));
    assert!(!check_quadratic_root(&pos(1), &neg(5), &pos(6), &bad()));
}

// ---- check_quadratic_vieta ----

#[test]
fn quadratic_vieta_cases() {
    // x^2 - 5x + 6: r1 + r2 = 5 = -b, r1*r2 = 6 = c
    assert!(check_quadratic_vieta(&pos(1), &neg(5), &pos(6), &pos(2), &pos(3)));
    assert!(check_quadratic_vieta(&pos(1), &neg(5), &pos(6), &pos(3), &pos(2)));
    // 2x^2 - 10x + 12: 2*(2+3) = 10 = -(-10), 2*(2*3) = 12
    assert!(check_quadratic_vieta(&pos(2), &neg(10), &pos(12), &pos(2), &pos(3)));
    // wrong second root: 1*(2+4) = 6, but -b = 5
    assert!(!check_quadratic_vieta(&pos(1), &neg(5), &pos(6), &pos(2), &pos(4)));
    // right sum, wrong product: 1*(2+3) = 5, but 2*3 = 6 != 5
    assert!(!check_quadratic_vieta(&pos(1), &neg(5), &pos(5), &pos(2), &pos(3)));
    // repeated root: x^2 - 2x + 1
    assert!(check_quadratic_vieta(&pos(1), &neg(2), &pos(1), &pos(1), &pos(1)));
    // rational roots: 2x^2 + x - 1 = (2x - 1)(x + 1), roots 1/2 and -1
    let half = frac(1, 2);
    let minus_one = neg(1);
    assert!(check_quadratic_vieta(&pos(2), &pos(1), &neg(1), &half, &minus_one));
}

#[test]
fn quadratic_vieta_rejects_zero_leading_and_bad_denominators() {
    assert!(!check_quadratic_vieta(&pos(0), &neg(5), &pos(6), &pos(2), &pos(3)));
    assert!(!check_quadratic_vieta(&bad(), &neg(5), &pos(6), &pos(2), &pos(3)));
    assert!(!check_quadratic_vieta(&pos(1), &bad(), &pos(6), &pos(2), &pos(3)));
    assert!(!check_quadratic_vieta(&pos(1), &neg(5), &bad(), &pos(2), &pos(3)));
    assert!(!check_quadratic_vieta(&pos(1), &neg(5), &pos(6), &bad(), &pos(3)));
    assert!(!check_quadratic_vieta(&pos(1), &neg(5), &pos(6), &pos(2), &bad()));
}

// ---- check_rational_expr_at ----

#[test]
fn rational_expr_cancellation_at_point() {
    // (x^2 - 1) / (x - 1) = (x + 1) / 1 at x = 2
    let n1 = [neg(1), pos(0), pos(1)];
    let d1 = [neg(1), pos(1)];
    let n2 = [pos(1), pos(1)];
    let d2 = [pos(1)];
    assert!(check_rational_expr_at(&n1, &d1, &n2, &d2, &pos(2)));
    assert!(check_rational_expr_at(&n1, &d1, &n2, &d2, &pos(3)));
    // wrong right-hand side: (1 + 2x) / 1 at x = 2 gives 5, not 3
    let wrong_n2 = [pos(1), pos(2)];
    assert!(!check_rational_expr_at(&n1, &d1, &wrong_n2, &d2, &pos(2)));
    // (2x + 2) / 2 = (x + 1) / 1 at x = 2: 6/2 = 3/1
    let two_n = [pos(2), pos(2)];
    let two_d = [pos(2)];
    assert!(check_rational_expr_at(&two_n, &two_d, &n2, &d2, &pos(2)));
}

#[test]
fn rational_expr_domain_guards() {
    // At x = 1 the original denominator vanishes, so the cancellation is not valid there.
    let n1 = [neg(1), pos(0), pos(1)];
    let d1 = [neg(1), pos(1)];
    let n2 = [pos(1), pos(1)];
    let d2 = [pos(1)];
    assert!(!check_rational_expr_at(&n1, &d1, &n2, &d2, &pos(1)));
    // A vanishing right-hand denominator is also rejected.
    let zero_d2 = [pos(0)];
    assert!(!check_rational_expr_at(&n1, &d1, &n2, &zero_d2, &pos(2)));
    let empty: [Ratio; 0] = [];
    assert!(!check_rational_expr_at(&n1, &d1, &n2, &empty, &pos(2)));
    assert!(!check_rational_expr_at(&n1, &empty, &n2, &d2, &pos(2)));
    // x = 0 with denominators that vanish at zero
    let x_d = [pos(0), pos(1)];
    assert!(!check_rational_expr_at(&n2, &x_d, &n2, &d2, &pos(0)));
    // zero denominators in coefficients or in x
    assert!(!check_rational_expr_at(&n1, &d1, &n2, &d2, &bad()));
    assert!(!check_rational_expr_at(&[neg(1), pos(0), bad()], &d1, &n2, &d2, &pos(2)));
    assert!(!check_rational_expr_at(&n1, &[bad(), pos(1)], &n2, &d2, &pos(2)));
    assert!(!check_rational_expr_at(&n1, &d1, &[bad()], &d2, &pos(2)));
    assert!(!check_rational_expr_at(&n1, &d1, &n2, &[bad()], &pos(2)));
}

// ---- check_domain_excluded ----

#[test]
fn domain_excluded_cases() {
    // x - 1 vanishes at 1
    let den = [neg(1), pos(1)];
    assert!(check_domain_excluded(&den, &pos(1)));
    assert!(!check_domain_excluded(&den, &pos(0)));
    assert!(!check_domain_excluded(&den, &pos(2)));
    // (x - 1)^2 = x^2 - 2x + 1 vanishes at 1
    let squared = [pos(1), neg(2), pos(1)];
    assert!(check_domain_excluded(&squared, &pos(1)));
    assert!(!check_domain_excluded(&squared, &pos(2)));
    // x^2 - 4 vanishes at 2 and -2
    let quartic = [neg(4), pos(0), pos(1)];
    assert!(check_domain_excluded(&quartic, &pos(2)));
    assert!(check_domain_excluded(&quartic, &neg(2)));
    assert!(!check_domain_excluded(&quartic, &pos(3)));
    // the constant polynomial 1 vanishes nowhere
    assert!(!check_domain_excluded(&[pos(1)], &pos(0)));
    assert!(!check_domain_excluded(&[pos(1)], &pos(7)));
    // rational coefficients: (1/2)x - 1/2 vanishes at 1
    let scaled = [r(true, vec![1], vec![2]), frac(1, 2)];
    assert!(check_domain_excluded(&scaled, &pos(1)));
    assert!(!check_domain_excluded(&scaled, &pos(4)));
    assert!(!check_domain_excluded(&scaled, &pos(2)));
}

#[test]
fn domain_excluded_rejects_zero_denominators() {
    let den = [neg(1), pos(1)];
    assert!(!check_domain_excluded(&den, &bad()));
    assert!(!check_domain_excluded(&[neg(1), bad()], &pos(1)));
    assert!(!check_domain_excluded(&[bad()], &pos(0)));
    let empty: [Ratio; 0] = [];
    assert!(check_domain_excluded(&empty, &pos(1)));
    assert!(!check_domain_excluded(&empty, &bad()));
}
