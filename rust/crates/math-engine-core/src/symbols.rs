//! One canonical symbol per variable, shared by the algebra and answer readers.
//! π stays a constant. Greek spelling variants and a single alphanumeric
//! subscript are accepted. No table of user-controlled names is retained.
const GREEK: &[(&str, char)] = &[
    ("alpha", 'α'),
    ("beta", 'β'),
    ("gamma", 'γ'),
    ("delta", 'δ'),
    ("epsilon", 'ϵ'),
    ("zeta", 'ζ'),
    ("eta", 'η'),
    ("theta", 'θ'),
    ("iota", 'ι'),
    ("kappa", 'κ'),
    ("lambda", 'λ'),
    ("mu", 'μ'),
    ("nu", 'ν'),
    ("xi", 'ξ'),
    ("rho", 'ρ'),
    ("sigma", 'σ'),
    ("tau", 'τ'),
    ("upsilon", 'υ'),
    ("phi", 'ϕ'),
    ("chi", 'χ'),
    ("psi", 'ψ'),
    ("omega", 'ω'),
    ("Gamma", 'Γ'),
    ("Delta", 'Δ'),
    ("Theta", 'Θ'),
    ("Lambda", 'Λ'),
    ("Xi", 'Ξ'),
    ("Sigma", 'Σ'),
    ("Upsilon", 'Υ'),
    ("Phi", 'Φ'),
    ("Psi", 'Ψ'),
    ("Omega", 'Ω'),
];
/// A Greek letter's name spelled out in a run of plain letters, "theta" in "2theta", which reads as t·h·e·t·a unless
/// it is written \\theta or θ. π is a constant, read either way, and is left out.
pub fn spelled_greek(text: &str) -> Option<&str> {
    let bytes = text.as_bytes();
    let mut at = 0;
    while at < bytes.len() {
        if !bytes[at].is_ascii_alphabetic() {
            at += 1;
            continue;
        }
        let start = at;
        while at < bytes.len() && bytes[at].is_ascii_alphabetic() {
            at += 1;
        }
        let word = &text[start..at];
        if (start == 0 || bytes[start - 1] != b'\\') && word != "pi" && word.len() > 1 && greek(word).is_some() {
            return Some(word);
        }
    }
    None
}

/// Whether a command names a Greek letter: theta in \\theta.
pub fn is_greek(command: &str) -> bool {
    greek(command).is_some()
}

fn greek(command: &str) -> Option<char> {
    let name = match command {
        "varepsilon" => "epsilon",
        "vartheta" => "theta",
        "varphi" => "phi",
        "varrho" => "rho",
        "varsigma" => "sigma",
        s => s,
    };
    GREEK.iter().find(|(n, _)| *n == name).map(|(_, c)| *c)
}
fn canonical(c: char) -> char {
    match c {
        'ε' => 'ϵ',
        'ϑ' => 'θ',
        'φ' => 'ϕ',
        'ϱ' => 'ρ',
        'ς' => 'σ',
        'µ' => 'μ',
        '∆' => 'Δ',
        c => c,
    }
}

// The polynomial kernel stores each variable in one char. Use a reversible
// private range internally, reject it in raw input and decode it for output.
const FIRST: u32 = 0xf0000;
const LATIN: &str = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const SUB: &str = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
fn position(c: char) -> Option<usize> {
    if c.is_ascii() {
        return LATIN.find(c);
    }
    GREEK
        .iter()
        .position(|&(_, x)| x == c)
        .map(|i| i + LATIN.len())
}
fn decode(c: char) -> Option<(char, char)> {
    let n = (c as u32).checked_sub(FIRST)? as usize;
    let i = n / SUB.len();
    let base = if i < LATIN.len() {
        LATIN.as_bytes()[i] as char
    } else {
        GREEK.get(i - LATIN.len())?.1
    };
    Some((base, SUB.as_bytes()[n % SUB.len()] as char))
}
pub fn variable(c: char) -> bool {
    position(c).is_some() || decode(c).is_some()
}
pub fn show(c: char, tex: bool) -> String {
    let (base, index) = match decode(c) {
        Some((b, s)) => (b, Some(s)),
        None => (c, None),
    };
    let mut text = base.to_string();
    if tex {
        if let Some((name, _)) = GREEK.iter().find(|&&(_, x)| x == base) {
            text = format!("\\{name}");
        }
    }
    if let Some(sub) = index {
        text.push('_');
        text.push(sub)
    }
    text
}

/// Normalize only complete TeX commands. Leave other commands, including
/// fractions and roots, to the enclosing expression grammar.
pub fn normalize(raw: &str) -> Option<String> {
    if raw.len() > 4096 || raw.chars().any(|c| c as u32 >= FIRST) {
        return None;
    }
    if raw.is_ascii() && !raw.contains(['\\', '_']) {
        return Some(raw.to_string());
    }
    let mut chars = raw.chars().peekable();
    let mut out = String::new();
    const RAISED: &str = "⁰¹²³⁴⁵⁶⁷⁸⁹";
    while let Some(c) = chars.next() {
        if RAISED.contains(c) || c == '⁻' {
            out.push_str("^{");
            if c == '⁻' {
                out.push('-');
            } else {
                out.push(char::from(
                    b'0' + RAISED.chars().position(|x| x == c)? as u8,
                ));
            }
            while let Some(&digit) = chars.peek() {
                let Some(i) = RAISED.chars().position(|x| x == digit) else {
                    break;
                };
                out.push(char::from(b'0' + i as u8));
                chars.next();
            }
            if chars.peek().is_some_and(char::is_ascii_digit) {
                return None;
            }
            out.push('}');
            continue;
        }
        let letter = if c == '\\' {
            let mut word = String::new();
            while let Some(&ch) = chars.peek() {
                if !ch.is_ascii_alphabetic() {
                    break;
                }
                chars.next();
                word.push(ch);
            }
            if let Some(c) = greek(&word) {
                c
            } else {
                out.push('\\');
                out.push_str(&word);
                continue;
            }
        } else {
            canonical(c)
        };
        if chars.peek() == Some(&'_') {
            let base = position(letter)?;
            chars.next();
            let brace = chars.peek() == Some(&'{');
            if brace {
                chars.next();
            }
            let index = SUB.find(chars.next()?)?;
            if brace && chars.next() != Some('}') {
                return None;
            }
            out.push(char::from_u32(FIRST + (base * SUB.len() + index) as u32)?);
        } else {
            out.push(letter)
        }
    }
    Some(out)
}
pub fn one(s: &str) -> Option<char> {
    let text = normalize(s.trim())?;
    let mut chars = text.chars();
    let c = chars.next()?;
    (variable(c) && chars.next().is_none()).then_some(c)
}

pub(crate) mod serde_name {
    use serde::{Deserialize, Deserializer, Serializer};
    pub fn serialize<S: Serializer>(c: &char, s: S) -> Result<S::Ok, S::Error> {
        s.serialize_str(&super::show(*c, false))
    }
    pub fn deserialize<'de, D: Deserializer<'de>>(d: D) -> Result<char, D::Error> {
        super::one(&String::deserialize(d)?)
            .ok_or_else(|| serde::de::Error::custom("Invalid symbol"))
    }
}
pub(crate) mod serde_optional {
    use serde::{Deserialize, Deserializer, Serialize, Serializer};
    pub fn serialize<S: Serializer>(c: &Option<char>, s: S) -> Result<S::Ok, S::Error> {
        c.map(|v| super::show(v, false)).serialize(s)
    }
    pub fn deserialize<'de, D: Deserializer<'de>>(d: D) -> Result<Option<char>, D::Error> {
        Option::<String>::deserialize(d)?
            .map(|name| super::one(&name).ok_or_else(|| serde::de::Error::custom("Invalid symbol")))
            .transpose()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn round_trip_symbols() {
        for c in LATIN.chars().chain(GREEK.iter().map(|&(_, x)| x)) {
            for i in ['0', '9', 'a', 'z', 'A', 'Z'] {
                let compact = one(&format!("{c}_{i}")).unwrap();
                for tex in [true, false] {
                    assert_eq!(one(&show(compact, tex)), Some(compact))
                }
                assert_ne!(compact, c);
                assert!(one(&compact.to_string()).is_none());
            }
        }
        assert_eq!(one(r"\vartheta_{0}"), one("θ_0"));
        assert_eq!(one(r"\thetax"), None);
        assert_eq!(one("π"), None);
    }
}
