#![forbid(unsafe_code)]

pub mod stated;
pub mod statement;
pub mod fractions;
mod box_plot;
mod generated;
mod linear;
mod number_line;
mod power;
mod shaded;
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

    #[test]
    fn shared_pack_rules_match_all_rust_enums_bidirectionally() {
        use math_engine_core::ShowAs;
        use serde::de::DeserializeOwned;
        let rules = verify::shared_pack_rules();
        fn assert_enum_matches<T: DeserializeOwned + serde::Serialize>(expected: &[String], all_variants: &[T]) {
            let from_rust: Vec<String> = all_variants
                .iter()
                .map(|v| serde_json::to_value(v).unwrap().as_str().unwrap().to_string())
                .collect();
            assert_eq!(from_rust, expected, "Rust enum variants must match src/pack_rules.json");
            for item in expected {
                let parsed: T = serde_json::from_value(serde_json::Value::String(item.clone()))
                    .unwrap_or_else(|e| panic!("pack_rules.json value {item:?} failed to parse: {e}"));
                let roundtrip = serde_json::to_value(parsed).unwrap();
                assert_eq!(roundtrip, serde_json::Value::String(item.clone()));
            }
        }
        assert_enum_matches(&rules.levels, &[Level::Practice, Level::Stretch, Level::Challenge]);
        assert_enum_matches(
            &rules.forms,
            &[Form::Direct, Form::Missing, Form::Backwards, Form::Compare, Form::Mistake, Form::Always, Form::Cases, Form::Most, Form::Pattern],
        );
        assert_enum_matches(
            &rules.show_as,
            &[ShowAs::Integer, ShowAs::Fraction, ShowAs::Mixed, ShowAs::Decimal, ShowAs::Money, ShowAs::Percent, ShowAs::Scientific, ShowAs::Repeating, ShowAs::Text, ShowAs::Math],
        );
        assert_enum_matches(&rules.papers, &[Paper::Letter, Paper::A4]);
        assert_enum_matches(&rules.checkers, &[CheckerKind::Dsl]);
        assert_enum_matches(&rules.letter_kinds, &[types::LetterKind::Positive]);
        assert_enum_matches(&rules.strips, &[Strip::Ruler, Strip::Field, Strip::Pitch, Strip::Band, Strip::None]);
        assert_enum_matches(&rules.layout.orientations, &[Orientation::Portrait, Orientation::Landscape]);
        assert_enum_matches(&rules.layout.work_spaces, &[WorkSpace::Grid, WorkSpace::Blank, WorkSpace::Lined, WorkSpace::None]);
        assert_enum_matches(&rules.layout.book_styles, &[BookStyle::Classic, BookStyle::Storybook, BookStyle::Playful, BookStyle::Minimal]);
        assert_enum_matches(&rules.layout.book_frames, &[BookFrame::None, BookFrame::Line, BookFrame::Double, BookFrame::Rounded, BookFrame::Dashed]);
        assert_enum_matches(&rules.layout.art_positions, &[ArtPosition::Auto, ArtPosition::Top, ArtPosition::Bottom, ArtPosition::Left, ArtPosition::Right]);
        assert_eq!(
            rules.layout.book_only_fields,
            vec!["style", "frame", "art_position", "chapter_pages", "answers_per_page", "script"]
        );
        assert_eq!(
            rules.version_fields,
            vec!["given", "answer", "figure", "key_figure", "choices", "part"]
        );
        assert_eq!(rules.version_part_fields, vec!["answer", "choices"]);
        // Response tagged enum kinds match rules.response_kinds in exact set.
        let mut resp_kinds = rules.response_kinds.clone();
        let mut rust_resp = vec![
            "isolated", "equation", "integer", "decimal", "money", "fraction", "mixed", "scientific", "list", "set", "expanded", "factored",
        ]
        .into_iter()
        .map(String::from)
        .collect::<Vec<_>>();
        resp_kinds.sort();
        rust_resp.sort();
        assert_eq!(resp_kinds, rust_resp);
        for kind in &rules.response_kinds {
            let obj = if kind == "isolated" {
                serde_json::json!({"kind": kind, "variable": "x"})
            } else {
                serde_json::json!({"kind": kind})
            };
            let parsed: types::Response = serde_json::from_value(obj).unwrap();
            assert_eq!(serde_json::to_value(parsed).unwrap().get("kind").unwrap().as_str().unwrap(), kind);
        }
    }

    #[test]
    fn version_b_choices_and_figure_template_use_unified_expansion() {
        let base = |choices: serde_json::Value| {
            Pack::from_loaded_json(serde_json::json!({
                "sheet": "young",
                "problem": [{
                    "id": "d1",
                    "text": {"en": "Pick 6."},
                    "answer": "6",
                    "given": {"n": 6},
                    "figure": {"dice": [2, 4]},
                    "_figure_template": {"dice": ["{given.n}"]},
                    "choices": [{"dice": 6}, {"dice": 2}],
                    "check": "given.n",
                    "version": [{
                        "given": {"n": 6},
                        "figure": {"dice": [3, 3]},
                        "choices": choices
                    }]
                }]
            }))
            .unwrap()
        };
        let bad = base(serde_json::json!([{"dice": 7}, {"dice": 2}]));
        let v_errs = validate_pack_schema(&bad);
        assert!(v_errs.iter().any(|e| e.starts_with("Version B:") && e.contains("figure.dice")), "{v_errs:?}");
        let report = check_pack(&bad);
        assert!(!report.ok);
        assert!(report.schema_errors.iter().any(|e| e.starts_with("Version B:") && e.contains("figure.dice")), "{:?}", report.schema_errors);

        let good = base(serde_json::json!([{"dice": 6}, {"dice": 2}]));
        assert!(validate_pack_schema(&good).is_empty());
        // Stale version-A _figure_template is dropped when version B overrides figure without _figure_template.
        let expanded_b = verify::with_version(&good, 1).unwrap();
        assert!(expanded_b.problem[0].figure_template.is_none());
        // Preserved when version B overrides only given.
        let given_only = Pack::from_loaded_json(serde_json::json!({
            "problem": [{
                "id": "d2",
                "text": {"en": "Roll."},
                "answer": "5",
                "given": {"n": 5},
                "figure": {"dice": [5]},
                "_figure_template": {"dice": ["{given.n}"]},
                "check": "sum(figure.dice)",
                "version": [{"given": {"n": 4}}]
            }]
        }))
        .unwrap();
        let expanded_given = verify::with_version(&given_only, 1).unwrap();
        assert_eq!(
            expanded_given.problem[0].figure_template,
            Some(serde_json::json!({"dice": ["{given.n}"]}))
        );
    }

    #[test]
    fn key_figure_placeholders_are_resolved_and_validated() {
        let dice_pack = |key_dice: serde_json::Value, answer: &str, check: &str| {
            Pack::from_loaded_json(serde_json::json!({
                "problem": [{
                    "id": "p1",
                    "text": {"en": "Roll a die."},
                    "answer": answer,
                    "check": check,
                    "key_figure": {"dice": key_dice}
                }]
            }))
            .unwrap()
        };
        let bad_slot = dice_pack(serde_json::json!("{}"), "7", "3 + 4");
        assert!(validate_pack_schema(&bad_slot).iter().any(|e| e.contains("figure.dice")), "{:?}", validate_pack_schema(&bad_slot));
        let ok_slot = dice_pack(serde_json::json!("{}"), "6", "2 + 4");
        assert!(validate_pack_schema(&ok_slot).is_empty(), "{:?}", validate_pack_schema(&ok_slot));
        for raw in [serde_json::json!("?"), serde_json::json!("{kept.fake}"), serde_json::json!("{answer.b}")] {
            let errs = validate_pack_schema(&dice_pack(raw.clone(), "4", "2 + 2"));
            assert!(errs.iter().any(|e| e.contains("figure.dice")), "{raw}: {errs:?}");
        }
        let unkept = dice_pack(serde_json::json!("{kept.fake}"), "4", "2 + 2");
        assert!(
            validate_pack_schema(&unkept).iter().any(|e| e.contains("{kept.fake} is written in the problem's key_figure")),
            "{:?}",
            validate_pack_schema(&unkept)
        );
        // Valid {kept.around} label in key_figure is accepted when check keeps "around".
        let kept_label = Pack::from_loaded_json(serde_json::json!({
            "problem": [{
                "id": "p2",
                "text": {"en": "Find the area."},
                "answer": "12",
                "given": {"w": 3, "h": 4},
                "check": "let p = keep(\"around\", 2 * (given.w + given.h))\ngiven.w * given.h",
                "key_figure": {"table": [["around", "{kept.around}"], ["area", "{}"]]}
            }]
        }))
        .unwrap();
        assert!(validate_pack_schema(&kept_label).is_empty(), "{:?}", validate_pack_schema(&kept_label));
    }

    #[test]
    fn multipart_and_list_answer_placeholders_are_validated() {
        let garden = |solution_line: &str| {
            Pack::from_loaded_json(serde_json::json!({
                "problem": [{
                    "id": "garden",
                    "text": {"en": "Plan a garden."},
                    "given": {"w": 3, "h": 4},
                    "part": [
                        {"text": {"en": "Perimeter?"}, "answer": "14", "check": "2 * (given.w + given.h)"},
                        {"text": {"en": "Area?"}, "answer": "12", "check": "given.w * given.h"},
                        {"text": {"en": "Sketch a layout."}, "open": true}
                    ],
                    "solution": {"en": [solution_line]}
                }]
            }))
            .unwrap()
        };
        assert!(validate_pack_schema(&garden("P = {answer.a}, A = {answer.b}.")).is_empty());
        for bad_line in [
            "P = {answer.a}, A = {answer.b}, sketch = {answer.c}.",
            "P = {answer.a}, A = {answer.b}, extra = {answer.d}.",
            "P = {answer.a}, A = {answer.b}, first = {answer.1}.",
        ] {
            let errs = validate_pack_schema(&garden(bad_line));
            assert!(!errs.is_empty(), "expected error for {bad_line:?}");
        }

        let list_pack = |solution_line: &str| {
            Pack::from_loaded_json(serde_json::json!({
                "problem": [{
                    "id": "list1",
                    "text": {"en": "Find both values."},
                    "answer": "3, 5",
                    "check": "[3, 5]",
                    "solution": {"en": [solution_line]}
                }]
            }))
            .unwrap()
        };
        assert!(validate_pack_schema(&list_pack("Values are {answer.1} and {answer.2}.")).is_empty());
        let errs = validate_pack_schema(&list_pack("Values are {answer.1}, {answer.2}, and {answer.3}."));
        assert!(errs.iter().any(|e| e.contains("{answer.3}")), "{errs:?}");
    }

    #[test]
    fn version_overrides_reject_disallowed_fields_and_malformed_parts() {
        let with_override = |override_obj: serde_json::Value, multipart: bool| {
            let mut prob = serde_json::json!({
                "id": "p1",
                "text": {"en": "Compute."},
                "given": {"a": 2},
                "version": [override_obj]
            });
            if multipart {
                prob["part"] = serde_json::json!([
                    {"text": {"en": "Double it."}, "answer": "4", "check": "2 * given.a"},
                    {"text": {"en": "Triple it."}, "answer": "6", "check": "3 * given.a"}
                ]);
            } else {
                prob["answer"] = serde_json::json!("4");
                prob["check"] = serde_json::json!("2 * given.a");
            }
            Pack::from_loaded_json(serde_json::json!({ "problem": [prob] })).unwrap()
        };

        for forbidden in ["id", "check", "cross_check", "_figure_template", "unknown_field"] {
            let pack = with_override(serde_json::json!({ forbidden: "bad" }), false);
            let err = verify::with_version(&pack, 1).unwrap_err();
            assert!(err.contains(forbidden), "expected {forbidden} error, got: {err}");
            let report = check_pack(&pack);
            assert!(!report.ok);
            assert!(report.schema_errors.iter().any(|e| e.contains(forbidden)), "{:?}", report.schema_errors);
        }

        // Part override on non-multipart problem.
        let non_multi = with_override(serde_json::json!({"part": [{"answer": "6"}]}), false);
        assert!(verify::with_version(&non_multi, 1).unwrap_err().contains("no parts"));

        // Malformed/short/surplus/non-object/injected part overrides on multipart problem.
        for (bad_parts, needle) in [
            (serde_json::json!("nope"), "array"),
            (serde_json::json!([]), "expected 2"),
            (serde_json::json!([{"answer": "6"}]), "expected 2"),
            (serde_json::json!([{"answer": "6"}, {"answer": "9"}, {"answer": "12"}]), "expected 2"),
            (serde_json::json!(["nope", {"answer": "9"}]), "must be a table"),
            (serde_json::json!([{"answer": "6", "check": "99"}, {"answer": "9"}]), "check"),
            (serde_json::json!([{"answer": "6", "open": true}, {"answer": "9"}]), "open"),
        ] {
            let pack = with_override(serde_json::json!({"part": bad_parts}), true);
            let err = verify::with_version(&pack, 1).unwrap_err();
            assert!(err.contains(needle), "for {bad_parts}, expected {needle:?} in: {err}");
        }

        // Version count consistency, empty version list, non-object entry, and >3 versions.
        let empty = Pack::from_loaded_json(serde_json::json!({
            "problem": [{"id": "p1", "text": {"en": "Hi."}, "answer": "1", "check": "1", "version": []}]
        }))
        .unwrap();
        assert!(validate_pack_schema(&empty).iter().any(|e| e.contains("must not be empty")));

        let mismatched = Pack::from_loaded_json(serde_json::json!({
            "problem": [
                {"id": "p1", "text": {"en": "A."}, "given": {"a": 1}, "answer": "1", "check": "given.a", "version": [{"given": {"a": 2}, "answer": "2"}]},
                {"id": "p2", "text": {"en": "B."}, "given": {"a": 1}, "answer": "1", "check": "given.a", "version": [{"given": {"a": 2}, "answer": "2"}, {"given": {"a": 3}, "answer": "3"}]}
            ]
        }))
        .unwrap();
        assert!(verify::with_version(&mismatched, 1).unwrap_err().contains("expected 2"));

        let non_obj = Pack::from_loaded_json(serde_json::json!({
            "problem": [{"id": "p1", "text": {"en": "A."}, "answer": "1", "check": "1", "version": ["nope"]}]
        }))
        .unwrap();
        assert!(verify::with_version(&non_obj, 1).unwrap_err().contains("must be a table"));

        let too_many = Pack::from_loaded_json(serde_json::json!({
            "problem": [{"id": "p1", "text": {"en": "A."}, "given": {"a": 1}, "answer": "1", "check": "given.a",
                         "version": [{"given": {"a": 2}, "answer": "2"}, {"given": {"a": 3}, "answer": "3"}, {"given": {"a": 4}, "answer": "4"}, {"given": {"a": 5}, "answer": "5"}]}]
        }))
        .unwrap();
        assert!(verify::with_version(&too_many, 1).unwrap_err().contains("at most 3"));
    }

    #[test]
    fn given_only_version_refills_figure_template_without_guessing() {
        let dice_pack = |v_given: serde_json::Value, v_answer: &str, with_template: bool| {
            let mut prob = serde_json::json!({
                "id": "d1",
                "text": {"en": "Add the two dice."},
                "answer": "6",
                "given": {"a": 2, "b": 4},
                "figure": {"dice": [2, 4]},
                "check": "sum(figure.dice)",
                "version": [{"given": v_given, "answer": v_answer}]
            });
            if with_template {
                prob["_figure_template"] = serde_json::json!({"dice": ["{given.a}", "{given.b}"]});
            }
            Pack::from_loaded_json(serde_json::json!({ "problem": [prob] })).unwrap()
        };

        // Valid refill: [2, 4] -> [3, 5] computes 8, preserves template, omits _figure_template from JSON output.
        let good = dice_pack(serde_json::json!({"a": 3, "b": 5}), "8", true);
        let expanded = verify::with_version(&good, 1).unwrap();
        assert_eq!(expanded.problem[0].figure, Some(serde_json::json!({"dice": [3, 5]})));
        assert_eq!(
            expanded.problem[0].figure_template,
            Some(serde_json::json!({"dice": ["{given.a}", "{given.b}"]}))
        );
        let serialized = serde_json::to_value(&expanded).unwrap();
        assert!(serialized["problem"][0].get("_figure_template").is_none());
        let report = check_pack(&good);
        assert!(report.ok, "{report:#?}");
        let ver_b = report.results.iter().find(|r| r.id == "d1 (version B)").unwrap();
        assert!(ver_b.ok);
        assert_eq!(ver_b.computed.as_deref(), Some("8"));

        // Wrong answer for refilled dice fails version B.
        let wrong = dice_pack(serde_json::json!({"a": 3, "b": 5}), "6", true);
        let wrong_report = check_pack(&wrong);
        assert!(!wrong_report.ok);
        let wrong_b = wrong_report.results.iter().find(|r| r.id == "d1 (version B)").unwrap();
        assert!(!wrong_b.ok);
        assert_eq!(wrong_b.computed.as_deref(), Some("8"));

        // Out-of-range face 7 fails validation on version B.
        let seven = dice_pack(serde_json::json!({"a": 1, "b": 7}), "8", true);
        let seven_report = check_pack(&seven);
        assert!(!seven_report.ok);
        assert!(
            seven_report.schema_errors.iter().any(|e| e.starts_with("Version B:") && e.contains("figure.dice")),
            "{:?}",
            seven_report.schema_errors
        );

        // Missing given key leaves {given.b} unreplaced and fails validation.
        let missing = dice_pack(serde_json::json!({"a": 3}), "8", true);
        let missing_report = check_pack(&missing);
        assert!(!missing_report.ok);
        assert!(
            missing_report.schema_errors.iter().any(|e| e.starts_with("Version B:") && e.contains("{given.b}")),
            "{:?}",
            missing_report.schema_errors
        );

        // Without _figure_template, never guess a template from concrete numbers [2, 4].
        let no_tmpl = dice_pack(serde_json::json!({"a": 3, "b": 5}), "6", false);
        let no_tmpl_expanded = verify::with_version(&no_tmpl, 1).unwrap();
        assert_eq!(no_tmpl_expanded.problem[0].figure, Some(serde_json::json!({"dice": [2, 4]})));
        assert!(no_tmpl_expanded.problem[0].figure_template.is_none());
    }

    #[test]
    fn answer_slots_are_language_order_invariant() {
        for langs in [vec!["en", "es"], vec!["es", "en"]] {
            // List answer with bad dice face in second language only.
            let bad_dice = Pack::from_loaded_json(serde_json::json!({
                "langs": langs,
                "problem": [{
                    "id": "p1",
                    "text": {"en": "Roll.", "es": "Tira."},
                    "answer": {"en": "3, 5", "es": "3, 7"},
                    "check": "[3, 5]",
                    "key_figure": {"dice": ["{answer.1}", "{answer.2}"]}
                }]
            }))
            .unwrap();
            let errs = validate_pack_schema(&bad_dice);
            assert!(errs.iter().any(|e| e.contains("figure.dice")), "{langs:?}: {errs:?}");

            // List answer with beads max_total exceeded in second language only.
            let bad_beads = Pack::from_loaded_json(serde_json::json!({
                "langs": langs,
                "problem": [{
                    "id": "p2",
                    "text": {"en": "Count.", "es": "Cuenta."},
                    "answer": {"en": "10, 10", "es": "10, 11"},
                    "check": "[10, 10]",
                    "key_figure": {"beads": ["{answer.1}", "{answer.2}"]}
                }]
            }))
            .unwrap();
            let b_errs = validate_pack_schema(&bad_beads);
            assert!(b_errs.iter().any(|e| e.contains("total must be at most 20")), "{langs:?}: {b_errs:?}");

            // List answer where each language totals exactly 20 (10+10 and 11+9) is accepted in both orders.
            let ok_beads = Pack::from_loaded_json(serde_json::json!({
                "langs": langs,
                "problem": [{
                    "id": "p3",
                    "text": {"en": "Count.", "es": "Cuenta."},
                    "answer": {"en": "10, 10", "es": "11, 9"},
                    "check": "[10, 10]",
                    "key_figure": {"beads": ["{answer.1}", "{answer.2}"]}
                }]
            }))
            .unwrap();
            assert!(validate_pack_schema(&ok_beads).is_empty(), "{langs:?}: {:?}", validate_pack_schema(&ok_beads));

            // Mismatched list length across languages fails in both orders.
            let short_list = Pack::from_loaded_json(serde_json::json!({
                "langs": langs,
                "problem": [{
                    "id": "p4",
                    "text": {"en": "Count.", "es": "Cuenta."},
                    "answer": {"en": "2, 4", "es": "2"},
                    "check": "[2, 4]",
                    "key_figure": {"dice": ["{answer.1}", "{answer.2}"]}
                }]
            }))
            .unwrap();
            assert!(!validate_pack_schema(&short_list).is_empty(), "{langs:?}");

            // Single-value key_figure.card whole_bounds checked across every language.
            let bad_card = Pack::from_loaded_json(serde_json::json!({
                "langs": langs,
                "problem": [{
                    "id": "p5",
                    "text": {"en": "Pick.", "es": "Elige."},
                    "answer": {"en": "5", "es": "11"},
                    "check": "5",
                    "key_figure": {"card": "{}"}
                }]
            }))
            .unwrap();
            assert!(validate_pack_schema(&bad_card).iter().any(|e| e.contains("figure.card")), "{langs:?}");

            // Multipart answer checked across every language.
            let bad_part = Pack::from_loaded_json(serde_json::json!({
                "langs": langs,
                "problem": [{
                    "id": "p6",
                    "text": {"en": "Two rolls.", "es": "Dos tiros."},
                    "part": [
                        {"text": {"en": "First.", "es": "Primero."}, "answer": {"en": "2", "es": "7"}, "check": "2"},
                        {"text": {"en": "Second.", "es": "Segundo."}, "answer": {"en": "4", "es": "4"}, "check": "4"}
                    ],
                    "key_figure": {"dice": ["{answer.a}", "{answer.b}"]}
                }]
            }))
            .unwrap();
            assert!(validate_pack_schema(&bad_part).iter().any(|e| e.contains("figure.dice")), "{langs:?}");
        }
    }

    #[test]
    fn result_identity_and_doubt_propagation_are_strict() {
        let multi = Pack::from_loaded_json(serde_json::json!({
            "problem": [{
                "id": "g",
                "text": {"en": "Rectangle with sides {given.w} and {given.h}."},
                "given": {"w": 3, "h": 4},
                "part": [
                    {"text": {"en": "Perimeter?"}, "answer": "14", "check": "2 * (given.w + given.h)"},
                    {"text": {"en": "Area?"}, "answer": "12", "check": "given.w * given.h"}
                ],
                "version": [{
                    "given": {"w": 5, "h": 6},
                    "part": [{"answer": "22"}, {"answer": "30"}]
                }]
            }]
        }))
        .unwrap();
        let expected = verify::expected_result_ids(&multi);
        assert_eq!(expected, vec!["g.a", "g.b"]);
        let report = check_pack(&multi);
        assert!(report.ok, "{report:#?}");

        // Missing, duplicate, and unexpected IDs are flagged.
        let ok_res = |id: &str| ItemCheckResult { id: id.to_string(), ok: true, ..Default::default() };
        let mut errs = Vec::new();
        verify::check_result_identities(&expected, &[ok_res("g.a")], Some('B'), &mut errs);
        assert!(errs[0].contains("missing 'g.b'"), "{errs:?}");
        errs.clear();
        verify::check_result_identities(&expected, &[ok_res("g.a"), ok_res("g.b"), ok_res("g.b")], None, &mut errs);
        assert!(errs[0].contains("duplicate 'g.b'"), "{errs:?}");
        errs.clear();
        verify::check_result_identities(&expected, &[ok_res("g.a"), ok_res("wrong")], None, &mut errs);
        assert!(errs[0].contains("unexpected 'wrong'"), "{errs:?}");

        // Passing item with doubts still fails the full pack (in version A and version B).
        let doubtful = Pack::from_loaded_json(serde_json::json!({
            "problem": [{
                "id": "p1",
                "text": {"en": "Add {given.a} and {given.b}."},
                "given": {"a": 2, "b": 3},
                "answer": "5",
                "check": "given.a + given.b",
                "version": [{"given": {"a": 3, "b": 4}, "answer": "17"}]
            }]
        }))
        .unwrap();
        let doubtful_b = Pack::from_loaded_json(serde_json::json!({
            "problem": [{
                "id": "p1",
                "text": {"en": "Add {given.a} and {given.b}."},
                "given": {"a": 2, "b": 3},
                "answer": "5",
                "check": "given.a + given.b",
                "version": [{"given": {"a": 3, "b": 4}, "answer": "7"}]
            }]
        }))
        .unwrap();
        assert!(!check_pack(&doubtful).ok);
        assert!(check_pack(&doubtful_b).ok);

        let with_doubt = Pack::from_loaded_json(serde_json::json!({
            "problem": [{
                "id": "p2",
                "text": {"en": "Double {given.a}."},
                "given": {"a": 5},
                "answer": "10",
                "check": "2 * given.a + 0 * 99"
            }]
        }))
        .unwrap();
        let d_report = check_pack(&with_doubt);
        assert!(d_report.results[0].ok, "item itself passes: {d_report:#?}");
        assert!(!d_report.results[0].doubts.is_empty(), "expected doubt on unstated 99: {d_report:#?}");
        assert!(!d_report.ok, "passing item with doubts must fail full pack: {d_report:#?}");

        // Same doubt appearing only in version B must still be retained and fail report.ok.
        let doubt_only_b = Pack::from_loaded_json(serde_json::json!({
            "problem": [{
                "id": "p3",
                "text": {"en": "Find the sum of {given.a} and {given.b}."},
                "given": {"a": 2, "b": 3},
                "answer": "5",
                "check": "given.a + given.b",
                "version": [{
                    "given": {"a": 2, "b": 3},
                    "answer": "5",
                    "figure": {"label": "99"}
                }]
            }]
        }))
        .unwrap();
        let b_report = check_pack(&doubt_only_b);
        let b_res = b_report.results.iter().find(|r| r.id == "p3 (version B)").unwrap();
        assert!(b_res.ok, "{b_report:#?}");
        assert!(!b_res.doubts.is_empty(), "{b_report:#?}");
        assert!(!b_report.ok, "version B doubt must fail full pack: {b_report:#?}");
    }

    fn frac_pack(given: serde_json::Value, math: serde_json::Value, langs: serde_json::Value) -> Pack {
        Pack::from_loaded_json(serde_json::json!({
            "checker": "dsl",
            "langs": langs,
            "problem": [{
                "id": "f1",
                "given": given,
                "math": math
            }]
        }))
        .unwrap()
    }

    #[test]
    fn add_like_fractions_acceptance_table_and_bilingual_derivation() {
        let g26 = serde_json::json!({"a": 2, "b": 1, "d": 6});
        let p_red = frac_pack(
            g26.clone(),
            serde_json::json!({
                "operation": "add_like_fractions",
                "left": ["a", "d"],
                "right": ["b", "d"],
                "form": "reduced",
                "strict": true,
                "proposal": "let a = Fraction(given.a, given.d)\nlet b = Fraction(given.b, given.d)\nlet total = a + b\ntotal.simplest()"
            }),
            serde_json::json!(["en", "es"]),
        );
        let r_red = check_pack(&p_red);
        assert!(r_red.ok, "{r_red:#?}");
        let res = &r_red.results[0];
        assert_eq!(res.computed.as_deref(), Some("1/2"));
        let steps = res.derivation.as_ref().unwrap()["steps"].as_array().unwrap();
        assert_eq!(steps.len(), 2);
        assert_eq!(steps[0]["rule"], "add_like_fractions");
        assert_eq!(steps[0]["result"], "3/6");
        assert_eq!(steps[1]["rule"], "simplest");
        assert_eq!(steps[1]["result"], "1/2");
        let lesson = res.lesson.as_ref().unwrap();
        assert_eq!(lesson["show_as"], "fraction");
        assert_eq!(lesson["response"], serde_json::json!({"kind": "fraction", "simplified": true}));
        for lang in ["en", "es"] {
            assert!(lesson["text"][lang].is_string());
            assert_eq!(lesson["hints"][lang].as_array().unwrap().len(), 3);
            let sol = lesson["solution"][lang].as_array().unwrap();
            assert_eq!(sol.len(), 2);
            assert!(sol[0].as_str().unwrap().contains(r"\frac{3}{6}"));
            assert!(sol[1].as_str().unwrap().contains("{}"));
            assert!(lesson["work"][lang].is_string());
        }

        // Renaming variables and aliasing yields the identical derivation and lesson.
        let p_renamed = frac_pack(
            g26.clone(),
            serde_json::json!({
                "operation": "add_like_fractions",
                "left": ["a", "d"],
                "right": ["b", "d"],
                "form": "reduced",
                "strict": true,
                "proposal": "let x = Fraction(given.a, given.d)\nlet y = Fraction(given.b, given.d)\nlet s = x + y\nlet alias = s\nalias.simplest()"
            }),
            serde_json::json!(["en", "es"]),
        );
        let r_ren = check_pack(&p_renamed);
        assert!(r_ren.ok, "{r_ren:#?}");
        assert_eq!(r_ren.results[0].derivation.as_ref().unwrap()["steps"], res.derivation.as_ref().unwrap()["steps"]);

        // 3/5 + 4/5, mixed -> 7/5 then 1 2/5.
        let g35 = serde_json::json!({"a": 3, "b": 4, "d": 5});
        let p_mix = frac_pack(
            g35.clone(),
            serde_json::json!({
                "operation": "add_like_fractions",
                "left": ["a", "d"],
                "right": ["b", "d"],
                "form": "mixed",
                "commute": true,
                "strict": true,
                "proposal": "let a = Fraction(given.a, given.d)\nlet b = Fraction(given.b, given.d)\nlet total = a + b\ntotal.mixed()"
            }),
            serde_json::json!(["en", "es"]),
        );
        let r_mix = check_pack(&p_mix);
        assert!(r_mix.ok, "{r_mix:#?}");
        assert_eq!(r_mix.results[0].computed.as_deref(), Some("1 2/5"));
        let m_steps = r_mix.results[0].derivation.as_ref().unwrap()["steps"].as_array().unwrap();
        assert_eq!(m_steps[0]["result"], "7/5");
        assert_eq!(m_steps[1]["result"], "1 2/5");
        assert_eq!(r_mix.results[0].lesson.as_ref().unwrap()["show_as"], "mixed");
        assert_eq!(r_mix.results[0].lesson.as_ref().unwrap()["response"], serde_json::json!({"kind": "mixed"}));

        // Commuted input accepted when commute = true, rejected when commute = false.
        let p_comm = |commute: bool| frac_pack(
            g35.clone(),
            serde_json::json!({
                "operation": "add_like_fractions",
                "left": ["a", "d"],
                "right": ["b", "d"],
                "form": "mixed",
                "commute": commute,
                "strict": true,
                "proposal": "let a = Fraction(given.a, given.d)\nlet b = Fraction(given.b, given.d)\nlet total = b + a\ntotal.mixed()"
            }),
            serde_json::json!(["en"]),
        );
        assert!(check_pack(&p_comm(true)).ok);
        assert!(!check_pack(&p_comm(false)).ok);

        // Wrong intermediate fractions, wrong operations, equal-valued unrelated givens,
        // dead work, identity detours, and keep(...) must all be rejected.
        let bad_proposals = [
            // 4/6 before 1/2
            (g26.clone(), "reduced", "Fraction(4, 6).simplest()"),
            // Missing .simplest() on reducible sum
            (g26.clone(), "reduced", "let a = Fraction(given.a, given.d)\nlet b = Fraction(given.b, given.d)\na + b"),
            // Identity detours
            (g26.clone(), "reduced", "let a = Fraction(given.a, given.d)\nlet b = Fraction(given.b, given.d)\n(a + b).simplest().simplest()"),
            (g26.clone(), "reduced", "let a = Fraction(given.a, given.d)\nlet b = Fraction(given.b, given.d)\n(a + b).over(12).simplest()"),
            // Dead work
            (g26.clone(), "reduced", "let dead = 2 + 5\nlet a = Fraction(given.a, given.d)\nlet b = Fraction(given.b, given.d)\n(a + b).simplest()"),
            // Discarded intermediate statement
            (g26.clone(), "reduced", "let a = Fraction(given.a, given.d)\nlet b = Fraction(given.b, given.d)\nlet t = a + b\nt.simplest()\nt.simplest()"),
            // keep(...) forbidden in verified fraction steps
            (g26.clone(), "reduced", "let a = Fraction(given.a, given.d)\nlet b = Fraction(given.b, given.d)\nkeep(\"sum\", a + b).simplest()"),
            // 8/5 before 1 2/5, 14/10 detour, 2 + 5 instead of 3 + 4
            (g35.clone(), "mixed", "Fraction(8, 5).mixed()"),
            (g35.clone(), "mixed", "let a = Fraction(given.a, given.d)\nlet b = Fraction(given.b, given.d)\n(a + b).over(10).mixed()"),
            (g35.clone(), "mixed", "Fraction(given.a + given.b, given.d).mixed()"),
            (g35.clone(), "mixed", "Fraction(2 + 5, 5).mixed()"),
            // Redundant .simplest() on already-irreducible mixed remainder 7/5
            (g35.clone(), "mixed", "let a = Fraction(given.a, given.d)\nlet b = Fraction(given.b, given.d)\n(a + b).mixed().simplest()"),
            // Equal-valued but unrelated given field
            (serde_json::json!({"a": 3, "b": 4, "d": 5, "other": 3}), "mixed", "let a = Fraction(given.other, given.d)\nlet b = Fraction(given.b, given.d)\n(a + b).mixed()"),
            // Unreduced form must not rewrite
            (g26.clone(), "unreduced", "let a = Fraction(given.a, given.d)\nlet b = Fraction(given.b, given.d)\n(a + b).simplest()"),
        ];
        for (g, form, prop) in bad_proposals {
            let p = frac_pack(
                g,
                serde_json::json!({
                    "operation": "add_like_fractions",
                    "left": ["a", "d"],
                    "right": ["b", "d"],
                    "form": form,
                    "strict": true,
                    "proposal": prop
                }),
                serde_json::json!(["en"]),
            );
            assert!(!check_pack(&p).ok, "expected failure for form={form} proposal={prop}");
        }

        // Mixed with reducible remainder (4/6 + 5/6 = 9/6).
        let g46 = serde_json::json!({"a": 4, "b": 5, "d": 6});
        for ok_prop in [
            "let a = Fraction(given.a, given.d)\nlet b = Fraction(given.b, given.d)\n(a + b).mixed()",
            "let a = Fraction(given.a, given.d)\nlet b = Fraction(given.b, given.d)\n(a + b).mixed().simplest()",
            "let a = Fraction(given.a, given.d)\nlet b = Fraction(given.b, given.d)\n(a + b).simplest().mixed()",
        ] {
            let p = frac_pack(
                g46.clone(),
                serde_json::json!({
                    "operation": "add_like_fractions",
                    "left": ["a", "d"],
                    "right": ["b", "d"],
                    "form": "mixed",
                    "strict": true,
                    "proposal": ok_prop
                }),
                serde_json::json!(["en"]),
            );
            assert!(check_pack(&p).ok, "expected ok for {ok_prop}: {:?}", check_pack(&p));
        }

        // Whole, reduced integer/zero, unreduced, and denominator(k) forms.
        let p_whole = frac_pack(
            serde_json::json!({"a": 2, "b": 1, "d": 3}),
            serde_json::json!({
                "operation": "add_like_fractions",
                "left": ["a", "d"],
                "right": ["b", "d"],
                "form": "whole",
                "strict": true,
                "proposal": "let a = Fraction(given.a, given.d)\nlet b = Fraction(given.b, given.d)\n(a + b).simplest()"
            }),
            serde_json::json!(["en"]),
        );
        let r_whole = check_pack(&p_whole);
        assert!(r_whole.ok, "{r_whole:#?}");
        assert_eq!(r_whole.results[0].computed.as_deref(), Some("1"));
        assert_eq!(r_whole.results[0].lesson.as_ref().unwrap()["show_as"], "integer");
        assert_eq!(r_whole.results[0].lesson.as_ref().unwrap()["response"], serde_json::json!({"kind": "integer"}));

        let p_zero = frac_pack(
            serde_json::json!({"a": 0, "b": 0, "d": 5}),
            serde_json::json!({
                "operation": "add_like_fractions",
                "left": ["a", "d"],
                "right": ["b", "d"],
                "form": "reduced"
            }),
            serde_json::json!(["en"]),
        );
        let r_zero = check_pack(&p_zero);
        assert!(r_zero.ok, "{r_zero:#?}");
        assert_eq!(r_zero.results[0].computed.as_deref(), Some("0"));
        assert_eq!(r_zero.results[0].lesson.as_ref().unwrap()["show_as"], "integer");
        assert_eq!(r_zero.results[0].lesson.as_ref().unwrap()["response"], serde_json::json!({"kind": "integer"}));

        let p_unred = frac_pack(
            g26.clone(),
            serde_json::json!({
                "operation": "add_like_fractions",
                "left": ["a", "d"],
                "right": ["b", "d"],
                "form": "unreduced"
            }),
            serde_json::json!(["en"]),
        );
        let r_unred = check_pack(&p_unred);
        assert!(r_unred.ok, "{r_unred:#?}");
        assert_eq!(r_unred.results[0].computed.as_deref(), Some("3/6"));
        assert_eq!(r_unred.results[0].lesson.as_ref().unwrap()["response"], serde_json::json!({"kind": "fraction", "denominator": 6}));

        let p_den = frac_pack(
            serde_json::json!({"a": 1, "b": 2, "d": 5}),
            serde_json::json!({
                "operation": "add_like_fractions",
                "left": ["a", "d"],
                "right": ["b", "d"],
                "form": "denominator",
                "denominator": 10
            }),
            serde_json::json!(["en"]),
        );
        let r_den = check_pack(&p_den);
        assert!(r_den.ok, "{r_den:#?}");
        assert_eq!(r_den.results[0].computed.as_deref(), Some("6/10"));
        assert_eq!(r_den.results[0].lesson.as_ref().unwrap()["response"], serde_json::json!({"kind": "fraction", "denominator": 10}));

        // Invalid identity .over(5) when denominator is already 5.
        let p_id_over = frac_pack(
            serde_json::json!({"a": 1, "b": 2, "d": 5}),
            serde_json::json!({
                "operation": "add_like_fractions",
                "left": ["a", "d"],
                "right": ["b", "d"],
                "form": "denominator",
                "denominator": 5,
                "strict": true,
                "proposal": "let a = Fraction(given.a, given.d)\nlet b = Fraction(given.b, given.d)\n(a + b).over(5)"
            }),
            serde_json::json!(["en"]),
        );
        assert!(!check_pack(&p_id_over).ok);

        // Automatic non-strict generation works for reduced and mixed.
        let p_auto_red = frac_pack(
            g26.clone(),
            serde_json::json!({
                "operation": "add_like_fractions",
                "left": ["a", "d"],
                "right": ["b", "d"],
                "form": "reduced"
            }),
            serde_json::json!(["en", "es"]),
        );
        assert!(check_pack(&p_auto_red).ok);

        // Missing/null/empty proposals, invalid givens, unlike/zero denominators, wrong form policy.
        let bad_tasks = [
            // strict missing proposal
            (g26.clone(), serde_json::json!({"operation":"add_like_fractions","left":["a","d"],"right":["b","d"],"form":"reduced","strict":true})),
            // strict null proposal
            (g26.clone(), serde_json::json!({"operation":"add_like_fractions","left":["a","d"],"right":["b","d"],"form":"reduced","strict":true,"proposal":null})),
            // empty proposal even when non-strict
            (g26.clone(), serde_json::json!({"operation":"add_like_fractions","left":["a","d"],"right":["b","d"],"form":"reduced","strict":false,"proposal":"   "})),
            // zero denominator
            (serde_json::json!({"a":1,"b":2,"d":0}), serde_json::json!({"operation":"add_like_fractions","left":["a","d"],"right":["b","d"],"form":"reduced"})),
            // negative numerator
            (serde_json::json!({"a":-1,"b":2,"d":5}), serde_json::json!({"operation":"add_like_fractions","left":["a","d"],"right":["b","d"],"form":"reduced"})),
            // unlike denominators
            (serde_json::json!({"a":1,"d1":4,"b":2,"d2":5}), serde_json::json!({"operation":"add_like_fractions","left":["a","d1"],"right":["b","d2"],"form":"reduced"})),
            // float in given
            (serde_json::json!({"a":2.0,"b":1,"d":6}), serde_json::json!({"operation":"add_like_fractions","left":["a","d"],"right":["b","d"],"form":"reduced"})),
            // string in given
            (serde_json::json!({"a":"2","b":1,"d":6}), serde_json::json!({"operation":"add_like_fractions","left":["a","d"],"right":["b","d"],"form":"reduced"})),
            // mixed on proper fraction, whole, or zero
            (g26.clone(), serde_json::json!({"operation":"add_like_fractions","left":["a","d"],"right":["b","d"],"form":"mixed"})),
            (serde_json::json!({"a":2,"b":1,"d":3}), serde_json::json!({"operation":"add_like_fractions","left":["a","d"],"right":["b","d"],"form":"mixed"})),
            (serde_json::json!({"a":0,"b":0,"d":5}), serde_json::json!({"operation":"add_like_fractions","left":["a","d"],"right":["b","d"],"form":"mixed"})),
            // whole on non-integer sum
            (g26.clone(), serde_json::json!({"operation":"add_like_fractions","left":["a","d"],"right":["b","d"],"form":"whole"})),
            // denominator incompatible or forbidden
            (serde_json::json!({"a":1,"b":2,"d":5}), serde_json::json!({"operation":"add_like_fractions","left":["a","d"],"right":["b","d"],"form":"denominator","denominator":7})),
            (g26.clone(), serde_json::json!({"operation":"add_like_fractions","left":["a","d"],"right":["b","d"],"form":"reduced","denominator":6})),
        ];
        for (g, math) in bad_tasks {
            let p = frac_pack(g, math.clone(), serde_json::json!(["en"]));
            assert!(!check_pack(&p).ok, "expected failure for task {math}");
        }
    }

    #[test]
    fn isolate_strict_proposal_mode_enforces_non_empty_steps() {
        let iso_pack = |math: serde_json::Value| {
            Pack::from_loaded_json(serde_json::json!({
                "checker": "dsl",
                "langs": ["en"],
                "problem": [{"id": "l1", "math": math}]
            }))
            .unwrap()
        };

        // Automatic generation without require_steps still succeeds.
        assert!(check_pack(&iso_pack(serde_json::json!({
            "operation": "isolate",
            "statement": "2*x + 3 = 11"
        })))
        .ok);

        // require_steps = true rejects missing, null, and empty steps.
        for bad in [
            serde_json::json!({"operation": "isolate", "statement": "2*x + 3 = 11", "require_steps": true}),
            serde_json::json!({"operation": "isolate", "statement": "2*x + 3 = 11", "require_steps": true, "steps": null}),
            serde_json::json!({"operation": "isolate", "statement": "2*x + 3 = 11", "require_steps": true, "steps": []}),
            serde_json::json!({"operation": "isolate", "statement": "2*x + 3 = 11", "require_steps": false, "steps": []}),
        ] {
            let report = check_pack(&iso_pack(bad.clone()));
            assert!(!report.ok, "expected failure for {bad}: {report:#?}");
        }

        // Valid explicit steps succeed under require_steps = true.
        let good = iso_pack(serde_json::json!({
            "operation": "isolate",
            "statement": "2*x + 3 = 11",
            "require_steps": true,
            "steps": [
                {"rule": "subtract", "operand": "3", "after": ["2*x", "=", "8"]},
                {"rule": "divide", "operand": "2", "after": ["x", "=", "4"]}
            ]
        }));
        let report = check_pack(&good);
        assert!(report.ok, "{report:#?}");
    }

    #[test]
    fn traps_format_like_the_stated_answer_and_respect_number_marks() {
        let wrongs = ["1/5", "4", "127/20", "33/8", "1/3", "110", "1262", "12620", "-1/2", "1/8", "5/2", "0"];
        let cases: &[(&str, &str, Option<&str>, &[&str])] = &[
            ("25%", "1/4", None, &["20%", "400%", "635%", "412.5%", "33 1/3%", "11,000%", "126,200%", "1,262,000%", "-50%", "12.5%", "250%", "0%"]),
            ("33 1/3%", "1/3", None, &["20%", "400%", "635%", "412.5%", "=", "11,000%", "126,200%", "1,262,000%", "-50%", "12.5%", "250%", "0%"]),
            ("$2.10", "21/10", None, &["$0.20", "$4.00", "$6.35", "$4.125", "1/3", "$110.00", "$1,262.00", "$12,620.00", "-$0.50", "$0.125", "$2.50", "$0.00"]),
            ("$35", "35", None, &["$0.20", "$4", "$6.35", "$4.125", "1/3", "$110", "$1,262", "$12,620", "-$0.50", "$0.125", "$2.50", "$0"]),
            ("47¢", "47", None, &["0.2¢", "4¢", "6.35¢", "4.125¢", "1/3", "110¢", "1,262¢", "12,620¢", "-0.5¢", "0.125¢", "2.5¢", "0¢"]),
            ("€2.10", "21/10", None, &["€0.20", "€4.00", "€6.35", "€4.125", "1/3", "€110.00", "€1,262.00", "€12,620.00", "-€0.50", "€0.125", "€2.50", "€0.00"]),
            ("£3.50", "7/2", None, &["£0.20", "£4.00", "£6.35", "£4.125", "1/3", "£110.00", "£1,262.00", "£12,620.00", "-£0.50", "£0.125", "£2.50", "£0.00"]),
            ("2.50 €", "5/2", None, &["0.20 €", "4.00 €", "6.35 €", "4.125 €", "1/3", "110.00 €", "1,262.00 €", "12,620.00 €", "-0.50 €", "0.125 €", "=", "0.00 €"]),
            ("4 1/4", "17/4", None, &["1/5", "4", "6 7/20", "4 1/8", "1/3", "110", "1262", "12,620", "-1/2", "1/8", "2 1/2", "0"]),
            ("0.75", "3/4", None, &["0.2", "4", "6.35", "4.125", "1/3", "110", "1262", "12,620", "-0.5", "0.125", "2.5", "0"]),
            ("4.0", "4", None, &["0.2", "=", "6.35", "4.125", "1/3", "110", "1262", "12,620", "-0.5", "0.125", "2.5", "0"]),
            ("3/4", "3/4", None, &["1/5", "4", "127/20", "33/8", "1/3", "110", "1262", "12,620", "-1/2", "1/8", "5/2", "0"]),
            ("3", "3", None, &["1/5", "4", "127/20", "33/8", "1/3", "110", "1262", "12,620", "-1/2", "1/8", "5/2", "0"]),
            ("70°", "70", None, &["1/5°", "4°", "127/20°", "33/8°", "1/3°", "110°", "1262°", "12,620°", "-1/2°", "1/8°", "5/2°", "0°"]),
            ("15,000", "15000", None, &["1/5", "4", "127/20", "33/8", "1/3", "110", "1,262", "12,620", "-1/2", "1/8", "5/2", "0"]),
            ("15000", "15000", None, &["1/5", "4", "127/20", "33/8", "1/3", "110", "1262", "12,620", "-1/2", "1/8", "5/2", "0"]),
            ("1,250.5", "2501/2", None, &["0.2", "4", "6.35", "4.125", "1/3", "110", "1,262", "12,620", "-0.5", "0.125", "2.5", "0"]),
            ("25%", "1/4", Some("percent"), &["20%", "400%", "635%", "412.5%", "33 1/3%", "11,000%", "126,200%", "1,262,000%", "-50%", "12.5%", "250%", "0%"]),
            ("0.75", "3/4", Some("decimal"), &["0.2", "4", "6.35", "4.125", "1/3", "110", "1262", "12,620", "-0.5", "0.125", "2.5", "0"]),
            ("4 1/4", "17/4", Some("mixed"), &["1/5", "4", "6 7/20", "4 1/8", "1/3", "110", "1262", "12,620", "-1/2", "1/8", "2 1/2", "0"]),
            ("72°", "72", Some("integer"), &["1/5", "4°", "127/20", "33/8", "1/3", "110°", "1262°", "12,620°", "-1/2", "1/8", "5/2", "0°"]),
        ];
        let split_rat = |s: &str| -> (i64, i64) {
            let mut it = s.split('/');
            (it.next().unwrap().parse().unwrap(), it.next().unwrap_or("1").parse().unwrap())
        };
        for &(answer, value, show_as, expected) in cases {
            let (a, b) = split_rat(value);
            for (wrong, want) in wrongs.iter().zip(expected.iter()) {
                if *want == "=" {
                    continue;
                }
                let (c, d) = split_rat(wrong);
                let mut prob = serde_json::json!({
                    "id": "p",
                    "form": "direct",
                    "text": {"en": "Find it from {given.a}, {given.b}, {given.c} and {given.d}."},
                    "answer": answer,
                    "given": {"a": a, "b": b, "c": c, "d": d},
                    "check": "given.a / given.b",
                    "trap": "given.c / given.d"
                });
                if let Some(s) = show_as {
                    prob["show_as"] = serde_json::json!(s);
                }
                let pack = Pack::from_loaded_json(serde_json::json!({
                    "checker": "dsl",
                    "langs": ["en"],
                    "problem": [prob]
                }))
                .unwrap();
                let report = check_pack(&pack);
                assert!(report.results[0].ok, "{answer} ({show_as:?}) wrong={wrong}: {report:?}");
                assert_eq!(
                    report.results[0].traps,
                    vec![serde_json::json!(want)],
                    "{answer} ({show_as:?}) wrong={wrong}"
                );
            }
        }

        // List answers format item-by-item without inserting commas into ungrouped items.
        let list_pack = Pack::from_loaded_json(serde_json::json!({
            "checker": "dsl",
            "langs": ["en"],
            "problem": [{
                "id": "p",
                "form": "direct",
                "text": {"en": "Halve {given.a} and {given.b}, then give both as decimals."},
                "answer": "0.5, 1.5",
                "given": {"a": 1, "b": 3},
                "check": "[given.a / 2, given.b / 2]",
                "trap": "[given.a * 2, given.b * 2 + 1 / 2]"
            }]
        }))
        .unwrap();
        let list_report = check_pack(&list_pack);
        assert!(list_report.results[0].ok, "{list_report:?}");
        assert_eq!(list_report.results[0].traps, vec![serde_json::json!("2, 6.5")]);

        // Pack [numbers.<lang>] marks are applied to formatted traps.
        let es_pack = Pack::from_loaded_json(serde_json::json!({
            "checker": "dsl",
            "langs": ["es"],
            "numbers": {"es": {"decimal": ",", "thousands": "."}},
            "problem": [{
                "id": "p",
                "form": "direct",
                "text": {"es": "Calcula con {given.a}."},
                "answer": "2,50 €",
                "given": {"a": "1262"},
                "check": "5 / 2",
                "trap": "given.a"
            }]
        }))
        .unwrap();
        let es_report = check_pack(&es_pack);
        assert!(es_report.results[0].ok, "{es_report:?}");
        assert_eq!(es_report.results[0].traps, vec![serde_json::json!("1.262,00 €")]);
    }

    #[test]
    fn division_emits_latex_parts_on_item_check_result() {
        let pack = Pack::from_loaded_json(serde_json::json!({
            "checker": "dsl",
            "langs": ["en"],
            "problem": [{
                "id": "div1",
                "form": "direct",
                "show_as": "math",
                "text": {"en": "Divide \\(x^2 + 3x + 5\\) by \\(x + 1\\)."},
                "answer": r"x + 2 + \frac{3}{x + 1}",
                "check": r#"P("x^2 + 3x + 5").dividedBy(P("x + 1"))"#
            }]
        }))
        .unwrap();
        let report = check_pack(&pack);
        assert!(report.ok, "{report:?}");
        assert_eq!(
            report.results[0].division,
            Some(vec!["x + 2".to_string(), "3".to_string(), "x + 1".to_string()])
        );
    }

    #[test]
    fn equation_response_validates_key_form_side_and_rejects_unknown_fields() {
        let pack_of_eq = |answer: &str, response: serde_json::Value, check: &str| {
            Pack::from_loaded_json(serde_json::json!({
                "checker": "dsl",
                "langs": ["en"],
                "problem": [{
                    "id": "eq1",
                    "form": "direct",
                    "show_as": "math",
                    "text": {"en": "Write an equation for {given.a} groups of n totaling {given.t}."},
                    "given": {"a": 6, "t": 24},
                    "answer": answer,
                    "response": response,
                    "check": check
                }]
            }))
        };
        let ok_rows = pack_of_eq(
            "6n = 24",
            serde_json::json!({"kind": "equation", "form": "product", "variable": "n"}),
            r#"Equation(given.a * P("n"), given.t)"#,
        )
        .unwrap();
        let r_rows = check_pack(&ok_rows);
        assert!(r_rows.ok, "{r_rows:#?}");

        let ok_boxes = Pack::from_loaded_json(serde_json::json!({
            "checker": "dsl",
            "langs": ["en"],
            "problem": [{
                "id": "eq2",
                "form": "direct",
                "show_as": "math",
                "text": {"en": "Write an equation for {given.a} boxes of n totaling {given.t}."},
                "given": {"a": 5, "t": 30},
                "answer": "5n = 30",
                "response": {"kind": "equation", "form": "product", "variable": "n", "side": "left"},
                "check": r#"Equation(given.a * P("n"), given.t)"#
            }]
        }))
        .unwrap();
        let r_boxes = check_pack(&ok_boxes);
        assert!(r_boxes.ok, "{r_boxes:#?}");

        let bad_solved = pack_of_eq(
            "n = 4",
            serde_json::json!({"kind": "equation", "form": "product", "variable": "n"}),
            r#"Equation(P("n"), given.t / given.a)"#,
        )
        .unwrap();
        let r_solved = check_pack(&bad_solved);
        assert!(!r_solved.ok, "{r_solved:#?}");
        assert!(
            r_solved.results[0].errors.iter().any(|e| e.contains("requested response")),
            "{r_solved:#?}"
        );

        let bad_side = Pack::from_loaded_json(serde_json::json!({
            "checker": "dsl",
            "langs": ["en"],
            "problem": [{
                "id": "eq3",
                "form": "direct",
                "show_as": "math",
                "text": {"en": "Write an equation for {given.a} boxes of n totaling {given.t}."},
                "given": {"a": 5, "t": 30},
                "answer": "30 = 5n",
                "response": {"kind": "equation", "form": "product", "variable": "n", "side": "left"},
                "check": r#"Equation(given.t, given.a * P("n"))"#
            }]
        }))
        .unwrap();
        let r_side = check_pack(&bad_side);
        assert!(!r_side.ok, "{r_side:#?}");
        assert!(
            r_side.results[0].errors.iter().any(|e| e.contains("requested response")),
            "{r_side:#?}"
        );

        let unknown_field = pack_of_eq(
            "6n = 24",
            serde_json::json!({"kind": "equation", "form": "product", "extra": true}),
            r#"Equation(given.a * P("n"), given.t)"#,
        );
        assert!(unknown_field.is_err());

        // Redteam F1: altered-quantity equivalent keys must fail against the check's equation.
        for altered in ["3n = 12", "12n = 48"] {
            let p = pack_of_eq(
                altered,
                serde_json::json!({"kind": "equation", "form": "product", "variable": "n"}),
                r#"Equation(given.a * P("n"), given.t)"#,
            )
            .unwrap();
            let r = check_pack(&p);
            assert!(!r.ok, "expected altered key {altered:?} to be rejected: {r:#?}");
        }
        // Valid equivalents with the exact quantities must pass (including side="right" when check writes left).
        for ok_ans in ["6n = 24", r"6 \times n = 24", "24 = 6n"] {
            let p = pack_of_eq(
                ok_ans,
                serde_json::json!({"kind": "equation", "form": "product", "variable": "n"}),
                r#"Equation(given.a * P("n"), given.t)"#,
            )
            .unwrap();
            let r = check_pack(&p);
            assert!(r.ok, "expected valid key {ok_ans:?} to pass: {r:#?}");
        }
        let ok_side_right = pack_of_eq(
            "24 = 6n",
            serde_json::json!({"kind": "equation", "form": "product", "variable": "n", "side": "right"}),
            r#"Equation(given.a * P("n"), given.t)"#,
        )
        .unwrap();
        assert!(check_pack(&ok_side_right).ok);
        let ok_frac = Pack::from_loaded_json(serde_json::json!({
            "checker": "dsl",
            "langs": ["en"],
            "problem": [{
                "id": "eq_frac",
                "form": "direct",
                "show_as": "math",
                "text": {"en": "Write an equation for {given.a} of n totaling {given.t}."},
                "given": {"a": "1/2", "t": 6},
                "answer": "(1/2)n = 6",
                "response": {"kind": "equation", "form": "product", "variable": "n"},
                "check": r#"Equation(given.a * P("n"), given.t)"#
            }]
        }))
        .unwrap();
        let r_frac = check_pack(&ok_frac);
        assert!(r_frac.ok, "expected fractional product key to pass: {r_frac:#?}");
        let ok_neg = Pack::from_loaded_json(serde_json::json!({
            "checker": "dsl",
            "langs": ["en"],
            "problem": [{
                "id": "eq_neg",
                "form": "direct",
                "show_as": "math",
                "text": {"en": "Write an equation for {given.a} of n totaling {given.t}."},
                "given": {"a": -6, "t": -24},
                "answer": "-6n = -24",
                "response": {"kind": "equation", "form": "product", "variable": "n"},
                "check": r#"Equation(given.a * P("n"), given.t)"#
            }]
        }))
        .unwrap();
        let r_neg = check_pack(&ok_neg);
        assert!(r_neg.ok, "expected negative product key to pass: {r_neg:#?}");
    }

    #[test]
    fn slope_intercept_and_proportional_author_keys_are_enforced() {
        let pack_of = |text: &str, given: serde_json::Value, answer: &str, response: serde_json::Value, check: &str, cross_check: Option<&str>| {
            let mut prob = serde_json::json!({
                "id": "eq",
                "form": "direct",
                "show_as": "math",
                "text": {"en": text},
                "given": given,
                "answer": answer,
                "response": response,
                "check": check
            });
            if let Some(cc) = cross_check {
                prob["cross_check"] = serde_json::json!(cc);
            }
            Pack::from_loaded_json(serde_json::json!({
                "checker": "dsl",
                "langs": ["en"],
                "problem": [prob]
            }))
        };

        // Valid slope_intercept and proportional author keys (including alternate cross_check forms)
        let ok_si = pack_of(
            "A line has slope {given.m} and passes through ({given.x1}, {given.y1}). Write its equation.",
            serde_json::json!({"m": 2, "x1": 1, "y1": 5}),
            "y = 2x + 3",
            serde_json::json!({"kind": "equation", "form": "slope_intercept", "variable": "y"}),
            r#"Equation("y", given.m * P("x") + (given.y1 - given.m * given.x1))"#,
            Some(r#"Equation(P("y") - given.y1, given.m * (P("x") - given.x1))"#),
        )
        .unwrap();
        let r_si = check_pack(&ok_si);
        assert!(r_si.ok, "{r_si:#?}");

        let ok_si_left = pack_of(
            "A line has slope {given.m} and intercept {given.b}. Write its equation.",
            serde_json::json!({"m": 3, "b": -2}),
            "y = 3x - 2",
            serde_json::json!({"kind": "equation", "form": "slope_intercept", "variable": "y", "side": "left"}),
            r#"Equation("y", given.m * P("x") + given.b)"#,
            None,
        )
        .unwrap();
        let r_si_left = check_pack(&ok_si_left);
        assert!(r_si_left.ok, "{r_si_left:#?}");

        let ok_prop = pack_of(
            "Rosa earns {given.rate} for {given.hours} hour. Write h = pe.",
            serde_json::json!({"rate": 8, "hours": 1}),
            r"h = \frac{1}{8}e",
            serde_json::json!({"kind": "equation", "form": "proportional", "variable": "h"}),
            r#"Equation("h", unit_rate(given.hours, given.rate) * P("e"))"#,
            Some(r#"Equation("h", P("e") / given.rate)"#),
        )
        .unwrap();
        let r_prop = check_pack(&ok_prop);
        assert!(r_prop.ok, "{r_prop:#?}");

        // Invalid author keys must fail
        for (label, text, given, answer, response, check) in [
            (
                "standard form for slope_intercept",
                "A line has slope {given.m} and intercept {given.b}.",
                serde_json::json!({"m": 2, "b": 3}),
                "2x - y = -3",
                serde_json::json!({"kind": "equation", "form": "slope_intercept", "variable": "y"}),
                r#"Equation("y", given.m * P("x") + given.b)"#,
            ),
            (
                "wrong side for slope_intercept",
                "A line has slope {given.m} and intercept {given.b}.",
                serde_json::json!({"m": 3, "b": -2}),
                "3x - 2 = y",
                serde_json::json!({"kind": "equation", "form": "slope_intercept", "variable": "y", "side": "left"}),
                r#"Equation("y", given.m * P("x") + given.b)"#,
            ),
            (
                "wrong variable for proportional",
                "A ratio has rate {given.k}.",
                serde_json::json!({"k": 7}),
                "x = y/7",
                serde_json::json!({"kind": "equation", "form": "proportional", "variable": "y"}),
                r#"Equation("y", given.k * P("x"))"#,
            ),
            (
                "nonzero intercept for proportional",
                "A line has slope {given.m} and intercept {given.b}.",
                serde_json::json!({"m": 7, "b": 1}),
                "y = 7x + 1",
                serde_json::json!({"kind": "equation", "form": "proportional", "variable": "y"}),
                r#"Equation("y", given.m * P("x") + given.b)"#,
            ),
            (
                "unexpanded slope_intercept",
                "A line has slope {given.m} and intercept {given.b}.",
                serde_json::json!({"m": 2, "b": 3}),
                "y = 2(x + 1.5)",
                serde_json::json!({"kind": "equation", "form": "slope_intercept", "variable": "y"}),
                r#"Equation("y", given.m * P("x") + given.b)"#,
            ),
            (
                "wrong line key",
                "A line has slope {given.m} and intercept {given.b}.",
                serde_json::json!({"m": 2, "b": 3}),
                "y = 3x + 2",
                serde_json::json!({"kind": "equation", "form": "slope_intercept", "variable": "y"}),
                r#"Equation("y", given.m * P("x") + given.b)"#,
            ),
            (
                "undistributed group negation key swap",
                "A line has slope {given.m} and intercept {given.b}.",
                serde_json::json!({"m": -3, "b": 4}),
                "y = -(3x - 4)",
                serde_json::json!({"kind": "equation", "form": "slope_intercept", "variable": "y"}),
                r#"Equation("y", given.m * P("x") + given.b)"#,
            ),
            (
                "undistributed group negation key reordered",
                "A line has slope {given.m} and intercept {given.b}.",
                serde_json::json!({"m": 2, "b": 3}),
                "y = -(-3 - 2x)",
                serde_json::json!({"kind": "equation", "form": "slope_intercept", "variable": "y"}),
                r#"Equation("y", given.m * P("x") + given.b)"#,
            ),
        ] {
            let p = pack_of(text, given, answer, response, check, None).unwrap();
            let r = check_pack(&p);
            assert!(!r.ok, "expected {label} ({answer}) to fail: {r:#?}");
        }
    }

    #[test]
    fn unique_result_ids_reject_example_and_generated_collisions_without_false_refusals() {
        let ex_obj = |groups_num: i64, ans: &str| serde_json::json!({
            "answer": ans,
            "check": format!("let groups = {groups_num} / 3\nkeep(\"groups\", groups)\ngroups * 2"),
            "text": {"en": format!("A recipe uses 2 cups for every 3 eggs. How many cups go with {groups_num} eggs?")},
            "steps": {"en": ["There are {kept.groups} groups of eggs.", "Each takes 2 cups."]}
        });
        let prob_obj = |id: &str, ans: &str, check: &str| serde_json::json!({
            "id": id,
            "level": "practice",
            "form": "direct",
            "answer": ans,
            "check": check,
            "text": {"en": format!("Compute {id}: {check}.")},
            "hints": {"en": ["A.", "B.", "C."]},
            "work": {"en": "Show it."},
            "solution": {"en": ["Result is {}."]}
        });
        let multi_obj = |id: &str| serde_json::json!({
            "id": id,
            "level": "practice",
            "form": "direct",
            "text": {"en": format!("Parts of {id}.")},
            "hints": {"en": ["A.", "B.", "C."]},
            "work": {"en": "Show it."},
            "solution": {"en": ["{answer.a} and {answer.b}."]},
            "part": [
                {"answer": "4", "check": "2 + 2", "text": {"en": "2 + 2?"}},
                {"answer": "6", "check": "3 + 3", "text": {"en": "3 + 3?"}}
            ]
        });
        let base_pack = |example: serde_json::Value, problems: Vec<serde_json::Value>| -> Pack {
            serde_json::from_value(serde_json::json!({
                "checker": "dsl",
                "grade": 6,
                "langs": ["en"],
                "title": {"en": "T"},
                "example": example,
                "problem": problems
            })).unwrap()
        };

        // Positive: p9 keeps 5 on example and 8 on p9
        let ok_p9 = base_pack(ex_obj(15, "10"), vec![
            serde_json::json!({
                "id": "p9", "level": "practice", "form": "direct", "answer": "16",
                "check": "let groups = 24 / 3\nkeep(\"groups\", groups)\ngroups * 2",
                "text": {"en": "24 eggs in groups of 3."},
                "hints": {"en": ["A.", "B.", "C."]}, "work": {"en": "Show it."},
                "solution": {"en": ["There are {kept.groups} groups, so {}."]}
            })
        ]);
        assert!(validate_pack_schema(&ok_p9).is_empty());
        let r_p9 = check_pack(&ok_p9);
        assert!(r_p9.ok, "{r_p9:#?}");
        assert_eq!(r_p9.results.iter().find(|r| r.id == "example").unwrap().kept["groups"].formatted, "5");
        assert_eq!(r_p9.results.iter().find(|r| r.id == "p9").unwrap().kept["groups"].formatted, "8");

        // Negative: single [example]+example, two [[example]]+example2, multipart collisions, dup, p1+p1.a, versioned example
        let neg_cases = vec![
            ("single example collision", base_pack(ex_obj(15, "10"), vec![prob_obj("example", "16", "8 * 2")])),
            ("two examples example2 collision", base_pack(serde_json::json!([ex_obj(15, "10"), ex_obj(18, "12")]), vec![prob_obj("example2", "16", "8 * 2")])),
            ("multipart example collision", base_pack(ex_obj(15, "10"), vec![multi_obj("example")])),
            ("multipart example2 collision", base_pack(serde_json::json!([ex_obj(15, "10"), ex_obj(18, "12")]), vec![multi_obj("example2")])),
            ("ordinary duplicate id", base_pack(serde_json::json!(false), vec![prob_obj("p1", "4", "2 + 2"), prob_obj("p1", "5", "2 + 3")])),
            ("direct JSON multipart p1+p1.a", base_pack(serde_json::json!(false), vec![multi_obj("p1"), prob_obj("p1.a", "4", "2 + 2")])),
            ("versioned example collision", base_pack(ex_obj(15, "10"), vec![serde_json::json!({
                "id": "example", "level": "practice", "form": "direct", "answer": "4", "check": "given.a + 2",
                "given": {"a": 2}, "text": {"en": "Add 2 to {given.a}."}, "hints": {"en": ["A.", "B.", "C."]},
                "work": {"en": "Show it."}, "solution": {"en": ["Result {}."]},
                "version": [{"given": {"a": 3}, "answer": "5"}]
            })])),
        ];
        for (label, pack) in neg_cases {
            let v_errs = validate_pack_schema(&pack);
            assert!(!v_errs.is_empty(), "{label}: validate_pack_schema passed");
            let report = check_pack(&pack);
            assert!(!report.ok && !report.schema_errors.is_empty(), "{label}: check_pack passed: {report:#?}");
        }

        // Direct check_result_identities call rejects duplicate expected IDs even without validate_single_pack_schema
        let mut errs = Vec::new();
        let dup_exp = vec!["example".to_string(), "example".to_string()];
        let obs = vec![
            verify::ItemCheckResult { id: "example".into(), ok: true, ..Default::default() },
            verify::ItemCheckResult { id: "example".into(), ok: true, ..Default::default() },
        ];
        verify::check_result_identities(&dup_exp, &obs, None, &mut errs);
        assert!(errs.iter().any(|e| e.contains("duplicate expected 'example'")), "{errs:?}");

        // Direct-JSON versioned result ID collision: "p1 (version B)"
        let ver_coll = base_pack(serde_json::json!(false), vec![
            serde_json::json!({
                "id": "p1", "level": "practice", "form": "direct", "answer": "4", "check": "given.a + 2",
                "given": {"a": 2}, "text": {"en": "Add 2 to {given.a}."}, "hints": {"en": ["A.", "B.", "C."]},
                "work": {"en": "Show it."}, "solution": {"en": ["Result {}."]},
                "version": [{"given": {"a": 3}, "answer": "5"}]
            }),
            prob_obj("p1 (version B)", "6", "3 + 3"),
        ]);
        let r_ver = check_pack(&ver_coll);
        assert!(!r_ver.ok && r_ver.schema_errors.iter().any(|e| e.contains("duplicate versioned result id")), "{r_ver:#?}");

        // Positive noncollisions: example=false with example/example2, single [example] with example2 (single/multipart), two examples with example3
        for (label, pack) in [
            ("false + example/example2", base_pack(serde_json::json!(false), vec![prob_obj("example", "4", "2 + 2"), prob_obj("example2", "6", "3 + 3")])),
            ("one example + example2", base_pack(ex_obj(15, "10"), vec![prob_obj("example2", "6", "3 + 3")])),
            ("one example + multipart example2", base_pack(ex_obj(15, "10"), vec![multi_obj("example2")])),
            ("two examples + example3", base_pack(serde_json::json!([ex_obj(15, "10"), ex_obj(18, "12")]), vec![prob_obj("example3", "6", "3 + 3")])),
        ] {
            assert!(validate_pack_schema(&pack).is_empty(), "{label}: {:?}", validate_pack_schema(&pack));
            let r = check_pack(&pack);
            assert!(r.ok, "{label}: {r:#?}");
        }
    }

    #[test]
    fn point_slope_and_center_radius_author_keys_are_enforced() {
        let pack_of = |text: &str, answer: &str, check: &str, response: serde_json::Value| {
            serde_json::from_value::<Pack>(serde_json::json!({
                "checker": "dsl",
                "langs": ["en"],
                "example": false,
                "problem": [{
                    "id": "p1",
                    "level": "practice",
                    "form": "direct",
                    "answer": answer,
                    "show_as": "math",
                    "check": check,
                    "response": response,
                    "text": {"en": text},
                    "hints": {"en": ["A.", "B.", "C."]},
                    "work": {"en": "Show it."},
                    "solution": {"en": ["Result: {}."]}
                }]
            }))
            .expect("pack JSON parses")
        };

        // Point-slope valid & invalid author keys
        let ps_ok = pack_of("Write the equation of the line through (1, 2) with slope 3.", "y - 2 = 3(x - 1)", "Line(Point(1,2), 3)", serde_json::json!({"kind": "equation", "form": "point_slope", "variable": "y"}));
        assert!(check_pack(&ps_ok).ok, "{:?}", check_pack(&ps_ok));
        let ps_bad = pack_of("Write the equation of the line through (1, 2) with slope 3.", "y = 3x - 1", "Line(Point(1,2), 3)", serde_json::json!({"kind": "equation", "form": "point_slope", "variable": "y"}));
        assert!(!check_pack(&ps_bad).ok);

        // Center-radius valid & invalid author keys
        let cr_ok = pack_of("Write the equation of the circle with center (2, -3) and radius 5.", "(x - 2)^2 + (y + 3)^2 = 25", r#"Equation(P("x-2")^2 + P("y+3")^2, 5^2)"#, serde_json::json!({"kind": "equation", "form": "center_radius"}));
        assert!(check_pack(&cr_ok).ok, "{:?}", check_pack(&cr_ok));
        let cr_bad = pack_of("Write the equation of the circle with center (2, -3) and radius 5.", "x^2 + y^2 - 4x + 6y - 12 = 0", r#"Equation(P("x-2")^2 + P("y+3")^2, 5^2)"#, serde_json::json!({"kind": "equation", "form": "center_radius"}));
        assert!(!check_pack(&cr_bad).ok);
    }
}
