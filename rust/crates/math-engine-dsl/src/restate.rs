//! Whether a check works its answer out, read from the program itself: the page engine's `writesDown`,
//! `sameWorking` and the numbers `unstated` weighs (web/core.js), on the DSL's syntax tree instead of its tokens.

use std::collections::HashMap;

use math_engine_core::Rational;

use crate::ast::{BinOp, Expr, Pattern, Program, Stmt, UnaryOp};

/// What a piece of code does with its answer.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Working {
    /// It works the answer out.
    Worked,
    /// It only writes the answer down: a number, a text, or a list or fraction of them, however dressed.
    Written,
    /// It works something out and returns something else, which is only written down.
    Unused,
}

/// The names that only wrap what is written: F(3, 4) is 3/4 written down, as P("x + 1") is x + 1, and join(["x", "+ C"], " ")
/// is one text typed in pieces. So is each kind of answer built from its parts as they stand: Equation(P("x"), 5) is
/// x = 5, Logic("p and q") a statement, AnyOrder([7, 3]) two numbers and Fraction(9, 12) one fraction, written down.
const WRAPS: &[&str] = &[
    "F", "P", "known", "set", "Sum", "Product", "Difference", "Quotient", "Power", "Complex", "Point", "Vector", "Interval", "Matrix", "qty", "unit",
    "join", "Equation", "Inequality", "Piecewise", "Logic", "SetOf", "AnyOrder", "Ordered", "Groups", "record", "Time", "Amount", "Ratio",
    "Fraction", "Mixed",
];

/// A number as a check writes it: 0.778, -7, F(3, 4), F("1.5"). None for anything worked out.
fn written_number(e: &Expr) -> Option<Rational> {
    match e {
        Expr::Number(r) => Some(r.clone()),
        Expr::Unary { op: UnaryOp::Neg, expr } => written_number(expr).map(|r| -r),
        Expr::Call { name, args } if name == "F" => match args.as_slice() {
            [Expr::Str(text)] => Rational::parse(text.trim()).ok(),
            [one] => written_number(one),
            [top, bottom] => written_number(top)?.checked_div(&written_number(bottom)?).ok(),
            _ => None,
        },
        _ => None,
    }
}

/// rounded(0.778, 0.001) rounds nothing: the number is written rounded already, to the place it is rounded to.
fn rounds_nothing(name: &str, args: &[Expr]) -> bool {
    if !matches!(name, "rounded" | "round") {
        return false;
    }
    let Some(value) = args.first().and_then(written_number) else { return false };
    let step = match args.get(1) {
        Some(step) => written_number(step),
        None => Some(Rational::from_i64(1)),
    };
    step.filter(|s| !s.is_zero()).and_then(|s| value.checked_div(&s).ok()).is_some_and(|places| places.is_integer())
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Status {
    /// Only what was written: literals, and names given only literals.
    Fixed,
    /// Something was worked out, or read from the figure or given.
    Worked,
}

fn number_is(e: &Expr, n: i64) -> bool {
    match e {
        Expr::Number(r) => *r == Rational::from_i64(n),
        // Anything times 0 is 0 written down: given.rows * 0 + 42 is 42.
        Expr::Binary { op: BinOp::Mul, left, right } if n == 0 => number_is(left, 0) || number_is(right, 0),
        _ => false,
    }
}

fn status(e: &Expr, env: &HashMap<String, Status>) -> Status {
    use Status::*;
    match e {
        Expr::Number(_) | Expr::Str(_) | Expr::Bool(_) => Fixed,
        Expr::Ident(name) => match name.as_str() {
            "figure" | "given" => Worked,
            // The language being checked says which answer to give, and nothing of the problem.
            "PI" | "I" | "E" | "language" => Fixed,
            other => env.get(other).copied().unwrap_or(Worked),
        },
        // Reading a part of a value asks something of it: SetOf(["A", "B", "B"]).size counts what is in it, as
        // given.rows reads the problem.
        Expr::Field { .. } => Worked,
        Expr::Index { target, index } => {
            if status(target, env) == Fixed && status(index, env) == Fixed {
                Fixed
            } else {
                Worked
            }
        }
        Expr::Unary { expr, .. } => status(expr, env),
        Expr::Binary { op, left, right } => {
            // Adding 0, taking 0 away, multiplying or dividing by 1 and raising to 1 leave a value as it was.
            match op {
                BinOp::Add | BinOp::Sub if number_is(right, 0) => return status(left, env),
                BinOp::Add if number_is(left, 0) => return status(right, env),
                BinOp::Mul | BinOp::Div | BinOp::Pow if number_is(right, 1) => return status(left, env),
                BinOp::Mul if number_is(left, 1) => return status(right, env),
                // Times 0 is 0 whatever it multiplies: figure.edges[0] * 0 + 62 is 62 written down.
                BinOp::Mul if number_is(left, 0) || number_is(right, 0) => return Fixed,
                _ => {}
            }
            // Two texts end to end are one text typed in two pieces.
            if *op == BinOp::Add && matches!((&**left, &**right), (Expr::Str(_), Expr::Str(_))) {
                return Fixed;
            }
            Worked
        }
        Expr::Call { name, args } => {
            if name == "keep" {
                if args.len() >= 4 && args.len() % 2 == 0 {
                    return if args.iter().skip(1).step_by(2).any(|v| status(v, env) == Worked) {
                        Worked
                    } else {
                        Fixed
                    };
                }
                return args.get(1).map_or(Fixed, |v| status(v, env));
            }
            if rounds_nothing(name, args) {
                return Fixed;
            }
            if WRAPS.contains(&name.as_str()) && args.iter().all(|a| status(a, env) == Fixed) {
                return Fixed;
            }
            Worked
        }
        Expr::List(items) | Expr::Tuple(items) => {
            if items.iter().all(|i| status(i, env) == Fixed) {
                Fixed
            } else {
                Worked
            }
        }
        // `if true { 62 } else { ... }` is 62 written down; a condition worked out decides between answers. The
        // language being checked decides nothing of the problem: it picks between answers that may both be written down.
        Expr::If { cond, then_branch, else_branch } => match &**cond {
            Expr::Bool(true) => status(then_branch, env),
            Expr::Bool(false) => status(else_branch, env),
            _ if on_language(cond) && status(then_branch, env) == Fixed && status(else_branch, env) == Fixed => Fixed,
            _ => Worked,
        },
    }
}

/// Whether a condition asks only which language is being checked: language == "es", or several such joined.
fn on_language(e: &Expr) -> bool {
    match e {
        Expr::Binary { op: BinOp::Eq | BinOp::Ne, left, right } => matches!(
            (&**left, &**right),
            (Expr::Ident(name), Expr::Str(_)) | (Expr::Str(_), Expr::Ident(name)) if name == "language"
        ),
        Expr::Binary { op: BinOp::And | BinOp::Or, left, right } => on_language(left) && on_language(right),
        Expr::Unary { op: UnaryOp::Not, expr } => on_language(expr),
        _ => false,
    }
}

/// Whether the program works its answer out. Lines whose work leads nowhere do not count: what is returned is
/// followed back through the names it uses, and only literal values reaching it is the answer written down.
pub fn writes_down(program: &Program) -> Working {
    let mut env: HashMap<String, Status> = HashMap::new();
    let mut worked_somewhere = false;
    for stmt in &program.statements {
        match stmt {
            Stmt::Let { pattern, value } => {
                let s = status(value, &env);
                worked_somewhere |= s == Status::Worked;
                match pattern {
                    Pattern::Ident(n) => {
                        env.insert(n.clone(), s);
                    }
                    Pattern::Tuple(names) => {
                        let items = match value {
                            Expr::Tuple(items) | Expr::List(items) if items.len() == names.len() => Some(items),
                            _ => None,
                        };
                        for (i, n) in names.iter().enumerate() {
                            let one = items.map_or(s, |items| status(&items[i], &env));
                            env.insert(n.clone(), one);
                        }
                    }
                }
            }
            Stmt::Expr(e) => worked_somewhere |= status(e, &env) == Status::Worked,
        }
    }
    if status(&program.result, &env) == Status::Worked {
        Working::Worked
    } else if worked_somewhere {
        Working::Unused
    } else {
        Working::Written
    }
}

/// Every expression under `e`, `e` first.
fn each<'a>(e: &'a Expr, visit: &mut dyn FnMut(&'a Expr)) {
    visit(e);
    match e {
        Expr::Number(_) | Expr::Str(_) | Expr::Bool(_) | Expr::Ident(_) => {}
        Expr::List(items) | Expr::Tuple(items) | Expr::Call { args: items, .. } => items.iter().for_each(|i| each(i, visit)),
        Expr::Field { target, .. } => each(target, visit),
        Expr::Index { target, index } => {
            each(target, visit);
            each(index, visit);
        }
        Expr::Unary { expr, .. } => each(expr, visit),
        Expr::Binary { left, right, .. } => {
            each(left, visit);
            each(right, visit);
        }
        Expr::If { cond, then_branch, else_branch } => {
            each(cond, visit);
            each(then_branch, visit);
            each(else_branch, visit);
        }
    }
}

fn exprs(program: &Program) -> impl Iterator<Item = &Expr> {
    program
        .statements
        .iter()
        .map(|s| match s {
            Stmt::Let { value, .. } | Stmt::Expr(value) => value,
        })
        .chain(std::iter::once(&program.result))
}

/// A number as a check writes it: 0.5 for 1/2, 12 for 12.
pub fn literal_text(r: &Rational) -> String {
    if r.is_integer() {
        return r.numer().to_string();
    }
    r.format_decimal().unwrap_or_else(|_| r.format_fraction())
}

/// A number or a text a check writes, and where it stands.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Written {
    /// The number as written, or the text.
    pub token: String,
    pub is_text: bool,
    /// Inside known( ): a fact the check marks as known.
    pub known: bool,
    /// A place in a list, row[3], or a unit's name, qty(5, "ft^2"), or the name a value is kept under: not a number
    /// of the problem.
    pub not_a_number: bool,
    /// The end of a range(...), which is never reached: +1 or -1 is the last number it gives, set beside the end.
    pub range_end: Option<i64>,
    /// After a <: made < 5 counts to 4.
    pub after_lt: bool,
    /// How the check writes a number it does not write as one: len("sevenss") is 7.
    pub shown: Option<String>,
}

/// Every number and text the program writes, in order.
pub fn written(program: &Program) -> Vec<Written> {
    let mut out = Vec::new();
    // Ends of ranges and right sides of < are found first, by the node they are.
    let mut ends: Vec<(*const Expr, i64)> = Vec::new();
    let mut lt_right: Vec<*const Expr> = Vec::new();
    for root in exprs(program) {
        each(root, &mut |e| match e {
            Expr::Call { name, args } if name == "range" && !args.is_empty() => {
                let end = if args.len() > 1 { &args[1] } else { &args[0] };
                let down = matches!(args.get(2), Some(Expr::Unary { op: UnaryOp::Neg, .. }))
                    || matches!(args.get(2), Some(Expr::Number(r)) if r.is_negative());
                ends.push((end as *const Expr, if down { 1 } else { -1 }));
            }
            Expr::Binary { op: BinOp::Lt, right, .. } => lt_right.push(&**right as *const Expr),
            _ => {}
        });
    }
    for root in exprs(program) {
        let mut around = Vec::new();
        // The arguments of each call, to know which argument a literal is.
        let mut parents: Vec<(&Expr, usize)> = Vec::new();
        collect(root, &mut around, &mut parents, &mut out, &ends, &lt_right);
    }
    out
}

fn collect<'a>(
    e: &'a Expr,
    around: &mut Vec<&'a str>,
    parents: &mut Vec<(&'a Expr, usize)>,
    out: &mut Vec<Written>,
    ends: &[(*const Expr, i64)],
    lt_right: &[*const Expr],
) {
    let known = around.contains(&"known");
    let here = e as *const Expr;
    let in_index = around.last() == Some(&"[]");
    let (call, arg) = parents
        .last()
        .map(|(p, i)| match p {
            Expr::Call { name, .. } => (Some(name.as_str()), *i),
            _ => (None, *i),
        })
        .unwrap_or((None, 0));
    // The name of a field of a record is a name too: record("week 9", 7) names a part "week 9".
    let names_something = matches!((call, arg), (Some("qty" | "unit"), 1))
        || (matches!(call, Some("keep" | "record")) && arg % 2 == 0);
    match e {
        Expr::Number(r) => out.push(Written {
            token: literal_text(r),
            is_text: false,
            known,
            not_a_number: in_index,
            range_end: ends.iter().find(|(p, _)| *p == here).map(|(_, d)| *d),
            after_lt: lt_right.contains(&here),
            shown: None,
        }),
        Expr::Str(s) => out.push(Written {
            token: s.clone(),
            is_text: true,
            known,
            not_a_number: names_something || in_index,
            range_end: None,
            after_lt: false,
            shown: None,
        }),
        // The length of a text written out is a number written down in letters: len("sevenss") is 7.
        Expr::Call { name, args } if name == "len" => {
            if let [Expr::Str(text)] = args.as_slice() {
                out.push(Written {
                    token: text.chars().count().to_string(),
                    is_text: false,
                    known,
                    not_a_number: false,
                    range_end: None,
                    after_lt: false,
                    shown: Some(format!("len({text:?})")),
                });
            }
        }
        _ => {}
    }
    match e {
        Expr::Number(_) | Expr::Str(_) | Expr::Bool(_) | Expr::Ident(_) => {}
        Expr::List(items) | Expr::Tuple(items) => {
            parents.push((e, 0));
            for i in items {
                collect(i, around, parents, out, ends, lt_right);
            }
            parents.pop();
        }
        Expr::Field { target, .. } => collect(target, around, parents, out, ends, lt_right),
        Expr::Index { target, index } => {
            collect(target, around, parents, out, ends, lt_right);
            // Only a number standing alone in the brackets is a place: row[n - 3] works with a 3.
            if matches!(&**index, Expr::Number(_) | Expr::Str(_)) {
                around.push("[]");
                collect(index, around, parents, out, ends, lt_right);
                around.pop();
            } else {
                collect(index, around, parents, out, ends, lt_right);
            }
        }
        Expr::Unary { expr, .. } => collect(expr, around, parents, out, ends, lt_right),
        Expr::Binary { left, right, .. } => {
            parents.push((e, 0));
            collect(left, around, parents, out, ends, lt_right);
            collect(right, around, parents, out, ends, lt_right);
            parents.pop();
        }
        Expr::Call { name, args } => {
            around.push(name);
            for (i, a) in args.iter().enumerate() {
                parents.push((e, i));
                collect(a, around, parents, out, ends, lt_right);
                parents.pop();
            }
            around.pop();
        }
        Expr::If { cond, then_branch, else_branch } => {
            parents.push((e, 0));
            collect(cond, around, parents, out, ends, lt_right);
            collect(then_branch, around, parents, out, ends, lt_right);
            collect(else_branch, around, parents, out, ends, lt_right);
            parents.pop();
        }
    }
}

/// A second way of working that is the first one again: the same program whatever names it gives its values, or one
/// sum or one product of written numbers in another order, 4 * 3 for 3 * 4.
pub fn same_working(one: &Program, other: &Program) -> bool {
    if crate::analyze::ast_equivalent(one, other) {
        return true;
    }
    fn chain(e: &Expr, op: BinOp, out: &mut Vec<String>) -> bool {
        match e {
            Expr::Binary { op: o, left, right } if *o == op => chain(left, op, out) && chain(right, op, out),
            Expr::Number(r) => {
                out.push(literal_text(r));
                true
            }
            _ => false,
        }
    }
    if !one.statements.is_empty() || !other.statements.is_empty() {
        return false;
    }
    [BinOp::Add, BinOp::Mul].into_iter().any(|op| {
        let (mut a, mut b) = (Vec::new(), Vec::new());
        if !(chain(&one.result, op, &mut a) && chain(&other.result, op, &mut b)) || a.len() < 2 {
            return false;
        }
        a.sort();
        b.sort();
        a == b
    })
}

/// The numbers written inside known( ) anywhere in the program.
pub fn marked_known(program: &Program) -> Vec<String> {
    written(program)
        .into_iter()
        .filter(|w| w.known && !w.is_text)
        .map(|w| w.token)
        .collect()
}
