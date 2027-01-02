//! Adversarial tests for Order-1 product-neutral linear step-chain certification,
//! task binding, step ID linkage, exact displayed operations/signs, domain assumptions,
//! requested forms, substitution checks, canonical rendering, and bounded decoding.
use std::collections::BTreeMap;

use math_engine_core::linear::Outcome;
use math_engine_core::{
    certify_linear_step_chain, verify_step_chain_for_task, FrozenTask, StepChainCertificate,
};

fn task(id: &str, statement: &str) -> FrozenTask {
    FrozenTask {
        task_id: id.into(),
        statement: statement.into(),
        givens: BTreeMap::new(),
        assumptions: vec!["x is a real number".into()],
        requested_form: Some("isolated".into()),
        require_substitution_check: false,
    }
}

fn neg_ineq_task() -> FrozenTask {
    FrozenTask {
        task_id: "u1-neg-ineq-1".into(),
        statement: "-2x + 6 <= {given.rhs}".into(),
        givens: BTreeMap::from([("rhs".into(), "10".into())]),
        assumptions: vec!["x is a real number".into()],
        requested_form: Some("isolated".into()),
        require_substitution_check: false,
    }
}

fn assert_rejected(val: serde_json::Value, marker: &str) {
    let err = serde_json::from_value::<StepChainCertificate>(val)
        .expect_err(&format!("expected rejection containing {marker:?}"));
    let msg = err.to_string();
    assert!(
        msg.contains(marker),
        "expected error containing {marker:?}, got: {msg}"
    );
}

#[test]
fn valid_step_chain_certificates_replay_across_frozen_five_and_regressions() {
    let frozen_five = [
        (
            FrozenTask {
                requested_form: Some("isolated_value".into()),
                require_substitution_check: true,
                ..task("shift-scale", "3x+2=5")
            },
            "x = 1",
            "1",
            Outcome::Isolated,
            0usize,
        ),
        (
            FrozenTask {
                requested_form: Some("isolated_inequality".into()),
                ..task("negative-scale", "5/6<=-2/3x")
            },
            "x ≤ -5/4",
            "x <= -5/4",
            Outcome::Isolated,
            2usize,
        ),
        (
            FrozenTask {
                requested_form: Some("isolated_value".into()),
                ..task("rational", "1/2x+3=2x-3/2")
            },
            "x = 3",
            "3",
            Outcome::Isolated,
            0usize,
        ),
        (
            FrozenTask {
                requested_form: Some("all_or_none".into()),
                ..task("every", "2(x+1)=2x+2")
            },
            "(-∞, ∞)",
            "all",
            Outcome::All,
            0usize,
        ),
        (
            FrozenTask {
                requested_form: Some("all_or_none".into()),
                ..task("none", "2(x+1)=2x+3")
            },
            "∅",
            "none",
            Outcome::Empty,
            0usize,
        ),
    ];

    for (t, expected_fmt, expected_box, expected_outcome, expected_reversals) in frozen_five {
        let cert = certify_linear_step_chain(t.clone())
            .unwrap_or_else(|e| panic!("{}: {e}", t.task_id));
        assert_eq!(cert.family(), "step_chains.linear.v1");
        assert_eq!(cert.version(), 1);
        assert_eq!(cert.checker(), "check_step_chain");
        assert_eq!(cert.value().formatted_answer(), expected_fmt, "{}", t.task_id);
        assert_eq!(cert.value().answer_box(), expected_box, "{}", t.task_id);
        assert_eq!(cert.value().outcome(), expected_outcome, "{}", t.task_id);
        assert_eq!(cert.value().sign_reversals(), expected_reversals, "{}", t.task_id);
        if t.require_substitution_check {
            assert!(cert.value().substitution_check().is_some(), "{}", t.task_id);
        }

        let json = serde_json::to_string(&cert).unwrap();
        let decoded: StepChainCertificate = serde_json::from_str(&json).unwrap();
        let replayed = verify_step_chain_for_task(decoded, &t).unwrap();
        assert_eq!(replayed.value(), cert.value());
    }

    // Regression layouts.
    let given_task = FrozenTask {
        task_id: "u1-two-step-givens".into(),
        statement: "{given.a}x + {given.b} = {given.c}".into(),
        givens: BTreeMap::from([
            ("a".into(), "3".into()),
            ("b".into(), "2".into()),
            ("c".into(), "5".into()),
        ]),
        assumptions: vec!["x is a real number".into()],
        requested_form: Some("isolated".into()),
        require_substitution_check: false,
    };
    let regressions = [
        (given_task, "x = 1", Outcome::Isolated),
        (neg_ineq_task(), "x ≥ -2", Outcome::Isolated),
        (task("u1-swap-ineq", "7 < 2x + 1"), "x > 3", Outcome::Isolated),
        (
            task("u1-fractions", "(1/2)x + 1/3 = 5/6"),
            "x = 1",
            Outcome::Isolated,
        ),
        (
            FrozenTask {
                assumptions: vec!["t is a real number".into()],
                ..task("u1-alt-var", "4t - 3 = 9")
            },
            "t = 3",
            Outcome::Isolated,
        ),
    ];
    for (t, expected_fmt, expected_outcome) in regressions {
        let cert = certify_linear_step_chain(t.clone())
            .unwrap_or_else(|e| panic!("{}: {e}", t.task_id));
        assert_eq!(cert.value().formatted_answer(), expected_fmt, "{}", t.task_id);
        assert_eq!(cert.value().outcome(), expected_outcome, "{}", t.task_id);
    }

    // Confirm negative scaling explicitly renders sign reversal.
    let neg_cert = certify_linear_step_chain(neg_ineq_task()).unwrap();
    let last = neg_cert.value().steps().last().unwrap();
    assert!(
        last.displayed_op.contains("(<= -> >=)"),
        "expected sign reversal in displayed_op, got {:?}",
        last.displayed_op
    );
    assert_eq!(last.displayed_after, "x >= -2");
}

#[test]
fn rejects_unsupported_domain_assumption() {
    let cert = certify_linear_step_chain(task("dom-1", "3x + 2 = 5")).unwrap();
    let mut v = serde_json::to_value(&cert).unwrap();
    v["witness"]["task"]["assumptions"] = serde_json::json!(["x < 0"]);
    assert_rejected(
        v,
        "unsupported domain assumption: step_chains.linear.v1 certifies solutions over all real numbers only",
    );

    let mut narrow = task("dom-2", "3x + 2 = 5");
    narrow.assumptions = vec!["x is an integer".into()];
    assert!(certify_linear_step_chain(narrow).is_err());
}

#[test]
fn rejects_incompatible_requested_form() {
    let cert = certify_linear_step_chain(task("form-1", "3x + 2 = 5")).unwrap();
    let mut v = serde_json::to_value(&cert).unwrap();
    v["witness"]["task"]["requested_form"] = serde_json::json!("all_or_none");
    assert_rejected(
        v,
        "requested_form is incompatible with task relation and derived outcome",
    );

    let mut bad = task("form-2", "3x + 2 = 5");
    bad.requested_form = Some("isolated_inequality".into());
    assert!(certify_linear_step_chain(bad).is_err());

    let mut bad2 = task("form-3", "5/6<=-2/3x");
    bad2.requested_form = Some("isolated_value".into());
    assert!(certify_linear_step_chain(bad2).is_err());
}

#[test]
fn rejects_missing_or_wrong_substitution_check() {
    let sub_task = FrozenTask {
        requested_form: Some("isolated_value".into()),
        require_substitution_check: true,
        ..task("shift-scale", "3x+2=5")
    };
    let cert = certify_linear_step_chain(sub_task).unwrap();

    // Drop required substitution_check witness.
    let mut missing = serde_json::to_value(&cert).unwrap();
    missing["witness"]["substitution_check"] = serde_json::Value::Null;
    assert_rejected(missing, "missing required substitution check witness");

    // Wrong evaluated LHS.
    let mut wrong_lhs = serde_json::to_value(&cert).unwrap();
    wrong_lhs["witness"]["substitution_check"]["lhs_value"] = serde_json::json!("6");
    assert_rejected(wrong_lhs, "evaluated sides do not match");

    // Wrong displayed check text.
    let mut wrong_disp = serde_json::to_value(&cert).unwrap();
    wrong_disp["witness"]["substitution_check"]["displayed_check"] =
        serde_json::json!("substitute x = 1 into 3x+2 = 5: 6 = 6");
    assert_rejected(wrong_disp, "displayed_check does not match canonical rendering");
}

#[test]
fn rejects_split_digit_whitespace() {
    let alt = FrozenTask {
        assumptions: vec!["t is a real number".into()],
        ..task("split-1", "4t = 12")
    };
    let cert = certify_linear_step_chain(alt).unwrap();
    let mut v = serde_json::to_value(&cert).unwrap();
    v["witness"]["steps"][0]["displayed_after"] = serde_json::json!("t = 1 2");
    assert_rejected(v, "canonical rendered step after-state");
}

#[test]
fn rejects_oversized_witness_arrays_before_eval() {
    let cert = certify_linear_step_chain(task("bound-1", "3x + 2 = 5")).unwrap();
    let mut v = serde_json::to_value(&cert).unwrap();
    let step0 = v["witness"]["steps"][0].clone();
    v["witness"]["steps"] = serde_json::Value::Array(vec![step0; 17]);
    assert_rejected(v, "exceeds maximum (16)");

    let mut big_assumptions = serde_json::to_value(&cert).unwrap();
    big_assumptions["witness"]["task"]["assumptions"] =
        serde_json::Value::Array(vec![serde_json::json!("x is a real number"); 17]);
    assert_rejected(big_assumptions, "exceeds maximum (16)");
}

#[test]
fn rejects_first_step_with_prev_id() {
    let cert = certify_linear_step_chain(task("t1", "3x + 2 = 5")).unwrap();
    let mut v = serde_json::to_value(&cert).unwrap();
    v["witness"]["steps"][0]["prev_step_id"] = serde_json::json!("s0");
    assert_rejected(v, "first step must have no prev_step_id");
}

#[test]
fn rejects_swapped_or_broken_step_id_link() {
    let cert = certify_linear_step_chain(task("t2", "3x + 2 = 5")).unwrap();
    let mut broken = serde_json::to_value(&cert).unwrap();
    broken["witness"]["steps"][1]["prev_step_id"] = serde_json::json!("wrong_id");
    assert_rejected(broken, "prev_step_id does not match preceding step_id");

    let mut swapped = serde_json::to_value(&cert).unwrap();
    swapped["witness"]["steps"].as_array_mut().unwrap().swap(0, 1);
    let err = serde_json::from_value::<StepChainCertificate>(swapped).unwrap_err();
    assert!(
        err.to_string().contains("first step must have no prev_step_id"),
        "{err}"
    );
}

#[test]
fn rejects_duplicate_step_id() {
    let cert = certify_linear_step_chain(task("t3", "3x + 2 = 5")).unwrap();
    let mut v = serde_json::to_value(&cert).unwrap();
    let id0 = v["witness"]["steps"][0]["step_id"].clone();
    v["witness"]["steps"][1]["step_id"] = id0;
    assert_rejected(v, "duplicate step_id");
}

#[test]
fn rejects_altered_rendered_sign_in_line() {
    let cert = certify_linear_step_chain(neg_ineq_task()).unwrap();

    let mut flip_ineq = serde_json::to_value(&cert).unwrap();
    flip_ineq["witness"]["steps"][1]["displayed_after"] = serde_json::json!("x <= -2");
    assert_rejected(
        flip_ineq,
        "displayed step line does not match canonical rendered step after-state",
    );

    let mut flip_val = serde_json::to_value(&cert).unwrap();
    flip_val["witness"]["steps"][1]["displayed_after"] = serde_json::json!("x >= 2");
    assert_rejected(
        flip_val,
        "displayed step line does not match canonical rendered step after-state",
    );
}

#[test]
fn rejects_altered_displayed_operation() {
    let cert = certify_linear_step_chain(neg_ineq_task()).unwrap();

    let mut omit_flip = serde_json::to_value(&cert).unwrap();
    omit_flip["witness"]["steps"][1]["displayed_op"] =
        serde_json::json!("divide both sides by -2");
    assert_rejected(
        omit_flip,
        "displayed operation does not match stated rule, operand, and sign transition",
    );

    let mut wrong_op = serde_json::to_value(&cert).unwrap();
    wrong_op["witness"]["steps"][0]["displayed_op"] =
        serde_json::json!("subtract 5 from both sides");
    assert_rejected(
        wrong_op,
        "displayed operation does not match stated rule, operand, and sign transition",
    );
}

#[test]
fn rejects_wrong_variable_in_witness() {
    let cert = certify_linear_step_chain(task("t4", "3x + 2 = 5")).unwrap();
    let mut v = serde_json::to_value(&cert).unwrap();
    v["witness"]["variable"] = serde_json::json!("y");
    assert_rejected(v, "witness variable does not match task variable");
}

#[test]
fn rejects_tampered_claimed_answer() {
    let cert = certify_linear_step_chain(task("t5", "3x + 2 = 5")).unwrap();
    let mut v = serde_json::to_value(&cert).unwrap();
    v["witness"]["claimed_answer"] = serde_json::json!("2");
    assert_rejected(
        v,
        "claimed answer does not match independently derived complete solution and requested form",
    );

    // Missing required claimed_answer must refuse.
    let mut missing = serde_json::to_value(&cert).unwrap();
    missing["witness"].as_object_mut().unwrap().remove("claimed_answer");
    assert_rejected(missing, "missing field `claimed_answer`");
}

#[test]
fn rejects_substituted_task_or_givens() {
    let base = neg_ineq_task();
    let cert = certify_linear_step_chain(base.clone()).unwrap();
    let json = serde_json::to_string(&cert).unwrap();
    let replay = |expected: &FrozenTask| {
        let decoded: StepChainCertificate = serde_json::from_str(&json).unwrap();
        verify_step_chain_for_task(decoded, expected)
    };

    let mut diff_id = base.clone();
    diff_id.task_id = "other-task".into();
    assert!(
        replay(&diff_id)
            .unwrap_err()
            .to_string()
            .contains("task binding does not match")
    );

    let mut diff_stmt = base.clone();
    diff_stmt.statement = "-2x + 4 <= {given.rhs}".into();
    assert!(replay(&diff_stmt).is_err());

    let mut diff_given = base.clone();
    diff_given.givens.insert("rhs".into(), "12".into());
    assert!(replay(&diff_given).is_err());

    let mut diff_assumption = base.clone();
    diff_assumption.assumptions = vec!["x is positive".into()];
    assert!(replay(&diff_assumption).is_err());

    let mut diff_form = base.clone();
    diff_form.requested_form = Some("interval".into());
    assert!(replay(&diff_form).is_err());

    let mut diff_sub = base.clone();
    diff_sub.require_substitution_check = true;
    assert!(replay(&diff_sub).is_err());
}

#[test]
fn rejects_bad_transition_envelope_and_missing_givens() {
    let cert = certify_linear_step_chain(task("t6", "3x + 2 = 5")).unwrap();
    let mut bad_step = serde_json::to_value(&cert).unwrap();
    bad_step["witness"]["steps"][0]["after"] = serde_json::json!(["3x", "=", "4"]);
    bad_step["witness"]["steps"][0]["displayed_after"] = serde_json::json!("3x = 4");
    assert_rejected(bad_step, "does not apply its stated operation");

    let mut bad_ver = serde_json::to_value(&cert).unwrap();
    bad_ver["version"] = serde_json::json!(2);
    assert_rejected(bad_ver, "unsupported certificate version");

    let mut bad_fam = serde_json::to_value(&cert).unwrap();
    bad_fam["family"] = serde_json::json!("wrong.v1");
    assert_rejected(bad_fam, "wrong certificate family");

    let mut bad_chk = serde_json::to_value(&cert).unwrap();
    bad_chk["checker"] = serde_json::json!("trust_me");
    assert_rejected(bad_chk, "wrong certificate checker");

    let mut unknown = serde_json::to_value(&cert).unwrap();
    unknown["bypass"] = serde_json::json!(true);
    assert_rejected(unknown, "unknown field");

    let missing_given = task("t7", "{given.a}x + 2 = 5");
    assert!(certify_linear_step_chain(missing_given).is_err());
}

#[test]
fn rejects_unfinished_legal_move_chain() {
    let cert = certify_linear_step_chain(task("unfinished-1", "3x + 2 = 5")).unwrap();
    let mut v = serde_json::to_value(&cert).unwrap();
    // Drop the final divide step so the chain contains only the legal move `3x + 2 = 5 -> 3x = 3`.
    v["witness"]["steps"].as_array_mut().unwrap().pop();
    assert_rejected(v, "finish with the variable alone and the exact bound");
}

#[test]
fn rejects_inequality_for_interval_form() {
    let cases = [
        ("iv-le", "5/6<=-2/3x", "(-∞, -5/4]", Outcome::Isolated),
        ("iv-lt", "2x + 1 < 7", "(-∞, 3)", Outcome::Isolated),
        ("iv-gt", "2x + 1 > 7", "(3, ∞)", Outcome::Isolated),
        ("iv-ge", "-2x + 6 <= 10", "[-2, ∞)", Outcome::Isolated),
        ("iv-all", "2(x+1)=2x+2", "(-∞, ∞)", Outcome::All),
        ("iv-empty", "2(x+1)=2x+3", "∅", Outcome::Empty),
    ];
    for (id, stmt, expected_box, expected_outcome) in cases {
        let t = FrozenTask {
            requested_form: Some("interval".into()),
            ..task(id, stmt)
        };
        let cert = certify_linear_step_chain(t.clone()).unwrap_or_else(|e| panic!("{id}: {e}"));
        assert_eq!(cert.value().answer_box(), expected_box, "{id}");
        assert_eq!(cert.value().outcome(), expected_outcome, "{id}");
        let json = serde_json::to_string(&cert).unwrap();
        let decoded: StepChainCertificate = serde_json::from_str(&json).unwrap();
        verify_step_chain_for_task(decoded, &t).unwrap();
    }

    // Equations are incompatible with requested_form = "interval".
    let eq_iv = FrozenTask {
        requested_form: Some("interval".into()),
        ..task("iv-eq", "3x+2=5")
    };
    assert!(certify_linear_step_chain(eq_iv).is_err());

    // Replaying an interval witness with inequality text or wrong endpoint/direction must refuse.
    let neg_iv = FrozenTask {
        requested_form: Some("interval".into()),
        ..task("negative-scale", "5/6<=-2/3x")
    };
    let cert = certify_linear_step_chain(neg_iv).unwrap();
    for bad in ["x <= -5/4", "x ≤ -5/4", "(-∞, -5/4)", "[-5/4, ∞)"] {
        let mut v = serde_json::to_value(&cert).unwrap();
        v["witness"]["claimed_answer"] = serde_json::json!(bad);
        assert_rejected(
            v,
            "claimed answer does not match independently derived complete solution and requested form",
        );
    }
}
