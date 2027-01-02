use std::collections::{BTreeSet, HashMap};

use math_engine_core::approx;
use math_engine_core::rational::{subst_literal, CmpOp, RelOp};
use math_engine_core::{
    affine_model, angle_pair, arc_sector, are_independent, arith_seq, avg_rate,
    binomial_cdf, binomial_pmf, box_surface_area, circle_area, circle_circumference,
    compound_interest, cond_prob, cone_volume, count_groups, cylinder_surface_area,
    cylinder_volume, equal_share, factorial, geom_seq, histogram, hypotenuse, is_prime,
    line_relation, linear_regression, mad, mean, median, modes, point_on_circle,
    polygon_angle_sum, polygon_area, polygon_perimeter, prime_factors, prism_volume, proportion,
    pyramid_volume, quartiles_with_mode, rect_area, register_balance, relative_freq,
    sample_indices, sample_inference, similar_sss, simple_interest, solve_linear_inequality,
    solve_poly, sphere_surface_area, sphere_volume, trapezoid_area, triangle_area, triangle_class,
    trig, unit_rate, variance, Complex, Exact, Interval, MathError, Matrix, PiExpr, Point, Poly,
    RadicalSum, Rational, ShowAs, Unit, Value, Vector2,
};
use serde::{Deserialize, Serialize};
use serde_json::Value as JsonValue;

use crate::ast::{BinOp, Expr, Pattern, Program, Stmt, UnaryOp};
use crate::DslError;

const MAX_STEPS: usize = 50_000;
pub(crate) const ZERO_TO_ZERO: &str = "0 to the power 0 has no value";

/// The work a check may do, counted as the square of each result's size in 64-bit words summed over its steps: the
/// cost of reducing a fraction that size. A check of school numbers uses a few thousand; this many takes about a
/// second, and past it the check stops rather than leave a teacher waiting.
const MAX_WORK: u64 = 2_000_000_000;

// The largest integer is only one cost. Bound the *whole* collection as
// it is constructed, so a sequence of let bindings cannot double its size
// unchecked by reusing the same value. Count scalar entries and large payloads.
const MAX_ENTRIES: usize = 32_768;
fn charge(v:&Value, remaining:&mut usize, depth:usize)->Result<(),DslError>{
    let large=||DslError::Runtime("A collection in this check grew too large or too deeply nested.".into());
    if depth>64 {return Err(large())}
    let weight=match v{
        Value::Text(s)|Value::Formula(s)|Value::Verdict(s)=>1+s.len()/16,
        Value::Matrix(m)=>1+m.data.iter().flatten().map(|q|1+(q.bits()/128) as usize).sum::<usize>(),
        Value::List(_)|Value::Set(_)|Value::Tuple(_)|Value::Record(_)|Value::Model{..}|Value::Function(_)=>1,
        _=>1+(v.size_bits()/128) as usize,
    };
    *remaining=remaining.checked_sub(weight).ok_or_else(large)?;
    let children=match v{
        Value::List(items)|Value::Set(items)|Value::Tuple(items)|Value::Model{args:items,..}=>items,
        Value::Function(f)=>&f.args,
        Value::Record(fields)=>{
            for (name,item) in fields{
                *remaining=remaining.checked_sub(1+name.len()/16).ok_or_else(large)?;
                charge(item,remaining,depth+1)?;
            }
            return Ok(())
        }
        _=>return Ok(()),
    };
    for child in children {charge(child,remaining,depth+1)?;}
    Ok(())
}

fn finished(v:&Value)->Result<(),DslError>{
    match v{
        Value::Model{name,..}=>Err(DslError::Runtime(if name=="estimate"{"An estimate needs explicit rounding.".into()}else{format!("Select a result from {name}.")})),
        Value::Record(_)=>Err(DslError::Runtime("Select a field from this result.".into())),
        Value::List(items)|Value::Set(items)|Value::Tuple(items)=>items.iter().try_for_each(finished),
        _=>Ok(()),
    }
}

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
    /// The facts the check marked as known, each once and in the order it met them: "60", or "180 (degrees in a
    /// triangle)" where the check says which fact it is.
    pub known: Vec<String>,
    pub steps_used: usize,
    /// JSON pointers into the picture that were consumed by this run. Internal to the checker. A pointer whose
    /// list was only counted starts with `#`.
    #[serde(skip)]
    pub figure_reads: BTreeSet<String>,
    /// Bounded typed work trace captured when tracing is enabled via `Evaluator::with_trace`.
    #[serde(skip)]
    pub work: Option<crate::work::WorkGraph>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub angles: Option<String>,
}

/// Keep a picture field's location through aliases and indexing. Selecting a table or list
/// does not consume every member. A filter can return rows from nonconsecutive locations.
#[derive(Clone, Debug)]
enum Source {
    Other,
    GivenRoot,
    Picture(String),
    Rows(Vec<Source>),
}

impl Source {
    fn field(self, name: &str) -> Self {
        match self {
            Self::Picture(path) => Self::Picture(format!("{path}/{}", name.replace('~', "~0").replace('/', "~1"))),
            _ => Self::Other,
        }
    }

    fn index(&self, i: usize) -> Self {
        match self {
            Self::Picture(path) => Self::Picture(format!("{path}/{i}")),
            Self::Rows(rows) => rows[i].clone(),
            Self::Other | Self::GivenRoot => Self::Other,
        }
    }

    fn items(self, items: Vec<JsonValue>) -> Vec<EnvVal> {
        items.into_iter().enumerate().map(|(i, v)| EnvVal::Json(v, self.index(i))).collect()
    }

    /// A count reads how many things a list holds, and none of the things in it.
    fn record_count(&self, reads: &mut BTreeSet<String>) {
        if let Self::Picture(path) = self {
            reads.insert(format!("#{path}"));
        }
    }

    fn record(self, reads: &mut BTreeSet<String>) {
        match self {
            Self::Picture(path) => { reads.insert(path); }
            Self::Rows(rows) => rows.into_iter().for_each(|row| row.record(reads)),
            Self::Other | Self::GivenRoot => {}
        }
    }
}

#[derive(Clone, Debug)]
enum EnvVal {
    Val(Value),
    Json(JsonValue, Source),
    Corners {
        feasible: Vec<math_engine_core::Point>,
        excluded: Vec<math_engine_core::Point>,
    },
}

fn corners_list(feasible: &[math_engine_core::Point]) -> Value {
    Value::List(feasible.iter().cloned().map(Value::Point).collect())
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
    figure_reads: BTreeSet<String>,
    candidate: Option<Candidate>,
    kept: Kept,
    known: Vec<String>,
    steps: usize,
    work: u64,
    rounding: bool,
    calculus: bool,
    model_aliases: bool,
    angle_degrees: bool,
    angle_radians: bool,
    trace: Option<crate::work::WorkGraph>,
    node_env: HashMap<String, usize>,
    last_node: Option<crate::work::NodeId>,
}

impl Evaluator {
    pub fn new(figure: Option<&JsonValue>, given: Option<&JsonValue>) -> Self {
        let mut env = HashMap::new();
        env.insert("E".to_string(), EnvVal::Val(Value::Exact(Exact::e())));
        env.insert("PI".to_string(), EnvVal::Val(Value::Pi(PiExpr::pi())));
        env.insert(
            "I".to_string(),
            EnvVal::Val(Value::Complex(Complex::imag_unit())),
        );
        if let Some(f) = figure {
            env.insert("figure".to_string(), EnvVal::Json(given_in_picture(f, given), Source::Picture(String::new())));
        }
        if let Some(g) = given {
            env.insert("given".to_string(), EnvVal::Json(g.clone(), Source::GivenRoot));
        }
        if let Some(language) = crate::language() {
            env.insert("language".to_string(), EnvVal::Val(Value::Text(language)));
        }
        Self {
            work: 0,
            rounding: false,
            calculus: false,
            model_aliases: false,
            angle_degrees: false,
            angle_radians: false,
            trace: None,
            node_env: HashMap::new(),
            last_node: None,
            candidate: None,
            env,
            figure_reads: BTreeSet::new(),
            kept: Kept::new(),
            known: Vec::new(),
            steps: 0,
        }
    }

    /// Enable opt-in bounded typed work tracing for this evaluation.
    pub fn with_trace(mut self) -> Self {
        self.trace = Some(crate::work::WorkGraph::default());
        self
    }

    /// Enable the interactive model-facing `factor` alias (runtime dispatch only).
    pub(crate) fn with_model_aliases(mut self) -> Self {
        self.model_aliases = true;
        self
    }

    fn record_op(&mut self, op: crate::work::WorkOp) -> Result<(), DslError> {
        if let Some(trace) = &mut self.trace {
            self.last_node = Some(trace.push(op)?);
        }
        Ok(())
    }

    fn record_opaque(&mut self, label: impl Into<String>, inputs: Vec<crate::work::NodeId>) -> Result<(), DslError> {
        if self.trace.is_some() {
            self.record_op(crate::work::WorkOp::Opaque {
                label: label.into(),
                inputs,
            })?;
        }
        Ok(())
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
                    if self.trace.is_some() && self.last_node.is_none() {
                        if matches!(&v, EnvVal::Json(_, Source::GivenRoot)) {
                            self.record_op(crate::work::WorkOp::GivenRoot)?;
                        } else {
                            self.record_opaque("let", Vec::new())?;
                        }
                    }
                    let node = self.last_node;
                    match pattern {
                        Pattern::Ident(name) => {
                            self.env.insert(name.clone(), v);
                            if let (Some(trace), Some(id)) = (&mut self.trace, node) {
                                self.node_env.insert(name.clone(), trace.bind(id));
                            }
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
                            for (i, (name, elem)) in names.iter().zip(elems).enumerate() {
                                if self.trace.is_some() {
                                    let elem_val = match &elem {
                                        EnvVal::Val(val) => Some(val.clone()),
                                        EnvVal::Json(j, _) => json_to_value(j).ok(),
                                        EnvVal::Corners { feasible, .. } => Some(corners_list(feasible)),
                                    };
                                    if let Some(trace) = &mut self.trace {
                                        let op = match elem_val {
                                            Some(result) => crate::work::WorkOp::Other {
                                                label: format!("tuple.{i}"),
                                                inputs: node.into_iter().collect(),
                                                result,
                                            },
                                            None => crate::work::WorkOp::Opaque {
                                                label: format!("tuple.{i}"),
                                                inputs: node.into_iter().collect(),
                                            },
                                        };
                                        let id = trace.push(op)?;
                                        self.node_env.insert(name.clone(), trace.bind(id));
                                    }
                                }
                                self.env.insert(name.clone(), elem);
                            }
                        }
                    }
                }
                Stmt::Expr(e) => {
                    let _ = self.eval_expr(e)?;
                    // A discarded expression has no name through which it could be read.
                    if self.trace.is_some() && self.last_node.is_none() {
                        self.record_opaque("stmt", Vec::new())?;
                    }
                    if let (Some(trace), Some(id)) = (&mut self.trace, self.last_node) {
                        trace.bind(id);
                    }
                }
            }
        }
        let raw = self.eval_expr(&program.result)?;
        let root_node = self.last_node;
        let value = self.into_value(raw)?;
        let value=self.guard(value)?;
        finished(&value)?;
        if let Some(trace) = &mut self.trace {
            trace.root = root_node;
        }
        let angles = match (self.angle_degrees, self.angle_radians) {
            (true, true) => Some("mixed: numeric trig in degrees, symbolic/π/inverse trig in radians".into()),
            (true, false) => Some("degrees (numeric trig uses degrees; symbolic trig uses radians)".into()),
            (false, true) => Some("radians (symbolic/π/inverse trig uses radians; plain numeric trig uses degrees)".into()),
            (false, false) => None,
        };
        Ok(EvalOutcome {
            value,
            kept: self.kept,
            known: self.known,
            steps_used: self.steps,
            figure_reads: self.figure_reads,
            work: self.trace,
            angles,
        })
    }

    /// A value past `math_engine_core::MAX_BITS` stops the check, and so does the work of every step together passing
    /// `MAX_WORK`.
    fn guard(&mut self, v: Value) -> Result<Value, DslError> {
        let mut room=MAX_ENTRIES;
        charge(&v,&mut room,0)?;
        let bits = v.size_bits();
        if bits > math_engine_core::MAX_BITS {
            return Err(DslError::Runtime(format!(
                "a value in this check grew past {} digits, which no school problem needs",
                math_engine_core::MAX_DIGITS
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
            EnvVal::Corners { feasible, .. } => Ok(feasible
                .into_iter()
                .map(|p| EnvVal::Val(Value::Point(p)))
                .collect()),
            EnvVal::Json(JsonValue::Array(arr), source) => Ok(source.items(arr)),
            other => Err(DslError::Runtime(format!(
                "cannot destructure non-list value: {other:?}"
            ))),
        }
    }

    fn into_value(&mut self, v: EnvVal) -> Result<Value, DslError> {
        match v {
            EnvVal::Val(val) => Ok(val),
            EnvVal::Corners { feasible, .. } => Ok(corners_list(&feasible)),
            EnvVal::Json(j, source) => {
                source.record(&mut self.figure_reads);
                json_to_value(&j)
            }
        }
    }

    fn eval_expr(&mut self, expr: &Expr) -> Result<EnvVal, DslError> {
        self.tick()?;
        match expr {
            Expr::Number(r) => {
                let value = Value::Rational(r.clone());
                if self.trace.is_some() {
                    self.record_op(crate::work::WorkOp::Literal { value: value.clone() })?;
                }
                Ok(EnvVal::Val(value))
            }
            Expr::Str(s) => {
                let value = Value::Text(s.clone());
                if self.trace.is_some() {
                    self.record_op(crate::work::WorkOp::Literal { value: value.clone() })?;
                }
                Ok(EnvVal::Val(value))
            }
            Expr::Bool(b) => {
                let value = Value::Bool(*b);
                if self.trace.is_some() {
                    self.record_op(crate::work::WorkOp::Literal { value: value.clone() })?;
                }
                Ok(EnvVal::Val(value))
            }
            Expr::Ident(name) => {
                let out = self
                    .env
                    .get(name)
                    .cloned()
                    .ok_or_else(|| DslError::Runtime(format!("unbound variable '{name}'")))?;
                if let Some(trace) = &mut self.trace {
                    self.last_node = self.node_env.get(name).map(|&index| {
                        let binding = &mut trace.bindings[index];
                        binding.read = true;
                        binding.node
                    });
                }
                Ok(out)
            }
            Expr::List(items) | Expr::Tuple(items) => {
                let mut vals = Vec::with_capacity(items.len());
                let mut inputs = if self.trace.is_some() {
                    Vec::with_capacity(items.len())
                } else {
                    Vec::new()
                };
                let mut room=MAX_ENTRIES;
                for item in items {
                    let ev = self.eval_expr(item)?;
                    if self.trace.is_some() {
                        if let Some(id) = self.last_node {
                            inputs.push(id);
                        }
                    }
                    let value=self.into_value(ev)?;
                    charge(&value,&mut room,1)?;
                    vals.push(value);
                }
                let is_list = matches!(expr, Expr::List(_));
                let out = if is_list { Value::List(vals) } else { Value::Tuple(vals) };
                let out = self.guard(out)?;
                if self.trace.is_some() {
                    self.record_op(crate::work::WorkOp::Other {
                        label: if is_list { "list" } else { "tuple" }.into(),
                        inputs,
                        result: out.clone(),
                    })?;
                }
                Ok(EnvVal::Val(out))
            }
            Expr::Field { target, name } => {
                let obj = self.eval_expr(target)?;
                let target_node = self.last_node;
                let obj=match obj {
                    EnvVal::Val(Value::Model{name,args}) if name=="Shape" => EnvVal::Val(crate::shapes::shape(&args[0],None)?),
                    other=>other
                };
                if let EnvVal::Json(JsonValue::Object(map), source) = obj {
                    let is_given_root = matches!(source, Source::GivenRoot);
                    let raw = map
                        .get(name)
                        .cloned()
                        .ok_or_else(|| DslError::Runtime(format!("missing field '.{name}'")))?;
                    if self.trace.is_some() {
                        let op = match json_to_value(&raw) {
                            Ok(val) => {
                                if is_given_root {
                                    match val {
                                        Value::Rational(q) => crate::work::WorkOp::Given {
                                            name: name.clone(),
                                            value: q,
                                            source: target_node,
                                        },
                                        other => crate::work::WorkOp::Other {
                                            label: format!("given.{name}"),
                                            inputs: target_node.into_iter().collect(),
                                            result: other,
                                        },
                                    }
                                } else {
                                    crate::work::WorkOp::Other {
                                        label: format!(".{name}"),
                                        inputs: target_node.into_iter().collect(),
                                        result: val,
                                    }
                                }
                            }
                            Err(_) => crate::work::WorkOp::Opaque {
                                label: if is_given_root {
                                    format!("given.{name}")
                                } else {
                                    format!(".{name}")
                                },
                                inputs: target_node.into_iter().collect(),
                            },
                        };
                        self.record_op(op)?;
                    }
                    return Ok(EnvVal::Json(raw, source.field(name)));
                }
                let out = match obj {
                    EnvVal::Val(Value::Structured(s)) if matches!(name.as_str(),"left"|"right")=>{
                        let math_engine_core::Structured::Equation{left,right,..}=*s else{return Err(DslError::Runtime("Use an equation.".into()))};
                        Ok(EnvVal::Val(if name=="left"{left}else{right}))
                    }
                    EnvVal::Val(Value::Comparison(c)) if matches!(name.as_str(),"left"|"right")=>{
                        let side=if name=="left"{c.left}else{c.right};
                        Ok(EnvVal::Val(if side.degree()==0{Value::Rational(side.coefficient(""))}else{side.into_value('x')}))
                    }
                    EnvVal::Val(Value::Model{name:kind,args}) if kind=="Tree" && name=="leaves" =>
                        Ok(EnvVal::Val(crate::classroom::number(args.len() as i64))),
                    EnvVal::Val(Value::Model{name:kind,args}) if kind=="Regression" && matches!(name.as_str(),"slope"|"intercept") =>
                        Ok(EnvVal::Val(args[usize::from(name=="intercept")].clone())),
                    EnvVal::Val(Value::Model{name:kind,args}) if kind=="Data" && name=="count" =>
                        Ok(EnvVal::Val(crate::classroom::number(args.len() as i64))),
                    EnvVal::Val(Value::Model{name:kind,args}) if kind=="Pattern" =>
                        Ok(EnvVal::Val(crate::facts::pattern(crate::classroom::list(&args[0])?,name,None)?)),
                    EnvVal::Val(Value::Written(w)) => w.field(name).map(EnvVal::Val)
                        .ok_or_else(|| DslError::Runtime(format!("missing part '.{name}'"))),
                    EnvVal::Val(Value::Record(map)) => crate::models::field_of(map, name).map(EnvVal::Val),
                    EnvVal::Val(Value::List(items) | Value::Tuple(items) | Value::Set(items)) if name == "length" =>
                        Ok(EnvVal::Val(Value::Rational(Rational::from_i64(items.len() as i64)))),
                    EnvVal::Corners { feasible, .. } if name == "length" =>
                        Ok(EnvVal::Val(Value::Rational(Rational::from_i64(feasible.len() as i64)))),
                    EnvVal::Val(Value::Set(items)) if name=="size"=>Ok(EnvVal::Val(crate::classroom::number(items.len() as i64))),
                    EnvVal::Val(Value::Coordinates(c)) => {
                        let i = match name.as_str() { "x" | "dx"=>0, "y" | "dy"=>1, "z" | "dz"=>2, _=>4 };
                        c.parts.get(i).cloned().map(|q|EnvVal::Val(Value::Rational(q)))
                            .ok_or_else(||DslError::Runtime(format!("No field '.{name}'.")))
                    },
                    EnvVal::Val(Value::Point(pt)) => match name.as_str() {
                        "x" => Ok(EnvVal::Val(Value::Rational(pt.x))),
                        "y" => Ok(EnvVal::Val(Value::Rational(pt.y))),
                        _ => Err(DslError::Runtime(format!("Point has no field '.{name}'"))),
                    },
                    EnvVal::Val(Value::Structured(s)) => match (s.as_ref(), name.as_str()) {
                        (math_engine_core::Structured::ExactPoint { x, .. }, "x") => Ok(EnvVal::Val(x.clone())),
                        (math_engine_core::Structured::ExactPoint { y, .. }, "y") => Ok(EnvVal::Val(y.clone())),
                        (math_engine_core::Structured::ExactVector { parts }, "x" | "dx") => parts.first().cloned().map(EnvVal::Val).ok_or_else(|| DslError::Runtime(format!("Vector has no field '.{name}'"))),
                        (math_engine_core::Structured::ExactVector { parts }, "y" | "dy") => parts.get(1).cloned().map(EnvVal::Val).ok_or_else(|| DslError::Runtime(format!("Vector has no field '.{name}'"))),
                        (math_engine_core::Structured::ExactVector { parts }, "z" | "dz") => parts.get(2).cloned().map(EnvVal::Val).ok_or_else(|| DslError::Runtime(format!("Vector has no field '.{name}'"))),
                        (math_engine_core::Structured::Parametric { parts, .. }, "x") if parts.len() == 2 => Ok(EnvVal::Val(parts[0].clone())),
                        (math_engine_core::Structured::Parametric { parts, .. }, "y") if parts.len() == 2 => Ok(EnvVal::Val(parts[1].clone())),
                        _ => Err(DslError::Runtime(format!("cannot read field '.{name}' on this value"))),
                    },
                    EnvVal::Val(Value::Vector(v)) => match name.as_str() {
                        "dx" | "x" => Ok(EnvVal::Val(Value::Rational(v.dx))),
                        "dy" | "y" => Ok(EnvVal::Val(Value::Rational(v.dy))),
                        _ => Err(DslError::Runtime(format!("Vector has no field '.{name}'"))),
                    },
                    EnvVal::Val(Value::Exact(x)) if !x.is_real() => match name.as_str() {
                        "re" | "im" => Ok(EnvVal::Val(x.part(name == "im").into_value())),
                        _ => Err(DslError::Runtime(format!("Complex has no field '.{name}'"))),
                    },
                    EnvVal::Val(Value::Complex(c)) => match name.as_str() {
                        "re" => Ok(EnvVal::Val(Value::Rational(c.re))),
                        "im" => Ok(EnvVal::Val(Value::Rational(c.im))),
                        _ => Err(DslError::Runtime(format!("Complex has no field '.{name}'"))),
                    },
                    _ => Err(DslError::Runtime(format!(
                        "cannot read field '.{name}' on this value"
                    ))),
                }?;
                if self.trace.is_some() {
                    if let EnvVal::Val(ref val) = out {
                        self.record_op(crate::work::WorkOp::Other {
                            label: format!(".{name}"),
                            inputs: target_node.into_iter().collect(),
                            result: val.clone(),
                        })?;
                    } else {
                        self.record_opaque(format!(".{name}"), target_node.into_iter().collect())?;
                    }
                }
                Ok(out)
            }
            Expr::Index { target, index } => {
                let seq = self.eval_expr(target)?;
                let seq_node = self.last_node;
                let idx_ev = self.eval_expr(index)?;
                let idx_node = self.last_node;
                let idx_val = self.into_value(idx_ev)?;
                // A table is read by the name of a field, which the check may work out: record(...)[language].
                let out = if let Value::Text(field) = &idx_val {
                    match seq {
                        EnvVal::Json(JsonValue::Object(map), source) => map.get(field).cloned().map(|v| EnvVal::Json(v, source.field(field)))
                            .ok_or_else(|| DslError::Runtime(format!("this table has no field \"{field}\""))),
                        EnvVal::Val(Value::Record(map)) if map.contains_key(field) =>
                            crate::models::field_of(map, field).map(EnvVal::Val),
                        EnvVal::Val(Value::Record(_)) =>
                            Err(DslError::Runtime(format!("this record has no field \"{field}\""))),
                        _ => Err(DslError::Runtime(format!("a list is read by a place, list[0], and \"{field}\" is a word"))),
                    }
                } else {
                    let idx = expect_nonneg_usize(&idx_val)?;
                    match seq {
                        EnvVal::Json(JsonValue::Array(arr), source) => arr
                            .get(idx)
                            .cloned()
                            .map(|v| EnvVal::Json(v, source.index(idx)))
                            .ok_or_else(|| DslError::Runtime(format!("index {idx} out of bounds"))),
                        EnvVal::Val(Value::Matrix(m)) => m.data.get(idx)
                            .map(|row|EnvVal::Val(Value::List(row.iter().cloned().map(Value::Rational).collect())))
                            .ok_or_else(||DslError::Runtime(format!("matrix row {idx} out of bounds"))),
                        EnvVal::Val(Value::Set(items)) if items.len()<=64 && items.iter().all(Value::is_real_number)=>{
                            // Numerical solution sets are indexed in increasing order.
                            sorted(items)?.get(idx).cloned().map(EnvVal::Val).ok_or_else(||DslError::Runtime(format!("index {idx} out of bounds")))
                        }
                        EnvVal::Val(Value::Model { name, mut args }) if name == "zeros" && args.len() == 3 => {
                            args.push(Value::Rational(Rational::from_i64(idx as i64)));
                            Ok(EnvVal::Val(Value::Model { name: "zeros_at".into(), args }))
                        }
                        EnvVal::Val(Value::List(items) | Value::Tuple(items)) => items
                            .get(idx)
                            .cloned()
                            .map(EnvVal::Val)
                            .ok_or_else(|| DslError::Runtime(format!("index {idx} out of bounds"))),
                        EnvVal::Val(Value::Structured(s)) if matches!(s.as_ref(), math_engine_core::Structured::Parametric { .. }) => {
                            let math_engine_core::Structured::Parametric { parts, .. } = *s else { unreachable!() };
                            parts
                                .into_iter()
                                .nth(idx)
                                .map(EnvVal::Val)
                                .ok_or_else(|| DslError::Runtime(format!("index {idx} out of bounds")))
                        }
                        EnvVal::Corners { feasible, .. } => feasible
                            .get(idx)
                            .cloned()
                            .map(|p| EnvVal::Val(Value::Point(p)))
                            .ok_or_else(|| DslError::Runtime(format!("index {idx} out of bounds"))),
                        _ => Err(DslError::Runtime("cannot index non-sequence value".into())),
                    }
                }?;
                if self.trace.is_some() {
                    let inputs: Vec<_> = seq_node.into_iter().chain(idx_node).collect();
                    let traced_val = match &out {
                        EnvVal::Val(val) => Some(val.clone()),
                        EnvVal::Json(j, _) => json_to_value(j).ok(),
                        EnvVal::Corners { feasible, .. } => Some(corners_list(feasible)),
                    };
                    if let Some(result) = traced_val {
                        self.record_op(crate::work::WorkOp::Other {
                            label: "index".into(),
                            inputs,
                            result,
                        })?;
                    } else {
                        self.record_opaque("index", inputs)?;
                    }
                }
                Ok(out)
            }
            Expr::Unary { op, expr } => {
                let ev = self.eval_expr(expr)?;
                let inner_node = self.last_node;
                let v = self.into_value(ev)?;
                let out = eval_unary(*op, v)?;
                if self.trace.is_some() {
                    self.record_op(crate::work::WorkOp::Other {
                        label: format!("{op:?}"),
                        inputs: inner_node.into_iter().collect(),
                        result: out.clone(),
                    })?;
                }
                Ok(EnvVal::Val(out))
            }
            Expr::Binary { op, left, right } => {
                let le = self.eval_expr(left)?;
                let lhs_node = self.last_node;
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
                        let out = Value::Bool(a);
                        if self.trace.is_some() {
                            self.record_op(crate::work::WorkOp::Other {
                                label: format!("{op:?}"),
                                inputs: lhs_node.into_iter().collect(),
                                result: out.clone(),
                            })?;
                        }
                        return Ok(EnvVal::Val(out));
                    }
                    let re = self.eval_expr(right)?;
                    let rhs_node = self.last_node;
                    return match self.into_value(re)? {
                        Value::Bool(b) => {
                            let out = Value::Bool(b);
                            if self.trace.is_some() {
                                self.record_op(crate::work::WorkOp::Other {
                                    label: format!("{op:?}"),
                                    inputs: lhs_node.into_iter().chain(rhs_node).collect(),
                                    result: out.clone(),
                                })?;
                            }
                            Ok(EnvVal::Val(out))
                        }
                        other => Err(DslError::Runtime(format!(
                            "&& and || take true or false, not {}",
                            other.type_name()
                        ))),
                    };
                }
                let re = self.eval_expr(right)?;
                let rhs_node = self.last_node;
                let rv = self.into_value(re)?;
                let is_fraction_add = self.trace.is_some()
                    && *op == BinOp::Add
                    && matches!(
                        (&lv, &rv),
                        (
                            Value::Written(math_engine_core::Writing::Fraction { .. }),
                            Value::Written(math_engine_core::Writing::Fraction { .. }),
                        )
                    );
                let value=if self.calculus && matches!(op,BinOp::Div) && crate::analysis::symbolic(&rv){
                    crate::analysis::combine(*op,lv,rv)?
                }else{eval_binary(*op,lv,rv)?};
                let value = self.guard(value)?;
                if self.trace.is_some() {
                    let op_node = match (is_fraction_add, lhs_node, rhs_node, &value) {
                        (
                            true,
                            Some(left_id),
                            Some(right_id),
                            Value::Written(w @ math_engine_core::Writing::Fraction { .. }),
                        ) => crate::work::WorkOp::AddLikeFractions {
                            left: left_id,
                            right: right_id,
                            result: w.clone(),
                        },
                        _ => crate::work::WorkOp::Other {
                            label: format!("{op:?}"),
                            inputs: lhs_node.into_iter().chain(rhs_node).collect(),
                            result: value.clone(),
                        },
                    };
                    self.record_op(op_node)?;
                }
                Ok(EnvVal::Val(value))
            }
            Expr::If {
                cond,
                then_branch,
                else_branch,
            } => {
                let ce = self.eval_expr(cond)?;
                let cond_node = self.last_node;
                let out = match self.into_value(ce)? {
                    Value::Bool(true) => self.eval_expr(then_branch)?,
                    Value::Bool(false) => self.eval_expr(else_branch)?,
                    other => {
                        return Err(DslError::Runtime(format!(
                            "if condition must be bool, got {}",
                            other.type_name()
                        )))
                    }
                };
                if self.trace.is_some() {
                    let branch_node = self.last_node;
                    let traced_val = match &out {
                        EnvVal::Val(val) => Some(val.clone()),
                        EnvVal::Json(j, _) => json_to_value(j).ok(),
                        EnvVal::Corners { feasible, .. } => Some(corners_list(feasible)),
                    };
                    if let Some(result) = traced_val {
                        self.record_op(crate::work::WorkOp::Other {
                            label: "if".into(),
                            inputs: cond_node.into_iter().chain(branch_node).collect(),
                            result,
                        })?;
                    } else {
                        self.record_opaque("if", cond_node.into_iter().chain(branch_node).collect())?;
                    }
                }
                Ok(out)
            }
            Expr::Call { name, args } => self.eval_call(name, args),
        }
    }

    /// The arguments are worked out here, in a small frame, and the function applied in `apply`, whose frame is
    /// large: so a call nested in a call holds only the small frames while it recurses, and a check nested a hundred
    /// levels deep stays well inside the wasm module's stack.
    fn eval_call(&mut self, name: &str, args: &[Expr]) -> Result<EnvVal, DslError> {
        if matches!(name, "map" | "filter") && args.len() == 3 {
            let out = self.each(name, args)?;
            if self.trace.is_some() {
                if let EnvVal::Val(ref val) = out {
                    self.record_op(crate::work::WorkOp::Other {
                        label: name.into(),
                        inputs: Vec::new(),
                        result: val.clone(),
                    })?;
                } else {
                    self.record_opaque(name, Vec::new())?;
                }
            }
            return Ok(out);
        }
        if name == "corners" && args.len() == 1 {
            let arg = self.eval_expr(&args[0])?;
            let arg_node = self.last_node;
            let val = self.into_value(arg)?;
            let (feasible, excluded) =
                crate::data::corners_with_excluded(crate::classroom::list(&val)?)?;
            let list_val = self.guard(corners_list(&feasible))?;
            if self.trace.is_some() {
                self.record_op(crate::work::WorkOp::Other {
                    label: "corners".into(),
                    inputs: arg_node.into_iter().collect(),
                    result: list_val.clone(),
                })?;
            }
            if excluded.is_empty() {
                return Ok(EnvVal::Val(list_val));
            }
            return Ok(EnvVal::Corners { feasible, excluded });
        }
        if matches!(name, "greatest" | "least") && !args.is_empty() {
            let first = self.eval_expr(&args[0])?;
            let first_node = self.last_node;
            if let EnvVal::Corners { feasible, excluded } = first {
                let mut rest = Vec::with_capacity(args.len().saturating_sub(1));
                let mut arg_nodes = if self.trace.is_some() {
                    let mut v = Vec::with_capacity(args.len());
                    v.push(first_node);
                    v
                } else {
                    Vec::new()
                };
                let mut room = MAX_ENTRIES;
                for arg in &args[1..] {
                    let ev = self.eval_expr(arg)?;
                    if self.trace.is_some() {
                        arg_nodes.push(self.last_node);
                    }
                    let value = self.into_value(ev)?;
                    charge(&value, &mut room, 0)?;
                    rest.push(value);
                }
                let out = self.guard(crate::data::pick_corners(name, &feasible, &excluded, &rest)?)?;
                if self.trace.is_some() {
                    self.record_op(crate::work::WorkOp::Other {
                        label: name.into(),
                        inputs: arg_nodes.into_iter().flatten().collect(),
                        result: out.clone(),
                    })?;
                }
                return Ok(EnvVal::Val(out));
            }
            let mut vals = Vec::with_capacity(args.len());
            let mut arg_nodes = if self.trace.is_some() {
                let mut v = Vec::with_capacity(args.len());
                v.push(first_node);
                v
            } else {
                Vec::new()
            };
            let mut room = MAX_ENTRIES;
            let first_val = match first {
                EnvVal::Json(JsonValue::Object(map), source) => {
                    source.record(&mut self.figure_reads);
                    if map.len() > 1024 {
                        return Err(DslError::Runtime("Record has too many fields.".into()));
                    }
                    Value::Record(
                        map.iter()
                            .map(|(k, v)| Ok((k.clone(), json_to_value(v)?)))
                            .collect::<Result<_, DslError>>()?,
                    )
                }
                v => self.into_value(v)?,
            };
            charge(&first_val, &mut room, 0)?;
            vals.push(first_val);
            for arg in &args[1..] {
                let ev = self.eval_expr(arg)?;
                if self.trace.is_some() {
                    arg_nodes.push(self.last_node);
                }
                let value = self.into_value(ev)?;
                charge(&value, &mut room, 0)?;
                vals.push(value);
            }
            let out = self.apply(name, vals)?;
            if self.trace.is_some() {
                if let EnvVal::Val(ref val) = out {
                    self.record_op(crate::work::WorkOp::Other {
                        label: name.into(),
                        inputs: arg_nodes.into_iter().flatten().collect(),
                        result: val.clone(),
                    })?;
                } else {
                    self.record_opaque(name, arg_nodes.into_iter().flatten().collect())?;
                }
            }
            return Ok(out);
        }
        // A picture's list of things, each a table of its own, has a length though no thing in it is a number.
        if name == "len" && args.len() == 1 {
            let seq = self.eval_expr(&args[0])?;
            let seq_node = self.last_node;
            if let EnvVal::Json(JsonValue::Array(things), source) = &seq {
                source.record_count(&mut self.figure_reads);
                let out = Value::Rational(Rational::from_i64(things.len() as i64));
                if self.trace.is_some() {
                    self.record_op(crate::work::WorkOp::Other {
                        label: "len".into(),
                        inputs: seq_node.into_iter().collect(),
                        result: out.clone(),
                    })?;
                }
                return Ok(EnvVal::Val(out));
            }
            let value = self.into_value(seq)?;
            let out = self.apply(name, vec![value])?;
            if self.trace.is_some() {
                if let EnvVal::Val(ref val) = out {
                    self.record_op(crate::work::WorkOp::Other {
                        label: "len".into(),
                        inputs: seq_node.into_iter().collect(),
                        result: val.clone(),
                    })?;
                }
            }
            return Ok(out);
        }
        let outer=self.rounding;
        let outer_calculus=self.calculus;
        // What the function does first is in the one table of them, `crate::builtins`.
        let does=|flag|crate::builtins::does(name,flag);
        self.calculus |= does(crate::builtins::CALCULUS);
        self.rounding |= does(crate::builtins::ROUNDS);
        let mut vals = Vec::with_capacity(args.len());
        let mut arg_nodes = if self.trace.is_some() {
            Vec::with_capacity(args.len())
        } else {
            Vec::new()
        };
        let mut room=MAX_ENTRIES;
        for arg in args {
            let ev = self.eval_expr(arg)?;
            if self.trace.is_some() {
                arg_nodes.push(self.last_node);
            }
            let value=match ev {
                // A diagram's labels, and the word a fact is about ("£1", a coin, not the amount 1), are read as written.
                EnvVal::Json(j, source) if does(crate::builtins::AS_WRITTEN)=>{
                    source.record(&mut self.figure_reads);
                    diagram_value(&j,0)?
                }
                EnvVal::Json(JsonValue::Object(map), source) if does(crate::builtins::RECORD)=>{
                    source.record(&mut self.figure_reads);
                    if map.len()>1024{return Err(DslError::Runtime("Record has too many fields.".into()))}
                    Value::Record(map.iter().map(|(k,v)| Ok((k.clone(),json_to_value(v)?)))
                        .collect::<Result<_,DslError>>()?)
                }
                v=>self.into_value(v)?,
            };
            charge(&value,&mut room,0)?;
            vals.push(value);
        }
        self.rounding=outer;
        self.calculus=outer_calculus;
        let receiver_is_fraction = self.trace.is_some()
            && matches!(
                vals.first(),
                Some(Value::Written(math_engine_core::Writing::Fraction { .. }))
            );
        let out = self.apply(name, vals)?;
        if self.trace.is_some() {
            if let Some(trace) = &mut self.trace {
                if name == "keep" {
                    trace.used_keep = true;
                }
            }
            if let EnvVal::Val(ref val) = out {
                let op = match (name, arg_nodes.as_slice(), receiver_is_fraction, val) {
                    (
                        "Fraction",
                        [Some(top), Some(bottom)],
                        _,
                        Value::Written(w @ math_engine_core::Writing::Fraction { .. }),
                    ) => crate::work::WorkOp::MakeFraction {
                        top: *top,
                        bottom: *bottom,
                        result: w.clone(),
                    },
                    (
                        ".simplest",
                        [Some(input)],
                        true,
                        Value::Written(w @ math_engine_core::Writing::Fraction { .. }),
                    ) => crate::work::WorkOp::Rewrite {
                        input: *input,
                        kind: crate::work::RewriteKind::Simplest,
                        arg: None,
                        result: w.clone(),
                    },
                    (
                        ".mixed",
                        [Some(input)],
                        true,
                        Value::Written(w @ math_engine_core::Writing::Fraction { .. }),
                    ) => crate::work::WorkOp::Rewrite {
                        input: *input,
                        kind: crate::work::RewriteKind::Mixed,
                        arg: None,
                        result: w.clone(),
                    },
                    (
                        ".improper",
                        [Some(input)],
                        true,
                        Value::Written(w @ math_engine_core::Writing::Fraction { .. }),
                    ) => crate::work::WorkOp::Rewrite {
                        input: *input,
                        kind: crate::work::RewriteKind::Improper,
                        arg: None,
                        result: w.clone(),
                    },
                    (
                        ".over",
                        [Some(input), Some(arg)],
                        true,
                        Value::Written(w @ math_engine_core::Writing::Fraction { .. }),
                    ) => crate::work::WorkOp::Rewrite {
                        input: *input,
                        kind: crate::work::RewriteKind::Over,
                        arg: Some(*arg),
                        result: w.clone(),
                    },
                    _ => crate::work::WorkOp::Other {
                        label: name.into(),
                        inputs: arg_nodes.into_iter().flatten().collect(),
                        result: val.clone(),
                    },
                };
                self.record_op(op)?;
            } else {
                self.record_opaque(name, arg_nodes.into_iter().flatten().collect())?;
            }
        }
        Ok(out)
    }

    /// map(list, "x", body) works body out once for each item, with x naming the item, and lists what it gives;
    /// filter(list, "x", test) keeps the items for which test is true. A thing in a picture stays a table, so
    /// map(figure.pick, "group", group.objects) reads a field of each. The name is the check's only while it runs.
    fn each(&mut self, name: &str, args: &[Expr]) -> Result<EnvVal, DslError> {
        let Expr::Str(var) = &args[1] else {
            return Err(DslError::Runtime(format!(
                "{name} names each item in quotes: {name}(list, \"x\", ...), and then x is the item"
            )));
        };
        let seq = self.eval_expr(&args[0])?;
        let things: Vec<EnvVal> = match seq {
            EnvVal::Json(JsonValue::Array(a), source) => source.items(a),
            EnvVal::Val(Value::List(v) | Value::Tuple(v) | Value::Set(v)) => v.into_iter().map(EnvVal::Val).collect(),
            EnvVal::Corners { feasible, .. } => feasible.into_iter().map(|p| EnvVal::Val(Value::Point(p))).collect(),
            other => {
                let value = self.into_value(other)?;
                return Err(DslError::Runtime(format!("{name} goes through a list, not {}", value.type_name())));
            }
        };
        if things.len() > MAX_ENTRIES {
            return Err(DslError::Runtime(format!("{name} goes through at most {MAX_ENTRIES} items")));
        }
        let outer = self.env.remove(var);
        let outer_node = if self.trace.is_some() {
            self.node_env.remove(var)
        } else {
            None
        };
        let mut out: Vec<EnvVal> = Vec::with_capacity(things.len());
        let mut failed = None;
        for thing in things {
            self.env.insert(var.clone(), thing.clone());
            if self.trace.is_some() {
                self.node_env.remove(var);
            }
            match self.eval_expr(&args[2]) {
                Err(e) => {
                    failed = Some(e);
                    break;
                }
                Ok(got) if name == "map" => out.push(got),
                Ok(got) => match self.into_value(got) {
                    Ok(Value::Bool(true)) => out.push(thing),
                    Ok(Value::Bool(false)) => {}
                    Ok(other) => {
                        failed = Some(DslError::Runtime(format!(
                            "filter keeps an item where its test is true or false, and this test gives {}",
                            other.type_name()
                        )));
                        break;
                    }
                    Err(e) => {
                        failed = Some(e);
                        break;
                    }
                },
            }
        }
        match outer {
            Some(v) => {
                self.env.insert(var.clone(), v);
            }
            None => {
                self.env.remove(var);
            }
        }
        if self.trace.is_some() {
            match outer_node {
                Some(id) => {
                    self.node_env.insert(var.clone(), id);
                }
                None => {
                    self.node_env.remove(var);
                }
            }
        }
        if let Some(e) = failed {
            return Err(e);
        }
        // Things that are tables stay tables; anything else is a list of values.
        if !out.is_empty() && out.iter().all(|v| matches!(v, EnvVal::Json(JsonValue::Object(_), _))) {
            let (rows, sources) = out.into_iter().map(|v| match v {
                EnvVal::Json(j, source) => (j, source),
                EnvVal::Val(_) | EnvVal::Corners { .. } => unreachable!(),
            }).unzip();
            return Ok(EnvVal::Json(JsonValue::Array(rows), Source::Rows(sources)));
        }
        let mut values = Vec::with_capacity(out.len());
        let mut room = MAX_ENTRIES;
        for v in out {
            let value = self.into_value(v)?;
            charge(&value, &mut room, 1)?;
            values.push(value);
        }
        Ok(EnvVal::Val(self.guard(Value::List(values))?))
    }

    #[inline(never)]
    fn apply(&mut self, name: &str, mut vals: Vec<Value>) -> Result<EnvVal, DslError> {
        if matches!(name,"Point"|"Vector") && vals.len()==1{
            let Some(Value::List(items))=vals.pop()else{return Err(DslError::Runtime("Give two to four coordinates.".into()))};
            if !(2..=4).contains(&items.len()){return Err(DslError::Runtime("Give two to four coordinates.".into()))}
            vals=items;
        }
        if name=="rounded" && vals.len()==1{vals.push(crate::classroom::number(1))}
        if name=="Complex" && vals.len()==1{vals.push(crate::classroom::number(0))}
        use crate::builtins::{does,FUNCTION_FORM,LISTS,NUMBER_TEXT,NUMBER_TEXT_ON_NUMBER,REAL,TEXT_FIRST};
        if does(name,NUMBER_TEXT) || does(name,NUMBER_TEXT_ON_NUMBER) && vals[0].is_number(){
            for v in &mut vals{
                if let Value::Text(s)=v{*v=Value::Rational(number_text(s)?)}
            }
        }
        if does(name,TEXT_FIRST) && matches!(&vals[0],Value::Text(_)){
            vals[0]=Value::Rational(crate::data::rational(&vals[0])?);
        }
        if does(name,REAL){
            if let Some(v)=vals.first().filter(|v|v.is_number() && !v.is_real_number() && !matches!(v,Value::Complex(c) if c.is_real())){
                return Err(DslError::Runtime(format!(
                    "{v} is a complex number, and {} takes a real one. Take a part of it, z.re(), z.im() or z.abs(): rounded(Complex(1, 2).abs(), 0.01) is 2.24.",
                    name.trim_start_matches('.'))));
            }
        }
        let name=if does(name,FUNCTION_FORM){&name[1..]}else{name};
        if does(name,LISTS) {
            if let Some(value) = crate::lists::apply(name, &vals)? {
                return Ok(EnvVal::Val(self.guard(value)?));
            }
        }
        if name == "factor" && self.model_aliases && (1..=2).contains(&vals.len()) {
            return match &vals[0] {
                Value::Rational(q) if q.is_integer() && vals.len() == 1 => {
                    self.apply("primes", vals)
                }
                Value::Poly(_) | Value::Multi(_) | Value::Algebraic(_) => {
                    self.apply(".factored", vals)
                }
                other => Err(DslError::Runtime(format!(
                    "factor expects a nonnegative integer or a polynomial, got {}",
                    other.type_name()
                ))),
            };
        }
        let result = match name {
            "select"=>crate::finite::select(&vals)?,
            "rounded" if matches!(&vals[0],Value::Model{name,..} if matches!(name.as_str(),"zeros"|"zero"|"zeros_at"))=>{
                let Value::Model{name,args}=&vals[0] else{unreachable!()};
                crate::analysis::rounded_zeros(name,args,&vals[1],vals.get(2))?
            }
            "pow"=>eval_binary(BinOp::Pow,vals[0].clone(),vals[1].clone())?,
            ".eq"=>Value::Bool(values_equal(&vals[0],&vals[1])?),
            ".letters" if crate::analysis::expression(&vals[0])=>{
                let vars=crate::formulas::variables(&vals[0])?;
                Value::List(vars.into_iter().map(|c|Value::Text(math_engine_core::symbols::show(c,false))).collect())
            }
            ".cmp"|".lt"|".le"|".gt"|".ge" if !matches!(vals[0],Value::Written(_))=>{
                let ord=order_of(&vals[0],&vals[1])?;
                match name{
                    ".cmp"=>crate::classroom::number(ord as i64),
                    ".lt"=>Value::Bool(ord.is_lt()),".le"=>Value::Bool(!ord.is_gt()),
                    ".gt"=>Value::Bool(ord.is_gt()),_=>Value::Bool(!ord.is_lt()),
                }
            }
            ".isWhole"=>Value::Bool(expect_rational(&vals[0])?.is_integer()),
            ".sign"=>crate::classroom::number(order_of(&vals[0],&crate::classroom::number(0))? as i64),
            ".arg"=>{
                let z=Exact::from_value(&vals[0])?;
                if z.is_zero(){
                    return Err(DslError::Runtime("Zero has no angle, so arg() takes a number other than 0: Complex(-1, 1).arg() is 3π/4.".into()));
                }
                let length=nth_root(&z.mul(&z.conj())?.into_value(),2)?;
                let ratio=eval_binary(BinOp::Div,z.part(false).into_value(),length)?;
                // An angle with no exact value, as that of 3 + 4i, has one only as a decimal, as acos(3/5) does.
                let angle=match trig::inverse_angle("acos",&ratio){
                    Ok(angle)=>simplify_pi_value(angle),
                    Err(e)=>match crate::numeric::inverse("acos",&ratio){
                        Ok(estimate) if self.rounding=>estimate,
                        Ok(_)=>return Err(MathError::DomainError(format!(
                            "The angle of {} has no exact value here, so arg() gives it only as a decimal. Round it: \
                             rounded(Complex(3, 4).arg(), 0.01) is 0.93, and rounded(inDegrees(Complex(3, 4).arg()), 0.1) \
                             is 53.1 in degrees.",vals[0])).into()),
                        Err(_)=>return Err(e.into()),
                    },
                };
                if order_of(&z.part(true).into_value(),&crate::classroom::number(0))?.is_lt(){eval_unary(UnaryOp::Neg,angle)?}else{angle}
            }
            ".has" if matches!(vals[0],Value::Comparison(_))=>crate::formulas::contains(&vals[0],&vals[1])?,
            ".or"|".and"|".except"|".of"|".has" if matches!(vals[0],Value::Region(_)|Value::Interval(_))=>crate::structure::region(name,&vals)?,
            "Point" if vals.len()==2 && vals.iter().all(Value::is_real_number) && vals.iter().any(crate::coefficients::exact)=>
                math_engine_core::Structured::ExactPoint{x:vals[0].clone(),y:vals[1].clone()}.value(),
            "Vector" if (2..=4).contains(&vals.len()) && vals.iter().all(Value::is_real_number) && vals.iter().any(crate::coefficients::exact)=>
                math_engine_core::Structured::ExactVector{parts:vals}.value(),
            "Line" if vals.iter().any(|v|crate::coefficients::exact(v) || matches!(v,Value::Structured(_)))=>
                crate::coefficients::line(&vals[0],&vals[1])?,
            ".at" if matches!(&vals[0],Value::Function(f) if f.quotient().is_none()) &&
                matches!(&vals[1],Value::Record(_))=>crate::analysis::substitute(&vals[0],&vals[1])?,
            ".at" if matches!(vals[0],Value::Poly(_)|Value::Multi(_)|Value::Fraction(_)|Value::Function(_)) &&
                matches!(&vals[1],Value::Record(map) if map.values().any(crate::coefficients::exact))=>
                crate::coefficients::at(&vals[0],&vals[1])?,
            ".where" if matches!(&vals[0],Value::Poly(_)) && crate::coefficients::exact(&vals[2])=>
                crate::coefficients::method(name,&vals)?,
            ".top"|".bottom"|".at"|".derivative"|".antiderivative"|".degree"|".coef"|".termCount"|".constant"|".leading"|".roots"|".complexRoots"|".where"
                if matches!(&vals[0],Value::Algebraic(_))=>crate::coefficients::method(name,&vals)?,
            ".top"|".bottom"=>crate::fractions::part(&vals[0],name==".top")?,
            ".meets"=>match (&vals[0],&vals[1]){
                (Value::Comparison(a),Value::Comparison(b))=>match a.meets_general(b)? {
                    math_engine_core::algebra::LineMeeting::Unique(pt) => Value::Point(pt),
                    math_engine_core::algebra::LineMeeting::Parametric(v) => v,
                    math_engine_core::algebra::LineMeeting::Parallel => {
                        return Err(DslError::Math(math_engine_core::MathError::DomainError(
                            "no solution: the lines are parallel and do not meet".into(),
                        )));
                    }
                },
                _=>return Err(DslError::Runtime("Use two linear equations.".into()))
            }
            ".solvedFor"=>{
                let letter=crate::classroom::text(&vals[1])?;
                has_letter(&vals[0],letter)?;
                crate::formulas::isolate(&vals[0],letter,vals.get(2).map(crate::classroom::text).transpose()?)?
            }
            "Sum"|"Difference"|"Product"|"Power"|"Quotient"|"expanded"|"primePowers"|".repeated"=>crate::notation::written(name,&vals)?,
            ".list" if matches!(vals[0],Value::List(_))=>vals[0].clone(),
            "Every"|"asin.all"|"acos.all"|"atan.all"=>crate::structure::periodic(name,&vals)?,
            "Groups"=>crate::structure::groups(&vals[0])?,
            "AnyOrder"|"Ordered"=>crate::structure::sequence(name,&vals)?,
            "Piecewise"=>crate::structure::piecewise(&vals)?,
            ".integral" if vals.len()==2 && !matches!(vals[1],Value::Text(_))=>return Err(DslError::Runtime(
                "integral takes both ends, as f.integral(0, 2), the letter it is taken in, as f.integral(\"x\"), or nothing for every antiderivative, as f.integral().".into())),
            ".integral" if vals.len()<=2=>crate::structure::primitive(&vals[0],vals.get(1))?,
            ".integral" if vals.len()==4=>crate::analysis::integrate_in(&vals[0],&vals[1],&vals[2],crate::analysis::named(&vals[3])?)?,
            ".slope"|".distance"|".midpoint"|"slope"|"dist"|"midpoint" if vals.len()==2 && vals.iter().any(crate::coefficients::exact_point)=>
                crate::coefficients::points(name,&vals[0],&vals[1])?,
            ".add" | ".sub" | ".dot" | ".cross" | ".times"
                if vals.len() == 2
                    && matches!(vals[0], Value::Vector(_) | Value::Coordinates(_))
                    && (matches!(&vals[1], Value::Structured(s) if matches!(s.as_ref(), math_engine_core::Structured::ExactVector { .. }))
                        || (name == ".times" && crate::coefficients::exact(&vals[1]))) =>
            {
                let parts = match &vals[0] {
                    Value::Vector(v) => vec![Value::Rational(v.dx.clone()), Value::Rational(v.dy.clone())],
                    Value::Coordinates(c) if c.vector => c.parts.iter().cloned().map(Value::Rational).collect(),
                    _ => return Err(DslError::Runtime("Use vectors of the same dimension.".into())),
                };
                crate::structure::apply(&math_engine_core::Structured::ExactVector { parts }, name, &vals[1..])?
            }
            method if method.starts_with('.') && matches!(vals.first(),Some(Value::Structured(_)))=>{
                let Value::Structured(item)=&vals[0] else{unreachable!()};
                crate::structure::apply(item,method,&vals[1..])?
            }
            ".where"=>{
                if matches!(vals[0], Value::Poly(_) | Value::Fraction(_) | Value::Function(_))
                    || matches!(vals[2], Value::Poly(_) | Value::Fraction(_) | Value::Function(_))
                {
                    solve_inequality(&vals[0], &vals[2], &vals[1])?
                } else {
                    return Err(DslError::Runtime("Use .where on a polynomial or rational expression.".into()));
                }
            }
            ".in"|".out"=>{
                let Value::Model{name:kind,args}=&vals[0] else{return Err(DslError::Runtime("Use a function machine.".into()))};
                if kind!="Machine"{return Err(DslError::Runtime("Use a function machine.".into()))}
                crate::models::machine(args,&vals[1],name==".in")?
            }
            "log" if crate::analysis::expression(&vals[0])=>crate::formulas::log(vals[0].clone(),vals[1].clone())?,
            "sin"|"cos"|"tan"|"sec"|"cot"|"csc"|"asin"|"acos"|"atan"|"ln"|"exp"|"sqrt"|"abs" if crate::analysis::expression(&vals[0])=>{
                if matches!(name, "sin"|"cos"|"tan"|"sec"|"cot"|"csc"|"asin"|"acos"|"atan") {
                    self.angle_radians = true;
                }
                crate::analysis::unary(name,vals[0].clone())?
            }
            ".at" if matches!(vals[0],Value::Fraction(_))=>crate::fractions::at(&vals[0],&vals[1]).map_err(|e|crate::limits::undefined_at(&vals[0],&vals[1],e))?,
            ".at" if matches!(vals[0],Value::Function(_)) && matches!(vals[1],Value::Record(_))=>{
                let Value::Record(map)=&vals[1]else{unreachable!()};
                let x=crate::analysis::variable(&vals[0])?.ok_or_else(||DslError::Runtime("No variable to replace.".into()))?;
                let arg=map.iter().find_map(|(k,v)|(math_engine_core::symbols::one(k)==Some(x)).then_some(v))
                    .ok_or_else(||DslError::Runtime("Give the value of the independent variable.".into()))?;
                if map.len()!=1{return Err(DslError::Runtime("Give the value of one variable.".into()))}
                if matches!(arg,Value::Poly(_)|Value::Multi(_)) && matches!(&vals[0],Value::Function(f) if f.quotient().is_some()){
                    crate::fractions::at(&vals[0],&vals[1])?
                }else{crate::analysis::at(&vals[0],arg)?}
            }
            ".derivative" if vals.len()==2 && matches!(vals[0],Value::Fraction(_)|Value::Function(_))=>
                crate::analysis::slope(&vals[0],crate::analysis::named(&vals[1])?)?,
            ".antiderivative" if vals.len()==2=>{
                let var=crate::analysis::named(&vals[1])?;
                crate::analysis::primitive(&vals[0],var).map_err(|why|crate::analysis::past(&vals[0],why))?
            }
            ".derivative" if vals.len()==2=>{
                let letter=crate::classroom::text(&vals[1])?;
                let var=math_engine_core::symbols::one(letter).ok_or_else(||DslError::Runtime("Use a single letter for a partial derivative.".into()))?;
                let p=math_engine_core::Sparse::from_value(&vals[0])?;
                p.derivative(var).into_value(var)
            }
            "derivative"|".derivative"=>{
                let d=crate::analysis::derivative(&vals[0])?;
                if let Some(x)=vals.get(1){
                    // A formal derivative can have a larger domain, e.g. d ln(x)/dx = 1/x.
                    crate::analysis::at(&vals[0],x)?;
                    crate::analysis::at(&d,x)?
                }else{d}
            }
            "poly_deriv" if matches!(vals[0],Value::Function(_))=>crate::analysis::derivative(&vals[0])?,
            "poly_anti" if matches!(vals[0],Value::Function(_))=>crate::analysis::anti(&vals[0])?,
            ".antiderivative"=>crate::analysis::anti(&vals[0])?,
            ".anyForm" if vals[0].is_number() || matches!(vals[0],Value::Poly(_)|Value::Multi(_)|Value::Function(_)|Value::Fraction(_)|Value::Algebraic(_))=>{
                if matches!(vals[0],Value::Function(_)){crate::polynomial::quotient(&vals[0])?;}
                math_engine_core::Structured::Equivalent{whole:vals[0].clone()}.value()
            }
            ".as" if matches!(vals[0],Value::Poly(_)|Value::Multi(_)|Value::Function(_)|Value::Fraction(_)|Value::Algebraic(_))=>{
                let accepted=matches!(&vals[1..],[Value::Structured(item)] if matches!(item.as_ref(),math_engine_core::Structured::Expression{notation} if math_engine_core::expression::equivalent(&vals[0],&notation.text)));
                if !accepted{return Err(DslError::Runtime(math_engine_core::expression::form_refused(&vals[0],&vals[1])))}
                vals[1].clone()
            }
            ".roots" if vals.len()==1 && matches!(vals[0],Value::Function(_)|Value::Fraction(_))=>crate::polynomial::solve(&vals[0])?,
            // A polynomial with π or a root among its numbers is named by its degree and terms as any other is.
            ".name" if matches!(vals[0],Value::Algebraic(_))=>{
                let p=math_engine_core::Algebraic::from_value(&vals[0])?;
                let p=p.as_polynomial()?;
                crate::polynomial::name(p.degree(),p.count(),&vals[1..])?
            }
            ".dividedBy"|".standard"|".vertexForm"|
            ".coef"|".multiplicity"|".turningPoints"|".minima"|".maxima"|".inflections"|
            ".at"|".leading"|".constant"|".termCount"|".name"|".degree"|".quotient"|".remainder"|".roots"|".complexRoots"
                if matches!(vals[0],Value::Poly(_)|Value::Multi(_)) =>crate::polynomial::method(name,&vals)?,
            ".dividedBy"|".standard"|
            ".coef"|".leading"|".constant"|".termCount"|".name"|".degree"|".quotient"|".remainder"
                if matches!(&vals[0], Value::Fraction(f) if f.bottom.degree() == 0) => {
                let Value::Fraction(f) = &vals[0] else { unreachable!() };
                let p = f.as_polynomial()?;
                let var = f.variables().into_iter().next().unwrap_or('x');
                let receiver = if p.degree() == 0 {
                    Value::Poly(Poly::constant(var, p.coefficient("")))
                } else {
                    p.into_value(var)
                };
                let mut next = vals.to_vec();
                next[0] = receiver;
                crate::polynomial::method(name, &next)?
            }
            // These are worked out in whole numbers and fractions: with π or a root beside a letter, say so.
            ".dividedBy"|".vertexForm"|".multiplicity"|".turningPoints"|".minima"|".maxima"|".inflections"|
            ".quotient"|".remainder" if matches!(vals[0],Value::Algebraic(_))=>
                return Err(crate::polynomial::plain_only(name,&vals[0])),
            ".div" if matches!(&vals[0],Value::Model{name,..} if name=="factorial")=>crate::polynomial::factorial_ratio(&vals[0],&vals[1])?,
            ".neg"=>eval_unary(UnaryOp::Neg,vals[0].clone())?,
            ".mul"|".div"|".add"|".sub"|".pow" if vals.len()==2 &&
                (vals[0].is_number()||matches!(vals[0],Value::Poly(_)|Value::Multi(_)|Value::Function(_)|Value::Fraction(_)|Value::Algebraic(_)))=>{
                let op=match name{".mul"=>BinOp::Mul,".div"=>BinOp::Div,".add"=>BinOp::Add,".sub"=>BinOp::Sub,_=>BinOp::Pow};
                if op==BinOp::Div && crate::analysis::symbolic(&vals[1]){
                    crate::analysis::combine(op,vals[0].clone(),vals[1].clone())?
                }else{eval_binary(op,vals[0].clone(),vals[1].clone())?}
            },
            ".at" if crate::analysis::symbolic(&vals[0])=>{
                crate::analysis::variable(&vals[0])?;
                crate::analysis::at(&vals[0],&vals[1]).map_err(|e|crate::limits::undefined_at(&vals[0],&vals[1],e))?
            }
            "integral"|".integral" if vals.len()==3=>crate::analysis::integral(&vals[0],&vals[1],&vals[2])?,
            "Integral"|"Sigma"=>crate::notation::bounded_sum(name=="Sigma",&vals)?,
            "sigma"=>crate::analysis::sigma(&vals[0],&vals[1],&vals[2],&vals[3])?,
            "limit" if matches!(vals[1],Value::Text(_)) && crate::analysis::infinity(&vals[1]).is_none()=>crate::limits::limit_in(&vals)?,
            "limit" if vals.len()>3=>return Err(DslError::Runtime(
                "limit takes the expression, where its letter goes and a side: limit(f, 0, \"+\"). With more than one letter, name the one that moves: limit(f, \"h\", 0).".into())),
            "limit"=>crate::analysis::limit(&vals[0],&vals[1],vals.get(2))?,
            "minimum"|"maximum"=>crate::analysis::extremum(name,&vals)?,
            "zeros"|"zero"=>Value::Model{name:name.into(),args:vals},
            "F" => match vals.as_slice() {
                [Value::Rational(r)] => Value::Rational(r.clone()),
                [Value::Text(s)] => Value::Rational(number_text(s)?),
                [Value::Poly(p)] if p.degree().unwrap_or(0)==0=>Value::Rational(p.coeffs.first().cloned().unwrap_or_else(Rational::zero)),
                [Value::Rational(n), Value::Rational(d)] => Value::Rational(n.checked_div(d)?),
                _ => {
                    return Err(DslError::Runtime(
                        "F(...) expects a number, fraction string, or (num, den)".into(),
                    ))
                }
            },
            "known" if vals.len()==2 && !matches!(&vals[1],Value::Text(s) if !s.trim().is_empty() && s.len()<=512)=>
                return Err(DslError::Runtime("Use a short explanation for a known fact.".into())),
            "power_roots" => math_engine_core::power::solve(crate::classroom::text(&vals[0])?)?.answer,
            "isolate" => math_engine_core::linear::derive(crate::classroom::text(&vals[0])?, None)?.answer,
            "known" => {
                // Said beside the answer when the pack is checked: takes as known 60, or 180 (degrees in a triangle).
                let fact = vals[0].format_as(None).unwrap_or_else(|_| vals[0].to_string());
                let said = match vals.get(1) {
                    Some(Value::Text(which)) => format!("{fact} ({})", which.trim()),
                    _ => fact,
                };
                if !self.known.contains(&said) {
                    self.known.push(said);
                }
                vals[0].clone()
            }
            "extra" => vals[0].clone(),
            "fits" => {
                let Some(candidate) = &self.candidate else {
                    return Err(DslError::Runtime(
                        "fits(value) says whether a value is the answer a check is handed, and only a problem whose answers vary (varies = true) hands one".into(),
                    ));
                };
                Value::Bool(vals[0].matches_answer(&candidate.text, candidate.show_as, None).unwrap_or(false))
            }
            "keep" => match vals.len() {
                2 => self.keep_one(&vals[0], vals[1].clone(), None, false)?,
                3 => self.keep_one(&vals[0], vals[1].clone(), Some(&vals[2]), false)?,
                n if n >= 4 && n % 2 == 0 => {
                    let mut kept_vals = Vec::with_capacity(n / 2);
                    for pair in vals.chunks_exact(2) {
                        kept_vals.push(self.keep_one(&pair[0], pair[1].clone(), None, true)?);
                    }
                    Value::Tuple(kept_vals)
                }
                _ => {
                    return Err(DslError::Runtime(format!(
                        "keep takes (name, value), (name, value, format), or name/value pairs keep(\"a\", v1, \"b\", v2); \
                         to format multiple kept values, call keep(\"name\", value, \"format\") on separate lines (valid formats: {VALID_SHOW_AS})"
                    )));
                }
            },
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
                Value::Coordinates(c) if c.vector => c.apply("length",&[])?,
                Value::Vector(v) => simplify_radical_value(v.magnitude()?),
                Value::Exact(z) if !z.is_real() => {
                    let norm = z.mul(&z.conj())?.into_value();
                    nth_root(&norm, 2)?
                }
                v @ (Value::Radical(_) | Value::Pi(_) | Value::Exact(_) | Value::RealRoot(_)) => {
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
            "money" => {
                let value = expect_rational(&vals[0])?;
                value.check_money_amount()?;
                Value::Rational(value)
            }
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
                    Value::Model{name,args} if matches!(name.as_str(),"zeros"|"zero"|"zeros_at")=>crate::analysis::zeros(name,args,places)?,
                    v if crate::numeric::is_estimate(v) || matches!(v,Value::Function(_))=>crate::numeric::round(v,places)?,
                    v => Value::Rational(approx::round_value(v, places)?),
                }
            }
            "root" if crate::analysis::expression(&vals[0])=>{
                let n=vals.get(1).map(expect_nonneg_u64).transpose()?.unwrap_or(2);
                match n{
                    2=>crate::analysis::unary("sqrt",vals[0].clone())?,
                    3..=60=>math_engine_core::equation::principal(vals[0].clone(),n as usize)?,
                    _=>return Err(DslError::Runtime("Use a root index from 2 to 60.".into())),
                }
            },
            "root" => nth_root(&vals[0], vals.get(1).map(expect_nonneg_u64).transpose()?.unwrap_or(2))?,
            "ln" => Exact::from_value(&vals[0])?.ln()?.into_value(),
            "exp" => Exact::from_value(&vals[0])?.exp()?.into_value(),
            "log" => {
                let arg = Exact::from_value(&vals[0])?.ln()?;
                let base = Exact::from_value(&vals[1])?.ln()?;
                if base.is_zero() {
                    return Err(DslError::Runtime("a logarithm's base cannot be 1".into()));
                }
                arg.div(&base)?.into_value()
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
                v => nth_root(v, 2)?,
            },
            // gcd(12, 18, 30) and lcm(2, 3, 4): two numbers at a time, as a child finds them.
            "gcd" | "lcm" => {
                let mut acc = expect_rational(&vals[0])?;
                for v in &vals[1..] {
                    let next = expect_rational(v)?;
                    acc = if name == "gcd" { acc.gcd_int(&next)? } else { acc.lcm_int(&next)? };
                }
                Value::Rational(acc)
            }
            "mod" => {
                let (a,b)=(expect_rational(&vals[0])?,expect_rational(&vals[1])?);
                // Whole numbers leave the remainder the proved division check confirms.
                if a.is_integer() && b.is_integer() {
                    Value::Rational(a.mod_int(&b)?)
                } else {
                    let count=a.checked_div(&b)?.floor_checked();
                    Value::Rational(a-b*count)
                }
            }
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
                let at = extreme_at(&items, name == "max", order_of)?
                    .ok_or_else(|| DslError::Runtime(format!("{name}() of an empty list")))?;
                items[at].clone()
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
            "SetOf"|".subsets"|".has"|".union"|".intersect"|".minus"=>crate::finite::apply(name,&vals)?,
            ".list" if matches!(vals[0],Value::Set(_))=>crate::finite::apply(name,&vals)?,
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
            "Complex.root" => principal_root(&vals[0])?,
            "Complex.polar" => {
                let radius=Exact::from_value(&vals[0])?;
                if matches!(&vals[1], Value::Pi(_)) {
                    self.angle_radians = true;
                } else if matches!(&vals[1], Value::Rational(_)) {
                    self.angle_degrees = true;
                }
                let angle=angle_as_degrees(&vals[1])?;
                let real=Exact::from_value(&trig::special_angle("cos",&angle)?)?;
                let imag=Exact::from_value(&trig::special_angle("sin",&angle)?)?;
                Exact::complex(&radius.mul(&real)?,&radius.mul(&imag)?)?.into_value()
            },
            "Complex" => match (&vals[0], &vals[1]) {
                (Value::Rational(a), Value::Rational(b)) => Value::Complex(Complex::new(a.clone(), b.clone())),
                (a, b) => Exact::complex(&Exact::from_value(a)?, &Exact::from_value(b)?)?.into_value(),
            },
            "re" | "im" => match &vals[0] {
                Value::Complex(c) => Value::Rational(if name == "re" { c.re.clone() } else { c.im.clone() }),
                Value::Exact(x) => x.part(name == "im").into_value(),
                v if v.is_real_number() => if name == "re" { v.clone() } else { Value::Rational(Rational::zero()) },
                other => return Err(DslError::Runtime(format!("{name}() expects a number, got {}", other.type_name()))),
            },
            "conj" => match &vals[0] {
                Value::Complex(c) => simplify_complex_value(c.conj()),
                Value::Exact(x) => x.conj().into_value(),
                v if v.is_real_number() => v.clone(),
                other => return Err(DslError::Runtime(format!("conj() expects a number, got {}", other.type_name()))),
            },
            // ---------- Exact Pi & Special-Angle Trigonometry ----------
            "deg"|"degrees" => simplify_pi_value(PiExpr::from_degrees(&expect_rational(&vals[0])?)?),
            "inDegrees" if matches!(&vals[0],Value::Structured(_))=>{
                let Value::Structured(item)=&vals[0] else{unreachable!()};
                crate::structure::apply(item,".inDegrees",&[])?
            }
            "inDegrees" if vals[0].is_real_number() || crate::numeric::is_estimate(&vals[0])=>{
                let numerator=eval_binary(BinOp::Mul,vals[0].clone(),crate::classroom::number(180))?;
                eval_binary(BinOp::Div,numerator,Value::Pi(PiExpr::pi()))?
            }
            // An angle in radians, in degrees: a multiple of π gives a whole or a fraction, and any other real angle,
            // as one radian, gives 180/π times itself, as inDegrees does.
            "in_degrees" => match &vals[0] {
                Value::Pi(p) if p.to_degrees().is_ok() => Value::Rational(p.to_degrees()?),
                Value::Rational(r) if r.is_zero() => Value::Rational(Rational::zero()),
                v if v.is_real_number() || crate::numeric::is_estimate(v) => {
                    let numerator=eval_binary(BinOp::Mul,v.clone(),crate::classroom::number(180))?;
                    eval_binary(BinOp::Div,numerator,Value::Pi(PiExpr::pi()))?
                }
                other => {
                    return Err(DslError::Runtime(format!(
                        "in_degrees() takes an angle in radians, a number as PI / 6 or 1, and gives it in degrees; \
                         got {}",
                        other.type_name()
                    )))
                }
            },
            "sin" | "cos" | "tan" | "sec" | "csc" | "cot" => {
                if matches!(&vals[0], Value::Pi(_)) {
                    self.angle_radians = true;
                } else if matches!(&vals[0], Value::Rational(r) if !r.is_zero()) {
                    self.angle_degrees = true;
                }
                match angle_as_degrees(&vals[0]) {
                Ok(angle) => match trig::special_angle(name,&angle){
                    Ok(v)=>v,
                    Err(_) if self.rounding && !angle.checked_div(&Rational::from_ratio(3,4)?)?.is_integer()=>crate::numeric::trig(name,&angle)?,
                    Err(e)=>return Err(round_for_a_decimal(e,self.rounding,&format!("rounded({name}({}), 0.001)",vals[0])).into()),
                },
                // Any other real angle in degrees, as inDegrees(1) (one radian), has a value only as a decimal.
                Err(_) if self.rounding && vals[0].is_real_number() => crate::numeric::trig_in_degrees(name,&vals[0])?,
                Err(_) if crate::numeric::is_estimate(&vals[0]) => return Err(DslError::Runtime(
                    "An angle known only as a decimal is not read as an angle here: round it first, or give it exactly.".into())),
                Err(_) if vals[0].is_real_number() => return Err(DslError::Runtime(format!(
                    "{name} of this angle has no exact value here; for a decimal, round it, as rounded({name}(…), 0.001)"))),
                Err(e) => return Err(e),
                }
            },
            // Out of its domain there is no angle at all; any other number that is not a special angle's has one only
            // as a decimal, in radians.
            "asin" | "acos" | "atan" => {
                self.angle_radians = true;
                match trig::inverse_angle(name, &vals[0]) {
                Ok(angle) => simplify_pi_value(angle),
                Err(e) => match crate::numeric::inverse(name, &vals[0]) {
                    Ok(estimate) if self.rounding => estimate,
                    Ok(_) => return Err(round_for_a_decimal(e,false,&format!("rounded(inDegrees({name}({})), 0.1)",vals[0])).into()),
                    Err(why) if vals[0].is_real_number() || crate::numeric::is_estimate(&vals[0]) => return Err(why.into()),
                    Err(_) => return Err(e.into()),
                },
                }
            },
            // ---------- Polynomials & Solvers & Intervals ----------
            "P" => {
                // P(given.e): the expression a given holds, read as the problem prints it.
                if let [Value::Text(text)] = vals.as_slice() {
                    if let Some(name) = math_engine_core::symbols::spelled_greek(text) {
                        return Err(DslError::Runtime(format!(
                            "A Greek letter is written with a backslash or as itself: P(\"\\\\{name}\").")));
                    }
                    if matches!(text.trim(),"\\pi"|"π") || contains_spelled_pi(text) {
                        return Err(DslError::Runtime(
                            "π is the number PI and not a letter: PI * P(\"r\") ^ 2 is πr^2. P(\"p*i\") is p times i.".into()));
                    }
                    math_engine_core::expression::read_given(text)?
                } else if vals.iter().any(crate::coefficients::exact) {
                    if vals.len()>33{return Err(DslError::Runtime("Use at most 33 exact coefficients.".into()))}
                    let mut p=math_engine_core::Terms::default();
                    for value in &vals{
                        let c=math_engine_core::Algebraic::from_value(value)?;
                        if !value.is_real_number(){return Err(DslError::Runtime("Use real numeric coefficients.".into()))}
                        p=p.mul(&math_engine_core::Terms::variable('x'))?.add(&c.top)?;
                    }
                    math_engine_core::Algebraic::polynomial(p).into_value()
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
                Value::Poly(p) if vals[1].as_rational().is_some() => Value::Rational(p.eval(&expect_rational(&vals[1])?)),
                Value::Poly(p) => {
                    let x = Exact::from_value(&vals[1])?;
                    let mut result = Exact::rational(Rational::zero());
                    for c in p.coeffs.iter().rev() {
                        result = result.mul(&x)?.add(&Exact::rational(c.clone()))?;
                        self.guard(result.clone().into_value())?;
                    }
                    result.into_value()
                }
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
            "rational"=>{
                let value=crate::analysis::combine(BinOp::Div,vals[0].clone(),vals[1].clone())?;
                if !matches!(value,Value::Fraction(_)|Value::Algebraic(_)){crate::polynomial::quotient(&value)?;}
                value
            },
            ".vertex"=>match &vals[0]{
                Value::Poly(p)=>crate::polynomial::vertex(p)?,
                Value::Fraction(f) if f.bottom.degree() == 0 => {
                    let poly_sparse = f.as_polynomial()?;
                    let vars = f.variables();
                    if vars.len() != 1 {
                        return Err(DslError::Runtime("A vertex requires a quadratic in one variable.".into()));
                    }
                    let var = *vars.first().unwrap();
                    let p = poly_sparse.univariate(var)?;
                    let Value::Point(pt) = crate::polynomial::vertex(&p)? else {
                        return Err(DslError::Runtime("A vertex requires a quadratic.".into()));
                    };
                    let var_name = math_engine_core::symbols::show(var, false);
                    let at_pt = f.at(&std::collections::BTreeMap::from([(
                        var_name.clone(),
                        Value::Rational(pt.x.clone()),
                    )]));
                    if matches!(at_pt, Err(math_engine_core::MathError::DivisionByZero)) {
                        return Err(DslError::Runtime(format!(
                            "The vertex at {var_name} = {} is an excluded point. Use .quotient(d) for polynomial division.",
                            pt.x
                        )));
                    }
                    at_pt?;
                    Value::Point(pt)
                }
                // A quadratic with π or a root in it, πr² - 50, is one: its vertex is what is past the engine.
                Value::Algebraic(_) => return Err(crate::polynomial::plain_only(".vertex",&vals[0])),
                _=>return Err(DslError::Runtime("A vertex requires a quadratic.".into())),
            },
            "holes"=>crate::polynomial::holes(&vals[0],&vals[1])?,
            "asymptotes"=>crate::polynomial::asymptotes(&vals[0])?,
            "nthTerm"=>crate::polynomial::term(&vals)?,
            "solve" => {
                let result = crate::polynomial::solutions(&vals)?;
                let is_periodic = matches!(
                    &result,
                    Value::Structured(s) if matches!(s.as_ref(), math_engine_core::Structured::Periodic { .. })
                );
                if self.angle_degrees
                    && self.angle_radians
                    && (is_periodic || vals.iter().any(Value::uses_symbolic_trig))
                {
                    return Err(DslError::Math(math_engine_core::MathError::DomainError(
                        "Mixed angle conventions: plain numeric trig (e.g. sin(30)) uses degrees while symbolic/π trig uses radians. Convert explicitly with degrees(...) (e.g. sin(degrees(30))) or use radians (e.g. sin(PI/6)).".into(),
                    )));
                }
                result
            }
            "Equation" => {
                if self.angle_degrees
                    && self.angle_radians
                    && vals.iter().any(Value::uses_symbolic_trig)
                {
                    return Err(DslError::Math(math_engine_core::MathError::DomainError(
                        "Mixed angle conventions: plain numeric trig (e.g. sin(30)) uses degrees while symbolic/π trig uses radians. Convert explicitly with degrees(...) (e.g. sin(degrees(30))) or use radians (e.g. sin(PI/6)).".into(),
                    )));
                }
                math_engine_core::equation::make(&vals[0], &vals[1])?
            }
            ".within" if matches!(&vals[0], Value::Set(_)) => {
                let Value::Set(items) = &vals[0] else { unreachable!() };
                let (lo, hi) = (&vals[1], &vals[2]);
                let bounds = match vals.get(3) {
                    None => "[)",
                    Some(Value::Text(s)) if matches!(s.as_str(), "[]" | "[)" | "(]" | "()") => s.as_str(),
                    _ => return Err(DslError::Runtime(
                        "within takes the two ends of a stretch, and how each is closed: within(0, 2 * PI, \"[]\").".into(),
                    )),
                };
                let mut out = Vec::new();
                for item in items {
                    let ca = approx::compare(item, lo)?;
                    let cb = approx::compare(item, hi)?;
                    let lo_ok = ca.is_gt() || (ca.is_eq() && bounds.starts_with('['));
                    let hi_ok = cb.is_lt() || (cb.is_eq() && bounds.ends_with(']'));
                    if lo_ok && hi_ok {
                        out.push(item.clone());
                    }
                }
                Value::Set(out)
            }
            "solve_complex" => match &vals[0] {
                Value::Poly(p) => Value::Set(solve_poly(p, true)?),
                other => {
                    return Err(DslError::Runtime(format!(
                        "solve_complex() expects polynomial, got {}",
                        other.type_name()
                    )))
                }
            },
            "solve_ineq" if matches!(vals[0], Value::Poly(_) | Value::Fraction(_) | Value::Function(_))
                || matches!(vals[1], Value::Poly(_) | Value::Fraction(_) | Value::Function(_)) => {
                solve_inequality(&vals[0], &vals[1], &vals[2])?
            }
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
            "Interval" if vals.len()<=3=>{
                let marks=vals.get(2).map(crate::classroom::text).transpose()?.unwrap_or("()");
                if !matches!(marks,"[]"|"()"|"[)"|"(]"){return Err(DslError::Runtime("Invalid interval brackets.".into()))}
                if vals[..2].iter().any(|v|v.is_real_number()&&v.as_rational().is_none()){
                    Value::Region(math_engine_core::Region::bounded(vals[0].clone(),vals[1].clone(),marks.starts_with('['),marks.ends_with(']'))?)
                }else{
                    Value::Interval(Interval::new(parse_endpoint(&vals[0],true)?,marks.starts_with('['),parse_endpoint(&vals[1],false)?,marks.ends_with(']'))?)
                }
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
                Value::Region(r)=>Value::Bool(r.contains(&vals[1])?),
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
                    match a.solve_linear_system(&b?)? {
                        math_engine_core::LinearSolution::Unique(sol) => {
                            Value::List(sol.into_iter().map(Value::Rational).collect())
                        }
                        math_engine_core::LinearSolution::Inconsistent => Value::Set(vec![]),
                        math_engine_core::LinearSolution::Parametric {
                            particular,
                            directions,
                            ..
                        } => math_engine_core::Matrix::parametric_value(&particular, &directions, &[])?,
                    }
                }
                _ => {
                    return Err(DslError::Runtime(
                        "solve_linear(A, b) expects Matrix and list".into(),
                    ))
                }
            },
            // ---------- Points, Vectors, & Coordinate Geometry ----------
            "Point" | "Vector" if vals.len()>2 => Value::Coordinates(math_engine_core::Coordinates {
                vector: name=="Vector", parts:vals.iter().map(expect_rational).collect::<Result<_,_>>()?,
            }),
            "dist" | "midpoint" | "dot" | "cross" if matches!(&vals[0], Value::Coordinates(_)) => {
                let c=math_engine_core::Coordinates::from_value(&vals[0])?;
                if c.vector != matches!(name,"dot"|"cross"){return Err(DslError::Runtime(format!("Wrong coordinate type for {name}.")))}
                c.apply(if name=="dist" {"distance"} else {name}, &vals[1..])?
            }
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
            "polygon_area" | "area" => {
                let pts=match vals.as_slice(){
                    [Value::List(points)]=>points.as_slice(),
                    points if name=="area"=>points,
                    _=>return Err(DslError::Runtime("polygon_area() expects list of Points".into())),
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
            "rect_area" => Value::Rational(rect_area(
                &expect_rational(&vals[0])?,
                &expect_rational(&vals[1])?,
            )?),
            "triangle_area" => Value::Rational(triangle_area(
                &expect_rational(&vals[0])?,
                &expect_rational(&vals[1])?,
            )?),
            "trapezoid_area" => Value::Rational(trapezoid_area(
                &expect_rational(&vals[0])?,
                &expect_rational(&vals[1])?,
                &expect_rational(&vals[2])?,
            )?),
            "section_point" => match (&vals[0], &vals[1]) {
                (Value::Point(a), Value::Point(b)) => Value::Point(a.section_point(
                    b,
                    &expect_rational(&vals[2])?,
                    &expect_rational(&vals[3])?,
                )?),
                _ => {
                    return Err(DslError::Runtime(
                        "section_point() expects two Points and two positive weights".into(),
                    ))
                }
            },
            "line_relation" => Value::Text(
                line_relation(&expect_rational(&vals[0])?, &expect_rational(&vals[1])?).into(),
            ),
            "cond_prob" => Value::Rational(cond_prob(
                &expect_rational(&vals[0])?,
                &expect_rational(&vals[1])?,
            )?),
            "is_independent" => Value::Bool(are_independent(
                &expect_rational(&vals[0])?,
                &expect_rational(&vals[1])?,
                &expect_rational(&vals[2])?,
            )?),
            "unit_rate" => Value::Rational(unit_rate(
                &expect_rational(&vals[0])?,
                &expect_rational(&vals[1])?,
            )?),
            "proportion" => Value::Rational(proportion(
                &expect_rational(&vals[0])?,
                &expect_rational(&vals[1])?,
                &expect_rational(&vals[2])?,
            )?),
            "triangle_class" => Value::Text(
                triangle_class(
                    &expect_rational(&vals[0])?,
                    &expect_rational(&vals[1])?,
                    &expect_rational(&vals[2])?,
                )?
                .into(),
            ),
            "polygon_perimeter" => {
                Value::Rational(polygon_perimeter(&expect_rational_list(&vals[0])?)?)
            }
            "prism_volume" => Value::Rational(prism_volume(
                &expect_rational(&vals[0])?,
                &expect_rational(&vals[1])?,
            )?),
            "box_surface_area" => Value::Rational(box_surface_area(
                &expect_rational(&vals[0])?,
                &expect_rational(&vals[1])?,
                &expect_rational(&vals[2])?,
            )?),
            "pyramid_volume" => Value::Rational(pyramid_volume(
                &expect_rational(&vals[0])?,
                &expect_rational(&vals[1])?,
            )?),
            "circle_circumference" => Value::Pi(circle_circumference(&expect_rational(&vals[0])?)?),
            "circle_area" => Value::Pi(circle_area(&expect_rational(&vals[0])?)?),
            "cylinder_volume" => Value::Pi(cylinder_volume(
                &expect_rational(&vals[0])?,
                &expect_rational(&vals[1])?,
            )?),
            "cylinder_surface_area" => Value::Pi(cylinder_surface_area(
                &expect_rational(&vals[0])?,
                &expect_rational(&vals[1])?,
            )?),
            "cone_volume" => Value::Pi(cone_volume(
                &expect_rational(&vals[0])?,
                &expect_rational(&vals[1])?,
            )?),
            "sphere_volume" => Value::Pi(sphere_volume(&expect_rational(&vals[0])?)?),
            "sphere_surface_area" => Value::Pi(sphere_surface_area(&expect_rational(&vals[0])?)?),
            "simple_interest" => {
                let (interest, amount) = simple_interest(
                    &expect_rational(&vals[0])?,
                    &expect_rational(&vals[1])?,
                    &expect_rational(&vals[2])?,
                )?;
                Value::Record(std::collections::BTreeMap::from([
                    ("interest".into(), Value::Rational(interest)),
                    ("amount".into(), Value::Rational(amount)),
                ]))
            }
            "compound_interest" => {
                let principal = expect_rational(&vals[0])?;
                let rate = expect_rational(&vals[1])?;
                let (compounds_per_year, periods) = if vals.len() == 3 {
                    let p = u32::try_from(expect_nonneg_u64(&vals[2])?)
                        .map_err(|_| DslError::Runtime("compound_interest periods too large".into()))?;
                    (1u32, p)
                } else {
                    let n = u32::try_from(expect_nonneg_u64(&vals[2])?)
                        .map_err(|_| DslError::Runtime("compound_interest compounding frequency too large".into()))?;
                    let years = expect_rational(&vals[3])?;
                    if years.is_negative() {
                        return Err(DslError::Runtime("compound_interest years must be non-negative".into()));
                    }
                    let total_p = years * Rational::from_i64(i64::from(n));
                    if !total_p.is_integer() {
                        return Err(DslError::Runtime(
                            "compound_interest requires n * years to be a whole number of compounding periods".into(),
                        ));
                    }
                    let p_u64 = num_traits::ToPrimitive::to_u64(total_p.numer())
                        .ok_or_else(|| DslError::Runtime("compound_interest periods too large".into()))?;
                    let p = u32::try_from(p_u64)
                        .map_err(|_| DslError::Runtime("compound_interest periods too large".into()))?;
                    (n, p)
                };
                let (interest, amount) = compound_interest(&principal, &rate, compounds_per_year, periods)?;
                Value::Record(std::collections::BTreeMap::from([
                    ("interest".into(), Value::Rational(interest)),
                    ("amount".into(), Value::Rational(amount)),
                ]))
            }
            "register_balance" => Value::Rational(register_balance(
                &expect_rational(&vals[0])?,
                &expect_rational_list(&vals[1])?,
            )?),
            "sample" | "simulate" => {
                let items = match &vals[0] {
                    Value::List(vs) => vs,
                    _ => {
                        return Err(DslError::Runtime(format!(
                            "{name}() expects a nonempty list of items to sample from"
                        )))
                    }
                };
                let count = usize::try_from(expect_nonneg_u64(&vals[1])?)
                    .map_err(|_| DslError::Runtime(format!("{name}() draw count too large")))?;
                let seed = expect_nonneg_u64(&vals[2])?;
                let replace = if name == "simulate" {
                    true
                } else {
                    match vals.get(3).map(crate::classroom::text).transpose()? {
                        None | Some("without_replacement") => false,
                        Some("with_replacement") => true,
                        _ => {
                            return Err(DslError::Runtime(
                                "sample() mode must be \"without_replacement\" or \"with_replacement\"".into(),
                            ))
                        }
                    }
                };
                let indices = sample_indices(items.len(), count, seed, replace)?;
                Value::List(indices.into_iter().map(|i| items[i].clone()).collect())
            }
            "angle_pair" => Value::Rational(angle_pair(
                crate::classroom::text(&vals[0])?,
                &expect_rational(&vals[1])?,
            )?),
            "polygon_angle_sum" => {
                let n = u32::try_from(expect_nonneg_u64(&vals[0])?)
                    .map_err(|_| DslError::Runtime("polygon_angle_sum n too large".into()))?;
                let total = polygon_angle_sum(n)?;
                Value::Rational(Rational::new(total.into(), 1.into()).expect("nonzero"))
            }
            "similar_sss" => {
                let t1 = expect_rational_list(&vals[0])?;
                let t2 = expect_rational_list(&vals[1])?;
                if t1.len() != 3 || t2.len() != 3 {
                    return Err(DslError::Runtime(
                        "similar_sss() expects two 3-side lists".into(),
                    ));
                }
                match similar_sss(&t1[0], &t1[1], &t1[2], &t2[0], &t2[1], &t2[2])? {
                    Some(k) => Value::Rational(k),
                    None => Value::Bool(false),
                }
            }
            "hypotenuse" => {
                let c = hypotenuse(&expect_rational(&vals[0])?, &expect_rational(&vals[1])?)?;
                match c.as_rational() {
                    Some(q) => Value::Rational(q),
                    None => Value::Radical(c),
                }
            }
            "point_on_circle" => match (&vals[0], &vals[2]) {
                (Value::Point(center), Value::Point(pt)) => {
                    Value::Bool(point_on_circle(center, &expect_rational(&vals[1])?, pt)?)
                }
                _ => {
                    return Err(DslError::Runtime(
                        "point_on_circle() expects (center Point, radius, query Point)".into(),
                    ))
                }
            },
            "arc_sector" => Value::Rational(arc_sector(
                &expect_rational(&vals[0])?,
                &expect_rational(&vals[1])?,
            )?),
            "count_groups" => {
                let items = match &vals[0] {
                    Value::List(vs) => vs,
                    _ => {
                        return Err(DslError::Runtime(
                            "count_groups() expects a list of nonnegative integer counts".into(),
                        ))
                    }
                };
                let mut gs = Vec::with_capacity(items.len());
                for item in items {
                    gs.push(u128::from(expect_nonneg_u64(item)?));
                }
                let total = count_groups(&gs)?;
                Value::Rational(Rational::new(total.into(), 1.into()).expect("nonzero"))
            }
            "equal_share" => Value::Rational(equal_share(
                &expect_rational(&vals[0])?,
                u128::from(expect_nonneg_u64(&vals[1])?),
            )?),
            "avg_rate" => Value::Rational(avg_rate(
                &expect_rational(&vals[0])?,
                &expect_rational(&vals[1])?,
                &expect_rational(&vals[2])?,
                &expect_rational(&vals[3])?,
            )?),
            "affine_model" => Value::Rational(affine_model(
                &expect_rational(&vals[0])?,
                &expect_rational(&vals[1])?,
                &expect_rational(&vals[2])?,
            )),
            "arith_seq" => {
                let n = u32::try_from(expect_nonneg_u64(&vals[2])?)
                    .map_err(|_| DslError::Runtime("arith_seq n too large".into()))?;
                let (term, sum) =
                    arith_seq(&expect_rational(&vals[0])?, &expect_rational(&vals[1])?, n)?;
                Value::Record(std::collections::BTreeMap::from([
                    ("term".into(), Value::Rational(term)),
                    ("sum".into(), Value::Rational(sum)),
                ]))
            }
            "geom_seq" => {
                let n = u32::try_from(expect_nonneg_u64(&vals[2])?)
                    .map_err(|_| DslError::Runtime("geom_seq n too large".into()))?;
                let (term, sum) =
                    geom_seq(&expect_rational(&vals[0])?, &expect_rational(&vals[1])?, n)?;
                Value::Record(std::collections::BTreeMap::from([
                    ("term".into(), Value::Rational(term)),
                    ("sum".into(), Value::Rational(sum)),
                ]))
            }
            "sample_inference" => {
                let (p_hat, lo, hi, pop_est) = sample_inference(
                    u128::from(expect_nonneg_u64(&vals[0])?),
                    u128::from(expect_nonneg_u64(&vals[1])?),
                    u128::from(expect_nonneg_u64(&vals[2])?),
                    &expect_rational(&vals[3])?,
                )?;
                Value::Record(std::collections::BTreeMap::from([
                    ("p_hat".into(), Value::Rational(p_hat)),
                    ("lo".into(), Value::Rational(lo)),
                    ("hi".into(), Value::Rational(hi)),
                    ("pop_est".into(), Value::Rational(pop_est)),
                ]))
            }
            "relative_freq" => Value::Rational(relative_freq(
                expect_nonneg_u64(&vals[0])?,
                expect_nonneg_u64(&vals[1])?,
            )?),
            "histogram" => {
                let bins = histogram(
                    &expect_rational_list(&vals[0])?,
                    &expect_rational(&vals[1])?,
                    &expect_rational(&vals[2])?,
                    &expect_rational(&vals[3])?,
                )?;
                Value::List(
                    bins.into_iter()
                        .map(|c| {
                            Value::Rational(
                                Rational::new(c.into(), 1.into()).expect("nonzero"),
                            )
                        })
                        .collect(),
                )
            }
            // ---------- Combinatorics, Number Theory & Statistics ----------
            "factorial"|"choose"|"arrange" if matches!(vals[0],Value::Poly(_)|Value::Multi(_))=>crate::polynomial::counting(name,&vals)?,
            "factorial" => Value::Rational(factorial(expect_nonneg_u64(&vals[0])?)?),
            "choose" | "arrange" => crate::polynomial::picked(
                name,
                expect_nonneg_u64(&vals[0])?,
                expect_nonneg_u64(&vals[1])?,
            )?,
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
            "mad" => Value::Rational(mad(&expect_rational_list(&vals[0])?)?),
            "mean" => Value::Rational(mean(&expect_rational_list(&vals[0])?)?),
            "median" => Value::Rational(median(&expect_rational_list(&vals[0])?)?),
            "mode" => Value::List(
                modes(&expect_rational_list(&vals[0])?)?
                    .into_iter()
                    .map(Value::Rational)
                    .collect(),
            ),
            "quartiles" => {
                let inclusive = match vals.get(1).map(crate::classroom::text).transpose()? {
                    None => crate::quartiles_inclusive(),
                    Some("exclusive") => false,
                    Some("inclusive") => true,
                    _ => {
                        return Err(DslError::Runtime(
                            "quartiles() convention must be \"exclusive\" or \"inclusive\"".into(),
                        ))
                    }
                };
                let (q1, q2, q3, iqr) = quartiles_with_mode(&expect_rational_list(&vals[0])?, inclusive)?;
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
            "Inequality" if vals.len() == 3
                && vals.iter().step_by(2).any(|v| {
                    matches!(v, Value::Fraction(_) | Value::Function(_) | Value::Algebraic(_))
                })
                && (math_engine_core::Sparse::from_value(&vals[0]).is_err()
                    || math_engine_core::Sparse::from_value(&vals[2]).is_err()) =>
            {
                let op = crate::classroom::text(&vals[1])?;
                if op == "=" {
                    return Err(DslError::Runtime("Use Equation for equality.".into()));
                }
                let norm_op = match op {
                    "<" | ">" => op,
                    "<=" | "≤" => "<=",
                    ">=" | "≥" => ">=",
                    "!=" | "≠" => "!=",
                    _ => return Err(DslError::Runtime("Expected a comparison sign.".into())),
                };
                for side in [&vals[0], &vals[2]] {
                    if !matches!(side, Value::Function(_) | Value::Poly(_) | Value::Multi(_) | Value::Fraction(_) | Value::Algebraic(_))
                        && !side.is_real_number()
                    {
                        return Err(DslError::Runtime(
                            "Use a real expression on each side of Inequality.".into(),
                        ));
                    }
                }
                math_engine_core::Structured::Inequality {
                    left: vals[0].clone(),
                    op: norm_op.into(),
                    right: vals[2].clone(),
                }
                .value()
            }
            other => crate::classroom::apply(other, vals)?,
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

pub(crate) fn simplify_pi_value(p: PiExpr) -> Value {
    match p.as_rational() {
        Some(q) => Value::Rational(q),
        None => Value::Pi(p),
    }
}

// The principal square root has nonnegative real part. On the negative
// real axis use the positive imaginary branch, including at the origin.
fn principal_root(v:&Value)->Result<Value,DslError>{
    let z=Exact::from_value(v)?;
    let (a,b)=(z.part(false),z.part(true));
    let size=z.mul(&z.conj())?.root(2)?;
    let two=Exact::rational(Rational::from_i64(2));
    let real=size.add(&a)?.div(&two)?.root(2)?;
    let imag=size.add(&a.neg())?.div(&two)?.root(2)?;
    Ok(Exact::complex(&real,&if b.sign()?.is_lt(){imag.neg()}else{imag})?.into_value())
}

/// A refusal of an exact value that has one as a decimal says how to get it.
fn round_for_a_decimal(e: MathError, rounding: bool, example: &str) -> MathError {
    match e {
        MathError::DomainError(why) if !rounding => MathError::DomainError(format!("{why}; for a decimal, round it, as {example}")),
        e => e,
    }
}

/// A number a check writes as text, as F("3/4") or F("1 1/4"). One written with a decimal comma, 2,5 as some
/// languages write it, is refused with the way a check writes it: with a point, whatever the pack's language.
fn number_text(s: &str) -> Result<Rational, DslError> {
    Rational::parse(s).map_err(|e| {
        let t = s.trim();
        match t.strip_prefix('-').unwrap_or(t).split_once(',') {
            Some((whole, part)) if [whole, part].iter().all(|d| !d.is_empty() && d.bytes().all(|b| b.is_ascii_digit())) => {
                MathError::ParseError(format!(
                    "Cannot make a number from {t}. A check writes a decimal with a point, whatever the pack's language: F(\"{}\").",
                    t.replacen(',', ".", 1)
                ))
                .into()
            }
            _ => e.into(),
        }
    })
}

/// `.solvedFor` names a letter the equation has. Another is refused with the letters it does have.
fn has_letter(equation: &Value, name: &str) -> Result<(), DslError> {
    let Some(x) = math_engine_core::symbols::one(name) else { return Ok(()) };
    let letters: std::collections::BTreeSet<char> = match equation {
        Value::Comparison(c) => c.left.variables().into_iter().chain(c.right.variables()).collect(),
        Value::Structured(item) => match item.as_ref() {
            math_engine_core::Structured::Equation { left, right, .. } => {
                let (Ok(mut all), Ok(more)) = (crate::formulas::variables(left), crate::formulas::variables(right)) else {
                    return Ok(());
                };
                all.extend(more);
                all
            }
            _ => return Ok(()),
        },
        _ => return Ok(()),
    };
    let Some(first) = letters.iter().next().filter(|_| !letters.contains(&x)) else { return Ok(()) };
    let first = math_engine_core::symbols::show(*first, false);
    Err(DslError::Runtime(format!(
        "There is no {name} in this equation, so it cannot be solved for {name}. Name a letter it has: .solvedFor(\"{first}\")."
    )))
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

const VALID_SHOW_AS: &str = "integer, fraction, mixed, decimal, money, percent, text, math, set, scientific, repeating";

impl Evaluator {
    fn keep_one(
        &mut self,
        key_val: &Value,
        val: Value,
        fmt_val: Option<&Value>,
        multi: bool,
    ) -> Result<Value, DslError> {
        let Value::Text(key) = key_val else {
            return Err(DslError::Runtime(if multi {
                "keep(name, value, ...): each name must be a quoted string, e.g. keep(\"a\", v1, \"b\", v2)".into()
            } else {
                "keep(name, value[, format]): name must be a quoted string, e.g. keep(\"v\", round(expr, 2), \"decimal\")".into()
            }));
        };
        let show_as = match fmt_val {
            Some(Value::Text(f)) => Some(parse_show_as(f)?),
            Some(_) => {
                return Err(DslError::Runtime(format!(
                    "keep(name, value, format): third argument must be a format string ({VALID_SHOW_AS}); \
                     to keep multiple values, pass name/value pairs: keep(\"a\", v1, \"b\", v2)"
                )))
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
        // A kept value is printed in a step as one number or one expression, the way each language writes it.
        if matches!(val, Value::List(_) | Value::Tuple(_)) {
            return Err(DslError::Runtime(format!(
                "keep({key:?}, ...) takes one value, not a list. Keep each value a step prints under a name of \
                 its own: keep(\"{key}_1\", ...), keep(\"{key}_2\", ...)"
            )));
        }
        if let Some(before) = self.kept.get(key.as_str()) {
            if !values_equal(&before.value, &val).unwrap_or(false) {
                return Err(DslError::Runtime(format!(
                    "keep({key:?}, ...) is given two values, {} and {}. Give each its own name.",
                    before.formatted,
                    val.format_as(show_as).unwrap_or_else(|_| val.to_string())
                )));
            }
        }
        let enrich_fmt_err = |err: MathError| -> DslError {
            match err {
                MathError::NonTerminatingDecimal(frac) => DslError::Math(
                    MathError::NonTerminatingDecimal(format!(
                        "{frac}; round it first for a decimal, e.g. keep({key:?}, round(expr, 2), \"decimal\") \
                         (or use \"repeating\" or \"fraction\")"
                    )),
                ),
                MathError::FormatError(msg)
                    if show_as == Some(ShowAs::Money) && msg.contains("not an exact cent amount") =>
                {
                    DslError::Math(MathError::FormatError(format!(
                        "{msg}; round to 2 places first, e.g. keep({key:?}, round(expr, 2), \"money\")"
                    )))
                }
                other => other.into(),
            }
        };
        let formatted = val.format_as(show_as).map_err(enrich_fmt_err)?;
        let tex = val.format_latex(show_as).map_err(enrich_fmt_err)?;
        let math = match (&val, show_as) {
            (Value::Rational(_), Some(ShowAs::Decimal | ShowAs::Percent | ShowAs::Money | ShowAs::Integer)) => false,
            // A point is math, as a vector is: (3, 3) is set as math wherever it is printed.
            (Value::Point(_), _) => true,
            _ => val.is_math_display(),
        };
        // Words are words inside math too: a time kept, 3:05 p.m., is \text{3:05 p.m.} where a line sets it in math.
        let tex = if !math && !tex.contains('\\') && tex.chars().any(char::is_alphabetic) {
            format!("\\text{{{tex}}}")
        } else {
            tex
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
        Ok(val)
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
        other => Err(DslError::Runtime(format!(
            "unknown format {other:?}; valid formats are: {VALID_SHOW_AS}"
        ))),
    }
}

/// A picture as the sheet prints it, with the problem's given numbers written in, as the pack's reader writes them
/// (src/pack_file.py, _given_in): a setting that is "{given.name}" alone is the given itself, and inside a label the
/// number is written among the words, so "{given.long} cm" is "8 cm". A place with no given, a word given in each
/// language and {kept.name} are left as they are.
pub fn given_in_picture(figure: &JsonValue, given: Option<&JsonValue>) -> JsonValue {
    fn label(v: &JsonValue) -> Option<String> {
        Some(match v {
            JsonValue::String(s) => s.clone(),
            JsonValue::Number(n) => match n.as_i64().filter(|k| k.unsigned_abs() >= 10_000) {
                Some(k) => {
                    let digits = k.unsigned_abs().to_string();
                    let mut out = String::from(if k < 0 { "-" } else { "" });
                    for (i, c) in digits.chars().enumerate() {
                        if i > 0 && (digits.len() - i) % 3 == 0 {
                            out.push(',');
                        }
                        out.push(c);
                    }
                    out
                }
                None => n.to_string(),
            },
            JsonValue::Array(items) => items.iter().map(label).collect::<Option<Vec<_>>>()?.join(", "),
            JsonValue::Bool(b) => b.to_string(),
            _ => return None,
        })
    }
    let named = |name: &str| given.and_then(|g| g.get(name)).filter(|v| !v.is_object());
    match figure {
        JsonValue::Object(map) => JsonValue::Object(map.iter().map(|(k, v)| (k.clone(), given_in_picture(v, given))).collect()),
        JsonValue::Array(items) => JsonValue::Array(items.iter().map(|v| given_in_picture(v, given)).collect()),
        JsonValue::String(s) if s.contains("{given.") => {
            let place = |name: &str| !name.is_empty() && name.starts_with(|c: char| c.is_ascii_lowercase())
                && name.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_');
            if let Some(name) = s.strip_prefix("{given.").and_then(|r| r.strip_suffix('}')).filter(|n| place(n)) {
                if let Some(v) = named(name) {
                    return v.clone();
                }
            }
            let mut out = String::new();
            let mut rest = s.as_str();
            while let Some(at) = rest.find("{given.") {
                out.push_str(&rest[..at]);
                let after = &rest[at + 7..];
                let filled = after.find('}').map(|end| &after[..end]).filter(|n| place(n)).and_then(|n| named(n).and_then(label).map(|t| (n.len(), t)));
                match filled {
                    Some((len, text)) => {
                        out.push_str(&text);
                        rest = &after[len + 1..];
                    }
                    None => {
                        out.push_str("{given.");
                        rest = after;
                    }
                }
            }
            out.push_str(rest);
            JsonValue::String(out)
        }
        other => other.clone(),
    }
}

// Only the built-ins that consume diagram records can see a table here.
// Preserve labels such as "01" verbatim. Numerical entries are read by the receiver.
fn diagram_value(j:&JsonValue,depth:usize)->Result<Value,DslError>{
    if depth>36{return Err(DslError::Runtime("Too many nested diagram entries.".into()))}
    match j{
        JsonValue::Object(map)=>Ok(Value::Record(map.iter().map(|(k,v)|
            Ok((k.clone(),diagram_value(v,depth+1)?))).collect::<Result<_,DslError>>()?)),
        JsonValue::Array(vs)=>Ok(Value::List(vs.iter().map(|v|diagram_value(v,depth+1)).collect::<Result<_,_>>()?)),
        JsonValue::String(s)=>Ok(Value::Text(s.clone())),
        _=>json_to_value(j)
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

fn contains_spelled_pi(text: &str) -> bool {
    let bytes = text.as_bytes();
    let mut at = 0;
    while at < bytes.len() {
        if !bytes[at].is_ascii_alphabetic() {
            at += 1;
            continue;
        }
        let start = at;
        while at < bytes.len() && bytes[at].is_ascii_alphabetic() {
            at += 1;
        }
        let escaped = start > 0 && bytes[start - 1] == b'\\';
        if !escaped && text[start..at].eq_ignore_ascii_case("pi") {
            return true;
        }
    }
    false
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
    crate::helpers::whole_number(v).ok_or_else(|| DslError::Runtime(format!("integer {r} out of i64 range")))
}

pub(crate) fn expect_nonneg_u64(v: &Value) -> Result<u64, DslError> {
    let r = expect_rational(v)?;
    if !r.is_integer() || r.is_negative() {
        return Err(DslError::Runtime(format!("expected a whole number 0 or more, got {r}")));
    }
    u64::try_from(r.numer().clone())
        .map_err(|_| DslError::Runtime(format!("{r} is past the largest whole number this works with, 2^64 - 1")))
}

pub(crate) fn expect_nonneg_usize(v: &Value) -> Result<usize, DslError> {
    let n = expect_i64(v)?;
    usize::try_from(n).map_err(|_| DslError::Runtime(format!("expected non-negative index, got {n}")))
}

#[inline(never)]
pub(crate) fn eval_unary(op: UnaryOp, v: Value) -> Result<Value, DslError> {
    match (op, v) {
        (UnaryOp::Neg, Value::Rational(r)) => Ok(Value::Rational(-r)),
        (UnaryOp::Neg, Value::Quantity { amount, unit }) => Ok(Value::Quantity {
            amount: -amount,
            unit,
        }),
        (UnaryOp::Neg, Value::Radical(r)) => Ok(Value::Radical(r.neg())),
        (UnaryOp::Neg, Value::Complex(c)) => Ok(simplify_complex_value(c.neg())),
        (UnaryOp::Neg, Value::Exact(x)) => Ok(x.neg().into_value()),
        (UnaryOp::Neg, Value::RealRoot(r)) => Ok(Value::RealRoot(Box::new(r.neg()?))),
        (UnaryOp::Neg, Value::Pi(p)) => Ok(simplify_pi_value(p.neg())),
        (UnaryOp::Neg, v) if crate::numeric::is_estimate(&v)=>Ok(crate::numeric::negate(&v)?),
        (UnaryOp::Neg, v @ Value::Function(_))=>crate::analysis::unary("neg",v),
        (UnaryOp::Neg, Value::Algebraic(f))=>Ok(f.neg().into_value()),
        (UnaryOp::Neg, Value::Fraction(f))=>Ok(f.neg().into_value()?),
        (UnaryOp::Neg, Value::Multi(p))=>Ok(Value::Multi(p.neg())),
        (UnaryOp::Neg, Value::Poly(p)) => Ok(Value::Poly(p.neg())),
        (UnaryOp::Neg, Value::Matrix(m)) => Ok(Value::Matrix(m.scale(&-Rational::one()))),
        (UnaryOp::Neg, Value::Coordinates(c)) => Ok(Value::Coordinates(c.scale(&-Rational::one()))),
        (UnaryOp::Neg, Value::Vector(v)) => Ok(Value::Vector(v.scale(&-Rational::one()))),
        (UnaryOp::Not, Value::Bool(b)) => Ok(Value::Bool(!b)),
        (op, other) => Err(DslError::Runtime(format!(
            "cannot apply {op:?} to {}",
            other.type_name()
        ))),
    }
}

#[inline(never)]
pub(crate) fn solve_inequality(lhs: &Value, rhs: &Value, op_val: &Value) -> Result<Value, DslError> {
    if let (Value::Poly(p), Value::Poly(_) | Value::Rational(_)) = (lhs, rhs) {
        let r = match rhs {
            Value::Poly(q) => q.clone(),
            v => Poly::constant(p.var, expect_rational(v)?),
        };
        return Ok(Value::Region(math_engine_core::Region::solve(&p.sub(&r)?, crate::classroom::text(op_val)?)?));
    }
    let op = crate::classroom::text(op_val)?;
    let flipped = match op {
        "<" => ">",
        "<=" | "≤" => ">=",
        ">" => "<",
        ">=" | "≥" => "<=",
        other => other,
    };
    let var = crate::analysis::variable(lhs)?
        .or(crate::analysis::variable(rhs)?)
        .ok_or_else(|| DslError::Runtime("An inequality needs a variable.".into()))?;
    if let Some(region) = crate::exponential::try_solve_ineq(lhs, rhs, op, var)? {
        return Ok(Value::Region(region));
    }
    let as_poly = |v: &Value| -> Option<Poly> {
        match v {
            Value::Rational(q) => Some(Poly::constant(var, q.clone())),
            Value::Poly(p) if p.degree().unwrap_or(0) == 0 => {
                Some(Poly::constant(var, p.leading().cloned().unwrap_or_else(Rational::zero)))
            }
            Value::Poly(p) if p.var == var => Some(p.clone()),
            _ => None,
        }
    };
    let region = match (lhs, rhs) {
        (Value::Function(a), Value::Function(b))
            if a.op == "abs" && b.op == "abs" && a.args.len() == 1 && b.args.len() == 1 =>
        {
            let (Some(u), Some(v)) = (as_poly(&a.args[0]), as_poly(&b.args[0])) else {
                return Err(DslError::Runtime("Use polynomials inside abs() in solve_ineq.".into()));
            };
            math_engine_core::Region::solve(&u.mul(&u)?.sub(&v.mul(&v)?)?, op)?
        }
        (Value::Function(a), other) if a.op == "abs" && a.args.len() == 1 => {
            let (Some(u), Some(b)) = (as_poly(&a.args[0]), as_poly(other)) else {
                return Err(DslError::Runtime("Use polynomials in an absolute-value inequality.".into()));
            };
            math_engine_core::Region::solve_abs(&u, &b, op)?
        }
        (other, Value::Function(a)) if a.op == "abs" && a.args.len() == 1 => {
            let (Some(u), Some(b)) = (as_poly(&a.args[0]), as_poly(other)) else {
                return Err(DslError::Runtime("Use polynomials in an absolute-value inequality.".into()));
            };
            math_engine_core::Region::solve_abs(&u, &b, flipped)?
        }
        (Value::Function(a), other) if a.op == "sqrt" && a.args.len() == 1 => {
            let (Some(u), Some(b)) = (as_poly(&a.args[0]), as_poly(other)) else {
                return Err(DslError::Runtime("Use polynomials in a square-root inequality.".into()));
            };
            math_engine_core::Region::solve_sqrt(&u, &b, op)?
        }
        (other, Value::Function(a)) if a.op == "sqrt" && a.args.len() == 1 => {
            let (Some(u), Some(b)) = (as_poly(&a.args[0]), as_poly(other)) else {
                return Err(DslError::Runtime("Use polynomials in a square-root inequality.".into()));
            };
            math_engine_core::Region::solve_sqrt(&u, &b, flipped)?
        }
        (lhs, rhs) => {
            let diff = crate::analysis::combine(BinOp::Sub, lhs.clone(), rhs.clone())?;
            let q = math_engine_core::Quotient::from_value(&diff, var)?;
            let mut r = math_engine_core::Region::solve_rational(&q.top, &q.bottom, op)?;
            for ex in &q.excluded {
                r = r.combine(&math_engine_core::Region::solve(ex, "!=")?, false)?;
            }
            r
        }
    };
    Ok(Value::Region(region))
}

pub(crate) fn eval_binary(op: BinOp, left: Value, right: Value) -> Result<Value, DslError> {
    use BinOp::*;
    if op==Div && matches!(&left,Value::Model{name,..} if name=="factorial"){
        return crate::polynomial::factorial_ratio(&left,&right)
    }
    for side in [&left,&right]{
        if let Value::Model{name,args}=side{
            if name=="factorial" && args.len()==1{return Err(crate::polynomial::factorial_held(&args[0]))}
        }
    }
    if crate::numeric::is_estimate(&left) || crate::numeric::is_estimate(&right){
        return Ok(crate::numeric::binary(op,&left,&right)?)
    }
    if op==Pow && crate::analysis::expression(&left) &&
        matches!(&right,Value::Rational(q) if !q.is_integer()){
        let Value::Rational(q)=&right else{unreachable!()};
        if q.denom()>&60.into() || q.abs().numer()>&32.into(){
            return Err(DslError::Runtime("A symbolic fractional power needs a small numerator and denominator.".into()))
        }
        return crate::analysis::node("^",vec![left,right])
    }
    // A number that is no fraction, raised to a power with a letter in it: e to the x is exp(x), and π or a root to the
    // x is that power as it stands. Only a whole power of such a number is a polynomial's business, and the polynomial
    // path below refused these, where JavaScript writes E.pow(x) and pow(PI, x).
    if op==Pow && left.is_real_number() && !matches!(left,Value::Rational(_)) && crate::analysis::expression(&right){
        // A power read from the problem's words, P(given.n), may be a plain number.
        let power=crate::analysis::scalar(right);
        if matches!(power,Value::Rational(_)){return eval_binary(op,left,power)}
        if left==Value::Exact(Exact::e()){return crate::analysis::unary("exp",power)}
        return crate::analysis::node("^",vec![left,power])
    }
    if crate::coefficients::mixed(&left,&right){return crate::coefficients::binary(op,&left,&right)}
    if crate::fractions::mixed(op,&left,&right){return crate::fractions::binary(op,&left,&right)}
    if matches!(left,Value::Function(_)) || matches!(right,Value::Function(_)) || (matches!(op,Pow) && matches!(right,Value::Poly(_))){
        return crate::analysis::combine(op,left,right)
    }
    if matches!(left,Value::Multi(_)) || matches!(right,Value::Multi(_)) ||
        matches!((&left,&right),(Value::Poly(a),Value::Poly(b)) if a.var!=b.var) {
        use math_engine_core::Sparse;
        let a=Sparse::from_value(&left)?;
        let b=Sparse::from_value(&right)?;
        let p=match op{
            Add=>a.add(&b)?,
            Sub=>a.add(&b.neg())?,
            Mul=>a.mul(&b)?,
            Div if b.degree()==0=>a.scale(&Rational::one().checked_div(&b.coefficient(""))?)?,
            Pow=>a.pow(u32::try_from(expect_nonneg_u64(&right)?).map_err(|_|DslError::Runtime("Exponent too large.".into()))?)?,
            Eq|Ne=>return Ok(Value::Bool(a.checked_equal(&b)==matches!(op,Eq))),
            _=>return Err(DslError::Runtime("Unsupported operation on a multivariable polynomial.".into())),
        };
        return Ok(p.into_value('x'))
    }
    if let (Value::Rational(a), Value::Rational(b)) = (&left, &right) {
        let rel = match op {
            Eq => Some((RelOp::Eq, CmpOp::Eq)),
            Ne => Some((RelOp::Ne, CmpOp::Ne)),
            Lt => Some((RelOp::Lt, CmpOp::Lt)),
            Le => Some((RelOp::Le, CmpOp::Le)),
            Gt => Some((RelOp::Gt, CmpOp::Gt)),
            Ge => Some((RelOp::Ge, CmpOp::Ge)),
            _ => None,
        };
        if let Some((rel_op, cmp_op)) = rel {
            if let (Some(lhs), Some(rhs)) = (subst_literal(a), subst_literal(b)) {
                return Ok(Value::Bool(Rational::check_relation_subst(lhs, rel_op, rhs, &[])?));
            }
            return Ok(Value::Bool(a.checked_order(b, cmp_op)));
        }
    }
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
            (
                Value::Written(a @ math_engine_core::Writing::Fraction { .. }),
                Value::Written(b @ math_engine_core::Writing::Fraction { .. }),
            ) => Ok(Value::Written(a.add_like(&b)?)),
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
            (Value::RealRoot(r), Value::Rational(q)) | (Value::Rational(q), Value::RealRoot(r)) => {
                Ok(Value::RealRoot(Box::new(r.shift(&q)?)))
            }
            (Value::Poly(a), Value::Poly(b)) => Ok(Value::Poly(a.add(&b)?)),
            (Value::Poly(a), Value::Rational(b)) => {
                Ok(Value::Poly(a.add(&Poly::constant(a.var, b))?))
            }
            (Value::Rational(a), Value::Poly(b)) => {
                Ok(Value::Poly(Poly::constant(b.var, a).add(&b)?))
            }
            (Value::Matrix(a), Value::Matrix(b)) => Ok(Value::Matrix(a.add(&b)?)),
            (Value::Coordinates(a), Value::Coordinates(b)) if a.vector == b.vector =>
                Ok(a.apply("add",&[Value::Coordinates(b)])?),
            (Value::Vector(a), Value::Vector(b)) => Ok(Value::Vector(a.add(&b))),
            (a, b) if a.is_number() && b.is_number() => {
                Ok(Exact::from_value(&a)?.add(&Exact::from_value(&b)?)?.into_value())
            }
            (a, b) => Err(DslError::Runtime(format!(
                "cannot add {} and {}",
                a.type_name(),
                b.type_name()
            ))),
        },
        // Two numbers are taken apart under the proved difference check itself.
        Sub => match (left, right) {
            (Value::Rational(a), Value::Rational(b)) => Ok(Value::Rational(a - b)),
            // A difference of complex numbers, or of vectors, runs on its own proved check.
            (Value::Complex(a), Value::Complex(b)) => {
                let c = a.sub(&b);
                Ok(if c.is_real() { Value::Rational(c.re) } else { Value::Complex(c) })
            }
            (Value::Vector(a), Value::Vector(b)) => Ok(Value::Vector(a.sub(&b))),
            (left, right) => eval_binary(Add, left, eval_unary(UnaryOp::Neg, right)?),
        },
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
            (Value::Radical(a), Value::Radical(b)) => match a.mul(&b) {
                Ok(x) => Ok(simplify_radical_value(x)),
                Err(MathError::Overflow(_)) => {
                    let x = Exact::from_value(&Value::Radical(a))?;
                    let y = Exact::from_value(&Value::Radical(b))?;
                    Ok(x.mul(&y)?.into_value())
                }
                Err(other) => Err(other.into()),
            },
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
            (Value::RealRoot(r), Value::Rational(q)) | (Value::Rational(q), Value::RealRoot(r)) => {
                if q.is_zero() {
                    Ok(Value::Rational(Rational::zero()))
                } else {
                    Ok(Value::RealRoot(Box::new(r.scale(&q)?)))
                }
            }
            (Value::Poly(a), Value::Poly(b)) => Ok(Value::Poly(a.mul(&b)?)),
            (Value::Poly(a), Value::Rational(b)) | (Value::Rational(b), Value::Poly(a)) => {
                Ok(Value::Poly(a.scale(&b)))
            }
            (Value::Matrix(a), Value::Matrix(b)) => Ok(Value::Matrix(a.mul(&b)?)),
            (Value::Matrix(a), Value::Rational(b)) | (Value::Rational(b), Value::Matrix(a)) => {
                Ok(Value::Matrix(a.scale(&b)))
            }
            (Value::Coordinates(c), Value::Rational(b)) | (Value::Rational(b), Value::Coordinates(c)) =>
                Ok(Value::Coordinates(c.scale(&b))),
            (Value::Vector(a), Value::Rational(b)) | (Value::Rational(b), Value::Vector(a)) => {
                Ok(Value::Vector(a.scale(&b)))
            }
            (a, b) if a.is_number() && b.is_number() => {
                Ok(Exact::from_value(&a)?.mul(&Exact::from_value(&b)?)?.into_value())
            }
            (a, b) => Err(DslError::Runtime(format!(
                "cannot multiply {} and {}",
                a.type_name(),
                b.type_name()
            ))),
        },
        Div => match (left, right) {
            (Value::Rational(a), Value::Rational(b)) => Ok(Value::Rational(a.checked_div(&b)?)),
            (Value::RealRoot(r), Value::Rational(q)) => {
                Ok(Value::RealRoot(Box::new(r.scale(&Rational::one().checked_div(&q)?)?)))
            }
            (Value::Poly(a), Value::Rational(b)) => Ok(Value::Poly(a.scale(&Rational::one().checked_div(&b)?))),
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
            (v @ (Value::Vector(_) | Value::Coordinates(_)), Value::Rational(b)) =>
                Ok(math_engine_core::Coordinates::from_value(&v)?.scale(&Rational::one().checked_div(&b)?).into_value()),
            (Value::Radical(a), Value::Radical(b)) if b.terms.len() <= 2 => Ok(simplify_radical_value(a.div(&b)?)),
            (Value::Radical(a), Value::Rational(b)) => {
                Ok(simplify_radical_value(a.div(&RadicalSum::from_rational(b))?))
            }
            (Value::Rational(a), Value::Radical(b)) if b.terms.len() <= 2 => {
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
            (Value::Pi(a), Value::Pi(b)) if a.rational.is_zero() && b.rational.is_zero() => {
                Ok(simplify_pi_value(a.div_pi_expr(&b)?))
            }
            (Value::Rational(q),Value::Poly(p)) => crate::analysis::combine(Div,Value::Rational(q),Value::Poly(p)),
            (Value::Poly(a), Value::Poly(b)) => {
                let (q, rem) = a.div_rem(&b)?;
                if !rem.is_zero() {
                    // `/` between two polynomials divides out whole; the fraction is .div, as the guide says.
                    return Err(DslError::Math(MathError::DomainError(format!(
                        "polynomial division has nonzero remainder {rem}. / between two polynomials divides out \
                         whole; for the fraction write .div, as P(\"x\").div(P(\"x\") - 2) is x/(x - 2), and \
                         .dividedBy gives the quotient and the remainder"
                    ))));
                }
                if b.degree().unwrap_or(0) > 0 {
                    let quot = math_engine_core::Quotient {
                        top: q,
                        bottom: Poly::constant(a.var, Rational::one()),
                        excluded: vec![b],
                    };
                    return Ok(math_engine_core::Fraction::from_quotient(&quot)?.into_value()?);
                }
                Ok(Value::Poly(q))
            }
            (a, b) if a.is_number() && b.is_number() => {
                Ok(Exact::from_value(&a)?.div(&Exact::from_value(&b)?)?.into_value())
            }
            (a, b) => Err(DslError::Runtime(format!(
                "cannot divide {} by {}",
                a.type_name(),
                b.type_name()
            ))),
        },
        Pow => {
            if let (Value::Exact(base), Value::Exact(power)) = (&left, &right) {
                if *base == Exact::e() {
                    return Ok(power.exp()?.into_value());
                }
            }
            let exp_r = expect_rational(&right)?;
            if !exp_r.is_integer() {
                return fractional_power(left, &exp_r);
            }
            let exp = i32::try_from(expect_i64(&right)?)
                .map_err(|_| DslError::Runtime("exponent out of range".into()))?;
            // Match the page's arithmetic rule here. Combinatorics still
            // uses the empty product when computing a binomial probability.
            if exp == 0 && left.is_number() {
                if values_equal(&left, &Value::Rational(Rational::zero()))? {
                    return Err(MathError::DomainError(ZERO_TO_ZERO.into()).into());
                }
                // A number to the power zero is the empty product, which the proved power check confirms.
                if let Value::Rational(a) = &left {
                    return Ok(Value::Rational(a.pow_i32(0)?));
                }
                // A complex number other than 0 has a modulus squared other than 0, whose power zero is checked.
                if let Value::Complex(z) = &left {
                    return Ok(Value::Rational(z.norm_sq().pow_i32(0)?));
                }
                return Ok(Value::Rational(Rational::one()));
            }
            // Prove a short period before reducing a large exponent. This
            // keeps i^2026 exact without relaxing bounds on growing powers.
            if exp.unsigned_abs()>256 && matches!(left,Value::Complex(_)|Value::Exact(_)) && !left.is_real_number() && left.size_bits()<1024 {
                let base=Exact::from_value(&left)?;
                let one=Exact::rational(Rational::one());
                if base.mul(&base.conj())?.add(&one.neg())?.is_zero(){
                    for period in [4,6,8,10,12,16,24,36,48,60] {
                        if base.pow(period)?.add(&one.neg())?.is_zero(){
                            return Ok(base.pow(exp.rem_euclid(period))?.into_value())
                        }
                    }
                }
            }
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
                && left.size_bits().max(2).saturating_mul(u64::from(exp.unsigned_abs())) > math_engine_core::MAX_BITS
            {
                return Err(DslError::Runtime(format!(
                    "this power would grow past {} digits, which no school problem needs",
                    math_engine_core::MAX_DIGITS
                )));
            }
            match left {
                // 0, 1 and -1 stay that size whatever the power, so a power past the 32 the proved check reaches is
                // read off the sign. Up to 32 they pass the proved check like any other base.
                Value::Rational(a) if unit_size && exp.unsigned_abs() > 32 => {
                    if a.is_zero() && exp < 0 {
                        return Err(DslError::Math(math_engine_core::MathError::DivisionByZero));
                    }
                    let odd = exp % 2 != 0;
                    Ok(Value::Rational(if a.is_negative() && !odd { -a } else { a }))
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
                v @ (Value::Pi(_) | Value::Exact(_)) => Ok(Exact::from_value(&v)?.pow(exp)?.into_value()),
                Value::Complex(c) => Ok(simplify_complex_value(c.pow_i32(exp)?)),
                Value::Radical(rad) if exp < 0 && rad.terms.len() > 2 => {
                    Ok(Exact::from_value(&Value::Radical(rad))?.pow(exp)?.into_value())
                }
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
                        let exponent=exp.checked_abs().ok_or_else(||DslError::Runtime("Exponent too large.".into()))?;
                        let denominator=eval_binary(Pow,Value::Poly(p),crate::classroom::number(exponent.into()))?;
                        return crate::analysis::combine(Div,crate::classroom::number(1),denominator);
                    }
                    if exp==0 && p.is_zero(){return Err(MathError::DomainError(ZERO_TO_ZERO.into()).into())}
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

fn nth_root(v: &Value, n: u64) -> Result<Value, DslError> {
    if !(1..=64).contains(&n) {
        return Err(DslError::Runtime("root takes n from 1 to 64".into()));
    }
    // A square root of a number below zero is complex, which the root of a real number does not turn into by itself.
    let below_zero = |x: &Value| x.is_real_number() && approx::compare(x, &Value::Rational(Rational::zero())).is_ok_and(|o| o.is_lt());
    let real = match v {
        Value::Complex(c) if n == 2 && c.is_real() => Some(Value::Rational(c.re.clone())),
        _ => None,
    };
    if let Some(x) = real.as_ref().or(Some(v)).filter(|x| n == 2 && below_zero(x)) {
        let said = match x {
            Value::Rational(q) => format!("Complex.root({q}) is the complex one."),
            _ => "Complex.root(z) is the complex one, as Complex.root(-4) is 2i.".into(),
        };
        return Err(MathError::DomainError(format!("The square root of {x} is not a real number. {said}")).into());
    }
    Ok(match v {
        Value::Rational(q) => Exact::nth_root(q, n)?,
        _ => Exact::from_value(v)?.root(n as u32)?.into_value(),
    })
}

// Root first, so the intermediate integer can never be a huge power of the radicand.
fn fractional_power(base: Value, exp: &Rational) -> Result<Value, DslError> {
    let q = u64::try_from(exp.denom().clone())
        .ok()
        .filter(|q| *q <= 64)
        .ok_or_else(|| DslError::Runtime("a fractional exponent's bottom must be 64 or less".into()))?;
    let p = i64::try_from(exp.numer().clone())
        .ok()
        .filter(|p| p.unsigned_abs() <= 10_000)
        .ok_or_else(|| DslError::Runtime("exponent out of range".into()))?;
    if base.is_number() && !base.is_real_number() {
        let root = if q == 2 { " Its square root is Complex.root(z): Complex.root(Complex(3, 4)) is 2 + i." } else { "" };
        return Err(DslError::Runtime(format!(
            "A complex number takes a whole power, as I ^ 23 is -i, and {exp} is not whole.{root}"
        )));
    }
    if let Value::Rational(b) = &base {
        let whole = p.div_euclid(q as i64);
        let rest = p.rem_euclid(q as i64);
        let small = eval_binary(BinOp::Pow, nth_root(&base, q)?, Value::Rational(Rational::from_i64(rest)))?;
        return eval_binary(BinOp::Mul, Value::Rational(b.pow_i32(whole as i32)?), small);
    }
    eval_binary(BinOp::Pow, nth_root(&base, q)?, Value::Rational(Rational::from_i64(p)))
}

/// The order of two values: numbers of any exact kind, or quantities in units of one kind.
pub(crate) fn order_of(a: &Value, b: &Value) -> Result<std::cmp::Ordering, DslError> {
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

/// Where among the values the extreme one is: the first of the greatest, or the first of the least, each compared
/// with the best so far by `order`. None for no values. min and max, greatest and least, and positionOfLargest and
/// positionOfSmallest all find it so.
pub(crate) fn extreme_at<T, E>(
    items: &[T],
    greatest: bool,
    mut order: impl FnMut(&T, &T) -> Result<std::cmp::Ordering, E>,
) -> Result<Option<usize>, E> {
    let mut best: Option<usize> = None;
    for (i, item) in items.iter().enumerate() {
        let better = match best {
            None => true,
            Some(at) => {
                let order = order(item, &items[at])?;
                if greatest { order.is_gt() } else { order.is_lt() }
            }
        };
        if better {
            best = Some(i);
        }
    }
    Ok(best)
}

/// The values from least to greatest by `order_of`, numbers of every kind together: 3.14, π, 22/7, √10. Two that are
/// equal keep their order.
pub(crate) fn sorted(mut items: Vec<Value>) -> Result<Vec<Value>, DslError> {
    let mut failed = None;
    items.sort_by(|a, b| {
        order_of(a, b).unwrap_or_else(|error| {
            failed.get_or_insert(error);
            std::cmp::Ordering::Equal
        })
    });
    match failed {
        Some(error) => Err(error),
        None => Ok(items),
    }
}

/// Whether each pair is equal, every pair compared by the proved equivalence check, so the whole is checked.
fn same_all<'a>(pairs: impl IntoIterator<Item = (&'a Rational, &'a Rational)>) -> bool {
    pairs.into_iter().fold(true, |same, (x, y)| x.checked_equiv(y) & same)
}

/// Whether two values are the same value: 1 is Complex(1, 0), 12 in is 1 ft, set(1, 2) is set(2, 1), and √8 is
/// 2√2. Values that cannot be the same kind of thing are refused, not called different.
pub fn values_equal(a: &Value, b: &Value) -> Result<bool, DslError> {
    use Value::*;
    Ok(match (a, b) {
        (Function(_),_)|(_,Function(_))=>crate::formulas::equal(a,b)?,
        (Algebraic(_),_)|(_,Algebraic(_))=>{
            let (x,y)=(math_engine_core::Algebraic::from_value(a)?,math_engine_core::Algebraic::from_value(b)?);
            x.same_value(&y)? && x.same_domain(&y)
        }
        (Fraction(_),_)|(_,Fraction(_))=>math_engine_core::Fraction::from_value(a)?.equivalent(&math_engine_core::Fraction::from_value(b)?),
        _ if a.is_real_number() && b.is_real_number() => approx::compare(a, b)? == std::cmp::Ordering::Equal,
        _ if a.is_number() && b.is_number() => {
            let left = math_engine_core::Exact::from_value(a)?;
            let right = math_engine_core::Exact::from_value(b)?;
            let mut same = true;
            for imag in [false, true] {
                let x = left.part(imag).into_value();
                let y = right.part(imag).into_value();
                if !approx::compare(&x, &y)?.is_eq() {
                    same = false;
                    break;
                }
            }
            same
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
        (Poly(x), Poly(y)) => math_engine_core::Poly::check_poly_equal(x, y),
        (Poly(p), Rational(q)) | (Rational(q), Poly(p)) =>
            math_engine_core::Poly::check_poly_equal(p, &math_engine_core::Poly::constant(p.var, q.clone())),
        (Poly(_) | Multi(_), Poly(_) | Multi(_)) | (Multi(_), Rational(_)) | (Rational(_), Multi(_)) =>
            math_engine_core::Sparse::from_value(a)?.checked_equal(&math_engine_core::Sparse::from_value(b)?),
        // Each entry, end and coordinate is compared by the proved equivalence check.
        (Matrix(x), Matrix(y)) => {
            x.rows == y.rows
                && x.cols == y.cols
                && same_all(x.data.iter().flatten().zip(y.data.iter().flatten()))
        }
        (Interval(x), Interval(y)) => {
            let end = |p: &Option<math_engine_core::Rational>, q: &Option<math_engine_core::Rational>| match (p, q) {
                (Some(p), Some(q)) => p.checked_equiv(q),
                (None, None) => true,
                _ => false,
            };
            x.low_closed == y.low_closed && x.high_closed == y.high_closed && end(&x.low, &y.low) & end(&x.high, &y.high)
        }
        (Point(x), Point(y)) => same_all([(&x.x, &y.x), (&x.y, &y.y)]),
        (Vector(x), Vector(y)) => same_all([(&x.dx, &y.dx), (&x.dy, &y.dy)]),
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
    use math_engine_core::{Rational, Unit, Value};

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

    #[test]
    fn solves_abs_rational_and_sqrt_inequalities() {
        let abs_lt = eval(r#"solve_ineq(abs(P("x-3")), P("2x"), "<")"#);
        assert!(abs_lt.matches_answer("x > 1", None, None).unwrap());
        assert!(!abs_lt.matches_answer("x >= 1", None, None).unwrap());

        let abs_le = eval(r#"solve_ineq(abs(P("x-3")), P("2x"), "<=")"#);
        assert!(abs_le.matches_answer("x >= 1", None, None).unwrap());

        let abs_gt = eval(r#"solve_ineq(abs(P("x-3")), P("2x"), ">")"#);
        assert!(abs_gt.matches_answer("x < 1", None, None).unwrap());

        let abs_ge = eval(r#"solve_ineq(abs(P("x-3")), P("2x"), ">=")"#);
        assert!(abs_ge.matches_answer("x <= 1", None, None).unwrap());

        let rat = eval(r#"solve_ineq(P("x-1").div(P("x+2")), 0, ">=")"#);
        assert!(rat.matches_answer("x < -2 or x >= 1", None, None).unwrap());
        assert!(!rat.matches_answer("x <= -2 or x >= 1", None, None).unwrap());

        let sq = eval(r#"solve_ineq(sqrt(P("x+2")), 3, "<")"#);
        assert!(sq.matches_answer("-2 <= x < 7", None, None).unwrap());
        assert!(!sq.matches_answer("x < 7", None, None).unwrap());

        let rev = eval(r#"solve_ineq(3, sqrt(P("x+2")), ">")"#);
        assert!(rev.matches_answer("-2 <= x < 7", None, None).unwrap());
    }

    #[test]
    fn formats_abs_inequality_as_answer_value() {
        let given = serde_json::json!({ "t": "0.5", "c": 50 });
        let val = run(r#"Inequality(abs(P("L") - given.c), "<=", given.t)"#, None, Some(&given))
            .unwrap()
            .value;
        assert_eq!(val.to_string(), r"|L - 50| <= 0.5");
        assert_eq!(val.format_latex(None).as_deref(), Ok(r"|L - 50| \le 0.5"));
        assert!(val
            .matches_answer(r"|50 - L| \le \frac{1}{2}", Some(math_engine_core::ShowAs::Math), None)
            .unwrap());
        assert!(!val
            .matches_answer("L <= 50.5", Some(math_engine_core::ShowAs::Math), None)
            .unwrap());
        assert!(val
            .matches_answer(r"|L - 50| \le 0.5", Some(math_engine_core::ShowAs::Math), None)
            .unwrap());
        assert!(val
            .matches_answer("|L - 50| ≤ 0.5", Some(math_engine_core::ShowAs::Math), None)
            .unwrap());
        assert!(val
            .matches_answer("|L - 50| <= 0.5", Some(math_engine_core::ShowAs::Math), None)
            .unwrap());
    }
}
