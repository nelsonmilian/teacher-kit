# Teacher Kit overnight implementation plan

Local working instructions, 2026-12-19. Keep this file and docs/handoff-claude.md out of Git.

The owner has requested implementation of all five phases by Gemini in this checkout. Continue through the phases without waiting for routine approvals. The earlier instruction to stop after the grading migration is superseded. Codex will review separately. Leave independent acceptance marked pending.

## Start and preserve the baseline

- Finish the running release job before changing its inputs. Record its result, first failure if any, and log location. Repair any regression and rerun the affected tests. Record the starting HEAD, tracked diff and untracked deliverables, including both new grader crates, their binaries, adapters and tests. HEAD 1568e6c predates substantial work. Preserve that work.
- Read AGENTS.md, docs/handoff-claude.md, docs/architecture-tiers.md and docs/k8-state-standards-engine-gaps.md against the actual code. Use the live pack and lesson schemas. Reconcile outdated descriptions with observed behavior.
- Keep changes local, unstaged and uncommitted. No push, publication, remote changes, worktree removal, destructive cleanup or history edits. Protect unrelated files, local notes and existing scratch evidence. Disk space is limited. Check free space before builds and avoid redundant full copies and simultaneous release jobs.
- At the start and end of each phase, and before a long run, update the top of docs/handoff-claude.md with current phase, actual changes, reproduction commands, logs, pass/fail/skip counts, open risks and exact next action. Preserve prior history. Keep a checklist for each capability. If interrupted, resume at the first unverified item. If blocked, isolate the dependency, document it and continue independent work. Do not build on a known broken dependency.

## 1. Audit the migration and repair regressions

1. Review production and test diffs against HEAD. Account for removed assertions, skipped cases, special cases, changed contracts and dependencies. Investigate the classroom oracle failure that survived the first parity comparison. Keep a minimal regression for it.
2. Reproduce all 15,139 comparisons from the original serialized inputs. Preserve the original expectations. Record where the corpus lives and how to reproduce it. For any differences, independently establish the correct result and retain a focused test. Never regenerate expected outcomes from the candidate to make a comparison pass.
3. Check tools/verification_matrix.py fingerprints against tools/verify_cases.mjs. The active grader uses web/grader.js and web/wasm/math_grader.wasm. Verify both are covered by evidence provenance when grading is enabled. Record answer-box mode, independently mutate each input in temporary fixtures, and prove stale reports cannot appear current. Verify shared versus framework-specific invalidation, including N/A rules. Check other audit caches for the same problem.
4. Exercise actual Python JSON through native Rust, WASM, Node and offline browser pages. Test correct answers, near misses, equivalent answers in the wrong form, domain exclusions, missing or corrupt WASM, retries and feedback. Check ordinary artifacts carry no runtime math. Verify sample and bundled output. Retest independent denominator constraints after the old statement verifier removal.

Exit with reproducible evidence of what passed and what remains uncertain. A passing comparison measures compatibility. Independent mathematical tests are still required.

## 2. Clarify ownership and remove legacy paths

- Inventory web/core.js by exported function, production caller, test caller and dependency. Trace dynamic calls and bundled copies. Identify remaining grading logic, duplicated mathematics, dead code and rendering helpers. Start with the smallest independent family, then work through confirmed duplicates and oversized modules in reviewable changes.
- Rust owns mathematical calculation, DSL execution, typed grading, equivalence and requested forms. Python owns authoring, validation, orchestration and artifact generation. JavaScript owns rendering, input, interaction and WASM adaptation. Keep necessary presentation calculations and public APIs. Remove dead paths only after proving they are unused or replaced. No line-count target.
- Preserve offline pages and opt-in answering. Add automated boundary tests for actual runtime behavior, source and bundle parity, dependency direction and absence of JS grading fallbacks. Keep the ordinary page free of the runtime grader. Measure on-screen size and startup before and after. Refresh architecture docs.

Exit with an ownership map, tested extractions, remaining justified exceptions and no unexplained output changes.

## 3. Establish mathematical correctness and expand proof coverage

- Build a per-family test table with independent expected results. Include fractions, signs, radicals, units, exact decimals, rounding boundaries, inequalities, sets, intervals, structured responses, locale, requested forms, complex expressions and malformed or oversized input. Cover valid alternate answers as well as plausible wrong ones.
- Check x+x+2 versus 2(x+1), cancellation at excluded zero, sqrt(x²) at negative x, endpoints, zero denominators and restricted variables. Use exact arithmetic, independently derived examples and appropriate existing oracles. Sampling alone cannot establish equivalence. Test serialized reports across native, WASM, Node and browser clients.
- Add targeted mutation controls for dropped domain restrictions, wrong inequality endpoints, bypassed form checks and false acceptance. Run mutations in isolation and show the relevant tests reject them. Keep existing controls intact.
- Audit Lean claims against the paths actually executed. Extend proofs for tractable exact operations and wire verified results into production checks. Preserve existing proved school contracts. Prefer additive lemmas and bridges. No placeholders, relaxed assumptions, fabricated records or manual restamping. Distinguish tested, independently checked, proved and runtime-enforced results. Record outstanding K8-10 gaps.

Exit with coverage by family, killed and surviving mutations, proof scope and concrete counterexamples fixed.

## 4. Generalize standards evidence

- Address K8-09. Trace routes, requirements, reviewed examples, summaries, map and export from catalog to actual evidence. Replace Florida-specific assumptions in shared logic with framework and edition identifiers, stable entry identities and explicit catalog data. Keep legitimate state-specific rules in data. Avoid parallel engines.
- Build CA, MA and TX routes and evidence using installed catalogs. Verify the exact benchmark action, actual checker trace, rendered example, student response and rejection of a plausible wrong answer. Include real examples for each framework. Track missing mappings explicitly. Do not label unreviewed coverage as reviewed. Respect text_on_pages and licensing.
- Test each catalog alone and together, duplicate codes, reordered catalogs, bookmarks, empty and reused exports, shared controls, absent grades, practices and rubric-only cases. Separate support, textual mention, execution, grading, review and proof. No automatic credit for shared wording or a certified trace alone.
- Preserve Florida's baseline of 635 reviewed, K–8 298 reviewed, 278 linked and 20 rubric-only. Explain changes with new evidence. Publish no external artifacts. Record per-framework totals, missing cases and blockers locally.

## 5. Expand K–8 capabilities

Reconcile the gap register with current behavior first. Implement remaining work in the following order, reusing generic primitives. Complete each capability through authoring, engine, presentation and evidence wherever applicable.

| Order | Area | Acceptance examples |
| --- | --- | --- |
| 1 | K8-03 statistics | Explicit quartile convention, odd/even samples, ties, spread, exact results and independent checks |
| 2 | K8-04 sampling | Explicit seed, bounded draws, repeatable native/WASM sequences, invalid inputs, sample versus population |
| 3 | K8-05 curved measures | Radius versus diameter, surface area versus volume, exact pi, units, scale and rendered labels |
| 4 | K8-02 financial math | Exact money, rates, time periods, rounding rules, independent examples for applicable TX standards |
| 5 | K8-06 advanced algebra | Grade-eight course routes, equations, restrictions, equivalent forms and generated lessons |
| 6 | K8-08 bivariate data and probability | Two-way tables, scatter plots, association, compound events, denominators and degenerate cases |
| 7 | K8-07 practices and rubrics | Real practice/process and Pre-K tasks with observable criteria, teacher review and no fabricated automatic grades |

For each row, add failing cases first, implement the missing behavior, include a rendered example, positive and negative checks or contrasting rubric examples, link real standards, and record proof status. Update the gap register with file references and remaining limitations. Do not mark a whole gap closed from one example.

## Final acceptance and handback

Run focused tests throughout. Build changed WASM and sync bundles before integration checks. Run these commands on the final inputs, resolving failures and rerunning affected checks.

    python3 tools/build_wasm.py
    python3 tools/sync_skills.py
    python3 tools/check.py
    python3 tools/check.py --release --answer-box
    git diff --check

Confirm the full Chrome sweep includes responses.tsv, the proof record matches final inputs, and all existing and new mutation controls were actually exercised or explicitly identified as reused. Compare all 17 sample packs and two plans with the baseline and bundled copies. Rerun the local probe.py --shadow and evidence.py --both --browser under dist/claude-followup-2026-12-19 if available. Preserve evidence of intentional differences.

Finish with a local handoff and pane report for each phase showing done, partial or blocked, exact tests and skips, important changed paths including untracked deliverables, proof limits, unresolved decisions and next commands. Keep all work available for independent review. Do not declare completion while a required gate is running or failing.
