//! A bounded expression tree for real functions. It carries the original
//! quotient so substitution, a limit and an integral can treat a hole differently.
use crate::{MathError, Value};
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Function {
    pub op: String,
    pub args: Vec<Value>,
}

impl Function {
    pub fn new(op: &str, args: Vec<Value>) -> Result<Self, MathError> {
        let f = Self {
            op: op.into(),
            args,
        };
        if f.depth() > 32 || f.size_bits() > crate::MAX_BITS || f.nodes() > 256 {
            return Err(MathError::DomainError(
                "Symbolic expression exceeds the work limit.".into(),
            ));
        }
        Ok(f)
    }
    fn depth(&self) -> usize {
        1 + self
            .args
            .iter()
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
        64 + self.args.iter().map(Value::size_bits).max().unwrap_or(0)
    }
    pub fn quotient(&self) -> Option<crate::Quotient> {
        fn letter(f: &Function) -> Option<char> {
            f.args.iter().find_map(|v| match v {
                Value::Poly(p) if p.degree().unwrap_or(0) > 0 => Some(p.var),
                Value::Function(child) => letter(child),
                _ => None,
            })
        }
        let q = crate::Quotient::expression(self, letter(self)?).ok()?;
        (!q.excluded.is_empty()).then_some(q)
    }
    pub fn format(&self) -> String {
        if let Some(q) = self.quotient() {
            return q.format();
        }

        let display = |v: &Value| v.format_latex(None).unwrap_or_else(|_| v.to_string());
        let atom = |v: &Value| {
            let s = display(v);
            let group = match v {
                Value::Poly(p) => p.coeffs.iter().filter(|q| !q.is_zero()).count() > 1,
                Value::Function(f) => matches!(f.op.as_str(), "+" | "-"),
                Value::Multi(p) => p.term_count() > 1,
                Value::Algebraic(f) => f.bottom.degree() == 0 && f.top.written_terms() > 1,
                _ => false,
            };
            if group {
                format!("({s})")
            } else {
                s
            }
        };
        match (self.op.as_str(), self.args.as_slice()) {
            ("neg", [x]) => format!("-{}", atom(x)),
            ("sqrt", [x]) => format!("\\sqrt{{{}}}", display(x)),
            ("abs", [x]) => format!("|{}|", display(x)),
            ("exp", [x]) => format!("e^{{{}}}", display(x)),
            ("log", [x, b]) => format!("\\log_{{{}}}({})", display(b), display(x)),
            (s, [x]) if matches!(s, "asin" | "acos" | "atan") => {
                format!("\\arc{}({})", &s[1..], display(x))
            }
            (op, [x]) => {
                let s = display(x);
                if s.len() == 1 {
                    format!("\\{op} {s}")
                } else if matches!(x, Value::Function(f) if f.op == "abs") {
                    // ln|x|, as a book writes it, and not ln(|x|).
                    format!("\\{op}{s}")
                } else {
                    format!("\\{op}({s})")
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
            ("*", [x, y]) => {
                let a = atom(x);
                let b = atom(y);
                if b.starts_with('-')
                    || (a.ends_with(|c: char| c.is_ascii_digit())
                        && b.starts_with(|c: char| c.is_ascii_digit()))
                {
                    format!("{a}\\cdot ({b})")
                } else if matches!(x,Value::Function(f) if matches!(f.op.as_str(),"sin"|"cos"|"tan"|"sec"|"csc"|"cot"|"ln"))
                    // x beside x^n is x · x^n, not xx^n.
                    || (a.ends_with(|c: char| c.is_alphabetic()) && a.chars().last() == b.chars().next())
                {
                    format!("{a}\\cdot {b}")
                } else {
                    format!("{a}{b}")
                }
            }
            ("/", [x, y]) => format!("\\frac{{{}}}{{{}}}", display(x), display(y)),
            ("^", [x, Value::Rational(q)]) if q.numer() == &1.into() && !q.is_integer() => {
                if q.denom() == &2.into() {
                    format!("\\sqrt{{{}}}", display(x))
                } else {
                    format!("\\sqrt[{}]{{{}}}", q.denom(), display(x))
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
    pub fn matches(&self, text: &str) -> bool {
        if let Some(q) = self.quotient() {
            return q.format() == text.trim() || q.matches(text);
        }

        // What the engine prints is its own key.
        let printed = self.format();
        if !printed.is_empty() && text.trim() == printed {
            return true;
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
