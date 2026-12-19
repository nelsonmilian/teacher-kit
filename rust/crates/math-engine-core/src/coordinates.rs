//! Cartesian operations in two to four dimensions. Keep the original 2D wire types.
use crate::{MathError, Point, RadicalSum, Rational, Value, Vector2};
use serde::{Deserialize, Serialize};
use std::fmt;

#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Coordinates {
    pub vector: bool,
    pub parts: Vec<Rational>,
}

fn bad() -> MathError {
    MathError::DomainError("Use points or vectors of the same dimension.".into())
}

/// A square root as a value: a number where it is one.
fn radical(root: RadicalSum) -> Value {
    match root.as_rational() {
        Some(r) => Value::Rational(r),
        None => Value::Radical(root),
    }
}

impl Coordinates {
    pub fn from_value(v: &Value) -> Result<Self, MathError> {
        match v {
            Value::Point(p) => Ok(Self {
                vector: false,
                parts: vec![p.x.clone(), p.y.clone()],
            }),
            Value::Vector(v) => Ok(Self {
                vector: true,
                parts: vec![v.dx.clone(), v.dy.clone()],
            }),
            Value::Coordinates(c) if (2..=4).contains(&c.parts.len()) => Ok(c.clone()),
            _ => Err(bad()),
        }
    }
    pub fn into_value(self) -> Value {
        match self.parts.as_slice() {
            [x, y] if self.vector => Value::Vector(Vector2::new(x.clone(), y.clone())),
            [x, y] => Value::Point(Point::new(x.clone(), y.clone())),
            _ => Value::Coordinates(self),
        }
    }
    pub fn scale(&self, k: &Rational) -> Self {
        // A vector in the plane is scaled by the proved vector check.
        if let ([dx, dy], true) = (self.parts.as_slice(), self.vector) {
            let v = Vector2::new(dx.clone(), dy.clone()).scale(k);
            return Self { vector: true, parts: vec![v.dx, v.dy] };
        }
        let out = Self {
            vector: self.vector,
            parts: self.parts.iter().map(|v| v.clone() * k.clone()).collect(),
        };
        if self.parts.len() == 2 && !k.is_zero() {
            let zero = Rational::zero().to_ratio();
            crate::certified!(
                crate::school::shapes::check_dilation(
                    &zero,
                    &zero,
                    &k.to_ratio(),
                    &self.parts[0].to_ratio(),
                    &self.parts[1].to_ratio(),
                    &out.parts[0].to_ratio(),
                    &out.parts[1].to_ratio(),
                ),
                "2D coordinate scale failed proved dilation check"
            );
        }
        out
    }
    pub fn apply(&self, op: &str, args: &[Value]) -> Result<Value, MathError> {
        let scalar = |q: Rational| Value::Rational(q);
        let magnitude = |v: &Self| {
            let sum = v
                .parts
                .iter()
                .fold(Rational::zero(), |q, t| q + t.clone() * t.clone());
            let root = RadicalSum::sqrt_rational(&sum)?;
            Ok(if let Some(r) = root.as_rational() {
                Value::Rational(r)
            } else {
                Value::Radical(root)
            })
        };
        if op == "length" && args.is_empty() {
            if let [dx, dy] = self.parts.as_slice() {
                return Ok(radical(Vector2::new(dx.clone(), dy.clone()).magnitude()?));
            }
            return magnitude(self);
        }
        let [other] = args else { return Err(bad()) };
        if op == "times" {
            return Ok(self.scale(other.as_rational().ok_or_else(bad)?).into_value());
        }
        let b = Self::from_value(other)?;
        let translate = !self.vector && b.vector && matches!(op, "add" | "sub");
        if self.parts.len() != b.parts.len() || (self.vector != b.vector && !translate) {
            return Err(bad());
        }
        if self.parts.len() == 2 {
            return self.apply_2d(op, &b);
        }
        let pairs = self.parts.iter().cloned().zip(b.parts.iter().cloned());
        let with = |parts| Self {
            vector: self.vector,
            parts,
        };
        match op {
            "add" => {
                let parts: Vec<Rational> = pairs.map(|(x, y)| x + y).collect();
                if self.parts.len() == 2 {
                    crate::certified!(
                        crate::school::shapes::check_translate(
                            &self.parts[0].to_ratio(),
                            &self.parts[1].to_ratio(),
                            &b.parts[0].to_ratio(),
                            &b.parts[1].to_ratio(),
                            &parts[0].to_ratio(),
                            &parts[1].to_ratio(),
                        ),
                        "2D coordinate translation failed proved check"
                    );
                }
                Ok(with(parts).into_value())
            }
            "sub" => Ok(with(pairs.map(|(x, y)| x - y).collect()).into_value()),
            "distance" => magnitude(&with(pairs.map(|(x, y)| x - y).collect())),
            "midpoint" => Ok(Self {
                vector: false,
                parts: pairs
                    .map(|(x, y)| (x + y).checked_div(&Rational::from_i64(2)))
                    .collect::<Result<_, _>>()?,
            }
            .into_value()),
            "dot" => Ok(scalar(
                pairs.fold(Rational::zero(), |sum, (x, y)| sum + x * y),
            )),
            "cross" if self.vector => {
                let det = |i: usize, j: usize| {
                    self.parts[i].clone() * b.parts[j].clone()
                        - self.parts[j].clone() * b.parts[i].clone()
                };
                match self.parts.len() {
                    2 => Ok(scalar(det(0, 1))),
                    3 => Ok(with(vec![det(1, 2), det(2, 0), det(0, 1)]).into_value()),
                    _ => Err(bad()),
                }
            }
            "slope" if self.parts.len() == 2 && b.parts[0] == self.parts[0] => {
                let at = |c: &Self| Point { x: c.parts[0].clone(), y: c.parts[1].clone() };
                Err(crate::geom::no_slope(&at(self), &at(&b)))
            }
            "slope" if self.parts.len() == 2 => Ok(scalar(
                (b.parts[1].clone() - self.parts[1].clone())
                    .checked_div(&(b.parts[0].clone() - self.parts[0].clone()))?,
            )),
            _ => Err(bad()),
        }
    }
    /// A point or a vector in the plane runs on the proved point and vector checks: each operation is the method of
    /// `Point` or `Vector2` that holds its result to the check for it.
    fn apply_2d(&self, op: &str, b: &Self) -> Result<Value, MathError> {
        let point = |c: &Self| Point::new(c.parts[0].clone(), c.parts[1].clone());
        let vector = |c: &Self| Vector2::new(c.parts[0].clone(), c.parts[1].clone());
        let at = |v: Vector2| Value::Point(Point::new(v.dx, v.dy));
        Ok(match (op, self.vector, b.vector) {
            ("add", true, true) => Value::Vector(vector(self).add(&vector(b))),
            ("sub", true, true) => Value::Vector(vector(self).sub(&vector(b))),
            // A point moved by a vector, forward or back, is a translation, and so is a point added to a point.
            ("add", false, _) | ("sub", false, true) => {
                let by = if op == "add" { vector(b) } else { vector(b).scale(&-Rational::one()) };
                let out = Point::new(self.parts[0].clone() + by.dx.clone(), self.parts[1].clone() + by.dy.clone());
                crate::certified!(
                    crate::school::shapes::check_translate(
                        &self.parts[0].to_ratio(),
                        &self.parts[1].to_ratio(),
                        &by.dx.to_ratio(),
                        &by.dy.to_ratio(),
                        &out.x.to_ratio(),
                        &out.y.to_ratio(),
                    ),
                    "2D coordinate translation failed proved check"
                );
                Value::Point(out)
            }
            // One point less another keeps its place as a point, as it always has: the difference of their places.
            ("sub", false, false) => at(vector(self).sub(&vector(b))),
            ("distance", false, false) => radical(point(self).dist(&point(b))?),
            ("distance", true, true) => radical(vector(self).sub(&vector(b)).magnitude()?),
            ("midpoint", ..) => Value::Point(point(self).midpoint(&point(b))?),
            ("dot", ..) => Value::Rational(vector(self).dot(&vector(b))),
            ("cross", true, _) => Value::Rational(vector(self).cross(&vector(b))),
            ("slope", ..) => Value::Rational(point(self).slope(&point(b))?),
            _ => return Err(bad()),
        })
    }
    pub fn matches(&self, stated: &str) -> bool {
        let text = stated
            .trim()
            .replace("\\left", "")
            .replace("\\right", "")
            .replace("\\langle", "⟨")
            .replace("\\rangle", "⟩");
        let Some(s) = text
            .strip_prefix('(')
            .and_then(|s| s.strip_suffix(')'))
            .or_else(|| {
                if !self.vector {
                    return None;
                }
                text.strip_prefix('<')
                    .and_then(|s| s.strip_suffix('>'))
                    .or_else(|| text.strip_prefix('⟨').and_then(|s| s.strip_suffix('⟩')))
            })
        else {
            return false;
        };
        let values = s.split(',').collect::<Vec<_>>();
        values.len() == self.parts.len()
            && values.iter().zip(&self.parts).all(|(s, q)| {
                let t = s.trim();
                Rational::parse_written(t).as_ref() == Ok(q)
                    || crate::exact::matches(&Value::Rational(q.clone()), t)
            })
    }
    pub fn format_latex(&self) -> String {
        let body = self
            .parts
            .iter()
            .map(|q| q.format_latex(false))
            .collect::<Vec<_>>()
            .join(", ");
        if self.vector {
            format!("\\langle {body} \\rangle")
        } else {
            format!("({body})")
        }
    }
}
impl fmt::Display for Coordinates {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let inner = self
            .parts
            .iter()
            .map(ToString::to_string)
            .collect::<Vec<_>>()
            .join(", ");
        if self.vector {
            write!(f, "<{inner}>")
        } else {
            write!(f, "({inner})")
        }
    }
}
