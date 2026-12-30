//! Seeded generative checks for `math-engine-grader`, the one engine crate with no Lean proofs.
//!
//! Every run uses a fixed seed so the gate is deterministic. Set `GRADER_FUZZ_SEED` to explore other
//! inputs. A failure shrinks a failing typed string to a locally minimal one before it reports.
//! These check invariants, not an oracle: `tools/oracle_sympy.py` is the independent oracle for the
//! evaluator. The invariants here cover the grader's contract:
//!   - a problem's own answer grades right;
//!   - equivalent forms of the same value grade right;
//!   - a requested form is never bypassed;
//!   - no malformed typed string grades right;
//!   - locale digit and separator swaps keep the same grade;
//!   - arbitrary unicode never panics.
use math_engine_grader::{grade_typed, GradeRequest};
use serde_json::{json, Value};

const DEFAULT_SEED: u64 = 0x5EED_2026;
const ROUNDS: usize = 250;

struct Rng(u64);

impl Rng {
    fn new(seed: u64) -> Self {
        Rng(if seed == 0 { DEFAULT_SEED } else { seed })
    }
    fn next(&mut self) -> u64 {
        let mut x = self.0;
        x ^= x >> 12;
        x ^= x << 25;
        x ^= x >> 27;
        self.0 = x;
        x.wrapping_mul(0x2545_F491_4F6D_7939)
    }
    fn below(&mut self, n: u64) -> u64 {
        self.next() % n
    }
    fn range(&mut self, lo: i64, hi: i64) -> i64 {
        lo + self.below((hi - lo + 1) as u64) as i64
    }
    fn pick<'a, T>(&mut self, items: &'a [T]) -> &'a T {
        &items[self.below(items.len() as u64) as usize]
    }
}

fn seed() -> u64 {
    std::env::var("GRADER_FUZZ_SEED")
        .ok()
        .and_then(|value| value.parse().ok())
        .unwrap_or(DEFAULT_SEED)
}

fn grade(problem: Value, typed: &str, options: Value) -> Option<String> {
    let req: GradeRequest = serde_json::from_value(json!({
        "problem": problem,
        "typed": typed,
        "options": options,
    }))
    .expect("valid GradeRequest");
    grade_typed(&req).grade
}

fn ok() -> Value {
    json!({"result": {"ok": true}})
}

fn grade_ok(problem: Value, typed: &str) -> Option<String> {
    grade(problem, typed, ok())
}

fn gcd(a: i64, b: i64) -> i64 {
    let (mut a, mut b) = (a.abs(), b.abs());
    while b != 0 {
        let t = a % b;
        a = b;
        b = t;
    }
    a.max(1)
}

fn reduced(n: i64, d: i64) -> (i64, i64) {
    let sign = if d < 0 { -1 } else { 1 };
    let g = gcd(n, d);
    (sign * n / g, sign * d / g)
}

/// The exact decimal for n/d when d divides a power of ten; `None` otherwise.
fn exact_decimal(n: i64, d: i64) -> Option<String> {
    let (rn, rd) = reduced(n, d);
    let mut rest = rd;
    while rest % 2 == 0 {
        rest /= 2;
    }
    while rest % 5 == 0 {
        rest /= 5;
    }
    if rest != 1 {
        return None;
    }
    let mut rest_rd = rd;
    let mut scale = 0;
    let mut den = 1i64;
    while rest_rd > 1 {
        den *= 10;
        rest_rd = if rest_rd % 2 == 0 { rest_rd / 2 } else { rest_rd / 5 };
        scale += 1;
    }
    let scaled = rn * (den / rd);
    let sign = if scaled < 0 { "-" } else { "" };
    let digits = scaled.abs().to_string();
    if scale == 0 {
        return Some(format!("{sign}{digits}"));
    }
    let padded = format!("{digits:0>width$}", width = scale + 1);
    let (whole, frac) = padded.split_at(padded.len() - scale);
    let frac = frac.trim_end_matches('0');
    if frac.is_empty() {
        Some(format!("{sign}{whole}"))
    } else {
        Some(format!("{sign}{whole}.{frac}"))
    }
}

fn fraction_answer(n: i64, d: i64) -> String {
    let (rn, rd) = reduced(n, d);
    if rd == 1 {
        rn.to_string()
    } else {
        format!("{rn}/{rd}")
    }
}

/// Greedy shrink of a failing typed string: drop characters while the failure (grade == "right") persists.
fn shrink_typed(problem: &Value, typed: &str) -> String {
    let mut current: Vec<char> = typed.chars().collect();
    let mut changed = true;
    while changed {
        changed = false;
        for i in 0..current.len() {
            let mut candidate = current.clone();
            candidate.remove(i);
            let text: String = candidate.iter().collect();
            if grade_ok(problem.clone(), &text).as_deref() == Some("right") {
                current = candidate;
                changed = true;
                break;
            }
        }
    }
    current.into_iter().collect()
}

#[test]
fn problem_answer_and_equivalent_forms_grade_right() {
    let mut rng = Rng::new(seed());
    for round in 0..ROUNDS {
        let n = rng.range(-24, 24);
        let d = rng.range(1, 12);
        let answer = fraction_answer(n, d);
        let problem = json!({"answer": answer});
        let (rn, rd) = reduced(n, d);
        let mut forms = vec![answer.clone(), format!("\\frac{{{n}}}{{{d}}}")];
        if rd != 1 {
            for k in 2..=4 {
                forms.push(format!("{}/{}", n * k, d * k));
            }
            if let Some(decimal) = exact_decimal(rn, rd) {
                forms.push(decimal);
            }
            if (100 * rn) % rd == 0 {
                forms.push(format!("{}%", (100 * rn) / rd));
            }
        }
        for typed in forms {
            let got = grade_ok(problem.clone(), &typed);
            assert_eq!(
                got.as_deref(),
                Some("right"),
                "seed={} round={round} answer={answer:?} typed={typed:?}",
                seed()
            );
        }
    }
}

#[test]
fn requested_form_is_never_bypassed() {
    let mut rng = Rng::new(seed() ^ 0xA11CE);
    for round in 0..ROUNDS {
        let n = rng.range(-24, 24);
        let d = rng.range(2, 12);
        let (rn, rd) = reduced(n, d);
        let answer = format!("{rn}/{rd}");

        // Requested simplified: the reduced form is right, an unreduced equivalent is "simplify", never right.
        let simp = json!({"answer": answer, "response": {"kind": "fraction", "simplified": true}});
        assert_eq!(
            grade_ok(simp.clone(), &answer).as_deref(),
            Some("right"),
            "seed={} round={round} answer={answer:?}",
            seed()
        );
        let unreduced = format!("{}/{}", rn * 3, rd * 3);
        let got = grade_ok(simp, &unreduced);
        assert_eq!(
            got.as_deref(),
            Some("simplify"),
            "seed={} round={round} answer={answer:?} typed={unreduced:?}",
            seed()
        );

        // Requested denominator: the answer asks for denominator d, so the reduced form is accepted only
        // when its own denominator is already d; otherwise it gets the "denominator" form code.
        let raw_n = if n == 0 { 1 } else { n };
        let raw_answer = format!("{raw_n}/{d}");
        let (rn, rd) = reduced(raw_n, d);
        let want_den = json!({"answer": raw_answer, "response": {"kind": "fraction", "denominator": d}});
        let reduced_typed = format!("{rn}/{rd}");
        let expected = if rd == d { "right" } else { "denominator" };
        let got = grade_ok(want_den, &reduced_typed);
        assert_eq!(
            got.as_deref(),
            Some(expected),
            "seed={} round={round} answer={raw_answer:?} typed={reduced_typed:?}",
            seed()
        );
    }
}

#[test]
fn no_malformed_typed_string_grades_right() {
    let problems = [
        json!({"answer": "4"}),
        json!({"answer": "3/4"}),
        json!({"answer": "-3/4"}),
        json!({"answer": "0.75"}),
        json!({"answer": "$2.50"}),
        json!({"answer": "1 1/2"}),
        json!({"answer": "2x + 2", "show_as": "math"}),
        json!({"answer": "3.0 × 10^8", "show_as": "math"}),
    ];
    let malformed = [
        "", "   ", "0/0", "3/0", "\\frac{3}{0}", "\\frac{0}{0}", "1//2", "2/4/8", "--3", "++3", "2/",
        "/2", "1.2.3", "1e999999999", "(", ")", "x =", "= x", "2x =", "=", "∞", "NaN", "√", "1..2",
        "%", "$", "-", "+", "x/0", "0/x", "\u{0}", "٣/٠", "٥/٠",
    ];
    for problem in &problems {
        for typed in malformed {
            let got = grade_ok(problem.clone(), typed);
            if got.as_deref() == Some("right") {
                let minimal = shrink_typed(problem, typed);
                panic!(
                    "seed={} problem={problem} typed={typed:?} graded right; shrunk to {minimal:?}",
                    seed()
                );
            }
        }
    }

    // Random punctuation junk, seeded: also never right, and never a panic.
    let mut rng = Rng::new(seed() ^ 0xBAD);
    let alphabet: Vec<char> = " +-*/.,%$()[]{}^_=x".chars().collect();
    for round in 0..ROUNDS {
        let len = rng.below(9) as usize;
        let typed: String = (0..len).map(|_| *rng.pick(&alphabet)).collect();
        for problem in &problems {
            let got = grade_ok(problem.clone(), &typed);
            if got.as_deref() == Some("right") {
                let minimal = shrink_typed(problem, &typed);
                panic!(
                    "seed={} round={round} problem={problem} typed={typed:?} graded right; shrunk to {minimal:?}",
                    seed()
                );
            }
        }
    }
}

#[test]
fn equivalent_algebra_forms_grade_right() {
    let mut rng = Rng::new(seed() ^ 0xA1EB);
    for round in 0..ROUNDS {
        let a = rng.range(-5, 5);
        let a = if a == 0 { 2 } else { a };
        let b = rng.range(-9, 9);
        let sign = if b < 0 { format!(" - {}", -b) } else { format!(" + {b}") };
        let lead = if a == 1 {
            "x".to_string()
        } else if a == -1 {
            "-x".to_string()
        } else {
            format!("{a}x")
        };
        let answer = format!("{lead}{sign}");
        let problem = json!({"answer": answer, "show_as": "math"});
        let forms = vec![
            answer.clone(),
            format!("{a}*x{sign}"),
            format!("{b} + {a}*x"),
            format!("2*({a}*x{sign})/2"),
        ];
        for typed in forms {
            let got = grade_ok(problem.clone(), &typed);
            assert_eq!(
                got.as_deref(),
                Some("right"),
                "seed={} round={round} answer={answer:?} typed={typed:?}",
                seed()
            );
        }
    }
}

#[test]
fn locale_digit_and_separator_swaps_grade_the_same_value() {
    let numbers = json!({
        "es": {"decimal": ",", "thousands": "."},
        "ar": {"decimal": "٫", "thousands": "٬", "digits": "٠١٢٣٤٥٦٧٨٩"}
    });
    let es = json!({"language": "es", "sourceLanguage": "en", "numbers": numbers, "result": {"ok": true}});
    let ar = json!({"language": "ar", "sourceLanguage": "en", "numbers": numbers, "result": {"ok": true}});
    let mut rng = Rng::new(seed() ^ 0x10CA1E);
    for round in 0..ROUNDS {
        let whole = rng.range(0, 9999);
        let cents = rng.range(0, 99);
        let value = format!("{whole}.{cents:02}");
        let problem = json!({"answer": value});
        let es_typed = format!("{whole},{cents:02}");
        let arabic = |digits: String| {
            digits
                .chars()
                .map(|c| match c {
                    '0'..='9' => char::from_u32('٠' as u32 + (c as u32 - '0' as u32)).unwrap(),
                    other => other,
                })
                .collect::<String>()
        };
        let ar_typed = format!("{}٫{}", arabic(whole.to_string()), arabic(format!("{cents:02}")));
        for (options, typed) in [(&es, es_typed), (&ar, ar_typed)] {
            let got = grade(problem.clone(), &typed, (*options).clone());
            assert_eq!(
                got.as_deref(),
                Some("right"),
                "seed={} round={round} answer={value:?} typed={typed:?}",
                seed()
            );
        }
        // A different value in the same locale is never right.
        let wrong = format!("{}٫{}", arabic((whole + 1).to_string()), arabic(format!("{cents:02}")));
        let got = grade(problem, &wrong, ar.clone());
        assert_ne!(got.as_deref(), Some("right"), "seed={} round={round} wrong={wrong:?}", seed());
    }
}

#[test]
fn arbitrary_unicode_never_panics() {
    let mut rng = Rng::new(seed() ^ 0xF00D);
    let alphabet: Vec<char> = "0123456789٠١٢٣٤٥٦٧٨٩٫٬,.+-*/\\{}()[]x= َُّ\u{0}\u{200b}∞√%$^_ ".chars().collect();
    let problems = [
        json!({"answer": "3/4"}),
        json!({"answer": "2x + 2", "show_as": "math"}),
        json!({"answer": "1 1/2", "response": {"kind": "mixed"}}),
    ];
    for _round in 0..ROUNDS {
        let len = rng.below(40) as usize;
        let typed: String = (0..len).map(|_| *rng.pick(&alphabet)).collect();
        for problem in &problems {
            // The call must return without a panic or trap for any input.
            let _ = grade_ok(problem.clone(), &typed);
        }
    }
}
