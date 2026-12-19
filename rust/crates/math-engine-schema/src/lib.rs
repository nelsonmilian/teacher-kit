#![forbid(unsafe_code)]

pub mod stated;
pub mod statement;
mod generated;
mod linear;
mod power;
pub mod proof;
pub mod words;
pub mod types;
pub mod verify;

pub use types::{
    from_toml, ArtPosition, BookFrame, BookStyle, CheckerKind, Form, Grade, LayoutTable, Level, Orientation,
    Pack, Paper, Plan, PlanCheck, PlanLayout, SheetKind, Strip, WorkSpace,
};
pub use verify::{check_pack_with, 
    check_pack, check_pack_toml, check_plan_toml, validate_pack_schema, ItemCheckResult,
    PackCheckReport,
};

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    /// The files of `dir` whose names end in `ending`, read as text.
    fn files(dir: &str, ending: &str) -> Vec<(PathBuf, String)> {
        let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../..").join(dir);
        let mut found: Vec<_> = std::fs::read_dir(&dir)
            .unwrap()
            .map(|entry| entry.unwrap().path())
            .filter(|path| path.to_string_lossy().ends_with(ending))
            .map(|path| {
                let text = std::fs::read_to_string(&path).unwrap();
                (path, text)
            })
            .collect();
        found.sort();
        found
    }

    /// Each sample's file of one name: the samples are written in format version 2.
    fn samples(name: &str) -> Vec<(PathBuf, String)> {
        let samples = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../samples");
        let mut found: Vec<_> = std::fs::read_dir(&samples)
            .unwrap()
            .map(|entry| entry.unwrap().path().join(name))
            .filter(|path| path.exists())
            .map(|path| {
                let text = std::fs::read_to_string(&path).unwrap();
                (path, text)
            })
            .collect();
        found.sort();
        found
    }

    /// A fixture's math, as pack_file.py and lesson_plan.py hand it on: without its format version and [cite].
    fn math_of(src: &str) -> String {
        let mut table: toml::Table = src.parse().unwrap();
        table.remove("format_version");
        table.remove("cite");
        toml::to_string(&table).unwrap()
    }

    #[test]
    fn parses_the_math_of_every_fixture_pack_in_repo() {
        let packs = files("tests/fixtures", "_pack.toml");
        for (path, src) in &packs {
            let pack: Pack = from_toml(&math_of(src), "TOML")
                .unwrap_or_else(|e| panic!("failed to parse {}: {e}", path.display()));
            let errs = validate_pack_schema(&pack);
            assert!(errs.is_empty(), "{}: {errs:?}", path.display());
        }
        assert!(packs.len() >= 30, "expected >= 30 fixture packs, checked {}", packs.len());
    }

    #[test]
    fn parses_the_math_of_every_fixture_plan_in_repo() {
        let plans = files("tests/fixtures", "_plan.toml");
        for (path, src) in &plans {
            let _plan: Plan = from_toml(&math_of(src), "plan TOML")
                .unwrap_or_else(|e| panic!("failed to parse {}: {e}", path.display()));
        }
        assert!(!plans.is_empty(), "expected a fixture plan");
    }

    #[test]
    fn refuses_a_javascript_checker_by_name_and_runs_nothing() {
        let toml = "checker = \"js\"\n[[problem]]\nid = \"p1\"\nanswer = \"2\"\ncheck = \"1 + 1\"\ntext = { en = \"1 + 1\" }\n";
        let said = from_toml::<Pack>(toml, "TOML").unwrap_err();
        assert!(said.contains("JavaScript checks are no longer run, not \"js\""), "{said}");
        let report = check_pack_toml(toml);
        assert!(report.results.is_empty(), "nothing is checked: {:?}", report.results);
        assert!(report.schema_errors.iter().any(|e| e.contains("JavaScript checks are no longer run")), "{:?}", report.schema_errors);
        let json = serde_json::json!({"checker": "js", "problem": []});
        let said = serde_json::from_value::<Pack>(json).unwrap_err().to_string();
        assert!(said.contains("JavaScript checks are no longer run"), "{said}");
        let dsl: Pack = serde_json::from_value(serde_json::json!({"checker": "dsl", "problem": []})).unwrap();
        assert_eq!(dsl.checker, Some(CheckerKind::Dsl));
        assert_eq!(serde_json::to_value(CheckerKind::Dsl).unwrap(), "dsl");
    }

    #[test]
    fn refuses_each_sample_written_in_format_version_two_by_name() {
        // pack_file.py and lesson_plan.py read a sample and hand the engine its math as JSON.
        let pack_files = samples("pack.toml");
        let plan_files = samples("plan.toml");
        for (path, src) in pack_files.iter().chain(plan_files.iter()) {
            let said = if path.ends_with("plan.toml") {
                from_toml::<Plan>(src, "plan TOML").err()
            } else {
                from_toml::<Pack>(src, "TOML").err()
            };
            let said = said.unwrap_or_else(|| panic!("{} was read", path.display()));
            assert!(said.contains("format_version = 2"), "{}: {said}", path.display());
        }
        assert!(pack_files.len() >= 15 && plan_files.len() >= 2);
    }

    #[test]
    fn checks_typed_dsl_aquarium_pack_end_to_end() {
        let toml_src = r#"
grade = 6
langs = ["en"]
paper = "letter"
benchmarks = ["MA.6.GR.2.3", "MA.6.GR.2.4"]

[layout]
one_per_page = true
work_space = "blank"

[title]
en = "Aquarium Builder: Surface Area and Volume"

[[example]]
answer = "94"
figure = { net = "box", edges = [5, 4, 3], unit = "ft" }
unit = { en = "sq ft" }
check = '''
let (l, w, h) = figure.edges
let u = figure.unit
let tb = keep("tb", 2 * qty(l, u) * qty(w, u))
let fb = keep("fb", 2 * qty(l, u) * qty(h, u))
let lr = keep("lr", 2 * qty(w, u) * qty(h, u))
tb + fb + lr
'''
cross_check = '''
let (l, w, h) = figure.edges
2 * (l * w + l * h + w * h)
'''
text = { en = "Find the surface area of a 5 by 4 by 3 ft closed display tank." }
steps = { en = [
  'Top/bottom: \(2 \times (5 \times 4) = 40\text{ sq ft}\).',
  'Total: \(40 + 30 + 24 = {}\) sq ft.'
] }

[[problem]]
id = "p1"
level = "challenge"
form = "compare"
answer = "4"
figure = { solid = "row", row = [{ box = [4, 3, 2] }, { box = [6, 2, 2] }], unit = "ft" }
unit = { en = "sq ft" }
check = '''
let (l1, w1, h1) = figure.row[0].box
let (l2, w2, h2) = figure.row[1].box
let sa1 = keep("sa_a", 2 * (l1 * w1 + l1 * h1 + w1 * h1))
let sa2 = keep("sa_b", 2 * (l2 * w2 + l2 * h2 + w2 * h2))
sa2 - sa1
'''
cross_check = '''
let a = figure.row[0].box
let b = figure.row[1].box
let s1 = a[0]*a[1] + a[0]*a[1] + a[0]*a[2] + a[0]*a[2] + a[1]*a[2] + a[1]*a[2]
let s2 = b[0]*b[1] + b[0]*b[1] + b[0]*b[2] + b[0]*b[2] + b[1]*b[2] + b[1]*b[2]
s2 - s1
'''
text = { en = "How many more sq ft of glass does the 6x2x2 tank need than 4x3x2?" }
hints = { en = ["Find volume first.", "Find each surface area.", "Subtract."] }
solution = { en = [
  'First tank: \(2(4 \times 3 + 4 \times 2 + 3 \times 2) = {kept.sa_a}\text{ sq ft}\).',
  'Longer tank: \(2(6 \times 2 + 6 \times 2 + 2 \times 2) = {kept.sa_b}\text{ sq ft}\).',
  'Difference: \({kept.sa_b} - {kept.sa_a} = {}\) sq ft.'
] }
work = { en = "Find both surface areas and subtract." }

[[problem.trap]]
gives = '''
let (l1, w1, h1) = figure.row[0].box
let (l2, w2, h2) = figure.row[1].box
l2 * w2 * h2 - l1 * w1 * h1
'''
mistake = { en = "Subtracted volumes instead of surface areas." }
"#;
        let report = check_pack_toml(toml_src);
        assert!(report.ok, "{report:#?}");
        assert_eq!(report.results.len(), 2);
        assert_eq!(report.results[0].computed.as_deref(), Some("94 sq ft"));
        assert_eq!(report.results[1].traps, vec![serde_json::json!("0")]);
    }
}
