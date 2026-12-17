//! Vector, matrix, and 2x2 linear-system checkers for exact school algebra.
use super::fraction::{from_u128_pair, is_zero, Ratio};

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Vec2Op {
    Add,
    Sub,
}

/// True when all six fractions are valid and (out_x, out_y) = (ax ± bx, ay ± by).
pub fn check_vec2_op(
    op: Vec2Op, ax: &Ratio, ay: &Ratio, bx: &Ratio, by: &Ratio, out_x: &Ratio, out_y: &Ratio,
) -> bool {
    if is_zero(&ax.bottom)
        || is_zero(&ay.bottom)
        || is_zero(&bx.bottom)
        || is_zero(&by.bottom)
        || is_zero(&out_x.bottom)
        || is_zero(&out_y.bottom)
    {
        return false;
    }
    match op {
        Vec2Op::Add => {
            (ax.clone() + bx.clone()) == *out_x && (ay.clone() + by.clone()) == *out_y
        }
        Vec2Op::Sub => {
            (ax.clone() - bx.clone()) == *out_x && (ay.clone() - by.clone()) == *out_y
        }
    }
}

/// True when all five fractions are valid and (out_x, out_y) = (k*ax, k*ay).
pub fn check_vec2_scale(k: &Ratio, ax: &Ratio, ay: &Ratio, out_x: &Ratio, out_y: &Ratio) -> bool {
    if is_zero(&k.bottom)
        || is_zero(&ax.bottom)
        || is_zero(&ay.bottom)
        || is_zero(&out_x.bottom)
        || is_zero(&out_y.bottom)
    {
        return false;
    }
    (k.clone() * ax.clone()) == *out_x && (k.clone() * ay.clone()) == *out_y
}

/// True when all five fractions are valid and out = ax*bx + ay*by.
pub fn check_vec2_dot(ax: &Ratio, ay: &Ratio, bx: &Ratio, by: &Ratio, out: &Ratio) -> bool {
    if is_zero(&ax.bottom)
        || is_zero(&ay.bottom)
        || is_zero(&bx.bottom)
        || is_zero(&by.bottom)
        || is_zero(&out.bottom)
    {
        return false;
    }
    (ax.clone() * bx.clone() + ay.clone() * by.clone()) == *out
}

/// True when all five fractions are valid and out = ax*by - ay*bx.
pub fn check_vec2_cross(ax: &Ratio, ay: &Ratio, bx: &Ratio, by: &Ratio, out: &Ratio) -> bool {
    if is_zero(&ax.bottom)
        || is_zero(&ay.bottom)
        || is_zero(&bx.bottom)
        || is_zero(&by.bottom)
        || is_zero(&out.bottom)
    {
        return false;
    }
    (ax.clone() * by.clone() - ay.clone() * bx.clone()) == *out
}

/// True when all five fractions are valid and out = a*d - b*c.
pub fn check_mat2_det(a: &Ratio, b: &Ratio, c: &Ratio, d: &Ratio, out: &Ratio) -> bool {
    if is_zero(&a.bottom)
        || is_zero(&b.bottom)
        || is_zero(&c.bottom)
        || is_zero(&d.bottom)
        || is_zero(&out.bottom)
    {
        return false;
    }
    (a.clone() * d.clone() - b.clone() * c.clone()) == *out
}

/// True when all 8 fractions are valid and M * Inv = I_2:
/// a*ia + b*ic = 1, a*ib + b*id = 0, c*ia + d*ic = 0, c*ib + d*id = 1.
pub fn check_mat2_inv(
    a: &Ratio, b: &Ratio, c: &Ratio, d: &Ratio,
    ia: &Ratio, ib: &Ratio, ic: &Ratio, id: &Ratio,
) -> bool {
    if is_zero(&a.bottom)
        || is_zero(&b.bottom)
        || is_zero(&c.bottom)
        || is_zero(&d.bottom)
        || is_zero(&ia.bottom)
        || is_zero(&ib.bottom)
        || is_zero(&ic.bottom)
        || is_zero(&id.bottom)
    {
        return false;
    }
    let one = from_u128_pair(1, 1);
    let zero = from_u128_pair(0, 1);
    // Mutation site: change the third equation to `(c.clone() * ib.clone() + d.clone() * id.clone()) == zero`
    // (or drop one of the four equations) to break the M * Inv = I_2 certification.
    (a.clone() * ia.clone() + b.clone() * ic.clone()) == one
        && (a.clone() * ib.clone() + b.clone() * id.clone()) == zero
        && (c.clone() * ia.clone() + d.clone() * ic.clone()) == zero
        && (c.clone() * ib.clone() + d.clone() * id.clone()) == one
}

/// Sum `a[i] * b[i]` over equal-length valid slices.
fn dot_slice(a: &[Ratio], b: &[Ratio], acc: Ratio) -> Option<Ratio> {
    if a.is_empty() {
        if b.is_empty() {
            return Some(acc);
        } else {
            return None;
        }
    }
    if b.is_empty() {
        return None;
    }
    let av = &a[0];
    let bv = &b[0];
    if is_zero(&av.bottom) || is_zero(&bv.bottom) {
        return None;
    }
    let next = acc + av.clone() * bv.clone();
    dot_slice(&a[1..], &b[1..], next)
}

/// General n-dimensional linear equation / matrix-multiply entry checker:
/// True when `a.len() == b.len()`, every entry in `a`, `b`, and `rhs` is valid,
/// and Σ a[i] * b[i] == rhs.
pub fn check_dot_eq(a: &[Ratio], b: &[Ratio], rhs: &Ratio) -> bool {
    if is_zero(&rhs.bottom) {
        return false;
    }
    match dot_slice(a, b, from_u128_pair(0, 1)) {
        Some(v) => v == *rhs,
        None => false,
    }
}

/// 2x2 linear system unique-solution certificate:
/// True when all 8 fractions are valid, det = a11*a22 - a12*a21 != 0,
/// a11*x + a12*y = b1, and a21*x + a22*y = b2.
pub fn check_system_2x2(
    a11: &Ratio, a12: &Ratio, b1: &Ratio,
    a21: &Ratio, a22: &Ratio, b2: &Ratio,
    x: &Ratio, y: &Ratio,
) -> bool {
    if is_zero(&a11.bottom)
        || is_zero(&a12.bottom)
        || is_zero(&b1.bottom)
        || is_zero(&a21.bottom)
        || is_zero(&a22.bottom)
        || is_zero(&b2.bottom)
        || is_zero(&x.bottom)
        || is_zero(&y.bottom)
    {
        return false;
    }
    let det = a11.clone() * a22.clone() - a12.clone() * a21.clone();
    !is_zero(&det.top)
        && (a11.clone() * x.clone() + a12.clone() * y.clone()) == *b1
        && (a21.clone() * x.clone() + a22.clone() * y.clone()) == *b2
}

#[cfg(test)]
mod tests;
