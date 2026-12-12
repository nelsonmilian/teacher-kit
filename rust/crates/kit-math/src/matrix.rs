use std::fmt;

use serde::{Deserialize, Serialize};

use crate::{MathError, Rational};

/// Exact matrix over Q with row-major storage.
#[derive(Clone, PartialEq, Eq, Hash, Debug, Serialize, Deserialize)]
pub struct Matrix {
    pub rows: usize,
    pub cols: usize,
    pub data: Vec<Vec<Rational>>,
}

impl Matrix {
    pub fn new(data: Vec<Vec<Rational>>) -> Result<Self, MathError> {
        let rows = data.len();
        if rows == 0 {
            return Err(MathError::DomainError("matrix cannot have 0 rows".into()));
        }
        let cols = data[0].len();
        if cols == 0 {
            return Err(MathError::DomainError("matrix cannot have 0 columns".into()));
        }
        if data.iter().any(|r| r.len() != cols) {
            return Err(MathError::DomainError(
                "all matrix rows must have the same length".into(),
            ));
        }
        Ok(Self { rows, cols, data })
    }

    pub fn identity(n: usize) -> Result<Self, MathError> {
        if n == 0 {
            return Err(MathError::DomainError("identity size must be >= 1".into()));
        }
        let data = (0..n)
            .map(|r| {
                (0..n)
                    .map(|c| if r == c { Rational::one() } else { Rational::zero() })
                    .collect()
            })
            .collect();
        Ok(Self {
            rows: n,
            cols: n,
            data,
        })
    }

    pub fn transpose(&self) -> Self {
        let data = (0..self.cols)
            .map(|c| (0..self.rows).map(|r| self.data[r][c].clone()).collect())
            .collect();
        Self {
            rows: self.cols,
            cols: self.rows,
            data,
        }
    }

    pub fn add(&self, rhs: &Self) -> Result<Self, MathError> {
        if self.rows != rhs.rows || self.cols != rhs.cols {
            return Err(MathError::DomainError(format!(
                "cannot add {}x{} and {}x{} matrices",
                self.rows, self.cols, rhs.rows, rhs.cols
            )));
        }
        let data = (0..self.rows)
            .map(|r| {
                (0..self.cols)
                    .map(|c| self.data[r][c].clone() + rhs.data[r][c].clone())
                    .collect()
            })
            .collect();
        Ok(Self {
            rows: self.rows,
            cols: self.cols,
            data,
        })
    }

    pub fn sub(&self, rhs: &Self) -> Result<Self, MathError> {
        self.add(&rhs.scale(&-Rational::one()))
    }

    pub fn scale(&self, k: &Rational) -> Self {
        let data = self
            .data
            .iter()
            .map(|row| row.iter().map(|v| v.clone() * k.clone()).collect())
            .collect();
        Self {
            rows: self.rows,
            cols: self.cols,
            data,
        }
    }

    pub fn mul(&self, rhs: &Self) -> Result<Self, MathError> {
        if self.cols != rhs.rows {
            return Err(MathError::DomainError(format!(
                "cannot multiply {}x{} and {}x{} matrices",
                self.rows, self.cols, rhs.rows, rhs.cols
            )));
        }
        let mut data = vec![vec![Rational::zero(); rhs.cols]; self.rows];
        for (r, out_row) in data.iter_mut().enumerate() {
            for (c, cell) in out_row.iter_mut().enumerate() {
                let mut sum = Rational::zero();
                for k in 0..self.cols {
                    sum = sum + self.data[r][k].clone() * rhs.data[k][c].clone();
                }
                *cell = sum;
            }
        }
        Ok(Self {
            rows: self.rows,
            cols: rhs.cols,
            data,
        })
    }

    /// Exact determinant over Q via Gaussian elimination.
    pub fn det(&self) -> Result<Rational, MathError> {
        if self.rows != self.cols {
            return Err(MathError::DomainError(
                "determinant requires a square matrix".into(),
            ));
        }
        let n = self.rows;
        let mut a = self.data.clone();
        let mut det = Rational::one();
        for col in 0..n {
            let pivot_row = (col..n).find(|&r| !a[r][col].is_zero());
            let Some(pr) = pivot_row else {
                return Ok(Rational::zero());
            };
            if pr != col {
                a.swap(pr, col);
                det = -det;
            }
            let pivot = a[col][col].clone();
            det = det * pivot.clone();
            for r in (col + 1)..n {
                if !a[r][col].is_zero() {
                    let factor = a[r][col].checked_div(&pivot)?;
                    for c in col..n {
                        a[r][c] = a[r][c].clone() - factor.clone() * a[col][c].clone();
                    }
                }
            }
        }
        Ok(det)
    }

    /// Exact matrix inverse via Gauss-Jordan elimination.
    pub fn inverse(&self) -> Result<Self, MathError> {
        if self.rows != self.cols {
            return Err(MathError::DomainError("inverse requires a square matrix".into()));
        }
        let n = self.rows;
        let mut aug: Vec<Vec<Rational>> = (0..n)
            .map(|r| {
                let mut row = self.data[r].clone();
                row.extend((0..n).map(|c| if r == c { Rational::one() } else { Rational::zero() }));
                row
            })
            .collect();
        for col in 0..n {
            let Some(pr) = (col..n).find(|&r| !aug[r][col].is_zero()) else {
                return Err(MathError::DomainError("matrix is singular (determinant is 0)".into()));
            };
            aug.swap(pr, col);
            let pivot = aug[col][col].clone();
            for cell in &mut aug[col] {
                *cell = cell.checked_div(&pivot)?;
            }
            for r in 0..n {
                if r != col && !aug[r][col].is_zero() {
                    let factor = aug[r][col].clone();
                    for c in 0..(2 * n) {
                        aug[r][c] = aug[r][c].clone() - factor.clone() * aug[col][c].clone();
                    }
                }
            }
        }
        let inv_data = aug.into_iter().map(|row| row[n..].to_vec()).collect();
        Self::new(inv_data)
    }

    /// Solve exact square linear system `A x = b` over Q.
    pub fn solve_linear(&self, b: &[Rational]) -> Result<Vec<Rational>, MathError> {
        if self.rows != self.cols || b.len() != self.rows {
            return Err(MathError::DomainError(format!(
                "linear system size mismatch: {}x{} matrix with vector of length {}",
                self.rows,
                self.cols,
                b.len()
            )));
        }
        let inv = self.inverse()?;
        let rhs = Self::new(b.iter().map(|x| vec![x.clone()]).collect())?;
        let sol = inv.mul(&rhs)?;
        Ok(sol.data.into_iter().map(|mut row| row.remove(0)).collect())
    }
}

impl fmt::Display for Matrix {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let rows: Vec<String> = self
            .data
            .iter()
            .map(|r| {
                let cells: Vec<String> = r.iter().map(ToString::to_string).collect();
                format!("[{}]", cells.join(", "))
            })
            .collect();
        write!(f, "[{}]", rows.join(", "))
    }
}
