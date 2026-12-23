//! Some exercises ask for a particular decomposition, including its units or denominator.
//! Preserve those parts through serialization instead of reducing everything to a scalar.
use crate::{MathError, Rational, Value};
use num_bigint::BigInt;
use num_integer::Integer;
use num_traits::{One, ToPrimitive, Zero};
use serde::{Deserialize, Serialize};
use std::fmt;

#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[serde(tag = "form", rename_all = "snake_case")]
pub enum Writing {
    Time {
        clock: crate::clock::Clock,
    },
    Fraction {
        negative: bool,
        whole: Option<Rational>,
        top: Rational,
        bottom: Rational,
    },
    Division {
        quotient: Rational,
        remainder: Rational,
    },
    Ratio {
        parts: Vec<Rational>,
    },
    Amount {
        parts: Vec<(Rational, String)>,
    },
}

type Result<T> = std::result::Result<T, MathError>;
fn invalid(why: &str) -> MathError {
    MathError::DomainError(why.into())
}
fn rat(x: &Value) -> Result<Rational> {
    match x {
        Value::Rational(q) => Ok(q.clone()),
        Value::Text(s) => Rational::parse(s),
        _ => Err(invalid("Expected a number.")),
    }
}
fn integer(n: BigInt) -> Result<Rational> {
    Rational::new(n, BigInt::one())
}
/// The amount a fraction names as it is written: ±(whole + top/bottom).
fn amount(negative: bool, whole: &Option<Rational>, top: &Rational, bottom: &Rational) -> Result<Rational> {
    let n = whole.clone().unwrap_or_else(Rational::zero) * bottom.clone() + top.clone();
    let q = n.checked_div(bottom)?;
    Ok(if negative { -q } else { q })
}

/// Hold a mixed number's wholes and fraction to the proved check that together they name `out`. Parts too large for
/// that check, or a top that is a whole or more, are held to the proved sum of the wholes and the fraction instead.
fn held_mixed(negative: bool, whole: &Rational, top: &Rational, bottom: &Rational, out: &Rational) -> Result<()> {
    if let (Some(w), Some(t), Some(b)) = (whole.numer().to_u128(), top.numer().to_u128(), bottom.numer().to_u128()) {
        if t < b {
            crate::certified!(
                crate::school::numeration::check_mixed_number(negative, w, t, b, &out.to_ratio()),
                "mixed number failed proved check"
            );
            return Ok(());
        }
    }
    let part = top.checked_div(bottom)?;
    crate::certified!(
        crate::school::fraction::check_sum(&whole.to_ratio(), &part.to_ratio(), &out.abs().to_ratio()),
        "mixed number failed proved sum check"
    );
    Ok(())
}

/// The digits and the number of decimal places that write `q` as a decimal that ends, when it has one.
fn decimal_digits(q: &Rational) -> Result<(u128, u8)> {
    let mut rest = q.denom().clone();
    for p in [2u8, 5] {
        let p = BigInt::from(p);
        while (&rest % &p).is_zero() {
            rest /= &p;
        }
    }
    if !rest.is_one() {
        return Err(invalid("Only a fraction whose bottom has no factor but 2 and 5 has a decimal that ends."));
    }
    let (mut digits, mut scale) = (q.abs(), 0u8);
    while !digits.is_integer() {
        digits = digits * Rational::from_i64(10);
        scale += 1;
    }
    match (digits.numer().to_u128(), scale <= 38) {
        (Some(d), true) => Ok((d, scale)),
        _ => Err(invalid("That decimal has too many digits.")),
    }
}

/// The words for the counts from 1 to 20, and the names of one part and of more than one of a whole cut into 2 to 12
/// equal parts, as Florida writes a fraction in words.
const COUNTS: [&str; 20] = [
    "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen",
    "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty",
];
const PARTS: [(&str, &str); 11] = [
    ("half", "halves"), ("third", "thirds"), ("fourth", "fourths"), ("fifth", "fifths"), ("sixth", "sixths"),
    ("seventh", "sevenths"), ("eighth", "eighths"), ("ninth", "ninths"), ("tenth", "tenths"),
    ("eleventh", "elevenths"), ("twelfth", "twelfths"),
];

/// Florida's word form of `top/bottom`, four-thirds, or with `numeral` its numeral-word form, 4 thirds, for a top from
/// 1 to 20 and a bottom from 2 to 12.
fn fraction_words(top: u128, bottom: u128, numeral: bool) -> Option<String> {
    let count = COUNTS.get(usize::try_from(top).ok()?.checked_sub(1)?)?;
    let (one, more) = PARTS.get(usize::try_from(bottom).ok()?.checked_sub(2)?)?;
    let part = if top == 1 { one } else { more };
    Some(if numeral { format!("{top} {part}") } else { format!("{count}-{part}") })
}

/// The top and bottom of a fraction written in words, four-thirds or 4 thirds, held to the proved word-form check.
fn read_fraction_words(text: &str) -> Option<(u128, u128)> {
    let (numeral, (count, part)) = match text.split_once('-') {
        Some(pair) => (false, pair),
        None => (true, text.split_once(' ')?),
    };
    let top = if numeral { count.parse::<u128>().ok()? } else { COUNTS.iter().position(|w| *w == count)? as u128 + 1 };
    let bottom = PARTS.iter().position(|(one, more)| *one == part || *more == part)? as u128 + 2;
    if fraction_words(top, bottom, numeral)? != text {
        return None;
    }
    crate::certified!(
        crate::school::numeration::check_fraction_words(top, bottom, numeral, text.as_bytes()),
        "fraction words failed proved check"
    );
    Some((top, bottom))
}

fn name(x: &Value) -> Result<&str> {
    if let Value::Text(s) = x {
        Ok(s.trim())
    } else {
        Err(invalid("Expected a unit name."))
    }
}

impl Writing {
    pub fn new(which: &str, args: &[Value]) -> Result<Self> {
        match (which, args) {
            ("Time", args) => Ok(Self::Time {
                clock: crate::clock::Clock::new(args)?,
            }),
            ("Fraction", [Value::Written(w @ Self::Fraction { .. })]) => Ok(w.clone()),
            // A fraction written in words keeps its top and bottom as written: four-eighths is 4/8.
            ("Fraction", [Value::Text(s)]) if Rational::parse(s).is_err() => {
                let (top, bottom) = read_fraction_words(s.trim()).ok_or_else(|| {
                    invalid("Write a fraction as 4/3, or in words as four-thirds or 4 thirds, with a top from 1 to 20 and a bottom from 2 to 12.")
                })?;
                Ok(Self::Fraction {
                    negative: false,
                    whole: None,
                    top: integer(BigInt::from(top))?,
                    bottom: integer(BigInt::from(bottom))?,
                })
            }
            ("Fraction", [v]) => {
                let r = rat(v)?;
                Ok(Self::Fraction {
                    negative: r.is_negative(),
                    whole: None,
                    top: integer(r.abs().numer().clone())?,
                    bottom: integer(r.denom().clone())?,
                })
            }
            ("Fraction" | "Mixed" | "divide", [.., a, b]) => {
                let (n, d) = (rat(a)?, rat(b)?);
                if !n.is_integer() || !d.is_integer() || d <= Rational::zero() {
                    return Err(invalid("Use whole numbers and a positive divisor."));
                }
                if which == "divide" {
                    let (quotient, remainder) = n.div_rem_checked(&d)?;
                    return Ok(Self::Division {
                        quotient,
                        remainder,
                    });
                }
                let (negative, whole) = if which == "Mixed" {
                    let w = rat(&args[0])?;
                    if !w.is_integer() || n.is_negative() {
                        return Err(invalid("Use a whole part and a nonnegative numerator."));
                    }
                    (w.is_negative(), Some(w.abs()))
                } else {
                    (n.is_negative(), None)
                };
                Ok(Self::Fraction {
                    negative,
                    whole,
                    top: n.abs(),
                    bottom: d,
                })
            }
            ("Ratio", args) => {
                let args = if let [Value::List(v)] = args {
                    v.as_slice()
                } else {
                    args
                };
                let parts = args.iter().map(rat).collect::<Result<Vec<_>>>()?;
                if parts.len() < 2
                    || parts.iter().any(Rational::is_negative)
                    || parts.iter().all(Rational::is_zero)
                {
                    return Err(invalid(
                        "Use two or more nonnegative parts with a positive total.",
                    ));
                }
                Ok(Self::Ratio { parts })
            }
            ("Amount", args) if !args.is_empty() && args.len() % 2 == 0 => {
                let parts = args
                    .chunks_exact(2)
                    .map(|pair| Ok((rat(&pair[0])?, name(&pair[1])?.to_string())))
                    .collect::<Result<Vec<_>>>()?;
                measure(&parts)?;
                Ok(Self::Amount { parts })
            }
            _ => Err(invalid("Check the number of parts and their units.")),
        }
    }

    /// Add two nonnegative fractions with the same positive integer denominator,
    /// preserving the unreduced denominator in the result (e.g. `2/6 + 1/6 -> 3/6`, `3/5 + 4/5 -> 7/5`).
    pub fn add_like(&self, other: &Self) -> Result<Self> {
        let (
            Self::Fraction {
                negative: neg1,
                whole: w1,
                top: a,
                bottom: d1,
            },
            Self::Fraction {
                negative: neg2,
                whole: w2,
                top: b,
                bottom: d2,
            },
        ) = (self, other)
        else {
            return Err(invalid("Add like fractions with the same positive denominator."));
        };
        if *neg1 || *neg2 || w1.is_some() || w2.is_some() {
            return Err(invalid("Add nonnegative fractions without whole parts."));
        }
        if a.is_negative() || !a.is_integer() || b.is_negative() || !b.is_integer() {
            return Err(invalid(
                "Use nonnegative whole numerators when adding like fractions.",
            ));
        }
        if *d1 <= Rational::zero()
            || !d1.is_integer()
            || *d2 <= Rational::zero()
            || !d2.is_integer()
        {
            return Err(invalid(
                "Use positive whole denominators when adding like fractions.",
            ));
        }
        if d1 != d2 {
            return Err(invalid("Add like fractions with the same positive denominator."));
        }
        if a.bits() > crate::MAX_BITS || b.bits() > crate::MAX_BITS || d1.bits() > crate::MAX_BITS {
            return Err(invalid("Fraction is too large."));
        }
        let top = a.clone() + b.clone();
        if top.bits() > crate::MAX_BITS || d1.bits() > crate::MAX_BITS {
            return Err(invalid("Fraction is too large."));
        }
        let lhs = amount(false, &None, a, d1)?;
        let rhs = amount(false, &None, b, d2)?;
        let sum = amount(false, &None, &top, d1)?;
        crate::certified!(
            crate::school::fraction::check_sum(&lhs.to_ratio(), &rhs.to_ratio(), &sum.to_ratio()),
            "written like-fraction sum failed proved check"
        );
        Ok(Self::Fraction {
            negative: false,
            whole: None,
            top,
            bottom: d1.clone(),
        })
    }

    /// Return the exact rational value of a written fraction.
    pub fn rational_value(&self) -> Result<Rational> {
        match self {
            Self::Fraction {
                negative,
                whole,
                top,
                bottom,
            } => amount(*negative, whole, top, bottom),
            _ => Err(invalid("Expected a written fraction.")),
        }
    }

    /// Format a written fraction as LaTeX using the shared fraction formatter.
    pub fn format_latex(&self) -> Result<String> {
        match self {
            Self::Fraction { .. } => Ok(crate::value::fraction_str_to_latex(&self.to_string())),
            _ => Err(invalid("Expected a written fraction.")),
        }
    }

    pub fn bits(&self) -> u64 {
        match self {
            Self::Time { .. } => 16,
            Self::Fraction {
                whole, top, bottom, ..
            } => whole
                .iter()
                .chain([top, bottom])
                .map(Rational::bits)
                .max()
                .unwrap_or(0),
            Self::Division {
                quotient,
                remainder,
            } => quotient.bits().max(remainder.bits()),
            Self::Amount { parts } => {
                parts
                    .iter()
                    .map(|(x, s)| x.bits() + s.len() as u64)
                    .max()
                    .unwrap_or(0)
                    + parts.len() as u64
            }
            Self::Ratio { parts } => {
                parts.iter().map(Rational::bits).max().unwrap_or(0) + parts.len() as u64
            }
        }
    }

    pub fn field(&self, field: &str) -> Option<Value> {
        if let Self::Time { clock } = self {
            return clock.field(field);
        }
        Some(Value::Rational(match (self, field) {
            (Self::Division { quotient, .. }, "quotient") => quotient.clone(),
            (Self::Division { remainder, .. }, "remainder") => remainder.clone(),
            (Self::Fraction { top, .. }, "top") => top.clone(),
            (Self::Fraction { bottom, .. }, "bottom") => bottom.clone(),
            (Self::Fraction { whole, .. }, "whole") => whole.clone()?,
            _ => return None,
        }))
    }

    pub fn apply(&self, method: &str, args: &[Value]) -> Result<Value> {
        if let Self::Time { clock } = self {
            return clock.apply(method, args);
        }
        let bad = || invalid("That method does not apply to these parts.");
        match self {
            Self::Fraction {
                negative,
                whole,
                top,
                bottom,
            } => {
                let n = whole.clone().unwrap_or_else(Rational::zero) * bottom.clone() + top.clone();
                let before = amount(*negative, whole, top, bottom)?;
                let mut w = None;
                let (t, d) = match (method, args) {
                    ("value", []) => return Ok(Value::Rational(before)),
                    // The same amount in decimal notation, held to the proved check that its digits and places name
                    // it. The number goes back as it is: a problem shows it as a decimal with show_as = "decimal".
                    ("decimal", []) => {
                        let (digits, scale) = decimal_digits(&before)?;
                        crate::certified!(
                            crate::school::numeration::check_decimal_rep(
                                before.is_negative(),
                                digits,
                                scale,
                                &before.to_ratio(),
                            ),
                            "decimal notation failed proved check"
                        );
                        return Ok(Value::Rational(before));
                    }
                    // The fraction in words as Florida writes it, four-thirds, or 4 thirds with "numeral", held to the
                    // proved word-form check.
                    ("words", []) | ("words", [_]) => {
                        let numeral = match args {
                            [] => false,
                            [v] if name(v)? == "numeral" => true,
                            _ => return Err(invalid("Write .words() for four-thirds or .words(\"numeral\") for 4 thirds.")),
                        };
                        let written = match (top.numer().to_u128(), bottom.numer().to_u128()) {
                            (Some(t), Some(b)) if !*negative && whole.as_ref().is_none_or(|w| w.is_zero()) => {
                                fraction_words(t, b, numeral).map(|text| (t, b, text))
                            }
                            _ => None,
                        };
                        let Some((t, b, text)) = written else {
                            return Err(invalid(
                                "Words are written for a fraction with a top from 1 to 20 and a bottom from 2 to 12.",
                            ));
                        };
                        crate::certified!(
                            crate::school::numeration::check_fraction_words(t, b, numeral, text.as_bytes()),
                            "fraction word form failed proved check"
                        );
                        return Ok(Value::Text(text));
                    }
                    // Whether another fraction names the same amount, held to the proved equivalence check.
                    ("equivalent", [v]) => {
                        let other = match v {
                            Value::Written(Self::Fraction { negative, whole, top, bottom }) => {
                                amount(*negative, whole, top, bottom)?
                            }
                            v => rat(v)?,
                        };
                        let same = before == other;
                        crate::certified!(
                            crate::school::order::check_equiv(&before.to_ratio(), &other.to_ratio()) == same,
                            "fraction equivalence failed proved check"
                        );
                        return Ok(Value::Bool(same));
                    }
                    ("over", [v]) => {
                        let d = rat(v)?;
                        let new_top = (n * d.clone()).checked_div(bottom)?;
                        if d <= Rational::zero() || !d.is_integer() || !new_top.is_integer() {
                            return Err(invalid(
                                "The new denominator must give a whole numerator.",
                            ));
                        }
                        (new_top, d)
                    }
                    ("mixed", []) => {
                        let q = integer(n.checked_div(bottom)?.floor())?;
                        let r = n - q.clone() * bottom.clone();
                        w = Some(q);
                        (r, bottom.clone())
                    }
                    ("improper", []) => (n, bottom.clone()),
                    ("simplest", []) => {
                        w = whole.clone();
                        let q = top.checked_div(bottom)?;
                        (integer(q.numer().clone())?, integer(q.denom().clone())?)
                    }
                    _ => return Err(bad()),
                };
                let after = amount(*negative, &w, &t, &d)?;
                // A rewriting is held to a proved check only when it changes how the amount is written; a zero whole
                // counts as none. Writing 7/100 over 100, or 3/4 as a mixed number, checks nothing.
                let wholes = |x: &Option<Rational>| x.clone().filter(|q| !q.is_zero());
                if (wholes(&w), &t, &d) != (wholes(whole), top, bottom) {
                    match (method, wholes(&w), wholes(whole)) {
                        // A new bottom or lowest terms writes the same amount: held to the proved equivalence check.
                        ("over" | "simplest", _, _) => crate::certified!(
                            crate::school::order::check_equiv(&before.to_ratio(), &after.to_ratio()),
                            "equivalent fraction failed proved check"
                        ),
                        // The wholes taken out, or put back, name the same amount: held to the proved mixed-number check.
                        ("mixed", Some(out), _) => held_mixed(*negative, &out, &t, &d, &before)?,
                        ("improper", _, Some(back)) => held_mixed(*negative, &back, top, bottom, &after)?,
                        _ => {}
                    }
                }
                Ok(Value::Written(Self::Fraction {
                    negative: *negative,
                    whole: w,
                    top: t,
                    bottom: d,
                }))
            }
            Self::Ratio { parts } => {
                let total = parts.iter().cloned().fold(Rational::zero(), |a, b| a + b);
                let list =
                    |xs: Vec<Rational>| Value::List(xs.into_iter().map(Value::Rational).collect());
                let new_parts: Vec<Rational> = match (method, args) {
                    ("total", []) => return Ok(Value::Rational(total)),
                    ("list", []) => return Ok(list(parts.clone())),
                    ("times" | "share", [v]) => {
                        let factor = rat(v)?;
                        if method == "share" {
                            let each = factor.checked_div(&total)?;
                            crate::certified!(
                                crate::school::proportion::check_unit_rate(
                                    &factor.to_ratio(),
                                    &total.to_ratio(),
                                    &each.to_ratio(),
                                ),
                                "ratio share unit rate failed proved check"
                            );
                            let shares: Vec<Rational> =
                                parts.iter().map(|p| p.clone() * each.clone()).collect();
                            if parts.iter().all(|p| p == &parts[0]) {
                                crate::certified!(
                                    crate::school::numeration::check_partition(
                                        &factor.to_ratio(),
                                        parts.len() as u128,
                                        &shares[0].to_ratio(),
                                    ),
                                    "equal ratio share failed proved partition check"
                                );
                            }
                            return Ok(list(shares));
                        }
                        if factor <= Rational::zero() {
                            return Err(invalid("Multiply a ratio by a positive number."));
                        }
                        parts.iter().map(|p| p.clone() * factor.clone()).collect()
                    }
                    ("simplest", []) => {
                        let mut lcm = BigInt::one();
                        for p in parts {
                            lcm = lcm.lcm(p.denom());
                            if lcm.bits() > crate::MAX_BITS {
                                return Err(invalid("Ratio is too large."));
                            }
                        }
                        let terms: Vec<_> = parts
                            .iter()
                            .map(|p| p.numer() * (&lcm / p.denom()))
                            .collect();
                        let g = terms.iter().fold(BigInt::from(0), |a, b| a.gcd(b));
                        if g == BigInt::from(0) {
                            return Err(invalid("Ratio has no positive part."));
                        }
                        terms
                            .into_iter()
                            .map(|t| integer(t / &g))
                            .collect::<Result<_>>()?
                    }
                    _ => return Err(bad()),
                };
                if let ([a, b], [c, d]) = (parts.as_slice(), new_parts.as_slice()) {
                    if !b.is_zero() && !d.is_zero() {
                        crate::certified!(
                            crate::school::proportion::check_proportion(
                                &a.to_ratio(),
                                &b.to_ratio(),
                                &c.to_ratio(),
                                &d.to_ratio(),
                            ),
                            "ratio equivalence failed proved proportion check"
                        );
                    }
                }
                Ok(Value::Written(Self::Ratio { parts: new_parts }))
            }
            Self::Amount { parts } => {
                let (family, mut total) = measure(parts)?;
                let mut labels: Vec<_> = parts.iter().map(|(_, s)| s.as_str()).collect();
                match (method, args) {
                    ("total", []) => return Ok(Value::Rational(total)),
                    ("to", [v]) => {
                        let to = scale(name(v)?, family)?;
                        let out = total.checked_div(&to)?;
                        // The total is in the family's smallest unit, so its factor is 1.
                        crate::certified!(
                            crate::school::measure::check_unit_convert(
                                &total.to_ratio(),
                                &Rational::one().to_ratio(),
                                &to.to_ratio(),
                                &out.to_ratio(),
                            ),
                            "amount conversion failed proved check"
                        );
                        return Ok(Value::Rational(out));
                    }
                    ("as", vs) if !vs.is_empty() => {
                        let vs = if let [Value::List(names)] = vs {
                            names.as_slice()
                        } else {
                            vs
                        };
                        labels = vs.iter().map(name).collect::<Result<_>>()?;
                    }
                    ("times", [v]) => total = total * rat(v)?,
                    ("add" | "sub" | "cmp", [Value::Written(Self::Amount { parts: rhs })]) => {
                        let (other, x) = measure(rhs)?;
                        if other != family {
                            return Err(invalid("Use compatible units."));
                        }
                        if method == "cmp" {
                            return Ok(Value::Rational(Rational::from_i64(total.cmp(&x) as i64)));
                        }
                        total = if method == "add" {
                            total + x
                        } else {
                            total - x
                        };
                    }
                    _ => return Err(bad()),
                }
                if labels.is_empty() {
                    return Err(bad());
                }
                let mut rest = total.abs();
                let mut out = Vec::new();
                let mut last = None;
                for (i, label) in labels.iter().enumerate() {
                    let unit = scale(label, family)?;
                    if last.as_ref().is_some_and(|s| &unit >= s) {
                        return Err(invalid("Order the units from largest to smallest."));
                    }
                    let mut n = rest.checked_div(&unit)?;
                    if i + 1 < labels.len() {
                        n = n.floor_checked();
                    }
                    rest = rest - n.clone() * unit.clone();
                    out.push((if total.is_negative() { -n } else { n }, label.to_string()));
                    last = Some(unit);
                }
                Ok(Value::Written(Self::Amount { parts: out }))
            }
            _ => Err(bad()),
        }
    }

    pub fn matches(&self, text: &str) -> bool {
        let s = text.trim().replace(['−', '–'], "-");
        match self {
            Self::Time { clock } => clock.matches(text),
            Self::Fraction {
                negative,
                whole,
                top,
                bottom,
            } => {
                let plain = s
                    .replace("\\tfrac", "\\frac")
                    .replace("\\dfrac", "\\frac")
                    .replace("\\frac{", " ")
                    .replace("}{", "/")
                    .replace('}', "");
                let sign = if *negative { "-" } else { "" };
                let prefix = whole.as_ref().map(|w| format!("{w} ")).unwrap_or_default();
                let expected = if whole.is_some() && top.is_zero() {
                    format!("{sign}{}", prefix.trim())
                } else {
                    format!("{sign}{prefix}{top}/{bottom}")
                };
                plain
                    .trim()
                    .replace("- ", "-")
                    .split_whitespace()
                    .eq(expected.split_whitespace())
            }
            Self::Division {
                quotient,
                remainder,
            } => {
                let s = s
                    .to_lowercase()
                    .replace("remainder", "r")
                    .replace("residuo", "r")
                    .replace("resto", "r")
                    .replace("rem", "r");
                let (a, b) = s.split_once('r').unwrap_or((&s, "0"));
                Rational::parse(a.trim()).as_ref() == Ok(quotient)
                    && Rational::parse(b.trim().trim_start_matches('.').trim()).as_ref()
                        == Ok(remainder)
            }
            Self::Ratio { parts } => {
                let s = s.to_lowercase().replace(" to ", ":").replace(" a ", ":");
                let sep = if parts.len() == 2 && !s.contains(':') {
                    '/'
                } else {
                    ':'
                };
                s.split(sep)
                    .map(|p| Rational::parse(p.trim()).ok())
                    .eq(parts.iter().cloned().map(Some))
            }
            Self::Amount { parts } => {
                let s = s
                    .replace(" and ", " ")
                    .replace(" y ", " ")
                    .replace(',', " ");
                let mut it = s.split_whitespace().peekable();
                for (v, u) in counted(parts) {
                    if it.next().and_then(|s| Rational::parse(s).ok()).as_ref() != Some(v) {
                        return false;
                    }
                    let Some(mut label) = it.next().map(str::to_string) else {
                        return false;
                    };
                    if let Some(next) = it.peek() {
                        let pair = format!("{label} {next}");
                        if unit(&pair).is_ok() {
                            label = pair;
                            it.next();
                        }
                    }
                    if unit(u).ok() != unit(&label).ok() {
                        return false;
                    }
                }
                it.next().is_none()
            }
        }
    }
}

fn counted(parts: &[(Rational, String)]) -> impl Iterator<Item = &(Rational, String)> {
    let zero = parts.iter().all(|(n, _)| n.is_zero());
    parts
        .iter()
        .enumerate()
        .filter(move |(i, (n, _))| !n.is_zero() || (zero && i + 1 == parts.len()))
        .map(|(_, part)| part)
}
impl fmt::Display for Writing {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Time { clock } => write!(f, "{clock}"),
            Self::Fraction {
                negative,
                whole,
                top,
                bottom,
            } => {
                if *negative {
                    write!(f, "-")?
                }
                if let Some(w) = whole {
                    write!(f, "{w}")?;
                    if top.is_zero() {
                        return Ok(());
                    }
                    write!(f, " ")?
                }
                write!(f, "{top}/{bottom}")
            }
            Self::Division {
                quotient,
                remainder,
            } => {
                write!(f, "{quotient}")?;
                if !remainder.is_zero() {
                    write!(f, " R {remainder}")?
                }
                Ok(())
            }
            Self::Ratio { parts } => f.write_str(
                &parts
                    .iter()
                    .map(ToString::to_string)
                    .collect::<Vec<_>>()
                    .join(":"),
            ),
            Self::Amount { parts } => f.write_str(
                &counted(parts)
                    .map(|(v, u)| format!("{v} {u}"))
                    .collect::<Vec<_>>()
                    .join(" "),
            ),
        }
    }
}

fn measure(parts: &[(Rational, String)]) -> Result<(&'static str, Rational)> {
    let family = unit(&parts.first().ok_or_else(|| invalid("Missing amount."))?.1)?.0;
    let mut total = Rational::zero();
    for (count, label) in parts {
        total = total + count.clone() * scale(label, family)?;
    }
    Ok((family, total))
}
fn scale(label: &str, family: &str) -> Result<Rational> {
    let (kind, n) = unit(label)?;
    if family != kind {
        return Err(invalid("Use compatible units."));
    }
    Ok(Rational::from_i64(n))
}
fn unit(label: &str) -> Result<(&'static str, i64)> {
    let key = label
        .trim_end_matches('.')
        .to_lowercase()
        .replace('á', "a")
        .replace('é', "e")
        .replace('í', "i")
        .replace('ó', "o")
        .replace('ú', "u")
        .replace('ñ', "n");
    UNITS
        .iter()
        .find(|(_, _, names)| names.contains(&key.as_str()))
        .map(|(family, n, _)| (*family, *n))
        .ok_or_else(|| invalid("Unknown classroom unit."))
}

// Textbook unit families are separate. The general qty API also converts across systems.
const UNITS: &[(&str, i64, &[&str])] = &[
    (
        "length",
        1,
        &["in", "inch", "inches", "pulgada", "pulgadas", "pulg"],
    ),
    ("length", 12, &["ft", "foot", "feet", "pie", "pies"]),
    ("length", 36, &["yd", "yard", "yards", "yarda", "yardas"]),
    ("length", 63360, &["mi", "mile", "miles", "milla", "millas"]),
    (
        "metric length",
        1,
        &[
            "mm",
            "millimeter",
            "millimeters",
            "millimetre",
            "millimetres",
            "milimetro",
            "milimetros",
        ],
    ),
    (
        "metric length",
        10,
        &[
            "cm",
            "centimeter",
            "centimeters",
            "centimetre",
            "centimetres",
            "centimetro",
            "centimetros",
        ],
    ),
    (
        "metric length",
        1000,
        &["m", "meter", "meters", "metre", "metres", "metro", "metros"],
    ),
    (
        "metric length",
        1000000,
        &[
            "km",
            "kilometer",
            "kilometers",
            "kilometre",
            "kilometres",
            "kilometro",
            "kilometros",
        ],
    ),
    ("weight", 1, &["oz", "ounce", "ounces", "onza", "onzas"]),
    (
        "weight",
        16,
        &["lb", "lbs", "pound", "pounds", "libra", "libras"],
    ),
    (
        "weight",
        32000,
        &["t", "ton", "tons", "tonelada", "toneladas"],
    ),
    (
        "mass",
        1,
        &["mg", "milligram", "milligrams", "miligramo", "miligramos"],
    ),
    ("mass", 1000, &["g", "gram", "grams", "gramo", "gramos"]),
    (
        "mass",
        1000000,
        &["kg", "kilogram", "kilograms", "kilogramo", "kilogramos"],
    ),
    (
        "capacity",
        1,
        &[
            "fl oz",
            "fluid ounce",
            "fluid ounces",
            "onza liquida",
            "onzas liquidas",
        ],
    ),
    ("capacity", 8, &["c", "cup", "cups", "taza", "tazas"]),
    ("capacity", 16, &["pt", "pint", "pints", "pinta", "pintas"]),
    (
        "capacity",
        32,
        &["qt", "quart", "quarts", "cuarto", "cuartos"],
    ),
    (
        "capacity",
        128,
        &["gal", "gallon", "gallons", "galon", "galones"],
    ),
    (
        "metric capacity",
        1,
        &[
            "ml",
            "milliliter",
            "milliliters",
            "millilitre",
            "millilitres",
            "mililitro",
            "mililitros",
        ],
    ),
    (
        "metric capacity",
        1000,
        &["l", "liter", "liters", "litre", "litres", "litro", "litros"],
    ),
    (
        "time",
        1,
        &[
            "s", "sec", "second", "seconds", "segundo", "segundos", "seg",
        ],
    ),
    (
        "time",
        60,
        &["min", "minute", "minutes", "minuto", "minutos"],
    ),
    (
        "time",
        3600,
        &["h", "hr", "hrs", "hour", "hours", "hora", "horas"],
    ),
    ("time", 86400, &["d", "day", "days", "dia", "dias"]),
    (
        "time",
        604800,
        &["wk", "week", "weeks", "semana", "semanas"],
    ),
    ("months", 1, &["mo", "month", "months", "mes", "meses"]),
    ("months", 12, &["yr", "year", "years", "ano", "anos"]),
];

#[cfg(test)]
mod tests {
    use super::*;

    fn frac(top: i64, bottom: i64) -> Writing {
        Writing::new(
            "Fraction",
            &[
                Value::Rational(Rational::from_i64(top)),
                Value::Rational(Rational::from_i64(bottom)),
            ],
        )
        .unwrap()
    }

    #[test]
    fn add_like_preserves_unreduced_denominator_and_certifies_sum() {
        let sum = frac(2, 6).add_like(&frac(1, 6)).unwrap();
        assert_eq!(
            sum,
            Writing::Fraction {
                negative: false,
                whole: None,
                top: Rational::from_i64(3),
                bottom: Rational::from_i64(6),
            }
        );

        let improper = frac(3, 5).add_like(&frac(4, 5)).unwrap();
        assert_eq!(
            improper,
            Writing::Fraction {
                negative: false,
                whole: None,
                top: Rational::from_i64(7),
                bottom: Rational::from_i64(5),
            }
        );

        let zero_lhs = frac(0, 5).add_like(&frac(2, 5)).unwrap();
        assert_eq!(
            zero_lhs,
            Writing::Fraction {
                negative: false,
                whole: None,
                top: Rational::from_i64(2),
                bottom: Rational::from_i64(5),
            }
        );
    }

    #[test]
    fn add_like_refuses_unlike_negative_mixed_and_non_fraction_inputs() {
        assert!(frac(2, 6).add_like(&frac(1, 3)).is_err());
        assert!(frac(-1, 5).add_like(&frac(2, 5)).is_err());
        assert!(frac(2, 5).add_like(&frac(-1, 5)).is_err());

        let mixed = Writing::new(
            "Mixed",
            &[
                Value::Rational(Rational::from_i64(1)),
                Value::Rational(Rational::from_i64(1)),
                Value::Rational(Rational::from_i64(5)),
            ],
        )
        .unwrap();
        assert!(mixed.add_like(&frac(1, 5)).is_err());
        assert!(frac(1, 5).add_like(&mixed).is_err());

        let whole = Writing::Fraction {
            negative: false,
            whole: Some(Rational::from_i64(0)),
            top: Rational::from_i64(2),
            bottom: Rational::from_i64(5),
        };
        assert!(whole.add_like(&frac(1, 5)).is_err());

        let ratio = Writing::new(
            "Ratio",
            &[
                Value::Rational(Rational::from_i64(1)),
                Value::Rational(Rational::from_i64(2)),
            ],
        )
        .unwrap();
        assert!(ratio.add_like(&frac(1, 2)).is_err());
    }
}
