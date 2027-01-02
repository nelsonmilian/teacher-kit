//! Polynomial fractions for computation. Keep factors that exclude inputs
//! even after cancellation or division by a fraction.
use crate::{Function, MathError, Poly, Rational as Q, Value};
type Result<T> = std::result::Result<T, MathError>;
fn bad() -> MathError {
    MathError::DomainError("Expected a bounded rational function of one variable.".into())
}
fn check(p: &Poly) -> Result<()> {
    if p.degree().unwrap_or(0) > 32 || p.coeffs.iter().any(|q| q.bits() > 512) {
        return Err(bad());
    }
    Ok(())
}
fn common(a: &Poly, b: &Poly) -> Result<Poly> {
    // Bound coefficient growth in Euclid's algorithm.
    let (mut a, mut b) = (a.clone(), b.clone());
    while !b.is_zero() {
        let (_, r) = a.div_rem(&b)?;
        a = b;
        b = if r.is_zero() { r } else { r.monic()? };
        if b.coeffs.iter().any(|q| q.bits() > 2048) {
            return Err(bad());
        }
    }
    a.monic()
}
#[derive(Clone)]
pub struct Quotient {
    pub top: Poly,
    pub bottom: Poly,
    pub excluded: Vec<Poly>,
}
impl Quotient {
    pub fn polynomial(mut p: Poly, letter: char) -> Result<Self> {
        if p.degree().unwrap_or(0) == 0 {
            p.var = letter
        }
        if p.var != letter {
            return Err(bad());
        }
        check(&p)?;
        Ok(Self {
            top: p,
            bottom: Poly::constant(letter, Q::one()),
            excluded: Vec::new(),
        })
    }
    pub fn from_value(v: &Value, letter: char) -> Result<Self> {
        Self::from_value_inner(v, letter, true)
    }
    fn from_value_raw(v: &Value, letter: char) -> Result<Self> {
        Self::from_value_inner(v, letter, false)
    }
    fn from_value_inner(v: &Value, letter: char, reject_positive: bool) -> Result<Self> {
        match v {
            Value::Poly(p) => Self::polynomial(p.clone(), letter),
            Value::Rational(q) => Self::polynomial(Poly::constant(letter, q.clone()), letter),
            Value::Function(t) => {
                if reject_positive {
                    Self::expression(t, letter)
                } else {
                    Self::expression_raw(t, letter)
                }
            }
            Value::Fraction(f) => {
                let top = f.top.univariate(letter)?;
                let bottom = f.bottom.univariate(letter)?;
                let excluded = f
                    .excluded
                    .iter()
                    .map(|p| p.univariate(letter))
                    .collect::<Result<Vec<_>>>()?;
                check(&top)?;
                check(&bottom)?;
                for h in &excluded {
                    check(h)?
                }
                let k = Q::one().checked_div(bottom.leading().ok_or_else(bad)?)?;
                Ok(Self {
                    top: top.scale(&k),
                    bottom: bottom.scale(&k),
                    excluded,
                })
            }
            _ => Err(bad()),
        }
    }
    pub fn expression(t: &Function, letter: char) -> Result<Self> {
        if t.has_positive() {
            return Err(bad());
        }
        Self::expression_inner(t, letter, true)
    }
    pub(crate) fn expression_raw(t: &Function, letter: char) -> Result<Self> {
        Self::expression_inner(t, letter, false)
    }
    fn expression_inner(t: &Function, letter: char, reject_positive: bool) -> Result<Self> {
        if t.op == "identity" && t.args.len() == 1 {
            return Self::from_value_inner(&t.args[0], letter, reject_positive);
        }
        if t.op == "neg" && t.args.len() == 1 {
            let mut v = Self::from_value_inner(&t.args[0], letter, reject_positive)?;
            v.top = v.top.neg();
            return Ok(v);
        }
        let [left, right] = t.args.as_slice() else {
            return Err(bad());
        };
        let a = if reject_positive {
            Self::from_value(left, letter)?
        } else {
            Self::from_value_raw(left, letter)?
        };
        if t.op == "^" {
            use num_traits::ToPrimitive;
            let n = right
                .as_rational()
                .filter(|q| q.is_integer())
                .and_then(|q| q.numer().to_i32())
                .ok_or_else(bad)?;
            return a.pow(n);
        }
        let b = if reject_positive {
            Self::from_value(right, letter)?
        } else {
            Self::from_value_raw(right, letter)?
        };
        a.combine(&t.op, b)
    }
    pub fn pow(mut self, n: i32) -> Result<Self> {
        if n.unsigned_abs() > 32 {
            return Err(bad());
        }
        if n <= 0 {
            if self.top.is_zero() {
                return Err(MathError::DivisionByZero);
            }
            if self.top.degree().unwrap_or(0) > 0 {
                self.excluded.push(self.top.clone())
            }
        }
        let var = self.top.var;
        let mut r = Self::polynomial(Poly::constant(var, Q::one()), var)?;
        let excluded = std::mem::take(&mut self.excluded);
        if n < 0 {
            std::mem::swap(&mut self.top, &mut self.bottom)
        }
        for _ in 0..n.unsigned_abs() {
            r = r.combine("*", self.clone())?
        }
        r.excluded = excluded;
        Ok(r)
    }
    pub fn combine(self, op: &str, other: Self) -> Result<Self> {
        let Self {
            top: a,
            bottom: b,
            mut excluded,
        } = self;
        let Self {
            top: c,
            bottom: d,
            excluded: ex,
        } = other;
        excluded.extend(ex);
        let (top, bottom) = match op {
            "+" => (a.mul(&d)?.add(&b.mul(&c)?)?, b.mul(&d)?),
            "-" => (a.mul(&d)?.sub(&b.mul(&c)?)?, b.mul(&d)?),
            "*" => (a.mul(&c)?, b.mul(&d)?),
            "/" => {
                if c.is_zero() {
                    return Err(MathError::DivisionByZero);
                }
                if c.degree().unwrap_or(0) > 0 {
                    excluded.push(c.clone())
                }
                (a.mul(&d)?, b.mul(&c)?)
            }
            _ => return Err(bad()),
        };
        check(&top)?;
        check(&bottom)?;
        if excluded.len() > 32 {
            return Err(bad());
        }
        let g = common(&top, &bottom)?;
        let p = top.div_rem(&g)?.0;
        let q = bottom.div_rem(&g)?.0;
        let scale = Q::one().checked_div(q.leading().ok_or_else(bad)?)?;
        let reduced_top = p.scale(&scale);
        let reduced_bottom = q.scale(&scale);
        check(&reduced_top)?;
        check(&reduced_bottom)?;
        // Certify rational-expression identity top * reduced_bottom == reduced_top * bottom
        // at D + 1 distinct non-pole points (where D bounds the cross-product polynomial degree).
        let deg_bound = (top.degree().unwrap_or(0) + reduced_bottom.degree().unwrap_or(0))
            .max(reduced_top.degree().unwrap_or(0) + bottom.degree().unwrap_or(0));
        let needed = deg_bound + 1;
        let n1: Vec<_> = top.coeffs.iter().map(Q::to_ratio).collect();
        let d1: Vec<_> = bottom.coeffs.iter().map(Q::to_ratio).collect();
        let n2: Vec<_> = reduced_top.coeffs.iter().map(Q::to_ratio).collect();
        let d2: Vec<_> = reduced_bottom.coeffs.iter().map(Q::to_ratio).collect();
        let mut checked = 0usize;
        let mut k = 0i64;
        while checked < needed {
            let pt = Q::from_i64(k);
            if !bottom.eval(&pt).is_zero() && !reduced_bottom.eval(&pt).is_zero() {
                crate::certified!(
                    crate::school::poly::check_rational_expr_at(&n1, &d1, &n2, &d2, &pt.to_ratio()),
                    "quotient reduction failed proved rational-expression identity check"
                );
                checked += 1;
            }
            k += 1;
        }
        Ok(Self {
            top: reduced_top,
            bottom: reduced_bottom,
            excluded,
        })
    }
    pub fn format(&self) -> String {
        if let Ok(r) = crate::Fraction::from_quotient(self) {
            return r.format();
        }
        if self.bottom.degree() == Some(0) {
            return self.top.format_latex();
        }
        format!(
            "\\frac{{{}}}{{{}}}",
            self.top.format_latex(),
            self.bottom.format_latex()
        )
    }
    pub fn matches(&self, text: &str) -> bool {
        crate::Fraction::from_quotient(self).is_ok_and(|r| r.matches(text))
    }
}

impl Quotient {
    /// Integrate a polynomial part and a logarithmic derivative. For a
    /// quadratic denominator, completing the square leaves one reciprocal
    /// whose primitive is rational, an arctangent, or a log of a ratio.
    pub fn definite_integral(&self, a: &Q, b: &Q) -> Result<Option<Value>> {
        use crate::{roots::signs, Exact};
        let (lo, hi) = if a <= b { (a, b) } else { (b, a) };
        for divisor in self.excluded.iter().chain([&self.bottom]) {
            if signs(divisor, Some(lo), true, Some(hi), true)?.contains(&std::cmp::Ordering::Equal)
            {
                return Err(MathError::DomainError(
                    "The integration interval includes an excluded input.".into(),
                ));
            }
        }
        if a == b {
            return Ok(Some(Value::Rational(Q::zero())));
        }
        let (p, rem) = self.top.div_rem(&self.bottom)?;
        let mut value = Exact::rational(p.definite_integral(a, b)?);
        if rem.is_zero() {
            return Ok(Some(value.into_value()));
        }
        let slope = self.bottom.derivative();
        let (k, rest) = rem.div_rem(&slope)?;
        if k.degree().unwrap_or(0) > 0 {
            return Ok(None);
        }
        if let Some(c) = k.leading() {
            let ratio = self
                .bottom
                .eval(b)
                .abs()
                .checked_div(&self.bottom.eval(a).abs())?;
            value = value.add(&Exact::rational(c.clone()).mul(&Exact::rational(ratio).ln()?)?)?;
        }
        if rest.is_zero() {
            return Ok(Some(value.into_value()));
        }
        if self.bottom.degree() != Some(2) || rest.degree() != Some(0) {
            return Ok(None);
        }
        let p = &self.bottom.coeffs;
        let two = Exact::rational(Q::from_i64(2));
        let delta = Q::from_i64(4) * p[2].clone() * p[0].clone() - p[1].clone() * p[1].clone();
        let start = Exact::rational(slope.eval(a));
        let end = Exact::rational(slope.eval(b));
        let area = if delta.is_zero() {
            two.div(&start)?.add(&two.div(&end)?.neg())?
        } else {
            let root = Exact::rational(delta.abs()).root(2)?;
            if delta.is_negative() {
                // No root lies between the bounds, so both ratios have
                // the same sign. Their quotient is strictly positive.
                let ratio = |u: &Exact| u.add(&root.neg())?.div(&u.add(&root)?);
                ratio(&end)?.div(&ratio(&start)?)?.ln()?.div(&root)?
            } else {
                let angle = |u: &Exact| -> Result<Exact> {
                    let x = u.div(&root)?.into_value();
                    Exact::from_value(&Value::Pi(crate::trig::inverse_angle("atan", &x)?))
                };
                let (Ok(l), Ok(r)) = (angle(&start), angle(&end)) else {
                    return Ok(None);
                };
                r.add(&l.neg())?.mul(&two)?.div(&root)?
            }
        };
        Ok(Some(
            value
                .add(&area.mul(&Exact::rational(rest.coeffs[0].clone()))?)?
                .into_value(),
        ))
    }
}

/// One nonzero term (numerator / factor^power) of a proper fraction.
#[derive(Clone, Debug)]
pub struct PartialTerm {
    pub numerator: Poly,
    pub factor: Poly,
    pub power: usize,
}

impl Quotient {
    /// Solve the coefficient identity after clearing denominators. Each
    /// copy of a repeated factor contributes a new power to the basis.
    pub fn partial_fractions(&self) -> Result<(Poly, Vec<PartialTerm>)> {
        let (whole, rest) = self.top.div_rem(&self.bottom)?;
        if rest.is_zero() {
            return Ok((whole, vec![]));
        }
        let n = self.bottom.degree().ok_or_else(bad)?;
        if n > 8 || rest.coeffs.iter().any(|c| c.bits() > 128) {
            return Err(bad());
        }
        let mut terms: Vec<PartialTerm> = vec![];
        let mut columns = vec![];
        let var = rest.var;
        for part in crate::solver::rational_parts(&self.bottom)? {
            let factor = part.monic()?;
            let power = 1 + terms.iter().filter(|term| term.factor == factor).count();
            let mut basis = self.bottom.clone();
            for _ in 0..power {
                let (q, r) = basis.div_rem(&factor)?;
                if !r.is_zero() {
                    return Err(bad());
                }
                basis = q;
            }
            for _ in 0..factor.degree().ok_or_else(bad)? {
                check(&basis)?;
                columns.push(basis.clone());
                basis = basis.mul(&Poly::variable(var))?;
            }
            terms.push(PartialTerm {
                numerator: Poly::zero(var),
                factor,
                power,
            });
        }
        if columns.len() != n {
            return Err(bad());
        }
        let coefficient = |p: &Poly, i| p.coeffs.get(i).cloned().unwrap_or_else(Q::zero);
        let matrix = crate::Matrix::new(
            (0..n)
                .map(|i| columns.iter().map(|p| coefficient(p, i)).collect())
                .collect(),
        )?;
        let rhs: Vec<_> = (0..n).map(|i| coefficient(&rest, i)).collect();
        let solution = matrix.solve_linear(&rhs)?;
        let mut sum = Poly::zero(var);
        for (basis, c) in columns.iter().zip(&solution) {
            if c.bits() > 512 {
                return Err(bad());
            }
            sum = sum.add(&basis.scale(c))?;
        }
        if sum != rest {
            return Err(bad());
        }
        let mut values = solution.into_iter();
        for term in &mut terms {
            term.numerator = Poly::new(
                var,
                values
                    .by_ref()
                    .take(term.factor.degree().ok_or_else(bad)?)
                    .collect(),
            );
        }
        terms.retain(|t| !t.numerator.is_zero());
        Ok((whole, terms))
    }
}
