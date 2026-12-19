//! The numbers a problem states, and the numbers a check writes that it does not: a port of `statedIn`, `state`,
//! `stateWords`, `shownIn` and `unstated` in web/core.js, so a check on the DSL path is doubted for the same numbers
//! as one on the page engine's.

use std::collections::{HashMap, HashSet};
use std::sync::OnceLock;

use math_engine_dsl::ast::Program;
use math_engine_dsl::Written;
use math_engine_core::{from_local, NumberMarks, Rational};
use serde_json::Value as JsonValue;

/// Every number a problem states, each in one plain spelling, and each stated number's digits with what each
/// stands for (4 and 40, 6 and 6 for 46), for a check that takes a number apart whole.
#[derive(Clone, Default, Debug)]
pub struct Stated {
    pub numbers: HashSet<String>,
    pub apart: Vec<Vec<(String, String)>>,
}

/// A number in one plain spelling, so that 0.50, .5 and 0.5 are the same number.
pub fn plain(token: &str) -> String {
    let (whole, after) = token.split_once('.').unwrap_or((token, ""));
    // Zeros in front of another digit go: 007 is 7, and 0 stays 0.
    let bytes = whole.as_bytes();
    let mut i = 0;
    while i + 1 < bytes.len() && bytes[i] == b'0' && bytes[i + 1].is_ascii_digit() {
        i += 1;
    }
    let whole = if whole.is_empty() { "0" } else { &whole[i..] };
    let after = after.trim_end_matches('0');
    if after.is_empty() { whole.to_string() } else { format!("{whole}.{after}") }
}

fn noughts(n: usize) -> String {
    "0".repeat(n)
}

impl Stated {
    /// A stated number, and what is given with it: for a decimal such as 0.75, its 75.
    pub fn state(&mut self, token: &str) {
        let (whole, after) = token.split_once('.').unwrap_or((token, ""));
        self.numbers.insert(plain(token));
        if !after.is_empty() {
            self.numbers.insert(plain(whole));
            self.numbers.insert(plain(after));
            self.numbers.insert(plain(&format!("{whole}{after}")));
        }
        let mut digits = Vec::new();
        let w: Vec<char> = whole.chars().collect();
        for (i, c) in w.iter().enumerate() {
            if *c != '0' && c.is_ascii_digit() {
                digits.push((c.to_string(), plain(&format!("{c}{}", noughts(w.len() - 1 - i)))));
            }
        }
        for (i, c) in after.chars().enumerate() {
            if c != '0' && c.is_ascii_digit() {
                digits.push((c.to_string(), format!("0.{}{c}", noughts(i))));
            }
        }
        if digits.len() > 1 {
            self.apart.push(digits);
        }
    }

    pub fn has(&self, number: &str) -> bool {
        self.numbers.contains(number)
    }

    /// Every number some text writes: its digits, a group of thousands with a space, and a percent's rate.
    pub fn state_all(&mut self, text: &str) {
        let text = set_plain(text);
        for token in numbers_in(&text) {
            self.state(&token);
        }
        // 12 500 with a plain space may be one number or two, so it states both.
        for run in spaced_groups(&text) {
            self.state(&run);
        }
        self.state_percents(&text);
    }

    /// A percent states its decimal, and what something grows or shrinks by at that rate: 4.5% states 0.045, 1.045
    /// and 0.955.
    fn state_percents(&mut self, text: &str) {
        let text = ungroup_commas(text);
        let chars: Vec<char> = text.chars().collect();
        let lower: String = text.to_lowercase();
        let lower_chars: Vec<char> = lower.chars().collect();
        let mut i = 0;
        while i < chars.len() {
            let starts = chars[i].is_ascii_digit() || (chars[i] == '.' && chars.get(i + 1).is_some_and(char::is_ascii_digit));
            if !starts || (i > 0 && (chars[i - 1].is_ascii_digit() || chars[i - 1] == '.')) {
                i += 1;
                continue;
            }
            let mut j = i;
            while j < chars.len() && chars[j].is_ascii_digit() {
                j += 1;
            }
            if j < chars.len() && chars[j] == '.' && chars.get(j + 1).is_some_and(char::is_ascii_digit) {
                j += 1;
                while j < chars.len() && chars[j].is_ascii_digit() {
                    j += 1;
                }
            }
            let digits: String = chars[i..j].iter().collect();
            let mut k = j;
            while k < chars.len() && chars[k].is_whitespace() {
                k += 1;
            }
            let rest: String = lower_chars[k.min(lower_chars.len())..].iter().collect();
            let is_percent = rest.starts_with('%')
                || rest.starts_with("\\%")
                || ["percent", "per cent", "por ciento", "por cento"]
                    .iter()
                    .any(|w| rest.starts_with(w) && !rest[w.len()..].starts_with(|c: char| c.is_alphanumeric()));
            if is_percent {
                let digits = if digits.starts_with('.') { format!("0{digits}") } else { digits };
                if let Ok(r) = Rational::parse(&digits) {
                    if let Ok(rate) = r.checked_div(&Rational::from_i64(100)) {
                        for x in [rate.clone(), Rational::from_i64(1) + rate.clone(), Rational::from_i64(1) - rate] {
                            if !x.is_negative() && !x.is_zero() {
                                if let Ok(d) = x.format_decimal() {
                                    self.numbers.insert(plain(&d));
                                }
                            }
                        }
                    }
                }
            }
            i = j;
        }
    }

    /// Numbers written as words, in the two languages the kit ships and in the pack's own words.
    pub fn state_words(&mut self, text: &str, language: &str, own: Option<&JsonValue>) {
        let tables = said();
        let lower = text.to_lowercase();
        let words: Vec<&str> = lower.split(|c: char| !is_letter(c)).filter(|w| !w.is_empty()).collect();
        if let Some(said) = tables.said.get(language) {
            for (i, word) in words.iter().enumerate() {
                let Some(&value) = said.get(*word) else { continue };
                self.state(&value.to_string());
                // "twenty-five" and "treinta y cinco": the tens and the ones together.
                let next = if words.get(i + 1) == Some(&"y") { words.get(i + 2) } else { words.get(i + 1) };
                if (20..100).contains(&value) {
                    if let Some(&n) = next.and_then(|n| said.get(*n)) {
                        if n < 10 {
                            self.state(&(value + n).to_string());
                        }
                    }
                }
            }
            if tables.counting.contains_key(language) {
                self.state_runs(&words, language);
            }
        }
        // A pack in another language gives its own number words, one word or several: "três" = 3.
        if let Some(JsonValue::Object(own)) = own {
            let line = format!(" {} ", words.join(" "));
            for (phrase, value) in own {
                let phrase = phrase.to_lowercase();
                let phrase: Vec<&str> = phrase.split(|c: char| !is_letter(c)).filter(|w| !w.is_empty()).collect();
                if !phrase.is_empty() && line.contains(&format!(" {} ", phrase.join(" "))) {
                    match value {
                        JsonValue::String(s) => self.state(s),
                        other => self.state(&other.to_string()),
                    }
                }
            }
        }
    }

    /// "one hundred twenty" is 120 and "dos mil quinientos" is 2500. A word that cannot go on with the number
    /// before it starts another: "two three-digit numbers" is a 2 and a 3.
    fn state_runs(&mut self, words: &[&str], language: &str) {
        let tables = said();
        let counting = &tables.counting[language];
        let times = &tables.times[language];
        let en = language == "en";
        let (mut total, mut now, mut room, mut last, mut parts): (u64, u64, u64, u64, u32) = (0, 0, 1000, u64::MAX, 0);
        let mut runs: Vec<u64> = Vec::new();
        macro_rules! close {
            () => {{
                if parts > 1 {
                    runs.push(total + now);
                }
                total = 0;
                now = 0;
                room = 1000;
                last = u64::MAX;
                parts = 0;
            }};
        }
        let take = |word: &str, total: &mut u64, now: &mut u64, room: &mut u64, last: &mut u64| -> bool {
            if en && word == "hundred" {
                if *now > 9 || *room == 100 {
                    return false;
                }
                *now = (*now).max(1) * 100;
                *room = 100;
                return true;
            }
            if let Some(&t) = times.get(word) {
                if t >= *last {
                    return false;
                }
                *total += (*now).max(1) * t;
                *now = 0;
                *room = 1000;
                *last = t;
                return true;
            }
            let value = counting[word];
            if value >= *room {
                return false;
            }
            *now += value;
            *room = if value >= 100 { 100 } else if value >= 20 && value % 10 == 0 { 10 } else { 1 };
            true
        };
        for (i, word) in words.iter().enumerate() {
            let counts = counting.contains_key(*word) || times.contains_key(*word) || (en && *word == "hundred");
            if !counts {
                let next = words.get(i + 1).copied().unwrap_or("");
                if parts > 0 && (*word == "and" || *word == "y") && (counting.contains_key(next) || times.contains_key(next)) {
                    continue;
                }
                close!();
                continue;
            }
            if !take(word, &mut total, &mut now, &mut room, &mut last) {
                close!();
                take(word, &mut total, &mut now, &mut room, &mut last);
            }
            parts += 1;
        }
        if parts > 1 {
            runs.push(total + now);
        }
        for run in runs {
            self.state(&run.to_string());
        }
    }
}

fn is_letter(c: char) -> bool {
    c.is_alphabetic() || ('\u{300}'..='\u{36f}').contains(&c)
}

/// 34,206 is one number: a comma between a digit and three more digits groups thousands.
fn ungroup_commas(text: &str) -> String {
    let chars: Vec<char> = text.chars().collect();
    let mut out = String::with_capacity(text.len());
    for (i, &c) in chars.iter().enumerate() {
        if c == ',' && i > 0 && chars[i - 1].is_ascii_digit() {
            let three = chars.get(i + 1..i + 4).is_some_and(|s| s.iter().all(char::is_ascii_digit));
            let after = chars.get(i + 4).is_some_and(char::is_ascii_digit);
            if three && !after {
                continue;
            }
        }
        out.push(c);
    }
    out
}

/// The numbers written in some text: 34,206 is one number, and .75 is 0.75.
pub fn numbers_in(text: &str) -> Vec<String> {
    let chars: Vec<char> = ungroup_commas(text).chars().collect();
    let mut out = Vec::new();
    let mut i = 0;
    while i < chars.len() {
        if chars[i].is_ascii_digit() {
            let mut j = i;
            while j < chars.len() && chars[j].is_ascii_digit() {
                j += 1;
            }
            if j + 1 < chars.len() && chars[j] == '.' && chars[j + 1].is_ascii_digit() {
                j += 1;
                while j < chars.len() && chars[j].is_ascii_digit() {
                    j += 1;
                }
            }
            out.push(chars[i..j].iter().collect());
            i = j;
        } else if chars[i] == '.' && chars.get(i + 1).is_some_and(char::is_ascii_digit) {
            let mut j = i + 1;
            while j < chars.len() && chars[j].is_ascii_digit() {
                j += 1;
            }
            out.push(format!("0{}", chars[i..j].iter().collect::<String>()));
            i = j;
        } else {
            i += 1;
        }
    }
    out
}

/// The numbers a text writes. A digit that ends a name, as in x1, A2 or H2O, is part of the name, and so is what a
/// letter has below it in braces, where that makes the letter one name: a_{12} and a_{n-1}. Below a word, as in
/// \lim_{x \to 3} or \log_{3}, a number is a number.
pub fn written_in(text: &str) -> Vec<String> {
    let mut out = String::new();
    let mut after_name = false;
    let chars: Vec<char> = text.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        let c = chars[i];
        i += 1;
        if c.is_ascii_digit() && after_name {
            continue;
        }
        let letter = i >= 2 && chars[i - 2].is_ascii_alphabetic() && (i < 3 || !(chars[i - 3].is_ascii_alphabetic() || chars[i - 3] == '\\'));
        if c == '_' && letter && chars.get(i) == Some(&'{') {
            if let Some(len) = chars[i..].iter().take(12).position(|d| *d == '}') {
                let below: String = chars[i + 1..i + len].iter().collect();
                if math_engine_core::symbols::one(&format!("a_{{{below}}}")).is_some() {
                    out.push(c);
                    i += len + 1;
                    after_name = false;
                    continue;
                }
            }
        }
        after_name = c.is_ascii_alphabetic() || c == '_' || ('\u{c0}'..='\u{24f}').contains(&c);
        out.push(c);
    }
    numbers_in(&out)
}

const RAISED: &str = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const HALVES: &[(char, &str)] = &[
    ('½', "1/2"), ('⅓', "1/3"), ('⅔', "2/3"), ('¼', "1/4"), ('¾', "3/4"), ('⅕', "1/5"), ('⅖', "2/5"), ('⅗', "3/5"),
    ('⅘', "4/5"), ('⅙', "1/6"), ('⅚', "5/6"), ('⅐', "1/7"), ('⅛', "1/8"), ('⅜', "3/8"), ('⅝', "5/8"), ('⅞', "7/8"),
    ('⅑', "1/9"), ('⅒', "1/10"),
];

/// Numbers set in type the way a book sets them: x³ states a 3, 2½ is 2 1/2, and 12 500 with a thin space is 12500.
pub fn set_plain(text: &str) -> String {
    let chars: Vec<char> = text.chars().collect();
    let mut out = String::new();
    let mut i = 0;
    while i < chars.len() {
        let c = chars[i];
        if let Some(d) = RAISED.chars().position(|r| r == c) {
            out.push('^');
            out.push(char::from(b'0' + d as u8));
            i += 1;
            while i < chars.len() {
                match RAISED.chars().position(|r| r == chars[i]) {
                    Some(d) => out.push(char::from(b'0' + d as u8)),
                    None => break,
                }
                i += 1;
            }
            out.push(' ');
            continue;
        }
        if let Some((_, frac)) = HALVES.iter().find(|(h, _)| *h == c) {
            // A whole number written right before it goes with it: 2½ is 2 1/2.
            if out.ends_with(|ch: char| ch.is_ascii_digit()) {
                out.push(' ');
            }
            out.push_str(frac);
            out.push(' ');
            i += 1;
            continue;
        }
        if matches!(c, '\u{a0}' | '\u{2009}' | '\u{202f}') && i > 0 && chars[i - 1].is_ascii_digit() {
            let three = chars.get(i + 1..i + 4).is_some_and(|s| s.iter().all(char::is_ascii_digit));
            if three && !chars.get(i + 4).is_some_and(char::is_ascii_digit) {
                i += 1;
                continue;
            }
        }
        out.push(c);
        i += 1;
    }
    out
}

/// Runs such as 12 500 and 1 250 000: digits in groups of three after a space.
fn spaced_groups(text: &str) -> Vec<String> {
    let chars: Vec<char> = text.chars().collect();
    let mut out = Vec::new();
    let mut i = 0;
    while i < chars.len() {
        let lead_ok = i == 0 || !(chars[i - 1].is_ascii_digit() || chars[i - 1] == '.' || chars[i - 1] == ',');
        if !chars[i].is_ascii_digit() || !lead_ok {
            i += 1;
            continue;
        }
        let mut j = i;
        while j < chars.len() && chars[j].is_ascii_digit() && j - i < 3 {
            j += 1;
        }
        if j < chars.len() && chars[j].is_ascii_digit() {
            // More than three digits before the first space: not a group.
            while i < chars.len() && chars[i].is_ascii_digit() {
                i += 1;
            }
            continue;
        }
        let mut run: String = chars[i..j].iter().collect();
        let mut groups = 0;
        let mut k = j;
        while k + 3 < chars.len() + 1
            && chars.get(k) == Some(&' ')
            && chars.get(k + 1..k + 4).is_some_and(|s| s.iter().all(char::is_ascii_digit))
            && !chars.get(k + 4).is_some_and(char::is_ascii_digit)
        {
            run.extend(&chars[k + 1..k + 4]);
            groups += 1;
            k += 4;
        }
        if groups > 0 {
            out.push(run);
        }
        i = k.max(j);
    }
    out
}

struct Said {
    said: HashMap<&'static str, HashMap<String, u64>>,
    counting: HashMap<&'static str, HashMap<String, u64>>,
    times: HashMap<&'static str, HashMap<String, u64>>,
}

/// The words for numbers in English and Spanish, as the page engine has them.
fn said() -> &'static Said {
    static SAID: OnceLock<Said> = OnceLock::new();
    SAID.get_or_init(|| {
        let mut en: HashMap<String, u64> = HashMap::new();
        let mut es: HashMap<String, u64> = HashMap::new();
        let put = |m: &mut HashMap<String, u64>, words: &str, n: u64| {
            for w in words.split_whitespace() {
                m.insert(w.to_string(), n);
            }
        };
        for (w, n) in [
            ("zero", 0), ("one", 1), ("two", 2), ("three", 3), ("four", 4), ("five", 5), ("six", 6), ("seven", 7),
            ("eight", 8), ("nine", 9), ("ten", 10), ("eleven", 11), ("twelve", 12), ("thirteen", 13), ("fourteen", 14),
            ("fifteen", 15), ("sixteen", 16), ("seventeen", 17), ("eighteen", 18), ("nineteen", 19), ("twenty", 20),
            ("thirty", 30), ("forty", 40), ("fifty", 50), ("sixty", 60), ("seventy", 70), ("eighty", 80), ("ninety", 90),
            ("hundred", 100), ("thousand", 1000), ("half", 2), ("halves", 2), ("twice", 2), ("double", 2), ("pair", 2),
            ("triple", 3), ("cube", 3), ("cubed", 3), ("cubic", 3), ("dozen", 12), ("first", 1), ("second", 2),
            ("third", 3), ("thirds", 3), ("fourth", 4), ("fourths", 4), ("quarter", 4), ("quarters", 4), ("fifth", 5),
            ("fifths", 5), ("sixth", 6), ("sixths", 6), ("seventh", 7), ("sevenths", 7), ("eighth", 8), ("eighths", 8),
            ("ninth", 9), ("ninths", 9), ("tenth", 10), ("tenths", 10),
        ] {
            en.insert(w.to_string(), n);
        }
        for (w, n) in [
            ("cero", 0), ("un", 1), ("uno", 1), ("una", 1), ("dos", 2), ("tres", 3), ("cuatro", 4), ("cinco", 5),
            ("seis", 6), ("siete", 7), ("ocho", 8), ("nueve", 9), ("diez", 10), ("once", 11), ("doce", 12), ("trece", 13),
            ("catorce", 14), ("quince", 15), ("dieciséis", 16), ("diecisiete", 17), ("dieciocho", 18), ("diecinueve", 19),
            ("veinte", 20), ("treinta", 30), ("cuarenta", 40), ("cincuenta", 50), ("sesenta", 60), ("setenta", 70),
            ("ochenta", 80), ("noventa", 90), ("cien", 100), ("ciento", 100), ("mil", 1000), ("mitad", 2), ("medio", 2),
            ("media", 2), ("doble", 2), ("par", 2), ("triple", 3), ("cubo", 3), ("cúbica", 3), ("cúbico", 3),
            ("docena", 12), ("primero", 1), ("primer", 1), ("primera", 1), ("segundo", 2), ("segunda", 2),
            ("tercero", 3), ("tercer", 3), ("tercera", 3), ("tercio", 3), ("tercios", 3), ("cuarto", 4), ("cuartos", 4),
            ("quinto", 5), ("quintos", 5), ("sexto", 6), ("sextos", 6), ("séptimo", 7), ("séptimos", 7), ("octavo", 8),
            ("octavos", 8), ("noveno", 9), ("novenos", 9), ("décimo", 10), ("décimos", 10),
        ] {
            es.insert(w.to_string(), n);
        }
        // The name of a shape states the number in it.
        for (n, e, s) in [
            (3, "triangle triangles triangular", "triángulo triángulos triangular triangulares"),
            (4, "quadrilateral quadrilaterals tetrahedron tetrahedrons tetrahedra", "cuadrilátero cuadriláteros tetraedro tetraedros"),
            (5, "pentagon pentagons pentagonal", "pentágono pentágonos pentagonal pentagonales"),
            (6, "hexagon hexagons hexagonal", "hexágono hexágonos hexagonal hexagonales"),
            (7, "heptagon heptagons heptagonal", "heptágono heptágonos heptagonal heptagonales"),
            (8, "octagon octagons octagonal octahedron octahedrons octahedra", "octágono octágonos octógono octógonos octagonal octagonales octaedro octaedros"),
            (9, "nonagon nonagons", "nonágono nonágonos eneágono eneágonos"),
            (10, "decagon decagons", "decágono decágonos"),
            (11, "hendecagon hendecagons", "endecágono endecágonos"),
            (12, "dodecagon dodecagons dodecahedron dodecahedrons dodecahedra", "dodecágono dodecágonos dodecaedro dodecaedros"),
            (20, "icosahedron icosahedrons icosahedra", "icosaedro icosaedros"),
        ] {
            put(&mut en, e, n);
            put(&mut es, s, n);
        }
        // Fraction words past tenths: twelfths, twentieths, hundredths.
        for w in ["eleven", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"] {
            let n = en[w];
            en.insert(format!("{w}th"), n);
            en.insert(format!("{w}ths"), n);
        }
        for w in ["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"] {
            let n = en[w];
            let stem = &w[..w.len() - 1];
            en.insert(format!("{stem}ieth"), n);
            en.insert(format!("{stem}ieths"), n);
        }
        put(&mut en, "twelfth twelfths", 12);
        put(&mut en, "hundredth hundredths", 100);
        put(&mut en, "thousandth thousandths", 1000);
        put(&mut en, "million millionth millionths", 1_000_000);
        for (w, n) in [
            ("onceavo", 11), ("doceavo", 12), ("treceavo", 13), ("catorceavo", 14), ("quinceavo", 15), ("dieciseisavo", 16),
            ("diecisieteavo", 17), ("dieciochoavo", 18), ("diecinueveavo", 19), ("veinteavo", 20), ("veintavo", 20),
            ("treintavo", 30), ("cuarentavo", 40), ("cincuentavo", 50), ("centésimo", 100), ("centésima", 100),
            ("milésimo", 1000), ("milésima", 1000), ("millonésimo", 1_000_000), ("millonésima", 1_000_000),
        ] {
            es.insert(w.to_string(), n);
            es.insert(format!("{w}s"), n);
        }
        for (i, w) in [
            "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte", "veintiuno", "veintidós", "veintitrés",
            "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve",
        ]
        .iter()
        .enumerate()
        {
            es.insert(w.to_string(), 16 + i as u64);
        }
        put(&mut es, "dieciseis", 16);
        put(&mut es, "veintiún veintiuna", 21);
        for (i, w) in ["doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"]
            .iter()
            .enumerate()
        {
            let n = (i as u64 + 2) * 100;
            es.insert(w.to_string(), n);
            es.insert(w.replace("os", "as").to_string(), n);
        }
        put(&mut es, "millón millones", 1_000_000);

        let mut counting_en = HashMap::new();
        for w in "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety".split(' ') {
            counting_en.insert(w.to_string(), en[w]);
        }
        let mut counting_es = HashMap::new();
        for w in "un uno una dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis dieciseis diecisiete dieciocho diecinueve veinte veintiuno veintiún veintiuna veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve treinta cuarenta cincuenta sesenta setenta ochenta noventa cien ciento doscientos doscientas trescientos trescientas cuatrocientos cuatrocientas quinientos quinientas seiscientos seiscientas setecientos setecientas ochocientos ochocientas novecientos novecientas".split(' ') {
            if let Some(&n) = es.get(w) {
                counting_es.insert(w.to_string(), n);
            }
        }
        let times_en: HashMap<String, u64> =
            [("hundred", 100), ("thousand", 1000), ("million", 1_000_000)].iter().map(|(w, n)| (w.to_string(), *n)).collect();
        let times_es: HashMap<String, u64> =
            [("mil", 1000), ("millón", 1_000_000), ("millones", 1_000_000)].iter().map(|(w, n)| (w.to_string(), *n)).collect();
        Said {
            said: HashMap::from([("en", en), ("es", es)]),
            counting: HashMap::from([("en", counting_en), ("es", counting_es)]),
            times: HashMap::from([("en", times_en), ("es", times_es)]),
        }
    })
}

/// The marks a language writes its numbers with, from the pack's [numbers.<lang>]: none where they are the kit's own.
pub fn marks_in(numbers: Option<&JsonValue>, language: &str) -> Option<NumberMarks> {
    let table = numbers?.get(language)?.as_object()?;
    let text = |k: &str| table.get(k).map(|v| v.as_str().map(str::to_string).unwrap_or_else(|| v.to_string()));
    let decimal = text("decimal").unwrap_or_else(|| ".".into());
    let thousands = text("thousands").unwrap_or_else(|| if decimal == "," { ".".into() } else { ",".into() });
    let digits = text("digits")
        .filter(|d| d != "0123456789")
        .map(|d| d.chars().map(|c| c.to_string()).collect::<Vec<_>>())
        .filter(|d| d.len() == 10);
    let marks = NumberMarks { decimal, thousands, digits };
    if marks.is_plain() { None } else { Some(marks) }
}

/// What a picture lays out is not what it shows: where a thing is drawn, how large and which way it is turned.
const LAID_OUT: &[&str] = &["at", "size", "turn", "tall", "long", "rays", "as", "fill", "line", "polygon", "circle", "arc"];
const EXPRESSED: &[(&str, &[&str])] = &[
    ("fn", &["fn", "from", "to"]),
    ("poly", &["from", "to"]),
    ("relation", &["relation"]),
    ("t", &["x", "y", "t"]),
    ("r", &["r", "theta"]),
    ("where", &["where"]),
    ("between", &["between", "from", "to"]),
];

fn truthy(v: Option<&JsonValue>) -> bool {
    match v {
        None | Some(JsonValue::Null) | Some(JsonValue::Bool(false)) => false,
        Some(JsonValue::Number(n)) => n.as_f64() != Some(0.0),
        Some(JsonValue::String(s)) => !s.is_empty(),
        Some(_) => true,
    }
}

fn laid_out(holder: &serde_json::Map<String, JsonValue>, name: &str, placed: bool) -> bool {
    let has = |k: &str| holder.contains_key(k);
    (placed && LAID_OUT.contains(&name))
        || (has("scene") && (name == "room" || name == "grid"))
        || (has("plane") && matches!(name, "plane" | "step" | "scale"))
        || (has("shape") && !truthy(holder.get("grid")) && name == "shape")
        || (has("polar") && matches!(name, "polar" | "step" | "spokes" | "angles"))
        || (has("space") && matches!(name, "space" | "step"))
}

fn expressed(holder: &serde_json::Map<String, JsonValue>, name: &str) -> bool {
    EXPRESSED.iter().any(|(kind, names)| holder.contains_key(*kind) && names.contains(&name))
        || (holder.contains_key("plane") && matches!(name, "rectangles" | "slope_field"))
        || (holder.contains_key("sign_chart") && name == "sign_chart")
}

/// What a picture shows of numbers: its labels and its values, as text.
pub fn shown_in(figure: &JsonValue) -> Vec<String> {
    figure_values(figure, false)
}

/// The scale a kind of picture runs on, which it draws and does not state: a number line's ends and step, a bar
/// graph's step and top.
const SCALES: &[(&str, &[&str])] = &[
    ("line", &["line", "step", "labels"]),
    ("bar_graph", &["step", "top", "from"]),
    ("line_graph", &["step", "top", "from"]),
    ("line_plot", &["scale", "step"]),
    ("box_plot", &["scale", "step"]),
    ("histogram", &["step", "top"]),
    ("gantt", &["step"]),
    ("number_chart", &["number_chart", "across"]),
    ("ruler", &["ruler", "marks"]),
    ("protractor", &["from"]),
];

/// Every value a picture holds but for how it is laid out and how its scale runs: what it draws as part of the
/// problem. A strip's part prints its label, and is as long as its number says.
pub fn drawn_in(figure: &JsonValue) -> Vec<String> {
    figure_values(figure, true)
}

/// The words a picture prints, on a label or in a cell, as it draws them: its numbers are where it puts things, how
/// tall a bar stands, which numbers it leaves blank, and not a numeral on the sheet.
pub fn drawn_words_in(figure: &JsonValue) -> Vec<String> {
    values_of(figure, true, true)
}

fn figure_values(figure: &JsonValue, drawn: bool) -> Vec<String> {
    values_of(figure, drawn, false)
}

fn values_of(figure: &JsonValue, drawn: bool, words: bool) -> Vec<String> {
    fn scalar(v: &JsonValue) -> Option<String> {
        match v {
            JsonValue::String(s) => Some(s.clone()),
            JsonValue::Number(n) => Some(n.to_string()),
            _ => None,
        }
    }
    fn walk(v: &JsonValue, placed: bool, drawn: bool, words: bool, out: &mut Vec<String>) {
        match v {
            JsonValue::Null | JsonValue::Bool(_) => {}
            JsonValue::Array(items) => items.iter().for_each(|i| walk(i, placed, drawn, words, out)),
            JsonValue::Object(map) => {
                for (name, value) in map {
                    if name == "scene" {
                        match value {
                            JsonValue::Array(parts) => parts.iter().for_each(|p| walk(p, true, drawn, words, out)),
                            other => walk(other, true, drawn, words, out),
                        }
                        continue;
                    }
                    if drawn && name == "parts" {
                        if let JsonValue::Array(parts) = value {
                            if parts.iter().all(JsonValue::is_array) {
                                parts.iter().for_each(|p| walk(p.get(1).unwrap_or(&JsonValue::Null), placed, drawn, words, out));
                                continue;
                            }
                        }
                    }
                    if drawn && SCALES.iter().any(|(kind, names)| map.contains_key(*kind) && names.contains(&name.as_str())) {
                        continue;
                    }
                    if name == "geometry" {
                        let steps: Vec<&JsonValue> = match value {
                            JsonValue::Array(s) => s.iter().collect(),
                            other => vec![other],
                        };
                        for step in steps {
                            if let JsonValue::Object(step) = step {
                                for key in ["label", "text"] {
                                    if let Some(label) = step.get(key) {
                                        walk(label, placed, drawn, words, out);
                                    }
                                }
                            }
                        }
                        continue;
                    }
                    if !laid_out(map, name, placed) && !expressed(map, name) {
                        walk(value, placed, drawn, words, out);
                    }
                }
            }
            JsonValue::Number(_) if words => {}
            other => out.extend(scalar(other)),
        }
    }
    let mut out = Vec::new();
    walk(figure, false, drawn, words, &mut out);
    out
}

fn scalars(v: &JsonValue, out: &mut Vec<String>) {
    match v {
        JsonValue::String(s) => out.push(s.clone()),
        JsonValue::Number(n) => out.push(n.to_string()),
        JsonValue::Array(items) => items.iter().for_each(|i| scalars(i, out)),
        JsonValue::Object(map) => map.values().for_each(|i| scalars(i, out)),
        _ => {}
    }
}

/// What a problem says, for working out which numbers it states.
pub struct Says<'a> {
    /// Its text in each language, one or several lines.
    pub text: Vec<(&'a str, Vec<&'a str>)>,
    /// Steps a problem prints on the sheet, in each language: stated as well (an example's are not).
    pub steps: Vec<(&'a str, Vec<&'a str>)>,
    pub figure: Option<&'a JsonValue>,
    pub given: Option<&'a JsonValue>,
    pub choices: Option<&'a JsonValue>,
    /// The pack's [numbers] table and its number_words.
    pub numbers: Option<&'a JsonValue>,
    pub number_words: Option<&'a JsonValue>,
}

/// Every number a problem states: in its text, in a solution it shows on the sheet, in its picture and in its given.
pub fn stated_in(says: &Says) -> Stated {
    let mut set = Stated::default();
    for (language, lines) in says.text.iter().chain(&says.steps) {
        let marks = marks_in(says.numbers, language);
        let own = says.number_words.and_then(|w| w.get(*language));
        for line in lines {
            // Read the language's way, 2,5 is 2.5, and read the kit's way as well.
            if let Some(marks) = &marks {
                set.state_all(&from_local(line, marks));
            }
            set.state_all(line);
            set.state_words(line, language, own);
        }
    }
    let mut more = Vec::new();
    if let Some(given) = says.given {
        scalars(given, &mut more);
    }
    if let Some(choices) = says.choices {
        scalars(choices, &mut more);
    }
    for one in more {
        set.state_all(&one);
    }
    if let Some(figure) = says.figure {
        set.state_figure(figure, says.numbers);
    }
    set
}

impl Stated {
    /// What a picture prints is stated too: each label, read the kit's way and each language's. A problem's words are
    /// read once, and the numbers its picture adds to them (stated_in with the figure is this on top of without).
    pub fn state_figure(&mut self, figure: &JsonValue, numbers: Option<&JsonValue>) {
        let shown = shown_in(figure);
        for one in &shown {
            self.state_all(one);
        }
        if let Some(JsonValue::Object(langs)) = numbers {
            for language in langs.keys() {
                if let Some(marks) = marks_in(numbers, language) {
                    for one in &shown {
                        self.state_all(&from_local(one, &marks));
                    }
                }
            }
        }
    }
}

/// 0, 1, 2 and the powers of ten, 1000 as much as 0.01, belong to counting itself: no problem needs to state them.
pub(crate) fn counting_number(n: &str) -> bool {
    matches!(n, "0" | "1" | "2")
        || (n.len() > 1 && n.starts_with("10") && n[1..].chars().all(|c| c == '0'))
        || (n.starts_with("0.") && n[2..].ends_with('1') && n[2..n.len() - 1].chars().all(|c| c == '0'))
}

/// The numbers a check writes that its problem does not state. A place in a list, row[3], is not a number of the
/// problem, and neither is one the check marks with known(), there or in another piece of the problem's code.
pub fn unstated(program: &Program, stated: &Stated, known: &[String]) -> Vec<String> {
    let all = math_engine_dsl::written(program);
    let mut taken: HashSet<String> = known.iter().map(|k| plain(k)).collect();
    let mut wrote: HashSet<String> = HashSet::new();
    for w in &all {
        let tokens = if w.is_text { written_in(&w.token) } else { vec![w.token.clone()] };
        for t in tokens {
            wrote.insert(plain(&t));
            if w.known {
                taken.insert(plain(&t));
            }
        }
    }
    // A number the check takes apart whole: each of its digits is there, as the digit or as what it stands for.
    let mut apart: HashSet<String> = HashSet::new();
    for digits in &stated.apart {
        if digits.iter().all(|(d, v)| wrote.contains(d) || wrote.contains(v)) {
            for (d, v) in digits {
                apart.insert(d.clone());
                apart.insert(v.clone());
            }
        }
    }
    let mut out: Vec<String> = Vec::new();
    let mut seen: Vec<String> = Vec::new();
    let mut weigh = |token: &str, shown: Option<&str>| {
        let number = plain(token);
        if stated.has(&number) || apart.contains(&number) || taken.contains(&number) || counting_number(&number) || seen.contains(&number) {
            return;
        }
        seen.push(number.clone());
        out.push(match shown {
            Some(how) => format!("{number} (written {how})"),
            None => number,
        });
    };
    for w in &all {
        if w.known || w.not_a_number {
            continue;
        }
        if w.is_text {
            for t in written_in(&w.token) {
                weigh(&t, None);
            }
            continue;
        }
        // range(1, 7) stops before 7: the end is the problem's own where the number before it is.
        let whole: Option<i64> = w.token.parse().ok();
        if let (Some(d), Some(n)) = (w.range_end, whole) {
            if stated.has(&(n + d).to_string()) {
                continue;
            }
        }
        if let (true, Some(n)) = (w.after_lt, whole) {
            if stated.has(&(n - 1).to_string()) {
                continue;
            }
        }
        // A negative number is its digits, with the sign the check writes as a minus.
        weigh(w.token.trim_start_matches('-'), w.shown.as_deref());
    }
    out
}

/// The doubt for numbers a piece of code writes and the problem does not state, in the page engine's words.
pub fn unstated_doubt(name: &str, odd: &[String]) -> String {
    let what = if name == "check" || name == "cross_check" { "check" } else { "trap" };
    format!(
        "{name} uses {}, which the problem does not state. If the problem's numbers lead to {}, work {} out from those in \
         the {what}, and write a mixed number or a decimal the way the problem does, as F(\"1 3/4\"). A fact the problem \
         takes as known, such as 60 minutes in an hour, is written known(60).",
        odd.join(", "),
        if odd.len() > 1 { "them" } else { "it" },
        if odd.len() > 1 { "them" } else { "it" },
    )
}

/// A problem that asks for its own number in another form has nothing to work out but the form: 5/8 as a decimal,
/// 0.35 as a fraction. Its check hands the number back, and that is not the answer written down where the number is
/// the only one the problem states, in every language, and the answer is written another way.
pub fn restated(program: &Program, text: &[(&str, Vec<&str>)], answer: &str) -> bool {
    if let Some(tokens) = handed_back(program) {
        return restated_list(&tokens, text, answer);
    }
    let wrote: Vec<Written> = math_engine_dsl::written(program);
    let token = match wrote.as_slice() {
        [one] => one.token.trim().to_string(),
        [a, b] if !a.is_text && !b.is_text => {
            // F(5, 8) and 5 / 8 are both the fraction 5/8 written down.
            let shape = match &program.result {
                math_engine_dsl::ast::Expr::Call { name, args } => name == "F" && args.len() == 2,
                math_engine_dsl::ast::Expr::Binary { op: math_engine_dsl::ast::BinOp::Div, .. } => true,
                _ => false,
            };
            if !shape {
                return false;
            }
            format!("{}/{}", a.token, b.token)
        }
        _ => return false,
    };
    let body = token.trim_start_matches(['-', '−']).trim().to_string();
    if Rational::parse(answer).is_err() || Rational::parse(&body).is_err() {
        return false;
    }
    let bare_answer = answer.trim().trim_start_matches(['-', '−']).trim();
    if math_engine_core::text::as_read(&body) == math_engine_core::text::as_read(bare_answer) {
        return false;
    }
    let mut found = 0;
    let alone = text.iter().all(|(_, lines)| {
        lines.iter().all(|line| {
            let plain_line = set_plain(line);
            let (rest, n) = cut_number(&plain_line, &body);
            found += n;
            numbers_in(&rest).is_empty()
        })
    });
    alone && found > 0
}

/// The numbers of a check that is a list and nothing else, each as it is written: [F(1, 2), F("0.75"), 5] gives 1/2,
/// 0.75 and 5. None for a check of any other shape.
fn handed_back(program: &Program) -> Option<Vec<String>> {
    use math_engine_dsl::ast::Expr;
    let Expr::List(items) = &program.result else { return None };
    if !program.statements.is_empty() || items.len() < 2 {
        return None;
    }
    items
        .iter()
        .map(|item| {
            let token = match item {
                Expr::Number(n) => math_engine_dsl::literal_text(n),
                Expr::Call { name, args } if name == "F" => match args.as_slice() {
                    [Expr::Number(n)] => math_engine_dsl::literal_text(n),
                    [Expr::Str(t)] => t.trim().to_string(),
                    [Expr::Number(a), Expr::Number(b)] => format!("{}/{}", math_engine_dsl::literal_text(a), math_engine_dsl::literal_text(b)),
                    _ => return None,
                },
                _ => return None,
            };
            Rational::parse(&token).is_ok().then_some(token)
        })
        .collect()
}

/// The same for several numbers: "Write each as a decimal: 1/2, 3/4 and 5/8." The check hands each back as the
/// problem writes it, [F(1, 2), F(3, 4), F(5, 8)], each language states those numbers and no other (how many there
/// are may be said), and the answer writes at least one of them another way.
fn restated_list(tokens: &[String], text: &[(&str, Vec<&str>)], answer: &str) -> bool {
    let said = math_engine_core::value::answer_items(answer);
    if text.is_empty() || said.len() != tokens.len() || said.iter().any(|one| Rational::parse(one).is_err()) {
        return false;
    }
    let read = |t: &str| math_engine_core::text::as_read(t.trim());
    if said.iter().all(|one| tokens.iter().any(|t| read(t) == read(one))) {
        return false;
    }
    let mut longest = tokens.to_vec();
    longest.sort_by(|a, b| b.len().cmp(&a.len()).then(a.cmp(b)));
    longest.dedup();
    let count = tokens.len().to_string();
    text.iter().all(|(_, lines)| {
        let mut rest = set_plain(&lines.join(" \n "));
        let mut seen = 0;
        for token in &longest {
            let (cut, n) = cut_number(&rest, token);
            rest = cut;
            seen += usize::from(n > 0);
        }
        seen == longest.len() && numbers_in(&rest).iter().all(|n| plain(n) == count)
    })
}

/// The text with each place `number` stands alone taken out, and how many there were.
fn cut_number(text: &str, number: &str) -> (String, usize) {
    let mut out = String::new();
    let mut found = 0;
    let mut rest = text;
    while let Some(at) = rest.find(number) {
        let before = rest[..at].chars().last();
        let after: String = rest[at + number.len()..].chars().take(2).collect();
        let lead_ok = before.is_none_or(|c| !(c.is_ascii_digit() || c == '.' || c == ',' || c == '/'));
        let mut a = after.chars();
        let (a0, a1) = (a.next(), a.next());
        let tail_ok = !(a0.is_some_and(|c| c.is_ascii_digit() || c == '/')
            || (a0.is_some_and(|c| c == '.' || c == ',') && a1.is_some_and(|c| c.is_ascii_digit())));
        if lead_ok && tail_ok {
            out.push_str(&rest[..at]);
            out.push(' ');
            found += 1;
        } else {
            out.push_str(&rest[..at + number.len()]);
        }
        rest = &rest[at + number.len()..];
    }
    out.push_str(rest);
    (out, found)
}

/// A trap that writes down a number the problem states, and nothing it does not, reads the wrong answer off the
/// problem the way a student with the gap would: that is its working.
pub fn reads_off(program: &Program, stated: &Stated) -> bool {
    let wrote = math_engine_dsl::written(program);
    wrote.iter().all(|w| !w.is_text || Rational::parse(&w.token).is_ok())
        && wrote.iter().any(|w| {
            let tokens = if w.is_text { numbers_in(&w.token) } else { vec![w.token.clone()] };
            tokens.iter().any(|t| stated.has(&plain(t)))
        })
        && unstated(program, stated, &[]).is_empty()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn says_text(lines: &[&str]) -> Stated {
        let says = Says {
            text: vec![("en", lines.to_vec())],
            steps: vec![],
            figure: None,
            given: None,
            choices: None,
            numbers: None,
            number_words: None,
        };
        stated_in(&says)
    }

    #[test]
    fn reads_numbers_the_ways_problems_write_them() {
        let s = says_text(&["A tank is 34,206 litres, 2½ feet deep and 4.5% salt, with twenty-five fish and one hundred twenty rocks."]);
        for n in ["34206", "2", "4.5", "0.045", "1.045", "0.955", "25", "120", "5", "45"] {
            assert!(s.has(n), "{n} should be stated");
        }
        assert!(!s.has("3"));
        let mut es = Stated::default();
        es.state_words("dos mil quinientos y treinta y cinco", "es", None);
        assert!(es.has("2535") && es.has("35") && es.has("2"));
    }

    #[test]
    fn plain_spellings() {
        assert_eq!(plain("0.50"), "0.5");
        assert_eq!(plain("007"), "7");
        assert_eq!(plain("0"), "0");
        assert_eq!(plain(".5"), "0.5");
        assert_eq!(plain("000"), "0");
        assert!(counting_number("1000") && counting_number("0.01") && !counting_number("20") && !counting_number("0.02"));
    }
}
