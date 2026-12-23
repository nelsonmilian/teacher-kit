use std::collections::BTreeMap;

use math_engine_core::Value;
use serde::{Deserialize, Serialize};
use serde_json::Value as JsonValue;

#[derive(Clone, Debug, Default, Deserialize)]
pub struct GradeRequest {
    pub problem: GradeProblem,
    pub typed: JsonValue,
    #[serde(default)]
    pub options: GradeOptions,
}

#[derive(Clone, Debug, Default, Deserialize)]
pub struct GradeProblem {
    #[serde(default)]
    pub id: Option<String>,
    #[serde(default)]
    pub answer: Option<JsonValue>,
    #[serde(default)]
    pub show_as: Option<String>,
    #[serde(default)]
    pub response: Option<ResponseRule>,
    #[serde(default)]
    pub within: Option<JsonValue>,
    #[serde(default)]
    pub unit: Option<JsonValue>,
    #[serde(default)]
    pub choices: Option<JsonValue>,
    #[serde(default)]
    pub open: Option<bool>,
    #[serde(default)]
    pub proof: Option<JsonValue>,
    #[serde(default)]
    pub varies: Option<bool>,
    #[serde(default)]
    pub math: Option<MathTask>,
    #[serde(default)]
    pub letters: Option<BTreeMap<String, String>>,
    #[serde(default)]
    pub language: Option<String>,
    #[serde(default)]
    pub text: Option<JsonValue>,
    /// The problem's given values, as text: what `{given.a}` in its prompt stands for.
    #[serde(default, deserialize_with = "de_opt_given")]
    pub given: Option<BTreeMap<String, String>>,
}

fn de_opt_given<'de, D>(d: D) -> Result<Option<BTreeMap<String, String>>, D::Error>
where
    D: serde::Deserializer<'de>,
{
    let raw: Option<JsonValue> = Option::deserialize(d)?;
    let Some(JsonValue::Object(map)) = raw else {
        return Ok(None);
    };
    let mut out = BTreeMap::new();
    for (k, v) in map {
        match v {
            JsonValue::String(s) => {
                out.insert(k, s);
            }
            JsonValue::Number(n) => {
                out.insert(k, n.to_string());
            }
            _ => {}
        }
    }
    Ok(Some(out))
}

fn de_opt_u64<'de, D>(d: D) -> Result<Option<u64>, D::Error>
where
    D: serde::Deserializer<'de>,
{
    let raw: Option<JsonValue> = Option::deserialize(d)?;
    match raw {
        None | Some(JsonValue::Null) => Ok(None),
        Some(JsonValue::Number(n)) => Ok(n.as_u64()),
        Some(JsonValue::String(s)) => Ok(s.trim().parse::<u64>().ok()),
        _ => Ok(None),
    }
}

#[derive(Clone, Debug, Default, Deserialize, Serialize, PartialEq, Eq)]
pub struct ResponseRule {
    pub kind: String,
    #[serde(default, deserialize_with = "de_opt_u64")]
    pub denominator: Option<u64>,
    #[serde(default)]
    pub simplified: Option<bool>,
    #[serde(default)]
    pub figures: Option<usize>,
    #[serde(default)]
    pub variable: Option<String>,
    #[serde(default)]
    pub form: Option<String>,
    #[serde(default)]
    pub side: Option<String>,
}

#[derive(Clone, Debug, Default, Deserialize)]
pub struct MathTask {
    #[serde(default)]
    pub operation: Option<String>,
    #[serde(default)]
    pub statement: Option<String>,
    #[serde(default)]
    pub prompt: Option<String>,
    #[serde(default)]
    pub graph: Option<bool>,
}

#[derive(Clone, Debug, Default, Deserialize)]
pub struct GradeOptions {
    #[serde(default)]
    pub language: Option<String>,
    #[serde(default, alias = "sourceLanguage")]
    pub source_language: Option<String>,
    #[serde(default)]
    pub numbers: Option<JsonValue>,
    #[serde(default)]
    pub letters: Option<BTreeMap<String, String>>,
    #[serde(default)]
    pub model: Option<String>,
    #[serde(default)]
    pub meaning: Option<String>,
    #[serde(default)]
    pub shade: Option<Vec<String>>,
    #[serde(default)]
    pub result: Option<GradeResult>,
}

#[derive(Clone, Debug, Default, Deserialize)]
pub struct GradeResult {
    #[serde(default)]
    pub ok: Option<bool>,
    #[serde(default)]
    pub worked: Option<JsonValue>,
    #[serde(default)]
    pub structure: Option<String>,
    #[serde(default, alias = "anyOrder")]
    pub any_order: Option<bool>,
    #[serde(default)]
    pub region: Option<bool>,
    #[serde(default)]
    pub matrix: Option<Vec<Vec<JsonValue>>>,
    #[serde(default)]
    pub coordinates: Option<CoordData>,
    #[serde(default)]
    pub clock: Option<ClockData>,
    #[serde(default)]
    pub ratio: Option<Vec<JsonValue>>,
    #[serde(default, alias = "factorMode")]
    pub factor_mode: Option<String>,
    #[serde(default)]
    pub response: Option<ResponseRule>,
    #[serde(default)]
    pub division: Option<Vec<String>>,
    #[serde(default, alias = "primitiveLetters")]
    pub primitive_letters: Option<Vec<String>>,
    #[serde(default, alias = "anyForm")]
    pub any_form: Option<bool>,
    #[serde(default)]
    pub derivation: Option<JsonValue>,
}

#[derive(Clone, Debug, Deserialize)]
pub struct CoordData {
    #[serde(default)]
    pub vector: bool,
    #[serde(default)]
    pub parts: Vec<JsonValue>,
}

#[derive(Clone, Debug, Deserialize)]
pub struct ClockData {
    pub minutes: i32,
    pub style: String,
}

impl GradeResult {
    pub fn is_ok(&self) -> bool {
        self.ok == Some(true)
    }
    pub fn worked_value(&self) -> Option<Value> {
        let raw = self.worked.as_ref()?;
        serde_json::from_value::<Value>(raw.clone()).ok()
    }
    pub fn worked_kind(&self) -> Option<&str> {
        self.worked.as_ref()?.get("kind")?.as_str()
    }
    pub fn worked_form(&self) -> Option<&str> {
        self.worked.as_ref()?.get("value")?.get("form")?.as_str()
    }
    /// Resolve structural kind from either `worked` (native Rust report) or `structure` (legacy/adapter field).
    pub fn effective_structure(&self) -> Option<String> {
        if let Some(s) = &self.structure {
            return Some(s.clone());
        }
        match self.worked_kind() {
            Some("structured") => match self.worked_form() {
                Some("sequence" | "equivalent" | "equation") | None => None,
                Some("notation") => {
                    let sigma = self
                        .worked
                        .as_ref()
                        .and_then(|w| w.get("value"))
                        .and_then(|v| v.get("sigma"))
                        .and_then(JsonValue::as_bool)
                        .unwrap_or(false);
                    Some(if sigma { "sigma" } else { "integral" }.into())
                }
                Some(form) => Some(form.to_string()),
            },
            Some("formula") => Some("formula".into()),
            Some("set") => {
                let items = self.worked.as_ref()?.get("value")?.as_array()?;
                if items.len() == 1
                    && items[0].get("kind").and_then(JsonValue::as_str) == Some("structured")
                    && items[0]
                        .get("value")
                        .and_then(|v| v.get("form"))
                        .and_then(JsonValue::as_str)
                        == Some("exact_point")
                {
                    return Some("exact_point".into());
                }
                None
            }
            _ => None,
        }
    }
    pub fn effective_any_order(&self) -> bool {
        if let Some(v) = self.any_order {
            return v;
        }
        match self.worked_kind() {
            Some("set") => true,
            Some("structured") if self.worked_form() == Some("sequence") => {
                !self
                    .worked
                    .as_ref()
                    .and_then(|w| w.get("value"))
                    .and_then(|v| v.get("ordered"))
                    .and_then(JsonValue::as_bool)
                    .unwrap_or(true)
            }
            _ => false,
        }
    }
    pub fn effective_any_form(&self) -> bool {
        self.any_form == Some(true)
            || (self.worked_kind() == Some("structured") && self.worked_form() == Some("equivalent"))
    }
    pub fn effective_region(&self) -> bool {
        self.region == Some(true) || matches!(self.worked_kind(), Some("region" | "interval"))
    }
    pub fn effective_response(&self) -> Option<ResponseRule> {
        if let Some(r) = &self.response {
            return Some(r.clone());
        }
        match self.worked_kind() {
            Some("factored") => Some(ResponseRule {
                kind: "factored".into(),
                ..Default::default()
            }),
            Some("written") if self.worked_form() == Some("fraction") => {
                let val = self.worked.as_ref()?.get("value")?;
                if val.get("whole").is_none_or(JsonValue::is_null) {
                    let denom = val
                        .get("bottom")
                        .and_then(|b| b.as_str().and_then(|s| s.parse::<u64>().ok()).or_else(|| b.as_u64()))?;
                    return Some(ResponseRule {
                        kind: "fraction".into(),
                        denominator: Some(denom),
                        ..Default::default()
                    });
                }
                None
            }
            _ => None,
        }
    }
    pub fn effective_factor_mode(&self) -> Option<String> {
        if let Some(m) = &self.factor_mode {
            return Some(m.clone());
        }
        if self.worked_kind() == Some("factored") {
            let val = self.worked.as_ref()?.get("value")?;
            if let Some(m) = val.get("mode").and_then(JsonValue::as_str) {
                return Some(m.to_string());
            }
            if val.get("only_common").and_then(JsonValue::as_bool) == Some(true) {
                return Some("gcf".into());
            }
        }
        None
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct GradeResponse {
    pub grade: Option<String>,
}

impl GradeResponse {
    pub fn none() -> Self {
        Self { grade: None }
    }
    pub fn of(code: &str) -> Self {
        Self {
            grade: Some(code.to_string()),
        }
    }
}

#[derive(Clone, Debug, Deserialize)]
pub struct EndpointRequest {
    pub text: String,
    #[serde(default)]
    pub numbers: Option<JsonValue>,
    #[serde(default)]
    pub language: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct EndpointResponse {
    pub ok: bool,
    pub value: Option<f64>,
    pub exact: Option<String>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn given_deserializes_numbers_and_strings_and_skips_other_json_values() {
        let p: GradeProblem = serde_json::from_str(
            r#"{"given":{"a":2,"b":-3.5,"s":"7/8","xs":[1,2],"flag":true,"empty":null}}"#,
        )
        .expect("raw pack given should deserialize");
        let g = p.given.expect("given map present");
        assert_eq!(g.get("a").map(String::as_str), Some("2"));
        assert_eq!(g.get("b").map(String::as_str), Some("-3.5"));
        assert_eq!(g.get("s").map(String::as_str), Some("7/8"));
        assert!(!g.contains_key("xs") && !g.contains_key("flag") && !g.contains_key("empty"));
    }
}
