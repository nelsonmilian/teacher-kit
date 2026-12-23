//! Decidable claims over real intervals, integer progressions and complete residue systems.
use crate::classroom::{error, text};
use math_engine_core::{roots, Interval, MathError, Poly, Rational, Sparse, Value};
use num_integer::Integer;
use num_traits::ToPrimitive;
use std::cmp::Ordering;
use std::collections::BTreeSet;

type Result<T> = std::result::Result<T, MathError>;

#[derive(Clone, Default)]
struct Integers {
    low: Option<i64>,
    high: Option<i64>,
    parity: Option<i64>,
}

fn integer(v: &Value) -> Result<i64> {
    crate::helpers::whole_number(v)
        .filter(|n| n.unsigned_abs() <= 9_007_199_254_740_991)
        .ok_or_else(|| error("Expected a whole number in range."))
}
fn bounds(a: &Value, b: &Value) -> Result<(i64, i64)> {
    let (a, b) = (integer(a)?, integer(b)?);
    if b < a || b - a > 200_000 {
        return Err(error(
            "Use increasing integer endpoints at most 200000 apart.",
        ));
    }
    Ok((a, b))
}
#[derive(Clone)]
enum Domain {
    Real(Vec<Interval>),
    Discrete(Integers),
}
fn domain(v: Option<&Value>, default: &str) -> Result<Domain> {
    let s = match v {
        Some(Value::Interval(iv)) => return Ok(Domain::Real(vec![iv.clone()])),
        Some(Value::List(ls) | Value::Tuple(ls)) if ls.len() == 2 => {
            let (a, b) = bounds(&ls[0], &ls[1])?;
            return Ok(Domain::Discrete(Integers {
                low: Some(a),
                high: Some(b),
                parity: None,
            }));
        }
        Some(v) => text(v)?.trim(),
        None => default,
    };
    let mut z = Integers::default();
    let zero = Some(Rational::zero());
    match s {
        "integer" | "integers" => {}
        "whole" | "whole numbers" => z.low = Some(0),
        "counting" | "natural" | "positive integer" | "positive integers" | "natural numbers" => {
            z.low = Some(1)
        }
        "negative integer" | "negative integers" => z.high = Some(-1),
        "even" | "odd" | "even numbers" | "odd numbers" => {
            z.parity = Some(i64::from(s.starts_with("odd")))
        }
        "real" | "reals" | "real numbers" => {
            return Ok(Domain::Real(vec![Interval::new(None, false, None, false)?]))
        }
        "positive" | "nonnegative" => {
            return Ok(Domain::Real(vec![Interval::new(
                zero,
                s == "nonnegative",
                None,
                false,
            )?]))
        }
        "negative" => return Ok(Domain::Real(vec![Interval::new(None, false, zero, false)?])),
        "nonzero" | "nonzero real" | "nonzero reals" | "nonzero real numbers" => {
            return Ok(Domain::Real(vec![
                Interval::new(None, false, zero.clone(), false)?,
                Interval::new(zero, false, None, false)?,
            ]))
        }
        _ => return Err(error("Unknown claim domain.")),
    }
    Ok(Domain::Discrete(z))
}

fn poly(v: &Value, var: char) -> Result<Poly> {
    let p = match v {
        Value::Poly(p) => p.clone(),
        Value::Rational(n) => Poly::constant(var, n.clone()),
        Value::Text(t) => math_engine_core::parse_linear_poly(
            t,
            t.chars().find(char::is_ascii_alphabetic).unwrap_or(var),
        )?,
        _ => return Err(error("Use polynomials with rational coefficients.")),
    };
    if p.degree().unwrap_or(0) > 16 || p.coeffs.iter().any(|v| v.bits() > 128) {
        return Err(error("The polynomial is too large for a claim."));
    }
    Ok(p)
}

/// A claim whose sides are in several letters, as one polynomial: the left side less the right. None for a claim in
/// one letter, which is decided as it always was.
fn in_letters(a: &Value, b: &Value) -> Result<Option<Sparse>> {
    let several = match (a, b) {
        (Value::Multi(_), _) | (_, Value::Multi(_)) => true,
        (Value::Poly(p), Value::Poly(q)) => p.var != q.var && p.degree().unwrap_or(0) > 0 && q.degree().unwrap_or(0) > 0,
        _ => false,
    };
    if !several {
        return Ok(None);
    }
    let side = |v: &Value| Sparse::from_value(v).map_err(|_| error("Use polynomials with rational coefficients."));
    Ok(Some(side(a)?.add(&side(b)?.neg())?))
}

fn relation(op: &Value) -> Result<fn(Ordering) -> bool> {
    Ok(match text(op)?.trim() {
        "=" | "==" => Ordering::is_eq,
        "!=" | "≠" => Ordering::is_ne,
        "<" => Ordering::is_lt,
        ">" => Ordering::is_gt,
        "≤" | "<=" => Ordering::is_le,
        "≥" | ">=" => Ordering::is_ge,
        _ => return Err(error("Unknown relation in claim.")),
    })
}

fn within(d: &Domain, x: &Rational) -> bool {
    match d {
        Domain::Real(ivs) => ivs.iter().any(|iv| iv.contains(x)),
        Domain::Discrete(z) => {
            x.is_integer()
                && x.numer().to_i64().is_some_and(|k| {
                    z.low.is_none_or(|a| k >= a) && z.high.is_none_or(|b| k <= b) && z.parity.is_none_or(|r| k.rem_euclid(2) == r)
                })
        }
    }
}

/// A few numbers of the domain, nearest 0 first, to set letters to: never none, since a domain is never empty.
fn samples(d: &Domain) -> Vec<Rational> {
    let n = Rational::from_i64;
    let mut near: Vec<Rational> = [0, 1, -1, 2, -2, 3, -3].into_iter().map(n).collect();
    if matches!(d, Domain::Real(_)) {
        near.extend([Rational::from_ratio(1, 2), Rational::from_ratio(-1, 2)].into_iter().flatten());
    }
    match d {
        Domain::Real(ivs) => {
            for iv in ivs {
                for end in iv.low.iter().chain(iv.high.iter()) {
                    near.extend([end.clone(), end.clone() + n(1), end.clone() - n(1)]);
                }
                if let (Some(a), Some(b)) = (&iv.low, &iv.high) {
                    near.extend(Rational::from_ratio(1, 2).map(|half| (a.clone() + b.clone()) * half));
                }
            }
        }
        Domain::Discrete(z) => {
            let (low, high) = (z.low.map(n), z.high.map(n));
            for end in low.iter().chain(high.iter()) {
                near.extend([end.clone(), end.clone() + n(1), end.clone() - n(1)]);
            }
            if let (Some(a), Some(b)) = (&low, &high) {
                near.extend(Rational::from_ratio(1, 2).map(|half| (a.clone() + b.clone()) * half));
            }
        }
    }
    let mut out: Vec<Rational> = Vec::new();
    for x in near {
        if within(d, &x) && !out.contains(&x) && out.len() < 4 {
            out.push(x);
        }
    }
    out
}

/// Each term of a polynomial: its power of each letter, in the order of the letters, and its number.
fn each_term(p: &Sparse, letters: &[char], powers: &mut Vec<usize>, out: &mut Vec<(Vec<usize>, Rational)>) {
    match letters.split_first() {
        None => {
            let q = p.coefficient("");
            if !q.is_zero() {
                out.push((powers.clone(), q));
            }
        }
        Some((&x, rest)) => {
            for k in 0..=p.degree_in(x) {
                let part = p.coefficient_in(x, k);
                if part.term_count() > 0 {
                    powers.push(k);
                    each_term(&part, rest, powers, out);
                    powers.pop();
                }
            }
        }
    }
}

/// The signs a polynomial can take on the domain, as its terms show them. Where each term with a letter is at least 0
/// there (each letter to an even power, or a domain of no negative numbers) and has a positive number, the polynomial
/// is at least its constant: above 0 where that is above 0, and 0 or above where it is 0. The same turned over for
/// negative numbers. Otherwise it may take any sign.
fn signs_shown(p: &Sparse, letters: &[char], d: &Domain) -> Vec<Ordering> {
    let no_negatives = match d {
        Domain::Real(ivs) => ivs.iter().all(|iv| iv.low.as_ref().is_some_and(|a| !a.is_negative())),
        Domain::Discrete(z) => z.low.is_some_and(|a| a >= 0),
    };
    let mut terms = Vec::new();
    each_term(p, letters, &mut Vec::new(), &mut terms);
    let constant = terms.iter().find(|(powers, _)| powers.iter().all(|k| *k == 0)).map(|(_, q)| q.cmp(&Rational::zero()));
    let others: Vec<_> = terms.iter().filter(|(powers, _)| powers.iter().any(|k| *k > 0)).collect();
    let kept = others.iter().all(|(powers, _)| no_negatives || powers.iter().all(|k| k % 2 == 0));
    for side in [Ordering::Greater, Ordering::Less] {
        if kept && others.iter().all(|(_, q)| q.cmp(&Rational::zero()) == side) {
            match constant {
                None => return vec![Ordering::Equal, side],
                Some(c) if c == side => return vec![side],
                _ => {}
            }
        }
    }
    vec![Ordering::Less, Ordering::Equal, Ordering::Greater]
}

/// A claim in several letters, decided exactly. Each letter in turn runs over the whole domain with the others set
/// to numbers of it, and the signs the polynomial takes there are found as for one letter: true in one place and false
/// in another is "sometimes". Otherwise "always" or "never" holds only where the terms show every sign the polynomial
/// can take, and the claim is refused where they do not.
fn several_letters(gap: &Sparse, holds: fn(Ordering) -> bool, d: Domain, es: bool) -> Result<Value> {
    let letters: Vec<char> = gap.variables().into_iter().collect();
    let values = samples(&d);
    let (mut yes, mut no) = (false, false);
    for (i, &free) in letters.iter().enumerate() {
        let others: Vec<char> = letters.iter().enumerate().filter(|(j, _)| *j != i).map(|(_, c)| *c).collect();
        let mut at = vec![0usize; others.len()];
        for _ in 0..64 {
            let mut line = gap.clone();
            for (letter, k) in others.iter().zip(&at) {
                line = line.replace_letter(*letter, &Sparse::constant(values[*k].clone()))?;
            }
            let one = poly(&Value::Poly(line.univariate(free)?), free)?;
            for sign in attained(&one, d.clone())? {
                yes |= holds(sign);
                no |= !holds(sign);
            }
            if yes && no {
                return verdict([true, false], es);
            }
            // The next setting of the other letters, until every one is tried.
            let Some(turn) = at.iter().position(|k| k + 1 < values.len()) else { break };
            at[turn] += 1;
            at[..turn].iter_mut().for_each(|k| *k = 0);
        }
    }
    let truths: Vec<bool> = signs_shown(gap, &letters, &d).into_iter().map(holds).collect();
    if truths.iter().all(|t| *t == truths[0]) {
        return verdict(truths, es);
    }
    let names = letters.iter().map(char::to_string).collect::<Vec<_>>().join(" and ");
    Err(error(&format!(
        "In {names}, the claim is {} in every case tried. That proves neither always nor never. In several letters, \
         claim decides those only where the two sides are the same polynomial, or where every term keeps one sign, as in \
         a^2 + b^2 + 1.",
        if yes { "true" } else { "false" }
    )))
}

fn verdict(truths: impl IntoIterator<Item = bool>, es: bool) -> Result<Value> {
    let (mut yes, mut no) = (false, false);
    for b in truths {
        yes |= b;
        no |= !b;
    }
    let i = match (yes, no) {
        (true, false) => 0,
        (true, true) => 1,
        (false, true) => 2,
        _ => return Err(error("Empty domain.")),
    };
    let words = if es {
        ["siempre", "a veces", "nunca"]
    } else {
        ["always", "sometimes", "never"]
    };
    Ok(Value::Verdict(words[i].into()))
}

fn attained(p: &Poly, d: Domain) -> Result<Vec<Ordering>> {
    if p.degree().unwrap_or(0) == 0 {
        return Ok(vec![p.eval(&Rational::zero()).cmp(&Rational::zero())]);
    }
    let z = match d {
        Domain::Real(ivs) => {
            let mut out = Vec::new();
            for iv in ivs {
                for ord in roots::signs(
                    p,
                    iv.low.as_ref(),
                    iv.low_closed,
                    iv.high.as_ref(),
                    iv.high_closed,
                )? {
                    if !out.contains(&ord) {
                        out.push(ord);
                    }
                }
            }
            return Ok(out);
        }
        Domain::Discrete(z) => z,
    };
    // Between successive real roots the sign is constant. Inspect the closest
    // integer of either parity on both sides of each root, and each finite end.
    let row = roots::Sturm::new(p)?;
    let mut near = vec![0];
    near.extend(z.low);
    near.extend(z.high);
    for root in row.rounded(&(-row.bound.clone()), &row.bound, 0)? {
        near.push(
            root.numer()
                .to_i64()
                .filter(|n| n.unsigned_abs() < i64::MAX as u64 - 4)
                .ok_or_else(|| error("Integer root bound too large."))?,
        );
    }
    Ok(near
        .into_iter()
        .flat_map(|n| n - 2..=n + 2)
        .filter(|&k| {
            z.low.is_none_or(|a| k >= a)
                && z.high.is_none_or(|b| k <= b)
                && z.parity.is_none_or(|r| k.rem_euclid(2) == r)
        })
        .map(|n| p.eval(&Rational::from_i64(n)).cmp(&Rational::zero()))
        .collect())
}

fn claim_operand(v: &Value, dom: &Domain) -> Result<(Value, BTreeSet<char>)> {
    let Value::Fraction(f) = v else {
        return Ok((v.clone(), BTreeSet::new()));
    };
    if f.bottom.degree() != 0 {
        return Err(error("Use polynomials with rational coefficients."));
    }
    let mut excl_vars = BTreeSet::new();
    for excl in &f.excluded {
        let vars = excl.variables();
        if vars.len() == 1 {
            let ev = *vars.iter().next().unwrap();
            let e_poly = excl.univariate(ev)?;
            if attained(&e_poly, dom.clone())?.contains(&Ordering::Equal) {
                return Err(error(
                    "The quotient has an excluded point inside the claim domain. Restrict the domain to avoid the hole, or use .quotient(d) for polynomial division.",
                ));
            }
        } else if vars.len() > 1 {
            return Err(error(
                "The quotient has an excluded condition inside the claim domain. Use .quotient(d) for polynomial division.",
            ));
        }
        excl_vars.extend(vars);
    }
    let p = f.as_polynomial()?;
    let reduced = if p.degree() == 0 {
        Value::Rational(p.coefficient(""))
    } else {
        let var = p.variables().into_iter().next().unwrap_or('x');
        p.into_value(var)
    };
    Ok((reduced, excl_vars))
}

fn guard_mixed_domain_vars(excl_vars: &BTreeSet<char>, gap_vars: &BTreeSet<char>) -> Result<()> {
    if excl_vars.is_empty() {
        return Ok(());
    }
    let extra: Vec<String> = gap_vars
        .iter()
        .filter(|v| !excl_vars.contains(v))
        .map(|v| v.to_string())
        .collect();
    if !extra.is_empty() {
        let ex: Vec<String> = excl_vars.iter().map(|v| v.to_string()).collect();
        return Err(error(&format!(
            "A claim takes one domain for every letter, so restricting the domain to avoid the excluded point in {} would also restrict {}. Rewrite the comparison so only {} remains. If the difference of the two sides has no {} left, and .bottom() is 1, compare .top() over \"real\".",
            ex.join(", "),
            extra.join(", "),
            ex.join(", "),
            ex.join(", "),
        )));
    }
    Ok(())
}

/// Whether a positive whole number divides another, decided by the proved division check.
fn divides_whole(by: i64, n: i64) -> Result<bool> {
    let (by, n) = (u128::from(by.unsigned_abs()), u128::from(n.unsigned_abs()));
    Ok(math_engine_core::rational::div_rem_whole(n, by)?.1 == 0)
}

pub fn decide(name: &str, args: &[Value]) -> Result<Value> {
    let (args, es) = match args {
        [args @ .., Value::Text(lang)] if lang == "en" || lang == "es" => (args, lang == "es"),
        _ => (args, false),
    };
    match (name, args) {
        ("claim_divisors", [v, a, b]) => {
            let n = integer(v)?;
            let (a, b) = bounds(a, b)?;
            if a <= 0 {
                return Err(error("Divisors must be positive."));
            }
            let held = (a..=b)
                .map(|k| divides_whole(k, n))
                .collect::<Result<Vec<_>>>()?;
            verdict(held.into_iter(), es)
        }
        ("claim", [a, op, b, rest @ ..]) if rest.len() <= 1 => {
            let dom = domain(rest.first(), "real")?;
            let (a_val, mut excl_vars) = claim_operand(a, &dom)?;
            let (b_val, b_excl) = claim_operand(b, &dom)?;
            excl_vars.extend(b_excl);
            let gap = match in_letters(&a_val, &b_val)? {
                Some(gap) => {
                    let gap_vars: BTreeSet<char> = gap.variables().into_iter().collect();
                    guard_mixed_domain_vars(&excl_vars, &gap_vars)?;
                    if gap_vars.len() > 1 {
                        return several_letters(&gap, relation(op)?, dom, es);
                    }
                    let var = gap_vars.into_iter().next().unwrap_or('x');
                    poly(&Value::Poly(gap.univariate(var)?), var)?
                }
                None => {
                    let mut left = poly(&a_val, 'x')?;
                    let mut right = poly(&b_val, left.var)?;
                    if left.degree().unwrap_or(0) == 0 {
                        left.var = right.var;
                    } else if right.degree().unwrap_or(0) == 0 {
                        right.var = left.var;
                    }
                    let gap = left.sub(&right)?;
                    let gap_vars = if gap.degree().unwrap_or(0) > 0 {
                        BTreeSet::from([gap.var])
                    } else {
                        BTreeSet::new()
                    };
                    guard_mixed_domain_vars(&excl_vars, &gap_vars)?;
                    gap
                }
            };
            let holds = relation(op)?;
            verdict(
                attained(&gap, dom)?
                    .into_iter()
                    .map(holds),
                es,
            )
        }
        ("divides", [by, v, rest @ ..]) if rest.len() <= 1 => {
            let m = integer(by)?;
            if m <= 0 {
                return Err(error("Divisor must be positive."));
            }
            if v.as_rational().is_some() {
                return Ok(Value::Bool(divides_whole(m, integer(v)?)?));
            }
            let p = poly(v, 'x')?;
            let Domain::Discrete(z) = domain(rest.first(), "integer")? else {
                return Err(error("Divisibility needs an integer domain."));
            };
            // m times the LCM of the denominators is a period for the residue
            // of an integer-valued polynomial. Restricting parity doubles the step.
            let step = if z.parity.is_some() { 2 } else { 1 };
            let (start, count) = if let (Some(a), Some(b)) = (z.low, z.high) {
                (a, b - a + 1)
            } else {
                let lcm = p
                    .coeffs
                    .iter()
                    .fold(num_bigint::BigInt::from(1), |l, q| l.lcm(q.denom()));
                let period = lcm
                    .to_i64()
                    .and_then(|l| l.checked_mul(m))
                    .filter(|l| *l <= 200_000)
                    .ok_or_else(|| error("Too many residues to check."))?;
                (z.low.or(z.parity).unwrap_or(0), period)
            };
            let mut tests = Vec::new();
            for i in 0..count {
                let n = if z.high == Some(-1) && z.low.is_none() {
                    -1 - i
                } else {
                    start + i * step
                };
                let q = p.eval(&Rational::from_i64(n));
                if !q.is_integer() {
                    return Err(error("The expression must be integer-valued throughout."));
                }
                tests.push((q.numer() % m) == num_bigint::BigInt::from(0));
            }
            verdict(tests, es)
        }
        _ => Err(error("Wrong arguments for this claim.")),
    }
}
