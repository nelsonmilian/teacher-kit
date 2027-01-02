//! A finite union of translates of a one-dimensional lattice. Store rational
//! coefficients (a number and a multiple of π) so no angle comparisons use floats.
use crate::{trig, MathError, PiExpr, Rational as Q, Sparse, Value};
use num_integer::Integer;
use num_traits::ToPrimitive;
use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;

type Result<T> = std::result::Result<T, MathError>;
fn bad(why: &str) -> MathError {
    MathError::DomainError(why.into())
}
/// How a family of angles is written, said after a refusal of one.
const EVERY: &str = "Every(PI / 6, 2 * PI) is π/6 + 2πk, and Every(30, 360, \"°\") is 30° + 360°k";
/// A number placed among the steps where π, bounded to the places the kit holds, cannot tell which side it is on.
fn too_near() -> MathError {
    bad("A number here is too near a whole number of steps to tell which side of it it is on, with π to the 210 places the kit holds.")
}
/// More starts in one turn than are kept.
fn too_many() -> MathError {
    bad("These come to more than 360 starts in one turn, which is more than is kept here.")
}

/// A stated family with what says its letter is a whole number taken off its end, where it is said: ", k ∈ ℤ",
/// "\\quad k \\in \\mathbb{Z}", "\\text{ for any integer } k" and ", \\text{where k is a whole number}".
fn whole_k_said(stated: &str) -> &str {
    let s = stated.trim_end();
    // Words that say it: an integer, a whole number or un entero, with the letter after them or inside.
    if let Some(at) = s.rfind("\\text") {
        let said = s[at + 5..].trim_start().strip_prefix('{').and_then(|rest| rest.split_once('}'));
        if let Some((words, after)) = said {
            let words = words.to_lowercase();
            let after = after.trim().trim_end_matches('.').trim_end();
            let letter = after.is_empty() || (after.len() == 1 && after.as_bytes()[0].is_ascii_lowercase());
            if letter && !words.contains('{') && ["integer", "whole number", "entero"].iter().any(|w| words.contains(w)) {
                return s[..at].trim_end().trim_end_matches(',').trim_end();
            }
        }
    }
    // The letter in the integers, after a comma, a space or words.
    let compact = |t: &str| t.split_whitespace().collect::<String>();
    for z in ["\\mathbb{Z}", "\\mathbb Z", "\\Z", "ℤ"] {
        let Some(rest) = s.strip_suffix(z) else { continue };
        let rest = rest.trim_end();
        let Some(rest) = rest.strip_suffix("\\in").or_else(|| rest.strip_suffix('∈')) else { break };
        let rest = rest.trim_end();
        let Some(letter) = rest.chars().last().filter(char::is_ascii_lowercase) else { break };
        let mut rest = rest[..rest.len() - letter.len_utf8()].trim_end();
        loop {
            let before = rest;
            for apart in [",", ";", "\\quad", "\\qquad", "\\;", "\\,"] {
                rest = rest.strip_suffix(apart).unwrap_or(rest).trim_end();
            }
            if let Some(open) = rest.strip_suffix('}').and_then(|t| t.rfind("\\text")) {
                if !compact(&rest[open..]).trim_start_matches("\\text{").contains('{') {
                    rest = rest[..open].trim_end();
                }
            }
            if rest == before {
                break;
            }
        }
        if rest != s && !rest.is_empty() {
            return rest;
        }
        break;
    }
    s
}

/// A number a + bπ, as (a, b): the number beside π, then the multiple of π. In a family without π, b is 0.
type Point = (Q, Q);

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Periodic {
    /// Where each family starts, from 0 up to the period, the least first.
    pub starts: Vec<Point>,
    /// The step: a multiple of π where `pi` is set, otherwise the number itself.
    pub period: Q,
    pi: bool,
    degrees: bool,
    letter: char,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub excluded: Vec<String>,
}

/// A step: a multiple of π, or a number where there is no π.
fn step(x: &Value, pi: bool) -> Result<Q> {
    match x {
        Value::Pi(p) if pi && p.rational.is_zero() => Ok(p.pi_coeff.clone()),
        Value::Rational(q) if !pi || q.is_zero() => Ok(q.clone()),
        _ => Err(bad(&format!("A step is a fraction or a multiple of π, and {x} is neither: {EVERY}."))),
    }
}
/// A start: beside a step of π it may be any number a + bπ, as 0.34 or π/6 + 1.
fn point(x: &Value, pi: bool) -> Result<Point> {
    match x {
        Value::Pi(p) if pi => Ok((p.rational.clone(), p.pi_coeff.clone())),
        Value::Rational(q) => Ok((q.clone(), Q::zero())),
        Value::Pi(_) => Err(bad(&format!(
            "The steps here have no π, and {x} does. A number with π goes with a step of π: Every(PI / 6, 2 * PI)."
        ))),
        _ => Err(bad(&format!("A number here is a fraction, or a fraction and a multiple of π, and {x} is neither: {EVERY}."))),
    }
}
/// The whole number at or below (a + bπ)/(cπ), or a/c without π: π is bounded more closely until the two bounds have
/// the same whole number below them, which they come to as the number is not whole where a is not 0.
fn floor_of(x: &Point, c: &Q, pi: bool) -> Result<Q> {
    let whole = |q: Q| Q::new(q.floor(), 1.into());
    if !pi {
        return whole(x.0.checked_div(c)?);
    }
    let turns = x.1.checked_div(c)?;
    if x.0.is_zero() {
        return whole(turns);
    }
    for places in [20, 40, 80, 160, 210] {
        let (lo, hi) = crate::approx::pi_bounds(places);
        let ends = [x.0.checked_div(&(c.clone() * lo))?, x.0.checked_div(&(c.clone() * hi))?];
        let (least, most) = if ends[0] <= ends[1] { (&ends[0], &ends[1]) } else { (&ends[1], &ends[0]) };
        let (low, high) = (whole(least.clone() + turns.clone())?, whole(most.clone() + turns.clone())?);
        if low == high {
            return Ok(low);
        }
    }
    Err(too_near())
}
/// How a + bπ stands to c + dπ: by the sign of their difference, decided with π bounded as closely as it needs, up to
/// the 210 places the kit holds; a fraction nearer π than that is refused.
fn order(x: &Point, y: &Point) -> Result<std::cmp::Ordering> {
    let (a, b) = (x.0.clone() - y.0.clone(), x.1.clone() - y.1.clone());
    if b.is_zero() {
        return Ok(a.cmp(&Q::zero()));
    }
    // a + bπ has the sign of b where −a/b is below π, and the other sign where it is above.
    let at = (-a).checked_div(&b)?;
    for places in [40, 160, 210] {
        let (lo, hi) = crate::approx::pi_bounds(places);
        if at < lo || at > hi {
            let above = (at < lo) == (b > Q::zero());
            return Ok(if above { std::cmp::Ordering::Greater } else { std::cmp::Ordering::Less });
        }
    }
    Err(too_near())
}
/// Points from the least.
fn sorted(points: impl IntoIterator<Item = Point>) -> Result<Vec<Point>> {
    let mut out: Vec<Point> = vec![];
    for x in points {
        let mut at = out.len();
        while at > 0 && order(&out[at - 1], &x)?.is_gt() {
            at -= 1;
        }
        out.insert(at, x);
    }
    Ok(out)
}
fn integer(x: i64) -> Q {
    Q::from_i64(x)
}

impl Periodic {
    pub fn every(args: &[Value]) -> Result<Self> {
        let degrees = match args.get(2) {
            None => false,
            Some(Value::Text(s)) if s == "°" => true,
            Some(other) => {
                return Err(bad(&format!(
                    "Every takes where to start, the step, and \"°\" where they are in degrees, not {other}: {EVERY}."
                )))
            }
        };
        let pi = matches!(args[1], Value::Pi(_));
        if pi && degrees {
            return Err(bad(&format!("A step of π is in radians, so it takes no \"°\": {EVERY}.")));
        }
        Self::new(vec![(point(&args[0], pi)?, step(&args[1], pi)?)], pi, degrees, 'k')
    }
    /// Every angle whose sine, cosine or tangent is one of the values: none for a sine or cosine past 1 or −1.
    pub fn inverse(name: &str, value: &Value) -> Result<Self> {
        let values = match value {
            Value::List(v) | Value::Set(v) => v.as_slice(),
            v => std::slice::from_ref(v),
        };
        if values.len() > 180 {
            return Err(bad(&format!("{name}.all takes at most 180 values at once, and this has {}.", values.len())));
        }
        let one = Value::Rational(Q::one());
        let mut families = Vec::new();
        for v in values {
            if name != "atan" && v.is_real_number() {
                let size = if crate::approx::compare(v, &Value::Rational(Q::zero()))?.is_lt() {
                    crate::approx::compare(&Value::Rational(-Q::one()), v)?
                } else {
                    crate::approx::compare(v, &one)?
                };
                if size.is_gt() {
                    continue;
                }
            }
            let b = trig::inverse_angle(name, v)?.pi_coeff;
            let at = |x: Q| (Q::zero(), x);
            match name {
                "asin" => families.extend([(at(b.clone()), integer(2)), (at(Q::one() - b), integer(2))]),
                "acos" => families.extend([(at(b.clone()), integer(2)), (at(-b), integer(2))]),
                "atan" => families.push((at(b), Q::one())),
                _ => return Err(bad("Every angle with a sine, cosine or tangent is asin.all, acos.all or atan.all.")),
            }
        }
        Self::new(families, true, false, 'k')
    }
    /// x moved by a number of steps: along π where there is π.
    fn moved(&self, x: &Point, by: Q) -> Point {
        if self.pi { (x.0.clone(), x.1.clone() + by) } else { (x.0.clone() + by, x.1.clone()) }
    }
    /// x less every whole period it holds: from 0 up to the period.
    fn residue(&self, x: &Point, period: &Q) -> Result<Point> {
        let turns = floor_of(x, period, self.pi)?;
        Ok(self.moved(x, -(turns * period.clone())))
    }
    fn new(families: Vec<(Point, Q)>, pi: bool, degrees: bool, letter: char) -> Result<Self> {
        let mut period = Q::one();
        for (i, (b, p)) in families.iter().enumerate() {
            if p.is_zero() {
                return Err(bad(&format!("A step of 0 never moves, so Every takes a step that is not zero: {EVERY}.")));
            }
            if p.bits().max(b.0.bits()).max(b.1.bits()) > 512 {
                return Err(bad("A start or a step here is too long a number to keep: past 512 bits."));
            }
            period = if i == 0 {
                p.abs()
            } else {
                Q::new(period.numer().lcm(p.numer()), period.denom().gcd(p.denom()))?
            };
            if period.bits() > 512 {
                return Err(bad("These steps do not fit together: the shortest step that is a whole number of each is too long to keep."));
            }
        }
        let empty = Self { starts: vec![], period: period.clone(), pi, degrees, letter, excluded: vec![] };
        let mut starts = BTreeSet::new();
        for (b, p) in families {
            let step = p.abs();
            let count = period
                .checked_div(&step)?
                .numer()
                .to_i64()
                .filter(|x| *x <= 360)
                .ok_or_else(too_many)?;
            for j in 0..count {
                starts.insert(empty.residue(&empty.moved(&b, integer(j) * step.clone()), &period)?);
                if starts.len() > 360 {
                    return Err(too_many());
                }
            }
        }
        // A shorter period must permute all the residues, so the number of
        // its copies in the original period must divide the residue count.
        for k in (2..=starts.len()).rev() {
            if starts.len() % k != 0 {
                continue;
            }
            let step = period.checked_div(&integer(k as i64))?;
            if starts.iter().all(|x| {
                empty.residue(&empty.moved(x, step.clone()), &period).is_ok_and(|r| starts.contains(&r))
            }) {
                period = step;
                break;
            }
        }
        let end = empty.moved(&(Q::zero(), Q::zero()), period.clone());
        let mut kept = vec![];
        for x in starts {
            if order(&x, &end)?.is_lt() {
                kept.push(x);
            }
        }
        Ok(Self { starts: sorted(kept)?, period, pi, degrees, letter, excluded: vec![] })
    }
    pub fn letter(&self) -> char {
        self.letter
    }
    pub fn is_radians(&self) -> bool {
        !self.degrees && self.pi
    }
    pub fn with_excluded(mut self, excluded: Vec<String>) -> Self {
        self.excluded = excluded;
        self
    }
    pub fn contains_point(&self, p: &Point) -> Result<bool> {
        let r = self.residue(p, &self.period)?;
        for s in &self.starts {
            if order(s, &r)?.is_eq() {
                return Ok(true);
            }
        }
        Ok(false)
    }
    fn families(&self) -> impl Iterator<Item = (Point, Q)> + '_ {
        self.starts.iter().map(|x| (x.clone(), self.period.clone()))
    }
    pub fn transform(&self, method: &str, args: &[Value]) -> Result<Self> {
        if method == "letter" {
            let [Value::Text(s)] = args else {
                return Err(bad("letter takes one small letter in quotes: .letter(\"n\")."));
            };
            if s == "i" {
                return Err(bad("i is the imaginary unit, so it does not count the steps. letter takes another small letter: .letter(\"n\")."));
            }
            if s.len() != 1 || !s.as_bytes()[0].is_ascii_lowercase() {
                return Err(bad(&format!("letter takes one small letter, and {s:?} is not one: .letter(\"n\").")));
            }
            let new_letter = s.as_bytes()[0] as char;
            let old_letter = self.letter;
            let excluded = self
                .excluded
                .iter()
                .map(|ex| {
                    if let Some(prefix) = ex.strip_suffix(old_letter) {
                        format!("{prefix}{new_letter}")
                    } else {
                        ex.clone()
                    }
                })
                .collect();
            return Ok(Self {
                letter: new_letter,
                excluded,
                ..self.clone()
            });
        }
        if method == "and" {
            let another = "and takes another answer of this kind, as asin.all(1 / 2) or Every(0, PI) is.";
            let [Value::Structured(x)] = args else {
                return Err(bad(another));
            };
            let crate::Structured::Periodic { series: other } = x.as_ref() else {
                return Err(bad(another));
            };
            if self.degrees != other.degrees {
                return Err(bad("and takes two answers that are both in degrees or both in radians."));
            }
            if self.pi != other.pi {
                return Err(bad(
                    "These steps do not fit together: one is a multiple of π and the other is not, so no step is a whole number of both.",
                ));
            }
            return Self::new(
                self.families().chain(other.families()).collect(),
                self.pi,
                self.degrees,
                self.letter,
            );
        }
        let (mut pi, mut degrees) = (self.pi, self.degrees);
        // Each family's start and step taken to the new ones.
        let scaled = |k: &Q| -> Vec<(Point, Q)> {
            self.families().map(|((a, b), p)| ((a * k.clone(), b * k.clone()), p * k.clone())).collect()
        };
        // Into or out of π: only starts that are all a multiple of π, or have none, are carried.
        let pure = self.starts.iter().all(|x| x.0.is_zero());
        let families = match (method, args) {
            ("add" | "sub", [v]) => {
                let (a, b) = point(v, pi)?;
                let sign = if method == "add" { Q::one() } else { -Q::one() };
                self.families()
                    .map(|(x, p)| ((x.0 + sign.clone() * a.clone(), x.1 + sign.clone() * b.clone()), p))
                    .collect()
            }
            ("mul", [Value::Rational(v)]) => scaled(v),
            ("mul", [Value::Pi(v)]) if !pi && !degrees && v.rational.is_zero() => {
                pi = true;
                self.families()
                    .map(|((a, _), p)| ((Q::zero(), a * v.pi_coeff.clone()), p * v.pi_coeff.clone()))
                    .collect()
            }
            ("div", [Value::Rational(v)]) => scaled(&Q::one().checked_div(v)?),
            ("div", [Value::Pi(v)]) if pi && pure && !degrees && v.rational.is_zero() => {
                pi = false;
                let k = Q::one().checked_div(&v.pi_coeff)?;
                self.families().map(|((_, b), p)| ((b * k.clone(), Q::zero()), p * k.clone())).collect()
            }
            ("inDegrees", []) if degrees => return Ok(self.clone()),
            ("inDegrees", []) if pi && pure => {
                pi = false;
                degrees = true;
                let k = integer(180);
                self.families().map(|((_, b), p)| ((b * k.clone(), Q::zero()), p * k.clone())).collect()
            }
            ("inDegrees", []) if pi => {
                return Err(bad(
                    "A start beside π, as 0.34 + 2πk, is not a whole multiple of π, so it has no exact number of degrees.",
                ))
            }
            ("inDegrees", []) => {
                return Err(bad(
                    "These have no π, so they have no exact number of degrees. A family in degrees is given in degrees: Every(30, 360, \"°\").",
                ))
            }
            ("mul", [Value::Pi(_)]) if degrees => {
                return Err(bad("A family in degrees takes no π. Multiply it by a number, as .mul(2), or give it in radians."))
            }
            ("mul", [Value::Pi(_)]) if pi => {
                return Err(bad("These have π in them already, and π times π is no angle here. Multiply by a number, as .mul(2)."))
            }
            ("div", [Value::Pi(_)]) => {
                return Err(bad(
                    "div(PI) takes a family of whole multiples of π, in radians, out of π: Every(PI / 6, 2 * PI).div(PI) is 1/6 + 2k.",
                ))
            }
            _ => {
                return Err(bad(&format!(
                    "{method} cannot take this here. A family of angles is moved with add and sub, scaled with mul and \
                     div by a fraction, carried into π and out of it with mul(PI) and div(PI) in radians, and written in \
                     degrees with inDegrees(): asin.all(1 / 2).div(2) is every x with sin 2x = 1/2."
                )))
            }
        };
        if families.iter().any(|(_, p): &(Point, Q)| p.is_zero()) {
            return Err(bad(&format!("{method} takes a number that is not zero: every angle times 0 is 0, which has no step.")));
        }
        Self::new(families, pi, degrees, self.letter)
    }
    fn amount(&self, (a, b): Point) -> Value {
        if self.pi && !b.is_zero() {
            Value::Pi(PiExpr { rational: a, pi_coeff: b })
        } else {
            Value::Rational(a)
        }
    }
    pub fn within(&self, args: &[Value]) -> Result<Value> {
        let (a, b) = (point(&args[0], self.pi)?, point(&args[1], self.pi)?);
        let bounds = match args.get(2) {
            None => "[)",
            Some(Value::Text(s)) if matches!(s.as_str(), "[]" | "[)" | "(]" | "()") => s,
            _ => {
                return Err(bad(
                    "within takes the two ends of a stretch, and how each is closed if not as 0 ≤ x < 2π is: within(0, 2 * PI), or within(0, 2 * PI, \"[]\").",
                ))
            }
        };
        let mut results = vec![];
        for start in &self.starts {
            let gap = (a.0.clone() - start.0.clone(), a.1.clone() - start.1.clone());
            let k = floor_of(&gap, &self.period, self.pi)?;
            let mut x = self.moved(start, k * self.period.clone());
            loop {
                let (to_a, to_b) = (order(&x, &a)?, order(&x, &b)?);
                if !(to_b.is_lt() || to_b.is_eq() && bounds.ends_with(']')) {
                    break;
                }
                if to_a.is_gt() || to_a.is_eq() && bounds.starts_with('[') {
                    results.push(x.clone())
                }
                if results.len() > 1000 {
                    return Err(MathError::DomainError(
                        "More than 1000 solutions in this interval.".into(),
                    ));
                }
                x = self.moved(&x, self.period.clone());
            }
        }
        let results = sorted(results)?;
        // The solutions in a stretch have no order of their own: they are a set, written from the least.
        Ok(Value::Set(
            results.into_iter().map(|x| self.amount(x)).collect(),
        ))
    }
    pub fn format(&self, tex: bool) -> String {
        if self.starts.is_empty() {
            return "∅".into();
        }
        let show = |x: &Point| {
            let v = self.amount(x.clone());
            let mark = if !self.degrees {
                ""
            } else if tex {
                "^\\circ"
            } else {
                "°"
            };
            let mut s = if tex {
                v.to_latex(None).unwrap_or_else(|| v.to_string())
            } else {
                v.to_string()
            };
            s.push_str(mark);
            s
        };
        let p = if !self.degrees && !self.pi && self.period.is_one() {
            String::new()
        } else {
            show(&self.moved(&(Q::zero(), Q::zero()), self.period.clone()))
        };
        // A command runs into the letter after it, \circk or \pik, unless a space ends it.
        let apart = if tex && (p.ends_with("\\pi") || p.ends_with("\\circ")) { " " } else { "" };
        let step = format!("{p}{apart}{}", self.letter);
        self.starts
            .iter()
            .map(|b| {
                if b.0.is_zero() && b.1.is_zero() {
                    step.clone()
                } else {
                    format!("{} + {step}", show(b))
                }
            })
            .collect::<Vec<_>>()
            .join(", ")
    }
    pub fn matches(&self, stated: &str) -> bool {
        if stated.len() > 4096 {
            return false;
        }
        let mut s = stated
            .trim()
            .replace("\\pi", "π")
            .replace("\\pm", "±")
            .replace("^{\\circ}", "°")
            .replace("^\\circ", "°");
        if self.starts.is_empty() {
            // Words are read as words, set in LaTeX or not: \text{no solution} is no solution.
            let words = crate::text::unwrapped(&s, crate::text::WORDS).trim().to_lowercase();
            return matches!(words.as_str(), "∅" | "no solution" | "no solutions" | "none" | "\\emptyset" | "sin solución");
        }
        s = whole_k_said(&s).to_owned();
        let mut families = vec![];
        for field in s.split([',', ';']) {
            let mut part = field.trim();
            if let Some((lhs, rhs)) = part.split_once('=') {
                if lhs.trim().len() != 1 && !matches!(lhs.trim(), "θ" | "\\theta") {
                    return false;
                }
                part = rhs.trim();
            }
            if part.contains('°') != self.degrees
                || part.contains('π') != self.pi
                || part.contains('Z')
            {
                return false;
            }
            let part = part
                .replace('°', "")
                .replace('π', "Z")
                .replace("\\cdot", "*")
                .replace("\\times", "*")
                .replace("\\left", "")
                .replace("\\right", "");
            let vars = part
                .replace("\\frac", "")
                .replace("\\dfrac", "")
                .replace("\\tfrac", "")
                .chars()
                .filter(|c| c.is_ascii_alphabetic() && *c != 'Z')
                .collect::<BTreeSet<_>>();
            if vars.len() != 1 {
                return false;
            }
            let k = *vars.first().unwrap();
            if !k.is_ascii_lowercase() || k == 'i' {
                return false;
            }
            let terms = if part.contains('±') {
                vec![part.replace('±', "+"), part.replace('±', "-")]
            } else {
                vec![part]
            };
            for term in terms {
                // Each family is written out: 2π/12 + 2πk and 0 + πk are not.
                let Ok(p) = Sparse::read(&term) else {
                    return false;
                };
                if !p.written_out(&term) {
                    return false;
                }
                let prefix = if self.pi { "Z" } else { "" };
                let start = p.coefficient(prefix);
                // Beside a step of π a start may have a number of its own, as 0.34 + 2πk.
                let beside = if self.pi { p.coefficient("") } else { Q::zero() };
                let step = p.coefficient(&format!("{prefix}{k}"));
                if step.is_zero() || p.term_count() != 1 + usize::from(!start.is_zero()) + usize::from(!beside.is_zero()) {
                    return false;
                }
                let start = if self.pi { (beside, start) } else { (start, Q::zero()) };
                families.push((start, step));
                if families.len() > 360 {
                    return false;
                }
            }
        }
        Self::new(families, self.pi, self.degrees, self.letter).is_ok_and(|v| {
            v.starts == self.starts
                && v.period == self.period
                && v.pi == self.pi
                && v.degrees == self.degrees
                && v.letter == self.letter
        })
    }
}
