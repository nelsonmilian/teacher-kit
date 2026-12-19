use std::collections::BTreeMap;

use math_engine_core::ShowAs;
use serde::{Deserialize, Serialize};
use serde_json::Value as JsonValue;

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum Grade {
    Number(u16),
    Code(String),
}

/// What checks a pack's answers: the math engine's language, the one checker there is. `checker = "js"`, or any
/// other, is refused by name, as `src/pack_file.py` refuses it, and never run as something else.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum CheckerKind {
    Dsl,
}

/// What the kit says of a checker other than "dsl", in the words `src/pack_file.py` says it in.
pub const CHECKER_SAID: &str = "checker is \"dsl\" or left out: a check is written in the math engine's language \
                                (reference/math-engine.md), and JavaScript checks are no longer run";

impl<'de> Deserialize<'de> for CheckerKind {
    fn deserialize<D: serde::Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        let said = String::deserialize(d)?;
        if said == "dsl" {
            Ok(Self::Dsl)
        } else {
            Err(serde::de::Error::custom(format!("{CHECKER_SAID}, not {said:?}.")))
        }
    }
}

/// What a letter of the checks stands for: letters = { x = "positive" }. A letter left out is any real number.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum LetterKind {
    Positive,
}

/// The letters a pack, a problem, a part, an example or a quick check says are above zero.
pub type Letters = BTreeMap<String, LetterKind>;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Paper {
    Letter,
    A4,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SheetKind {
    Young,
    Book,
    Drill,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Strip {
    Ruler,
    Field,
    Pitch,
    Band,
    None,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Orientation {
    Portrait,
    Landscape,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum WorkSpace {
    Grid,
    Blank,
    Lined,
    None,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BookStyle {
    Classic,
    Storybook,
    Playful,
    Minimal,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BookFrame {
    None,
    Line,
    Double,
    Rounded,
    Dashed,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ArtPosition {
    Auto,
    Top,
    Bottom,
    Left,
    Right,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Level {
    Practice,
    Stretch,
    Challenge,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Form {
    Direct,
    Missing,
    Backwards,
    Compare,
    Mistake,
    Always,
    Cases,
    Most,
    Pattern,
}

pub type LangMap = BTreeMap<String, String>;
pub type LangListMap = BTreeMap<String, Vec<String>>;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum ThemeSpec {
    Name(String),
    Table(ThemeTable),
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ThemeTable {
    pub base: Option<String>,
    pub name: Option<LangMap>,
    pub accent: Option<String>,
    pub accent2: Option<String>,
    pub tint: Option<String>,
    pub font: Option<String>,
    pub emblem: Option<String>,
    pub strip: Option<Strip>,
    pub banner: Option<String>,
    pub levels: Option<BTreeMap<String, LangMap>>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct LayoutTable {
    pub orientation: Option<Orientation>,
    pub css: Option<String>,
    pub one_per_page: Option<bool>,
    pub work_space: Option<WorkSpace>,
    pub style: Option<BookStyle>,
    pub frame: Option<BookFrame>,
    pub art_position: Option<ArtPosition>,
    pub chapter_pages: Option<bool>,
    pub answers_per_page: Option<u8>,
    pub script: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum AnswerValue {
    String(String),
    Int(i64),
    Float(f64),
    PerLang(LangMap),
}

impl AnswerValue {
    pub fn as_str_for(&self, lang: &str) -> Option<String> {
        match self {
            AnswerValue::String(s) => Some(s.clone()),
            AnswerValue::Int(n) => Some(n.to_string()),
            AnswerValue::Float(x) => Some(x.to_string()),
            AnswerValue::PerLang(map) => map.get(lang).cloned().or_else(|| map.values().next().cloned()),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum UnitSpec {
    Simple(String),
    Plural(BTreeMap<String, String>),
}

impl UnitSpec {
    pub fn primary(&self) -> Option<&str> {
        match self {
            UnitSpec::Simple(s) => Some(s.as_str()),
            UnitSpec::Plural(m) => m.get("other").or_else(|| m.values().next()).map(String::as_str),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum ExampleField {
    Disabled(bool),
    Single(Box<ExampleSpec>),
    Many(Vec<ExampleSpec>),
}

impl ExampleField {
    pub fn items(&self) -> Vec<&ExampleSpec> {
        match self {
            ExampleField::Disabled(_) => Vec::new(),
            ExampleField::Single(e) => vec![e.as_ref()],
            ExampleField::Many(list) => list.iter().collect(),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ExampleMethod {
    pub name: LangMap,
    pub steps: LangListMap,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ExampleSpec {
    pub answer: AnswerValue,
    pub show_as: Option<ShowAs>,
    pub unit: Option<BTreeMap<String, UnitSpec>>,
    pub check: String,
    pub cross_check: Option<String>,
    pub given: Option<JsonValue>,
    pub text: LangMap,
    pub steps: Option<LangListMap>,
    pub figure: Option<JsonValue>,
    #[serde(skip)]
    pub(crate) figure_template: Option<JsonValue>,
    pub method: Option<Vec<ExampleMethod>>,
    pub letters: Option<Letters>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct TrapSpec {
    pub gives: String,
    pub mistake: Option<LangMap>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum TrapField {
    One(TrapSpec),
    Many(Vec<TrapSpec>),
    Expr(String),
}

impl TrapField {
    pub fn list(&self) -> Vec<TrapSpec> {
        match self {
            TrapField::One(t) => vec![t.clone()],
            TrapField::Many(v) => v.clone(),
            TrapField::Expr(s) => vec![TrapSpec {
                gives: s.clone(),
                mistake: None,
            }],
        }
    }
}

/// The form a student must supply, independently of the key's display style.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum Response {
    Mixed {},
    Scientific { figures: Option<u8> },
    Expanded {},
    Factored {},
    Isolated { variable: char },
    Decimal {},
    Money {},
    Fraction { denominator: Option<u64>, simplified: Option<bool> },
    List {},
    Set {},
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ProblemSpec {
    pub id: String,
    pub level: Option<Level>,
    pub form: Option<Form>,
    pub open: Option<bool>,
    pub answer: Option<AnswerValue>,
    pub show_as: Option<ShowAs>,
    pub unit: Option<BTreeMap<String, UnitSpec>>,
    pub check: Option<String>,
    pub cross_check: Option<String>,
    pub trap: Option<TrapField>,
    pub given: Option<JsonValue>,
    #[serde(default)]
    pub text: LangMap,
    pub hints: Option<LangListMap>,
    pub solution: Option<LangListMap>,
    pub work: Option<LangMap>,
    pub steps: Option<LangListMap>,
    pub key_steps: Option<LangListMap>,
    pub look_for: Option<LangListMap>,
    pub figure: Option<JsonValue>,
    #[serde(skip)]
    pub(crate) figure_template: Option<JsonValue>,
    pub key_figure: Option<JsonValue>,
    pub choices: Option<JsonValue>,
    pub varies: Option<bool>,
    pub wrong: Option<JsonValue>,
    pub within: Option<JsonValue>,
    pub response: Option<Response>,
    pub math: Option<crate::statement::Statement>,
    pub letters: Option<Letters>,
    pub part: Option<Vec<JsonValue>>,
    pub prove: Option<JsonValue>,
    pub proof: Option<JsonValue>,
    pub proof_show: Option<String>,
    pub version: Option<Vec<JsonValue>>,
    pub chapter: Option<String>,
    pub story: Option<LangMap>,
    pub for_adult: Option<LangMap>,
    pub art: Option<JsonValue>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Pack {
    pub checker: Option<CheckerKind>,
    pub letters: Option<Letters>,
    pub langs: Option<Vec<String>>,
    pub default_lang: Option<String>,
    pub grade: Option<Grade>,
    pub title: Option<LangMap>,
    pub focus: Option<LangMap>,
    pub theme: Option<ThemeSpec>,
    pub things: Option<JsonValue>,
    pub words: Option<JsonValue>,
    pub number_words: Option<JsonValue>,
    pub numbers: Option<JsonValue>,
    pub sheet: Option<SheetKind>,
    pub minutes: Option<u16>,
    pub in_colour: Option<bool>,
    pub paper: Option<Paper>,
    pub layout: Option<LayoutTable>,
    pub for_adult: Option<LangMap>,
    pub example: Option<ExampleField>,
    #[serde(default)]
    pub problem: Vec<ProblemSpec>,
    #[serde(default)]
    pub activity: Vec<JsonValue>,
    #[serde(default)]
    pub material: Vec<JsonValue>,
    pub cover: Option<JsonValue>,
    #[serde(default)]
    pub chapter: Vec<JsonValue>,
}

impl Pack {
    /// Python has already filled and validated the pictures. Retain their sources only on
    /// this internal JSON path, leaving the authored TOML schema and serialized pack alone.
    pub fn from_loaded_json(mut raw: JsonValue) -> Result<Self, serde_json::Error> {
        fn take(item: &mut JsonValue) -> Option<JsonValue> {
            item.as_object_mut()?.remove("_figure_template")
        }
        let examples = match raw.get_mut("example") {
            Some(JsonValue::Array(items)) => items.iter_mut().map(take).collect(),
            Some(item) => vec![take(item)],
            None => Vec::new(),
        };
        let problems: Vec<_> = raw.get_mut("problem").and_then(JsonValue::as_array_mut)
            .into_iter().flatten().map(take).collect();
        let mut pack: Pack = serde_json::from_value(raw)?;
        let items: &mut [ExampleSpec] = match &mut pack.example {
            Some(ExampleField::Single(item)) => std::slice::from_mut(item.as_mut()),
            Some(ExampleField::Many(items)) => items,
            _ => &mut [],
        };
        for (item, source) in items.iter_mut().zip(examples) {
            item.figure_template = source;
        }
        for (item, source) in pack.problem.iter_mut().zip(problems) {
            item.figure_template = source;
        }
        Ok(pack)
    }

    pub fn languages(&self) -> Vec<String> {
        self.langs
            .clone()
            .filter(|l| !l.is_empty())
            .unwrap_or_else(|| vec!["en".to_string()])
    }

    pub fn is_book(&self) -> bool {
        self.sheet == Some(SheetKind::Book)
    }

    pub fn is_young(&self) -> bool {
        matches!(self.sheet, Some(SheetKind::Young | SheetKind::Book))
    }

    pub fn is_drill(&self) -> bool {
        self.sheet == Some(SheetKind::Drill)
    }
}
