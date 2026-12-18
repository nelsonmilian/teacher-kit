use std::collections::{HashMap, HashSet};

use crate::ast::{BinOp, Expr, Pattern, Program, Stmt};
use crate::DslError;

/// Built-in mathematical constants recognized by static scope validation.
pub const BUILTIN_CONSTS: &[&str] = &["PI", "I", "E"];

/// What a helper takes, said where a check gives it too few or too many things.
fn usage(name: &str) -> Option<&'static str> {
    Some(match name {
        "apportion" => {
            "apportion takes the populations, the seats and the method: apportion([3200, 1800, 5000], 10, \
             \"hamilton\"). The methods are hamilton, jefferson, adams, webster and huntington-hill"
        }
        "power" => {
            "power takes the weights, the quota and the index: power([4, 3, 2], 6, \"banzhaf\") or \
             power([4, 3, 2], 6, \"shapley\")"
        }
        "integral" => {
            "integral takes the function and both ends, as integral(f, 0, 2); f.integral() is its antiderivative"
        }
        "zero" | "zeros" => "it takes the function and where to look, the lower end first: zero(f, 0, 2)",
        "maximum" | "minimum" => "it takes the function and where to look, the lower end first: maximum(f, 0, 5)",
        "sigma" => "sigma takes what is added, its counting letter and the two ends: sigma(P(\"k\") ^ 2, \"k\", 1, 4)",
        "limit" => {
            "limit takes the expression and where its letter goes, and a side if one is meant: limit(f, 2) or \
             limit(f, 2, \"+\"); with more than one letter, name the one that moves: limit(f, \"h\", 0)"
        }
        "choose" | "arrange" => "it takes how many there are and how many are picked: choose(5, 2)",
        "holes" => {
            "holes takes the top and the bottom as they are written, before anything cancels: \
             holes(P(1, 0, -1), P(1, -1))"
        }
        _ => return None,
    })
}

/// Known built-in DSL functions and their `(min_args, max_args)` arity bounds.
pub fn builtin_arity(name: &str) -> Option<(usize, Option<usize>)> {
    Some(match name {
        "Point" | "Vector" => (1, Some(4)),
        "Complex" => (1, Some(2)),
        "F" => (1, Some(2)),
        "keep" => (2, Some(3)),
        "known" => (1, Some(2)),
        "isolate" | "power_roots" | "extra" | "fits" => (1, Some(1)),
        "qty" | "unit" => (2, Some(2)),
        "ln" | "exp" | "abs" | "floor" | "ceil" | "sqrt" | "sum" | "prod" | "len" | "poly_deriv" | "poly_anti"
        | "re" | "im" | "conj" | "deg" | "in_degrees" | "sin" | "cos" | "tan" | "sec" | "csc"
        | "cot" | "asin" | "acos" | "atan" | "solve_complex" | "Matrix" | "det"
        | "transpose" | "inv" | "polygon_area" | "polygon_perimeter" | "polygon_angle_sum"
        | "count_groups" | "factorial" | "primes" | "is_prime" | "mean"
        | "median" | "mode" | "quartiles" | "variance" | "sample_variance" | "money" => (1, Some(1)),
        "min" | "max" => (1, None),
        "round" => (1, Some(2)),
        "range" => (1, Some(3)),
        "root" => (1, Some(2)),
        "gcd" | "lcm" => (2, None),
        "log" | "poly_eval" | "poly_gcd" | "dist" | "midpoint" | "slope" | "line_through" | "dot" | "cross"
        | "solve_linear" | "contains" | "intersect" | "choose" | "arrange" | "mod" | "linreg"
        | "rect_area" | "triangle_area" | "line_relation" | "cond_prob" | "unit_rate"
        | "relative_freq" | "prism_volume" | "pyramid_volume" | "angle_pair" | "similar_sss"
        | "hypotenuse" | "arc_sector" | "equal_share" => {
            (2, Some(2))
        }
        "poly_int" | "solve_ineq" | "binomial_pmf" | "binomial_cdf" | "trapezoid_area"
        | "proportion" | "triangle_class" | "box_surface_area" | "point_on_circle"
        | "arith_seq" | "geom_seq" | "affine_model" | "is_independent" => (3, Some(3)),
        "section_point" | "histogram" | "avg_rate" | "sample_inference" => (4, Some(4)),
        "Interval" => (2, Some(4)),
        "P" => (1, None),
        "set" => (0, None),
        _ => return crate::lists::arity(name).or_else(|| crate::classroom::arity(name)),
    })
}

/// Math is JavaScript's, and the first thing a check moved from it leaves behind.
const MATH: &str = "Math is JavaScript's, and a check here is in the kit's math language: a power is a ^ b, and sqrt, \
                    root, abs, floor, ceil, round, min, max, sin, ln and PI are written with no Math in front. Numbers \
                    are exact, so nothing has to be kept from becoming a decimal";

/// Static validation: checks that every variable and function exists with valid arity before execution.
pub fn validate_static(program: &Program, roots: &[&str]) -> Result<(), DslError> {
    let mut scope: HashSet<String> = roots
        .iter()
        .chain(BUILTIN_CONSTS.iter())
        .map(|s| (*s).to_string())
        .collect();
    for stmt in &program.statements {
        match stmt {
            Stmt::Let { pattern, value } => {
                check_expr(value, &scope)?;
                let names: Vec<&String> = match pattern {
                    Pattern::Ident(name) => vec![name],
                    Pattern::Tuple(names) => names.iter().collect(),
                };
                for name in names {
                    check_binding(name, &scope)?;
                    scope.insert(name.clone());
                }
            }
            Stmt::Expr(e) => check_expr(e, &scope)?,
        }
    }
    check_expr(&program.result, &scope)
}

/// A let line gives a new name to a new value. It cannot give one to PI, E, I, figure, given, kept or a function, nor
/// give a name a second value: `let figure = 62` would read as if the answer came from the figure.
fn check_binding(name: &str, scope: &HashSet<String>) -> Result<(), DslError> {
    if BUILTIN_CONSTS.contains(&name) || matches!(name, "figure" | "given" | "kept" | "answer" | "language") || builtin_arity(name).is_some() {
        return Err(DslError::Static(format!(
            "let {name} = ...: {name} already means something in a check. Give the value a name of its own"
        )));
    }
    if scope.contains(name) {
        return Err(DslError::Static(format!(
            "let {name} = ... gives {name} a second value. Give each value its own name"
        )));
    }
    Ok(())
}

fn check_expr(expr: &Expr, scope: &HashSet<String>) -> Result<(), DslError> {
    match expr {
        Expr::Number(_) | Expr::Str(_) | Expr::Bool(_) => Ok(()),
        Expr::Ident(name) => {
            if scope.contains(name) {
                Ok(())
            } else if name == "Math" {
                Err(DslError::Static(MATH.into()))
            } else if name == "language" {
                Err(DslError::Static(
                    "language names the language an answer is read in, and a check has it where the problem gives its \
                     answer in each language, answer = { en = \"yes\", es = \"sí\" }: there it is checked in each"
                        .into(),
                ))
            } else {
                Err(DslError::Static(format!("unknown identifier '{name}'")))
            }
        }
        Expr::List(items) | Expr::Tuple(items) => {
            for item in items {
                check_expr(item, scope)?;
            }
            Ok(())
        }
        Expr::Field { target, .. } => check_expr(target, scope),
        Expr::Index { target, index } => {
            check_expr(target, scope)?;
            check_expr(index, scope)
        }
        Expr::Unary { expr, .. } => check_expr(expr, scope),
        Expr::Binary { left, right, .. } => {
            check_expr(left, scope)?;
            check_expr(right, scope)
        }
        Expr::Call { name, args } => {
            // Math.pow(2, 3) reads as .pow called on Math with one thing too many: say what Math is first.
            if name.starts_with('.') && matches!(args.first(), Some(Expr::Ident(first)) if first == "Math" && !scope.contains(first)) {
                return Err(DslError::Static(MATH.into()));
            }
            let (min, max) = builtin_arity(name)
                .ok_or_else(|| DslError::Static(format!("unknown function '{name}'")))?;
            if args.len() < min || max.is_some_and(|m| args.len() > m) {
                return Err(DslError::Static(format!(
                    "function '{name}' called with {} argument(s){}",
                    args.len(),
                    usage(name).map(|how| format!(": {how}")).unwrap_or_default()
                )));
            }
            // map(list, "x", body) and filter(list, "x", test): the body knows x, the item, and nothing outside does.
            if matches!(name.as_str(), "map" | "filter") {
                let Expr::Str(var) = &args[1] else {
                    return Err(DslError::Static(format!(
                        "{name} names each item in quotes: {name}(list, \"x\", ...), and then x is the item"
                    )));
                };
                let usable = var.chars().next().is_some_and(|c| c.is_ascii_alphabetic() || c == '_')
                    && var.chars().all(|c| c.is_ascii_alphanumeric() || c == '_');
                if !usable {
                    return Err(DslError::Static(format!("{name} names each item with a word, as \"shape\", not \"{var}\"")));
                }
                if BUILTIN_CONSTS.contains(&var.as_str()) || matches!(var.as_str(), "figure" | "given" | "kept" | "answer" | "language")
                    || builtin_arity(var).is_some() || scope.contains(var) {
                    return Err(DslError::Static(format!(
                        "{name}(list, \"{var}\", ...): {var} already means something in this check. Give each item a name of its own"
                    )));
                }
                check_expr(&args[0], scope)?;
                let mut inner = scope.clone();
                inner.insert(var.clone());
                return check_expr(&args[2], &inner);
            }
            for arg in args {
                check_expr(arg, scope)?;
            }
            Ok(())
        }
        Expr::If {
            cond,
            then_branch,
            else_branch,
        } => {
            check_expr(cond, scope)?;
            check_expr(then_branch, scope)?;
            check_expr(else_branch, scope)
        }
    }
}

/// AST-level anti-restatement guard (closes the first gap of the math verification audit):
/// refuses checks that merely restate the answer (even via `let a = 8; let b = 15; a / b`
/// when `answer` is `"8/15"`, or `return 52` with no real computation or figure/given read).
pub fn ensure_nontrivial(program: &Program, stated_answer: &str) -> Result<(), DslError> {
    let mut stats = Metrics::default();
    for stmt in &program.statements {
        match stmt {
            Stmt::Let { value, .. } => collect_metrics(value, &mut stats),
            Stmt::Expr(e) => collect_metrics(e, &mut stats),
        }
    }
    collect_metrics(&program.result, &mut stats);

    // Reading from `figure` or `given` counts as grounded computation.
    if stats.reads_external {
        return Ok(());
    }
    if stats.known_only {
        return Err(DslError::Restatement(
            "check only wraps a literal in known(...) without computing it".into(),
        ));
    }
    // Single bare literal or trivial single-fraction ratio matching the stated fraction directly.
    if stats.real_ops == 0 {
        return Err(DslError::Restatement(
            "check restates the answer without computing it".into(),
        ));
    }
    if stats.real_ops == 1 && stats.only_div_of_answer_parts(stated_answer) {
        return Err(DslError::Restatement(format!(
            "check trivially divides the stated fraction {stated_answer:?} without deriving it"
        )));
    }
    Ok(())
}

#[derive(Default)]
struct Metrics {
    reads_external: bool,
    real_ops: usize,
    known_only: bool,
    div_operands: Option<(String, String)>,
}

impl Metrics {
    fn only_div_of_answer_parts(&self, stated: &str) -> bool {
        let Some((a, b)) = &self.div_operands else {
            return false;
        };
        let mut parts = stated.trim().split('/');
        let (Some(n), Some(d), None) = (parts.next(), parts.next(), parts.next()) else {
            return false;
        };
        a == n.trim() && b == d.trim()
    }
}

fn collect_metrics(expr: &Expr, m: &mut Metrics) {
    match expr {
        Expr::Ident(name) if name == "figure" || name == "given" => {
            m.reads_external = true;
        }
        Expr::Field { target, .. } => collect_metrics(target, m),
        Expr::Index { target, index } => {
            collect_metrics(target, m);
            collect_metrics(index, m);
        }
        Expr::Unary { expr, .. } => collect_metrics(expr, m),
        Expr::Binary { op, left, right } => {
            m.real_ops += 1;
            if *op == BinOp::Div {
                if let (Expr::Number(a), Expr::Number(b)) = (left.as_ref(), right.as_ref()) {
                    m.div_operands = Some((a.to_string(), b.to_string()));
                }
            }
            collect_metrics(left, m);
            collect_metrics(right, m);
        }
        Expr::Call { name, args } => {
            if name == "known" && m.real_ops == 0 && !m.reads_external {
                m.known_only = true;
            } else if name != "F" && name != "keep" && name != "unit" && name != "qty" {
                m.real_ops += 1;
            }
            if name == "F" && args.len() == 2 {
                if let (Expr::Number(a), Expr::Number(b)) = (&args[0], &args[1]) {
                    m.div_operands = Some((a.to_string(), b.to_string()));
                }
            }
            for a in args {
                collect_metrics(a, m);
            }
        }
        Expr::List(items) | Expr::Tuple(items) => {
            for item in items {
                collect_metrics(item, m);
            }
        }
        Expr::If {
            cond,
            then_branch,
            else_branch,
        } => {
            m.real_ops += 1;
            collect_metrics(cond, m);
            collect_metrics(then_branch, m);
            collect_metrics(else_branch, m);
        }
        _ => {}
    }
}

/// Alpha-normalize a program so variable renaming cannot disguise a duplicate `cross_check`.
pub fn alpha_normalize(program: &Program) -> Program {
    let mut env = HashMap::new();
    let mut next_id = 0usize;
    let statements = program
        .statements
        .iter()
        .map(|s| match s {
            Stmt::Let { pattern, value } => {
                let norm_val = norm_expr(value, &env);
                let norm_pat = match pattern {
                    Pattern::Ident(n) => {
                        let fresh = format!("_v{next_id}");
                        next_id += 1;
                        env.insert(n.clone(), fresh.clone());
                        Pattern::Ident(fresh)
                    }
                    Pattern::Tuple(names) => Pattern::Tuple(
                        names
                            .iter()
                            .map(|n| {
                                let fresh = format!("_v{next_id}");
                                next_id += 1;
                                env.insert(n.clone(), fresh.clone());
                                fresh
                            })
                            .collect(),
                    ),
                };
                Stmt::Let {
                    pattern: norm_pat,
                    value: norm_val,
                }
            }
            Stmt::Expr(e) => Stmt::Expr(norm_expr(e, &env)),
        })
        .collect();
    let result = norm_expr(&program.result, &env);
    Program { statements, result }
}

fn norm_expr(expr: &Expr, env: &HashMap<String, String>) -> Expr {
    match expr {
        Expr::Ident(n) => Expr::Ident(env.get(n).cloned().unwrap_or_else(|| n.clone())),
        Expr::List(items) => Expr::List(items.iter().map(|e| norm_expr(e, env)).collect()),
        Expr::Tuple(items) => Expr::Tuple(items.iter().map(|e| norm_expr(e, env)).collect()),
        Expr::Field { target, name } => Expr::Field {
            target: Box::new(norm_expr(target, env)),
            name: name.clone(),
        },
        Expr::Index { target, index } => Expr::Index {
            target: Box::new(norm_expr(target, env)),
            index: Box::new(norm_expr(index, env)),
        },
        Expr::Unary { op, expr } => Expr::Unary {
            op: *op,
            expr: Box::new(norm_expr(expr, env)),
        },
        Expr::Binary { op, left, right } => Expr::Binary {
            op: *op,
            left: Box::new(norm_expr(left, env)),
            right: Box::new(norm_expr(right, env)),
        },
        Expr::Call { name, args } => Expr::Call {
            name: name.clone(),
            args: args.iter().map(|a| norm_expr(a, env)).collect(),
        },
        Expr::If {
            cond,
            then_branch,
            else_branch,
        } => Expr::If {
            cond: Box::new(norm_expr(cond, env)),
            then_branch: Box::new(norm_expr(then_branch, env)),
            else_branch: Box::new(norm_expr(else_branch, env)),
        },
        other => other.clone(),
    }
}

pub fn ast_equivalent(a: &Program, b: &Program) -> bool {
    alpha_normalize(a) == alpha_normalize(b)
}
