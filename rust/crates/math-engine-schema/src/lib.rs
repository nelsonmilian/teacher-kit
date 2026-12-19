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
    ArtPosition, BookFrame, BookStyle, CheckerKind, Form, Grade, LayoutTable, Level, Orientation, Pack, Paper,
    SheetKind, Strip, WorkSpace,
};
pub use verify::{check_pack, check_pack_with, validate_pack_schema, ItemCheckResult, PackCheckReport};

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

    /// A pack written in TOML, as src/pack_file.py hands it to the engine: as JSON, without its format version and
    /// what it cites. The engine reads JSON alone; TOML is read here, in the tests, by the toml dev-dependency.
    pub(crate) fn pack_of(src: &str) -> Result<Pack, String> {
        let mut json: serde_json::Value = toml::from_str(src).map_err(|e| e.to_string())?;
        if let Some(fields) = json.as_object_mut() {
            for key in ["format_version", "cite", "standard"] {
                fields.remove(key);
            }
        }
        Pack::from_loaded_json(json).map_err(|e| e.to_string())
    }

    #[test]
    fn reads_the_math_of_every_fixture_pack_and_sample_in_repo() {
        let packs = files("tests/fixtures", "_pack.toml");
        for (path, src) in packs.iter().chain(samples("pack.toml").iter()) {
            let pack = pack_of(src).unwrap_or_else(|e| panic!("failed to read {}: {e}", path.display()));
            let errs = validate_pack_schema(&pack);
            assert!(errs.is_empty(), "{}: {errs:?}", path.display());
        }
        assert!(packs.len() >= 30, "expected >= 30 fixture packs, checked {}", packs.len());
        assert!(samples("pack.toml").len() >= 15);
    }

    #[test]
    fn refuses_a_javascript_checker_by_name_and_runs_nothing() {
        let json = serde_json::json!({"checker": "js", "problem": []});
        let said = serde_json::from_value::<Pack>(json).unwrap_err().to_string();
        assert!(said.contains("JavaScript checks are no longer run, not \"js\""), "{said}");
        let dsl: Pack = serde_json::from_value(serde_json::json!({"checker": "dsl", "problem": []})).unwrap();
        assert_eq!(dsl.checker, Some(CheckerKind::Dsl));
        assert_eq!(serde_json::to_value(CheckerKind::Dsl).unwrap(), "dsl");
    }

    #[test]
    fn refuses_what_a_pack_cites_by_name() {
        // What a pack cites never reaches the engine: a field of format version 1 is not a field of a pack.
        for field in ["benchmarks", "practices"] {
            let json = serde_json::json!({"checker": "dsl", field: ["MA.4.FR.2.2"], "problem": []});
            let said = serde_json::from_value::<Pack>(json).unwrap_err().to_string();
            assert!(said.contains(field), "{said}");
        }
    }

    #[test]
    fn checks_typed_dsl_aquarium_pack_end_to_end() {
        let toml_src = r#"
grade = 6
langs = ["en"]
paper = "letter"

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
        let report = check_pack(&pack_of(toml_src).unwrap());
        assert!(report.ok, "{report:#?}");
        assert_eq!(report.results.len(), 2);
        assert_eq!(report.results[0].computed.as_deref(), Some("94 sq ft"));
        assert_eq!(report.results[1].traps, vec![serde_json::json!("0")]);
    }
}
