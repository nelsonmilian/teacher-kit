use std::fmt;
use std::ops::{Add, Div, Mul, Neg, Sub};

use num_bigint::{BigInt, Sign};
use num_integer::Integer;
use num_rational::BigRational;
use num_traits::{One, Signed, ToPrimitive, Zero};
use serde::{Deserialize, Serialize};

use crate::MathError;

/// The largest number, in bits of its numerator or denominator, any step of a check may make: about 10,000 digits,
/// far past anything school math writes, and small enough that no step can run for long or exhaust memory.
pub const MAX_BITS: u64 = 33_220;
pub const MAX_DIGITS: u64 = 10_000;

/// Exact arbitrary-precision rational number. Never loses precision to IEEE 754 floats.
#[derive(Clone, PartialEq, Eq, PartialOrd, Ord, Hash, Debug)]
pub struct Rational(BigRational);

impl Rational {
    pub fn new(numer: BigInt, denom: BigInt) -> Result<Self, MathError> {
        if denom.is_zero() {
            return Err(MathError::DivisionByZero);
        }
        if denom.is_one() {
            return Ok(Self(BigRational::from_integer(numer)));
        }
        Ok(Self(BigRational::new(numer, denom)))
    }

    /// Both whole numbers: their sum, difference and product are whole too and need no reducing. num-bigint reduces
    /// with a binary gcd that takes one pass a bit even against 1, so a product of a thousand factors would take
    /// seconds the long way.
    fn both_integers(&self, rhs: &Self) -> bool {
        self.0.denom().is_one() && rhs.0.denom().is_one()
    }

    pub fn from_i64(n: i64) -> Self {
        Self(BigRational::from_integer(BigInt::from(n)))
    }

    pub fn from_ratio(n: i64, d: i64) -> Result<Self, MathError> {
        Self::new(BigInt::from(n), BigInt::from(d))
    }

    pub fn zero() -> Self {
        Self(BigRational::zero())
    }

    pub fn one() -> Self {
        Self(BigRational::one())
    }

    pub fn is_zero(&self) -> bool {
        self.0.is_zero()
    }

    pub fn is_one(&self) -> bool {
        self.0.is_one()
    }

    pub fn is_negative(&self) -> bool {
        self.0.is_negative()
    }

    pub fn is_integer(&self) -> bool {
        self.0.is_integer()
    }

    pub fn numer(&self) -> &BigInt {
        self.0.numer()
    }

    pub fn denom(&self) -> &BigInt {
        self.0.denom()
    }

    pub fn abs(&self) -> Self {
        Self(self.0.abs())
    }

    pub fn floor(&self) -> BigInt {
        self.0.floor().to_integer()
    }

    pub fn ceil(&self) -> BigInt {
        self.0.ceil().to_integer()
    }

    pub fn to_f64_approx(&self) -> Option<f64> {
        let (n, d) = (self.numer(), self.denom());
        // Scale down huge bigints before f64 conversion so ratio stays finite when possible.
        let n_bits = n.bits();
        let d_bits = d.bits();
        let max_bits = n_bits.max(d_bits);
        if max_bits > 900 {
            let shift = (max_bits - 900) as usize;
            let ns = (n >> shift).to_f64()?;
            let ds = (d >> shift).to_f64()?;
            Some(ns / ds)
        } else {
            Some(n.to_f64()? / d.to_f64()?)
        }
    }

    pub fn checked_div(&self, rhs: &Self) -> Result<Self, MathError> {
        if rhs.is_zero() {
            return Err(MathError::DivisionByZero);
        }
        Ok(Self(&self.0 / &rhs.0))
    }

    /// Exact integer exponentiation (negative exponents invert nonzero rationals).
    pub fn pow_i32(&self, exp: i32) -> Result<Self, MathError> {
        if exp == 0 {
            return Ok(Self::one());
        }
        if exp < 0 && self.is_zero() {
            return Err(MathError::DivisionByZero);
        }
        // A base of b bits raised to e has at least (b - 1) * e + 1 bits: refused only when even that is too many,
        // so 3^20000, with 9,543 digits, is worked out. 0, 1 and -1 stay that size whatever the power.
        if self.bits().saturating_sub(1).saturating_mul(u64::from(exp.unsigned_abs())) >= MAX_BITS {
            return Err(MathError::Overflow(format!(
                "the power would have more than {MAX_DIGITS} digits"
            )));
        }
        Ok(Self(self.0.pow(exp)))
    }

    /// Round half away from zero to `places` decimal digits (exact Rational result).
    pub fn round_places(&self, places: u32) -> Result<Self, MathError> {
        if places > 30 {
            return Err(MathError::Overflow("round places exceeds 30".into()));
        }
        let scale = BigInt::from(10u8).pow(places);
        let scaled = &self.0 * BigRational::from_integer(scale.clone());
        let half = BigRational::new(BigInt::from(1), BigInt::from(2));
        let rounded_int = if scaled.is_negative() {
            (scaled - half).ceil().to_integer()
        } else {
            (scaled + half).floor().to_integer()
        };
        Self::new(rounded_int, scale)
    }

    /// Read a number the way a person writes it, by the rules of the kit's page engine (`readNumber` in
    /// web/core.js): 3/4, 1 2/5, 7½, 0.75 or .75, 34,206 with its commas or 13 000 with spaces, −4 with a true minus
    /// sign, $13.21, 47¢, 2.50 €, 40%, 72°, 1.6 × 10^8, and 0.\overline{27} or 0.(27). Commas only group thousands:
    /// 1,5 is not a number here, so a language that writes a decimal comma is read with `from_local` first.
    pub fn parse(raw: &str) -> Result<Self, MathError> {
        let bad = || MathError::ParseError(format!("invalid number: {raw:?}"));
        let mut s: &str = raw.trim();
        if s.is_empty() {
            return Err(MathError::ParseError(format!("empty number: {raw:?}")));
        }
        let mut neg = false;
        if let Some(rest) = s.strip_prefix('-').or_else(|| s.strip_prefix('−')) {
            neg = true;
            s = rest;
        } else if let Some(rest) = s.strip_prefix('+') {
            s = rest;
        }
        // A sign of money before the number, and one or a percent or a degree after it.
        let mut money_before = false;
        if let Some((sign_len, gap)) = currency_prefix(s) {
            money_before = true;
            s = &s[sign_len..];
            if gap {
                s = s.trim_start();
            }
        }
        let mut percent = false;
        let mut marked_after = false;
        let mut degree = false;
        if let Some(rest) = s.strip_suffix("\\%").or_else(|| s.strip_suffix('%')) {
            percent = true;
            marked_after = true;
            s = rest.trim_end();
        } else if let Some(rest) = strip_degree(s) {
            degree = true;
            s = rest;
        } else if let Some(len) = currency_suffix(s) {
            marked_after = true;
            s = s[..s.len() - len].trim_end();
        }
        if money_before && (marked_after || degree) {
            return Err(bad());
        }
        let money = money_before || (marked_after && !percent);
        let marked = money || percent;
        let body = expand_vulgar(s);
        let body = ungroup_spaced(&body);
        let body = body.as_str();
        if body.is_empty() {
            return Err(bad());
        }
        let mut value = if let (false, Some((whole, top, bottom))) = (money, split_mixed(body)) {
            let whole = parse_uint(whole, raw)?;
            let frac = Rational::new(parse_uint(top, raw)?, parse_uint(bottom, raw)?)?;
            Self(BigRational::from_integer(whole) + frac.0)
        } else if let (false, Some((top, bottom))) = (money, body.split_once('/')) {
            Rational::new(parse_uint(top, raw)?, parse_uint(bottom, raw)?)?
        } else if let (false, false, Some(v)) = (marked, degree, parse_scientific(body)) {
            v?
        } else if let (false, false, Some(v)) = (marked, degree, parse_repeating(body)) {
            v?
        } else {
            parse_grouped_decimal(body).ok_or_else(bad)?
        };
        if neg {
            value = -value;
        }
        if percent {
            value = value.checked_div(&Self::from_i64(100))?;
        }
        Ok(value)
    }

    /// A number written in exponent form, as a JSON or TOML number may be: 1e-7, 2.5E+21.
    pub fn parse_exponent_form(raw: &str) -> Result<Self, MathError> {
        let s = raw.trim();
        let Some(at) = s.find(['e', 'E']) else {
            return Self::parse(s);
        };
        let mantissa = Self::parse(&s[..at])?;
        let power: i32 = s[at + 1..]
            .trim_start_matches('+')
            .parse()
            .map_err(|_| MathError::ParseError(format!("invalid number: {raw:?}")))?;
        if power.unsigned_abs() > 400 {
            return Err(MathError::Overflow(format!("{raw} is too large or too small")));
        }
        Ok(mantissa * Self::from_i64(10).pow_i32(power)?)
    }

    /// The bits of the larger of the numerator and the denominator: how big this number is to work with.
    pub fn bits(&self) -> u64 {
        self.numer().bits().max(self.denom().bits())
    }

    /// True iff this rational has a finite base-10 decimal expansion (denominator is 2^a * 5^b).
    pub fn is_terminating_decimal(&self) -> bool {
        let mut d = self.denom().clone();
        let two = BigInt::from(2u8);
        let five = BigInt::from(5u8);
        while (&d % &two).is_zero() {
            d /= &two;
        }
        while (&d % &five).is_zero() {
            d /= &five;
        }
        d.is_one()
    }

    /// Exact decimal string (refuses non-terminating decimals like 1/3).
    pub fn format_decimal(&self) -> Result<String, MathError> {
        if !self.is_terminating_decimal() {
            return Err(MathError::NonTerminatingDecimal(self.format_fraction()));
        }
        if self.is_integer() {
            return Ok(self.numer().to_string());
        }
        let neg = self.is_negative();
        let abs = self.abs();
        let mut d = abs.denom().clone();
        let two = BigInt::from(2u8);
        let five = BigInt::from(5u8);
        let (mut twos, mut fives) = (0u32, 0u32);
        while (&d % &two).is_zero() {
            d /= &two;
            twos += 1;
        }
        while (&d % &five).is_zero() {
            d /= &five;
            fives += 1;
        }
        let places = twos.max(fives);
        let scale = BigInt::from(10u8).pow(places);
        let scaled = (abs.numer() * &scale) / abs.denom();
        let (whole, rem) = scaled.div_rem(&scale);
        let mut frac = format!("{:0width$}", rem, width = places as usize);
        while frac.ends_with('0') {
            frac.pop();
        }
        let sign = if neg { "-" } else { "" };
        if frac.is_empty() {
            Ok(format!("{sign}{whole}"))
        } else {
            Ok(format!("{sign}{whole}.{frac}"))
        }
    }

    /// 160000000 as 1.6 × 10^8: a mantissa from 1 to under 10 that ends as a decimal, and its power of ten.
    pub fn scientific_parts(&self) -> Result<(Rational, i64), MathError> {
        if self.is_zero() {
            return Ok((Self::zero(), 0));
        }
        let abs = self.abs();
        let ten = Self::from_i64(10);
        let mut power: i64 = (abs.numer().to_string().len() as i64) - (abs.denom().to_string().len() as i64);
        let mut mantissa = abs.checked_div(&ten.pow_i32(power as i32)?)?;
        while mantissa >= ten {
            mantissa = mantissa.checked_div(&ten)?;
            power += 1;
        }
        while mantissa < Self::one() {
            mantissa = mantissa * ten.clone();
            power -= 1;
        }
        if !mantissa.is_terminating_decimal() {
            return Err(MathError::FormatError(format!(
                "{} has no exact decimal form, so it cannot be shown as scientific",
                self.format_fraction()
            )));
        }
        Ok((if self.is_negative() { -mantissa } else { mantissa }, power))
    }

    pub fn format_scientific(&self, latex: bool) -> Result<String, MathError> {
        let (mantissa, power) = self.scientific_parts()?;
        let m = mantissa.format_decimal()?;
        Ok(if latex {
            format!("{m} \\times 10^{{{power}}}")
        } else {
            format!("{m} × 10^{power}")
        })
    }

    /// The digits of this number's decimal: its sign, its whole part, the digits that come once after the point,
    /// and the digits that repeat for ever (empty where the decimal ends).
    pub fn decimal_digits(&self) -> Result<(bool, String, String, String), MathError> {
        let neg = self.is_negative();
        let abs = self.abs();
        let (whole, mut rem) = abs.numer().div_rem(abs.denom());
        let d = abs.denom().clone();
        let mut seen: std::collections::HashMap<BigInt, usize> = std::collections::HashMap::new();
        let mut digits = String::new();
        while !rem.is_zero() {
            if let Some(start) = seen.get(&rem) {
                let once = digits[..*start].to_string();
                let again = digits[*start..].to_string();
                return Ok((neg, whole.to_string(), once, again));
            }
            if digits.len() >= 2_000 {
                return Err(MathError::FormatError(format!(
                    "{} repeats only after more than 2,000 digits",
                    self.format_fraction()
                )));
            }
            seen.insert(rem.clone(), digits.len());
            rem *= 10;
            let (q, r) = rem.div_rem(&d);
            digits.push_str(&q.to_string());
            rem = r;
        }
        Ok((neg, whole.to_string(), digits, String::new()))
    }

    /// 1/3 as 0.3̅ (a bar over each digit that repeats), or in LaTeX 0.\overline{3}. A decimal that ends is written
    /// as it is.
    pub fn format_repeating(&self, latex: bool) -> Result<String, MathError> {
        let (neg, whole, once, again) = self.decimal_digits()?;
        if again.is_empty() {
            return self.format_decimal();
        }
        let sign = if neg { "-" } else { "" };
        Ok(if latex {
            format!("{sign}{whole}.{once}\\overline{{{again}}}")
        } else {
            let barred: String = again.chars().flat_map(|c| [c, '\u{305}']).collect();
            format!("{sign}{whole}.{once}{barred}")
        })
    }

    pub fn format_fraction(&self) -> String {
        if self.is_integer() {
            self.numer().to_string()
        } else {
            format!("{}/{}", self.numer(), self.denom())
        }
    }

    pub fn format_mixed(&self) -> String {
        if self.is_integer() {
            return self.numer().to_string();
        }
        let neg = self.is_negative();
        let abs = self.abs();
        let (whole, rem) = abs.numer().div_rem(abs.denom());
        let sign = if neg { "-" } else { "" };
        if whole.is_zero() {
            format!("{sign}{rem}/{}", abs.denom())
        } else {
            format!("{sign}{whole} {rem}/{}", abs.denom())
        }
    }

    pub fn format_latex(&self, mixed: bool) -> String {
        if self.is_integer() {
            return self.numer().to_string();
        }
        let neg = self.is_negative();
        let abs = self.abs();
        let sign = if neg { "-" } else { "" };
        if mixed {
            let (whole, rem) = abs.numer().div_rem(abs.denom());
            if !whole.is_zero() {
                return format!("{sign}{whole}\\frac{{{rem}}}{{{}}}", abs.denom());
            }
        }
        format!("{sign}\\frac{{{}}}{{{}}}", abs.numer(), abs.denom())
    }

    pub fn format_percent(&self) -> Result<String, MathError> {
        let pct = self.clone() * Self::from_i64(100);
        // A percent that does not end as a decimal is written with a fraction: 33 1/3%.
        let body = if pct.is_terminating_decimal() {
            pct.format_decimal()?
        } else {
            pct.format_mixed()
        };
        Ok(format!("{body}%"))
    }

    pub fn format_money(&self) -> Result<String, MathError> {
        let rounded = self.round_places(2)?;
        if rounded != *self {
            return Err(MathError::FormatError(format!(
                "{} is not an exact cent amount",
                self.format_fraction()
            )));
        }
        let neg = self.is_negative();
        let abs = self.abs();
        let cents = (abs.numer() * BigInt::from(100u8)) / abs.denom();
        let (dollars, rem) = cents.div_rem(&BigInt::from(100u8));
        let sign = if neg { "-" } else { "" };
        Ok(format!("{sign}${dollars}.{rem:02}"))
    }

    /// Greatest common divisor of two integer rationals (always non-negative).
    pub fn gcd_int(&self, other: &Self) -> Result<Self, MathError> {
        if !self.is_integer() || !other.is_integer() {
            return Err(MathError::TypeError("gcd requires integers".into()));
        }
        Ok(Self(BigRational::from_integer(
            self.numer().gcd(other.numer()),
        )))
    }

    /// Least common multiple of two integer rationals (always non-negative).
    pub fn lcm_int(&self, other: &Self) -> Result<Self, MathError> {
        if !self.is_integer() || !other.is_integer() {
            return Err(MathError::TypeError("lcm requires integers".into()));
        }
        Ok(Self(BigRational::from_integer(
            self.numer().lcm(other.numer()),
        )))
    }

    /// Euclidean modulo of two integer rationals (`a mod b`, always in `[0, |b|)`).
    pub fn mod_int(&self, other: &Self) -> Result<Self, MathError> {
        if !self.is_integer() || !other.is_integer() {
            return Err(MathError::TypeError("mod requires integers".into()));
        }
        if other.is_zero() {
            return Err(MathError::DivisionByZero);
        }
        Ok(Self(BigRational::from_integer(
            self.numer().mod_floor(other.numer()),
        )))
    }

    /// Exact square root if both numerator and denominator are perfect squares.
    pub fn exact_sqrt(&self) -> Option<Self> {
        if self.is_negative() {
            return None;
        }
        let n_root = self.numer().sqrt();
        let d_root = self.denom().sqrt();
        if &n_root * &n_root == *self.numer() && &d_root * &d_root == *self.denom() {
            Self::new(n_root, d_root).ok()
        } else {
            None
        }
    }

    pub fn sign(&self) -> Sign {
        self.numer().sign()
    }
}

/// `whole top/bottom`, digits only, one space.
fn split_mixed(s: &str) -> Option<(&str, &str, &str)> {
    let (whole, frac) = s.split_once(' ')?;
    let (top, bottom) = frac.split_once('/')?;
    [whole, top, bottom]
        .iter()
        .all(|p| !p.is_empty() && p.bytes().all(|b| b.is_ascii_digit()))
        .then_some((whole, top, bottom))
}

fn parse_uint(s: &str, raw: &str) -> Result<BigInt, MathError> {
    if s.is_empty() || !s.bytes().all(|b| b.is_ascii_digit()) {
        return Err(MathError::ParseError(format!("invalid number: {raw:?}")));
    }
    s.parse::<BigInt>()
        .map_err(|_| MathError::ParseError(format!("invalid integer: {raw:?}")))
}

const HALVES: [(char, &str); 18] = [
    ('½', "1/2"), ('⅓', "1/3"), ('⅔', "2/3"), ('¼', "1/4"), ('¾', "3/4"), ('⅕', "1/5"),
    ('⅖', "2/5"), ('⅗', "3/5"), ('⅘', "4/5"), ('⅙', "1/6"), ('⅚', "5/6"), ('⅐', "1/7"),
    ('⅛', "1/8"), ('⅜', "3/8"), ('⅝', "5/8"), ('⅞', "7/8"), ('⅑', "1/9"), ('⅒', "1/10"),
];

/// 7½ is 7 1/2.
fn expand_vulgar(s: &str) -> String {
    let Some(last) = s.chars().last() else {
        return String::new();
    };
    let Some((_, frac)) = HALVES.iter().find(|(c, _)| *c == last) else {
        return s.to_string();
    };
    let whole = s[..s.len() - last.len_utf8()].trim_end();
    if whole.is_empty() {
        frac.to_string()
    } else if whole.bytes().all(|b| b.is_ascii_digit()) {
        format!("{whole} {frac}")
    } else {
        s.to_string()
    }
}

const SPACES: [char; 4] = [' ', '\u{a0}', '\u{2009}', '\u{202f}'];

/// 13 000 with a space, or a no-break or thin space, where English puts a comma is 13000.
fn ungroup_spaced(s: &str) -> String {
    let (int, frac) = match s.split_once('.') {
        Some((a, b)) => (a, Some(b)),
        None => (s, None),
    };
    let groups: Vec<&str> = int.split(SPACES).collect();
    let spaced = groups.len() > 1
        && (1..=3).contains(&groups[0].len())
        && groups[1..].iter().all(|g| g.len() == 3)
        && groups.iter().all(|g| g.bytes().all(|b| b.is_ascii_digit()))
        && frac.is_none_or(|f| !f.is_empty() && f.bytes().all(|b| b.is_ascii_digit()));
    if !spaced {
        return s.to_string();
    }
    let joined: String = groups.concat();
    match frac {
        Some(f) => format!("{joined}.{f}"),
        None => joined,
    }
}

/// 1234, 1,234 or 1,234.5 with every comma before a group of three, .75, 0.75.
fn parse_grouped_decimal(s: &str) -> Option<Rational> {
    let (int, frac) = match s.split_once('.') {
        Some((a, b)) => (a, b),
        None => (s, ""),
    };
    if int.is_empty() && frac.is_empty() {
        return None;
    }
    if s.contains('.') && frac.is_empty() {
        return None;
    }
    if !frac.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let digits: String = if int.contains(',') {
        let groups: Vec<&str> = int.split(',').collect();
        let ok = (1..=3).contains(&groups[0].len())
            && groups[1..].iter().all(|g| g.len() == 3)
            && groups.iter().all(|g| g.bytes().all(|b| b.is_ascii_digit()));
        if !ok {
            return None;
        }
        groups.concat()
    } else {
        if !int.bytes().all(|b| b.is_ascii_digit()) {
            return None;
        }
        int.to_string()
    };
    let combined = format!("{}{frac}", if digits.is_empty() { "0" } else { &digits });
    let numer: BigInt = combined.parse().ok()?;
    let denom = BigInt::from(10u8).pow(frac.len() as u32);
    Rational::new(numer, denom).ok()
}

/// 1.6 × 10^8, with the sign written ×, x, X, *, · or in LaTeX, and the power bare or in braces.
fn parse_scientific(s: &str) -> Option<Result<Rational, MathError>> {
    let (before, _) = s.split_once('^')?;
    let at = before.trim_end().strip_suffix("10")?.len();
    let (front, back) = (s[..at].trim_end(), s[at + 2..].trim_start());
    let front = ["×", "x", "X", "*", "·", "\\times", "\\cdot"]
        .iter()
        .find_map(|sign| front.strip_suffix(sign))?
        .trim_end();
    let back = back.strip_prefix('^')?.trim();
    let back = match back.strip_prefix('{') {
        Some(inner) => inner.strip_suffix('}')?.trim(),
        None => back,
    };
    let power_text = back.replace('−', "-");
    let digits = power_text.trim_start_matches(['-', '+']);
    if digits.is_empty() || digits.len() > 4 || !digits.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let mantissa = parse_grouped_decimal(front).filter(|_| !front.contains(','))?;
    let power: i32 = power_text.trim_start_matches('+').parse().ok()?;
    Some(Rational::from_i64(10).pow_i32(power).map(|p| mantissa * p))
}

/// 0.\overline{27}, 0.1\bar{6}, 0.(27), and the digits with a bar set over each (U+0305).
fn parse_repeating(s: &str) -> Option<Result<Rational, MathError>> {
    let (whole, rest) = s.split_once('.')?;
    if !whole.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let once_len = rest.bytes().take_while(u8::is_ascii_digit).count();
    let once = &rest[..once_len];
    let tail = &rest[once_len..];
    let again: String = if let Some(inner) = tail
        .strip_prefix("\\overline")
        .or_else(|| tail.strip_prefix("\\bar"))
    {
        let inner = inner.trim_start().strip_prefix('{')?.strip_suffix('}')?;
        inner.to_string()
    } else if let Some(inner) = tail.strip_prefix('(') {
        inner.strip_suffix(')')?.to_string()
    } else {
        // Digits with a combining overline after each one; the plain digits before them are `once`, unless a
        // barred digit follows directly, in which case the last plain digit belongs to the bar.
        let full: Vec<char> = rest.chars().collect();
        let first_bar = full.iter().position(|c| *c == '\u{305}')?;
        if first_bar == 0 {
            return None;
        }
        let plain: String = full[..first_bar - 1].iter().collect();
        let barred: Vec<char> = full[first_bar - 1..].to_vec();
        if barred.len() % 2 != 0 || !plain.bytes().all(|b| b.is_ascii_digit()) {
            return None;
        }
        let mut out = String::new();
        for pair in barred.chunks(2) {
            if !pair[0].is_ascii_digit() || pair[1] != '\u{305}' {
                return None;
            }
            out.push(pair[0]);
        }
        return Some(repeating_value(whole, &plain, &out));
    };
    if again.is_empty() || !again.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    Some(repeating_value(whole, once, &again))
}

fn repeating_value(whole: &str, once: &str, again: &str) -> Result<Rational, MathError> {
    let ten = BigInt::from(10u8);
    let w: BigInt = if whole.is_empty() { BigInt::zero() } else { whole.parse().map_err(|_| MathError::ParseError(whole.into()))? };
    let o: BigInt = if once.is_empty() { BigInt::zero() } else { once.parse().map_err(|_| MathError::ParseError(once.into()))? };
    let a: BigInt = again.parse().map_err(|_| MathError::ParseError(again.into()))?;
    let once_scale = ten.pow(once.len() as u32);
    let again_scale = ten.pow(again.len() as u32) - BigInt::one();
    let value = BigRational::from_integer(w)
        + BigRational::new(o, once_scale.clone())
        + BigRational::new(a, again_scale * once_scale);
    Ok(Rational(value))
}

/// The length in bytes of a sign of money that begins `s` ($, €, £, ¥, ₹, ¢, or up to three capitals before a
/// dollar sign, as R$ and MX$), and whether a space follows it.
/// The unit explicitly written on an amount. A bare amount may inherit its problem's unit.
pub fn written_unit(raw: &str) -> Option<&str> {
    let text = raw.trim().trim_start_matches(['-', '−', '+']);
    if let Some((n, _)) = currency_prefix(text) {
        return Some(&text[..n]);
    }
    if let Some(n) = currency_suffix(text) {
        return Some(&text[text.len() - n..]);
    }
    strip_degree(text).map(|_| "°")
}

fn currency_prefix(s: &str) -> Option<(usize, bool)> {
    let caps = s.bytes().take_while(u8::is_ascii_uppercase).count();
    let len = if caps <= 3 && s[caps..].starts_with('$') {
        caps + 1
    } else {
        let c = s.chars().next()?;
        if !is_currency(c) {
            return None;
        }
        c.len_utf8()
    };
    let gap = s[len..].starts_with(' ');
    Some((len, gap))
}

fn currency_suffix(s: &str) -> Option<usize> {
    let c = s.chars().last()?;
    if !is_currency(c) {
        return None;
    }
    let before = &s[..s.len() - c.len_utf8()];
    let caps = before.bytes().rev().take_while(u8::is_ascii_uppercase).count();
    Some(c.len_utf8() + if c == '$' && caps <= 3 { caps } else { 0 })
}

fn is_currency(c: char) -> bool {
    matches!(c, '$' | '¢' | '£' | '¤' | '¥' | '֏' | '؋' | '৳' | '฿' | '₡' | '₦' | '₩' | '₪' | '₫' | '€' | '₭'
        | '₮' | '₱' | '₲' | '₴' | '₵' | '₸' | '₹' | '₺' | '₼' | '₽' | '₾' | '₿')
}

/// 72°, 72^\circ, 72^{\circ}.
fn strip_degree(s: &str) -> Option<&str> {
    if let Some(rest) = s.strip_suffix('°') {
        return Some(rest.trim_end());
    }
    let rest = s.strip_suffix("\\circ")?.trim_end();
    let rest = match rest.strip_suffix('{') {
        Some(r) => r.trim_end(),
        None => rest,
    };
    let rest = rest.strip_suffix('^')?.trim_end();
    Some(rest)
}

/// How one language writes its numbers: the mark before its decimals, the mark between its thousands, and the
/// digits it uses in place of 0 to 9.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct NumberMarks {
    pub decimal: String,
    pub thousands: String,
    pub digits: Option<Vec<String>>,
}

impl NumberMarks {
    pub fn is_plain(&self) -> bool {
        (self.decimal.is_empty() || self.decimal == ".")
            && (self.thousands.is_empty() || self.thousands == ",")
            && self.digits.is_none()
    }
}

/// Numbers written a language's way, made the kit's way, wherever they stand in the text (`fromLocal` in
/// web/core.js): 2,5 is 2.5 and 12.500 is 12,500. Only a mark with a digit on each side of it is a mark of a number,
/// and a thousands mark only where exactly three digits follow it.
pub fn from_local(text: &str, marks: &NumberMarks) -> String {
    let mut out = text.to_string();
    if let Some(digits) = &marks.digits {
        for (value, digit) in digits.iter().enumerate() {
            if !digit.is_empty() {
                out = out.replace(digit.as_str(), &value.to_string());
            }
        }
    }
    let decimal = if marks.decimal.is_empty() { "." } else { marks.decimal.as_str() };
    let thousands = marks.thousands.as_str();
    const GROUP: char = '\u{1}';
    const POINT: char = '\u{2}';
    if !(thousands.is_empty() || thousands == ",") {
        let spaces = thousands.trim().is_empty();
        out = replace_between_digits(&out, |rest| {
            let len = if spaces {
                rest.chars().next().filter(|c| SPACES.contains(c)).map(char::len_utf8)?
            } else {
                rest.starts_with(thousands).then_some(thousands.len())?
            };
            let after = &rest[len..];
            let run = after.bytes().take_while(u8::is_ascii_digit).count();
            (run == 3).then_some((len, GROUP))
        });
    }
    if decimal != "." {
        out = replace_between_digits(&out, |rest| {
            let after = rest.strip_prefix(decimal)?;
            after
                .bytes()
                .next()
                .filter(u8::is_ascii_digit)
                .map(|_| (decimal.len(), POINT))
        });
    }
    out.replace(GROUP, ",").replace(POINT, ".")
}

/// Replace a mark that stands right after a digit, as `at` finds it at the start of the rest of the text.
fn replace_between_digits(text: &str, at: impl Fn(&str) -> Option<(usize, char)>) -> String {
    let mut out = String::with_capacity(text.len());
    let mut i = 0;
    let bytes = text.as_bytes();
    while i < text.len() {
        if i > 0 && bytes[i - 1].is_ascii_digit() {
            if let Some((len, with)) = at(&text[i..]) {
                out.push(with);
                i += len;
                continue;
            }
        }
        let c = text[i..].chars().next().unwrap();
        out.push(c);
        i += c.len_utf8();
    }
    out
}

impl fmt::Display for Rational {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.format_fraction())
    }
}

impl Neg for Rational {
    type Output = Self;
    fn neg(self) -> Self {
        Self(-self.0)
    }
}
impl Add for Rational {
    type Output = Self;
    fn add(self, rhs: Self) -> Self {
        if self.both_integers(&rhs) {
            return Self(BigRational::from_integer(self.0.to_integer() + rhs.0.to_integer()));
        }
        Self(self.0 + rhs.0)
    }
}
impl Sub for Rational {
    type Output = Self;
    fn sub(self, rhs: Self) -> Self {
        if self.both_integers(&rhs) {
            return Self(BigRational::from_integer(self.0.to_integer() - rhs.0.to_integer()));
        }
        Self(self.0 - rhs.0)
    }
}
impl Mul for Rational {
    type Output = Self;
    fn mul(self, rhs: Self) -> Self {
        if self.both_integers(&rhs) {
            return Self(BigRational::from_integer(self.0.to_integer() * rhs.0.to_integer()));
        }
        Self(self.0 * rhs.0)
    }
}
impl Div for Rational {
    type Output = Result<Self, MathError>;
    fn div(self, rhs: Self) -> Self::Output {
        self.checked_div(&rhs)
    }
}

impl Serialize for Rational {
    fn serialize<S: serde::Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.serialize_str(&self.format_fraction())
    }
}

impl<'de> Deserialize<'de> for Rational {
    fn deserialize<D: serde::Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let s = String::deserialize(deserializer)?;
        Rational::parse(&s).map_err(serde::de::Error::custom)
    }
}
