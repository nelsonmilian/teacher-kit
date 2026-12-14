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

/// 7:45 AM, 7:45 a.m. and 7:45am are all "7:45 am".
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
            if j < chars.len() && (chars[j] == 'a' || chars[j] == 'p') {
                let ap = chars[j];
                let mut k = j + 1;
                if k < chars.len() && chars[k] == '.' {
                    k += 1;
                }
                if k < chars.len() && chars[k] == ' ' {
                    k += 1;
                }
                if k < chars.len() && chars[k] == 'm' && chars.get(k + 1).is_none_or(|c| !c.is_alphanumeric()) {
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
    let a = words(one);
    let b = words(other);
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

pub fn same_text(stated: &str, worked: &str) -> bool {
    if matches!(worked, "∞" | "-∞") {
        let s = stated.trim().replace('−', "-").to_ascii_lowercase();
        let (sign, word) = match s.strip_prefix('-') {
            Some(t) => (-1, t),
            None => (1, s.strip_prefix('+').unwrap_or(&s)),
        };
        return (sign < 0) == (worked == "-∞") && matches!(word.trim(), "∞" | "\\infty" | "inf" | "infinity");
    }
    if worked == "does not exist" {
        let words = stated.trim().trim_end_matches('.').split_whitespace().collect::<Vec<_>>().join(" ");
        return matches!(words.to_ascii_lowercase().as_str(), "does not exist" | "dne" | "no existe");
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
