# Four-state K–12 delivery plan

Opened 2026-12-21. All five workstreams are active or queued. This is a work list. Only tested evidence can change the standards map.

## Priority and acceptance

1. **Prevent incorrect keys from passing.** Gemini owns G3, G4, G5 and G12. Recheck compound rounding places, including 10,000 and 100,000. For unrestricted solve prompts, flag a missing root even when expressed as an equation. Keep positive-only models and the principal-root API valid. For proofs, distinguish justified steps from unverified premises. Do not infer that two rays coincide from angle names. Include a valid worked proof and a false linear pair. Verify inverse comparison wording. Preserve exact polynomial division and domain-aware function operations, with examples that expose cancellation holes. Resolve percent tolerance ambiguity without silently changing existing keys.
2. **Make pictures agree with the mathematics.** Gemini has started with D2 and D3. Cover missing, duplicate and extra points, auxiliary curves, matching axes and asymptotes, piecewise endpoints, and the nonpolynomial graph case (G1, G7, G15). Cover G2 number lines, shaded fractions and labelled data. Prefer deriving pictures from givens or checking their actual data. Preserve legitimate helper geometry. Mark unresolved comparisons for review. Sampling alone cannot certify equality. Recheck the ducks, place-value blocks and swapped-label mutations.
3. **Require the student action.** Use explicit response rules and shared Rust readers. Check a copied prompt, an equivalent intermediate step and a correct final form for each affected benchmark. Cover G6 and G9, LaTeX and plain-text key parity, both roots including non-leading ±, units, fraction sums, quotient/remainder and required equation forms. Check that valid solution steps survive. Keep explanations and constructions under a specific teacher rubric. Resolve G13 with synthetic examples and privacy-preserving negative controls.
4. **Fill demonstrated math gaps.** Start with MA.912.AR.5.2 and AR.7.1 (G8), AR.4.2 and equivalent cross-state inequalities (G11). Filter extraneous roots against the original domain and respect excluded endpoints. Then cover benchmark-backed trig antiderivatives (G10) and exact radical vector components (G14). Prefer verification of a proposed answer if it satisfies the student action. Test a valid alternate, a near miss and domain boundaries through the real DSL. No general CAS expansion.
5. **Build four-state evidence in parallel.** Pi coordinates disjoint drafts. Claude reviews them against local standards, then the coordinator assigns integration of accepted batches. Start with elementary and high school gaps in TX, CA and MA and the Florida high school produced-work backlog. Continue by common action across grade bands, including remaining middle grades. Preserve state-specific conventions and repeated course contexts. Every code needs a disposition. Report outstanding work separately from demonstrated coverage. A passing pilot does not close this workstream.

## Evidence and ownership

The baseline is the local standards corpus and the current audit manifests. The initial counts below use Florida standards only, excluding access points. Massachusetts entries can repeat across courses.

| State | Entries | Routed | With a pack | With a pack or verification row |
| --- | ---: | ---: | ---: | ---: |
| FL | 635 | 635 | 293 | 635 |
| TX | 1,096 | 21 | 12 | 13 |
| CA | 507 | 17 | 8 | 10 |
| MA | 823 | 17 | 4 | 8 |

Florida has 337 high school benchmarks with verification rows and no bound packs at baseline. The initial 50 produced-work candidates were identified by a verb search. Read each requirement before choosing a task.

For each batch record the code, action, exact item, positive and negative controls, checked output, unresolved requirements, reviewer and command. Use [the existing framework contract](../../tools/standard_audit/README.md). Distinguish numerical checks, required form, checked steps, verified pictures, rendered output and teacher judgment. Keep automated attestations pending human review. No changes to approval status, test thresholds or proof records to obtain a pass.

Gemini integrates engine changes. Only one writer at a time owns any shared file or generated bundle. Pi workers write separate candidate overlays. Claude verifies each batch independently, including rejected examples, and reports any required revisions. Codex reproduces consequential results and assigns fixes. Work locally, without commits or pushes. Use focused checks between changes, sync bundled copies, verify native and shipped WASM behavior, run the relevant browser checks and run `python3 tools/check.py` on the integrated tree. Release proofs remain separate.

## Working files for this session

- Audit cases G1–G15 and inventory in `/tmp/kit-k12-challenge.OFa17t/{REPORT.md,coverage.tsv}`. D2 and D3 in `/tmp/kit-engine-depth.7Qd2Mk/REPORT.md`.
- Drafts and independent acceptance cases in `/tmp/kit-delivery.0XJfOe/{pi,review}`. These are temporary. Transfer verified evidence into repository-native files before closing a batch.
- Use the [session handoff](../handoff-claude.md) for checkpoint status. Report actual test outcomes and remaining gaps at each checkpoint.

## Current goal (2026-12-23)

Ultimate goal: Teacher Kit is usable for age 3-5 (Florida Early Learning, 23 standards) and Florida K-8 (298 standards). Usable means a teacher can choose any of these standards and print a worksheet whose answers the kit checks where it checks them, or honest rubric criteria where it does not; every standard has a disposition; no legacy cruft blocks the product; the gate is green. Human sign-off stays pending until a human reviewer signs. Florida high school, CA, MA and TX remain frozen.

Legacy cleanup order (started 2026-12-23):
1. Remove the legacy free-text Florida verification-matrix rows (done: 63 top-level tests/verification/*.tsv backed up under /tmp/kit-delivery.0XJfOe/removed-legacy/legacy-matrix-rows/; FL matrix now 0 cases).
2. Remove the legacy Florida map bookmarks and the teacher_reviewed alias (done: landed legacy-map-bookmarks and legacy-teacher-reviewed-alias patches; web/map.js synced to plugins).
3. Migrate Florida review data to tools/standard_audit/frameworks/us-fl.best-math-2025.review.json and add us-fl.best-math-2025.attestations.json; then remove the legacy:florida review adapter and tools/standard_audit/reviewed.py (done: Patches 3a–3d landed; reviewed.py backed up under /tmp/kit-delivery.0XJfOe/removed-legacy/legacy-fl-review/).
4. Convert the 5 legacy generated lessons (MA.7.AR.2.1, MA.7.AR.2.2, MA.8.AR.2.1, MA.8.AR.2.2, MA.8.AR.2.3) to ordinary worksheet packs and detach/remove the legacy lesson audit path (done: 5 packs with 18 checked + 4 open problems backed by `example_report.mjs` solver certificates, `legacy_lesson_fixtures` and legacy lesson audit code removed; `tests/fixtures/ma7_linear.toml` and `ma8_ar2.toml` kept on disk for engine/page tests of `math = {operation = ...}`).
5. Remove the Florida top-level N/A rows (tests/applicability/*.tsv) and the remaining legacy manifest knob (`legacy_direct_pack_names`) (done: 8 top-level `tests/applicability/*.tsv` backed up with `SHA256SUMS` under `/tmp/kit-delivery.0XJfOe/removed-legacy/legacy-step5/` and removed; `legacy_direct_pack_names` removed from `discovery.py` and FL manifest; all 454 FL packs listed explicitly under `pack_files`; FL matrix N/A now 0).

Not in scope: human review (needs registered people), release proof restamp (needs owner approval), Florida high school, CA, MA and TX (frozen by owner).

## Later work

- Owner priority (2026-12-22): finish Florida K-8 first; high school, CA, MA and TX wait.
- After coverage: engine generalization and capability consolidation, see [engine-generalization.md](engine-generalization.md).
- Open-problem evaluation by interactive prototype (game/simulation widgets that produce checkable state); see [engine-generalization.md](engine-generalization.md).
