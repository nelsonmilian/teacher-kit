use serde::{Deserialize, Serialize};

use crate::{MathError, Poly, Rational};

/// One line in a two-column algebraic proof.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct ProofStep {
    pub statement: String,
    pub reason: String,
}

/// Machine-checked result for one proof step or an entire two-column algebraic proof.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct ProofReport {
    pub ok: bool,
    pub errors: Vec<String>,
}

/// Parse a simple linear/polynomial expression in one variable (e.g. `2x + 3`, `3(x - 4)`, `-x/2 + 5`)
/// into an exact canonical `Poly`.
pub fn parse_linear_poly(raw: &str, var: char) -> Result<Poly, MathError> {
    let cleaned = raw
        .replace("\\(", "")
        .replace("\\)", "")
        .replace("\\times", "*")
        .replace("\\cdot", "*")
        .replace('−', "-")
        .replace(' ', "");
    let mut p = ExprParser {
        bytes: cleaned.as_bytes(),
        pos: 0,
        var,
    };
    let poly = p.parse_add()?;
    if p.pos != p.bytes.len() {
        return Err(MathError::ParseError(format!(
            "unexpected trailing text {:?} in {raw:?}",
            &cleaned[p.pos..]
        )));
    }
    Ok(poly)
}

/// Parse an equation `LHS = RHS` into `(lhs_poly, rhs_poly)`.
pub fn parse_equation(raw: &str, var: char) -> Result<(Poly, Poly), MathError> {
    let parts: Vec<&str> = raw.split('=').collect();
    if parts.len() != 2 {
        return Err(MathError::ParseError(format!(
            "expected one '=' in equation {raw:?}"
        )));
    }
    Ok((
        parse_linear_poly(parts[0], var)?,
        parse_linear_poly(parts[1], var)?,
    ))
}

/// Verify every step of a two-column algebraic proof mechanically!
/// Checks that each line's equation follows legitimately from the previous line by its stated reason
/// (closing Gap #2: intermediate algebraic steps like `2x + 3 = 11` -> `2x = 14` are rejected!).
pub fn verify_algebraic_proof(steps: &[ProofStep], var: char) -> ProofReport {
    if steps.is_empty() {
        return ProofReport {
            ok: false,
            errors: vec!["proof has no steps".into()],
        };
    }
    let mut errors = Vec::new();
    let mut parsed: Vec<(Poly, Poly)> = Vec::with_capacity(steps.len());
    for (idx, step) in steps.iter().enumerate() {
        match parse_equation(&step.statement, var) {
            Ok(eq) => parsed.push(eq),
            Err(e) => {
                errors.push(format!("line {}: cannot parse '{}': {e}", idx + 1, step.statement));
                return ProofReport { ok: false, errors };
            }
        }
    }

    for i in 1..steps.len() {
        let (prev_l, prev_r) = &parsed[i - 1];
        let (cur_l, cur_r) = &parsed[i];
        let reason = steps[i].reason.to_lowercase();

        let prev_diff = match prev_l.sub(prev_r) {
            Ok(d) => d,
            Err(e) => {
                errors.push(format!("line {}: {e}", i + 1));
                continue;
            }
        };
        let cur_diff = match cur_l.sub(cur_r) {
            Ok(d) => d,
            Err(e) => {
                errors.push(format!("line {}: {e}", i + 1));
                continue;
            }
        };

        let valid = if reason.contains("symmetric") {
            cur_l == prev_r && cur_r == prev_l
        } else if reason.contains("addition") || reason.contains("subtraction") {
            // Adding or subtracting the same polynomial k on both sides preserves L - R identically!
            cur_diff == prev_diff
        } else if reason.contains("multiplication") || reason.contains("division") {
            // Multiplying or dividing both sides by a nonzero rational k scales (L - R) by k!
            is_nonzero_rational_multiple(&prev_diff, &cur_diff)
        } else if reason.contains("distributive")
            || reason.contains("combine")
            || reason.contains("simplify")
            || reason.contains("commutative")
            || reason.contains("associative")
            || reason.contains("identity")
        {
            // Simplifying either side preserves BOTH sides identically: cur_l == prev_l && cur_r == prev_r
            // (or overall algebraic equivalence cur_diff == prev_diff).
            cur_l == prev_l && cur_r == prev_r
        } else {
            // General equivalence fallback: normalized polynomials must be nonzero scalar multiples.
            is_nonzero_rational_multiple(&prev_diff, &cur_diff)
        };

        if !valid {
            errors.push(format!(
                "line {} ('{}') does not follow from line {} ('{}') by reason '{}'",
                i + 1,
                steps[i].statement,
                i,
                steps[i - 1].statement,
                steps[i].reason
            ));
        }
    }

    ProofReport {
        ok: errors.is_empty(),
        errors,
    }
}

fn is_nonzero_rational_multiple(a: &Poly, b: &Poly) -> bool {
    if a.is_zero() || b.is_zero() {
        return a.is_zero() && b.is_zero();
    }
    if a.degree() != b.degree() {
        return false;
    }
    let (Some(la), Some(lb)) = (a.leading(), b.leading()) else {
        return false;
    };
    let Ok(k) = lb.checked_div(la) else {
        return false;
    };
    if k.is_zero() {
        return false;
    }
    &a.scale(&k) == b
}

struct ExprParser<'a> {
    bytes: &'a [u8],
    pos: usize,
    var: char,
}

impl<'a> ExprParser<'a> {
    fn peek(&self) -> Option<u8> {
        self.bytes.get(self.pos).copied()
    }

    fn bump(&mut self) -> Option<u8> {
        let b = self.peek()?;
        self.pos += 1;
        Some(b)
    }

    fn parse_add(&mut self) -> Result<Poly, MathError> {
        let mut left = self.parse_mul()?;
        while let Some(b) = self.peek() {
            match b {
                b'+' => {
                    self.bump();
                    let right = self.parse_mul()?;
                    left = left.add(&right)?;
                }
                b'-' => {
                    self.bump();
                    let right = self.parse_mul()?;
                    left = left.sub(&right)?;
                }
                _ => break,
            }
        }
        Ok(left)
    }

    fn parse_mul(&mut self) -> Result<Poly, MathError> {
        let mut left = self.parse_unary()?;
        loop {
            match self.peek() {
                Some(b'*') => {
                    self.bump();
                    let right = self.parse_unary()?;
                    left = left.mul(&right)?;
                }
                Some(b'/') => {
                    self.bump();
                    let right = self.parse_unary()?;
                    let (q, rem) = left.div_rem(&right)?;
                    if !rem.is_zero() {
                        return Err(MathError::DomainError(
                            "non-exact polynomial division in proof step".into(),
                        ));
                    }
                    left = q;
                }
                // Implicit multiplication: `2x`, `3(x - 1)`, `(x+1)(x-1)`
                Some(b) if b == self.var as u8 || b == b'(' => {
                    let right = self.parse_unary()?;
                    left = left.mul(&right)?;
                }
                _ => break,
            }
        }
        Ok(left)
    }

    fn parse_unary(&mut self) -> Result<Poly, MathError> {
        if self.peek() == Some(b'-') {
            self.bump();
            return Ok(self.parse_unary()?.neg());
        }
        if self.peek() == Some(b'+') {
            self.bump();
            return self.parse_unary();
        }
        self.parse_pow()
    }

    fn parse_pow(&mut self) -> Result<Poly, MathError> {
        let base = self.parse_primary()?;
        if self.peek() == Some(b'^') {
            self.bump();
            let exp_start = self.pos;
            while self.peek().is_some_and(|c| c.is_ascii_digit()) {
                self.bump();
            }
            let exp_str = std::str::from_utf8(&self.bytes[exp_start..self.pos])
                .map_err(|_| MathError::ParseError("invalid exponent".into()))?;
            let exp: u32 = exp_str
                .parse()
                .map_err(|_| MathError::ParseError("exponent must be a small integer".into()))?;
            if exp > 64 {
                return Err(MathError::ParseError("exponent must be a small integer".into()));
            }
            let mut acc = Poly::constant(self.var, Rational::one());
            for _ in 0..exp {
                acc = acc.mul(&base)?;
            }
            Ok(acc)
        } else {
            Ok(base)
        }
    }

    fn parse_primary(&mut self) -> Result<Poly, MathError> {
        match self.peek() {
            Some(b'(') => {
                self.bump();
                let inner = self.parse_add()?;
                if self.bump() != Some(b')') {
                    return Err(MathError::ParseError("unclosed '('".into()));
                }
                Ok(inner)
            }
            Some(b) if b == self.var as u8 => {
                self.bump();
                Ok(Poly::variable(self.var))
            }
            Some(b'0'..=b'9') => {
                let start = self.pos;
                while self.peek().is_some_and(|c| c.is_ascii_digit() || c == b'.') {
                    self.bump();
                }
                let s = std::str::from_utf8(&self.bytes[start..self.pos])
                    .map_err(|_| MathError::ParseError("invalid number".into()))?;
                Ok(Poly::constant(self.var, Rational::parse(s)?))
            }
            other => Err(MathError::ParseError(format!(
                "unexpected {:?} in polynomial expression",
                other.map(|c| c as char)
            ))),
        }
    }
}
