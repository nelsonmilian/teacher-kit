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
        let d2 = dx.clone() * dx + dy.clone() * dy;
        assert!(
            crate::school::geometry::check_dist_sq(
                &self.x.to_ratio(),
                &self.y.to_ratio(),
                &other.x.to_ratio(),
                &other.y.to_ratio(),
                &d2.to_ratio(),
            ),
            "point dist_sq failed proved check"
        );
        RadicalSum::sqrt_rational(&d2)
    }

    pub fn midpoint(&self, other: &Self) -> Result<Self, MathError> {
        let two = Rational::from_i64(2);
        let out = Self {
            x: (self.x.clone() + other.x.clone()).checked_div(&two)?,
            y: (self.y.clone() + other.y.clone()).checked_div(&two)?,
        };
        assert!(
            crate::school::geometry::check_midpoint(
                &self.x.to_ratio(),
                &self.y.to_ratio(),
                &other.x.to_ratio(),
                &other.y.to_ratio(),
                &out.x.to_ratio(),
                &out.y.to_ratio(),
            ),
            "point midpoint failed proved check"
        );
        Ok(out)
    }

    pub fn slope(&self, other: &Self) -> Result<Rational, MathError> {
        let dx = other.x.clone() - self.x.clone();
        if dx.is_zero() {
            return Err(MathError::DomainError(
                "vertical line has undefined slope".into(),
            ));
        }
        let dy = other.y.clone() - self.y.clone();
        let m = dy.checked_div(&dx)?;
        assert!(
            crate::school::geometry::check_slope(
                &self.x.to_ratio(),
                &self.y.to_ratio(),
                &other.x.to_ratio(),
                &other.y.to_ratio(),
                &m.to_ratio(),
            ),
            "point slope failed proved check"
        );
        Ok(m)
    }

    /// Exact slope-intercept line `y = m*x + b` as a degree <= 1 `Poly` in `'x'`.
    pub fn line_through(&self, other: &Self) -> Result<Poly, MathError> {
        let m = self.slope(other)?;
        let b = self.y.clone() - m.clone() * self.x.clone();
        let neg_one = Rational::from_i64(-1).to_ratio();
        let neg_b = (-b.clone()).to_ratio();
        let mr = m.to_ratio();
        assert!(
            crate::school::geometry::check_point_on_line(
                &mr, &neg_one, &neg_b, &self.x.to_ratio(), &self.y.to_ratio(),
            ) && crate::school::geometry::check_point_on_line(
                &mr, &neg_one, &neg_b, &other.x.to_ratio(), &other.y.to_ratio(),
            ),
            "line_through failed proved point-on-line check"
        );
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
        let out = Self {
            dx: self.dx.clone() + rhs.dx.clone(),
            dy: self.dy.clone() + rhs.dy.clone(),
        };
        assert!(
            crate::school::linalg::check_vec2_op(
                crate::school::linalg::Vec2Op::Add,
                &self.dx.to_ratio(),
                &self.dy.to_ratio(),
                &rhs.dx.to_ratio(),
                &rhs.dy.to_ratio(),
                &out.dx.to_ratio(),
                &out.dy.to_ratio(),
            ),
            "vector add failed proved check"
        );
        out
    }

    pub fn sub(&self, rhs: &Self) -> Self {
        let out = Self {
            dx: self.dx.clone() - rhs.dx.clone(),
            dy: self.dy.clone() - rhs.dy.clone(),
        };
        assert!(
            crate::school::linalg::check_vec2_op(
                crate::school::linalg::Vec2Op::Sub,
                &self.dx.to_ratio(),
                &self.dy.to_ratio(),
                &rhs.dx.to_ratio(),
                &rhs.dy.to_ratio(),
                &out.dx.to_ratio(),
                &out.dy.to_ratio(),
            ),
            "vector sub failed proved check"
        );
        out
    }

    pub fn scale(&self, k: &Rational) -> Self {
        let out = Self {
            dx: self.dx.clone() * k.clone(),
            dy: self.dy.clone() * k.clone(),
        };
        assert!(
            crate::school::linalg::check_vec2_scale(
                &k.to_ratio(),
                &self.dx.to_ratio(),
                &self.dy.to_ratio(),
                &out.dx.to_ratio(),
                &out.dy.to_ratio(),
            ),
            "vector scale failed proved check"
        );
        out
    }

    pub fn dot(&self, rhs: &Self) -> Rational {
        let out = self.dx.clone() * rhs.dx.clone() + self.dy.clone() * rhs.dy.clone();
        assert!(
            crate::school::linalg::check_vec2_dot(
                &self.dx.to_ratio(),
                &self.dy.to_ratio(),
                &rhs.dx.to_ratio(),
                &rhs.dy.to_ratio(),
                &out.to_ratio(),
            ),
            "vector dot failed proved check"
        );
        out
    }

    pub fn cross(&self, rhs: &Self) -> Rational {
        let out = self.dx.clone() * rhs.dy.clone() - self.dy.clone() * rhs.dx.clone();
        assert!(
            crate::school::linalg::check_vec2_cross(
                &self.dx.to_ratio(),
                &self.dy.to_ratio(),
                &rhs.dx.to_ratio(),
                &rhs.dy.to_ratio(),
                &out.to_ratio(),
            ),
            "vector cross failed proved check"
        );
        out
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
    let area = sum.abs().checked_div(&Rational::from_i64(2))?;
    let xs: Vec<_> = points.iter().map(|p| p.x.to_ratio()).collect();
    let ys: Vec<_> = points.iter().map(|p| p.y.to_ratio()).collect();
    assert!(
        crate::school::mensuration::check_shoelace_area(&xs, &ys, &area.to_ratio()),
        "polygon_area failed proved shoelace check"
    );
    Ok(area)
}
