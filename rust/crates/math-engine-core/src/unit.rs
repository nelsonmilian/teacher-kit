use std::collections::BTreeMap;
use std::fmt;

use serde::{Deserialize, Serialize};

use crate::{MathError, Rational};

/// What a unit measures, as powers of the base kinds: ft² is length 2, mi/hr is length 1 and time −1.
/// Degrees and radians are kept apart (one turns into the other only by π), and so are the squares of graph paper
/// ("units"), which are no length in particular.
#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug, Default, Serialize, Deserialize)]
pub struct Dim {
    pub length: i32,
    pub time: i32,
    pub mass: i32,
    pub degrees: i32,
    pub radians: i32,
    pub currency: i32,
    pub grid: i32,
}

impl Dim {
    pub const SCALAR: Self = Self { length: 0, time: 0, mass: 0, degrees: 0, radians: 0, currency: 0, grid: 0 };

    pub fn is_scalar(&self) -> bool {
        *self == Self::SCALAR
    }

    fn scaled(self, k: i32) -> Self {
        Self {
            length: self.length * k,
            time: self.time * k,
            mass: self.mass * k,
            degrees: self.degrees * k,
            radians: self.radians * k,
            currency: self.currency * k,
            grid: self.grid * k,
        }
    }

    fn to_dim_vec(self) -> crate::school::measure::DimVec {
        crate::school::measure::DimVec {
            length: self.length,
            time: self.time,
            mass: self.mass,
            degrees: self.degrees,
            radians: self.radians,
            currency: self.currency,
            grid: self.grid,
        }
    }

    fn plus(self, o: Self) -> Self {
        let out = Self {
            length: self.length + o.length,
            time: self.time + o.time,
            mass: self.mass + o.mass,
            degrees: self.degrees + o.degrees,
            radians: self.radians + o.radians,
            currency: self.currency + o.currency,
            grid: self.grid + o.grid,
        };
        crate::certified!(
            crate::school::measure::check_dim_op(
                self.to_dim_vec(),
                o.to_dim_vec(),
                crate::school::measure::DimOp::Mul,
                out.to_dim_vec(),
            ),
            "dimension addition failed proved check"
        );
        out
    }

    pub fn kind_name(&self) -> &'static str {
        let l = Self { length: 1, ..Self::SCALAR };
        match *self {
            d if d == Self::SCALAR => "number",
            d if d == l => "length",
            d if d == l.scaled(2) => "area",
            d if d == l.scaled(3) => "volume",
            d if d == (Self { time: 1, ..Self::SCALAR }) => "time",
            d if d == (Self { mass: 1, ..Self::SCALAR }) => "mass",
            d if d == (Self { degrees: 1, ..Self::SCALAR }) || d == (Self { radians: 1, ..Self::SCALAR }) => "angle",
            d if d == (Self { currency: 1, ..Self::SCALAR }) => "money",
            _ => "compound unit",
        }
    }
}

/// One named unit: what it measures and how many of the kind's base it is, exactly (the foot is 0.3048 m by
/// definition, the pound 453.59237 g, the US gallon 231 cubic inches).
struct Base {
    symbol: &'static str,
    dim: Dim,
    /// In metres, seconds, grams, dollars, degrees or radians, or grid units, to the power the dimension has.
    factor: (i64, i64),
    names: &'static [&'static str],
}

const L1: Dim = Dim { length: 1, ..Dim::SCALAR };
const L2: Dim = Dim { length: 2, ..Dim::SCALAR };
const L3: Dim = Dim { length: 3, ..Dim::SCALAR };
const T1: Dim = Dim { time: 1, ..Dim::SCALAR };
const M1: Dim = Dim { mass: 1, ..Dim::SCALAR };
const DEG: Dim = Dim { degrees: 1, ..Dim::SCALAR };
const RAD: Dim = Dim { radians: 1, ..Dim::SCALAR };
const CUR: Dim = Dim { currency: 1, ..Dim::SCALAR };
const GRID: Dim = Dim { grid: 1, ..Dim::SCALAR };

// US customary volumes in cubic metres: the gallon is 231 in³ = 3.785411784 L.
const GAL: (i64, i64) = (3_785_411_784, 1_000_000_000_000);

const BASES: &[Base] = &[
    Base { symbol: "mm", dim: L1, factor: (1, 1000), names: &["mm", "millimeter", "millimeters", "millimetre", "millimetres"] },
    Base { symbol: "cm", dim: L1, factor: (1, 100), names: &["cm", "centimeter", "centimeters", "centimetre", "centimetres"] },
    Base { symbol: "m", dim: L1, factor: (1, 1), names: &["m", "meter", "meters", "metre", "metres"] },
    Base { symbol: "km", dim: L1, factor: (1000, 1), names: &["km", "kilometer", "kilometers", "kilometre", "kilometres"] },
    Base { symbol: "in", dim: L1, factor: (254, 10_000), names: &["in", "in.", "inch", "inches", "\""] },
    Base { symbol: "ft", dim: L1, factor: (3048, 10_000), names: &["ft", "ft.", "foot", "feet", "'"] },
    Base { symbol: "yd", dim: L1, factor: (9144, 10_000), names: &["yd", "yd.", "yard", "yards"] },
    Base { symbol: "mi", dim: L1, factor: (1_609_344, 1000), names: &["mi", "mi.", "mile", "miles"] },
    Base { symbol: "unit", dim: GRID, factor: (1, 1), names: &["unit", "units"] },
    Base { symbol: "s", dim: T1, factor: (1, 1), names: &["s", "sec", "secs", "second", "seconds"] },
    Base { symbol: "min", dim: T1, factor: (60, 1), names: &["min", "mins", "minute", "minutes"] },
    Base { symbol: "hr", dim: T1, factor: (3600, 1), names: &["h", "hr", "hrs", "hour", "hours"] },
    Base { symbol: "day", dim: T1, factor: (86_400, 1), names: &["day", "days"] },
    Base { symbol: "week", dim: T1, factor: (604_800, 1), names: &["wk", "wks", "week", "weeks"] },
    Base { symbol: "mg", dim: M1, factor: (1, 1000), names: &["mg", "milligram", "milligrams"] },
    Base { symbol: "g", dim: M1, factor: (1, 1), names: &["g", "gram", "grams"] },
    Base { symbol: "kg", dim: M1, factor: (1000, 1), names: &["kg", "kilogram", "kilograms"] },
    Base { symbol: "oz", dim: M1, factor: (45_359_237, 1_600_000), names: &["oz", "ounce", "ounces"] },
    Base { symbol: "lb", dim: M1, factor: (45_359_237, 100_000), names: &["lb", "lbs", "pound", "pounds"] },
    Base { symbol: "ton", dim: M1, factor: (90_718_474, 100), names: &["ton", "tons"] },
    Base { symbol: "°", dim: DEG, factor: (1, 1), names: &["°", "deg", "degree", "degrees", "\\circ", "^\\circ"] },
    Base { symbol: "rad", dim: RAD, factor: (1, 1), names: &["rad", "radian", "radians"] },
    Base { symbol: "$", dim: CUR, factor: (1, 1), names: &["$", "usd", "dollar", "dollars"] },
    Base { symbol: "¢", dim: CUR, factor: (1, 100), names: &["¢", "cent", "cents"] },
    Base { symbol: "mL", dim: L3, factor: (1, 1_000_000), names: &["ml", "milliliter", "milliliters", "millilitre", "millilitres"] },
    Base { symbol: "L", dim: L3, factor: (1, 1000), names: &["l", "liter", "liters", "litre", "litres"] },
    Base { symbol: "gal", dim: L3, factor: GAL, names: &["gal", "gallon", "gallons"] },
    Base { symbol: "qt", dim: L3, factor: (GAL.0, GAL.1 * 4), names: &["qt", "quart", "quarts"] },
    Base { symbol: "pt", dim: L3, factor: (GAL.0, GAL.1 * 8), names: &["pt", "pint", "pints"] },
    Base { symbol: "cup", dim: L3, factor: (GAL.0, GAL.1 * 16), names: &["cup", "cups"] },
    Base { symbol: "fl oz", dim: L3, factor: (GAL.0, GAL.1 * 128), names: &["fl oz", "fl. oz.", "fluid ounce", "fluid ounces"] },
    Base { symbol: "tbsp", dim: L3, factor: (GAL.0, GAL.1 * 256), names: &["tbsp", "tablespoon", "tablespoons"] },
    Base { symbol: "tsp", dim: L3, factor: (GAL.0, GAL.1 * 768), names: &["tsp", "teaspoon", "teaspoons"] },
    Base { symbol: "acre", dim: L2, factor: (40_468_564_224, 10_000_000), names: &["acre", "acres"] },
    Base { symbol: "ha", dim: L2, factor: (10_000, 1), names: &["ha", "hectare", "hectares"] },
];

/// Rates written as one word.
const RATES: &[(&str, &str)] = &[("mph", "mi/hr"), ("kph", "km/hr"), ("km/h", "km/hr"), ("fps", "ft/s"), ("rpm", "")];

fn base(symbol: &str) -> &'static Base {
    BASES.iter().find(|b| b.symbol == symbol).expect("a unit symbol from BASES")
}

fn lookup(word: &str) -> Option<&'static Base> {
    let lower = word.to_lowercase();
    BASES.iter().find(|b| b.names.iter().any(|n| *n == lower || *n == word))
}

/// A unit: named units, each to a power, such as ft² or mi·hr⁻¹. The empty unit is a plain number.
#[derive(Clone, PartialEq, Eq, Hash, Debug, Serialize, Deserialize)]
pub struct Unit {
    pub parts: BTreeMap<String, i32>,
}

impl Unit {
    pub fn scalar() -> Self {
        Self { parts: BTreeMap::new() }
    }

    pub fn is_scalar(&self) -> bool {
        self.parts.is_empty()
    }

    pub fn dim(&self) -> Dim {
        self.parts
            .iter()
            .fold(Dim::SCALAR, |acc, (sym, p)| acc.plus(base(sym).dim.scaled(*p)))
    }

    /// The single named unit this is, to the first power, if it is one: "$", "ft".
    pub fn single(&self) -> Option<&str> {
        match self.parts.iter().next() {
            Some((sym, 1)) if self.parts.len() == 1 => Some(sym.as_str()),
            _ => None,
        }
    }

    /// Read a unit as a pack or a check writes it: ft, feet, sq ft, square feet, ft^2, ft², cu in, cubic inches,
    /// mi/hr, miles per hour, mph, $/lb, dollars per pound, m/s^2.
    pub fn parse(raw: &str) -> Result<Self, MathError> {
        Self::parse_scaled(raw).map(|(unit, _)| unit)
    }

    /// Read a unit together with the exact scale factor from any mixed compound bases:
    /// `ft*in` is `(sq ft, 1/12)`, `ft/in` is `(scalar, 12)`, `cu m/L` is `(scalar, 1000)`.
    pub fn parse_scaled(raw: &str) -> Result<(Self, Rational), MathError> {
        let unknown = || MathError::ParseError(format!("unknown unit: {raw:?}"));
        let s = raw.trim();
        if s.is_empty() {
            return Ok((Self::scalar(), Rational::one()));
        }
        if let Some((_, as_rate)) = RATES.iter().find(|(w, _)| w.eq_ignore_ascii_case(s)) {
            if as_rate.is_empty() {
                return Err(unknown());
            }
            return Self::parse_scaled(as_rate);
        }
        let lowered = s.replace(" per ", "/").replace(" a ", "/");
        let mut sides = lowered.split('/');
        let top = sides.next().unwrap_or("");
        let (mut unit, mut scale) = if top.trim() == "1" {
            (Self::scalar(), Rational::one())
        } else {
            Self::parse_product_scaled(top).ok_or_else(unknown)?
        };
        for bottom in sides {
            let (below, below_scale) = Self::parse_product_scaled(bottom).ok_or_else(unknown)?;
            let (combined, k) = unit.combine(&below, -1);
            unit = combined;
            scale = scale.checked_div(&below_scale)? * k;
        }
        Ok((unit, scale))
    }

    /// ft, sq ft, square feet, ft^2, ft², cubic inches, ft·lb, ft*lb, sq ft*in, ft*in^2.
    fn parse_product_scaled(text: &str) -> Option<(Self, Rational)> {
        let text = text.trim();
        if text.is_empty() {
            return None;
        }
        if let Some(b) = lookup(text) {
            return Some((Self::from_base(b.symbol, 1), Rational::one()));
        }
        if text.contains(['·', '*', '⋅']) {
            let mut acc = Self::scalar();
            let mut scale = Rational::one();
            for piece in text.split(['·', '*', '⋅']) {
                let (part, part_scale) = Self::parse_product_scaled(piece)?;
                let (combined, k) = acc.combine(&part, 1);
                acc = combined;
                scale = scale * part_scale * k;
            }
            return Some((acc, scale));
        }
        if let Some((_, as_rate)) = RATES.iter().find(|(w, _)| w.eq_ignore_ascii_case(text)) {
            if as_rate.is_empty() {
                return None;
            }
            return Self::parse_scaled(as_rate).ok();
        }
        for (prefix, power) in [("sq ", 2), ("sq. ", 2), ("square ", 2), ("cu ", 3), ("cu. ", 3), ("cubic ", 3)] {
            if let Some(rest) = text.strip_prefix(prefix).or_else(|| {
                text.to_lowercase().starts_with(prefix).then(|| &text[prefix.len()..])
            }) {
                let (inner, inner_scale) = Self::parse_product_scaled(rest)?;
                let scale = inner_scale.pow_i32(power).ok()?;
                return Some((inner.pow(power).ok()?, scale));
            }
        }
        for (suffix, power) in [("²", 2), ("³", 3), ("^2", 2), ("^3", 3), ("^{2}", 2), ("^{3}", 3)] {
            if let Some(rest) = text.strip_suffix(suffix) {
                let (inner, inner_scale) = Self::parse_product_scaled(rest)?;
                let scale = inner_scale.pow_i32(power).ok()?;
                return Some((inner.pow(power).ok()?, scale));
            }
        }
        None
    }

    fn from_base(symbol: &str, power: i32) -> Self {
        let mut parts = BTreeMap::new();
        parts.insert(symbol.to_string(), power);
        Self { parts }
    }

    /// How many of the kinds' bases one of this unit is: one ft² is 0.09290304 m².
    pub fn factor(&self) -> Result<Rational, MathError> {
        let mut out = Rational::one();
        for (sym, p) in &self.parts {
            let (n, d) = base(sym).factor;
            out = out * Rational::from_ratio(n, d)?.pow_i32(*p)?;
        }
        Ok(out)
    }

    /// Self times `other` to the power `sign` (1 to multiply, −1 to divide), and the number the amount has to be
    /// multiplied by. A named unit of `other` that measures what one of self's measures is first turned into self's:
    /// ft times in is ft², the inches turned into feet; L times mL is L².
    pub fn combine(&self, other: &Self, sign: i32) -> (Self, Rational) {
        let d1 = self.dim();
        let d2 = other.dim();
        let mut parts = self.parts.clone();
        let mut scale = Rational::one();
        for (sym, p) in &other.parts {
            let b = base(sym);
            let target = parts
                .keys()
                .find(|mine| *mine != sym && base(mine).dim == b.dim)
                .cloned();
            let into = target.unwrap_or_else(|| sym.clone());
            if into != *sym {
                let (fn_, fd) = b.factor;
                let (tn, td) = base(&into).factor;
                let ratio = Rational::from_ratio(fn_, fd)
                    .and_then(|f| f.checked_div(&Rational::from_ratio(tn, td)?))
                    .and_then(|r| r.pow_i32(p * sign))
                    .expect("unit factors are positive");
                scale = scale * ratio;
            }
            *parts.entry(into).or_insert(0) += p * sign;
        }
        parts.retain(|_, p| *p != 0);
        // Different bases with the same physical dimension (such as m^3 and L, or acre and sq ft)
        // cancel completely when their net length power is zero.
        if parts.keys().any(|sym| base(sym).dim.length != 0) {
            let net_length: i32 = parts.iter().map(|(sym, p)| base(sym).dim.length * *p).sum();
            if net_length == 0 {
                for (sym, p) in &parts {
                    let b = base(sym);
                    if b.dim.length != 0 {
                        let (n, d) = b.factor;
                        let f = Rational::from_ratio(n, d)
                            .and_then(|r| r.pow_i32(*p))
                            .expect("unit factors are positive");
                        scale = scale * f;
                    }
                }
                parts.retain(|sym, _| base(sym).dim.length == 0);
            }
        }
        let out = Self { parts };
        if sign == 1 || sign == -1 {
            let op = if sign == 1 {
                crate::school::measure::DimOp::Mul
            } else {
                crate::school::measure::DimOp::Div
            };
            crate::certified!(
                crate::school::measure::check_dim_op(
                    d1.to_dim_vec(),
                    d2.to_dim_vec(),
                    op,
                    out.dim().to_dim_vec(),
                ),
                "unit combine dimension check failed proved check"
            );
        }
        (out, scale)
    }

    pub fn pow(&self, exp: i32) -> Result<Self, MathError> {
        let mut parts = BTreeMap::new();
        if exp != 0 {
            for (sym, p) in &self.parts {
                let q = p.checked_mul(exp).filter(|q| q.abs() <= 12).ok_or_else(|| {
                    MathError::Overflow("a unit to a power past 12 is not a unit of school math".into())
                })?;
                parts.insert(sym.clone(), q);
            }
        }
        let out = Self { parts };
        // A power is the unit's dimension added in, or taken out, once a time, each step by the proved dimension
        // check, and what that comes to is the power's dimension.
        let step = if exp < 0 { self.dim().scaled(-1) } else { self.dim() };
        let mut at = Dim::SCALAR;
        for _ in 0..exp.unsigned_abs() {
            at = at.plus(step);
        }
        let got = out.dim().to_dim_vec();
        crate::certified!(
            crate::school::measure::check_dim_op(at.to_dim_vec(), got, crate::school::measure::DimOp::Same, got),
            "unit power dimension failed proved check"
        );
        Ok(out)
    }

    /// The square root of a unit whose every power is even: sq ft is ft.
    pub fn sqrt(&self) -> Result<Self, MathError> {
        let mut parts = BTreeMap::new();
        for (sym, p) in &self.parts {
            if p % 2 != 0 {
                return Err(MathError::DomainError(format!("{self} has no square root")));
            }
            parts.insert(sym.clone(), p / 2);
        }
        let out = Self { parts };
        // The root times itself is the unit.
        let root = out.dim().to_dim_vec();
        crate::certified!(
            crate::school::measure::check_dim_op(root, root, crate::school::measure::DimOp::Mul, self.dim().to_dim_vec()),
            "unit square root dimension failed proved check"
        );
        Ok(out)
    }

    /// The number an amount in self is multiplied by to be in `target`: 12 for ft into in. Refused where the two do
    /// not measure the same thing.
    pub fn conversion_to(&self, target: &Self, op: &str) -> Result<Rational, MathError> {
        let d1 = self.dim();
        let d2 = target.dim();
        if d1 != d2 {
            return Err(MathError::DimensionMismatch {
                op: op.to_string(),
                left: self.to_string(),
                right: target.to_string(),
            });
        }
        crate::certified!(
            crate::school::measure::check_dim_op(
                d1.to_dim_vec(),
                d2.to_dim_vec(),
                crate::school::measure::DimOp::Same,
                d1.to_dim_vec(),
            ),
            "compatible dimension check failed proved check"
        );
        let from = self.factor()?;
        let to = target.factor()?;
        let factor = from.checked_div(&to)?;
        crate::certified!(
            crate::school::measure::check_unit_convert(
                &Rational::one().to_ratio(),
                &from.to_ratio(),
                &to.to_ratio(),
                &factor.to_ratio(),
            ),
            "unit conversion factor failed proved check"
        );
        Ok(factor)
    }

    /// Kept for callers that only test: whether the two measure the same thing.
    pub fn check_compatible(&self, other: &Self, op: &str) -> Result<(), MathError> {
        self.conversion_to(other, op).map(|_| ())
    }
}

impl fmt::Display for Unit {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        if self.parts.is_empty() {
            return Ok(());
        }
        if self.parts.len() == 1 {
            let (sym, p) = self.parts.iter().next().unwrap();
            if base(sym).dim == L1 || base(sym).dim == GRID {
                match p {
                    2 => return write!(f, "sq {sym}"),
                    3 => return write!(f, "cu {sym}"),
                    _ => {}
                }
            }
        }
        let term = |sym: &str, p: i32| if p == 1 { sym.to_string() } else { format!("{sym}^{p}") };
        let top: Vec<String> = self.parts.iter().filter(|(_, p)| **p > 0).map(|(s, p)| term(s, *p)).collect();
        let bottom: Vec<String> = self.parts.iter().filter(|(_, p)| **p < 0).map(|(s, p)| term(s, -*p)).collect();
        let top = if top.is_empty() { "1".to_string() } else { top.join("·") };
        if bottom.is_empty() {
            f.write_str(&top)
        } else {
            write!(f, "{top}/{}", bottom.join("·"))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn u(s: &str) -> Unit {
        Unit::parse(s).unwrap()
    }

    #[test]
    fn reads_the_ways_a_unit_is_written() {
        assert_eq!(u("square feet"), u("sq ft"));
        assert_eq!(u("ft^2"), u("ft²"));
        assert_eq!(u("cubic inches").to_string(), "cu in");
        assert_eq!(u("mph"), u("mi/hr"));
        assert_eq!(u("miles per hour").to_string(), "mi/hr");
        assert_eq!(u("dollars per pound").to_string(), "$/lb");
        assert_eq!(u("m/s^2").to_string(), "m/s^2");
        assert!(Unit::parse("cookies").is_err());
    }

    #[test]
    fn converts_exactly_and_refuses_what_measures_something_else() {
        assert_eq!(u("ft").conversion_to(&u("in"), "x").unwrap(), Rational::from_i64(12));
        assert_eq!(u("sq yd").conversion_to(&u("sq ft"), "x").unwrap(), Rational::from_i64(9));
        assert_eq!(u("gal").conversion_to(&u("qt"), "x").unwrap(), Rational::from_i64(4));
        assert_eq!(u("cu ft").conversion_to(&u("gal"), "x").unwrap().to_string(), "576/77");
        assert_eq!(u("hr").conversion_to(&u("min"), "x").unwrap(), Rational::from_i64(60));
        assert!(u("sq ft").conversion_to(&u("cu ft"), "add").is_err());
        assert!(u("°").conversion_to(&u("rad"), "add").is_err());
        assert!(u("units").conversion_to(&u("ft"), "add").is_err());
    }

    #[test]
    fn combines_powers_and_prints_them() {
        let (hr2, k) = u("hr").combine(&u("hr"), 1);
        assert_eq!(hr2.to_string(), "hr^2");
        assert!(k.is_one());
        let (rate, _) = u("mi").combine(&u("hr"), -1);
        assert_eq!(rate.to_string(), "mi/hr");
        let (per_hr, _) = Unit::scalar().combine(&u("hr"), -1);
        assert_eq!(per_hr.to_string(), "1/hr");
        let (area, k) = u("ft").combine(&u("in"), 1);
        assert_eq!(area.to_string(), "sq ft");
        assert_eq!(k, Rational::from_ratio(1, 12).unwrap());
        assert_eq!(u("sq ft").pow(6).unwrap().to_string(), "ft^12");
        assert!(u("sq ft").pow(64).is_err());
        assert_eq!(u("sq ft").sqrt().unwrap(), u("ft"));
    }

    #[test]
    fn normalizes_dimensionless_ratios_across_bases() {
        let (unit, k) = u("cu m").combine(&u("L"), -1);
        assert!(unit.is_scalar(), "expected scalar, got {unit}");
        assert_eq!(k, Rational::from_i64(1000));

        let (unit, k) = u("L").combine(&u("cu m"), -1);
        assert!(unit.is_scalar(), "expected scalar, got {unit}");
        assert_eq!(k, Rational::from_ratio(1, 1000).unwrap());

        let (unit, k) = u("acre").combine(&u("sq ft"), -1);
        assert!(unit.is_scalar(), "expected scalar, got {unit}");
        assert_eq!(k, Rational::from_i64(43_560));

        let (unit, k) = u("sq ft").combine(&u("acre"), -1);
        assert!(unit.is_scalar(), "expected scalar, got {unit}");
        assert_eq!(k, Rational::from_ratio(1, 43_560).unwrap());

        let (unit, k) = u("ha").combine(&u("sq m"), -1);
        assert!(unit.is_scalar(), "expected scalar, got {unit}");
        assert_eq!(k, Rational::from_i64(10_000));

        let (unit, k) = u("gal").combine(&u("cu in"), -1);
        assert!(unit.is_scalar(), "expected scalar, got {unit}");
        assert_eq!(k, Rational::from_i64(231));

        let (unit, k) = u("cu ft").combine(&u("gal"), -1);
        assert!(unit.is_scalar(), "expected scalar, got {unit}");
        assert_eq!(k, Rational::from_ratio(576, 77).unwrap());

        let (unit, k) = u("mL").combine(&u("cu cm"), -1);
        assert!(unit.is_scalar(), "expected scalar, got {unit}");
        assert_eq!(k, Rational::one());

        let (unit, k) = u("cu m/min").combine(&u("L/s"), -1);
        assert!(unit.is_scalar(), "expected scalar, got {unit}");
        assert_eq!(k, Rational::from_ratio(50, 3).unwrap());

        let (unit, k) = u("gal/min").combine(&u("cu in/s"), -1);
        assert!(unit.is_scalar(), "expected scalar, got {unit}");
        assert_eq!(k, Rational::from_ratio(77, 20).unwrap());

        let (unit, k) = u("cu m/hr").combine(&u("L"), -1);
        assert_eq!(unit.to_string(), "1/hr");
        assert_eq!(k, Rational::from_i64(1000));

        let (unit, k) = u("mi/hr").combine(&u("ft/s"), -1);
        assert!(unit.is_scalar(), "expected scalar, got {unit}");
        assert_eq!(k, Rational::from_ratio(22, 15).unwrap());
    }

    #[test]
    fn parses_compound_products_with_prefixes_and_powers() {
        assert_eq!(u("sq ft*in"), u("cu ft"));
        assert_eq!(u("ft*in^2"), u("cu ft"));
        assert_eq!(u("ft*s^2").to_string(), "ft·s^2");
        assert!(u("cu m/L").is_scalar());
        assert!(u("acre/sq ft").is_scalar());
        assert!(u("ft/in").is_scalar());
    }
}
