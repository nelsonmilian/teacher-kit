use crate::{MathError, Rational, Value};
use std::collections::{BTreeMap, BTreeSet};

const MAX_INPUT_LEN: usize = 4096;
const MAX_DEPTH: usize = 128;
const MAX_NODES: usize = 1024;
const MAX_LETTERS: usize = 6;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Op {
    Iff,
    If,
    Or,
    Xor,
    Nor,
    And,
    Nand,
}

impl Op {
    fn rank(self) -> u8 {
        match self {
            Op::Iff => 1,
            Op::If => 2,
            Op::Or | Op::Xor | Op::Nor => 3,
            Op::And | Op::Nand => 4,
        }
    }

    fn sign(self) -> &'static str {
        match self {
            Op::And => "\\land",
            Op::Or => "\\lor",
            Op::If => "\\to",
            Op::Iff => "\\leftrightarrow",
            Op::Xor => "\\oplus",
            Op::Nand => "\\uparrow",
            Op::Nor => "\\downarrow",
        }
    }

    fn key_name(self) -> &'static str {
        match self {
            Op::And => "and",
            Op::Or => "or",
            Op::If => "if",
            Op::Iff => "iff",
            Op::Xor => "xor",
            Op::Nand => "nand",
            Op::Nor => "nor",
        }
    }
}

#[derive(Clone, Debug)]
enum Node {
    Var(char),
    Not(Box<Node>),
    Bin(Op, Box<Node>, Box<Node>),
}

enum ParseErr {
    Syntax(&'static str),
    Limit(&'static str),
}

fn is_word_byte(b: u8) -> bool {
    b.is_ascii_alphanumeric() || b == b'_'
}

fn strip_left_right(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = String::with_capacity(input.len());
    let mut i = 0;
    while let Some(rest) = input.get(i..) {
        if rest.is_empty() {
            break;
        }
        if bytes.get(i) == Some(&b'\\') {
            let skip = if rest.starts_with("\\left")
                && !matches!(bytes.get(i + 5), Some(b) if b.is_ascii_alphabetic())
            {
                Some(5)
            } else if rest.starts_with("\\right")
                && !matches!(bytes.get(i + 6), Some(b) if b.is_ascii_alphabetic())
            {
                Some(6)
            } else {
                None
            };
            if let Some(n) = skip {
                i += n;
                continue;
            }
        }
        if let Some(ch) = rest.chars().next() {
            out.push(ch);
            i += ch.len_utf8();
        } else {
            break;
        }
    }
    out
}

const CS_CMDS: &[(&str, char)] = &[
    ("leftrightarrow", '↔'),
    ("Leftrightarrow", '↔'),
    ("iff", '↔'),
    ("longrightarrow", '→'),
    ("rightarrow", '→'),
    ("Rightarrow", '→'),
    ("implies", '→'),
    ("to", '→'),
    ("lnot", '¬'),
    ("neg", '¬'),
    ("sim", '¬'),
    ("land", '∧'),
    ("wedge", '∧'),
    ("lor", '∨'),
    ("vee", '∨'),
];

const CI_CMDS: &[(&str, char)] = &[
    ("oplus", '⊕'),
    ("uparrow", '↑'),
    ("barwedge", '↑'),
    ("downarrow", '↓'),
];

const MULTI_OPS: &[(&str, char)] = &[
    ("<->", '↔'),
    ("<=>", '↔'),
    ("->", '→'),
    ("=>", '→'),
    ("&&", '∧'),
    ("||", '∨'),
];

const KEYWORDS: &[(&str, char)] = &[
    ("xor", '⊕'),
    ("nand", '↑'),
    ("nor", '↓'),
    ("not", '¬'),
    ("and", '∧'),
    ("or", '∨'),
    ("iff", '↔'),
];

fn tokenize_logic(input: &str) -> Vec<char> {
    let cleaned = strip_left_right(input);
    let mut out = Vec::with_capacity(cleaned.len());
    let mut i = 0;
    let mut prev_word = false;
    while let Some(rest) = cleaned.get(i..) {
        if rest.is_empty() {
            break;
        }
        let bytes = rest.as_bytes();
        if bytes.first() == Some(&b'\\') {
            let mut matched = None;
            for &(cmd, sym) in CS_CMDS {
                let end = 1 + cmd.len();
                if bytes.get(1..end) == Some(cmd.as_bytes())
                    && !matches!(bytes.get(end), Some(b) if b.is_ascii_alphabetic())
                {
                    matched = Some((end, sym));
                    break;
                }
            }
            if matched.is_none() {
                for &(cmd, sym) in CI_CMDS {
                    let end = 1 + cmd.len();
                    if matches!(bytes.get(1..end), Some(s) if s.eq_ignore_ascii_case(cmd.as_bytes()))
                        && !matches!(bytes.get(end), Some(b) if b.is_ascii_alphabetic())
                    {
                        matched = Some((end, sym));
                        break;
                    }
                }
            }
            if let Some((len, sym)) = matched {
                out.push(sym);
                i += len;
                prev_word = false;
                continue;
            }
        }
        if let Some(&(tok, sym)) = MULTI_OPS.iter().find(|&&(tok, _)| rest.starts_with(tok)) {
            out.push(sym);
            i += tok.len();
            prev_word = false;
            continue;
        }
        if !prev_word {
            let mut kw_hit = None;
            for &(kw, sym) in KEYWORDS {
                let len = kw.len();
                if matches!(bytes.get(..len), Some(s) if s.eq_ignore_ascii_case(kw.as_bytes()))
                    && !matches!(bytes.get(len), Some(b) if is_word_byte(*b))
                {
                    kw_hit = Some((len, sym));
                    break;
                }
            }
            if let Some((len, sym)) = kw_hit {
                out.push(sym);
                i += len;
                prev_word = false;
                continue;
            }
        }
        if let Some(ch) = rest.chars().next() {
            match ch {
                '⇔' => {
                    out.push('↔');
                    prev_word = false;
                }
                '⇒' => {
                    out.push('→');
                    prev_word = false;
                }
                '~' | '!' => {
                    out.push('¬');
                    prev_word = false;
                }
                '&' => {
                    out.push('∧');
                    prev_word = false;
                }
                '|' => {
                    out.push('∨');
                    prev_word = false;
                }
                '⊻' => {
                    out.push('⊕');
                    prev_word = false;
                }
                '⊼' => {
                    out.push('↑');
                    prev_word = false;
                }
                '⊽' => {
                    out.push('↓');
                    prev_word = false;
                }
                c if c.is_whitespace() || c == '\u{FEFF}' => {
                    prev_word = false;
                }
                c => {
                    out.push(c);
                    prev_word = c.is_ascii_alphanumeric() || c == '_';
                }
            }
            i += ch.len_utf8();
        } else {
            break;
        }
    }
    out
}

struct Parser {
    chars: Vec<char>,
    at: usize,
    nodes: usize,
}

impl Parser {
    fn peek(&self) -> Option<char> {
        self.chars.get(self.at).copied()
    }

    fn bump_nodes(&mut self) -> Result<(), ParseErr> {
        self.nodes += 1;
        if self.nodes > MAX_NODES {
            return Err(ParseErr::Limit("Logic formula has too many terms."));
        }
        Ok(())
    }

    fn parse_not(&mut self, depth: usize) -> Result<Node, ParseErr> {
        if depth > MAX_DEPTH {
            return Err(ParseErr::Limit("Logic formula is too deeply nested."));
        }
        match self.peek() {
            Some('¬') => {
                self.at += 1;
                let a = self.parse_not(depth + 1)?;
                self.bump_nodes()?;
                Ok(Node::Not(Box::new(a)))
            }
            Some('(') => {
                self.at += 1;
                let inside = self.parse_iff(depth + 1)?;
                if self.peek() != Some(')') {
                    return Err(ParseErr::Syntax("a bracket is not closed"));
                }
                self.at += 1;
                Ok(inside)
            }
            Some(c) if c.is_ascii_alphabetic() => {
                self.at += 1;
                self.bump_nodes()?;
                Ok(Node::Var(c))
            }
            _ => Err(ParseErr::Syntax("cannot read this as logic")),
        }
    }

    fn parse_and(&mut self, depth: usize) -> Result<Node, ParseErr> {
        let mut left = self.parse_not(depth)?;
        while let Some(op) = match self.peek() {
            Some('∧') => Some(Op::And),
            Some('↑') => Some(Op::Nand),
            _ => None,
        } {
            self.at += 1;
            let right = self.parse_not(depth)?;
            self.bump_nodes()?;
            left = Node::Bin(op, Box::new(left), Box::new(right));
        }
        Ok(left)
    }

    fn parse_or(&mut self, depth: usize) -> Result<Node, ParseErr> {
        let mut left = self.parse_and(depth)?;
        while let Some(op) = match self.peek() {
            Some('∨') => Some(Op::Or),
            Some('⊕') => Some(Op::Xor),
            Some('↓') => Some(Op::Nor),
            _ => None,
        } {
            self.at += 1;
            let right = self.parse_and(depth)?;
            self.bump_nodes()?;
            left = Node::Bin(op, Box::new(left), Box::new(right));
        }
        Ok(left)
    }

    fn parse_then(&mut self, depth: usize) -> Result<Node, ParseErr> {
        if depth > MAX_DEPTH {
            return Err(ParseErr::Limit("Logic formula is too deeply nested."));
        }
        let left = self.parse_or(depth)?;
        if self.peek() == Some('→') {
            self.at += 1;
            let right = self.parse_then(depth + 1)?;
            self.bump_nodes()?;
            Ok(Node::Bin(Op::If, Box::new(left), Box::new(right)))
        } else {
            Ok(left)
        }
    }

    fn parse_iff(&mut self, depth: usize) -> Result<Node, ParseErr> {
        let mut left = self.parse_then(depth)?;
        while self.peek() == Some('↔') {
            self.at += 1;
            let right = self.parse_then(depth)?;
            self.bump_nodes()?;
            left = Node::Bin(Op::Iff, Box::new(left), Box::new(right));
        }
        Ok(left)
    }
}

fn parse_logic_raw(source: &str) -> Result<Node, ParseErr> {
    if source.len() > MAX_INPUT_LEN {
        return Err(ParseErr::Limit("Logic formula is too long."));
    }
    let mut parser = Parser {
        chars: tokenize_logic(source),
        at: 0,
        nodes: 0,
    };
    let tree = parser.parse_iff(0)?;
    if parser.at < parser.chars.len() {
        return Err(ParseErr::Syntax("cannot read all of this as logic"));
    }
    Ok(tree)
}

fn parse_logic(source: &str) -> Result<Node, MathError> {
    match parse_logic_raw(source) {
        Ok(tree) => Ok(tree),
        Err(ParseErr::Limit(msg)) => Err(MathError::DomainError(msg.into())),
        Err(ParseErr::Syntax(msg)) => Err(MathError::DomainError(format!(
            "Logic(\"{source}\"): {msg}. Write letters with not, and, or, -> and <-> between them."
        ))),
    }
}

fn value_str<'a>(val: &'a Value, ctx: &str) -> Result<&'a str, MathError> {
    match val {
        Value::Formula(s) | Value::Text(s) => Ok(s.as_str()),
        _ => Err(MathError::DomainError(format!(
            "{ctx} takes a statement as it is written: Logic(\"p -> q\")."
        ))),
    }
}

fn logic_tex(node: &Node, above: Option<u8>, right: bool, over: Option<Op>) -> String {
    match node {
        Node::Var(c) => c.to_string(),
        Node::Not(a) => format!("\\lnot {}", logic_tex(a, Some(5), false, None)),
        Node::Bin(op, a, b) => {
            let mine = op.rank();
            let text = format!(
                "{} {} {}",
                logic_tex(a, Some(mine), false, Some(*op)),
                op.sign(),
                logic_tex(b, Some(mine), true, Some(*op)),
            );
            let bare = match above {
                None => true,
                Some(av) if mine > av => true,
                Some(av) if mine == av && over == Some(*op) => {
                    matches!(op, Op::And | Op::Or | Op::Xor) || (*op == Op::If && right)
                }
                _ => false,
            };
            if bare {
                text
            } else {
                format!("({text})")
            }
        }
    }
}

fn gather_op(node: &Node, target: Op, out: &mut Vec<String>) {
    if let Node::Bin(op, a, b) = node {
        if *op == target {
            gather_op(a, target, out);
            gather_op(b, target, out);
            return;
        }
    }
    out.push(logic_key(node));
}

fn logic_key(node: &Node) -> String {
    match node {
        Node::Var(c) => c.to_string(),
        Node::Not(a) => format!("(¬{})", logic_key(a)),
        Node::Bin(Op::If, a, b) => format!("(→{}{})", logic_key(a), logic_key(b)),
        Node::Bin(op @ (Op::Nand | Op::Nor), a, b) => {
            let mut parts = [logic_key(a), logic_key(b)];
            parts.sort();
            format!("({}{}{})", op.key_name(), parts[0], parts[1])
        }
        Node::Bin(op, _, _) => {
            let mut parts = Vec::new();
            gather_op(node, *op, &mut parts);
            parts.sort();
            format!("({}{})", op.key_name(), parts.concat())
        }
    }
}

fn collect_letters(node: &Node, out: &mut BTreeSet<char>) {
    match node {
        Node::Var(c) => {
            out.insert(*c);
        }
        Node::Not(a) => collect_letters(a, out),
        Node::Bin(_, a, b) => {
            collect_letters(a, out);
            collect_letters(b, out);
        }
    }
}

fn rational_as_bool(r: &Rational) -> Option<bool> {
    if r.is_one() {
        Some(true)
    } else if r.is_zero() {
        Some(false)
    } else {
        None
    }
}

fn eval_node<F>(node: &Node, lookup: &mut F) -> Result<bool, MathError>
where
    F: FnMut(char) -> Result<bool, MathError>,
{
    match node {
        Node::Var(c) => lookup(*c),
        Node::Not(a) => Ok(!eval_node(a, lookup)?),
        Node::Bin(op, a, b) => match op {
            Op::And => Ok(eval_node(a, lookup)? && eval_node(b, lookup)?),
            Op::Or => Ok(eval_node(a, lookup)? || eval_node(b, lookup)?),
            Op::If => Ok(!eval_node(a, lookup)? || eval_node(b, lookup)?),
            Op::Xor => Ok(eval_node(a, lookup)? != eval_node(b, lookup)?),
            Op::Nand => Ok(!(eval_node(a, lookup)? && eval_node(b, lookup)?)),
            Op::Nor => Ok(!(eval_node(a, lookup)? || eval_node(b, lookup)?)),
            Op::Iff => Ok(eval_node(a, lookup)? == eval_node(b, lookup)?),
        },
    }
}

fn eval_row(node: &Node, row: &[bool; 128]) -> bool {
    eval_node(node, &mut |c| {
        Ok(row.get(c as usize).copied().unwrap_or(false))
    })
    .unwrap_or(false)
}

fn truth_rows(letters: &[char]) -> Result<Vec<[bool; 128]>, MathError> {
    if letters.len() > MAX_LETTERS {
        return Err(MathError::DomainError(
            "A truth table here takes six letters at most.".into(),
        ));
    }
    let n = letters.len();
    let count = 1usize << n;
    let mut rows = Vec::with_capacity(count);
    for i in 0..count {
        let mut vals = [false; 128];
        for (at, &ch) in letters.iter().enumerate() {
            if let Some(slot) = vals.get_mut(ch as usize) {
                *slot = (i & (1usize << (n - 1 - at))) == 0;
            }
        }
        rows.push(vals);
    }
    Ok(rows)
}

fn if_then(node: Node, doing: &str) -> Result<(Box<Node>, Box<Node>), MathError> {
    match node {
        Node::Bin(Op::If, a, b) => Ok((a, b)),
        _ => Err(MathError::DomainError(format!(
            "{doing} is for an if-then statement, such as p -> q."
        ))),
    }
}

fn require_no_args(args: &[Value], method: &str) -> Result<(), MathError> {
    if args.is_empty() {
        Ok(())
    } else {
        Err(MathError::DomainError(format!(
            "Logic.{method} takes no arguments."
        )))
    }
}

fn require_one_arg<'a>(args: &'a [Value], method: &str) -> Result<&'a Value, MathError> {
    match args {
        [arg] => Ok(arg),
        _ => Err(MathError::DomainError(format!(
            "Logic.{method} takes one argument."
        ))),
    }
}

pub fn logic(source: &str, method: &str, args: &[Value]) -> Result<Value, MathError> {
    let tree = parse_logic(source)?;
    match method {
        "" => {
            require_no_args(args, "new")?;
            Ok(Value::Formula(logic_tex(&tree, None, false, None)))
        }
        "tex" => {
            require_no_args(args, method)?;
            Ok(Value::Text(logic_tex(&tree, None, false, None)))
        }
        "matches" => {
            let arg = require_one_arg(args, method)?;
            let text = value_str(arg, "matches")?;
            match parse_logic_raw(text) {
                Ok(other) => Ok(Value::Bool(logic_key(&other) == logic_key(&tree))),
                Err(ParseErr::Syntax(_)) => Ok(Value::Bool(false)),
                Err(ParseErr::Limit(msg)) => Err(MathError::DomainError(msg.into())),
            }
        }
        "converse" => {
            require_no_args(args, method)?;
            let (a, b) = if_then(tree, "converse")?;
            let res = Node::Bin(Op::If, b, a);
            Ok(Value::Formula(logic_tex(&res, None, false, None)))
        }
        "inverse" => {
            require_no_args(args, method)?;
            let (a, b) = if_then(tree, "inverse")?;
            let res = Node::Bin(Op::If, Box::new(Node::Not(a)), Box::new(Node::Not(b)));
            Ok(Value::Formula(logic_tex(&res, None, false, None)))
        }
        "contrapositive" => {
            require_no_args(args, method)?;
            let (a, b) = if_then(tree, "contrapositive")?;
            let res = Node::Bin(Op::If, Box::new(Node::Not(b)), Box::new(Node::Not(a)));
            Ok(Value::Formula(logic_tex(&res, None, false, None)))
        }
        "not" => {
            require_no_args(args, method)?;
            let res = Node::Not(Box::new(tree));
            Ok(Value::Formula(logic_tex(&res, None, false, None)))
        }
        "and" | "or" | "implies" | "iff" | "xor" | "nand" | "nor" => {
            let arg = require_one_arg(args, method)?;
            let other = parse_logic(value_str(arg, "Logic")?)?;
            let op = match method {
                "and" => Op::And,
                "or" => Op::Or,
                "implies" => Op::If,
                "iff" => Op::Iff,
                "xor" => Op::Xor,
                "nand" => Op::Nand,
                _ => Op::Nor,
            };
            let res = Node::Bin(op, Box::new(tree), Box::new(other));
            Ok(Value::Formula(logic_tex(&res, None, false, None)))
        }
        "letters" => {
            require_no_args(args, method)?;
            let mut set = BTreeSet::new();
            collect_letters(&tree, &mut set);
            Ok(Value::List(
                set.into_iter()
                    .map(|c| Value::Text(c.to_string()))
                    .collect(),
            ))
        }
        "value" => {
            let empty = BTreeMap::new();
            let map = match args {
                [] => &empty,
                [Value::Record(m)] => m,
                [_] => {
                    return Err(MathError::DomainError(
                        "Logic.value expects a record of truth values.".into(),
                    ))
                }
                _ => {
                    return Err(MathError::DomainError(
                        "Logic.value takes at most one argument.".into(),
                    ))
                }
            };
            let val = eval_node(&tree, &mut |c| {
                let key = c.to_string();
                match map.get(&key) {
                    Some(Value::Bool(b)) => Ok(*b),
                    Some(Value::Rational(r)) => rational_as_bool(r).ok_or_else(|| {
                        MathError::DomainError(format!("No truth value was given for {c}."))
                    }),
                    _ => Err(MathError::DomainError(format!(
                        "No truth value was given for {c}."
                    ))),
                }
            })?;
            Ok(Value::Bool(val))
        }
        "table" => {
            require_no_args(args, method)?;
            let mut set = BTreeSet::new();
            collect_letters(&tree, &mut set);
            let letters: Vec<char> = set.into_iter().collect();
            let rows = truth_rows(&letters)?;
            let out = rows
                .iter()
                .map(|r| Value::Text(if eval_row(&tree, r) { "T" } else { "F" }.into()))
                .collect();
            Ok(Value::List(out))
        }
        "equivalent" => {
            let arg = require_one_arg(args, method)?;
            let other = parse_logic(value_str(arg, "Logic")?)?;
            let mut set = BTreeSet::new();
            collect_letters(&tree, &mut set);
            collect_letters(&other, &mut set);
            let letters: Vec<char> = set.into_iter().collect();
            let rows = truth_rows(&letters)?;
            Ok(Value::Bool(
                rows.iter()
                    .all(|r| eval_row(&tree, r) == eval_row(&other, r)),
            ))
        }
        "always" => {
            require_no_args(args, method)?;
            let mut set = BTreeSet::new();
            collect_letters(&tree, &mut set);
            let letters: Vec<char> = set.into_iter().collect();
            let rows = truth_rows(&letters)?;
            Ok(Value::Bool(rows.iter().all(|r| eval_row(&tree, r))))
        }
        _ => Err(MathError::DomainError(format!(
            "Logic: unknown method \"{method}\"."
        ))),
    }
}

enum Pat {
    Meta(usize),
    Not(&'static Pat),
    Bin(Op, &'static Pat, &'static Pat),
}

struct Rule {
    en: &'static str,
    es: &'static str,
    premises: &'static [&'static Pat],
    conclusion: &'static Pat,
}

const MP: Pat = Pat::Meta(0);
const MQ: Pat = Pat::Meta(1);
const MR: Pat = Pat::Meta(2);
const MS: Pat = Pat::Meta(3);
const NOT_P: Pat = Pat::Not(&MP);
const NOT_Q: Pat = Pat::Not(&MQ);
const NOT_R: Pat = Pat::Not(&MR);
const NOT_S: Pat = Pat::Not(&MS);
const P_IF_Q: Pat = Pat::Bin(Op::If, &MP, &MQ);
const Q_IF_R: Pat = Pat::Bin(Op::If, &MQ, &MR);
const P_IF_R: Pat = Pat::Bin(Op::If, &MP, &MR);
const R_IF_S: Pat = Pat::Bin(Op::If, &MR, &MS);
const P_OR_Q: Pat = Pat::Bin(Op::Or, &MP, &MQ);
const P_OR_R: Pat = Pat::Bin(Op::Or, &MP, &MR);
const Q_OR_R: Pat = Pat::Bin(Op::Or, &MQ, &MR);
const Q_OR_S: Pat = Pat::Bin(Op::Or, &MQ, &MS);
const P_AND_Q: Pat = Pat::Bin(Op::And, &MP, &MQ);
const NP_OR_R: Pat = Pat::Bin(Op::Or, &NOT_P, &MR);
const NQ_OR_NS: Pat = Pat::Bin(Op::Or, &NOT_Q, &NOT_S);
const NP_OR_NR: Pat = Pat::Bin(Op::Or, &NOT_P, &NOT_R);

const RULES: &[Rule] = &[
    Rule {
        en: "modus ponens",
        es: "modus ponens",
        premises: &[&P_IF_Q, &MP],
        conclusion: &MQ,
    },
    Rule {
        en: "modus tollens",
        es: "modus tollens",
        premises: &[&P_IF_Q, &NOT_Q],
        conclusion: &NOT_P,
    },
    Rule {
        en: "hypothetical syllogism",
        es: "silogismo hipotético",
        premises: &[&P_IF_Q, &Q_IF_R],
        conclusion: &P_IF_R,
    },
    Rule {
        en: "disjunctive syllogism",
        es: "silogismo disyuntivo",
        premises: &[&P_OR_Q, &NOT_P],
        conclusion: &MQ,
    },
    Rule {
        en: "simplification",
        es: "simplificación",
        premises: &[&P_AND_Q],
        conclusion: &MP,
    },
    Rule {
        en: "conjunction",
        es: "conjunción",
        premises: &[&MP, &MQ],
        conclusion: &P_AND_Q,
    },
    Rule {
        en: "addition",
        es: "adición",
        premises: &[&MP],
        conclusion: &P_OR_Q,
    },
    Rule {
        en: "resolution",
        es: "resolución",
        premises: &[&P_OR_Q, &NP_OR_R],
        conclusion: &Q_OR_R,
    },
    Rule {
        en: "constructive dilemma",
        es: "dilema constructivo",
        premises: &[&P_IF_Q, &R_IF_S, &P_OR_R],
        conclusion: &Q_OR_S,
    },
    Rule {
        en: "destructive dilemma",
        es: "dilema destructivo",
        premises: &[&P_IF_Q, &R_IF_S, &NQ_OR_NS],
        conclusion: &NP_OR_NR,
    },
    Rule {
        en: "affirming the consequent",
        es: "afirmación del consecuente",
        premises: &[&P_IF_Q, &MQ],
        conclusion: &MP,
    },
    Rule {
        en: "denying the antecedent",
        es: "negación del antecedente",
        premises: &[&P_IF_Q, &NOT_P],
        conclusion: &NOT_Q,
    },
];

const PERMS_1: &[&[usize]] = &[&[0]];
const PERMS_2: &[&[usize]] = &[&[0, 1], &[1, 0]];
const PERMS_3: &[&[usize]] = &[
    &[0, 1, 2],
    &[0, 2, 1],
    &[1, 0, 2],
    &[1, 2, 0],
    &[2, 0, 1],
    &[2, 1, 0],
];

type Bindings<'a> = [Option<&'a Node>; 4];

fn form_fits<'a>(pat: &Pat, tree: &'a Node, bound: Bindings<'a>) -> Vec<Bindings<'a>> {
    match pat {
        Pat::Meta(idx) => match bound.get(*idx).copied().flatten() {
            Some(prev) => {
                if logic_key(prev) == logic_key(tree) {
                    vec![bound]
                } else {
                    Vec::new()
                }
            }
            None => {
                let mut next = bound;
                if let Some(slot) = next.get_mut(*idx) {
                    *slot = Some(tree);
                    vec![next]
                } else {
                    Vec::new()
                }
            }
        },
        Pat::Not(inner) => match tree {
            Node::Not(a) => form_fits(inner, a, bound),
            _ => Vec::new(),
        },
        Pat::Bin(op, pa, pb) => match tree {
            Node::Bin(top, a, b) if top == op => {
                let mut out = Vec::new();
                for mid in form_fits(pa, a, bound) {
                    out.extend(form_fits(pb, b, mid));
                }
                if matches!(op, Op::And | Op::Or) {
                    for mid in form_fits(pa, b, bound) {
                        out.extend(form_fits(pb, a, mid));
                    }
                }
                out
            }
            _ => Vec::new(),
        },
    }
}

pub fn infer(
    premises: &[Value],
    conclusion: &Value,
    language: &str,
    check_only: bool,
) -> Result<Value, MathError> {
    let doing = if check_only { "follows" } else { "inference" };
    if premises.is_empty() || premises.len() > 4 {
        return Err(MathError::DomainError(format!(
            "{doing} takes the premises in a list and then the conclusion: {doing}([\"p -> q\", \"p\"], \"q\")."
        )));
    }
    let mut prem_trees = Vec::with_capacity(premises.len());
    for p in premises {
        prem_trees.push(parse_logic(value_str(p, "Logic")?)?);
    }
    let conc_tree = parse_logic(value_str(conclusion, "Logic")?)?;
    if check_only {
        let mut set = BTreeSet::new();
        for t in &prem_trees {
            collect_letters(t, &mut set);
        }
        collect_letters(&conc_tree, &mut set);
        let letters: Vec<char> = set.into_iter().collect();
        let rows = truth_rows(&letters)?;
        let valid = rows
            .iter()
            .all(|r| !prem_trees.iter().all(|t| eval_row(t, r)) || eval_row(&conc_tree, r));
        return Ok(Value::Bool(valid));
    }
    let lang = language.trim().to_ascii_lowercase();
    let spanish = match lang.as_str() {
        "" | "en" | "english" => false,
        "es" | "spanish" | "español" => true,
        s if s.starts_with("en-") || s.starts_with("en_") => false,
        s if s.starts_with("es-") || s.starts_with("es_") => true,
        _ => {
            return Err(MathError::DomainError(format!(
                "inference: unknown language \"{language}\". Use \"en\" or \"es\"."
            )))
        }
    };
    let perms = match prem_trees.len() {
        1 => PERMS_1,
        2 => PERMS_2,
        3 => PERMS_3,
        _ => &[],
    };
    for rule in RULES {
        if rule.premises.len() != prem_trees.len() {
            continue;
        }
        let hit = perms.iter().any(|order| {
            let mut bindings = vec![[None; 4]];
            for (pat, &idx) in rule.premises.iter().zip(order.iter()) {
                let Some(tree) = prem_trees.get(idx) else {
                    return false;
                };
                let mut next = Vec::new();
                for b in bindings {
                    next.extend(form_fits(pat, tree, b));
                }
                bindings = next;
                if bindings.is_empty() {
                    return false;
                }
            }
            bindings
                .into_iter()
                .any(|b| !form_fits(rule.conclusion, &conc_tree, b).is_empty())
        });
        if hit {
            return Ok(Value::Text(if spanish { rule.es } else { rule.en }.into()));
        }
    }
    let names: Vec<&str> = RULES.iter().map(|r| r.en).collect();
    Err(MathError::DomainError(format!(
        "inference: this argument has the form of none of the rules the kit names ({}). follows(premises, conclusion) says whether the conclusion follows from them.",
        names.join(", ")
    )))
}
