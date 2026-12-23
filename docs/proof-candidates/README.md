# Proof Inference Candidates

This directory holds **unverified local Lean candidates** kept outside `tools/standard_audit/`
so they do not disturb the live audit boundary, `Claims.lean`, or `standards.py`.

## Status: Formally Established Today vs. Local Candidate

| Item | Location | Status |
|---|---|---|
| `Claims.checked_dot_eq` (`LinAlg.check_dot_eq_ok`) | `tools/standard_audit/rust_proof/LinAlg.lean` & `Claims.lean` | **Formally established today** (proved over translated Rust `school::linalg::check_dot_eq`) |
| Runtime witness checking via `check_dot_eq` | `rust/crates/math-engine-core/src/proof.rs` & `rust/crates/math-engine-schema/src/proof.rs` | **Implemented & unit-tested** (calls `crate::school::linalg::check_dot_eq` inside `certified!` so `certify::scope` records `"check_dot_eq"`) |
| Linear-combination residual soundness (`TeacherKit.ProofInference`) | `docs/proof-candidates/ProofInference.lean` | **Unverified local candidate** — NOT yet type-checked by `lean`/`lake`, NOT in `tools/standard_audit/`, NOT in `Claims.lean`/`standards.py` |

## Blockers

- Lean / `lake` / `reproduce_macos.py` have **not** been executed for `ProofInference.lean` yet;
  running the Lean proof pipeline is deferred pending owner approval.

## Scope Limits

The linear-combination soundness theorem covers **only** the constant-weight residual
identity step (`sum_i w_i * r_i = target` checked column-by-column via `check_dot_eq`).
The following remain outside that theorem:

- Surface parsing (`parse_equation`, `read_terms`, `read_statement`, `explicit_scale_operand`).
- Witness search (Gaussian elimination / `reduce_with_witness`, DFS path finding).
- Nonlinear substitution (`put(...)` in `follows_from` and higher-degree polynomial division in `Substitution`).
- Geometry axioms and triangle congruence/similarity rules (`SSS`, `SAS`, `ASA`, `AAS`, `HL`, `AA`, `CPCTC`, `FORMS`).
- Pedagogical / policy checks (`R1` no-op or repeated rewrites, `R2` round-trip loops, `R4` circular `Given` / derives nothing), which are kept strictly separate from inference soundness.

## Promotion Checklist

Once the owner approves running Lean:

1. Copy/promote `ProofInference.lean` into `tools/standard_audit/rust_proof/ProofInference.lean`.
2. Add the desired theorem claim(s) to `Claims.lean`, `Proved.lean`, and `standards.py` (and update `comparator.json` / `claims.py` if required).
3. Run the full reproducible audit command:

   ```bash
   python3 tools/standard_audit/rust_proof/reproduce_macos.py --keep --workers 4 --report dist/standard-audit/rust-proof.json
   ```

4. Confirm `#print axioms` reports only standard Lean axioms (`propext`, `Classical.choice`, `Quot.sound`) with zero `sorry`/`axiom`/`opaque`/`admit`.
5. Remove the staged candidate copy from `docs/proof-candidates/`.
