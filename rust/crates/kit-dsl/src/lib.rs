#![forbid(unsafe_code)]

pub mod analyze;
mod classroom;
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
pub use eval::{Candidate, EvalOutcome, Evaluator, Kept, KeptEntry};
pub use parser::parse;
pub use restate::{literal_text, marked_known, same_working, writes_down, written, Working, Written};
pub use parser::{pieces, Piece};
pub use steps::{bare, plain_math, read_poly, segments, solutions, typed_holding, typed_wrong, unaccent, unquoted, UNIT_NAMES};

use kit_math::MathError;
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

/// Parse, statically check, and evaluate a DSL program against optional `figure` and `given` JSON.
pub fn run(
    src: &str,
    figure: Option<&serde_json::Value>,
    given: Option<&serde_json::Value>,
) -> Result<EvalOutcome, DslError> {
    let program = parse(src)?;
    let mut roots = Vec::new();
    if figure.is_some() {
        roots.push("figure");
    }
    if given.is_some() {
        roots.push("given");
    }
    validate_static(&program, &roots)?;
    Evaluator::new(figure, given).eval_program(&program)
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
    validate_static(&program, &roots)?;
    Evaluator::new(figure, given).with_candidate(candidate).eval_program(&program)
}

#[cfg(test)]
mod tests {
    use super::*;
    use kit_math::ShowAs;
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
}
