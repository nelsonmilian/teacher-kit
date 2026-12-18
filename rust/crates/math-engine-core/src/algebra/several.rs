//! Factoring in several letters over the rationals, each way exact. Letters that always come together are read as
//! one; terms that share one degree are read with the last letter set to 1, and each factor is made whole again; what
//! a letter's coefficients share is a factor (grouping), and a polynomial of degree 1 in a letter whose two parts
//! share nothing has none; otherwise each letter after the first is read as a power of the first (Kronecker's way),
//! the polynomial is factored in that one letter, and each product of those factors, read back into the letters, is
//! tried by dividing. One too large for that has no factor where, with the other letters set to whole numbers, what is
//! left in one letter has none.
use super::{bad, Result, Sparse, Q};
use crate::{solver, Poly};
use num_integer::Integer;

/// The most the polynomial in one letter that Kronecker's way reads it as is factored at.
const MOST_DEGREE: usize = 160;

/// Read as one letter, the polynomial would pass the degree the factoring in one letter proves its factors in, and
/// no setting of its other letters showed it has no factor.
const TOO_LARGE: &str = "This polynomial has too many letters, or too high a power of them, to be factored: read as \
                         one letter, it would pass degree 160, and it could not be shown to have no factor.";

impl Sparse {
    /// The factors of a polynomial no letter divides, each as often as it divides it, each up to a number.
    pub(super) fn factors_in_letters(&self) -> Result<Vec<Sparse>> {
        let letters = self.variables().into_iter().collect::<Vec<_>>();
        match letters.as_slice() {
            [] => Ok(Vec::new()),
            [x] => Ok(solver::rational_parts(&self.univariate(*x)?)?.iter().map(Sparse::from_poly).collect()),
            _ => match self.merged(&letters)? {
                Some(found) => Ok(found),
                None => match self.dehomogenized(&letters)? {
                    Some(found) => Ok(found),
                    None => match self.grouped(&letters)? {
                        Some(found) => Ok(found),
                        None => self.kronecker(&letters),
                    },
                },
            },
        }
    }

    /// Two letters that always come together, each to its own share of one power, as x^2y^2 - 9a^2: the polynomial
    /// is one in a letter fewer, and each of its factors is read back, and factored again if it comes apart there.
    fn merged(&self, letters: &[char]) -> Result<Option<Vec<Sparse>>> {
        for (i, &first) in letters.iter().enumerate() {
            for &second in &letters[i + 1..] {
                let mut share = None;
                let together = self.0.keys().all(|k| {
                    let (one, two) = (k.matches(first).count(), k.matches(second).count());
                    if one == 0 || two == 0 {
                        return one == 0 && two == 0;
                    }
                    let most = one.gcd(&two);
                    let &mut (a, b) = share.get_or_insert((one / most, two / most));
                    one * b == two * a
                });
                let Some((a, b)) = share.filter(|_| together) else { continue };
                let mut merged = Sparse::default();
                for (k, q) in &self.0 {
                    let power = k.matches(first).count() / a;
                    let kept = k.chars().filter(|&c| c != first && c != second);
                    merged.insert(sorted(kept.chain(std::iter::repeat_n(first, power))), q.clone());
                }
                let both = Sparse::variable(first).pow(a as u32)?.mul(&Sparse::variable(second).pow(b as u32)?)?;
                let mut out = Vec::new();
                for factor in merged.factors_in_letters()? {
                    let read = factor.replace_letter(first, &both)?;
                    // u - v is x^2 - y^2 read back, which comes apart.
                    if read.ratio(self).is_some() {
                        out.push(read)
                    } else {
                        out.extend(read.factors_in_letters()?)
                    }
                }
                return Ok(Some(out));
            }
        }
        Ok(None)
    }

    /// Terms that share one degree, as a^2 + 2ab + b^2: with its last letter set to 1 the polynomial has the same
    /// factors, each made whole again with that letter to its own degree.
    fn dehomogenized(&self, letters: &[char]) -> Result<Option<Vec<Sparse>>> {
        let degree = self.degree();
        if self.0.keys().any(|k| k.chars().count() != degree) {
            return Ok(None);
        }
        let last = letters[letters.len() - 1];
        let mut one = Sparse::default();
        for (k, q) in &self.0 {
            one.insert(k.replace(last, ""), q.clone());
        }
        let mut out = Vec::new();
        for factor in one.factors_in_letters()? {
            let degree = factor.degree();
            let mut whole = Sparse::default();
            for (k, q) in &factor.0 {
                whole.insert(sorted(k.chars().chain(std::iter::repeat_n(last, degree - k.chars().count()))), q.clone());
            }
            out.push(whole);
        }
        Ok(Some(out))
    }

    /// A letter's coefficients, each a polynomial in the other letters: what they all share is a factor, as grouping
    /// finds a^2x + a^2y - b^2x - b^2y is (a^2 - b^2)(x + y), and the rest is factored again. A polynomial of degree 1
    /// in a letter whose two parts share nothing has no factor, for one factor would hold no such letter and so go into
    /// both parts. A letter whose shared part could not be worked out within the work limit says nothing.
    fn grouped(&self, letters: &[char]) -> Result<Option<Vec<Sparse>>> {
        for &c in letters {
            let degree = self.degree_in(c);
            let Some(shared) = self.content_in(c) else { continue };
            if shared.degree() > 0 {
                let mut out = self.exact_div(&shared)?.factors_in_letters()?;
                out.extend(shared.factors_in_letters()?);
                return Ok(Some(out));
            }
            if degree == 1 {
                return Ok(Some(vec![self.clone()]));
            }
        }
        Ok(None)
    }

    /// What every coefficient of a letter shares, a polynomial in the other letters; `None` past the work limit.
    fn content_in(&self, c: char) -> Option<Sparse> {
        let mut shared = Sparse::default();
        for k in 0..=self.degree_in(c) {
            let part = self.coefficient_in(c, k);
            if part.0.is_empty() {
                continue;
            }
            shared = shared.gcd(&part).ok()?;
            if shared.degree() == 0 {
                break;
            }
        }
        Some(shared)
    }

    /// Whether, with every letter but one set to a small whole number, what is left in that one letter has no factor,
    /// keeps its degree, and the polynomial shares nothing across that letter's coefficients. Then the polynomial has
    /// no factor: a factor would hold that letter, as nothing goes into every coefficient, and set to the numbers it
    /// would keep a degree of it, as the first coefficient does not vanish there, so it would be a factor of what is
    /// left. The numbers are only a way to find such a setting; what is left is proved to have no factor exactly.
    fn irreducible_at_numbers(&self, letters: &[char]) -> Result<bool> {
        for &x in letters {
            if self.content_in(x).is_none_or(|shared| shared.degree() > 0) {
                continue;
            }
            let degree = self.degree_in(x);
            for attempt in 0..6i64 {
                let at = |c: char| {
                    let j = letters.iter().position(|&l| l == c).unwrap_or(0) as i64;
                    Q::from_i64((attempt * 7 + j * 3) % 11 - 5)
                };
                let mut coeffs = vec![Q::zero(); degree + 1];
                for (k, q) in &self.0 {
                    let mut value = q.clone();
                    for c in k.chars().filter(|&c| c != x) {
                        value = value * at(c);
                    }
                    coeffs[k.matches(x).count()] = coeffs[k.matches(x).count()].clone() + value;
                }
                let one = Poly::new(x, coeffs);
                if one.degree() != Some(degree) {
                    continue;
                }
                if solver::has_no_factor(&one) {
                    return Ok(true);
                }
            }
        }
        Ok(false)
    }

    /// Each letter after the first read as a power of the first, high enough that no two terms land on one power: a
    /// factor in the letters is then a factor in the one letter. Each product of the factors found there is read back
    /// into the letters and tried by dividing, the lowest degree first, so what divides does not come apart.
    fn kronecker(&self, letters: &[char]) -> Result<Vec<Sparse>> {
        let sizes = letters.iter().map(|&c| self.degree_in(c) + 1).collect::<Vec<_>>();
        let mut places = vec![1usize];
        for size in &sizes[..sizes.len() - 1] {
            places.push(places[places.len() - 1] * size);
        }
        let total = places[places.len() - 1] * sizes[sizes.len() - 1];
        if total > MOST_DEGREE + 1 {
            return if self.irreducible_at_numbers(letters)? { Ok(vec![self.clone()]) } else { Err(bad(TOO_LARGE)) };
        }
        let mut coeffs = vec![Q::zero(); total];
        for (k, q) in &self.0 {
            coeffs[letters.iter().zip(&places).map(|(&c, place)| k.matches(c).count() * place).sum::<usize>()] = q.clone();
        }
        let back = |p: &Poly| {
            let mut out = Sparse::default();
            for (at, q) in p.coeffs.iter().enumerate() {
                let powers = letters.iter().zip(places.iter().zip(&sizes));
                out.insert(sorted(powers.flat_map(|(&c, (place, size))| std::iter::repeat_n(c, at / place % size))), q.clone());
            }
            out
        };
        let mut single: Vec<(Poly, u32)> = Vec::new();
        for p in solver::rational_parts(&Poly::new(letters[0], coeffs))? {
            let p = p.monic()?;
            match single.iter_mut().find(|(f, _)| *f == p) {
                Some((_, n)) => *n += 1,
                None => single.push((p, 1)),
            }
        }
        // Every choice of how many of each to take.
        let mut choices = vec![Vec::new()];
        for &(_, n) in &single {
            choices = choices
                .into_iter()
                .flat_map(|chosen: Vec<u32>| (0..=n).map(move |k| [chosen.as_slice(), &[k]].concat()))
                .collect();
            if choices.len() > 60_000 {
                return Err(bad(TOO_LARGE));
            }
        }
        let degree_of = |chosen: &[u32]| {
            chosen.iter().zip(&single).map(|(&k, (p, _))| k as usize * p.degree().unwrap_or(0)).sum::<usize>()
        };
        choices.sort_by_key(|chosen| degree_of(chosen));
        let mut left = single.iter().map(|&(_, n)| n).collect::<Vec<_>>();
        let (mut rest, mut out) = (self.clone(), Vec::new());
        for chosen in choices {
            if degree_of(&chosen) == 0 || rest.degree() == 0 || chosen.iter().zip(&left).any(|(k, l)| k > l) {
                continue;
            }
            let mut product = Poly::constant(letters[0], Q::one());
            for (&k, (p, _)) in chosen.iter().zip(&single) {
                for _ in 0..k {
                    product = product.mul(p)?;
                }
            }
            let factor = back(&product);
            let mut times = 0;
            while let Ok(quotient) = rest.exact_div(&factor) {
                (rest, times) = (quotient, times + 1);
            }
            for (l, &k) in left.iter_mut().zip(&chosen) {
                *l = l.checked_sub(k * times).ok_or_else(|| bad("Could not factor this polynomial in its letters."))?;
            }
            out.extend(std::iter::repeat_n(factor, times as usize));
        }
        // Every factor in the one letter has gone into one in the letters, or nothing is handed back.
        if rest.degree() > 0 || left.iter().any(|&l| l != 0) {
            return Err(bad("Could not factor this polynomial in its letters."));
        }
        Ok(out)
    }
}

/// A term's letters, one for each power, in the order a term keeps them.
fn sorted(letters: impl Iterator<Item = char>) -> String {
    let mut letters = letters.collect::<Vec<_>>();
    letters.sort_unstable();
    letters.into_iter().collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn p(s: &str) -> Sparse {
        Sparse::read(s).unwrap()
    }

    /// The factors multiply back to the polynomial, and each is one of those named.
    #[track_caller]
    fn factors_into(poly: &str, named: &[&str]) {
        let found = p(poly).factors_in_letters().unwrap();
        let mut product = Sparse::constant(Q::one());
        for f in &found {
            product = product.mul(f).unwrap();
        }
        assert!(product.ratio(&p(poly)).is_some(), "{poly}: {found:?}");
        assert_eq!(found.len(), named.len(), "{poly}: {found:?}");
        for f in &found {
            assert!(named.iter().any(|n| f.ratio(&p(n)).is_some()), "{poly}: {f:?} is none of {named:?}");
        }
    }

    #[test]
    fn letters_that_always_come_together_are_one() {
        factors_into("x^2y^2 - 16a^2b^2", &["xy + 4ab", "xy - 4ab"]);
        // Read back, a factor can come apart again.
        factors_into("x^4 - y^4", &["x - y", "x + y", "x^2 + y^2"]);
    }

    #[test]
    fn terms_of_one_degree_are_factored_with_a_letter_set_to_one() {
        factors_into("a^2 + b^2 + c^2 + 2ab + 2bc + 2ac", &["a + b + c", "a + b + c"]);
        factors_into("3ax + 6ay - 2bx - 4by", &["3a - 2b", "x + 2y"]);
        factors_into("x^2 - 5xy + 6y^2", &["x - 2y", "x - 3y"]);
    }

    #[test]
    fn any_other_is_read_in_one_letter_and_its_factors_tried() {
        factors_into("xy + 2x + 3y + 6", &["x + 3", "y + 2"]);
        factors_into("x^2y + xy^2 + x + y", &["x + y", "xy + 1"]);
        factors_into("x^2 + y + 1", &["x^2 + y + 1"]);
    }

    #[test]
    fn what_a_letters_coefficients_share_is_a_factor() {
        factors_into("a^2x + a^2y - b^2x - b^2y", &["a - b", "a + b", "x + y"]);
        factors_into("x^2y^3 + y^3 + x^2 + 1", &["x^2 + 1", "y + 1", "y^2 - y + 1"]);
        // Of degree 1 in a letter, with nothing its two parts share: no factor.
        factors_into("x^6y + x^5 + 1", &["x^6y + x^5 + 1"]);
    }

    #[test]
    fn letters_read_as_one_past_degree_16_still_factor() {
        factors_into("x^4y^2 - z^6", &["x^2y - z^3", "x^2y + z^3"]);
        factors_into("a^3b^3c^3 + a + b + c + 1", &["a^3b^3c^3 + a + b + c + 1"]);
        factors_into("x^6y^6z^6 + x^5 + 1", &["x^6y^6z^6 + x^5 + 1"]);
        factors_into("x^8y^8 - 1", &["xy - 1", "xy + 1", "x^2y^2 + 1", "x^4y^4 + 1"]);
    }

    #[test]
    fn one_too_large_to_read_as_one_letter_is_shown_to_have_no_factor_or_refused() {
        // Set y = z = 1 or so, what is left in x has no factor and keeps its degree.
        factors_into("x^6 + y^6 + z^6 + x^5y + 1", &["x^6 + y^6 + z^6 + x^5y + 1"]);
        // A product of two such is not guessed at.
        let refused = p("(x^6 + y^6 + z^6 + x^5y + 1)(x^6 + y^6 + z^6 + y^5z + 2)").factors_in_letters().unwrap_err();
        assert!(refused.to_string().contains("pass degree 160"), "{refused}");
    }
}
