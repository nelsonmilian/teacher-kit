//! Exact rational arithmetic expression reader and evaluator on the kit's own fractions.
//! Parses single-line ASCII expressions with integers, decimals, unary `-`, parentheses,
//! and left-associative `+`, `-`, `*`, `/` at standard precedence.
//! A grammar miss returns `Ok(None)` so the wider DSL runs instead.
//! A recognized expression that divides by zero returns `Err(ZeroDivisor)`.
use super::decimal::{eat, head, tail, Read};
use super::fraction::{from_u128_pair, Ratio, ZeroDivisor};
use super::Scalar;

const MAX_LEN: usize = 256;
const MAX_FUEL: u16 = 256;
const MAX_DIGITS: u8 = 38;

pub enum Expr {
    Lit(u128, u128),
    Neg(Box<Expr>),
    Add(Box<Expr>, Box<Expr>),
    Sub(Box<Expr>, Box<Expr>),
    Mul(Box<Expr>, Box<Expr>),
    Div(Box<Expr>, Box<Expr>),
}

enum Mode {
    Add,
    AddTail(Expr),
    Mul,
    MulTail(Expr),
    Unary,
}

fn is_digit(c: u8) -> bool {
    c >= b'0' && c <= b'9'
}

fn skip_ws(mut s: &[u8]) -> &[u8] {
    while head(s) == b' ' || head(s) == b'\t' || head(s) == b'\r' {
        s = tail(s);
    }
    s
}

fn whole_digits(s: &[u8], acc: u128, count: u8) -> Read<'_, (u128, u8)> {
    let c = head(s);
    if !is_digit(c) {
        return Ok(((acc, count), s));
    }
    if count >= MAX_DIGITS {
        return Err(());
    }
    let Some(tens) = acc.checked_mul(10) else {
        return Err(());
    };
    let Some(next) = tens.checked_add((c - b'0') as u128) else {
        return Err(());
    };
    whole_digits(tail(s), next, count + 1)
}

fn frac_digits(s: &[u8], acc: u128, den: u128, count: u8) -> Read<'_, (u128, u128)> {
    let c = head(s);
    if !is_digit(c) {
        return Ok(((acc, den), s));
    }
    if count >= MAX_DIGITS {
        return Err(());
    }
    let Some(tens) = acc.checked_mul(10) else {
        return Err(());
    };
    let Some(next) = tens.checked_add((c - b'0') as u128) else {
        return Err(());
    };
    let Some(next_den) = den.checked_mul(10) else {
        return Err(());
    };
    frac_digits(tail(s), next, next_den, count + 1)
}

fn read_number(s: &[u8]) -> Read<'_, (u128, u128)> {
    if !is_digit(head(s)) {
        return Err(());
    }
    let ((acc, count), s) = whole_digits(s, 0, 0)?;
    if head(s) == b'.' && is_digit(head(tail(s))) {
        frac_digits(tail(s), acc, 1, count)
    } else {
        Ok(((acc, 1), s))
    }
}

fn read_expr(mode: Mode, s: &[u8], fuel: u16) -> Read<'_, Expr> {
    if fuel == 0 {
        return Err(());
    }
    let next_fuel = fuel - 1;
    let s = skip_ws(s);
    match mode {
        Mode::Add => {
            let (left, s) = read_expr(Mode::Mul, s, next_fuel)?;
            read_expr(Mode::AddTail(left), s, next_fuel)
        }
        Mode::AddTail(left) => {
            let c = head(s);
            if c == b'+' {
                let (right, s) = read_expr(Mode::Mul, tail(s), next_fuel)?;
                read_expr(
                    Mode::AddTail(Expr::Add(Box::new(left), Box::new(right))),
                    s,
                    next_fuel,
                )
            } else if c == b'-' {
                let (right, s) = read_expr(Mode::Mul, tail(s), next_fuel)?;
                read_expr(
                    Mode::AddTail(Expr::Sub(Box::new(left), Box::new(right))),
                    s,
                    next_fuel,
                )
            } else {
                Ok((left, s))
            }
        }
        Mode::Mul => {
            let (left, s) = read_expr(Mode::Unary, s, next_fuel)?;
            read_expr(Mode::MulTail(left), s, next_fuel)
        }
        Mode::MulTail(left) => {
            let c = head(s);
            if c == b'*' {
                let (right, s) = read_expr(Mode::Unary, tail(s), next_fuel)?;
                read_expr(
                    Mode::MulTail(Expr::Mul(Box::new(left), Box::new(right))),
                    s,
                    next_fuel,
                )
            } else if c == b'/' {
                let (right, s) = read_expr(Mode::Unary, tail(s), next_fuel)?;
                read_expr(
                    Mode::MulTail(Expr::Div(Box::new(left), Box::new(right))),
                    s,
                    next_fuel,
                )
            } else {
                Ok((left, s))
            }
        }
        Mode::Unary => {
            let c = head(s);
            if c == b'-' {
                let (inner, s) = read_expr(Mode::Unary, tail(s), next_fuel)?;
                Ok((Expr::Neg(Box::new(inner)), s))
            } else if c == b'(' {
                let (inner, s) = read_expr(Mode::Add, tail(s), next_fuel)?;
                let s = eat(skip_ws(s), b')')?;
                Ok((inner, s))
            } else {
                let ((num, den), s) = read_number(s)?;
                Ok((Expr::Lit(num, den), s))
            }
        }
    }
}

pub fn parse(input: &[u8]) -> Result<Expr, ()> {
    if input.len() > MAX_LEN {
        return Err(());
    }
    let (expr, rest) = read_expr(Mode::Add, input, MAX_FUEL)?;
    let rest = skip_ws(rest);
    if !rest.is_empty() {
        return Err(());
    }
    Ok(expr)
}

pub fn eval(expr: Expr) -> Result<Ratio, ZeroDivisor> {
    match expr {
        Expr::Lit(num, den) => Ok(from_u128_pair(num, den)),
        Expr::Neg(inner) => Ok(-eval(*inner)?),
        Expr::Add(left, right) => Ok(eval(*left)? + eval(*right)?),
        Expr::Sub(left, right) => Ok(eval(*left)? - eval(*right)?),
        Expr::Mul(left, right) => Ok(eval(*left)? * eval(*right)?),
        Expr::Div(left, right) => eval(*left)?.quotient(eval(*right)?),
    }
}

/// Public entry point for pure rational arithmetic expressions on the kit's own fractions.
/// `Ok(None)` = grammar miss (caller falls back to the wider DSL).
/// `Err(ZeroDivisor)` = valid expression with division by zero.
/// `Ok(Some(value))` = exact value computed on `Ratio`.
pub fn eval_fractions(input: &[u8]) -> Result<Option<Ratio>, ZeroDivisor> {
    let Ok(expr) = parse(input) else {
        return Ok(None);
    };
    Ok(Some(eval(expr)?))
}

#[cfg(test)]
mod tests;
