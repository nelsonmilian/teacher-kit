use math_engine_grader::{grade_typed, read_endpoint, EndpointRequest, GradeRequest};
use serde_json::{json, Value};

fn grade(problem: Value, typed: &str, options: Value) -> Option<String> {
    let req: GradeRequest = serde_json::from_value(json!({
        "problem": problem,
        "typed": typed,
        "options": options
    }))
    .expect("valid GradeRequest");
    grade_typed(&req).grade
}

fn grade_simple(problem: Value, typed: &str) -> Option<String> {
    grade(problem, typed, json!({}))
}

#[test]
fn vertical_slice_numbers_fractions_algebra_and_forms() {
    // Equivalent numeric forms
    assert_eq!(grade_simple(json!({"answer": "3/4"}), "0.75").as_deref(), Some("right"));
    assert_eq!(grade_simple(json!({"answer": "3/4"}), "75%").as_deref(), Some("right"));
    assert_eq!(grade_simple(json!({"answer": "3/4"}), "\\frac{6}{8}").as_deref(), Some("right"));
    assert_eq!(grade_simple(json!({"answer": "3/4"}), "0.74").as_deref(), Some("notYet"));

    // Requested fraction form + denominator + simplified
    let frac_req = json!({"answer": "6/8", "response": {"kind": "fraction", "denominator": 8}});
    assert_eq!(grade_simple(frac_req.clone(), "6/8").as_deref(), Some("right"));
    assert_eq!(grade_simple(frac_req.clone(), "3/4").as_deref(), Some("denominator"));
    assert_eq!(grade_simple(frac_req.clone(), "0.75").as_deref(), Some("fraction"));
    assert_eq!(grade_simple(frac_req, "5/8").as_deref(), Some("notYet"));

    let simp_req = json!({"answer": "3/4", "response": {"kind": "fraction", "simplified": true}});
    assert_eq!(grade_simple(simp_req.clone(), "3/4").as_deref(), Some("right"));
    assert_eq!(grade_simple(simp_req.clone(), "6/8").as_deref(), Some("simplify"));
    assert_eq!(grade_simple(simp_req, "0.75").as_deref(), Some("fraction"));

    // Requested decimal, money, mixed, scientific forms
    assert_eq!(
        grade_simple(json!({"answer": "0.5", "response": {"kind": "decimal"}}), "1/2").as_deref(),
        Some("decimal")
    );
    assert_eq!(
        grade_simple(json!({"answer": "$2.50", "response": {"kind": "money"}}), "2.5").as_deref(),
        Some("money")
    );
    assert_eq!(
        grade_simple(json!({"answer": "$2.50", "response": {"kind": "money"}}), "$2.50").as_deref(),
        Some("right")
    );
    assert_eq!(
        grade_simple(json!({"answer": "1 1/2", "response": {"kind": "mixed"}}), "3/2").as_deref(),
        Some("mixed")
    );
    assert_eq!(
        grade_simple(json!({"answer": "1 1/2", "response": {"kind": "mixed"}}), "1 1/2").as_deref(),
        Some("right")
    );
    assert_eq!(
        grade_simple(
            json!({"answer": "3.0 × 10^8", "show_as": "math", "response": {"kind": "scientific", "figures": 2}}),
            "3.0e8"
        )
        .as_deref(),
        Some("right")
    );
    assert_eq!(
        grade_simple(
            json!({"answer": "3.0 × 10^8", "show_as": "math", "response": {"kind": "scientific", "figures": 2}}),
            "300000000"
        )
        .as_deref(),
        Some("scientific")
    );

    // Algebra equivalence: x + x + 2 vs 2(x + 1), expanded vs factored
    let open_alg = json!({"answer": "2x + 2", "show_as": "math"});
    assert_eq!(grade_simple(open_alg.clone(), "x + x + 2").as_deref(), Some("right"));
    assert_eq!(grade_simple(open_alg.clone(), "2(x + 1)").as_deref(), Some("right"));
    assert_eq!(grade_simple(open_alg.clone(), "4(x + 1)/2").as_deref(), Some("right"));
    // Holes at x = 0 and x = 2 must be rejected!
    assert_eq!(grade_simple(open_alg.clone(), "(2x^2 + 2x)/x").as_deref(), Some("notYet"));
    assert_eq!(grade_simple(open_alg.clone(), "2x + 2 + 0/(x - 2)").as_deref(), Some("notYet"));
    assert_eq!(grade_simple(open_alg.clone(), "(2x + 2)*x^0").as_deref(), Some("notYet"));
    // Extra variable y - y must be rejected!
    assert_eq!(grade_simple(open_alg, "2x + 2 + y - y").as_deref(), Some("notYet"));

    // Factoring vs expansion
    let exp_p = json!({"answer": "x^2 + 2x + 1", "show_as": "math", "response": {"kind": "expanded"}});
    assert_eq!(grade_simple(exp_p.clone(), "1 + 2x + x^2").as_deref(), Some("right"));
    assert_eq!(grade_simple(exp_p.clone(), "(x + 1)^2").as_deref(), Some("expanded"));
    assert_eq!(grade_simple(exp_p, "x^2 + x + 1").as_deref(), Some("notYet"));

    let fac_p = json!({"answer": "(x + 1)^2", "show_as": "math", "response": {"kind": "factored"}});
    assert_eq!(grade_simple(fac_p.clone(), "(1 + x)(x + 1)").as_deref(), Some("right"));
    assert_eq!(grade_simple(fac_p.clone(), "(-1 - x)(-x - 1)").as_deref(), Some("right"));
    assert_eq!(grade_simple(fac_p.clone(), "x^2 + 2x + 1").as_deref(), Some("factored"));
    assert_eq!(grade_simple(fac_p.clone(), "(x + 1 + 0)(x + 1)").as_deref(), Some("factored"));
    assert_eq!(grade_simple(fac_p, "(x - 1)(x + 1)").as_deref(), Some("notYet"));
}

#[test]
fn domain_awareness_positive_letters_radicals_and_inequalities() {
    // sqrt(x^2) vs x depends on letters = { x: "positive" }
    let root_p = json!({"answer": "|x|", "show_as": "math"});
    assert_eq!(grade_simple(root_p.clone(), "sqrt(x^2)").as_deref(), Some("right"));
    assert_eq!(grade_simple(root_p, "x").as_deref(), Some("notYet"));

    let pos_p = json!({"answer": "x", "show_as": "math", "letters": {"x": "positive"}});
    assert_eq!(grade_simple(pos_p.clone(), "sqrt(x^2)").as_deref(), Some("right"));
    assert_eq!(grade_simple(pos_p.clone(), "|x|").as_deref(), Some("right"));
    assert_eq!(grade_simple(pos_p, "-x").as_deref(), Some("notYet"));

    // Inequalities: preserve direction and excluded values
    let ineq = json!({"answer": "1/x > 2", "show_as": "math"});
    assert_eq!(grade_simple(ineq.clone(), "2 < 1/x").as_deref(), Some("right"));
    assert_eq!(grade_simple(ineq.clone(), "-1/x < -2").as_deref(), Some("right"));
    assert_eq!(grade_simple(ineq.clone(), "(1 - 2x)/x > 0").as_deref(), Some("right"));
    assert_eq!(grade_simple(ineq.clone(), "x/x^2 > 2").as_deref(), Some("right"));
    assert_eq!(grade_simple(ineq.clone(), "1 > 2x").as_deref(), Some("notYet"));
    assert_eq!(grade_simple(ineq.clone(), "(-1 + 2x)/x > 0").as_deref(), Some("notYet"));
    assert_eq!(grade_simple(ineq, "x/(x*x) > 2 + 0/(x + 1)").as_deref(), Some("notYet"));

    // Definite nonvanishing multivariate denominator x^2 + y^2 + 1
    let rat = json!({"answer": "(x + y)/(x - y)", "show_as": "math"});
    assert_eq!(grade_simple(rat.clone(), "(x + y)/(x - y) + 0/(x^2 + y^2 + 1)").as_deref(), Some("right"));
    assert_eq!(grade_simple(rat.clone(), "(x + y)/(x - y) + 0/(x^2 + y^2 - 1)").as_deref(), Some("notYet"));
    assert_eq!(grade_simple(rat, "(x + y)/(x - y) + 0/y").as_deref(), Some("notYet"));

    // Cancelled hole in worked.excluded must NOT permit student to re-introduce an extra hole absent from printed key
    let cancelled_worked = json!({
        "ok": true,
        "worked": {
            "kind": "fraction",
            "value": {
                "top": {"x": "6", "y": "13", "": "1"},
                "bottom": {"x": "1", "y": "-17", "": "11"},
                "excluded": [{"x": "1", "y": "-17", "": "11"}, {"x": "1", "y": "-1"}]
            }
        }
    });
    assert_eq!(
        grade(
            json!({"answer": "(6x + 13y + 1)/(x - 17y + 11)", "show_as": "math"}),
            "(6*x+13*y+1)/(x-17*y+11)+0/(x-y)",
            json!({"result": cancelled_worked})
        )
        .as_deref(),
        Some("notYet")
    );

    // Complex and real irrational factor pairs (classroom oracle regression)
    let complex_factored = json!({
        "answer": "(x+i√2)(x-i√2)",
        "show_as": "math",
        "response": {"kind": "factored"}
    });
    assert_eq!(grade_simple(complex_factored.clone(), "(x-i√2)(x+i√2)").as_deref(), Some("right"));
    assert_eq!(grade_simple(complex_factored.clone(), "(x+i√2)(x-i√2)").as_deref(), Some("right"));
    assert_eq!(grade_simple(complex_factored.clone(), "x^2+2").as_deref(), Some("factored"));
    assert_eq!(grade_simple(complex_factored, "(x+i√2)^2").as_deref(), Some("notYet"));

    let real_factored = json!({
        "answer": "(x-√2)(x+√2)",
        "show_as": "math",
        "response": {"kind": "factored"}
    });
    assert_eq!(grade_simple(real_factored.clone(), "(√2+x)(x-√2)").as_deref(), Some("right"));
    assert_eq!(grade_simple(real_factored.clone(), "x^2-2").as_deref(), Some("factored"));
    assert_eq!(grade_simple(real_factored, "(x-√2)^2").as_deref(), Some("notYet"));
}

#[test]
fn units_localization_choices_sets_intervals_and_linear_subchecks() {
    // Units (EN + ES)
    let cm = json!({"answer": "25", "unit": {"en": "cm", "es": "cm"}});
    assert_eq!(grade(cm.clone(), "25 cm", json!({"language": "en"})).as_deref(), Some("right"));
    assert_eq!(grade(cm.clone(), "25 centimeters", json!({"language": "en"})).as_deref(), Some("right"));
    assert_eq!(grade(cm.clone(), "25 centímetros", json!({"language": "es"})).as_deref(), Some("right"));
    assert_eq!(grade(cm.clone(), "25 sq cm", json!({"language": "en"})).as_deref(), Some("notYet"));
    assert_eq!(grade(cm, "25 m", json!({"language": "en"})).as_deref(), Some("notYet"));

    // Localization: Spanish decimal comma & Arabic-Indic digits
    let numbers = json!({
        "es": {"decimal": ",", "thousands": "."},
        "ar": {"decimal": "٫", "thousands": "٬", "digits": "٠١٢٣٤٥٦٧٨٩"}
    });
    assert_eq!(
        grade(
            json!({"answer": "12.5"}),
            "12,5",
            json!({"language": "es", "sourceLanguage": "en", "numbers": numbers})
        )
        .as_deref(),
        Some("right")
    );
    assert_eq!(
        grade(
            json!({"answer": "1250.5"}),
            "١٬٢٥٠٫٥",
            json!({"language": "ar", "sourceLanguage": "en", "numbers": numbers})
        )
        .as_deref(),
        Some("right")
    );

    // Sets & Intervals
    let set_p = json!({"answer": "-3, 3", "response": {"kind": "set"}});
    assert_eq!(grade_simple(set_p.clone(), "±3").as_deref(), Some("right"));
    assert_eq!(grade_simple(set_p.clone(), "{3, -3}").as_deref(), Some("right"));
    assert_eq!(grade_simple(set_p, "3, 3").as_deref(), Some("notYet"));

    let region_p = json!({"answer": "x < -2 or x > 2", "show_as": "math"});
    assert_eq!(grade_simple(region_p.clone(), "(-∞, -2) ∪ (2, ∞)").as_deref(), Some("right"));
    assert_eq!(grade_simple(region_p.clone(), "2 < x or -2 > x").as_deref(), Some("right"));
    assert_eq!(grade_simple(region_p, "x < -2 or x ≥ 2").as_deref(), Some("notYet"));

    // Multiple choice
    let mc = json!({"answer": "12", "choices": ["8", "12", "16", "20"]});
    assert_eq!(grade_simple(mc.clone(), "B").as_deref(), Some("right"));
    assert_eq!(grade_simple(mc.clone(), "b").as_deref(), Some("right"));
    assert_eq!(grade_simple(mc.clone(), "12").as_deref(), Some("right"));
    assert_eq!(grade_simple(mc, "A").as_deref(), Some("notYet"));

    // Linear isolate with model, meaning, graph feedback codes
    let lin_problem = json!({
        "answer": "x ≥ 4",
        "show_as": "math",
        "response": {"kind": "isolated", "variable": "x"},
        "math": {"operation": "isolate", "statement": "3x + 5 ≥ 17", "prompt": "tickets", "graph": true}
    });
    let deriv = json!({
        "ok": true,
        "derivation": {
            "variable": "x",
            "input": ["3x + 5", "≥", "17"],
            "steps": [{"after": ["x", "≥", "4"]}],
            "shade": ["4", "right", "closed"]
        }
    });
    assert_eq!(grade(lin_problem.clone(), "3x + 5 ≥ 17", json!({"result": deriv})).as_deref(), Some("isolated"));
    assert_eq!(
        grade(lin_problem.clone(), "x ≥ 4", json!({"result": deriv, "model": "x ≥ 4"})).as_deref(),
        Some("model")
    );
    assert_eq!(
        grade(
            lin_problem.clone(),
            "x ≥ 4",
            json!({"result": deriv, "model": "5 + 3x ≥ 17", "meaning": "wrong"})
        )
        .as_deref(),
        Some("meaning")
    );
    assert_eq!(
        grade(
            lin_problem.clone(),
            "x ≥ 4",
            json!({"result": deriv, "model": "5 + 3x ≥ 17", "meaning": "price", "shade": ["4", "right", "open"]})
        )
        .as_deref(),
        Some("graph")
    );
    assert_eq!(
        grade(
            lin_problem,
            "4 ≤ x",
            json!({"result": deriv, "model": "17 ≤ 3x + 5", "meaning": "price", "shade": ["4", "right", "closed"]})
        )
        .as_deref(),
        Some("right")
    );

    // Non-gradable & oversized/malformed inputs
    assert_eq!(grade_simple(json!({"answer": "4", "open": true}), "4"), None);
    assert_eq!(grade_simple(json!({"answer": "4", "proof": "yes"}), "4"), None);
    assert_eq!(grade_simple(json!({"answer": "4", "varies": true}), "4"), None);
    assert_eq!(grade_simple(json!({"answer": "4"}), &("1".repeat(5000))).as_deref(), Some("notYet"));
    assert_eq!(grade_simple(json!({"answer": "2x + 2", "show_as": "math"}), "2x + 2 + (x+x)^99999999").as_deref(), Some("notYet"));

    // Endpoint reader
    let ep = read_endpoint(&EndpointRequest {
        text: "-5/4".into(),
        numbers: None,
        language: None,
    });
    assert!(ep.ok);
    assert_eq!(ep.exact.as_deref(), Some("-5/4"));
    assert!((ep.value.unwrap() - (-1.25)).abs() < 1e-12);
}

#[test]
fn f1_integer_response_and_f3_linear_equation_identity_context() {
    // F1: explicit response.kind = "integer" enforces integer form; omitted response keeps numeric equivalence.
    let int_req = json!({"answer": "2", "show_as": "integer", "response": {"kind": "integer"}});
    assert_eq!(grade_simple(int_req.clone(), "2").as_deref(), Some("right"));
    for bad_form in ["14/7", r"\frac{14}{7}", "2.0", "200%", "2 0/7", "1 7/7"] {
        assert_eq!(grade_simple(int_req.clone(), bad_form).as_deref(), Some("integer"), "{bad_form}");
    }
    assert_eq!(grade_simple(int_req, "3").as_deref(), Some("notYet"));
    assert_eq!(grade_simple(json!({"answer": "2", "show_as": "integer"}), "14/7").as_deref(), Some("right"));
    assert_eq!(grade_simple(json!({"answer": "2", "show_as": "integer"}), "2.0").as_deref(), Some("right"));

    // F3: linear equation identity & contradiction accept bilingual prompt options.
    let id_prob = json!({
        "answer": "(-∞, ∞)",
        "show_as": "math",
        "math": {"operation": "isolate", "statement": "2(x+1)=2x+2"}
    });
    let id_deriv = json!({
        "ok": true,
        "derivation": {"variable": "x", "input": ["2(x+1)", "=", "2x+2"], "outcome": "all", "steps": [{"after": ["2", "=", "2"]}]}
    });
    for ok_ans in [
        "infinitely many", "infinitely many solutions", "infinite solutions",
        "infinitas", "infinitas soluciones", "todo número real", "todo numero real",
        "todos los números reales", "todos los numeros reales", "all real numbers", "every real number", "(-∞, ∞)",
    ] {
        assert_eq!(grade(id_prob.clone(), ok_ans, json!({"result": id_deriv})).as_deref(), Some("right"), "identity: {ok_ans}");
    }
    // Missing or unrelated evidence cannot make a count into a solution set.
    assert_eq!(grade_simple(id_prob.clone(), "infinitas").as_deref(), Some("notYet"));
    let mut stale = id_prob.clone();
    stale["math"]["statement"] = json!("x=3");
    assert_eq!(grade(stale, "infinitas", json!({"result": id_deriv})).as_deref(), Some("notYet"));
    for bad_ans in ["no solution", "ninguna", "x = 0", "x = x", "∅"] {
        assert_eq!(grade(id_prob.clone(), bad_ans, json!({"result": id_deriv})).as_deref(), Some("notYet"), "identity bad: {bad_ans}");
    }

    let empty_prob = json!({
        "answer": "∅",
        "show_as": "math",
        "math": {"operation": "isolate", "statement": "2(x+1)=2x+3"}
    });
    let empty_deriv = json!({
        "ok": true,
        "derivation": {"variable": "x", "input": ["2(x+1)", "=", "2x+3"], "outcome": "empty", "steps": [{"after": ["2", "=", "3"]}]}
    });
    for ok_ans in ["no solution", "no solutions", "none", "sin solución", "sin solucion", "ninguna", "ninguna solución", "ninguna solucion", "∅", "{}"] {
        assert_eq!(grade(empty_prob.clone(), ok_ans, json!({"result": empty_deriv})).as_deref(), Some("right"), "empty: {ok_ans}");
    }
    for bad_ans in ["infinitely many", "infinitas", "all real numbers"] {
        assert_eq!(grade(empty_prob.clone(), bad_ans, json!({"result": empty_deriv})).as_deref(), Some("notYet"), "empty bad: {bad_ans}");
    }

    // Negative controls: non-linear / general interval / inequality contexts MUST NOT equate infinite sets with all reals.
    let quad_all = json!({"answer": "all real numbers", "show_as": "math"});
    let quad_res = json!({"ok": true, "worked": {"kind": "region", "value": {"letter": "x", "pieces": [{"low": null, "high": null, "low_in": false, "high_in": false}]}}});
    assert_eq!(grade(quad_all.clone(), "all real numbers", json!({"result": quad_res})).as_deref(), Some("right"));
    assert_eq!(grade(quad_all.clone(), "todos los números reales", json!({"result": quad_res})).as_deref(), Some("right"));
    assert_eq!(grade(quad_all.clone(), "infinitely many", json!({"result": quad_res})).as_deref(), Some("notYet"));
    assert_eq!(grade(quad_all, "infinitas", json!({"result": quad_res})).as_deref(), Some("notYet"));

    let gen_interval = json!({"answer": "(-∞, ∞)", "show_as": "math"});
    assert_eq!(grade(gen_interval.clone(), "infinitely many", json!({"result": {"ok": true}})).as_deref(), Some("notYet"));
    assert_eq!(grade(gen_interval, "infinitas", json!({"result": {"ok": true}})).as_deref(), Some("notYet"));

    let lin_ineq_all = json!({"answer": "(-∞, ∞)", "show_as": "math", "math": {"operation": "isolate", "statement": "2x+1<2x+3"}});
    let lin_ineq_deriv = json!({"ok": true, "derivation": {"variable": "x", "input": ["2x+1", "<", "2x+3"], "outcome": "all", "steps": [{"after": ["1", "<", "3"]}]}});
    assert_eq!(grade(lin_ineq_all.clone(), "infinitely many", json!({"result": lin_ineq_deriv})).as_deref(), Some("notYet"));
    assert_eq!(grade(lin_ineq_all, "infinitas", json!({"result": lin_ineq_deriv})).as_deref(), Some("notYet"));

    let lin_ray = json!({"answer": "x > 3", "show_as": "math", "math": {"operation": "isolate", "statement": "x > 3"}});
    assert_eq!(grade(lin_ray, "infinitely many", json!({"result": {"ok": true}})).as_deref(), Some("notYet"));
}

#[test]
fn power_roots_accept_matching_variable_notation_and_preserve_exactness() {
    let opts = |var: &str| json!({"result": {"ok": true, "derivation": {"variable": var}}});
    let root_problem = |statement: &str, answer: &str| json!({
        "answer": answer,
        "show_as": "math",
        "response": {"kind": "set"},
        "math": {"operation": "power_roots", "statement": statement}
    });
    let square = root_problem("x^2=225", "-15, 15");
    for ok in [
        "-15, 15", "15, -15", "±15", "x = ±15", "x = -15, 15",
        "x = -15, x = 15", "x = 15 or x = -15", "x = 15 and x = -15",
        "x = 15 o x = -15", "x = 15 y x = -15", "{x = -15, x = 15}",
    ] {
        assert_eq!(grade(square.clone(), ok, opts("x")).as_deref(), Some("right"), "square accepts {ok}");
    }
    for bad in [
        "15", "-15", "x = 15", "x = 15, 15", "x = 15, x = 15",
        "x = 15 or or x = -15", "x = 15 or", "or x = 15, -15",
        "x = ±15, x = 15", "y = ±15", "x = 15, y = -15", "X = ±15", "x = ±14",
    ] {
        assert_eq!(grade(square.clone(), bad, opts("x")).as_deref(), Some("notYet"), "square rejects {bad}");
    }
    let cube = root_problem("t^3=-125", "-5");
    for ok in ["-5", "t = -5", "t=-5", "-5 = t"] {
        assert_eq!(grade(cube.clone(), ok, opts("t")).as_deref(), Some("right"), "cube accepts {ok}");
    }
    for bad in ["5", "t = 5", "t = -5, -5", "x = -5", "±5"] {
        assert_eq!(grade(cube.clone(), bad, opts("t")).as_deref(), Some("notYet"), "cube rejects {bad}");
    }
    let zero = root_problem("z^2=0", "0");
    for ok in ["0", "z = 0", "z=0"] {
        assert_eq!(grade(zero.clone(), ok, opts("z")).as_deref(), Some("right"), "zero accepts {ok}");
    }
    for bad in ["0, 0", "z = 0, 0", "z = ±0", "x = 0"] {
        assert_eq!(grade(zero.clone(), bad, opts("z")).as_deref(), Some("notYet"), "zero rejects {bad}");
    }
    let radical = root_problem("12=y^2", "-2√3, 2√3");
    for ok in [
        "-2√3, 2√3", "±2√3", "y = ±2√3", "y = -2√3, 2√3",
        "y = -2√3 or y = 2√3", r"y = ±\sqrt{12}", "-√12, √12",
    ] {
        assert_eq!(grade(radical.clone(), ok, opts("y")).as_deref(), Some("right"), "root accepts {ok}");
    }
    for bad in [
        "2√3", "y = 2√3", "y = 2√3, y = 2√3", "y = ±2√3, y = ±2√3",
        "x = ±2√3", "-3.46, 3.46", "y = ±3.46",
    ] {
        assert_eq!(grade(radical.clone(), bad, opts("y")).as_deref(), Some("notYet"), "root rejects {bad}");
    }
    let empty = json!({
        "answer": "∅",
        "show_as": "math",
        "math": {"operation": "isolate", "statement": "2(x+1)=2x+3"}
    });
    let empty_deriv = json!({
        "ok": true,
        "derivation": {"variable": "x", "input": ["2(x+1)", "=", "2x+3"], "outcome": "empty", "steps": [{"after": ["2", "=", "3"]}]}
    });
    for ok in ["no real solution", "no real solutions", "sin solución real", "sin solucion real", "ninguna solución real"] {
        assert_eq!(grade(empty.clone(), ok, json!({"result": empty_deriv})).as_deref(), Some("right"), "empty accepts {ok}");
    }
}

#[test]
fn a_hyphen_that_is_only_spelling_may_be_left_out_and_one_that_carries_the_value_may_not() {
    let said = |answer: &str, typed: &str| grade_simple(json!({"answer": answer, "show_as": "text"}), typed);
    for (answer, typed) in [
        ("nine-eighths", "nine-eighths"),
        ("nine-eighths", "nine eighths"),
        ("nine-eighths", "Nine  Eighths"),
        ("one-half", "one half"),
        ("seventy-five", "seventy five"),
        ("ninety-eight, ninety-nine, one hundred", "ninety eight, ninety-nine, one hundred"),
        ("two hundred seventy-five thousand eight hundred two", "two hundred seventy five thousand eight hundred two"),
        ("twenty-one fifths", "twenty one fifths"),
        ("forty-five hundredths", "forty five hundredths"),
        ("x-axis", "x axis"),
    ] {
        assert_eq!(said(answer, typed).as_deref(), Some("right"), "{answer}: refused {typed}");
    }
    for (answer, typed) in [
        // Another number, another form or another spelling.
        ("nine-eighths", "eight ninths"),
        ("nine-eighths", "nine ninths"),
        ("nine-eighths", "nine eighth"),
        ("nine-eighths", "nineeighths"),
        ("nine-eighths", "9 eighths"),
        ("nine-eighths", "9/8"),
        ("seventy-five", "seventy"),
        ("seventy-five", "fifty seven"),
        ("ninety-eight, ninety-nine, one hundred", "ninety eight, ninety seven, one hundred"),
        ("x-axis", "y axis"),
        // Here the hyphen says which number it is.
        ("three hundred-thousandths", "three hundred thousandths"),
        ("three hundred thousandths", "three hundred-thousandths"),
        ("thirty two-hundredths", "thirty-two hundredths"),
        ("twenty-one fifths", "twenty one-fifths"),
        ("twenty one-fifths", "twenty one fifths"),
        // A minus is no hyphen.
        ("x-y", "x y"),
        ("5-3", "5 3"),
    ] {
        assert_eq!(said(answer, typed).as_deref(), Some("notYet"), "{answer}: took {typed}");
    }
}

#[test]
fn a_letter_may_name_the_answer_where_it_solves_the_prompt_or_is_what_the_prompt_asks_for() {
    let said = |answer: &str, text: &str, given: Value, typed: &str| {
        grade_simple(json!({"answer": answer, "text": {"en": text}, "given": given}), typed)
    };
    let none = || json!({});
    let sum = r"Solve \({given.a} + x = {given.b}\).";
    let slip = r"Ana solves \({given.p} - x = {given.q}\) and gets \(x = -52\). Find the correct solution.";
    for (answer, text, given, typed) in [
        ("-9", sum, json!({"a": "12", "b": "3"}), "x = -9"),
        ("-9", sum, json!({"a": "12", "b": "3"}), "-9 = x"),
        ("52", slip, json!({"p": "17", "q": "-35"}), "x = 52"),
        ("8", r"What whole number makes \(n \times 7 = 56\) true?", none(), "n = 8"),
        ("42", r"Find the number: \(t \div 6 = 7\).", none(), "t = 42"),
        ("-80", r"Solve \({given.a} = \frac{n}{{given.b}}\).", json!({"a": "20", "b": "-4"}), "n = -80"),
        ("1 1/2", r"Ana said \(d = 27/32\) in \({given.a} = {given.b} \div d\). Find the positive number \(d\).",
            json!({"a": "3/4", "b": "9/8"}), "d = 1 1/2"),
        ("2/5", "What is the constant of proportionality, y divided by x?", none(), "k = 2/5"),
        ("9/5", "The change is steady. What is its slope?", none(), "m = 9/5"),
        ("9", r"Find the true \(y\)-intercept of the line.", none(), "b = 9"),
        ("-3", "The fourth corner is D. What is the x-coordinate of D?", none(), "x = -3"),
    ] {
        assert_eq!(said(answer, text, given.clone(), typed).as_deref(), Some("right"), "refused {typed}: {text}");
    }
    let boxes = r"Each box costs x dollars, so \(6x = 54\). How much do 2 boxes cost?";
    for (answer, text, given, typed) in [
        ("-9", sum, json!({"a": "12", "b": "3"}), "x = 9"),
        ("-9", sum, json!({"a": "12", "b": "3"}), "y = -9"),
        ("-9", sum, json!({"a": "12", "b": "3"}), "a = -9"),
        ("52", slip, json!({"p": "17", "q": "-35"}), "x = -52"),
        // The number asked for is not what the letter stands for.
        ("18", boxes, none(), "x = 18"),
        ("4", r"Sam evaluates \(x^2 + 3x\) when \(x = -4\). Find the correct value.", none(), "x = 4"),
        ("44", r"Let \(x\) be the number sold. Find the profit when \(x = 15\).", none(), "x = 44"),
        ("7", r"The line is \(y = 2x + b\). What is the total?", none(), "b = 7"),
        // A slope named, but not asked for, and a letter already in use.
        ("12", "The slope is 3. How far is it after 4 hours?", none(), "m = 12"),
        ("0.21", r"Find the slope of the line that relates height \(h\) to months \(m\).", none(), "m = 0.21"),
    ] {
        assert_eq!(said(answer, text, given.clone(), typed).as_deref(), Some("notYet"), "took {typed}: {text}");
    }
    assert_eq!(said("18", boxes, none(), "18").as_deref(), Some("right"));

    let form = |typed: &str| {
        grade_simple(
            json!({"answer": "2.15", "response": {"kind": "decimal"}, "given": {"a": "1.25", "c": "3.4"},
                   "text": {"en": r"Find the missing number \(n\) in \({given.a} + n = {given.c}\). Give a decimal."}}),
            typed,
        )
    };
    assert_eq!(form("n = 2.15").as_deref(), Some("right"));
    assert_eq!(form("n = 43/20").as_deref(), Some("decimal"));
    assert_eq!(form("n = 2.51").as_deref(), Some("notYet"));
}

#[test]
fn an_ordered_list_may_be_typed_as_a_point() {
    let asks = r"Write the solution as \(x\), then \(y\), with a comma between.";
    let said = |answer: &str, text: &str, typed: &str| {
        grade_simple(json!({"answer": answer, "show_as": "text", "text": {"en": text}}), typed)
    };
    for (answer, typed) in [
        ("2, 5", "2, 5"),
        ("2, 5", "(2, 5)"),
        ("2, 5", "(2,5)"),
        ("-1, 2", "( -1, 2 )"),
        ("2, 5", "x = 2, y = 5"),
        ("2, 5", "y = 5, x = 2"),
        ("-1, 2, -4, 2", "(-1, 2, -4, 2)"),
    ] {
        assert_eq!(said(answer, asks, typed).as_deref(), Some("right"), "{answer}: refused {typed}");
    }
    for typed in ["(5, 2)", "(2, 5", "2, 5)", "((2, 5))", "(2), (5)", "x = 5, y = 2", "x = 2, x = 5", "a = 2, b = 5", "(2, 5, 5)", "[2, 5]"] {
        assert_eq!(said("2, 5", asks, typed).as_deref(), Some("notYet"), "took {typed}");
    }
    // Letters only where the prompt says which number is which.
    assert_eq!(said("38, 2", "By how much does the range, then the median, increase?", "x = 38, y = 2").as_deref(), Some("notYet"));
}

#[test]
fn a_full_stop_after_an_answer_and_an_equals_sign_before_it_are_not_part_of_it() {
    let int = json!({"answer": "17"});
    let word = json!({"answer": "true", "show_as": "text"});
    let list = json!({"answer": "2, 5", "show_as": "text"});
    let expr = json!({"answer": "3x - 2", "show_as": "math"});
    let line = json!({"answer": "y = 3x - 2", "show_as": "math", "response": {"kind": "equation", "form": "slope_intercept", "variable": "y"}});
    let part = json!({"answer": "0.5", "response": {"kind": "decimal"}});
    let clock = json!({"answer": "3:35 p.m.", "show_as": "text"});
    let sign = json!({"answer": "=", "show_as": "text"});
    let less = json!({"answer": "<", "show_as": "text"});
    for (problem, typed, want) in [
        (&int, "17.", "right"),
        (&int, "= 17", "right"),
        (&int, "=17.", "right"),
        (&int, "17 .", "right"),
        (&json!({"answer": "-3"}), "= -3", "right"),
        (&json!({"answer": "-3"}), "−3.", "right"),
        (&json!({"answer": "$4.50"}), "= $4.50.", "right"),
        (&json!({"answer": "€230"}), "= €230", "right"),
        (&word, "True.", "right"),
        (&list, "2, 5.", "right"),
        (&expr, "= 3x - 2", "right"),
        (&line, "y = 3x - 2.", "right"),
        (&clock, "3:35 p.m.", "right"),
        (&sign, "=", "right"),
        // Still wrong, or still in the wrong form.
        (&int, "18.", "notYet"),
        (&int, "= 18", "notYet"),
        (&int, "= -17", "notYet"),
        (&int, "1.7.", "notYet"),
        (&int, "17..", "notYet"),
        (&int, "17...", "notYet"),
        (&int, "== 17", "notYet"),
        (&int, "17 =", "notYet"),
        (&int, ".", "notYet"),
        (&int, "=", "notYet"),
        (&word, "false.", "notYet"),
        (&line, "= 3x - 2", "notYet"),
        (&part, "= 1/2", "decimal"),
        (&part, "1/2.", "decimal"),
        (&clock, "3:35 a.m.", "notYet"),
        (&sign, "= =", "notYet"),
        (&less, "= <", "notYet"),
        (&json!({"answer": "1/3"}), "0.33...", "notYet"),
    ] {
        assert_eq!(grade_simple(problem.clone(), typed).as_deref(), Some(want), "{problem}: {typed}");
    }
}

#[test]
fn within_accepts_a_decimal_approximation_of_an_exact_irrational_key() {
    let problem = json!({"answer": "2\\sqrt{3}", "show_as": "math", "within": "0.01"});
    assert_eq!(grade(problem.clone(), "3.464", json!({"result": {"ok": true}})).as_deref(), Some("right"));
    assert_eq!(grade(problem.clone(), "3.464101615", json!({"result": {"ok": true}})).as_deref(), Some("right"));
    assert_eq!(grade(problem, "3.48", json!({"result": {"ok": true}})).as_deref(), Some("notYet"));
    let pi = json!({"answer": "\\pi", "show_as": "math", "within": "0.001"});
    assert_eq!(grade(pi.clone(), "3.1416", json!({"result": {"ok": true}})).as_deref(), Some("right"));
    assert_eq!(grade(pi, "3.2", json!({"result": {"ok": true}})).as_deref(), Some("notYet"));
}
