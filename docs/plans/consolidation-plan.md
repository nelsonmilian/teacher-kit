# Consolidating Teacher Kit validation

Planning draft, 2026-12-20. Based on the working tree at 1568e6c plus local changes. Recheck the baseline after the ongoing standards audit work. This is a proposed implementation order, with no production changes in this draft.

## Decision

Start with the rules that two or more components maintain independently. Keep the Python authoring commands, the Rust JSON engine, and the JavaScript renderer. Moving all 5,648 lines of pack_file.py to Rust now would require replacing useful Python-only checks, changing the plugin's installation requirements or running Node for ordinary structural checks. First remove duplicated decisions and measure how much work remains.

A rule has one editable definition. Multiple entry points can enforce it. A standalone Rust client must still reject invalid engine input even if a Python caller normally filters it. Rendering defaults, author diagnostics and independent tests serve different purposes and should survive.

## What the code does today

| Responsibility | Current path | Intended owner |
|---|---|---|
| Read v2 TOML, resolve citations, check every version, read local assets, enforce privacy | src/pack_file.py, src/lookup.py, src/lesson_plan.py | Python |
| Allowed values and field applicability shared across layers | Python constants and schema output, Rust types and verify.rs, some JS conditionals | One small data definition per shared rule family, with typed consumers |
| Figure inputs, localization, nested pictures, alternative text | src/pack_file.py has 70 registered picture kinds. Rust types.rs carries figures as JSON values | Dedicated Python figure module for author checks. Share simple constraints where the engine also needs them |
| Evaluate checks, exact arithmetic, proof and answer semantics | math-engine-core, math-engine-dsl, math-engine-schema and math-engine-grader | Rust, reached through existing CLI and WASM adapters |
| Assemble a page and draw its contents | src/build_page.py calls src/check_answers.mjs and web/*.js | Python assembles files. JavaScript draws and plays them |
| Assess standards evidence, run differential tests and build exports | tools/standard_audit, tools/verification_matrix.py and tools/oracle_sympy.py | Developer tooling. Keep independent oracles separate from production answers |

Both live --schema commands report format version 2. Rust takes loaded JSON. Its schema crate uses TOML as a development dependency. A lesson plan sends its quick check and associated lines to the engine. The rest of the lesson plan still belongs to Python.

The 70 entries in _PICTURE_CHECKS point to 66 distinct validator functions after resolving partial applications and excluding empty entries. Their Python function bodies and signatures occupy 1,949 lines, about 35% of pack_file.py before counting shared helpers. The largest three are _check_plane (197), _check_line (146) and _check_solid (141). This is a measure of scope, not a deletion estimate.

## Two probes that set the order

Use a copy of samples/princess-drawing-book/pack.toml. For the author path, mutate the parsed TOML before pack_file.check with the sample directory as base_dir. For the other paths, load a valid pack first, call pack_file.for_engine, then apply the same mutation to the JSON independently. Run math-engine validate and the actual WASM checkPackJson. This avoids letting Python hide a missing Rust check. Distinguish failure during parsing, schema validation and answer checking.

| Change | Python author check | Rust CLI validate | WASM full check |
|---|---|---|---|
| Omit layout.answers_per_page or use integer 4, 6 or 9 | Accept | Accept | Accept |
| Use 5, 0, 256, true, 6.0 or string "6" | Reject | Reject | Reject |
| Set problem dice to [3,4] or [6,1] | Accept | Accept | Accept |
| Set it to [0,7] or seven ones | Reject | Accept | Accept |

The dice exercise checks sum(figure.dice) and expects 7. All four variants sum to 7. The last two violate the picture contract. The normal author path caught both. The direct JSON paths demonstrate why removing Python validation without replacement would lose behavior. Preserve numeric tokens when testing 6.0 since JSON reserialization through JavaScript can turn it into 6.

## Phase 1. Consolidate one layout rule

Make this the first independently reviewable change. Touch only book answer pagination, its tests and required packaging.

1. Add the ten observed cases as independent expectations. Include a non-book with the field present, omitted field in both orientations, custom layout overrides and an invalid value in an unselected pack version. Assert the field path and useful error, plus actual page grouping for valid layouts.
2. Give the allowed counts one editable source. A small JSON file alongside src/play_rules.json is a starting point. Keep play rules separate. Read it in Python for validation and --schema. Embed it at Rust build time or generate a typed constant with a drift check. Use the same data when initializing the renderer in Node and in browser tests. Preserve the public Pages API and plugin-relative paths. Do not add a schema interpreter or runtime subprocess for this.
3. Replace the independent lists in src/pack_file.py (ANSWERS_PER_PAGE), math-engine-schema/src/verify.rs (validate_pack_schema) and web/pages.js (book options and the custom answers callback). Keep Rust's integer bounds, Python's rejection of booleans, the book-only restriction, orientation defaults and JS grid geometry. Those are separate behaviors.
4. Include the data in all relevant tools/sync_skills.py groups, source fingerprints and rebuild inputs. Verify installed plugin copies without repository-relative access. Change the definition in an isolated test and prove every adapter follows it. Keep fixed expectations independent from the definition.
5. Compare the extra packaging and maintenance cost with the duplication removed. If sharing three constants takes more machinery than the next few rule families would use, keep a single small typed definition and test parity across consumers instead. Document this tradeoff before expanding.

Exit when the expected cases, generated schemas and rendered book agree, no extra runtime dependency is introduced, and the old independent lists are removed or the alternative is justified. Review this slice before changing figure handling.

## Phase 2. Separate figure validation from pack loading

Extract the figure registry, common checks and family validators incrementally without changing validation behavior. Start with dice and dominoes. Keep a single registry during the move. Use small modules grouped by figure family to avoid recreating a large pack loader elsewhere. Test invalid shapes, mixed scalar and list inputs, bounds, nesting, alternative text and translations. Cover problem, example, cover, key figure, chat items and plan quick checks wherever those contexts allow the picture. Replace lesson_plan.py's private cross-module calls with a narrow public API. Keep dependencies one-way and update plugin packaging in the same change.

Next, decide which figure constraints direct engine clients require. For dice, make face bounds and maximum count explicit shared facts. Test direct JSON with the same-sum counterexamples before adding enforcement. Require a field-specific diagnostic on the invalid figures, never an incidental arithmetic error. Keep render-only constraints in the authoring layer. Group other families only where the underlying rule really matches. Leave specialized geometry checks intact until their replacements are independently verified.

Preserve the original template alongside the filled figure for checker use. Only consumed given paths count. Reject authored internal metadata, strip checker metadata from page data, and test translations, worked examples, multipart problems and plans. Avoid weakening strict unknown-field rejection.

## Phase 3. Consolidate remaining pack and plan rules

Inventory each candidate with its callers, applicable sheet types, defaults, exceptions, diagnostics and test owner. Compare duplicate IDs, challenge cross-checks, hints by language, final answer placeholders, quartile conventions, and response forms versus display formats. Test open, proof, drill, multipart and young-child exceptions before assuming equivalence.

Use shared data for finite vocabularies. Put mathematical decisions in Rust. Leave filesystem, citation snapshots and authored version expansion in Python. Where a rule needs executable Rust logic, compare the old and new verdicts on valid and invalid inputs before switching. Preserve the structural-only Python workflow. Escalate any proposal requiring another runtime for ordinary author checks as a separate design decision.

## Phase 4. Reduce remaining JavaScript and test duplication

Trace each candidate in web/core.js to actual callers in builds, lesson playback, tests, and the optional grader. Remove unreachable helpers first. Move remaining answer decisions only when Rust reports supply the same information. Keep printing, accessibility and drawing behavior covered. A helper's name alone does not establish that it implements a second checker.

Share representative input data across adapters. Keep independent expected answers, SymPy comparisons, Lean proofs, mutation controls, browser checks and layer-specific failure tests. Replace repeated setup before deleting cases. For every removed test, identify the surviving assertion and show that the same defect is still caught. Track net maintained code, generated output, build duration and installed size separately. A file split alone saves no code.

## Verification and rollback

- Capture the starting Git state, both live schemas, public CLI diagnostics, sample output and bundle sizes. Use the same inputs for comparisons. Keep Gemini's standards remediation separate.
- For each change run relevant Python, Rust and Node tests, including both answer-box modes where grading is involved. Rebuild with python3 tools/build_wasm.py when Rust or embedded inputs change. Run python3 tools/sync_skills.py and its --check mode. Never hand-edit bundled copies or proof records.
- Compare source and installed outputs for all 17 sample packs and two plans, the standards map, and supported on-screen variants. Verify ordinary pages remain engine-free, optional pages carry only the grader, and no new network requests or teacher prerequisites appear.
- Run python3 tools/check.py and then python3 tools/check.py --release --answer-box sequentially with CARGO_INCREMENTAL=0 before accepting the migration. Record browser results, proof freshness versus actual reruns and git diff --check. Resolve discrepancies explicitly.
- Keep each change reversible as a unit including generated files. If a replacement loses a diagnostic, valid variant or negative control, keep the current path until resolved. Never restore the entire shared working tree.

After the layout and figure pilots, reassess the cost of Python. Consider a Rust-only authoring CLI only if it eliminates measured complexity and preserves v2 authoring, diagnostics and installation across supported environments.
