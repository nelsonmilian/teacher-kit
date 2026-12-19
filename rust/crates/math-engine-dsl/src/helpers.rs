//! Small pieces the language's modules share: a refusal in the language's words, a number read from text, a whole
//! number read from a value, a size held to a limit, text in JavaScript's order. Each module says what went wrong in
//! its own words; how it is found out is here, once.
use std::cmp::Ordering;
use std::fmt::Display;

use math_engine_core::{MathError, Rational, Value};
use num_traits::ToPrimitive;

use crate::DslError;

/// A check refused, in the words it is refused in.
pub(crate) fn bad(why: impl Into<String>) -> DslError {
    DslError::Runtime(why.into())
}

/// A value the math cannot take, in the words it is refused in.
pub(crate) fn error(why: impl Into<String>) -> MathError {
    MathError::DomainError(why.into())
}

/// The whole number a value is, where it is one that fits in 64 bits.
pub(crate) fn whole_number(v: &Value) -> Option<i64> {
    v.as_rational().filter(|q| q.is_integer()).and_then(|q| q.numer().to_i64())
}

/// The words a value is, where it is words.
pub(crate) fn text_of(v: &Value) -> Option<&str> {
    match v {
        Value::Text(s) => Some(s),
        _ => None,
    }
}

/// The items of a list, a tuple or a set.
pub(crate) fn items_of(v: &Value) -> Option<&[Value]> {
    match v {
        Value::List(items) | Value::Tuple(items) | Value::Set(items) => Some(items),
        _ => None,
    }
}

/// A number held to a size: one of more than `limit` bits is refused, by `who`.
pub(crate) fn within_bits(r: &Rational, limit: u64, who: impl Display) -> Result<(), MathError> {
    if r.bits() > limit {
        return Err(error(format!("{who}: a number grew too large to work out exactly.")));
    }
    Ok(())
}

/// The most characters a number written as text may have.
const NUMBER_TEXT_LEN: usize = 256;
/// The largest power of ten a number written as text may carry: 1e300.
const NUMBER_TEXT_EXPONENT: u32 = 300;

/// A number written as text, read exactly and strictly: a sign (- or −) or none, then a whole number, a decimal
/// (.5 and 5. too), a fraction of two whole numbers (3/4), or a whole number or decimal with a power of ten (2.5e3).
/// Nothing else is a number here: no money sign, no percent, no word. One of more than `bits` bits is refused.
pub(crate) fn number_in_text(raw: &str, who: impl Display, bits: u64) -> Result<Rational, MathError> {
    let bad = || error(format!("{who}: invalid number \"{raw}\"."));
    let s = raw.trim();
    if s.is_empty() || s.len() > NUMBER_TEXT_LEN {
        return Err(bad());
    }
    let (neg, body) = match s.strip_prefix('-').or_else(|| s.strip_prefix('\u{2212}')) {
        Some(rest) => (true, rest),
        None => (false, s.strip_prefix('+').unwrap_or(s)),
    };
    let digits = |t: &str| t.bytes().all(|b| b.is_ascii_digit());
    let value = if let Some((top, bottom)) = body.split_once('/') {
        if top.is_empty() || bottom.is_empty() || !digits(top) || !digits(bottom) {
            return Err(bad());
        }
        let bottom = Rational::parse(bottom)?;
        if bottom.is_zero() {
            return Err(bad());
        }
        Rational::parse(top)?.checked_div(&bottom)?
    } else {
        let (written, power) = match body.find(['e', 'E']) {
            Some(at) => (&body[..at], Some(&body[at + 1..])),
            None => (body, None),
        };
        let (whole, part) = written.split_once('.').unwrap_or((written, ""));
        if (whole.is_empty() && part.is_empty()) || !digits(whole) || !digits(part) {
            return Err(bad());
        }
        let whole = if whole.is_empty() { "0" } else { whole };
        let mut value = Rational::parse(&if part.is_empty() { whole.to_string() } else { format!("{whole}.{part}") })?;
        if let Some(power) = power {
            let power: i32 = power.parse().map_err(|_| bad())?;
            if power.unsigned_abs() > NUMBER_TEXT_EXPONENT {
                return Err(error(format!("{who}: number exponent out of range \"{raw}\".")));
            }
            value = value * Rational::from_i64(10).pow_i32(power)?;
        }
        value
    };
    let value = if neg { -value } else { value };
    within_bits(&value, bits, &who)?;
    Ok(value)
}

/// A method handed the values it takes: `method` named as the check writes it.
pub(crate) fn takes(method: impl Display, args: &[Value], expected: usize) -> Result<(), MathError> {
    if args.len() != expected {
        return Err(error(format!(
            "{method} expects {expected} argument{}, got {}.",
            if expected == 1 { "" } else { "s" },
            args.len()
        )));
    }
    Ok(())
}

/// Text in JavaScript's order, by its UTF-16 code units, as the page that shows it sorts.
pub(crate) fn cmp_utf16(a: &str, b: &str) -> Ordering {
    a.encode_utf16().cmp(b.encode_utf16())
}

/// Whether an expression has the letter in it.
pub(crate) fn has_var(v: &Value, var: char) -> Result<bool, DslError> {
    Ok(crate::formulas::variables(v)?.contains(&var))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn read(raw: &str) -> Result<String, MathError> {
        number_in_text(raw, "test", 4096).map(|r| r.to_string())
    }

    #[test]
    fn reads_each_way_a_number_is_written_and_nothing_else() {
        for (raw, value) in [("7", "7"), (" -12 ", "-12"), ("−3", "-3"), ("+4", "4"), ("2.5", "5/2"), (".5", "1/2"),
            ("-.5", "-1/2"), ("5.", "5"), ("3/4", "3/4"), ("-6/8", "-3/4"), ("2.5e3", "2500"), ("1E-2", "1/100")] {
            assert_eq!(read(raw).unwrap(), value, "{raw}");
        }
        for raw in ["", " ", "-", ".", "1/0", "1/", "/2", "1.5/2", "$5", "50%", "1,000", "abc", "1e", "1e400", "1 2"] {
            assert!(read(raw).is_err(), "{raw} is not a number here");
        }
        assert!(number_in_text("1e100", "test", 64).is_err(), "past the size it is held to");
    }

    #[test]
    fn a_whole_number_fits_or_is_none() {
        assert_eq!(whole_number(&Value::Rational(Rational::from_i64(-9))), Some(-9));
        assert_eq!(whole_number(&Value::Rational(Rational::parse("1/2").unwrap())), None);
        assert_eq!(whole_number(&Value::Text("9".into())), None);
        assert_eq!(cmp_utf16("Z", "a"), Ordering::Less);
        assert!(takes("x.f", &[], 1).unwrap_err().to_string().contains("x.f expects 1 argument, got 0."));
    }
}
