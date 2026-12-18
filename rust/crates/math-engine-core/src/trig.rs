use std::fmt;

use num_bigint::BigInt;
use num_integer::Integer;
use num_traits::ToPrimitive;
use serde::{Deserialize, Serialize};

use crate::{Exact, MathError, RadicalSum, Rational, Value};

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
        } else if self.rational.is_negative() {
            // No minus to open where the term in π is above zero: π − 1, not −1 + π.
            format!("{pi_part} - {}", self.rational.abs().format_latex(false))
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
        } else if self.rational.is_negative() {
            write!(f, "{pi_part} - {}", self.rational.abs())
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
    // All radicands in this table are already square-free.
    Ok(match deg {
        0 => RadicalSum::zero(),
        15 | 75 => RadicalSum {
            terms: [
                (6, Rational::from_ratio(1, 4)?),
                (2, Rational::from_ratio(if deg == 15 { -1 } else { 1 }, 4)?),
            ].into(),
        },
        30 => RadicalSum::from_rational(Rational::from_ratio(1, 2)?),
        45 => RadicalSum { terms: [(2, Rational::from_ratio(1, 2)?)].into() },
        60 => RadicalSum { terms: [(3, Rational::from_ratio(1, 2)?)].into() },
        90 => RadicalSum::from_rational(Rational::one()),
        _ => unreachable!(),
    })
}

fn sine_step15(d: u32) -> Result<RadicalSum, MathError> {
    match d {
        0..=90 => sin_q1(d),
        91..=180 => sin_q1(180 - d),
        181..=270 => Ok(sin_q1(d - 180)?.neg()),
        _ => Ok(sin_q1(360 - d)?.neg()),
    }
}

// Normalize an angle only once, including for ratios and reciprocals.
fn common_angle(name: &str, d: u32, original: &Rational) -> Result<RadicalSum, MathError> {
    let sin = || sine_step15(d);
    let cos = || sine_step15((d + 90) % 360);
    let (top, bottom) = match name {
        "sin" => return sin(),
        "cos" => return cos(),
        "tan" => (sin()?, cos()?),
        "cot" => (cos()?, sin()?),
        "sec" => (RadicalSum::from_rational(Rational::one()), cos()?),
        "csc" => (RadicalSum::from_rational(Rational::one()), sin()?),
        _ => return Err(MathError::TypeError("unknown trigonometric function".into())),
    };
    if bottom.is_zero() {
        return Err(MathError::DomainError(format!("{name}({original}°) is undefined")));
    }
    top.div(&bottom)
}

pub fn exact_sin_deg(deg: &Rational) -> Result<RadicalSum, MathError> {
    sine_step15(angle_mod_360_step15(deg)?)
}

pub fn exact_cos_deg(deg: &Rational) -> Result<RadicalSum, MathError> {
    sine_step15((angle_mod_360_step15(deg)? + 90) % 360)
}

pub fn exact_tan_deg(deg: &Rational) -> Result<RadicalSum, MathError> {
    common_angle("tan", angle_mod_360_step15(deg)?, deg)
}

pub fn exact_sec_deg(deg: &Rational) -> Result<RadicalSum, MathError> {
    common_angle("sec", angle_mod_360_step15(deg)?, deg)
}

pub fn exact_csc_deg(deg: &Rational) -> Result<RadicalSum, MathError> {
    common_angle("csc", angle_mod_360_step15(deg)?, deg)
}

pub fn exact_cot_deg(deg: &Rational) -> Result<RadicalSum, MathError> {
    common_angle("cot", angle_mod_360_step15(deg)?, deg)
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

// Every 3° angle is a multiple of 15° plus one of -36°, -18°, 0°, 18°, 36°.
// Two applications of the half-angle identities then cover the JS special
// angles, at intervals of 3/4°. Use integer ticks throughout to retain signs.
fn ticks(deg: &Rational) -> Result<i64, MathError> {
    // In lowest terms, 4a/(3b) is integral iff b divides 4 and 3 divides a.
    let invalid = || MathError::DomainError(format!("exact trig needs a multiple of 3/4°, got {deg}°"));
    let b = deg.denom().to_i64().filter(|b| matches!(b, 1 | 2 | 4)).ok_or_else(invalid)?;
    let turn = 360 * b;
    let a = match deg.numer().to_i64() {
        Some(n) => n.rem_euclid(turn),
        None => deg.numer().mod_floor(&BigInt::from(turn)).to_i64().unwrap(),
    };
    if a % 3 != 0 {
        return Err(invalid());
    }
    Ok((a / 3) * (4 / b))
}

fn pair(j: i64) -> Result<(Exact, Exact), MathError> {
    let num = |n| Exact::rational(Rational::from_i64(n));
    if j % 4 != 0 {
        let (_, twice) = pair((2 * j) % 480)?;
        let half = Rational::from_ratio(1, 2)?;
        let s = num(1).add(&twice.neg())?.scale(&half)?.root(2)?;
        let c = num(1).add(&twice)?.scale(&half)?.root(2)?;
        return Ok((if j > 240 { s.neg() } else { s }, if (121..360).contains(&j) { c.neg() } else { c }));
    }
    let m = (j / 4 + 2) % 5 - 2;
    let a = (3 * j / 4 - 18 * m).rem_euclid(360) as u32;
    let s = Exact::from_value(&Value::Radical(sine_step15(a)?))?;
    let c = Exact::from_value(&Value::Radical(sine_step15((a + 90) % 360)?))?;
    if m == 0 {
        return Ok((s, c));
    }

    let five = num(5).root(2)?;
    let twice = five.scale(&Rational::from_i64(2))?;
    let (x, y) = if m.abs() == 1 {
        (five.add(&num(-1))?, num(10).add(&twice)?.root(2)?)
    } else {
        (num(10).add(&twice.neg())?.root(2)?, five.add(&num(1))?)
    };
    let x = x.scale(&Rational::from_ratio(m.signum(), 4)?)?;
    let y = y.scale(&Rational::from_ratio(1, 4)?)?;
    Ok((s.mul(&y)?.add(&c.mul(&x)?)?, c.mul(&y)?.add(&s.mul(&x)?.neg())?))
}

pub(crate) fn sin_cos(deg: &Rational) -> Result<(Exact, Exact), MathError> {
    pair(ticks(deg)?)
}

/// The common angles retain the small square-root representation. Use the
/// extended exact arithmetic only for the additional angles.
pub fn special_angle(name: &str, deg: &Rational) -> Result<Value, MathError> {
    let j = ticks(deg)?;
    if j % 20 == 0 {
        let rad = common_angle(name, (j / 20 * 15) as u32, deg)?;
        return Ok(match rad.as_rational() {
            Some(q) => Value::Rational(q),
            None => Value::Radical(rad),
        });
    }
    let (s, c) = pair(j)?;
    let one = Exact::rational(Rational::one());
    Ok(match name {
        "sin" => s,
        "cos" => c,
        "tan" | "cot" if j % 24 == 0 => {
            // For fifths of a half-turn, cos(2θ) lies in Q(√5).
            let (_, twice) = pair(2 * j % 480)?;
            let (a, b) = (one.add(&twice.neg())?, one.add(&twice)?);
            let ratio = if name == "tan" { a.div(&b)? } else { b.div(&a)? };
            let root = ratio.rationalized().root(2)?;
            if j % 240 > 120 {
                root.neg()
            } else {
                root
            }
        }
        "tan" | "cot" if j % 4 == 2 => {
            let (double_s, double_c) = pair(2 * j % 480)?;
            let adjacent = one.add(&double_c)?;
            if name == "tan" { double_s.div(&adjacent)? } else { adjacent.div(&double_s)? }.rationalized()
        }
        "tan" => s.div(&c)?.rationalized(),
        "csc" => one.div(&s)?.rationalized(),
        "sec" => one.div(&c)?.rationalized(),
        "cot" => c.div(&s)?.rationalized(),
        _ => return Err(MathError::TypeError("unknown trigonometric function".into())),
    }
    .into_value())
}

/// A decimal only proposes the nearest candidate on the principal branch.
/// Re-evaluate that angle exactly. A near miss never earns an exact answer.
pub fn inverse_angle(name: &str, val: &Value) -> Result<PiExpr, MathError> {
    let invalid = || MathError::DomainError(format!("{name}({val}) is not a supported exact angle"));
    let (lo, hi) = crate::approx::bounds(val, 16).ok_or_else(invalid)?;
    let v = ((lo + hi) * Rational::from_ratio(1, 2)?).to_f64_approx().ok_or_else(invalid)?;
    let angle = match name {
        "asin" => v.clamp(-1.0, 1.0).asin(),
        "acos" => v.clamp(-1.0, 1.0).acos(),
        "atan" => v.atan(),
        _ => return Err(invalid()),
    };
    let index = (angle.to_degrees() * 4.0 / 3.0).round() as i64;
    let deg = Rational::from_ratio(3 * index, 4)?;
    let candidate = special_angle(&name[1..], &deg)?;
    if !crate::approx::compare(&candidate, val)?.is_eq() {
        return Err(invalid());
    }
    PiExpr::from_degrees(&deg)
}
