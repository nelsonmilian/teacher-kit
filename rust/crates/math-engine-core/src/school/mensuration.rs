//! Perimeter, area, and solid mensuration checks for exact fractions.
use super::fraction::{from_u128_pair, is_zero, Ratio};
use super::order::check_abs;
use super::Scalar;
use core::cmp::Ordering;

/// True when `x` has a nonzero denominator and a positive value.
fn pos(x: &Ratio) -> bool {
    if is_zero(&x.bottom) {
        return false;
    }
    matches!(x.cmp_zero(), Ordering::Greater)
}

/// Sum the sides of a polygon, refusing an empty list or a non-positive side.
fn sum_pos_sides(sides: &[Ratio], acc: Ratio) -> Option<Ratio> {
    if sides.is_empty() {
        return Some(acc);
    }
    if !pos(&sides[0]) {
        return None;
    }
    sum_pos_sides(&sides[1..], acc + sides[0].clone())
}

/// True when `sides` is non-empty, every side and `out` are valid, every side > 0,
/// and Σ sides[i] == out.
pub fn check_perimeter(sides: &[Ratio], out: &Ratio) -> bool {
    if sides.is_empty() || is_zero(&out.bottom) {
        return false;
    }
    match sum_pos_sides(sides, from_u128_pair(0, 1)) {
        Some(total) => total == *out,
        None => false,
    }
}

/// True when length, width, area are valid, length > 0, width > 0, and area = length * width.
pub fn check_rect_area(length: &Ratio, width: &Ratio, area: &Ratio) -> bool {
    if is_zero(&length.bottom) || is_zero(&width.bottom) || is_zero(&area.bottom) {
        return false;
    }
    if !pos(length) || !pos(width) {
        return false;
    }
    (length.clone() * width.clone()) == *area
}

/// True when base, height, area are valid, base > 0, height > 0, and 2 * area = base * height.
pub fn check_triangle_area(base: &Ratio, height: &Ratio, area: &Ratio) -> bool {
    if is_zero(&base.bottom) || is_zero(&height.bottom) || is_zero(&area.bottom) {
        return false;
    }
    if !pos(base) || !pos(height) {
        return false;
    }
    // Mutation site: replace `from_u128_pair(2, 1) * area.clone()` with `area.clone()`
    // to drop the factor of 2 and break the triangle area relation.
    (from_u128_pair(2, 1) * area.clone()) == (base.clone() * height.clone())
}

/// True when b1, b2, height, area are valid, b1 > 0, b2 > 0, height > 0,
/// and 2 * area = (b1 + b2) * height.
pub fn check_trapezoid_area(
    b1: &Ratio,
    b2: &Ratio,
    height: &Ratio,
    area: &Ratio,
) -> bool {
    if is_zero(&b1.bottom) || is_zero(&b2.bottom) || is_zero(&height.bottom) {
        return false;
    }
    if is_zero(&area.bottom) {
        return false;
    }
    if !pos(b1) || !pos(b2) || !pos(height) {
        return false;
    }
    (from_u128_pair(2, 1) * area.clone()) == ((b1.clone() + b2.clone()) * height.clone())
}

/// True when every coordinate in the slice has a nonzero denominator.
fn all_valid(s: &[Ratio]) -> bool {
    if s.is_empty() {
        return true;
    }
    if is_zero(&s[0].bottom) {
        return false;
    }
    all_valid(&s[1..])
}

/// Accumulate the signed shoelace sum, closing the loop back to `(x0, y0)`.
fn shoelace_rec(
    xs: &[Ratio],
    ys: &[Ratio],
    x0: &Ratio,
    y0: &Ratio,
    acc: Ratio,
) -> Ratio {
    if xs.len() <= 1 {
        if xs.is_empty() || ys.is_empty() {
            return acc;
        }
        let term = xs[0].clone() * y0.clone() - x0.clone() * ys[0].clone();
        return acc + term;
    }
    if ys.len() <= 1 {
        return acc;
    }
    let term = xs[0].clone() * ys[1].clone() - xs[1].clone() * ys[0].clone();
    shoelace_rec(&xs[1..], &ys[1..], x0, y0, acc + term)
}

/// Shoelace polygon area checker:
/// Given equal-length vertex slices `xs`, `ys` with len >= 3, checks all coordinates and `area`
/// are valid and `2 * area == |Σ_{i=0}^{n-1} (xs[i]*ys[(i+1)%n] - xs[(i+1)%n]*ys[i])|`.
pub fn check_shoelace_area(xs: &[Ratio], ys: &[Ratio], area: &Ratio) -> bool {
    if xs.len() != ys.len() || xs.len() < 3 || is_zero(&area.bottom) {
        return false;
    }
    if !all_valid(xs) || !all_valid(ys) {
        return false;
    }
    let signed_sum = shoelace_rec(xs, ys, &xs[0], &ys[0], from_u128_pair(0, 1));
    let two_area = from_u128_pair(2, 1) * area.clone();
    check_abs(&signed_sum, &two_area)
}

/// True when base_area, height, volume are valid, base_area > 0, height > 0,
/// and volume = base_area * height.
pub fn check_prism_volume(base_area: &Ratio, height: &Ratio, volume: &Ratio) -> bool {
    if is_zero(&base_area.bottom) || is_zero(&height.bottom) || is_zero(&volume.bottom) {
        return false;
    }
    if !pos(base_area) || !pos(height) {
        return false;
    }
    (base_area.clone() * height.clone()) == *volume
}

/// Rectangular prism surface area:
/// True when l, w, h, sa are valid, l > 0, w > 0, h > 0,
/// and sa = 2 * (l*w + l*h + w*h).
pub fn check_box_surface_area(l: &Ratio, w: &Ratio, h: &Ratio, sa: &Ratio) -> bool {
    if is_zero(&l.bottom) || is_zero(&w.bottom) || is_zero(&h.bottom) {
        return false;
    }
    if is_zero(&sa.bottom) {
        return false;
    }
    if !pos(l) || !pos(w) || !pos(h) {
        return false;
    }
    (from_u128_pair(2, 1)
        * (l.clone() * w.clone() + l.clone() * h.clone() + w.clone() * h.clone()))
        == *sa
}

/// Pyramid / cone volume relation:
/// True when base_area, height, volume are valid, base_area > 0, height > 0,
/// and 3 * volume = base_area * height.
pub fn check_pyramid_volume(base_area: &Ratio, height: &Ratio, volume: &Ratio) -> bool {
    if is_zero(&base_area.bottom) || is_zero(&height.bottom) || is_zero(&volume.bottom) {
        return false;
    }
    if !pos(base_area) || !pos(height) {
        return false;
    }
    (from_u128_pair(3, 1) * volume.clone()) == (base_area.clone() * height.clone())
}

/// Exact circle π-coefficient certificate:
/// True when `radius > 0`, all fractions are valid, `circ_pi == 2 * radius` (C = circ_pi * π),
/// and `area_pi == radius^2` (A = area_pi * π).
pub fn check_circle_measure(radius: &Ratio, circ_pi: &Ratio, area_pi: &Ratio) -> bool {
    if is_zero(&radius.bottom) || is_zero(&circ_pi.bottom) || is_zero(&area_pi.bottom) {
        return false;
    }
    if !pos(radius) {
        return false;
    }
    // Mutation site: replace `from_u128_pair(2, 1) * radius.clone()` with `radius.clone()`
    // to drop the factor of 2 in circumference = 2*pi*r.
    let circ_ok = (from_u128_pair(2, 1) * radius.clone()) == *circ_pi;
    let area_ok = (radius.clone() * radius.clone()) == *area_pi;
    circ_ok && area_ok
}

/// Exact right-cylinder π-coefficient certificate:
/// True when `radius > 0`, `height > 0`, all fractions are valid,
/// `vol_pi == radius^2 * height` (V = vol_pi * π), and
/// `sa_pi == 2 * (radius^2 + radius * height)` (SA = sa_pi * π).
pub fn check_cylinder_measure(
    radius: &Ratio,
    height: &Ratio,
    vol_pi: &Ratio,
    sa_pi: &Ratio,
) -> bool {
    if is_zero(&radius.bottom) || is_zero(&height.bottom) {
        return false;
    }
    if is_zero(&vol_pi.bottom) || is_zero(&sa_pi.bottom) {
        return false;
    }
    if !pos(radius) || !pos(height) {
        return false;
    }
    let r2 = radius.clone() * radius.clone();
    let vol_ok = (r2.clone() * height.clone()) == *vol_pi;
    // Mutation site: replace `r2 + radius.clone() * height.clone()` with `radius.clone() * height.clone()`
    // to drop the two circular bases from cylinder surface area.
    let sa_ok = (from_u128_pair(2, 1) * (r2 + radius.clone() * height.clone())) == *sa_pi;
    vol_ok && sa_ok
}

/// Exact right-cone volume π-coefficient certificate:
/// True when `radius > 0`, `height > 0`, all fractions are valid, and
/// `3 * vol_pi == radius^2 * height` (V = vol_pi * π).
pub fn check_cone_volume_pi(radius: &Ratio, height: &Ratio, vol_pi: &Ratio) -> bool {
    if is_zero(&radius.bottom) || is_zero(&height.bottom) || is_zero(&vol_pi.bottom) {
        return false;
    }
    if !pos(radius) || !pos(height) {
        return false;
    }
    // Mutation site: replace `from_u128_pair(3, 1) * vol_pi.clone()` with `vol_pi.clone()`
    // to drop the 1/3 factor in cone volume.
    (from_u128_pair(3, 1) * vol_pi.clone())
        == ((radius.clone() * radius.clone()) * height.clone())
}

/// Exact sphere π-coefficient certificate:
/// True when `radius > 0`, all fractions are valid,
/// `3 * vol_pi == 4 * radius^3` (V = vol_pi * π), and
/// `sa_pi == 4 * radius^2` (SA = sa_pi * π).
pub fn check_sphere_measure(radius: &Ratio, vol_pi: &Ratio, sa_pi: &Ratio) -> bool {
    if is_zero(&radius.bottom) || is_zero(&vol_pi.bottom) || is_zero(&sa_pi.bottom) {
        return false;
    }
    if !pos(radius) {
        return false;
    }
    let r2 = radius.clone() * radius.clone();
    let r3 = r2.clone() * radius.clone();
    // Mutation site: replace `from_u128_pair(3, 1) * vol_pi.clone()` with `from_u128_pair(2, 1) * vol_pi.clone()`
    // to corrupt the 4/3 factor in sphere volume.
    let vol_ok = (from_u128_pair(3, 1) * vol_pi.clone()) == (from_u128_pair(4, 1) * r3);
    let sa_ok = (from_u128_pair(4, 1) * r2) == *sa_pi;
    vol_ok && sa_ok
}

#[cfg(test)]
mod tests;
