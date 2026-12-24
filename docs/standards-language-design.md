# Standards and the DSL: design brief

Status: Phase 1 is implemented and committed at `920064b` (2026-12-18). Phase 2 is implemented at `e628e19` (2026-12-18); what it chose is under its heading in section 4. Phase 3's migration of the samples is done (2026-12-19); what is left of Phase 3 is under its heading. Section 1 records the state before Phase 1.

Teacher Kit mixes three things that should stay separate:

1. **Content DSL** — `pack.toml`, `plan.toml`, `items.toml`. Authors write content and cite standards.
2. **Math engine** — `checker = "dsl"`, generated lessons, and the Rust schema. It knows mathematics, not jurisdictions.
3. **Standards data and audit** — framework catalogs, plus the reviewed alignment data used by the audit. It is data, versioned apart from the engine.

The rule behind the design: **a standard code is a citation. It never decides whether the engine accepts a math statement, what wording it generates, or how a value is computed.**

To keep the change small, this brief does not add an alignment assertion language to packs. Citations are bibliographic. Reviewed alignment rules stay in the audit layer.

## 1. Current state

This is the kit as this brief found it, before Phase 1. What each phase changed is under "Work order".

### Content DSL and validation

- `src/pack_file.py`, `src/lesson_plan.py`, and `src/pack_file.py --items` validate packs, plans, and items.
- `benchmarks` accepts only Florida B.E.S.T. math codes and Access Points. `practices` accepts only Florida's seven MTR codes. `[[standard]]` is the free-text path for everything else.
- `reference/best-math.json`, `best-access.json`, `best-alignment.json`, and `early-learning-math.json` hold Florida data. `src/lookup.py` reads them directly. (Phase 3 moved the first, second and fourth into the catalogs and deleted them.)
- `web/pages.js`, `src/lesson_plan.py`, and `src/build_page.py` hard-code Florida headings and link resolution.
- Grade values are Florida-shaped: `PK`, `K`, `1`–`8`, `912`. The grade check runs only when a Florida benchmark is cited, and it accepts mixed-grade citations when one matches.
- Chapter membership and book coverage compare bare benchmark codes. Omission and an explicit empty list have different effects.
- Unknown-code validation is skipped when the Florida data file is absent.
- The authored grammar is described in several places: Python field lists, Rust `Pack`/`Plan` structs, hand-written `schema()` output, and the WASM runtime-key strip list.
- Packs stop at the first error. Plans collect errors. There are no error codes and no warning channel.
- `[layout].script` is arbitrary author JavaScript for book layout, separate from content checks.

### Math engine

- `Task::benchmark` in `rust/crates/math-engine-core/src/linear.rs` classifies an equation by Florida code. The classifier also decides how all-solution and no-solution equations are replayed.
- `math-engine-schema/src/linear.rs` refuses a generated lesson when the derived code is `None`, and rejects a lesson when the derived code does not match `task.benchmark` or `pack.benchmarks`. One-step equations derive `None`.
- `math-engine-schema/src/linear.rs` changes wording and graph requirements for `MA.8.AR.2.1` and `MA.8.AR.2.2`. `math-engine-schema/src/power.rs` uses `MA.8.AR.2.3` as the capability identity.
- The refusal affects the generated `math.operation = "isolate"` lesson. The check-language `isolate()` helper calls the derivation directly and does not refuse one-step equations.
- `MA.8.AR.2.2` is two-step inequalities with symbols and graph. One-step inequalities are `MA.7.AR.2.1` with symbols or graph. Generated graphing currently covers inequality rays, not equations.
- Generated lessons support `en` and `es` only.
- `Derivation.benchmark` is serialized and compared in certificates.
- `src/pack_file.py` `schema()` hard-codes Florida codes and `en`/`es`.
- Links and print references are keyed by bare code, so codes from different frameworks can collide.
- Python `_prepare_lessons` calls the engine during structural validation and passes only selected fields, including `benchmarks`.
- The JavaScript-to-DSL cutover is complete (`42cfdb3`): `checker = "js"` is refused, and the old JavaScript checker, sval, and Compute Engine are removed. Checks run in the Rust DSL only.

### Conventions

- `quartiles` in `math-engine-core/src/stats.rs` uses the exclusive-median split. It changes computed answers.
- The box-plot validator in `web/core.js` accepts either quartile method. An engine-only setting would therefore conflict with validation.
- Fraction word form in `math-engine-core/src/writing.rs` follows Florida's form. The checker lives in `school/numeration.rs` and is proved in Lean.

### Audit data

- `tools/standard_audit/frameworks/us-fl.best-math-2025.review.json` holds the reviewed requirements per Florida benchmark: required actions as AND of OR lists, scope, remaining checks, bound capabilities, examples, and rubric.
- `capabilities.tsv` and `capability_routes.tsv` hold capability ids and routes. Keep them as the authority.
- `tools/standard_audit/standards.py` derives parent codes by splitting strings and requires `derivation.benchmark` for generated examples. `examples.py` requires ordinary reviewed worksheet fixtures to cite one benchmark. Generated lessons share multi-benchmark fixtures.
- the former `tools/verification_matrix.py` (removed 2026-12-23), `src/build_map.py`, `web/map.js`, and `tools/build_site.py` assume Florida files and `MA.` prefixes.
- Tests pin Florida counts and code structure. Keep them as Florida regression tests.
- `reference/pack-format.md`, `reference/from-a-standard.md`, and the math skill teach Florida fields and wording.

### Lean proof

- The proof translates only `rust/crates/math-engine-core/src/school.rs` and its 24 children. The runtime and schema crates are not translated.
- `tools/standard_audit/rust_proof/verify.py` fingerprints the translated sources, proof files, Python proof tools, and enumerated runtime files, including WASM and selected JavaScript. It does not fingerprint every Rust file.
- Any change to a fingerprinted file makes the proof record stale. A full restamp is one `python3 tools/check.py --release`, about 35 minutes on macOS. Batch Rust changes into one proof cycle.
- Every proved checker must keep a live production caller. Every file that calls `school::` must appear in `verify.RUNTIME`.
- The fraction word-form checker is in the proved tree. Keep it as one fixed convention. Changing its tables or grammar changes the translated function and the Lean proof.
- `quartiles` and the linear classifier are runtime code. Changing them does not change a theorem, but it does stale the record.
- Florida codes in Lean files appear in doc comments only. Do not edit Lean files unless needed.

## 2. Design

```
content DSL  ──►  resolved citations  ──►  framework catalogs (data)
math DSL     ──►  neutral math facts  ──►  engine checks and certificates
                                    ╲──►  reviewed audit data (tools/standard_audit)
```

Citations are not alignment claims. The audit decides whether content actually covers a standard.

### 2.1 Content syntax

Use one catalog citation shape and keep the free-text shape separate.

```toml
format_version = 2
langs = ["en", "es"]
grade = "8"

[cite]
"us-fl.best-math-2025" = ["MA.8.AR.2.2", "MA.K12.MTR.6.1"]
"us-ca.ccssm-2013" = ["8.EE.C.7"]

[[standard]]
from = "District mathematics curriculum"
text = "Represent and explain an inequality solution."

[[problem]]
id = "p1"
# text, answer, figure, hints ...

[problem.math]
operation = "isolate"
statement = "x + 2 = 5"
```

Rules:

- `[cite]` is keyed by framework id. Values are lists of opaque codes. The catalog record says whether a code is a standard, an access point, or a practice.
- Framework ids include the edition: `us-fl.best-math-2025`, `us-ca.ccssm-2013`. Old editions stay installed under their own ids, so old cites do not silently change. The actual ids and editions are open decisions.
- `[[standard]]` is the only teacher-supplied shape. Keep `from` and `text` required and `code` optional. Keep the existing length and count limits on free-text standards. Catalog citations are not capped at six.
- Chapters use the same `[cite]` shape.
- A plan needs at least one cited content standard or access point, or one free-text standard. A plan that cites only practices still needs one of those. A pack may cite none.
- `format_version` is checked first. v2 adds `[cite]`. As built in Phase 3, a pack or a plan that does not say `format_version = 2` is refused, and so is version 1, with what to write instead; `benchmarks`, `practices`, a chapter's `benchmarks` and `math.benchmark` are each refused by name. An items file cites nothing and may leave the version out.
- `problem.math` has no `benchmark` field in v2. Generated lessons take math settings only: `operation`, `statement`, `variable`, `domain`, `prompt`, `graph`, `steps`.
- `grade` stays neutral content metadata. Each catalog entry lists simple `levels` tokens. A check runs only when at least one cited framework supplies levels. Require one cited content standard or access point to match; practices do not count. Skip the check where the framework declares no levels. Keep the PK exemption for v1 files.

### 2.2 Framework catalogs

One JSON file per framework edition: `reference/standards/<framework-id>.json`.

```json
{
  "schema_version": 1,
  "id": "us-ca.ccssm-2013",
  "name": "California Common Core State Standards for Mathematics",
  "short_name": "California CCSS",
  "headings": {
    "standards": { "en": "California Common Core standards" },
    "practices": { "en": "Standards for Mathematical Practice" }
  },
  "source": {
    "document": "...",
    "url": "...",
    "retrieved": "2026-12-18"
  },
  "entries": [
    {
      "code": "8.EE.C.7",
      "kind": "standard",
      "text": "Solve linear equations in one variable.",
      "levels": ["8"],
      "domain": "Expressions and Equations",
      "cluster": "Analyze and solve linear equations and pairs of simultaneous linear equations."
    }
  ]
}
```

Rules:

- Catalog data is source metadata only. Do not put capabilities, review status, or alignment requirements in catalogs.
- `kind` is `standard`, `access_point`, or `practice`.
- `text` carries the standard's wording: official text where licensing allows, otherwise the project's wording. Label the source and terms in `source`. Optional fields such as `domain`, `cluster`, `category`, `course`, `courses`, `footnote`, `modeling`, `adopted`, and `subchapter` preserve source metadata.
- `headings`, grade labels used by the page, and links come from the catalog. Fallback headings are `"Standards"` and `"Practices"`.
- Florida's Access Points and MTR practices live in the Florida catalog. Florida's four-year-old standards are a separate framework catalog.
- A missing catalog for a cited framework is an error. An unknown framework or code reports the installed ids or the known codes of that form.
- No inheritance, crosswalks, or aliases in the first schema. When a derived state framework has identical entries, copy them during catalog preparation. Add `same_as` relations only if data duplication becomes a problem.
- Platform limits: local files only, no network resolution.

### 2.3 Resolved citations and rendering

- Resolve citations once into records: framework id, code, kind, heading, summary, link, level applicability.
- Use `(framework id, code)` for links, chapter membership, book coverage, and print references.
- Render each cited framework under its own heading, grouped by framework. A per-page framework selector can wait until a real pack needs one.
- Snapshot the resolved presentation records into the artifact so pages render offline. The artifact carries `format_version`, kit version, and the resolved citation records. It does not carry alignment claims or tiers.
- `schema()` reports the installed framework ids and no longer lists Florida codes as the only valid math benchmarks.

### 2.4 Engine boundary

- Replace `Task::benchmark` with neutral math facts and a small internal `Family` type. Replace every string comparison against `MA.*` with structural predicates.
- Compute facts from the original statement and its exact outcome. Do not let a proposed derivation route change classification.
- Admission depends on mathematical support. A one-step equation works with no citation. A generated lesson with a different framework's code gets the same math as one with a Florida code.
- Keep `/problem.math` settings explicit: `prompt`, `graph`, `steps`. Graph requirements for a benchmark are a reviewed audit check on example lessons, not an engine gate. A lesson with `graph = false` still computes; only the audit can decide it does not satisfy a standard that requires a graph.
- Keep the JSON engine payload free of citations. In Phase 1 Python projects Florida catalog citations into legacy `benchmarks` only because the current engine still reads it. In Phase 2 that projection disappears.
- Certificates compare semantic math fields. Remove the standard code from the derivation identity and certificate comparison. Accept old certificates explicitly or refuse them explicitly.
- Preserve replay rules: cancellation to all or no solutions, swapped sides, endpoint direction and closure, exact roots, and generated-field integrity.
- Keep `quartiles` and fraction word form as they are. Add no convention syntax until a second value is needed. Record the current behavior in the docs.
- Keep `school/` and Lean untouched in the standards work unless a proven math function itself must change.

### 2.5 Audit layer

- `tools/standard_audit/frameworks/us-fl.best-math-2025.review.json`, `capabilities.tsv`, and `capability_routes.tsv` remain the authority for reviewed Florida coverage.
- Do not add `[[align]]`, alignment scopes, evidence tiers, or rule inheritance to the content DSL. An explicit alignment assertion can be added later if build-time enforcement becomes a product requirement.
- A citation never asserts coverage. The audit keeps deciding whether a reviewed example or fixture satisfies a benchmark.
- When California and Massachusetts need reviewed coverage, add their rules to the audit as data. Start with citation support only.
- Keep Florida audit counts and tests reproducible. Existing rejection tests that pin engine-level benchmark rules change with the intended behavior: remove or reclassify them in Phase 2.

### 2.6 Schema authority, versions, and diagnostics

- **Two contracts, two authorities.** Python validates authored TOML. Rust validates the JSON payload it receives from Python. Rust TOML entry points (`check_pack_toml`, `check_plan_toml`) stay v1-only until the engine cycle updates or retires them.
- Do not generate Rust types from a schema. Generate nothing for the proof-fingerprinted crates.
- `--schema` stays derived from the Python validator constants. Add `format_version`, installed framework ids, and catalog schema fields to it. Keep the existing cross-language tests for shared lists such as `show_as`, forms, and check names.
- Version policy: additive fields and new helpers do not break existing files. Removing or renaming a field, making validation stricter, or changing a default requires a new `format_version`. Catalog files carry their own `schema_version`.
- Version dispatch happens immediately after TOML parsing, before any other validation. An unknown higher version reports the highest version the kit reads, and no other errors.
- Diagnostics stay short and actionable. Prefix existing messages with a field path where practical, such as `problem[p3].hints.en`. Collect independent errors in a file when it is cheap. Do not build a source-span parser or an error-code system in this work. `tomllib` has no node spans.
- Severity: `error` and `warning`. A `look` is a separate finding for teacher review, not a severity.
- v1 files produce no deprecation warnings. v2 files warn once per legacy field or section. Tell authors that an unknown field may come from a newer kit.

## 3. What is deliberately deferred

| Item | Why it waits | Trigger to add it |
|---|---|---|
| `[[align]]` assertions and scopes | Citations can stay bibliographic; audit checks coverage | Build-time enforcement becomes a product requirement |
| Reviewed rule files, digests, inheritance, crosswalks | Only Florida has reviewed rules | California or Massachusetts gets reviewed examples |
| Convention settings | Current behavior is single-valued; box-plot validation accepts both quartile methods | A second convention is actually needed |
| Public facts JSON and `facts_version` | Internal `Family`/facts enum is enough for lessons and certificates | An external consumer needs stable facts |
| `same_as` relations and catalog aliases | Copy entries during catalog preparation | Duplication or code spelling errors become common |
| Error codes, source spans, full diagnostic collection | Field paths and current messages cover most author errors | Tooling or editor integration needs machine-readable diagnostics |
| Universal schema generation | Two contracts have two authorities, and generators stale the proof | Manual parity becomes error-prone |
| Per-page framework selection | Grouping by framework works for most packs | A pack cites frameworks the teacher does not want in one options |

## 4. Work order

Precondition for Phase 2: Phase 1 is committed at `920064b`, the tracked worktree is clean, `python3 tools/check.py` passes, and the Lean proof record is fresh. The JavaScript-to-DSL cutover finished and passed `python3 tools/check.py --release` at `42cfdb3`.

### Phase 1 — Catalogs and citations (Python and data only) — done at `920064b`

1. Add catalog loader and schema, with fail-closed missing-catalog errors. Convert Florida data into `us-fl.best-math-2025` and add the four-year-old catalog as `us-fl.early-learning-math-2017` separately.
2. Add `format_version`, `[cite]`, and legacy field warnings. Build the canonical resolved model and keep the existing legacy fields as temporary input.
3. Move headings, labels, and link generation to resolved catalog records. Key links by `(framework id, code)`. Keep chapter and book coverage on the same identity.
4. Use the prepared California, Massachusetts, and Texas catalogs. Copy entries during catalog preparation; add no runtime inheritance. Omit a standalone Common Core base catalog until a pack cites CCSS directly.
5. Update `lookup.py` to accept `--framework` and read catalogs. Update bundled catalog packaging in `tools/sync_skills.py` in the same step that makes skills accept the new syntax.
6. Keep the Rust engine payload unchanged in this phase by projecting cited Florida codes into legacy `benchmarks`.
7. Update `reference/pack-format.md`, `reference/from-a-standard.md`, and skills.

Done when:

- Existing Florida packs and plans build unchanged, with catalog-sourced headings and links.
- A pack citing only a California code validates and builds, with no Florida fields.
- A missing, unknown, or wrong-edition catalog fails with one clear error.
- Catalog headings render in English and Spanish.
- Florida sample page content and answers match the previous build.
- Docs and skills show v2 syntax with no `benchmarks` or `practices`.

### Phase 2 — Engine cycle (Rust and proof, one batch) — done

1. Replace the Florida classifier with neutral math facts and `Family`. Make admission depend on math support and fix one-step equations. Remove standard-code wording and graph branches.
2. Stop passing citations or `benchmarks` to the engine. Remove `math.benchmark` gating from the schema.
3. Change certificate comparison to semantic fields. Remove standard codes from derivations.
4. Update or retire the Rust TOML entry points. If they remain, accept `format_version` and return the dialect message; otherwise document them as v1-only.
5. Match the Python→Rust payload schema to the new Rust types. No citation fields cross the boundary.
6. Batch every fingerprinted Rust change and run one `python3 tools/check.py --release`.

Done when:

- `x + 2 = 5` is admitted with no citation.
- The same math problem produces identical answers, hints, solutions, and certificates with no citation, a Florida citation, or a California citation.
- A valid two-step inequality with `graph = false` is computed and passes the math check. Only the audit rejects it for a graph-required benchmark.
- All tested fallback and replay behavior for all/no solutions, swapped sides, endpoint closure, and exact roots is preserved.
- The proof record is fresh and the call-site audit passes.

What Phase 2 chose:

- `linear::Family` in `math-engine-core` is `Alone`, `OneStep`, `TwoStep`, `Collect` (the unknown on both sides or repeated, with one operation at most) and `MultiStep`. It is read from the original statement and returned beside the derivation, never serialized. Only a `MultiStep` equation replays its cancellation to a numerical equality, as `MA.8.AR.2.1` did.
- A generated linear lesson is refused only for its math: no step to teach (the unknown alone, or cancelling at once), a story or words prompt on a family that collects terms, a story on an inequality, a graph of an equation, or a domain, letter or language it cannot show. Newly admitted: one-step equations, two-step inequalities without a graph, any other pair of operations, and inequalities or single-operation equations that collect terms.
- The derivation is `input`, `variable`, `steps`, `answer`, `shade` and `outcome`; power facts are `input`, `variable`, `exponent`, `target` and `answer`. A certificate is that math alone: any other key, a `benchmark` among them, is refused (WASM `linear_problem`, `math_engine.mjs verify-roots`). Phase 2 still accepted a `benchmark` key an older kit wrote; the cleanup after Phase 3 refuses it.
- The engine reads JSON alone, and no field that cites: `benchmarks`, `practices`, `standard`, `cite`, `format_version` and a lesson's `benchmark` are refused by name. Python sends none of them: `pack_file.for_engine` gives `--json` and the on-screen pack, and `_prepare_lessons` asks for lessons without them. The one JSON a page is both drawn and checked from keeps its `citations` and a pack's free-text `standard`, which WASM `check_pack_json` drops with the other runtime keys, so the text reaches serde unparsed and every integer stays exact. The worksheet audit reads a pack's codes from its file. The Phase 1 projection of version 2 Florida codes into `benchmarks` is gone.
- Phase 2 kept Rust TOML readers for format version 1 (`from_toml`: CLI `validate`, `pack` and `plan`, WASM `validate_pack_toml`, `check_pack_toml`, `check_plan_toml`) and read its citation fields as `IgnoredAny`. The cleanup after Phase 3 removed them with format version 1: the `toml` crate is now only a test dependency of `math-engine-schema`, and the CLI and `src/math_engine.mjs` take a pack's JSON from `src/pack_file.py --json`.
- The audit previously read which generated lessons were a benchmark's from `lesson` rules in `us-fl.best-math-2025.review.json` (applied by `standards.lesson_fits`). Step 4 of the legacy cleanup migrated all five standards (`MA.7.AR.2.1`–`MA.8.AR.2.3`) to ordinary worksheet packs verified through solver certificates in `example_report.mjs`, and removed the legacy lesson audit path; `tests/fixtures/ma7_linear.toml` and `tests/fixtures/ma8_ar2.toml` stay on disk as engine and page tests for `math = {operation = ...}`.

### Phase 3 — Cleanup and audit expansion

1. Migrate samples, fixtures, and bundled skills to `[cite]`. **Done.** All 17 sample packs and 2 sample plans are format version 2 (2026-12-19), and the pre-K sample cites Florida's early learning catalog (`V.D.1`–`V.D.3`). Every test fixture (328 files) is format version 2, with its codes in `[cite]` and the parsed data otherwise the same, and `tests/fixtures/format_v1/` is gone.
2. Remove legacy `benchmarks`, `practices`, and `math.benchmark`. **Done, as a clean break in format version 2** rather than a version 3: version 1 and a missing version are refused, and each legacy field is refused by name with how to cite it in `[cite]`. The warnings are gone. Florida's data lives in its catalogs alone: `reference/best-math.json`, `best-access.json`, `early-learning-math.json` and `tools/build_catalogs.py` are deleted. Florida's catalog lists its strands (`domains`) and standards (`clusters`), each with its page, and `tools/find_pages.py` and `tools/find_access_points.py` write into it. `best-alignment.json` and `best-topics.json` stay, keyed by Florida's codes.
3. Make the map, verification matrix, and audit tooling framework-aware where they are used. Keep Florida audit counts stable. **Done** (the verification matrix and classroom oracle were later removed on 2026-12-23 in favor of `tools/standard_audit/` and reviewed packs). `lookup.outline` lays out any catalog by level, domain and cluster (the catalog's own codes where it lists them, else numbered), and the map, the verification matrix and the audit read it. The standards map holds every installed framework and switches between them (`build_map.py --framework ID` builds one); a framework whose `text_on_pages` is false shows its codes and links only; Florida keeps its connections, lesson ideas, access points and practices. The verification matrix takes `--framework ID` (Florida's by default). Its cases and not-applicable cells are Florida's evidence, read for Florida's matrix alone, so another framework has rows and no cases yet, even one that shares a code with Florida; the worksheet audit likewise takes a pack as a benchmark's only where it cites that code of Florida's framework. The audit reads Florida's benchmarks from the catalog, with the same 635 rows, 298 reviewed K-8 rows, 278 links and 20 rubric-only rows.
4. Add California and Massachusetts reviewed rules only when reviewed examples exist.

Done beside Phase 3 (2026-12-19): page and plan headings no longer name Florida when a pack cites no Florida code ("Standards", "Thinking and reasoning practices"); a page's `<html lang>` is the language it opens in; `HS` is a high school grade like `912`; a pack in a language the kit does not read gives its `[number_words]` to its pages to print too; Texas' process standards are kind `practice` with their own heading; a stray or malformed `{}`, `{ }`, `{math}`, `{given.x}` or `{answer.N}` is refused where it would print as written, in packs, items and plans; independent errors (unknown fields, bad problems) are said together; a catalog jurisdiction may be any `CC` or `CC-SUB` code; and a made-up framework works with nothing but its catalog file and a line in `index.json`.

## 5. DSL design practices

Teacher Kit has two languages: the content DSL (TOML) and the check DSL (expressions in checks). Keep them named separately in code and docs. Apply these rules to both.

### 5.1 Invariants to keep

- **Content is declarative.** Packs carry data and text. Computation lives in checks and the placeholder grammar. Do not add general programming to the content DSL.
- **Checks run at build time only.** Teacher artifacts carry no math engine.
- **Values are exact.** Checks use exact rationals at any size. Keep the Python loader guard that refuses bare TOML numbers past `2^53−1` (write them in quotes).
- **Execution is bounded.** AST size, depth, step count, and call depth have caps. Keep bounds on every new construct.
- **Output is deterministic.** A future random helper must be seeded, bounded, and reproducible. Dates have no `now` and no time zone.
- **Localization is data.** Content is authored per language, number marks are declared, and UI words are supplied through `[words.<code>]` with a generic fallback.
- **Validation is closed.** Unknown fields, unknown codes, and unknown backslash escapes in check strings fail with a suggestion. A check string escapes only a backslash or a quote.
- **Text is text.** A key answer that reads as a number, such as `6/12`, needs `show_as = "text"`. An answer built only from values the pack wrote down is refused.
- **Errors explain the fix.** State where, what was found, what was expected, and what to write.

### 5.2 Rules for changes in this work

1. **One authority per contract.** Python owns authored TOML. Rust owns the validated JSON payload. Catalog schemas are independent. Do not add a third copy or a generator.
2. **One check language.** The cutover is complete (`42cfdb3`): checks use the math engine’s DSL only, and `checker = "js"` is refused. Do not add a second checker. Docs, schema, and errors name one checker.
3. **Version policy.** `format_version` is checked first. Additive changes are compatible. Removals, renames, stricter validation, changed defaults, and changed placeholder semantics need a new version. Keep legacy fields through a deprecation window.
4. **Naming.** One word for one concept. New fields use snake_case. Do not put jurisdiction names in core fields or enum values. Do not add an alias without a lowering and a deprecation plan. `show_as` and `response.kind` have distinct roles and stay as they are.
5. **Placeholders.** Define the grammar once: `{}`, `{given.name}`, `{kept.name}`, `{answer.N}`, `{answer.a}`. Validate every placeholder in every context that allows it and report its field path.
6. **Registry-driven vocabularies.** Pictures, frameworks, check helpers, and word keys stay in tables. A new framework needs one catalog file, not a code change.
7. **Escape hatches stay bounded.** `[layout].script` stays limited to book layout and documented as trusted author code. Do not extend it into a general hook.
8. **Resist over-generalizing.** Add syntax only after repeated authoring shows the need. Keep hand-written validation where a schema generator would be heavier or stale the proof.

### 5.3 Practices for later work

- Test the documented forms. Keep guide tests and sample checks on every gate.
- Keep a fixture for each `format_version` until that version is removed.
- Add negative tests and diagnostic snapshots for each validation rule.
- State the numeric model once per layer: exact values in checks, IEEE numbers on the page, and quoted numbers to protect exactness.
- Any generated text supports every declared language or refuses clearly with the supported list. Do not hardcode `en`/`es` in a validator that accepts other languages.

## 6. Compatibility and acceptance tests

Keep existing Florida tests as Florida regression tests unless the intended change requires reclassifying one. Known ones: `tests/test_linear_lesson.py` rejection of one-step lessons, and `tests/test_linear_lesson.py` / `web/test/linear_two_step.test.mjs` mandatory graph checks. Update them when Phase 2 lands.

Add these tests:

1. Two-step inequality with `graph = false` computes and emits a math result; only the audit rejects it for `MA.8.AR.2.2`.
2. One-step inequality is refused as `MA.8.AR.2.2` by the audit and accepted for `MA.7.AR.2.1` with either representation.
3. `x + 2 = 5` is admitted through the generated lesson with no citation.
4. Same problem with no citation, Florida citation, and California citation gives identical answers, generated text, and certificate math.
5. Same code string in two framework ids resolves to distinct headings, links, and chapter membership.
6. A v2 pack through Python and through every Rust TOML entry point returns either success or the explicit v1-only/dialect message. No silent field drop.
7. A higher `format_version` with other errors present yields exactly one diagnostic.
8. A v1 pack and its mechanical v2 translation yield identical engine payload math and page content.
9. Missing catalog, unknown framework, unknown code, and wrong edition each fail with one clear error.
10. More than six catalog citations validate.
11. Chapter coverage compares `(framework id, code)` pairs, and omission stays distinct from an empty list where the rules distinguish them.
12. Plans accept a practice citation only when a content standard or free-text standard is also present.
13. Bundled plugin copies include every installed catalog. A missing or corrupt catalog in an installed copy fails clearly.
14. Florida audit counts are unchanged after catalog adaptation.

## 7. Decisions for now

These are the defaults for Phase 1. Revisit them when a framework, source term, or packaging limit requires it.

1. **Framework ids:** `us-fl.best-math-2025`, `us-fl.early-learning-math-2017`, `us-ca.ccssm-2013`, `us-ma.frameworks-math-2017`, and `us-tx.teks-math-2025`. Omit a standalone Common Core base catalog until a pack cites CCSS directly; CA and MA carry their own completed entries.
2. **Official wording:** catalogs are reference data with source and licensing notes. Use citations and official wording with attribution, and do not claim ownership or alignment. For shipped plugin output, use codes, short summaries, and source links unless the source terms for CA or MA are confirmed for redistribution.
3. **Multi-framework printing:** group by framework in catalog order. No per-page selector for now.
4. **Legacy v2 fields:** accept with one warning per legacy field or section; remove them in v3.
5. **Catalog packaging:** ship the installed catalogs and schema in the plugin through `sync_skills.py`; about 1.3 MB fits the shared-copy layout.

## 8. Corrections recorded from earlier drafts

These were wrong or overstated in earlier versions of this brief. Keep them right:

- `MA.8.AR.2.2` is two-step inequalities with symbols and graph. One-step inequalities are `MA.7.AR.2.1` with symbols or graph.
- `graphable` is not a fact for an equation. Generated graphing currently covers inequality rays.
- The one-step admission failure applies to the generated `math.operation = "isolate"` lesson, not the check-language `isolate()` helper.
- The grade check runs only when a cited benchmark exists; Rust declares `Grade` but does not read it.
- `quartiles` changes computed answers, and the box-plot validator accepts either quartile method. Fraction word form is a proved checker in `school/`. Do not add a single convention setting until the whole path agrees.
- Missing catalog files currently skip validation. The new design fails closed.
- Python lowering to legacy `[[standard]]` is not sufficient: it loses identity, hits the six-entry limit, and bypasses direct Rust TOML consumers. Use a canonical resolved model and separate projections.
- The proof record fingerprints enumerated proof and runtime inputs, not every Rust file.
- “One benchmark per example pack” applies to ordinary reviewed worksheet fixtures. Generated lessons share multi-benchmark fixtures.
- `show_as` and `response.kind` have distinct roles. The implications are validated: a `response.kind` of `isolated`, `expanded` or `factored` needs `show_as = "math"`, without `within` (`pack_file._check_response`).
- `{math}` was a placeholder for the `evaluate` and `solve` statements, which are gone (2026-12-19): it is refused everywhere, as is `{ math }`.
- An evidence tier like `bound` belongs to the audit contract, not a citation. A citation never asserts coverage.
