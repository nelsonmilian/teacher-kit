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

impl Region {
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
            return matches!(words, "∅" | "{}" | "none" | "no solution" | "no solutions" | "sin solución" | "sin soluciones");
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
        ) {
            s = "(-∞,∞)".into()
        }
        let Some(mut s) = crate::symbols::normalize(&s.replace("\\mid", "|")) else {
            return false;
        };
        let letter = self.letter.to_string();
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
        for part in s.split('∪') {
            let part = and_chain(part).unwrap_or_else(|| part.to_owned());
            let Some(i) = todo.iter().position(|b| b.matches(part.trim(), &letter)) else {
                return false;
            };
            todo.remove(i);
        }
        todo.is_empty()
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
    pub fn variable(&self) -> char {
        self.letter
    }
    /// A single rational ray for a number-line answer key. Other sets need
    /// their full representation and stay with the general drawing checker.
    pub fn rational_ray(&self) -> Option<(&crate::Rational, &'static str, bool)> {
        let [b] = self.pieces.as_slice() else { return None };
        match (&b.low, &b.high) {
            (Some(Value::Rational(n)), None) => Some((n, "right", b.low_in)),
            (None, Some(Value::Rational(n))) => Some((n, "left", b.high_in)),
            _ => None,
        }
    }
    pub fn is_empty(&self) -> bool {
        self.pieces.is_empty()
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
