//! A checked, exact set of real roots with a sign argument and substitution.
use crate::verify::ItemCheckResult;
use math_engine_core::{power, Value};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value as Json};

const CODE: &str = "MA.8.AR.2.3";

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Lesson {
    pub statement: String,
    pub variable: Option<char>,
    pub domain: Option<String>,
    pub benchmark: Option<String>,
}

// The target fits in u32. For a cube this takes at most 1,625 trial bases.
// Use the solver's own exact value for the right end of the explanation.
fn extraction(target: i64, degree: u8, root: &Value, es: bool) -> Result<Option<String>, String> {
    if root.as_rational().is_some() || target == 0 {
        return Ok(None);
    }
    let (outside, inside) = if degree == 2 {
        math_engine_core::simplify_radicand(target.unsigned_abs())
    } else {
        let (mut factor, mut rest, mut base) = (1, target.unsigned_abs(), 2u64);
        while base.pow(3) <= rest {
            let cube = base.pow(3);
            while rest % cube == 0 {
                rest /= cube;
                factor *= base;
            }
            base += 1;
        }
        (factor, rest)
    };
    if outside == 1 {
        return Ok(None);
    }
    let (reason, radical) = match (es, degree) {
        (false, 2) => ("Factor out a perfect square.", r"\sqrt"),
        (true, 2) => ("Separa un factor que sea un cuadrado perfecto.", r"\sqrt"),
        (false, _) => ("Factor out a perfect cube.", r"\sqrt[3]"),
        (true, _) => ("Separa un factor que sea un cubo perfecto.", r"\sqrt[3]"),
    };
    let base = if target < 0 {
        format!("(-{outside})")
    } else {
        outside.to_string()
    };
    let result = root.to_latex(None).ok_or("cannot display an exact root")?;
    Ok(Some(format!(
        r"{reason} \({target} = {base}^{degree} \cdot {inside}\). \({radical}{{{target}}} = {result}\)."
    )))
}

fn teach(f: &mut Json, p: &power::Solution, lang: &str) -> Result<(), String> {
    let es = match lang {
        "en" => false,
        "es" => true,
        _ => return Err("power_roots lessons support en and es".into()),
    };
    let (x, n, k) = (p.variable, p.exponent, p.target);
    let show = |s: String| format!(r"\({s}\)");
    let original = if p.variable_on_right {
        format!("{k} = {x}^{n}")
    } else {
        format!("{x}^{n} = {k}")
    };
    let statement = show(original);
    f["text"][lang] = if es {
        json!(format!(
            "Resuelve {statement}. Escribe cada solución real exacta una sola vez."
        ))
    } else {
        json!(format!(
            "Solve {statement}. List each exact real solution once."
        ))
    };
    let (inverse, signs, why) = match (n, k, es) {
        (_, 0, false) => (
            "Which number raised to this power gives zero?",
            "Do opposite signs give different values at zero?",
            "Every nonzero number has a nonzero power. Zero is the only solution.",
        ),
        (_, 0, true) => (
            "¿Qué número elevado a esta potencia da cero?",
            "¿Cambiar el signo de cero da otro número?",
            "Una potencia de un número distinto de cero nunca da cero. La única solución es cero.",
        ),
        (2, _, false) => (
            "What is the nonnegative square root?",
            "What happens when you square its opposite?",
            "The square root gives the distance from zero. The two numbers at that distance have the same square.",
        ),
        (2, _, true) => (
            "¿Cuál es la raíz cuadrada no negativa?",
            "¿Qué sucede si elevas al cuadrado su opuesto?",
            "La raíz cuadrada da la distancia al cero. Los dos números a esa distancia tienen el mismo cuadrado.",
        ),
        (_, _, false) => (
            "What operation undoes cubing?",
            "Which sign must a real cube root have?",
            "Cubing preserves the sign and is strictly increasing. There is only one real cube root.",
        ),
        (_, _, true) => (
            "¿Qué operación deshace elevar al cubo?",
            "¿Qué signo debe tener la raíz cúbica real?",
            "Elevar al cubo conserva el signo y es una operación estrictamente creciente. Solo hay una raíz cúbica real.",
        ),
    };
    let check = if es {
        "Sustituye cada valor en la ecuación."
    } else {
        "Substitute each value into the equation."
    };
    f["hints"][lang] = json!([inverse, signs, check]);
    f["work"][lang] = json!(if es {
        "Explica cuántas soluciones hay y comprueba cada una."
    } else {
        "Explain how many solutions there are and check each one."
    });
    let Value::Set(values) = &p.answer else {
        return Err("expected a set of roots".into());
    };
    let actual = values.last().ok_or("missing root")?;
    let mut equation = if n == 2 {
        format!(r"|{x}| = \sqrt{{{k}}}")
    } else {
        format!(r"{x} = \sqrt[3]{{{k}}}")
    };
    if actual.as_rational().is_some() {
        equation.push_str(&format!(" = {actual}"));
    }
    let checks: Vec<String> = values
        .iter()
        .map(|v| {
            let value = v.to_latex(None).ok_or("cannot display an exact root")?;
            Ok(show(format!("({value})^{n} = {k}")))
        })
        .collect::<Result<_, String>>()?;
    let rule = if k == 0 {
        if es {
            "Busca la raíz de cero."
        } else {
            "Find the root of zero."
        }
    } else if n == 2 {
        if es {
            "Toma la raíz cuadrada de ambos lados para hallar el valor absoluto."
        } else {
            "Take the square root of both sides to find the absolute value."
        }
    } else if es {
        "Toma la raíz cúbica."
    } else {
        "Take the cube root."
    };
    let conclusion = match (es, values.len()) {
        (false, 1) => "The only real solution is",
        (false, _) => "The real solutions are",
        (true, 1) => "La única solución real es",
        (true, _) => "Las soluciones reales son",
    };
    let mut lines = vec![format!("{rule} {}.", show(equation))];
    lines.extend(extraction(k, n, actual, es)?);
    lines.push(why.to_string());
    lines.push(format!(
        "{check} {}.",
        checks.join(if es { " y " } else { " and " })
    ));
    lines.push(format!("{conclusion} {{}}."));
    f["solution"][lang] = json!(lines);
    Ok(())
}

pub fn check(
    id: &str,
    task: &Lesson,
    raw: &Json,
    langs: &[String],
    benchmarks: Option<&[String]>,
    positive: &std::collections::BTreeSet<char>,
) -> Result<ItemCheckResult, String> {
    let p = power::solve(&task.statement).map_err(|e| e.to_string())?;
    if task.benchmark.as_ref().is_some_and(|b| b != CODE)
        || benchmarks.is_some_and(|list| !list.iter().any(|b| b == CODE))
        || task.domain.as_deref().is_some_and(|s| s != "real")
        || positive.contains(&p.variable)
        || task.variable.is_some_and(|x| x != p.variable)
    {
        return Err(format!(
            "the original statement requires {CODE} with {} real",
            p.variable
        ));
    }
    let dsl = format!("power_roots({})", json!(task.statement));
    let answer = math_engine_dsl::run(&dsl, None, None)
        .map_err(|e| e.to_string())?
        .value;
    if answer != p.answer {
        return Err("the root set disagrees with the original task".into());
    }
    let mut f = json!({"check":dsl, "answer":answer.format_as(None).map_err(|e| e.to_string())?,
                      "show_as":"math","response":{"kind":"set"}});
    for lang in langs {
        teach(&mut f, &p, lang)?;
    }
    let facts = json!({"input":task.statement, "variable":p.variable, "benchmark":CODE,
        "exponent":p.exponent, "target":p.target, "answer":p.answer});
    crate::generated::checked(id, raw, f, answer, facts)
}
