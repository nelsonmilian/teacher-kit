//! One variable raised to the second or third power over the real numbers.
use crate::school::inverse::{self, Degree, Equation, Magnitude, Roots};
use crate::{Exact, MathError, Rational, Value};

pub struct Solution {
    pub variable: char,
    pub variable_on_right: bool,
    pub exponent: u8,
    pub target: i64,
    pub answer: Value,
}

fn invalid() -> MathError {
    MathError::ParseError("expected x^2 = a whole number or x^3 = an integer".into())
}

fn power(text: &str) -> Option<(u8, Degree)> {
    let mut terms = text.trim().chars();
    let variable = terms.next().filter(|v| v.is_ascii_alphabetic())?;
    let exponent = terms.as_str().trim_start();
    let degree = match exponent {
        "²" => Degree::Square,
        "³" => Degree::Cube,
        _ => match exponent.strip_prefix('^')?.trim_start() {
            "2" => Degree::Square,
            "3" => Degree::Cube,
            _ => return None,
        },
    };
    Some((variable as u8, degree))
}

fn number(text: &str) -> Result<(bool, u32), MathError> {
    let text = text.trim();
    let negative = text.starts_with(['-', '−']);
    let digits = text
        .strip_prefix(['-', '+', '−'])
        .unwrap_or(text)
        .trim_start();
    if digits.is_empty() || !digits.bytes().all(|b| b.is_ascii_digit()) {
        return Err(invalid());
    }
    let magnitude = digits.parse::<u32>().map_err(|_| {
        MathError::Overflow(
            "power equation needs an integer of magnitude at most 4294967295".into(),
        )
    })?;
    Ok((negative && magnitude != 0, magnitude))
}

fn positive(root: Magnitude, exponent: u8) -> Result<Value, MathError> {
    match root {
        Magnitude::Integer(k) => Ok(Value::Rational(Rational::from_u128(k.into()))),
        Magnitude::Radical(n) => Exact::nth_root(&Rational::from_u128(n.into()), exponent.into()),
    }
}

fn negative_of(x: &Value) -> Result<Value, MathError> {
    Ok(Exact::from_value(x)?.neg().into_value())
}

fn general(statement: &str) -> Result<Equation, MathError> {
    let (l, r) = statement.split_once('=').ok_or_else(invalid)?;
    let ((variable, degree), rhs, variable_on_right) = match (power(l), power(r)) {
        (Some(power), None) => (power, r, false),
        (None, Some(power)) => (power, l, true),
        _ => return Err(invalid()),
    };
    let (negative, magnitude) = number(rhs)?;
    Ok(Equation {
        variable,
        degree,
        negative,
        magnitude,
        variable_on_right,
    })
}

pub fn solve(statement: &str) -> Result<Solution, MathError> {
    if statement.len() > 128 {
        return Err(MathError::Overflow(
            "power equation exceeds 128 bytes".into(),
        ));
    }
    let (equation, roots) = match inverse::solve(statement.as_bytes()) {
        Ok(result) => result,
        Err(()) => {
            let equation = general(statement)?;
            let roots = equation.roots();
            (equation, roots)
        }
    };
    let target = if equation.negative {
        -i64::from(equation.magnitude)
    } else {
        i64::from(equation.magnitude)
    };
    let exponent = match equation.degree {
        Degree::Square => 2,
        Degree::Cube => 3,
    };
    let values = match roots.ok_or_else(invalid)? {
        Roots::Zero => vec![Value::Rational(Rational::zero())],
        Roots::Pair(v) => {
            let x = positive(v, exponent)?;
            vec![negative_of(&x)?, x]
        }
        Roots::One(sign, v) => {
            let x = positive(v, exponent)?;
            vec![if sign { negative_of(&x)? } else { x }]
        }
    };
    // Recheck the materialized values, including the radical library and sign.
    let expected = Exact::rational(Rational::from_i64(target));
    for root in &values {
        if Exact::from_value(root)?.pow(exponent.into())? != expected {
            return Err(MathError::DomainError(
                "root failed exact substitution".into(),
            ));
        }
    }
    Ok(Solution {
        variable: char::from(equation.variable),
        variable_on_right: equation.variable_on_right,
        exponent,
        target,
        answer: Value::Set(values),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compact_preserves_the_equation_in_both_orders() {
        for v in (b'A'..=b'Z').chain(b'a'..=b'z') {
            for e in [2, 3] {
                for k in [0, -16, 125, i64::from(u32::MAX), -i64::from(u32::MAX)] {
                    let term = format!("{}^{e}", char::from(v));
                    for (right, s) in [
                        (false, format!("{term}={k}")),
                        (true, format!("{k}={term}")),
                    ] {
                        let p = inverse::parse(s.as_bytes()).unwrap();
                        let reference = general(&s).unwrap();
                        assert_eq!(p.variable, v);
                        assert_eq!(p.variable_on_right, right);
                        assert_eq!(p.negative, k < 0);
                        assert_eq!(u64::from(p.magnitude), k.unsigned_abs());
                        assert_eq!(p.degree == Degree::Square, e == 2);
                        assert_eq!(p.roots().is_none(), e == 2 && k < 0);
                        assert!(p.degree == reference.degree);
                        assert_eq!(p.negative, reference.negative);
                        assert_eq!(p.magnitude, reference.magnitude);
                        assert_eq!(p.variable, reference.variable);
                        assert_eq!(p.variable_on_right, reference.variable_on_right);
                    }
                }
            }
        }
        for invalid in [
            "",
            "z^",
            "2^3=1",
            "x^3=01",
            "y^3=+1",
            "x^3=-",
            "x^2=1+2",
            "1=x^3+",
            "x^2=4294967296",
            "-4294967296=x^3",
            "x^2=1\0",
            "1=Y^2\0",
        ] {
            assert!(inverse::parse(invalid.as_bytes()).is_err(), "{invalid:?}");
        }
    }

    #[test]
    fn all_grade_eight_targets_and_large_inputs() {
        for exponent in [2, 3] {
            let targets = if exponent == 2 { 0..=225 } else { -125..=125 };
            for n in targets.chain([65535_i64.pow(2), 4294967295, 1625_i64.pow(3)]) {
                let written = format!("x^{exponent}={n}");
                let solved = solve(&written).unwrap();
                let reversed = solve(&format!("{n} = x ^ {exponent}")).unwrap();
                assert!(reversed.variable_on_right && !solved.variable_on_right);
                assert_eq!(solved.answer, reversed.answer);
                let Value::Set(roots) = solved.answer else {
                    panic!()
                };
                assert_eq!(roots.len(), if exponent == 2 && n != 0 { 2 } else { 1 });
                if roots.len() == 2 {
                    assert_ne!(roots[0], roots[1]);
                }
                if let Some(k) = (0..=65535_i64).find(|k| k.pow(exponent) == n.abs()) {
                    let one = Value::Rational(Rational::from_i64(k * n.signum()));
                    assert_eq!(roots.last(), Some(&one));
                }
            }
        }
    }

    #[test]
    fn keep_the_given_variable_and_reject_other_families() {
        let problem = solve("− 64 = z³").unwrap();
        assert_eq!(problem.variable, 'z');
        assert_eq!(problem.answer.to_string(), "{-4}");
        assert_eq!(solve("t² = +0").unwrap().answer.to_string(), "{0}");
        assert_eq!(solve("x^2=225").unwrap().answer.to_string(), "{-15, 15}");
        for bad in [
            "x^2=-1",
            "x^2=12.0",
            "x^2=2 5",
            "x^2=1/2",
            "xx^3=3",
            "x^4=16",
            "x^2=x^3",
            "3=x^2=2",
            "-x^2=1",
            "x^3=4294967296",
            "x^2=--2",
            "x^2=5e2",
            "x^2=±4",
        ] {
            assert!(solve(bad).is_err(), "{bad}");
        }
    }
}
