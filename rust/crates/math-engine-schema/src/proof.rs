//! A proof in two columns, read line by line: the port of the page engine's proofCheck.
//!
//! proof = [["m∠1 + m∠2 = 180", "Linear pair"], ...] and prove = "∠1 ≅ ∠3". Each statement is read as an equation in
//! measures (∠1, m∠ABC, AB) and letters, or as two triangles congruent or similar; its reason is one the kit knows, by
//! name. A statement given as a premise is taken as it is. One whose reason names a fact about the figure (a linear
//! pair, vertical angles, a midpoint) has to have that fact's form. One whose reason is algebra has to follow from the
//! lines before it. Triangles are congruent by SSS, SAS, ASA, AAS or HL only when the parts the rule needs were shown
//! equal in the lines before, and similar by AA likewise; and CPCTC gives only parts that correspond.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::OnceLock;

use math_engine_core::proof::{certify_linear_combination, explicit_scale_operand};
use math_engine_core::Rational;
use regex_lite::Regex;
use serde_json::Value as JsonValue;

/// An expression as a sum of terms: { "∠1": 1, "": -180 }, a term's name being its measures and letters with their
/// powers, "" for the plain number.
type Terms = BTreeMap<String, Rational>;

fn re(pattern: &str) -> Regex {
    Regex::new(pattern).unwrap_or_else(|_| Regex::new(r"[^\s\S]").expect("a pattern that never matches"))
}

macro_rules! regex {
    ($pattern:expr) => {{
        static CELL: OnceLock<Regex> = OnceLock::new();
        CELL.get_or_init(|| re($pattern))
    }};
}

/// One number over another. A term is never 0, as term_add drops it, so what divides is never 0 either.
fn over(a: Rational, b: Rational) -> Rational {
    (a / b).unwrap_or_else(|_| Rational::zero())
}

fn r(n: i64) -> Rational {
    Rational::from_i64(n)
}

fn proof_text(text: &str) -> String {
    let s = regex!(r"\\\(|\\\)|\$").replace_all(text, "");
    let s = regex!(r"\\overline\s*\{\s*([A-Z]{2})\s*\}").replace_all(&s, "$1");
    let s = regex!(r"\\angle\s*").replace_all(&s, "∠");
    let s = regex!(r"\\measuredangle\s*").replace_all(&s, "∠");
    let s = s.replace("\\cong", "≅");
    let s = regex!(r"\\triangle\s*").replace_all(&s, "△");
    let s = s.replace("\\sim", "∼").replace("\\parallel", "∥").replace("\\perp", "⊥");
    let s = regex!(r"\\cdot|\\times|×|·").replace_all(&s, "*");
    let s = regex!(r"\^\s*\{?\\circ\}?|°").replace_all(&s, "");
    let s = s.replace('−', "-").replace('~', "∼");
    regex!(r"\s+").replace_all(&s, " ").trim().to_string()
}

fn term_add(a: &Terms, b: &Terms, times: &Rational) -> Terms {
    let mut out = a.clone();
    for (key, value) in b {
        let v = out.get(key).cloned().unwrap_or_else(Rational::zero) + value.clone() * times.clone();
        if v.is_zero() {
            out.remove(key);
        } else {
            out.insert(key.clone(), v);
        }
    }
    out
}

fn term_key(powers: &BTreeMap<String, u32>) -> String {
    powers
        .iter()
        .map(|(name, p)| if *p > 1 { format!("{name}^{p}") } else { name.clone() })
        .collect::<Vec<_>>()
        .join("*")
}

fn powers_of(key: &str) -> BTreeMap<String, u32> {
    let mut out = BTreeMap::new();
    if key.is_empty() {
        return out;
    }
    for part in key.split('*') {
        let (name, power) = match part.rsplit_once('^') {
            Some((n, p)) if p.chars().all(|c| c.is_ascii_digit()) && !p.is_empty() => (n, p.parse().unwrap_or(1)),
            _ => (part, 1),
        };
        *out.entry(name.to_string()).or_insert(0) += power;
    }
    out
}

fn term_mul(a: &Terms, b: &Terms) -> Terms {
    let mut out = Terms::new();
    for (ka, va) in a {
        for (kb, vb) in b {
            let mut powers = powers_of(ka);
            for (name, p) in powers_of(kb) {
                *powers.entry(name).or_insert(0) += p;
            }
            let key = term_key(&powers);
            let v = out.get(&key).cloned().unwrap_or_else(Rational::zero) + va.clone() * vb.clone();
            if v.is_zero() {
                out.remove(&key);
            } else {
                out.insert(key, v);
            }
        }
    }
    out
}

/// The name a measure goes by whichever way it is written: ∠CBA is ∠ABC, and BA is AB.
fn angle_name(name: &str) -> String {
    let c: Vec<char> = name.chars().collect();
    if c.len() == 3 && c[2] < c[0] {
        format!("∠{}", c.iter().rev().collect::<String>())
    } else {
        format!("∠{name}")
    }
}

fn segment_name(name: &str) -> String {
    let c: Vec<char> = name.chars().collect();
    if c.len() == 2 && c[1] < c[0] {
        format!("{}{}", c[1], c[0])
    } else {
        name.to_string()
    }
}

fn one(key: &str, value: Rational) -> Terms {
    let mut t = Terms::new();
    t.insert(key.to_string(), value);
    t
}

/// An expression of measures, letters and numbers.
fn read_terms(text: &str) -> Option<Terms> {
    struct Reader<'a> {
        s: &'a str,
        at: usize,
        depth: usize,
    }
    impl Reader<'_> {
        fn rest(&self) -> &str {
            &self.s[self.at..]
        }
        fn peek(&self) -> Option<char> {
            self.rest().chars().next()
        }
        fn space(&mut self) {
            while self.peek() == Some(' ') {
                self.at += 1;
            }
        }
        fn atom(&mut self) -> Option<Terms> {
            self.space();
            if self.peek() == Some('(') {
                self.at += 1;
                self.depth += 1;
                if self.depth > 64 {
                    return None;
                }
                let inner = self.sum()?;
                self.depth -= 1;
                self.space();
                if self.peek() != Some(')') {
                    return None;
                }
                self.at += 1;
                return Some(inner);
            }
            if let Some(m) = regex!(r"^m?\s*∠\s*([A-Z]{3}|[A-Z]|\d+)").captures(self.rest()) {
                let len = m[0].len();
                let name = angle_name(&m[1]);
                self.at += len;
                return Some(one(&name, r(1)));
            }
            if let Some(m) = regex!(r"^m?([A-Z]{2})").captures(self.rest()) {
                let len = m[0].len();
                let after = self.rest()[len..].chars().next();
                if !after.is_some_and(|c| c.is_ascii_alphabetic()) {
                    let name = segment_name(&m[1]);
                    self.at += len;
                    return Some(one(&name, r(1)));
                }
            }
            if let Some(m) = regex!(r"^\d+(?:\.\d+)?(?:/\d+)?").find(self.rest()) {
                let value = Rational::parse(m.as_str()).ok()?;
                self.at += m.end();
                return Some(one("", value));
            }
            if let Some(c) = self.peek().filter(|c| c.is_ascii_lowercase()) {
                self.at += 1;
                return Some(one(&c.to_string(), r(1)));
            }
            None
        }
        fn power(&mut self) -> Option<Terms> {
            let base = self.atom()?;
            self.space();
            if self.peek() == Some('^') {
                self.at += 1;
                self.space();
                let m = regex!(r"^\{?(\d)\}?").captures(self.rest())?;
                let (len, times) = (m[0].len(), m[1].parse::<u32>().ok()?);
                self.at += len;
                let mut out = one("", r(1));
                for _ in 0..times {
                    out = term_mul(&out, &base);
                }
                return Some(out);
            }
            Some(base)
        }
        fn product(&mut self) -> Option<Terms> {
            let mut out = self.power()?;
            loop {
                self.space();
                match self.peek() {
                    Some('*') => {
                        self.at += 1;
                        let next = self.power()?;
                        out = term_mul(&out, &next);
                    }
                    Some('/') => {
                        self.at += 1;
                        let by = self.power()?;
                        let d = match (by.len(), by.get("")) {
                            (1, Some(d)) if !d.is_zero() => d.clone(),
                            _ => return None,
                        };
                        out = term_mul(&out, &one("", over(r(1), d)));
                    }
                    // A number or a measure written beside another multiplies it: 2x, 3(x + 1), 2m∠1.
                    Some(c) if c == '(' || c == '∠' || c.is_ascii_alphanumeric() => {
                        let next = self.power()?;
                        out = term_mul(&out, &next);
                    }
                    _ => return Some(out),
                }
            }
        }
        fn sum(&mut self) -> Option<Terms> {
            self.space();
            let mut sign = r(1);
            match self.peek() {
                Some('-') => {
                    self.at += 1;
                    sign = r(-1);
                }
                Some('+') => self.at += 1,
                _ => {}
            }
            let first = self.product()?;
            let mut out = term_add(&Terms::new(), &first, &sign);
            loop {
                self.space();
                match self.peek() {
                    Some('+') => {
                        self.at += 1;
                        let next = self.product()?;
                        out = term_add(&out, &next, &r(1));
                    }
                    Some('-') => {
                        self.at += 1;
                        let next = self.product()?;
                        out = term_add(&out, &next, &r(-1));
                    }
                    _ => return Some(out),
                }
            }
        }
    }
    let mut reader = Reader { s: text, at: 0, depth: 0 };
    let whole = reader.sum()?;
    reader.space();
    (reader.at == text.len()).then_some(whole)
}

enum Statement {
    Equal { terms: Terms, left: Terms, right: Terms, congruent: bool, text: String },
    Triangles { same: char, a: String, b: String, text: String },
    Words { text: String },
}

impl Statement {
    fn text(&self) -> &str {
        match self {
            Statement::Equal { text, .. } | Statement::Triangles { text, .. } | Statement::Words { text } => text,
        }
    }
}

fn read_statement(text: &str) -> Statement {
    let s = proof_text(text);
    if let Some(m) = regex!(r"^△\s*([A-Z]{3})\s*(≅|∼)\s*△\s*([A-Z]{3})$").captures(&s) {
        return Statement::Triangles { same: m[2].chars().next().unwrap_or('≅'), a: m[1].to_string(), b: m[3].to_string(), text: s.clone() };
    }
    let sides: Vec<&str> = s.split(['=', '≅']).collect();
    if sides.len() == 2 {
        if let (Some(left), Some(right)) = (read_terms(sides[0].trim()), read_terms(sides[1].trim())) {
            let terms = term_add(&left, &right, &r(-1));
            return Statement::Equal { terms, left, right, congruent: s.contains('≅'), text: s };
        }
    }
    Statement::Words { text: s }
}

fn split_top_level_terms(expr: &str) -> Vec<&str> {
    let mut parts = Vec::new();
    let mut depth = 0usize;
    let mut start = 0usize;
    let mut prev_non_ws: Option<char> = None;
    for (idx, ch) in expr.char_indices() {
        match ch {
            '(' => depth += 1,
            ')' => depth = depth.saturating_sub(1),
            '+' if depth == 0 && prev_non_ws.is_some() => {
                let piece = expr[start..idx].trim();
                if !piece.is_empty() {
                    parts.push(piece);
                }
                start = idx + ch.len_utf8();
            }
            '-' if depth == 0
                && prev_non_ws.is_some_and(|p| !matches!(p, '+' | '-' | '*' | '/' | '(')) =>
            {
                let piece = expr[start..idx].trim();
                if !piece.is_empty() {
                    parts.push(piece);
                }
                start = idx;
            }
            _ => {}
        }
        if !ch.is_whitespace() {
            prev_non_ws = Some(ch);
        }
    }
    let tail = expr[start..].trim();
    if !tail.is_empty() {
        parts.push(tail);
    }
    parts
}

fn has_uncombined_like_terms(side: &str) -> bool {
    let mut seen = BTreeSet::new();
    for term_str in split_top_level_terms(side) {
        let Some(terms) = read_terms(term_str) else { continue };
        if terms.is_empty() {
            continue;
        }
        for key in terms.keys() {
            if !key.is_empty() && !seen.insert(key.clone()) {
                return true;
            }
        }
    }
    false
}

fn has_distribution(side: &str) -> bool {
    for term_str in split_top_level_terms(side) {
        let Some(tv) = read_terms(term_str) else { continue };
        if tv.is_empty() {
            continue;
        }
        let mut stack: Vec<usize> = Vec::new();
        for (idx, ch) in term_str.char_indices() {
            if ch == '(' {
                stack.push(idx + 1);
            } else if ch == ')' {
                if let Some(open) = stack.pop() {
                    let inner = term_str[open..idx].trim();
                    let nonzero_inner = split_top_level_terms(inner)
                        .into_iter()
                        .filter_map(read_terms)
                        .filter(|t| !t.is_empty())
                        .count();
                    if nonzero_inner >= 2 && read_terms(inner).as_ref() != Some(&tv) {
                        return true;
                    }
                }
            }
        }
    }
    false
}

fn has_structural_rewrite_work(side: &str) -> bool {
    has_distribution(side) || has_uncombined_like_terms(side)
}

fn has_non_cosmetic_rewrite(given_text: &str, goal_text: &str) -> bool {
    if compact_statement(given_text) == compact_statement(goal_text) {
        return false;
    }
    let given_sides: Vec<&str> = given_text.split(['=', '≅']).collect();
    let goal_sides: Vec<&str> = goal_text.split(['=', '≅']).collect();
    if given_sides.len() != 2 || goal_sides.len() != 2 {
        return false;
    }
    given_sides.iter().zip(goal_sides.iter()).any(|(gs, ps)| {
        compact_statement(gs) != compact_statement(ps)
            && (has_structural_rewrite_work(gs) || has_structural_rewrite_work(ps))
    })
}

fn assumes_goal(
    stmt: &Statement,
    goal: &Statement,
    sole_line: bool,
    has_later_symmetric: bool,
    has_later_rewrite: bool,
) -> bool {
    match (stmt, goal) {
        (Statement::Triangles { same: ls, a: la, b: lb, .. }, Statement::Triangles { same: gs, a: ga, b: gb, .. }) => {
            if ls != gs {
                return false;
            }
            if la == ga && lb == gb {
                return true;
            }
            la == gb && lb == ga && !(!sole_line && has_later_symmetric)
        }
        (Statement::Equal { left: ll, right: lr, congruent: lc, text: lt, .. }, Statement::Equal { left: gl, right: gr, congruent: gc, text: gt, .. }) => {
            if lc != gc {
                return sole_line;
            }
            let same_order = ll == gl && lr == gr;
            let swapped_order = ll == gr && lr == gl;
            if same_order {
                !(!sole_line && has_later_rewrite && has_non_cosmetic_rewrite(lt, gt))
            } else if swapped_order {
                !(!sole_line && has_later_symmetric)
            } else {
                false
            }
        }
        (Statement::Words { text: lt }, Statement::Words { text: gt }) => lt == gt,
        _ => false,
    }
}

fn compact_statement(text: &str) -> String {
    text.replace('−', "-").chars().filter(|c| !c.is_whitespace()).collect()
}

/// Certify that `target == sum_i weights[i] * premises[i]` over the sorted union of
/// monomial keys using `math_engine_core::proof::certify_linear_combination` (which calls
/// the Lean-proved `school::linalg::check_dot_eq`).
fn certify_terms_linear_combination(
    premises: &[&Terms],
    weights: &[Rational],
    target: &Terms,
) -> bool {
    let mut keys = BTreeSet::new();
    for premise in premises {
        keys.extend(premise.keys().cloned());
    }
    keys.extend(target.keys().cloned());
    let to_row = |t: &Terms| -> Vec<Rational> {
        keys.iter()
            .map(|k| t.get(k).cloned().unwrap_or_else(Rational::zero))
            .collect()
    };
    let rows: Vec<Vec<Rational>> = premises.iter().map(|p| to_row(p)).collect();
    let target_row = to_row(target);
    certify_linear_combination(&rows, weights, &target_row)
}

/// What is left of an expression once each row of a basis has taken out its leading term,
/// tracking exact rational multipliers along the invariant:
/// `out == original + sum_j weights[j] * input_row[j]`.
fn reduce_with_witness(
    terms: &Terms,
    mut weights: Vec<Rational>,
    basis: &[(Terms, Vec<Rational>)],
) -> (Terms, Vec<Rational>) {
    let mut out = terms.clone();
    let take = |out: &mut Terms, weights: &mut [Rational], row: &Terms, row_w: &[Rational]| -> bool {
        let Some((lead, lead_value)) = row.iter().next() else { return false };
        match out.get(lead) {
            Some(mine) => {
                let times = -over(mine.clone(), lead_value.clone());
                *out = term_add(out, row, &times);
                for (w, bw) in weights.iter_mut().zip(row_w.iter()) {
                    *w = w.clone() + times.clone() * bw.clone();
                }
                true
            }
            None => false,
        }
    };
    for (row, row_w) in basis {
        take(&mut out, &mut weights, row, row_w);
    }
    // A row may bring back a term an earlier row took out: go round until nothing changes.
    for _ in 0..basis.len() {
        let mut again = false;
        for (row, row_w) in basis {
            again |= take(&mut out, &mut weights, row, row_w);
        }
        if !again {
            break;
        }
    }
    (out, weights)
}

fn check_witnessed_span(target: &Terms, rows: &[Terms]) -> bool {
    if target.is_empty() {
        return certify_terms_linear_combination(&[], &[], target);
    }
    let n = rows.len();
    let mut basis: Vec<(Terms, Vec<Rational>)> = Vec::new();
    for (i, row) in rows.iter().enumerate() {
        let mut init = vec![Rational::zero(); n];
        init[i] = r(1);
        let (left, left_w) = reduce_with_witness(row, init, &basis);
        if !left.is_empty() {
            basis.push((left, left_w));
        }
    }
    let (rem, rem_w) = reduce_with_witness(target, vec![Rational::zero(); n], &basis);
    if !rem.is_empty() {
        return false;
    }
    // `0 == target + sum_j rem_w[j] * rows[j]` implies `target == sum_j (-rem_w[j]) * rows[j]`.
    let lambda: Vec<Rational> = rem_w.into_iter().map(|c| -c).collect();
    let row_refs: Vec<&Terms> = rows.iter().collect();
    certify_terms_linear_combination(&row_refs, &lambda, target)
}

fn substitute_term_map(terms: &Terms, var: &str, expr: &Terms) -> Terms {
    let mut out = Terms::new();
    for (key, value) in terms {
        let powers = powers_of(key);
        let Some(&p) = powers.get(var) else {
            out = term_add(&out, &one(key, value.clone()), &r(1));
            continue;
        };
        let mut rest = powers;
        rest.remove(var);
        let mut term = one(&term_key(&rest), value.clone());
        for _ in 0..p {
            term = term_mul(&term, expr);
        }
        out = term_add(&out, &term, &r(1));
    }
    out
}

/// Whether an equation follows from others by adding multiples of them, after putting in any value a line gives a
/// letter or a measure alone (including a linear combination like `x + y = c` -> `x = c - y`).
fn follows_from(target: &Terms, rows: &[Terms]) -> bool {
    // Pass 1: pure constant-weight linear combination over the original rows.
    if check_witnessed_span(target, rows) {
        return true;
    }
    // Pass 2: substitution of solved variable/measure values (`put`). This step itself
    // lies outside the pure linear-combination soundness slice; the post-substitution linear
    // combination is still certified via `certify_terms_linear_combination`.
    let mut values: BTreeMap<String, Rational> = BTreeMap::new();
    for row in rows {
        let named: Vec<&String> = row.keys().filter(|k| !k.is_empty()).collect();
        if named.len() == 1 && powers_of(named[0]).get(named[0].as_str()) == Some(&1) {
            let constant = row.get("").cloned().unwrap_or_else(Rational::zero);
            values.insert(named[0].clone(), -over(constant, row[named[0]].clone()));
        }
    }
    if !values.is_empty() {
        let put = |terms: &Terms| -> Terms {
            let mut out = Terms::new();
            for (key, value) in terms {
                let mut times = value.clone();
                let mut rest = BTreeMap::new();
                for (name, power) in powers_of(key) {
                    match values.get(&name) {
                        Some(v) => {
                            for _ in 0..power {
                                times = times * v.clone();
                            }
                        }
                        None => {
                            rest.insert(name, power);
                        }
                    }
                }
                out = term_add(&out, &one(&term_key(&rest), times), &r(1));
            }
            out
        };
        let goal = put(target);
        let sub_rows: Vec<Terms> = rows.iter().map(put).collect();
        if check_witnessed_span(&goal, &sub_rows) {
            return true;
        }
    }
    // Pass 3: substitute a single linear relation (degree 1, <= 4 terms, e.g. x + y = c -> x = c - y)
    // so identities like `a^2 + b^2 = c*(x + y)` + `x + y = c` => `a^2 + b^2 = c*c` check exactly.
    for (idx, row) in rows.iter().enumerate() {
        if row.len() < 2 || row.len() > 4 {
            continue;
        }
        let all_linear = row.keys().all(|k| {
            k.is_empty() || {
                let pw = powers_of(k);
                pw.len() == 1 && pw.values().copied().sum::<u32>() == 1
            }
        });
        if !all_linear {
            continue;
        }
        let Some((var, coeff)) = row.iter().find(|(k, _)| !k.is_empty()) else { continue };
        let mut rhs = row.clone();
        rhs.remove(var);
        let expr = term_add(&Terms::new(), &rhs, &-over(r(1), coeff.clone()));
        let goal = substitute_term_map(target, var, &expr);
        let sub_rows: Vec<Terms> = rows
            .iter()
            .enumerate()
            .filter(|(i, _)| *i != idx)
            .map(|(_, row_i)| substitute_term_map(row_i, var, &expr))
            .collect();
        if check_witnessed_span(&goal, &sub_rows) {
            return true;
        }
    }
    false
}

struct Shape<'a> {
    keys: Vec<&'a String>,
    angles: Vec<&'a String>,
    segments: Vec<&'a String>,
    number: Rational,
    terms: &'a Terms,
}

fn shape_of(terms: &Terms) -> Shape<'_> {
    let keys: Vec<&String> = terms.keys().filter(|k| !k.is_empty()).collect();
    let angles = keys.iter().copied().filter(|k| k.starts_with('∠')).collect();
    let segments = keys.iter().copied().filter(|k| k.len() == 2 && k.chars().all(|c| c.is_ascii_uppercase())).collect();
    Shape { keys, angles, segments, number: terms.get("").cloned().unwrap_or_else(Rational::zero), terms }
}

/// keys with these signs in front, all of one size, and the number times that size.
fn same_numbers(t: &Shape, keys: &[&String], signs: &[i64], number: i64) -> bool {
    if t.keys.len() != keys.len() || keys.is_empty() {
        return false;
    }
    let size = t.terms[keys[0]].clone() * r(signs[0]);
    if size.is_zero() {
        return false;
    }
    keys.iter().zip(signs).all(|(key, sign)| t.terms[*key] == size.clone() * r(*sign)) && t.number == size * r(number)
}

/// One of three measures is the sum of the other two: it has the other sign in front.
fn sum_of_others(t: &Shape, keys: &[&String]) -> bool {
    keys.iter().any(|big| {
        let mut order = vec![*big];
        order.extend(keys.iter().copied().filter(|k| k != big));
        same_numbers(t, &order, &[-1, 1, 1], 0) || same_numbers(t, &order, &[1, -1, -1], 0)
    })
}

/// The two parts make the whole: ∠ABD and ∠DBC make ∠ABC, and AB and BC make AC. Angles named by a number are taken
/// as the proof says.
fn parts_meet(t: &Shape, keys: &[&String], angles: bool) -> bool {
    let Some(big) = keys
        .iter()
        .copied()
        .find(|key| keys.iter().copied().find(|one| one != key).is_some_and(|first| t.terms[*key] != t.terms[first]))
    else {
        return false;
    };
    let parts: Vec<&String> = keys.iter().copied().filter(|k| *k != big).collect();
    if parts.len() != 2 {
        return false;
    }
    let letters = |s: &str| -> Vec<char> { s.chars().filter(|c| *c != '∠').collect() };
    if angles {
        if ![big, parts[0], parts[1]].iter().all(|k| letters(k).len() == 3) {
            return true;
        }
        let (w, p, q) = (letters(big), letters(parts[0]), letters(parts[1]));
        if w[1] != p[1] || w[1] != q[1] {
            return false;
        }
        let sides = |n: &[char]| vec![n[0], n[2]];
        let shared: Vec<char> = sides(&p).into_iter().filter(|c| sides(&q).contains(c)).collect();
        let mut outer: Vec<char> = sides(&p).into_iter().chain(sides(&q)).filter(|c| !shared.contains(c)).collect();
        outer.sort();
        let mut whole = sides(&w);
        whole.sort();
        return shared.len() == 1 && outer == whole;
    }
    let (p, q) = (letters(parts[0]), letters(parts[1]));
    let meet: Vec<char> = p.iter().copied().filter(|c| q.contains(c)).collect();
    let mut ends: Vec<char> = p.iter().chain(q.iter()).copied().filter(|c| !meet.contains(c)).collect();
    ends.sort();
    let mut whole = letters(big);
    whole.sort();
    meet.len() == 1 && ends == whole
}

fn has_form(kind: &str, t: &Shape) -> bool {
    let equal_segments = t.segments.len() == 2 && (same_numbers(t, &t.segments, &[1, -1], 0) || same_numbers(t, &t.segments, &[-1, 1], 0));
    let right_angle = t.angles.len() == 1 && same_numbers(t, &t.angles, &[1], -90);
    match kind {
        "sum180" => t.angles.len() == 2 && same_numbers(t, &t.angles, &[1, 1], -180),
        "sum90" => t.angles.len() == 2 && same_numbers(t, &t.angles, &[1, 1], -90),
        "equalAngles" => t.angles.len() == 2 && (same_numbers(t, &t.angles, &[1, -1], 0) || same_numbers(t, &t.angles, &[-1, 1], 0)),
        "equalSegments" => equal_segments,
        "rightAngle" => right_angle,
        "triangleSum" => t.angles.len() == 3 && same_numbers(t, &t.angles, &[1, 1, 1], -180),
        "exteriorAngle" => t.angles.len() == 3 && sum_of_others(t, &t.angles),
        "angleAddition" => t.angles.len() == 3 && sum_of_others(t, &t.angles) && parts_meet(t, &t.angles, true),
        "segmentAddition" => t.segments.len() == 3 && sum_of_others(t, &t.segments) && parts_meet(t, &t.segments, false),
        "midpoint" => equal_segments && t.segments[0].chars().any(|c| t.segments[1].contains(c)),
        "reflexive" => t.keys.is_empty() && t.number.is_zero(),
        // A point on the perpendicular bisector is as far from each end, and the bisector meets the segment at its
        // middle, at a right angle.
        "bisector" => equal_segments || right_angle,
        _ => false,
    }
}

fn form_says(kind: &str) -> &'static str {
    match kind {
        "sum180" => "two angles that add to 180",
        "sum90" => "two angles that add to 90",
        "equalAngles" => "two angles equal",
        "equalSegments" => "two segments equal",
        "rightAngle" => "an angle of 90",
        "triangleSum" => "three angles that add to 180",
        "exteriorAngle" => "an angle equal to the sum of two others",
        "angleAddition" => "two angles that make a third, sharing a side",
        "segmentAddition" => "two segments that make a third, end to end",
        "midpoint" => "two segments from the midpoint equal",
        "reflexive" => "a thing equal to itself",
        "bisector" => "two segments equal, or an angle of 90",
        _ => "",
    }
}

const FORMS: [&str; 12] = [
    "sum180", "sum90", "equalAngles", "equalSegments", "rightAngle", "triangleSum", "exteriorAngle", "angleAddition",
    "segmentAddition", "midpoint", "reflexive", "bisector",
];

/// The reasons the kit knows, by the words they are written with, in English and Spanish.
const PROOF_REASONS: &[(&str, &[&str])] = &[
    ("given", &["given", "dado", "dato", "inductive hypothesis", "induction hypothesis", "hipótesis de inducción", "hipotesis de induccion"]),
    ("sum180", &["linear pair", "par lineal", "supplementary", "suplementarios", "def of supplementary angles", "definition of supplementary angles",
        "same side interior angles", "consecutive interior angles", "ángulos internos del mismo lado", "angles on a straight line"]),
    ("sum90", &["complementary", "complementarios", "def of complementary angles", "definition of complementary angles"]),
    ("equalAngles", &["vertical angles", "vertical angles are congruent", "ángulos opuestos por el vértice", "opuestos por el vértice", "alternate interior angles",
        "ángulos alternos internos", "alternate exterior angles", "ángulos alternos externos", "corresponding angles", "ángulos correspondientes",
        "definition of angle bisector", "def of angle bisector", "angle bisector", "bisectriz", "base angles", "isosceles triangle", "ángulos de la base",
        "all right angles are congruent", "right angles are congruent", "congruent supplements", "congruent complements"]),
    ("equalSegments", &["sides opposite congruent angles", "converse of the base angles", "converse of isosceles triangle", "definition of segment bisector", "segment bisector"]),
    ("bisector", &["perpendicular bisector", "mediatriz"]),
    ("midpoint", &["definition of midpoint", "def of midpoint", "midpoint", "punto medio", "definición de punto medio"]),
    ("rightAngle", &["definition of right angle", "def of right angle", "right angle", "ángulo recto", "definition of perpendicular", "def of perpendicular", "perpendicular",
        "perpendiculares"]),
    ("triangleSum", &["triangle sum", "triangle angle sum", "angle sum of a triangle", "suma de los ángulos de un triángulo"]),
    ("exteriorAngle", &["exterior angle", "ángulo exterior"]),
    ("angleAddition", &["angle addition", "suma de ángulos"]),
    ("segmentAddition", &["segment addition", "suma de segmentos"]),
    ("reflexive", &["reflexive", "reflexiva"]),
    ("pythagorean", &["pythagorean", "pitágoras", "pitagoras"]),
    ("addition", &["addition", "suma", "adición", "adicion", "propiedad de la suma", "propiedad de la adición", "propiedad de la adicion"]),
    ("subtraction", &["subtraction", "resta", "sustracción", "sustraccion", "propiedad de la resta", "propiedad de la sustracción", "propiedad de la sustraccion"]),
    ("multiplication", &["multiplication", "multiplicación", "multiplicacion", "propiedad de la multiplicación", "propiedad de la multiplicacion"]),
    ("division", &["division", "división", "propiedad de la división", "propiedad de la division"]),
    ("symmetric", &["symmetric", "simétrica", "simetrica"]),
    ("transitive", &["transitive", "transitiva"]),
    ("substitution", &["substitution", "sustitución", "sustitucion"]),
    ("rewrite", &["distributive", "distributiva", "simplify", "simplificar", "combine like terms", "términos semejantes", "terminos semejantes",
        "factor", "factorizar", "expand", "desarrollar", "commutative", "conmutativa", "associative", "asociativa", "additive identity", "multiplicative identity"]),
    ("congruenceDef", &["definition of congruent", "def of congruent", "definition of congruence", "definición de congruencia", "congruent angles", "congruent segments"]),
    ("algebra", &["algebra", "álgebra"]),
    ("SSS", &["sss", "side side side", "lll"]),
    ("SAS", &["sas", "side angle side", "lal"]),
    ("ASA", &["asa", "angle side angle", "ala"]),
    ("AAS", &["aas", "angle angle side", "laa", "aal"]),
    ("HL", &["hl", "hypotenuse leg", "hc", "hipotenusa cateto"]),
    ("AA", &["aa", "angle angle", "aaa"]),
    ("SSA", &["ssa", "ass", "side side angle", "lla"]),
    ("CPCTC", &["cpctc", "corresponding parts of congruent triangles", "partes correspondientes"]),
    ("similarSides", &["corresponding sides of similar triangles are proportional", "corresponding sides of similar triangles",
        "proportional sides", "lados correspondientes de triangulos semejantes", "lados correspondientes de triángulos semejantes"]),
];

/// A statement or a reason as the pack writes it: in one language, or in each, where the first is read.
fn proof_words(value: &JsonValue) -> String {
    match value {
        JsonValue::Object(map) => map.get("en").or_else(|| map.values().next()).map(json_text).unwrap_or_default(),
        other => json_text(other),
    }
}

fn json_text(value: &JsonValue) -> String {
    match value {
        JsonValue::String(s) => s.clone(),
        JsonValue::Null => "null".into(),
        other => other.to_string(),
    }
}

/// A reason as the kit compares it: in small letters, without the words that only name what kind of fact it is
/// (definition of, postulate, theorem, property of equality), in English and in Spanish.
fn reason_text(text: &str) -> String {
    let lower = format!(" {} ", text.to_lowercase());
    let out = regex!(r"[.,;:()'’~∼≅\-–—]").replace_all(&lower, " ");
    let out = regex!(r"\s(?:definition|def)\s+of\s+congruence\s").replace_all(&out, " congruent ");
    let mut out = regex!(r"\s(?:definition|def|definición)\s+(?:of|de)\s").replace_all(&out, "  ").to_string();
    // Words side by side are taken out one at a time: each leaves the space the next one starts from.
    let filler = regex!(
        r"\s(?:the|a|an|postulate|theorem|property|properties|prop|of equality|of congruence|congruence|similarity|criterion|postulado|teorema|criterio|propiedad|de la igualdad|de la|del|de|el|la|los|las|por)\s"
    );
    loop {
        let next = filler.replace_all(&out, "  ").to_string();
        if next == out {
            break;
        }
        out = next;
    }
    regex!(r"\s+").replace_all(&out, " ").trim().to_string()
}

fn reason_names() -> &'static Vec<(&'static str, Vec<String>)> {
    static CELL: OnceLock<Vec<(&'static str, Vec<String>)>> = OnceLock::new();
    CELL.get_or_init(|| PROOF_REASONS.iter().map(|(kind, names)| (*kind, names.iter().map(|n| reason_text(n)).collect())).collect())
}

fn reason_kind(reason: &JsonValue) -> &'static str {
    if let JsonValue::Object(map) = reason {
        return map.values().map(|v| reason_kind(&JsonValue::String(json_text(v)))).find(|k| !k.is_empty()).unwrap_or("");
    }
    let text = reason_text(&json_text(reason));
    if text.is_empty() {
        return "";
    }
    for (kind, names) in reason_names() {
        if names.iter().any(|name| !name.is_empty() && (text == *name || text.starts_with(&format!("{name} ")))) {
            return kind;
        }
    }
    ""
}

/// The parts of two triangles that correspond: their sides and their angles, each angle by three letters and by the
/// letter of its corner.
fn triangle_part(t: &str, i: usize, j: Option<usize>) -> Vec<String> {
    let c: Vec<char> = t.chars().collect();
    match j {
        None => vec![angle_name(&[c[(i + 2) % 3], c[i], c[(i + 1) % 3]].iter().collect::<String>()), format!("∠{}", c[i])],
        Some(j) => vec![segment_name(&[c[i], c[j]].iter().collect::<String>())],
    }
}

/// One measure less another.
fn difference_of(one_name: &str, two: &str) -> Terms {
    let mut out = one(one_name, r(1));
    let v = out.get(two).cloned().unwrap_or_else(Rational::zero) - r(1);
    if v.is_zero() {
        out.remove(two);
    } else {
        out.insert(two.to_string(), v);
    }
    out
}

/// Ratio `k` such that `a == k * b` when both are nonempty with identical keys.
fn same_equation_ratio(a: &Terms, b: &Terms) -> Option<Rational> {
    if a.is_empty() || a.keys().ne(b.keys()) {
        return None;
    }
    let first = a.keys().next()?;
    let ratio = over(a[first].clone(), b[first].clone());
    a.iter().all(|(key, v)| *v == b[key].clone() * ratio.clone()).then_some(ratio)
}

/// Whether two equations say the same thing, one a multiple of the other.
fn same_equation(a: &Terms, b: &Terms) -> bool {
    same_equation_ratio(a, b).is_some()
}

fn shown_equal_with_shared(names: &[String], others: &[String], rows: &[Terms], shared_single: &BTreeSet<String>) -> bool {
    // An angle named by its corner alone is the same name in two triangles that share that corner, unless explicitly proved shared.
    names.iter().any(|one_name| {
        others.iter().any(|two| {
            if one_name == two {
                !(one_name.starts_with('∠') && one_name.chars().count() == 2) || shared_single.contains(one_name)
            } else {
                follows_from(&difference_of(one_name, two), rows)
            }
        })
    })
}

fn right_at(names: &[String], rows: &[Terms]) -> bool {
    names.iter().any(|name| {
        let mut goal = one(name, r(1));
        goal.insert(String::new(), r(-90));
        follows_from(&goal, rows)
    })
}

fn congruent_by_with_shared(rule: &str, a: &str, b: &str, rows: &[Terms], shared_single: &BTreeSet<String>) -> bool {
    let side = |i: usize, j: usize| shown_equal_with_shared(&triangle_part(a, i, Some(j)), &triangle_part(b, i, Some(j)), rows, shared_single);
    let angle = |i: usize| shown_equal_with_shared(&triangle_part(a, i, None), &triangle_part(b, i, None), rows, shared_single);
    let corners = 0..3usize;
    match rule {
        "SSS" => side(0, 1) && side(1, 2) && side(2, 0),
        "SAS" => corners.clone().any(|i| angle(i) && side(i, (i + 1) % 3) && side(i, (i + 2) % 3)),
        "ASA" => corners.clone().any(|i| {
            let j = (i + 1) % 3;
            angle(i) && angle(j) && side(i, j)
        }),
        "AAS" => corners.clone().any(|i| {
            let (j, k) = ((i + 1) % 3, (i + 2) % 3);
            angle(i) && angle(j) && (side(j, k) || side(k, i))
        }),
        "HL" => corners.clone().any(|i| {
            let (j, k) = ((i + 1) % 3, (i + 2) % 3);
            right_at(&triangle_part(a, i, None), rows) && right_at(&triangle_part(b, i, None), rows) && side(j, k) && (side(i, j) || side(i, k))
        }),
        "AA" => corners.filter(|i| angle(*i)).count() >= 2,
        _ => false,
    }
}

fn rule_says(rule: &str) -> &'static str {
    match rule {
        "SSS" => "three pairs of sides shown equal",
        "SAS" => "two pairs of sides and the angles between them shown equal",
        "ASA" => "two pairs of angles and the sides between them shown equal",
        "AAS" => "two pairs of angles and a pair of sides not between them shown equal",
        "HL" => "a right angle in each, the hypotenuses and a pair of legs shown equal",
        "AA" => "two pairs of angles shown equal",
        _ => "",
    }
}

fn lines_named(lines: &[usize]) -> String {
    lines.iter().map(usize::to_string).collect::<Vec<_>>().join(", ")
}

fn is_squared_length(key: &str) -> bool {
    let Some(base) = key.strip_suffix("^2") else { return false };
    (base.len() == 1 && base.chars().all(|c| c.is_ascii_lowercase()))
        || (base.len() == 2 && base.chars().all(|c| c.is_ascii_uppercase()))
}

fn has_pythagorean_form(t: &Shape) -> bool {
    t.keys.len() == 3 && t.number.is_zero() && t.keys.iter().all(|k| is_squared_length(k)) && sum_of_others(t, &t.keys)
}

fn terms_scale_factor(from: &Terms, to: &Terms) -> Option<Rational> {
    if from.is_empty() || from.keys().ne(to.keys()) {
        return None;
    }
    let first = from.keys().next()?;
    let k = over(to[first].clone(), from[first].clone());
    if k.is_zero() || !from.iter().all(|(key, v)| to[key] == v.clone() * k.clone()) {
        return None;
    }
    Some(k)
}

fn sides_scale_factor(prev_l: &Terms, prev_r: &Terms, cur_l: &Terms, cur_r: &Terms) -> Option<Rational> {
    let k = if !prev_l.is_empty() {
        let k = terms_scale_factor(prev_l, cur_l)?;
        if term_add(&Terms::new(), prev_r, &k) != *cur_r {
            return None;
        }
        k
    } else if !prev_r.is_empty() {
        if !cur_l.is_empty() {
            return None;
        }
        terms_scale_factor(prev_r, cur_r)?
    } else {
        return None;
    };
    if k.is_zero() || k.is_one() {
        return None;
    }
    Some(k)
}

fn additive_follows(
    is_addition: bool,
    raw_reason: &str,
    left: &Terms,
    right: &Terms,
    target: &Terms,
    premises: &[(Terms, Terms, Terms)],
) -> bool {
    let Ok(explicit) = explicit_scale_operand(raw_reason) else { return false };
    let sign = if is_addition { r(1) } else { r(-1) };
    if let Some((_, _, pt)) = premises.iter().find(|(pl, pr, _)| {
        let dl = term_add(left, pl, &r(-1));
        !dl.is_empty()
            && dl == term_add(right, pr, &r(-1))
            && explicit.as_ref().is_none_or(|n| dl.len() == 1 && dl.get("") == Some(&(sign.clone() * n.clone())))
    }) {
        return certify_terms_linear_combination(&[pt], &[r(1)], target);
    }
    if explicit.is_some() { return false; }
    for (l1, r1, t1) in premises {
        if left == l1 && right == r1 {
            continue;
        }
        for (l2, r2, t2) in premises {
            if term_add(l1, l2, &sign) == *left && term_add(r1, r2, &sign) == *right {
                // (l1 + sign*l2) - (r1 + sign*r2) = (l1 - r1) + sign*(l2 - r2)
                return certify_terms_linear_combination(&[t1, t2], &[r(1), sign], target);
            }
            if term_add(l1, r2, &sign) == *left && term_add(r1, l2, &sign) == *right {
                // (l1 + sign*r2) - (r1 + sign*l2) = (l1 - r1) - sign*(l2 - r2)
                return certify_terms_linear_combination(&[t1, t2], &[r(1), -sign], target);
            }
        }
    }
    false
}

fn multiplicative_follows(
    is_division: bool,
    raw_reason: &str,
    left: &Terms,
    right: &Terms,
    target: &Terms,
    premises: &[(Terms, Terms, Terms)],
) -> bool {
    let Ok(explicit) = explicit_scale_operand(raw_reason) else {
        return false;
    };
    if explicit.as_ref().is_some_and(Rational::is_zero) {
        return false;
    }
    for (pl, pr, pt) in premises {
        let Some(k) = sides_scale_factor(pl, pr, left, right) else {
            continue;
        };
        let matches = match &explicit {
            None => true,
            Some(v) if is_division => k.clone() * v.clone() == r(1),
            Some(v) => k == *v,
        };
        if matches {
            return certify_terms_linear_combination(&[pt], &[k], target);
        }
    }
    false
}

fn transitive_witness(
    premises: &[(Terms, Terms, Terms)],
    left: &Terms,
    right: &Terms,
) -> Option<Vec<(usize, Rational)>> {
    for (first_idx, (fl, fr, _)) in premises.iter().enumerate() {
        let (start, first_weight) = if fl == left {
            (fr, r(1))
        } else if fr == left {
            (fl, r(-1))
        } else {
            continue;
        };
        let mut visited = vec![false; premises.len()];
        visited[first_idx] = true;
        let mut stack = vec![(start, vec![(first_idx, first_weight)])];
        while let Some((node, path)) = stack.pop() {
            for (j, (l, r_side, _)) in premises.iter().enumerate() {
                if visited[j] {
                    continue;
                }
                let (next, step_weight) = if l == node {
                    (r_side, r(1))
                } else if r_side == node {
                    (l, r(-1))
                } else {
                    continue;
                };
                visited[j] = true;
                let mut next_path = path.clone();
                next_path.push((j, step_weight));
                if next == right {
                    return Some(next_path);
                }
                stack.push((next, next_path));
            }
        }
    }
    None
}

/// What a proof's lines say against what it is to prove: notes where a line does not follow, and doubts where the kit
/// cannot read a line or verify a figure fact / stated premise.
pub fn proof_check(proof: &JsonValue, prove: Option<&JsonValue>) -> (Vec<String>, Vec<String>) {
    proof_check_with_context(proof, prove, None, None)
}

#[derive(Default)]
struct FigureGeom {
    points: BTreeMap<String, (Rational, Rational)>,
    lines: Vec<(String, String)>,
    segments: Vec<(String, String, i64)>,
    angle_names: BTreeMap<String, (String, String, String)>,
}

impl FigureGeom {
    fn from_figure(figure: Option<&JsonValue>) -> Option<Self> {
        let steps = figure?.get("geometry")?.as_array()?;
        let mut geom = Self::default();
        let to_rat = |v: &JsonValue| -> Option<Rational> {
            match v {
                JsonValue::Number(n) => Rational::parse(&n.to_string()).ok(),
                JsonValue::String(s) => Rational::parse(s.trim()).ok(),
                _ => None,
            }
        };
        for step in steps {
            let Some(obj) = step.as_object() else { continue };
            if let (Some(name), Some(at)) = (obj.get("point").and_then(JsonValue::as_str), obj.get("at").and_then(JsonValue::as_array)) {
                if at.len() == 2 {
                    if let (Some(x), Some(y)) = (to_rat(&at[0]), to_rat(&at[1])) {
                        geom.points.insert(name.trim().to_string(), (x, y));
                    }
                }
            }
            if let Some(line) = obj.get("line").and_then(JsonValue::as_str) {
                let chars: Vec<char> = line.trim().chars().collect();
                if chars.len() == 2 {
                    geom.lines.push((chars[0].to_string(), chars[1].to_string()));
                }
            }
            if let Some(seg) = obj.get("segment").and_then(JsonValue::as_str) {
                let chars: Vec<char> = seg.trim().chars().collect();
                if chars.len() == 2 {
                    let ticks = obj.get("ticks").and_then(JsonValue::as_i64).unwrap_or(0);
                    geom.segments.push((chars[0].to_string(), chars[1].to_string(), ticks));
                }
            }
            if let (Some(ang), Some(name)) = (obj.get("angle").and_then(JsonValue::as_str), obj.get("name").and_then(JsonValue::as_str)) {
                let chars: Vec<char> = ang.trim().chars().collect();
                if chars.len() == 3 {
                    geom.angle_names.insert(
                        format!("∠{}", name.trim()),
                        (chars[0].to_string(), chars[1].to_string(), chars[2].to_string()),
                    );
                }
            }
        }
        Some(geom)
    }

    fn angle_triple(&self, key: &str) -> Option<(String, String, String)> {
        if let Some(t) = self.angle_names.get(key) {
            return Some(t.clone());
        }
        let inner = key.strip_prefix('∠')?;
        let chars: Vec<char> = inner.chars().collect();
        if chars.len() == 3 {
            let t = (chars[0].to_string(), chars[1].to_string(), chars[2].to_string());
            if self.points.contains_key(&t.0) && self.points.contains_key(&t.1) && self.points.contains_key(&t.2) {
                return Some(t);
            }
        }
        None
    }

    fn ray(&self, vertex: &str, end: &str) -> Option<(Rational, Rational)> {
        let (vx, vy) = self.points.get(vertex)?;
        let (ex, ey) = self.points.get(end)?;
        let dx = ex.clone() - vx.clone();
        let dy = ey.clone() - vy.clone();
        (!dx.is_zero() || !dy.is_zero()).then_some((dx, dy))
    }

    fn cross(a: &(Rational, Rational), b: &(Rational, Rational)) -> Rational {
        a.0.clone() * b.1.clone() - a.1.clone() * b.0.clone()
    }

    fn dot(a: &(Rational, Rational), b: &(Rational, Rational)) -> Rational {
        a.0.clone() * b.0.clone() + a.1.clone() * b.1.clone()
    }

    fn same_ray(a: &(Rational, Rational), b: &(Rational, Rational)) -> bool {
        Self::cross(a, b).is_zero() && Self::dot(a, b) > Rational::zero()
    }

    fn opposite_ray(a: &(Rational, Rational), b: &(Rational, Rational)) -> bool {
        Self::cross(a, b).is_zero() && Self::dot(a, b).is_negative()
    }

    fn angle_rays(&self, key: &str) -> Option<(String, (Rational, Rational), (Rational, Rational))> {
        let (a, v, b) = self.angle_triple(key)?;
        Some((v.clone(), self.ray(&v, &a)?, self.ray(&v, &b)?))
    }

    fn verify_linear_pair(&self, k1: &str, k2: &str) -> Option<bool> {
        let (v1, a1, b1) = self.angle_rays(k1)?;
        let (v2, a2, b2) = self.angle_rays(k2)?;
        if v1 != v2 {
            return Some(false);
        }
        let pairs = [
            (Self::same_ray(&a1, &a2), Self::opposite_ray(&b1, &b2)),
            (Self::same_ray(&a1, &b2), Self::opposite_ray(&b1, &a2)),
            (Self::same_ray(&b1, &a2), Self::opposite_ray(&a1, &b2)),
            (Self::same_ray(&b1, &b2), Self::opposite_ray(&a1, &a2)),
        ];
        Some(pairs.iter().any(|(same, opp)| *same && *opp))
    }

    fn verify_vertical_angles(&self, k1: &str, k2: &str) -> Option<bool> {
        let (v1, a1, b1) = self.angle_rays(k1)?;
        let (v2, a2, b2) = self.angle_rays(k2)?;
        if v1 != v2 {
            return Some(false);
        }
        Some(
            (Self::opposite_ray(&a1, &a2) && Self::opposite_ray(&b1, &b2))
                || (Self::opposite_ray(&a1, &b2) && Self::opposite_ray(&b1, &a2)),
        )
    }

    fn verify_same_angle(&self, k1: &str, k2: &str) -> Option<bool> {
        let (v1, a1, b1) = self.angle_rays(k1)?;
        let (v2, a2, b2) = self.angle_rays(k2)?;
        if v1 != v2 {
            return Some(false);
        }
        Some(
            (Self::same_ray(&a1, &a2) && Self::same_ray(&b1, &b2))
                || (Self::same_ray(&a1, &b2) && Self::same_ray(&b1, &a2)),
        )
    }

    fn verify_right_angle(&self, k: &str) -> Option<bool> {
        let (_, a, b) = self.angle_rays(k)?;
        Some(Self::dot(&a, &b).is_zero())
    }

    fn verify_midpoint(&self, s1: &str, s2: &str) -> Option<bool> {
        let c1: Vec<char> = s1.chars().collect();
        let c2: Vec<char> = s2.chars().collect();
        if c1.len() != 2 || c2.len() != 2 {
            return None;
        }
        let m = c1.iter().copied().find(|c| c2.contains(c))?.to_string();
        let a = c1.iter().copied().find(|c| c.to_string() != m)?.to_string();
        let b = c2.iter().copied().find(|c| c.to_string() != m)?.to_string();
        let (mx, my) = self.points.get(&m)?;
        let (ax, ay) = self.points.get(&a)?;
        let (bx, by) = self.points.get(&b)?;
        let two = r(2);
        Some(ax.clone() + bx.clone() == two.clone() * mx.clone() && ay.clone() + by.clone() == two * my.clone())
    }

    fn segment_ticks(&self, seg: &str) -> Option<i64> {
        let canon = segment_name(seg);
        self.segments
            .iter()
            .find(|(a, b, ticks)| *ticks > 0 && segment_name(&format!("{a}{b}")) == canon)
            .map(|(_, _, ticks)| *ticks)
    }

    fn verify_equal_ticks(&self, s1: &str, s2: &str) -> Option<bool> {
        let t1 = self.segment_ticks(s1)?;
        let t2 = self.segment_ticks(s2)?;
        Some(t1 == t2)
    }

    fn verify_angle_addition(&self, k1: &str, k2: &str, kw: &str) -> Option<bool> {
        let (v1, a1, b1) = self.angle_rays(k1)?;
        let (v2, a2, b2) = self.angle_rays(k2)?;
        let (vw, aw, bw) = self.angle_rays(kw)?;
        if v1 != v2 || v1 != vw {
            return Some(false);
        }
        // Find the shared interior ray and the two outer rays.
        let (shared, o1, o2) = if Self::same_ray(&a1, &a2) {
            (a1, b1, b2)
        } else if Self::same_ray(&a1, &b2) {
            (a1, b1, a2)
        } else if Self::same_ray(&b1, &a2) {
            (b1, a1, b2)
        } else if Self::same_ray(&b1, &b2) {
            (b1, a1, a2)
        } else {
            return Some(false);
        };
        let outer_matches = (Self::same_ray(&o1, &aw) && Self::same_ray(&o2, &bw))
            || (Self::same_ray(&o1, &bw) && Self::same_ray(&o2, &aw));
        if !outer_matches {
            return Some(false);
        }
        let c1 = Self::cross(&o1, &shared);
        let c2 = Self::cross(&shared, &o2);
        let cw = Self::cross(&o1, &o2);
        Some(
            (c1 > Rational::zero() && c2 > Rational::zero() && cw > Rational::zero())
                || (c1.is_negative() && c2.is_negative() && cw.is_negative()),
        )
    }

    fn verify_segment_addition(&self, s1: &str, s2: &str, sw: &str) -> Option<bool> {
        let c1: Vec<char> = s1.chars().collect();
        let c2: Vec<char> = s2.chars().collect();
        let cw: Vec<char> = sw.chars().collect();
        if c1.len() != 2 || c2.len() != 2 || cw.len() != 2 {
            return None;
        }
        let m = c1.iter().copied().find(|c| c2.contains(c))?.to_string();
        let a = c1.iter().copied().find(|c| c.to_string() != m)?.to_string();
        let b = c2.iter().copied().find(|c| c.to_string() != m)?.to_string();
        let (mx, my) = self.points.get(&m)?;
        let (ax, ay) = self.points.get(&a)?;
        let (bx, by) = self.points.get(&b)?;
        let am = (mx.clone() - ax.clone(), my.clone() - ay.clone());
        let mb = (bx.clone() - mx.clone(), by.clone() - my.clone());
        let ends_match = (a == cw[0].to_string() && b == cw[1].to_string())
            || (a == cw[1].to_string() && b == cw[0].to_string());
        Some(ends_match && Self::same_ray(&am, &mb))
    }
}

fn normalize_geom_text(raw: &str) -> String {
    let s = regex!(r"\\\(|\\\)|\$").replace_all(raw, "");
    let s = regex!(r"\\overline\s*\{\s*([A-Z]{2})\s*\}").replace_all(&s, "$1");
    let s = regex!(r"\\overleftrightarrow\s*\{\s*([A-Za-z0-9_]+)\s*\}").replace_all(&s, "$1");
    // Normalize symbolic negations BEFORE positive symbols so one negation check catches them.
    let s = regex!(r"\\not\s*\\parallel|\\nparallel|∦").replace_all(&s, " not parallel ");
    let s = regex!(r"\\not\s*\\perp").replace_all(&s, " not perpendicular ");
    let s = regex!(r"\\not\s*\\cong|≇").replace_all(&s, " not congruent ");
    let s = regex!(r"\\neq|≠").replace_all(&s, " not equal ");
    let s = s.replace("\\parallel", " ∥ ").replace("\\perp", " ⊥ ");
    let s = regex!(r"\\(?:measured)?angle\s*").replace_all(&s, "∠");
    let s = s.replace("\\cong", " ≅ ");
    let s = regex!(r"\\triangle\s*").replace_all(&s, "△");
    let s = s.replace("\\sim", "∼").replace('’', "'").replace('−', "-");
    regex!(r"\s+").replace_all(&s, " ").trim().to_string()
}

fn split_sentences(s: &str) -> Vec<(&str, bool)> {
    let mut out = Vec::new();
    let bytes = s.as_bytes();
    let mut start = 0usize;
    for (idx, ch) in s.char_indices() {
        let split_here = match ch {
            ';' | '?' | '!' => true,
            '.' => {
                let prev_digit = idx > 0 && bytes[idx - 1].is_ascii_digit();
                let next_digit = idx + 1 < bytes.len() && bytes[idx + 1].is_ascii_digit();
                !(prev_digit && next_digit)
            }
            _ => false,
        };
        if split_here {
            let piece = s[start..idx].trim();
            if !piece.is_empty() {
                out.push((piece, ch == '?'));
            }
            start = idx + ch.len_utf8();
        }
    }
    let tail = s[start..].trim();
    if !tail.is_empty() {
        out.push((tail, false));
    }
    out
}

fn strip_goal_clause(sent: &str) -> (&str, bool) {
    let re = regex!(r"(?i)\b(?:prove|show|determine|verify|demonstrate|decide|explain|find|disprove|demuestra|demuestre|prueba|muestra)\b");
    if let Some(m) = re.find(sent) {
        (sent[..m.start()].trim(), true)
    } else {
        (sent.trim(), false)
    }
}

fn is_non_affirmative_sentence(body: &str, had_goal: bool) -> bool {
    if body.is_empty() {
        return true;
    }
    let lead = regex!(
        r"(?i)^\s*(?:whether|unless|without|never|neither|no\b|none\b|nothing\b|cannot\b|can't\b|do\s+not\b|don't\b|we\s+do\s+not\b|it\s+is\s+(?:not|false|unknown|unclear|unproven)\b|not\s+(?:given|known|stated|true)\b|what\s+if\b|no\s+se\s+sabe\b|es\s+falso\b)"
    );
    if lead.is_match(body) {
        return true;
    }
    if regex!(r"(?i)\bif\b.*\bthen\b|\bsi\b.*\bentonces\b").is_match(body) {
        return true;
    }
    !had_goal && regex!(r"(?i)^\s*(?:if|si)\b").is_match(body)
}

fn split_clauses(body: &str) -> Vec<&str> {
    let mut comma_parts = Vec::new();
    let mut start = 0usize;
    let rel_clause = regex!(r"(?i)^(?:which|who|where)\b");
    for (idx, ch) in body.char_indices() {
        if ch == ',' {
            let after = body[idx + 1..].trim_start();
            if !rel_clause.is_match(after) {
                let piece = body[start..idx].trim();
                if !piece.is_empty() {
                    comma_parts.push(piece);
                }
                start = idx + 1;
            }
        }
    }
    let tail = body[start..].trim();
    if !tail.is_empty() {
        comma_parts.push(tail);
    }
    let contrastive = regex!(r"(?i)\b(?:but|while|whereas|although|though|however|yet|pero|mientras|aunque)\b");
    let mut out = Vec::new();
    for part in comma_parts {
        for sub in contrastive.split(part) {
            let trimmed = sub.trim();
            if !trimmed.is_empty() {
                out.push(trimmed);
            }
        }
    }
    out
}

fn has_negation(clause: &str, had_goal: bool) -> bool {
    let neg = regex!(
        r"(?i)\b(?:not|never|neither|nor|no|none|nothing|false|incorrect|wrong|without|whether|unless|except|cannot|unknown|unstated|unproven|unclear|fail|fails|failed|might|may|could|would|were|nonparallel|nonperpendicular|noncollinear|non-[a-z]+|isn't|aren't|wasn't|weren't|don't|doesn't|didn't|can't|couldn't|wouldn't|shouldn't|won't|ni|nunca|ningún|ningun|ninguno|ninguna|tampoco|falso|sin)\b"
    );
    neg.is_match(clause) || (!had_goal && regex!(r"(?i)\bif\b").is_match(clause))
}

fn norm_line_name(raw: &str) -> String {
    let cleaned: String = raw.chars().filter(|&c| c != '_').collect();
    let chars: Vec<char> = cleaned.chars().collect();
    if chars.len() == 2 && chars.iter().all(|c| c.is_ascii_uppercase()) {
        segment_name(&cleaned)
    } else {
        cleaned
    }
}

fn norm_line_pair(a: &str, b: &str) -> Option<(String, String)> {
    let la = norm_line_name(a);
    let lb = norm_line_name(b);
    if la.is_empty() || lb.is_empty() || la == lb {
        return None;
    }
    Some(if la <= lb { (la, lb) } else { (lb, la) })
}

fn extract_mentioned_line_pairs(s: &str) -> Vec<(String, String)> {
    let mut out = Vec::new();
    let push = |out: &mut Vec<(String, String)>, a: &str, b: &str| {
        if let Some(pair) = norm_line_pair(a, b) {
            if !out.contains(&pair) {
                out.push(pair);
            }
        }
    };
    for c in regex!(r"(?i:\b(?:lines?|segments?|rays?|sides?|rectas?|líneas?|lineas?|segmentos?|lados?)\s+)([A-Z]{2}|[A-Za-z](?:_?\d+)?)(?i:\s+(?:and|y)\s+(?:(?:line|segment|ray|side|recta|línea|linea|segmento|lado)\s+)?)([A-Z]{2}|[A-Za-z](?:_?\d+)?)\b").captures_iter(s) {
        push(&mut out, &c[1], &c[2]);
    }
    for c in regex!(r"(?i:\b(?:(?:line|segment|ray|side|recta|línea|linea|segmento|lado)\s+)?)([A-Z]{2}|[A-Za-z](?:_?\d+)?)(?i:\s+(?:(?:is|es|are|son)\s+)?(?:not\s+)?(?:parallel|paralel[oa]s?)(?:\s+(?:to|a))?|\s*∥)\s*(?i:(?:(?:line|segment|ray|side|recta|línea|linea|segmento|lado)\s+)?)([A-Z]{2}|[A-Za-z](?:_?\d+)?)\b").captures_iter(s) {
        let a = &c[1];
        let b = &c[2];
        // Skip single-letter uppercase without keyword unless symbolic ∥ caught an explicit line name.
        if a.eq_ignore_ascii_case("a") || a.eq_ignore_ascii_case("i") || b.eq_ignore_ascii_case("a") || b.eq_ignore_ascii_case("i") {
            continue;
        }
        push(&mut out, a, b);
    }
    for c in regex!(r"(?i:\b(?:crosses|intersects|cuts|cruza|corta|interseca)\s+(?:(?:parallel|the|both|las)\s+)*(?:(?:lines|segments|sides|rectas|líneas|lineas)\s+)?)([A-Z]{2}|[A-Za-z](?:_?\d+)?)(?i:\s+(?:and|y)\s+(?:(?:line|segment|side|recta|línea|linea)\s+)?)([A-Z]{2}|[A-Za-z](?:_?\d+)?)\b").captures_iter(s) {
        push(&mut out, &c[1], &c[2]);
    }
    out
}

#[derive(Default)]
struct TextGeom {
    /// `(P, A, B)` meaning point P lies on segment AB (strictly between A and B or on side AB).
    on_side: Vec<(char, char, char)>,
    /// `(M, A, B)` meaning M is the midpoint of segment AB.
    midpoints: Vec<(char, char, char)>,
    /// `(AB, CD)` meaning segment AB is perpendicular to segment CD.
    perps: Vec<(String, String)>,
    /// Explicit pairs of numbered angles stated as adjacent (so cannot be vertical).
    adjacent_pairs: BTreeSet<(String, String)>,
    /// Explicit pairs of angles stated in the problem text as forming a linear pair.
    linear_pairs: BTreeSet<(String, String)>,
    /// Explicitly affirmative parallel line pairs and explicitly negated parallel line pairs.
    parallel_pairs: BTreeSet<(String, String)>,
    negated_parallel_pairs: BTreeSet<(String, String)>,
    /// Corresponding and alternate-interior angle pairs bound to the crossed line pair(s).
    corresponding_bindings: BTreeMap<(String, String), BTreeSet<(String, String)>>,
    alt_int_bindings: BTreeMap<(String, String), BTreeSet<(String, String)>>,
}

impl TextGeom {
    fn from_text(lines: &[String]) -> Self {
        let mut g = Self::default();
        let joined = lines.iter().map(|l| normalize_geom_text(l)).collect::<Vec<_>>().join(" ");
        let norm_pair = |a: &str, b: &str| {
            let ka = angle_name(a);
            let kb = angle_name(b);
            if ka <= kb { (ka, kb) } else { (kb, ka) }
        };
        let mut recent_line_pair: Option<(String, String)> = None;
        let mut all_crossings: BTreeSet<(String, String)> = BTreeSet::new();
        let mut unbound_corr: Vec<(String, String)> = Vec::new();
        let mut unbound_alt_int: Vec<(String, String)> = Vec::new();

        for (sent, is_question) in split_sentences(&joined) {
            let (body, had_goal) = strip_goal_clause(sent);
            if is_question || is_non_affirmative_sentence(body, had_goal) {
                let mentioned = extract_mentioned_line_pairs(sent);
                if mentioned.len() == 1 {
                    recent_line_pair = Some(mentioned[0].clone());
                } else if mentioned.len() > 1 {
                    recent_line_pair = None;
                }
                if !is_question && regex!(r"(?i)\bparallel\b|∥|\bparalel[oa]s?\b").is_match(body) {
                    for pair in mentioned {
                        g.negated_parallel_pairs.insert(pair);
                    }
                }
                continue;
            }

            let mut sent_mentioned: BTreeSet<(String, String)> = BTreeSet::new();
            let mut sent_crossings: BTreeSet<(String, String)> = BTreeSet::new();
            let mut sent_corr: Vec<(String, String)> = Vec::new();
            let mut sent_alt_int: Vec<(String, String)> = Vec::new();

            for clause in split_clauses(body) {
                let clause_pairs = extract_mentioned_line_pairs(clause);
                if !clause_pairs.is_empty() {
                    sent_mentioned.extend(clause_pairs.iter().cloned());
                    if sent_mentioned.len() == 1 {
                        recent_line_pair = sent_mentioned.iter().next().cloned();
                    } else {
                        recent_line_pair = None;
                    }
                }
                if has_negation(clause, had_goal) {
                    if regex!(r"(?i)\bparallel\b|∥|\bparalel[oa]s?\b").is_match(clause) {
                        if !clause_pairs.is_empty() {
                            for pair in clause_pairs {
                                g.negated_parallel_pairs.insert(pair);
                            }
                        } else if regex!(r"(?i)\b(?:they|them|both|ambas)\b").is_match(clause) {
                            if let Some(ref rp) = recent_line_pair {
                                g.negated_parallel_pairs.insert(rp.clone());
                            }
                        }
                    }
                    continue;
                }

                // on_side: copula required ("from C on side AB" must not add ('C','A','B')).
                for c in regex!(r"(?i:\b)([A-Z])(?i:\s+(?:is\s+(?:a\s+point\s+)?|lies\s+)on\s+(?:side|segment)\s+)([A-Z])([A-Z])\b").captures_iter(clause) {
                    let p = c[1].chars().next().unwrap();
                    let a = c[2].chars().next().unwrap();
                    let b = c[3].chars().next().unwrap();
                    if p != a && p != b && a != b {
                        g.on_side.push((p, a, b));
                    }
                }
                // "which lies between A and B and between C and D" / "M lies between A and B"
                for c in regex!(r"(?i:\b)([A-Z])(?:,\s*(?i:which))?(?i:\s+(?:lies|is)\s+between\s+)([A-Z])(?i:\s+and\s+)([A-Z])\b(?:(?i:\s+and\s+between\s+)([A-Z])(?i:\s+and\s+)([A-Z])\b)?").captures_iter(clause) {
                    let p = c[1].chars().next().unwrap();
                    let a = c[2].chars().next().unwrap();
                    let b = c[3].chars().next().unwrap();
                    if p != a && p != b && a != b {
                        g.on_side.push((p, a, b));
                    }
                    if let (Some(c1), Some(d1)) = (c.get(4), c.get(5)) {
                        let c_ch = c1.as_str().chars().next().unwrap();
                        let d_ch = d1.as_str().chars().next().unwrap();
                        if p != c_ch && p != d_ch && c_ch != d_ch {
                            g.on_side.push((p, c_ch, d_ch));
                        }
                    }
                }
                // "M is the midpoint of AB and the midpoint of CD"
                for c in regex!(r"(?i:\b)([A-Z])(?i:\s+is\s+(?:the|a)\s+midpoint\s+of\s+(?:segment\s+)?)([A-Z])([A-Z])\b(?:(?i:\s+and\s+(?:(?:the|a)\s+midpoint\s+)?of\s+(?:segment\s+)?)([A-Z])([A-Z])\b)?").captures_iter(clause) {
                    let m = c[1].chars().next().unwrap();
                    let a = c[2].chars().next().unwrap();
                    let b = c[3].chars().next().unwrap();
                    if m != a && m != b && a != b {
                        g.midpoints.push((m, a, b));
                        g.on_side.push((m, a, b));
                    }
                    if let (Some(c1), Some(d1)) = (c.get(4), c.get(5)) {
                        let c_ch = c1.as_str().chars().next().unwrap();
                        let d_ch = d1.as_str().chars().next().unwrap();
                        if m != c_ch && m != d_ch && c_ch != d_ch {
                            g.midpoints.push((m, c_ch, d_ch));
                            g.on_side.push((m, c_ch, d_ch));
                        }
                    }
                }
                // perpendiculars
                for c in regex!(r"(?i:\b(?:(?:segment|line|side|ray)\s+)?)([A-Z]{2})(?i:\s+(?:is\s+perpendicular\s+to|⊥)\s+(?:(?:segment|line|side|ray)\s+)?)([A-Z]{2})\b").captures_iter(clause) {
                    let s1 = segment_name(&c[1]);
                    let s2 = segment_name(&c[2]);
                    let c1: Vec<char> = s1.chars().collect();
                    let c2: Vec<char> = s2.chars().collect();
                    if s1 != s2 && c1[0] != c1[1] && c2[0] != c2[1] {
                        g.perps.push((s1, s2));
                    }
                }
                for c in regex!(r"(?i:\b(?:(?:segments|lines|sides|rays)\s+)?)([A-Z]{2})(?i:\s+and\s+(?:(?:segment|line|side|ray)\s+)?)([A-Z]{2})(?i:\s+are\s+perpendicular)\b").captures_iter(clause) {
                    let s1 = segment_name(&c[1]);
                    let s2 = segment_name(&c[2]);
                    let c1: Vec<char> = s1.chars().collect();
                    let c2: Vec<char> = s2.chars().collect();
                    if s1 != s2 && c1[0] != c1[1] && c2[0] != c2[1] {
                        g.perps.push((s1, s2));
                    }
                }
                // adjacent pairs
                for c in regex!(r"(?i:(?:\bangles?\s+|∠\s*))([A-Z]{3}|[A-Z]|\d+)(?i:\s+and\s+(?:angle\s+|∠\s*)?)([A-Z]{3}|[A-Z]|\d+)(?i:\s+are\s+adjacent)\b").captures_iter(clause) {
                    let (ka, kb) = norm_pair(&c[1], &c[2]);
                    if ka != kb {
                        g.adjacent_pairs.insert((ka, kb));
                    }
                }
                // explicit linear pairs
                for c in regex!(r"(?i:(?:\b(?:angles?|ángulos?|angulos?)\s+|∠\s*))([A-Z]{3}|[A-Z]|\d+)(?i:\s+(?:and|y)\s+(?:(?:angle|ángulo|angulo)\s+|∠\s*)?)([A-Z]{3}|[A-Z]|\d+)(?i:\s+(?:form|are|make|forman|son)\s+(?:a\s+|un\s+)?(?:linear\s+pair|par\s+lineal))\b").captures_iter(clause) {
                    let (ka, kb) = norm_pair(&c[1], &c[2]);
                    if ka != kb {
                        g.linear_pairs.insert((ka, kb));
                    }
                }
                // Affirmative parallel line pairs (EN + ES + symbolic ∥).
                let mut push_par = |a: &str, b: &str| {
                    if let Some(pair) = norm_line_pair(a, b) {
                        g.parallel_pairs.insert(pair);
                    }
                };
                for c in regex!(r"(?i:\b(?:lines?|segments?|rays?|sides?)\s+)([A-Z]{2}|[A-Za-z](?:_?\d+)?)(?i:\s+and\s+(?:(?:line|segment|ray|side)\s+)?)([A-Z]{2}|[A-Za-z](?:_?\d+)?)(?i:\s+are\s+parallel)\b").captures_iter(clause) {
                    push_par(&c[1], &c[2]);
                }
                for c in regex!(r"(?i:\b(?:line|segment|ray|side)\s+)([A-Z]{2}|[A-Za-z](?:_?\d+)?)(?i:\s+is\s+parallel\s+to\s+(?:(?:line|segment|ray|side)\s+)?)([A-Z]{2}|[A-Za-z](?:_?\d+)?)\b").captures_iter(clause) {
                    push_par(&c[1], &c[2]);
                }
                for c in regex!(r"\b([A-Z]{2}|[a-z](?:_?\d+)?)(?i:\s+is\s+parallel\s+to\s+(?:(?:line|segment|ray|side)\s+)?)([A-Z]{2}|[A-Za-z](?:_?\d+)?)\b").captures_iter(clause) {
                    push_par(&c[1], &c[2]);
                }
                for c in regex!(r"(?i:\b(?:(?:line|segment|ray|side)\s+)?)([A-Z]{2}|[A-Za-z](?:_?\d+)?)\s*∥\s*(?i:(?:(?:line|segment|ray|side)\s+)?)([A-Z]{2}|[A-Za-z](?:_?\d+)?)\b").captures_iter(clause) {
                    push_par(&c[1], &c[2]);
                }
                for c in regex!(r"(?i:\bparallel\s+(?:lines|segments|rays|sides)\s+)([A-Z]{2}|[A-Za-z](?:_?\d+)?)(?i:\s+and\s+(?:(?:line|segment|ray|side)\s+)?)([A-Z]{2}|[A-Za-z](?:_?\d+)?)\b").captures_iter(clause) {
                    push_par(&c[1], &c[2]);
                }
                for c in regex!(r"(?i:\b(?:rectas|líneas|lineas|segmentos|lados)\s+)([A-Z]{2}|[A-Za-z](?:_?\d+)?)(?i:\s+y\s+(?:(?:recta|línea|linea|segmento|lado)\s+)?)([A-Z]{2}|[A-Za-z](?:_?\d+)?)(?i:\s+son\s+paralel[oa]s)\b").captures_iter(clause) {
                    push_par(&c[1], &c[2]);
                }
                for c in regex!(r"(?i:\b(?:(?:recta|línea|linea|segmento|lado)\s+)?)([A-Z]{2}|[A-Za-z](?:_?\d+)?)(?i:\s+es\s+paralel[oa]\s+a\s+(?:(?:recta|línea|linea|segmento|lado)\s+)?)([A-Z]{2}|[A-Za-z](?:_?\d+)?)\b").captures_iter(clause) {
                    push_par(&c[1], &c[2]);
                }

                // Affirmative transversal crossings.
                let mut push_cross = |t_raw: &str, a_raw: &str, b_raw: &str| {
                    let t = norm_line_name(t_raw);
                    if let Some((l1, l2)) = norm_line_pair(a_raw, b_raw) {
                        if t != l1 && t != l2 {
                            sent_crossings.insert((l1.clone(), l2.clone()));
                            all_crossings.insert((l1, l2));
                        }
                    }
                };
                for c in regex!(r"(?i:\b(?:transversal|line|segment)\s+)([A-Z]{2}|[A-Za-z](?:_?\d+)?)(?i:\s+(?:crosses|intersects|cuts|cruza|corta|interseca)\s+(?:(?:parallel|the|both|las)\s+)*(?:(?:lines|segments|sides|rectas|líneas|lineas)\s+)?)([A-Z]{2}|[A-Za-z](?:_?\d+)?)(?i:\s+(?:and|y)\s+(?:(?:line|segment|side|recta|línea|linea)\s+)?)([A-Z]{2}|[A-Za-z](?:_?\d+)?)\b").captures_iter(clause) {
                    push_cross(&c[1], &c[2], &c[3]);
                }
                for c in regex!(r"(?i:\b(?:transversal|line|segment)\s+)([A-Z]{2}|[A-Za-z](?:_?\d+)?)(?i:\s+(?:crosses|intersects|cuts|cruza|corta|interseca)\s+(?:them|both(?:\s+lines)?|these\s+(?:two\s+)?lines|the\s+(?:two\s+)?(?:parallel\s+)?lines|las\s+dos\s+(?:rectas|líneas|lineas)|ambas(?:\s+(?:rectas|líneas|lineas))?)\b)").captures_iter(clause) {
                    if let Some((ref l1, ref l2)) = recent_line_pair {
                        push_cross(&c[1], l1, l2);
                    }
                }
                for c in regex!(r"(?i:\b(?:(?:parallel\s+)?(?:lines|segments|sides)\s+)?)([A-Z]{2}|[A-Za-z](?:_?\d+)?)(?i:\s+and\s+(?:(?:line|segment|side)\s+)?)([A-Z]{2}|[A-Za-z](?:_?\d+)?)(?i:\s+are\s+(?:crossed|cut|intersected)\s+by\s+(?:(?:transversal|line|segment)\s+)?)([A-Z]{2}|[A-Za-z](?:_?\d+)?)\b").captures_iter(clause) {
                    push_cross(&c[3], &c[1], &c[2]);
                }
                for c in regex!(r"(?i:\b(?:they|both\s+lines|these\s+lines|the\s+(?:two\s+)?(?:parallel\s+)?lines)\s+are\s+(?:crossed|cut|intersected)\s+by\s+(?:(?:transversal|line|segment)\s+)?)([A-Z]{2}|[A-Za-z](?:_?\d+)?)\b").captures_iter(clause) {
                    if let Some((ref l1, ref l2)) = recent_line_pair {
                        push_cross(&c[1], l1, l2);
                    }
                }

                // Corresponding and alternate-interior angle pairs (skip triangle/polygon context).
                if !regex!(r"(?i)\b(?:triangles?|polygons?|parts|sides|triángulos?|polígonos?|partes|lados)\b").is_match(clause) {
                    for c in regex!(r"(?i:(?:\b(?:angles?|ángulos?|angulos?)\s+|∠\s*))([A-Z]{3}|[A-Z]|\d+)(?i:\s+(?:and|y)\s+(?:(?:angle|ángulo|angulo)\s+|∠\s*)?)([A-Z]{3}|[A-Z]|\d+)(?i:\s+(?:are\s+corresponding|son\s+(?:ángulos?\s+)?correspondientes))\b").captures_iter(clause) {
                        let (ka, kb) = norm_pair(&c[1], &c[2]);
                        if ka != kb {
                            sent_corr.push((ka, kb));
                        }
                    }
                    for c in regex!(r"(?i:(?:\b(?:angles?|ángulos?|angulos?)\s+|∠\s*))([A-Z]{3}|[A-Z]|\d+)(?i:\s+(?:and|y)\s+(?:(?:angle|ángulo|angulo)\s+|∠\s*)?)([A-Z]{3}|[A-Z]|\d+)(?i:\s+(?:are\s+alternate\s+interior|son\s+(?:ángulos?\s+)?alternos\s+internos))\b").captures_iter(clause) {
                        let (ka, kb) = norm_pair(&c[1], &c[2]);
                        if ka != kb {
                            sent_alt_int.push((ka, kb));
                        }
                    }
                }
            }

            if sent_crossings.len() == 1 {
                let lp = sent_crossings.iter().next().unwrap().clone();
                for pair in sent_corr {
                    g.corresponding_bindings.entry(pair).or_default().insert(lp.clone());
                }
                for pair in sent_alt_int {
                    g.alt_int_bindings.entry(pair).or_default().insert(lp.clone());
                }
            } else if sent_crossings.is_empty() {
                unbound_corr.extend(sent_corr);
                unbound_alt_int.extend(sent_alt_int);
            }
            // If sent_crossings.len() > 1, leave angle pairs unbound (ambiguous -> look).
        }

        if all_crossings.len() == 1 {
            let lp = all_crossings.iter().next().unwrap().clone();
            for pair in unbound_corr {
                g.corresponding_bindings.entry(pair).or_default().insert(lp.clone());
            }
            for pair in unbound_alt_int {
                g.alt_int_bindings.entry(pair).or_default().insert(lp.clone());
            }
        }
        g
    }

    fn same_ray(&self, v: char, p: char, q: char) -> bool {
        if p == q {
            return true;
        }
        self.on_side.iter().any(|&(m, a, b)| {
            (v == a && ((p == m && q == b) || (p == b && q == m)))
                || (v == b && ((p == m && q == a) || (p == a && q == m)))
        })
    }

    fn opposite_ray(&self, v: char, p: char, q: char) -> bool {
        if p == q {
            return false;
        }
        self.on_side.iter().any(|&(m, a, b)| m == v && ((p == a && q == b) || (p == b && q == a)))
    }

    fn angle_endpoints(key: &str) -> Option<(char, char, char)> {
        let inner = key.strip_prefix('∠')?;
        let c: Vec<char> = inner.chars().collect();
        if c.len() == 3 && c.iter().all(|ch| ch.is_ascii_uppercase()) {
            Some((c[1], c[0], c[2]))
        } else {
            None
        }
    }

    fn verify_same_angle(&self, k1: &str, k2: &str) -> Option<bool> {
        let (v1, a1, b1) = Self::angle_endpoints(k1)?;
        let (v2, a2, b2) = Self::angle_endpoints(k2)?;
        if v1 != v2 {
            return Some(false);
        }
        let m1 = self.same_ray(v1, a1, a2) && self.same_ray(v1, b1, b2);
        let m2 = self.same_ray(v1, a1, b2) && self.same_ray(v1, b1, a2);
        (m1 || m2).then_some(true)
    }

    fn has_shared_vertex(&self, v: char) -> bool {
        let mut rays = BTreeSet::new();
        for &(_, a, b) in &self.on_side {
            if a == v && b != v {
                rays.insert(b);
            } else if b == v && a != v {
                rays.insert(a);
            }
        }
        rays.len() >= 2
    }

    fn verify_vertical_angles(&self, k1: &str, k2: &str) -> Option<bool> {
        let pair = if k1 <= k2 { (k1.to_string(), k2.to_string()) } else { (k2.to_string(), k1.to_string()) };
        if self.adjacent_pairs.contains(&pair) {
            return Some(false);
        }
        let (v1, a1, b1) = Self::angle_endpoints(k1)?;
        let (v2, a2, b2) = Self::angle_endpoints(k2)?;
        if v1 != v2 {
            return Some(false);
        }
        // Sharing a vertex AND a ray endpoint means the angles are adjacent (or identical), never vertical.
        if a1 == a2 || a1 == b2 || b1 == a2 || b1 == b2 {
            return Some(false);
        }
        let ok = (self.opposite_ray(v1, a1, a2) && self.opposite_ray(v1, b1, b2))
            || (self.opposite_ray(v1, a1, b2) && self.opposite_ray(v1, b1, a2));
        ok.then_some(true)
    }

    fn verify_linear_pair(&self, k1: &str, k2: &str) -> Option<bool> {
        let pair = if k1 <= k2 { (k1.to_string(), k2.to_string()) } else { (k2.to_string(), k1.to_string()) };
        if self.linear_pairs.contains(&pair) {
            return Some(true);
        }
        let (v1, a1, b1) = Self::angle_endpoints(k1)?;
        let (v2, a2, b2) = Self::angle_endpoints(k2)?;
        if v1 != v2 {
            return Some(false);
        }
        let ok = (self.same_ray(v1, a1, a2) && self.opposite_ray(v1, b1, b2))
            || (self.same_ray(v1, a1, b2) && self.opposite_ray(v1, b1, a2))
            || (self.same_ray(v1, b1, a2) && self.opposite_ray(v1, a1, b2))
            || (self.same_ray(v1, b1, b2) && self.opposite_ray(v1, a1, a2));
        ok.then_some(true)
    }

    fn verify_midpoint(&self, s1: &str, s2: &str) -> Option<bool> {
        let c1: Vec<char> = s1.chars().collect();
        let c2: Vec<char> = s2.chars().collect();
        if c1.len() != 2 || c2.len() != 2 {
            return None;
        }
        let m = *c1.iter().find(|c| c2.contains(c))?;
        let a = *c1.iter().find(|&&c| c != m)?;
        let b = *c2.iter().find(|&&c| c != m)?;
        let ok = self.midpoints.iter().any(|&(mm, ma, mb)| mm == m && ((ma == a && mb == b) || (ma == b && mb == a)));
        ok.then_some(true)
    }

    fn verify_right_angle(&self, k: &str) -> Option<bool> {
        let (v, a, b) = Self::angle_endpoints(k)?;
        if v == a || v == b || a == b {
            return None;
        }
        let ok = self.perps.iter().any(|(s1, s2)| {
            let involves = |s: &str, p: char| {
                let sc: Vec<char> = s.chars().collect();
                if sc.len() != 2 { return false; }
                let has_v = s.contains(v)
                    || self.on_side.iter().any(|&(m, x, y)| m == v && ((x == sc[0] && y == sc[1]) || (x == sc[1] && y == sc[0])));
                let has_p = s.contains(p)
                    || self.on_side.iter().any(|&(m, x, y)| m == p && ((x == sc[0] && y == sc[1]) || (x == sc[1] && y == sc[0])));
                has_v && has_p
            };
            (involves(s1, a) && involves(s2, b)) || (involves(s1, b) && involves(s2, a))
        });
        ok.then_some(true)
    }

    fn verify_parallel_pair(&self, rtext: &str, k1: &str, k2: &str) -> Option<bool> {
        let pair = if k1 <= k2 { (k1.to_string(), k2.to_string()) } else { (k2.to_string(), k1.to_string()) };
        let bindings = if rtext.contains("corresponding") || rtext.contains("correspondientes") {
            self.corresponding_bindings.get(&pair)?
        } else if rtext.contains("alternate interior") || rtext.contains("alternos internos") {
            self.alt_int_bindings.get(&pair)?
        } else {
            return None;
        };
        if bindings.len() != 1 {
            return None;
        }
        let line_pair = bindings.iter().next()?;
        let ok = self.parallel_pairs.contains(line_pair) && !self.negated_parallel_pairs.contains(line_pair);
        ok.then_some(true)
    }
}

fn verify_figure_fact(
    kind: &str,
    raw_reason: &str,
    t: &Shape,
    geom: Option<&FigureGeom>,
    text_geom: Option<&TextGeom>,
    rows: &[Terms],
) -> Option<bool> {
    let rtext = reason_text(raw_reason);
    // Deductive rules independent of figure geometry come first.
    if kind == "equalAngles" && t.angles.len() == 2 {
        if rtext.contains("right angles") && right_at(&[t.angles[0].clone()], rows) && right_at(&[t.angles[1].clone()], rows) {
            return Some(true);
        }
        if rtext.contains("base angles") || rtext.contains("isosceles") || rtext.contains("angulos de la base") {
            // If ∠B and ∠C are equal, check whether AB = AC is already proved in rows.
            let b_ch = t.angles[0].strip_prefix('∠').filter(|s| s.len() == 1).and_then(|s| s.chars().next());
            let c_ch = t.angles[1].strip_prefix('∠').filter(|s| s.len() == 1).and_then(|s| s.chars().next());
            if let (Some(b), Some(c)) = (b_ch, c_ch) {
                for row in rows {
                    let sh = shape_of(row);
                    if has_form("equalSegments", &sh) {
                        let s0: Vec<char> = sh.segments[0].chars().collect();
                        let s1: Vec<char> = sh.segments[1].chars().collect();
                        let shared: Vec<char> = s0.iter().copied().filter(|ch| s1.contains(ch)).collect();
                        if shared.len() == 1 {
                            let e0 = s0.iter().copied().find(|&ch| ch != shared[0]);
                            let e1 = s1.iter().copied().find(|&ch| ch != shared[0]);
                            if let (Some(e0), Some(e1)) = (e0, e1) {
                                if (e0 == b && e1 == c) || (e0 == c && e1 == b) {
                                    return Some(true);
                                }
                            }
                        }
                    }
                }
            }
        }
        if rtext.contains("vertical") || (rtext.contains("opuestos") && (rtext.contains("vertice") || rtext.contains("vértice"))) {
            if let Some(res) = geom.and_then(|g| g.verify_vertical_angles(t.angles[0], t.angles[1])) {
                return Some(res);
            }
            if let Some(res) = text_geom.and_then(|tg| tg.verify_vertical_angles(t.angles[0], t.angles[1])) {
                return Some(res);
            }
            return None;
        }
        if rtext.contains("corresponding") || rtext.contains("correspondientes") || rtext.contains("alternate interior") || rtext.contains("alternos internos") {
            if let Some(res) = text_geom.and_then(|tg| tg.verify_parallel_pair(&rtext, t.angles[0], t.angles[1])) {
                return Some(res);
            }
            return None;
        }
    }
    match kind {
        "sum180" => {
            if t.angles.len() == 2 && (rtext.contains("linear pair") || rtext.contains("par lineal") || rtext.contains("straight line")) {
                geom.and_then(|g| g.verify_linear_pair(t.angles[0], t.angles[1]))
                    .or_else(|| text_geom.and_then(|tg| tg.verify_linear_pair(t.angles[0], t.angles[1])))
            } else {
                None
            }
        }
        "equalSegments" => (t.segments.len() == 2)
            .then(|| geom.and_then(|g| g.verify_equal_ticks(t.segments[0], t.segments[1])))
            .flatten(),
        "rightAngle" => (t.angles.len() == 1)
            .then(|| {
                geom.and_then(|g| g.verify_right_angle(t.angles[0]))
                    .or_else(|| text_geom.and_then(|tg| tg.verify_right_angle(t.angles[0])))
            })
            .flatten(),
        "midpoint" => (t.segments.len() == 2)
            .then(|| {
                geom.and_then(|g| g.verify_midpoint(t.segments[0], t.segments[1]))
                    .or_else(|| text_geom.and_then(|tg| tg.verify_midpoint(t.segments[0], t.segments[1])))
            })
            .flatten(),
        "angleAddition" if t.angles.len() == 3 => {
            let g = geom?;
            let big = t.angles.iter().copied().find(|k| t.angles.iter().any(|o| o != k && t.terms[*k] != t.terms[*o]))?;
            let parts: Vec<&String> = t.angles.iter().copied().filter(|k| *k != big).collect();
            (parts.len() == 2).then(|| g.verify_angle_addition(parts[0], parts[1], big)).flatten()
        }
        "segmentAddition" if t.segments.len() == 3 => {
            let g = geom?;
            let big = t.segments.iter().copied().find(|k| t.segments.iter().any(|o| o != k && t.terms[*k] != t.terms[*o]))?;
            let parts: Vec<&String> = t.segments.iter().copied().filter(|k| *k != big).collect();
            (parts.len() == 2).then(|| g.verify_segment_addition(parts[0], parts[1], big)).flatten()
        }
        _ => None,
    }
}

fn statements_in_text(lines: &[String]) -> Vec<Statement> {
    let mut out = Vec::new();
    let normalize_prose = |s: &str| -> String {
        let s = regex!(r"(?i:\btriangles?\s+)([A-Z]{3})(?i:\s+(?:is\s+)?congruent\s+to\s+(?:triangle\s+)?)([A-Z]{3})\b")
            .replace_all(s, "△$1 ≅ △$2")
            .into_owned();
        let s = regex!(r"(?i:\btriangles?\s+)([A-Z]{3})(?i:\s+(?:is\s+)?similar\s+to\s+(?:triangle\s+)?)([A-Z]{3})\b")
            .replace_all(&s, "△$1 ∼ △$2")
            .into_owned();
        let s = regex!(r"(?i:(?:\bangles?\s+|∠\s*))([A-Z]{3}|[A-Z]|\d+)(?i:\s+(?:is\s+)?congruent\s+to\s+(?:angle\s+|∠\s*)?)([A-Z]{3}|[A-Z]|\d+)\b")
            .replace_all(&s, "∠$1 ≅ ∠$2")
            .into_owned();
        let s = regex!(r"(?i:\bangles?\s+)([A-Z]{3}|[A-Z]|\d+)\s*=\s*(?i:(?:angle\s+)?)([A-Z]{3}|[A-Z]|\d+)\b")
            .replace_all(&s, "∠$1 = ∠$2")
            .into_owned();
        let s = regex!(r"(?i:(?:\bangle\s+|∠\s*))([A-Z]{3}|[A-Z]|\d+)(?i:\s+is\s+(?:a\s+)?right(?:\s+angle)?\b)")
            .replace_all(&s, "m∠$1 = 90")
            .into_owned();
        let s = regex!(r"(?i:\btriangle\s+)([A-Z])([A-Z])([A-Z])(?i:\s+has\s+a\s+right\s+angle\s+at\s+)([A-Z])\b")
            .replace_all(&s, |c: &regex_lite::Captures| {
                let (a, b, d, v) = (&c[1], &c[2], &c[3], &c[4]);
                if v == a { format!("m∠{b}{a}{d} = 90") }
                else if v == b { format!("m∠{a}{b}{d} = 90") }
                else if v == d { format!("m∠{a}{d}{b} = 90") }
                else { c[0].to_string() }
            })
            .into_owned();
        let s = regex!(r"(?i:\b(?:segment\s+)?)([A-Z]{2})(?i:\s+(?:is\s+)?congruent\s+to\s+(?:segment\s+)?)([A-Z]{2})\b")
            .replace_all(&s, "$1 ≅ $2")
            .into_owned();
        let s = regex!(r"(?i:(?:\bangle\s+|∠\s*))([A-Z]{3}|[A-Z]|\d+)(?i:\s+(?:is\s+)?)(\d+(?:\.\d+)?)(?i:\s*(?:degrees|°))")
            .replace_all(&s, "m∠$1 = $2")
            .into_owned();
        s
    };
    let mut push_piece = |piece: &str| {
        let trimmed = piece.trim();
        if trimmed.is_empty() {
            return;
        }
        let st = read_statement(trimmed);
        if !matches!(st, Statement::Words { .. }) {
            out.push(st);
        }
    };
    for raw in lines {
        let normalized = normalize_geom_text(raw);
        for (sent, is_question) in split_sentences(&normalized) {
            let (body, had_goal) = strip_goal_clause(sent);
            if is_question || is_non_affirmative_sentence(body, had_goal) {
                continue;
            }
            for clause in split_clauses(body) {
                if has_negation(clause, had_goal) {
                    continue;
                }
                let normed = normalize_prose(clause);
                for chunk in regex!(r"(?i)\band\b").split(&normed) {
                    let chunk = chunk.trim();
                    if chunk.is_empty() {
                        continue;
                    }
                    push_piece(chunk);
                    for m in regex!(r"(?:△\s*[A-Z]{3}\s*[≅∼]\s*△\s*[A-Z]{3}|m?\s*∠\s*(?:[A-Z]{3}|[A-Z]|\d+)\s*[=≅]\s*(?:m?\s*∠\s*(?:[A-Z]{3}|[A-Z]|\d+)|\d+(?:\.\d+)?)|[A-Z]{2}\s*[=≅]\s*(?:[A-Z]{2}|\d+(?:\.\d+)?))").find_iter(chunk) {
                        push_piece(m.as_str());
                    }
                    for c in regex!(r"(?:^|\s)(-?[0-9a-z()]+(?:\s*[+\-*/^]\s*[0-9a-z()]+)*\s*=\s*-?[0-9a-z()]+(?:\s*[+\-*/^]\s*[0-9a-z()]+)*)").captures_iter(chunk) {
                        push_piece(&c[1]);
                    }
                }
            }
        }
    }
    out
}

fn given_stated(stmt: &Statement, raw_reason: &str, stated: &[Statement], geom: Option<&FigureGeom>) -> bool {
    let lower_reason = raw_reason.to_lowercase();
    if lower_reason.contains("inductive") || lower_reason.contains("induction") || lower_reason.contains("inducción") || lower_reason.contains("induccion") {
        return true;
    }
    match stmt {
        Statement::Words { .. } => true,
        Statement::Triangles { same, a, b, .. } => stated.iter().any(|s| matches!(
            s,
            Statement::Triangles { same: ss, a: sa, b: sb, .. }
                if ss == same && ((sa == a && sb == b) || (sa == b && sb == a))
        )),
        Statement::Equal { terms, .. } => {
            if stated.iter().any(|s| matches!(s, Statement::Equal { terms: st, .. } if same_equation(terms, st))) {
                return true;
            }
            let shape = shape_of(terms);
            if has_form("equalSegments", &shape) && geom.is_some_and(|g| g.verify_equal_ticks(shape.segments[0], shape.segments[1]) == Some(true)) {
                return true;
            }
            if has_form("rightAngle", &shape) && geom.is_some_and(|g| g.verify_right_angle(shape.angles[0]) == Some(true)) {
                return true;
            }
            false
        }
    }
}

fn single_angle_key(terms: &Terms) -> Option<String> {
    if terms.len() == 1 {
        let (k, v) = terms.iter().next()?;
        if k.starts_with('∠') && *v == r(1) {
            return Some(k.clone());
        }
    }
    None
}

fn angle_vertex(key: &str) -> Option<char> {
    let inner = key.strip_prefix('∠')?;
    let chars: Vec<char> = inner.chars().collect();
    match chars.len() {
        1 if chars[0].is_ascii_uppercase() => Some(chars[0]),
        3 if chars.iter().all(|c| c.is_ascii_uppercase()) => Some(chars[1]),
        _ => None,
    }
}

pub fn proof_check_with_context(
    proof: &JsonValue,
    prove: Option<&JsonValue>,
    text: Option<&[String]>,
    figure: Option<&JsonValue>,
) -> (Vec<String>, Vec<String>) {
    let (mut notes, mut doubts) = (Vec::new(), Vec::new());
    let lines: Vec<(&JsonValue, &JsonValue)> = match proof {
        JsonValue::Array(items) => items
            .iter()
            .filter_map(|line| match line {
                JsonValue::Array(pair) if pair.len() >= 2 => Some((&pair[0], &pair[1])),
                _ => None,
            })
            .collect(),
        _ => Vec::new(),
    };
    let geom = FigureGeom::from_figure(figure);
    let text_geom = text.map(TextGeom::from_text);
    let stated = text.map(statements_in_text);
    let goal = prove.map(|p| read_statement(&proof_words(p)));
    let mut rows: Vec<Terms> = Vec::new();
    let mut premises: Vec<(Terms, Terms, Terms)> = Vec::new();
    let mut seen_writings: Vec<String> = Vec::new();
    let mut triangles: Vec<(char, String, String)> = Vec::new();
    let mut shared_single_angles: BTreeSet<String> = BTreeSet::new();
    let (mut unread, mut free, mut ratios, mut pythagorean) = (Vec::new(), Vec::new(), Vec::new(), Vec::new());
    let (mut unverified_figure, mut unstated_given, mut unverified_shared) = (Vec::new(), Vec::new(), Vec::new());
    for (n, (statement_raw, reason_raw)) in lines.iter().enumerate() {
        let statement = read_statement(&proof_words(statement_raw));
        let cur_compact = compact_statement(statement.text());
        let kind = reason_kind(reason_raw);
        let reason = proof_words(reason_raw);
        let said = format!("Line {} of the proof, {} ({reason}), ", n + 1, statement.text());
        if kind.is_empty() {
            free.push(n + 1);
        }
        if kind == "given" {
            if let Some(goal) = goal.as_ref() {
                let has_later_symmetric = lines[n + 1..].iter().any(|(_, r)| reason_kind(r) == "symmetric");
                let has_later_rewrite = lines[n + 1..].iter().any(|(_, r)| reason_kind(r) == "rewrite");
                if assumes_goal(&statement, goal, lines.len() == 1, has_later_symmetric, has_later_rewrite) {
                    notes.push(format!("{said}assumes what is to be proved ({}) as Given.", goal.text()));
                    continue;
                }
            }
        }
        match &statement {
            Statement::Words { .. } => {
                if !kind.is_empty() && kind != "given" {
                    unread.push(n + 1);
                }
            }
            Statement::Triangles { same, a, b, .. } => {
                if kind == "given" {
                    if let Some(ref stated_list) = stated {
                        if !given_stated(&statement, &reason, stated_list, geom.as_ref()) {
                            unstated_given.push(n + 1);
                        }
                    }
                    triangles.push((*same, a.clone(), b.clone()));
                    continue;
                }
                if kind == "symmetric" {
                    let has_swapped = triangles.iter().any(|(s, x, y)| *s == *same && x == b && y == a);
                    let already_seen = triangles.iter().any(|(s, x, y)| *s == *same && x == a && y == b);
                    if !has_swapped {
                        notes.push(format!("{said}does not follow from a line before it by {reason}."));
                        continue;
                    }
                    if already_seen {
                        notes.push(format!("{said}returns to an earlier statement; omit redundant round trips."));
                        continue;
                    }
                    triangles.push((*same, a.clone(), b.clone()));
                    continue;
                }
                let congruent = *same == '≅';
                let rule: &[&str] = if congruent { &["SSS", "SAS", "ASA", "AAS", "HL"] } else { &["AA"] };
                // Similar by SSS or SAS is a matter of sides in proportion, which the kit does not read.
                if !congruent && (kind == "SSS" || kind == "SAS") {
                    ratios.push(n + 1);
                    triangles.push((*same, a.clone(), b.clone()));
                    continue;
                }
                if kind == "SSA" {
                    notes.push(format!("{said}does not follow: two sides and an angle not between them do not make two triangles congruent."));
                    continue;
                }
                if !kind.is_empty() && !rule.contains(&kind) {
                    notes.push(format!(
                        "{said}says two triangles are {}, which {} can show, and {reason} cannot.",
                        if congruent { "congruent" } else { "similar" },
                        rule.join(", ")
                    ));
                    continue;
                }
                if !kind.is_empty() && !congruent_by_with_shared(kind, a, b, &rows, &shared_single_angles) {
                    notes.push(format!(
                        "{said}does not follow: {kind} needs {} in the lines before it, each pair in the order △{a} and △{b} name their corners.",
                        rule_says(kind)
                    ));
                    continue;
                }
                if !kind.is_empty()
                    && !shared_single_angles.is_empty()
                    && !congruent_by_with_shared(kind, a, b, &rows, &BTreeSet::new())
                {
                    let mut ray_mismatch = false;
                    for i in 0..3 {
                        let pa = triangle_part(a, i, None);
                        let pb = triangle_part(b, i, None);
                        if pa[1] == pb[1]
                            && shared_single_angles.contains(&pa[1])
                            && pa[0] != pb[0]
                            && !follows_from(&difference_of(&pa[0], &pb[0]), &rows)
                        {
                            let verified = geom
                                .as_ref()
                                .and_then(|g| g.verify_same_angle(&pa[0], &pb[0]))
                                .or_else(|| text_geom.as_ref().and_then(|tg| tg.verify_same_angle(&pa[0], &pb[0])));
                            match verified {
                                Some(true) => {}
                                Some(false) => {
                                    notes.push(format!(
                                        "{said}does not follow: the shared angle {} and {} do not share the same rays in the figure.",
                                        pa[0], pb[0]
                                    ));
                                    ray_mismatch = true;
                                    break;
                                }
                                None => {
                                    if !unverified_shared.contains(&(n + 1)) {
                                        unverified_shared.push(n + 1);
                                    }
                                }
                            }
                        }
                    }
                    if ray_mismatch {
                        continue;
                    }
                }
                triangles.push((*same, a.clone(), b.clone()));
            }
            Statement::Equal { terms, left, right, .. } => {
                let t = shape_of(terms);
                if kind == "CPCTC" {
                    let corresponds = triangles.iter().filter(|(same, _, _)| *same == '≅').any(|(_, a, b)| {
                        [(0, None), (1, None), (2, None), (0, Some(1)), (1, Some(2)), (2, Some(0))].iter().any(|(i, j)| {
                            let (x, y) = (triangle_part(a, *i, *j), triangle_part(b, *i, *j));
                            x.iter().any(|p| y.iter().any(|q| p != q && same_equation(terms, &difference_of(p, q))))
                        })
                    });
                    if !corresponds {
                        notes.push(format!("{said}is not a pair of parts that correspond in two triangles the proof has shown congruent."));
                        continue;
                    }
                } else if kind == "similarSides" {
                    let sides = [(0usize, 1usize), (1, 2), (2, 0)];
                    let prop_ok = triangles.iter().filter(|(same, _, _)| *same == '∼').any(|(_, a, b)| {
                        for &(i1, j1) in &sides {
                            let s1 = &triangle_part(a, i1, Some(j1))[0];
                            let t1 = &triangle_part(b, i1, Some(j1))[0];
                            for &(i2, j2) in &sides {
                                if (i1, j1) == (i2, j2) { continue; }
                                let s2 = &triangle_part(a, i2, Some(j2))[0];
                                let t2 = &triangle_part(b, i2, Some(j2))[0];
                                let lhs = term_mul(&one(s1, r(1)), &one(t2, r(1)));
                                let rhs = term_mul(&one(s2, r(1)), &one(t1, r(1)));
                                let rel = term_add(&lhs, &rhs, &r(-1));
                                if same_equation(terms, &rel) {
                                    return true;
                                }
                            }
                        }
                        false
                    });
                    if !prop_ok {
                        notes.push(format!("{said}does not follow: sides are not a valid proportion of corresponding sides in similar triangles proved earlier."));
                        continue;
                    }
                } else if kind == "pythagorean" {
                    if !has_pythagorean_form(&t) {
                        notes.push(format!("{said}does not have the form that reason gives: the sum of the squares of two sides equal to the square of the third."));
                        continue;
                    }
                    pythagorean.push(n + 1);
                } else if kind == "addition" || kind == "subtraction" {
                    if !additive_follows(kind == "addition", &reason, left, right, terms, &premises) {
                        notes.push(format!("{said}does not follow from a line before it by {reason}."));
                        continue;
                    }
                } else if kind == "multiplication" || kind == "division" {
                    if !multiplicative_follows(kind == "division", &reason, left, right, terms, &premises) {
                        notes.push(format!("{said}does not follow from a line before it by {reason}."));
                        continue;
                    }
                } else if kind == "symmetric" {
                    let sym_ok = premises
                        .iter()
                        .find(|(pl, pr, _)| left == pr && right == pl)
                        .is_some_and(|(_, _, pt)| certify_terms_linear_combination(&[pt], &[r(-1)], terms));
                    if !sym_ok {
                        notes.push(format!("{said}does not follow from a line before it by {reason}."));
                        continue;
                    }
                } else if kind == "transitive" {
                    let trans_ok = transitive_witness(&premises, left, right).is_some_and(|path| {
                        let edge_terms: Vec<&Terms> = path.iter().map(|(idx, _)| &premises[*idx].2).collect();
                        let weights: Vec<Rational> = path.iter().map(|(_, w)| w.clone()).collect();
                        certify_terms_linear_combination(&edge_terms, &weights, terms)
                    });
                    if !trans_ok {
                        notes.push(format!("{said}does not follow from the lines before it by {reason}."));
                        continue;
                    }
                } else if kind == "substitution" {
                    // Accept simplification on both sides, but exclude rescaling a single equation.
                    let identity = terms.is_empty() && !left.is_empty();
                    let ok = if identity {
                        certify_terms_linear_combination(&[], &[], terms)
                    } else {
                        rows.len() >= 2 && !rows.iter().any(|row| same_equation(terms, row)) && follows_from(terms, &rows)
                    };
                    if !ok {
                        notes.push(format!("{said}does not follow from the lines before it."));
                        continue;
                    }
                } else if kind == "rewrite" {
                    let rewrite_ok = if left == right && !left.is_empty() {
                        certify_terms_linear_combination(&[], &[], terms)
                    } else {
                        premises
                            .iter()
                            .find(|(pl, pr, _)| left == pl && right == pr)
                            .is_some_and(|(_, _, pt)| certify_terms_linear_combination(&[pt], &[r(1)], terms))
                    };
                    if !rewrite_ok {
                        notes.push(format!("{said}does not follow from a line before it by {reason}."));
                        continue;
                    }
                    // Pedagogical/policy check R1 (strictly distinct from inference soundness).
                    if seen_writings.contains(&cur_compact) {
                        notes.push(format!("{said}does not change the equation; omit no-op or repeated rewrites."));
                        continue;
                    }
                } else if kind == "congruenceDef" {
                    let cong_ok = (has_form("equalAngles", &t) || has_form("equalSegments", &t))
                        && premises
                            .iter()
                            .find_map(|(_, _, pt)| same_equation_ratio(terms, pt).map(|k| (pt, k)))
                            .is_some_and(|(pt, k)| certify_terms_linear_combination(&[pt], &[k], terms));
                    if !cong_ok {
                        notes.push(format!("{said}does not follow from a line before it by {reason}."));
                        continue;
                    }
                } else if kind == "algebra" {
                    if !follows_from(terms, &rows) {
                        notes.push(format!("{said}does not follow from the lines before it."));
                        continue;
                    }
                } else if kind == "reflexive" {
                    let la = single_angle_key(left);
                    let ra = single_angle_key(right);
                    if let (Some(lk), Some(rk)) = (la, ra) {
                        if lk == rk {
                            if lk.chars().count() == 2 {
                                shared_single_angles.insert(lk.clone());
                                let v_opt = angle_vertex(&lk);
                                let verified_by_text = v_opt.is_some_and(|v| text_geom.as_ref().is_some_and(|tg| tg.has_shared_vertex(v)));
                                if !verified_by_text {
                                    unverified_shared.push(n + 1);
                                }
                            }
                        } else if angle_vertex(&lk).is_some() && angle_vertex(&lk) == angle_vertex(&rk) {
                            let verified = geom
                                .as_ref()
                                .and_then(|g| g.verify_same_angle(&lk, &rk))
                                .or_else(|| text_geom.as_ref().and_then(|tg| tg.verify_same_angle(&lk, &rk)));
                            match verified {
                                Some(true) => {}
                                Some(false) | None => {
                                    notes.push(format!("{said}does not have the form that reason gives: the two angles are not shown to share the same rays."));
                                    continue;
                                }
                            }
                        } else {
                            notes.push(format!("{said}does not have the form that reason gives: {}.", form_says(kind)));
                            continue;
                        }
                    } else if !has_form(kind, &t) {
                        notes.push(format!("{said}does not have the form that reason gives: {}.", form_says(kind)));
                        continue;
                    }
                } else if FORMS.contains(&kind) {
                    if !has_form(kind, &t) {
                        notes.push(format!("{said}does not have the form that reason gives: {}.", form_says(kind)));
                        continue;
                    }
                    match verify_figure_fact(kind, &reason, &t, geom.as_ref(), text_geom.as_ref(), &rows) {
                        Some(true) => {}
                        Some(false) => {
                            notes.push(format!("{said}does not match the figure: the drawing does not satisfy {reason}."));
                            continue;
                        }
                        None => {
                            if !follows_from(terms, &rows) {
                                unverified_figure.push(n + 1);
                            }
                        }
                    }
                } else if kind == "given" {
                    if let Some(ref stated_list) = stated {
                        if !given_stated(&statement, &reason, stated_list, geom.as_ref()) {
                            unstated_given.push(n + 1);
                        }
                    }
                } else if !kind.is_empty() && kind != "given" {
                    notes.push(format!("{said}is an equation, and {reason} shows two triangles congruent or similar."));
                    continue;
                }
                // Pedagogical/policy check R2 (strictly distinct from inference soundness).
                if matches!(kind, "addition" | "subtraction" | "multiplication" | "division" | "symmetric" | "algebra")
                    && premises.iter().any(|(pl, pr, _)| pl == left && pr == right)
                {
                    notes.push(format!("{said}returns to an earlier equation; omit redundant round trips."));
                    continue;
                }
                rows.push(terms.clone());
                premises.push((left.clone(), right.clone(), terms.clone()));
                seen_writings.push(cur_compact);
            }
        }
    }
    if lines.is_empty() {
        return (notes, doubts);
    }
    let many = |list: &[usize]| list.len() > 1;
    if !free.is_empty() {
        doubts.push(format!(
            "The kit does not know the reason{} on line{}{} of the proof, so {} not checked. Read {}, or give a reason the kit knows.",
            if many(&free) { "s" } else { "" },
            if many(&free) { "s " } else { " " },
            lines_named(&free),
            if many(&free) { "those lines are" } else { "that line is" },
            if many(&free) { "them" } else { "it" }
        ));
    }
    if !ratios.is_empty() {
        doubts.push(format!(
            "Line{}{} of the proof show{} triangles similar by sides in proportion, which the kit does not read, so {} not checked. Read {}.",
            if many(&ratios) { "s " } else { " " },
            lines_named(&ratios),
            if many(&ratios) { "" } else { "s" },
            if many(&ratios) { "they are" } else { "it is" },
            if many(&ratios) { "them" } else { "it" }
        ));
    }
    if !pythagorean.is_empty() {
        doubts.push(format!(
            "Line{}{} of the proof use{} the Pythagorean theorem, which needs a right triangle the kit does not read, so {} not checked. Read {}.",
            if many(&pythagorean) { "s " } else { " " },
            lines_named(&pythagorean),
            if many(&pythagorean) { "" } else { "s" },
            if many(&pythagorean) { "they are" } else { "it is" },
            if many(&pythagorean) { "them" } else { "it" }
        ));
    }
    if !unread.is_empty() {
        doubts.push(format!(
            "Line{}{} of the proof {} the kit does not read, an equation or two triangles, so {} not checked. Read {}.",
            if many(&unread) { "s " } else { " " },
            lines_named(&unread),
            if many(&unread) { "are statements" } else { "is a statement" },
            if many(&unread) { "they are" } else { "it is" },
            if many(&unread) { "them" } else { "it" }
        ));
    }
    if !unstated_given.is_empty() {
        doubts.push(format!(
            "Line{}{} of the proof {} a Given premise not found in the problem text or figure markings, so {} not verified. Read {}.",
            if many(&unstated_given) { "s " } else { " " },
            lines_named(&unstated_given),
            if many(&unstated_given) { "state" } else { "states" },
            if many(&unstated_given) { "they are" } else { "it is" },
            if many(&unstated_given) { "them" } else { "it" }
        ));
    }
    if !unverified_figure.is_empty() {
        doubts.push(format!(
            "Line{}{} of the proof {} on a figure fact the kit cannot verify from the figure geometry, so {} not checked against the drawing. Read {}.",
            if many(&unverified_figure) { "s " } else { " " },
            lines_named(&unverified_figure),
            if many(&unverified_figure) { "rely" } else { "relies" },
            if many(&unverified_figure) { "they are" } else { "it is" },
            if many(&unverified_figure) { "them" } else { "it" }
        ));
    }
    if !unverified_shared.is_empty() {
        doubts.push(format!(
            "Line{}{} of the proof {} a shared angle without figure verification that the rays coincide, so {} not checked against the drawing. Read {}.",
            if many(&unverified_shared) { "s " } else { " " },
            lines_named(&unverified_shared),
            if many(&unverified_shared) { "claim" } else { "claims" },
            if many(&unverified_shared) { "they are" } else { "it is" },
            if many(&unverified_shared) { "them" } else { "it" }
        ));
    }
    if let Some(goal) = goal {
        if lines.iter().all(|(_, reason_raw)| reason_kind(reason_raw) == "given") && notes.is_empty() {
            notes.push("The proof only lists Given statements and derives nothing.".into());
        }
        let last = read_statement(&proof_words(lines[lines.len() - 1].0));
        let same = match (&goal, &last) {
            (Statement::Triangles { same: gs, a: ga, b: gb, .. }, Statement::Triangles { same: ls, a: la, b: lb, .. }) => {
                ls == gs && ((la == ga && lb == gb) || (la == gb && lb == ga))
            }
            (Statement::Triangles { .. }, _) => false,
            (Statement::Equal { terms: gt, left: gl, right: gr, .. }, Statement::Equal { terms: lt, left: ll, .. }) => {
                let none = |t: &Terms| t.is_empty();
                same_equation(lt, gt)
                    || (none(lt) && none(gt) && (none(&term_add(ll, gl, &r(-1))) || none(&term_add(ll, gr, &r(-1)))))
            }
            (Statement::Equal { .. }, _) => false,
            _ => proof_text(goal.text()) == proof_text(last.text()),
        };
        // Equivalence permits rearrangement in general, but an explicit
        // isolated goal (x = 1) must actually be reached in the last row.
        let finished = goal.text().chars().find(char::is_ascii_alphabetic).is_none_or(|x| {
            !math_engine_core::linear::isolated(goal.text(), x) || math_engine_core::linear::isolated(last.text(), x)
        });
        if !same || !finished {
            notes.push(format!("The proof ends with {}, and what it is to prove is {}.", last.text(), goal.text()));
        }
    }
    (notes, doubts)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn a_proof_is_read_line_by_line() {
        let proof = json!([
            ["m∠1 + m∠2 = 180", "Linear pair"],
            ["m∠2 + m∠3 = 180", "Linear pair"],
            ["m∠1 + m∠2 = m∠2 + m∠3", "Substitution"],
            ["m∠1 = m∠3", "Subtraction property of equality"]
        ]);
        let (notes, doubts) = proof_check(&proof, Some(&json!("∠1 ≅ ∠3")));
        assert!(notes.is_empty(), "{notes:?}");
        assert!(doubts.iter().any(|d| d.contains("figure geometry")), "{doubts:?}");

        let wrong = json!([["m∠1 + m∠2 = 90", "Linear pair"], ["m∠1 = m∠3", "Substitution"]]);
        let (notes, _) = proof_check(&wrong, Some(&json!("∠1 ≅ ∠3")));
        assert!(notes[0].contains("does not have the form that reason gives: two angles that add to 180"), "{notes:?}");
        assert!(notes[1].contains("does not follow from the lines before it"), "{notes:?}");

        let triangles = json!([
            ["AB = DE", "Given"], ["BC = EF", "Given"], ["∠B = ∠E", "Given"],
            ["△ABC ≅ △DEF", "SAS"], ["AC = DF", "CPCTC"]
        ]);
        let (notes, doubts) = proof_check(&triangles, Some(&json!("\\(\\overline{AC} \\cong \\overline{DF}\\)")));
        assert!(notes.is_empty() && doubts.is_empty(), "{notes:?} {doubts:?}");
        let ssa = json!([["AB = DE", "Given"], ["△ABC ≅ △DEF", "SSA"]]);
        assert!(proof_check(&ssa, None).0[0].contains("do not make two triangles congruent"));
        let unknown = json!([["AB = DE", "Because I said so"]]);
        assert!(proof_check(&unknown, None).1[0].starts_with("The kit does not know the reason on line 1"));
    }

    fn pack_with_proof(proof_toml: &str, prove: &str) -> crate::PackCheckReport {
        let toml_src = format!(
            r#"
langs = ["en"]

[[problem]]
id = "p1"
text = {{ en = "Given 2x = 6, prove {prove}." }}
prove = {prove:?}
proof = {proof_toml}
"#
        );
        crate::check_pack(&crate::tests::pack_of(&toml_src).unwrap())
    }

    #[test]
    fn pack_checker_rejects_mismatched_elementary_property_and_pythagorean() {
        for (proof_toml, expect_ok) in [
            (r#"[["2x = 6", "Given"], ["x = 3", "Subtraction Property of Equality"]]"#, false),
            (r#"[["2x = 6", "Given"], ["x = 3", "Pythagorean Theorem"]]"#, false),
            (r#"[["2x = 6", "Given"], ["x = 3", "Division Property of Equality"]]"#, true),
        ] {
            let report = pack_with_proof(proof_toml, "x = 3");
            assert_eq!(report.ok, expect_ok, "{proof_toml}: {report:#?}");
            assert_eq!(report.results[0].ok, expect_ok, "{proof_toml}: {report:#?}");
            assert_eq!(report.results[0].errors.is_empty(), expect_ok, "{proof_toml}: {report:#?}");
            assert!(report.results[0].doubts.is_empty(), "{proof_toml}: {report:#?}");
        }

        let rejected_cases: &[&[(&str, &str)]] = &[
            &[("2x + 3 = 11", "Given"), ("2x = 8", "Division Property of Equality")],
            &[("2x + 3 = 11", "Given"), ("2x = 8", "Multiplication Property of Equality")],
            &[("2x + 3 = 11", "Given"), ("x = 4", "Division Property of Equality")],
            &[("2x + 3 = 11", "Given"), ("x = 4", "Subtraction Property of Equality")],
            &[("2x = 6", "Given"), ("x = 3", "Addition Property of Equality")],
            &[("2x = 6", "Given"), ("x = 3", "Symmetric Property of Equality")],
            &[("2x = 6", "Given"), ("x = 3", "Transitive Property of Equality")],
            &[("2x = 6", "Given"), ("x = 3", "Substitution")],
            &[("2x = 6", "Given"), ("x = 3", "Distributive Property")],
            &[("2x = 6", "Given"), ("x = 3", "Simplify")],
            &[("2x = 6", "Given"), ("x = 3", "Combine like terms")],
            &[("2x = 6", "Given"), ("x = 3", "Definition of congruence")],
            &[("2x = 6", "Given"), ("x = 3", "Propiedad de la resta")],
            &[("2x = 6", "Given"), ("x = 3", "Teorema de Pitágoras")],
            &[("2x = 6", "Given"), ("2x = 6", "Division Property of Equality")],
            &[("2x = 6", "Given"), ("2x = 6", "Subtraction Property of Equality")],
            &[("2(x + 1) = 6", "Given"), ("2x + 2 = 6", "Division Property of Equality")],
            &[("2(x + 1) = 6", "Given"), ("2x + 2 = 6", "Subtraction Property of Equality")],
            &[("2x = 6", "Given"), ("0 = 0", "Multiplication Property of Equality")],
            &[("2x^2 = 6x", "Given"), ("2x = 6", "Division Property of Equality")],
            &[("2x = 6", "Given"), ("x = 3", "Division Property of Equality (by 0)")],
            &[("2x = 6", "Given"), ("x = 3", "Division Property of Equality (by 3)")],
            &[("2x = 6", "Given"), ("x = 3", "Division Property of Equality (by x)")],
            &[("2x = 6", "Given"), ("x = 3", "Division Property of Equality (by 2x)")],
            &[("2x = 6", "Given"), ("x = 3", "Division Property of Equality (by 2 / 3)")],
            &[("2x = 6", "Given"), ("x = 3", "Multiplication Property of Equality (by 0)")],
            &[("a + b = c", "Pythagorean Theorem")],
        ];
        for case in rejected_cases {
            let proof = JsonValue::Array(case.iter().map(|(s, r)| json!([s, r])).collect());
            let (notes, doubts) = proof_check(&proof, None);
            assert!(!notes.is_empty(), "expected rejection for {case:?}, got notes={notes:?} doubts={doubts:?}");
            assert!(doubts.is_empty(), "expected explicit rejection without unknown-reason doubt for {case:?}: {doubts:?}");
        }
    }

    #[test]
    fn preserves_valid_algebra_and_geometry_proofs() {
        type Case<'a> = (&'a [(&'a str, &'a str)], Option<&'a str>);
        let valid_cases: &[Case] = &[
            (
                &[
                    ("3x - 2 = x + 6", "Given"),
                    ("2x - 2 = 6", "Subtraction Property of Equality"),
                    ("2x = 8", "Addition Property of Equality"),
                    ("x = 4", "Division Property of Equality"),
                ],
                Some("x = 4"),
            ),
            (
                &[
                    ("-2x + 4 = 10", "Given"),
                    ("-2x = 6", "Subtraction Property of Equality"),
                    ("x = -3", "Division Property of Equality"),
                ],
                Some("x = -3"),
            ),
            (&[("-x = 5", "Given"), ("x = -5", "Multiplication Property of Equality")], Some("x = -5")),
            (
                &[
                    ("2x + 3 = 11", "Given"),
                    ("2x = 8", "Addition Property of Equality"),
                    ("x = 4", "Multiplication Property of Equality"),
                ],
                Some("x = 4"),
            ),
            (&[("2x = 0", "Given"), ("x = 0", "Division Property of Equality")], Some("x = 0")),
            (
                &[
                    ("2(x + 3) = 10", "Given"),
                    ("2x + 6 = 10", "Distributive Property"),
                    ("2x = 4", "Subtraction Property of Equality"),
                    ("x = 2", "Division Property of Equality"),
                    ("2 = x", "Symmetric Property of Equality"),
                ],
                Some("x = 2"),
            ),
            (
                &[
                    ("AB = CD", "Given"),
                    ("CD = EF", "Given"),
                    ("AB = EF", "Transitive Property of Equality"),
                ],
                Some("AB = EF"),
            ),
            (
                &[
                    ("AB = CD", "Given"),
                    ("EF = GH", "Given"),
                    ("AB + EF = CD + GH", "Addition Property of Equality"),
                ],
                Some("AB + EF = CD + GH"),
            ),
            (&[("∠1 ≅ ∠2", "Given"), ("m∠1 = m∠2", "Definition of congruent angles")], Some("m∠1 = m∠2")),
            (&[("2x = 6", "Dado"), ("x = 3", "Propiedad de la división")], Some("x = 3")),
        ];
        for (case, prove) in valid_cases {
            let proof = JsonValue::Array(case.iter().map(|(s, r)| json!([s, r])).collect());
            let goal = prove.map(|p| json!(p));
            let (notes, doubts) = proof_check(&proof, goal.as_ref());
            assert!(notes.is_empty() && doubts.is_empty(), "{case:?}: notes={notes:?} doubts={doubts:?}");
        }

        // Figure-dependent lines without a figure stay valid algebraically, with an explicit figure-verification doubt.
        let figureless = json!([
            ["m∠ABD + m∠DBC = m∠ABC", "Angle Addition Postulate"],
            ["AM = MB", "Definition of midpoint"],
            ["m∠1 = m∠2", "Vertical angles"],
        ]);
        let (notes, doubts) = proof_check(&figureless, None);
        assert!(notes.is_empty(), "{notes:?}");
        assert!(doubts.iter().any(|d| d.contains("figure geometry")), "{doubts:?}");

        // Pythagorean geometry statements remain subject to manual review (no right-triangle verification).
        let pyth_geom = json!([
            ["a^2 + b^2 = c^2", "Pythagorean Theorem"],
            ["a = 3", "Given"],
            ["b = 4", "Given"],
            ["25 = c^2", "Substitution"]
        ]);
        let (notes, doubts) = proof_check(&pyth_geom, Some(&json!("c^2 = 25")));
        assert!(notes.is_empty(), "{notes:?}");
        assert_eq!(doubts.len(), 1, "expected manual review doubt for line 1: {doubts:?}");
    }

    #[test]
    fn rejects_circular_givens_noop_rewrites_and_round_trips() {
        type Case<'a> = (&'a [(&'a str, &'a str)], Option<&'a str>);
        let rejected: &[Case] = &[
            (&[("x = 4", "Given")], Some("x = 4")),
            (&[("4 = x", "Given")], Some("x = 4")),
            (&[("x = 8/2", "Given")], Some("x = 4")),
            (&[("x = 4.0", "Given")], Some("x = 4")),
            (&[("x + 0 = 4", "Given")], Some("x = 4")),
            (&[("1x = 4", "Given")], Some("x = 4")),
            (&[("(x) = (4)", "Given")], Some("x = 4")),
            (&[("m∠1 = m∠3", "Given")], Some("∠1 ≅ ∠3")),
            (&[("m∠1 = m∠3", "Given")], Some("m∠1 = m∠3")),
            (&[("△ABC ≅ △DEF", "Given")], Some("△ABC ≅ △DEF")),
            (&[("△DEF ≅ △ABC", "Given")], Some("△ABC ≅ △DEF")),
            (&[("Every square is a rectangle", "Given")], Some("Every square is a rectangle")),
            (
                &[
                    ("2x + 3 = 11", "Given"),
                    ("x = 4", "Given"),
                ],
                Some("x = 4"),
            ),
            (
                &[
                    ("x = 4", "Given"),
                    ("2x = 8", "Multiplication by 2"),
                    ("2x + 3 = 11", "Addition by 3"),
                    ("2x = 8", "Subtraction by 3"),
                    ("x = 4", "Division by 2"),
                ],
                Some("x = 4"),
            ),
            (
                &[("2x + 3 = 11", "Given"), ("2x = 8", "Given")],
                Some("2x = 8"),
            ),
            (
                &[
                    ("2(x + 3) + x = 12", "Given"),
                    ("3x + 6 = 12", "Simplify"),
                    ("3x + 6 = 12", "Combine like terms"),
                ],
                None,
            ),
            (
                &[
                    ("2x + 3 = 11", "Given"),
                    ("2x + 10 = 18", "Addition by 7"),
                    ("2x + 3 = 11", "Subtraction by 7"),
                ],
                None,
            ),
            (
                &[
                    ("2x = 6", "Given"),
                    ("6 = 2x", "Symmetric Property of Equality"),
                    ("2x = 6", "Symmetric Property of Equality"),
                ],
                None,
            ),
        ];
        for (case, prove) in rejected {
            let proof = JsonValue::Array(case.iter().map(|(s, r)| json!([s, r])).collect());
            let goal = prove.map(|p| json!(p));
            let (notes, _doubts) = proof_check(&proof, goal.as_ref());
            assert!(!notes.is_empty(), "expected rejection for {case:?} prove={prove:?}, got notes={notes:?}");
        }

        // All-Given proof with a goal that is not literally assumed still derives nothing.
        let all_given = json!([["a = 1", "Given"], ["b = 2", "Given"]]);
        let (notes, _) = proof_check(&all_given, Some(&json!("a + b = 3")));
        assert!(notes.iter().any(|n| n.contains("derives nothing")), "expected derives-nothing note: {notes:?}");
    }

    #[test]
    fn preserves_backward_proofs_distinct_rewrites_and_non_circular_givens() {
        type Case<'a> = (&'a [(&'a str, &'a str)], Option<&'a str>);
        let valid: &[Case] = &[
            (
                &[
                    ("x = 4", "Given"),
                    ("2x = 8", "Multiplication by 2"),
                    ("2x + 3 = 11", "Addition by 3"),
                ],
                Some("2x + 3 = 11"),
            ),
            (&[("2x = 6", "Given"), ("x = 3", "Division Property of Equality")], Some("x = 3")),
            (&[("3x + 2 = 5", "Given"), ("3x = 3", "Subtraction Property of Equality"), ("x = 1", "Division Property of Equality")], Some("x = 1")),
            (&[("-x = -4", "Given"), ("x = 4", "Division by -1")], Some("x = 4")),
            (&[("x - 4 = 0", "Given"), ("x = 4", "Addition by 4")], Some("x = 4")),
            (&[("∠1 ≅ ∠2", "Given"), ("m∠1 = m∠2", "Definition of congruent angles")], Some("m∠1 = m∠2")),
            (
                &[
                    ("2(x + 3) + x = 12", "Given"),
                    ("2x + 6 + x = 12", "Distributive Property"),
                    ("3x + 6 = 12", "Combine like terms"),
                    ("3x = 6", "Subtraction Property of Equality"),
                    ("x = 2", "Division Property of Equality"),
                ],
                Some("x = 2"),
            ),
            (
                &[
                    ("2x + 3 = 11", "Given"),
                    ("2x + 3 - 3 = 11 - 3", "Subtraction Property of Equality"),
                    ("2x = 8", "Simplify"),
                ],
                Some("2x = 8"),
            ),
            (
                &[
                    ("2x + 3 = 11", "Given"),
                    ("2x + 10 = 18", "Addition by 7"),
                    ("2x = 8", "Subtraction by 10"),
                    ("x = 4", "Division by 2"),
                ],
                Some("x = 4"),
            ),
            (
                &[
                    ("AB = CB", "Given"),
                    ("AD = CD", "Given"),
                    ("BD = BD", "Reflexive property"),
                    ("△ABD ≅ △CBD", "SSS"),
                ],
                Some("△ABD ≅ △CBD"),
            ),
        ];
        for (case, prove) in valid {
            let proof = JsonValue::Array(case.iter().map(|(s, r)| json!([s, r])).collect());
            let goal = prove.map(|p| json!(p));
            let (notes, doubts) = proof_check(&proof, goal.as_ref());
            assert!(notes.is_empty() && doubts.is_empty(), "{case:?} prove={prove:?}: notes={notes:?} doubts={doubts:?}");
        }

        // Linear-pair proof with figure geometry passes cleanly without doubts.
        let vertical_fig = json!({
            "geometry": [
                {"point": "A", "at": [0, 0]}, {"point": "B", "at": [6, 4]},
                {"point": "C", "at": [0, 4]}, {"point": "D", "at": [6, 0]},
                {"point": "O", "at": [3, 2]},
                {"line": "AB"}, {"line": "CD"},
                {"angle": "AOC", "name": "1"}, {"angle": "COB", "name": "2"}, {"angle": "BOD", "name": "3"}
            ]
        });
        let vertical_proof = json!([
            ["m∠1 + m∠2 = 180", "Linear pair"],
            ["m∠2 + m∠3 = 180", "Linear pair"],
            ["m∠1 + m∠2 = m∠2 + m∠3", "Substitution"],
            ["m∠1 = m∠3", "Subtraction property of equality"],
            ["∠1 ≅ ∠3", "Definition of congruent angles"]
        ]);
        let (notes, doubts) = proof_check_with_context(&vertical_proof, Some(&json!("∠1 ≅ ∠3")), None, Some(&vertical_fig));
        assert!(notes.is_empty() && doubts.is_empty(), "notes={notes:?} doubts={doubts:?}");
    }

    #[test]
    fn g5_figure_verification_given_provenance_and_shared_angles() {
        let crossing = json!({
            "geometry": [
                {"point": "A", "at": [0, 0]}, {"point": "B", "at": [6, 4]},
                {"point": "C", "at": [0, 4]}, {"point": "D", "at": [6, 0]},
                {"point": "O", "at": [3, 2]},
                {"line": "AB"}, {"line": "CD"},
                {"angle": "AOC", "name": "1"}, {"angle": "COB", "name": "2"}, {"angle": "BOD", "name": "3"}
            ]
        });
        // False linear pair (1 and 3 are vertical, not supplementary linear pair).
        let false_lp = json!([
            ["m∠1 + m∠3 = 180", "Linear pair"],
            ["m∠2 + m∠3 = 180", "Linear pair"],
            ["m∠1 + m∠3 = m∠2 + m∠3", "Substitution"],
            ["m∠1 = m∠2", "Subtraction property of equality"]
        ]);
        let (notes, _) = proof_check_with_context(&false_lp, Some(&json!("m∠1 = m∠2")), None, Some(&crossing));
        assert!(notes.iter().any(|n| n.contains("does not match the figure")), "{notes:?}");

        // Vertical angles misused on adjacent angles (1 and 2).
        let false_vert = json!([
            ["m∠1 = m∠2", "Vertical angles are congruent"],
            ["∠1 ≅ ∠2", "Definition of congruent angles"]
        ]);
        let (notes, _) = proof_check_with_context(&false_vert, Some(&json!("∠1 ≅ ∠2")), None, Some(&crossing));
        assert!(notes.iter().any(|n| n.contains("does not match the figure")), "{notes:?}");

        // Unstated Given premises emit a doubt.
        let invented = json!([
            ["AB = DE", "Given"], ["BC = EF", "Given"], ["CA = FD", "Given"], ["△ABC ≅ △DEF", "SSS"]
        ]);
        let text = vec!["Triangles ABC and DEF have AB = DE. Prove they are congruent.".to_string()];
        let (notes, doubts) = proof_check_with_context(&invented, Some(&json!("△ABC ≅ △DEF")), Some(&text), None);
        assert!(notes.is_empty(), "{notes:?}");
        assert!(doubts.iter().any(|d| d.contains("Given premise") && d.contains("2, 3")), "{doubts:?}");

        // Shared angle with coinciding rays in figure passes cleanly.
        let overlap_fig = json!({
            "geometry": [
                {"point": "A", "at": [0, 0]}, {"point": "D", "at": [1, 2]}, {"point": "B", "at": [2, 4]},
                {"point": "E", "at": [2, 0]}, {"point": "C", "at": [4, 0]},
                {"segment": "AB"}, {"segment": "AC"}, {"segment": "BE"}, {"segment": "CD"}
            ]
        });
        let overlap_text = vec!["AB = AC and AE = AD. Prove triangle ABE is congruent to triangle ACD.".to_string()];
        let overlap_proof = json!([
            ["AB = AC", "Given"], ["AE = AD", "Given"],
            ["∠BAE ≅ ∠CAD", "Reflexive property"], ["△ABE ≅ △ACD", "SAS"]
        ]);
        let (notes, doubts) = proof_check_with_context(&overlap_proof, Some(&json!("△ABE ≅ △ACD")), Some(&overlap_text), Some(&overlap_fig));
        assert!(notes.is_empty() && doubts.is_empty(), "notes={notes:?} doubts={doubts:?}");

        // Shared angle with non-coinciding rays in figure is rejected.
        let non_overlap_fig = json!({
            "geometry": [
                {"point": "A", "at": [0, 0]}, {"point": "D", "at": [1, 3]}, {"point": "B", "at": [2, 4]},
                {"point": "E", "at": [2, 0]}, {"point": "C", "at": [4, 0]}
            ]
        });
        let (notes, _) = proof_check_with_context(&overlap_proof, Some(&json!("△ABE ≅ △ACD")), Some(&overlap_text), Some(&non_overlap_fig));
        assert!(notes.iter().any(|n| n.contains("not shown to share the same rays")), "{notes:?}");

        // Without figure OR explicit ray-membership text, distinct angle names must FAIL (never assume rays coincide).
        let (notes, _) = proof_check_with_context(&overlap_proof, Some(&json!("△ABE ≅ △ACD")), Some(&overlap_text), None);
        assert!(notes.iter().any(|n| n.contains("not shown to share the same rays")), "{notes:?}");

        // Single-letter shared angle without figure/text ray evidence gets a doubt.
        let single_shared = json!([
            ["AB = AC", "Given"], ["AE = AD", "Given"],
            ["∠A ≅ ∠A", "Reflexive property"], ["△ABE ≅ △ACD", "SAS"]
        ]);
        let (notes, doubts) = proof_check_with_context(&single_shared, Some(&json!("△ABE ≅ △ACD")), Some(&overlap_text), None);
        assert!(notes.is_empty(), "{notes:?}");
        assert!(doubts.iter().any(|d| d.contains("shared angle")), "{doubts:?}");
    }

    fn terms_of(expr: &str) -> Terms {
        read_terms(&proof_text(expr)).expect("valid terms")
    }

    #[test]
    fn linear_combination_witness_certification_and_scope_recording() {
        // Positive controls: multi-premise fractional-weight algebra, mixed-orientation
        // multi-hop transitive chain, alternative ordering, geometry SAS/CPCTC, nonlinear
        // Pythagorean boundary, and linear + nonlinear substitution.
        let positive_cases: &[(&[(&str, &str)], Option<&str>, bool)] = &[
            (
                &[
                    ("2x + 3y = 10", "Given"),
                    ("x - y = 0", "Given"),
                    ("x = 2", "Algebra"),
                    ("y = 2", "Algebra"),
                ],
                Some("y = 2"),
                true,
            ),
            (
                &[
                    ("2x + 4y = 10", "Given"),
                    ("x - y = 2", "Given"),
                    ("x = 3", "Algebra"),
                ],
                Some("x = 3"),
                true,
            ),
            (
                &[
                    ("a = b", "Given"),
                    ("c = b", "Given"),
                    ("c = d", "Given"),
                    ("e = d", "Given"),
                    ("a = e", "Transitive Property of Equality"),
                ],
                Some("a = e"),
                true,
            ),
            (
                &[
                    ("x - y = 2", "Given"),
                    ("2x + 4y = 10", "Given"),
                    ("y = 1", "Algebra"),
                ],
                Some("y = 1"),
                true,
            ),
            (
                &[
                    ("AB = DE", "Given"),
                    ("BC = EF", "Given"),
                    ("∠B = ∠E", "Given"),
                    ("△ABC ≅ △DEF", "SAS"),
                    ("AC = DF", "CPCTC"),
                ],
                Some("AC = DF"),
                false,
            ),
            (
                &[
                    ("a = 3", "Given"),
                    ("b = 4", "Given"),
                    ("a^2 + b^2 = 25", "Algebra"),
                ],
                Some("a^2 + b^2 = 25"),
                true,
            ),
            (
                &[
                    ("a = 2", "Given"),
                    ("a^2 + b = 7", "Given"),
                    ("b = 3", "Substitution"),
                ],
                Some("b = 3"),
                true,
            ),
            (
                &[
                    ("x + y = 5", "Given"),
                    ("y = 2", "Given"),
                    ("x = 3", "Substitution"),
                ],
                Some("x = 3"),
                true,
            ),
            (
                &[
                    ("AB = CD", "Given"),
                    ("EF = GH", "Given"),
                    ("AB + GH = CD + EF", "Addition Property of Equality"),
                ],
                Some("AB + GH = CD + EF"),
                true,
            ),
            (
                &[
                    ("AB = CD", "Given"),
                    ("EF = GH", "Given"),
                    ("AB - GH = CD - EF", "Subtraction Property of Equality"),
                ],
                Some("AB - GH = CD - EF"),
                true,
            ),
        ];
        for (case, prove, expect_dot) in positive_cases {
            let proof = JsonValue::Array(case.iter().map(|(s, r)| json!([s, r])).collect());
            let goal = prove.map(|p| json!(p));
            let ((notes, doubts), certified) =
                math_engine_core::certify::scope(|| proof_check(&proof, goal.as_ref()))
                    .expect("valid proof should not refuse scope");
            assert!(
                notes.is_empty() && doubts.is_empty(),
                "{case:?}: notes={notes:?} doubts={doubts:?}"
            );
            if *expect_dot {
                assert!(
                    certified.iter().any(|name| name == "check_dot_eq"),
                    "expected check_dot_eq in {certified:?} for {case:?}"
                );
            }
        }

        // Counterexamples: wrong constant, wrong sign, missing premise, forged target.
        let counterexamples: &[&[(&str, &str)]] = &[
            &[("2x + 3y = 10", "Given"), ("x - y = 0", "Given"), ("x = 3", "Algebra")],
            &[("2x + 3 = 11", "Given"), ("2x = -8", "Subtraction Property of Equality")],
            &[("a = b", "Given"), ("c = d", "Given"), ("a = d", "Transitive Property of Equality")],
            &[("AB = CD", "Given"), ("EF = GH", "Given"), ("AB + GH = CD - EF", "Addition Property of Equality")],
            &[("a = 2", "Given"), ("a^2 + b = 7", "Given"), ("b = 4", "Substitution")],
        ];
        for case in counterexamples {
            let proof = JsonValue::Array(case.iter().map(|(s, r)| json!([s, r])).collect());
            let ((notes, _), _) =
                math_engine_core::certify::scope(|| proof_check(&proof, None))
                    .expect("invalid student step should fail cleanly without refusing scope");
            assert!(!notes.is_empty(), "expected rejection for {case:?}");
        }
    }

    #[test]
    fn mutation_of_terms_linear_combination_witness_is_rejected() {
        let p1 = terms_of("2x + 3y - 10");
        let p2 = terms_of("x - y");
        let target = terms_of("x - 2");
        let w_ok = [Rational::from_ratio(1, 5).unwrap(), Rational::from_ratio(3, 5).unwrap()];
        let (_, certified) = math_engine_core::certify::scope(|| {
            assert!(certify_terms_linear_combination(&[&p1, &p2], &w_ok, &target));
        })
        .expect("scope ok");
        assert!(certified.iter().any(|n| n == "check_dot_eq"), "{certified:?}");

        // Corrupted weight must return false and must NOT record check_dot_eq.
        let w_bad = [Rational::from_ratio(1, 5).unwrap(), Rational::from_ratio(2, 5).unwrap()];
        let (ok_bad_w, cert_bad_w) = math_engine_core::certify::scope(|| {
            certify_terms_linear_combination(&[&p1, &p2], &w_bad, &target)
        })
        .expect("invalid witness must not panic or refuse scope");
        assert!(!ok_bad_w);
        assert!(cert_bad_w.is_empty(), "{cert_bad_w:?}");

        // Corrupted target constant must return false and must NOT record check_dot_eq.
        let bad_target = terms_of("x - 3");
        let (ok_bad_t, cert_bad_t) = math_engine_core::certify::scope(|| {
            certify_terms_linear_combination(&[&p1, &p2], &w_ok, &bad_target)
        })
        .expect("invalid target must not panic or refuse scope");
        assert!(!ok_bad_t);
        assert!(cert_bad_t.is_empty(), "{cert_bad_t:?}");
    }

    #[test]
    fn preserves_justified_symmetry_and_distribution_while_rejecting_cosmetic_restatements() {
        type Case<'a> = (&'a [(&'a str, &'a str)], &'a str, bool);
        let valid: &[Case] = &[
            (&[("AB = CD", "Given"), ("CD = AB", "Symmetric Property of Equality")], "CD = AB", true),
            (&[("m∠1 = m∠2", "Given"), ("m∠2 = m∠1", "Symmetric Property of Equality")], "m∠2 = m∠1", true),
            (&[("x = 4", "Given"), ("4 = x", "Symmetric Property of Equality")], "4 = x", true),
            (&[("∠1 ≅ ∠2", "Given"), ("∠2 ≅ ∠1", "Symmetric Property of Congruence")], "∠2 ≅ ∠1", true),
            (&[("△ABC ≅ △DEF", "Given"), ("△DEF ≅ △ABC", "Symmetric Property of Congruence")], "△DEF ≅ △ABC", false),
            (
                &[
                    ("2(x + 3) + x = 12", "Given"),
                    ("2x + 6 + x = 12", "Distributive Property"),
                    ("3x + 6 = 12", "Combine like terms"),
                ],
                "3x + 6 = 12",
                true,
            ),
            (&[("y = 2(x + 1)", "Given"), ("y = 2x + 2", "Distributive Property")], "y = 2x + 2", true),
            (&[("2x + 3x = 15", "Given"), ("5x = 15", "Combine like terms")], "5x = 15", true),
            (&[("2x + 6 = 10", "Given"), ("2(x + 3) = 10", "Factor")], "2(x + 3) = 10", true),
            (&[("5 - (x + 3) = 1", "Given"), ("5 - x - 3 = 1", "Distributive Property")], "5 - x - 3 = 1", true),
        ];
        for (case, prove, expect_dot) in valid {
            let proof = JsonValue::Array(case.iter().map(|(s, r)| json!([s, r])).collect());
            let ((notes, doubts), certified) =
                math_engine_core::certify::scope(|| proof_check(&proof, Some(&json!(prove))))
                    .expect("valid proof should not refuse scope");
            assert!(
                notes.is_empty() && doubts.is_empty(),
                "{case:?} prove={prove:?}: notes={notes:?} doubts={doubts:?}"
            );
            if *expect_dot {
                assert!(
                    certified.iter().any(|name| name == "check_dot_eq"),
                    "expected check_dot_eq in {certified:?} for {case:?}"
                );
            }
        }

        let rejected: &[(&[(&str, &str)], &str)] = &[
            // Cosmetic restatements followed by a rewrite label stay rejected.
            (&[("(x) = (4)", "Given"), ("x = 4", "Simplify")], "x = 4"),
            (&[("(x) = (4)", "Given"), ("x = 4", "Distributive Property")], "x = 4"),
            (&[("1x = 4", "Given"), ("x = 4", "Simplify")], "x = 4"),
            (&[("1x = 4", "Given"), ("x = 4", "Combine like terms")], "x = 4"),
            (&[("x + 0 = 4", "Given"), ("x = 4", "Simplify")], "x = 4"),
            (&[("x + 0 = 4", "Given"), ("x = 4", "Combine like terms")], "x = 4"),
            (&[("1(x + 0) = 4", "Given"), ("x = 4", "Distributive Property")], "x = 4"),
            (&[("0(x + 1) + x = 4", "Given"), ("x = 4", "Distributive Property")], "x = 4"),
            (&[("x = 4.0", "Given"), ("x = 4", "Simplify")], "x = 4"),
            (&[("x = 8/2", "Given"), ("x = 4", "Simplify")], "x = 4"),
            // Vague/unjustified skips and triangle symmetry loops stay rejected.
            (&[("AB = CD", "Given"), ("CD = AB", "Algebra")], "CD = AB"),
            (&[("△DEF ≅ △ABC", "Given")], "△ABC ≅ △DEF"),
            (&[("2(x + 3) + x = 12", "Given")], "3x + 6 = 12"),
            (&[("2(x + 3) + x = 12", "Given"), ("3x + 6 = 12", "Algebra")], "3x + 6 = 12"),
            (
                &[
                    ("2(x + 3) + x = 12", "Given"),
                    ("2x + 6 + x = 12", "Distributive Property"),
                    ("3x + 6 = 12", "Given"),
                ],
                "3x + 6 = 12",
            ),
            (
                &[
                    ("△ABC ≅ △DEF", "Given"),
                    ("△DEF ≅ △ABC", "Symmetric Property of Congruence"),
                    ("△ABC ≅ △DEF", "Symmetric Property of Congruence"),
                ],
                "△ABC ≅ △DEF",
            ),
        ];
        for (case, prove) in rejected {
            let proof = JsonValue::Array(case.iter().map(|(s, r)| json!([s, r])).collect());
            let (notes, _doubts) = proof_check(&proof, Some(&json!(prove)));
            assert!(
                !notes.is_empty(),
                "expected rejection for {case:?} prove={prove:?}, got notes={notes:?}"
            );
        }
    }

    #[test]
    fn text_geom_binds_affirmative_premises_and_looks_on_negated_or_unrelated_facts() {
        let corr_proof = json!([
            ["m∠1 = m∠5", "Corresponding angles"],
            ["∠1 ≅ ∠5", "Definition of congruent angles"]
        ]);
        let corr_goal = json!("∠1 ≅ ∠5");
        let alt_proof = json!([
            ["m∠3 = m∠6", "Alternate interior angles"],
            ["∠3 ≅ ∠6", "Definition of congruent angles"]
        ]);
        let alt_goal = json!("∠3 ≅ ∠6");

        // Positive parallel / transversal / corresponding / alt-interior controls.
        for (text, proof, goal) in [
            (
                "Lines j and k are parallel. Line t crosses them, and angle 1 and angle 5 are corresponding angles. Prove angle 1 is congruent to angle 5.",
                &corr_proof,
                &corr_goal,
            ),
            (
                "Lines j and k are parallel. Line t crosses lines j and k, and angle 3 and angle 6 are alternate interior angles. Prove angle 3 is congruent to angle 6.",
                &alt_proof,
                &alt_goal,
            ),
            (
                "\\(AB \\parallel CD\\) and lines AB and CD are cut by transversal EF. Angles 1 and 5 are corresponding. Prove angle 1 is congruent to angle 5.",
                &corr_proof,
                &corr_goal,
            ),
        ] {
            let (notes, doubts) = proof_check_with_context(proof, Some(goal), Some(&[text.to_string()]), None);
            assert!(notes.is_empty() && doubts.is_empty(), "{text}: notes={notes:?} doubts={doubts:?}");
        }

        // Negative parallel / transversal / corresponding / alt-interior controls -> look.
        let corr_negative_texts = [
            "Line t crosses lines j and k, and angle 1 and angle 5 are corresponding angles. Prove angle 1 is congruent to angle 5.",
            "Lines j and k are not parallel. Line t crosses them, and angle 1 and angle 5 are corresponding angles. Prove angle 1 is congruent to angle 5.",
            "Line j and line k are not parallel. Line t crosses them, and angle 1 and angle 5 are corresponding angles. Prove angle 1 is congruent to angle 5.",
            "\\(j \\nparallel k\\). Line t crosses lines j and k, and angle 1 and angle 5 are corresponding angles. Prove angle 1 is congruent to angle 5.",
            "Lines u and v are parallel. Line t crosses lines j and k, and angle 1 and angle 5 are corresponding angles. Prove angle 1 is congruent to angle 5.",
            "Lines j and k are parallel. Line t crosses lines j and m, and angle 1 and angle 5 are corresponding angles. Prove angle 1 is congruent to angle 5.",
            "Lines u and v are parallel. Lines j and k are not parallel. Line t crosses them, and angle 1 and angle 5 are corresponding angles. Prove angle 1 is congruent to angle 5.",
            "Lines u and v are parallel. Lines j and k are also mentioned. Line t crosses them, and angle 1 and angle 5 are corresponding angles. Prove angle 1 is congruent to angle 5.",
            "Lines j and k are parallel, and angle 1 and angle 5 are corresponding angles. Prove angle 1 is congruent to angle 5.",
            "Lines j and k are parallel. Line t does not cross them, and angle 1 and angle 5 are corresponding angles. Prove angle 1 is congruent to angle 5.",
            "Lines j and k are parallel. Line t crosses lines j and k. Line s crosses lines u and v. Angles 1 and 5 are corresponding. Prove angle 1 is congruent to angle 5.",
            "Lines j and k are parallel. Line t crosses them, and angle 1 and angle 5 are not corresponding angles. Prove angle 1 is congruent to angle 5.",
            "Lines j and k are parallel. Line t crosses them, and angle 2 and angle 6 are corresponding angles. Prove angle 1 is congruent to angle 5.",
            "If lines j and k were parallel, line t crosses them, and angle 1 and angle 5 are corresponding angles. Prove angle 1 is congruent to angle 5.",
            "Prove lines j and k are parallel. Line t crosses them, and angle 1 and angle 5 are corresponding angles.",
            "In triangles ABC and DEF, lines j and k are parallel, line t crosses them, and angles 1 and 5 are corresponding angles of the triangles. Prove angle 1 is congruent to angle 5.",
        ];
        for text in corr_negative_texts {
            let (notes, doubts) = proof_check_with_context(&corr_proof, Some(&corr_goal), Some(&[text.to_string()]), None);
            assert!(notes.is_empty() && !doubts.is_empty(), "expected look for {text}: notes={notes:?} doubts={doubts:?}");
        }
        for text in [
            "Lines j and k are not parallel. Line t crosses them, and angle 3 and angle 6 are alternate interior angles.",
            "Lines j and k are parallel. Line t crosses them, and angle 3 and angle 6 are not alternate interior angles.",
            "Lines u and v are parallel. Line t crosses lines j and k, and angle 3 and angle 6 are alternate interior angles.",
            "Lines j and k are parallel. Line t crosses them, and angle 4 and angle 5 are alternate interior angles.",
        ] {
            let (notes, doubts) = proof_check_with_context(&alt_proof, Some(&alt_goal), Some(&[text.to_string()]), None);
            assert!(notes.is_empty() && !doubts.is_empty(), "expected look for {text}: notes={notes:?} doubts={doubts:?}");
        }

        // Side / between / shared-angle controls.
        let shared_short = json!([
            ["AB = AC", "Given"],
            ["AE = AD", "Given"],
            ["∠A ≅ ∠A", "Reflexive property"],
            ["△ABE ≅ △ACD", "SAS"]
        ]);
        let shared_long = json!([
            ["AB = AC", "Given"],
            ["AE = AD", "Given"],
            ["∠BAE ≅ ∠CAD", "Reflexive property"],
            ["△ABE ≅ △ACD", "SAS"]
        ]);
        let ok_side = "D is a point on side AB and E is a point on side AC of triangle ABC. AB = AC and AD = AE. Prove triangle ABE is congruent to triangle ACD.";
        for proof in [&shared_short, &shared_long] {
            let (notes, doubts) = proof_check_with_context(proof, Some(&json!("△ABE ≅ △ACD")), Some(&[ok_side.to_string()]), None);
            assert!(notes.is_empty() && doubts.is_empty(), "notes={notes:?} doubts={doubts:?}");
        }
        for bad_side in [
            "D is not on side AB and E is not on side AC of triangle ABC. AB = AC and AD = AE. Prove triangle ABE is congruent to triangle ACD.",
            "Neither D nor E is on side AB of triangle ABC. AB = AC and AD = AE. Prove triangle ABE is congruent to triangle ACD.",
            "P is a point on side AX and Q is a point on side AY. AB = AC and AD = AE. Prove triangle ABE is congruent to triangle ACD.",
            "D is on side AB and F is on side AB. AB = AC and AD = AE. Prove triangle ABE is congruent to triangle ACD.",
        ] {
            let (notes, doubts) = proof_check_with_context(&shared_short, Some(&json!("△ABE ≅ △ACD")), Some(&[bad_side.to_string()]), None);
            assert!(notes.is_empty() && !doubts.is_empty(), "expected look for {bad_side}: notes={notes:?} doubts={doubts:?}");
            let (notes_long, _) = proof_check_with_context(&shared_long, Some(&json!("△ABE ≅ △ACD")), Some(&[bad_side.to_string()]), None);
            assert!(!notes_long.is_empty(), "expected fail for long name {bad_side}: notes={notes_long:?}");
        }
        // Negated / unrelated betweenness.
        let vert_proof = json!([
            ["m∠AMC = m∠BMD", "Vertical angles"],
            ["∠AMC ≅ ∠BMD", "Definition of congruent angles"]
        ]);
        for bad_between in [
            "Segments AB and CD cross at point M, which does not lie between A and B and between C and D.",
            "Segments PQ and RS cross at point M, which lies between P and Q and between R and S.",
        ] {
            let (notes, doubts) = proof_check_with_context(&vert_proof, Some(&json!("∠AMC ≅ ∠BMD")), Some(&[bad_between.to_string()]), None);
            assert!(notes.is_empty() && !doubts.is_empty(), "expected look for {bad_between}: notes={notes:?} doubts={doubts:?}");
        }
        // Copula required: "from C on side AB" must not record ('C', 'A', 'B').
        let tg = TextGeom::from_text(&["D is the foot of the altitude from C on side AB.".to_string()]);
        assert!(tg.on_side.is_empty(), "unexpected on_side: {:?}", tg.on_side);

        // Midpoint controls.
        let mid_ok = "M is the midpoint of AB and the midpoint of CD.";
        let mid_proof = json!([["AM = BM", "Definition of midpoint"]]);
        let (notes, doubts) = proof_check_with_context(&mid_proof, Some(&json!("AM = BM")), Some(&[mid_ok.to_string()]), None);
        assert!(notes.is_empty() && doubts.is_empty(), "notes={notes:?} doubts={doubts:?}");
        for bad_mid in [
            "M is not the midpoint of AB.",
            "Neither M nor N is the midpoint of AB.",
            "Prove that M is the midpoint of AB.",
            "M is the midpoint of CD.",
            "N is the midpoint of AB.",
        ] {
            let (notes, doubts) = proof_check_with_context(&mid_proof, Some(&json!("AM = BM")), Some(&[bad_mid.to_string()]), None);
            assert!(notes.is_empty() && !doubts.is_empty(), "expected look for {bad_mid}: notes={notes:?} doubts={doubts:?}");
        }
        let compound_mid = "M is the midpoint of AB, not of CD.";
        let (n_ok, d_ok) = proof_check_with_context(&mid_proof, Some(&json!("AM = BM")), Some(&[compound_mid.to_string()]), None);
        assert!(n_ok.is_empty() && d_ok.is_empty(), "notes={n_ok:?} doubts={d_ok:?}");
        let mid_cd = json!([["CM = DM", "Definition of midpoint"]]);
        let (n_bad, d_bad) = proof_check_with_context(&mid_cd, Some(&json!("CM = DM")), Some(&[compound_mid.to_string()]), None);
        assert!(n_bad.is_empty() && !d_bad.is_empty(), "expected look for CD in compound: notes={n_bad:?} doubts={d_bad:?}");

        // Perpendicular controls.
        let perp_ok = "D is on side AB and CD is perpendicular to AB.";
        let perp_proof = json!([["m∠ADC = 90", "Definition of perpendicular"]]);
        let (notes, doubts) = proof_check_with_context(&perp_proof, Some(&json!("m∠ADC = 90")), Some(&[perp_ok.to_string()]), None);
        assert!(notes.is_empty() && doubts.is_empty(), "notes={notes:?} doubts={doubts:?}");
        let perp_abc = json!([["m∠ABC = 90", "Definition of perpendicular"]]);
        let (notes, doubts) = proof_check_with_context(&perp_abc, Some(&json!("m∠ABC = 90")), Some(&["AB is perpendicular to BC.".to_string()]), None);
        assert!(notes.is_empty() && doubts.is_empty(), "notes={notes:?} doubts={doubts:?}");
        for bad_perp in [
            "CD is not perpendicular to AB.",
            "\\(CD \\not\\perp AB\\).",
            "Neither CD nor EF is perpendicular to AB.",
            "Prove CD is perpendicular to AB.",
            "EF is perpendicular to GH.",
            "D is not on side AB, and CD is perpendicular to AB.",
        ] {
            let (notes, doubts) = proof_check_with_context(&perp_proof, Some(&json!("m∠ADC = 90")), Some(&[bad_perp.to_string()]), None);
            assert!(notes.is_empty() && !doubts.is_empty(), "expected look for {bad_perp}: notes={notes:?} doubts={doubts:?}");
        }

        // Negated / goal-stated Givens must not sneak into statements_in_text.
        let given_goal_only = json!([
            ["m∠1 = m∠5", "Given"],
            ["∠1 ≅ ∠5", "Definition of congruent angles"]
        ]);
        let (n, d) = proof_check_with_context(
            &given_goal_only,
            Some(&json!("∠1 ≅ ∠5")),
            Some(&["Line t crosses lines j and k. Prove angle 1 is congruent to angle 5.".to_string()]),
            None,
        );
        assert!(n.is_empty() && d.iter().any(|x| x.contains("Given premise")), "notes={n:?} doubts={d:?}");

        let base_angles = json!([
            ["AB = AC", "Given"],
            ["∠B ≅ ∠C", "Base angles"]
        ]);
        for bad_given in [
            "In triangle ABC, AB = AC is not given. Prove angle B is congruent to angle C.",
            "In triangle ABC, AB ≠ AC. Prove angle B is congruent to angle C.",
        ] {
            let (n, d) = proof_check_with_context(
                &base_angles,
                Some(&json!("∠B ≅ ∠C")),
                Some(&[bad_given.to_string()]),
                None,
            );
            assert!(n.is_empty() && d.iter().any(|x| x.contains("Given premise")), "{bad_given}: notes={n:?} doubts={d:?}");
        }

        // Preserve HL right-angle measures in statements_in_text (must not rewrite ∠B = 90 to ∠B = ∠90).
        let hl_proof = json!([
            ["m∠B = 90", "Given"],
            ["m∠E = 90", "Given"],
            ["AC = DF", "Given"],
            ["AB = DE", "Given"],
            ["△ABC ≅ △DEF", "HL"]
        ]);
        let (hl_n, hl_d) = proof_check_with_context(
            &hl_proof,
            Some(&json!("△ABC ≅ △DEF")),
            Some(&["Given m∠B = 90, m∠E = 90, AC = DF, and AB = DE.".to_string()]),
            None,
        );
        assert!(hl_n.is_empty() && hl_d.is_empty(), "HL notes={hl_n:?} doubts={hl_d:?}");
    }
}
