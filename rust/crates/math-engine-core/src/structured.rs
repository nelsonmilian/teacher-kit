//! Answers that retain the mathematical structure the question asks for.
use crate::{Periodic, Region, Sparse, Value};
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case", tag = "form")]
pub enum Structured {
    Equation {
        left: Value,
        right: Value,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        branch: Option<String>,
    },
    Inequality {
        left: Value,
        op: String,
        right: Value,
    },
    Notation {
        sigma: bool,
        #[serde(with = "crate::symbols::serde_name")]
        var: char,
        whole: Value,
        lo: Value,
        hi: Value,
    },
    Standard {
        whole: Sparse,
    },
    Vertex {
        #[serde(with = "crate::symbols::serde_name")]
        var: char,
        a: crate::Rational,
        h: crate::Rational,
        k: crate::Rational,
    },
    Divided {
        quotient: crate::Poly,
        remainder: crate::Poly,
        by: crate::Poly,
    },
    Equivalent {
        whole: Value,
    },
    Expression {
        notation: crate::Expression,
    },
    ExactPoint {
        x: Value,
        y: Value,
    },
    ExactVector {
        parts: Vec<Value>,
    },
    Parametric {
        parts: Vec<Value>,
        #[serde(default)]
        params: Vec<char>,
    },
    Periodic {
        series: Periodic,
    },
    Primitive {
        whole: Value,
        constant: char,
        #[serde(default, with = "crate::symbols::serde_optional")]
        variable: Option<char>,
    },
    Pieces {
        name: String,
        pieces: Vec<(Value, Region)>,
    },
    Groups {
        groups: Vec<(Option<String>, Vec<Value>)>,
    },
    Sequence {
        ordered: bool,
        items: Vec<Value>,
    },
}

fn bag(items: &[Value], stated: &str, ordered: bool) -> bool {
    let s = stated.trim();
    if items.is_empty() {
        return matches!(
            s.to_lowercase().as_str(),
            "none" | "ninguno" | "ninguna" | "nada" | "∅" | "-" | "{}" | "[]"
        );
    }
    let parts = crate::value::split_items(s, items.iter().all(Value::is_number));
    if parts.len() != items.len() {
        return false;
    }
    let mut used = vec![false; items.len()];
    for (i, part) in parts.iter().enumerate() {
        let Some(index) = items.iter().enumerate().position(|(j, x)| {
            (!ordered || i == j) && !used[j] && x.matches_answer(part, None, None).unwrap_or(false)
        }) else {
            return false;
        };
        used[index] = true;
    }
    true
}

/// What a part says of the group with this name: the part with the name taken off its front, and a colon or an equals
/// sign after it, if one is there. primes: 2, 3, 5, primes = 2, 3, 5 and Primes 2, 3, 5 all say 2, 3, 5. None where
/// the part does not open with the name as a word of its own.
fn named(part: &str, label: &str) -> Option<String> {
    let part = part.split_whitespace().collect::<Vec<_>>().join(" ");
    let label = label.split_whitespace().collect::<Vec<_>>().join(" ");
    if label.is_empty() || part.get(..label.len())?.to_lowercase() != label.to_lowercase() {
        return None;
    }
    let rest = &part[label.len()..];
    if rest.starts_with(char::is_alphanumeric) {
        return None;
    }
    let rest = rest.trim_start();
    Some(rest.strip_prefix([':', '=']).unwrap_or(rest).trim().to_owned())
}

/// What stands in one pair of brackets round the whole of this: 2, 3, 5 in (2, 3, 5), [2, 3, 5] or \{2, 3, 5\}. None
/// where no one pair holds it all, as in (1, 2), (3, 4).
fn bracketed(s: &str) -> Option<&str> {
    let s = s.trim();
    if let Some(inside) = s.strip_prefix("\\{").and_then(|t| t.strip_suffix("\\}")) {
        return (!inside.contains("\\}")).then_some(inside);
    }
    let close = match s.chars().next()? {
        '(' => ')',
        '[' => ']',
        '{' => '}',
        _ => return None,
    };
    let open = s.chars().next()?;
    let mut depth = 0usize;
    for (at, c) in s.char_indices() {
        if c == open {
            depth += 1;
        } else if c == close {
            depth -= 1;
            if depth == 0 {
                return (at + 1 == s.len()).then(|| &s[1..at]);
            }
        }
    }
    None
}

fn matches_groups(groups: &[(Option<String>, Vec<Value>)], stated: &str) -> bool {
    let s = stated.trim();
    let nested =
        groups.len() > 1 && !s.contains([';', '\n']) && groups.iter().all(|(k, _)| k.is_none());
    let parts = if nested {
        s.split("},")
            .enumerate()
            .map(|(i, p)| {
                if i + 1 < groups.len() {
                    format!("{p}}}")
                } else {
                    p.to_owned()
                }
            })
            .collect::<Vec<_>>()
    } else {
        s.split([';', '\n']).map(str::to_owned).collect::<Vec<_>>()
    };
    if parts.len() != groups.len() {
        return false;
    }
    let mut open = groups.iter().collect::<Vec<_>>();
    // What is in a group may stand in one pair of brackets: Primes (2, 3, 5) and {3, 6, 9}.
    let holds = |items: &[Value], body: &str| bag(items, body, false) || bracketed(body).is_some_and(|inner| bag(items, inner, false));
    for part in parts {
        let Some(i) = open.iter().position(|(name, items)| match name {
            Some(label) => named(&part, label).is_some_and(|body| holds(items, &body)),
            None => holds(items, &part),
        }) else {
            return false;
        };
        open.remove(i);
    }
    open.is_empty()
}

fn matches_pieces(pieces: &[(Value, Region)], s: &str) -> bool {
    let mut s = s.trim();
    if let Some((lead, body)) = s.split_once('=') {
        if !lead.contains(['<', '>', '≤', '≥', ';', '&']) && !lead.contains(" if ") {
            s = body.trim()
        }
    }
    let tex = s.starts_with("\\begin{cases}");
    if tex {
        let Some(body) = s
            .strip_prefix("\\begin{cases}")
            .and_then(|s| s.strip_suffix("\\end{cases}"))
        else {
            return false;
        };
        s = body;
    }
    let rows = if tex {
        s.split("\\\\").collect::<Vec<_>>()
    } else {
        s.split(';').collect()
    };
    if rows.len() != pieces.len() {
        return false;
    }
    let mut open = pieces.iter().collect::<Vec<_>>();
    let mut rest = None;
    for row in rows {
        // In a line the rule and where it holds stand apart with a word, or a comma: 3x if 0 <= x <= 5, 3x, 0 ≤ x ≤ 5,
        // and 3x otherwise.
        let otherwise = ["otherwise", "\\text{otherwise}", "en otro caso", "de lo contrario"]
            .iter()
            .find_map(|word| row.trim().strip_suffix(word).map(|rule| (rule, "otherwise")));
        let Some((rule, domain)) = [
            "&", " if ", " when ", " for ", " where ", " si ", " cuando ", " para ",
        ]
        .iter()
        .find_map(|separator| row.split_once(separator))
        .or(otherwise)
        .or_else(|| row.rsplit_once(',')) else {
            return false;
        };
        // x^2 - 1, & \text{if } x > 0: the comma after a rule and the word before its condition are words.
        let rule = rule.trim().trim_end_matches(',');
        let mut domain = domain.trim();
        if let Some(inner) = domain.strip_prefix("\\text{").and_then(|t| t.split_once('}')) {
            let (word, after) = inner;
            if word.trim() == "otherwise" || after.trim().is_empty() && ["en otro caso", "de lo contrario"].contains(&word.trim()) {
                domain = "otherwise";
            } else if ["if", "when", "for", "where", "si", "cuando", "para"].contains(&word.trim()) {
                domain = after.trim();
            }
        }
        // The rule that holds otherwise holds wherever no other does: it is the piece left.
        if domain == "otherwise" {
            if rest.is_some() {
                return false;
            }
            rest = Some(rule);
            continue;
        }
        let Some(i) = open.iter().position(|(v, r)| {
            r.matches(domain) && v.matches_answer(rule, None, None).unwrap_or(false)
        }) else {
            return false;
        };
        open.remove(i);
    }
    if let Some(rule) = rest {
        let [(v, _)] = open.as_slice() else {
            return false;
        };
        if !v.matches_answer(rule, None, None).unwrap_or(false) {
            return false;
        }
        open.clear();
    }
    open.is_empty()
}

impl Structured {
    pub fn value(self) -> Value {
        Value::Structured(Box::new(self))
    }
    pub fn math(&self) -> bool {
        match self {
            Self::Groups { .. } => false,
            Self::Sequence { items, .. } => items.iter().any(Value::is_math),
            // Arithmetic written out, 300 + 20 + 5, is math only with a letter, a root or π in it.
            Self::Expression { notation } => notation.total.as_ref().is_none_or(Value::is_math),
            _ => true,
        }
    }
    pub fn size_bits(&self) -> u64 {
        match self {
            Self::Notation { whole, lo, hi, .. } => {
                whole.size_bits().max(lo.size_bits()).max(hi.size_bits())
            }
            Self::Standard { whole } => whole.bits(),
            Self::Equation { left, right, .. } => left.size_bits().max(right.size_bits()),
            Self::Inequality { left, right, .. } => left.size_bits().max(right.size_bits()),
            Self::Equivalent { whole } => whole.size_bits(),
            Self::Vertex { a, h, k, .. } => a.bits().max(h.bits()).max(k.bits()),
            Self::Divided {
                quotient,
                remainder,
                by,
            } => [quotient, remainder, by]
                .into_iter()
                .flat_map(|p| &p.coeffs)
                .map(crate::Rational::bits)
                .max()
                .unwrap_or(0),
            Self::Expression { notation } => notation
                .total
                .as_ref()
                .map(Value::size_bits)
                .unwrap_or(0)
                .max(notation.text.len() as u64),
            Self::ExactPoint { x, y } => x.size_bits().max(y.size_bits()),
            Self::ExactVector { parts } => parts.iter().map(Value::size_bits).max().unwrap_or(0),
            Self::Parametric { parts, .. } => {
                parts.iter().map(Value::size_bits).max().unwrap_or(0) + parts.len() as u64
            }
            Self::Periodic { series } => {
                series
                    .starts
                    .iter()
                    .map(|(a, b)| a.bits().max(b.bits()))
                    .max()
                    .unwrap_or(0)
                    .max(series.period.bits())
                    + series.starts.len() as u64
            }
            Self::Primitive { whole, .. } => whole.size_bits(),
            Self::Pieces { pieces, .. } => pieces
                .iter()
                .map(|(x, r)| x.size_bits().max(r.size_bits()))
                .max()
                .unwrap_or(0),
            Self::Groups { groups } => groups
                .iter()
                .flat_map(|(_, items)| items)
                .map(Value::size_bits)
                .max()
                .unwrap_or(0),
            Self::Sequence { items, .. } => items.iter().map(Value::size_bits).max().unwrap_or(0),
        }
    }
    pub fn format(&self, tex: bool) -> String {
        let show = |v: &Value| {
            if tex {
                v.format_latex(None).unwrap_or_else(|_| v.to_string())
            } else {
                v.to_string()
            }
        };
        let joined = |vs: &[Value]| vs.iter().map(&show).collect::<Vec<_>>().join(", ");
        match self {
            Self::Notation {
                sigma,
                var,
                whole,
                lo,
                hi,
            } => crate::notation::format(tex, *sigma, *var, whole, lo, hi),
            Self::Standard { whole } => whole.format(tex),
            Self::Equation { left, right, .. } => format!("{} = {}", show(left), show(right)),
            Self::Inequality { left, op, right } => {
                let fmt_side = |v: &Value| match v {
                    Value::Rational(q) if q.is_terminating_decimal() => {
                        q.format_decimal().unwrap_or_else(|_| show(v))
                    }
                    Value::Poly(p) => crate::Sparse::from_poly(p).format_decimal(true),
                    Value::Multi(p) => p.format_decimal(true),
                    Value::Function(f) => f.format(),
                    other => show(other),
                };
                let op_shown = if tex {
                    match op.as_str() {
                        "<=" => "\\le",
                        ">=" => "\\ge",
                        "!=" => "\\ne",
                        other => other,
                    }
                } else {
                    op.as_str()
                };
                format!("{} {op_shown} {}", fmt_side(left), fmt_side(right))
            }
            Self::Equivalent { whole } => show(whole),
            Self::Vertex { var, a, h, k } => crate::presentation::vertex(*var, a, h, k, tex),
            Self::Divided {
                quotient,
                remainder,
                by,
            } => crate::presentation::divided(quotient, remainder, by, tex),
            Self::Expression { notation } => {
                if tex {
                    notation.latex.clone()
                } else {
                    notation.text.clone()
                }
            }
            Self::ExactPoint { x, y } => format!("({}, {})", show(x), show(y)),
            Self::Parametric { parts, .. } => format!("({})", joined(parts)),
            Self::ExactVector { parts } => {
                if tex {
                    format!("\\langle {} \\rangle", joined(parts))
                } else {
                    format!("⟨{}⟩", joined(parts))
                }
            }
            Self::Periodic { series } => series.format(tex),
            Self::Primitive {
                whole, constant, ..
            } => {
                let base = show(whole);
                if base == "0" {
                    constant.to_string()
                } else {
                    format!("{base} + {constant}")
                }
            }
            Self::Pieces { name, pieces } => {
                let prefix = if name.is_empty() {
                    String::new()
                } else {
                    format!("{name} = ")
                };
                let body = pieces
                    .iter()
                    .map(|(rule, domain)| {
                        format!(
                            "{}{}{}",
                            show(rule),
                            if tex { " & " } else { " if " },
                            domain.format_inequality(tex)
                        )
                    })
                    .collect::<Vec<_>>()
                    .join(if tex { " \\\\ " } else { "; " });
                if tex {
                    format!("{prefix}\\begin{{cases}}{body}\\end{{cases}}")
                } else {
                    prefix + &body
                }
            }
            Self::Groups { groups } => groups
                .iter()
                .map(|(label, items)| {
                    let s = if items.is_empty() {
                        "none".into()
                    } else {
                        joined(items)
                    };
                    if let Some(label) = label {
                        format!("{label}: {s}")
                    } else {
                        s
                    }
                })
                .collect::<Vec<_>>()
                .join("; "),
            Self::Sequence { items, .. } => joined(items),
        }
    }
    pub fn matches(&self, s: &str) -> bool {
        if s.len() > 4096 {
            return false;
        }
        match self {
            Self::Notation {
                sigma,
                var,
                whole,
                lo,
                hi,
            } => crate::notation::matches(s, *sigma, *var, whole, lo, hi).unwrap_or(false),
            Self::Standard { whole } => crate::presentation::standard(whole, s),
            Self::Equation { left, right, .. } => crate::equation::matches(left, right, s),
            Self::Inequality { left, op, right } => {
                let norm = s
                    .replace("\\left", "")
                    .replace("\\right", "")
                    .replace("\\leq", "<=")
                    .replace("\\geq", ">=")
                    .replace("\\neq", "!=")
                    .replace("\\le", "<=")
                    .replace("\\ge", ">=")
                    .replace("\\ne", "!=")
                    .replace('≤', "<=")
                    .replace('≥', ">=")
                    .replace('≠', "!=")
                    .replace('−', "-");
                let found = ["<=", ">=", "!=", "<", ">"]
                    .iter()
                    .find_map(|tok| norm.split_once(tok).map(|(l, r)| (l.trim(), *tok, r.trim())));
                let Some((sl, sop, sr)) = found else { return false };
                if ["<=", ">=", "!=", "<", ">", "="].iter().any(|t| sr.contains(t)) {
                    return false;
                }
                let flip = |o: &str| match o {
                    "<" => ">",
                    ">" => "<",
                    "<=" => ">=",
                    ">=" => "<=",
                    "!=" => "!=",
                    _ => "",
                };
                let side_eq = |expected: &Value, raw: &str| -> bool {
                    expected.matches_answer(raw, None, None).unwrap_or(false)
                        || crate::expression::same_symbolic_value(expected, raw, false) == Some(true)
                };
                (sop == op && side_eq(left, sl) && side_eq(right, sr))
                    || (flip(sop) == op && side_eq(left, sr) && side_eq(right, sl))
            }
            Self::Equivalent { whole } => crate::expression::equivalent(whole, s),
            Self::Vertex { .. } => crate::expression::same_terms(&self.format(true), s),
            Self::Divided {
                quotient,
                remainder,
                by,
            } => crate::presentation::matches_divided(quotient, remainder, by, s).unwrap_or(false),
            Self::Expression { notation } => notation.matches(s),
            Self::ExactPoint { x, y } => {
                let t = s
                    .trim()
                    .replace(r"\left(", "(")
                    .replace(r"\right)", ")");
                t.trim()
                    .strip_prefix('(')
                    .and_then(|v| v.strip_suffix(')'))
                    .and_then(|v| {
                        let items = crate::value::split_items(v, false);
                        (items.len() == 2).then_some(items)
                    })
                    .is_some_and(|items| {
                        x.matches_answer(items[0].trim(), None, None).unwrap_or(false)
                            && y.matches_answer(items[1].trim(), None, None).unwrap_or(false)
                    })
            }
            Self::ExactVector { parts } => {
                let t = s
                    .trim()
                    .replace(r"\left\langle", "⟨")
                    .replace(r"\right\rangle", "⟩")
                    .replace(r"\langle", "⟨")
                    .replace(r"\rangle", "⟩")
                    .replace(r"\left(", "(")
                    .replace(r"\right)", ")");
                let inner = t
                    .trim()
                    .strip_prefix('⟨')
                    .and_then(|v| v.strip_suffix('⟩'))
                    .or_else(|| t.trim().strip_prefix('<').and_then(|v| v.strip_suffix('>')))
                    .or_else(|| t.trim().strip_prefix('(').and_then(|v| v.strip_suffix(')')));
                inner.is_some_and(|body| {
                    let items = crate::value::split_items(body, false);
                    items.len() == parts.len()
                        && parts
                            .iter()
                            .zip(items)
                            .all(|(p, it)| p.matches_answer(it.trim(), None, None).unwrap_or(false))
                })
            }
            Self::Periodic { series } => series.matches(s),
            Self::Primitive {
                whole, variable, ..
            } => {
                if let Ok(p) = Sparse::from_value(whole) {
                    return crate::expression::polynomial_family(&p, s);
                }
                let clean = s.trim();
                ['C', 'K', 'c', 'k'].iter().any(|&c| {
                    if *variable == Some(c) {
                        return false;
                    }
                    clean
                        .strip_suffix(c)
                        .and_then(|s| s.trim_end().strip_suffix('+'))
                        .or_else(|| {
                            clean
                                .strip_prefix(c)
                                .and_then(|s| {
                                    let tail = s.trim_start();
                                    tail.strip_prefix('+').or_else(|| tail.starts_with(['-', '−']).then_some(tail))
                                })
                        })
                        .is_some_and(|stripped| {
                            crate::expression::matches_primitive(whole, stripped.trim())
                                || whole.matches_answer(stripped.trim(), None, None).unwrap_or(false)
                        })
                })
            }
            Self::Pieces { pieces, .. } => matches_pieces(pieces, s),
            Self::Groups { groups } => matches_groups(groups, s),
            Self::Sequence { ordered, items } => bag(items, s, *ordered),
            Self::Parametric { parts, .. } => {
                let t = s
                    .trim()
                    .replace(r"\left(", "(")
                    .replace(r"\right)", ")");
                t.trim()
                    .strip_prefix('(')
                    .and_then(|v| v.strip_suffix(')'))
                    .is_some_and(|body| {
                        let items = crate::value::split_items(body, false);
                        items.len() == parts.len()
                            && parts
                                .iter()
                                .zip(items)
                                .all(|(p, it)| p.matches_answer(it.trim(), None, None).unwrap_or(false))
                    })
            }
        }
    }
}
