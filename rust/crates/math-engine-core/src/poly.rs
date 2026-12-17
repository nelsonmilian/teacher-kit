use std::fmt;

use serde::{Deserialize, Serialize};

use crate::{MathError, Rational};

/// Exact univariate polynomial over Q in a single named variable (default `'x'`).
/// Stored ascending: `coeffs[i]` is the coefficient of `var^i`, with no trailing zeros.
#[derive(Clone, PartialEq, Eq, Hash, Debug, Serialize, Deserialize)]
pub struct Poly {
    #[serde(with="crate::symbols::serde_name")]
    pub var: char,
    pub coeffs: Vec<Rational>,
}

impl Poly {
    pub fn new(var: char, mut coeffs: Vec<Rational>) -> Self {
        let had_trailing = coeffs.last().is_some_and(|c| c.is_zero());
        let raw_ratios: Vec<_> = if had_trailing {
            coeffs.iter().map(Rational::to_ratio).collect()
        } else {
            Vec::new()
        };
        while coeffs.last().is_some_and(|c| c.is_zero()) {
            coeffs.pop();
        }
        if had_trailing {
            let trimmed: Vec<_> = coeffs.iter().map(Rational::to_ratio).collect();
            crate::certified!(
                crate::school::poly::check_poly_eq(&raw_ratios, &trimmed),
                "poly normalization failed proved equality check"
            );
        }
        Self { var, coeffs }
    }

    /// Compare two univariate polynomials through the proved coefficient checker. Two constants in
    /// different variables are the same value; nonconstant polynomials in different variables are not.
    pub fn check_poly_equal(a: &Poly, b: &Poly) -> bool {
        let constant = |p: &Poly| p.coeffs.len() <= 1;
        if a.var != b.var && !(constant(a) && constant(b)) {
            return false;
        }
        let same = a.coeffs == b.coeffs;
        let ar: Vec<_> = a.coeffs.iter().map(Rational::to_ratio).collect();
        let br: Vec<_> = b.coeffs.iter().map(Rational::to_ratio).collect();
        crate::certified!(
            crate::school::poly::check_poly_eq(&ar, &br) == same,
            "polynomial equality failed proved check"
        );
        same
    }

    pub fn zero(var: char) -> Self {
        Self {
            var,
            coeffs: Vec::new(),
        }
    }

    pub fn constant(var: char, c: Rational) -> Self {
        Self::new(var, vec![c])
    }

    pub fn variable(var: char) -> Self {
        Self::new(var, vec![Rational::zero(), Rational::one()])
    }

    pub fn is_zero(&self) -> bool {
        self.coeffs.is_empty()
    }

    pub fn degree(&self) -> Option<usize> {
        if self.coeffs.is_empty() {
            None
        } else {
            Some(self.coeffs.len() - 1)
        }
    }

    pub fn leading(&self) -> Option<&Rational> {
        self.coeffs.last()
    }

    fn same_var(&self, rhs: &Self) -> Result<char, MathError> {
        if self.is_zero() {
            return Ok(rhs.var);
        }
        if rhs.is_zero() || self.var == rhs.var {
            return Ok(self.var);
        }
        Err(MathError::TypeError(format!(
            "cannot combine polynomials in '{}' and '{}'",
            self.var, rhs.var
        )))
    }

    pub fn add(&self, rhs: &Self) -> Result<Self, MathError> {
        let var = self.same_var(rhs)?;
        let len = self.coeffs.len().max(rhs.coeffs.len());
        let mut out = Vec::with_capacity(len);
        for i in 0..len {
            let a = self.coeffs.get(i).cloned().unwrap_or_else(Rational::zero);
            let b = rhs.coeffs.get(i).cloned().unwrap_or_else(Rational::zero);
            out.push(a + b);
        }
        Ok(Self::new(var, out))
    }

    pub fn neg(&self) -> Self {
        Self {
            var: self.var,
            coeffs: self.coeffs.iter().map(|c| -c.clone()).collect(),
        }
    }

    pub fn sub(&self, rhs: &Self) -> Result<Self, MathError> {
        self.add(&rhs.neg())
    }

    pub fn mul(&self, rhs: &Self) -> Result<Self, MathError> {
        let var = self.same_var(rhs)?;
        if self.is_zero() || rhs.is_zero() {
            return Ok(Self::zero(var));
        }
        let mut out = vec![Rational::zero(); self.coeffs.len() + rhs.coeffs.len() - 1];
        for (i, a) in self.coeffs.iter().enumerate() {
            for (j, b) in rhs.coeffs.iter().enumerate() {
                out[i + j] = out[i + j].clone() + (a.clone() * b.clone());
            }
        }
        Ok(Self::new(var, out))
    }

    /// The polynomial whose `n`th power this is, with rational coefficients, if there is one: (x - 1)^2 gives x - 1.
    /// Its coefficients are worked out from the top down, and the answer is checked by raising it to the `n`th power.
    pub fn exact_root(&self, n: u32) -> Option<Self> {
        let d = self.degree()?;
        if n < 2 || d == 0 || d % n as usize != 0 || d > 64 {
            return None;
        }
        let m = d / n as usize;
        // Read from the top: P(y) = y^d p(1/y) starts with the leading coefficient, and its nth root is a series
        // whose first m + 1 terms are the root's coefficients (J. C. P. Miller's recurrence for a power of a series).
        let p: Vec<Rational> = self.coeffs.iter().rev().cloned().collect();
        let crate::Value::Rational(lead) = crate::Exact::nth_root(&p[0], n as u64).ok()? else {
            return None;
        };
        let above = Rational::from_ratio(n as i64 + 1, n as i64).ok()?;
        let mut f = vec![lead];
        for k in 1..=m {
            let mut sum = Rational::zero();
            for j in 1..=k {
                let weight = above.clone() * Rational::from_i64(j as i64) + Rational::from_i64(-(k as i64));
                sum = sum + weight * p[j].clone() * f[k - j].clone();
            }
            f.push(sum.checked_div(&(Rational::from_i64(k as i64) * p[0].clone())).ok()?);
        }
        let root = Self::new(self.var, f.into_iter().rev().collect());
        let mut power = root.clone();
        for _ in 1..n {
            power = power.mul(&root).ok()?;
        }
        (power == *self).then_some(root)
    }

    pub fn scale(&self, k: &Rational) -> Self {
        if k.is_zero() {
            return Self::zero(self.var);
        }
        Self::new(
            self.var,
            self.coeffs.iter().map(|c| c.clone() * k.clone()).collect(),
        )
    }

    /// Exact polynomial Euclidean division: returns `(quotient, remainder)`.
    pub fn div_rem(&self, divisor: &Self) -> Result<(Self, Self), MathError> {
        let var = self.same_var(divisor)?;
        if divisor.is_zero() {
            return Err(MathError::DivisionByZero);
        }
        let d_deg = divisor.degree().unwrap();
        let d_lead = divisor.leading().unwrap().clone();
        let mut rem = self.clone();
        rem.var = var;
        let mut quot = vec![Rational::zero(); self.coeffs.len().saturating_sub(d_deg)];
        while let Some(r_deg) = rem.degree() {
            if r_deg < d_deg {
                break;
            }
            let shift = r_deg - d_deg;
            let factor = rem.leading().unwrap().checked_div(&d_lead)?;
            quot[shift] = factor.clone();
            for (i, dc) in divisor.coeffs.iter().enumerate() {
                rem.coeffs[shift + i] = rem.coeffs[shift + i].clone() - (factor.clone() * dc.clone());
            }
            while rem.coeffs.last().is_some_and(|c| c.is_zero()) {
                rem.coeffs.pop();
            }
        }
        let quot_poly = Self::new(var, quot);
        crate::certified!(
            rem.is_zero() || rem.degree() < divisor.degree(),
            "poly div_rem remainder degree must be strictly less than divisor degree"
        );
        // Certify polynomial identity p = q*d + r by evaluating at D + 1 distinct non-root points,
        // where D = max(deg(p), deg(q) + deg(d), deg(r)). Agreement at D + 1 points determines
        // polynomial identity over Q.
        let deg_bound = self
            .degree()
            .unwrap_or(0)
            .max(quot_poly.degree().unwrap_or(0) + divisor.degree().unwrap_or(0))
            .max(rem.degree().unwrap_or(0));
        let needed = deg_bound + 1;
        let pr: Vec<_> = self.coeffs.iter().map(Rational::to_ratio).collect();
        let dr: Vec<_> = divisor.coeffs.iter().map(Rational::to_ratio).collect();
        let qr: Vec<_> = quot_poly.coeffs.iter().map(Rational::to_ratio).collect();
        let rr: Vec<_> = rem.coeffs.iter().map(Rational::to_ratio).collect();
        let mut checked = 0usize;
        let mut k = 0i64;
        while checked < needed {
            let pt = Rational::from_i64(k);
            if !divisor.eval(&pt).is_zero() {
                crate::certified!(
                    crate::school::poly::check_poly_div_rem_at(&pr, &dr, &qr, &rr, &pt.to_ratio()),
                    "poly div_rem failed proved pointwise identity check"
                );
                checked += 1;
            }
            k += 1;
        }
        Ok((quot_poly, rem))
    }

    pub fn monic(&self) -> Result<Self, MathError> {
        match self.leading() {
            None => Ok(self.clone()),
            Some(lead) => {
                let inv = Rational::one().checked_div(lead)?;
                Ok(self.scale(&inv))
            }
        }
    }

    /// Exact monic polynomial GCD over Q.
    pub fn gcd(&self, other: &Self) -> Result<Self, MathError> {
        let var = self.same_var(other)?;
        let mut a = self.clone();
        let mut b = other.clone();
        a.var = var;
        b.var = var;
        while !b.is_zero() {
            let (_, r) = a.div_rem(&b)?;
            a = b;
            b = r;
        }
        a.monic()
    }

    /// Exact symbolic derivative d/d(var).
    pub fn derivative(&self) -> Self {
        if self.coeffs.len() <= 1 {
            return Self::zero(self.var);
        }
        let out = self
            .coeffs
            .iter()
            .enumerate()
            .skip(1)
            .map(|(i, c)| c.clone() * Rational::from_i64(i as i64))
            .collect();
        Self::new(self.var, out)
    }

    /// Exact symbolic antiderivative with constant term 0.
    pub fn antiderivative(&self) -> Result<Self, MathError> {
        if self.is_zero() {
            return Ok(self.clone());
        }
        let mut out = Vec::with_capacity(self.coeffs.len() + 1);
        out.push(Rational::zero());
        for (i, c) in self.coeffs.iter().enumerate() {
            out.push(c.checked_div(&Rational::from_i64((i + 1) as i64))?);
        }
        Ok(Self::new(self.var, out))
    }

    /// Exact evaluation via Horner's method.
    pub fn eval(&self, x: &Rational) -> Rational {
        let mut acc = Rational::zero();
        for c in self.coeffs.iter().rev() {
            acc = acc * x.clone() + c.clone();
        }
        let cs: Vec<_> = self.coeffs.iter().map(Rational::to_ratio).collect();
        crate::certified!(
            crate::school::poly::check_poly_eval(&cs, &x.to_ratio(), &acc.to_ratio()),
            "poly eval failed proved check"
        );
        acc
    }

    /// Exact definite integral from `a` to `b`.
    pub fn definite_integral(&self, a: &Rational, b: &Rational) -> Result<Rational, MathError> {
        let anti = self.antiderivative()?;
        Ok(anti.eval(b) - anti.eval(a))
    }

    pub fn format_latex(&self) -> String {
        if self.is_zero() {
            return "0".to_string();
        }
        let mut out = String::new();
        for (deg, c) in self.coeffs.iter().enumerate().rev() {
            if c.is_zero() {
                continue;
            }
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
            if deg == 0 {
                out.push_str(&abs.format_latex(false));
            } else {
                if !abs.is_one() {
                    out.push_str(&abs.format_latex(false));
                }
                out.push_str(&crate::symbols::show(self.var,true));
                if deg > 1 {
                    out.push_str(&format!("^{{{deg}}}"));
                }
            }
        }
        out
    }
}

impl fmt::Display for Poly {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        if self.is_zero() {
            return f.write_str("0");
        }
        let mut first = true;
        for (deg, c) in self.coeffs.iter().enumerate().rev() {
            if c.is_zero() {
                continue;
            }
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
            if deg == 0 {
                write!(f, "{abs}")?;
            } else {
                if !abs.is_one() {
                    if abs.is_integer() {
                        write!(f, "{abs}")?;
                    } else {
                        write!(f, "({abs})")?;
                    }
                }
                write!(f, "{}", crate::symbols::show(self.var,false))?;
                if deg > 1 {
                    write!(f, "^{deg}")?;
                }
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod exact_root_tests {
    use super::*;

    fn p(coeffs: &[i64]) -> Poly {
        Poly::new('x', coeffs.iter().map(|&c| Rational::from_i64(c)).collect())
    }

    #[test]
    fn a_power_of_a_polynomial_gives_back_its_base() {
        assert_eq!(p(&[1, -2, 1]).exact_root(2), Some(p(&[-1, 1])));
        assert_eq!(p(&[0, 0, 4]).exact_root(2), Some(p(&[0, 2])));
        assert_eq!(p(&[-1, 3, -3, 1]).exact_root(3), Some(p(&[-1, 1])));
        assert_eq!(p(&[1, 0, 2, 0, 1]).exact_root(2), Some(p(&[1, 0, 1])));
        assert_eq!(p(&[0, 0, 0, 0, 1]).exact_root(4), Some(p(&[0, 1])));
        assert_eq!(p(&[1, 0, 1]).exact_root(2), None);
        assert_eq!(p(&[0, 0, 2]).exact_root(2), None);
        assert_eq!(p(&[0, 0, -1]).exact_root(2), None);
        assert_eq!(p(&[0, 1]).exact_root(2), None);
    }
}
