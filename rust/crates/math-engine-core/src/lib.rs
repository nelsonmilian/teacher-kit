#![forbid(unsafe_code)]

pub mod approx;
pub mod certificate;
pub use certificate::{Certifiable, CertificateError, Certified, CERT_SCHEMA_VERSION};
pub mod certify;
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
pub mod real_root;
pub use real_root::RealRoot;
pub mod step_cert;
pub use step_cert::{
    certify_linear_step_chain, verify_step_chain_for_task, FrozenTask, StepChainCertificate,
    StepChainCertified, StepChainWitness, StepWitness, SubstitutionCheckWitness,
    STEP_CHAIN_CHECKER, STEP_CHAIN_FAMILY,
};
pub mod sturm_cert;
pub use sturm_cert::{
    certify_real_roots, verify_single_root, RootBracket, SturmCertifiedRoots,
    SturmRootCertificate, SturmRootWitness, SturmStep,
};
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
pub use geom::{
    affine_model, angle_pair, arc_sector, avg_rate, box_surface_area, circle_area,
    circle_circumference, cone_volume, cylinder_surface_area, cylinder_volume, hypotenuse,
    line_relation, point_on_circle, polygon_angle_sum, polygon_area, polygon_perimeter,
    prism_volume, pyramid_volume, rect_area, similar_sss, sphere_surface_area, sphere_volume,
    trapezoid_area, triangle_area, triangle_class, Point, Vector2,
};
pub use matrix::{LinearSolution, Matrix};
pub use poly::Poly;
pub use proof::{parse_equation, parse_linear_poly, verify_algebraic_proof, ProofReport, ProofStep};
pub use radical::{simplify_radicand, RadicalSum};
pub use rational::{from_local, NumberMarks, Rational, MAX_BITS, MAX_DIGITS};
pub use solver::{solve_linear_inequality, solve_poly, Interval};
pub use stats::{
    are_independent, arith_seq, arrange, binomial_cdf, binomial_pmf, choose, compound_interest,
    cond_prob, count_groups, equal_share, factorial, geom_seq, histogram, is_prime,
    linear_regression, mad, mean, median, modes, prime_factors, proportion, quartiles,
    quartiles_with_mode, register_balance, relative_freq, sample_indices, sample_inference,
    simple_interest, unit_rate, variance, TwoWayTable,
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
        assert_eq!(rat.format_latex(), "\\sqrt{2} - 1");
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

    #[test]
    fn track_a_hardened_windows_and_k8_runtime_paths() {
        // Arbitrary-precision (> u128::MAX) gcd, lcm, mod (incl. negative), round, money, decimals, mixed.
        let big_a = Rational::parse("10000000000000000000000000000000000000000").unwrap(); // 10^40
        let big_b = Rational::parse("6000000000000000000000000000000000000000").unwrap(); // 6*10^39
        assert_eq!(
            big_a.gcd_int(&big_b).unwrap(),
            Rational::parse("2000000000000000000000000000000000000000").unwrap()
        );
        assert_eq!(
            big_a.lcm_int(&big_b).unwrap(),
            Rational::parse("30000000000000000000000000000000000000000").unwrap()
        );
        assert_eq!(
            Rational::from_i64(-7).mod_int(&Rational::from_i64(5)).unwrap(),
            Rational::from_i64(3)
        );
        assert_eq!(
            big_a.mod_int(&big_b).unwrap(),
            Rational::parse("4000000000000000000000000000000000000000").unwrap()
        );
        let big_dec = Rational::parse("1234567890123456789012345678901234567890.5").unwrap();
        assert_eq!(
            big_dec.round_places(0).unwrap(),
            Rational::parse("1234567890123456789012345678901234567891").unwrap()
        );
        assert_eq!(
            approx::round_rational(&(-big_dec.clone()), 0).unwrap(),
            Rational::parse("-1234567890123456789012345678901234567891").unwrap()
        );
        assert!(big_dec.format_money().unwrap().ends_with(".50"));
        assert!(Rational::parse("0.0000000000000000000000000000000000000001").unwrap() > Rational::zero());
        assert_eq!(Rational::parse("2 5/3").unwrap(), Rational::from_ratio(11, 3).unwrap());
        assert_eq!(Rational::from_i64(5).pow_i32(0).unwrap(), Rational::one());

        // Large factorial/arrange/choose (> n=34) certified via Rational arithmetic.
        assert!(factorial(50).unwrap() > Rational::zero());
        assert!(arrange(40, 5).unwrap() > Rational::zero());
        assert_eq!(
            choose(40, 5).unwrap() * factorial(5).unwrap(),
            arrange(40, 5).unwrap()
        );

        // 3x3 matrix inverse certified via A * A^-1 == I.
        let m3 = Matrix::new(vec![
            vec![Rational::from_i64(2), Rational::from_i64(1), Rational::from_i64(0)],
            vec![Rational::from_i64(1), Rational::from_i64(3), Rational::from_i64(1)],
            vec![Rational::from_i64(0), Rational::from_i64(1), Rational::from_i64(2)],
        ])
        .unwrap();
        let inv3 = m3.inverse().unwrap();
        assert_eq!(m3.mul(&inv3).unwrap(), Matrix::identity(3).unwrap());

        // Unbounded and half-bounded Interval::contains certified.
        let all = Interval::new(None, false, None, false).unwrap();
        assert!(all.contains(&Rational::from_i64(-99)));
        let ray_hi = Interval::new(None, false, Some(Rational::from_i64(4)), true).unwrap();
        assert!(ray_hi.contains(&Rational::from_i64(4)));
        assert!(!ray_hi.contains(&Rational::from_i64(5)));

        // Irrational and complex quadratic roots certified.
        let irrat = Poly::new('x', vec![Rational::from_i64(-2), Rational::zero(), Rational::one()]);
        assert_eq!(solve_poly(&irrat, false).unwrap().len(), 2);
        let cplx_rat = Poly::new('x', vec![Rational::from_i64(4), Rational::zero(), Rational::one()]);
        assert_eq!(solve_poly(&cplx_rat, true).unwrap().len(), 2);
        let cplx_irrat = Poly::new('x', vec![Rational::from_i64(5), Rational::from_i64(2), Rational::one()]);
        assert_eq!(solve_poly(&cplx_irrat, true).unwrap().len(), 2);

        // Complete Region::combine cell decomposition (incl. open subintervals & rays).
        let r1 = Region::solve(&Poly::new('x', vec![Rational::from_i64(-1), Rational::one()]), ">").unwrap();
        let r2 = Region::solve(&Poly::new('x', vec![Rational::from_i64(-5), Rational::one()]), "<=").unwrap();
        let inter = r1.combine(&r2, false).unwrap();
        assert!(inter.contains(&Value::Rational(Rational::from_i64(3))).unwrap());
        assert!(!inter.contains(&Value::Rational(Rational::from_i64(1))).unwrap());
        assert!(inter.contains(&Value::Rational(Rational::from_i64(5))).unwrap());

        // Newly wired K-8 runtime functions.
        assert_eq!(rect_area(&Rational::from_i64(4), &Rational::from_i64(7)).unwrap(), Rational::from_i64(28));
        assert_eq!(triangle_area(&Rational::from_i64(6), &Rational::from_i64(5)).unwrap(), Rational::from_i64(15));
        assert_eq!(trapezoid_area(&Rational::from_i64(3), &Rational::from_i64(5), &Rational::from_i64(4)).unwrap(), Rational::from_i64(16));
        assert_eq!(
            Point::new(Rational::zero(), Rational::zero())
                .section_point(&Point::new(Rational::from_i64(6), Rational::from_i64(3)), &Rational::from_i64(1), &Rational::from_i64(2))
                .unwrap(),
            Point::new(Rational::from_i64(2), Rational::from_i64(1))
        );
        assert_eq!(line_relation(&Rational::from_i64(2), &Rational::from_ratio(-1, 2).unwrap()), "perpendicular");
        assert_eq!(cond_prob(&Rational::from_ratio(1, 6).unwrap(), &Rational::from_ratio(1, 2).unwrap()).unwrap(), Rational::from_ratio(1, 3).unwrap());
        assert_eq!(
            are_independent(
                &Rational::from_ratio(1, 3).unwrap(),
                &Rational::from_ratio(1, 2).unwrap(),
                &Rational::from_ratio(1, 6).unwrap(),
            ).unwrap(),
            true
        );
        assert_eq!(
            are_independent(
                &Rational::from_ratio(1, 2).unwrap(),
                &Rational::from_ratio(1, 2).unwrap(),
                &Rational::from_ratio(1, 6).unwrap(),
            ).unwrap(),
            false
        );
        assert_eq!(unit_rate(&Rational::from_i64(150), &Rational::from_i64(3)).unwrap(), Rational::from_i64(50));
        assert_eq!(proportion(&Rational::from_i64(2), &Rational::from_i64(3), &Rational::from_i64(8)).unwrap(), Rational::from_i64(12));
        assert_eq!(relative_freq(3, 12).unwrap(), Rational::from_ratio(1, 4).unwrap());
        assert_eq!(
            histogram(
                &[Rational::from_i64(1), Rational::from_i64(2), Rational::from_i64(6), Rational::from_i64(10)],
                &Rational::zero(),
                &Rational::from_i64(10),
                &Rational::from_i64(5),
            ).unwrap(),
            vec![2, 2]
        );
        assert_eq!(triangle_class(&Rational::from_i64(3), &Rational::from_i64(4), &Rational::from_i64(5)).unwrap(), "scalene");
        assert_eq!(polygon_perimeter(&[Rational::from_i64(3), Rational::from_i64(4), Rational::from_i64(5)]).unwrap(), Rational::from_i64(12));
        assert_eq!(prism_volume(&Rational::from_i64(12), &Rational::from_i64(5)).unwrap(), Rational::from_i64(60));
        assert_eq!(box_surface_area(&Rational::from_i64(2), &Rational::from_i64(3), &Rational::from_i64(4)).unwrap(), Rational::from_i64(52));
        assert_eq!(pyramid_volume(&Rational::from_i64(12), &Rational::from_i64(5)).unwrap(), Rational::from_i64(20));
        assert_eq!(angle_pair("complementary", &Rational::from_i64(35)).unwrap(), Rational::from_i64(55));
        assert_eq!(polygon_angle_sum(5).unwrap(), 540);
        assert_eq!(
            similar_sss(
                &Rational::from_i64(3), &Rational::from_i64(4), &Rational::from_i64(5),
                &Rational::from_i64(6), &Rational::from_i64(8), &Rational::from_i64(10),
            ).unwrap(),
            Some(Rational::from_i64(2))
        );
        assert_eq!(hypotenuse(&Rational::from_i64(3), &Rational::from_i64(4)).unwrap().as_rational(), Some(Rational::from_i64(5)));
        // Irrational hypotenuse & distance certified via check_radical_product
        let hyp_irr = hypotenuse(&Rational::from_i64(2), &Rational::from_i64(4)).unwrap();
        assert_eq!(hyp_irr.terms.get(&5), Some(&Rational::from_i64(2)));
        let dist_irr = Point::new(Rational::zero(), Rational::zero())
            .dist(&Point::new(Rational::from_i64(1), Rational::from_i64(2)))
            .unwrap();
        assert_eq!(dist_irr.terms.get(&5), Some(&Rational::one()));
        // Complex quadratic with radical imaginary part (x^2 + 3 = 0) and rational imaginary part (x^2 + 4 = 0)
        assert_eq!(
            solve_poly(&Poly::new('x', vec![Rational::from_i64(3), Rational::zero(), Rational::one()]), true).unwrap().len(),
            2
        );
        assert_eq!(
            solve_poly(&Poly::new('x', vec![Rational::from_i64(4), Rational::zero(), Rational::one()]), true).unwrap().len(),
            2
        );
        // Histogram boundary placement: 5 belongs to bin 1 ([5, 10]), not bin 0 ([0, 5))
        assert_eq!(
            histogram(
                &[Rational::zero(), Rational::from_i64(5), Rational::from_i64(10)],
                &Rational::zero(),
                &Rational::from_i64(10),
                &Rational::from_i64(5),
            ).unwrap(),
            vec![1, 2]
        );
        assert!(point_on_circle(&Point::new(Rational::zero(), Rational::zero()), &Rational::from_i64(5), &Point::new(Rational::from_i64(3), Rational::from_i64(4))).unwrap());
        assert_eq!(arc_sector(&Rational::from_i64(90), &Rational::from_i64(36)).unwrap(), Rational::from_i64(9));
        assert_eq!(count_groups(&[4, 4, 4]).unwrap(), 12);
        assert_eq!(equal_share(&Rational::from_i64(15), 4).unwrap(), Rational::from_ratio(15, 4).unwrap());
        assert_eq!(avg_rate(&Rational::from_i64(1), &Rational::from_i64(3), &Rational::from_i64(4), &Rational::from_i64(15)).unwrap(), Rational::from_i64(4));
        assert_eq!(affine_model(&Rational::from_i64(3), &Rational::from_i64(4), &Rational::from_i64(2)), Rational::from_i64(14));
        assert_eq!(arith_seq(&Rational::from_i64(2), &Rational::from_i64(3), 4).unwrap(), (Rational::from_i64(14), Rational::from_i64(40)));
        assert_eq!(geom_seq(&Rational::from_i64(2), &Rational::from_i64(3), 3).unwrap(), (Rational::from_i64(54), Rational::from_i64(80)));
        assert_eq!(
            sample_inference(15, 50, 400, &Rational::from_ratio(1, 20).unwrap()).unwrap(),
            (
                Rational::from_ratio(3, 10).unwrap(),
                Rational::from_ratio(1, 4).unwrap(),
                Rational::from_ratio(7, 20).unwrap(),
                Rational::from_i64(120),
            )
        );
        assert_eq!(
            approx::compare(
                &Value::Radical(RadicalSum::sqrt_rational(&Rational::from_i64(2)).unwrap()),
                &Value::Rational(Rational::from_ratio(3, 2).unwrap()),
            ).unwrap(),
            std::cmp::Ordering::Less
        );

        // Phase 5 K-8 certified capabilities: MAD, inclusive/exclusive quartiles, sampling, curved measures, finance, TwoWay.
        let sample_vals: Vec<Rational> = [1, 2, 3, 4, 5].into_iter().map(Rational::from_i64).collect();
        assert_eq!(mad(&sample_vals).unwrap(), Rational::from_ratio(6, 5).unwrap());
        let (q1e, q2e, q3e, iqre) = quartiles_with_mode(&sample_vals, false).unwrap();
        assert_eq!((q1e, q2e, q3e, iqre), (
            Rational::from_ratio(3, 2).unwrap(),
            Rational::from_i64(3),
            Rational::from_ratio(9, 2).unwrap(),
            Rational::from_i64(3),
        ));
        let (q1i, q2i, q3i, iqri) = quartiles_with_mode(&sample_vals, true).unwrap();
        assert_eq!((q1i, q2i, q3i, iqri), (
            Rational::from_i64(2),
            Rational::from_i64(3),
            Rational::from_i64(4),
            Rational::from_i64(2),
        ));

        let draw_a = sample_indices(10, 4, 42, false).unwrap();
        let draw_b = sample_indices(10, 4, 42, false).unwrap();
        assert_eq!(draw_a, draw_b);
        assert_eq!(draw_a.len(), 4);
        assert!(sample_indices(3, 4, 1, false).is_err());
        assert_eq!(sample_indices(3, 10, 99, true).unwrap().len(), 10);

        assert_eq!(circle_circumference(&Rational::from_i64(3)).unwrap(), PiExpr::pi_multiple(Rational::from_i64(6)));
        assert_eq!(circle_area(&Rational::from_i64(3)).unwrap(), PiExpr::pi_multiple(Rational::from_i64(9)));
        assert_eq!(cylinder_volume(&Rational::from_i64(3), &Rational::from_i64(5)).unwrap(), PiExpr::pi_multiple(Rational::from_i64(45)));
        assert_eq!(cylinder_surface_area(&Rational::from_i64(3), &Rational::from_i64(5)).unwrap(), PiExpr::pi_multiple(Rational::from_i64(48)));
        assert_eq!(cone_volume(&Rational::from_i64(3), &Rational::from_i64(5)).unwrap(), PiExpr::pi_multiple(Rational::from_i64(15)));
        assert_eq!(sphere_volume(&Rational::from_i64(3)).unwrap(), PiExpr::pi_multiple(Rational::from_i64(36)));
        assert_eq!(sphere_surface_area(&Rational::from_i64(3)).unwrap(), PiExpr::pi_multiple(Rational::from_i64(36)));
        assert!(circle_area(&Rational::zero()).is_err());

        let (si, sa) = simple_interest(&Rational::from_i64(1000), &Rational::from_ratio(5, 100).unwrap(), &Rational::from_i64(3)).unwrap();
        assert_eq!((si, sa), (Rational::from_i64(150), Rational::from_i64(1150)));
        let (ci, ca) = compound_interest(&Rational::from_i64(1000), &Rational::from_ratio(10, 100).unwrap(), 1, 2).unwrap();
        assert_eq!((ci, ca), (Rational::from_i64(210), Rational::from_i64(1210)));
        assert_eq!(
            register_balance(&Rational::from_i64(250), &[Rational::from_i64(-45), Rational::from_i64(100), Rational::from_ratio(-2550, 100).unwrap()]).unwrap(),
            Rational::from_ratio(27950, 100).unwrap()
        );

        let tw = TwoWayTable::new(vec![vec![12, 18], vec![28, 42]]).unwrap();
        assert_eq!(tw.grand_total, 100);
        assert_eq!(tw.row_totals, vec![30, 70]);
        assert_eq!(tw.col_totals, vec![40, 60]);
        assert_eq!(tw.joint(0, 0).unwrap(), Rational::from_ratio(3, 25).unwrap());
        assert_eq!(tw.row_cond(0, 0).unwrap(), Rational::from_ratio(2, 5).unwrap());
        assert_eq!(tw.col_cond(0, 0).unwrap(), Rational::from_ratio(3, 10).unwrap());
        assert_eq!(tw.row_marginal(1).unwrap(), Rational::from_ratio(7, 10).unwrap());
        assert_eq!(tw.col_marginal(1).unwrap(), Rational::from_ratio(3, 5).unwrap());
        assert!(TwoWayTable::new(vec![vec![0, 0], vec![0, 0]]).is_err());
        assert!(TwoWayTable::new(vec![vec![1, 2], vec![3]]).is_err());
    }
}
