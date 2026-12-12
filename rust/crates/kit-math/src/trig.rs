use std::fmt;

use num_bigint::BigInt;
use num_integer::Integer;
use num_traits::ToPrimitive;
use serde::{Deserialize, Serialize};

use crate::{MathError, RadicalSum, Rational};

/// Exact linear combination `rational + pi_coeff * π` over Q.
/// Handles circle circumference/area, sphere/cylinder/cone volume, arc lengths, and exact radians.
#[derive(Clone, PartialEq, Eq, Hash, Debug, Serialize, Deserialize)]
pub struct PiExpr {
    pub rational: Rational,
    pub pi_coeff: Rational,
}

impl PiExpr {
    pub fn pi() -> Self {
        Self {
            rational: Rational::zero(),
            pi_coeff: Rational::one(),
        }
    }

    pub fn from_rational(r: Rational) -> Self {
        Self {
            rational: r,
            pi_coeff: Rational::zero(),
        }
    }

    pub fn pi_multiple(k: Rational) -> Self {
        Self {
            rational: Rational::zero(),
            pi_coeff: k,
        }
    }

    pub fn is_zero(&self) -> bool {
        self.rational.is_zero() && self.pi_coeff.is_zero()
    }

    pub fn as_rational(&self) -> Option<Rational> {
        if self.pi_coeff.is_zero() {
            Some(self.rational.clone())
        } else {
            None
        }
    }

    pub fn add(&self, rhs: &Self) -> Self {
        Self {
            rational: self.rational.clone() + rhs.rational.clone(),
            pi_coeff: self.pi_coeff.clone() + rhs.pi_coeff.clone(),
        }
    }

    pub fn neg(&self) -> Self {
        Self {
            rational: -self.rational.clone(),
            pi_coeff: -self.pi_coeff.clone(),
        }
    }

    pub fn sub(&self, rhs: &Self) -> Self {
        self.add(&rhs.neg())
    }

    pub fn scale(&self, k: &Rational) -> Self {
        Self {
            rational: self.rational.clone() * k.clone(),
            pi_coeff: self.pi_coeff.clone() * k.clone(),
        }
    }

    pub fn div_rational(&self, d: &Rational) -> Result<Self, MathError> {
        Ok(Self {
            rational: self.rational.checked_div(d)?,
            pi_coeff: self.pi_coeff.checked_div(d)?,
        })
    }

    /// Exact ratio of two pure π multiples: `(a*π) / (b*π) = a/b`.
    pub fn div_pi_expr(&self, rhs: &Self) -> Result<Self, MathError> {
        if let Some(q) = rhs.as_rational() {
            return self.div_rational(&q);
        }
        if self.rational.is_zero() && rhs.rational.is_zero() {
            return Ok(Self::from_rational(
                self.pi_coeff.checked_div(&rhs.pi_coeff)?,
            ));
        }
        Err(MathError::DomainError(
            "cannot divide by an expression containing both rational and π terms".into(),
        ))
    }

    /// Convert exact `k * π` radians to exact degrees (`k * 180`).
    pub fn to_degrees(&self) -> Result<Rational, MathError> {
        if !self.rational.is_zero() {
            return Err(MathError::DomainError(
                "angle in radians must be a rational multiple of π for exact degree conversion".into(),
            ));
        }
        Ok(self.pi_coeff.clone() * Rational::from_i64(180))
    }

    /// Convert exact degrees to `d/180 * π` radians.
    pub fn from_degrees(deg: &Rational) -> Result<Self, MathError> {
        let k = deg.checked_div(&Rational::from_i64(180))?;
        Ok(Self::pi_multiple(k))
    }

    pub fn format_latex(&self) -> String {
        if self.pi_coeff.is_zero() {
            return self.rational.format_latex(false);
        }
        let pi_part = format_pi_term_latex(&self.pi_coeff.abs());
        if self.rational.is_zero() {
            if self.pi_coeff.is_negative() {
                format!("-{pi_part}")
            } else {
                pi_part
            }
        } else if self.pi_coeff.is_negative() {
            format!("{} - {pi_part}", self.rational.format_latex(false))
        } else {
            format!("{} + {pi_part}", self.rational.format_latex(false))
        }
    }
}

fn format_pi_term_latex(abs: &Rational) -> String {
    if abs.is_one() {
        "\\pi".to_string()
    } else if abs.is_integer() {
        format!("{}\\pi", abs.numer())
    } else if abs.numer().eq(&BigInt::from(1)) {
        format!("\\frac{{\\pi}}{{{}}}", abs.denom())
    } else {
        format!("\\frac{{{}\\pi}}{{{}}}", abs.numer(), abs.denom())
    }
}

impl fmt::Display for PiExpr {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        if self.pi_coeff.is_zero() {
            return write!(f, "{}", self.rational);
        }
        let abs = self.pi_coeff.abs();
        let pi_part = if abs.is_one() {
            "π".to_string()
        } else if abs.is_integer() {
            format!("{}π", abs.numer())
        } else if abs.numer() == &BigInt::from(1) {
            format!("π/{}", abs.denom())
        } else {
            format!("{}π/{}", abs.numer(), abs.denom())
        };
        if self.rational.is_zero() {
            if self.pi_coeff.is_negative() {
                write!(f, "-{pi_part}")
            } else {
                f.write_str(&pi_part)
            }
        } else if self.pi_coeff.is_negative() {
            write!(f, "{} - {pi_part}", self.rational)
        } else {
            write!(f, "{} + {pi_part}", self.rational)
        }
    }
}

/// Normalize an exact degree measure into `[0, 360)` and verify it is a multiple of 15°.
fn angle_mod_360_step15(deg: &Rational) -> Result<u32, MathError> {
    let step = deg.checked_div(&Rational::from_i64(15))?;
    if !step.is_integer() {
        return Err(MathError::DomainError(format!(
            "exact trig supports multiples of 15° (π/12 rad), got {deg}°"
        )));
    }
    let idx = step.numer().mod_floor(&BigInt::from(24)).to_u32().unwrap();
    Ok(idx * 15)
}

fn sin_q1(deg: u32) -> Result<RadicalSum, MathError> {
    let r2 = RadicalSum::sqrt_rational(&Rational::from_i64(2))?;
    let r3 = RadicalSum::sqrt_rational(&Rational::from_i64(3))?;
    let r6 = RadicalSum::sqrt_rational(&Rational::from_i64(6))?;
    let quarter = RadicalSum::from_rational(Rational::from_ratio(1, 4)?);
    let half = RadicalSum::from_rational(Rational::from_ratio(1, 2)?);
    Ok(match deg {
        0 => RadicalSum::zero(),
        15 => r6.sub(&r2).mul(&quarter)?,
        30 => half,
        45 => r2.mul(&half)?,
        60 => r3.mul(&half)?,
        75 => r6.add(&r2).mul(&quarter)?,
        90 => RadicalSum::from_rational(Rational::one()),
        _ => unreachable!(),
    })
}

pub fn exact_sin_deg(deg: &Rational) -> Result<RadicalSum, MathError> {
    let d = angle_mod_360_step15(deg)?;
    match d {
        0..=90 => sin_q1(d),
        91..=180 => sin_q1(180 - d),
        181..=270 => Ok(sin_q1(d - 180)?.neg()),
        _ => Ok(sin_q1(360 - d)?.neg()),
    }
}

pub fn exact_cos_deg(deg: &Rational) -> Result<RadicalSum, MathError> {
    // Checked on the angle as given, so a refusal names it: cos(36°), not the sin(126°) it is worked out from.
    angle_mod_360_step15(deg)?;
    exact_sin_deg(&(deg.clone() + Rational::from_i64(90)))
}

pub fn exact_tan_deg(deg: &Rational) -> Result<RadicalSum, MathError> {
    let s = exact_sin_deg(deg)?;
    let c = exact_cos_deg(deg)?;
    if c.is_zero() {
        return Err(MathError::DomainError(format!("tan({deg}°) is undefined")));
    }
    s.div(&c)
}

pub fn exact_sec_deg(deg: &Rational) -> Result<RadicalSum, MathError> {
    let c = exact_cos_deg(deg)?;
    if c.is_zero() {
        return Err(MathError::DomainError(format!("sec({deg}°) is undefined")));
    }
    RadicalSum::from_rational(Rational::one()).div(&c)
}

pub fn exact_csc_deg(deg: &Rational) -> Result<RadicalSum, MathError> {
    let s = exact_sin_deg(deg)?;
    if s.is_zero() {
        return Err(MathError::DomainError(format!("csc({deg}°) is undefined")));
    }
    RadicalSum::from_rational(Rational::one()).div(&s)
}

pub fn exact_cot_deg(deg: &Rational) -> Result<RadicalSum, MathError> {
    let s = exact_sin_deg(deg)?;
    let c = exact_cos_deg(deg)?;
    if s.is_zero() {
        return Err(MathError::DomainError(format!("cot({deg}°) is undefined")));
    }
    c.div(&s)
}

/// Exact principal-branch inverse sine in radians (`[-π/2, π/2]`) for multiples of 15°.
pub fn exact_asin_rad(val: &RadicalSum) -> Result<PiExpr, MathError> {
    for step in -6..=6 {
        let d = Rational::from_i64(step * 15);
        if &exact_sin_deg(&d)? == val {
            return PiExpr::from_degrees(&d);
        }
    }
    Err(MathError::DomainError(format!(
        "asin({val}) is not an exact multiple of π/12"
    )))
}

/// Exact principal-branch inverse cosine in radians (`[0, π]`) for multiples of 15°.
pub fn exact_acos_rad(val: &RadicalSum) -> Result<PiExpr, MathError> {
    for step in 0..=12 {
        let d = Rational::from_i64(step * 15);
        if &exact_cos_deg(&d)? == val {
            return PiExpr::from_degrees(&d);
        }
    }
    Err(MathError::DomainError(format!(
        "acos({val}) is not an exact multiple of π/12"
    )))
}

/// Exact principal-branch inverse tangent in radians (`(-π/2, π/2)`) for multiples of 15°.
pub fn exact_atan_rad(val: &RadicalSum) -> Result<PiExpr, MathError> {
    for step in -5..=5 {
        let d = Rational::from_i64(step * 15);
        if &exact_tan_deg(&d)? == val {
            return PiExpr::from_degrees(&d);
        }
    }
    Err(MathError::DomainError(format!(
        "atan({val}) is not an exact multiple of π/12"
    )))
}
