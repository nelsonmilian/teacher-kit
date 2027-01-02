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

    /// Classify and solve `A x = b` over Q, certifying unique, inconsistent, and
    /// parametric solutions via the Lean-proved `school::linalg` checkers.
    pub fn solve_linear_system(&self, b: &[Rational]) -> Result<LinearSolution, MathError> {
        let n = self.rows;
        if n != self.cols || b.len() != n || !(1..=16).contains(&n) {
            return Err(MathError::DomainError(format!(
                "linear system size mismatch: {}x{} matrix with vector of length {}",
                self.rows,
                self.cols,
                b.len()
            )));
        }
        let width = 2 * n + 1;
        let mut aug = vec![vec![Rational::zero(); width]; n];
        for r in 0..n {
            for c in 0..n {
                aug[r][c] = self.data[r][c].clone();
            }
            aug[r][n] = b[r].clone();
            aug[r][n + 1 + r] = Rational::one();
        }
        let mut pivot_cols = Vec::new();
        let mut rank = 0usize;
        for col in 0..n {
            let Some(p) = (rank..n).find(|&r| !aug[r][col].is_zero()) else {
                continue;
            };
            aug.swap(rank, p);
            let piv = aug[rank][col].clone();
            for j in 0..width {
                aug[rank][j] = aug[rank][j].checked_div(&piv)?;
            }
            for r in 0..n {
                if r != rank && !aug[r][col].is_zero() {
                    let factor = aug[r][col].clone();
                    for j in 0..width {
                        let sub = factor.clone() * aug[rank][j].clone();
                        aug[r][j] = aug[r][j].clone() - sub;
                        if aug[r][j].bits() > crate::MAX_BITS {
                            return Err(MathError::DomainError("Matrix entries are too large.".into()));
                        }
                    }
                }
            }
            pivot_cols.push(col);
            rank += 1;
        }
        if rank == n {
            return Ok(LinearSolution::Unique(self.solve_linear(b)?));
        }
        for row in &aug[rank..] {
            if !row[n].is_zero() {
                let y: Vec<_> = row[n + 1..width].iter().map(Rational::to_ratio).collect();
                let zero_r = Rational::zero().to_ratio();
                for col in 0..n {
                    let col_a: Vec<_> = (0..n).map(|r| self.data[r][col].to_ratio()).collect();
                    crate::certified!(
                        crate::school::linalg::check_dot_eq(&y, &col_a, &zero_r),
                        "inconsistent linear system failed proved y^T A = 0 check"
                    );
                }
                let bv: Vec<_> = b.iter().map(Rational::to_ratio).collect();
                crate::certified!(
                    crate::school::linalg::check_dot_eq(&y, &bv, &row[n].to_ratio()),
                    "inconsistent linear system failed proved y^T b != 0 check"
                );
                return Ok(LinearSolution::Inconsistent);
            }
        }
        // For a 2x2 rank-1 system with nonzero column 1, pivot on column 1 so x = t is free.
        if n == 2 && rank == 1 && !aug[0][1].is_zero() {
            let piv = aug[0][1].clone();
            for j in 0..width {
                aug[0][j] = aug[0][j].checked_div(&piv)?;
            }
            pivot_cols = vec![1];
        }
        let free_cols: Vec<usize> = (0..n).filter(|c| !pivot_cols.contains(c)).collect();
        let mut particular = vec![Rational::zero(); n];
        for (row_idx, &pcol) in pivot_cols.iter().enumerate() {
            particular[pcol] = aug[row_idx][n].clone();
        }
        let mut directions = Vec::with_capacity(free_cols.len());
        for &fcol in &free_cols {
            let mut dir = vec![Rational::zero(); n];
            dir[fcol] = Rational::one();
            for (row_idx, &pcol) in pivot_cols.iter().enumerate() {
                dir[pcol] = -aug[row_idx][fcol].clone();
            }
            directions.push(dir);
        }
        let pr: Vec<_> = particular.iter().map(Rational::to_ratio).collect();
        let zero_r = Rational::zero().to_ratio();
        for r in 0..n {
            let row_a: Vec<_> = self.data[r].iter().map(Rational::to_ratio).collect();
            crate::certified!(
                crate::school::linalg::check_dot_eq(&row_a, &pr, &b[r].to_ratio()),
                "parametric linear system particular solution failed proved A p == b check"
            );
            for dir in &directions {
                let dr: Vec<_> = dir.iter().map(Rational::to_ratio).collect();
                crate::certified!(
                    crate::school::linalg::check_dot_eq(&row_a, &dr, &zero_r),
                    "parametric linear system nullspace direction failed proved A d == 0 check"
                );
            }
        }
        Ok(LinearSolution::Parametric {
            particular,
            free_cols,
            directions,
        })
    }

    pub fn parametric_value(
        particular: &[Rational],
        directions: &[Vec<Rational>],
        avoid: &[char],
    ) -> Result<crate::Value, MathError> {
        const NAMES: [char; 16] = [
            't', 's', 'u', 'v', 'w', 'r', 'p', 'q', 'k', 'm', 'a', 'b', 'c', 'd', 'f', 'g',
        ];
        let params: Vec<char> = NAMES
            .iter()
            .copied()
            .filter(|c| !avoid.contains(c))
            .take(directions.len())
            .collect();
        if params.len() != directions.len() {
            return Err(MathError::DomainError("Too many free parameters.".into()));
        }
        let mut parts = Vec::with_capacity(particular.len());
        for i in 0..particular.len() {
            let mut active = Vec::new();
            for (j, dir) in directions.iter().enumerate() {
                if !dir[i].is_zero() {
                    active.push((params[j], dir[i].clone()));
                }
            }
            let part = match active.as_slice() {
                [] => crate::Value::Rational(particular[i].clone()),
                [(param, coeff)] => {
                    crate::Value::Poly(crate::Poly::new(*param, vec![particular[i].clone(), coeff.clone()]))
                }
                many => {
                    let mut sp = crate::Sparse::constant(particular[i].clone());
                    for (param, coeff) in many {
                        sp = sp.add(&crate::Sparse::variable(*param).scale(coeff)?)?;
                    }
                    crate::Value::Multi(sp)
                }
            };
            parts.push(part);
        }
        Ok(crate::Structured::Parametric { parts, params }.value())
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum LinearSolution {
    Unique(Vec<Rational>),
    Inconsistent,
    Parametric {
        particular: Vec<Rational>,
        free_cols: Vec<usize>,
        directions: Vec<Vec<Rational>>,
    },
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::school::linalg::check_dot_eq;

    fn q(n: i64) -> Rational {
        Rational::from_i64(n)
    }

    #[test]
    fn solve_linear_system_handles_unique_inconsistent_and_dependent_systems() {
        // Unique 2x2: x + y = 5, x - y = 1 => (3, 2)
        let a = Matrix::new(vec![vec![q(1), q(1)], vec![q(1), q(-1)]]).unwrap();
        assert_eq!(
            a.solve_linear_system(&[q(5), q(1)]).unwrap(),
            LinearSolution::Unique(vec![q(3), q(2)])
        );

        // Inconsistent 2x2: x + y = 2, 2x + 2y = 5
        let b = Matrix::new(vec![vec![q(1), q(1)], vec![q(2), q(2)]]).unwrap();
        assert_eq!(
            b.solve_linear_system(&[q(2), q(5)]).unwrap(),
            LinearSolution::Inconsistent
        );

        // Dependent 2x2: x + y = 2, 2x + 2y = 4 => (0, 2) + t*(1, -1)
        match b.solve_linear_system(&[q(2), q(4)]).unwrap() {
            LinearSolution::Parametric {
                particular,
                free_cols,
                directions,
            } => {
                assert_eq!(free_cols, vec![0]);
                assert_eq!(particular, vec![q(0), q(2)]);
                assert_eq!(directions, vec![vec![q(1), q(-1)]]);
            }
            other => panic!("expected parametric solution, got {other:?}"),
        }

        // Dependent 2x2 vertical line: x = 3, 2x = 6 => (3, 0) + t*(0, 1)
        let v = Matrix::new(vec![vec![q(1), q(0)], vec![q(2), q(0)]]).unwrap();
        match v.solve_linear_system(&[q(3), q(6)]).unwrap() {
            LinearSolution::Parametric {
                particular,
                free_cols,
                directions,
            } => {
                assert_eq!(free_cols, vec![1]);
                assert_eq!(particular, vec![q(3), q(0)]);
                assert_eq!(directions, vec![vec![q(0), q(1)]]);
            }
            other => panic!("expected parametric solution, got {other:?}"),
        }

        // Dependent 3x3 rank-1: x + y + z = 1
        let c = Matrix::new(vec![
            vec![q(1), q(1), q(1)],
            vec![q(2), q(2), q(2)],
            vec![q(-1), q(-1), q(-1)],
        ])
        .unwrap();
        match c.solve_linear_system(&[q(1), q(2), q(-1)]).unwrap() {
            LinearSolution::Parametric {
                particular,
                free_cols,
                directions,
            } => {
                assert_eq!(free_cols, vec![1, 2]);
                assert_eq!(particular, vec![q(1), q(0), q(0)]);
                assert_eq!(directions.len(), 2);
                let val = Matrix::parametric_value(&particular, &directions, &[]).unwrap();
                assert_eq!(val.to_string(), "(-s - t + 1, t, s)");
            }
            other => panic!("expected parametric solution, got {other:?}"),
        }

        // Mutation controls: check_dot_eq rejects mutated certificate vectors.
        let y_good = [q(-2).to_ratio(), q(1).to_ratio()];
        let y_bad = [q(-1).to_ratio(), q(1).to_ratio()];
        let col0 = [q(1).to_ratio(), q(2).to_ratio()];
        let zero = q(0).to_ratio();
        assert!(check_dot_eq(&y_good, &col0, &zero));
        assert!(!check_dot_eq(&y_bad, &col0, &zero));

        let row = [q(1).to_ratio(), q(1).to_ratio()];
        let p_good = [q(0).to_ratio(), q(2).to_ratio()];
        let p_bad = [q(0).to_ratio(), q(3).to_ratio()];
        assert!(check_dot_eq(&row, &p_good, &q(2).to_ratio()));
        assert!(!check_dot_eq(&row, &p_bad, &q(2).to_ratio()));

        let d_good = [q(1).to_ratio(), q(-1).to_ratio()];
        let d_bad = [q(1).to_ratio(), q(1).to_ratio()];
        assert!(check_dot_eq(&row, &d_good, &zero));
        assert!(!check_dot_eq(&row, &d_bad, &zero));
    }
}
