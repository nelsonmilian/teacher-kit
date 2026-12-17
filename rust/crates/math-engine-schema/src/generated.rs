//! Rechecking a generated lesson must never replace a changed student task,
//! solution, answer, program or diagram.
use crate::verify::ItemCheckResult;
use math_engine_core::Value;
use serde_json::{json, Value as Json};

pub fn checked(
    id: &str,
    raw: &Json,
    lesson: Json,
    answer: Value,
    derivation: Json,
) -> Result<ItemCheckResult, String> {
    for (key, value) in raw.as_object().ok_or("expected a problem")? {
        if matches!(key.as_str(), "id" | "level" | "form" | "math")
            || (key == "text" && value == &json!({}))
        {
            continue;
        }
        if lesson.get(key) != Some(value) {
            return Err(format!("{key} disagrees with the assigned lesson"));
        }
    }
    Ok(ItemCheckResult {
        id: id.to_string(),
        ok: true,
        computed: Some(answer.to_string()),
        worked: Some(answer),
        derivation: Some(derivation),
        lesson: Some(lesson),
        ..Default::default()
    })
}
