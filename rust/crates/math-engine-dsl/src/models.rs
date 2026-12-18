//! Classroom diagrams with computable outcomes. Intermediate records are
//! available through fields, never interpreted as a program.
use crate::ast::BinOp;
use crate::classroom::{error, list, number, text};
use crate::data::rational;
use crate::eval::eval_binary;
use crate::DslError;
use math_engine_core::{MathError, Rational as Q, Sparse, Value};
use num_traits::ToPrimitive;
use std::collections::BTreeMap;
type Result<T> = std::result::Result<T, MathError>;

/// A field a result leaves out on purpose, with why and what to ask for instead: the roads of the shortest tree where two
/// trees are as short. Reading it refuses with that reason, where a field the result never had says which it has.
pub(crate) fn withheld(why: String) -> Value {
    Value::Model { name: "withheld".into(), args: vec![Value::Text(why)] }
}

/// A field of a result, by its name.
pub(crate) fn field_of(
    mut fields: BTreeMap<String, Value>,
    name: &str,
) -> std::result::Result<Value, DslError> {
    match fields.remove(name) {
        Some(Value::Model { name: kind, args }) if kind == "withheld" => {
            Err(DslError::Runtime(args.first().map(Value::to_string).unwrap_or_default()))
        }
        Some(value) => Ok(value),
        None => {
            let mut has = fields
                .iter()
                .filter(|(_, v)| !matches!(v, Value::Model { name, .. } if name == "withheld"))
                .map(|(k, _)| format!(".{k}"))
                .collect::<Vec<_>>();
            let last = has.pop();
            let list = match (has.is_empty(), last) {
                (_, None) => String::from("nothing"),
                (true, Some(one)) => one,
                (false, Some(one)) => format!("{} and {one}", has.join(", ")),
            };
            Err(DslError::Runtime(format!("This result has no .{name}. It has {list}.")))
        }
    }
}

fn label(v: &Value) -> Result<String> {
    match v {
        Value::Text(s) if !s.trim().is_empty() && s.len() <= 512 => Ok(s.clone()),
        Value::Rational(n) => Ok(n.to_string()),
        Value::Record(map) => map
            .get("en")
            .or_else(|| map.values().next())
            .ok_or_else(|| error("Give a label."))
            .and_then(|v| text(v).map(str::to_string)),
        _ => Err(error("Give a number or text label.")),
    }
}

pub fn pairing(input: &Value) -> Result<Value> {
    let [a, b] = list(input)? else {
        return Err(error("Match two columns."));
    };
    let read = |column: &Value| -> Result<Vec<Sparse>> {
        let items = list(column)?;
        if !(1..=26).contains(&items.len()) {
            return Err(error("Give 1 to 26 items per column."));
        }
        items
            .iter()
            .map(|v| {
                if let Ok(q) = rational(v) {
                    return Ok(Sparse::constant(q));
                }
                let s = label(v)?.replace("\\(", "").replace("\\)", "");
                if let Ok(q) = Q::parse(&s) {
                    return Ok(Sparse::constant(q));
                }
                // A word, tall or short, is no product of its letters: three letters or more with nothing else.
                if s.chars().all(|c| c.is_alphabetic() || c == ' ') && s.chars().filter(|c| c.is_alphabetic()).count() >= 3 {
                    return Err(error(&format!(
                        "pairing cannot read \"{}\" as a number or an expression, so the check says which things match.",
                        s.trim()
                    )));
                }
                Sparse::read(&s)
            })
            .collect()
    };
    let right = read(b)?;
    let written = list(a)?;
    let mut answers = vec![];
    for (at, item) in read(a)?.into_iter().enumerate() {
        let mut choices = right.iter().enumerate().filter(|(_, x)| **x == item);
        // Which thing has no match, or more than one, as the first column writes it.
        let which = || format!("thing {} of the first, \"{}\"", at + 1, label(&written[at]).unwrap_or_else(|_| written[at].to_string()));
        let i = choices
            .next()
            .ok_or_else(|| error(&format!("pairing: nothing in the second column is equal to {}.", which())))?
            .0;
        if choices.next().is_some() {
            return Err(error(&format!("pairing: more than one thing in the second column is equal to {}.", which())));
        }
        answers.push(number((i + 1) as i64));
    }
    Ok(Value::List(answers))
}

/// A rule of a function machine, a sign and then a number, as "× 3", and the step it takes, or the step back from it.
fn rule(v: &Value, inverse: bool) -> Result<(BinOp, Q)> {
    let written = text(v)?.trim();
    let unread = || {
        error(&format!(
            r#"Machine takes rules, each a sign and a number: Machine(["× 3", "+ 2"]). The signs are + - × ÷ and ^, and "{written}" is not one."#
        ))
    };
    let backwards = |why: &str| {
        error(&format!(
            r#".in cannot run the rule "{written}" backwards: {why}. Ask what comes out instead, with .out(...)."#
        ))
    };
    let mut chars = written.chars();
    let op = chars.next().ok_or_else(unread)?;
    let n = Q::parse(&chars.as_str().trim().replace(['–', '−'], "-")).map_err(|_| unread())?;
    match op {
        '÷' | '/' | ':' if n.is_zero() => {
            return Err(error(&format!(
                r#"A machine rule cannot divide by 0, and "{written}" does. Divide by another number, as "÷ 2"."#
            )))
        }
        '×' | '*' | '·' | 'x' if inverse && n.is_zero() => {
            return Err(backwards("a rule that multiplies by 0 gives 0 whatever goes in"))
        }
        '^' if !(n.is_integer() && n >= Q::zero() && n <= Q::from_i64(6)) => {
            return Err(error(&format!(
                r#"A machine rule raises to a whole power from 0 to 6, and "{written}" does not. "^ 2" squares what goes in."#
            )))
        }
        '^' if inverse => {
            return Err(backwards(
                "a rule that raises to a power cannot be run backwards to one number, as 16 comes out of 4 and of -4",
            ))
        }
        _ => {}
    }
    let op = match op {
        '+' => {
            if inverse {
                BinOp::Sub
            } else {
                BinOp::Add
            }
        }
        '-' | '−' | '–' => {
            if inverse {
                BinOp::Add
            } else {
                BinOp::Sub
            }
        }
        '×' | '*' | '·' | 'x' if !inverse || !n.is_zero() => {
            if inverse {
                BinOp::Div
            } else {
                BinOp::Mul
            }
        }
        '÷' | '/' | ':' if !n.is_zero() => {
            if inverse {
                BinOp::Mul
            } else {
                BinOp::Div
            }
        }
        '^' if !inverse && n.is_integer() && n >= Q::zero() && n <= Q::from_i64(6) => BinOp::Pow,
        _ => return Err(unread()),
    };
    Ok((op, n))
}

pub fn machine(
    vals: &[Value],
    input: &Value,
    inverse: bool,
) -> std::result::Result<Value, DslError> {
    let rules = match vals {
        [Value::List(items)] => items.as_slice(),
        _ => vals,
    };
    if rules.is_empty() || rules.len() > 64 {
        return Err(error("Use 1 to 64 machine rules.").into());
    }
    let mut result = match input {
        Value::Poly(_) | Value::Multi(_) if !inverse => input.clone(),
        _ => Value::Rational(rational(input)?),
    };
    for i in 0..rules.len() {
        let (op, n) = rule(
            &rules[if inverse { rules.len() - 1 - i } else { i }],
            inverse,
        )?;
        let before = result.clone();
        result = eval_binary(op, result, Value::Rational(n.clone()))?;
        if inverse {
            if let (Value::Rational(ref out_val), Value::Rational(ref in_val)) = (&before, &result) {
                let fwd = match op {
                    BinOp::Sub => Some(math_engine_core::school::subst::ArithOp::Add),
                    BinOp::Add => Some(math_engine_core::school::subst::ArithOp::Sub),
                    BinOp::Div => Some(math_engine_core::school::subst::ArithOp::Mul),
                    BinOp::Mul => Some(math_engine_core::school::subst::ArithOp::Div),
                    _ => None,
                };
                if let Some(arith_op) = fwd {
                    math_engine_core::certified!(
                        math_engine_core::school::subst::check_missing(
                            arith_op,
                            &in_val.to_ratio(),
                            &n.to_ratio(),
                            &out_val.to_ratio(),
                        ),
                        "machine inverse failed proved missing-operand check"
                    );
                }
            }
        }
        if result.size_bits() > math_engine_core::MAX_BITS {
            return Err(error("Machine output too large.").into());
        }
    }
    Ok(result)
}

fn visit(
    branches: &Value,
    path: &mut Vec<Value>,
    weight: Option<Q>,
    paths: &mut Vec<Value>,
) -> Result<()> {
    let list = list(branches)?;
    if list.is_empty() || list.len() > 512 || path.len() >= 16 {
        return Err(error(
            "Use a nonempty tree with at most 16 stages and 512 leaves.",
        ));
    }
    let mut sum = Q::zero();
    let mut known = true;
    for branch in list {
        let Value::Record(fields) = branch else {
            return Err(error(
                "A branch requires a destination and optional chance and children.",
            ));
        };
        let name = label(
            fields
                .get("to")
                .ok_or_else(|| error("Where does this branch go?"))?,
        )?;
        let prob = match fields.get("p") {
            None => None,
            Some(Value::Text(s)) if matches!(s.trim(), "" | "?") => None,
            Some(v) => Some(rational(v)?),
        };
        if let Some(p) = &prob {
            if p.is_negative() || p > &Q::one() {
                return Err(error("A probability must be from 0 to 1."));
            }
            sum = sum + p.clone();
            if sum > Q::one() || sum.bits() > math_engine_core::MAX_BITS {
                return Err(error("Invalid total probability."));
            }
        } else {
            known = false;
        }
        let chance = prob.zip(weight.clone()).map(|(p, w)| {
            let prod = p.clone() * w.clone();
            if !w.is_zero() {
                math_engine_core::certified!(
                    math_engine_core::school::stats::check_cond_prob(
                        &p.to_ratio(),
                        &w.to_ratio(),
                        &prod.to_ratio(),
                        &p.to_ratio(),
                        true,
                    ),
                    "tree branch conditional probability failed proved check"
                );
            }
            prod
        });
        if chance
            .as_ref()
            .is_some_and(|q| q.bits() > math_engine_core::MAX_BITS)
        {
            return Err(error("Tree probability too large."));
        }
        path.push(Value::Text(name));
        if let Some(next) = fields.get("then") {
            visit(next, path, chance, paths)?;
        } else {
            if paths.len() >= 512 {
                return Err(error("Use at most 512 leaves."));
            }
            let mut record = BTreeMap::from([("path".into(), Value::List(path.clone()))]);
            if let Some(p) = chance {
                record.insert("chance".into(), Value::Rational(p));
            }
            paths.push(Value::Record(record));
        }
        path.pop();
    }
    if known && sum != Q::one() {
        return Err(error("Branch probabilities must sum to 1 at each stage."));
    }
    Ok(())
}

pub fn tree(branches: &Value) -> Result<Value> {
    let mut paths = Vec::new();
    visit(branches, &mut Vec::new(), Some(Q::one()), &mut paths)?;
    Ok(Value::Model {
        name: "Tree".into(),
        args: paths,
    })
}
pub fn chance(paths: &[Value], wanted: &[Value]) -> Result<Value> {
    let prefix = match wanted {
        [Value::List(items)] => items.as_slice(),
        _ => wanted,
    };
    if prefix.is_empty() {
        return Err(error("Name a path through the tree."));
    }
    let prefix = prefix
        .iter()
        .map(|v| label(v).map(Value::Text))
        .collect::<Result<Vec<_>>>()?;
    let mut sum = Q::zero();
    let mut found = false;
    for entry in paths {
        let Value::Record(m) = entry else {
            return Err(error("Invalid path."));
        };
        let Some(Value::List(steps)) = m.get("path") else {
            return Err(error("Invalid path."));
        };
        if steps.starts_with(&prefix) {
            found = true;
            sum = sum
                + rational(
                    m.get("chance").ok_or_else(|| {
                        error("A branch on this path is missing its probability.")
                    })?,
                )?;
            if sum.bits() > math_engine_core::MAX_BITS {
                return Err(error("Tree probability too large."));
            }
        }
    }
    if !found {
        return Err(error("No such path through the tree."));
    }
    Ok(Value::Rational(sum))
}

pub fn weekday(args: &[Value]) -> Result<Value> {
    const DAYS: [&str; 7] = [
        "Sunday",
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday",
    ];
    const SAID: &str = r#"weekday takes a date, weekday("2027-03-12"), or a month and a day of it: weekday("2027-03", 12), or weekday([30, "Wednesday"], 12) for a month of 30 days whose first is a Wednesday."#;
    let bad = || error(SAID);
    let whole = |v: &Value| {
        rational(v)
            .ok()
            .filter(Q::is_integer)
            .and_then(|q| q.numer().to_u32())
            .ok_or_else(bad)
    };
    // The day asked for, and how it is written, to say which day is not in the month.
    let mut day = args.get(1).map(|v| whole(v).ok());
    let mut written = args.get(1).map(Value::to_string);
    let (first, length) = match &args[0] {
        Value::List(items) => {
            let [n, d] = items.as_slice() else {
                return Err(bad());
            };
            let d = text(d)?;
            let index = DAYS
                .iter()
                .position(|s| s.eq_ignore_ascii_case(d))
                .ok_or_else(|| error(&format!("{SAID} \"{d}\" is not a day of the week.")))?;
            (index as u32, whole(n)?)
        }
        Value::Text(s) => {
            let split = s.trim().split('-').collect::<Vec<_>>();
            if !(2..=3).contains(&split.len())
                || split[0].len() != 4
                || split[1..].iter().any(|n| n.len() > 2)
                || split
                    .iter()
                    .any(|s| s.is_empty() || !s.bytes().all(|n| n.is_ascii_digit()))
            {
                return Err(bad());
            }
            let year = split[0].parse::<u32>().map_err(|_| bad())?;
            let month = split[1].parse::<usize>().map_err(|_| bad())?;
            if year == 0 || !(1..=12).contains(&month) {
                return Err(bad());
            }
            if let Some(d) = split.get(2) {
                day = Some(d.parse::<u32>().ok());
                written = Some(d.to_string());
            }
            let leap = year % 4 == 0 && (year % 100 != 0 || year % 400 == 0);
            let months = [
                31,
                if leap { 29 } else { 28 },
                31,
                30,
                31,
                30,
                31,
                31,
                30,
                31,
                30,
                31,
            ];
            let prior = year - 1;
            let offset = 365 * prior + prior / 4 - prior / 100
                + prior / 400
                + months[..month - 1].iter().sum::<u32>();
            ((offset + 1) % 7, months[month - 1])
        }
        _ => return Err(bad()),
    };
    if !(1..=31).contains(&length) {
        return Err(error(&format!("{SAID} A month has 1 to 31 days, and this one has {length}.")));
    }
    let d = day.flatten().filter(|n| (1..=length).contains(n)).ok_or_else(|| {
        let not = written.map(|w| format!(", not {w}")).unwrap_or_default();
        error(&format!("{SAID} The day is a whole number from 1 to {length}{not}."))
    })?;
    Ok(Value::Text(DAYS[((first + d - 1) % 7) as usize].into()))
}
