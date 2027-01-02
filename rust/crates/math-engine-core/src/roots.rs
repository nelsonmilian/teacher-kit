//! Exact, bounded isolation of distinct real roots over the rationals.
//! Endpoints count separately. Repeated roots matter even when the sign never changes.
use crate::{MathError, Poly, Rational};
use std::cmp::Ordering;

pub struct Sturm {
    row: Vec<Poly>,
    pub bound: Rational,
    /// Past degree 16 a Sturm sequence grows too large, and the roots in a stretch are counted by Descartes' rule of
    /// signs. A count of 0 or 1 is exact; a larger one is an upper bound, so each half of the stretch is counted again.
    /// A repeated root never counts down to one, so after 16 halvings the polynomial is counted again with each root
    /// taken once, at most 48 times. Taking them once is slow past degree 16, and so is done only where it is needed.
    descartes: bool,
}

fn limit() -> MathError {
    MathError::DomainError("Could not separate all the real roots within the work limit.".into())
}

/// Each bracket either evaluates to zero at its single point, or has opposite signs at its two
/// endpoints. Both facts are checked with the proved polynomial-evaluation and ordering checkers.
fn certify_brackets(p: &Poly, brackets: &[(Rational, Rational)]) -> bool {
    let coeffs: Vec<_> = p.coeffs.iter().map(Rational::to_ratio).collect();
    let zero = Rational::zero().to_ratio();
    for (l, r) in brackets {
        let fl = p.eval(l).to_ratio();
        let fr = p.eval(r).to_ratio();
        if !crate::school::poly::check_poly_eval(&coeffs, &l.to_ratio(), &fl) {
            return false;
        }
        if !crate::school::poly::check_poly_eval(&coeffs, &r.to_ratio(), &fr) {
            return false;
        }
        if l == r {
            if !crate::school::fraction::check_same(&fl, &zero) {
                return false;
            }
        } else {
            let opposite = (crate::school::order::check_ordering(&fl, &zero, std::cmp::Ordering::Less)
                && crate::school::order::check_ordering(&fr, &zero, std::cmp::Ordering::Greater))
                || (crate::school::order::check_ordering(&fl, &zero, std::cmp::Ordering::Greater)
                    && crate::school::order::check_ordering(&fr, &zero, std::cmp::Ordering::Less));
            if !opposite {
                return false;
            }
        }
    }
    true
}

impl Sturm {
    pub fn new(p: &Poly) -> Result<Self, MathError> {
        if !matches!(p.degree(), Some(1..=64)) || p.coeffs.iter().any(|q| q.bits() > 128) {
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
        if p.degree() > Some(16) {
            return Ok(Self { row: vec![p.clone()], bound, descartes: true });
        }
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
        Ok(Self { row, bound, descartes: false })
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
    pub(crate) fn open_count(&self, a: &Rational, b: &Rational) -> Result<usize, MathError> {
        if self.descartes {
            return self.sign_changes(a, b);
        }
        self.changes(a)
            .checked_sub(self.changes(b) + usize::from(self.row[0].eval(b).is_zero()))
            .ok_or_else(limit)
    }

    /// The sign changes of (1 + t)^n p((a + b t) / (1 + t)), whose positive roots t are the roots of p in (a, b).
    fn sign_changes(&self, a: &Rational, b: &Rational) -> Result<usize, MathError> {
        let p = &self.row[0];
        let n = p.coeffs.len() - 1;
        let (ends, grow) = (Poly::new(p.var, vec![a.clone(), b.clone()]), Poly::new(p.var, vec![Rational::one(), Rational::one()]));
        let mut ups = vec![Poly::constant(p.var, Rational::one())];
        let mut downs = ups.clone();
        for k in 0..n {
            ups.push(ups[k].mul(&ends)?);
            downs.push(downs[k].mul(&grow)?);
        }
        let mut moved = Poly::zero(p.var);
        for (k, c) in p.coeffs.iter().enumerate() {
            moved = moved.add(&ups[k].mul(&downs[n - k])?.scale(c))?;
        }
        if moved.coeffs.iter().any(|q| q.bits() > 4096) {
            return Err(limit());
        }
        let signs: Vec<bool> = moved.coeffs.iter().filter(|q| !q.is_zero()).map(Rational::is_negative).collect();
        Ok(signs.windows(2).filter(|pair| pair[0] != pair[1]).count())
    }

    /// Isolate every distinct real root of the polynomial across all of ℝ,
    /// tighten open brackets to unit-integer width where possible, and certify
    /// completeness (exact count, 1 root per open bracket, 0 in every gap and tail).
    /// Refuses degrees above 16 where completeness is not certified by Sturm.
    pub fn isolate_all_certified(&self) -> Result<Vec<(Rational, Rational)>, MathError> {
        if self.descartes {
            return Err(MathError::DomainError(
                "Cannot certify completeness of real roots above degree 16.".into(),
            ));
        }
        if self.row.last().and_then(Poly::degree) != Some(0) {
            return Err(MathError::DomainError(
                "Cannot certify completeness: Sturm sequence did not terminate at a constant.".into(),
            ));
        }
        let variations = |signs: &[bool]| -> usize {
            signs.windows(2).filter(|w| w[0] != w[1]).count()
        };
        let mut neg_signs = Vec::with_capacity(self.row.len());
        let mut pos_signs = Vec::with_capacity(self.row.len());
        for term in &self.row {
            let deg = term.degree().unwrap_or(0);
            let lead_neg = term.leading().ok_or_else(limit)?.is_negative();
            pos_signs.push(lead_neg);
            neg_signs.push(if deg % 2 == 1 { !lead_neg } else { lead_neg });
        }
        let v_neg_inf = variations(&neg_signs);
        let v_pos_inf = variations(&pos_signs);
        let total = v_neg_inf.checked_sub(v_pos_inf).ok_or_else(limit)?;

        let mut b_int = self.bound.ceil();
        if b_int < num_bigint::BigInt::from(1) {
            b_int = num_bigint::BigInt::from(1);
        }
        let mut bound = Rational::new(b_int, num_bigint::BigInt::from(1))?;
        let mut ok_bound = false;
        for _ in 0..8 {
            let neg_b = -bound.clone();
            if !self.row[0].eval(&neg_b).is_zero()
                && !self.row[0].eval(&bound).is_zero()
                && self.changes(&neg_b) == v_neg_inf
                && self.changes(&bound) == v_pos_inf
            {
                ok_bound = true;
                break;
            }
            bound = bound.clone() * Rational::from_i64(2);
        }
        if !ok_bound {
            return Err(MathError::DomainError(
                "Cannot certify Cauchy bound for complete real root isolation.".into(),
            ));
        }
        let neg_b = -bound.clone();
        let mut brackets = self.brackets(&neg_b, &bound, 512)?;

        // Tighten open brackets to integer endpoints (unit width when possible).
        let one = num_bigint::BigInt::from(1);
        let two = num_bigint::BigInt::from(2);
        for (l, r) in &mut brackets {
            if l == r {
                continue;
            }
            let neg_l = self.row[0].eval(l).is_negative();
            while l.floor() + &one < r.ceil() {
                let lo_i = l.floor() + &one;
                let hi_i = r.ceil() - &one;
                let mut mid_i = (&lo_i + &hi_i) / &two;
                if mid_i < lo_i {
                    mid_i = lo_i;
                } else if mid_i > hi_i {
                    mid_i = hi_i;
                }
                let mid = Rational::new(mid_i, one.clone())?;
                let fm = self.row[0].eval(&mid);
                if fm.is_zero() {
                    *l = mid.clone();
                    *r = mid;
                    break;
                }
                if fm.is_negative() == neg_l {
                    *l = mid;
                } else {
                    *r = mid;
                }
            }
            // If already strictly inside a single unit-integer interval (n, n+1)
            // with opposite endpoint signs and strictly 1 root, canonicalize to (n, n+1).
            if l < r && l.floor() + &one == r.ceil() {
                let lo_snap = Rational::new(l.floor(), one.clone())?;
                let hi_snap = Rational::new(r.ceil(), one.clone())?;
                if &lo_snap < l || &hi_snap > r {
                    let flo = self.row[0].eval(&lo_snap);
                    let fhi = self.row[0].eval(&hi_snap);
                    if !flo.is_zero()
                        && !fhi.is_zero()
                        && flo.is_negative() != fhi.is_negative()
                        && self.open_count(&lo_snap, &hi_snap)? == 1
                    {
                        *l = lo_snap;
                        *r = hi_snap;
                    }
                }
            }
        }
        brackets.sort();

        // Certify completeness across all brackets, gaps, and outer tails.
        if brackets.len() != total {
            return Err(MathError::DomainError(
                "Cannot certify completeness: bracket count does not match Sturm root count.".into(),
            ));
        }
        crate::certified!(
            certify_brackets(&self.row[0], &brackets),
            "certified complete root isolation failed proved bracket check"
        );
        for (l, r) in &brackets {
            if l < r {
                if self.row[0].eval(l).is_zero()
                    || self.row[0].eval(r).is_zero()
                    || self.open_count(l, r)? != 1
                {
                    return Err(MathError::DomainError(
                        "Cannot certify uniqueness of root in isolating interval.".into(),
                    ));
                }
            }
        }
        for pair in brackets.windows(2) {
            let (l1, r1) = &pair[0];
            let (l2, _r2) = &pair[1];
            if r1 > l2 || (l1 == r1 && r1 == l2) {
                return Err(MathError::DomainError(
                    "Cannot certify separation of adjacent isolating intervals.".into(),
                ));
            }
            if r1 < l2 && self.open_count(r1, l2)? != 0 {
                return Err(MathError::DomainError(
                    "Cannot certify absence of roots between isolating intervals.".into(),
                ));
            }
        }
        if brackets.is_empty() {
            if self.open_count(&neg_b, &bound)? != 0 {
                return Err(MathError::DomainError(
                    "Cannot certify absence of real roots.".into(),
                ));
            }
        } else {
            if neg_b < brackets[0].0 && self.open_count(&neg_b, &brackets[0].0)? != 0 {
                return Err(MathError::DomainError(
                    "Cannot certify absence of real roots below the lowest bracket.".into(),
                ));
            }
            let last_hi = &brackets[brackets.len() - 1].1;
            if last_hi < &bound && self.open_count(last_hi, &bound)? != 0 {
                return Err(MathError::DomainError(
                    "Cannot certify absence of real roots above the highest bracket.".into(),
                ));
            }
        }
        Ok(brackets)
    }

    /// Each returned pair either coincides at an exact root, or bounds exactly one
    /// root strictly inside. No sign-change assumption is made about the input.
    pub fn isolate(
        &self,
        a: &Rational,
        b: &Rational,
    ) -> Result<Vec<(Rational, Rational)>, MathError> {
        Ok(self.isolated(a, b)?.0)
    }

    /// The brackets, and the polynomial whose sign says which side of each root a point is on.
    fn isolated(&self, a: &Rational, b: &Rational) -> Result<(Vec<(Rational, Rational)>, Poly), MathError> {
        let (brackets, sign) = match self.brackets(a, b, if self.descartes { 16 } else { 512 }) {
            Err(stuck) if self.descartes => {
                let p = &self.row[0];
                let simple = p.div_rem(&p.gcd(&p.derivative())?)?.0;
                if simple.degree() == p.degree() {
                    return Err(stuck);
                }
                let once = Sturm::new(&simple)?;
                (once.brackets(a, b, if once.descartes { 48 } else { 512 })?, once.row[0].clone())
            }
            found => (found?, self.row[0].clone()),
        };
        crate::certified!(
            certify_brackets(&sign, &brackets),
            "root isolation failed proved bracket check"
        );
        Ok((brackets, sign))
    }

    fn brackets(
        &self,
        a: &Rational,
        b: &Rational,
        most: usize,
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
            if steps > most {
                return Err(limit());
            }
            let mid = (l.clone() + r.clone()).checked_div(&Rational::from_i64(2))?;
            let left = self.open_count(&l, &mid)?;
            let hit = root(&mid);
            if hit {
                out.push((mid.clone(), mid.clone()))
            }
            let right = if self.descartes {
                self.open_count(&mid, &r)?
            } else {
                n.checked_sub(left + usize::from(hit)).ok_or_else(limit)?
            };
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
        let (found, sign) = self.isolated(a, b)?;
        for (mut l, mut r) in found {
            let neg = sign.eval(&l).is_negative();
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
                    if sign.eval(&tie).is_zero() {
                        out.push(round(&tie)?);
                        break;
                    }
                }
                steps += 1;
                if steps > 256 {
                    return Err(limit());
                }
                let m = (l.clone() + r.clone()).checked_div(&Rational::from_i64(2))?;
                let v = sign.eval(&m);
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
