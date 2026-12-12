use std::fmt;

use serde::{Deserialize, Serialize};

use crate::{MathError, Poly, RadicalSum, Rational};

/// Exact 2D Cartesian point over Q.
#[derive(Clone, PartialEq, Eq, Hash, Debug, Serialize, Deserialize)]
pub struct Point {
    pub x: Rational,
    pub y: Rational,
}

impl Point {
    pub fn new(x: Rational, y: Rational) -> Self {
        Self { x, y }
    }

    pub fn dist(&self, other: &Self) -> Result<RadicalSum, MathError> {
        let dx = other.x.clone() - self.x.clone();
        let dy = other.y.clone() - self.y.clone();
        RadicalSum::sqrt_rational(&(dx.clone() * dx + dy.clone() * dy))
    }

    pub fn midpoint(&self, other: &Self) -> Result<Self, MathError> {
        let two = Rational::from_i64(2);
        Ok(Self {
            x: (self.x.clone() + other.x.clone()).checked_div(&two)?,
            y: (self.y.clone() + other.y.clone()).checked_div(&two)?,
        })
    }

    pub fn slope(&self, other: &Self) -> Result<Rational, MathError> {
        let dx = other.x.clone() - self.x.clone();
        if dx.is_zero() {
            return Err(MathError::DomainError(
                "vertical line has undefined slope".into(),
            ));
        }
        let dy = other.y.clone() - self.y.clone();
        dy.checked_div(&dx)
    }

    /// Exact slope-intercept line `y = m*x + b` as a degree <= 1 `Poly` in `'x'`.
    pub fn line_through(&self, other: &Self) -> Result<Poly, MathError> {
        let m = self.slope(other)?;
        let b = self.y.clone() - m.clone() * self.x.clone();
        Ok(Poly::new('x', vec![b, m]))
    }

    pub fn format_latex(&self) -> String {
        format!("({}, {})", self.x.format_latex(false), self.y.format_latex(false))
    }
}

impl fmt::Display for Point {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "({}, {})", self.x, self.y)
    }
}

/// Exact 2D vector over Q.
#[derive(Clone, PartialEq, Eq, Hash, Debug, Serialize, Deserialize)]
pub struct Vector2 {
    pub dx: Rational,
    pub dy: Rational,
}

impl Vector2 {
    pub fn new(dx: Rational, dy: Rational) -> Self {
        Self { dx, dy }
    }

    pub fn add(&self, rhs: &Self) -> Self {
        Self {
            dx: self.dx.clone() + rhs.dx.clone(),
            dy: self.dy.clone() + rhs.dy.clone(),
        }
    }

    pub fn sub(&self, rhs: &Self) -> Self {
        Self {
            dx: self.dx.clone() - rhs.dx.clone(),
            dy: self.dy.clone() - rhs.dy.clone(),
        }
    }

    pub fn scale(&self, k: &Rational) -> Self {
        Self {
            dx: self.dx.clone() * k.clone(),
            dy: self.dy.clone() * k.clone(),
        }
    }

    pub fn dot(&self, rhs: &Self) -> Rational {
        self.dx.clone() * rhs.dx.clone() + self.dy.clone() * rhs.dy.clone()
    }

    pub fn cross(&self, rhs: &Self) -> Rational {
        self.dx.clone() * rhs.dy.clone() - self.dy.clone() * rhs.dx.clone()
    }

    pub fn magnitude(&self) -> Result<RadicalSum, MathError> {
        RadicalSum::sqrt_rational(&(self.dx.clone() * self.dx.clone() + self.dy.clone() * self.dy.clone()))
    }

    pub fn format_latex(&self) -> String {
        format!(
            "\\langle {}, {} \\rangle",
            self.dx.format_latex(false),
            self.dy.format_latex(false)
        )
    }
}

impl fmt::Display for Vector2 {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "<{}, {}>", self.dx, self.dy)
    }
}

/// Exact area of a simple polygon from ordered vertices using the Shoelace formula.
pub fn polygon_area(points: &[Point]) -> Result<Rational, MathError> {
    if points.len() < 3 {
        return Err(MathError::DomainError(
            "polygon area requires at least 3 vertices".into(),
        ));
    }
    let mut sum = Rational::zero();
    for i in 0..points.len() {
        let a = &points[i];
        let b = &points[(i + 1) % points.len()];
        sum = sum + (a.x.clone() * b.y.clone() - b.x.clone() * a.y.clone());
    }
    sum.abs().checked_div(&Rational::from_i64(2))
}
