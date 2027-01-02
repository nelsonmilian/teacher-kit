//! Adapt one line of textbook notation to the DSL tokens. No rewriting of
//! programs, quoted strings, names or comments. Precedence stays in Parser.
use super::{expr_depth, DslError, Expr, Lexer, Parser, Rational, Token};
use Token::*;

fn syntax(message: &str) -> DslError {
    DslError::Parse(message.into())
}

const SUPERSCRIPT: &str = "⁰¹²³⁴⁵⁶⁷⁸⁹";

fn tokens(src: &str) -> Result<Vec<Token>, DslError> {
    if src.len() > 2048 {
        return Err(syntax("Use at most 2048 bytes in a math line."));
    }
    if src.contains(['#', ';', '\n', '\r', '"', '\'']) || src.contains("//") {
        return Err(syntax("Use just one math expression without comments or code."));
    }
    // Normalize the minus in scientific notation before lexing the number.
    let src = src.replace('−', "-");
    let mut rest = src.as_str();
    let mut raw = Vec::new();
    while !rest.is_empty() {
        let len = rest.bytes().take_while(|b| b.is_ascii() && *b != b'/').count();
        if len > 0 {
            raw.extend(Lexer::new(&rest[..len]).tokenize()?);
            raw.pop(); // only the whole line ends with Eof
            rest = &rest[len..];
            continue;
        }
        let before = &src[..src.len() - rest.len()];
        let c = rest.chars().next().unwrap();
        rest = &rest[c.len_utf8()..];
        let token = match c {
            '×' | '·' => Star,
            '÷' | '√' => Glyph(c),
            // Only a compact n/d can be the fraction in a mixed number
            // or the operand of ÷. Other slashes keep DSL precedence.
            '/' if before.as_bytes().last().is_some_and(u8::is_ascii_digit)
                && rest.as_bytes().first().is_some_and(u8::is_ascii_digit) => Glyph('/'),
            '/' => Slash,
            '≤' => Le,
            '≥' => Ge,
            'π' => Ident("PI".into()),
            '\u{a0}' | '\u{2009}' | '\u{202f}' => continue,
            c if SUPERSCRIPT.contains(c) => {
                if before.ends_with(char::is_whitespace) || !matches!(raw.last(), Some(Number(_) | Ident(_) | RParen)) {
                    return Err(syntax("Attach the superscript to its base."));
                }
                let mut power = String::new();
                rest = &src[before.len()..];
                while let Some(d) = rest.chars().next() {
                    let Some(n) = SUPERSCRIPT.chars().position(|ch| ch == d) else { break };
                    power.push(char::from(b'0' + n as u8));
                    rest = &rest[d.len_utf8()..];
                }
                raw.push(Glyph('^'));
                Number(power)
            }
            '½' | '¼' | '¾' | '⅐'..='⅞' => Number(c.to_string()),
            _ => return Err(DslError::Parse(format!("Unrecognized math sign {c:?}."))),
        };
        raw.push(token);
    }
    if raw.len() > 256 {
        return Err(syntax("Use at most 256 tokens in a math line."));
    }
    Ok(raw)
}

fn digits(s: &str) -> bool {
    s.bytes().all(|b| b.is_ascii_digit())
}

fn needs_group(next: Option<&Token>) -> bool {
    matches!(next, Some(Ident(_) | LParen | Number(_) | Caret | Slash | Glyph('^' | '√' | '/')))
}

// The sign stays outside this atom so -1 1/2 means -(1 + 1/2). The general
// rational reader allows improper remainders, which are ambiguous here.
fn mixed(raw: &[Token]) -> Result<Option<(Token, usize)>, DslError> {
    let [Number(w), Number(n), tail @ ..] = raw else { return Ok(None) };
    let error = || syntax("Write a positive whole part and a proper nonzero fraction, as 2 1/3.");
    if !digits(w) || Rational::parse(w)?.is_zero() {
        return Err(error());
    }
    let (text, used) = if !n.is_ascii() {
        (format!("{w}{n}"), 2)
    } else {
        let [Glyph('/'), Number(d), ..] = tail else { return Err(error()) };
        if !digits(n) || !digits(d) {
            return Err(error());
        }
        let top = Rational::parse(n)?;
        if top.is_zero() || top >= Rational::parse(d)? {
            return Err(error());
        }
        (format!("{w} {n}/{d}"), 4)
    };
    if needs_group(raw.get(used)) {
        return Err(syntax("Group the mixed number in parentheses before continuing."));
    }
    Ok(Some((Number(text), used)))
}

fn natural_tokens(src: &str) -> Result<Vec<Token>, DslError> {
    let mut raw = tokens(src)?;
    // Accept braces only around a pair of explicit equations in solve.
    if let [Ident(f), LParen, LBrace, rows @ .., RBrace, RParen] = raw.as_slice() {
        if f == "solve" && rows.iter().filter(|t| matches!(t, Eq | EqEq)).count() == 2 {
            let end = raw.len() - 2;
            raw[2] = LBracket;
            raw[end] = RBracket;
        }
    }
    let mut rest = raw.as_slice();
    let mut out = Vec::new();
    while let Some((token, tail)) = rest.split_first() {
        let before = &raw[..raw.len() - rest.len()];
        if matches!(token, Ident(name) if name == "and") {
            out.push(AndAnd);
            rest = tail;
            continue;
        }
        let last = out.last();
        let adjacent = match (last, token) {
            (Some(Number(_) | RParen), Ident(_) | LParen | Glyph('√')) => true,
            (Some(Ident(a)), Ident(b)) => a == "PI" || b == "PI" || b == "pi",
            (Some(Ident(a)), LParen) => a == "PI",
            _ => false,
        };
        if adjacent {
            if matches!(before, [.., Caret, Number(_)] | [.., Caret, Minus, Number(_)]) {
                return Err(syntax("Group the power or the exponent before multiplying."));
            }
            out.push(Juxtapose);
        }
        let preceding = before.iter().rev().find(|t| !matches!(t, Minus));
        if let Some((value, used)) = mixed(rest)? {
            if matches!(preceding, Some(Slash | Caret | Glyph('^' | '/'))) {
                return Err(syntax("Use parentheses around a mixed denominator or exponent."));
            }
            out.push(value);
            rest = &rest[used..];
            continue;
        }
        if let (Some(Glyph('÷')), [Number(n), slash @ (Glyph('/') | Slash), Number(d), after @ ..]) = (preceding, rest) {
            if *slash == Slash || !digits(n) || !digits(d) || needs_group(after.first()) {
                return Err(syntax("Group the divisor explicitly, as 2 ÷ (1/2)."));
            }
            out.push(Number(format!("{n}/{d}")));
            rest = after;
            continue;
        }
        match token {
            Eq => out.push(EqEq),
            Glyph('÷' | '/') => out.push(Slash),
            Glyph('^') => out.push(Caret),
            Ident(name) if name == "pi" => out.push(Ident("PI".into())),
            Glyph('√') => {
                out.push(Ident("sqrt".into()));
                if let [arg, after @ ..] = tail {
                    let radicand = match arg {
                        Number(_) => Some(arg.clone()),
                        Ident(pi) if pi == "PI" || pi == "pi" => Some(Ident("PI".into())),
                        _ => None,
                    };
                    if let Some(n) = radicand {
                        if needs_group(after.first()) {
                            return Err(syntax("Group the radicand explicitly, as √(2x) or √(2)*x."));
                        }
                        out.extend([LParen, n, RParen]);
                        rest = after;
                        continue;
                    }
                }
                if !matches!(tail.first(), Some(LParen)) {
                    return Err(syntax("Give √ a number or a parenthesized expression."));
                }
            }
            Comma if matches!(tail.first(), Some(RParen | RBracket)) => return Err(syntax("Missing argument.")),
            Ident(_) | Number(_) | Plus | Minus | Star | Slash | Caret | EqEq | Lt | Le | Gt | Ge
            | LParen | RParen | LBracket | RBracket | Comma => out.push(token.clone()),
            _ => return Err(syntax("Expected a number, variable or math operation.")),
        }
        rest = tail;
    }
    out.push(Eof);
    Ok(out)
}

fn bounded(expr: Expr) -> Result<Expr, DslError> {
    if expr_depth(&expr) > 32 {
        return Err(syntax("Use at most 32 levels in a math expression."));
    }
    Ok(expr)
}

pub(crate) fn parse_math(src: &str) -> Result<Expr, DslError> {
    let mut parser = Parser::new(natural_tokens(src)?);
    let expr = bounded(parser.parse_expr()?)?;
    parser.expect(&Eof)?;
    Ok(expr)
}

/// Keep every top-level equality side in the proposed line. In particular,
/// don't associate a=b=c as (a=b)=c, or skip an empty side or a bad suffix.
pub(crate) fn parse_step(src: &str) -> Result<Vec<Expr>, DslError> {
    let tokens = natural_tokens(src)?;
    let equality = tokens.contains(&EqEq);
    let mut parser = Parser::new(tokens);
    let mut sides = Vec::new();
    if equality {
        sides.push(bounded(parser.parse_add()?)?);
        while parser.peek() == &EqEq {
            parser.bump();
            sides.push(bounded(parser.parse_add()?)?);
        }
    } else {
        sides.push(bounded(parser.parse_expr()?)?);
    }
    parser.expect(&Eof)?;
    Ok(sides)
}
