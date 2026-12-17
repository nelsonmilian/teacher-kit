//! Polynomial evaluation, equality, division-remainder, quadratic, and rational-expression checkers.
//!
//! Coefficients are stored in ascending degree order: `coeffs[0] + coeffs[1]*x + coeffs[2]*x^2 + ...`.
use super::fraction::{from_u128_pair, is_zero, Ratio};

/// The whole-number fraction `n / 1`.
fn nat(n: u128) -> Ratio {
    from_u128_pair(n, 1)
}

/// True when `f` has a nonzero denominator.
fn valid(f: &Ratio) -> bool {
    !is_zero(&f.bottom)
}

/// Evaluates `acc + x_pow * (coeffs[0] + coeffs[1]*x + ...)` by pulling one coefficient per step.
fn eval_poly_acc(coeffs: &[Ratio], x: &Ratio, x_pow: Ratio, acc: Ratio) -> Option<Ratio> {
    if coeffs.is_empty() {
        return Some(acc);
    }
    let c = &coeffs[0];
    if is_zero(&c.bottom) {
        return None;
    }
    let next_acc = acc + c.clone() * x_pow.clone();
    let next_pow = x_pow * x.clone();
    eval_poly_acc(&coeffs[1..], x, next_pow, next_acc)
}

/// True when `x`, `out`, and every coefficient in `coeffs` are valid, and
/// sum_of coeffs[i] * x^i == out.
pub fn check_poly_eval(coeffs: &[Ratio], x: &Ratio, out: &Ratio) -> bool {
    if !valid(x) || !valid(out) {
        return false;
    }
    match eval_poly_acc(coeffs, x, nat(1), nat(0)) {
        Some(v) => v == *out,
        None => false,
    }
}

/// True when every coefficient in `cs` is valid and equal to zero.
fn all_zero(cs: &[Ratio]) -> bool {
    if cs.is_empty() {
        return true;
    }
    let c = &cs[0];
    if !valid(c) {
        return false;
    }
    if !(*c == nat(0)) {
        return false;
    }
    all_zero(&cs[1..])
}

/// Agrees on the overlapping prefix; the longer tail must consist of zeros.
fn poly_eq_at(a: &[Ratio], b: &[Ratio]) -> bool {
    if a.is_empty() {
        return all_zero(b);
    }
    if b.is_empty() {
        return all_zero(a);
    }
    let ca = &a[0];
    let cb = &b[0];
    if !valid(ca) || !valid(cb) {
        return false;
    }
    if !(*ca == *cb) {
        return false;
    }
    poly_eq_at(&a[1..], &b[1..])
}

/// Polynomial equality / normalized rewrite checker:
/// True when every coefficient in `a` and `b` is valid and `a` and `b` agree on every
/// overlapping coefficient, with all extra trailing coefficients of the longer slice equal to 0.
pub fn check_poly_eq(a: &[Ratio], b: &[Ratio]) -> bool {
    poly_eq_at(a, b)
}

/// Pointwise polynomial division certificate:
/// True when all coefficients and `x` are valid, `d(x)` is nonzero, and
/// p(x) == q(x) * d(x) + r(x).
pub fn check_poly_div_rem_at(
    p: &[Ratio], d: &[Ratio], q: &[Ratio], r: &[Ratio], x: &Ratio,
) -> bool {
    if !valid(x) {
        return false;
    }
    let Some(px) = eval_poly_acc(p, x, nat(1), nat(0)) else {
        return false;
    };
    let Some(dx) = eval_poly_acc(d, x, nat(1), nat(0)) else {
        return false;
    };
    if dx == nat(0) {
        return false;
    }
    let Some(qx) = eval_poly_acc(q, x, nat(1), nat(0)) else {
        return false;
    };
    let Some(rx) = eval_poly_acc(r, x, nat(1), nat(0)) else {
        return false;
    };
    px == qx * dx + rx
}

/// True when a, b, c, disc are valid and disc = b^2 - 4*a*c.
pub fn check_quadratic_disc(a: &Ratio, b: &Ratio, c: &Ratio, disc: &Ratio) -> bool {
    if !valid(a) || !valid(b) || !valid(c) || !valid(disc) {
        return false;
    }
    let rhs = b.clone() * b.clone() - nat(4) * a.clone() * c.clone();
    *disc == rhs
}

/// True when a, b, c, root are valid, a is nonzero, and a*root^2 + b*root + c = 0.
pub fn check_quadratic_root(a: &Ratio, b: &Ratio, c: &Ratio, root: &Ratio) -> bool {
    if !valid(a) || !valid(b) || !valid(c) || !valid(root) {
        return false;
    }
    if *a == nat(0) {
        return false;
    }
    let lhs = a.clone() * root.clone() * root.clone() + b.clone() * root.clone() + c.clone();
    lhs == nat(0)
}

/// Vieta complete-roots certificate for a*x^2 + b*x + c = 0 (a nonzero):
/// True when all 5 fractions are valid, a is nonzero,
/// a*(r1 + r2) = -b, and a*(r1 * r2) = c.
pub fn check_quadratic_vieta(
    a: &Ratio, b: &Ratio, c: &Ratio, r1: &Ratio, r2: &Ratio,
) -> bool {
    if !valid(a) || !valid(b) || !valid(c) || !valid(r1) || !valid(r2) {
        return false;
    }
    if *a == nat(0) {
        return false;
    }
    let sum_ok = a.clone() * (r1.clone() + r2.clone()) == -(b.clone());
    let prod_ok = a.clone() * (r1.clone() * r2.clone()) == c.clone();
    sum_ok && prod_ok
}

/// Rational expression equivalence at point `x` with domain guard:
/// True when all coefficients and `x` are valid, d1(x) is nonzero, d2(x) is nonzero,
/// and n1(x) * d2(x) == n2(x) * d1(x).
pub fn check_rational_expr_at(
    n1: &[Ratio], d1: &[Ratio], n2: &[Ratio], d2: &[Ratio], x: &Ratio,
) -> bool {
    if !valid(x) {
        return false;
    }
    let Some(n1x) = eval_poly_acc(n1, x, nat(1), nat(0)) else {
        return false;
    };
    let Some(d1x) = eval_poly_acc(d1, x, nat(1), nat(0)) else {
        return false;
    };
    let Some(n2x) = eval_poly_acc(n2, x, nat(1), nat(0)) else {
        return false;
    };
    let Some(d2x) = eval_poly_acc(d2, x, nat(1), nat(0)) else {
        return false;
    };
    if d1x == nat(0) {
        return false;
    }
    if d2x == nat(0) {
        return false;
    }
    n1x * d2x == n2x * d1x
}

/// Excluded domain point certificate:
/// True when every coefficient of `den` and `excl` are valid and den(excl) == 0.
pub fn check_domain_excluded(den: &[Ratio], excl: &Ratio) -> bool {
    if !valid(excl) {
        return false;
    }
    match eval_poly_acc(den, excl, nat(1), nat(0)) {
        Some(v) => v == nat(0),
        None => false,
    }
}

#[cfg(test)]
mod tests;
