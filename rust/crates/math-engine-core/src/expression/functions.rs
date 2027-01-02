//! Bounded exact identities. A formal symbol represents one operation at
//! one argument. Keep each input restriction even when a factor cancels.
//! Equality follows only from an exact zero difference on a common domain.
use super::{parse_with, Reader, Shape};
use crate::{Algebraic as A, Exact, MathError, PiExpr, Rational as Q, Terms, Value};
use num_integer::Integer;
use num_traits::ToPrimitive;
use std::collections::BTreeSet;

mod finished;
mod written;
pub(crate) use written::{fewer_parts, finished_print, reads_unfinished, same_writing};

impl Reader<'_> {
    pub(super) fn function_name(&mut self) -> Option<&'static str> {
        let s = self.rest.strip_prefix('\\').unwrap_or(self.rest);
        for name in [
            "arcsin", "arccos", "arctan", "asin", "acos", "atan", "sin", "cos", "tan", "cot",
            "sec", "csc", "abs", "exp", "log", "ln", "sqrt", "cbrt",
        ] {
            if let Some(tail) = s.strip_prefix(name) {
                if tail.starts_with(|c: char| c.is_ascii_alphabetic()) {
                    continue;
                }
                self.rest = tail;
                return Some(match name {
                    "arcsin" => "asin",
                    "arccos" => "acos",
                    "arctan" => "atan",
                    x => x,
                });
            }
        }
        None
    }
    pub(super) fn call(&mut self, name: &'static str, depth: u8) -> Option<Shape> {
        if depth > 32 {
            return None;
        }
        let base = if name == "log" {
            Some(if self.eat("@") {
                self.atom(depth)?
            } else {
                Shape::Number(Q::from_i64(10))
            })
        } else {
            None
        };
        let power = if self.eat("^") {
            Some(if self.eat("-") {
                Shape::Neg(Box::new(self.atom(depth)?))
            } else {
                self.atom(depth)?
            })
        } else {
            None
        };
        let grouped = matches!(self.peek()?, '(' | '{');
        let mut arg = if grouped {
            self.atom(depth)?
        } else {
            self.unary(depth)?
        };
        // Allow sin 2x. An explicitly grouped argument always ends at its
        // closing delimiter. Do not silently read sin(x)y as sin(xy).
        if !grouped {
            let mut parts = vec![arg];
            while self
                .peek()
                .is_some_and(|c| crate::symbols::variable(c) || matches!(c, 'π' | '√' | '{'))
                && self.function_ahead().is_none()
            {
                parts.push(self.unary(depth)?);
            }
            arg = Shape::group(parts, false)?;
        }
        if power.as_ref().and_then(Shape::power) == Some(-1)
            && matches!(name, "sin" | "cos" | "tan")
        {
            let inverse = match name {
                "sin" => "asin",
                "cos" => "acos",
                _ => "atan",
            };
            return Some(Shape::Call(inverse, Box::new(arg)));
        }
        let call = match (name, base) {
            ("sqrt", _) => Shape::Root(2, Box::new(arg)),
            ("cbrt", _) => Shape::Root(3, Box::new(arg)),
            ("log", Some(b)) => Shape::Division(
                Box::new(Shape::Call("ln", Box::new(arg))),
                Box::new(Shape::Call("ln", Box::new(b))),
            ),
            _ => Shape::Call(name, Box::new(arg)),
        };
        Some(if let Some(p) = power {
            Shape::Power(Box::new(call), Box::new(p))
        } else {
            call
        })
    }
    fn function_ahead(&mut self) -> Option<&'static str> {
        let rest = self.rest;
        let next = self.function_name();
        self.rest = rest;
        next
    }
}

type Result<T> = std::result::Result<T, MathError>;
fn bad() -> MathError {
    MathError::DomainError("Could not prove this elementary identity.".into())
}
fn constant(x: Exact) -> A {
    A::polynomial(Terms::number(x))
}
fn number(x: i64) -> A {
    constant(Exact::rational(Q::from_i64(x)))
}
fn name(c: char) -> A {
    A::polynomial(Terms::variable(c))
}
fn scalar(p: &A) -> Option<Exact> {
    (p.top.degree() == 0 && p.bottom.degree() == 0).then(|| p.top.coefficient(""))
}
fn pi() -> Result<Exact> {
    Exact::from_value(&Value::Pi(PiExpr::pi()))
}

fn positive_ratio_scale(arg: &A) -> Option<Exact> {
    let ratio = constant(arg.top.leading())
        .combine("/", constant(arg.bottom.leading()))
        .ok()?;
    let scale = scalar(&ratio)?;
    match scale.sign().ok()? {
        std::cmp::Ordering::Greater => Some(scale),
        std::cmp::Ordering::Less => Some(scale.neg()),
        std::cmp::Ordering::Equal => None,
    }
}

fn normalize_hole(p: Terms) -> Option<Terms> {
    if p.degree() == 0 {
        return None;
    }
    let lead = p.leading();
    let inv = Exact::rational(Q::one()).div(&lead).ok()?;
    p.mul(&Terms::number(inv)).ok()
}

/// Detect when a nonconstant polynomial `p` is an exact power `base^k` (`k >= 2`),
/// up to an overall leading sign/scale already stripped (so `p.leading()` is `±1`).
/// Returns `(base, k)` such that `base^k == p` identically.
fn extract_power(p: &Terms) -> Option<(Terms, u32)> {
    if p.degree() < 2 {
        return None;
    }
    // Monomial case: c * prod(v_i^e_i)
    if p.count() == 1 {
        let (key, coeff) = p.terms().next()?;
        let mut counts: std::collections::BTreeMap<char, u32> = std::collections::BTreeMap::new();
        for c in key.chars() {
            *counts.entry(c).or_default() += 1;
        }
        let mut g = 0u32;
        for &e in counts.values() {
            g = if g == 0 { e } else { g.gcd(&e) };
        }
        if g < 2 {
            return None;
        }
        let neg = coeff.sign().ok()?.is_lt();
        // Even power cannot represent a negative leading coefficient over the reals.
        if neg && g % 2 == 0 {
            return None;
        }
        let base_coeff = coeff.root(g).ok()?;
        let mut base = Terms::number(base_coeff);
        for (ch, e) in counts {
            base = base.mul(&Terms::variable(ch).pow(e / g).ok()?).ok()?;
        }
        return Some((base, g));
    }
    // Multiterm univariate rational polynomial: use squarefree radical via gcd(p, p'). Any other, in several letters
    // or with π or a root among its numbers, is a power where its root is found term by term: (x + y)^2 and
    // (2πx + 1)^2. The greatest power is tried first, so (x - 1)^4 is a fourth power and not a square.
    let Some(sp) = p.rational().filter(|sp| sp.variables().len() == 1) else {
        return (2..=p.degree().min(16) as u32).rev().find_map(|k| p.exact_root(k).map(|base| (base, k)));
    };
    let vars = sp.variables();
    let var = *vars.first()?;
    let poly = sp.univariate(var).ok()?;
    let deg = poly.degree()?;
    if deg < 2 || deg > 16 {
        return None;
    }
    let g = poly.gcd(&poly.derivative()).ok()?;
    let gdeg = g.degree().unwrap_or(0);
    if gdeg == 0 {
        return None;
    }
    let rad_deg = deg - gdeg;
    if rad_deg == 0 || deg % rad_deg != 0 {
        return None;
    }
    let k = (deg / rad_deg) as u32;
    if k < 2 {
        return None;
    }
    let (mut rad, rem) = poly.div_rem(&g).ok()?;
    if !rem.is_zero() {
        return None;
    }
    // Normalize rad to match leading coefficient if possible.
    let lead = poly.leading()?.clone();
    let rad_lead = rad.leading()?.clone();
    let inv = Q::one().checked_div(&rad_lead).ok()?;
    rad = rad.scale(&inv);
    let mut pow = rad.clone();
    for _ in 1..k {
        pow = pow.mul(&rad).ok()?;
    }
    let ratio = lead.checked_div(pow.leading()?).ok()?;
    if pow.scale(&ratio) != poly {
        return None;
    }
    if ratio.is_negative() && k % 2 == 0 {
        return None;
    }
    let c = Exact::rational(ratio).root(k).ok()?;
    let rad_terms = Terms::from_sparse(&crate::Sparse::from_poly(&rad))
        .mul(&Terms::number(c))
        .ok()?;
    Some((rad_terms, k))
}

/// A single term with a coefficient above zero whose every letter the pack says is above zero, as its letters and
/// their powers: 18x^5y^2 is {x: 5, y: 2}.
fn declared_monomial(p: &Terms) -> Option<std::collections::BTreeMap<char, u32>> {
    if !crate::assume::any() || p.count() != 1 || p.degree() == 0 {
        return None;
    }
    let (key, coeff) = p.terms().next()?;
    if !coeff.sign().ok()?.is_gt() {
        return None;
    }
    let mut counts = std::collections::BTreeMap::new();
    for c in key.chars() {
        if !crate::assume::positive(c) {
            return None;
        }
        *counts.entry(c).or_default() += 1;
    }
    Some(counts)
}

fn is_always_nonneg_univariate(p: &Terms) -> bool {
    let Some(sp) = p.rational() else {
        return false;
    };
    let vars = sp.variables();
    if vars.len() != 1 {
        return false;
    }
    let Ok(poly) = sp.univariate(*vars.first().unwrap()) else {
        return false;
    };
    let Ok(s) = crate::roots::signs(&poly, None, false, None, false) else {
        return false;
    };
    !s.is_empty() && !s.contains(&std::cmp::Ordering::Less)
}

fn floor_i64(q: &Q) -> Option<i64> {
    let (quot, rem) = q.numer().div_rem(q.denom());
    let mut k = quot.to_i64()?;
    if rem.sign() == num_bigint::Sign::Minus {
        k = k.checked_sub(1)?;
    }
    Some(k)
}

#[derive(Default)]
struct Domain {
    holes: Vec<Terms>,
    guards: BTreeSet<char>,
    /// `nonneg(u)` guards added solely by `Function.positive` (from differentiating `ln`/`log`),
    /// which may be satisfied by either `nonneg(u)` or `ln(u)` on the other side of a comparison.
    deriv_nonneg: BTreeSet<char>,
}
impl Domain {
    fn exclude(&mut self, p: Terms) -> Result<()> {
        if p.degree() == 0 {
            return Ok(());
        }
        // A letter said to be above zero is never zero.
        if declared_monomial(&p).is_some() {
            return Ok(());
        }
        let norm = normalize_hole(p.clone()).unwrap_or(p);
        if !self.holes.contains(&norm) {
            self.holes.push(norm);
            if self.holes.len() > 32 {
                return Err(bad());
            }
        }
        Ok(())
    }
    fn agrees_with(&self, other: &Self, atoms: &[(String, A)]) -> bool {
        let covered = |a: &Domain, b: &Domain| {
            a.guards.iter().all(|&g| {
                if b.guards.contains(&g) {
                    return true;
                }
                if !a.deriv_nonneg.contains(&g) {
                    return false;
                }
                let Some((op, arg)) = (g as u32)
                    .checked_sub(FIRST)
                    .and_then(|i| atoms.get(i as usize))
                else {
                    return false;
                };
                if op != "nonneg" {
                    return false;
                }
                b.guards.iter().any(|&bg| {
                    (bg as u32)
                        .checked_sub(FIRST)
                        .and_then(|i| atoms.get(i as usize))
                        .is_some_and(|(bop, barg)| {
                            matches!(bop.as_str(), "ln" | "positive")
                                && (barg == arg || barg.same_value(arg).unwrap_or(false))
                        })
                })
            })
        };
        let all = |d: &Self| A {
            excluded: d.holes.clone(),
            ..number(1)
        };
        covered(self, other) && covered(other, self) && all(self).same_domain(&all(other))
    }
}

// The temporary letters never leave this comparison. Their range cannot
// occur in parsed text, including encoded subscripts.
const FIRST: u32 = 0x100000;
const TEMP_ROOT_BASE: u32 = 0x108000;

#[derive(Default)]
struct Proof {
    atoms: Vec<(String, A)>,
    circles: Vec<(char, char)>,
    names: BTreeSet<char>,
    work: usize,
    domain: Domain,
    // Only a family of antiderivatives admits an additive constant.
    primitive: bool,
    // (letter written by the student, original bound letter, affine replacement)
    binding: Option<(char, char, A)>,
    // A sine or a cosine of twice an angle stays as it is written, for counting terms: cos 2x is one term there, and
    // 1 − 2 sin²x is two.
    whole_angles: bool,
    // Allow redundant + 0 or 1 * x terms in pure-algebra student grading so form checkers can report form feedback.
    allow_trivial_terms: bool,
    // Settle constant trig signs inside |...| and ln(...) via certified interval bounds (student grading).
    settle_const_abs: bool,
}

impl Proof {
    fn charge(&mut self) -> Result<()> {
        self.work += 1;
        if self.work > 2048 {
            return Err(bad());
        }
        Ok(())
    }

    fn atom_of(&self, c: char) -> Option<(&str, &A)> {
        (c as u32)
            .checked_sub(FIRST)
            .and_then(|i| self.atoms.get(i as usize))
            .map(|(op, arg)| (op.as_str(), arg))
    }

    /// Certified sign (+1 or -1) of a constant trig atom `sin(c)` or `cos(c)` using exact pi bounds.
    fn const_atom_sign(&self, ch: char) -> Option<i8> {
        if !self.settle_const_abs {
            return None;
        }
        let (op, arg) = self.atom_of(ch)?;
        if !matches!(op, "sin" | "cos") {
            return None;
        }
        let c = scalar(arg)?;
        let (lo, hi) = c.bounds(30)?;
        let (pi_lo, pi_hi) = crate::approx::pi_bounds(30);
        let two = Q::from_i64(2);
        let h_lo = pi_lo.checked_div(&two).ok()?;
        let h_hi = pi_hi.checked_div(&two).ok()?;
        let (q_lo, q_hi) = if !lo.is_negative() {
            (
                floor_i64(&lo.checked_div(&h_hi).ok()?)?,
                floor_i64(&hi.checked_div(&h_lo).ok()?)?,
            )
        } else if hi <= Q::zero() {
            (
                floor_i64(&lo.checked_div(&h_lo).ok()?)?,
                floor_i64(&hi.checked_div(&h_hi).ok()?)?,
            )
        } else {
            return None;
        };
        if q_lo != q_hi {
            return None;
        }
        let q = q_lo;
        let q_rat = Q::from_i64(q);
        let q1_rat = Q::from_i64(q + 1);
        let strictly_inside = if q >= 0 {
            lo > q_rat * h_hi && hi < q1_rat * h_lo
        } else {
            lo > q_rat * h_lo && hi < q1_rat * h_hi
        };
        if !strictly_inside {
            return None;
        }
        let quad = q.rem_euclid(4);
        match op {
            "sin" => Some(if quad == 0 || quad == 1 { 1 } else { -1 }),
            "cos" => Some(if quad == 0 || quad == 3 { 1 } else { -1 }),
            _ => None,
        }
    }

    fn atom_single_char(&self, a: &A) -> Option<char> {
        if a.bottom.degree() != 0 || a.top.count() != 1 {
            return None;
        }
        let (key, coeff) = a.top.terms().next()?;
        if key.chars().count() == 1 && coeff == &a.bottom.leading() {
            key.chars().next()
        } else {
            None
        }
    }

    fn record_hole_terms(&mut self, p: Terms, depth: u8) -> Result<()> {
        if depth > 8 || p.degree() == 0 {
            return Ok(());
        }
        // Strip common exp/root/abs atom factors that divide every term of `p`.
        // exp(u) > 0 never vanishes; root_n(u) = 0 <=> u = 0; |u| = 0 <=> u = 0.
        let mut common_atoms: Vec<char> = Vec::new();
        if let Some((first_key, _)) = p.terms().next() {
            for ch in first_key.chars() {
                if (ch as u32) >= FIRST
                    && !common_atoms.contains(&ch)
                    && p.terms().all(|(k, _)| k.contains(ch))
                {
                    common_atoms.push(ch);
                }
            }
        }
        let mut rest = p;
        for ch in common_atoms {
            let Some((op, arg)) = self.atom_of(ch).map(|(o, a)| (o.to_string(), a.clone())) else {
                continue;
            };
            let is_exp = op == "exp";
            let is_root_or_abs = op == "abs" || op.starts_with("root");
            if !is_exp && !is_root_or_abs {
                continue;
            }
            if is_root_or_abs {
                self.record_hole_terms(arg.top.clone(), depth + 1)?;
            }
            // Strip every power of `ch` from each term of `rest`.
            let mut stripped = Terms::default();
            for (k, c) in rest.terms() {
                let mut term = Terms::number(c.clone());
                for c2 in k.chars() {
                    if c2 != ch {
                        term = term.mul(&Terms::variable(c2))?;
                    }
                }
                stripped = stripped.add(&term)?;
            }
            rest = stripped;
        }
        if rest.degree() == 0 {
            return Ok(());
        }
        // If `rest` is a pure monomial, split into individual variable holes so
        // x^2, 3x, and sqrt(2)*x all normalize to hole(x).
        if rest.count() == 1 {
            if let Some((key, _)) = rest.terms().next() {
                let mut seen = BTreeSet::new();
                for ch in key.chars() {
                    if seen.insert(ch) && !crate::assume::positive(ch) {
                        self.domain.exclude(Terms::variable(ch))?;
                    }
                }
                return Ok(());
            }
        }
        self.domain.exclude(rest)
    }

    fn record_domain(&mut self, v: &A) -> Result<()> {
        for p in &v.excluded {
            self.record_hole_terms(p.clone(), 0)?;
        }
        Ok(())
    }

    fn symbol(&mut self, op: &str, arg: &A) -> Result<char> {
        self.record_domain(arg)?;
        let mut plain = arg.clone();
        plain.excluded.clear();
        for (i, (kind, old)) in self.atoms.iter().enumerate() {
            if kind == op && (plain == *old || plain.same_value(old)?) {
                return char::from_u32(FIRST + i as u32).ok_or_else(bad);
            }
        }
        if self.atoms.len() >= 64 {
            return Err(bad());
        }
        let letter = char::from_u32(FIRST + self.atoms.len() as u32).ok_or_else(bad)?;
        self.atoms.push((op.into(), plain));
        Ok(letter)
    }

    /// A single term with a coefficient above zero that is never below zero: each of its letters is said to be above
    /// zero, is a size, an even root or a power of e, or comes with an even power.
    fn never_below(&self, p: &Terms) -> bool {
        if p.count() != 1 {
            return false;
        }
        let Some((key, coeff)) = p.terms().next() else { return false };
        if !coeff.sign().is_ok_and(|s| s.is_gt()) {
            return false;
        }
        let mut powers: std::collections::BTreeMap<char, u32> = std::collections::BTreeMap::new();
        for c in key.chars() {
            *powers.entry(c).or_default() += 1;
        }
        powers.into_iter().all(|(c, e)| e % 2 == 0 || self.never_negative(c))
    }

    /// A letter said to be above zero, or a size, an even root or a power of e.
    fn never_negative(&self, c: char) -> bool {
        crate::assume::positive(c)
            || self.atom_of(c).is_some_and(|(op, _)| op == "abs" || op == "exp" || is_even_root_op(op))
    }

    /// The log of one term, or of one term over another, as the logs of the sizes of its letters: ln(x^2 y) is
    /// 2 ln|x| + ln|y|, where x^2 y is above zero. Which signs make it above zero is kept as one guard, so ln(xy) is
    /// ln|x| + ln|y| where xy is above zero, and not ln x + ln y. A letter said to be above zero needs no bars.
    fn ln_of_term(&mut self, unit: &A) -> Result<Option<A>> {
        if unit.top.count() != 1 || unit.bottom.count() != 1 {
            return Ok(None);
        }
        let (Some((top, above)), Some((bottom, below))) = (unit.top.terms().next(), unit.bottom.terms().next()) else {
            return Ok(None);
        };
        let mut negative = above.sign()?.is_lt() != below.sign()?.is_lt();
        let mut powers: std::collections::BTreeMap<char, i64> = std::collections::BTreeMap::new();
        for c in top.chars() {
            *powers.entry(c).or_default() += 1;
        }
        for c in bottom.chars() {
            *powers.entry(c).or_default() -= 1;
        }
        self.record_hole_terms(unit.top.clone(), 0)?;
        self.record_hole_terms(unit.bottom.clone(), 0)?;
        let mut sign_poly = Terms::number(Exact::rational(Q::one()));
        let mut out = number(0);
        for (c, e) in powers {
            if e == 0 {
                continue;
            }
            if let Some(atom_sign) = self.const_atom_sign(c) {
                if atom_sign < 0 && e % 2 != 0 {
                    negative = !negative;
                }
                let size = if atom_sign > 0 { name(c) } else { name(c).neg() };
                let log = self.symbol("ln", &size)?;
                out = out.combine("+", name(log).combine("*", number(e))?)?;
                continue;
            }
            let size = if self.never_negative(c) {
                name(c)
            } else {
                if e % 2 != 0 {
                    sign_poly = sign_poly.mul(&Terms::variable(c))?;
                }
                self.abs(name(c))?
            };
            let log = self.symbol("ln", &size)?;
            out = out.combine("+", name(log).combine("*", number(e))?)?;
        }
        let sign = if negative { sign_poly.neg() } else { sign_poly };
        if sign.degree() > 0 {
            let guard = self.symbol("positive", &A::polynomial(sign))?;
            self.domain.guards.insert(guard);
        } else if negative {
            // Never above zero: the log has no value anywhere.
            return Err(bad());
        }
        Ok(Some(out))
    }

    fn guard_nonneg(&mut self, unit: &A) -> Result<()> {
        if unit.bottom.degree() == 0 {
            if let Some(ch) = self.atom_single_char(unit) {
                if let Some((op, _)) = self.atom_of(ch) {
                    if op == "abs" || op == "exp" || is_even_root_op(op) {
                        return Ok(());
                    }
                }
            }
            if is_always_nonneg_univariate(&unit.top) {
                return Ok(());
            }
        }
        if self.never_below(&unit.top) && self.never_below(&unit.bottom) {
            return Ok(());
        }
        let g = self.symbol("nonneg", unit)?;
        self.domain.guards.insert(g);
        Ok(())
    }

    fn angle(&mut self, op: &str, mut arg: A) -> Result<A> {
        self.record_domain(&arg)?;
        let mut shift = 0;
        if arg.bottom.degree() == 0 {
            let t = arg.top.coefficient("");
            if !t.is_zero() {
                let half = pi()?.div(&Exact::rational(Q::from_i64(2)))?;
                if let Some(k) = t.div(&half)?.as_scalar().filter(|q| q.is_integer()) {
                    shift = k.numer().to_i64().ok_or_else(bad)?.rem_euclid(4);
                    arg = arg.combine("-", constant(t))?;
                }
            }
        }
        let (mut sine, mut cosine) = if arg.top.count() == 0 {
            (number(0), number(1))
        } else {
            let lead = arg.top.leading();
            let negative = lead.sign()?.is_lt();
            if negative {
                arg = arg.neg()
            }
            let twice = !self.whole_angles
                && arg.bottom.degree() == 0
                && arg.top.degree() == 1
                && arg.top.count() == 1
                && lead
                    .as_scalar()
                    .is_some_and(|q| q == Q::from_i64(2) || q == Q::from_i64(-2));
            if twice {
                arg = arg.combine("/", number(2))?
            }
            let s = self.symbol("sin", &arg)?;
            let c = self.symbol("cos", &arg)?;
            if !self.circles.contains(&(s, c)) {
                self.circles.push((s, c))
            }
            let (sin, cos) = if twice {
                (
                    number(2).combine("*", name(s))?.combine("*", name(c))?,
                    number(1).combine("-", number(2).combine("*", name(s).pow(2)?)?)?,
                )
            } else {
                (name(s), name(c))
            };
            (if negative { sin.neg() } else { sin }, cos)
        };
        for _ in 0..shift {
            (sine, cosine) = (cosine, sine.neg())
        }
        match op {
            "sin" => Ok(sine),
            "cos" => Ok(cosine),
            "tan" => sine.combine("/", cosine),
            "cot" => cosine.combine("/", sine),
            "sec" => number(1).combine("/", cosine),
            "csc" => number(1).combine("/", sine),
            _ => Err(bad()),
        }
    }

    fn abs(&mut self, arg: A) -> Result<A> {
        self.record_domain(&arg)?;
        if let Some(n) = scalar(&arg) {
            return Ok(constant(if n.sign()?.is_lt() { n.neg() } else { n }));
        }
        // |top / bottom| = |top| / |bottom| (bottom hole was already recorded).
        if arg.bottom.degree() > 0 {
            let top = self.abs(A::polynomial(arg.top.clone()))?;
            let bot = self.abs(A::polynomial(arg.bottom.clone()))?;
            return top.combine("/", bot);
        }
        // Already nonnegative atom, odd root (|root_n(u)| == root_n(|u|)), or constant trig atom with certified sign?
        if let Some(ch) = self.atom_single_char(&arg) {
            if let Some(atom_sign) = self.const_atom_sign(ch) {
                return Ok(if atom_sign > 0 { arg } else { arg.neg() });
            }
            if let Some((op, inner)) = self.atom_of(ch).map(|(o, a)| (o.to_string(), a.clone())) {
                if op == "abs" || op == "exp" || is_even_root_op(&op) {
                    return Ok(arg);
                }
                if let Some(n) = parse_root_op(&op) {
                    if n % 2 == 1 {
                        let inner_abs = self.abs(inner)?;
                        return self.root(inner_abs, n);
                    }
                }
            }
        }
        // Factor out positive scalar and normalize leading sign so |-2x| == 2|x| and |-x-2| == |x+2|.
        let ratio = constant(arg.top.leading()).combine("/", constant(arg.bottom.leading()))?;
        let scale = scalar(&ratio).ok_or_else(bad)?;
        let (abs_scale, flipped) = if scale.sign()?.is_lt() {
            (scale.neg(), true)
        } else {
            (scale, false)
        };
        let mut unit = arg.combine("/", constant(abs_scale.clone()))?;
        if flipped {
            unit = unit.neg();
        }
        // Check pure monomial: pull out even powers and nonnegative atoms!
        if unit.bottom.degree() == 0 && unit.top.count() == 1 {
            if let Some((key, coeff)) = unit.top.terms().next() {
                let mut counts: std::collections::BTreeMap<char, u32> =
                    std::collections::BTreeMap::new();
                for ch in key.chars() {
                    *counts.entry(ch).or_default() += 1;
                }
                let mut outside = constant(abs_scale).combine(
                    "*",
                    constant(if coeff.sign()?.is_lt() {
                        coeff.neg()
                    } else {
                        coeff.clone()
                    }),
                )?;
                let mut inside_chars = Vec::new();
                for (ch, e) in counts {
                    let always_nonneg = self.never_negative(ch);
                    if always_nonneg {
                        outside = outside.combine("*", name(ch).pow(e as i32)?)?;
                    } else {
                        let even_part = e - (e % 2);
                        if even_part > 0 {
                            outside = outside.combine("*", name(ch).pow(even_part as i32)?)?;
                        }
                        if e % 2 == 1 {
                            inside_chars.push(ch);
                        }
                    }
                }
                // |xy| is |x||y|: one bar for each letter, so either way of writing it is one form.
                for ch in inside_chars {
                    let sym = self.symbol("abs", &name(ch))?;
                    outside = outside.combine("*", name(sym))?;
                }
                return Ok(outside);
            }
        }
        // Check if unit is always nonnegative (e.g. x^2 + 1), an exact power u^k, or factorable over Q (|x^2-1| = |x-1||x+1|).
        if unit.bottom.degree() == 0 {
            if is_always_nonneg_univariate(&unit.top) {
                return constant(abs_scale).combine("*", unit);
            }
            if let Some((base, k)) = extract_power(&unit.top) {
                let base_a = A::polynomial(base);
                let out = if k % 2 == 0 {
                    base_a.pow(k as i32)?
                } else {
                    self.abs(base_a)?.pow(k as i32)?
                };
                return constant(abs_scale).combine("*", out);
            }
            if self.settle_const_abs && unit.top.degree() >= 2 && unit.top.degree() <= 8 {
                if let Some(sp) = unit.top.rational() {
                    if let Ok(f) = crate::Factored::of(sp, false) {
                        let (front, factors) = f.parts();
                        if factors.len() > 1 || factors.iter().any(|(_, k)| *k > 1) {
                            let front_abs = if front.is_negative() { -front.clone() } else { front.clone() };
                            let mut out = constant(abs_scale).combine("*", constant(Exact::rational(front_abs)))?;
                            for (fac, k) in factors {
                                let fac_a = A::polynomial(Terms::from_sparse(fac));
                                let piece = if *k % 2 == 0 {
                                    fac_a.pow(*k as i32)?
                                } else {
                                    self.abs(fac_a)?.pow(*k as i32)?
                                };
                                out = out.combine("*", piece)?;
                            }
                            return Ok(out);
                        }
                    }
                }
            }
        }
        let symbol = self.symbol("abs", &unit)?;
        constant(abs_scale).combine("*", name(symbol))
    }

    fn root(&mut self, arg: A, n: u8) -> Result<A> {
        if !(2..=60).contains(&n) {
            return Err(bad());
        }
        self.record_domain(&arg)?;
        if let Some(c) = scalar(&arg) {
            return Ok(constant(c.root(n.into())?));
        }
        let even = n % 2 == 0;
        // Nested root: root_n(root_m(u)) = root_{n*m}(u) (keeping nonneg guard if n is even & m odd).
        if let Some(ch) = self.atom_single_char(&arg) {
            if let Some((op, inner)) = self.atom_of(ch).map(|(o, a)| (o.to_string(), a.clone())) {
                if let Some(m) = parse_root_op(&op) {
                    if let Some(prod) = n.checked_mul(m).filter(|&p| p <= 60) {
                        if even && m % 2 == 1 {
                            self.guard_nonneg(&inner)?;
                        }
                        let sym = self.symbol(&format!("root{prod}"), &inner)?;
                        return Ok(name(sym));
                    }
                }
            }
        }
        // Factor constant scale cleanly.
        let (scale_root, unit) = if !even {
            // Odd root: factor out any nonzero leading ratio including sign (-x -> -cbrt(x)).
            let ratio = constant(arg.top.leading())
                .combine("/", constant(arg.bottom.leading()))
                .ok()
                .and_then(|r| scalar(&r));
            match ratio.and_then(|s| Some((s.clone(), s.root(n.into()).ok()?))) {
                Some((s, sr)) => (sr, arg.combine("/", constant(s))?),
                None => (Exact::rational(Q::one()), arg),
            }
        } else {
            // Even root: factor out ONLY strictly positive scale so signs are never dropped.
            match positive_ratio_scale(&arg)
                .and_then(|s| Some((s.clone(), s.root(n.into()).ok()?)))
            {
                Some((s, sr)) => (sr, arg.combine("/", constant(s))?),
                None => (Exact::rational(Q::one()), arg),
            }
        };

        // A term of letters under an even root: what is whole comes out, as far as it can.
        if even && unit.bottom.degree() == 0 && unit.top.count() == 1 {
            if let Some(out) = self.root_of_term(&unit.top, n, &scale_root)? {
                return Ok(out);
            }
        }
        // An even root of a fraction is the root above over the root below where one of them has a known sign:
        // √(2E/m) is √(2E)/√m where m is said to be above zero, √(c/B) is √c/√B (c > 0) or √(-c)/√(-B) (c < 0).
        if even && unit.bottom.degree() > 0 {
            if unit.top.degree() == 0 && unit.top.count() == 1 {
                let c = unit.top.leading();
                if let Ok(ord) = c.sign() {
                    if ord.is_gt() {
                        let above = self.root(constant(c), n)?;
                        let below = self.root(A::polynomial(unit.bottom.clone()), n)?;
                        return constant(scale_root).combine("*", above)?.combine("/", below);
                    } else if ord.is_lt() {
                        let above = self.root(constant(c.neg()), n)?;
                        let below = self.root(A::polynomial(unit.bottom.clone().neg()), n)?;
                        return constant(scale_root).combine("*", above)?.combine("/", below);
                    }
                }
            }
            if declared_monomial(&unit.bottom).is_some()
                || is_always_nonneg_univariate(&unit.bottom)
                || declared_monomial(&unit.top).is_some()
            {
                let above = self.root(A::polynomial(unit.top.clone()), n)?;
                let below = self.root(A::polynomial(unit.bottom.clone()), n)?;
                return constant(scale_root).combine("*", above)?.combine("/", below);
            }
        }
        // An odd root of a product is the product of the roots for every real number, so each factor has one root
        // however the product was written: the cube root of 2x(x + 2)^2 is ∛2 · ∛x · (∛(x + 2))^2. An even root of a
        // product stays whole: √(x(x + 1)) has a value at x = −2, where √x does not.
        // So is an odd root of a fraction the root above over the root below.
        if !even && unit.bottom.degree() > 0 {
            let above = self.root(A::polynomial(unit.top.clone()), n)?;
            let below = self.root(A::polynomial(unit.bottom.clone()), n)?;
            return constant(scale_root).combine("*", above)?.combine("/", below);
        }
        if !even && unit.bottom.degree() == 0 {
            if let Some(f) = unit.top.rational().and_then(|p| crate::Factored::of(p, false).ok()) {
                let (front, factors) = f.parts();
                if factors.len() > 1 {
                    let mut out = constant(scale_root).combine("*", self.root(constant(Exact::rational(front.clone())), n)?)?;
                    for (factor, k) in factors {
                        let piece = A::polynomial(Terms::from_sparse(factor)).pow(*k as i32)?;
                        out = out.combine("*", self.root(piece, n)?)?;
                    }
                    return Ok(out);
                }
            }
        }
        // Check if `unit` is a pure power `base^k` (k >= 2).
        if unit.bottom.degree() == 0 {
            if let Some((base_terms, k)) = extract_power(&unit.top) {
                let base_a = A::polynomial(base_terms);
                let g = (n as u32).gcd(&k);
                let n_red = (n as u32) / g;
                let k_red = k / g;
                if !even {
                    // Odd root: defined on all of R.
                    let q = (k_red / n_red) as i32;
                    let r = (k_red % n_red) as i32;
                    let mut out = constant(scale_root);
                    if q > 0 {
                        out = out.combine("*", base_a.clone().pow(q)?)?;
                    }
                    if r > 0 {
                        let piece = self.root(base_a, n_red as u8)?.pow(r)?;
                        out = out.combine("*", piece)?;
                    }
                    return Ok(out);
                } else if k % 2 == 0 {
                    // Even root of even power: base^k >= 0 everywhere on R, NO nonneg guard!
                    let abs_base = self.abs(base_a)?;
                    let q = (k_red / n_red) as i32;
                    let r = (k_red % n_red) as i32;
                    let mut out = constant(scale_root);
                    if q > 0 {
                        out = out.combine("*", abs_base.clone().pow(q)?)?;
                    }
                    if r > 0 {
                        let sym = self.symbol(&format!("root{n_red}"), &abs_base)?;
                        out = out.combine("*", name(sym).pow(r)?)?;
                    }
                    return Ok(out);
                } else {
                    // Even root of odd power: base^k >= 0 <=> base >= 0!
                    self.guard_nonneg(&base_a)?;
                    let q = (k_red / n_red) as i32;
                    let r = (k_red % n_red) as i32;
                    let mut out = constant(scale_root);
                    if q > 0 {
                        out = out.combine("*", base_a.clone().pow(q)?)?;
                    }
                    if r > 0 {
                        let sym = self.symbol(&format!("root{n_red}"), &base_a)?;
                        out = out.combine("*", name(sym).pow(r)?)?;
                    }
                    return Ok(out);
                }
            }
        }

        if even {
            self.guard_nonneg(&unit)?;
        }
        let symbol = self.symbol(&format!("root{n}"), &unit)?;
        constant(scale_root).combine("*", name(symbol))
    }

    /// The even root of one term of letters, where something whole comes out of it on the same domain, scale being
    /// the root of the number taken out already. A letter said to be above zero comes out as itself: the square root of x^5 y^2 is
    /// x^2 y √x. Any other letter to an even power comes out as its size, √(x^2 y) being |x| √y. Letters whose signs
    /// are not known that stand to odd powers stay under one root together, as does a number below zero: √(x^3 y) is
    /// |x| √(xy), which has a value where x and y are both below zero. One such letter alone is above zero wherever
    /// the root has a value, and comes out as itself: √(x^3) is x √x.
    fn root_of_term(&mut self, p: &Terms, n: u8, scale: &Exact) -> Result<Option<A>> {
        let Some((key, coeff)) = p.terms().next() else {
            return Ok(None);
        };
        if key.is_empty() || key.chars().any(|c| self.atom_of(c).is_some()) {
            return Ok(None);
        }
        let mut counts = std::collections::BTreeMap::new();
        for c in key.chars() {
            *counts.entry(c).or_insert(0u32) += 1;
        }
        let index = u32::from(n);
        // The root of a product of letters said to be above zero, and something else, is the product of their roots:
        // √(Em) is √E √m.
        if counts.len() > 1 && counts.keys().any(|c| crate::assume::positive(*c)) {
            let mut out = constant(scale.clone());
            let mut rest = Terms::number(coeff.clone());
            for (&c, &e) in &counts {
                if crate::assume::positive(c) {
                    out = out.combine("*", self.root(A::polynomial(Terms::variable(c).pow(e)?), n)?)?;
                } else {
                    rest = rest.mul(&Terms::variable(c).pow(e)?)?;
                }
            }
            if rest.degree() > 0 {
                out = out.combine("*", self.root(A::polynomial(rest), n)?)?;
            } else if rest.leading().sign()?.is_lt() {
                return Err(bad());
            }
            return Ok(Some(out));
        }
        if counts.values().all(|&e| e < index) {
            return Ok(None);
        }
        // A letter that comes out whole while something stays under the root would take with it the points where it
        // is 0: √(x^5 y^2) has a value where y is 0 and x is below zero, and x^2 |y| √x has none.
        let stays = counts.values().any(|&e| e % index > 0) || coeff.sign()?.is_lt();
        if stays && counts.iter().any(|(c, e)| *e % index == 0 && !crate::assume::positive(*c)) {
            return Ok(None);
        }
        let signed = counts.iter().filter(|(c, e)| *e % 2 == 1 && !crate::assume::positive(**c)).count();
        let together = coeff.sign()?.is_lt() || signed > 1;
        let mut out = constant(scale.clone());
        let mut left = Terms::number(coeff.clone());
        for (&c, &e) in &counts {
            let (up, rest) = (e / index, e % index);
            if up > 0 {
                let plain = crate::assume::positive(c) || up % 2 == 0 || (!together && e % 2 == 1);
                let base = if plain { name(c) } else { self.abs(name(c))? };
                out = out.combine("*", base.pow(up as i32)?)?;
            }
            if rest > 0 {
                left = left.mul(&Terms::variable(c).pow(rest)?)?;
            }
        }
        if left.degree() > 0 {
            out = out.combine("*", self.root(A::polynomial(left), n)?)?;
        } else if left.leading().sign()?.is_lt() {
            return Err(bad());
        }
        Ok(Some(out))
    }

    fn ln(&mut self, arg: A) -> Result<A> {
        self.record_domain(&arg)?;
        if let Some(n) = scalar(&arg) {
            return Ok(constant(n.ln()?));
        }
        let positive = positive_ratio_scale(&arg).and_then(|scale| {
            let shift = scale.ln().ok()?;
            (!shift.is_zero()).then_some((scale, shift))
        });
        let (unit, shift) = match positive {
            Some((scale, shift)) => (arg.combine("/", constant(scale))?, Some(shift)),
            None => (arg, None),
        };
        if let Some(out) = self.ln_of_term(&unit)? {
            return match shift {
                Some(c) => out.combine("+", constant(c)),
                None => Ok(out),
            };
        }
        self.record_hole_terms(unit.top.clone(), 0)?;
        let symbol = self.symbol("ln", &unit)?;
        self.domain.guards.insert(symbol);
        match shift {
            Some(c) => name(symbol).combine("+", constant(c)),
            None => Ok(name(symbol)),
        }
    }

    fn exp(&mut self, arg: A) -> Result<A> {
        self.record_domain(&arg)?;
        if let Some(n) = scalar(&arg) {
            return Ok(constant(n.exp()?));
        }
        // Split affine/linear combinations of exponents with small integer coefficients:
        // exp(c + k1*a1*m1 + k2*a2*m2) = exp(c) * exp(a1*m1)^k1 * exp(a2*m2)^k2
        // so 2^(n+3) == 8*2^n, 4^n == (2^n)^2, 6^n == 2^n * 3^n, 2^(-n) == 1/2^n.
        if arg.bottom.degree() == 0 {
            let bot = arg.bottom.leading();
            let inv = Exact::rational(Q::one()).div(&bot)?;
            let norm = arg.top.mul(&Terms::number(inv))?;
            let mut factor = number(1);
            let mut residual = Terms::default();
            let mut split_any = false;
            for (key, coeff) in norm.terms() {
                if key.is_empty() {
                    // Only evaluate small constant shifts directly; leave huge shifts (e.g. 1000 ln 2)
                    // for vanishes() difference cancellation.
                    let small = coeff
                        .sum_terms()
                        .is_some_and(|ts| ts.iter().all(|(_, q)| q.abs() <= Q::from_i64(32)));
                    if small {
                        if let Ok(ex) = coeff.exp() {
                            factor = factor.combine("*", constant(ex))?;
                            split_any = true;
                            continue;
                        }
                    }
                    residual = residual.add(&Terms::number(coeff.clone()))?;
                    continue;
                }
                let mut monom = Terms::number(Exact::rational(Q::one()));
                for ch in key.chars() {
                    monom = monom.mul(&Terms::variable(ch))?;
                }
                if let Some(parts) = coeff.sum_terms() {
                    if parts.iter().all(|(_, q)| {
                        q.is_integer() && q.numer().to_i32().is_some_and(|k| k.unsigned_abs() <= 32)
                    }) {
                        for (atom_c, q) in parts {
                            let k = q.numer().to_i32().ok_or_else(bad)?;
                            let unit_exp = A::polynomial(monom.mul(&Terms::number(atom_c))?);
                            let sym = self.symbol("exp", &unit_exp)?;
                            let piece = name(sym).pow(k)?;
                            factor = factor.combine("*", piece)?;
                        }
                        split_any = true;
                        continue;
                    }
                }
                residual = residual.add(&monom.mul(&Terms::number(coeff.clone()))?)?;
            }
            if split_any {
                if residual.count() == 0 {
                    return Ok(factor);
                }
                let sym = self.symbol("exp", &A::polynomial(residual))?;
                return factor.combine("*", name(sym));
            }
        }
        let symbol = self.symbol("exp", &arg)?;
        Ok(name(symbol))
    }

    fn call(&mut self, op: &str, arg: A) -> Result<A> {
        self.record_domain(&arg)?;
        match op {
            "sin" | "cos" | "tan" | "cot" | "sec" | "csc" => self.angle(op, arg),
            "sqrt" => self.root(arg, 2),
            "ln" => self.ln(arg),
            "abs" => self.abs(arg),
            "exp" => self.exp(arg),
            "neg" => Ok(arg.neg()),
            "acos" | "asin" | "atan" => {
                if let Some(n) = scalar(&arg) {
                    if matches!(op, "asin" | "acos")
                        && n.mul(&n)?
                            .add(&Exact::rational(Q::from_i64(-1)))?
                            .sign()?
                            .is_gt()
                    {
                        return Err(bad());
                    }
                }
                if op == "acos" {
                    // Canonicalize arccos(u) = π/2 - arcsin(u) on [-1, 1] so antiderivatives
                    // like -arccos(x) + C and arcsin(x) + C differ by a constant.
                    let symbol = self.symbol("asin", &arg)?;
                    self.domain.guards.insert(symbol);
                    let half_pi = constant(Exact::from_value(&Value::Pi(crate::trig::PiExpr {
                        rational: Q::zero(),
                        pi_coeff: Q::from_ratio(1, 2)?,
                    }))?);
                    return half_pi.combine("-", name(symbol));
                }
                let symbol = self.symbol(op, &arg)?;
                if op == "asin" {
                    self.domain.guards.insert(symbol);
                }
                Ok(name(symbol))
            }
            _ => Err(bad()),
        }
    }

    fn binary(&mut self, op: &str, a: A, b: A) -> Result<A> {
        match op {
            "^" => {
                self.record_domain(&a)?;
                self.record_domain(&b)?;
                let Some(q) = scalar(&b).and_then(|v| v.as_scalar()) else {
                    if let Some(base_val) = scalar(&a) {
                        match base_val.sign()? {
                            std::cmp::Ordering::Greater => {
                                let ln_a = base_val.ln()?;
                                if ln_a.is_zero() {
                                    // 1^b == 1 on the domain of b (holes of b already recorded).
                                    return Ok(number(1));
                                }
                                let e = b.combine("*", constant(ln_a))?;
                                return self.exp(e);
                            }
                            std::cmp::Ordering::Less => {
                                // Fixed negative base: ONLY integer constant shifts preserve real domain!
                                // Normalize constant term mod 1 to [0, 1): c^(b_rest + k) = c^k * c^(b_rest).
                                let mut shift_factor = number(1);
                                let mut norm_b = b;
                                if norm_b.bottom.degree() == 0 {
                                    let inv = Exact::rational(Q::one()).div(&norm_b.bottom.leading())?;
                                    let c0 = norm_b.top.coefficient("").mul(&inv)?;
                                    if let Some(cq) = c0.as_scalar() {
                                        if let Some(k) =
                                            floor_i64(&cq).filter(|k| *k != 0 && k.unsigned_abs() <= 32)
                                        {
                                            shift_factor = constant(base_val.pow(k as i32)?);
                                            norm_b = norm_b.combine("-", number(k))?;
                                        }
                                    }
                                }
                                let base = self.symbol("base", &a)?;
                                let power = self.symbol(&format!("power{base}"), &norm_b)?;
                                self.domain.guards.insert(power);
                                return shift_factor.combine("*", name(power));
                            }
                            std::cmp::Ordering::Equal => {}
                        }
                    }
                    // Variable base with non-rational exponent: in student grading, rewrite a^b = exp(b * ln(a))
                    // so x^x == e^{x ln x} while keeping the exact positivity domain guard ln(a) (so x^{2x} != (x^2)^x).
                    if self.settle_const_abs && (a.top.degree() > 0 || a.bottom.degree() > 0) {
                        let ln_a = self.ln(a)?;
                        let prod = b.combine("*", ln_a)?;
                        return self.exp(prod);
                    }
                    // Variable or zero base: keep the entire power opaque with its guard.
                    let base = self.symbol("base", &a)?;
                    let power = self.symbol(&format!("power{base}"), &b)?;
                    self.domain.guards.insert(power);
                    return Ok(name(power));
                };
                let n = q
                    .numer()
                    .to_i32()
                    .filter(|n| n.unsigned_abs() <= 32)
                    .ok_or_else(bad)?;
                if q.is_integer() {
                    let out = a.pow(n)?;
                    self.record_domain(&out)?;
                    return Ok(out);
                }
                let d = q.denom().to_u8().ok_or_else(bad)?;
                let rooted = self.root(a, d)?;
                let out = rooted.pow(n)?;
                self.record_domain(&out)?;
                Ok(out)
            }
            "log" => {
                let num = self.call("ln", a)?;
                num.combine("/", self.call("ln", b)?)
            }
            _ => {
                let out = a.combine(op, b)?;
                self.record_domain(&out)?;
                Ok(out)
            }
        }
    }

    fn value(&mut self, x: &Value) -> Result<A> {
        self.charge()?;
        if let Value::Function(f) = x {
            for g in &f.positive {
                let gv = self.value(g)?;
                self.record_domain(&gv)?;
                let unit = match positive_ratio_scale(&gv) {
                    Some(scale) if !scale.ln().map(|l| l.is_zero()).unwrap_or(true) => {
                        gv.combine("/", constant(scale))?
                    }
                    _ => gv,
                };
                let before = self.domain.guards.clone();
                self.guard_nonneg(&unit)?;
                for &sym in &self.domain.guards {
                    if !before.contains(&sym) {
                        self.domain.deriv_nonneg.insert(sym);
                    }
                }
                self.record_hole_terms(unit.top.clone(), 0)?;
            }
            if f.op == "identity" && f.args.len() == 1 {
                return self.value(&f.args[0]);
            }
            return match f.args.as_slice() {
                [a] => {
                    let a = self.value(a)?;
                    self.call(&f.op, a)
                }
                [a, b] => {
                    let a = self.value(a)?;
                    let b = self.value(b)?;
                    self.binary(&f.op, a, b)
                }
                _ => Err(bad()),
            };
        }
        let a = A::from_value(x)?;
        self.names.extend(a.variables());
        for p in &a.excluded {
            self.names.extend(p.variables());
        }
        self.record_domain(&a)?;
        Ok(a)
    }

    fn read(&mut self, v: &Shape) -> Result<A> {
        self.charge()?;
        match v {
            Shape::Number(q) => Ok(constant(Exact::rational(q.clone()))),
            Shape::Letter('π') => Ok(constant(pi()?)),
            Shape::Letter(c)
                if self
                    .binding
                    .as_ref()
                    .is_some_and(|(actual, _, _)| actual == c) =>
            {
                Ok(self.binding.as_ref().ok_or_else(bad)?.2.clone())
            }
            Shape::Letter(c) if self.binding.as_ref().is_some_and(|(_, old, _)| old == c) => {
                Err(bad())
            }
            Shape::Letter(c) if self.names.contains(c) => Ok(name(*c)),
            Shape::Letter('e') => Ok(constant(Exact::e())),
            Shape::Letter(_) => Err(bad()),
            Shape::Root(n, x) => {
                let a = self.read(x)?;
                self.root(a, *n)
            }
            Shape::Call(op, x) => {
                let a = self.read(x)?;
                self.call(op, a)
            }
            Shape::Neg(x) => Ok(self.read(x)?.neg()),
            Shape::Sum(xs) | Shape::Product(xs) => {
                let sum = matches!(v, Shape::Sum(_));
                let mut out = number(if sum { 0 } else { 1 });
                for part in xs {
                    if !self.allow_trivial_terms
                        && matches!(part, Shape::Number(q) if q.is_zero() || (!sum && *q == Q::one()))
                    {
                        return Err(bad());
                    }
                    let rhs = self.read(part)?;
                    out = out.combine(if sum { "+" } else { "*" }, rhs)?;
                    self.record_domain(&out)?;
                }
                Ok(out)
            }
            Shape::Power(x, y)
                if matches!(&**x, Shape::Letter('e')) && !self.names.contains(&'e') =>
            {
                let exponent = self.read(y)?;
                self.call("exp", exponent)
            }
            Shape::Power(x, y) | Shape::Division(x, y) => {
                let (a, b) = (self.read(x)?, self.read(y)?);
                self.binary(
                    if matches!(v, Shape::Power(..)) {
                        "^"
                    } else {
                        "/"
                    },
                    a,
                    b,
                )
            }
        }
    }

    fn substitute_atom(&mut self, p: Terms, var: char, replacement: &Terms) -> Result<Terms> {
        let d = p.degree_in(var);
        if d == 0 {
            return Ok(p);
        }
        let mut out = Terms::default();
        let mut rpow = Terms::number(Exact::rational(Q::one()));
        for i in 0..=d {
            self.charge()?;
            let coeff = p.coefficient_in(var, i);
            if coeff.count() > 0 {
                out = out.add(&coeff.mul(&rpow)?)?;
            }
            if i < d {
                rpow = rpow.mul(replacement)?;
            }
        }
        Ok(out)
    }

    fn reduce_power(&mut self, p: Terms, var: char, period: usize, base: &Terms) -> Result<Terms> {
        let d = p.degree_in(var);
        if d < period {
            return Ok(p);
        }
        let mut out = Terms::default();
        for i in 0..=d {
            self.charge()?;
            let mut coeff = p.coefficient_in(var, i);
            if coeff.count() == 0 {
                continue;
            }
            let q = i / period;
            let r = i % period;
            if r > 0 {
                coeff = coeff.mul(&Terms::variable(var).pow(r as u32)?)?;
            }
            if q > 0 {
                coeff = coeff.mul(&base.pow(q as u32)?)?;
            }
            out = out.add(&coeff)?;
        }
        Ok(out)
    }

    /// Reduce exact identities on the already-verified shared domain:
    /// 1. Under a shared `nonneg(u)`, `ln(u)` or `positive(u)` guard, `|u| == u` and `|-u| == u`.
    /// 2. `|u|^2 == u^2` for any `abs(u)` atom.
    /// 3. Unify roots of the same radicand `u` via `t = root_L(u)` (`L = lcm <= 12`) and `t^L = u`.
    /// 4. `cos^2 u == 1 - sin^2 u`.
    /// 5. Group exponentials by total exponent up to exact constant shifts.
    fn vanishes(&mut self, mut p: Terms, guards: &BTreeSet<char>) -> Result<bool> {
        // 1. Collect all provably nonnegative expressions from shared domain guards.
        let mut nonneg_args: Vec<A> = Vec::new();
        for &g in guards {
            if let Some((op, arg)) = self.atom_of(g) {
                if op == "nonneg" || op == "ln" || op == "positive" {
                    nonneg_args.push(arg.clone());
                }
            }
        }
        // Substitute |u| -> u (or -u) when u (or -u) is certified nonnegative on the shared domain,
        // and reduce |u|^2 -> u^2 for all abs atoms.
        let abs_atoms: Vec<(char, A)> = self
            .atoms
            .iter()
            .enumerate()
            .filter_map(|(i, (op, arg))| {
                (op == "abs").then(|| (char::from_u32(FIRST + i as u32), arg.clone()))
            })
            .filter_map(|(c, a)| c.map(|ch| (ch, a)))
            .collect();
        for (ch, arg) in abs_atoms {
            if p.degree_in(ch) == 0 || arg.bottom.degree() != 0 {
                continue;
            }
            let inv = Exact::rational(Q::one()).div(&arg.bottom.leading())?;
            let u_poly = arg.top.mul(&Terms::number(inv))?;
            let mut replaced = false;
            for nn in &nonneg_args {
                if arg.same_value(nn).unwrap_or(false) {
                    p = self.substitute_atom(p, ch, &u_poly)?;
                    replaced = true;
                    break;
                }
                if arg.clone().neg().same_value(nn).unwrap_or(false) {
                    let neg_u = u_poly.neg();
                    p = self.substitute_atom(p, ch, &neg_u)?;
                    replaced = true;
                    break;
                }
            }
            if !replaced {
                let u_sq = u_poly.mul(&u_poly)?;
                p = self.reduce_power(p, ch, 2, &u_sq)?;
            }
        }

        // 2. Group root atoms sharing the same polynomial radicand and unify via t = root_L(u).
        let root_atoms: Vec<(char, u8, A)> = self
            .atoms
            .iter()
            .enumerate()
            .filter_map(|(i, (op, arg))| {
                let n = parse_root_op(op)?;
                let ch = char::from_u32(FIRST + i as u32)?;
                Some((ch, n, arg.clone()))
            })
            .collect();
        let mut groups: Vec<(A, Vec<(char, u8)>)> = Vec::new();
        for (ch, n, arg) in root_atoms {
            if p.degree_in(ch) == 0 {
                continue;
            }
            let mut placed = false;
            for (rep, items) in &mut groups {
                if rep.same_value(&arg).unwrap_or(false) {
                    items.push((ch, n));
                    placed = true;
                    break;
                }
            }
            if !placed {
                groups.push((arg, vec![(ch, n)]));
            }
        }
        for (gidx, (rep, items)) in groups.into_iter().enumerate() {
            if rep.bottom.degree() != 0 {
                continue;
            }
            let inv = Exact::rational(Q::one()).div(&rep.bottom.leading())?;
            let u_poly = rep.top.mul(&Terms::number(inv))?;
            let mut lcm_n: u32 = 1;
            for &(_, n) in &items {
                lcm_n = lcm_n.lcm(&(n as u32));
            }
            if items.len() > 1 && lcm_n <= 12 {
                let t = char::from_u32(TEMP_ROOT_BASE + gidx as u32).ok_or_else(bad)?;
                for (ch, n) in items {
                    let mult = lcm_n / (n as u32);
                    let t_pow = Terms::variable(t).pow(mult)?;
                    p = self.substitute_atom(p, ch, &t_pow)?;
                }
                p = self.reduce_power(p, t, lcm_n as usize, &u_poly)?;
            } else {
                for (ch, n) in items {
                    p = self.reduce_power(p, ch, n as usize, &u_poly)?;
                }
            }
        }

        // 3. Reduce cos^2 u to 1 - sin^2 u.
        for &(s, c) in &self.circles {
            let d = p.degree_in(c);
            if d < 2 {
                continue;
            }
            let square = number(1).top.add(&Terms::variable(s).pow(2)?.neg())?;
            let mut reduced = Terms::default();
            for i in 0..=d {
                let mut coeff = p.coefficient_in(c, i);
                if coeff.count() == 0 {
                    continue;
                }
                if i % 2 == 1 {
                    coeff = coeff.mul(&Terms::variable(c))?
                }
                reduced = reduced.add(&coeff.mul(&square.pow((i / 2) as u32)?)?)?;
            }
            p = reduced;
        }
        if p.count() == 0 || (self.primitive && p.degree() == 0) {
            return Ok(true);
        }
        if !self.atoms.iter().any(|(op, _)| op == "exp") {
            return Ok(false);
        }
        // 4. Group like terms by total exponent (including constant exponent shifts,
        // e.g. 2^(n + 1000) - 2 * 2^(n + 999) == 0 without expanding 2^1000).
        let mut sums: Vec<(String, A, Exact)> = Vec::new();
        for (key, coeff) in p.terms() {
            let mut letters = String::new();
            let mut exponent = number(0);
            for c in key.chars() {
                if let Some((op, arg)) = self.atom_of(c) {
                    if op == "exp" {
                        exponent = exponent.combine("+", arg.clone())?;
                        continue;
                    }
                }
                letters.push(c);
            }
            let mut found = false;
            for (other, power, value) in &mut sums {
                if &letters == other {
                    self.charge()?;
                    let diff = exponent.clone().combine("-", power.clone())?;
                    if let Some(shift) = scalar(&diff) {
                        if shift.is_zero() {
                            *value = value.add(coeff)?;
                            found = true;
                            break;
                        }
                        if let Ok(scale) = shift.exp() {
                            *value = value.add(&coeff.mul(&scale)?)?;
                            found = true;
                            break;
                        }
                    }
                }
            }
            if !found {
                sums.push((letters, exponent, coeff.clone()))
            }
        }
        Ok(sums.iter().all(|(_, _, n)| n.is_zero()))
    }

    fn compare_shapes(mut self, left: &Shape, right: &Shape, euler_e: bool) -> Result<bool> {
        let mut left_vars = BTreeSet::new();
        let mut right_vars = BTreeSet::new();
        left.collect_letters(&mut left_vars, euler_e);
        right.collect_letters(&mut right_vars, euler_e);
        if !right_vars.is_subset(&left_vars) {
            return Ok(false);
        }
        self.names = left_vars;
        let a = self.read(left)?;
        self.record_domain(&a)?;
        let domain = std::mem::take(&mut self.domain);
        let b = self.read(right)?;
        self.record_domain(&b)?;
        if !domain.agrees_with(&self.domain, &self.atoms) {
            return Ok(false);
        }
        let guards = domain.guards;
        if self.primitive {
            let delta = a.combine("-", b)?;
            self.primitive = delta.bottom.degree() == 0;
            return self.vanishes(delta.top, &guards);
        }
        let p = a.top.mul(&b.bottom)?.add(&b.top.mul(&a.bottom)?.neg())?;
        self.vanishes(p, &guards)
    }

    fn proportional_terms(&mut self, l: &Terms, r: &Terms, guards: &BTreeSet<char>) -> Result<Option<Exact>> {
        if l.count() == 0 || r.count() == 0 {
            return Ok(None);
        }
        let c = l.leading().div(&r.leading())?;
        if c.is_zero() {
            return Ok(None);
        }
        let diff = l.add(&r.mul(&Terms::number(c.clone()))?.neg())?;
        if self.vanishes(diff, guards)? {
            Ok(Some(c))
        } else {
            Ok(None)
        }
    }

    fn compare_relations(
        mut self,
        al: &Shape,
        ar: &Shape,
        bl: &Shape,
        br: &Shape,
        op: &str,
        euler_e: bool,
    ) -> Result<bool> {
        let mut left_vars = BTreeSet::new();
        let mut right_vars = BTreeSet::new();
        al.collect_letters(&mut left_vars, euler_e);
        ar.collect_letters(&mut left_vars, euler_e);
        bl.collect_letters(&mut right_vars, euler_e);
        br.collect_letters(&mut right_vars, euler_e);
        if !right_vars.is_subset(&left_vars) {
            return Ok(false);
        }
        self.names = left_vars.clone();
        let a = self.read(al)?.combine("-", self.read(ar)?)?;
        self.record_domain(&a)?;
        let domain = std::mem::take(&mut self.domain);
        let b = self.read(bl)?.combine("-", self.read(br)?)?;
        self.record_domain(&b)?;
        if !domain.agrees_with(&self.domain, &self.atoms) {
            return Ok(false);
        }
        let guards = domain.guards;
        let l = a.top.mul(&b.bottom)?;
        let r = b.top.mul(&a.bottom)?;
        if l.count() == 0 {
            return Ok(r.count() == 0 && left_vars == right_vars);
        }
        if r.count() == 0 {
            return Ok(false);
        }
        if op == "=" {
            if self.proportional_terms(&a.top, &b.top, &guards)?.is_some() {
                return Ok(true);
            }
            return Ok(self.proportional_terms(&l, &r, &guards)?.is_some());
        }
        let Some(scale) = self.proportional_terms(&l, &r, &guards)? else {
            return Ok(false);
        };
        Ok(scale.sign()?.is_gt())
    }

    fn compare(mut self, left: &Value, right: Either<'_>) -> Result<bool> {
        let a = self.value(left)?;
        if self
            .binding
            .as_ref()
            .is_some_and(|(given, old, _)| given != old && self.names.contains(given))
        {
            return Err(bad());
        }
        self.record_domain(&a)?;
        let domain = std::mem::take(&mut self.domain);
        let b = match right {
            Either::Value(x) => self.value(x)?,
            Either::Shape(v) => self.read(v)?,
        };
        self.record_domain(&b)?;
        if !domain.agrees_with(&self.domain, &self.atoms) {
            return Ok(false);
        }
        let guards = domain.guards;
        if self.primitive {
            let delta = a.combine("-", b)?;
            self.primitive = delta.bottom.degree() == 0;
            return self.vanishes(delta.top, &guards);
        }
        let p = a.top.mul(&b.bottom)?.add(&b.top.mul(&a.bottom)?.neg())?;
        self.vanishes(p, &guards)
    }
}

fn parse_root_op(op: &str) -> Option<u8> {
    op.strip_prefix("root")?.parse::<u8>().ok()
}

fn is_even_root_op(op: &str) -> bool {
    parse_root_op(op).is_some_and(|n| n % 2 == 0)
}

enum Either<'a> {
    Value(&'a Value),
    Shape(&'a Shape),
}
/// A false return means the proof did not close. It is not a counterexample.
pub fn same_functions(a: &Value, b: &Value) -> bool {
    Proof::default()
        .compare(a, Either::Value(b))
        .unwrap_or(false)
}
/// Exact domain-aware comparison of two written symbolic expressions without requiring simplified key form.
/// Returns None if either expression cannot be parsed into the symbolic grammar.
pub fn same_symbolic_texts(a: &str, b: &str, up_to_constant: bool) -> Option<bool> {
    same_symbolic_texts_opts(a, b, up_to_constant, true, false)
}
/// Configurable exact domain-aware symbolic comparison between key `a` and student expression `b`.
pub fn same_symbolic_texts_opts(
    a: &str,
    b: &str,
    up_to_constant: bool,
    euler_e: bool,
    allow_trivial_terms: bool,
) -> Option<bool> {
    let sa = parse_with(a, true, true)?;
    let sb = parse_with(b, true, true)?;
    Some(
        Proof {
            primitive: up_to_constant,
            allow_trivial_terms,
            settle_const_abs: true,
            ..Proof::default()
        }
        .compare_shapes(&sa, &sb, euler_e)
        .unwrap_or(false),
    )
}
/// Exact domain-aware comparison of two equations or inequalities (`=`, `<`, `>`, `<=`, `>=`, `≤`, `≥`).
pub fn same_symbolic_relation(
    a_left: &str,
    a_op: &str,
    a_right: &str,
    b_left: &str,
    b_op: &str,
    b_right: &str,
    euler_e: bool,
) -> Option<bool> {
    fn norm<'a>(l: &'a str, op: &'a str, r: &'a str) -> Option<(&'a str, &'static str, &'a str)> {
        match op {
            "=" => Some((l, "=", r)),
            "<" => Some((l, "<", r)),
            ">" => Some((r, "<", l)),
            "≤" | "<=" => Some((l, "≤", r)),
            "≥" | ">=" => Some((r, "≤", l)),
            _ => None,
        }
    }
    let (al_s, op_a, ar_s) = norm(a_left, a_op, a_right)?;
    let (bl_s, op_b, br_s) = norm(b_left, b_op, b_right)?;
    if op_a != op_b {
        return Some(false);
    }
    let al = parse_with(al_s, true, true)?;
    let ar = parse_with(ar_s, true, true)?;
    let bl = parse_with(bl_s, true, true)?;
    let br = parse_with(br_s, true, true)?;
    Some(
        Proof {
            allow_trivial_terms: !euler_e,
            settle_const_abs: true,
            ..Proof::default()
        }
        .compare_relations(&al, &ar, &bl, &br, op_a, euler_e)
        .unwrap_or(false),
    )
}
/// Exact domain-aware comparison of a computed Value against a written student expression without requiring
/// simplified key form.
pub fn same_symbolic_value(v: &Value, text: &str, up_to_constant: bool) -> Option<bool> {
    let shape = parse_with(text, true, true)?;
    Some(
        Proof {
            primitive: up_to_constant,
            allow_trivial_terms: matches!(
                v,
                Value::Poly(_) | Value::Multi(_) | Value::Fraction(_) | Value::Algebraic(_)
            ),
            settle_const_abs: true,
            ..Proof::default()
        }
        .compare(v, Either::Shape(&shape))
        .unwrap_or(false),
    )
}
pub(crate) fn matches_function(v: &Value, text: &str) -> bool {
    let Some(shape) = parse_with(text, true, true) else {
        return false;
    };
    Proof::default()
        .compare(v, Either::Shape(&shape))
        .unwrap_or(false)
        && finished_function(v, text, 0)
}

/// Whether a printing of v reads back as v, where that can be told: a printing that the proof reads as another value
/// does not.
pub(crate) fn reads_back(v: &Value, text: &str) -> bool {
    let Some(shape) = parse_with(text, true, true) else {
        return true;
    };
    Proof::default().compare(v, Either::Shape(&shape)).unwrap_or(true)
}

/// Whether a stated key of a function with the value of v is finished: nothing is left to do in it, and it has no
/// more terms than the answer has, and spare ones at most: sin²x and not 1 − cos²x. Where it cannot be told, it is.
pub(crate) fn finished_function(v: &Value, text: &str, spare: usize) -> bool {
    told_finished(v, text, spare).unwrap_or(true)
}

/// The same, and nothing where it cannot be told.
fn told_finished(v: &Value, text: &str, spare: usize) -> Option<bool> {
    // Here a fraction of whole numbers is read as written, so that 6/4 is not taken for 3/2.
    let shape = parse_with(text, false, true)?;
    let mut proof = Proof::default();
    proof.value(v).ok()?;
    proof.read(&shape).ok()?;
    if proof.left_to_do(&shape) {
        return Some(false);
    }
    // The answer's terms are those of its finished form, whatever the check built: 1 for sin²x + cos²x, and three
    // for |x − 1|². An angle doubled is counted as it is written, so that cos 2x is one term and 1 − 2 sin²x two.
    let mut count = Proof {
        whole_angles: true,
        ..Proof::default()
    };
    let (value, stated) = (count.value(v).ok()?, count.read(&shape).ok()?);
    let answer = match count.lowest(value.top.clone(), value.bottom.clone()) {
        Ok(lowest) => finished::terms(&lowest),
        Err(_) => finished::terms(&value),
    };
    Some(finished::terms(&stated) <= answer + spare)
}

pub(crate) fn matches_primitive(v: &Value, text: &str) -> bool {
    let Some(shape) = parse_with(text, true, true) else {
        return false;
    };
    Proof {
        primitive: true,
        ..Proof::default()
    }
    .compare(v, Either::Shape(&shape))
    .unwrap_or(false)
        && finished_function(v, text, 1)
}

/// The same expression after a capture-free renaming or translation of
/// an integral or summation variable. Never compare only the two totals.
pub(crate) fn matches_bound(
    v: &Value,
    text: &str,
    actual: char,
    original: char,
    shift: &Q,
) -> Option<bool> {
    let variable = name(original)
        .combine("+", constant(Exact::rational(shift.clone())))
        .ok()?;
    let proof = Proof {
        binding: Some((actual, original, variable)),
        ..Proof::default()
    };
    let shape = parse_with(text, true, true)?;
    proof.compare(v, Either::Shape(&shape)).ok()
}
