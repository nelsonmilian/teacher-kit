//! Independently derived per-family mathematical correctness table for `math-engine-grader`.
//!
//! Every case states its family, problem contract, student response, options, and exact expected
//! grade (`Some("right")`, `Some("notYet")`, a requested-form code, or `None` for non-gradable).
//! This table also serves as the kill-target suite for targeted grader mutation controls.
use math_engine_grader::{grade_typed, GradeRequest};
use serde_json::{json, Value};

struct Case {
    family: &'static str,
    label: &'static str,
    problem: Value,
    typed: &'static str,
    options: Value,
    expected: Option<&'static str>,
}

fn eval_case(c: &Case) -> Option<String> {
    let req: GradeRequest = serde_json::from_value(json!({
        "problem": c.problem,
        "typed": c.typed,
        "options": c.options,
    }))
    .unwrap_or_else(|e| panic!("[{}:{}] invalid request: {e}", c.family, c.label));
    grade_typed(&req).grade
}

fn check_cases(cases: &[Case]) {
    for c in cases {
        let got = eval_case(c);
        assert_eq!(
            got.as_deref(),
            c.expected,
            "family={} case={}: typed={:?} expected={:?} got={:?}",
            c.family,
            c.label,
            c.typed,
            c.expected,
            got
        );
    }
}

#[test]
fn per_family_independent_mathematical_correctness_table() {
    let ok = json!({"result": {"ok": true}});
    let es_ar_nums = json!({
        "es": {"decimal": ",", "thousands": "."},
        "ar": {"decimal": "٫", "thousands": "٬", "digits": "٠١٢٣٤٥٦٧٨٩"}
    });
    let lin_deriv = json!({
        "ok": true,
        "derivation": {
            "variable": "x",
            "input": ["3x + 5", "≥", "17"],
            "steps": [{"after": ["x", "≥", "4"]}],
            "shade": ["4", "right", "closed"]
        }
    });
    let lin_problem = json!({
        "answer": "x ≥ 4",
        "show_as": "math",
        "response": {"kind": "isolated", "variable": "x"},
        "math": {"operation": "isolate", "statement": "3x + 5 ≥ 17", "prompt": "tickets", "graph": true}
    });
    let cases = vec![
        // 1. Fractions & requested fraction forms
        Case { family: "fractions", label: "reduced eq unreduced", problem: json!({"answer": "3/4"}), typed: "6/8", options: ok.clone(), expected: Some("right") },
        Case { family: "fractions", label: "latex frac", problem: json!({"answer": "3/4"}), typed: r"\frac{9}{12}", options: ok.clone(), expected: Some("right") },
        Case { family: "fractions", label: "neg sign placement", problem: json!({"answer": "-3/4"}), typed: "3/-4", options: ok.clone(), expected: Some("right") },
        Case { family: "fractions", label: "latex neg numerator fraction form", problem: json!({"answer": "-3/4", "response": {"kind": "fraction", "simplified": true}}), typed: r"\frac{-3}{4}", options: ok.clone(), expected: Some("right") },
        Case { family: "fractions", label: "neg denominator fails simplified form", problem: json!({"answer": "-3/4", "response": {"kind": "fraction", "simplified": true}}), typed: "3/-4", options: ok.clone(), expected: Some("fraction") },
        Case { family: "fractions", label: "wrong sign", problem: json!({"answer": "-3/4"}), typed: "3/4", options: ok.clone(), expected: Some("notYet") },
        Case { family: "fractions", label: "zero denominator rejected", problem: json!({"answer": "0"}), typed: "0/0", options: ok.clone(), expected: Some("notYet") },
        Case { family: "fractions", label: "nonzero over zero rejected", problem: json!({"answer": "3"}), typed: "3/0", options: ok.clone(), expected: Some("notYet") },
        Case { family: "fractions", label: "requested denominator ok", problem: json!({"answer": "9/12", "response": {"kind": "fraction", "denominator": 12}}), typed: "9/12", options: ok.clone(), expected: Some("right") },
        Case { family: "fractions", label: "requested denominator reduced form", problem: json!({"answer": "9/12", "response": {"kind": "fraction", "denominator": 12}}), typed: "3/4", options: ok.clone(), expected: Some("denominator") },
        Case { family: "fractions", label: "requested denominator decimal", problem: json!({"answer": "9/12", "response": {"kind": "fraction", "denominator": 12}}), typed: "0.75", options: ok.clone(), expected: Some("fraction") },
        Case { family: "fractions", label: "requested simplified ok", problem: json!({"answer": "3/4", "response": {"kind": "fraction", "simplified": true}}), typed: "3/4", options: ok.clone(), expected: Some("right") },
        Case { family: "fractions", label: "requested simplified unreduced", problem: json!({"answer": "3/4", "response": {"kind": "fraction", "simplified": true}}), typed: "6/8", options: ok.clone(), expected: Some("simplify") },
        Case { family: "fractions", label: "requested mixed ok", problem: json!({"answer": "2 1/3", "response": {"kind": "mixed"}}), typed: "2 1/3", options: ok.clone(), expected: Some("right") },
        Case { family: "fractions", label: "requested mixed improper", problem: json!({"answer": "2 1/3", "response": {"kind": "mixed"}}), typed: "7/3", options: ok.clone(), expected: Some("mixed") },
        Case { family: "fractions", label: "vulgar fraction", problem: json!({"answer": "1 1/2"}), typed: "1½", options: ok.clone(), expected: Some("right") },

        // 2. Signs & arithmetic
        Case { family: "signs", label: "unicode minus", problem: json!({"answer": "-12"}), typed: "−12", options: ok.clone(), expected: Some("right") },
        Case { family: "signs", label: "opposite sign rejected", problem: json!({"answer": "-12"}), typed: "12", options: ok.clone(), expected: Some("notYet") },
        Case { family: "signs", label: "zero negative zero", problem: json!({"answer": "0"}), typed: "-0", options: ok.clone(), expected: Some("right") },
        Case { family: "signs", label: "div fraction precedence", problem: json!({"answer": "3x/2", "show_as": "math"}), typed: r"x \div 2/3", options: ok.clone(), expected: Some("right") },
        Case { family: "signs", label: "div fraction wrong", problem: json!({"answer": "3x/2", "show_as": "math"}), typed: "x/2/3", options: ok.clone(), expected: Some("notYet") },

        // 3. Radicals & positive-variable domain restrictions
        Case { family: "radicals", label: "strict simplified radical ok", problem: json!({"answer": "3√2", "show_as": "math"}), typed: r"3\sqrt{2}", options: ok.clone(), expected: Some("right") },
        Case { family: "radicals", label: "strict unsimplified radical rejected", problem: json!({"answer": "3√2", "show_as": "math"}), typed: "√18", options: ok.clone(), expected: Some("notYet") },
        Case { family: "radicals", label: "anyForm unsimplified radical accepted", problem: json!({"answer": "3√2", "show_as": "math"}), typed: "√18", options: json!({"result": {"ok": true, "anyForm": true}}), expected: Some("right") },
        Case { family: "radicals", label: "anyForm decimal approx rejected", problem: json!({"answer": "3√2", "show_as": "math"}), typed: "4.242640687", options: json!({"result": {"ok": true, "anyForm": true}}), expected: Some("notYet") },
        Case { family: "radicals", label: "sqrt(x^2) equals |x| unrestricted", problem: json!({"answer": "|x|", "show_as": "math"}), typed: "sqrt(x^2)", options: ok.clone(), expected: Some("right") },
        Case { family: "radicals", label: "sqrt(x^2) NOT x at negative x", problem: json!({"answer": "x", "show_as": "math"}), typed: "sqrt(x^2)", options: ok.clone(), expected: Some("notYet") },
        Case { family: "radicals", label: "sqrt(x^2) equals x when x positive", problem: json!({"answer": "x", "show_as": "math", "letters": {"x": "positive"}}), typed: "sqrt(x^2)", options: ok.clone(), expected: Some("right") },
        Case { family: "radicals", label: "cube root of negative exact anyForm", problem: json!({"answer": "-2", "show_as": "math"}), typed: "∛(-8)", options: json!({"result": {"ok": true, "anyForm": true}}), expected: Some("right") },
        Case { family: "radicals", label: "cube root of negative strict rejected", problem: json!({"answer": "-2", "show_as": "math"}), typed: "∛(-8)", options: ok.clone(), expected: Some("notYet") },
        Case { family: "radicals", label: "odd root abs equivalence", problem: json!({"answer": r"|\sqrt[3]{x}|", "show_as": "math"}), typed: r"\sqrt[6]{x^2}", options: ok.clone(), expected: Some("right") },
        Case { family: "radicals", label: "sqrt quotient split", problem: json!({"answer": r"\sqrt{5}/\sqrt{x}", "show_as": "math", "letters": {"x": "positive"}}), typed: r"\sqrt{5/x}", options: ok.clone(), expected: Some("right") },

        // 4. Units, currency, degree, percent
        Case { family: "units", label: "en abbreviation and word", problem: json!({"answer": "18", "unit": {"en": "cm", "es": "cm"}}), typed: "18 centimeters", options: json!({"language": "en", "result": {"ok": true}}), expected: Some("right") },
        Case { family: "units", label: "es plural word", problem: json!({"answer": "18", "unit": {"en": "cm", "es": "cm"}}), typed: "18 centímetros", options: json!({"language": "es", "result": {"ok": true}}), expected: Some("right") },
        Case { family: "units", label: "wrong dimension sq cm rejected", problem: json!({"answer": "18", "unit": {"en": "cm", "es": "cm"}}), typed: "18 sq cm", options: json!({"language": "en", "result": {"ok": true}}), expected: Some("notYet") },
        Case { family: "units", label: "wrong scale m rejected", problem: json!({"answer": "18", "unit": {"en": "cm", "es": "cm"}}), typed: "0.18 m", options: json!({"language": "en", "result": {"ok": true}}), expected: Some("notYet") },
        Case { family: "units", label: "currency bare fails money rule", problem: json!({"answer": "$12.50", "response": {"kind": "money"}}), typed: "12.50", options: ok.clone(), expected: Some("money") },
        Case { family: "units", label: "currency wrong sign rejected", problem: json!({"answer": "$12.50", "response": {"kind": "money"}}), typed: "€12.50", options: ok.clone(), expected: Some("notYet") },
        Case { family: "units", label: "degree required sign", problem: json!({"answer": "45°"}), typed: "45°", options: ok.clone(), expected: Some("right") },
        Case { family: "units", label: "degree rejects percent", problem: json!({"answer": "45°"}), typed: "45%", options: ok.clone(), expected: Some("notYet") },
        Case { family: "units", label: "percent matches decimal when open", problem: json!({"answer": "75%"}), typed: "0.75", options: ok.clone(), expected: Some("right") },

        // 5. Exact decimals & rounding boundaries (within)
        Case { family: "decimals", label: "exact decimal form ok", problem: json!({"answer": "0.125", "response": {"kind": "decimal"}}), typed: ".125", options: ok.clone(), expected: Some("right") },
        Case { family: "decimals", label: "exact decimal rejects fraction", problem: json!({"answer": "0.125", "response": {"kind": "decimal"}}), typed: "1/8", options: ok.clone(), expected: Some("decimal") },
        Case { family: "decimals", label: "within exact lower bound", problem: json!({"answer": "3.14", "within": "0.01"}), typed: "3.13", options: ok.clone(), expected: Some("right") },
        Case { family: "decimals", label: "within exact upper bound", problem: json!({"answer": "3.14", "within": "0.01"}), typed: "3.15", options: ok.clone(), expected: Some("right") },
        Case { family: "decimals", label: "within strictly below lower bound", problem: json!({"answer": "3.14", "within": "0.01"}), typed: "3.129999", options: ok.clone(), expected: Some("notYet") },
        Case { family: "decimals", label: "within strictly above upper bound", problem: json!({"answer": "3.14", "within": "0.01"}), typed: "3.150001", options: ok.clone(), expected: Some("notYet") },
        Case { family: "decimals", label: "scientific notation ok", problem: json!({"answer": "4.5 × 10^-3", "show_as": "math", "response": {"kind": "scientific", "figures": 2}}), typed: "4.5e-3", options: ok.clone(), expected: Some("right") },
        Case { family: "decimals", label: "scientific notation wrong form", problem: json!({"answer": "4.5 × 10^-3", "show_as": "math", "response": {"kind": "scientific", "figures": 2}}), typed: "0.0045", options: ok.clone(), expected: Some("scientific") },
        Case { family: "decimals", label: "scientific notation wrong figures", problem: json!({"answer": "4.5 × 10^-3", "show_as": "math", "response": {"kind": "scientific", "figures": 2}}), typed: "4.50e-3", options: ok.clone(), expected: Some("scientific") },

        // 6. Inequalities (direction, excluded holes, no clearing variable denominator)
        Case { family: "inequalities", label: "reversed equivalent", problem: json!({"answer": "1/x > 2", "show_as": "math"}), typed: "2 < 1/x", options: ok.clone(), expected: Some("right") },
        Case { family: "inequalities", label: "negated flips sign", problem: json!({"answer": "1/x > 2", "show_as": "math"}), typed: "-1/x < -2", options: ok.clone(), expected: Some("right") },
        Case { family: "inequalities", label: "wrong direction rejected", problem: json!({"answer": "1/x > 2", "show_as": "math"}), typed: "1/x < 2", options: ok.clone(), expected: Some("notYet") },
        Case { family: "inequalities", label: "strict vs nonstrict rejected", problem: json!({"answer": "x > 4", "show_as": "math"}), typed: "x >= 4", options: ok.clone(), expected: Some("notYet") },
        Case { family: "inequalities", label: "clearing variable denom rejected", problem: json!({"answer": "1/x > 2", "show_as": "math"}), typed: "1 > 2x", options: ok.clone(), expected: Some("notYet") },
        Case { family: "inequalities", label: "extra hole rejected", problem: json!({"answer": "1/x > 2", "show_as": "math"}), typed: "1/x > 2 + 0/(x - 1)", options: ok.clone(), expected: Some("notYet") },
        Case { family: "inequalities", label: "wrong variable rejected", problem: json!({"answer": "x > 4", "show_as": "math"}), typed: "y > 4", options: ok.clone(), expected: Some("notYet") },

        // 7. Sets
        Case { family: "sets", label: "plus-minus shorthand", problem: json!({"answer": "-5, 5", "response": {"kind": "set"}}), typed: "±5", options: ok.clone(), expected: Some("right") },
        Case { family: "sets", label: "braced reordered", problem: json!({"answer": "-5, 5", "response": {"kind": "set"}}), typed: "{5, -5}", options: ok.clone(), expected: Some("right") },
        Case { family: "sets", label: "duplicate element rejected", problem: json!({"answer": "-5, 5", "response": {"kind": "set"}}), typed: "5, 5", options: ok.clone(), expected: Some("notYet") },
        Case { family: "sets", label: "missing element rejected", problem: json!({"answer": "-5, 5", "response": {"kind": "set"}}), typed: "5", options: ok.clone(), expected: Some("notYet") },

        // 8. Intervals & regions
        Case { family: "intervals", label: "interval matches compound ineq", problem: json!({"answer": "x < -2 or x ≥ 3", "show_as": "math"}), typed: "(-∞, -2) ∪ [3, ∞)", options: ok.clone(), expected: Some("right") },
        Case { family: "intervals", label: "closed vs open endpoint rejected", problem: json!({"answer": "x < -2 or x ≥ 3", "show_as": "math"}), typed: "(-∞, -2] ∪ [3, ∞)", options: ok.clone(), expected: Some("notYet") },
        Case { family: "intervals", label: "all reals via tautology", problem: json!({"answer": "(-∞, ∞)", "show_as": "math"}), typed: "x < 0 or x >= 0", options: json!({"result": {"ok": true, "region": true}}), expected: Some("right") },
        Case { family: "intervals", label: "empty via contradiction", problem: json!({"answer": "∅", "show_as": "math"}), typed: "x < 0 and x >= 0", options: json!({"result": {"ok": true, "region": true}}), expected: Some("right") },
        Case { family: "intervals", label: "region variable mismatch rejected", problem: json!({"answer": "x > 3", "show_as": "math"}), typed: "t > 3", options: json!({"result": {"ok": true, "region": true}}), expected: Some("notYet") },

        // 9. Algebra equivalence, cancellation holes, expanded vs factored, complex factors
        Case { family: "algebra", label: "x+x+2 equals 2x+2", problem: json!({"answer": "2x + 2", "show_as": "math"}), typed: "x + x + 2", options: ok.clone(), expected: Some("right") },
        Case { family: "algebra", label: "2(x+1) equals 2x+2", problem: json!({"answer": "2x + 2", "show_as": "math"}), typed: "2(x + 1)", options: ok.clone(), expected: Some("right") },
        Case { family: "algebra", label: "cancelled hole at x=0 rejected", problem: json!({"answer": "2x + 2", "show_as": "math"}), typed: "(2x^2 + 2x)/x", options: ok.clone(), expected: Some("notYet") },
        Case { family: "algebra", label: "cancelled hole at x=1 rejected", problem: json!({"answer": "x + 1", "show_as": "math"}), typed: "(x^2 - 1)/(x - 1)", options: ok.clone(), expected: Some("notYet") },
        Case { family: "algebra", label: "x^0 hole at x=0 rejected", problem: json!({"answer": "2x + 2", "show_as": "math"}), typed: "(2x + 2)*x^0", options: ok.clone(), expected: Some("notYet") },
        Case { family: "algebra", label: "extra variable y-y rejected", problem: json!({"answer": "2x + 2", "show_as": "math"}), typed: "2x + 2 + y - y", options: ok.clone(), expected: Some("notYet") },
        Case { family: "algebra", label: "expanded accepts reordered terms", problem: json!({"answer": "x^2 + 2x + 1", "show_as": "math", "response": {"kind": "expanded"}}), typed: "1 + x^2 + 2x", options: ok.clone(), expected: Some("right") },
        Case { family: "algebra", label: "expanded rejects factored form", problem: json!({"answer": "x^2 + 2x + 1", "show_as": "math", "response": {"kind": "expanded"}}), typed: "(x + 1)^2", options: ok.clone(), expected: Some("expanded") },
        Case { family: "algebra", label: "expanded rejects wrong value", problem: json!({"answer": "x^2 + 2x + 1", "show_as": "math", "response": {"kind": "expanded"}}), typed: "x^2 + 3x + 1", options: ok.clone(), expected: Some("notYet") },
        Case { family: "algebra", label: "factored accepts reordered", problem: json!({"answer": "(x + 1)(x - 3)", "show_as": "math", "response": {"kind": "factored"}}), typed: "(x - 3)(1 + x)", options: ok.clone(), expected: Some("right") },
        Case { family: "algebra", label: "factored rejects expanded form", problem: json!({"answer": "(x + 1)(x - 3)", "show_as": "math", "response": {"kind": "factored"}}), typed: "x^2 - 2x - 3", options: ok.clone(), expected: Some("factored") },
        Case { family: "algebra", label: "factored rejects wrong sign", problem: json!({"answer": "(x + 1)(x - 3)", "show_as": "math", "response": {"kind": "factored"}}), typed: "(x - 1)(x + 3)", options: ok.clone(), expected: Some("notYet") },
        Case { family: "algebra", label: "complex irrational factors ok", problem: json!({"answer": "(x+i√2)(x-i√2)", "show_as": "math", "response": {"kind": "factored"}}), typed: "(x-i√2)(x+i√2)", options: ok.clone(), expected: Some("right") },
        Case { family: "algebra", label: "complex irrational expanded form", problem: json!({"answer": "(x+i√2)(x-i√2)", "show_as": "math", "response": {"kind": "factored"}}), typed: "x^2+2", options: ok.clone(), expected: Some("factored") },
        Case { family: "algebra", label: "complex irrational wrong square", problem: json!({"answer": "(x+i√2)(x-i√2)", "show_as": "math", "response": {"kind": "factored"}}), typed: "(x+i√2)^2", options: ok.clone(), expected: Some("notYet") },

        // 10. Isolated linear feedback states (isolated, model, meaning, graph, right)
        Case { family: "isolated", label: "unisolated equation", problem: lin_problem.clone(), typed: "3x + 5 ≥ 17", options: json!({"result": lin_deriv}), expected: Some("isolated") },
        Case { family: "isolated", label: "wrong endpoint", problem: lin_problem.clone(), typed: "x ≥ 5", options: json!({"result": lin_deriv}), expected: Some("notYet") },
        Case { family: "isolated", label: "wrong direction", problem: lin_problem.clone(), typed: "x ≤ 4", options: json!({"result": lin_deriv}), expected: Some("notYet") },
        Case { family: "isolated", label: "wrong variable", problem: lin_problem.clone(), typed: "y ≥ 4", options: json!({"result": lin_deriv}), expected: Some("notYet") },
        Case { family: "isolated", label: "missing model check", problem: lin_problem.clone(), typed: "x ≥ 4", options: json!({"result": lin_deriv, "model": "x ≥ 4"}), expected: Some("model") },
        Case { family: "isolated", label: "wrong meaning", problem: lin_problem.clone(), typed: "x ≥ 4", options: json!({"result": lin_deriv, "model": "3x + 5 ≥ 17", "meaning": "wrong"}), expected: Some("meaning") },
        Case { family: "isolated", label: "wrong graph shade", problem: lin_problem.clone(), typed: "x ≥ 4", options: json!({"result": lin_deriv, "model": "3x + 5 ≥ 17", "meaning": "price", "shade": ["4", "right", "open"]}), expected: Some("graph") },
        Case { family: "isolated", label: "all linear subchecks right", problem: lin_problem, typed: "4 ≤ x", options: json!({"result": lin_deriv, "model": "17 ≤ 5 + 3x", "meaning": "price", "shade": ["4", "right", "closed"]}), expected: Some("right") },

        // 11. Localization (ES & AR)
        Case { family: "locale", label: "es decimal comma", problem: json!({"answer": "3.75"}), typed: "3,75", options: json!({"language": "es", "sourceLanguage": "en", "numbers": es_ar_nums, "result": {"ok": true}}), expected: Some("right") },
        Case { family: "locale", label: "es thousands and decimal", problem: json!({"answer": "1250.5"}), typed: "1.250,5", options: json!({"language": "es", "sourceLanguage": "en", "numbers": es_ar_nums, "result": {"ok": true}}), expected: Some("right") },
        Case { family: "locale", label: "ar eastern arabic digits", problem: json!({"answer": "1250.5"}), typed: "١٬٢٥٠٫٥", options: json!({"language": "ar", "sourceLanguage": "en", "numbers": es_ar_nums, "result": {"ok": true}}), expected: Some("right") },
        Case { family: "locale", label: "ar wrong digit rejected", problem: json!({"answer": "1250.5"}), typed: "١٬٢٥١٫٥", options: json!({"language": "ar", "sourceLanguage": "en", "numbers": es_ar_nums, "result": {"ok": true}}), expected: Some("notYet") },

        // 12. Structured responses (formula, vertex, standard, divided, exact_point)
        Case { family: "structured", label: "labeled inverse formula ok", problem: json!({"answer": "f^{-1}(x) = (x - 3)/2", "show_as": "math"}), typed: "f⁻¹(x) = x/2 - 3/2", options: ok.clone(), expected: Some("right") },
        Case { family: "structured", label: "labeled inverse wrong label", problem: json!({"answer": "f^{-1}(x) = (x - 3)/2", "show_as": "math"}), typed: "f(x) = (x - 3)/2", options: ok.clone(), expected: Some("notYet") },
        Case { family: "structured", label: "vertex form accepts shifted", problem: json!({"answer": "2(x - 3)^2 + 1", "show_as": "math"}), typed: "1 + 2(x - 3)^2", options: json!({"result": {"ok": true, "structure": "vertex"}}), expected: Some("right") },
        Case { family: "structured", label: "vertex form rejects expanded", problem: json!({"answer": "2(x - 3)^2 + 1", "show_as": "math"}), typed: "2x^2 - 12x + 19", options: json!({"result": {"ok": true, "structure": "vertex"}}), expected: Some("notYet") },
        Case { family: "structured", label: "standard form enforces degree order", problem: json!({"answer": "x^2 + 3x - 2", "show_as": "math"}), typed: "3x + x^2 - 2", options: json!({"result": {"ok": true, "structure": "standard"}}), expected: Some("notYet") },
        Case { family: "structured", label: "standard form ok", problem: json!({"answer": "x^2 + 3x - 2", "show_as": "math"}), typed: "x^2 + 3x - 2", options: json!({"result": {"ok": true, "structure": "standard"}}), expected: Some("right") },
        Case { family: "structured", label: "exact_point tuple ok", problem: json!({"answer": "(4, \\pi/6)", "show_as": "math"}), typed: "(4, pi/6)", options: json!({"result": {"ok": true, "structure": "exact_point"}}), expected: Some("right") },
        Case { family: "structured", label: "exact_point swapped rejected", problem: json!({"answer": "(4, \\pi/6)", "show_as": "math"}), typed: "(pi/6, 4)", options: json!({"result": {"ok": true, "structure": "exact_point"}}), expected: Some("notYet") },

        // 13. Non-gradable, malformed, and oversized inputs
        Case { family: "malformed", label: "open returns None", problem: json!({"answer": "4", "open": true}), typed: "4", options: ok.clone(), expected: None },
        Case { family: "malformed", label: "proof returns None", problem: json!({"answer": "4", "proof": "yes"}), typed: "4", options: ok.clone(), expected: None },
        Case { family: "malformed", label: "varies returns None", problem: json!({"answer": "4", "varies": true}), typed: "4", options: ok.clone(), expected: None },
        Case { family: "malformed", label: "empty input notYet", problem: json!({"answer": "4"}), typed: "   ", options: ok.clone(), expected: Some("notYet") },
        Case { family: "malformed", label: "unbalanced parens notYet", problem: json!({"answer": "2x + 2", "show_as": "math"}), typed: "2((x + 1)", options: ok.clone(), expected: Some("notYet") },
        Case { family: "malformed", label: "huge exponent notYet", problem: json!({"answer": "2x + 2", "show_as": "math"}), typed: "2x + 2 + (x+x)^99999999", options: ok.clone(), expected: Some("notYet") },
    ];
    check_cases(&cases);

    // Oversized string (> 4096 bytes) rejected safely
    let giant = "1".repeat(5000);
    let req: GradeRequest = serde_json::from_value(json!({
        "problem": {"answer": "1"},
        "typed": giant,
        "options": ok
    }))
    .unwrap();
    assert_eq!(grade_typed(&req).grade.as_deref(), Some("notYet"));
}
