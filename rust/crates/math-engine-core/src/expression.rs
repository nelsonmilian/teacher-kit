//! Compare arithmetic as written. Preserve every operand, flatten sums and
//! products, and keep the two sides of a quotient or power in order.
use crate::{Rational as Q, Value};
use serde::{Deserialize, Serialize};
mod functions;
pub use functions::same_functions;
pub(crate) use functions::{fewer_parts, finished_function, finished_print, matches_bound, matches_function, matches_primitive, reads_back, reads_unfinished, same_writing};

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Expression {
    pub text: String,
    pub latex: String,
    pub precedence: u8,
    pub total: Option<Value>,
    pub digits: Option<String>,
}

#[derive(Eq, PartialEq, Ord, PartialOrd)]
enum Shape {
    Number(Q),
    Letter(char),
    Root(u8, Box<Shape>),
    Call(&'static str, Box<Shape>),
    Neg(Box<Shape>),
    Sum(Vec<Shape>),
    Product(Vec<Shape>),
    Division(Box<Shape>, Box<Shape>),
    Power(Box<Shape>, Box<Shape>),
}

impl Shape {
    fn terms(self, minus: bool, out: &mut Vec<Self>) {
        match self {
            Self::Sum(v) => {
                for x in v {
                    x.terms(minus, out)
                }
            }
            Self::Neg(x) => x.terms(!minus, out),
            Self::Number(n) if minus => out.push(Self::Number(-n)),
            x if minus => out.push(Self::Neg(Box::new(x))),
            x => out.push(x),
        }
    }
    fn factors(self, out: &mut Vec<Self>) {
        match self {
            Self::Product(mut v) => out.append(&mut v),
            x => out.push(x),
        }
    }
    fn group(mut v: Vec<Self>, sum: bool) -> Option<Self> {
        if v.len() == 1 {
            return v.pop();
        }
        v.sort_unstable();
        Some(if sum { Self::Sum(v) } else { Self::Product(v) })
    }
    /// A term taken away as the minus written before its number, so that a term is one shape however its minus is
    /// written: the 2(x - 1)^2 taken away in 3 - 2(x - 1)^2 is -2(x - 1)^2.
    fn signed(self) -> Self {
        let all = |v: Vec<Self>, sum: bool| Self::group(v.into_iter().map(Self::signed).collect(), sum);
        match self {
            Self::Neg(x) => match x.signed() {
                Self::Product(mut v) if v.iter().any(|f| matches!(f, Self::Number(_))) => {
                    if let Some(at) = v.iter().position(|f| matches!(f, Self::Number(_))) {
                        let n = v.remove(at);
                        v.push(Self::Neg(Box::new(n)));
                    }
                    Self::group(v, false).unwrap_or(Self::Product(Vec::new()))
                }
                x => Self::Neg(Box::new(x)),
            },
            Self::Sum(v) => all(v, true).unwrap_or(Self::Sum(Vec::new())),
            Self::Product(v) => all(v, false).unwrap_or(Self::Product(Vec::new())),
            Self::Root(n, x) => Self::Root(n, Box::new(x.signed())),
            Self::Call(f, x) => Self::Call(f, Box::new(x.signed())),
            Self::Division(a, b) => Self::Division(Box::new(a.signed()), Box::new(b.signed())),
            Self::Power(a, b) => Self::Power(Box::new(a.signed()), Box::new(b.signed())),
            x => x,
        }
    }
}

struct Reader<'a> {
    rest: &'a str,
    budget: u16,
    stacked: bool,
    functions: bool,
    in_abs: u8,
}

impl Reader<'_> {
    fn peek(&mut self) -> Option<char> {
        self.rest = self.rest.trim_start();
        self.rest.chars().next()
    }
    fn eat(&mut self, prefix: &str) -> bool {
        if let Some(rest) = self.rest.trim_start().strip_prefix(prefix) {
            self.rest = rest;
            true
        } else {
            false
        }
    }
    fn sum(&mut self, depth: u8) -> Option<Shape> {
        let mut terms = Vec::new();
        self.product(depth)?.terms(false, &mut terms);
        while let Some(c @ ('+' | '-')) = self.peek() {
            self.rest = &self.rest[1..];
            self.product(depth)?.terms(c == '-', &mut terms);
        }
        Shape::group(terms, true)
    }
    fn product(&mut self, depth: u8) -> Option<Shape> {
        let mut factors = Vec::new();
        let mut divisions = 0;
        self.unary(depth)?.factors(&mut factors);
        loop {
            let divide = self.eat("/");
            if !divide
                && !self.eat("*")
                && !self.peek().is_some_and(|c| {
                    crate::symbols::variable(c)
                        || matches!(c, '(' | '{' | '\\' | 'π' | '√')
                        || (self.functions && c == '|' && self.in_abs == 0)
                })
            {
                break;
            }
            let rhs = self.unary(depth)?;
            if divide {
                divisions += 1;
                if divisions > 32 {
                    return None;
                }
                let lhs = Shape::group(std::mem::take(&mut factors), false)?;
                factors.push(Shape::Division(Box::new(lhs), Box::new(rhs)));
            } else {
                rhs.factors(&mut factors)
            }
        }
        Shape::group(factors, false)
    }
    fn unary(&mut self, depth: u8) -> Option<Shape> {
        if depth > 32 {
            return None;
        }
        if self.eat("-") {
            return Some(Shape::Neg(Box::new(self.unary(depth + 1)?)));
        }
        if self.eat("+") {
            return self.unary(depth + 1);
        }
        let base = self.atom(depth)?;
        if !self.eat("^") {
            return Some(base);
        }
        let negative = self.eat("-");
        let exponent = self.atom(depth + 1)?;
        let exponent = if negative {
            Shape::Neg(Box::new(exponent))
        } else {
            exponent
        };
        Some(Shape::Power(Box::new(base), Box::new(exponent)))
    }
    fn group(&mut self, depth: u8, start: &str, end: &str) -> Option<Shape> {
        if !self.eat(start) {
            return None;
        }
        let x = self.sum(depth + 1)?;
        self.eat(end).then_some(x)
    }
    fn atom(&mut self, depth: u8) -> Option<Shape> {
        if depth > 32 {
            return None;
        }
        self.budget = self.budget.checked_sub(1)?;
        let first = self.peek()?;
        if self.functions {
            if first == '|' {
                self.in_abs = self.in_abs.checked_add(1)?;
                let inner = self.group(depth, "|", "|");
                self.in_abs -= 1;
                return Some(Shape::Call("abs", Box::new(inner?)));
            }
            if let Some(op) = self.function_name() {
                return self.call(op, depth + 1);
            }
        }
        if first == '(' {
            return self.group(depth, "(", ")");
        }
        if first == '{' {
            return self.group(depth, "{", "}");
        }
        if self.eat("\\frac") {
            let a = self.group(depth, "{", "}")?;
            let b = self.group(depth, "{", "}")?;
            if self.stacked {
                if let (Shape::Number(n), Shape::Number(d)) = (&a, &b) {
                    if n.is_integer() && d.is_integer() {
                        return Some(Shape::Number(n.checked_div(d).ok()?));
                    }
                }
            }
            return Some(Shape::Division(Box::new(a), Box::new(b)));
        }
        if self.eat("√") {
            let index = if self.eat("[") {
                let (n, rest) = self.rest.split_once(']')?;
                self.rest = rest;
                let n = n.trim().parse().ok()?;
                if !(2..=60).contains(&n) {
                    return None;
                }
                n
            } else {
                2
            };
            return Some(Shape::Root(index, Box::new(self.atom(depth + 1)?)));
        }
        if crate::symbols::variable(first) || first == 'π' {
            self.rest = &self.rest[first.len_utf8()..];
            return Some(Shape::Letter(first));
        }
        let len = self
            .rest
            .bytes()
            .take_while(|b| b.is_ascii_digit() || matches!(b, b'.' | b','))
            .count();
        if len == 0 || len > 128 {
            return None;
        }
        let (prefix, rest) = self.rest.split_at(len);
        self.rest = rest;
        Some(Shape::Number(Q::parse(prefix).ok()?))
    }
}

fn parse(raw: &str, stacked: bool) -> Option<Shape> {
    parse_with(raw, stacked, false)
}
fn parse_with(raw: &str, stacked: bool, functions: bool) -> Option<Shape> {
    if raw.len() > 2048 {
        return None;
    }
    let s = raw
        .replace("\\left", "")
        .replace("\\right", "")
        .replace("\\,", " ")
        .replace("\\times", "*")
        .replace("\\cdot", "*")
        .replace(['×', '·'], "*")
        .replace("\\div", "/")
        .replace('÷', "/")
        .replace('−', "-")
        .replace("\\dfrac", "\\frac")
        .replace("\\tfrac", "\\frac")
        .replace("\\sqrt", "√")
        .replace("\\pi", "π");
    let s = if functions {
        if s.contains('@') {
            return None;
        }
        s.replace("log_", "log@")
            .replace("\\lvert", "abs(")
            .replace("\\rvert", ")")
            .replace("\\(", "(")
            .replace("\\)", ")")
    } else {
        s
    };
    let s = crate::symbols::normalize(&s)?;
    let mut reader = Reader {
        rest: &s,
        budget: 256,
        stacked,
        functions,
        in_abs: 0,
    };
    let shape = reader.sum(0)?;
    reader.rest.trim().is_empty().then_some(shape)
}
impl Expression {
    pub fn matches(&self, s: &str) -> bool {
        let Some(expected) = parse(&self.text, true) else {
            return false;
        };
        parse(s, true).is_some_and(|x| x == expected)
            || s.contains("frac") && parse(s, false).is_some_and(|x| x == expected)
    }
}

use crate::{Algebraic, Exact, Poly, Quotient, Sparse, Terms};
use num_traits::ToPrimitive;

impl Shape {
    fn power(&self) -> Option<i32> {
        match self {
            Self::Neg(n) => n.power()?.checked_neg(),
            Self::Number(n) if n.is_integer() => {
                n.numer().to_i32().filter(|n| n.unsigned_abs() <= 20)
            }
            _ => None,
        }
    }
    // Check letters before simplifying. An extra y in y-y or a removable
    // singularity in x^0 must not disappear when reading a student's answer.
    fn sparse(&self, allowed: &Sparse) -> Option<Sparse> {
        match self {
            Self::Number(n) => Some(Sparse::constant(n.clone())),
            Self::Letter(c) if allowed.degree_in(*c) > 0 => Some(Sparse::variable(*c)),
            Self::Neg(a) => Some(a.sparse(allowed)?.neg()),
            Self::Sum(xs) => xs
                .iter()
                .try_fold(Sparse::default(), |a, b| a.add(&b.sparse(allowed)?).ok()),
            Self::Product(xs) => xs.iter().try_fold(Sparse::constant(Q::one()), |a, b| {
                a.mul(&b.sparse(allowed)?).ok()
            }),
            Self::Division(a, b) => {
                let d = b.sparse(allowed)?;
                if d.degree() != 0 {
                    return None;
                }
                a.sparse(allowed)?
                    .scale(&Q::one().checked_div(&d.coefficient("")).ok()?)
                    .ok()
            }
            Self::Power(a, b) => {
                let n = b.power()?;
                if n <= 0 {
                    return None;
                }
                a.sparse(allowed)?.pow(n as u32).ok()
            }
            _ => None,
        }
    }
    fn quotient(&self, var: char) -> Option<Quotient> {
        let constant = |q| Quotient::polynomial(Poly::constant(var, q), var).ok();
        match self {
            Self::Number(n) => constant(n.clone()),
            Self::Letter(c) if *c == var => Quotient::polynomial(Poly::variable(var), var).ok(),
            Self::Neg(a) => constant(-Q::one())?.combine("*", a.quotient(var)?).ok(),
            Self::Sum(items) | Self::Product(items) => {
                let mul = matches!(self, Self::Product(_));
                let start = constant(if mul { Q::one() } else { Q::zero() })?;
                items.iter().try_fold(start, |p, x| {
                    p.combine(if mul { "*" } else { "+" }, x.quotient(var)?)
                        .ok()
                })
            }
            Self::Division(a, b) => a.quotient(var)?.combine("/", b.quotient(var)?).ok(),
            Self::Power(a, b) => {
                let n = b.power()?;
                let base = a.quotient(var)?;
                let mut p = constant(Q::one())?;
                if n == 0 {
                    return base.clone().combine("/", base).ok();
                }
                for _ in 0..n.unsigned_abs() {
                    p = p
                        .combine(if n > 0 { "*" } else { "/" }, base.clone())
                        .ok()?
                }
                Some(p)
            }
            _ => None,
        }
    }

    // For irrational coefficients, multiply the coefficients themselves. A
    // variable below a root or a division bar does not describe a polynomial.
    fn exact_coefficients(&self, var: char, budget: &mut usize) -> Option<Vec<Exact>> {
        let zero = || Exact::rational(Q::zero());
        let one = || Exact::rational(Q::one());
        let product = |a: &[Exact], b: &[Exact], budget: &mut usize| {
            *budget = budget.checked_sub(a.len() * b.len())?;
            if a.len() + b.len() > 18 {
                return None;
            }
            let mut out = vec![zero(); a.len() + b.len() - 1];
            for (i, x) in a.iter().enumerate() {
                for (j, y) in b.iter().enumerate() {
                    out[i + j] = out[i + j].add(&x.mul(y).ok()?).ok()?;
                }
            }
            Some(out)
        };
        *budget = budget.checked_sub(1)?;
        match self {
            Self::Number(q) => Some(vec![Exact::rational(q.clone())]),
            Self::Letter(c) if *c == var => Some(vec![zero(), one()]),
            Self::Letter('π') => Some(vec![
                Exact::from_value(&Value::Pi(crate::PiExpr::pi())).ok()?
            ]),
            Self::Letter('i') => Some(vec![Exact::complex(&zero(), &one()).ok()?]),
            Self::Root(n, a) => {
                let args = a.exact_coefficients(var, budget)?;
                if args.len() != 1 || args[0].size_bits() > 256 {
                    return None;
                }
                Some(vec![args[0].root((*n).into()).ok()?])
            }
            Self::Neg(a) => Some(
                a.exact_coefficients(var, budget)?
                    .iter()
                    .map(Exact::neg)
                    .collect(),
            ),
            Self::Sum(items) => {
                let mut out = vec![zero()];
                for term in items {
                    let add = term.exact_coefficients(var, budget)?;
                    out.resize_with(out.len().max(add.len()), zero);
                    for (x, y) in out.iter_mut().zip(add) {
                        *x = x.add(&y).ok()?
                    }
                }
                Some(out)
            }
            Self::Product(items) => items.iter().try_fold(vec![one()], |p, x| {
                product(&p, &x.exact_coefficients(var, budget)?, budget)
            }),
            Self::Division(a, b) => {
                let b = b.exact_coefficients(var, budget)?;
                if b.len() != 1 {
                    return None;
                }
                a.exact_coefficients(var, budget)?
                    .iter()
                    .map(|x| x.div(&b[0]).ok())
                    .collect()
            }
            Self::Power(a, b) => {
                let n = b.power()?;
                if n <= 0 {
                    return None;
                }
                let base = a.exact_coefficients(var, budget)?;
                let mut p = vec![one()];
                for _ in 0..n {
                    p = product(&p, &base, budget)?
                }
                Some(p)
            }
            _ => None,
        }
    }
}

// A simplified fraction may have factored, or expanded and collected,
// polynomials on the two sides of its bar. Neither side can introduce an
// unreported variable, an extra division, or a common numeric scale.
impl Shape {
    fn collected(&self, allowed: &Sparse, allow_factors: bool) -> Option<Sparse> {
        match self {
            Self::Neg(a) => Some(a.collected(allowed, allow_factors)?.neg()),
            Self::Sum(xs) => {
                let mut p = Sparse::default();
                for x in xs {
                    let t = x.collected(allowed, false)?;
                    if t.term_count() != 1 {
                        return None;
                    }
                    let n = p.term_count();
                    p = p.add(&t).ok()?;
                    if p.term_count() != n + 1 {
                        return None;
                    }
                }
                Some(p)
            }
            Self::Product(xs) => {
                let mut p = Sparse::constant(Q::one());
                let mut coefficient = false;
                for x in xs {
                    let t = x.collected(allowed, allow_factors)?;
                    if t.degree() == 0 {
                        if coefficient || t.coefficient("").abs().is_one() {
                            return None;
                        }
                        coefficient = true
                    }
                    if t.term_count() > 1 && !allow_factors {
                        return None;
                    }
                    if t.term_count() == 1
                        && p.term_count() == 1
                        && !t.variables().is_disjoint(&p.variables())
                    {
                        return None;
                    }
                    p = p.mul(&t).ok()?;
                }
                Some(p)
            }
            Self::Power(x, n) if allow_factors || matches!(x.as_ref(), Self::Letter(_)) => {
                let k = n.power()?;
                if k < 2 {
                    return None;
                }
                let p = x.collected(allowed, false)?;
                if p.degree() == 0 {
                    return None;
                }
                p.pow(k as u32).ok()
            }
            Self::Letter(_) | Self::Number(_) => self.sparse(allowed),
            _ => None,
        }
    }
    fn ratio(
        &self,
        names: &std::collections::BTreeSet<char>,
        work: &mut usize,
    ) -> Option<crate::Fraction> {
        use crate::Fraction;
        *work = work.checked_sub(1)?;
        let num = |n| Fraction::polynomial(Sparse::constant(n));
        match self {
            Self::Number(n) => Some(num(n.clone())),
            Self::Letter(c) if names.contains(c) => {
                Some(Fraction::polynomial(Sparse::variable(*c)))
            }
            Self::Neg(a) => Some(a.ratio(names, work)?.neg()),
            Self::Sum(xs) | Self::Product(xs) => {
                let mul = matches!(self, Self::Product(_));
                let start = num(if mul { Q::one() } else { Q::zero() });
                xs.iter().try_fold(start, |f, x| {
                    f.combine(if mul { "*" } else { "+" }, x.ratio(names, work)?)
                        .ok()
                })
            }
            Self::Division(a, b) => a
                .ratio(names, work)?
                .combine("/", b.ratio(names, work)?)
                .ok(),
            Self::Power(a, b) => a.ratio(names, work)?.pow(b.power()?).ok(),
            _ => None,
        }
    }
}
/// What one side of an equation in one letter leaves of the other, over one denominator, read as the sides are
/// written: the top of left - right, 56 - 7n for 56 ÷ n = 7. None where a side cannot be read so.
pub(crate) fn equation_gap(left: &str, right: &str, letter: char) -> Option<Poly> {
    let side = |s: &str| parse(s, false)?.quotient(letter);
    Some(side(left)?.combine("-", side(right)?).ok()?.top)
}
/// Whether an equation stated with a letter below a line, d/t = 60, is the one whose sides leave `gap`, once the line
/// is cleared: what its one side less the other leaves over one denominator is a multiple of what `gap` leaves, and
/// no divisor written in it is zero wherever the equation holds. So x^2/x = 0 is not x = 0, as no x makes it true. Only
/// an equation: an inequality cleared of a letter below may turn round.
pub(crate) fn same_cleared(gap: &crate::Fraction, left: &str, right: &str) -> bool {
    let mine = &gap.top;
    let names = gap.variables();
    if mine.degree() == 0 || names.is_empty() {
        return false;
    }
    let side = |s: &str| parse(s, false)?.ratio(&names, &mut 128);
    let Some(stated) = side(left).zip(side(right)).and_then(|(a, b)| a.combine("-", b).ok()) else {
        return false;
    };
    let apart = |d: &Sparse| d.degree() == 0 || d.gcd(mine).is_ok_and(|g| g.degree() == 0);
    stated.top.ratio(mine).is_some()
        && stated.excluded.iter().chain([&stated.bottom]).all(apart)
        && gap.excluded.iter().chain([&gap.bottom]).all(apart)
}
pub(crate) fn proper_fraction(s: &str, a: &Sparse, b: &Sparse) -> bool {
    let Some(shape) = parse(s, false) else {
        return false;
    };
    let (negative, shape) = match shape {
        Shape::Neg(f) => (true, *f),
        x => (false, x),
    };
    let Shape::Division(x, y) = shape else {
        return false;
    };
    let (Some(x), Some(y)) = (x.collected(a, true), y.collected(b, true)) else {
        return false;
    };
    let x = if negative { x.neg() } else { x };
    (&x == a && &y == b) || (x == a.neg() && y == b.neg())
}
pub(crate) fn included(p: &Sparse, others: &[Sparse]) -> Option<bool> {
    let mut rest = p.clone();
    if others.iter().any(|q| p == q) {
        return Some(true);
    }
    for other in others {
        while rest.degree() > 0 {
            let g = rest.gcd(other).ok()?;
            if g.degree() == 0 {
                break;
            }
            rest = rest.exact_div(&g).ok()?;
        }
        if rest.degree() == 0 {
            return Some(true);
        }
    }
    if rest.degree() == 0 {
        return Some(true);
    }
    let names = rest.variables();
    if names.len() != 1 {
        return Some(false);
    }
    covered(&rest.univariate(*names.first()?).ok()?, &[])
}
fn covered(p: &Poly, others: &[Poly]) -> Option<bool> {
    let mut p = p.clone();
    for other in others {
        while p.degree().unwrap_or(0) > 0 {
            let g = p.gcd(other).ok()?;
            if g.degree().unwrap_or(0) == 0 {
                break;
            }
            p = p.div_rem(&g).ok()?.0;
        }
    }
    Some(
        !crate::roots::signs(&p, None, false, None, false)
            .ok()?
            .contains(&std::cmp::Ordering::Equal),
    )
}
/// Whether two polynomials with numbers that have roots or π in them share a number that could go from both: 2√3πx
/// and 4x + 8 share 2, and π and π√2 x share π.
fn share_a_number(a: &Algebraic, b: &Algebraic) -> bool {
    let (Ok(a), Ok(b)) = (a.as_polynomial(), b.as_polynomial()) else {
        return false;
    };
    let numbers: Vec<&Exact> = a.terms().chain(b.terms()).map(|(_, c)| c).collect();
    if numbers.iter().all(|c| c.pi_in_every_term()) {
        return true;
    }
    let mut gcd = num_bigint::BigInt::from(0);
    for q in numbers.iter().flat_map(|c| c.scales()) {
        if !q.is_integer() {
            return false;
        }
        gcd = num_integer::Integer::gcd(&gcd, q.numer());
    }
    gcd > num_bigint::BigInt::from(1)
}
impl Shape {
    fn algebraic(
        &self,
        names: &std::collections::BTreeSet<char>,
        strict: bool,
        work: &mut usize,
    ) -> Option<Algebraic> {
        self.algebraic_at(names, strict, false, work)
    }
    // below: this is what a fraction is divided by, which may be written factored, 2(x + 2).
    fn algebraic_at(
        &self,
        names: &std::collections::BTreeSet<char>,
        strict: bool,
        below: bool,
        work: &mut usize,
    ) -> Option<Algebraic> {
        let scalar = |c| Algebraic::polynomial(Terms::number(c));
        *work = work.checked_sub(1)?;
        match self {
            Self::Letter('π') => Algebraic::from_value(&Value::Pi(crate::PiExpr::pi())).ok(),
            Self::Letter(c) if names.contains(c) => {
                Some(Algebraic::polynomial(Terms::variable(*c)))
            }
            Self::Number(q) => Some(scalar(Exact::rational(q.clone()))),
            Self::Root(n, x) => {
                let a = x.algebraic_at(names, strict, false, work)?;
                if !a.variables().is_empty() || a.bits() > 1024 {
                    return None;
                }
                let value = a.as_polynomial().ok()?.leading().root((*n).into()).ok()?;
                if strict
                    && matches!(x.as_ref(), Self::Number(_))
                    && (value.as_scalar().is_some() || value.scales().any(|q| !q.is_one()))
                {
                    return None;
                }
                Some(scalar(value))
            }
            Self::Neg(x) => Some(x.algebraic_at(names, strict, below, work)?.neg()),
            Self::Sum(xs) | Self::Product(xs) => {
                let mul = matches!(self, Self::Product(_));
                let mut f = scalar(Exact::rational(if mul { Q::one() } else { Q::zero() }));
                for x in xs {
                    let y = x.algebraic_at(names, strict, below && mul, work)?;
                    if strict && !below && mul && y.top.count() > 1 && y.top.degree() > 0 {
                        return None;
                    }
                    f = f.combine(if mul { "*" } else { "+" }, y).ok()?;
                }
                Some(f)
            }
            Self::Division(a, b) => {
                let (a, b) = (a.algebraic_at(names, strict, false, work)?, b.algebraic_at(names, strict, true, work)?);
                // In lowest terms: no number or π left in every term above and below, and no root of a number
                // below, \frac{x}{\sqrt{2}y} being \frac{\sqrt{2}x}{2y}.
                if strict && (share_a_number(&a, &b) || b.as_polynomial().is_ok_and(|p| p.terms().any(|(_, c)| c.has_root()))) {
                    return None;
                }
                a.combine("/", b).ok()
            }
            Self::Power(a, b) => {
                let base = a.algebraic_at(names, strict, below, work)?;
                if strict && !below && base.top.count() > 1 && base.top.degree() > 0 {
                    return None;
                }
                let k = b.power()?;
                if k == 0 {
                    return None;
                }
                base.pow(k).ok()
            }
            _ => None,
        }
    }
}
/// Read a given exactly as written, retaining the original divisors instead
/// of treating an expression with a hole as a polynomial on the whole line.
pub fn read_given(text: &str) -> Result<Value, crate::MathError> {
    let invalid = || {
        crate::MathError::ParseError(
            "Use a polynomial or a rational expression with named variables.".into(),
        )
    };
    if text.len() > 2048 {
        return Err(invalid());
    }
    let compact = text.split_whitespace().collect::<String>();
    if [
        "sin(", "cos(", "tan(", "log(", "ln(", "exp(", "sqrt(", "abs(",
    ]
    .iter()
    .any(|s| compact.contains(s))
    {
        return Err(invalid());
    }
    let preferred = crate::symbols::one(text)
        .or_else(|| text.chars().find(char::is_ascii_alphabetic))
        .unwrap_or('x');
    if !compact.contains("^0") && !compact.contains("^{0") && !compact.contains('⁰') {
        match Sparse::read(text) {
            Ok(p) => return Ok(p.into_value(preferred)),
            Err(e)
                if !text.contains(['/', '÷', 'π', '√', '⁻', '\\'])
                    && !compact.contains("^-")
                    && !compact.contains("^{-") =>
            {
                return Err(e)
            }
            Err(_) => (),
        }
    }
    let shape = parse(text, true).ok_or_else(invalid)?;
    let names = crate::symbols::normalize(text)
        .ok_or_else(invalid)?
        .chars()
        .filter(|c| crate::symbols::variable(*c))
        .collect::<std::collections::BTreeSet<_>>();
    if let Some(f) = shape.ratio(&names, &mut 128) {
        if f.excluded.is_empty() {
            return Ok(f.as_polynomial()?.into_value(preferred));
        }
        // P(given.e) is a portable worksheet input. The JS parser refuses
        // cancellation that would hide an original divisor when printed.
        // The explicit rational(top,bottom) constructor retains those holes.
        if f.excluded.iter().any(|p| f.bottom.exact_div(p).is_err()) {
            return Err(crate::MathError::DomainError("Simplifying P would hide an excluded input. Give the original numerator and denominator to rational or solve.".into()));
        }
        return f.into_value();
    }
    if text.contains(['π', '√']) || text.contains("\\pi") || text.contains("\\sqrt") {
        if let Some(a) = shape.algebraic(&names, false, &mut 128) {
            if !a.variables().is_empty() {
                return Ok(a.into_value());
            }
        }
    }
    Err(invalid())
}
/// Compare a root of a formula using the exact radicand. Division
/// outside the radical needs a provably positive constant denominator
/// so that raising both sides to an even power cannot flip a sign.
pub(crate) fn principal_root(value: &Value, n: u8, s: &str) -> bool {
    fn read(want: &Algebraic, n: u8, form: Shape) -> Option<Algebraic> {
        let names = want.variables();
        let mut budget = 96;
        let (inner, scale) = match form {
            Shape::Root(d, a) if d == n => (a, None),
            Shape::Product(mut v) if v.len() == 2 => {
                let i = v
                    .iter()
                    .position(|part| matches!(part,Shape::Root(d,_) if *d==n))?;
                let Shape::Root(_, a) = v.remove(i) else {
                    return None;
                };
                (a, Some(("*", v.pop()?)))
            }
            Shape::Division(a, b) => match *a {
                Shape::Root(d, a) if d == n => (a, Some(("/", *b))),
                _ => return None,
            },
            _ => return None,
        };
        let got = inner.algebraic(&names, true, &mut budget)?;
        if let Shape::Division(_, bottom) = &*inner {
            let d = bottom.algebraic(&names, true, &mut budget)?;
            if *d.as_polynomial().ok()? != got.displayed().ok()?.1 {
                return None;
            }
        }
        let Some((op, b)) = scale else {
            return Some(got);
        };
        let b = b.algebraic(&names, false, &mut budget)?;
        if !b.variables().is_empty() || !b.top.leading().sign().ok()?.is_gt() {
            return None;
        }
        got.combine(op, b.pow(n.into()).ok()?).ok()
    }
    let Ok(want) = Algebraic::from_value(value) else {
        return false;
    };
    parse(s, true)
        .and_then(|shape| read(&want, n, shape))
        .is_some_and(|got| want.same_value(&got).unwrap_or(false) && want.same_domain(&got))
}
pub(crate) fn algebraic_matches(want: &Algebraic, s: &str, strict: bool) -> bool {
    let Some(shape) = parse(s, true) else {
        return false;
    };
    let Some(got) = shape.algebraic(&want.variables(), strict, &mut 128) else {
        return false;
    };
    if !want.same_value(&got).unwrap_or(false) {
        return false;
    }
    if !strict {
        return want.same_domain(&got);
    }
    // A simplified printed key has only the remaining denominator.
    let mut simplified = want.clone();
    simplified.excluded.clear();
    if simplified.bottom.degree() > 0 {
        simplified.excluded.push(simplified.bottom.clone())
    }
    simplified.same_domain(&got)
}
pub fn equivalent(v: &Value, s: &str) -> bool {
    if s.len() > 2048 {
        return false;
    }
    if v.is_number() && v.matches_answer(s, None, None).unwrap_or(false) {
        return true;
    }
    let Some(shape) = parse(s, true) else {
        return false;
    };
    if v.is_number() {
        let Ok(want) = Exact::from_value(v) else {
            return false;
        };
        let Some(got) = shape.exact_coefficients('\0', &mut 256) else {
            return false;
        };
        return got.len() == 1 && got[0].add(&want.neg()).is_ok_and(|z| z.is_zero());
    }
    let var = match v {
        Value::Fraction(want) => {
            let Some(got) = shape.ratio(&want.variables(), &mut 128) else {
                return false;
            };
            return want.equivalent(&got);
        }
        Value::Algebraic(x) => return algebraic_matches(x, s, false),
        Value::Multi(p) => {
            return shape.sparse(p).as_ref() == Some(p)
                || algebraic_matches(&Algebraic::polynomial(Terms::from_sparse(p)), s, false)
        }
        Value::Poly(p) => p.var,
        Value::Function(f) => {
            fn letter(v: &Value) -> Option<char> {
                match v {
                    Value::Function(f) => f.args.iter().find_map(letter),
                    Value::Poly(p) if p.degree().unwrap_or(0) > 0 => Some(p.var),
                    _ => None,
                }
            }
            let Some(c) = f.args.iter().find_map(letter) else {
                return false;
            };
            c
        }
        _ => return false,
    };
    let Ok(want) = Quotient::from_value(v, var) else {
        return false;
    };
    if let Some(got) = shape.quotient(var) {
        return want.top == got.top
            && want.bottom == got.bottom
            && got
                .excluded
                .iter()
                .all(|p| covered(p, &want.excluded) == Some(true))
            && want
                .excluded
                .iter()
                .all(|p| covered(p, &got.excluded) == Some(true));
    }
    if !want.excluded.is_empty()
        || !matches!(v, Value::Poly(_))
        || !s.contains("sqrt") && !s.contains(['√', 'i'])
    {
        return false;
    }
    let Some(coeffs) = shape.exact_coefficients(var, &mut 512) else {
        return false;
    };
    let expected = &want.top.coeffs;
    (0..coeffs.len().max(expected.len())).all(|i| {
        let x = coeffs
            .get(i)
            .cloned()
            .unwrap_or_else(|| Exact::rational(Q::zero()));
        let y = expected.get(i).cloned().unwrap_or_else(Q::zero);
        x.add(&Exact::rational(-y)).is_ok_and(|z| z.is_zero())
    })
}
/// What a form written out comes to in the letters of `v`, where it is not `v` written another way: the polynomial or
/// fraction it multiplies out to, or, with i in it, its value at the first whole number where the two part. And where
/// it comes to the same as `v`, the divisor it is not written for: Quotient(P(1, 0, -1), P(1, -1)) is x + 1 save at 1.
fn comes_to(v: &Value, form: &str) -> Option<String> {
    let shape = parse(form, true)?;
    let names = Algebraic::from_value(v).ok()?.variables();
    if let (Some(got), Ok(want)) = (shape.ratio(&names, &mut 256), crate::Fraction::from_value(v)) {
        if got.top.mul(&want.bottom).ok()? == want.top.mul(&got.bottom).ok()? {
            let missing = got.excluded.iter().find(|p| !want.excluded.contains(p))?;
            return Some(format!("it comes to {v} where {} is not 0, and has no value where it is", missing.format(false)));
        }
        return Some(format!("it comes to {}", got.into_value().ok()?));
    }
    if let Some(got) = shape.algebraic(&names, false, &mut 256) {
        if !Algebraic::from_value(v).ok()?.same_value(&got).ok()? {
            return Some(format!("it comes to {}", got.format()));
        }
    }
    // With i in it, the form is set beside the value by what each comes to at a whole number.
    let letters = names.iter().copied().collect::<Vec<_>>();
    let (Value::Poly(p), [x]) = (v, letters.as_slice()) else { return None };
    let coefficients = shape.exact_coefficients(*x, &mut 512)?;
    let at = |k: i64| -> Option<Exact> {
        coefficients.iter().rev().try_fold(Exact::rational(Q::zero()), |sum, c| sum.scale(&Q::from_i64(k)).ok()?.add(c).ok())
    };
    (0..=p.coeffs.len().max(coefficients.len()) as i64).find_map(|k| {
        let mine = Exact::rational(p.eval(&Q::from_i64(k)));
        let theirs = at(k)?;
        (!theirs.add(&mine.neg()).ok()?.is_zero()).then(|| {
            let show = |e: Exact| e.into_value().format_latex(None).unwrap_or_default();
            format!("at {x} = {k} it comes to {}, and {v} to {}", show(theirs), show(mine))
        })
    })
}

/// Why `.as` refuses the form it is given for `v`, and what to write instead: what a form built with Sum, Product,
/// Power, Difference and Quotient comes to where it is not `v` written another way, and the builders where it is
/// given as text.
pub fn form_refused(v: &Value, form: &Value) -> String {
    const BUILT: &str = "as takes a form built with Sum, Product, Power, Difference and Quotient, as \
        Sum(Product(6, Difference(\"x\", 2)), 7) builds 6(x - 2) + 7";
    match form {
        Value::Structured(item) => match item.as_ref() {
            crate::Structured::Expression { notation } => {
                let apart = comes_to(v, &notation.text).map(|c| format!(": {c}")).unwrap_or_default();
                format!(
                    "{} is not {v} written another way{apart}. Build the form from the factors or the terms of {v} \
                     itself, or work {v} out again.",
                    notation.text
                )
            }
            _ => format!("{BUILT}."),
        },
        Value::Text(text) if equivalent(v, text) => format!(
            "\"{text}\" is text, and it has the same value as {v}: {BUILT}, so that the key prints the form."
        ),
        Value::Text(text) => match comes_to(v, text) {
            Some(c) => format!("\"{text}\" is text, and it is not {v} written another way: {c}. {BUILT}."),
            None => format!("\"{text}\" is text. {BUILT}."),
        },
        _ => format!("{BUILT}."),
    }
}

/// A printed family uses a single free term + C. Substitution can introduce
/// a fixed constant inside a product or power, which does not change the family.
pub fn polynomial_family(p: &Sparse, s: &str) -> bool {
    let Some(shape) = parse(s, true) else {
        return false;
    };
    let terms = match &shape {
        Shape::Sum(v) => v.as_slice(),
        one => std::slice::from_ref(one),
    };
    let mut free = false;
    let mut rest = Sparse::default();
    for term in terms {
        if let Shape::Letter(c @ ('C' | 'c' | 'K' | 'k')) = term {
            if p.degree_in(*c) == 0 {
                if free {
                    return false;
                }
                free = true;
                continue;
            }
        }
        let Some(q) = term.sparse(p) else {
            return false;
        };
        if q.degree() == 0 {
            return false;
        }
        let Ok(sum) = rest.add(&q) else { return false };
        rest = sum;
    }
    free && rest.add(&p.neg()).is_ok_and(|q| q.degree() == 0)
}
pub fn same_shape(expected: &str, s: &str) -> bool {
    parse(expected, true).is_some_and(|wanted| parse(s, true).is_some_and(|x| x == wanted))
}

/// The same shape, where a term's minus is written before its number or the term is taken away: -2(x - 1)^2 + 3 and
/// 3 - 2(x - 1)^2. A number in brackets, (-2)(x - 1)^2 + 3, is no such writing.
pub fn same_terms(expected: &str, s: &str) -> bool {
    parse(expected, true).is_some_and(|wanted| parse(s, true).is_some_and(|x| x.signed() == wanted.signed()))
}

/// Read a complete product, matching every base up to sign exactly once
/// with its indicated exponent. A factor containing i only treats it as
/// the imaginary unit when the author requests complex factors.
pub(crate) fn product_matches(
    front: &Exact,
    factors: &[(Terms, u32)],
    complex: bool,
    s: &str,
) -> bool {
    use std::collections::{BTreeMap, BTreeSet};
    fn check(front: &Exact, factors: &[(Terms, u32)], complex: bool, shape: Shape) -> Option<bool> {
        let mut names = factors
            .iter()
            .flat_map(|(p, _)| p.variables())
            .collect::<BTreeSet<_>>();
        let mut replacements = BTreeMap::new();
        if complex {
            names.insert('i');
            let i = Exact::from_value(&Value::Complex(crate::Complex::imag_unit())).ok()?;
            replacements.insert('i', Terms::number(i));
        }
        let mut used = vec![false; factors.len()];
        let mut scale = Exact::rational(Q::one());
        let mut budget = 128;
        let mut scalar = false;
        let mut stack = vec![shape];
        while let Some(part) = stack.pop() {
            let (base, k) = match part {
                Shape::Product(parts) => {
                    stack.extend(parts);
                    continue;
                }
                Shape::Neg(x) => {
                    scale = scale.neg();
                    stack.push(*x);
                    continue;
                }
                Shape::Division(a, b) if matches!(*b,Shape::Number(ref q) if q.is_integer() && !q.is_one()) =>
                {
                    let Shape::Number(q) = *b else { return None };
                    scale = scale.div(&Exact::rational(q)).ok()?;
                    stack.push(*a);
                    continue;
                }
                Shape::Power(a, b) => (*a, u32::try_from(b.power()?).ok().filter(|n| *n >= 2)?),
                a => (a, 1),
            };
            let v = base.algebraic(&names, true, &mut budget)?;
            if !v.excluded.is_empty() {
                return None;
            }
            let v = v.as_polynomial().ok()?.substitute(&replacements).ok()?;
            if v.degree() == 0 {
                if k != 1 {
                    return None;
                }
                if matches!(base, Shape::Number(_)) {
                    if scalar || v.leading().as_scalar()?.is_one() {
                        return None;
                    }
                    scalar = true;
                }
                scale = scale.mul(&v.leading()).ok()?;
                continue;
            }
            if let Shape::Sum(items) = &base {
                if items.len() > v.written_terms() {
                    return None;
                }
            }
            let at = factors
                .iter()
                .enumerate()
                .position(|(i, (p, n))| !used[i] && *n == k && (*p == v || *p == v.neg()))?;
            if factors[at].0 != v && k % 2 == 1 {
                scale = scale.neg()
            }
            used[at] = true;
        }
        Some(used.into_iter().all(|v| v) && scale.add(&front.neg()).ok()?.is_zero())
    }
    parse(s, true).and_then(|shape| check(front, factors, complex, shape)) == Some(true)
}
