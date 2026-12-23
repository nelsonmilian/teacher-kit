use serde_json::Value as JsonValue;

/// Strip accents, lowercase, trim trailing dot, collapse whitespace (mirrors bare() in EN/ES school units).
pub fn bare(name: &str) -> String {
    let mut out = String::with_capacity(name.len());
    for c in name.trim().chars() {
        let low = match c {
            'Á' | 'À' | 'Â' | 'Ä' | 'á' | 'à' | 'â' | 'ä' => 'a',
            'É' | 'È' | 'Ê' | 'Ë' | 'é' | 'è' | 'ê' | 'ë' => 'e',
            'Í' | 'Ì' | 'Î' | 'Ï' | 'í' | 'ì' | 'î' | 'ï' => 'i',
            'Ó' | 'Ò' | 'Ô' | 'Ö' | 'ó' | 'ò' | 'ô' | 'ö' => 'o',
            'Ú' | 'Ù' | 'Û' | 'Ü' | 'ú' | 'ù' | 'û' | 'ü' => 'u',
            'Ñ' | 'ñ' => 'n',
            other => {
                for lc in other.to_lowercase() {
                    out.push(lc);
                }
                continue;
            }
        };
        out.push(low);
    }
    let trimmed = out.trim().trim_end_matches('.');
    trimmed.split_whitespace().collect::<Vec<_>>().join(" ")
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct MeasuredUnit {
    pub canonical: &'static str,
    pub power: u8,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum DeclaredUnit {
    Measured(MeasuredUnit),
    Currency(&'static str),
    TempCelsius,
    TempFahrenheit,
    TempKelvin,
    AngleDegree,
    ExactSuffix,
}

const CURRENCIES: &[(&str, &[&str], &[&str])] = &[
    (
        "$",
        &["$", "usd", "dollar", "dollars", "dolar", "dolares"],
        &["usd", "dollar", "dollars", "dolar", "dolares"],
    ),
    (
        "¢",
        &["¢", "cent", "cents", "centavo", "centavos"],
        &["cent", "cents", "centavo", "centavos"],
    ),
    ("€", &["€", "eur", "euro", "euros"], &["eur", "euro", "euros"]),
    (
        "£",
        &["£", "gbp", "pound sterling", "pounds sterling"],
        &["gbp", "pound sterling", "pounds sterling"],
    ),
    ("¥", &["¥", "jpy", "yen"], &["jpy", "yen"]),
];

const ANGLE_DEGREE_UNITS: &[&str] = &["°", "deg", "degree", "degrees", "grado", "grados"];

const CELSIUS_DECL: &[&str] = &[
    "°c",
    "° c",
    "celsius",
    "deg c",
    "degree c",
    "degrees c",
    "degree celsius",
    "degrees celsius",
    "grado c",
    "grados c",
    "grado celsius",
    "grados celsius",
    "centigrado",
    "centigrados",
    "grado centigrado",
    "grados centigrados",
];

const FAHRENHEIT_DECL: &[&str] = &[
    "°f",
    "° f",
    "fahrenheit",
    "deg f",
    "degree f",
    "degrees f",
    "degree fahrenheit",
    "degrees fahrenheit",
    "grado f",
    "grados f",
    "grado fahrenheit",
    "grados fahrenheit",
];

const KELVIN_UNITS: &[&str] = &["k", "kelvin", "kelvins"];

fn normalize_degree_raw(word: &str) -> String {
    word.replace('℃', "°C")
        .replace('℉', "°F")
        .replace("^{\\circ}", "°")
        .replace("^\\circ", "°")
        .replace("\\circ", "°")
}

fn normalize_degree_unit(word: &str) -> String {
    bare(&normalize_degree_raw(word))
}

fn parse_declared_unit(word: &str) -> Option<DeclaredUnit> {
    let deg = normalize_degree_unit(word);
    if deg.is_empty() {
        return None;
    }
    if CELSIUS_DECL.contains(&deg.as_str()) {
        return Some(DeclaredUnit::TempCelsius);
    }
    if FAHRENHEIT_DECL.contains(&deg.as_str()) {
        return Some(DeclaredUnit::TempFahrenheit);
    }
    if KELVIN_UNITS.contains(&deg.as_str()) {
        return Some(DeclaredUnit::TempKelvin);
    }
    if ANGLE_DEGREE_UNITS.contains(&deg.as_str()) {
        return Some(DeclaredUnit::AngleDegree);
    }
    let plain = bare(word);
    for &(sym, declarers, _) in CURRENCIES {
        if declarers.contains(&plain.as_str()) {
            return Some(DeclaredUnit::Currency(sym));
        }
    }
    if let Some(m) = measured(word) {
        return Some(DeclaredUnit::Measured(m));
    }
    Some(DeclaredUnit::ExactSuffix)
}

const UNIT_GROUPS: &[(&str, &[&str])] = &[
    ("in", &["in", "inch", "inches", "pulgada", "pulgadas", "pulg"]),
    ("ft", &["ft", "foot", "feet", "pie", "pies"]),
    ("yd", &["yd", "yard", "yards", "yarda", "yardas"]),
    ("mi", &["mi", "mile", "miles", "milla", "millas"]),
    ("mm", &["mm", "millimeter", "millimeters", "millimetre", "millimetres", "milimetro", "milimetros"]),
    ("cm", &["cm", "centimeter", "centimeters", "centimetre", "centimetres", "centimetro", "centimetros"]),
    ("m", &["m", "meter", "meters", "metre", "metres", "metro", "metros"]),
    ("km", &["km", "kilometer", "kilometers", "kilometre", "kilometres", "kilometro", "kilometros"]),
    ("oz", &["oz", "ounce", "ounces", "onza", "onzas"]),
    ("lb", &["lb", "lbs", "pound", "pounds", "libra", "libras"]),
    ("T", &["t", "ton", "tons", "tonelada", "toneladas"]),
    ("mg", &["mg", "milligram", "milligrams", "miligramo", "miligramos"]),
    ("g", &["g", "gram", "grams", "gramo", "gramos"]),
    ("kg", &["kg", "kilogram", "kilograms", "kilogramo", "kilogramos"]),
    ("fl oz", &["fl oz", "fluid ounce", "fluid ounces", "onza liquida", "onzas liquidas"]),
    ("c", &["c", "cup", "cups", "taza", "tazas"]),
    ("pt", &["pt", "pint", "pints", "pinta", "pintas"]),
    ("qt", &["qt", "quart", "quarts", "cuarto", "cuartos"]),
    ("gal", &["gal", "gallon", "gallons", "galon", "galones"]),
    ("mL", &["ml", "milliliter", "milliliters", "millilitre", "millilitres", "mililitro", "mililitros"]),
    ("L", &["l", "liter", "liters", "litre", "litres", "litro", "litros"]),
    ("s", &["s", "sec", "second", "seconds", "segundo", "segundos", "seg"]),
    ("min", &["min", "minute", "minutes", "minuto", "minutos"]),
    ("h", &["h", "hr", "hrs", "hour", "hours", "hora", "horas"]),
    ("d", &["d", "day", "days", "dia", "dias"]),
    ("wk", &["wk", "week", "weeks", "semana", "semanas"]),
    ("mo", &["mo", "month", "months", "mes", "meses"]),
    ("yr", &["yr", "year", "years", "ano", "anos"]),
    ("acre", &["ac", "acre", "acres"]),
    ("unit", &["unit", "units", "unidad", "unidades"]),
];

fn lookup_base(base: &str) -> Option<&'static str> {
    for &(canon, names) in UNIT_GROUPS {
        if names.iter().any(|&n| n == base) {
            return Some(canon);
        }
    }
    None
}

pub fn unit_in(unit: Option<&JsonValue>, lang: &str) -> String {
    let Some(u) = unit else { return String::new() };
    let v = match u {
        JsonValue::Object(map) => map.get(lang).unwrap_or(u),
        _ => u,
    };
    let v = match v {
        JsonValue::Object(map) => map.get("other").unwrap_or(v),
        _ => v,
    };
    v.as_str().unwrap_or("").to_string()
}

/// All declared unit strings for `lang` (primary `"other"` first, then `"one"` when plural object is given).
pub fn unit_variants_in(unit: Option<&JsonValue>, lang: &str) -> Vec<String> {
    let Some(u) = unit else { return Vec::new() };
    let v = match u {
        JsonValue::Object(map) => map.get(lang).unwrap_or(u),
        _ => u,
    };
    match v {
        JsonValue::String(s) => {
            if s.trim().is_empty() {
                Vec::new()
            } else {
                vec![s.clone()]
            }
        }
        JsonValue::Object(map) => {
            let mut out = Vec::new();
            for key in ["other", "one"] {
                if let Some(s) = map.get(key).and_then(JsonValue::as_str) {
                    if !s.trim().is_empty() && !out.iter().any(|x| x == s) {
                        out.push(s.to_string());
                    }
                }
            }
            out
        }
        _ => Vec::new(),
    }
}

pub fn measured(word: &str) -> Option<MeasuredUnit> {
    let text = bare(word);
    if text.is_empty() {
        return None;
    }
    let mut power: u8 = 1;
    let mut cleaned = text.clone();
    for (pat, p) in [
        ("^{2}", 2),
        ("^2", 2),
        ("²", 2),
        ("^{3}", 3),
        ("^3", 3),
        ("³", 3),
    ] {
        if cleaned.contains(pat) {
            power = p;
            cleaned = cleaned.replace(pat, " ");
        }
    }
    let mut words = Vec::new();
    for tok in cleaned.split_whitespace() {
        match tok {
            "square" | "sq" | "cuadrado" | "cuadrada" | "cuadrados" | "cuadradas" => power = 2,
            "cubic" | "cu" | "cubico" | "cubica" | "cubicos" | "cubicas" => power = 3,
            _ => words.push(tok),
        }
    }
    let base = words.join(" ");
    lookup_base(&base).map(|canonical| MeasuredUnit { canonical, power })
}

fn is_alphabetic_unit_tail(s: &str) -> bool {
    !s.is_empty()
        && s.chars().next().is_some_and(char::is_alphabetic)
        && s.chars().all(|c| c.is_alphabetic() || c.is_whitespace() || c == '.')
}

fn si_case_conflict(raw_tail: &str, canonical: &str) -> bool {
    let mut s = raw_tail.trim();
    for suf in ["^{2}", "^{3}", "^2", "^3", "²", "³"] {
        if let Some(rest) = s.strip_suffix(suf) {
            s = rest;
            break;
        }
    }
    let cleaned = s.trim().trim_end_matches('.');
    let mut words = Vec::new();
    for tok in cleaned.split_whitespace() {
        let low = bare(tok);
        if matches!(
            low.as_str(),
            "square" | "sq" | "cuadrado" | "cuadrada" | "cuadrados" | "cuadradas"
                | "cubic" | "cu" | "cubico" | "cubica" | "cubicos" | "cubicas"
        ) {
            continue;
        }
        words.push(tok);
    }
    let base = words.join(" ");
    match canonical {
        "m" => base.eq_ignore_ascii_case("m") && base != "m",
        "mm" => base.eq_ignore_ascii_case("mm") && base != "mm",
        "mg" => base.eq_ignore_ascii_case("mg") && base != "mg",
        "g" => base.eq_ignore_ascii_case("g") && base != "g",
        "mL" => base.eq_ignore_ascii_case("ml") && !matches!(base.as_str(), "mL" | "ml"),
        "s" => base.eq_ignore_ascii_case("s") && base != "s",
        "h" => base.eq_ignore_ascii_case("h") && base != "h",
        "d" => base.eq_ignore_ascii_case("d") && base != "d",
        "c" => base.eq_ignore_ascii_case("c") && base != "c",
        _ => false,
    }
}

fn temp_case_conflict(raw_tail: &str, scale: char) -> bool {
    let norm = normalize_degree_raw(raw_tail);
    let compact = norm
        .trim()
        .trim_end_matches('.')
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    let low_scale = scale.to_ascii_lowercase();
    let bad = [
        format!("{low_scale}"),
        format!("°{low_scale}"),
        format!("° {low_scale}"),
        format!("deg {low_scale}"),
        format!("degree {low_scale}"),
        format!("degrees {low_scale}"),
        format!("grado {low_scale}"),
        format!("grados {low_scale}"),
    ];
    let head_lower: String = compact
        .split_whitespace()
        .enumerate()
        .map(|(i, tok)| {
            if i == compact.split_whitespace().count().saturating_sub(1) {
                tok.to_string()
            } else {
                tok.to_lowercase()
            }
        })
        .collect::<Vec<_>>()
        .join(" ");
    bad.iter().any(|b| b == &head_lower)
}

fn mentions_currency(unit_str: &str) -> bool {
    if crate::numbers::has_currency_or_degree(unit_str)
        && !unit_str.contains(['°', '℃', '℉'])
    {
        return true;
    }
    let plain = bare(unit_str);
    plain.split_whitespace().any(|tok| {
        matches!(
            tok,
            "$" | "¢" | "€" | "£" | "¥" | "usd" | "eur" | "gbp" | "jpy"
                | "dollar" | "dollars" | "dolar" | "dolares"
                | "cent" | "cents" | "centavo" | "centavos"
                | "euro" | "euros" | "yen"
        )
    })
}

fn has_list_comma(prefix: &str) -> bool {
    let bytes = prefix.as_bytes();
    (0..bytes.len()).any(|i| bytes[i] == b',' && i + 1 < bytes.len() && bytes[i + 1].is_ascii_whitespace())
}

fn tail_matches_exact_suffix(tail: &str, declared: &str) -> bool {
    let d = declared.trim().trim_end_matches('.');
    let t = tail.trim().trim_end_matches('.');
    if d.is_empty() || t.is_empty() {
        return false;
    }
    if t.chars().any(|c| c.is_ascii_digit() || matches!(c, '°' | '%' | '℃' | '℉'))
        || crate::numbers::has_currency_degree_or_percent(t)
    {
        return false;
    }
    if d.len() <= 2 && d.chars().all(|c| c.is_ascii_alphabetic()) {
        t == d
    } else {
        bare(t) == bare(d)
    }
}

fn tail_matches_declared(tail: &str, asked: DeclaredUnit, declared_str: &str) -> bool {
    match asked {
        DeclaredUnit::Measured(m) => {
            is_unit_tail(tail) && measured(tail) == Some(m) && !si_case_conflict(tail, m.canonical)
        }
        DeclaredUnit::Currency(sym) => {
            if !is_alphabetic_unit_tail(tail) {
                return false;
            }
            let plain = bare(tail);
            CURRENCIES
                .iter()
                .find(|&&(s, _, _)| s == sym)
                .is_some_and(|&(_, _, aliases)| aliases.contains(&plain.as_str()))
        }
        DeclaredUnit::TempCelsius => {
            if temp_case_conflict(tail, 'C') {
                return false;
            }
            let deg = normalize_degree_unit(tail);
            let s = deg.as_str();
            s == "c" || CELSIUS_DECL.contains(&s) || ANGLE_DEGREE_UNITS.contains(&s)
        }
        DeclaredUnit::TempFahrenheit => {
            if temp_case_conflict(tail, 'F') {
                return false;
            }
            let deg = normalize_degree_unit(tail);
            let s = deg.as_str();
            s == "f" || FAHRENHEIT_DECL.contains(&s) || ANGLE_DEGREE_UNITS.contains(&s)
        }
        DeclaredUnit::TempKelvin => {
            is_unit_tail(tail)
                && tail.trim().trim_end_matches('.') != "k"
                && KELVIN_UNITS.contains(&bare(tail).as_str())
        }
        DeclaredUnit::AngleDegree => ANGLE_DEGREE_UNITS.contains(&normalize_degree_unit(tail).as_str()),
        DeclaredUnit::ExactSuffix => tail_matches_exact_suffix(tail, declared_str),
    }
}

/// Strip a trailing unit from a typed answer ONLY if it matches the problem's declared scalar unit.
pub fn strip_matching_unit(text: &str, asked_unit_str: &str) -> String {
    if asked_unit_str.trim().is_empty() {
        return text.to_string();
    }
    strip_matching_unit_for_answer(text, &[asked_unit_str.to_string()], false)
}

/// Strip a trailing declared unit variant, allowing an exact declared suffix only for scalar numeric answers.
pub fn strip_matching_unit_for_answer(
    text: &str,
    asked_units: &[String],
    allow_exact_suffix: bool,
) -> String {
    let chars: Vec<(usize, char)> = text.char_indices().collect();
    for asked_unit_str in asked_units {
        let Some(asked) = parse_declared_unit(asked_unit_str) else {
            continue;
        };
        let is_exact = matches!(asked, DeclaredUnit::ExactSuffix);
        if is_exact && !allow_exact_suffix {
            continue;
        }
        let allows_degree_start = matches!(
            asked,
            DeclaredUnit::TempCelsius | DeclaredUnit::TempFahrenheit | DeclaredUnit::AngleDegree
        );
        let suffix_has_currency = is_exact && mentions_currency(asked_unit_str);
        for idx in 1..chars.len() {
            let (byte_pos, ch) = chars[idx];
            let valid_start = if allows_degree_start {
                ch.is_alphabetic() || matches!(ch, '°' | '℃' | '℉' | '^' | '\\')
            } else {
                ch.is_alphabetic()
            };
            if !valid_start {
                continue;
            }
            if is_exact
                && !text[..byte_pos]
                    .chars()
                    .last()
                    .is_some_and(char::is_whitespace)
            {
                continue;
            }
            let prefix = text[..byte_pos].trim_end();
            let Some(last) = prefix.chars().last() else {
                continue;
            };
            if !(last.is_ascii_digit() || matches!(last, ')' | '}' | 'π') || prefix.ends_with("\\pi"))
            {
                continue;
            }
            if is_exact {
                if has_list_comma(prefix)
                    || prefix.contains([';', ':', '°', '%', '℃', '℉'])
                    || prefix.contains("\\circ")
                    || (suffix_has_currency && crate::numbers::has_currency_or_degree(prefix))
                {
                    continue;
                }
            } else if crate::numbers::has_currency_degree_or_percent(prefix)
                || prefix.contains("\\circ")
                || prefix.contains(['℃', '℉'])
            {
                continue;
            }
            let tail = text[byte_pos..].trim();
            if tail_matches_declared(tail, asked, asked_unit_str) {
                return prefix.to_string();
            }
        }
    }
    text.to_string()
}

fn is_unit_tail(tail: &str) -> bool {
    let mut s = tail;
    for suf in ["^{2}", "^{3}", "^2", "^3", "²", "³"] {
        if let Some(rest) = s.strip_suffix(suf) {
            s = rest;
            break;
        }
    }
    is_alphabetic_unit_tail(s)
}

pub fn sign_of_unit(unit: &str) -> Option<String> {
    match parse_declared_unit(unit) {
        Some(DeclaredUnit::Currency(sym)) => return Some(sym.to_string()),
        Some(
            DeclaredUnit::AngleDegree | DeclaredUnit::TempCelsius | DeclaredUnit::TempFahrenheit,
        ) => return Some("°".into()),
        Some(DeclaredUnit::TempKelvin | DeclaredUnit::Measured(_) | DeclaredUnit::ExactSuffix) => {
            return None
        }
        None => {}
    }
    let name = bare(unit);
    let mut chars = name.chars();
    if let (Some(c), None) = (chars.next(), chars.next()) {
        if matches!(c, '$' | '¢' | '€' | '£' | '¥' | '₹' | '₩' | '₽' | '₺' | '₫' | '₱' | '฿') {
            return Some(c.to_string());
        }
    }
    None
}
