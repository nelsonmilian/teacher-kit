//! Single-line, exact math for a tool call. Authored programs, grading, and
//! proof replay never pass through this reader.
use std::collections::BTreeSet;

use crate::ast::{BinOp, Expr, Program, UnaryOp};
use crate::{eval::eval_binary, helpers::bad, parser::parse_math, validate_static, DslError, Evaluator};
use math_engine_core::{solve_poly, Comparison, Poly, Rational, Region, Sparse, Value};

mod chain;
pub use chain::{check_chain, ChainReport, ChainStatus};

type Result<T> = std::result::Result<T, DslError>;

fn letter(name: &str) -> Result<char> {
    match name.as_bytes() {
        [b'e' | b'i' | b'E' | b'I'] => Err(bad("Use an unambiguous variable other than e or i.")),
        [c] if c.is_ascii_alphabetic() => Ok(*c as char),
        _ => Err(bad(format!("Expected a single variable, found '{name}'. Write products with *."))),
    }
}

// Only this small grammar may introduce free variables. Turn each one into
// the same P("x") node an author would use. Collect names *before* reduction
// so that y-y cannot silently change the variable of a task.
fn lower(expr: &mut Expr, names: &mut BTreeSet<char>) -> Result<bool> {
    use BinOp::*;
    match expr {
        Expr::Number(_) => Ok(false),
        Expr::Ident(name) if name == "PI" => Ok(false),
        Expr::Ident(name) => {
            names.insert(letter(name)?);
            *expr = Expr::Call { name: "P".into(), args: vec![Expr::Str(name.clone())] };
            Ok(true)
        }
        Expr::Unary { op: UnaryOp::Neg, expr } => lower(expr, names),
        Expr::Binary { op: op @ (Add | Sub | Mul | Div | Pow), left, right } => {
            let symbolic = lower(left, names)?;
            let rhs = lower(right, names)?;
            if *op == Div && rhs {
                return Err(bad("A variable denominator needs explicit domain checks. Use the DSL."));
            }
            if *op == Pow {
                let power = match right.as_ref() {
                    Expr::Number(n) => n,
                    Expr::Unary { op: UnaryOp::Neg, expr } if !symbolic => {
                        let Expr::Number(n) = expr.as_ref() else { return Err(bad("Use a literal exponent.")) };
                        n
                    }
                    _ => return Err(bad("Use a literal exponent, positive for a polynomial.")),
                };
                if !power.is_integer() || power > &Rational::from_i64(64) || (symbolic && power.is_zero()) {
                    return Err(bad("Use an integer exponent up to 64, positive for a polynomial."));
                }
            }
            Ok(symbolic || rhs)
        }
        Expr::Call { name, args } if name == "sqrt" && args.len() == 1 => {
            if lower(&mut args[0], names)? {
                return Err(bad("Use a numeric radicand here. Symbolic roots need domain checks."));
            }
            Ok(false)
        }
        _ => Err(bad("Expected arithmetic. Write multiplication explicitly and use only one relation.")),
    }
}

struct Term {
    value: Value,
    names: BTreeSet<char>,
}

impl Term {
    fn read(mut expr: Expr) -> Result<Self> {
        let mut names = BTreeSet::new();
        lower(&mut expr, &mut names)?;
        let program = Program { statements: vec![], result: expr };
        validate_static(&program, &[])?;
        let value = Evaluator::new(None, None).eval_program(&program)?.value;
        Ok(Self { value, names })
    }

    fn variable(&self, requested: Option<&str>) -> Result<char> {
        let mut names = self.names.iter();
        let (Some(&var), None) = (names.next(), names.next()) else {
            return Err(bad("Use exactly one variable."));
        };
        if requested.is_some_and(|name| name != var.to_string()) {
            return Err(bad(format!("The expression uses {var}. Name that variable.")));
        }
        Ok(var)
    }
}

fn sign(op: BinOp) -> Option<&'static str> {
    Some(match op {
        BinOp::Eq => "=",
        BinOp::Lt => "<",
        BinOp::Le => "<=",
        BinOp::Gt => ">",
        BinOp::Ge => ">=",
        _ => return None,
    })
}

// Keep the comparison separate. Evaluating "x == 2" as a DSL boolean
// would test a polynomial identity instead of solving for x.
fn residual(expr: Expr) -> Result<(Term, Option<BinOp>)> {
    match expr {
        Expr::Binary { op, left, right } if sign(op).is_some() => {
            let diff = Expr::Binary { op: BinOp::Sub, left, right };
            Ok((Term::read(diff)?, Some(op)))
        }
        expr => Ok((Term::read(expr)?, None)),
    }
}

fn polynomial(term: &Term, requested: Option<&str>) -> Result<Poly> {
    let var = term.variable(requested)?;
    let p = Sparse::from_value(&term.value)?.univariate(var)?;
    if p.degree().unwrap_or(0) > 16 || p.coeffs.iter().any(|q| q.bits() > 128) {
        return Err(bad("This equation exceeds the exact root isolation limits."));
    }
    Ok(p)
}

fn solve(term: &Term, op: BinOp, requested: Option<&str>) -> Result<Value> {
    let p = polynomial(term, requested)?;
    match op {
        BinOp::Eq if !p.is_zero() => Ok(Value::Set(solve_poly(&p, false)?)),
        op => Ok(Value::Region(Region::solve(&p, sign(op).unwrap())?)),
    }
}

// The existing two-line intersection checker verifies both the determinant
// and the unique solution. It returns coordinates in sorted letter order.
fn system(rows: Vec<Expr>, order: Option<&[Expr]>) -> Result<Value> {
    let invalid = || bad("Give two linear equations and two distinct matching variables.");
    let (x, y) = match order {
        None => ('x', 'y'),
        Some([Expr::Ident(a), Expr::Ident(b)]) => (letter(a)?, letter(b)?),
        _ => return Err(invalid()),
    };
    if rows.len() != 2 || x == y {
        return Err(invalid());
    }
    let mut lines = Vec::new();
    let mut names = BTreeSet::new();
    let mut explicit = 0;
    for row in rows {
        let (term, op) = residual(row)?;
        match op {
            Some(BinOp::Eq) => explicit += 1,
            None => {}
            _ => return Err(invalid()),
        }
        names.extend(term.names);
        let p = Sparse::from_value(&term.value)?;
        if p.degree() != 1 || ["", &x.to_string(), &y.to_string()].iter().any(|k| p.coefficient(k).bits() > 256) {
            return Err(invalid());
        }
        lines.push(Comparison::new(p, "=", Sparse::default())?);
    }
    if explicit == 1 || names != BTreeSet::from([x, y]) {
        return Err(invalid());
    }
    let a = lines
        .iter()
        .map(|line| {
            let p = line.left.add(&line.right.neg())?;
            Ok(vec![p.coefficient(&x.to_string()), p.coefficient(&y.to_string())])
        })
        .collect::<Result<Vec<_>>>()?;
    let b = lines
        .iter()
        .map(|line| {
            let p = line.left.add(&line.right.neg())?;
            Ok(-p.coefficient(""))
        })
        .collect::<Result<Vec<_>>>()?;
    match math_engine_core::Matrix::new(a)?.solve_linear_system(&b)? {
        math_engine_core::LinearSolution::Unique(sol) => {
            Ok(Value::Point(math_engine_core::Point::new(sol[0].clone(), sol[1].clone())))
        }
        math_engine_core::LinearSolution::Inconsistent => Ok(Value::Set(vec![])),
        math_engine_core::LinearSolution::Parametric {
            particular,
            directions,
            ..
        } => Ok(math_engine_core::Matrix::parametric_value(
            &particular,
            &directions,
            &[],
        )?),
    }
}

fn operation(name: &str, mut args: Vec<Expr>) -> Result<Value> {
    let invalid = || bad(format!("Check the arguments to {name}."));
    if name == "solve" && matches!(args.as_slice(), [Expr::Binary { op: BinOp::And, .. }]) {
        if let Expr::Binary { left, right, .. } = args.remove(0) {
            args = vec![*left, *right];
            if !args.iter().all(|e| matches!(e, Expr::Binary { op: BinOp::Eq, .. })) {
                return Err(invalid());
            }
        }
    }
    if name == "solve" && args.len() == 2 && args.iter().all(|e| matches!(e, Expr::Binary { op: BinOp::Eq, .. })) {
        return system(args, None);
    }
    if args.is_empty() || args.len() > 2 {
        return Err(invalid());
    }
    let expr = args.remove(0);
    if name == "solve" {
        if let Expr::List(rows) = expr {
            return system(rows, match args.first() {
                None => None,
                Some(Expr::List(vars)) => Some(vars),
                _ => return Err(invalid()),
            });
        }
    }
    let var = match args.first() {
        Some(Expr::Ident(v)) => Some(v.as_str()),
        None => None,
        _ => return Err(invalid()),
    };
    match name {
        "solve" => {
            let (term, op) = residual(expr)?;
            solve(&term, op.unwrap_or(BinOp::Eq), var)
        }
        "derivative" => {
            let term = Term::read(expr)?;
            let x = term.variable(var)?;
            crate::analysis::slope(&term.value, x)
        }
        "expand" if var.is_none() => Ok(Term::read(expr)?.value),
        _ => Err(invalid()),
    }
}

/// Evaluate one complete expression or solve one real relation, returning the
/// value together with a canonical interpreted string for the interactive front end.
pub(crate) fn evaluate_with_interpreted(src: &str) -> Result<(Value, String)> {
    let value = evaluate(src)?;
    let trimmed = src.trim();
    let interpreted = if let Some(inner) = trimmed
        .strip_prefix("expand(")
        .and_then(|s| s.strip_suffix(')'))
    {
        format!("P(\"{}\")", inner.trim().replace('\\', "\\\\").replace('"', "\\\""))
    } else {
        trimmed.to_string()
    };
    Ok((value, interpreted))
}

/// Evaluate one complete expression or solve one real relation. A numeric
/// comparison is a truth value. An equation with a variable asks for its roots.
pub fn evaluate(src: &str) -> Result<Value> {
    let expr = parse_math(src)?;
    // A leading d/dx(...) must occupy the entire line. Never turn an
    // arbitrary quotient of functions into a derivative.
    if src.trim_start().starts_with("d/d") {
        if let Expr::Binary { op: BinOp::Div, left, right } = expr {
            if let (Expr::Ident(d), Expr::Call { name, mut args }) = (*left, *right) {
                if d == "d" && name.starts_with('d') && name.len() == 2 && args.len() == 1 {
                    args.push(Expr::Ident(name[1..].into()));
                    return operation("derivative", args);
                }
            }
        }
        return Err(bad("Use d/dx(expression) with one matching variable."));
    }
    if let Expr::Call { name, args } = expr {
        if name != "sqrt" {
            return operation(&name, args);
        }
        return Ok(Term::read(Expr::Call { name, args })?.value);
    }
    let (term, op) = residual(expr)?;
    let Some(op) = op else { return Ok(term.value) };
    if term.names.is_empty() {
        return eval_binary(op, term.value, Value::Rational(Rational::zero()));
    }
    solve(&term, op, None)
}
