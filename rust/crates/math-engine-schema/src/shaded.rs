//! Compare the shaded fraction of a bar, grid or shape with the checked answer.
//! The renderer receives the shaded rows we checked so it can detect stale drawings.
use math_engine_core::{Rational, Value};
use serde::{Deserialize, Serialize};
use serde_json::Value as Json;

use crate::verify::ItemCheckResult;

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShadedCheck {
    /// The shaded field of the worksheet's picture, as checked.
    sheet: Option<Json>,
    /// The shaded field of the key's picture, as checked.
    key: Option<Json>,
    /// True when the key's shading matches the answer, so the renderer may leave it out of the
    /// untyped key check.
    drop_shaded: bool,
    /// A doubt the key's shading raises, such as an unshaded blank target.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    doubt: Option<String>,
}

struct Item {
    on: Rational,
    parts: Rational,
    raw: String,
}

fn digits(s: &str) -> Option<i64> {
    if s.is_empty() || !s.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    s.parse().ok()
}

/// Read one shaded entry: `3/5`, `40%`, `0.4` or `0.45`.
fn parse_item(raw: &Json) -> Option<Item> {
    let text = raw.as_str()?.trim();
    let (n, d) = if let Some((top, bottom)) = text.split_once('/') {
        if bottom.contains('/') {
            return None;
        }
        (digits(top)?, digits(bottom)?)
    } else if let Some(percent) = text.strip_suffix('%') {
        (digits(percent)?, 100)
    } else if let Some((whole, tail)) = text.split_once('.') {
        if tail.is_empty() || tail.len() > 2 || !tail.bytes().all(|b| b.is_ascii_digit()) {
            return None;
        }
        let scale = if tail.len() == 1 { 10 } else { 100 };
        let head = if whole.is_empty() { 0 } else { digits(whole)? };
        let frac = digits(tail)?;
        (head * scale + frac, scale)
    } else {
        return None;
    };
    if n < 0 || d <= 0 {
        return None;
    }
    Some(Item {
        on: Rational::from_i64(n),
        parts: Rational::from_i64(d),
        raw: text.to_string(),
    })
}

fn ratio(item: &Item) -> Rational {
    item.on
        .checked_div(&item.parts)
        .unwrap_or_else(|_| Rational::from_i64(0))
}

fn matches(item: &Item, sheet: Option<&Item>, ans: &Rational, given: &[Item]) -> bool {
    if ratio(item) == *ans {
        return true;
    }
    let zero = Rational::from_i64(0);
    if ans.is_integer() && *ans >= zero && item.on == *ans {
        if let Some(sheet) = sheet {
            return item.parts == sheet.parts;
        }
        if given.len() == 1 {
            return ratio(item) == ratio(&given[0]) && item.parts == given[0].parts;
        }
        return item.on <= item.parts.clone() * Rational::from_i64(4);
    }
    false
}

/// Replace every `{}` in a string with the problem's answer, as `withAnswer` does.
fn with_answer(value: &Json, answer: Option<&str>) -> Json {
    match value {
        Json::String(s) if s.contains("{}") => Json::String(match answer {
            Some(text) => s.split("{}").collect::<Vec<_>>().join(text),
            None => s.split("{}").collect::<Vec<_>>().join("?"),
        }),
        Json::Array(items) => Json::Array(items.iter().map(|v| with_answer(v, answer)).collect()),
        Json::Object(map) => Json::Object(
            map.iter()
                .map(|(k, v)| (k.clone(), with_answer(v, answer)))
                .collect(),
        ),
        other => other.clone(),
    }
}

pub(crate) fn check(
    raw: &Json,
    given: Option<&Json>,
    result: &mut ItemCheckResult,
) -> Result<(), String> {
    let source = result.lesson.as_ref().unwrap_or(raw);
    let key_figure = &source["key_figure"];
    let sheet_figure = &source["figure"];
    if !key_figure.is_object() || key_figure.get("shaded").is_none() {
        return Ok(());
    }
    if key_figure.get("unequal") == Some(&Json::Bool(true))
        || sheet_figure.get("unequal") == Some(&Json::Bool(true))
    {
        return Ok(());
    }
    let answer_text = source["answer"].as_str();
    let filled_key = math_engine_dsl::given_in_picture(
        &with_answer(key_figure, answer_text),
        given,
    );
    let filled_sheet = math_engine_dsl::given_in_picture(sheet_figure, given);
    let raw_key: Vec<Json> = match filled_key.get("shaded") {
        Some(Json::Array(items)) => items.clone(),
        Some(value) => vec![value.clone()],
        None => return Ok(()),
    };
    let raw_sheet: Vec<Json> = match filled_sheet.get("shaded") {
        None => Vec::new(),
        Some(Json::Array(items)) => items.clone(),
        Some(value) => vec![value.clone()],
    };
    let key_items: Option<Vec<Item>> = raw_key.iter().map(parse_item).collect();
    let sheet_items: Option<Vec<Item>> = raw_sheet.iter().map(parse_item).collect();
    let (Some(key_items), Some(sheet_items)) = (key_items, sheet_items) else {
        return Ok(());
    };
    if key_items.is_empty() {
        return Ok(());
    }
    let ans = match result.worked.as_ref() {
        Some(Value::Rational(r)) => r.clone(),
        _ => match answer_text.and_then(|text| Rational::parse_written(text).ok()) {
            Some(r) => r,
            None => return Ok(()),
        },
    };
    let mut given_fracs = Vec::new();
    if let Some(Json::Object(map)) = given {
        for value in map.values() {
            if let Some(item) = parse_item(value) {
                given_fracs.push(item);
            }
        }
    }
    let mut drop_shaded = false;
    let mut doubt = None;
    let zero = Rational::from_i64(0);
    if sheet_items.len() == key_items.len() {
        let mut changed = Vec::new();
        let mut blank = Vec::new();
        for i in 0..key_items.len() {
            let key = &key_items[i];
            let sheet = &sheet_items[i];
            if key.on != sheet.on || key.parts != sheet.parts {
                changed.push(i);
            } else if sheet.on == zero && key.on == zero && key.parts == sheet.parts {
                blank.push(i);
            }
        }
        if !changed.is_empty() {
            if changed
                .iter()
                .all(|&i| matches(&key_items[i], Some(&sheet_items[i]), &ans, &given_fracs))
            {
                drop_shaded = true;
            }
        } else if !blank.is_empty() && blank.len() < sheet_items.len() && ans != zero {
            drop_shaded = true;
            doubt = Some(format!(
                "key_figure leaves the blank shaded target {} unshaded while the answer is {}. Shade the target with \"{{}}\" if it should show the answer.",
                key_items[blank[0]].raw,
                ans.format_fraction()
            ));
        }
    } else if sheet_items.is_empty() && key_items.len() == 1 {
        if matches(&key_items[0], None, &ans, &given_fracs) {
            drop_shaded = true;
        }
    } else if key_items.len() > sheet_items.len() {
        let added = &key_items[sheet_items.len()..];
        if added
            .iter()
            .all(|item| matches(item, None, &ans, &given_fracs))
        {
            drop_shaded = true;
        }
    }
    result.shaded = Some(ShadedCheck {
        sheet: sheet_figure.get("shaded").cloned(),
        key: key_figure.get("shaded").cloned(),
        drop_shaded,
        doubt,
    });
    Ok(())
}
