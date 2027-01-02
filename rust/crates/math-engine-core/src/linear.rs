//! Exact, task-bound linear lessons. Preserve the operations the learner sees,
//! independently of reducing both sides to their affine coefficients.
use crate::{Comparison, MathError, Rational as Q, Region, Sparse, Value};
use serde::{Deserialize, Serialize};
use std::borrow::Cow;

mod numbers;

use crate::school;
use school::assignment::{self, Plan, Work};
use school::canonical::Op;
use school::fraction::Ratio;
use school::lesson::{History, Instruction, Instructions, Number, Undo};
use school::{Sign, Solution};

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
    Simplify,
    SubtractTerm,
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
/// A certificate is its math alone: the statement, its unknown, the steps
/// that replay, the solution set, its ray and how the unknown ended.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Derivation {
    pub input: Line,
    pub variable: char,
    pub steps: Vec<Step>,
    pub answer: Value,
    pub shade: Option<Line>,
    pub outcome: Outcome,
}

impl From<Undo> for Rule {
    fn from(op: Undo) -> Self {
        match op {
            Undo::Add => Self::Add,
            Undo::Subtract => Self::Subtract,
            Undo::Multiply => Self::Multiply,
            Undo::Divide => Self::Divide,
            Undo::SubtractFrom => Self::SubtractFrom,
        }
    }
}

type Affine = school::Affine<Ratio>;

impl Affine {
    fn constant(n: Ratio) -> Self {
        Self {
            a: Ratio::natural(0),
            b: n,
        }
    }
    fn bounded(self) -> Result<Self> {
        Ok(Self {
            a: self.a.bounded()?,
            b: self.b.bounded()?,
        })
    }
    fn show(&self, x: char) -> Result<String> {
        let a = self.a.reduced()?;
        let b = self.b.reduced()?;
        if a.is_zero() {
            return Ok(b.to_string());
        }
        let term = if a.is_one() {
            x.to_string()
        } else if a == Q::from_i64(-1) {
            format!("-{x}")
        } else if a.is_integer() {
            format!("{a}{x}")
        } else {
            format!("({a})*{x}")
        };
        if b.is_zero() {
            Ok(term)
        } else {
            Ok(format!(
                "{term} {} {}",
                if b.is_negative() { "-" } else { "+" },
                b.abs()
            ))
        }
    }
}

// An inverse operation records what was inside it, so dividing a grouped
// expression first and subtracting a shift first have different witnesses.
type Inverse = school::lesson::Inverse<Ratio>;

struct Expression {
    value: Affine,
    variable: bool,
    repeated: bool,
    inverses: Vec<Inverse>,
}
impl Expression {
    fn constant(n: Ratio) -> Self {
        Self {
            value: Affine::constant(n),
            variable: false,
            repeated: false,
            inverses: vec![],
        }
    }
    fn combine(self, op: u8, other: Self) -> Result<Self> {
        if op == b'/' && other.variable {
            return Err(outside("a variable divisor is outside the linear language"));
        }
        if self.variable && other.variable {
            let l = self.value;
            let r = other.value;
            let value = match op {
                b'+' => Affine {
                    a: l.a + r.a,
                    b: l.b + r.b,
                },
                b'-' => Affine {
                    a: l.a - r.a,
                    b: l.b - r.b,
                },
                _ => return Err(outside("a product of variable expressions is not linear")),
            };
            let value = value.bounded()?;
            return Ok(Self {
                value,
                variable: true,
                repeated: true,
                inverses: vec![],
            });
        }
        let reverse = other.variable;
        let (mut expr, n) = if reverse {
            (other, self.value.b)
        } else {
            (self, other.value.b)
        };
        let operation = match op {
            b'+' if reverse => Op::AddLeft,
            b'+' => Op::Add,
            b'-' if reverse => Op::SubLeft,
            b'-' => Op::Sub,
            b'*' if reverse => Op::MulLeft,
            b'*' => Op::Mul,
            b'/' => Op::Div,
            _ => return Err(invalid("unknown arithmetic operator")),
        };
        let (value, inverse) = operation.apply(expr.value, n)?;
        let value = value.bounded()?;
        if expr.variable && !expr.repeated {
            if let Some(previous) = expr.inverses.pop() {
                match History::Two(previous, inverse).compact()? {
                    History::One(mut merged) => {
                        merged.operand = merged.operand.bounded()?;
                        expr.inverses.push(merged);
                    }
                    History::Two(first, last) => expr.inverses.extend([first, last]),
                    History::X => unreachable!(),
                }
            } else {
                expr.inverses.push(inverse);
            }
        }
        expr.value = value;
        Ok(expr)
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
                    Expression::constant(-Ratio::natural(1)).combine(b'*', x)?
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
                if n.bits() > numbers::MAX_BITS {
                    return Err(limit());
                }
                Expression::constant(Ratio::from(&n))
            }
            c if c.is_ascii_alphabetic() => {
                self.pos += 1;
                let name = c as char;
                if self.variable.replace(name).is_some_and(|x| x != name) {
                    return Err(outside("use just one unknown"));
                }
                Expression {
                    value: Affine {
                        a: Ratio::natural(1),
                        b: Ratio::natural(0),
                    },
                    variable: true,
                    repeated: false,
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
    let normalized = normalize_minus(text);
    let text = normalized.as_ref();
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

/// What the original statement asks, read from its structure and never from
/// a proposed route. A lesson chooses its replay, words and prompts from it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Family {
    /// The unknown is alone, so nothing is left to undo.
    Alone,
    /// One operation on the unknown to undo.
    OneStep,
    /// Two operations on the unknown, undone last first.
    TwoStep,
    /// The unknown is on both sides or repeated, with one operation at most.
    Collect,
    /// The unknown is on both sides or repeated, among several operations.
    /// An equation of this family can cancel to all numbers or none.
    MultiStep,
}

impl Family {
    /// Like terms are collected before the unknown is alone.
    pub fn collects(self) -> bool {
        matches!(self, Self::Collect | Self::MultiStep)
    }
}

/// Which syntax the original statement matched. Both routes use the same school fractions.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum LinearReader {
    Canonical,
    General,
}

struct Task {
    input: Line,
    variable: char,
    work: Work<Ratio>,
    reader: LinearReader,
}
/// Read the original sides and sign with the same normalization used in a derivation.
pub fn statement_parts(raw: &str) -> Result<Line> {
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
    Ok(input)
}

impl Task {
    fn parse(raw: &str) -> Result<Self> {
        let input = statement_parts(raw)?;
        // Only a grammar miss can use the general reader. The typed solver
        // distinguishes that from a recognized problem with undefined arithmetic.
        if let Some(work) = assignment::solve_fractions(raw.as_bytes())? {
            return Ok(Self {
                input,
                variable: 'x',
                work,
                reader: LinearReader::Canonical,
            });
        }
        let sign = Sign::read(&input[1])?;
        let mut var = None;
        let left = read_side(&input[0], &mut var)?;
        let right = read_side(&input[2], &mut var)?;
        let variable = var.ok_or_else(|| outside("a linear lesson needs an unknown"))?;
        let swap = right.variable;
        let repeated = left.repeated || right.repeated;
        let count = left.inverses.len() + right.inverses.len();
        let plan = if repeated || (left.variable && right.variable) || count > 2 {
            Plan::Balance {
                multistep: repeated || count >= 2,
            }
        } else {
            let ops = if swap { right.inverses } else { left.inverses };
            let mut iter = ops.into_iter();
            let history = match (iter.next(), iter.next()) {
                (None, _) => History::X,
                (Some(a), None) => History::One(a),
                (Some(a), Some(b)) => History::Two(a, b),
            };
            Plan::Invert { swap, history }
        };
        let work = Work::new(left.value, sign, right.value, plan)?;
        Ok(Self {
            input,
            variable,
            work,
            reader: LinearReader::General,
        })
    }

    fn family(&self) -> Family {
        match &self.work.plan {
            Plan::Balance { multistep: true } => Family::MultiStep,
            Plan::Balance { multistep: false } => Family::Collect,
            Plan::Invert { history, .. } => match history {
                History::X => Family::Alone,
                History::One(_) => Family::OneStep,
                History::Two(_, _) => Family::TwoStep,
            },
        }
    }

    // Only an equation that collects terms among several operations shows
    // how its unknown cancels, down to a true or false numerical equality.
    fn cancels_with_steps(&self) -> bool {
        self.family() == Family::MultiStep && self.work.sign == Sign::Eq
    }

    fn line(&self, left: &Affine, right: &Affine) -> Result<Line> {
        Ok([
            left.show(self.variable)?,
            self.work.sign.text().into(),
            right.show(self.variable)?,
        ])
    }

    fn propose(&self) -> Result<Vec<Step>> {
        let mut steps = vec![];
        let Some(route) = self.work.teach()? else {
            return Ok(steps);
        };
        if let Some(ref balance) = route.balance {
            let normalized = self.line(&self.work.left, &self.work.right)?;
            if compact_line(&normalized) != compact_line(&self.input) {
                steps.push(Step {
                    rule: Rule::Simplify,
                    operand: None,
                    after: normalized,
                });
            }
            if !balance.term.is_zero() {
                steps.push(Step {
                    rule: Rule::SubtractTerm,
                    operand: Some(balance.term.reduced()?.to_string()),
                    after: self.line(&balance.left, &balance.right)?,
                });
            }
        }
        let tutorial = route.tutorial;
        if tutorial.swap {
            steps.push(Step {
                rule: Rule::Swap,
                operand: None,
                after: [
                    self.input[2].clone(),
                    tutorial.facing.text().into(),
                    self.input[0].clone(),
                ],
            });
        }
        let mut emit = |instruction: Instruction<Ratio>| -> Result<()> {
            let identity = match instruction.rule {
                Undo::Add | Undo::Subtract => instruction.operand.is_zero(),
                Undo::Multiply | Undo::Divide => {
                    instruction.operand.reduced().is_ok_and(|q| q.is_one())
                }
                Undo::SubtractFrom => false,
            };
            if identity {
                return Ok(());
            }
            steps.push(Step {
                rule: instruction.rule.into(),
                operand: Some(instruction.operand.reduced()?.to_string()),
                after: [
                    instruction.left.show(self.variable)?,
                    instruction.sign.text().into(),
                    instruction.right.reduced()?.to_string(),
                ],
            });
            Ok(())
        };
        let (before_left, before_right) = if let Some(balance) = &route.balance {
            (&balance.left, &balance.right)
        } else {
            (&self.work.left, &self.work.right)
        };
        let (before_left, before_right) = if tutorial.swap {
            (before_right, before_left)
        } else {
            (before_left, before_right)
        };
        match tutorial.steps {
            Instructions::Done => {}
            Instructions::One(op) => emit(op)?,
            Instructions::Two(first, last) => {
                // Canonical uncompacted inverse pairs (e.g. ((x+1)+(-1))=-5/7)
                // already have the unknown isolated in value; emitting both
                // steps would form a redundant round trip rejected by replay.
                let returns_to_start = *before_left == last.left
                    && tutorial.facing == last.sign
                    && before_right.a.is_zero()
                    && before_right.b == last.right;
                if !returns_to_start {
                    emit(first)?;
                    emit(last)?;
                }
            }
        }
        Ok(steps)
    }
}

pub(crate) fn normalize_minus(s: &str) -> Cow<'_, str> {
    if s.contains('−') {
        Cow::Owned(s.replace('−', "-"))
    } else {
        Cow::Borrowed(s)
    }
}

fn compact_line(line: &Line) -> String {
    normalize_minus(&line.concat()).replace(char::is_whitespace, "")
}

fn normalize_step(step: &Step) -> Step {
    Step {
        rule: step.rule,
        operand: step
            .operand
            .as_deref()
            .map(|s| normalize_minus(s).into_owned()),
        after: [
            normalize_minus(&step.after[0]).into_owned(),
            step.after[1].clone(),
            normalize_minus(&step.after[2]).into_owned(),
        ],
    }
}

pub(crate) fn parse_strict_rational(raw: &str) -> Result<Q> {
    if raw.len() > 235 || raw.is_empty() {
        return Err(limit());
    }
    let normalized = normalize_minus(raw);
    let raw = normalized.as_ref();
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

fn operand(raw: &str) -> Result<Ratio> {
    Ok(Ratio::from(&parse_strict_rational(raw)?))
}

/// Normalize common LaTeX relation/fraction spellings so `x \ge 3` and `x = \frac{7}{2}`
/// check identically to `x >= 3` and `x = 7/2`.
pub fn normalize_latex_relation(raw: &str) -> String {
    let mut s = raw
        .trim()
        .replace("\\left", "")
        .replace("\\right", "")
        .replace("\\dfrac", "\\frac")
        .replace("\\tfrac", "\\frac")
        .replace("\\geq", ">=")
        .replace("\\leq", "<=")
        .replace("\\neq", "!=")
        .replace("\\ge", ">=")
        .replace("\\le", "<=")
        .replace("\\ne", "!=")
        .replace("\\lt", "<")
        .replace("\\gt", ">")
        .replace('≤', "<=")
        .replace('≥', ">=")
        .replace('≠', "!=")
        .replace('−', "-");
    while let Some(at) = s.find("\\frac") {
        let rest = s[at + 5..].trim_start();
        let Some(after_open1) = rest.strip_prefix('{') else { break };
        let Some((num, tail)) = split_braced_group(after_open1) else { break };
        let tail = tail.trim_start();
        let Some(after_open2) = tail.strip_prefix('{') else { break };
        let Some((den, after)) = split_braced_group(after_open2) else { break };
        let nt = num.trim();
        let dt = den.trim();
        let simple = !nt.is_empty()
            && !dt.is_empty()
            && nt.bytes().all(|b| b.is_ascii_digit())
            && dt.bytes().all(|b| b.is_ascii_digit());
        let replacement = if simple {
            format!("{nt}/{dt}")
        } else {
            format!("(({num})/({den}))")
        };
        s = format!("{}{replacement}{after}", &s[..at]);
    }
    s
}

fn split_braced_group(s: &str) -> Option<(&str, &str)> {
    let mut depth = 1usize;
    for (idx, ch) in s.char_indices() {
        match ch {
            '{' => depth += 1,
            '}' => {
                depth -= 1;
                if depth == 0 {
                    return Some((&s[..idx], &s[idx + 1..]));
                }
            }
            _ => {}
        }
    }
    None
}

/// A written isolated answer has a single bare letter at one end, with
/// an exact number (or, for a literal formula equality, an expression free of
/// that letter) at the other. Keep this separate from equivalence.
pub fn isolated(raw: &str, variable: char) -> bool {
    let norm = normalize_latex_relation(raw);
    if let Ok(t) = Task::parse(&norm) {
        if t.variable == variable
            && ((t.input[0] == variable.to_string() && operand(&t.input[2]).is_ok())
                || (t.input[2] == variable.to_string() && operand(&t.input[0]).is_ok()))
        {
            return true;
        }
    }
    if let Some((lhs, rhs)) = norm.split_once('=') {
        if !rhs.contains('=') {
            return crate::expression::is_isolated_literal(lhs.trim(), rhs.trim(), variable);
        }
    }
    false
}

impl Step {
    // Keep lesson-specific permissions and the shape of the written operand
    // outside the arithmetic checker. Never infer a move from its claimed result.
    fn action(&self, plan: &Plan<Ratio>) -> Result<school::replay::Action<Ratio>> {
        use school::replay::Action;
        let number = || {
            operand(
                self.operand
                    .as_deref()
                    .ok_or_else(|| invalid("missing operand"))?,
            )
        };
        Ok(match self.rule {
            Rule::Swap if self.operand.is_none() => Action::Swap,
            Rule::Simplify if self.operand.is_none() && matches!(plan, Plan::Balance { .. }) => {
                Action::Simplify
            }
            Rule::SubtractTerm if matches!(plan, Plan::Balance { .. }) => {
                let n = number()?;
                if n.is_zero() {
                    return Err(invalid("choose a nonzero coefficient"));
                }
                Action::SubtractTerm(n)
            }
            Rule::Swap | Rule::Simplify | Rule::SubtractTerm => {
                return Err(invalid("invalid rule or operand for this lesson"))
            }
            Rule::Add => Action::Both(Undo::Add, number()?),
            Rule::Subtract => Action::Both(Undo::Subtract, number()?),
            Rule::SubtractFrom => Action::Both(Undo::SubtractFrom, number()?),
            Rule::Multiply => Action::Both(Undo::Multiply, number()?),
            Rule::Divide => Action::Both(Undo::Divide, number()?),
        })
    }
}

fn replay_rows(t: &Task, steps: &[Step]) -> Result<(Affine, Sign, Affine)> {
    if steps.len() > 16 {
        return Err(limit());
    }
    let value = |line: &school::replay::Line<Ratio>| {
        (line.left.clone(), line.sign, line.right.clone())
    };
    let mut var = Some(t.variable);
    let mut row = school::replay::Line {
        left: t.work.left.clone(),
        sign: t.work.sign,
        right: t.work.right.clone(),
    };
    let mut seen_values = vec![value(&row)];
    let mut seen_writings = vec![compact_line(&t.input)];
    for (i, step) in steps.iter().enumerate() {
        let action = step.action(&t.work.plan)?;
        let after = school::replay::Line {
            left: read_side(&step.after[0], &mut var)?.value,
            sign: Sign::read(&step.after[1])?,
            right: read_side(&step.after[2], &mut var)?.value,
        };
        let prev_value = value(&row);
        if !row.checks(action, &after)? {
            return Err(invalid(&format!(
                "step {} does not apply its stated operation to both sides",
                i + 1
            )));
        }
        let cur_compact = compact_line(&step.after);
        if step.rule == Rule::Simplify {
            if seen_writings.contains(&cur_compact) {
                return Err(invalid(&format!(
                    "step {}: rewrite step does not change the equation; omit no-op rewrites",
                    i + 1
                )));
            }
            seen_writings.push(cur_compact);
        } else {
            let cur_value = value(&after);
            if cur_value == prev_value {
                return Err(invalid(&format!(
                    "step {}: operation does not change the equation; omit identity steps",
                    i + 1
                )));
            }
            if seen_values.contains(&cur_value) {
                return Err(invalid(&format!(
                    "step {}: returns to an earlier equation; omit redundant round trips",
                    i + 1
                )));
            }
            seen_values.push(cur_value);
            seen_writings.push(cur_compact);
        }
        row = after;
    }
    Ok((row.left, row.sign, row.right))
}

fn replay(t: &Task, steps: &[Step], goal: Sign, bound: &Ratio) -> Result<()> {
    let (left, sign, _) = replay_rows(t, steps)?;
    let final_line = steps.last().map(|s| &s.after).unwrap_or(&t.input);
    // An already isolated assignment may arrive with a grouped literal.
    // Only its original number can lose one pair of grouping parentheses.
    // Proposed operands and answers that require calculation stay strict.
    let mut last = final_line[2].as_str();
    let already_isolated = (steps.is_empty() || matches!(steps, [s] if s.rule == Rule::Swap))
        && left.a.reduced().is_ok_and(|q| q.is_one())
        && left.b.is_zero();
    if (steps.is_empty() || matches!(steps, [s] if s.rule == Rule::Swap))
        && (last == t.input[0] || last == t.input[2])
    {
        if let Some(group) = last.strip_prefix('(').and_then(|s| s.strip_suffix(')')) {
            last = group;
        }
    }
    if (!already_isolated && final_line[0] != t.variable.to_string())
        || sign != goal
        || operand(last).as_ref() != Ok(bound)
    {
        return Err(invalid(
            "finish with the variable alone and the exact bound",
        ));
    }
    Ok(())
}

/// A checked lesson with what its original statement is: the reader its bytes
/// matched and its family. Neither depends on a step certificate a caller supplies.
pub struct Derived {
    pub derivation: Derivation,
    pub reader: LinearReader,
    pub family: Family,
}

/// Return the reader chosen for the original bytes and the family of the
/// original statement alongside the checked lesson.
pub fn derive_with_reader(statement: &str, proposed: Option<&[Step]>) -> Result<Derived> {
    let t = Task::parse(statement)?;
    let (reader, family) = (t.reader, t.family());
    Ok(Derived {
        derivation: derive_task(t, proposed)?,
        reader,
        family,
    })
}

/// Return the canonical affine coefficients `(a, b)` for both sides of a linear
/// statement `a_l * x + b_l <rel> a_r * x + b_r` parsed by the same reader as `derive`.
pub(crate) fn affine_row(statement: &str) -> Result<(char, (Q, Q), (Q, Q))> {
    let t = Task::parse(statement)?;
    Ok((
        t.variable,
        (t.work.left.a.reduced()?, t.work.left.b.reduced()?),
        (t.work.right.a.reduced()?, t.work.right.b.reduced()?),
    ))
}

/// Check an alleged derivation against an external statement. The endpoint
/// comes from elimination, independently of the proposed sequence of moves.
pub fn derive(statement: &str, proposed: Option<&[Step]>) -> Result<Derivation> {
    Ok(derive_with_reader(statement, proposed)?.derivation)
}

fn derive_task(t: Task, proposed: Option<&[Step]>) -> Result<Derivation> {
    let variable = t.variable;
    let (goal, bound) = match &t.work.answer {
        Solution::Isolated(goal, bound) => (*goal, bound),
        Solution::Constant(all) => {
            let all = *all;
            let steps = if t.cancels_with_steps() {
                let steps: Vec<Step> = match proposed {
                    Some(s) if s.len() <= 16 => s.iter().map(normalize_step).collect(),
                    Some(_) => return Err(limit()),
                    None => t.propose()?,
                };
                let (l, sign, r) = replay_rows(&t, &steps)?;
                let end = steps
                    .last()
                    .ok_or_else(|| invalid("show the resulting constant comparison"))?;
                if !l.a.is_zero()
                    || !r.a.is_zero()
                    || sign != Sign::Eq
                    || (l.b == r.b) != all
                    || operand(&end.after[0]).as_ref() != Ok(&l.b)
                    || operand(&end.after[2]).as_ref() != Ok(&r.b)
                {
                    return Err(invalid("finish with a true or false numerical equality"));
                }
                steps
            } else {
                if proposed.is_some_and(|s| !s.is_empty()) {
                    return Err(invalid("constant comparisons have no isolation steps"));
                }
                vec![]
            };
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
                steps,
                answer,
                shade: None,
                outcome: if all { Outcome::All } else { Outcome::Empty },
            });
        }
    };
    let steps: Vec<Step> = match proposed {
        Some(s) if s.len() <= 16 => s.iter().map(normalize_step).collect(),
        Some(_) => return Err(limit()),
        None => t.propose()?,
    };
    replay(&t, &steps, goal, bound)?;
    let bound = bound.reduced()?;
    let shade = goal.shade(&bound);
    let answer = Value::Comparison(Comparison::new(
        Sparse::variable(variable),
        goal.text(),
        Sparse::constant(bound),
    )?);
    Ok(Derivation {
        input: t.input,
        variable,
        steps,
        answer,
        shade,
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
    #[test]
    fn the_family_is_read_from_the_statement_alone() {
        for (source, family) in [
            ("x=3", Family::Alone),
            ("5<x", Family::Alone),
            ("x+2=5", Family::OneStep),
            ("14>15-x", Family::OneStep),
            ("3x+2=5", Family::TwoStep),
            ("24=3(t+2)", Family::TwoStep),
            ("1/2>=-2/3*(x-1)", Family::TwoStep),
            ("x=2x", Family::Collect),
            ("x=x+1", Family::Collect),
            ("3x+2=5x+6", Family::MultiStep),
            ("2x+1<3x+1", Family::MultiStep),
        ] {
            assert_eq!(derive_with_reader(source, None).unwrap().family, family, "{source}");
        }
        // A proposed route changes the explanation, never what the statement is.
        let d = derive("3x+2=5", None).unwrap();
        let routed = derive_with_reader("3x+2=5", Some(&d.steps)).unwrap();
        assert_eq!(routed.family, Family::TwoStep);
    }
    #[test]
    fn only_an_equation_that_collects_among_several_operations_shows_how_it_cancels() {
        for (source, outcome, steps) in [
            ("2(x+1)=2x+2", Outcome::All, true),
            ("2(x+1)=2x+3", Outcome::Empty, true),
            ("x=x+1", Outcome::Empty, false),
            ("0x=0", Outcome::All, false),
            ("2(x+1)<2x+3", Outcome::All, false),
        ] {
            let d = derive(source, None).unwrap();
            assert_eq!((d.outcome, !d.steps.is_empty()), (outcome, steps), "{source}");
        }
        let d = derive("x+2=5", None).unwrap();
        assert_eq!(d.answer.to_string(), "x = 3");
        assert_eq!(d.steps.iter().map(|s| s.rule).collect::<Vec<_>>(), [Rule::Subtract]);
    }

    fn step(rule: Rule, operand: Option<&str>, left: &str, sign: &str, right: &str) -> Step {
        Step {
            rule,
            operand: operand.map(str::to_owned),
            after: [left.into(), sign.into(), right.into()],
        }
    }

    #[test]
    fn r1a_propose_skips_identity_steps_but_keeps_reflection_and_negation() {
        for raw in ["x+0=5", "1x=5", "1/1x=4", "x/1=5", "x-0>1", "1*x<4", "(x)=3"] {
            let d = derive(raw, None).unwrap();
            assert!(d.steps.is_empty(), "{raw}: {:?}", d.steps);
            assert_eq!(derive(raw, Some(&[])).unwrap(), d, "{raw}");
        }
        assert_eq!(
            derive("3(x+0)=9", None)
                .unwrap()
                .steps
                .iter()
                .map(|s| s.rule)
                .collect::<Vec<_>>(),
            [Rule::Divide]
        );
        assert!(derive("3(x+0)=9", Some(&[])).is_err());
        assert_eq!(
            derive("2x+0=6", None)
                .unwrap()
                .steps
                .iter()
                .map(|s| s.rule)
                .collect::<Vec<_>>(),
            [Rule::Divide]
        );
        assert_eq!(
            derive("0+3x=6", None)
                .unwrap()
                .steps
                .iter()
                .map(|s| s.rule)
                .collect::<Vec<_>>(),
            [Rule::Divide]
        );
        assert_eq!(
            derive("1x+2=5", None)
                .unwrap()
                .steps
                .iter()
                .map(|s| s.rule)
                .collect::<Vec<_>>(),
            [Rule::Subtract]
        );
        assert_eq!(
            derive("2(x+0)=6", None)
                .unwrap()
                .steps
                .iter()
                .map(|s| s.rule)
                .collect::<Vec<_>>(),
            [Rule::Divide]
        );
        // Never skip SubtractFrom (even 0 - x = 5) or -1.
        assert_eq!(
            derive("0-x=5", None).unwrap().steps[0].rule,
            Rule::SubtractFrom
        );
        for raw in ["-x=3", "-1x=3", "x/(-1)=2"] {
            let d = derive(raw, None).unwrap();
            assert_eq!(d.steps.len(), 1, "{raw}: {:?}", d.steps);
            assert_eq!(d.steps[0].operand.as_deref(), Some("-1"), "{raw}");
        }
    }

    #[test]
    fn r1_r2_reject_identities_noop_rewrites_and_round_trips() {
        // Identity operations rejected (R1)
        let err = derive("3x+2=5", Some(&[
            step(Rule::Add, Some("0"), "3x+2", "=", "5"),
            step(Rule::Subtract, Some("2"), "3x", "=", "3"),
            step(Rule::Divide, Some("3"), "x", "=", "1"),
        ]))
        .unwrap_err()
        .to_string();
        assert!(err.contains("omit identity steps"), "{err}");

        let err = derive("3x+2=5", Some(&[
            step(Rule::Subtract, Some("2"), "3x", "=", "3"),
            step(Rule::Multiply, Some("1"), "3x", "=", "3"),
            step(Rule::Divide, Some("3"), "x", "=", "1"),
        ]))
        .unwrap_err()
        .to_string();
        assert!(err.contains("omit identity steps"), "{err}");

        // Identity used to reduce answer rejected
        let err = derive("4x=2", Some(&[
            step(Rule::Divide, Some("4"), "x", "=", "2/4"),
            step(Rule::Multiply, Some("1"), "x", "=", "1/2"),
        ]))
        .unwrap_err()
        .to_string();
        assert!(err.contains("omit identity steps"), "{err}");

        // SubtractTerm(0) preserves existing diagnostic
        let err = derive("2x+1=x+3", Some(&[
            step(Rule::SubtractTerm, Some("0"), "2x+1", "=", "x+3"),
            step(Rule::SubtractTerm, Some("1"), "x+1", "=", "3"),
            step(Rule::Subtract, Some("1"), "x", "=", "2"),
        ]))
        .unwrap_err()
        .to_string();
        assert!(err.contains("nonzero coefficient"), "{err}");

        // No-op simplify rewrite rejected (R1)
        let err = derive("2(x+3)+x=12", Some(&[
            step(Rule::Simplify, None, "3x+6", "=", "12"),
            step(Rule::Simplify, None, "3x+6", "=", "12"),
            step(Rule::Subtract, Some("6"), "3x", "=", "6"),
            step(Rule::Divide, Some("3"), "x", "=", "2"),
        ]))
        .unwrap_err()
        .to_string();
        assert!(err.contains("omit no-op rewrites"), "{err}");

        // Same-text simplify at step 1 rejected (whitespace ignored)
        let err = derive("3x + 2 = 5x + 6", Some(&[
            step(Rule::Simplify, None, "3x+2", "=", "5x+6"),
            step(Rule::SubtractTerm, Some("3"), "2", "=", "2x+6"),
            step(Rule::Swap, None, "2x+6", "=", "2"),
            step(Rule::Subtract, Some("6"), "2x", "=", "-4"),
            step(Rule::Divide, Some("2"), "x", "=", "-2"),
        ]))
        .unwrap_err()
        .to_string();
        assert!(err.contains("omit no-op rewrites"), "{err}");

        // Loops / round trips rejected (R2)
        for (raw, steps) in [
            (
                "3x+2=5",
                vec![
                    step(Rule::Add, Some("7"), "3x+9", "=", "12"),
                    step(Rule::Subtract, Some("7"), "3x+2", "=", "5"),
                    step(Rule::Subtract, Some("2"), "3x", "=", "3"),
                    step(Rule::Divide, Some("3"), "x", "=", "1"),
                ],
            ),
            (
                "-2x<6",
                vec![
                    step(Rule::Multiply, Some("-1"), "2x", ">", "-6"),
                    step(Rule::Multiply, Some("-1"), "-2x", "<", "6"),
                    step(Rule::Divide, Some("-2"), "x", ">", "-3"),
                ],
            ),
            (
                "3x+2=5",
                vec![
                    step(Rule::Subtract, Some("2"), "3x", "=", "3"),
                    step(Rule::Divide, Some("3"), "x", "=", "1"),
                    step(Rule::Multiply, Some("2"), "2x", "=", "2"),
                    step(Rule::Divide, Some("2"), "x", "=", "1"),
                ],
            ),
        ] {
            let err = derive(raw, Some(&steps)).unwrap_err().to_string();
            assert!(err.contains("omit redundant round trips"), "{raw}: {err}");
        }

        // Legitimate routes stay accepted
        // Distribute then combine (two value-equal Simplify steps with distinct writings)
        assert!(derive("2(x+3)+x=12", Some(&[
            step(Rule::Simplify, None, "2x+6+x", "=", "12"),
            step(Rule::Simplify, None, "3x+6", "=", "12"),
            step(Rule::Subtract, Some("6"), "3x", "=", "6"),
            step(Rule::Divide, Some("3"), "x", "=", "2"),
        ]))
        .is_ok());
        // Zero form
        assert!(derive("3x+2=5", Some(&[
            step(Rule::Subtract, Some("5"), "3x-3", "=", "0"),
            step(Rule::Add, Some("3"), "3x", "=", "3"),
            step(Rule::Divide, Some("3"), "x", "=", "1"),
        ]))
        .is_ok());
        // Divide first
        assert!(derive("3x+2=5", Some(&[
            step(Rule::Divide, Some("3"), "x+2/3", "=", "5/3"),
            step(Rule::Subtract, Some("2/3"), "x", "=", "1"),
        ]))
        .is_ok());
        // Swap, divide by -2, swap
        assert!(derive("6>-2x", Some(&[
            step(Rule::Swap, None, "-2x", "<", "6"),
            step(Rule::Divide, Some("-2"), "x", ">", "-3"),
        ]))
        .is_ok());
        assert!(derive("6>-2x", Some(&[
            step(Rule::Divide, Some("-2"), "-3", "<", "x"),
            step(Rule::Swap, None, "x", ">", "-3"),
        ]))
        .is_ok());
        // Right isolation then swap
        assert!(derive("5=3x+2", Some(&[
            step(Rule::Subtract, Some("2"), "3", "=", "3x"),
            step(Rule::Divide, Some("3"), "1", "=", "x"),
            step(Rule::Swap, None, "x", "=", "1"),
        ]))
        .is_ok());
        // Non-minimal without repeated lines
        assert!(derive("3x+2=5", Some(&[
            step(Rule::Add, Some("7"), "3x+9", "=", "12"),
            step(Rule::Subtract, Some("9"), "3x", "=", "3"),
            step(Rule::Divide, Some("3"), "x", "=", "1"),
        ]))
        .is_ok());
        // Sign reversal by -1
        assert!(derive("-x<3", Some(&[
            step(Rule::Multiply, Some("-1"), "x", ">", "-3"),
        ]))
        .is_ok());
        // Constant-cancellation equations keep working
        assert_eq!(derive("2(x+1)=2x+2", None).unwrap().outcome, Outcome::All);
        assert_eq!(derive("2(x+1)=2x+3", None).unwrap().outcome, Outcome::Empty);
    }

    #[test]
    fn unicode_minus_works_across_statements_steps_operands_and_checks() {
        // Original statements (equations & inequalities) with U+2212
        for (raw, want_answer, want_shade) in [
            ("3x−2=5", "x = 7/3", None),
            ("−2x+4=10", "x = -3", None),
            ("−2/3*x≥5/6", "x ≤ -5/4", Some(["-5/4", "left", "closed"])),
            ("14>15−x", "x > 1", Some(["1", "right", "open"])),
            ("2(x−1)=2x−2", "all", None),
        ] {
            let d = derive(raw, None).unwrap();
            if want_answer == "all" {
                assert_eq!(d.outcome, Outcome::All, "{raw}");
            } else {
                assert_eq!(d.answer.to_string(), want_answer, "{raw}");
            }
            assert_eq!(d.shade, want_shade.map(|r| r.map(str::to_owned)), "{raw}");
            for s in &d.steps {
                assert!(
                    !s.operand.as_deref().is_some_and(|o| o.contains('−')),
                    "{raw}: operand has raw U+2212: {:?}",
                    s.operand
                );
                assert!(
                    !s.after.iter().any(|p| p.contains('−')),
                    "{raw}: after has raw U+2212: {:?}",
                    s.after
                );
            }
            assert!(derive(raw, Some(&d.steps)).is_ok(), "{raw}");
        }

        // Proposed step lines (middle and final steps, exact fractions) and U+2212 operands
        let valid_cases: &[(&str, Vec<Step>)] = &[
            (
                "3x+2=5",
                vec![
                    step(Rule::Add, Some("−2"), "3x", "=", "3"),
                    step(Rule::Divide, Some("3"), "x", "=", "1"),
                ],
            ),
            (
                "3x−2=−5",
                vec![
                    step(Rule::Subtract, Some("−2"), "3x", "=", "−3"),
                    step(Rule::Divide, Some("3"), "x", "=", "−1"),
                ],
            ),
            (
                "4x−3=−6",
                vec![
                    step(Rule::Add, Some("3"), "4x", "=", "−3"),
                    step(Rule::Divide, Some("4"), "x", "=", "−3/4"),
                ],
            ),
            (
                "−2x<6",
                vec![step(Rule::Divide, Some("−2"), "x", ">", "−3")],
            ),
            (
                "−x/2≥3/5",
                vec![step(Rule::Multiply, Some("−2"), "x", "≤", "−6/5")],
            ),
            (
                "−3/5*x≤9/10",
                vec![step(Rule::Divide, Some("−3/5"), "x", "≥", "−3/2")],
            ),
            // Valid alternative strategy using U+2212 (divide first, then add −2/3)
            (
                "3x+2=5",
                vec![
                    step(Rule::Divide, Some("3"), "x+2/3", "=", "5/3"),
                    step(Rule::Add, Some("−2/3"), "x", "=", "1"),
                ],
            ),
            // Constant cancellation with proposed U+2212 step lines
            (
                "2(x−1)=2x−2",
                vec![
                    step(Rule::Simplify, None, "2x−2", "=", "2x−2"),
                    step(Rule::SubtractTerm, Some("2"), "−2", "=", "−2"),
                ],
            ),
            (
                "2(x−1)=2x−3",
                vec![
                    step(Rule::Simplify, None, "2x−2", "=", "2x−3"),
                    step(Rule::SubtractTerm, Some("2"), "−2", "=", "−3"),
                ],
            ),
        ];
        for (raw, steps) in valid_cases {
            let d = derive(raw, Some(steps)).unwrap_or_else(|e| panic!("{raw}: {e}"));
            for s in &d.steps {
                assert!(
                    !s.operand.as_deref().is_some_and(|o| o.contains('−')),
                    "{raw}: operand has raw U+2212: {:?}",
                    s.operand
                );
                assert!(
                    !s.after.iter().any(|p| p.contains('−')),
                    "{raw}: after has raw U+2212: {:?}",
                    s.after
                );
            }
        }

        // Wrong-step rejections still work with U+2212
        for (raw, steps, note) in [
            // Forgetting to flip inequality when dividing by −2
            (
                "−2x<6",
                vec![step(Rule::Divide, Some("−2"), "x", "<", "−3")],
                "missing flip on divide by −2",
            ),
            // Forgetting to flip inequality when multiplying by −2
            (
                "−x/2<3",
                vec![step(Rule::Multiply, Some("−2"), "x", "<", "−6")],
                "missing flip on multiply by −2",
            ),
            // Wrong arithmetic with U+2212
            (
                "3x+2=−4",
                vec![
                    step(Rule::Subtract, Some("2"), "3x", "=", "−2"),
                    step(Rule::Divide, Some("3"), "x", "=", "−2/3"),
                ],
                "wrong arithmetic",
            ),
            // No-op rewrite with U+2212 matching ASCII original
            (
                "3x-2=5x-6",
                vec![
                    step(Rule::Simplify, None, "3x−2", "=", "5x−6"),
                    step(Rule::SubtractTerm, Some("3"), "−2", "=", "2x−6"),
                    step(Rule::Swap, None, "2x−6", "=", "−2"),
                    step(Rule::Add, Some("6"), "2x", "=", "4"),
                    step(Rule::Divide, Some("2"), "x", "=", "2"),
                ],
                "no-op rewrite U+2212 vs ASCII",
            ),
            // Round-trip rejection with U+2212
            (
                "−2x<6",
                vec![
                    step(Rule::Multiply, Some("−1"), "2x", ">", "−6"),
                    step(Rule::Multiply, Some("−1"), "−2x", "<", "6"),
                    step(Rule::Divide, Some("−2"), "x", ">", "−3"),
                ],
                "round-trip double flip with U+2212",
            ),
        ] {
            assert!(derive(raw, Some(&steps)).is_err(), "{note}: {raw}");
        }

        // isolated() recognizes U+2212 exact numbers
        assert!(isolated("x=−3", 'x'));
        assert!(isolated("−3/4=x", 'x'));

        // parse_strict_rational parity checks
        for ok in ["−2", "-2", "−3/4", "−.5", "0.25", "0", "−0"] {
            assert!(parse_strict_rational(ok).is_ok(), "expected ok for {ok:?}");
        }
        for bad in ["", "--2", "−−2", "-−2", "2/−3", "2 / 3", "1.2.3", "1/2/3", "+2", "2x", " 2"] {
            assert!(parse_strict_rational(bad).is_err(), "expected err for {bad:?}");
        }
        assert!(parse_strict_rational(&"1".repeat(236)).is_err());
    }
}

#[cfg(test)]
mod canonical_tests;
