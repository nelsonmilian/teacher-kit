# Math engine

[All capabilities](README.md) · [DSL reference](../../reference/math-engine.md) · [Proof map](../math-capabilities.md)

The author writes a check in Teacher Kit’s math DSL. Rust evaluates it using typed values. A pack can refer to its own givens and figure data, so changing the inputs can change the answer without rewriting the calculation.

## Available operations

| Area | What an author can check | Evidence |
| --- | --- | --- |
| Arithmetic and notation | Calculate exact rational values, preserve a written fraction, or round to a requested place. | [Exact calculations](../../rust/crates/math-engine-dsl/tests/exact.rs) and [answer forms](../../web/test/forms.test.mjs) |
| Algebra and functions | Work with expressions, equations, roots and function domains. Preserve excluded inputs when simplifying a rational expression. | [Domain cases](../../web/test/real_domain.test.mjs) and [functions](../../web/test/functions_dsl.test.mjs) |
| Data and probability | Read categories, select observations, summarize data and calculate probabilities. | [Garden graphs](../../samples/garden-graphs/pack.toml) and [data tests](../../web/test/data.test.mjs) |
| Geometry and linear algebra | Work with points, vectors, dot products, matrices and determinants. | [Rust examples](../../rust/crates/math-engine-dsl/tests/certified_paths.rs) |
| Calculus | Differentiate supported expressions and evaluate supported limits. | [Calculus helpers](../../rust/crates/math-engine-dsl/tests/helpers_calculus.rs) and [limits](../../rust/crates/math-engine-dsl/tests/limits.rs) |

## One example from a real pack

The [garden example](../../samples/garden-graphs/pack.toml) asks for corn and squash together. The bars contain 10 corn plants, 8 squash plants and 14 pea plants. Looking up categories by name keeps the answer at 18 if the bars change order.

```text
let plants = Relation(figure.bar_graph)
plants.outputs("corn")[0] + plants.outputs("squash")[0]
```

The [renderer](rendering.md) draws those same data. The [grader](verification.md) decides whether the response meets the requested form.

## Boundaries

- A rational number and the way a student writes it carry different information. The written fraction 3/6 preserves the denominator that the reduced value 1/2 loses.
- The DSL has bounded evaluation and a fixed set of operations. Authors can use helpers such as `map` and `sum`. See [language limits](../../reference/math-engine.md#what-the-language-lacks) for unsupported constructs.
- A successful calculation establishes a result for those inputs. The [proof map](../math-capabilities.md) describes which operations have additional proof evidence and under what assumptions.

The [Rust core](../../rust/crates/math-engine-core/src/) defines values and operations. The [DSL](../../rust/crates/math-engine-dsl/src/) evaluates expressions. The [pack checker](../../rust/crates/math-engine-schema/src/) connects those results to authored problems.
