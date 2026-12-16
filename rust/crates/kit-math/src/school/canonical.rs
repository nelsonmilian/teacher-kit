//! Unambiguous grouped rational assignments and compact classroom forms.
//! Each division inside a literal has an unsigned, nonzero denominator.
//! A miss leaves the wider classroom notation to the general parser.
use super::decimal::{eat, head, tail, unsigned, Read};
use super::Sign;

pub struct Literal {
    pub negative: bool,
    pub numerator: u128,
    pub denominator: u128,
}

fn literal(s: &[u8]) -> Read<'_, Literal> {
    let negative = head(s) == b'-';
    let s = if negative { tail(s) } else { s };
    let (numerator, s) = unsigned(s)?;
    let (denominator, s) = unsigned(eat(s, b'/')?)?;
    let s = eat(s, b')')?;
    if denominator == 0 {
        return Err(());
    }
    Ok((
        Literal {
            negative,
            numerator,
            denominator,
        },
        s,
    ))
}

pub enum Op {
    Add,
    AddLeft,
    Sub,
    SubLeft,
    Mul,
    MulLeft,
    Div,
}

pub struct Change {
    pub op: Op,
    pub n: Literal,
}

pub enum Chain {
    X,
    One(Change),
    Two(Change, Change),
}

enum Side {
    Number(Literal),
    Variable(Chain),
}

fn join(left: Side, op: u8, right: Side) -> Result<Side, ()> {
    let (chain, op, n) = match (left, right) {
        (Side::Variable(v), Side::Number(n)) => {
            let action = match op {
                b'+' => Op::Add,
                b'-' => Op::Sub,
                b'*' => Op::Mul,
                b'/' => Op::Div,
                _ => return Err(()),
            };
            (v, action, n)
        }
        (Side::Number(n), Side::Variable(v)) => {
            let action = match op {
                b'+' => Op::AddLeft,
                b'-' => Op::SubLeft,
                b'*' => Op::MulLeft,
                _ => return Err(()),
            };
            (v, action, n)
        }
        _ => return Err(()),
    };
    let change = Change { op, n };
    match chain {
        Chain::X => Ok(Side::Variable(Chain::One(change))),
        Chain::One(first) => Ok(Side::Variable(Chain::Two(first, change))),
        Chain::Two(_, _) => Err(()),
    }
}

fn side(s: &[u8], fuel: u8) -> Read<'_, Side> {
    if head(s) == b'x' {
        return Ok((Side::Variable(Chain::X), tail(s)));
    }
    let s = eat(s, b'(')?;
    if !matches!(head(s), b'(' | b'x') {
        let (n, s) = literal(s)?;
        return Ok((Side::Number(n), s));
    }
    if fuel == 0 {
        return Err(());
    }
    let (lhs, s) = side(s, fuel - 1)?;
    if s.is_empty() {
        return Err(());
    }
    let op = head(s);
    let (rhs, s) = side(tail(s), fuel - 1)?;
    Ok((join(lhs, op, rhs)?, eat(s, b')')?))
}

// Outside a grouped expression, 3 and -2/5 denote single constants. A
// denominator following x/ must be an integer or a grouped fraction, so
// x/2/3 is never mistaken for x/(2/3).
fn scalar(s: &[u8], fractions: bool) -> Read<'_, Literal> {
    let negative = head(s) == b'-';
    let s = if negative { tail(s) } else { s };
    let (numerator, s) = unsigned(s)?;
    let (denominator, s) = if fractions && head(s) == b'/' {
        unsigned(tail(s))?
    } else {
        (1, s)
    };
    if denominator == 0 {
        return Err(());
    }
    Ok((
        Literal {
            negative,
            numerator,
            denominator,
        },
        s,
    ))
}

fn shift(left: Side, s: &[u8]) -> Read<'_, Side> {
    let op = head(s);
    if !matches!(op, b'+' | b'-') {
        return Ok((left, s));
    }
    let (n, s) = scalar(tail(s), true)?;
    Ok((join(left, op, Side::Number(n))?, s))
}

fn leading_x(s: &[u8]) -> Read<'_, Side> {
    let x = Side::Variable(Chain::X);
    if head(s) != b'/' {
        return shift(x, s);
    }
    let s = tail(s);
    let (n, s) = if head(s) == b'(' {
        literal(tail(s))?
    } else {
        scalar(s, false)?
    };
    Ok((join(x, b'/', Side::Number(n))?, s))
}

fn coefficient(n: Literal, s: &[u8]) -> Read<'_, Side> {
    let x = Side::Variable(Chain::X);
    let p = Side::Number(n);
    let c = head(s);
    match c {
        b'x' => shift(join(p, b'*', x)?, tail(s)),
        b'+' | b'-' => Ok((join(p, c, x)?, eat(tail(s), b'x')?)),
        b'(' => {
            let (group, s) = shift(x, eat(tail(s), b'x')?)?;
            Ok((join(p, b'*', group)?, eat(s, b')')?))
        }
        _ => Ok((p, s)),
    }
}

fn operand(s: &[u8]) -> Read<'_, Side> {
    match head(s) {
        b'(' => side(s, 2),
        b'x' => leading_x(tail(s)),
        _ => {
            let (n, s) = scalar(s, true)?;
            coefficient(n, s)
        }
    }
}

fn compare(s: &[u8]) -> Read<'_, Sign> {
    match head(s) {
        b'=' => Ok((Sign::Eq, tail(s))),
        b'<' => {
            let s = tail(s);
            if head(s) == b'=' {
                Ok((Sign::Le, tail(s)))
            } else {
                Ok((Sign::Lt, s))
            }
        }
        b'>' => {
            let s = tail(s);
            if head(s) == b'=' {
                Ok((Sign::Ge, tail(s)))
            } else {
                Ok((Sign::Gt, s))
            }
        }
        _ => Err(()),
    }
}

pub struct Problem {
    pub chain: Chain,
    pub right: bool,
    pub sign: Sign,
    pub constant: Literal,
}

pub enum Parsed {
    Single(Problem),
    Both(Chain, Sign, Chain),
}

pub fn parse(s: &[u8]) -> Result<Parsed, ()> {
    if s.len() > 512 {
        return Err(());
    }
    let (left, s) = operand(s)?;
    let (sign, s) = compare(s)?;
    let (right, s) = operand(s)?;
    if !s.is_empty() {
        return Err(());
    }
    match (left, right) {
        (Side::Variable(chain), Side::Number(constant)) => Ok(Parsed::Single(Problem {
            chain,
            right: false,
            sign,
            constant,
        })),
        (Side::Number(constant), Side::Variable(chain)) => Ok(Parsed::Single(Problem {
            chain,
            right: true,
            sign,
            constant,
        })),
        (Side::Variable(a), Side::Variable(b)) => Ok(Parsed::Both(a, sign, b)),
        _ => Err(()),
    }
}
