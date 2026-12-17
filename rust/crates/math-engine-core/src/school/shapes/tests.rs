use super::*;

fn n(top: u128, bottom: u128) -> Ratio {
    from_u128_pair(top, bottom)
}

fn zero_bottom(top: u128) -> Ratio {
    Ratio {
        negative: false,
        top: crate::school::fraction::whole(top),
        bottom: vec![0],
    }
}

fn empty_bottom(top: u128) -> Ratio {
    Ratio {
        negative: false,
        top: crate::school::fraction::whole(top),
        bottom: vec![],
    }
}

#[test]
fn triangle_equilateral_isosceles_scalene() {
    // 3, 3, 3
    assert!(check_triangle_class(&n(3, 1), &n(3, 1), &n(3, 1), TriangleKind::Equilateral));
    assert!(check_triangle_class(&n(3, 1), &n(3, 1), &n(3, 1), TriangleKind::Isosceles));
    assert!(!check_triangle_class(&n(3, 1), &n(3, 1), &n(3, 1), TriangleKind::Scalene));
    // 5, 5, 7 (strict inequality 5 + 5 > 7)
    assert!(!check_triangle_class(&n(5, 1), &n(5, 1), &n(7, 1), TriangleKind::Equilateral));
    assert!(check_triangle_class(&n(5, 1), &n(5, 1), &n(7, 1), TriangleKind::Isosceles));
    assert!(!check_triangle_class(&n(5, 1), &n(5, 1), &n(7, 1), TriangleKind::Scalene));
    // 3, 4, 5 scalene
    assert!(!check_triangle_class(&n(3, 1), &n(4, 1), &n(5, 1), TriangleKind::Equilateral));
    assert!(!check_triangle_class(&n(3, 1), &n(4, 1), &n(5, 1), TriangleKind::Isosceles));
    assert!(check_triangle_class(&n(3, 1), &n(4, 1), &n(5, 1), TriangleKind::Scalene));
    // isosceles with a == c only: 7, 5, 7
    assert!(check_triangle_class(&n(7, 1), &n(5, 1), &n(7, 1), TriangleKind::Isosceles));
    // unreduced equality: 2/2 == 3/3 == 4/4
    assert!(check_triangle_class(&n(2, 2), &n(3, 3), &n(4, 4), TriangleKind::Equilateral));
}

#[test]
fn triangle_rejects_bad_sides() {
    // Degenerate: 1 + 2 == 3 is not strict.
    assert!(!check_triangle_class(&n(1, 1), &n(2, 1), &n(3, 1), TriangleKind::Scalene));
    // Impossible: 1 + 2 < 5.
    assert!(!check_triangle_class(&n(1, 1), &n(2, 1), &n(5, 1), TriangleKind::Scalene));
    // Fails only b + c > a: 5, 2, 2.
    assert!(!check_triangle_class(&n(5, 1), &n(2, 1), &n(2, 1), TriangleKind::Isosceles));
    // Zero and negative sides.
    assert!(!check_triangle_class(&n(0, 1), &n(3, 1), &n(3, 1), TriangleKind::Isosceles));
    assert!(!check_triangle_class(&(-n(3, 1)), &n(3, 1), &n(3, 1), TriangleKind::Scalene));
    // Zero and empty denominators on each argument.
    assert!(!check_triangle_class(&zero_bottom(3), &n(3, 1), &n(3, 1), TriangleKind::Equilateral));
    assert!(!check_triangle_class(&n(3, 1), &zero_bottom(3), &n(3, 1), TriangleKind::Equilateral));
    assert!(!check_triangle_class(&n(3, 1), &n(3, 1), &zero_bottom(3), TriangleKind::Equilateral));
    assert!(!check_triangle_class(&empty_bottom(0), &n(1, 1), &n(1, 1), TriangleKind::Scalene));
}

#[test]
fn quad_square_rectangle_parallelogram() {
    // Square A(0,0) B(4,0) C(4,4) D(0,4)
    assert!(check_quad_class(
        &n(0, 1), &n(0, 1), &n(4, 1), &n(0, 1),
        &n(4, 1), &n(4, 1), &n(0, 1), &n(4, 1),
        QuadKind::Parallelogram
    ));
    assert!(check_quad_class(
        &n(0, 1), &n(0, 1), &n(4, 1), &n(0, 1),
        &n(4, 1), &n(4, 1), &n(0, 1), &n(4, 1),
        QuadKind::Rectangle
    ));
    assert!(check_quad_class(
        &n(0, 1), &n(0, 1), &n(4, 1), &n(0, 1),
        &n(4, 1), &n(4, 1), &n(0, 1), &n(4, 1),
        QuadKind::Square
    ));
    // Rectangle A(0,0) B(5,0) C(5,3) D(0,3)
    assert!(check_quad_class(
        &n(0, 1), &n(0, 1), &n(5, 1), &n(0, 1),
        &n(5, 1), &n(3, 1), &n(0, 1), &n(3, 1),
        QuadKind::Parallelogram
    ));
    assert!(check_quad_class(
        &n(0, 1), &n(0, 1), &n(5, 1), &n(0, 1),
        &n(5, 1), &n(3, 1), &n(0, 1), &n(3, 1),
        QuadKind::Rectangle
    ));
    assert!(!check_quad_class(
        &n(0, 1), &n(0, 1), &n(5, 1), &n(0, 1),
        &n(5, 1), &n(3, 1), &n(2, 2), &n(3, 1),
        QuadKind::Square
    ));
    // Parallelogram A(0,0) B(4,0) C(5,3) D(1,3), not a rectangle
    assert!(check_quad_class(
        &n(0, 1), &n(0, 1), &n(4, 1), &n(0, 1),
        &n(5, 1), &n(3, 1), &n(1, 1), &n(3, 1),
        QuadKind::Parallelogram
    ));
    assert!(!check_quad_class(
        &n(0, 1), &n(0, 1), &n(4, 1), &n(0, 1),
        &n(5, 1), &n(3, 1), &n(1, 1), &n(3, 1),
        QuadKind::Rectangle
    ));
    assert!(!check_quad_class(
        &n(0, 1), &n(0, 1), &n(4, 1), &n(0, 1),
        &n(5, 1), &n(3, 1), &n(1, 1), &n(3, 1),
        QuadKind::Square
    ));
}

#[test]
fn quad_rejects_degenerate_and_invalid() {
    // A == B repeated vertex: AB = 0
    assert!(!check_quad_class(
        &n(0, 1), &n(0, 1), &n(0, 1), &n(0, 1),
        &n(4, 1), &n(4, 1), &n(0, 1), &n(4, 1),
        QuadKind::Parallelogram
    ));
    // A == D repeated vertex: AD = 0
    assert!(!check_quad_class(
        &n(0, 1), &n(0, 1), &n(4, 1), &n(0, 1),
        &n(4, 1), &n(4, 1), &n(0, 1), &n(0, 1),
        QuadKind::Parallelogram
    ));
    // Collinear "rectangle": A(0,0) B(2,0) C(4,0) D(2,0) has AB == CD but dot != 0
    assert!(!check_quad_class(
        &n(0, 1), &n(0, 1), &n(2, 1), &n(0, 1),
        &n(4, 1), &n(0, 1), &n(2, 1), &n(0, 1),
        QuadKind::Rectangle
    ));
    // Non-parallelogram: A(0,0) B(4,0) C(4,4) D(0,0)
    assert!(!check_quad_class(
        &n(0, 1), &n(0, 1), &n(4, 1), &n(0, 1),
        &n(4, 1), &n(4, 1), &n(0, 1), &n(0, 1),
        QuadKind::Parallelogram
    ));
    // Zero denominator in every coordinate slot
    assert!(!check_quad_class(
        &zero_bottom(0), &n(0, 1), &n(4, 1), &n(0, 1),
        &n(4, 1), &n(4, 1), &n(0, 1), &n(4, 1),
        QuadKind::Square
    ));
    assert!(!check_quad_class(
        &n(0, 1), &empty_bottom(0), &n(4, 1), &n(0, 1),
        &n(4, 1), &n(4, 1), &n(0, 1), &n(4, 1),
        QuadKind::Square
    ));
    assert!(!check_quad_class(
        &n(0, 1), &n(0, 1), &n(4, 1), &n(0, 1),
        &n(4, 1), &n(4, 1), &n(0, 1), &zero_bottom(4),
        QuadKind::Square
    ));
}

#[test]
fn point_on_circle_cases() {
    // 3^2 + 4^2 = 5^2
    assert!(check_point_on_circle(&n(0, 1), &n(0, 1), &n(5, 1), &n(3, 1), &n(4, 1)));
    // Shifted center (1, 2), r = 5, point (4, 6)
    assert!(check_point_on_circle(&n(1, 1), &n(2, 1), &n(5, 1), &n(4, 1), &n(6, 1)));
    // Unreduced coordinates: center 0, r 10/2, point 6/2, 8/2
    assert!(check_point_on_circle(&n(0, 1), &n(0, 1), &n(10, 2), &n(6, 2), &n(8, 2)));
    // Off the circle
    assert!(!check_point_on_circle(&n(0, 1), &n(0, 1), &n(5, 1), &n(3, 1), &n(5, 1)));
    // Radius must be positive
    assert!(!check_point_on_circle(&n(0, 1), &n(0, 1), &n(0, 1), &n(0, 1), &n(0, 1)));
    assert!(!check_point_on_circle(&n(0, 1), &n(0, 1), &(-n(5, 1)), &n(3, 1), &n(4, 1)));
    // Zero denominators
    assert!(!check_point_on_circle(&zero_bottom(0), &n(0, 1), &n(5, 1), &n(3, 1), &n(4, 1)));
    assert!(!check_point_on_circle(&n(0, 1), &n(0, 1), &n(5, 1), &n(3, 1), &zero_bottom(4)));
    assert!(!check_point_on_circle(&n(0, 1), &n(0, 1), &empty_bottom(5), &n(3, 1), &n(4, 1)));
}

#[test]
fn circle_arc_and_sector_cases() {
    // Quarter of circumference 360: angle 90, part 90
    assert!(check_circle_arc_sector(&n(90, 1), &n(360, 1), &n(90, 1)));
    // Quarter of sector area 4: angle 90, part 1
    assert!(check_circle_arc_sector(&n(90, 1), &n(4, 1), &n(1, 1)));
    // Zero angle and zero part
    assert!(check_circle_arc_sector(&n(0, 1), &n(360, 1), &n(0, 1)));
    // Full turn
    assert!(check_circle_arc_sector(&n(360, 1), &n(360, 1), &n(360, 1)));
    // Wrong part
    assert!(!check_circle_arc_sector(&n(90, 1), &n(360, 1), &n(89, 1)));
    // Angle out of range
    assert!(!check_circle_arc_sector(&n(361, 1), &n(360, 1), &n(90, 1)));
    assert!(!check_circle_arc_sector(&(-n(10, 1)), &n(360, 1), &n(0, 1)));
    // Total must be positive
    assert!(!check_circle_arc_sector(&n(0, 1), &n(0, 1), &n(0, 1)));
    assert!(!check_circle_arc_sector(&n(90, 1), &(-n(360, 1)), &n(90, 1)));
    // Zero denominators
    assert!(!check_circle_arc_sector(&zero_bottom(90), &n(360, 1), &n(90, 1)));
    assert!(!check_circle_arc_sector(&n(90, 1), &zero_bottom(360), &n(90, 1)));
    assert!(!check_circle_arc_sector(&n(90, 1), &n(360, 1), &empty_bottom(90)));
}

#[test]
fn rigid_transform_every_variant() {
    let x = n(2, 1);
    let y = n(3, 1);
    // ReflectX: (x, -y)
    assert!(check_rigid_transform(RigidKind::ReflectX, &x, &y, &n(2, 1), &(-n(3, 1))));
    assert!(!check_rigid_transform(RigidKind::ReflectX, &x, &y, &n(2, 1), &n(3, 1)));
    // ReflectY: (-x, y)
    assert!(check_rigid_transform(RigidKind::ReflectY, &x, &y, &(-n(2, 1)), &n(3, 1)));
    assert!(!check_rigid_transform(RigidKind::ReflectY, &x, &y, &n(2, 1), &n(3, 1)));
    // ReflectYX: (y, x)
    assert!(check_rigid_transform(RigidKind::ReflectYX, &x, &y, &n(3, 1), &n(2, 1)));
    assert!(!check_rigid_transform(RigidKind::ReflectYX, &x, &y, &n(3, 1), &n(3, 1)));
    // Rot90: (-y, x)
    assert!(check_rigid_transform(RigidKind::Rot90, &x, &y, &(-n(3, 1)), &n(2, 1)));
    assert!(!check_rigid_transform(RigidKind::Rot90, &x, &y, &n(3, 1), &n(2, 1)));
    // Rot180: (-x, -y)
    assert!(check_rigid_transform(RigidKind::Rot180, &x, &y, &(-n(2, 1)), &(-n(3, 1))));
    assert!(!check_rigid_transform(RigidKind::Rot180, &x, &y, &(-n(2, 1)), &n(3, 1)));
    // Rot270: (y, -x)
    assert!(check_rigid_transform(RigidKind::Rot270, &x, &y, &n(3, 1), &(-n(2, 1))));
    assert!(!check_rigid_transform(RigidKind::Rot270, &x, &y, &n(3, 1), &n(2, 1)));
    // Origin stays at origin under every transform.
    assert!(check_rigid_transform(RigidKind::Rot180, &n(0, 1), &n(0, 1), &n(0, 1), &n(0, 1)));
    // Zero denominators on any slot
    assert!(!check_rigid_transform(RigidKind::Rot90, &zero_bottom(2), &y, &n(0, 1), &n(1, 1)));
    assert!(!check_rigid_transform(RigidKind::Rot90, &x, &n(3, 1), &n(0, 1), &empty_bottom(1)));
}

#[test]
fn translate_cases() {
    assert!(check_translate(&n(2, 1), &n(3, 1), &n(5, 1), &(-n(1, 1)), &n(7, 1), &n(2, 1)));
    assert!(!check_translate(&n(2, 1), &n(3, 1), &n(5, 1), &n(1, 1), &n(7, 1), &n(5, 1)));
    // Zero vector keeps the point in place.
    assert!(check_translate(&n(2, 1), &n(3, 1), &n(0, 1), &n(0, 1), &n(2, 1), &n(3, 1)));
    // Unreduced arithmetic: 1/2 + 1/2 = 2/2
    assert!(check_translate(&n(1, 2), &n(0, 1), &n(1, 2), &n(0, 1), &n(4, 4), &n(0, 1)));
    // Zero denominators
    assert!(!check_translate(&zero_bottom(2), &n(0, 1), &n(1, 1), &n(0, 1), &n(3, 1), &n(0, 1)));
    assert!(!check_translate(&n(0, 1), &n(0, 1), &n(1, 1), &n(0, 1), &n(1, 1), &empty_bottom(0)));
}

#[test]
fn dilation_cases() {
    // Center (1,1), k = 2, point (3,4) -> (5,7)
    assert!(check_dilation(
        &n(1, 1), &n(1, 1), &n(2, 1), &n(3, 1), &n(4, 1), &n(5, 1), &n(7, 1)
    ));
    // Center (0,0), k = -1, point (2,3) -> (-2,-3)
    assert!(check_dilation(
        &n(0, 1), &n(0, 1), &(-n(1, 1)), &n(2, 1), &n(3, 1), &(-n(2, 1)), &(-n(3, 1))
    ));
    // Half-scale: center (0,0), k = 1/2, point (4,6) -> (2,3)
    assert!(check_dilation(
        &n(0, 1), &n(0, 1), &n(1, 2), &n(4, 1), &n(6, 1), &n(2, 1), &n(3, 1)
    ));
    // k = 0 is rejected even when the output equals the center.
    assert!(!check_dilation(
        &n(1, 1), &n(1, 1), &n(0, 1), &n(3, 1), &n(4, 1), &n(1, 1), &n(1, 1)
    ));
    assert!(!check_dilation(
        &n(1, 1), &n(1, 1), &n(0, 5), &n(3, 1), &n(4, 1), &n(5, 1), &n(7, 1)
    ));
    // Wrong output
    assert!(!check_dilation(
        &n(1, 1), &n(1, 1), &n(2, 1), &n(3, 1), &n(4, 1), &n(5, 1), &n(8, 1)
    ));
    // Zero denominators
    assert!(!check_dilation(
        &zero_bottom(1), &n(1, 1), &n(2, 1), &n(3, 1), &n(4, 1), &n(5, 1), &n(7, 1)
    ));
    assert!(!check_dilation(
        &n(1, 1), &n(1, 1), &n(2, 1), &n(3, 1), &n(4, 1), &n(5, 1), &empty_bottom(7)
    ));
}

#[test]
fn similar_sss_cases() {
    // 3,4,5 scaled by 2 -> 6,8,10
    assert!(check_similar_sss(
        &n(3, 1), &n(4, 1), &n(5, 1),
        &n(6, 1), &n(8, 1), &n(10, 1),
        &n(2, 1),
    ));
    // Congruence k = 1
    assert!(check_similar_sss(
        &n(3, 1), &n(4, 1), &n(5, 1),
        &n(3, 1), &n(4, 1), &n(5, 1),
        &n(1, 1),
    ));
    // Fractional scale k = 1/2 from 6,8,10 -> 3,4,5
    assert!(check_similar_sss(
        &n(6, 1), &n(8, 1), &n(10, 1),
        &n(3, 1), &n(4, 1), &n(5, 1),
        &n(1, 2),
    ));
    // k = 0 rejected
    assert!(!check_similar_sss(
        &n(3, 1), &n(4, 1), &n(5, 1),
        &n(0, 1), &n(0, 1), &n(0, 1),
        &n(0, 1),
    ));
    // Negative k rejected
    assert!(!check_similar_sss(
        &n(3, 1), &n(4, 1), &n(5, 1),
        &(-n(6, 1)), &(-n(8, 1)), &(-n(10, 1)),
        &(-n(2, 1)),
    ));
    // Zero side rejected
    assert!(!check_similar_sss(
        &n(0, 1), &n(4, 1), &n(5, 1),
        &n(0, 1), &n(8, 1), &n(10, 1),
        &n(2, 1),
    ));
    // Third side mismatch
    assert!(!check_similar_sss(
        &n(3, 1), &n(4, 1), &n(5, 1),
        &n(6, 1), &n(8, 1), &n(11, 1),
        &n(2, 1),
    ));
    // Zero denominators
    assert!(!check_similar_sss(
        &zero_bottom(3), &n(4, 1), &n(5, 1),
        &n(6, 1), &n(8, 1), &n(10, 1),
        &n(2, 1),
    ));
    assert!(!check_similar_sss(
        &n(3, 1), &n(4, 1), &n(5, 1),
        &n(6, 1), &n(8, 1), &n(10, 1),
        &empty_bottom(2),
    ));
}
