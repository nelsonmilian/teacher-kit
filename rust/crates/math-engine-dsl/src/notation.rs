//! Build an unevaluated arithmetic answer and, for numerical operands, retain
//! its exact total for .value(). The answer matcher uses only the written form.
use crate::{
    ast::BinOp,
    eval::{eval_binary, expect_nonneg_u64},
    DslError,
};
use math_engine_core::{Expression, Rational as Q, Structured, Value};
use crate::helpers::bad;
type Result<T> = std::result::Result<T, DslError>;
fn number(q: Q, decimal: bool) -> Result<Expression> {
    let latex = if decimal {
        q.format_decimal()?
    } else {
        Value::Rational(q.clone()).format_latex(None)?
    };
    Ok(Expression {
        text: latex.clone(),
        latex,
        precedence: if q.is_negative() { 2 } else { 4 },
        total: Some(Value::Rational(q)),
        digits: None,
    })
}
fn leaf(x: &Value) -> Result<Expression> {
    match x {
        Value::Structured(item) => {
            if let Structured::Expression { notation } = item.as_ref() {
                return Ok(notation.clone());
            }
        }
        Value::Text(raw) => {
            let name = raw.trim();
            if let Some(c) = math_engine_core::symbols::one(name) {
                return Ok(Expression {
                    text: math_engine_core::symbols::show(c, false),
                    latex: math_engine_core::symbols::show(c, true),
                    precedence: 4,
                    total: None,
                    digits: None,
                });
            }
            if name.len() <= 120
                && name
                    .bytes()
                    .all(|c| c.is_ascii_digit() || matches!(c, b'.' | b'-' | b','))
            {
                return number(Q::parse(name)?, true);
            }
        }
        Value::Rational(q) => return number(q.clone(), false),
        // A polynomial that is a number is that number: Product(P(3), P(1, 2)) is 3(x + 2).
        Value::Poly(p) if p.degree().unwrap_or(0) == 0 => {
            return number(p.coeffs.first().cloned().unwrap_or_else(Q::zero), false)
        }
        Value::Multi(p) if p.degree() == 0 => return number(p.coefficient(""), false),
        Value::Fraction(f) if f.bottom.degree() == 0 => {
            let p = f.as_polynomial()?;
            if p.degree() == 0 {
                return number(p.coefficient(""), false);
            }
            let latex = Value::Multi(p).format_latex(None)?;
            return Ok(Expression {
                text: latex.clone(),
                precedence: holds(&latex),
                latex,
                total: None,
                digits: None,
            });
        }
        v if matches!(v, Value::Poly(_) | Value::Multi(_)) || v.is_number() => {
            let latex = v.format_latex(None)?;
            return Ok(Expression {
                text: latex.clone(),
                precedence: holds(&latex),
                latex,
                total: v.is_number().then(|| v.clone()),
                digits: None,
            });
        }
        _ => {}
    }
    Err(bad(
        "Use numbers, letters, polynomials or arithmetic expressions.",
    ))
}
/// How tightly a value, as its LaTeX writes it, holds together in an operation, on the scale of `pair`: a sum or a
/// difference 1, a term with a sign or with parts side by side 2 (-x, 3x, 2\pi), one part to a power 3 (x^{2}), and one
/// part alone 4 (x, \pi, \sqrt{3}, \frac{\pi}{2}). So x - \sqrt{3} takes no brackets, and \pi times x^{2} is \pi x^{2}.
fn holds(latex: &str) -> u8 {
    let chars: Vec<char> = latex.chars().collect();
    // Where the group opened at i closes, past its closing mark.
    let close = |mut i: usize| {
        let (open, shut) = match chars[i] {
            '(' => ('(', ')'),
            '[' => ('[', ']'),
            _ => ('{', '}'),
        };
        let mut depth = 0;
        while i < chars.len() {
            if chars[i] == open {
                depth += 1;
            } else if chars[i] == shut {
                depth -= 1;
                if depth == 0 {
                    return i + 1;
                }
            }
            i += 1;
        }
        chars.len()
    };
    // A sign in front makes a term of it, -x or -3, unless a sum follows: -3 + 2i is a sum.
    let signed = chars.first() == Some(&'-');
    let (mut parts, mut powered, mut i) = (0, false, usize::from(signed));
    while i < chars.len() {
        let c = chars[i];
        match c {
            '+' | '-' => return 1,
            ' ' => {
                i += 1;
                continue;
            }
            '^' | '_' => {
                powered = c == '^';
                i += 1;
                if i < chars.len() {
                    i = if matches!(chars[i], '{' | '(') { close(i) } else { i + 1 };
                }
                continue;
            }
            '(' | '{' | '[' => i = close(i),
            '\\' => {
                i += 1;
                while i < chars.len() && chars[i].is_ascii_alphabetic() {
                    i += 1;
                }
                // The groups a command takes are part of it: \sqrt[3]{x}, \frac{a}{b}.
                while i < chars.len() && matches!(chars[i], '{' | '[') {
                    i = close(i);
                }
            }
            c if c.is_ascii_digit() || c == '.' => {
                while i < chars.len() && (chars[i].is_ascii_digit() || chars[i] == '.') {
                    i += 1;
                }
            }
            _ => i += 1,
        }
        parts += 1;
        powered = false;
    }
    match (parts, powered) {
        _ if signed => 2,
        (1, false) => 4,
        (1, true) => 3,
        _ => 2,
    }
}
fn pair(name: &str, a: Expression, b: Expression) -> Result<Expression> {
    let (op, mark, prec) = match name {
        "Sum" => (BinOp::Add, "+", 1),
        "Difference" => (BinOp::Sub, "-", 1),
        "Product" => (BinOp::Mul, "×", 2),
        "Quotient" => (BinOp::Div, "÷", 2),
        "Power" => (BinOp::Pow, "^", 3),
        _ => return Err(bad("Unknown operation.")),
    };
    let render = |tex: bool| {
        let wrap = |v: &Expression, right: bool| {
            let s = if tex { &v.latex } else { &v.text };
            // A sign never follows another: x + (-1), 8 - (-3) and x - (-3 + 2i), as a book writes them.
            if v.precedence < prec
                || v.precedence == prec
                    && (op == BinOp::Pow
                        || right && matches!(op, BinOp::Sub | BinOp::Div | BinOp::Mul))
                || right && matches!(op, BinOp::Add | BinOp::Sub) && s.starts_with('-')
            {
                format!("({s})")
            } else {
                s.clone()
            }
        };
        let x = wrap(&a, false);
        if op == BinOp::Pow {
            return format!("{x}^{{{}}}", if tex { &b.latex } else { &b.text });
        }
        // A number before a letter or a bracket is written beside it, as algebra writes 3(x + 2)^2, 6n and \pi x^{2},
        // and so is what has letters in it before a bracket with letters in it, (x - 2)(x + 2), x(x - 1) and
        // 2(x + 1)(x - 1). A
        // product of numbers keeps its sign, 2 × (8 + 7), and so does a fraction, which would read as one number with it.
        let right = wrap(&b, true);
        let bracketed = |s: &str| s.starts_with('(') && s.ends_with(')');
        if op == BinOp::Mul
            && b.total.is_none()
            && (a.total.is_some() && !x.contains(['/', '(', '.', ' '])
                && right.starts_with(|c: char| c == '(' || c.is_alphabetic() || c == '\\')
                || a.total.is_none() && x.ends_with(|c: char| c == ')' || c.is_alphabetic()) && bracketed(&right))
        {
            // A command's name ends where a space is: \pi x, not \pix.
            let command = x.rsplit_once('\\').is_some_and(|(_, name)| !name.is_empty() && name.chars().all(|c| c.is_ascii_alphabetic()));
            let gap = if command && right.starts_with(|c: char| c.is_alphabetic()) { " " } else { "" };
            return format!("{x}{gap}{right}");
        }
        let sign = match (op, tex) {
            (BinOp::Mul, true) => "\\times",
            (BinOp::Div, true) => "\\div",
            _ => mark,
        };
        format!("{x} {sign} {right}")
    };
    let text = render(false);
    let latex = render(true);
    if text.len() > 2048 || latex.len() > 4096 {
        return Err(bad("Written expression too large."));
    }
    let total = match (a.total, b.total) {
        (Some(a), Some(b)) => {
            let v = eval_binary(op, a, b)?;
            if v.size_bits() > math_engine_core::MAX_BITS {
                return Err(bad("Arithmetic result too large."));
            }
            Some(v)
        }
        _ => None,
    };
    Ok(Expression {
        text,
        latex,
        precedence: prec,
        total,
        digits: None,
    })
}
fn join(name: &str, items: Vec<Expression>) -> Result<Expression> {
    let mut iter = items.into_iter();
    let first = iter
        .next()
        .ok_or_else(|| bad("Give a nonempty expression."))?;
    iter.try_fold(first, |a, b| pair(name, a, b))
}
fn expanded(raw: &str, places: bool) -> Result<Expression> {
    let s = raw.trim();
    if s.len() > 96
        || !s
            .bytes()
            .all(|b| b.is_ascii_digit() || matches!(b, b'.' | b','))
        || s.starts_with('.')
        || s.ends_with('.')
        || Q::parse(s)?.is_zero()
    {
        return Err(bad("Use digits for a positive whole number or decimal."));
    }
    let s = s.replace(',', "");
    let expected_q = Q::parse(&s)?;
    let frac_digits = s.find('.').map(|dot| s.len() - dot - 1).unwrap_or(0);
    let units = s.find('.').unwrap_or(s.len()) as i32 - 1;
    let mut items = Vec::new();
    let mut item_totals: Vec<Q> = Vec::new();
    for (i, b) in s.bytes().filter(u8::is_ascii_digit).enumerate() {
        if b == b'0' {
            continue;
        }
        let digit = Q::from_i64((b - b'0').into());
        let place = Q::from_i64(10).pow_i32(units - i as i32)?;
        let item = if places {
            pair("Product", number(digit, false)?, number(place, true)?)?
        } else {
            number(digit * place, true)?
        };
        let Some(Value::Rational(term_q)) = item.total.clone() else {
            panic!("expanded item missing rational total");
        };
        item_totals.push(term_q);
        items.push(item);
    }
    let mut out = join("Sum", items)?;
    // Certify the produced expansion itself: `out.total` must equal `expected_q`, and the
    // base-10 digits reconstructed directly from the produced terms must recompose to `out.total`
    // via `numeration::check_place_value` (plus `check_decimal_rep` for decimals) for every input
    // fitting `u128`, or arbitrary-precision `Ratio` Horner reconstruction above `u128`.
    let Some(Value::Rational(out_q)) = out.total.clone() else {
        panic!("expanded expression missing rational total");
    };
    math_engine_core::certified!(
        math_engine_core::school::fraction::check_same(&out_q.to_ratio(), &expected_q.to_ratio()),
        "expanded total disagrees with parsed input"
    );
    let ten_pow_frac = Q::from_i64(10).pow_i32(frac_digits as i32)?;
    let ten_big = num_bigint::BigInt::from(10u8);
    let mut produced_lsb: Vec<u8> = Vec::new();
    for term_q in &item_totals {
        let scaled_term = term_q.clone() * ten_pow_frac.clone();
        math_engine_core::certified!(
            scaled_term.is_integer() && scaled_term > Q::zero(),
            "expanded term is not a positive base-10 place term"
        );
        let mut n = scaled_term.numer().clone();
        let mut p = 0usize;
        while (&n % &ten_big) == num_bigint::BigInt::from(0u8) {
            n /= &ten_big;
            p += 1;
        }
        let d: u8 = (&n)
            .try_into()
            .ok()
            .filter(|&d: &u8| (1..=9).contains(&d))
            .expect("expanded term must be a single nonzero base-10 digit times a power of 10");
        if produced_lsb.len() <= p {
            produced_lsb.resize(p + 1, 0);
        }
        math_engine_core::certified!(
            produced_lsb[p] == 0,
            "expanded produced duplicate base-10 place index"
        );
        produced_lsb[p] = d;
    }
    let scaled_out = out_q.clone() * ten_pow_frac.clone();
    math_engine_core::certified!(
        scaled_out.is_integer() && scaled_out > Q::zero(),
        "expanded scaled total must be a positive integer"
    );
    if let Ok(val_from_out) = u128::try_from(scaled_out.numer()) {
        math_engine_core::certified!(
            math_engine_core::school::numeration::check_place_value(&produced_lsb, val_from_out),
            "expanded produced digits/total failed proved place_value check"
        );
        if frac_digits > 0 && frac_digits <= 38 {
            math_engine_core::certified!(
                math_engine_core::school::numeration::check_decimal_rep(
                    false,
                    val_from_out,
                    frac_digits as u8,
                    &out_q.to_ratio(),
                ),
                "expanded decimal total failed proved decimal_rep check"
            );
        }
    } else {
        // Above u128 (> 38 significant digits): certify arbitrary-precision base-10 Horner
        // reconstruction from the produced digits directly on proved `Ratio`.
        let ten_r = Q::from_i64(10).to_ratio();
        let mut horner = Q::zero().to_ratio();
        for &d in produced_lsb.iter().rev() {
            horner = horner * ten_r.clone() + Q::from_i64(i64::from(d)).to_ratio();
        }
        math_engine_core::certified!(
            math_engine_core::school::fraction::check_quotient(
                &horner,
                &ten_pow_frac.to_ratio(),
                &out_q.to_ratio(),
            ),
            "large expanded produced digits failed proved Ratio place-value check"
        );
    }
    if !places {
        out.digits = Some(s)
    }
    Ok(out)
}
pub fn method(e: &Expression, name: &str, args: &[Value]) -> Result<Value> {
    match (name, args) {
        (".value", []) => e
            .total
            .clone()
            .ok_or_else(|| bad("A letter needs a value first.")),
        (".places", []) => Ok(Structured::Expression {
            notation: expanded(
                e.digits
                    .as_deref()
                    .ok_or_else(|| bad("Use .places() after expanded."))?,
                true,
            )?,
        }
        .value()),
        _ => Err(bad("Unknown expression method.")),
    }
}
pub fn written(name: &str, vals: &[Value]) -> Result<Value> {
    let notation = match (name, vals) {
        ("expanded", [Value::Text(s)]) => expanded(s, false)?,
        ("expanded", [Value::Rational(q)]) if q.bits() < 512 => {
            expanded(&q.format_decimal()?, false)?
        }
        ("expanded", _) => return Err(bad("Use a positive finite decimal.")),
        ("primePowers", [n]) => {
            let n = expect_nonneg_u64(n)?;
            if n < 2 {
                return Err(bad("Prime factors start at 2."));
            }
            let ps = math_engine_core::prime_factors(n)?;
            let mut i = 0;
            let mut items = Vec::new();
            while i < ps.len() {
                let p = ps[i];
                let mut count = 1;
                while ps.get(i + count) == Some(&p) {
                    count += 1
                }
                let base = number(Q::parse(&p.to_string())?, false)?;
                items.push(if count == 1 {
                    base
                } else {
                    pair("Power", base, number(Q::from_i64(count as i64), false)?)?
                });
                i += count;
            }
            join("Product", items)?
        }
        (".repeated", [Value::List(xs)]) if xs.len() <= 64 => {
            for x in xs {
                if !math_engine_core::is_prime(expect_nonneg_u64(x)?) {
                    return Err(bad("Use a list of primes."));
                }
            }
            join("Product", xs.iter().map(leaf).collect::<Result<_>>()?)?
        }
        (".repeated", _) => return Err(bad("Use .repeated() after primes.")),
        _ => {
            let items = match vals {
                [Value::List(xs)] => xs.as_slice(),
                xs => xs,
            };
            if !(2..=128).contains(&items.len()) {
                return Err(bad("Give between 2 and 128 operands."));
            }
            join(name, items.iter().map(leaf).collect::<Result<_>>()?)?
        }
    };
    if !notation.matches(&notation.text) {
        return Err(bad("Unsupported arithmetic notation."));
    }
    Ok(Structured::Expression { notation }.value())
}

pub fn bounded_sum(sigma: bool, args: &[Value]) -> Result<Value> {
    let var = crate::analysis::named(&args[1])?;
    let whole = args[0].clone();
    let names = crate::formulas::variables(&whole)?;
    if !names.is_empty() && !names.contains(&var) {
        return Err(bad("The named variable must occur in the expression."));
    }
    for x in &args[2..] {
        if !sigma && x.is_real_number() {
            continue;
        }
        let bound = math_engine_core::Sparse::from_value(x)?;
        if bound.degree_in(var) > 0 || (sigma && !bound.integer_coefficients()) {
            return Err(bad(
                "Bounds cannot contain the index. Summation requires integers.",
            ));
        }
    }
    Ok(Structured::Notation {
        sigma,
        var,
        whole,
        lo: args[2].clone(),
        hi: args[3].clone(),
    }
    .value())
}
