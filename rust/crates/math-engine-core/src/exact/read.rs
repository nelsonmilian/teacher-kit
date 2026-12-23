//! Read only the notation in a printed exact key. This never parses a DSL
//! program. No variables, assignments, user functions or arbitrary powers.
//! Products have a single coefficient, and sums cannot leave like terms.
use super::*;

/// A printed fraction must already be reduced. In particular 2π²/2 is
/// an intermediate step. Roots of integers should be rationalized.
fn fraction(a: Exact, b: Exact) -> Option<Exact> {
    // Logs to one base over each other, \frac{\log 5}{\log 3}: what each is divided by, the log of the base, goes.
    if !is_unit(&a.den) && a.den == b.den {
        let one = Exact::rational(Rational::one()).den;
        return fraction(Exact { num: a.num, den: one.clone() }, Exact { num: b.num, den: one });
    }
    if !is_unit(&a.den)
        || !is_unit(&b.den)
        || !b.is_real()
        || b.num.iter().any(|(p, _)| p.powers.iter().any(|(base, _)| matches!(base, Atom::Prime(_))))
    {
        return None;
    }
    let mut gcd = BigInt::from(0);
    let mut common_pi = true;
    for (p, c) in a.num.iter().chain(&b.num) {
        if !c.is_integer() {
            return None;
        }
        gcd = gcd.gcd(c.numer());
        common_pi &= p.powers.iter().any(|(atom, k)| *atom == Atom::Pi && *k >= Rational::one());
    }
    // Nor may the two share a factor that is more than a number: \frac{\pi^2 - 1}{\pi + 1} is π − 1.
    if common_pi || !gcd.is_one() || common_factor(&a.num, &b.num).is_some() {
        return None;
    }
    a.div(&b).ok()
}

struct Reader<'a> {
    text: &'a str,
    left: u16,
    student: bool,
}

impl<'a> Reader<'a> {
    fn take(&mut self, prefix: &str) -> bool {
        self.text = self.text.trim_start();
        if let Some(rest) = self.text.strip_prefix(prefix) {
            self.text = rest;
            true
        } else {
            false
        }
    }

    fn number(&mut self) -> Option<u64> {
        let s = self.text.trim_start();
        let n = s.bytes().take_while(u8::is_ascii_digit).count();
        let v = s[..n].parse().ok()?;
        self.text = &s[n..];
        Some(v)
    }

    fn decimal(&mut self) -> Option<Exact> {
        let s = self.text.trim_start();
        let (whole, rest) = s.split_once('.')?;
        if whole.is_empty() || !whole.bytes().all(|c| c.is_ascii_digit()) {
            return None;
        }
        let digits = rest.bytes().take_while(u8::is_ascii_digit).count();
        if digits == 0 || whole.len() + digits > 19 {
            return None;
        }
        let amount = Rational::parse(&s[..whole.len() + 1 + digits]).ok()?;
        self.text = &rest[digits..];
        Some(Exact::rational(amount))
    }

    fn group(&mut self, depth: u8) -> Option<Exact> {
        let end = if self.take("{") {
            "}"
        } else if self.take("(") {
            ")"
        } else {
            return None;
        };
        let x = self.sum(depth + 1)?;
        self.take(end).then_some(x)
    }

    fn exponent(&mut self) -> Option<i32> {
        for (mark, power) in [('²', 2), ('³', 3)] {
            if let Some(rest) = self.text.strip_prefix(mark) {
                self.text = rest;
                return Some(power);
            }
        }
        if !self.take("^") {
            return Some(1);
        }
        let brace = self.take("{");
        let negative = self.take("-");
        let n = i32::try_from(self.number()?).ok()?;
        // A power of 1 written out is left to drop: e^1.
        if !(2..=64).contains(&n) && !(negative && n == 1) || (brace && !self.take("}")) {
            return None;
        }
        Some(if negative { -n } else { n })
    }

    /// A power of e that is a fraction in lowest terms, e^{-1/2} or e^{\frac{3}{2}}: its top and its bottom, or
    /// nothing read where it is not one.
    fn fraction_exponent(&mut self) -> Option<(i32, u32)> {
        let before = self.text;
        let read = |me: &mut Self| -> Option<(i32, u32)> {
            if !me.take("^") || !me.take("{") {
                return None;
            }
            let negative = me.take("-");
            let (p, q) = if me.take(r"\frac") {
                if !me.take("{") {
                    return None;
                }
                let p = me.number()?;
                if !me.take("}") || !me.take("{") {
                    return None;
                }
                let q = me.number()?;
                me.take("}").then_some((p, q))?
            } else {
                let p = me.number()?;
                if !me.take("/") {
                    return None;
                }
                (p, me.number()?)
            };
            if !me.take("}") || q < 2 || p == 0 || num_integer::Integer::gcd(&p, &q) != 1 {
                return None;
            }
            let p = i32::try_from(p).ok().filter(|p| *p <= 64)?;
            Some((if negative { -p } else { p }, u32::try_from(q).ok().filter(|q| *q <= 64)?))
        };
        let out = read(self);
        if out.is_none() {
            self.text = before;
        }
        out
    }

    fn argument(&mut self, depth: u8) -> Option<Exact> {
        let s = self.text.trim_start();
        if s.starts_with(['{', '(']) {
            return self.group(depth);
        }
        let is_ascii_pi = self.text.trim_start().strip_prefix("pi").is_some_and(|rest| {
            !rest.as_bytes().first().is_some_and(u8::is_ascii_alphabetic)
        });
        if self.take(r"\pi") || self.take("π") || (is_ascii_pi && self.take("pi")) {
            return Some(Exact::atom(Atom::Pi));
        }
        // The base of a log written e, \log_e 3.
        if self.text.trim_start().strip_prefix('e').is_some_and(|rest| !rest.starts_with(|c: char| c.is_ascii_alphabetic())) {
            self.take("e");
            return Some(Exact::e());
        }
        self.decimal().or_else(|| self.number().map(|v| Exact::rational(integer(v))))
    }

    fn radical(&mut self, depth: u8, n: u32) -> Option<Exact> {
        if !(2..=64).contains(&n) {
            return None;
        }
        let arg = self.argument(depth)?;
        let root = arg.root(n).ok()?;
        if arg.num.len() > 1 && root.depth() == 0 {
            return None;
        }
        // Nor a sum with a factor left to take out: √(8 - 4√2) is 2√(2 - √2).
        if arg.num.len() > 1 {
            if let [(_, coefficient)] = root.num.as_slice() {
                if !coefficient.is_one() || !is_unit(&root.den) {
                    return None;
                }
            }
        }
        // One term under a root has nothing whole left to come out of it, no number left below the line, and an
        // index left to reduce: √8, ⁴√4, √(3π²) and √(1/2) are unfinished, as 2√2, √2, π√3 and √2/2 are not.
        // √(2/π) is finished: half a π is left under it.
        if arg.num.len() == 1 {
            let mut index = 1u32;
            for part in [&root.num, &root.den] {
                let [(key, coefficient)] = part.as_slice() else { return None };
                if !coefficient.is_one() {
                    return None;
                }
                for (_, exp) in &key.powers {
                    if exp.abs() >= Rational::one() {
                        return None;
                    }
                    index = index.lcm(&exp.denom().to_u32()?);
                }
            }
            if index != n {
                return None;
            }
        }
        Some(root)
    }

    // A written fractional power, e.g. 2^(1/3) or 2^{\frac{1}{3}}.
    // Deliberately don't evaluate an arbitrary expression in the exponent.
    fn integer_factor(&mut self) -> Option<Exact> {
        if let Some(value) = self.decimal() {
            return Some(value);
        }
        let n = self.number()?;
        let value = Exact::rational(integer(n));
        if !self.take("^") {
            return Some(value);
        }
        let end = if self.take("{") {
            "}"
        } else if self.take("(") {
            ")"
        } else {
            return None;
        };
        let (p, q) = if self.take(r"\frac") {
            self.take("{").then_some(())?;
            let p = self.number()?;
            if !self.take("}") || !self.take("{") {
                return None;
            }
            let q = self.number()?;
            self.take("}").then_some(())?;
            (p, q)
        } else {
            let p = self.number()?;
            self.take("/").then_some(())?;
            (p, self.number()?)
        };
        if !self.take(end) || n < 2 || !(1..=64).contains(&p) || !(2..=64).contains(&q) || p.gcd(&q) != 1 {
            return None;
        }
        let root = value.root(q as u32).ok()?;
        let [(key, _)] = root.num.as_slice() else { return None };
        if key.powers.is_empty() {
            return None;
        }
        root.pow(p as i32).ok()
    }

    fn factor(&mut self, depth: u8) -> Option<Exact> {
        self.left = self.left.checked_sub(1)?;
        if self.text.trim_start().starts_with('(') {
            // JS writes a power of a root of a sum as (∛(a+b))².
            // Lower powers can remain. Whole powers should be expanded.
            let base = self.group(depth)?;
            // A slash, like a TeX fraction, may have a grouped numerator.
            // The term reader still demands a reduced fraction.
            if self.text.trim_start().starts_with('/') {
                return Some(base);
            }
            let n = self.exponent()?;
            let [(p, c)] = base.num.as_slice() else { return None };
            let [(Atom::Radicand(_), k)] = p.powers.as_slice() else { return None };
            if p.imag
                || !is_unit(&base.den)
                || !c.is_one()
                || n < 2
                || k.clone() * Rational::from_i64(n.into()) >= Rational::one()
            {
                return None;
            }
            return base.pow(n).ok();
        }
        if self.take(r"\frac") {
            let a = self.group(depth)?;
            let b = self.group(depth)?;
            return fraction(a, b);
        }
        if self.take(r"\sqrt") || self.take("√") || self.take("sqrt") {
            let n = if self.take("[") {
                let v = self.number()?;
                if !self.take("]") {
                    return None;
                }
                u32::try_from(v).ok()?
            } else {
                2
            };
            return self.radical(depth, n);
        }
        if self.take("∛") {
            return self.radical(depth, 3);
        }
        if self.take("∜") {
            return self.radical(depth, 4);
        }
        let is_ascii_pi = self.text.trim_start().strip_prefix("pi").is_some_and(|rest| {
            !rest.as_bytes().first().is_some_and(u8::is_ascii_alphabetic)
        });
        if self.take(r"\pi") || self.take("π") || (is_ascii_pi && self.take("pi")) {
            let n = self.exponent()?;
            if n < 1 {
                return None;
            }
            return Exact::atom(Atom::Pi).pow(n).ok();
        }
        if self.take("e") {
            if let Some((p, q)) = self.fraction_exponent() {
                return Exact::e().pow(p).ok()?.root(q).ok();
            }
            return Exact::e().pow(self.exponent()?).ok();
        }
        if self.take("i") {
            return Some(Exact::sum(vec![(Product { imag: true, powers: vec![] }, Rational::one())]));
        }
        if self.take(r"\ln") || self.take("ln") {
            let before = self.exponent()?;
            let grouped = self.text.trim_start().starts_with(['{', '(']);
            let arg = self.argument(depth)?;
            let n = if before == 1 && grouped { self.exponent()? } else { before };
            return arg.ln().ok()?.pow(n).ok();
        }
        if self.take(r"\log") || self.take("log") {
            let base = if self.take("_") { self.argument(depth)? } else { Exact::rational(integer(10)) };
            let arg = self.argument(depth)?;
            return arg.ln().ok()?.div(&base.ln().ok()?).ok();
        }
        self.integer_factor()
    }

    fn term(&mut self, depth: u8) -> Option<Exact> {
        let mut x = self.factor(depth)?;
        loop {
            let s = self.text.trim_start();
            if s.is_empty() || s.starts_with(['+', '-', '}', ')']) {
                break;
            }
            if self.take("/") {
                // What stands under a slash is one factor, or a sum in brackets: 1/(π + 1).
                let under = self.text;
                let d = match self.factor(depth) {
                    Some(d) => d,
                    None if under.trim_start().starts_with('(') => {
                        self.text = under;
                        let d = self.group(depth)?;
                        if self.text.trim_start().starts_with('^') {
                            return None;
                        }
                        d
                    }
                    None => return None,
                };
                x = fraction(x, d)?;
                break;
            }
            let had_mul = self.take("·")
                || self.take(r"\cdot")
                || (self.student && (self.take("*") || self.take("×") || self.take(r"\times")));
            if !had_mul && self.text.trim_start().starts_with(|c: char| c.is_ascii_digit()) {
                return None;
            }
            // Allow a rational factor times a simplified parenthesized sum,
            // e.g. 4(\ln 2 + 1) or 6(\sqrt{2} - 1), while still rejecting
            // unsimplified powers, products of sums, or unreduced integer gcds.
            let x_is_rat = x.num.len() == 1
                && x.num[0].0.powers.is_empty()
                && !x.num[0].0.imag
                && x.den.len() == 1
                && x.den[0].0.powers.is_empty()
                && !x.den[0].0.imag
                && !x.is_zero()
                && (!is_unit(&x.num) || !is_unit(&x.den));
            if x_is_rat && self.text.trim_start().starts_with('(') {
                let y = self.group(depth)?;
                if !self.text.trim_start().starts_with('^')
                    && is_unit(&y.den)
                    && y.num.len() >= 2
                {
                    let all_int = y.num.iter().all(|(_, c)| c.is_integer());
                    let common = if all_int {
                        y.num.iter().fold(num_bigint::BigInt::from(0), |g, (_, c)| g.gcd(&c.numer().abs()))
                    } else {
                        num_bigint::BigInt::from(1)
                    };
                    if common == num_bigint::BigInt::from(1) {
                        x = x.mul(&y).ok()?;
                        continue;
                    }
                }
                return None;
            }
            // A log with a stated base is represented by a quotient,
            // even when it is a single factor in the printed key.
            let token = self.text.trim_start();
            let log = token.starts_with(r"\log") || token.starts_with("log");
            // So is a root of a fraction, 5\sqrt{\frac{2}{\pi}}: a fraction after a number is a mixed number,
            // 2\frac{1}{3}, and a fraction under a root is not.
            let root = token.starts_with(r"\sqrt") || token.starts_with('√') || token.starts_with("sqrt");
            let y = self.factor(depth)?;
            // Do not turn ππ, ii or repeated roots into a simplified key.
            if !is_unit(&x.den)
                || (!is_unit(&y.den) && !log && !root)
                || x.is_zero()
                || y.is_zero()
                || is_unit(&x.num)
                || is_unit(&y.num)
                || (x.as_scalar().is_some() && y.as_scalar().is_some())
            {
                return None;
            }
            for (a, _) in &x.num {
                for (b, _) in &y.num {
                    let repeated = a.powers.iter().any(|(key, m)| {
                        b.powers.iter().any(|(k, n)| {
                            k == key
                                || (matches!((key, k), (Atom::Prime(_), Atom::Prime(_)))
                                    && m.denom() == n.denom())
                        })
                    });
                    if (a.imag && b.imag) || repeated {
                        return None;
                    }
                }
            }
            x = x.mul(&y).ok()?;
        }
        Some(x)
    }

    fn sum(&mut self, depth: u8) -> Option<Exact> {
        if depth > 12 {
            return None;
        }
        let negative = self.take("-");
        let mut x = self.term(depth)?;
        if negative {
            x = x.neg();
        }
        let mut terms = vec![x.clone()];
        loop {
            let sub = self.take("-");
            if !sub && !self.take("+") {
                // Logs of plain numbers go together: ln 2 + 2 ln 3 is ln 18.
                return (!Exact::logs_apart(&terms)).then_some(x);
            }
            let mut y = self.term(depth)?;
            if x.is_zero() || y.is_zero() {
                return None;
            }
            if sub {
                y = y.neg();
            }
            terms.push(y.clone());
            let terms = x.num.len() + y.num.len();
            x = x.add(&y).ok()?;
            if x.num.len() < terms {
                return None;
            }
        }
    }
}

pub fn parse_exact(stated: &str) -> Option<Exact> {
    let text = stated.trim();
    let text = text.strip_prefix(r"\(").and_then(|s| s.strip_suffix(r"\)")).unwrap_or(text);
    if text.is_empty() || text.len() > 2048 {
        return None;
    }
    let cleaned = text
        .replace('−', "-")
        .replace(r"\,", " ")
        .replace(r"\left(", "(")
        .replace(r"\right)", ")")
        .replace(r"\dfrac", r"\frac")
        .replace(r"\tfrac", r"\frac");
    let mut reader = Reader { text: &cleaned, left: 96, student: false };
    let got = reader.sum(0)?;
    reader.text.trim().is_empty().then_some(got)
}

pub(crate) fn matches_student(value: &Value, stated: &str) -> bool {
    matches_with(value, stated, true)
}

pub(crate) fn matches(value: &Value, stated: &str) -> bool {
    matches_with(value, stated, false)
}

fn matches_with(value: &Value, stated: &str, student: bool) -> bool {
    let text = stated.trim();
    let text = text.strip_prefix(r"\(").and_then(|s| s.strip_suffix(r"\)")).unwrap_or(text);
    if text == value.to_string() || text == value.format_latex(None).unwrap_or_default() {
        return true;
    }
    // The page expands some half-angle answers to thousands of characters
    // of square roots. Allow more terms only for this restricted notation,
    // with small integers, no arbitrary powers and the same nesting limit.
    let expanded = (384..=12_288).contains(&text.len())
        && matches!(value,Value::Exact(x) if x.depth()>0)
        && text.contains(r"\sqrt")
        && text.matches(r"\frac").count() <= 1
        && text
            .replace(r"\sqrt", "")
            .replace(r"\frac", "")
            .bytes()
            .all(|c| c.is_ascii_digit() || b"{} +-".contains(&c))
        && text.split(|c: char| !c.is_ascii_digit()).all(|d| d.len() <= 6);
    if !expanded && stated.len() > 2048 {
        return false;
    }
    let cleaned = text
        .replace('−', "-")
        .replace(r"\,", " ")
        .replace(r"\left(", "(")
        .replace(r"\right)", ")")
        .replace(r"\dfrac", r"\frac")
        .replace(r"\tfrac", r"\frac");
    let mut reader = Reader { text: &cleaned, left: if expanded { 2304 } else { 96 }, student };
    let Some(got) = reader.sum(0) else {
        return false;
    };
    if !reader.text.trim().is_empty() {
        return false;
    }
    let Ok(expected) = Exact::from_value(value) else {
        return false;
    };
    let Ok(diff) = expected.add(&got.neg()) else {
        return false;
    };
    [false, true].into_iter().all(|i| diff.part(i).sign().is_ok_and(|o| o.is_eq()))
}
