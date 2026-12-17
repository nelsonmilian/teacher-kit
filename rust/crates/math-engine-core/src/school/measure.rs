//! Checkers for unit conversion, dimensional analysis, clock readings, elapsed
//! time, and money amounts, written in the part of Rust that the proof tools read.
use super::fraction::{from_u128_pair, is_zero, Ratio};
use super::Scalar;
use core::cmp::Ordering;

/// The seven base-kind powers of a unit, mirroring `math_engine_core::unit::Dim`.
#[derive(Clone, Copy, Eq, PartialEq)]
pub struct DimVec {
    pub length: i32,
    pub time: i32,
    pub mass: i32,
    pub degrees: i32,
    pub radians: i32,
    pub currency: i32,
    pub grid: i32,
}

/// The dimensional relation between two inputs and one output.
#[derive(Clone, Copy, Eq, PartialEq)]
pub enum DimOp {
    Same,
    Mul,
    Div,
}

/// True when all four fractions have nonzero denominators, both conversion
/// factors are positive, and `out * to_factor = value * from_factor`.
pub fn check_unit_convert(
    value: &Ratio,
    from_factor: &Ratio,
    to_factor: &Ratio,
    out: &Ratio,
) -> bool {
    if is_zero(&value.bottom)
        || is_zero(&from_factor.bottom)
        || is_zero(&to_factor.bottom)
        || is_zero(&out.bottom)
    {
        return false;
    }
    if !matches!(from_factor.cmp_zero(), Ordering::Greater)
        || !matches!(to_factor.cmp_zero(), Ordering::Greater)
    {
        return false;
    }
    (out.clone() * to_factor.clone()) == (value.clone() * from_factor.clone())
}

fn check_add_i32(a: i32, b: i32, out: i32) -> bool {
    match a.checked_add(b) {
        Some(v) => v == out,
        None => false,
    }
}

fn check_sub_i32(a: i32, b: i32, out: i32) -> bool {
    match a.checked_sub(b) {
        Some(v) => v == out,
        None => false,
    }
}

/// True when the dimension vector `out` follows from `a` and `b` under `op`.
/// Checked integer arithmetic rejects overflow.
pub fn check_dim_op(a: DimVec, b: DimVec, op: DimOp, out: DimVec) -> bool {
    match op {
        DimOp::Same => {
            a.length == b.length
                && a.time == b.time
                && a.mass == b.mass
                && a.degrees == b.degrees
                && a.radians == b.radians
                && a.currency == b.currency
                && a.grid == b.grid
                && out.length == a.length
                && out.time == a.time
                && out.mass == a.mass
                && out.degrees == a.degrees
                && out.radians == a.radians
                && out.currency == a.currency
                && out.grid == a.grid
        }
        DimOp::Mul => {
            check_add_i32(a.length, b.length, out.length)
                && check_add_i32(a.time, b.time, out.time)
                && check_add_i32(a.mass, b.mass, out.mass)
                && check_add_i32(a.degrees, b.degrees, out.degrees)
                && check_add_i32(a.radians, b.radians, out.radians)
                && check_add_i32(a.currency, b.currency, out.currency)
                && check_add_i32(a.grid, b.grid, out.grid)
        }
        DimOp::Div => {
            check_sub_i32(a.length, b.length, out.length)
                && check_sub_i32(a.time, b.time, out.time)
                && check_sub_i32(a.mass, b.mass, out.mass)
                && check_sub_i32(a.degrees, b.degrees, out.degrees)
                && check_sub_i32(a.radians, b.radians, out.radians)
                && check_sub_i32(a.currency, b.currency, out.currency)
                && check_sub_i32(a.grid, b.grid, out.grid)
        }
    }
}

/// True when `hour:minute` is a valid reading on the selected face and its
/// whole-minute count equals `total_minutes`.
pub fn check_clock_hm(hour: u32, minute: u32, is_24h: bool, total_minutes: u32) -> bool {
    if minute >= 60 {
        return false;
    }
    if is_24h {
        if hour >= 24 {
            return false;
        }
    } else {
        if hour >= 12 {
            return false;
        }
    }
    let Some(hm) = hour.checked_mul(60) else {
        return false;
    };
    let Some(tot) = hm.checked_add(minute) else {
        return false;
    };
    tot == total_minutes
}

/// True when `elapsed` is the forward duration from `start` to `end` on a
/// clock of `cycle` minutes.
pub fn check_elapsed_minutes(start: u32, end: u32, cycle: u32, elapsed: u32) -> bool {
    if cycle == 0 || start >= cycle || end >= cycle || elapsed >= cycle {
        return false;
    }
    if end >= start {
        end - start == elapsed
    } else {
        let Some(wrap) = (cycle - start).checked_add(end) else {
            return false;
        };
        wrap == elapsed
    }
}

/// True when `cents < 100`, `out` has a nonzero denominator, and `out` equals
/// `±(dollars + cents / 100)`.
pub fn check_money_cents(negative: bool, dollars: u128, cents: u8, out: &Ratio) -> bool {
    if cents >= 100 || is_zero(&out.bottom) {
        return false;
    }
    let Some(dc) = dollars.checked_mul(100) else {
        return false;
    };
    let Some(total_cents) = dc.checked_add(cents as u128) else {
        return false;
    };
    let mag = from_u128_pair(total_cents, 100);
    let expected = if negative { -mag } else { mag };
    expected == *out
}

#[cfg(test)]
mod tests;
