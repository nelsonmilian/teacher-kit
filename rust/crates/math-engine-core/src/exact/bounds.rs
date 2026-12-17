//! Outward-rounded intervals. Positive atoms and their powers use a shared
//! fixed-point scale. Only the final signed sums use rational endpoints.
use super::*;
use crate::approx::{pi_bounds, PLACES};
use num_integer::Integer;
use num_traits::Zero;

type Pair = (BigInt, BigInt);
type Range = (Rational, Rational);

fn scaled(r: &Rational, s: &BigInt, up: bool) -> BigInt {
    let n = r.numer() * s;
    if up {
        n.div_ceil(r.denom())
    } else {
        n.div_floor(r.denom())
    }
}

// Sum 1/j! until j! >= scale. The tail after j >= 2 is less than 1/j!.
fn e(s: &BigInt) -> Pair {
    let (mut fact, mut num) = (BigInt::one(), BigInt::one());
    let mut j = 0u32;
    while &fact < s {
        j += 1;
        fact *= j;
        num = num * j + 1;
    }
    let lo = (num * s) / fact;
    (lo.clone(), lo + 2)
}

// For 1 <= a/b <= 2 use z = (a-b)/(a+b) <= 1/3. The tail of
// ln(a/b) = 2(z + z³/3 + ...) after m terms is < 3/9^m.
fn ln_unit(a: &BigInt, b: &BigInt, s: &BigInt) -> Pair {
    if a == b {
        return (BigInt::zero(), BigInt::zero());
    }
    let (num, den) = (a - b, a + b);
    let (num2, den2) = (&num * &num, &den * &den);
    let z = s * num;
    let (mut p, mut q) = (z.div_floor(&den), z.div_ceil(&den));
    let (mut lo, mut hi) = (BigInt::zero(), BigInt::zero());
    // 9^m > 2^(3m) and s < 2^bits(s).
    for i in 0..(s.bits() / 3 + 2) {
        let d = BigInt::from(2 * i + 1);
        lo += p.div_floor(&d);
        hi += q.div_ceil(&d);
        p = (p * &num2).div_floor(&den2);
        q = (q * &num2).div_ceil(&den2);
    }
    (lo * 2, hi * 2 + 1)
}

fn atom_bounds(atom: &Atom, k: u32, s: &BigInt) -> Option<Pair> {
    Some(match *atom {
        Atom::Prime(n) => (s * n, s * n),
        Atom::Pi => {
            let (a, b) = pi_bounds(k);
            (scaled(&a, s, false), scaled(&b, s, true))
        }
        Atom::E => e(s),
        Atom::Ln(n) => {
            let j = n.ilog2();
            let (x, y) = ln_unit(&2.into(), &1.into(), s);
            let (a, b) = ln_unit(&n.into(), &(1u64 << j).into(), s);
            (a + x * j, b + y * j)
        }
        Atom::LnPi => {
            let (x, y) = ln_unit(&2.into(), &1.into(), s);
            let (a, b) = atom_bounds(&Atom::Pi, k, s)?;
            (x + ln_unit(&a, &(s * 2), s).0, y + ln_unit(&b, &(s * 2), s).1)
        }
        Atom::Logarithm(ref arg) => {
            // Scale each rational endpoint into [1, 2]. Monotonicity of
            // ln preserves the outward rounding. The exact argument is > 1.
            let endpoint=|r:&Rational|{
                if r<=&Rational::one(){return (BigInt::zero(),BigInt::zero())}
                let mut j=r.numer().bits()-r.denom().bits();
                if (r.denom()<<j)>*r.numer(){j-=1}
                let (a,b)=ln_unit(r.numer(),&(r.denom()<<j),s);
                let (x,y)=ln_unit(&2.into(),&1.into(),s);
                (a+x*j,b+y*j)
            };
            let (lo,hi)=arg.bounds(k)?;
            (endpoint(&lo).0,endpoint(&hi).1)
        }
        Atom::Radicand(ref rad) => {
            let (lo, hi) = rad.bounds(k)?;
            (scaled(&lo, s, false).max(BigInt::zero()), scaled(&hi, s, true).max(BigInt::zero()))
        }
    })
}

fn mul((a, b): &Pair, (c, d): &Pair, s: &BigInt) -> Pair {
    ((a * c).div_floor(s), (b * d).div_ceil(s))
}

fn power((mut a, mut b): Pair, p: &Rational, s: &BigInt) -> Option<Pair> {
    let index = p.denom().to_u32()?;
    if index > 1 {
        // Avoid constructing a huge power of the scale at high root
        // indices. Round outward before and after using a coarser scale.
        let mut scale = s.clone();
        while scale.bits() * u64::from(index) + 64 > MAX_BITS {
            scale /= 10;
        }
        let step = s / &scale;
        let t = scale.pow(index - 1);
        a = (a.div_floor(&step) * &t).nth_root(index) * &step;
        b = ((b.div_ceil(&step) * t).nth_root(index) + 1) * step;
    }
    if p.is_negative() {
        if a.is_zero() {
            return None;
        }
        let s2 = s * s;
        (a, b) = (s2.div_floor(&b), s2.div_ceil(&a));
    }
    let mut n = p.numer().abs().to_u32()?;
    let mut out = (s.clone(), s.clone());
    let mut base = (a, b);
    while n > 0 {
        if n & 1 != 0 {
            out = mul(&out, &base, s);
        }
        n >>= 1;
        if n > 0 {
            base = mul(&base, &base, s);
        }
        if out.1.bits() > MAX_BITS {
            return None;
        }
    }
    Some(out)
}

fn sum(terms: &Sum, k: u32, s: &BigInt, cache: &mut BTreeMap<Atom, Pair>) -> Option<Range> {
    let (mut lo, mut hi) = (Rational::zero(), Rational::zero());
    for (p, c) in terms {
        if p.imag {
            return None;
        }
        let mut prod = (s.clone(), s.clone());
        for (a, exp) in &p.powers {
            let base = match cache.entry(a.clone()) {
                std::collections::btree_map::Entry::Occupied(v) => v.into_mut(),
                std::collections::btree_map::Entry::Vacant(v) => v.insert(atom_bounds(a, k, s)?),
            };
            prod = mul(&prod, &power(base.clone(), exp, s)?, s);
            if prod.1.bits() > MAX_BITS {
                return None;
            }
        }
        if c.is_negative() {
            prod = (prod.1, prod.0);
        }
        lo = lo + c.clone() * Rational::new(prod.0, s.clone()).ok()?;
        hi = hi + c.clone() * Rational::new(prod.1, s.clone()).ok()?;
        if lo.bits().max(hi.bits()) > MAX_BITS {
            return None;
        }
    }
    Some((lo, hi))
}

/// ln of every number from lo to hi, both above zero, between two rationals and rounded outward.
pub(crate) fn ln_range(lo: &Rational, hi: &Rational, places: u32) -> Option<Range> {
    if lo.is_negative() || lo.is_zero() || lo > hi {
        return None;
    }
    let k = places.min(200) + 8;
    let s = BigInt::from(10u8).pow(k);
    // ln r for r at least 1: r is 2^j times a number from 1 to 2.
    let above = |r: &Rational| -> Pair {
        let mut j = r.numer().bits() - r.denom().bits();
        if (r.denom() << j) > *r.numer() {
            j -= 1
        }
        let (a, b) = ln_unit(r.numer(), &(r.denom() << j), &s);
        let (x, y) = ln_unit(&2.into(), &1.into(), &s);
        (a + x * j, b + y * j)
    };
    let ln = |r: &Rational| -> Option<Pair> {
        if r >= &Rational::one() {
            return Some(above(r));
        }
        let (a, b) = above(&Rational::one().checked_div(r).ok()?);
        Some((-b, -a))
    };
    let (a, _) = ln(lo)?;
    let (_, b) = ln(hi)?;
    Some((Rational::new(a, s.clone()).ok()?, Rational::new(b, s).ok()?))
}

impl Exact {
    pub fn bounds(&self, places: u32) -> Option<Range> {
        let k = places.min(200) + 8;
        let s = BigInt::from(10u8).pow(k);
        let mut cache = BTreeMap::new();
        let (a, b) = sum(&self.num, k, &s, &mut cache)?;
        if is_unit(&self.den) {
            return Some((a, b));
        }
        let (c, d) = sum(&self.den, k, &s, &mut cache)?;
        if c.is_zero() || d.is_zero() || c.is_negative() != d.is_negative() {
            return None;
        }
        let endpoints = [
            a.checked_div(&c).ok()?,
            a.checked_div(&d).ok()?,
            b.checked_div(&c).ok()?,
            b.checked_div(&d).ok()?,
        ];
        Some((endpoints.iter().min()?.clone(), endpoints.iter().max()?.clone()))
    }

    pub(super) fn require_nonzero(&self) -> Result<()> {
        if self.is_zero() {
            return Err(MathError::DivisionByZero);
        }
        // Every atom is strictly positive and coefficients are nonzero.
        if self.num.len() == 1 {
            return Ok(());
        }
        for part in [false, true] {
            let portion = Self::sum(self.part(part).num);
            if portion.is_zero() {
                continue;
            }
            if uniform_sign(&portion.num).is_some() {
                return Ok(());
            }
            for places in PLACES {
                if let Some((lo, hi)) = portion.bounds(places) {
                    if hi.is_negative() || lo > Rational::zero() {
                        return Ok(());
                    }
                }
            }
        }
        Err(domain("cannot certify a nonzero divisor at 200 decimal places"))
    }
}
