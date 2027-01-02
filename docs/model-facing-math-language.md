# Model-facing math language — draft for review

Status: draft, 2027-01-02. The strict DSL in `reference/math-engine.md` remains the trusted
backend. This draft defines the surface a model writes and how it lowers to that backend.
Nothing here changes authored checks, grading, proofs or `eval`.

## 1. Goals and non-goals

Goals:
- A model can write school and contest math in forms it already writes: textbook notation,
  function calls, `if`/`else`, and simple comprehensions.
- Every accepted input lowers to existing AST nodes with existing exact semantics.
- Ambiguous or unsupported input fails closed with one runnable repair.
- The model sees what the engine understood, not only a final string.

Non-goals: full Python, floats, mutation, user-defined functions, imports, unbounded loops,
symbolic search, and a Lean/Mathlib kernel.

## 2. Layers

1. **Strict DSL (trusted).** `let` lines, `keep`, `extra`, one value on the last line, `#`
   comments, explicit `*`, `P("x")`, `if cond { a } else { b }`, exact numbers and units.
   Authored checks, grading and proofs use only this layer.
2. **Model-facing front end (untrusted, fail-closed).** Parses natural math notation and a
   restricted Python-like program layer, then lowers to the same AST. It runs only for
   `try` / `eval_math` / the LLM tool, never for authored checks.

## 3. Surface

### 3.1 Expressions
- Exact numbers: integers, `3/4`, decimals, mixed numbers (`2 1/3`), scientific notation,
  and exact rationals of any size within the existing caps.
- Unicode math: `−`, `×`, `·`, `÷`, `√`, `π`, `≤`, `≥`, `½` and other vulgar fractions,
  superscript powers.
- Implicit multiplication: `2(x + 1)`, `(x + 1)(x - 1)`, `2x`, `πr²`.
  Ambiguous forms (`1/2x`, `6÷2(1+2)`, `2 1/2 x`) are refused, not guessed.
- Variables: a single letter is a symbolic variable in interactive expressions; `P("x")`
  remains the strict polynomial constructor. Multi-letter identifiers are names or
  function names, not products.
- Functions: `sqrt`, `sin`, `cos`, `tan`, `log`, `abs`, `round`, `choose`, `gcd`, `lcm`,
  `mod`, `factorial`, `primes`, `primePowers`, `sum`, `map`, `filter`, `range`, `len`.
- Comparisons and equations: `=`, `==`, `<`, `<=`, `>`, `>=`; a single relation or
  inequality; chained comparisons (`1 < x < 3`) are lowered to an intersection of regions.
- Lists: `[1, 2, 3]`, `[[1, 2], [3, 4]]`; nesting is preserved in output.

### 3.2 Statements and programs
- `let name = expr` binds once; reserved names and duplicate names are refused.
- The last expression is the answer. A trailing `let` with no value expression is refused
  with a repair.
- `keep("name", value)` records an intermediate value; `print(...)` is not a value and
  suggests the last line or `keep`.
- Comments: `#` to the end of the line. `//` is refused with `floor(a / b)` for integer
  division (authored checks keep their existing comment rules).

### 3.3 Control and comprehensions
- Strict form: `if cond { then_value } else { else_value }` (the `else` is required).
- Accepted model forms lowered to the same `Expr::If`: `then_value if cond else else_value`
  and `if(cond, then_value, else_value)`.
- Comprehensions lowered to existing `map`/`filter`:
  `[expr for k in range(a, b) if pred]` and `sum(expr for k in range(a, b))`.
- Bounded only: the existing step cap applies. No `for` statement, `while`, mutation,
  recursion, user-defined functions or imports. Step-limit errors suggest `sigma` or `solve`.

### 3.4 Aliases and repairs
Aliases lower to existing operations, never new runtime semantics:

| Model writes | Lowers to |
| --- | --- |
| `factor(n)` (integer) | `primes(n)` / `primePowers(n)` |
| `factor(poly)` | `poly.factored()` |
| `expand(P("..."))` | the polynomial expanded by `P` |
| `simplify(expr)` | existing automatic simplification |
| `integrate(f, a, b)` | `integral(f, a, b)` |
| `nCr(n, k)`, `comb` | `choose(n, k)` |
| `nPr(n, k)`, `perm` | `arrange(n, k)` |
| `float(x)` | refused; suggest `round(x, digits)` or `keep("v", round(...), "decimal")` |
| `x ** n` | `x ^ n` (power) |
| `a // b` | refused; suggest `floor(a / b)` |

## 4. Semantics

- Exact arithmetic by default. Decimal literals are exact rationals; no binary float.
  Approximate values require `round`/`rounded`; the output states the rounding.
- Domain conditions travel with values (for example `x ≠ 1` on a cancelled rational
  expression, `x > 0` on a differentiated logarithm) and are shown in the output.
- Angles: state the convention in the tool description. Plain numeric `sin(30)` is degrees
  as today; symbolic `sin(P("x"))` is radians as today; `sin(degrees(30))` is explicit.
- Units travel with numbers; incompatible units are refused.
- Equality and solution sets are exact. A principal branch is labeled; complete solution
  sets are preferred where the operation is defined for all roots.
- Existing caps apply and are stated: input length, token count, expression depth,
  evaluation steps (50,000), `choose` bound, power/bit bounds.

## 5. Tool contract

Request: `{"expr": "<program>"}`. Response on success:

```json
{
  "ok": true,
  "kind": "set",
  "formatted": "-2, 2",
  "latex": "-2, 2",
  "interpreted": "solve(Equation(P(\"x^2\"), 4))",
  "conditions": [],
  "kept": {}
}
```

On failure: `{"ok": false, "error": "...", "repair": "..."}`. The error names the failing
construct; the repair is one runnable alternative. A fallback never masks a specific error
(for example `unknown function 'factor'`) with a vague parse error.

The tool description leads with 6–8 runnable one-liners covering solve, system, derivative,
primes/choose, conditional and comprehension; states exact rationals and `round`; states the
angle convention and caps; removes the current “numbers of any size” claim.

## 6. Open questions for review

1. Is `P("x")` still required in model-facing expressions, or should bare single-letter
   variables always lower to `P(...)`?
2. Which `solve` signatures should the front end accept (`solve(Equation(...))`,
   `solve(x^2 = 4)`, `solve([e1, e2])`), and should a bare relation be solved or evaluated?
3. Should chained comparisons lower to intersections, or stay refused as ambiguous?
4. Is the alias table complete enough for contest calls, and does any alias hide a
   different operation?
5. What should the response show for `interpreted` and `conditions` without bloating the
   tool output?
6. Should step verification be a second tool call (`verify_chain`) or an optional field on
   the same request?

## 7. Acceptance

- Every strict-DSL test still passes unchanged.
- Natural and lowered inputs are tested against equivalent strict-DSL programs on the
  existing Rust and WASM surfaces.
- The pinned qwen4 eval reports refusal rate and accuracy before and after the front end,
  and the gap report classifies remaining refusals by category.
