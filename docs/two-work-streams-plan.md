# Two work streams for the LLM math tool

**Five-hour target.** Neon should merge the reader first, then implement A2–A3 against a fixed math contract. The orchestrator owns that contract, B1–B2, integration review and A4. Work in parallel after agreeing on angles, solution completeness and conditions. Reserve the last hour for integration and evaluation. Defer unfinished features before weakening a correctness check.

## A · Interface

1. Merge `codex/deferred-items` into an integration branch. Limit natural input to `try` and `eval_math`. Preserve main’s specific repair hints, domain checks and strict grading behavior.
2. Write EBNF and a lowering table before extending syntax. Specify right-associative powers, `-x^2 = -(x^2)`, radical scope, implicit products, equation versus Boolean equality and chained intersections. Refuse `1/2x` with a grouped repair. Pair each rule with accepted and rejected examples. Require identical Rust/WASM values and conditions for every natural/strict pair.
3. Resolve bindings before bare single-letter symbols. Lower multiline programs to bindings plus a final expression, both `if(c,a,b)` and Python ternaries to lazy branches, and bounded comprehensions to filter/map under 50,000 steps. Add only `factor` (15 attempts), using prime powers or polynomial factoring. Keep `float` and `print` as hints. Defer new `expand`, `simplify`, `integrate` and `nCr` aliases pending pinned-run demand.
4. After B1–B2, publish runnable examples, caps, exactness, angles and interpreted input. Require 39/39 hard first calls accepted and 64/64 exact references correct. Compare baseline and candidate on identical hard, exact and AIME prompts using `qwen/qwen4-35b-a3b`, `primeintellect/flex`, reasoning on, no fallback. Report refusals, blank finals and accuracy separately by set.

## B · Math

1. Require complete real solutions or explicit incompleteness. Check `x²=4` gives both signs and label any principal-only `solvedFor` result. For `ax=0`, return all reals at `a=0`, otherwise zero. For `x+y=2`, adding `2x+2y=4` gives `(t,2−t)` for real t, changing 4 to 5 gives no solution.
2. Require zero slopes at zero for `sqrt(x^4)`, `abs(x^3)` and `abs(a*x^2)` with real constant a. Reject a slope for `abs(x)`. Preserve log guards and cancelled holes in computation, text and JSON. Recommend radians throughout the model surface, explicit degrees and unchanged authored DSL. Check direct evaluation against substitution.
3. **Later, in order.** Isolate all three real roots of `x³−3x+1` exactly. Reuse algebraic numbers for exponential inequalities and periodic trig families, then tackle limits, integrals and convergent series, exact geometry, units and radical matrices. Bound `choose` by work and result size, use modular exponentiation, then build step verification on A’s grammar and B’s solution sets. Reject lost branches and distinguish equivalent from finished. Skip general CAS work and blanket cap increases.
