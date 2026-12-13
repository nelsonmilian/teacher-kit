use std::collections::HashMap;

use kit_math::approx;
use kit_math::{
    arrange, binomial_cdf, binomial_pmf, choose, exact_acos_rad, exact_asin_rad, exact_atan_rad,
    exact_cos_deg, exact_cot_deg, exact_csc_deg, exact_sec_deg, exact_sin_deg, exact_tan_deg,
    factorial, is_prime, linear_regression, mean, median, modes, polygon_area, prime_factors,
    quartiles, solve_linear_inequality, solve_poly, variance, Complex, Interval, MathError, Matrix,
    PiExpr, Point, Poly, RadicalSum, Rational, ShowAs, Unit, Value, Vector2,
};
use serde::{Deserialize, Serialize};
use serde_json::Value as JsonValue;

use crate::ast::{BinOp, Expr, Pattern, Program, Stmt, UnaryOp};
use crate::DslError;

const MAX_STEPS: usize = 50_000;

/// The work a check may do, counted as the square of each result's size in 64-bit words summed over its steps: the
/// cost of reducing a fraction that size. A check of school numbers uses a few thousand; this many takes about a
/// second, and past it the check stops rather than leave a teacher waiting.
const MAX_WORK: u64 = 2_000_000_000;

/// What a check kept, by name, in the order it kept them.
pub type Kept = indexmap::IndexMap<String, KeptEntry>;

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct KeptEntry {
    pub value: Value,
    pub formatted: String,
    pub tex: String,
    pub math: bool,
    pub number: bool,
    pub expression: bool,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct EvalOutcome {
    pub value: Value,
    pub kept: Kept,
    pub steps_used: usize,
}

#[derive(Clone, Debug)]
enum EnvVal {
    Val(Value),
    Json(JsonValue),
}

/// The answer a check that tests answers is handed, where answers vary: its value, and the text it was read from with
/// how the key shows it, for fits(...).
#[derive(Clone, Debug)]
pub struct Candidate {
    pub value: Value,
    pub text: String,
    pub show_as: Option<ShowAs>,
}

pub struct Evaluator {
    env: HashMap<String, EnvVal>,
    candidate: Option<Candidate>,
    kept: Kept,
    steps: usize,
    work: u64,
}

impl Evaluator {
    pub fn new(figure: Option<&JsonValue>, given: Option<&JsonValue>) -> Self {
        let mut env = HashMap::new();
        env.insert("PI".to_string(), EnvVal::Val(Value::Pi(PiExpr::pi())));
        env.insert(
            "I".to_string(),
            EnvVal::Val(Value::Complex(Complex::imag_unit())),
        );
        if let Some(f) = figure {
            env.insert("figure".to_string(), EnvVal::Json(f.clone()));
        }
        if let Some(g) = given {
            env.insert("given".to_string(), EnvVal::Json(g.clone()));
        }
        Self {
            work: 0,
            candidate: None,
            env,
            kept: Kept::new(),
            steps: 0,
        }
    }

    /// Hand the check an answer to test, as `answer`, and fits(value) to say whether a value it works out is it.
    pub fn with_candidate(mut self, candidate: Candidate) -> Self {
        self.env.insert("answer".to_string(), EnvVal::Val(candidate.value.clone()));
        self.candidate = Some(candidate);
        self
    }

    pub fn eval_program(mut self, program: &Program) -> Result<EvalOutcome, DslError> {
        for stmt in &program.statements {
            match stmt {
                Stmt::Let { pattern, value } => {
                    let v = self.eval_expr(value)?;
                    match pattern {
                        Pattern::Ident(name) => {
                            self.env.insert(name.clone(), v);
                        }
                        Pattern::Tuple(names) => {
                            let elems = self.to_list_items(v)?;
                            if elems.len() != names.len() {
                                return Err(DslError::Runtime(format!(
                                    "tuple binding expected {} values, got {}",
                                    names.len(),
                                    elems.len()
                                )));
                            }
                            for (name, elem) in names.iter().zip(elems) {
                                self.env.insert(name.clone(), elem);
                            }
                        }
                    }
                }
                Stmt::Expr(e) => {
                    let _ = self.eval_expr(e)?;
                }
            }
        }
        let raw = self.eval_expr(&program.result)?;
        let value = self.into_value(raw)?;
        Ok(EvalOutcome {
            value,
            kept: self.kept,
            steps_used: self.steps,
        })
    }

    /// A value past `kit_math::MAX_BITS` stops the check, and so does the work of every step together passing
    /// `MAX_WORK`.
    fn guard(&mut self, v: Value) -> Result<Value, DslError> {
        let bits = v.size_bits();
        if bits > kit_math::MAX_BITS {
            return Err(DslError::Runtime(format!(
                "a value in this check grew past {} digits, which no school problem needs",
                kit_math::MAX_DIGITS
            )));
        }
        let words = bits / 64 + 1;
        self.work = self.work.saturating_add(words * words);
        if self.work > MAX_WORK {
            return Err(DslError::Runtime(
                "this check works with numbers so long, so many times, that it would take minutes. No school \
                 problem needs that: work it out with smaller numbers"
                    .into(),
            ));
        }
        Ok(v)
    }

    fn tick(&mut self) -> Result<(), DslError> {
        self.steps += 1;
        if self.steps > MAX_STEPS {
            return Err(DslError::StepLimitExceeded(MAX_STEPS));
        }
        Ok(())
    }

    fn to_list_items(&self, v: EnvVal) -> Result<Vec<EnvVal>, DslError> {
        match v {
            EnvVal::Val(Value::Tuple(items) | Value::List(items)) => {
                Ok(items.into_iter().map(EnvVal::Val).collect())
            }
            EnvVal::Json(JsonValue::Array(arr)) => {
                Ok(arr.into_iter().map(EnvVal::Json).collect())
            }
            other => Err(DslError::Runtime(format!(
                "cannot destructure non-list value: {other:?}"
            ))),
        }
    }

    fn into_value(&self, v: EnvVal) -> Result<Value, DslError> {
        match v {
            EnvVal::Val(val) => Ok(val),
            EnvVal::Json(j) => json_to_value(&j),
        }
    }

    fn eval_expr(&mut self, expr: &Expr) -> Result<EnvVal, DslError> {
        self.tick()?;
        match expr {
            Expr::Number(r) => Ok(EnvVal::Val(Value::Rational(r.clone()))),
            Expr::Str(s) => Ok(EnvVal::Val(Value::Text(s.clone()))),
            Expr::Bool(b) => Ok(EnvVal::Val(Value::Bool(*b))),
            Expr::Ident(name) => self
                .env
                .get(name)
                .cloned()
                .ok_or_else(|| DslError::Runtime(format!("unbound variable '{name}'"))),
            Expr::List(items) => {
                let mut vals = Vec::with_capacity(items.len());
                for item in items {
                    let ev = self.eval_expr(item)?;
                    vals.push(self.into_value(ev)?);
                }
                Ok(EnvVal::Val(Value::List(vals)))
            }
            Expr::Tuple(items) => {
                let mut vals = Vec::with_capacity(items.len());
                for item in items {
                    let ev = self.eval_expr(item)?;
                    vals.push(self.into_value(ev)?);
                }
                Ok(EnvVal::Val(Value::Tuple(vals)))
            }
            Expr::Field { target, name } => {
                let obj = self.eval_expr(target)?;
                match obj {
                    EnvVal::Json(JsonValue::Object(map)) => map
                        .get(name)
                        .cloned()
                        .map(EnvVal::Json)
                        .ok_or_else(|| DslError::Runtime(format!("missing field '.{name}'"))),
                    EnvVal::Val(Value::Point(pt)) => match name.as_str() {
                        "x" => Ok(EnvVal::Val(Value::Rational(pt.x))),
                        "y" => Ok(EnvVal::Val(Value::Rational(pt.y))),
                        _ => Err(DslError::Runtime(format!("Point has no field '.{name}'"))),
                    },
                    EnvVal::Val(Value::Vector(v)) => match name.as_str() {
                        "dx" | "x" => Ok(EnvVal::Val(Value::Rational(v.dx))),
                        "dy" | "y" => Ok(EnvVal::Val(Value::Rational(v.dy))),
                        _ => Err(DslError::Runtime(format!("Vector has no field '.{name}'"))),
                    },
                    EnvVal::Val(Value::Complex(c)) => match name.as_str() {
                        "re" => Ok(EnvVal::Val(Value::Rational(c.re))),
                        "im" => Ok(EnvVal::Val(Value::Rational(c.im))),
                        _ => Err(DslError::Runtime(format!("Complex has no field '.{name}'"))),
                    },
                    _ => Err(DslError::Runtime(format!(
                        "cannot read field '.{name}' on this value"
                    ))),
                }
            }
            Expr::Index { target, index } => {
                let seq = self.eval_expr(target)?;
                let idx_ev = self.eval_expr(index)?;
                let idx_val = self.into_value(idx_ev)?;
                let idx = expect_nonneg_usize(&idx_val)?;
                match seq {
                    EnvVal::Json(JsonValue::Array(arr)) => arr
                        .get(idx)
                        .cloned()
                        .map(EnvVal::Json)
                        .ok_or_else(|| DslError::Runtime(format!("index {idx} out of bounds"))),
                    EnvVal::Val(Value::List(items) | Value::Tuple(items)) => items
                        .get(idx)
                        .cloned()
                        .map(EnvVal::Val)
                        .ok_or_else(|| DslError::Runtime(format!("index {idx} out of bounds"))),
                    _ => Err(DslError::Runtime("cannot index non-sequence value".into())),
                }
            }
            Expr::Unary { op, expr } => {
                let ev = self.eval_expr(expr)?;
                let v = self.into_value(ev)?;
                Ok(EnvVal::Val(eval_unary(*op, v)?))
            }
            Expr::Binary { op, left, right } => {
                let le = self.eval_expr(left)?;
                let lv = self.into_value(le)?;
                // && and || look at their right side only when the left does not decide: false && (1/0 == 1) is false.
                if matches!(op, BinOp::And | BinOp::Or) {
                    let Value::Bool(a) = lv else {
                        return Err(DslError::Runtime(format!(
                            "&& and || take true or false, not {}",
                            lv.type_name()
                        )));
                    };
                    if (*op == BinOp::And && !a) || (*op == BinOp::Or && a) {
                        return Ok(EnvVal::Val(Value::Bool(a)));
                    }
                    let re = self.eval_expr(right)?;
                    return match self.into_value(re)? {
                        Value::Bool(b) => Ok(EnvVal::Val(Value::Bool(b))),
                        other => Err(DslError::Runtime(format!(
                            "&& and || take true or false, not {}",
                            other.type_name()
                        ))),
                    };
                }
                let re = self.eval_expr(right)?;
                let rv = self.into_value(re)?;
                Ok(EnvVal::Val(self.guard(eval_binary(*op, lv, rv)?)?))
            }
            Expr::If {
                cond,
                then_branch,
                else_branch,
            } => {
                let ce = self.eval_expr(cond)?;
                match self.into_value(ce)? {
                    Value::Bool(true) => self.eval_expr(then_branch),
                    Value::Bool(false) => self.eval_expr(else_branch),
                    other => Err(DslError::Runtime(format!(
                        "if condition must be bool, got {}",
                        other.type_name()
                    ))),
                }
            }
            Expr::Call { name, args } => self.eval_call(name, args),
        }
    }

    /// The arguments are worked out here, in a small frame, and the function applied in `apply`, whose frame is
    /// large: so a call nested in a call holds only the small frames while it recurses, and a check nested a hundred
    /// levels deep stays well inside the wasm module's stack.
    fn eval_call(&mut self, name: &str, args: &[Expr]) -> Result<EnvVal, DslError> {
        let mut vals = Vec::with_capacity(args.len());
        for arg in args {
            let ev = self.eval_expr(arg)?;
            vals.push(self.into_value(ev)?);
        }
        self.apply(name, vals)
    }

    #[inline(never)]
    fn apply(&mut self, name: &str, vals: Vec<Value>) -> Result<EnvVal, DslError> {
        let result = match name {
            "F" => match vals.as_slice() {
                [Value::Rational(r)] => Value::Rational(r.clone()),
                [Value::Text(s)] => Value::Rational(Rational::parse(s)?),
                [Value::Rational(n), Value::Rational(d)] => Value::Rational(n.checked_div(d)?),
                _ => {
                    return Err(DslError::Runtime(
                        "F(...) expects a number, fraction string, or (num, den)".into(),
                    ))
                }
            },
            "known" | "extra" => vals[0].clone(),
            "fits" => {
                let Some(candidate) = &self.candidate else {
                    return Err(DslError::Runtime(
                        "fits(value) says whether a value is the answer a check is handed, and only a problem whose answers vary (varies = true) hands one".into(),
                    ));
                };
                Value::Bool(vals[0].matches_answer(&candidate.text, candidate.show_as, None).unwrap_or(false))
            }
            "keep" => {
                let Value::Text(key) = &vals[0] else {
                    return Err(DslError::Runtime(
                        "keep(name, value[, format]): name must be a string".into(),
                    ));
                };
                let show_as = match vals.get(2) {
                    Some(Value::Text(f)) => Some(parse_show_as(f)?),
                    Some(_) => {
                        return Err(DslError::Runtime(
                            "keep format argument must be a string".into(),
                        ))
                    }
                    None => None,
                };
                if key.is_empty()
                    || !key.chars().all(|c| c.is_alphanumeric() || c == '_')
                    || key.starts_with(|c: char| c.is_ascii_digit())
                {
                    return Err(DslError::Runtime(format!(
                        "keep({key:?}, ...): a kept value's name is letters, digits and _, starting with a letter, \
                         so a solution can write {{kept.name}}"
                    )));
                }
                let val = vals[1].clone();
                if let Some(before) = self.kept.get(key.as_str()) {
                    if !values_equal(&before.value, &val).unwrap_or(false) {
                        return Err(DslError::Runtime(format!(
                            "keep({key:?}, ...) is given two values, {} and {}. Give each its own name.",
                            before.formatted,
                            val.format_as(show_as).unwrap_or_else(|_| val.to_string())
                        )));
                    }
                }
                let formatted = val.format_as(show_as)?;
                let tex = val.format_latex(show_as)?;
                let math = match (&val, show_as) {
                    (Value::Rational(_), Some(ShowAs::Decimal | ShowAs::Percent | ShowAs::Money | ShowAs::Integer)) => false,
                    _ => val.is_math_display(),
                };
                let number = matches!(val, Value::Rational(_));
                let expression = val.is_expression_value();
                self.kept.insert(
                    key.clone(),
                    KeptEntry {
                        value: val.clone(),
                        formatted,
                        tex,
                        math,
                        number,
                        expression,
                    },
                );
                val
            }
            "qty" | "unit" => {
                let Value::Text(u) = &vals[1] else {
                    return Err(DslError::Runtime(
                        "unit(amount, unit_name): second arg must be a unit string".into(),
                    ));
                };
                let (unit, scale) = Unit::parse_scaled(u)?;
                // unit(qty(3, "ft"), "in") is 36 in: an amount already in a unit is put into the other one, and refused
                // where the two do not measure the same thing.
                let r = match &vals[0] {
                    Value::Quantity { amount, unit: from } => {
                        amount.clone() * from.conversion_to(&unit, &format!("{name}(..., {u:?})"))?
                    }
                    other => expect_rational(other)? * scale,
                };
                if unit.is_scalar() {
                    Value::Rational(r)
                } else {
                    Value::Quantity { amount: r, unit }
                }
            }
            "abs" => match &vals[0] {
                Value::Rational(r) => Value::Rational(r.abs()),
                Value::Quantity { amount, unit } => Value::Quantity {
                    amount: amount.abs(),
                    unit: unit.clone(),
                },
                Value::Complex(c) => simplify_radical_value(c.modulus()?),
                Value::Vector(v) => simplify_radical_value(v.magnitude()?),
                v @ (Value::Radical(_) | Value::Pi(_)) => {
                    if approx::compare(v, &Value::Rational(Rational::zero()))? == std::cmp::Ordering::Less {
                        eval_unary(UnaryOp::Neg, v.clone())?
                    } else {
                        v.clone()
                    }
                }
                other => {
                    return Err(DslError::Runtime(format!(
                        "abs() cannot take {}",
                        other.type_name()
                    )))
                }
            },
            "floor" => Value::Rational(approx::floor_value(&vals[0])?),
            "ceil" => Value::Rational(approx::ceil_value(&vals[0])?),
            // round(x) to a whole number, round(x, 2) to hundredths, round(x, -2) to the nearest hundred, halves away
            // from zero; x may be a root or have π in it.
            "round" => {
                let places = match vals.get(1) {
                    Some(v) => i32::try_from(expect_i64(v)?)
                        .ok()
                        .filter(|p| (-30..=30).contains(p))
                        .ok_or_else(|| DslError::Runtime("round takes places from -30 to 30".into()))?,
                    None => 0,
                };
                match &vals[0] {
                    Value::Quantity { amount, unit } => Value::Quantity {
                        amount: approx::round_rational(amount, places)?,
                        unit: unit.clone(),
                    },
                    v => Value::Rational(approx::round_value(v, places)?),
                }
            }
            // The exact n-th root of a number that has one; sqrt gives roots that stay as roots.
            "root" => {
                let n = expect_nonneg_u64(&vals[1])?;
                let r = expect_rational(&vals[0])?;
                if n == 2 {
                    simplify_radical_value(RadicalSum::sqrt_rational(&r)?)
                } else {
                    Value::Rational(exact_root(&r, n)?)
                }
            }
            "sqrt" => match &vals[0] {
                Value::Quantity { amount, unit } => {
                    let root = amount.exact_sqrt().ok_or_else(|| {
                        DslError::Runtime(format!(
                            "the square root of {} is not exact, so it cannot keep its unit",
                            vals[0]
                        ))
                    })?;
                    Value::Quantity { amount: root, unit: unit.sqrt()? }
                }
                v => simplify_radical_value(RadicalSum::sqrt_rational(&expect_rational(v)?)?),
            },
            "gcd" => Value::Rational(expect_rational(&vals[0])?.gcd_int(&expect_rational(&vals[1])?)?),
            "lcm" => Value::Rational(expect_rational(&vals[0])?.lcm_int(&expect_rational(&vals[1])?)?),
            "mod" => Value::Rational(expect_rational(&vals[0])?.mod_int(&expect_rational(&vals[1])?)?),
            "min" | "max" => {
                let items: Vec<Value> = match vals.as_slice() {
                    [Value::List(items) | Value::Set(items) | Value::Tuple(items)] => items.clone(),
                    [_] => {
                        return Err(DslError::Runtime(format!(
                            "{name}() takes a list, or two values or more"
                        )))
                    }
                    many => many.to_vec(),
                };
                let mut best = items
                    .first()
                    .cloned()
                    .ok_or_else(|| DslError::Runtime(format!("{name}() of an empty list")))?;
                for v in &items[1..] {
                    let order = order_of(v, &best)?;
                    if (name == "min" && order == std::cmp::Ordering::Less)
                        || (name == "max" && order == std::cmp::Ordering::Greater)
                    {
                        best = v.clone();
                    }
                }
                best
            }
            "sum" => {
                let (Value::List(items) | Value::Set(items) | Value::Tuple(items)) = &vals[0] else {
                    return Err(DslError::Runtime("sum() expects a list".into()));
                };
                if items.is_empty() {
                    Value::Rational(Rational::zero())
                } else {
                    let mut acc = items[0].clone();
                    for item in &items[1..] {
                        acc = self.guard(eval_binary(BinOp::Add, acc, item.clone())?)?;
                    }
                    acc
                }
            }
            "prod" => {
                let (Value::List(items) | Value::Set(items) | Value::Tuple(items)) = &vals[0] else {
                    return Err(DslError::Runtime("prod() expects a list".into()));
                };
                if items.is_empty() {
                    Value::Rational(Rational::one())
                } else {
                    let mut acc = items[0].clone();
                    for item in &items[1..] {
                        acc = self.guard(eval_binary(BinOp::Mul, acc, item.clone())?)?;
                    }
                    acc
                }
            }
            "len" => match &vals[0] {
                Value::List(items) | Value::Set(items) | Value::Tuple(items) => {
                    Value::Rational(Rational::from_i64(items.len() as i64))
                }
                Value::Text(s) => Value::Rational(Rational::from_i64(s.chars().count() as i64)),
                other => {
                    return Err(DslError::Runtime(format!(
                        "len() cannot take {}",
                        other.type_name()
                    )))
                }
            },
            // As the page engine has it: range(5) is 0 to 4, range(1, 7) is 1 to 6, range(10, 0, -2) is 10, 8, 6, 4, 2.
            // The end is never reached.
            "range" => {
                let (a, b) = match vals.len() {
                    1 => (0, expect_i64(&vals[0])?),
                    _ => (expect_i64(&vals[0])?, expect_i64(&vals[1])?),
                };
                let step = match vals.get(2) {
                    Some(v) => expect_i64(v)?,
                    None => 1,
                };
                if step == 0 {
                    return Err(DslError::Runtime("range: a step of 0 never ends".into()));
                }
                let span = (i128::from(b) - i128::from(a)) / i128::from(step);
                if span > 10_000 {
                    return Err(DslError::Runtime("range exceeds 10,000 items".into()));
                }
                let mut items = Vec::new();
                let mut i = i128::from(a);
                while (step > 0 && i < i128::from(b)) || (step < 0 && i > i128::from(b)) {
                    items.push(Value::Rational(Rational::new(i.into(), 1.into())?));
                    i += i128::from(step);
                }
                Value::List(items)
            }
            // A set holds each value once, however often it is written: set(1, 1, 2) is {1, 2}.
            "set" => {
                let mut items: Vec<Value> = Vec::new();
                for v in vals {
                    let mut seen = false;
                    for have in &items {
                        if values_equal(have, &v)? {
                            seen = true;
                            break;
                        }
                    }
                    if !seen {
                        items.push(v);
                    }
                }
                Value::Set(items)
            }
            // ---------- Complex numbers ----------
            "Complex" => Value::Complex(Complex::new(
                expect_rational(&vals[0])?,
                expect_rational(&vals[1])?,
            )),
            "re" => match &vals[0] {
                Value::Complex(c) => Value::Rational(c.re.clone()),
                Value::Rational(r) => Value::Rational(r.clone()),
                other => {
                    return Err(DslError::Runtime(format!(
                        "re() expects complex or rational, got {}",
                        other.type_name()
                    )))
                }
            },
            "im" => match &vals[0] {
                Value::Complex(c) => Value::Rational(c.im.clone()),
                Value::Rational(_) => Value::Rational(Rational::zero()),
                other => {
                    return Err(DslError::Runtime(format!(
                        "im() expects complex or rational, got {}",
                        other.type_name()
                    )))
                }
            },
            "conj" => match &vals[0] {
                Value::Complex(c) => simplify_complex_value(c.conj()),
                Value::Rational(r) => Value::Rational(r.clone()),
                other => {
                    return Err(DslError::Runtime(format!(
                        "conj() expects complex or rational, got {}",
                        other.type_name()
                    )))
                }
            },
            // ---------- Exact Pi & Special-Angle Trigonometry ----------
            "deg" => simplify_pi_value(PiExpr::from_degrees(&expect_rational(&vals[0])?)?),
            "in_degrees" => match &vals[0] {
                Value::Pi(p) => Value::Rational(p.to_degrees()?),
                Value::Rational(r) if r.is_zero() => Value::Rational(Rational::zero()),
                other => {
                    return Err(DslError::Runtime(format!(
                        "in_degrees() expects a π-multiple angle in radians, got {}",
                        other.type_name()
                    )))
                }
            },
            "sin" => simplify_radical_value(exact_sin_deg(&angle_as_degrees(&vals[0])?)?),
            "cos" => simplify_radical_value(exact_cos_deg(&angle_as_degrees(&vals[0])?)?),
            "tan" => simplify_radical_value(exact_tan_deg(&angle_as_degrees(&vals[0])?)?),
            "sec" => simplify_radical_value(exact_sec_deg(&angle_as_degrees(&vals[0])?)?),
            "csc" => simplify_radical_value(exact_csc_deg(&angle_as_degrees(&vals[0])?)?),
            "cot" => simplify_radical_value(exact_cot_deg(&angle_as_degrees(&vals[0])?)?),
            "asin" => simplify_pi_value(exact_asin_rad(&as_radical(&vals[0])?)?),
            "acos" => simplify_pi_value(exact_acos_rad(&as_radical(&vals[0])?)?),
            "atan" => simplify_pi_value(exact_atan_rad(&as_radical(&vals[0])?)?),
            // ---------- Polynomials & Solvers & Intervals ----------
            "P" => {
                // P(given.e): the expression a given holds, read as the problem prints it.
                if let [Value::Text(text)] = vals.as_slice() {
                    let letters: std::collections::BTreeSet<char> = text.chars().filter(|c| c.is_ascii_alphabetic()).collect();
                    let var = match letters.len() {
                        0 => 'x',
                        1 => *letters.iter().next().unwrap(),
                        _ => {
                            return Err(DslError::Runtime(format!(
                                "P reads an expression in one letter, and {text:?} has {}",
                                letters.iter().collect::<String>()
                            )))
                        }
                    };
                    Value::Poly(kit_math::proof::parse_linear_poly(text, var)?)
                } else {
                    // P(1, 5, 6) is x^2 + 5x + 6: the coefficients from the highest power down, as the page engine reads them.
                    let coeffs: Result<Vec<Rational>, _> = vals.iter().rev().map(expect_rational).collect();
                    Value::Poly(Poly::new('x', coeffs?))
                }
            }
            "poly_deriv" => match &vals[0] {
                Value::Poly(p) => Value::Poly(p.derivative()),
                other => {
                    return Err(DslError::Runtime(format!(
                        "poly_deriv expects polynomial, got {}",
                        other.type_name()
                    )))
                }
            },
            "poly_anti" => match &vals[0] {
                Value::Poly(p) => Value::Poly(p.antiderivative()?),
                other => {
                    return Err(DslError::Runtime(format!(
                        "poly_anti expects polynomial, got {}",
                        other.type_name()
                    )))
                }
            },
            "poly_eval" => match &vals[0] {
                Value::Poly(p) => Value::Rational(p.eval(&expect_rational(&vals[1])?)),
                other => {
                    return Err(DslError::Runtime(format!(
                        "poly_eval expects polynomial, got {}",
                        other.type_name()
                    )))
                }
            },
            "poly_gcd" => match (&vals[0], &vals[1]) {
                (Value::Poly(a), Value::Poly(b)) => Value::Poly(a.gcd(b)?),
                _ => {
                    return Err(DslError::Runtime(
                        "poly_gcd expects two polynomials".into(),
                    ))
                }
            },
            "poly_int" => match &vals[0] {
                Value::Poly(p) => Value::Rational(
                    p.definite_integral(&expect_rational(&vals[1])?, &expect_rational(&vals[2])?)?,
                ),
                other => {
                    return Err(DslError::Runtime(format!(
                        "poly_int expects polynomial, got {}",
                        other.type_name()
                    )))
                }
            },
            "solve" => match &vals[0] {
                Value::Poly(p) => Value::Set(solve_poly(p, false)?),
                other => {
                    return Err(DslError::Runtime(format!(
                        "solve() expects polynomial, got {}",
                        other.type_name()
                    )))
                }
            },
            "solve_complex" => match &vals[0] {
                Value::Poly(p) => Value::Set(solve_poly(p, true)?),
                other => {
                    return Err(DslError::Runtime(format!(
                        "solve_complex() expects polynomial, got {}",
                        other.type_name()
                    )))
                }
            },
            "solve_ineq" => {
                let a = expect_rational(&vals[0])?;
                let b = expect_rational(&vals[1])?;
                let Value::Text(op) = &vals[2] else {
                    return Err(DslError::Runtime(
                        "solve_ineq(a, b, op): op must be '<', '<=', '>', or '>='".into(),
                    ));
                };
                Value::Interval(solve_linear_inequality(&a, &b, op)?)
            }
            "Interval" => {
                let lo = parse_endpoint(&vals[0], true)?;
                let Value::Bool(lo_closed) = vals[1] else {
                    return Err(DslError::Runtime("Interval low_closed must be bool".into()));
                };
                let hi = parse_endpoint(&vals[2], false)?;
                let Value::Bool(hi_closed) = vals[3] else {
                    return Err(DslError::Runtime("Interval high_closed must be bool".into()));
                };
                Value::Interval(Interval::new(lo, lo_closed, hi, hi_closed)?)
            }
            "contains" => match &vals[0] {
                Value::Interval(iv) => Value::Bool(iv.contains(&expect_rational(&vals[1])?)),
                other => {
                    return Err(DslError::Runtime(format!(
                        "contains() expects Interval, got {}",
                        other.type_name()
                    )))
                }
            },
            "intersect" => match (&vals[0], &vals[1]) {
                (Value::Interval(a), Value::Interval(b)) => match a.intersect(b) {
                    Some(iv) => Value::Interval(iv),
                    None => Value::Set(Vec::new()),
                },
                _ => {
                    return Err(DslError::Runtime(
                        "intersect() expects two Intervals".into(),
                    ))
                }
            },
            // ---------- Matrices & Linear Systems ----------
            "Matrix" => {
                let Value::List(rows) = &vals[0] else {
                    return Err(DslError::Runtime("Matrix() expects list of rows".into()));
                };
                let mut data = Vec::with_capacity(rows.len());
                for r in rows {
                    let Value::List(cols) = r else {
                        return Err(DslError::Runtime("Matrix row must be a list".into()));
                    };
                    let row: Result<Vec<Rational>, _> = cols.iter().map(expect_rational).collect();
                    data.push(row?);
                }
                Value::Matrix(Matrix::new(data)?)
            }
            "det" => match &vals[0] {
                Value::Matrix(m) => Value::Rational(m.det()?),
                other => {
                    return Err(DslError::Runtime(format!(
                        "det() expects Matrix, got {}",
                        other.type_name()
                    )))
                }
            },
            "transpose" => match &vals[0] {
                Value::Matrix(m) => Value::Matrix(m.transpose()),
                other => {
                    return Err(DslError::Runtime(format!(
                        "transpose() expects Matrix, got {}",
                        other.type_name()
                    )))
                }
            },
            "inv" => match &vals[0] {
                Value::Matrix(m) => Value::Matrix(m.inverse()?),
                other => {
                    return Err(DslError::Runtime(format!(
                        "inv() expects Matrix, got {}",
                        other.type_name()
                    )))
                }
            },
            "solve_linear" => match (&vals[0], &vals[1]) {
                (Value::Matrix(a), Value::List(b_vals)) => {
                    let b: Result<Vec<Rational>, _> = b_vals.iter().map(expect_rational).collect();
                    let sol = a.solve_linear(&b?)?;
                    Value::List(sol.into_iter().map(Value::Rational).collect())
                }
                _ => {
                    return Err(DslError::Runtime(
                        "solve_linear(A, b) expects Matrix and list".into(),
                    ))
                }
            },
            // ---------- Points, Vectors, & Coordinate Geometry ----------
            "Point" => Value::Point(Point::new(
                expect_rational(&vals[0])?,
                expect_rational(&vals[1])?,
            )),
            "Vector" => Value::Vector(Vector2::new(
                expect_rational(&vals[0])?,
                expect_rational(&vals[1])?,
            )),
            "dist" => match (&vals[0], &vals[1]) {
                (Value::Point(a), Value::Point(b)) => simplify_radical_value(a.dist(b)?),
                _ => return Err(DslError::Runtime("dist() expects two Points".into())),
            },
            "midpoint" => match (&vals[0], &vals[1]) {
                (Value::Point(a), Value::Point(b)) => Value::Point(a.midpoint(b)?),
                _ => return Err(DslError::Runtime("midpoint() expects two Points".into())),
            },
            "slope" => match (&vals[0], &vals[1]) {
                (Value::Point(a), Value::Point(b)) => Value::Rational(a.slope(b)?),
                _ => return Err(DslError::Runtime("slope() expects two Points".into())),
            },
            "line_through" => match (&vals[0], &vals[1]) {
                (Value::Point(a), Value::Point(b)) => Value::Poly(a.line_through(b)?),
                _ => {
                    return Err(DslError::Runtime(
                        "line_through() expects two Points".into(),
                    ))
                }
            },
            "dot" => match (&vals[0], &vals[1]) {
                (Value::Vector(a), Value::Vector(b)) => Value::Rational(a.dot(b)),
                _ => return Err(DslError::Runtime("dot() expects two Vectors".into())),
            },
            "cross" => match (&vals[0], &vals[1]) {
                (Value::Vector(a), Value::Vector(b)) => Value::Rational(a.cross(b)),
                _ => return Err(DslError::Runtime("cross() expects two Vectors".into())),
            },
            "polygon_area" => {
                let Value::List(pts) = &vals[0] else {
                    return Err(DslError::Runtime(
                        "polygon_area() expects list of Points".into(),
                    ));
                };
                let parsed: Result<Vec<Point>, _> = pts
                    .iter()
                    .map(|v| match v {
                        Value::Point(p) => Ok(p.clone()),
                        other => Err(DslError::Runtime(format!(
                            "polygon_area vertex must be Point, got {}",
                            other.type_name()
                        ))),
                    })
                    .collect();
                Value::Rational(polygon_area(&parsed?)?)
            }
            // ---------- Combinatorics, Number Theory & Statistics ----------
            "factorial" => Value::Rational(factorial(expect_nonneg_u64(&vals[0])?)?),
            "choose" => Value::Rational(choose(
                expect_nonneg_u64(&vals[0])?,
                expect_nonneg_u64(&vals[1])?,
            )?),
            "arrange" => Value::Rational(arrange(
                expect_nonneg_u64(&vals[0])?,
                expect_nonneg_u64(&vals[1])?,
            )?),
            "primes" => {
                let ps = prime_factors(expect_nonneg_u64(&vals[0])?)?;
                Value::List(
                    ps.into_iter()
                        .map(|p| Value::Rational(Rational::new(p.into(), 1.into()).expect("nonzero")))
                        .collect(),
                )
            }
            "is_prime" => Value::Bool(is_prime(expect_nonneg_u64(&vals[0])?)),
            "binomial_pmf" => Value::Rational(binomial_pmf(
                expect_nonneg_u64(&vals[0])?,
                expect_nonneg_u64(&vals[1])?,
                &expect_rational(&vals[2])?,
            )?),
            "binomial_cdf" => Value::Rational(binomial_cdf(
                expect_nonneg_u64(&vals[0])?,
                expect_nonneg_u64(&vals[1])?,
                &expect_rational(&vals[2])?,
            )?),
            "mean" => Value::Rational(mean(&expect_rational_list(&vals[0])?)?),
            "median" => Value::Rational(median(&expect_rational_list(&vals[0])?)?),
            "mode" => Value::List(
                modes(&expect_rational_list(&vals[0])?)?
                    .into_iter()
                    .map(Value::Rational)
                    .collect(),
            ),
            "quartiles" => {
                let (q1, q2, q3, iqr) = quartiles(&expect_rational_list(&vals[0])?)?;
                Value::Tuple(vec![
                    Value::Rational(q1),
                    Value::Rational(q2),
                    Value::Rational(q3),
                    Value::Rational(iqr),
                ])
            }
            "variance" => Value::Rational(variance(&expect_rational_list(&vals[0])?, false)?),
            "sample_variance" => Value::Rational(variance(&expect_rational_list(&vals[0])?, true)?),
            "linreg" => {
                let xs = expect_rational_list(&vals[0])?;
                let ys = expect_rational_list(&vals[1])?;
                let (m, b) = linear_regression(&xs, &ys)?;
                Value::Tuple(vec![Value::Rational(m), Value::Rational(b)])
            }
            other => return Err(DslError::Runtime(format!("unknown function '{other}'"))),
        };
        Ok(EnvVal::Val(self.guard(result)?))
    }
}

fn simplify_radical_value(rad: RadicalSum) -> Value {
    match rad.as_rational() {
        Some(q) => Value::Rational(q),
        None => Value::Radical(rad),
    }
}

fn simplify_complex_value(c: Complex) -> Value {
    if c.is_real() {
        Value::Rational(c.re)
    } else {
        Value::Complex(c)
    }
}

fn simplify_pi_value(p: PiExpr) -> Value {
    match p.as_rational() {
        Some(q) => Value::Rational(q),
        None => Value::Pi(p),
    }
}

fn angle_as_degrees(v: &Value) -> Result<Rational, DslError> {
    match v {
        Value::Rational(deg) => Ok(deg.clone()),
        Value::Pi(rad) => Ok(rad.to_degrees()?),
        other => Err(DslError::Runtime(format!(
            "trig angle must be degrees (rational) or exact π radians, got {}",
            other.type_name()
        ))),
    }
}

fn as_radical(v: &Value) -> Result<RadicalSum, DslError> {
    match v {
        Value::Rational(r) => Ok(RadicalSum::from_rational(r.clone())),
        Value::Radical(rad) => Ok(rad.clone()),
        other => Err(DslError::Runtime(format!(
            "expected rational or radical, got {}",
            other.type_name()
        ))),
    }
}

fn parse_endpoint(v: &Value, low: bool) -> Result<Option<Rational>, DslError> {
    match v {
        Value::Rational(r) => Ok(Some(r.clone())),
        Value::Text(s) if low && matches!(s.as_str(), "-inf" | "-∞" | "−∞") => Ok(None),
        Value::Text(s) if !low && matches!(s.as_str(), "inf" | "+inf" | "∞" | "+∞") => Ok(None),
        other => Err(DslError::Runtime(format!(
            "Interval endpoint must be number or \"-inf\"/\"inf\", got {}",
            other.type_name()
        ))),
    }
}

fn parse_show_as(s: &str) -> Result<ShowAs, DslError> {
    match s {
        "integer" => Ok(ShowAs::Integer),
        "fraction" => Ok(ShowAs::Fraction),
        "mixed" => Ok(ShowAs::Mixed),
        "decimal" => Ok(ShowAs::Decimal),
        "money" => Ok(ShowAs::Money),
        "percent" => Ok(ShowAs::Percent),
        "text" => Ok(ShowAs::Text),
        "math" => Ok(ShowAs::Math),
        "set" => Ok(ShowAs::Set),
        "scientific" => Ok(ShowAs::Scientific),
        "repeating" => Ok(ShowAs::Repeating),
        other => Err(DslError::Runtime(format!("unknown format {other:?}"))),
    }
}

fn json_to_value(j: &JsonValue) -> Result<Value, DslError> {
    match j {
        JsonValue::Bool(b) => Ok(Value::Bool(*b)),
        JsonValue::Number(n) => Ok(Value::Rational(Rational::parse_exponent_form(&n.to_string())?)),
        JsonValue::String(s) => {
            if let Ok(r) = Rational::parse(s) {
                Ok(Value::Rational(r))
            } else {
                Ok(Value::Text(s.clone()))
            }
        }
        JsonValue::Array(arr) => {
            let items: Result<Vec<Value>, _> = arr.iter().map(json_to_value).collect();
            Ok(Value::List(items?))
        }
        JsonValue::Null => Err(DslError::Runtime("unexpected null value".into())),
        JsonValue::Object(_) => Err(DslError::Runtime(
            "cannot use a raw table/object as a math value; read a field from it".into(),
        )),
    }
}

fn expect_rational(v: &Value) -> Result<Rational, DslError> {
    match v {
        Value::Rational(r) => Ok(r.clone()),
        other => Err(DslError::Runtime(format!(
            "expected exact number, got {}",
            other.type_name()
        ))),
    }
}

fn expect_rational_list(v: &Value) -> Result<Vec<Rational>, DslError> {
    let Value::List(items) = v else {
        return Err(DslError::Runtime(format!(
            "expected list of numbers, got {}",
            v.type_name()
        )));
    };
    items.iter().map(expect_rational).collect()
}

fn expect_i64(v: &Value) -> Result<i64, DslError> {
    let r = expect_rational(v)?;
    if !r.is_integer() {
        return Err(DslError::Runtime(format!("expected integer, got {r}")));
    }
    r.numer()
        .to_string()
        .parse::<i64>()
        .map_err(|_| DslError::Runtime(format!("integer {r} out of i64 range")))
}

fn expect_nonneg_u64(v: &Value) -> Result<u64, DslError> {
    let r = expect_rational(v)?;
    if !r.is_integer() || r.is_negative() {
        return Err(DslError::Runtime(format!("expected a whole number 0 or more, got {r}")));
    }
    u64::try_from(r.numer().clone())
        .map_err(|_| DslError::Runtime(format!("{r} is past the largest whole number this works with, 2^64 - 1")))
}

fn expect_nonneg_usize(v: &Value) -> Result<usize, DslError> {
    let n = expect_i64(v)?;
    usize::try_from(n).map_err(|_| DslError::Runtime(format!("expected non-negative index, got {n}")))
}

#[inline(never)]
fn eval_unary(op: UnaryOp, v: Value) -> Result<Value, DslError> {
    match (op, v) {
        (UnaryOp::Neg, Value::Rational(r)) => Ok(Value::Rational(-r)),
        (UnaryOp::Neg, Value::Quantity { amount, unit }) => Ok(Value::Quantity {
            amount: -amount,
            unit,
        }),
        (UnaryOp::Neg, Value::Radical(r)) => Ok(Value::Radical(r.neg())),
        (UnaryOp::Neg, Value::Complex(c)) => Ok(simplify_complex_value(c.neg())),
        (UnaryOp::Neg, Value::Pi(p)) => Ok(simplify_pi_value(p.neg())),
        (UnaryOp::Neg, Value::Poly(p)) => Ok(Value::Poly(p.neg())),
        (UnaryOp::Neg, Value::Matrix(m)) => Ok(Value::Matrix(m.scale(&-Rational::one()))),
        (UnaryOp::Neg, Value::Vector(v)) => Ok(Value::Vector(v.scale(&-Rational::one()))),
        (UnaryOp::Not, Value::Bool(b)) => Ok(Value::Bool(!b)),
        (op, other) => Err(DslError::Runtime(format!(
            "cannot apply {op:?} to {}",
            other.type_name()
        ))),
    }
}

#[inline(never)]
fn eval_binary(op: BinOp, left: Value, right: Value) -> Result<Value, DslError> {
    use BinOp::*;
    match op {
        And => match (left, right) {
            (Value::Bool(a), Value::Bool(b)) => Ok(Value::Bool(a && b)),
            (a, b) => Err(DslError::Runtime(format!(
                "&& expects bools, got {} and {}",
                a.type_name(),
                b.type_name()
            ))),
        },
        Or => match (left, right) {
            (Value::Bool(a), Value::Bool(b)) => Ok(Value::Bool(a || b)),
            (a, b) => Err(DslError::Runtime(format!(
                "|| expects bools, got {} and {}",
                a.type_name(),
                b.type_name()
            ))),
        },
        Eq => Ok(Value::Bool(values_equal(&left, &right)?)),
        Ne => Ok(Value::Bool(!values_equal(&left, &right)?)),
        Lt | Le | Gt | Ge => {
            let order = order_of(&left, &right)?;
            use std::cmp::Ordering::*;
            Ok(Value::Bool(match op {
                Lt => order == Less,
                Le => order != Greater,
                Gt => order == Greater,
                Ge => order != Less,
                _ => unreachable!(),
            }))
        }
        Add => match (left, right) {
            (Value::Rational(a), Value::Rational(b)) => Ok(Value::Rational(a + b)),
            (
                Value::Quantity {
                    amount: a,
                    unit: ua,
                },
                Value::Quantity {
                    amount: b,
                    unit: ub,
                },
            ) => {
                // 3 ft + 6 in is 3.5 ft: the right side is turned into the left side's unit.
                ua.check_compatible(&ub, "add")?;
                let k = ub.conversion_to(&ua, "add")?;
                Ok(Value::Quantity {
                    amount: a + b * k,
                    unit: ua,
                })
            }
            (Value::Radical(a), Value::Radical(b)) => Ok(simplify_radical_value(a.add(&b))),
            (Value::Radical(a), Value::Rational(b)) => {
                Ok(simplify_radical_value(a.add(&RadicalSum::from_rational(b))))
            }
            (Value::Rational(a), Value::Radical(b)) => {
                Ok(simplify_radical_value(RadicalSum::from_rational(a).add(&b)))
            }
            (Value::Complex(a), Value::Complex(b)) => Ok(simplify_complex_value(a.add(&b))),
            (Value::Complex(a), Value::Rational(b)) => {
                Ok(simplify_complex_value(a.add(&Complex::from_real(b))))
            }
            (Value::Rational(a), Value::Complex(b)) => {
                Ok(simplify_complex_value(Complex::from_real(a).add(&b)))
            }
            (Value::Pi(a), Value::Pi(b)) => Ok(simplify_pi_value(a.add(&b))),
            (Value::Pi(a), Value::Rational(b)) => {
                Ok(simplify_pi_value(a.add(&PiExpr::from_rational(b))))
            }
            (Value::Rational(a), Value::Pi(b)) => {
                Ok(simplify_pi_value(PiExpr::from_rational(a).add(&b)))
            }
            (Value::Poly(a), Value::Poly(b)) => Ok(Value::Poly(a.add(&b)?)),
            (Value::Poly(a), Value::Rational(b)) => {
                Ok(Value::Poly(a.add(&Poly::constant(a.var, b))?))
            }
            (Value::Rational(a), Value::Poly(b)) => {
                Ok(Value::Poly(Poly::constant(b.var, a).add(&b)?))
            }
            (Value::Matrix(a), Value::Matrix(b)) => Ok(Value::Matrix(a.add(&b)?)),
            (Value::Vector(a), Value::Vector(b)) => Ok(Value::Vector(a.add(&b))),
            (a, b) => Err(DslError::Runtime(format!(
                "cannot add {} and {}",
                a.type_name(),
                b.type_name()
            ))),
        },
        Sub => eval_binary(Add, left, eval_unary(UnaryOp::Neg, right)?),
        Mul => match (left, right) {
            (Value::Rational(a), Value::Rational(b)) => Ok(Value::Rational(a * b)),
            (
                Value::Quantity {
                    amount: a,
                    unit: ua,
                },
                Value::Quantity {
                    amount: b,
                    unit: ub,
                },
            ) => {
                let (unit, k) = ua.combine(&ub, 1);
                let amount = a * b * k;
                if unit.is_scalar() {
                    Ok(Value::Rational(amount))
                } else {
                    Ok(Value::Quantity { amount, unit })
                }
            }
            (Value::Rational(a), Value::Quantity { amount: b, unit })
            | (Value::Quantity { amount: b, unit }, Value::Rational(a)) => Ok(Value::Quantity {
                amount: a * b,
                unit,
            }),
            (Value::Radical(a), Value::Radical(b)) => Ok(simplify_radical_value(a.mul(&b)?)),
            (Value::Radical(a), Value::Rational(b)) | (Value::Rational(b), Value::Radical(a)) => {
                Ok(simplify_radical_value(a.mul(&RadicalSum::from_rational(b))?))
            }
            (Value::Complex(a), Value::Complex(b)) => Ok(simplify_complex_value(a.mul(&b))),
            (Value::Complex(a), Value::Rational(b)) | (Value::Rational(b), Value::Complex(a)) => {
                Ok(simplify_complex_value(a.mul(&Complex::from_real(b))))
            }
            (Value::Pi(a), Value::Rational(b)) | (Value::Rational(b), Value::Pi(a)) => {
                Ok(simplify_pi_value(a.scale(&b)))
            }
            (Value::Poly(a), Value::Poly(b)) => Ok(Value::Poly(a.mul(&b)?)),
            (Value::Poly(a), Value::Rational(b)) | (Value::Rational(b), Value::Poly(a)) => {
                Ok(Value::Poly(a.scale(&b)))
            }
            (Value::Matrix(a), Value::Matrix(b)) => Ok(Value::Matrix(a.mul(&b)?)),
            (Value::Matrix(a), Value::Rational(b)) | (Value::Rational(b), Value::Matrix(a)) => {
                Ok(Value::Matrix(a.scale(&b)))
            }
            (Value::Vector(a), Value::Rational(b)) | (Value::Rational(b), Value::Vector(a)) => {
                Ok(Value::Vector(a.scale(&b)))
            }
            (a, b) => Err(DslError::Runtime(format!(
                "cannot multiply {} and {}",
                a.type_name(),
                b.type_name()
            ))),
        },
        Div => match (left, right) {
            (Value::Rational(a), Value::Rational(b)) => Ok(Value::Rational(a.checked_div(&b)?)),
            (
                Value::Quantity {
                    amount: a,
                    unit: ua,
                },
                Value::Quantity {
                    amount: b,
                    unit: ub,
                },
            ) => {
                let (unit, k) = ua.combine(&ub, -1);
                let amount = a.checked_div(&b)? * k;
                if unit.is_scalar() {
                    Ok(Value::Rational(amount))
                } else {
                    Ok(Value::Quantity { amount, unit })
                }
            }
            (Value::Quantity { amount: a, unit }, Value::Rational(b)) => Ok(Value::Quantity {
                amount: a.checked_div(&b)?,
                unit,
            }),
            // 100 / (4 hr) is 25 per hour.
            (Value::Rational(a), Value::Quantity { amount: b, unit }) => Ok(Value::Quantity {
                amount: a.checked_div(&b)?,
                unit: Unit::scalar().combine(&unit, -1).0,
            }),
            (Value::Radical(a), Value::Radical(b)) => Ok(simplify_radical_value(a.div(&b)?)),
            (Value::Radical(a), Value::Rational(b)) => {
                Ok(simplify_radical_value(a.div(&RadicalSum::from_rational(b))?))
            }
            (Value::Rational(a), Value::Radical(b)) => {
                Ok(simplify_radical_value(RadicalSum::from_rational(a).div(&b)?))
            }
            (Value::Complex(a), Value::Complex(b)) => Ok(simplify_complex_value(a.div(&b)?)),
            (Value::Complex(a), Value::Rational(b)) => {
                Ok(simplify_complex_value(a.div(&Complex::from_real(b))?))
            }
            (Value::Rational(a), Value::Complex(b)) => {
                Ok(simplify_complex_value(Complex::from_real(a).div(&b)?))
            }
            (Value::Pi(a), Value::Rational(b)) => Ok(simplify_pi_value(a.div_rational(&b)?)),
            (Value::Pi(a), Value::Pi(b)) => Ok(simplify_pi_value(a.div_pi_expr(&b)?)),
            (Value::Poly(a), Value::Poly(b)) => {
                let (q, rem) = a.div_rem(&b)?;
                if !rem.is_zero() {
                    return Err(DslError::Math(MathError::DomainError(format!(
                        "polynomial division has nonzero remainder {rem}"
                    ))));
                }
                Ok(Value::Poly(q))
            }
            (a, b) => Err(DslError::Runtime(format!(
                "cannot divide {} by {}",
                a.type_name(),
                b.type_name()
            ))),
        },
        Pow => {
            let exp_r = expect_rational(&right)?;
            if !exp_r.is_integer() {
                return fractional_power(left, &exp_r);
            }
            let exp = i32::try_from(expect_i64(&right)?)
                .map_err(|_| DslError::Runtime("exponent out of range".into()))?;
            // A power whose result could pass the size every value keeps to is refused before it is worked out. A
            // number's power is bounded closely by `pow_i32`; for the rest this bound is generous, since the size of a
            // root, a complex number or a polynomial raised to a power is harder to know before it is worked out.
            let unit_size = matches!(&left, Value::Rational(r) if r.abs() <= Rational::one() && r.is_integer());
            if let Value::Poly(p) = &left {
                let degree = p.degree().unwrap_or(0) as u64;
                if exp > 0 && degree.saturating_mul(u64::from(exp.unsigned_abs())) > 200 {
                    return Err(DslError::Runtime(
                        "this power would have a degree past 200, which no school problem needs".into(),
                    ));
                }
            }
            if matches!(&left, Value::Complex(_) | Value::Radical(_) | Value::Poly(_))
                && left.size_bits().max(2).saturating_mul(u64::from(exp.unsigned_abs())) > kit_math::MAX_BITS
            {
                return Err(DslError::Runtime(format!(
                    "this power would grow past {} digits, which no school problem needs",
                    kit_math::MAX_DIGITS
                )));
            }
            match left {
                Value::Rational(a) if unit_size => {
                    if a.is_zero() && exp < 0 {
                        return Err(DslError::Math(kit_math::MathError::DivisionByZero));
                    }
                    let odd = exp % 2 != 0;
                    Ok(Value::Rational(if a.is_negative() && !odd { -a } else if a.is_zero() && exp == 0 { Rational::one() } else { a }))
                }
                Value::Rational(a) => Ok(Value::Rational(a.pow_i32(exp)?)),
                Value::Quantity { amount, unit } => {
                    let u = unit.pow(exp)?;
                    let amt = amount.pow_i32(exp)?;
                    if u.is_scalar() {
                        Ok(Value::Rational(amt))
                    } else {
                        Ok(Value::Quantity {
                            amount: amt,
                            unit: u,
                        })
                    }
                }
                Value::Complex(c) => Ok(simplify_complex_value(c.pow_i32(exp)?)),
                Value::Radical(rad) => {
                    let base = if exp < 0 {
                        RadicalSum::from_rational(Rational::one()).div(&rad)?
                    } else {
                        rad
                    };
                    let mut acc = RadicalSum::from_rational(Rational::one());
                    let mut sq = base;
                    let mut e = exp.unsigned_abs();
                    while e > 0 {
                        if e & 1 == 1 {
                            acc = acc.mul(&sq)?;
                        }
                        e >>= 1;
                        if e > 0 {
                            sq = sq.mul(&sq)?;
                        }
                    }
                    Ok(simplify_radical_value(acc))
                }
                Value::Poly(p) => {
                    if exp < 0 {
                        return Err(DslError::Runtime(
                            "negative exponent on polynomial is not a polynomial".into(),
                        ));
                    }
                    let mut acc = Poly::constant(p.var, Rational::one());
                    let mut sq = p;
                    let mut e = exp.unsigned_abs();
                    while e > 0 {
                        if e & 1 == 1 {
                            acc = acc.mul(&sq)?;
                        }
                        e >>= 1;
                        if e > 0 {
                            sq = sq.mul(&sq)?;
                        }
                    }
                    Ok(Value::Poly(acc))
                }
                other => Err(DslError::Runtime(format!(
                    "cannot raise {} to an integer power",
                    other.type_name()
                ))),
            }
        }
    }
}

/// 4^(1/2) is 2, 8^(2/3) is 4, 2^(1/2) is √2: a power whose exponent is a fraction, where it comes out exact or as a
/// square root.
fn fractional_power(base: Value, exp: &Rational) -> Result<Value, DslError> {
    let Value::Rational(b) = base else {
        return Err(DslError::Runtime(format!(
            "a power with a fraction for its exponent takes a number, not {}",
            base.type_name()
        )));
    };
    let q = u64::try_from(exp.denom().clone())
        .ok()
        .filter(|q| *q <= 12)
        .ok_or_else(|| DslError::Runtime("a fractional exponent's bottom must be 12 or less".into()))?;
    let p = i32::try_from(exp.numer().clone())
        .ok()
        .filter(|p| p.unsigned_abs() <= 10_000)
        .ok_or_else(|| DslError::Runtime("exponent out of range".into()))?;
    if b.is_negative() && q % 2 == 0 {
        return Err(DslError::Runtime(format!("{b} to the power {exp} is not a real number")));
    }
    if let Ok(root) = exact_root(&b, q) {
        return Ok(Value::Rational(root.pow_i32(p)?));
    }
    if q == 2 {
        let raised = b.pow_i32(p.abs())?;
        let rad = RadicalSum::sqrt_rational(&raised)?;
        let rad = if p < 0 {
            RadicalSum::from_rational(Rational::one()).div(&rad)?
        } else {
            rad
        };
        return Ok(simplify_radical_value(rad));
    }
    Err(DslError::Runtime(format!(
        "{b} to the power {exp} is not exact, and only square roots are kept as roots"
    )))
}

/// The n-th root of a rational whose top and bottom are both n-th powers.
fn exact_root(r: &Rational, n: u64) -> Result<Rational, DslError> {
    use num_traits::Signed;
    if n == 0 || n > 64 {
        return Err(DslError::Runtime("root takes n from 1 to 64".into()));
    }
    let n32 = n as u32;
    let neg = r.is_negative();
    if neg && n % 2 == 0 {
        return Err(DslError::Runtime(format!("{r} has no real root of order {n}")));
    }
    let top = r.numer().abs();
    let (t, d) = (top.nth_root(n32), r.denom().nth_root(n32));
    if t.pow(n32) != top || d.pow(n32) != *r.denom() {
        return Err(DslError::Runtime(format!("{r} has no exact root of order {n}")));
    }
    let out = Rational::new(t, d)?;
    Ok(if neg { -out } else { out })
}

/// The order of two values: numbers of any exact kind, or quantities in units of one kind.
fn order_of(a: &Value, b: &Value) -> Result<std::cmp::Ordering, DslError> {
    match (a, b) {
        (Value::Quantity { amount: x, unit: ux }, Value::Quantity { amount: y, unit: uy }) => {
            let k = uy.conversion_to(ux, "compare")?;
            Ok(x.cmp(&(y.clone() * k)))
        }
        (Value::Quantity { .. }, _) | (_, Value::Quantity { .. }) => Err(DslError::Runtime(
            "cannot compare an amount with units and a plain number: give both units, or neither".into(),
        )),
        _ => Ok(approx::compare(a, b)?),
    }
}

/// Whether two values are the same value: 1 is Complex(1, 0), 12 in is 1 ft, set(1, 2) is set(2, 1), and √8 is
/// 2√2. Values that cannot be the same kind of thing are refused, not called different.
pub fn values_equal(a: &Value, b: &Value) -> Result<bool, DslError> {
    use Value::*;
    let real = |v: &Value| matches!(v, Rational(_) | Radical(_) | Pi(_));
    let numeric = |v: &Value| real(v) || matches!(v, Complex(_));
    Ok(match (a, b) {
        _ if real(a) && real(b) => approx::compare(a, b)? == std::cmp::Ordering::Equal,
        _ if numeric(a) && numeric(b) => {
            match eval_binary(BinOp::Add, a.clone(), eval_unary(UnaryOp::Neg, b.clone())?)? {
                Rational(r) => r.is_zero(),
                Complex(c) => c.is_zero(),
                _ => false,
            }
        }
        (Quantity { .. }, _) | (_, Quantity { .. }) => order_of(a, b)? == std::cmp::Ordering::Equal,
        (Set(xs), Set(ys)) => {
            let within = |xs: &[Value], ys: &[Value]| -> Result<bool, DslError> {
                for x in xs {
                    let mut found = false;
                    for y in ys {
                        if values_equal(x, y)? {
                            found = true;
                            break;
                        }
                    }
                    if !found {
                        return Ok(false);
                    }
                }
                Ok(true)
            };
            within(xs, ys)? && within(ys, xs)?
        }
        (List(xs), List(ys)) | (Tuple(xs), Tuple(ys)) => {
            if xs.len() != ys.len() {
                return Ok(false);
            }
            for (x, y) in xs.iter().zip(ys) {
                if !values_equal(x, y)? {
                    return Ok(false);
                }
            }
            true
        }
        (Text(x), Text(y)) => x == y,
        (Bool(x), Bool(y)) => x == y,
        (Poly(x), Poly(y)) => x == y,
        (Matrix(x), Matrix(y)) => x == y,
        (Interval(x), Interval(y)) => x == y,
        (Point(x), Point(y)) => x == y,
        (Vector(x), Vector(y)) => x == y,
        _ => {
            return Err(DslError::Runtime(format!(
                "cannot compare {} and {} with == or !=",
                a.type_name(),
                b.type_name()
            )))
        }
    })
}

#[cfg(test)]
mod tests {
    use crate::run;
    use kit_math::{Rational, Unit, Value};

    fn eval(src: &str) -> Value {
        run(src, None, None).unwrap().value
    }

    #[test]
    fn normalizes_dimensionless_unit_ratios_to_exact_rationals() {
        assert_eq!(eval(r#"qty(2, "cu m") / qty(1, "L")"#), Value::Rational(Rational::from_i64(2000)));
        assert_eq!(eval(r#"qty(1, "L") / qty(2, "cu m")"#), Value::Rational(Rational::from_ratio(1, 2000).unwrap()));
        assert_eq!(eval(r#"qty(1, "acre") / qty(1, "sq ft")"#), Value::Rational(Rational::from_i64(43_560)));
        assert_eq!(eval(r#"qty(1, "sq ft") / qty(1, "acre")"#), Value::Rational(Rational::from_ratio(1, 43_560).unwrap()));
        assert_eq!(eval(r#"qty(1, "ha") / qty(1, "sq m")"#), Value::Rational(Rational::from_i64(10_000)));
        assert_eq!(eval(r#"qty(1, "gal") / qty(1, "cu in")"#), Value::Rational(Rational::from_i64(231)));
        assert_eq!(eval(r#"qty(5, "mL") / qty(5, "cu cm")"#), Value::Rational(Rational::one()));
        assert_eq!(eval(r#"qty(2, "cu m/L")"#), Value::Rational(Rational::from_i64(2000)));
        assert_eq!(eval(r#"qty(1, "acre/sq ft")"#), Value::Rational(Rational::from_i64(43_560)));
    }

    #[test]
    fn preserves_exact_mixed_compound_unit_scale() {
        assert_eq!(
            eval(r#"qty(6, "ft*in")"#),
            Value::Quantity {
                amount: Rational::from_ratio(1, 2).unwrap(),
                unit: Unit::parse("sq ft").unwrap(),
            }
        );
        assert_eq!(eval(r#"qty(6, "ft*in") == qty(72, "sq in")"#), Value::Bool(true));
        assert_eq!(eval(r#"qty(6, "in*ft") == qty(6, "ft*in")"#), Value::Bool(true));
        assert_eq!(
            eval(r#"unit(qty(6, "ft*in"), "sq in")"#),
            Value::Quantity {
                amount: Rational::from_i64(72),
                unit: Unit::parse("sq in").unwrap(),
            }
        );
        assert_eq!(eval(r#"qty(1, "ft/in")"#), Value::Rational(Rational::from_i64(12)));
        assert_eq!(eval(r#"qty(2, "ft/in")"#), Value::Rational(Rational::from_i64(24)));
        assert_eq!(eval(r#"qty(1, "in/ft")"#), Value::Rational(Rational::from_ratio(1, 12).unwrap()));
        assert_eq!(
            eval(r#"qty(12, "sq ft*in")"#),
            Value::Quantity {
                amount: Rational::one(),
                unit: Unit::parse("cu ft").unwrap(),
            }
        );
        assert_eq!(
            eval(r#"qty(144, "ft*in^2")"#),
            Value::Quantity {
                amount: Rational::one(),
                unit: Unit::parse("cu ft").unwrap(),
            }
        );
        assert_eq!(eval(r#"qty(1, "ft*in") / qty(1, "sq in")"#), Value::Rational(Rational::from_i64(12)));
    }

    #[test]
    fn handles_exact_rates_and_mixed_rate_ratios() {
        assert_eq!(eval(r#"qty(60, "mi/hr") / qty(88, "ft/s")"#), Value::Rational(Rational::one()));
        assert_eq!(eval(r#"qty(60, "mph") / qty(88, "fps")"#), Value::Rational(Rational::one()));
        assert_eq!(
            eval(r#"unit(qty(60, "mi/hr"), "ft/s")"#),
            Value::Quantity {
                amount: Rational::from_i64(88),
                unit: Unit::parse("ft/s").unwrap(),
            }
        );
        assert_eq!(
            eval(r#"qty(60, "mi/hr") * qty(30, "min")"#),
            Value::Quantity {
                amount: Rational::from_i64(30),
                unit: Unit::parse("mi").unwrap(),
            }
        );
        assert_eq!(
            eval(r#"qty(2, "cu m/min") / qty(1, "L/s")"#),
            Value::Rational(Rational::from_ratio(100, 3).unwrap())
        );
        assert_eq!(
            eval(r#"unit(qty(2, "cu m/min"), "L/s")"#),
            Value::Quantity {
                amount: Rational::from_ratio(100, 3).unwrap(),
                unit: Unit::parse("L/s").unwrap(),
            }
        );
        assert_eq!(
            eval(r#"qty(2, "cu m/hr") / qty(1, "L")"#),
            Value::Quantity {
                amount: Rational::from_i64(2000),
                unit: Unit::parse("1/hr").unwrap(),
            }
        );
        assert_eq!(
            eval(r#"qty(1, "gal/min") / qty(1, "cu in/s")"#),
            Value::Rational(Rational::from_ratio(77, 20).unwrap())
        );
        assert_eq!(
            eval(r#"unit(qty(12, "ft*in/s"), "sq ft/s")"#),
            Value::Quantity {
                amount: Rational::one(),
                unit: Unit::parse("sq ft/s").unwrap(),
            }
        );
        assert_eq!(
            eval(r#"unit(qty(1, "ft/min/s"), "ft/s^2")"#),
            Value::Quantity {
                amount: Rational::from_ratio(1, 60).unwrap(),
                unit: Unit::parse("ft/s^2").unwrap(),
            }
        );
    }
}
