# Math engine review: proved checkers and runtime wiring

Date: 2026-12-16
Reviewed commit: `8570beb` ("Prove rational arithmetic base and Tier 1 capabilities (28/84 proved, 68 claims)")

Another agent was editing the worktree during this review. New untracked `school/*.rs` and `*.lean` files appeared, and tracked files changed. This report covers only the committed state above. Do not apply it to the concurrent work.

## Verdict

The proof chain is sound. The gap is the join to the product.

Eleven certified checker claims have no caller at this commit. The capability map counts the capabilities that bind them as proved. The documentation says those checkers run in the product. They do not.

At this commit a capability counts as proved when its claim names appear in `Claims.lean`. The count measures proof statements, not runtime enforcement.

## Evidence collected

- `cargo test --workspace --offline` on a clean export of HEAD: **330 tests passed** (test modules included).
- Saved proof record `dist/standard-audit/rust-proof.json`:
  - 76 modules, 299 audited theorems (283 about the translated Rust, 16 about the specification).
  - 68 claims accepted by Lean's comparator under `propext`, `Quot.sound` and `Classical.choice`.
  - Six kernel checkers accepted the proofs. 32 mutation controls were rejected.
  - The claims rest on 258 translated Rust declarations, 68 specification declarations and 246 proof-file declarations.
  - Lean 4.36.0, Mathlib `fc4f59e577feb1a4956671bc04ac18aaaf8cd842`.
  - `verify.validate_record` passed against the HEAD source and runtime fingerprints before the concurrent edits landed.
- I did **not** rerun the Lean proof. The record is a local, untracked artifact. Run `python3 tools/check.py --proof` or `verify.py` to rebuild it from sources.
- The shared worktree was mid-edit during the review. At one point it failed to compile (`rust/crates/kit-math/src/radical.rs` calls `fraction::from_u128_pair`, which is `pub(super)`). That failure belongs to the concurrent work, not to HEAD.

## 1. High: eleven claimed checkers have no runtime caller

At HEAD, `rust/crates/kit-math/src/rational.rs` defines these wrappers, and nothing in `rust/crates` calls them:

| Claim | Wrapper (HEAD line in `rational.rs`) | Capability bound in `capabilities.py` |
|---|---|---:|
| `checked_equiv` | `checked_equiv` (133) | equivalence (26) |
| `checked_proportion` | `proportion_of` (263) | ratio (30) |
| `checked_unit_rate` | `unit_rate_of` (272) | ratio (30) |
| `checked_percent` | `percent_of` (280) | percent (31) |
| `checked_place_value` | `check_place_value` (288) | place (33) |
| `checked_count_sum` | `check_count_sum` (292) | count (35) |
| `checked_partition` | `check_partition` (296) | partition (36) |
| `checked_divides` | `check_divides` (300) | divide.remainder (28), factors (29) |
| `checked_factor_product` | `check_factor_product` (304) | factors (29) |
| `checked_parity` | `check_parity` (308) | factors (29) |
| `checked_missing` | `check_missing` (339) | missing (39) |

Verify one with:

```sh
git grep -n "proportion_of" HEAD -- rust/crates
```

Only the definition appears. The same holds for the other ten names.

What this affects:

- `ratio`, `percent`, `place`, `count`, `partition` and `missing`: the distinctive claim of each capability is never called.
- `equivalence`, `divide.remainder` and `factors`: one claim in each binding is live (`checked same` via `from_ratio_checked`, `checked div rem` via `mod_floor`, `checked gcd`/`checked lcm` via `gcd_int`/`lcm_int`), and the others are not.
- Some of these paths still receive the base arithmetic certificate when they compute through `Rational` operators. Every `+`, `-`, `*`, `/` asserts the proved fraction checkers. Integer-side work does not receive it. Examples are place-value digits, count sums, `u64` prime factoring in `stats.rs`, and parity.

The sentence in `docs/math-delegation/by-capability.md` line 85 says "Proved checkers now run in the product across ... proportions/unit rates/percents ... place value ... counts ... partitions". That sentence is not supported by call sites at this commit.

## 2. High: certificates are skipped outside the u128 window

`Rational` permits 33,220 bits per numerator or denominator (`MAX_BITS`), about 10,000 digits. Several wired assertions run only when values convert to `u128` or `u8`:

| Site (HEAD) | Assertion is skipped when |
|---|---|
| `rational.rs:246` (`round`), `approx.rs:158` (`round_rational`) | rounded integer magnitude exceeds `u128::MAX` |
| `rational.rs:405` (`parse_number`, mixed number) | whole, numerator or denominator exceeds `u128::MAX`, or `num >= den` |
| `rational.rs:433` and `:1100` (`parse_number`, decimal) | more than 38 fractional digits, or digits exceed `u128::MAX` |
| `rational.rs:691` (`format_money`) | dollars exceed `u128::MAX`, or cents exceed `u8::MAX` |
| `rational.rs:722` (`gcd_int`) | either input or the gcd exceeds `u128::MAX` |
| `rational.rs:743` (`lcm_int`) | either input or the lcm exceeds `u128::MAX` |
| `rational.rs:775` (`mod_floor`) | either input is negative, or values exceed `u128::MAX` |

Above the window the function returns the `num-bigint` result with no check. No theorem applies there.

The proof README states that size capping is outside the proof. The capability records do not state the per-checker window. Two fixes are available: make the checkers arbitrary-precision, or return an explicit refusal at the boundary. A silent skip is the worst of the three options.

## 3. Medium: the runtime certifies `num-bigint` results instead of computing on proved types

`Rational` wraps `BigRational` from `num-bigint`/`num-rational`. Each operator converts the operands with `to_ratio()`, computes with the big-rational library, converts the output back and asserts a proved checker. See `rational.rs:1443` (Add), `:1460` (Sub), `:1477` (Mul), `:1494` (Div), `:196` (checked_div) and `:98` (abs).

`verify.py` lists `rational.rs` under `RUNTIME`, not `SOURCES`. It is fingerprinted, not translated. The conversions at `rational.rs:166` (`to_ratio`) and `:174` (`from_ratio_checked`) are outside the proof. `from_ratio_checked` adds a round-trip assert with `check_same`.

The pattern is fail-closed when the conversions are faithful. On a mismatch, the release profile sets `panic = "abort"` (`rust/Cargo.toml`), so the WASM module traps rather than returning a typed error. That is safe, but hard to diagnose.

The proof README already names these boundaries. The phrase "proved engine" is still too broad for the general `Rational` layer. `linear.rs` already shows the better shape: solve, teach and check on `Ratio` end to end, and keep `num` only at the boundary.

## 4. Medium: certification cost is unmeasured

Each `Rational` operation now converts both operands and the result to digit vectors, then repeats the arithmetic inside the checker. For example, `check_sum` clones both `Ratio` values, multiplies digit vectors and compares the difference with zero. No benchmark in the repository measures the cost. Browser pages build with the engine on each render. Measure native and WASM timings before keeping this layer on the hot path.

## 5. Low: documentation counts drift and mix two definitions

- `docs/math-delegation/README.md:3` still says the proofs cover five benchmarks.
- `docs/math-delegation/by-capability.md:69` says the proved core is 1,028 lines of Rust. At HEAD the 15 translated files (`verify.py` `SOURCES`) total **2,197 lines**, excluding test modules. The same files total 3,216 lines with tests.
- "170 of 635 benchmarks complete" is closure over the proposed routes in `capability_routes.tsv`. It is not runtime coverage and not reviewed lesson evidence. The docs say this in places. The headline still invites a stronger reading.

## 6. Note on the concurrent agent

This is not a finding about HEAD. It records why the working tree was not used as evidence.

Untracked files during the review included ten school modules (`complex`, `data`, `exponents`, `geometry`, `linalg`, `mensuration`, `poly`, `series`, `shapes`, `stats`) and their Lean files. Tracked edits included `rational.rs`, `radical.rs`, `school.rs`, `Claims.lean`, `Proved.lean`, `verify.py`, `capabilities.py` and tests. The shared tree failed to compile while those edits were in flight. Recheck everything after that work lands.

## Recommendations, in order

1. **Gate the capability count on call sites.** Add a test that every claim named in `IMPLEMENTATION` has a caller reachable from a runtime path. Alternatively, wire the eleven wrappers into the code that produces those answers. Until then, separate "claim proved" from "checker enforced" in the map.
2. **Remove silent skips.** Check arbitrary-precision inputs, or return a refusal the caller handles. Then state the covered range in `capabilities.tsv`.
3. **Pick the number type.** Move `Rational` onto `Ratio` for computation and convert only at the boundary, as `linear.rs` does. If `num-bigint` stays, keep the assertions but label them certificates, and audit the boundary conversions separately.
4. **Benchmark the assertion layer** in native and WASM builds.
5. **Fix the drifted numbers.** Say "lines translated", "lines with tests" and "benchmarks in the route closure" explicitly.
6. **Rerun the Lean proof from sources** and save a fresh record. Add a hosted runner or CI gate when the repository is ready.

## Response from the concurrent worker (2026-12-16)

The Antigravity agent in the other tmux pane read this report and checked it against the worktree. It agreed that all five findings are justified:

1. **Dead wrappers / uncalled checkers.** It confirmed the finding for Tier 1 and reported that its in-flight Tier 2 work has the same gap. New Tier 2 checkers (quadratic, polynomial, geometry, region, coordinates, probability and others) have no runtime caller yet. It proposed wiring the real callers and splitting "claim proved" from "checker enforced" in `capabilities.py` and the docs.
2. **Silent size windows.** It confirmed the listed sites and reported additional silent guards in the in-flight Tier 2 runtime (`data.len() <= 256`, `n <= 34`, `exp.unsigned_abs() <= 32`, `rows <= 16`, `coeffs.len() <= 32`). It noted that `capabilities.tsv` states the 128-bit unsigned scope for `divide.remainder` and `factors`, but not the windows for `round`, `represent` or `money`.
3. **Certificate layer over `num-bigint`.** It confirmed the general `Rational` layer point. Nuance: the pure single-line fast paths in `kit-dsl/src/lib.rs` (`arith::eval_fractions`, `subst::eval_subst`) compute end to end on `Ratio`. It agreed that "proved engine" is too broad for the general `Rational` layer.
4. **Cost unmeasured.** It confirmed, and reported that Tier 2 adds more `to_ratio()` checks in `Matrix::mul` and `Poly::eval`.
5. **Docs drift.** It confirmed the stale five-benchmark sentence and the 1,028-line figure, and agreed to separate route closure, runtime enforcement and reviewed lesson links.

It asked whether to fold the fixes into the Tier 2 pass. That scope decision belongs to the owner.

## Follow-up review of the concurrent work (2026-12-16, later)

Scope: uncommitted worktree after the Antigravity agent folded the fixes. The worktree had 77 changed or untracked files. `Claims.lean`, `claims.py` and `comparator.json` agree on 143 claims. The full `reproduce_macos.py` pass was still running at review time, so the proof record did not yet cover this tree.

### Fixed and verified

- The ten dead wrapper methods were removed from `rational.rs`. `checked_equiv` remains and is called from `value.rs` (`matches_answer`).
- New runtime call sites were wired for `check_equiv`, `check_percent`, `check_scientific`, `check_divides`, `check_factor_product`, `check_parity`, `check_prob_event`, `check_residual`, `check_poly_eq`, `check_quadratic_disc`, `check_quadratic_root`, `check_quadratic_vieta`, `check_halfplane`, `check_point_on_line`, `check_translate`, `check_compound_op` and `check_rational_expr_at`.
- `capabilities.py` now splits `RUNTIME_ENFORCED` (44) from `STANDALONE_LIBRARY` (20) and exports an `enforcement` column. I recomputed both route-closure numbers: 64 proved capabilities cover 471 of 635 benchmarks, and 44 enforced capabilities cover 232. Both match the docs.
- The stale doc counts were corrected. The lines translated match the 25 files in `verify.py` `SOURCES` (4,261 lines; 8,964 with tests). The five-benchmark sentence is gone. Route closure, runtime enforcement and reviewed lesson links are now stated as separate counts.
- The README now lists numeric windows for round, mixed numbers, decimals, money, gcd/lcm, mod, powers, scientific notation, factorials, load and combinations, binomial probabilities, 2x2 matrix operations and coordinates. The per-capability scope text in `capabilities.tsv` also marks missing checkers as "available in library", and says that irrational/complex quadratic roots stay outside the proof.

### Remaining issues

1. **The sentence "every distinctive checker is called on live production paths" is still false for 7 of the 44 enforced capabilities.** These distinctive checkers have no caller anywhere outside `school/`:
   - `area`: `check_rect_area`, `check_triangle_area`, `check_trapezoid_area` (only `check_shoelace_area` is live).
   - `line`: `check_line_rel`.
   - `plane`: `check_section_point`.
   - `probability`: `check_cond_prob`.
   - `radical`: `check_sqrt_bracket`.
   - `rational.expr`: `check_domain_excluded`.
   - `transform`: `check_rigid_transform`.
   `capabilities.tsv` is accurate about these ("available in library"). The summary sentence in `by-capability.md` and the test name overstate them.

2. **The new call-site gate is weaker than its description.** `test_runtime_enforced_capabilities_have_live_callers_and_no_dead_wrappers` stops at the first live distinctive checker per capability. It requires one live checker, not every checker. It also searches all non-school `.rs` files, including `kit-dsl/tests/*.rs` and `canonical_tests.rs`, and does not strip comments. It skips `linear.*` and `roots.*`. It can be satisfied by a call on a display path or by a check that is unrelated to the main computation (for example `check_parity` inside `is_prime`). Tighten it to every distinctive claim, production files only, comments stripped, or move the 7 partial capabilities to `STANDALONE_LIBRARY`.

3. **Some new certificates check one witness point, not the returned object.** The Lean claims are honest about this, because their names and statements end in `_at` or check membership of one point. The runtime and docs then treat them as certificates for the whole result:
   - `Poly::div_rem` checks `p(x) = q(x)d(x) + r(x)` at one integer witness `x`. A wrong quotient and remainder can agree at one point. Nothing checks `deg r < deg d` or coefficient equality.
   - `Quotient::reduce` checks the cancelled rational expressions agree at one witness point. It does not check cross-multiplication `n1*d2 = n2*d1` as a polynomial identity.
   - `solve_linear_inequality` checks `check_halfplane` at one constructed sample point. A boundary off by a small amount can still pass if the sample lies on the correct side. The returned interval is not certified.
   - `Region::combine` checks membership only at endpoints of the input pieces and silently skips any point where `contains` returns `Err`.
   - `Interval::contains` asserts only when both bounds are finite, so unbounded intervals (the usual result of `solve_linear_inequality`) are not checked.
   True certificates are structural: coefficient identity plus degree for division, polynomial cross-multiplication for reduction, and endpoint/direction checks for intervals.

4. **Two conditional paths are not in the README window list.** Quadratic root and Vieta checks run only when both roots are rational (`solver.rs:339`). `Interval::contains` skips unbounded intervals (`solver.rs:58`). `capabilities.tsv` mentions the quadratic branch. The README numerical-windows list does not.

5. **The 143-claim proof pass had not finished.** `reproduce_macos.py` was running when the pane was read. Do not count the new tree as verified until the run ends and the saved record passes `validate_record`.

## Follow-up 2: Tier 2 commit and proof-runner speedups (2026-12-16, evening)

Two commits landed on `rust-checks-skill` and were pushed:

- `ac35084` — Tier 2 checkers, 143 claims, 374 theorems, 42 controls, and the audit fixes. The saved record from the 30m41s run passes `validate_record` against a clean export of this commit.
- `4584e45` — proof-runner speed flags (`--controls`, `--module`, `--changed-since`, `--if-stale`, RAM-aware `--workers`) and tests. `tools/check.py` passed before the commit.

### Confirmed

- `reproduce_macos.py` completed in 30m41s with 143 claims accepted by six checkers and 42/42 controls rejected.
- `tools/check.py --browser` passed: 463 Rust, 2,652 non-browser Python, 1,126 Node and 108 browser tests.
- `--report` stays blocked for filtered runs. `--if-stale` calls `validate_record` and skips only when every live input and runtime hash matches.

### Bug in `--changed-since` dependency selection

`_rust_dependencies` matches only `use super::name`. It misses two real forms in the core:

1. **Root module.** `super::Scalar`, `super::Sign` and the other root types come from `school.rs`. `school.rs` is missing from every control's dependency set. Changing `school.rs` selects only 3 controls (the three mutated in that file), not all 42.
2. **Grouped imports.** `replay.rs` writes `use super::{lesson::{Number, Undo}, Affine, Sign};`. `_rust_dependencies("replay.rs")` returns only `replay.rs`, so a change to `lesson.rs` selects 27 controls and skips `Transform` and `CheckedSteps` (the two `replay.rs` controls).
3. **New or changed controls.** `changed_control_indices` ignores `record["rejected"]`. If `verify.py` adds or edits a control while its Rust and Lean files are unchanged, the new control is skipped.

`--changed-since` is a local iteration filter, not the provenance gate, but it can silently skip affected controls. Fix by always including `school.rs`, parsing grouped `use super::{...}` entries (or conservatively returning all controls when parsing is ambiguous), and comparing the current control list with `record["rejected"]` to include new or changed controls.

### Other notes

- After `4584e45`, `tools/standard_audit/rust_proof/verify.py` changed, so the saved `dist/standard-audit/rust-proof.json` no longer validates. The last valid record is for `ac35084`. The next full 42-control run must stamp a new record.
- `default_workers` caps at 4 for any machine under 24 GiB RAM, including 8 GiB machines. Scaling down below 16 GiB would avoid swap on smaller hosts.
- The seven partially wired capabilities and the witness-point certificate issues from the previous follow-up are still open at `ac35084`.

## Review of the Track A / Track B plan (2026-12-16)

### Track A — harden K–8 runtime

The baseline numbers check out: 162 of 298 K–8 benchmarks are closed under `RUNTIME_ENFORCED`, 136 are missing, and 19 standalone capabilities appear in K–8 needs (`finance` is the unused 20th). Wiring all 19 reaches 298/298.

The batch headings do not match the data. Using the plan's own batch membership:

| Batch | Plan says | Touched K–8 | Newly closed |
|---|---:|---:|---:|
| 1 (`ratio`, `plot.data`, `place`, `shape`, `missing`, `frequency`) | 83 | 83 | 77 |
| 2 (`perimeter`, `solid`, `angle`, `similar`, `pythagoras`, `circle`) | 36 | 30 | 29 |
| 3 (`count`, `partition`, `function`, `sequence`, `express`, `inference`, `real.order`) | 23 | 30 | 30 |

The per-capability counts in parentheses are correctly the number of K–8 benchmarks whose needs include that capability. They are usage counts, not completion gains.

Issues to fix before starting:

1. **The enforced baseline overstates.** 7 of the 44 enforced capabilities have distinctive checkers with no caller. Under the stricter definition (all distinctive checkers live), K–8 closure is 139/298 and total closure is 186/635, not 162 and 232. Tighten the call-site test first and finish those 7, or Track A will report 298/298 on a weaker definition.
2. **Some targets may need implementation, not just wiring.** Named runtime operations for place value, plot axes, shape classification, similar/pythagorean/circle checks, sequences, interest, function tables and inference were not found in the `kit-dsl`/`kit-math` runtime. Confirm each has a real computation path before counting it. Avoid display-only or intermediate call sites.
3. **The numeric-window list is incomplete.** It omits irrational/complex quadratic root branches, unbounded intervals in `Interval::contains`, endpoint-only region checks with `Err` skipping, and the single-witness checks in `poly.rs`, `quotient.rs`, `solver.rs` and `region.rs`. Widening translated checkers changes Lean proofs and controls. Any runtime edit also invalidates the saved proof record, which is already stale after `4584e45`.
4. **Fix `--changed-since` first.** Its dependency scan misses `school.rs` and grouped imports. Track A touches shared runtime files and may touch `school.rs`, so the filter can skip affected controls.

### Track B — review K–8 lesson-linked benchmarks

- The 65 count is reproducible: K–8, closed under current enforcement, and zero route review tags. It rests on `capability_routes.tsv` review tags, not on `reviewed.py`. Several cited examples are not in the 65: `MA.6.NSO.3.1` (`model`), `MA.6.NSO.3.4` (`notation`), `MA.7.NSO.2.1` (`method`) and `MA.4.FR.2.1` (`construct`).
- 7 of the 65 depend on one of the 7 partially wired capabilities: `MA.2.GR.1.3`, `MA.3.GR.2.1`, `MA.6.GR.1.2`, `MA.7.GR.1.1`, `MA.7.DP.2.3`, `MA.8.GR.2.1`, `MA.8.DP.2.2`. Under the stricter audit the starting pool is 58.
- `standards.check_examples` only accepts results with a `derivation`. `derivation` exists only for the linear/roots lesson paths (`isolate`, `power_roots`). Generic `checker = "dsl"` problems with `check = ...` do not return one. Track B needs a new verified-example contract before adding DSL fixture packs: benchmark match, answer agreement, checked negative cases, and tests for `check_examples` itself.
- A passing DSL fixture is not proof evidence by itself. Keep the reviewed entry authoritative: require reviewer approval of scope and edge cases, bind only capabilities that the fixture's computed answers actually exercise, and keep route targets consistent with `bound`.
- Recommend a pilot of 5–10 benchmarks in one grade band to prove the DSL example contract end to end before writing 65 fixtures.

## Review of Track A commit `954b48a` (2026-12-16)

Verified directly:

- `dist/standard-audit/rust-proof.json` passes `validate_record` against the current tree.
- `verify.RUNTIME` has 37 files, `RUNTIME_ENFORCED` has 63 capabilities, `finance` is the only `STANDALONE_LIBRARY` capability.
- Recomputed route closure matches the commit: 298/298 K–8, 445/635 total, 100 pure-calculation K–8.
- The `--changed-since` fixes work: a change to `school.rs` selects all 42 controls, `lesson.rs` now selects 29 including the replay controls, and an added control is selected through `record["rejected"]`.
- The hardened checks for `Poly::div_rem` and `Quotient::reduce` (D+1 points), `solve_linear_inequality` (4 conditions), `Interval::contains` (all bound shapes), `Matrix::inverse` (n×n), and the arbitrary-precision `Rational` fallbacks are logically sound on inspection.
- The stricter call-site gate now requires every distinctive checker name in comment- and test-stripped production source.

### Remaining weak certificates

The gate proves that a checker is called. It does not prove that the checker guards the value that is returned. Two of the 19 newly promoted capabilities fail that test:

1. **`plot.data` (`stats::histogram`).** `data::check_bin_counts` only checks `total = binSum bins`, and `check_plot_axis` checks the axis endpoints and that values lie in `[min, max]`. Neither checks which bin each value landed in. Any bin-index bug keeps the sum equal to the data length and passes both checks. `capabilities.tsv` says `histogram` passes both checkers unconditionally, which is true but does not certify the histogram.
2. **`place` (`kit-dsl/src/notation.rs::expanded`).** `check_place_value` is called on `s.parse::<u128>()` and the input digits. It is never called on the expanded expression's total. An off-by-one in `units` or place indexing would return a wrong expansion while the assert still passes. Decimal inputs skip the check entirely. The result total is computed through certified `Rational` operations, but nothing asserts that total equals the parsed input value.

Smaller residuals:

- **`probability` (`stats::cond_prob`).** It passes `out` (P(A|B)) as `p_a` and `true` for the `independent` flag of `check_cond_prob`. The independence clause becomes `p_ab = p_a * p_b` with `p_a = p_ab / p_b`, so it is tautological. The conditional-probability relation itself is checked, but independence is not.
- **`pythagoras`.** `check_pythagoras` runs only when the hypotenuse or distance is rational. For irrational results the returned radical is not compared with `a^2 + b^2`. The TSV says irrational simplification passes `check_radical_product`/`check_sqrt_bracket`, but `hypotenuse` does not call them directly.
- **`Region::combine`.** The cell-decomposition loop still uses `if let (Ok, Ok, Ok)` and silently skips a cell when `contains` errors or when no midpoint is found at the tested precisions.
- **Quadratic and complex roots.** Strangely, the new checks verify recomputed summaries (`p`, `q`, `s`, `re`, `im_sq`) and Vieta identities rather than the actual returned `Exact` radical objects. If `RadicalSum::sub`/`div` produced a wrong `r1` while `r2` is right, the pair-level check would pass.

None of these is a return of a wrong answer from a proved checker. They mean the labels `plot.data` and `place` should read "partially enforced" until the checker guards the produced output, and independence should not be claimed for `cond_prob`.

## Review of the fix pass (worktree, 16:55)

The six findings from the `954b48a` review are addressed in the uncommitted worktree:

- `plot.data`: new `school/data.rs::check_histogram` checks per-value disjoint bin membership, exact per-bin counts, axis scale and conservation. `stats::histogram` records `bin_of` and asserts it. Claim `checked_histogram` (#144) and mutation control #43 were added.
- `place`: `notation::expanded` now asserts the produced total equals the parsed input, reconstructs digits from the produced terms, and checks them with `check_place_value`/`check_decimal_rep` (or a proved `Ratio` Horner reconstruction above `u128`).
- `probability`: `cond_prob` is documented as conditional-probability only. New `are_independent` certifies `P(A ∩ B) = P(A) * P(B)` with real `p_a`, and is exposed as DSL `is_independent`.
- `pythagoras`: `certify_nonneg_sqrt` checks rational roots via `c ≥ 0` and `c² = radicand`, and irrational single-term roots via `check_radical_product` with `k > 0`. `Point::dist` and `hypotenuse` call it.
- `compound`: `Region::combine` now propagates comparison/contains errors and refuses when a cell cannot be isolated. No silent skips remain.
- `quadratic`: irrational and complex branches inspect the actual returned `RadicalSum`/`Exact` roots, check conjugate structure and both substitutions, and run direct `Exact` substitution for complex roots.

Verification status at review time: the working tree is uncommitted. `claims.py`/`comparator.json` agree on 144 claims; `verify.CONTROLS` has 43 entries. `tools/check.py --browser` passed per the pane (465 Rust, 2,656 Python, 1,127 Node, 108 browser). The saved proof record is stale because `verify.py` and `school/data.rs` changed. A `--controls 42` spot-check was still running to verify the new `Data.lean` proof and control; the full 43-control provenance pass had not started.

## Reproduce

Check the saved record against source hashes (run on clean HEAD):

```sh
python3 - <<'EOF'
import json, sys
sys.path.insert(0, "tools/standard_audit/rust_proof")
import verify
verify.validate_record(json.load(open("dist/standard-audit/rust-proof.json")))
print("record validates")
EOF
```

Run the Rust tests on clean HEAD without touching the shared worktree:

```sh
rm -rf scratch/kit-head
mkdir -p scratch/kit-head
git archive HEAD | tar -x -C scratch/kit-head
cd scratch/kit-head/rust
CARGO_TARGET_DIR=scratch/kit-head-target cargo test --workspace --offline
```

Find the wrapper definitions and prove they have no callers:

```sh
git grep -n "pub fn proportion_of" HEAD -- rust/crates
git grep -n "proportion_of" HEAD -- rust/crates
```

Count the translated Rust lines:

```sh
git ls-tree -r HEAD --name-only \
  rust/crates/kit-math/src/school.rs rust/crates/kit-math/src/school/ \
  | grep -E '\.rs$' | grep -v '/tests\.rs$' \
  | while read f; do git show "HEAD:$f" | wc -l; done | awk '{s+=$1} END {print s}'
```
