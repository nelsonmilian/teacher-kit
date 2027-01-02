//! Sparse powers of classroom variables with exact-number coefficients.
//! Use the rational kernel whenever all coefficients are rational, or
//! rational multiples of a common number. No floating point substitutions.
use super::{
    bad, limit, BTreeMap, BTreeSet, BigInt, Fraction, Integer, One, Result, Sparse, Value, Zero, Q,
};
use crate::{Exact, MathError};
use serde::{Deserialize, Serialize};

fn n(i: i64) -> Exact {
    Exact::rational(Q::from_i64(i))
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Default)]
pub struct Terms(#[serde(with = "super::terms")] BTreeMap<String, Exact>);

impl Terms {
    pub fn number(x: Exact) -> Self {
        if x.is_zero() {
            Self::default()
        } else {
            Self(BTreeMap::from([(String::new(), x)]))
        }
    }
    pub fn from_sparse(p: &Sparse) -> Self {
        Self(
            p.0.iter()
                .map(|(k, q)| (k.clone(), Exact::rational(q.clone())))
                .collect(),
        )
    }
    pub fn variable(c: char) -> Self {
        Self::from_sparse(&Sparse::variable(c))
    }
    pub fn rational(&self) -> Option<Sparse> {
        self.0
            .iter()
            .map(|(k, c)| Some((k.clone(), c.as_scalar()?)))
            .collect::<Option<BTreeMap<_, _>>>()
            .map(Sparse)
    }
    pub fn variables(&self) -> BTreeSet<char> {
        self.0.keys().flat_map(|k| k.chars()).collect()
    }
    pub fn is_zero(&self) -> bool {
        self.0.is_empty()
    }
    pub fn count(&self) -> usize {
        self.0.len()
    }
    pub(crate) fn terms(&self) -> impl Iterator<Item = (&str, &Exact)> {
        self.0.iter().map(|(k, c)| (k.as_str(), c))
    }
    pub(crate) fn written_terms(&self) -> usize {
        self.0.values().map(|c| c.summands().count()).sum()
    }
    pub fn degree(&self) -> usize {
        self.0.keys().map(|k| k.chars().count()).max().unwrap_or(0)
    }
    pub fn degree_in(&self, x: char) -> usize {
        self.0
            .keys()
            .map(|k| k.matches(x).count())
            .max()
            .unwrap_or(0)
    }
    pub fn coefficient(&self, k: &str) -> Exact {
        self.0.get(k).cloned().unwrap_or_else(|| n(0))
    }
    pub fn coefficient_in(&self, x: char, i: usize) -> Self {
        Self(
            self.0
                .iter()
                .filter(|(k, _)| k.matches(x).count() == i)
                .map(|(k, c)| (k.replace(x, ""), c.clone()))
                .collect(),
        )
    }
    pub(crate) fn bits(&self) -> u64 {
        self.0
            .iter()
            .map(|(k, x)| x.size_bits() + 64 * (1 + k.chars().count()) as u64)
            .sum()
    }
    fn checked(self) -> Result<Self> {
        if self.count() > 64
            || self.degree() > 32
            || self.bits() > crate::MAX_BITS
            || self.0.values().any(|c| c.size_bits() > 8192)
        {
            return Err(limit());
        }
        Ok(self)
    }
    fn insert(&mut self, k: String, x: Exact) -> Result<()> {
        if x.is_zero() {
            return Ok(());
        }
        let v = if let Some(old) = self.0.remove(&k) {
            old.add(&x)?
        } else {
            x
        };
        if !v.is_zero() {
            self.0.insert(k, v);
        }
        Ok(())
    }
    pub fn add(&self, b: &Self) -> Result<Self> {
        let mut out = self.clone();
        for (k, c) in &b.0 {
            out.insert(k.clone(), c.clone())?
        }
        out.checked()
    }
    pub fn neg(&self) -> Self {
        Self(self.0.iter().map(|(k, c)| (k.clone(), c.neg())).collect())
    }
    pub fn mul(&self, b: &Self) -> Result<Self> {
        if self.count() * b.count() > 1024 || self.degree() + b.degree() > 32 {
            return Err(limit());
        }
        let mut out = Self::default();
        for (k, c) in &self.0 {
            for (t, d) in &b.0 {
                let mut vars = k.chars().chain(t.chars()).collect::<Vec<_>>();
                vars.sort_unstable();
                out.insert(vars.into_iter().collect(), c.mul(d)?)?;
                if out.count() > 64 {
                    return Err(limit());
                }
            }
        }
        out.checked()
    }
    pub fn pow(&self, mut i: u32) -> Result<Self> {
        if i > 32 {
            return Err(limit());
        }
        if i == 0 && self.0.is_empty() {
            return Err(bad("0^0 is undefined."));
        }
        let mut result = Self::number(n(1));
        let mut power = self.clone();
        while i > 0 {
            if i & 1 == 1 {
                result = result.mul(&power)?
            }
            i >>= 1;
            if i > 0 {
                power = power.mul(&power)?
            }
        }
        Ok(result)
    }
    fn scale(&self, c: &Exact) -> Result<Self> {
        self.mul(&Self::number(c.clone()))
    }
    pub(crate) fn divided(&self, c: &Exact) -> Result<Self> {
        if c == &n(1) {
            return Ok(self.clone());
        }
        self.scale(&n(1).div(c)?)
    }
    fn ordered(&self) -> Vec<(&String, &Exact)> {
        let mut list = self.0.iter().collect::<Vec<_>>();
        list.sort_by(|a, b| {
            b.0.chars()
                .count()
                .cmp(&a.0.chars().count())
                .then(a.0.cmp(b.0))
        });
        list
    }
    pub fn leading(&self) -> Exact {
        self.ordered()
            .first()
            .map(|(_, c)| (*c).clone())
            .unwrap_or_else(|| n(0))
    }
    /// What every term holds, taken out: the number, as the fraction that goes into each number of each coefficient
    /// with the sign of the first term and π to the least power each has, and each letter to the least power each
    /// term has; then what is left. 2πx + 4 holds 2, and 2πx^2y + 6π^2xy holds 2π, x and y.
    pub(crate) fn shared_parts(&self) -> Result<(Exact, Vec<(char, u32)>, Self)> {
        let (mut top, mut bottom) = (BigInt::zero(), BigInt::one());
        let mut whole = true;
        for c in self.0.values() {
            whole &= c.written_size().is_some();
            for q in c.scales() {
                top = top.gcd(q.numer());
                bottom = bottom.lcm(q.denom());
            }
        }
        let mut front = if whole && !top.is_zero() { Exact::rational(Q::new(top, bottom)?) } else { n(1) };
        if self.leading().sign()?.is_lt() {
            front = front.neg();
        }
        let mut rest = self.divided(&front)?;
        let pi = Exact::from_value(&Value::Pi(crate::PiExpr::pi()))?;
        for _ in 0..8 {
            if !rest.0.values().all(Exact::pi_in_every_term) {
                break;
            }
            front = front.mul(&pi)?;
            rest = rest.divided(&pi)?;
        }
        let mut letters = Vec::new();
        for c in self.variables() {
            let least = rest.0.keys().map(|k| k.matches(c).count()).min().unwrap_or(0);
            if least > 0 {
                letters.push((c, least as u32));
                rest = Self(rest.0.into_iter().map(|(k, x)| (k.replacen(c, "", least), x)).collect());
            }
        }
        Ok((front, letters, rest))
    }
    /// The polynomial whose k-th power this is, where there is one. Its terms are found from the first, in the order
    /// that multiplying keeps (the highest degree first, then the most of the first letter): the first is the k-th
    /// root of the first term here, and each next one the first term left over k times the first found to the power
    /// k − 1. What is found is taken to the k-th power again, so nothing is taken on trust.
    pub(crate) fn exact_root(&self, k: u32) -> Option<Self> {
        let (key, c) = self.ordered().first().map(|(key, c)| ((*key).clone(), (*c).clone()))?;
        let mut counts = BTreeMap::<char, usize>::new();
        for x in key.chars() {
            *counts.entry(x).or_default() += 1;
        }
        if k < 2 || counts.values().any(|n| n % k as usize != 0) || (k % 2 == 0 && !c.sign().ok()?.is_gt()) {
            return None;
        }
        let first: String = counts.iter().flat_map(|(&x, &n)| std::iter::repeat_n(x, n / k as usize)).collect();
        let top = Self(BTreeMap::from([(first, c.root(k).ok()?)]));
        let times = top.pow(k - 1).ok()?.scale(&n(k as i64)).ok()?;
        let (below, by) = times.ordered().first().map(|(key, c)| ((*key).clone(), (*c).clone()))?;
        let mut found = top;
        for _ in 0..self.count() + 1 {
            let left = self.add(&found.pow(k).ok()?.neg()).ok()?;
            let Some((key, c)) = left.ordered().first().map(|(key, c)| ((*key).clone(), (*c).clone())) else {
                return Some(found);
            };
            // The next term's letters: the first term left's, less those of the first found to the power k − 1.
            let mut letters = key.chars().collect::<Vec<_>>();
            for x in below.chars() {
                let at = letters.iter().position(|&y| y == x)?;
                letters.remove(at);
            }
            let next = Self(BTreeMap::from([(letters.into_iter().collect(), c.div(&by).ok()?)]));
            found = found.add(&next).ok()?;
        }
        None
    }
    /// Factor a common scalar to reach rational coefficients, when possible.
    pub fn proportional(&self) -> Result<Option<(Sparse, Exact)>> {
        if let Some(p) = self.rational() {
            return Ok(Some((p, n(1))));
        }
        let k = self.leading();
        Ok(self.divided(&k)?.rational().map(|p| (p, k)))
    }
    fn div_rem(&self, d: &Self, x: char) -> Result<(Self, Self)> {
        if d.0.is_empty() {
            return Err(MathError::DivisionByZero);
        }
        let (mut q, mut r) = (Self::default(), self.clone());
        let (lead, degree) = (d.leading(), d.degree());
        while !r.0.is_empty() && r.degree() >= degree {
            let old = r.degree();
            let coefficient = r.leading().div(&lead)?;
            let term = Self(BTreeMap::from([(
                x.to_string().repeat(old - degree),
                coefficient,
            )]));
            r = r.add(&term.mul(d)?.neg())?;
            q = q.add(&term)?;
            if r.degree() >= old && !r.0.is_empty() {
                return Err(limit());
            }
        }
        Ok((q, r))
    }
    pub(crate) fn cancel(&self, den: &Self) -> Result<(Self, Self)> {
        if den.degree() == 0 || self.0.is_empty() {
            return Ok((self.divided(&den.leading())?, Self::number(n(1))));
        }
        if let (Some((a, k)), Some((b, l))) = (self.proportional()?, den.proportional()?) {
            let g = a.gcd(&b)?;
            let (a, b) = (a.exact_div(&g)?, b.exact_div(&g)?);
            return Ok((
                Self::from_sparse(&a).scale(&k)?,
                Self::from_sparse(&b).scale(&l)?,
            ));
        }
        let vars = self
            .variables()
            .union(&den.variables())
            .copied()
            .collect::<Vec<_>>();
        if let [x] = vars.as_slice() {
            if self.degree().max(den.degree()) > 12 {
                return Err(limit());
            }
            let (mut a, mut b) = (self.clone(), den.clone());
            while b.degree() > 0 {
                let (_, r) = a.div_rem(&b, *x)?;
                if r.0.is_empty() {
                    return Ok((self.div_rem(&b, *x)?.0, den.div_rem(&b, *x)?.0));
                }
                a = b;
                b = r.divided(&r.leading())?;
            }
        }
        Ok((self.clone(), den.clone()))
    }
    pub fn derivative(&self, x: char) -> Result<Self> {
        let mut p = Self::default();
        for (k, c) in &self.0 {
            let i = k.matches(x).count();
            if i > 0 {
                p.insert(k.replacen(x, "", 1), c.mul(&n(i as i64))?)?
            }
        }
        p.checked()
    }
    pub fn antiderivative(&self, x: char) -> Result<Self> {
        let mut p = Self::default();
        for (k, c) in &self.0 {
            let mut key = k.clone();
            key.insert(k.find(|v| v > x).unwrap_or(k.len()), x);
            p.insert(key, c.div(&n(k.matches(x).count() as i64 + 1))?)?;
        }
        p.checked()
    }
    pub(crate) fn substitute(&self, env: &BTreeMap<char, Self>) -> Result<Self> {
        let mut out = Self::default();
        let mut work = 0;
        for (key, c) in &self.0 {
            let mut term = Self::number(c.clone());
            for x in key.chars() {
                let arg = env.get(&x).cloned().unwrap_or_else(|| Self::variable(x));
                work += 1 + term.count() * arg.count();
                if work > 4096 {
                    return Err(limit());
                }
                term = term.mul(&arg)?;
            }
            out = out.add(&term)?;
        }
        Ok(out)
    }
    pub(crate) fn format(&self) -> String {
        if self.0.is_empty() {
            return "0".into();
        }
        let mut out = String::new();
        for (k, c) in self.ordered() {
            let vars = if k.is_empty() {
                String::new()
            } else {
                Sparse(BTreeMap::from([(k.clone(), Q::one())])).format(true)
            };
            for part in c.summands() {
                let mut a = part.format_latex();
                let negative = a.starts_with('-');
                if negative {
                    a.remove(0);
                }
                if !out.is_empty() {
                    out.push_str(if negative { " - " } else { " + " })
                } else if negative {
                    out.push('-')
                }
                if a != "1" || vars.is_empty() {
                    out.push_str(&a);
                    if a.ends_with("\\pi") && vars.starts_with(|x: char| x.is_ascii_alphabetic()) {
                        out.push(' ')
                    }
                }
                out.push_str(&vars);
            }
        }
        out
    }
}

#[derive(Clone, Debug, Eq, Serialize, Deserialize)]
pub struct Algebraic {
    pub top: Terms,
    pub bottom: Terms,
    pub excluded: Vec<Terms>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub degenerate: Vec<Terms>,
}
impl PartialEq for Algebraic {
    fn eq(&self, other: &Self) -> bool {
        self.top == other.top && self.bottom == other.bottom && self.excluded == other.excluded
    }
}
impl Algebraic {
    pub fn polynomial(p: Terms) -> Self {
        Self {
            top: p,
            bottom: Terms::number(n(1)),
            excluded: vec![],
            degenerate: vec![],
        }
    }
    pub fn from_value(v: &Value) -> Result<Self> {
        if let Value::Algebraic(x) = v {
            return Ok((**x).clone());
        }
        if v.is_number() {
            if !v.is_real_number() {
                return Err(bad("Use real polynomial coefficients."));
            }
            return Ok(Self::polynomial(Terms::number(Exact::from_value(v)?)));
        }
        let f = Fraction::from_value(v)?;
        Self::reduced(
            Terms::from_sparse(&f.top),
            Terms::from_sparse(&f.bottom),
            f.excluded.iter().map(Terms::from_sparse).collect(),
        )
    }
    pub fn bits(&self) -> u64 {
        self.top.bits() + self.bottom.bits() + self.excluded.iter().map(Terms::bits).sum::<u64>()
    }
    pub fn variables(&self) -> BTreeSet<char> {
        self.excluded
            .iter()
            .chain([&self.top, &self.bottom])
            .flat_map(Terms::variables)
            .collect()
    }
    fn reduced(top: Terms, bottom: Terms, excluded: Vec<Terms>) -> Result<Self> {
        if bottom.count() == 0 {
            return Err(MathError::DivisionByZero);
        }
        let mut keep = Vec::new();
        for p in excluded {
            if p.degree() == 0 {
                if p.leading().sign()?.is_eq() {
                    return Err(MathError::DivisionByZero);
                }
            } else {
                let p = p.divided(&p.leading())?;
                if !keep.contains(&p) {
                    keep.push(p)
                }
                if keep.len() > 16 {
                    return Err(limit());
                }
            }
        }
        let (top, bottom) = top.cancel(&bottom)?;
        let scale = bottom.leading();
        let r = Self {
            top: top.divided(&scale)?,
            bottom: bottom.divided(&scale)?,
            excluded: keep,
            degenerate: vec![],
        };
        if r.bits() > crate::MAX_BITS {
            return Err(limit());
        }
        Ok(r)
    }
    pub fn into_value(self) -> Value {
        if self.excluded.is_empty() && self.bottom.degree() == 0 {
            if self.top.degree() == 0 {
                return self.top.leading().into_value();
            }
            if let Some(p) = self.top.rational() {
                return p.into_value('x');
            }
        }
        Value::Algebraic(Box::new(self))
    }
    pub fn as_polynomial(&self) -> Result<&Terms> {
        if self.bottom.degree() != 0 {
            return Err(bad("Use a polynomial with no variable denominator."));
        }
        Ok(&self.top)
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
        let (top, bottom) = match op {
            "+" => (a.mul(&d)?.add(&b.mul(&c)?)?, b.mul(&d)?),
            "-" => (a.mul(&d)?.add(&b.mul(&c)?.neg())?, b.mul(&d)?),
            "*" => (a.mul(&c)?, b.mul(&d)?),
            "/" => {
                excluded.push(c.clone());
                (a.mul(&d)?, b.mul(&c)?)
            }
            _ => return Err(bad("Use arithmetic on two expressions.")),
        };
        Self::reduced(top, bottom, excluded)
    }
    pub fn pow(self, k: i32) -> Result<Self> {
        if k.unsigned_abs() > 32 {
            return Err(limit());
        }
        let Self {
            mut top,
            mut bottom,
            mut excluded,
            ..
        } = self;
        if k <= 0 {
            excluded.push(top.clone())
        }
        if k < 0 {
            std::mem::swap(&mut top, &mut bottom)
        }
        Self::reduced(
            top.pow(k.unsigned_abs())?,
            bottom.pow(k.unsigned_abs())?,
            excluded,
        )
    }
    pub fn at(&self, env: &BTreeMap<String, Value>) -> Result<Self> {
        let mut values = BTreeMap::new();
        for (name, v) in env {
            let c = crate::symbols::one(name)
                .ok_or_else(|| bad("Use a letter for each substitution."))?;
            let f = Self::from_value(v)?;
            if !f.excluded.is_empty() {
                return Err(bad("Substitute a number or polynomial."));
            }
            if values.insert(c, f.as_polynomial()?.clone()).is_some() {
                return Err(bad("A variable is repeated."));
            }
        }
        let excluded = self
            .excluded
            .iter()
            .map(|p| p.substitute(&values))
            .collect::<Result<Vec<_>>>()?;
        Self::reduced(
            self.top.substitute(&values)?,
            self.bottom.substitute(&values)?,
            excluded,
        )
    }
    pub fn derivative(&self, x: char) -> Result<Self> {
        let (a, b) = (&self.top, &self.bottom);
        let top = a
            .derivative(x)?
            .mul(b)?
            .add(&a.mul(&b.derivative(x)?)?.neg())?;
        Self::reduced(top, b.pow(2)?, self.excluded.clone())
    }
    /// Isolate x^d in a formula, leaving the choice of branch to the caller.
    /// If a cancelled denominator depends on x, taking a root before
    /// checking it would be unsafe. Only the linear case can do that.
    pub fn isolate_power(&self, x: char) -> Result<(usize, Self)> {
        let d = self.top.degree_in(x);
        if d <= 1 {
            return Ok((1, self.isolate(x)?));
        }
        if d > 32
            || (1..d).any(|i| self.top.coefficient_in(x, i).count() != 0)
            || self.excluded.iter().any(|p| p.degree_in(x) > 0)
        {
            return Err(bad(
                "Isolate a single power in a formula. Use roots for multiple solutions.",
            ));
        }
        let a = self.top.coefficient_in(x, 0).neg();
        let b = self.top.coefficient_in(x, d);
        let mut keep = self.excluded.clone();
        keep.push(b.clone());
        let mut out = Self::reduced(a, b.clone(), keep)?;
        if self.excluded.is_empty() && b.degree() > 0 && out.bottom.degree() == 0 {
            out.degenerate.push(b.divided(&b.leading())?);
        }
        Ok((d, out))
    }
    pub fn isolate(&self, x: char) -> Result<Self> {
        if self.top.degree_in(x) != 1 {
            return Err(bad("Isolate a letter that occurs to the first power."));
        }
        let a = self.top.coefficient_in(x, 0).neg();
        let b = self.top.coefficient_in(x, 1);
        let mut keep = vec![b.clone()];
        for p in &self.excluded {
            let d = p.degree_in(x);
            if d > 8 {
                return Err(limit());
            }
            let mut val = p.coefficient_in(x, d);
            let mut power = Terms::number(n(1));
            for i in (0..d).rev() {
                power = power.mul(&b)?;
                val = val.mul(&a)?.add(&power.mul(&p.coefficient_in(x, i))?)?;
            }
            keep.push(val)
        }
        let mut out = Self::reduced(a, b.clone(), keep)?;
        if self.excluded.is_empty() && b.degree() > 0 && out.bottom.degree() == 0 {
            out.degenerate.push(b.divided(&b.leading())?);
        }
        Ok(out)
    }
    // Restore a single bar for presentation. Keep ordinary numeric factors
    // beside their letters if the answer is already a polynomial.
    pub fn displayed(&self) -> Result<(Terms, Terms)> {
        let (mut a, mut b) = (self.top.clone(), self.bottom.clone());
        let mut clear = b.degree() > 0;
        for i in 0..=8 {
            let Some(scale) =
                a.0.values()
                    .chain(b.0.values())
                    .map(Exact::denominator)
                    .find(|v| v != &n(1))
            else {
                break;
            };
            if i == 8 {
                return Err(limit());
            }
            a = a.scale(&scale)?;
            b = b.scale(&scale)?;
            clear = true;
        }
        if clear {
            let (mut l, mut g) = (BigInt::one(), BigInt::zero());
            for q in a.0.values().chain(b.0.values()).flat_map(Exact::scales) {
                l = l.lcm(q.denom());
                g = g.gcd(q.numer());
                if l.bits() > 2048 {
                    return Err(limit());
                }
            }
            let scale = Exact::rational(Q::new(l, g)?);
            a = a.scale(&scale)?;
            b = b.scale(&scale)?;
        }
        Ok((a, b))
    }
    pub fn format(&self) -> String {
        let (a, b) = self
            .displayed()
            .unwrap_or_else(|_| (self.top.clone(), self.bottom.clone()));
        if b == Terms::number(n(1)) {
            return a.format();
        }
        format!("\\frac{{{}}}{{{}}}", a.format(), b.format())
    }
    pub fn same_value(&self, b: &Self) -> Result<bool> {
        Ok(self
            .top
            .mul(&b.bottom)?
            .add(&b.top.mul(&self.bottom)?.neg())?
            .count()
            == 0)
    }
    pub fn same_domain(&self, b: &Self) -> bool {
        // A letter the pack says is above zero is never zero: x ≠ 0 is given, and a hole there is no hole.
        let given = |p: &Terms| {
            crate::assume::any()
                && p.count() == 1
                && p.degree() > 0
                && p.terms().next().is_some_and(|(key, _)| key.chars().all(crate::assume::positive))
        };
        let included = |a: &[Terms], items: &[Terms]| {
            a.iter().all(|p| {
                if given(p) || items.contains(p) {
                    return true;
                }
                let Some(p) = p.rational() else { return false };
                crate::expression::included(
                    &p,
                    &items.iter().filter_map(Terms::rational).collect::<Vec<_>>(),
                ) == Some(true)
            })
        };
        included(&self.excluded, &b.excluded) && included(&b.excluded, &self.excluded)
    }
}

impl Terms {
    /// Real roots in increasing order and whether each root changes the sign.
    pub fn zeros(&self, x: char, complex: bool) -> Result<(Vec<Value>, Vec<bool>)> {
        if self.variables().iter().any(|&c| c != x) {
            return Err(bad("Give a polynomial in one variable."));
        }
        let c = self.coefficient("");
        let b = self.coefficient(&x.to_string());
        let a = self.coefficient(&x.to_string().repeat(2));
        match self.degree() {
            0 if c.is_zero() => return Err(bad("Every number is a root of the zero polynomial.")),
            0 => return Ok((vec![], vec![])),
            1 => return Ok((vec![c.neg().div(&b)?.into_value()], vec![true])),
            2 => (),
            // Past degree 2, a number every term holds comes out, and the rest is solved in whole numbers and
            // fractions: πx^3 - 3πx has the roots of x^3 - 3x.
            _ => match self.proportional()? {
                Some((p, _)) => return Self::shared_zeros(&p, x, complex),
                None => {
                    return Err(MathError::DomainError(format!(
                        "Cannot find the roots of {} here: past degree 2 that is worked out in whole numbers and \
                         fractions, and this has a root or π beside a letter that its terms do not all hold. Where \
                         one number multiplies the whole of it, it is taken out first: the roots of πx^3 - 3πx are \
                         those of x^3 - 3x, as (PI * P(\"x\") ^ 3 - 3 * PI * P(\"x\")).roots() gives. For the roots \
                         of this one as decimals, zeros(f, low, high) finds them between two ends: \
                         rounded(zeros(PI * P(\"x\") ^ 3 - P(\"x\"), -2, 2), 0.01) is -0.56, 0, 0.56.",
                        self.format()
                    )))
                }
            },
        }
        let d = b.mul(&b)?.add(&n(-4).mul(&a)?.mul(&c)?)?;
        let center = b.neg().div(&n(2).mul(&a)?)?;
        let sign = d.sign()?;
        if sign.is_eq() {
            return Ok((vec![center.into_value()], vec![false]));
        }
        if sign.is_lt() && !complex {
            return Ok((vec![], vec![]));
        }
        let scale = if a.sign()?.is_lt() { n(-2) } else { n(2) };
        let offset = if sign.is_lt() {
            Exact::complex(&n(0), &d.neg().root(2)?)?
        } else {
            d.root(2)?
        }
        .div(&scale.mul(&a)?)?;
        Ok((
            vec![
                center.add(&offset.neg())?.into_value(),
                center.add(&offset)?.into_value(),
            ],
            vec![true, true],
        ))
    }
    /// The roots of a polynomial in whole numbers and fractions, in increasing order, and whether each changes the
    /// sign: one where the polynomial and an even count of its derivatives are 0 does not.
    fn shared_zeros(p: &Sparse, x: char, complex: bool) -> Result<(Vec<Value>, Vec<bool>)> {
        let roots = crate::solver::solve_poly(&p.univariate(x)?, complex)?;
        if complex {
            return Ok((roots.clone(), vec![true; roots.len()]));
        }
        let p = Self::from_sparse(p);
        let mut flips = Vec::with_capacity(roots.len());
        for root in &roots {
            let at = BTreeMap::from([(x, Self::number(Exact::from_value(root)?))]);
            let (mut times, mut slope) = (0usize, p.clone());
            while times <= p.degree() && slope.substitute(&at)?.0.is_empty() {
                times += 1;
                slope = slope.derivative(x)?;
            }
            flips.push(times % 2 == 1);
        }
        Ok((roots, flips))
    }
    pub fn region(&self, x: char, op: &str) -> Result<crate::Region> {
        let sign = self.leading().sign()?;
        let (roots, flips) = if sign.is_eq() {
            (vec![], vec![])
        } else {
            self.zeros(x, false)?
        };
        crate::Region::signed(x, roots, flips, sign.is_lt(), sign.is_eq(), op)
    }
}
