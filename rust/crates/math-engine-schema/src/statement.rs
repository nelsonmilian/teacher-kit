//! A problem's `math`: the statement of a lesson the engine generates and checks, an equation to isolate or a power to
//! take the roots of. Any other math a problem asks about is written in its text and worked out by its check.
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "operation", rename_all = "snake_case", deny_unknown_fields)]
pub enum Statement {
    Isolate(crate::linear::Lesson),
    PowerRoots(crate::power::Lesson),
    AddLikeFractions(crate::fractions::Lesson),
}
