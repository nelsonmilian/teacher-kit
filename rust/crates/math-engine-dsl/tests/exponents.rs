//! Exact exponential identities, geometric sequences, integer exponent shifts,
//! and real-domain preservation (including non-integral shifts and wrong answers).
use math_engine_dsl::run;
use math_engine_core::{expression::same_functions, Value};

fn value(source: &str) -> Value {
    run(source, None, None)
        .unwrap_or_else(|e| panic!("{source}: {e}"))
        .value
}

fn check_eq(left: &str, right: &str) {
    let a = value(left);
    let b = value(right);
    assert!(
        same_functions(&a, &b),
        "expected equal functions:\n  left:  {left} => {a:?}\n  right: {right} => {b:?}"
    );
}

fn check_ne(left: &str, right: &str) {
    let a = value(left);
    let b = value(right);
    assert!(
        !same_functions(&a, &b),
        "expected non-equal functions:\n  left:  {left} => {a:?}\n  right: {right} => {b:?}"
    );
}

fn check_answers(source: &str, good: &[&str], bad: &[&str]) {
    let result = value(source);
    for text in good {
        assert!(
            result.matches_answer(text, None, None).unwrap_or(false),
            "{source} rejected {text}"
        );
    }
    for text in bad {
        assert!(
            !result.matches_answer(text, None, None).unwrap_or(false),
            "{source} accepted {text}"
        );
    }
}

#[test]
fn examples_positive_exponent_laws_and_shifts() {
    // examples.txt 324: pow(2, n) * pow(2, 3) == 2^(n + 3)
    check_eq(
        r#"let n = P("n")
pow(2, n).mul(pow(2, 3))"#,
        r#"let n = P("n")
pow(2, n.add(3))"#,
    );
    check_answers(
        r#"let n = P("n")
pow(2, n).mul(pow(2, 3))"#,
        &[r"2^{n + 3}", r"8 \cdot 2^{n}"],
        // 2^3 is left to work out.
        &[r"2^{n + 2}", r"2^{3n}", r"16^{n}", r"2^{n + 3} + 0/n", r"2^{3} \cdot 2^{n}"],
    );

    // examples.txt 326: pow(2, n + 1) / pow(2, n) == 2 (exp never vanishes on real domain)
    check_eq(
        r#"let n = P("n")
pow(2, n.add(1)).div(pow(2, n))"#,
        "2",
    );
    check_answers(
        r#"let n = P("n")
pow(2, n.add(1)).div(pow(2, n))"#,
        &["2"],
        // The same value, with something left to do.
        &["1", "4", "2 + 0/n", r"2^{n}", r"\frac{4}{2}", r"2^{n + 1} / 2^{n}"],
    );

    // examples.txt 327: pow(4, n) / pow(2, n) == 2^n
    check_eq(
        r#"let n = P("n")
pow(4, n).div(pow(2, n))"#,
        r#"let n = P("n")
pow(2, n)"#,
    );
    check_answers(
        r#"let n = P("n")
pow(4, n).div(pow(2, n))"#,
        &[r"2^{n}", r"\frac{1}{2^{-n}}"],
        // The quotient is left to work out: the engine writes 2^n.
        &[r"\frac{4^{n}}{2^{n}}", r"4^{n}", r"2^{2n}", r"2", r"2^{n} + 0/n"],
    );

    // examples.txt 329: 3 * 2^n - 2^n == 2^(n + 1)
    check_eq(
        r#"let n = P("n")
pow(2, n).mul(3).sub(pow(2, n))"#,
        r#"let n = P("n")
pow(2, n.add(1))"#,
    );
    check_answers(
        r#"let n = P("n")
pow(2, n).mul(3).sub(pow(2, n))"#,
        &[r"2^{n + 1}", r"2 \cdot 2^{n}"],
        &[r"2^{n}", r"3 \cdot 2^{n}", r"4^{n}"],
    );
}

#[test]
fn examples_geometric_sequences_and_recurrence() {
    // examples.txt 482: nthTerm([8, -4, 2, -1]) == -16 * (-1/2)^n == 8 * (-1/2)^(n - 1)
    check_eq(
        "nthTerm([8, -4, 2, -1])",
        r#"let n = P("n")
(-16) * pow(-1/2, n)"#,
    );
    check_answers(
        "nthTerm([8, -4, 2, -1])",
        &[
            r"-16\left(-\frac{1}{2}\right)^{n}",
            r"8\left(-\frac{1}{2}\right)^{n - 1}",
            r"8(-0.5)^{n-1}",
            r"-16(-0.5)^{n}",
        ],
        &[
            r"8\left(\frac{1}{2}\right)^{n - 1}",
            r"16\left(-\frac{1}{2}\right)^{n}",
            r"-8\left(-\frac{1}{2}\right)^{n - 1}",
            r"8\left(-\frac{1}{2}\right)^{n}",
            r"-16\left(-\frac{1}{2}\right)^{n} + 0/n",
        ],
    );

    // examples.txt 483: nthTerm([2, 4, 8, 16], 0) == 2^(n + 1) == 2 * 2^n
    check_eq(
        "nthTerm([2, 4, 8, 16], 0)",
        r#"let n = P("n")
pow(2, n.add(1))"#,
    );
    check_answers(
        "nthTerm([2, 4, 8, 16], 0)",
        &[r"2^{n + 1}", r"2 \cdot 2^{n}"],
        &[r"2^{n}", r"2^{n - 1}", r"4^{n}"],
    );

    // examples.txt 487: recurrence check f(n + 1) - 3*f(n) - 2 == 0
    check_eq(
        r#"let n = P("n")
let f = nthTerm([1, 5, 17, 53], 0)
f.at(record("n", n.add(1))).sub(f.mul(3)).sub(2)"#,
        "0",
    );
    check_answers(
        r#"let n = P("n")
let f = nthTerm([1, 5, 17, 53], 0)
[f.at(record("n", 0)), f.at(record("n", n.add(1))).sub(f.mul(3)).sub(2), f.at(record("n", 4))]"#,
        &["1, 0, 161"],
        &["1, 1, 161", "1, 2, 161"],
    );

    // examples.txt 488: nthTerm([6, 4, 3, 5/2]) == 8*(1/2)^n + 2 == 4*(1/2)^(n - 1) + 2
    check_eq(
        "nthTerm([6, 4, 3, F(5, 2)])",
        r#"let n = P("n")
8 * pow(1/2, n) + 2"#,
    );
    check_answers(
        "nthTerm([6, 4, 3, F(5, 2)])",
        &[
            r"8\left(\frac{1}{2}\right)^{n} + 2",
            r"4\left(\frac{1}{2}\right)^{n - 1} + 2",
            r"2 + 2^{3 - n}",
            r"\frac{8}{2^{n}} + 2",
        ],
        &[
            r"4\left(\frac{1}{2}\right)^{n} + 2",
            r"8\left(-\frac{1}{2}\right)^{n} + 2",
            r"8\left(\frac{1}{2}\right)^{n} + 3",
            r"\frac{8}{2^{n}} + 2 + 0/n",
        ],
    );

    // examples.txt 498: nthTerm([3, -3, 3, -3]) == -3*(-1)^n == 3*(-1)^(n - 1) == 3*(-1)^(n + 1)
    check_eq(
        "nthTerm([3, -3, 3, -3])",
        r#"let n = P("n")
(-3) * pow(-1, n)"#,
    );
    check_answers(
        "nthTerm([3, -3, 3, -3])",
        &[
            r"-3 \cdot (-1)^{n}",
            r"-3(-1)^{n}",
            r"3(-1)^{n - 1}",
            r"3(-1)^{n + 1}",
            r"-3(-1)^{n + 2}",
        ],
        &[
            r"3(-1)^{n}",
            r"-3(-1)^{n - 1}",
            r"3 \cdot 1^{n}",
            r"3",
            r"-3(-1)^{n} + 0/n",
        ],
    );
}

#[test]
fn positive_rational_bases_group_products_quotients_and_exp_shifts() {
    // Products and quotients across positive rational bases
    check_eq(
        r#"let n = P("n")
pow(2, n).mul(pow(3, n))"#,
        r#"let n = P("n")
pow(6, n)"#,
    );
    check_eq(
        r#"let n = P("n")
pow(3, n.mul(2))"#,
        r#"let n = P("n")
pow(9, n)"#,
    );
    check_eq(
        r#"let n = P("n")
pow(2, n.add(1)).mul(pow(3, n.sub(1)))"#,
        r#"let n = P("n")
(2/3) * pow(6, n)"#,
    );
    check_eq(
        r#"let n = P("n")
1 / pow(2, n)"#,
        r#"let n = P("n")
pow(2, -n)"#,
    );
    check_eq(
        r#"let n = P("n")
pow(1/2, n)"#,
        r#"let n = P("n")
1 / pow(2, n)"#,
    );
    check_eq(
        r#"let n = P("n")
pow(2, n).pow(-1)"#,
        r#"let n = P("n")
pow(2, -n)"#,
    );
    check_eq(
        r#"let n = P("n")
pow(2, n).pow(0)"#,
        "1",
    );
    check_eq(
        r#"let n = P("n")
pow(2, n.add(1000)).div(pow(2, n.add(999)))"#,
        "2",
    );
    check_eq(
        r#"let n = P("n")
1 / (pow(2, n) + 1)"#,
        r#"let n = P("n")
pow(2, -n) / (1 + pow(2, -n))"#,
    );
    check_eq(
        r#"let x = P("x")
exp(x + 2)"#,
        r#"let x = P("x")
E^2 * exp(x)"#,
    );
    check_eq(
        r#"let x = P("x")
exp(x + 1) / exp(x)"#,
        "E",
    );
    check_answers(
        r#"let n = P("n")
let m = P("m")
pow(2, n).mul(pow(2, m))"#,
        &[r"2^{n + m}", r"2^{m} \cdot 2^{n}"],
        &[r"2^{nm}", r"4^{n + m}"],
    );
    check_answers(
        r#"let n = P("n")
pow(2, n.sub(1)).mul(5)"#,
        &[r"5 \cdot 2^{n - 1}", r"\frac{5}{2} \cdot 2^{n}"],
        &[r"5 \cdot 2^{n}", r"10^{n - 1}", r"5 \cdot 2^{n + 1}"],
    );
    check_answers(
        r#"let n = P("n")
pow(2, n)"#,
        &[r"2^{n}"],
        &[r"2^{n + 1/60}", r"2^{n} + 2^{n}/10^{50}", r"3^{n}", r"2^{n + 1} / 2"],
    );
    check_ne(
        r#"let n = P("n")
pow(2, n) + pow(3, n)"#,
        r#"let n = P("n")
pow(5, n)"#,
    );
}

#[test]
fn variable_and_zero_bases_refuse_domain_changing_shifts() {
    // examples.txt 331: x * x^n != x^(n + 1) because x = 0, n = 0 is undefined on LHS
    check_ne(
        r#"let x = P("x")
let n = P("n")
x.mul(pow(x, n))"#,
        r#"let x = P("x")
let n = P("n")
pow(x, n.add(1))"#,
    );
    check_answers(
        r#"let x = P("x")
let n = P("n")
x.mul(pow(x, n))"#,
        &[r"x \cdot x^{n}", r"x^{n} x"],
        &[r"x^{n + 1}", r"x^{n}"],
    );

    // Zero base also loses n = 0 on LHS vs RHS
    check_ne(
        r#"let n = P("n")
0 * pow(0, n)"#,
        r#"let n = P("n")
pow(0, n.add(1))"#,
    );
    check_ne(
        r#"let n = P("n")
pow(0, n)"#,
        "0",
    );
    check_eq(
        r#"let n = P("n")
pow(0, n)"#,
        r#"let n = P("n")
pow(0, n)"#,
    );
}

#[test]
fn negative_bases_allow_only_integer_shifts_and_preserve_domain() {
    // Valid integer shifts on fixed nonzero negative bases
    check_eq(
        r#"let n = P("n")
pow(-2, n.add(1))"#,
        r#"let n = P("n")
(-2) * pow(-2, n)"#,
    );
    check_eq(
        r#"let n = P("n")
pow(-2, n).mul(pow(-2, 3))"#,
        r#"let n = P("n")
pow(-2, n.add(3))"#,
    );
    check_eq(
        r#"let n = P("n")
pow(-3, n.add(2))"#,
        r#"let n = P("n")
9 * pow(-3, n)"#,
    );
    // Two exponents differing by an integer (1) on the same negative base
    check_eq(
        r#"let n = P("n")
pow(-2, n - 1/2)"#,
        r#"let n = P("n")
(-1/2) * pow(-2, n + 1/2)"#,
    );

    // Wrong sign / wrong constant factor on negative bases
    check_ne(
        r#"let n = P("n")
pow(-2, n.add(1))"#,
        r#"let n = P("n")
2 * pow(-2, n)"#,
    );
    check_ne(
        r#"let n = P("n")
pow(-3, n.add(2))"#,
        r#"let n = P("n")
(-9) * pow(-3, n)"#,
    );
    check_ne(
        r#"let n = P("n")
pow(-2, n + 1/2)"#,
        r#"let n = P("n")
pow(-2, n - 1/2)"#,
    );

    // Non-integral shifts on negative bases MUST be refused
    check_ne(
        r#"let n = P("n")
pow(-2, n + 1/2)"#,
        r#"let n = P("n")
sqrt(2) * pow(-2, n)"#,
    );
    check_ne(
        r#"let n = P("n")
pow(-2, n + 1/2)"#,
        r#"let n = P("n")
pow(-2, n)"#,
    );
    check_ne(
        r#"let n = P("n")
pow(-8, n + 1/3)"#,
        r#"let n = P("n")
(-2) * pow(-8, n)"#,
    );
    check_ne(
        r#"let n = P("n")
pow(-1, n + 1/2)"#,
        r#"let n = P("n")
pow(-1, n)"#,
    );
    check_ne(
        r#"let n = P("n")
pow(-1, n + 1/3)"#,
        r#"let n = P("n")
(-1) * pow(-1, n)"#,
    );

    // Unproved rearrangements over negative bases MUST be refused
    check_ne(
        r#"let n = P("n")
pow(-2, n.mul(2))"#,
        r#"let n = P("n")
pow(4, n)"#,
    );
    check_ne(
        r#"let n = P("n")
pow(-1, n.mul(2))"#,
        "1",
    );
    check_ne(
        r#"let n = P("n")
pow(-2, n).mul(pow(-2, n))"#,
        r#"let n = P("n")
pow(4, n)"#,
    );
    check_ne(
        r#"let n = P("n")
pow(-2, n).mul(pow(-3, n))"#,
        r#"let n = P("n")
pow(6, n)"#,
    );
    check_ne(
        r#"let n = P("n")
pow(-2, n.add(1)).div(pow(-2, n))"#,
        "-2",
    );
    check_answers(
        r#"let n = P("n")
let m = P("m")
pow(-2, n).mul(pow(-2, m))"#,
        &[r"(-2)^{n} (-2)^{m}"],
        &[r"(-2)^{n + m}"],
    );
}

#[test]
fn argument_and_denominator_restrictions_are_preserved() {
    // Non-exp factor in denominator stays a hole even when exp factor is stripped
    check_eq(
        r#"let x = P("x")
1 / (x * pow(2, x))"#,
        r#"let x = P("x")
pow(2, -x) / x"#,
    );
    check_ne(
        r#"let x = P("x")
(x * pow(2, x)) / (x * pow(2, x))"#,
        "1",
    );

    // Restrictions inside the exponent argument must never be dropped
    check_ne(
        r#"let x = P("x")
pow(2, 1 / x) / pow(2, 1 / x)"#,
        "1",
    );
    check_ne(
        r#"let x = P("x")
pow(1, 1 / x)"#,
        "1",
    );
    check_ne(
        r#"let n = P("n")
pow(2, n + 1 + 0 / n)"#,
        r#"let n = P("n")
2 * pow(2, n)"#,
    );
    check_ne(
        r#"let n = P("n")
pow(-2, n - 1 + 0 / n)"#,
        r#"let n = P("n")
(-1/2) * pow(-2, n)"#,
    );
    check_eq(
        r#"let n = P("n")
1 / (pow(2, n + 1) - 1)"#,
        r#"let n = P("n")
1 / (2 * pow(2, n) - 1)"#,
    );
    check_ne(
        r#"let n = P("n")
(pow(2, n) - 1) / (pow(2, n) - 1)"#,
        "1",
    );
}

#[test]
fn e_pi_or_a_root_to_a_power_with_a_letter_in_it_is_that_power() {
    // E ^ x went to the polynomial path, which takes whole powers only, and was refused with "Use a small integer
    // exponent", where a JavaScript check writes E.pow(x) or pow(E, x). It is exp(x), by either writing.
    check_eq(r#"E ^ P("x")"#, r#"exp(P("x"))"#);
    check_eq(r#"pow(E, P("x"))"#, r#"exp(P("x"))"#);
    check_eq(r#"E ^ (2 * P("x"))"#, r#"exp(2 * P("x"))"#);
    check_eq(r#"(E ^ P("x")).derivative()"#, r#"exp(P("x"))"#);
    check_answers(r#"E ^ P("x")"#, &["e^x", "e^{x}"], &["e", "x^e", "e^{2x}"]);
    check_answers(r#"(P("x") * E ^ P("x")).derivative()"#, &["e^x + xe^x", "(x + 1)e^x"], &["xe^x", "e^x"]);
    check_answers(r#"(E ^ P("x")).integral(0, 1)"#, &["e - 1"], &["e", "1"]);
    check_answers(r#"(E ^ P("x")).at(0)"#, &["1"], &["e"]);
    // π and a root as the base stay as they are written, and take a value where the letter is given one.
    check_answers(r#"(PI ^ P("x")).at(2)"#, &[r"\pi^2"], &[r"2\pi"]);
    check_answers(r#"(sqrt(2) ^ P("n")).at(4)"#, &["4"], &["8"]);
    check_ne(r#"PI ^ P("x")"#, r#"E ^ P("x")"#);
    // A whole power is still a number, also where it was read from the problem's words.
    check_answers("E ^ 2", &["e^2"], &["2e"]);
    check_answers(r#"E ^ P("2")"#, &["e^2"], &["2e"]);
    check_answers("sqrt(2) ^ 3", &[r"2\sqrt{2}"], &["8"]);
    check_answers("(1 + sqrt(2)) ^ 2", &[r"3 + 2\sqrt{2}"], &["3"]);
}
