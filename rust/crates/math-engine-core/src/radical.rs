use std::collections::BTreeMap;
use std::fmt;

use num_bigint::BigInt;
use num_integer::Integer;
use num_traits::{One, ToPrimitive};
use serde::{Deserialize, Serialize};

use crate::{MathError, Rational};

/// Exact canonical linear combination of square roots of positive square-free integers:
///   sum_{radicand} coeff * sqrt(radicand)
/// where `radicand = 1` represents the rational term.
#[derive(Clone, PartialEq, Eq, Hash, Debug, Serialize, Deserialize)]
pub struct RadicalSum {
    /// Map from square-free positive integer radicand -> non-zero rational coefficient.
    pub terms: BTreeMap<u64, Rational>,
}

/// Split a positive integer `n` into `(square_root_factor, square_free_part)`
/// such that `n = square_root_factor^2 * square_free_part`.
pub fn simplify_radicand(n: u64) -> (u64, u64) {
    if n <= 1 {
        return (n, 1);
    }
    // Divide out every prime up to the cube root of what is left. What remains then has at most two prime factors,
    // both larger: it is 1, a prime, the square of a prime, or two primes, and only the square has a root to take out.
    // So a radicand as large as 2^64 needs at most a few million divisions, never one per number up to its root.
    let (mut outside, mut inside, mut m): (u64, u64, u64) = (1, 1, n);
    let mut d: u64 = 2;
    while (d as u128) * (d as u128) * (d as u128) <= m as u128 {
        if m % d == 0 {
            let mut times = 0u32;
            while m % d == 0 {
                m /= d;
                times += 1;
            }
            outside *= d.pow(times / 2);
            if times % 2 == 1 {
                inside *= d;
            }
        }
        d += if d == 2 { 1 } else { 2 };
    }
    let r = m.isqrt();
    if m > 1 && r * r == m {
        outside *= r;
    } else {
        inside *= m;
    }
    crate::certified!(
        crate::school::exponents::check_radical_product(
            &Rational::new(BigInt::from(n), BigInt::one()).unwrap().to_ratio(),
            &Rational::one().to_ratio(),
            &Rational::new(BigInt::from(outside), BigInt::one()).unwrap().to_ratio(),
            &Rational::new(BigInt::from(inside), BigInt::one()).unwrap().to_ratio(),
        ),
        "simplify_radicand failed proved check"
    );
    (outside, inside)
}

impl RadicalSum {
    pub fn zero() -> Self {
        Self {
            terms: BTreeMap::new(),
        }
    }

    pub fn from_rational(q: Rational) -> Self {
        let mut terms = BTreeMap::new();
        if !q.is_zero() {
            terms.insert(1, q);
        }
        Self { terms }
    }

    /// Exact simplified `sqrt(q)` for any non-negative `Rational` with bounded numerator/denominator.
    pub fn sqrt_rational(q: &Rational) -> Result<Self, MathError> {
        if q.is_negative() {
            return Err(MathError::DomainError(
                "square root of negative number is not real".into(),
            ));
        }
        // 0 is a perfect square: its root is found, and checked, as any other's is.
        if let Some(exact) = q.exact_sqrt() {
            return Ok(Self::from_rational(exact));
        }
        // sqrt(n/d) = sqrt(n * d) / d
        let prod = q.numer() * q.denom();
        let prod_u64 = prod.to_u64().ok_or_else(|| {
            MathError::Overflow("radicand exceeds exact u64 factorization limit".into())
        })?;
        let (outside, sf) = simplify_radicand(prod_u64);
        let coeff = Rational::new(BigInt::from(outside), q.denom().clone())?;
        let mut terms = BTreeMap::new();
        if !coeff.is_zero() {
            terms.insert(sf, coeff);
        }
        Ok(Self { terms })
    }

    pub fn is_zero(&self) -> bool {
        self.terms.is_empty()
    }

    pub fn as_rational(&self) -> Option<Rational> {
        if self.terms.is_empty() {
            return Some(Rational::zero());
        }
        if self.terms.len() == 1 {
            self.terms.get(&1).cloned()
        } else {
            None
        }
    }

    pub fn add(&self, rhs: &Self) -> Self {
        let mut terms = self.terms.clone();
        for (&r, c) in &rhs.terms {
            let next = match terms.get(&r) {
                Some(prev) => prev.clone() + c.clone(),
                None => c.clone(),
            };
            if next.is_zero() {
                terms.remove(&r);
            } else {
                terms.insert(r, next);
            }
        }
        Self { terms }
    }

    pub fn neg(&self) -> Self {
        Self {
            terms: self
                .terms
                .iter()
                .map(|(&r, c)| (r, -c.clone()))
                .collect(),
        }
    }

    pub fn sub(&self, rhs: &Self) -> Self {
        self.add(&rhs.neg())
    }

    pub fn mul(&self, rhs: &Self) -> Result<Self, MathError> {
        let mut out = Self::zero();
        for (&r1, c1) in &self.terms {
            for (&r2, c2) in &rhs.terms {
                // Both inputs are square-free. Their gcd is the entire
                // outside factor. Cancel it before multiplying, so √n·√n
                // also works when n² is too large to represent as a u64.
                let outside = r1.gcd(&r2);
                let sf = (r1 / outside).checked_mul(r2 / outside)
                    .ok_or_else(|| MathError::Overflow("radical product overflow".into()))?;
                // √r1 · √r2 = outside · √sf, because r1 · r2 = outside² · sf.
                crate::certified!(
                    crate::school::exponents::check_radical_product(
                        &Rational::new(BigInt::from(r1), BigInt::one())?.to_ratio(),
                        &Rational::new(BigInt::from(r2), BigInt::one())?.to_ratio(),
                        &Rational::new(BigInt::from(outside), BigInt::one())?.to_ratio(),
                        &Rational::new(BigInt::from(sf), BigInt::one())?.to_ratio(),
                    ),
                    "radical product failed proved check"
                );
                let coeff = c1.clone() * c2.clone()
                    * Rational::new(BigInt::from(outside), BigInt::one())?;
                let next = out.terms.remove(&sf).unwrap_or_else(Rational::zero) + coeff;
                if !next.is_zero() { out.terms.insert(sf, next); }
            }
        }
        Ok(out)
    }

    /// Exact division with denominator rationalization for 1-term and 2-term radical sums.
    pub fn div(&self, rhs: &Self) -> Result<Self, MathError> {
        if rhs.is_zero() {
            return Err(MathError::DivisionByZero);
        }
        if let Some(q) = rhs.as_rational() {
            let inv = Rational::one().checked_div(&q)?;
            return self.mul(&Self::from_rational(inv));
        }
        if rhs.terms.len() == 1 {
            let (&r, c) = rhs.terms.iter().next().unwrap();
            // 1 / (c * sqrt(r)) = sqrt(r) / (c * r)
            let denom = c.clone() * Rational::new(BigInt::from(r), BigInt::one())?;
            let factor = Rational::one().checked_div(&denom)?;
            let mut inv_terms = BTreeMap::new();
            inv_terms.insert(r, factor);
            return self.mul(&Self { terms: inv_terms });
        }
        if rhs.terms.len() == 2 {
            // Rationalize (a * sqrt(r1) + b * sqrt(r2)) via conjugate (a * sqrt(r1) - b * sqrt(r2)).
            let mut it = rhs.terms.iter();
            let (&r1, c1) = it.next().unwrap();
            let (&r2, c2) = it.next().unwrap();
            let mut conj_terms = BTreeMap::new();
            conj_terms.insert(r1, c1.clone());
            conj_terms.insert(r2, -c2.clone());
            let conj = Self { terms: conj_terms };
            let denom = rhs.mul(&conj)?;
            let denom_q = denom.as_rational().ok_or_else(|| {
                MathError::DomainError("failed to rationalize two-term radical denominator".into())
            })?;
            let num = self.mul(&conj)?;
            return num.div(&Self::from_rational(denom_q));
        }
        Err(MathError::DomainError(
            "exact division supports up to 2-term radical denominators".into(),
        ))
    }

    /// The terms in the order they are written: smallest radicand first, except that a sum does not open with a minus
    /// where a term above zero can go first, as a book writes √2 − 1 and not −1 + √2.
    fn written(&self) -> Vec<(u64, &Rational)> {
        let mut terms: Vec<(u64, &Rational)> = self.terms.iter().map(|(&r, c)| (r, c)).collect();
        if terms.first().is_some_and(|(_, c)| c.is_negative()) {
            if let Some(at) = terms.iter().position(|(_, c)| !c.is_negative()) {
                let first = terms.remove(at);
                terms.insert(0, first);
            }
        }
        terms
    }

    pub fn format_latex(&self) -> String {
        if self.terms.is_empty() {
            return "0".to_string();
        }
        let mut out = String::new();
        for (r, c) in self.written() {
            let neg = c.is_negative();
            let abs = c.abs();
            if out.is_empty() {
                if neg {
                    out.push('-');
                }
            } else if neg {
                out.push_str(" - ");
            } else {
                out.push_str(" + ");
            }
            if r == 1 {
                out.push_str(&abs.format_latex(false));
            } else if abs.is_one() {
                out.push_str(&format!("\\sqrt{{{r}}}"));
            } else if abs.denom().is_one() {
                out.push_str(&format!("{}\\sqrt{{{r}}}", abs.numer()));
            } else {
                let n = abs.numer();
                if n.is_one() {
                    out.push_str(&format!("\\frac{{\\sqrt{{{r}}}}}{{{}}}", abs.denom()));
                } else {
                    out.push_str(&format!("\\frac{{{n}\\sqrt{{{r}}}}}{{{}}}", abs.denom()));
                }
            }
        }
        out
    }

    pub fn to_f64_approx(&self) -> Option<f64> {
        let mut total = 0.0;
        for (&r, c) in &self.terms {
            total += c.to_f64_approx()? * (r as f64).sqrt();
        }
        Some(total)
    }
}

impl fmt::Display for RadicalSum {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        if self.terms.is_empty() {
            return f.write_str("0");
        }
        let mut first = true;
        for (r, c) in self.written() {
            let neg = c.is_negative();
            let abs = c.abs();
            if first {
                if neg {
                    f.write_str("-")?;
                }
                first = false;
            } else if neg {
                f.write_str(" - ")?;
            } else {
                f.write_str(" + ")?;
            }
            if r == 1 {
                write!(f, "{abs}")?;
            } else if abs.is_one() {
                write!(f, "√{r}")?;
            } else if abs.is_integer() {
                write!(f, "{}√{r}", abs.numer())?;
            } else {
                write!(f, "({abs})√{r}")?;
            }
        }
        Ok(())
    }
}
