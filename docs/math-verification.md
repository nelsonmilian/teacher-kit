# Verifying math in Teacher Kit

See the [pack guide](../reference/pack-format.md#check-the-original-expression) for authoring examples. The [domain fixture](../tests/fixtures/domain_pack.toml) uses the same two factors in two questions. A denominator excludes one of the roots in the first question. Both roots are valid in the second.

## What each check establishes

- `math` records an optional exact statement. `src/pack_file.py` validates its shape and renders `{math}` from the original tree. A teacher still checks that the model fits the words and diagram.
- `web/core.js` and `rust/crates/kit-schema/src/statement.rs` check the key against that tree separately from the author's `check`. Both readers retain each divisor's zeros, including inside reciprocals. They remove every occurrence of forbidden factors before solving. A reduced polynomial alone cannot recover a cancelled restriction.
- `response` specifies what writing demonstrates the skill. `show_as` controls printing. The checker's exact numeric result supplies the value, and the original writing supplies the form.
- Review `doubts` before sharing a page. For example, a sum of two squares equal to a third square has the Pythagorean form. The teacher must still verify the right triangle in the diagram.

The [OpenAI comparator example](https://github.com/openai/math/blob/0a7d702ba75db81ba09de7600adeefcd637588c1/lean/ComparatorChallenges/AlgebraicIndependenceEPi.json) separates a challenge from its proposed solution. Teacher Kit uses that design idea with a small expression tree and classroom-specific response rules. The checker runs locally without Lean or a network service.

## Grading in an integration

Follow `answerTyped` in `web/app.js`. Once a worksheet has passed its checks, use the result for the same problem or part, version and language. For the Rust checker, `reportToKitResults` in `src/kit_check.mjs` adapts its report.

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
uv run python -m pytest -q tests/test_math_contract.py tests/test_rust_oracle.py
uv run python tools/oracle_sympy.py --seed 20261213 --rounds 120
node tools/random_battery.mjs letters 2021 164
python3 tools/check.py --browser
```

The domain test uses SymPy to solve the numerator and exclusions separately. It supplies matching but incorrect keys and calculations to test whether the statement catches them. The display oracle also checks batch completeness, units, printed results, LaTeX and ascending real roots. Student answers can give a solution set in either order.
