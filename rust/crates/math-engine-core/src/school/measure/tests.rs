use super::*;

fn dv(
    length: i32,
    time: i32,
    mass: i32,
    degrees: i32,
    radians: i32,
    currency: i32,
    grid: i32,
) -> DimVec {
    DimVec { length, time, mass, degrees, radians, currency, grid }
}

fn scalar() -> DimVec {
    dv(0, 0, 0, 0, 0, 0, 0)
}

fn ratio(num: u128, den: u128) -> Ratio {
    from_u128_pair(num, den)
}

#[test]
fn converts_units_exactly() {
    // 3 ft -> 36 in, with factors in metres.
    let from = ratio(3048, 10_000);
    let to = ratio(254, 10_000);
    assert!(check_unit_convert(&ratio(3, 1), &from, &to, &ratio(36, 1)));
    // 2 hr -> 120 min, with factors in seconds.
    assert!(check_unit_convert(
        &ratio(2, 1),
        &ratio(3600, 1),
        &ratio(60, 1),
        &ratio(120, 1)
    ));
    // A zero conversion factor is rejected.
    assert!(!check_unit_convert(
        &ratio(3, 1),
        &ratio(0, 1),
        &to,
        &ratio(36, 1)
    ));
    // A negative conversion factor is rejected.
    assert!(!check_unit_convert(
        &ratio(3, 1),
        &(-from.clone()),
        &to,
        &ratio(36, 1)
    ));
    // A wrong conversion is rejected.
    assert!(!check_unit_convert(
        &ratio(3, 1),
        &from,
        &to,
        &ratio(37, 1)
    ));
}

#[test]
fn checks_dimension_algebra() {
    let length = dv(1, 0, 0, 0, 0, 0, 0);
    let area = dv(2, 0, 0, 0, 0, 0, 0);
    let time = dv(0, 1, 0, 0, 0, 0, 0);
    let speed = dv(1, -1, 0, 0, 0, 0, 0);

    // length + length = length
    assert!(check_dim_op(length, length, DimOp::Same, length));
    // length + area rejected
    assert!(!check_dim_op(length, area, DimOp::Same, length));
    assert!(!check_dim_op(length, area, DimOp::Same, area));
    // length * length = area
    assert!(check_dim_op(length, length, DimOp::Mul, area));
    // length / time = speed
    assert!(check_dim_op(length, time, DimOp::Div, speed));
    // i32::MAX + 1 overflows and is rejected
    let big = dv(i32::MAX, 0, 0, 0, 0, 0, 0);
    let one = dv(1, 0, 0, 0, 0, 0, 0);
    assert!(!check_dim_op(big, one, DimOp::Mul, scalar()));
    assert!(!check_dim_op(big, one, DimOp::Mul, dv(i32::MIN, 0, 0, 0, 0, 0, 0)));
}

#[test]
fn checks_clock_readings() {
    // 14:35 in 24-hour time is 875 minutes.
    assert!(check_clock_hm(14, 35, true, 875));
    // 24:00 is not a valid 24-hour reading.
    assert!(!check_clock_hm(24, 0, true, 1440));
    // 12:00 is not on a 12-hour face that runs 0..12.
    assert!(!check_clock_hm(12, 0, false, 720));
    // 60 minutes is not a valid minute field.
    assert!(!check_clock_hm(10, 60, true, 660));
}

#[test]
fn checks_elapsed_minutes() {
    // 10:15 to 11:45 on a 1440-minute day is 90 minutes.
    assert!(check_elapsed_minutes(615, 705, 1440, 90));
    // 23:30 to 00:45 wraps around a 1440-minute day in 75 minutes.
    assert!(check_elapsed_minutes(1410, 45, 1440, 75));
    // A zero cycle is rejected.
    assert!(!check_elapsed_minutes(0, 0, 0, 0));
    // An elapsed count that reaches the cycle is rejected.
    assert!(!check_elapsed_minutes(0, 0, 1440, 1440));
}

#[test]
fn checks_money_cents() {
    // $13.21 == 1321 / 100
    assert!(check_money_cents(false, 13, 21, &ratio(1321, 100)));
    // -$4.50 == -9 / 2
    assert!(check_money_cents(true, 4, 50, &-ratio(9, 2)));
    // 100 cents is not a valid cent field.
    assert!(!check_money_cents(false, 1, 100, &ratio(2, 1)));
    // A zero denominator in out is rejected.
    assert!(!check_money_cents(false, 13, 21, &ratio(1321, 0)));
}
