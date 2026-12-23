//! Compare the exact set drawn on a number line with the checked answer.
//! The renderer receives the shade rows we checked so it can detect stale drawings.
use math_engine_core::{Interval, Rational, Region, Value};
use serde::{Deserialize, Serialize};
use serde_json::Value as Json;

use crate::verify::ItemCheckResult;

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Shading {
    sheet: Option<Json>,
    key: Option<Json>,
}

fn endpoint(v: &Json) -> Option<Rational> {
    let text = match v {
        Json::String(s) => s.clone(),
        Json::Number(n) => n.to_string(),
        _ => return None,
    };
    if text.len() > 512 {
        return None;
    }
    Rational::parse_written(&text).ok()
}

fn closed(mark: Option<&Json>) -> Option<bool> {
    match mark {
        None => Some(true),
        Some(v) if v == "closed" => Some(true),
        Some(v) if v == "open" => Some(false),
        _ => None,
    }
}

fn piece(row: &Json, single: bool) -> Option<Interval> {
    let row = row.as_array()?;
    if single && row.len() == 1 && row[0] == "all" {
        return Interval::new(None, false, None, false).ok();
    }
    let start = endpoint(row.first()?)?;
    let end = row.get(1)?;
    let left = closed(row.get(2))?;
    match end.as_str() {
        Some("left") if row.len() <= 3 => Interval::new(None, false, Some(start), left),
        Some("right") if row.len() <= 3 => Interval::new(Some(start), left, None, false),
        _ if matches!(row.len(), 2 | 4) => {
            let stop = endpoint(end)?;
            if stop <= start {
                return None;
            }
            Interval::new(Some(start), left, Some(stop), closed(row.get(3))?)
        }
        _ => return None,
    }
    .ok()
}

fn drawn(shade: &Json, letter: char) -> Option<Region> {
    let rows = shade.as_array()?;
    if rows.len() > 3 {
        return None;
    }
    let mut regions = rows
        .iter()
        .map(|row| Some(Region::from_interval(&piece(row, rows.len() == 1)?, letter)));
    let first = regions.next()??;
    regions.try_fold(first, |acc, part| acc.combine(&part?, true).ok())
}

fn describe(r: &Region) -> String {
    if r.is_all() {
        "every number".into()
    } else if r.is_empty() {
        "no number".into()
    } else {
        r.format_inequality(false)
    }
}

fn shade(figure: &Json) -> Option<&Json> {
    figure.get("line")?;
    figure.get("shade")
}

pub(crate) fn check(
    raw: &Json,
    given: Option<&Json>,
    result: &mut ItemCheckResult,
) -> Result<(), String> {
    let source = result.lesson.as_ref().unwrap_or(raw);
    let sheet = shade(&source["figure"]);
    let key = shade(&source["key_figure"]);
    if sheet.is_none() && key.is_none() {
        return Ok(());
    }
    let answer = match &result.worked {
        Some(Value::Region(r)) => r.clone(),
        Some(Value::Interval(iv)) => Region::from_interval(iv, 'x'),
        Some(Value::Comparison(c)) => {
            let diff = c.left.add(&c.right.neg()).map_err(|e| e.to_string())?;
            let Value::Poly(p) = diff.into_value('x') else {
                return Err("A number line requires a comparison in one variable.".into());
            };
            if p.degree() != Some(1) {
                return Err(
                    "Use a checked solution region to shade a nonlinear comparison.".into(),
                );
            }
            Region::solve(&p, &c.op).map_err(|e| e.to_string())?
        }
        _ => return Ok(()),
    };
    let read = |rows| {
        let filled = math_engine_dsl::given_in_picture(rows, given);
        drawn(&filled, answer.variable()).ok_or("Use up to three rays or intervals with exact endpoints.")
    };
    let read_shade = result
        .figure_reads
        .iter()
        .any(|p| p == "/shade" || p.starts_with("/shade/"));
    if let Some(rows) = sheet.filter(|_| !read_shade) {
        let shown = read(rows)?;
        if shown != answer {
            result.doubts.push(format!("The worksheet's picture shades {}, and the answer is {}. If the picture is the inequality the problem is about, the check reads it: figure.shade.", describe(&shown), describe(&answer)));
        }
    }
    if let Some(rows) = key {
        let shown = read(rows)?;
        if shown != answer {
            return Err(format!(
                r#"key_figure shades {}, and the answer is {}. The key's picture has to show the answer: a ray is [where it starts, "left" or "right", "open" or "closed"], and a stretch is [from, to, "open" or "closed", "open" or "closed"]."#,
                describe(&shown),
                describe(&answer)
            ));
        }
    }
    result.number_line = Some(Shading {
        sheet: sheet.cloned(),
        key: key.cloned(),
    });
    Ok(())
}
