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

    #[test]
    fn parses_every_existing_sample_pack_schema_in_repo() {
        let samples = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../samples");
        let mut checked = 0usize;
        for entry in std::fs::read_dir(&samples).unwrap() {
            let path = entry.unwrap().path().join("pack.toml");
            if !path.exists() {
                continue;
            }
            let src = std::fs::read_to_string(&path).unwrap();
            let pack: Pack = toml::from_str(&src)
                .unwrap_or_else(|e| panic!("failed to parse {}: {e}", path.display()));
            let errs = validate_pack_schema(&pack);
            assert!(errs.is_empty(), "{}: {errs:?}", path.display());
            checked += 1;
        }
        assert!(checked >= 15, "expected >= 15 sample packs, checked {checked}");
    }

    #[test]
    fn parses_every_existing_sample_plan_schema_in_repo() {
        let samples = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../samples");
        let mut checked = 0usize;
        for entry in std::fs::read_dir(&samples).unwrap() {
            let path = entry.unwrap().path().join("plan.toml");
            if !path.exists() {
                continue;
            }
            let src = std::fs::read_to_string(&path).unwrap();
            let _plan: Plan = toml::from_str(&src)
                .unwrap_or_else(|e| panic!("failed to parse {}: {e}", path.display()));
            checked += 1;
        }
        assert!(checked >= 2, "expected >= 2 sample plans, checked {checked}");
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
