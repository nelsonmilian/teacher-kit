//! A bounded extension of the small number types. Each term is a rational times a
//! product of positive factors, optionally times i. Prime exponents are reduced
//! modulo 1, so e.g. ∛4 · ∛2 is 2. Equal products combine before any rounding.
//! We use identities in one direction only. Distinct formal expressions in e, π
//! and logarithms are *not* assumed to have distinct numerical values.

pub(crate) mod bounds;
mod display;
mod read;
pub(crate) use read::matches;

impl Exact {
    pub fn matches_value(value: &Value, stated: &str) -> bool {
        read::matches(value, stated)
    }
    pub fn matches_student(value: &Value, stated: &str) -> bool {
        read::matches_student(value, stated)
    }
    pub fn parse_written(stated: &str) -> Option<Self> {
        read::parse_exact(stated)
    }
}

use std::collections::BTreeMap;

use num_bigint::BigInt;
use num_integer::Integer;
use num_traits::{One, Signed, ToPrimitive};
use serde::{Deserialize, Serialize};

use crate::{prime_factors, Complex, MathError, PiExpr, Poly, RadicalSum, Rational, Value, MAX_BITS};

type Result<T> = std::result::Result<T, MathError>;
const MAX_TERMS: usize = 128;
const MAX_FACTORS: usize = 32;
const MAX_POWER: u32 = 256;

#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
enum Atom {
    E,
    Pi,
    Prime(#[serde(with = "digits")] u64),
    Ln(#[serde(with = "digits")] u64),
    // A strictly positive sum raised to a fractional power.
    Radicand(Box<Exact>),
    LnPi,
    // Keep this atom positive by taking a reciprocal when 0 < x < 1.
    Logarithm(Box<Exact>),
}

#[derive(Clone, Debug, Default, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
struct Product {
    imag: bool,
    powers: Vec<(Atom, Rational)>,
}

// Sorted pairs, not a map with non-string keys: the WASM contract is JSON.
type Sum = Vec<(Product, Rational)>;

#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub struct Exact {
    num: Sum,
    // Always real and certified nonzero before cancellation.
    den: Sum,
}

// JavaScript numbers cannot transport all u64 factors without losing digits.
mod digits {
    use serde::{Deserialize, Deserializer, Serializer};

    pub fn serialize<S: Serializer>(n: &u64, s: S) -> Result<S::Ok, S::Error> {
        s.serialize_str(&n.to_string())
    }

    pub fn deserialize<'de, D: Deserializer<'de>>(d: D) -> Result<u64, D::Error> {
        String::deserialize(d)?.parse().map_err(serde::de::Error::custom)
    }
}

fn too_large() -> MathError {
    MathError::Overflow("exact expression exceeds the limit for a school calculation".into())
}

fn domain(s: &str) -> MathError {
    MathError::DomainError(s.into())
}

fn integer(n: u64) -> Rational {
    Rational::new(BigInt::from(n), BigInt::one()).expect("unit denominator")
}

fn scalar(c: Rational) -> Sum {
    if c.is_zero() {
        vec![]
    } else {
        vec![(Product::default(), c)]
    }
}

fn unit() -> Sum {
    scalar(Rational::one())
}

fn is_unit(s: &Sum) -> bool {
    matches!(s.as_slice(), [(p, c)] if !p.imag && p.powers.is_empty() && c.is_one())
}

fn factor(n: &BigInt) -> Result<Vec<u64>> {
    if n.is_one() {
        return Ok(vec![]);
    }
    if let Some(small) = n.to_u64() {
        return prime_factors(small);
    }
    // Decimal notation can supply many factors of 2 and 5 even when the
    // significant digits fit in a word. Keep general factorization bounded.
    if !n.is_positive() || n.bits() > 2048 {
        return Err(too_large());
    }
    let mut rest = n.clone();
    let mut factors = Vec::new();
    for prime in [2_u64, 3, 5, 7, 11, 13] {
        let p = BigInt::from(prime);
        while rest.is_multiple_of(&p) {
            factors.push(prime);
            rest /= &p;
        }
    }
    if !rest.is_one() {
        let small = rest.to_u64().ok_or_else(|| {
            MathError::Overflow("remaining factor is larger than a 64-bit integer".into())
        })?;
        factors.extend(prime_factors(small)?);
    }
    Ok(factors)
}

fn accumulate(terms: &mut BTreeMap<Product, Rational>, key: Product, c: Rational) -> Result<()> {
    if c.is_zero() {
        return Ok(());
    }
    let c = match terms.remove(&key) {
        Some(old) => old + c,
        None => c,
    };
    if c.bits() > MAX_BITS || key.powers.len() > MAX_FACTORS {
        return Err(too_large());
    }
    if !c.is_zero() {
        terms.insert(key, c);
    }
    if terms.len() > MAX_TERMS {
        return Err(too_large());
    }
    Ok(())
}

// Pull all whole powers of primes into the rational coefficient. Floor works
// for reciprocals too: 2^(-1/3) = 2^(2/3)/2.
fn product(
    imag: bool,
    powers: impl IntoIterator<Item = (Atom, Rational)>,
    c: &mut Rational,
) -> Result<Product> {
    let mut collected = BTreeMap::<Atom, Rational>::new();
    for (atom, power) in powers {
        let prev = collected.remove(&atom).unwrap_or_else(Rational::zero);
        collected.insert(atom, prev + power);
    }
    let mut key = Product { imag, powers: vec![] };
    for (atom, mut power) in collected {
        if power.abs() > integer(MAX_POWER as u64) || power.denom() > &BigInt::from(120) {
            return Err(too_large());
        }
        if let Atom::Prime(n) = atom {
            let whole = power.floor().to_i32().ok_or_else(too_large)?;
            if whole != 0 {
                *c = c.clone() * integer(n).pow_i32(whole)?;
                if c.bits() > MAX_BITS {
                    return Err(too_large());
                }
                power = power - Rational::from_i64(whole as i64);
            }
        }
        if !power.is_zero() {
            key.powers.push((atom, power));
        }
    }
    if key.powers.len() > MAX_FACTORS {
        return Err(too_large());
    }
    Ok(key)
}

fn add(a: Sum, b: Sum) -> Result<Sum> {
    let mut result = BTreeMap::from_iter(a);
    for (key, c) in b {
        accumulate(&mut result, key, c)?;
    }
    Ok(result.into_iter().collect())
}

fn mul(a: &Sum, b: &Sum) -> Result<Sum> {
    if is_unit(a) {
        return Ok(b.clone());
    }
    if is_unit(b) {
        return Ok(a.clone());
    }
    if a.len() * b.len() > 4096 {
        return Err(too_large());
    }
    let mut result = BTreeMap::new();
    for (p, c) in a {
        for (q, d) in b {
            let mut coeff = c.clone() * d.clone();
            if p.imag && q.imag {
                coeff = -coeff;
            }
            let mut key = product(p.imag != q.imag, p.powers.iter().chain(&q.powers).cloned(), &mut coeff)?;
            // Each exponent started between zero and one. When their sum
            // reaches one, expand a single copy of the radicand. Only
            // smaller trees are visited recursively.
            let mut expanded = None;
            for (atom, power) in &mut key.powers {
                if let Atom::Radicand(rad) = atom {
                    if *power >= Rational::one() {
                        *power = power.clone() - Rational::one();
                        expanded = Some(match expanded {
                            Some(s) => mul(&s, &rad.num)?,
                            None => rad.num.clone(),
                        });
                    }
                }
            }
            if let Some(s) = expanded {
                key.powers.retain(|(_, k)| !k.is_zero());
                for (k, v) in mul(&s, &vec![(key, coeff)])? {
                    accumulate(&mut result, k, v)?;
                }
            } else {
                accumulate(&mut result, key, coeff)?;
            }
        }
    }
    Ok(result.into_iter().collect())
}

fn uniform_sign(s: &Sum) -> Option<bool> {
    let neg = s.first()?.1.is_negative();
    s.iter().all(|(_, c)| c.is_negative() == neg).then_some(neg)
}

fn conjugate(s: &Sum) -> Sum {
    s.iter().map(|(p, c)| (p.clone(), if p.imag { -c.clone() } else { c.clone() })).collect()
}

/// Two sums that are each a polynomial in one and the same atom, π² − 1 and π + 1: that atom, and the numbers of each
/// from the constant up. None where a term has i, another atom, or a power of it that is not whole, from 1 to 64.
fn in_one_atom(a: &Sum, b: &Sum) -> Option<(Atom, Poly, Poly)> {
    let mut atom: Option<Atom> = None;
    let mut read = |s: &Sum| -> Option<Poly> {
        let mut coeffs = vec![];
        for (p, c) in s {
            let k = match p.powers.as_slice() {
                [] if !p.imag => 0,
                [(x, k)] if !p.imag && k.is_integer() && atom.as_ref().is_none_or(|y| y == x) => {
                    atom = Some(x.clone());
                    k.numer().to_usize().filter(|k| (1..=64).contains(k))?
                }
                _ => return None,
            };
            if coeffs.len() <= k {
                coeffs.resize(k + 1, Rational::zero());
            }
            coeffs[k] = c.clone();
        }
        Some(Poly::new('x', coeffs))
    };
    let (top, bottom) = (read(a)?, read(b)?);
    Some((atom?, top, bottom))
}

/// The common factor of two sums in one atom, where they have one that is more than a number.
fn common_factor(a: &Sum, b: &Sum) -> Option<(Atom, Poly, Poly)> {
    let (atom, top, bottom) = in_one_atom(a, b)?;
    let g = top.gcd(&bottom).ok()?;
    if g.degree().unwrap_or(0) == 0 {
        return None;
    }
    Some((atom, top.div_rem(&g).ok()?.0, bottom.div_rem(&g).ok()?.0))
}

/// A polynomial in an atom as a sum of its powers.
fn powers_of(atom: &Atom, p: &Poly) -> Sum {
    let mut out: Sum = p
        .coeffs
        .iter()
        .enumerate()
        .filter(|(_, c)| !c.is_zero())
        .map(|(k, c)| {
            let powers = if k == 0 { vec![] } else { vec![(atom.clone(), integer(k as u64))] };
            (Product { imag: false, powers }, c.clone())
        })
        .collect();
    out.sort();
    out
}

impl Exact {
    fn sum(num: Sum) -> Self {
        Self { num, den: unit() }
    }

    pub fn rational(c: Rational) -> Self {
        Self::sum(scalar(c))
    }

    fn atom(a: Atom) -> Self {
        Self::sum(vec![(Product { imag: false, powers: vec![(a, Rational::one())] }, Rational::one())])
    }

    pub fn e() -> Self {
        Self::atom(Atom::E)
    }

    pub fn from_value(value: &Value) -> Result<Self> {
        match value {
            Value::Exact(n) => Ok(n.clone()),
            Value::Rational(c) => Ok(Self::rational(c.clone())),
            Value::Pi(p) => Self::rational(p.rational.clone()).add(&Self::atom(Atom::Pi).scale(&p.pi_coeff)?),
            Value::Complex(c) => Self::complex(&Self::rational(c.re.clone()), &Self::rational(c.im.clone())),
            Value::Radical(rad) => {
                let mut terms = BTreeMap::new();
                for (&n, c) in &rad.terms {
                    let mut powers = vec![];
                    if n > 1 {
                        for prime in prime_factors(n)? {
                            powers.push((Atom::Prime(prime), Rational::from_ratio(1, 2)?));
                        }
                        powers.sort();
                    }
                    accumulate(&mut terms, Product { imag: false, powers }, c.clone())?;
                }
                Ok(Self::sum(terms.into_iter().collect()))
            }
            _ => Err(MathError::TypeError(format!("expected an exact number, got {}", value.type_name()))),
        }
    }

    pub fn size_bits(&self) -> u64 {
        self.num
            .iter()
            .chain(&self.den)
            .map(|(p, c)| {
                c.bits()
                    + 32
                    + p.powers
                        .iter()
                        .map(|(a, k)| {
                            k.bits()
                                + match a {
                                    Atom::Radicand(x) | Atom::Logarithm(x) => x.size_bits(),
                                    Atom::Prime(n) => {
                                        (64 - n.leading_zeros() as u64) * k.numer().to_u64().unwrap_or(1) + 64
                                    }
                                    _ => 64,
                                }
                        })
                        .sum::<u64>()
            })
            .sum()
    }

    pub fn is_real(&self) -> bool {
        self.num.iter().all(|(p, _)| !p.imag)
    }
    pub fn is_zero(&self) -> bool {
        self.num.is_empty()
    }

    // These projections keep the representation of algebraic coefficients
    // private, including the certificate for each denominator.
    pub(crate) fn denominator(&self) -> Self {
        Self::sum(self.den.clone())
    }

    pub(crate) fn summands(&self) -> impl Iterator<Item = Self> + '_ {
        self.num.iter().cloned().map(|term| Self {num:vec![term],den:self.den.clone()})
    }

    pub(crate) fn scales(&self) -> impl Iterator<Item=&Rational> {
        self.num.iter().map(|(_, q)| q)
    }

    /// How many terms this number has when written out, where nothing divides it.
    pub(crate) fn written_size(&self) -> Option<usize> {
        is_unit(&self.den).then_some(self.num.len())
    }

    /// The whole number every term has in front, as 2 in 2√3π + 4, where every term has a whole number in front.
    pub(crate) fn integer_content(&self) -> Option<BigInt> {
        if !is_unit(&self.den) {
            return None;
        }
        let mut gcd = BigInt::from(0);
        for (_, q) in &self.num {
            if !q.is_integer() {
                return None;
            }
            gcd = gcd.gcd(q.numer());
        }
        Some(gcd)
    }

    /// Whether this number is one root with nothing whole outside or under it: √3 and ∛(2π), and not 2√3 or √(3π²).
    pub(crate) fn bare_root(&self, index: u32) -> bool {
        let [(p, c)] = self.num.as_slice() else {
            return false;
        };
        if !is_unit(&self.den) || !c.is_one() || p.imag {
            return false;
        }
        let one = Rational::one();
        if p.powers.iter().any(|(_, k)| k.abs() >= one) {
            return false;
        }
        p.powers.iter().fold(BigInt::one(), |all, (_, k)| all.lcm(k.denom())) == BigInt::from(index)
    }

    /// Whether a fraction of these two numbers is written out: whole numbers that share nothing in front, no whole π
    /// in every term above and below, and no root below.
    pub(crate) fn fraction_written_out(&self, bottom: &Exact) -> bool {
        if !is_unit(&self.den) || !is_unit(&bottom.den) {
            return false;
        }
        let mut shared = BigInt::from(0);
        let mut least: Option<Rational> = None;
        for (p, c) in self.num.iter().chain(&bottom.num) {
            if !c.is_integer() {
                return false;
            }
            shared = shared.gcd(c.numer());
            let pi = p.powers.iter().find(|(atom, _)| *atom == Atom::Pi).map_or_else(Rational::zero, |(_, k)| k.clone());
            if least.as_ref().is_none_or(|l| pi < *l) {
                least = Some(pi);
            }
        }
        let rooted = bottom.num.iter().any(|(p, _)| p.powers.iter().any(|(atom, _)| *atom != Atom::Pi));
        shared.is_one() && least.is_some_and(|l| l < Rational::one()) && !rooted
    }

    /// Whether a root of a number is in this number: √2 and 2 + ∛(3π) have one, and 2, π and ln 2 have none.
    pub(crate) fn has_root(&self) -> bool {
        self.num.iter().chain(&self.den).any(|(p, _)| p.powers.iter().any(|(atom, _)| matches!(atom, Atom::Prime(_) | Atom::Radicand(_))))
    }

    /// Whether this number has no function in it: made of whole numbers, their roots and π, with no e and no log.
    pub(crate) fn plain(&self) -> bool {
        self.num.iter().chain(&self.den).all(|(p, _)| {
            !p.imag && p.powers.iter().all(|(atom, _)| matches!(atom, Atom::Pi | Atom::Prime(_) | Atom::Radicand(_)))
        })
    }

    /// The logs of primes this number is made of, with what each is multiplied by, where it is nothing else: ln 18
    /// is ln 2 + 2 ln 3.
    fn log_parts(&self) -> Option<Vec<(u64, Rational)>> {
        if !is_unit(&self.den) || self.num.is_empty() {
            return None;
        }
        self.num
            .iter()
            .map(|(p, c)| match p.powers.as_slice() {
                [(Atom::Ln(q), k)] if k.is_one() && !p.imag => Some((*q, c.clone())),
                _ => None,
            })
            .collect()
    }

    /// Whether terms that are each logs of plain numbers are left apart where they go together as one short log:
    /// ln 2 + 2 ln 3 is ln 18, and (25/32) ln 5 − (23/16) ln 2 stays as it is, the one log being of a long number.
    pub(crate) fn logs_apart(terms: &[Exact]) -> bool {
        let logs: Vec<Vec<(u64, Rational)>> = terms.iter().filter_map(Exact::log_parts).collect();
        if logs.len() < 2 {
            return false;
        }
        let mut total: BTreeMap<u64, Rational> = BTreeMap::new();
        for (q, c) in logs.into_iter().flatten() {
            let sum = total.remove(&q).unwrap_or_else(Rational::zero) + c;
            if !sum.is_zero() {
                total.insert(q, sum);
            }
        }
        if total.is_empty() {
            return true;
        }
        // What every power shares, so that the one log is that times the log of a number with whole powers.
        let (mut top, mut bottom) = (BigInt::from(0), BigInt::one());
        for c in total.values() {
            bottom = bottom.lcm(c.denom());
        }
        for c in total.values() {
            top = top.gcd(&(c.numer() * (&bottom / c.denom())));
        }
        let (mut above, mut below) = (BigInt::one(), BigInt::one());
        let most = BigInt::from(1000);
        for (q, c) in &total {
            let Some(k) = (c.numer() * &bottom / c.denom() / &top).to_i32() else {
                return false;
            };
            let side = if k > 0 { &mut above } else { &mut below };
            for _ in 0..k.unsigned_abs() {
                *side *= BigInt::from(*q);
                if *side > most {
                    return false;
                }
            }
        }
        true
    }

    /// Whether every term of this number has π to a whole power, as 2π + π√3 has.
    pub(crate) fn pi_in_every_term(&self) -> bool {
        is_unit(&self.den)
            && !self.num.is_empty()
            && self.num.iter().all(|(p, _)| p.powers.iter().any(|(atom, k)| *atom == Atom::Pi && *k >= Rational::one()))
    }

    /// The fraction and the whole power of π that this number is made of, where it is made of only those: 3/(4π) is
    /// 3/4 and π to the −1.
    pub(crate) fn fraction_and_pi(&self) -> Option<(Rational, i64)> {
        let ([(above, c)], [(below, d)]) = (self.num.as_slice(), self.den.as_slice()) else {
            return None;
        };
        if above.imag || below.imag || d.is_zero() {
            return None;
        }
        let mut power = Rational::zero();
        for (powers, up) in [(&above.powers, true), (&below.powers, false)] {
            for (atom, k) in powers {
                if *atom != Atom::Pi {
                    return None;
                }
                power = if up { power + k.clone() } else { power - k.clone() };
            }
        }
        let whole = power.is_integer().then(|| power.numer().to_i64()).flatten()?;
        Some(((c.clone() / d.clone()).ok()?, whole))
    }

    pub fn as_scalar(&self) -> Option<Rational> {
        if self.is_zero(){return Some(Rational::zero())}
        match self.num.as_slice(){
            [(key,q)] if !key.imag && key.powers.is_empty() && is_unit(&self.den) => Some(q.clone()),
            _=>None
        }
    }

    /// Preserve the existing JSON tags, angle handling, and small-number fast
    /// paths whenever cancellation brings a value back into a simpler type.
    pub fn into_value(self) -> Value {
        if is_unit(&self.den) {
            if self.num.is_empty() {
                return Value::Rational(Rational::zero());
            }
            if self.num.iter().all(|(p, _)| p.powers.is_empty()) {
                let mut c = Complex::new(Rational::zero(), Rational::zero());
                for (p, v) in self.num {
                    if p.imag {
                        c.im = v;
                    } else {
                        c.re = v;
                    }
                }
                return if c.is_real() { Value::Rational(c.re) } else { Value::Complex(c) };
            }
            if self.is_real() {
                let mut pi = PiExpr::from_rational(Rational::zero());
                let mut rad = RadicalSum::zero();
                let (mut linear, mut roots) = (true, true);
                for (p, c) in &self.num {
                    match p.powers.as_slice() {
                        [] => pi.rational = c.clone(),
                        [(Atom::Pi, k)] if k.is_one() => pi.pi_coeff = c.clone(),
                        _ => linear = false,
                    }
                    let n = p.powers.iter().try_fold(1u64, |n, (a, k)| match a {
                        Atom::Prime(prime) if k.denom() == &BigInt::from(2) => n.checked_mul(*prime),
                        _ => None,
                    });
                    if let Some(n) = n {
                        rad.terms.insert(n, c.clone());
                    } else {
                        roots = false;
                    }
                }
                if linear {
                    return Value::Pi(pi);
                }
                if roots {
                    return Value::Radical(rad);
                }
            }
        }
        Value::Exact(self)
    }

    fn reduced(mut num: Sum, mut den: Sum) -> Result<Self> {
        if den.is_empty() {
            return Err(MathError::DivisionByZero);
        }
        if num.is_empty() || is_unit(&den) {
            return Ok(Self::sum(num));
        }
        if den.iter().any(|(p, _)| p.imag) {
            // A purely imaginary denominator needs only -i.
            let conj = if den.iter().all(|(p, _)| p.imag) {
                vec![(Product { imag: true, powers: vec![] }, -Rational::one())]
            } else {
                conjugate(&den)
            };
            num = mul(&num, &conj)?;
            den = mul(&den, &conj)?;
        }
        if let [(p, c)] = den.as_slice() {
            // Keep logarithms in a denominator instead of producing ln⁻¹,
            // which is easily mistaken for the inverse function.
            let mut bottom = vec![];
            let mut reciprocal = vec![];
            for (atom, k) in &p.powers {
                let mut cancel = k.clone();
                if matches!(atom, Atom::Ln(_) | Atom::LnPi | Atom::Logarithm(_) | Atom::Pi | Atom::Radicand(_)) {
                    for (q, _) in &num {
                        let n = q
                            .powers
                            .iter()
                            .find(|(a, _)| a == atom)
                            .map(|(_, v)| v.clone())
                            .unwrap_or_else(Rational::zero);
                        cancel = cancel.min(n);
                    }
                    if cancel != *k {
                        bottom.push((atom.clone(), k.clone() - cancel.clone()));
                    }
                }
                if !cancel.is_zero() {
                    reciprocal.push((atom.clone(), -cancel));
                }
            }
            let mut inv = Rational::one().checked_div(c)?;
            let key = product(false, reciprocal, &mut inv)?;
            let top = mul(&num, &vec![(key, inv)])?;
            if bottom.is_empty() {
                return Ok(Self::sum(top));
            }
            return Ok(Self {
                num: top,
                den: vec![(Product { imag: false, powers: bottom }, Rational::one())],
            });
        }
        // Above and below in one atom, what the two share goes: (π² − 1)/(π + 1) is π − 1. What they share is not
        // zero, as it divides what is below.
        if let Some((atom, top, bottom)) = common_factor(&num, &den) {
            return Self::reduced(powers_of(&atom, &top), powers_of(&atom, &bottom));
        }
        if num.len() == den.len() {
            let ratio = num[0].1.checked_div(&den[0].1)?;
            if num.iter().zip(&den).all(|((p, c), (q, d))| p == q && *c == d.clone() * ratio.clone()) {
                return Ok(Self::rational(ratio));
            }
        }
        Ok(Self { num, den })
    }

    pub fn add(&self, other: &Self) -> Result<Self> {
        if self.den == other.den {
            return Self::reduced(add(self.num.clone(), other.num.clone())?, self.den.clone());
        }
        // Use the least common multiple of two monomial denominators.
        // Otherwise 1/π^256 + 1/π^255 would try to make π^511.
        if let ([(p, c)], [(q, d)]) = (self.den.as_slice(), other.den.as_slice()) {
            if c.is_one() && d.is_one() {
                let mut common = BTreeMap::from_iter(p.powers.clone());
                for (a, k) in &q.powers {
                    common.entry(a.clone()).and_modify(|e| *e = k.max(e).clone()).or_insert(k.clone());
                }
                let multiplier = |key: &Product| -> Sum {
                    let mut factors = vec![];
                    for (a, k) in &common {
                        let prev = key
                            .powers
                            .iter()
                            .find(|(x, _)| x == a)
                            .map(|(_, v)| v.clone())
                            .unwrap_or_else(Rational::zero);
                        if *k != prev {
                            factors.push((a.clone(), k.clone() - prev));
                        }
                    }
                    vec![(Product { imag: false, powers: factors }, Rational::one())]
                };
                let top = add(mul(&self.num, &multiplier(p))?, mul(&other.num, &multiplier(q))?)?;
                let den = Product { imag: false, powers: common.into_iter().collect() };
                return Self::reduced(top, vec![(den, Rational::one())]);
            }
        }
        Self::reduced(
            add(mul(&self.num, &other.den)?, mul(&other.num, &self.den)?)?,
            mul(&self.den, &other.den)?,
        )
    }

    pub fn neg(&self) -> Self {
        let mut out = self.clone();
        for (_, c) in &mut out.num {
            *c = -c.clone();
        }
        out
    }

    pub fn mul(&self, other: &Self) -> Result<Self> {
        Self::reduced(mul(&self.num, &other.num)?, mul(&self.den, &other.den)?)
    }

    pub fn scale(&self, c: &Rational) -> Result<Self> {
        self.mul(&Self::rational(c.clone()))
    }

    pub fn div(&self, other: &Self) -> Result<Self> {
        // A nonempty sum of formal monomials is not a proof of nonzero.
        other.require_nonzero()?;
        let result = Self::reduced(mul(&self.num, &other.den)?, mul(&self.den, &other.num)?)?;
        if result.den.len() > 1
            && result.den.iter().all(|(p, _)| p.powers.iter().all(|(a, _)| matches!(a, Atom::Prime(_))))
        {
            return Ok(result.rationalized());
        }
        Ok(result)
    }

    pub fn pow(&self, exp: i32) -> Result<Self> {
        let mut n = exp.unsigned_abs();
        if n > MAX_POWER {
            return Err(too_large());
        }
        let mut out = Self::rational(Rational::one());
        let mut base = if exp < 0 { out.div(self)? } else { self.clone() };
        while n > 0 {
            if n & 1 != 0 {
                out = out.mul(&base)?;
            }
            n >>= 1;
            if n > 0 {
                base = base.mul(&base)?;
            }
        }
        Ok(out)
    }

    pub fn complex(real: &Self, imag: &Self) -> Result<Self> {
        if !real.is_real() || !imag.is_real() {
            return Err(domain("complex parts must be real"));
        }
        let mut i = imag.clone();
        for (p, _) in &mut i.num {
            p.imag = true;
        }
        real.add(&i)
    }

    pub fn part(&self, imag: bool) -> Self {
        let mut x = self.clone();
        x.num.retain(|(p, _)| p.imag == imag);
        for (p, _) in &mut x.num {
            p.imag = false;
        }
        if is_unit(&x.den) {
            return x;
        }
        // Taking a component can expose factors absent from the other part.
        Self::reduced(x.num.clone(), x.den.clone()).unwrap_or(x)
    }

    pub fn conj(&self) -> Self {
        Self { num: conjugate(&self.num), den: self.den.clone() }
    }
}

impl Exact {
    /// Rational inputs keep their full precision when both integer roots exist.
    pub fn nth_root(q: &Rational, n: u64) -> Result<Value> {
        if !(1..=64).contains(&n) {
            return Err(domain("root takes n from 1 to 64"));
        }
        if n == 2 {
            let r = match RadicalSum::sqrt_rational(q) {
                Ok(r) => r,
                // n and d can each fit in u64 when n*d does not.
                Err(MathError::Overflow(_)) => {
                    return Ok(Self::rational(q.clone()).root(n as u32)?.into_value())
                }
                Err(other) => return Err(other),
            };
            return Ok(match r.as_rational() {
                Some(x) => Value::Rational(x),
                None => Value::Radical(r),
            });
        }
        if q.is_negative() && n.is_multiple_of(2) {
            return Err(domain("even root of a negative number is not real"));
        }
        let n = n as u32;
        let top = q.numer().abs();
        let (t, d) = (top.nth_root(n), q.denom().nth_root(n));
        if t.pow(n) == top && d.pow(n) == *q.denom() {
            let root = Rational::new(if q.is_negative() { -t } else { t }, d)?;
            // A root is exact when its power gives the number back: the proved power check works the power out, and
            // the proved equivalence check compares it.
            let back = root.pow_i32(n as i32)?;
            if !back.checked_equiv(q) {
                return Err(MathError::DomainError(format!("{root} to the power {n} is not {q}")));
            }
            return Ok(Value::Rational(root));
        }
        Ok(Self::rational(q.clone()).root(n)?.into_value())
    }

    // √(a + b√m) = √((a+d)/2) ± √((a-d)/2) when d = √(a²-b²m)
    // is rational. The larger root comes first, so the difference is
    // nonnegative even when b is negative.
    fn denest(&self) -> Option<Self> {
        let [(constant, a), (root, b)] = self.num.as_slice() else { return None };
        if !constant.powers.is_empty() || a.is_negative() {
            return None;
        }
        let mut square = b.clone() * b.clone();
        for (atom, power) in &root.powers {
            let Atom::Prime(prime) = atom else { return None };
            if power.denom() != &BigInt::from(2) {
                return None;
            }
            square = square * integer(*prime);
        }
        let d = (a.clone() * a.clone() - square).exact_sqrt()?;
        let two = Rational::from_i64(2);
        let first = RadicalSum::sqrt_rational(&(a.clone() + d.clone()).checked_div(&two).ok()?).ok()?;
        let second = RadicalSum::sqrt_rational(&(a.clone() - d).checked_div(&two).ok()?).ok()?;
        let sum = if b.is_negative() { first.sub(&second) } else { first.add(&second) };
        Self::from_value(&Value::Radical(sum)).ok()
    }

    // For a sum of square roots, split the terms according to a prime
    // under the radical. If A+B is a square, its conjugate A-B may be one
    // too. Recover the two parts from sqrt(A²-B²), then verify by squaring.
    fn denest_sum(&self, budget:&mut usize)->Option<Self>{
        *budget=budget.checked_sub(1)?;
        if self.num.len()==1 || self.is_zero(){
            return RadicalSum::sqrt_rational(&self.as_scalar()?).ok()
                .and_then(|r|Self::from_value(&Value::Radical(r)).ok())
        }
        if self.num.len()==2{return self.denest()}
        if self.num.len()>10 || self.size_bits()>4096{return None}
        let mut prime=None;
        for (p,_) in &self.num{
            for (a,k) in &p.powers{
                if !matches!(a,Atom::Prime(_)) || k!=&Rational::from_ratio(1,2).ok()?{return None}
                prime.get_or_insert(a);
            }
        }
        let prime=prime?;
        let (b,a):(Sum,Sum)=self.num.iter().cloned().partition(|(p,_)|p.powers.iter().any(|(a,_)|a==prime));
        if a.is_empty(){return None}
        let (a,b)=(Self::sum(a),Self::sum(b));
        let square=a.mul(&a).ok()?.add(&b.mul(&b).ok()?.neg()).ok()?;
        let delta=square.denest_sum(budget)?;
        let half=Rational::from_ratio(1,2).ok()?;
        let first=a.add(&delta).ok()?.scale(&half).ok()?.denest_sum(budget)?;
        let second=a.add(&delta.neg()).ok()?.scale(&half).ok()?.denest_sum(budget)?;
        let candidate=first.add(&if b.sign().ok()?.is_lt(){second.neg()}else{second}).ok()?;
        if candidate.mul(&candidate).ok()?!=*self || candidate.sign().ok()?.is_lt(){return None}
        Some(candidate)
    }

    /// The number whose n-th power this is, as a sum, where it is one: π^2 + 2π + 1 is the square of π + 1, and
    /// ∛4 + 2∛6 + ∛9 the square of ∛2 + ∛3. Its terms are found one at a time from the first in an order that
    /// multiplying keeps, each power of π or a root standing as a letter would: the first is the root of the first
    /// term, and each next one the first term left over n times the first found to the power n − 1. A root's power
    /// that passes 1 when multiplied is a whole number out in front and can upset that order, so each thing is tried
    /// first in turn. What is found is taken to the n-th power again, so nothing is taken on trust; an even root is the
    /// one above zero. `None` where no such sum is found.
    fn power_root(&self, n: u32) -> Option<Self> {
        if !is_unit(&self.den) || !self.is_real() || self.num.is_empty() {
            return None;
        }
        if self.num.len() == 1 {
            return self.root(n).ok();
        }
        let atoms: std::collections::BTreeSet<&Atom> = self.num.iter().flat_map(|(p, _)| p.powers.iter().map(|(a, _)| a)).collect();
        let atoms: Vec<&Atom> = atoms.into_iter().collect();
        (0..atoms.len().min(8)).find_map(|i| {
            let mut order = vec![atoms[i]];
            order.extend(atoms.iter().copied().filter(|a| *a != atoms[i]));
            self.power_root_in(n, &order)
        })
    }

    /// The root `power_root` finds with its terms ordered by the powers of these things, the first thing first.
    fn power_root_in(&self, n: u32, atoms: &[&Atom]) -> Option<Self> {
        let power = |p: &Product, x: &Atom| p.powers.iter().find(|(y, _)| y == x).map_or_else(Rational::zero, |(_, k)| k.clone());
        let order = |a: &Product, b: &Product| {
            atoms.iter().map(|x| power(a, x).cmp(&power(b, x))).find(|o| o.is_ne()).unwrap_or(std::cmp::Ordering::Equal)
        };
        let first = |s: &Sum| -> Option<(Product, Rational)> { s.iter().max_by(|(a, _), (b, _)| order(a, b)).cloned() };
        let lead = first(&self.num)?;
        let top = Self::sum(vec![lead]).root(n).ok()?;
        let times = Self::rational(Rational::from_i64(n.into())).mul(&top.pow(n as i32 - 1).ok()?).ok()?;
        let mut found = top;
        for _ in 0..self.num.len() + 2 {
            let left = self.add(&found.pow(n as i32).ok()?.neg()).ok()?;
            if left.is_zero() {
                return match found.sign().ok()? {
                    std::cmp::Ordering::Less if n.is_multiple_of(2) => Some(found.neg()),
                    _ => Some(found),
                };
            }
            // A term outside the things ordered, as a root of a sum the powers brought in, ends the search.
            if !is_unit(&left.den) || left.num.iter().any(|(p, _)| p.powers.iter().any(|(a, _)| !atoms.contains(&a))) {
                return None;
            }
            let next = Self::sum(vec![first(&left.num)?]).div(&times).ok()?;
            found = found.add(&next).ok()?;
        }
        None
    }

    pub fn root(&self, n: u32) -> Result<Self> {
        if !(1..=64).contains(&n) {
            return Err(domain("root takes n from 1 to 64"));
        }
        if n == 1 || self.is_zero() {
            return Ok(self.clone());
        }
        if self.den.len() == 1 && !is_unit(&self.den) {
            return Self::sum(self.num.clone()).root(n)?.div(&Self::sum(self.den.clone()).root(n)?);
        }
        if self.den.len() > 1 && self.is_real() {
            let (top, bottom) = (Self::sum(self.num.clone()), Self::sum(self.den.clone()));
            // Above and below each a power, the root is the root of each: √(1/(π + 1)^2) is 1/(π + 1).
            if let (Some(a), Some(b)) = (top.power_root(n), bottom.power_root(n)) {
                return a.div(&b);
            }
            // Otherwise the root of the top times the bottom n − 1 times, over the bottom: over its size for an even
            // root, as a bottom such as π^2 − 23 is below zero.
            let under = top.mul(&bottom.pow(n as i32 - 1)?)?;
            let below = if n.is_multiple_of(2) && bottom.sign()?.is_lt() { bottom.neg() } else { bottom };
            return under.root(n)?.div(&below);
        }
        let power = Rational::from_ratio(1, n.into())?;
        if self.num.len() != 1 {
            if !self.is_real() || !is_unit(&self.den) {
                return Err(domain("expected a real root of a sum"));
            }
            if self.depth() >= 4 || self.size_bits() > MAX_BITS / 2 {
                return Err(too_large());
            }
            if n.is_multiple_of(2) {
                if let Some(simpler) = self.denest_sum(&mut 24) {
                    return simpler.root(n / 2);
                }
            }
            if let Some(found) = self.power_root(n) {
                return Ok(found);
            }
            let nested = |radicand| {
                let factor = (Atom::Radicand(Box::new(radicand)), power.clone());
                Self::sum(vec![(Product { imag: false, powers: vec![factor] }, Rational::one())])
            };
            match self.sign()? {
                std::cmp::Ordering::Less if n % 2 == 1 => return Ok(self.neg().root(n)?.neg()),
                std::cmp::Ordering::Less => return Err(domain("even root of negative number is not real")),
                std::cmp::Ordering::Equal => return Ok(Self::rational(Rational::zero())),
                std::cmp::Ordering::Greater => {
                    // Keep a primitive sum under a nested square root. For
                    // instance √(1/2 + √2/4) is √(2+√2)/2.
                    let mut top = BigInt::from(0);
                    let mut bottom = BigInt::one();
                    for (_, c) in &self.num {
                        top = top.gcd(c.numer());
                        bottom = bottom.lcm(c.denom());
                        if bottom.bits() > 64 {
                            break;
                        }
                    }
                    let common = Rational::new(top, bottom)?;
                    if !common.is_one() && common.bits() <= 64 {
                        let primitive = self.scale(&Rational::one().checked_div(&common)?)?;
                        let outside = Self::from_value(&Self::nth_root(&common, n.into())?)?;
                        return outside.mul(&nested(primitive));
                    }
                    return Ok(nested(self.clone()));
                }
            }
        }
        let (p, c) = &self.num[0];
        if !p.imag && is_unit(&self.den) && c.is_negative() && n.is_multiple_of(2) {
            return Err(domain("even root of negative number is not real"));
        }
        if !is_unit(&self.den) || p.imag || (c.is_negative() && n.is_multiple_of(2)) {
            return Err(domain("expected a real root of a single term"));
        }
        let mut powers: Vec<_> =
            p.powers.iter().map(|(a, k)| (a.clone(), k.clone() * power.clone())).collect();
        for prime in factor(&c.numer().abs())? {
            powers.push((Atom::Prime(prime), power.clone()));
        }
        for prime in factor(c.denom())? {
            powers.push((Atom::Prime(prime), -power.clone()));
        }
        let mut coeff = if c.is_negative() { -Rational::one() } else { Rational::one() };
        let key = product(false, powers, &mut coeff)?;
        Ok(Self::sum(vec![(key, coeff)]))
    }

    /// Logarithms of positive products reduce to a linear combination of
    /// logarithms of primes. This handles changes of base without fitting a
    /// rational to a decimal approximation.
    pub fn ln(&self) -> Result<Self> {
        if !self.is_real() || !self.sign()?.is_gt(){
            return Err(domain("ln needs a positive real number"))
        }
        if !is_unit(&self.den) {
            let (mut a,mut b)=(Self::sum(self.num.clone()),Self::sum(self.den.clone()));
            if b.sign()?.is_lt(){a=a.neg();b=b.neg()}
            return a.ln()?.add(&b.ln()?.neg());
        }
        let [(p, c)] = self.num.as_slice() else {
            if self.depth()>=3 || self.size_bits()>4096{return Err(too_large())}
            let one=Self::rational(Rational::one());
            return Ok(match self.add(&one.neg())?.sign()?{
                std::cmp::Ordering::Equal=>Self::rational(Rational::zero()),
                std::cmp::Ordering::Greater=>Self::atom(Atom::Logarithm(Box::new(self.clone()))),
                std::cmp::Ordering::Less=>Self::atom(Atom::Logarithm(Box::new(one.div(self)?))).neg(),
            })
        };
        if p.imag || c.is_negative() {
            return Err(domain("ln needs a positive real product"));
        }
        let mut result = Self::rational(Rational::zero());
        let mut multiplicity = BTreeMap::<u64, i64>::new();
        for (prime, sign) in factor(c.numer())?
            .into_iter()
            .map(|n| (n, 1))
            .chain(factor(c.denom())?.into_iter().map(|n| (n, -1)))
        {
            *multiplicity.entry(prime).or_default() += sign;
        }
        for (prime, count) in multiplicity {
            result = result.add(&Self::atom(Atom::Ln(prime)).scale(&Rational::from_i64(count))?)?;
        }
        for (a, k) in &p.powers {
            let term = match a {
                Atom::E => Self::rational(Rational::one()),
                Atom::Pi => Self::atom(Atom::LnPi),
                Atom::Prime(n) => Self::atom(Atom::Ln(*n)),
                Atom::Radicand(value) => value.ln()?,
                _ => return Err(domain("nested logarithms are not supported")),
            };
            result = result.add(&term.scale(k)?)?;
        }
        Ok(result)
    }

    pub(crate) fn sum_terms(&self) -> Option<Vec<(Self, Rational)>> {
        if !is_unit(&self.den) {
            return None;
        }
        Some(
            self.num
                .iter()
                .map(|(p, c)| (Self::sum(vec![(p.clone(), Rational::one())]), c.clone()))
                .collect(),
        )
    }

    pub fn exp(&self) -> Result<Self> {
        if !self.is_real() || !is_unit(&self.den) {
            return Err(domain("exp needs a real sum of rational numbers and logs"));
        }
        let mut powers = vec![];
        let mut denominator = vec![];
        let mut factors=Self::rational(Rational::one());
        for (p, c) in &self.num {
            let atom = match p.powers.as_slice() {
                [] => Atom::E,
                [(Atom::Ln(n), k)] if k.is_one() => Atom::Prime(*n),
                [(Atom::LnPi, k)] if k.is_one() => Atom::Pi,
                [(Atom::Logarithm(arg), k)] if k.is_one()=>{
                    let power=c.numer().to_i32().ok_or_else(too_large)?;
                    let degree=c.denom().to_u32().ok_or_else(too_large)?;
                    factors=factors.mul(&arg.root(degree)?.pow(power)?)?;
                    continue
                }
                _ => return Err(domain("exp needs a rational number or a linear combination of logarithms")),
            };
            if atom == Atom::Pi && c.is_negative() {
                denominator.push((atom, -c.clone()));
            } else {
                powers.push((atom, c.clone()));
            }
        }
        let mut coeff = Rational::one();
        let key = product(false, powers, &mut coeff)?;
        let bottom = product(false, denominator, &mut Rational::one())?;
        Self::reduced(vec![(key, coeff)], vec![(bottom, Rational::one())])?.mul(&factors)
    }
}

impl Exact {
    fn depth(&self) -> u8 {
        self.num
            .iter()
            .chain(&self.den)
            .flat_map(|(p, _)| &p.powers)
            .map(|(a, _)| if let Atom::Radicand(x) | Atom::Logarithm(x) = a { x.depth() + 1 } else { 0 })
            .max()
            .unwrap_or(0)
    }

    /// Determine the sign by separation. Overlap never proves equality. For
    /// equal radical expressions A + B r^(m/n), first check the signs
    /// of A and B, then prove A^n = (-B)^n r^m.
    pub fn sign(&self) -> Result<std::cmp::Ordering> {
        self.sign_with_budget(&mut 32)
    }

    fn sign_with_budget(&self, budget: &mut u32) -> Result<std::cmp::Ordering> {
        use std::cmp::Ordering::*;
        if !self.is_real() {
            return Err(domain("only real numbers can be ordered"));
        }
        if self.is_zero() {
            return Ok(Equal);
        }
        if let (Some(n), Some(d)) = (uniform_sign(&self.num), uniform_sign(&self.den)) {
            return Ok(if n == d { Greater } else { Less });
        }
        let undecided = || domain("cannot certify the sign of this expression at 200 decimal places");
        *budget = budget.checked_sub(1).ok_or_else(undecided)?;
        for k in crate::approx::PLACES {
            if let Some((lo, hi)) = self.bounds(k) {
                if hi.is_negative() {
                    return Ok(Less);
                }
                if lo > Rational::zero() {
                    return Ok(Greater);
                }
            }
            if k == 30 && self.depth() > 0 && self.zero_by_power(budget).unwrap_or(false) {
                return Ok(Equal);
            }
        }
        Err(undecided())
    }

    fn zero_by_power(&self, budget: &mut u32) -> Result<bool> {
        use std::cmp::Ordering::*;
        let nested = self
            .num
            .iter()
            .flat_map(|(p, _)| &p.powers)
            .filter_map(|(a, k)| if let Atom::Radicand(x) = a { Some((x, k)) } else { None })
            .max_by_key(|(x, _)| x.depth());
        let Some((rad, power)) = nested else {
            return Ok(false);
        };
        let (mut left, mut right) = (vec![], vec![]);
        for (p, c) in &self.num {
            // A single power can be factored out only if the exponent is
            // the same in every term containing this radicand.
            if p.powers.iter().any(|(a, k)| matches!(a, Atom::Radicand(x) if x == rad) && k != power) {
                return Ok(false);
            }
            let mut q = p.clone();
            q.powers.retain(|(a, _)| !matches!(a, Atom::Radicand(x) if x == rad));
            if q.powers.len() == p.powers.len() {
                left.push((q, c.clone()));
            } else {
                right.push((q, c.clone()));
            }
        }
        let a = Self::sum(left);
        let b = Self::sum(right);
        let pair = (a.sign_with_budget(budget)?, b.sign_with_budget(budget)?);
        match pair {
            (Equal, Equal) => Ok(true),
            (Less, Greater) | (Greater, Less) => {
                let m = power.numer().to_i32().ok_or_else(too_large)?;
                let n = power.denom().to_i32().ok_or_else(too_large)?;
                let diff = if n == 2 && m == 1 {
                    a.mul(&a)?.add(&b.mul(&b)?.mul(rad)?.neg())?
                } else {
                    a.pow(n)?.add(&b.neg().pow(n)?.mul(&rad.pow(m)?)?.neg())?
                };
                Ok(diff.sign_with_budget(budget)? == Equal)
            }
            _ => Ok(false),
        }
    }
}

impl Exact {
    // A rational, nonzero final denominator certifies that none of the
    // conjugates used along the way introduced a multiplication by zero.
    fn conjugates(&self) -> Option<(Vec<Sum>, Rational)> {
        let mut bottom = self.den.clone();
        let mut factors = vec![];
        for _ in 0..8 {
            if bottom.len() > 16 {
                return None;
            }
            let (factor, power) =
                bottom.iter().flat_map(|(p, _)| &p.powers).max_by_key(|(atom, _)| match atom {
                    Atom::Radicand(x) => x.depth() + 2,
                    Atom::Prime(_) => 1,
                    _ => 0,
                })?;
            let degree=power.denom().to_u32()?;
            if !matches!(factor, Atom::Radicand(_) | Atom::Prime(_))
                || !(2..=8).contains(&degree)
                || bottom.iter().any(|(p, _)| p.powers.iter().any(|(a, k)| a == factor && k != power))
            {
                return None;
            }
            let contains = |p: &Product| p.powers.iter().any(|(a, _)| a == factor);
            let conjugate = if degree>2{
                // (A+B) sum(A^(m-1-i) (-B)^i) = A^m - (-B)^m.
                // Each term of B contains the same fractional power.
                let (b,a):(Sum,Sum)=bottom.iter().cloned().partition(|(p,_)|contains(p));
                let minus_b=Self::sum(b).neg().num;
                let (mut poly,mut power)=(unit(),unit());
                for _ in 1..degree{
                    power=mul(&power,&minus_b).ok()?;
                    poly=add(mul(&poly,&a).ok()?,power.clone()).ok()?;
                    if poly.len()>16{return None}
                }
                poly
            }else if bottom.iter().all(|(p, _)| contains(p)) {
                vec![(
                    Product { imag: false, powers: vec![(factor.clone(), power.clone())] },
                    Rational::one(),
                )]
            } else {
                bottom
                    .iter()
                    .map(|(p, c)| (p.clone(), if contains(p) { -c.clone() } else { c.clone() }))
                    .collect()
            };
            bottom = mul(&bottom, &conjugate).ok()?;
            factors.push(conjugate);
            if let [(p, c)] = bottom.as_slice() {
                if p.powers.is_empty() && !c.is_zero() {
                    return Some((factors, c.clone()));
                }
            }
        }
        None
    }

    /// Keep the compact quotient if distributing the conjugates would
    /// produce a long expansion. It can still print as a factored product.
    pub(crate) fn rationalized(self) -> Self {
        fn attempt(x: &Exact) -> Option<Exact> {
            let (factors, denominator) = x.conjugates()?;
            let mut top = x.num.clone();
            for factor in factors {
                top = mul(&top, &factor).ok()?;
                if top.len() > 16 {
                    return None;
                }
            }
            Exact::reduced(top, scalar(denominator)).ok()
        }
        if is_unit(&self.den) {
            return self;
        }
        attempt(&self).unwrap_or(self)
    }
}
