//! A bounded expression tree for real functions. It carries the original
//! quotient so substitution, a limit and an integral can treat a hole differently.
use crate::{MathError, Value};
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Function {
    pub op: String,
    pub args: Vec<Value>,
    /// Positivity guards carried from differentiated logarithms (`ln(u)` / `log(u, b)`).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub positive: Vec<Value>,
}

impl Function {
    pub fn new(op: &str, args: Vec<Value>) -> Result<Self, MathError> {
        Self::with_positive(op, args, Vec::new())
    }
    pub fn with_positive(
        op: &str,
        args: Vec<Value>,
        positive: Vec<Value>,
    ) -> Result<Self, MathError> {
        let mut deduped = Vec::with_capacity(positive.len());
        for g in positive {
            if !deduped.contains(&g) {
                deduped.push(g);
            }
        }
        let f = Self {
            op: op.into(),
            args,
            positive: deduped,
        };
        if f.depth() > 32 || f.size_bits() > crate::MAX_BITS || f.nodes() > 256 {
            return Err(MathError::DomainError(
                "Symbolic expression exceeds the work limit.".into(),
            ));
        }
        Ok(f)
    }
    pub fn has_positive(&self) -> bool {
        !self.positive.is_empty()
            || self
                .args
                .iter()
                .any(|v| matches!(v, Value::Function(c) if c.has_positive()))
    }
    fn depth(&self) -> usize {
        1 + self
            .args
            .iter()
            .chain(&self.positive)
            .map(|x| {
                if let Value::Function(t) = x {
                    t.depth()
                } else {
                    0
                }
            })
            .max()
            .unwrap_or(0)
    }
    fn nodes(&self) -> usize {
        1 + self
            .args
            .iter()
            .chain(&self.positive)
            .map(|x| {
                if let Value::Function(t) = x {
                    t.nodes()
                } else {
                    1
                }
            })
            .sum::<usize>()
    }
    pub fn size_bits(&self) -> u64 {
        64 + self
            .args
            .iter()
            .chain(&self.positive)
            .map(Value::size_bits)
            .max()
            .unwrap_or(0)
    }
    pub fn quotient(&self) -> Option<crate::Quotient> {
        if self.has_positive() {
            return None;
        }
        self.display_quotient()
    }
    /// Quotient for display formatting only (preserves rational simplification even when `positive` guards exist).
    fn display_quotient(&self) -> Option<crate::Quotient> {
        fn letter(f: &Function) -> Option<char> {
            f.args.iter().find_map(|v| match v {
                Value::Poly(p) if p.degree().unwrap_or(0) > 0 => Some(p.var),
                Value::Function(child) => letter(child),
                _ => None,
            })
        }
        let q = crate::Quotient::expression_raw(self, letter(self)?).ok()?;
        (!q.excluded.is_empty()).then_some(q)
    }
    /// The function written out. It is written as it was built, unless the proof's normal form gives a finished writing
    /// that reads back as the same function on the same domain, and either the built one has something left to do in
    /// it or that one has fewer parts: ln x and not ln x + 1 − 1, |x − 1| and not √(x² − 2x + 1). sin x · cot x has no
    /// value at 0, where cos x has one, so it is written as it was built.
    pub fn format(&self) -> String {
        let built = self.as_built();
        if built.is_empty() || self.display_quotient().is_some() {
            return built;
        }
        let whole = Value::Function(self.clone());
        // A finished printing from the normal form replaces one with something left to do, or with more parts: |x − 1|
        // for √(x² − 2x + 1). It replaces one that reads unfinished too, where it does not: e^{2x} for (e^{x})^{2}, and
        // \frac{\pi}{2\sqrt{x}} for a fraction over a root with a fraction on top.
        let unfinished = crate::expression::reads_unfinished;
        match crate::expression::finished_print(&whole) {
            Some(text)
                if crate::expression::fewer_parts(&text, &built)
                    || !crate::expression::finished_function(&whole, &built, 0)
                    || (unfinished(&built) && !unfinished(&text)) =>
            {
                text
            }
            _ => built,
        }
    }

    /// The function written as it was built, each part in turn.
    fn as_built(&self) -> String {
        if let Some(q) = self.display_quotient() {
            return q.format();
        }

        let display = |v: &Value| match v {
            Value::Function(f) => f.as_built(),
            _ => v.format_latex(None).unwrap_or_else(|_| v.to_string()),
        };
        let atom = |v: &Value| {
            let s = display(v);
            let group = match v {
                Value::Poly(p) => p.coeffs.iter().filter(|q| !q.is_zero()).count() > 1,
                Value::Function(f) => matches!(f.op.as_str(), "+" | "-"),
                Value::Multi(p) => p.term_count() > 1,
                Value::Algebraic(f) => f.bottom.degree() == 0 && f.top.written_terms() > 1,
                _ => false,
            };
            // A number of more than one term, as √2 − 3 or π + 1, is grouped too: (π + 1) sin x and not 1 + π sin x.
            if group || sum_at_top(&s) {
                format!("({s})")
            } else {
                s
            }
        };
        match (self.op.as_str(), self.args.as_slice()) {
            ("identity", [x]) => display(x),
            ("neg", [x]) => format!("-{}", atom(x)),
            ("sqrt", [x]) => root_of_term_tex(x, 2).unwrap_or_else(|| format!("\\sqrt{{{}}}", display(x))),
            ("abs", [x]) => format!("|{}|", display(x)),
            ("exp", [x]) => format!("e^{{{}}}", display(x)),
            ("log", [x, b]) => format!("\\log_{{{}}}({})", display(b), display(x)),
            (s, [x]) if matches!(s, "asin" | "acos" | "atan") => {
                format!("\\arc{}({})", &s[1..], display(x))
            }
            (op, [x]) => {
                let mut s = display(x);
                // The sign of an angle below zero comes out, as a book writes it: sin(−x) is −sin x, and cos(−x) is
                // cos x.
                let mut sign = "";
                if matches!(op, "sin" | "cos" | "tan" | "sec" | "csc" | "cot") && s.starts_with('-') && !sum_at_top(&s) {
                    s.remove(0);
                    sign = if matches!(op, "cos" | "sec") { "" } else { "-" };
                }
                if s.len() == 1 {
                    format!("{sign}\\{op} {s}")
                } else if matches!(x, Value::Function(f) if f.op == "abs") {
                    // ln|x|, as a book writes it, and not ln(|x|).
                    format!("{sign}\\{op}{s}")
                } else {
                    format!("{sign}\\{op}({s})")
                }
            }
            // a + -b is a - b, and a - -b is a + b.
            ("+", [x, y]) => match display(y).strip_prefix('-') {
                Some(rest) => format!("{} - {}", display(x), rest),
                None => format!("{} + {}", display(x), display(y)),
            },
            ("-", [x, y]) => match atom(y).strip_prefix('-') {
                Some(rest) => format!("{} + {}", display(x), rest),
                None => format!("{} - {}", display(x), atom(y)),
            },
            ("*", [_, _]) => {
                // The whole numbers of a product are one number in front, and other numbers stand before the letters:
                // 6 sin 3x cos 3x, and not 2 sin(3x) 3 cos(3x).
                let mut factors = Vec::new();
                self.factors(&mut factors);
                let mut number = crate::Rational::one();
                let (mut constants, mut rest) = (Vec::new(), Vec::new());
                for f in factors {
                    match f {
                        Value::Rational(q) => number = number * q.clone(),
                        Value::Radical(_) | Value::Pi(_) | Value::Exact(_) => constants.push(f),
                        _ => rest.push(f),
                    }
                }
                constants.extend(rest);
                let mut text = String::new();
                let mut last: Option<&Value> = None;
                for f in constants {
                    let mut b = atom(f);
                    // A sign in a factor comes out in front of the product: 3 sin(−x) is −3 sin x.
                    if b.starts_with('-') && !sum_at_top(&b) {
                        b.remove(0);
                        number = -number;
                    }
                    text = match last {
                        None => b,
                        Some(x) => times(x, &text, &b),
                    };
                    last = Some(f);
                }
                if number.is_one() || last.is_none() {
                    if last.is_none() {
                        number.to_string()
                    } else {
                        text
                    }
                } else if number == -crate::Rational::one() {
                    if text.starts_with('-') {
                        format!("-({text})")
                    } else {
                        format!("-{text}")
                    }
                } else {
                    let a = display(&Value::Rational(number.clone()));
                    times(&Value::Rational(number), &a, &text)
                }
            }
            ("/", [x, y]) => format!("\\frac{{{}}}{{{}}}", display(x), display(y)),
            ("^", [x, Value::Rational(q)]) if q.numer() == &1.into() && !q.is_integer() => {
                if let Some(text) = num_traits::ToPrimitive::to_u32(q.denom()).and_then(|n| root_of_term_tex(x, n)) {
                    text
                } else if q.denom() == &2.into() {
                    format!("\\sqrt{{{}}}", display(x))
                } else {
                    format!("\\sqrt[{}]{{{}}}", q.denom(), display(x))
                }
            }
            // A whole power of a sine and its kin goes on the name, as a book writes it: \sin^{3} x, and not (\sin x)^{3}.
            ("^", [Value::Function(f), Value::Rational(q)])
                if q.is_integer() && !q.is_negative() && !q.is_zero()
                    && matches!(f.op.as_str(), "sin" | "cos" | "tan" | "sec" | "csc" | "cot") =>
            {
                let name = format!("\\{}", f.op);
                let text = f.as_built();
                let (sign, call) = match text.strip_prefix('-') {
                    Some(call) => (if num_integer::Integer::is_odd(q.numer()) { "-" } else { "" }, call),
                    None => ("", text.as_str()),
                };
                match call.strip_prefix(&name) {
                    Some(rest) => format!("{sign}{name}^{{{q}}}{rest}"),
                    None => format!("({text})^{{{q}}}"),
                }
            }
            ("^", [x, y]) => {
                let a = display(x);
                let base = if a.len() == 1
                    || matches!(x,Value::Rational(r) if !r.is_negative() && r.is_integer())
                {
                    a
                } else {
                    format!("({a})")
                };
                format!("{base}^{{{}}}", display(y))
            }
            _ => String::new(),
        }
    }
    /// The factors of a product, each product in it taken apart.
    fn factors<'a>(&'a self, out: &mut Vec<&'a Value>) {
        for x in &self.args {
            match x {
                Value::Function(f) if f.op == "*" && f.args.len() == 2 => f.factors(out),
                _ => out.push(x),
            }
        }
    }
    pub fn matches(&self, text: &str) -> bool {
        if let Some(q) = self.quotient() {
            return q.format() == text.trim() || q.matches(text);
        }

        // What the engine prints is its own key, where it reads back as the same function, and so is the same writing
        // with its brackets and braces as a student types them: (\cos x)^2 for \cos^{2} x.
        let printed = self.format();
        if !printed.is_empty() && (text.trim() == printed || crate::expression::same_writing(text, &printed)) {
            return crate::expression::reads_back(&Value::Function(self.clone()), text);
        }
        let principal = match (self.op.as_str(), self.args.as_slice()) {
            ("sqrt", [v]) => Some((v, 2)),
            ("^", [v, Value::Rational(q)]) if q.numer() == &1.into() && !q.is_integer() => {
                u8::try_from(q.denom()).ok().map(|d| (v, d))
            }
            _ => None,
        };
        if let Some((value, n)) = principal {
            if crate::expression::principal_root(value, n, text) {
                return crate::expression::finished_function(&Value::Function(self.clone()), text, 0);
            }
        }
        text.len() <= 4096 && crate::expression::matches_function(&Value::Function(self.clone()), text)
    }
}

/// Whether a printed value is a sum or a difference at its top level, outside every bracket and bar: −3 + √2 is, and
/// −3, \frac{a + b}{2} and |x − 1| are not.
fn sum_at_top(s: &str) -> bool {
    let (mut depth, mut bar) = (0i32, false);
    let mut last = ' ';
    for (at, c) in s.char_indices() {
        match c {
            '{' | '(' | '[' => depth += 1,
            '}' | ')' | ']' => depth -= 1,
            '|' => bar = !bar,
            '+' | '-' if depth == 0 && !bar && at > 0 && !matches!(last, '^' | '_' | '(' | '{') => return true,
            _ => {}
        }
        if !c.is_whitespace() {
            last = c;
        }
    }
    false
}

/// Two factors side by side, a printed as it stands and b after it: a dot between two numbers, before a sign and after
/// a sine or a log, and between x and x^n. Only a sign puts b in brackets: 4 · 5^n needs none.
fn times(x: &Value, a: &str, b: &str) -> String {
    if b.starts_with('-') {
        format!("{a}\\cdot ({b})")
    } else if b.starts_with(|c: char| c.is_ascii_digit())
        || matches!(x, Value::Function(f) if matches!(f.op.as_str(), "sin" | "cos" | "tan" | "sec" | "csc" | "cot" | "ln"))
        // A power of a sine ends in its angle too: \sin^{2} x\cdot x.
        || matches!(x, Value::Function(f) if f.op == "^" && matches!(f.args.first(), Some(Value::Function(g)) if matches!(g.op.as_str(), "sin" | "cos" | "tan" | "sec" | "csc" | "cot")))
        // x beside x^n is x · x^n, not xx^n.
        || (a.ends_with(|c: char| c.is_alphabetic()) && a.chars().last() == b.chars().next())
    {
        format!("{a}\\cdot {b}")
    } else {
        format!("{a}{b}")
    }
}

/// The nth root of one term of letters with what is whole taken out of it, as the proof takes it out (`root_of_term`
/// and an odd root's sign): √(12x³) is 2x√(3x), √(x²) is |x|, √(x³y) is |x|√(xy) and ∛(−16x⁴) is −2x∛(2x). None where
/// nothing comes out, and where a letter would come out whole while something stays under an even root: √(18x⁵y²)
/// has a value where y is 0 and x is below zero, and 3x²|y|√(2x) has none.
fn root_of_term_tex(x: &Value, n: u32) -> Option<String> {
    use num_traits::{Signed, ToPrimitive};
    if !(2..=64).contains(&n) {
        return None;
    }
    let p = crate::Sparse::from_value(x).ok()?;
    let (key, q) = p.single()?;
    if key.is_empty() || !q.is_integer() {
        return None;
    }
    let even = n % 2 == 0;
    let negative = q.is_negative();
    let size = q.numer().abs().to_u64()?;
    let (mut front, mut under) = (1u64, 1u64);
    if size > 1 {
        let mut counts = std::collections::BTreeMap::new();
        for prime in crate::prime_factors(size).ok()? {
            *counts.entry(prime).or_insert(0u32) += 1;
        }
        for (prime, e) in counts {
            front = front.checked_mul(prime.checked_pow(e / n)?)?;
            under = under.checked_mul(prime.checked_pow(e % n)?)?;
        }
    }
    let mut counts = std::collections::BTreeMap::new();
    for c in key.chars() {
        *counts.entry(c).or_insert(0u32) += 1;
    }
    let letters_out = counts.values().any(|&e| e >= n);
    if !letters_out && front == 1 {
        return None;
    }
    let mut plain = crate::Sparse::constant(crate::Rational::one());
    let mut bars = Vec::new();
    let mut inside = crate::Sparse::constant(crate::Rational::from_i64(
        if even && negative { -1i64 } else { 1 } * i64::try_from(under).ok()?,
    ));
    if even {
        let stays = counts.values().any(|&e| e % n > 0) || negative;
        if letters_out && stays && counts.iter().any(|(c, e)| e % n == 0 && !crate::assume::positive(*c)) {
            return None;
        }
    }
    let signed = counts.iter().filter(|(c, e)| *e % 2 == 1 && !crate::assume::positive(**c)).count();
    let together = negative || signed > 1;
    for (&c, &e) in &counts {
        let (up, rest) = (e / n, e % n);
        if up > 0 {
            let open = !even || crate::assume::positive(c) || up % 2 == 0 || (!together && e % 2 == 1);
            if open {
                plain = plain.mul(&crate::Sparse::variable(c).pow(up).ok()?).ok()?;
            } else {
                plain = plain.mul(&crate::Sparse::variable(c).pow(up - 1).ok()?).ok()?;
                bars.push(format!("|{}|", crate::Sparse::variable(c).format(true)));
            }
        }
        if rest > 0 {
            inside = inside.mul(&crate::Sparse::variable(c).pow(rest).ok()?).ok()?;
        }
    }
    let mut text = String::new();
    if !even && negative {
        text.push('-');
    }
    let plain = plain.format(true);
    let root = match inside.format(true).as_str() {
        "1" => String::new(),
        inner if n == 2 => format!("\\sqrt{{{inner}}}"),
        inner => format!("\\sqrt[{n}]{{{inner}}}"),
    };
    if front > 1 {
        text.push_str(&front.to_string());
    }
    if plain != "1" {
        text.push_str(&plain);
    }
    for bar in &bars {
        text.push_str(bar);
    }
    text.push_str(&root);
    if text.is_empty() || text == "-" {
        text.push('1');
    }
    Some(text)
}
