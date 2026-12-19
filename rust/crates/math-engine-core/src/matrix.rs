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
        let out = Self {
            rows: self.rows,
            cols: rhs.cols,
            data,
        };
        for r in 0..self.rows {
            let row_a: Vec<_> = self.data[r].iter().map(Rational::to_ratio).collect();
            for c in 0..rhs.cols {
                let col_b: Vec<_> = (0..self.cols).map(|k| rhs.data[k][c].to_ratio()).collect();
                crate::certified!(
                    crate::school::linalg::check_dot_eq(&row_a, &col_b, &out.data[r][c].to_ratio()),
                    "matrix mul entry failed proved dot check"
                );
            }
        }
        Ok(out)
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
            // No pivot: the matrix is singular, and its determinant 0 is checked below like any other.
            let Some(pr) = pivot_row else {
                det = Rational::zero();
                break;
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
        if n == 2 {
            crate::certified!(
                crate::school::linalg::check_mat2_det(
                    &self.data[0][0].to_ratio(),
                    &self.data[0][1].to_ratio(),
                    &self.data[1][0].to_ratio(),
                    &self.data[1][1].to_ratio(),
                    &det.to_ratio(),
                ),
                "2x2 matrix det failed proved check"
            );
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
        let inv = Self::new(inv_data)?;
        if n == 2 {
            crate::certified!(
                crate::school::linalg::check_mat2_inv(
                    &self.data[0][0].to_ratio(),
                    &self.data[0][1].to_ratio(),
                    &self.data[1][0].to_ratio(),
                    &self.data[1][1].to_ratio(),
                    &inv.data[0][0].to_ratio(),
                    &inv.data[0][1].to_ratio(),
                    &inv.data[1][0].to_ratio(),
                    &inv.data[1][1].to_ratio(),
                ),
                "2x2 matrix inverse failed proved check"
            );
        } else {
            let zero_r = Rational::zero().to_ratio();
            let one_r = Rational::one().to_ratio();
            for r in 0..n {
                let row_a: Vec<_> = self.data[r].iter().map(Rational::to_ratio).collect();
                for c in 0..n {
                    let col_inv: Vec<_> = (0..n).map(|k| inv.data[k][c].to_ratio()).collect();
                    let expected = if r == c { &one_r } else { &zero_r };
                    crate::certified!(
                        crate::school::linalg::check_dot_eq(&row_a, &col_inv, expected),
                        "n×n matrix inverse failed proved A * A^-1 == I check"
                    );
                }
            }
        }
        Ok(inv)
    }

    /// Count pivots, skipping columns with no pivot. An augmented system
    /// is inconsistent exactly when its last column adds a pivot.
    fn pivots(&self) -> Result<(usize, bool), MathError> {
        if self.rows.max(self.cols) > 64 {
            return Err(MathError::DomainError("Rank takes at most 64 rows and columns.".into()));
        }
        let mut a = self.data.clone();
        let mut rank = 0;
        for col in 0..self.cols {
            let Some(p) = (rank..self.rows).find(|&i| !a[i][col].is_zero()) else { continue };
            if col + 1 == self.cols { return Ok((rank + 1, true)); }
            a.swap(rank, p);
            let (done, rest) = a.split_at_mut(rank + 1);
            let pivot = &done[rank];
            for row in rest {
                if row[col].is_zero() { continue; }
                let factor = row[col].checked_div(&pivot[col])?;
                for j in col+1..self.cols {
                    row[j] = row[j].clone() - factor.clone() * pivot[j].clone();
                    if row[j].bits() > crate::MAX_BITS {
                        return Err(MathError::DomainError("Matrix entries are too large.".into()));
                    }
                }
            }
            rank += 1;
        }
        Ok((rank, false))
    }

    pub fn rank(&self) -> Result<usize, MathError> { self.pivots().map(|p| p.0) }

    pub fn solution_type(&self) -> Result<&'static str, MathError> {
        if self.cols < 2 {
            return Err(MathError::DomainError("Use an augmented matrix with at least one variable.".into()));
        }
        let (rank, inconsistent) = self.pivots()?;
        Ok(if inconsistent { "none" } else if rank + 1 == self.cols { "one" } else { "infinitely many" })
    }

    /// Read rational entries in row order. Neither flattening nor transposition is allowed.
    pub fn matches(&self, stated:&str) -> bool {
        fn unwrap(s:&str)->Option<&str> {
            s.strip_prefix('[').and_then(|v|v.strip_suffix(']'))
                .or_else(||s.strip_prefix('(').and_then(|v|v.strip_suffix(')')))
        }
        let text = stated.trim();
        // A cell is a number written plainly, or in LaTeX in lowest terms: -\frac{3}{2}, and not \frac{6}{4}.
        let cell = |s: &str| Rational::parse(s).ok().or_else(|| Rational::parse_coded(s).filter(|c| c.lowest).map(|c| c.value));
        let matches = |i:usize, cells:Vec<&str>| {
            cells.len()==self.cols && cells.iter().zip(&self.data[i]).all(|(s,q)| {
                !s.contains(['$', '£', '€', '¢', '°', '%']) && cell(s.trim()).as_ref()==Some(q)
            })
        };
        for style in ["matrix","bmatrix","pmatrix","Bmatrix","vmatrix","Vmatrix"] {
            if let Some(body) = text.strip_prefix(&format!("\\begin{{{style}}}"))
                    .and_then(|s|s.strip_suffix(&format!("\\end{{{style}}}"))) {
                let rows:Vec<_> = body.trim().trim_end_matches("\\\\").split("\\\\").collect();
                return rows.len()==self.rows && rows.iter().enumerate()
                    .all(|(i,s)|matches(i,s.split('&').collect()));
            }
        }
        let Some(mut body)=unwrap(text) else {return false};
        for i in 0..self.rows {
            body=body.trim();
            let Some(end)=body.find([']',')']) else{return false};
            let Some(inside)=unwrap(&body[..=end]) else{return false};
            if !matches(i,inside.split(',').collect()) {return false}
            body=body[end+1..].trim();
            if i+1<self.rows {
                let Some(next)=body.strip_prefix(',') else {return false};
                body=next;
            }
        }
        body.is_empty()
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
        let x: Vec<Rational> = sol.data.into_iter().map(|mut row| row.remove(0)).collect();
        if self.rows == 2 {
            crate::certified!(
                crate::school::linalg::check_system_2x2(
                    &self.data[0][0].to_ratio(),
                    &self.data[0][1].to_ratio(),
                    &b[0].to_ratio(),
                    &self.data[1][0].to_ratio(),
                    &self.data[1][1].to_ratio(),
                    &b[1].to_ratio(),
                    &x[0].to_ratio(),
                    &x[1].to_ratio(),
                ),
                "2x2 linear system failed proved check"
            );
        } else {
            let xr: Vec<_> = x.iter().map(Rational::to_ratio).collect();
            for r in 0..self.rows {
                let row_a: Vec<_> = self.data[r].iter().map(Rational::to_ratio).collect();
                crate::certified!(
                    crate::school::linalg::check_dot_eq(&row_a, &xr, &b[r].to_ratio()),
                    "linear system row failed proved dot check"
                );
            }
        }
        Ok(x)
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
