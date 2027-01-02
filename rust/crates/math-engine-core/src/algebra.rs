//! Sparse classroom polynomials over Q. A monomial is a sorted string of
//! normalized letters with multiplicity ("xxy" means x²y). The empty string is a constant.
use crate::{MathError, Poly, Rational as Q, Value};
use num_bigint::BigInt;
use num_integer::Integer;
use num_traits::{One, Zero};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};
use std::fmt;

mod coefficients;
mod factorization;
mod fraction;
mod gcd;
mod several;
pub use coefficients::{Algebraic, Terms};
pub use fraction::Fraction;

type Result<T> = std::result::Result<T, MathError>;
fn bad(s: &str) -> MathError {
    MathError::ParseError(s.into())
}
fn limit() -> MathError {
    MathError::DomainError("Polynomial expansion exceeds the work limit.".into())
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Default)]
pub struct Sparse(#[serde(with = "terms")] BTreeMap<String, Q>);

// Encode monomials with the same portable names as single polynomials.
// Private code points never leave the kernel, including in the WASM report.
mod terms {
    use super::{BTreeMap, Q};
    use crate::symbols;
    use serde::{Deserialize, Deserializer, Serializer};
    pub trait Coefficient {
        fn allowed(&self) -> bool;
    }
    impl Coefficient for Q {
        fn allowed(&self) -> bool {
            !self.is_zero() && self.bits() <= 8192
        }
    }
    impl Coefficient for crate::Exact {
        fn allowed(&self) -> bool {
            !self.is_zero() && self.size_bits() <= 8192
        }
    }
    pub fn serialize<S: Serializer, T: serde::Serialize>(
        map: &BTreeMap<String, T>,
        s: S,
    ) -> Result<S::Ok, S::Error> {
        s.collect_map(map.iter().map(|(key, q)| {
            (
                key.chars()
                    .map(|c| symbols::show(c, false))
                    .collect::<String>(),
                q,
            )
        }))
    }
    pub fn deserialize<'de, D: Deserializer<'de>, T: Deserialize<'de> + Coefficient>(
        d: D,
    ) -> Result<BTreeMap<String, T>, D::Error> {
        let mut map = BTreeMap::new();
        for (key, q) in BTreeMap::<String, T>::deserialize(d)? {
            let k = symbols::normalize(&key)
                .ok_or_else(|| serde::de::Error::custom("Invalid monomial"))?;
            if !k.chars().all(symbols::variable)
                || !k.chars().is_sorted()
                || k.chars().count() > 64
                || !q.allowed()
                || map.len() >= 256
                || map.insert(k, q).is_some()
            {
                return Err(serde::de::Error::custom("Invalid polynomial term"));
            }
        }
        Ok(map)
    }
}

impl Sparse {
    pub fn constant(q: Q) -> Self {
        let mut p = Self::default();
        p.insert(String::new(), q);
        p
    }
    pub fn variable(c: char) -> Self {
        Self(BTreeMap::from([(c.to_string(), Q::one())]))
    }
    fn insert(&mut self, k: String, v: Q) {
        if v.is_zero() {
            return;
        }
        let q = self.0.remove(&k).unwrap_or_else(Q::zero) + v;
        if !q.is_zero() {
            self.0.insert(k, q);
        }
    }
    pub fn from_poly(p: &Poly) -> Self {
        let mut out = Self::default();
        for (i, q) in p.coeffs.iter().enumerate() {
            if !q.is_zero() {
                out.insert(p.var.to_string().repeat(i), q.clone())
            }
        }
        out
    }
    pub fn from_value(v: &Value) -> Result<Self> {
        match v {
            Value::Rational(q) => Ok(Self::constant(q.clone())),
            Value::Poly(p) if p.coeffs.len() <= 65 => Ok(Self::from_poly(p)),
            Value::Multi(p) => Ok(p.clone()),
            Value::Text(s) => Self::read(s),
            _ => Err(bad("Expected a polynomial with rational coefficients.")),
        }
    }
    pub fn univariate(&self, var: char) -> Result<Poly> {
        let mut out = vec![Q::zero(); self.degree() + 1];
        for (k, q) in &self.0 {
            if !k.chars().all(|ch| ch == var) {
                return Err(bad("Use one letter throughout the expression."));
            }
            out[k.chars().count()] = q.clone();
        }
        Ok(Poly::new(var, out))
    }
    pub fn into_value(self, preferred: char) -> Value {
        let letter = self
            .0
            .keys()
            .flat_map(|k| k.chars())
            .next()
            .unwrap_or(preferred);
        match self.univariate(letter) {
            Ok(p) => Value::Poly(p),
            Err(_) => Value::Multi(self),
        }
    }
    pub fn degree_in(&self, var: char) -> usize {
        self.0
            .keys()
            .map(|term| term.matches(var).count())
            .max()
            .unwrap_or(0)
    }
    pub fn term_count(&self) -> usize {
        self.0.len()
    }
    pub fn substitute(&self, values: &BTreeMap<String, Value>) -> Result<Self> {
        let mut names = BTreeMap::new();
        for (name, v) in values {
            let c = crate::symbols::one(name)
                .ok_or_else(|| bad("Use a variable name for a substitution."))?;
            if names.insert(c.to_string(), v.clone()).is_some() {
                return Err(bad("A substitution repeats a variable."));
            }
        }
        let values = &names;
        let mut out = Self::default();
        if values
            .values()
            .any(|value| matches!(value, Value::Poly(_) | Value::Multi(_)))
        {
            // Substitute simultaneously. Swapping x and y must not replace a
            // letter introduced by an earlier substitution a second time.
            let mut work = 0;
            for (name, q) in &self.0 {
                let mut term = Self::constant(q.clone());
                for c in name.chars() {
                    let f = match values.get(&c.to_string()) {
                        Some(v) => Self::from_value(v)?,
                        None => Self::variable(c),
                    };
                    work += term.term_count() * f.term_count() + 1;
                    if work > 16384 {
                        return Err(limit());
                    }
                    term = term.mul(&f)?;
                }
                out = out.add(&term)?;
            }
            return Ok(out);
        }
        for (name, q) in &self.0 {
            let mut factor = q.clone();
            let mut remaining = String::new();
            for c in name.chars() {
                if let Some(v) = values.get(&c.to_string()) {
                    let r = v
                        .as_rational()
                        .ok_or_else(|| bad("Substitution needs numeric values."))?;
                    if factor.bits() + r.bits() > 8192 {
                        return Err(limit());
                    }
                    factor = factor * r.clone();
                } else {
                    remaining.push(c)
                }
            }
            out.insert(remaining, factor)
        }
        out.checked()
    }
    pub fn degree(&self) -> usize {
        self.0.keys().map(|s| s.chars().count()).max().unwrap_or(0)
    }
    pub fn bits(&self) -> u64 {
        self.0.values().map(Q::bits).max().unwrap_or(0) + (self.degree() + self.0.len()) as u64 * 64
    }
    /// The one term of a polynomial of one term: its letters, one for each power, and its number.
    pub(crate) fn single(&self) -> Option<(&str, &Q)> {
        if self.0.len() != 1 {
            return None;
        }
        self.0.iter().next().map(|(k, q)| (k.as_str(), q))
    }
    /// Whether two polynomials are the same, term by term, each coefficient compared by the proved equivalence check.
    pub fn checked_equal(&self, other: &Self) -> bool {
        let mut same = true;
        for k in self.0.keys().chain(other.0.keys()) {
            same &= self.coefficient(k).checked_equiv(&other.coefficient(k));
        }
        same
    }
    pub fn coefficient(&self, k: &str) -> Q {
        self.0.get(k).cloned().unwrap_or_else(Q::zero)
    }
    /// A nonzero constant plus terms of the same sign whose variables all have even exponents never vanishes over R.
    pub fn is_definite_nonzero(&self) -> bool {
        let c = self.coefficient("");
        if c.is_zero() {
            return false;
        }
        let pos = !c.is_negative();
        self.0.iter().all(|(mono, coeff)| {
            !coeff.is_zero() && !coeff.is_negative() == pos && {
                let mut chars = mono.chars().peekable();
                let mut all_even = true;
                while let Some(ch) = chars.next() {
                    let mut run = 1usize;
                    while chars.peek() == Some(&ch) {
                        chars.next();
                        run += 1;
                    }
                    if run % 2 != 0 {
                        all_even = false;
                        break;
                    }
                }
                all_even
            }
        })
    }
    fn checked(self) -> Result<Self> {
        if self.0.len() > 256 || self.degree() > 64 || self.0.values().any(|q| q.bits() > 8192) {
            Err(limit())
        } else {
            Ok(self)
        }
    }
    pub fn add(&self, b: &Self) -> Result<Self> {
        let mut out = self.clone();
        for (k, v) in &b.0 {
            out.insert(k.clone(), v.clone())
        }
        out.checked()
    }
    pub fn neg(&self) -> Self {
        Self(
            self.0
                .iter()
                .map(|(k, v)| (k.clone(), -v.clone()))
                .collect(),
        )
    }
    pub fn mul(&self, b: &Self) -> Result<Self> {
        if self.0.len() * b.0.len() > 4096 || self.degree() + b.degree() > 64 {
            return Err(limit());
        }
        let mut out = Self::default();
        for (key, q) in &self.0 {
            for (right, r) in &b.0 {
                let mut letters = key.chars().chain(right.chars()).collect::<Vec<_>>();
                letters.sort_unstable();
                out.insert(letters.into_iter().collect(), q.clone() * r.clone());
                if out.0.len() > 256 {
                    return Err(limit());
                }
            }
        }
        out.checked()
    }
    pub fn pow(&self, n: u32) -> Result<Self> {
        if n > 64 {
            return Err(bad("exponent must be a small integer"));
        }
        if n == 0 && self.0.is_empty() {
            return Err(bad("0^0 is undefined."));
        }
        let mut p = Self::constant(Q::one());
        for _ in 0..n {
            p = p.mul(self)?;
        }
        Ok(p)
    }
    pub fn scale(&self, q: &Q) -> Result<Self> {
        self.mul(&Self::constant(q.clone()))
    }
    pub fn ratio(&self, b: &Self) -> Option<Q> {
        let (k, leading) = b.0.first_key_value()?;
        let scale = self.0.get(k)?.checked_div(leading).ok()?;
        (&b.scale(&scale).ok()? == self).then_some(scale)
    }
    fn primitive(&self) -> Result<(Self, Q)> {
        let mut n = BigInt::zero();
        let mut d = BigInt::one();
        for q in self.0.values() {
            n = n.gcd(q.numer());
            d = d.lcm(q.denom());
            if d.bits() > 2048 {
                return Err(limit());
            }
        }
        if n.is_zero() {
            return Err(bad("A nonzero polynomial is needed."));
        }
        let mut unit = Q::new(n, d)?;
        if self.ordered()[0].1.is_negative() {
            unit = -unit;
        }
        Ok((self.scale(&Q::one().checked_div(&unit)?)?, unit))
    }
    fn ordered(&self) -> Vec<(&String, &Q)> {
        let mut items = self.0.iter().collect::<Vec<_>>();
        items.sort_by(|a, b| {
            b.0.chars()
                .count()
                .cmp(&a.0.chars().count())
                .then(a.0.cmp(b.0))
        });
        items
    }
    pub fn antiderivative(&self, var: char) -> Result<Self> {
        let mut out = Self::default();
        for (name, q) in &self.0 {
            let power = name.matches(var).count() + 1;
            let mut key = name.clone();
            let index = key.find(|c| c > var).unwrap_or(key.len());
            key.insert(index, var);
            out.insert(key, q.checked_div(&Q::from_i64(power as i64))?);
        }
        out.checked()
    }
    pub fn derivative(&self, var: char) -> Self {
        let mut out = Self::default();
        for (k, q) in &self.0 {
            let n = k.matches(var).count();
            if n > 0 {
                out.insert(k.replacen(var, "", 1), q.clone() * Q::from_i64(n as i64));
            }
        }
        out
    }
    pub fn format(&self, tex: bool) -> String {
        self.written(tex, false)
    }
    /// Written with each number that ends as a decimal written as one, as a line of best fit is: 2.5x + 10. A number
    /// that does not end, as 1/3, is written as a fraction still.
    pub fn format_decimal(&self, tex: bool) -> String {
        self.written(tex, true)
    }
    fn written(&self, tex: bool, decimal: bool) -> String {
        if self.0.is_empty() {
            return "0".into();
        }
        let mut out = String::new();
        for (k, q) in self.ordered() {
            if !out.is_empty() {
                out.push_str(if q.is_negative() { " - " } else { " + " })
            } else if q.is_negative() {
                out.push('-')
            }
            if k.is_empty() || !q.abs().is_one() {
                let size = q.abs();
                out.push_str(&match size.format_decimal() {
                    Ok(text) if decimal && !size.is_integer() => text,
                    _ if tex => size.format_latex(false),
                    _ => size.to_string(),
                })
            }
            // Δ is read with the letter after it, as in Δx, so it comes first: 2Δx and not 2xΔ.
            let mut letters = k.chars().collect::<BTreeSet<_>>().into_iter().collect::<Vec<_>>();
            letters.sort_by_key(|c| *c != 'Δ');
            for ch in letters {
                let symbol = crate::symbols::show(ch, tex);
                if tex
                    && symbol.starts_with(|c: char| c.is_ascii_alphabetic())
                    && out
                        .rsplit_once('\\')
                        .is_some_and(|(_, word)| word.chars().all(|c| c.is_ascii_alphabetic()))
                {
                    out.push(' ')
                }
                out.push_str(&symbol);
                let n = k.matches(ch).count();
                if n > 1 {
                    out.push_str(&if tex && n >= 10 {
                        format!("^{{{n}}}")
                    } else {
                        format!("^{n}")
                    })
                }
            }
        }
        out
    }
    pub fn read(text: &str) -> Result<Self> {
        Ok(parse(text)?.value)
    }
    pub fn read_one(text: &str, var: char) -> Result<Poly> {
        let mut parser = Reader::new(text)?;
        parser.allowed = Some(var);
        parser.finish()?.value.univariate(var)
    }
    pub fn expanded(&self, text: &str) -> bool {
        parse(text).is_ok_and(|x| x.expanded && x.combined && x.value == *self)
    }
    /// Whether text is this written with nothing left to do, factored or not: like terms combined, a fraction in
    /// lowest terms, no term that is 0, no 1 in front and no doubled sign. (2k + 1)π/2 is, and 2π/12 and 0 + πk are not.
    pub fn written_out(&self, text: &str) -> bool {
        parse(text).is_ok_and(|x| x.combined && x.value == *self)
    }
}
impl fmt::Display for Sparse {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.format(false))
    }
}

// Alongside the value, keep just enough information to distinguish writing
// a combined sum from a product. A key is a model of the requested form.
struct Read {
    value: Sparse,
    expanded: bool,
    factors: Vec<(Sparse, u32)>,
    combined: bool,
    coefficient: Option<Q>,
    // Whether it opens with a sign of its own, -5 or (-5) or \frac{-x}{2}: added or taken away, it is a doubled sign.
    signed: bool,
}
impl Read {
    fn term(p: Sparse) -> Self {
        let factors = if p.degree() > 0 {
            vec![(p.clone(), 1)]
        } else {
            vec![]
        };
        let coefficient = (p.degree() == 0).then(|| p.coefficient(""));
        Self {
            value: p,
            expanded: true,
            factors,
            combined: true,
            coefficient,
            signed: false,
        }
    }
}
struct Reader {
    s: Vec<u8>,
    i: usize,
    depth: usize,
    allowed: Option<char>,
}
fn parse(text: &str) -> Result<Read> {
    Reader::new(text)?.finish()
}
impl Reader {
    fn new(text: &str) -> Result<Self> {
        if text.len() > 2048 {
            return Err(limit());
        }
        let mut s = text
            .trim()
            .replace("\\(", "")
            .replace("\\)", "")
            .replace("\\left", "")
            .replace("\\right", "")
            .replace("\\times", "*")
            .replace("\\cdot", "*")
            .replace(['·', '×'], "*")
            .replace('−', "-")
            .replace("\\dfrac", "\\frac")
            .replace("\\tfrac", "\\frac");
        s = crate::symbols::normalize(&s)
            .ok_or_else(|| bad("Unrecognized polynomial notation."))?;
        s.retain(|c| !c.is_whitespace());
        // Braces around a bare exponent are notation. Other groups stay grouped.
        for exp in 0..=64 {
            if !s.contains("^{") {
                break;
            }
            s = s.replace(&format!("^{{{exp}}}"), &format!("^{exp}"));
        }
        Ok(Self {
            s: s.into_bytes(),
            i: 0,
            depth: 0,
            allowed: None,
        })
    }
    fn finish(&mut self) -> Result<Read> {
        let value = self.sum()?;
        if self.i != self.s.len() {
            return Err(bad("Unexpected trailing text in polynomial."));
        }
        Ok(value)
    }
    fn peek(&self) -> u8 {
        self.s.get(self.i).copied().unwrap_or(0)
    }
    fn eat(&mut self, c: u8) -> bool {
        if self.peek() == c {
            self.i += 1;
            true
        } else {
            false
        }
    }
    fn sum(&mut self) -> Result<Read> {
        let mut a = self.product()?;
        let signed = a.signed;
        while matches!(self.peek(), b'+' | b'-') {
            let minus = self.peek() == b'-';
            self.i += 1;
            let b = self.product()?;
            let separate = a.value.0.keys().all(|k| !b.value.0.contains_key(k));
            // What is added or taken away carries no sign of its own: 6x + -5 and 6x + (-5) are not written out.
            let expanded = a.expanded
                && b.expanded
                && a.combined
                && b.combined
                && separate
                && !b.signed
                && a.value.term_count() > 0
                && b.value.term_count() > 0;
            let p = a.value.add(&if minus { b.value.neg() } else { b.value })?;
            a = Read::term(p);
            a.expanded = expanded;
            a.combined = expanded;
        }
        a.signed = signed;
        Ok(a)
    }
    fn product(&mut self) -> Result<Read> {
        let mut a = self.unary()?;
        loop {
            let divide = self.eat(b'/');
            // A number after a bracket multiplies it, as in (2x + 3y)6xy.
            let after_bracket = self.i > 0 && self.s[self.i - 1] == b')' && self.peek().is_ascii_digit();
            if !divide
                && !self.eat(b'*')
                && !after_bracket
                && self.peek().is_ascii()
                && !self.peek().is_ascii_alphabetic()
                && !matches!(self.peek(), b'(' | b'{' | b'\\')
            {
                break;
            }
            let b = self.unary()?;
            if divide {
                a = self.divide(a, b)?;
                continue;
            }
            a.expanded &= b.expanded
                && !b.signed
                && a.value.0.len() <= 1
                && b.value.0.len() <= 1
                && !a
                    .value
                    .0
                    .keys()
                    .any(|k| k.chars().any(|c| b.value.0.keys().any(|m| m.contains(c))));
            // One number at most in front, and not a 1: 2 \cdot 3x, 1x and x \cdot 1 are not written out.
            let one = |r: &Read| r.coefficient.as_ref().is_some_and(|q| q.is_one());
            a.combined &= b.combined && (a.coefficient.is_none() || b.coefficient.is_none()) && !one(&a) && !one(&b);
            a.coefficient = a.coefficient.or(b.coefficient);
            a.value = a.value.mul(&b.value)?;
            a.factors.extend(b.factors);
        }
        Ok(a)
    }
    fn divide(&self, mut a: Read, b: Read) -> Result<Read> {
        if b.value.degree() > 0 {
            return Err(MathError::DomainError("a polynomial cannot retain a variable denominator's excluded values. Use rational(top, bottom), P(top).div(P(bottom)), or solve(\"ratio\", top, bottom, value) to keep the original domain".into()));
        }
        let den = b.value.coefficient("");
        let coefficient = if a.value.term_count() > 1 {
            a.value.primitive()?.1
        } else {
            a.coefficient.clone().unwrap_or_else(Q::one)
        };
        a.combined &= b.combined
            && den.is_integer()
            && den > Q::one()
            && coefficient.is_integer()
            && coefficient.numer().gcd(den.numer()).is_one();
        a.coefficient = Some(coefficient.checked_div(&den)?);
        a.value = a.value.scale(&Q::one().checked_div(&den)?)?;
        a.expanded &= b.expanded;
        Ok(a)
    }
    fn unary(&mut self) -> Result<Read> {
        let mut negative = false;
        let mut signs = 0;
        while matches!(self.peek(), b'+' | b'-') {
            negative ^= self.peek() == b'-';
            signs += 1;
            self.i += 1;
        }
        let bracket = self.peek() == b'(';
        let mut a = self.atom()?;
        a.signed |= signs > 0;
        // Two signs, or a minus in front of a bracket of terms, are left to work out: --x and -(5 - 6x).
        a.expanded &= signs < 2;
        if self.eat(b'^') {
            let start = self.i;
            while self.peek().is_ascii_digit() {
                self.i += 1;
            }
            let n = std::str::from_utf8(&self.s[start..self.i])
                .ok()
                .and_then(|s| s.parse::<u32>().ok())
                .ok_or_else(|| bad("exponent must be a small integer"))?;
            a.combined &= a.expanded && n > 1 && a.value.degree() > 0;
            a.expanded &= a.value.0.len() <= 1
                && (n == 1 || a.value.degree() == 1 && a.value.0.values().all(Q::is_one));
            if n != 1 {
                a.factors = if n > 0 && a.value.degree() > 0 {
                    vec![(a.value.clone(), n)]
                } else {
                    vec![]
                };
            }
            a.value = a.value.pow(n)?;
        }
        if negative {
            a.expanded &= !(bracket && a.value.term_count() > 1);
            a.value = a.value.neg();
        }
        Ok(a)
    }
    fn group(&mut self, close: u8) -> Result<Read> {
        self.depth += 1;
        if self.depth > 32 {
            return Err(limit());
        }
        let a = self.sum()?;
        self.depth -= 1;
        if !self.eat(close) {
            return Err(bad("Missing closing bracket."));
        }
        Ok(a)
    }
    fn atom(&mut self) -> Result<Read> {
        if self.eat(b'(') {
            return self.group(b')');
        }
        if self.eat(b'{') {
            return self.group(b'}');
        }
        if self.s[self.i..].starts_with(b"\\frac{") {
            self.i += 6;
            let a = self.group(b'}')?;
            if !self.eat(b'{') {
                return Err(bad("Missing denominator."));
            }
            let b = self.group(b'}')?;
            return self.divide(a, b);
        }
        if self.peek().is_ascii_alphabetic() || !self.peek().is_ascii() {
            let v = std::str::from_utf8(&self.s[self.i..])
                .ok()
                .and_then(|s| s.chars().next())
                .filter(|c| crate::symbols::variable(*c))
                .ok_or_else(|| bad("Unrecognized polynomial variable."))?;
            if self.allowed.is_some_and(|a| a != v) {
                return Err(bad("Use one letter throughout the expression."));
            }
            self.i += v.len_utf8();
            return Ok(Read::term(Sparse::variable(v)));
        }
        let start = self.i;
        while self.peek().is_ascii_digit() || self.peek() == b'.' {
            self.i += 1;
        }
        if self.i == start || self.i - start > 256 {
            return Err(bad("Expected a number or variable."));
        }
        let digits =
            std::str::from_utf8(&self.s[start..self.i]).map_err(|_| bad("Invalid number."))?;
        Ok(Read::term(Sparse::constant(Q::parse(digits)?)))
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum LineMeeting {
    Unique(crate::Point),
    Parallel,
    Parametric(Value),
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Comparison {
    pub left: Sparse,
    pub op: String,
    pub right: Sparse,
}
impl Comparison {
    pub fn new(left: Sparse, op: &str, right: Sparse) -> Result<Self> {
        let op = match op {
            "=" | "<" | ">" => op,
            "≤" | "<=" => "≤",
            "≥" | ">=" => "≥",
            "≠" | "!=" => "≠",
            _ => return Err(bad("Expected a comparison sign.")),
        };
        if left.add(&right.neg())?.degree() == 0 {
            return Err(bad("Use a relation in at least one variable."));
        }
        Ok(Self {
            left,
            op: op.into(),
            right,
        })
    }
    pub fn solved_for(&self, letter: &str) -> Result<Self> {
        let var = crate::symbols::one(letter).ok_or_else(|| bad("Solve for a single letter."))?;
        let mut p = self.left.add(&self.right.neg())?;
        let q =
            p.0.remove(&var.to_string())
                .filter(|q| !q.is_zero())
                .ok_or_else(|| bad("The variable must have a nonzero constant coefficient."))?;
        if p.degree_in(var) > 0 {
            return Err(bad(
                "The variable must only occur to the first power with a constant coefficient.",
            ));
        }
        let op = if q.is_negative() {
            reverse(&self.op)
        } else {
            &self.op
        };
        Self::new(
            Sparse::variable(var),
            op,
            p.scale(&(-Q::one()).checked_div(&q)?)?,
        )
    }
    pub fn meets(&self, other: &Self) -> Result<crate::Point> {
        let p = self.left.add(&self.right.neg())?;
        let q = other.left.add(&other.right.neg())?;
        if self.op != "=" || other.op != "=" || p.degree() != 1 || q.degree() != 1 {
            return Err(bad("Use two linear equations."));
        }
        let names =
            p.0.keys()
                .chain(q.0.keys())
                .filter(|s| !s.is_empty())
                .collect::<BTreeSet<_>>();
        let names = names.into_iter().collect::<Vec<_>>();
        let [x, y] = names.as_slice() else {
            return Err(bad("The lines must use two letters."));
        };
        // The system's determinant and its solution are held to the proved 2x2 checks.
        let system = crate::Matrix::new(vec![
            vec![p.coefficient(x), p.coefficient(y)],
            vec![q.coefficient(x), q.coefficient(y)],
        ])?;
        if system.det()?.is_zero() {
            return Err(bad("The lines do not meet at a single point."));
        }
        let at = system.solve_linear(&[-p.coefficient(""), -q.coefficient("")])?;
        Ok(crate::Point::new(at[0].clone(), at[1].clone()))
    }
    pub fn meets_general(&self, other: &Self) -> Result<LineMeeting> {
        let p = self.left.add(&self.right.neg())?;
        let q = other.left.add(&other.right.neg())?;
        if self.op != "=" || other.op != "=" || p.degree() != 1 || q.degree() != 1 {
            return Err(bad("Use two linear equations."));
        }
        let names =
            p.0.keys()
                .chain(q.0.keys())
                .filter(|s| !s.is_empty())
                .collect::<BTreeSet<_>>();
        let names = names.into_iter().collect::<Vec<_>>();
        let [x, y] = names.as_slice() else {
            return Err(bad("The lines must use two letters."));
        };
        let system = crate::Matrix::new(vec![
            vec![p.coefficient(x), p.coefficient(y)],
            vec![q.coefficient(x), q.coefficient(y)],
        ])?;
        if !system.det()?.is_zero() {
            return Ok(LineMeeting::Unique(self.meets(other)?));
        }
        let rhs = [-p.coefficient(""), -q.coefficient("")];
        match system.solve_linear_system(&rhs)? {
            crate::matrix::LinearSolution::Unique(at) => {
                Ok(LineMeeting::Unique(crate::Point::new(at[0].clone(), at[1].clone())))
            }
            crate::matrix::LinearSolution::Inconsistent => Ok(LineMeeting::Parallel),
            crate::matrix::LinearSolution::Parametric {
                particular,
                directions,
                ..
            } => Ok(LineMeeting::Parametric(crate::Matrix::parametric_value(
                &particular,
                &directions,
                &[],
            )?)),
        }
    }
    pub fn standard(&self) -> Result<Self> {
        let p = self.left.add(&self.right.neg())?;
        let (mut p, c) = p.primitive()?;
        let b = p.0.remove("").unwrap_or_else(Q::zero);
        Self::new(
            p,
            if c.is_negative() {
                reverse(&self.op)
            } else {
                &self.op
            },
            Sparse::constant(-b),
        )
    }
    pub fn matches(&self, text: &str) -> bool {
        // \left and \right go before the signs are read, so that \left( is not read as \le.
        let mut s = text.replace("\\(", "").replace("\\)", "").replace("\\left", "").replace("\\right", "");
        for (from, to) in [
            ("\\leq", "≤"),
            ("\\geq", "≥"),
            ("\\le", "≤"),
            ("\\ge", "≥"),
            ("\\neq", "≠"),
            ("\\ne", "≠"),
            ("<=", "≤"),
            (">=", "≥"),
            ("!=", "≠"),
        ] {
            s = s.replace(from, to);
        }
        let Some((i, c)) = s.char_indices().find(|(_, c)| "=≤≥<>≠".contains(*c)) else {
            return false;
        };
        let (Ok(left), Ok(right)) = (Sparse::read(&s[..i]), Sparse::read(&s[i + c.len_utf8()..]))
        else {
            // An equation with a letter below a line, d/t = 60 for d = 60t, is this one once the line is cleared.
            let rest = &s[i + c.len_utf8()..];
            return self.op == "="
                && c == '='
                && !rest.contains('=')
                && self.left.add(&self.right.neg()).is_ok_and(|gap| {
                    crate::expression::same_cleared(&Fraction::polynomial(gap), &s[..i], rest)
                });
        };
        let (Ok(a), Ok(b)) = (self.left.add(&self.right.neg()), left.add(&right.neg())) else {
            return false;
        };
        let Some(r) = a.ratio(&b) else { return false };
        let wanted = if r.is_negative() {
            reverse(&self.op)
        } else {
            &self.op
        };
        wanted == c.to_string()
    }
    pub fn format(&self, tex: bool) -> String {
        self.written(tex, false)
    }
    /// Written with each number that ends as a decimal written as one: y = 2.5x + 10.
    pub fn format_decimal(&self, tex: bool) -> String {
        self.written(tex, true)
    }
    fn written(&self, tex: bool, decimal: bool) -> String {
        let op = match (self.op.as_str(), tex) {
            ("≤", true) => "\\le",
            ("≥", true) => "\\ge",
            ("≠", true) => "\\ne",
            _ => &self.op,
        };
        format!("{} {op} {}", self.left.written(tex, decimal), self.right.written(tex, decimal))
    }
}
fn reverse(op: &str) -> &str {
    match op {
        "<" => ">",
        ">" => "<",
        "≤" => "≥",
        "≥" => "≤",
        _ => op,
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Factored {
    value: Sparse,
    pub only_common: bool,
    front: Q,
    factors: Vec<(Sparse, u32)>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    mode: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    extended: Option<Box<factorization::Product>>,
}
impl Factored {
    pub fn new(p: &Poly) -> Result<Self> {
        Self::of(Sparse::from_poly(p), false)
    }
    /// The number in front and each factor with its power.
    pub(crate) fn parts(&self) -> (&Q, &[(Sparse, u32)]) {
        (&self.front, &self.factors)
    }

    pub fn of(value: Sparse, only_common: bool) -> Result<Self> {
        // Past degree 1 no bound is set here: each letter's degree is bounded where it is factored.
        if value.degree() == 0 {
            return Err(bad("Factor a polynomial with a letter in it."));
        }
        let mut factors = Vec::new();
        let mut rest = value.clone();
        let letters = value
            .0
            .keys()
            .flat_map(|s| s.chars())
            .collect::<BTreeSet<_>>();
        for c in letters.iter().copied() {
            let power = rest
                .0
                .keys()
                .map(|s| s.matches(c).count())
                .min()
                .unwrap_or(0);
            if power == 0 {
                continue;
            }
            factors.push((Sparse::variable(c), power as u32));
            rest = Sparse(
                rest.0
                    .into_iter()
                    .map(|(k, v)| (k.replacen(c, "", power), v))
                    .collect(),
            );
        }
        if rest.degree() > 0 {
            let mut parts = vec![];
            if only_common || rest.degree() == 1 {
                parts.push(rest)
            } else {
                parts.extend(rest.factors_in_letters()?)
            }
            for part in parts {
                let (factor, _) = part.primitive()?;
                if let Some((_, n)) = factors.iter_mut().find(|(f, _)| *f == factor) {
                    *n += 1
                } else {
                    factors.push((factor, 1))
                }
            }
        }
        let mut check = Sparse::constant(Q::one());
        for (p, n) in &factors {
            check = check.mul(&p.pow(*n)?)?;
        }
        let front = value
            .ratio(&check)
            .ok_or_else(|| bad("Factors do not reproduce the polynomial."))?;
        if letters.len() == 1 && value.degree() > 0 {
            let var = *letters.iter().next().unwrap();
            let product = check.mul(&Sparse::constant(front.clone()))?;
            let expected = value.univariate(var)?;
            let found = product.univariate(var)?;
            if !Poly::check_poly_equal(&expected, &found) {
                return Err(bad("Factors do not reproduce the polynomial."));
            }
        }
        Ok(Self {
            value,
            only_common,
            front,
            factors,
            mode: None,
            extended: None,
        })
    }
    pub fn mode(&self) -> Option<&str> {
        self.mode.as_deref()
    }
    pub fn value(&self) -> &Sparse {
        &self.value
    }
    pub fn matches(&self, text: &str) -> bool {
        if let Some(p) = &self.extended {
            return p.matches(text, self.mode.as_deref() == Some("complex"));
        }
        let Ok(read) = parse(text) else { return false };
        if !read.combined || read.value != self.value || read.factors.len() != self.factors.len() {
            return false;
        }
        let mut remaining = read.factors;
        for (factor, n) in &self.factors {
            let Some(i) = remaining
                .iter()
                .position(|(f, k)| n == k && (factor == f || factor == &f.neg()))
            else {
                return false;
            };
            remaining.remove(i);
        }
        true
    }
    /// Student factorization check: accepts repeated written-out factors like `(x+1)(x+1)` for `(x+1)^2`,
    /// reordered scalar factors like `(2x+3)6` or `(2x+1)4x^2`, and common-factor form when `mode == Some("common")`,
    /// while still rejecting unfactored/partially factored expressions and unsimplified factors like `(x+1+0)(x+1)`.
    pub fn matches_student(&self, text: &str) -> bool {
        if self.mode.as_deref() == Some("common") && self.extended.is_none() {
            return crate::expression::is_common_factored(text, &self.value);
        }
        if let Some(p) = &self.extended {
            return p.matches_student(text, self.mode.as_deref() == Some("complex"));
        }
        let fallback = || {
            let terms_factors: Vec<(Terms, u32)> = self
                .factors
                .iter()
                .map(|(p, k)| (Terms::from_sparse(p), *k))
                .collect();
            crate::expression::product_matches_student(
                &crate::Exact::rational(self.front.clone()),
                &terms_factors,
                false,
                text,
            )
        };
        let Ok(read) = parse(text) else {
            return fallback();
        };
        if !read.combined || read.value != self.value {
            return fallback();
        }
        // Merge repeated factors up to sign so (x+1)(x+1) and (-1-x)(-x-1) match (x+1)^2.
        let mut merged: Vec<(Sparse, u32)> = Vec::new();
        for (f, k) in read.factors {
            if let Some((_, existing)) = merged.iter_mut().find(|(g, _)| *g == f || *g == f.neg()) {
                *existing = existing.saturating_add(k);
            } else {
                merged.push((f, k));
            }
        }
        if merged.len() != self.factors.len() {
            return fallback();
        }
        for (factor, n) in &self.factors {
            let Some(i) = merged
                .iter()
                .position(|(f, k)| n == k && (factor == f || factor == &f.neg()))
            else {
                return fallback();
            };
            merged.remove(i);
        }
        true
    }
    pub fn format(&self, tex: bool) -> String {
        if let Some(p) = &self.extended {
            return p.format();
        }
        if self.front.is_one() && matches!(self.factors.as_slice(), [(_, 1)]) {
            return self.value.format(tex);
        }
        let mut out = if self.front.is_one() {
            String::new()
        } else if self.front == -Q::one() {
            "-".into()
        } else if tex {
            self.front.format_latex(false)
        } else {
            self.front.to_string()
        };
        for (p, n) in &self.factors {
            let t = p.format(tex);
            if p.0.len() > 1 {
                out.push_str(&format!("({t})"))
            } else {
                out.push_str(&t)
            }
            if *n > 1 {
                out.push_str(&if tex {
                    format!("^{{{n}}}")
                } else {
                    format!("^{n}")
                })
            }
        }
        out
    }
}

impl Sparse {
    /// Substitute a polynomial for one variable, preserving all other letters.
    pub fn replace_letter(&self, var: char, value: &Self) -> Result<Self> {
        let degree = self.degree_in(var);
        if degree > 32 {
            return Err(limit());
        }
        let mut grouped = vec![Self::default(); degree + 1];
        for (k, q) in &self.0 {
            let rest = k.replace(var, "");
            grouped[k.matches(var).count()].insert(rest, q.clone());
        }
        let mut out = Self::default();
        for part in grouped.into_iter().rev() {
            out = out.mul(value)?.add(&part)?
        }
        Ok(out)
    }
    pub fn integer_coefficients(&self) -> bool {
        self.0.values().all(Q::is_integer)
    }
    /// Newton's forward differences give p(i) as a sum of binomial
    /// polynomials. Summing C(i,k) from a to b gives C(b+1,k+1)-C(a,k+1).
    pub fn summed(&self, var: char, a: &Self, b: &Self) -> Result<Self> {
        let d = self.degree_in(var);
        if d > 16 || self.term_count() > 64 || a.degree() > 4 || b.degree() > 4 {
            return Err(limit());
        }
        if a.degree_in(var) > 0
            || b.degree_in(var) > 0
            || !a.integer_coefficients()
            || !b.integer_coefficients()
        {
            return Err(bad("Use integer endpoints independent of the index."));
        }
        let n = |i: i64| Self::constant(Q::from_i64(i));
        let mut row = (0..=d)
            .map(|i| self.replace_letter(var, &n(i as i64)))
            .collect::<Result<Vec<_>>>()?;
        let (mut lo, mut hi) = (n(1), n(1));
        let mut out = Self::default();
        for k in 0..=d as i64 {
            let scale = Q::from_ratio(1, k + 1)?;
            lo = lo.mul(&a.add(&n(-k))?)?.scale(&scale)?;
            hi = hi.mul(&b.add(&n(1 - k))?)?.scale(&scale)?;
            out = out.add(&row[0].mul(&hi.add(&lo.neg())?)?)?;
            row = row
                .windows(2)
                .map(|pair| pair[1].add(&pair[0].neg()))
                .collect::<Result<Vec<_>>>()?;
        }
        Ok(out)
    }
}
