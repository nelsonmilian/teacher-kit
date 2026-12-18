//! Words and lists a check reads in a picture: whether a name has a word in it, the places of what fits, the place
//! of the largest. A check counts and places things it reads, as a child does; it never builds code from text.
use math_engine_core::{Rational, Value};

use crate::eval::values_equal;
use crate::DslError;

fn refuse(why: impl Into<String>) -> DslError {
    DslError::Runtime(why.into())
}

fn text<'a>(name: &str, v: &'a Value) -> Result<&'a str, DslError> {
    match v {
        Value::Text(s) => Ok(s),
        other => Err(refuse(format!("{name} reads words, not {}", other.type_name()))),
    }
}

fn items<'a>(name: &str, v: &'a Value) -> Result<&'a [Value], DslError> {
    match v {
        Value::List(items) | Value::Tuple(items) | Value::Set(items) => Ok(items),
        other => Err(refuse(format!("{name} goes through a list, not {}", other.type_name()))),
    }
}

fn whole(name: &str, v: &Value) -> Result<i64, DslError> {
    match v {
        Value::Rational(r) if r.is_integer() => r
            .numer()
            .to_string()
            .parse::<i64>()
            .map_err(|_| refuse(format!("{name} takes a place in the list, not {r}"))),
        other => Err(refuse(format!("{name} takes a whole number for a place, not {}", other.type_name()))),
    }
}

fn place(i: usize) -> Value {
    Value::Rational(Rational::from_i64(i as i64))
}

/// The same thing: a word is never a number, as "3" is not 3 on a list of names.
fn same(a: &Value, b: &Value) -> Result<bool, DslError> {
    match (a, b) {
        (Value::Text(x), Value::Text(y)) => Ok(x == y),
        (Value::Text(_), _) | (_, Value::Text(_)) => Ok(false),
        _ => values_equal(a, b),
    }
}

/// How a list's item is written when the items are joined: a word as it is, a number as the key writes it.
fn written(v: &Value) -> Result<String, DslError> {
    match v {
        Value::Text(s) => Ok(s.clone()),
        other => Ok(other.format_as(None)?),
    }
}

pub(crate) fn arity(name: &str) -> Option<(usize, Option<usize>)> {
    Some(match name {
        "startsWith" | "endsWith" | "split" | "join" | "positionOf" => (2, Some(2)),
        "lastWord" | "positionOfLargest" | "positionOfSmallest" | "sort" | "flat" => (1, Some(1)),
        "slice" => (2, Some(3)),
        "map" | "filter" => (3, Some(3)),
        _ => return None,
    })
}

pub(crate) fn apply(name: &str, vals: &[Value]) -> Result<Option<Value>, DslError> {
    Ok(Some(match name {
        // contains(words, part) and contains(list, item); an interval and a region are the engine's own.
        "contains" => match (&vals[0], &vals[1]) {
            (Value::Text(t), Value::Text(part)) => Value::Bool(t.contains(part.as_str())),
            (Value::Text(_), other) => return Err(refuse(format!("contains looks for words in words, not {}", other.type_name()))),
            (Value::List(xs) | Value::Tuple(xs) | Value::Set(xs), item) => {
                let mut found = false;
                for x in xs {
                    if same(x, item)? {
                        found = true;
                        break;
                    }
                }
                Value::Bool(found)
            }
            _ => return Ok(None),
        },
        // flat([[1, 2], [3]]) is [1, 2, 3]: the lists a map of maps makes, one after another, as one list.
        "flat" => {
            let mut out = Vec::new();
            for item in items(name, &vals[0])? {
                match item {
                    Value::List(xs) | Value::Tuple(xs) => out.extend(xs.iter().cloned()),
                    other => out.push(other.clone()),
                }
            }
            Value::List(out)
        }
        "startsWith" => Value::Bool(text(name, &vals[0])?.starts_with(text(name, &vals[1])?)),
        "endsWith" => Value::Bool(text(name, &vals[0])?.ends_with(text(name, &vals[1])?)),
        "lastWord" => {
            let words = text(name, &vals[0])?;
            Value::Text(
                words
                    .split_whitespace()
                    .last()
                    .ok_or_else(|| refuse("lastWord reads the last word, and these words are empty"))?
                    .to_string(),
            )
        }
        "split" => {
            let (words, mark) = (text(name, &vals[0])?, text(name, &vals[1])?);
            if mark.is_empty() {
                return Err(refuse("split cuts words at a mark, such as \" \" or \",\": give one"));
            }
            Value::List(words.split(mark).map(|piece| Value::Text(piece.to_string())).collect())
        }
        "join" => {
            let mark = text(name, &vals[1])?;
            let mut out = Vec::new();
            for item in items(name, &vals[0])? {
                out.push(written(item)?);
            }
            Value::Text(out.join(mark))
        }
        // As JavaScript's slice: from a place up to, not including, another; a place below zero counts from the end.
        "slice" => {
            let list = items(name, &vals[0])?;
            let len = list.len() as i64;
            let at = |v: &Value| -> Result<usize, DslError> {
                let n = whole(name, v)?;
                Ok((if n < 0 { (len + n).max(0) } else { n.min(len) }) as usize)
            };
            let from = at(&vals[1])?;
            let to = if vals.len() > 2 { at(&vals[2])? } else { list.len() };
            Value::List(if from < to { list[from..to].to_vec() } else { Vec::new() })
        }
        // The place of an item, counted from 0 as list[0] reads it. An item the list does not have has no place.
        "positionOf" => {
            let list = items(name, &vals[0])?;
            let mut at = None;
            for (i, x) in list.iter().enumerate() {
                if same(x, &vals[1])? {
                    at = Some(i);
                    break;
                }
            }
            let at = at.ok_or_else(|| {
                refuse(format!(
                    "positionOf finds {} nowhere in the list. contains(list, item) says whether it is there",
                    written(&vals[1]).unwrap_or_default()
                ))
            })?;
            place(at)
        }
        // The place of the largest, or of the smallest, counted from 0; where two tie, the first of them.
        "positionOfLargest" | "positionOfSmallest" => {
            let list = items(name, &vals[0])?;
            if list.is_empty() {
                return Err(refuse(format!("{name} needs a list with something in it")));
            }
            let mut best = 0;
            for (i, x) in list.iter().enumerate().skip(1) {
                let order = crate::eval::order_of(x, &list[best])?;
                if (name == "positionOfLargest" && order.is_gt()) || (name == "positionOfSmallest" && order.is_lt()) {
                    best = i;
                }
            }
            place(best)
        }
        // The list from least to greatest, numbers of every kind together: 3.14, π, 22/7, √10. Two that are equal keep
        // their order.
        "sort" => {
            let mut list = items(name, &vals[0])?.to_vec();
            let mut failed = None;
            list.sort_by(|a, b| {
                crate::eval::order_of(a, b).unwrap_or_else(|error| {
                    failed.get_or_insert(error);
                    std::cmp::Ordering::Equal
                })
            });
            if let Some(error) = failed {
                return Err(error);
            }
            Value::List(list)
        }
        _ => return Ok(None),
    }))
}
