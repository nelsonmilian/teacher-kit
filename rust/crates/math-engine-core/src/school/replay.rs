//! Check a proposed operation against both sides of a typed line. No step
//! may assume the answer, and no check depends on the solver's chosen route.
use super::{
    lesson::{Number, Undo},
    Affine, Sign,
};
use core::cmp::Ordering;

pub enum Action<N> {
    Swap,
    Simplify,
    SubtractTerm(N),
    Both(Undo, N),
}

#[derive(PartialEq)]
pub struct Line<N> {
    pub left: Affine<N>,
    pub sign: Sign,
    pub right: Affine<N>,
}

impl<N: Number> Line<N> {
    fn transform(self, action: Action<N>) -> Result<Option<Self>, N::Error> {
        let (scale, shift) = match action {
            Action::Swap => {
                return Ok(Some(Self {
                    left: self.right,
                    sign: self.sign.flip(),
                    right: self.left,
                }))
            }
            Action::Simplify => return Ok(Some(self)),
            Action::SubtractTerm(n) => {
                return Ok(Some(Self {
                    left: self.left.remove_term(&n),
                    sign: self.sign,
                    right: self.right.remove_term(&n),
                }))
            }
            Action::Both(rule, n) => match rule {
                Undo::Add => (N::natural(1), n),
                Undo::Subtract => (N::natural(1), -n),
                Undo::SubtractFrom => (-N::natural(1), n),
                Undo::Multiply => (n, N::natural(0)),
                Undo::Divide => {
                    if matches!(n.cmp_zero(), Ordering::Equal) {
                        return Ok(None);
                    }
                    (N::natural(1).quotient(n)?, N::natural(0))
                }
            },
        };
        let sign = match scale.cmp_zero() {
            Ordering::Equal => return Ok(None),
            Ordering::Less => self.sign.flip(),
            Ordering::Greater => self.sign,
        };
        Ok(Some(Self {
            left: self.left.map(&scale, &shift),
            sign,
            right: self.right.map(&scale, &shift),
        }))
    }
}

impl<N: Number + PartialEq> Line<N> {
    pub fn checks(self, action: Action<N>, after: &Self) -> Result<bool, N::Error> {
        let Some(expected) = self.transform(action)? else {
            return Ok(false);
        };
        Ok(expected == *after)
    }
}
