# What the Rust proof covers

For Florida MA.7.AR.2, the production solver calls [`Sign::eliminate`](../../../rust/crates/kit-math/src/linear/order.rs) to decide the answer to `ax+b ⋈ cx+d`. It handles equal slopes separately. For different slopes it divides the difference in intercepts by the difference in slopes and reverses the comparison exactly when the slope difference is negative.

[The runner](verify.py) translates the bytes of that Rust module with Charon and [Aeneas](https://github.com/AeneasVerif/aeneas) on every run. Lean checks the generated functions in a temporary directory. The check uses the same mathematical definitions as the [certificate checker](../Linear.lean) and [ten typed forms](../coverage/Families.lean). It copies the mathematical namespace through `end Linear` verbatim, excluding the Lean 4.26 string decoder and command line driver.

| Proof | Quantified result |
|---|---|
| [Elimination.lean](Elimination.lean) | `TeacherKit.Elimination.exact_real` covers six one-step inequality forms with four signs and four two-step equation forms, both placements, all valid rational parameters and every real value of the unknown. Lean normalizes each typed input. The translated Rust computation on that row succeeds. The isolated comparison and its point or ray describe exactly the original solutions. Equal slopes yield all or none. Division by zero is outside the valid family. |
| [Guard.lean](Guard.lean) | `bounded` additionally proves the returned rational endpoint has numerator magnitude and denominator below 2^384 and 10^115 when each reduced input component is at most 2^127−1. `too_large_128` exhibits an exact output requiring at least 385 bits in the next larger box. See [the independent formula bounds](../coverage/Bounds.lean) and [Wasm regression](../../../web/test/linear_limits.test.mjs). |
| [Reflected.lean](Reflected.lean) | For `p−x ⋈ r` or `r ⋈ p−x`, including equality, the composition of the translated orientation, sign reversal, subtraction and ray functions gives a checked route of at most two moves and the exact bound `p−r`. Lean supplies the typed steps and their ordering. |

These results use **exact rational operations** for the Rust type parameters. Lean supplies subtraction, comparison with zero and division that explicitly errors on zero. It proves success without assuming the solver or checker succeeds. The [production wrapper](../../../rust/crates/kit-math/src/linear.rs) supplies those operations using [Rational](../../../rust/crates/kit-math/src/rational.rs). Correctness of that implementation, the source translation, compiler and runtime are trusted. The proof excludes the Rust text parser, construction of the affine row, assembly and serialization of teaching steps, resource exhaustion, the Wasm wrapper, graph display and interpretation of prose. A raw student question still needs a faithful, independently checked assignment.

## Reproduce the translation

From the repository root on Apple silicon macOS, use Python 3.11+, Git, curl, tar, zstd and rustup. The command explicitly downloads tools and dependencies into temporary storage. Allow several gigabytes of temporary space, roughly 8 GiB in the pilot. It leaves the project's Rust toolchain and ordinary Lean checks in place.

```sh
python3 tools/standard_audit/rust_proof/reproduce_macos.py --fetch
```

The [setup script](reproduce_macos.py) checks SHA-256 digests for [Aeneas nightly b89ab1e](https://github.com/AeneasVerif/aeneas/releases/tag/nightly-2026.12.15-b89ab1e) and [Lean 4.36.0](https://github.com/leanprover/lean4/releases/tag/v4.36.0). It uses Rust nightly 2026-11-25 with rustc-dev and rust-src. The Aeneas release manifest pins the Mathlib and supporting package revisions. To reuse the two release archives by their original filenames, add `--archives /path/to/cache`. The Rust toolchain, Git revisions and Mathlib cache still need network access.

With the matching Aeneas release and Lean backend already prepared, put Lean 4.36.0 and Lake on PATH, select the Rust nightly above for the process and make the release libraries available to Charon. Then use the shorter check.

```sh
python3 tools/standard_audit/rust_proof/verify.py --aeneas /path/to/expanded-release --control
```

A successful run prints SHA-256 hashes of the Rust source and generated Lean module and the axiom reports for twelve implementation results. It also audits the imported certificate, family and size results. Only `propext`, `Classical.choice` and `Quot.sound` are allowed. The three controls each retranslate a single changed Rust line. Lean must reject a missing inclusive endpoint, reversed subtraction of the intercepts and an incorrect equality case for equal slopes. The runner checks the expected proof cases. A broken build is a failed check.

The ordinary `python3 tools/check.py --proof` uses Lean 4.26.0 without Mathlib. It runs the [separate reference and replay checks](../coverage/README.md). Repeat the Rust translation check whenever this module, its specification or the translation toolchain changes.
