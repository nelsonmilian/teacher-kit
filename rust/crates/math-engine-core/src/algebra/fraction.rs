//! Rational expressions in several variables. The displayed numerator and
//! denominator are coprime. Substitution also checks every original divisor.
use super::{bad, limit, BTreeMap, BTreeSet, BigInt, Integer, One, Result, Sparse, Value, Zero, Q};
use crate::{MathError, Quotient};
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Eq, Serialize, Deserialize)]
pub struct Fraction {
    pub top: Sparse,
    pub bottom: Sparse,
    pub excluded: Vec<Sparse>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub degenerate: Vec<Sparse>,
}

impl PartialEq for Fraction {
    fn eq(&self, other: &Self) -> bool {
        self.top == other.top && self.bottom == other.bottom && self.excluded == other.excluded
    }
}

fn one() -> Sparse {
    Sparse::constant(Q::one())
}
fn restrictions(items: impl IntoIterator<Item = Sparse>) -> Result<Vec<Sparse>> {
    let mut keep = Vec::new();
    for p in items {
        if p.0.is_empty() {
            return Err(MathError::DivisionByZero);
        }
        if p.degree() == 0 {
            continue;
        }
        let (p, _) = p.primitive()?;
        if !keep.contains(&p) {
            if keep.len() >= 32 {
                return Err(limit());
            }
            keep.push(p);
        }
    }
    Ok(keep)
}

impl Fraction {
    pub fn polynomial(p: Sparse) -> Self {
        Self {
            top: p,
            bottom: one(),
            excluded: vec![],
            degenerate: vec![],
        }
    }
    pub fn from_value(v: &Value) -> Result<Self> {
        match v {
            Value::Fraction(r) => Ok((**r).clone()),
            Value::Function(f) => Self::from_quotient(
                &f.quotient()
                    .ok_or_else(|| bad("Use a rational expression."))?,
            ),
            _ => Ok(Self::polynomial(Sparse::from_value(v)?)),
        }
    }
    pub fn from_quotient(q: &Quotient) -> Result<Self> {
        Self::integer_pair(
            Sparse::from_poly(&q.top),
            Sparse::from_poly(&q.bottom),
            q.excluded.iter().map(Sparse::from_poly).collect(),
        )
    }
    // One common numeric scale for *both* polynomials, positive denominator
    // leading term and no fractions nested inside the displayed fraction.
    fn integer_pair(a: Sparse, b: Sparse, excluded: Vec<Sparse>) -> Result<Self> {
        if b.0.is_empty() {
            return Err(MathError::DivisionByZero);
        }
        let mut g = BigInt::zero();
        let mut l = BigInt::one();
        for c in a.0.values().chain(b.0.values()) {
            g = g.gcd(c.numer());
            l = l.lcm(c.denom());
            if l.bits() > 4096 {
                return Err(limit());
            }
        }
        let mut k = Q::new(l, g)?;
        if b.ordered()[0].1.is_negative() {
            k = -k
        }
        let item = Self {
            top: a.scale(&k)?,
            bottom: b.scale(&k)?,
            excluded: restrictions(excluded)?,
            degenerate: vec![],
        };
        if item.bits() > crate::MAX_BITS {
            return Err(limit());
        }
        Ok(item)
    }
    fn reduced(a: Sparse, b: Sparse, mut excluded: Vec<Sparse>) -> Result<Self> {
        if b.0.is_empty() {
            return Err(MathError::DivisionByZero);
        }
        if b.degree() > 0 && excluded.is_empty() {
            excluded.push(b.clone())
        }
        let common = a.gcd(&b)?;
        Self::integer_pair(a.exact_div(&common)?, b.exact_div(&common)?, excluded)
    }
    pub fn bits(&self) -> u64 {
        self.top.bits() + self.bottom.bits() + self.excluded.iter().map(Sparse::bits).sum::<u64>()
    }
    pub fn variables(&self) -> BTreeSet<char> {
        self.excluded
            .iter()
            .chain([&self.top, &self.bottom])
            .flat_map(Sparse::variables)
            .collect()
    }
    pub fn as_polynomial(&self) -> Result<Sparse> {
        if self.bottom.degree() != 0 {
            return Err(bad("This fraction has a variable denominator."));
        }
        self.top
            .scale(&Q::one().checked_div(&self.bottom.coefficient(""))?)
    }
    pub fn into_value(self) -> Result<Value> {
        if self.excluded.is_empty() && self.bottom.degree() == 0 {
            let p = self.as_polynomial()?;
            if p.degree() == 0 {
                return Ok(Value::Rational(p.coefficient("")));
            }
            return Ok(p.into_value('x'));
        }
        Ok(Value::Fraction(Box::new(self)))
    }
    pub fn neg(mut self) -> Self {
        self.top = self.top.neg();
        self
    }
    pub fn combine(self, op: &str, rhs: Self) -> Result<Self> {
        let Self {
            top: a,
            bottom: b,
            mut excluded,
            ..
        } = self;
        let Self {
            top: c,
            bottom: d,
            excluded: other,
            ..
        } = rhs;
        excluded.extend(other);
        let (num, den) = match op {
            "+" => (a.mul(&d)?.add(&b.mul(&c)?)?, b.mul(&d)?),
            "-" => (a.mul(&d)?.add(&b.mul(&c)?.neg())?, b.mul(&d)?),
            "*" => (a.mul(&c)?, b.mul(&d)?),
            "/" => {
                if c.0.is_empty() {
                    return Err(MathError::DivisionByZero);
                }
                if c.degree() > 0 {
                    excluded.push(c.clone())
                }
                (a.mul(&d)?, b.mul(&c)?)
            }
            _ => return Err(bad("Use arithmetic on a rational expression.")),
        };
        Self::reduced(num, den, excluded)
    }
    pub fn pow(self, n: i32) -> Result<Self> {
        if n.unsigned_abs() > 32 {
            return Err(limit());
        }
        let Self {
            top: a,
            bottom: b,
            mut excluded,
            ..
        } = self;
        if n <= 0 {
            excluded.push(a.clone())
        }
        let (a, b) = if n < 0 { (b, a) } else { (a, b) };
        Self::integer_pair(a.pow(n.unsigned_abs())?, b.pow(n.unsigned_abs())?, excluded)
    }
    pub fn derivative(&self, c: char) -> Result<Self> {
        let (a, b) = (&self.top, &self.bottom);
        let top = a
            .derivative(c)
            .mul(b)?
            .add(&a.mul(&b.derivative(c))?.neg())?;
        Self::reduced(top, b.pow(2)?, self.excluded.clone())
    }
    pub fn at(&self, values: &BTreeMap<String, Value>) -> Result<Self> {
        let excluded = self
            .excluded
            .iter()
            .map(|p| p.substitute(values))
            .collect::<Result<Vec<_>>>()?;
        let excluded = restrictions(excluded)?;
        Self::reduced(
            self.top.substitute(values)?,
            self.bottom.substitute(values)?,
            excluded,
        )
    }
    // Linear in the requested letter. Any other letters are parameters.
    // Substitute into every original restriction before accepting the answer.
    pub fn isolate(&self, c: char) -> Result<Self> {
        if self.top.degree_in(c) != 1 {
            return Err(bad(
                "Isolate a letter occurring to the first power. Use solve for multiple roots.",
            ));
        }
        let a = self.top.coefficient_in(c, 0).neg();
        let b = self.top.coefficient_in(c, 1);
        let mut keep = vec![b.clone()];
        for p in &self.excluded {
            let d = p.degree_in(c);
            if d > 16 {
                return Err(limit());
            }
            let mut out = p.coefficient_in(c, d);
            let mut power = one();
            for i in (0..d).rev() {
                power = power.mul(&b)?;
                out = out.mul(&a)?.add(&power.mul(&p.coefficient_in(c, i))?)?;
            }
            if out.0.is_empty() {
                return Err(bad(
                    "The isolated value makes an original denominator zero.",
                ));
            }
            keep.push(out)
        }
        let mut out = Self::reduced(a, b.clone(), keep)?;
        if self.excluded.is_empty() && b.degree() > 0 && out.bottom.degree() == 0 {
            out.degenerate = restrictions([b])?;
        }
        Ok(out)
    }
    pub fn format(&self) -> String {
        let a = self.top.format(true);
        if self.bottom == one() {
            return a;
        }
        format!("\\frac{{{a}}}{{{}}}", self.bottom.format(true))
    }
    pub fn equivalent(&self, b: &Self) -> bool {
        use crate::expression::included;
        self.top == b.top
            && self.bottom == b.bottom
            && b.excluded
                .iter()
                .all(|p| included(p, &self.excluded) == Some(true))
            && self
                .excluded
                .iter()
                .all(|p| included(p, &b.excluded) == Some(true))
    }
    pub fn matches(&self, s: &str) -> bool {
        if self.bottom.degree() == 0 && self.as_polynomial().is_ok_and(|p| p.expanded(s)) {
            return true;
        }
        crate::expression::proper_fraction(s, &self.top, &self.bottom)
    }
}
