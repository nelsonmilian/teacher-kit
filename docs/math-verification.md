# Verifying math in Teacher Kit

See the [pack guide](../reference/pack-format.md#keep-what-the-original-denominator-excludes) for authoring examples. The [domain fixture](../tests/fixtures/domain_pack.toml) uses the same two factors in two questions. A denominator excludes one of the roots in the first question, which the check works out with `solve("ratio", top, bottom, 0)` and a second way, the roots of the top less the zeros of the bottom. Both roots are valid in the second.

## What each check establishes

- `check` and `cross_check` work the answer out two ways. For an equation with the unknown in a denominator, `solve("ratio", top, bottom, value)`, `P(top).div(P(bottom))` (including nested reciprocals), and `holes(top, bottom)` keep the original divisors as written, certify excluded rational roots with `check_domain_excluded`, and refuse identities with infinitely many solutions. **Limit:** because the legacy `math.operation = "solve" | "evaluate"` statement AST was retired, the engine does not infer a denominator written only in prose; if an author cancels a factor before writing both `check` and `cross_check` (or omits `cross_check`), a teacher review or a future declarative domain constraint is needed to catch that omission. `math` is a generated lesson's statement alone (`isolate`, `power_roots`).
- `response` specifies what writing demonstrates the skill. `show_as` controls printing. The checker's exact numeric result supplies the value, and the original writing supplies the form.
- Review `doubts` before sharing a page. For example, a sum of two squares equal to a third square has the Pythagorean form. The teacher must still verify the right triangle in the diagram.

The [OpenAI comparator example](https://github.com/openai/math/blob/0a7d702ba75db81ba09de7600adeefcd637588c1/lean/ComparatorChallenges/AlgebraicIndependenceEPi.json) separates a challenge from its proposed solution. Teacher Kit uses that design idea with a small expression tree and classroom-specific response rules. The checker runs locally without Lean or a network service.

## Exact numbers in the DSL

The [exact numbers pack](../tests/fixtures/exact_numbers_pack.toml) checks a square with side π, a change of logarithm base, a real cube root and both imaginary roots of a quadratic. A matching decimal approximation cannot replace an exact answer.

Rust combines rational coefficients, prime powers, π, e and logarithms before rounding. It checks the sign of a radicand and proves a divisor is nonzero before cancellation. Rounding and comparisons use rational bounds with increasing precision. An undecided result produces an error. For instance, `solve_complex(P(1,0,0,0,0,0,0,-2))` refuses a set it cannot complete.


For an equation like (x² + 2)(x² − x − 3) = 0, the real answer has two roots and the complex answer has four. The DSL can recover small factors from expanded coefficients. It verifies each split by polynomial division. When a remaining factor has no real roots, a Sturm count can establish that fact. The answer key prints ∅ for an empty set. Leaving the key blank fails the check.

The extra search covers polynomials through degree 16 with small coefficients. It tries factors through degree six within a fixed work limit. Complex rotations require angles on the ¾° grid. An unsuccessful search never establishes that there are no solutions.

## Grading in an integration

Follow `answerTyped` in `web/onscreen.js`, which only a page built to answer on screen carries ([the tiers](architecture-tiers.md)). Once a worksheet has passed its checks, use the result for the same problem or part, version and language. The typed grader is `web/grader.js` (`KitGrader.gradeTyped`), backed by the Rust/WASM binary `web/wasm/math_grader.wasm`; `reportToKitResults` in `src/math_engine.mjs` adapts the Rust checker’s report for it. The browser runtime carries no JavaScript grading fallback: when the grader WASM is missing or corrupt, a grade returns `null` and the page says it cannot check the answer.

```js
// Grader is web/grader.js; item is localized for the language (as inLanguage in web/onscreen.js does).
function grade(pack, item, result, language, typed) {
  if (!result?.ok || result.id !== item.id || !Grader.ready) return null;
  return Grader.gradeTyped(item, typed, {
    language, sourceLanguage: pack.langs?.[0] || "en",
    numbers: pack.numbers, result
  });
}
```

A bare `"12.500"` does not say whether the dot groups thousands. A bare `"0, 3"` does not say whether order matters. Pass the context above to `gradeTyped` or its boolean wrapper `typedFits`. Only `"right"` earns credit. Form prompts preserve hints, `"notYet"` asks for another try, and `null` means the item cannot be auto-graded.

## Reproduce the checks

Run from the repository root. After Rust changes, first rebuild with `python3 tools/build_wasm.py` and sync with `python3 tools/sync_skills.py`.

```sh
node src/check_answers.mjs tests/fixtures/domain_pack.toml
node src/check_answers.mjs tests/fixtures/exact_numbers_pack.toml
node --test web/test/exact_answers.test.mjs
uv run python -m pytest -q tests/test_math_contract.py tests/test_rust_oracle.py
uv run python tools/oracle_sympy.py --seed 20261213 --rounds 120
python3 tools/check.py --browser
```

The domain test uses SymPy to solve the numerator and exclusions separately, testing `solve("ratio", ...)`, nested reciprocals via `P(...).div(...)`, identities, `holes(...)`, and catching a cancelled-denominator `check` via an independent `cross_check`. The display oracle also checks batch completeness, units, printed results, LaTeX and ascending real roots. Student answers can give a solution set in either order.

The exact-answers test holds each key the Rust engine prints, in either writing and in the writings the JavaScript checker printed before the cutover, as the answer to its own check, and refuses it changed by one: special angles included. The Rust tests and SymPy oracle check exact identities separately.
