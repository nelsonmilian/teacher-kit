//! Exact, bounded isolation of distinct real roots over the rationals.
//! Endpoints count separately. Repeated roots matter even when the sign never changes.
use crate::{MathError, Poly, Rational};
use std::cmp::Ordering;

pub struct Sturm {
    row: Vec<Poly>,
    pub bound: Rational,
}

fn limit() -> MathError {
    MathError::DomainError("Could not separate all the real roots within the work limit.".into())
}

impl Sturm {
    pub fn new(p: &Poly) -> Result<Self, MathError> {
        if !matches!(p.degree(), Some(1..=16)) || p.coeffs.iter().any(|q| q.bits() > 128) {
            return Err(limit());
        }
        let lead = p.leading().ok_or_else(limit)?.abs();
        let bound = p
            .coeffs
            .iter()
            .map(Rational::abs)
            .max()
            .unwrap_or_else(Rational::zero)
            .checked_div(&lead)?
            + Rational::one();
        let common = p.gcd(&p.derivative())?;
        let simple = p.div_rem(&common)?.0;
        let mut row = vec![simple.clone(), simple.derivative()];
        loop {
            let n = row.len();
            let rem = row[n - 2].div_rem(&row[n - 1])?.1.neg();
            let Some(c) = rem.leading() else { break };
            let next = rem.scale(&Rational::one().checked_div(&c.abs())?);
            if next.coeffs.iter().any(|q| q.bits() > 4096) {
                return Err(limit());
            }
            row.push(next);
        }
        Ok(Self { row, bound })
    }

    fn changes(&self, x: &Rational) -> usize {
        let mut previous = None;
        let mut changes = 0;
        for term in &self.row {
            let q = term.eval(x);
            if q.is_zero() {
                continue;
            }
            let sign = q.is_negative();
            changes += usize::from(previous.is_some_and(|s| s != sign));
            previous = Some(sign);
        }
        changes
    }
    fn open_count(&self, a: &Rational, b: &Rational) -> Result<usize, MathError> {
        self.changes(a)
            .checked_sub(self.changes(b) + usize::from(self.row[0].eval(b).is_zero()))
            .ok_or_else(limit)
    }

    /// Each returned pair either coincides at an exact root, or bounds exactly one
    /// root strictly inside. No sign-change assumption is made about the input.
    pub fn isolate(
        &self,
        a: &Rational,
        b: &Rational,
    ) -> Result<Vec<(Rational, Rational)>, MathError> {
        if a > b || a.bits().max(b.bits()) > 512 {
            return Err(limit());
        }
        let mut out = Vec::new();
        let root = |x: &Rational| self.row[0].eval(x).is_zero();
        if root(a) {
            out.push((a.clone(), a.clone()))
        }
        if a == b {
            return Ok(out);
        }
        if root(b) {
            out.push((b.clone(), b.clone()))
        }
        let mut stack = vec![(a.clone(), b.clone(), self.open_count(a, b)?)];
        let mut steps = 0;
        while let Some((l, r, n)) = stack.pop() {
            if n == 0 {
                continue;
            }
            if n == 1 && !root(&l) && !root(&r) {
                out.push((l, r));
                continue;
            }
            steps += 1;
            if steps > 512 {
                return Err(limit());
            }
            let mid = (l.clone() + r.clone()).checked_div(&Rational::from_i64(2))?;
            let left = self.open_count(&l, &mid)?;
            let hit = root(&mid);
            if hit {
                out.push((mid.clone(), mid.clone()))
            }
            let right = n.checked_sub(left + usize::from(hit)).ok_or_else(limit)?;
            stack.push((l, mid.clone(), left));
            stack.push((mid, r, right));
        }
        out.sort();
        Ok(out)
    }

    /// Round only when the enclosing endpoints agree, checking a rounding boundary
    /// exactly if the root lies on it. A failed proof never becomes a sampled answer.
    pub fn rounded(
        &self,
        a: &Rational,
        b: &Rational,
        places: u32,
    ) -> Result<Vec<Rational>, MathError> {
        if places > 14 {
            return Err(limit());
        }
        self.rounded_to(a, b, &Rational::from_ratio(1, 10_i64.pow(places))?, None)
    }

    pub fn rounded_to(
        &self,
        a: &Rational,
        b: &Rational,
        step: &Rational,
        way: Option<&str>,
    ) -> Result<Vec<Rational>, MathError> {
        if step <= &Rational::zero()
            || step.bits() > 256
            || !matches!(way, None | Some("up" | "down"))
        {
            return Err(MathError::DomainError(
                "Use a small positive step and up, down or nearest by default.".into(),
            ));
        }
        let round = |q: &Rational| -> Result<Rational, MathError> {
            let units = q.checked_div(step)?;
            let n = match way {
                Some("up") => Rational::new(units.ceil(), 1.into())?,
                Some("down") => Rational::new(units.floor(), 1.into())?,
                _ => units.round_places(0)?,
            };
            Ok(n * step.clone())
        };
        let mut out = Vec::new();
        let half = step.checked_div(&Rational::from_i64(2))?;
        for (mut l, mut r) in self.isolate(a, b)? {
            let neg = self.row[0].eval(&l).is_negative();
            let mut steps = 0;
            loop {
                let (x, y) = (round(&l)?, round(&r)?);
                if x == y {
                    out.push(x);
                    break;
                }
                if y.clone() - x.clone() == *step {
                    let tie = match way {
                        Some("up") => x,
                        Some("down") => y,
                        _ => x + half.clone(),
                    };
                    if self.row[0].eval(&tie).is_zero() {
                        out.push(round(&tie)?);
                        break;
                    }
                }
                steps += 1;
                if steps > 256 {
                    return Err(limit());
                }
                let m = (l.clone() + r.clone()).checked_div(&Rational::from_i64(2))?;
                let v = self.row[0].eval(&m);
                if v.is_zero() {
                    out.push(round(&m)?);
                    break;
                }
                if v.is_negative() == neg {
                    l = m
                } else {
                    r = m
                }
            }
        }
        Ok(out)
    }
}

/// Signs attained on a real interval. A point on either side of every root
/// suffices since a polynomial is continuous and has no other sign changes.
pub fn signs(
    p: &Poly,
    low: Option<&Rational>,
    low_in: bool,
    high: Option<&Rational>,
    high_in: bool,
) -> Result<Vec<Ordering>, MathError> {
    let sign = |x: &Rational| p.eval(x).cmp(&Rational::zero());
    if p.degree().unwrap_or(0) == 0 {
        return Ok(vec![sign(&Rational::zero())]);
    }
    let roots = Sturm::new(p)?;
    let a = low.cloned().unwrap_or_else(|| {
        (-roots.bound.clone()).min(high.cloned().unwrap_or_else(Rational::zero) - Rational::one())
    });
    let b = high.cloned().unwrap_or_else(|| {
        roots
            .bound
            .clone()
            .max(low.cloned().unwrap_or_else(Rational::zero) + Rational::one())
    });
    if a == b && low_in && high_in {
        return Ok(vec![sign(&a)]);
    }
    if a >= b {
        return Err(MathError::DomainError(
            "The real interval must be nonempty.".into(),
        ));
    }
    let mut signs = Vec::new();
    let mut last = a.clone();
    for (l, r) in roots.isolate(&a, &b)? {
        if (l != a || low_in) && (r != b || high_in) || l != r {
            signs.push(Ordering::Equal)
        }
        if last < l {
            signs.push(sign(
                &(last + l.clone()).checked_div(&Rational::from_i64(2))?,
            ))
        }
        if l != r {
            signs.extend([sign(&l), sign(&r)])
        }
        last = r;
    }
    if last < b {
        signs.push(sign(&(last + b).checked_div(&Rational::from_i64(2))?))
    }
    Ok(signs)
}
