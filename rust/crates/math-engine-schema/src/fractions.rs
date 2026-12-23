//! Verify a caller-bound like-fraction addition lesson against a bounded typed DSL work trace.
use crate::types::Response;
use crate::verify::{ItemCheckResult, EXACT_MOST};
use math_engine_core::school::fraction::check_sum;
use math_engine_core::school::order::check_equiv;
use math_engine_core::{Rational, ShowAs, Value, Writing};
use math_engine_dsl::work::{NodeId, RewriteKind, WorkGraph, WorkOp};
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value as Json};

fn default_true() -> bool {
    true
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum FractionForm {
    Unreduced,
    Reduced,
    Mixed,
    Whole,
    Denominator,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Lesson {
    pub left: [String; 2],
    pub right: [String; 2],
    pub form: FractionForm,
    pub denominator: Option<u64>,
    #[serde(default = "default_true")]
    pub commute: bool,
    #[serde(default)]
    pub strict: bool,
    pub proposal: Option<String>,
}

fn valid_key(name: &str) -> bool {
    !name.is_empty()
        && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
        && !name.starts_with(|c: char| c.is_ascii_digit())
}

fn read_exact_int(map: &Map<String, Json>, key: &str) -> Result<Rational, String> {
    if !valid_key(key) {
        return Err(format!("invalid given field name '{key}'"));
    }
    let val = map
        .get(key)
        .ok_or_else(|| format!("missing given field '{key}'"))?;
    let Some(num) = val.as_number() else {
        return Err(format!("given.{key} must be an exact integer"));
    };
    if num.is_f64() {
        return Err(format!("given.{key} must be an exact integer"));
    }
    if let Some(i) = num.as_i64() {
        Ok(Rational::from_i64(i))
    } else if let Some(u) = num.as_u64() {
        Rational::parse(&u.to_string()).map_err(|e| e.to_string())
    } else {
        Err(format!("given.{key} must be an exact integer"))
    }
}

fn say<'a>(es: bool, en: &'a str, spanish: &'a str) -> &'a str {
    if es {
        spanish
    } else {
        en
    }
}

fn extract_given_pair(
    work: &WorkGraph,
    id: NodeId,
    expected_side: &str,
) -> Result<(String, String, Rational, Rational, Writing), String> {
    let Some(WorkOp::MakeFraction {
        top,
        bottom,
        result,
    }) = work.get(id)
    else {
        return Err(format!(
            "{expected_side} operand must be constructed with Fraction(given.num, given.den)"
        ));
    };
    let Some(WorkOp::Given {
        name: top_name,
        value: top_val,
        ..
    }) = work.get(*top)
    else {
        return Err(format!(
            "{expected_side} numerator must come directly from an assigned given field"
        ));
    };
    let Some(WorkOp::Given {
        name: bot_name,
        value: bot_val,
        ..
    }) = work.get(*bottom)
    else {
        return Err(format!(
            "{expected_side} denominator must come directly from an assigned given field"
        ));
    };
    Ok((
        top_name.clone(),
        bot_name.clone(),
        top_val.clone(),
        bot_val.clone(),
        result.clone(),
    ))
}

fn canonical_dsl(task: &Lesson, sum_top: &Rational, den: &Rational) -> Result<String, String> {
    let g = sum_top.gcd_int(den).map_err(|e| e.to_string())?;
    let tail = match task.form {
        FractionForm::Unreduced => "total".to_string(),
        FractionForm::Reduced => {
            if g > Rational::one() {
                "total.simplest()".to_string()
            } else {
                "total".to_string()
            }
        }
        FractionForm::Mixed => {
            if g > Rational::one() {
                "total.mixed().simplest()".to_string()
            } else {
                "total.mixed()".to_string()
            }
        }
        FractionForm::Whole => {
            if den.is_one() {
                "total".to_string()
            } else {
                "total.simplest()".to_string()
            }
        }
        FractionForm::Denominator => {
            let target = task.denominator.ok_or("missing target denominator")?;
            let target_r = Rational::parse(&target.to_string()).map_err(|e| e.to_string())?;
            if target_r == *den {
                "total".to_string()
            } else {
                format!("total.over({target})")
            }
        }
    };
    Ok(format!(
        "let a = Fraction(given.{}, given.{})\nlet b = Fraction(given.{}, given.{})\nlet total = a + b\n{tail}",
        task.left[0], task.left[1], task.right[0], task.right[1]
    ))
}

fn exact_u64_response_den(r: &Rational) -> Result<u64, String> {
    if !r.is_integer() || r <= &Rational::zero() {
        return Err("response denominator must be a positive whole number".into());
    }
    let val = r
        .to_string()
        .parse::<u64>()
        .map_err(|_| "denominator exceeds exact response limit".to_string())?;
    if val == 0 || val > EXACT_MOST {
        return Err("denominator exceeds exact response limit".into());
    }
    Ok(val)
}

struct VerifiedStep {
    rule: &'static str,
    input_tex: String,
    output: Writing,
    target_den: Option<u64>,
}

#[derive(Clone, Copy)]
enum DenScale {
    Same,
    ScaleUp,
    Reduce,
    SimplifyThenScale,
}

fn classify_den_scale(den: &Rational, target: &Rational) -> DenScale {
    if target == den {
        DenScale::Same
    } else if target > den && target.checked_div(den).is_ok_and(|q| q.is_integer()) {
        DenScale::ScaleUp
    } else if target < den && den.checked_div(target).is_ok_and(|q| q.is_integer()) {
        DenScale::Reduce
    } else {
        DenScale::SimplifyThenScale
    }
}

fn teach(
    f: &mut Json,
    task: &Lesson,
    steps: &[VerifiedStep],
    den: &Rational,
    reducible: bool,
    lang: &str,
) -> Result<(), String> {
    let es = match lang {
        "en" => false,
        "es" => true,
        _ => return Err("add_like_fractions lessons support en and es".into()),
    };
    let expr_tex = format!(
        r"\frac{{{{given.{}}}}}{{{{given.{}}}}} + \frac{{{{given.{}}}}}{{{{given.{}}}}}",
        task.left[0], task.left[1], task.right[0], task.right[1]
    );
    let den_tex = format!("{{given.{}}}", task.left[1]);
    let den_scale = match (task.form, task.denominator) {
        (FractionForm::Denominator, Some(target)) => {
            let target_r = Rational::parse(&target.to_string()).map_err(|e| e.to_string())?;
            Some(classify_den_scale(den, &target_r))
        }
        _ => None,
    };
    let text = match task.form {
        FractionForm::Unreduced => {
            if es {
                format!(r"Halla \({expr_tex}\). Deja la suma con denominador \({den_tex}\).")
            } else {
                format!(r"Find \({expr_tex}\). Leave the sum with denominator \({den_tex}\).")
            }
        }
        FractionForm::Reduced => {
            if es {
                format!(r"Halla \({expr_tex}\). Escribe tu respuesta en su forma más simple.")
            } else {
                format!(r"Find \({expr_tex}\). Write your answer in lowest terms.")
            }
        }
        FractionForm::Mixed => {
            if es {
                format!(r"Halla \({expr_tex}\). Escribe tu respuesta como un número mixto.")
            } else {
                format!(r"Find \({expr_tex}\). Write your answer as a mixed number.")
            }
        }
        FractionForm::Whole => {
            if es {
                format!(r"Halla \({expr_tex}\). Escribe tu respuesta como un número entero.")
            } else {
                format!(r"Find \({expr_tex}\). Write your answer as a whole number.")
            }
        }
        FractionForm::Denominator => {
            let target = task.denominator.ok_or("missing target denominator")?;
            if es {
                format!(r"Halla \({expr_tex}\). Escribe tu respuesta con denominador \({target}\).")
            } else {
                format!(r"Find \({expr_tex}\). Write your answer with denominator \({target}\).")
            }
        }
    };

    let mut solution = Vec::with_capacity(steps.len());
    for (idx, step) in steps.iter().enumerate() {
        let is_last = idx + 1 == steps.len();
        let out_tex = if is_last {
            "{}".to_string()
        } else {
            step.output.format_latex().map_err(|e| e.to_string())?
        };
        let rule_text = match step.rule {
            "add_like_fractions" => say(
                es,
                "Add the numerators and keep the common denominator.",
                "Suma los numeradores y conserva el denominador común.",
            )
            .to_string(),
            "simplest" => {
                if task.form == FractionForm::Whole {
                    say(
                        es,
                        "Simplify the fraction to a whole number.",
                        "Simplifica la fracción a un número entero.",
                    )
                    .to_string()
                } else {
                    say(
                        es,
                        "Write the fraction in lowest terms.",
                        "Escribe la fracción en su forma más simple.",
                    )
                    .to_string()
                }
            }
            "mixed" => say(
                es,
                "Rewrite the improper fraction as a mixed number.",
                "Reescribe la fracción impropia como un número mixto.",
            )
            .to_string(),
            "over" => {
                let d = step.target_den.ok_or("missing target denominator")?;
                match den_scale.unwrap_or(DenScale::ScaleUp) {
                    DenScale::ScaleUp => {
                        if es {
                            format!(r"Multiplica el numerador y el denominador por el mismo entero para obtener denominador \({d}\).")
                        } else {
                            format!(r"Multiply the numerator and denominator by the same whole number to reach denominator \({d}\).")
                        }
                    }
                    DenScale::Reduce => {
                        if es {
                            format!(r"Divide el numerador y el denominador entre el mismo entero para obtener denominador \({d}\).")
                        } else {
                            format!(r"Divide the numerator and denominator by the same whole number to reach denominator \({d}\).")
                        }
                    }
                    DenScale::SimplifyThenScale => {
                        if es {
                            format!(r"Simplifica primero la fracción y luego escala a una fracción equivalente con denominador \({d}\).")
                        } else {
                            format!(r"Simplify the fraction first, then scale to an equivalent fraction with denominator \({d}\).")
                        }
                    }
                    DenScale::Same => {
                        if es {
                            format!(r"Conserva el denominador \({d}\).")
                        } else {
                            format!(r"Keep denominator \({d}\).")
                        }
                    }
                }
            }
            _ => return Err("unexpected verified step rule".into()),
        };
        solution.push(format!(r"{rule_text} \({} = {out_tex}\).", step.input_tex));
    }

    let hint_form = match task.form {
        FractionForm::Unreduced => say(
            es,
            "Keep the same denominator after adding the numerators.",
            "Conserva el mismo denominador después de sumar los numeradores.",
        )
        .to_string(),
        FractionForm::Reduced => {
            if reducible {
                say(
                    es,
                    "Divide the numerator and denominator by their greatest common factor.",
                    "Divide el numerador y el denominador entre su máximo común divisor.",
                )
                .to_string()
            } else {
                say(
                    es,
                    "Check whether the numerator and denominator share a factor greater than 1; if not, the fraction is already in lowest terms.",
                    "Comprueba si el numerador y el denominador comparten un factor mayor que 1; si no, la fracción ya está en su forma más simple.",
                )
                .to_string()
            }
        }
        FractionForm::Mixed => say(
            es,
            "Find how many whole groups fit in the numerator and what remainder is left over.",
            "Halla cuántos enteros caben en el numerador y qué residuo queda.",
        )
        .to_string(),
        FractionForm::Whole => {
            if den.is_one() {
                say(
                    es,
                    "A fraction with denominator 1 is already that whole number.",
                    "Una fracción con denominador 1 ya es ese número entero.",
                )
                .to_string()
            } else {
                say(
                    es,
                    "Divide the numerator by the denominator to find the exact whole number.",
                    "Divide el numerador entre el denominador para hallar el número entero exacto.",
                )
                .to_string()
            }
        }
        FractionForm::Denominator => {
            let target = task.denominator.ok_or("missing target denominator")?;
            match den_scale.unwrap_or(DenScale::ScaleUp) {
                DenScale::Same => {
                    if es {
                        format!("La suma ya tiene denominador {target}, así que conserva ese denominador.")
                    } else {
                        format!("The sum already has denominator {target}, so keep that denominator.")
                    }
                }
                DenScale::ScaleUp => {
                    if es {
                        format!("Multiplica el numerador y el denominador por el mismo entero para llegar al denominador {target}.")
                    } else {
                        format!("Multiply the numerator and denominator by the same whole number to reach denominator {target}.")
                    }
                }
                DenScale::Reduce => {
                    if es {
                        format!("Divide el numerador y el denominador entre el mismo entero para llegar al denominador {target}.")
                    } else {
                        format!("Divide the numerator and denominator by the same whole number to reach denominator {target}.")
                    }
                }
                DenScale::SimplifyThenScale => {
                    if es {
                        format!("Simplifica primero la suma y luego multiplica el numerador y el denominador por el mismo entero para llegar al denominador {target}.")
                    } else {
                        format!("Simplify the sum first, then multiply its numerator and denominator by the same whole number to reach denominator {target}.")
                    }
                }
            }
        }
    };
    let hints = [
        say(
            es,
            "Check whether both fractions have the same denominator.",
            "Comprueba si ambas fracciones tienen el mismo denominador.",
        )
        .to_string(),
        say(
            es,
            "Add the numerators and keep the common denominator.",
            "Suma los numeradores y conserva el denominador común.",
        )
        .to_string(),
        hint_form,
    ];
    let work = if steps.len() == 1 {
        say(
            es,
            "Show the like-fraction sum with the common denominator.",
            "Muestra la suma de fracciones con el denominador común.",
        )
    } else {
        say(
            es,
            "Show the like-fraction sum first, then rewrite it in the requested form.",
            "Muestra primero la suma con el denominador común y luego escríbela en la forma pedida.",
        )
    };

    f["text"][lang] = json!(text);
    f["hints"][lang] = json!(hints);
    f["solution"][lang] = json!(solution);
    f["work"][lang] = json!(work);
    Ok(())
}

pub fn check(
    id: &str,
    task: &Lesson,
    given: Option<&Json>,
    raw: &Json,
    langs: &[String],
) -> Result<ItemCheckResult, String> {
    let given_json = given.ok_or("add_like_fractions requires a given table")?;
    let given_map = given_json
        .as_object()
        .ok_or("add_like_fractions requires given to be a table")?;

    let left_num = read_exact_int(given_map, &task.left[0])?;
    let left_den = read_exact_int(given_map, &task.left[1])?;
    let right_num = read_exact_int(given_map, &task.right[0])?;
    let right_den = read_exact_int(given_map, &task.right[1])?;

    if left_num.is_negative() || right_num.is_negative() {
        return Err("add_like_fractions requires nonnegative whole numerators".into());
    }
    if left_den <= Rational::zero() || right_den <= Rational::zero() {
        return Err("add_like_fractions requires positive whole denominators".into());
    }
    if left_den != right_den {
        return Err("add_like_fractions requires equal denominators".into());
    }
    if left_num.bits() > math_engine_core::MAX_BITS
        || right_num.bits() > math_engine_core::MAX_BITS
        || left_den.bits() > math_engine_core::MAX_BITS
    {
        return Err("fraction operands exceed supported size".into());
    }
    let den = left_den;
    let sum_top = left_num.clone() + right_num.clone();
    if sum_top.bits() > math_engine_core::MAX_BITS {
        return Err("fraction sum exceeds supported size".into());
    }
    let exact_sum = sum_top.checked_div(&den).map_err(|e| e.to_string())?;
    let sum_gcd = sum_top.gcd_int(&den).map_err(|e| e.to_string())?;
    let target_den_r = match (task.form, task.denominator) {
        (FractionForm::Denominator, Some(d)) if d >= 1 => {
            Some(Rational::parse(&d.to_string()).map_err(|e| e.to_string())?)
        }
        (FractionForm::Denominator, _) => {
            return Err("denominator form requires denominator >= 1".into());
        }
        (_, Some(_)) => {
            return Err("denominator is only allowed when form is \"denominator\"".into());
        }
        (_, None) => None,
    };

    // Enforce form policy on the caller-owned task before evaluating any proposal.
    match task.form {
        FractionForm::Mixed => {
            if sum_top <= den || exact_sum.is_integer() {
                return Err(
                    "mixed form requires a sum with a nonzero whole part and a proper nonzero remainder"
                        .into(),
                );
            }
        }
        FractionForm::Whole => {
            if !exact_sum.is_integer() {
                return Err("whole form requires the sum to be an exact whole number".into());
            }
        }
        FractionForm::Denominator => {
            let t = target_den_r.as_ref().unwrap();
            if sum_top.bits().saturating_add(t.bits()) > math_engine_core::MAX_BITS {
                return Err("target denominator scaling exceeds supported size".into());
            }
            let scaled = (sum_top.clone() * t.clone())
                .checked_div(&den)
                .map_err(|e| e.to_string())?;
            if !scaled.is_integer() {
                return Err(
                    "requested denominator must yield a whole numerator for this sum".into(),
                );
            }
        }
        FractionForm::Unreduced | FractionForm::Reduced => {}
    }

    // Proposal selection.
    let code = match &task.proposal {
        Some(p) if p.trim().is_empty() => {
            return Err("proposed calculation cannot be empty".into());
        }
        Some(p) => p.clone(),
        None if task.strict => {
            return Err("strict mode requires a proposed DSL calculation".into());
        }
        None => canonical_dsl(task, &sum_top, &den)?,
    };

    // Evaluate with opt-in typed work tracing.
    let outcome =
        math_engine_dsl::run_traced(&code, None, Some(given_json)).map_err(|e| e.to_string())?;
    let work = outcome
        .work
        .as_ref()
        .ok_or("missing typed work trace for proposed calculation")?;
    if work.used_keep {
        return Err("verified fraction steps cannot use keep(...)".into());
    }
    let root = work
        .root
        .ok_or("proposed calculation must produce a traceable fraction result")?;
    let reachable = work.reachable(root);
    for binding in &work.bindings {
        if !binding.read || !reachable.contains(&binding.node) {
            return Err("proposed calculation contains dead or unused work".into());
        }
    }

    // A direct field or an alias of the given table is valid. A computed table
    // must not regain direct-given status just because it returns the same JSON.
    for &id in &reachable {
        if let Some(WorkOp::Given { source: Some(source), .. }) = work.get(id) {
            if !matches!(work.get(*source), Some(WorkOp::GivenRoot)) {
                return Err("fraction operands require direct given fields".into());
            }
        }
    }

    // Walk rewrite chain from root back to AddLikeFractions.
    let mut rewrites_rev: Vec<(RewriteKind, Option<NodeId>, Writing)> = Vec::new();
    let mut cursor = root;
    let (add_left, add_right, add_result) = loop {
        match work.get(cursor) {
            Some(WorkOp::Rewrite {
                input,
                kind,
                arg,
                result,
            }) => {
                rewrites_rev.push((kind.clone(), *arg, result.clone()));
                cursor = *input;
            }
            Some(WorkOp::AddLikeFractions {
                left,
                right,
                result,
            }) => {
                break (*left, *right, result.clone());
            }
            Some(_) => {
                return Err(
                    "proposed calculation must return the like-fraction sum followed only by allowed rewrites"
                        .into(),
                );
            }
            None => return Err("broken typed work trace".into()),
        }
    };
    rewrites_rev.reverse();
    let rewrites = rewrites_rev;

    // Validate AddLikeFractions operands against the caller-owned task givens.
    let (ln, ld, lv, ldv, lw) = extract_given_pair(work, add_left, "left")?;
    let (rn, rd, rv, rdv, rw) = extract_given_pair(work, add_right, "right")?;

    let exact_order = [ln.as_str(), ld.as_str()]
        == [task.left[0].as_str(), task.left[1].as_str()]
        && [rn.as_str(), rd.as_str()] == [task.right[0].as_str(), task.right[1].as_str()];
    let swapped_order = task.commute
        && [ln.as_str(), ld.as_str()] == [task.right[0].as_str(), task.right[1].as_str()]
        && [rn.as_str(), rd.as_str()] == [task.left[0].as_str(), task.left[1].as_str()];

    let (expected_lv, expected_rv) = if exact_order {
        (&left_num, &right_num)
    } else if swapped_order {
        (&right_num, &left_num)
    } else {
        return Err(
            "proposed operands must reference the assigned given fields in an allowed order".into(),
        );
    };
    if lv != *expected_lv || ldv != den || rv != *expected_rv || rdv != den {
        return Err("traced given values disagree with the assigned task".into());
    }
    let expected_lw = Writing::Fraction {
        negative: false,
        whole: None,
        top: expected_lv.clone(),
        bottom: den.clone(),
    };
    let expected_rw = Writing::Fraction {
        negative: false,
        whole: None,
        top: expected_rv.clone(),
        bottom: den.clone(),
    };
    if lw != expected_lw || rw != expected_rw {
        return Err("traced fraction operands disagree with the assigned task".into());
    }
    let expected_sum_w = Writing::Fraction {
        negative: false,
        whole: None,
        top: sum_top.clone(),
        bottom: den.clone(),
    };
    if add_result != expected_sum_w {
        return Err("first sum must preserve the unreduced common denominator".into());
    }

    let lhs_q = expected_lv.checked_div(&den).map_err(|e| e.to_string())?;
    let rhs_q = expected_rv.checked_div(&den).map_err(|e| e.to_string())?;
    if !check_sum(&lhs_q.to_ratio(), &rhs_q.to_ratio(), &exact_sum.to_ratio()) {
        return Err("like-fraction sum failed exact arithmetic verification".into());
    }

    // Validate rewrite chain against requested form with zero identity detours or no-ops.
    let mut check_prev = add_result.clone();
    for (_, _, out_w) in &rewrites {
        if out_w == &check_prev {
            return Err("rewrite step does not change the fraction; omit no-op rewrites".into());
        }
        check_prev = out_w.clone();
    }
    let final_writing = rewrites
        .last()
        .map(|(_, _, w)| w.clone())
        .unwrap_or_else(|| add_result.clone());
    let kinds: Vec<&RewriteKind> = rewrites.iter().map(|(k, _, _)| k).collect();
    let reducible = sum_gcd > Rational::one();

    match task.form {
        FractionForm::Unreduced => {
            if !kinds.is_empty() {
                return Err("unreduced form must return the direct like-fraction sum without rewrites".into());
            }
        }
        FractionForm::Reduced => {
            let ok_chain = if reducible {
                matches!(kinds.as_slice(), [RewriteKind::Simplest])
            } else {
                kinds.is_empty()
            };
            if !ok_chain {
                return Err(if reducible {
                    "reduced form requires exactly one .simplest() rewrite after adding".into()
                } else {
                    "sum is already in lowest terms; return the direct sum without .simplest()".into()
                });
            }
            let exp_top = sum_top.checked_div(&sum_gcd).map_err(|e| e.to_string())?;
            let exp_den = den.checked_div(&sum_gcd).map_err(|e| e.to_string())?;
            let expected = Writing::Fraction {
                negative: false,
                whole: None,
                top: exp_top,
                bottom: exp_den,
            };
            if final_writing != expected {
                return Err("reduced result is not in lowest terms".into());
            }
        }
        FractionForm::Mixed => {
            let ok_chain = if reducible {
                matches!(
                    kinds.as_slice(),
                    [RewriteKind::Mixed]
                        | [RewriteKind::Mixed, RewriteKind::Simplest]
                        | [RewriteKind::Simplest, RewriteKind::Mixed]
                )
            } else {
                matches!(kinds.as_slice(), [RewriteKind::Mixed])
            };
            if !ok_chain {
                return Err("mixed form requires a direct .mixed() rewrite (with optional .simplest() only when reducible)".into());
            }
            let Writing::Fraction {
                negative: false,
                whole: Some(w),
                top: r,
                bottom: d,
            } = &final_writing
            else {
                return Err("mixed form must produce a mixed number".into());
            };
            if w <= &Rational::zero() || r <= &Rational::zero() || r >= d {
                return Err(
                    "mixed form requires a nonzero whole part and a proper nonzero remainder"
                        .into(),
                );
            }
            let final_q = final_writing.rational_value().map_err(|e| e.to_string())?;
            if !check_equiv(&final_q.to_ratio(), &exact_sum.to_ratio()) {
                return Err("mixed number disagrees with the exact sum".into());
            }
        }
        FractionForm::Whole => {
            let ok_chain = if den.is_one() {
                kinds.is_empty()
            } else {
                matches!(kinds.as_slice(), [RewriteKind::Simplest])
            };
            if !ok_chain {
                return Err(if den.is_one() {
                    "sum already has denominator 1; return the direct sum without .simplest() or .mixed()".into()
                } else {
                    "whole form requires one .simplest() rewrite after adding (never .mixed())".into()
                });
            }
            let final_q = final_writing.rational_value().map_err(|e| e.to_string())?;
            if !final_q.is_integer() || final_q != exact_sum {
                return Err("whole form result disagrees with the exact whole number".into());
            }
        }
        FractionForm::Denominator => {
            let target_r = target_den_r.as_ref().unwrap();
            if *target_r == den {
                if !kinds.is_empty() {
                    return Err("target denominator already matches the sum; omit identity .over(...) rewrite".into());
                }
            } else {
                if !matches!(kinds.as_slice(), [RewriteKind::Over]) {
                    return Err("denominator form requires exactly one .over(k) rewrite after adding".into());
                }
                let Some(arg_id) = rewrites[0].1 else {
                    return Err("missing target denominator argument in .over(...)".into());
                };
                let Some(WorkOp::Literal {
                    value: Value::Rational(arg_val),
                }) = work.get(arg_id)
                else {
                    return Err(".over(...) argument must be the exact literal target denominator".into());
                };
                if arg_val != target_r {
                    return Err(".over(...) argument does not match the requested denominator".into());
                }
                let Writing::Fraction {
                    negative: false,
                    whole: None,
                    top: _,
                    bottom,
                } = &final_writing
                else {
                    return Err("denominator form must produce a fraction without a whole part".into());
                };
                if bottom != target_r {
                    return Err("final denominator does not match the requested denominator".into());
                }
                let final_q = final_writing.rational_value().map_err(|e| e.to_string())?;
                if !check_equiv(&final_q.to_ratio(), &exact_sum.to_ratio()) {
                    return Err("rewritten fraction disagrees with the exact sum".into());
                }
            }
        }
    }

    // Build verified steps strictly from accepted WorkGraph nodes.
    let mut verified_steps = vec![VerifiedStep {
        rule: "add_like_fractions",
        input_tex: format!(
            "{} + {}",
            lw.format_latex().map_err(|e| e.to_string())?,
            rw.format_latex().map_err(|e| e.to_string())?
        ),
        output: add_result.clone(),
        target_den: None,
    }];
    let mut prev_w = add_result.clone();
    for (kind, _, out_w) in &rewrites {
        let (rule, target_den) = match kind {
            RewriteKind::Simplest => ("simplest", None),
            RewriteKind::Mixed => ("mixed", None),
            RewriteKind::Over => ("over", task.denominator),
            RewriteKind::Improper => return Err("unexpected .improper() rewrite".into()),
        };
        verified_steps.push(VerifiedStep {
            rule,
            input_tex: prev_w.format_latex().map_err(|e| e.to_string())?,
            output: out_w.clone(),
            target_den,
        });
        prev_w = out_w.clone();
    }

    // Determine final answer value, ShowAs, and typed Response contract.
    let (final_value, show_as, response): (Value, ShowAs, Option<Response>) = match task.form {
        FractionForm::Mixed => (
            Value::Written(final_writing.clone()),
            ShowAs::Mixed,
            Some(Response::Mixed {}),
        ),
        FractionForm::Whole => (
            Value::Rational(exact_sum.clone()),
            ShowAs::Integer,
            Some(Response::Integer {}),
        ),
        FractionForm::Reduced => {
            if exact_sum.is_integer() {
                (
                    Value::Rational(exact_sum.clone()),
                    ShowAs::Integer,
                    Some(Response::Integer {}),
                )
            } else {
                (
                    Value::Written(final_writing.clone()),
                    ShowAs::Fraction,
                    Some(Response::Fraction {
                        denominator: None,
                        simplified: Some(true),
                    }),
                )
            }
        }
        FractionForm::Unreduced => {
            let d = exact_u64_response_den(&den)?;
            (
                Value::Written(final_writing.clone()),
                ShowAs::Fraction,
                Some(Response::Fraction {
                    denominator: Some(d),
                    simplified: None,
                }),
            )
        }
        FractionForm::Denominator => {
            let d = task.denominator.unwrap();
            if d == 0 || d > EXACT_MOST {
                return Err("denominator exceeds exact response limit".into());
            }
            (
                Value::Written(final_writing.clone()),
                ShowAs::Fraction,
                Some(Response::Fraction {
                    denominator: Some(d),
                    simplified: None,
                }),
            )
        }
    };

    let answer_str = final_value.to_string();
    let mut f = json!({
        "check": code,
        "answer": answer_str,
        "show_as": show_as,
        "given": given_json,
    });
    if let Some(resp) = response {
        f["response"] = serde_json::to_value(resp).map_err(|e| e.to_string())?;
    }
    for lang in langs {
        teach(&mut f, task, &verified_steps, &den, reducible, lang)?;
    }

    let step_records: Vec<Json> = verified_steps
        .iter()
        .enumerate()
        .map(|(i, s)| {
            if i == 0 {
                json!({
                    "rule": s.rule,
                    "inputs": [lw.to_string(), rw.to_string()],
                    "result": s.output.to_string(),
                })
            } else {
                let input_str = verified_steps[i - 1].output.to_string();
                json!({
                    "rule": s.rule,
                    "inputs": [input_str],
                    "result": s.output.to_string(),
                })
            }
        })
        .collect();
    let derivation = json!({
        "operation": "add_like_fractions",
        "task": {
            "left": task.left,
            "right": task.right,
            "form": task.form,
            "denominator": task.denominator,
            "commute": task.commute,
            "strict": task.strict,
        },
        "steps": step_records,
        "answer": answer_str,
    });
    crate::generated::checked(id, raw, f, final_value, derivation)
}
