# Verifying math in Teacher Kit

See the [pack guide](../reference/pack-format.md#check-the-original-expression) for authoring examples. The [domain fixture](../tests/fixtures/domain_pack.toml) uses the same two factors in two questions. A denominator excludes one of the roots in the first question. Both roots are valid in the second.

## What each check establishes

- `math` records an optional exact statement. `src/pack_file.py` validates its shape and renders `{math}` from the original tree. A teacher still checks that the model fits the words and diagram.
- `web/core.js` and `rust/crates/math-engine-schema/src/statement.rs` check the key against that tree separately from the author's `check`. Both readers retain each divisor's zeros, including inside reciprocals. They remove every occurrence of forbidden factors before solving. A reduced polynomial alone cannot recover a cancelled restriction.
- `response` specifies what writing demonstrates the skill. `show_as` controls printing. The checker's exact numeric result supplies the value, and the original writing supplies the form.
- Review `doubts` before sharing a page. For example, a sum of two squares equal to a third square has the Pythagorean form. The teacher must still verify the right triangle in the diagram.

The [OpenAI comparator example](https://github.com/openai/math/blob/0a7d702ba75db81ba09de7600adeefcd637588c1/lean/ComparatorChallenges/AlgebraicIndependenceEPi.json) separates a challenge from its proposed solution. Teacher Kit uses that design idea with a small expression tree and classroom-specific response rules. The checker runs locally without Lean or a network service.

## Exact numbers in the DSL

The [exact numbers pack](../tests/fixtures/exact_numbers_pack.toml) checks a square with side π, a change of logarithm base, a real cube root and both imaginary roots of a quadratic. A matching decimal approximation cannot replace an exact answer.

Rust combines rational coefficients, prime powers, π, e and logarithms before rounding. It checks the sign of a radicand and proves a divisor is nonzero before cancellation. Rounding and comparisons use rational bounds with increasing precision. An undecided result produces an error. For instance, `solve_complex(P(1,0,0,0,0,0,0,-2))` refuses a set it cannot complete.

The optional `math` verifier has a separate scope. Its real equations must reduce to degree at most two after excluded factors are removed. Use `check` and `cross_check` for higher powers or complex solutions.

For an equation like (x² + 2)(x² − x − 3) = 0, the real answer has two roots and the complex answer has four. The DSL can recover small factors from expanded coefficients. It verifies each split by polynomial division. When a remaining factor has no real roots, a Sturm count can establish that fact. The answer key prints ∅ for an empty set. Leaving the key blank fails the check.

The extra search covers polynomials through degree 16 with small coefficients. It tries factors through degree six within a fixed work limit. Complex rotations require angles on the ¾° grid. An unsuccessful search never establishes that there are no solutions.

## Grading in an integration

Follow `answerTyped` in `web/onscreen.js`, which only a page built to answer on screen carries ([the tiers](architecture-tiers.md)). Once a worksheet has passed its checks, use the result for the same problem or part, version and language. For the Rust checker, `reportToKitResults` in `src/math_engine.mjs` adapts its report.

```js
function grade(pack, item, result, language, typed) {
  if (!result?.ok || result.id !== item.id) return null;
  return Core.gradeTyped(Core.inLanguage(item, language), typed, {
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
node --test web/test/exact_parity.test.mjs
node tools/check_trig_parity.mjs --keys
uv run python -m pytest -q tests/test_math_contract.py tests/test_rust_oracle.py
uv run python tools/oracle_sympy.py --seed 20261213 --rounds 120
node tools/random_battery.mjs letters 2021 164
python3 tools/check.py --browser
```

The domain test uses SymPy to solve the numerator and exclusions separately. It supplies matching but incorrect keys and calculations to test whether the statement catches them. The display oracle also checks batch completeness, units, printed results, LaTeX and ascending real roots. Student answers can give a solution set in either order.

The parity test reads each engine's printed answers in the other engine and tries incorrect keys. The slower trig sweep compares both engines at eight decimal places with an independent numerical calculation across one turn, including the undefined angles. It checks the principal inverse angles exactly in Rust. With `--keys` it also compares the exact printed answers for every defined value. The Rust tests and SymPy oracle check exact identities separately.
