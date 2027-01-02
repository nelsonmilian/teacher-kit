//! Solution sets of polynomial inequalities. Keep endpoints exact and preserve
//! isolated roots, excluded roots and disconnected components.
use crate::{approx::compare, solve_poly, MathError, Poly, Value};
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
struct Band {
    low: Option<Value>,
    high: Option<Value>,
    low_in: bool,
    high_in: bool,
}
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Region {
    #[serde(with = "crate::symbols::serde_name")]
    letter: char,
    pieces: Vec<Band>,
}

pub(crate) fn real_roots_with_flip(p: &Poly) -> Result<(Vec<Value>, Vec<bool>), MathError> {
    if p.degree().unwrap_or(0) > 16 || p.coeffs.iter().any(|q| q.bits() > 128) {
        return Err(MathError::DomainError(
            "Inequality exceeds the root isolation limit.".into(),
        ));
    }
    let mut roots: Vec<Value> = vec![];
    if !p.is_zero() {
        for r in solve_poly(p, false)? {
            let mut i = 0;
            while i < roots.len() && compare(&r, &roots[i])?.is_gt() {
                i += 1;
            }
            if i == roots.len() || !compare(&r, &roots[i])?.is_eq() {
                roots.insert(i, r)
            }
        }
    }
    // On the far right the sign is that of the leading coefficient. A sign
    // flips only at roots of odd multiplicity. Successive gcds remove one
    // copy of each root, avoiding trial points or floating point ordering.
    let mut flip = vec![true; roots.len()];
    let mut rem = p.clone();
    while rem.degree().unwrap_or(0) > 1 {
        rem = rem.gcd(&rem.derivative())?;
        if rem.degree().unwrap_or(0) == 0 {
            break;
        }
        for root in solve_poly(&rem, false)? {
            for (i, r) in roots.iter().enumerate() {
                if compare(r, &root)?.is_eq() {
                    flip[i] = !flip[i];
                    break;
                }
            }
        }
    }
    Ok((roots, flip))
}

impl Region {
    pub fn is_all(&self) -> bool {
        self.pieces.len() == 1
            && self.pieces[0].low.is_none()
            && self.pieces[0].high.is_none()
    }

    pub fn as_point_set(&self) -> Option<Vec<Value>> {
        if self.pieces.is_empty() {
            return Some(Vec::new());
        }
        let mut pts = Vec::with_capacity(self.pieces.len());
        for b in &self.pieces {
            match (&b.low, &b.high, b.low_in, b.high_in) {
                (Some(l), Some(h), true, true) if l == h => pts.push(l.clone()),
                _ => return None,
            }
        }
        Some(pts)
    }

    pub fn empty(letter: char) -> Self {
        Self {
            letter,
            pieces: Vec::new(),
        }
    }

    pub fn all(letter: char) -> Self {
        Self {
            letter,
            pieces: vec![Band {
                low: None,
                high: None,
                low_in: false,
                high_in: false,
            }],
        }
    }

    fn align_pair(a: &Poly, b: &Poly) -> Result<(Poly, Poly), MathError> {
        let letter = if a.degree().unwrap_or(0) > 0 {
            a.var
        } else {
            b.var
        };
        let norm = |p: &Poly| {
            if p.degree().unwrap_or(0) == 0 {
                Ok(Poly::constant(
                    letter,
                    p.leading().cloned().unwrap_or_else(crate::Rational::zero),
                ))
            } else if p.var == letter {
                Ok(p.clone())
            } else {
                Err(MathError::DomainError(
                    "Use the same variable on both sides of the inequality.".into(),
                ))
            }
        };
        Ok((norm(a)?, norm(b)?))
    }

    /// Solve `top(x) / bottom(x) <op> 0` over the reals, strictly excluding every zero of `bottom`.
    pub fn solve_rational(top: &Poly, bottom: &Poly, op: &str) -> Result<Self, MathError> {
        if bottom.is_zero() {
            return Err(MathError::DivisionByZero);
        }
        let strict = match op {
            "≤" => "<=",
            "≥" => ">=",
            "≠" => "!=",
            other => other,
        };
        if !matches!(strict, "<" | "<=" | ">" | ">=" | "!=" | "=") {
            return Err(MathError::DomainError("Unknown inequality sign.".into()));
        }
        let (top, bottom) = Self::align_pair(top, bottom)?;
        let top_pos = Self::solve(&top, ">")?;
        let top_neg = Self::solve(&top, "<")?;
        let bot_pos = Self::solve(&bottom, ">")?;
        let bot_neg = Self::solve(&bottom, "<")?;
        let pos = top_pos
            .combine(&bot_pos, false)?
            .combine(&top_neg.combine(&bot_neg, false)?, true)?;
        let neg = top_pos
            .combine(&bot_neg, false)?
            .combine(&top_neg.combine(&bot_pos, false)?, true)?;
        let zero = Self::solve(&top, "=")?.combine(&Self::solve(&bottom, "!=")?, false)?;
        match strict {
            ">" => Ok(pos),
            ">=" => pos.combine(&zero, true),
            "<" => Ok(neg),
            "<=" => neg.combine(&zero, true),
            "!=" => pos.combine(&neg, true),
            "=" => Ok(zero),
            _ => unreachable!(),
        }
    }

    /// Solve `|a(x)| <op> b(x)` over the reals exactly without sampling.
    pub fn solve_abs(a: &Poly, b: &Poly, op: &str) -> Result<Self, MathError> {
        let strict = match op {
            "≤" => "<=",
            "≥" => ">=",
            other => other,
        };
        let (a, b) = Self::align_pair(a, b)?;
        let diff = a.sub(&b)?;
        let sum = a.add(&b)?;
        match strict {
            "<" => Self::solve(&diff, "<")?.combine(&Self::solve(&sum, ">")?, false),
            "<=" => Self::solve(&diff, "<=")?.combine(&Self::solve(&sum, ">=")?, false),
            ">" => Self::solve(&diff, ">")?.combine(&Self::solve(&sum, "<")?, true),
            ">=" => Self::solve(&diff, ">=")?.combine(&Self::solve(&sum, "<=")?, true),
            _ => Err(MathError::DomainError(
                "Absolute-value inequalities support '<', '<=', '>', and '>='.".into(),
            )),
        }
    }

    /// Solve `sqrt(a(x)) <op> b(x)` over the reals, strictly enforcing `a(x) >= 0`.
    pub fn solve_sqrt(a: &Poly, b: &Poly, op: &str) -> Result<Self, MathError> {
        let strict = match op {
            "≤" => "<=",
            "≥" => ">=",
            other => other,
        };
        let (a, b) = Self::align_pair(a, b)?;
        let dom = Self::solve(&a, ">=")?;
        let diff = a.sub(&b.mul(&b)?)?;
        match strict {
            "<" => {
                let rhs_pos = Self::solve(&b, ">")?;
                let sq = Self::solve(&diff, "<")?;
                dom.combine(&rhs_pos, false)?.combine(&sq, false)
            }
            "<=" => {
                let rhs_nonneg = Self::solve(&b, ">=")?;
                let sq = Self::solve(&diff, "<=")?;
                dom.combine(&rhs_nonneg, false)?.combine(&sq, false)
            }
            ">" => {
                let rhs_neg = Self::solve(&b, "<")?;
                let sq = Self::solve(&diff, ">")?;
                dom.combine(&rhs_neg.combine(&sq, true)?, false)
            }
            ">=" => {
                let rhs_nonpos = Self::solve(&b, "<=")?;
                let sq = Self::solve(&diff, ">=")?;
                dom.combine(&rhs_nonpos.combine(&sq, true)?, false)
            }
            _ => Err(MathError::DomainError(
                "Square-root inequalities support '<', '<=', '>', and '>='.".into(),
            )),
        }
    }

    pub fn solve(p: &Poly, op: &str) -> Result<Self, MathError> {
        if p.degree().unwrap_or(0) > 16 || p.coeffs.iter().any(|q| q.bits() > 128) {
            return Err(MathError::DomainError(
                "Inequality exceeds the root isolation limit.".into(),
            ));
        }
        // A linear inequality is a half-line, worked out by the solver that holds it to the proved boundary and
        // half-plane checks, however the check writes it.
        let strict = match op {
            "≤" => "<=",
            "≥" => ">=",
            other => other,
        };
        if let ([b, a], "<" | "<=" | ">" | ">=") = (p.coeffs.as_slice(), strict) {
            if !a.is_zero() {
                let ray = crate::solver::solve_linear_inequality(a, b, strict)?;
                return Ok(Self::from_interval(&ray, p.var));
            }
        }
        let (roots, flip) = real_roots_with_flip(p)?;
        Self::signed(
            p.var,
            roots,
            flip,
            p.leading().is_some_and(|q| q.is_negative()),
            p.is_zero(),
            op,
        )
    }
    pub(crate) fn signed(
        letter: char,
        roots: Vec<Value>,
        flip: Vec<bool>,
        mut neg: bool,
        zero: bool,
        op: &str,
    ) -> Result<Self, MathError> {
        let (positive, negative, closed) = match op {
            ">" => (true, false, false),
            ">=" | "≥" => (true, false, true),
            "<" => (false, true, false),
            "<=" | "≤" => (false, true, true),
            "!=" | "≠" => (true, true, false),
            "=" => (false, false, true),
            _ => return Err(MathError::DomainError("Unknown inequality sign.".into())),
        };
        let mut pieces = Vec::new();
        let mut holds = vec![false; roots.len() + 1];
        for i in (0..holds.len()).rev() {
            holds[i] = if zero {
                closed
            } else if neg {
                negative
            } else {
                positive
            };
            if i > 0 {
                neg ^= flip[i - 1];
            }
        }
        let mut i = 0;
        while i < holds.len() {
            if holds[i] {
                let start = i;
                while closed && i + 1 < holds.len() && holds[i + 1] {
                    i += 1;
                }
                pieces.push(Band {
                    low: start.checked_sub(1).map(|j| roots[j].clone()),
                    high: roots.get(i).cloned(),
                    low_in: closed && start > 0,
                    high_in: closed && i < roots.len(),
                });
            } else if closed && i < roots.len() && !holds[i + 1] {
                pieces.push(Band {
                    low: Some(roots[i].clone()),
                    high: Some(roots[i].clone()),
                    low_in: true,
                    high_in: true,
                });
            }
            i += 1;
        }
        Ok(Self { letter, pieces })
    }
    pub fn size_bits(&self) -> u64 {
        self.pieces
            .iter()
            .flat_map(|b| b.low.iter().chain(b.high.iter()))
            .map(Value::size_bits)
            .max()
            .unwrap_or(0)
    }
    pub fn contains(&self, x: &Value) -> Result<bool, MathError> {
        if !x.is_real_number() {
            return Err(MathError::TypeError(
                "A real interval needs a real value.".into(),
            ));
        }
        for b in &self.pieces {
            // Where the number and both ends are rational, the band is an interval, whose membership is proved.
            let rational = |end: &Option<Value>| match end {
                None => Some(None),
                Some(Value::Rational(q)) => Some(Some(q.clone())),
                Some(_) => None,
            };
            if let (Value::Rational(q), Some(low), Some(high)) = (x, rational(&b.low), rational(&b.high)) {
                let band = crate::Interval::new(low, b.low_in, high, b.high_in)?;
                if band.contains(q) {
                    return Ok(true);
                }
                continue;
            }
            if let Some(l) = &b.low {
                let order = compare(x, l)?;
                if order.is_lt() || order.is_eq() && !b.low_in {
                    continue;
                }
            }
            if let Some(r) = &b.high {
                let order = compare(x, r)?;
                if order.is_gt() || order.is_eq() && !b.high_in {
                    continue;
                }
            }
            return Ok(true);
        }
        Ok(false)
    }
    pub fn format(&self, tex: bool) -> String {
        if self.pieces.is_empty() {
            return if tex { "\\emptyset" } else { "∅" }.into();
        }
        let end = |v: &Option<Value>, sign: &str| match v {
            Some(q) if tex => q.format_latex(None).unwrap_or_else(|_| q.to_string()),
            Some(q) => q.to_string(),
            None => format!("{sign}{}", if tex { "\\infty" } else { "∞" }),
        };
        self.pieces
            .iter()
            .map(|b| {
                let l = end(&b.low, "-");
                if b.low.is_some() && b.low == b.high {
                    return if tex {
                        format!("\\{{{l}\\}}")
                    } else {
                        format!("{{{l}}}")
                    };
                }
                format!(
                    "{}{l}, {}{}",
                    if b.low_in { "[" } else { "(" },
                    end(&b.high, ""),
                    if b.high_in { "]" } else { ")" }
                )
            })
            .collect::<Vec<_>>()
            .join(if tex { " \\cup " } else { " ∪ " })
    }
    /// The region as inequalities in its letter, the way a piece's condition and an answer stated so are written:
    /// x < 0, x ≥ 0, -1 < x < 3, x < -1 or x > 3.
    pub fn format_inequality(&self, tex: bool) -> String {
        if self.pieces.is_empty() {
            return if tex { "\\emptyset" } else { "∅" }.into();
        }
        let x = self.letter;
        let end = |q: &Value| if tex { q.format_latex(None).unwrap_or_else(|_| q.to_string()) } else { q.to_string() };
        let mark = |closed: bool| match (closed, tex) {
            (true, true) => "\\le",
            (true, false) => "≤",
            (false, _) => "<",
        };
        let more = |closed: bool| match (closed, tex) {
            (true, true) => "\\ge",
            (true, false) => "≥",
            (false, _) => ">",
        };
        self.pieces
            .iter()
            .map(|b| match (&b.low, &b.high) {
                (Some(l), Some(h)) if l == h => format!("{x} = {}", end(l)),
                (Some(l), Some(h)) => format!("{} {} {x} {} {}", end(l), mark(b.low_in), mark(b.high_in), end(h)),
                (Some(l), None) => format!("{x} {} {}", more(b.low_in), end(l)),
                (None, Some(h)) => format!("{x} {} {}", mark(b.high_in), end(h)),
                (None, None) => if tex { format!("{x} \\in \\mathbb{{R}}") } else { format!("{x} ∈ ℝ") },
            })
            .collect::<Vec<_>>()
            .join(if tex { " \\text{ or } " } else { " or " })
    }
    pub fn matches(&self, raw: &str) -> bool {
        if raw.len() > 4096 {
            return false;
        }
        let mut s = raw
            .trim()
            .replace("\\(", "")
            .replace("\\)", "")
            .replace("\\left", "")
            .replace("\\right", "")
            .replace('−', "-");
        // The word between two pieces, as format_inequality writes it in LaTeX: x < -1 \text{ or } x > 1.
        for (from, to) in [
            ("\\text{ or }", " or "),
            ("\\text{or}", " or "),
            ("\\text{ o }", " o "),
            ("\\text{ and }", " and "),
            ("\\text{and}", " and "),
            ("\\leq", "≤"),
            ("\\geq", "≥"),
            ("\\le", "≤"),
            ("\\ge", "≥"),
            ("\\neq", "≠"),
            ("\\ne", "≠"),
            ("<=", "≤"),
            (">=", "≥"),
            ("!=", "≠"),
            ("\\infty", "∞"),
            ("\\cup", "∪"),
            ("\\lor", "∪"),
            ("\\vee", "∪"),
            ("\\{", "{"),
            ("\\}", "}"),
            ("\\varnothing", "∅"),
            ("\\emptyset", "∅"),
        ] {
            s = s.replace(from, to);
        }
        let mut s = s.split_whitespace().collect::<Vec<_>>().join(" ");
        // Words are read as words, set in LaTeX or not: \text{no solution} is no solution.
        let words = crate::text::unwrapped(&s, crate::text::WORDS);
        let words = words.split_whitespace().collect::<Vec<_>>().join(" ").to_lowercase();
        let words = words.strip_suffix('.').unwrap_or(&words);
        if self.pieces.is_empty() {
            if matches!(
                words,
                "∅"
                    | "{}"
                    | "none"
                    | "no solution"
                    | "no solutions"
                    | "no real solution"
                    | "no real solutions"
                    | "sin solución"
                    | "sin solucion"
                    | "sin soluciones"
                    | "sin solución real"
                    | "sin solucion real"
                    | "ninguna"
                    | "ninguna solución"
                    | "ninguna solucion"
                    | "ninguna solución real"
                    | "ninguna solucion real"
            ) {
                return true;
            }
            return Self::parse_text(raw, Some(self.letter))
                .is_some_and(|p| p.letter == self.letter && p.pieces.is_empty());
        }
        if matches!(
            words,
            "all real numbers"
                | "all reals"
                | "every real number"
                | "ℝ"
                | "\\mathbb{r}"
                | "todos los reales"
                | "todos los números reales"
                | "todos los numeros reales"
                | "todo número real"
                | "todo numero real"
        ) {
            s = "(-∞,∞)".into()
        }
        let Some(mut s) = crate::symbols::normalize(&s.replace("\\mid", "|")) else {
            return false;
        };
        let letter = self.letter.to_string();
        if let Some((lhs, rhs)) = s.split_once('∈').or_else(|| s.split_once("\\in")) {
            let r = rhs.trim();
            if matches!(r, "ℝ" | "\\mathbb{R}" | "R") {
                if lhs.trim() != letter {
                    return false;
                }
                s = "(-∞,∞)".into();
            }
        }
        if let Some(inside) = s.strip_prefix('{').and_then(|v| v.strip_suffix('}')) {
            if let Some((name, condition)) = inside.split_once(['|', ':']) {
                if name.trim() != letter || !condition.contains(['<', '>', '≤', '≥', '≠', '='])
                {
                    return false;
                }
                s = condition.trim().to_owned();
            }
        }
        if let Some((x, r)) = s.split_once('≠') {
            if x.trim() != letter {
                return false;
            }
            s = format!("(-∞,{r}) ∪ ({r},∞)");
        }
        let s = s.replace(" or ", "∪").replace(" o ", "∪").replace(';', "∪");
        let mut todo: Vec<_> = self.pieces.iter().collect();
        let mut direct_ok = true;
        for part in s.split('∪') {
            let part = and_chain(part).unwrap_or_else(|| part.to_owned());
            let Some(i) = todo.iter().position(|b| b.matches(part.trim(), &letter)) else {
                direct_ok = false;
                break;
            };
            todo.remove(i);
        }
        if direct_ok && todo.is_empty() {
            return true;
        }
        Self::parse_text(raw, Some(self.letter))
            .is_some_and(|p| p.letter == self.letter && p.pieces == self.pieces)
    }
}
/// Two bounds on one letter joined by "and", as the one inequality they say together: x > -2 and x < 2 is
/// -2 < x < 2, and x \le 5 \text{ and } x \ge 0 is 0 ≤ x ≤ 5. None where it is not one bound from below and one from
/// above, each a letter against a number.
pub(crate) fn and_chain(stated: &str) -> Option<String> {
    let mut s = stated.replace("\\left", "").replace("\\right", "");
    for (from, to) in [
        ("\\text{ and }", " and "), ("\\text{and}", " and "), ("\\land", " and "), ("\\wedge", " and "), ("∧", " and "),
        ("\\geqslant", "≥"), ("\\leqslant", "≤"), ("\\geq", "≥"), ("\\leq", "≤"), ("\\ge", "≥"), ("\\le", "≤"),
        (">=", "≥"), ("<=", "≤"), ("\\gt", ">"), ("\\lt", "<"),
    ] {
        s = s.replace(from, to);
    }
    let clauses: Vec<&str> = s.split(" and ").map(str::trim).collect();
    let [one, other] = clauses.as_slice() else { return None };
    // A clause as its letter, its number, whether it bounds from below, and whether it takes in its number.
    let read = |clause: &str| -> Option<(String, String, bool, bool)> {
        let at: Vec<(usize, char)> = clause.char_indices().filter(|(_, c)| "<>≤≥".contains(*c)).collect();
        let [(i, sign)] = at.as_slice() else { return None };
        let (a, b) = (clause[..*i].trim(), clause[i + sign.len_utf8()..].trim());
        let letter = |t: &str| t.chars().count() == 1 && t.chars().all(char::is_alphabetic);
        let less = matches!(sign, '<' | '≤');
        let closed = matches!(sign, '≤' | '≥');
        if letter(a) && !letter(b) && !b.is_empty() {
            Some((a.to_owned(), b.to_owned(), !less, closed))
        } else if letter(b) && !letter(a) && !a.is_empty() {
            Some((b.to_owned(), a.to_owned(), less, closed))
        } else {
            None
        }
    };
    let (x, a, a_below, a_closed) = read(one)?;
    let (y, b, b_below, b_closed) = read(other)?;
    if x != y || a_below == b_below {
        return None;
    }
    let ((low, low_closed), (high, high_closed)) =
        if a_below { ((a, a_closed), (b, b_closed)) } else { ((b, b_closed), (a, a_closed)) };
    let mark = |closed: bool| if closed { "≤" } else { "<" };
    Some(format!("{low} {} {x} {} {high}", mark(low_closed), mark(high_closed)))
}

impl Band {
    fn matches(&self, part: &str, letter: &str) -> bool {
        let end = |v: &Option<Value>, s: &str, lo: bool| {
            let s = s.trim();
            match v {
                Some(q) => q.matches_answer(s, None, None).unwrap_or(false),
                None if lo => s == "-∞" || s == "-inf",
                None => matches!(s, "∞" | "+∞" | "inf" | "+inf"),
            }
        };
        if self.low.is_some() && self.low == self.high {
            if let Some(one) = part.strip_prefix('{').and_then(|s| s.strip_suffix('}')) {
                return end(&self.low, one, true);
            }
            if let Some((x, v)) = part.split_once('=') {
                return x.trim() == letter && end(&self.low, v, true);
            }
        }
        if part.starts_with(['[', '(']) && part.ends_with([']', ')']) && part.len() > 2 {
            if let Some((a, b)) = part[1..part.len() - 1].split_once(',') {
                return self.low_in == part.starts_with('[')
                    && self.high_in == part.ends_with(']')
                    && end(&self.low, a, true)
                    && end(&self.high, b, false);
            }
        }
        let signs: Vec<char> = part.chars().filter(|c| "<>≤≥".contains(*c)).collect();
        let fields: Vec<_> = part.split(['<', '>', '≤', '≥']).map(str::trim).collect();
        let lo = |v: &str, c: char| {
            self.low.is_some() && self.low_in == matches!(c, '≤' | '≥') && end(&self.low, v, true)
        };
        let hi = |v: &str, c: char| {
            self.high.is_some()
                && self.high_in == matches!(c, '≤' | '≥')
                && end(&self.high, v, false)
        };
        match (fields.as_slice(), signs.as_slice()) {
            ([a, b], [c]) if *a == letter => {
                if matches!(c, '<' | '≤') {
                    self.low.is_none() && hi(b, *c)
                } else {
                    self.high.is_none() && lo(b, *c)
                }
            }
            ([a, b], [c]) if *b == letter => {
                if matches!(c, '<' | '≤') {
                    self.high.is_none() && lo(a, *c)
                } else {
                    self.low.is_none() && hi(a, *c)
                }
            }
            ([a, x, b], [l @ ('<' | '≤'), r @ ('<' | '≤')]) if *x == letter => {
                lo(a, *l) && hi(b, *r)
            }
            ([a, x, b], [l @ ('>' | '≥'), r @ ('>' | '≥')]) if *x == letter => {
                hi(a, *l) && lo(b, *r)
            }
            _ => false,
        }
    }
}

impl Region {
    pub fn from_interval(iv: &crate::Interval, letter: char) -> Self {
        Self {
            letter,
            pieces: vec![Band {
                low: iv.low.clone().map(Value::Rational),
                high: iv.high.clone().map(Value::Rational),
                low_in: iv.low_closed,
                high_in: iv.high_closed,
            }],
        }
    }

    /// Construct a single-bound ray (or punctured line for `!=`) with an exact real bound.
    pub fn ray(letter: char, bound: Value, op: &str) -> Result<Self, MathError> {
        let strict = match op {
            "≤" => "<=",
            "≥" => ">=",
            "≠" => "!=",
            other => other,
        };
        let pieces = match strict {
            ">" => vec![Band { low: Some(bound), high: None, low_in: false, high_in: false }],
            ">=" => vec![Band { low: Some(bound), high: None, low_in: true, high_in: false }],
            "<" => vec![Band { low: None, high: Some(bound), low_in: false, high_in: false }],
            "<=" => vec![Band { low: None, high: Some(bound), low_in: false, high_in: true }],
            "=" => vec![Band { low: Some(bound.clone()), high: Some(bound), low_in: true, high_in: true }],
            "!=" => vec![
                Band { low: None, high: Some(bound.clone()), low_in: false, high_in: false },
                Band { low: Some(bound), high: None, low_in: false, high_in: false },
            ],
            _ => return Err(MathError::DomainError("Unknown inequality sign.".into())),
        };
        Ok(Self { letter, pieces })
    }
    /// Parse a written real region (intervals, inequalities, unions, set-builder, or empty/all-reals)
    /// into an exact canonical Region for grading when no serialized worked Region is present.
    pub fn parse_text(raw: &str, default_letter: Option<char>) -> Option<Self> {
        if raw.len() > 2048 {
            return None;
        }
        let mut s = raw
            .trim()
            .replace("\\(", "")
            .replace("\\)", "")
            .replace("\\left", "")
            .replace("\\right", "")
            .replace('−', "-")
            .replace('–', "-");
        for (from, to) in [
            ("\\text{ or }", " or "),
            ("\\text{or}", " or "),
            ("\\text{ o }", " o "),
            ("\\text{ and }", " and "),
            ("\\text{and}", " and "),
            ("\\leq", "≤"),
            ("\\geq", "≥"),
            ("\\le", "≤"),
            ("\\ge", "≥"),
            ("\\neq", "≠"),
            ("\\ne", "≠"),
            ("<=", "≤"),
            (">=", "≥"),
            ("!=", "≠"),
            ("\\infty", "∞"),
            ("\\cup", "∪"),
            ("\\lor", "∪"),
            ("\\vee", "∪"),
            ("\\{", "{"),
            ("\\}", "}"),
            ("\\varnothing", "∅"),
            ("\\emptyset", "∅"),
            ("\\in", "∈"),
            ("\\mathbb{R}", "ℝ"),
        ] {
            s = s.replace(from, to);
        }
        let s = s.split_whitespace().collect::<Vec<_>>().join(" ");
        let words = crate::text::unwrapped(&s, crate::text::WORDS);
        let words_low = words
            .split_whitespace()
            .collect::<Vec<_>>()
            .join(" ")
            .to_lowercase();
        let words_low = words_low.strip_suffix('.').unwrap_or(&words_low);
        let fallback_var = default_letter.unwrap_or('x');
        if matches!(
            words_low,
            "∅"
                | "{}"
                | "none"
                | "no solution"
                | "no solutions"
                | "no real solution"
                | "no real solutions"
                | "sin solución"
                | "sin solucion"
                | "sin soluciones"
                | "sin solución real"
                | "sin solucion real"
                | "ninguna"
                | "ninguna solución"
                | "ninguna solucion"
                | "ninguna solución real"
                | "ninguna solucion real"
        ) {
            return Some(Self {
                letter: fallback_var,
                pieces: Vec::new(),
            });
        }
        if matches!(
            words_low,
            "all real numbers"
                | "all reals"
                | "every real number"
                | "ℝ"
                | "\\mathbb{r}"
                | "todos los reales"
                | "todos los números reales"
                | "todos los numeros reales"
                | "todo número real"
                | "todo numero real"
        ) {
            return Some(Self {
                letter: fallback_var,
                pieces: vec![Band {
                    low: None,
                    high: None,
                    low_in: false,
                    high_in: false,
                }],
            });
        }
        let mut s = crate::symbols::normalize(&s.replace("\\mid", "|"))?;
        let mut letter: Option<char> = None;
        if let Some((lhs, rhs)) = s.split_once('∈') {
            if matches!(rhs.trim(), "ℝ" | "R") {
                let c = crate::symbols::one(lhs.trim())?;
                return Some(Self {
                    letter: c,
                    pieces: vec![Band {
                        low: None,
                        high: None,
                        low_in: false,
                        high_in: false,
                    }],
                });
            }
        }
        if let Some(inside) = s.strip_prefix('{').and_then(|v| v.strip_suffix('}')) {
            if let Some((name, condition)) = inside.split_once(['|', ':']) {
                let c = crate::symbols::one(name.trim())?;
                if !condition.contains(['<', '>', '≤', '≥', '≠', '=']) {
                    return None;
                }
                letter = Some(c);
                s = condition.trim().to_owned();
            }
        }
        if let Some((lhs, rhs)) = s.split_once('≠') {
            let c = crate::symbols::one(lhs.trim())?;
            if let Some(prev) = letter {
                if prev != c {
                    return None;
                }
            }
            letter = Some(c);
            s = format!("(-∞,{rhs}) ∪ ({rhs},∞)");
        }
        let parse_end = |raw_end: &str, lo: bool| -> Option<Option<Value>> {
            let t = raw_end.trim();
            if lo && matches!(t, "-∞" | "-inf") {
                return Some(None);
            }
            if !lo && matches!(t, "∞" | "+∞" | "inf" | "+inf") {
                return Some(None);
            }
            if let Ok(q) = crate::Rational::parse_written(t) {
                return Some(Some(Value::Rational(q)));
            }
            let ex = crate::Exact::parse_written(t)?;
            if !ex.is_real() {
                return None;
            }
            Some(Some(ex.into_value()))
        };
        let s = s.replace(" or ", "∪").replace(" o ", "∪").replace(';', "∪");
        let mut out: Option<Self> = None;
        for raw_part in s.split('∪') {
            let chained = and_chain(raw_part);
            let from_and = chained.is_some();
            let part_owned = chained.unwrap_or_else(|| raw_part.trim().to_owned());
            let part = part_owned.trim();
            if part.is_empty() {
                return None;
            }
            let mut empty_band = false;
            let band = if let Some(inner) = part.strip_prefix('{').and_then(|v| v.strip_suffix('}')) {
                let val = parse_end(inner, true)??;
                Band {
                    low: Some(val.clone()),
                    high: Some(val),
                    low_in: true,
                    high_in: true,
                }
            } else if part.starts_with(['[', '(']) && part.ends_with([']', ')']) && part.len() > 2 {
                let (a, b) = part[1..part.len() - 1].split_once(',')?;
                let low = parse_end(a, true)?;
                let high = parse_end(b, false)?;
                let low_in = part.starts_with('[');
                let high_in = part.ends_with(']');
                if (low.is_none() && low_in) || (high.is_none() && high_in) {
                    return None;
                }
                if let (Some(l), Some(h)) = (&low, &high) {
                    let ord = compare(l, h).ok()?;
                    if ord.is_gt() || (ord.is_eq() && !(low_in && high_in)) {
                        return None;
                    }
                }
                Band {
                    low,
                    high,
                    low_in,
                    high_in,
                }
            } else if let Some((lhs, rhs)) = part.split_once('=') {
                if lhs.contains(['<', '>', '≤', '≥']) || rhs.contains(['<', '>', '≤', '≥', '=']) {
                    return None;
                }
                let (c, val_str) = if let Some(c) = crate::symbols::one(lhs.trim()) {
                    (c, rhs.trim())
                } else if let Some(c) = crate::symbols::one(rhs.trim()) {
                    (c, lhs.trim())
                } else {
                    return None;
                };
                if let Some(prev) = letter {
                    if prev != c {
                        return None;
                    }
                }
                letter = Some(c);
                let val = parse_end(val_str, true)??;
                Band {
                    low: Some(val.clone()),
                    high: Some(val),
                    low_in: true,
                    high_in: true,
                }
            } else {
                let signs: Vec<char> = part.chars().filter(|c| "<>≤≥".contains(*c)).collect();
                let fields: Vec<&str> = part.split(['<', '>', '≤', '≥']).map(str::trim).collect();
                let set_var = |letter: &mut Option<char>, c: char| -> Option<()> {
                    if let Some(prev) = *letter {
                        if prev != c {
                            return None;
                        }
                    }
                    *letter = Some(c);
                    Some(())
                };
                match (fields.as_slice(), signs.as_slice()) {
                    ([a, b], [c]) => {
                        let closed = matches!(c, '≤' | '≥');
                        if let Some(v) = crate::symbols::one(a) {
                            set_var(&mut letter, v)?;
                            let bound = parse_end(b, matches!(c, '>' | '≥'))??;
                            if matches!(c, '<' | '≤') {
                                Band { low: None, high: Some(bound), low_in: false, high_in: closed }
                            } else {
                                Band { low: Some(bound), high: None, low_in: closed, high_in: false }
                            }
                        } else if let Some(v) = crate::symbols::one(b) {
                            set_var(&mut letter, v)?;
                            let bound = parse_end(a, matches!(c, '<' | '≤'))??;
                            if matches!(c, '<' | '≤') {
                                Band { low: Some(bound), high: None, low_in: closed, high_in: false }
                            } else {
                                Band { low: None, high: Some(bound), low_in: false, high_in: closed }
                            }
                        } else {
                            return None;
                        }
                    }
                    ([a, x, b], [l @ ('<' | '≤'), r @ ('<' | '≤')]) => {
                        let v = crate::symbols::one(x)?;
                        set_var(&mut letter, v)?;
                        let low = parse_end(a, true)??;
                        let high = parse_end(b, false)??;
                        let low_in = *l == '≤';
                        let high_in = *r == '≤';
                        let ord = compare(&low, &high).ok()?;
                        if ord.is_gt() || (ord.is_eq() && !(low_in && high_in)) {
                            if from_and {
                                empty_band = true;
                            } else {
                                return None;
                            }
                        }
                        Band { low: Some(low), high: Some(high), low_in, high_in }
                    }
                    ([a, x, b], [l @ ('>' | '≥'), r @ ('>' | '≥')]) => {
                        let v = crate::symbols::one(x)?;
                        set_var(&mut letter, v)?;
                        let high = parse_end(a, false)??;
                        let low = parse_end(b, true)??;
                        let high_in = *l == '≥';
                        let low_in = *r == '≥';
                        let ord = compare(&low, &high).ok()?;
                        if ord.is_gt() || (ord.is_eq() && !(low_in && high_in)) {
                            if from_and {
                                empty_band = true;
                            } else {
                                return None;
                            }
                        }
                        Band { low: Some(low), high: Some(high), low_in, high_in }
                    }
                    _ => return None,
                }
            };
            let var = letter.unwrap_or(fallback_var);
            let piece = Self {
                letter: var,
                pieces: if empty_band { Vec::new() } else { vec![band] },
            };
            out = Some(match out {
                None => piece,
                Some(prev) => prev.renamed(var).combine(&piece, true).ok()?,
            });
        }
        let mut region = out?;
        if let Some(c) = letter {
            region = region.renamed(c);
        }
        Some(region)
    }
    pub fn variable(&self) -> char {
        self.letter
    }
    pub fn is_empty(&self) -> bool {
        self.pieces.is_empty()
    }
    /// Compare normalized real solution sets, preserving point components,
    /// both endpoints and their inclusion. An undecided order is an error.
    pub fn same_solutions(&self, other: &Self) -> Result<bool, MathError> {
        if self.letter != other.letter || self.pieces.len() != other.pieces.len() {
            return Ok(false);
        }
        for (a, b) in self.pieces.iter().zip(&other.pieces) {
            if a.low_in != b.low_in || a.high_in != b.high_in
                || !endpoint(&a.low, &b.low, true)?.is_eq()
                || !endpoint(&a.high, &b.high, false)?.is_eq()
            {
                return Ok(false);
            }
        }
        Ok(true)
    }
    pub fn overlaps(&self, other: &Self) -> Result<bool, MathError> {
        let before = |left: &Band, right: &Band| -> Result<bool, MathError> {
            match (&left.high, &right.low) {
                (Some(b), Some(a)) => {
                    let order = compare(b, a)?;
                    Ok(order.is_lt() || order.is_eq() && !(left.high_in && right.low_in))
                }
                _ => Ok(false),
            }
        };
        for a in &self.pieces {
            for b in &other.pieces {
                if !before(a, b)? && !before(b, a)? {
                    return Ok(true);
                }
            }
        }
        Ok(false)
    }
}

// For lower bounds None is negative infinity. For upper bounds it is positive
// infinity. Inclusion is handled separately when endpoints have equal values.
fn endpoint(
    a: &Option<Value>,
    b: &Option<Value>,
    lower: bool,
) -> Result<std::cmp::Ordering, MathError> {
    use std::cmp::Ordering::*;
    Ok(match (a, b) {
        (Some(a), Some(b)) => compare(a, b)?,
        (None, None) => Equal,
        (None, _) => {
            if lower {
                Less
            } else {
                Greater
            }
        }
        (_, None) => {
            if lower {
                Greater
            } else {
                Less
            }
        }
    })
}
impl Band {
    fn nonempty(&self) -> Result<bool, MathError> {
        let (Some(l), Some(h)) = (&self.low, &self.high) else {
            return Ok(true);
        };
        let order = compare(l, h)?;
        Ok(order.is_lt() || order.is_eq() && self.low_in && self.high_in)
    }
    fn meet(&self, b: &Self) -> Result<Self, MathError> {
        let lower = endpoint(&self.low, &b.low, true)?;
        let upper = endpoint(&self.high, &b.high, false)?;
        let left = if lower.is_lt() { b } else { self };
        let right = if upper.is_gt() { b } else { self };
        Ok(Self {
            low: left.low.clone(),
            high: right.high.clone(),
            low_in: if lower.is_eq() {
                self.low_in && b.low_in
            } else {
                left.low_in
            },
            high_in: if upper.is_eq() {
                self.high_in && b.high_in
            } else {
                right.high_in
            },
        })
    }
    // Called in ascending order of lower endpoints.
    fn add_to(self, pieces: &mut Vec<Self>) -> Result<(), MathError> {
        if let Some(last) = pieces.last_mut() {
            let joined = match (&last.high, &self.low) {
                (Some(h), Some(l)) => {
                    let order = compare(h, l)?;
                    order.is_gt() || order.is_eq() && (last.high_in || self.low_in)
                }
                _ => true,
            };
            if joined {
                if endpoint(&last.low, &self.low, true)?.is_eq() {
                    last.low_in |= self.low_in
                }
                let upper = endpoint(&last.high, &self.high, false)?;
                if upper.is_lt() {
                    last.high = self.high;
                    last.high_in = self.high_in
                } else if upper.is_eq() {
                    last.high_in |= self.high_in
                }
                return Ok(());
            }
        }
        pieces.push(self);
        Ok(())
    }
}

impl Region {
    pub fn bounded(
        low: Value,
        high: Value,
        low_in: bool,
        high_in: bool,
    ) -> Result<Self, MathError> {
        if !low.is_real_number() || !high.is_real_number() {
            return Err(MathError::TypeError("Use real endpoints.".into()));
        }
        let piece = Band {
            low: Some(low),
            high: Some(high),
            low_in,
            high_in,
        };
        if !piece.nonempty()? {
            return Err(MathError::DomainError("Empty or inverted interval.".into()));
        }
        Ok(Self {
            letter: 'x',
            pieces: vec![piece],
        })
    }
    pub fn renamed(mut self, letter: char) -> Self {
        self.letter = letter;
        self
    }
    pub fn combine(&self, other: &Self, union: bool) -> Result<Self, MathError> {
        if self.letter != other.letter {
            return Err(MathError::DomainError(
                "Use the same variable for both intervals.".into(),
            ));
        }
        let mut pieces = Vec::new();
        let (mut a, mut b) = (self.pieces.as_slice(), other.pieces.as_slice());
        while let (Some(x), Some(y)) = (a.first(), b.first()) {
            if union {
                let cmp = endpoint(&x.low, &y.low, true)?;
                if cmp.is_lt() || cmp.is_eq() && x.low_in {
                    x.clone().add_to(&mut pieces)?;
                    a = &a[1..];
                } else {
                    y.clone().add_to(&mut pieces)?;
                    b = &b[1..];
                }
            } else {
                let common = x.meet(y)?;
                if common.nonempty()? {
                    pieces.push(common)
                }
                let cmp = endpoint(&x.high, &y.high, false)?;
                if !cmp.is_gt() {
                    a = &a[1..]
                }
                if !cmp.is_lt() {
                    b = &b[1..]
                }
            }
        }
        if union {
            for piece in a.iter().chain(b) {
                piece.clone().add_to(&mut pieces)?
            }
        }
        if pieces.len() > 128 {
            return Err(MathError::DomainError(
                "Use at most 128 separate intervals.".into(),
            ));
        }
        let out = Self {
            letter: self.letter,
            pieces,
        };
        let set_op = if union {
            crate::school::series::SetOp::Union
        } else {
            crate::school::series::SetOp::Intersect
        };
        // Complete cell-decomposition check: collect all sorted distinct finite endpoints across
        // self, other, and out, then certify every endpoint, every inter-endpoint open interval,
        // and both outer rays with `check_compound_op` — never silently skipping a cell.
        let mut pts: Vec<Value> = Vec::new();
        for piece in self
            .pieces
            .iter()
            .chain(other.pieces.iter())
            .chain(out.pieces.iter())
        {
            for pt in [&piece.low, &piece.high].into_iter().flatten() {
                let mut dup = false;
                for existing in &pts {
                    if compare(existing, pt)? == std::cmp::Ordering::Equal {
                        dup = true;
                        break;
                    }
                }
                if !dup {
                    pts.push(pt.clone());
                }
            }
        }
        // Sort distinct finite endpoints ascending.
        for i in 1..pts.len() {
            let mut j = i;
            while j > 0 && compare(&pts[j], &pts[j - 1])? == std::cmp::Ordering::Less {
                pts.swap(j, j - 1);
                j -= 1;
            }
        }
        let mut witnesses: Vec<Value> = Vec::new();
        if pts.is_empty() {
            witnesses.push(Value::Rational(crate::Rational::zero()));
        } else {
            let (lo, _) = crate::approx::PLACES
                .iter()
                .find_map(|&k| crate::approx::bounds(&pts[0], k))
                .ok_or_else(|| {
                    MathError::DomainError(
                        "cannot isolate left outer ray to certify region combination".into(),
                    )
                })?;
            witnesses.push(Value::Rational(lo - crate::Rational::one()));
            for i in 0..pts.len() {
                witnesses.push(pts[i].clone());
                if i + 1 < pts.len() {
                    let mid = match (&pts[i], &pts[i + 1]) {
                        (Value::Rational(a), Value::Rational(b)) => Some(
                            (a.clone() + b.clone()).checked_div(&crate::Rational::from_i64(2))?,
                        ),
                        _ => crate::approx::PLACES.iter().find_map(|&k| {
                            let (_, ahi) = crate::approx::bounds(&pts[i], k)?;
                            let (blo, _) = crate::approx::bounds(&pts[i + 1], k)?;
                            if ahi < blo {
                                (ahi + blo)
                                    .checked_div(&crate::Rational::from_i64(2))
                                    .ok()
                            } else {
                                None
                            }
                        }),
                    }
                    .ok_or_else(|| {
                        MathError::DomainError(
                            "cannot isolate inter-endpoint cell to certify region combination"
                                .into(),
                        )
                    })?;
                    witnesses.push(Value::Rational(mid));
                }
            }
            let (_, hi) = crate::approx::PLACES
                .iter()
                .find_map(|&k| crate::approx::bounds(pts.last().unwrap(), k))
                .ok_or_else(|| {
                    MathError::DomainError(
                        "cannot isolate right outer ray to certify region combination".into(),
                    )
                })?;
            witnesses.push(Value::Rational(hi + crate::Rational::one()));
        }
        for pt in &witnesses {
            let in_a = self.contains(pt)?;
            let in_b = other.contains(pt)?;
            let in_out = out.contains(pt)?;
            crate::certified!(
                crate::school::series::check_compound_op(set_op, in_a, in_b, in_out),
                "region combine failed proved cell-decomposition compound set op check"
            );
        }
        Ok(out)
    }
    pub fn excluding(&self, x: &Value) -> Result<Self, MathError> {
        if !x.is_real_number() {
            return Err(MathError::TypeError(
                "Only real numbers can be excluded.".into(),
            ));
        }
        let other = Self {
            letter: self.letter,
            pieces: vec![
                Band {
                    low: None,
                    high: Some(x.clone()),
                    low_in: false,
                    high_in: false,
                },
                Band {
                    low: Some(x.clone()),
                    high: None,
                    low_in: false,
                    high_in: false,
                },
            ],
        };
        self.combine(&other, false)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Rational as Q;

    fn lin(a: i64, b: i64) -> Poly {
        Poly::new('x', vec![Q::from_i64(b), Q::from_i64(a)])
    }

    fn cst(c: i64) -> Poly {
        Poly::constant('x', Q::from_i64(c))
    }

    #[test]
    fn solves_abs_inequalities_with_linear_rhs() {
        let a = lin(1, -3);
        let b = lin(2, 0);
        let r_lt = Region::solve_abs(&a, &b, "<").unwrap();
        assert!(r_lt.matches("x > 1"));
        assert!(!r_lt.matches("x >= 1"));
        assert!(r_lt.matches("(1, ∞)"));
        assert_eq!(r_lt.format_inequality(false), "x > 1");

        let r_le = Region::solve_abs(&a, &b, "<=").unwrap();
        assert!(r_le.matches("x >= 1"));
        assert!(!r_le.matches("x > 1"));

        let r_gt = Region::solve_abs(&a, &b, ">").unwrap();
        assert!(r_gt.matches("x < 1"));
        assert!(!r_gt.matches("x <= 1"));

        let r_ge = Region::solve_abs(&a, &b, ">=").unwrap();
        assert!(r_ge.matches("x <= 1"));
        assert!(!r_ge.matches("x < 1"));

        // Impossible and tautological constant RHS cases.
        let r_empty = Region::solve_abs(&a, &cst(-5), "<").unwrap();
        assert!(r_empty.is_empty());
        let r_all = Region::solve_abs(&a, &cst(-5), ">").unwrap();
        assert!(r_all.is_all());
        let r_pt = Region::solve_abs(&a, &cst(0), "<=").unwrap();
        assert!(r_pt.matches("{3}"));
    }

    #[test]
    fn solves_rational_inequalities_excluding_denominator_zeros() {
        let r = Region::solve_rational(&lin(1, -1), &lin(1, 2), ">=").unwrap();
        assert!(r.matches("x < -2 or x >= 1"));
        assert!(!r.matches("x <= -2 or x >= 1"));
        assert!(r.matches("(-∞, -2) ∪ [1, ∞)"));
        assert!(!r.contains(&Value::Rational(Q::from_i64(-2))).unwrap());
        assert!(r.contains(&Value::Rational(Q::from_i64(1))).unwrap());

        // Hole at x = 1 must stay excluded even when numerator cancels denominator.
        let hole = Region::solve_rational(&lin(1, -1), &lin(1, -1), ">=").unwrap();
        assert!(!hole.contains(&Value::Rational(Q::from_i64(1))).unwrap());
        assert!(hole.matches("(-∞, 1) ∪ (1, ∞)"));

        // Zero denominator is rejected.
        assert!(Region::solve_rational(&lin(1, -1), &cst(0), ">=").is_err());
    }

    #[test]
    fn solves_sqrt_inequalities_respecting_domain() {
        let r = Region::solve_sqrt(&lin(1, 2), &cst(3), "<").unwrap();
        assert!(r.matches("-2 <= x < 7"));
        assert!(!r.matches("x < 7"));
        assert!(r.matches("[-2, 7)"));
        assert!(r.contains(&Value::Rational(Q::from_i64(-2))).unwrap());
        assert!(!r.contains(&Value::Rational(Q::from_i64(-3))).unwrap());
        assert!(!r.contains(&Value::Rational(Q::from_i64(7))).unwrap());

        let r_ge = Region::solve_sqrt(&lin(1, 2), &cst(3), ">=").unwrap();
        assert!(r_ge.matches("x >= 7"));

        let r_neg_gt = Region::solve_sqrt(&lin(1, 2), &cst(-1), ">").unwrap();
        assert!(r_neg_gt.matches("x >= -2"));
        assert!(!r_neg_gt.is_all());

        let r_neg_le = Region::solve_sqrt(&lin(1, 2), &cst(-1), "<=").unwrap();
        assert!(r_neg_le.is_empty());

        let r_zero_le = Region::solve_sqrt(&lin(1, 2), &cst(0), "<=").unwrap();
        assert!(r_zero_le.matches("{-2}"));

        // Linear RHS: sqrt(x + 2) < x => x > 2.
        let r_lin = Region::solve_sqrt(&lin(1, 2), &lin(1, 0), "<").unwrap();
        assert!(r_lin.matches("x > 2"));
        assert!(!r_lin.contains(&Value::Rational(Q::from_i64(2))).unwrap());
    }
}
