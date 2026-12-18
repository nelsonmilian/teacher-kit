//! A check that only writes a fact down, known(6) for the sides of a hexagon, is refused and pointed to the facts the
//! math engine looks up, which are checked. A check that writes a number down without known is not.

use math_engine_schema::{check_pack, Pack};
use serde_json::json;

fn errors(check: &str, answer: &str) -> Vec<String> {
    let pack: Pack = serde_json::from_value(json!({"problem": [{
        "id": "p1",
        "text": {"en": "How many sides does a hexagon have?"},
        "answer": answer,
        "check": check
    }]}))
    .expect("a pack");
    let report = check_pack(&pack);
    assert!(report.schema_errors.is_empty(), "{:?}", report.schema_errors);
    report.results.into_iter().next().unwrap().errors
}

#[test]
fn a_fact_written_down_with_known_is_pointed_to_the_facts_looked_up() {
    let said = errors("known(6)", "6");
    assert!(
        said.iter().any(|e| e.contains("only writes the answer down")
            && e.contains("A fact the math engine knows is looked up, and so is checked")
            && e.contains(r#"sides("hexagon")"#)
            && e.contains(r#"solid("cube").faces"#)
            && e.contains(r#"coin("dime")"#)
            && e.contains(r#"Amount(1, "week").to("days")"#)),
        "{said:?}"
    );
    // The fact looked up is worked out and checked, and a number written down with no known is not told of facts.
    assert!(errors(r#"sides("hexagon")"#, "6").is_empty());
    assert!(errors(r#"sides("hexagon")"#, "5").iter().any(|e| e.contains("check gives 6")));
    let plain = errors("6", "6");
    assert!(plain.iter().any(|e| e.contains("only writes the answer down")), "{plain:?}");
    assert!(!plain.iter().any(|e| e.contains("A fact the math engine knows")), "{plain:?}");
}
