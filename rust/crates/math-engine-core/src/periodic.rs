//! A finite union of translates of a one-dimensional lattice. Store a
//! rational coefficient (possibly of π) so no angle comparisons use floats.
use crate::{trig, MathError, PiExpr, Rational as Q, Sparse, Value};
use num_integer::Integer;
use num_traits::ToPrimitive;
use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;

type Result<T> = std::result::Result<T, MathError>;
fn bad() -> MathError {
    MathError::DomainError(
        "Use compatible bases and nonzero periods in the same angle units.".into(),
    )
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Periodic {
    pub starts: Vec<Q>,
    pub period: Q,
    pi: bool,
    degrees: bool,
    letter: char,
}

fn coefficient(x: &Value, pi: bool) -> Result<Q> {
    match x {
        Value::Pi(p) if pi && p.rational.is_zero() => Ok(p.pi_coeff.clone()),
        Value::Rational(q) if !pi || q.is_zero() => Ok(q.clone()),
        _ => Err(bad()),
    }
}
fn residue(x: &Q, p: &Q) -> Result<Q> {
    Ok(x.clone() - p.clone() * Q::new(x.checked_div(p)?.floor(), 1.into())?)
}
fn integer(x: i64) -> Q {
    Q::from_i64(x)
}

impl Periodic {
    pub fn every(args: &[Value]) -> Result<Self> {
        let degrees = match args.get(2) {
            None => false,
            Some(Value::Text(s)) if s == "°" => true,
            _ => return Err(bad()),
        };
        let pi = matches!(args[1], Value::Pi(_));
        if pi && degrees {
            return Err(bad());
        }
        Self::new(
            vec![(coefficient(&args[0], pi)?, coefficient(&args[1], pi)?)],
            pi,
            degrees,
            'k',
        )
    }
    pub fn inverse(name: &str, value: &Value) -> Result<Self> {
        let values = match value {
            Value::List(v) | Value::Set(v) => v.as_slice(),
            v => std::slice::from_ref(v),
        };
        if values.len() > 180 {
            return Err(bad());
        }
        let mut families = Vec::new();
        for v in values {
            let b = trig::inverse_angle(name, v)?.pi_coeff;
            match name {
                "asin" => families.extend([(b.clone(), integer(2)), (Q::one() - b, integer(2))]),
                "acos" => families.extend([(b.clone(), integer(2)), (-b, integer(2))]),
                "atan" => families.push((b, Q::one())),
                _ => return Err(bad()),
            }
        }
        Self::new(families, true, false, 'k')
    }
    fn new(families: Vec<(Q, Q)>, pi: bool, degrees: bool, letter: char) -> Result<Self> {
        let mut period = Q::one();
        for (i, (b, p)) in families.iter().enumerate() {
            if p.is_zero() || p.bits().max(b.bits()) > 512 {
                return Err(bad());
            }
            period = if i == 0 {
                p.abs()
            } else {
                Q::new(period.numer().lcm(p.numer()), period.denom().gcd(p.denom()))?
            };
            if period.bits() > 512 {
                return Err(bad());
            }
        }
        let mut starts = BTreeSet::new();
        for (b, p) in families {
            let step = p.abs();
            let count = period
                .checked_div(&step)?
                .numer()
                .to_i64()
                .filter(|x| *x <= 360)
                .ok_or_else(bad)?;
            for j in 0..count {
                starts.insert(residue(&(b.clone() + integer(j) * step.clone()), &period)?);
                if starts.len() > 360 {
                    return Err(bad());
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
                residue(&(x.clone() + step.clone()), &period).is_ok_and(|r| starts.contains(&r))
            }) {
                period = step;
                break;
            }
        }
        let starts = starts.into_iter().take_while(|x| x < &period).collect();
        Ok(Self {
            starts,
            period,
            pi,
            degrees,
            letter,
        })
    }
    fn families(&self) -> impl Iterator<Item = (Q, Q)> + '_ {
        self.starts.iter().map(|x| (x.clone(), self.period.clone()))
    }
    pub fn transform(&self, method: &str, args: &[Value]) -> Result<Self> {
        if method == "letter" {
            let [Value::Text(s)] = args else {
                return Err(bad());
            };
            if s.len() != 1 || !s.as_bytes()[0].is_ascii_lowercase() || s == "i" {
                return Err(bad());
            }
            return Ok(Self {
                letter: s.as_bytes()[0] as char,
                ..self.clone()
            });
        }
        if method == "and" {
            let [Value::Structured(x)] = args else {
                return Err(bad());
            };
            let crate::Structured::Periodic { series: other } = x.as_ref() else {
                return Err(bad());
            };
            if self.pi != other.pi || self.degrees != other.degrees {
                return Err(bad());
            }
            return Self::new(
                self.families().chain(other.families()).collect(),
                self.pi,
                self.degrees,
                self.letter,
            );
        }
        let (mut pi, mut degrees) = (self.pi, self.degrees);
        let (scale, shift) = match (method, args) {
            ("add", [v]) => (Q::one(), coefficient(v, pi)?),
            ("sub", [v]) => (Q::one(), -coefficient(v, pi)?),
            ("mul", [Value::Rational(v)]) => (v.clone(), Q::zero()),
            ("mul", [Value::Pi(v)]) if !pi && !degrees && v.rational.is_zero() => {
                pi = true;
                (v.pi_coeff.clone(), Q::zero())
            }
            ("div", [Value::Rational(v)]) => (Q::one().checked_div(v)?, Q::zero()),
            ("div", [Value::Pi(v)]) if pi && !degrees && v.rational.is_zero() => {
                pi = false;
                (Q::one().checked_div(&v.pi_coeff)?, Q::zero())
            }
            ("inDegrees", []) if degrees => return Ok(self.clone()),
            ("inDegrees", []) if pi => {
                pi = false;
                degrees = true;
                (integer(180), Q::zero())
            }
            _ => return Err(bad()),
        };
        if scale.is_zero() {
            return Err(bad());
        }
        Self::new(
            self.families()
                .map(|(x, p)| (x * scale.clone() + shift.clone(), p * scale.clone()))
                .collect(),
            pi,
            degrees,
            self.letter,
        )
    }
    fn amount(&self, q: Q) -> Value {
        if self.pi && !q.is_zero() {
            Value::Pi(PiExpr::pi_multiple(q))
        } else {
            Value::Rational(q)
        }
    }
    pub fn within(&self, args: &[Value]) -> Result<Value> {
        let (a, b) = (
            coefficient(&args[0], self.pi)?,
            coefficient(&args[1], self.pi)?,
        );
        let bounds = match args.get(2) {
            None => "[)",
            Some(Value::Text(s)) if matches!(s.as_str(), "[]" | "[)" | "(]" | "()") => s,
            _ => return Err(bad()),
        };
        let mut results = vec![];
        for start in &self.starts {
            let k = (a.clone() - start.clone())
                .checked_div(&self.period)?
                .floor();
            let mut x = start.clone() + Q::new(k, 1.into())? * self.period.clone();
            while x < b || x == b && bounds.ends_with(']') {
                if x > a || x == a && bounds.starts_with('[') {
                    results.push(x.clone())
                }
                if results.len() > 1000 {
                    return Err(MathError::DomainError(
                        "More than 1000 solutions in this interval.".into(),
                    ));
                }
                x = x + self.period.clone();
            }
        }
        results.sort();
        // The solutions in a stretch have no order of their own: they are a set, written from the least.
        Ok(Value::Set(
            results.into_iter().map(|x| self.amount(x)).collect(),
        ))
    }
    pub fn format(&self, tex: bool) -> String {
        if self.starts.is_empty() {
            return "∅".into();
        }
        let show = |x: &Q| {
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
            show(&self.period)
        };
        // A command runs into the letter after it, \circk or \pik, unless a space ends it.
        let apart = if tex && (p.ends_with("\\pi") || p.ends_with("\\circ")) { " " } else { "" };
        let step = format!("{p}{apart}{}", self.letter);
        self.starts
            .iter()
            .map(|b| {
                if b.is_zero() {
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
            return matches!(s.as_str(), "∅" | "no solution" | "none" | "\\emptyset");
        }
        if let Some((expr, tail)) = s.rsplit_once(',') {
            let suffix = tail
                .split_whitespace()
                .collect::<String>()
                .replace("\\in", "∈")
                .replace("\\mathbb{Z}", "ℤ");
            if suffix.chars().count() == 3
                && suffix.ends_with("∈ℤ")
                && suffix.starts_with(|c: char| c.is_ascii_lowercase())
            {
                s = expr.to_owned();
            }
        }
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
                let Ok(p) = Sparse::read(&term) else {
                    return false;
                };
                let prefix = if self.pi { "Z" } else { "" };
                let start = p.coefficient(prefix);
                let step = p.coefficient(&format!("{prefix}{k}"));
                if step.is_zero() || p.term_count() != 1 + usize::from(!start.is_zero()) {
                    return false;
                }
                families.push((start, step));
                if families.len() > 360 {
                    return false;
                }
            }
        }
        Self::new(families, self.pi, self.degrees, self.letter).is_ok_and(|v| v == *self)
    }
}
