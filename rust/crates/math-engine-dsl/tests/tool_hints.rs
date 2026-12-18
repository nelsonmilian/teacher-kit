//! A tool that refuses says what it found and what to write instead: the names a lookup knows, the counts books do not
//! agree on, a word where a number goes, a machine rule it cannot run, a clock with no half of the day, a day not in
//! the month, and a tie, named.
use math_engine_dsl::run;

/// The refusal a check gets.
fn refused(check: &str) -> String {
    match run(check, None, None) {
        Ok(out) => panic!("{check} was taken: {}", out.value),
        Err(e) => e.to_string(),
    }
}

fn says(check: &str, words: &[&str]) {
    let why = refused(check);
    for w in words {
        assert!(why.contains(w), "{check}: {why}\n  does not say: {w}");
    }
}

fn gives(check: &str, key: &str) {
    let value = run(check, None, None).unwrap_or_else(|e| panic!("{check}: {e}")).value;
    assert_eq!(value.format_as(None).unwrap(), key, "{check}");
}

#[test]
fn a_solid_with_a_curved_surface_says_books_do_not_agree_and_what_it_gives_instead() {
    says(r#"solid("cylinder").faces"#, &[
        "Books do not agree on the faces of a cylinder",
        r#"solid("cylinder").flat is how many flat faces it has, 2, and .curved how many curved, 1."#,
    ]);
    says(r#"solid("cone").edges"#, &["Books do not agree on the edges of a cone", "flat faces it has, 1"]);
    says(r#"solid("spheres").vertices"#, &["Books do not agree on the vertices of a sphere", "flat faces it has, 0"]);
    // What it does give stays, and a solid with flat faces gives all three.
    gives(r#"solid("cylinder").flat"#, "2");
    gives(r#"solid("cone").curved"#, "1");
    gives(r#"solid("cube").faces + solid("cube").vertices - solid("cube").edges"#, "2");
    gives(r#"solid("pirámide cuadrada").edges"#, "8");
    // A field no result has says which fields it does have.
    says(r#"solid("cube").colour"#, &["This result has no .colour. It has .curved, .edges, .faces, .flat, .rolls and .vertices."]);
}

#[test]
fn a_name_a_lookup_does_not_know_is_refused_with_the_names_it_knows() {
    says(r#"sides("hexagram")"#, &[r#"sides does not know "hexagram". It knows triangle,"#, "hexagon", "kite", "as hexágono"]);
    says(r#"solid("donut")"#, &[r#"solid does not know "donut". It knows cube,"#, "cylinder", "a triangular, square, pentagonal, hexagonal or octagonal prism or pyramid"]);
    says(r#"coin("loonie")"#, &[r#"coin does not know "loonie". It knows penny, nickel, dime, quarter, half dollar, dollar,"#, "€2", "£1"]);
    says(r#"cut("torus", "parallel")"#, &[r#"cut does not know "torus". It knows cylinder, cone,"#, "square pyramid"]);
    // A known solid cut a way that leaves no one shape is told the ways it can be cut.
    says(r#"cut("cube", "slanted")"#, &[
        r#"cut("cube", "parallel"), cut("cube", "perpendicular")"#,
        "The shape a slanted cut leaves on this solid depends on where it runs.",
    ]);
    says(r#"cut("cone", "sideways")"#, &[r#"cut("cone", "slanted")"#, "parallel is level with the base"]);
    // A plural, an alias and the names that are known still give their facts.
    gives(r#"sides("hexagons")"#, "6");
    gives(r#"coin("pennies") + coin("dollar coin")"#, "101");
    gives(r#"cut("cones", "parallel")"#, "circle");
}

#[test]
fn pairing_reads_a_word_as_a_word_and_says_the_check_names_the_matches() {
    says(r#"pairing([["tall"], ["short"]])"#, &[
        r#"pairing cannot read "short" as a number or an expression, so the check says which things match."#,
    ]);
    // Numbers and expressions still match, letters side by side among them.
    gives(r#"pairing([["2(x + 3)", "x + x", "3/4"], ["2x", "0.75", "2x + 6"]])"#, "3, 1, 2");
    gives(r#"pairing([["xy", "2x"], ["x + x", "yx"]])"#, "2, 1");
}

#[test]
fn a_machine_rule_it_cannot_run_says_how_rules_are_written() {
    says(r#"Machine(["plus 2"]).out(1)"#, &[r#"Machine(["× 3", "+ 2"])"#, r#"The signs are + - × ÷ and ^, and "plus 2" is not one."#]);
    says(r#"Machine(["+ two"]).out(1)"#, &[r#""+ two" is not one."#]);
    says(r#"Machine(["÷ 0"]).out(1)"#, &[r#"A machine rule cannot divide by 0, and "÷ 0" does."#]);
    says(r#"Machine(["^ 7"]).out(1)"#, &["A machine rule raises to a whole power from 0 to 6"]);
    says(r#"Machine(["× 3", "^ 2"]).in(36)"#, &[
        r#".in cannot run the rule "^ 2" backwards"#,
        "a rule that raises to a power cannot be run backwards to one number",
        "Ask what comes out instead, with .out(...).",
    ]);
    says(r#"Machine(["× 0"]).in(0)"#, &["a rule that multiplies by 0 gives 0 whatever goes in"]);
    gives(r#"Machine(["× 3", "+ 2"]).in(14)"#, "4");
    gives(r#"Machine("x 2", "+ 1/2").out("1/4")"#, "1");
}

#[test]
fn a_clock_with_no_half_of_the_day_says_to_write_a_m_or_p_m() {
    says(r#"Time("7:15").as("24")"#, &[
        "7:15 has no a.m. or p.m., so it is not known which half of the day it is in",
        r#"Time("7:15 p.m.").as("24")"#,
    ]);
    says(r#"Time("7:15 p.m.").as("13")"#, &[r#"as takes "12" or "24""#, r#"not "13""#]);
    gives(r#"Time("7:15 p.m.").as("24")"#, "19:15");
}

#[test]
fn a_day_not_in_the_month_says_which_days_are() {
    says(r#"weekday([30, "wednesday"], 31)"#, &["The day is a whole number from 1 to 30, not 31."]);
    says(r#"weekday("2027-02-30")"#, &["from 1 to 28, not 30."]);
    says(r#"weekday([30, "wensday"], 3)"#, &[r#""wensday" is not a day of the week."#]);
    says(r#"weekday("2027-13-01")"#, &[r#"weekday takes a date, weekday("2027-03-12")"#]);
    gives(r#"weekday("2027-03", 12)"#, "Friday");
}

#[test]
fn a_tie_names_what_is_tied_and_what_to_ask_for() {
    // Two trees are as short, and two ways: the length is asked for, and which roads is refused with why.
    gives(r#"Network(["AB 1", "BC 1", "AC 1"]).tree().weight"#, "2");
    says(r#"Network(["AB 1", "BC 1", "AC 1"]).tree().roads"#, &[
        "More than one tree is the shortest here, so a problem cannot ask which roads it has. Ask for its length: tree().weight.",
    ]);
    gives(r#"Network(["AB 1", "BC 1", "AD 1", "DC 1"]).shortest("A", "C").length"#, "2");
    says(r#"Network(["AB 1", "BC 1", "AD 1", "DC 1"]).shortest("A", "C").path"#, &[
        "More than one way from A to C is the shortest",
        r#"Ask for its length: shortest("A", "C").length."#,
    ]);
    gives(r#"Network(["AB 1", "BC 2", "AC 5"]).shortest("A", "C").path"#, "A, B, C");
    // greatest and least name the two that tie, what they come to, and how to say what a tie gives.
    says(r#"greatest(record("Rosa", 3 / 4, "Theo", 6 / 8))"#, &[
        "greatest found a tie: Rosa and Theo both come to 3/4, so neither is the greatest.",
        r#"greatest(record("Rosa", 4, "Theo", 4), "Same")"#,
    ]);
    says(r#"greatest([Point(0, 6), Point(8, 0), Point(2, 0)], [3, 4])"#, &[
        "greatest found a tie: (0, 6) and (8, 0) both come to 24",
        r#"greatest(points, [3, 4], "Same")"#,
    ]);
    gives(r#"greatest(record("Rosa", 3 / 4, "Theo", 6 / 8), "Same")"#, "Same");
}
