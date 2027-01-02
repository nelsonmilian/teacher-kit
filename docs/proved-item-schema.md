# Proved item, step, certificate, and answer-key schema

Status: 2027-01-02 (**M0 deliverable**, active alongside **M1**). Product-neutral schema serving
Florida B.E.S.T. workbooks, worksheets, answer keys, and other products. M2–M5 (full product
generators, broader topic rollout, and release publication) remain **held** until product context
and item requirements are supplied.

See [proved-textbook-plan.md](proved-textbook-plan.md) for milestone status and kernel rules,
[m0-m1-math-spec.md](m0-m1-math-spec.md) for the frozen five specification, and
[claim_catalogue.json](../tools/standard_audit/claim_catalogue.json) for per-family and per-claim
review state.

## 1. Product-neutral boundary and status values

Every item represents a mathematical task whose answer and worked steps are bound to a typed
certificate and independently replayed before appearing on an answer key:

- **`proved`**: reserved strictly for items satisfying **all five** publication-gate conditions:
  1. Family `review_state.statement_review` is approved AND `theorem_replay == "proved"`.
  2. Every used individual claim is approved AND bound to a non-null `theorem`.
  3. Fresh comparator evidence (`dist/standard-audit/rust-proof.json`) matches the live
     `wasm_sha256` and `step_cert.rs` SHA-256, and includes the family wrapper declaration plus
     every used claim theorem.
  4. Native Rust replay evidence is present and matches the live `wasm_sha256` and `step_cert.rs`
     SHA-256.
  5. WASM replay passes for every planned item with fresh hashes.
- **`certificate-checked`**: derived by untrusted search and accepted by an independent typed
  checker (Rust + WASM replay after serialization), while statement review, individual claim
  approvals, comparator evidence, or Lean theorem replay is still pending.
- **`refused`**: missing/invalid certificate, broken step linkage, altered sign, split-digit
  whitespace, unsupported domain assumption, incompatible `requested_form`, missing substitution
  check, substituted task, stale hash, or out-of-scope math.
- **`reader-judged`**: **strictly reserved for nonmathematical content only** (prose clarity,
  pedagogical wording, layout, visual readability). Never permitted on a mathematical assertion,
  step transition, condition, or final answer.

## 2. Frozen slice and item schema (`slice.json`)

The M0 pilot slice preserves the exact **five** Florida B.E.S.T. English items from
`tests/fixtures/k8/{MA.7.AR.2.2,MA.7.AR.2.1,MA.8.AR.2.1}.toml` (`shift-scale`, `negative-scale`,
`rational`, `every`, `none`) in order. `slice.json` is an internal frozen specification containing
teacher-only regression expectations (`expected_outcome`, `expected_answer_box`,
`expected_reversals`) used solely to cross-check independent derivation and verification; they are
excluded from student-facing output and never trusted as answers. `FrozenTask` itself carries no
answer key, and independent derivation plus replay remains mandatory. Extra regression items live
separately in `samples/workbook-pilot/regression-fixtures.json`.

### `FrozenTask` fields
| Field | Type | Validation |
| --- | --- | --- |
| `task_id` | `string` | Non-empty, `<= 128` bytes; exact match required on replay. |
| `statement` | `string` | Non-empty, `<= 512` bytes; `{given.<name>}` placeholders resolved strictly from `givens`. |
| `givens` | `map<string, string>` | Up to 16 entries; alphanumeric/`_` names; each value parsed by `parse_strict_rational`. |
| `assumptions` | `list<string>` | Up to 16 entries (`<= 128` bytes). Must declare full real-number domain only (`x is a real number`, `x ∈ ℝ`, etc.); narrower assumptions (e.g. `x < 0`) are refused. |
| `requested_form` | `string \| null` | One of `"isolated"`, `"isolated_value"`, `"isolated_inequality"`, `"interval"`, `"exact"`, `"all_or_none"`. Checked for compatibility with relation and derived outcome. |
| `require_substitution_check` | `bool` | Defaults to `false`. When `true`, requires a verified `substitution_check` witness on isolated equations. |

## 3. Typed certificate envelope and bounds

Every serialized certificate uses the strict `Certified<W>` envelope (`#[serde(deny_unknown_fields)]`)
with streaming bounded deserializers rejecting oversized strings, arrays, maps, rationals
(`<= 8,192` bytes), and polynomials (`<= 17` coefficients) **before** allocation. Both WASM entry
points (`step_chain`, `sturm_roots`) enforce the 256 KiB byte limit before reading UTF-8 and
**require** the expected external `task` or `poly` on every replay.

### 3.1 `step_chains.linear.v1` (`check_step_chain`)
- `witness.task`: `FrozenTask` validated internally by `check_step_chain` (since bare `check_step_chain` receives only the witness). On replay, external task equality — including `require_substitution_check` — is enforced by `verify_step_chain_for_task` / `check_task_binding`.
- `witness.variable`: single-letter variable matching the parsed statement.
- `witness.steps`: ordered array (max 16) of `StepWitness` (`step_id`, `prev_step_id`, `rule`, `operand`, `displayed_op`, `after`, `displayed_after`).
  - `displayed_after` must match exact **canonical rendering** (`"{lhs} {after_sign} {rhs}"`, normalizing only `−`/`≤`/`≥` and preserving internal spaces so `4t = 1 2` is refused).
- `witness.claimed_answer`: **required** string matching the independently derived `answer_box` for `requested_form`. For `requested_form == "interval"`, inequalities render in canonical interval notation (`(-∞, b)`, `(-∞, b]`, `(b, ∞)`, `[b, ∞)`), `All` renders `(-∞, ∞)`, `Empty` renders `∅`, and isolated equations are refused as incompatible.
- `witness.substitution_check`: optional `SubstitutionCheckWitness` (`variable`, `value`, `lhs_value`, `rhs_value`, `displayed_check`), required when `task.require_substitution_check` is `true`, checked via `school::poly::check_poly_eval` and `school::fraction::check_same`.

### 3.2 `algebraic_roots.sturm.v1` (`check_sturm_roots`)
- `RealRoot::from_verified_sturm` is sealed behind the private zero-sized capability token
  `VerifiedSturmToken(())`, constructible only inside `sturm_cert` after full replay.
- `Sturm::isolate_all_certified` certifies the original polynomial `P` (`self.orig`), never `row[0]`.
- Opposite nonzero endpoint signs on open brackets are checked on square-free `S` (`sturm_chain[0]`),
  never requiring opposite signs on original `P` at even-multiplicity roots (e.g. `(x^2 - 2)^2`).
- Global bound `B > 0` requires nonroot endpoints on both `S` and `P` and Sturm variation equality
  at both `-∞` and `+∞` (`V(-B) = V(-∞)` and `V(B) = V(+∞)`).
- Every open gap and tail has zero roots, checked with the endpoint-corrected open count
  `V(a) - V(b) - [S(b)=0]` (zero signs omitted). For example, with `P = (x - 1)^2`, `S = x - 1`,
  and `B = 2`, the empty lower tail `(-2, 1)` has raw variation drop `V(-2) - V(1) = 1 - 0 = 1`,
  while its open count is `1 - 0 - 1 = 0`.

## 4. Certified answer-key schema (`answer-key.json` / `answer-key.md`)

Generated exclusively by replaying each item's typed certificate through WASM (`node tools/workbook_key_pilot.mjs --write`).
Stores exact hashes (`slice_sha256`, `catalogue_sha256`, `wasm_sha256`, `step_cert_sha256`),
exact `source_fixture`, `prompt`, `work`, `answer_box`, `sign_reversals`, `substitution_check`,
`substitution_claim_id`, `completeness_claim_id`, canonical `steps`, and the full `certificate`.

## 5. Refusal and publication-gate rules

Verification (`node tools/workbook_key_pilot.mjs --verify`) fails closed if **any** field diverges:
1. Unexpected or missing keys in root, hashes, publication_gate, item, step, or substitution_check.
2. Stale `slice_sha256`, `catalogue_sha256`, `wasm_sha256`, or `step_cert_sha256`.
3. Missing, extra, duplicate, or reordered planned item.
4. Any mismatch between stored item/step/certificate fields and canonical WASM replay or external slice.
5. Any `claim_id !== "step_chains.linear.v1." + rule`, wrong `completeness_claim_id`, or wrong `substitution_claim_id`.
6. Any mathematical item marked `"reader-judged"`.
7. Any claim of `publication_ready: true` or `status: "proved"` while any of the 5 publication-gate conditions fails.
8. Any byte difference between `answer-key.md` and deterministic `renderAnswerKeyMarkdown(key)`.
