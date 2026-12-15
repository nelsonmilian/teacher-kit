//! Exact, task-bound linear lessons. Preserve the operations the learner sees,
//! independently of reducing both sides to their affine coefficients.
use crate::{Comparison, MathError, Rational as Q, Region, Sparse, Value};
use serde::{Deserialize, Serialize};

mod order;
use order::{Sign, Solution};

type Result<T> = std::result::Result<T, MathError>;
pub type Line = [String; 3];
fn invalid(s: &str) -> MathError {
    MathError::ParseError(s.into())
}
fn outside(s: &str) -> MathError {
    MathError::TypeError(s.into())
}
fn limit() -> MathError {
    MathError::Overflow("linear lesson exceeds its expression or number limit".into())
}

impl Sign {
    fn read(s: &str) -> Result<Self> {
        Ok(match s {
            "=" => Self::Eq,
            "<" => Self::Lt,
            ">" => Self::Gt,
            "<=" | "≤" => Self::Le,
            ">=" | "≥" => Self::Ge,
            _ => return Err(invalid("expected one comparison sign")),
        })
    }
    fn text(self) -> &'static str {
        match self {
            Self::Eq => "=",
            Self::Lt => "<",
            Self::Le => "<=",
            Self::Gt => ">",
            Self::Ge => ">=",
        }
    }
    fn shade(self, n: &Q) -> Option<Line> {
        let ray = self.ray()?;
        let direction = if ray.left { "left" } else { "right" };
        let edge = if ray.closed { "closed" } else { "open" };
        Some([n.to_string(), direction.into(), edge.into()])
    }
}

/// A certificate consists of data, never executable code or a free-text justification.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Rule {
    Swap,
    Add,
    Subtract,
    Multiply,
    Divide,
    SubtractFrom,
}
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Step {
    pub rule: Rule,
    pub operand: Option<String>,
    pub after: Line,
}
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Outcome {
    Isolated,
    All,
    Empty,
}
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Derivation {
    pub input: Line,
    pub variable: char,
    pub benchmark: Option<&'static str>,
    pub steps: Vec<Step>,
    pub answer: Value,
    pub shade: Option<Line>,
    pub outcome: Outcome,
}

impl order::Scalar for Q {
    type Error = MathError;

    fn cmp_zero(&self) -> std::cmp::Ordering {
        self.cmp(&Q::zero())
    }

    fn quotient(self, divisor: Self) -> Result<Self> {
        self.checked_div(&divisor)
    }
}

type Affine = order::Affine<Q>;

impl Affine {
    fn constant(n: Q) -> Self {
        Self { a: Q::zero(), b: n }
    }
    fn map(&self, scale: &Q, shift: &Q) -> Self {
        Self {
            a: self.a.clone() * scale.clone(),
            b: self.b.clone() * scale.clone() + shift.clone(),
        }
    }
    fn show(&self, x: char) -> String {
        if self.a.is_zero() {
            return self.b.to_string();
        }
        let term = if self.a.is_one() {
            x.to_string()
        } else if self.a == Q::from_i64(-1) {
            format!("-{x}")
        } else if self.a.is_integer() {
            format!("{}{x}", self.a)
        } else {
            format!("({})*{x}", self.a)
        };
        if self.b.is_zero() {
            term
        } else {
            format!(
                "{term} {} {}",
                if self.b.is_negative() { "-" } else { "+" },
                self.b.abs()
            )
        }
    }
}

// An inverse operation records what was inside it, so dividing a grouped
// expression first and subtracting a shift first have different witnesses.
struct Inverse {
    rule: Rule,
    operand: Q,
    inside: Affine,
}
struct Expression {
    value: Affine,
    variable: bool,
    inverses: Vec<Inverse>,
}
impl Expression {
    fn constant(n: Q) -> Self {
        Self {
            value: Affine::constant(n),
            variable: false,
            inverses: vec![],
        }
    }
    fn attach(mut self, rule: Rule, n: Q, scale: Q, shift: Q) -> Result<Self> {
        let value = self.value.map(&scale, &shift);
        if value.a.bits() > 384 || value.b.bits() > 384 {
            return Err(limit());
        }
        if self.variable {
            // A rational coefficient is often written across a fraction bar,
            // as in -x/5 or 2(x+1)/3. Fold just the adjacent scale and
            // divisor (or outer negation), never a shift across a group.
            let fraction = self.inverses.last().is_some_and(|previous| {
                (rule == Rule::Multiply && previous.rule == Rule::Divide)
                    || (rule == Rule::Divide
                        && n == Q::from_i64(-1)
                        && matches!(previous.rule, Rule::Multiply | Rule::Divide))
            });
            if fraction {
                let previous = self.inverses.last_mut().unwrap();
                let factor = if previous.rule == Rule::Multiply {
                    Q::one().checked_div(&previous.operand)?
                } else {
                    previous.operand.clone()
                };
                previous.rule = Rule::Divide;
                previous.operand = factor * scale;
                if previous.operand.bits() > 384 {
                    return Err(limit());
                }
            } else {
                self.inverses.push(Inverse {
                    rule,
                    operand: n,
                    inside: self.value,
                });
            }
        }
        self.value = value;
        Ok(self)
    }
    fn combine(self, op: u8, other: Self) -> Result<Self> {
        if op == b'/' && other.variable {
            return Err(outside("a variable divisor is outside the linear language"));
        }
        if self.variable && other.variable {
            return Err(outside("use one occurrence of the unknown on a side"));
        }
        let reverse = other.variable;
        let (expr, n) = if reverse {
            (other, self.value.b)
        } else {
            (self, other.value.b)
        };
        match op {
            b'+' => expr.attach(Rule::Subtract, n.clone(), Q::one(), n),
            b'-' if reverse => expr.attach(Rule::SubtractFrom, n.clone(), Q::from_i64(-1), n),
            b'-' => expr.attach(Rule::Add, n.clone(), Q::one(), -n),
            b'*' => expr.attach(Rule::Divide, n.clone(), n, Q::zero()),
            b'/' => expr.attach(
                Rule::Multiply,
                n.clone(),
                Q::one().checked_div(&n)?,
                Q::zero(),
            ),
            _ => Err(invalid("unknown arithmetic operator")),
        }
    }
}

// Explicit products and the classroom forms 3x, 3(x+1), (2/3)x. Decimal
// tokens are read from the source as exact rationals. No floating-point parse.
struct Reader<'a> {
    text: &'a str,
    pos: usize,
    variable: Option<char>,
    atoms: usize,
}
impl Reader<'_> {
    fn peek(&mut self) -> u8 {
        let b = self.text.as_bytes();
        while self.pos < b.len() && b[self.pos].is_ascii_whitespace() {
            self.pos += 1;
        }
        b.get(self.pos).copied().unwrap_or(0)
    }
    fn expression(&mut self, min: u8, depth: usize) -> Result<Expression> {
        if depth > 24 || self.atoms >= 96 {
            return Err(limit());
        }
        self.atoms += 1;
        let start = self.peek();
        let mut lhs = match start {
            b'(' => {
                self.pos += 1;
                let x = self.expression(0, depth + 1)?;
                if self.peek() != b')' {
                    return Err(invalid("missing closing parenthesis"));
                }
                self.pos += 1;
                x
            }
            b'-' | b'+' => {
                self.pos += 1;
                let x = self.expression(3, depth + 1)?;
                if start == b'-' {
                    Expression::constant(Q::from_i64(-1)).combine(b'*', x)?
                } else {
                    x
                }
            }
            b'0'..=b'9' | b'.' => {
                let at = self.pos;
                while let Some(b'0'..=b'9' | b'.') = self.text.as_bytes().get(self.pos) {
                    self.pos += 1;
                }
                let token = &self.text[at..self.pos];
                if token.len() > 120 {
                    return Err(limit());
                }
                let n = Q::parse(token)?;
                if n.bits() > 384 {
                    return Err(limit());
                }
                Expression::constant(n)
            }
            c if c.is_ascii_alphabetic() => {
                self.pos += 1;
                let name = c as char;
                if self.variable.replace(name).is_some_and(|x| x != name) {
                    return Err(outside("use just one unknown"));
                }
                Expression {
                    value: Affine {
                        a: Q::one(),
                        b: Q::zero(),
                    },
                    variable: true,
                    inverses: vec![],
                }
            }
            _ => return Err(invalid("expected a number, letter or group")),
        };
        loop {
            let next = self.peek();
            let (prec, op, implicit) = match next {
                b'+' | b'-' => (1, next, false),
                b'*' | b'/' => (2, next, false),
                c if c == b'(' || c.is_ascii_alphabetic() => (2, b'*', true),
                b'^' => return Err(outside("powers are outside the linear language")),
                _ => break,
            };
            if prec < min {
                break;
            }
            if !implicit {
                self.pos += 1;
            }
            let rhs = self.expression(prec + 1, depth + 1)?;
            lhs = lhs.combine(op, rhs)?;
        }
        Ok(lhs)
    }
}
fn read_side(text: &str, variable: &mut Option<char>) -> Result<Expression> {
    if text.len() > 512 {
        return Err(limit());
    }
    if !text.is_ascii() || text.chars().any(char::is_control) {
        return Err(invalid("unsupported notation"));
    }
    let mut p = Reader {
        text,
        pos: 0,
        variable: *variable,
        atoms: 0,
    };
    let value = p.expression(0, 0)?;
    p.peek();
    if p.pos != text.len() {
        return Err(invalid("unexpected trailing math"));
    }
    *variable = p.variable;
    Ok(value)
}

struct Task {
    input: Line,
    left: Expression,
    sign: Sign,
    right: Expression,
    variable: char,
}
impl Task {
    fn parse(raw: &str) -> Result<Self> {
        if raw.len() > 512 {
            return Err(limit());
        }
        let text = raw
            .replace('≤', "<=")
            .replace('≥', ">=")
            .replace('−', "-")
            .replace(['·', '×'], "*")
            .replace('÷', "/");
        let at = text
            .find(['=', '<', '>'])
            .ok_or_else(|| invalid("expected a relation"))?;
        let len = if text[at..].starts_with("<=") || text[at..].starts_with(">=") {
            2
        } else {
            1
        };
        let input: Line = [
            text[..at].trim().into(),
            text[at..at + len].into(),
            text[at + len..].trim().into(),
        ];
        let sign = Sign::read(&input[1])?;
        let mut var = None;
        let left = read_side(&input[0], &mut var)?;
        let right = read_side(&input[2], &mut var)?;
        let variable = var.ok_or_else(|| outside("a linear lesson needs an unknown"))?;
        Ok(Self {
            input,
            left,
            sign,
            right,
            variable,
        })
    }

    fn benchmark(&self) -> Option<&'static str> {
        if self.left.variable == self.right.variable {
            return None;
        }
        let steps = self
            .left
            .inverses
            .iter()
            .chain(&self.right.inverses)
            .collect::<Vec<_>>();
        let scale = |r: Rule| matches!(r, Rule::Divide | Rule::Multiply);
        match (self.sign, steps.as_slice()) {
            (Sign::Eq, [a, b]) if scale(a.rule) != scale(b.rule) => Some("MA.7.AR.2.2"),
            (Sign::Eq, _) => None,
            (_, [_]) => Some("MA.7.AR.2.1"),
            _ => None,
        }
    }

    fn propose(&self) -> Result<Vec<Step>> {
        let swap = self.right.variable;
        let (mut sign, constant) = self
            .sign
            .orient(swap, &self.left.value.b, &self.right.value.b);
        let mut bound = constant.clone();
        let ops = if swap {
            &self.right.inverses
        } else {
            &self.left.inverses
        };
        let mut steps = vec![];
        if swap {
            steps.push(Step {
                rule: Rule::Swap,
                operand: None,
                after: [
                    self.input[2].clone(),
                    sign.text().into(),
                    self.input[0].clone(),
                ],
            });
        }
        for inv in ops.iter().rev() {
            let (mut rule, mut n) = (inv.rule, inv.operand.clone());
            if n.is_negative() && matches!(rule, Rule::Add | Rule::Subtract) {
                rule = if rule == Rule::Add {
                    Rule::Subtract
                } else {
                    Rule::Add
                };
                n = -n;
            }
            bound = match rule {
                Rule::Add => bound + n.clone(),
                Rule::Subtract => bound - n.clone(),
                Rule::SubtractFrom => {
                    let (next_sign, next_bound) = sign.subtract_from(n.clone(), bound);
                    sign = next_sign;
                    next_bound
                }
                Rule::Multiply | Rule::Divide => {
                    if n.is_negative() {
                        sign = sign.flip();
                    }
                    if rule == Rule::Multiply {
                        bound * n.clone()
                    } else {
                        bound.checked_div(&n)?
                    }
                }
                Rule::Swap => unreachable!(),
            };
            steps.push(Step {
                rule,
                operand: Some(n.to_string()),
                after: [
                    inv.inside.show(self.variable),
                    sign.text().into(),
                    bound.to_string(),
                ],
            });
        }
        Ok(steps)
    }
}

fn operand(raw: &str) -> Result<Q> {
    if raw.len() > 235 || raw.is_empty() {
        return Err(limit());
    }
    let digits = |s: &str| !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit());
    let token = raw.strip_prefix('-').unwrap_or(raw);
    if !(digits(token)
        || token
            .split_once('/')
            .is_some_and(|(a, b)| digits(a) && digits(b))
        || token
            .split_once('.')
            .is_some_and(|(a, b)| (a.is_empty() || digits(a)) && digits(b)))
    {
        return Err(invalid("the operand must be one rational number"));
    }
    Q::parse(raw)
}

/// A written isolated answer has a single bare letter at one end, with
/// an exact number at the other. Keep this separate from equivalence.
pub fn isolated(raw: &str, variable: char) -> bool {
    let Ok(t) = Task::parse(raw) else {
        return false;
    };
    t.variable == variable
        && ((t.input[0] == variable.to_string() && operand(&t.input[2]).is_ok())
            || (t.input[2] == variable.to_string() && operand(&t.input[0]).is_ok()))
}

fn replay(t: &Task, steps: &[Step], goal: Sign, bound: &Q) -> Result<()> {
    let (mut left, mut sign, mut right) = (t.left.value.clone(), t.sign, t.right.value.clone());
    let mut var = Some(t.variable);
    if steps.len() > 16 {
        return Err(limit());
    }
    for (i, step) in steps.iter().enumerate() {
        let (l, op, r) = if step.rule == Rule::Swap && step.operand.is_none() {
            (right.clone(), sign.flip(), left.clone())
        } else {
            let arg = operand(
                step.operand
                    .as_deref()
                    .ok_or_else(|| invalid("missing operand"))?,
            )?;
            // All supported non-swap moves are invertible maps y -> k*y + d.
            let (k, d) = match step.rule {
                Rule::Add => (Q::one(), arg),
                Rule::Subtract => (Q::one(), -arg),
                Rule::SubtractFrom => (Q::from_i64(-1), arg),
                Rule::Multiply => (arg, Q::zero()),
                Rule::Divide => (Q::one().checked_div(&arg)?, Q::zero()),
                Rule::Swap => return Err(invalid("swap takes no operand")),
            };
            if k.is_zero() {
                return Err(invalid("multiplication by zero is irreversible"));
            }
            (
                left.map(&k, &d),
                if k.is_negative() { sign.flip() } else { sign },
                right.map(&k, &d),
            )
        };
        left = read_side(&step.after[0], &mut var)?.value;
        sign = Sign::read(&step.after[1])?;
        right = read_side(&step.after[2], &mut var)?.value;
        if (left.clone(), sign, right.clone()) != (l, op, r) {
            return Err(invalid(&format!(
                "step {} does not apply its stated operation to both sides",
                i + 1
            )));
        }
    }
    let final_line = steps.last().map(|s| &s.after).unwrap_or(&t.input);
    if final_line[0] != t.variable.to_string()
        || sign != goal
        || operand(&final_line[2]).as_ref() != Ok(bound)
    {
        return Err(invalid(
            "finish with the variable alone and the exact bound",
        ));
    }
    Ok(())
}

/// Check an alleged derivation against an external statement. The endpoint
/// comes from elimination, independently of the proposed sequence of moves.
pub fn derive(statement: &str, proposed: Option<&[Step]>) -> Result<Derivation> {
    let t = Task::parse(statement)?;
    let variable = t.variable;
    let (goal, bound) = match t
        .sign
        .eliminate(t.left.value.clone(), t.right.value.clone())?
    {
        Solution::Isolated(goal, bound) => (goal, bound),
        Solution::Constant(all) => {
            if proposed.is_some_and(|s| !s.is_empty()) {
                return Err(invalid("constant comparisons have no isolation steps"));
            }
            let answer = Value::Region(Region::signed(
                variable,
                vec![],
                vec![],
                false,
                true,
                if all { "=" } else { "!=" },
            )?);
            return Ok(Derivation {
                input: t.input,
                variable,
                benchmark: None,
                steps: vec![],
                answer,
                shade: None,
                outcome: if all { Outcome::All } else { Outcome::Empty },
            });
        }
    };
    if t.left.variable && t.right.variable {
        return Err(outside(
            "variables on both sides require a different lesson",
        ));
    }
    if t.left.inverses.len() + t.right.inverses.len() > 2 {
        return Err(outside("use at most two operations on the unknown"));
    }
    let steps = match proposed {
        Some(s) if s.len() <= 16 => s.to_vec(),
        Some(_) => return Err(limit()),
        None => t.propose()?,
    };
    replay(&t, &steps, goal, &bound)?;
    let answer = Value::Comparison(Comparison::new(
        Sparse::variable(variable),
        goal.text(),
        Sparse::constant(bound.clone()),
    )?);
    let benchmark = t.benchmark();
    Ok(Derivation {
        input: t.input,
        variable,
        benchmark,
        steps,
        answer,
        shade: goal.shade(&bound),
        outcome: Outcome::Isolated,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn different_methods_agree() {
        let d = derive("7/2=(-3/4)*(u-2/3)", None).unwrap();
        assert_eq!(d.steps[1].rule, Rule::Divide);
        assert_eq!(d.answer.to_string(), "u = -4");
        let mut wrong = d.steps;
        wrong[1].operand = Some("-4/3".into());
        assert!(derive("7/2=(-3/4)*(u-2/3)", Some(&wrong)).is_err());
    }
    #[test]
    fn split_all_none_and_invalid() {
        for (source, outcome) in [
            ("0x=0", Outcome::All),
            ("2(x+2)=2x", Outcome::Empty),
            ("0x<3", Outcome::All),
            ("x=x+1", Outcome::Empty),
        ] {
            assert_eq!(derive(source, None).unwrap().outcome, outcome);
        }
        for s in [
            "x/0=1",
            "0/x=3",
            "x*x=0",
            "2x+3=y",
            "x/2x=0",
            "2x>0<3",
            "-(-(-(-(-(-(-(-(-(-(-(-(-(-x)))))))))))))=0",
        ] {
            assert!(derive(s, None).is_err(), "{s}");
        }
    }
}
