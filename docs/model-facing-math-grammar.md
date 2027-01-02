# Model-facing math grammar and lowering specification

Status: **Stream A2 frozen draft** for Stream A3 implementation, aligned with the frozen contract in [two-work-streams-plan.md](two-work-streams-plan.md).

The strict DSL (`reference/math-engine.md`) remains the trusted backend for authored checks, grading, proofs, and `eval`. The model-facing front end lowers natural textbook notation and restricted Python-like programs to the exact same `math_engine_dsl::ast::Program` AST and executes with existing exact semantics. Every rule fails closed on ambiguity.

---

## 1. Layers and entry points

| Layer | Entry points | Purpose | Notes |
| --- | --- | --- | --- |
| **Strict DSL (trusted)** | `math_engine_dsl::run`, WASM `eval_dsl`, `check_pack_json`, CLI `eval` | Authored checks, grading, proofs | Unchanged grammar and semantics. Never invokes natural or model-facing lowering. |
| **Single-line textbook math** | `math_engine_dsl::natural::evaluate`, WASM `eval_math` (`try_dsl: false`), CLI `math`, `check_chain` | Standalone single-line expressions, equations, 2×2 systems, step-chain checks | Unchanged single-line reader; no statements, quotes, or comments. |
| **Model-facing front end (untrusted, fail-closed)** | `math_engine_dsl::model::try_eval`, WASM `eval_math` (`try_dsl: true`), CLI `try` (without bindings) | Interactive tool calls from LLMs | Checks `//`, tries strict DSL first, retries only `Parse`/`Static` errors via lowering to the strict AST, and returns `interpreted` whenever rewritten. |

**Supplying bindings** (e.g. `node src/math_engine.mjs try '...' '{"given":{...}}'`) always runs the strict authored DSL (`evalDsl`), never the model-facing front end.

---

## 2. Formal EBNF

```ebnf
program         = stmt_sep* (stmt stmt_sep+)* expr stmt_sep* EOF ;
stmt_sep        = NEWLINE | ";" ;

stmt            = "let" pattern "=" expr
                | pattern "=" expr
                | ("keep" | "extra") "(" arg_list ")" ;
pattern         = IDENT
                | "(" IDENT "," IDENT ("," IDENT)* ","? ")" ;

expr            = ternary ;
ternary         = or_expr ("if" or_expr "else" ternary)?
                | "if" or_expr "{" expr "}" "else" "{" expr "}" ;

or_expr         = and_expr (("||" | "or") and_expr)* ;
and_expr        = comparison (("&&" | "and") comparison)* ;
comparison      = add_expr (rel_op add_expr)* ;      (* at most 8 chained ops *)
rel_op          = "==" | "!=" | "=" | "<=" | ">=" | "<" | ">" | "≤" | "≥" ;

add_expr        = mul_expr (("+" | "-") mul_expr)* ;
mul_expr        = unary (("*" | "/" | JUXTAPOSE) unary)* ;

unary           = ("-" | "!" | "not") unary
                | power ;
power           = postfix (("^" | "**" | SUP_CARET) unary)? ;

postfix         = primary ( "." IDENT ("(" arg_list? ")")?
                          | "[" expr "]" )* ;

primary         = NUMBER | MIXED_NUMBER | VULGAR_FRACTION
                | STRING | "true" | "True" | "false" | "False"
                | IDENT
                | "√" sqrt_arg
                | "(" expr ")"
                | "(" expr "," (expr ("," expr)*)? ","? ")"
                | "[" "]"
                | "[" list_comp "]"
                | "[" expr ("," expr)* ","? "]"
                | "if" "(" expr "," expr "," expr ")"
                | agg_name "(" gen_comp ")"
                | IDENT "(" arg_list? ")" ;

sqrt_arg        = NUMBER | "PI" | "pi" | "π" | "(" expr ")" ;
list_comp       = expr "for" IDENT "in" expr ("if" expr)? ;
gen_comp        = expr "for" IDENT "in" expr ("if" expr)? ;
agg_name        = "sum" | "prod" | "len" | "min" | "max" | "mean" | "median" ;
arg_list        = expr ("," expr)* ","? ;
```

### Lexical rules

- **Numbers:** ASCII integers, decimals (`0.25`), scientific notation (`2.3e-4`). Converted directly to exact `Rational` (no binary float).
- **Unicode normalization:** `−` → `-`, `×` and `·` → `*`, `÷` → `DivGlyph`, `√` → `SqrtGlyph`, `≤` → `<=`, `≥` → `>=`, `π` → `PI`, NBSP/thin spaces (`\u{a0}`, `\u{2009}`, `\u{202f}`) skipped.
- **Superscripts:** `⁰`–`⁹` immediately attached to `NUMBER`, `IDENT`, or `)` produce `SUP_CARET` + `NUMBER` (e.g. `x²` → `x ^ 2`, `(a+b)³` → `(a+b) ^ 3`).
- **Vulgar fractions:** `½`, `¼`, `¾`, `⅐`–`⅞` lex as exact rational atoms.
- **Mixed numbers:** positive integer `w` followed by a proper nonzero fraction `n/d` (`0 < n < d`, compact digits with no spaces around `/`) or a vulgar fraction (`1½`). Sign stays outside so `−1 1/2` parses as `-(3/2)`.
- **Compact fraction after `÷`:** `2 ÷ 1/2` parses as `2 / (1/2) = 4`.
- **Power operator:** `^`, `**`, and superscripts share the same `Pow` token.
- **Comments:** `#` to end of line. `//` outside string literals and `#` comments is **refused** in `try` with a `floor(lhs/rhs)` (or `floor(a/b)`) suggestion; authored checks keep their existing `//` comment behavior.
- **Strings:** `"..."` or `'...'` with escapes `\\`, `\"`, `\'`.
- **Rejected Python/mutation syntax:** `+=`, `-=`, `*=`, `/=`, statement-level `for ...:`, `while`, `def`, `import`, `from`, `class`, `lambda` fail closed with explicit hints.
- **Single-line `d/dx(expr)`:** when the entire input starts with `d/d<letter>(expr)` with one variable, it lowers to `derivative(expr, "<letter>")` (matching `natural.rs`).
- **Brace system sugar:** `solve({eq1, eq2})` (exactly two explicit equations) accepts `{...}` as `[...]` (matching `natural.rs`).

---

## 3. Precedence and associativity table

From lowest (1) to highest (10), matching `rust/crates/math-engine-dsl/src/parser.rs`:

| Level | Operators / forms | Associativity | Notes |
| ---: | --- | --- | --- |
| 1 | `a if c else b`, `if c { a } else { b }` | Right | `then` and `else` are lazy; `else` is required. |
| 2 | `||`, `or` | Left | Boolean disjunction. |
| 3 | `&&`, `and` | Left | Boolean conjunction. |
| 4 | `==`, `!=`, `=`, `<`, `<=`, `>`, `>=` (and chains) | Chain | Up to 8 adjacent ops. Boolean context forbids `=`. |
| 5 | `+`, `-` | Left | Addition and subtraction. |
| 6 | `*`, `/`, `JUXTAPOSE` | Left | `JUXTAPOSE` immediately after `/` is refused. |
| 7 | Unary `-`, `!`, `not` | Right | `-x^2` parses as `-(x^2)`. |
| 8 | `^`, `**`, superscripts | Right | `2^3^2` parses as `2^(3^2)`. |
| 9 | `.field`, `.method(...)`, `[index]` | Left | Postfix chain. |
| 10 | Literals, identifiers, `(...)`, `[...]`, calls, comprehensions, `√...`, `if(c, a, b)` | — | Primary atoms. |

---

## 4. Ambiguity, scope, and refusal rules

Every rule lists both accepted and rejected examples.

### 4.1 Division and juxtaposition

`JUXTAPOSE` immediately after `/` (or `÷`) is refused because textbooks disagree on whether `1/2x` means `(1/2)x` or `1/(2x)`.

- **Accepted:** `(1/2)x`, `1/(2x)`, `(6÷2)(1+2)`, `2 ÷ (1/2)^2`, `2 ÷ 1/2`
- **Rejected:** `1/2x`, `6÷2(1+2)`, `1/x(x+1)`, `1/2π`, `1/2√3`, `2÷1/2x`, `2÷1/2/3`

### 4.2 Power and juxtaposition

A juxtaposition directly after `^ <num>` or `^ -<num>` is refused so exponent boundaries stay explicit.

- **Accepted:** `(2^3)x`, `2³x`, `x²(x+1)`, `πr²`
- **Rejected:** `2^3x`, `2^-3x`, `x^2(1+2)`, `x^2²`

### 4.3 Mixed numbers and radicals

- **Accepted:** `2 1/3`, `−1 1/2`, `(-1 1/2)^2`, `1/(2 3/4)`, `1½ × 2`, `√12`, `√π`, `√(2x)`, `√(2)*x`, `√(9+16)`
- **Rejected:** `0 1/3`, `2 4/3`, `2 1/0`, `2.0 1/3`, `1 1 / 3`, `2 1/2 x`, `3 1/2x`, `1/2 3/4`, `√2x`, `√2π`, `√2^2`, `√x`, `√(x)` (symbolic root needs domain checks in strict DSL or `sqrt(P("x"))`)

### 4.4 Bindings before bare variables

Scope resolution runs **before** introducing symbolic `P("x")` nodes:

1. `let name = expr` and non-final bare `name = expr` bind `name` for subsequent statements (`let (a, b) = expr` and `(a, b) = expr` bind tuple elements). Each name may be bound only once; reserved names (`PI`, `E`, `I`, `figure`, `given`, `kept`, `answer`, `language`, `factor`, and built-in functions) are refused. A binding whose RHS is symbolic marks `name` in `symbolic_vars`. Non-final statements other than bindings, `keep(...)`, or `extra(...)` are refused.
2. Trailing bindings on the last line fail closed with a repair: any `let ...`, tuple binding `(a, b) = expr`, already-bound re-assignment (`x = 3\nx = 4`), reserved name, multi-letter `total = expr`, or multiline single-letter `name = expr` where `name` does not appear on the RHS is refused. Single-line `x = 5` / `x = 2x - 4` and multiline equations with a non-ident LHS (`a = 3\nx^2 = a + 1`) or self-referential unbound single letter (`a = 3\nx = 2x - a`) remain equations.
3. List/generator comprehensions bind their loop variable `k` inside `cond` and `body` (removing `k` from `symbolic_vars` while shadowing), and evaluate `iter` in the outer scope.
4. Explicit `map(seq, "k", body)` and `filter(seq, "k", pred)` bind `k` inside `body`/`pred`.
5. Explicit `sigma(term, "k", lo, hi)` evaluates `lo`/`hi` in the outer scope and treats `k` as symbolic inside `term`.
6. Built-in constants `PI`, `E`, `I` stay constants. `pi` and `π` normalize to `PI`.
7. Any remaining **unbound** single ASCII letter (other than `e`, `i`, `E`, `I`) lowers to `P("x")`. Unbound `e` and `i` are refused as ambiguous (use `E` or `I`, or bind them with `let` or `name = expr`).
8. Unbound multi-letter identifiers stay identifiers so static validation produces `unknown identifier` or `unknown function`.
9. Single-letter variable `x` followed by `(` (except `P`, `F`, or immediately after `.`) lowers to `x * (expr)` **only** when the parentheses hold one non-empty expression with no top-level comma and no `for` comprehension keyword. Otherwise it fails closed (no user-defined functions).

- **Accepted:** `let x = 3\n2x + 1` (= `7`), `x = 3\nx + 1` (= `4`), `n = 4\nn^2` (= `16`), `(a, b) = (3, 4)\na + b` (= `7`), `a = 3\nb = 4\na^2 + b^2` (= `25`), `a = 3\nx = 2x - a` (= `3`), `a = 3\nx^2 = a + 1` (= `-2, 2`), `let a = 3\na*x^2 + 2x - 1`, `let n = 5\nn(n-1)` (= `20`), `let i = 4\ni^2` (= `16`), `let e = 2\ne^3 + 1` (= `9`), `x(x+1)` (= `x^2 + x`), `2πr`, `let r = range(0, 5)\n[k^2 for k in r]`
- **Rejected:** `e + 1` (ambiguous `e`), `i + 1` (ambiguous `i`), `x()` (no user functions), `x(1, 2)` (no user functions), `xy` (multi-letter name, not product), `foo(3)` (`unknown function 'foo'`), `let x = 1\nlet x = 2\nx` (duplicate binding), `x = 3\nx = 4\nx` (duplicate binding), `x = 3\ny = x + 1` (trailing binding), `total = 3 + 4` (trailing binding), `(a, b) = (3, 4)` (trailing tuple binding), `PI = 3\nPI + 1` (reserved), `sum = 5\nsum + 1` (reserved), `factor = 3\nfactor + 1` (reserved), `let x = 1` (trailing `let`), `2 + 2\n3 + 3` (discarded statement)

### 4.5 `=` vs `==` and chained comparisons

- `=` is assignment in `let name = expr`, non-final `name = expr`, and tuple bindings (`let (a, b) = expr`, `(a, b) = expr`); chained assignment (`x = y = 3`) is refused. Elsewhere `=` is a relation (single-line `x = 5`, multiline `a = 3\nx^2 = a + 1`, multiline self-referential `a = 3\nx = 2x - a`, or inside `solve(...)`).
- `==` is Boolean equality.
- **In Boolean context** (`if` condition, comprehension `if`, operands of `&&`/`||`/`!`, `filter` predicate):
  - Bare `=` is refused (`Use '==' for Boolean equality in conditions, not '='.`).
  - A single comparison lowers to a Boolean `Expr::Binary`.
  - A chained comparison `e0 op1 e1 op2 e2` lowers to `(e0 op1 e1) && (e1 op2 e2)`.
- **In value / top-level context:**
  - Single `==` or `!=` lowers to Boolean `Expr::Binary`.
  - Single `=` with a symbolic side lowers to `solve(Equation(lhs, rhs))`; with numeric sides, Boolean equality.
  - Single `<`, `<=`, `>`, `>=` with a symbolic side lowers to `solve_ineq(lhs, rhs, op_str)`; with numeric sides, Boolean comparison.
  - Chained comparison with a symbolic side requires all ops in `{<, <=, >, >=}` and lowers to `solve_ineq(e0, e1, op1).and(solve_ineq(e1, e2, op2))...`. Chained equality (`1 = 2 = 3`) and mixed `=`/`!=` chains are refused.
  - Strict DSL keeps refusing chained comparisons.

- **Accepted:** `1 < 2 < 3` (`true`), `1 < x < 3` (`(1, 3)`), `-2 < x <= 5` (`(-2, 5]`), `[k for k in range(0, 10) if 2 <= k < 6]`, `solve(x^2 = 4)` (`-2, 2`), `solve(1 < x <= 4)` (`(1, 4]`)
- **Rejected:** `1 = 2 = 3`, `1 < x = 3`, `1 < x < y`, `if x = 2 { 1 } else { 0 }`, strict `eval_dsl("1 < 2 < 3")`

### 4.6 Aliases and deferred functions

- **`factor` (only new model-facing alias):**
  - Permitted only in model-facing validation/evaluation (`validate_static_model` + `Evaluator::with_model_aliases`). Strict DSL keeps refusing `factor`.
  - Statically integer literal `factor(n)` lowers to `primes(n)` (with multiplicity).
  - Statically symbolic `factor(poly)` lowers to `poly.factored()`.
  - Runtime-dispatched `factor(v)` (e.g. `let` binding) calls `primes` for integers and `.factored()` for `Poly`/`Multi`/`Algebraic`; refuses other types.
- **`log`:** strictly 2-ary `log(x, base)`. Unary `log(x)` is refused with hint to `ln(x)` or `log(x, 10)`. No guessed base.
- **`float`, `print`:** stay unknown functions with runnable hints.
- **`expand`, `simplify`, `nCr`, `comb`, `nPr`, `perm`, `prime_factors`:** deferred as model-layer aliases (existing unknown-function hints remain; A1's single-line `natural::evaluate` continues to accept `expand((x+8)(x-8))` as before).
- **`integrate` / `integral`:** model-facing lowering accepts `integrate(expr, var, a, b)`, `integral(expr, var, a, b)`, `integrate(expr, (var, a, b))`, `integrate(expr, a, b)`, `integrate(expr, var)`, and `integrate(expr)`. The integration variable must be a single letter (other than `e`, `i`, `E`, `I`, `PI`), and is lowered as a symbolic dummy inside `expr` while limits evaluate in the outer scope.
- **`.subs`:** model-facing method alias for substitution (`f.subs(x, val)`, `f.subs(x, v1, y, v2)`, `f.subs([(x, v1), (y, v2)])`, or `f.subs(record(...))`), lowering to `f.at(record(...))` with duplicate-variable checks.
- **`reduce`:** 1-arg `reduce(expr)` is an identity wrapper in the model-facing front end because fractions and rational expressions simplify automatically. Strict DSL keeps refusing `reduce` (with a runnable hint).
- **Top-level commas:** comma-separated value expressions (`e1, e2, ...`) lower to a tuple `(e1, e2, ...)`, and comma-separated bindings (`a = 1, b = 2, a + b`) lower to sequential `let` statements before the final expression. At depth 0, thousands-grouped numbers like `1,000` are refused rather than silently split into tuples. Right-arrow assignment (`expr -> name`) is refused with a `name = ...` / `let name = ...` hint.

- **Accepted:** `factor(12)` (`2, 2, 3`), `factor(x^2 - 9)` (`(x - 3)(x + 3)`), `let n = 2047\nfactor(n)` (`23, 89`), `let p = x^2 - 4\nfactor(p)` (`(x - 2)(x + 2)`), `ln(2)`, `log(8, 2)` (`3`)
- **Rejected:** `factor(1/2)`, `factor("abc")`, strict `eval_dsl("factor(12)")`, `log(8)` (hint: `ln(x)` or `log(x, 10)`), `float(1/3)` (hint: `round`), `print(2)` (hint: last line / `keep`)

### 4.7 Comprehensions and disallowed constructs

- Only **one** `for` clause with an optional `if` filter is accepted in `[body for k in iter (if pred)?]` and `agg(body for k in iter (if pred)?)`.
- Multi-`for` comprehensions, `for`/`while` statements, mutation (`+=`, etc.), recursion, user-defined `def`, `lambda`, `import`, `from`, `class` are all refused.
- All comprehensions share the 50,000-step evaluation cap; step-limit errors suggest reducing with `sigma(...)` or `solve(...)`.

- **Accepted:** `[k^2 for k in range(1, 5)]`, `[k for k in range(0, 10) if mod(k, 2) == 0]`, `sum(k^2 for k in range(1, 5))`, `prod(k for k in range(1, 6))`, `len(k for k in range(1, 10) if mod(k, 3) == 0)`
- **Rejected:** `[x + y for x in range(0, 3) for y in range(0, 3)]`, `for i in range(5): i`, `def f(x): x`, `import math`, `x += 1`, `sum(k for k in range(0, 60000))`

### 4.8 Double slash `//`

- **Model-facing `try`:** `//` outside string literals and `#` comments is refused with `floor(lhs/rhs)` (or `floor(a/b)`).
- **Authored strict DSL:** unchanged (`//` starts a line comment).

### 4.9 Angle convention

No silent unit switch:
- Plain numeric trig (`sin(30)`, `cos(60)`, `atan(4/13)`) uses **degrees**.
- Symbolic trig (`sin(P("x"))`, `sin(x)`) uses **radians**.
- Explicit conversion: `sin(degrees(30))`, `inDegrees(...)`.
- Responses include `angles` metadata in JSON (and `(angles: ...)` in `tried` text) whenever a trig function runs.

---

## 5. Lowering table

| Model-facing form | Lowered strict DSL AST | Accepted example | Rejected example |
| --- | --- | --- | --- |
| Unbound single letter `x` | `P("x")` | `2x + 1` → `2 * P("x") + 1` | `e + 1`, `i + 1` |
| Bound `let` / bare `name = expr` / comp var `k` | `let name = expr` / `Ident("k")` | `x = 3\nx + 1` → `let x = 3\nx + 1` (`4`) | `x = 3\nx = 4\nx`, `x = 3\ny = x + 1` |
| `x(expr)` (single letter) | `x * (expr)` | `x(x + 1)` → `P("x") * (P("x") + 1)` | `x()`, `x(1, 2)`, `1/x(x+1)` |
| `a ** b`, `x²` | `a ^ b` | `2**10` → `2 ^ 10` | `2^3x` |
| `a if c else b` | `if c { a } else { b }` (lazy) | `1 if true else 1/0` → `1` | `a if c` (missing `else`) |
| `if(c, a, b)` | `if c { a } else { b }` (lazy) | `if(n == 0, 1, 0)` | `if(c, a)` (missing `else`) |
| `[e for k in it]` | `map(it, "k", e)` | `[k^2 for k in range(1, 4)]` → `1, 4, 9` | `[a+b for a in r for b in r]` |
| `[e for k in it if p]` | `map(filter(it, "k", p), "k", e)` | `[k for k in range(5) if k >= 3]` → `3, 4` | `[k for k in r if k = 2]` |
| `agg(e for k in it (if p)?)` | `agg(lowered_comp)` | `sum(k^2 for k in range(1, 5))` → `30` | `foo(k for k in range(3))` |
| `a < x <= b` (symbolic) | `solve_ineq(a, x, "<").and(solve_ineq(x, b, "<="))` | `-2 < x <= 5` → `(-2, 5]` | `1 < x = 3`, `1 < x < y` |
| `a < b < c` (numeric/bound) | `(a < b) && (b < c)` | `1 < 2 < 3` → `true` | `1 = 2 = 3` |
| `lhs = rhs` (symbolic) | `solve(Equation(lhs, rhs))` | `x^2 = 4` → `-2, 2` | `x = 1; x = 2` (two bare eqs) |
| `solve(lhs op rhs)` | `solve(Equation(...))` / `solve_ineq(...)` | `solve(-6x - 8 >= 16)` → `(-∞, -4]` | `solve(2)` |
| `solve([e1, ..., en], [v1, ..., vn]?)` | `solve([Equation(...), ...], ["v1", ...]?)` | `solve([x+y+z=6, 2x-y+z=3, x+2y-z=2])` → `1, 2, 3`, `solve([x+y=2, 2x+2y=4])` → `(t, -t + 2)`, `solve([x+y=2, 2x+2y=5])` → `∅` | `solve([x*y=3, x+y=4])`, `solve([x+y=3, x-y=1, x=2])` |
| `solve([eq])` / `solve([eq], [x])` | `solve(Equation(...))` | `solve([x = gcd(12, 18)])` → `6`, `solve([2x + 1 = 7], [x])` → `3` | `solve([x + y = 3])` |
| `reduce(expr)` (1 arg) | `expr` | `reduce(-10/4 + 1/2)` → `-2` | strict `eval_dsl("reduce(6/8)")`, `reduce(1, 2)` |
| `e1, e2, ...` / `a = 1, b = 2, a + b` | `(e1, e2, ...)` / `let a = 1\nlet b = 2\na + b` | `factor(12), factor(18)` → `[[2, 2, 3], [2, 3, 3]]` | `1,000`, `1 + 2, x = 3`, `x = 1, y = 2` |
| `integrate(e, v, a, b)` / `integral(e, v, a, b)` | `e.integral(a, b, "v")` | `integrate(3x^2 + 1, x, 1/3, 5/2)` → `3835/216` | `integrate(x^2, 2, 0, 1)` |
| `integrate(e, (v, a, b))` / `integrate(e, a, b)` | `e.integral(a, b, "v")` / `integral(e, a, b)` | `integrate(3x^2 + 1, (x, 1/3, 5/2))` → `3835/216` | `integrate(x^2, (2, 0, 1))` |
| `integrate(e, v)` / `integral(e, v)` / `integrate(e)` | `e.antiderivative("v")` / `e.antiderivative()` | `integrate(3x^2 + 1, x)` → `x^3 + x` | `integrate(x^2, 2)` |
| `f.subs(x, v, ...)` / `f.subs([(x, v), ...])` | `f.at(record("x", v, ...))` | `(x^2 + y).subs(x, 3, y, 4)` → `13` | `f.subs(x, 1, x, 2)`, `f.subs(2, 3)` |
| `derivative(e)` / `derivative(e, v)` | `derivative(e)` / `e.derivative("v")` | `derivative(4x^4 - 6x^3)` | `derivative(x^2, y)` |
| `d/dx(e)` | `e.derivative("x")` | `d/dx(x^3 + 2x)` → `3x^2 + 2` | `d/dx(x) + 1` |
| `factor(n)` (int) | `primes(n)` | `factor(2047)` → `23, 89` | `factor(1/2)` |
| `factor(p)` (poly/multi/alg) | `p.factored()` | `factor(x^2 - 9)` → `(x - 3)(x + 3)` | strict `eval_dsl("factor(x^2 - 9)")` |
| `solve({e1, ..., en})` | `solve([e1, ..., en])` | `solve({2x-2y=12, 4x+5y=24})` → `(6, 0)` | `solve({x, x})` |

---

## 6. Caps and error precedence

### Caps

| Cap | Model-facing `try` | Single-line `math` |
| --- | ---: | ---: |
| Input bytes | 8,192 | 2,048 |
| Lexer tokens | 1,024 | 256 |
| Expression depth | 32 | 32 |
| Lowered AST nodes | 1,024 | — |
| Evaluation steps | 50,000 | 50,000 |
| Chained comparison ops | 8 | 1 |
| `choose(n, k)` bound | `n <= 500` | — |
| Value bit size (`MAX_BITS`) | 33,220 (10,000 digits) | 33,220 (10,000 digits) |
| `interpreted` echo length | 240 chars (truncated with `...`) | — |

### Error precedence

1. `//` refusal (outside strings and `#` comments) runs first.
2. If strict DSL succeeds, return its result directly with `interpreted: None`.
3. If strict DSL fails with a **runtime, domain, math, overflow, or step-limit** error, return it immediately — never retry as a different language.
4. If strict DSL fails with a JavaScript-only syntax diagnosis (`return`, `var`, `const`, `function`, `===`, `!==`, `++`, `=>`) and the input is not a Python construct (`for`, `while`, `if`, `def`, `import`), return the strict diagnosis unchanged.
5. Otherwise run the model-facing front end; if it fails and the input is eligible for single-line `natural::evaluate`, try that fallback (e.g. `expand((x+8)(x-8))`).
6. When both strict DSL and front end fail, **never mask a specific `DslError::Static(_)`** (such as `unknown function 'float'`) with a generic `DslError::Parse(_)` from a fallback.

---

## 7. Parity requirement

For every accepted natural / model-facing input paired with its strict DSL equivalent:

- Rust (`model::try_eval`) and WASM (`kit.tryMath`) return the **exact same typed `Value`** and domain conditions (`excluded`, `degenerate`, `positive` guards) as running the strict DSL directly.
- Every rewritten call includes `interpreted` showing the canonical strict DSL program (truncated at 240 chars). Strict DSL calls omit `interpreted`.
- Strict DSL tests (`eval_dsl`, `check_pack_json`, `run`) pass completely unchanged.
