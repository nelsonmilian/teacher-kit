//! Whether something is left to do in a stated key of a function: a number not worked out, like terms not combined,
//! a factor left under a root, a root that is a size or a lower root, bars to an even power, a fraction not in lowest
//! terms, a function of a number that has a plain value, two factors that cancel, as in sin x cot x, or more sines
//! and cosines than the answer needs. The stated key has the answer's value already: this is about its writing, as
//! the JavaScript engine's `fnLeftToDo` is.
use super::{bad, parse_root_op, scalar, Proof, Result, A};
use crate::expression::Shape;
use crate::{Exact, Terms};
use num_bigint::BigInt;
use num_integer::Integer;
use num_traits::{One, Signed, ToPrimitive, Zero};

const WORDS: [&str; 6] = ["sin", "cos", "tan", "sec", "csc", "cot"];

/// A part made of numbers alone: whole numbers, fractions, π and roots of them.
fn number(s: &Shape) -> bool {
    match s {
        Shape::Number(_) | Shape::Letter('π') => true,
        Shape::Root(_, a) | Shape::Neg(a) => number(a),
        Shape::Sum(xs) | Shape::Product(xs) => xs.iter().all(number),
        Shape::Division(a, b) | Shape::Power(a, b) => number(a) && number(b),
        _ => false,
    }
}
fn added<'a>(s: &'a Shape, out: &mut Vec<&'a Shape>) {
    match s {
        Shape::Sum(xs) => xs.iter().for_each(|x| added(x, out)),
        Shape::Neg(x) => added(x, out),
        _ => out.push(s),
    }
}
fn multiplied<'a>(s: &'a Shape, out: &mut Vec<&'a Shape>) {
    match s {
        Shape::Product(xs) => xs.iter().for_each(|x| multiplied(x, out)),
        Shape::Neg(x) => multiplied(x, out),
        _ => out.push(s),
    }
}
/// How many sines, cosines and their kin are written in a part.
fn words(s: &Shape) -> usize {
    match s {
        Shape::Call(op, a) => usize::from(WORDS.contains(op)) + words(a),
        Shape::Root(_, a) | Shape::Neg(a) => words(a),
        Shape::Sum(xs) | Shape::Product(xs) => xs.iter().map(words).sum(),
        Shape::Division(a, b) | Shape::Power(a, b) => words(a) + words(b),
        _ => 0,
    }
}
fn integer(s: &Shape) -> Option<i64> {
    match s {
        Shape::Number(q) if q.is_integer() => q.numer().to_i64(),
        _ => None,
    }
}
fn rational(a: &A) -> bool {
    scalar(a).is_some_and(|c| c.as_scalar().is_some())
}
/// How many terms a function has, above and below: what a stated key may not have more of than the answer.
pub(super) fn terms(a: &A) -> usize {
    a.top.count() + if a.bottom.degree() > 0 { a.bottom.count() } else { 0 }
}
/// Whether something with a letter or a function in it goes out of both a top and a bottom.
fn cancels(top: &Terms, bottom: &Terms) -> Result<bool> {
    if bottom.degree() == 0 || top.count() == 0 {
        return Ok(false);
    }
    let (_, left) = top.cancel(bottom)?;
    Ok(left.degree() < bottom.degree())
}
/// Whether a whole number has a prime to the power n or more in it, as 12 has 2² for a square root.
fn has_power(n: &BigInt, k: u32) -> bool {
    let mut n = n.abs();
    let mut p = BigInt::from(2);
    while &p * &p <= n && p < BigInt::from(1_000_000) {
        let mut count = 0;
        while (&n % &p).is_zero() {
            n /= &p;
            count += 1;
        }
        if count >= k {
            return true;
        }
        p += 1;
    }
    k == 1 && n > BigInt::one()
}
/// The fraction every coefficient of a polynomial with plain fractions shares, above zero: 6x + 4 shares 2, and
/// x/2 + 1/3 shares 1/6.
fn content(p: &Terms) -> Option<(BigInt, BigInt)> {
    let (mut top, mut bottom) = (BigInt::from(0), BigInt::one());
    for (_, c) in p.terms() {
        let q = c.as_scalar()?;
        top = top.gcd(q.numer());
        bottom = bottom.lcm(q.denom());
    }
    Some((top, bottom))
}
/// The number in front of a part as it is written, over what divides it, with the fewest π's a term has: 2√3πx has
/// 2 and one π, and 4x + 8 has 4. A root, a letter or a function in a term hides nothing: 2 and 2√(2x) share the 2.
/// The value is not used here, for it may be written otherwise: sin 2x is 2 sin x cos x.
fn written_number(s: &Shape) -> Option<(BigInt, BigInt, i64)> {
    match s {
        Shape::Number(q) => Some((q.numer().abs(), q.denom().clone(), 0)),
        Shape::Letter('π') => Some((BigInt::one(), BigInt::one(), 1)),
        Shape::Power(a, k) if matches!(&**a, Shape::Letter('π')) => Some((BigInt::one(), BigInt::one(), integer(k)?)),
        Shape::Neg(a) => written_number(a),
        Shape::Product(xs) => xs.iter().try_fold((BigInt::one(), BigInt::one(), 0), |(n, d, p), x| {
            let (a, b, q) = written_number(x)?;
            Some((n * a, d * b, p + q))
        }),
        Shape::Sum(xs) => {
            let parts: Vec<_> = xs.iter().map(written_number).collect::<Option<_>>()?;
            let below = parts.iter().fold(BigInt::one(), |l, (_, d, _)| l.lcm(d));
            let above = parts.iter().fold(BigInt::from(0), |g, (n, d, _)| g.gcd(&(n * (&below / d))));
            Some((above, below, parts.iter().map(|(_, _, p)| *p).min()?))
        }
        Shape::Division(..) => None,
        _ => Some((BigInt::one(), BigInt::one(), 0)),
    }
}
/// Whether a top and a bottom share a number in front, or a π in every term, that could go from both: 2V and 2πh
/// share 2, and π² sin x and 2π share π.
fn share_a_number(top: &Shape, bottom: &Shape) -> bool {
    let (Some((a, b, p)), Some((c, d, q))) = (written_number(top), written_number(bottom)) else {
        return false;
    };
    (p > 0 && q > 0) || (b.is_one() && d.is_one() && a.gcd(&c) > BigInt::one())
}
/// The same, from the values of the two: a number may stand in a power, 2^{n + 1} being 2 · 2^n.
fn values_share_a_number(top: &Terms, bottom: &Terms) -> bool {
    let gcd = |p: &Terms| -> Option<BigInt> {
        p.terms().try_fold(BigInt::from(0), |g, (_, c)| Some(g.gcd(&c.integer_content()?)))
    };
    matches!((gcd(top), gcd(bottom)), (Some(a), Some(b)) if a.gcd(&b) > BigInt::one())
}

impl Proof {
    /// Whether something is left to do in a stated key. Where it cannot be told, nothing is.
    pub(super) fn left_to_do(&mut self, s: &Shape) -> bool {
        self.work = 0;
        self.left(s).unwrap_or(false)
    }
    // A function in it: one of the comparison's own letters for a sine, a log, a root or a bar, or a number with e or
    // a log in it.
    fn has_function(&self, a: &A) -> bool {
        a.top.variables().iter().chain(a.bottom.variables().iter()).any(|c| self.atom_of(*c).is_some())
            || a.top.terms().chain(a.bottom.terms()).any(|(_, c)| !c.plain())
    }
    fn constant_of(&mut self, s: &Shape) -> Result<Exact> {
        let a = self.read(s)?;
        scalar(&a).ok_or_else(bad)
    }
    fn left(&mut self, s: &Shape) -> Result<bool> {
        if number(s) {
            return Ok(!self.sum_written_out(s)?);
        }
        match s {
            Shape::Neg(a) => self.left(a),
            Shape::Root(n, a) => Ok(self.left(a)? || self.root_left(*n, a)? || !self.one_root(*n, s)?),
            Shape::Call(_, a) => {
                if self.left(a)? {
                    return Ok(true);
                }
                // A function of something that has a plain value: |x| where x is above zero, ln e, sin 0.
                let whole = self.read(s)?;
                Ok(!self.has_function(&whole))
            }
            Shape::Power(a, b) => {
                if self.left(a)? || self.left(b)? {
                    return Ok(true);
                }
                if matches!(&**b, Shape::Number(q) if q.is_one()) {
                    return Ok(true);
                }
                if let (Shape::Root(n, _), Some(k)) = (&**a, integer(b)) {
                    if k >= i64::from(*n) {
                        return Ok(true);
                    }
                }
                // A size to an even power is the power with no bars: |x|² is x².
                if matches!(&**a, Shape::Call("abs", _)) && integer(b).is_some_and(|k| k >= 2 && k % 2 == 0) {
                    return Ok(true);
                }
                if matches!(&**a, Shape::Letter('e')) && !self.names.contains(&'e') {
                    let whole = self.read(s)?;
                    return Ok(rational(&whole));
                }
                Ok(false)
            }
            Shape::Sum(_) => self.sum_left(s),
            Shape::Product(_) => self.product_left(s),
            Shape::Division(a, b) => {
                if self.left(a)? || self.left(b)? || self.wordy(s)? {
                    return Ok(true);
                }
                let (top, bottom) = (self.read(a)?, self.read(b)?);
                // Lowest terms: the two share no number, no π in every term, and nothing with a letter in it.
                if top.bottom == bottom.bottom {
                    // The value of a sine is written otherwise inside, sin 2x as 2 sin x cos x: there only what is
                    // written counts.
                    let written = words(a) + words(b) > 0;
                    return Ok(share_a_number(a, b)
                        || (!written && values_share_a_number(&top.top, &bottom.top))
                        || cancels(&top.top, &bottom.top)?
                        || self.share_a_power(&top.top, &bottom.top));
                }
                cancels(&top.top.mul(&bottom.bottom)?, &top.bottom.mul(&bottom.top)?)
            }
            _ => Ok(false),
        }
    }
    fn sum_left(&mut self, s: &Shape) -> Result<bool> {
        let mut terms = Vec::new();
        added(s, &mut terms);
        for t in &terms {
            if self.left(t)? {
                return Ok(true);
            }
        }
        let mut values = Vec::new();
        for t in &terms {
            values.push(self.read(t)?);
        }
        // No term is zero, and no two are like terms: their ratio is not a plain number.
        if values.iter().any(|v| v.top.count() == 0) {
            return Ok(true);
        }
        for (i, a) in values.iter().enumerate() {
            for b in &values[i + 1..] {
                if rational(&a.clone().combine("/", b.clone())?) {
                    return Ok(true);
                }
            }
        }
        let logs: Vec<Exact> = values.iter().filter_map(scalar).collect();
        Ok(Exact::logs_apart(&logs))
    }
    fn product_left(&mut self, s: &Shape) -> Result<bool> {
        let mut factors = Vec::new();
        multiplied(s, &mut factors);
        for f in &factors {
            if self.left(f)? {
                return Ok(true);
            }
        }
        if self.wordy(s)? {
            return Ok(true);
        }
        // A 1 that multiplies is left to drop: 1 · cos x.
        if factors.iter().any(|f| matches!(f, Shape::Number(q) if q.is_one())) {
            return Ok(true);
        }
        // A letter is written once to a number power: x^{1/3} x^{5/3} is x^2, and x · x^2 is x^3. x · x^n is not
        // x^{n + 1} where both are 0, and a root of x is another factor, as x√x is written.
        let letters: Vec<char> = factors
            .iter()
            .filter_map(|f| match f {
                Shape::Letter(c) => Some(*c),
                Shape::Power(a, b) if number(b) => match &**a {
                    Shape::Letter(c) => Some(*c),
                    _ => None,
                },
                _ => None,
            })
            .collect();
        if letters.iter().enumerate().any(|(at, c)| letters[at + 1..].contains(c)) {
            return Ok(true);
        }
        let mut values = Vec::new();
        for f in &factors {
            values.push(self.read(f)?);
        }
        // No factor twice, and one plain number in front at most.
        for (i, a) in values.iter().enumerate() {
            for b in &values[i + 1..] {
                if a.top == b.top && a.bottom == b.bottom {
                    return Ok(true);
                }
            }
        }
        if factors.iter().zip(&values).filter(|(f, v)| number(f) && rational(v)).count() > 1 {
            return Ok(true);
        }
        let (mut above, mut below) = (Terms::number(Exact::rational(crate::Rational::one())), Terms::number(Exact::rational(crate::Rational::one())));
        for v in &values {
            above = above.mul(&v.top)?;
            below = below.mul(&v.bottom)?;
        }
        cancels(&above, &below)
    }
    /// Whether every term of a top of two or more and the one term below have a power of the same letter in them,
    /// its roots counted as powers: 2x√x + 3x∛x² + 6√x∛x² and 6x√x∛x² share x to the 7/6.
    fn share_a_power(&self, top: &Terms, bottom: &Terms) -> bool {
        let Some((below, _)) = bottom.terms().next() else {
            return false;
        };
        if bottom.count() != 1 || top.count() < 2 {
            return false;
        }
        let power = |key: &str, v: char| -> f64 {
            key.chars()
                .map(|c| {
                    if c == v {
                        return 1.0;
                    }
                    match self.atom_of(c) {
                        Some((op, arg)) if arg.top.variables().len() == 1 && arg.top.count() == 1 && arg.bottom.degree() == 0 => {
                            let (k, _) = arg.top.terms().next().unwrap_or(("", &Exact::rational(crate::Rational::one())));
                            match parse_root_op(op).or((op == "sqrt").then_some(2)) {
                                Some(n) if k.chars().all(|x| x == v) && !k.is_empty() => k.chars().count() as f64 / f64::from(n),
                                _ => 0.0,
                            }
                        }
                        _ => 0.0,
                    }
                })
                .sum()
        };
        let mut letters = std::collections::BTreeSet::new();
        for c in below.chars() {
            match self.atom_of(c) {
                Some((_, arg)) => letters.extend(arg.top.variables()),
                None => {
                    letters.insert(c);
                }
            }
        }
        letters.into_iter().any(|v| power(below, v) > 0.0 && top.terms().all(|(k, _)| power(k, v) > 0.0))
    }
    /// A product or a quotient that is one term, written with more sines, cosines and their kin than it needs: csc x
    /// cos x is cot x, and sin x over cos x is tan x.
    fn wordy(&mut self, s: &Shape) -> Result<bool> {
        let stated = words(s);
        if stated < 2 {
            return Ok(false);
        }
        let whole = self.read(s)?;
        let (Some((top, _)), Some((bottom, _))) = (whole.top.terms().next(), whole.bottom.terms().next()) else {
            return Ok(false);
        };
        if whole.top.count() != 1 || whole.bottom.count() != 1 {
            return Ok(false);
        }
        let power = |c: char| top.matches(c).count() as i64 - bottom.matches(c).count() as i64;
        let fewest: usize = self
            .circles
            .iter()
            .map(|(s, c)| {
                let (mut a, mut b, mut tan, mut cot) = (power(*s), power(*c), 0, 0);
                if a > 0 && b < 0 {
                    tan = a.min(-b);
                    a -= tan;
                    b += tan;
                }
                if a < 0 && b > 0 {
                    cot = (-a).min(b);
                    a += cot;
                    b -= cot;
                }
                [a > 0, b > 0, b < 0, a < 0, tan > 0, cot > 0].iter().filter(|x| **x).count()
            })
            .sum();
        Ok(stated > fewest)
    }
    /// Whether a root with a letter or a function under it reads as one root of its own index, with nothing brought
    /// out of it: not √(x² − 2x + 1), which is |x − 1|, nor the sixth root of x², which is ∛|x|, nor √(√x), which is
    /// the fourth root of x, nor the cube root of 1 − x, which is −∛(x − 1). The cube root of a product reads as the
    /// product of the cube roots, each of them such a root. A root of a power of e is that power of e, halved.
    fn one_root(&mut self, n: u8, s: &Shape) -> Result<bool> {
        let whole = self.read(s)?;
        let (Some((above, c)), Some((below, d))) = (whole.top.terms().next(), whole.bottom.terms().next()) else {
            return Ok(false);
        };
        if whole.top.count() != 1 || whole.bottom.count() != 1 {
            return Ok(false);
        }
        let index = usize::from(n);
        let roots = |key: &str| {
            key.chars().all(|c| match self.atom_of(c) {
                Some((op, _)) => op == "exp" || (parse_root_op(op).or((op == "sqrt").then_some(2)) == Some(n) && key.matches(c).count() < index),
                None => false,
            })
        };
        if !roots(above) || !roots(below) {
            return Ok(false);
        }
        // The number in front is what came out from under the root. A fraction there came out whole: 2 from √(4 sin x).
        // Any other, to the power of the root, is the number that stood under it, which holds no power of the root
        // and is whole unless it has π in it: √(S/4π) is ½√(S/π).
        let front = c.div(d)?;
        if let Some(q) = front.as_scalar() {
            return Ok(q.is_one());
        }
        if !front.sign()?.is_gt() {
            return Ok(false);
        }
        let Some((under, pi)) = front.pow(i32::from(n))?.fraction_and_pi() else {
            return Ok(true);
        };
        Ok((pi != 0 || under.denom().is_one()) && !has_power(under.numer(), n.into()) && !has_power(under.denom(), n.into()))
    }
    /// Whether something comes out from under a root of letters: a letter to the power of the root or more, or a
    /// number with a power of the root in it, or a fraction of plain numbers under it, as in √(x/2).
    fn root_left(&mut self, n: u8, inner: &Shape) -> Result<bool> {
        let whole = self.read(inner)?;
        let mut letters = whole.top.variables();
        letters.extend(whole.bottom.variables());
        if letters.iter().any(|c| self.atom_of(*c).is_some()) {
            return Ok(false);
        }
        let n = u32::from(n);
        for p in [&whole.top, &whole.bottom] {
            if p.count() == 1 && letters.iter().any(|c| p.degree_in(*c) as u32 >= n) {
                return Ok(true);
            }
        }
        let (Some((a, b)), Some((c, d))) = (content(&whole.top), content(&whole.bottom)) else {
            return Ok(false);
        };
        // The number under the root, a/b over c/d: a whole number with no power of the root in it.
        let (top, bottom) = (a * d, b * c);
        let g = top.gcd(&bottom);
        let (top, bottom) = (top / &g, bottom / &g);
        Ok(!bottom.abs().is_one() || has_power(&top, n))
    }
    fn sum_written_out(&mut self, s: &Shape) -> Result<bool> {
        let mut terms = Vec::new();
        added(s, &mut terms);
        for t in &terms {
            if !self.term_written_out(t)? {
                return Ok(false);
            }
        }
        if terms.len() == 1 {
            return Ok(true);
        }
        // Like terms are combined: no term is zero, and the terms hold as many parts between them as the number has.
        let mut sizes = 0;
        let mut values = Vec::new();
        for t in &terms {
            let v = self.constant_of(t)?;
            match v.written_size() {
                Some(0) => return Ok(false),
                Some(k) => sizes += k,
                None => return Ok(true),
            }
            values.push(v);
        }
        if Exact::logs_apart(&values) {
            return Ok(false);
        }
        Ok(self.constant_of(s)?.written_size() == Some(sizes))
    }
    fn term_written_out(&mut self, t: &Shape) -> Result<bool> {
        let mut parts = Vec::new();
        multiplied(t, &mut parts);
        let (mut numbers, mut pis, mut fractions) = (0, 0, 0);
        let mut kinds = std::collections::BTreeSet::new();
        for part in &parts {
            let fine = match part {
                Shape::Number(q) => {
                    numbers += 1;
                    !(parts.len() > 1 && q.abs().is_one())
                }
                Shape::Letter('π') => {
                    pis += 1;
                    true
                }
                Shape::Power(a, b) if matches!(&**a, Shape::Letter('π')) && integer(b).is_some_and(|k| k >= 2) => {
                    pis += 1;
                    true
                }
                Shape::Root(n, a) => {
                    // Two roots of numbers of one kind are one root, √2 √3 being √6. Roots of sums stand side by side.
                    let mut inside = Vec::new();
                    added(a, &mut inside);
                    let of_sum = inside.len() > 1;
                    let fine = !(kinds.contains(n) && !of_sum)
                        && self.sum_written_out(a)?
                        && self.constant_of(part)?.bare_root(u32::from(*n));
                    if !of_sum {
                        kinds.insert(*n);
                    }
                    fine
                }
                Shape::Power(a, b) if matches!(&**a, Shape::Root(..)) && integer(b).is_some_and(|k| k >= 2) => {
                    // A root of a sum to a power less than its own: the cube root of 3 + π, squared.
                    let Shape::Root(n, inner) = &**a else { return Ok(false) };
                    let mut inside = Vec::new();
                    added(inner, &mut inside);
                    integer(b).is_some_and(|k| k < i64::from(*n))
                        && inside.len() > 1
                        && self.sum_written_out(inner)?
                        && self.constant_of(a)?.bare_root(u32::from(*n))
                }
                Shape::Power(a, b) if integer(a).is_some_and(|k| k >= 2) && matches!(&**b, Shape::Division(..) | Shape::Number(_)) => {
                    integer(b).is_none() && !self.constant_of(part)?.as_scalar().is_some()
                }
                Shape::Division(a, b) => {
                    fractions += 1;
                    self.sum_written_out(a)?
                        && self.sum_written_out(b)?
                        && self.constant_of(a)?.fraction_written_out(&self.constant_of(b)?)
                }
                Shape::Sum(_) => self.sum_written_out(part)?,
                _ => false,
            };
            if !fine {
                return Ok(false);
            }
        }
        Ok(numbers <= 1 && pis <= 1 && fractions <= 1 && !(fractions > 0 && numbers > 0))
    }
}
