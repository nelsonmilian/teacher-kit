use std::fmt;

use serde::{Deserialize, Serialize};

use crate::{MathError, RadicalSum, Rational};

/// Exact Gaussian-rational complex number `re + im * i` over Q.
#[derive(Clone, PartialEq, Eq, Hash, Debug, Serialize, Deserialize)]
pub struct Complex {
    pub re: Rational,
    pub im: Rational,
}

impl Complex {
    pub fn new(re: Rational, im: Rational) -> Self {
        Self { re, im }
    }

    pub fn from_real(re: Rational) -> Self {
        Self {
            re,
            im: Rational::zero(),
        }
    }

    pub fn imag_unit() -> Self {
        Self {
            re: Rational::zero(),
            im: Rational::one(),
        }
    }

    pub fn is_zero(&self) -> bool {
        self.re.is_zero() && self.im.is_zero()
    }

    pub fn is_real(&self) -> bool {
        self.im.is_zero()
    }

    pub fn conj(&self) -> Self {
        let out = Self {
            re: self.re.clone(),
            im: -self.im.clone(),
        };
        crate::certified!(
            crate::school::complex::check_complex_conj(
                &self.re.to_ratio(),
                &self.im.to_ratio(),
                &out.re.to_ratio(),
                &out.im.to_ratio(),
            ),
            "complex conj failed proved check"
        );
        out
    }

    pub fn norm_sq(&self) -> Rational {
        let out = self.re.clone() * self.re.clone() + self.im.clone() * self.im.clone();
        crate::certified!(
            crate::school::complex::check_complex_norm_sq(
                &self.re.to_ratio(),
                &self.im.to_ratio(),
                &out.to_ratio(),
            ),
            "complex norm_sq failed proved check"
        );
        out
    }

    pub fn modulus(&self) -> Result<RadicalSum, MathError> {
        RadicalSum::sqrt_rational(&self.norm_sq())
    }

    pub fn add(&self, rhs: &Self) -> Self {
        let out = Self {
            re: self.re.clone() + rhs.re.clone(),
            im: self.im.clone() + rhs.im.clone(),
        };
        crate::certified!(
            crate::school::complex::check_complex_add(
                &self.re.to_ratio(),
                &self.im.to_ratio(),
                &rhs.re.to_ratio(),
                &rhs.im.to_ratio(),
                &out.re.to_ratio(),
                &out.im.to_ratio(),
            ),
            "complex add failed proved check"
        );
        out
    }

    pub fn neg(&self) -> Self {
        Self {
            re: -self.re.clone(),
            im: -self.im.clone(),
        }
    }

    pub fn sub(&self, rhs: &Self) -> Self {
        let out = self.add(&rhs.neg());
        crate::certified!(
            crate::school::complex::check_complex_sub(
                &self.re.to_ratio(),
                &self.im.to_ratio(),
                &rhs.re.to_ratio(),
                &rhs.im.to_ratio(),
                &out.re.to_ratio(),
                &out.im.to_ratio(),
            ),
            "complex sub failed proved check"
        );
        out
    }

    pub fn mul(&self, rhs: &Self) -> Self {
        let out = Self {
            re: self.re.clone() * rhs.re.clone() - self.im.clone() * rhs.im.clone(),
            im: self.re.clone() * rhs.im.clone() + self.im.clone() * rhs.re.clone(),
        };
        crate::certified!(
            crate::school::complex::check_complex_mul(
                &self.re.to_ratio(),
                &self.im.to_ratio(),
                &rhs.re.to_ratio(),
                &rhs.im.to_ratio(),
                &out.re.to_ratio(),
                &out.im.to_ratio(),
            ),
            "complex mul failed proved check"
        );
        out
    }

    pub fn div(&self, rhs: &Self) -> Result<Self, MathError> {
        let denom = rhs.norm_sq();
        if denom.is_zero() {
            return Err(MathError::DivisionByZero);
        }
        let num = self.mul(&rhs.conj());
        let out = Self {
            re: num.re.checked_div(&denom)?,
            im: num.im.checked_div(&denom)?,
        };
        crate::certified!(
            crate::school::complex::check_complex_div(
                &self.re.to_ratio(),
                &self.im.to_ratio(),
                &rhs.re.to_ratio(),
                &rhs.im.to_ratio(),
                &out.re.to_ratio(),
                &out.im.to_ratio(),
            ),
            "complex div failed proved check"
        );
        Ok(out)
    }

    pub fn pow_i32(&self, exp: i32) -> Result<Self, MathError> {
        if exp.unsigned_abs() > 1_000 {
            return Err(MathError::Overflow("complex exponent exceeds 1,000".into()));
        }
        if exp == 0 {
            return Ok(Self::from_real(Rational::one()));
        }
        if exp < 0 {
            let inv = Self::from_real(Rational::one()).div(self)?;
            return inv.pow_i32(-exp);
        }
        let mut base = self.clone();
        let mut acc = Self::from_real(Rational::one());
        let mut e = exp as u32;
        while e > 0 {
            if e & 1 == 1 {
                acc = acc.mul(&base);
            }
            e >>= 1;
            if e > 0 {
                base = base.mul(&base);
            }
        }
        Ok(acc)
    }

    pub fn format_latex(&self) -> String {
        if self.im.is_zero() {
            return self.re.format_latex(false);
        }
        let im_abs = self.im.abs();
        let im_part = if im_abs.is_one() {
            "i".to_string()
        } else {
            format!("{}i", im_abs.format_latex(false))
        };
        if self.re.is_zero() {
            if self.im.is_negative() {
                format!("-{im_part}")
            } else {
                im_part
            }
        } else if self.im.is_negative() {
            format!("{} - {im_part}", self.re.format_latex(false))
        } else {
            format!("{} + {im_part}", self.re.format_latex(false))
        }
    }

    /// Parse strings like `"3 + 4i"`, `"2 - i"`, `"-5i"`, `"i"`, `"1/2 - 3/4i"`, `"2 1/2 + i"`, `"2i + 5"` and
    /// `"1 + (3/4)i"`. Spaces are kept until the parts are found, so a mixed number stays one number.
    pub fn parse(raw: &str) -> Result<Self, MathError> {
        let s = raw.trim().replace('−', "-");
        if s.is_empty() {
            return Err(MathError::ParseError(format!("empty complex number: {raw:?}")));
        }
        if !s.contains('i') {
            return Ok(Self::from_real(Rational::parse(&s)?));
        }
        let (first, second) = parts(&s);
        let imag = |part: &str| -> Option<Result<Rational, MathError>> {
            let compact: String = part.chars().filter(|c| !c.is_whitespace()).collect();
            let coeff = compact.strip_suffix('i')?;
            let coeff = match coeff.strip_suffix(')') {
                Some(inner) => {
                    let (sign, body) = match inner.strip_prefix('-') {
                        Some(rest) => ("-", rest),
                        None => ("", inner.strip_prefix('+').unwrap_or(inner)),
                    };
                    let body = body.strip_prefix('(')?;
                    return Some(parse_imag_coeff(body).map(|r| if sign == "-" { -r } else { r }));
                }
                None => coeff,
            };
            Some(parse_imag_coeff(coeff))
        };
        if second.is_empty() {
            if let Some(im) = imag(first) {
                return Ok(Self::new(Rational::zero(), im?));
            }
        } else if let Some(im) = imag(second) {
            return Ok(Self::new(Rational::parse(first)?, im?));
        } else if let Some(im) = imag(first) {
            let rest = second.strip_prefix('+').unwrap_or(second).trim();
            let re = if let Some(neg) = rest.strip_prefix('-') {
                -Rational::parse(neg.trim())?
            } else {
                Rational::parse(rest)?
            };
            return Ok(Self::new(re, im?));
        }
        Err(MathError::ParseError(format!("invalid complex number: {raw:?}")))
    }

    /// Whether a complex number read by `parse` is written out: no 1 written in front of i, and no part that is 0.
    /// 5 - i, -i and 2i are; 5 - 1i, -1i, 0 + 2i and 3 + 0i are not.
    pub fn written_out(raw: &str) -> bool {
        let s = raw.trim().replace('−', "-");
        let (first, second) = parts(&s);
        let written_out = [first, second].into_iter().filter(|part| !part.is_empty()).all(|part| {
            let compact: String = part.chars().filter(|c| !c.is_whitespace() && !matches!(c, '+' | '-' | '(' | ')')).collect();
            let number = compact.strip_suffix('i').unwrap_or(&compact);
            let one = compact.ends_with('i') && Rational::parse(number).is_ok_and(|q| q.is_one());
            let nothing = !second.is_empty() && Rational::parse(number).is_ok_and(|q| q.is_zero());
            !one && !nothing
        });
        written_out
    }
}

/// The two parts of a complex number as it is written: the sign that joins them is a + or - after the first
/// character whose last non-space character before it ends a number or the i.
fn parts(s: &str) -> (&str, &str) {
    let chars: Vec<(usize, char)> = s.char_indices().collect();
    let mut split_at = None;
    for (n, (idx, c)) in chars.iter().enumerate() {
        if n == 0 || !(*c == '+' || *c == '-') {
            continue;
        }
        let before = chars[..n].iter().rev().map(|(_, c)| *c).find(|c| !c.is_whitespace());
        if matches!(before, Some(b) if b.is_ascii_digit() || b == 'i' || b == ')') {
            split_at = Some(*idx);
        }
    }
    match split_at {
        Some(pos) => (s[..pos].trim(), s[pos..].trim()),
        None => (s, ""),
    }
}

fn parse_imag_coeff(s: &str) -> Result<Rational, MathError> {
    match s {
        "" | "+" => Ok(Rational::one()),
        "-" => Ok(-Rational::one()),
        other => match other.strip_prefix('+') {
            Some(rest) => Rational::parse(rest),
            None => Rational::parse(other),
        },
    }
}

impl fmt::Display for Complex {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        if self.im.is_zero() {
            return write!(f, "{}", self.re);
        }
        let im_abs = self.im.abs();
        let im_part = if im_abs.is_one() {
            "i".to_string()
        } else {
            format!("{im_abs}i")
        };
        if self.re.is_zero() {
            if self.im.is_negative() {
                write!(f, "-{im_part}")
            } else {
                f.write_str(&im_part)
            }
        } else if self.im.is_negative() {
            write!(f, "{} - {im_part}", self.re)
        } else {
            write!(f, "{} + {im_part}", self.re)
        }
    }
}
