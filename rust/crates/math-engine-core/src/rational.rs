use core::cmp::Ordering;
use std::fmt;
use std::ops::{Add, Div, Mul, Neg, Sub};

use num_bigint::{BigInt, Sign};
use num_integer::Integer;
use num_rational::BigRational;
use num_traits::{One, Signed, ToPrimitive, Zero};
use serde::{Deserialize, Serialize};

use crate::MathError;
pub use crate::school::order::CmpOp;
pub use crate::school::subst::{ArithOp, RelOp, SubstExpr};

/// The largest number, in bits of its numerator or denominator, any step of a check may make: about 10,000 digits,
/// far past anything school math writes, and small enough that no step can run for long or exhaust memory.
pub const MAX_BITS: u64 = 33_220;
pub const MAX_DIGITS: u64 = 10_000;

/// Exact arbitrary-precision rational number. Never loses precision to IEEE 754 floats.
#[derive(Clone, PartialEq, Eq, Hash, Debug)]
pub struct Rational(BigRational);

impl Ord for Rational {
    fn cmp(&self, other: &Self) -> Ordering {
        self.checked_cmp(other)
    }
}

impl PartialOrd for Rational {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.checked_cmp(other))
    }
}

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

    pub(crate) fn from_u128(n: u128) -> Self {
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
        let out = Self(self.0.abs());
        crate::certified!(
            crate::school::order::check_abs(&self.to_ratio(), &out.to_ratio()),
            "rational absolute value failed proved check"
        );
        out
    }

    pub fn checked_cmp(&self, other: &Self) -> Ordering {
        let ord = self.0.cmp(&other.0);
        crate::certified!(
            crate::school::order::check_ordering(&self.to_ratio(), &other.to_ratio(), ord),
            "rational comparison failed proved check"
        );
        ord
    }

    pub fn checked_order(&self, other: &Self, op: CmpOp) -> bool {
        let ord = self.checked_cmp(other);
        let expected = match op {
            CmpOp::Eq => ord == Ordering::Equal,
            CmpOp::Ne => ord != Ordering::Equal,
            CmpOp::Lt => ord == Ordering::Less,
            CmpOp::Le => ord != Ordering::Greater,
            CmpOp::Gt => ord == Ordering::Greater,
            CmpOp::Ge => ord != Ordering::Less,
        };
        crate::certified!(
            crate::school::order::check_order(&self.to_ratio(), &other.to_ratio(), op) == expected,
            "rational order failed proved check"
        );
        expected
    }

    pub fn checked_equiv(&self, other: &Self) -> bool {
        let eq = self == other;
        crate::certified!(
            crate::school::order::check_equiv(&self.to_ratio(), &other.to_ratio()) == eq,
            "rational equivalence failed proved check"
        );
        eq
    }

    pub fn floor(&self) -> BigInt {
        self.0.floor().to_integer()
    }

    pub fn ceil(&self) -> BigInt {
        self.0.ceil().to_integer()
    }

    /// The whole number at or below this one, held to the proved order check: it is at most this number, and one
    /// more is past it.
    pub fn floor_checked(&self) -> Self {
        let out = Self(BigRational::from_integer(self.floor()));
        let next = out.clone() + Self::one();
        let me = self.to_ratio();
        crate::certified!(
            crate::school::order::check_order(&out.to_ratio(), &me, CmpOp::Le)
                && crate::school::order::check_order(&me, &next.to_ratio(), CmpOp::Lt),
            "floor failed proved order check"
        );
        out
    }

    /// The whole number at or above this one, held to the proved order check: it is at least this number, and one
    /// less is short of it.
    pub fn ceil_checked(&self) -> Self {
        let out = Self(BigRational::from_integer(self.ceil()));
        let before = out.clone() - Self::one();
        let me = self.to_ratio();
        crate::certified!(
            crate::school::order::check_order(&before.to_ratio(), &me, CmpOp::Lt)
                && crate::school::order::check_order(&me, &out.to_ratio(), CmpOp::Le),
            "ceiling failed proved order check"
        );
        out
    }

    /// Whole-number division with a remainder: (q, r) with self = d·q + r and 0 <= r < d, for a whole self and a
    /// whole d > 0. The quotient is held to the proved floor check, and the pair to the proved division check where
    /// self is not negative and both fit 128 bits.
    pub fn div_rem_checked(&self, d: &Self) -> Result<(Self, Self), MathError> {
        if !self.is_integer() || !d.is_integer() || !d.checked_order(&Self::zero(), CmpOp::Gt) {
            return Err(MathError::DomainError(
                "division with a remainder takes whole numbers and a positive divisor".into(),
            ));
        }
        let q = self.checked_div(d)?.floor_checked();
        let r = self.clone() - q.clone() * d.clone();
        if let (Some(a), Some(b), Some(whole), Some(left)) =
            (self.numer().to_u128(), d.numer().to_u128(), q.numer().to_u128(), r.numer().to_u128())
        {
            crate::certified!(
                crate::school::divisibility::check_div_rem(a, b, whole, left),
                "division with a remainder failed proved check"
            );
        }
        Ok((q, r))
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

    pub fn to_ratio(&self) -> crate::school::fraction::Ratio {
        crate::school::fraction::Ratio {
            negative: self.is_negative(),
            top: self.numer().magnitude().to_u32_digits(),
            bottom: self.denom().magnitude().to_u32_digits(),
        }
    }

    pub fn from_ratio_checked(raw: &crate::school::fraction::Ratio) -> Result<Self, MathError> {
        let sign = if raw.negative { Sign::Minus } else { Sign::Plus };
        let numer = BigInt::new(sign, raw.top.clone());
        let denom = BigInt::new(Sign::Plus, raw.bottom.clone());
        let out = Self::new(numer, denom)?;
        crate::certified!(
            crate::school::fraction::check_same(raw, &out.to_ratio()),
            "reduced rational failed proved equality check"
        );
        Ok(out)
    }

    /// Evaluate a pure single-line rational arithmetic expression through the Lean-proved reader,
    /// evaluator and reduction checker. Returns `Ok(None)` when `src` is outside that grammar.
    pub fn eval_proved(src: &str) -> Result<Option<Self>, MathError> {
        match crate::school::arith::eval_fractions(src.as_bytes()) {
            Ok(None) => Ok(None),
            Err(crate::school::fraction::ZeroDivisor) => Err(MathError::DivisionByZero),
            Ok(Some(raw)) => {
                // The reader is proved to take one expression from these bytes, so reading them again names what
                // the evaluator carried.
                if let Ok(read) = crate::school::arith::parse(src.as_bytes()) {
                    carried_arith(&read);
                }
                Ok(Some(Self::from_ratio_checked(&raw)?))
            }
        }
    }

    pub fn checked_div(&self, rhs: &Self) -> Result<Self, MathError> {
        let ra = self.to_ratio();
        let rb = rhs.to_ratio();
        if rhs.is_zero() {
            crate::certified!(
                crate::school::fraction::check_zero_divisor(&rb),
                "zero divisor refusal failed proved check"
            );
            return Err(MathError::DivisionByZero);
        }
        let out = Self(&self.0 / &rhs.0);
        crate::certified!(
            crate::school::fraction::check_quotient(&ra, &rb, &out.to_ratio()),
            "rational quotient failed proved check"
        );
        Ok(out)
    }

    /// Exact integer exponentiation (negative exponents invert nonzero rationals).
    pub fn pow_i32(&self, exp: i32) -> Result<Self, MathError> {
        if exp == 0 {
            let out = Self::one();
            if self.is_zero() {
                // Zero to the power zero is 1 here, as counting needs it. The proved power check does not take it.
                crate::certified!(
                    crate::school::fraction::check_same(&out.to_ratio(), &Self::one().to_ratio()),
                    "pow_i32(0) failed proved check"
                );
            } else {
                crate::certified!(
                    crate::school::exponents::check_int_pow(&self.to_ratio(), false, 0, &out.to_ratio()),
                    "pow_i32(0) failed proved power check"
                );
            }
            return Ok(out);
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
        let out = Self(self.0.pow(exp));
        if exp.unsigned_abs() <= 32 {
            crate::certified!(
                crate::school::exponents::check_int_pow(
                    &self.to_ratio(),
                    exp < 0,
                    exp.unsigned_abs(),
                    &out.to_ratio(),
                ),
                "pow_i32 failed proved check"
            );
        }
        Ok(out)
    }

    /// Certify half-away-from-zero rounding on `Ratio` for any magnitude: uses `check_round_half_away`
    /// when `|rounded_int| <= u128::MAX`, and arbitrary-precision `Ratio` `check_product`/`check_order`
    /// inequalities (`|x - out| <= step/2` with ties strictly away from zero) above `u128::MAX`.
    pub(crate) fn assert_round_half_away_checked(
        x: &Self,
        step: &Self,
        rounded_int: &BigInt,
        out: &Self,
    ) {
        if let Some(k_mag) = rounded_int.magnitude().to_u128() {
            crate::certified!(
                crate::school::proportion::check_round_half_away(
                    &x.to_ratio(),
                    &step.to_ratio(),
                    rounded_int.is_negative(),
                    k_mag,
                    &out.to_ratio(),
                ),
                "rational rounding failed proved check"
            );
        } else {
            let k_rat = Self::new(rounded_int.clone(), BigInt::one()).expect("nonzero");
            let half_step = step.checked_div(&Self::from_i64(2)).expect("nonzero");
            let lo = out.clone() - half_step.clone();
            let hi = out.clone() + half_step;
            let xr = x.to_ratio();
            let (op_lo, op_hi) = if x.is_negative() {
                (CmpOp::Lt, CmpOp::Le)
            } else {
                (CmpOp::Le, CmpOp::Lt)
            };
            crate::certified!(
                crate::school::fraction::check_product(
                    &k_rat.to_ratio(),
                    &step.to_ratio(),
                    &out.to_ratio(),
                ) && crate::school::order::check_order(&lo.to_ratio(), &xr, op_lo)
                    && crate::school::order::check_order(&xr, &hi.to_ratio(), op_hi),
                "arbitrary-precision rational rounding failed proved interval check"
            );
        }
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
        let out = Self::new(rounded_int.clone(), scale.clone())?;
        let step = Self::new(BigInt::one(), scale)?;
        Self::assert_round_half_away_checked(self, &step, &rounded_int, &out);
        Ok(out)
    }

    pub fn eval_subst(expr: SubstExpr, env: &[Self]) -> Result<Self, MathError> {
        let mut ratios = Vec::with_capacity(env.len());
        for item in env {
            ratios.push(item.to_ratio());
        }
        let mut carried = [false; 5];
        carried_subst(&expr, &mut carried);
        match crate::school::subst::eval_subst(expr, &ratios) {
            Ok(raw) => {
                crate::certify::passed("eval_subst");
                let names = ["eval_subst:add", "eval_subst:sub", "eval_subst:mul", "eval_subst:div", "eval_subst:neg"];
                for (name, ran) in names.into_iter().zip(carried) {
                    if ran {
                        crate::certify::passed(name);
                    }
                }
                Self::from_ratio_checked(&raw)
            }
            Err(crate::school::subst::EvalErr) => Err(MathError::DivisionByZero),
        }
    }

    pub fn check_relation_subst(
        lhs: SubstExpr,
        op: RelOp,
        rhs: SubstExpr,
        env: &[Self],
    ) -> Result<bool, MathError> {
        let mut ratios = Vec::with_capacity(env.len());
        for item in env {
            ratios.push(item.to_ratio());
        }
        match crate::school::subst::check_relation_subst(lhs, op, rhs, &ratios) {
            Ok(truth) => {
                crate::certify::passed("check_relation_subst");
                Ok(truth)
            }
            Err(crate::school::subst::EvalErr) => Err(MathError::DivisionByZero),
        }
    }

    /// Read a number the way a person writes it, by the rules of the kit's page engine (`readNumber` in
    /// web/core.js): 3/4, 1 2/5, 7½, 0.75 or .75, 34,206 with its commas or 13 000 with spaces, −4 with a true minus
    /// sign, $13.21, 47¢, 2.50 €, 40%, 72°, 1.6 × 10^8, and 0.\overline{27} or 0.(27). Commas only group thousands:
    /// 1,5 is not a number here, so a language that writes a decimal comma is read with `from_local` first.
    pub fn parse(raw: &str) -> Result<Self, MathError> {
        crate::certify::reading(|| Self::read(raw))
    }

    fn read(raw: &str) -> Result<Self, MathError> {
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
            let whole_big = parse_uint(whole, raw)?;
            let top_big = parse_uint(top, raw)?;
            let bottom_big = parse_uint(bottom, raw)?;
            let frac = Rational::new(top_big.clone(), bottom_big.clone())?;
            let out = Self(BigRational::from_integer(whole_big.clone()) + frac.0.clone());
            let signed = if neg { -out.clone() } else { out.clone() };
            if let (Some(w), Some(n), Some(d)) = (
                whole_big.to_u128(),
                top_big.to_u128(),
                bottom_big.to_u128(),
            ) {
                if n < d {
                    crate::certified!(
                        crate::school::numeration::check_mixed_number(
                            neg,
                            w,
                            n,
                            d,
                            &signed.to_ratio(),
                        ),
                        "mixed number failed proved check"
                    );
                } else {
                    let whole_rat = Self::new(whole_big, BigInt::one())?;
                    crate::certified!(
                        crate::school::fraction::check_sum(
                            &whole_rat.to_ratio(),
                            &frac.to_ratio(),
                            &out.to_ratio(),
                        ),
                        "improper mixed number failed proved sum check"
                    );
                }
            } else {
                let whole_rat = Self::new(whole_big, BigInt::one())?;
                crate::certified!(
                    crate::school::fraction::check_sum(
                        &whole_rat.to_ratio(),
                        &frac.to_ratio(),
                        &out.to_ratio(),
                    ),
                    "large mixed number failed proved sum check"
                );
            }
            out
        } else if let (false, Some((top, bottom))) = (money, body.split_once('/')) {
            Rational::new(parse_uint(top, raw)?, parse_uint(bottom, raw)?)?
        } else if let (false, false, Some(v)) = (marked, degree, parse_scientific(body)) {
            v?
        } else if let (false, false, Some(v)) = (marked, degree, parse_repeating(body)) {
            v?
        } else {
            let out = parse_grouped_decimal(body).ok_or_else(bad)?;
            let signed = if neg { -out.clone() } else { out.clone() };
            if let Some((digits, scale)) = decimal_parts(body) {
                crate::certified!(
                    crate::school::numeration::check_decimal_rep(
                        neg,
                        digits,
                        scale,
                        &signed.to_ratio(),
                    ),
                    "decimal representation failed proved check"
                );
            } else if let Some((digits_big, scale)) = decimal_parts_big(body) {
                let signed_digits = if neg { -digits_big } else { digits_big };
                let pow10 = Self::new(BigInt::from(10u8).pow(scale), BigInt::one())?;
                let expected = Self::new(signed_digits, BigInt::one())?;
                crate::certified!(
                    crate::school::fraction::check_product(
                        &signed.to_ratio(),
                        &pow10.to_ratio(),
                        &expected.to_ratio(),
                    ),
                    "large decimal representation failed proved product check"
                );
            }
            out
        };
        if neg {
            value = -value;
        }
        if percent {
            value = value.checked_div(&Self::from_i64(100))?;
        }
        Ok(value)
    }

    /// A number however it is written, as `readValue` in web/core.js reads it: every plain writing `parse` takes, and
    /// one number written as math, \frac{3}{4}, 8\frac{2}{3} or -\left(\frac{1}{2}\right). Nothing is worked out:
    /// 1 + 2 and 2^3 are not numbers written down.
    pub fn parse_written(raw: &str) -> Result<Self, MathError> {
        Self::parse(raw).or_else(|e| AsMath::read(raw).map(|read| read.value).ok_or(e))
    }

    /// A number that only math writes, as `readCoded` in web/core.js reads it: nothing for a number written plainly,
    /// 3/4, and for what is no number.
    pub fn parse_coded(raw: &str) -> Option<Coded> {
        if Self::parse(raw).is_ok() {
            return None;
        }
        let read = AsMath::read(raw)?;
        Some(Coded { value: read.value, mixed: read.mixed, decimal: read.decimal, lowest: !read.own })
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
        let mantissa = if self.is_negative() { -mantissa } else { mantissa };
        // Every caller, a key's notation or a check's scientific(x), has the two parts held to the proved check.
        if power.unsigned_abs() <= 64 {
            crate::certified!(
                crate::school::exponents::check_scientific(
                    &mantissa.to_ratio(),
                    power < 0,
                    power.unsigned_abs() as u32,
                    &self.to_ratio(),
                ),
                "scientific notation failed proved check"
            );
        } else {
            let abs_m = mantissa.abs().to_ratio();
            crate::certified!(
                crate::school::order::check_order(&Self::one().to_ratio(), &abs_m, CmpOp::Le)
                    && crate::school::order::check_order(
                        &abs_m,
                        &Self::from_i64(10).to_ratio(),
                        CmpOp::Lt,
                    ),
                "large-exponent scientific mantissa failed proved normalization check"
            );
        }
        Ok((mantissa, power))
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
        crate::certified!(
            crate::school::proportion::check_percent(
                &self.to_ratio(),
                &Self::one().to_ratio(),
                &pct.to_ratio(),
            ),
            "percent formatting failed proved check"
        );
        // A percent that does not end as a decimal is written with a fraction: 33 1/3%.
        let body = if pct.is_terminating_decimal() {
            pct.format_decimal()?
        } else {
            pct.format_mixed()
        };
        Ok(format!("{body}%"))
    }

    /// Refuse an amount that is not exact to the cent; otherwise certify it through a proved money check.
    pub fn check_money_amount(&self) -> Result<(), MathError> {
        let neg = self.is_negative();
        let abs = self.abs();
        let (cents, remainder) = (abs.numer() * BigInt::from(100u8)).div_rem(abs.denom());
        if !remainder.is_zero() {
            return Err(MathError::FormatError(format!(
                "{} is not an exact cent amount",
                self.format_fraction()
            )));
        }
        let (dollars, rem) = cents.div_rem(&BigInt::from(100u8));
        if let (Some(d), Some(c)) = (dollars.to_u128(), rem.to_u8()) {
            crate::certified!(
                crate::school::measure::check_money_cents(neg, d, c, &self.to_ratio()),
                "money amount failed proved check"
            );
        } else {
            let signed_cents = if neg { -cents } else { cents };
            let cents_rat = Self::new(signed_cents, BigInt::one())?;
            crate::certified!(
                crate::school::fraction::check_product(
                    &self.to_ratio(),
                    &Self::from_i64(100).to_ratio(),
                    &cents_rat.to_ratio(),
                ),
                "large money amount failed proved cent-product check"
            );
        }
        Ok(())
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
        if let (Some(d), Some(c)) = (dollars.to_u128(), rem.to_u8()) {
            crate::certified!(
                crate::school::measure::check_money_cents(neg, d, c, &self.to_ratio()),
                "money amount failed proved check"
            );
        } else {
            let signed_cents = if neg { -cents } else { cents };
            let cents_rat = Self::new(signed_cents, BigInt::one())?;
            crate::certified!(
                crate::school::fraction::check_product(
                    &self.to_ratio(),
                    &Self::from_i64(100).to_ratio(),
                    &cents_rat.to_ratio(),
                ),
                "large money amount failed proved cent-product check"
            );
        }
        let sign = if neg { "-" } else { "" };
        Ok(format!("{sign}${dollars}.{rem:02}"))
    }

    fn gcd_witness(a: u128, b: u128, gv: u128) -> Option<(u128, u128, u128, u128, bool)> {
        if gv == 0 {
            return Some((0, 0, 0, 0, true));
        }
        let ga = BigInt::from(a);
        let gb = BigInt::from(b);
        let eg = ga.extended_gcd(&gb);
        let qa = a / gv;
        let qb = b / gv;
        let s = eg.x.magnitude().to_u128()?;
        let t = eg.y.magnitude().to_u128()?;
        let sub_ab = eg.x.is_positive();
        Some((qa, qb, s, t, sub_ab))
    }

    /// Greatest common divisor of two integer rationals (always non-negative).
    pub fn gcd_int(&self, other: &Self) -> Result<Self, MathError> {
        if !self.is_integer() || !other.is_integer() {
            return Err(MathError::TypeError("gcd requires integers".into()));
        }
        let g = self.numer().gcd(other.numer());
        let mut certified = false;
        if let (Some(a), Some(b), Some(gv)) = (
            self.numer().magnitude().to_u128(),
            other.numer().magnitude().to_u128(),
            g.magnitude().to_u128(),
        ) {
            if let Some((qa, qb, s, t, sub_ab)) = Self::gcd_witness(a, b, gv) {
                crate::certified!(
                    crate::school::divisibility::check_gcd(a, b, gv, qa, qb, s, t, sub_ab),
                    "rational gcd failed proved check"
                );
                if gv > 0 {
                    crate::certified!(
                        crate::school::divisibility::check_divides(gv, a, qa)
                            && crate::school::divisibility::check_divides(gv, b, qb),
                        "rational gcd divisibility failed proved check"
                    );
                }
                certified = true;
            }
        }
        if !certified {
            // Arbitrary-precision fallback: certify g >= 0, g | a, g | b, and Bézout identity
            // s * |a| + t * |b| == g on proved Ratio arithmetic.
            let a_abs = Self::new(self.numer().abs(), BigInt::one())?;
            let b_abs = Self::new(other.numer().abs(), BigInt::one())?;
            let g_rat = Self::new(g.clone(), BigInt::one())?;
            if g.is_zero() {
                let zr = Self::zero().to_ratio();
                crate::certified!(
                    crate::school::fraction::check_same(&a_abs.to_ratio(), &zr)
                        && crate::school::fraction::check_same(&b_abs.to_ratio(), &zr),
                    "large zero gcd failed proved check"
                );
            } else {
                let qa = Self::new(self.numer().abs() / &g, BigInt::one())?;
                let qb = Self::new(other.numer().abs() / &g, BigInt::one())?;
                let eg = self.numer().abs().extended_gcd(&other.numer().abs());
                let s_rat = Self::new(eg.x, BigInt::one())?;
                let t_rat = Self::new(eg.y, BigInt::one())?;
                let sa = s_rat * a_abs.clone();
                let tb = t_rat * b_abs.clone();
                crate::certified!(
                    crate::school::order::check_order(
                        &Self::zero().to_ratio(),
                        &g_rat.to_ratio(),
                        CmpOp::Lt,
                    ) && crate::school::fraction::check_product(
                        &g_rat.to_ratio(),
                        &qa.to_ratio(),
                        &a_abs.to_ratio(),
                    ) && crate::school::fraction::check_product(
                        &g_rat.to_ratio(),
                        &qb.to_ratio(),
                        &b_abs.to_ratio(),
                    ) && crate::school::fraction::check_sum(
                        &sa.to_ratio(),
                        &tb.to_ratio(),
                        &g_rat.to_ratio(),
                    ),
                    "large gcd failed proved divisibility/Bezout check"
                );
            }
        }
        Ok(Self(BigRational::from_integer(g)))
    }

    /// Least common multiple of two integer rationals (always non-negative).
    pub fn lcm_int(&self, other: &Self) -> Result<Self, MathError> {
        if !self.is_integer() || !other.is_integer() {
            return Err(MathError::TypeError("lcm requires integers".into()));
        }
        let l = self.numer().lcm(other.numer());
        let mut certified = false;
        if let (Some(a), Some(b), Some(lv)) = (
            self.numer().magnitude().to_u128(),
            other.numer().magnitude().to_u128(),
            l.magnitude().to_u128(),
        ) {
            let g = self.numer().gcd(other.numer());
            let gv = g.magnitude().to_u128().unwrap_or(0);
            if a == 0 || b == 0 {
                crate::certified!(
                    crate::school::divisibility::check_lcm(a, b, gv, lv, 0, 0, 0, 0, true),
                    "rational lcm zero failed proved check"
                );
                certified = true;
            } else if let Some((qa, qb, s, t, sub_ab)) = Self::gcd_witness(a, b, gv) {
                crate::certified!(
                    crate::school::divisibility::check_lcm(a, b, gv, lv, qa, qb, s, t, sub_ab),
                    "rational lcm failed proved check"
                );
                certified = true;
            }
        }
        if !certified {
            let g_rat = self.gcd_int(other)?;
            let l_rat = Self::new(l.clone(), BigInt::one())?;
            let ab_abs = Self::new(self.numer().abs() * other.numer().abs(), BigInt::one())?;
            crate::certified!(
                crate::school::order::check_order(
                    &Self::zero().to_ratio(),
                    &l_rat.to_ratio(),
                    CmpOp::Le,
                ) && crate::school::fraction::check_product(
                    &l_rat.to_ratio(),
                    &g_rat.to_ratio(),
                    &ab_abs.to_ratio(),
                ),
                "large lcm failed proved l*g == |a*b| check"
            );
        }
        Ok(Self(BigRational::from_integer(l)))
    }

    /// Euclidean modulo of two integer rationals (`a mod b`, always in `[0, |b|)`).
    pub fn mod_int(&self, other: &Self) -> Result<Self, MathError> {
        if !self.is_integer() || !other.is_integer() {
            return Err(MathError::TypeError("mod requires integers".into()));
        }
        if other.is_zero() {
            return Err(MathError::DivisionByZero);
        }
        let r = self.numer().mod_floor(other.numer());
        let mut certified = false;
        if !self.is_negative() && !other.is_negative() {
            if let (Some(a), Some(b), Some(rv)) = (
                self.numer().to_u128(),
                other.numer().to_u128(),
                r.to_u128(),
            ) {
                if b > 0 {
                    crate::certified!(
                        crate::school::divisibility::check_div_rem(a, b, a / b, rv),
                        "rational mod failed proved check"
                    );
                    certified = true;
                }
            }
        }
        if !certified {
            // Certify signed / arbitrary-precision floor-mod identity a = b * q + r
            // with r between 0 and b (for b > 0: 0 <= r < b; for b < 0: b < r <= 0).
            let q = self.numer().div_floor(other.numer());
            let q_rat = Self::new(q, BigInt::one())?;
            let r_rat = Self::new(r.clone(), BigInt::one())?;
            let bq = other.clone() * q_rat;
            let zr = Self::zero().to_ratio();
            let rr = r_rat.to_ratio();
            let bounds_ok = if other.is_negative() {
                crate::school::order::check_order(&other.to_ratio(), &rr, CmpOp::Lt)
                    && crate::school::order::check_order(&rr, &zr, CmpOp::Le)
            } else {
                crate::school::order::check_order(&zr, &rr, CmpOp::Le)
                    && crate::school::order::check_order(&rr, &other.to_ratio(), CmpOp::Lt)
            };
            crate::certified!(
                bounds_ok
                    && crate::school::fraction::check_sum(&bq.to_ratio(), &rr, &self.to_ratio()),
                "signed/large mod_int failed proved Euclidean division check"
            );
        }
        Ok(Self(BigRational::from_integer(r)))
    }

    /// Exact square root if both numerator and denominator are perfect squares.
    pub fn exact_sqrt(&self) -> Option<Self> {
        if self.is_negative() {
            return None;
        }
        let n_root = self.numer().sqrt();
        let d_root = self.denom().sqrt();
        if &n_root * &n_root == *self.numer() && &d_root * &d_root == *self.denom() {
            let out = Self::new(n_root, d_root).ok()?;
            // A root is exact when it times itself gives the number back, which the proved product check confirms.
            let root = out.to_ratio();
            crate::certified!(
                crate::school::fraction::check_product(&root, &root, &self.to_ratio()),
                "exact square root failed proved product check"
            );
            Some(out)
        } else {
            None
        }
    }

    pub fn sign(&self) -> Sign {
        self.numer().sign()
    }
}

/// `whole top/bottom`, digits only, one space.
/// One number written as math, read as `readMath` in web/core.js reads it where the whole text comes to one number:
/// a fraction of whole numbers stacked, a whole number before one for a mixed number, a sign in front, and brackets
/// or braces around any of these. \frac{1.0}{2}, 7\frac{5}{3} and \frac{1}{4} + \frac{1}{4} are not one number.
struct AsMath {
    tokens: Vec<Mark>,
    at: usize,
}

/// A number written as math: its value, whether it is written as a mixed number or with a point, and whether every
/// fraction in it is in lowest terms, which \frac{2}{4}, 8\frac{4}{6} and \frac{4}{1} are not.
#[derive(Clone, Debug, PartialEq)]
pub struct Coded {
    pub value: Rational,
    pub mixed: bool,
    pub decimal: bool,
    pub lowest: bool,
}

impl Coded {
    /// The number written plainly, in the form it was written in and in lowest terms: 1/2, 8 2/3, 0.75.
    pub fn plainly(&self) -> String {
        match (self.mixed, self.decimal) {
            (true, _) => self.value.format_mixed(),
            (_, true) => self.value.format_decimal().unwrap_or_else(|_| self.value.format_fraction()),
            _ => self.value.format_fraction(),
        }
    }
}

#[derive(Clone, PartialEq)]
enum Mark {
    Number(Read),
    Frac,
    Open(char),
    Close(char),
    Minus,
    Plus,
}

/// A number as it was read: its value, whether it is written with a point, as a fraction stacked or as a mixed
/// number, and whether a fraction in it is not in lowest terms (own).
#[derive(Clone, PartialEq)]
struct Read {
    value: Rational,
    decimal: bool,
    stacked: bool,
    mixed: bool,
    own: bool,
}

impl Read {
    // A whole number written with no point: what stands above and below in a fraction, and before one in a mixed number.
    fn whole(&self) -> bool {
        self.value.is_integer() && !self.decimal
    }
}

fn coprime(top: &BigInt, bottom: &BigInt) -> bool {
    top.gcd(bottom).is_one()
}

impl AsMath {
    fn read(raw: &str) -> Option<Read> {
        if raw.len() > 256 {
            return None;
        }
        let mut reader = AsMath { tokens: marks(raw)?, at: 0 };
        let read = reader.sum()?;
        (reader.at == reader.tokens.len()).then_some(read)
    }
    fn peek(&self) -> Option<&Mark> {
        self.tokens.get(self.at)
    }
    fn take(&mut self, mark: &Mark) -> bool {
        let found = self.peek() == Some(mark);
        if found {
            self.at += 1;
        }
        found
    }
    // A sum of two numbers is not a number written down.
    fn sum(&mut self) -> Option<Read> {
        let one = self.product()?;
        (!matches!(self.peek(), Some(Mark::Minus | Mark::Plus))).then_some(one)
    }
    // 1\frac{2}{5} is a mixed number: a whole number, then a stacked fraction below 1. Any other two numbers side by
    // side are a product.
    fn product(&mut self) -> Option<Read> {
        let mut left = self.unary()?;
        while matches!(self.peek(), Some(Mark::Number(..) | Mark::Frac | Mark::Open(_))) {
            let right = self.atom()?;
            let below_one = right.value > Rational::zero() && right.value < Rational::one();
            if !(left.whole() && right.stacked && below_one) {
                return None;
            }
            let value = if left.value.is_negative() { left.value - right.value } else { left.value + right.value };
            left = Read { value, decimal: false, stacked: false, mixed: true, own: right.own };
        }
        Some(left)
    }
    fn unary(&mut self) -> Option<Read> {
        if self.take(&Mark::Minus) {
            let one = self.unary()?;
            return Some(Read { value: -one.value, stacked: false, ..one });
        }
        if self.take(&Mark::Plus) {
            return self.unary();
        }
        self.atom()
    }
    fn group(&mut self) -> Option<Read> {
        if !self.take(&Mark::Open('{')) {
            return None;
        }
        let inside = self.sum()?;
        self.take(&Mark::Close('}')).then_some(inside)
    }
    fn atom(&mut self) -> Option<Read> {
        match self.peek()?.clone() {
            Mark::Number(read) => {
                self.at += 1;
                Some(read)
            }
            Mark::Frac => {
                self.at += 1;
                let (top, bottom) = (self.group()?, self.group()?);
                if !top.whole() || !bottom.whole() || bottom.value.is_zero() {
                    return None;
                }
                let own = !coprime(top.value.numer(), bottom.value.numer()) || bottom.value.abs().is_one();
                let value = top.value.checked_div(&bottom.value).ok()?;
                Some(Read { value, decimal: false, stacked: true, mixed: false, own })
            }
            Mark::Open('(') => {
                self.at += 1;
                let inside = self.sum()?;
                self.take(&Mark::Close(')')).then_some(inside)
            }
            Mark::Open(_) => self.group(),
            _ => None,
        }
    }
}

/// The marks of a number written as math, or nothing where something else is written. \left, \right and the
/// spaces of LaTeX say nothing, \text{…} is what it wraps, and \dfrac and \tfrac are \frac. A number is read with its commas at the thousands,
/// with the slash and the whole number of a fraction written plainly after it, 3/4, and with its percent sign.
fn marks(raw: &str) -> Option<Vec<Mark>> {
    let chars: Vec<char> = crate::text::unwrapped(raw, crate::text::WRAPS).chars().collect();
    let digits = |from: usize| chars[from.min(chars.len())..].iter().take_while(|c| c.is_ascii_digit()).count();
    let mut out = Vec::new();
    let mut i = 0;
    while i < chars.len() {
        let c = chars[i];
        match c {
            _ if c.is_whitespace() => i += 1,
            '$' => i += 1,
            '-' | '−' | '–' | '—' => {
                out.push(Mark::Minus);
                i += 1;
            }
            '+' => {
                out.push(Mark::Plus);
                i += 1;
            }
            '(' | '{' => {
                out.push(Mark::Open(c));
                i += 1;
            }
            ')' | '}' => {
                out.push(Mark::Close(c));
                i += 1;
            }
            '\\' => {
                let word: String = chars[i + 1..].iter().take_while(|c| c.is_ascii_alphabetic()).collect();
                match word.as_str() {
                    "" if chars.get(i + 1).is_some_and(|c| ",;!: ".contains(*c)) => i += 2,
                    "left" | "right" | "displaystyle" | "quad" | "qquad" => i += 1 + word.len(),
                    "frac" | "dfrac" | "tfrac" => {
                        out.push(Mark::Frac);
                        i += 1 + word.len();
                    }
                    _ => return None,
                }
            }
            _ if c.is_ascii_digit() || c == '.' => {
                // The whole part, with commas at its thousands where it has them, then the places after its point.
                let mut whole = String::new();
                let first = digits(i);
                let mut end = i + first;
                if (1..=3).contains(&first) {
                    let mut grouped = end;
                    while chars.get(grouped) == Some(&',') && digits(grouped + 1) >= 3 {
                        if digits(grouped + 1) > 3 {
                            grouped = end;
                            break;
                        }
                        grouped += 4;
                    }
                    end = end.max(grouped);
                }
                whole.extend(chars[i..end].iter().filter(|c| c.is_ascii_digit()));
                let places = if chars.get(end) == Some(&'.') { digits(end + 1) } else { 0 };
                if whole.is_empty() && places == 0 {
                    return None;
                }
                let after: String = chars[end + usize::from(places > 0)..end + usize::from(places > 0) + places].iter().collect();
                end += if places > 0 { places + 1 } else { 0 };
                let top = format!("{whole}{after}").parse::<BigInt>().ok()?;
                let mut value = Rational::new(top, BigInt::from(10u8).pow(places as u32)).ok()?;
                // 1 2/5 written plainly is one number, where its whole number has no commas.
                if places == 0 && end == i + first && chars.get(end) == Some(&' ') && digits(end + 1) > 0 {
                    let (over, slash) = (digits(end + 1), end + 1 + digits(end + 1));
                    let (under, stop) = (digits(slash + 1), slash + 1 + digits(slash + 1));
                    let part = |from: usize, to: usize| chars[from..to].iter().collect::<String>().parse::<BigInt>().ok();
                    let more = chars.get(stop).is_some_and(|c| "/.".contains(*c));
                    if chars.get(slash) == Some(&'/') && under > 0 && !more {
                        if let (Some(top), Some(bottom)) = (part(end + 1, end + 1 + over), part(slash + 1, stop)) {
                            if !bottom.is_zero() {
                                let own = !coprime(&top, &bottom) || top >= bottom;
                                let value = value + Rational::new(top, bottom).ok()?;
                                out.push(Mark::Number(Read { value, decimal: false, stacked: false, mixed: true, own }));
                                i = stop;
                                continue;
                            }
                        }
                    }
                }
                // 3/4 written plainly is one number where nothing more of a number follows it.
                let mut own = false;
                if places == 0 && chars.get(end) == Some(&'/') {
                    let under = digits(end + 1);
                    let stop = end + 1 + under;
                    let more = chars.get(stop).is_some_and(|c| c.is_ascii_digit() || *c == '.')
                        || chars[stop.min(chars.len())..].iter().find(|c| !c.is_whitespace()) == Some(&'^');
                    let bottom = chars[end + 1..stop].iter().collect::<String>().parse::<BigInt>().ok();
                    if let (true, false, Some(bottom)) = (under > 0, more, bottom) {
                        if !bottom.is_zero() {
                            own = !coprime(value.numer(), &bottom) || bottom.is_one();
                            value = value.checked_div(&Rational::new(bottom, BigInt::one()).ok()?).ok()?;
                            end = stop;
                        }
                    }
                }
                let spaced = usize::from(chars.get(end).is_some_and(|c| c.is_whitespace()));
                let percent = match (chars.get(end + spaced), chars.get(end + spaced + 1)) {
                    (Some('%'), _) => 1,
                    (Some('\\'), Some('%')) => 2,
                    _ => 0,
                };
                if percent > 0 {
                    value = value.checked_div(&Rational::from_i64(100)).ok()?;
                    end += spaced + percent;
                }
                out.push(Mark::Number(Read { value, decimal: places > 0, stacked: false, mixed: false, own }));
                i = end;
            }
            _ => return None,
        }
    }
    Some(out)
}

fn split_mixed(s: &str) -> Option<(&str, &str, &str)> {
    let (whole, frac) = s.split_once(' ')?;
    let (top, bottom) = frac.split_once('/')?;
    [whole, top, bottom]
        .iter()
        .all(|p| !p.is_empty() && p.bytes().all(|b| b.is_ascii_digit()))
        .then_some((whole, top, bottom))
}

/// A `SubstExpr::Lit` for a reduced rational whose numerator and denominator fit 128 bits.
/// Which operations an expression for the proved substitution evaluator has: add, sub, mul, div, neg.
fn carried_subst(expr: &SubstExpr, found: &mut [bool; 5]) {
    let (at, parts): (Option<usize>, [Option<&SubstExpr>; 2]) = match expr {
        SubstExpr::Lit(..) | SubstExpr::Var(_) => (None, [None, None]),
        SubstExpr::Add(a, b) => (Some(0), [Some(a), Some(b)]),
        SubstExpr::Sub(a, b) => (Some(1), [Some(a), Some(b)]),
        SubstExpr::Mul(a, b) => (Some(2), [Some(a), Some(b)]),
        SubstExpr::Div(a, b) => (Some(3), [Some(a), Some(b)]),
        SubstExpr::Neg(a) => (Some(4), [Some(a), None]),
    };
    if let Some(at) = at {
        found[at] = true;
    }
    for part in parts.into_iter().flatten() {
        carried_subst(part, found);
    }
}

/// Name the operations the proved arithmetic evaluator carried in an expression it read.
fn carried_arith(expr: &crate::school::arith::Expr) {
    use crate::school::arith::Expr;
    crate::certify::passed("eval_fractions");
    let (name, parts): (Option<&'static str>, [Option<&Expr>; 2]) = match expr {
        Expr::Lit(..) => (None, [None, None]),
        Expr::Add(a, b) => (Some("eval_fractions:add"), [Some(a), Some(b)]),
        Expr::Sub(a, b) => (Some("eval_fractions:sub"), [Some(a), Some(b)]),
        Expr::Mul(a, b) => (Some("eval_fractions:mul"), [Some(a), Some(b)]),
        Expr::Div(a, b) => (Some("eval_fractions:div"), [Some(a), Some(b)]),
        Expr::Neg(a) => (Some("eval_fractions:neg"), [Some(a), None]),
    };
    if let Some(name) = name {
        crate::certify::passed(name);
    }
    for part in parts.into_iter().flatten() {
        carried_arith(part);
    }
}

/// a = b·q + r with 0 <= r < b for whole numbers, held to the proved division check: what a divisor test or a list
/// of divisors decides each number by.
pub fn div_rem_whole(a: u128, b: u128) -> Result<(u128, u128), MathError> {
    if b == 0 {
        return Err(MathError::DivisionByZero);
    }
    let (q, r) = (a / b, a % b);
    crate::certified!(
        crate::school::divisibility::check_div_rem(a, b, q, r),
        "whole-number division failed proved check"
    );
    Ok((q, r))
}

pub fn subst_literal(r: &Rational) -> Option<SubstExpr> {
    let numer = r.numer().magnitude().to_u128()?;
    let denom = r.denom().magnitude().to_u128()?;
    if r.is_negative() {
        Some(SubstExpr::Neg(Box::new(SubstExpr::Lit(numer, denom))))
    } else {
        Some(SubstExpr::Lit(numer, denom))
    }
}

/// The magnitude digits and decimal scale of a plain decimal body, when they fit `check_decimal_rep`.
fn decimal_parts(body: &str) -> Option<(u128, u8)> {
    let (int, frac) = match body.split_once('.') {
        Some((a, b)) => (a, b),
        None => (body, ""),
    };
    if frac.len() > 38 || !frac.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let mut whole_digits = String::new();
    for b in int.bytes() {
        if b != b',' {
            if !b.is_ascii_digit() {
                return None;
            }
            whole_digits.push(b as char);
        }
    }
    if whole_digits.is_empty() {
        whole_digits.push('0');
    }
    let combined = format!("{whole_digits}{frac}");
    let digits = combined.parse::<u128>().ok()?;
    Some((digits, frac.len() as u8))
}

fn decimal_parts_big(body: &str) -> Option<(BigInt, u32)> {
    let (int, frac) = match body.split_once('.') {
        Some((a, b)) => (a, b),
        None => (body, ""),
    };
    if !frac.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let mut whole_digits = String::new();
    for b in int.bytes() {
        if b != b',' {
            if !b.is_ascii_digit() {
                return None;
            }
            whole_digits.push(b as char);
        }
    }
    if whole_digits.is_empty() {
        whole_digits.push('0');
    }
    let combined = format!("{whole_digits}{frac}");
    let digits = combined.parse::<BigInt>().ok()?;
    Some((digits, u32::try_from(frac.len()).ok()?))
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
        // The opposite of a number is zero take away it, which the proved difference check confirms.
        let from = self.to_ratio();
        let out = Self(-self.0);
        crate::certified!(
            crate::school::fraction::check_difference(&Self::zero().to_ratio(), &from, &out.to_ratio()),
            "rational negation failed proved difference check"
        );
        out
    }
}
impl Add for Rational {
    type Output = Self;
    fn add(self, rhs: Self) -> Self {
        let ra = self.to_ratio();
        let rb = rhs.to_ratio();
        let out = if self.both_integers(&rhs) {
            Self(BigRational::from_integer(self.0.to_integer() + rhs.0.to_integer()))
        } else {
            Self(self.0 + rhs.0)
        };
        crate::certified!(
            crate::school::fraction::check_sum(&ra, &rb, &out.to_ratio()),
            "rational sum failed proved check"
        );
        out
    }
}
impl Sub for Rational {
    type Output = Self;
    fn sub(self, rhs: Self) -> Self {
        let ra = self.to_ratio();
        let rb = rhs.to_ratio();
        let out = if self.both_integers(&rhs) {
            Self(BigRational::from_integer(self.0.to_integer() - rhs.0.to_integer()))
        } else {
            Self(self.0 - rhs.0)
        };
        crate::certified!(
            crate::school::fraction::check_difference(&ra, &rb, &out.to_ratio()),
            "rational difference failed proved check"
        );
        out
    }
}
impl Mul for Rational {
    type Output = Self;
    fn mul(self, rhs: Self) -> Self {
        let ra = self.to_ratio();
        let rb = rhs.to_ratio();
        let out = if self.both_integers(&rhs) {
            Self(BigRational::from_integer(self.0.to_integer() * rhs.0.to_integer()))
        } else {
            Self(self.0 * rhs.0)
        };
        crate::certified!(
            crate::school::fraction::check_product(&ra, &rb, &out.to_ratio()),
            "rational product failed proved check"
        );
        out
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

#[cfg(test)]
mod tests {
    use super::*;

    fn written(text: &str) -> Option<String> {
        Rational::parse_written(text).ok().map(|r| r.format_fraction())
    }

    #[test]
    fn one_number_written_as_math_is_read() {
        for (text, value) in [
            ("\\frac{1}{2}", "1/2"),
            ("\\dfrac{1}{2}", "1/2"),
            ("\\tfrac{1}{2}", "1/2"),
            ("\\frac{2}{4}", "1/2"),
            ("\\frac{ 1 }{ 2 }", "1/2"),
            ("\\left(\\frac{1}{2}\\right)", "1/2"),
            ("(\\frac{1}{2})", "1/2"),
            ("{\\frac{1}{2}}", "1/2"),
            ("+\\frac{1}{2}", "1/2"),
            ("$\\frac{1}{2}$", "1/2"),
            ("-\\frac{1}{2}", "-1/2"),
            ("−\\frac{1}{2}", "-1/2"),
            ("- \\frac{1}{2}", "-1/2"),
            ("\\frac{-1}{2}", "-1/2"),
            ("\\frac{1}{-2}", "-1/2"),
            ("-\\left(\\frac{1}{2}\\right)", "-1/2"),
            ("8\\frac{2}{3}", "26/3"),
            ("8 \\frac{2}{3}", "26/3"),
            ("8\\,\\frac{2}{3}", "26/3"),
            ("8\\tfrac{2}{3}", "26/3"),
            ("8\\frac{4}{6}", "26/3"),
            ("-2\\frac{1}{2}", "-5/2"),
            ("1,250\\frac{1}{2}", "2501/2"),
            ("\\frac{26}{3}", "26/3"),
            ("\\frac{7}{1}", "7"),
            ("\\frac{14}{2}", "7"),
            ("\\frac{1,000}{4}", "250"),
            ("{7}", "7"),
            ("(1 1/2)", "3/2"),
            ("-(3/4)", "-3/4"),
            ("(0.75)", "3/4"),
            ("(75\\%)", "3/4"),
            ("\\text{1/2}", "1/2"),
            ("\\mathrm{7}", "7"),
        ] {
            assert_eq!(written(text).as_deref(), Some(value), "{text}");
        }
    }

    #[test]
    fn a_number_written_as_math_keeps_how_it_is_written() {
        let coded = |text: &str| Rational::parse_coded(text).map(|c| (c.plainly(), c.lowest));
        for (text, plainly, lowest) in [
            ("\\frac{1}{2}", "1/2", true),
            ("\\frac{2}{4}", "1/2", false),
            ("-\\frac{2}{4}", "-1/2", false),
            ("\\frac{-2}{4}", "-1/2", false),
            ("\\frac{14}{2}", "7", false),
            ("\\frac{7}{1}", "7", false),
            ("8\\frac{2}{3}", "8 2/3", true),
            ("8\\frac{4}{6}", "8 2/3", false),
            ("-\\left(2\\frac{2}{4}\\right)", "-2 1/2", false),
            ("\\frac{26}{3}", "26/3", true),
            ("{7}", "7", true),
            ("(0.75)", "0.75", true),
            ("(2/4)", "1/2", false),
            ("(1 2/4)", "1 1/2", false),
            ("(1 1/2)", "1 1/2", true),
        ] {
            assert_eq!(coded(text), Some((plainly.to_string(), lowest)), "{text}");
        }
        // A number written plainly is not one that only math writes.
        for text in ["1/2", "2/4", "8 2/3", "0.75", "75%", "7", "x", "\\frac{x}{2}"] {
            assert_eq!(coded(text), None, "{text}");
        }
    }

    #[test]
    fn what_only_comes_to_a_number_is_not_one_written_down() {
        for text in [
            "\\frac12",
            "\\frac{1.0}{2}",
            "\\frac{0.5}{1}",
            "\\frac{\\frac{1}{2}}{1}",
            "\\frac{1}{0}",
            "\\frac{1}{2}.",
            "{1 \\over 2}",
            "7\\frac{5}{3}",
            "7\\frac{0}{3}",
            "1.5\\frac{1}{2}",
            "\\frac{1}{2}\\frac{1}{2}",
            "8\\frac{2}{3}\\frac{1}{2}",
            "\\frac{1}{4} + \\frac{1}{4}",
            "8 + \\frac{2}{3}",
            "1 - \\frac{1}{2}",
            "2 \\times \\frac{1}{4}",
            "2(\\frac{1}{4})^2",
            "2^{-1}",
            "\\sqrt{\\frac{1}{4}}",
            "\\frac{x}{2}",
            "\\frac{1}{2}x",
            "\\frac{1}{2}, \\frac{3}{4}",
            "(\\frac{1}{2}",
            "\\frac{1}{2})",
            "\\$8",
            "",
            "()",
        ] {
            assert_eq!(written(text), None, "{text}");
        }
    }

    #[test]
    fn rational_arithmetic_and_ratio_conversion_are_certified() {
        use crate::school::fraction::{self, Ratio};

        let a = Rational::from_ratio(-7, 12).unwrap();
        let b = Rational::from_ratio(5, 18).unwrap();
        let s = a.clone() + b.clone();
        let d = a.clone() - b.clone();
        let p = a.clone() * b.clone();
        let q = a.checked_div(&b).unwrap();

        assert!(fraction::check_sum(&a.to_ratio(), &b.to_ratio(), &s.to_ratio()));
        assert!(fraction::check_difference(&a.to_ratio(), &b.to_ratio(), &d.to_ratio()));
        assert!(fraction::check_product(&a.to_ratio(), &b.to_ratio(), &p.to_ratio()));
        assert!(fraction::check_quotient(&a.to_ratio(), &b.to_ratio(), &q.to_ratio()));
        assert_eq!(a.checked_div(&Rational::zero()), Err(MathError::DivisionByZero));
        assert!(fraction::check_zero_divisor(&Rational::zero().to_ratio()));

        let padded = Ratio { negative: true, top: vec![0, 0, 6], bottom: vec![0, 0, 8, 0] };
        assert_eq!(Rational::from_ratio_checked(&padded), Ok(Rational::from_ratio(-3, 4).unwrap()));

        let neg_zero = Ratio { negative: true, top: vec![0, 0], bottom: vec![5] };
        assert_eq!(Rational::from_ratio_checked(&neg_zero), Ok(Rational::zero()));

        let bad = Ratio { negative: false, top: vec![1], bottom: vec![0, 0] };
        assert_eq!(Rational::from_ratio_checked(&bad), Err(MathError::DivisionByZero));
    }
}
