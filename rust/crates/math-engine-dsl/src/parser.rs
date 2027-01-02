use math_engine_core::Rational;

use crate::ast::{BinOp, Expr, Pattern, Program, Stmt, UnaryOp};
use crate::DslError;

#[derive(Clone, Debug, PartialEq, Eq)]
enum Token {
    Let,
    If,
    Else,
    True,
    False,
    Ident(String),
    Number(String),
    Str(String),
    Plus,
    Minus,
    Star,
    Slash,
    Caret,
    Eq,
    EqEq,
    Ne,
    Lt,
    Le,
    Gt,
    Ge,
    AndAnd,
    OrOr,
    Bang,
    LParen,
    RParen,
    LBracket,
    RBracket,
    LBrace,
    RBrace,
    Comma,
    Dot,
    Semi,
    Newline,
    Eof,
}

struct Lexer<'a> {
    bytes: &'a [u8],
    pos: usize,
}

impl<'a> Lexer<'a> {
    fn new(src: &'a str) -> Self {
        Self {
            bytes: src.as_bytes(),
            pos: 0,
        }
    }

    fn peek(&self) -> Option<u8> {
        self.bytes.get(self.pos).copied()
    }

    fn peek_next(&self) -> Option<u8> {
        self.bytes.get(self.pos + 1).copied()
    }

    fn bump(&mut self) -> Option<u8> {
        let b = self.peek()?;
        self.pos += 1;
        Some(b)
    }

    fn tokenize(mut self) -> Result<Vec<Token>, DslError> {
        let mut out = Vec::new();
        // A line goes on inside ( ) and [ ], and after a token that cannot end it, such as + or a comma: a long formula
        // may be broken over lines there. Anywhere else a new line ends the statement.
        let mut depth: usize = 0;
        fn end_line(out: &mut Vec<Token>, depth: usize) {
            let open = matches!(
                out.last(),
                None | Some(
                    Token::Plus
                        | Token::Minus
                        | Token::Star
                        | Token::Slash
                        | Token::Caret
                        | Token::Eq
                        | Token::EqEq
                        | Token::Ne
                        | Token::Lt
                        | Token::Le
                        | Token::Gt
                        | Token::Ge
                        | Token::AndAnd
                        | Token::OrOr
                        | Token::Bang
                        | Token::Comma
                        | Token::Dot
                        | Token::LParen
                        | Token::LBracket
                        | Token::LBrace
                        | Token::Newline
                        | Token::Semi
                )
            );
            if depth == 0 && !open {
                out.push(Token::Newline);
            }
        }
        while let Some(b) = self.peek() {
            match b {
                b' ' | b'\t' | b'\r' => {
                    self.bump();
                }
                b'\n' => {
                    self.bump();
                    end_line(&mut out, depth);
                }
                b'#' => {
                    while let Some(c) = self.bump() {
                        if c == b'\n' {
                            end_line(&mut out, depth);
                            break;
                        }
                    }
                }
                b'/' if self.peek_next() == Some(b'/') => {
                    let after_value = matches!(
                        out.last(),
                        Some(
                            Token::Number(_)
                                | Token::Ident(_)
                                | Token::RParen
                                | Token::RBracket
                                | Token::RBrace
                        )
                    );
                    let rest_end = self.bytes[self.pos + 2..]
                        .iter()
                        .position(|&c| c == b'\n')
                        .map(|i| self.pos + 2 + i)
                        .unwrap_or(self.bytes.len());
                    let rest = std::str::from_utf8(&self.bytes[self.pos + 2..rest_end]).unwrap_or("");
                    if after_value && (depth > 0 || looks_like_divisor(rest)) {
                        return Err(DslError::Parse(
                            "// is not integer division in this language: use floor(a / b) for integer division (as floor(7 / 2)), or # for a comment".into(),
                        ));
                    }
                    while let Some(c) = self.bump() {
                        if c == b'\n' {
                            end_line(&mut out, depth);
                            break;
                        }
                    }
                }
                b'+' => {
                    self.bump();
                    out.push(Token::Plus);
                }
                b'-' => {
                    self.bump();
                    out.push(Token::Minus);
                }
                b'*' => {
                    self.bump();
                    out.push(Token::Star);
                }
                b'/' => {
                    self.bump();
                    out.push(Token::Slash);
                }
                b'^' => {
                    self.bump();
                    out.push(Token::Caret);
                }
                b'(' => {
                    self.bump();
                    depth += 1;
                    out.push(Token::LParen);
                }
                b')' => {
                    self.bump();
                    depth = depth.saturating_sub(1);
                    out.push(Token::RParen);
                }
                b'[' => {
                    self.bump();
                    depth += 1;
                    out.push(Token::LBracket);
                }
                b']' => {
                    self.bump();
                    depth = depth.saturating_sub(1);
                    out.push(Token::RBracket);
                }
                b'{' => {
                    self.bump();
                    out.push(Token::LBrace);
                }
                b'}' => {
                    self.bump();
                    out.push(Token::RBrace);
                }
                b',' => {
                    self.bump();
                    out.push(Token::Comma);
                }
                b'.' => {
                    self.bump();
                    out.push(Token::Dot);
                }
                b';' => {
                    self.bump();
                    out.push(Token::Semi);
                }
                b'=' => {
                    self.bump();
                    if self.peek() == Some(b'=') {
                        self.bump();
                        out.push(Token::EqEq);
                    } else {
                        out.push(Token::Eq);
                    }
                }
                b'!' => {
                    self.bump();
                    if self.peek() == Some(b'=') {
                        self.bump();
                        out.push(Token::Ne);
                    } else {
                        out.push(Token::Bang);
                    }
                }
                b'<' => {
                    self.bump();
                    if self.peek() == Some(b'=') {
                        self.bump();
                        out.push(Token::Le);
                    } else {
                        out.push(Token::Lt);
                    }
                }
                b'>' => {
                    self.bump();
                    if self.peek() == Some(b'=') {
                        self.bump();
                        out.push(Token::Ge);
                    } else {
                        out.push(Token::Gt);
                    }
                }
                b'&' if self.peek_next() == Some(b'&') => {
                    self.bump();
                    self.bump();
                    out.push(Token::AndAnd);
                }
                b'|' if self.peek_next() == Some(b'|') => {
                    self.bump();
                    self.bump();
                    out.push(Token::OrOr);
                }
                b'"' | b'\'' => {
                    let quote = self.bump().unwrap();
                    let mut s: Vec<u8> = Vec::new();
                    let mut closed = false;
                    while let Some(c) = self.bump() {
                        if c == quote {
                            closed = true;
                            break;
                        }
                        if c == b'\\' {
                            let esc = self.bump().ok_or_else(|| {
                                DslError::Parse("unterminated string escape".into())
                            })?;
                            match esc {
                                b'\\' | b'"' | b'\'' => s.push(esc),
                                _ => return Err(unknown_escape(&self.bytes[self.pos - 1..])),
                            }
                        } else {
                            s.push(c);
                        }
                    }
                    if !closed {
                        return Err(DslError::Parse("unterminated string literal".into()));
                    }
                    // The source is a &str, so the bytes between two ASCII quotes are whole UTF-8 characters.
                    let text = String::from_utf8(s)
                        .map_err(|_| DslError::Parse("a string is not valid UTF-8".into()))?;
                    out.push(Token::Str(text));
                }
                b'0'..=b'9' => {
                    let start = self.pos;
                    while self.peek().is_some_and(|c| c.is_ascii_digit()) {
                        self.bump();
                    }
                    if self.peek() == Some(b'.')
                        && self.peek_next().is_some_and(|c| c.is_ascii_digit())
                    {
                        self.bump();
                        while self.peek().is_some_and(|c| c.is_ascii_digit()) {
                            self.bump();
                        }
                    }
                    if matches!(self.peek(),Some(b'e'|b'E')) {
                        self.bump();
                        if matches!(self.peek(),Some(b'+'|b'-')) { self.bump(); }
                        if !self.peek().is_some_and(|c| c.is_ascii_digit()) {
                            return Err(DslError::Parse("Expected digits for the power of ten.".into()));
                        }
                        while self.peek().is_some_and(|c| c.is_ascii_digit()) { self.bump(); }
                    }
                    let text = std::str::from_utf8(&self.bytes[start..self.pos])
                        .unwrap()
                        .to_string();
                    out.push(Token::Number(text));
                }
                b'a'..=b'z' | b'A'..=b'Z' | b'_' => {
                    let start = self.pos;
                    while self
                        .peek()
                        .is_some_and(|c| c.is_ascii_alphanumeric() || c == b'_')
                    {
                        self.bump();
                    }
                    let word = std::str::from_utf8(&self.bytes[start..self.pos]).unwrap();
                    out.push(match word {
                        "let" => Token::Let,
                        "if" => Token::If,
                        "else" => Token::Else,
                        "true" => Token::True,
                        "false" => Token::False,
                        _ => Token::Ident(word.to_string()),
                    });
                }
                other => {
                    return Err(DslError::Parse(format!(
                        "unexpected character {:?} at byte {}",
                        other as char, self.pos
                    )));
                }
            }
        }
        out.push(Token::Eof);
        Ok(out)
    }
}

/// A backslash in a string before anything but itself or a quote: refused, not read. "\theta" would otherwise be a
/// tab and the letters h, e, t and a, and "\pi" would stand only because p is not an escape. The message names
/// what was written, how to write a LaTeX command, and the letter itself where it is one.
fn unknown_escape(after: &[u8]) -> DslError {
    let text = String::from_utf8_lossy(&after[..after.len().min(32)]);
    let word: String = match text.chars().next() {
        Some(c) if c.is_ascii_alphabetic() => text.chars().take_while(|c| c.is_ascii_alphabetic()).collect(),
        Some(c) => c.to_string(),
        None => String::new(),
    };
    let letter = math_engine_core::symbols::one(&format!("\\{word}"))
        .filter(|c| !c.is_ascii())
        .map(|c| format!(", or the letter itself, \"{c}\""))
        .unwrap_or_default();
    DslError::Parse(format!(
        "\\{word} in a string: a backslash there comes only before another backslash or a quote. A LaTeX command \
         takes two, \"\\\\{word}\"{letter}"
    ))
}

/// A check this long or this deeply nested is not a school problem's working, and past it the parser and the
/// evaluator would run out of stack: refused with a message instead.
const MAX_TOKENS: usize = 10_000;
const MAX_DEPTH: usize = 100;

fn too_deep() -> DslError {
    DslError::Parse(format!(
        "this check nests more than {MAX_DEPTH} levels deep. Work it out in steps, one let line for each"
    ))
}

struct Parser {
    tokens: Vec<Token>,
    pos: usize,
    depth: usize,
}

impl Parser {
    fn new(tokens: Vec<Token>) -> Self {
        Self { tokens, pos: 0, depth: 0 }
    }

    fn enter(&mut self) -> Result<(), DslError> {
        self.depth += 1;
        if self.depth > MAX_DEPTH {
            return Err(too_deep());
        }
        Ok(())
    }

    fn peek(&self) -> &Token {
        self.tokens.get(self.pos).unwrap_or(&Token::Eof)
    }

    fn bump(&mut self) -> Token {
        let tok = self.peek().clone();
        if self.pos < self.tokens.len() {
            self.pos += 1;
        }
        tok
    }

    fn skip_seps(&mut self) {
        while matches!(self.peek(), Token::Newline | Token::Semi) {
            self.bump();
        }
    }

    fn skip_newlines(&mut self) {
        while matches!(self.peek(), Token::Newline) {
            self.bump();
        }
    }

    fn expect(&mut self, expected: &Token) -> Result<(), DslError> {
        if self.peek() == expected {
            self.bump();
            Ok(())
        } else {
            Err(DslError::Parse(format!(
                "expected {:?}, found {:?}",
                expected,
                self.peek()
            )))
        }
    }

    fn parse_program(&mut self) -> Result<Program, DslError> {
        let mut stmts = Vec::new();
        self.skip_seps();
        while !matches!(self.peek(), Token::Eof) {
            if matches!(self.peek(), Token::Let) {
                stmts.push(self.parse_let()?);
            } else {
                let expr = self.parse_expr()?;
                stmts.push(Stmt::Expr(expr));
            }
            match self.peek() {
                Token::Newline | Token::Semi | Token::Eof => {}
                other => {
                    return Err(DslError::Parse(format!(
                        "two things stand side by side with nothing between them, the second being {}. \
                         Write * to multiply, as 2 * (3 + 4) or 2 * PI, and put each statement on its own line",
                        describe(other)
                    )))
                }
            }
            self.skip_seps();
        }
        // A line before the last that is not a let and not keep(...) works something out and throws it away: most
        // often a formula broken over two lines, as 10 on one line and - 4 on the next.
        for (n, stmt) in stmts.iter().enumerate() {
            if !matches!(stmt, Stmt::Let { .. }) && n + 1 < stmts.len() && !is_keep(stmt) {
                return Err(DslError::Parse(format!(
                    "statement {} works something out and does nothing with it. Only let, keep(...), extra(...) and the last \
                     line may stand alone; to break a long formula over lines, end the line with its operator, as 10 -",
                    n + 1
                )));
            }
        }
        let last = stmts
            .pop()
            .ok_or_else(|| DslError::Parse("empty check expression".into()))?;
        match last {
            Stmt::Expr(result) => Ok(Program {
                statements: stmts,
                result,
            }),
            Stmt::Let { .. } => Err(DslError::Parse(
                "check program must end with a value expression, not a let binding".into(),
            )),
        }
    }

    fn parse_let(&mut self) -> Result<Stmt, DslError> {
        self.expect(&Token::Let)?;
        let pattern = if matches!(self.peek(), Token::LParen) {
            self.bump();
            let mut names = Vec::new();
            loop {
                self.skip_newlines();
                match self.bump() {
                    Token::Ident(name) => names.push(name),
                    other => {
                        return Err(DslError::Parse(format!(
                            "expected identifier in tuple binding, found {other:?}"
                        )));
                    }
                }
                self.skip_newlines();
                if matches!(self.peek(), Token::Comma) {
                    self.bump();
                    self.skip_newlines();
                    if matches!(self.peek(), Token::RParen) {
                        break;
                    }
                } else {
                    break;
                }
            }
            self.expect(&Token::RParen)?;
            if names.len() < 2 {
                return Err(DslError::Parse(
                    "tuple destructuring needs at least two names".into(),
                ));
            }
            Pattern::Tuple(names)
        } else {
            match self.bump() {
                Token::Ident(name) => Pattern::Ident(name),
                other => {
                    return Err(DslError::Parse(format!(
                        "expected variable name after 'let', found {other:?}"
                    )));
                }
            }
        };
        self.expect(&Token::Eq)?;
        let value = self.parse_expr()?;
        Ok(Stmt::Let { pattern, value })
    }

    fn parse_expr(&mut self) -> Result<Expr, DslError> {
        self.enter()?;
        let out = if matches!(self.peek(), Token::If) {
            self.parse_if()
        } else {
            self.parse_or()
        };
        self.depth -= 1;
        out
    }

    fn parse_if(&mut self) -> Result<Expr, DslError> {
        self.expect(&Token::If)?;
        let cond = self.parse_or()?;
        self.skip_newlines();
        if matches!(cond, Expr::Tuple(_)) || !matches!(self.peek(), Token::LBrace) {
            return Err(DslError::Parse(
                "write a choice as if cond { then_value } else { else_value } (with braces and no commas or then), as if n == 0 { 1 } else { 0 }".into(),
            ));
        }
        self.expect(&Token::LBrace)?;
        self.skip_newlines();
        let then_branch = self.parse_expr()?;
        self.skip_newlines();
        self.expect(&Token::RBrace)?;
        self.skip_newlines();
        self.expect(&Token::Else)?;
        self.skip_newlines();
        let else_branch = if matches!(self.peek(), Token::If) {
            self.parse_if()?
        } else {
            self.expect(&Token::LBrace)?;
            self.skip_newlines();
            let e = self.parse_expr()?;
            self.skip_newlines();
            self.expect(&Token::RBrace)?;
            e
        };
        Ok(Expr::If {
            cond: Box::new(cond),
            then_branch: Box::new(then_branch),
            else_branch: Box::new(else_branch),
        })
    }

    fn parse_or(&mut self) -> Result<Expr, DslError> {
        let mut left = self.parse_and()?;
        while matches!(self.peek(), Token::OrOr) {
            self.bump();
            let right = self.parse_and()?;
            left = Expr::Binary {
                op: BinOp::Or,
                left: Box::new(left),
                right: Box::new(right),
            };
        }
        Ok(left)
    }

    fn parse_and(&mut self) -> Result<Expr, DslError> {
        let mut left = self.parse_cmp()?;
        while matches!(self.peek(), Token::AndAnd) {
            self.bump();
            let right = self.parse_cmp()?;
            left = Expr::Binary {
                op: BinOp::And,
                left: Box::new(left),
                right: Box::new(right),
            };
        }
        Ok(left)
    }

    fn parse_cmp(&mut self) -> Result<Expr, DslError> {
        let mut left = self.parse_add()?;
        loop {
            let op = match self.peek() {
                Token::EqEq => BinOp::Eq,
                Token::Ne => BinOp::Ne,
                Token::Lt => BinOp::Lt,
                Token::Le => BinOp::Le,
                Token::Gt => BinOp::Gt,
                Token::Ge => BinOp::Ge,
                _ => break,
            };
            self.bump();
            let right = self.parse_add()?;
            left = Expr::Binary {
                op,
                left: Box::new(left),
                right: Box::new(right),
            };
        }
        Ok(left)
    }

    fn parse_add(&mut self) -> Result<Expr, DslError> {
        let mut left = self.parse_mul()?;
        loop {
            let op = match self.peek() {
                Token::Plus => BinOp::Add,
                Token::Minus => BinOp::Sub,
                _ => break,
            };
            self.bump();
            let right = self.parse_mul()?;
            left = Expr::Binary {
                op,
                left: Box::new(left),
                right: Box::new(right),
            };
        }
        Ok(left)
    }

    fn parse_mul(&mut self) -> Result<Expr, DslError> {
        let mut left = self.parse_unary()?;
        loop {
            let op = match self.peek() {
                Token::Star => BinOp::Mul,
                Token::Slash => BinOp::Div,
                _ => break,
            };
            self.bump();
            let right = self.parse_unary()?;
            left = Expr::Binary {
                op,
                left: Box::new(left),
                right: Box::new(right),
            };
        }
        Ok(left)
    }

    fn parse_unary(&mut self) -> Result<Expr, DslError> {
        self.enter()?;
        let out = self.parse_unary_inner();
        self.depth -= 1;
        out
    }

    fn parse_unary_inner(&mut self) -> Result<Expr, DslError> {
        match self.peek() {
            Token::Minus => {
                self.bump();
                Ok(Expr::Unary {
                    op: UnaryOp::Neg,
                    expr: Box::new(self.parse_unary()?),
                })
            }
            Token::Bang => {
                self.bump();
                Ok(Expr::Unary {
                    op: UnaryOp::Not,
                    expr: Box::new(self.parse_unary()?),
                })
            }
            _ => self.parse_pow(),
        }
    }

    fn parse_pow(&mut self) -> Result<Expr, DslError> {
        let base = self.parse_postfix()?;
        if matches!(self.peek(), Token::Caret) {
            self.bump();
            let exp = self.parse_unary()?;
            Ok(Expr::Binary {
                op: BinOp::Pow,
                left: Box::new(base),
                right: Box::new(exp),
            })
        } else {
            Ok(base)
        }
    }

    fn parse_postfix(&mut self) -> Result<Expr, DslError> {
        let mut expr = self.parse_primary()?;
        loop {
            match self.peek() {
                Token::Dot => {
                    self.bump();
                    match self.bump() {
                        Token::Ident(name) => {
                            // A dotted call is an allowlisted builtin with the receiver first.
                            // It goes through the usual static, depth and work checks.
                            expr = if matches!(self.peek(), Token::LParen) {
                                if let Expr::Ident(ref f)=expr {
                                    if name=="all" && matches!(f.as_str(),"asin"|"acos"|"atan") ||
                                        f=="Complex" && matches!(name.as_str(),"root"|"polar") {
                                        self.call(format!("{f}.{name}"),vec![])?
                                    }else{self.call(format!(".{name}"),vec![expr])?}
                                }else{self.call(format!(".{name}"), vec![expr])?}
                            } else {
                                Expr::Field { target: Box::new(expr), name }
                            };
                        }
                        other => {
                            return Err(DslError::Parse(format!(
                                "expected field name after '.', found {other:?}"
                            )));
                        }
                    }
                }
                Token::LBracket => {
                    self.bump();
                    let index = self.parse_expr()?;
                    self.expect(&Token::RBracket)?;
                    expr = Expr::Index {
                        target: Box::new(expr),
                        index: Box::new(index),
                    };
                }
                _ => break,
            }
        }
        Ok(expr)
    }

    fn call(&mut self, name: String, mut args: Vec<Expr>) -> Result<Expr, DslError> {
        self.bump();
        self.skip_newlines();
        if !matches!(self.peek(), Token::RParen) {
            loop {
                self.skip_newlines();
                args.push(self.parse_expr()?);
                self.skip_newlines();
                if matches!(self.peek(), Token::Comma) {
                    self.bump();
                    self.skip_newlines();
                    if matches!(self.peek(), Token::RParen) {
                        break;
                    }
                } else {
                    break;
                }
            }
        }
        self.expect(&Token::RParen)?;
        Ok(Expr::Call { name, args })
    }

    fn parse_primary(&mut self) -> Result<Expr, DslError> {
        match self.bump() {
            Token::Number(raw) => Ok(Expr::Number(Rational::parse_exponent_form(&raw)?)),
            Token::Str(s) => Ok(Expr::Str(s)),
            Token::True => Ok(Expr::Bool(true)),
            Token::False => Ok(Expr::Bool(false)),
            Token::Ident(name) => {
                if matches!(self.peek(), Token::LParen) {
                    self.call(name, Vec::new())
                } else {
                    Ok(Expr::Ident(name))
                }
            }
            Token::LParen => {
                self.skip_newlines();
                let first = self.parse_expr()?;
                self.skip_newlines();
                if matches!(self.peek(), Token::Comma) {
                    let mut items = vec![first];
                    while matches!(self.peek(), Token::Comma) {
                        self.bump();
                        self.skip_newlines();
                        if matches!(self.peek(), Token::RParen) {
                            break;
                        }
                        items.push(self.parse_expr()?);
                        self.skip_newlines();
                    }
                    self.expect(&Token::RParen)?;
                    Ok(Expr::Tuple(items))
                } else {
                    self.expect(&Token::RParen)?;
                    Ok(first)
                }
            }
            Token::LBracket => {
                let mut items = Vec::new();
                self.skip_newlines();
                if !matches!(self.peek(), Token::RBracket) {
                    loop {
                        self.skip_newlines();
                        items.push(self.parse_expr()?);
                        self.skip_newlines();
                        if matches!(self.peek(), Token::Comma) {
                            self.bump();
                            self.skip_newlines();
                            if matches!(self.peek(), Token::RBracket) {
                                break;
                            }
                        } else {
                            break;
                        }
                    }
                }
                self.expect(&Token::RBracket)?;
                Ok(Expr::List(items))
            }
            // A sign with nothing in front of it: most often a formula broken before its operator, as + 4 on a line of
            // its own. (A - there reads as a number below zero, and is caught as a line that does nothing.)
            other if sign(&other).is_some() => Err(DslError::Parse(format!(
                "{} has nothing in front of it. To break a long formula over lines, end the line with its operator, as 10 {}",
                sign(&other).unwrap(),
                sign(&other).unwrap()
            ))),
            Token::Eof => Err(DslError::Parse("the check stops where a value is expected".into())),
            other => Err(DslError::Parse(format!("{} stands where a value is expected", describe(&other)))),
        }
    }
}

/// A sign as it is written, for a message.
fn sign(token: &Token) -> Option<&'static str> {
    Some(match token {
        Token::Plus => "+",
        Token::Star => "*",
        Token::Slash => "/",
        Token::Caret => "^",
        Token::EqEq => "==",
        Token::Ne => "!=",
        Token::Lt => "<",
        Token::Le => "<=",
        Token::Gt => ">",
        Token::Ge => ">=",
        Token::AndAnd => "&&",
        Token::OrOr => "||",
        _ => return None,
    })
}

fn is_keep(stmt: &Stmt) -> bool {
    // extra(given.tax) says a number the problem gives is there to be left out.
    matches!(stmt, Stmt::Expr(Expr::Call { name, .. }) if name == "keep" || name == "extra")
}

fn describe(token: &Token) -> String {
    match token {
        Token::Ident(name) => format!("the name {name}"),
        Token::Number(n) => format!("the number {n}"),
        Token::Str(s) => format!("the text {s:?}"),
        Token::LParen => "a bracket (".into(),
        Token::LBracket => "a bracket [".into(),
        Token::RParen => "a bracket )".into(),
        Token::RBracket => "a bracket ]".into(),
        Token::LBrace => "a brace {".into(),
        Token::RBrace => "a brace }".into(),
        Token::Eq => "the sign = (a value is named with let name = value, and two values are compared with ==)".into(),
        Token::Comma => "a comma".into(),
        Token::Dot => "a dot".into(),
        Token::Let => "the word let".into(),
        Token::If => "the word if".into(),
        Token::Else => "the word else".into(),
        other => sign(other).map(|s| format!("the sign {s}")).unwrap_or_else(|| format!("{other:?}")),
    }
}

/// A check that will not read here, and reads as JavaScript: what this language writes in its place. A pack moved from
/// one engine to the other leaves these behind more often than anything else, and "two things stand side by side" says
/// nothing to whoever left a `return`. Only a check that does not parse is looked at, so a value named `var` in one
/// that does is left alone. Strings and comments are passed over.
pub fn javascript(src: &str) -> Option<String> {
    let bytes = src.as_bytes();
    let (mut words, mut marks): (Vec<&str>, Vec<&str>) = (Vec::new(), Vec::new());
    let mut at = 0;
    while at < bytes.len() {
        let b = bytes[at];
        if b == b'"' || b == b'\'' {
            at += 1;
            while at < bytes.len() && bytes[at] != b {
                at += if bytes[at] == b'\\' { 2 } else { 1 };
            }
            at += 1;
        } else if b == b'#' || (b == b'/' && bytes.get(at + 1) == Some(&b'/')) {
            while at < bytes.len() && bytes[at] != b'\n' {
                at += 1;
            }
        } else if b.is_ascii_alphabetic() || b == b'_' {
            let start = at;
            while at < bytes.len() && (bytes[at].is_ascii_alphanumeric() || bytes[at] == b'_') {
                at += 1;
            }
            words.push(&src[start..at]);
        } else {
            for mark in ["===", "!==", "=>", "++", "+=", "-=", "?", "%", ":"] {
                if src[at..].starts_with(mark) {
                    marks.push(mark);
                    break;
                }
            }
            // Past one whole character, which may be longer than a byte.
            at += 1;
            while at < bytes.len() && !src.is_char_boundary(at) {
                at += 1;
            }
        }
    }
    let word = |names: &[&str]| words.iter().any(|w| names.contains(w));
    let mark = |signs: &[&str]| marks.iter().any(|m| signs.contains(m));
    // Each thing of JavaScript's the check has, with what is written here in its place: the one hardest to put right
    // first, since a loop is more to change than a return.
    let mut instead: Vec<&str> = Vec::new();
    if word(&["function", "for", "while"]) || mark(&["=>", "++", "+=", "-="]) {
        instead.push(
            "there is no loop, no function of your own and no value that changes: use range(a, b, step), sum(list), \
             len(list), sigma(term, \"k\", from, to), solve(...), lcm, gcd or another helper, or keep this file's checks in \
             JavaScript",
        );
    }
    if word(&["return"]) {
        instead.push("a check has no return: its last line is the answer, and each line before it is let name = value");
    }
    if word(&["var", "const"]) {
        instead.push("a value is named with let, and named once, as let total = given.a + given.b");
    }
    if mark(&["===", "!=="]) {
        instead.push("equal is == and not equal is !=");
    }
    if mark(&["?"]) {
        instead.push("a choice is written if a > b { a } else { b }, always with its else");
    }
    if mark(&["%"]) {
        instead.push("a remainder is mod(a, b), and a percent is a fraction of the whole, as 15 / 100");
    }
    // A colon is a choice's, said above, or else it names values.
    if mark(&[":"]) && !mark(&["?"]) {
        instead.push("values with names are written record(\"Rosa\", 5, \"Theo\", 7), and one is read as scores.Rosa");
    }
    if instead.is_empty() {
        return None;
    }
    Some(format!("this reads as JavaScript, and a check here is in the kit's math language, where {}", instead.join("; ")))
}

fn looks_like_divisor(rest: &str) -> bool {
    let trimmed = rest.trim_matches(|c| c == ' ' || c == '\t' || c == '\r');
    if trimmed.is_empty() {
        return false;
    }
    let bytes = trimmed.as_bytes();
    if bytes[0].is_ascii_digit() || matches!(bytes[0], b'(' | b'[') {
        return true;
    }
    if bytes[0] == b'-' && bytes.get(1).is_some_and(|b| b.is_ascii_digit() || *b == b'(') {
        return true;
    }
    if bytes[0].is_ascii_alphabetic() || bytes[0] == b'_' {
        let word_end = trimmed
            .find(|c: char| !c.is_ascii_alphanumeric() && c != '_')
            .unwrap_or(trimmed.len());
        let word = &trimmed[..word_end];
        if matches!(word, "return" | "TODO" | "FIXME" | "NOTE") {
            return false;
        }
        let after = trimmed[word_end..].trim_start_matches(|c| c == ' ' || c == '\t');
        if after.is_empty() {
            return word.len() == 1 || word.bytes().any(|b| b.is_ascii_digit() || b == b'_');
        }
        return matches!(
            after.as_bytes()[0],
            b'(' | b'[' | b'+' | b'-' | b'*' | b'/' | b'^' | b')' | b']' | b',' | b'.'
        );
    }
    false
}

pub fn parse(src: &str) -> Result<Program, DslError> {
    read(src).map_err(|e| match (e, javascript(src)) {
        (DslError::Parse(msg), _) if msg.contains("is not integer division") => DslError::Parse(msg),
        (DslError::Parse(_), Some(said)) => DslError::Parse(said),
        (e, _) => e,
    })
}

fn read(src: &str) -> Result<Program, DslError> {
    let tokens = Lexer::new(src).tokenize()?;
    if tokens.len() > MAX_TOKENS {
        return Err(DslError::Parse(format!(
            "this check is longer than {MAX_TOKENS} words and signs. Keep the data in the figure or in given, and \
             the working short"
        )));
    }
    let program = Parser::new(tokens).parse_program()?;
    let deepest = program
        .statements
        .iter()
        .map(|s| match s {
            Stmt::Let { value, .. } | Stmt::Expr(value) => value,
        })
        .chain(std::iter::once(&program.result))
        .map(expr_depth)
        .max()
        .unwrap_or(0);
    if deepest > MAX_DEPTH {
        return Err(too_deep());
    }
    Ok(program)
}

/// How deeply an expression nests, counted without recursion: 1 + 1 + ... + 1 builds a tree as deep as it is long,
/// and the evaluator walks it by recursion.
pub fn expr_depth(root: &Expr) -> usize {
    let mut deepest = 0;
    let mut stack: Vec<(&Expr, usize)> = vec![(root, 1)];
    while let Some((e, d)) = stack.pop() {
        deepest = deepest.max(d);
        let children: Vec<&Expr> = match e {
            Expr::Number(_) | Expr::Str(_) | Expr::Bool(_) | Expr::Ident(_) => Vec::new(),
            Expr::List(items) | Expr::Tuple(items) | Expr::Call { args: items, .. } => items.iter().collect(),
            Expr::Field { target, .. } => vec![target],
            Expr::Index { target, index } => vec![target, index],
            Expr::Unary { expr, .. } => vec![expr],
            Expr::Binary { left, right, .. } => vec![left, right],
            Expr::If { cond, then_branch, else_branch } => vec![cond, then_branch, else_branch],
        };
        stack.extend(children.into_iter().map(|c| (c, d + 1)));
    }
    deepest
}

/// One piece of a check's code as the words checks read it: a name, a mark, a number or a string. A check that
/// does not lex has no pieces.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Piece {
    Word(String),
    Mark(&'static str),
    Number(String),
    Text(String),
}

impl Piece {
    pub fn word(&self) -> Option<&str> {
        if let Piece::Word(w) = self { Some(w) } else { None }
    }
    pub fn mark(&self) -> Option<&'static str> {
        if let Piece::Mark(m) = self { Some(m) } else { None }
    }
    pub fn number(&self) -> Option<&str> {
        if let Piece::Number(n) = self { Some(n) } else { None }
    }
    pub fn text(&self) -> Option<&str> {
        if let Piece::Text(t) = self { Some(t) } else { None }
    }
}

pub fn pieces(src: &str) -> Vec<Piece> {
    let Ok(tokens) = Lexer::new(src).tokenize() else { return Vec::new() };
    tokens
        .into_iter()
        .filter_map(|t| {
            Some(match t {
                Token::Let => Piece::Word("let".into()),
                Token::If => Piece::Word("if".into()),
                Token::Else => Piece::Word("else".into()),
                Token::True => Piece::Word("true".into()),
                Token::False => Piece::Word("false".into()),
                Token::Ident(w) => Piece::Word(w),
                Token::Number(n) => Piece::Number(n),
                Token::Str(s) => Piece::Text(s),
                Token::Plus => Piece::Mark("+"),
                Token::Minus => Piece::Mark("-"),
                Token::Star => Piece::Mark("*"),
                Token::Slash => Piece::Mark("/"),
                Token::Caret => Piece::Mark("^"),
                Token::Eq => Piece::Mark("="),
                Token::EqEq => Piece::Mark("=="),
                Token::Ne => Piece::Mark("!="),
                Token::Lt => Piece::Mark("<"),
                Token::Le => Piece::Mark("<="),
                Token::Gt => Piece::Mark(">"),
                Token::Ge => Piece::Mark(">="),
                Token::AndAnd => Piece::Mark("&&"),
                Token::OrOr => Piece::Mark("||"),
                Token::Bang => Piece::Mark("!"),
                Token::LParen => Piece::Mark("("),
                Token::RParen => Piece::Mark(")"),
                Token::LBracket => Piece::Mark("["),
                Token::RBracket => Piece::Mark("]"),
                Token::LBrace => Piece::Mark("{"),
                Token::RBrace => Piece::Mark("}"),
                Token::Comma => Piece::Mark(","),
                Token::Dot => Piece::Mark("."),
                Token::Semi => Piece::Mark(";"),
                Token::Newline | Token::Eof => return None,
            })
        })
        .collect()
}
