//! Exact real algebraic numbers represented by a normalized square-free polynomial
//! over Z and a certified open rational isolating interval `(low, high)` containing
//! strictly one root (and no roots at either endpoint).
use std::cmp::Ordering;
use std::fmt;

use num_bigint::BigInt;
use num_integer::Integer;
use num_traits::{One, Signed, Zero};
use serde::{de, Deserialize, Deserializer, Serialize, Serializer};

use crate::certificate::{de_bounded_poly, de_bounded_rational};
use crate::{MathError, Poly, Rational};

#[derive(Clone, Debug)]
pub struct RealRoot {
    poly: Poly,
    low: Rational,
    high: Rational,
}

#[derive(Serialize)]
struct RealRootRef<'a> {
    poly: &'a Poly,
    low: &'a Rational,
    high: &'a Rational,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct RealRootRaw {
    #[serde(deserialize_with = "de_bounded_poly")]
    poly: Poly,
    #[serde(deserialize_with = "de_bounded_rational")]
    low: Rational,
    #[serde(deserialize_with = "de_bounded_rational")]
    high: Rational,
}

impl Serialize for RealRoot {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        RealRootRef {
            poly: &self.poly,
            low: &self.low,
            high: &self.high,
        }
        .serialize(serializer)
    }
}

impl<'de> Deserialize<'de> for RealRoot {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let raw = RealRootRaw::deserialize(deserializer)?;
        RealRoot::try_new(raw.poly, raw.low, raw.high).map_err(de::Error::custom)
    }
}

/// Normalize a non-constant univariate polynomial to a primitive, square-free polynomial
/// in `'x'` with positive leading integer coefficient.
pub fn normalize_sqfree(p: &Poly) -> Result<Poly, MathError> {
    if p.degree().unwrap_or(0) == 0 {
        return Err(MathError::DomainError(
            "An algebraic root requires a non-constant polynomial.".into(),
        ));
    }
    let common = p.gcd(&p.derivative())?;
    let sq = p.div_rem(&common)?.0;
    let mut l = BigInt::one();
    let mut g = BigInt::zero();
    for c in &sq.coeffs {
        l = l.lcm(c.denom());
        g = g.gcd(&c.numer().abs());
    }
    if g.is_zero() {
        return Err(MathError::DomainError(
            "Cannot normalize a zero polynomial.".into(),
        ));
    }
    let mut scale = Rational::new(l, g)?;
    if sq.leading().is_some_and(Rational::is_negative) {
        scale = -scale;
    }
    let coeffs = sq.coeffs.into_iter().map(|c| c * scale.clone()).collect();
    let out = Poly::new('x', coeffs);
    if out.coeffs.iter().any(|c| c.bits() > crate::MAX_BITS) {
        return Err(MathError::DomainError(
            "Algebraic root polynomial exceeds size limit.".into(),
        ));
    }
    Ok(out)
}

impl RealRoot {
    /// Construct a `RealRoot` after independently verifying square-freeness, Sturm
    /// sign-change uniqueness, and opposite nonzero endpoint signs.
    pub fn try_new(poly: Poly, low: Rational, high: Rational) -> Result<Self, MathError> {
        crate::sturm_cert::verify_single_root(&poly, &low, &high)?;
        Ok(Self { poly, low, high })
    }

    /// Internal constructor restricted exclusively to `sturm_cert` via `VerifiedSturmToken`
    /// after full certificate replay.
    pub(crate) fn from_verified_sturm(
        _proof: crate::sturm_cert::VerifiedSturmToken,
        poly: Poly,
        low: Rational,
        high: Rational,
    ) -> Self {
        Self { poly, low, high }
    }

    pub fn poly(&self) -> &Poly {
        &self.poly
    }

    pub fn low(&self) -> &Rational {
        &self.low
    }

    pub fn high(&self) -> &Rational {
        &self.high
    }

    pub fn size_bits(&self) -> u64 {
        let p_bits = self
            .poly
            .coeffs
            .iter()
            .map(Rational::bits)
            .max()
            .unwrap_or(0);
        p_bits
            .max(self.low.bits())
            .max(self.high.bits())
            .saturating_add(self.poly.coeffs.len() as u64 * 64)
    }

    pub fn cmp_rational(&self, q: &Rational) -> Ordering {
        if q <= &self.low {
            return Ordering::Greater;
        }
        if q >= &self.high {
            return Ordering::Less;
        }
        let v = self.poly.eval(q);
        if v.is_zero() {
            return Ordering::Equal;
        }
        if v.is_negative() == self.poly.eval(&self.low).is_negative() {
            Ordering::Greater
        } else {
            Ordering::Less
        }
    }

    pub fn cmp_root(&self, other: &Self) -> Result<Ordering, MathError> {
        if self.high <= other.low {
            return Ok(Ordering::Less);
        }
        if other.high <= self.low {
            return Ok(Ordering::Greater);
        }
        if self.poly == other.poly && self.low == other.low && self.high == other.high {
            return Ok(Ordering::Equal);
        }
        let lo = self.low.clone().max(other.low.clone());
        let hi = self.high.clone().min(other.high.clone());
        if lo < hi {
            let g = self.poly.gcd(&other.poly)?;
            if g.degree().unwrap_or(0) >= 1 {
                let gl = g.eval(&lo);
                let gh = g.eval(&hi);
                if !gl.is_zero() && !gh.is_zero() && gl.is_negative() != gh.is_negative() {
                    return Ok(Ordering::Equal);
                }
            }
        }
        let two = Rational::from_i64(2);
        let (mut a1, mut b1) = (self.low.clone(), self.high.clone());
        let (mut a2, mut b2) = (other.low.clone(), other.high.clone());
        let neg1 = self.poly.eval(&a1).is_negative();
        let neg2 = other.poly.eval(&a2).is_negative();
        for _ in 0..512 {
            if b1 <= a2 {
                return Ok(Ordering::Less);
            }
            if b2 <= a1 {
                return Ok(Ordering::Greater);
            }
            let m1 = (a1.clone() + b1.clone()).checked_div(&two)?;
            let v1 = self.poly.eval(&m1);
            if v1.is_zero() {
                a1 = m1.clone();
                b1 = m1;
            } else if v1.is_negative() == neg1 {
                a1 = m1;
            } else {
                b1 = m1;
            }
            let m2 = (a2.clone() + b2.clone()).checked_div(&two)?;
            let v2 = other.poly.eval(&m2);
            if v2.is_zero() {
                a2 = m2.clone();
                b2 = m2;
            } else if v2.is_negative() == neg2 {
                a2 = m2;
            } else {
                b2 = m2;
            }
            if a1 == b1 && a2 == b2 {
                return Ok(a1.cmp(&a2));
            }
        }
        Err(MathError::DomainError(
            "Could not separate two algebraic roots within the work limit.".into(),
        ))
    }

    /// Bisect until `high - low <= 10^-places`.
    pub fn bounds(&self, places: u32) -> Option<(Rational, Rational)> {
        let scale = BigInt::from(10u8).pow(places);
        let eps = Rational::new(BigInt::one(), scale).ok()?;
        let two = Rational::from_i64(2);
        let (mut l, mut r) = (self.low.clone(), self.high.clone());
        let neg = self.poly.eval(&l).is_negative();
        for _ in 0..1024 {
            if (r.clone() - l.clone()) <= eps {
                return Some((l, r));
            }
            if l.bits().max(r.bits()) > crate::MAX_BITS {
                return None;
            }
            let m = (l.clone() + r.clone()).checked_div(&two).ok()?;
            let v = self.poly.eval(&m);
            if v.is_zero() {
                return Some((m.clone(), m));
            }
            if v.is_negative() == neg {
                l = m;
            } else {
                r = m;
            }
        }
        None
    }

    /// Exact algebraic root `self + h`.
    pub fn shift(&self, h: &Rational) -> Result<Self, MathError> {
        if h.is_zero() {
            return Ok(self.clone());
        }
        // Q(x) = P(x - h) via Horner's method.
        let shift_lin = Poly::new('x', vec![-h.clone(), Rational::one()]);
        let mut acc = Poly::zero('x');
        for c in self.poly.coeffs.iter().rev() {
            acc = acc.mul(&shift_lin)?.add(&Poly::constant('x', c.clone()))?;
        }
        let poly = normalize_sqfree(&acc)?;
        Self::try_new(
            poly,
            self.low.clone() + h.clone(),
            self.high.clone() + h.clone(),
        )
    }

    /// Exact algebraic root `-self`.
    pub fn neg(&self) -> Result<Self, MathError> {
        let coeffs = self
            .poly
            .coeffs
            .iter()
            .enumerate()
            .map(|(k, c)| if k % 2 == 1 { -c.clone() } else { c.clone() })
            .collect();
        let poly = normalize_sqfree(&Poly::new('x', coeffs))?;
        Self::try_new(
            poly,
            -self.high.clone(),
            -self.low.clone(),
        )
    }

    /// Exact algebraic root `c * self` for nonzero rational `c`.
    pub fn scale(&self, c: &Rational) -> Result<Self, MathError> {
        if c.is_zero() {
            return Err(MathError::DomainError(
                "Zero scaling produces a rational 0, not a real root.".into(),
            ));
        }
        if c.is_one() {
            return Ok(self.clone());
        }
        // Q(x) = c^d * P(x / c) = sum_k a_k * c^(d - k) * x^k.
        let d = self.poly.coeffs.len() - 1;
        let mut coeffs = Vec::with_capacity(self.poly.coeffs.len());
        for (k, a) in self.poly.coeffs.iter().enumerate() {
            let pow = c.pow_i32((d - k) as i32)?;
            coeffs.push(a.clone() * pow);
        }
        let poly = normalize_sqfree(&Poly::new('x', coeffs))?;
        let (lo, hi) = if c.is_negative() {
            (c.clone() * self.high.clone(), c.clone() * self.low.clone())
        } else {
            (c.clone() * self.low.clone(), c.clone() * self.high.clone())
        };
        Self::try_new(poly, lo, hi)
    }

    pub fn format(&self, tex: bool) -> String {
        if tex {
            format!(
                "\\text{{root}}({}, ({}, {}))",
                self.poly.format_latex(),
                self.low.format_latex(false),
                self.high.format_latex(false)
            )
        } else {
            format!("root({}, ({}, {}))", self.poly, self.low, self.high)
        }
    }
}

impl PartialEq for RealRoot {
    fn eq(&self, other: &Self) -> bool {
        self.cmp_root(other).is_ok_and(|o| o.is_eq())
    }
}

impl Eq for RealRoot {}

impl fmt::Display for RealRoot {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.format(false))
    }
}
