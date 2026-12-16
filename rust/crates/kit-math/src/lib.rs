#![forbid(unsafe_code)]

pub mod approx;
pub mod assume;
pub mod algebra;
pub mod symbols;
pub use algebra::{Algebraic, Comparison, Factored, Fraction, Sparse, Terms};
pub mod complex;
pub mod coordinates;
pub use coordinates::Coordinates;
mod exact;
pub mod geom;
pub mod matrix;
pub mod poly;
pub mod proof;
pub mod radical;
pub mod rational;
pub mod quotient;
pub use quotient::Quotient;
pub mod roots;
pub mod function;
pub use function::Function;
pub mod periodic;
pub use periodic::Periodic;
pub mod structured;
pub mod expression;
pub mod equation;
mod presentation;
mod notation;
pub use expression::Expression;
pub use structured::Structured;
pub mod region;
pub use region::Region;
pub mod logic;
pub mod school;
pub mod linear;
pub mod power;
pub mod solver;
pub mod stats;
pub mod text;
pub mod trig;
pub mod unit;
pub mod writing;
mod clock;
pub use writing::Writing;
pub mod value;

pub use complex::Complex;
pub use exact::Exact;
pub use geom::{polygon_area, Point, Vector2};
pub use matrix::Matrix;
pub use poly::Poly;
pub use proof::{parse_equation, parse_linear_poly, verify_algebraic_proof, ProofReport, ProofStep};
pub use radical::{simplify_radicand, RadicalSum};
pub use rational::{from_local, NumberMarks, Rational, MAX_BITS, MAX_DIGITS};
pub use solver::{solve_linear_inequality, solve_poly, Interval};
pub use stats::{
    arrange, binomial_cdf, binomial_pmf, choose, factorial, is_prime, linear_regression, mean,
    median, modes, prime_factors, quartiles, variance,
};
pub use trig::{
    exact_acos_rad, exact_asin_rad, exact_atan_rad, exact_cos_deg, exact_cot_deg, exact_csc_deg,
    exact_sec_deg, exact_sin_deg, exact_tan_deg, PiExpr,
};
pub use unit::{Dim, Unit};
pub use value::{ShowAs, Value};

use thiserror::Error;

#[derive(Error, Debug, Clone, PartialEq, Eq)]
pub enum MathError {
    #[error("division by zero")]
    DivisionByZero,
    #[error("cannot {op} incompatible units '{left}' and '{right}'")]
    DimensionMismatch {
        op: String,
        left: String,
        right: String,
    },
    #[error("non-terminating decimal: {0}")]
    NonTerminatingDecimal(String),
    #[error("type error: {0}")]
    TypeError(String),
    #[error("domain error: {0}")]
    DomainError(String),
    #[error("parse error: {0}")]
    ParseError(String),
    #[error("format error: {0}")]
    FormatError(String),
    #[error("overflow: {0}")]
    Overflow(String),
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exact_rational_arithmetic_never_drifts() {
        let a = Rational::parse("0.1").unwrap();
        let b = Rational::parse("0.2").unwrap();
        let sum = a + b;
        assert_eq!(sum.format_decimal().unwrap(), "0.3");
        assert_eq!(Rational::parse("5 1/4").unwrap().format_fraction(), "21/4");
        assert_eq!(Rational::parse("21/4").unwrap().format_mixed(), "5 1/4");
        assert_eq!(Rational::parse("40%").unwrap().format_fraction(), "2/5");
        assert_eq!(Rational::parse("$1.25").unwrap().format_money().unwrap(), "$1.25");
        assert!(matches!(
            Rational::from_ratio(1, 3).unwrap().format_decimal(),
            Err(MathError::NonTerminatingDecimal(_))
        ));
    }

    #[test]
    fn dimensional_safety_catches_area_vs_volume() {
        let ft = Unit::parse("ft").unwrap();
        let sq_ft = ft.combine(&ft, 1).0;
        let cu_ft = sq_ft.combine(&ft, 1).0;
        assert_eq!(sq_ft.to_string(), "sq ft");
        assert_eq!(cu_ft.to_string(), "cu ft");
        assert!(matches!(
            sq_ft.check_compatible(&cu_ft, "add"),
            Err(MathError::DimensionMismatch { .. })
        ));
        assert_eq!(cu_ft.combine(&sq_ft, -1).0, ft);
    }

    #[test]
    fn exact_radicals_simplify_and_rationalize() {
        let r12 = RadicalSum::sqrt_rational(&Rational::from_i64(12)).unwrap();
        assert_eq!(r12.format_latex(), "2\\sqrt{3}");
        let r2 = RadicalSum::sqrt_rational(&Rational::from_i64(2)).unwrap();
        let r8 = RadicalSum::sqrt_rational(&Rational::from_i64(8)).unwrap();
        assert_eq!(r2.add(&r8).format_latex(), "3\\sqrt{2}");
        let inv_r2 = RadicalSum::from_rational(Rational::one()).div(&r2).unwrap();
        assert_eq!(inv_r2.format_latex(), "\\frac{\\sqrt{2}}{2}");
        let denom = RadicalSum::from_rational(Rational::one()).add(&r2);
        let rat = RadicalSum::from_rational(Rational::one()).div(&denom).unwrap();
        assert_eq!(rat.format_latex(), "-1 + \\sqrt{2}");
    }

    #[test]
    fn exact_polynomials_div_gcd_and_calculus() {
        let x = Poly::variable('x');
        let c2 = Poly::constant('x', Rational::from_i64(2));
        let c3 = Poly::constant('x', Rational::from_i64(3));
        let p = x.sub(&c2).unwrap().mul(&x.add(&c3).unwrap()).unwrap();
        assert_eq!(p.format_latex(), "x^{2} + x - 6");
        assert_eq!(p.derivative().format_latex(), "2x + 1");
        let (q, rem) = p.div_rem(&x.add(&c3).unwrap()).unwrap();
        assert!(rem.is_zero());
        assert_eq!(q.format_latex(), "x - 2");
        let p1 = x.mul(&x).unwrap().sub(&Poly::constant('x', Rational::from_i64(9))).unwrap();
        let p2 = p.add(&Poly::new('x', vec![Rational::from_i64(12), Rational::from_i64(4)])).unwrap();
        assert_eq!(p1.gcd(&p2).unwrap().format_latex(), "x + 3");
        let f = Poly::new('x', vec![Rational::zero(), Rational::zero(), Rational::from_i64(3)]);
        assert_eq!(
            f.definite_integral(&Rational::zero(), &Rational::from_i64(2)).unwrap(),
            Rational::from_i64(8)
        );
    }

    #[test]
    fn exact_complex_arithmetic_and_modulus() {
        let z1 = Complex::parse("3 + 4i").unwrap();
        let z2 = Complex::parse("1 - 2i").unwrap();
        assert_eq!(z1.modulus().unwrap().as_rational(), Some(Rational::from_i64(5)));
        assert_eq!(z1.mul(&z2), Complex::parse("11 - 2i").unwrap());
        assert_eq!(z1.div(&z2).unwrap(), Complex::parse("-1 + 2i").unwrap());
        assert_eq!(Complex::imag_unit().pow_i32(4).unwrap(), Complex::from_real(Rational::one()));
    }

    #[test]
    fn exact_special_angle_trig_and_inverses() {
        assert_eq!(exact_sin_deg(&Rational::from_i64(30)).unwrap().as_rational(), Some(Rational::from_ratio(1, 2).unwrap()));
        assert_eq!(exact_tan_deg(&Rational::from_i64(15)).unwrap().format_latex(), "2 - \\sqrt{3}");
        assert_eq!(exact_tan_deg(&Rational::from_i64(75)).unwrap().format_latex(), "2 + \\sqrt{3}");
        assert!(exact_tan_deg(&Rational::from_i64(90)).is_err());
        let s60 = exact_sin_deg(&Rational::from_i64(60)).unwrap();
        assert_eq!(exact_asin_rad(&s60).unwrap().format_latex(), "\\frac{\\pi}{3}");
        assert_eq!(exact_asin_rad(&s60).unwrap().to_degrees().unwrap(), Rational::from_i64(60));
    }

    #[test]
    fn exact_matrix_det_inverse_and_linear_solve() {
        let a = Matrix::new(vec![
            vec![Rational::from_i64(2), Rational::from_i64(1)],
            vec![Rational::from_i64(5), Rational::from_i64(3)],
        ])
        .unwrap();
        assert_eq!(a.det().unwrap(), Rational::one());
        let inv = a.inverse().unwrap();
        assert_eq!(a.mul(&inv).unwrap(), Matrix::identity(2).unwrap());
        let sol = a.solve_linear(&[Rational::from_i64(7), Rational::from_i64(19)]).unwrap();
        assert_eq!(sol, vec![Rational::from_i64(2), Rational::from_i64(3)]);
    }

    #[test]
    fn exact_solvers_intervals_geometry_stats_and_proofs() {
        // x^3 - 6x^2 + 11x - 6 = (x-1)(x-2)(x-3)
        let cubic = Poly::new('x', vec![
            Rational::from_i64(-6),
            Rational::from_i64(11),
            Rational::from_i64(-6),
            Rational::from_i64(1),
        ]);
        let roots = solve_poly(&cubic, false).unwrap();
        assert_eq!(roots.len(), 3);
        assert!(Value::Set(roots).matches_answer("3, 1, 2", Some(ShowAs::Set), None).unwrap());

        // -2x + 6 <= 0 -> x >= 3 -> [3, ∞)
        let iv = solve_linear_inequality(&Rational::from_i64(-2), &Rational::from_i64(6), "<=").unwrap();
        assert_eq!(iv.format_latex(), "[3, \\infty)");
        assert!(iv.contains(&Rational::from_i64(3)));
        assert!(!iv.contains(&Rational::from_i64(2)));

        // Shoelace area of 3-4-5 right triangle = 6
        let tri = vec![
            Point::new(Rational::zero(), Rational::zero()),
            Point::new(Rational::from_i64(3), Rational::zero()),
            Point::new(Rational::zero(), Rational::from_i64(4)),
        ];
        assert_eq!(polygon_area(&tri).unwrap(), Rational::from_i64(6));

        // Binomial P(X = 2) for n=4, p=1/2 = 6/16 = 3/8
        assert_eq!(binomial_pmf(4, 2, &Rational::from_ratio(1, 2).unwrap()).unwrap(), Rational::from_ratio(3, 8).unwrap());

        // Machine-verified two-column algebraic proof (and catching a bad intermediate step!)
        let good = vec![
            ProofStep { statement: "2x + 3 = 11".into(), reason: "Given".into() },
            ProofStep { statement: "2x = 8".into(), reason: "Subtraction Property of Equality".into() },
            ProofStep { statement: "x = 4".into(), reason: "Division Property of Equality".into() },
        ];
        assert!(verify_algebraic_proof(&good, 'x').ok);

        let bad = vec![
            ProofStep { statement: "2x + 3 = 11".into(), reason: "Given".into() },
            ProofStep { statement: "2x = 14".into(), reason: "Subtraction Property of Equality".into() },
            ProofStep { statement: "x = 4".into(), reason: "Division Property of Equality".into() },
        ];
        let rep = verify_algebraic_proof(&bad, 'x');
        assert!(!rep.ok);
        assert!(rep.errors[0].contains("line 2"));
    }

    #[test]
    fn unordered_sets_and_unit_guarded_answers() {
        let s = Value::Set(vec![
            Value::Rational(Rational::from_i64(3)),
            Value::Rational(Rational::from_i64(2)),
        ]);
        assert!(s.matches_answer("2, 3", Some(ShowAs::Set), None).unwrap());
        let vol = Value::Quantity {
            amount: Rational::from_i64(24),
            unit: Unit::parse("cu ft").unwrap(),
        };
        assert!(vol.matches_answer("24", None, Some("cu ft")).unwrap());
        assert!(vol.matches_answer("24", None, Some("sq ft")).is_err());
    }
}
