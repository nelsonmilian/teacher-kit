use kit_math::Rational;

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
                                b'n' => s.push(b'\n'),
                                b't' => s.push(b'\t'),
                                b'\\' => s.push(b'\\'),
                                b'"' => s.push(b'"'),
                                b'\'' => s.push(b'\''),
                                other => {
                                    s.push(b'\\');
                                    s.push(other);
                                }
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
            other => Err(DslError::Parse(format!("unexpected token {other:?}"))),
        }
    }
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
        other => format!("{other:?}"),
    }
}

pub fn parse(src: &str) -> Result<Program, DslError> {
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
