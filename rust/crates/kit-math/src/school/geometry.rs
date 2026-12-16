//! Line, half-plane, coordinate-plane, and angle checks for exact fractions.
use super::fraction::{from_u128_pair, is_zero, Ratio};
use super::order::{check_order, CmpOp};
use super::Scalar;
use core::cmp::Ordering;

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum LineRel {
    Parallel,
    Perpendicular,
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum AnglePairKind {
    Complementary,
    Supplementary,
}

/// True when all 5 fractions are valid, x1 != x2, and y2 - y1 = slope * (x2 - x1).
pub fn check_slope(x1: &Ratio, y1: &Ratio, x2: &Ratio, y2: &Ratio, slope: &Ratio) -> bool {
    if is_zero(&x1.bottom)
        || is_zero(&y1.bottom)
        || is_zero(&x2.bottom)
        || is_zero(&y2.bottom)
        || is_zero(&slope.bottom)
    {
        return false;
    }
    if *x1 == *x2 {
        return false;
    }
    let dy = y2.clone() - y1.clone();
    let dx = x2.clone() - x1.clone();
    dy == slope.clone() * dx
}

/// True when all 5 fractions are valid and a*x + b*y = c.
pub fn check_point_on_line(a: &Ratio, b: &Ratio, c: &Ratio, x: &Ratio, y: &Ratio) -> bool {
    if is_zero(&a.bottom)
        || is_zero(&b.bottom)
        || is_zero(&c.bottom)
        || is_zero(&x.bottom)
        || is_zero(&y.bottom)
    {
        return false;
    }
    let lhs = a.clone() * x.clone() + b.clone() * y.clone();
    lhs == *c
}

/// True when m1, m2 are valid and either m1 = m2 (Parallel) or m1 * m2 = -1 (Perpendicular).
pub fn check_line_rel(rel: LineRel, m1: &Ratio, m2: &Ratio) -> bool {
    if is_zero(&m1.bottom) || is_zero(&m2.bottom) {
        return false;
    }
    // Mutation site: drop the `-` from the perpendicular target below.
    // Then `m1 * m2 = 1` is accepted and `m1 * m2 = -1` is rejected.
    match rel {
        LineRel::Parallel => *m1 == *m2,
        LineRel::Perpendicular => (m1.clone() * m2.clone()) == -(from_u128_pair(1, 1)),
    }
}

/// True when all 5 fractions are valid and (a*x + b*y) `op` c holds (using `check_order`).
pub fn check_halfplane(
    a: &Ratio,
    b: &Ratio,
    c: &Ratio,
    op: CmpOp,
    x: &Ratio,
    y: &Ratio,
) -> bool {
    if is_zero(&a.bottom)
        || is_zero(&b.bottom)
        || is_zero(&c.bottom)
        || is_zero(&x.bottom)
        || is_zero(&y.bottom)
    {
        return false;
    }
    let lhs = a.clone() * x.clone() + b.clone() * y.clone();
    check_order(&lhs, c, op)
}

/// True when all 6 fractions are valid and 2*mx = x1 + x2, 2*my = y1 + y2.
pub fn check_midpoint(
    x1: &Ratio,
    y1: &Ratio,
    x2: &Ratio,
    y2: &Ratio,
    mx: &Ratio,
    my: &Ratio,
) -> bool {
    if is_zero(&x1.bottom)
        || is_zero(&y1.bottom)
        || is_zero(&x2.bottom)
        || is_zero(&y2.bottom)
        || is_zero(&mx.bottom)
        || is_zero(&my.bottom)
    {
        return false;
    }
    let two = from_u128_pair(2, 1);
    let two_mx = two.clone() * mx.clone();
    let two_my = two * my.clone();
    let sum_x = x1.clone() + x2.clone();
    let sum_y = y1.clone() + y2.clone();
    two_mx == sum_x && two_my == sum_y
}

/// True when all 5 fractions are valid and dist_sq = (x2 - x1)^2 + (y2 - y1)^2.
pub fn check_dist_sq(x1: &Ratio, y1: &Ratio, x2: &Ratio, y2: &Ratio, dist_sq: &Ratio) -> bool {
    if is_zero(&x1.bottom)
        || is_zero(&y1.bottom)
        || is_zero(&x2.bottom)
        || is_zero(&y2.bottom)
        || is_zero(&dist_sq.bottom)
    {
        return false;
    }
    let dx = x2.clone() - x1.clone();
    let dy = y2.clone() - y1.clone();
    let lhs = dx.clone() * dx + dy.clone() * dy;
    lhs == *dist_sq
}

/// True when all 8 fractions are valid, p > 0, q > 0,
/// (p + q)*px = q*x1 + p*x2, and (p + q)*py = q*y1 + p*y2.
pub fn check_section_point(
    x1: &Ratio,
    y1: &Ratio,
    x2: &Ratio,
    y2: &Ratio,
    p: &Ratio,
    q: &Ratio,
    px: &Ratio,
    py: &Ratio,
) -> bool {
    if is_zero(&x1.bottom)
        || is_zero(&y1.bottom)
        || is_zero(&x2.bottom)
        || is_zero(&y2.bottom)
        || is_zero(&p.bottom)
        || is_zero(&q.bottom)
        || is_zero(&px.bottom)
        || is_zero(&py.bottom)
    {
        return false;
    }
    if !matches!(p.cmp_zero(), Ordering::Greater) {
        return false;
    }
    if !matches!(q.cmp_zero(), Ordering::Greater) {
        return false;
    }
    let sum = p.clone() + q.clone();
    let px_lhs = sum.clone() * px.clone();
    let px_rhs = q.clone() * x1.clone() + p.clone() * x2.clone();
    let py_lhs = sum * py.clone();
    let py_rhs = q.clone() * y1.clone() + p.clone() * y2.clone();
    px_lhs == px_rhs && py_lhs == py_rhs
}

/// True when alpha, beta are valid, alpha > 0, beta > 0, and
/// alpha + beta = 90 (Complementary) or 180 (Supplementary).
pub fn check_angle_pair(kind: AnglePairKind, alpha: &Ratio, beta: &Ratio) -> bool {
    if is_zero(&alpha.bottom) || is_zero(&beta.bottom) {
        return false;
    }
    if !matches!(alpha.cmp_zero(), Ordering::Greater) {
        return false;
    }
    if !matches!(beta.cmp_zero(), Ordering::Greater) {
        return false;
    }
    let sum = alpha.clone() + beta.clone();
    match kind {
        AnglePairKind::Complementary => sum == from_u128_pair(90, 1),
        AnglePairKind::Supplementary => sum == from_u128_pair(180, 1),
    }
}

/// Interior angle sum of an n-gon (n >= 3): total_deg == (n - 2) * 180.
pub fn check_polygon_angle_sum(n: u32, total_deg: u64) -> bool {
    if n < 3 {
        return false;
    }
    let sides = (n - 2) as u64;
    let expected = match sides.checked_mul(180) {
        Some(total) => total,
        None => return false,
    };
    expected == total_deg
}

#[cfg(test)]
mod tests;
