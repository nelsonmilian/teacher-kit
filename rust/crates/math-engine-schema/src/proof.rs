//! A proof in two columns, read line by line: the port of the page engine's proofCheck.
//!
//! proof = [["m∠1 + m∠2 = 180", "Linear pair"], ...] and prove = "∠1 ≅ ∠3". Each statement is read as an equation in
//! measures (∠1, m∠ABC, AB) and letters, or as two triangles congruent or similar; its reason is one the kit knows, by
//! name. A statement given as a premise is taken as it is. One whose reason names a fact about the figure (a linear
//! pair, vertical angles, a midpoint) has to have that fact's form. One whose reason is algebra has to follow from the
//! lines before it. Triangles are congruent by SSS, SAS, ASA, AAS or HL only when the parts the rule needs were shown
//! equal in the lines before, and similar by AA likewise; and CPCTC gives only parts that correspond.

use std::collections::BTreeMap;
use std::sync::OnceLock;

use math_engine_core::proof::explicit_scale_operand;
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
    Equal { terms: Terms, left: Terms, right: Terms, text: String },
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
            return Statement::Equal { terms, left, right, text: s };
        }
    }
    Statement::Words { text: s }
}

/// What is left of an expression once each row of a basis has taken out its leading term.
fn reduce_by(terms: &Terms, basis: &[Terms]) -> Terms {
    let mut out = terms.clone();
    let take = |out: &mut Terms, row: &Terms| -> bool {
        let Some((lead, lead_value)) = row.iter().next() else { return false };
        match out.get(lead) {
            Some(mine) => {
                let times = -over(mine.clone(), lead_value.clone());
                *out = term_add(out, row, &times);
                true
            }
            None => false,
        }
    };
    for row in basis {
        take(&mut out, row);
    }
    // A row may bring back a term an earlier row took out: go round until nothing changes.
    for _ in 0..basis.len() {
        let mut again = false;
        for row in basis {
            again |= take(&mut out, row);
        }
        if !again {
            break;
        }
    }
    out
}

/// Whether an equation follows from others by adding multiples of them, after putting in any value a line gives a
/// letter or a measure alone.
fn follows_from(target: &Terms, rows: &[Terms]) -> bool {
    let mut values: BTreeMap<String, Rational> = BTreeMap::new();
    for row in rows {
        let named: Vec<&String> = row.keys().filter(|k| !k.is_empty()).collect();
        if named.len() == 1 && powers_of(named[0]).get(named[0].as_str()) == Some(&1) {
            let constant = row.get("").cloned().unwrap_or_else(Rational::zero);
            values.insert(named[0].clone(), -over(constant, row[named[0]].clone()));
        }
    }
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
    [false, true].into_iter().any(|substitute| {
        let goal = if substitute { put(target) } else { target.clone() };
        if goal.is_empty() {
            return true;
        }
        let mut basis: Vec<Terms> = Vec::new();
        for row in rows {
            let row = if substitute { put(row) } else { row.clone() };
            let left = reduce_by(&row, &basis);
            if !left.is_empty() {
                basis.push(left);
            }
        }
        reduce_by(&goal, &basis).is_empty()
    })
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

/// Whether two equations say the same thing, one a multiple of the other.
fn same_equation(a: &Terms, b: &Terms) -> bool {
    if a.is_empty() || a.keys().ne(b.keys()) {
        return false;
    }
    let first = a.keys().next().expect("not empty");
    let ratio = over(a[first].clone(), b[first].clone());
    a.iter().all(|(key, v)| *v == b[key].clone() * ratio.clone())
}

fn shown_equal(names: &[String], others: &[String], rows: &[Terms]) -> bool {
    // An angle named by its corner alone is the same name in two triangles that share that corner, and two angles there.
    names.iter().any(|one_name| {
        others.iter().any(|two| {
            if one_name == two {
                !(one_name.starts_with('∠') && one_name.chars().count() == 2)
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

fn congruent_by(rule: &str, a: &str, b: &str, rows: &[Terms]) -> bool {
    let side = |i: usize, j: usize| shown_equal(&triangle_part(a, i, Some(j)), &triangle_part(b, i, Some(j)), rows);
    let angle = |i: usize| shown_equal(&triangle_part(a, i, None), &triangle_part(b, i, None), rows);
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

fn additive_follows(is_addition: bool, raw_reason: &str, left: &Terms, right: &Terms, premises: &[(Terms, Terms, Terms)]) -> bool {
    let Ok(explicit) = explicit_scale_operand(raw_reason) else { return false };
    let sign = if is_addition { r(1) } else { r(-1) };
    if premises.iter().any(|(pl, pr, _)| {
        let dl = term_add(left, pl, &r(-1));
        !dl.is_empty() && dl == term_add(right, pr, &r(-1))
            && explicit.as_ref().is_none_or(|n| dl.len() == 1 && dl.get("") == Some(&(sign.clone() * n.clone())))
    }) {
        return true;
    }
    if explicit.is_some() { return false; }
    premises.iter().any(|(l1, r1, _)| {
        if left == l1 && right == r1 {
            return false;
        }
        premises.iter().any(|(l2, r2, _)| {
            (term_add(l1, l2, &sign) == *left && term_add(r1, r2, &sign) == *right)
                || (term_add(l1, r2, &sign) == *left && term_add(r1, l2, &sign) == *right)
        })
    })
}

fn multiplicative_follows(
    is_division: bool,
    raw_reason: &str,
    left: &Terms,
    right: &Terms,
    premises: &[(Terms, Terms, Terms)],
) -> bool {
    let Ok(explicit) = explicit_scale_operand(raw_reason) else {
        return false;
    };
    if explicit.as_ref().is_some_and(Rational::is_zero) {
        return false;
    }
    premises.iter().any(|(pl, pr, _)| {
        let Some(k) = sides_scale_factor(pl, pr, left, right) else {
            return false;
        };
        match &explicit {
            None => true,
            Some(v) if is_division => k.clone() * v.clone() == r(1),
            Some(v) => k == *v,
        }
    })
}

fn transitive_follows(premises: &[(Terms, Terms, Terms)], left: &Terms, right: &Terms) -> bool {
    for (first_idx, (fl, fr, _)) in premises.iter().enumerate() {
        let start = if fl == left {
            fr
        } else if fr == left {
            fl
        } else {
            continue;
        };
        let mut visited = vec![false; premises.len()];
        visited[first_idx] = true;
        let mut stack = vec![start];
        while let Some(node) = stack.pop() {
            for (j, (l, r, _)) in premises.iter().enumerate() {
                if visited[j] {
                    continue;
                }
                let next = if l == node {
                    r
                } else if r == node {
                    l
                } else {
                    continue;
                };
                visited[j] = true;
                if next == right {
                    return true;
                }
                stack.push(next);
            }
        }
    }
    false
}

/// What a proof's lines say against what it is to prove: notes where a line does not follow, and doubts where the kit
/// cannot read a line.
pub fn proof_check(proof: &JsonValue, prove: Option<&JsonValue>) -> (Vec<String>, Vec<String>) {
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
    let mut rows: Vec<Terms> = Vec::new();
    let mut premises: Vec<(Terms, Terms, Terms)> = Vec::new();
    let mut triangles: Vec<(char, String, String)> = Vec::new();
    let (mut unread, mut free, mut ratios, mut pythagorean) = (Vec::new(), Vec::new(), Vec::new(), Vec::new());
    for (n, (statement_raw, reason_raw)) in lines.iter().enumerate() {
        let statement = read_statement(&proof_words(statement_raw));
        let kind = reason_kind(reason_raw);
        let reason = proof_words(reason_raw);
        let said = format!("Line {} of the proof, {} ({reason}), ", n + 1, statement.text());
        if kind.is_empty() {
            free.push(n + 1);
        }
        match &statement {
            Statement::Words { .. } => {
                if !kind.is_empty() && kind != "given" {
                    unread.push(n + 1);
                }
            }
            Statement::Triangles { same, a, b, .. } => {
                if kind == "given" {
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
                if !kind.is_empty() && !congruent_by(kind, a, b, &rows) {
                    notes.push(format!(
                        "{said}does not follow: {kind} needs {} in the lines before it, each pair in the order △{a} and △{b} name their corners.",
                        rule_says(kind)
                    ));
                    continue;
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
                } else if kind == "pythagorean" {
                    if !has_pythagorean_form(&t) {
                        notes.push(format!("{said}does not have the form that reason gives: the sum of the squares of two sides equal to the square of the third."));
                        continue;
                    }
                    pythagorean.push(n + 1);
                } else if kind == "addition" || kind == "subtraction" {
                    if !additive_follows(kind == "addition", &reason, left, right, &premises) {
                        notes.push(format!("{said}does not follow from a line before it by {reason}."));
                        continue;
                    }
                } else if kind == "multiplication" || kind == "division" {
                    if !multiplicative_follows(kind == "division", &reason, left, right, &premises) {
                        notes.push(format!("{said}does not follow from a line before it by {reason}."));
                        continue;
                    }
                } else if kind == "symmetric" {
                    if !premises.iter().any(|(pl, pr, _)| left == pr && right == pl) {
                        notes.push(format!("{said}does not follow from a line before it by {reason}."));
                        continue;
                    }
                } else if kind == "transitive" {
                    if !transitive_follows(&premises, left, right) {
                        notes.push(format!("{said}does not follow from the lines before it by {reason}."));
                        continue;
                    }
                } else if kind == "substitution" {
                    // Accept simplification on both sides, but exclude rescaling a single equation.
                    let identity = terms.is_empty() && !left.is_empty();
                    if !identity && (rows.len() < 2 || rows.iter().any(|row| same_equation(terms, row)) || !follows_from(terms, &rows)) {
                        notes.push(format!("{said}does not follow from the lines before it."));
                        continue;
                    }
                } else if kind == "rewrite" {
                    if !((left == right && !left.is_empty()) || premises.iter().any(|(pl, pr, _)| left == pl && right == pr)) {
                        notes.push(format!("{said}does not follow from a line before it by {reason}."));
                        continue;
                    }
                } else if kind == "congruenceDef" {
                    if !((has_form("equalAngles", &t) || has_form("equalSegments", &t))
                        && premises.iter().any(|(_, _, pt)| same_equation(pt, terms)))
                    {
                        notes.push(format!("{said}does not follow from a line before it by {reason}."));
                        continue;
                    }
                } else if kind == "algebra" {
                    if !follows_from(terms, &rows) {
                        notes.push(format!("{said}does not follow from the lines before it."));
                        continue;
                    }
                } else if FORMS.contains(&kind) {
                    if !has_form(kind, &t) {
                        notes.push(format!("{said}does not have the form that reason gives: {}.", form_says(kind)));
                        continue;
                    }
                } else if !kind.is_empty() && kind != "given" {
                    notes.push(format!("{said}is an equation, and {reason} shows two triangles congruent or similar."));
                    continue;
                }
                rows.push(terms.clone());
                premises.push((left.clone(), right.clone(), terms.clone()));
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
    if let Some(prove) = prove {
        let goal = read_statement(&proof_words(prove));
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
        assert!(notes.is_empty() && doubts.is_empty(), "{notes:?} {doubts:?}");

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
text = {{ en = "Complete the proof." }}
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
            (
                &[
                    ("m∠ABD + m∠DBC = m∠ABC", "Angle Addition Postulate"),
                    ("AM = MB", "Definition of midpoint"),
                    ("m∠1 = m∠2", "Vertical angles"),
                ],
                None,
            ),
        ];
        for (case, prove) in valid_cases {
            let proof = JsonValue::Array(case.iter().map(|(s, r)| json!([s, r])).collect());
            let goal = prove.map(|p| json!(p));
            let (notes, doubts) = proof_check(&proof, goal.as_ref());
            assert!(notes.is_empty() && doubts.is_empty(), "{case:?}: notes={notes:?} doubts={doubts:?}");
        }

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
}
