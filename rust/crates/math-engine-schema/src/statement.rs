//! Exact independent check of a small, univariate MathJSON-style statement.
//! Record the zeros of every divisor before any cancellation, including in nested quotients.
use math_engine_core::{solve_poly, MathError, Poly, Rational, Value};
use serde::{Deserialize, Serialize};
use serde_json::Value as Json;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "operation", rename_all = "snake_case", deny_unknown_fields)]
pub enum Statement {
    Isolate(crate::linear::Lesson),
    PowerRoots(crate::power::Lesson),
    Evaluate {
        statement: Json,
    },
    Solve {
        variable: char,
        domain: String,
        statement: Json,
        #[serde(default)]
        requires: Vec<Json>,
    },
}

fn invalid(reason: &str) -> MathError {
    MathError::DomainError(reason.into())
}

fn bounded(p: Poly) -> Result<Poly, MathError> {
    // Small coefficients need no BigInt conversions in the common case.
    let oversized = |c: &Rational| {
        c.bits() >= 30
            && [c.numer(), c.denom()]
                .iter()
                .any(|part| u32::try_from(part.magnitude()).map_or(true, |n| n > 1_000_000_000))
    };
    if p.degree().unwrap_or(0) > 8 || p.coeffs.iter().any(oversized) {
        return Err(invalid("use degree at most 8 and coefficients up to one billion"));
    }
    Ok(p)
}

struct Reader<'a> {
    var: Option<char>,
    given: Option<&'a Json>,
    remaining: usize,
    excluded: Vec<Poly>,
}

struct Ratio {
    n: Poly,
    d: Poly,
}

impl Reader<'_> {
    fn integer(&self, node: &Json) -> Option<i64> {
        let value = if let Some([head, name]) = node.as_array().map(Vec::as_slice) {
            let key = name.as_str()?;
            if head != "Given"
                || !key.starts_with(|c: char| c.is_ascii_lowercase())
                || !key
                    .bytes()
                    .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == b'_')
            {
                return None;
            }
            self.given?.get(key)?
        } else {
            node
        };
        value.as_i64().filter(|n| n.unsigned_abs() <= 1_000_000)
    }

    fn exclude(&mut self, p: Poly) -> Result<(), MathError> {
        if p.is_zero() {
            return Err(invalid("a denominator or required difference is identically zero"));
        }
        if p.degree() != Some(0) && !self.excluded.contains(&p) {
            self.excluded.push(p);
        }
        Ok(())
    }

    fn read(&mut self, node: &Json, depth: usize) -> Result<Ratio, MathError> {
        if self.remaining == 0 || depth > 16 {
            return Err(invalid("use at most 96 expressions and 16 levels"));
        }
        self.remaining -= 1;
        let x = self.var.unwrap_or('x');
        let one = || Poly::constant(x, Rational::one());
        if let Some(n) = self.integer(node) {
            return Ok(Ratio {
                n: Poly::constant(x, Rational::from_i64(n)),
                d: one(),
            });
        }
        if self.var.is_some() && node.as_str().is_some_and(|s| s.len() == 1 && s.starts_with(x)) {
            return Ok(Ratio {
                n: Poly::variable(x),
                d: one(),
            });
        }
        let Some([op, left, right]) = node.as_array().map(Vec::as_slice) else {
            return Err(invalid("expected an integer, variable or expression"));
        };
        let a = self.read(left, depth + 1)?;
        if op == "Power" {
            let Some(power) = right.as_u64().filter(|n| (1..=8).contains(n)) else {
                return Err(invalid("a power takes an exponent from 1 to 8"));
            };
            let pow = |p: &Poly| (1..power).try_fold(p.clone(), |v, _| bounded(v.mul(p)?));
            return Ok(Ratio {
                n: pow(&a.n)?,
                d: pow(&a.d)?,
            });
        }
        let b = self.read(right, depth + 1)?;
        let (n, d) = match op.as_str() {
            Some("Add") => (a.n.mul(&b.d)?.add(&b.n.mul(&a.d)?)?, a.d.mul(&b.d)?),
            Some("Subtract") => (a.n.mul(&b.d)?.sub(&b.n.mul(&a.d)?)?, a.d.mul(&b.d)?),
            Some("Multiply") => (a.n.mul(&b.n)?, a.d.mul(&b.d)?),
            Some("Divide" | "Rational") => {
                if op == "Rational" && (self.integer(left).is_none() || self.integer(right).is_none()) {
                    return Err(invalid("Rational takes two integers"));
                }
                let d = a.d.mul(&b.n)?;
                self.exclude(b.n)?;
                (a.n.mul(&b.d)?, d)
            }
            _ => return Err(invalid("unknown operation in the expression")),
        };
        Ok(Ratio {
            n: bounded(n)?,
            d: bounded(d)?,
        })
    }

    fn gap(&mut self, node: &Json, head: &str) -> Result<Poly, MathError> {
        let (left, right) = match node.as_array().map(Vec::as_slice) {
            Some([op, left, right]) if op == head => (left, right),
            _ => return Err(invalid(&format!("expected {head} with two sides"))),
        };
        let a = self.read(left, 0)?;
        let b = self.read(right, 0)?;
        bounded(a.n.mul(&b.d)?.sub(&b.n.mul(&a.d)?)?)
    }
}

impl Statement {
    pub fn result(&self, given: Option<&Json>) -> Result<Value, MathError> {
        let mut reader = Reader {
            given,
            var: None,
            remaining: 96,
            excluded: Vec::new(),
        };
        match self {
            Self::Isolate(_) | Self::PowerRoots(_) => Err(invalid("use a top-level DSL problem for a generated lesson")),
            Self::Evaluate { statement } => {
                let r = reader.read(statement, 0)?;
                let n = r.n.coeffs.first().cloned().unwrap_or_else(Rational::zero);
                let d = r.d.coeffs.first().ok_or_else(|| invalid("division by zero"))?;
                Ok(Value::Rational(n.checked_div(d)?))
            }
            Self::Solve {
                statement,
                variable,
                domain,
                requires,
            } => {
                if domain != "real" || !variable.is_ascii_alphabetic() || requires.len() > 8 {
                    return Err(invalid(
                        "use a single variable over the reals with at most eight NotEqual conditions",
                    ));
                }
                reader.var = Some(*variable);
                let mut equation = reader.gap(statement, "Equal")?;
                for guard in requires {
                    let diff = reader.gap(guard, "NotEqual")?;
                    reader.exclude(diff)?;
                }
                if equation.is_zero() {
                    return Err(invalid("an identity does not have a finite solution set"));
                }
                // Removing the GCD once can leave a repeated excluded root.
                for divisor in reader.excluded {
                    while equation.degree() != Some(0) {
                        let common = equation.gcd(&divisor)?;
                        if common.degree() == Some(0) {
                            break;
                        }
                        equation = bounded(equation.div_rem(&common)?.0)?;
                    }
                }
                // The degree and coefficient bounds apply to every intermediate.
                // The solver either returns a complete real set or an error.
                Ok(Value::Set(solve_poly(&equation, false)?))
            }
        }
    }
}
