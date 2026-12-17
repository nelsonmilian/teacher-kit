//! Compare the same original statements through the two readers. The initial
//! space selects the general reader and trims away before the public result.
use super::*;
use crate::school::canonical;

const SIGNS: [(&str, Sign); 5] = [
    ("=", Sign::Eq),
    ("<", Sign::Lt),
    ("<=", Sign::Le),
    (">", Sign::Gt),
    (">=", Sign::Ge),
];

fn relation(expr: String, op: &str, bound: &str, swap: bool) -> Line {
    let mut line = [expr, op.to_owned(), format!("({bound})")];
    if swap {
        line.swap(0, 2);
    }
    line
}

#[test]
fn reflected_inputs_keep_their_exact_parts() {
    let m = i128::MAX;
    let limits = [format!("{}/{}", m - 1, m), format!("-{}/{}", m, m - 2)];
    let pairs = ["0/1", "1/1", "-1/1", "1/3", "-5/7", &limits[0], &limits[1]];
    for p in pairs {
        for r in pairs {
            for (op, sign) in SIGNS {
                for swap in [false, true] {
                    let line = relation(format!("(({p})-x)"), op, r, swap);
                    let statement = line.concat();
                    let canonical::Parsed::Single(decoded) =
                        canonical::parse(statement.as_bytes()).unwrap()
                    else {
                        panic!("{statement}")
                    };
                    let data = decoded.prepare::<Ratio>().map_err(MathError::from).unwrap();
                    assert!(data.sign == sign && data.swap == swap);
                    let (x, y) = if swap {
                        (data.right, data.left)
                    } else {
                        (data.left, data.right)
                    };
                    assert_eq!(x.a.reduced().unwrap(), Q::from_i64(-1));
                    assert_eq!(
                        x.b.reduced().unwrap().to_string(),
                        p.strip_suffix("/1").unwrap_or(p)
                    );
                    assert!(y.a.is_zero());
                    assert_eq!(
                        y.b.reduced().unwrap().to_string(),
                        r.strip_suffix("/1").unwrap_or(r)
                    );
                    let History::One(inverse) = data.history else {
                        panic!("{statement}")
                    };
                    assert!(inverse.rule == Undo::SubtractFrom);
                    assert!(inverse.operand == x.b);
                    let task = Task::parse(&statement).unwrap();
                    assert_eq!(task.input, line);
                    assert_eq!(task.variable, 'x');
                    let d = derive(&statement, None).unwrap();
                    assert_eq!(d.steps.len(), if swap { 2 } else { 1 });
                    assert_eq!(d.steps.last().unwrap().rule, Rule::SubtractFrom);
                    assert_eq!(
                        d.steps.last().unwrap().after[2],
                        (x.b - y.b).reduced().unwrap().to_string()
                    );
                }
            }
        }
    }
}

fn operations(x: &str, n: &str) -> [String; 7] {
    [
        format!("({x}+({n}))"),
        format!("(({n})+{x})"),
        format!("({x}-({n}))"),
        format!("(({n})-{x})"),
        format!("({x}*({n}))"),
        format!("(({n})*{x})"),
        format!("({x}/({n}))"),
    ]
}

#[test]
fn grouped_and_general_readers_agree_on_all_operation_pairs() {
    for (p, q) in [
        ("-2/3", "4/5"),
        ("1/1", "-1/1"),
        ("0/1", "7/3"),
        ("3/2", "0/1"),
    ] {
        for a in operations("x", p) {
            for expr in operations(&a, q).into_iter().chain(std::iter::once(a)) {
                for (op, _) in SIGNS {
                    for swap in [false, true] {
                        let raw = relation(expr.clone(), op, "-5/7", swap).concat();
                        assert!(canonical::parse(raw.as_bytes()).is_ok(), "{raw}");
                        let other = format!(" {raw}");
                        assert!(canonical::parse(other.as_bytes()).is_err());
                        let result = derive(&raw, None);
                        assert_eq!(result, derive(&other, None), "{raw}");
                        match result {
                            Ok(d) => assert_eq!(derive(&raw, Some(&d.steps)).unwrap(), d, "{raw}"),
                            Err(MathError::DivisionByZero) => {
                                assert!(raw.contains("/(0/1)"), "{raw}")
                            }
                            Err(e) => panic!("{raw}: {e}"),
                        }
                    }
                }
            }
        }
    }
}

#[test]
fn canonical_misses_leave_general_notation_and_invalid_inputs_distinct() {
    for s in [
        "3 x + 2 = 5",
        "(x+x)=(1/1)",
        "(((x+(1/1))+(1/1))+(1/1))=(1/1)",
        "(x+(01/1))=(2/1)",
        "2(x+1)≤3",
        "((3/1)*t)=(6/1)",
        "x-3/2>=2.4",
    ] {
        assert!(canonical::parse(s.as_bytes()).is_err());
        assert!(derive(s, None).is_ok(), "{s}");
    }
    for s in [
        "",
        "(",
        "(x",
        "(x+",
        "((x+(1/1))",
        "x>=",
        "(x*(1/0))=(1/1)",
        "((1/1)/x)=(2/1)",
        "x=(1/1)\0",
        "(x*x)=(1/1)",
        "x==(1/1)",
        "x=(1/1)!",
    ] {
        assert!(canonical::parse(s.as_bytes()).is_err(), "{s}");
        assert!(derive(s, None).is_err(), "{s}");
    }
    for n in [
        (1u128 << 127).to_string(),
        u128::MAX.to_string(),
        "9".repeat(500),
    ] {
        assert!(canonical::parse(format!("(x+({n}/1))=(3/1)").as_bytes()).is_err());
    }
    assert_eq!(
        derive("(x/(0/1))=(1/1)", None),
        Err(MathError::DivisionByZero)
    );
}

#[test]
fn already_isolated_grouped_fraction_keeps_the_exact_value() {
    for (raw, steps) in [("x=(1/3)", 0), ("(1/3)=x", 1)] {
        let d = derive(raw, None).unwrap();
        assert_eq!(d.steps.len(), steps);
        assert_eq!(d.answer.to_string(), "x = 1/3");
        assert_eq!(derive(raw, Some(&d.steps)).unwrap(), d);
    }
    for raw in ["x=(1+2)", "x=((1/3))", "(2*3)=x"] {
        assert!(derive(raw, None).is_err(), "{raw}");
    }
    let mut wrong = derive("2x=4", None).unwrap().steps;
    wrong[0].after[2] = "(2)".into();
    assert!(derive("2x=4", Some(&wrong)).is_err());
}

#[test]
fn grouped_two_sided_inputs_replay_the_same_as_classroom_notation() {
    let mut sides = vec!["x".to_owned()];
    for n in ["-2/3", "0/1", "1/1", "7/5"] {
        for expr in operations("x", n) {
            sides.push(expr.clone());
            sides.push(format!("({expr}+(1/3))"));
        }
    }
    for left in &sides {
        for right in &sides {
            let raw = format!("{left}={right}");
            assert!(
                matches!(
                    canonical::parse(raw.as_bytes()),
                    Ok(canonical::Parsed::Both(..))
                ),
                "{raw}"
            );
            let standard = format!(" {raw}");
            let d = derive(&raw, None);
            assert_eq!(d, derive(&standard, None), "{raw}");
            match d {
                Ok(lesson) => {
                    assert_eq!(derive(&raw, Some(&lesson.steps)).unwrap(), lesson, "{raw}")
                }
                Err(MathError::DivisionByZero) => assert!(raw.contains("/(0/1)")),
                Err(e) => panic!("{raw}: {e}"),
            }
        }
    }
}

#[test]
fn compact_spelling_matches_the_general_reader() {
    let mut count = 0;
    for p in ["-3", "-4/5", "0", "1", "2/3", "3"] {
        for q in ["-1/2", "0", "2"] {
            let divisor = if p.contains('/') {
                format!("({p})")
            } else {
                p.to_string()
            };
            for expr in [
                format!("{p}x"),
                format!("x/{divisor}"),
                format!("x+{p}"),
                format!("x-{p}"),
                format!("{p}+x"),
                format!("{p}-x"),
                format!("{p}x+{q}"),
                format!("{p}x-{q}"),
                format!("{p}(x+{q})"),
                format!("{p}(x-{q})"),
            ] {
                for r in ["-3/4", "0", "5"] {
                    for (op, _) in SIGNS {
                        for raw in [format!("{expr}{op}{r}"), format!("{r}{op}{expr}")] {
                            assert!(canonical::parse(raw.as_bytes()).is_ok(), "{raw}");
                            let general = format!(" {raw}");
                            let d = derive(&raw, None);
                            assert_eq!(d, derive(&general, None), "{raw}");
                            if let Ok(d) = d {
                                assert_eq!(derive(&raw, Some(&d.steps)), Ok(d), "{raw}");
                            } else {
                                assert_eq!(expr, "x/0");
                            }
                            count += 1;
                        }
                    }
                }
            }
        }
    }
    assert_eq!(count, 5400);
    for raw in [
        "x/2/3=1", "x/2/3<1", "x/2x=4", "3/4/5x=4", "x/2/0=1", "3x+x=4",
    ] {
        assert!(canonical::parse(raw.as_bytes()).is_err(), "{raw}");
    }
    assert_eq!(
        derive("x/2/3=1", None).unwrap().steps.last().unwrap().after[2],
        "6"
    );
    assert_eq!(
        derive("x/(2/3)=1", None)
            .unwrap()
            .steps
            .last()
            .unwrap()
            .after[2],
        "2/3"
    );
}

#[test]
fn both_readers_solve_and_replay_with_school_fractions() {
    use school::fraction::Ratio;
    for (source, answer, shade) in [
        ("3x+2=5", "x = 1", None),
        (
            "1/2>=-2/3(x-1)",
            "x ≥ 1/4",
            Some(["1/4", "right", "closed"]),
        ),
        (
            "1/2>=-2/3*(t-1)",
            "t ≥ 1/4",
            Some(["1/4", "right", "closed"]),
        ),
    ] {
        let task = Task::parse(source).unwrap();
        let work: &Work<Ratio> = &task.work;
        let d = derive(source, None).unwrap();
        assert_eq!(d.answer.to_string(), answer, "{source}");
        assert_eq!(d.shade, shade.map(|row| row.map(str::to_owned)));
        let mut proposed = d.steps.clone();
        let step = proposed.iter_mut().find(|s| s.operand.is_some()).unwrap();
        let _: school::replay::Action<Ratio> = step.action(&work.plan).unwrap();
        assert_eq!(derive(source, Some(&d.steps)).unwrap(), d);
        step.operand = Some("7".into());
        assert!(derive(source, Some(&proposed)).is_err(), "{source}");
    }
}

#[test]
fn division_by_negative_zero_is_not_a_grammar_miss() {
    for source in ["x/-0=1", "(x/(-0/1))=(1/1)"] {
        assert!(canonical::parse(source.as_bytes()).is_ok(), "{source}");
        assert_eq!(derive(source, None), Err(MathError::DivisionByZero));
    }
    assert!(canonical::parse(b"x/=1").is_err());
    assert!(matches!(
        derive("x/=1", None),
        Err(MathError::ParseError(_))
    ));
}
