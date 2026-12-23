//! Compare box plots drawn on a worksheet or key against the problem's data lists.
//! The renderer receives the box-plot rows we checked so it can detect stale drawings.
use math_engine_core::stats::quartiles_with_mode;
use math_engine_core::Rational;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value as Json};

use crate::verify::ItemCheckResult;

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct BoxPlotCheck {
    pub sheet: Option<Json>,
    pub key: Option<Json>,
}

struct DataList {
    name: String,
    values: Vec<Rational>,
}

struct Summary {
    five: [Rational; 5],
    whiskers: [Rational; 2],
    outliers: Vec<Rational>,
}

/// Resolve an exact `{given.name}` placeholder to its raw JSON value without
/// comma-formatting large numbers or flattening arrays.
fn resolve_given<'a>(value: &'a Json, given: Option<&'a Json>) -> &'a Json {
    if let Some(name) = value
        .as_str()
        .and_then(|s| s.trim().strip_prefix("{given.").and_then(|r| r.strip_suffix('}')))
    {
        if !name.is_empty()
            && name.starts_with(|c: char| c.is_ascii_lowercase())
            && name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_')
        {
            if let Some(found) = given.and_then(|g| g.get(name)) {
                return found;
            }
        }
    }
    value
}

/// Match JS `WRITTEN_NUMBER = /^-?(\d+|\d+\/\d+|\d+ \d+\/\d+|\d+\.\d+)$/`.
fn is_written_number(s: &str) -> bool {
    let body = s.strip_prefix('-').unwrap_or(s);
    if body.is_empty() {
        return false;
    }
    let digits = |part: &str| !part.is_empty() && part.bytes().all(|b| b.is_ascii_digit());
    let frac = |part: &str| {
        part.split_once('/')
            .is_some_and(|(num, den)| digits(num) && digits(den))
    };
    if digits(body) || frac(body) {
        return true;
    }
    if let Some((whole, rest)) = body.split_once(' ') {
        return digits(whole) && frac(rest);
    }
    if let Some((whole, tail)) = body.split_once('.') {
        return digits(whole) && digits(tail);
    }
    false
}

/// Parse an exact number from a picture or data list entry, matching `number_line.rs`
/// for JSON numbers and JS `WRITTEN_NUMBER` for strings.
fn pictured(v: &Json) -> Option<Rational> {
    let text = match v {
        Json::String(s) => {
            let trimmed = s.trim();
            if !is_written_number(trimmed) {
                return None;
            }
            trimmed.to_string()
        }
        Json::Number(n) => n.to_string(),
        _ => return None,
    };
    if text.len() > 512 {
        return None;
    }
    Rational::parse_written(&text).ok()
}

fn data_lists(given: Option<&Json>) -> Vec<DataList> {
    let Some(map) = given.and_then(Json::as_object) else {
        return Vec::new();
    };
    let mut lists = Vec::new();
    for (name, val) in map {
        let Some(arr) = val.as_array() else {
            continue;
        };
        if arr.len() < 4 {
            continue;
        }
        if let Some(values) = arr.iter().map(pictured).collect::<Option<Vec<_>>>() {
            lists.push(DataList {
                name: name.clone(),
                values,
            });
        }
    }
    lists
}

fn format_list(values: &[Rational]) -> String {
    values
        .iter()
        .map(Rational::format_fraction)
        .collect::<Vec<_>>()
        .join(", ")
}

fn summary(data: &[Rational], inclusive: bool) -> Result<Summary, String> {
    let mut sorted = data.to_vec();
    sorted.sort();
    let (q1, median, q3, iqr) =
        quartiles_with_mode(&sorted, inclusive).map_err(|e| e.to_string())?;
    let three_halves = Rational::from_i64(3)
        .checked_div(&Rational::from_i64(2))
        .map_err(|e| e.to_string())?;
    let reach = iqr * three_halves;
    let low_fence = q1.clone() - reach.clone();
    let high_fence = q3.clone() + reach;

    let mut inside = Vec::new();
    let mut outliers = Vec::new();
    for x in &sorted {
        if *x < low_fence || *x > high_fence {
            outliers.push(x.clone());
        } else {
            inside.push(x.clone());
        }
    }

    let min = sorted[0].clone();
    let max = sorted[sorted.len() - 1].clone();
    let whisker_low = inside.first().cloned().unwrap_or_else(|| min.clone());
    let whisker_high = inside.last().cloned().unwrap_or_else(|| max.clone());

    Ok(Summary {
        five: [min, q1, median, q3, max],
        whiskers: [whisker_low, whisker_high],
        outliers,
    })
}

fn parse_five(raw: &Json, given: Option<&Json>) -> Option<[Rational; 5]> {
    let arr = resolve_given(raw, given).as_array()?;
    if arr.len() != 5 {
        return None;
    }
    let mut out = Vec::with_capacity(5);
    for item in arr {
        out.push(pictured(resolve_given(item, given))?);
    }
    out.try_into().ok()
}

fn parse_outliers(raw: Option<&Json>, given: Option<&Json>) -> Vec<Rational> {
    let Some(arr) = raw.and_then(|v| resolve_given(v, given).as_array()) else {
        return Vec::new();
    };
    let mut out = Vec::with_capacity(arr.len());
    for item in arr {
        let Some(val) = pictured(resolve_given(item, given)) else {
            return Vec::new();
        };
        out.push(val);
    }
    out.sort();
    out
}

fn snapshot(figure: &Json, given: Option<&Json>) -> Option<Json> {
    let obj = figure.as_object()?;
    let box_plot = obj.get("box_plot")?;
    if !resolve_given(box_plot, given).is_array() {
        return None;
    }
    let mut map = Map::new();
    map.insert("box_plot".into(), box_plot.clone());
    if let Some(outliers) = obj.get("outliers") {
        map.insert("outliers".into(), outliers.clone());
    }
    Some(Json::Object(map))
}

fn check_side(
    label: &str,
    figure: &Json,
    given: Option<&Json>,
    lists: &[DataList],
    doubts: &mut Vec<String>,
) -> Result<(), String> {
    let Some(obj) = figure.as_object() else {
        return Ok(());
    };
    let Some(raw_box) = obj.get("box_plot") else {
        return Ok(());
    };
    let box_val = resolve_given(raw_box, given);
    let Some(box_arr) = box_val.as_array() else {
        return Ok(());
    };
    let several = box_arr
        .first()
        .is_some_and(|first| resolve_given(first, given).is_array());
    let plots: &[Json] = if several {
        box_arr.as_slice()
    } else {
        std::slice::from_ref(box_val)
    };
    let raw_outliers = obj.get("outliers").map(|v| resolve_given(v, given));
    let beyond: &[Json] = match raw_outliers {
        None => &[],
        Some(v) if several => v.as_array().map_or(&[], Vec::as_slice),
        Some(v) => std::slice::from_ref(v),
    };

    for (n, raw_plot) in plots.iter().enumerate() {
        let Some(five) = parse_five(raw_plot, given) else {
            continue;
        };
        let marked = parse_outliers(beyond.get(n), given);
        let has_marked = !marked.is_empty();

        // The list a plot most likely draws is the one in its place when counts match.
        let order: Vec<usize> = if lists.len() == plots.len() {
            std::iter::once(n)
                .chain((0..lists.len()).filter(|&i| i != n))
                .collect()
        } else {
            (0..lists.len()).collect()
        };

        let mut near: Option<(&str, [Rational; 5], Vec<Rational>)> = None;
        let mut matched = false;
        'search: for idx in order {
            let list = &lists[idx];
            for inclusive in [false, true] {
                let stats = summary(&list.values, inclusive)?;
                let (real, far) = if has_marked {
                    (
                        [
                            stats.whiskers[0].clone(),
                            stats.five[1].clone(),
                            stats.five[2].clone(),
                            stats.five[3].clone(),
                            stats.whiskers[1].clone(),
                        ],
                        stats.outliers,
                    )
                } else {
                    (stats.five, Vec::new())
                };
                let fits = real == five && far == marked;
                if near.is_none() {
                    near = Some((list.name.as_str(), real, far));
                }
                if fits {
                    matched = true;
                    break 'search;
                }
            }
        }
        if matched {
            continue;
        }
        if let Some((name, real_five, real_far)) = near {
            let drawn_marked = if has_marked {
                format!(" with {} marked as outliers", format_list(&marked))
            } else {
                String::new()
            };
            let real_marked = if has_marked {
                if real_far.is_empty() {
                    ", with no outliers".to_string()
                } else {
                    format!(", with {} beyond them", format_list(&real_far))
                }
            } else {
                String::new()
            };
            let hint = if has_marked {
                format!("Data(given.{name}).whiskers(), .q1(), .median(), .q3() and .outliers() in the check find them.")
            } else {
                format!("Data(given.{name}).five() in the check finds them.")
            };
            doubts.push(format!(
                "{label} draws a box plot of {}{drawn_marked}, and the five numbers of given.{name} are {}{real_marked}. Draw the box plot the data gives: {hint}",
                format_list(&five),
                format_list(&real_five),
            ));
        }
    }
    Ok(())
}

pub(crate) fn check(
    raw: &Json,
    given: Option<&Json>,
    result: &mut ItemCheckResult,
) -> Result<(), String> {
    let source = result.lesson.as_ref().unwrap_or(raw);
    let sheet = snapshot(&source["figure"], given);
    let key = snapshot(&source["key_figure"], given);
    if sheet.is_none() && key.is_none() {
        return Ok(());
    }
    let lists = data_lists(given);
    if lists.is_empty() {
        return Ok(());
    }
    if sheet.is_some() {
        check_side(
            "The worksheet's picture",
            &source["figure"],
            given,
            &lists,
            &mut result.doubts,
        )?;
    }
    if key.is_some() {
        check_side(
            "key_figure",
            &source["key_figure"],
            given,
            &lists,
            &mut result.doubts,
        )?;
    }
    result.box_plot = Some(BoxPlotCheck { sheet, key });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn run_check(raw: Json, given: Option<Json>) -> ItemCheckResult {
        let mut result = ItemCheckResult::default();
        check(&raw, given.as_ref(), &mut result).unwrap();
        result
    }

    #[test]
    fn validates_exclusive_inclusive_and_exact_doubt_strings() {
        let scores = json!([10, 30, 34, 38, 40, 42, 44, 46, 48, 50, 52, 56, 60, 85]);
        let times = json!([75, 61, 90, 70, 84, 72, 80]);
        let two_a = json!([2, 4, 5, 7, 8, 9, 12]);
        let two_b = json!([4, 5, 6, 8, 10, 11, 14]);
        let fence_on = json!([4, 10, 10, 12, 14, 14, 14, 20]);
        let fence_out = json!([3, 10, 10, 12, 14, 14, 14, 21]);
        let mixed = json!(["1/2", "1", "1.5", "2 1/2"]);

        let cases: Vec<(&str, Json, Option<Json>, &[&str], bool)> = vec![
            // Valid exclusive & inclusive box plots
            (
                "exclusive key_figure ok",
                json!({ "key_figure": { "box_plot": [61, 70, 75, 84, 90] } }),
                Some(json!({ "times": times })),
                &[],
                true,
            ),
            (
                "inclusive key_figure ok",
                json!({ "key_figure": { "box_plot": [61, 71, 75, 82, 90] } }),
                Some(json!({ "times": times })),
                &[],
                true,
            ),
            // Exact doubt string for key_figure mismatch (ties.test.mjs)
            (
                "wrong Q1 on key_figure",
                json!({ "key_figure": { "box_plot": [61, 72, 75, 84, 90] } }),
                Some(json!({ "times": times })),
                &["key_figure draws a box plot of 61, 72, 75, 84, 90, and the five numbers of given.times are 61, 70, 75, 84, 90. Draw the box plot the data gives: Data(given.times).five() in the check finds them."],
                true,
            ),
            // Wrong median / Q3 / min / max without outliers
            (
                "wrong median",
                json!({ "figure": { "box_plot": [61, 70, 76, 84, 90] } }),
                Some(json!({ "times": times })),
                &["The worksheet's picture draws a box plot of 61, 70, 76, 84, 90, and the five numbers of given.times are 61, 70, 75, 84, 90. Draw the box plot the data gives: Data(given.times).five() in the check finds them."],
                true,
            ),
            (
                "wrong Q3",
                json!({ "figure": { "box_plot": [61, 70, 75, 83, 90] } }),
                Some(json!({ "times": times })),
                &["The worksheet's picture draws a box plot of 61, 70, 75, 83, 90, and the five numbers of given.times are 61, 70, 75, 84, 90. Draw the box plot the data gives: Data(given.times).five() in the check finds them."],
                true,
            ),
            (
                "wrong min",
                json!({ "figure": { "box_plot": [60, 70, 75, 84, 90] } }),
                Some(json!({ "times": times })),
                &["The worksheet's picture draws a box plot of 60, 70, 75, 84, 90, and the five numbers of given.times are 61, 70, 75, 84, 90. Draw the box plot the data gives: Data(given.times).five() in the check finds them."],
                true,
            ),
            (
                "wrong max",
                json!({ "figure": { "box_plot": [61, 70, 75, 84, 92] } }),
                Some(json!({ "times": times })),
                &["The worksheet's picture draws a box plot of 61, 70, 75, 84, 92, and the five numbers of given.times are 61, 70, 75, 84, 90. Draw the box plot the data gives: Data(given.times).five() in the check finds them."],
                true,
            ),
            // Whiskers & outliers (data.test.mjs)
            (
                "valid whiskers and outliers",
                json!({ "figure": { "box_plot": [30, 38, 45, 52, 60], "outliers": [85, 10] } }),
                Some(json!({ "d": scores })),
                &[],
                true,
            ),
            (
                "valid without marking outliers",
                json!({ "figure": { "box_plot": [10, 38, 45, 52, 85] } }),
                Some(json!({ "d": scores })),
                &[],
                true,
            ),
            (
                "missing outlier exact doubt",
                json!({ "figure": { "box_plot": [30, 38, 45, 52, 60], "outliers": [10] } }),
                Some(json!({ "d": scores })),
                &["The worksheet's picture draws a box plot of 30, 38, 45, 52, 60 with 10 marked as outliers, and the five numbers of given.d are 30, 38, 45, 52, 60, with 10, 85 beyond them. Draw the box plot the data gives: Data(given.d).whiskers(), .q1(), .median(), .q3() and .outliers() in the check find them."],
                true,
            ),
            (
                "extra outlier",
                json!({ "figure": { "box_plot": [30, 38, 45, 52, 60], "outliers": [10, 20, 85] } }),
                Some(json!({ "d": scores })),
                &["The worksheet's picture draws a box plot of 30, 38, 45, 52, 60 with 10, 20, 85 marked as outliers, and the five numbers of given.d are 30, 38, 45, 52, 60, with 10, 85 beyond them. Draw the box plot the data gives: Data(given.d).whiskers(), .q1(), .median(), .q3() and .outliers() in the check find them."],
                true,
            ),
            (
                "wrong lower whisker with outliers",
                json!({ "figure": { "box_plot": [10, 38, 45, 52, 60], "outliers": [10, 85] } }),
                Some(json!({ "d": scores })),
                &["The worksheet's picture draws a box plot of 10, 38, 45, 52, 60 with 10, 85 marked as outliers, and the five numbers of given.d are 30, 38, 45, 52, 60, with 10, 85 beyond them. Draw the box plot the data gives: Data(given.d).whiskers(), .q1(), .median(), .q3() and .outliers() in the check find them."],
                true,
            ),
            (
                "wrong upper whisker with outliers",
                json!({ "figure": { "box_plot": [30, 38, 45, 52, 85], "outliers": [10, 85] } }),
                Some(json!({ "d": scores })),
                &["The worksheet's picture draws a box plot of 30, 38, 45, 52, 85 with 10, 85 marked as outliers, and the five numbers of given.d are 30, 38, 45, 52, 60, with 10, 85 beyond them. Draw the box plot the data gives: Data(given.d).whiskers(), .q1(), .median(), .q3() and .outliers() in the check find them."],
                true,
            ),
            // 1.5 * IQR fence edge cases (Q1 = 10, Q3 = 14, IQR = 4, fences = [4, 20])
            (
                "exact fence boundary has no outliers",
                json!({ "figure": { "box_plot": [4, 10, 13, 14, 20] } }),
                Some(json!({ "f": fence_on })),
                &[],
                true,
            ),
            (
                "marking exact fence boundary as outlier fails",
                json!({ "figure": { "box_plot": [10, 10, 13, 14, 14], "outliers": [4, 20] } }),
                Some(json!({ "f": fence_on })),
                &["The worksheet's picture draws a box plot of 10, 10, 13, 14, 14 with 4, 20 marked as outliers, and the five numbers of given.f are 4, 10, 13, 14, 20, with no outliers. Draw the box plot the data gives: Data(given.f).whiskers(), .q1(), .median(), .q3() and .outliers() in the check find them."],
                true,
            ),
            (
                "just outside fences are outliers",
                json!({ "figure": { "box_plot": [10, 10, 13, 14, 14], "outliers": [3, 21] } }),
                Some(json!({ "f": fence_out })),
                &[],
                true,
            ),
            // Multiple plots / positional and fallback list matching (data.test.mjs)
            (
                "multiple plots ok",
                json!({ "figure": { "box_plot": [[2, 4, 7, 9, 12], [4, 5, 8, 11, 14]] } }),
                Some(json!({ "a": two_a, "b": two_b })),
                &[],
                true,
            ),
            (
                "multiple plots swapped order still matches",
                json!({ "figure": { "box_plot": [[4, 5, 8, 11, 14], [2, 4, 7, 9, 12]] } }),
                Some(json!({ "a": two_a, "b": two_b })),
                &[],
                true,
            ),
            (
                "multiple plots second mismatch exact doubt",
                json!({ "figure": { "box_plot": [[2, 4, 7, 9, 12], [4, 5, 9, 11, 14]] } }),
                Some(json!({ "a": two_a, "b": two_b })),
                &["The worksheet's picture draws a box plot of 4, 5, 9, 11, 14, and the five numbers of given.b are 4, 5, 8, 11, 14. Draw the box plot the data gives: Data(given.b).five() in the check finds them."],
                true,
            ),
            (
                "multiple plots with per-plot outliers",
                json!({ "figure": { "box_plot": [[30, 38, 45, 52, 60], [2, 4, 7, 9, 12]], "outliers": [[10, 85], []] } }),
                Some(json!({ "a": scores, "b": two_a })),
                &[],
                true,
            ),
            // Fraction, decimal, and mixed-number values
            (
                "fractions decimals mixed numbers ok",
                json!({ "figure": { "box_plot": ["1/2", "0.75", "1 1/4", 2, "2.5"] } }),
                Some(json!({ "d": mixed })),
                &[],
                true,
            ),
            (
                "fractions decimals mixed numbers mismatch formats fractions",
                json!({ "figure": { "box_plot": ["1/2", "1", "5/4", 2, "5/2"] } }),
                Some(json!({ "d": mixed })),
                &["The worksheet's picture draws a box plot of 1/2, 1, 5/4, 2, 5/2, and the five numbers of given.d are 1/2, 3/4, 5/4, 2, 5/2. Draw the box plot the data gives: Data(given.d).five() in the check finds them."],
                true,
            ),
            // {given.*} resolution in box_plot and outliers
            (
                "given placeholders resolve cleanly",
                json!({ "figure": { "box_plot": "{given.plot}", "outliers": "{given.far}" } }),
                Some(json!({ "d": scores, "plot": [30, 38, 45, 52, 60], "far": [10, 85] })),
                &[],
                true,
            ),
            // Short, empty, missing, and malformed lists/plots
            (
                "no given skips check and snapshot",
                json!({ "figure": { "box_plot": [61, 70, 75, 84, 90] } }),
                None,
                &[],
                false,
            ),
            (
                "empty list ignored",
                json!({ "figure": { "box_plot": [1, 2, 3, 4, 5] } }),
                Some(json!({ "d": [] })),
                &[],
                false,
            ),
            (
                "short list (< 4) ignored",
                json!({ "figure": { "box_plot": [1, 2, 3, 4, 5] } }),
                Some(json!({ "d": [1, 2, 3] })),
                &[],
                false,
            ),
            (
                "malformed non-numeric data list ignored",
                json!({ "figure": { "box_plot": [1, 2, 3, 4, 5] } }),
                Some(json!({ "a": [1, "abc", 3, 4], "b": ["$1", "$2", "$3", "$4"], "c": ["1/0", "1", "2", "3"] })),
                &[],
                false,
            ),
            (
                "malformed plot skipped cleanly",
                json!({ "figure": { "box_plot": [61, 70, "?", 84, 90] } }),
                Some(json!({ "times": times })),
                &[],
                true,
            ),
            (
                "non-5-element plot skipped cleanly",
                json!({ "figure": { "box_plot": [61, 70, 75, 84] } }),
                Some(json!({ "times": times })),
                &[],
                true,
            ),
        ];

        for (name, raw, given, expected_doubts, expect_snapshot) in cases {
            let res = run_check(raw.clone(), given.clone());
            assert_eq!(
                res.doubts,
                expected_doubts.iter().map(|s| s.to_string()).collect::<Vec<_>>(),
                "case: {name}"
            );
            assert!(res.errors.is_empty(), "case: {name}: {:?}", res.errors);
            assert_eq!(res.box_plot.is_some(), expect_snapshot, "case: {name}");
        }
    }

    #[test]
    fn snapshot_tracks_sheet_key_and_lesson_override() {
        let times = json!({ "times": [61, 70, 72, 75, 80, 84, 90] });
        let raw = json!({
            "figure": { "box_plot": [61, 70, 75, 84, 90], "scale": [60, 90] },
            "key_figure": { "box_plot": [61, 71, 75, 82, 90], "scale": [60, 90] }
        });
        let res = run_check(raw, Some(times.clone()));
        assert!(res.doubts.is_empty(), "{:?}", res.doubts);
        assert_eq!(
            res.box_plot,
            Some(BoxPlotCheck {
                sheet: Some(json!({ "box_plot": [61, 70, 75, 84, 90] })),
                key: Some(json!({ "box_plot": [61, 71, 75, 82, 90] })),
            })
        );

        let mut with_lesson = ItemCheckResult {
            lesson: Some(json!({
                "key_figure": { "box_plot": [61, 72, 75, 84, 90] }
            })),
            ..Default::default()
        };
        check(&json!({}), Some(&times), &mut with_lesson).unwrap();
        assert_eq!(with_lesson.doubts.len(), 1);
        assert_eq!(
            with_lesson.box_plot,
            Some(BoxPlotCheck {
                sheet: None,
                key: Some(json!({ "box_plot": [61, 72, 75, 84, 90] })),
            })
        );
    }

    #[test]
    fn written_number_filter_matches_js_pictured() {
        for ok in ["0", "61", "-5", "3/4", "-3/4", "1 1/2", "-2 3/4", "1.5", "-0.25"] {
            assert!(is_written_number(ok), "expected {ok:?} to be accepted");
        }
        for bad in ["", "-", "?", "abc", "+5", ".5", "1.", "1.2.3", "1/2/3", "$5", "50%", "1,000", "1e5", "1  1/2"] {
            assert!(!is_written_number(bad), "expected {bad:?} to be rejected");
        }
    }
}
