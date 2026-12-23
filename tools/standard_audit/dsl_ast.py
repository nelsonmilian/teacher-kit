"""Syntactic DSL parser and live-dataflow analyzer (zero mathematical evaluation).

Parses Teacher Kit's math-engine DSL grammar into an explicit AST and computes
backward dataflow from the returned expression (and live keep(...) bindings) so
production validators can inspect:
  - which functions, receiver methods, and record fields ACTUALLY contribute to the result;
  - whether any dead/unrelated computations (e.g. `let _ = compound_interest(...)`) appear;
  - which `given.*` and `figure.*` inputs flow into the answer;
  - structural shapes for comparisons (two distinct operand branches + relation/difference),
    inverse/missing-input solves, sequence derivations, and statistics/two-way/geometry actions.

Never evaluates math — all mathematical truth comes from the Rust engine reports.
"""
from __future__ import annotations

from dataclasses import dataclass, field


# ---------------------------------------------------------------------------
# Lexer (matches rust/crates/math-engine-dsl/src/parser.rs)
# ---------------------------------------------------------------------------

_CONTINUATION_TOKENS = frozenset({
    "PLUS", "MINUS", "STAR", "SLASH", "CARET",
    "EQ", "EQEQ", "NE", "LT", "LE", "GT", "GE",
    "AND", "OR", "BANG", "COMMA", "DOT",
    "LPAREN", "LBRACKET", "LBRACE", "NEWLINE", "SEMI",
})
_KEYWORDS = {"let": "LET", "if": "IF", "else": "ELSE", "true": "TRUE", "false": "FALSE"}


@dataclass(frozen=True)
class Token:
    kind: str
    value: str
    pos: int


class DslParseError(ValueError):
    pass


def tokenize(src: str) -> list[Token]:
    out: list[Token] = []
    n = len(src)
    i = 0
    depth = 0

    def end_line(pos: int) -> None:
        if depth == 0 and out and out[-1].kind not in _CONTINUATION_TOKENS:
            out.append(Token("NEWLINE", "\n", pos))

    while i < n:
        ch = src[i]
        if ch in " \t\r":
            i += 1
            continue
        if ch == "\n":
            end_line(i)
            i += 1
            continue
        if ch == "#":
            while i < n and src[i] != "\n":
                i += 1
            continue
        if ch == "/" and i + 1 < n and src[i + 1] == "/":
            while i < n and src[i] != "\n":
                i += 1
            continue
        if ch == "/" and i + 1 < n and src[i + 1] == "*":
            end = src.find("*/", i + 2)
            if end == -1:
                raise DslParseError(f"Unterminated block comment at {i}")
            i = end + 2
            continue
        two = src[i : i + 2]
        if two in ("==", "!=", "<=", ">=", "&&", "||"):
            kind = {"==": "EQEQ", "!=": "NE", "<=": "LE", ">=": "GE", "&&": "AND", "||": "OR"}[two]
            out.append(Token(kind, two, i))
            i += 2
            continue
        single = {
            "+": "PLUS", "-": "MINUS", "*": "STAR", "/": "SLASH", "^": "CARET",
            "=": "EQ", "!": "BANG", "<": "LT", ">": "GT",
            "(": "LPAREN", ")": "RPAREN", "[": "LBRACKET", "]": "RBRACKET",
            "{": "LBRACE", "}": "RBRACE", ",": "COMMA", ".": "DOT", ";": "SEMI",
        }
        if ch in single:
            kind = single[ch]
            if kind in ("LPAREN", "LBRACKET"):
                depth += 1
            elif kind in ("RPAREN", "RBRACKET"):
                depth = max(0, depth - 1)
            out.append(Token(kind, ch, i))
            i += 1
            continue
        if ch in ('"', "'"):
            quote = ch
            start = i
            i += 1
            buf: list[str] = []
            closed = False
            while i < n:
                c = src[i]
                if c == quote:
                    i += 1
                    closed = True
                    break
                if c == "\\" and i + 1 < n:
                    buf.append(src[i + 1])
                    i += 2
                else:
                    buf.append(c)
                    i += 1
            if not closed:
                raise DslParseError(f"Unterminated string literal at {start}")
            out.append(Token("STR", "".join(buf), start))
            continue
        if ch.isdigit():
            start = i
            while i < n and src[i].isdigit():
                i += 1
            if i + 1 < n and src[i] == "." and src[i + 1].isdigit():
                i += 1
                while i < n and src[i].isdigit():
                    i += 1
            if i < n and src[i] in "eE":
                i += 1
                if i < n and src[i] in "+-":
                    i += 1
                if i >= n or not src[i].isdigit():
                    raise DslParseError(f"Invalid exponent at {start}")
                while i < n and src[i].isdigit():
                    i += 1
            out.append(Token("NUMBER", src[start:i], start))
            continue
        if ch.isalpha() or ch in ("_", "$"):
            start = i
            while i < n and (src[i].isalnum() or src[i] in ("_", "$")):
                i += 1
            word = src[start:i]
            out.append(Token(_KEYWORDS.get(word, "IDENT"), word, start))
            continue
        raise DslParseError(f"Unexpected character {ch!r} at {i}")
    out.append(Token("EOF", "", n))
    return out


# ---------------------------------------------------------------------------
# AST Nodes
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class NumberLit:
    raw: str


@dataclass(frozen=True)
class StringLit:
    value: str


@dataclass(frozen=True)
class BoolLit:
    value: bool


@dataclass(frozen=True)
class Ident:
    name: str


@dataclass(frozen=True)
class ListLit:
    items: tuple[object, ...]


@dataclass(frozen=True)
class UnaryOp:
    op: str
    operand: object


@dataclass(frozen=True)
class BinaryOp:
    op: str
    left: object
    right: object


@dataclass(frozen=True)
class Call:
    func: object
    args: tuple[object, ...]


@dataclass(frozen=True)
class Attr:
    obj: object
    name: str


@dataclass(frozen=True)
class Index:
    obj: object
    index: object


@dataclass(frozen=True)
class IfExpr:
    cond: object
    then_branch: object
    else_branch: object


@dataclass(frozen=True)
class LetStmt:
    names: tuple[str, ...]
    value: object


@dataclass(frozen=True)
class ExprStmt:
    expr: object


@dataclass(frozen=True)
class Program:
    statements: tuple[object, ...]
    result: object


# ---------------------------------------------------------------------------
# Recursive-Descent Parser
# ---------------------------------------------------------------------------


class _Parser:
    def __init__(self, tokens: list[Token]) -> None:
        self.tokens = tokens
        self.pos = 0

    def peek(self) -> Token:
        return self.tokens[self.pos]

    def bump(self) -> Token:
        tok = self.tokens[self.pos]
        if self.pos < len(self.tokens) - 1:
            self.pos += 1
        return tok

    def expect(self, kind: str) -> Token:
        tok = self.peek()
        if tok.kind != kind:
            raise DslParseError(f"Expected {kind}, got {tok.kind} ({tok.value!r}) at {tok.pos}")
        return self.bump()

    def skip_seps(self) -> None:
        while self.peek().kind in ("NEWLINE", "SEMI"):
            self.bump()

    def skip_newlines(self) -> None:
        while self.peek().kind == "NEWLINE":
            self.bump()

    def parse_program(self) -> Program:
        stmts: list[object] = []
        self.skip_seps()
        while self.peek().kind != "EOF":
            if self.peek().kind == "LET":
                stmts.append(self.parse_let())
            else:
                stmts.append(ExprStmt(self.parse_expr()))
            if self.peek().kind not in ("NEWLINE", "SEMI", "EOF"):
                raise DslParseError(f"Unexpected token {self.peek().kind} ({self.peek().value!r}) at {self.peek().pos}")
            self.skip_seps()
        if not stmts:
            raise DslParseError("Empty DSL program")
        last = stmts.pop()
        if isinstance(last, ExprStmt):
            return Program(tuple(stmts), last.expr)
        raise DslParseError("Program cannot end with a let binding")

    def parse_let(self) -> LetStmt:
        self.expect("LET")
        if self.peek().kind == "LPAREN":
            self.bump()
            names: list[str] = []
            while True:
                self.skip_newlines()
                names.append(self.expect("IDENT").value)
                self.skip_newlines()
                if self.peek().kind == "COMMA":
                    self.bump()
                    self.skip_newlines()
                    if self.peek().kind == "RPAREN":
                        break
                else:
                    break
            self.expect("RPAREN")
            pat = tuple(names)
        else:
            pat = (self.expect("IDENT").value,)
        self.expect("EQ")
        return LetStmt(pat, self.parse_expr())

    def parse_expr(self) -> object:
        if self.peek().kind == "IF":
            return self.parse_if()
        return self.parse_or()

    def parse_if(self) -> IfExpr:
        self.expect("IF")
        cond = self.parse_or()
        self.skip_newlines()
        self.expect("LBRACE")
        self.skip_newlines()
        then_expr = self.parse_expr()
        self.skip_newlines()
        self.expect("RBRACE")
        self.skip_newlines()
        self.expect("ELSE")
        self.skip_newlines()
        if self.peek().kind == "IF":
            else_expr: object = self.parse_if()
        else:
            self.expect("LBRACE")
            self.skip_newlines()
            else_expr = self.parse_expr()
            self.skip_newlines()
            self.expect("RBRACE")
        return IfExpr(cond, then_expr, else_expr)

    def parse_or(self) -> object:
        left = self.parse_and()
        while self.peek().kind == "OR":
            op = self.bump().value
            left = BinaryOp(op, left, self.parse_and())
        return left

    def parse_and(self) -> object:
        left = self.parse_cmp()
        while self.peek().kind == "AND":
            op = self.bump().value
            left = BinaryOp(op, left, self.parse_cmp())
        return left

    def parse_cmp(self) -> object:
        left = self.parse_add()
        while self.peek().kind in ("EQEQ", "NE", "LT", "LE", "GT", "GE"):
            op = self.bump().value
            left = BinaryOp(op, left, self.parse_add())
        return left

    def parse_add(self) -> object:
        left = self.parse_mul()
        while self.peek().kind in ("PLUS", "MINUS"):
            op = self.bump().value
            left = BinaryOp(op, left, self.parse_mul())
        return left

    def parse_mul(self) -> object:
        left = self.parse_pow()
        while self.peek().kind in ("STAR", "SLASH"):
            op = self.bump().value
            left = BinaryOp(op, left, self.parse_pow())
        return left

    def parse_pow(self) -> object:
        # Unary minus binds looser than ^ in standard math / Rust DSL, or tighter?
        # Handle unary before power and right-associative ^ cleanly.
        base = self.parse_unary()
        if self.peek().kind == "CARET":
            self.bump()
            exp = self.parse_pow()
            return BinaryOp("^", base, exp)
        return base

    def parse_unary(self) -> object:
        if self.peek().kind in ("MINUS", "PLUS", "BANG"):
            op = self.bump().value
            return UnaryOp(op, self.parse_unary())
        return self.parse_postfix()

    def parse_postfix(self) -> object:
        expr = self.parse_primary()
        while True:
            kind = self.peek().kind
            if kind == "LPAREN":
                self.bump()
                args: list[object] = []
                self.skip_newlines()
                if self.peek().kind != "RPAREN":
                    while True:
                        self.skip_newlines()
                        args.append(self.parse_expr())
                        self.skip_newlines()
                        if self.peek().kind == "COMMA":
                            self.bump()
                            self.skip_newlines()
                            if self.peek().kind == "RPAREN":
                                break
                        else:
                            break
                self.expect("RPAREN")
                expr = Call(expr, tuple(args))
            elif kind == "DOT":
                self.bump()
                self.skip_newlines()
                name = self.expect("IDENT").value
                expr = Attr(expr, name)
            elif kind == "LBRACKET":
                self.bump()
                self.skip_newlines()
                idx = self.parse_expr()
                self.skip_newlines()
                self.expect("RBRACKET")
                expr = Index(expr, idx)
            else:
                break
        return expr

    def parse_primary(self) -> object:
        tok = self.peek()
        if tok.kind == "NUMBER":
            self.bump()
            return NumberLit(tok.value)
        if tok.kind == "STR":
            self.bump()
            return StringLit(tok.value)
        if tok.kind == "TRUE":
            self.bump()
            return BoolLit(True)
        if tok.kind == "FALSE":
            self.bump()
            return BoolLit(False)
        if tok.kind == "IDENT":
            self.bump()
            return Ident(tok.value)
        if tok.kind == "LPAREN":
            self.bump()
            self.skip_newlines()
            inner = self.parse_expr()
            self.skip_newlines()
            self.expect("RPAREN")
            return inner
        if tok.kind == "LBRACKET":
            self.bump()
            items: list[object] = []
            self.skip_newlines()
            if self.peek().kind != "RBRACKET":
                while True:
                    self.skip_newlines()
                    items.append(self.parse_expr())
                    self.skip_newlines()
                    if self.peek().kind == "COMMA":
                        self.bump()
                        self.skip_newlines()
                        if self.peek().kind == "RBRACKET":
                            break
                    else:
                        break
            self.expect("RBRACKET")
            return ListLit(tuple(items))
        raise DslParseError(f"Unexpected token {tok.kind} ({tok.value!r}) at {tok.pos}")


def parse_program(src: str) -> Program:
    return _Parser(tokenize(src)).parse_program()


# ---------------------------------------------------------------------------
# Live Dataflow & Structural Analysis
# ---------------------------------------------------------------------------

_CONSTRUCTOR_TYPES = frozenset({
    "F", "root", "Complex", "P", "Point", "Vector", "SetOf", "Interval",
    "Equation", "Line", "Inequality", "Piecewise", "Data", "TwoWay",
    "Matrix", "Logic", "Every", "Amount", "Time", "Fraction", "Mixed",
    "Ratio", "Network", "Schedule", "Tree", "Relation", "Machine",
    "Election", "Pattern", "Integral", "Sigma", "Sum", "Shape",
    "normal", "binomial", "primes", "expanded", "sin", "cos", "tan",
})
_TRANSPARENT_WRAPPERS = frozenset({
    "rounded", "round", "money", "qty", "unit", "abs", "F", "known", "nearest", "significant",
})
_COMPARISON_OPS = frozenset({"-", "<", "<=", ">", ">=", "==", "!="})
_COMPARISON_FUNCS = frozenset({
    "max", "min", "greatest", "least", "positionOfLargest", "positionOfSmallest",
    "line_relation", "similar_sss", "is_independent", "Ratio", "solve_linear", "unit_rate",
})
_COMPARISON_METHODS = frozenset({"cmp", "eq", "lt", "le", "gt", "ge", "equivalent"})


@dataclass
class DslAnalysis:
    source: str
    program: Program
    live_calls: list[tuple[str, tuple[object, ...]]] = field(default_factory=list)
    live_methods: list[tuple[str | None, str, tuple[object, ...]]] = field(default_factory=list)
    live_fields: list[tuple[str | None, str]] = field(default_factory=list)
    live_givens: set[str] = field(default_factory=set)
    live_figure_fields: set[str] = field(default_factory=set)
    live_idents: set[str] = field(default_factory=set)
    live_binary_ops: set[str] = field(default_factory=set)
    live_has_if: bool = False
    dead_bindings: list[str] = field(default_factory=list)
    dead_statements: list[int] = field(default_factory=list)
    kept_names: list[str] = field(default_factory=list)
    extra_calls: int = 0
    numeric_literals: list[str] = field(default_factory=list)
    numeric_lists: list[list[float]] = field(default_factory=list)
    has_two_operand_comparison: bool = False
    has_inverse_or_missing_structure: bool = False
    top_level_call: str | None = None
    top_level_method: tuple[str | None, str] | None = None
    top_level_field: tuple[str | None, str] | None = None
    env_exprs: dict[str, object] = field(default_factory=dict)

    @property
    def live_call_names(self) -> set[str]:
        return {name for name, _ in self.live_calls}

    @property
    def live_method_pairs(self) -> set[tuple[str | None, str]]:
        return {(recv, meth) for recv, meth, _ in self.live_methods}

    @property
    def live_field_pairs(self) -> set[tuple[str | None, str]]:
        return set(self.live_fields)


def _free_vars(node: object) -> set[str]:
    if isinstance(node, Ident):
        return {node.name}
    if isinstance(node, (NumberLit, StringLit, BoolLit)):
        return set()
    if isinstance(node, ListLit):
        out: set[str] = set()
        for item in node.items:
            out |= _free_vars(item)
        return out
    if isinstance(node, UnaryOp):
        return _free_vars(node.operand)
    if isinstance(node, BinaryOp):
        return _free_vars(node.left) | _free_vars(node.right)
    if isinstance(node, Call):
        out = _free_vars(node.func)
        for arg in node.args:
            out |= _free_vars(arg)
        return out
    if isinstance(node, Attr):
        return _free_vars(node.obj)
    if isinstance(node, Index):
        return _free_vars(node.obj) | _free_vars(node.index)
    if isinstance(node, IfExpr):
        return _free_vars(node.cond) | _free_vars(node.then_branch) | _free_vars(node.else_branch)
    return set()


def _is_keep_or_extra(expr: object) -> tuple[str | None, str | None]:
    """Return ('keep', key) or ('extra', None) or (None, None)."""
    if isinstance(expr, Call) and isinstance(expr.func, Ident):
        if expr.func.name == "keep" and len(expr.args) >= 2 and isinstance(expr.args[0], StringLit):
            return "keep", expr.args[0].value
        if expr.func.name == "extra":
            return "extra", None
    return None, None


def _expr_type(node: object, env_types: dict[str, str | None]) -> str | None:
    if isinstance(node, Ident):
        return env_types.get(node.name)
    if isinstance(node, Call):
        if isinstance(node.func, Ident):
            if node.func.name in _CONSTRUCTOR_TYPES:
                return node.func.name
            return node.func.name
        if isinstance(node.func, Attr):
            base = _expr_type(node.func.obj, env_types)
            if base == "P" and node.func.name == "div":
                return "P.div"
            if base == "Data" and node.func.name == "line":
                return "Regression"
            return base
    if isinstance(node, Attr):
        base = _expr_type(node.obj, env_types)
        return base
    return None


def _extract_numeric(node: object) -> float | None:
    if isinstance(node, NumberLit):
        try:
            return float(node.raw)
        except ValueError:
            return None
    if isinstance(node, UnaryOp) and node.op == "-":
        val = _extract_numeric(node.operand)
        return -val if val is not None else None
    return None


def _contains_domain_operand(node: object, env_exprs: dict[str, object]) -> bool:
    """True if node represents a mathematical quantity/input/computation (not a bare boolean/string tag)."""
    if isinstance(node, (StringLit, BoolLit)):
        return False
    if isinstance(node, (NumberLit, ListLit, BinaryOp, UnaryOp, Call, Attr, Index, IfExpr)):
        return True
    if isinstance(node, Ident):
        if node.name in env_exprs:
            return _contains_domain_operand(env_exprs[node.name], env_exprs)
        return True
    return False


def _unwrap_expr(node: object, env_exprs: dict[str, object], seen: frozenset[str] = frozenset()) -> object:
    """Unwrap transparent formatting wrappers and single-variable aliases to inspect core structure."""
    while True:
        if isinstance(node, Ident) and node.name in env_exprs and node.name not in seen:
            seen = seen | {node.name}
            node = env_exprs[node.name]
            continue
        if isinstance(node, Call) and isinstance(node.func, Ident) and node.func.name in _TRANSPARENT_WRAPPERS and node.args:
            node = node.args[0]
            continue
        return node


def _has_two_operand_comparison(node: object, env_exprs: dict[str, object], env_types: dict[str, str | None], depth: int = 0) -> bool:
    if depth > 10:
        return False
    core = _unwrap_expr(node, env_exprs)
    if isinstance(core, IfExpr):
        return _has_two_operand_comparison(core.cond, env_exprs, env_types, depth + 1) or (
            isinstance(core.cond, BinaryOp) and core.cond.op in ("<", "<=", ">", ">=", "==", "!=")
        )
    if isinstance(core, ListLit) and len(core.items) >= 2:
        if any(_has_two_operand_comparison(item, env_exprs, env_types, depth + 1) for item in core.items):
            return True
    if isinstance(core, BinaryOp):
        if core.op in _COMPARISON_OPS:
            if _contains_domain_operand(core.left, env_exprs) and _contains_domain_operand(core.right, env_exprs):
                return True
        if core.op == "/":
            # Ratio comparison between two domain quantities (e.g., 0.8 / 0.008 or area2 / area1)
            if _contains_domain_operand(core.left, env_exprs) and _contains_domain_operand(core.right, env_exprs):
                return True
        if core.op in ("*", "+"):
            if _has_two_operand_comparison(core.left, env_exprs, env_types, depth + 1) or _has_two_operand_comparison(
                core.right, env_exprs, env_types, depth + 1
            ):
                return True
        if core.op in ("&&", "||"):
            return _has_two_operand_comparison(core.left, env_exprs, env_types, depth + 1) or _has_two_operand_comparison(
                core.right, env_exprs, env_types, depth + 1
            )
    if isinstance(core, Call):
        if isinstance(core.func, Ident):
            if core.func.name in (_COMPARISON_FUNCS | {"pairing"}):
                return True
            if core.func.name in ("claim", "always", "limit", "select", "solve") and core.args:
                if any(_has_two_operand_comparison(arg, env_exprs, env_types, depth + 1) for arg in core.args):
                    return True
            if core.func.name in ("SetOf", "Ordered", "AnyOrder") and len(core.args) >= 2:
                return True
            if core.func.name == "Point" and len(core.args) == 2:
                if any(
                    isinstance(sub, Call) and isinstance(sub.func, Attr) and sub.func.name in ("inverse", "meets")
                    for arg in core.args
                    for sub in _walk_nodes(_unwrap_expr(arg, env_exprs))
                ):
                    return True
                for arg in core.args:
                    if isinstance(arg, Call) and isinstance(arg.func, Attr) and isinstance(arg.func.obj, Ident):
                        bound_expr = env_exprs.get(arg.func.obj.name)
                        if bound_expr and any(
                            isinstance(sub, Call) and isinstance(sub.func, Attr) and sub.func.name in ("inverse", "meets")
                            for sub in _walk_nodes(bound_expr)
                        ):
                            return True
        if isinstance(core.func, Attr):
            if core.func.name in (_COMPARISON_METHODS | {"sub", "div", "and", "or", "meets", "intersect", "minus", "where"}):
                return True
            if core.func.name in ("at", "mul", "add", "simplest") and _has_two_operand_comparison(core.func.obj, env_exprs, env_types, depth + 1):
                return True
            if core.func.name == "mul" and core.args and _has_two_operand_comparison(core.args[0], env_exprs, env_types, depth + 1):
                return True
    if isinstance(core, Index):
        if _has_two_operand_comparison(core.obj, env_exprs, env_types, depth + 1) or _has_two_operand_comparison(
            core.index, env_exprs, env_types, depth + 1
        ):
            return True
    return False


def _has_inverse_structure(node: object, env_exprs: dict[str, object]) -> bool:
    """Detect whether live DSL solves or inverts for an unknown/missing component."""
    core = _unwrap_expr(node, env_exprs)
    if isinstance(core, BinaryOp) and core.op in ("/", "-", "+", "^"):
        return True
    if isinstance(core, UnaryOp) and core.op == "-":
        return True
    if isinstance(core, Call):
        if isinstance(core.func, Ident) and core.func.name in (
            "isolate", "solve", "solve_linear", "solve_ineq", "solve_complex", "power_roots",
            "root", "sqrt", "proportion", "unit_rate", "asin", "acos", "atan", "log", "ln", "pow",
            "Line", "Equation", "Vector", "Fraction",
        ):
            return True
        if isinstance(core.func, Attr) and core.func.name in (
            "solvedFor", "roots", "in", "meets", "inverse", "over", "quotient", "sub", "div",
            "cutoff", "late", "minus", "factored", "arg", "vertex", "places", "multiplicity",
        ):
            return True
    for sub in _walk_nodes(core):
        if isinstance(sub, BinaryOp) and sub.op in ("-", "/"):
            return True
        if isinstance(sub, Call) and isinstance(sub.func, Ident) and sub.func.name in (
            "isolate", "solve", "solve_linear", "solve_ineq", "power_roots", "proportion", "unit_rate",
            "root", "sqrt", "asin", "acos", "atan", "log", "ln", "zero", "zeros",
        ):
            return True
        if isinstance(sub, Call) and isinstance(sub.func, Attr) and sub.func.name in (
            "solvedFor", "roots", "in", "over", "quotient", "sub", "div", "cutoff", "late",
            "minus", "factored", "arg", "vertex",
        ):
            return True
    return False


def _walk_nodes(node: object):
    yield node
    if isinstance(node, ListLit):
        for item in node.items:
            yield from _walk_nodes(item)
    elif isinstance(node, UnaryOp):
        yield from _walk_nodes(node.operand)
    elif isinstance(node, BinaryOp):
        yield from _walk_nodes(node.left)
        yield from _walk_nodes(node.right)
    elif isinstance(node, Call):
        yield from _walk_nodes(node.func)
        for arg in node.args:
            yield from _walk_nodes(arg)
    elif isinstance(node, Attr):
        yield from _walk_nodes(node.obj)
    elif isinstance(node, Index):
        yield from _walk_nodes(node.obj)
        yield from _walk_nodes(node.index)
    elif isinstance(node, IfExpr):
        yield from _walk_nodes(node.cond)
        yield from _walk_nodes(node.then_branch)
        yield from _walk_nodes(node.else_branch)


def analyze(src: str, *, referenced_kept: set[str] | None = None, open_item: bool = False) -> DslAnalysis:
    """Parse DSL and perform backward liveness + structural feature extraction."""
    prog = parse_program(src)
    result_info = DslAnalysis(source=src, program=prog)

    # Track statement definitions in order.
    stmts = list(prog.statements)
    env_types: dict[str, str | None] = {}
    env_exprs: dict[str, object] = {}
    def_index: dict[str, int] = {}

    for idx, stmt in enumerate(stmts):
        if isinstance(stmt, LetStmt):
            inferred = _expr_type(stmt.value, env_types)
            for name in stmt.names:
                env_types[name] = inferred
                env_exprs[name] = stmt.value
                def_index[name] = idx

    # Backward liveness from prog.result and live keep(...) / extra(...) statements.
    live_stmt_indices: set[int] = set()
    needed_vars: set[str] = set()

    result_kind, result_key = _is_keep_or_extra(prog.result)
    if result_kind == "keep" and result_key is not None:
        result_info.kept_names.append(result_key)
        if referenced_kept is None or result_key in referenced_kept or open_item:
            needed_vars |= _free_vars(prog.result)
    else:
        needed_vars |= _free_vars(prog.result)

    for idx, stmt in enumerate(stmts):
        if isinstance(stmt, ExprStmt):
            kind, key = _is_keep_or_extra(stmt.expr)
            if kind == "keep" and key is not None:
                result_info.kept_names.append(key)
                if referenced_kept is None or key in referenced_kept or open_item:
                    live_stmt_indices.add(idx)
                    needed_vars |= _free_vars(stmt.expr)
                else:
                    result_info.dead_statements.append(idx)
            elif kind == "extra":
                result_info.extra_calls += 1
                live_stmt_indices.add(idx)
                needed_vars |= _free_vars(stmt.expr)
            else:
                result_info.dead_statements.append(idx)

    # Fixed-point backward closure over let bindings.
    changed = True
    while changed:
        changed = False
        for idx in range(len(stmts) - 1, -1, -1):
            stmt = stmts[idx]
            if isinstance(stmt, LetStmt) and idx not in live_stmt_indices:
                if any(name in needed_vars for name in stmt.names):
                    live_stmt_indices.add(idx)
                    needed_vars |= _free_vars(stmt.value)
                    changed = True

    for idx, stmt in enumerate(stmts):
        if isinstance(stmt, LetStmt) and idx not in live_stmt_indices:
            result_info.dead_bindings.extend(stmt.names)

    # Collect calls, methods, fields, inputs ONLY from live AST nodes.
    live_roots: list[object] = []
    for idx in sorted(live_stmt_indices):
        stmt = stmts[idx]
        if isinstance(stmt, LetStmt):
            live_roots.append(stmt.value)
        elif isinstance(stmt, ExprStmt):
            live_roots.append(stmt.expr)
    live_roots.append(prog.result)

    def _visit(node: object) -> None:
        if isinstance(node, Ident):
            result_info.live_idents.add(node.name)
        elif isinstance(node, NumberLit):
            result_info.numeric_literals.append(node.raw)
        elif isinstance(node, ListLit):
            nums = [_extract_numeric(item) for item in node.items]
            if nums and all(x is not None for x in nums):
                result_info.numeric_lists.append([float(x) for x in nums if x is not None])
            for item in node.items:
                _visit(item)
        elif isinstance(node, UnaryOp):
            _visit(node.operand)
        elif isinstance(node, BinaryOp):
            result_info.live_binary_ops.add(node.op)
            _visit(node.left)
            _visit(node.right)
        elif isinstance(node, IfExpr):
            result_info.live_has_if = True
            _visit(node.cond)
            _visit(node.then_branch)
            _visit(node.else_branch)
        elif isinstance(node, Index):
            _visit(node.obj)
            _visit(node.index)
        elif isinstance(node, Attr):
            if isinstance(node.obj, Ident) and node.obj.name == "given":
                result_info.live_givens.add(node.name)
                return
            if isinstance(node.obj, Ident) and node.obj.name == "figure":
                result_info.live_figure_fields.add(node.name)
                return
            recv_type = _expr_type(node.obj, env_types)
            result_info.live_fields.append((recv_type, node.name))
            _visit(node.obj)
        elif isinstance(node, Call):
            if isinstance(node.func, Ident):
                result_info.live_calls.append((node.func.name, node.args))
                for arg in node.args:
                    _visit(arg)
            elif isinstance(node.func, Attr):
                recv_type = _expr_type(node.func.obj, env_types)
                result_info.live_methods.append((recv_type, node.func.name, node.args))
                _visit(node.func.obj)
                for arg in node.args:
                    _visit(arg)
            else:
                _visit(node.func)
                for arg in node.args:
                    _visit(arg)

    for root in live_roots:
        _visit(root)

    # Top-level call/method/field after unwrapping transparent wrappers.
    core = _unwrap_expr(prog.result, env_exprs)
    if isinstance(core, Call) and isinstance(core.func, Ident):
        result_info.top_level_call = core.func.name
    elif isinstance(core, Call) and isinstance(core.func, Attr):
        result_info.top_level_method = (_expr_type(core.func.obj, env_types), core.func.name)
    elif isinstance(core, Attr) and not (isinstance(core.obj, Ident) and core.obj.name in ("given", "figure")):
        result_info.top_level_field = (_expr_type(core.obj, env_types), core.name)

    result_info.has_two_operand_comparison = _has_two_operand_comparison(prog.result, env_exprs, env_types)
    result_info.has_inverse_or_missing_structure = _has_inverse_structure(prog.result, env_exprs)
    result_info.env_exprs = dict(env_exprs)
    return result_info
