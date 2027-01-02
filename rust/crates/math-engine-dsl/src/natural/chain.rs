//! Adjacent exact equivalence only. No inference about a prescribed move,
//! requested final form, explanation, or whether the student finished.
use super::{polynomial, residual, sign, Term};
use crate::{ast::BinOp, eval::{eval_binary, values_equal}, helpers::bad, parser::parse_step, DslError};
use math_engine_core::{Region, Value};
use serde::Serialize;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ChainStatus {
    Equivalent,
    Different,
    Refused,
}

#[derive(Debug, Serialize)]
pub struct ChainReport {
    pub ok: bool,
    pub status: ChainStatus,
    /// Number of equivalent transitions before the first failure.
    pub checked: usize,
    /// One-based, counting the caller's starting line as 1.
    pub line: Option<usize>,
    pub error: Option<String>,
}

impl ChainReport {
    pub fn refused(error: String) -> Self {
        Self { ok: false, status: ChainStatus::Refused, checked: 0, line: None, error: Some(error) }
    }
}

enum Line {
    Expression(Value),
    Solutions(Region),
}

enum Issue {
    Different(&'static str),
    Refused(DslError),
}

impl From<DslError> for Issue {
    fn from(error: DslError) -> Self {
        Self::Refused(error)
    }
}

fn same_value(a: &Value, b: &Value) -> Result<(), Issue> {
    if values_equal(a, b)? {
        return Ok(());
    }
    // Failure of a formal identity with non-rational coefficients need
    // not establish numerical inequality.
    if matches!(a, Value::Algebraic(_)) || matches!(b, Value::Algebraic(_)) {
        return Err(bad("Could not establish equality of the exact coefficients.").into());
    }
    Err(Issue::Different("The expressions have different values."))
}

fn solutions(term: &Term, op: BinOp) -> Result<Line, Issue> {
    let p = polynomial(term, None)?;
    let region = Region::solve(&p, sign(op).unwrap()).map_err(DslError::from)?;
    Ok(Line::Solutions(region))
}

fn read(src: &str, previous: Option<&Line>) -> Result<Line, Issue> {
    let mut sides = parse_step(src)?.into_iter();
    let first = sides.next().ok_or_else(|| bad("Expected a math line."))?;
    let Some(second) = sides.next() else {
        let (term, op) = residual(first)?;
        return match op {
            None => Ok(Line::Expression(term.value)),
            Some(op) => solutions(&term, op),
        };
    };
    let left = Term::read(first)?;
    let right = Term::read(second)?;
    let expression = matches!(previous, Some(Line::Expression(_)))
        || left.names.is_empty() && right.names.is_empty();
    // For x = (53-5)/2 = 24 the extra side is an arithmetic claim.
    // Requiring constants here prevents adding or dropping a constraint.
    for side in sides {
        let term = Term::read(side)?;
        if !expression && (!right.names.is_empty() || !term.names.is_empty()) {
            return Err(bad("Write one relation per line, with only numeric work after it.").into());
        }
        same_value(&right.value, &term.value)?;
    }
    if expression {
        same_value(&left.value, &right.value)?;
        return Ok(Line::Expression(left.value));
    }
    let diff = Term {
        names: left.names.union(&right.names).copied().collect(),
        value: eval_binary(BinOp::Sub, left.value, right.value)?,
    };
    solutions(&diff, BinOp::Eq)
}

fn transition(previous: Option<&Line>, src: &str) -> Result<Line, Issue> {
    let next = read(src, previous)?;
    match (previous, &next) {
        (None, _) => {}
        (Some(Line::Expression(a)), Line::Expression(b)) => same_value(a, b)?,
        (Some(Line::Solutions(a)), Line::Solutions(b)) => {
            if a.variable() != b.variable() {
                return Err(bad("Keep the same variable throughout the solution.").into());
            }
            if !a.same_solutions(b).map_err(DslError::from)? {
                return Err(Issue::Different("The real solution set changed."));
            }
        }
        _ => return Err(bad("Keep expressions and equations or inequalities in separate chains.").into()),
    }
    Ok(next)
}

/// Check a caller-supplied start and at least one proposed line. Stop at the
/// first bad link, even when a later answer would agree with the start.
pub fn check_chain<S: AsRef<str>>(start: &str, steps: &[S]) -> ChainReport {
    if !(1..=32).contains(&steps.len()) {
        return ChainReport::refused("Give 1 to 32 steps after the starting line.".into());
    }
    let mut previous = None;
    for (i, src) in std::iter::once(start).chain(steps.iter().map(AsRef::as_ref)).enumerate() {
        match transition(previous.as_ref(), src) {
            Ok(line) => previous = Some(line),
            Err(issue) => {
                let (status, error) = match issue {
                    Issue::Different(message) => (ChainStatus::Different, message.to_string()),
                    Issue::Refused(e) => (ChainStatus::Refused, e.to_string()),
                };
                return ChainReport {
                    ok: false, status, checked: i.saturating_sub(1), line: Some(i + 1), error: Some(error),
                };
            }
        }
    }
    ChainReport { ok: true, status: ChainStatus::Equivalent, checked: steps.len(), line: None, error: None }
}
