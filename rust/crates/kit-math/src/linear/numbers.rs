//! Conversion for the general reader and the lesson display, outside the Lean proof.
//! Only the reduced mathematical size counts toward the reader's limit. School
//! fractions can carry common factors, high zero digits and either sign of zero.
use super::{limit, MathError, Result, Q};
use crate::school::fraction::{Ratio, ZeroDivisor};
use crate::school::Scalar;
use num_bigint::{BigInt, Sign};
use std::cmp::Ordering;

pub(super) const MAX_BITS: u64 = 384;

impl From<ZeroDivisor> for MathError {
    fn from(_: ZeroDivisor) -> Self {
        MathError::DivisionByZero
    }
}

impl From<&Q> for Ratio {
    fn from(q: &Q) -> Self {
        Ratio {
            negative: q.is_negative(),
            top: q.numer().magnitude().to_u32_digits(),
            bottom: q.denom().magnitude().to_u32_digits(),
        }
    }
}

impl Ratio {
    pub(super) fn is_zero(&self) -> bool {
        Scalar::cmp_zero(self) == Ordering::Equal
    }

    pub(super) fn reduced(&self) -> Result<Q> {
        let sign = if self.negative {
            Sign::Minus
        } else {
            Sign::Plus
        };
        let numer = BigInt::new(sign, self.top.clone());
        let denom = BigInt::new(Sign::Plus, self.bottom.clone());
        Q::new(numer, denom)
    }

    pub(super) fn bounded(self) -> Result<Self> {
        let q = self.reduced()?;
        if q.bits() > MAX_BITS {
            return Err(limit());
        }
        Ok(Ratio::from(&q))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn digits_are_unsigned_little_endian_with_a_separate_sign() {
        let r = Ratio::from(&Q::from_ratio(-4_294_967_296, 4_294_967_297).unwrap());
        assert!(r.negative);
        assert_eq!(r.top, [0, 1]);
        assert_eq!(r.bottom, [1, 1]);
        let z = Ratio::from(&Q::zero());
        assert!(!z.negative);
        assert_eq!(z.bottom, [1]);
    }

    #[test]
    fn reduction_handles_padding_common_factors_and_signed_zero() {
        let reduced = |top, bottom| {
            Ratio {
                negative: true,
                top,
                bottom,
            }
            .reduced()
        };
        assert_eq!(
            reduced(vec![0, 0, 7], vec![0, 0, 7, 0]),
            Ok(Q::from_i64(-1))
        );
        assert_eq!(
            reduced(vec![0, 1], vec![1, 0]),
            Ok(Q::from_i64(-4_294_967_296))
        );
        assert_eq!(reduced(vec![0, 0], vec![1]), Ok(Q::zero()));
        assert_eq!(reduced(vec![1], vec![0, 0]), Err(MathError::DivisionByZero));
    }

    #[test]
    fn cap_both_fields_at_384_bits_after_reduction() {
        let bounded = |top, bottom| {
            Ratio {
                negative: true,
                top,
                bottom,
            }
            .bounded()
        };
        let max = vec![u32::MAX; 12];
        let mut over = vec![0; 12];
        over.push(1);
        for (n, d) in [(max.clone(), vec![1]), (vec![1], max)] {
            let ok = bounded(n, d).unwrap();
            assert!(ok.negative);
            assert_eq!(ok.reduced().unwrap().bits(), 384);
        }
        assert!(matches!(
            bounded(over.clone(), vec![1]),
            Err(MathError::Overflow(_))
        ));
        assert!(matches!(
            bounded(vec![1], over.clone()),
            Err(MathError::Overflow(_))
        ));
        let reduced = bounded(over.clone(), over).unwrap();
        assert_eq!(reduced.top, [1]);
        assert_eq!(reduced.bottom, [1]);
    }
}
