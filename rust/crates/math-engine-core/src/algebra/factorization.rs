//! Factoring beyond rational coefficients. First factor the rational part,
//! then split each distinct component over the requested number system.
use super::{bad, limit, Factored, Result, Terms, Q};
use crate::{solver, Exact};
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub(super) struct Product {
    front: Exact,
    factors: Vec<(Terms, u32)>,
}

impl Factored {
    pub fn bits(&self) -> u64 {
        self.value.bits()
            + self.extended.as_ref().map_or(0, |p| {
                p.front.size_bits() + p.factors.iter().map(|(f, _)| f.bits()).sum::<u64>()
            })
    }
    pub fn complete(value: &Terms, mode: Option<&str>) -> Result<Self> {
        let wide = matches!(mode, Some("reals" | "complex"));
        if mode.is_some() && !wide && mode != Some("gcf") && mode != Some("common") {
            return Err(bad(
                "Use gcf, common, reals or complex when choosing a factorization.",
            ));
        }
        let letters = value.variables();
        if wide && (letters.len() != 1 || (mode == Some("complex") && letters.contains(&'i'))) {
            // Over the reals or the complex numbers, a factor in two letters would put a root beside a letter.
            let named = letters.iter().map(char::to_string).collect::<Vec<_>>().join(" and ");
            return Err(bad(&format!(
                "factored(\"{}\") takes a polynomial in one letter other than i, and this has {named}.",
                mode.unwrap_or_default()
            )));
        }
        let Some((p, scale)) = value.proportional()? else {
            if wide {
                return Err(bad("The coefficients have no common irrational factor."));
            }
            return Self::with_exact_numbers(value, mode);
        };
        let only_common = mode == Some("gcf") || mode == Some("common");
        let mut result = Self::of(p, only_common)?;
        if !wide && scale.as_scalar().is_some_and(|q| q.is_one()) {
            if mode == Some("common") {
                result.mode = Some("common".into());
            }
            return Ok(result);
        }
        let mut product = Product {
            front: scale.mul(&Exact::rational(result.front.clone()))?,
            factors: Vec::new(),
        };
        for (part, k) in &result.factors {
            let degree = part.degree();
            if !wide || degree <= 1 {
                product.factors.push((Terms::from_sparse(part), *k));
                continue;
            }
            let c = *letters.first().ok_or_else(limit)?;
            let poly = part.univariate(c)?;
            let roots = solver::solve_poly(&poly, true)?
                .iter()
                .map(Exact::from_value)
                .collect::<Result<Vec<_>>>()?;
            if roots.len() != degree {
                return Err(bad("Cannot write every factor exactly."));
            }
            let complex = mode == Some("complex");
            if !complex && degree == 2 && roots.iter().all(|r| !r.is_real()) {
                product.factors.push((Terms::from_sparse(part), *k));
                continue;
            }
            let leading = Exact::rational(poly.coeffs[degree].clone());
            product.front = product.front.mul(&leading.pow(*k as i32)?)?;
            let x = Terms::variable(c);
            for r in &roots {
                let factor = if complex || r.is_real() {
                    x.add(&Terms::number(r.neg()))?
                } else {
                    // Each conjugate pair contributes one real quadratic.
                    if r.part(true).sign()?.is_lt() {
                        continue;
                    }
                    let b = r.part(false).mul(&Exact::rational(Q::from_i64(-2)))?;
                    let end = r.mul(&r.conj())?;
                    x.pow(2)?
                        .add(&x.mul(&Terms::number(b))?)?
                        .add(&Terms::number(end))?
                };
                product.factors.push((factor, *k));
            }
        }
        let mut check = Terms::number(product.front.clone());
        for (part, k) in &product.factors {
            check = check.mul(&part.pow(*k)?)?
        }
        if check.add(&value.neg())?.count() != 0 {
            return Err(bad("Factors do not reproduce the original polynomial."));
        }
        result.mode = mode.map(str::to_owned);
        result.extended = Some(Box::new(product));
        Ok(result)
    }
}
impl Factored {
    /// A polynomial whose numbers are not all one number times fractions, as 2πx + 4: what every term holds comes out,
    /// 2(πx + 2). What is left is a factor that cannot be factored where it has a letter to the power 1 whose two
    /// parts share nothing with a letter in it, for a factor of it would go into both parts. Past that it is refused,
    /// as factoring beside a root or π is not worked out here.
    fn with_exact_numbers(value: &Terms, mode: Option<&str>) -> Result<Self> {
        let (front, letters, rest) = value.shared_parts()?;
        let only_common = matches!(mode, Some("gcf" | "common"));
        if !only_common && !rest.variables().iter().any(|&c| rest.degree_in(c) == 1 && apart(&rest, c)) {
            return Err(bad(&format!(
                "Cannot factor {} completely here: it has a root or π beside a letter, and factoring is worked out in \
                 whole numbers and fractions. factored(\"gcf\") takes out what its terms share.",
                rest.format()
            )));
        }
        let mut factors: Vec<(Terms, u32)> = letters.iter().map(|&(c, k)| (Terms::variable(c), k)).collect();
        if rest.degree() > 0 {
            factors.push((rest, 1));
        }
        let product = Product { front, factors };
        let mut check = Terms::number(product.front.clone());
        for (part, k) in &product.factors {
            check = check.mul(&part.pow(*k)?)?;
        }
        if check.add(&value.neg())?.count() != 0 {
            return Err(bad("Factors do not reproduce the original polynomial."));
        }
        Ok(Self {
            // The polynomial has no rational form to keep: the product is the whole of it.
            value: crate::Sparse::default(),
            only_common,
            front: Q::one(),
            factors: Vec::new(),
            mode: mode.map(str::to_owned),
            extended: Some(Box::new(product)),
        })
    }
}

/// Whether the two parts of a polynomial of degree 1 in a letter, what goes with the letter and what does not, share
/// no factor with a letter in it: one is a number, or both are fractions times one number and share none.
fn apart(p: &Terms, c: char) -> bool {
    let (with, without) = (p.coefficient_in(c, 1), p.coefficient_in(c, 0));
    if with.degree() == 0 || without.degree() == 0 {
        return true;
    }
    match (with.proportional(), without.proportional()) {
        (Ok(Some((a, _))), Ok(Some((b, _)))) => a.gcd(&b).is_ok_and(|g| g.degree() == 0),
        _ => false,
    }
}

impl Product {
    pub(super) fn format(&self) -> String {
        let mut out = match self.front.format_latex().as_str() {
            "1" => String::new(),
            "-1" => "-".to_owned(),
            s if self.front.summands().count() > 1 => format!("({s})"),
            s => s.to_owned(),
        };
        for (p, k) in &self.factors {
            let t = p.format();
            if p.count() == 1 || out.is_empty() && self.factors.len() == 1 && *k == 1 {
                if out.ends_with("\\pi") && t.starts_with(|c: char| c.is_ascii_alphabetic()) {
                    out.push(' ')
                }
                out.push_str(&t);
            } else {
                out.push_str(&format!("({t})"))
            }
            if *k > 1 {
                out.push_str(&format!("^{{{k}}}"))
            }
        }
        out
    }
    pub(super) fn matches(&self, s: &str, complex: bool) -> bool {
        crate::expression::same_shape(&self.format(), s)
            || crate::expression::product_matches(&self.front, &self.factors, complex, s)
    }
    pub(super) fn matches_student(&self, s: &str, complex: bool) -> bool {
        crate::expression::same_shape(&self.format(), s)
            || crate::expression::product_matches_student(&self.front, &self.factors, complex, s)
    }
}
