//! Order-1 product-neutral linear step-chain certificate and independent checker.
//!
//! Binds every witness to:
//! - a frozen task (`task_id`, `statement`, `givens`, `assumptions`, `requested_form`),
//! - sequential `step_id` / `prev_step_id` linkage (rejecting swapped, skipped, or duplicate IDs),
//! - exact displayed operation and rendered post-step line (rejecting altered rendered signs),
//! - Lean-proved transition replay (`school::replay::Line::checks`) and independent complete
//!   answer derivation (`school::Sign::eliminate`) via `crate::linear::derive_with_reader`.
//!
//! Only `check_step_chain` constructs `StepChainCertified`, and deserialization of
//! `StepChainCertificate` always replays the checker.
use std::collections::{BTreeMap, BTreeSet};

use serde::{Deserialize, Serialize};

use crate::certificate::{
    de_bounded_line, de_bounded_opt_string, de_bounded_string, de_bounded_string_map,
    de_bounded_string_vec, de_bounded_vec, Certifiable, CertificateError, Certified,
    CERT_SCHEMA_VERSION,
};
use crate::linear::{
    affine_row, derive_with_reader, normalize_minus, parse_strict_rational, statement_parts, Line,
    LinearReader, Outcome, Rule, Step,
};
use crate::{MathError, Poly, Rational, Value};

pub const STEP_CHAIN_FAMILY: &str = "step_chains.linear.v1";
pub const STEP_CHAIN_CHECKER: &str = "check_step_chain";

const MAX_STEPS: usize = 16;
const MAX_GIVENS: usize = 16;
const MAX_ASSUMPTIONS: usize = 16;
const MAX_ID_BYTES: usize = 64;
const MAX_TASK_ID_BYTES: usize = 128;
const MAX_STATEMENT_BYTES: usize = 512;
const MAX_ASSUMPTION_BYTES: usize = 128;

const MAX_DISPLAY_BYTES: usize = 512;
const MAX_OPERAND_BYTES: usize = 128;
const MAX_KEY_BYTES: usize = 64;
const MAX_ANSWER_BYTES: usize = 256;

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct FrozenTask {
    #[serde(deserialize_with = "de_bounded_string::<MAX_TASK_ID_BYTES, _>")]
    pub task_id: String,
    #[serde(deserialize_with = "de_bounded_string::<MAX_STATEMENT_BYTES, _>")]
    pub statement: String,
    #[serde(
        default,
        deserialize_with = "de_bounded_string_map::<MAX_GIVENS, MAX_KEY_BYTES, MAX_OPERAND_BYTES, _>"
    )]
    pub givens: BTreeMap<String, String>,
    #[serde(
        default,
        deserialize_with = "de_bounded_string_vec::<MAX_ASSUMPTIONS, MAX_ASSUMPTION_BYTES, _>"
    )]
    pub assumptions: Vec<String>,
    #[serde(default, deserialize_with = "de_bounded_opt_string::<64, _>")]
    pub requested_form: Option<String>,
    #[serde(default)]
    pub require_substitution_check: bool,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct StepWitness {
    #[serde(deserialize_with = "de_bounded_string::<MAX_ID_BYTES, _>")]
    pub step_id: String,
    #[serde(default, deserialize_with = "de_bounded_opt_string::<MAX_ID_BYTES, _>")]
    pub prev_step_id: Option<String>,
    pub rule: Rule,
    #[serde(default, deserialize_with = "de_bounded_opt_string::<MAX_OPERAND_BYTES, _>")]
    pub operand: Option<String>,
    #[serde(deserialize_with = "de_bounded_string::<MAX_DISPLAY_BYTES, _>")]
    pub displayed_op: String,
    #[serde(deserialize_with = "de_bounded_line::<MAX_DISPLAY_BYTES, _>")]
    pub after: Line,
    #[serde(deserialize_with = "de_bounded_string::<MAX_DISPLAY_BYTES, _>")]
    pub displayed_after: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SubstitutionCheckWitness {
    #[serde(with = "crate::symbols::serde_name")]
    pub variable: char,
    #[serde(deserialize_with = "de_bounded_string::<MAX_OPERAND_BYTES, _>")]
    pub value: String,
    #[serde(deserialize_with = "de_bounded_string::<MAX_OPERAND_BYTES, _>")]
    pub lhs_value: String,
    #[serde(deserialize_with = "de_bounded_string::<MAX_OPERAND_BYTES, _>")]
    pub rhs_value: String,
    #[serde(deserialize_with = "de_bounded_string::<MAX_DISPLAY_BYTES, _>")]
    pub displayed_check: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct StepChainWitness {
    pub task: FrozenTask,
    #[serde(with = "crate::symbols::serde_name")]
    pub variable: char,
    #[serde(deserialize_with = "de_bounded_vec::<StepWitness, MAX_STEPS, _>")]
    pub steps: Vec<StepWitness>,
    #[serde(deserialize_with = "de_bounded_string::<MAX_ANSWER_BYTES, _>")]
    pub claimed_answer: String,
    #[serde(default)]
    pub substitution_check: Option<SubstitutionCheckWitness>,
}

/// Immutable certified linear step chain. All fields are private and can only be
/// constructed by `check_step_chain` inside `Certified::check`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct StepChainCertified {
    task: FrozenTask,
    resolved_statement: String,
    variable: char,
    reader: LinearReader,
    steps: Vec<StepWitness>,
    answer: Value,
    formatted_answer: String,
    answer_box: String,
    outcome: Outcome,
    shade: Option<Line>,
    substitution_check: Option<SubstitutionCheckWitness>,
    sign_reversals: usize,
}

impl StepChainCertified {
    pub fn task(&self) -> &FrozenTask {
        &self.task
    }

    pub fn resolved_statement(&self) -> &str {
        &self.resolved_statement
    }

    pub fn variable(&self) -> char {
        self.variable
    }

    pub fn reader(&self) -> LinearReader {
        self.reader
    }

    pub fn steps(&self) -> &[StepWitness] {
        &self.steps
    }

    pub fn answer(&self) -> &Value {
        &self.answer
    }

    pub fn formatted_answer(&self) -> &str {
        &self.formatted_answer
    }

    pub fn answer_box(&self) -> &str {
        &self.answer_box
    }

    pub fn outcome(&self) -> Outcome {
        self.outcome
    }

    pub fn shade(&self) -> Option<&Line> {
        self.shade.as_ref()
    }

    pub fn substitution_check(&self) -> Option<&SubstitutionCheckWitness> {
        self.substitution_check.as_ref()
    }

    pub fn sign_reversals(&self) -> usize {
        self.sign_reversals
    }

    /// Reject any substituted task, altered given, altered assumption, changed requested form,
    /// or dropped substitution-check requirement.
    pub fn check_task_binding(&self, expected: &FrozenTask) -> Result<(), CertificateError> {
        if self.task.task_id != expected.task_id
            || self.task.statement != expected.statement
            || self.task.givens != expected.givens
            || self.task.assumptions != expected.assumptions
            || self.task.requested_form != expected.requested_form
            || self.task.require_substitution_check != expected.require_substitution_check
        {
            return Err(fail("certificate task binding does not match frozen task"));
        }
        Ok(())
    }
}

pub type StepChainCertificate = Certified<StepChainWitness>;

impl Certifiable for StepChainWitness {
    const FAMILY: &'static str = STEP_CHAIN_FAMILY;
    const VERSION: u32 = CERT_SCHEMA_VERSION;
    const CHECKER: &'static str = STEP_CHAIN_CHECKER;
    type Value = StepChainCertified;

    fn verify(&self) -> Result<Self::Value, CertificateError> {
        check_step_chain(self)
    }
}

fn fail(msg: impl Into<String>) -> CertificateError {
    CertificateError::CheckFailed(msg.into())
}

fn normalize_sign(raw: &str) -> Result<String, CertificateError> {
    let s = raw.trim();
    match s {
        "=" => Ok("=".into()),
        "<" => Ok("<".into()),
        "<=" | "≤" => Ok("<=".into()),
        ">" => Ok(">".into()),
        ">=" | "≥" => Ok(">=".into()),
        _ => Err(fail(format!("invalid comparison sign {raw:?} in step chain"))),
    }
}

fn normalize_rendered_display(raw: &str) -> String {
    normalize_minus(raw)
        .replace('≤', "<=")
        .replace('≥', ">=")
        .trim()
        .to_string()
}

fn canonical_rendered_line(after: &Line, after_sign: &str) -> String {
    let lhs = normalize_minus(&after[0]).trim().to_string();
    let rhs = normalize_minus(&after[2]).trim().to_string();
    format!("{lhs} {after_sign} {rhs}")
}

/// Only full real-number domain declarations are accepted by `step_chains.linear.v1`.
/// Any narrower assumption (e.g. `x < 0`, `x > 0`, `x is an integer`) changes the
/// solution set and must be refused until a restricted-domain checker exists.
fn check_domain_assumptions(assumptions: &[String], variable: char) -> Result<(), CertificateError> {
    let v = variable.to_string().to_lowercase();
    let allowed = [
        format!("{v} is a real number"),
        format!("{v} ∈ ℝ"),
        format!("{v} in r"),
        format!("{v} in ℝ"),
        format!("real {v}"),
    ];
    for raw in assumptions {
        let norm = raw.split_whitespace().collect::<Vec<_>>().join(" ").to_lowercase();
        let norm_sym = norm.replace('∈', "∈");
        let _ = norm_sym;
        if !allowed.iter().any(|a| a.to_lowercase() == norm) {
            return Err(fail(
                "unsupported domain assumption: step_chains.linear.v1 certifies solutions over all real numbers only",
            ));
        }
    }
    Ok(())
}

/// Extract the isolated `(goal_sign_ascii, bound)` from a `Value::Comparison` answer.
fn isolated_goal_and_bound(
    formatted_answer: &str,
) -> Result<(String, Rational), CertificateError> {
    let parts = statement_parts(formatted_answer)
        .map_err(|e| fail(format!("cannot parse isolated solution {formatted_answer:?}: {e}")))?;
    let goal = normalize_sign(&parts[1])?;
    let bound = parse_strict_rational(&parts[2])
        .map_err(|e| fail(format!("cannot parse isolated bound {:?}: {e}", parts[2])))?;
    Ok((goal, bound))
}

fn format_interval_box(goal: &str, bound: &Rational) -> Result<String, CertificateError> {
    match goal {
        "<" => Ok(format!("(-∞, {bound})")),
        "<=" => Ok(format!("(-∞, {bound}]")),
        ">" => Ok(format!("({bound}, ∞)")),
        ">=" => Ok(format!("[{bound}, ∞)")),
        _ => Err(fail(
            "requested_form \"interval\" requires an inequality relation",
        )),
    }
}

/// Enforce compatibility between `requested_form`, the original relation, and the
/// independently derived `Outcome`, returning the canonical answer box string.
fn derive_answer_box(
    requested_form: Option<&str>,
    start_sign: &str,
    outcome: Outcome,
    variable: char,
    formatted_answer: &str,
) -> Result<String, CertificateError> {
    let form = match requested_form {
        None => return Ok(formatted_answer.to_string()),
        Some(f) => f,
    };
    match (form, outcome) {
        ("isolated_value", Outcome::Isolated) if start_sign == "=" => {
            let (_goal, bound) = isolated_goal_and_bound(formatted_answer)?;
            Ok(bound.to_string())
        }
        ("isolated_inequality", Outcome::Isolated) if start_sign != "=" => {
            let (goal, bound) = isolated_goal_and_bound(formatted_answer)?;
            Ok(format!("{variable} {goal} {bound}"))
        }
        ("isolated", Outcome::Isolated) => {
            let (goal, bound) = isolated_goal_and_bound(formatted_answer)?;
            Ok(format!("{variable} {goal} {bound}"))
        }
        ("all_or_none", Outcome::All) => Ok("all".to_string()),
        ("all_or_none", Outcome::Empty) => Ok("none".to_string()),
        ("interval", Outcome::Isolated) if start_sign != "=" => {
            let (goal, bound) = isolated_goal_and_bound(formatted_answer)?;
            format_interval_box(&goal, &bound)
        }
        ("interval", Outcome::All) | ("interval", Outcome::Empty) => {
            Ok(formatted_answer.to_string())
        }
        ("exact", _) => Ok(formatted_answer.to_string()),
        _ => Err(fail(
            "requested_form is incompatible with task relation and derived outcome",
        )),
    }
}

fn eval_affine_check(
    resolved_statement: &str,
    variable: char,
    value: &Rational,
) -> Result<(Rational, Rational, String), CertificateError> {
    let (aff_var, (la, lb), (ra, rb)) =
        affine_row(resolved_statement).map_err(|e| fail(format!("cannot evaluate substitution check: {e}")))?;
    if aff_var != variable {
        return Err(fail("substitution check variable does not match task variable"));
    }
    let lhs_poly = Poly::new(variable, vec![lb, la]);
    let rhs_poly = Poly::new(variable, vec![rb, ra]);
    let lhs_val = lhs_poly.eval(value);
    let rhs_val = rhs_poly.eval(value);
    let l_coeffs: Vec<_> = lhs_poly.coeffs.iter().map(Rational::to_ratio).collect();
    let r_coeffs: Vec<_> = rhs_poly.coeffs.iter().map(Rational::to_ratio).collect();
    let vr = value.to_ratio();
    if !crate::school::poly::check_poly_eval(&l_coeffs, &vr, &lhs_val.to_ratio())
        || !crate::school::poly::check_poly_eval(&r_coeffs, &vr, &rhs_val.to_ratio())
    {
        return Err(fail("substitution check polynomial evaluation failed proved check"));
    }
    if !crate::school::fraction::check_same(&lhs_val.to_ratio(), &rhs_val.to_ratio()) {
        return Err(fail("substitution check sides are not equal"));
    }
    let parts = statement_parts(resolved_statement)
        .map_err(|e| fail(format!("invalid resolved task statement: {e}")))?;
    let displayed = format!(
        "substitute {variable} = {value} into {} = {}: {lhs_val} = {rhs_val}",
        parts[0].trim(),
        parts[2].trim()
    );
    Ok((lhs_val, rhs_val, displayed))
}

fn verify_substitution_check(
    resolved_statement: &str,
    start_sign: &str,
    outcome: Outcome,
    variable: char,
    formatted_answer: &str,
    sub: &SubstitutionCheckWitness,
) -> Result<(), CertificateError> {
    if outcome != Outcome::Isolated || start_sign != "=" {
        return Err(fail("substitution check applies only to isolated equations"));
    }
    let (_goal, bound) = isolated_goal_and_bound(formatted_answer)?;
    if sub.variable != variable {
        return Err(fail("substitution check variable does not match task variable"));
    }
    let sub_val = parse_strict_rational(&sub.value)
        .map_err(|e| fail(format!("invalid substitution check value {:?}: {e}", sub.value)))?;
    if sub_val != bound {
        return Err(fail("substitution check value does not match derived solution"));
    }
    let (lhs_val, rhs_val, expected_display) =
        eval_affine_check(resolved_statement, variable, &bound)?;
    let claimed_lhs = parse_strict_rational(&sub.lhs_value)
        .map_err(|e| fail(format!("invalid substitution check lhs_value: {e}")))?;
    let claimed_rhs = parse_strict_rational(&sub.rhs_value)
        .map_err(|e| fail(format!("invalid substitution check rhs_value: {e}")))?;
    if claimed_lhs != lhs_val || claimed_rhs != rhs_val {
        return Err(fail("substitution check evaluated sides do not match certified values"));
    }
    if normalize_rendered_display(&sub.displayed_check)
        != normalize_rendered_display(&expected_display)
    {
        return Err(fail("substitution check displayed_check does not match canonical rendering"));
    }
    Ok(())
}

/// Validate a frozen task and substitute all `{given.<name>}` placeholders.
pub fn resolve_task_statement(task: &FrozenTask) -> Result<String, CertificateError> {
    if task.task_id.trim().is_empty() || task.task_id.len() > MAX_TASK_ID_BYTES {
        return Err(fail(format!(
            "task_id must be non-empty and at most {MAX_TASK_ID_BYTES} bytes"
        )));
    }
    if task.statement.trim().is_empty() || task.statement.len() > MAX_STATEMENT_BYTES {
        return Err(fail(format!(
            "task statement must be non-empty and at most {MAX_STATEMENT_BYTES} bytes"
        )));
    }
    if task.givens.len() > MAX_GIVENS {
        return Err(fail(format!("task has more than {MAX_GIVENS} givens")));
    }
    if task.assumptions.len() > MAX_ASSUMPTIONS {
        return Err(fail(format!(
            "task has more than {MAX_ASSUMPTIONS} assumptions"
        )));
    }
    for assumption in &task.assumptions {
        if assumption.trim().is_empty() || assumption.len() > MAX_ASSUMPTION_BYTES {
            return Err(fail(format!(
                "task assumption must be non-empty and at most {MAX_ASSUMPTION_BYTES} bytes"
            )));
        }
    }
    if let Some(ref form) = task.requested_form {
        if !matches!(
            form.as_str(),
            "isolated" | "isolated_value" | "isolated_inequality" | "interval" | "exact" | "all_or_none"
        ) {
            return Err(fail(format!("unsupported requested_form {form:?}")));
        }
    }
    for (name, val) in &task.givens {
        if name.is_empty()
            || !name
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b == b'_')
        {
            return Err(fail(format!("invalid given name {name:?}")));
        }
        parse_strict_rational(val)
            .map_err(|e| fail(format!("invalid rational value for given {name:?}: {e}")))?;
    }

    let mut out = String::with_capacity(task.statement.len());
    let mut rest = task.statement.as_str();
    while let Some(at) = rest.find("{given.") {
        out.push_str(&rest[..at]);
        let after_prefix = &rest[at + 7..];
        let Some(end) = after_prefix.find('}') else {
            return Err(fail("malformed {given.<name>} placeholder in task statement"));
        };
        let key = &after_prefix[..end];
        let Some(val) = task.givens.get(key) else {
            return Err(fail(format!(
                "missing frozen given {key:?} referenced in task statement"
            )));
        };
        let parsed = parse_strict_rational(val)
            .map_err(|e| fail(format!("invalid rational value for given {key:?}: {e}")))?;
        out.push_str(&parsed.to_string());
        rest = &after_prefix[end + 1..];
    }
    out.push_str(rest);
    if out.len() > MAX_STATEMENT_BYTES {
        return Err(fail(format!(
            "resolved task statement exceeds {MAX_STATEMENT_BYTES} bytes"
        )));
    }
    Ok(out)
}

/// Deterministic canonical wording for a displayed step operation, binding rule,
/// normalized rational operand, variable, and sign transition.
pub fn canonical_displayed_op(
    rule: Rule,
    operand: Option<&str>,
    variable: char,
    before_sign: &str,
    after_sign: &str,
) -> Result<String, CertificateError> {
    let before = normalize_sign(before_sign)?;
    let after = normalize_sign(after_sign)?;
    let need_operand = || -> Result<crate::Rational, CertificateError> {
        let raw = operand.ok_or_else(|| fail("missing operand for step rule"))?;
        parse_strict_rational(raw)
            .map_err(|e| fail(format!("invalid step operand {raw:?}: {e}")))
    };
    Ok(match rule {
        Rule::Swap => {
            if operand.is_some() {
                return Err(fail("swap step must not carry an operand"));
            }
            if before == "=" {
                "swap sides".into()
            } else {
                format!("swap sides ({before} -> {after})")
            }
        }
        Rule::Simplify => {
            if operand.is_some() {
                return Err(fail("simplify step must not carry an operand"));
            }
            "simplify both sides".into()
        }
        Rule::SubtractTerm => {
            let q = need_operand()?;
            if q.is_negative() {
                format!("add {}{variable} to both sides", q.abs())
            } else {
                format!("subtract {q}{variable} from both sides")
            }
        }
        Rule::Add => {
            let q = need_operand()?;
            format!("add {q} to both sides")
        }
        Rule::Subtract => {
            let q = need_operand()?;
            format!("subtract {q} from both sides")
        }
        Rule::SubtractFrom => {
            let q = need_operand()?;
            if before == "=" {
                format!("subtract both sides from {q}")
            } else {
                format!("subtract both sides from {q} ({before} -> {after})")
            }
        }
        Rule::Multiply => {
            let q = need_operand()?;
            if before != after {
                format!("multiply both sides by {q} ({before} -> {after})")
            } else {
                format!("multiply both sides by {q}")
            }
        }
        Rule::Divide => {
            let q = need_operand()?;
            if before != after {
                format!("divide both sides by {q} ({before} -> {after})")
            } else {
                format!("divide both sides by {q}")
            }
        }
    })
}

/// Independent checker for a complete product-neutral linear step-chain witness.
pub fn check_step_chain(w: &StepChainWitness) -> Result<StepChainCertified, CertificateError> {
    let resolved_statement = resolve_task_statement(&w.task)?;
    let start_parts = statement_parts(&resolved_statement)
        .map_err(|e| fail(format!("invalid resolved task statement: {e}")))?;
    let start_sign = normalize_sign(&start_parts[1])?;
    let mut prev_sign = start_sign.clone();
    let mut sign_reversals = 0usize;

    if w.steps.len() > MAX_STEPS {
        return Err(fail(format!("step chain exceeds maximum of {MAX_STEPS} steps")));
    }

    let mut seen_ids: BTreeSet<&str> = BTreeSet::new();
    let mut linear_steps: Vec<Step> = Vec::with_capacity(w.steps.len());

    for (i, step) in w.steps.iter().enumerate() {
        if step.step_id.trim().is_empty() || step.step_id.len() > MAX_ID_BYTES {
            return Err(fail(format!(
                "step_id must be non-empty and at most {MAX_ID_BYTES} bytes"
            )));
        }
        if !seen_ids.insert(step.step_id.as_str()) {
            return Err(fail("duplicate step_id in step chain"));
        }
        if i == 0 {
            if step.prev_step_id.is_some() {
                return Err(fail("first step must have no prev_step_id"));
            }
        } else if step.prev_step_id.as_deref() != Some(w.steps[i - 1].step_id.as_str()) {
            return Err(fail("step prev_step_id does not match preceding step_id"));
        }

        let after_sign = normalize_sign(&step.after[1])?;
        if normalize_rendered_display(&step.displayed_after)
            != canonical_rendered_line(&step.after, &after_sign)
        {
            return Err(fail(
                "displayed step line does not match canonical rendered step after-state",
            ));
        }

        let expected_op = canonical_displayed_op(
            step.rule,
            step.operand.as_deref(),
            w.variable,
            &prev_sign,
            &after_sign,
        )?;
        if step.displayed_op.trim() != expected_op {
            return Err(fail(
                "displayed operation does not match stated rule, operand, and sign transition",
            ));
        }

        if start_sign != "=" && prev_sign != after_sign {
            sign_reversals += 1;
        }

        linear_steps.push(Step {
            rule: step.rule,
            operand: step.operand.clone(),
            after: [
                step.after[0].clone(),
                after_sign.clone(),
                step.after[2].clone(),
            ],
        });
        prev_sign = after_sign;
    }

    let derived = derive_with_reader(&resolved_statement, Some(&linear_steps))
        .map_err(|e| fail(format!("step chain replay failed: {e}")))?;
    if derived.derivation.variable != w.variable {
        return Err(fail("witness variable does not match task variable"));
    }
    check_domain_assumptions(&w.task.assumptions, w.variable)?;
    if derived.derivation.steps.len() != linear_steps.len() {
        return Err(fail("replayed step count does not match witness step count"));
    }

    let formatted_answer = derived
        .derivation
        .answer
        .format_as(None)
        .unwrap_or_else(|_| derived.derivation.answer.to_string());
    let answer_box = derive_answer_box(
        w.task.requested_form.as_deref(),
        &start_sign,
        derived.derivation.outcome,
        w.variable,
        &formatted_answer,
    )?;

    if w.task.require_substitution_check && w.substitution_check.is_none() {
        return Err(fail("missing required substitution check witness"));
    }
    if let Some(ref sub) = w.substitution_check {
        verify_substitution_check(
            &resolved_statement,
            &start_sign,
            derived.derivation.outcome,
            w.variable,
            &formatted_answer,
            sub,
        )?;
    }

    let exact_match = normalize_rendered_display(&w.claimed_answer)
        == normalize_rendered_display(&answer_box);
    if !exact_match {
        return Err(fail(
            "claimed answer does not match independently derived complete solution and requested form",
        ));
    }

    crate::certify::passed(STEP_CHAIN_CHECKER);
    Ok(StepChainCertified {
        task: w.task.clone(),
        resolved_statement,
        variable: w.variable,
        reader: derived.reader,
        steps: w.steps.clone(),
        answer: derived.derivation.answer,
        formatted_answer,
        answer_box,
        outcome: derived.derivation.outcome,
        shade: derived.derivation.shade,
        substitution_check: w.substitution_check.clone(),
        sign_reversals,
    })
}

/// Untrusted search: propose a step chain for `task`, render deterministic operations,
/// and validate the complete witness through `Certified::check`.
pub fn certify_linear_step_chain(task: FrozenTask) -> Result<StepChainCertificate, MathError> {
    let resolved = resolve_task_statement(&task)?;
    let start_parts = statement_parts(&resolved)?;
    let start_sign = normalize_sign(&start_parts[1]).map_err(MathError::from)?;
    let mut prev_sign = start_sign.clone();
    let derived = derive_with_reader(&resolved, None)?;
    let variable = derived.derivation.variable;
    check_domain_assumptions(&task.assumptions, variable).map_err(MathError::from)?;

    let mut steps = Vec::with_capacity(derived.derivation.steps.len());
    for (i, step) in derived.derivation.steps.iter().enumerate() {
        let after_sign = normalize_sign(&step.after[1]).map_err(MathError::from)?;
        let displayed_op = canonical_displayed_op(
            step.rule,
            step.operand.as_deref(),
            variable,
            &prev_sign,
            &after_sign,
        )
        .map_err(MathError::from)?;
        let displayed_after = canonical_rendered_line(&step.after, &after_sign);
        steps.push(StepWitness {
            step_id: format!("s{}", i + 1),
            prev_step_id: if i == 0 {
                None
            } else {
                Some(format!("s{i}"))
            },
            rule: step.rule,
            operand: step.operand.clone(),
            displayed_op,
            after: [
                step.after[0].clone(),
                after_sign.clone(),
                step.after[2].clone(),
            ],
            displayed_after,
        });
        prev_sign = after_sign;
    }

    let formatted_answer = derived
        .derivation
        .answer
        .format_as(None)
        .unwrap_or_else(|_| derived.derivation.answer.to_string());
    let answer_box = derive_answer_box(
        task.requested_form.as_deref(),
        &start_sign,
        derived.derivation.outcome,
        variable,
        &formatted_answer,
    )
    .map_err(MathError::from)?;

    let substitution_check = if task.require_substitution_check {
        if derived.derivation.outcome != Outcome::Isolated || start_sign != "=" {
            return Err(MathError::from(fail(
                "substitution check applies only to isolated equations",
            )));
        }
        let (_goal, bound) =
            isolated_goal_and_bound(&formatted_answer).map_err(MathError::from)?;
        let (lhs_val, rhs_val, displayed_check) =
            eval_affine_check(&resolved, variable, &bound).map_err(MathError::from)?;
        Some(SubstitutionCheckWitness {
            variable,
            value: bound.to_string(),
            lhs_value: lhs_val.to_string(),
            rhs_value: rhs_val.to_string(),
            displayed_check,
        })
    } else {
        None
    };

    let witness = StepChainWitness {
        task,
        variable,
        steps,
        claimed_answer: answer_box,
        substitution_check,
    };
    Certified::check(witness).map_err(MathError::from)
}

/// Enforce that a deserialized (and therefore checker-replayed) `StepChainCertificate`
/// is bound to `expected_task`.
pub fn verify_step_chain_for_task(
    cert: StepChainCertificate,
    expected_task: &FrozenTask,
) -> Result<StepChainCertificate, CertificateError> {
    cert.value().check_task_binding(expected_task)?;
    Ok(cert)
}
