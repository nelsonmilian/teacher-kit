//! Turn one fixed linear assignment into a lesson. An optional proposed
//! route can change the explanation, never the task or its solution set.
use crate::verify::{local_marks_in, ItemCheckResult};
use math_engine_core::linear::{
    derive, derive_with_reader, Derivation, Derived, Family, Line, Outcome, Rule, Step,
};
use math_engine_core::{NumberMarks, Rational};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value as Json};

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Prompt {
    #[default]
    Symbols,
    Words,
    Tickets,
    Temperature,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Lesson {
    pub statement: String,
    pub variable: Option<char>,
    pub domain: Option<String>,
    #[serde(default)]
    pub prompt: Prompt,
    #[serde(default)]
    pub graph: bool,
    #[serde(default)]
    pub require_steps: bool,
    pub steps: Option<Vec<Step>>,
}

fn math(s: &str, marks: Option<&NumberMarks>) -> String {
    let body = local_marks_in(s, marks, true);
    format!(
        "\\({}\\)",
        body.replace('*', "\\cdot ")
            .replace("<=", "\\le ")
            .replace(">=", "\\ge ")
    )
}

fn line(row: &Line, marks: Option<&NumberMarks>) -> String {
    math(&row.join(" "), marks)
}

fn checked_bound(answer: &math_engine_core::Value) -> Option<String> {
    match answer {
        math_engine_core::Value::Comparison(c) => Some(c.right.format(false)),
        _ => None,
    }
}

fn say<'a>(es: bool, en: &'a str, spanish: &'a str) -> &'a str {
    if es {
        spanish
    } else {
        en
    }
}

// The words describe the original grouping. Read the inverse operations in
// reverse, even when the proposed solution follows another route.
fn oriented(d: &Derivation) -> (&Line, &[Step]) {
    match d.steps.split_first() {
        Some((s, rest)) if s.rule == Rule::Swap => (&s.after, rest),
        _ => (&d.input, &d.steps),
    }
}

fn words(d: &Derivation, es: bool, marks: Option<&NumberMarks>) -> String {
    let (row, steps) = oriented(d);
    let mut value = math(&d.variable.to_string(), marks);
    let mut sentences = vec![];
    for step in steps.iter().rev() {
        let n = math(step.operand.as_deref().unwrap_or(""), marks);
        let sentence = match (step.rule, es) {
            (Rule::Divide, false) => format!("Multiply {value} by {n}."),
            (Rule::Divide, true) => format!("Multiplica {value} por {n}."),
            (Rule::Multiply, false) => format!("Divide {value} by {n}."),
            (Rule::Multiply, true) => format!("Divide {value} entre {n}."),
            (Rule::Subtract, false) => format!("Add {n} to {value}."),
            (Rule::Subtract, true) => format!("Suma {n} a {value}."),
            (Rule::Add, false) => format!("Subtract {n} from {value}."),
            (Rule::Add, true) => format!("Resta {n} de {value}."),
            (Rule::SubtractFrom, false) => format!("Subtract {value} from {n}."),
            (Rule::SubtractFrom, true) => format!("Resta {value} de {n}."),
            (Rule::Swap | Rule::Simplify | Rule::SubtractTerm, _) => unreachable!(),
        };
        sentences.push(sentence);
        value = say(es, "the result", "el resultado").into();
    }
    let (rel, name) = match row[1].as_str() {
        "<" => (
            say(es, "less than", "menor que"),
            say(es, "inequality", "desigualdad"),
        ),
        "<=" => (
            say(es, "less than or equal to", "menor o igual que"),
            say(es, "inequality", "desigualdad"),
        ),
        ">" => (
            say(es, "greater than", "mayor que"),
            say(es, "inequality", "desigualdad"),
        ),
        ">=" => (
            say(es, "greater than or equal to", "mayor o igual que"),
            say(es, "inequality", "desigualdad"),
        ),
        _ => (
            say(es, "equal to", "igual a"),
            say(es, "equation", "ecuación"),
        ),
    };
    let other = math(&row[2], marks);
    sentences.push(if es {
        format!("El resultado final es {rel} {other}. Escribe la {name} y resuélvela.")
    } else {
        format!("The final result is {rel} {other}. Write the {name} and solve it.")
    });
    sentences.join(" ")
}

fn number(s: &str) -> Result<Rational, String> {
    // A grouped input literal retains its parentheses in the original row.
    let s = s
        .strip_prefix('(')
        .and_then(|t| t.strip_suffix(')'))
        .unwrap_or(s);
    Rational::parse(s).map_err(|e| e.to_string())
}

// Time before noon has a negative sign. A change to the hourly rate
// belongs inside the group, while the noon reading is a separate offset.
fn temperature(d: &Derivation, es: bool, marks: Option<&NumberMarks>) -> Result<(String, String), String> {
    let (row, steps) = oriented(d);
    let error = "temperature needs elapsed hours times a rate and a nonzero shift";
    let (scale, shift, grouped) = scale_shift(steps).ok_or(error)?;
    let time = number(scale.operand.as_deref().unwrap_or(""))?;
    let offset = number(shift.operand.as_deref().unwrap_or(""))?;
    let total = number(&row[2])?;
    if offset.is_zero() || time.abs() > Rational::from_i64(12) {
        return Err("use a nonzero shift and a time within 12 hours of noon".into());
    }
    let when = if time.is_negative() {
        say(es, "before noon", "antes del mediodía")
    } else {
        say(es, "after noon", "después del mediodía")
    };
    let hours = if time.abs().is_one() {
        say(es, "hour", "hora")
    } else {
        say(es, "hours", "horas")
    };
    let add = shift.rule == Rule::Subtract;
    let change = if add {
        say(es, "higher", "mayor")
    } else {
        say(es, "lower", "menor")
    };
    let start = if add { offset.clone() } else { -offset.clone() };
    let start = local_marks_in(&start.to_string(), marks, false);
    let total = local_marks_in(&total.to_string(), marks, false);
    let offset = local_marks_in(&offset.to_string(), marks, false);
    let duration = math(&time.abs().to_string(), marks);
    let x = math(&d.variable.to_string(), marks);
    let value = math(&steps[1].after[2], marks);
    let subject = if grouped {
        say(es, "forecast rate", "tasa prevista")
    } else {
        say(es, "rate", "tasa")
    };
    let situation = match (grouped,es) {
        (false, false) => format!("At noon it was {start} °C. At a time {duration} {hours} {when}, it was {total} °C. The temperature changed at a constant rate."),
        (false, true) => format!("Al mediodía la temperatura era de {start} °C. Una medición tomada {duration} {hours} {when} fue de {total} °C. La temperatura cambió a una tasa constante."),
        (true, false) => format!("The temperature changed at a constant rate, {offset} °C per hour {change} than forecast. The reading {duration} {hours} {when} minus the noon reading was {total} °C."),
        (true, true) => format!("La tasa de cambio de la temperatura fue constante y {offset} °C por hora {change} que la prevista. La lectura de {duration} {hours} {when} menos la lectura del mediodía fue de {total} °C."),
    };
    if es {
        Ok((format!("{situation} Escribe y resuelve una ecuación para hallar {x}, la {subject} en °C por hora."),
            format!("La {subject} era de {value} °C por hora.")))
    } else {
        Ok((
            format!(
                "{situation} Write and solve an equation for {x}, the {subject} in °C per hour."
            ),
            format!("The {subject} was {value} °C per hour."),
        ))
    }
}

fn scale_shift(steps: &[Step]) -> Option<(&Step, &Step, bool)> {
    let (scale, shift, grouped) = match steps {
        [s, t] if s.rule == Rule::Divide => (s, t, true),
        [s, t] if t.rule == Rule::Divide => (t, s, false),
        _ => return None,
    };
    matches!(shift.rule, Rule::Add | Rule::Subtract).then_some((scale, shift, grouped))
}

fn tickets(d: &Derivation, es: bool, marks: Option<&NumberMarks>) -> Result<(String, String), String> {
    let (row, steps) = oriented(d);
    let error = "tickets needs a whole number of tickets (2 to 100), a fee or discount, a positive total and a positive ticket price, all exact to the cent";
    let (scale, shift, each) = scale_shift(steps).ok_or(error)?;
    let count = number(scale.operand.as_deref().unwrap_or(""))?;
    let fee = number(shift.operand.as_deref().unwrap_or(""))?;
    let total = number(&row[2])?;
    let price = number(&steps[1].after[2])?;
    if !count.is_integer()
        || count < Rational::from_i64(2)
        || count > Rational::from_i64(100)
        || fee <= Rational::zero()
        || total <= Rational::zero()
        || price <= Rational::zero()
    {
        return Err(error.into());
    }
    let money = |n: Rational| {
        n.format_money()
            .map(|s| local_marks_in(&s, marks, false))
            .map_err(|_| error.to_string())
    };
    let (fee, total, price) = (money(fee)?, money(total)?, money(price)?);
    let x = math(&d.variable.to_string(), marks);
    let extra = shift.rule == Rule::Subtract;
    if es {
        let change = if extra {
            format!("un cargo de {fee}")
        } else {
            format!("un descuento de {fee}")
        };
        let which = if each {
            "a cada entrada"
        } else {
            "una sola vez al pedido"
        };
        Ok((format!("Un grupo pagó {total} por {count} entradas del mismo precio. Se aplicó {change} {which}. Escribe y resuelve una ecuación para hallar {x}, el precio de una entrada en dólares antes del ajuste."),
            format!("Cada entrada costaba {price} antes del ajuste.")))
    } else {
        let change = if extra {
            format!("a {fee} fee")
        } else {
            format!("a {fee} discount")
        };
        let which = if each {
            "to each ticket"
        } else {
            "to the whole order"
        };
        Ok((format!("A group paid {total} for {count} equally priced tickets. The seller applied {} {which}. Write and solve an equation for {x}, the price of one ticket in dollars before the adjustment.",
            if each {change} else {change.replacen("a ", "one ", 1)}),
            format!("One ticket cost {price} before the adjustment.")))
    }
}

fn reason(step: &Step, variable: char, es: bool, marks: Option<&NumberMarks>) -> String {
    let raw = step.operand.as_deref().unwrap_or("");
    let n = math(raw, marks);
    let mut action = match (step.rule, es) {
        (Rule::Simplify, _) => say(
            es,
            "Distribute if needed and combine like terms.",
            "Distribuye si es necesario y combina términos semejantes.",
        )
        .to_owned(),
        (Rule::SubtractTerm, _) => {
            let term = match raw {
                "1" => variable.to_string(),
                "-1" => format!("-{variable}"),
                _ if raw.contains('/') => format!("({raw}){variable}"),
                _ => format!("{raw}{variable}"),
            };
            let term = math(&term, marks);
            if es {
                format!("Resta {term} de ambos lados.")
            } else {
                format!("Subtract {term} from both sides.")
            }
        }
        (Rule::Swap, false) => "Exchange the two sides.".to_owned(),
        (Rule::Swap, true) => "Intercambia los dos lados.".to_owned(),
        (Rule::Add, false) => format!("Add {n} to both sides."),
        (Rule::Add, true) => format!("Suma {n} a ambos lados."),
        (Rule::Subtract, false) => format!("Subtract {n} from both sides."),
        (Rule::Subtract, true) => format!("Resta {n} de ambos lados."),
        (Rule::SubtractFrom, false) => format!("Subtract each side from {n}."),
        (Rule::SubtractFrom, true) => format!("Resta cada lado de {n}."),
        (Rule::Multiply, false) => format!("Multiply both sides by {n}."),
        (Rule::Multiply, true) => format!("Multiplica ambos lados por {n}."),
        (Rule::Divide, false) => format!("Divide both sides by {n}."),
        (Rule::Divide, true) => format!("Divide ambos lados entre {n}."),
    };
    let why = if step.after[1] == "=" {
        match step.rule {
            Rule::Swap => say(es, " Equality works in either direction.", " La igualdad vale en ambos sentidos."),
            Rule::Add => say(es, " Adding the same amount keeps both sides equal.", " Sumar lo mismo mantiene la igualdad."),
            Rule::Simplify => say(es, " Each expression keeps its value.", " Cada expresión conserva su valor."),
            Rule::SubtractTerm => say(es, " For each value of the variable, we subtract the same amount on each side.", " Para cada valor de la variable, restamos la misma cantidad de ambos lados."),
            Rule::Subtract => say(es, " Subtracting the same amount keeps both sides equal.", " Restar lo mismo mantiene la igualdad."),
            Rule::SubtractFrom => say(es, " Taking equal amounts from the same number leaves equal differences.", " Restar cantidades iguales de un mismo número da diferencias iguales."),
            Rule::Multiply => say(es, " The same nonzero factor keeps both sides equal and lets us undo the step.", " Multiplicar por el mismo número distinto de cero conserva la igualdad y permite deshacer el paso."),
            Rule::Divide => say(es, " Dividing by the same nonzero number keeps both sides equal.", " Dividir por el mismo número distinto de cero conserva la igualdad."),
        }
    } else {
        match step.rule {
            Rule::Swap => say(
                es,
                " Reverse the sign so it still points to the smaller side.",
                " Invierte el signo para que siga apuntando al lado menor.",
            ),
            Rule::SubtractFrom => say(
                es,
                " This negates both sides before adding, so reverse the inequality.",
                " Al cambiar el signo de ambos lados antes de sumar, invierte la desigualdad.",
            ),
            Rule::Multiply | Rule::Divide if number(raw).is_ok_and(|q| q.is_negative()) => say(
                es,
                " The factor is negative, so reverse the inequality.",
                " El factor es negativo, así que invierte la desigualdad.",
            ),
            Rule::Multiply | Rule::Divide => say(
                es,
                " A positive factor keeps the order.",
                " Un factor positivo conserva el orden.",
            ),
            Rule::Add => say(
                es,
                " Adding the same amount keeps the order.",
                " Sumar lo mismo conserva el orden.",
            ),
            Rule::Simplify => "",
            Rule::Subtract | Rule::SubtractTerm => say(
                es,
                " Subtracting the same amount keeps the order.",
                " Restar lo mismo conserva el orden.",
            ),
        }
    };
    action.push_str(why);
    action
}

fn ray(shade: &Line, es: bool, marks: Option<&NumberMarks>) -> String {
    let at = math(&shade[0], marks);
    let closed = shade[2] == "closed";
    let left = shade[1] == "left";
    if es {
        format!(
            "Marca un punto {} en {at} porque el extremo {}. Sombrea hacia la {}.",
            if closed { "cerrado" } else { "abierto" },
            if closed { "se incluye" } else { "se excluye" },
            if left { "izquierda" } else { "derecha" }
        )
    } else {
        format!(
            "Use {} point at {at} because the endpoint is {}. Shade to the {}.",
            if closed { "a closed" } else { "an open" },
            if closed { "included" } else { "excluded" },
            if left { "left" } else { "right" }
        )
    }
}

fn teach(
    f: &mut Json,
    task: &Lesson,
    original: &Derivation,
    family: Family,
    d: &Derivation,
    lang: &str,
    marks: Option<&NumberMarks>,
) -> Result<(), String> {
    let es = match lang {
        "en" => false,
        "es" => true,
        _ => return Err("isolate lessons support en and es".into()),
    };
    let x = math(&d.variable.to_string(), marks);
    let model = line(&d.input, marks);
    // An equation with the unknown on both sides can hold for one number,
    // none or all of them. Its lesson asks which before it is solved.
    let balance = family.collects() && original.input[1] == "=";
    let collect = family.collects();
    let constant = d.outcome != Outcome::Isolated;
    let (mut text, interpretation) = match task.prompt {
        Prompt::Symbols if balance => (
            if es {
                format!("Resuelve {model}. Determina si hay una solución, ninguna o infinitas.")
            } else {
                format!("Solve {model}. Decide whether there is one solution, no solution or infinitely many.")
            },
            String::new(),
        ),
        Prompt::Symbols => (
            if es {
                format!("Resuelve {model}. Deja {x} sola.")
            } else {
                format!("Solve {model}. Leave {x} alone.")
            },
            String::new(),
        ),
        Prompt::Words => (words(original, es, marks), String::new()),
        Prompt::Tickets => tickets(original, es, marks)?,
        Prompt::Temperature => temperature(original, es, marks)?,
    };
    if task.graph {
        text.push_str(say(
            es,
            " Graph the solution on the number line.",
            " Representa la solución en la recta numérica.",
        ));
    }
    let mut solution = vec![];
    if task.prompt != Prompt::Symbols {
        solution.push(format!(
            "{} {model}.",
            say(es, "Write the model", "Escribe el modelo")
        ));
    }
    for (index, step) in d.steps.iter().enumerate() {
        let last = index + 1 == d.steps.len();
        let value = if last && !constant {
            "{}".into()
        } else {
            line(&step.after, marks)
        };
        solution.push(format!("{} {value}.", reason(step, d.variable, es, marks)));
    }
    if let Some(last) = solution.last_mut() {
        if !interpretation.is_empty() {
            last.push_str(&format!(" {interpretation}"));
        }
        if constant {
            let why = if d.outcome == Outcome::All {
                say(
                    es,
                    "The numerical equality is true, so every real number is a solution.",
                    "La igualdad numérica es verdadera, así que todo número real es solución.",
                )
            } else {
                say(
                    es,
                    "The numerical equality is false, so there is no solution.",
                    "La igualdad numérica es falsa. La ecuación queda sin solución.",
                )
            };
            last.push_str(&format!(" {why} {{}}."));
        } else if let Some(shade) = &d.shade {
            if task.graph {
                last.push_str(&format!(" {}", ray(shade, es, marks)));
            }
        } else {
            let answer = checked_bound(&d.answer)
                .unwrap_or_else(|| d.steps.last().unwrap().after[2].clone());
            let substitution = d
                .input
                .join(" ")
                .replace(d.variable, &format!("({answer})"));
            last.push_str(&format!(
                " {} {}.",
                say(es, "Check by substitution", "Comprueba sustituyendo"),
                math(&substitution, marks)
            ));
        }
    }
    if !(1..=8).contains(&solution.len()) {
        return Err("a lesson must fit in eight lines".into());
    }
    let work = if balance {
        say(
            es,
            "Show each operation and explain how many solutions there are.",
            "Muestra cada operación y explica cuántas soluciones hay.",
        )
    } else if d.shade.is_some() {
        say(
            es,
            "Show what you do to both sides and explain the sign.",
            "Muestra qué haces en ambos lados y explica el signo.",
        )
    } else {
        say(
            es,
            "Show each operation on both sides. Check by substitution.",
            "Muestra cada operación en ambos lados. Comprueba sustituyendo.",
        )
    };
    let first = if collect {
        say(
            es,
            "What are the variable terms on each side?",
            "¿Cuáles son los términos con la variable en cada lado?",
        )
    } else if task.prompt == Prompt::Symbols {
        say(
            es,
            "Which operation was applied last to the unknown?",
            "¿Qué operación se aplicó al final a la incógnita?",
        )
    } else {
        say(
            es,
            "Write the operations in order. What is being compared?",
            "Escribe las operaciones en orden. ¿Qué se compara?",
        )
    };
    let third = if balance {
        say(es, "If the variable cancels, is the remaining equality true? Otherwise check your answer by substitution.", "Si se cancela la variable, ¿es verdadera la igualdad que queda? Si no se cancela, comprueba sustituyendo tu respuesta.")
    } else if d.shade.is_some() {
        say(
            es,
            "Does the boundary belong to the solution? Test a number on each side.",
            "¿Se incluye el extremo? Prueba un número a cada lado.",
        )
    } else {
        say(
            es,
            "Replace the unknown in the original equation. Are the two sides equal?",
            "Sustituye la incógnita en la ecuación original. ¿Son iguales los dos lados?",
        )
    };
    let step = d
        .steps
        .iter()
        .find(|s| s.rule != Rule::Swap)
        .ok_or("the route must isolate the variable")?;
    f["text"][lang] = json!(text);
    f["hints"][lang] = json!([first, reason(step, d.variable, es, marks), third]);
    f["solution"][lang] = json!(solution);
    f["work"][lang] = json!(work);
    Ok(())
}

// A lesson is admitted for the math it can show, whatever standard it is for:
// the statement, the prompt that tells it and the ray it draws. The graph
// setting chooses whether a ray is drawn; it never decides admission.
pub fn check(
    id: &str,
    task: &Lesson,
    raw: &Json,
    langs: &[String],
    positive: &std::collections::BTreeSet<char>,
    numbers: Option<&Json>,
) -> Result<ItemCheckResult, String> {
    let Derived {
        derivation: original,
        reader: linear_reader,
        family,
    } = derive_with_reader(&task.statement, None).map_err(|e| e.to_string())?;
    if original.steps.iter().all(|s| s.rule == Rule::Swap) {
        return Err(
            "there is no step to teach: the unknown is alone already or cancels at once".into(),
        );
    }
    if family.collects() && task.prompt != Prompt::Symbols {
        return Err("use a symbolic statement when the unknown is on both sides or repeated".into());
    }
    if matches!(task.prompt, Prompt::Tickets | Prompt::Temperature) && original.shade.is_some() {
        return Err("the tickets and temperature prompts require an equation".into());
    }
    if task.domain.as_deref().is_some_and(|s| s != "real")
        || positive.contains(&original.variable)
        || task.variable.is_some_and(|x| x != original.variable)
    {
        return Err(format!(
            "the original statement requires {} real",
            original.variable
        ));
    }
    if task.steps.as_deref().is_some_and(|s| s.is_empty()) {
        return Err("proposed steps cannot be empty".into());
    }
    if task.require_steps && task.steps.is_none() {
        return Err("explicit proposal mode requires non-empty steps".into());
    }
    let routed = task
        .steps
        .as_deref()
        .map(|steps| derive(&task.statement, Some(steps)))
        .transpose()
        .map_err(|e| e.to_string())?;
    let d = routed.as_ref().unwrap_or(&original);
    let dsl = format!("isolate({})", json!(task.statement));
    let answer = math_engine_dsl::run(&dsl, None, None)
        .map_err(|e| e.to_string())?
        .value;
    if answer != d.answer {
        return Err("the solution disagrees with the original task".into());
    }
    let mut f = json!({"check":dsl,"answer":answer.to_string(),"show_as":"math"});
    if d.outcome == Outcome::Isolated {
        f["response"] = json!({"kind":"isolated","variable":d.variable});
    }
    if task.graph {
        let shade = d.shade.as_ref().ok_or("a ray requires an inequality")?;
        let center = i32::try_from(number(&shade[0])?.floor())
            .ok()
            .filter(|c| (-10000..=10000).contains(c))
            .ok_or("choose a graph endpoint within 10000 of zero")?;
        let limits = [center - 3, center + 4];
        f["figure"] = json!({"line":limits});
        f["key_figure"] = json!({"line":limits,"shade":[shade]});
    }
    for lang in langs {
        let marks = crate::stated::marks_in(numbers, lang);
        teach(&mut f, task, &original, family, d, lang, marks.as_ref())?;
    }
    let mut result = crate::generated::checked(id, raw, f, answer, json!(d))?;
    crate::number_line::check(raw, None, &mut result)?;
    result.linear_reader = Some(linear_reader);
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::BTreeSet;

    fn run_check(statement: &str, steps: Option<Vec<Step>>, langs: &[&str], numbers: Option<&Json>) -> Result<ItemCheckResult, String> {
        let task = Lesson {
            statement: statement.into(),
            variable: None,
            domain: None,
            prompt: Prompt::Symbols,
            graph: false,
            require_steps: steps.is_some(),
            steps,
        };
        let raw = json!({"id": "t1"});
        let langs: Vec<String> = langs.iter().map(|s| s.to_string()).collect();
        check("t1", &task, &raw, &langs, &BTreeSet::new(), numbers)
    }

    #[test]
    fn r1a_already_isolated_statements_are_refused() {
        for raw in ["x+0=5", "1x=5", "1/1x=4", "x/1=5", "x-0>1", "1*x<4", "(x)=3"] {
            let err = run_check(raw, None, &["en"], None).unwrap_err();
            assert!(
                err.contains("there is no step to teach"),
                "{raw}: {err}"
            );
        }
    }

    #[test]
    fn r3_substitution_uses_checked_bound_in_en_and_es() {
        for (statement, claim, expected_sub) in [
            ("4x=2", "2/4", "4(1/2) = 2"),
            ("4x=2", "0.5", "4(1/2) = 2"),
            ("2x=5", "2.5", "2(5/2) = 5"),
        ] {
            let step = Step {
                rule: Rule::Divide,
                operand: Some(if statement == "4x=2" { "4" } else { "2" }.into()),
                after: ["x".into(), "=".into(), claim.into()],
            };
            let res = run_check(statement, Some(vec![step]), &["en", "es"], None).unwrap();
            let lesson = res.lesson.unwrap();
            for lang in ["en", "es"] {
                let last = lesson["solution"][lang]
                    .as_array()
                    .unwrap()
                    .last()
                    .unwrap()
                    .as_str()
                    .unwrap();
                assert!(
                    last.contains(expected_sub),
                    "{statement} {claim} [{lang}]: {last}"
                );
            }
        }
        // Spanish decimal marks remain localized in the original equation.
        let numbers = json!({"es": {"decimal": ","}});
        let res = run_check("0.5x + 1.5 = 4", None, &["es"], Some(&numbers)).unwrap();
        let lesson = res.lesson.unwrap();
        let last = lesson["solution"]["es"]
            .as_array()
            .unwrap()
            .last()
            .unwrap()
            .as_str()
            .unwrap();
        assert!(last.contains("0{,}5(5) + 1{,}5 = 4"), "{last}");
    }

    #[test]
    fn unicode_minus_negative_factor_emits_reversal_explanation_en_and_es() {
        // Direct reason() call with raw U+2212 operands (even without prior step normalization).
        for (rule, operand) in [
            (Rule::Divide, "−2"),
            (Rule::Multiply, "−3/4"),
        ] {
            let s = Step {
                rule,
                operand: Some(operand.into()),
                after: ["x".into(), ">".into(), "−3".into()],
            };
            let en = reason(&s, 'x', false, None);
            let es = reason(&s, 'x', true, None);
            assert!(
                en.contains("The factor is negative, so reverse the inequality."),
                "{rule:?} {operand} en: {en}"
            );
            assert!(
                es.contains("El factor es negativo, así que invierte la desigualdad."),
                "{rule:?} {operand} es: {es}"
            );
        }
        // Positive factor and negative zero must NOT trigger the negative-factor message.
        for (rule, operand) in [(Rule::Divide, "2"), (Rule::Multiply, "−0")] {
            let s = Step {
                rule,
                operand: Some(operand.into()),
                after: ["x".into(), ">".into(), "3".into()],
            };
            let en = reason(&s, 'x', false, None);
            assert!(!en.contains("negative"), "{rule:?} {operand} en: {en}");
        }
        // Full check() path with U+2212 statement, operand, and after line.
        let s = Step {
            rule: Rule::Divide,
            operand: Some("−2".into()),
            after: ["x".into(), ">".into(), "−3".into()],
        };
        let res = run_check("−2x<6", Some(vec![s]), &["en", "es"], None).unwrap();
        let lesson = res.lesson.unwrap();
        let sol_en = lesson["solution"]["en"][0].as_str().unwrap();
        let sol_es = lesson["solution"]["es"][0].as_str().unwrap();
        assert!(sol_en.contains("The factor is negative, so reverse the inequality."), "{sol_en}");
        assert!(sol_es.contains("El factor es negativo, así que invierte la desigualdad."), "{sol_es}");
    }
}
