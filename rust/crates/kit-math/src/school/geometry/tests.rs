use super::{
    check_angle_pair, check_dist_sq, check_halfplane, check_line_rel, check_midpoint,
    check_point_on_line, check_polygon_angle_sum, check_section_point, check_slope,
    AnglePairKind, LineRel,
};
use crate::school::fraction::Ratio;
use crate::school::order::CmpOp;

fn pos(top: u32, bottom: u32) -> Ratio {
    Ratio {
        negative: false,
        top: vec![top],
        bottom: vec![bottom],
    }
}

fn neg(top: u32, bottom: u32) -> Ratio {
    Ratio {
        negative: true,
        top: vec![top],
        bottom: vec![bottom],
    }
}

fn zero() -> Ratio {
    pos(0, 1)
}

fn bad() -> Ratio {
    Ratio {
        negative: false,
        top: vec![1],
        bottom: vec![0],
    }
}

#[test]
fn slope_accepts_positive_negative_fractional_and_unreduced() {
    // (1, 2) to (3, 6): slope 2
    assert!(check_slope(
        &pos(1, 1),
        &pos(2, 1),
        &pos(3, 1),
        &pos(6, 1),
        &pos(2, 1)
    ));
    // (0, 4) to (2, 0): slope -2
    assert!(check_slope(
        &pos(0, 1),
        &pos(4, 1),
        &pos(2, 1),
        &pos(0, 1),
        &neg(2, 1)
    ));
    // (-2, -1) to (0, 0): slope 1/2
    assert!(check_slope(
        &neg(2, 1),
        &neg(1, 1),
        &zero(),
        &zero(),
        &pos(1, 2)
    ));
    // Unreduced coordinates and slope: (2/4, 4/4) to (6/4, 12/4), slope 4/2
    assert!(check_slope(
        &pos(2, 4),
        &pos(4, 4),
        &pos(6, 4),
        &pos(12, 4),
        &pos(4, 2)
    ));
    // Wrong slope
    assert!(!check_slope(
        &pos(1, 1),
        &pos(2, 1),
        &pos(3, 1),
        &pos(6, 1),
        &pos(3, 1)
    ));
}

#[test]
fn slope_rejects_vertical_line() {
    // Same x values.
    assert!(!check_slope(
        &pos(2, 1),
        &pos(1, 1),
        &pos(2, 1),
        &pos(5, 1),
        &pos(0, 1)
    ));
    // Same x values written unreduced.
    assert!(!check_slope(
        &pos(1, 2),
        &pos(1, 1),
        &pos(2, 4),
        &pos(5, 1),
        &pos(0, 1)
    ));
}

#[test]
fn slope_rejects_zero_denominators() {
    assert!(!check_slope(
        &bad(),
        &pos(2, 1),
        &pos(3, 1),
        &pos(6, 1),
        &pos(2, 1)
    ));
    assert!(!check_slope(
        &pos(1, 1),
        &bad(),
        &pos(3, 1),
        &pos(6, 1),
        &pos(2, 1)
    ));
    assert!(!check_slope(
        &pos(1, 1),
        &pos(2, 1),
        &bad(),
        &pos(6, 1),
        &pos(2, 1)
    ));
    assert!(!check_slope(
        &pos(1, 1),
        &pos(2, 1),
        &pos(3, 1),
        &bad(),
        &pos(2, 1)
    ));
    assert!(!check_slope(
        &pos(1, 1),
        &pos(2, 1),
        &pos(3, 1),
        &pos(6, 1),
        &bad()
    ));
}

#[test]
fn point_on_line_cases() {
    // 2x + 3y = 12 at (3, 2)
    assert!(check_point_on_line(
        &pos(2, 1),
        &pos(3, 1),
        &pos(12, 1),
        &pos(3, 1),
        &pos(2, 1)
    ));
    // x + y = -3 at (-1, -2)
    assert!(check_point_on_line(
        &pos(1, 1),
        &pos(1, 1),
        &neg(3, 1),
        &neg(1, 1),
        &neg(2, 1)
    ));
    // 2/4 x + 1/3 y = 1/6 at (1/3, 0)
    assert!(check_point_on_line(
        &pos(2, 4),
        &pos(1, 3),
        &pos(1, 6),
        &pos(1, 3),
        &zero()
    ));
    // Wrong point
    assert!(!check_point_on_line(
        &pos(2, 1),
        &pos(3, 1),
        &pos(12, 1),
        &pos(3, 1),
        &pos(3, 1)
    ));
}

#[test]
fn point_on_line_rejects_zero_denominators() {
    assert!(!check_point_on_line(
        &bad(),
        &pos(3, 1),
        &pos(12, 1),
        &pos(3, 1),
        &pos(2, 1)
    ));
    assert!(!check_point_on_line(
        &pos(2, 1),
        &bad(),
        &pos(12, 1),
        &pos(3, 1),
        &pos(2, 1)
    ));
    assert!(!check_point_on_line(
        &pos(2, 1),
        &pos(3, 1),
        &bad(),
        &pos(3, 1),
        &pos(2, 1)
    ));
    assert!(!check_point_on_line(
        &pos(2, 1),
        &pos(3, 1),
        &pos(12, 1),
        &bad(),
        &pos(2, 1)
    ));
    assert!(!check_point_on_line(
        &pos(2, 1),
        &pos(3, 1),
        &pos(12, 1),
        &pos(3, 1),
        &bad()
    ));
}

#[test]
fn line_rel_parallel_and_perpendicular() {
    // Parallel: equal slopes, including unreduced equality 2 and 4/2.
    assert!(check_line_rel(LineRel::Parallel, &pos(2, 1), &pos(2, 1)));
    assert!(check_line_rel(LineRel::Parallel, &pos(4, 2), &pos(2, 1)));
    assert!(check_line_rel(LineRel::Parallel, &neg(3, 2), &neg(6, 4)));
    assert!(!check_line_rel(LineRel::Parallel, &pos(2, 1), &pos(3, 1)));

    // Perpendicular: product -1.
    assert!(check_line_rel(
        LineRel::Perpendicular,
        &pos(2, 1),
        &neg(1, 2)
    ));
    assert!(check_line_rel(
        LineRel::Perpendicular,
        &pos(2, 2),
        &neg(3, 3)
    ));
    assert!(check_line_rel(
        LineRel::Perpendicular,
        &neg(3, 4),
        &pos(4, 3)
    ));
    // Product 1 is not perpendicular.
    assert!(!check_line_rel(
        LineRel::Perpendicular,
        &pos(2, 1),
        &pos(1, 2)
    ));
    // Equal slopes are not perpendicular unless product is -1.
    assert!(!check_line_rel(
        LineRel::Perpendicular,
        &pos(1, 1),
        &pos(1, 1)
    ));
}

#[test]
fn line_rel_rejects_zero_denominators() {
    assert!(!check_line_rel(LineRel::Parallel, &bad(), &pos(2, 1)));
    assert!(!check_line_rel(LineRel::Parallel, &pos(2, 1), &bad()));
    assert!(!check_line_rel(LineRel::Perpendicular, &bad(), &neg(1, 2)));
    assert!(!check_line_rel(LineRel::Perpendicular, &pos(2, 1), &bad()));
}

#[test]
fn halfplane_all_six_ops() {
    // x + y compared with 2.
    let one = pos(1, 1);
    let two = pos(2, 1);

    // Point (1, 1): lhs = 2, equal to c.
    assert!(check_halfplane(
        &one,
        &one,
        &two,
        CmpOp::Eq,
        &pos(1, 1),
        &pos(1, 1)
    ));
    assert!(!check_halfplane(
        &one,
        &one,
        &two,
        CmpOp::Ne,
        &pos(1, 1),
        &pos(1, 1)
    ));
    assert!(!check_halfplane(
        &one,
        &one,
        &two,
        CmpOp::Lt,
        &pos(1, 1),
        &pos(1, 1)
    ));
    assert!(check_halfplane(
        &one,
        &one,
        &two,
        CmpOp::Le,
        &pos(1, 1),
        &pos(1, 1)
    ));
    assert!(!check_halfplane(
        &one,
        &one,
        &two,
        CmpOp::Gt,
        &pos(1, 1),
        &pos(1, 1)
    ));
    assert!(check_halfplane(
        &one,
        &one,
        &two,
        CmpOp::Ge,
        &pos(1, 1),
        &pos(1, 1)
    ));

    // Point (2, 1): lhs = 3 > 2.
    assert!(!check_halfplane(
        &one,
        &one,
        &two,
        CmpOp::Eq,
        &pos(2, 1),
        &pos(1, 1)
    ));
    assert!(check_halfplane(
        &one,
        &one,
        &two,
        CmpOp::Ne,
        &pos(2, 1),
        &pos(1, 1)
    ));
    assert!(!check_halfplane(
        &one,
        &one,
        &two,
        CmpOp::Lt,
        &pos(2, 1),
        &pos(1, 1)
    ));
    assert!(!check_halfplane(
        &one,
        &one,
        &two,
        CmpOp::Le,
        &pos(2, 1),
        &pos(1, 1)
    ));
    assert!(check_halfplane(
        &one,
        &one,
        &two,
        CmpOp::Gt,
        &pos(2, 1),
        &pos(1, 1)
    ));
    assert!(check_halfplane(
        &one,
        &one,
        &two,
        CmpOp::Ge,
        &pos(2, 1),
        &pos(1, 1)
    ));

    // Point (0, 1): lhs = 1 < 2.
    assert!(!check_halfplane(
        &one,
        &one,
        &two,
        CmpOp::Eq,
        &pos(0, 1),
        &pos(1, 1)
    ));
    assert!(check_halfplane(
        &one,
        &one,
        &two,
        CmpOp::Ne,
        &pos(0, 1),
        &pos(1, 1)
    ));
    assert!(check_halfplane(
        &one,
        &one,
        &two,
        CmpOp::Lt,
        &pos(0, 1),
        &pos(1, 1)
    ));
    assert!(check_halfplane(
        &one,
        &one,
        &two,
        CmpOp::Le,
        &pos(0, 1),
        &pos(1, 1)
    ));
    assert!(!check_halfplane(
        &one,
        &one,
        &two,
        CmpOp::Gt,
        &pos(0, 1),
        &pos(1, 1)
    ));
    assert!(!check_halfplane(
        &one,
        &one,
        &two,
        CmpOp::Ge,
        &pos(0, 1),
        &pos(1, 1)
    ));

    // Negative coordinates: x + y = -2 at (-1, -1).
    assert!(check_halfplane(
        &one,
        &one,
        &neg(2, 1),
        CmpOp::Eq,
        &neg(1, 1),
        &neg(1, 1)
    ));
    assert!(check_halfplane(
        &one,
        &one,
        &neg(2, 1),
        CmpOp::Ge,
        &neg(1, 1),
        &neg(1, 1)
    ));
    assert!(!check_halfplane(
        &one,
        &one,
        &neg(2, 1),
        CmpOp::Gt,
        &neg(1, 1),
        &neg(1, 1)
    ));

    // Unreduced: 2/4 + 1/2 = 1, c = 2/2.
    assert!(check_halfplane(
        &pos(2, 4),
        &pos(1, 2),
        &pos(2, 2),
        CmpOp::Eq,
        &pos(1, 1),
        &pos(1, 1)
    ));
}

#[test]
fn halfplane_rejects_zero_denominators() {
    assert!(!check_halfplane(
        &bad(),
        &pos(1, 1),
        &pos(2, 1),
        CmpOp::Eq,
        &pos(1, 1),
        &pos(1, 1)
    ));
    assert!(!check_halfplane(
        &pos(1, 1),
        &bad(),
        &pos(2, 1),
        CmpOp::Eq,
        &pos(1, 1),
        &pos(1, 1)
    ));
    assert!(!check_halfplane(
        &pos(1, 1),
        &pos(1, 1),
        &bad(),
        CmpOp::Eq,
        &pos(1, 1),
        &pos(1, 1)
    ));
    assert!(!check_halfplane(
        &pos(1, 1),
        &pos(1, 1),
        &pos(2, 1),
        CmpOp::Eq,
        &bad(),
        &pos(1, 1)
    ));
    assert!(!check_halfplane(
        &pos(1, 1),
        &pos(1, 1),
        &pos(2, 1),
        CmpOp::Eq,
        &pos(1, 1),
        &bad()
    ));
}

#[test]
fn midpoint_cases() {
    // (0, 0) and (2, 4): midpoint (1, 2)
    assert!(check_midpoint(
        &zero(),
        &zero(),
        &pos(2, 1),
        &pos(4, 1),
        &pos(1, 1),
        &pos(2, 1)
    ));
    // (-3, 1) and (1, 3): midpoint (-1, 2)
    assert!(check_midpoint(
        &neg(3, 1),
        &pos(1, 1),
        &pos(1, 1),
        &pos(3, 1),
        &neg(1, 1),
        &pos(2, 1)
    ));
    // Unreduced fractions: midpoint 2/4 = 1/2 of 0 and 1, 4/2 = 2 of 0 and 4.
    assert!(check_midpoint(
        &zero(),
        &zero(),
        &pos(1, 1),
        &pos(4, 1),
        &pos(2, 4),
        &pos(4, 2)
    ));
    // Wrong midpoint.
    assert!(!check_midpoint(
        &zero(),
        &zero(),
        &pos(2, 1),
        &pos(4, 1),
        &pos(1, 1),
        &pos(1, 1)
    ));
    assert!(!check_midpoint(
        &zero(),
        &zero(),
        &pos(2, 1),
        &pos(4, 1),
        &pos(2, 1),
        &pos(2, 1)
    ));
}

#[test]
fn midpoint_rejects_zero_denominators() {
    assert!(!check_midpoint(
        &bad(),
        &zero(),
        &pos(2, 1),
        &pos(4, 1),
        &pos(1, 1),
        &pos(2, 1)
    ));
    assert!(!check_midpoint(
        &zero(),
        &bad(),
        &pos(2, 1),
        &pos(4, 1),
        &pos(1, 1),
        &pos(2, 1)
    ));
    assert!(!check_midpoint(
        &zero(),
        &zero(),
        &bad(),
        &pos(4, 1),
        &pos(1, 1),
        &pos(2, 1)
    ));
    assert!(!check_midpoint(
        &zero(),
        &zero(),
        &pos(2, 1),
        &bad(),
        &pos(1, 1),
        &pos(2, 1)
    ));
    assert!(!check_midpoint(
        &zero(),
        &zero(),
        &pos(2, 1),
        &pos(4, 1),
        &bad(),
        &pos(2, 1)
    ));
    assert!(!check_midpoint(
        &zero(),
        &zero(),
        &pos(2, 1),
        &pos(4, 1),
        &pos(1, 1),
        &bad()
    ));
}

#[test]
fn dist_sq_3_4_5_and_examples() {
    // 3-4-5 triangle from (0, 0) to (3, 4).
    assert!(check_dist_sq(
        &zero(),
        &zero(),
        &pos(3, 1),
        &pos(4, 1),
        &pos(25, 1)
    ));
    // Negative coordinates: (-1, -2) to (2, 2) gives dx = 3, dy = 4.
    assert!(check_dist_sq(
        &neg(1, 1),
        &neg(2, 1),
        &pos(2, 1),
        &pos(2, 1),
        &pos(25, 1)
    ));
    // Unreduced dist_sq 50/2 = 25.
    assert!(check_dist_sq(
        &zero(),
        &zero(),
        &pos(3, 1),
        &pos(4, 1),
        &pos(50, 2)
    ));
    // Fractional coordinates: (1/2, 0) to (1/2, 1/4) gives dist_sq 1/16.
    assert!(check_dist_sq(
        &pos(1, 2),
        &zero(),
        &pos(1, 2),
        &pos(1, 4),
        &pos(1, 16)
    ));
    // Wrong dist_sq.
    assert!(!check_dist_sq(
        &zero(),
        &zero(),
        &pos(3, 1),
        &pos(4, 1),
        &pos(24, 1)
    ));
    assert!(!check_dist_sq(
        &zero(),
        &zero(),
        &pos(3, 1),
        &pos(4, 1),
        &pos(0, 1)
    ));
}

#[test]
fn dist_sq_rejects_zero_denominators() {
    assert!(!check_dist_sq(
        &bad(),
        &zero(),
        &pos(3, 1),
        &pos(4, 1),
        &pos(25, 1)
    ));
    assert!(!check_dist_sq(
        &zero(),
        &bad(),
        &pos(3, 1),
        &pos(4, 1),
        &pos(25, 1)
    ));
    assert!(!check_dist_sq(
        &zero(),
        &zero(),
        &bad(),
        &pos(4, 1),
        &pos(25, 1)
    ));
    assert!(!check_dist_sq(
        &zero(),
        &zero(),
        &pos(3, 1),
        &bad(),
        &pos(25, 1)
    ));
    assert!(!check_dist_sq(
        &zero(),
        &zero(),
        &pos(3, 1),
        &pos(4, 1),
        &bad()
    ));
}

#[test]
fn section_point_cases() {
    // Ratio 1 : 1 midpoint of (0, 0) and (2, 4) is (1, 2).
    assert!(check_section_point(
        &zero(),
        &zero(),
        &pos(2, 1),
        &pos(4, 1),
        &pos(1, 1),
        &pos(1, 1),
        &pos(1, 1),
        &pos(2, 1)
    ));
    // Ratio 1 : 2 on (0, 0) to (3, 6) is (1, 2).
    assert!(check_section_point(
        &zero(),
        &zero(),
        &pos(3, 1),
        &pos(6, 1),
        &pos(1, 1),
        &pos(2, 1),
        &pos(1, 1),
        &pos(2, 1)
    ));
    // Negative coordinates: midpoint of (-2, -2) and (2, 2) is (0, 0).
    assert!(check_section_point(
        &neg(2, 1),
        &neg(2, 1),
        &pos(2, 1),
        &pos(2, 1),
        &pos(1, 1),
        &pos(1, 1),
        &zero(),
        &zero()
    ));
    // Unreduced output point: px = 2/2 = 1, py = 4/2 = 2.
    assert!(check_section_point(
        &zero(),
        &zero(),
        &pos(3, 1),
        &pos(6, 1),
        &pos(1, 1),
        &pos(2, 1),
        &pos(2, 2),
        &pos(4, 2)
    ));
    // Wrong point.
    assert!(!check_section_point(
        &zero(),
        &zero(),
        &pos(3, 1),
        &pos(6, 1),
        &pos(1, 1),
        &pos(2, 1),
        &pos(2, 1),
        &pos(2, 1)
    ));
    assert!(!check_section_point(
        &zero(),
        &zero(),
        &pos(3, 1),
        &pos(6, 1),
        &pos(1, 1),
        &pos(2, 1),
        &pos(1, 1),
        &pos(3, 1)
    ));
}

#[test]
fn section_point_rejects_nonpositive_ratios() {
    // p = 0: equations hold for px = py = 0, but p > 0 fails.
    assert!(!check_section_point(
        &zero(),
        &zero(),
        &pos(3, 1),
        &pos(6, 1),
        &zero(),
        &pos(2, 1),
        &zero(),
        &zero()
    ));
    // p = -1: equations hold on zero segment, but p > 0 fails.
    assert!(!check_section_point(
        &zero(),
        &zero(),
        &zero(),
        &zero(),
        &neg(1, 1),
        &pos(1, 1),
        &zero(),
        &zero()
    ));
    // q = 0: equations hold for px = (p*x2)/(p) = 3, py = 6, but q > 0 fails.
    assert!(!check_section_point(
        &zero(),
        &zero(),
        &pos(3, 1),
        &pos(6, 1),
        &pos(2, 1),
        &zero(),
        &pos(3, 1),
        &pos(6, 1)
    ));
    // q = -1: equations hold on zero segment, but q > 0 fails.
    assert!(!check_section_point(
        &zero(),
        &zero(),
        &zero(),
        &zero(),
        &pos(1, 1),
        &neg(1, 1),
        &zero(),
        &zero()
    ));
}

#[test]
fn section_point_rejects_zero_denominators() {
    assert!(!check_section_point(
        &bad(),
        &zero(),
        &pos(3, 1),
        &pos(6, 1),
        &pos(1, 1),
        &pos(2, 1),
        &pos(1, 1),
        &pos(2, 1)
    ));
    assert!(!check_section_point(
        &zero(),
        &bad(),
        &pos(3, 1),
        &pos(6, 1),
        &pos(1, 1),
        &pos(2, 1),
        &pos(1, 1),
        &pos(2, 1)
    ));
    assert!(!check_section_point(
        &zero(),
        &zero(),
        &bad(),
        &pos(6, 1),
        &pos(1, 1),
        &pos(2, 1),
        &pos(1, 1),
        &pos(2, 1)
    ));
    assert!(!check_section_point(
        &zero(),
        &zero(),
        &pos(3, 1),
        &bad(),
        &pos(1, 1),
        &pos(2, 1),
        &pos(1, 1),
        &pos(2, 1)
    ));
    assert!(!check_section_point(
        &zero(),
        &zero(),
        &pos(3, 1),
        &pos(6, 1),
        &bad(),
        &pos(2, 1),
        &pos(1, 1),
        &pos(2, 1)
    ));
    assert!(!check_section_point(
        &zero(),
        &zero(),
        &pos(3, 1),
        &pos(6, 1),
        &pos(1, 1),
        &bad(),
        &pos(1, 1),
        &pos(2, 1)
    ));
    assert!(!check_section_point(
        &zero(),
        &zero(),
        &pos(3, 1),
        &pos(6, 1),
        &pos(1, 1),
        &pos(2, 1),
        &bad(),
        &pos(2, 1)
    ));
    assert!(!check_section_point(
        &zero(),
        &zero(),
        &pos(3, 1),
        &pos(6, 1),
        &pos(1, 1),
        &pos(2, 1),
        &pos(1, 1),
        &bad()
    ));
}

#[test]
fn angle_pairs_complementary_and_supplementary() {
    // Complementary: 30 + 60 = 90 and 45 + 45 = 90.
    assert!(check_angle_pair(
        AnglePairKind::Complementary,
        &pos(30, 1),
        &pos(60, 1)
    ));
    assert!(check_angle_pair(
        AnglePairKind::Complementary,
        &pos(45, 1),
        &pos(45, 1)
    ));
    // Unreduced complementary: 60 + 60/2 = 90.
    assert!(check_angle_pair(
        AnglePairKind::Complementary,
        &pos(60, 1),
        &pos(60, 2)
    ));
    // Supplementary: 60 + 120 = 180 and 90 + 90 = 180.
    assert!(check_angle_pair(
        AnglePairKind::Supplementary,
        &pos(60, 1),
        &pos(120, 1)
    ));
    assert!(check_angle_pair(
        AnglePairKind::Supplementary,
        &pos(90, 1),
        &pos(90, 1)
    ));
    // Fractional supplementary: 120 + 180/2? 180/2 = 90, so 120 + 60 = 180.
    assert!(check_angle_pair(
        AnglePairKind::Supplementary,
        &pos(120, 1),
        &pos(60, 1)
    ));
    // Wrong sums and wrong kinds.
    assert!(!check_angle_pair(
        AnglePairKind::Complementary,
        &pos(30, 1),
        &pos(30, 1)
    ));
    assert!(!check_angle_pair(
        AnglePairKind::Complementary,
        &pos(60, 1),
        &pos(120, 1)
    ));
    assert!(!check_angle_pair(
        AnglePairKind::Supplementary,
        &pos(30, 1),
        &pos(60, 1)
    ));
    assert!(!check_angle_pair(
        AnglePairKind::Supplementary,
        &pos(100, 1),
        &pos(100, 1)
    ));
}

#[test]
fn angle_pairs_reject_nonpositive_and_zero_denominators() {
    // alpha = 0 still sums to 90, but alpha > 0 fails.
    assert!(!check_angle_pair(
        AnglePairKind::Complementary,
        &zero(),
        &pos(90, 1)
    ));
    // beta = 0 still sums to 90, but beta > 0 fails.
    assert!(!check_angle_pair(
        AnglePairKind::Complementary,
        &pos(90, 1),
        &zero()
    ));
    // alpha = -30 with beta = 120 still sums to 90, but alpha > 0 fails.
    assert!(!check_angle_pair(
        AnglePairKind::Complementary,
        &neg(30, 1),
        &pos(120, 1)
    ));
    // beta = -60 with alpha = 150 still sums to 90, but beta > 0 fails.
    assert!(!check_angle_pair(
        AnglePairKind::Complementary,
        &pos(150, 1),
        &neg(60, 1)
    ));
    // Negative supplementary angles that sum to 180.
    assert!(!check_angle_pair(
        AnglePairKind::Supplementary,
        &neg(30, 1),
        &pos(210, 1)
    ));
    assert!(!check_angle_pair(
        AnglePairKind::Supplementary,
        &pos(210, 1),
        &neg(30, 1)
    ));
    // Zero denominators.
    assert!(!check_angle_pair(
        AnglePairKind::Complementary,
        &bad(),
        &pos(60, 1)
    ));
    assert!(!check_angle_pair(
        AnglePairKind::Complementary,
        &pos(30, 1),
        &bad()
    ));
    assert!(!check_angle_pair(
        AnglePairKind::Supplementary,
        &bad(),
        &pos(120, 1)
    ));
    assert!(!check_angle_pair(
        AnglePairKind::Supplementary,
        &pos(60, 1),
        &bad()
    ));
}

#[test]
fn polygon_angle_sum_cases() {
    // n < 3 rejected, even when total_deg is zero.
    assert!(!check_polygon_angle_sum(0, 0));
    assert!(!check_polygon_angle_sum(1, 0));
    assert!(!check_polygon_angle_sum(2, 0));
    assert!(!check_polygon_angle_sum(2, 180));

    // Triangle: 180.
    assert!(check_polygon_angle_sum(3, 180));
    assert!(!check_polygon_angle_sum(3, 0));
    assert!(!check_polygon_angle_sum(3, 360));

    // Quadrilateral: 360.
    assert!(check_polygon_angle_sum(4, 360));
    assert!(!check_polygon_angle_sum(4, 180));
    assert!(!check_polygon_angle_sum(4, 540));

    // Pentagon: 540.
    assert!(check_polygon_angle_sum(5, 540));
    assert!(!check_polygon_angle_sum(5, 360));
    assert!(!check_polygon_angle_sum(5, 541));

    // Hexagon: 720.
    assert!(check_polygon_angle_sum(6, 720));
    assert!(!check_polygon_angle_sum(6, 540));
}
