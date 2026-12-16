//! Exact real solutions of square and cube equations. Kept dependency-free
//! so the verification runner can translate this production source directly.
use super::decimal::{eat, head, tail, unsigned, Read};

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Degree {
    Square,
    Cube,
}

pub enum Magnitude {
    Integer(u64),
    Radical(u64),
}

pub enum Roots {
    Zero,
    Pair(Magnitude),
    One(bool, Magnitude),
}

impl Degree {
    fn power(self, k: u64) -> u64 {
        match self {
            Self::Square => k * k,
            Self::Cube => k * k * k,
        }
    }

    // Removing one bit from the root removes two or three bits from n.
    // On the way back, the floor can only be twice the shorter root or
    // one more. A u32 radicand needs at most 16 of these decisions.
    fn floor(self, n: u64) -> u64 {
        if n == 0 {
            return 0;
        }
        let even = 2 * self.floor(n / self.power(2));
        let odd = even + 1;
        if self.power(odd) <= n {
            odd
        } else {
            even
        }
    }

    /// The boolean is a minus sign on the right-hand side. A negative
    /// nonzero square target is outside the whole-number assignment.
    pub fn solve(self, negative: bool, magnitude: u32) -> Option<Roots> {
        if magnitude == 0 {
            return Some(Roots::Zero);
        }
        if negative && matches!(self, Self::Square) {
            return None;
        }
        let n = magnitude as u64;
        let root = self.floor(n);
        let answer = if self.power(root) == n {
            Magnitude::Integer(root)
        } else {
            Magnitude::Radical(n)
        };
        Some(match self {
            Self::Square => Roots::Pair(answer),
            Self::Cube => Roots::One(negative, answer),
        })
    }
}

pub struct Equation {
    pub variable: u8,
    pub degree: Degree,
    pub negative: bool,
    pub magnitude: u32,
    pub variable_on_right: bool,
}

fn letter(c: u8) -> bool {
    (b'a' <= c && c <= b'z') || (b'A' <= c && c <= b'Z')
}

fn power(s: &[u8]) -> Read<'_, (u8, Degree)> {
    let variable = head(s);
    if !letter(variable) {
        return Err(());
    }
    let s = eat(tail(s), b'^')?;
    let d = match head(s) {
        b'2' => Degree::Square,
        b'3' => Degree::Cube,
        _ => return Err(()),
    };
    Ok(((variable, d), tail(s)))
}

fn integer(s: &[u8]) -> Read<'_, (bool, u32)> {
    let negative = head(s) == b'-';
    let s = if negative { tail(s) } else { s };
    let (n, s) = unsigned(s)?;
    if n > u32::MAX as u128 {
        return Err(());
    }
    Ok(((negative, n as u32), s))
}

/// Read the entire compact assignment. Wider spellings are handled in power.rs.
pub fn parse(s: &[u8]) -> Result<Equation, ()> {
    if s.len() > 128 {
        return Err(());
    }
    let variable_on_right = !letter(head(s));
    let ((variable, degree), (negative, magnitude), rest) = if variable_on_right {
        let (n, s) = integer(s)?;
        let (p, s) = power(eat(s, b'=')?)?;
        (p, n, s)
    } else {
        let (p, s) = power(s)?;
        let (n, s) = integer(eat(s, b'=')?)?;
        (p, n, s)
    };
    if !rest.is_empty() {
        return Err(());
    }
    Ok(Equation {
        variable,
        degree,
        negative,
        magnitude,
        variable_on_right,
    })
}

impl Equation {
    pub fn roots(&self) -> Option<Roots> {
        self.degree.solve(self.negative, self.magnitude)
    }
}

/// Keep a recognized, out-of-domain target separate from a grammar miss.
pub fn solve(input: &[u8]) -> Result<(Equation, Option<Roots>), ()> {
    let equation = parse(input)?;
    let roots = equation.roots();
    Ok((equation, roots))
}
