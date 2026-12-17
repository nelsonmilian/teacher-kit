use math_engine_core::{MathError, Rational, Value};
use num_traits::ToPrimitive;

const MAX_TEXT_LEN: usize = 1024;
const MAX_WORDS: usize = 128;
const MAX_ROMAN_LEN: usize = 64;

const EN_ONES: &[&str] = &[
    "zero",
    "one",
    "two",
    "three",
    "four",
    "five",
    "six",
    "seven",
    "eight",
    "nine",
    "ten",
    "eleven",
    "twelve",
    "thirteen",
    "fourteen",
    "fifteen",
    "sixteen",
    "seventeen",
    "eighteen",
    "nineteen",
];
const EN_TENS: &[&str] = &[
    "", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety",
];
const EN_GROUPS: &[&str] = &["", "thousand", "million", "billion", "trillion"];
const EN_PLACES: &[&str] = &[
    "",
    "tenth",
    "hundredth",
    "thousandth",
    "ten-thousandth",
    "hundred-thousandth",
    "millionth",
];
const ES_ONES: &[&str] = &[
    "cero",
    "uno",
    "dos",
    "tres",
    "cuatro",
    "cinco",
    "seis",
    "siete",
    "ocho",
    "nueve",
    "diez",
    "once",
    "doce",
    "trece",
    "catorce",
    "quince",
    "dieciséis",
    "diecisiete",
    "dieciocho",
    "diecinueve",
    "veinte",
    "veintiuno",
    "veintidós",
    "veintitrés",
    "veinticuatro",
    "veinticinco",
    "veintiséis",
    "veintisiete",
    "veintiocho",
    "veintinueve",
];
const ES_TENS: &[&str] = &[
    "",
    "",
    "",
    "treinta",
    "cuarenta",
    "cincuenta",
    "sesenta",
    "setenta",
    "ochenta",
    "noventa",
];
const ES_HUNDREDS: &[&str] = &[
    "",
    "ciento",
    "doscientos",
    "trescientos",
    "cuatrocientos",
    "quinientos",
    "seiscientos",
    "setecientos",
    "ochocientos",
    "novecientos",
];
const ES_ORDINALS: &[&str] = &[
    "",
    "primero",
    "segundo",
    "tercero",
    "cuarto",
    "quinto",
    "sexto",
    "séptimo",
    "octavo",
    "noveno",
    "décimo",
    "undécimo",
    "duodécimo",
    "decimotercero",
    "decimocuarto",
    "decimoquinto",
    "decimosexto",
    "decimoséptimo",
    "decimoctavo",
    "decimonoveno",
];
const ES_ORDINAL_TENS: &[&str] = &[
    "",
    "",
    "vigésimo",
    "trigésimo",
    "cuadragésimo",
    "quincuagésimo",
    "sexagésimo",
    "septuagésimo",
    "octogésimo",
    "nonagésimo",
];
const ROMAN: &[(u64, &str)] = &[
    (1000, "M"),
    (900, "CM"),
    (500, "D"),
    (400, "CD"),
    (100, "C"),
    (90, "XC"),
    (50, "L"),
    (40, "XL"),
    (10, "X"),
    (9, "IX"),
    (5, "V"),
    (4, "IV"),
    (1, "I"),
];

#[derive(Clone, Copy, PartialEq, Eq)]
enum Lang {
    En,
    Es,
}

pub fn vocabulary(name: &str, args: &[Value]) -> Result<Value, MathError> {
    match name {
        "words" => words(args),
        "ordinal" => ordinal(args),
        "number" => number(args),
        "roman" => roman(args),
        _ => Err(MathError::DomainError(format!(
            "unknown vocabulary function: {name}"
        ))),
    }
}

fn err(msg: impl Into<String>) -> MathError {
    MathError::DomainError(msg.into())
}

fn language_of(arg: Option<&Value>, doing: &str) -> Result<Lang, MathError> {
    match arg {
        None => Ok(Lang::En),
        Some(Value::Text(s)) if s == "en" => Ok(Lang::En),
        Some(Value::Text(s)) if s == "es" => Ok(Lang::Es),
        Some(_) => Err(err(format!(
            "{doing} writes English, \"en\", and Spanish, \"es\"."
        ))),
    }
}

fn whole_in_range(val: &Value, min: u64, max: u64, msg: &str) -> Result<u64, MathError> {
    match val {
        Value::Rational(r) if r.is_integer() && !r.is_negative() => match r.numer().to_u64() {
            Some(n) if n >= min && n <= max => Ok(n),
            _ => Err(err(msg)),
        },
        _ => Err(err(msg)),
    }
}

fn bare(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for ch in text.chars() {
        for lc in ch.to_lowercase() {
            if ('\u{0300}'..='\u{036F}').contains(&lc) {
                continue;
            }
            out.push(match lc {
                'á' | 'à' | 'â' | 'ä' | 'ã' | 'å' => 'a',
                'é' | 'è' | 'ê' | 'ë' => 'e',
                'í' | 'ì' | 'î' | 'ï' => 'i',
                'ó' | 'ò' | 'ô' | 'ö' | 'õ' => 'o',
                'ú' | 'ù' | 'û' | 'ü' => 'u',
                'ñ' => 'n',
                'ç' => 'c',
                'ý' | 'ÿ' => 'y',
                other => other,
            });
        }
    }
    out
}

fn en_below_1000(n: u64) -> String {
    let (h, r) = ((n / 100) as usize, (n % 100) as usize);
    let mut out = String::new();
    if h > 0 {
        if let Some(w) = EN_ONES.get(h) {
            out.push_str(w);
            out.push_str(" hundred");
        }
    }
    if r > 0 {
        if !out.is_empty() {
            out.push(' ');
        }
        if r < 20 {
            if let Some(w) = EN_ONES.get(r) {
                out.push_str(w);
            }
        } else {
            if let Some(t) = EN_TENS.get(r / 10) {
                out.push_str(t);
            }
            if r % 10 > 0 {
                if let Some(o) = EN_ONES.get(r % 10) {
                    out.push('-');
                    out.push_str(o);
                }
            }
        }
    }
    out
}

fn en_whole(mut n: u64) -> String {
    if n == 0 {
        return "zero".to_string();
    }
    let mut parts = Vec::new();
    let mut group = 0usize;
    while n > 0 {
        let part = n % 1000;
        if part > 0 {
            let mut chunk = en_below_1000(part);
            if group > 0 {
                if let Some(label) = EN_GROUPS.get(group) {
                    chunk.push(' ');
                    chunk.push_str(label);
                }
            }
            parts.push(chunk);
        }
        n /= 1000;
        group += 1;
    }
    parts.reverse();
    parts.join(" ")
}

fn es_below_1000(n: u64) -> String {
    if n == 100 {
        return "cien".to_string();
    }
    let r = (n % 100) as usize;
    let mut out = String::new();
    if n >= 100 {
        if let Some(h) = ES_HUNDREDS.get((n / 100) as usize) {
            out.push_str(h);
        }
    }
    if r > 0 {
        if !out.is_empty() {
            out.push(' ');
        }
        if r < 30 {
            if let Some(w) = ES_ONES.get(r) {
                out.push_str(w);
            }
        } else {
            if let Some(t) = ES_TENS.get(r / 10) {
                out.push_str(t);
            }
            if r % 10 > 0 {
                if let Some(o) = ES_ONES.get(r % 10) {
                    out.push_str(" y ");
                    out.push_str(o);
                }
            }
        }
    }
    out
}

fn es_short(words: String) -> String {
    if let Some(prefix) = words.strip_suffix("veintiuno") {
        format!("{prefix}veintiún")
    } else if let Some(prefix) = words.strip_suffix("uno") {
        format!("{prefix}un")
    } else {
        words
    }
}

fn es_below_million(n: u64) -> String {
    let (thousands, rest) = (n / 1000, n % 1000);
    let mut out = String::new();
    if thousands > 0 {
        if thousands == 1 {
            out.push_str("mil");
        } else {
            out.push_str(&es_short(es_below_1000(thousands)));
            out.push_str(" mil");
        }
    }
    if rest > 0 {
        if !out.is_empty() {
            out.push(' ');
        }
        out.push_str(&es_below_1000(rest));
    }
    out
}

fn es_whole(n: u64) -> String {
    if n == 0 {
        return "cero".to_string();
    }
    let (millions, rest) = (n / 1_000_000, n % 1_000_000);
    let mut out = String::new();
    if millions > 0 {
        if millions == 1 {
            out.push_str("un millón");
        } else {
            out.push_str(&es_short(es_below_million(millions)));
            out.push_str(" millones");
        }
    }
    if rest > 0 {
        if !out.is_empty() {
            out.push(' ');
        }
        out.push_str(&es_below_million(rest));
    }
    out
}

fn words_digits_err(lang: Lang) -> MathError {
    let most = if lang == Lang::En { 15 } else { 12 };
    err(format!(
        "words takes a number from 0 written in digits, of up to {most} digits: words(325) or words(\"3.45\")."
    ))
}

fn format_words(whole: u64, after: Option<&str>, lang: Lang) -> Result<String, MathError> {
    let mut out = match lang {
        Lang::En => en_whole(whole),
        Lang::Es => es_whole(whole),
    };
    if let Some(frac) = after {
        if lang != Lang::En {
            return Err(err("words reads a decimal by its place in English only."));
        }
        if frac.is_empty() || frac.len() > 6 {
            return Err(err("words reads a decimal to its millionths place."));
        }
        let place = EN_PLACES.get(frac.len()).copied().unwrap_or("");
        let top: u64 = frac
            .parse()
            .map_err(|_| err("words reads a decimal to its millionths place."))?;
        let part = format!(
            "{} {place}{}",
            en_whole(top),
            if top == 1 { "" } else { "s" }
        );
        out = if whole == 0 {
            part
        } else {
            format!("{out} and {part}")
        };
    }
    Ok(out)
}

fn is_terminating_denom(mut q: u64) -> bool {
    if q == 0 {
        return false;
    }
    while q % 2 == 0 {
        q /= 2;
    }
    while q % 5 == 0 {
        q /= 5;
    }
    q == 1
}

fn words_from_rational(r: &Rational, lang: Lang) -> Result<String, MathError> {
    if r.is_negative() {
        return Err(words_digits_err(lang));
    }
    let limit = if lang == Lang::En {
        1_000_000_000_000_000u64
    } else {
        1_000_000_000_000u64
    };
    if r.is_integer() {
        let whole = r
            .numer()
            .to_u64()
            .filter(|&n| n < limit)
            .ok_or_else(|| words_digits_err(lang))?;
        return format_words(whole, None, lang);
    }
    let Some(q) = r.denom().to_u64() else {
        return Err(err(
            "words requires a terminating decimal of at most 6 decimal places.",
        ));
    };
    if q == 0 || 1_000_000 % q != 0 {
        if is_terminating_denom(q) {
            return Err(err(if lang != Lang::En {
                "words reads a decimal by its place in English only."
            } else {
                "words reads a decimal to its millionths place."
            }));
        }
        return Err(err(
            "words requires a terminating decimal of at most 6 decimal places.",
        ));
    }
    let p = r.numer().to_u128().ok_or_else(|| words_digits_err(lang))?;
    let q128 = u128::from(q);
    let whole = p / q128;
    if whole >= u128::from(limit) {
        return Err(words_digits_err(lang));
    }
    let rem = p % q128;
    if rem == 0 {
        return format_words(whole as u64, None, lang);
    }
    let padded = format!("{:06}", (rem * u128::from(1_000_000 / q)) as u64);
    format_words(whole as u64, Some(padded.trim_end_matches('0')), lang)
}

fn words_from_text(s: &str, lang: Lang) -> Result<String, MathError> {
    if s.len() > MAX_TEXT_LEN {
        return Err(words_digits_err(lang));
    }
    let cleaned: String = s.trim().chars().filter(|&c| c != ',').collect();
    let (whole_str, frac_opt) = match cleaned.split_once('.') {
        Some((w, f)) => (w, Some(f)),
        None => (cleaned.as_str(), None),
    };
    let most = if lang == Lang::En { 15 } else { 12 };
    if whole_str.is_empty()
        || whole_str.len() > most
        || !whole_str.bytes().all(|b| b.is_ascii_digit())
    {
        return Err(words_digits_err(lang));
    }
    if let Some(f) = frac_opt {
        if f.is_empty() || !f.bytes().all(|b| b.is_ascii_digit()) {
            return Err(words_digits_err(lang));
        }
    }
    let whole: u64 = whole_str.parse().map_err(|_| words_digits_err(lang))?;
    let after = frac_opt.filter(|f| f.bytes().any(|b| b != b'0'));
    format_words(whole, after, lang)
}

fn words(args: &[Value]) -> Result<Value, MathError> {
    let (x, lang_arg) = match args {
        [x] => (x, None),
        [x, lang] => (x, Some(lang)),
        _ => {
            return Err(err(
                "words takes 1 or 2 arguments: a number and an optional language.",
            ))
        }
    };
    let lang = language_of(lang_arg, "words")?;
    let out = match x {
        Value::Rational(r) => words_from_rational(r, lang)?,
        Value::Text(s) => words_from_text(s, lang)?,
        _ => return Err(words_digits_err(lang)),
    };
    Ok(Value::Text(out))
}

fn ordinal(args: &[Value]) -> Result<Value, MathError> {
    let (x, lang_arg) = match args {
        [x] => (x, None),
        [x, lang] => (x, Some(lang)),
        _ => {
            return Err(err(
                "ordinal takes 1 or 2 arguments: a whole number and an optional language.",
            ))
        }
    };
    let lang = language_of(lang_arg, "ordinal")?;
    let (max, msg) = match lang {
        Lang::En => (999_999, "ordinal takes a whole number from 1 to 999,999."),
        Lang::Es => (99, "ordinal takes a whole number from 1 to 99 in Spanish."),
    };
    let n = whole_in_range(x, 1, max, msg)?;
    if lang == Lang::Es {
        let u = n as usize;
        let out = if u < 20 {
            ES_ORDINALS.get(u).copied().unwrap_or("").to_string()
        } else {
            let ten = ES_ORDINAL_TENS.get(u / 10).copied().unwrap_or("");
            if u % 10 == 0 {
                ten.to_string()
            } else {
                format!("{ten} {}", ES_ORDINALS.get(u % 10).copied().unwrap_or(""))
            }
        };
        return Ok(Value::Text(out));
    }
    let w = en_whole(n);
    let split = w
        .rfind(|c: char| !c.is_ascii_lowercase())
        .map_or(0, |i| i + 1);
    let (prefix, last) = w.split_at(split);
    let suffix = match last {
        "one" => "first".to_string(),
        "two" => "second".to_string(),
        "three" => "third".to_string(),
        "five" => "fifth".to_string(),
        "eight" => "eighth".to_string(),
        "nine" => "ninth".to_string(),
        "twelve" => "twelfth".to_string(),
        _ => match last.strip_suffix('y') {
            Some(stem) => format!("{stem}ieth"),
            None => format!("{last}th"),
        },
    };
    Ok(Value::Text(format!("{prefix}{suffix}")))
}

fn en_word_value(w: &str) -> Option<i64> {
    Some(match w {
        "zero" => 0,
        "one" => 1,
        "two" => 2,
        "three" => 3,
        "four" => 4,
        "five" => 5,
        "six" => 6,
        "seven" => 7,
        "eight" => 8,
        "nine" => 9,
        "ten" => 10,
        "eleven" => 11,
        "twelve" => 12,
        "thirteen" => 13,
        "fourteen" => 14,
        "fifteen" => 15,
        "sixteen" => 16,
        "seventeen" => 17,
        "eighteen" => 18,
        "nineteen" => 19,
        "twenty" => 20,
        "thirty" => 30,
        "forty" => 40,
        "fifty" => 50,
        "sixty" => 60,
        "seventy" => 70,
        "eighty" => 80,
        "ninety" => 90,
        _ => return None,
    })
}

fn es_word_value(w: &str) -> Option<i64> {
    Some(match w {
        "cero" => 0,
        "uno" | "un" | "una" => 1,
        "dos" => 2,
        "tres" => 3,
        "cuatro" => 4,
        "cinco" => 5,
        "seis" => 6,
        "siete" => 7,
        "ocho" => 8,
        "nueve" => 9,
        "diez" => 10,
        "once" => 11,
        "doce" => 12,
        "trece" => 13,
        "catorce" => 14,
        "quince" => 15,
        "dieciseis" => 16,
        "diecisiete" => 17,
        "dieciocho" => 18,
        "diecinueve" => 19,
        "veinte" => 20,
        "veintiuno" | "veintiun" => 21,
        "veintidos" => 22,
        "veintitres" => 23,
        "veinticuatro" => 24,
        "veinticinco" => 25,
        "veintiseis" => 26,
        "veintisiete" => 27,
        "veintiocho" => 28,
        "veintinueve" => 29,
        "treinta" => 30,
        "cuarenta" => 40,
        "cincuenta" => 50,
        "sesenta" => 60,
        "setenta" => 70,
        "ochenta" => 80,
        "noventa" => 90,
        "cien" | "ciento" => 100,
        "doscientos" => 200,
        "trescientos" => 300,
        "cuatrocientos" => 400,
        "quinientos" => 500,
        "seiscientos" => 600,
        "setecientos" => 700,
        "ochocientos" => 800,
        "novecientos" => 900,
        _ => return None,
    })
}

fn read_en(words: &[&str]) -> Option<i64> {
    let (mut total, mut current) = (0i64, 0i64);
    for &w in words {
        if let Some(v) = en_word_value(w) {
            current = current.checked_add(v)?;
        } else if w == "hundred" {
            current = (if current == 0 { 1 } else { current }).checked_mul(100)?;
        } else {
            let scale = match w {
                "thousand" => 1_000i64,
                "million" => 1_000_000,
                "billion" => 1_000_000_000,
                "trillion" => 1_000_000_000_000,
                _ => return None,
            };
            let base = if current == 0 { 1 } else { current };
            total = total.checked_add(base.checked_mul(scale)?)?;
            current = 0;
        }
    }
    total.checked_add(current)
}

fn read_es(words: &[&str]) -> Option<i64> {
    let (mut total, mut current) = (0i64, 0i64);
    for &w in words {
        if let Some(v) = es_word_value(w) {
            current = current.checked_add(v)?;
        } else if w == "mil" {
            let base = if current == 0 { 1 } else { current };
            total = total.checked_add(base.checked_mul(1_000)?)?;
            current = 0;
        } else if w == "millon" || w == "millones" {
            let sum = total.checked_add(current)?;
            total = (if sum == 0 { 1 } else { sum }).checked_mul(1_000_000)?;
            current = 0;
        } else {
            return None;
        }
    }
    total.checked_add(current)
}

fn number(args: &[Value]) -> Result<Value, MathError> {
    let [Value::Text(text)] = args else {
        return Err(err("number takes 1 text argument in English or Spanish."));
    };
    if text.len() > MAX_TEXT_LEN {
        return Err(err("number input is too long."));
    }
    let normalized = bare(text);
    let said: Vec<&str> = normalized
        .split(|c: char| c.is_whitespace() || c == '-')
        .filter(|w| !w.is_empty() && *w != "and" && *w != "y")
        .collect();
    if said.is_empty() || said.len() > MAX_WORDS {
        return Err(err(format!(
            "number reads a whole number from its words, in English or Spanish: number(\"forty-six\") is 46. It cannot read \"{text}\"."
        )));
    }
    let found = read_en(&said).or_else(|| read_es(&said)).ok_or_else(|| {
        err(format!(
            "number reads a whole number from its words, in English or Spanish: number(\"forty-six\") is 46. It cannot read \"{text}\"."
        ))
    })?;
    Ok(Value::Rational(Rational::from_i64(found)))
}

fn roman_encode(mut n: u64) -> String {
    let mut out = String::new();
    for &(val, sym) in ROMAN {
        while n >= val {
            out.push_str(sym);
            n -= val;
        }
    }
    out
}

fn is_roman_byte(b: u8) -> bool {
    matches!(
        b.to_ascii_uppercase(),
        b'I' | b'V' | b'X' | b'L' | b'C' | b'D' | b'M'
    )
}

fn roman(args: &[Value]) -> Result<Value, MathError> {
    let [x] = args else {
        return Err(err(
            "roman takes 1 argument: a whole number from 1 to 3,999, or a Roman numeral in quotes.",
        ));
    };
    if let Value::Text(s) = x {
        let trimmed = s.trim();
        if !trimmed.is_empty() && trimmed.bytes().all(is_roman_byte) {
            if trimmed.len() > MAX_ROMAN_LEN {
                return Err(err(format!(
                    "{s} is not a Roman numeral written the usual way."
                )));
            }
            let letters = trimmed.to_ascii_uppercase();
            let mut rest = letters.as_str();
            let mut total = 0u64;
            for &(val, sym) in ROMAN {
                while let Some(next) = rest.strip_prefix(sym) {
                    total += val;
                    rest = next;
                }
            }
            if !rest.is_empty() || roman_encode(total) != letters {
                return Err(err(format!(
                    "{s} is not a Roman numeral written the usual way."
                )));
            }
            return Ok(Value::Rational(Rational::from_i64(total as i64)));
        }
    }
    let n = whole_in_range(
        x,
        1,
        3999,
        "roman takes a whole number from 1 to 3,999, or a Roman numeral in quotes.",
    )?;
    Ok(Value::Text(roman_encode(n)))
}
