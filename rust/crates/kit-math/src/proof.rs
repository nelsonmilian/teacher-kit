use serde::{Deserialize, Serialize};

use crate::{MathError, Poly, Rational};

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
        Some(AlgebraReason::Reflexive | AlgebraReason::Rewrite) => first_l == first_r,
        _ => false,
    };
    if !first_valid {
        errors.push(format!(
            "line 1 ('{}') is not justified by reason '{}'",
            steps[0].statement, steps[0].reason
        ));
    }

    for i in 1..steps.len() {
        let (prev_l, prev_r) = &parsed[i - 1];
        let (cur_l, cur_r) = &parsed[i];
        let valid = match classify_reason(&steps[i].reason) {
            Some(AlgebraReason::Reflexive) => cur_l == cur_r,
            Some(AlgebraReason::Symmetric) => cur_l == prev_r && cur_r == prev_l,
            Some(kind @ (AlgebraReason::Addition | AlgebraReason::Subtraction)) => {
                let operand = explicit_scale_operand(&steps[i].reason);
                match sides_shifted_by_same_nonzero(prev_l, prev_r, cur_l, cur_r, operand, matches!(kind, AlgebraReason::Addition)) {
                    Ok(ok) => ok,
                    Err(e) => {
                        errors.push(format!("line {}: {e}", i + 1));
                        continue;
                    }
                }
            }
            Some(AlgebraReason::Multiplication) => {
                sides_scaled_for_reason(false, &steps[i].reason, prev_l, prev_r, cur_l, cur_r)
            }
            Some(AlgebraReason::Division) => {
                sides_scaled_for_reason(true, &steps[i].reason, prev_l, prev_r, cur_l, cur_r)
            }
            Some(AlgebraReason::Rewrite) => cur_l == prev_l && cur_r == prev_r,
            Some(AlgebraReason::Transitive) => transitive_follows(&parsed[..i], cur_l, cur_r),
            Some(AlgebraReason::Substitution) => substitution_follows(&parsed[..i], cur_l, cur_r),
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
    let text = raw.to_lowercase().replace('−', "-").replace(['(', ')', ',', ';', ':'], " ");
    let mut words = text.split_whitespace().skip(1);
    if !words.any(|w| matches!(w, "by" | "entre" | "por")) {
        return Ok(None);
    }
    let tail = words.collect::<Vec<_>>().join(" ");
    let token = tail.trim_end_matches('.').trim_start_matches('+');
    let digits = |s: &str| !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit());
    let body = token.strip_prefix('-').unwrap_or(token);
    if let Some((a, b)) = body.split_once('/') {
        if digits(a.trim_end()) && digits(b.trim_start()) {
            return Rational::parse(&token.replace(' ', "")).map(Some);
        }
    } else if digits(body) || body.split_once('.').is_some_and(|(a,b)| (a.is_empty() || digits(a)) && digits(b)) {
        return Rational::parse(token).map(Some);
    }
    Err(MathError::ParseError("give a single rational operand".into()))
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
) -> bool {
    let Ok(explicit) = explicit_scale_operand(raw_reason) else {
        return false;
    };
    let Some(k) = sides_scale_factor(prev_l, prev_r, cur_l, cur_r) else {
        return false;
    };
    match explicit {
        None => true,
        Some(v) if v.is_zero() => false,
        Some(v) if is_division => Rational::one().checked_div(&v).ok().as_ref() == Some(&k),
        Some(v) => k == v,
    }
}

fn transitive_follows(premises: &[(Poly, Poly)], cur_l: &Poly, cur_r: &Poly) -> bool {
    for (first_idx, (fl, fr)) in premises.iter().enumerate() {
        let start = if fl == cur_l {
            fr
        } else if fr == cur_l {
            fl
        } else {
            continue;
        };
        let mut visited = vec![false; premises.len()];
        visited[first_idx] = true;
        let mut stack = vec![start];
        while let Some(node) = stack.pop() {
            for (j, (l, r)) in premises.iter().enumerate() {
                if visited[j] {
                    continue;
                }
                let next = if l == node {
                    r
                } else if r == node {
                    l
                } else {
                    continue;
                };
                visited[j] = true;
                if next == cur_r {
                    return true;
                }
                stack.push(next);
            }
        }
    }
    false
}

fn substitution_follows(premises: &[(Poly, Poly)], cur_l: &Poly, cur_r: &Poly) -> bool {
    if premises.len() < 2 {
        return false;
    }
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
            let l_ok = dl.is_zero() || dl.div_rem(&diff).is_ok_and(|(_, rem)| rem.is_zero());
            let r_ok = dr.is_zero() || dr.div_rem(&diff).is_ok_and(|(_, rem)| rem.is_zero());
            if l_ok && r_ok {
                return true;
            }
        }
    }
    false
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
}
