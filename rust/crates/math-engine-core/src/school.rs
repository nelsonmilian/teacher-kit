//! Arithmetic, parsing, and typed teaching operations shared by school math lessons.
//! This module is translated directly to Lean by tools/standard_audit/rust_proof.
use core::cmp::Ordering;
use core::ops::Sub;

pub mod arith;
pub mod assignment;
pub mod canonical;
pub mod complex;
pub mod data;
mod decimal;
pub mod divisibility;
pub mod exponents;
pub mod fraction;
pub mod geometry;
pub mod inverse;
pub mod lesson;
pub mod linalg;
pub mod measure;
pub mod mensuration;
pub mod numeration;
pub mod order;
pub mod poly;
pub mod proportion;
pub mod replay;
pub mod series;
pub mod shapes;
pub mod stats;
pub mod subst;

#[derive(Clone, Copy, Eq, PartialEq)]
pub enum Sign {
    Eq,
    Lt,
    Le,
    Gt,
    Ge,
}

pub struct Ray {
    pub left: bool,
    pub closed: bool,
}

impl Sign {
    pub fn flip(self) -> Self {
        match self {
            Self::Eq => self,
            Self::Lt => Self::Gt,
            Self::Le => Self::Ge,
            Self::Gt => Self::Lt,
            Self::Ge => Self::Le,
        }
    }

    /// Put the unknown on the left and select the opposite side's constant.
    pub fn orient<N>(self, variable_on_right: bool, left: N, right: N) -> (Self, N) {
        if variable_on_right {
            (self.flip(), left)
        } else {
            (self, right)
        }
    }

    /// Applying y ↦ p − y to both sides reverses the order.
    pub fn subtract_from<N: Sub<Output = N>>(self, p: N, bound: N) -> (Self, N) {
        (self.flip(), p - bound)
    }

    pub fn ray(self) -> Option<Ray> {
        let (left, closed) = match self {
            Self::Eq => return None,
            Self::Lt => (true, false),
            Self::Le => (true, true),
            Self::Gt => (false, false),
            Self::Ge => (false, true),
        };
        Some(Ray { left, closed })
    }
}

#[derive(Clone, PartialEq, Eq)]
pub struct Affine<N> {
    pub a: N,
    pub b: N,
}

/// Operations supplied by the exact rational implementation.
pub trait Scalar: Sized + Sub<Output = Self> {
    type Error;
    fn cmp_zero(&self) -> Ordering;
    fn quotient(self, divisor: Self) -> Result<Self, Self::Error>;
}

pub enum Solution<N> {
    Constant(bool),
    Isolated(Sign, N),
}

impl Sign {
    /// Solve a*x + b ⋈ c*x + d. Never divide when the slopes are equal.
    pub fn eliminate<N: Scalar>(
        self,
        left: Affine<N>,
        right: Affine<N>,
    ) -> Result<Solution<N>, N::Error> {
        let slope = left.a - right.a;
        let delta = right.b - left.b;
        let sign = match slope.cmp_zero() {
            Ordering::Equal => {
                let cmp = delta.cmp_zero();
                let all = match self {
                    Self::Eq => matches!(cmp, Ordering::Equal),
                    Self::Lt => matches!(cmp, Ordering::Greater),
                    Self::Le => !matches!(cmp, Ordering::Less),
                    Self::Gt => matches!(cmp, Ordering::Less),
                    Self::Ge => !matches!(cmp, Ordering::Greater),
                };
                return Ok(Solution::Constant(all));
            }
            Ordering::Less => self.flip(),
            Ordering::Greater => self,
        };
        Ok(Solution::Isolated(sign, delta.quotient(slope)?))
    }
}
