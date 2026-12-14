//! Exact cancellation in Q[x, y, …]. Run Euclid on primitive parts in
//! one variable and compute their contents recursively in fewer variables.
use super::{bad, limit, Result, Sparse, Q};

use std::collections::BTreeSet;

// Charge for terms touched (including large rational coefficients), across
// every recursive call and pseudo-division in one operation. The usual term,
// degree and coefficient bounds also apply to all intermediate polynomials.
struct Budget(usize);
impl Budget {
    fn charge(&mut self, p: &Sparse, n: usize) -> Result<()> {
        let cost = 1 + (p.bits() as usize / 64 + 1) * n;
        self.0 = self.0.checked_sub(cost).ok_or_else(limit)?;
        Ok(())
    }
    fn product(&mut self, a: &Sparse, b: &Sparse) -> Result<Sparse> {
        self.charge(a, b.term_count())?;
        self.charge(b, a.term_count())?;
        a.mul(b)
    }
    fn divide(&mut self, a: &Sparse, b: &Sparse) -> Result<Sparse> {
        let &(lead, den) = b
            .ordered()
            .first()
            .ok_or(crate::MathError::DivisionByZero)?;
        self.charge(a, 1)?;
        if lead.is_empty() {
            return a.scale(&Q::one().checked_div(den)?);
        }
        let mut rem = a.clone();
        let mut quotient = Sparse::default();
        // Graded lexicographic order is compatible with multiplication.
        // Each subtraction must remove the current leading monomial.
        while !rem.0.is_empty() {
            self.charge(&rem, 1)?;
            let (term, c) = rem.ordered()[0];
            let mut rest = term.clone();
            for x in lead.chars() {
                let i = rest
                    .find(x)
                    .ok_or_else(|| bad("This polynomial division has a remainder."))?;
                rest.remove(i);
            }
            let mut factor = Sparse::default();
            factor.insert(rest, c.checked_div(den)?);
            quotient = quotient.add(&factor)?;
            rem = rem.add(&self.product(&factor, b)?.neg())?;
        }
        if self.product(&quotient, b)? != *a {
            return Err(bad("Could not verify polynomial division."));
        }
        Ok(quotient)
    }

    // The GCD of the coefficients, and the polynomial left after removing
    // that content. Its coefficients do not contain the chosen variable.
    fn split(&mut self, p: Sparse, x: char, depth: usize) -> Result<(Sparse, Sparse)> {
        let d = p.degree_in(x);
        let mut cs = vec![Sparse::default(); d + 1];
        for (term, c) in &p.0 {
            cs[term.matches(x).count()].insert(term.replace(x, ""), c.clone())
        }
        let mut content = Sparse::default();
        for q in cs.into_iter().filter(|q| !q.0.is_empty()) {
            content = self.gcd(&content, &q, depth + 1)?;
            if content.degree() == 0 {
                return Ok((content, p));
            }
        }
        let part = self.divide(&p, &content)?;
        Ok((content, part))
    }
    fn gcd(&mut self, a: &Sparse, b: &Sparse, depth: usize) -> Result<Sparse> {
        self.charge(a, 1)?;
        self.charge(b, 1)?;
        if a.0.is_empty() {
            return b.monic();
        }
        if b.0.is_empty() || a == b {
            return a.monic();
        }
        if a.degree() == 0 || b.degree() == 0 {
            return Ok(Sparse::constant(Q::one()));
        }
        if depth >= 12 {
            return Err(limit());
        }
        // A variable missing from one operand costs only a content GCD.
        // Otherwise pick a low-degree main variable to keep coefficients small.
        let names = a
            .variables()
            .union(&b.variables())
            .copied()
            .collect::<Vec<_>>();
        if names.len() > 12 {
            return Err(limit());
        }
        let x = names
            .into_iter()
            .min_by_key(|&v| {
                let (i, j) = (a.degree_in(v), b.degree_in(v));
                (i.min(j), i.max(j))
            })
            .ok_or_else(limit)?;
        let (ca, mut u) = self.split(a.monic()?, x, depth)?;
        let (cb, mut v) = self.split(b.monic()?, x, depth)?;
        let content = self.gcd(&ca, &cb, depth + 1)?;
        if u.degree_in(x) < v.degree_in(x) {
            std::mem::swap(&mut u, &mut v)
        }
        while v.degree_in(x) > 0 {
            let d = v.degree_in(x);
            let lead = v.coefficient_in(x, d);
            // Multiplication by the leading coefficient avoids division over
            // rational functions. Remove scalar content to keep numbers small.
            while !u.0.is_empty() && u.degree_in(x) >= d {
                let n = u.degree_in(x);
                let shift = Sparse::variable(x).pow((n - d) as u32)?;
                let scale = self.product(&shift, &u.coefficient_in(x, n))?;
                u = self
                    .product(&u, &lead)?
                    .add(&self.product(&v, &scale)?.neg())?
                    .monic()?;
                if u.degree_in(x) >= n {
                    return Err(limit());
                }
            }
            if u.0.is_empty() {
                return self.product(&v, &content)?.monic();
            }
            let (_, r) = self.split(u, x, depth)?;
            u = v;
            v = r;
        }
        Ok(content)
    }
}
impl Sparse {
    pub fn variables(&self) -> BTreeSet<char> {
        self.0.keys().flat_map(|k| k.chars()).collect()
    }
    pub fn coefficient_in(&self, var: char, power: usize) -> Self {
        let mut out = Self::default();
        for (k, q) in &self.0 {
            if k.matches(var).count() == power {
                out.insert(k.replace(var, ""), q.clone())
            }
        }
        out
    }
    fn monic(&self) -> Result<Self> {
        if let Some(&(_, q)) = self.ordered().first() {
            if !q.is_one() {
                return self.scale(&Q::one().checked_div(q)?);
            }
        }
        Ok(self.clone())
    }
    pub fn exact_div(&self, den: &Self) -> Result<Self> {
        Budget(100_000).divide(self, den)
    }
    pub fn gcd(&self, b: &Self) -> Result<Self> {
        Budget(100_000).gcd(self, b, 0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn p(s: &str) -> Sparse {
        Sparse::read(s).unwrap()
    }
    #[test]
    fn common_factors_and_cofactors() {
        for (a, b, common, l, r) in [
            ("a^2b-ab^2", "a^2-b^2", "a-b", "ab", "a+b"),
            (
                "ac+bc+a+b",
                "(c^2-1)(a+b)^2",
                "(a+b)(c+1)",
                "1",
                "(a+b)(c-1)",
            ),
            ("x^2-y^2", "(x-y)^2", "x-y", "x+y", "x-y"),
            ("x^2h+xh^2", "h", "h", "x^2+xh", "1"),
            ("0", "y-x", "x-y", "0", "-1"),
            ("0", "-7", "1", "0", "-7"),
            ("6", "-4", "1", "6", "-4"),
            ("y^2-x^2", "(y-x)^2", "x-y", "-x-y", "x-y"),
            (
                "(ab+cd)(ac-bd)",
                "(ab+cd)(ad+bc)",
                "ab+cd",
                "ac-bd",
                "ad+bc",
            ),
            (
                "(a+b+c+d+e)(a-b)",
                "(a+b+c+d+e)(c-d)",
                "a+b+c+d+e",
                "a-b",
                "c-d",
            ),
            ("α^2-β^2", "(α-β)^2", "α-β", "α+β", "α-β"),
            ("x_1^2-x_2^2", "x_1-x_2", "x_1-x_2", "x_1+x_2", "1"),
            ("(2x+3y)^2/2", "2x+3y", "x+3y/2", "2x+3y", "2"),
            ("x^2+y^2", "x-y", "1", "x^2+y^2", "x-y"),
            (
                "(xy+z)(x-z)(x+y)",
                "(z+xy)(y+x)(x+1)",
                "(xy+z)(x+y)",
                "x-z",
                "x+1",
            ),
        ] {
            let (x, y, g) = (p(a), p(b), p(common));
            assert_eq!(x.gcd(&y).unwrap(), g, "{a}, {b}");
            assert_eq!(y.gcd(&x).unwrap(), g);
            assert_eq!(x.exact_div(&g).unwrap(), p(l));
            assert_eq!(y.exact_div(&g).unwrap(), p(r));
        }
        assert_eq!(p("0").gcd(&p("0")).unwrap(), p("0"));
        assert!(p("1").exact_div(&p("0")).is_err());
        assert!(p("0").exact_div(&p("0")).is_err());
        assert!(p("x^2+y^2").exact_div(&p("x-y")).is_err());
        assert_eq!(p("6").exact_div(&p("-4")).unwrap(), p("-3/2"));
    }
}
