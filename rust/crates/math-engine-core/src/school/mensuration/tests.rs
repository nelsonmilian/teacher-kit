use super::{
    check_box_surface_area, check_circle_measure, check_cone_volume_pi, check_cylinder_measure,
    check_perimeter, check_prism_volume, check_pyramid_volume, check_rect_area,
    check_shoelace_area, check_sphere_measure, check_trapezoid_area, check_triangle_area,
};
use crate::school::fraction::Ratio;

fn r(negative: bool, top: Vec<u32>, bottom: Vec<u32>) -> Ratio {
    Ratio { negative, top, bottom }
}

fn n(top: u32) -> Ratio {
    r(false, vec![top], vec![1])
}

fn f(top: u32, bottom: u32) -> Ratio {
    r(false, vec![top], vec![bottom])
}

fn zero() -> Ratio {
    r(false, vec![0], vec![1])
}

#[test]
fn perimeter_ok_and_wrong_sum() {
    let sides = vec![n(3), n(3), n(3), n(3)];
    assert!(check_perimeter(&sides, &n(12)));
    assert!(!check_perimeter(&sides, &n(13)));
    // Unreduced output still compares equal.
    assert!(check_perimeter(&sides, &f(24, 2)));
}

#[test]
fn perimeter_rejects_empty_and_nonpositive() {
    let empty: Vec<Ratio> = Vec::new();
    assert!(!check_perimeter(&empty, &n(0)));
    assert!(!check_perimeter(&vec![n(3), zero(), n(3)], &n(6)));
    assert!(!check_perimeter(&vec![n(3), r(true, vec![1], vec![1])], &n(2)));
    // Invalid denominator on a side or on the output.
    assert!(!check_perimeter(&vec![f(3, 0), n(3)], &n(3)));
    assert!(!check_perimeter(&vec![n(3), n(3)], &f(6, 0)));
}

#[test]
fn rect_area_ok_and_wrong() {
    assert!(check_rect_area(&n(3), &n(4), &n(12)));
    assert!(check_rect_area(&f(3, 2), &n(4), &n(6)));
    assert!(!check_rect_area(&n(3), &n(4), &n(11)));
    assert!(!check_rect_area(&zero(), &n(4), &zero()));
    assert!(!check_rect_area(&r(true, vec![3], vec![1]), &n(4), &r(true, vec![12], vec![1])));
    assert!(!check_rect_area(&f(3, 0), &n(4), &n(12)));
    assert!(!check_rect_area(&n(3), &n(4), &f(12, 0)));
}

#[test]
fn triangle_area_ok_and_wrong() {
    assert!(check_triangle_area(&n(4), &n(3), &n(6)));
    assert!(check_triangle_area(&f(4, 1), &f(3, 2), &n(3)));
    // Wrong answer misses the factor of 2.
    assert!(!check_triangle_area(&n(4), &n(3), &n(12)));
    assert!(!check_triangle_area(&n(4), &zero(), &zero()));
    assert!(!check_triangle_area(&n(4), &f(3, 0), &n(6)));
    assert!(!check_triangle_area(&n(4), &n(3), &f(6, 0)));
}

#[test]
fn trapezoid_area_ok_and_wrong() {
    // b1 = 3, b2 = 5, height = 4 => area = 16
    assert!(check_trapezoid_area(&n(3), &n(5), &n(4), &n(16)));
    assert!(check_trapezoid_area(&f(3, 1), &f(10, 2), &n(4), &f(32, 2)));
    assert!(!check_trapezoid_area(&n(3), &n(5), &n(4), &n(32)));
    assert!(!check_trapezoid_area(&zero(), &n(5), &n(4), &n(10)));
    assert!(!check_trapezoid_area(&n(3), &r(true, vec![5], vec![1]), &n(4), &n(0)));
    assert!(!check_trapezoid_area(&n(3), &n(5), &f(4, 0), &n(16)));
    assert!(!check_trapezoid_area(&n(3), &n(5), &n(4), &f(16, 0)));
}

#[test]
fn prism_volume_ok_and_wrong() {
    assert!(check_prism_volume(&n(6), &n(3), &n(18)));
    assert!(check_prism_volume(&f(6, 2), &n(3), &n(9)));
    assert!(!check_prism_volume(&n(6), &n(3), &n(17)));
    assert!(!check_prism_volume(&zero(), &n(3), &zero()));
    assert!(!check_prism_volume(&n(6), &n(3), &f(18, 0)));
}

#[test]
fn box_surface_area_ok_and_wrong() {
    // l = 2, w = 3, h = 4 => sa = 2 * (6 + 8 + 12) = 52
    assert!(check_box_surface_area(&n(2), &n(3), &n(4), &n(52)));
    assert!(check_box_surface_area(&n(1), &n(1), &n(1), &n(6)));
    assert!(!check_box_surface_area(&n(2), &n(3), &n(4), &n(50)));
    assert!(!check_box_surface_area(&zero(), &n(3), &n(4), &n(24)));
    assert!(!check_box_surface_area(&n(2), &n(3), &f(4, 0), &n(52)));
    assert!(!check_box_surface_area(&n(2), &n(3), &n(4), &f(52, 0)));
}

#[test]
fn pyramid_volume_ok_and_wrong() {
    // base_area = 12, height = 3 => volume = 12
    assert!(check_pyramid_volume(&n(12), &n(3), &n(12)));
    assert!(!check_pyramid_volume(&n(12), &n(3), &n(36)));
    assert!(!check_pyramid_volume(&zero(), &n(3), &zero()));
    assert!(!check_pyramid_volume(&n(12), &f(3, 0), &n(12)));
    assert!(!check_pyramid_volume(&n(12), &n(3), &f(12, 0)));
}

#[test]
fn shoelace_ccw_triangle() {
    // (0,0), (4,0), (0,3): signed sum = 12, area = 6
    let xs = vec![n(0), n(4), n(0)];
    let ys = vec![n(0), n(0), n(3)];
    assert!(check_shoelace_area(&xs, &ys, &n(6)));
    assert!(!check_shoelace_area(&xs, &ys, &n(7)));
}

#[test]
fn shoelace_cw_triangle() {
    // Reversed orientation: (0,0), (0,3), (4,0): signed sum = -12, area = 6
    let xs = vec![n(0), n(0), n(4)];
    let ys = vec![n(0), n(3), n(0)];
    assert!(check_shoelace_area(&xs, &ys, &n(6)));
    assert!(!check_shoelace_area(&xs, &ys, &n(5)));
}

#[test]
fn shoelace_unit_square() {
    let xs = vec![n(0), n(1), n(1), n(0)];
    let ys = vec![n(0), n(0), n(1), n(1)];
    assert!(check_shoelace_area(&xs, &ys, &n(1)));
    assert!(!check_shoelace_area(&xs, &ys, &n(2)));
}

#[test]
fn shoelace_rejects_bad_inputs() {
    let xs = vec![n(0), n(4), n(0)];
    let ys = vec![n(0), n(0), n(3)];
    // Too few vertices.
    assert!(!check_shoelace_area(&vec![n(0), n(1)], &vec![n(0), n(1)], &zero()));
    assert!(!check_shoelace_area(&[], &[], &zero()));
    // Mismatched lengths.
    assert!(!check_shoelace_area(&xs, &vec![n(0), n(0)], &n(6)));
    // Invalid denominator on a coordinate or on the area.
    assert!(!check_shoelace_area(&vec![n(0), f(4, 0), n(0)], &ys, &n(6)));
    assert!(!check_shoelace_area(&xs, &vec![n(0), n(0), f(3, 0)], &n(6)));
    assert!(!check_shoelace_area(&xs, &ys, &f(6, 0)));
}

#[test]
fn circle_measure_ok_and_rejections() {
    // r = 3 => C = 6*pi, A = 9*pi; r = 5/2 => C = 5*pi, A = 25/4*pi
    assert!(check_circle_measure(&n(3), &n(6), &n(9)));
    assert!(check_circle_measure(&f(5, 2), &n(5), &f(25, 4)));
    assert!(!check_circle_measure(&n(3), &n(3), &n(9)));
    assert!(!check_circle_measure(&n(3), &n(6), &n(6)));
    assert!(!check_circle_measure(&zero(), &zero(), &zero()));
    assert!(!check_circle_measure(&r(true, vec![3], vec![1]), &r(true, vec![6], vec![1]), &n(9)));
    assert!(!check_circle_measure(&n(3), &f(6, 0), &n(9)));
}

#[test]
fn cylinder_measure_ok_and_rejections() {
    // r = 3, h = 5 => V = 45*pi, SA = 2*(9 + 15)*pi = 48*pi
    assert!(check_cylinder_measure(&n(3), &n(5), &n(45), &n(48)));
    assert!(!check_cylinder_measure(&n(3), &n(5), &n(15), &n(48)));
    assert!(!check_cylinder_measure(&n(3), &n(5), &n(45), &n(30)));
    assert!(!check_cylinder_measure(&zero(), &n(5), &zero(), &zero()));
    assert!(!check_cylinder_measure(&n(3), &zero(), &zero(), &n(18)));
    assert!(!check_cylinder_measure(&n(3), &n(5), &n(45), &f(48, 0)));
}

#[test]
fn cone_volume_pi_ok_and_rejections() {
    // r = 3, h = 5 => V = (1/3)*9*5*pi = 15*pi; r = 2, h = 5 => V = 20/3*pi
    assert!(check_cone_volume_pi(&n(3), &n(5), &n(15)));
    assert!(check_cone_volume_pi(&n(2), &n(5), &f(20, 3)));
    assert!(!check_cone_volume_pi(&n(3), &n(5), &n(45)));
    assert!(!check_cone_volume_pi(&zero(), &n(5), &zero()));
    assert!(!check_cone_volume_pi(&n(3), &n(5), &f(15, 0)));
}

#[test]
fn sphere_measure_ok_and_rejections() {
    // r = 3 => V = (4/3)*27*pi = 36*pi, SA = 4*9*pi = 36*pi
    // r = 2 => V = 32/3*pi, SA = 16*pi
    assert!(check_sphere_measure(&n(3), &n(36), &n(36)));
    assert!(check_sphere_measure(&n(2), &f(32, 3), &n(16)));
    assert!(!check_sphere_measure(&n(3), &n(27), &n(36)));
    assert!(!check_sphere_measure(&n(3), &n(36), &n(18)));
    assert!(!check_sphere_measure(&zero(), &zero(), &zero()));
    assert!(!check_sphere_measure(&n(3), &f(36, 0), &n(36)));
}
