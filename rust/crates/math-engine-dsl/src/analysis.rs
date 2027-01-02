//! Symbolic functions in radians, kept separate from school trig on degree inputs.
use crate::ast::{BinOp, UnaryOp};
use crate::eval::{eval_binary, eval_unary};
use crate::{classroom::number, DslError};
use math_engine_core::{approx, roots::Sturm, Exact, Function, Rational as Q, Value};
use num_traits::ToPrimitive;
use crate::helpers::bad;
type Result<T> = std::result::Result<T, DslError>;
pub fn symbolic(x: &Value) -> bool {
    matches!(x, Value::Function(_) | Value::Poly(_))
}
pub fn expression(x: &Value) -> bool {
    symbolic(x)
        || matches!(
            x,
            Value::Multi(_) | Value::Algebraic(_) | Value::Fraction(_)
        )
}
pub(crate) fn scalar(x: Value) -> Value {
    match x {
        Value::Poly(p) if p.degree().unwrap_or(0) == 0 => {
            Value::Rational(p.coeffs.first().cloned().unwrap_or_else(Q::zero))
        }
        _ => x,
    }
}
pub(crate) fn variable(x: &Value) -> Result<Option<char>> {
    let names = crate::formulas::variables(x)?;
    if names.len() > 1 {
        return Err(bad("Use a function of one letter or name the variable."));
    }
    Ok(names.first().copied())
}

pub fn named(s: &Value) -> Result<char> {
    math_engine_core::symbols::one(crate::classroom::text(s)?).ok_or_else(|| bad("Name a single variable."))
}

pub(crate) fn node(op: &str, args: Vec<Value>) -> Result<Value> {
    if args.iter().any(|x| !expression(x) && !x.is_real_number()) {
        return Err(bad("Use real numbers or expressions in a real formula."));
    }
    Ok(Value::Function(Function::new(op, args)?))
}
fn integer(x: &Value) -> Result<i32> {
    crate::helpers::whole_number(x)
        .and_then(|n| i32::try_from(n).ok())
        .ok_or_else(|| bad("Expected a small integer."))
}
fn op(s: &str) -> Result<BinOp> {
    Ok(match s {
        "+" => BinOp::Add,
        "-" => BinOp::Sub,
        "*" => BinOp::Mul,
        "/" => BinOp::Div,
        "^" => BinOp::Pow,
        _ => return Err(bad("Unknown operation.")),
    })
}
pub fn combine(op: BinOp, a: Value, b: Value) -> Result<Value> {
    if crate::coefficients::mixed(&a, &b) {
        return crate::coefficients::binary(op, &a, &b);
    }
    if crate::fractions::mixed(op, &a, &b) {
        return crate::fractions::binary(op, &a, &b);
    }
    let (a, b) = (scalar(a), scalar(b));
    if !expression(&a) && !expression(&b) {
        return eval_binary(op, a, b);
    }
    let name = match op {
        BinOp::Add => "+",
        BinOp::Sub => "-",
        BinOp::Mul => "*",
        BinOp::Div => "/",
        BinOp::Pow => "^",
        BinOp::Eq | BinOp::Ne => {
            return Err(bad(
                "A function needs a point before it can be compared. Whether two are the same function is f.eq(g): \
                 sin(P(\"x\")).eq(cos(P(\"x\") - PI / 2)) is true.",
            ))
        }
        _ => return Err(bad("A function needs a point before it can be compared.")),
    };
    if name == "/" && b == number(0) {
        return Err(bad("Division by zero."));
    }
    node(name, vec![a, b])
}
fn neg(x: Value) -> Result<Value> {
    if matches!(x, Value::Function(_)) {
        node("neg", vec![x])
    } else {
        eval_unary(UnaryOp::Neg, x)
    }
}
pub(crate) fn binary(s: &str, a: Value, b: Value) -> Result<Value> {
    let (a, b) = (scalar(a), scalar(b));
    match s {
        "*" if a == number(0) || b == number(0) => return Ok(number(0)),
        "*" if a == number(1) => return Ok(b),
        "*" if a == number(-1) => return neg(b),
        "*" | "/" | "^" if b == number(1) => return Ok(a),
        "+" | "-" if b == number(0) => return Ok(a),
        "+" if a == number(0) => return Ok(b),
        "-" if a == number(0) => return neg(b),
        "^" if b == number(0) => return Ok(number(1)),
        "/" if symbolic(&b) => return combine(BinOp::Div, a, b),
        _ => {}
    }
    eval_binary(op(s)?, a, b)
}
pub fn unary(s: &str, x: Value) -> Result<Value> {
    let x = scalar(x);
    if expression(&x) {
        return node(s, vec![x]);
    }
    Ok(match s {
        "neg" => neg(x)?,
        "exp" => Exact::from_value(&x)?.exp()?.into_value(),
        "ln" => Exact::from_value(&x)?.ln()?.into_value(),
        "sqrt" => Exact::from_value(&x)?.root(2)?.into_value(),
        "asin" | "acos" | "atan" => match math_engine_core::trig::inverse_angle(s, &x) {
            Ok(angle) => crate::eval::simplify_pi_value(angle),
            // Any other number where the function has values has its angle kept exact, as sin 1 is, until a
            // caller rounds it; one outside them is refused.
            Err(_) => {
                crate::numeric::inverse(s, &x)?;
                node(s, vec![x])?
            }
        },
        "abs" => {
            if approx::compare(&x, &number(0))?.is_lt() {
                neg(x)?
            } else {
                x
            }
        }
        "sin" | "cos" | "tan" | "csc" | "sec" | "cot" => {
            let degrees = match &x {
                Value::Pi(p) => p.to_degrees().ok(),
                Value::Rational(q) if q.is_zero() => Some(Q::zero()),
                _ => None,
            };
            let ticks = Q::from_ratio(4, 3)?;
            if let Some(d) = degrees.filter(|q| (q.clone() * ticks.clone()).is_integer()) {
                math_engine_core::trig::special_angle(s, &d)?
            } else {
                // It is still an exact radian expression. Defer numerical
                // evaluation until a caller requests explicit rounding.
                node(s, vec![x])?
            }
        }
        _ => return Err(bad("Unknown function.")),
    })
}
pub fn derivative(x: &Value) -> Result<Value> {
    let v = if let Value::Poly(p) = x {
        p.var
    } else {
        variable(x)?.unwrap_or('x')
    };
    slope(x, v)
}

fn check_positive_value(gv: &Value) -> Result<()> {
    if gv.is_real_number() {
        if !approx::compare(gv, &number(0))?.is_gt() {
            return Err(DslError::Math(math_engine_core::MathError::DomainError(
                "There is no real value at this point: this derivative requires a positive logarithm argument.".into(),
            )));
        }
        Ok(())
    } else {
        in_domain("ln", gv, None)
    }
}

fn attach_positive(value: Value, guards: Vec<Value>) -> Result<Value> {
    if guards.is_empty() {
        return Ok(value);
    }
    let mut kept = Vec::new();
    for g in guards {
        if crate::formulas::variables(&g)?.is_empty() {
            let gv = at(&g, &number(0))?;
            check_positive_value(&gv)?;
        } else if !kept.contains(&g) {
            kept.push(g);
        }
    }
    if kept.is_empty() {
        return Ok(value);
    }
    match value {
        Value::Function(mut f) => {
            f.positive.extend(kept);
            Ok(Value::Function(Function::with_positive(
                &f.op,
                f.args,
                f.positive,
            )?))
        }
        other => Ok(Value::Function(Function::with_positive(
            "identity",
            vec![other],
            kept,
        )?)),
    }
}

/// Exact global sign of an expression on its real domain: `Some(1)` if proved >= 0 everywhere,
/// `Some(-1)` if proved <= 0 everywhere, else `None`.
fn global_sign(u: &Value) -> Option<i8> {
    use num_integer::Integer;
    use std::cmp::Ordering;
    match u {
        Value::Rational(q) => Some(if q.is_negative() { -1 } else { 1 }),
        Value::Radical(_) | Value::Pi(_) | Value::Exact(_) => {
            let ord = approx::compare(u, &number(0)).ok()?;
            Some(if ord.is_lt() { -1 } else { 1 })
        }
        Value::Algebraic(alg) if alg.bottom.degree() == 0 && alg.excluded.is_empty() => {
            let (sp, scalar_k) = alg.top.proportional().ok()??;
            let k_val = scalar_k.div(&alg.bottom.leading()).ok()?.into_value();
            let ks = global_sign(&k_val)?;
            let ps = global_sign(&Value::Multi(sp))?;
            Some(ks * ps)
        }
        Value::Poly(p) => {
            let s = math_engine_core::roots::signs(p, None, false, None, false).ok()?;
            if s.is_empty() {
                None
            } else if !s.contains(&Ordering::Less) {
                Some(1)
            } else if !s.contains(&Ordering::Greater) {
                Some(-1)
            } else {
                None
            }
        }
        Value::Multi(m) => {
            let vars = m.variables();
            if vars.len() != 1 {
                return None;
            }
            let p = m.univariate(*vars.first()?).ok()?;
            let s = math_engine_core::roots::signs(&p, None, false, None, false).ok()?;
            if s.is_empty() {
                None
            } else if !s.contains(&Ordering::Less) {
                Some(1)
            } else if !s.contains(&Ordering::Greater) {
                Some(-1)
            } else {
                None
            }
        }
        Value::Function(g) => match (g.op.as_str(), g.args.as_slice()) {
            ("identity", [a]) => global_sign(a),
            ("neg", [a]) => global_sign(a).map(|s| -s),
            ("abs" | "exp" | "sqrt", [_]) => Some(1),
            ("^", [_, Value::Rational(q)])
                if q.is_integer() && !q.is_negative() && !q.is_zero() && q.numer().is_even() =>
            {
                Some(1)
            }
            ("+", [a, b]) => match (global_sign(a), global_sign(b)) {
                (Some(1), Some(1)) => Some(1),
                (Some(-1), Some(-1)) => Some(-1),
                _ => None,
            },
            ("*", [a, b]) => match (global_sign(a), global_sign(b)) {
                (Some(s1), Some(s2)) => Some(s1 * s2),
                _ => None,
            },
            _ => None,
        },
        _ => None,
    }
}

fn abs_deriv_parts(f: &Function) -> Option<(Value, Value)> {
    let unwrap_ratio = |q: &Function| -> Option<Value> {
        if q.op == "/" && q.args.len() == 2 && q.positive.is_empty() {
            if let Value::Function(a) = &q.args[1] {
                if a.op == "abs"
                    && a.args.len() == 1
                    && a.positive.is_empty()
                    && a.args[0] == q.args[0]
                {
                    return Some(q.args[0].clone());
                }
            }
        }
        None
    };
    if let Some(u) = unwrap_ratio(f) {
        return Some((number(1), u));
    }
    if f.op != "*" || f.args.len() != 2 {
        return None;
    }
    for (i, j) in [(0, 1), (1, 0)] {
        if let Value::Function(q) = &f.args[j] {
            if let Some(u) = unwrap_ratio(q) {
                return Some((f.args[i].clone(), u));
            }
        }
    }
    None
}

fn sqrt_inner(v: &Value) -> Option<Value> {
    let Value::Function(g) = v else { return None };
    if g.positive.is_empty() && g.op == "sqrt" && g.args.len() == 1 {
        return Some(g.args[0].clone());
    }
    if g.positive.is_empty()
        && g.op == "^"
        && g.args.len() == 2
        && matches!(&g.args[1], Value::Rational(r) if r.numer() == &1.into() && r.denom() == &2.into())
    {
        return Some(g.args[0].clone());
    }
    None
}

fn two_times_sqrt(v: &Value) -> Option<Value> {
    let Value::Function(m) = v else { return None };
    if m.op != "*" || m.args.len() != 2 || !m.positive.is_empty() {
        return None;
    }
    if m.args[0] == number(2) {
        sqrt_inner(&m.args[1])
    } else if m.args[1] == number(2) {
        sqrt_inner(&m.args[0])
    } else {
        None
    }
}

fn sqrt_deriv_parts(f: &Function) -> Option<(Value, Value)> {
    if f.op == "/" && f.args.len() == 2 && f.positive.is_empty() {
        if let Some(u) = two_times_sqrt(&f.args[1]) {
            return Some((f.args[0].clone(), u));
        }
    }
    if f.op != "*" || f.args.len() != 2 {
        return None;
    }
    for (i, j) in [(0, 1), (1, 0)] {
        if let Value::Function(q) = &f.args[j] {
            if q.op == "/" && q.args.len() == 2 && q.positive.is_empty() && q.args[0] == number(1) {
                if let Some(u) = two_times_sqrt(&q.args[1]) {
                    return Some((f.args[i].clone(), u));
                }
            }
        }
    }
    None
}

fn is_zero_const(v: &Value) -> bool {
    match v {
        Value::Rational(q) => q.is_zero(),
        Value::Poly(p) => p.is_zero(),
        Value::Multi(m) => m.term_count() == 0,
        Value::Algebraic(a) => a.top.is_zero(),
        _ => false,
    }
}

fn eval_sqrt_zero_slope(
    du_expr: &Value,
    var: char,
    eval_fn: &dyn Fn(&Value) -> Result<Value>,
) -> Result<Value> {
    let mut cur = du_expr.clone();
    for k in 1..=12usize {
        if is_zero_const(&cur) {
            return Ok(number(0));
        }
        let val = eval_fn(&cur)?;
        if !val.is_real_number() {
            return Err(DslError::Math(math_engine_core::MathError::DomainError(
                "There is no derivative at this point: cannot determine the sign of the leading term inside sqrt(...).".into(),
            )));
        }
        let ord = approx::compare(&val, &number(0))?;
        if !ord.is_eq() {
            if k >= 4 && k % 2 == 0 && ord.is_gt() {
                return Ok(number(0));
            }
            if k == 2 && ord.is_gt() {
                return Err(DslError::Math(math_engine_core::MathError::DomainError(
                    "There is no derivative at this point: sqrt(...) has a corner where its argument has a quadratic zero.".into(),
                )));
            }
            return Err(DslError::Math(math_engine_core::MathError::DomainError(
                "There is no derivative at this point: sqrt(...) is not differentiable where its argument is zero.".into(),
            )));
        }
        cur = scalar(formal_slope(&cur, var)?);
    }
    Err(DslError::Math(math_engine_core::MathError::DomainError(
        "There is no derivative at this point: sqrt(...) is not differentiable where its argument is zero.".into(),
    )))
}

fn collect_positive_guards(v: &Value, out: &mut Vec<Value>) {
    if let Value::Function(f) = v {
        for g in &f.positive {
            if !out.contains(g) {
                out.push(g.clone());
            }
        }
        for a in &f.args {
            collect_positive_guards(a, out);
        }
    }
}

/// Take a partial throughout the tree, preserving positivity guards from differentiated logarithms.
pub fn slope(x: &Value, var: char) -> Result<Value> {
    slope_inner(x, var, true)
}

/// Take a formal partial without attaching positivity guards, for internal algebraic cancellation
/// in L'Hopital and u-substitution where the caller checks the original expression's domain.
pub(crate) fn formal_slope(x: &Value, var: char) -> Result<Value> {
    slope_inner(x, var, false)
}

fn slope_inner(x: &Value, var: char, keep_positive: bool) -> Result<Value> {
    let f = match x {
        Value::Fraction(f) => return Ok(f.derivative(var)?.into_value()?),
        Value::Algebraic(f) => return Ok(f.derivative(var)?.into_value()),
        Value::Multi(_) => {
            return Ok(math_engine_core::Sparse::from_value(x)?
                .derivative(var)
                .into_value(var))
        }
        Value::Poly(p) if p.var == var => return Ok(Value::Poly(p.derivative())),
        Value::Poly(_) => return Ok(number(0)),
        Value::Function(f) if f.quotient().is_some() => {
            return Ok(math_engine_core::Fraction::from_value(x)?
                .derivative(var)?
                .into_value()?)
        }
        Value::Function(f) => f,
        v if v.is_real_number() => return Ok(number(0)),
        _ => return Err(bad("Expected a differentiable expression.")),
    };
    let mut guards = if keep_positive {
        f.positive.clone()
    } else {
        Vec::new()
    };
    if keep_positive && matches!(f.op.as_str(), "ln" | "log") {
        guards.push(f.args[0].clone());
    }
    if (f.op == "sqrt" && f.args.len() == 1)
        || (f.op == "^"
            && f.args.len() == 2
            && matches!(&f.args[1], Value::Rational(r) if r.numer() == &1.into() && r.denom() == &2.into()))
    {
        if let Value::Function(sz) = roots_as_sizes(x) {
            if sz.op == "abs" && global_sign(&sz.args[0]).is_some() {
                let d = slope_inner(&Value::Function(sz), var, keep_positive)?;
                return if keep_positive {
                    attach_positive(d, guards)
                } else {
                    Ok(d)
                };
            }
        }
    }
    if f.op == "identity" && f.args.len() == 1 {
        let inner = slope_inner(&f.args[0], var, keep_positive)?;
        return if keep_positive {
            attach_positive(inner, guards)
        } else {
            Ok(inner)
        };
    }
    if !crate::formulas::variables(x)?.contains(&var) {
        return if keep_positive {
            attach_positive(number(0), guards)
        } else {
            Ok(number(0))
        };
    }
    let u = f.args[0].clone();
    let du = scalar(slope_inner(&u, var, keep_positive)?);
    let s = f.op.as_str();
    let out = if let Some(v) = f.args.get(1) {
        let dv = scalar(slope_inner(v, var, keep_positive)?);
        match s {
            "+" | "-" => binary(s, du, dv)?,
            "*" => binary("+", binary("*", du, v.clone())?, binary("*", u, dv)?)?,
            "/" => binary(
                "/",
                binary("-", binary("*", du, v.clone())?, binary("*", u, dv)?)?,
                binary("^", v.clone(), number(2))?,
            )?,
            "log" => binary("/", du, binary("*", u, unary("ln", v.clone())?)?)?,
            "^" if matches!(v,Value::Rational(p) if !p.is_integer() && p.numer()==&1.into()) => {
                let n = binary("/", number(1), v.clone())?;
                let power = binary("-", n.clone(), number(1))?;
                binary("/", du, binary("*", n, binary("^", x.clone(), power)?)?)?
            }
            "^" if v.is_real_number() => binary(
                "*",
                binary(
                    "*",
                    v.clone(),
                    binary("^", u, binary("-", v.clone(), number(1))?)?,
                )?,
                du,
            )?,
            "^" if u.is_real_number() => binary("*", binary("*", x.clone(), unary("ln", u)?)?, dv)?,
            "^" => {
                // Differentiate log(u^v) = v log(u), on the positive domain.
                if keep_positive {
                    guards.push(u.clone());
                }
                let first = binary("*", dv, unary("ln", u.clone())?)?;
                let last = binary("*", v.clone(), binary("/", du, u)?)?;
                binary("*", x.clone(), binary("+", first, last)?)?
            }
            _ => return Err(bad("No symbolic derivative for this operation.")),
        }
    } else {
        let outer = match s {
            "sin" => unary("cos", u)?,
            "cos" => neg(unary("sin", u)?)?,
            "tan" => binary("^", unary("sec", u)?, number(2))?,
            "cot" => neg(binary("^", unary("csc", u)?, number(2))?)?,
            "sec" => binary("*", x.clone(), unary("tan", u)?)?,
            "csc" => neg(binary("*", x.clone(), unary("cot", u)?)?)?,
            "ln" => binary("/", number(1), u)?,
            "abs" => match global_sign(&u) {
                Some(1) => {
                    return if keep_positive {
                        attach_positive(du, guards)
                    } else {
                        Ok(du)
                    };
                }
                Some(-1) => {
                    let out = neg(du)?;
                    return if keep_positive {
                        attach_positive(out, guards)
                    } else {
                        Ok(out)
                    };
                }
                _ => binary("/", u, x.clone())?,
            },
            "asin" | "acos" | "atan" => {
                let square = binary("^", u, number(2))?;
                let den = if s == "atan" {
                    binary("+", number(1), square)?
                } else {
                    unary("sqrt", binary("-", number(1), square)?)?
                };
                binary("/", number(if s == "acos" { -1 } else { 1 }), den)?
            }
            "exp" => x.clone(),
            "sqrt" => binary("/", number(1), binary("*", number(2), x.clone())?)?,
            "neg" => {
                let inner = neg(du)?;
                return if keep_positive {
                    attach_positive(inner, guards)
                } else {
                    Ok(inner)
                };
            }
            _ => return Err(bad("No symbolic derivative for this function.")),
        };
        binary("*", du, outer)?
    };
    if keep_positive {
        attach_positive(out, guards)
    } else {
        Ok(out)
    }
}
pub fn anti(f: &Value) -> Result<Value> {
    let v = if let Value::Poly(p) = f {
        p.var
    } else {
        variable(f)?.unwrap_or('x')
    };
    primitive(f, v).map_err(|why| past(f, why))
}

/// An antiderivative no rule here takes, said with the function and what to write for an area instead.
pub(crate) fn past(f: &Value, why: DslError) -> DslError {
    match &why {
        DslError::Runtime(s) if s == crate::integration::UNSUPPORTED => {
            let tex = f.to_latex(None).unwrap_or_else(|| f.to_string());
            bad(&format!(
                "No elementary antiderivative in this class. The antiderivative of {tex} is past what is worked out \
                 here. For an area, integral(f, low, high) works it out as a decimal to round, as \
                 rounded(integral(f, 0, 1), 0.001)."
            ))
        }
        _ => why,
    }
}

/// Hold all other letters fixed, including those in products such as t*exp(x).
pub fn primitive(f: &Value, var: char) -> Result<Value> {
    let independent =
        |v: &Value| -> Result<bool> { Ok(!crate::formulas::variables(v)?.contains(&var)) };
    let expr = match f {
        Value::Poly(p) if p.var == var => return Ok(Value::Poly(p.antiderivative()?)),
        Value::Poly(_) | Value::Multi(_) => {
            return Ok(math_engine_core::Sparse::from_value(f)?
                .antiderivative(var)?
                .into_value(var))
        }
        Value::Fraction(f) => {
            if !f.excluded.is_empty() {
                return Err(bad(
                    "An integral must respect excluded points. Use .quotient(d) for the polynomial antiderivative.",
                ));
            }
            if f.bottom.degree() == 0 {
                return Ok(f.as_polynomial()?.antiderivative(var)?.into_value(var));
            }
            return Err(bad("Expected an elementary function."));
        }
        Value::Algebraic(p) => {
            if !p.excluded.is_empty() {
                return Err(bad("An integral must respect excluded points."));
            }
            return Ok(
                math_engine_core::Algebraic::polynomial(p.as_polynomial()?.antiderivative(var)?)
                    .into_value(),
            );
        }
        _ if independent(f)? => {
            return binary("*", f.clone(), Value::Poly(math_engine_core::Poly::variable(var)))
        }
        Value::Function(t) => t,
        _ => return Err(bad("Expected an elementary function.")),
    };
    let u = &expr.args[0];
    let op = expr.op.as_str();
    match op {
        "+" | "-" => return binary(op, primitive(u, var)?, primitive(&expr.args[1], var)?),
        "*" if independent(u)? => return binary("*", u.clone(), primitive(&expr.args[1], var)?),
        "*" | "/" if independent(&expr.args[1])? => {
            return binary(op, primitive(u, var)?, expr.args[1].clone())
        }
        "neg" => return neg(primitive(u, var)?),
        _ => {}
    }
    crate::integration::rule(f, var)
}

/// An explicit variable may leave parameters. Evaluate the same primitive at
/// both endpoints with only that variable replaced. Never substitute for all.
pub fn integrate_in(f: &Value, l: &Value, r: &Value, var: char) -> Result<Value> {
    if crate::formulas::variables(f)?.iter().all(|&c| c == var) {
        return integral(f, l, r);
    }
    if !l.is_real_number() || !r.is_real_number() {
        return Err(bad("Use real endpoints."));
    }
    crate::integration::check_parameters(f, l, r, var)?;
    let whole = primitive(f, var)?;
    let endpoint = |x: &Value| {
        replace(
            &whole,
            &Value::Record(std::collections::BTreeMap::from([(
                math_engine_core::symbols::show(var, false),
                x.clone(),
            )])),
        )
    };
    binary("-", endpoint(r)?, endpoint(l)?)
}
/// A formula with named parameters may become a number or a simpler
/// expression. Substitute in every original argument before reducing.
pub fn substitute(v: &Value, values: &Value) -> Result<Value> {
    let Value::Record(map) = values else {
        return Err(bad("Name the quantities to replace."));
    };
    let params = crate::formulas::variables(v)?;
    if map.is_empty()
        || map
            .keys()
            .any(|key| !math_engine_core::symbols::one(key).is_some_and(|c| params.contains(&c)))
    {
        return Err(bad("Use the letters of the formula in a substitution."));
    }
    replace(v, values)
}
fn replace(v: &Value, values: &Value) -> Result<Value> {
    match v {
        Value::Function(f) => {
            let mut new_guards = Vec::with_capacity(f.positive.len());
            for g in &f.positive {
                let sg = replace(g, values)?;
                if crate::formulas::variables(&sg)?.is_empty() {
                    let gv = at(&sg, &number(0))?;
                    check_positive_value(&gv)?;
                } else {
                    new_guards.push(sg);
                }
            }
            if f.op == "identity" && f.args.len() == 1 {
                return attach_positive(replace(&f.args[0], values)?, new_guards);
            }
            if let Some((du_expr, u_expr)) = abs_deriv_parts(f) {
                let u_val = replace(&u_expr, values)?;
                let du_val = replace(&du_expr, values)?;
                if u_val.is_real_number() && approx::compare(&u_val, &number(0))?.is_eq() {
                    if du_val.is_real_number() && approx::compare(&du_val, &number(0))?.is_eq() {
                        return attach_positive(number(0), new_guards);
                    }
                    return Err(DslError::Math(math_engine_core::MathError::DomainError(
                        "There is no derivative at this point: |...| has a corner where its argument is zero with nonzero slope.".into(),
                    )));
                }
            }
            if let Some((du_expr, u_expr)) = sqrt_deriv_parts(f) {
                let u_val = replace(&u_expr, values)?;
                if u_val.is_real_number() && approx::compare(&u_val, &number(0))?.is_eq() {
                    let var = if let Value::Record(map) = values {
                        if map.len() == 1 {
                            map.keys().next().and_then(|k| math_engine_core::symbols::one(k))
                        } else {
                            crate::formulas::variables(&u_expr)?.into_iter().next()
                        }
                    } else {
                        crate::formulas::variables(&u_expr)?.into_iter().next()
                    }
                    .unwrap_or('x');
                    let slope_val = eval_sqrt_zero_slope(&du_expr, var, &|e| replace(e, values))?;
                    return attach_positive(slope_val, new_guards);
                }
            }
            let a = replace(&f.args[0], values)?;
            let res = if let Some(b) = f.args.get(1) {
                let b = replace(b, values)?;
                if f.op == "log" {
                    crate::formulas::log(a, b)?
                } else if a.is_real_number() && b.is_real_number() {
                    eval_binary(op(&f.op)?, a, b)?
                } else {
                    node(&f.op, vec![a, b])?
                }
            } else {
                unary(&f.op, a)?
            };
            attach_positive(res, new_guards)
        }
        v if v.is_real_number() => Ok(v.clone()),
        _ => crate::coefficients::at(v, values),
    }
}
pub fn at(f: &Value, x: &Value) -> Result<Value> {
    match f {
        Value::Fraction(_) => crate::fractions::at(f, x),
        Value::Algebraic(_) => crate::coefficients::at(f, x),
        Value::Poly(p) => {
            if let Value::Rational(q) = x {
                return Ok(Value::Rational(p.eval(q)));
            }
            if let Value::RealRoot(r) = x {
                let p_x = math_engine_core::Poly::new('x', p.coeffs.clone());
                let (_, rem) = p_x.div_rem(r.poly())?;
                if rem.is_zero() {
                    return Ok(number(0));
                }
                if rem.degree() == Some(0) {
                    return Ok(Value::Rational(rem.coeffs[0].clone()));
                }
                if rem.degree() == Some(1) {
                    return Ok(Value::RealRoot(Box::new(
                        r.scale(&rem.coeffs[1])?.shift(&rem.coeffs[0])?,
                    )));
                }
                return Err(bad(
                    "Evaluate higher-degree polynomials of an algebraic root via round(...) or exact factorization.",
                ));
            }
            let mut out = number(0);
            for q in p.coeffs.iter().rev() {
                out = eval_binary(
                    BinOp::Add,
                    eval_binary(BinOp::Mul, out, x.clone())?,
                    Value::Rational(q.clone()),
                )?;
            }
            Ok(out)
        }
        Value::Function(f) => {
            let mut new_guards = Vec::with_capacity(f.positive.len());
            for g in &f.positive {
                let gv = at(g, x)?;
                if crate::formulas::variables(&gv)?.is_empty() {
                    check_positive_value(&gv)?;
                } else {
                    new_guards.push(gv);
                }
            }
            if f.op == "identity" && f.args.len() == 1 {
                return attach_positive(at(&f.args[0], x)?, new_guards);
            }
            if let Some((du_expr, u_expr)) = abs_deriv_parts(f) {
                let u_val = at(&u_expr, x)?;
                let du_val = at(&du_expr, x)?;
                if u_val.is_real_number() && approx::compare(&u_val, &number(0))?.is_eq() {
                    if du_val.is_real_number() && approx::compare(&du_val, &number(0))?.is_eq() {
                        return attach_positive(number(0), new_guards);
                    }
                    return Err(DslError::Math(math_engine_core::MathError::DomainError(
                        "There is no derivative at this point: |...| has a corner where its argument is zero with nonzero slope.".into(),
                    )));
                }
            }
            if let Some((du_expr, u_expr)) = sqrt_deriv_parts(f) {
                let u_val = at(&u_expr, x)?;
                if u_val.is_real_number() && approx::compare(&u_val, &number(0))?.is_eq() {
                    let var = crate::formulas::variables(&u_expr)?
                        .into_iter()
                        .next()
                        .unwrap_or('x');
                    let slope_val = eval_sqrt_zero_slope(&du_expr, var, &|e| at(e, x))?;
                    return attach_positive(slope_val, new_guards);
                }
            }
            let u = at(&f.args[0], x)?;
            let res = if let Some(b) = f.args.get(1) {
                let z = at(b, x)?;
                in_domain(&f.op, &u, Some(&z))?;
                if f.op == "log" {
                    crate::formulas::log(u, z)?
                } else {
                    eval_binary(op(&f.op)?, u, z)?
                }
            } else {
                in_domain(&f.op, &u, None)?;
                unary(&f.op, u)?
            };
            attach_positive(res, new_guards)
        }
        x if x.is_real_number() => Ok(x.clone()),
        _ => Err(bad("Expected a function.")),
    }
}

/// Whether a function has a real value where what it is taken of is a number known only as an expression, as ln at
/// cos 2: that number is placed between bounds and set against where the function has values. A plain number is left
/// to the exact arithmetic, which refuses one outside them itself, and an expression with a letter still in it waits.
fn in_domain(op: &str, u: &Value, z: Option<&Value>) -> Result<()> {
    use num_integer::Integer;
    let undecided = || bad("Whether there is a real value at this point cannot be told: what a function is taken of is too near the edge of where it has one.");
    let place = |v: &Value| -> Result<Option<(Q, Q)>> {
        if !matches!(v, Value::Function(_)) || !crate::formulas::variables(v)?.is_empty() {
            return Ok(None);
        }
        crate::numeric::bounds(v).map(Some).map_err(|_| undecided())
    };
    let named = if matches!(op, "sqrt" | "^") { "an even root" } else { op };
    let no_value = |needs: &str| bad(&format!("There is no real value at this point: {named} takes {needs}, and what it is taken of here is not one."));
    // Each rule: the least and greatest the number may be, the side it must be on, and what the function takes.
    let above = |v: &Value, strictly: bool, needs: &str| -> Result<()> {
        if let Some((lo, hi)) = place(v)? {
            let out = if strictly { hi <= Q::zero() } else { hi.is_negative() };
            let unsure = if strictly { lo <= Q::zero() } else { lo.is_negative() };
            if out {
                return Err(no_value(needs));
            }
            if unsure {
                return Err(undecided());
            }
        }
        Ok(())
    };
    match (op, z) {
        ("ln", None) | ("log", Some(_)) => above(u, true, "a number above zero")?,
        ("sqrt", None) => above(u, false, "a number not below zero")?,
        ("^", Some(Value::Rational(p))) => {
            if p.denom().is_even() {
                above(u, false, "a number not below zero")?;
            }
            if p.is_negative() {
                if let Some((lo, hi)) = place(u)? {
                    if lo.is_zero() && hi.is_zero() {
                        return Err(bad("There is no value at this point: it divides by zero."));
                    }
                    if lo <= Q::zero() && !hi.is_negative() {
                        return Err(undecided());
                    }
                }
            }
        }
        ("/", Some(d)) => {
            if let Some((lo, hi)) = place(d)? {
                if lo <= Q::zero() && !hi.is_negative() {
                    return Err(bad("There is no telling here whether it divides by zero at this point."));
                }
            }
        }
        ("asin" | "acos", None) => {
            if let Some((lo, hi)) = place(u)? {
                let one = Q::one();
                if hi < -one.clone() || lo > one {
                    return Err(no_value("a number from -1 to 1"));
                }
                if lo < -one.clone() || hi > one {
                    return Err(undecided());
                }
            }
        }
        // A tangent, secant and the rest have values only where a cosine or a sine is not zero.
        ("tan" | "sec" | "cot" | "csc", None) if place(u)?.is_some() => {
            crate::numeric::bounds(&node(op, vec![u.clone()])?).map_err(|_| undecided())?;
        }
        _ => {}
    }
    Ok(())
}
pub(crate) fn infinity(v: &Value) -> Option<i32> {
    if let Value::Text(s) = v {
        match s.as_str() {
            "inf" | "∞" | "infinity" => return Some(1),
            "-inf" | "-∞" => return Some(-1),
            _ => {}
        }
    }
    None
}
pub fn limit(f: &Value, x: &Value, side: Option<&Value>) -> Result<Value> {
    crate::limits::limit(f, x, side)
}

/// Include both endpoints and all real critical points. A tie determines the
/// extremal value but cannot justify reporting a single location.
pub fn extremum(name: &str, vals: &[Value]) -> Result<Value> {
    let [f, lo, hi] = vals else {
        return Err(bad("Give a function and two real endpoints."));
    };
    if !lo.is_real_number() || !hi.is_real_number() {
        return Err(bad("Give a function and two real endpoints."));
    }
    if !approx::compare(lo, hi)?.is_lt() {
        return Err(bad("Use an increasing interval."));
    }
    let Ok(q) = crate::polynomial::quotient(f) else {
        return crate::critical::extremum(name, f, lo, hi);
    };
    let a_out = match lo {
        Value::Rational(a) => a.clone(),
        _ => approx::bounds(lo, 32).ok_or_else(|| bad("Could not bound interval endpoint."))?.0,
    };
    let b_out = match hi {
        Value::Rational(b) => b.clone(),
        _ => approx::bounds(hi, 32).ok_or_else(|| bad("Could not bound interval endpoint."))?.1,
    };
    for p in &q.excluded {
        for (r_lo, r_hi) in Sturm::new(p)?.isolate(&a_out, &b_out)? {
            let inside_lo = !approx::compare(&Value::Rational(r_hi), lo)?.is_lt();
            let inside_hi = !approx::compare(&Value::Rational(r_lo), hi)?.is_gt();
            if inside_lo && inside_hi {
                return Err(bad("The interval contains an excluded input."));
            }
        }
    }
    let slope = q
        .top
        .derivative()
        .mul(&q.bottom)?
        .sub(&q.top.mul(&q.bottom.derivative())?)?;
    let mut candidates = vec![hi.clone()];
    if !slope.is_zero() {
        for root in math_engine_core::solve_poly(&slope, false)? {
            if approx::compare(&root, lo)?.is_gt() && approx::compare(&root, hi)?.is_lt() {
                candidates.push(root)
            }
        }
    }
    let mut x = lo.clone();
    let mut value = at(f, &x)?;
    let mut unique = true;
    for other in candidates {
        let y = at(f, &other)?;
        let order = approx::compare(&y, &value)?;
        if order.is_eq() {
            unique = false
        } else if order.is_gt() == (name == "maximum") {
            x = other;
            value = y;
            unique = true
        }
    }
    let mut fields = std::collections::BTreeMap::from([("value".into(), value)]);
    if unique {
        fields.insert("at".into(), x);
    }
    Ok(Value::Record(fields))
}
pub fn sigma(f: &Value, letter: &Value, start: &Value, end: &Value) -> Result<Value> {
    let var = named(letter)?;
    // A sum that ends one before it starts has no terms and is 0; one that ends further back has its ends swapped.
    if let (Some(a), Some(b)) = (start.as_rational(), end.as_rational()) {
        if a.is_integer() && b.is_integer() && *b < a.clone() - Q::one() {
            let name = math_engine_core::symbols::show(var, false);
            return Err(bad(&format!(
                "sigma: the last end, {b}, is before the first, {a}. A sum counts up from its first end: \
                 sigma(f, \"{name}\", {b}, {a}) adds the terms from {b} to {a}."
            )));
        }
    }
    // A term over a bottom the counting letter is not in, as a Riemann sum's k²/n³: the tops are added up, and the
    // sum is over that bottom.
    if let Value::Fraction(term) = f {
        let apart = |p: &math_engine_core::Sparse| !p.variables().contains(&var);
        if apart(&term.bottom) && term.excluded.iter().all(apart) {
            let tops = sigma(&Value::Multi(term.top.clone()), letter, start, end)?;
            let over = math_engine_core::Fraction {
                top: math_engine_core::Sparse::constant(Q::one()),
                bottom: term.bottom.clone(),
                excluded: term.excluded.clone(),
                degenerate: Vec::new(),
            };
            return Ok(math_engine_core::Fraction::from_value(&tops)?.combine("*", over)?.into_value()?);
        }
    }
    let formula = matches!(end, Value::Poly(_) | Value::Multi(_))
        || matches!(start, Value::Poly(_) | Value::Multi(_));
    if (formula || matches!(f, Value::Multi(_)))
        && matches!(f, Value::Rational(_) | Value::Poly(_) | Value::Multi(_))
    {
        use math_engine_core::Sparse;
        let p = Sparse::from_value(f)?;
        let a = Sparse::from_value(start)?;
        let b = Sparse::from_value(end)?;
        let sum = p.summed(var, &a, &b)?;
        return Ok(if sum.degree() == 0 {
            Value::Rational(sum.coefficient(""))
        } else {
            sum.into_value('n')
        });
    }
    let lo = integer(start)?;
    if infinity(end) == Some(1) || formula {
        return geometric(f, var, lo, end, formula);
    }
    if variable(f)?.is_some_and(|c| c != var) {
        return Err(bad("Summation index does not match."));
    }
    let hi = integer(end)?;
    if i64::from(hi) - i64::from(lo) > 2000 {
        return Err(bad("Too many summands."));
    }
    let mut sum = number(0);
    for i in lo..=hi {
        sum = eval_binary(BinOp::Add, sum, at(f, &number(i64::from(i)))?)?;
        if sum.size_bits() > math_engine_core::MAX_BITS {
            return Err(bad("Sum too large."));
        }
    }
    Ok(sum)
}

/// An even root of an exact power is a size: the square root of (x - 1)^2 is |x - 1|, and the 4th root of x^4 is |x|.
/// The two are one function on every real number, and integrals and limits know sizes.
pub fn roots_as_sizes(f: &Value) -> Value {
    let Value::Function(t) = f else { return f.clone() };
    let args: Vec<Value> = t.args.iter().map(roots_as_sizes).collect();
    let index = match (t.op.as_str(), args.as_slice()) {
        ("sqrt", [Value::Poly(_)]) => Some(2),
        ("^", [Value::Poly(_), Value::Rational(r)]) if r.numer() == &1.into() => r.denom().to_u32().filter(|n| n % 2 == 0),
        _ => None,
    };
    if let (Some(n), Value::Poly(p)) = (index, &args[0]) {
        if let Some(base) = p.exact_root(n) {
            if let Ok(size) = unary("abs", Value::Poly(base)) {
                return attach_positive(size, t.positive.clone()).unwrap_or_else(|_| f.clone());
            }
        }
    }
    Function::with_positive(&t.op, args, t.positive.clone())
        .map(Value::Function)
        .unwrap_or_else(|_| f.clone())
}

pub fn integral(f: &Value, l: &Value, r: &Value) -> Result<Value> {
    let var = variable(f)?;
    let mut guards = Vec::new();
    collect_positive_guards(f, &mut guards);
    if !guards.is_empty() {
        let l_finite = infinity(l).is_none();
        let r_finite = infinity(r).is_none();
        for g in &guards {
            if l_finite {
                check_positive_value(&at(g, l)?)?;
            }
            if r_finite {
                check_positive_value(&at(g, r)?)?;
            }
        }
        if l_finite && r_finite && approx::compare(l, r)?.is_ne() {
            if let Some(v) = var {
                let (lo, hi) = if approx::compare(l, r)?.is_lt() {
                    (l, r)
                } else {
                    (r, l)
                };
                let a = match lo {
                    Value::Rational(q) => q.clone(),
                    _ => approx::bounds(lo, 32)
                        .ok_or_else(|| bad("Could not bound interval endpoint."))?
                        .0,
                };
                let b = match hi {
                    Value::Rational(q) => q.clone(),
                    _ => approx::bounds(hi, 32)
                        .ok_or_else(|| bad("Could not bound interval endpoint."))?
                        .1,
                };
                for g in &guards {
                    let ok = match crate::critical::positive_guard_on(g, v, &a, &b)? {
                        Some(yes) => yes,
                        None => crate::quadrature::regular(&unary("ln", g.clone())?, lo, hi),
                    };
                    if !ok {
                        return Err(DslError::Math(math_engine_core::MathError::DomainError(
                            "There is no real value on this interval: this derivative requires a positive logarithm argument.".into(),
                        )));
                    }
                }
            }
        }
    }
    let f = &roots_as_sizes(f);
    if let (Value::Poly(p), Value::Rational(a), Value::Rational(b)) = (f, l, r) {
        return Ok(Value::Rational(p.definite_integral(a, b)?));
    }
    if f.is_real_number() {
        return binary("*", f.clone(), binary("-", r.clone(), l.clone())?);
    }
    if let (Value::Rational(a), Value::Rational(b)) = (l, r) {
        if let Ok(q) = crate::polynomial::quotient(f) {
            if let Some(value) = q.definite_integral(a, b)? {
                return Ok(value);
            }
        }
    }
    if let Ok(primitive) = anti(f) {
        match crate::integration::definite(f, &primitive, l, r) {
            Ok(value) => return Ok(value),
            Err(DslError::Runtime(why)) if why == crate::integration::DIVERGES => return Err(DslError::Runtime(why)),
            Err(_) => {}
        }
    }
    // Decimals never cross a point where the function breaks off; say where it does before trying them.
    if let Some(why) = crate::integration::breaks_off(f, l, r) {
        return Err(why);
    }
    crate::quadrature::integrate(f, l, r)
}

pub fn zeros(name: &str, args: &[Value], places: i32) -> Result<Value> {
    let places = u32::try_from(places).map_err(|_| bad("Root precision must be nonnegative."))?;
    let (core, index) = if name == "zeros_at" {
        let [f, lo, hi, idx] = args else {
            return Err(bad("Give a function, two rational endpoints, and an index."));
        };
        (&[f.clone(), lo.clone(), hi.clone()][..], Some(crate::eval::expect_nonneg_usize(idx)?))
    } else {
        (args, None)
    };
    let roots = if let [Value::Poly(p), Value::Rational(lo), Value::Rational(hi)] = core {
        Sturm::new(p)?.rounded(lo, hi, places)?
    } else {
        let exact = zeros_between(core)?;
        let mut rounded = Vec::with_capacity(exact.len());
        for r in exact {
            rounded.push(if crate::numeric::is_estimate(&r) {
                match crate::numeric::round(&r, places as i32)? {
                    Value::Rational(q) => q,
                    _ => return Err(bad("Expected a rational rounded root.")),
                }
            } else {
                approx::round_value(&r, places as i32)?
            });
        }
        rounded
    };
    if let Some(i) = index {
        return roots
            .get(i)
            .cloned()
            .map(Value::Rational)
            .ok_or_else(|| bad(&format!("index {i} out of bounds")));
    }
    root_answers(name, roots)
}

pub fn rounded_zeros(
    name: &str,
    args: &[Value],
    step: &Value,
    way: Option<&Value>,
) -> Result<Value> {
    let (core, index) = if name == "zeros_at" {
        let [f, lo, hi, idx] = args else {
            return Err(bad("Give a function, two rational endpoints, and an index."));
        };
        (&[f.clone(), lo.clone(), hi.clone()][..], Some(crate::eval::expect_nonneg_usize(idx)?))
    } else {
        (args, None)
    };
    let step_q = crate::data::rational(step)?;
    let way_text = way.map(crate::classroom::text).transpose()?;
    let roots = if let [Value::Poly(p), Value::Rational(lo), Value::Rational(hi)] = core {
        Sturm::new(p)?.rounded_to(lo, hi, &step_q, way_text)?
    } else {
        // Validate step and rounding mode even if zero set is empty.
        let mut probe = vec![number(0), step.clone()];
        if let Some(w) = way {
            probe.push(w.clone());
        }
        let _ = crate::numeric::rounded(&probe)?;
        let exact = zeros_between(core)?;
        let mut rounded = Vec::with_capacity(exact.len());
        for r in exact {
            let mut rargs = vec![r, step.clone()];
            if let Some(w) = way {
                rargs.push(w.clone());
            }
            let Value::Rational(q) = crate::numeric::rounded(&rargs)? else {
                return Err(bad("Expected a rational rounded root."));
            };
            rounded.push(q);
        }
        rounded
    };
    if let Some(i) = index {
        return roots
            .get(i)
            .cloned()
            .map(Value::Rational)
            .ok_or_else(|| bad(&format!("index {i} out of bounds")));
    }
    root_answers(name, roots)
}
/// The zeros of f between two ends: exact where the equation is solved, and where that is past the work or the methods
/// here, as for a loan's rate in 305(1 - (1 + i)^-36)/i = 10000, each held between two decimals by bounds on f and its
/// slope, so it is only ever rounded. If the bounds do not settle every crossing either, the exact path's refusal stands.
fn zeros_between(core: &[Value]) -> Result<Vec<Value>> {
    let why = match crate::critical::interval_zeros(core) {
        Ok(roots) => return Ok(roots),
        Err(why) => why,
    };
    let [f, Value::Rational(a), Value::Rational(b)] = core else {
        return Err(why);
    };
    if a >= b || !matches!(variable(f), Ok(Some(_))) {
        return Err(why);
    }
    let Some(found) = crate::quadrature::crossings(f, a, b) else {
        if why.to_string().contains("work limit") {
            return Err(bad(&format!(
                "Solving this exactly is past the work limit here, and bounds on it between {a} and {b} do not settle \
                 each place it crosses zero either, as where it only touches zero or breaks off. Give two ends closer \
                 around one crossing, where the function is below zero at one end and above it at the other."
            )));
        }
        return Err(why);
    };
    found
        .into_iter()
        .map(|(l, r)| Ok(crate::numeric::guarded((l + r) / 2., (r - l) / 2.)?))
        .collect()
}
fn root_answers(name: &str, roots: Vec<Q>) -> Result<Value> {
    if name == "zero" && roots.len() != 1 {
        return Err(bad("The interval must contain exactly one zero."));
    }
    if name == "zero" {
        Ok(Value::Rational(roots[0].clone()))
    } else {
        Ok(Value::List(
            roots.into_iter().map(Value::Rational).collect(),
        ))
    }
}

/// What sigma adds up to a letter or to no end, said with the term it was given and what to write instead.
fn unsummed(why: &str, f: &Value, var: char) -> DslError {
    let name = math_engine_core::symbols::show(var, false);
    let term = f.to_latex(None).unwrap_or_else(|| f.to_string());
    bad(&format!(
        "{why} sigma with a letter or \"inf\" for its last end adds up a polynomial in {name}, as {name} ^ 2, or a \
         geometric term, as 3 * pow(2, {name}), and {term} is neither. With a number for its last end it adds each \
         term: sigma(f, \"{name}\", 1, 10)."
    ))
}

/// A geometric sum is determined by its first term and its ratio. Keep
/// parameters fixed. An infinite sum requires a numeric convergence proof.
fn geometric(f: &Value, var: char, lo: i32, end: &Value, finite: bool) -> Result<Value> {
    let independent =
        |x: &Value| -> Result<bool> { Ok(!crate::formulas::variables(x)?.contains(&var)) };
    let (front, term, reciprocal) = match f {
        Value::Function(t) if (t.op == "*" || t.op == "/") && independent(&t.args[0])? => {
            (scalar(t.args[0].clone()), &t.args[1], t.op == "/")
        }
        Value::Function(t) if t.op == "*" && independent(&t.args[1])? => {
            (scalar(t.args[1].clone()), &t.args[0], false)
        }
        _ => (number(1), f, false),
    };
    let Value::Function(t) = term else {
        return Err(unsummed("Expected a geometric series.", f, var));
    };
    let ("^", [base, Value::Poly(index)]) = (t.op.as_str(), t.args.as_slice()) else {
        return Err(unsummed("Use a geometric series with an affine exponent.", f, var));
    };
    if index.var != var || index.degree() != Some(1) || !independent(base)? {
        return Err(bad(
            "The geometric ratio must be independent of the summation index.",
        ));
    }
    let step = integer(&Value::Rational(index.coeffs[1].clone()))?;
    let initial = integer(&Value::Rational(index.eval(&Q::from_i64(lo.into()))))?;
    if step.unsigned_abs() > 256 || initial.unsigned_abs() > 256 {
        return Err(bad("Geometric exponent out of range."));
    }
    let power = |n: i32| {
        let n = if reciprocal { -n } else { n };
        if base.is_real_number() {
            eval_binary(BinOp::Pow, base.clone(), number(n.into()))
        } else {
            binary("^", base.clone(), number(n.into()))
        }
    };
    let ratio = power(step)?;
    let first = binary("*", front, power(initial)?)?;
    if !finite {
        let Value::Rational(q) = ratio else {
            return Err(bad("An infinite series needs a known ratio."));
        };
        if q.abs() >= Q::one() {
            return Err(bad(
                "An infinite geometric series needs a ratio of magnitude below one.",
            ));
        }
        return binary("/", first, Value::Rational(Q::one() - q));
    }
    let Value::Poly(last) = end else {
        return Err(bad("Use a polynomial upper bound."));
    };
    if last.var == var || !last.coeffs.iter().all(Q::is_integer) {
        return Err(bad("Use an independent integer upper bound."));
    }
    let count = Value::Poly(last.add(&math_engine_core::Poly::constant(
        last.var,
        Q::from_i64(1 - i64::from(lo)),
    ))?);
    if ratio == number(1) {
        return binary("*", first, count);
    }
    let term = binary("^", ratio.clone(), count)?;
    let divisor = binary("-", ratio.clone(), number(1))?;
    if ratio.is_real_number() {
        let coefficient = binary("/", first, divisor)?;
        return binary("-", binary("*", coefficient.clone(), term)?, coefficient);
    }
    binary(
        "/",
        binary("-", binary("*", first.clone(), term)?, first)?,
        divisor,
    )
}
