use serde::{Deserialize, Serialize};

use crate::school::fraction::Ratio;
use crate::{MathError, Poly, Rational};

/// Check a linear combination residual identity directly on `Ratio` values using the
/// Lean-proved `school::linalg::check_dot_eq` checker on every column.
///
/// Verifies `weights.len() == premises.len()`, every premise row has length `target.len()`,
/// all entries are valid nonzero-denominator ratios, and for every column `m`:
/// `sum_i weights[i] * premises[i][m] == target[m]`.
///
/// On an empty target (0 columns), still calls `check_dot_eq` against a zero column so
/// invalid zero-denominator weights are rejected.
pub fn check_linear_combination_ratios(
    premises: &[Vec<Ratio>],
    weights: &[Ratio],
    target: &[Ratio],
) -> bool {
    if weights.len() != premises.len()
        || premises.iter().any(|row| row.len() != target.len())
    {
        return false;
    }
    if target.is_empty() {
        let zero = Rational::zero().to_ratio();
        let zeros = vec![zero.clone(); weights.len()];
        return crate::school::linalg::check_dot_eq(weights, &zeros, &zero);
    }
    for m in 0..target.len() {
        let col: Vec<Ratio> = premises.iter().map(|row| row[m].clone()).collect();
        if !crate::school::linalg::check_dot_eq(weights, &col, &target[m]) {
            return false;
        }
    }
    true
}

/// Check a linear combination residual identity on exact `Rational` matrices via
/// [`check_linear_combination_ratios`].
pub fn check_linear_combination(
    premises: &[Vec<Rational>],
    weights: &[Rational],
    target: &[Rational],
) -> bool {
    let premise_ratios: Vec<Vec<Ratio>> = premises
        .iter()
        .map(|row| row.iter().map(Rational::to_ratio).collect())
        .collect();
    let weight_ratios: Vec<Ratio> = weights.iter().map(Rational::to_ratio).collect();
    let target_ratios: Vec<Ratio> = target.iter().map(Rational::to_ratio).collect();
    check_linear_combination_ratios(&premise_ratios, &weight_ratios, &target_ratios)
}

/// Check and record a linear combination residual identity through `crate::certified!`
/// calling `crate::school::linalg::check_dot_eq` directly so `certify::scope` records
/// `"check_dot_eq"`.
///
/// Returns `false` cleanly (without panicking or refusing an outer scope) when the
/// witness does not hold.
pub fn certify_linear_combination(
    premises: &[Vec<Rational>],
    weights: &[Rational],
    target: &[Rational],
) -> bool {
    let premise_ratios: Vec<Vec<Ratio>> = premises
        .iter()
        .map(|row| row.iter().map(Rational::to_ratio).collect())
        .collect();
    let weight_ratios: Vec<Ratio> = weights.iter().map(Rational::to_ratio).collect();
    let target_ratios: Vec<Ratio> = target.iter().map(Rational::to_ratio).collect();
    if !check_linear_combination_ratios(&premise_ratios, &weight_ratios, &target_ratios) {
        return false;
    }
    if target_ratios.is_empty() {
        let zero = Rational::zero().to_ratio();
        let zeros = vec![zero.clone(); weight_ratios.len()];
        crate::certified!(
            crate::school::linalg::check_dot_eq(&weight_ratios, &zeros, &zero),
            "proof linear combination failed proved dot check"
        );
    } else {
        for m in 0..target_ratios.len() {
            let col: Vec<Ratio> = premise_ratios.iter().map(|row| row[m].clone()).collect();
            crate::certified!(
                crate::school::linalg::check_dot_eq(&weight_ratios, &col, &target_ratios[m]),
                "proof linear combination failed proved dot check"
            );
        }
    }
    true
}

fn poly_residual(l: &Poly, r: &Poly) -> Result<Poly, MathError> {
    l.sub(r)
}

/// Certify that `target == sum_i weights[i] * premises[i]` as exact univariate polynomials
/// by padding coefficient vectors to their common max length and delegating to
/// [`certify_linear_combination`].
pub fn certify_poly_linear_combination(
    premises: &[Poly],
    weights: &[Rational],
    target: &Poly,
) -> bool {
    let cols = premises
        .iter()
        .chain(std::iter::once(target))
        .map(|p| p.coeffs.len())
        .max()
        .unwrap_or(0);
    let pad = |p: &Poly| -> Vec<Rational> {
        (0..cols)
            .map(|i| p.coeffs.get(i).cloned().unwrap_or_else(Rational::zero))
            .collect()
    };
    let rows: Vec<Vec<Rational>> = premises.iter().map(pad).collect();
    let target_row = pad(target);
    certify_linear_combination(&rows, weights, &target_row)
}

/// One line in a two-column algebraic proof.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct ProofStep {
    pub statement: String,
    pub reason: String,
}

/// Machine-checked result for one proof step or an entire two-column algebraic proof.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct ProofReport {
    pub ok: bool,
    pub errors: Vec<String>,
}

/// Parse a simple linear/polynomial expression in one variable (e.g. `2x + 3`, `3(x - 4)`, `-x/2 + 5`)
/// into an exact canonical `Poly`.
pub fn parse_linear_poly(raw: &str, var: char) -> Result<Poly, MathError> {
    crate::Sparse::read_one(raw,var)
}

/// Parse an equation `LHS = RHS` into `(lhs_poly, rhs_poly)`.
pub fn parse_equation(raw: &str, var: char) -> Result<(Poly, Poly), MathError> {
    let parts: Vec<&str> = raw.split('=').collect();
    if parts.len() != 2 {
        return Err(MathError::ParseError(format!(
            "expected one '=' in equation {raw:?}"
        )));
    }
    Ok((
        parse_linear_poly(parts[0], var)?,
        parse_linear_poly(parts[1], var)?,
    ))
}

fn compact_eq(raw: &str) -> String {
    raw.replace('−', "-").chars().filter(|c| !c.is_whitespace()).collect()
}

/// Verify every step of a two-column algebraic proof mechanically!
/// Checks that each line's equation follows legitimately from the previous line by its stated reason
/// (closing Gap #2: intermediate algebraic steps like `2x + 3 = 11` -> `2x = 14` are rejected!).
pub fn verify_algebraic_proof(steps: &[ProofStep], var: char) -> ProofReport {
    if steps.is_empty() {
        return ProofReport {
            ok: false,
            errors: vec!["proof has no steps".into()],
        };
    }
    let mut errors = Vec::new();
    let mut parsed: Vec<(Poly, Poly)> = Vec::with_capacity(steps.len());
    for (idx, step) in steps.iter().enumerate() {
        match parse_equation(&step.statement, var) {
            Ok(eq) => parsed.push(eq),
            Err(e) => {
                errors.push(format!("line {}: cannot parse '{}': {e}", idx + 1, step.statement));
                return ProofReport { ok: false, errors };
            }
        }
    }

    let (first_l, first_r) = &parsed[0];
    let first_valid = match classify_reason(&steps[0].reason) {
        Some(AlgebraReason::Given) => true,
        Some(AlgebraReason::Reflexive | AlgebraReason::Rewrite) => {
            first_l == first_r
                && poly_residual(first_l, first_r)
                    .is_ok_and(|first_res| certify_poly_linear_combination(&[], &[], &first_res))
        }
        _ => false,
    };
    if !first_valid {
        errors.push(format!(
            "line 1 ('{}') is not justified by reason '{}'",
            steps[0].statement, steps[0].reason
        ));
    }

    let mut seen_values: Vec<(Poly, Poly)> = vec![parsed[0].clone()];
    let mut seen_writings: Vec<String> = vec![compact_eq(&steps[0].statement)];

    for i in 1..steps.len() {
        let (prev_l, prev_r) = &parsed[i - 1];
        let (cur_l, cur_r) = &parsed[i];
        let reason = classify_reason(&steps[i].reason);
        let cur_compact = compact_eq(&steps[i].statement);
        let prev_res = poly_residual(prev_l, prev_r).ok();
        let cur_res = poly_residual(cur_l, cur_r).ok();
        // Inference soundness: verify the step follows legitimately and certify every
        // constant-weight linear-combination step through `check_dot_eq`.
        let valid = match reason {
            Some(AlgebraReason::Reflexive) => {
                cur_l == cur_r
                    && cur_res
                        .as_ref()
                        .is_some_and(|cr| certify_poly_linear_combination(&[], &[], cr))
            }
            Some(AlgebraReason::Symmetric) => {
                cur_l == prev_r
                    && cur_r == prev_l
                    && prev_res.as_ref().zip(cur_res.as_ref()).is_some_and(|(pr, cr)| {
                        certify_poly_linear_combination(&[pr.clone()], &[-Rational::one()], cr)
                    })
            }
            Some(kind @ (AlgebraReason::Addition | AlgebraReason::Subtraction)) => {
                let operand = explicit_scale_operand(&steps[i].reason);
                match sides_shifted_by_same_nonzero(prev_l, prev_r, cur_l, cur_r, operand, matches!(kind, AlgebraReason::Addition)) {
                    Ok(ok) => {
                        ok && prev_res.as_ref().zip(cur_res.as_ref()).is_some_and(|(pr, cr)| {
                            certify_poly_linear_combination(&[pr.clone()], &[Rational::one()], cr)
                        })
                    }
                    Err(e) => {
                        errors.push(format!("line {}: {e}", i + 1));
                        continue;
                    }
                }
            }
            Some(AlgebraReason::Multiplication) => {
                match sides_scaled_for_reason(false, &steps[i].reason, prev_l, prev_r, cur_l, cur_r) {
                    Some(k) => prev_res.as_ref().zip(cur_res.as_ref()).is_some_and(|(pr, cr)| {
                        certify_poly_linear_combination(&[pr.clone()], &[k], cr)
                    }),
                    None => false,
                }
            }
            Some(AlgebraReason::Division) => {
                match sides_scaled_for_reason(true, &steps[i].reason, prev_l, prev_r, cur_l, cur_r) {
                    Some(k) => prev_res.as_ref().zip(cur_res.as_ref()).is_some_and(|(pr, cr)| {
                        certify_poly_linear_combination(&[pr.clone()], &[k], cr)
                    }),
                    None => false,
                }
            }
            Some(AlgebraReason::Rewrite) => {
                cur_l == prev_l
                    && cur_r == prev_r
                    && prev_res.as_ref().zip(cur_res.as_ref()).is_some_and(|(pr, cr)| {
                        certify_poly_linear_combination(&[pr.clone()], &[Rational::one()], cr)
                    })
            }
            Some(AlgebraReason::Transitive) => {
                match (transitive_witness(&parsed[..i], cur_l, cur_r), cur_res.as_ref()) {
                    (Some(witness), Some(cr)) => {
                        let mut edge_res = Vec::with_capacity(witness.len());
                        let mut edge_weights = Vec::with_capacity(witness.len());
                        let mut ok = true;
                        for (idx, w) in witness {
                            match poly_residual(&parsed[idx].0, &parsed[idx].1) {
                                Ok(r) => {
                                    edge_res.push(r);
                                    edge_weights.push(w);
                                }
                                Err(_) => {
                                    ok = false;
                                    break;
                                }
                            }
                        }
                        ok && certify_poly_linear_combination(&edge_res, &edge_weights, cr)
                    }
                    _ => false,
                }
            }
            Some(AlgebraReason::Substitution) => {
                match (substitution_witness(&parsed[..i], cur_l, cur_r), cur_res.as_ref()) {
                    (
                        Some(SubstitutionMatch::Linear {
                            base_idx,
                            other_idx,
                            other_weight,
                        }),
                        Some(cr),
                    ) => {
                        match (
                            poly_residual(&parsed[base_idx].0, &parsed[base_idx].1),
                            poly_residual(&parsed[other_idx].0, &parsed[other_idx].1),
                        ) {
                            (Ok(res_b), Ok(res_o)) => certify_poly_linear_combination(
                                &[res_b, res_o],
                                &[Rational::one(), other_weight],
                                cr,
                            ),
                            _ => false,
                        }
                    }
                    // Higher-degree polynomial division (`q_l` or `q_r` has degree >= 1) is outside
                    // the constant-weight linear-combination soundness slice and is accepted here
                    // without claiming a `check_dot_eq` certificate.
                    (Some(SubstitutionMatch::PolyMultiple), Some(_)) => true,
                    _ => false,
                }
            }
            Some(AlgebraReason::Given) | None => false,
        };

        if !valid {
            errors.push(format!(
                "line {} ('{}') does not follow from line {} ('{}') by reason '{}'",
                i + 1,
                steps[i].statement,
                i,
                steps[i - 1].statement,
                steps[i].reason
            ));
            continue;
        }

        // Pedagogical/policy checks (strictly distinct from inference soundness):
        // R1 (no-op / repeated rewrites) and R2 (round-trip loops).
        if matches!(reason, Some(AlgebraReason::Rewrite)) {
            if seen_writings.contains(&cur_compact) {
                errors.push(format!(
                    "line {} ('{}') does not change the equation; omit no-op or repeated rewrites",
                    i + 1,
                    steps[i].statement
                ));
                continue;
            }
            seen_writings.push(cur_compact);
        } else {
            if seen_values.contains(&(cur_l.clone(), cur_r.clone())) {
                errors.push(format!(
                    "line {} ('{}') returns to an earlier equation; omit redundant steps",
                    i + 1,
                    steps[i].statement
                ));
                continue;
            }
            seen_values.push((cur_l.clone(), cur_r.clone()));
            seen_writings.push(cur_compact);
        }
    }

    ProofReport {
        ok: errors.is_empty(),
        errors,
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum AlgebraReason {
    Given,
    Reflexive,
    Symmetric,
    Transitive,
    Substitution,
    Addition,
    Subtraction,
    Multiplication,
    Division,
    Rewrite,
}

fn normalize_reason(raw: &str) -> String {
    let cleaned: String = raw
        .to_lowercase()
        .chars()
        .map(|c| match c {
            '.' | ',' | ';' | ':' | '(' | ')' | '\'' | '’' | '~' | '∼' | '≅' | '-' | '–' | '—' => ' ',
            _ => c,
        })
        .collect();
    let mut padded = format!(" {} ", cleaned.split_whitespace().collect::<Vec<_>>().join(" "));
    for phrase in [
        " definition of ",
        " def of ",
        " definición de ",
        " definicion de ",
        " of equality ",
        " of congruence ",
        " de la igualdad ",
        " de la ",
    ] {
        loop {
            let next = padded.replace(phrase, " ");
            if next == padded {
                break;
            }
            padded = next;
        }
    }
    padded
        .split_whitespace()
        .filter(|w| {
            !matches!(
                *w,
                "the"
                    | "a"
                    | "an"
                    | "postulate"
                    | "theorem"
                    | "property"
                    | "properties"
                    | "prop"
                    | "congruence"
                    | "similarity"
                    | "criterion"
                    | "postulado"
                    | "teorema"
                    | "criterio"
                    | "propiedad"
                    | "del"
                    | "de"
                    | "el"
                    | "la"
                    | "los"
                    | "las"
                    | "por"
            )
        })
        .collect::<Vec<_>>()
        .join(" ")
}

fn starts_with_phrase(text: &str, phrase: &str) -> bool {
    text == phrase
        || text
            .strip_prefix(phrase)
            .is_some_and(|rest| rest.starts_with(' '))
}

fn classify_reason(raw: &str) -> Option<AlgebraReason> {
    let text = normalize_reason(raw);
    if text.is_empty() {
        return None;
    }
    const TABLE: &[(AlgebraReason, &[&str])] = &[
        (
            AlgebraReason::Given,
            &[
                "given",
                "dado",
                "dato",
                "premise",
                "premisa",
                "hypothesis",
                "hipótesis",
                "hipotesis",
                "inductive hypothesis",
                "induction hypothesis",
            ],
        ),
        (AlgebraReason::Reflexive, &["reflexive", "reflexiva"]),
        (AlgebraReason::Symmetric, &["symmetric", "simétrica", "simetrica"]),
        (AlgebraReason::Transitive, &["transitive", "transitiva"]),
        (AlgebraReason::Substitution, &["substitution", "sustitución", "sustitucion"]),
        (AlgebraReason::Addition, &["addition", "suma", "adición", "adicion"]),
        (AlgebraReason::Subtraction, &["subtraction", "resta", "sustracción", "sustraccion"]),
        (AlgebraReason::Multiplication, &["multiplication", "multiplicación", "multiplicacion"]),
        (AlgebraReason::Division, &["division", "división"]),
        (
            AlgebraReason::Rewrite,
            &[
                "distributive",
                "distributiva",
                "combine like terms",
                "combine",
                "términos semejantes",
                "terminos semejantes",
                "simplify",
                "simplificar",
                "commutative",
                "conmutativa",
                "associative",
                "asociativa",
                "additive identity",
                "multiplicative identity",
                "identity",
                "identidad",
                "expand",
                "desarrollar",
                "factor",
                "factorizar",
            ],
        ),
    ];
    for (kind, names) in TABLE {
        if names.iter().any(|name| starts_with_phrase(&text, name)) {
            return Some(*kind);
        }
    }
    None
}

/// The constant named in a scale or shift step, if supplied. Reject partial matches like "by 2x".
pub fn explicit_scale_operand(raw: &str) -> Result<Option<Rational>, MathError> {
    let text = raw
        .to_lowercase()
        .replace('−', "-")
        .replace(['(', ')', ',', ';', ':'], " ");
    let mut words = text.split_whitespace().skip(1);
    if !words.any(|w| matches!(w, "by" | "entre" | "por")) {
        return Ok(None);
    }
    let tail = words.collect::<Vec<_>>().join(" ");
    let token = tail.trim_end_matches('.').trim_start_matches('+');
    crate::linear::parse_strict_rational(token).map(Some)
}

fn sides_shifted_by_same_nonzero(
    prev_l: &Poly,
    prev_r: &Poly,
    cur_l: &Poly,
    cur_r: &Poly,
    operand: Result<Option<Rational>, MathError>,
    addition: bool,
) -> Result<bool, MathError> {
    let dl = cur_l.sub(prev_l)?;
    let dr = cur_r.sub(prev_r)?;
    let agrees = operand?.is_none_or(|n| dl == Poly::constant(prev_l.var, if addition { n } else { -n }));
    Ok(!dl.is_zero() && dl == dr && agrees)
}

fn poly_scalar_ratio(from: &Poly, to: &Poly) -> Option<Rational> {
    if from.is_zero() || to.is_zero() || from.degree() != to.degree() {
        return None;
    }
    let k = to.leading()?.checked_div(from.leading()?).ok()?;
    if k.is_zero() || &from.scale(&k) != to {
        return None;
    }
    Some(k)
}

fn sides_scale_factor(prev_l: &Poly, prev_r: &Poly, cur_l: &Poly, cur_r: &Poly) -> Option<Rational> {
    let k = if !prev_l.is_zero() {
        let k = poly_scalar_ratio(prev_l, cur_l)?;
        if &prev_r.scale(&k) != cur_r {
            return None;
        }
        k
    } else if !prev_r.is_zero() {
        if !cur_l.is_zero() {
            return None;
        }
        poly_scalar_ratio(prev_r, cur_r)?
    } else {
        return None;
    };
    if k.is_zero() || k.is_one() {
        return None;
    }
    Some(k)
}

fn sides_scaled_for_reason(
    is_division: bool,
    raw_reason: &str,
    prev_l: &Poly,
    prev_r: &Poly,
    cur_l: &Poly,
    cur_r: &Poly,
) -> Option<Rational> {
    let explicit = explicit_scale_operand(raw_reason).ok()?;
    let k = sides_scale_factor(prev_l, prev_r, cur_l, cur_r)?;
    let matches = match explicit {
        None => true,
        Some(v) if v.is_zero() => false,
        Some(v) if is_division => Rational::one().checked_div(&v).ok().as_ref() == Some(&k),
        Some(v) => k == v,
    };
    matches.then_some(k)
}

/// Find a signed edge path from `cur_l` to `cur_r` across `premises`.
/// If premise `idx` is `(l, r)` with residual `l - r`, traversing `l -> r` carries weight `+1`
/// and traversing `r -> l` carries weight `-1`, so the weighted residual sum telescopes to
/// `cur_l - cur_r`.
fn transitive_witness(
    premises: &[(Poly, Poly)],
    cur_l: &Poly,
    cur_r: &Poly,
) -> Option<Vec<(usize, Rational)>> {
    for (first_idx, (fl, fr)) in premises.iter().enumerate() {
        let (start, first_weight) = if fl == cur_l {
            (fr, Rational::one())
        } else if fr == cur_l {
            (fl, -Rational::one())
        } else {
            continue;
        };
        let mut visited = vec![false; premises.len()];
        visited[first_idx] = true;
        let mut stack = vec![(start, vec![(first_idx, first_weight)])];
        while let Some((node, path)) = stack.pop() {
            for (j, (l, r)) in premises.iter().enumerate() {
                if visited[j] {
                    continue;
                }
                let (next, step_weight) = if l == node {
                    (r, Rational::one())
                } else if r == node {
                    (l, -Rational::one())
                } else {
                    continue;
                };
                visited[j] = true;
                let mut next_path = path.clone();
                next_path.push((j, step_weight));
                if next == cur_r {
                    return Some(next_path);
                }
                stack.push((next, next_path));
            }
        }
    }
    None
}

enum SubstitutionMatch {
    /// Constant-weight linear combination: `(cur_l - cur_r) = 1*(bl - br) + other_weight*(ol - or)`.
    Linear {
        base_idx: usize,
        other_idx: usize,
        other_weight: Rational,
    },
    /// Higher-degree polynomial multiple `q_l * diff` / `q_r * diff` (outside the linear-combination slice).
    PolyMultiple,
}

fn poly_const_if_linear(q: &Poly) -> Option<Rational> {
    match q.degree() {
        None => Some(Rational::zero()),
        Some(0) => Some(q.coeffs[0].clone()),
        Some(_) => None,
    }
}

fn substitution_witness(
    premises: &[(Poly, Poly)],
    cur_l: &Poly,
    cur_r: &Poly,
) -> Option<SubstitutionMatch> {
    if premises.len() < 2 {
        return None;
    }
    let mut poly_fallback = false;
    for (b, (bl, br)) in premises.iter().enumerate() {
        if cur_l == bl && cur_r == br {
            continue;
        }
        let (Ok(dl), Ok(dr)) = (cur_l.sub(bl), cur_r.sub(br)) else {
            continue;
        };
        for (o, (ol, or)) in premises.iter().enumerate() {
            if o == b {
                continue;
            }
            let Ok(diff) = ol.sub(or) else { continue };
            if diff.is_zero() {
                continue;
            }
            let ql = if dl.is_zero() {
                Some(Poly::zero(diff.var))
            } else {
                dl.div_rem(&diff)
                    .ok()
                    .and_then(|(q, rem)| rem.is_zero().then_some(q))
            };
            let qr = if dr.is_zero() {
                Some(Poly::zero(diff.var))
            } else {
                dr.div_rem(&diff)
                    .ok()
                    .and_then(|(q, rem)| rem.is_zero().then_some(q))
            };
            if let (Some(ql), Some(qr)) = (ql, qr) {
                if let (Some(cl), Some(cr)) =
                    (poly_const_if_linear(&ql), poly_const_if_linear(&qr))
                {
                    // (cur_l - cur_r) = (bl + ql*diff) - (br + qr*diff) = (bl - br) + (ql - qr)*diff
                    return Some(SubstitutionMatch::Linear {
                        base_idx: b,
                        other_idx: o,
                        other_weight: cl - cr,
                    });
                }
                poly_fallback = true;
            }
        }
    }
    poly_fallback.then_some(SubstitutionMatch::PolyMultiple)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn steps(rows: &[(&str, &str)]) -> Vec<ProofStep> {
        rows.iter()
            .map(|(statement, reason)| ProofStep {
                statement: (*statement).into(),
                reason: (*reason).into(),
            })
            .collect()
    }

    #[test]
    fn rejects_mismatched_unsupported_and_invalid_scalar_steps() {
        let bad_cases: &[&[(&str, &str)]] = &[
            &[("2x = 6", "Given"), ("x = 3", "Pythagorean Theorem")],
            &[("2x + 3 = 11", "Given"), ("2x = 8", "Division Property of Equality")],
            &[("2x + 3 = 11", "Given"), ("2x = 8", "Multiplication Property of Equality")],
            &[("2x + 3 = 11", "Given"), ("x = 4", "Division Property of Equality")],
            &[("2x = 6", "Given"), ("x = 3", "Subtraction Property of Equality")],
            &[("2x = 6", "Given"), ("x = 3", "Addition Property of Equality")],
            &[("2x + 3 = 11", "Given"), ("2x = 8", "Angle Addition Postulate")],
            &[("2x + 3 = 11", "Given"), ("2x = 8", "Because I said so")],
            &[("2x + 3 = 11", "Given"), ("2x = 8", "Pythagorean identity")],
            &[("2x + 3 = 11", "Given"), ("2x = 8", "")],
            &[("2x = 6", "Given"), ("2x = 6", "Division Property of Equality")],
            &[("2x = 6", "Given"), ("2x = 6", "Subtraction Property of Equality")],
            &[("2(x + 1) = 6", "Given"), ("2x + 2 = 6", "Division Property of Equality")],
            &[("2(x + 1) = 6", "Given"), ("2x + 2 = 6", "Addition Property of Equality")],
            &[("2x = 6", "Given"), ("0 = 0", "Multiplication Property of Equality")],
            &[("0 = 0", "Given"), ("0 = 0", "Division Property of Equality")],
            &[("2x^2 = 6x", "Given"), ("2x = 6", "Division Property of Equality")],
            &[("2x = 6", "Given"), ("x = 3", "Division Property of Equality (by 0)")],
            &[("2x = 6", "Given"), ("x = 3", "Division Property of Equality (by 3)")],
            &[("2x = 6", "Given"), ("x = 3", "Division Property of Equality (by x)")],
            &[("2x = 6", "Given"), ("x = 3", "Division Property of Equality (by 2x)")],
            &[("2x = 6", "Given"), ("x = 3", "Division Property of Equality (by 2 / 3)")],
            &[("2x = 6", "Given"), ("x = 3", "Multiplication Property of Equality (by 0)")],
            &[("2x = 6", "Given"), ("x = 6", "Division Property of Equality")],
            &[("2x = 6", "Pythagorean Theorem")],
            &[("2x = 6", "Division Property of Equality")],
        ];
        for case in bad_cases {
            let rep = verify_algebraic_proof(&steps(case), 'x');
            assert!(!rep.ok, "expected failure for {case:?}, got {rep:?}");
        }
    }

    #[test]
    fn preserves_valid_school_algebra_steps() {
        let good_cases: &[&[(&str, &str)]] = &[
            &[("2x = 6", "Given"), ("x = 3", "Division Property of Equality")],
            &[("2x = 6", "Given"), ("x = 3", "Division Property of Equality (by 2)")],
            &[("2x = 6", "Given"), ("x = 3", "Multiplication Property of Equality")],
            &[("(2/3)x = 6", "Given"), ("x = 9", "Division Property of Equality")],
            &[("x/2 = 3", "Given"), ("x = 6", "Multiplication Property of Equality")],
            &[("2x = 0", "Given"), ("x = 0", "Division Property of Equality")],
            &[("0 = -2x", "Given"), ("0 = x", "Division Property of Equality")],
            &[("-2x = 6", "Given"), ("x = -3", "Division Property of Equality")],
            &[("-x = 5", "Given"), ("x = -5", "Multiplication Property of Equality")],
            &[("-x = 5", "Given"), ("x = -5", "Division Property of Equality")],
            &[("2x + 3 = 11", "Given"), ("2x = 8", "Addition Property of Equality")],
            &[
                ("3x - 2 = x + 6", "Given"),
                ("2x - 2 = 6", "Subtraction Property of Equality"),
                ("2x = 8", "Addition Property of Equality"),
                ("x = 4", "Division Property of Equality"),
            ],
            &[
                ("5 - x = -2", "Given"),
                ("5 = x - 2", "Addition Property of Equality"),
                ("7 = x", "Addition Property of Equality"),
                ("x = 7", "Symmetric Property of Equality"),
            ],
            &[
                ("2(x + 3) = 10", "Given"),
                ("2x + 6 = 10", "Distributive Property"),
                ("2x = 4", "Subtraction Property of Equality"),
                ("x = 2", "Division Property of Equality"),
            ],
            &[
                ("2x + 3x = 15", "Given"),
                ("5x = 15", "Combine like terms"),
                ("x = 3", "Division Property of Equality"),
            ],
            &[
                ("2x + 3 = 11", "Given"),
                ("2x + 3 - 3 = 11 - 3", "Subtraction Property of Equality"),
                ("2x = 8", "Simplify"),
                ("2x/2 = 8/2", "Division Property of Equality"),
                ("x = 4", "Simplify"),
            ],
        ];
        for case in good_cases {
            let rep = verify_algebraic_proof(&steps(case), 'x');
            assert!(rep.ok, "expected valid proof for {case:?}, got {rep:?}");
        }
    }

    #[test]
    fn rejects_noop_rewrites_and_round_trip_loops() {
        let bad_cases: &[&[(&str, &str)]] = &[
            &[
                ("2(x + 3) + x = 12", "Given"),
                ("3x + 6 = 12", "Simplify"),
                ("3x + 6 = 12", "Combine like terms"),
            ],
            &[
                ("2x = 6", "Given"),
                ("2x = 6", "Simplify"),
            ],
            &[
                ("2x + 3 = 11", "Given"),
                ("2x + 10 = 18", "Addition Property of Equality (by 7)"),
                ("2x + 3 = 11", "Subtraction Property of Equality (by 7)"),
            ],
            &[
                ("2x = 6", "Given"),
                ("6 = 2x", "Symmetric Property of Equality"),
                ("2x = 6", "Symmetric Property of Equality"),
            ],
            &[
                ("2x = 8", "Given"),
                ("x = 4", "Division Property of Equality (by 2)"),
                ("2x = 8", "Multiplication Property of Equality (by 2)"),
                ("x = 4", "Division Property of Equality (by 2)"),
            ],
        ];
        for case in bad_cases {
            let rep = verify_algebraic_proof(&steps(case), 'x');
            assert!(!rep.ok, "expected redundant step failure for {case:?}, got {rep:?}");
        }
    }

    #[test]
    fn preserves_goal_free_given_distinct_rewrites_substitution_and_detour() {
        let good_cases: &[&[(&str, &str)]] = &[
            &[("x = 4", "Given")],
            &[
                ("2(x + 3) + x = 12", "Given"),
                ("2x + 6 + x = 12", "Distributive Property"),
                ("3x + 6 = 12", "Combine like terms"),
            ],
            &[
                ("2x + 3 = 11", "Given"),
                ("2x = 8", "Subtraction Property of Equality"),
                ("x = 4", "Division Property of Equality"),
                ("2(4) + 3 = 11", "Substitution"),
                ("11 = 11", "Simplify"),
            ],
            &[
                ("2x + 3 = 11", "Given"),
                ("2x + 10 = 18", "Addition Property of Equality (by 7)"),
                ("2x = 8", "Subtraction Property of Equality (by 10)"),
                ("x = 4", "Division Property of Equality (by 2)"),
            ],
        ];
        for case in good_cases {
            let rep = verify_algebraic_proof(&steps(case), 'x');
            assert!(rep.ok, "expected valid proof for {case:?}, got {rep:?}");
        }
    }

    fn q(n: i64, d: i64) -> Rational {
        Rational::from_ratio(n, d).unwrap()
    }

    #[test]
    fn linear_combination_ratio_counterexamples() {
        let zero = Rational::zero().to_ratio();
        let one = Rational::one().to_ratio();
        let two = Rational::from_i64(2).to_ratio();
        let three = Rational::from_i64(3).to_ratio();
        let neg_one = Rational::from_i64(-1).to_ratio();
        let invalid_ratio = Ratio {
            negative: false,
            top: vec![1],
            bottom: vec![0],
        };

        // Valid baseline: 1*[2, 3] + (-1)*[1, 1] = [1, 2].
        assert!(check_linear_combination_ratios(
            &[vec![two.clone(), three.clone()], vec![one.clone(), one.clone()]],
            &[one.clone(), neg_one.clone()],
            &[one.clone(), two.clone()],
        ));
        // Wrong weight.
        assert!(!check_linear_combination_ratios(
            &[vec![two.clone(), three.clone()], vec![one.clone(), one.clone()]],
            &[two.clone(), neg_one.clone()],
            &[one.clone(), two.clone()],
        ));
        // Wrong sign.
        assert!(!check_linear_combination_ratios(
            &[vec![two.clone(), three.clone()], vec![one.clone(), one.clone()]],
            &[one.clone(), one.clone()],
            &[one.clone(), two.clone()],
        ));
        // Missing premise.
        assert!(!check_linear_combination_ratios(
            &[vec![two.clone(), three.clone()]],
            &[one.clone()],
            &[one.clone(), two.clone()],
        ));
        // Ragged rows.
        assert!(!check_linear_combination_ratios(
            &[vec![two.clone(), three.clone()], vec![one.clone()]],
            &[one.clone(), neg_one.clone()],
            &[one.clone(), two.clone()],
        ));
        // Mismatched weights length.
        assert!(!check_linear_combination_ratios(
            &[vec![two.clone(), three.clone()], vec![one.clone(), one.clone()]],
            &[one.clone()],
            &[one.clone(), two.clone()],
        ));
        // Perturbed constant column.
        assert!(!check_linear_combination_ratios(
            &[vec![two.clone(), three.clone()], vec![one.clone(), one.clone()]],
            &[one.clone(), neg_one.clone()],
            &[zero.clone(), two.clone()],
        ));
        // Invalid zero-denominator ratio on non-empty target.
        assert!(!check_linear_combination_ratios(
            &[vec![invalid_ratio.clone()]],
            &[one.clone()],
            &[one.clone()],
        ));
        // Invalid zero-denominator weight on 0-column empty target!
        assert!(!check_linear_combination_ratios(
            &[vec![]],
            &[invalid_ratio.clone()],
            &[],
        ));
        // Valid 0-column empty target with valid weight passes.
        assert!(check_linear_combination_ratios(&[vec![]], &[one], &[]));
        // Valid Rational wrapper positive & negative.
        assert!(check_linear_combination(
            &[vec![q(-8, 1), q(2, 1)], vec![q(-4, 1), q(1, 1)]],
            &[q(1, 1), q(-2, 1)],
            &[q(0, 1), q(0, 1)],
        ));
        assert!(!check_linear_combination(
            &[vec![q(-8, 1), q(2, 1)], vec![q(-4, 1), q(1, 1)]],
            &[q(1, 1), q(2, 1)],
            &[q(0, 1), q(0, 1)],
        ));
    }

    #[test]
    fn certify_scope_records_check_dot_eq_for_all_linear_step_kinds() {
        let cases: &[&[(&str, &str)]] = &[
            &[("x = x", "Reflexive Property of Equality")],
            &[
                ("2x + 3 = 11", "Given"),
                ("2x = 8", "Subtraction Property of Equality"),
                ("x = 4", "Division Property of Equality"),
                ("4 = x", "Symmetric Property of Equality"),
            ],
            &[
                ("2(x + 3) = 10", "Given"),
                ("2x + 6 = 10", "Distributive Property"),
            ],
            &[
                ("x + 1 = 3", "Given"),
                ("3 = x + 1", "Symmetric Property of Equality"),
                ("x + 1 = x + 1", "Transitive Property of Equality"),
            ],
            &[
                ("2x + 3 = 11", "Given"),
                ("2x = 8", "Subtraction Property of Equality"),
                ("x = 4", "Division Property of Equality"),
                ("2(4) + 3 = 11", "Substitution"),
                ("11 = 11", "Simplify"),
            ],
        ];
        for case in cases {
            let (rep, certified) = crate::certify::scope(|| verify_algebraic_proof(&steps(case), 'x'))
                .expect("valid proof must not refuse scope");
            assert!(rep.ok, "{case:?}: {rep:?}");
            assert!(
                certified.iter().any(|name| name == "check_dot_eq"),
                "expected check_dot_eq in {certified:?} for {case:?}"
            );
        }
    }

    #[test]
    fn transitive_witness_mixed_orientations_certifies_dot_eq() {
        let premises = vec![
            parse_equation("x = 2", 'x').unwrap(),
            parse_equation("3 = 2", 'x').unwrap(),
            parse_equation("3 = 4", 'x').unwrap(),
            parse_equation("5 = 4", 'x').unwrap(),
        ];
        let (cur_l, cur_r) = parse_equation("x = 5", 'x').unwrap();
        let witness = transitive_witness(&premises, &cur_l, &cur_r).expect("path exists");
        assert_eq!(
            witness,
            vec![(0, q(1, 1)), (1, q(-1, 1)), (2, q(1, 1)), (3, q(-1, 1))]
        );
        let edge_res: Vec<Poly> = witness
            .iter()
            .map(|(i, _)| poly_residual(&premises[*i].0, &premises[*i].1).unwrap())
            .collect();
        let weights: Vec<Rational> = witness.iter().map(|(_, w)| w.clone()).collect();
        let cur_res = poly_residual(&cur_l, &cur_r).unwrap();
        let (ok, certified) = crate::certify::scope(|| {
            certify_poly_linear_combination(&edge_res, &weights, &cur_res)
        })
        .expect("scope ok");
        assert!(ok);
        assert!(certified.iter().any(|name| name == "check_dot_eq"), "{certified:?}");
    }

    #[test]
    fn mutation_of_poly_linear_combination_is_rejected() {
        let res_b = Poly::new('x', vec![q(-8, 1), q(2, 1)]);
        let res_o = Poly::new('x', vec![q(-4, 1), q(1, 1)]);
        let target = Poly::zero('x');
        let (ok, certified) = crate::certify::scope(|| {
            certify_poly_linear_combination(&[res_b.clone(), res_o.clone()], &[q(1, 1), q(-2, 1)], &target)
        })
        .expect("scope ok");
        assert!(ok);
        assert!(certified.iter().any(|name| name == "check_dot_eq"), "{certified:?}");

        // Mutated weight.
        let (ok_w, cert_w) = crate::certify::scope(|| {
            certify_poly_linear_combination(&[res_b.clone(), res_o.clone()], &[q(1, 1), q(-3, 2)], &target)
        })
        .expect("invalid witness must not refuse scope");
        assert!(!ok_w);
        assert!(cert_w.is_empty(), "{cert_w:?}");

        // Mutated target coefficient.
        let bad_target = Poly::constant('x', q(1, 1));
        let (ok_t, cert_t) = crate::certify::scope(|| {
            certify_poly_linear_combination(&[res_b, res_o], &[q(1, 1), q(-2, 1)], &bad_target)
        })
        .expect("invalid target must not refuse scope");
        assert!(!ok_t);
        assert!(cert_t.is_empty(), "{cert_t:?}");
    }

    #[cfg(feature = "fault")]
    #[test]
    fn fault_in_check_dot_eq_refuses_proof_scope() {
        let valid = steps(&[
            ("2x + 3 = 11", "Given"),
            ("2x = 8", "Subtraction Property of Equality"),
            ("x = 4", "Division Property of Equality"),
        ]);
        crate::certify::fail_next();
        let res = crate::certify::scope(|| verify_algebraic_proof(&valid, 'x'));
        assert!(res.is_err(), "expected fault-injected check_dot_eq to refuse scope");
    }

    #[test]
    fn explicit_scale_operand_delegates_strict_rational_with_unicode_minus() {
        assert_eq!(
            explicit_scale_operand("Division Property of Equality (by −2)").unwrap(),
            Some(q(-2, 1))
        );
        assert_eq!(
            explicit_scale_operand("Division by −3/4").unwrap(),
            Some(q(-3, 4))
        );
        assert_eq!(
            explicit_scale_operand("Multiplication by +2").unwrap(),
            Some(q(2, 1))
        );
        assert_eq!(
            explicit_scale_operand("Division Property of Equality").unwrap(),
            None
        );
        for bad in [
            "Division by 2 / 3",
            "Division by −−2",
            "Division by 2/−3",
            "Division by 2x",
            "Division by ",
        ] {
            assert!(explicit_scale_operand(bad).is_err(), "expected err for {bad:?}");
        }
        let rep = verify_algebraic_proof(
            &steps(&[
                ("−2x = 6", "Given"),
                ("x = −3", "Division Property of Equality (by −2)"),
            ]),
            'x',
        );
        assert!(rep.ok, "{rep:?}");
    }
}
