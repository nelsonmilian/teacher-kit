//! Text answers compared the way the page engine compares them (`asRead` and `capitalsAgree` in web/core.js).

/// Text with the differences that change nothing taken out: capitals, how much room the words and the signs have,
/// which minus sign was typed, and how a.m. and p.m. are dotted. So 300+20+5 is 300 + 20 + 5, 7,12,15 is 7, 12, 15,
/// 8 − 3 = 5 is 8 - 3 = 5 and 7:45 AM is 7:45 a.m. Words keep their spelling, and digits their places.
pub fn as_read(text: &str) -> String {
    let lowered = text.trim().to_lowercase().replace(['\u{2212}', '\u{2013}'], "-").replace(['\u{a0}', '\u{2009}', '\u{202f}'], " ");
    let lowered = normalize_ampm(&lowered);
    // Room around signs goes.
    let signs = "-+=,;:×÷*/<>()";
    let chars: Vec<char> = lowered.chars().collect();
    let mut out = String::new();
    let mut i = 0;
    while i < chars.len() {
        let c = chars[i];
        if c.is_whitespace() {
            let next = chars[i..].iter().find(|c| !c.is_whitespace());
            let prev = out.chars().last();
            if next.is_some_and(|n| signs.contains(*n)) || prev.is_some_and(|p| signs.contains(p)) || next.is_none() {
                i += 1;
                continue;
            }
            if !out.ends_with(' ') {
                out.push(' ');
            }
            i += 1;
            continue;
        }
        out.push(c);
        i += 1;
    }
    out
}

/// 7:45 AM, 7:45 a.m., 7:45 A.M. and 7:45am are all "7:45 am".
fn normalize_ampm(s: &str) -> String {
    let chars: Vec<char> = s.chars().collect();
    let mut out = String::new();
    let mut i = 0;
    while i < chars.len() {
        if chars[i].is_ascii_digit() {
            out.push(chars[i]);
            let mut j = i + 1;
            while j < chars.len() && chars[j] == ' ' {
                j += 1;
            }
            if j < chars.len() && matches!(chars[j].to_ascii_lowercase(), 'a' | 'p') {
                let ap = chars[j].to_ascii_lowercase();
                let mut k = j + 1;
                if k < chars.len() && chars[k] == '.' {
                    k += 1;
                }
                if k < chars.len() && chars[k] == ' ' {
                    k += 1;
                }
                if k < chars.len()
                    && chars[k].eq_ignore_ascii_case(&'m')
                    && chars.get(k + 1).is_none_or(|c| !c.is_alphanumeric())
                {
                    k += 1;
                    if k < chars.len() && chars[k] == '.' {
                        k += 1;
                    }
                    out.push(' ');
                    out.push(ap);
                    out.push('m');
                    i = k;
                    continue;
                }
            }
            i += 1;
            continue;
        }
        out.push(chars[i]);
        i += 1;
    }
    out
}

fn words(text: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut cur = String::new();
    for c in text.chars() {
        if c.is_alphabetic() || ('\u{300}'..='\u{36f}').contains(&c) {
            cur.push(c);
        } else if !cur.is_empty() {
            out.push(std::mem::take(&mut cur));
        }
    }
    if !cur.is_empty() {
        out.push(cur);
    }
    out
}

fn usual(word: &str) -> bool {
    let lower = word.to_lowercase();
    let upper = word.to_uppercase();
    let mut chars = word.chars();
    let title = match chars.next() {
        Some(first) => first.to_uppercase().collect::<String>() + &chars.as_str().to_lowercase(),
        None => String::new(),
    };
    word == lower || word == upper || word == title
}

/// Capitals count where they are the meaning: in a name of one letter, side a and vertex A, and inside a word, mL
/// and ML. A whole word may be written small, with a capital first or all in capitals: Odd is odd and YES is yes. So
/// may the word a text of several words opens with (A triangle and a triangle), and the T and F of a truth table.
pub fn capitals_agree(one: &str, other: &str) -> bool {
    // How a.m. and p.m. are written after a time changes nothing: 7:45 A.M. is 7:45 a.m.
    let a = words(&normalize_ampm(one));
    let b = words(&normalize_ampm(other));
    if a.len() != b.len() {
        return true;
    }
    if !a.is_empty() && a.iter().all(|w| matches!(w.to_lowercase().as_str(), "t" | "f" | "v")) {
        return true;
    }
    a.iter().zip(&b).enumerate().all(|(i, (w, v))| {
        if w == v || w.to_lowercase() != v.to_lowercase() {
            return true;
        }
        if w.chars().count() == 1 {
            return i == 0 && a.len() > 1 && matches!(w.to_lowercase().as_str(), "a" | "e" | "o" | "y");
        }
        usual(w) && usual(v)
    })
}

/// The commands of LaTeX that wrap words and say nothing more.
pub(crate) const WRAPS: &[&str] = &["text", "textrm", "mathrm", "mathit", "operatorname"];

/// A stated answer with what LaTeX wraps round words taken off, where nothing is wrapped inside it: with "text",
/// \text{does not exist} is does not exist, and \textbf{no} stays as it is.
pub(crate) fn unwrapped(stated: &str, commands: &[&str]) -> String {
    let mut out = String::new();
    let mut rest = stated;
    while let Some(at) = rest.find('\\') {
        out.push_str(&rest[..at]);
        let after = &rest[at + 1..];
        let name: String = after.chars().take_while(char::is_ascii_alphabetic).collect();
        let inside = after[name.len()..].trim_start().strip_prefix('{').and_then(|s| s.split_once('}'));
        match inside {
            Some((words, more)) if commands.contains(&name.as_str()) && !words.contains('{') => {
                out.push(' ');
                out.push_str(words);
                out.push(' ');
                rest = more;
            }
            _ => {
                out.push('\\');
                rest = after;
            }
        }
    }
    out + rest
}

/// What a stated answer says with no room in it and no capitals: a limit that is no number is read by its words.
fn said(stated: &str, commands: &[&str]) -> String {
    unwrapped(stated, commands).split_whitespace().collect::<String>().to_lowercase()
}

/// The words that say a whole number in English or in Spanish, without their accents, and the places of a decimal.
const NUMBER_WORDS: &[&str] = &[
    "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen",
    "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty", "thirty", "forty", "fifty", "sixty",
    "seventy", "eighty", "ninety", "hundred", "thousand", "million", "billion", "trillion", "cero", "un", "uno", "una",
    "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce",
    "quince", "dieciseis", "diecisiete", "dieciocho", "diecinueve", "veinte", "veintiun", "veintiuno", "veintidos",
    "veintitres", "veinticuatro", "veinticinco", "veintiseis", "veintisiete", "veintiocho", "veintinueve", "treinta",
    "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa", "cien", "ciento", "doscientos", "trescientos",
    "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos", "mil", "millon",
    "millones", "y",
];
const PLACE_WORDS: &[&str] = &["tenth", "hundredth", "thousandth", "millionth"];

/// A number said in words, as its words: small, without accents, hyphens or a full stop at the end. None where a word
/// in it says no number, or "and" stands where no number word does.
fn spoken(text: &str) -> Option<Vec<String>> {
    let plain: String = text
        .trim()
        .trim_end_matches('.')
        .to_lowercase()
        .chars()
        .map(|c| match c {
            'á' => 'a',
            'é' => 'e',
            'í' => 'i',
            'ó' => 'o',
            'ú' => 'u',
            '-' | '\u{2010}' | '\u{2011}' => ' ',
            c => c,
        })
        .collect();
    let said: Vec<String> = plain.split_whitespace().map(str::to_owned).collect();
    let number = |w: &str| NUMBER_WORDS.contains(&w) || PLACE_WORDS.iter().any(|p| w.strip_suffix('s').unwrap_or(w) == *p);
    let fine = said.iter().all(|w| w == "and" || number(w)) && said.iter().any(|w| w != "y" && number(w));
    // "and" joins two number words: none at either end, and never two together.
    let joined = said.first().is_some_and(|w| w != "and")
        && said.last().is_some_and(|w| w != "and")
        && !said.windows(2).any(|pair| pair[0] == "and" && pair[1] == "and");
    (fine && joined).then_some(said)
}

/// Whether a stated answer says the number a check said in words: three hundred and twenty five is three hundred
/// twenty-five, and veintitres is veintitrés. The "and" English may put after hundred is left out where the number is
/// whole; in one with a part below one, three and forty-five hundredths, it is the point, and it counts.
fn same_number_said(stated: &str, worked: &str) -> Option<bool> {
    let (mine, theirs) = (spoken(worked)?, spoken(stated)?);
    let whole = !mine.iter().any(|w| PLACE_WORDS.iter().any(|p| w.strip_suffix('s').unwrap_or(w) == *p));
    let key = |words: Vec<String>| words.into_iter().filter(|w| !(whole && w == "and")).collect::<Vec<_>>();
    Some(key(mine) == key(theirs))
}

pub fn same_text(stated: &str, worked: &str) -> bool {
    // As web/core.js reads them: \infty, ∞, inf and infinity with or without a sign, also inside \text{…} or $…$,
    // and does not exist, DNE or no existe, also inside \text{…} and with a full stop.
    if matches!(worked, "∞" | "-∞") {
        let s = said(stated, WRAPS).replace(['−', '–', '—'], "-").replace('$', "");
        let (sign, word) = match s.strip_prefix('-') {
            Some(t) => (-1, t),
            None => (1, s.strip_prefix('+').unwrap_or(&s)),
        };
        return (sign < 0) == (worked == "-∞") && matches!(word, "∞" | "\\infty" | "inf" | "infinity");
    }
    if worked == "does not exist" {
        let words = said(stated, &["text"]);
        return matches!(words.strip_suffix('.').unwrap_or(&words), "doesnotexist" | "dne" | "noexiste");
    }
    if let Some(same) = same_number_said(stated, worked) {
        return same;
    }
    as_read(stated) == as_read(worked) && capitals_agree(stated, worked)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn capitals_count_only_where_they_mean_something() {
        assert!(same_text("Odd", "odd"));
        assert!(same_text("YES", "yes"));
        assert!(same_text("A triangle", "a triangle"));
        assert!(!same_text("mL", "ML"));
        assert!(!same_text("a", "A"));
        assert!(same_text("300+20+5", "300 + 20 + 5"));
        assert!(same_text("7:45 AM", "7:45 a.m."));
        assert!(same_text("8 − 3 = 5", "8 - 3 = 5"));
        assert!(!same_text("1 000", "1000"));
    }
}
