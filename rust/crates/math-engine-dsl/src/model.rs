//! Model-facing interactive math front end (`try` / `eval_math` with `try_dsl: true`).
//! Lowers textbook notation and a restricted Python-like layer to the strict DSL AST.
//! Authored checks, grading, proofs, and `eval` never pass through this module.
use std::collections::{HashMap, HashSet};

use math_engine_core::{Rational, Value};

use crate::analyze::validate_static_model;
use crate::ast::{BinOp, Expr, Pattern, Program, Stmt, UnaryOp};
use crate::eval::{Evaluator, Kept};
use crate::parser::expr_depth;
use crate::DslError;

const MAX_BYTES: usize = 8_192;
const MAX_TOKENS: usize = 1_024;
const MAX_DEPTH: usize = 32;
const MAX_AST_NODES: usize = 1_024;
const MAX_CHAIN: usize = 8;
const MAX_INTERPRETED: usize = 240;
const SUPERSCRIPT: &str = "⁰¹²³⁴⁵⁶⁷⁸⁹";

#[derive(Clone, Debug)]
pub struct ModelOutcome {
    pub value: Value,
    pub kept: Kept,
    pub interpreted: Option<String>,
    pub angles: Option<String>,
}

fn parse_err(msg: impl Into<String>) -> DslError {
    DslError::Parse(msg.into())
}

fn is_disallowed_js_only(src: &str, err: &DslError) -> bool {
    let DslError::Parse(msg) = err else {
        return false;
    };
    if !msg.contains("this reads as JavaScript") {
        return false;
    }
    if src.contains("**")
        || src.contains("+=")
        || src.contains("-=")
        || src.contains("*=")
        || src.contains("/=")
    {
        return false;
    }
    let has_model_word = src
        .split(|c: char| !c.is_ascii_alphanumeric() && c != '_')
        .any(|w| {
            matches!(
                w,
                "for" | "while" | "def" | "import" | "from" | "class" | "lambda" | "if" | "and"
                    | "or" | "not"
            )
        });
    !has_model_word
}

/// Detect `//` outside string literals and `#` line comments.
pub fn find_double_slash(src: &str) -> Option<String> {
    let bytes = src.as_bytes();
    let mut i = 0;
    let mut quote: Option<u8> = None;
    while i < bytes.len() {
        let b = bytes[i];
        if let Some(q) = quote {
            if b == b'\\' {
                i += 2;
                continue;
            }
            if b == q {
                quote = None;
            }
            i += 1;
            continue;
        }
        if b == b'"' || b == b'\'' {
            quote = Some(b);
            i += 1;
            continue;
        }
        if b == b'#' {
            while i < bytes.len() && bytes[i] != b'\n' {
                i += 1;
            }
            continue;
        }
        if b == b'/' && bytes.get(i + 1) == Some(&b'/') {
            let line_start = src[..i].rfind('\n').map(|p| p + 1).unwrap_or(0);
            let line_end = src[i + 2..].find('\n').map(|p| i + 2 + p).unwrap_or(src.len());
            let before = src[line_start..i].trim();
            let after = src[i + 2..line_end].trim();
            let lhs = before
                .rsplit(|c: char| !c.is_ascii_alphanumeric() && c != '_' && c != '.')
                .next()
                .filter(|s| !s.is_empty());
            let rhs_end = after
                .char_indices()
                .find(|(idx, c)| {
                    !c.is_ascii_alphanumeric() && *c != '_' && *c != '.' && !(*idx == 0 && *c == '-')
                })
                .map(|(idx, _)| idx)
                .unwrap_or(after.len());
            let rhs = Some(&after[..rhs_end]).filter(|s| !s.is_empty() && *s != "-");
            if let (Some(l), Some(r)) = (lhs, rhs) {
                return Some(format!(
                    "// starts a comment in checks, not integer division; use floor({l}/{r}) for integer division, or # for a comment"
                ));
            }
            return Some(
                "// starts a comment in checks, not integer division; use floor(a/b) for integer division, or # for a comment".into(),
            );
        }
        i += 1;
    }
    None
}

fn eligible_for_natural_fallback(src: &str) -> bool {
    if src.contains([';', '#', '\n', '\r', '"', '\'']) || src.contains("//") || src.contains("**") {
        return false;
    }
    !src.split(|c: char| !c.is_ascii_alphanumeric() && c != '_')
        .any(|w| matches!(w, "let" | "if" | "else" | "for" | "in" | "factor" | "keep" | "while" | "def" | "import" | "from" | "class" | "lambda"))
}

fn has_unparenthesized_chain(src: &str) -> bool {
    let Ok(raw) = lex_raw(src) else {
        return false;
    };
    let mut depth = 0usize;
    let mut seen_at_depth: Vec<bool> = vec![false];
    for t in &raw {
        match t {
            Tok::LParen | Tok::LBracket | Tok::LBrace => {
                depth += 1;
                seen_at_depth.push(false);
            }
            Tok::RParen | Tok::RBracket | Tok::RBrace => {
                if depth > 0 {
                    depth -= 1;
                    seen_at_depth.pop();
                }
            }
            Tok::And | Tok::Or | Tok::Comma | Tok::Semi | Tok::Newline | Tok::If | Tok::Else => {
                if let Some(flag) = seen_at_depth.get_mut(depth) {
                    *flag = false;
                }
            }
            Tok::Lt | Tok::Le | Tok::Gt | Tok::Ge | Tok::EqEq | Tok::Ne => {
                if let Some(flag) = seen_at_depth.get_mut(depth) {
                    if *flag {
                        return true;
                    }
                    *flag = true;
                }
            }
            _ => {}
        }
    }
    false
}

/// Evaluate an interactive model-facing program or expression.
pub fn try_eval(src: &str) -> Result<ModelOutcome, DslError> {
    if src.len() > MAX_BYTES {
        return Err(parse_err(format!("Use at most {MAX_BYTES} bytes in a math program.")));
    }
    if let Some(msg) = find_double_slash(src) {
        return Err(parse_err(msg));
    }
    if has_unparenthesized_chain(src) {
        return lower_and_eval(src);
    }
    let strict_err = match crate::run(src, None, None) {
        Ok(out) => {
            return Ok(ModelOutcome {
                value: out.value,
                kept: out.kept,
                interpreted: None,
                angles: out.angles,
            });
        }
        Err(e @ DslError::Parse(_) | e @ DslError::Static(_)) => e,
        Err(e) => return Err(e),
    };
    if is_disallowed_js_only(src, &strict_err) {
        return Err(strict_err);
    }
    match lower_and_eval(src) {
        Ok(outcome) => Ok(outcome),
        Err(model_err) => {
            if eligible_for_natural_fallback(src) {
                if let Ok((value, interpreted)) = crate::natural::evaluate_with_interpreted(src) {
                    let angles = value.uses_symbolic_trig().then(|| {
                        "radians (symbolic/π/inverse trig uses radians; plain numeric trig uses degrees)".into()
                    });
                    return Ok(ModelOutcome {
                        value,
                        kept: Default::default(),
                        interpreted: Some(truncate_interpreted(interpreted)),
                        angles,
                    });
                }
            }
            match (&strict_err, &model_err) {
                (DslError::Static(_), DslError::Parse(_)) => Err(strict_err),
                _ => Err(model_err),
            }
        }
    }
}

/// Lower a model-facing program to canonical strict-DSL source text (for inspection/testing).
pub fn lower_to_dsl(src: &str) -> Result<String, DslError> {
    if src.len() > MAX_BYTES {
        return Err(parse_err(format!("Use at most {MAX_BYTES} bytes in a math program.")));
    }
    if let Some(msg) = find_double_slash(src) {
        return Err(parse_err(msg));
    }
    let program = lower_program(src)?;
    validate_static_model(&program, &[])?;
    Ok(pretty_program(&program))
}

fn lower_and_eval(src: &str) -> Result<ModelOutcome, DslError> {
    let program = lower_program(src)?;
    validate_static_model(&program, &[])?;
    let interpreted = truncate_interpreted(pretty_program(&program));
    let out = Evaluator::new(None, None)
        .with_model_aliases()
        .eval_program(&program)?;
    Ok(ModelOutcome {
        value: out.value,
        kept: out.kept,
        interpreted: Some(interpreted),
        angles: out.angles,
    })
}

fn lower_program(src: &str) -> Result<Program, DslError> {
    if let Some(prog) = parse_top_d_dx(src)? {
        check_program_bounds(&prog)?;
        return Ok(prog);
    }
    let tokens = lex(src)?;
    let parsed = Parser::new(tokens).parse_program()?;
    let program = Lowerer::new().lower_program(parsed)?;
    check_program_bounds(&program)?;
    Ok(program)
}

fn parse_top_d_dx(src: &str) -> Result<Option<Program>, DslError> {
    let trimmed = src.trim();
    if !trimmed.starts_with("d/d") || trimmed.contains(['\n', '\r', ';']) {
        return Ok(None);
    }
    let after = &trimmed[3..];
    let mut chars = after.chars();
    let Some(var) = chars.next().filter(|c| c.is_ascii_alphabetic()) else {
        return Err(parse_err("Use d/dx(expression) with one matching variable."));
    };
    let rest = chars.as_str().trim_start();
    if !rest.starts_with('(') {
        return Err(parse_err("Use d/dx(expression) with one matching variable."));
    }
    let tokens = lex(rest)?;
    let mut parser = Parser::new(tokens);
    let body = parser.parse_primary()?;
    if parser.peek() != &Tok::Eof {
        return Err(parse_err("Use d/dx(expression) as the entire line."));
    }
    let mut lowerer = Lowerer::new();
    let lowered_body = lowerer.lower_expr(body, false)?;
    let call = Expr::Call {
        name: ".derivative".into(),
        args: vec![lowered_body, Expr::Str(var.to_string())],
    };
    Ok(Some(Program {
        statements: vec![],
        result: call,
    }))
}

fn check_program_bounds(program: &Program) -> Result<(), DslError> {
    let mut nodes = 0usize;
    let mut max_depth = 0usize;
    for stmt in &program.statements {
        let e = match stmt {
            Stmt::Let { value, .. } | Stmt::Expr(value) => value,
        };
        nodes += count_nodes(e);
        max_depth = max_depth.max(expr_depth(e));
    }
    nodes += count_nodes(&program.result);
    max_depth = max_depth.max(expr_depth(&program.result));
    if max_depth > MAX_DEPTH {
        return Err(parse_err(format!("Use at most {MAX_DEPTH} levels in a math expression.")));
    }
    if nodes > MAX_AST_NODES {
        return Err(parse_err(format!(
            "Lowered expression exceeds {MAX_AST_NODES} AST nodes; break it into smaller steps."
        )));
    }
    Ok(())
}

fn count_nodes(root: &Expr) -> usize {
    let mut count = 0usize;
    let mut stack = vec![root];
    while let Some(e) = stack.pop() {
        count += 1;
        match e {
            Expr::Number(_) | Expr::Str(_) | Expr::Bool(_) | Expr::Ident(_) => {}
            Expr::List(xs) | Expr::Tuple(xs) | Expr::Call { args: xs, .. } => {
                stack.extend(xs.iter());
            }
            Expr::Field { target, .. } => stack.push(target),
            Expr::Index { target, index } => {
                stack.push(target);
                stack.push(index);
            }
            Expr::Unary { expr, .. } => stack.push(expr),
            Expr::Binary { left, right, .. } => {
                stack.push(left);
                stack.push(right);
            }
            Expr::If { cond, then_branch, else_branch } => {
                stack.push(cond);
                stack.push(then_branch);
                stack.push(else_branch);
            }
        }
    }
    count
}

// ---------- Lexer ----------

#[derive(Clone, Debug, PartialEq, Eq)]
enum Tok {
    Let,
    If,
    Else,
    For,
    In,
    True,
    False,
    And,
    Or,
    Not,
    Ident(String),
    Number(String),
    Str(String),
    Plus,
    Minus,
    Star,
    Slash,
    DivGlyph,
    FracGlyph,
    SqrtGlyph,
    SupCaret,
    Caret,
    Juxtapose,
    Eq,
    EqEq,
    Ne,
    Lt,
    Le,
    Gt,
    Ge,
    Bang,
    LParen,
    RParen,
    LBracket,
    RBracket,
    LBrace,
    RBrace,
    Comma,
    Dot,
    Colon,
    Semi,
    Newline,
    Eof,
}

fn digits(s: &str) -> bool {
    !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit())
}

fn needs_group_after_mixed_or_sqrt(next: Option<&Tok>) -> bool {
    matches!(
        next,
        Some(Tok::Ident(_) | Tok::LParen | Tok::Number(_) | Tok::Caret | Tok::Slash | Tok::SupCaret | Tok::SqrtGlyph | Tok::FracGlyph)
    )
}

fn try_mixed(raw: &[Tok]) -> Result<Option<(Tok, usize)>, DslError> {
    let [Tok::Number(w), Tok::Number(n), tail @ ..] = raw else {
        return Ok(None);
    };
    let err = || parse_err("Write a positive whole part and a proper nonzero fraction, as 2 1/3.");
    if !digits(w) || Rational::parse(w)?.is_zero() {
        return Err(err());
    }
    let (text, used) = if !n.is_ascii() {
        (format!("{w}{n}"), 2)
    } else {
        let [Tok::FracGlyph, Tok::Number(d), ..] = tail else {
            return Err(err());
        };
        if !digits(n) || !digits(d) {
            return Err(err());
        }
        let top = Rational::parse(n)?;
        if top.is_zero() || top >= Rational::parse(d)? {
            return Err(err());
        }
        (format!("{w} {n}/{d}"), 4)
    };
    if needs_group_after_mixed_or_sqrt(raw.get(used)) {
        return Err(parse_err("Group the mixed number in parentheses before continuing."));
    }
    Ok(Some((Tok::Number(text), used)))
}

fn is_single_letter_mul_paren(tokens: &[Tok], open_idx: usize) -> bool {
    if open_idx == 0 {
        return false;
    }
    let Tok::Ident(name) = &tokens[open_idx - 1] else {
        return false;
    };
    if name.len() != 1 || !name.as_bytes()[0].is_ascii_alphabetic() {
        return false;
    }
    if matches!(name.as_str(), "P" | "F") {
        return false;
    }
    if open_idx >= 2 && tokens[open_idx - 2] == Tok::Dot {
        return false;
    }
    // Only treat x(...) as multiplication when parens hold a single non-empty expression
    // with no top-level comma and no `for` comprehension clause.
    let mut depth = 0usize;
    let mut count = 0usize;
    for t in &tokens[open_idx + 1..] {
        match t {
            Tok::LParen | Tok::LBracket | Tok::LBrace => {
                depth += 1;
                count += 1;
            }
            Tok::RParen => {
                if depth == 0 {
                    return count > 0;
                }
                depth -= 1;
                count += 1;
            }
            Tok::RBracket | Tok::RBrace => {
                depth = depth.saturating_sub(1);
                count += 1;
            }
            Tok::Comma if depth == 0 => return false,
            Tok::For if depth == 0 => return false,
            Tok::Eof => return false,
            _ => count += 1,
        }
    }
    false
}

fn lex_raw(src: &str) -> Result<Vec<Tok>, DslError> {
    let bytes = src.as_bytes();
    let mut pos = 0usize;
    let mut depth = 0usize;
    let mut out = Vec::new();
    let end_line = |out: &mut Vec<Tok>, depth: usize| {
        let open = matches!(
            out.last(),
            None | Some(
                Tok::Plus | Tok::Minus | Tok::Star | Tok::Slash | Tok::DivGlyph | Tok::FracGlyph
                    | Tok::Caret | Tok::SupCaret | Tok::Eq | Tok::EqEq | Tok::Ne
                    | Tok::Lt | Tok::Le | Tok::Gt | Tok::Ge | Tok::And | Tok::Or | Tok::Not
                    | Tok::Bang | Tok::Comma | Tok::Dot | Tok::Colon
                    | Tok::LParen | Tok::LBracket | Tok::LBrace | Tok::Newline | Tok::Semi
            )
        );
        if depth == 0 && !open {
            out.push(Tok::Newline);
        }
    };
    while pos < bytes.len() {
        let ch = src[pos..].chars().next().unwrap();
        let next_pos = pos + ch.len_utf8();
        match ch {
            ' ' | '\t' | '\r' | '\u{a0}' | '\u{2009}' | '\u{202f}' => pos = next_pos,
            '\n' => {
                pos = next_pos;
                end_line(&mut out, depth);
            }
            '#' => {
                while pos < bytes.len() && bytes[pos] != b'\n' {
                    pos += 1;
                }
            }
            '−' => {
                pos = next_pos;
                out.push(Tok::Minus);
            }
            '×' | '·' => {
                pos = next_pos;
                out.push(Tok::Star);
            }
            '÷' => {
                pos = next_pos;
                out.push(Tok::DivGlyph);
            }
            '√' => {
                pos = next_pos;
                out.push(Tok::SqrtGlyph);
            }
            '≤' => {
                pos = next_pos;
                out.push(Tok::Le);
            }
            '≥' => {
                pos = next_pos;
                out.push(Tok::Ge);
            }
            'π' => {
                pos = next_pos;
                out.push(Tok::Ident("PI".into()));
            }
            c if SUPERSCRIPT.contains(c) => {
                if pos > 0 && src[..pos].ends_with(char::is_whitespace)
                    || !matches!(out.last(), Some(Tok::Number(_) | Tok::Ident(_) | Tok::RParen))
                {
                    return Err(parse_err("Attach the superscript to its base."));
                }
                let mut power = String::new();
                while pos < bytes.len() {
                    let sc = src[pos..].chars().next().unwrap();
                    let Some(d) = SUPERSCRIPT.chars().position(|k| k == sc) else {
                        break;
                    };
                    power.push(char::from(b'0' + d as u8));
                    pos += sc.len_utf8();
                }
                out.push(Tok::SupCaret);
                out.push(Tok::Number(power));
            }
            '½' | '¼' | '¾' | '⅐'..='⅞' => {
                pos = next_pos;
                out.push(Tok::Number(ch.to_string()));
            }
            '+' => {
                if bytes.get(pos + 1) == Some(&b'=') {
                    return Err(parse_err("Mutation operators (+=, -=, *=, /=) are not supported; bind a new value with let or use sum(...)."));
                }
                pos = next_pos;
                out.push(Tok::Plus);
            }
            '-' => {
                if bytes.get(pos + 1) == Some(&b'=') {
                    return Err(parse_err("Mutation operators (+=, -=, *=, /=) are not supported; bind a new value with let or use sum(...)."));
                }
                if bytes.get(pos + 1) == Some(&b'>') {
                    let rest = src[pos + 2..].trim_start();
                    let target_len = rest
                        .bytes()
                        .take_while(|b| b.is_ascii_alphanumeric() || *b == b'_')
                        .count();
                    let target = &rest[..target_len];
                    if !target.is_empty() && target.as_bytes()[0].is_ascii_alphabetic() {
                        return Err(parse_err(format!(
                            "Right-arrow assignment ('-> {target}') is not supported; bind with '{target} = ...' or 'let {target} = ...'."
                        )));
                    }
                    return Err(parse_err(
                        "'->' is not supported; use 'name = expr' or 'let name = expr' for bindings, or limit(f, a) for limits.",
                    ));
                }
                pos = next_pos;
                out.push(Tok::Minus);
            }
            '*' => {
                if bytes.get(pos + 1) == Some(&b'=') {
                    return Err(parse_err("Mutation operators (+=, -=, *=, /=) are not supported; bind a new value with let or use sum(...)."));
                }
                if bytes.get(pos + 1) == Some(&b'*') {
                    pos += 2;
                    out.push(Tok::Caret);
                } else {
                    pos = next_pos;
                    out.push(Tok::Star);
                }
            }
            '/' => {
                if bytes.get(pos + 1) == Some(&b'=') {
                    return Err(parse_err("Mutation operators (+=, -=, *=, /=) are not supported; bind a new value with let or use sum(...)."));
                }
                let compact = pos > 0
                    && bytes[pos - 1].is_ascii_digit()
                    && bytes.get(pos + 1).is_some_and(u8::is_ascii_digit);
                pos = next_pos;
                out.push(if compact { Tok::FracGlyph } else { Tok::Slash });
            }
            '^' => {
                pos = next_pos;
                out.push(Tok::Caret);
            }
            '=' => {
                if bytes.get(pos + 1) == Some(&b'=') {
                    pos += 2;
                    out.push(Tok::EqEq);
                } else {
                    pos = next_pos;
                    out.push(Tok::Eq);
                }
            }
            '!' => {
                if bytes.get(pos + 1) == Some(&b'=') {
                    pos += 2;
                    out.push(Tok::Ne);
                } else {
                    pos = next_pos;
                    out.push(Tok::Bang);
                }
            }
            '<' => {
                if bytes.get(pos + 1) == Some(&b'=') {
                    pos += 2;
                    out.push(Tok::Le);
                } else {
                    pos = next_pos;
                    out.push(Tok::Lt);
                }
            }
            '>' => {
                if bytes.get(pos + 1) == Some(&b'=') {
                    pos += 2;
                    out.push(Tok::Ge);
                } else {
                    pos = next_pos;
                    out.push(Tok::Gt);
                }
            }
            '&' if bytes.get(pos + 1) == Some(&b'&') => {
                pos += 2;
                out.push(Tok::And);
            }
            '|' if bytes.get(pos + 1) == Some(&b'|') => {
                pos += 2;
                out.push(Tok::Or);
            }
            '(' => {
                pos = next_pos;
                depth += 1;
                out.push(Tok::LParen);
            }
            ')' => {
                pos = next_pos;
                depth = depth.saturating_sub(1);
                out.push(Tok::RParen);
            }
            '[' => {
                pos = next_pos;
                depth += 1;
                out.push(Tok::LBracket);
            }
            ']' => {
                pos = next_pos;
                depth = depth.saturating_sub(1);
                out.push(Tok::RBracket);
            }
            '{' => {
                pos = next_pos;
                depth += 1;
                out.push(Tok::LBrace);
            }
            '}' => {
                pos = next_pos;
                depth = depth.saturating_sub(1);
                out.push(Tok::RBrace);
            }
            ',' => {
                if depth == 0
                    && pos > 0
                    && bytes[pos - 1].is_ascii_digit()
                    && bytes
                        .get(pos + 1..pos + 4)
                        .is_some_and(|s| s.iter().all(u8::is_ascii_digit))
                    && !bytes.get(pos + 4).is_some_and(u8::is_ascii_digit)
                {
                    return Err(parse_err(
                        "Do not use commas inside numbers (write 1000 instead of 1,000); add a space after ',' to separate expressions.",
                    ));
                }
                pos = next_pos;
                out.push(Tok::Comma);
            }
            '.' => {
                pos = next_pos;
                out.push(Tok::Dot);
            }
            ':' => {
                pos = next_pos;
                out.push(Tok::Colon);
            }
            ';' => {
                pos = next_pos;
                if depth == 0 && !matches!(out.last(), None | Some(Tok::Newline | Tok::Semi)) {
                    out.push(Tok::Semi);
                }
            }
            '"' | '\'' => {
                let quote = ch;
                pos = next_pos;
                let mut s = String::new();
                let mut closed = false;
                while pos < bytes.len() {
                    let c = src[pos..].chars().next().unwrap();
                    pos += c.len_utf8();
                    if c == quote {
                        closed = true;
                        break;
                    }
                    if c == '\\' {
                        let Some(esc) = src[pos..].chars().next() else {
                            return Err(parse_err("unterminated string escape"));
                        };
                        pos += esc.len_utf8();
                        match esc {
                            '\\' | '"' | '\'' => s.push(esc),
                            _ => return Err(parse_err(format!("unknown string escape '\\{esc}'"))),
                        }
                    } else {
                        s.push(c);
                    }
                }
                if !closed {
                    return Err(parse_err("unterminated string literal"));
                }
                out.push(Tok::Str(s));
            }
            '0'..='9' => {
                let start = pos;
                while pos < bytes.len() && bytes[pos].is_ascii_digit() {
                    pos += 1;
                }
                if bytes.get(pos) == Some(&b'.')
                    && bytes.get(pos + 1).is_some_and(u8::is_ascii_digit)
                {
                    pos += 1;
                    while pos < bytes.len() && bytes[pos].is_ascii_digit() {
                        pos += 1;
                    }
                }
                if matches!(bytes.get(pos), Some(b'e' | b'E')) {
                    pos += 1;
                    if matches!(bytes.get(pos), Some(b'+' | b'-')) {
                        pos += 1;
                    }
                    if !bytes.get(pos).is_some_and(u8::is_ascii_digit) {
                        return Err(parse_err("Expected digits for the power of ten."));
                    }
                    while pos < bytes.len() && bytes[pos].is_ascii_digit() {
                        pos += 1;
                    }
                }
                out.push(Tok::Number(src[start..pos].to_string()));
            }
            'a'..='z' | 'A'..='Z' | '_' => {
                let start = pos;
                while pos < bytes.len() && (bytes[pos].is_ascii_alphanumeric() || bytes[pos] == b'_') {
                    pos += 1;
                }
                let word = &src[start..pos];
                let tok = match word {
                    "let" => Tok::Let,
                    "if" => Tok::If,
                    "else" => Tok::Else,
                    "for" => Tok::For,
                    "in" => Tok::In,
                    "true" | "True" => Tok::True,
                    "false" | "False" => Tok::False,
                    "and" => Tok::And,
                    "or" => Tok::Or,
                    "not" => Tok::Not,
                    "while" => return Err(parse_err("Loops (while) are not supported; use a bounded comprehension [expr for k in range(a, b)] or sigma(...).")),
                    "def" | "lambda" => return Err(parse_err("User-defined functions are not supported; bind expressions with let or use map/filter/range.")),
                    "import" | "from" | "class" => return Err(parse_err("Imports and classes are not supported in math expressions.")),
                    _ => Tok::Ident(word.to_string()),
                };
                out.push(tok);
            }
            other => {
                return Err(parse_err(format!("unexpected character {other:?} at byte {pos}")));
            }
        }
        if out.len() > MAX_TOKENS {
            return Err(parse_err(format!("Use at most {MAX_TOKENS} tokens in a math program.")));
        }
    }
    Ok(out)
}

fn lex(src: &str) -> Result<Vec<Tok>, DslError> {
    let mut raw = lex_raw(src)?;
    // Accept solve({eq1, eq2}) as shorthand for solve([eq1, eq2]).
    if let [Tok::Ident(f), Tok::LParen, Tok::LBrace, rows @ .., Tok::RBrace, Tok::RParen] =
        raw.as_slice()
    {
        if f == "solve" && rows.iter().filter(|t| matches!(t, Tok::Eq | Tok::EqEq)).count() >= 2 {
            let end = raw.len() - 2;
            raw[2] = Tok::LBracket;
            raw[end] = Tok::RBracket;
        }
    }
    let mut out = Vec::with_capacity(raw.len() + 1);
    let mut idx = 0usize;
    while idx < raw.len() {
        let token = &raw[idx];
        let before = &raw[..idx];
        let tail = &raw[idx + 1..];
        let last = out.last();
        let adjacent = match (last, token) {
            (Some(Tok::Number(_) | Tok::RParen), Tok::Ident(_) | Tok::LParen | Tok::SqrtGlyph) => true,
            (Some(Tok::Ident(a)), Tok::Ident(b)) => {
                a == "PI" || b == "PI" || b == "pi"
            }
            (Some(Tok::Ident(a)), Tok::LParen) => {
                a == "PI" || is_single_letter_mul_paren(&raw, idx)
            }
            _ => false,
        };
        let at_stmt_start = matches!(last, None | Some(Tok::Newline | Tok::Semi));
        if adjacent {
            if matches!(
                before,
                [.., Tok::Caret, Tok::Number(_)] | [.., Tok::Caret, Tok::Minus, Tok::Number(_)]
            ) {
                return Err(parse_err("Group the power or the exponent before multiplying."));
            }
            out.push(Tok::Juxtapose);
        }
        let preceding = before.iter().rev().find(|t| !matches!(t, Tok::Minus));
        if let Some((value, used)) = try_mixed(&raw[idx..])? {
            if matches!(preceding, Some(Tok::Slash | Tok::Caret | Tok::SupCaret | Tok::FracGlyph)) {
                return Err(parse_err("Use parentheses around a mixed denominator or exponent."));
            }
            out.push(value);
            idx += used;
            continue;
        }
        if let (
            Some(Tok::DivGlyph),
            [Tok::Number(n), slash @ (Tok::FracGlyph | Tok::Slash), Tok::Number(d), after @ ..],
        ) = (preceding, &raw[idx..])
        {
            if *slash == Tok::Slash || !digits(n) || !digits(d) || needs_group_after_mixed_or_sqrt(after.first()) {
                return Err(parse_err("Group the divisor explicitly, as 2 ÷ (1/2)."));
            }
            out.push(Tok::Number(format!("{n}/{d}")));
            idx += 3;
            continue;
        }
        match token {
            Tok::DivGlyph | Tok::FracGlyph => out.push(Tok::Slash),
            Tok::SupCaret => out.push(Tok::Caret),
            Tok::Ident(name) if name == "pi" => out.push(Tok::Ident("PI".into())),
            Tok::SqrtGlyph => {
                out.push(Tok::Ident("sqrt".into()));
                if let [arg, after @ ..] = tail {
                    let radicand = match arg {
                        Tok::Number(_) => Some(arg.clone()),
                        Tok::Ident(pi) if pi == "PI" || pi == "pi" => Some(Tok::Ident("PI".into())),
                        _ => None,
                    };
                    if let Some(n) = radicand {
                        if needs_group_after_mixed_or_sqrt(after.first()) {
                            return Err(parse_err("Group the radicand explicitly, as √(2x) or √(2)*x."));
                        }
                        out.extend([Tok::LParen, n, Tok::RParen]);
                        idx += 2;
                        continue;
                    }
                }
                if !matches!(tail.first(), Some(Tok::LParen)) {
                    return Err(parse_err("Give √ a number or a parenthesized expression."));
                }
            }
            Tok::Comma if matches!(tail.first(), Some(Tok::RParen | Tok::RBracket)) => {
                return Err(parse_err("Missing argument."));
            }
            Tok::For => {
                if at_stmt_start {
                    return Err(parse_err(
                        "Loops (for ...) are not supported; use a bounded comprehension [expr for k in range(a, b)] or sigma(...).",
                    ));
                }
                out.push(Tok::For);
            }
            other => out.push(other.clone()),
        }
        idx += 1;
    }
    out.push(Tok::Eof);
    Ok(out)
}

// ---------- Model AST ----------

#[derive(Clone, Debug)]
struct MProgram {
    statements: Vec<MStmt>,
    result: MExpr,
}

#[derive(Clone, Debug)]
enum MStmt {
    Let { pattern: Pattern, value: MExpr },
    Assign { pattern: Pattern, value: MExpr },
    Expr(MExpr),
}

fn is_keep_or_extra_mstmt(stmt: &MStmt) -> bool {
    matches!(stmt, MStmt::Expr(MExpr::Call { name, .. }) if name == "keep" || name == "extra")
}

fn mexpr_uses_ident(expr: &MExpr, name: &str) -> bool {
    match expr {
        MExpr::Number(_) | MExpr::Str(_) | MExpr::Bool(_) => false,
        MExpr::Ident(n) => n == name,
        MExpr::List(xs) | MExpr::Tuple(xs) => xs.iter().any(|e| mexpr_uses_ident(e, name)),
        MExpr::Field { target, .. } => mexpr_uses_ident(target, name),
        MExpr::Index { target, index } => {
            mexpr_uses_ident(target, name) || mexpr_uses_ident(index, name)
        }
        MExpr::Unary { expr, .. } => mexpr_uses_ident(expr, name),
        MExpr::Binary { left, right, .. } => {
            mexpr_uses_ident(left, name) || mexpr_uses_ident(right, name)
        }
        MExpr::Chain { first, rest } => {
            mexpr_uses_ident(first, name) || rest.iter().any(|(_, e)| mexpr_uses_ident(e, name))
        }
        MExpr::Call { args, .. } => args.iter().any(|e| mexpr_uses_ident(e, name)),
        MExpr::If { cond, then_branch, else_branch } => {
            mexpr_uses_ident(cond, name)
                || mexpr_uses_ident(then_branch, name)
                || mexpr_uses_ident(else_branch, name)
        }
        MExpr::ListComp { body, var, iter, cond }
        | MExpr::CallComp { body, var, iter, cond, .. } => {
            mexpr_uses_ident(iter, name)
                || (var != name
                    && (mexpr_uses_ident(body, name)
                        || cond.as_deref().is_some_and(|c| mexpr_uses_ident(c, name))))
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum RelOp {
    Eq,
    EqEq,
    Ne,
    Lt,
    Le,
    Gt,
    Ge,
}

impl RelOp {
    fn as_bin(self) -> BinOp {
        match self {
            RelOp::Eq | RelOp::EqEq => BinOp::Eq,
            RelOp::Ne => BinOp::Ne,
            RelOp::Lt => BinOp::Lt,
            RelOp::Le => BinOp::Le,
            RelOp::Gt => BinOp::Gt,
            RelOp::Ge => BinOp::Ge,
        }
    }
    fn as_str(self) -> &'static str {
        match self {
            RelOp::Eq => "=",
            RelOp::EqEq => "==",
            RelOp::Ne => "!=",
            RelOp::Lt => "<",
            RelOp::Le => "<=",
            RelOp::Gt => ">",
            RelOp::Ge => ">=",
        }
    }
}

#[derive(Clone, Debug)]
enum MExpr {
    Number(Rational),
    Str(String),
    Bool(bool),
    Ident(String),
    List(Vec<MExpr>),
    Tuple(Vec<MExpr>),
    Field { target: Box<MExpr>, name: String },
    Index { target: Box<MExpr>, index: Box<MExpr> },
    Unary { op: UnaryOp, expr: Box<MExpr> },
    Binary { op: BinOp, left: Box<MExpr>, right: Box<MExpr> },
    Chain { first: Box<MExpr>, rest: Vec<(RelOp, MExpr)> },
    Call { name: String, args: Vec<MExpr> },
    If { cond: Box<MExpr>, then_branch: Box<MExpr>, else_branch: Box<MExpr> },
    ListComp { body: Box<MExpr>, var: String, iter: Box<MExpr>, cond: Option<Box<MExpr>> },
    CallComp { func: String, body: Box<MExpr>, var: String, iter: Box<MExpr>, cond: Option<Box<MExpr>> },
}

// ---------- Parser ----------

struct Parser {
    tokens: Vec<Tok>,
    pos: usize,
    depth: usize,
}

impl Parser {
    fn new(tokens: Vec<Tok>) -> Self {
        Self { tokens, pos: 0, depth: 0 }
    }
    fn peek(&self) -> &Tok {
        self.tokens.get(self.pos).unwrap_or(&Tok::Eof)
    }
    fn peek_at(&self, offset: usize) -> &Tok {
        self.tokens.get(self.pos + offset).unwrap_or(&Tok::Eof)
    }
    fn bump(&mut self) -> Tok {
        let t = self.peek().clone();
        if self.pos < self.tokens.len() {
            self.pos += 1;
        }
        t
    }
    fn expect(&mut self, expected: &Tok) -> Result<(), DslError> {
        let got = self.bump();
        if &got == expected {
            Ok(())
        } else {
            Err(parse_err(format!("expected {expected:?}, found {got:?}")))
        }
    }
    fn skip_seps(&mut self) {
        while matches!(self.peek(), Tok::Newline | Tok::Semi) {
            self.bump();
        }
    }
    fn enter(&mut self) -> Result<(), DslError> {
        self.depth += 1;
        if self.depth > MAX_DEPTH {
            return Err(parse_err(format!("Use at most {MAX_DEPTH} levels in a math expression.")));
        }
        Ok(())
    }

    fn parse_program(&mut self) -> Result<MProgram, DslError> {
        self.skip_seps();
        let mut raw_stmts = Vec::new();
        while self.peek() != &Tok::Eof {
            let stmt = self.parse_stmt()?;
            match stmt {
                MStmt::Let { .. } | MStmt::Assign { .. } if self.peek() == &Tok::Comma => {
                    raw_stmts.push(stmt);
                    self.bump();
                    if matches!(self.peek(), Tok::Eof | Tok::Newline | Tok::Semi | Tok::Comma) {
                        return Err(parse_err("Expected another binding or final expression after ','."));
                    }
                    continue;
                }
                MStmt::Expr(first) if self.peek() == &Tok::Comma => {
                    let mut items = vec![first];
                    while self.peek() == &Tok::Comma {
                        self.bump();
                        if matches!(self.peek(), Tok::Eof | Tok::Newline | Tok::Semi | Tok::Comma) {
                            return Err(parse_err("Expected an expression after ','."));
                        }
                        if matches!(self.peek(), Tok::Let)
                            || (matches!(self.peek(), Tok::Ident(_)) && self.peek_at(1) == &Tok::Eq)
                        {
                            return Err(parse_err(
                                "Put bindings before value expressions, separated by ';' or newlines.",
                            ));
                        }
                        items.push(self.parse_expr()?);
                    }
                    raw_stmts.push(MStmt::Expr(MExpr::Tuple(items)));
                }
                other => raw_stmts.push(other),
            }
            if matches!(self.peek(), Tok::Newline | Tok::Semi) {
                self.skip_seps();
            } else {
                break;
            }
        }
        if self.peek() != &Tok::Eof {
            return Err(parse_err(format!("unexpected token {:?}", self.peek())));
        }
        let Some(last) = raw_stmts.pop() else {
            return Err(parse_err("Expected a math expression."));
        };
        let mut prior_bound = HashSet::new();
        let mut statements = Vec::with_capacity(raw_stmts.len());
        for (idx, stmt) in raw_stmts.into_iter().enumerate() {
            match stmt {
                MStmt::Let { pattern, value } => {
                    match &pattern {
                        Pattern::Ident(n) => {
                            prior_bound.insert(n.clone());
                        }
                        Pattern::Tuple(ns) => {
                            prior_bound.extend(ns.iter().cloned());
                        }
                    }
                    statements.push(MStmt::Let { pattern, value });
                }
                MStmt::Assign { pattern, value } => {
                    if matches!(
                        &value,
                        MExpr::Chain { rest, .. } if rest.iter().any(|(op, _)| *op == RelOp::Eq)
                    ) {
                        return Err(parse_err(
                            "Chained assignment is not supported; put each binding on its own line.",
                        ));
                    }
                    match &pattern {
                        Pattern::Ident(n) => {
                            prior_bound.insert(n.clone());
                        }
                        Pattern::Tuple(ns) => {
                            prior_bound.extend(ns.iter().cloned());
                        }
                    }
                    statements.push(MStmt::Let { pattern, value });
                }
                MStmt::Expr(_) if is_keep_or_extra_mstmt(&stmt) => {
                    statements.push(stmt);
                }
                MStmt::Expr(_) => {
                    return Err(parse_err(format!(
                        "statement {} works something out and does nothing with it; bind it with name = ... (or let name = ...), keep it with keep(\"name\", expr), or return multiple values as a tuple (a, b) or list [a, b].",
                        idx + 1
                    )));
                }
            }
        }
        let result = match last {
            MStmt::Expr(e) => e,
            MStmt::Let { .. } => {
                return Err(parse_err(
                    "A program cannot end with a 'let' binding; put the final expression on the last line.",
                ));
            }
            MStmt::Assign { pattern: Pattern::Tuple(_), .. } => {
                return Err(parse_err(
                    "A program cannot end with a tuple binding; put the final expression on the last line.",
                ));
            }
            MStmt::Assign { pattern: Pattern::Ident(name), value } => {
                if prior_bound.contains(&name) {
                    return Err(parse_err(format!(
                        "'{name}' is already bound (re-assignment is not allowed); use '==' to compare or put the final expression on the last line."
                    )));
                }
                if matches!(
                    name.as_str(),
                    "figure" | "given" | "kept" | "answer" | "language" | "factor"
                ) || crate::analyze::builtin_arity(&name).is_some()
                {
                    return Err(DslError::Static(format!(
                        "let {name} = ...: {name} already means something in a check. Give the value a name of its own"
                    )));
                }
                if name.len() > 1 && !matches!(name.as_str(), "PI" | "E" | "I") {
                    return Err(parse_err(format!(
                        "A program cannot end with a binding '{name} = ...'; put '{name}' on the last line."
                    )));
                }
                if !statements.is_empty()
                    && !matches!(name.as_str(), "PI" | "E" | "I")
                    && !mexpr_uses_ident(&value, &name)
                {
                    return Err(parse_err(format!(
                        "A program cannot end with a binding '{name} = ...'; put '{name}' on the last line."
                    )));
                }
                match value {
                    MExpr::Chain { first, mut rest } => {
                        rest.insert(0, (RelOp::Eq, *first));
                        MExpr::Chain {
                            first: Box::new(MExpr::Ident(name)),
                            rest,
                        }
                    }
                    other => MExpr::Chain {
                        first: Box::new(MExpr::Ident(name)),
                        rest: vec![(RelOp::Eq, other)],
                    },
                }
            }
        };
        Ok(MProgram { statements, result })
    }

    fn try_tuple_assign_lhs(&mut self) -> Option<Vec<String>> {
        let save = self.pos;
        if self.peek() != &Tok::LParen {
            return None;
        }
        self.bump();
        let mut names = Vec::new();
        while self.peek() != &Tok::RParen {
            match self.bump() {
                Tok::Ident(n) => names.push(n),
                _ => {
                    self.pos = save;
                    return None;
                }
            }
            if self.peek() == &Tok::Comma {
                self.bump();
            } else {
                break;
            }
        }
        if names.len() < 2 || self.peek() != &Tok::RParen {
            self.pos = save;
            return None;
        }
        self.bump();
        if self.peek() != &Tok::Eq {
            self.pos = save;
            return None;
        }
        Some(names)
    }

    fn parse_stmt(&mut self) -> Result<MStmt, DslError> {
        if self.peek() == &Tok::Let {
            self.bump();
            let pattern = if self.peek() == &Tok::LParen {
                self.bump();
                let mut names = Vec::new();
                while self.peek() != &Tok::RParen {
                    match self.bump() {
                        Tok::Ident(n) => names.push(n),
                        other => return Err(parse_err(format!("expected identifier in tuple binding, found {other:?}"))),
                    }
                    if self.peek() == &Tok::Comma {
                        self.bump();
                    } else {
                        break;
                    }
                }
                self.expect(&Tok::RParen)?;
                if names.len() < 2 {
                    return Err(parse_err("Tuple binding expects at least two names."));
                }
                Pattern::Tuple(names)
            } else {
                match self.bump() {
                    Tok::Ident(n) => Pattern::Ident(n),
                    other => return Err(parse_err(format!("expected identifier after 'let', found {other:?}"))),
                }
            };
            self.expect(&Tok::Eq)?;
            let value = self.parse_expr()?;
            return Ok(MStmt::Let { pattern, value });
        }
        if matches!(self.peek(), Tok::Ident(_)) && self.peek_at(1) == &Tok::Eq {
            let Tok::Ident(name) = self.bump() else { unreachable!() };
            self.bump();
            let value = self.parse_expr()?;
            return Ok(MStmt::Assign { pattern: Pattern::Ident(name), value });
        }
        if self.peek() == &Tok::LParen {
            if let Some(names) = self.try_tuple_assign_lhs() {
                self.expect(&Tok::Eq)?;
                let value = self.parse_expr()?;
                return Ok(MStmt::Assign { pattern: Pattern::Tuple(names), value });
            }
        }
        Ok(MStmt::Expr(self.parse_expr()?))
    }

    fn parse_expr(&mut self) -> Result<MExpr, DslError> {
        self.enter()?;
        let out = self.parse_expr_inner();
        self.depth -= 1;
        out
    }

    fn parse_if_call(&mut self) -> Result<MExpr, DslError> {
        let args = self.parse_call_args()?;
        if args.len() != 3 {
            return Err(parse_err(
                "if(cond, then_value, else_value) takes exactly 3 arguments (else is required).",
            ));
        }
        let mut it = args.into_iter();
        Ok(MExpr::If {
            cond: Box::new(it.next().unwrap()),
            then_branch: Box::new(it.next().unwrap()),
            else_branch: Box::new(it.next().unwrap()),
        })
    }

    fn parse_expr_inner(&mut self) -> Result<MExpr, DslError> {
        if self.peek() == &Tok::If {
            self.bump();
            if self.peek() == &Tok::LParen {
                return self.parse_if_call();
            }
            let cond = self.parse_or()?;
            if self.peek() != &Tok::LBrace {
                return Err(parse_err(
                    "write a choice as if cond { then_value } else { else_value }, then_value if cond else else_value, or if(cond, then_value, else_value)",
                ));
            }
            self.expect(&Tok::LBrace)?;
            self.skip_seps();
            let then_branch = self.parse_expr()?;
            self.skip_seps();
            self.expect(&Tok::RBrace)?;
            if self.peek() != &Tok::Else {
                return Err(parse_err("An if expression requires an else branch."));
            }
            self.bump();
            self.expect(&Tok::LBrace)?;
            self.skip_seps();
            let else_branch = self.parse_expr()?;
            self.skip_seps();
            self.expect(&Tok::RBrace)?;
            return Ok(MExpr::If {
                cond: Box::new(cond),
                then_branch: Box::new(then_branch),
                else_branch: Box::new(else_branch),
            });
        }
        let first = self.parse_or()?;
        if self.peek() == &Tok::If {
            self.bump();
            let cond = self.parse_or()?;
            if self.peek() != &Tok::Else {
                return Err(parse_err("write a conditional as then_value if cond else else_value (else is required)."));
            }
            self.bump();
            let else_branch = self.parse_expr()?;
            return Ok(MExpr::If {
                cond: Box::new(cond),
                then_branch: Box::new(first),
                else_branch: Box::new(else_branch),
            });
        }
        Ok(first)
    }

    fn parse_or(&mut self) -> Result<MExpr, DslError> {
        let mut left = self.parse_and()?;
        while self.peek() == &Tok::Or {
            self.bump();
            let right = self.parse_and()?;
            left = MExpr::Binary { op: BinOp::Or, left: Box::new(left), right: Box::new(right) };
        }
        Ok(left)
    }

    fn parse_and(&mut self) -> Result<MExpr, DslError> {
        let mut left = self.parse_comparison()?;
        while self.peek() == &Tok::And {
            self.bump();
            let right = self.parse_comparison()?;
            left = MExpr::Binary { op: BinOp::And, left: Box::new(left), right: Box::new(right) };
        }
        Ok(left)
    }

    fn parse_comparison(&mut self) -> Result<MExpr, DslError> {
        let first = self.parse_add()?;
        let mut rest = Vec::new();
        loop {
            let op = match self.peek() {
                Tok::Eq => RelOp::Eq,
                Tok::EqEq => RelOp::EqEq,
                Tok::Ne => RelOp::Ne,
                Tok::Lt => RelOp::Lt,
                Tok::Le => RelOp::Le,
                Tok::Gt => RelOp::Gt,
                Tok::Ge => RelOp::Ge,
                _ => break,
            };
            self.bump();
            if rest.len() >= MAX_CHAIN {
                return Err(parse_err(format!("At most {MAX_CHAIN} chained comparisons are allowed.")));
            }
            rest.push((op, self.parse_add()?));
        }
        if rest.is_empty() {
            Ok(first)
        } else {
            Ok(MExpr::Chain { first: Box::new(first), rest })
        }
    }

    fn parse_add(&mut self) -> Result<MExpr, DslError> {
        let mut left = self.parse_mul()?;
        loop {
            let op = match self.peek() {
                Tok::Plus => BinOp::Add,
                Tok::Minus => BinOp::Sub,
                _ => break,
            };
            self.bump();
            let right = self.parse_mul()?;
            left = MExpr::Binary { op, left: Box::new(left), right: Box::new(right) };
        }
        Ok(left)
    }

    fn parse_mul(&mut self) -> Result<MExpr, DslError> {
        let mut left = self.parse_unary()?;
        loop {
            let op = match self.peek() {
                Tok::Star | Tok::Juxtapose => BinOp::Mul,
                Tok::Slash => BinOp::Div,
                _ => break,
            };
            self.bump();
            let right = self.parse_unary()?;
            if op == BinOp::Div && self.peek() == &Tok::Juxtapose {
                return Err(DslError::Static("Ambiguous product after division. Write (1/2)*x or 1/(2x).".into()));
            }
            left = MExpr::Binary { op, left: Box::new(left), right: Box::new(right) };
        }
        Ok(left)
    }

    fn parse_unary(&mut self) -> Result<MExpr, DslError> {
        self.enter()?;
        let out = match self.peek() {
            Tok::Minus => {
                self.bump();
                Ok(MExpr::Unary { op: UnaryOp::Neg, expr: Box::new(self.parse_unary()?) })
            }
            Tok::Bang | Tok::Not => {
                self.bump();
                Ok(MExpr::Unary { op: UnaryOp::Not, expr: Box::new(self.parse_unary()?) })
            }
            _ => self.parse_pow(),
        };
        self.depth -= 1;
        out
    }

    fn parse_pow(&mut self) -> Result<MExpr, DslError> {
        let base = self.parse_postfix()?;
        if self.peek() == &Tok::Caret {
            self.bump();
            let exp = self.parse_unary()?;
            Ok(MExpr::Binary { op: BinOp::Pow, left: Box::new(base), right: Box::new(exp) })
        } else {
            Ok(base)
        }
    }

    fn parse_postfix(&mut self) -> Result<MExpr, DslError> {
        let mut expr = self.parse_primary()?;
        loop {
            match self.peek() {
                Tok::Dot => {
                    self.bump();
                    let name = match self.bump() {
                        Tok::Ident(n) => n,
                        other => return Err(parse_err(format!("expected field name after '.', found {other:?}"))),
                    };
                    if self.peek() == &Tok::LParen {
                        let args = self.parse_call_args()?;
                        let call_name = if let MExpr::Ident(ref f) = expr {
                            if name == "all" && matches!(f.as_str(), "asin" | "acos" | "atan")
                                || f == "Complex" && matches!(name.as_str(), "root" | "polar")
                            {
                                format!("{f}.{name}")
                            } else {
                                format!(".{name}")
                            }
                        } else {
                            format!(".{name}")
                        };
                        let full_args = if call_name.starts_with('.') {
                            let mut v = Vec::with_capacity(args.len() + 1);
                            v.push(expr);
                            v.extend(args);
                            v
                        } else {
                            args
                        };
                        expr = MExpr::Call { name: call_name, args: full_args };
                    } else {
                        expr = MExpr::Field { target: Box::new(expr), name };
                    }
                }
                Tok::LBracket => {
                    self.bump();
                    let index = self.parse_expr()?;
                    self.expect(&Tok::RBracket)?;
                    expr = MExpr::Index { target: Box::new(expr), index: Box::new(index) };
                }
                _ => break,
            }
        }
        Ok(expr)
    }

    fn parse_call_args(&mut self) -> Result<Vec<MExpr>, DslError> {
        self.expect(&Tok::LParen)?;
        let mut args = Vec::new();
        while self.peek() != &Tok::RParen {
            args.push(self.parse_expr()?);
            if self.peek() == &Tok::Comma {
                self.bump();
                if self.peek() == &Tok::RParen {
                    return Err(parse_err("Missing argument."));
                }
            } else {
                break;
            }
        }
        self.expect(&Tok::RParen)?;
        Ok(args)
    }

    fn parse_comp_tail(&mut self, close: &Tok) -> Result<(String, MExpr, Option<Box<MExpr>>), DslError> {
        self.expect(&Tok::For)?;
        let var = match self.bump() {
            Tok::Ident(n) => n,
            other => return Err(parse_err(format!("expected comprehension variable name, found {other:?}"))),
        };
        self.expect(&Tok::In)?;
        let iter = self.parse_or()?;
        let cond = if self.peek() == &Tok::If {
            self.bump();
            Some(Box::new(self.parse_or()?))
        } else {
            None
        };
        if self.peek() == &Tok::For {
            return Err(parse_err(
                "Only one 'for' clause is supported in a comprehension; nest map(...) or reduce with sigma(...)/solve(...).",
            ));
        }
        self.expect(close)?;
        Ok((var, iter, cond))
    }

    fn parse_primary(&mut self) -> Result<MExpr, DslError> {
        self.enter()?;
        let out = self.parse_primary_inner();
        self.depth -= 1;
        out
    }

    fn parse_primary_inner(&mut self) -> Result<MExpr, DslError> {
        match self.bump() {
            Tok::Number(raw) => Ok(MExpr::Number(Rational::parse(&raw)?)),
            Tok::Str(s) => Ok(MExpr::Str(s)),
            Tok::True => Ok(MExpr::Bool(true)),
            Tok::False => Ok(MExpr::Bool(false)),
            Tok::If => {
                if self.peek() != &Tok::LParen {
                    return Err(parse_err(
                        "write a choice as if cond { then_value } else { else_value }, then_value if cond else else_value, or if(cond, then_value, else_value)",
                    ));
                }
                self.parse_if_call()
            }
            Tok::Ident(name) => {
                if self.peek() == &Tok::LParen {
                    if name.len() == 1
                        && name.as_bytes()[0].is_ascii_alphabetic()
                        && !matches!(name.as_str(), "P" | "F")
                    {
                        return Err(DslError::Static(
                            "Single-letter variable followed by '(' multiplies by one parenthesized expression; user-defined functions are not supported.".into(),
                        ));
                    }
                    if matches!(
                        name.as_str(),
                        "sum" | "prod" | "len" | "min" | "max" | "mean" | "median"
                    ) {
                        let save = self.pos;
                        self.bump(); // (
                        if self.peek() != &Tok::RParen {
                            if let Ok(body) = self.parse_expr() {
                                if self.peek() == &Tok::For {
                                    let (var, iter, cond) = self.parse_comp_tail(&Tok::RParen)?;
                                    return Ok(MExpr::CallComp {
                                        func: name,
                                        body: Box::new(body),
                                        var,
                                        iter: Box::new(iter),
                                        cond,
                                    });
                                }
                            }
                        }
                        self.pos = save;
                    }
                    let args = self.parse_call_args()?;
                    Ok(MExpr::Call { name, args })
                } else {
                    Ok(MExpr::Ident(name))
                }
            }
            Tok::LParen => {
                if self.peek() == &Tok::RParen {
                    return Err(parse_err("Empty parentheses are not allowed."));
                }
                let first = self.parse_expr()?;
                if self.peek() == &Tok::Comma {
                    self.bump();
                    let mut items = vec![first];
                    while self.peek() != &Tok::RParen {
                        items.push(self.parse_expr()?);
                        if self.peek() == &Tok::Comma {
                            self.bump();
                        } else {
                            break;
                        }
                    }
                    self.expect(&Tok::RParen)?;
                    Ok(MExpr::Tuple(items))
                } else {
                    self.expect(&Tok::RParen)?;
                    Ok(first)
                }
            }
            Tok::LBracket => {
                if self.peek() == &Tok::RBracket {
                    self.bump();
                    return Ok(MExpr::List(vec![]));
                }
                let save = self.pos;
                if let Ok(body) = self.parse_expr() {
                    if self.peek() == &Tok::For {
                        let (var, iter, cond) = self.parse_comp_tail(&Tok::RBracket)?;
                        return Ok(MExpr::ListComp {
                            body: Box::new(body),
                            var,
                            iter: Box::new(iter),
                            cond,
                        });
                    }
                }
                self.pos = save;
                let mut items = Vec::new();
                while self.peek() != &Tok::RBracket {
                    items.push(self.parse_expr()?);
                    if self.peek() == &Tok::Comma {
                        self.bump();
                        if self.peek() == &Tok::RBracket {
                            return Err(parse_err("Missing argument."));
                        }
                    } else {
                        break;
                    }
                }
                self.expect(&Tok::RBracket)?;
                Ok(MExpr::List(items))
            }
            other => {
                if other == Tok::Colon || (other == Tok::Ident("".into()) && self.peek_at(0) == &Tok::Colon) {
                    return Err(parse_err("Unexpected ':' in math expression."));
                }
                Err(parse_err(format!("unexpected token {other:?} where a value is expected")))
            }
        }
    }
}

// ---------- Lowerer ----------

struct Lowerer {
    bound: HashSet<String>,
    symbolic: HashSet<String>,
    rename: HashMap<String, String>,
    next_id: usize,
    depth: usize,
}

impl Lowerer {
    fn new() -> Self {
        Self {
            bound: HashSet::new(),
            symbolic: HashSet::new(),
            rename: HashMap::new(),
            next_id: 0,
            depth: 0,
        }
    }

    fn fresh_name(&mut self, prefix: &str) -> String {
        loop {
            let candidate = format!("_{prefix}{}", self.next_id);
            self.next_id += 1;
            if !self.bound.contains(&candidate) && !self.rename.values().any(|v| v == &candidate) {
                return candidate;
            }
        }
    }

    fn is_symbolic(&self, expr: &Expr) -> bool {
        match expr {
            Expr::Ident(n) => self.symbolic.contains(n),
            Expr::Call { name, args } => {
                if name == "P" {
                    return true;
                }
                if matches!(
                    name.as_str(),
                    "sin" | "cos" | "tan" | "cot" | "sec" | "csc"
                        | "asin" | "acos" | "atan" | "ln" | "log" | "exp"
                        | "sqrt" | "abs" | "derivative" | ".derivative" | ".antiderivative"
                ) {
                    return args.iter().any(|a| self.is_symbolic(a));
                }
                false
            }
            Expr::Unary { expr, .. } => self.is_symbolic(expr),
            Expr::Binary { op, left, right } => {
                matches!(op, BinOp::Add | BinOp::Sub | BinOp::Mul | BinOp::Div | BinOp::Pow)
                    && (self.is_symbolic(left) || self.is_symbolic(right))
            }
            _ => false,
        }
    }

    fn lower_program(&mut self, prog: MProgram) -> Result<Program, DslError> {
        let mut statements = Vec::with_capacity(prog.statements.len());
        for stmt in prog.statements {
            match stmt {
                MStmt::Let { pattern, value } | MStmt::Assign { pattern, value } => {
                    let lowered = self.lower_expr(value, false)?;
                    match &pattern {
                        Pattern::Ident(name) => {
                            if self.is_symbolic(&lowered) {
                                self.symbolic.insert(name.clone());
                            }
                            self.bound.insert(name.clone());
                        }
                        Pattern::Tuple(names) => {
                            for n in names {
                                self.bound.insert(n.clone());
                            }
                        }
                    }
                    statements.push(Stmt::Let { pattern, value: lowered });
                }
                MStmt::Expr(e) => {
                    statements.push(Stmt::Expr(self.lower_expr(e, false)?));
                }
            }
        }
        let result = self.lower_expr(prog.result, false)?;
        Ok(Program { statements, result })
    }

    fn lower_chain(
        &mut self,
        first: MExpr,
        rest: Vec<(RelOp, MExpr)>,
        in_bool: bool,
    ) -> Result<Expr, DslError> {
        if rest.len() == 1 {
            let (op, rhs) = rest.into_iter().next().unwrap();
            if in_bool && op == RelOp::Eq {
                return Err(parse_err("Use '==' for Boolean equality in conditions, not '='."));
            }
            let l = self.lower_expr(first, false)?;
            let r = self.lower_expr(rhs, false)?;
            if in_bool || matches!(op, RelOp::EqEq | RelOp::Ne) {
                return Ok(Expr::Binary {
                    op: op.as_bin(),
                    left: Box::new(l),
                    right: Box::new(r),
                });
            }
            let sym = self.is_symbolic(&l) || self.is_symbolic(&r);
            if !sym {
                return Ok(Expr::Binary {
                    op: op.as_bin(),
                    left: Box::new(l),
                    right: Box::new(r),
                });
            }
            return if op == RelOp::Eq {
                Ok(Expr::Call {
                    name: "solve".into(),
                    args: vec![Expr::Call { name: "Equation".into(), args: vec![l, r] }],
                })
            } else {
                Ok(Expr::Call {
                    name: "solve_ineq".into(),
                    args: vec![l, r, Expr::Str(op.as_str().into())],
                })
            };
        }

        // Chained comparison: e0 op1 e1 op2 e2 ...
        let mut exprs = Vec::with_capacity(rest.len() + 1);
        exprs.push(self.lower_expr(first, false)?);
        let mut ops = Vec::with_capacity(rest.len());
        for (op, e) in rest {
            if in_bool && op == RelOp::Eq {
                return Err(parse_err("Use '==' for Boolean equality in conditions, not '='."));
            }
            ops.push(op);
            exprs.push(self.lower_expr(e, false)?);
        }
        let any_sym = exprs.iter().any(|e| self.is_symbolic(e));
        if any_sym && !in_bool {
            if !ops.iter().all(|o| matches!(o, RelOp::Lt | RelOp::Le | RelOp::Gt | RelOp::Ge)) {
                return Err(parse_err(
                    "Chained symbolic comparisons support only <, <=, >, >= (not = or !=).",
                ));
            }
            let mut acc = Expr::Call {
                name: "solve_ineq".into(),
                args: vec![
                    exprs[0].clone(),
                    exprs[1].clone(),
                    Expr::Str(ops[0].as_str().into()),
                ],
            };
            for i in 1..ops.len() {
                let next = Expr::Call {
                    name: "solve_ineq".into(),
                    args: vec![
                        exprs[i].clone(),
                        exprs[i + 1].clone(),
                        Expr::Str(ops[i].as_str().into()),
                    ],
                };
                acc = Expr::Call { name: ".and".into(), args: vec![acc, next] };
            }
            return Ok(acc);
        }
        if ops.iter().any(|o| *o == RelOp::Eq) {
            return Err(parse_err(
                "Chained equality (=) is ambiguous; use '==' for Boolean comparisons or split equations.",
            ));
        }
        let mut acc = Expr::Binary {
            op: ops[0].as_bin(),
            left: Box::new(exprs[0].clone()),
            right: Box::new(exprs[1].clone()),
        };
        for i in 1..ops.len() {
            let next = Expr::Binary {
                op: ops[i].as_bin(),
                left: Box::new(exprs[i].clone()),
                right: Box::new(exprs[i + 1].clone()),
            };
            acc = Expr::Binary { op: BinOp::And, left: Box::new(acc), right: Box::new(next) };
        }
        Ok(acc)
    }

    fn lower_comp(
        &mut self,
        body: MExpr,
        var: String,
        iter: MExpr,
        cond: Option<Box<MExpr>>,
    ) -> Result<Expr, DslError> {
        let lowered_iter = self.lower_expr(iter, false)?;
        let actual_var = if self.bound.contains(&var)
            || crate::analyze::BUILTIN_CONSTS.contains(&var.as_str())
            || crate::analyze::builtin_arity(&var).is_some()
            || matches!(var.as_str(), "figure" | "given" | "kept" | "answer" | "language")
        {
            self.fresh_name("c")
        } else {
            var.clone()
        };
        let newly_bound = self.bound.insert(actual_var.clone());
        let old_sym = self.symbolic.remove(&actual_var);
        let old_rename = if actual_var != var {
            self.rename.insert(var.clone(), actual_var.clone())
        } else {
            None
        };
        let seq = if let Some(pred) = cond {
            let lowered_pred = self.lower_expr(*pred, true)?;
            Expr::Call {
                name: "filter".into(),
                args: vec![lowered_iter, Expr::Str(actual_var.clone()), lowered_pred],
            }
        } else {
            lowered_iter
        };
        let lowered_body = self.lower_expr(body, false)?;
        if actual_var != var {
            if let Some(prev) = old_rename {
                self.rename.insert(var, prev);
            } else {
                self.rename.remove(&var);
            }
        }
        if newly_bound {
            self.bound.remove(&actual_var);
        }
        if old_sym {
            self.symbolic.insert(actual_var.clone());
        }
        Ok(Expr::Call {
            name: "map".into(),
            args: vec![seq, Expr::Str(actual_var), lowered_body],
        })
    }

    fn collect_expr_vars(&self, expr: &Expr, out: &mut Vec<String>) {
        match expr {
            Expr::Call { name, args } if name == "P" => {
                if let [Expr::Str(v)] = args.as_slice() {
                    if v.len() == 1 && !out.contains(v) {
                        out.push(v.clone());
                    }
                }
            }
            Expr::Call { args, .. } | Expr::List(args) | Expr::Tuple(args) => {
                for a in args {
                    self.collect_expr_vars(a, out);
                }
            }
            Expr::Unary { expr, .. } | Expr::Field { target: expr, .. } => {
                self.collect_expr_vars(expr, out);
            }
            Expr::Binary { left, right, .. }
            | Expr::Index { target: left, index: right } => {
                self.collect_expr_vars(left, out);
                self.collect_expr_vars(right, out);
            }
            Expr::If { cond, then_branch, else_branch } => {
                self.collect_expr_vars(cond, out);
                self.collect_expr_vars(then_branch, out);
                self.collect_expr_vars(else_branch, out);
            }
            _ => {}
        }
    }

    fn has_symbolic_ident(&self, expr: &Expr) -> bool {
        match expr {
            Expr::Ident(n) => self.symbolic.contains(n),
            Expr::Call { args, .. } | Expr::List(args) | Expr::Tuple(args) => {
                args.iter().any(|a| self.has_symbolic_ident(a))
            }
            Expr::Unary { expr, .. } | Expr::Field { target: expr, .. } => {
                self.has_symbolic_ident(expr)
            }
            Expr::Binary { left, right, .. }
            | Expr::Index { target: left, index: right } => {
                self.has_symbolic_ident(left) || self.has_symbolic_ident(right)
            }
            Expr::If { cond, then_branch, else_branch } => {
                self.has_symbolic_ident(cond)
                    || self.has_symbolic_ident(then_branch)
                    || self.has_symbolic_ident(else_branch)
            }
            _ => false,
        }
    }

    fn extract_var_name(&self, arg: &MExpr, fn_name: &str, hint: &str) -> Result<String, DslError> {
        match arg {
            MExpr::Ident(v)
                if !matches!(v.as_str(), "PI" | "E" | "I" | "e" | "i")
                    && math_engine_core::symbols::one(v).is_some() =>
            {
                Ok(v.clone())
            }
            MExpr::Str(v)
                if !matches!(v.as_str(), "PI" | "E" | "I")
                    && math_engine_core::symbols::one(v).is_some() =>
            {
                Ok(v.clone())
            }
            _ => Err(DslError::Static(format!("{fn_name}: {hint}"))),
        }
    }

    fn lower_with_symbolic_var(&mut self, expr: MExpr, var: &str) -> Result<Expr, DslError> {
        let was_bound = self.bound.remove(var);
        let was_sym = self.symbolic.remove(var);
        let old_rename = self.rename.remove(var);
        let res = self.lower_expr(expr, false);
        if was_bound {
            self.bound.insert(var.to_string());
        }
        if was_sym {
            self.symbolic.insert(var.to_string());
        }
        if let Some(prev) = old_rename {
            self.rename.insert(var.to_string(), prev);
        }
        res
    }

    fn lower_system(&mut self, rows: Vec<MExpr>, vars: Option<Vec<MExpr>>) -> Result<Expr, DslError> {
        let invalid = || parse_err("Give 2 to 16 linear equations with one distinct variable per equation.");
        if !(2..=16).contains(&rows.len()) {
            return Err(invalid());
        }
        let mut eqs = Vec::with_capacity(rows.len());
        let mut found_vars = Vec::new();
        let mut explicit = 0usize;
        let mut any_sym_ident = false;
        for row in rows {
            let (l, r) = match row {
                MExpr::Chain { first, mut rest } if rest.len() == 1 && matches!(rest[0].0, RelOp::Eq | RelOp::EqEq) => {
                    explicit += 1;
                    let (_, rhs) = rest.pop().unwrap();
                    (self.lower_expr(*first, false)?, self.lower_expr(rhs, false)?)
                }
                MExpr::Chain { .. } => return Err(invalid()),
                other => (self.lower_expr(other, false)?, Expr::Number(Rational::zero())),
            };
            self.collect_expr_vars(&l, &mut found_vars);
            self.collect_expr_vars(&r, &mut found_vars);
            any_sym_ident |= self.has_symbolic_ident(&l) || self.has_symbolic_ident(&r);
            eqs.push(Expr::Call { name: "Equation".into(), args: vec![l, r] });
        }
        if explicit > 0 && explicit < eqs.len() {
            return Err(invalid());
        }
        match vars {
            None => {
                if !any_sym_ident && found_vars.len() != eqs.len() {
                    return Err(invalid());
                }
                Ok(Expr::Call {
                    name: "solve".into(),
                    args: vec![Expr::List(eqs)],
                })
            }
            Some(vs) => {
                if vs.len() != eqs.len() {
                    return Err(invalid());
                }
                let mut ordered = Vec::with_capacity(vs.len());
                for v in &vs {
                    let s = match v {
                        MExpr::Ident(s) | MExpr::Str(s) => s,
                        _ => return Err(invalid()),
                    };
                    if s.len() != 1
                        || !s.as_bytes()[0].is_ascii_alphabetic()
                        || matches!(s.as_str(), "e" | "i" | "E" | "I")
                        || ordered.contains(s)
                    {
                        return Err(invalid());
                    }
                    ordered.push(s.clone());
                }
                if !any_sym_ident
                    && (found_vars.len() != ordered.len()
                        || !found_vars.iter().all(|v| ordered.contains(v)))
                {
                    return Err(invalid());
                }
                let mut sorted = ordered.clone();
                sorted.sort();
                if ordered != sorted || any_sym_ident {
                    Ok(Expr::Call {
                        name: "solve".into(),
                        args: vec![
                            Expr::List(eqs),
                            Expr::List(ordered.into_iter().map(Expr::Str).collect()),
                        ],
                    })
                } else {
                    Ok(Expr::Call {
                        name: "solve".into(),
                        args: vec![Expr::List(eqs)],
                    })
                }
            }
        }
    }

    fn lower_single_solve(&mut self, eq: MExpr, var: Option<String>) -> Result<Expr, DslError> {
        let lowered = match eq {
            MExpr::Chain { first, rest } => {
                if rest.len() == 1 && matches!(rest[0].0, RelOp::Eq | RelOp::EqEq) {
                    let (_, rhs) = rest.into_iter().next().unwrap();
                    let l = self.lower_expr(*first, false)?;
                    let r = self.lower_expr(rhs, false)?;
                    Expr::Call {
                        name: "solve".into(),
                        args: vec![Expr::Call { name: "Equation".into(), args: vec![l, r] }],
                    }
                } else {
                    self.lower_chain(*first, rest, false)?
                }
            }
            other => Expr::Call {
                name: "solve".into(),
                args: vec![self.lower_expr(other, false)?],
            },
        };
        if let Some(var) = var {
            let mut found = Vec::new();
            self.collect_expr_vars(&lowered, &mut found);
            if !found.contains(&var) {
                return Err(parse_err(format!("The expression does not use variable {var}.")));
            }
        }
        Ok(lowered)
    }

    fn lower_call(&mut self, name: String, mut args: Vec<MExpr>) -> Result<Expr, DslError> {
        let is_single_eq = |e: &MExpr| {
            matches!(e, MExpr::Chain { rest, .. } if rest.len() == 1 && matches!(rest[0].0, RelOp::Eq | RelOp::EqEq))
        };
        fn flatten_and(expr: MExpr, out: &mut Vec<MExpr>) {
            match expr {
                MExpr::Binary { op: BinOp::And, left, right } => {
                    flatten_and(*left, out);
                    flatten_and(*right, out);
                }
                other => out.push(other),
            }
        }
        if name == "reduce" && args.len() == 1 {
            return self.lower_expr(args.remove(0), false);
        }
        if name == "solve" {
            if args.len() == 1 {
                match args.remove(0) {
                    and_expr @ MExpr::Binary { op: BinOp::And, .. } => {
                        let mut items = Vec::new();
                        flatten_and(and_expr, &mut items);
                        if items.len() < 2 || !items.iter().all(is_single_eq) {
                            return Err(parse_err("Check the arguments to solve."));
                        }
                        return self.lower_system(items, None);
                    }
                    MExpr::List(mut rows) => {
                        if !rows.is_empty()
                            && rows.iter().all(|r| {
                                matches!(r, MExpr::List(_))
                                    || matches!(r, MExpr::Call { name, .. } if name == "Equation")
                            })
                        {
                            let mut lowered_rows = Vec::with_capacity(rows.len());
                            for r in rows {
                                lowered_rows.push(self.lower_expr(r, false)?);
                            }
                            return Ok(Expr::Call {
                                name: "solve".into(),
                                args: vec![Expr::List(lowered_rows)],
                            });
                        }
                        if rows.len() == 1 {
                            return self.lower_single_solve(rows.remove(0), None);
                        }
                        return self.lower_system(rows, None);
                    }
                    other => return self.lower_single_solve(other, None),
                }
            }
            if args.len() >= 2 && args.iter().all(is_single_eq) {
                return self.lower_system(args, None);
            }
            if args.len() == 2 {
                if let (MExpr::List(rows), MExpr::List(vars)) = (&args[0], &args[1]) {
                    if !rows.is_empty()
                        && rows.iter().all(|r| matches!(r, MExpr::Call { name, .. } if name == "Equation"))
                    {
                        let rows_expr = args.remove(0);
                        let vars_expr = args.remove(0);
                        return Ok(Expr::Call {
                            name: "solve".into(),
                            args: vec![
                                self.lower_expr(rows_expr, false)?,
                                self.lower_expr(vars_expr, false)?,
                            ],
                        });
                    }
                    if rows.len() == 1 && vars.len() == 1 {
                        let var = self.extract_var_name(
                            &vars[0],
                            "solve",
                            "variable must be a single letter",
                        )?;
                        let mut rows = match args.remove(0) {
                            MExpr::List(r) => r,
                            _ => unreachable!(),
                        };
                        return self.lower_single_solve(rows.remove(0), Some(var));
                    }
                    let rows = rows.clone();
                    let vars = vars.clone();
                    return self.lower_system(rows, Some(vars));
                }
                if matches!(&args[0], MExpr::List(_)) && !matches!(&args[1], MExpr::List(_)) {
                    let is_one_row = matches!(&args[0], MExpr::List(r) if r.len() == 1);
                    let single_var = match &args[1] {
                        MExpr::Ident(v) | MExpr::Str(v)
                            if !matches!(v.as_str(), "PI" | "E" | "I" | "e" | "i")
                                && math_engine_core::symbols::one(v).is_some() =>
                        {
                            Some(v.clone())
                        }
                        _ => None,
                    };
                    if is_one_row && single_var.is_some() {
                        let mut rows = match args.remove(0) {
                            MExpr::List(r) => r,
                            _ => unreachable!(),
                        };
                        return self.lower_single_solve(rows.remove(0), single_var);
                    }
                    return Err(DslError::Static(
                        "solve([eq1, ...], [x, y, ...]): second argument must be a list of variable names; to evaluate an expression at the solution, write: let (x, y, z) = solve([eq1, eq2, eq3]); x + y + z".into(),
                    ));
                }
                if let MExpr::Ident(v) = &args[1] {
                    if v.len() == 1 {
                        let var = v.clone();
                        let eq = args.remove(0);
                        return self.lower_single_solve(eq, Some(var));
                    }
                }
            }
        }
        if name == "integrate" || name == "integral" {
            match args.len() {
                4 => {
                    let var = self.extract_var_name(
                        &args[1],
                        &name,
                        "integration variable must be a single letter (e.g. integrate(3x^2 + 1, x, 0, 2))",
                    )?;
                    let hi = self.lower_expr(args.pop().unwrap(), false)?;
                    let lo = self.lower_expr(args.pop().unwrap(), false)?;
                    args.pop(); // var_arg
                    let body = self.lower_with_symbolic_var(args.pop().unwrap(), &var)?;
                    return Ok(Expr::Call {
                        name: ".integral".into(),
                        args: vec![body, lo, hi, Expr::Str(var)],
                    });
                }
                3 => {
                    let hi = self.lower_expr(args.pop().unwrap(), false)?;
                    let lo = self.lower_expr(args.pop().unwrap(), false)?;
                    let body = self.lower_expr(args.pop().unwrap(), false)?;
                    return Ok(Expr::Call {
                        name: "integral".into(),
                        args: vec![body, lo, hi],
                    });
                }
                2 => {
                    let var_arg = args.pop().unwrap();
                    let body_arg = args.pop().unwrap();
                    if let MExpr::Tuple(mut items) = var_arg {
                        if items.len() == 3 {
                            let var = self.extract_var_name(
                                &items[0],
                                &name,
                                "integration variable must be a single letter (e.g. integrate(3x^2 + 1, (x, 0, 2)))",
                            )?;
                            let hi = self.lower_expr(items.pop().unwrap(), false)?;
                            let lo = self.lower_expr(items.pop().unwrap(), false)?;
                            let body = self.lower_with_symbolic_var(body_arg, &var)?;
                            return Ok(Expr::Call {
                                name: ".integral".into(),
                                args: vec![body, lo, hi, Expr::Str(var)],
                            });
                        }
                        return Err(DslError::Static(format!(
                            "{name}: integration variable must be a single letter (e.g. integrate(3x^2 + 1, x) or integrate(3x^2 + 1, x, 0, 2))"
                        )));
                    }
                    let var = self.extract_var_name(
                        &var_arg,
                        &name,
                        "integration variable must be a single letter (e.g. integrate(3x^2 + 1, x) or integrate(3x^2 + 1, x, 0, 2))",
                    )?;
                    let body = self.lower_with_symbolic_var(body_arg, &var)?;
                    return Ok(Expr::Call {
                        name: ".antiderivative".into(),
                        args: vec![body, Expr::Str(var)],
                    });
                }
                1 if name == "integrate" => {
                    let body = self.lower_expr(args.pop().unwrap(), false)?;
                    return Ok(Expr::Call {
                        name: ".antiderivative".into(),
                        args: vec![body],
                    });
                }
                _ if name == "integrate" => {
                    return Err(DslError::Static(
                        "integrate takes (expr, var, a, b) or (expr, a, b) for a definite integral, or (expr, var) for an antiderivative.".into(),
                    ));
                }
                _ => {}
            }
        }
        if name == ".subs" {
            let bad_subs = || {
                DslError::Static(
                    ".subs takes one or more variable, value pairs, e.g. f.subs(x, 2), f.subs(x, 2, y, 3), or f.subs([(x, 2), (y, 3)]).".into(),
                )
            };
            if args.is_empty() {
                return Err(bad_subs());
            }
            let recv_raw = args.remove(0);
            if args.len() == 1 {
                match args.remove(0) {
                    MExpr::Call { name: cname, args: cargs } if cname == "record" => {
                        let recv = self.lower_expr(recv_raw, false)?;
                        let lowered_rec = self.lower_expr(MExpr::Call { name: cname, args: cargs }, false)?;
                        return Ok(Expr::Call {
                            name: ".at".into(),
                            args: vec![recv, lowered_rec],
                        });
                    }
                    MExpr::List(pairs) if !pairs.is_empty() => {
                        let recv = self.lower_expr(recv_raw, false)?;
                        let mut rec_args = Vec::with_capacity(pairs.len() * 2);
                        let mut seen = HashSet::new();
                        for pair in pairs {
                            let (k_expr, v_expr) = match pair {
                                MExpr::Tuple(mut items) | MExpr::List(mut items) if items.len() == 2 => {
                                    let v = items.pop().unwrap();
                                    let k = items.pop().unwrap();
                                    (k, v)
                                }
                                _ => return Err(bad_subs()),
                            };
                            let var = self.extract_var_name(
                                &k_expr,
                                ".subs",
                                "variable must be a single letter (e.g. f.subs([(x, 2), (y, 3)]))",
                            )?;
                            if !seen.insert(var.clone()) {
                                return Err(DslError::Static(format!(".subs: duplicate variable '{var}'.")));
                            }
                            let val = self.lower_expr(v_expr, false)?;
                            rec_args.push(Expr::Str(var));
                            rec_args.push(val);
                        }
                        return Ok(Expr::Call {
                            name: ".at".into(),
                            args: vec![
                                recv,
                                Expr::Call { name: "record".into(), args: rec_args },
                            ],
                        });
                    }
                    _ => return Err(bad_subs()),
                }
            }
            if args.len() >= 2 && args.len() % 2 == 0 {
                let recv = self.lower_expr(recv_raw, false)?;
                let mut rec_args = Vec::with_capacity(args.len());
                let mut seen = HashSet::new();
                let mut it = args.into_iter();
                while let (Some(k_expr), Some(v_expr)) = (it.next(), it.next()) {
                    let var = self.extract_var_name(
                        &k_expr,
                        ".subs",
                        "variable must be a single letter (e.g. f.subs(x, 2))",
                    )?;
                    if !seen.insert(var.clone()) {
                        return Err(DslError::Static(format!(".subs: duplicate variable '{var}'.")));
                    }
                    let val = self.lower_expr(v_expr, false)?;
                    rec_args.push(Expr::Str(var));
                    rec_args.push(val);
                }
                return Ok(Expr::Call {
                    name: ".at".into(),
                    args: vec![
                        recv,
                        Expr::Call { name: "record".into(), args: rec_args },
                    ],
                });
            }
            return Err(bad_subs());
        }
        if name == "derivative" && args.len() == 2 {
            if let MExpr::Ident(ref v) = args[1] {
                if v.len() == 1 && !self.bound.contains(v) && !self.rename.contains_key(v) {
                    let var = v.clone();
                    let body = self.lower_expr(args.remove(0), false)?;
                    return Ok(Expr::Call {
                        name: ".derivative".into(),
                        args: vec![body, Expr::Str(var)],
                    });
                }
            }
        }
        if matches!(name.as_str(), "map" | "filter") && args.len() == 3 {
            let seq = self.lower_expr(args.remove(0), false)?;
            let var_expr = self.lower_expr(args.remove(0), false)?;
            let body_expr = args.remove(0);
            let var_name = match &var_expr {
                Expr::Str(s) => Some(s.clone()),
                _ => None,
            };
            let lowered_body = if let Some(ref v) = var_name {
                let inserted = self.bound.insert(v.clone());
                let was_sym = self.symbolic.remove(v);
                let b = self.lower_expr(body_expr, name == "filter")?;
                if inserted {
                    self.bound.remove(v);
                }
                if was_sym {
                    self.symbolic.insert(v.clone());
                }
                b
            } else {
                self.lower_expr(body_expr, name == "filter")?
            };
            return Ok(Expr::Call {
                name,
                args: vec![seq, var_expr, lowered_body],
            });
        }
        if name == "sigma" && args.len() == 4 {
            let term = args.remove(0);
            let letter = self.lower_expr(args.remove(0), false)?;
            let lo = self.lower_expr(args.remove(0), false)?;
            let hi = self.lower_expr(args.remove(0), false)?;
            let var_name = match &letter {
                Expr::Str(s) => Some(s.clone()),
                _ => None,
            };
            let lowered_term = if let Some(ref v) = var_name {
                let removed = self.bound.remove(v);
                let t = self.lower_expr(term, false)?;
                if removed {
                    self.bound.insert(v.clone());
                }
                t
            } else {
                self.lower_expr(term, false)?
            };
            return Ok(Expr::Call {
                name,
                args: vec![lowered_term, letter, lo, hi],
            });
        }
        if name == "factor" && args.len() == 1 {
            let inner = self.lower_expr(args.remove(0), false)?;
            if let Expr::Number(ref q) = inner {
                if q.is_integer() {
                    return Ok(Expr::Call { name: "primes".into(), args: vec![inner] });
                }
            }
            if self.is_symbolic(&inner) {
                return Ok(Expr::Call { name: ".factored".into(), args: vec![inner] });
            }
            return Ok(Expr::Call { name: "factor".into(), args: vec![inner] });
        }
        let mut lowered = Vec::with_capacity(args.len());
        for a in args {
            lowered.push(self.lower_expr(a, false)?);
        }
        Ok(Expr::Call { name, args: lowered })
    }

    fn lower_expr(&mut self, expr: MExpr, in_bool: bool) -> Result<Expr, DslError> {
        self.depth += 1;
        if self.depth > MAX_DEPTH {
            self.depth -= 1;
            return Err(parse_err(format!("Use at most {MAX_DEPTH} levels in a math expression.")));
        }
        let out = self.lower_expr_inner(expr, in_bool);
        self.depth -= 1;
        out
    }

    fn lower_expr_inner(&mut self, expr: MExpr, in_bool: bool) -> Result<Expr, DslError> {
        match expr {
            MExpr::Number(r) => Ok(Expr::Number(r)),
            MExpr::Str(s) => Ok(Expr::Str(s)),
            MExpr::Bool(b) => Ok(Expr::Bool(b)),
            MExpr::Ident(name) => {
                if let Some(mapped) = self.rename.get(&name) {
                    return Ok(Expr::Ident(mapped.clone()));
                }
                if self.bound.contains(&name) || matches!(name.as_str(), "PI" | "E" | "I") {
                    return Ok(Expr::Ident(name));
                }
                if name.eq_ignore_ascii_case("pi") {
                    return Ok(Expr::Ident("PI".into()));
                }
                if name.len() == 1 && name.as_bytes()[0].is_ascii_alphabetic() {
                    if matches!(name.as_str(), "e" | "i") {
                        return Err(DslError::Static(
                            "Use an unambiguous variable other than e or i (use E or I for the constants, or bind it with let).".into(),
                        ));
                    }
                    return Ok(Expr::Call {
                        name: "P".into(),
                        args: vec![Expr::Str(name)],
                    });
                }
                Ok(Expr::Ident(name))
            }
            MExpr::List(xs) => Ok(Expr::List(
                xs.into_iter().map(|e| self.lower_expr(e, false)).collect::<Result<_, _>>()?,
            )),
            MExpr::Tuple(xs) => Ok(Expr::Tuple(
                xs.into_iter().map(|e| self.lower_expr(e, false)).collect::<Result<_, _>>()?,
            )),
            MExpr::Field { target, name } => Ok(Expr::Field {
                target: Box::new(self.lower_expr(*target, false)?),
                name,
            }),
            MExpr::Index { target, index } => Ok(Expr::Index {
                target: Box::new(self.lower_expr(*target, false)?),
                index: Box::new(self.lower_expr(*index, false)?),
            }),
            MExpr::Unary { op, expr } => Ok(Expr::Unary {
                op,
                expr: Box::new(self.lower_expr(*expr, op == UnaryOp::Not)?),
            }),
            MExpr::Binary { op, left, right } => {
                let child_bool = matches!(op, BinOp::And | BinOp::Or);
                Ok(Expr::Binary {
                    op,
                    left: Box::new(self.lower_expr(*left, child_bool)?),
                    right: Box::new(self.lower_expr(*right, child_bool)?),
                })
            }
            MExpr::Chain { first, rest } => self.lower_chain(*first, rest, in_bool),
            MExpr::Call { name, args } => self.lower_call(name, args),
            MExpr::If { cond, then_branch, else_branch } => Ok(Expr::If {
                cond: Box::new(self.lower_expr(*cond, true)?),
                then_branch: Box::new(self.lower_expr(*then_branch, in_bool)?),
                else_branch: Box::new(self.lower_expr(*else_branch, in_bool)?),
            }),
            MExpr::ListComp { body, var, iter, cond } => self.lower_comp(*body, var, *iter, cond),
            MExpr::CallComp { func, body, var, iter, cond } => {
                let comp = self.lower_comp(*body, var, *iter, cond)?;
                Ok(Expr::Call { name: func, args: vec![comp] })
            }
        }
    }
}

// ---------- Pretty printer for `interpreted` echo ----------

fn pretty_program(program: &Program) -> String {
    let mut lines = Vec::with_capacity(program.statements.len() + 1);
    for stmt in &program.statements {
        match stmt {
            Stmt::Let { pattern: Pattern::Ident(n), value } => {
                lines.push(format!("let {n} = {}", pretty_expr(value, 0)));
            }
            Stmt::Let { pattern: Pattern::Tuple(ns), value } => {
                lines.push(format!("let ({}) = {}", ns.join(", "), pretty_expr(value, 0)));
            }
            Stmt::Expr(e) => lines.push(pretty_expr(e, 0)),
        }
    }
    lines.push(pretty_expr(&program.result, 0));
    lines.join("\n")
}

fn bin_prec(op: BinOp) -> u8 {
    match op {
        BinOp::Or => 1,
        BinOp::And => 2,
        BinOp::Eq | BinOp::Ne | BinOp::Lt | BinOp::Le | BinOp::Gt | BinOp::Ge => 3,
        BinOp::Add | BinOp::Sub => 4,
        BinOp::Mul | BinOp::Div => 5,
        BinOp::Pow => 7,
    }
}

fn bin_str(op: BinOp) -> &'static str {
    match op {
        BinOp::Add => "+",
        BinOp::Sub => "-",
        BinOp::Mul => "*",
        BinOp::Div => "/",
        BinOp::Pow => "^",
        BinOp::Eq => "==",
        BinOp::Ne => "!=",
        BinOp::Lt => "<",
        BinOp::Le => "<=",
        BinOp::Gt => ">",
        BinOp::Ge => ">=",
        BinOp::And => "&&",
        BinOp::Or => "||",
    }
}

fn escape_str(s: &str) -> String {
    s.replace('\\', "\\\\").replace('"', "\\\"")
}

fn pretty_expr(expr: &Expr, parent_prec: u8) -> String {
    match expr {
        Expr::Number(q) => {
            if (q.is_negative() || !q.is_integer()) && parent_prec > 0 {
                format!("({q})")
            } else {
                q.to_string()
            }
        }
        Expr::Str(s) => format!("\"{}\"", escape_str(s)),
        Expr::Bool(b) => b.to_string(),
        Expr::Ident(n) => n.clone(),
        Expr::List(xs) => format!(
            "[{}]",
            xs.iter().map(|e| pretty_expr(e, 0)).collect::<Vec<_>>().join(", ")
        ),
        Expr::Tuple(xs) => format!(
            "({})",
            xs.iter().map(|e| pretty_expr(e, 0)).collect::<Vec<_>>().join(", ")
        ),
        Expr::Field { target, name } => format!("{}.{name}", pretty_expr(target, 8)),
        Expr::Index { target, index } => {
            format!("{}[{}]", pretty_expr(target, 8), pretty_expr(index, 0))
        }
        Expr::Unary { op, expr } => {
            let mark = match op {
                UnaryOp::Neg => "-",
                UnaryOp::Not => "!",
            };
            let s = format!("{mark}{}", pretty_expr(expr, 6));
            if parent_prec > 6 { format!("({s})") } else { s }
        }
        Expr::Binary { op, left, right } => {
            let p = bin_prec(*op);
            let l_prec = if *op == BinOp::Pow { p + 1 } else { p };
            let r_prec = if *op == BinOp::Pow { p } else { p + 1 };
            let s = format!(
                "{} {} {}",
                pretty_expr(left, l_prec),
                bin_str(*op),
                pretty_expr(right, r_prec)
            );
            if p < parent_prec { format!("({s})") } else { s }
        }
        Expr::Call { name, args } => {
            if name.starts_with('.') && !args.is_empty() {
                let recv = pretty_expr(&args[0], 8);
                let rest = args[1..]
                    .iter()
                    .map(|a| pretty_expr(a, 0))
                    .collect::<Vec<_>>()
                    .join(", ");
                format!("{recv}{name}({rest})")
            } else {
                let rendered = args
                    .iter()
                    .map(|a| pretty_expr(a, 0))
                    .collect::<Vec<_>>()
                    .join(", ");
                format!("{name}({rendered})")
            }
        }
        Expr::If { cond, then_branch, else_branch } => {
            let s = format!(
                "if {} {{ {} }} else {{ {} }}",
                pretty_expr(cond, 0),
                pretty_expr(then_branch, 0),
                pretty_expr(else_branch, 0)
            );
            if parent_prec > 0 { format!("({s})") } else { s }
        }
    }
}

fn truncate_interpreted(s: String) -> String {
    if s.chars().count() <= MAX_INTERPRETED {
        s
    } else {
        let head: String = s.chars().take(MAX_INTERPRETED - 3).collect();
        format!("{head}...")
    }
}
