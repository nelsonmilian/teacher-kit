use kit_math::{from_local, NumberMarks, Poly, Rational, Value};

use crate::eval::values_equal;

// The equations of numbers a line of words writes, each checked: "5 + 5 + 5 = 16, where 5 + 5 + 5 is 15". Math is
// read between \( \) and \[ \], and among plain words an equation runs as far as its numbers and signs do. Someone's
// words in quotation marks are a mistake shown on purpose, and are left as they are.

/// A sign that makes a side something worked out, and not one number as it is written.
fn typed_sign(side: &str) -> bool {
    let chars: Vec<char> = side.chars().collect();
    chars.iter().enumerate().any(|(i, c)| i > 0 && "+-−×·*÷/^".contains(*c))
        || ["\\times", "\\cdot", "\\div", "\\frac", "\\dfrac", "\\tfrac", "\\sqrt", "√", "("].iter().any(|s| side.contains(s))
}

const ONWARD: &[&str] = &[
    "of", "de", "del", "times", "veces", "por", "by", "over", "sobre", "minus", "plus", "menos", "más", "mas", "than",
    "que", "x", "entre", "divided", "dividido", "multiplied", "multiplicado", "squared", "cubed", "al",
];
const SCALED: &[&str] = &[
    "hundred", "hundreds", "thousand", "thousands", "million", "millions", "billion", "billions", "dozen", "dozens",
    "tens", "ones", "score", "cien", "ciento", "cientos", "centena", "centenas", "mil", "miles", "millón", "millon",
    "millones", "decena", "decenas", "docena", "docenas", "unidades", "percent", "per", "por", "halves", "half",
    "third", "thirds", "quarter", "quarters", "fourth", "fourths", "fifth", "fifths", "sixth", "sixths", "seventh",
    "sevenths", "eighth", "eighths", "ninth", "ninths", "tenth", "tenths", "twelfth", "twelfths", "hundredth",
    "hundredths", "thousandth", "thousandths", "medio", "medios", "tercio", "tercios", "cuarto", "cuartos", "quinto",
    "quintos", "sexto", "sextos", "séptimo", "séptimos", "septimo", "septimos", "octavo", "octavos", "noveno",
    "novenos", "décimo", "décimos", "decimo", "decimos", "centésimo", "centésimos", "centesimo", "centesimos",
    "milésimo", "milésimos", "milesimo", "milesimos", "cent", "cents", "dollar", "dollars", "pennies", "penny",
    "nickel", "nickels", "dime", "dimes", "centavo", "centavos", "dólar", "dolar", "dólares", "dolares", "euro",
    "euros", "pound", "pounds", "pence", "square", "cubic", "cuadrado", "cuadrados", "cúbico", "cúbicos", "cubico",
    "cubicos",
];
/// Unit words, by their short names and the words for them: an amount after a number is that number of something.
pub const UNIT_NAMES: &[&str] = &[
    "in", "inch", "inches", "pulgada", "pulgadas", "pulg", "ft", "foot", "feet", "pie", "pies", "yd", "yard", "yards",
    "yarda", "yardas", "mi", "mile", "miles", "milla", "millas", "mm", "millimeter", "millimeters", "millimetre",
    "millimetres", "milimetro", "milimetros", "cm", "centimeter", "centimeters", "centimetre", "centimetres",
    "centimetro", "centimetros", "m", "meter", "meters", "metre", "metres", "metro", "metros", "km", "kilometer",
    "kilometers", "kilometre", "kilometres", "kilometro", "kilometros", "oz", "ounce", "ounces", "onza", "onzas", "lb",
    "lbs", "pound", "pounds", "libra", "libras", "t", "ton", "tons", "tonelada", "toneladas", "mg", "milligram",
    "milligrams", "miligramo", "miligramos", "g", "gram", "grams", "gramo", "gramos", "kg", "kilogram", "kilograms",
    "kilogramo", "kilogramos", "fl oz", "c", "cup", "cups", "taza", "tazas", "pt", "pint", "pints", "pinta", "pintas",
    "qt", "quart", "quarts", "cuarto", "cuartos", "gal", "gallon", "gallons", "galon", "galones", "ml", "milliliter",
    "milliliters", "millilitre", "millilitres", "mililitro", "mililitros", "l", "liter", "liters", "litre", "litres",
    "litro", "litros", "s", "sec", "second", "seconds", "segundo", "segundos", "seg", "min", "minute", "minutes",
    "minuto", "minutos", "h", "hr", "hrs", "hour", "hours", "hora", "horas", "d", "day", "days", "dia", "dias", "wk",
    "week", "weeks", "semana", "semanas", "mo", "month", "months", "mes", "meses", "yr", "year", "years", "ano", "anos",
];

/// A name in small letters without its accents or a full stop after it: "Días" and "ft." are dias and ft.
pub fn bare(text: &str) -> String {
    let lower: String = text.trim().to_lowercase().chars().map(unaccent).collect();
    let lower = lower.strip_suffix('.').unwrap_or(&lower).to_string();
    lower.split_whitespace().collect::<Vec<_>>().join(" ")
}

pub fn unaccent(c: char) -> char {
    match c {
        'á' | 'à' | 'â' | 'ä' | 'ã' | 'å' => 'a',
        'é' | 'è' | 'ê' | 'ë' => 'e',
        'í' | 'ì' | 'î' | 'ï' => 'i',
        'ó' | 'ò' | 'ô' | 'ö' | 'õ' => 'o',
        'ú' | 'ù' | 'û' | 'ü' => 'u',
        'ñ' => 'n',
        'ç' => 'c',
        'Á' | 'À' | 'Â' | 'Ä' | 'Ã' | 'Å' => 'A',
        'É' | 'È' | 'Ê' | 'Ë' => 'E',
        'Í' | 'Ì' | 'Î' | 'Ï' => 'I',
        'Ó' | 'Ò' | 'Ô' | 'Ö' | 'Õ' => 'O',
        'Ú' | 'Ù' | 'Û' | 'Ü' => 'U',
        'Ñ' => 'N',
        'Ç' => 'C',
        other => other,
    }
}

fn scaled(word: &str) -> bool {
    let w = word.trim_end_matches(['.', ',', ';', ':', '!', '?', ')']);
    !w.is_empty() && (SCALED.contains(&w.to_lowercase().as_str()) || UNIT_NAMES.contains(&bare(w).as_str()))
}

/// Text with someone's words, in quotation marks, blanked.
pub fn unquoted(text: &str) -> String {
    const PAIRS: &[(char, &[char])] = &[('"', &['"']), ('“', &['”']), ('«', &['»']), ('„', &['“', '”']), ('‘', &['’'])];
    let chars: Vec<char> = text.chars().collect();
    let mut out = String::with_capacity(text.len());
    let mut i = 0;
    while i < chars.len() {
        if let Some((_, closes)) = PAIRS.iter().find(|(o, _)| *o == chars[i]) {
            if let Some(end) = chars[i + 1..].iter().position(|c| closes.contains(c)) {
                out.push(' ');
                i += end + 2;
                continue;
            }
        }
        out.push(chars[i]);
        i += 1;
    }
    out
}

/// Text split into plain words and math: \( \) and \[ \].
pub fn segments(text: &str) -> Vec<(bool, String)> {
    let mut out = Vec::new();
    let mut rest = text;
    loop {
        let open = [("\\(", "\\)"), ("\\[", "\\]")]
            .iter()
            .filter_map(|(o, c)| rest.find(o).map(|at| (at, *o, *c)))
            .min_by_key(|(at, _, _)| *at);
        let Some((at, o, c)) = open else { break };
        let Some(len) = rest[at + o.len()..].find(c) else { break };
        if at > 0 {
            out.push((false, rest[..at].to_string()));
        }
        out.push((true, rest[at + o.len()..at + o.len() + len].trim().to_string()));
        rest = &rest[at + o.len() + len + c.len()..];
    }
    if !rest.is_empty() {
        out.push((false, rest.to_string()));
    }
    out
}

/// The units a side of an equation in math carries, \text{ cm}, each once.
fn tex_units(side: &str) -> String {
    let mut units: Vec<String> = Vec::new();
    for cmd in ["\\text", "\\mathrm", "\\textrm", "\\mbox"] {
        let mut rest = side;
        while let Some(at) = rest.find(cmd) {
            let after = rest[at + cmd.len()..].trim_start();
            if let Some((inside, r)) = read_braced(after) {
                let one = bare(&inside);
                if !one.is_empty() && !units.contains(&one) {
                    units.push(one);
                }
                rest = r;
            } else {
                break;
            }
        }
    }
    units.sort();
    units.join(" ")
}

/// Whether two sides of an equation, a unit written on some of them, are a conversion of that unit apart: 120 and 2
/// beside hours, 144 and 1 beside sq ft.
fn conversion_apart(sides: &[String], word: &str) -> bool {
    const BASES: &[&str] = &[
        "in", "ft", "yd", "mi", "mm", "cm", "m", "km", "oz", "lb", "T", "mg", "g", "kg", "fl oz", "c", "pt", "qt", "gal",
        "mL", "L", "s", "min", "h", "d", "wk", "mo", "yr",
    ];
    let Ok(unit) = kit_math::Unit::parse(word) else { return false };
    let values: Vec<Rational> = sides
        .iter()
        .filter_map(|s| match side_value(s, true) {
            Some(Value::Rational(r)) => Some(r),
            _ => None,
        })
        .collect();
    let mut factors = Vec::new();
    for base in BASES {
        for prefix in ["", "sq ", "cu "] {
            let Ok(other) = kit_math::Unit::parse(&format!("{prefix}{base}")) else { continue };
            if let Ok(f) = unit.conversion_to(&other, "=") {
                if f != Rational::one() {
                    factors.push(f);
                }
            }
        }
    }
    values.iter().any(|a| {
        values.iter().any(|b| !b.is_zero() && a.checked_div(b).is_ok_and(|ratio| factors.contains(&ratio)))
    })
}

struct Equation {
    sides: Vec<String>,
    math: bool,
}

fn claims_other(s: &str) -> bool {
    const CMDS: &[&str] = &[
        "approx", "neq", "ne", "le", "ge", "leq", "geq", "lt", "gt", "pm", "mp", "equiv", "sim", "simeq", "cong",
        "propto", "stackrel", "overset",
    ];
    s.contains(['<', '>', '≈', '≠', '≤', '≥']) || s.contains("\\begin") || {
        let mut found = false;
        for (at, _) in s.match_indices('\\') {
            let name: String = s[at + 1..].chars().take_while(|c| c.is_ascii_alphabetic()).collect();
            if CMDS.contains(&name.as_str()) {
                found = true;
                break;
            }
        }
        found
    }
}

fn equations(text: &str, marks: Option<&NumberMarks>) -> Vec<Equation> {
    let mut local = text.replace("{,}", ",");
    if let Some(m) = marks {
        local = from_local(&local, m);
    }
    let mut found = Vec::new();
    for (math, part) in segments(&unquoted(&local)) {
        if math {
            if claims_other(&part) {
                continue;
            }
            let mut sides = Vec::new();
            let (mut depth, mut from) = (0i32, 0usize);
            let bytes = part.as_bytes();
            let mut i = 0;
            while i < bytes.len() {
                match bytes[i] {
                    b'\\' => i += 1,
                    b'{' => depth += 1,
                    b'}' => depth -= 1,
                    b'=' if depth == 0 => {
                        sides.push(part[from..i].to_string());
                        from = i + 1;
                    }
                    _ => {}
                }
                i += 1;
            }
            if sides.is_empty() {
                continue;
            }
            sides.push(part[from..].to_string());
            // Sides with different units, 60 \text{ min} = 1 \text{ h}, are one amount written two ways.
            // A unit on one side only, 2 \times 15 = 30 \text{ ft}, is the same amount, and is compared. A word that
            // makes a number another, 3 \text{ hundred}, is not.
            let units: Vec<String> = sides.iter().map(|s| tex_units(s)).collect();
            let counted: Vec<&String> = units.iter().filter(|u| !u.is_empty()).collect();
            let two_units = counted.iter().any(|u| *u != counted[0]);
            let scaling = units.iter().any(|u| u.split(' ').any(|w| SCALED.contains(&w) && !UNIT_NAMES.contains(&w)));
            if two_units || scaling {
                continue;
            }
            // 60 + 60 = 2 \text{ h} is 120 minutes written in hours: sides a conversion of the unit apart are one amount.
            if counted.len() != units.len() && !counted.is_empty() && conversion_apart(&sides, counted[0]) {
                continue;
            }
            found.push(Equation { sides, math: true });
            continue;
        }
        for piece in split_pieces(&part) {
            let words: Vec<&str> = piece.split_whitespace().collect();
            let token = |w: &str| !w.is_empty() && w.chars().all(|c| "0123456789()+-−*/.·×÷^%$,=".contains(c));
            let mut at = 0;
            while at < words.len() {
                if !token(words[at]) {
                    at += 1;
                    continue;
                }
                let start = at;
                while at < words.len() && token(words[at]) {
                    at += 1;
                }
                let run = words[start..at].join(" ");
                if !run.contains('=') {
                    continue;
                }
                let is_sign = |w: &str| w.chars().count() == 1 && "+-−*/·×÷^".contains(w);
                if is_sign(words[start]) || run.ends_with(|c: char| "+-−*/·×÷^".contains(c)) {
                    continue;
                }
                let before = start.checked_sub(1).map(|i| words[i]);
                let after = words.get(at).copied();
                if let Some(b) = before {
                    let lower = b.to_lowercase();
                    let and_fraction = ["and", "y", "e", "et"].contains(&lower.as_str())
                        && start >= 2
                        && words[start - 2].chars().all(|c| c.is_ascii_digit())
                        && is_plain_fraction(words[start]);
                    if ONWARD.contains(&lower.as_str()) || and_fraction {
                        continue;
                    }
                }
                if let Some(a) = after {
                    let a2 = a.trim_end_matches(['.', ',', ';', ':', '!', '?']).to_lowercase();
                    if ONWARD.contains(&a2.as_str()) || scaled(a) {
                        continue;
                    }
                }
                let sides: Vec<String> = run.split('=').map(str::to_string).collect();
                if sides.iter().any(|s| s.trim().is_empty()) || sides[0].ends_with(['<', '>', '!']) {
                    continue;
                }
                found.push(Equation { sides, math: false });
            }
        }
    }
    found
}

fn is_plain_fraction(w: &str) -> bool {
    let Some((a, b)) = w.split_once('/') else { return false };
    !a.is_empty() && !b.is_empty() && a.chars().all(|c| c.is_ascii_digit()) && b.chars().all(|c| c.is_ascii_digit())
}

/// Plain words cut where a sentence or a clause ends: ; ? ! anywhere, a full stop or a comma before a space, a
/// colon before a space.
fn split_pieces(text: &str) -> Vec<String> {
    let chars: Vec<char> = text.chars().collect();
    let mut out = Vec::new();
    let mut cur = String::new();
    for (i, &c) in chars.iter().enumerate() {
        let next_space = chars.get(i + 1).is_none_or(|n| n.is_whitespace());
        let cut = matches!(c, ';' | '?' | '!') || (matches!(c, '.' | ',') && next_space) || (c == ':' && chars.get(i + 1).is_some_and(|n| n.is_whitespace()));
        if cut {
            out.push(std::mem::take(&mut cur));
        } else {
            cur.push(c);
        }
    }
    out.push(cur);
    out
}

/// The value one side of an equation is, or None where it is not numbers alone.
fn side_value(side: &str, math: bool) -> Option<Value> {
    let s = side.trim();
    if s.is_empty() || !s.chars().any(|c| c.is_ascii_digit()) {
        return None;
    }
    if s.contains("{}") || s.contains("{given.") || s.contains("{kept.") || s.contains("...") || s.contains('…')
        || s.contains("\\overline") || s.contains("dots") || s.contains([':', '<', '>', '≤', '≥', '≈', '≠', '&'])
    {
        return None;
    }
    let mut s = drop_colour(s);
    for (from, to) in [
        ("\\displaystyle", " "), ("\\quad", " "), ("\\qquad", " "), ("\\,", ""), ("\\;", " "), ("\\:", " "),
        ("\\!", ""), ("\\ ", " "), ("\\bigg", ""), ("\\Bigg", ""), ("\\big", ""), ("\\Big", ""),
        ("^{\\circ}", " "), ("^\\circ", " "), ("°", " "), ("¢", " "), ("\\%", "%"),
    ] {
        s = s.replace(from, to);
    }
    s = percent_as_fraction(&s);
    if math {
        s = strip_latex_text(&s);
    }
    let norm = normalize_latex_arith(&s)?;
    if has_two_numbers_apart(&norm) {
        return None;
    }
    let expr = crate::parse(&norm).ok()?;
    let outcome = crate::Evaluator::new(None, None).eval_program(&expr).ok()?;
    match outcome.value {
        v @ (Value::Rational(_) | Value::Radical(_) | Value::Pi(_)) => Some(v),
        _ => None,
    }
}

fn drop_colour(s: &str) -> String {
    let mut out = s.to_string();
    for cmd in ["\\textcolor", "\\color"] {
        while let Some(at) = out.find(cmd) {
            let mut rest = out[at + cmd.len()..].trim_start();
            if rest.starts_with('[') {
                rest = rest.find(']').map(|e| &rest[e + 1..]).unwrap_or(rest).trim_start();
            }
            match read_braced(rest) {
                Some((_, r)) => {
                    let r = r.to_string();
                    out = format!("{}{}", &out[..at], r);
                }
                None => break,
            }
        }
    }
    out
}

/// 15% is 15/100.
fn percent_as_fraction(s: &str) -> String {
    let chars: Vec<char> = s.chars().collect();
    let mut out = String::new();
    let mut i = 0;
    while i < chars.len() {
        if chars[i].is_ascii_digit() && (i == 0 || !(chars[i - 1].is_ascii_digit() || chars[i - 1] == '.')) {
            let mut j = i;
            while j < chars.len() && (chars[j].is_ascii_digit() || chars[j] == '.') {
                j += 1;
            }
            let mut k = j;
            while k < chars.len() && chars[k] == ' ' {
                k += 1;
            }
            if chars.get(k) == Some(&'%') {
                let n: String = chars[i..j].iter().collect();
                out.push_str(&format!("({n}/100)"));
                i = k + 1;
                continue;
            }
            out.extend(&chars[i..j]);
            i = j;
            continue;
        }
        out.push(chars[i]);
        i += 1;
    }
    out
}

/// Two numbers with only a space between them are two readings of one, and are left alone.
fn has_two_numbers_apart(s: &str) -> bool {
    let chars: Vec<char> = s.chars().collect();
    for i in 0..chars.len() {
        if chars[i].is_ascii_digit() {
            let mut j = i + 1;
            while j < chars.len() && chars[j] == ' ' {
                j += 1;
            }
            if j > i + 1 && chars.get(j).is_some_and(char::is_ascii_digit) {
                return true;
            }
        }
    }
    false
}

/// A side as a reader sees it: \frac{5}{12} is 5/12, \times is ×.
pub fn plain_math(side: &str) -> String {
    let mut s = side.replace("\\left", "").replace("\\right", "").replace("\\dfrac", "\\frac").replace("\\tfrac", "\\frac");
    for cmd in ["\\text", "\\mathrm"] {
        while let Some(at) = s.find(cmd) {
            match read_braced(&s[at + cmd.len()..]) {
                Some((inside, rest)) => s = format!("{}{}{}", &s[..at], inside, rest),
                None => break,
            }
        }
    }
    while let Some(at) = s.find("\\frac") {
        let Some((top, r1)) = read_braced(&s[at + 5..]) else { break };
        let Some((bottom, r2)) = read_braced(r1) else { break };
        let top = if top.contains(" + ") || top.contains(" - ") { format!("({top})") } else { top };
        let simple = bottom.trim().chars().all(|c| c.is_ascii_alphanumeric() || c == '.');
        let bottom = if simple { bottom.trim().to_string() } else { format!("({bottom})") };
        s = format!("{}{top}/{bottom}{}", &s[..at], r2);
    }
    while let Some(at) = s.find("\\sqrt") {
        let Some((inside, rest)) = read_braced(&s[at + 5..]) else { break };
        let simple = inside.trim().chars().all(|c| c.is_ascii_alphanumeric() || c == '.');
        let inside = if simple { inside.trim().to_string() } else { format!("({inside})") };
        s = format!("{}√{inside}{}", &s[..at], rest);
    }
    for (from, to) in [("\\times", "×"), ("\\cdot", "·"), ("\\div", "÷"), ("\\pi", "π"), ("\\%", "%"), ("\\$", "$"), ("\\,", "")] {
        s = s.replace(from, to);
    }
    let mut out = String::new();
    let mut rest = s.as_str();
    while let Some(at) = rest.find(['^', '_']) {
        out.push_str(&rest[..=at]);
        rest = &rest[at + 1..];
        if let Some((inside, r)) = read_braced(rest) {
            out.push_str(&inside);
            rest = r;
        }
    }
    out.push_str(rest);
    out.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// Each equation of numbers in a line of words that does not hold, said as "5 + 5 + 5 = 16, where 5 + 5 + 5 is 15".
/// marks: how the line's language writes numbers, 2,5 for 2.5, where that is not the kit's way.
/// The equations of numbers a line writes that hold, each as written: what a key's words may say because it is so.
pub fn typed_holding(text: &str, marks: Option<&NumberMarks>) -> Vec<String> {
    let mut out = Vec::new();
    for equation in equations(text, marks) {
        let values: Vec<Option<Value>> = equation.sides.iter().map(|s| side_value(s.trim(), equation.math)).collect();
        let Some(Some(first)) = values.first() else { continue };
        if values.iter().all(|v| v.as_ref().is_some_and(|v| values_equal(v, first).unwrap_or(false))) {
            out.push(equation.sides.join(" = "));
        }
    }
    out
}

pub fn typed_wrong(text: &str, marks: Option<&NumberMarks>) -> Vec<String> {
    let mut wrong = Vec::new();
    for equation in equations(text, marks) {
        let sides: Vec<String> = equation.sides.iter().map(|s| s.trim().to_string()).collect();
        if !sides.iter().any(|s| typed_sign(s)) {
            continue;
        }
        let values: Vec<Option<Value>> = sides.iter().map(|s| side_value(s, equation.math)).collect();
        let written = |s: &str| if equation.math { plain_math(s) } else { s.to_string() };
        for i in 0..values.len().saturating_sub(1) {
            let (Some(a), Some(b)) = (&values[i], &values[i + 1]) else { continue };
            if values_equal(a, b).unwrap_or(true) {
                continue;
            }
            let one_number = |s: &str| {
                let s: String = s.chars().filter(|c| !c.is_whitespace()).collect();
                let s = s.strip_prefix('-').unwrap_or(&s);
                let (n, d) = s.split_once('/').unwrap_or((s, "1"));
                let plain = |x: &str| !x.is_empty() && x.split_once('.').map_or(x.chars().all(|c| c.is_ascii_digit()), |(w, f)| {
                    !w.is_empty() && w.chars().all(|c| c.is_ascii_digit()) && !f.is_empty() && f.chars().all(|c| c.is_ascii_digit())
                });
                (plain(n) && d.chars().all(|c| c.is_ascii_digit()) && !d.is_empty()) || is_tex_fraction(s)
            };
            let worked: Vec<usize> = [i, i + 1].into_iter().filter(|&k| typed_sign(&sides[k]) && !one_number(&sides[k])).collect();
            let joined = sides.iter().map(|s| written(s)).collect::<Vec<_>>().join(" = ");
            let said = if worked.is_empty() {
                format!("{joined}, and {} is not {}", written(&sides[i]), written(&sides[i + 1]))
            } else {
                let vals = [a, b];
                format!(
                    "{joined}, where {}",
                    worked.iter().map(|&k| format!("{} is {}", written(&sides[k]), vals[k - i])).collect::<Vec<_>>().join(" and ")
                )
            };
            // A decimal that is the other side rounded: 1/3 = 0.33.
            let rounded = [i, i + 1].iter().any(|&k| {
                let s: String = sides[k].chars().filter(|c| !c.is_whitespace()).collect();
                let Some((_, places)) = s.split_once('.') else { return false };
                if places.is_empty() || !places.chars().all(|c| c.is_ascii_digit()) {
                    return false;
                }
                let (Some(x), Some(y)) = (approx_f64(a), approx_f64(b)) else { return false };
                (x - y).abs() <= 0.5 * 10f64.powi(-(places.len() as i32)) + 1e-12
            });
            wrong.push(if rounded { format!("{said} (a rounded number is written with ≈)") } else { said });
            break;
        }
    }
    wrong
}

fn is_tex_fraction(s: &str) -> bool {
    let s = s.strip_prefix("\\dfrac").or_else(|| s.strip_prefix("\\tfrac")).or_else(|| s.strip_prefix("\\frac"));
    let Some(s) = s else { return false };
    let Some((a, r)) = read_braced(s) else { return false };
    let Some((b, r)) = read_braced(r) else { return false };
    r.trim().is_empty() && !a.is_empty() && !b.is_empty() && a.chars().all(|c| c.is_ascii_digit()) && b.chars().all(|c| c.is_ascii_digit())
}

fn approx_f64(v: &Value) -> Option<f64> {
    let (low, high) = kit_math::approx::bounds(v, 30)?;
    Some((low.to_f64_approx()? + high.to_f64_approx()?) / 2.0)
}

/// The polynomial a side of math writes in one letter, with that letter: x^2 - 5x + 6 is (x, [6, -5, 1]). None
/// where it has no letter, more than one, or anything but numbers and signs besides.
pub fn read_poly(side: &str) -> Option<(char, Poly)> {
    let s = side.replace("\\left", "").replace("\\right", "");
    let mut letter = None;
    let chars: Vec<char> = s.chars().collect();
    let mut i = 0;
    let mut out = String::new();
    while i < chars.len() {
        let c = chars[i];
        if c == '\\' {
            let name: String = chars[i + 1..].iter().take_while(|c| c.is_ascii_alphabetic()).collect();
            out.push('\\');
            out.push_str(&name);
            i += 1 + name.len();
            continue;
        }
        if c.is_ascii_alphabetic() {
            if letter.is_some_and(|l| l != c) {
                return None;
            }
            letter = Some(c);
            out.push_str("(P(1, 0))");
        } else {
            out.push(c);
        }
        i += 1;
    }
    let letter = letter?;
    let norm = normalize_poly(&out)?;
    let expr = crate::parse(&norm).ok()?;
    match crate::Evaluator::new(None, None).eval_program(&expr).ok()?.value {
        Value::Poly(p) if p.degree().is_some_and(|d| d >= 1) => Some((letter, p)),
        _ => None,
    }
}

fn normalize_poly(src: &str) -> Option<String> {
    // Hide the P( ) the letter became from the check that refuses letters, and give it back after.
    let hidden = src.replace("P(1, 0)", "@");
    let mut s = hidden
        .replace("\\dfrac", "\\frac").replace("\\tfrac", "\\frac").replace("\\times", "*").replace("\\cdot", "*")
        .replace('−', "-").replace('×', "*");
    while let Some(pos) = s.find("\\frac") {
        let (num, r1) = read_braced(&s[pos + 5..])?;
        let (den, r2) = read_braced(r1)?;
        s = format!("{}(({num})/({den})){r2}", &s[..pos]);
    }
    let s = s.replace("^{", "^(").replace('{', "(").replace('}', ")");
    if s.contains('\\') || s.chars().any(|c| c.is_ascii_alphabetic()) {
        return None;
    }
    let s = s.replace('@', "P(1, 0)");
    // 5x and 2(x + 1): what stands side by side is multiplied.
    let mut out = String::with_capacity(s.len() + 8);
    let mut prev: Option<char> = None;
    for ch in s.chars() {
        if (ch == '(' || ch == 'P') && prev.is_some_and(|p| p.is_ascii_digit() || p == ')') {
            out.push('*');
        }
        out.push(ch);
        if !ch.is_whitespace() {
            prev = Some(ch);
        }
    }
    Some(out)
}

/// The real solutions of an equation in one letter, left = right, of degree 2 or more: None where it is not one.
pub fn solutions(left: &str, right: &str) -> Option<(String, Vec<Value>)> {
    let (a, pa) = read_poly(left).or_else(|| side_value(left, true).and_then(|v| match v {
        Value::Rational(r) => Some(('?', Poly::constant('x', r))),
        _ => None,
    }))?;
    let (b, pb) = read_poly(right).or_else(|| side_value(right, true).and_then(|v| match v {
        Value::Rational(r) => Some(('?', Poly::constant('x', r))),
        _ => None,
    }))?;
    if a != '?' && b != '?' && a != b {
        return None;
    }
    let zero = pa.sub(&pb).ok()?;
    if zero.degree().is_none_or(|d| d < 2) {
        return None;
    }
    let roots = kit_math::solver::solve_poly(&zero, false).ok()?;
    Some((if a != '?' { a } else { b }.to_string(), roots))
}

/// A number with no sign of working, as it reads: 15, 2.5, 5/12.
pub fn is_rational_text(s: &str) -> Option<Rational> {
    Rational::parse(s.trim()).ok()
}

fn strip_latex_text(latex: &str) -> String {
    let mut out = String::with_capacity(latex.len());
    let mut rest = latex;
    loop {
        let next = ["\\text{", "\\mathrm{", "\\textrm{", "\\mbox{"]
            .iter()
            .filter_map(|cmd| rest.find(cmd).map(|at| (at, cmd.len())))
            .min_by_key(|(at, _)| *at);
        let Some((idx, len)) = next else { break };
        out.push_str(&rest[..idx]);
        rest = &rest[idx + len..];
        let Some(end) = rest.find('}') else { break };
        rest = &rest[end + 1..];
        for power in ["^{2}", "^{3}", "^2", "^3"] {
            if let Some(r) = rest.strip_prefix(power) {
                rest = r;
                break;
            }
        }
    }
    out.push_str(rest);
    out
}

/// Evaluate a pure numeric LaTeX expression (integers, decimals, `\frac{a}{b}`, mixed `a\frac{b}{c}`,
/// `+`, `-`, `\times`, `\cdot`, `\div`, parentheses). Returns `None` if it contains variables.

fn normalize_latex_arith(src: &str) -> Option<String> {
    let mut s = src
        .replace("\\dfrac", "\\frac")
        .replace("\\tfrac", "\\frac")
        .replace("{,}", "")
        .replace("\\$", "")
        .replace('$', "")
        .replace("\\left", "")
        .replace("\\right", "")
        .replace("\\times", "*")
        .replace("\\cdot", "*")
        .replace("\\div", "/")
        .replace("\\,", " ")
        .replace('×', "*")
        .replace('÷', "/")
        .replace('−', "-");

    // Expand mixed numbers like `5\frac{1}{4}` -> `(5 + (1)/(4))` and standalone `\frac{a}{b}` -> `((a)/(b))`.
    loop {
        let Some(pos) = s.find("\\frac") else {
            break;
        };
        let after = &s[pos + 5..];
        let (num, rest1) = read_braced(after)?;
        let (den, rest2) = read_braced(rest1)?;
        let before = &s[..pos];
        let trimmed_before = before.trim_end();
        // Check if preceded immediately by an integer (mixed number like `3\frac{1}{2}`).
        let mut digit_start = trimmed_before.len();
        for (idx, ch) in trimmed_before.char_indices().rev() {
            if ch.is_ascii_digit() {
                digit_start = idx;
            } else {
                break;
            }
        }
        let has_whole = digit_start < trimmed_before.len()
            && !trimmed_before[..digit_start]
                .chars()
                .last()
                .is_some_and(|c| c.is_ascii_alphabetic() || c == '.');
        if has_whole {
            let prefix = &trimmed_before[..digit_start];
            let whole = &trimmed_before[digit_start..];
            s = format!("{prefix}({whole} + ({num})/({den})){rest2}");
        } else {
            s = format!("{before}(({num})/({den})){rest2}");
        }
    }

    // \sqrt{n} is sqrt(n), \pi is PI, a braced power is a bracketed one.
    loop {
        let Some(pos) = s.find("\\sqrt") else { break };
        let (inner, rest) = read_braced(&s[pos + 5..])?;
        s = format!("{}(sqrt({inner})){rest}", &s[..pos]);
    }
    s = s.replace("\\pi", "(PI)").replace('π', "(PI)").replace("^{", "^(").replace('{', "(").replace('}', ")");
    let s = ungroup_thousands(&s);
    // Mixed numbers like `5 1/4` -> `(5 + 1/4)`, wherever they stand.
    let s = rewrite_plain_mixed(&s);

    // Strip trailing unit words if a side ends with e.g. `sq ft`, `cu ft`, `ft`, `in`.
    let trimmed = s.trim();
    let trimmed = strip_trailing_unit_words(trimmed);

    // Insert implicit multiplication for `2(4*3)` -> `2*(4*3)`.
    let trimmed = insert_implicit_mul(trimmed);

    // If any letter remains beyond sqrt and PI, it's symbolic (not purely numeric).
    if trimmed.replace("sqrt", "").replace("PI", "").chars().any(|c| c.is_ascii_alphabetic() || c == '\\') {
        return None;
    }
    if trimmed.trim().is_empty() {
        return None;
    }
    Some(trimmed)
}

fn read_braced(s: &str) -> Option<(String, &str)> {
    let s = s.trim_start();
    if !s.starts_with('{') {
        return None;
    }
    let mut depth = 0usize;
    for (i, ch) in s.char_indices() {
        match ch {
            '{' => depth += 1,
            '}' => {
                depth -= 1;
                if depth == 0 {
                    return Some((s[1..i].to_string(), &s[i + 1..]));
                }
            }
            _ => {}
        }
    }
    None
}

/// `5 1/4` is the mixed number 5 1/4 wherever it stands: a whole number, a space and a fraction of digits.
fn rewrite_plain_mixed(s: &str) -> String {
    let chars: Vec<char> = s.chars().collect();
    let mut out = String::new();
    let mut i = 0;
    let digits_at = |from: usize| -> usize {
        let mut j = from;
        while j < chars.len() && chars[j].is_ascii_digit() {
            j += 1;
        }
        j
    };
    while i < chars.len() {
        let starts = chars[i].is_ascii_digit() && (i == 0 || !(chars[i - 1].is_ascii_digit() || chars[i - 1] == '.' || chars[i - 1] == '/'));
        if starts {
            let w = digits_at(i);
            if chars.get(w) == Some(&' ') {
                let n = digits_at(w + 1);
                if n > w + 1 && chars.get(n) == Some(&'/') {
                    let d = digits_at(n + 1);
                    let ends = d > n + 1 && !chars.get(d).is_some_and(|c| c.is_ascii_digit() || *c == '.' || *c == '/');
                    if ends {
                        let whole: String = chars[i..w].iter().collect();
                        let frac: String = chars[w + 1..d].iter().collect();
                        out.push_str(&format!("({whole} + {frac})"));
                        i = d;
                        continue;
                    }
                }
            }
            out.extend(&chars[i..w]);
            i = w;
            continue;
        }
        out.push(chars[i]);
        i += 1;
    }
    out
}

/// 1,250 is one number: a comma between a digit and three more groups thousands.
fn ungroup_thousands(s: &str) -> String {
    let chars: Vec<char> = s.chars().collect();
    let mut out = String::new();
    for (i, &c) in chars.iter().enumerate() {
        if c == ',' && i > 0 && chars[i - 1].is_ascii_digit()
            && chars.get(i + 1..i + 4).is_some_and(|r| r.iter().all(char::is_ascii_digit))
            && !chars.get(i + 4).is_some_and(char::is_ascii_digit)
        {
            continue;
        }
        out.push(c);
    }
    out
}

fn strip_trailing_unit_words(s: &str) -> &str {
    for suffix in ["sq ft", "cu ft", "sq in", "cu in", "sq cm", "cu cm", "sq m", "cu m", "ft", "in", "cm", "m"] {
        if let Some(head) = s.strip_suffix(suffix) {
            let trimmed = head.trim_end();
            if trimmed
                .chars()
                .last()
                .is_some_and(|c| c.is_ascii_digit() || c == ')')
            {
                return trimmed;
            }
        }
    }
    s
}

fn insert_implicit_mul(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 4);
    let mut prev: Option<char> = None;
    for ch in s.chars() {
        if ch == '(' && prev.is_some_and(|p| p.is_ascii_digit() || p == ')') {
            out.push('*');
        }
        out.push(ch);
        if !ch.is_whitespace() {
            prev = Some(ch);
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn wrong(line: &str) -> Vec<String> {
        typed_wrong(line, None)
    }

    #[test]
    fn false_equations_are_doubted_wherever_they_are_written() {
        assert_eq!(wrong(r"\(2 \times (5 \times 3) = 31\text{ sq ft}\)").len(), 1);
        assert_eq!(wrong(r"\[\dfrac{3}{4} + \dfrac{1}{4} = 2\]").len(), 1);
        assert_eq!(wrong(r"\(\left(2 + 3\right) \times 4 = 21\)").len(), 1);
        assert_eq!(wrong(r"\(1,250 + 250 = 1,600\)").len(), 1);
        assert_eq!(wrong(r"\(2 1/2 + 1 = 4\)").len(), 1);
        assert_eq!(wrong(r"\(\sqrt{8} = 3\)").len(), 1);
        assert_eq!(wrong("She adds 5 + 5 + 5 = 16 to find the total."), vec!["5 + 5 + 5 = 16, where 5 + 5 + 5 is 15"]);
        assert_eq!(wrong(r"\(\frac{1}{3} = 0.33\)"), vec!["1/3 = 0.33, and 1/3 is not 0.33 (a rounded number is written with ≈)"]);
        assert_eq!(wrong(r"\(6 \times 4 = 25\)"), vec!["6 × 4 = 25, where 6 × 4 is 24"]);
    }

    #[test]
    fn true_equations_and_other_claims_pass() {
        assert!(wrong(r"\(2 \times 15 = 30\text{ ft}^2\)").is_empty());
        assert!(wrong(r"\(\sqrt{8} = 2\sqrt{2}\)").is_empty());
        assert!(wrong(r"\(1,250 + 250 = 1,500\)").is_empty());
        assert!(wrong(r"\(2 1/2 + 1 = 3 1/2\)").is_empty());
        assert!(wrong(r"\(\pi \times 5^{2} = 25\pi\)").is_empty());
        assert!(wrong(r"\(3.14 \approx \pi\)").is_empty());
        assert!(wrong(r"\(x \le 5\)").is_empty());
        assert!(wrong(r#"A student who says "\(5 \times 3 \times 2 = 31\)" got it wrong."#).is_empty());
        assert!(wrong(r"A student who says “\(5 \times 3 = 16\)” got it wrong.").is_empty());
        assert!(wrong(r"\(60 \text{ min} = 1 \text{ h}\)").is_empty());
        assert!(wrong("Half of 3 + 5 = 4 is not how it goes, 2 times 3 = 6 hundred.").is_empty());
        assert!(wrong(r"\(15\% \text{ of } 40 = 6\)").is_empty());
        assert!(wrong(r"\(25\% \times 40 = 10\)").is_empty());
    }

    #[test]
    fn a_decimal_comma_is_read_the_language_way() {
        let marks = NumberMarks { decimal: ",".into(), thousands: ".".into(), digits: None };
        assert!(typed_wrong(r"\(2,5 \times 3 = 7,5\)", Some(&marks)).is_empty());
        assert_eq!(typed_wrong(r"\(2,5 \times 3 = 8,5\)", Some(&marks)).len(), 1);
    }

    #[test]
    fn polynomials_and_their_solutions_are_read() {
        let (x, p) = read_poly("x^2 - 5x + 6").unwrap();
        assert_eq!(x, 'x');
        assert_eq!(p, Poly::new('x', vec![Rational::from_i64(6), Rational::from_i64(-5), Rational::from_i64(1)]));
        assert!(read_poly("x^2 + y").is_none());
        let (_, roots) = solutions("x^2", "49").unwrap();
        assert_eq!(roots.len(), 2);
    }
}
