//! Words and lists a check reads in a picture: a name with a word in it, the places of what fits, the place of the
//! largest, a table read by a name the check works out, and the language an answer is read in.
use math_engine_dsl::{in_language, run};
use serde_json::json;

fn answer_with(src: &str, figure: serde_json::Value, key: &str) {
    let value = run(src, Some(&figure), None).unwrap_or_else(|e| panic!("{src}: {e}")).value;
    assert_eq!(value.format_as(None).unwrap(), key, "{src}");
}
fn answer(src: &str, key: &str) {
    let value = run(src, None, None).unwrap_or_else(|e| panic!("{src}: {e}")).value;
    assert_eq!(value.format_as(None).unwrap(), key, "{src}");
}
fn reject(src: &str, why: &str) {
    match run(src, None, None) {
        Ok(out) => panic!("accepted {src}: {:?}", out.value),
        Err(e) => assert!(e.to_string().contains(why), "{src}: {e}"),
    }
}

#[test]
fn words_in_a_name() {
    answer(r#"contains("small yellow triangle", "triangle")"#, "true");
    answer(r#"contains("small yellow square", "triangle")"#, "false");
    answer(r#"startsWith("big cube", "big ")"#, "true");
    answer(r#"endsWith("half circle", "circle")"#, "true");
    answer(r#"endsWith("circle top", "circle")"#, "false");
    answer(r#"lastWord("big red cone")"#, "cone");
    answer(r#"lastWord("cone")"#, "cone");
    answer(r#"join(split("A 4 B", " "), "-")"#, "A-4-B");
    reject(r#"lastWord("   ")"#, "empty");
    reject(r#"contains("triangle", 3)"#, "words in words");
    reject(r#"split("a b", "")"#, "mark");
}

#[test]
fn a_list_and_its_places() {
    answer(r#"contains(["cube", "cone"], "cone")"#, "true");
    answer(r#"contains([1, 2, 3], "2")"#, "false");
    answer(r#"positionOf(["cube", "cone", "ball"], "ball")"#, "2");
    answer(r#"positionOfLargest([3, 5, 2, 5])"#, "1");
    answer(r#"positionOfSmallest([3, 5, 2, 5])"#, "2");
    answer(r#"slice([10, 20, 30, 40], 1, 3)"#, "20, 30");
    answer(r#"slice([10, 20, 30, 40], -2)"#, "30, 40");
    answer(r#"len(slice([10, 20], 3))"#, "0");
    answer(r#"join([1, 3, 5], ", ")"#, "1, 3, 5");
    answer(r#"join([1/2, 3/4], "; ")"#, "1/2; 3/4");
    reject(r#"positionOf(["cube"], "ball")"#, "nowhere");
    reject(r#"positionOfLargest([])"#, "something in it");
}

#[test]
fn map_and_filter_name_each_item() {
    answer(r#"map([1, 2, 3], "n", n * n)"#, "1, 4, 9");
    answer(r#"filter([4, 7, 9, 12], "n", mod(n, 3) == 0)"#, "9, 12");
    answer(r#"sum(map(filter(range(1, 11), "k", mod(k, 2) == 1), "k", k * 2))"#, "50");
    // The places, counted from 1, of the shapes with a triangle in their name.
    let pick = json!({ "pick": ["small yellow triangle", "big blue circle", "triangle", "square"] });
    answer_with(
        r#"let shapes = figure.pick
join(filter(range(1, len(shapes) + 1), "place", contains(shapes[place - 1], "triangle")), ", ")"#,
        pick,
        "1, 3",
    );
    // Things in a picture are tables: map reads a field of each, and filter keeps whole things.
    let groups = json!({ "pick": [{ "objects": 3 }, { "objects": 5 }, { "objects": 4 }] });
    answer_with(r#"positionOfLargest(map(figure.pick, "group", group.objects)) + 1"#, groups.clone(), "2");
    answer_with(r#"len(filter(figure.pick, "group", group.objects > 3))"#, groups.clone(), "2");
    answer_with(r#"len(figure.pick)"#, groups, "3");
    // The name is the item's only inside, and the check's own names stay as they were.
    reject(r#"let n = 2
map([1], "n", n)"#, "already means something");
    reject(r#"map([1], "x", x) + x"#, "unknown identifier 'x'");
    reject(r#"map([1], "PI", 1)"#, "already means something");
    reject(r#"map([1], x, 1)"#, "in quotes");
    reject(r#"filter([1, 2], "n", n + 1)"#, "true or false");
    reject(r#"map(3, "n", n)"#, "goes through a list");
}

#[test]
fn a_table_read_by_a_name_the_check_works_out() {
    answer(r#"record("en", "yes", "es", "sí")["es"]"#, "sí");
    let fig = json!({ "price": { "apple": 3, "pear": 5 } });
    answer_with(r#"let fruit = "pear"
figure.price[fruit] * 2"#, fig, "10");
    reject(r#"record("en", "yes")["fr"]"#, "no field");
    reject(r#"[1, 2]["a"]"#, "read by a place");
}

#[test]
fn gcd_and_lcm_of_more_than_two() {
    answer("lcm(2, 3, 4)", "12");
    answer("lcm(lcm(2, 3), 4)", "12");
    answer("gcd(12, 18, 30)", "6");
    answer("lcm(30, 35)", "210");
}

#[test]
fn a_choice_goes_on_over_lines() {
    for src in [
        "let a = 5\nif a > 7 { \"big\" }\nelse if a > 3 { \"mid\" }\nelse { \"small\" }",
        "let a = 5\nif a > 7 {\n  \"big\"\n} else if a > 3 {\n  \"mid\"\n} else {\n  \"small\"\n}",
        "let a = 5\nlet b = if a > 7 { \"big\" }\n  else if a > 3 { \"mid\" }\n  else { \"small\" }\nb",
    ] {
        answer(src, "mid");
    }
}

#[test]
fn language_is_the_one_an_answer_is_read_in() {
    let src = r#"if 2 > 1 { record("en", "yes", "es", "sí")[language] } else { "no" }"#;
    for (lang, key) in [("en", "yes"), ("es", "sí")] {
        let value = in_language(lang, || run(src, None, None)).unwrap_or_else(|e| panic!("{e}")).value;
        assert_eq!(value.format_as(None).unwrap(), key);
    }
    // Outside a problem answered in each language, the check is told where language comes from.
    reject(src, "in each language");
    reject("let language = 3\nlanguage", "already means something");
}

/// sort puts numbers of every kind in order, least first, and takes a list of words in no order but its own.
#[test]
fn sort_puts_numbers_of_every_kind_in_order() {
    let run = |code: &str| math_engine_dsl::run(code, None, None).map(|o| o.value.to_string());
    assert_eq!(run("sort([root(10), F(22, 7), PI, F(314, 100)])").unwrap(), run("[F(314, 100), PI, F(22, 7), root(10)]").unwrap());
    assert_eq!(run("sort([3, 1, 2, 1])").unwrap(), "[1, 1, 2, 3]");
    assert_eq!(run("sort([])").unwrap(), "[]");
    assert!(run(r#"sort([1, "two"])"#).is_err());
}

/// A word on a list is never a number: a picture's blank bar, "", is found by its place, and the counts on either side
/// of it are what the picture draws.
#[test]
fn a_blank_is_found_by_its_place() {
    let figure = serde_json::json!({"histogram": [3, 7, "", 9, 4]});
    let run = |code: &str| math_engine_dsl::run(code, Some(&figure), None).map(|o| o.value.to_string());
    let drawn = "let h = figure.histogram\nlet blank = positionOf(h, \"\")\nsum(slice(h, 0, blank)) + sum(slice(h, blank + 1))";
    assert_eq!(run(drawn).unwrap(), "23");
    assert_eq!(run(r#"contains(["3", "4"], 3)"#).unwrap(), "false");
}

/// A coin in a picture is read as the word written, so "£1" is the pound coin, 100 pence, and not the amount 1.
#[test]
fn a_coin_in_a_picture_is_read_as_its_word() {
    answer_with(r#"sum(map(figure.money, "piece", coin(piece)))"#, json!({"money": ["£1", "50p", "5p"]}), "155");
    answer_with("coin(figure.money[0])", json!({"money": ["£1"]}), "100");
}

/// flat sets the lists a map of maps makes one after another, as one list: every pair, in the order they were made.
#[test]
fn flat_makes_one_list_of_lists() {
    let run = |code: &str| math_engine_dsl::run(code, None, None).map(|o| o.value.to_string());
    assert_eq!(run("flat([[1, 2], [3], []])").unwrap(), "[1, 2, 3]");
    assert_eq!(run(r#"flat(map(["H", "T"], "a", map(["H", "T"], "b", join([a, b], ""))))"#).unwrap(), run(r#"["HH", "HT", "TH", "TT"]"#).unwrap());
    assert!(run("flat(3)").is_err());
}
