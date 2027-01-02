//! Exact directed symbolic limits with real-domain certification.
//! Every one-sided or infinite limit tracks the approach direction (from above,
//! from below, identically constant, or unknown/oscillating) so domain
//! boundaries, vertical asymptotes, squeeze bounds, and indeterminate forms
//! are decided without numerical sampling.
use crate::analysis::{at, binary, formal_slope, infinity, unary, variable};
use crate::ast::BinOp;
use crate::classroom::number;
use crate::eval::{eval_binary, values_equal};
use crate::DslError;
use math_engine_core::{approx, Algebraic, Exact, Poly, Quotient, Rational as Q, Value};
use num_integer::Integer;
use num_traits::ToPrimitive;
use std::cmp::Ordering;
use std::collections::BTreeMap;
use crate::helpers::bad;
use crate::helpers::has_var;

fn is_pos(q: &Q) -> bool {
    !q.is_zero() && !q.is_negative()
}

type Result<T> = std::result::Result<T, DslError>;
const MAX_DEPTH: usize = 24;

fn unbounded(minus: bool) -> Value {
    Value::Text(if minus { "-∞" } else { "∞" }.into())
}

fn dne() -> Value {
    Value::Text("does not exist".into())
}

#[derive(Clone, Debug)]
enum Approach {
    PosInf,
    Right(Value),
    Left(Value),
}

impl Approach {
    fn is_pos_inf(&self) -> bool {
        matches!(self, Self::PosInf)
    }
    fn finite(&self) -> Option<(&Value, bool)> {
        match self {
            Self::Right(x) => Some((x, true)),
            Self::Left(x) => Some((x, false)),
            Self::PosInf => None,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Side {
    Exact,
    Above,
    Below,
    Unknown,
}

impl Side {
    fn flip(self) -> Self {
        match self {
            Self::Above => Self::Below,
            Self::Below => Self::Above,
            other => other,
        }
    }
    fn mul_sign(self, positive: bool) -> Self {
        if positive {
            self
        } else {
            self.flip()
        }
    }
    fn combine_same(self, other: Self) -> Self {
        match (self, other) {
            (Self::Exact, s) | (s, Self::Exact) => s,
            (Self::Above, Self::Above) => Self::Above,
            (Self::Below, Self::Below) => Self::Below,
            _ => Self::Unknown,
        }
    }
}

#[derive(Clone, Debug)]
enum Lim {
    Finite(Value, Side),
    PosInf,
    NegInf,
    BoundedOsc { lo: Q, hi: Q },
    UnboundedOsc,
}

impl Lim {
    fn neg(self) -> Result<Self> {
        Ok(match self {
            Self::Finite(v, s) => Self::Finite(unary("neg", v)?, s.flip()),
            Self::PosInf => Self::NegInf,
            Self::NegInf => Self::PosInf,
            Self::BoundedOsc { lo, hi } => Self::BoundedOsc { lo: -hi, hi: -lo },
            Self::UnboundedOsc => Self::UnboundedOsc,
        })
    }

    /// Strict sign on a deleted neighborhood along the germ, if certified.
    fn strict_sign(&self) -> Result<Option<Ordering>> {
        match self {
            Self::PosInf => Ok(Some(Ordering::Greater)),
            Self::NegInf => Ok(Some(Ordering::Less)),
            Self::Finite(v, s) => match approx::compare(v, &number(0))? {
                Ordering::Greater => Ok(Some(Ordering::Greater)),
                Ordering::Less => Ok(Some(Ordering::Less)),
                Ordering::Equal => Ok(match s {
                    Side::Above => Some(Ordering::Greater),
                    Side::Below => Some(Ordering::Less),
                    Side::Exact => Some(Ordering::Equal),
                    Side::Unknown => None,
                }),
            },
            Self::BoundedOsc { lo, hi } => {
                if is_pos(lo) {
                    Ok(Some(Ordering::Greater))
                } else if hi.is_negative() {
                    Ok(Some(Ordering::Less))
                } else {
                    Ok(None)
                }
            }
            Self::UnboundedOsc => Ok(None),
        }
    }

    fn is_zero(&self) -> Result<bool> {
        Ok(matches!(self, Self::Finite(v, _) if approx::compare(v, &number(0))?.is_eq()))
    }

    fn is_inf(&self) -> bool {
        matches!(self, Self::PosInf | Self::NegInf)
    }

    fn into_value(self) -> Value {
        match self {
            Self::Finite(v, _) => v,
            Self::PosInf => unbounded(false),
            Self::NegInf => unbounded(true),
            Self::BoundedOsc { .. } | Self::UnboundedOsc => dne(),
        }
    }
}

fn lim_equal(a: &Lim, b: &Lim) -> Result<bool> {
    Ok(match (a, b) {
        (Lim::PosInf, Lim::PosInf) | (Lim::NegInf, Lim::NegInf) => true,
        (Lim::Finite(x, _), Lim::Finite(y, _)) => values_equal(x, y)?,
        _ => false,
    })
}

/// Replace every occurrence of `var` in `expr` with `replacement`.
fn subst(expr: &Value, var: char, replacement: &Value, depth: usize) -> Result<Value> {
    if depth > 48 {
        return Err(bad("Expression too deeply nested for limit substitution."));
    }
    if !has_var(expr, var)? {
        return Ok(expr.clone());
    }
    match expr {
        Value::Poly(p) if p.var == var => {
            let mut acc = number(0);
            for c in p.coeffs.iter().rev() {
                acc = binary("+", binary("*", acc, replacement.clone())?, Value::Rational(c.clone()))?;
            }
            Ok(acc)
        }
        Value::Multi(_) | Value::Fraction(_) | Value::Algebraic(_) => {
            let mut map = BTreeMap::new();
            map.insert(math_engine_core::symbols::show(var, false), replacement.clone());
            // Build directly from Algebraic top/bottom so symbolic replacements stay exact.
            let alg = Algebraic::from_value(expr)?;
            let eval_terms = |t: &math_engine_core::Terms| -> Result<Value> {
                let mut sum = number(0);
                for deg in 0..=t.degree_in(var) {
                    let c = t.coefficient_in(var, deg);
                    if c.count() == 0 {
                        continue;
                    }
                    let mut term = c.leading().into_value();
                    if deg > 0 {
                        let pow = if deg == 1 {
                            replacement.clone()
                        } else {
                            binary("^", replacement.clone(), number(deg as i64))?
                        };
                        term = binary("*", term, pow)?;
                    }
                    sum = binary("+", sum, term)?;
                }
                Ok(sum)
            };
            let top = eval_terms(&alg.top)?;
            if alg.bottom.degree() == 0 {
                let bot = alg.bottom.leading().into_value();
                if bot == number(1) {
                    Ok(top)
                } else {
                    binary("/", top, bot)
                }
            } else {
                let bot = eval_terms(&alg.bottom)?;
                binary("/", top, bot)
            }
        }
        Value::Function(f) => {
            if f.args.len() == 1 {
                let a = subst(&f.args[0], var, replacement, depth + 1)?;
                unary(&f.op, a)
            } else if f.args.len() == 2 {
                let a = subst(&f.args[0], var, replacement, depth + 1)?;
                let b = subst(&f.args[1], var, replacement, depth + 1)?;
                if f.op == "log" {
                    crate::formulas::log(a, b)
                } else {
                    binary(&f.op, a, b)
                }
            } else {
                Err(bad("Unsupported function arity in limit."))
            }
        }
        _ => Ok(expr.clone()),
    }
}

/// Top-level entry point called by `analysis::limit`.
pub fn limit(f: &Value, x: &Value, side: Option<&Value>) -> Result<Value> {
    let f = &crate::analysis::roots_as_sizes(f);
    let var = variable(f)?;
    let direction = match side.map(crate::classroom::text).transpose()? {
        None => 0,
        Some("+" | "right") => 1,
        Some("-" | "left") => -1,
        _ => return Err(bad("A one-sided limit needs a left or right side.")),
    };
    let inf = infinity(x);
    if inf.is_none() && !x.is_real_number() {
        return Err(bad("Give a real number or infinity for the limit target."));
    }
    if inf.is_some() && direction != 0 {
        return Err(bad("Do not give a side at infinity."));
    }
    let Some(var) = var else {
        // Constant expression: verify it evaluates to a real number.
        let val = if f.is_real_number() {
            f.clone()
        } else {
            at(f, &number(0))?
        };
        if !val.is_real_number() {
            return Err(bad("Expected a real limit."));
        }
        return Ok(val);
    };
    if let Some(sign) = inf {
        let expr = if sign < 0 {
            let neg_var = Value::Poly(Poly::variable(var).neg());
            subst(f, var, &neg_var, 0)?
        } else {
            f.clone()
        };
        return Ok(directed_limit(&expr, var, &Approach::PosInf, 0)?.into_value());
    }
    if direction > 0 {
        return Ok(directed_limit(f, var, &Approach::Right(x.clone()), 0)?.into_value());
    }
    if direction < 0 {
        return Ok(directed_limit(f, var, &Approach::Left(x.clone()), 0)?.into_value());
    }
    // Two-sided finite limit: BOTH sides must lie in the real domain.
    let right = directed_limit(f, var, &Approach::Right(x.clone()), 0)?;
    let left = directed_limit(f, var, &Approach::Left(x.clone()), 0)?;
    if matches!(
        (&right, &left),
        (Lim::BoundedOsc { .. } | Lim::UnboundedOsc, _)
            | (_, Lim::BoundedOsc { .. } | Lim::UnboundedOsc)
    ) {
        return Ok(dne());
    }
    if lim_equal(&right, &left)? {
        Ok(right.into_value())
    } else {
        Ok(dne())
    }
}

/// `limit(f, "h", 0)`: the limit as the named letter nears a number or "inf", with every other letter left as it
/// is. With no other letter it is the limit as `limit(f, 0)` takes it. With others, f is one polynomial over another;
/// in lowest terms, a bottom that is not 0 where h is 0 gives the limit as the top over the bottom there, for each
/// value of the other letters where that bottom is not 0, as the difference quotient of 1/x comes to -1/x^2.
pub fn limit_in(args: &[Value]) -> Result<Value> {
    let name = crate::classroom::text(&args[1])?;
    let var = math_engine_core::symbols::one(name).ok_or_else(|| {
        bad(&format!(
            "limit names one letter that moves, and \"{name}\" is not one: limit(f, \"h\", 0) is what f comes to as h \
             nears 0."
        ))
    })?;
    let Some(target) = args.get(2) else {
        return Err(bad(&format!(
            "limit with a named letter takes where it goes next: limit(f, \"{name}\", 0)."
        )));
    };
    let side = args.get(3);
    let f = &args[0];
    let names = crate::formulas::variables(f)?;
    if !names.contains(&var) {
        if names.is_empty() {
            return limit(f, target, side);
        }
        // Nothing in f moves with the letter: it is its own limit, once the target and side are ones limit takes.
        limit(&number(0), target, side)?;
        return Ok(f.clone());
    }
    if names.len() == 1 {
        return limit(f, target, side);
    }
    limit(&number(0), target, side)?;
    let others = names
        .iter()
        .filter(|&&c| c != var)
        .map(|&c| math_engine_core::symbols::show(c, false))
        .collect::<Vec<_>>()
        .join(", ");
    let shown = math_engine_core::symbols::show(var, false);
    let left = if names.len() > 2 { "letters" } else { "a letter" };
    let not_rational = || {
        bad(&format!(
            "A limit in {shown} with {others} left as {left} is taken of one polynomial over another, as the \
             difference quotient (f.at(record(\"x\", x + h)) - f) / h of a polynomial or fraction f. Give {others} \
             a value first, or build f from polynomials."
        ))
    };
    let fraction = math_engine_core::Fraction::from_value(f).map_err(|_| not_rational())?;
    let common = fraction.top.gcd(&fraction.bottom)?;
    let top = fraction.top.exact_div(&common)?;
    let bottom = fraction.bottom.exact_div(&common)?;
    use math_engine_core::{Fraction, Sparse};
    let whole = |top: Sparse, bottom: Sparse, excluded: Vec<Sparse>| -> Result<Value> {
        let out = Fraction { top, bottom, excluded, degenerate: Vec::new() }
            .combine("*", Fraction::polynomial(Sparse::constant(Q::one())))?;
        Ok(out.into_value()?)
    };
    if let Some(sign) = infinity(target) {
        let (m, n) = (top.degree_in(var), bottom.degree_in(var));
        if m < n {
            return Ok(number(0));
        }
        if m == n {
            return whole(top.coefficient_in(var, m), bottom.coefficient_in(var, n), Vec::new());
        }
        let toward = if sign < 0 { "-inf" } else { "inf" };
        return Err(bad(&format!(
            "As {shown} goes to {toward} the top has the higher power of {shown}, so this grows without end, up or \
             down depending on {others}: it has no limit as one expression in {others}."
        )));
    }
    let Value::Rational(c) = target else {
        return Err(bad(&format!(
            "A limit in {shown} with {others} left as {left} is taken where {shown} nears a whole number or a \
             fraction, as limit(f, \"{shown}\", 0)."
        )));
    };
    let at = BTreeMap::from([(shown.clone(), Value::Rational(c.clone()))]);
    let bottom_there = bottom.substitute(&at)?;
    if bottom_there.term_count() == 0 {
        return Err(bad(&format!(
            "As {shown} nears {c} the bottom of this, in lowest terms, comes to 0 for every value of {others}, and \
             the top does not: it grows without end, so it has no limit as one expression in {others}."
        )));
    }
    let mut kept = Vec::new();
    for p in &fraction.excluded {
        let q = p.substitute(&at)?;
        if q.degree() > 0 {
            kept.push(q);
        }
    }
    whole(top.substitute(&at)?, bottom_there, kept)
}

/// A division by zero met in giving a letter its value, said with where and what to write instead: what the
/// expression comes to as the letter nears that number is its limit.
pub fn undefined_at(f: &Value, point: &Value, why: DslError) -> DslError {
    let zero = match &why {
        DslError::Math(math_engine_core::MathError::DivisionByZero) => true,
        DslError::Runtime(s) | DslError::Math(math_engine_core::MathError::DomainError(s)) => {
            s.to_lowercase().starts_with("division by zero")
        }
        _ => false,
    };
    if !zero {
        return why;
    }
    let names = crate::formulas::variables(f).unwrap_or_default();
    let (letter, value) = match point {
        Value::Record(map) if map.len() == 1 => {
            let (k, v) = map.iter().next().expect("one entry");
            match math_engine_core::symbols::one(k) {
                Some(c) => (c, v.clone()),
                None => return why,
            }
        }
        v if names.len() == 1 => (*names.iter().next().expect("one letter"), v.clone()),
        _ => return why,
    };
    if !value.is_real_number() {
        return why;
    }
    let shown = math_engine_core::symbols::show(letter, false);
    let call = if names.len() > 1 {
        format!("limit(f, \"{shown}\", {value})")
    } else {
        format!("limit(f, {value})")
    };
    bad(&format!(
        "division by zero: this has no value where {shown} = {value}, for it divides by 0 there. For what it comes \
         to as {shown} nears {value}, take the limit: {call}."
    ))
}

/// Replace `abs(u)` with `u` or `-u` wherever `u` has a certified strict sign along `approach`.
fn resolve_abs(f: &Value, var: char, approach: &Approach, depth: usize) -> Result<Value> {
    if depth > MAX_DEPTH {
        return Ok(f.clone());
    }
    let Value::Function(t) = f else {
        return Ok(f.clone());
    };
    if t.op == "abs" && t.args.len() == 1 {
        let inner = resolve_abs(&t.args[0], var, approach, depth + 1)?;
        if let Ok(lim) = eval_lim(&inner, var, approach, depth + 1) {
            match lim.strict_sign()? {
                Some(Ordering::Greater) | Some(Ordering::Equal) => return Ok(inner),
                Some(Ordering::Less) => return unary("neg", inner),
                None => {}
            }
        }
        return unary("abs", inner);
    }
    let mut changed = false;
    let mut new_args = Vec::with_capacity(t.args.len());
    for a in &t.args {
        let ra = resolve_abs(a, var, approach, depth + 1)?;
        if &ra != a {
            changed = true;
        }
        new_args.push(ra);
    }
    if !changed {
        return Ok(f.clone());
    }
    if new_args.len() == 1 {
        unary(&t.op, new_args.pop().unwrap())
    } else if t.op == "log" {
        crate::formulas::log(new_args[0].clone(), new_args[1].clone())
    } else {
        binary(&t.op, new_args[0].clone(), new_args[1].clone())
    }
}

/// Directed limit entry with `abs` resolution and constant-identity shortcut for oscillations.
fn directed_limit(f: &Value, var: char, approach: &Approach, depth: usize) -> Result<Lim> {
    if depth > MAX_DEPTH {
        return Err(bad("Limit exceeded maximum recursion depth."));
    }
    let resolved = resolve_abs(f, var, approach, depth)?;
    eval_lim(&resolved, var, approach, depth)
}

fn poly_lim(p: &Poly, approach: &Approach) -> Result<Lim> {
    if p.is_zero() {
        return Ok(Lim::Finite(number(0), Side::Exact));
    }
    let deg = p.degree().unwrap_or(0);
    if deg == 0 {
        return Ok(Lim::Finite(
            Value::Rational(p.coeffs[0].clone()),
            Side::Exact,
        ));
    }
    match approach {
        Approach::PosInf => {
            let lead = p.leading().ok_or_else(|| bad("No leading term."))?;
            Ok(if lead.is_negative() {
                Lim::NegInf
            } else {
                Lim::PosInf
            })
        }
        Approach::Right(x0) | Approach::Left(x0) => {
            let from_right = matches!(approach, Approach::Right(_));
            let val = at(&Value::Poly(p.clone()), x0)?;
            let mut cur = p.derivative();
            let mut order = 1usize;
            while !cur.is_zero() {
                let dval = at(&Value::Poly(cur.clone()), x0)?;
                let cmp = approx::compare(&dval, &number(0))?;
                if !cmp.is_eq() {
                    let pos = cmp.is_gt() ^ (!from_right && order % 2 == 1);
                    return Ok(Lim::Finite(
                        val,
                        if pos { Side::Above } else { Side::Below },
                    ));
                }
                order += 1;
                cur = cur.derivative();
            }
            Ok(Lim::Finite(val, Side::Exact))
        }
    }
}

/// A top that is not 0 over a polynomial bottom that is 0 where x goes grows without end, as quotient_lim finds for
/// whole-number coefficients; this is the same with a root or π among them, as πx/(x - 2) near 2. Just to the right
/// its sign is the top's times that of the bottom's first derivative that is not 0 there, and to the left it turns
/// over for each odd count of derivatives taken.
fn pole(top_value: &Value, bottom: &Value, var: char, x0: &Value, from_right: bool) -> Result<Lim> {
    let top_sign = approx::compare(top_value, &number(0))?;
    let mut derivative = bottom.clone();
    for order in 1..=64usize {
        derivative = formal_slope(&derivative, var)?;
        let sign = approx::compare(&at(&derivative, x0)?, &number(0))?;
        if !sign.is_eq() {
            let negative = (top_sign.is_lt() ^ sign.is_lt()) ^ (!from_right && order % 2 == 1);
            return Ok(if negative { Lim::NegInf } else { Lim::PosInf });
        }
    }
    Err(bad("Unsupported expression in limit."))
}

fn quotient_lim(q: &Quotient, approach: &Approach) -> Result<Lim> {
    if q.bottom.is_zero() {
        return Err(bad("The denominator vanishes identically."));
    }
    if q.top.is_zero() {
        return Ok(Lim::Finite(number(0), Side::Exact));
    }
    match approach {
        Approach::PosInf => {
            let a = q.top.degree().unwrap_or(0);
            let b = q.bottom.degree().unwrap_or(0);
            let top_lead = q.top.leading().ok_or_else(|| bad("No leading term."))?;
            let bot_lead = q.bottom.leading().ok_or_else(|| bad("No denominator."))?;
            let ratio = top_lead.checked_div(bot_lead)?;
            if a < b {
                let side = if is_pos(&ratio) {
                    Side::Above
                } else {
                    Side::Below
                };
                return Ok(Lim::Finite(number(0), side));
            }
            if a > b {
                return Ok(if ratio.is_negative() {
                    Lim::NegInf
                } else {
                    Lim::PosInf
                });
            }
            // Equal degrees: approach limit `ratio`; compute sign of q(x) - ratio.
            let diff = q.top.sub(&q.bottom.scale(&ratio))?;
            let side = if diff.is_zero() {
                Side::Exact
            } else {
                let diff_lead = diff.leading().ok_or_else(|| bad("No leading term."))?;
                if is_pos(diff_lead) == is_pos(bot_lead) {
                    Side::Above
                } else {
                    Side::Below
                }
            };
            Ok(Lim::Finite(Value::Rational(ratio), side))
        }
        Approach::Right(x0) | Approach::Left(x0) => {
            let from_right = matches!(approach, Approach::Right(_));
            // Compute vanishing order and leading nonzero derivative of top and bottom.
            let leading_deriv = |poly: &Poly| -> Result<(usize, Value)> {
                let mut cur = poly.clone();
                let mut k = 0usize;
                while !cur.is_zero() {
                    let v = at(&Value::Poly(cur.clone()), x0)?;
                    if !approx::compare(&v, &number(0))?.is_eq() {
                        return Ok((k, v));
                    }
                    k += 1;
                    cur = cur.derivative();
                }
                Err(bad("Polynomial vanishes identically."))
            };
            let (kt, vt) = leading_deriv(&q.top)?;
            let (kb, vb) = leading_deriv(&q.bottom)?;
            if kb > kt {
                // Pole of order (kb - kt)
                let order = kb - kt;
                let neg = (approx::compare(&vt, &number(0))?.is_lt()
                    ^ approx::compare(&vb, &number(0))?.is_lt())
                    ^ (!from_right && order % 2 == 1);
                return Ok(if neg { Lim::NegInf } else { Lim::PosInf });
            }
            if kt > kb {
                // Zero of order (kt - kb)
                let order = kt - kb;
                let pos = (approx::compare(&vt, &number(0))?.is_gt()
                    == approx::compare(&vb, &number(0))?.is_gt())
                    ^ (!from_right && order % 2 == 1);
                return Ok(Lim::Finite(
                    number(0),
                    if pos { Side::Above } else { Side::Below },
                ));
            }
            // kt == kb: finite nonzero limit vt / vb (since k! cancels in both!)
            let val = eval_binary(BinOp::Div, vt, vb)?;
            // Determine approach side from (top - val * bottom) / bottom.
            let num_val = Value::Poly(q.top.clone());
            let den_val = Value::Poly(q.bottom.clone());
            let diff_expr = binary("-", num_val, binary("*", val.clone(), den_val)?)?;
            let side = if let Ok(alg) = Algebraic::from_value(&diff_expr) {
                if alg.top.count() == 0 {
                    Side::Exact
                } else {
                    // Find first nonzero derivative of diff_expr at x0
                    let mut cur = diff_expr;
                    let mut kd = 0usize;
                    let mut found = Side::Unknown;
                    while kd <= 16 {
                        let dv = at(&cur, x0)?;
                        let cmp = approx::compare(&dv, &number(0))?;
                        if !cmp.is_eq() {
                            let order = kd.saturating_sub(kb);
                            let vb_gt = approx::compare(&at(&Value::Poly(q.bottom.clone()), x0)?, &number(0))
                                .ok()
                                .filter(|o| !o.is_eq())
                                .map(|o| o.is_gt());
                            if let Some(b_pos) = vb_gt {
                                let pos = (cmp.is_gt() == b_pos) ^ (!from_right && order % 2 == 1);
                                found = if pos { Side::Above } else { Side::Below };
                            }
                            break;
                        }
                        kd += 1;
                        cur = formal_slope(&cur, q.top.var)?;
                    }
                    found
                }
            } else {
                Side::Unknown
            };
            Ok(Lim::Finite(val, side))
        }
    }
}

// ---------- Exact Hardy-Scale Asymptotics at +∞ ----------
// Represents `lead * exp(exp_rate * x) * x^x_pow * (ln x)^log_pow * (1 + o(1))` as x -> +∞.
#[derive(Clone, Debug)]
struct Asymp {
    exp_rate: Exact,
    x_pow: Q,
    log_pow: Q,
    lead: Exact, // always nonzero
}

impl Asymp {
    fn cmp_scale(&self, other: &Self) -> Result<Ordering> {
        let er = self.exp_rate.add(&other.exp_rate.neg())?.sign()?;
        if !er.is_eq() {
            return Ok(er);
        }
        let xp = self.x_pow.cmp(&other.x_pow);
        if !xp.is_eq() {
            return Ok(xp);
        }
        Ok(self.log_pow.cmp(&other.log_pow))
    }

    fn into_lim(self) -> Result<Lim> {
        let lead_sign = self.lead.sign()?;
        let er = self.exp_rate.sign()?;
        if er.is_gt() {
            return Ok(if lead_sign.is_gt() {
                Lim::PosInf
            } else {
                Lim::NegInf
            });
        }
        if er.is_lt() {
            return Ok(Lim::Finite(
                number(0),
                if lead_sign.is_gt() {
                    Side::Above
                } else {
                    Side::Below
                },
            ));
        }
        if is_pos(&self.x_pow) {
            return Ok(if lead_sign.is_gt() {
                Lim::PosInf
            } else {
                Lim::NegInf
            });
        }
        if self.x_pow.is_negative() {
            return Ok(Lim::Finite(
                number(0),
                if lead_sign.is_gt() {
                    Side::Above
                } else {
                    Side::Below
                },
            ));
        }
        if is_pos(&self.log_pow) {
            return Ok(if lead_sign.is_gt() {
                Lim::PosInf
            } else {
                Lim::NegInf
            });
        }
        if self.log_pow.is_negative() {
            return Ok(Lim::Finite(
                number(0),
                if lead_sign.is_gt() {
                    Side::Above
                } else {
                    Side::Below
                },
            ));
        }
        Ok(Lim::Finite(self.lead.into_value(), Side::Unknown))
    }
}

fn exact_zero() -> Exact {
    Exact::rational(Q::zero())
}

/// Extract exact dominant Hardy-scale term at `x -> +∞`, strictly certifying
/// real-domain positivity for `ln`, even roots, and variable exponents.
fn asymp_pos_inf(f: &Value, var: char, depth: usize) -> Result<Option<Asymp>> {
    if depth > MAX_DEPTH {
        return Ok(None);
    }
    if !has_var(f, var)? {
        let v = if f.is_real_number() {
            f.clone()
        } else {
            at(f, &number(0))?
        };
        if !v.is_real_number() {
            return Err(bad("Expected a real constant."));
        }
        let ex = Exact::from_value(&v)?;
        if ex.sign()?.is_eq() {
            return Ok(None);
        }
        return Ok(Some(Asymp {
            exp_rate: exact_zero(),
            x_pow: Q::zero(),
            log_pow: Q::zero(),
            lead: ex,
        }));
    }
    match f {
        Value::Poly(p) if p.var == var => {
            if p.is_zero() {
                return Ok(None);
            }
            let deg = p.degree().unwrap_or(0) as i64;
            let lead = Exact::rational(p.leading().ok_or_else(|| bad("No leading term."))?.clone());
            Ok(Some(Asymp {
                exp_rate: exact_zero(),
                x_pow: Q::from_i64(deg),
                log_pow: Q::zero(),
                lead,
            }))
        }
        Value::Multi(_) | Value::Fraction(_) | Value::Algebraic(_) => {
            let alg = Algebraic::from_value(f)?;
            let lead_terms = |t: &math_engine_core::Terms| -> Result<Option<(i64, Exact)>> {
                if t.count() == 0 {
                    return Ok(None);
                }
                let deg = t.degree_in(var);
                let coeff = t.coefficient_in(var, deg);
                if coeff.degree() > 0 {
                    return Ok(None);
                }
                let ex = coeff.leading();
                if ex.sign()?.is_eq() {
                    return Ok(None);
                }
                Ok(Some((deg as i64, ex)))
            };
            let Some((dt, lt)) = lead_terms(&alg.top)? else {
                return Ok(None);
            };
            let Some((db, lb)) = lead_terms(&alg.bottom)? else {
                return Err(bad("Denominator vanishes identically."));
            };
            Ok(Some(Asymp {
                exp_rate: exact_zero(),
                x_pow: Q::from_i64(dt - db),
                log_pow: Q::zero(),
                lead: lt.div(&lb)?,
            }))
        }
        Value::Function(t) => match (t.op.as_str(), t.args.as_slice()) {
            ("neg", [a]) => Ok(asymp_pos_inf(a, var, depth + 1)?.map(|mut x| {
                x.lead = x.lead.neg();
                x
            })),
            ("+" | "-", [a, b]) => {
                let la = asymp_pos_inf(a, var, depth + 1)?;
                let lb = asymp_pos_inf(b, var, depth + 1)?;
                let (Some(mut x), Some(mut y)) = (la, lb) else {
                    return Ok(None);
                };
                if t.op == "-" {
                    y.lead = y.lead.neg();
                }
                match x.cmp_scale(&y)? {
                    Ordering::Greater => Ok(Some(x)),
                    Ordering::Less => Ok(Some(y)),
                    Ordering::Equal => {
                        let sum = x.lead.add(&y.lead)?;
                        if sum.sign()?.is_eq() {
                            // Leading terms cancelled! Caller must use algebraic/conjugate rewrite.
                            Ok(None)
                        } else {
                            x.lead = sum;
                            Ok(Some(x))
                        }
                    }
                }
            }
            ("*", [a, b]) => {
                let (Some(x), Some(y)) = (
                    asymp_pos_inf(a, var, depth + 1)?,
                    asymp_pos_inf(b, var, depth + 1)?,
                ) else {
                    return Ok(None);
                };
                Ok(Some(Asymp {
                    exp_rate: x.exp_rate.add(&y.exp_rate)?,
                    x_pow: x.x_pow + y.x_pow,
                    log_pow: x.log_pow + y.log_pow,
                    lead: x.lead.mul(&y.lead)?,
                }))
            }
            ("/", [a, b]) => {
                let (Some(x), Some(y)) = (
                    asymp_pos_inf(a, var, depth + 1)?,
                    asymp_pos_inf(b, var, depth + 1)?,
                ) else {
                    return Ok(None);
                };
                Ok(Some(Asymp {
                    exp_rate: x.exp_rate.add(&y.exp_rate.neg())?,
                    x_pow: x.x_pow - y.x_pow,
                    log_pow: x.log_pow - y.log_pow,
                    lead: x.lead.div(&y.lead)?,
                }))
            }
            ("exp", [u]) => {
                // Support exp(a*x + b) cleanly, including Function("neg", ...).
                fn affine_of(v: &Value, var: char) -> Result<Option<(Exact, Exact)>> {
                    if let Ok(alg) = Algebraic::from_value(v) {
                        if alg.bottom.degree() == 0 && alg.top.degree() <= 1 {
                            let b_val = alg.bottom.leading();
                            let rate = alg.top.coefficient_in(var, 1).leading().div(&b_val)?;
                            let shift = alg.top.coefficient_in(var, 0).leading().div(&b_val)?;
                            return Ok(Some((rate, shift)));
                        }
                    }
                    if let Value::Function(ft) = v {
                        match (ft.op.as_str(), ft.args.as_slice()) {
                            ("neg", [a]) => {
                                return Ok(affine_of(a, var)?.map(|(r, s)| (r.neg(), s.neg())));
                            }
                            ("*", [a, b]) => {
                                if let (Some((ra, sa)), Some((rb, sb))) =
                                    (affine_of(a, var)?, affine_of(b, var)?)
                                {
                                    if ra.is_zero() {
                                        return Ok(Some((rb.mul(&sa)?, sb.mul(&sa)?)));
                                    }
                                    if rb.is_zero() {
                                        return Ok(Some((ra.mul(&sb)?, sa.mul(&sb)?)));
                                    }
                                }
                            }
                            ("+" | "-", [a, b]) => {
                                if let (Some((ra, sa)), Some((mut rb, mut sb))) =
                                    (affine_of(a, var)?, affine_of(b, var)?)
                                {
                                    if ft.op == "-" {
                                        rb = rb.neg();
                                        sb = sb.neg();
                                    }
                                    return Ok(Some((ra.add(&rb)?, sa.add(&sb)?)));
                                }
                            }
                            _ => {}
                        }
                    }
                    Ok(None)
                }
                if let Some((rate, shift)) = affine_of(u, var)? {
                    let lead = if shift.is_zero() {
                        Exact::rational(Q::one())
                    } else {
                        shift.exp()?
                    };
                    return Ok(Some(Asymp {
                        exp_rate: rate,
                        x_pow: Q::zero(),
                        log_pow: Q::zero(),
                        lead,
                    }));
                }
                // Check if u -> finite constant L or 0, then exp(u) ~ exp(L).
                if let Some(au) = asymp_pos_inf(u, var, depth + 1)? {
                    if au.exp_rate.is_zero() && au.x_pow.is_zero() && au.log_pow.is_zero() {
                        return Ok(Some(Asymp {
                            exp_rate: exact_zero(),
                            x_pow: Q::zero(),
                            log_pow: Q::zero(),
                            lead: au.lead.exp()?,
                        }));
                    }
                    if au.exp_rate.is_zero() && au.x_pow.is_negative() {
                        return Ok(Some(Asymp {
                            exp_rate: exact_zero(),
                            x_pow: Q::zero(),
                            log_pow: Q::zero(),
                            lead: Exact::rational(Q::one()),
                        }));
                    }
                }
                Ok(None)
            }
            ("ln", [u]) => {
                let Some(au) = asymp_pos_inf(u, var, depth + 1)? else {
                    return Ok(None);
                };
                if !au.lead.sign()?.is_gt() {
                    return Err(bad("Logarithm argument is not positive as x approaches infinity."));
                }
                if !au.exp_rate.is_zero() {
                    return Ok(Some(Asymp {
                        exp_rate: exact_zero(),
                        x_pow: Q::one(),
                        log_pow: Q::zero(),
                        lead: au.exp_rate,
                    }));
                }
                if !au.x_pow.is_zero() {
                    return Ok(Some(Asymp {
                        exp_rate: exact_zero(),
                        x_pow: Q::zero(),
                        log_pow: Q::one(),
                        lead: Exact::rational(au.x_pow),
                    }));
                }
                if au.log_pow.is_zero() {
                    let v = au.lead.ln()?;
                    if v.sign()?.is_eq() {
                        return Ok(None);
                    }
                    return Ok(Some(Asymp {
                        exp_rate: exact_zero(),
                        x_pow: Q::zero(),
                        log_pow: Q::zero(),
                        lead: v,
                    }));
                }
                Ok(None)
            }
            ("log", [u, base]) => {
                if has_var(base, var)? {
                    return Ok(None);
                }
                let lb = Exact::from_value(&at(base, &number(0))?)?.ln()?;
                if lb.is_zero() {
                    return Err(bad("A logarithm cannot have base one."));
                }
                let Some(mut au) = asymp_pos_inf(&unary("ln", u.clone())?, var, depth + 1)? else {
                    return Ok(None);
                };
                au.lead = au.lead.div(&lb)?;
                Ok(Some(au))
            }
            ("sqrt", [u]) => {
                let Some(au) = asymp_pos_inf(u, var, depth + 1)? else {
                    return Ok(None);
                };
                if !au.lead.sign()?.is_gt() {
                    return Err(bad("Even root argument is negative as x approaches infinity."));
                }
                let half = Q::from_ratio(1, 2)?;
                Ok(Some(Asymp {
                    exp_rate: au.exp_rate.div(&Exact::rational(Q::from_i64(2)))?,
                    x_pow: au.x_pow * half.clone(),
                    log_pow: au.log_pow * half,
                    lead: au.lead.root(2)?,
                }))
            }
            ("^", [base, exp]) => {
                if let Some(q) = exp.as_rational() {
                    let Some(ab) = asymp_pos_inf(base, var, depth + 1)? else {
                        return Ok(None);
                    };
                    if q.is_zero() {
                        return Ok(Some(Asymp {
                            exp_rate: exact_zero(),
                            x_pow: Q::zero(),
                            log_pow: Q::zero(),
                            lead: Exact::rational(Q::one()),
                        }));
                    }
                    let denom = q.denom().to_u32().ok_or_else(|| bad("Exponent out of range."))?;
                    let numer = q.numer().to_i32().ok_or_else(|| bad("Exponent out of range."))?;
                    if denom % 2 == 0 && !ab.lead.sign()?.is_gt() {
                        return Err(bad("Even root argument is negative as x approaches infinity."));
                    }
                    let lead = ab.lead.root(denom)?.pow(numer)?;
                    return Ok(Some(Asymp {
                        exp_rate: ab.exp_rate.mul(&Exact::rational(q.clone()))?,
                        x_pow: ab.x_pow * q.clone(),
                        log_pow: ab.log_pow * q.clone(),
                        lead,
                    }));
                }
                if !has_var(base, var)? {
                    let b_val = at(base, &number(0))?;
                    let b_ex = Exact::from_value(&b_val)?;
                    if !b_ex.sign()?.is_gt() {
                        return Err(bad("Variable exponent requires a positive base."));
                    }
                    let rewritten = unary("exp", binary("*", exp.clone(), b_ex.ln()?.into_value())?)?;
                    return asymp_pos_inf(&rewritten, var, depth + 1);
                }
                Ok(None)
            }
            _ => Ok(None),
        },
        _ => Ok(None),
    }
}

/// Certify `f` is smooth (differentiable and non-oscillating) on a deleted
/// half-neighborhood along `approach` so L'Hôpital's rule is sound.
fn smooth_on_germ(f: &Value, var: char, approach: &Approach, depth: usize) -> Result<bool> {
    if depth > MAX_DEPTH {
        return Ok(false);
    }
    if !has_var(f, var)? {
        return Ok(at(f, &number(0)).is_ok_and(|v| v.is_real_number()));
    }
    match f {
        Value::Poly(_) | Value::Multi(_) => Ok(true),
        Value::Fraction(_) | Value::Algebraic(_) => {
            let alg = Algebraic::from_value(f)?;
            if alg.bottom.count() == 0 {
                return Ok(false);
            }
            // Nonzero rational polynomial has isolated zeros, hence nonzero on deleted germ.
            Ok(true)
        }
        Value::Function(t) => {
            for g in &t.positive {
                if !smooth_on_germ(g, var, approach, depth + 1)? {
                    return Ok(false);
                }
                if eval_lim(g, var, approach, depth + 1)
                    .ok()
                    .and_then(|l| l.strict_sign().ok().flatten())
                    != Some(Ordering::Greater)
                {
                    return Ok(false);
                }
            }
            match (t.op.as_str(), t.args.as_slice()) {
                ("identity", [u]) => smooth_on_germ(u, var, approach, depth + 1),
                ("neg" | "exp" | "atan", [u]) => smooth_on_germ(u, var, approach, depth + 1),
            ("sin" | "cos", [u]) => {
                if !smooth_on_germ(u, var, approach, depth + 1)? {
                    return Ok(false);
                }
                // Never apply L'Hopital to oscillating trig arguments (Boas counterexample!).
                Ok(matches!(eval_lim(u, var, approach, depth + 1), Ok(Lim::Finite(..))))
            }
            ("tan", [u]) => {
                if !smooth_on_germ(u, var, approach, depth + 1)? {
                    return Ok(false);
                }
                if let Ok(Lim::Finite(v, _)) = eval_lim(u, var, approach, depth + 1) {
                    let c = unary("cos", v)?;
                    Ok(!approx::compare(&c, &number(0))?.is_eq())
                } else {
                    Ok(false)
                }
            }
            ("cot", [u]) => {
                if !smooth_on_germ(u, var, approach, depth + 1)? {
                    return Ok(false);
                }
                if let Ok(Lim::Finite(v, _)) = eval_lim(u, var, approach, depth + 1) {
                    let s = unary("sin", v)?;
                    Ok(!approx::compare(&s, &number(0))?.is_eq())
                } else {
                    Ok(false)
                }
            }
            ("sec", [u]) => smooth_on_germ(&unary("tan", u.clone())?, var, approach, depth + 1),
            ("csc", [u]) => smooth_on_germ(&unary("cot", u.clone())?, var, approach, depth + 1),
            ("ln", [u]) => {
                if !smooth_on_germ(u, var, approach, depth + 1)? {
                    return Ok(false);
                }
                Ok(eval_lim(u, var, approach, depth + 1)
                    .ok()
                    .and_then(|l| l.strict_sign().ok().flatten())
                    == Some(Ordering::Greater))
            }
            ("log", [u, b]) => {
                if has_var(b, var)? {
                    return Ok(false);
                }
                smooth_on_germ(&unary("ln", u.clone())?, var, approach, depth + 1)
            }
            ("sqrt", [u]) => {
                if !smooth_on_germ(u, var, approach, depth + 1)? {
                    return Ok(false);
                }
                Ok(eval_lim(u, var, approach, depth + 1)
                    .ok()
                    .and_then(|l| l.strict_sign().ok().flatten())
                    == Some(Ordering::Greater))
            }
            ("asin" | "acos", [u]) => {
                if !smooth_on_germ(u, var, approach, depth + 1)? {
                    return Ok(false);
                }
                match eval_lim(u, var, approach, depth + 1) {
                    Ok(Lim::Finite(v, s)) => {
                        let gt_neg1 = approx::compare(&v, &number(-1))?;
                        let lt_pos1 = approx::compare(&v, &number(1))?;
                        Ok((gt_neg1.is_gt() || (gt_neg1.is_eq() && s == Side::Above))
                            && (lt_pos1.is_lt() || (lt_pos1.is_eq() && s == Side::Below)))
                    }
                    _ => Ok(false),
                }
            }
            ("+" | "-" | "*", [a, b]) => Ok(smooth_on_germ(a, var, approach, depth + 1)?
                && smooth_on_germ(b, var, approach, depth + 1)?),
            ("/", [a, b]) => {
                if !smooth_on_germ(a, var, approach, depth + 1)?
                    || !smooth_on_germ(b, var, approach, depth + 1)?
                {
                    return Ok(false);
                }
                Ok(eval_lim(b, var, approach, depth + 1)
                    .ok()
                    .and_then(|l| l.strict_sign().ok().flatten())
                    .is_some_and(|o| !o.is_eq()))
            }
            ("^", [base, exp]) => {
                if let Some(q) = exp.as_rational() {
                    if !smooth_on_germ(base, var, approach, depth + 1)? {
                        return Ok(false);
                    }
                    if q.is_integer() && !q.is_negative() {
                        return Ok(true);
                    }
                    let sign = eval_lim(base, var, approach, depth + 1)
                        .ok()
                        .and_then(|l| l.strict_sign().ok().flatten());
                    if q.denom().is_even() {
                        return Ok(sign == Some(Ordering::Greater));
                    }
                    return Ok(sign.is_some_and(|o| !o.is_eq()));
                }
                Ok(smooth_on_germ(base, var, approach, depth + 1)?
                    && smooth_on_germ(exp, var, approach, depth + 1)?
                    && eval_lim(base, var, approach, depth + 1)
                        .ok()
                        .and_then(|l| l.strict_sign().ok().flatten())
                        == Some(Ordering::Greater))
            }
            _ => Ok(false),
            }
        }
        _ => Ok(false),
    }
}

/// Apply exact L'Hôpital's rule up to `max_steps` times on a `0/0` or `∞/∞` quotient.
fn lhopital(a: &Value, b: &Value, var: char, approach: &Approach, depth: usize) -> Result<Lim> {
    if depth + 2 > MAX_DEPTH {
        return Err(bad("Could not resolve the indeterminate limit."));
    }
    if !smooth_on_germ(a, var, approach, depth + 1)? || !smooth_on_germ(b, var, approach, depth + 1)?
    {
        return Err(bad("Cannot certify differentiability at the limit."));
    }
    let da = formal_slope(a, var)?;
    let db = formal_slope(b, var)?;
    // Guard against identically zero denominator derivative.
    if !has_var(&db, var)? && approx::compare(&at(&db, &number(0))?, &number(0))?.is_eq() {
        return Err(bad("Denominator derivative vanishes identically."));
    }
    let ratio = binary("/", da, db)?;
    let result = directed_limit(&ratio, var, approach, depth + 1)?;
    // L'Hopital only certifies a limit when the differentiated ratio has a limit (finite or ±∞).
    if matches!(result, Lim::BoundedOsc { .. } | Lim::UnboundedOsc) {
        return Err(bad("L'Hopital ratio oscillates; cannot certify limit."));
    }
    Ok(result)
}

fn eval_unary_lim(op: &str, u: &Value, var: char, approach: &Approach, depth: usize) -> Result<Lim> {
    let inner = eval_lim(u, var, approach, depth + 1)?;
    match op {
        "neg" => inner.neg(),
        "abs" => match inner {
            Lim::PosInf | Lim::NegInf => Ok(Lim::PosInf),
            Lim::Finite(v, s) => match approx::compare(&v, &number(0))? {
                Ordering::Greater => Ok(Lim::Finite(v, s)),
                Ordering::Less => Ok(Lim::Finite(unary("neg", v)?, s.flip())),
                Ordering::Equal => Ok(Lim::Finite(
                    number(0),
                    match s {
                        Side::Exact => Side::Exact,
                        Side::Above | Side::Below => Side::Above,
                        Side::Unknown => Side::Unknown,
                    },
                )),
            },
            Lim::BoundedOsc { lo, hi } => {
                if lo >= Q::zero() {
                    Ok(Lim::BoundedOsc { lo, hi })
                } else if hi <= Q::zero() {
                    Ok(Lim::BoundedOsc { lo: -hi, hi: -lo })
                } else {
                    Ok(Lim::BoundedOsc {
                        lo: Q::zero(),
                        hi: (-lo).max(hi),
                    })
                }
            }
            Lim::UnboundedOsc => Err(bad("Cannot determine limit of absolute value of unbounded oscillation.")),
        },
        "exp" => match inner {
            Lim::PosInf => Ok(Lim::PosInf),
            Lim::NegInf => Ok(Lim::Finite(number(0), Side::Above)),
            Lim::Finite(v, s) => Ok(Lim::Finite(unary("exp", v)?, s)),
            Lim::BoundedOsc { lo, hi } => {
                // Conservative exact positive rational bounds for exp([lo, hi]).
                if lo >= Q::from_i64(-1) && hi <= Q::from_i64(1) {
                    Ok(Lim::BoundedOsc {
                        lo: Q::from_ratio(1, 3)?,
                        hi: Q::from_i64(3),
                    })
                } else {
                    Err(bad("Cannot bound exponential of this oscillation."))
                }
            }
            Lim::UnboundedOsc => Err(bad("Cannot determine exponential of unbounded oscillation.")),
        },
        "ln" => match inner {
            Lim::PosInf => Ok(Lim::PosInf),
            Lim::Finite(v, s) => match approx::compare(&v, &number(0))? {
                Ordering::Greater => Ok(Lim::Finite(unary("ln", v)?, s)),
                Ordering::Equal if s == Side::Above => Ok(Lim::NegInf),
                _ => Err(bad("Logarithm argument is not strictly positive near the limit.")),
            },
            _ => Err(bad("Logarithm argument is not strictly positive near the limit.")),
        },
        "sqrt" => eval_root_lim(inner, 2),
        "atan" => {
            let half_pi = eval_binary(BinOp::Div, Value::Pi(math_engine_core::PiExpr::pi()), number(2))?;
            match inner {
                Lim::PosInf => Ok(Lim::Finite(half_pi, Side::Below)),
                Lim::NegInf => Ok(Lim::Finite(unary("neg", half_pi)?, Side::Above)),
                Lim::Finite(v, s) => Ok(Lim::Finite(unary("atan", v)?, s)),
                Lim::BoundedOsc { .. } => Ok(Lim::BoundedOsc {
                    lo: Q::from_i64(-2),
                    hi: Q::from_i64(2),
                }),
                Lim::UnboundedOsc => Ok(Lim::BoundedOsc {
                    lo: Q::from_i64(-2),
                    hi: Q::from_i64(2),
                }),
            }
        }
        "asin" | "acos" => match inner {
            Lim::Finite(v, s) => {
                let cmp_lo = approx::compare(&v, &number(-1))?;
                let cmp_hi = approx::compare(&v, &number(1))?;
                if cmp_lo.is_lt() || cmp_hi.is_gt() {
                    return Err(bad("Inverse trigonometric argument outside [-1, 1]."));
                }
                if cmp_lo.is_eq() && !matches!(s, Side::Above | Side::Exact) {
                    return Err(bad("Inverse trigonometric argument leaves [-1, 1] on this side."));
                }
                if cmp_hi.is_eq() && !matches!(s, Side::Below | Side::Exact) {
                    return Err(bad("Inverse trigonometric argument leaves [-1, 1] on this side."));
                }
                let out_side = if op == "acos" { s.flip() } else { s };
                Ok(Lim::Finite(unary(op, v)?, out_side))
            }
            _ => Err(bad("Inverse trigonometric argument outside [-1, 1].")),
        },
        "sin" | "cos" => match inner {
            Lim::PosInf | Lim::NegInf => Ok(Lim::BoundedOsc {
                lo: Q::from_i64(-1),
                hi: Q::from_i64(1),
            }),
            Lim::Finite(v, s) => {
                let val = unary(op, v.clone())?;
                let out_side = match s {
                    Side::Exact => Side::Exact,
                    Side::Unknown => Side::Unknown,
                    Side::Above | Side::Below => {
                        let d1 = if op == "sin" {
                            unary("cos", v.clone())?
                        } else {
                            unary("neg", unary("sin", v.clone())?)?
                        };
                        match approx::compare(&d1, &number(0))? {
                            Ordering::Greater => s,
                            Ordering::Less => s.flip(),
                            Ordering::Equal => {
                                // Second derivative is -val; nonzero whenever d1 == 0.
                                let d2 = unary("neg", val.clone())?;
                                match approx::compare(&d2, &number(0))? {
                                    Ordering::Greater => Side::Above,
                                    Ordering::Less => Side::Below,
                                    Ordering::Equal => Side::Unknown,
                                }
                            }
                        }
                    }
                };
                Ok(Lim::Finite(val, out_side))
            }
            Lim::BoundedOsc { .. } | Lim::UnboundedOsc => {
                Err(bad("Cannot certify oscillation of composite trigonometric function."))
            }
        },
        "tan" => eval_lim(
            &binary("/", unary("sin", u.clone())?, unary("cos", u.clone())?)?,
            var,
            approach,
            depth + 1,
        ),
        "cot" => eval_lim(
            &binary("/", unary("cos", u.clone())?, unary("sin", u.clone())?)?,
            var,
            approach,
            depth + 1,
        ),
        "sec" => eval_lim(
            &binary("/", number(1), unary("cos", u.clone())?)?,
            var,
            approach,
            depth + 1,
        ),
        "csc" => eval_lim(
            &binary("/", number(1), unary("sin", u.clone())?)?,
            var,
            approach,
            depth + 1,
        ),
        _ => Err(bad("Unsupported function in limit.")),
    }
}

fn eval_root_lim(inner: Lim, n: u32) -> Result<Lim> {
    let even = n % 2 == 0;
    match inner {
        Lim::PosInf => Ok(Lim::PosInf),
        Lim::NegInf if !even => Ok(Lim::NegInf),
        Lim::Finite(v, s) => match approx::compare(&v, &number(0))? {
            Ordering::Greater => Ok(Lim::Finite(Exact::from_value(&v)?.root(n)?.into_value(), s)),
            Ordering::Less if !even => {
                Ok(Lim::Finite(Exact::from_value(&v)?.root(n)?.into_value(), s))
            }
            Ordering::Equal => {
                if even && !matches!(s, Side::Above | Side::Exact) {
                    return Err(bad("Even root argument is not nonnegative near the limit."));
                }
                Ok(Lim::Finite(number(0), s))
            }
            _ => Err(bad("Even root argument is negative near the limit.")),
        },
        _ => Err(bad("Root argument does not stay in the real domain near the limit.")),
    }
}

fn eval_pow_lim(base: &Value, exp: &Value, var: char, approach: &Approach, depth: usize) -> Result<Lim> {
    if let Some(q) = exp.as_rational() {
        let lb = eval_lim(base, var, approach, depth + 1)?;
        if q.is_zero() {
            if lb.strict_sign()?.is_none_or(|o| o.is_eq()) {
                return Err(bad("0 to the power 0 is undefined near the limit."));
            }
            return Ok(Lim::Finite(number(1), Side::Exact));
        }
        let denom = q.denom().to_u32().ok_or_else(|| bad("Exponent out of range."))?;
        let numer = q.numer().to_i32().ok_or_else(|| bad("Exponent out of range."))?;
        // Evaluate root first, then integer power.
        let rooted = if denom == 1 { lb } else { eval_root_lim(lb, denom)? };
        return eval_int_pow_lim(rooted, numer);
    }
    // Variable or irrational exponent: base MUST be strictly positive on the germ.
    let lb = eval_lim(base, var, approach, depth + 1)?;
    if lb.strict_sign()? != Some(Ordering::Greater) {
        return Err(bad("A power with a variable exponent needs a positive base near the limit."));
    }
    let _le = eval_lim(exp, var, approach, depth + 1)?;
    let prod = binary("*", exp.clone(), unary("ln", base.clone())?)?;
    let p_lim = directed_limit(&prod, var, approach, depth + 1)?;
    match p_lim {
        Lim::PosInf => Ok(Lim::PosInf),
        Lim::NegInf => Ok(Lim::Finite(number(0), Side::Above)),
        Lim::Finite(v, s) => Ok(Lim::Finite(unary("exp", v)?, s)),
        _ => Err(bad("Cannot resolve oscillating exponent in limit.")),
    }
}

fn eval_int_pow_lim(base: Lim, n: i32) -> Result<Lim> {
    if n == 0 {
        return Ok(Lim::Finite(number(1), Side::Exact));
    }
    if n < 0 {
        let pos = eval_int_pow_lim(base, -n)?;
        return eval_recip_lim(pos);
    }
    let even = n % 2 == 0;
    match base {
        Lim::PosInf => Ok(Lim::PosInf),
        Lim::NegInf => Ok(if even { Lim::PosInf } else { Lim::NegInf }),
        Lim::Finite(v, s) => {
            let val = eval_binary(BinOp::Pow, v.clone(), number(n.into()))?;
            let cmp = approx::compare(&v, &number(0))?;
            let out_side = match (cmp, s) {
                (_, Side::Exact) => Side::Exact,
                (_, Side::Unknown) => Side::Unknown,
                (Ordering::Greater, s) => s,
                (Ordering::Less, s) => if even { s.flip() } else { s },
                (Ordering::Equal, Side::Above) => Side::Above,
                (Ordering::Equal, Side::Below) => if even { Side::Above } else { Side::Below },
            };
            Ok(Lim::Finite(val, out_side))
        }
        Lim::BoundedOsc { lo, hi } => {
            let p = |q: &Q| q.pow_i32(n);
            if even {
                if lo >= Q::zero() {
                    Ok(Lim::BoundedOsc { lo: p(&lo)?, hi: p(&hi)? })
                } else if hi <= Q::zero() {
                    Ok(Lim::BoundedOsc { lo: p(&hi)?, hi: p(&lo)? })
                } else {
                    Ok(Lim::BoundedOsc {
                        lo: Q::zero(),
                        hi: p(&lo)?.max(p(&hi)?),
                    })
                }
            } else {
                Ok(Lim::BoundedOsc { lo: p(&lo)?, hi: p(&hi)? })
            }
        }
        Lim::UnboundedOsc => Ok(if even {
            return Err(bad("Cannot certify limit of even power of unbounded oscillation."));
        } else {
            Lim::UnboundedOsc
        }),
    }
}

fn eval_recip_lim(x: Lim) -> Result<Lim> {
    match x {
        Lim::PosInf => Ok(Lim::Finite(number(0), Side::Above)),
        Lim::NegInf => Ok(Lim::Finite(number(0), Side::Below)),
        Lim::Finite(v, s) => match approx::compare(&v, &number(0))? {
            Ordering::Greater | Ordering::Less => Ok(Lim::Finite(
                eval_binary(BinOp::Div, number(1), v)?,
                s.flip(),
            )),
            Ordering::Equal => match s {
                Side::Above => Ok(Lim::PosInf),
                Side::Below => Ok(Lim::NegInf),
                Side::Exact | Side::Unknown => {
                    Err(bad("Denominator approaches zero without a consistent sign."))
                }
            },
        },
        Lim::BoundedOsc { lo, hi } => {
            if is_pos(&lo) {
                Ok(Lim::BoundedOsc {
                    lo: Q::one().checked_div(&hi)?,
                    hi: Q::one().checked_div(&lo)?,
                })
            } else if hi.is_negative() {
                Ok(Lim::BoundedOsc {
                    lo: Q::one().checked_div(&hi)?,
                    hi: Q::one().checked_div(&lo)?,
                })
            } else {
                Err(bad("Denominator oscillates through zero."))
            }
        }
        Lim::UnboundedOsc => Err(bad("Denominator oscillates without bound.")),
    }
}

fn add_lim(a: Lim, b: Lim) -> Result<Option<Lim>> {
    match (a, b) {
        (Lim::Finite(x, sx), Lim::Finite(y, sy)) => {
            let sum = eval_binary(BinOp::Add, x, y)?;
            Ok(Some(Lim::Finite(sum, sx.combine_same(sy))))
        }
        (Lim::PosInf, Lim::PosInf)
        | (Lim::PosInf, Lim::Finite(..))
        | (Lim::Finite(..), Lim::PosInf)
        | (Lim::PosInf, Lim::BoundedOsc { .. })
        | (Lim::BoundedOsc { .. }, Lim::PosInf) => Ok(Some(Lim::PosInf)),
        (Lim::NegInf, Lim::NegInf)
        | (Lim::NegInf, Lim::Finite(..))
        | (Lim::Finite(..), Lim::NegInf)
        | (Lim::NegInf, Lim::BoundedOsc { .. })
        | (Lim::BoundedOsc { .. }, Lim::NegInf) => Ok(Some(Lim::NegInf)),
        (Lim::Finite(x, _), Lim::BoundedOsc { lo, hi })
        | (Lim::BoundedOsc { lo, hi }, Lim::Finite(x, _)) => {
            if let Some(q) = x.as_rational() {
                Ok(Some(Lim::BoundedOsc {
                    lo: lo + q.clone(),
                    hi: hi + q.clone(),
                }))
            } else {
                Ok(Some(Lim::BoundedOsc {
                    lo: lo - Q::from_i64(1000),
                    hi: hi + Q::from_i64(1000),
                }))
            }
        }
        (Lim::PosInf, Lim::NegInf) | (Lim::NegInf, Lim::PosInf) => Ok(None),
        _ => Err(bad("Cannot combine oscillating limits without cancellation proof.")),
    }
}

fn mul_lim(a: Lim, b: Lim) -> Result<Option<Lim>> {
    match (a, b) {
        (Lim::Finite(x, sx), Lim::Finite(y, sy)) => {
            let cx = approx::compare(&x, &number(0))?;
            let cy = approx::compare(&y, &number(0))?;
            let prod = eval_binary(BinOp::Mul, x, y)?;
            let side = if cx.is_eq() && cy.is_eq() {
                match (sx, sy) {
                    (Side::Exact, _) | (_, Side::Exact) => Side::Exact,
                    (Side::Above, Side::Above) | (Side::Below, Side::Below) => Side::Above,
                    (Side::Above, Side::Below) | (Side::Below, Side::Above) => Side::Below,
                    _ => Side::Unknown,
                }
            } else if cx.is_eq() {
                sx.mul_sign(cy.is_gt())
            } else if cy.is_eq() {
                sy.mul_sign(cx.is_gt())
            } else if sx == Side::Exact {
                sy.mul_sign(cx.is_gt())
            } else if sy == Side::Exact {
                sx.mul_sign(cy.is_gt())
            } else {
                Side::Unknown
            };
            Ok(Some(Lim::Finite(prod, side)))
        }
        (Lim::Finite(x, _), Lim::BoundedOsc { lo, hi })
        | (Lim::BoundedOsc { lo, hi }, Lim::Finite(x, _)) => {
            let cmp = approx::compare(&x, &number(0))?;
            if cmp.is_eq() {
                return Ok(Some(Lim::Finite(number(0), Side::Unknown)));
            }
            if let Some(q) = x.as_rational() {
                let (a, b) = (lo * q.clone(), hi * q.clone());
                Ok(Some(Lim::BoundedOsc {
                    lo: a.clone().min(b.clone()),
                    hi: a.max(b),
                }))
            } else {
                Ok(Some(Lim::BoundedOsc {
                    lo: Q::from_i64(-1000),
                    hi: Q::from_i64(1000),
                }))
            }
        }
        (inf @ (Lim::PosInf | Lim::NegInf), other) | (other, inf @ (Lim::PosInf | Lim::NegInf)) => {
            let inf_pos = matches!(inf, Lim::PosInf);
            match other {
                Lim::PosInf => Ok(Some(if inf_pos { Lim::PosInf } else { Lim::NegInf })),
                Lim::NegInf => Ok(Some(if inf_pos { Lim::NegInf } else { Lim::PosInf })),
                Lim::Finite(v, _) => {
                    let cmp = approx::compare(&v, &number(0))?;
                    if cmp.is_eq() {
                        Ok(None) // 0 * ∞ indeterminate!
                    } else {
                        Ok(Some(if cmp.is_gt() == inf_pos {
                            Lim::PosInf
                        } else {
                            Lim::NegInf
                        }))
                    }
                }
                Lim::BoundedOsc { lo, hi } => {
                    if is_pos(&lo) {
                        Ok(Some(if inf_pos { Lim::PosInf } else { Lim::NegInf }))
                    } else if hi.is_negative() {
                        Ok(Some(if inf_pos { Lim::NegInf } else { Lim::PosInf }))
                    } else if lo.is_negative() && is_pos(&hi) {
                        Ok(Some(Lim::UnboundedOsc))
                    } else {
                        Err(bad("Cannot resolve product of infinity with boundary oscillation."))
                    }
                }
                Lim::UnboundedOsc => Ok(Some(Lim::UnboundedOsc)),
            }
        }
        _ => Err(bad("Cannot multiply oscillating limits without cancellation proof.")),
    }
}

/// If `f` is `sqrt(A) - B`, `A - sqrt(B)`, or `sqrt(A) - sqrt(B)` (or sum with negative term),
/// return `(A - B^2) / (sqrt(A) + B)` for conjugate rationalization.
fn try_conjugate(op: &str, a: &Value, b: &Value) -> Result<Option<Value>> {
    let is_sqrt = |v: &Value| matches!(v, Value::Function(t) if t.op == "sqrt" && t.args.len() == 1);
    if !is_sqrt(a) && !is_sqrt(b) {
        return Ok(None);
    }
    let sq = |v: &Value| -> Result<Value> {
        if let Value::Function(t) = v {
            if t.op == "sqrt" && t.args.len() == 1 {
                return Ok(t.args[0].clone());
            }
        }
        binary("^", v.clone(), number(2))
    };
    let (conj_op, num) = if op == "-" {
        ("+", binary("-", sq(a)?, sq(b)?)?)
    } else {
        // a + b where one is +inf and one is -inf -> multiply by (a - b)/(a - b)
        ("-", binary("-", sq(a)?, sq(b)?)?)
    };
    let den = binary(conj_op, a.clone(), b.clone())?;
    Ok(Some(binary("/", num, den)?))
}

/// Combine `p/q ± r/s` into `(p*s ± r*q) / (q*s)` when at least one side is a quotient.
fn try_common_denom(op: &str, a: &Value, b: &Value) -> Result<Option<Value>> {
    let split = |v: &Value| -> Option<(Value, Value)> {
        if let Value::Function(t) = v {
            if t.op == "/" && t.args.len() == 2 {
                return Some((t.args[0].clone(), t.args[1].clone()));
            }
        }
        None
    };
    let (pa, pb) = (split(a), split(b));
    if pa.is_none() && pb.is_none() {
        return Ok(None);
    }
    let (p, q) = pa.unwrap_or_else(|| (a.clone(), number(1)));
    let (r, s) = pb.unwrap_or_else(|| (b.clone(), number(1)));
    let num = binary(op, binary("*", p, s.clone())?, binary("*", r, q.clone())?)?;
    let den = binary("*", q, s)?;
    Ok(Some(binary("/", num, den)?))
}

/// Check if an expression is provably equal to a constant via `same_functions`.
fn try_constant_identity(f: &Value, var: char) -> Result<Option<Value>> {
    for probe in [0i64, 1, 2, -1] {
        if let Ok(sample) = at(f, &number(probe)) {
            if sample.is_real_number() && math_engine_core::expression::same_functions(f, &sample) {
                let _ = var;
                return Ok(Some(sample));
            }
        }
    }
    Ok(None)
}

fn eval_lim(f: &Value, var: char, approach: &Approach, depth: usize) -> Result<Lim> {
    if depth > MAX_DEPTH {
        return Err(bad("Limit exceeded maximum recursion depth."));
    }
    if !has_var(f, var)? {
        let val = if f.is_real_number() {
            f.clone()
        } else {
            at(f, &number(0))?
        };
        if !val.is_real_number() {
            return Err(bad("Expected a real value in limit."));
        }
        return Ok(Lim::Finite(val, Side::Exact));
    }
    if let Value::Poly(p) = f {
        return poly_lim(p, approach);
    }
    if let Ok(q) = Quotient::from_value(f, var) {
        return quotient_lim(&q, approach);
    }
    // Algebraic with irrational coefficients (e.g. (PI*x^2 - PI)/(x - 1)).
    if let Value::Algebraic(alg) = f {
        if let Ok(Some(asymp)) = asymp_pos_inf(f, var, depth) {
            if approach.is_pos_inf() {
                return asymp.into_lim();
            }
        }
        let top = Algebraic::polynomial(alg.top.clone()).into_value();
        let bot = Algebraic::polynomial(alg.bottom.clone()).into_value();
        if let Some((x0, from_right)) = approach.finite() {
            let tv = at(&top, x0)?;
            let bv = at(&bot, x0)?;
            if !approx::compare(&bv, &number(0))?.is_eq() {
                let val = eval_binary(BinOp::Div, tv, bv)?;
                return Ok(Lim::Finite(val, Side::Unknown));
            }
            if approx::compare(&tv, &number(0))?.is_eq() {
                return lhopital(&top, &bot, var, approach, depth);
            }
            return pole(&tv, &bot, var, x0, from_right);
        }
    }
    let Value::Function(t) = f else {
        return Err(bad("Unsupported expression in limit."));
    };
    for g in &t.positive {
        let gl = eval_lim(g, var, approach, depth + 1)?;
        if gl.strict_sign()? != Some(Ordering::Greater) {
            return Err(bad("Logarithm argument is not strictly positive on the limit approach."));
        }
    }
    let op = t.op.as_str();
    match (op, t.args.as_slice()) {
        ("identity", [u]) => eval_lim(u, var, approach, depth + 1),
        (_, [u]) => eval_unary_lim(op, u, var, approach, depth),
        ("log", [u, base]) => {
            if has_var(base, var)? {
                return Err(bad("Logarithm base must be constant in limit."));
            }
            let b_val = at(base, &number(0))?;
            let lb = Exact::from_value(&b_val)?.ln()?;
            if lb.is_zero() {
                return Err(bad("A logarithm cannot have base one."));
            }
            let num = eval_unary_lim("ln", u, var, approach, depth)?;
            let scale = Exact::rational(Q::one()).div(&lb)?.into_value();
            mul_lim(num, Lim::Finite(scale, Side::Exact))?
                .ok_or_else(|| bad("Could not resolve logarithm limit."))
        }
        ("^", [base, exp]) => eval_pow_lim(base, exp, var, approach, depth),
        ("+" | "-", [a, b]) => {
            let la = eval_lim(a, var, approach, depth + 1)?;
            let lb = eval_lim(b, var, approach, depth + 1)?;
            let lb_eff = if op == "-" { lb.neg()? } else { lb };
            match add_lim(la, lb_eff) {
                Ok(Some(res)) => Ok(res),
                Ok(None) => {
                    // ∞ - ∞ indeterminate!
                    if approach.is_pos_inf() {
                        if let Ok(Some(asymp)) = asymp_pos_inf(f, var, depth + 1) {
                            return asymp.into_lim();
                        }
                    }
                    // Difference of logs: ln(u) - ln(v) -> ln(u / v)
                    if op == "-" {
                        if let (Value::Function(fa), Value::Function(fb)) = (a, b) {
                            if fa.op == "ln" && fb.op == "ln" {
                                let ratio = binary("/", fa.args[0].clone(), fb.args[0].clone())?;
                                return eval_unary_lim("ln", &ratio, var, approach, depth + 1);
                            }
                        }
                    }
                    // Radical conjugate: sqrt(A) - B -> (A - B^2) / (sqrt(A) + B)
                    if let Some(conj) = try_conjugate(op, a, b)? {
                        return directed_limit(&conj, var, approach, depth + 1);
                    }
                    // Common denominator for quotients: 1/x - 1/sin(x)
                    if let Some(comb) = try_common_denom(op, a, b)? {
                        return directed_limit(&comb, var, approach, depth + 1);
                    }
                    Err(bad("Could not resolve indeterminate difference limit."))
                }
                Err(e) => {
                    if let Some(c) = try_constant_identity(f, var)? {
                        return Ok(Lim::Finite(c, Side::Exact));
                    }
                    Err(e)
                }
            }
        }
        ("*", [a, b]) => {
            // Evaluate both operands first so an invalid domain on either side always fails!
            let la = eval_lim(a, var, approach, depth + 1)?;
            let lb = eval_lim(b, var, approach, depth + 1)?;
            if let Some(res) = mul_lim(la.clone(), lb.clone())? {
                return Ok(res);
            }
            // 0 * ∞ indeterminate!
            if approach.is_pos_inf() {
                if let Ok(Some(asymp)) = asymp_pos_inf(f, var, depth + 1) {
                    return asymp.into_lim();
                }
            }
            // Rewrite a * b as quotient: keep ln on top (so derivative is rational!),
            // or substitute x = 1/t when at +∞ if one factor is ln(1 + o(1)).
            if approach.is_pos_inf() {
                let recip = binary("/", number(1), Value::Poly(Poly::variable(var)))?;
                let sub = subst(f, var, &recip, 0)?;
                if let Ok(res) = directed_limit(&sub, var, &Approach::Right(number(0)), depth + 1) {
                    return Ok(res);
                }
            }
            let (num, den_inv) = if matches!(a, Value::Function(fa) if fa.op == "ln") {
                (a, b)
            } else if matches!(b, Value::Function(fb) if fb.op == "ln") {
                (b, a)
            } else if la.is_zero()? {
                (a, b)
            } else {
                (b, a)
            };
            let den = binary("/", number(1), den_inv.clone())?;
            lhopital(num, &den, var, approach, depth + 1)
        }
        ("/", [a, b]) => {
            let la = eval_lim(a, var, approach, depth + 1)?;
            let lb = eval_lim(b, var, approach, depth + 1)?;
            // Check direct (non-indeterminate) quotient first.
            let zero_over_zero = la.is_zero()? && lb.is_zero()?;
            let inf_over_inf = la.is_inf() && lb.is_inf();
            if !zero_over_zero && !inf_over_inf {
                let rb = eval_recip_lim(lb)?;
                if let Some(res) = mul_lim(la, rb)? {
                    return Ok(res);
                }
            }
            // Indeterminate 0/0 or ∞/∞!
            if approach.is_pos_inf() {
                // Split numerator sum (e.g. (x + sin(x)) / x = x/x + sin(x)/x)
                if let Value::Function(fa) = a {
                    if matches!(fa.op.as_str(), "+" | "-") && fa.args.len() == 2 {
                        let left_q = binary("/", fa.args[0].clone(), b.clone())?;
                        let right_q = binary("/", fa.args[1].clone(), b.clone())?;
                        if let (Ok(ll), Ok(lr)) = (
                            directed_limit(&left_q, var, approach, depth + 1),
                            directed_limit(&right_q, var, approach, depth + 1),
                        ) {
                            let eff = if fa.op == "-" { lr.neg()? } else { lr };
                            if let Ok(Some(res)) = add_lim(ll, eff) {
                                return Ok(res);
                            }
                        }
                    }
                }
                if let Ok(Some(asymp)) = asymp_pos_inf(f, var, depth + 1) {
                    return asymp.into_lim();
                }
                // Try x = 1/t as t -> 0+ (handles ln(1 + 1/x)/(1/x), etc.)
                let recip = binary("/", number(1), Value::Poly(Poly::variable(var)))?;
                let sub = subst(f, var, &recip, 0)?;
                if let Ok(res) = directed_limit(&sub, var, &Approach::Right(number(0)), depth + 1) {
                    return Ok(res);
                }
            }
            lhopital(a, b, var, approach, depth)
        }
        _ => Err(bad("Unsupported binary operation in limit.")),
    }
}
