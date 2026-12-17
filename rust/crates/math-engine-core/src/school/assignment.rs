//! Dispatch the original bytes, solve once and choose a typed teaching route.
//! A grammar miss lets the caller try another reader. Once a problem was
//! recognized, an arithmetic error must never be reinterpreted as a miss.
use super::canonical::{self, Parsed};
use super::fraction::{Ratio, ZeroDivisor};
use super::lesson::{Balance, History, Number, Tutorial};
use super::{Affine, Sign, Solution};

pub enum Plan<N> {
    Invert { swap: bool, history: History<N> },
    Balance { multistep: bool },
}

pub struct Work<N> {
    pub left: Affine<N>,
    pub sign: Sign,
    pub right: Affine<N>,
    pub plan: Plan<N>,
    pub answer: Solution<N>,
}

pub struct Route<N> {
    pub balance: Option<Balance<N>>,
    pub tutorial: Tutorial<N>,
}

impl<N: Number> Work<N> {
    pub fn new(
        left: Affine<N>,
        sign: Sign,
        right: Affine<N>,
        plan: Plan<N>,
    ) -> Result<Self, N::Error> {
        let answer = sign.eliminate(left.clone(), right.clone())?;
        Ok(Self {
            left,
            sign,
            right,
            plan,
            answer,
        })
    }

    /// A one-sided constant comparison needs no isolation steps. A two-sided
    /// cancellation still has a clearing step and then a numerical comparison.
    pub fn teach(&self) -> Result<Option<Route<N>>, N::Error> {
        let l = self.left.b.clone();
        let r = self.right.b.clone();
        match &self.plan {
            Plan::Invert { swap, history } => {
                if matches!(self.answer, Solution::Constant(_)) {
                    return Ok(None);
                }
                let tutorial = history.teach(self.sign, *swap, l, r)?;
                Ok(Some(Route {
                    balance: None,
                    tutorial,
                }))
            }
            Plan::Balance { .. } => {
                let balance = self.left.balance(&self.right);
                let tutorial = balance.history.teach(self.sign, false, l, r)?;
                Ok(Some(Route {
                    balance: Some(balance),
                    tutorial,
                }))
            }
        }
    }
}

fn multistep<N>(l: History<N>, r: History<N>) -> bool {
    matches!(
        (l, r),
        (History::Two(_, _), _) | (_, History::Two(_, _)) | (History::One(_), History::One(_))
    )
}

/// The lesson adapter always enters through this concrete choice of arithmetic.
pub fn solve_fractions(input: &[u8]) -> Result<Option<Work<Ratio>>, ZeroDivisor> {
    solve::<Ratio>(input)
}

fn solve<N: Number>(input: &[u8]) -> Result<Option<Work<N>>, N::Error> {
    let Ok(parsed) = canonical::parse(input) else {
        return Ok(None);
    };
    let work = match parsed {
        Parsed::Single(problem) => {
            let p = problem.prepare::<N>()?;
            let plan = Plan::Invert {
                swap: p.swap,
                history: p.history.compact()?,
            };
            Work::new(p.left, p.sign, p.right, plan)?
        }
        Parsed::Both(l, sign, r) => {
            let (left, a) = l.expand::<N>()?;
            let (right, b) = r.expand::<N>()?;
            let plan = Plan::Balance {
                multistep: multistep(a.compact()?, b.compact()?),
            };
            Work::new(left, sign, right, plan)?
        }
    };
    Ok(Some(work))
}
