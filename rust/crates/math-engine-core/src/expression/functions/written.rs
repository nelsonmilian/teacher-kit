//! A function written from the proof's normal form: like terms gathered, the numbers of a product multiplied out and a
//! fraction in lowest terms, with each sine, size, root, log and power written back as itself. The engine prints a
//! function as it was built, and keeps that printing where it is finished; one of these is taken where that printing
//! has something left to do, or is longer, and only where it reads back as the same function, on the same domain, and
//! is finished itself.
use super::{parse_root_op, Either, Proof, Result, A, FIRST};
use crate::expression::{parse_with, Shape};
use crate::{Exact, Rational as Q, Sparse, Terms, Value};
use num_traits::{Signed, ToPrimitive};

/// Where a part of a term stands in it: the number, the letters, then sizes, roots, powers, logs, inverse functions and
/// sines, so that a word such as sin is never followed by something it could be read to take.
fn rank(op: &str) -> u8 {
    match op {
        "abs" => 0,
        "base" | "exp" => 2,
        "ln" => 3,
        "asin" | "acos" | "atan" => 4,
        "sin" | "cos" => 5,
        _ if parse_root_op(op).is_some() => 1,
        _ if op.starts_with("power") => 2,
        _ => 6,
    }
}

/// The terms of a sum in the order a book writes them: highest degree first.
fn ordered(p: &Terms) -> Vec<(&str, &Exact)> {
    let mut list = p.terms().collect::<Vec<_>>();
    list.sort_by(|a, b| b.0.chars().count().cmp(&a.0.chars().count()).then(a.0.cmp(b.0)));
    list
}

/// Whether a printing is one letter, so that a function of it needs no brackets: sin x, and not sin(x).
fn bare(text: &str) -> bool {
    text.chars().count() == 1 || (text.starts_with('\\') && text[1..].chars().all(char::is_alphabetic))
}

/// The powers of the letters of a term, in the order they first come.
fn powers(key: &str) -> Vec<(char, i64)> {
    let mut out: Vec<(char, i64)> = Vec::new();
    for c in key.chars() {
        match out.iter_mut().find(|(x, _)| *x == c) {
            Some((_, k)) => *k += 1,
            None => out.push((c, 1)),
        }
    }
    out
}

/// A whole number as q^n times what is left: 75 is 5² · 3.
fn nth_power_out(m: u64, n: u32) -> Option<(u64, u64)> {
    let (mut front, mut under) = (1u64, 1u64);
    if m > 1 {
        let mut counts = std::collections::BTreeMap::new();
        for prime in crate::prime_factors(m).ok()? {
            *counts.entry(prime).or_insert(0u32) += 1;
        }
        for (prime, e) in counts {
            front = front.checked_mul(prime.checked_pow(e / n)?)?;
            under = under.checked_mul(prime.checked_pow(e % n)?)?;
        }
    }
    Some((front, under))
}

impl Proof {
    /// cos² u written as 1 − sin² u, or sin² u as 1 − cos² u, wherever that leaves fewer terms.
    fn fewer_circles(&mut self, mut p: Terms) -> Result<Terms> {
        for (s, c) in self.circles.clone() {
            let mut best = p.clone();
            for (square, other) in [(c, s), (s, c)] {
                let d = p.degree_in(square);
                if d < 2 {
                    continue;
                }
                let one_less = Terms::number(Exact::rational(Q::one())).add(&Terms::variable(other).pow(2)?.neg())?;
                let mut out = Terms::default();
                for i in 0..=d {
                    self.charge()?;
                    let mut coeff = p.coefficient_in(square, i);
                    if coeff.count() == 0 {
                        continue;
                    }
                    if i % 2 == 1 {
                        coeff = coeff.mul(&Terms::variable(square))?;
                    }
                    out = out.add(&coeff.mul(&one_less.pow((i / 2) as u32)?)?)?;
                }
                if out.count() < best.count() {
                    best = out;
                }
            }
            p = best;
        }
        Ok(p)
    }

    /// A part of the normal form brought down: |u|² is u², and a root taken to its index or past it gives up its radicand.
    fn brought_down(&mut self, mut p: Terms) -> Result<Terms> {
        for (i, (op, arg)) in self.atoms.clone().into_iter().enumerate() {
            let Some(ch) = char::from_u32(FIRST + i as u32) else { continue };
            if p.degree_in(ch) == 0 || arg.bottom.degree() != 0 {
                continue;
            }
            let u = arg.top.mul(&Terms::number(Exact::rational(Q::one()).div(&arg.bottom.leading())?))?;
            if op == "abs" {
                p = self.reduce_power(p, ch, 2, &u.mul(&u)?)?;
            } else if let Some(n) = parse_root_op(&op) {
                p = self.reduce_power(p, ch, n as usize, &u)?;
            }
        }
        self.fewer_circles(p)
    }

    /// The value brought down to lowest terms.
    pub(super) fn lowest(&mut self, top: Terms, bottom: Terms) -> Result<A> {
        let top = self.brought_down(top)?;
        let bottom = self.brought_down(bottom)?;
        A::polynomial(top).combine("/", A::polynomial(bottom))
    }

    /// The value with no root below: each root there taken up to its index above and below.
    fn rationalized(&mut self, a: &A) -> Result<Option<A>> {
        let (mut top, mut bottom) = (a.top.clone(), a.bottom.clone());
        let mut changed = false;
        for (i, (op, arg)) in self.atoms.clone().into_iter().enumerate() {
            let (Some(ch), Some(n)) = (char::from_u32(FIRST + i as u32), parse_root_op(&op)) else { continue };
            let k = bottom.degree_in(ch);
            if k == 0 || arg.bottom.degree() != 0 || bottom.count() != 1 {
                continue;
            }
            let up = Terms::variable(ch).pow((usize::from(n) - k % usize::from(n)) as u32)?;
            top = top.mul(&up)?;
            bottom = bottom.mul(&up)?;
            changed = true;
        }
        if !changed {
            return Ok(None);
        }
        self.lowest(top, bottom).map(Some)
    }
}

/// How a value is written: with bars kept under a log of a size, ln|x|, or dropped, ln x; and with a fraction of sines
/// and cosines left as it is or written as tangents, cotangents, secants and cosecants.
struct Writer<'a> {
    proof: &'a Proof,
    bars: bool,
    ratios: bool,
}

impl Writer<'_> {
    /// A value written out, with a fraction's sign in front of it.
    fn value(&self, a: &A) -> Option<String> {
        if a.bottom.degree() == 0 {
            let lead = a.bottom.leading();
            let top = a.top.mul(&Terms::number(Exact::rational(Q::one()).div(&lead).ok()?)).ok()?;
            return self.sum(&top, None);
        }
        if self.ratios {
            if let Some(text) = self.ratios_of(a) {
                return Some(text);
            }
        }
        let (mut top, mut bottom) = a.displayed().ok()?;
        if bottom.leading().sign().ok()?.is_lt() {
            (top, bottom) = (top.neg(), bottom.neg());
        }
        // The minus comes out in front where every part of the top is below zero, and not where one term below zero
        // is written with a part above it: (1 − √2)/(2√x) and not −(√2 − 1)/(2√x).
        let below = |c: &Exact| c.sign().is_ok_and(|s| s.is_lt());
        let negative = top.count() > 0 && top.terms().all(|(_, c)| c.summands().all(|part| below(&part)));
        if negative {
            top = top.neg();
        }
        let text = format!("\\frac{{{}}}{{{}}}", self.sum(&top, None)?, self.sum(&bottom, None)?);
        Some(if negative { format!("-{text}") } else { text })
    }

    /// A fraction whose bottom is sines and cosines, each term written with tangents, cotangents, secants and
    /// cosecants: cos x / sin x is cot x, and 1 / (sin x cos x) is sec x csc x.
    fn ratios_of(&self, a: &A) -> Option<String> {
        if a.bottom.count() != 1 {
            return None;
        }
        let (below, scale) = a.bottom.terms().next()?;
        let mut over: Vec<(char, i64)> = Vec::new();
        for (c, k) in powers(below) {
            let (op, _) = self.proof.atom_of(c)?;
            if !matches!(op, "sin" | "cos") {
                return None;
            }
            over.push((c, k));
        }
        let top = a.top.mul(&Terms::number(Exact::rational(Q::one()).div(scale).ok()?)).ok()?;
        self.sum(&top, Some(&over))
    }

    /// A sum written out, each term divided by the powers given, if any.
    fn sum(&self, p: &Terms, over: Option<&[(char, i64)]>) -> Option<String> {
        if p.count() == 0 {
            return Some("0".into());
        }
        let mut out = String::new();
        for (key, c) in ordered(p) {
            let mut parts: Vec<Exact> = c.summands().collect();
            // No minus to open where a part of the first number above zero can go first: √2 − 1 and not −1 + √2, as
            // the number is written on its own.
            let below = |c: &Exact| c.sign().is_ok_and(|s| s.is_lt());
            if out.is_empty() && parts.first().is_some_and(below) {
                if let Some(at) = parts.iter().position(|part| !below(part)) {
                    let first = parts.remove(at);
                    parts.insert(0, first);
                }
            }
            for part in parts {
                let term = self.term(key, &part, over)?;
                match (out.is_empty(), term.strip_prefix('-')) {
                    (true, _) => out.push_str(&term),
                    (false, Some(rest)) => out.push_str(&format!(" - {rest}")),
                    (false, None) => out.push_str(&format!(" + {term}")),
                }
            }
        }
        Some(out)
    }

    /// One term: its number, its letters, then what is made of them, each to its power.
    fn term(&self, key: &str, part: &Exact, over: Option<&[(char, i64)]>) -> Option<String> {
        let mut powers = powers(key);
        for &(c, k) in over.unwrap_or_default() {
            match powers.iter_mut().find(|(x, _)| *x == c) {
                Some((_, e)) => *e -= k,
                None => powers.push((c, -k)),
            }
        }
        powers.retain(|(_, k)| *k != 0);
        let mut letters = Sparse::constant(Q::one());
        let mut made: Vec<(u8, String)> = Vec::new();
        let mut part = part.clone();
        let mut done = Vec::new();
        for &(c, k) in &powers {
            if done.contains(&c) {
                continue;
            }
            match self.proof.atom_of(c) {
                Some((op, _)) if matches!(op, "sin" | "cos") => {
                    let other = self.proof.circles.iter().find_map(|&(s, co)| {
                        if s == c {
                            Some(co)
                        } else if co == c {
                            Some(s)
                        } else {
                            None
                        }
                    })?;
                    let j = powers.iter().find(|(x, _)| *x == other).map_or(0, |(_, j)| *j);
                    done.extend([c, other]);
                    let (s, sk, co, ck) = if op == "sin" { (c, k, other, j) } else { (other, j, c, k) };
                    for text in self.angle_parts(s, sk, co, ck)? {
                        made.push((5, text));
                    }
                }
                Some((op, _)) if k > 0 => {
                    // A root's number goes under it: 5√3 √x is 5√(3x), as a book writes it.
                    let joined = (k == 1 && parse_root_op(op).is_some()).then(|| self.root_with_number(c, &part)).flatten();
                    match joined {
                        Some((text, rest)) => {
                            made.push((rank(op), text));
                            part = rest;
                        }
                        None => made.push((rank(op), self.atom(c, k as u32)?)),
                    }
                }
                None if k > 0 && (c as u32) < FIRST => {
                    letters = letters.mul(&Sparse::variable(c).pow(k as u32).ok()?).ok()?;
                }
                _ => return None,
            }
        }
        // A number that is a power of the base of the one power in the term goes into it: 2 · 2^n is 2^(n + 1).
        if letters.format(true) == "1" && made.len() == 1 && powers.len() == 1 {
            if let Some(text) = self.power_with_number(powers[0].0, powers[0].1, &part) {
                return Some(text);
            }
        }
        made.sort_by_key(|(r, _)| *r);
        let mut factors = letters.format(true);
        if factors == "1" {
            factors.clear();
        }
        for (_, text) in made {
            // A dot between two numbers, and between x and a power of x: x · x^n, and not xx^n.
            let same_letter = factors.chars().last().is_some_and(|c| c.is_alphabetic() && text.starts_with(c));
            if same_letter || (factors.ends_with(|c: char| c.is_ascii_digit()) && text.starts_with(|c: char| c.is_ascii_digit())) {
                factors.push_str("\\cdot ");
            }
            factors.push_str(&text);
        }
        let mut number = part.format_latex();
        let negative = number.starts_with('-');
        if negative {
            number.remove(0);
        }
        let mut text = if negative { "-".to_string() } else { String::new() };
        if factors.is_empty() {
            text.push_str(&number);
        } else if number == "1" {
            text.push_str(&factors);
        } else {
            if number.contains([' ', '+']) || number.get(1..).is_some_and(|s| s.contains('-')) {
                number = format!("({number})");
            }
            text.push_str(&number);
            if factors.starts_with(|c: char| c.is_ascii_digit()) {
                text.push_str("\\cdot ");
            } else if number.ends_with("\\pi") && factors.starts_with(|c: char| c.is_ascii_alphabetic()) {
                text.push(' ');
            }
            text.push_str(&factors);
        }
        Some(text)
    }

    /// The sine and cosine of one angle to the powers given, which may be below zero where the term is over them:
    /// sin x / cos x is tan x, cos x / sin x is cot x, 1 / cos x is sec x and 1 / sin x is csc x.
    fn angle_parts(&self, s: char, mut a: i64, _cosine: char, mut b: i64) -> Option<Vec<String>> {
        let (_, arg) = self.proof.atom_of(s)?;
        let inner = self.value(arg)?;
        let word = |name: &str, k: i64| {
            let power = if k == 1 { String::new() } else { format!("^{{{k}}}") };
            if bare(&inner) {
                format!("\\{name}{power} {inner}")
            } else {
                format!("\\{name}{power}({inner})")
            }
        };
        let mut out = Vec::new();
        if a > 0 && b < 0 {
            let t = a.min(-b);
            out.push(word("tan", t));
            (a, b) = (a - t, b + t);
        } else if a < 0 && b > 0 {
            let t = (-a).min(b);
            out.push(word("cot", t));
            (a, b) = (a + t, b - t);
        }
        if b < 0 {
            out.push(word("sec", -b));
        }
        if a < 0 {
            out.push(word("csc", -a));
        }
        if a > 0 {
            out.insert(0, word("sin", a));
        }
        if b > 0 {
            out.insert(0, word("cos", b));
        }
        Some(out)
    }

    /// A root to the first power with the root in the term's number taken under it, and the number left in front:
    /// 5√3 with √x is 5 and √(3x). A fraction stays under the root only with π in it: √S over 2√π is ½ and √(S/π),
    /// and √2 over 2 with √x is ½ and √(2x).
    fn root_with_number(&self, c: char, part: &Exact) -> Option<(String, Exact)> {
        let (op, arg) = self.proof.atom_of(c)?;
        let n = parse_root_op(op)?;
        if part.as_scalar().is_some() || arg.bottom.degree() != 0 {
            return None;
        }
        let index = u32::from(n);
        let (whole, pi) = part.pow(n.into()).ok()?.fraction_and_pi()?;
        let (mut above, mut below) = (whole.numer().abs().to_u64()?, whole.denom().to_u64()?);
        let mut front_below = 1u64;
        if pi == 0 && below > 1 {
            above = above.checked_mul(below.checked_pow(index - 1)?)?;
            front_below = below;
            below = 1;
        }
        let (front, under) = nth_power_out(above, index)?;
        let (out_below, under_below) = nth_power_out(below, index)?;
        if under == 1 && under_below == 1 && pi == 0 {
            return None;
        }
        let mut top = Exact::rational(Q::from_i64(under.to_i64()?));
        if pi > 0 {
            top = top.mul(&super::pi().ok()?.pow(i32::try_from(pi).ok()?).ok()?).ok()?;
        }
        let mut inside = self.value(&arg.clone().combine("*", A::polynomial(Terms::number(top))).ok()?)?;
        let mut bottom = if under_below > 1 { under_below.to_string() } else { String::new() };
        match pi {
            -1 => bottom.push_str("\\pi"),
            k if k < 0 => bottom.push_str(&format!("\\pi^{{{}}}", -k)),
            _ => {}
        }
        if !bottom.is_empty() {
            inside = format!("\\frac{{{inside}}}{{{bottom}}}");
        }
        let text = if n == 2 { format!("\\sqrt{{{inside}}}") } else { format!("\\sqrt[{n}]{{{inside}}}") };
        let sign = if part.sign().ok()?.is_lt() { -1 } else { 1 };
        let rest = Q::from_ratio(sign * front.to_i64()?, front_below.checked_mul(out_below)?.to_i64()?).ok()?;
        Some((text, Exact::rational(rest)))
    }

    /// A power of a whole number times a power of that number, written as one power: 2 · 2^n is 2^(n + 1) and
    /// 2^n / 4 is 2^(n − 2).
    fn power_with_number(&self, c: char, k: i64, part: &Exact) -> Option<String> {
        let (op, arg) = self.proof.atom_of(c)?;
        if op != "exp" || k < 1 {
            return None;
        }
        let q = part.as_scalar()?;
        let (base, monomial) = self.base_of(arg, k)?;
        let size = q.abs();
        let mut shift = 0i64;
        let mut power = Q::one();
        while power < size && shift < 64 {
            power = power * base.clone();
            shift += 1;
        }
        if power != size {
            let (mut power, mut back) = (Q::one(), 0i64);
            while power > size && back < 64 {
                power = (power / base.clone()).ok()?;
                back += 1;
            }
            if power != size {
                return None;
            }
            shift = -back;
        }
        if shift == 0 {
            return None;
        }
        let exponent = monomial.combine("+", A::polynomial(Terms::number(Exact::rational(Q::from_i64(shift))))).ok()?;
        let sign = if q.is_negative() { "-" } else { "" };
        Some(format!("{sign}{base}^{{{}}}", self.value(&exponent)?))
    }

    /// The whole number above 1 that e^(arg · k) is a power of, and that power: e^(n ln 2) is 2^n.
    fn base_of(&self, arg: &A, k: i64) -> Option<(Q, A)> {
        let exponent = arg.clone().combine("*", A::polynomial(Terms::number(Exact::rational(Q::from_i64(k))))).ok()?;
        if exponent.bottom.degree() != 0 || exponent.top.count() != 1 {
            return None;
        }
        let (key, c) = exponent.top.terms().next()?;
        let c = c.div(&exponent.bottom.leading()).ok()?;
        let base = c.exp().ok()?.as_scalar().filter(|b| b.is_integer() && b > &Q::one())?;
        let mut m = Sparse::constant(Q::one());
        for x in key.chars() {
            m = m.mul(&Sparse::variable(x)).ok()?;
        }
        Some((base, A::polynomial(Terms::from_sparse(&m))))
    }

    /// A size, a root, a log, an inverse function or a power, to the power k.
    fn atom(&self, c: char, k: u32) -> Option<String> {
        let (op, arg) = self.proof.atom_of(c)?;
        let to_power = |text: String| if k == 1 { text } else { format!("({text})^{{{k}}}") };
        Some(match op {
            "ln" | "asin" | "acos" | "atan" => {
                let word = if op == "ln" { "\\ln".to_string() } else { format!("\\arc{}", &op[1..]) };
                let size = self.one_size(arg);
                if op == "ln" && size.is_some() {
                    let inner = size?;
                    to_power(if self.bars {
                        format!("{word}|{inner}|")
                    } else if bare(&inner) {
                        format!("{word} {inner}")
                    } else {
                        format!("{word}({inner})")
                    })
                } else {
                    let inner = self.value(arg)?;
                    to_power(if bare(&inner) { format!("{word} {inner}") } else { format!("{word}({inner})") })
                }
            }
            "abs" => {
                let inner = self.value(arg)?;
                if k == 1 {
                    format!("|{inner}|")
                } else {
                    format!("|{inner}|^{{{k}}}")
                }
            }
            "exp" => match self.base_of(arg, k.into()) {
                Some((base, m)) => format!("{base}^{{{}}}", self.value(&m)?),
                None => {
                    let e = arg.clone().combine("*", A::polynomial(Terms::number(Exact::rational(Q::from_i64(k.into()))))).ok()?;
                    format!("e^{{{}}}", self.value(&e)?)
                }
            },
            _ if op.starts_with("power") => {
                let b = op.strip_prefix("power")?.chars().next()?;
                let (_, base) = self.proof.atom_of(b)?;
                let base = self.value(base)?;
                let base = if bare(&base) || base.chars().all(|c| c.is_ascii_digit()) { base } else { format!("({base})") };
                let e = arg.clone().combine("*", A::polynomial(Terms::number(Exact::rational(Q::from_i64(k.into()))))).ok()?;
                format!("{base}^{{{}}}", self.value(&e)?)
            }
            _ => {
                let n = parse_root_op(op)?;
                let under = if k == 1 { arg.clone() } else { arg.clone().pow(k.to_i32()?).ok()? };
                let under = self.value(&under)?;
                if n == 2 {
                    format!("\\sqrt{{{under}}}")
                } else {
                    format!("\\sqrt[{n}]{{{under}}}")
                }
            }
        })
    }

    /// What is inside the bars where a value is one size, |u|, to the first power.
    fn one_size(&self, a: &A) -> Option<String> {
        if a.bottom.degree() != 0 || a.top.count() != 1 {
            return None;
        }
        let (key, c) = a.top.terms().next()?;
        let mut chars = key.chars();
        let (Some(x), None) = (chars.next(), chars.next()) else { return None };
        let (op, inner) = self.proof.atom_of(x)?;
        (op == "abs" && c.div(&a.bottom.leading()).ok()?.as_scalar().is_some_and(|q| q == Q::one()))
            .then(|| self.value(inner))
            .flatten()
    }
}

/// How many parts a printing has once read: numbers, letters, roots, calls, signs, sums, products, fractions and powers.
fn parts(s: &Shape) -> usize {
    1 + match s {
        Shape::Number(_) | Shape::Letter(_) => 0,
        Shape::Root(_, x) | Shape::Call(_, x) | Shape::Neg(x) => parts(x),
        Shape::Sum(xs) | Shape::Product(xs) => xs.iter().map(parts).sum(),
        Shape::Division(a, b) | Shape::Power(a, b) => parts(a) + parts(b),
    }
}

/// Whether one printing has fewer parts than another, both read as written: |x − 1| has fewer than √(x² − 2x + 1).
pub(crate) fn fewer_parts(text: &str, than: &str) -> bool {
    match (parse_with(text, false, true), parse_with(than, false, true)) {
        (Some(a), Some(b)) => parts(&a) < parts(&b),
        _ => false,
    }
}

/// Whether two writings are the same marks read as written, in brackets, braces and spaces as they come: \cos^2 x is
/// (\cos x)^{2}, and (\sqrt{x + 1})^2 is (\sqrt{x + 1})^{2}. A fraction of numbers is not its value, \frac{4}{2} is
/// not 2, and a mark for times is part of the writing: \sin x \cot x is not \sin x\cdot \cot x.
pub(crate) fn same_writing(text: &str, than: &str) -> bool {
    let marks = |s: &str| s.matches("\\cdot").count() + s.matches("\\times").count() + s.matches(['*', '·', '×']).count();
    marks(text) == marks(than)
        && matches!((parse_with(text, false, true), parse_with(than, false, true)), (Some(a), Some(b)) if a == b)
}

/// Whether a printing reads as less than finished, though nothing is left to work out in it, so that a book would write
/// it otherwise: a fraction inside a fraction, \frac{\frac{\pi}{2}}{\sqrt{x}}; a number beside a fraction, which reads
/// as a mixed number, 3\frac{1}{2\sqrt{x}}; a power of a power, (e^{x})^{2}; and a log of a product with e in it,
/// \ln(ex). This is about the printing alone: a key stated so is still read as it is.
pub(crate) fn reads_unfinished(text: &str) -> bool {
    /// A fraction in a part, outside its powers: 2^{\frac{1}{2}} has none.
    fn fraction(s: &Shape) -> bool {
        match s {
            Shape::Division(..) => true,
            Shape::Number(q) => !q.is_integer(),
            Shape::Neg(x) | Shape::Power(x, _) => fraction(x),
            Shape::Sum(xs) | Shape::Product(xs) => xs.iter().any(fraction),
            _ => false,
        }
    }
    fn e(s: &Shape) -> bool {
        matches!(s, Shape::Letter('e')) || matches!(s, Shape::Power(base, _) if matches!(**base, Shape::Letter('e')))
    }
    fn look(s: &Shape) -> bool {
        match s {
            Shape::Division(a, b) => fraction(a) || fraction(b) || look(a) || look(b),
            Shape::Product(xs) => {
                // A whole number and then a fraction with a number on top, as 3\frac{1}{2\sqrt{x}}: a log in another
                // base, 3\log_{2}(x), is read as a fraction of logs and is not one.
                let mixed = xs.windows(2).any(|w| {
                    matches!(&w[0], Shape::Number(q) if q.is_integer())
                        && matches!(&w[1], Shape::Division(top, _) if matches!(**top, Shape::Number(_)))
                });
                mixed || xs.iter().any(look)
            }
            Shape::Call("ln", x) => matches!(&**x, Shape::Product(xs) if xs.iter().any(e)) || look(x),
            Shape::Power(a, b) => matches!(**a, Shape::Power(..)) || look(a) || look(b),
            Shape::Call(_, x) | Shape::Root(_, x) | Shape::Neg(x) => look(x),
            Shape::Sum(xs) => xs.iter().any(look),
            Shape::Number(_) | Shape::Letter(_) => false,
        }
    }
    parse_with(text, false, true).is_some_and(|s| look(&s))
}

/// A finished printing of v from the proof's normal form, where there is one that reads back as v on its domain:
/// written as it is, with sines and cosines over one another written as tangents and their kin, or with no root below.
pub(crate) fn finished_print(v: &Value) -> Option<String> {
    let mut proof = Proof::default();
    let a = proof.value(v).ok()?;
    let a = proof.lowest(a.top, a.bottom).ok()?;
    let rational = proof.rationalized(&a).ok().flatten();
    let mut tried = Vec::new();
    for form in std::iter::once(&a).chain(rational.as_ref()) {
        for ratios in [true, false] {
            for bars in [true, false] {
                let Some(text) = (Writer { proof: &proof, bars, ratios }).value(form) else { continue };
                if tried.contains(&text) {
                    continue;
                }
                if reads_back_finished(v, &text) {
                    return Some(text);
                }
                tried.push(text);
            }
        }
    }
    None
}

/// Whether a printing reads back as v, on v's domain, and has nothing left to do in it. Unlike `reads_back`, a printing
/// that cannot be read does not pass.
fn reads_back_finished(v: &Value, text: &str) -> bool {
    let Some(shape) = parse_with(text, true, true) else { return false };
    Proof::default().compare(v, Either::Shape(&shape)).unwrap_or(false) && super::told_finished(v, text, 0) == Some(true)
}
