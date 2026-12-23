//! Plot number parsing, exact label formatting, angle/unit-circle evaluation,
//! and sign-chart analysis. Reuses `expression::parse_with`, `Shape`, `Exact`,
//! `Rational`, `PiExpr`, `approx::bounds`, and `trig::special_angle`.
use std::cmp::Ordering;
use std::collections::{BTreeMap, BTreeSet};

use num_bigint::BigInt;
use num_traits::{Signed, ToPrimitive, Zero};
use serde::{Deserialize, Serialize};

use super::{parse_with, Shape};
use crate::{Exact, PiExpr, Poly, Quotient, Rational, Sparse, Value};

const MAX_SAFE_INT: i64 = 9_007_199_254_740_991;
const NUM_READ_ERR: &str =
    "it is not a number the kit can read: write 3, \"3/4\", \"0.25\", \"π/2\" or \"√3\"";
const NOT_A_NUM_ERR: &str = "it is not a number";
const UNSAFE_INT_ERR: &str =
    "number must be a safe JavaScript integer (pass large exact values as strings)";

/// A JSON-compatible scalar accepted by plot operations.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum PlotInput {
    Int(i64),
    Uint(u64),
    Number(f64),
    Text(String),
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "op", rename_all = "snake_case")]
pub enum PlotRequest {
    Number {
        value: PlotInput,
    },
    Label {
        value: PlotInput,
        #[serde(default)]
        decimal: Option<bool>,
    },
    StepLabel {
        base: PlotInput,
        step: PlotInput,
        n: i64,
        #[serde(default)]
        decimal: Option<bool>,
    },
    RatioLabel {
        #[serde(default)]
        base: Option<PlotInput>,
        num: i64,
        den: i64,
        #[serde(default)]
        decimal: Option<bool>,
    },
    Angle {
        value: PlotInput,
    },
    Unit {
        value: PlotInput,
    },
    Signs {
        expr: String,
        #[serde(default)]
        at: Vec<PlotInput>,
        #[serde(default)]
        from: Option<PlotInput>,
        #[serde(default)]
        to: Option<PlotInput>,
    },
    RegionMatch {
        drawn: Vec<String>,
        answer: Vec<String>,
        #[serde(default)]
        window: Option<[[PlotInput; 2]; 2]>,
    },
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct SignEnd {
    pub at: f64,
    pub label: String,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct SignMark {
    pub at: f64,
    pub label: String,
    pub is: String,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "op", rename_all = "snake_case")]
pub enum PlotOk {
    Number {
        at: f64,
        decimal: bool,
        pi: bool,
        label: String,
        exact: bool,
    },
    Label {
        label: String,
    },
    StepLabel {
        at: f64,
        decimal: bool,
        label: String,
        exact: bool,
    },
    RatioLabel {
        at: f64,
        decimal: bool,
        label: String,
        exact: bool,
    },
    Angle {
        at: f64,
        degrees: bool,
        decimal: bool,
        label: String,
        exact_label: String,
    },
    Unit {
        at: f64,
        x: f64,
        y: f64,
        cos: String,
        sin: String,
        exact: bool,
        label: String,
        degrees: bool,
    },
    Signs {
        letter: String,
        signs: Vec<String>,
        trouble: Option<String>,
        ends: [Option<SignEnd>; 2],
        marks: Vec<SignMark>,
        confirmed: bool,
    },
    RegionMatch {
        supported: bool,
        matches: bool,
        #[serde(skip_serializing_if = "Option::is_none")]
        kind: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none")]
        reason: Option<String>,
    },
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum PlotResponse {
    Ok {
        ok: bool,
        #[serde(flatten)]
        data: PlotOk,
    },
    Err {
        ok: bool,
        error: String,
    },
}

impl PlotResponse {
    fn ok(data: PlotOk) -> Self {
        Self::Ok { ok: true, data }
    }
    fn err(msg: impl Into<String>) -> Self {
        Self::Err {
            ok: false,
            error: msg.into(),
        }
    }
}

struct ParsedNumber {
    exact: Exact,
    at: f64,
    decimal: bool,
    pi: bool,
}

struct ParsedAngle {
    radians: Exact,
    at: f64,
    degrees: bool,
    decimal: bool,
    label: String,
}

pub fn handle(req: PlotRequest) -> PlotResponse {
    let res = match req {
        PlotRequest::Number { value } => op_number(&value),
        PlotRequest::Label { value, decimal } => op_label(&value, decimal),
        PlotRequest::StepLabel {
            base,
            step,
            n,
            decimal,
        } => op_step_label(&base, &step, n, decimal),
        PlotRequest::RatioLabel {
            base,
            num,
            den,
            decimal,
        } => op_ratio_label(base.as_ref(), num, den, decimal),
        PlotRequest::Angle { value } => op_angle(&value),
        PlotRequest::Unit { value } => op_unit(&value),
        PlotRequest::Signs { expr, at, from, to } => op_signs(&expr, &at, from.as_ref(), to.as_ref()),
        PlotRequest::RegionMatch { drawn, answer, window } => {
            op_region_match(&drawn, &answer, window.as_ref())
        }
    };
    match res {
        Ok(data) => PlotResponse::ok(data),
        Err(msg) => PlotResponse::err(msg),
    }
}

fn check_safe_i64(n: i64) -> Result<i64, String> {
    if n.unsigned_abs() > MAX_SAFE_INT as u64 {
        Err(UNSAFE_INT_ERR.into())
    } else {
        Ok(n)
    }
}

fn op_number(value: &PlotInput) -> Result<PlotOk, String> {
    let n = parse_plot_number(value)?;
    let label = plot_label_exact(&n.exact, n.decimal)?;
    Ok(PlotOk::Number {
        at: n.at,
        decimal: n.decimal,
        pi: n.pi,
        label,
        exact: true,
    })
}

fn op_label(value: &PlotInput, decimal: Option<bool>) -> Result<PlotOk, String> {
    let n = parse_plot_number(value)?;
    let label = plot_label_exact(&n.exact, decimal.unwrap_or(n.decimal))?;
    Ok(PlotOk::Label { label })
}

fn op_step_label(
    base: &PlotInput,
    step: &PlotInput,
    n: i64,
    decimal: Option<bool>,
) -> Result<PlotOk, String> {
    check_safe_i64(n)?;
    let base_num = parse_plot_number(base)?;
    let step_num = parse_plot_number(step)?;
    let scaled = step_num
        .exact
        .scale(&Rational::from_i64(n))
        .map_err(|e| e.to_string())?;
    let total = base_num.exact.add(&scaled).map_err(|e| e.to_string())?;
    let at = exact_to_f64(&total).ok_or_else(|| NOT_A_NUM_ERR.to_string())?;
    if !at.is_finite() {
        return Err(NOT_A_NUM_ERR.into());
    }
    let use_dec = decimal.unwrap_or(base_num.decimal || step_num.decimal);
    let label = plot_label_exact(&total, use_dec)?;
    Ok(PlotOk::StepLabel {
        at,
        decimal: use_dec,
        label,
        exact: true,
    })
}

fn op_ratio_label(
    base: Option<&PlotInput>,
    num: i64,
    den: i64,
    decimal: Option<bool>,
) -> Result<PlotOk, String> {
    check_safe_i64(num)?;
    check_safe_i64(den)?;
    if den == 0 {
        return Err("division by zero".into());
    }
    let base_num = match base {
        Some(v) => parse_plot_number(v)?,
        None => ParsedNumber {
            exact: Exact::rational(Rational::one()),
            at: 1.0,
            decimal: false,
            pi: false,
        },
    };
    let factor = Rational::from_ratio(num, den).map_err(|e| e.to_string())?;
    let total = base_num.exact.scale(&factor).map_err(|e| e.to_string())?;
    let at = exact_to_f64(&total).ok_or_else(|| NOT_A_NUM_ERR.to_string())?;
    if !at.is_finite() {
        return Err(NOT_A_NUM_ERR.into());
    }
    let use_dec = decimal.unwrap_or(base_num.decimal);
    let label = plot_label_exact(&total, use_dec)?;
    Ok(PlotOk::RatioLabel {
        at,
        decimal: use_dec,
        label,
        exact: true,
    })
}

fn op_angle(value: &PlotInput) -> Result<PlotOk, String> {
    let a = parse_plot_angle(value)?;
    let exact_label = plot_label_exact(&a.radians, false)?;
    Ok(PlotOk::Angle {
        at: a.at,
        degrees: a.degrees,
        decimal: a.decimal,
        label: a.label,
        exact_label,
    })
}

fn op_unit(value: &PlotInput) -> Result<PlotOk, String> {
    let a = parse_plot_angle(value)?;
    let x = a.at.cos();
    let y = a.at.sin();
    let mut exact = false;
    let mut across = String::new();
    let mut up = String::new();
    if let Some(deg) = exact_deg_from_radians(&a.radians) {
        if let (Ok(cv), Ok(sv)) = (
            crate::trig::special_angle("cos", &deg),
            crate::trig::special_angle("sin", &deg),
        ) {
            if let (Ok(cl), Ok(sl)) = (cv.format_latex(None), sv.format_latex(None)) {
                exact = true;
                across = label_math(&cl);
                up = label_math(&sl);
            }
        }
    }
    if !exact {
        across = near_3(x);
        up = near_3(y);
    }
    Ok(PlotOk::Unit {
        at: a.at,
        x,
        y,
        cos: across,
        sin: up,
        exact,
        label: a.label,
        degrees: a.degrees,
    })
}

const UNVERIFIED_ERR: &str =
    "its zeros and domain breaks cannot be verified completely here";
const ZERO_EVERYWHERE_ERR: &str = "it is zero everywhere";
const MAX_TRIG_ZEROS: usize = 64;

fn cmp_exact(a: &Exact, b: &Exact) -> Result<Ordering, String> {
    crate::approx::compare(&a.clone().into_value(), &b.clone().into_value())
        .map_err(|e| format!("could not compare the cut values: {e}"))
}

fn where_text(left: Option<&ParsedNumber>, right: Option<&ParsedNumber>) -> Result<String, String> {
    Ok(match (left, right) {
        (Some(l), Some(r)) => format!(
            "between {} and {}",
            plot_label_exact(&l.exact, l.decimal)?,
            plot_label_exact(&r.exact, r.decimal)?
        ),
        (Some(l), None) => format!("after {}", plot_label_exact(&l.exact, l.decimal)?),
        (None, Some(r)) => format!("before {}", plot_label_exact(&r.exact, r.decimal)?),
        (None, None) => "along the line".to_string(),
    })
}

fn fmt_rational_root(q: &Rational) -> String {
    if q.is_integer() {
        return q.numer().to_string();
    }
    q.format_decimal().unwrap_or_else(|_| q.to_string())
}

fn refine_bracket_label(
    p: &Poly,
    mut l: Rational,
    mut r: Rational,
    low: Option<&Rational>,
    high: Option<&Rational>,
) -> (bool, String) {
    let two = Rational::from_i64(2);
    let mut sign_poly = None;
    if p.degree().unwrap_or(0) <= 16 {
        if let Ok(g) = p.gcd(&p.derivative()) {
            if let Ok((s, _)) = p.div_rem(&g) {
                sign_poly = Some(s);
            }
        }
    }
    let sp = sign_poly.as_ref().unwrap_or(p);
    let mut l_neg = sp.eval(&l).is_negative();
    let r_neg = sp.eval(&r).is_negative();
    let mut exact_hit: Option<Rational> = None;
    if l_neg != r_neg {
        let tol = Rational::from_ratio(1, 100_000).unwrap();
        for _ in 0..48 {
            if r.clone() - l.clone() <= tol {
                break;
            }
            let Ok(mid) = (l.clone() + r.clone()).checked_div(&two) else {
                break;
            };
            let val = sp.eval(&mid);
            if val.is_zero() {
                exact_hit = Some(mid);
                break;
            }
            let m_neg = val.is_negative();
            if m_neg == l_neg {
                l = mid;
                l_neg = m_neg;
            } else {
                r = mid;
            }
        }
    }
    if let Some(q) = exact_hit {
        return (true, fmt_rational_root(&q));
    }
    let Ok(mid) = (l.clone() + r.clone()).checked_div(&two) else {
        return (false, fmt_rational_root(&l));
    };
    // Check rounded decimal candidates strictly inside (low, high) for exact rational roots.
    for places in 0..=6 {
        if let Ok(rounded) = mid.round_places(places) {
            let gt_lo = low.is_none_or(|lo| &rounded > lo);
            let lt_hi = high.is_none_or(|hi| &rounded < hi);
            if gt_lo && lt_hi && sp.eval(&rounded).is_zero() {
                return (true, fmt_rational_root(&rounded));
            }
        }
    }
    for places in 2..=6 {
        if let Ok(rounded) = mid.round_places(places) {
            let hits_lo = low.is_some_and(|lo| &rounded == lo);
            let hits_hi = high.is_some_and(|hi| &rounded == hi);
            if !hits_lo && !hits_hi {
                return (false, fmt_rational_root(&rounded));
            }
        }
    }
    (false, fmt_rational_root(&mid))
}

fn fmt_value_near(v: &Value) -> String {
    if let Value::Rational(q) = v {
        return fmt_rational_root(q);
    }
    if let Ok(ex) = Exact::from_value(v) {
        if let Some(f) = exact_to_f64(&ex) {
            return round_2(f);
        }
        if let Ok(label) = plot_label_exact(&ex, false) {
            return label;
        }
    }
    v.to_string()
}

fn fmt_value_exact(v: &Value) -> String {
    if let Value::Rational(q) = v {
        return fmt_rational_root(q);
    }
    if let Ok(ex) = Exact::from_value(v) {
        if let Ok(label) = plot_label_exact(&ex, false) {
            return label;
        }
    }
    v.to_string()
}

fn build_ends(ends_parsed: &[Option<ParsedNumber>; 2]) -> Result<[Option<SignEnd>; 2], String> {
    Ok([
        match &ends_parsed[0] {
            Some(e) => Some(SignEnd {
                at: e.at,
                label: plot_label_exact(&e.exact, e.decimal)?,
            }),
            None => None,
        },
        match &ends_parsed[1] {
            Some(e) => Some(SignEnd {
                at: e.at,
                label: plot_label_exact(&e.exact, e.decimal)?,
            }),
            None => None,
        },
    ])
}

fn unverified_signs(
    letter: char,
    marks: &[ParsedNumber],
    ends_parsed: &[Option<ParsedNumber>; 2],
    trouble: impl Into<String>,
) -> Result<PlotOk, String> {
    let mut out_marks = Vec::with_capacity(marks.len());
    for m in marks {
        out_marks.push(SignMark {
            at: m.at,
            label: plot_label_exact(&m.exact, m.decimal)?,
            is: String::new(),
        });
    }
    Ok(PlotOk::Signs {
        letter: letter.to_string(),
        signs: vec![String::new(); marks.len() + 1],
        trouble: Some(trouble.into()),
        ends: build_ends(ends_parsed)?,
        marks: out_marks,
        confirmed: false,
    })
}

fn op_signs(
    expr: &str,
    at: &[PlotInput],
    from: Option<&PlotInput>,
    to: Option<&PlotInput>,
) -> Result<PlotOk, String> {
    let stripped = strip_signs_lead(expr);
    let norm = plot_text(stripped)?;
    let shape = parse_with(&norm, true, true).ok_or_else(|| "it cannot be read as math".to_string())?;
    let mut names = BTreeSet::new();
    shape.collect_letters(&mut names, true);
    if names.len() > 1 {
        let listed = listed_letters(&names);
        return Err(format!(
            "it has the letters {listed}, and a sign chart is of an expression in one letter"
        ));
    }
    let letter = names.into_iter().next().unwrap_or('x');
    check_plot_functions(&shape)?;

    let mut marks = Vec::with_capacity(at.len());
    for item in at {
        marks.push(parse_plot_number(item)?);
    }
    // Exact insertion sort using approx::compare (never f64 total_cmp).
    for i in 1..marks.len() {
        let mut j = i;
        while j > 0 && cmp_exact(&marks[j].exact, &marks[j - 1].exact)?.is_lt() {
            marks.swap(j, j - 1);
            j -= 1;
        }
    }
    for i in 1..marks.len() {
        if cmp_exact(&marks[i - 1].exact, &marks[i].exact)?.is_eq() {
            return Err(format!(
                "the number {} is listed more than once in at",
                plot_label_exact(&marks[i].exact, marks[i].decimal)?
            ));
        }
    }

    let ends_parsed: [Option<ParsedNumber>; 2] = [
        match from {
            Some(v) => Some(parse_plot_number(v)?),
            None => None,
        },
        match to {
            Some(v) => Some(parse_plot_number(v)?),
            None => None,
        },
    ];
    if let (Some(lo), Some(hi)) = (&ends_parsed[0], &ends_parsed[1]) {
        if !cmp_exact(&lo.exact, &hi.exact)?.is_lt() {
            return Err("the start of the sign chart must be less than its end".into());
        }
    }
    for m in &marks {
        if let Some(lo) = &ends_parsed[0] {
            if !cmp_exact(&m.exact, &lo.exact)?.is_gt() {
                return Err(format!(
                    "the cut {} must be greater than {}",
                    plot_label_exact(&m.exact, m.decimal)?,
                    plot_label_exact(&lo.exact, lo.decimal)?
                ));
            }
        }
        if let Some(hi) = &ends_parsed[1] {
            if !cmp_exact(&m.exact, &hi.exact)?.is_lt() {
                return Err(format!(
                    "the cut {} must be less than {}",
                    plot_label_exact(&m.exact, m.decimal)?,
                    plot_label_exact(&hi.exact, hi.decimal)?
                ));
            }
        }
    }

    if let Some(q) = sign_equivalent_quotient(&shape, letter) {
        return analyze_quotient_signs(letter, &q, &marks, &ends_parsed);
    }

    if let Some((is_cos, coeff_neg, a, b)) = match_affine_trig(&shape, letter) {
        if let (Some(lo), Some(hi)) = (&ends_parsed[0], &ends_parsed[1]) {
            return analyze_affine_trig_signs(
                letter,
                is_cos,
                coeff_neg,
                &a,
                &b,
                lo,
                hi,
                &marks,
                &ends_parsed,
            );
        }
    }

    unverified_signs(letter, &marks, &ends_parsed, UNVERIFIED_ERR)
}

fn const_rational_exact(shape: &Shape) -> Option<Rational> {
    eval_exact_const(shape).ok()?.as_scalar()
}

fn sign_equivalent_quotient(shape: &Shape, var: char) -> Option<Quotient> {
    if let Some(q) = shape.quotient(var) {
        return Some(q);
    }
    let constant = |q| Quotient::polynomial(Poly::constant(var, q), var).ok();
    match shape {
        Shape::Number(n) => constant(n.clone()),
        Shape::Letter(c) if *c == var => Quotient::polynomial(Poly::variable(var), var).ok(),
        Shape::Letter('π' | 'e') => constant(Rational::one()),
        Shape::Neg(a) => {
            let mut inner = sign_equivalent_quotient(a, var)?;
            inner.top = inner.top.neg();
            Some(inner)
        }
        Shape::Product(items) => {
            let start = constant(Rational::one())?;
            items.iter().try_fold(start, |acc, item| {
                acc.combine("*", sign_equivalent_quotient(item, var)?).ok()
            })
        }
        Shape::Division(a, b) => sign_equivalent_quotient(a, var)?
            .combine("/", sign_equivalent_quotient(b, var)?)
            .ok(),
        Shape::Root(n, a) if *n >= 1 && *n % 2 == 1 => sign_equivalent_quotient(a, var),
        Shape::Root(n, a) if *n >= 2 && *n % 2 == 0 => {
            let c = eval_exact_const(a).ok()?;
            match c.sign().ok()? {
                Ordering::Greater => constant(Rational::one()),
                Ordering::Equal => constant(Rational::zero()),
                Ordering::Less => None,
            }
        }
        Shape::Power(a, b) => {
            if matches!(a.as_ref(), Shape::Letter('e')) {
                let inner = sign_equivalent_quotient(b, var)?;
                let mut excluded = inner.excluded;
                if inner.bottom.degree().unwrap_or(0) > 0 {
                    excluded.push(inner.bottom);
                }
                return Some(Quotient {
                    top: Poly::constant(var, Rational::one()),
                    bottom: Poly::constant(var, Rational::one()),
                    excluded,
                });
            }
            let base = sign_equivalent_quotient(a, var)?;
            let exp = const_rational_exact(b)?;
            let two = BigInt::from(2);
            if (exp.denom() % &two).is_zero() {
                return None;
            }
            if exp.is_zero() {
                return base.clone().combine("/", base).ok();
            }
            let even_num = (exp.numer() % &two).is_zero();
            let mag = if even_num {
                base.clone().combine("*", base).ok()?
            } else {
                base
            };
            if exp.is_negative() {
                constant(Rational::one())?.combine("/", mag).ok()
            } else {
                Some(mag)
            }
        }
        Shape::Call("abs", a) => {
            let inner = sign_equivalent_quotient(a, var)?;
            inner.clone().combine("*", inner).ok()
        }
        Shape::Call("exp", a) => {
            let inner = sign_equivalent_quotient(a, var)?;
            let mut excluded = inner.excluded;
            if inner.bottom.degree().unwrap_or(0) > 0 {
                excluded.push(inner.bottom);
            }
            Some(Quotient {
                top: Poly::constant(var, Rational::one()),
                bottom: Poly::constant(var, Rational::one()),
                excluded,
            })
        }
        _ => None,
    }
}

fn eval_poly_exact(p: &Poly, x: &Exact) -> Result<Exact, crate::MathError> {
    let mut acc = Exact::rational(Rational::zero());
    for c in p.coeffs.iter().rev() {
        acc = acc.mul(x)?.add(&Exact::rational(c.clone()))?;
    }
    Ok(acc)
}

/// Sign of a nonzero polynomial immediately to the right of `x` (or at `-∞` when `x` is `None`).
/// Factors out exact `(t - x)^m` multiplicities when `p(x) == 0`.
fn poly_right_sign_rat(p: &Poly, x: Option<&Rational>) -> Result<bool, crate::MathError> {
    let Some(a) = x else {
        let lead_neg = p.leading().is_some_and(Rational::is_negative);
        let odd_deg = p.degree().unwrap_or(0) % 2 == 1;
        return Ok(lead_neg ^ odd_deg);
    };
    let mut cur = p.clone();
    let lin = Poly::new(p.var, vec![-a.clone(), Rational::one()]);
    while cur.degree().unwrap_or(0) > 0 && cur.eval(a).is_zero() {
        cur = cur.div_rem(&lin)?.0;
    }
    Ok(cur.eval(a).is_negative())
}

/// Exact multiplicity of rational root `r` in nonzero polynomial `p`.
fn rational_root_multiplicity(p: &Poly, r: &Rational) -> Result<usize, crate::MathError> {
    let mut cur = p.clone();
    let lin = Poly::new(p.var, vec![-r.clone(), Rational::one()]);
    let mut mult = 0;
    while cur.degree().unwrap_or(0) > 0 && cur.eval(r).is_zero() {
        cur = cur.div_rem(&lin)?.0;
        mult += 1;
    }
    Ok(mult)
}

/// Isolate all distinct real roots of `p` strictly inside the open interval `(low, high)`.
fn open_interval_roots(
    p: &Poly,
    low: Option<&Rational>,
    high: Option<&Rational>,
) -> Result<Vec<(Rational, Rational)>, crate::MathError> {
    if p.degree().unwrap_or(0) == 0 {
        return Ok(Vec::new());
    }
    let sturm = crate::roots::Sturm::new(p)?;
    let a = low.cloned().unwrap_or_else(|| {
        (-sturm.bound.clone()).min(high.cloned().unwrap_or_else(Rational::zero) - Rational::one())
    });
    let b = high.cloned().unwrap_or_else(|| {
        sturm
            .bound
            .clone()
            .max(low.cloned().unwrap_or_else(Rational::zero) + Rational::one())
    });
    let mut out = Vec::new();
    for (l, r) in sturm.isolate(&a, &b)? {
        if l == r {
            if low.is_some_and(|lo| &l == lo) || high.is_some_and(|hi| &r == hi) {
                continue;
            }
        }
        out.push((l, r));
    }
    Ok(out)
}

#[derive(Clone)]
struct MissingPoint {
    pos: Rational,
    is_break: bool,
    message: String,
}

fn pick_earlier(current: Option<MissingPoint>, candidate: MissingPoint) -> Option<MissingPoint> {
    match current {
        None => Some(candidate),
        Some(prev) => match candidate.pos.cmp(&prev.pos) {
            Ordering::Less => Some(candidate),
            Ordering::Equal if candidate.is_break && !prev.is_break => Some(candidate),
            _ => Some(prev),
        },
    }
}

fn analyze_quotient_signs(
    letter: char,
    q: &Quotient,
    marks: &[ParsedNumber],
    ends_parsed: &[Option<ParsedNumber>; 2],
) -> Result<PlotOk, String> {
    let mut all_excluded: Vec<&Poly> = q
        .excluded
        .iter()
        .filter(|p| p.degree().unwrap_or(0) > 0)
        .collect();
    if q.bottom.degree().unwrap_or(0) > 0 {
        all_excluded.push(&q.bottom);
    }

    if q.top.is_zero() {
        let mut out_marks = Vec::with_capacity(marks.len());
        for m in marks {
            let mut is_excl = false;
            for div in &all_excluded {
                match eval_poly_exact(div, &m.exact).and_then(|v| v.sign()) {
                    Ok(Ordering::Equal) => {
                        is_excl = true;
                        break;
                    }
                    Ok(_) => {}
                    Err(_) => return unverified_signs(letter, marks, ends_parsed, UNVERIFIED_ERR),
                }
            }
            out_marks.push(SignMark {
                at: m.at,
                label: plot_label_exact(&m.exact, m.decimal)?,
                is: if is_excl { "none" } else { "0" }.to_string(),
            });
        }
        return Ok(PlotOk::Signs {
            letter: letter.to_string(),
            signs: vec![String::new(); marks.len() + 1],
            trouble: Some(ZERO_EVERYWHERE_ERR.to_string()),
            ends: build_ends(ends_parsed)?,
            marks: out_marks,
            confirmed: false,
        });
    }

    let all_rational = marks.iter().all(|m| m.exact.as_scalar().is_some())
        && ends_parsed.iter().flatten().all(|e| e.exact.as_scalar().is_some());

    if all_rational {
        return analyze_quotient_rational(letter, q, &all_excluded, marks, ends_parsed);
    }
    analyze_quotient_algebraic(letter, q, &all_excluded, marks, ends_parsed)
}

fn analyze_quotient_rational(
    letter: char,
    q: &Quotient,
    all_excluded: &[&Poly],
    marks: &[ParsedNumber],
    ends_parsed: &[Option<ParsedNumber>; 2],
) -> Result<PlotOk, String> {
    let mut signs = Vec::with_capacity(marks.len() + 1);
    let mut trouble: Option<String> = None;

    for i in 0..=marks.len() {
        let left = if i > 0 {
            Some(&marks[i - 1])
        } else {
            ends_parsed[0].as_ref()
        };
        let right = if i < marks.len() {
            Some(&marks[i])
        } else {
            ends_parsed[1].as_ref()
        };
        let low = left.and_then(|m| m.exact.as_scalar());
        let high = right.and_then(|m| m.exact.as_scalar());

        let (top_neg, bot_neg) = match (
            poly_right_sign_rat(&q.top, low.as_ref()),
            poly_right_sign_rat(&q.bottom, low.as_ref()),
        ) {
            (Ok(t), Ok(b)) => (t, b),
            _ => return unverified_signs(letter, marks, ends_parsed, UNVERIFIED_ERR),
        };
        signs.push(if top_neg ^ bot_neg { "-" } else { "+" }.to_string());

        if trouble.is_none() {
            let where_s = where_text(left, right)?;
            let mut missing: Option<MissingPoint> = None;

            for div in all_excluded {
                let brackets = match open_interval_roots(div, low.as_ref(), high.as_ref()) {
                    Ok(b) => b,
                    Err(_) => return unverified_signs(letter, marks, ends_parsed, UNVERIFIED_ERR),
                };
                if let Some((l, r)) = brackets.first() {
                    let msg = if l == r {
                        format!("it has no value at {}, {where_s}", fmt_rational_root(l))
                    } else {
                        let (exact, label) =
                            refine_bracket_label(div, l.clone(), r.clone(), low.as_ref(), high.as_ref());
                        let prep = if exact { "at" } else { "near" };
                        format!("it has no value {prep} {label}, {where_s}")
                    };
                    missing = pick_earlier(
                        missing,
                        MissingPoint {
                            pos: l.clone(),
                            is_break: true,
                            message: msg,
                        },
                    );
                }
            }

            let top_brackets = match open_interval_roots(&q.top, low.as_ref(), high.as_ref()) {
                Ok(b) => b,
                Err(_) => return unverified_signs(letter, marks, ends_parsed, UNVERIFIED_ERR),
            };
            if let Some((l, r)) = top_brackets.first() {
                let msg = if l == r {
                    let mult = match rational_root_multiplicity(&q.top, l) {
                        Ok(m) => m,
                        Err(_) => return unverified_signs(letter, marks, ends_parsed, UNVERIFIED_ERR),
                    };
                    let flips = mult % 2 == 1;
                    let label = fmt_rational_root(l);
                    if flips {
                        format!("it changes sign near {label}, {where_s}")
                    } else {
                        format!("it is zero at {label}, {where_s}")
                    }
                } else {
                    let flips = q.top.eval(l).is_negative() != q.top.eval(r).is_negative();
                    let (exact, label) = refine_bracket_label(
                        &q.top,
                        l.clone(),
                        r.clone(),
                        low.as_ref(),
                        high.as_ref(),
                    );
                    if flips {
                        format!("it changes sign near {label}, {where_s}")
                    } else {
                        let prep = if exact { "at" } else { "near" };
                        format!("it is zero {prep} {label}, {where_s}")
                    }
                };
                missing = pick_earlier(
                    missing,
                    MissingPoint {
                        pos: l.clone(),
                        is_break: false,
                        message: msg,
                    },
                );
            }

            if let Some(m) = missing {
                trouble = Some(m.message);
            }
        }
    }

    let mut out_marks = Vec::with_capacity(marks.len());
    for m in marks {
        let r = m.exact.as_scalar().unwrap();
        let is = if all_excluded.iter().any(|div| div.eval(&r).is_zero()) {
            "none"
        } else if q.top.eval(&r).is_zero() {
            "0"
        } else {
            ""
        };
        out_marks.push(SignMark {
            at: m.at,
            label: plot_label_exact(&m.exact, m.decimal)?,
            is: is.to_string(),
        });
    }

    Ok(PlotOk::Signs {
        letter: letter.to_string(),
        signs,
        trouble,
        ends: build_ends(ends_parsed)?,
        marks: out_marks,
        confirmed: true,
    })
}

fn poly_right_sign_from_roots(
    p: &Poly,
    roots: &[Value],
    flips: &[bool],
    low: Option<&Value>,
) -> Result<bool, crate::MathError> {
    let mut neg = p.leading().is_some_and(Rational::is_negative);
    for j in (0..roots.len()).rev() {
        let gt = match low {
            None => true,
            Some(lo) => crate::approx::compare(&roots[j], lo)?.is_gt(),
        };
        if !gt {
            break;
        }
        neg ^= flips[j];
    }
    Ok(neg)
}

fn analyze_quotient_algebraic(
    letter: char,
    q: &Quotient,
    all_excluded: &[&Poly],
    marks: &[ParsedNumber],
    ends_parsed: &[Option<ParsedNumber>; 2],
) -> Result<PlotOk, String> {
    let (top_roots, top_flips) = match crate::region::real_roots_with_flip(&q.top) {
        Ok(res) => res,
        Err(_) => return unverified_signs(letter, marks, ends_parsed, UNVERIFIED_ERR),
    };
    let (bot_roots, bot_flips) = if q.bottom.degree().unwrap_or(0) > 0 {
        match crate::region::real_roots_with_flip(&q.bottom) {
            Ok(res) => res,
            Err(_) => return unverified_signs(letter, marks, ends_parsed, UNVERIFIED_ERR),
        }
    } else {
        (Vec::new(), Vec::new())
    };
    let mut excl_roots: Vec<Value> = Vec::new();
    for div in all_excluded {
        match crate::region::real_roots_with_flip(div) {
            Ok((rs, _)) => {
                for r in rs {
                    let mut dup = false;
                    for prev in &excl_roots {
                        if matches!(crate::approx::compare(&r, prev), Ok(Ordering::Equal)) {
                            dup = true;
                            break;
                        }
                    }
                    if !dup {
                        excl_roots.push(r);
                    }
                }
            }
            Err(_) => return unverified_signs(letter, marks, ends_parsed, UNVERIFIED_ERR),
        }
    }
    // Sort excl_roots exactly.
    for i in 1..excl_roots.len() {
        let mut j = i;
        while j > 0 {
            match crate::approx::compare(&excl_roots[j], &excl_roots[j - 1]) {
                Ok(Ordering::Less) => {
                    excl_roots.swap(j, j - 1);
                    j -= 1;
                }
                Ok(_) => break,
                Err(_) => return unverified_signs(letter, marks, ends_parsed, UNVERIFIED_ERR),
            }
        }
    }

    let in_open = |v: &Value, low: Option<&Value>, high: Option<&Value>| -> Result<bool, crate::MathError> {
        if let Some(lo) = low {
            if !crate::approx::compare(v, lo)?.is_gt() {
                return Ok(false);
            }
        }
        if let Some(hi) = high {
            if !crate::approx::compare(v, hi)?.is_lt() {
                return Ok(false);
            }
        }
        Ok(true)
    };

    let mut signs = Vec::with_capacity(marks.len() + 1);
    let mut trouble: Option<String> = None;

    for i in 0..=marks.len() {
        let left = if i > 0 {
            Some(&marks[i - 1])
        } else {
            ends_parsed[0].as_ref()
        };
        let right = if i < marks.len() {
            Some(&marks[i])
        } else {
            ends_parsed[1].as_ref()
        };
        let low_val = left.map(|m| m.exact.clone().into_value());
        let high_val = right.map(|m| m.exact.clone().into_value());

        let (top_neg, bot_neg) = match (
            poly_right_sign_from_roots(&q.top, &top_roots, &top_flips, low_val.as_ref()),
            poly_right_sign_from_roots(&q.bottom, &bot_roots, &bot_flips, low_val.as_ref()),
        ) {
            (Ok(t), Ok(b)) => (t, b),
            _ => return unverified_signs(letter, marks, ends_parsed, UNVERIFIED_ERR),
        };
        signs.push(if top_neg ^ bot_neg { "-" } else { "+" }.to_string());

        if trouble.is_none() {
            let where_s = where_text(left, right)?;
            let mut best: Option<(Value, bool, String)> = None;

            for r in &excl_roots {
                let inside = match in_open(r, low_val.as_ref(), high_val.as_ref()) {
                    Ok(ok) => ok,
                    Err(_) => return unverified_signs(letter, marks, ends_parsed, UNVERIFIED_ERR),
                };
                if inside {
                    let msg = format!("it has no value at {}, {where_s}", fmt_value_exact(r));
                    best = Some((r.clone(), true, msg));
                    break;
                }
            }
            for (r, &flips) in top_roots.iter().zip(top_flips.iter()) {
                let inside = match in_open(r, low_val.as_ref(), high_val.as_ref()) {
                    Ok(ok) => ok,
                    Err(_) => return unverified_signs(letter, marks, ends_parsed, UNVERIFIED_ERR),
                };
                if inside {
                    let msg = if flips {
                        format!("it changes sign near {}, {where_s}", fmt_value_near(r))
                    } else {
                        format!("it is zero at {}, {where_s}", fmt_value_exact(r))
                    };
                    match &best {
                        None => best = Some((r.clone(), false, msg)),
                        Some((prev, _, _)) => {
                            if let Ok(Ordering::Less) = crate::approx::compare(r, prev) {
                                best = Some((r.clone(), false, msg));
                            }
                        }
                    }
                    break;
                }
            }
            if let Some((_, _, msg)) = best {
                trouble = Some(msg);
            }
        }
    }

    let mut out_marks = Vec::with_capacity(marks.len());
    for m in marks {
        let mv = m.exact.clone().into_value();
        let mut is = "";
        for r in &excl_roots {
            if matches!(crate::approx::compare(&mv, r), Ok(Ordering::Equal)) {
                is = "none";
                break;
            }
        }
        if is.is_empty() {
            for r in &top_roots {
                if matches!(crate::approx::compare(&mv, r), Ok(Ordering::Equal)) {
                    is = "0";
                    break;
                }
            }
        }
        out_marks.push(SignMark {
            at: m.at,
            label: plot_label_exact(&m.exact, m.decimal)?,
            is: is.to_string(),
        });
    }

    Ok(PlotOk::Signs {
        letter: letter.to_string(),
        signs,
        trouble,
        ends: build_ends(ends_parsed)?,
        marks: out_marks,
        confirmed: true,
    })
}

fn affine_of(shape: &Shape, var: char) -> Option<(Exact, Exact)> {
    match shape {
        Shape::Number(q) => Some((Exact::rational(Rational::zero()), Exact::rational(q.clone()))),
        Shape::Letter('π') => Some((
            Exact::rational(Rational::zero()),
            Exact::from_value(&Value::Pi(PiExpr::pi())).ok()?,
        )),
        Shape::Letter(c) if *c == var => Some((
            Exact::rational(Rational::one()),
            Exact::rational(Rational::zero()),
        )),
        Shape::Neg(inner) => {
            let (a, b) = affine_of(inner, var)?;
            Some((a.neg(), b.neg()))
        }
        Shape::Sum(items) => {
            let mut a = Exact::rational(Rational::zero());
            let mut b = Exact::rational(Rational::zero());
            for item in items {
                let (ai, bi) = affine_of(item, var)?;
                a = a.add(&ai).ok()?;
                b = b.add(&bi).ok()?;
            }
            Some((a, b))
        }
        Shape::Product(items) => {
            let mut a = Exact::rational(Rational::zero());
            let mut b = Exact::rational(Rational::one());
            for item in items {
                let (ai, bi) = affine_of(item, var)?;
                if !a.is_zero() && !ai.is_zero() {
                    return None;
                }
                let new_a = a.mul(&bi).ok()?.add(&b.mul(&ai).ok()?).ok()?;
                let new_b = b.mul(&bi).ok()?;
                a = new_a;
                b = new_b;
            }
            Some((a, b))
        }
        Shape::Division(num, den) => {
            let (na, nb) = affine_of(num, var)?;
            let (da, db) = affine_of(den, var)?;
            if !da.is_zero() || db.is_zero() {
                return None;
            }
            Some((na.div(&db).ok()?, nb.div(&db).ok()?))
        }
        _ => None,
    }
}

/// Match `c * sin(a*x + b)` or `c * cos(a*x + b)` with nonzero constant `c` and `a`.
/// Returns `(is_cos, coeff_neg, a, b)`.
fn match_affine_trig(shape: &Shape, var: char) -> Option<(bool, bool, Exact, Exact)> {
    match shape {
        Shape::Call(name @ ("sin" | "cos"), inner) => {
            let (a, b) = affine_of(inner, var)?;
            if a.is_zero() {
                return None;
            }
            Some((*name == "cos", false, a, b))
        }
        Shape::Neg(inner) => {
            let (is_cos, neg, a, b) = match_affine_trig(inner, var)?;
            Some((is_cos, !neg, a, b))
        }
        Shape::Product(items) => {
            let mut found: Option<(bool, bool, Exact, Exact)> = None;
            let mut neg = false;
            for item in items {
                if let Some(trig) = match_affine_trig(item, var) {
                    if found.is_some() {
                        return None;
                    }
                    found = Some(trig);
                } else {
                    let c = eval_exact_const(item).ok()?;
                    match c.sign().ok()? {
                        Ordering::Equal => return None,
                        Ordering::Less => neg = !neg,
                        Ordering::Greater => {}
                    }
                }
            }
            let (is_cos, tneg, a, b) = found?;
            Some((is_cos, tneg ^ neg, a, b))
        }
        Shape::Division(num, den) => {
            let (is_cos, tneg, a, b) = match_affine_trig(num, var)?;
            let c = eval_exact_const(den).ok()?;
            match c.sign().ok()? {
                Ordering::Equal => None,
                Ordering::Less => Some((is_cos, !tneg, a, b)),
                Ordering::Greater => Some((is_cos, tneg, a, b)),
            }
        }
        _ => None,
    }
}

fn exact_floor_int(v: &Exact) -> Option<BigInt> {
    if let Some(q) = v.as_scalar() {
        return Some(q.floor());
    }
    let val = v.clone().into_value();
    let (lo, hi) = crate::approx::bounds(&val, 60)?;
    let fl = lo.floor();
    let fh = hi.floor();
    if fl == fh {
        return Some(fl);
    }
    // Check boundary integer `fh` exactly.
    let cand = Exact::rational(Rational::new(fh.clone(), 1.into()).ok()?);
    match cmp_exact(v, &cand).ok()? {
        Ordering::Less => Some(fl),
        Ordering::Equal | Ordering::Greater => Some(fh),
    }
}

fn exact_ceil_int(v: &Exact) -> Option<BigInt> {
    if let Some(q) = v.as_scalar() {
        return Some(q.ceil());
    }
    let val = v.clone().into_value();
    let (lo, hi) = crate::approx::bounds(&val, 60)?;
    let cl = lo.ceil();
    let ch = hi.ceil();
    if cl == ch {
        return Some(cl);
    }
    let cand = Exact::rational(Rational::new(cl.clone(), 1.into()).ok()?);
    match cmp_exact(v, &cand).ok()? {
        Ordering::Greater => Some(ch),
        Ordering::Less | Ordering::Equal => Some(cl),
    }
}

#[allow(clippy::too_many_arguments)]
fn analyze_affine_trig_signs(
    letter: char,
    is_cos: bool,
    coeff_neg: bool,
    a: &Exact,
    b: &Exact,
    from: &ParsedNumber,
    to: &ParsedNumber,
    marks: &[ParsedNumber],
    ends_parsed: &[Option<ParsedNumber>; 2],
) -> Result<PlotOk, String> {
    let pi = match Exact::from_value(&Value::Pi(PiExpr::pi())) {
        Ok(v) => v,
        Err(_) => return unverified_signs(letter, marks, ends_parsed, UNVERIFIED_ERR),
    };
    let shift = if is_cos {
        Rational::from_ratio(1, 2).map_err(|e| e.to_string())?
    } else {
        Rational::zero()
    };
    let shift_ex = Exact::rational(shift.clone());

    let a_sign = match a.sign() {
        Ok(s) if !s.is_eq() => s,
        _ => return unverified_signs(letter, marks, ends_parsed, UNVERIFIED_ERR),
    };
    let u_a = match a.mul(&from.exact).and_then(|v| v.add(b)) {
        Ok(v) => v,
        Err(_) => return unverified_signs(letter, marks, ends_parsed, UNVERIFIED_ERR),
    };
    let u_b = match a.mul(&to.exact).and_then(|v| v.add(b)) {
        Ok(v) => v,
        Err(_) => return unverified_signs(letter, marks, ends_parsed, UNVERIFIED_ERR),
    };
    let (u_lo, u_hi) = if a_sign.is_gt() {
        (u_a, u_b)
    } else {
        (u_b, u_a)
    };

    let w_lo = match u_lo.div(&pi).and_then(|v| v.add(&shift_ex.clone().neg())) {
        Ok(v) => v,
        Err(_) => return unverified_signs(letter, marks, ends_parsed, UNVERIFIED_ERR),
    };
    let w_hi = match u_hi.div(&pi).and_then(|v| v.add(&shift_ex.clone().neg())) {
        Ok(v) => v,
        Err(_) => return unverified_signs(letter, marks, ends_parsed, UNVERIFIED_ERR),
    };

    let (Some(lo_floor), Some(hi_ceil)) = (exact_floor_int(&w_lo), exact_ceil_int(&w_hi)) else {
        return unverified_signs(letter, marks, ends_parsed, UNVERIFIED_ERR);
    };
    let span = &hi_ceil - &lo_floor;
    if span > BigInt::from(MAX_TRIG_ZEROS + 2) {
        return unverified_signs(
            letter,
            marks,
            ends_parsed,
            format!("it has more than {MAX_TRIG_ZEROS} zeros on this stretch"),
        );
    }

    let mut x_zeros: Vec<Exact> = Vec::new();
    let mut n = lo_floor.clone();
    while n <= hi_ceil {
        let n_rat = match Rational::new(n.clone(), 1.into()) {
            Ok(q) => q,
            Err(_) => return unverified_signs(letter, marks, ends_parsed, UNVERIFIED_ERR),
        };
        let u_zero = match Exact::rational(n_rat + shift.clone()).mul(&pi) {
            Ok(v) => v,
            Err(_) => return unverified_signs(letter, marks, ends_parsed, UNVERIFIED_ERR),
        };
        if cmp_exact(&u_zero, &u_lo)?.is_gt() && cmp_exact(&u_zero, &u_hi)?.is_lt() {
            if x_zeros.len() >= MAX_TRIG_ZEROS {
                return unverified_signs(
                    letter,
                    marks,
                    ends_parsed,
                    format!("it has more than {MAX_TRIG_ZEROS} zeros on this stretch"),
                );
            }
            let x_zero = match u_zero.add(&b.clone().neg()).and_then(|v| v.div(a)) {
                Ok(v) => v,
                Err(_) => return unverified_signs(letter, marks, ends_parsed, UNVERIFIED_ERR),
            };
            x_zeros.push(x_zero);
        }
        n += 1;
    }
    if a_sign.is_lt() {
        x_zeros.reverse();
    }

    // Sign immediately above u_lo:
    // For sin (shift = 0): floor(u_lo / π) even -> +, odd -> -.
    // For cos (shift = 1/2): floor(u_lo / π - 1/2) even -> -, odd -> +.
    let two = BigInt::from(2);
    let lo_odd = !(&lo_floor % &two).is_zero();
    let u_lo_right_neg = if is_cos { !lo_odd } else { lo_odd };
    let mut base_neg = u_lo_right_neg ^ coeff_neg;
    if a_sign.is_lt() && x_zeros.len() % 2 == 1 {
        base_neg = !base_neg;
    }

    let mut signs = Vec::with_capacity(marks.len() + 1);
    let mut trouble: Option<String> = None;

    for i in 0..=marks.len() {
        let left = if i > 0 {
            Some(&marks[i - 1])
        } else {
            ends_parsed[0].as_ref()
        };
        let right = if i < marks.len() {
            Some(&marks[i])
        } else {
            ends_parsed[1].as_ref()
        };
        let mut passed = 0usize;
        let mut first_inside: Option<&Exact> = None;
        for z in &x_zeros {
            if let Some(l) = left {
                if !cmp_exact(z, &l.exact)?.is_gt() {
                    passed += 1;
                    continue;
                }
            }
            if let Some(r) = right {
                if cmp_exact(z, &r.exact)?.is_lt() && first_inside.is_none() {
                    first_inside = Some(z);
                }
            }
        }
        let stretch_neg = base_neg ^ (passed % 2 == 1);
        signs.push(if stretch_neg { "-" } else { "+" }.to_string());
        if trouble.is_none() {
            if let Some(z) = first_inside {
                let z_label = plot_label_exact(z, false)?;
                trouble = Some(format!(
                    "it changes sign near {z_label}, {}",
                    where_text(left, right)?
                ));
            }
        }
    }

    let mut out_marks = Vec::with_capacity(marks.len());
    for m in marks {
        let mut is = "";
        for z in &x_zeros {
            if cmp_exact(&m.exact, z)?.is_eq() {
                is = "0";
                break;
            }
        }
        out_marks.push(SignMark {
            at: m.at,
            label: plot_label_exact(&m.exact, m.decimal)?,
            is: is.to_string(),
        });
    }

    Ok(PlotOk::Signs {
        letter: letter.to_string(),
        signs,
        trouble,
        ends: build_ends(ends_parsed)?,
        marks: out_marks,
        confirmed: true,
    })
}

fn parse_plot_number(value: &PlotInput) -> Result<ParsedNumber, String> {
    let (exact, decimal) = match value {
        PlotInput::Int(n) => {
            check_safe_i64(*n)?;
            (Exact::rational(Rational::from_i64(*n)), false)
        }
        PlotInput::Uint(n) => {
            if *n > MAX_SAFE_INT as u64 {
                return Err(UNSAFE_INT_ERR.into());
            }
            (Exact::rational(Rational::from_i64(*n as i64)), false)
        }
        PlotInput::Number(n) => {
            if !n.is_finite() {
                return Err(NOT_A_NUM_ERR.into());
            }
            if n.fract() == 0.0 && n.abs() > MAX_SAFE_INT as f64 {
                return Err(UNSAFE_INT_ERR.into());
            }
            let raw = format!("{n}");
            let q = Rational::parse_exponent_form(&raw).map_err(|_| NOT_A_NUM_ERR.to_string())?;
            (Exact::rational(q), n.fract() != 0.0)
        }
        PlotInput::Text(s) => {
            let trimmed = s.trim();
            if trimmed.is_empty() || trimmed.contains(['$', '¢', '€', '£', '¥', '°', '%']) {
                return Err(NUM_READ_ERR.into());
            }
            let decimal = has_digit_dot_digit(trimmed);
            let exact = if let Ok(q) = Rational::parse_written(trimmed) {
                Exact::rational(q)
            } else {
                let norm = plot_text(trimmed).map_err(|_| NUM_READ_ERR.to_string())?;
                let shape = parse_with(&norm, true, true).ok_or_else(|| NUM_READ_ERR.to_string())?;
                eval_exact_const(&shape).map_err(|_| NUM_READ_ERR.to_string())?
            };
            (exact, decimal)
        }
    };
    let at = exact_to_f64(&exact).ok_or_else(|| NOT_A_NUM_ERR.to_string())?;
    if !at.is_finite() {
        return Err(NOT_A_NUM_ERR.into());
    }
    let pi = matches!(exact.fraction_and_pi(), Some((_, 1)));
    Ok(ParsedNumber {
        exact,
        at,
        decimal,
        pi,
    })
}

fn parse_plot_angle(value: &PlotInput) -> Result<ParsedAngle, String> {
    match value {
        PlotInput::Int(_) | PlotInput::Uint(_) | PlotInput::Number(_) => {
            let n = parse_plot_number(value)?;
            let label = plot_label_exact(&n.exact, n.decimal)?;
            Ok(ParsedAngle {
                radians: n.exact,
                at: n.at,
                degrees: false,
                decimal: n.decimal,
                label,
            })
        }
        PlotInput::Text(s) => {
            let text = s.trim();
            let (in_deg, body) = strip_degree_suffix(text);
            let n = parse_plot_number(&PlotInput::Text(body.to_string()))?;
            let (radians, at, label) = if in_deg {
                let pi = Exact::from_value(&Value::Pi(PiExpr::pi())).map_err(|e| e.to_string())?;
                let rad = n
                    .exact
                    .mul(&pi)
                    .and_then(|v| v.div(&Exact::rational(Rational::from_i64(180))))
                    .map_err(|e| e.to_string())?;
                let label = format!("{}°", plot_label_exact(&n.exact, n.decimal)?);
                (rad, n.at * std::f64::consts::PI / 180.0, label)
            } else {
                let label = plot_label_exact(&n.exact, n.decimal)?;
                (n.exact, n.at, label)
            };
            Ok(ParsedAngle {
                radians,
                at,
                degrees: in_deg,
                decimal: n.decimal,
                label,
            })
        }
    }
}

fn strip_degree_suffix(text: &str) -> (bool, &str) {
    if let Some(rest) = text.strip_suffix('°') {
        return (true, rest.trim_end());
    }
    for word in ["degrees", "deg"] {
        if let Some(rest) = text.strip_suffix(word) {
            if rest.is_empty()
                || !rest
                    .chars()
                    .next_back()
                    .is_some_and(|c| c.is_ascii_alphanumeric() || c == '_')
            {
                return (true, rest.trim_end());
            }
        }
    }
    (false, text)
}

fn exact_deg_from_radians(radians: &Exact) -> Option<Rational> {
    if radians.is_zero() {
        return Some(Rational::zero());
    }
    match radians.fraction_and_pi() {
        Some((k, 1)) => Some(k * Rational::from_i64(180)),
        _ => None,
    }
}

fn has_digit_dot_digit(s: &str) -> bool {
    let bytes = s.as_bytes();
    bytes.windows(3).any(|w| w[0].is_ascii_digit() && w[1] == b'.' && w[2].is_ascii_digit())
}

/// Minimal pre-normalization before `expression::parse_with(raw, true, true)`.
fn plot_text(text: &str) -> Result<String, String> {
    let replaced = text
        .replace("**", "^")
        .replace('∛', "√[3]")
        .replace('∜', "√[4]");
    Ok(replace_word_constants(&replaced))
}

fn replace_word_constants(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut chars = s.chars().peekable();
    let mut prev: Option<char> = None;
    while let Some(c) = chars.next() {
        if c == 'p' || c == 't' {
            let word_ok_before = !prev.is_some_and(|p| p.is_ascii_alphabetic() || p == '\\');
            if word_ok_before {
                let mut look = chars.clone();
                let target = if c == 'p' { "i" } else { "heta" };
                let mut matched = true;
                for tc in target.chars() {
                    if look.next() != Some(tc) {
                        matched = false;
                        break;
                    }
                }
                let word_ok_after = !look.peek().is_some_and(|ch| ch.is_ascii_alphabetic());
                if matched && word_ok_after {
                    for _ in target.chars() {
                        chars.next();
                    }
                    let sym = if c == 'p' { 'π' } else { 'θ' };
                    out.push(sym);
                    prev = Some(sym);
                    continue;
                }
            }
        }
        out.push(c);
        prev = Some(c);
    }
    out
}

fn strip_signs_lead(text: &str) -> &str {
    let s = text.trim_start();
    let mut chars = s.chars();
    let Some(first) = chars.next() else {
        return text;
    };
    if !first.is_ascii_alphabetic() {
        return text;
    }
    let mut rest = chars.as_str();
    for _ in 0..2 {
        if let Some(after) = rest.strip_prefix('\'') {
            rest = after;
        }
    }
    rest = rest.trim_start();
    let Some(after_open) = rest.strip_prefix('(') else {
        return text;
    };
    let after_open = after_open.trim_start();
    let mut inner = after_open.chars();
    let Some(arg) = inner.next() else {
        return text;
    };
    if !arg.is_ascii_alphabetic() {
        return text;
    }
    let after_arg = inner.as_str().trim_start();
    let Some(after_close) = after_arg.strip_prefix(')') else {
        return text;
    };
    let after_close = after_close.trim_start();
    match after_close.strip_prefix('=') {
        Some(rhs) => rhs,
        None => text,
    }
}

fn eval_exact_const(shape: &Shape) -> Result<Exact, String> {
    match shape {
        Shape::Number(q) => Ok(Exact::rational(q.clone())),
        Shape::Letter('π') => Exact::from_value(&Value::Pi(PiExpr::pi())).map_err(|e| e.to_string()),
        Shape::Letter(_) | Shape::Call(_, _) => Err(NUM_READ_ERR.into()),
        Shape::Neg(a) => Ok(eval_exact_const(a)?.neg()),
        Shape::Sum(xs) => xs.iter().try_fold(Exact::rational(Rational::zero()), |acc, item| {
            acc.add(&eval_exact_const(item)?).map_err(|e| e.to_string())
        }),
        Shape::Product(xs) => xs.iter().try_fold(Exact::rational(Rational::one()), |acc, item| {
            acc.mul(&eval_exact_const(item)?).map_err(|e| e.to_string())
        }),
        Shape::Division(a, b) => {
            let num = eval_exact_const(a)?;
            let den = eval_exact_const(b)?;
            num.div(&den).map_err(|e| e.to_string())
        }
        Shape::Root(n, a) => {
            let inner = eval_exact_const(a)?;
            inner.root((*n).into()).map_err(|e| e.to_string())
        }
        Shape::Power(a, b) => {
            let base = eval_exact_const(a)?;
            let exp_exact = eval_exact_const(b)?;
            let exp = exp_exact.as_scalar().ok_or_else(|| NUM_READ_ERR.to_string())?;
            let p = exp.numer().to_i32().ok_or_else(|| NUM_READ_ERR.to_string())?;
            let q = exp.denom().to_u32().ok_or_else(|| NUM_READ_ERR.to_string())?;
            if q == 1 {
                return base.pow(p).map_err(|e| e.to_string());
            }
            if !(1..=64).contains(&q) || p.unsigned_abs() > 256 {
                return Err(NUM_READ_ERR.into());
            }
            let powered = base.pow(p).map_err(|e| e.to_string())?;
            powered.root(q).map_err(|e| e.to_string())
        }
    }
}

fn exact_to_f64(exact: &Exact) -> Option<f64> {
    if exact.is_zero() {
        return Some(0.0);
    }
    let val = exact.clone().into_value();
    if let Value::Rational(q) = &val {
        return q.to_f64_approx();
    }
    let half = Rational::from_ratio(1, 2).ok()?;
    let tol = Rational::from_ratio(1, 100_000_000_000_000_000).ok()?;
    for k in [30u32, 60, 120, 200] {
        let (lo, hi) = crate::approx::bounds(&val, k)?;
        let width = hi.clone() - lo.clone();
        let size = lo.abs().max(hi.abs());
        if width <= size * tol.clone() || k == 200 {
            let mid = (lo + hi) * half;
            return mid.to_f64_approx();
        }
    }
    None
}

fn plot_label_exact(exact: &Exact, decimal: bool) -> Result<String, String> {
    if let Some(q) = exact.as_scalar() {
        if decimal {
            if let Ok(text) = q.format_decimal() {
                return Ok(group_decimal_whole(&text));
            }
        }
        if q.is_integer() {
            return Ok(group_whole(&q.numer().to_string()));
        }
        return Ok(q.format_mixed());
    }
    let latex = exact
        .clone()
        .into_value()
        .format_latex(None)
        .map_err(|e| e.to_string())?;
    Ok(label_math(&latex))
}

fn group_whole(s: &str) -> String {
    let (sign, digits) = match s.strip_prefix('-') {
        Some(rest) => ("-", rest),
        None => ("", s),
    };
    if digits.len() <= 4 || !digits.bytes().all(|b| b.is_ascii_digit()) {
        return s.to_string();
    }
    let mut out = String::with_capacity(s.len() + digits.len() / 3);
    out.push_str(sign);
    for (i, ch) in digits.bytes().enumerate() {
        if i > 0 && (digits.len() - i).is_multiple_of(3) {
            out.push(',');
        }
        out.push(ch as char);
    }
    out
}

fn group_decimal_whole(s: &str) -> String {
    match s.split_once('.') {
        Some((whole, frac)) => format!("{}.{frac}", group_whole(whole)),
        None => group_whole(s),
    }
}

fn near_3(n: f64) -> String {
    let rounded = (n * 1000.0).round() / 1000.0;
    let mut s = format!("{rounded:.3}");
    if s.contains('.') {
        while s.ends_with('0') {
            s.pop();
        }
        if s.ends_with('.') {
            s.pop();
        }
    }
    if s == "-0" {
        "0".to_string()
    } else {
        s
    }
}

fn round_2(n: f64) -> String {
    let rounded = (n * 100.0).round() / 100.0;
    if rounded == 0.0 {
        return "0".to_string();
    }
    let mut s = format!("{rounded:.2}");
    if s.contains('.') {
        while s.ends_with('0') {
            s.pop();
        }
        if s.ends_with('.') {
            s.pop();
        }
    }
    if s == "-0" {
        "0".to_string()
    } else {
        s
    }
}

fn listed_letters(names: &BTreeSet<char>) -> String {
    let items: Vec<String> = names.iter().map(|c| c.to_string()).collect();
    match items.len() {
        0 => String::new(),
        1 => items[0].clone(),
        2 => format!("{} and {}", items[0], items[1]),
        _ => format!("{}, and {}", items[..items.len() - 1].join(", "), items[items.len() - 1]),
    }
}

fn check_plot_functions(shape: &Shape) -> Result<(), String> {
    match shape {
        Shape::Number(_) | Shape::Letter(_) => Ok(()),
        Shape::Root(_, x) | Shape::Neg(x) => check_plot_functions(x),
        Shape::Call(name, x) => {
            if !matches!(
                *name,
                "sin" | "cos" | "tan" | "sec" | "csc" | "cot" | "asin" | "acos" | "atan" | "ln" | "exp" | "abs"
            ) {
                return Err(format!("it has {name}, which is not drawn here"));
            }
            check_plot_functions(x)
        }
        Shape::Sum(xs) | Shape::Product(xs) => xs.iter().try_for_each(check_plot_functions),
        Shape::Division(a, b) | Shape::Power(a, b) => {
            check_plot_functions(a)?;
            check_plot_functions(b)
        }
    }
}

/// Format the LaTeX subset emitted by `Exact::format_latex(None)` into plain Unicode plot labels:
/// `\sqrt[n]{...}`, `\sqrt{...}`, `\frac{...}{...}`, `\pi`, `^{...}`, and single-space collapsing.
fn label_math(text: &str) -> String {
    if !text.contains('\\') && !text.contains('^') {
        return text.to_string();
    }
    let mut out = text.replace("\\(", "").replace("\\)", "").replace("\\left", "").replace("\\right", "");
    out = replace_superscripts(&out);
    loop {
        let before = out.clone();
        out = replace_sqrt_once(&out);
        out = replace_frac_once(&out);
        if out == before {
            break;
        }
    }
    out.replace("\\pi ", "π")
        .replace("\\pi", "π")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn raised_char(c: char) -> Option<char> {
    Some(match c {
        '0' => '⁰', '1' => '¹', '2' => '²', '3' => '³', '4' => '⁴',
        '5' => '⁵', '6' => '⁶', '7' => '⁷', '8' => '⁸', '9' => '⁹',
        '+' => '⁺', '-' | '−' => '⁻', '(' => '⁽', ')' => '⁾',
        _ => return None,
    })
}

fn replace_superscripts(s: &str) -> String {
    let chars: Vec<char> = s.chars().collect();
    let mut out = String::with_capacity(s.len());
    let mut i = 0;
    while i < chars.len() {
        if chars[i] == '^' && i + 1 < chars.len() {
            if chars[i + 1] == '{' {
                if let Some(close_rel) = chars[i + 2..].iter().position(|&c| c == '}' || c == '{' || c == '\\') {
                    if chars[i + 2 + close_rel] == '}' {
                        let inside: String = chars[i + 2..i + 2 + close_rel].iter().filter(|c| !c.is_whitespace()).collect();
                        if !inside.is_empty() && inside.chars().all(|c| raised_char(c).is_some()) {
                            for c in inside.chars() {
                                out.push(raised_char(c).unwrap());
                            }
                            i += 3 + close_rel;
                            continue;
                        }
                    }
                }
            } else if let Some(mapped) = raised_char(chars[i + 1]) {
                out.push(mapped);
                i += 2;
                continue;
            }
        }
        out.push(chars[i]);
        i += 1;
    }
    out
}

fn find_flat_brace_group(s: &str) -> Option<(&str, &str)> {
    let after = s.strip_prefix('{')?;
    for (pos, ch) in after.char_indices() {
        if ch == '{' {
            return None;
        }
        if ch == '}' {
            return Some((&after[..pos], &after[pos + 1..]));
        }
    }
    None
}

fn is_plain_one(s: &str) -> bool {
    if s == "\\pi" || s == "π" {
        return true;
    }
    !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit())
}

fn replace_sqrt_once(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut rest = s;
    while let Some(pos) = rest.find("\\sqrt") {
        out.push_str(&rest[..pos]);
        let after_kw = &rest[pos + 5..];
        let (index, after_idx) = if let Some(b) = after_kw.strip_prefix('[') {
            match b.find(']').filter(|&c| c > 0 && b[..c].bytes().all(|x| x.is_ascii_digit())) {
                Some(c) => (Some(&b[..c]), &b[c + 1..]),
                None => { out.push_str("\\sqrt"); rest = after_kw; continue; }
            }
        } else {
            (None, after_kw)
        };
        if let Some((inside, tail)) = find_flat_brace_group(after_idx) {
            let sign = match index {
                None | Some("2") => "√".to_string(),
                Some("3") => "∛".to_string(),
                Some("4") => "∜".to_string(),
                Some(n) => format!("√[{n}]"),
            };
            let trimmed = inside.trim();
            if is_plain_one(trimmed) {
                out.push_str(&format!("{sign}{trimmed}"));
            } else {
                out.push_str(&format!("{sign}({inside})"));
            }
            rest = tail;
            continue;
        }
        out.push_str("\\sqrt");
        rest = after_kw;
    }
    out.push_str(rest);
    out
}

fn replace_frac_once(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut rest = s;
    while let Some(pos) = rest.find("\\frac") {
        out.push_str(&rest[..pos]);
        let after_kw = &rest[pos + 5..];
        if let Some((top, after_top)) = find_flat_brace_group(after_kw) {
            if let Some((bottom, tail)) = find_flat_brace_group(after_top) {
                if out.bytes().last().is_some_and(|b| b.is_ascii_digit()) {
                    out.push(' ');
                }
                if top.contains(" + ") || top.contains(" - ") {
                    out.push_str(&format!("({top})"));
                } else {
                    out.push_str(top);
                }
                out.push('/');
                let btrim = bottom.trim();
                if is_plain_one(btrim) {
                    out.push_str(btrim);
                } else {
                    out.push_str(&format!("({bottom})"));
                }
                rest = tail;
                continue;
            }
        }
        out.push_str("\\frac");
        rest = after_kw;
    }
    out.push_str(rest);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn near(a: f64, b: f64, tol: f64) -> bool {
        (a - b).abs() <= tol
    }

    #[test]
    fn number_and_label_cover_exact_forms() {
        let cases = [
            (PlotInput::Int(3), 3.0, false, false, "3"),
            (PlotInput::Int(500_000), 500_000.0, false, false, "500,000"),
            (PlotInput::Int(1990), 1990.0, false, false, "1990"),
            (PlotInput::Text("3/4".into()), 0.75, false, false, "3/4"),
            (PlotInput::Text("1 1/2".into()), 1.5, false, false, "1 1/2"),
            (PlotInput::Text("0.25".into()), 0.25, true, false, "0.25"),
            (PlotInput::Text("π/2".into()), std::f64::consts::FRAC_PI_2, false, true, "π/2"),
            (PlotInput::Text("-2π".into()), -2.0 * std::f64::consts::PI, false, true, "-2π"),
            (PlotInput::Text("3pi/4".into()), 3.0 * std::f64::consts::PI / 4.0, false, true, "3π/4"),
            (PlotInput::Text("√3/2".into()), 3.0_f64.sqrt() / 2.0, false, false, "√3/2"),
            (PlotInput::Text("sqrt(2)".into()), std::f64::consts::SQRT_2, false, false, "√2"),
            (PlotInput::Text("cbrt(2)".into()), 2.0_f64.cbrt(), false, false, "∛2"),
            (PlotInput::Text("cbrt(-8)".into()), -2.0, false, false, "-2"),
            (PlotInput::Text("500,000".into()), 500_000.0, false, false, "500,000"),
        ];
        for (input, want_at, want_dec, want_pi, want_label) in cases {
            match handle(PlotRequest::Number { value: input.clone() }) {
                PlotResponse::Ok {
                    ok: true,
                    data: PlotOk::Number { at, decimal, pi, label, exact },
                } => {
                    assert!(near(at, want_at, 1e-12), "{input:?}: got {at}, want {want_at}");
                    assert_eq!((decimal, pi, label.as_str(), exact), (want_dec, want_pi, want_label, true), "{input:?}");
                }
                other => panic!("unexpected for {input:?}: {other:?}"),
            }
            match handle(PlotRequest::Label { value: input.clone(), decimal: None }) {
                PlotResponse::Ok { ok: true, data: PlotOk::Label { label } } => {
                    assert_eq!(label, want_label, "label for {input:?}");
                }
                other => panic!("unexpected label for {input:?}: {other:?}"),
            }
        }
    }

    #[test]
    fn number_rejects_invalid_non_finite_and_unsafe_inputs() {
        for bad in [
            PlotInput::Text("three".into()),
            PlotInput::Text("".into()),
            PlotInput::Text("150°".into()),
            PlotInput::Text("e".into()),
            PlotInput::Text("sin(1)".into()),
            PlotInput::Text("sqrt(-1)".into()),
        ] {
            match handle(PlotRequest::Number { value: bad.clone() }) {
                PlotResponse::Err { ok: false, error } => {
                    assert!(error.contains("it is not a number the kit can read"), "{bad:?}: {error}");
                }
                other => panic!("expected error for {bad:?}, got {other:?}"),
            }
        }
        for bad in [PlotInput::Number(f64::NAN), PlotInput::Number(f64::INFINITY)] {
            match handle(PlotRequest::Number { value: bad.clone() }) {
                PlotResponse::Err { ok: false, error } => {
                    assert_eq!(error, NOT_A_NUM_ERR, "{bad:?}");
                }
                other => panic!("expected error for {bad:?}, got {other:?}"),
            }
        }
        for bad in [PlotInput::Int(MAX_SAFE_INT + 1), PlotInput::Number(9_007_199_254_740_992.0)] {
            match handle(PlotRequest::Number { value: bad.clone() }) {
                PlotResponse::Err { ok: false, error } => {
                    assert!(error.contains("safe JavaScript integer"), "{bad:?}: {error}");
                }
                other => panic!("expected unsafe int error for {bad:?}, got {other:?}"),
            }
        }
    }

    #[test]
    fn step_and_ratio_labels_use_exact_arithmetic() {
        match handle(PlotRequest::StepLabel {
            base: PlotInput::Text("0".into()),
            step: PlotInput::Text("π/2".into()),
            n: 3,
            decimal: Some(false),
        }) {
            PlotResponse::Ok {
                data: PlotOk::StepLabel { label, exact, .. }, ..
            } => {
                assert_eq!((label.as_str(), exact), ("3π/2", true));
            }
            other => panic!("{other:?}"),
        }
        match handle(PlotRequest::StepLabel {
            base: PlotInput::Int(0),
            step: PlotInput::Int(50_000),
            n: 10,
            decimal: Some(false),
        }) {
            PlotResponse::Ok {
                data: PlotOk::StepLabel { label, .. }, ..
            } => assert_eq!(label, "500,000"),
            other => panic!("{other:?}"),
        }
        match handle(PlotRequest::StepLabel {
            base: PlotInput::Text("3.2".into()),
            step: PlotInput::Text("0.4".into()),
            n: -2,
            decimal: Some(true),
        }) {
            PlotResponse::Ok {
                data: PlotOk::StepLabel { label, .. }, ..
            } => assert_eq!(label, "2.4"),
            other => panic!("{other:?}"),
        }
        match handle(PlotRequest::RatioLabel {
            base: Some(PlotInput::Text("2π".into())),
            num: 3,
            den: 12,
            decimal: Some(false),
        }) {
            PlotResponse::Ok {
                data: PlotOk::RatioLabel { label, .. }, ..
            } => assert_eq!(label, "π/2"),
            other => panic!("{other:?}"),
        }
        match handle(PlotRequest::RatioLabel {
            base: Some(PlotInput::Int(360)),
            num: 1,
            den: 8,
            decimal: Some(false),
        }) {
            PlotResponse::Ok {
                data: PlotOk::RatioLabel { label, .. }, ..
            } => assert_eq!(label, "45"),
            other => panic!("{other:?}"),
        }
        match handle(PlotRequest::RatioLabel {
            base: None,
            num: 1,
            den: 0,
            decimal: None,
        }) {
            PlotResponse::Err { ok: false, error } => assert_eq!(error, "division by zero"),
            other => panic!("{other:?}"),
        }
    }

    #[test]
    fn angle_and_unit_circle_match_js_contract() {
        match handle(PlotRequest::Angle { value: PlotInput::Text("150°".into()) }) {
            PlotResponse::Ok {
                data: PlotOk::Angle { at, degrees, label, exact_label, .. }, ..
            } => {
                assert!(near(at, 5.0 * std::f64::consts::PI / 6.0, 1e-12));
                assert_eq!((degrees, label.as_str(), exact_label.as_str()), (true, "150°", "5π/6"));
            }
            other => panic!("{other:?}"),
        }
        match handle(PlotRequest::Angle { value: PlotInput::Text("5π/6".into()) }) {
            PlotResponse::Ok {
                data: PlotOk::Angle { at, degrees, label, .. }, ..
            } => {
                assert!(near(at, 5.0 * std::f64::consts::PI / 6.0, 1e-12));
                assert_eq!((degrees, label.as_str()), (false, "5π/6"));
            }
            other => panic!("{other:?}"),
        }

        let unit_cases = [
            ("150°", "-√3/2", "1/2", true),
            ("5π/6", "-√3/2", "1/2", true),
            ("0°", "1", "0", true),
            ("90°", "0", "1", true),
            ("225°", "-√2/2", "-√2/2", true),
            ("-π/3", "1/2", "-√3/2", true),
            ("π", "-1", "0", true),
            ("300°", "1/2", "-√3/2", true),
            ("40°", "0.766", "0.643", false),
            ("1", "0.54", "0.841", false),
            ("15°", "√2/4 + √6/4", "√6/4 - √2/4", true),
            ("18°", "(√(10 + 2√5))/4", "√5/4 - 1/4", true),
            ("45/2°", "(√(2 + √2))/2", "(√(2 - √2))/2", true),
        ];
        for (angle, want_cos, want_sin, want_exact) in unit_cases {
            match handle(PlotRequest::Unit { value: PlotInput::Text(angle.into()) }) {
                PlotResponse::Ok {
                    data: PlotOk::Unit { at, x, y, cos, sin, exact, .. }, ..
                } => {
                    assert_eq!((cos.as_str(), sin.as_str(), exact), (want_cos, want_sin, want_exact), "{angle}");
                    assert!(near(x, at.cos(), 1e-12) && near(y, at.sin(), 1e-12), "{angle}");
                }
                other => panic!("{angle}: {other:?}"),
            }
        }
    }

    #[test]
    fn signs_handles_polynomials_rationals_odd_roots_and_errors() {
        match handle(PlotRequest::Signs {
            expr: "3x^2 - 6x - 9".into(),
            at: vec![PlotInput::Int(3), PlotInput::Int(-1)],
            from: None,
            to: None,
        }) {
            PlotResponse::Ok {
                data: PlotOk::Signs { letter, signs, trouble, marks, .. }, ..
            } => {
                assert_eq!(letter, "x");
                assert_eq!(signs, vec!["+", "-", "+"]);
                assert_eq!(trouble, None);
                assert_eq!(marks.iter().map(|m| (m.label.as_str(), m.is.as_str())).collect::<Vec<_>>(), vec![("-1", "0"), ("3", "0")]);
            }
            other => panic!("{other:?}"),
        }

        match handle(PlotRequest::Signs {
            expr: "(x - 2)/(x + 1)".into(),
            at: vec![PlotInput::Int(-1), PlotInput::Int(2)],
            from: None,
            to: None,
        }) {
            PlotResponse::Ok {
                data: PlotOk::Signs { signs, marks, .. }, ..
            } => {
                assert_eq!(signs, vec!["+", "-", "+"]);
                assert_eq!(marks.iter().map(|m| m.is.as_str()).collect::<Vec<_>>(), vec!["none", "0"]);
            }
            other => panic!("{other:?}"),
        }

        match handle(PlotRequest::Signs {
            expr: "f'(x) = (x - 1)^2 (x + 2)".into(),
            at: vec![PlotInput::Int(-2), PlotInput::Int(1)],
            from: None,
            to: None,
        }) {
            PlotResponse::Ok { data: PlotOk::Signs { signs, .. }, .. } => {
                assert_eq!(signs, vec!["-", "+", "+"]);
            }
            other => panic!("{other:?}"),
        }

        match handle(PlotRequest::Signs {
            expr: "cbrt(x)".into(),
            at: vec![PlotInput::Int(-8), PlotInput::Int(0)],
            from: None,
            to: None,
        }) {
            PlotResponse::Ok { data: PlotOk::Signs { signs, marks, .. }, .. } => {
                assert_eq!(signs, vec!["-", "-", "+"]);
                assert_eq!(marks.iter().map(|m| m.is.as_str()).collect::<Vec<_>>(), vec!["", "0"]);
            }
            other => panic!("{other:?}"),
        }

        match handle(PlotRequest::Signs {
            expr: "cos(x)".into(),
            at: vec![PlotInput::Text("π/2".into()), PlotInput::Text("3π/2".into())],
            from: Some(PlotInput::Int(0)),
            to: Some(PlotInput::Text("2π".into())),
        }) {
            PlotResponse::Ok { data: PlotOk::Signs { signs, ends, trouble, .. }, .. } => {
                assert_eq!(signs, vec!["+", "-", "+"]);
                assert_eq!(ends.iter().map(|e| e.as_ref().map(|x| x.label.as_str())).collect::<Vec<_>>(), vec![Some("0"), Some("2π")]);
                assert_eq!(trouble, None);
            }
            other => panic!("{other:?}"),
        }

        match handle(PlotRequest::Signs {
            expr: "cos(x)".into(),
            at: vec![PlotInput::Text("π/2".into())],
            from: Some(PlotInput::Int(0)),
            to: Some(PlotInput::Text("2π".into())),
        }) {
            PlotResponse::Ok { data: PlotOk::Signs { trouble: Some(msg), .. }, .. } => {
                assert!(msg.ends_with("between π/2 and 2π"), "{msg}");
            }
            other => panic!("{other:?}"),
        }

        match handle(PlotRequest::Signs {
            expr: "x + y".into(),
            at: vec![PlotInput::Int(0)],
            from: None,
            to: None,
        }) {
            PlotResponse::Err { ok: false, error } => {
                assert_eq!(error, "it has the letters x and y, and a sign chart is of an expression in one letter");
            }
            other => panic!("{other:?}"),
        }
    }

    #[test]
    fn signs_exact_table_covers_completeness_constants_holes_trig_and_unverified() {
        struct Case {
            expr: &'static str,
            at: Vec<PlotInput>,
            from: Option<PlotInput>,
            to: Option<PlotInput>,
            want_confirmed: bool,
            want_signs: Option<Vec<&'static str>>,
            want_marks: Option<Vec<&'static str>>,
            want_trouble_contains: Option<&'static str>,
            want_no_trouble: bool,
        }
        let txt = |s: &str| PlotInput::Text(s.into());
        let cases = vec![
            Case {
                expr: "(x-1)*(x-1001/1000)*(x+2)",
                at: vec![txt("-2"), txt("1")],
                from: None,
                to: None,
                want_confirmed: true,
                want_signs: Some(vec!["-", "+", "-"]),
                want_marks: Some(vec!["0", "0"]),
                want_trouble_contains: Some("1.001"),
                want_no_trouble: false,
            },
            Case {
                expr: "(x-1)*(x-1001/1000)*(x+2)",
                at: vec![txt("-2"), txt("1"), txt("1001/1000")],
                from: None,
                to: None,
                want_confirmed: true,
                want_signs: Some(vec!["-", "+", "-", "+"]),
                want_marks: Some(vec!["0", "0", "0"]),
                want_trouble_contains: None,
                want_no_trouble: true,
            },
            Case {
                expr: "(x-3)^2",
                at: vec![],
                from: None,
                to: None,
                want_confirmed: true,
                want_signs: Some(vec!["+"]),
                want_marks: Some(vec![]),
                want_trouble_contains: Some("it is zero at 3"),
                want_no_trouble: false,
            },
            Case {
                expr: "(x-3)^2",
                at: vec![PlotInput::Int(3)],
                from: None,
                to: None,
                want_confirmed: true,
                want_signs: Some(vec!["+", "+"]),
                want_marks: Some(vec!["0"]),
                want_trouble_contains: None,
                want_no_trouble: true,
            },
            Case {
                expr: "5",
                at: vec![],
                from: None,
                to: None,
                want_confirmed: true,
                want_signs: Some(vec!["+"]),
                want_marks: Some(vec![]),
                want_trouble_contains: None,
                want_no_trouble: true,
            },
            Case {
                expr: "-3",
                at: vec![],
                from: None,
                to: None,
                want_confirmed: true,
                want_signs: Some(vec!["-"]),
                want_marks: Some(vec![]),
                want_trouble_contains: None,
                want_no_trouble: true,
            },
            Case {
                expr: "0",
                at: vec![],
                from: None,
                to: None,
                want_confirmed: false,
                want_signs: Some(vec![""]),
                want_marks: Some(vec![]),
                want_trouble_contains: Some("zero everywhere"),
                want_no_trouble: false,
            },
            Case {
                expr: "x - x",
                at: vec![PlotInput::Int(1)],
                from: None,
                to: None,
                want_confirmed: false,
                want_signs: Some(vec!["", ""]),
                want_marks: Some(vec!["0"]),
                want_trouble_contains: Some("zero everywhere"),
                want_no_trouble: false,
            },
            Case {
                expr: "(x^2 - 1)/(x - 1)",
                at: vec![PlotInput::Int(-1)],
                from: None,
                to: None,
                want_confirmed: true,
                want_signs: Some(vec!["-", "+"]),
                want_marks: Some(vec!["0"]),
                want_trouble_contains: Some("it has no value at 1"),
                want_no_trouble: false,
            },
            Case {
                expr: "(x^2 - 1)/(x - 1)",
                at: vec![PlotInput::Int(-1), PlotInput::Int(1)],
                from: None,
                to: None,
                want_confirmed: true,
                want_signs: Some(vec!["-", "+", "+"]),
                want_marks: Some(vec!["0", "none"]),
                want_trouble_contains: None,
                want_no_trouble: true,
            },
            Case {
                expr: "1/(x - 2)^2",
                at: vec![],
                from: None,
                to: None,
                want_confirmed: true,
                want_signs: Some(vec!["+"]),
                want_marks: Some(vec![]),
                want_trouble_contains: Some("it has no value at 2"),
                want_no_trouble: false,
            },
            Case {
                expr: "1/(x - 2)^2",
                at: vec![PlotInput::Int(2)],
                from: None,
                to: None,
                want_confirmed: true,
                want_signs: Some(vec!["+", "+"]),
                want_marks: Some(vec!["none"]),
                want_trouble_contains: None,
                want_no_trouble: true,
            },
            Case {
                expr: "1/(x - 2)",
                at: vec![],
                from: None,
                to: None,
                want_confirmed: true,
                want_signs: Some(vec!["-"]),
                want_marks: Some(vec![]),
                want_trouble_contains: Some("it has no value at 2"),
                want_no_trouble: false,
            },
            Case {
                expr: "x^2 - 2",
                at: vec![txt("-√2"), txt("√2")],
                from: None,
                to: None,
                want_confirmed: true,
                want_signs: Some(vec!["+", "-", "+"]),
                want_marks: Some(vec!["0", "0"]),
                want_trouble_contains: None,
                want_no_trouble: true,
            },
            Case {
                expr: "x^2 - 2",
                at: vec![txt("√2")],
                from: None,
                to: None,
                want_confirmed: true,
                want_signs: Some(vec!["+", "+"]),
                want_marks: Some(vec!["0"]),
                want_trouble_contains: Some("it changes sign near"),
                want_no_trouble: false,
            },
            Case {
                expr: "abs(x - 1)",
                at: vec![],
                from: None,
                to: None,
                want_confirmed: true,
                want_signs: Some(vec!["+"]),
                want_marks: Some(vec![]),
                want_trouble_contains: Some("it is zero at 1"),
                want_no_trouble: false,
            },
            Case {
                expr: "exp(x)",
                at: vec![],
                from: None,
                to: None,
                want_confirmed: true,
                want_signs: Some(vec!["+"]),
                want_marks: Some(vec![]),
                want_trouble_contains: None,
                want_no_trouble: true,
            },
            Case {
                expr: "exp(1/(x - 2))",
                at: vec![],
                from: None,
                to: None,
                want_confirmed: true,
                want_signs: Some(vec!["+"]),
                want_marks: Some(vec![]),
                want_trouble_contains: Some("it has no value at 2"),
                want_no_trouble: false,
            },
            Case {
                expr: "sin(x)",
                at: vec![txt("0")],
                from: Some(txt("-π")),
                to: Some(txt("π")),
                want_confirmed: true,
                want_signs: Some(vec!["-", "+"]),
                want_marks: Some(vec!["0"]),
                want_trouble_contains: None,
                want_no_trouble: true,
            },
            Case {
                expr: "cos(-x)",
                at: vec![txt("π/2"), txt("3π/2")],
                from: Some(PlotInput::Int(0)),
                to: Some(txt("2π")),
                want_confirmed: true,
                want_signs: Some(vec!["+", "-", "+"]),
                want_marks: Some(vec!["0", "0"]),
                want_trouble_contains: None,
                want_no_trouble: true,
            },
            Case {
                expr: "sin(x)",
                at: vec![],
                from: None,
                to: None,
                want_confirmed: false,
                want_signs: Some(vec![""]),
                want_marks: Some(vec![]),
                want_trouble_contains: Some("cannot be verified completely"),
                want_no_trouble: false,
            },
            Case {
                expr: "tan(x)",
                at: vec![],
                from: Some(PlotInput::Int(0)),
                to: Some(txt("π")),
                want_confirmed: false,
                want_signs: Some(vec![""]),
                want_marks: Some(vec![]),
                want_trouble_contains: Some("cannot be verified completely"),
                want_no_trouble: false,
            },
            Case {
                expr: "sqrt(x)",
                at: vec![],
                from: None,
                to: None,
                want_confirmed: false,
                want_signs: Some(vec![""]),
                want_marks: Some(vec![]),
                want_trouble_contains: Some("cannot be verified completely"),
                want_no_trouble: false,
            },
            Case {
                expr: "x - π",
                at: vec![txt("π")],
                from: None,
                to: None,
                want_confirmed: false,
                want_signs: Some(vec!["", ""]),
                want_marks: Some(vec![""]),
                want_trouble_contains: Some("cannot be verified completely"),
                want_no_trouble: false,
            },
        ];
        for c in cases {
            match handle(PlotRequest::Signs {
                expr: c.expr.into(),
                at: c.at,
                from: c.from,
                to: c.to,
            }) {
                PlotResponse::Ok {
                    ok: true,
                    data:
                        PlotOk::Signs {
                            signs,
                            trouble,
                            marks,
                            confirmed,
                            ..
                        },
                } => {
                    assert_eq!(confirmed, c.want_confirmed, "{}: confirmed", c.expr);
                    if let Some(ws) = c.want_signs {
                        assert_eq!(signs, ws, "{}: signs", c.expr);
                    }
                    if let Some(wm) = c.want_marks {
                        let got: Vec<&str> = marks.iter().map(|m| m.is.as_str()).collect();
                        assert_eq!(got, wm, "{}: marks", c.expr);
                    }
                    if c.want_no_trouble {
                        assert_eq!(trouble, None, "{}: expected no trouble", c.expr);
                    }
                    if let Some(needle) = c.want_trouble_contains {
                        let msg = trouble.unwrap_or_else(|| panic!("{}: expected trouble containing {needle:?}", c.expr));
                        assert!(msg.contains(needle), "{}: got {msg:?}, want {needle:?}", c.expr);
                    }
                }
                other => panic!("{}: unexpected {other:?}", c.expr),
            }
        }
    }

    #[test]
    fn signs_validates_exact_cut_order_duplicates_and_bounds() {
        let bad = [
            ("x", vec![PlotInput::Int(1), PlotInput::Int(1)], None, None, "more than once"),
            ("x", vec![PlotInput::Text("1/2".into()), PlotInput::Text("0.5".into())], None, None, "more than once"),
            ("x", vec![], Some(PlotInput::Int(3)), Some(PlotInput::Int(3)), "less than its end"),
            ("x", vec![PlotInput::Text("√2".into())], Some(PlotInput::Int(2)), Some(PlotInput::Int(5)), "greater than"),
            ("x", vec![PlotInput::Text("π".into())], Some(PlotInput::Int(0)), Some(PlotInput::Int(3)), "less than"),
        ];
        for (expr, at, from, to, needle) in bad {
            match handle(PlotRequest::Signs { expr: expr.into(), at, from, to }) {
                PlotResponse::Err { ok: false, error } => {
                    assert!(error.contains(needle), "{expr}: got {error:?}, want {needle:?}");
                }
                other => panic!("{expr}: expected error containing {needle:?}, got {other:?}"),
            }
        }
    }

    #[test]
    fn label_math_formats_unicode_radicals_and_scripts() {
        assert_eq!(label_math(r"\frac{\pi}{2}"), "π/2");
        assert_eq!(label_math(r"-2\pi"), "-2π");
        assert_eq!(label_math(r"\frac{3\pi}{4}"), "3π/4");
        assert_eq!(label_math(r"\frac{\sqrt{3}}{2}"), "√3/2");
        assert_eq!(label_math(r"\sqrt{2}"), "√2");
        assert_eq!(label_math(r"\sqrt[3]{2}"), "∛2");
        assert_eq!(label_math(r"\frac{\sqrt{10 + 2\sqrt{5}}}{4}"), "(√(10 + 2√5))/4");
        assert_eq!(label_math(r"\frac{\sqrt{2}}{4} + \frac{\sqrt{6}}{4}"), "√2/4 + √6/4");
        assert_eq!(label_math(r"\pi^{2}"), "π²");
    }

    #[test]
    fn region_match_checks_linear_half_planes_exactly_and_fails_closed() {
        let check_w = |drawn: &[&str], answer: &[&str], window: Option<[[i64; 2]; 2]>| match handle(
            PlotRequest::RegionMatch {
                drawn: drawn.iter().map(|s| (*s).to_string()).collect(),
                answer: answer.iter().map(|s| (*s).to_string()).collect(),
                window: window.map(|[[x0, x1], [y0, y1]]| {
                    [
                        [PlotInput::Int(x0), PlotInput::Int(x1)],
                        [PlotInput::Int(y0), PlotInput::Int(y1)],
                    ]
                }),
            },
        ) {
            PlotResponse::Ok {
                ok: true,
                data: PlotOk::RegionMatch { supported, matches, kind, reason },
            } => (supported, matches, kind, reason),
            other => panic!("unexpected response: {other:?}"),
        };
        let check = |drawn: &[&str], answer: &[&str]| check_w(drawn, answer, None);

        // Equivalent linear half-planes (including flipped, rearranged, scaled, negated, LaTeX, Unicode).
        for (d, a) in [
            ("y <= 2x + 1", "y <= 2x + 1"),
            ("2x + 1 >= y", r"y \le 2x + 1"),
            ("y - 2x <= 1", r"y \le 2x + 1"),
            ("2y <= 4x + 2", r"y \le 2x + 1"),
            ("-y >= -2x - 1", r"y \le 2x + 1"),
            ("(1/2)y <= x + 1/2", r"y \le 2x + 1"),
            ("y − 2x ≤ 1", r"y \leqslant 2x + 1"),
            ("2x - 1 >= 3", "x >= 2"),
            ("y < -3", "−3 > y"),
        ] {
            assert_eq!(check(&[d], &[a]), (true, true, None, None), "{d} vs {a}");
        }

        // Strictness mismatch (both directions).
        let (sup, mat, kind, reason) = check(&["y < 2x + 1"], &[r"y \le 2x + 1"]);
        assert!(sup && !mat && kind.as_deref() == Some("strictness"), "{kind:?} {reason:?}");
        assert!(reason.unwrap_or_default().contains("dashed"));
        let (sup, mat, kind, reason) = check(&["y <= 2x + 1"], &["y < 2x + 1"]);
        assert!(sup && !mat && kind.as_deref() == Some("strictness"), "{kind:?} {reason:?}");
        assert!(reason.unwrap_or_default().contains("solid"));

        // Opposite side & different boundary (including off-viewport).
        let (sup, mat, kind, _) = check(&["y >= 2x + 1"], &[r"y \le 2x + 1"]);
        assert!(sup && !mat && kind.as_deref() == Some("side"));
        let (sup, mat, kind, _) = check(&["y <= 2x + 3"], &[r"y \le 2x + 1"]);
        assert!(sup && !mat && kind.as_deref() == Some("boundary"));
        let (sup, mat, kind, _) = check(&["y <= 3x + 1"], &[r"y \le 2x + 1"]);
        assert!(sup && !mat && kind.as_deref() == Some("boundary"));
        let (sup, mat, kind, _) = check(&["y <= 2x + 100"], &[r"y \le 2x + 1"]);
        assert!(sup && !mat && kind.as_deref() == Some("boundary"));

        // Multi-inequality & chained inequalities.
        assert_eq!(check(&["x >= 0", "x <= 6"], &["0 <= x <= 6"]), (true, true, None, None));
        assert_eq!(
            check(&["x >= 0", "2x + 1 >= y"], &[r"y \le 2x + 1, x \ge 0"]),
            (true, true, None, None)
        );
        let (sup, mat, kind, _) = check(&["y < 2x + 1", "x >= 0"], &[r"y \le 2x + 1, x \ge 0"]);
        assert!(sup && !mat && kind.as_deref() == Some("strictness"));

        // Redundant or contradictory multi-constraints fall back (supported: false).
        assert_eq!(check(&["x >= 0", "x >= 1"], &["x >= 1"]).0, false);
        assert_eq!(check(&["x < 0", "x > 0"], &["x < 0", "x > 0"]).0, false);

        // Nonlinear, function, equation, extra-variable, or degenerate inputs fail closed (supported: false).
        for (d, a) in [
            ("y <= x^2 + 1.01", "y <= x^2 + 1"),
            ("y = 2x + 1", "y = 2x + 1"),
            ("z <= 2x + 1", "z <= 2x + 1"),
            ("y + z - z <= 2x + 1", "y <= 2x + 1"),
            ("0 <= 1", "0 <= 1"),
        ] {
            assert_eq!(check(&[d], &[a]).0, false, "expected unsupported: {d} vs {a}");
        }

        // R2: Window-clipped exact rational polygon check (extra/redundant constraints & strict axes/vertices).
        let t_win = Some([[0, 14], [0, 22]]);
        assert_eq!(
            check_w(&["5x + 3y <= 60", "x >= 0", "y >= 0"], &[r"5x + 3y \le 60"], t_win),
            (true, true, None, None)
        );
        let (sup, mat, kind, reason) =
            check_w(&["5x + 3y < 60", "x >= 0", "y >= 0"], &[r"5x + 3y \le 60"], t_win);
        assert!(sup && !mat && kind.as_deref() == Some("strictness"), "{kind:?} {reason:?}");
        assert!(reason.unwrap_or_default().contains("dashed"));
        let (sup, mat, kind, _) =
            check_w(&["5x + 3y <= 60", "x > 0", "y > 0"], &[r"5x + 3y \le 60"], t_win);
        assert!(sup && !mat && kind.as_deref() == Some("strictness"));
        let (sup, mat, kind, _) =
            check_w(&["5x + 3y <= 60", "x + y > 0"], &[r"5x + 3y \le 60"], t_win);
        assert!(sup && !mat && kind.as_deref() == Some("strictness"));

        let r_win = Some([[-5, 5], [-5, 5]]);
        assert_eq!(
            check_w(&["y <= 2x + 1", "y < 100"], &[r"y \le 2x + 1"], r_win),
            (true, true, None, None)
        );
        let (sup, mat, kind, _) =
            check_w(&["y < 2x + 1", "y < 100"], &[r"y \le 2x + 1"], r_win);
        assert!(sup && !mat && kind.as_deref() == Some("strictness"));
        let (sup, mat, kind, _) =
            check_w(&["y < 2x + 1", "x > -100"], &[r"y \le 2x + 1"], r_win);
        assert!(sup && !mat && kind.as_deref() == Some("strictness"));
        let (sup, mat, kind, _) =
            check_w(&["y <= 2x + 1", "x >= 0"], &[r"y \le 2x + 1"], r_win);
        assert!(sup && !mat && kind.as_deref() == Some("boundary"));
        assert_eq!(check_w(&["x < 0", "x > 0"], &["x < 0", "x > 0"], r_win).0, false);

        // Extra / missing visible boundary lines inside the open window and visible style mismatches.
        for (d, a, win) in [
            (&["y <= 2x + 1", "y <= 2x + 3"][..], &[r"y \le 2x + 1"][..], r_win),
            (&["y <= 2x + 1", "y < 2x + 3"][..], &[r"y \le 2x + 1"][..], r_win),
            (&["y <= 2x + 1", "y < x + 8"][..], &[r"y \le 2x + 1"][..], r_win),
            (&["5x + 3y <= 60", "x >= 0", "y >= 0", "x < 13"][..], &[r"5x + 3y \le 60"][..], t_win),
            (&["y <= 2x + 1"][..], &["y <= 2x + 1", "y <= 2x + 3"][..], r_win),
        ] {
            let (sup, mat, kind, _) = check_w(d, a, win);
            assert!(sup && !mat && kind.as_deref() == Some("boundary"), "expected boundary mismatch: {d:?} vs {a:?}");
        }
        for (d, a, win) in [
            (&["y <= 2x + 1", "y < 2x + 3"][..], &["y <= 2x + 1", "y <= 2x + 3"][..], r_win),
            (&["y <= 2x + 1", "y < 2x + 1"][..], &["y < 2x + 1"][..], None),
            (&["y <= 2x + 1", "y < 2x + 1"][..], &["y < 2x + 1"][..], r_win),
        ] {
            let (sup, mat, kind, _) = check_w(d, a, win);
            assert!(sup && !mat && kind.as_deref() == Some("strictness"), "expected strictness mismatch: {d:?} vs {a:?}");
        }
        // Preserved positive controls: off-window, clipped borders/axes, flipped/scaled, legitimate redundant multi-constraint answers.
        for (d, a, win) in [
            (&["y <= 2x + 1", "y < 100"][..], &[r"y \le 2x + 1"][..], r_win),
            (&["y <= 2x + 1", "x < 7"][..], &[r"y \le 2x + 1"][..], r_win),
            (&["y <= 2x + 1", "x >= -5"][..], &[r"y \le 2x + 1"][..], r_win),
            (&["-2y >= -4x - 2"][..], &[r"y \le 2x + 1"][..], r_win),
            (&["y <= 2x + 1", "2y <= 4x + 2"][..], &[r"y \le 2x + 1"][..], r_win),
            (&["y <= 2x + 1", "y <= 2x + 3"][..], &["y <= 2x + 1", "y <= 2x + 3"][..], r_win),
            (&["-2y >= -4x - 2", "2y <= 4x + 6"][..], &["y <= 2x + 1", "y <= 2x + 3"][..], r_win),
            (&["5x + 3y <= 60", "x <= 13", "x >= 0", "y >= 0"][..], &["5x + 3y <= 60", "x <= 13"][..], t_win),
        ] {
            assert_eq!(check_w(d, a, win), (true, true, None, None), "expected pass: {d:?} vs {a:?}");
        }

        // R3: Single nonlinear inequalities checked through exact `same_symbolic_relation`.
        assert_eq!(check(&["y <= x^2 + 1"], &[r"y \le x^2 + 1"]), (true, true, None, None));
        let (sup, mat, kind, _) = check(&["y < x^2 + 1"], &[r"y \le x^2 + 1"]);
        assert!(sup && !mat && kind.as_deref() == Some("strictness"));
        let (sup, mat, kind, _) = check(&["y >= x^2 + 1"], &[r"y \le x^2 + 1"]);
        assert!(sup && !mat && kind.as_deref() == Some("side"));
        assert_eq!(check(&["x^2 + y^2 < 9"], &[r"x^2 + y^2 \le 9"]).2.as_deref(), Some("strictness"));
        assert_eq!(check(&["y < |x|"], &[r"y \le |x|"]).2.as_deref(), Some("strictness"));
        assert_eq!(check(&["y <= x^2"], &[r"y \le x^2"]), (true, true, None, None));
        assert_eq!(check(&["x^2 + y^2 <= 9"], &[r"x^2 + y^2 \le 9"]), (true, true, None, None));
        assert_eq!(check(&["y <= |x|"], &[r"y \le |x|"]), (true, true, None, None));
        assert_eq!(check(&["y <= x^2 + 1.01"], &[r"y \le x^2 + 1"]).0, false);
        assert_eq!(check(&["y <= sin(x)"], &[r"y \le sin(x)"]).0, true);
        assert_eq!(check(&["y < sin(x)"], &[r"y \le sin(x)"]).2.as_deref(), Some("strictness"));
        assert_eq!(check(&["y <= sin(x) + 0.01"], &[r"y \le sin(x)"]).0, false);

        // Cross-check single-relation decisions against existing `same_symbolic_relation`.
        for (dl, dop, dr, al, aop, ar) in [
            ("y", "<=", "2x + 1", "y", "<=", "2x + 1"),
            ("2x + 1", ">=", "y", "y", "<=", "2x + 1"),
            ("2y", "<=", "4x + 2", "y", "<=", "2x + 1"),
            ("-y", ">=", "-2x - 1", "y", "<=", "2x + 1"),
            ("y", "<", "2x + 1", "y", "<=", "2x + 1"),
            ("y", ">=", "2x + 1", "y", "<=", "2x + 1"),
            ("y", "<=", "2x + 3", "y", "<=", "2x + 1"),
            ("x", ">=", "2", "2x - 1", ">=", "3"),
        ] {
            let d = format!("{dl} {dop} {dr}");
            let a = format!("{al} {aop} {ar}");
            let (sup, mat, _, _) = check(&[&d], &[&a]);
            assert!(sup, "{d} vs {a}");
            assert_eq!(
                Some(mat),
                super::super::functions::same_symbolic_relation(dl, dop, dr, al, aop, ar, false),
                "mismatch with same_symbolic_relation on {d} vs {a}"
            );
        }
    }
}

type CanonicalHalfPlane = (Rational, Rational, Rational);

fn op_region_match(
    drawn: &[String],
    answer: &[String],
    window: Option<&[[PlotInput; 2]; 2]>,
) -> Result<PlotOk, String> {
    let unsupported = || {
        Ok(PlotOk::RegionMatch {
            supported: false,
            matches: false,
            kind: None,
            reason: None,
        })
    };
    let parsed_d = parse_region_constraints(drawn);
    let parsed_a = parse_region_constraints(answer);
    if let (Some(drawn_reg), Some(answer_reg)) = (&parsed_d, &parsed_a) {
        let drawn_map = &drawn_reg.planes;
        let answer_map = &answer_reg.planes;
        let win = window.and_then(parse_rational_window);
        if !drawn_map.is_empty() && !answer_map.is_empty() {
            // Step A1: global exact check when neither side has opposite half-planes.
            if !has_opposite_pair(drawn_map) && !has_opposite_pair(answer_map) {
                if drawn_map.len() == 1 && answer_map.len() == 1 {
                    let (kd, &sd) = drawn_map.iter().next().unwrap();
                    let (ka, &sa) = answer_map.iter().next().unwrap();
                    if kd == ka && sd == sa {
                        if let Some(mismatch) =
                            compare_visible_boundaries(&drawn_reg.lines, &answer_reg.lines, win.as_ref())
                        {
                            return Ok(mismatch);
                        }
                        return Ok(PlotOk::RegionMatch {
                            supported: true,
                            matches: true,
                            kind: None,
                            reason: None,
                        });
                    }
                    if kd == ka {
                        return Ok(PlotOk::RegionMatch {
                            supported: true,
                            matches: false,
                            kind: Some("strictness".into()),
                            reason: Some(
                                if sd {
                                    "the boundary is dashed (< or >) instead of solid (≤ or ≥)"
                                } else {
                                    "the boundary is solid (≤ or ≥) instead of dashed (< or >)"
                                }
                                .into(),
                            ),
                        });
                    }
                    if *kd == (-ka.0.clone(), -ka.1.clone(), -ka.2.clone()) {
                        return Ok(PlotOk::RegionMatch {
                            supported: true,
                            matches: false,
                            kind: Some("side".into()),
                            reason: Some("it shades the opposite side of the boundary".into()),
                        });
                    }
                    return Ok(PlotOk::RegionMatch {
                        supported: true,
                        matches: false,
                        kind: Some("boundary".into()),
                        reason: Some("it has a different boundary".into()),
                    });
                }
                if drawn_map == answer_map {
                    if let Some(mismatch) =
                        compare_visible_boundaries(&drawn_reg.lines, &answer_reg.lines, win.as_ref())
                    {
                        return Ok(mismatch);
                    }
                    return Ok(PlotOk::RegionMatch {
                        supported: true,
                        matches: true,
                        kind: None,
                        reason: None,
                    });
                }
                if drawn_map.keys().eq(answer_map.keys()) {
                    return Ok(PlotOk::RegionMatch {
                        supported: true,
                        matches: false,
                        kind: Some("strictness".into()),
                        reason: Some("a boundary has the wrong strictness (< or > vs ≤ or ≥)".into()),
                    });
                }
            }
            // Step A2: exact rational window-clipped convex polygon check (edges, vertices, visible boundaries).
            if let Some(win) = &win {
                if let Some(res) = compare_clipped_polygons(drawn_reg, answer_reg, win) {
                    return Ok(res);
                }
            }
        }
        return unsupported();
    }
    // Path B: single nonlinear inequality via existing `same_symbolic_relation` (no CAS expansion).
    if let Some(res) = compare_single_nonlinear(drawn, answer) {
        return Ok(res);
    }
    unsupported()
}

type RatPoint = (Rational, Rational);

fn parse_rational_window(window: &[[PlotInput; 2]; 2]) -> Option<[Rational; 4]> {
    let x0 = parse_plot_number(&window[0][0]).ok()?.exact.as_scalar()?;
    let x1 = parse_plot_number(&window[0][1]).ok()?.exact.as_scalar()?;
    let y0 = parse_plot_number(&window[1][0]).ok()?.exact.as_scalar()?;
    let y1 = parse_plot_number(&window[1][1]).ok()?.exact.as_scalar()?;
    if x0 < x1 && y0 < y1 {
        Some([x0, x1, y0, y1])
    } else {
        None
    }
}

fn eval_plane((a, b, c): &CanonicalHalfPlane, (x, y): &RatPoint) -> Rational {
    a.clone() * x.clone() + b.clone() * y.clone() + c.clone()
}

fn clip_polygon_half_plane(poly: &[RatPoint], plane: &CanonicalHalfPlane) -> Vec<RatPoint> {
    if poly.is_empty() {
        return Vec::new();
    }
    let mut out = Vec::with_capacity(poly.len() + 1);
    let n = poly.len();
    for i in 0..n {
        let curr = &poly[i];
        let next = &poly[(i + 1) % n];
        let vc = eval_plane(plane, curr);
        let vn = eval_plane(plane, next);
        let in_c = vc <= Rational::zero();
        let in_n = vn <= Rational::zero();
        if in_c {
            out.push(curr.clone());
            if !in_n {
                let denom = vn - vc.clone();
                if let Ok(t) = (-vc).checked_div(&denom) {
                    out.push((
                        curr.0.clone() + t.clone() * (next.0.clone() - curr.0.clone()),
                        curr.1.clone() + t * (next.1.clone() - curr.1.clone()),
                    ));
                }
            }
        } else if in_n {
            let denom = vn - vc.clone();
            if let Ok(t) = (-vc).checked_div(&denom) {
                out.push((
                    curr.0.clone() + t.clone() * (next.0.clone() - curr.0.clone()),
                    curr.1.clone() + t * (next.1.clone() - curr.1.clone()),
                ));
            }
        }
    }
    let mut dedup: Vec<RatPoint> = Vec::with_capacity(out.len());
    for pt in out {
        if dedup.last() != Some(&pt) {
            dedup.push(pt);
        }
    }
    if dedup.len() > 1 && dedup.first() == dedup.last() {
        dedup.pop();
    }
    dedup
}

fn normalize_convex_polygon(mut poly: Vec<RatPoint>) -> Vec<RatPoint> {
    if poly.len() < 3 {
        return poly;
    }
    loop {
        if poly.len() < 3 {
            return poly;
        }
        let n = poly.len();
        let mut drop_idx = None;
        for i in 0..n {
            let a = &poly[(i + n - 1) % n];
            let b = &poly[i];
            let c = &poly[(i + 1) % n];
            let cross = (b.0.clone() - a.0.clone()) * (c.1.clone() - a.1.clone())
                - (b.1.clone() - a.1.clone()) * (c.0.clone() - a.0.clone());
            if cross.is_zero() {
                drop_idx = Some(i);
                break;
            }
        }
        match drop_idx {
            Some(i) => {
                poly.remove(i);
            }
            None => break,
        }
    }
    if let Some((min_i, _)) = poly.iter().enumerate().min_by(|(_, a), (_, b)| a.cmp(b)) {
        poly.rotate_left(min_i);
    }
    poly
}

struct ParsedRegion {
    /// Half-plane constraints for logical shading (`strict = true` if any constraint on that half-plane is strict).
    planes: BTreeMap<CanonicalHalfPlane, bool>,
    /// Undirected canonical boundary lines -> `(has_solid, has_dashed)` across all parsed constraints.
    lines: BTreeMap<CanonicalHalfPlane, (bool, bool)>,
}

fn canonical_line((a, b, c): &CanonicalHalfPlane) -> CanonicalHalfPlane {
    let neg = if !a.is_zero() {
        a.is_negative()
    } else {
        b.is_negative()
    };
    if neg {
        (-a.clone(), -b.clone(), -c.clone())
    } else {
        (a.clone(), b.clone(), c.clone())
    }
}

fn line_meets_open_window(plane: &CanonicalHalfPlane, [x0, x1, y0, y1]: &[Rational; 4]) -> bool {
    let mut has_neg = false;
    let mut has_pos = false;
    for pt in [
        (x0.clone(), y0.clone()),
        (x1.clone(), y0.clone()),
        (x1.clone(), y1.clone()),
        (x0.clone(), y1.clone()),
    ] {
        let v = eval_plane(plane, &pt);
        if v.is_negative() {
            has_neg = true;
        } else if !v.is_zero() {
            has_pos = true;
        }
        if has_neg && has_pos {
            return true;
        }
    }
    false
}

fn compare_visible_boundaries<'a>(
    drawn_lines: &'a BTreeMap<CanonicalHalfPlane, (bool, bool)>,
    answer_lines: &'a BTreeMap<CanonicalHalfPlane, (bool, bool)>,
    window: Option<&[Rational; 4]>,
) -> Option<PlotOk> {
    let visible = |src: &'a BTreeMap<CanonicalHalfPlane, (bool, bool)>| -> BTreeMap<&'a CanonicalHalfPlane, (bool, bool)> {
        src.iter()
            .filter(|(line, _)| window.is_none_or(|win| line_meets_open_window(line, win)))
            .map(|(line, &style)| (line, style))
            .collect()
    };
    let d_vis = visible(drawn_lines);
    let a_vis = visible(answer_lines);
    let has_extra = d_vis.keys().any(|k| !a_vis.contains_key(k));
    let has_missing = a_vis.keys().any(|k| !d_vis.contains_key(k));
    if has_extra || has_missing {
        let reason = match (has_extra, has_missing) {
            (true, false) => "it draws an extra visible boundary line that the answer does not have",
            (false, true) => "it is missing a visible boundary line from the answer",
            _ => "its visible boundary lines do not match the answer",
        };
        return Some(PlotOk::RegionMatch {
            supported: true,
            matches: false,
            kind: Some("boundary".into()),
            reason: Some(reason.into()),
        });
    }
    let mut extra_dashed = false;
    let mut extra_solid = false;
    for (line, &(d_solid, d_dashed)) in &d_vis {
        let (a_solid, a_dashed) = a_vis[line];
        if (d_dashed && !a_dashed) || (!d_solid && a_solid) {
            extra_dashed = true;
        }
        if (d_solid && !a_solid) || (!d_dashed && a_dashed) {
            extra_solid = true;
        }
    }
    if !extra_dashed && !extra_solid {
        return None;
    }
    let reason = if extra_dashed && !extra_solid {
        "a boundary is dashed (< or >) instead of solid (≤ or ≥)"
    } else if extra_solid && !extra_dashed {
        "a boundary is solid (≤ or ≥) instead of dashed (< or >)"
    } else {
        "a boundary has the wrong strictness (< or > vs ≤ or ≥)"
    };
    Some(PlotOk::RegionMatch {
        supported: true,
        matches: false,
        kind: Some("strictness".into()),
        reason: Some(reason.into()),
    })
}

fn compare_clipped_polygons(
    drawn: &ParsedRegion,
    answer: &ParsedRegion,
    win @ [x0, x1, y0, y1]: &[Rational; 4],
) -> Option<PlotOk> {
    let drawn_map = &drawn.planes;
    let answer_map = &answer.planes;
    let rect = vec![
        (x0.clone(), y0.clone()),
        (x1.clone(), y0.clone()),
        (x1.clone(), y1.clone()),
        (x0.clone(), y1.clone()),
    ];
    let mut d_poly = rect.clone();
    for plane in drawn_map.keys() {
        d_poly = clip_polygon_half_plane(&d_poly, plane);
        if d_poly.is_empty() {
            break;
        }
    }
    let d_poly = normalize_convex_polygon(d_poly);

    let mut a_poly = rect;
    for plane in answer_map.keys() {
        a_poly = clip_polygon_half_plane(&a_poly, plane);
        if a_poly.is_empty() {
            break;
        }
    }
    let a_poly = normalize_convex_polygon(a_poly);

    if d_poly.len() < 3 && a_poly.len() < 3 {
        return None;
    }
    if d_poly.len() < 3 || a_poly.len() < 3 || d_poly != a_poly {
        return Some(PlotOk::RegionMatch {
            supported: true,
            matches: false,
            kind: Some("boundary".into()),
            reason: Some("it shades a different region on the plane".into()),
        });
    }

    let edge_strict = |map: &BTreeMap<CanonicalHalfPlane, bool>, p: &RatPoint, q: &RatPoint| {
        map.iter().any(|(plane, &strict)| {
            strict && eval_plane(plane, p).is_zero() && eval_plane(plane, q).is_zero()
        })
    };
    let vert_strict = |map: &BTreeMap<CanonicalHalfPlane, bool>, p: &RatPoint| {
        map.iter()
            .any(|(plane, &strict)| strict && eval_plane(plane, p).is_zero())
    };
    let mut drawn_extra_strict = false;
    let mut drawn_extra_closed = false;
    let n = d_poly.len();
    for i in 0..n {
        let p = &d_poly[i];
        let q = &d_poly[(i + 1) % n];
        let de = edge_strict(drawn_map, p, q);
        let ae = edge_strict(answer_map, p, q);
        if de && !ae {
            drawn_extra_strict = true;
        } else if ae && !de {
            drawn_extra_closed = true;
        }
        let dv = vert_strict(drawn_map, p);
        let av = vert_strict(answer_map, p);
        if dv && !av {
            drawn_extra_strict = true;
        } else if av && !dv {
            drawn_extra_closed = true;
        }
    }
    if !drawn_extra_strict && !drawn_extra_closed {
        if let Some(mismatch) = compare_visible_boundaries(&drawn.lines, &answer.lines, Some(win)) {
            return Some(mismatch);
        }
        return Some(PlotOk::RegionMatch {
            supported: true,
            matches: true,
            kind: None,
            reason: None,
        });
    }
    let reason = if drawn_extra_strict && !drawn_extra_closed {
        "a boundary is dashed (< or >) instead of solid (≤ or ≥)"
    } else if drawn_extra_closed && !drawn_extra_strict {
        "a boundary is solid (≤ or ≥) instead of dashed (< or >)"
    } else {
        "a boundary has the wrong strictness (< or > vs ≤ or ≥)"
    };
    Some(PlotOk::RegionMatch {
        supported: true,
        matches: false,
        kind: Some("strictness".into()),
        reason: Some(reason.into()),
    })
}

fn parse_single_relation(inputs: &[String]) -> Option<(String, char, String)> {
    if inputs.len() != 1 {
        return None;
    }
    let stripped = strip_outer_math_delims(inputs[0].trim());
    if stripped.is_empty() {
        return None;
    }
    let norm = normalize_region_ops(stripped);
    let clauses = split_region_clauses(&norm);
    if clauses.len() != 1 {
        return None;
    }
    let links = split_clause_relations(&clauses[0])?;
    if links.len() != 1 {
        return None;
    }
    let (lhs_s, op, rhs_s) = links.into_iter().next()?;
    let ln = plot_text(&lhs_s).ok()?;
    let rn = plot_text(&rhs_s).ok()?;
    let ls = parse_with(&ln, true, true)?;
    let rs = parse_with(&rn, true, true)?;
    let mut vars = BTreeSet::new();
    ls.collect_letters(&mut vars, false);
    rs.collect_letters(&mut vars, false);
    if !vars.iter().all(|c| matches!(c, 'x' | 'y' | 'π'))
        || (!vars.contains(&'x') && !vars.contains(&'y'))
    {
        return None;
    }
    Some((ln, op, rn))
}

fn compare_single_nonlinear(drawn: &[String], answer: &[String]) -> Option<PlotOk> {
    let (dl, dop, dr) = parse_single_relation(drawn)?;
    let (al, aop, ar) = parse_single_relation(answer)?;
    let op_str = |c: char| match c {
        '<' => "<",
        '>' => ">",
        '≤' => "≤",
        '≥' => "≥",
        _ => unreachable!(),
    };
    let toggle_strict = |c: char| match c {
        '<' => '≤',
        '≤' => '<',
        '>' => '≥',
        '≥' => '>',
        _ => c,
    };
    let flip_side = |c: char| match c {
        '<' => '>',
        '>' => '<',
        '≤' => '≥',
        '≥' => '≤',
        _ => c,
    };
    let same = |op: char| {
        super::functions::same_symbolic_relation(&dl, op_str(op), &dr, &al, op_str(aop), &ar, false)
            == Some(true)
    };
    if same(dop) {
        return Some(PlotOk::RegionMatch {
            supported: true,
            matches: true,
            kind: None,
            reason: None,
        });
    }
    if same(toggle_strict(dop)) {
        let drawn_strict = matches!(dop, '<' | '>');
        return Some(PlotOk::RegionMatch {
            supported: true,
            matches: false,
            kind: Some("strictness".into()),
            reason: Some(
                if drawn_strict {
                    "the boundary is dashed (< or >) instead of solid (≤ or ≥)"
                } else {
                    "the boundary is solid (≤ or ≥) instead of dashed (< or >)"
                }
                .into(),
            ),
        });
    }
    if same(flip_side(dop)) || same(flip_side(toggle_strict(dop))) {
        return Some(PlotOk::RegionMatch {
            supported: true,
            matches: false,
            kind: Some("side".into()),
            reason: Some("it shades the opposite side of the boundary".into()),
        });
    }
    None
}

fn has_opposite_pair(map: &BTreeMap<CanonicalHalfPlane, bool>) -> bool {
    map.keys()
        .any(|(a, b, c)| map.contains_key(&(-a.clone(), -b.clone(), -c.clone())))
}

fn parse_region_constraints(inputs: &[String]) -> Option<ParsedRegion> {
    if inputs.is_empty() {
        return None;
    }
    let xy = Sparse::variable('x').add(&Sparse::variable('y')).ok()?;
    let mut planes = BTreeMap::new();
    let mut lines = BTreeMap::new();
    for raw in inputs {
        let stripped = strip_outer_math_delims(raw.trim());
        if stripped.is_empty() {
            return None;
        }
        let norm = normalize_region_ops(stripped);
        let clauses = split_region_clauses(&norm);
        if clauses.is_empty() {
            return None;
        }
        for clause in clauses {
            let links = split_clause_relations(&clause)?;
            for (lhs_s, op, rhs_s) in links {
                let lhs = parse_with(&plot_text(&lhs_s).ok()?, true, false)?.sparse(&xy)?;
                let rhs = parse_with(&plot_text(&rhs_s).ok()?, true, false)?.sparse(&xy)?;
                let (diff, strict) = match op {
                    '<' => (lhs.add(&rhs.neg()).ok()?, true),
                    '≤' => (lhs.add(&rhs.neg()).ok()?, false),
                    '>' => (rhs.add(&lhs.neg()).ok()?, true),
                    '≥' => (rhs.add(&lhs.neg()).ok()?, false),
                    _ => return None,
                };
                if diff.degree() != 1 {
                    return None;
                }
                let a = diff.coefficient("x");
                let b = diff.coefficient("y");
                let c = diff.coefficient("");
                let scale = if !a.is_zero() { a.abs() } else { b.abs() };
                if scale.is_zero() {
                    return None;
                }
                let key = (
                    a.checked_div(&scale).ok()?,
                    b.checked_div(&scale).ok()?,
                    c.checked_div(&scale).ok()?,
                );
                let line_key = canonical_line(&key);
                let entry = lines.entry(line_key).or_insert((false, false));
                if strict {
                    entry.1 = true;
                } else {
                    entry.0 = true;
                }
                planes
                    .entry(key)
                    .and_modify(|s| *s |= strict)
                    .or_insert(strict);
            }
        }
    }
    Some(ParsedRegion { planes, lines })
}

fn strip_outer_math_delims(mut s: &str) -> &str {
    loop {
        let trimmed = s.trim();
        if let Some(inner) = trimmed.strip_prefix(r"\(").and_then(|r| r.strip_suffix(r"\)")) {
            s = inner;
        } else if trimmed.len() >= 2 && trimmed.starts_with('$') && trimmed.ends_with('$') {
            s = &trimmed[1..trimmed.len() - 1];
        } else {
            return trimmed;
        }
    }
}

fn normalize_region_ops(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut rest = s;
    while !rest.is_empty() {
        let lower_prefix = |target: &str| {
            rest.len() >= target.len()
                && rest.is_char_boundary(target.len())
                && rest[..target.len()].eq_ignore_ascii_case(target)
        };
        if lower_prefix(r"\text{ and }") {
            out.push(',');
            rest = &rest[r"\text{ and }".len()..];
            continue;
        }
        let mut matched = false;
        for (pat, rep) in [
            (r"\leqslant", "≤"),
            (r"\geqslant", "≥"),
            (r"\leq", "≤"),
            (r"\geq", "≥"),
            (r"\neq", "≠"),
            (r"\le", "≤"),
            (r"\ge", "≥"),
            (r"\lt", "<"),
            (r"\gt", ">"),
            (r"\ne", "≠"),
            ("!=", "≠"),
            ("<=", "≤"),
            (">=", "≥"),
        ] {
            if let Some(after) = rest.strip_prefix(pat) {
                let is_cmd = pat.starts_with('\\');
                if !is_cmd || !after.chars().next().is_some_and(|c| c.is_ascii_alphabetic()) {
                    out.push_str(rep);
                    rest = after;
                    matched = true;
                    break;
                }
            }
        }
        if matched {
            continue;
        }
        let ch = rest.chars().next().unwrap();
        out.push(ch);
        rest = &rest[ch.len_utf8()..];
    }
    out
}

fn split_region_clauses(s: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut start = 0usize;
    let mut depth = 0usize;
    let bytes = s.as_bytes();
    let mut i = 0usize;
    while i < bytes.len() {
        let b = bytes[i];
        match b {
            b'(' | b'[' | b'{' => depth += 1,
            b')' | b']' | b'}' => depth = depth.saturating_sub(1),
            b',' | b';' if depth == 0 => {
                let piece = s[start..i].trim();
                if !piece.is_empty() {
                    out.push(piece.to_string());
                }
                start = i + 1;
            }
            _ if depth == 0
                && i + 3 <= bytes.len()
                && s.is_char_boundary(i)
                && s.is_char_boundary(i + 3)
                && s[i..i + 3].eq_ignore_ascii_case("and")
                && (i == 0 || !(bytes[i - 1].is_ascii_alphanumeric() || bytes[i - 1] == b'_'))
                && (i + 3 == bytes.len()
                    || !(bytes[i + 3].is_ascii_alphanumeric() || bytes[i + 3] == b'_')) =>
            {
                let piece = s[start..i].trim();
                if !piece.is_empty() {
                    out.push(piece.to_string());
                }
                start = i + 3;
                i += 3;
                continue;
            }
            _ => {}
        }
        i += 1;
    }
    let tail = s[start..].trim();
    if !tail.is_empty() {
        out.push(tail.to_string());
    }
    out
}

fn split_clause_relations(clause: &str) -> Option<Vec<(String, char, String)>> {
    let mut parts: Vec<String> = Vec::new();
    let mut ops: Vec<char> = Vec::new();
    let mut start = 0usize;
    let mut depth = 0usize;
    for (idx, ch) in clause.char_indices() {
        match ch {
            '(' | '[' | '{' => depth += 1,
            ')' | ']' | '}' => depth = depth.saturating_sub(1),
            '<' | '>' | '≤' | '≥' | '=' | '≠' if depth == 0 => {
                if matches!(ch, '=' | '≠') {
                    return None;
                }
                let piece = clause[start..idx].trim();
                if piece.is_empty() {
                    return None;
                }
                parts.push(piece.to_string());
                ops.push(ch);
                start = idx + ch.len_utf8();
            }
            _ => {}
        }
    }
    if ops.is_empty() {
        return None;
    }
    let tail = clause[start..].trim();
    if tail.is_empty() {
        return None;
    }
    parts.push(tail.to_string());
    let mut links = Vec::with_capacity(ops.len());
    for (i, op) in ops.into_iter().enumerate() {
        links.push((parts[i].clone(), op, parts[i + 1].clone()));
    }
    Some(links)
}
