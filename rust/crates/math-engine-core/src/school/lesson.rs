//! Shared lowering of operations on a single occurrence of the unknown.
use super::canonical::{Chain, Change, Literal, Op, Problem};
use super::{Affine, Scalar, Sign};
use core::cmp::Ordering;
use core::ops::{Add, Mul, Neg};

pub trait Number:
    Scalar + Clone + Add<Output = Self> + Mul<Output = Self> + Neg<Output = Self>
{
    fn natural(n: u128) -> Self;
}

impl Literal {
    pub fn value<N: Number>(self) -> Result<N, N::Error> {
        let n = N::natural(self.numerator);
        let signed = if self.negative { -n } else { n };
        signed.quotient(N::natural(self.denominator))
    }
}

impl<N: Number> Affine<N> {
    pub fn map(&self, scale: &N, shift: &N) -> Self {
        Self {
            a: self.a.clone() * scale.clone(),
            b: self.b.clone() * scale.clone() + shift.clone(),
        }
    }
}

#[derive(Clone, Copy, Eq, PartialEq)]
pub enum Undo {
    Add,
    Subtract,
    Multiply,
    Divide,
    SubtractFrom,
}

pub struct Inverse<N> {
    pub rule: Undo,
    pub operand: N,
    pub inside: Affine<N>,
}

impl Op {
    pub fn apply<N: Number>(
        self,
        inside: Affine<N>,
        n: N,
    ) -> Result<(Affine<N>, Inverse<N>), N::Error> {
        let one = N::natural(1);
        let zero = N::natural(0);
        let (rule, scale, shift) = match self {
            Op::Add | Op::AddLeft => (Undo::Subtract, one, n.clone()),
            Op::Sub => (Undo::Add, one, -n.clone()),
            Op::SubLeft => (Undo::SubtractFrom, -one, n.clone()),
            Op::Mul | Op::MulLeft => (Undo::Divide, n.clone(), zero),
            Op::Div => (Undo::Multiply, one.quotient(n.clone())?, zero),
        };
        Ok((
            inside.map(&scale, &shift),
            Inverse {
                rule,
                operand: n,
                inside,
            },
        ))
    }
}

impl Change {
    fn apply<N: Number>(self, inside: Affine<N>) -> Result<(Affine<N>, Inverse<N>), N::Error> {
        self.op.apply(inside, self.n.value()?)
    }
}

pub enum History<N> {
    X,
    One(Inverse<N>),
    Two(Inverse<N>, Inverse<N>),
}

impl Chain {
    pub fn expand<N: Number>(self) -> Result<(Affine<N>, History<N>), N::Error> {
        let x = Affine {
            a: N::natural(1),
            b: N::natural(0),
        };
        match self {
            Chain::X => Ok((x, History::X)),
            Chain::One(f) => {
                let (value, first) = f.apply(x)?;
                Ok((value, History::One(first)))
            }
            Chain::Two(f, g) => {
                let (inner, first) = f.apply(x)?;
                let (value, second) = g.apply(inner)?;
                Ok((value, History::Two(first, second)))
            }
        }
    }
}

pub struct Prepared<N> {
    pub left: Affine<N>,
    pub sign: Sign,
    pub right: Affine<N>,
    pub history: History<N>,
    pub swap: bool,
}

impl Problem {
    pub fn prepare<N: Number>(self) -> Result<Prepared<N>, N::Error> {
        let (expr, history) = self.chain.expand()?;
        let constant = Affine {
            a: N::natural(0),
            b: self.constant.value()?,
        };
        let (left, right) = if self.right {
            (constant, expr)
        } else {
            (expr, constant)
        };
        Ok(Prepared {
            left,
            sign: self.sign,
            right,
            history,
            swap: self.right,
        })
    }
}

/// One typed instruction. Rendering of fractions and labels happens later.
pub struct Instruction<N> {
    pub rule: Undo,
    pub operand: N,
    pub left: Affine<N>,
    pub sign: Sign,
    pub right: N,
}

impl<N: Number> Inverse<N> {
    fn perform(&self, sign: Sign, bound: N) -> Result<Instruction<N>, N::Error> {
        let negative = matches!(self.operand.cmp_zero(), Ordering::Less);
        let n = self.operand.clone();
        let (rule, operand) = match (self.rule, negative) {
            (Undo::Add, true) => (Undo::Subtract, -n),
            (Undo::Subtract, true) => (Undo::Add, -n),
            _ => (self.rule, n),
        };
        let n = operand.clone();
        let (sign, right) = match rule {
            Undo::Add => (sign, bound + n),
            Undo::Subtract => (sign, bound - n),
            Undo::SubtractFrom => sign.subtract_from(n, bound),
            Undo::Multiply => (if negative { sign.flip() } else { sign }, bound * n),
            Undo::Divide => (
                if negative { sign.flip() } else { sign },
                bound.quotient(n)?,
            ),
        };
        let left = Affine {
            a: self.inside.a.clone(),
            b: self.inside.b.clone(),
        };
        Ok(Instruction {
            rule,
            operand,
            left,
            sign,
            right,
        })
    }
}

pub enum Instructions<N> {
    Done,
    One(Instruction<N>),
    Two(Instruction<N>, Instruction<N>),
}

pub struct Tutorial<N> {
    pub swap: bool,
    pub facing: Sign,
    pub steps: Instructions<N>,
}

impl<N: Number> History<N> {
    /// Combine an adjacent coefficient and divisor or an outer negation.
    /// Never move a scale through a shift. This preserves -x/5 as a single
    /// coefficient while keeping the two steps in 2(x+1) distinct.
    pub fn compact(self) -> Result<Self, N::Error> {
        let Self::Two(inner, outer) = self else {
            return Ok(self);
        };
        let factor = match (inner.rule, outer.rule) {
            (Undo::Divide, Undo::Multiply) => inner.operand.quotient(outer.operand)?,
            (Undo::Multiply | Undo::Divide, Undo::Divide) => {
                let one = N::natural(1);
                if !matches!(
                    (outer.operand.clone() + one.clone()).cmp_zero(),
                    Ordering::Equal
                ) {
                    return Ok(Self::Two(inner, outer));
                }
                match inner.rule {
                    Undo::Multiply => (-one).quotient(inner.operand)?,
                    _ => -inner.operand,
                }
            }
            _ => return Ok(Self::Two(inner, outer)),
        };
        Ok(Self::One(Inverse {
            rule: Undo::Divide,
            operand: factor,
            inside: inner.inside,
        }))
    }

    /// Undo the outermost operation first, using its result as the next bound.
    pub fn teach(
        &self,
        sign: Sign,
        swap: bool,
        left: N,
        right: N,
    ) -> Result<Tutorial<N>, N::Error> {
        let (facing, bound) = sign.orient(swap, left, right);
        let steps = match self {
            Self::X => Instructions::Done,
            Self::One(op) => Instructions::One(op.perform(facing, bound)?),
            Self::Two(inner, outer) => {
                let first = outer.perform(facing, bound)?;
                let last = inner.perform(first.sign, first.right.clone())?;
                Instructions::Two(first, last)
            }
        };
        Ok(Tutorial {
            swap,
            facing,
            steps,
        })
    }
}

/// The result of subtracting the right-hand variable term from both sides.
/// History contains just the remaining inverse operations, in construction order.
pub struct Balance<N> {
    pub term: N,
    pub left: Affine<N>,
    pub right: Affine<N>,
    pub history: History<N>,
}

fn is_zero<N: Scalar>(n: &N) -> bool {
    matches!(n.cmp_zero(), Ordering::Equal)
}

impl<N: Number> Affine<N> {
    pub fn remove_term(&self, coefficient: &N) -> Self {
        Self {
            a: self.a.clone() - coefficient.clone(),
            b: self.b.clone(),
        }
    }

    pub fn balance(&self, rhs: &Self) -> Balance<N> {
        let term = rhs.a.clone();
        let left = self.remove_term(&term);
        let right = rhs.remove_term(&term);
        let history = if is_zero(&left.a) {
            // A constant comparison has no division step.
            History::X
        } else {
            let scale = Inverse {
                rule: Undo::Divide,
                operand: left.a.clone(),
                inside: Self {
                    a: N::natural(1),
                    b: N::natural(0),
                },
            };
            let shift = Inverse {
                rule: Undo::Subtract,
                operand: left.b.clone(),
                inside: Self {
                    a: left.a.clone(),
                    b: N::natural(0),
                },
            };
            let unit = is_zero(&(left.a.clone() - N::natural(1)));
            let centered = is_zero(&left.b);
            match (unit, centered) {
                (true, true) => History::X,
                (true, false) => History::One(shift),
                (false, true) => History::One(scale),
                (false, false) => History::Two(scale, shift),
            }
        };
        Balance {
            term,
            left,
            right,
            history,
        }
    }
}
