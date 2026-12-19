#![forbid(unsafe_code)]

pub mod analyze;
mod builtins;
mod helpers;
mod classroom;
mod lists;
mod models;
mod structure;
mod notation;
mod claims;
mod shapes;
mod discrete;
mod finite;
mod pyramid;
mod allocation;
mod data;
mod numeric;
mod vocabulary;
mod analysis;
mod critical;
mod limits;
mod integration;
mod formulas;
mod polynomial;
mod fractions;
mod coefficients;
mod quadrature;
mod probability;
mod election;
mod facts;
mod spatial;
pub mod ast;
pub mod eval;
pub mod parser;
pub mod restate;
pub mod steps;

pub use analyze::{alpha_normalize, ast_equivalent, ensure_nontrivial, validate_static};
pub use eval::{given_in_picture, Candidate, EvalOutcome, Evaluator, Kept, KeptEntry};
pub use parser::parse;
pub use restate::{literal_text, marked_known, same_working, writes_down, written, Working, Written};
pub use parser::{pieces, Piece};
pub use facts::looked_up_facts;
pub use steps::{bare, plain_math, read_poly, segments, solutions, typed_holding, typed_wrong, unaccent, unquoted, UNIT_NAMES};

use math_engine_core::MathError;
use thiserror::Error;

#[derive(Error, Debug, Clone, PartialEq, Eq)]
pub enum DslError {
    #[error("syntax error: {0}")]
    Parse(String),
    #[error("static check error: {0}")]
    Static(String),
    #[error("restatement refused: {0}")]
    Restatement(String),
    #[error("runtime error: {0}")]
    Runtime(String),
    #[error("step limit exceeded ({0} steps): expression must terminate")]
    StepLimitExceeded(usize),
    #[error(transparent)]
    Math(#[from] MathError),
}

/// Which execution path evaluated a check expression.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ArithEngine {
    Proved,
    General,
}

fn given_subst_items(given: &serde_json::Value) -> Option<(Vec<String>, Vec<math_engine_core::Rational>)> {
    let serde_json::Value::Object(map) = given else {
        return None;
    };
    let mut names = Vec::new();
    let mut env = Vec::new();
    for (name, value) in map {
        if let serde_json::Value::Number(n) = value {
            if let Ok(r) = math_engine_core::Rational::parse_exponent_form(&n.to_string()) {
                names.push(name.clone());
                env.push(r);
            }
        }
    }
    Some((names, env))
}

fn subst_of_given(expr: &ast::Expr, names: &[String]) -> Option<math_engine_core::rational::SubstExpr> {
    use ast::{BinOp, Expr, UnaryOp};
    use math_engine_core::rational::{subst_literal, SubstExpr};
    match expr {
        Expr::Number(r) => subst_literal(r),
        Expr::Field { target, name } => {
            let Expr::Ident(root) = target.as_ref() else {
                return None;
            };
            if root != "given" {
                return None;
            }
            let pos = names.iter().position(|n| n == name)?;
            Some(SubstExpr::Var(pos))
        }
        Expr::Unary { op: UnaryOp::Neg, expr } => {
            Some(SubstExpr::Neg(Box::new(subst_of_given(expr, names)?)))
        }
        Expr::Binary { op, left, right } => {
            let l = Box::new(subst_of_given(left, names)?);
            let r = Box::new(subst_of_given(right, names)?);
            match op {
                BinOp::Add => Some(SubstExpr::Add(l, r)),
                BinOp::Sub => Some(SubstExpr::Sub(l, r)),
                BinOp::Mul => Some(SubstExpr::Mul(l, r)),
                BinOp::Div => Some(SubstExpr::Div(l, r)),
                _ => None,
            }
        }
        _ => None,
    }
}

fn eval_given_rational(
    program: &ast::Program,
    given: &serde_json::Value,
) -> Option<Result<math_engine_core::Value, DslError>> {
    use ast::{BinOp, Expr};
    use math_engine_core::rational::RelOp;
    if !program.statements.is_empty() {
        return None;
    }
    let (names, env) = given_subst_items(given)?;
    if let Expr::Binary { op, left, right } = &program.result {
        let rel = match op {
            BinOp::Eq => Some(RelOp::Eq),
            BinOp::Ne => Some(RelOp::Ne),
            BinOp::Lt => Some(RelOp::Lt),
            BinOp::Le => Some(RelOp::Le),
            BinOp::Gt => Some(RelOp::Gt),
            BinOp::Ge => Some(RelOp::Ge),
            _ => None,
        };
        if let Some(rel) = rel {
            let lhs = subst_of_given(left, &names)?;
            let rhs = subst_of_given(right, &names)?;
            return Some(
                math_engine_core::Rational::check_relation_subst(lhs, rel, rhs, &env)
                    .map(math_engine_core::Value::Bool)
                    .map_err(DslError::from),
            );
        }
    }
    let expr = subst_of_given(&program.result, &names)?;
    Some(match math_engine_core::Rational::eval_subst(expr, &env) {
        Ok(value) => {
            if value.bits() > math_engine_core::MAX_BITS {
                Err(DslError::Runtime(format!(
                    "a value in this check grew past {} digits, which no school problem needs",
                    math_engine_core::MAX_DIGITS
                )))
            } else {
                Ok(math_engine_core::Value::Rational(value))
            }
        }
        Err(e) => Err(DslError::from(e)),
    })
}

thread_local! {
    static LANGUAGE: std::cell::RefCell<Option<String>> = const { std::cell::RefCell::new(None) };
}

/// Run `f` with `language` naming the language a problem's answer is read in, "en" or "es": a problem whose answer
/// is given in each language is checked in each, and its check can say a word each language's way,
/// record("en", "yes", "es", "sí")[language].
pub fn in_language<T>(language: &str, f: impl FnOnce() -> T) -> T {
    let outer = LANGUAGE.with(|l| l.replace(Some(language.to_string())));
    let out = f();
    LANGUAGE.with(|l| *l.borrow_mut() = outer);
    out
}

/// The language a check is being run in, where it is run in each.
pub(crate) fn language() -> Option<String> {
    LANGUAGE.with(|l| l.borrow().clone())
}

/// Parse, statically check, and evaluate a DSL program against optional `figure` and `given` JSON,
/// reporting whether the Lean-proved arithmetic evaluator handled the expression directly.
pub fn run_with_engine(
    src: &str,
    figure: Option<&serde_json::Value>,
    given: Option<&serde_json::Value>,
) -> Result<(EvalOutcome, ArithEngine), DslError> {
    if let Some(value) = math_engine_core::Rational::eval_proved(src)? {
        if value.bits() > math_engine_core::MAX_BITS {
            return Err(DslError::Runtime(format!(
                "a value in this check grew past {} digits, which no school problem needs",
                math_engine_core::MAX_DIGITS
            )));
        }
        return Ok((
            EvalOutcome {
                value: math_engine_core::Value::Rational(value),
                kept: Kept::default(),
                known: Vec::new(),
                steps_used: 1,
                figure_reads: Default::default(),
            },
            ArithEngine::Proved,
        ));
    }
    let program = parse(src)?;
    let mut roots = Vec::new();
    if figure.is_some() {
        roots.push("figure");
    }
    if given.is_some() {
        roots.push("given");
    }
    if language().is_some() {
        roots.push("language");
    }
    validate_static(&program, &roots)?;
    if let Some(g) = given {
        if let Some(result) = eval_given_rational(&program, g) {
            let value = result?;
            return Ok((
                EvalOutcome {
                    value,
                    kept: Kept::default(),
                    known: Vec::new(),
                    steps_used: 1,
                    figure_reads: Default::default(),
                },
                ArithEngine::Proved,
            ));
        }
    }
    Ok((
        Evaluator::new(figure, given).eval_program(&program)?,
        ArithEngine::General,
    ))
}

/// Parse, statically check, and evaluate a DSL program against optional `figure` and `given` JSON.
pub fn run(
    src: &str,
    figure: Option<&serde_json::Value>,
    given: Option<&serde_json::Value>,
) -> Result<EvalOutcome, DslError> {
    run_with_engine(src, figure, given).map(|(out, _)| out)
}

/// Run a check that tests the answer it is handed, where answers vary: `answer` is that answer, and fits(value) says
/// whether a value the check works out is it.
pub fn run_testing(
    src: &str,
    figure: Option<&serde_json::Value>,
    given: Option<&serde_json::Value>,
    candidate: eval::Candidate,
) -> Result<EvalOutcome, DslError> {
    let program = parse(src)?;
    let mut roots = vec!["answer"];
    if figure.is_some() {
        roots.push("figure");
    }
    if given.is_some() {
        roots.push("given");
    }
    if language().is_some() {
        roots.push("language");
    }
    validate_static(&program, &roots)?;
    Evaluator::new(figure, given).with_candidate(candidate).eval_program(&program)
}

#[cfg(test)]
mod tests {
    use super::*;
    use math_engine_core::ShowAs;
    use serde_json::json;

    #[test]
    fn aquarium_surface_area_with_units_and_kept_values() {
        let fig = json!({ "net": "box", "edges": [5, 4, 3], "unit": "ft" });
        let src = r#"
            let (l, w, h) = figure.edges
            let u = figure.unit
            let tb = keep("tb", 2 * qty(l, u) * qty(w, u))
            let fb = keep("fb", 2 * qty(l, u) * qty(h, u))
            let lr = keep("lr", 2 * qty(w, u) * qty(h, u))
            tb + fb + lr
        "#;
        let out = run(src, Some(&fig), None).unwrap();
        assert!(out.value.matches_answer("94", None, Some("sq ft")).unwrap());
        // Dimensional safety: refuses treating 94 sq ft as cu ft!
        assert!(out.value.matches_answer("94", None, Some("cu ft")).is_err());
        assert_eq!(out.kept["tb"].formatted, "40 sq ft");
        assert_eq!(out.kept["fb"].formatted, "30 sq ft");
        assert_eq!(out.kept["lr"].formatted, "24 sq ft");
    }

    #[test]
    fn fractional_cube_packing_exact_mixed_number() {
        let fig = json!({ "box": ["7/2", "3/2", 1], "cube": "1/2", "unit": "ft" });
        let src = r#"
            let (l, w, h) = figure.box
            let c = figure.cube
            let cubes = keep("cubes", (l / c) * (w / c) * (h / c))
            cubes * c ^ 3
        "#;
        let out = run(src, Some(&fig), None).unwrap();
        assert!(out.value.matches_answer("5 1/4", Some(ShowAs::Mixed), None).unwrap());
        assert_eq!(out.kept["cubes"].formatted, "42");
    }

    #[test]
    fn anti_restatement_blocks_trivial_checks_and_variable_wrappers() {
        let p1 = parse("52").unwrap();
        assert!(matches!(ensure_nontrivial(&p1, "52"), Err(DslError::Restatement(_))));

        let p2 = parse("let a = 8\nlet b = 15\nF(8, 15)").unwrap();
        assert!(matches!(ensure_nontrivial(&p2, "8/15"), Err(DslError::Restatement(_))));

        let p3 = parse("8 / 15").unwrap();
        assert!(matches!(ensure_nontrivial(&p3, "8/15"), Err(DslError::Restatement(_))));

        let p4 = parse("known(52)").unwrap();
        assert!(matches!(ensure_nontrivial(&p4, "52"), Err(DslError::Restatement(_))));
    }

    #[test]
    fn alpha_equivalence_catches_renamed_cross_check() {
        let a = parse("let l = figure.edges[0]\nlet w = figure.edges[1]\nl * w").unwrap();
        let b = parse("let x = figure.edges[0]\nlet y = figure.edges[1]\nx * y").unwrap();
        assert!(ast_equivalent(&a, &b));

        let c = parse("let l = figure.edges[0]\nlet w = figure.edges[1]\nw * l").unwrap();
        assert!(!ast_equivalent(&a, &c));
    }

    #[test]
    fn step_equation_auditor_catches_wrong_arithmetic() {
        assert!(typed_wrong(r"Top and bottom: \(2 \times (5 \times 4) = 40\text{ sq ft}\).", None).is_empty());
        assert!(typed_wrong(r"Total: \(40 + 30 + 24 = 94\) sq ft.", None).is_empty());
        let doubts = typed_wrong(r"Add wrong: \(40 + 30 + 24 = 99\text{ sq ft}\).", None);
        assert_eq!(doubts, vec!["40 + 30 + 24 = 99 sq ft, where 40 + 30 + 24 is 94"]);
    }

    #[test]
    fn pure_arithmetic_runs_through_proved_evaluator_and_matches_general() {
        let proved_cases = [
            "4+3",
            "0.8/0.008",
            "3.407-3-0.4",
            "(-3/4)/(9/8)",
            "-3.50-12.75",
            "1+3/8",
            "30*40*(1+15/100)+20*35*(1-10/100)+(2000-30*40-20*35)-12",
            "(2.6-(20/50*0+15/50*2+5/50*10))/(10/50)",
        ];
        for src in proved_cases {
            let (out, engine) = run_with_engine(src, None, None).expect(src);
            assert_eq!(engine, ArithEngine::Proved, "{src}");
            let program = parse(src).unwrap();
            let general = Evaluator::new(None, None).eval_program(&program).unwrap();
            assert_eq!(out.value, general.value, "{src}");
        }

        assert!(matches!(
            run_with_engine("5/(3-3)", None, None),
            Err(DslError::Math(MathError::DivisionByZero))
        ));

        let given = json!({ "a": "3/4", "b": "2/5" });
        let (out, engine) = run_with_engine("given.a + given.b", None, Some(&given)).unwrap();
        assert_eq!(engine, ArithEngine::General);
        assert!(out.value.matches_answer("23/20", None, None).unwrap());

        let (out, engine) = run_with_engine("2^3", None, None).unwrap();
        assert_eq!(engine, ArithEngine::General);
        assert!(out.value.matches_answer("8", None, None).unwrap());
    }
}
