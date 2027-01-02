use std::fmt;

use serde::{Deserialize, Serialize};

use crate::{
    Complex, Exact, Interval, MathError, Matrix, PiExpr, Point, Poly, RadicalSum, Rational, Unit, Vector2,
};

/// How a verified answer is formatted on the worksheet and answer key.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ShowAs {
    Integer,
    Fraction,
    Mixed,
    Decimal,
    Money,
    Percent,
    Scientific,
    Repeating,
    Text,
    Math,
    Set,
}

/// Strongly typed runtime value for the Teacher Kit math engine.
#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[serde(tag = "kind", content = "value", rename_all = "snake_case")]
pub enum Value {
    Rational(Rational),
    Quantity { amount: Rational, unit: Unit },
    Radical(RadicalSum),
    Complex(Complex),
    Pi(PiExpr),
    Exact(Exact),
    RealRoot(Box<crate::RealRoot>),
    Poly(Poly),
    Multi(crate::Sparse),
    Fraction(Box<crate::Fraction>),
    Algebraic(Box<crate::Algebraic>),
    Comparison(crate::Comparison),
    Factored(crate::Factored),
    Matrix(Matrix),
    Interval(Interval),
    Region(crate::Region),
    Structured(Box<crate::Structured>),
    Function(crate::Function),
    Point(Point),
    Coordinates(crate::Coordinates),
    Vector(Vector2),
    Bool(bool),
    Text(String),
    /// A claim proved by a decision procedure (a literal string is never a proof).
    Verdict(String),
    Written(crate::Writing),
    Formula(String),
    /// Only the named fields of a computed result can be selected.
    Record(std::collections::BTreeMap<String, Value>),
    /// An intermediate, immutable receiver, never executable code or a worksheet key.
    Model { name: String, args: Vec<Value> },
    List(Vec<Value>),
    Set(Vec<Value>),
    Tuple(Vec<Value>),
}

impl Value {
    pub fn is_real_number(&self) -> bool {
        matches!(self, Self::Rational(_) | Self::Radical(_) | Self::Pi(_) | Self::RealRoot(_))
            || matches!(self, Self::Exact(x) if x.is_real())
    }

    pub fn is_number(&self) -> bool {
        self.is_real_number() || matches!(self, Self::Complex(_) | Self::Exact(_))
    }

    pub fn type_name(&self) -> &'static str {
        match self {
            Value::Rational(_) => "rational",
            Value::Quantity { .. } => "quantity",
            Value::Radical(_) => "radical",
            Value::Complex(_) => "complex",
            Value::Exact(_) => "exact",
            Value::RealRoot(_) => "real_root",
            Value::Pi(_) => "pi_expr",
            Value::Poly(_) | Value::Multi(_) => "polynomial",
            Value::Algebraic(_) => "expression with exact coefficients",
            Value::Fraction(_) => "rational expression",
            Value::Comparison(_) => "equation or inequality",
            Value::Factored(_) => "factored polynomial",
            Value::Matrix(_) => "matrix",
            Value::Interval(_) => "interval",
            Value::Region(_)=>"region",
            Value::Structured(_)=>"structured",
            Value::Function(_)=>"function",
            Value::Point(_) => "point",
            Value::Coordinates(c) => if c.vector { "vector" } else { "point" },
            Value::Vector(_) => "vector",
            Value::Bool(_) => "bool",
            Value::Text(_) => "text",
            Value::Verdict(_) => "verdict",
            Value::Written(_) => "written",
            Value::Formula(_) => "formula",
            Value::Record(_) => "record",
            Value::Model { .. } => "model",
            Value::List(_) => "list",
            Value::Set(_) => "set",
            Value::Tuple(_) => "tuple",
        }
    }

    /// Whether the answer is math, with a letter, a root or π in it, which the key has to typeset.
    pub fn is_math(&self) -> bool {
        match self {
            Value::Radical(r) => r.as_rational().is_none(),
            Value::Pi(p) => p.as_rational().is_none(),
            Value::Complex(c) => !c.is_real(),
            Value::Structured(s)=>s.math(),
            Value::Exact(_) | Value::RealRoot(_) | Value::Formula(_) => true,
            Value::Function(_) | Value::Region(_) | Value::Multi(_) | Value::Fraction(_) | Value::Algebraic(_) | Value::Comparison(_) | Value::Factored(_) => true,
            Value::Poly(p) => p.degree().unwrap_or(0) > 0,
            Value::List(items) | Value::Set(items) | Value::Tuple(items) => items.iter().any(Value::is_math),
            _ => false,
        }
    }

    /// How big this value is to work with: the bits of its largest number, and for a polynomial its degree as well.
    /// The evaluator refuses a step that makes a value past `MAX_BITS`, so no check can run for long.
    pub fn size_bits(&self) -> u64 {
        let many = |rs: &mut dyn Iterator<Item = &Rational>| rs.map(Rational::bits).max().unwrap_or(0);
        match self {
            Value::Rational(r) => r.bits(),
            Value::Quantity { amount, .. } => amount.bits(),
            Value::Radical(rad) => many(&mut rad.terms.values()).saturating_add(64),
            Value::Complex(c) => c.re.bits().max(c.im.bits()),
            Value::Exact(x) => x.size_bits(),
            Value::RealRoot(r) => r.size_bits(),
            Value::Pi(p) => p.rational.bits().max(p.pi_coeff.bits()),
            Value::Multi(p)=>p.bits(),
            Value::Algebraic(f)=>f.bits(),
            Value::Fraction(f)=>f.bits(),
            Value::Comparison(c)=>c.left.bits().max(c.right.bits()),
            Value::Factored(p)=>p.bits(),
            Value::Poly(p) => many(&mut p.coeffs.iter()).saturating_add(p.coeffs.len() as u64 * 64),
            Value::Matrix(m) => many(&mut m.data.iter().flatten()),
            Value::Structured(s)=>s.size_bits(),
            Value::Function(f)=>f.size_bits(),
            Value::Region(s)=>s.size_bits(),
            Value::Interval(iv) => many(&mut iv.low.iter().chain(iv.high.iter())),
            Value::Point(pt) => pt.x.bits().max(pt.y.bits()),
            Value::Coordinates(c) => c.parts.iter().map(Rational::bits).max().unwrap_or(0),
            Value::Vector(v) => v.dx.bits().max(v.dy.bits()),
            Value::Bool(_) => 1,
            Value::Written(w) => w.bits(),
            Value::Text(s) | Value::Formula(s) | Value::Verdict(s) => s.len() as u64,
            Value::Record(fields) => fields.values().map(Value::size_bits).max().unwrap_or(0).saturating_add(fields.len() as u64),
            Value::Model { args, .. } => args.iter().map(Value::size_bits).max().unwrap_or(0).saturating_add(args.len() as u64),
            Value::List(items) | Value::Set(items) | Value::Tuple(items) => {
                items.iter().map(Value::size_bits).max().unwrap_or(0).saturating_add(items.len() as u64)
            }
        }
    }

    pub fn as_rational(&self) -> Option<&Rational> {
        match self {
            Value::Rational(r) => Some(r),
            _ => None,
        }
    }

    pub fn uses_symbolic_trig(&self) -> bool {
        match self {
            Value::Function(f) => {
                matches!(
                    f.op.as_str(),
                    "sin" | "cos" | "tan" | "sec" | "csc" | "cot" | "asin" | "acos" | "atan"
                ) || f.args.iter().any(Value::uses_symbolic_trig)
            }
            Value::Structured(s) => match s.as_ref() {
                crate::Structured::Equation { left, right, .. } => {
                    left.uses_symbolic_trig() || right.uses_symbolic_trig()
                }
                crate::Structured::Inequality { left, right, .. } => {
                    left.uses_symbolic_trig() || right.uses_symbolic_trig()
                }
                crate::Structured::Periodic { series } => series.is_radians(),
                crate::Structured::Equivalent { whole }
                | crate::Structured::Primitive { whole, .. } => whole.uses_symbolic_trig(),
                crate::Structured::ExactPoint { x, y } => {
                    x.uses_symbolic_trig() || y.uses_symbolic_trig()
                }
                crate::Structured::ExactVector { parts }
                | crate::Structured::Parametric { parts, .. }
                | crate::Structured::Sequence { items: parts, .. } => {
                    parts.iter().any(Value::uses_symbolic_trig)
                }
                _ => false,
            },
            Value::List(xs) | Value::Tuple(xs) | Value::Set(xs) => {
                xs.iter().any(Value::uses_symbolic_trig)
            }
            _ => false,
        }
    }

    pub fn conditions(&self) -> Vec<String> {
        let mut out = Vec::new();
        let mut push = |s: String| {
            if !s.is_empty() && !out.contains(&s) {
                out.push(s);
            }
        };
        collect_conditions(self, &mut push);
        out
    }

    pub fn to_latex(&self, show_as: Option<ShowAs>) -> Option<String> {
        match self {
            Value::Rational(r) => Some(r.format_latex(show_as == Some(ShowAs::Mixed))),
            Value::Quantity { amount, .. } => {
                Some(amount.format_latex(show_as == Some(ShowAs::Mixed)))
            }
            Value::Radical(rad) => Some(rad.format_latex()),
            Value::Complex(c) => Some(c.format_latex()),
            Value::Pi(p) => Some(p.format_latex()),
            Value::Exact(x) => Some(x.format_latex()),
            Value::RealRoot(r) => Some(r.format(true)),
            Value::Structured(s)=>Some(s.format(true)),
            Value::Function(f)=>Some(f.format()),
            Value::Region(s)=>Some(s.format(true)),
            Value::Poly(p) => Some(p.format_latex()),
            Value::Multi(p)=>Some(p.format(true)),
            Value::Algebraic(f)=>Some(f.format()),
            Value::Fraction(f) => {
                if f.bottom.degree() == 0 && f.top.degree() == 0 {
                    let p = f.as_polynomial().ok()?;
                    Some(p.coefficient("").format_latex(show_as == Some(ShowAs::Mixed)))
                } else {
                    Some(f.format())
                }
            }
            Value::Comparison(c)=>Some(c.format(true)),
            Value::Factored(p)=>Some(p.format(true)),
            Value::Formula(s) => Some(s.clone()),
            Value::Interval(iv) => Some(iv.format_latex()),
            Value::Point(pt) => Some(pt.format_latex()),
            Value::Coordinates(c) => Some(c.format_latex()),
            Value::Vector(v) => Some(v.format_latex()),
            // A limit that grows past every number is written ∞ or -∞, and in LaTeX \infty.
            Value::Text(t) if matches!(t.as_str(), "∞" | "-∞") => Some(t.replace('∞', r"\infty")),
            Value::Set(items) if items.iter().all(Value::is_number) => self.format_latex(show_as).ok(),
            _ => None,
        }
    }

    /// Convert any quantity (including inside a list, tuple or set) into `expected_unit`,
    /// returning a plain rational (or collection of rationals) in that unit, or an error
    /// if `expected_unit` is unknown or measures a different kind of thing.
    pub fn in_unit(&self, expected_unit: Option<&str>) -> Result<Value, MathError> {
        match self {
            Value::Quantity { amount, unit } => {
                let amount = match expected_unit {
                    Some(u_str) => {
                        let (want, scale) = Unit::parse_scaled(u_str).map_err(|_| {
                            MathError::TypeError(format!(
                                "the check gives {self}, in units, and the answer's unit {u_str:?} is not a unit the \
                                 checker knows. Return a plain number, or write the unit the way the checker reads it"
                            ))
                        })?;
                        let factor = unit.conversion_to(&want, "answer")?.checked_div(&scale)?;
                        amount.clone() * factor
                    }
                    None => amount.clone(),
                };
                Ok(Value::Rational(amount))
            }
            Value::List(items) => Ok(Value::List(
                items.iter().map(|v| v.in_unit(expected_unit)).collect::<Result<_, _>>()?,
            )),
            Value::Tuple(items) => Ok(Value::Tuple(
                items.iter().map(|v| v.in_unit(expected_unit)).collect::<Result<_, _>>()?,
            )),
            Value::Set(items) => Ok(Value::Set(
                items.iter().map(|v| v.in_unit(expected_unit)).collect::<Result<_, _>>()?,
            )),
            other => Ok(other.clone()),
        }
    }

    /// Compare a computed value against a stated pack answer string (with optional `show_as` and expected unit).
    pub fn matches_answer(
        &self,
        stated: &str,
        show_as: Option<ShowAs>,
        expected_unit: Option<&str>,
    ) -> Result<bool, MathError> {
        if matches!(self, Value::Record(_) | Value::Model { .. }) { return Ok(false); }
        if let Value::Quantity { .. } = self {
            // An answer with no unit of its own to be read in may write one after its number: 12 square cm, 1 1/2 cups.
            if expected_unit.is_none() {
                let text = stated.trim();
                let split = text.match_indices(' ').map(|(at, _)| (text[..at].trim(), text[at..].trim())).find(|(amount, unit)| {
                    Rational::parse_written(amount).is_ok() && crate::unit::Unit::parse(unit).is_ok()
                });
                if let Some((amount, unit)) = split {
                    return self.in_unit(Some(unit))?.matches_answer(amount, show_as, None);
                }
            }
            return self.in_unit(expected_unit)?.matches_answer(stated, show_as, None);
        }

        match show_as {
            Some(ShowAs::Text) => {
                let worked = match self {
                    Value::Text(t) => t.clone(),
                    Value::List(_) | Value::Tuple(_) => self.format_as(show_as)?,
                    other => other.to_string(),
                };
                Ok(crate::text::same_text(stated, &worked))
            }
            Some(ShowAs::Set) => match self {
                Value::Set(items) | Value::List(items) | Value::Tuple(items) => {
                    unordered(items, stated, expected_unit)
                }
                Value::Rational(r) => Ok(r.checked_equiv(&Rational::parse_written(stated)?)),
                _ => Ok(false),
            },
            _ => match self {
                Value::Rational(got) => {
                    if let Some(ShowAs::Integer) = show_as {
                        if !got.is_integer() {
                            return Err(MathError::FormatError(format!(
                                "{got} is not an integer"
                            )));
                        }
                    }
                    if let Some(ShowAs::Decimal) = show_as {
                        if !got.is_terminating_decimal() {
                            return Err(MathError::NonTerminatingDecimal(got.format_fraction()));
                        }
                    }
                    // A number is the same number however it is written: 0.5, 1/2, 50% and \frac{1}{2}.
                    let want = Rational::parse_written(stated)?;
                    Ok(got.checked_equiv(&want))
                }
                Value::Radical(got) => {
                    if let Some(q) = got.as_rational() {
                        let want = Rational::parse_written(stated)?;
                        return Ok(q == want);
                    }
                    Ok(crate::exact::matches(self, stated))
                }
                Value::Complex(got) => {
                    if let Ok(want) = Complex::parse(stated) {
                        return Ok(got == &want && Complex::written_out(stated));
                    }
                    Ok(crate::exact::matches(self, stated))
                }
                Value::Exact(_) => Ok(crate::exact::matches(self, stated)),
                Value::RealRoot(r) => {
                    let s = stated.trim();
                    Ok(s == r.format(false) || s == r.format(true))
                }
                Value::Pi(got) => {
                    if let Some(q) = got.as_rational() {
                        if let Ok(want) = Rational::parse_written(stated) {
                            return Ok(q == want);
                        }
                    }
                    Ok(crate::exact::matches(self, stated))
                }
                Value::Poly(p) => Ok(crate::Sparse::from_poly(p).expanded(stated)),
                Value::Multi(p) => Ok(p.expanded(stated)),
                Value::Algebraic(f) => Ok(crate::expression::algebraic_matches(f,stated,true)),
                Value::Fraction(f) => Ok(f.matches(stated)),
            Value::Comparison(c) => Ok(c.matches(stated)),
                Value::Factored(p) => Ok(p.matches(stated)),
                Value::Matrix(m) => Ok(m.matches(stated)),
                Value::Structured(x)=>Ok(x.matches(stated)),
            Value::Function(f)=>Ok(f.matches(stated)),
                Value::Region(s)=>Ok(s.matches(stated)),
                Value::Interval(iv) => {
                    // Words are read as words, set in LaTeX or not: \text{all real numbers}.
                    let words = crate::text::unwrapped(stated, crate::text::WORDS);
                    Ok(iv.format_latex() == stated.trim() || iv.to_string() == stated.trim() || Interval::read(&words).as_ref() == Some(iv))
                }
                Value::Point(_) | Value::Vector(_) | Value::Coordinates(_) => {
                    let c = crate::Coordinates::from_value(self)?;
                    Ok(c.format_latex() == stated.trim() || c.matches(stated))
                }
                Value::Bool(b) => Ok(crate::text::same_text(stated, if *b { "true" } else { "false" })),
                // Math a check writes as text is read as LaTeX sets it, where the answer is math: \geq is \ge.
                Value::Text(t) => Ok(crate::text::same_text(stated, t) || show_as == Some(ShowAs::Math) && crate::text::same_math(stated, t)),
                Value::Verdict(t) => Ok(crate::text::same_text(stated, t)),
                Value::Written(w) => Ok(w.matches(stated)),
                Value::Formula(t) => Ok(crate::logic::logic(t, "matches", &[Value::Text(stated.into())])? == Value::Bool(true)),
                Value::Record(_) | Value::Model { .. } => Ok(false),
                Value::Set(items) => unordered(items, stated, expected_unit),
                Value::List(items) | Value::Tuple(items) => {
                    let each_in_its_place = |parts: Vec<String>| -> Result<bool, MathError> {
                        if parts.len() != items.len() {
                            return Ok(false);
                        }
                        for (item, part) in items.iter().zip(parts) {
                            if !item.matches_answer(&part, None, expected_unit)? {
                                return Ok(false);
                            }
                        }
                        Ok(true)
                    };
                    let spaced = each_in_its_place(answer_items(stated));
                    // Numbers may stand with no room after the comma between them, 1/2,3/4 and
                    // \frac{1}{2},\frac{3}{4}: a comma at the thousands of a number, 1,250, is still no cut.
                    if !matches!(spaced, Ok(true)) && !items.is_empty() && items.iter().all(Value::is_number) {
                        if let Ok(true) = each_in_its_place(split_items(stated, true)) {
                            return Ok(true);
                        }
                    }
                    spaced
                }
                Value::Quantity { .. } => unreachable!(),
            },
        }
    }

    pub fn format_as(&self, show_as: Option<ShowAs>) -> Result<String, MathError> {
        if let Some(text) = self.with_decimals(show_as, false) {
            return Ok(text);
        }
        match self {
            Value::Rational(r) => match show_as {
                Some(ShowAs::Decimal) => r.format_decimal(),
                Some(ShowAs::Mixed) => Ok(r.format_mixed()),
                Some(ShowAs::Percent) => r.format_percent(),
                Some(ShowAs::Money) => r.format_money(),
                Some(ShowAs::Integer) => {
                    if !r.is_integer() {
                        return Err(MathError::FormatError(format!("{r} is not an integer")));
                    }
                    Ok(r.numer().to_string())
                }
                Some(ShowAs::Scientific) => r.format_scientific(false),
                Some(ShowAs::Repeating) => r.format_repeating(false),
                _ => Ok(r.format_fraction()),
            },
            Value::Quantity { amount, unit } => match unit.single() {
                Some("$") if matches!(show_as, None | Some(ShowAs::Money)) => amount.format_money(),
                Some("¢") => Ok(format!("{}¢", Value::Rational(amount.clone()).format_as(show_as)?)),
                Some("°") => Ok(format!("{}°", Value::Rational(amount.clone()).format_as(show_as)?)),
                _ => {
                    let num = Value::Rational(amount.clone()).format_as(show_as)?;
                    if unit.is_scalar() {
                        Ok(num)
                    } else {
                        Ok(format!("{num} {unit}"))
                    }
                }
            },
            Value::Radical(rad) => Ok(rad.to_string()),
            Value::Complex(c) => Ok(c.to_string()),
            Value::Pi(p) => Ok(p.to_string()),
            Value::Exact(x) => Ok(x.to_string()),
            Value::RealRoot(r) => Ok(r.format(false)),
            Value::Poly(p) => Ok(p.to_string()),
            Value::Multi(p)=>Ok(p.format(false)),
            Value::Algebraic(f)=>Ok(f.format()),
            Value::Fraction(f) => {
                if f.bottom.degree() == 0 && f.top.degree() == 0 {
                    let p = f.as_polynomial()?;
                    Value::Rational(p.coefficient("")).format_as(show_as)
                } else {
                    Ok(f.format())
                }
            }
            Value::Comparison(c)=>Ok(c.format(false)),
            Value::Factored(p)=>Ok(p.format(false)),
            Value::Matrix(m) => Ok(m.to_string()),
            Value::Function(f)=>Ok(f.format()),
            Value::Structured(x)=>Ok(x.format(false)),
            Value::Region(s)=>Ok(s.format(false)),
            Value::Interval(iv) => Ok(iv.to_string()),
            Value::Point(pt) => Ok(pt.to_string()),
            Value::Coordinates(c) => Ok(c.to_string()),
            Value::Vector(v) => Ok(v.to_string()),
            Value::Bool(b) => Ok(b.to_string()),
            Value::Written(w) => Ok(w.to_string()),
            Value::Text(t) | Value::Verdict(t) | Value::Formula(t) => Ok(t.clone()),
            Value::Record(_) | Value::Model { .. } => Err(MathError::TypeError(
                "Select a field or method that gives the answer.".into()
            )),
            Value::List(items) | Value::Tuple(items) => {
                let parts: Result<Vec<_>, _> =
                    items.iter().map(|v| v.format_as(show_as)).collect();
                Ok(parts?.join(", "))
            }
            Value::Set(items) if items.is_empty() => Ok("∅".into()),
            Value::Set(items) => {
                let mut items = items.clone();
                if items.iter().all(|v| v.as_rational().is_some()) {
                    items.sort_by(|a, b| a.as_rational().cmp(&b.as_rational()));
                }
                let parts: Vec<String> = items
                    .iter()
                    .map(|v| v.format_as(show_as))
                    .collect::<Result<_, _>>()?;
                Ok(parts.join(", "))
            }
        }
    }

    /// A polynomial or an equation in the decimal form, its numbers that end written as decimals: y = 2.5x + 10.
    fn with_decimals(&self, show_as: Option<ShowAs>, tex: bool) -> Option<String> {
        if show_as != Some(ShowAs::Decimal) {
            return None;
        }
        match self {
            Value::Poly(p) => Some(crate::Sparse::from_poly(p).format_decimal(tex)),
            Value::Multi(p) => Some(p.format_decimal(tex)),
            Value::Fraction(f) if f.bottom.degree() == 0 && f.top.degree() > 0 => {
                f.as_polynomial().ok().map(|p| p.format_decimal(tex))
            }
            Value::Comparison(c) => Some(c.format_decimal(tex)),
            _ => None,
        }
    }

    /// Format a value as LaTeX suitable for insertion inside `\(...\)` math spans.
    pub fn format_latex(&self, show_as: Option<ShowAs>) -> Result<String, MathError> {
        if let Some(text) = self.with_decimals(show_as, true) {
            return Ok(text);
        }
        match self {
            Value::Rational(r) => match show_as {
                Some(ShowAs::Decimal) => r.format_decimal(),
                Some(ShowAs::Percent) => Ok(r.format_percent()?.replace('%', r"\%")),
                Some(ShowAs::Money) => Ok(r.format_money()?.replace('$', r"\$")),
                Some(ShowAs::Integer) => {
                    if !r.is_integer() {
                        return Err(MathError::FormatError(format!("{r} is not an integer")));
                    }
                    Ok(r.numer().to_string())
                }
                Some(ShowAs::Mixed) => {
                    let s = r.format_mixed();
                    Ok(fraction_str_to_latex(&s))
                }
                Some(ShowAs::Scientific) => r.format_scientific(true),
                Some(ShowAs::Repeating) => r.format_repeating(true),
                _ => Ok(fraction_str_to_latex(&r.format_fraction())),
            },
            Value::Quantity { amount, unit } => match unit.single() {
                Some("$") if matches!(show_as, None | Some(ShowAs::Money)) => {
                    Ok(amount.format_money()?.replace('$', r"\$"))
                }
                Some("¢") => Ok(format!(r"{}\text{{¢}}", Value::Rational(amount.clone()).format_latex(show_as)?)),
                Some("°") => Ok(format!(r"{}^\circ", Value::Rational(amount.clone()).format_latex(show_as)?)),
                _ => {
                    let num = Value::Rational(amount.clone()).format_latex(show_as)?;
                    if unit.is_scalar() {
                        Ok(num)
                    } else {
                        Ok(format!(r"{num}\text{{ {unit}}}"))
                    }
                }
            },
            Value::Radical(rad) => Ok(rad.format_latex()),
            Value::Complex(c) => Ok(c.format_latex()),
            Value::Pi(p) => Ok(p.format_latex()),
            Value::Exact(x) => Ok(x.format_latex()),
            Value::RealRoot(r) => Ok(r.format(true)),
            Value::Poly(p) => Ok(p.format_latex()),
            Value::Function(f)=>Ok(f.format()),
            Value::Structured(x)=>Ok(x.format(true)),
            Value::Region(s)=>Ok(s.format(true)),
            Value::Multi(p)=>Ok(p.format(true)),
            Value::Algebraic(f)=>Ok(f.format()),
            Value::Fraction(f) => {
                if f.bottom.degree() == 0 && f.top.degree() == 0 {
                    let p = f.as_polynomial()?;
                    Value::Rational(p.coefficient("")).format_latex(show_as)
                } else {
                    Ok(f.format())
                }
            }
            Value::Comparison(c)=>Ok(c.format(true)),
            Value::Factored(p)=>Ok(p.format(true)),
            Value::Interval(iv) => Ok(iv.format_latex()),
            Value::Point(pt) => Ok(pt.format_latex()),
            Value::Coordinates(c) => Ok(c.format_latex()),
            Value::Vector(v) => Ok(v.format_latex()),
            Value::Set(items) if items.iter().all(Value::is_number) => {
                if items.is_empty() { return Ok(r"\emptyset".into()); }
                let mut values = items.iter().collect::<Vec<_>>();
                if values.iter().all(|v| v.as_rational().is_some()) {
                    values.sort_by(|a, b| a.as_rational().cmp(&b.as_rational()));
                }
                Ok(values.iter().map(|v| v.format_latex(show_as))
                    .collect::<Result<Vec<_>, _>>()?.join(", "))
            }
            // A list is written item by item, as it is in text: \frac{\pi}{6}, \frac{\pi}{3}.
            Value::List(items) | Value::Tuple(items) if !items.is_empty() => Ok(items
                .iter()
                .map(|v| v.format_latex(show_as))
                .collect::<Result<Vec<_>, _>>()?
                .join(", ")),
            _ => self.format_as(show_as),
        }
    }

    pub fn is_math_display(&self) -> bool {
        match self {
            Value::Structured(s)=>s.math(),
            Value::Rational(r) => !r.is_integer(),
            Value::Radical(_)
            | Value::Complex(_)
            | Value::Pi(_)
            | Value::Exact(_)
            | Value::RealRoot(_)
            | Value::Poly(_)
            | Value::Matrix(_)
            | Value::Function(_)
            | Value::Region(_)
            | Value::Interval(_)
            | Value::Multi(_) | Value::Fraction(_) | Value::Algebraic(_) | Value::Comparison(_) | Value::Factored(_)
            | Value::Coordinates(_) | Value::Formula(_) | Value::Vector(_) => true,
            Value::Set(items) => items.iter().all(Value::is_number) && items.iter().any(Value::is_math_display),
            _ => false,
        }
    }

    /// A number or an expression in letters, which a text may set inside other math, bracketed where it has to be:
    /// a factored product before a power is ((x + 2)(x - 2))^2.
    pub fn is_expression_value(&self) -> bool {
        matches!(
            self,
            Value::Rational(_)
                | Value::Radical(_)
                | Value::Complex(_)
                | Value::Pi(_)
                | Value::Exact(_)
                | Value::RealRoot(_)
                | Value::Algebraic(_)
                | Value::Poly(_)
                | Value::Multi(_)
                | Value::Fraction(_)
                | Value::Factored(_)
                | Value::Function(_)
        )
    }
}

pub(crate) fn fraction_str_to_latex(s: &str) -> String {
    let trimmed = s.trim();
    let (neg, rest) = if let Some(r) = trimmed.strip_prefix('-') {
        ("-", r)
    } else {
        ("", trimmed)
    };
    if let Some((whole, frac)) = rest.split_once(' ') {
        if let Some((n, d)) = frac.split_once('/') {
            return format!(r"{neg}{whole}\frac{{{n}}}{{{d}}}");
        }
    }
    if let Some((n, d)) = rest.split_once('/') {
        return format!(r"{neg}\frac{{{n}}}{{{d}}}");
    }
    trimmed.to_string()
}

impl fmt::Display for Value {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Value::Rational(r) => write!(f, "{r}"),
            Value::Quantity { amount, unit } => match unit.single() {
                Some("$") => write!(f, "{}", amount.format_money().unwrap_or_else(|_| format!("${amount}"))),
                Some(sym @ ("¢" | "°")) => write!(f, "{amount}{sym}"),
                _ if unit.is_scalar() => write!(f, "{amount}"),
                _ => write!(f, "{amount} {unit}"),
            },
            Value::Radical(rad) => write!(f, "{rad}"),
            Value::Complex(c) => write!(f, "{c}"),
            Value::Pi(p) => write!(f, "{p}"),
            Value::Exact(x) => write!(f, "{x}"),
            Value::RealRoot(r) => write!(f, "{r}"),
            Value::Poly(p) => write!(f, "{p}"),
            Value::Multi(p)=>write!(f,"{p}"),
            Value::Algebraic(v)=>f.write_str(&v.format()),
            Value::Fraction(v) => {
                if v.bottom.degree() == 0 && v.top.degree() == 0 {
                    if let Ok(p) = v.as_polynomial() {
                        return write!(f, "{}", p.coefficient(""));
                    }
                }
                f.write_str(&v.format())
            }
            Value::Comparison(c)=>f.write_str(&c.format(false)),
            Value::Factored(p)=>f.write_str(&p.format(false)),
            Value::Matrix(m) => write!(f, "{m}"),
            Value::Structured(v)=>f.write_str(&v.format(false)),
            Value::Function(v)=>f.write_str(&v.format()),
            Value::Region(s)=>f.write_str(&s.format(false)),
            Value::Interval(iv) => write!(f, "{iv}"),
            Value::Point(pt) => write!(f, "{pt}"),
            Value::Coordinates(c) => write!(f, "{c}"),
            Value::Vector(v) => write!(f, "{v}"),
            Value::Bool(b) => write!(f, "{b}"),
            Value::Written(w) => write!(f, "{w}"),
            Value::Text(t) | Value::Verdict(t) | Value::Formula(t) => f.write_str(t),
            Value::Record(_) => f.write_str("record"),
            Value::Model { name, .. } => f.write_str(name),
            Value::List(items) => {
                let s: Vec<String> = items.iter().map(ToString::to_string).collect();
                write!(f, "[{}]", s.join(", "))
            }
            Value::Set(items) => {
                let s: Vec<String> = items.iter().map(ToString::to_string).collect();
                write!(f, "{{{}}}", s.join(", "))
            }
            Value::Tuple(items) => {
                let s: Vec<String> = items.iter().map(ToString::to_string).collect();
                write!(f, "({})", s.join(", "))
            }
        }
    }
}

fn same_sparse_up_to_scale(a: &crate::Sparse, b: &crate::Sparse) -> bool {
    a.ratio(b).is_some()
}

fn same_terms_up_to_scale(a: &crate::Terms, b: &crate::Terms) -> bool {
    if a.is_zero() || b.is_zero() || a.count() != b.count() {
        return false;
    }
    matches!((a.divided(&a.leading()), b.divided(&b.leading())), (Ok(na), Ok(nb)) if na == nb)
}

fn format_sparse_exclusion(p: &crate::Sparse) -> String {
    let vars = p.variables();
    if vars.len() == 1 && p.degree() == 1 {
        let v = *vars.iter().next().unwrap();
        let c = p.coefficient(&v.to_string());
        let d = p.coefficient("");
        if let Ok(root) = (-d).checked_div(&c) {
            return format!("{v} ≠ {root}");
        }
    }
    format!("{} ≠ 0", p.format(false))
}

fn format_terms_exclusion(t: &crate::Terms) -> String {
    let vars = t.variables();
    if vars.len() == 1 && t.degree() == 1 {
        let v = *vars.iter().next().unwrap();
        let c = t.coefficient(&v.to_string());
        let d = t.coefficient("");
        if let Ok(root) = d.neg().div(&c) {
            return format!("{v} ≠ {}", root.into_value());
        }
    }
    format!("{} ≠ 0", t.format())
}

fn format_guard_value(v: &Value) -> String {
    match v {
        Value::Rational(q) => q.to_string(),
        Value::Poly(p) => crate::Sparse::from_poly(p).format(false),
        Value::Multi(m) => m.format(false),
        Value::Fraction(f) => {
            if f.bottom.degree() == 0 {
                f.top.format(false)
            } else {
                format!("({})/({})", f.top.format(false), f.bottom.format(false))
            }
        }
        Value::Function(f) => match (f.op.as_str(), f.args.as_slice()) {
            ("identity", [a]) => format_guard_value(a),
            ("neg", [a]) => format!("-{}", format_guard_value(a)),
            (op, [a]) => format!("{op}({})", format_guard_value(a)),
            (op @ ("+" | "-" | "*" | "/" | "^"), [a, b]) => {
                format!("({} {op} {})", format_guard_value(a), format_guard_value(b))
            }
            (op, args) => {
                let parts: Vec<String> = args.iter().map(format_guard_value).collect();
                format!("{op}({})", parts.join(", "))
            }
        },
        other => other.to_string(),
    }
}

fn single_var_name(v: &Value) -> Option<char> {
    match v {
        Value::Text(s) => crate::symbols::one(s),
        Value::Poly(p)
            if p.coeffs.len() == 2 && p.coeffs[0].is_zero() && p.coeffs[1].is_one() =>
        {
            Some(p.var)
        }
        _ => None,
    }
}

fn collect_conditions(val: &Value, push: &mut impl FnMut(String)) {
    match val {
        Value::Fraction(f) => {
            for ex in &f.excluded {
                if f.bottom.degree() == 0 || !same_sparse_up_to_scale(ex, &f.bottom) {
                    push(format_sparse_exclusion(ex));
                }
            }
        }
        Value::Algebraic(a) => {
            if a.bottom.degree() == 0 {
                for ex in &a.excluded {
                    push(format_terms_exclusion(ex));
                }
            }
        }
        Value::Structured(s) => match s.as_ref() {
            crate::Structured::Equation { left, right, branch } => {
                if let Some(note) = branch {
                    push(note.clone());
                }
                if let Some(lhs_var) = single_var_name(left) {
                    match right {
                        Value::Fraction(f) if !f.excluded.is_empty() => {
                            for ex in &f.excluded {
                                let cond = format_sparse_exclusion(ex);
                                if f.bottom.degree() == 0
                                    && f.degenerate.iter().any(|d| same_sparse_up_to_scale(d, ex))
                                {
                                    let zero_cond = cond.replace(" ≠ ", " = ");
                                    push(format!(
                                        "{cond}; when {zero_cond}, every real {lhs_var} satisfies the equation"
                                    ));
                                } else {
                                    push(cond);
                                }
                            }
                            return;
                        }
                        Value::Algebraic(a) if !a.excluded.is_empty() => {
                            for ex in &a.excluded {
                                let cond = format_terms_exclusion(ex);
                                if a.bottom.degree() == 0
                                    && a.degenerate.iter().any(|d| same_terms_up_to_scale(d, ex))
                                {
                                    let zero_cond = cond.replace(" ≠ ", " = ");
                                    push(format!(
                                        "{cond}; when {zero_cond}, every real {lhs_var} satisfies the equation"
                                    ));
                                } else {
                                    push(cond);
                                }
                            }
                            return;
                        }
                        Value::Function(f) => {
                            if let Some(q) = f.quotient() {
                                if !q.excluded.is_empty() {
                                    for ex in &q.excluded {
                                        push(format_sparse_exclusion(&crate::Sparse::from_poly(ex)));
                                    }
                                    return;
                                }
                            }
                        }
                        _ => {}
                    }
                }
                collect_conditions(left, push);
                collect_conditions(right, push);
            }
            crate::Structured::Parametric { params, .. } => {
                if params.len() == 1 {
                    push(format!(
                        "infinitely many solutions; free parameter {} ∈ ℝ",
                        params[0]
                    ));
                } else if !params.is_empty() {
                    let names: Vec<String> = params.iter().map(ToString::to_string).collect();
                    push(format!(
                        "infinitely many solutions; free parameters {} ∈ ℝ",
                        names.join(", ")
                    ));
                }
            }
            crate::Structured::Periodic { series } => {
                if !series.starts.is_empty() {
                    push(format!("{} ∈ ℤ", series.letter()));
                }
                for ex in &series.excluded {
                    push(ex.clone());
                }
            }
            crate::Structured::Equivalent { whole }
            | crate::Structured::Primitive { whole, .. } => collect_conditions(whole, push),
            crate::Structured::ExactPoint { x, y } => {
                collect_conditions(x, push);
                collect_conditions(y, push);
            }
            crate::Structured::ExactVector { parts }
            | crate::Structured::Sequence { items: parts, .. } => {
                for item in parts {
                    collect_conditions(item, push);
                }
            }
            _ => {}
        },
        Value::Function(f) => {
            for g in &f.positive {
                push(format!("{} > 0", format_guard_value(g)));
            }
            if let Some(q) = f.quotient() {
                let bot_sp = crate::Sparse::from_poly(&q.bottom);
                for ex in &q.excluded {
                    let ex_sp = crate::Sparse::from_poly(ex);
                    if q.bottom.degree().unwrap_or(0) == 0 || !same_sparse_up_to_scale(&ex_sp, &bot_sp) {
                        push(format_sparse_exclusion(&ex_sp));
                    }
                }
            } else {
                for arg in &f.args {
                    collect_conditions(arg, push);
                }
            }
        }
        Value::List(xs) | Value::Tuple(xs) | Value::Set(xs) => {
            for item in xs {
                collect_conditions(item, push);
            }
        }
        _ => {}
    }
}

/// The items a stated list or set writes: split at "; " where there is one, else at a comma with room after it, so
/// 1,500, 2,000 is two items. Braces around a set go, and the empty set may be written ∅, {} or \emptyset.
pub fn answer_items(stated: &str) -> Vec<String> {
    split_items(stated, false)
}

/// The items a stated list of numbers writes, cut as web/core.js cuts it: at each comma but one at the thousands of
/// a number, so 1/2,3/4 is two items and 1,250 is one.
pub fn number_items(stated: &str) -> Vec<String> {
    split_items(stated, true)
}

pub(crate) fn split_items(stated: &str, numeric_set: bool) -> Vec<String> {
    let mut s = stated.trim();
    for (open, close) in [("\\{", "\\}"), ("\\left\\{", "\\right\\}"), ("{", "}"), ("[", "]")] {
        if s.starts_with(open) && s.ends_with(close) && s.len() >= open.len() + close.len() {
            s = s[open.len()..s.len() - close.len()].trim();
            break;
        }
    }
    if s.is_empty() || matches!(s, "∅" | "\\emptyset" | "\\varnothing" | "\\varnothing{}" | "\\emptyset{}") {
        return Vec::new();
    }
    let semicolon = s.contains(';');
    let mut depth = 0usize;
    let mut vector = false;
    let chars: Vec<char> = s.chars().collect();
    let mut out = Vec::new();
    let mut cur = String::new();
    for (i, &c) in chars.iter().enumerate() {
        match c {
            '(' | '[' | '{' | '⟨' => depth += 1,
            ')' | ']' | '}' | '⟩' => depth = depth.saturating_sub(1),
            '<' if depth == 0 && cur.trim().is_empty() => vector = true,
            '>' if vector => vector = false,
            _ => {}
        }
        if depth == 0 && !vector && (c == ';' || (!semicolon && c == ',')) {
            // Accept compact root sets like 0,±√2. Preserve the comma in
            // 1,000 even if the problem happens to have two solutions.
            let grouped = i > 0 && chars[i - 1].is_ascii_digit()
                && chars[i + 1..].iter().take(4).take_while(|d| d.is_ascii_digit()).count() == 3;
            if semicolon || (numeric_set && !grouped) || chars.get(i + 1).is_some_and(|n| n.is_whitespace()) {
                out.push(cur.trim().to_string());
                cur.clear();
                continue;
            }
        }
        cur.push(c);
    }
    out.push(cur.trim().to_string());
    out
}

/// Expand a single ± in a set element. In a list the order matters, so
/// this shorthand is confined to the unordered comparison.
fn either_sign(part: String) -> Vec<String> {
    let (left, right) = if let Some(pair) = part.split_once('±') {
        pair
    } else if let Some((left, right)) = part.split_once(r"\pm") {
        if right.starts_with(|c: char| c.is_ascii_alphabetic()) {
            return vec![part];
        }
        (left, right)
    } else {
        return vec![part];
    };
    let left = left.trim_end();
    let right = right.trim_start();
    if right.is_empty() || right.contains('±') || right.contains(r"\pm") {
        return vec![part];
    }
    let plus = if left.is_empty() || left.ends_with(['{', '(', '=']) { "" } else { "+" };
    vec![format!("{left}{plus}{right}"), format!("{left}-{right}")]
}

/// Whether the items of a set are the stated ones, in any order, each used once.
fn unordered(items: &[Value], stated: &str, expected_unit: Option<&str>) -> Result<bool, MathError> {
    // A blank response gives no evidence that the student found an empty set.
    if stated.trim().is_empty() {
        return Ok(false);
    }
    let mut distinct: Vec<Value> = Vec::new();
    for item in items {
        let item = item.in_unit(expected_unit)?;
        if !distinct.contains(&item) {
            distinct.push(item);
        }
    }
    let numeric = distinct.iter().all(Value::is_number);
    let mut parts = split_items(stated, numeric);
    // One item with ± stands for two, a number or an equation: 2 ± √3, x = ±√2.
    if parts.len() < distinct.len() {
        parts = parts.into_iter().flat_map(either_sign).collect();
    }
    if parts.len() != distinct.len() {
        return Ok(false);
    }
    let mut used = vec![false; distinct.len()];
    for part in &parts {
        let mut matched = false;
        for (idx, item) in distinct.iter().enumerate() {
            if !used[idx] && item.matches_answer(part, None, None).unwrap_or(false) {
                used[idx] = true;
                matched = true;
                break;
            }
        }
        if !matched {
            return Ok(false);
        }
    }
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn qty(n: i64, unit: &str) -> Value {
        Value::Quantity {
            amount: Rational::from_i64(n),
            unit: Unit::parse(unit).unwrap(),
        }
    }

    #[test]
    fn coordinates_belong_to_one_item_even_in_a_set() {
        let p = |x,y|Value::Point(Point::new(Rational::from_i64(x), Rational::from_i64(y)));
        let set = Value::Set(vec![p(1,2),p(3,4)]);
        for s in ["(1, 2), (3, 4)", "{(3,4), (1,2)}", "(3,4); (1, 2)"] {
            assert!(set.matches_answer(s, None, None).unwrap(),"{s}");
        }
        for s in ["1, 2, 3, 4","(1, 2), (4, 3)", "(1,2), (1,2)"] {
            assert!(!set.matches_answer(s, None, None).unwrap(),"{s}");
        }
    }

    #[test]
    fn converted_lists_tuples_and_sets_honor_target_unit() {
        assert!(qty(3, "ft").matches_answer("36", None, Some("in")).unwrap());
        assert!(!qty(3, "ft").matches_answer("3", None, Some("in")).unwrap());

        let list = Value::List(vec![qty(2, "ft"), qty(3, "ft")]);
        assert!(list.matches_answer("24, 36", None, Some("in")).unwrap());
        assert!(!list.matches_answer("2, 3", None, Some("in")).unwrap());
        assert!(matches!(
            list.matches_answer("2, 3", None, Some("sq in")),
            Err(MathError::DimensionMismatch { .. })
        ));

        let tuple = Value::Tuple(vec![qty(2, "ft"), qty(3, "ft")]);
        assert!(tuple.matches_answer("24, 36", None, Some("in")).unwrap());
        assert!(!tuple.matches_answer("2, 3", None, Some("in")).unwrap());

        let set = Value::Set(vec![qty(2, "ft"), qty(3, "ft")]);
        assert!(set.matches_answer("36, 24", Some(ShowAs::Set), Some("in")).unwrap());
        assert!(set.matches_answer("36, 24", None, Some("in")).unwrap());
        assert!(!set.matches_answer("2, 3", Some(ShowAs::Set), Some("in")).unwrap());
        assert!(matches!(
            set.matches_answer("2, 3", Some(ShowAs::Set), Some("cu ft")),
            Err(MathError::DimensionMismatch { .. })
        ));

        let areas = Value::List(vec![qty(4, "sq ft"), qty(6, "sq ft")]);
        assert!(matches!(
            areas.matches_answer("4, 6", None, Some("cu ft")),
            Err(MathError::DimensionMismatch { .. })
        ));

        let half_sq_ft = Value::Quantity {
            amount: Rational::from_ratio(1, 2).unwrap(),
            unit: Unit::parse("sq ft").unwrap(),
        };
        assert!(half_sq_ft.matches_answer("6", None, Some("ft*in")).unwrap());
        assert!(half_sq_ft.matches_answer("72", None, Some("sq in")).unwrap());
    }
}
