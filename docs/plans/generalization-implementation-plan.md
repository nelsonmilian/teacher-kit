# Generalizing Teacher Kit standards evidence

Local assignment for Gemini, 2026-12-20. Keep this note and docs/handoff-claude.md untracked. The owner has authorized implementation of the full plan. Continue through all phases, run verification and hand back for independent review.

## Outcome

Adding a framework or edition that uses existing mathematical actions must require only data. A genuinely new mathematical action should require one reusable implementation and tests. Demonstrated coverage must be traceable from a catalog requirement to the actual student task and evidence. Treat proof scope, automatic grading and teacher assessment separately.

## Working agreement

Read AGENTS.md, docs/handoff-claude.md, docs/architecture-tiers.md and the live pack and lesson schemas. Recheck git status, branch, worktrees and disk space. HEAD was 1568e6c with a substantial uncommitted migration including untracked source, tests and bundles. Preserve it and unrelated work. No staging, commits, pushes, publication, worktree removal, destructive cleanup or parallel release jobs. Keep proof checks, licensing and offline behavior intact. Keep rendering in JS, mathematical decisions in Rust and audit coordination in Python.

Record baseline and each milestone at the top of the local handoff. Include current files, commands, logs, counts, failures and exact next task. If a dependency blocks one part, continue independent tasks and report gaps. No coverage expansion or unrelated TwoWay arithmetic fixes in this assignment. The previously deferred sampling worksheet can stay deferred, but quarantine unsupported claims. Do not hide gaps with skips, blanket exceptions, invented teaching evidence, or edited expected totals.

## 1. Reproduce and close evidence bypasses first

Add failing regression tests using isolated data copies and the real loaders, checked_index, matrix generation, validation and exports. Preserve positive controls. Codex reproduced these failures on the current tree.

- On CA 7.G.4 attach an unrelated valid proof through extra, e.g. checked compound interest. Swap the exercise IDs for circumference and area. Both passed. Require action-specific evidence for each exercise and an explicit, verified path from the executed checker to each claimed theorem. Show static dependencies separately from exercised proofs. Retain legitimate Florida lesson proofs with explicit validation.
- A non-Florida record with examples as a list containing a nonexistent ID bypassed both evidence paths in standards.py. A partial review with empty examples, rubric and bound also earned reviewed status. Use strict schemas with explicit evidence kinds. Reject unsupported shapes, broken references and empty demonstrated claims. Allow honest planning records with no demonstration and no credit. Validate every loaded record exactly once. Reject duplicate identities and conflicting mappings.
- Swap CA mean and circumference matrix codes 6.SP.5.c and 7.G.4. Replace a mistake prompt with “A student recorded 15, 8, 17, 10, 6, 12. Find the median.” Label equation solving as compare and add “Compare your answer with your notes.” All nine alignment tests survived these combined changes. Keep arithmetic valid in negative controls. Test each independently and in combination. Require the intended diagnostic or explicit loss of credit. A runtime exception or unrelated failure cannot count as detection.
- Replace a TX construction request with “Read the table. How many ordered pairs would appear on a scatterplot?” Replace the no-association figure with points (x, (x−4)²) for x from 1 through 7. Current checks accept both. Zero correlation can accompany perfect nonlinear dependence. Handle constant or degenerate data and ambiguous patterns explicitly.

## 2. Build one structured task contract

Separate three sources of information. Catalog review data defines required actions and permissible alternatives. Authored tasks supply actual inputs, work and response requirements. Independent validation derives evidence from the loaded and rendered task, executed Rust reports, student-response results and rubric artifacts. A shared declaration copied between layers must never prove itself.

- Define versioned data and stable identities for framework, edition, code, task, problem or subpart, and evidence source. Model concept, action, input roles and origins, representation, requested output, form, relation or constraint, reasoning requirement, and assessment method. Reuse existing schemas and typed Rust results. Avoid new mandatory author fields where facts are already unambiguous. Preserve v2 compatibility and strict unknown-field checks.
- Model compound requirements explicitly, including all-of versus alternatives, and per-action coverage. Distinguish candidate mappings, partial demonstrations, execution, grading with positive and negative controls, rubric evidence, actual reviewer decisions and applicable proof links. A rubric alone is no evidence of completed human review. Never infer full support from a route, a helper name or the answer-box switch.
- Tie task semantics to visible content. Prefer a shared structured source for supported prompts, representations and calculation operands with independent expected requirements. For free text that cannot be validated mechanically, require explicit review bound to the exact task and relevant translations. Invalidate stale review on semantic edits. Do not assume a word list can certify the requested action. Test both unchanged metadata with changed prompts and unchanged prompts with changed checks.

## 3. Implement reusable production validators

Use the same validators for packs, matrix cases and audit exports. Validate before issuing pass or coverage credit. Keep framework-specific fixture regressions, but remove dependence on state-specific validator functions, named students, English regexes, DSL substring scans and code-specific allowlists.

- Sequence derivation requires observed terms, an indexed expression and verification against the intended rule. Separate parameter-based evaluation. Cover arithmetic and geometric examples, alternate equivalent formulas and incorrect starting indices.
- Construction requires visible raw data, an actual construction deliverable, accurate corresponding key or rubric and no answer supplied on the student side. Interpretation requires appropriate data and visible representations. Do not award construction for reading a supplied graph. Check nonlinear alternatives before making any no-association claim. Route unresolved qualitative judgments to explicit review.
- Comparison requires two relevant operands or alternatives and a requested mathematical relationship. Error analysis requires concrete incorrect work and a correction or diagnosis. Cover all existing problem forms, including direct, missing, backwards, always, cases, most and pattern. Require inputs needed by the student, distinguish valid variants, and flag unsupported cases honestly.
- Generalize checks for units, area versus circumference, statistics conventions, conditional versus joint frequency and other actions already evidenced. Exclude unrelated or unused computations. Validate N/A reasons against task applicability and prevent conflicting examples. Avoid adding a separate math evaluator.

## 4. Make discovery data-driven

Replace duplicate framework lists in tools/verification_matrix.py, tools/standard_audit/examples.py and tests/test_standards_alignment.py with shared discovery from installed catalogs and optional data manifests. Centralize legacy layouts in explicit adapters or data. Keep legitimate Florida requirements enforced. Identify evidence by complete framework and edition, and never borrow it across catalogs with the same codes.

- Use lossless, collision-safe identity and filenames. Exercise A:B, A/B, A_B, β and É/α. Prevent path escape, duplicate registrations, case-folding and normalization collisions. Preserve existing authored filenames through explicit mapping. Validate edition changes, reordered catalogs, missing grades, Pre-Calculus and non-English names. Share band formatting across map and matrix.
- Prove onboarding with a synthetic new framework and a second edition installed through data alone. Test no evidence, then real routes, a checked example, grading, a rubric and N/A rows. Exercise actual build, map, audit, matrix, CSV downloads, fresh and reused destinations, and strict licensing. No source edits, production-registry monkeypatches or special-case tests to enable the new edition.
- Fingerprint all effective inputs, including action definitions, manifests, review decisions, grader assets and mode. Show mutations invalidate the right reports without poisoning unrelated frameworks.

## 5. Migrate and verify

Migrate existing CA, MA and TX reviewed tasks and matrix cases. Bring Florida and early learning through the same validation contract, retaining explicit legacy lesson adapters where needed. Inventory every existing evidence path. Exercise existing Florida reviewed packs and matrix cases, including generated lessons and rubric-only tasks. Preserve legitimate coverage and document any evidence-backed downgrade item by item. Do not silently grandfather, blindly mass relabel or claim unvalidated entries as covered.

Correct counts and edition IDs in docs/k8-state-standards-engine-gaps.md and related docs from live outputs. Record separate counts for each evidence dimension, plus untouched or unresolved items. Prior reference counts were FL 635 reviewed and K–8 298 reviewed, 278 linked, 20 rubric-only. CA, MA and TX had 8, 4 and 12 reviewed records and 22, 13 and 19 matrix cases respectively. These are comparisons, not quotas.

Run focused tests in both answer-box modes throughout. Use new fixtures with renamed actors, paraphrases, translations, different numbers, unfamiliar codes and held-out examples. Test false acceptance and false rejection. Keep actual problem and checker semantics constant for positive controls. Include adversarial mutations from phase 1 and report which assertion catches each. Compare rendered and bundled output, all 19 sample artifacts, public schemas, grade feedback and offline behavior.

Rebuild WASM if relevant sources change, then run the following on final inputs with CARGO_INCREMENTAL=0.

    python3 tools/sync_skills.py
    python3 tools/check.py
    python3 tools/check.py --release --answer-box
    git diff --check

Confirm the full browser sweep, responses.tsv, proof freshness, mutation controls and generated exports. Distinguish reused evidence from freshly executed checks. Never restamp manually. Provide a concise final report in the pane and handoff with phase status, migration coverage, commands, actual results and skips, changed paths including untracked deliverables, surviving mutations and remaining risks. Stop for independent Codex review.
