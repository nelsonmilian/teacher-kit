//! One canonical symbol per variable, shared by the algebra and answer readers.
//! π stays a constant. Greek spelling variants are accepted, and so is a subscript of one letter or digit, a number
//! from 10 to 99, or a small letter with 1 to 9 added or taken away: a_1, a_{12}, a_{n-1}. No table of
//! user-controlled names is retained.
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
// A letter has one of three kinds of thing below it, each in a range of its own: one letter or digit, a_1 and a_n;
// a number from 10 to 99, a_{12}; and a small letter with 1 to 9 added or taken away, a_{n-1} and a_{k+2}.
const FIRST: u32 = 0xf0000;
const LATIN: &str = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const SUB: &str = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const BASES: usize = LATIN.len() + GREEK.len();
const SMALL: &str = "abcdefghijklmnopqrstuvwxyz";
const TENS: usize = BASES * SUB.len();
const SHIFTS: usize = TENS + BASES * 90;
const END: usize = SHIFTS + BASES * SMALL.len() * 18;
fn position(c: char) -> Option<usize> {
    if c.is_ascii() {
        return LATIN.find(c);
    }
    GREEK
        .iter()
        .position(|&(_, x)| x == c)
        .map(|i| i + LATIN.len())
}
/// The one char a letter is kept as with this below it, or None where what is below is none of the three kinds.
fn subscript(base: usize, below: &[char]) -> Option<char> {
    let n = match below {
        [c] if c.is_ascii_alphanumeric() => base * SUB.len() + SUB.find(*c)?,
        [a, b] if ('1'..='9').contains(a) && b.is_ascii_digit() => {
            TENS + base * 90 + (*a as usize - '0' as usize) * 10 + (*b as usize - '0' as usize) - 10
        }
        [l, sign @ ('+' | '-'), d] if l.is_ascii_lowercase() && ('1'..='9').contains(d) => {
            let step = usize::from(*sign == '-') * 9 + (*d as usize - '1' as usize);
            SHIFTS + (base * SMALL.len() + SMALL.find(*l)?) * 18 + step
        }
        _ => return None,
    };
    char::from_u32(FIRST + n as u32)
}
fn decode(c: char) -> Option<(char, String)> {
    let n = (c as u32).checked_sub(FIRST)? as usize;
    let letter = |i: usize| if i < LATIN.len() { Some(LATIN.as_bytes()[i] as char) } else { GREEK.get(i - LATIN.len()).map(|g| g.1) };
    if n < TENS {
        return Some((letter(n / SUB.len())?, (SUB.as_bytes()[n % SUB.len()] as char).to_string()));
    }
    if n < SHIFTS {
        let k = n - TENS;
        return Some((letter(k / 90)?, (k % 90 + 10).to_string()));
    }
    if n < END {
        let k = n - SHIFTS;
        let (step, rest) = (k % 18, k / 18);
        let sign = if step >= 9 { '-' } else { '+' };
        let small = SMALL.as_bytes()[rest % SMALL.len()] as char;
        return Some((letter(rest / SMALL.len())?, format!("{small}{sign}{}", step % 9 + 1)));
    }
    None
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
        if sub.len() == 1 {
            text.push_str(&sub)
        } else {
            text.push_str(&format!("{{{sub}}}"))
        }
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
            // In braces what is below may be more than one char, and room in it changes nothing: a_{n - 1}.
            let mut below = vec![];
            if chars.peek() == Some(&'{') {
                chars.next();
                loop {
                    match chars.next()? {
                        '}' => break,
                        c if c.is_whitespace() => {}
                        _ if below.len() >= 3 => return None,
                        '−' => below.push('-'),
                        c => below.push(c),
                    }
                }
            } else {
                below.push(chars.next()?);
            }
            out.push(subscript(base, &below)?);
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

    #[test]
    fn a_term_before_or_after_the_nth_is_a_letter_of_its_own() {
        let before = one("a_{n-1}").expect("a_{n-1} is one letter");
        let after = one("a_{n+1}").expect("a_{n+1} is one letter");
        let nth = one("a_n").unwrap();
        assert!(before != after && before != nth && after != nth && one("a_{n-2}") != Some(before));
        // However it is spaced or its minus typed, and written back in braces.
        assert_eq!(one("a_{n - 1}"), Some(before));
        assert_eq!(one("a_{n−1}"), Some(before));
        assert_eq!(show(before, true), "a_{n-1}");
        assert_eq!(show(after, false), "a_{n+1}");
        assert_eq!(one(r"\theta_{k+9}").map(|c| show(c, true)), Some(r"\theta_{k+9}".into()));
        assert_eq!(one("F_{n-2}").map(|c| show(c, false)), Some("F_{n-2}".into()));
        // A number from 10 to 99 below is one letter too, and stays apart from the one-digit ones.
        let tenth = one("a_{10}").unwrap();
        assert!(tenth != one("a_1").unwrap() && tenth != one("a_{99}").unwrap());
        assert_eq!(show(tenth, true), "a_{10}");
        // Each code reads back as the letter it is written for, in every range.
        for (base, i) in [("A", 0), ("z", 1), (r"\Omega", 2)] {
            for below in ["0", "Z", "10", "99", "a+1", "n-1", "z-9", "z+9"] {
                let c = one(&format!("{base}_{{{below}}}")).unwrap_or_else(|| panic!("{base}_{{{below}}} {i}"));
                assert_eq!(one(&show(c, true)), Some(c));
                assert_eq!(one(&show(c, false)), Some(c));
            }
        }
        // Anything else below is no letter: a sum of two letters, a step of 10 or 0, a capital before the step, three
        // digits.
        for refused in ["a_{n+m}", "a_{n-10}", "a_{n+0}", "a_{N-1}", "a_{100}", "a_{05}", "a_{n-1", "a_{}"] {
            assert_eq!(one(refused), None, "{refused}");
        }
    }
}
