//! Polygon classification, circle checks, rigid motions, dilation, and SSS similarity.
//!
//! Each checker is a total boolean function over exact `Ratio` values. It first refuses
//! zero denominators on every input, then tests the geometric relation by exact rational
//! arithmetic (no square roots, no floating point).
use super::fraction::{from_u128_pair, is_zero, Ratio};
use super::order::{check_order, check_ordering, CmpOp};
use core::cmp::Ordering;

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum TriangleKind {
    Equilateral,
    Isosceles,
    Scalene,
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum QuadKind {
    Parallelogram,
    Rectangle,
    Square,
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum RigidKind {
    ReflectX,
    ReflectY,
    ReflectYX,
    Rot90,
    Rot180,
    Rot270,
}

/// True when `a`, `b`, `c` are valid, strictly positive, satisfy the strict triangle
/// inequalities (`a + b > c`, `a + c > b`, `b + c > a`), and match `kind`.
pub fn check_triangle_class(a: &Ratio, b: &Ratio, c: &Ratio, kind: TriangleKind) -> bool {
    if is_zero(&a.bottom) || is_zero(&b.bottom) || is_zero(&c.bottom) {
        return false;
    }
    let zero = from_u128_pair(0, 1);
    if !check_ordering(a, &zero, Ordering::Greater) {
        return false;
    }
    if !check_ordering(b, &zero, Ordering::Greater) {
        return false;
    }
    if !check_ordering(c, &zero, Ordering::Greater) {
        return false;
    }
    // Mutation site: flip `Ordering::Greater` to `Ordering::Less` on the first inequality
    // to accept degenerate or impossible side triples as triangles.
    if !check_ordering(&(a.clone() + b.clone()), c, Ordering::Greater) {
        return false;
    }
    if !check_ordering(&(a.clone() + c.clone()), b, Ordering::Greater) {
        return false;
    }
    if !check_ordering(&(b.clone() + c.clone()), a, Ordering::Greater) {
        return false;
    }
    match kind {
        TriangleKind::Equilateral => {
            if *a == *b {
                *b == *c
            } else {
                false
            }
        }
        TriangleKind::Isosceles => {
            if *a == *b {
                true
            } else if *b == *c {
                true
            } else {
                *a == *c
            }
        }
        TriangleKind::Scalene => {
            if *a == *b {
                false
            } else if *b == *c {
                false
            } else {
                !(*a == *c)
            }
        }
    }
}

/// True when at least one of `x` or `y` has a nonzero numerator.
fn pair_nonzero(x: &Ratio, y: &Ratio) -> bool {
    if is_zero(&x.top) {
        !is_zero(&y.top)
    } else {
        true
    }
}

/// True when all 8 vertex coordinates are valid, `AB != 0` and `AD != 0`, and the
/// quadrilateral `A, B, C, D` matches `kind`.
pub fn check_quad_class(
    x1: &Ratio,
    y1: &Ratio,
    x2: &Ratio,
    y2: &Ratio,
    x3: &Ratio,
    y3: &Ratio,
    x4: &Ratio,
    y4: &Ratio,
    kind: QuadKind,
) -> bool {
    if is_zero(&x1.bottom)
        || is_zero(&y1.bottom)
        || is_zero(&x2.bottom)
        || is_zero(&y2.bottom)
        || is_zero(&x3.bottom)
        || is_zero(&y3.bottom)
        || is_zero(&x4.bottom)
        || is_zero(&y4.bottom)
    {
        return false;
    }
    let abx = x2.clone() - x1.clone();
    let aby = y2.clone() - y1.clone();
    let adx = x4.clone() - x1.clone();
    let ady = y4.clone() - y1.clone();
    if !pair_nonzero(&abx, &aby) {
        return false;
    }
    if !pair_nonzero(&adx, &ady) {
        return false;
    }
    let dcx = x3.clone() - x4.clone();
    let dcy = y3.clone() - y4.clone();
    if !(abx == dcx) {
        return false;
    }
    if !(aby == dcy) {
        return false;
    }
    match kind {
        QuadKind::Parallelogram => true,
        QuadKind::Rectangle => {
            let dot = abx.clone() * adx.clone() + aby.clone() * ady.clone();
            is_zero(&dot.top)
        }
        QuadKind::Square => {
            let dot = abx.clone() * adx.clone() + aby.clone() * ady.clone();
            if !is_zero(&dot.top) {
                return false;
            }
            let ab2 = abx.clone() * abx.clone() + aby.clone() * aby.clone();
            let ad2 = adx.clone() * adx.clone() + ady.clone() * ady.clone();
            ab2 == ad2
        }
    }
}

/// Point incidence: all 5 fractions valid, `r > 0`, and `(x - h)^2 + (y - k)^2 == r^2`.
pub fn check_point_on_circle(
    h: &Ratio,
    k: &Ratio,
    r: &Ratio,
    x: &Ratio,
    y: &Ratio,
) -> bool {
    if is_zero(&h.bottom)
        || is_zero(&k.bottom)
        || is_zero(&r.bottom)
        || is_zero(&x.bottom)
        || is_zero(&y.bottom)
    {
        return false;
    }
    let zero = from_u128_pair(0, 1);
    if !check_ordering(r, &zero, Ordering::Greater) {
        return false;
    }
    let dx = x.clone() - h.clone();
    let dy = y.clone() - k.clone();
    let lhs = dx.clone() * dx.clone() + dy.clone() * dy.clone();
    let rhs = r.clone() * r.clone();
    lhs == rhs
}

/// Arc or sector proportion: all 4 fractions valid, `total > 0`, `0 <= angle_deg <= 360`,
/// and `360 * part == angle_deg * total`.
pub fn check_circle_arc_sector(angle_deg: &Ratio, total: &Ratio, part: &Ratio) -> bool {
    if is_zero(&angle_deg.bottom) || is_zero(&total.bottom) || is_zero(&part.bottom) {
        return false;
    }
    let zero = from_u128_pair(0, 1);
    if !check_ordering(total, &zero, Ordering::Greater) {
        return false;
    }
    if !check_order(angle_deg, &zero, CmpOp::Ge) {
        return false;
    }
    let full = from_u128_pair(360, 1);
    if !check_order(angle_deg, &full, CmpOp::Le) {
        return false;
    }
    (full * part.clone()) == (angle_deg.clone() * total.clone())
}

/// Rigid coordinate transform about the origin. All 4 fractions must be valid and the
/// output `(ox, oy)` must equal the transform of `(x, y)` for `kind`.
pub fn check_rigid_transform(
    kind: RigidKind,
    x: &Ratio,
    y: &Ratio,
    ox: &Ratio,
    oy: &Ratio,
) -> bool {
    if is_zero(&x.bottom) || is_zero(&y.bottom) || is_zero(&ox.bottom) || is_zero(&oy.bottom) {
        return false;
    }
    let (ex, ey) = match kind {
        RigidKind::ReflectX => (x.clone(), -y.clone()),
        RigidKind::ReflectY => (-x.clone(), y.clone()),
        RigidKind::ReflectYX => (y.clone(), x.clone()),
        RigidKind::Rot90 => (-y.clone(), x.clone()),
        RigidKind::Rot180 => (-x.clone(), -y.clone()),
        RigidKind::Rot270 => (y.clone(), -x.clone()),
    };
    if !(*ox == ex) {
        return false;
    }
    *oy == ey
}

/// Translation: all 6 fractions valid, `ox = x + dx`, and `oy = y + dy`.
pub fn check_translate(
    x: &Ratio,
    y: &Ratio,
    dx: &Ratio,
    dy: &Ratio,
    ox: &Ratio,
    oy: &Ratio,
) -> bool {
    if is_zero(&x.bottom)
        || is_zero(&y.bottom)
        || is_zero(&dx.bottom)
        || is_zero(&dy.bottom)
        || is_zero(&ox.bottom)
        || is_zero(&oy.bottom)
    {
        return false;
    }
    if !((x.clone() + dx.clone()) == *ox) {
        return false;
    }
    (y.clone() + dy.clone()) == *oy
}

/// Dilation from center `(cx, cy)` by nonzero scale `k`:
/// all 7 fractions valid, `k != 0`, `ox = cx + k * (x - cx)`, and `oy = cy + k * (y - cy)`.
pub fn check_dilation(
    cx: &Ratio,
    cy: &Ratio,
    k: &Ratio,
    x: &Ratio,
    y: &Ratio,
    ox: &Ratio,
    oy: &Ratio,
) -> bool {
    if is_zero(&cx.bottom)
        || is_zero(&cy.bottom)
        || is_zero(&k.bottom)
        || is_zero(&x.bottom)
        || is_zero(&y.bottom)
        || is_zero(&ox.bottom)
        || is_zero(&oy.bottom)
    {
        return false;
    }
    if is_zero(&k.top) {
        return false;
    }
    let ex = cx.clone() + k.clone() * (x.clone() - cx.clone());
    let ey = cy.clone() + k.clone() * (y.clone() - cy.clone());
    if !(*ox == ex) {
        return false;
    }
    *oy == ey
}

/// Triangle similarity or congruence by SSS with positive scale factor `k`:
/// all 7 fractions valid and positive, `a2 = k * a1`, `b2 = k * b1`, `c2 = k * c1`.
pub fn check_similar_sss(
    a1: &Ratio,
    b1: &Ratio,
    c1: &Ratio,
    a2: &Ratio,
    b2: &Ratio,
    c2: &Ratio,
    k: &Ratio,
) -> bool {
    if is_zero(&a1.bottom)
        || is_zero(&b1.bottom)
        || is_zero(&c1.bottom)
        || is_zero(&a2.bottom)
        || is_zero(&b2.bottom)
        || is_zero(&c2.bottom)
        || is_zero(&k.bottom)
    {
        return false;
    }
    let zero = from_u128_pair(0, 1);
    if !check_ordering(a1, &zero, Ordering::Greater) {
        return false;
    }
    if !check_ordering(b1, &zero, Ordering::Greater) {
        return false;
    }
    if !check_ordering(c1, &zero, Ordering::Greater) {
        return false;
    }
    if !check_ordering(a2, &zero, Ordering::Greater) {
        return false;
    }
    if !check_ordering(b2, &zero, Ordering::Greater) {
        return false;
    }
    if !check_ordering(c2, &zero, Ordering::Greater) {
        return false;
    }
    if !check_ordering(k, &zero, Ordering::Greater) {
        return false;
    }
    if !((k.clone() * a1.clone()) == *a2) {
        return false;
    }
    if !((k.clone() * b1.clone()) == *b2) {
        return false;
    }
    (k.clone() * c1.clone()) == *c2
}

#[cfg(test)]
mod tests;
