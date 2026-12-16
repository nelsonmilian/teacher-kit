//! Exact fractions of any size for the proved core, written in the part of Rust that the proof tools
//! read. A whole number is its digits in base 2^32, least digit first. Digits of zero at the high end
//! are allowed. A fraction is a sign and two whole numbers and is not reduced: two fractions are
//! equal when their difference is zero.
//!
//! The arithmetic on single digits is done in 64 bits, where it cannot overflow: a digit and a carry
//! are below 2^32, so a sum of three is below 2^34 and a product plus a carry is below 2^64.
use super::lesson::Number;
use super::Scalar;
use core::cmp::Ordering;
use core::ops::{Add, Mul, Neg, Sub};

/// The digit at `i`, which is zero past the end.
fn digit(a: &[u32], i: usize) -> u32 {
    if i < a.len() {
        a[i]
    } else {
        0
    }
}

fn longer(a: &[u32], b: &[u32]) -> usize {
    if a.len() < b.len() {
        b.len()
    } else {
        a.len()
    }
}

/// a + b
pub(super) fn sum(a: &[u32], b: &[u32]) -> Vec<u32> {
    let n = longer(a, b);
    let mut out: Vec<u32> = Vec::new();
    let mut carry: u32 = 0;
    let mut i: usize = 0;
    while i < n {
        let t = digit(a, i) as u64 + digit(b, i) as u64 + carry as u64;
        out.push((t % 4294967296) as u32);
        carry = (t / 4294967296) as u32;
        i += 1;
    }
    out.push(carry);
    out
}

/// The digits of a − b and `false` when a ≥ b. Otherwise `true`, and the digits mean nothing.
pub(super) fn difference(a: &[u32], b: &[u32]) -> (Vec<u32>, bool) {
    let n = longer(a, b);
    let mut out: Vec<u32> = Vec::new();
    let mut borrow = false;
    let mut i: usize = 0;
    while i < n {
        let have = digit(a, i) as u64;
        let take = digit(b, i) as u64 + if borrow { 1 } else { 0 };
        if have < take {
            out.push((have + 4294967296 - take) as u32);
            borrow = true;
        } else {
            out.push((have - take) as u32);
            borrow = false;
        }
        i += 1;
    }
    (out, borrow)
}

/// a × d × 2^(32 × shift)
fn scaled(a: &[u32], d: u32, shift: usize) -> Vec<u32> {
    let mut out: Vec<u32> = Vec::new();
    let mut k: usize = 0;
    while k < shift {
        out.push(0);
        k += 1;
    }
    let mut carry: u32 = 0;
    let mut i: usize = 0;
    while i < a.len() {
        let t = a[i] as u64 * d as u64 + carry as u64;
        out.push((t % 4294967296) as u32);
        carry = (t / 4294967296) as u32;
        i += 1;
    }
    out.push(carry);
    out
}

/// a × b, one digit of b at a time.
pub(super) fn product(a: &[u32], b: &[u32]) -> Vec<u32> {
    let mut total: Vec<u32> = Vec::new();
    let mut j: usize = 0;
    while j < b.len() {
        let part = scaled(a, b[j], j);
        total = sum(&total, &part);
        j += 1;
    }
    total
}

pub(super) fn is_zero(a: &[u32]) -> bool {
    let mut i: usize = 0;
    while i < a.len() {
        if a[i] != 0 {
            return false;
        }
        i += 1;
    }
    true
}

/// The four digits of a 128-bit whole number.
pub(super) fn whole(n: u128) -> Vec<u32> {
    let mut out: Vec<u32> = Vec::new();
    out.push((n % 4294967296) as u32);
    out.push((n / 4294967296 % 4294967296) as u32);
    out.push((n / 4294967296 / 4294967296 % 4294967296) as u32);
    out.push((n / 4294967296 / 4294967296 / 4294967296) as u32);
    out
}

/// The sum of two whole numbers that each carry a sign.
fn signed_sum(a_negative: bool, a: &[u32], b_negative: bool, b: &[u32]) -> (bool, Vec<u32>) {
    if a_negative == b_negative {
        return (a_negative, sum(a, b));
    }
    let (ahead, behind) = difference(a, b);
    if behind {
        let (other, _) = difference(b, a);
        (b_negative, other)
    } else {
        (a_negative, ahead)
    }
}

/// `top / bottom`, negated when `negative`. The bottom of a fraction in use is never zero.
#[derive(Clone)]
pub struct Ratio {
    pub negative: bool,
    pub top: Vec<u32>,
    pub bottom: Vec<u32>,
}

/// The divisor was zero.
pub struct ZeroDivisor;

impl Add for Ratio {
    type Output = Ratio;
    fn add(self, other: Ratio) -> Ratio {
        let left = product(&self.top, &other.bottom);
        let right = product(&other.top, &self.bottom);
        let (negative, top) = signed_sum(self.negative, &left, other.negative, &right);
        Ratio { negative, top, bottom: product(&self.bottom, &other.bottom) }
    }
}

impl Neg for Ratio {
    type Output = Ratio;
    fn neg(self) -> Ratio {
        Ratio { negative: !self.negative, top: self.top, bottom: self.bottom }
    }
}

impl Sub for Ratio {
    type Output = Ratio;
    fn sub(self, other: Ratio) -> Ratio {
        self + (-other)
    }
}

impl Mul for Ratio {
    type Output = Ratio;
    fn mul(self, other: Ratio) -> Ratio {
        Ratio {
            negative: self.negative != other.negative,
            top: product(&self.top, &other.top),
            bottom: product(&self.bottom, &other.bottom),
        }
    }
}

impl PartialEq for Ratio {
    fn eq(&self, other: &Ratio) -> bool {
        is_zero(&(self.clone() - other.clone()).top)
    }
}

impl Scalar for Ratio {
    type Error = ZeroDivisor;

    fn cmp_zero(&self) -> Ordering {
        if is_zero(&self.top) {
            Ordering::Equal
        } else if self.negative {
            Ordering::Less
        } else {
            Ordering::Greater
        }
    }

    fn quotient(self, divisor: Ratio) -> Result<Ratio, ZeroDivisor> {
        if is_zero(&divisor.top) {
            return Err(ZeroDivisor);
        }
        Ok(Ratio {
            negative: self.negative != divisor.negative,
            top: product(&self.top, &divisor.bottom),
            bottom: product(&self.bottom, &divisor.top),
        })
    }
}

impl Number for Ratio {
    fn natural(n: u128) -> Ratio {
        let mut one: Vec<u32> = Vec::new();
        one.push(1);
        Ratio { negative: false, top: whole(n), bottom: one }
    }
}

/// A nonnegative fraction `num / den` from 128-bit parts. The caller guarantees `den != 0`.
pub(super) fn from_u128_pair(num: u128, den: u128) -> Ratio {
    Ratio { negative: false, top: whole(num), bottom: whole(den) }
}

/// True when both fractions have nonzero denominators and equal values.
pub fn check_same(a: &Ratio, b: &Ratio) -> bool {
    if is_zero(&a.bottom) || is_zero(&b.bottom) {
        return false;
    }
    *a == *b
}

/// True when all three fractions have nonzero denominators and `a + b = out`.
pub fn check_sum(a: &Ratio, b: &Ratio, out: &Ratio) -> bool {
    if is_zero(&a.bottom) || is_zero(&b.bottom) || is_zero(&out.bottom) {
        return false;
    }
    (a.clone() + b.clone()) == *out
}

/// True when all three fractions have nonzero denominators and `a - b = out`.
pub fn check_difference(a: &Ratio, b: &Ratio, out: &Ratio) -> bool {
    if is_zero(&a.bottom) || is_zero(&b.bottom) || is_zero(&out.bottom) {
        return false;
    }
    (a.clone() - b.clone()) == *out
}

/// True when all three fractions have nonzero denominators and `a * b = out`.
pub fn check_product(a: &Ratio, b: &Ratio, out: &Ratio) -> bool {
    if is_zero(&a.bottom) || is_zero(&b.bottom) || is_zero(&out.bottom) {
        return false;
    }
    (a.clone() * b.clone()) == *out
}

/// True when all three fractions have nonzero denominators, `b` is nonzero, and `out * b = a`.
pub fn check_quotient(a: &Ratio, b: &Ratio, out: &Ratio) -> bool {
    if is_zero(&a.bottom) || is_zero(&b.bottom) || is_zero(&out.bottom) || is_zero(&b.top) {
        return false;
    }
    (out.clone() * b.clone()) == *a
}

/// True when `b` has a nonzero denominator and zero numerator, so dividing by `b` is undefined.
pub fn check_zero_divisor(b: &Ratio) -> bool {
    !is_zero(&b.bottom) && is_zero(&b.top)
}

#[cfg(test)]
mod tests;
