# Two work streams for the LLM math tool — revised

Owner: orchestrator. Builder: Neon. Math reviewer: Astra (short turns only). Repository: `main`.
Astra's original draft is superseded by this revision.

## Contract (frozen before parallel work)

- **Strict DSL unchanged.** Authored checks, grading, proofs and `eval` keep their grammar and
  semantics. Natural and Python-like input run only through `try` / `eval_math` / the LLM tool.
- **Angles:** keep the current engine convention for now. Plain numeric `sin(30)` is degrees;
  symbolic `sin(P("x"))` is radians; `degrees(30)` converts explicitly. The tool description and
  output state the convention. No silent switch; revisit only with eval evidence.
- **Solutions:** `solve(Equation(...))` and `solve(Inequality(...))` return complete real sets.
  `solvedFor` stays principal by default but labels when other real branches exist; the `a = 0`
  case of `a*x = 0` is stated as a condition. Singular systems classify none vs infinitely many
  and return a free parameter.
- **`factor`:** the only new model-facing alias. `factor(n)` for an integer lowers to `primes(n)`
  (with multiplicity); `factor(P("..."))` lowers to `.factored()`. Runtime dispatch by value kind.
  `float` and `print` stay as hints; `expand`, `simplify`, `integrate`, `nCr` are deferred.
- **`log`:** strict DSL stays 2-ary `log(x, base)`. Unary `log(x)` is refused with a hint to
  `ln(x)` or `log(x, 10)`; no guessed base.
- **Comparisons:** `==` is Boolean equality; `=` is a relation inside expressions and assignment
  only in `let`. Chained comparisons lower to a conjunction of adjacent comparisons; strict DSL
  keeps refusing them.
- **Variables:** single-letter identifiers not bound by `let`, a comprehension, or a reserved name
  lower to `P("x")`. A single-letter variable followed by `(` is multiplication; multi-letter
  unknown functions stay unknown-function errors.
- **Comprehensions:** one `for` clause with optional `if`, lowered to `map`/`filter`, under the
  50,000-step cap and an AST expansion cap. Multi-`for`, loops, mutation, recursion and user
  functions are refused.
- **Exactness:** no binary floats; decimal literals are exact rationals; estimates require
  `round`/`rounded`. Domains/exclusions travel with values and appear in output. `0^0` and
  undefined roots keep their existing refusal.
- **Caps:** state input bytes, tokens, depth, 50k steps, `choose` bound and bit/power bounds.
  Remove the tool description's "numbers of any size" claim.

## Stream A — interface

1. **A1 (orchestrator, now):** merge `codex/deferred-items` into `main` on an integration branch.
   Resolve conflicts explicitly: natural `//` vs `try` `//`, `P("pi")` vs `p*i`, positivity guards,
   repair hints. Rebuild WASM, sync skills, run the full gate.
2. **A2 (Neon):** write EBNF, precedence/associativity table, ambiguity rules and lowering table in
   `docs/model-facing-math-grammar.md` before extending syntax. Pair every rule with accepted and
   rejected examples. Require identical Rust/WASM values and conditions for natural/strict pairs.
3. **A3 (Neon):** resolve bindings before bare variables; lower multiline programs to bindings plus
   final expression; lower both `if` forms to lazy branches; lower bounded comprehensions; add
   `factor`; keep `float`/`print` hints; add parsed/interpreted echo.
4. **A4 (orchestrator):** update `TOOL.description`/`EXAMPLES`, then compare a fresh baseline and
   candidate on identical hard, exact and AIME prompts with `qwen/qwen4-35b-a3b` pinned to
   `primeintellect/flex`, reasoning on, no fallback. Report refusals, blank finals and accuracy
   separately. Recorded reasoning-off runs stay historical.

## Stream B — math

1. **B1 (Neon, after A3):** complete solutions or explicit incompleteness: `x² = 4` both signs;
   `solvedFor` principal label; `a*x = 0` conditions; singular systems (`(t, 2−t)` or none);
   conditions/exclusions in text and JSON.
2. **B2 (Neon):** domain and angle checks: zero slopes at zero for `sqrt(x^4)`, `abs(x^3)`,
   `abs(a*x^2)` with real constant `a`; reject a slope for `abs(x)`; preserve log guards and
   cancelled holes; check direct evaluation against substitution; state angle convention.
3. **B3 (later batches):** exact roots (`x³−3x+1`); algebraic numbers for exponential inequalities
   and periodic trig families; limits, integrals, convergent series; exact geometry, units,
   radical matrices; bound `choose` by work/result size; modular exponentiation; step verification
   built on A's grammar and B's solution sets. Skip general CAS work and blanket cap increases.

## Verification and acceptance

- Every change: family tests with varied inputs, SymPy differential check where applicable,
  property tests, and mutation controls for proved paths. Keep fail-closed behavior.
- Full `KIT_PROFILE=/tmp/kit-empty-profile python3 tools/check.py` before each commit.
- Stream A replay: 39/39 hard first calls and 64/64 exact references must match values and
  conditions, not merely be accepted.
- Stream B: each fix passes direct evaluation vs substitution and a varied family; no regression
  in authored DSL or proof-linked tests.
- Baseline: fresh reasoning-on run of current `main` before A/B changes, or an explicit comparison
  against recorded reasoning-off runs with the confound stated.

## Milestones

- **M1:** A1 merge + A2 grammar/lowering table + B1/B2 correctness, full gate.
- **M2:** fresh baseline/candidate qwen4 eval and refusal/accuracy report.
- **M3:** B3 math batches, one capability family at a time.

Defer unfinished features before weakening a correctness check.
