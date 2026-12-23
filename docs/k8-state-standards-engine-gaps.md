# K-8 state standards: engine gaps to track

Status: active — engine primitives, additive Lean proofs, data-driven
framework-neutral standards evidence infrastructure (discovery manifests,
versioned task contracts, dual task+requirement bound attestations with
`ATTESTATION_SCHEMA_VERSION=2`, shared structured matrix semantics
`semantics.py`, uniform fail-closed AST/action/form production validators with
zero Florida exemption, separated `static_proofs` vs `exercised_proofs`, and
`graded` derived strictly from recorded positive and negative response checks),
and representative CA/MA/TX packs are landed; full per-standard catalog review
across CA, MA, and TX, actual human sign-off (`human_reviewed=0` across
all frameworks; Florida and Florida Early Learning carry empty v2 attestations
skeletons with `decisions: {}`, and the offline human sign-off tool
`tools/standard_audit/signoff.py` + `signoff_page.html` is landed with
`tests/signoffs.py` comparing live counts against the attestations files —
see `tools/standard_audit/README.md#human-sign-off` for what a signature means,
what gets published, withdrawal, and the freeze rule during signing), and
structured matrix cases for Florida (legacy free-text rows removed, `cases=0`,
`unverified=0`) remain open. Last reconciled against live outputs from
`tools/standard_audit/standards.py` (`checked_index`, `status_summary`) and
`tools/verification_matrix.py` (`build`, `case_failures`, `mismatches`) in both
`KIT_ANSWER_BOX=0` and `KIT_ANSWER_BOX=1` (152 Lean claims / 48 controls; 64/64
proved capabilities runtime-enforced, 0 standalone-only; 20 unproved
capabilities). A4 (`TX §111.39(c)(8)(A)`, narrowed execute + compare method
rubrics, stale attestations removed), A5 (`FL MA.912.DP.3.1`, labeled contextual
interpretation rubric), and Pi Geometry v4 (`FL MA.912.GR.1.1`, `.1.3`, `.1.4`,
`.1.5`, `coverage="partial"`, `rubric_only`, 0 proof credit, 0 human approval)
have landed alongside multi-action all-or-nothing finding binding and the 5
approved FL shared-task mapping removals (39 -> 34 multi-action tasks).

Related documents:

- `docs/standards-language-design.md` — standards catalogs, citations, and engine neutrality
- `docs/architecture-tiers.md` — Tier 1/2/3 ownership and WASM boundaries
- `reference/standards/README.md` — the state catalogs and their counts
- `docs/math-capabilities.md` — proof map and capability counts
- `docs/math-delegation/k8-pack-gaps.md` — Florida K-8 evidence, including reader-judged cases

## Scope

Catalogs installed in `reference/standards/` (verified directly against
`reference/standards/*.json`, `standards.checked_index`,
`standards.status_summary`, and `verification_matrix.build`):

| Framework | Edition | `text_on_pages` | Catalog composition | Matrix rows | Current status note |
| --- | --- | --- | --- | --- | --- |
| `us-fl.best-math-2025` | `2025` | `true` | 1,126 citable (635 benchmarks: 298 K-8 + 337 HS; 484 access points; 7 MTR practices) | 635 | All 635 routed/supported: 454 reviewed/demonstrated (298 K-8 + 156 HS; `problem_form_verified=454`, 0 diagnostics) + 181 HS planning-only (`unreviewed=181`); JSON review + empty v2 attestations (`automated_reviewed=0`, `human_reviewed=0`) |
| `us-fl.early-learning-math-2017` | `2017` | `true` | 23 citable Pre-K standards (4yo to K) | 23 | 23 routed (20 supported); all 23 reviewed/demonstrated as `rubric_only` (92 open tasks, `problem_form_verified=23`, 0 proof-linked/executed/graded, `human_reviewed=0`) |
| `us-ca.ccssm-2013` | `2013` | `false` | 507 citable (498 standards: 289 single-grade K-8 + 124 spanning 7-12/8-12 + 85 HS; 9 practices `MP.1`–`MP.8`, `MP.3.1`) | 498 | 23 routed (20 supported); 13 reviewed/demonstrated (`automated_reviewed=13`, `human_reviewed=0`; 58/58 curated automated findings backed by `curation.json`) + 1 quarantined (`7.SP.2`) |
| `us-ma.frameworks-math-2017` | `2017` | `false` | 823 citable (815 standards: 13 Pre-K + 330 K-8 + 472 HS course; 8 practices `MP.1`–`MP.8`) | 815 | 23 routed (19 supported); 10 reviewed/demonstrated (`automated_reviewed=10`, `human_reviewed=0`; 37/37 curated automated findings, 0 missing) |
| `us-tx.teks-math-2025` | `2025` | `true` | 1,096 citable (949 standards: 386 K-8 core + 177 2025 MS Adv Math + 386 HS; 147 practices: 84 K-8 incl. 62 PFL entries across K-8/money management + 63 HS) | 949 | 27 routed (22 supported); 18 reviewed/demonstrated (`automated_reviewed=18`, `human_reviewed=0`; 78/78 curated automated findings, 0 missing) |

Note: Representative reviewed packs and matrix cases verify engine paths and
evidence plumbing, NOT full-catalog completion. Unreviewed standards stay
explicitly classified as `unreviewed`, planning-only records earn zero
demonstrated/executed/graded/proof-linked credit, and quarantined records earn
zero demonstrated/executed/graded/proof-linked/reviewed credit.

### Live evidence metrics (all 5 frameworks)

Exact outputs from `standards.status_summary(standards.checked_index(framework=...))`:

| Metric | `us-fl.best-math-2025` | `us-fl.early-learning-math-2017` | `us-ca.ccssm-2013` | `us-ma.frameworks-math-2017` | `us-tx.teks-math-2025` |
| --- | ---: | ---: | ---: | ---: | ---: |
| `citable` | 1,126 | 23 | 507 | 823 | 1,096 |
| `entries` (audited rows) | 635 | 23 | 507 | 823 | 1,096 |
| `standards` | 635 | 23 | 498 | 815 | 949 |
| `practices` | 0 | 0 | 9 | 8 | 147 |
| `routed` | 635 | 23 | 23 | 23 | 27 |
| `unrouted` | 0 | 0 | 484 | 800 | 1,069 |
| `supported` | 635 | 20 | 20 | 19 | 22 |
| `planned` | 181 | 0 | 0 | 0 | 0 |
| `quarantined` | 0 | 0 | 1 | 0 | 0 |
| `reviewed` | 454 | 23 | 13 | 10 | 18 |
| `unreviewed` | 181 | 0 | 494 | 813 | 1,078 |
| `demonstrated` | 454 | 23 | 13 | 10 | 18 |
| `partial` | 309 | 0 | 12 | 8 | 15 |
| `executed` | 394 | 0 | 12 | 8 | 15 |
| `graded` (`KIT_ANSWER_BOX=0`) | 0 | 0 | 0 | 0 | 0 |
| `graded` (`KIT_ANSWER_BOX=1`) | 394 | 0 | 12 | 8 | 15 |
| `proof_linked` (`exercised_proofs`) | 394 | 0 | 12 | 7 | 13 |
| `checked_unproved` | 0 | 0 | 0 | 1 | 2 |
| `rubric_only` | 60 | 23 | 1 | 2 | 3 |
| `rubric_defined` | 362 | 23 | 12 | 7 | 17 |
| `automated_reviewed` (finding recorded, quotes match, pending human) | 0 | 0 | 13 | 10 | 18 |
| `pending_human_review` (demonstrated awaiting human) | 454 | 23 | 13 | 10 | 18 |
| `human_reviewed` (verified human attestations) | 0 | 0 | 0 | 0 | 0 |
| `stale_reviews` | 0 | 0 | 0 | 0 | 0 |
| `problem_form_verified` (of `demonstrated`) | 454 | 23 | 13 | 10 | 18 |
| `requested_form_verified` (`box=0` / `box=1`) | 0 / 69 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| `form_verified` (`box=0` / `box=1`) | 0 / 69 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |

`rubric_defined` tracks rubric presence only (NOT human sign-off). BOTH `automated_reviewed` and `human_reviewed` require
`contract.REQUIRED_VERIFIED_ASPECTS` (`prompt_matches_action`,
`form_matches_prompt`, plus `rubric_criteria` on open tasks), structured
per-task `finding` record(s) bound 1-to-1 to the task's mapped actions (`action`,
`prompt_quote` verified against the task prompt, `rubric_quote` on open tasks,
`verdict="match"`, no `mismatch`), and an evidence source (`evidence_source`
or `provenance`). Single-action tasks accept `finding` as one object (or a
1-element list); multi-action tasks require `finding` to be a list with
exactly one matching finding per mapped action (all-or-nothing: duplicates,
missing slots, and unmapped actions stay `pending` with a concise reason in
`attestation_detail`/`pending_reasons`). Unmapped open matrix rows fail closed to
`pending` with reason `"no mapped actions to bind finding"`;
semantics-mapped matrix rows bind to `semantics.action`. Quote-matching limits: checks match
whitespace/case-normalized pack text with `{given.*}` substituted; they do not
prove human judgment or match rendered `{kept.*}` values or typeset Unicode
math (such as `n²` for `\(n^2\)`). `human_reviewed` additionally requires
`reviewer_kind="human"`, `decision="approved"`, an explicitly registered
reviewer name in top-level `"reviewers"` (blocking machine/AI/gate/test-runner
IDs), a valid `reviewed_at` date, and binding to BOTH exact task `content_hash`
AND exact catalog/review `requirement_hash`.
All 173 CA/MA/TX automated records (`58` CA, `37` MA, `78` TX; backed by
`tools/standard_audit/frameworks/curation.json`) carry per-task `finding` and
`evidence_source` entries: **173** automated `match` (`CA 58/58` -> `13/13`
codes, `MA 37/37` -> `10/10` codes, `TX 78/78` -> `18/18` codes), **0**
mismatch pending, **0** missing live tasks, `human_reviewed=0`, and
`stale_reviews=0` across all 5 frameworks. `graded` is derived strictly from recorded positive
(`answer` + `also` accepted) and non-empty negative (`traps`/`avoid` refused,
plus wrong-form exclusion when requested) response checks for every credited
task — never from `executed and answer_box` — so all `394` executed FL
worksheet packs (`277` K-8 + `117` HS, including the 5 migrated linear/roots
packs `MA.7.AR.2.1`–`MA.8.AR.2.3`) report `graded=True` when
`KIT_ANSWER_BOX=1` and `graded=False` when `KIT_ANSWER_BOX=0`.
`us-fl.best-math-2025` uses `us-fl.best-math-2025.review.json` with an empty
v2 `us-fl.best-math-2025.attestations.json` skeleton (`decisions: {}`; zero
fabricated automated or human reviews). CA `4.MD.3` `missing-width` and MA `4.MD.A.3`
`rect-missing-width` are open teacher-rubric tasks with no equation giveaway
and no generic multiplication or tautological `polygon.area` proof credit,
guarded in production by mandatory `action_specs` (A1), restricted
`validate_units` 1D-vs-2D exemptions, and tautological sentinel-branch `IfExpr`
detection (A2).

Exact outputs from `verification_matrix.build(framework=...)` (identical counts
in both `KIT_ANSWER_BOX=0` and `KIT_ANSWER_BOX=1`):

| Matrix metric | `us-fl.best-math-2025` | `us-fl.early-learning-math-2017` | `us-ca.ccssm-2013` | `us-ma.frameworks-math-2017` | `us-tx.teks-math-2025` |
| --- | ---: | ---: | ---: | ---: | ---: |
| `rows` | 635 | 23 | 498 | 815 | 949 |
| `cases` | 0 | 0 | 47 | 29 | 50 |
| `alignmentSummary.aligned` | 0 | 0 | 37 | 24 | 33 |
| `alignmentSummary.structured` | 0 | 0 | 37 | 24 | 33 |
| `alignmentSummary.human_reviewed` | 0 | 0 | 0 | 0 | 0 |
| `alignmentSummary.rubric` | 0 | 0 | 10 | 5 | 17 |
| `alignmentSummary.unverified` | 0 | 0 | 0 | 0 | 0 |
| `alignmentSummary.failed` | 0 | 0 | 0 | 0 | 0 |
| `controls` | 199 | 199 | 199 | 199 | 199 |
| `notApplicable` (`na` records) | 0 | 0 | 2 | 2 | 2 |
| `case_failures` (`box=0` / `box=1`) | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| `mismatches` (`box=0` / `box=1`) | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |

### Generalized evidence architecture

The standards audit pipeline is now data-driven and framework-neutral:

- **Data-driven discovery (`tools/standard_audit/discovery.py` + `tools/standard_audit/frameworks/*.manifest.json`):**
  Resolves routes, review JSON, attestations, packs, verification matrices, and
  applicability files purely from manifests and catalog IDs (including
  collision-safe path resolution and `KIT_DATA_ROOT` isolation). Florida's legacy
  layout is expressed via `us-fl.best-math-2025.manifest.json`, and
  `us-fl.early-learning-math-2017` now carries a manifest, routes, and 23
  landed `rubric_only` packs (92 open tasks, 0 proof/automated/human credit;
  zero-manifest discovery remains supported).
- **Structured task contract & dual-bound attestations (`tools/standard_audit/contract.py` + `*.attestations.json`):**
  Contract version 2 strictly separates (1) catalog requirements
  (`CatalogRequirement`), (2) authored tasks (`AuthoredTask`), and
  (3) independent evidence derived from loaded tasks, executed Rust reports,
  mechanical validators, and reviewer attestations (`ATTESTATION_SCHEMA_VERSION=2`)
  bound to BOTH exact semantic `content_hash` AND exact catalog/review
  `requirement_hash` (so edits to either the task OR the catalog/review/route
  invalidate prior sign-off). Automated records (`reviewer_kind="automated"`)
  and pending records (`decision="pending_human"`) are explicitly distinguished
  from verified human sign-off (`reviewer_kind="human"`, `decision="approved"`),
  and generated/bot/audit/AI/self claims of human approval are refused.
  `rubric_defined` never counts as completed human review;
  `evidence_kind="quarantined"` is fail-closed and cannot bind capabilities or
  claim demonstrated/reviewed credit.
- **Shared structured matrix semantics & reusable production validators (`semantics.py`, `dsl_ast.py`, `actions.py`, `validators.py`):**
  - `tools/standard_audit/semantics.py` connects the student-visible prompt
    (across `en`, `es`, `fr` with arbitrary names/numbers/codes), literal
    operands, live DSL AST (accepting canonical helpers and mathematically
    equivalent ASTs without evaluating math in Python), mathematical action,
    form, and standard. Free text without structured semantics or verified
    human review never earns automatic alignment credit (`alignment="unverified"`
    on unreviewed rows; hard failure on reviewed rows with `action_specs`).
  - `tools/standard_audit/dsl_ast.py` parses Teacher Kit's DSL grammar into an
    explicit AST with backward dataflow from returned expressions and live
    `keep(...)` bindings (zero mathematical evaluation in Python).
  - `tools/standard_audit/actions.py` maintains the canonical mathematical
    action registry, derives actions directly from live DSL ASTs and executed
    Rust reports, maps proved solver-certificate paths (`SOLVER_PATHS`) for
    `isolate(...)` and `power_roots(...)` pack checks, and builds
    `CHECKER_TO_CLAIMS` directly from `rust_proof.verify.CLAIMS`.
  - `tools/standard_audit/validators.py` runs shared, framework-neutral guards
    (catalog headers, dead/disguised unused computations, prompt↔operand
    grounding, task form structure identically enforced for every framework
    with zero Florida exemption, units, geometry, and attestations) across
    packs, matrix rows, and exports.
- **Separated `static_proofs` vs `exercised_proofs` & recorded `graded`:**
  `capabilities.py` attaches `static_proofs` (Lean claims implied by a row's
  static capability dependencies), while `examples.py` and `standards.py`
  populate `exercised_proofs` exclusively from Lean claims actually executed in
  live Rust engine reports (including solver-certificate paths from `isolate`
  and `power_roots` calls whose statement is printed and live, excluding
  unexecuted negative claims). `proof_linked`
  counts only standards with non-empty `exercised_proofs`. `graded` counts only
  standards whose credited tasks all have recorded passing positive checks AND
  recorded passing non-empty negative checks.

### Florida (`us-fl.best-math-2025`) evidence-path inventory

- **635 benchmarks total** (`1,126` citable entries including `484` access
  points and `7` MTR practices):
  - **454 demonstrated (`298` K-8 + `156` HS):**
    - **394 proof-linked worksheet packs** (`evidence_kind="proof_linked"`,
      `277` K-8 + `117` HS; all `394` `graded=True` when `KIT_ANSWER_BOX=1` via
      recorded positive + negative `responses.tsv` checks; `0` legacy generated
      lessons remain in the audit after migrating `MA.7.AR.2.1`–`MA.8.AR.2.3`
      to worksheet packs backed by solver certificates from
      `example_report.mjs`).
    - **60 rubric-only worksheet packs** (`evidence_kind="rubric_only"`: `21`
      K-8 + `39` HS — `MA.912.GR.2.5`, `MA.912.GR.1.1`, `MA.912.GR.1.3`,
      `MA.912.GR.1.4`, and `MA.912.GR.1.5` marked `coverage="partial"`, and
      `MA.912.F.2.1`, `.2.2`, `.2.4`, `.2.5`, `MA.912.F.3.1`-`.3.5`,
      `MA.912.T.2.1`-`.2.5`, `MA.912.T.3.1`-`.3.3` and `MA.912.T.4.1`-`.4.7`,
      `MA.912.FL.2.1`-`.2.3`,
      `MA.912.FL.3.4`, `.3.5`, `.3.9`, `.3.10`, `.3.12`,
      `MA.912.FL.4.4`, `MA.912.FL.4.5` marked
      `coverage="rubric_only"`, all with 0 automatic proof credit and 0 human approval):
      `MA.K.M.1.1`, `MA.K.M.1.3`, `MA.K.GR.1.3`, `MA.K.GR.1.5`, `MA.1.GR.1.2`,
      `MA.2.DP.1.1`, `MA.3.GR.1.3`, `MA.4.NSO.1.1`, `MA.5.AR.2.1`,
      `MA.5.AR.3.2`, `MA.5.GR.4.1`, `MA.5.GR.4.2`, `MA.6.AR.1.2`, `MA.6.DP.1.1`,
      `MA.6.DP.1.3`, `MA.7.AR.4.3`, `MA.7.GR.2.1`, `MA.7.GR.2.2`,
      `MA.8.AR.3.4`, `MA.8.DP.1.1`, `MA.8.DP.1.3`, `MA.912.GR.2.5`,
      `MA.912.GR.1.1`, `MA.912.GR.1.3`, `MA.912.GR.1.4`, `MA.912.GR.1.5`,
      `MA.912.F.2.1`, `MA.912.F.2.2`, `MA.912.F.2.4`, `MA.912.F.2.5`,
      `MA.912.F.3.1`, `MA.912.F.3.2`, `MA.912.F.3.3`, `MA.912.F.3.4`, `MA.912.F.3.5`,
      `MA.912.T.2.1`, `MA.912.T.2.2`, `MA.912.T.2.3`, `MA.912.T.2.4`, `MA.912.T.2.5`,
      `MA.912.T.3.1`, `MA.912.T.3.2`, `MA.912.T.3.3`, `MA.912.T.4.1`, `MA.912.T.4.2`,
      `MA.912.T.4.3`, `MA.912.T.4.4`, `MA.912.T.4.5`, `MA.912.T.4.6`, `MA.912.T.4.7`,
      `MA.912.FL.2.1`, `MA.912.FL.2.2`, `MA.912.FL.2.3`,
      `MA.912.FL.3.4`, `MA.912.FL.3.5`, `MA.912.FL.3.9`, `MA.912.FL.3.10`,
      `MA.912.FL.3.12`,
      `MA.912.FL.4.4`, `MA.912.FL.4.5`.
  - **181 high school planning-only records** (`evidence_kind="planning"`):
    routed and supported for planning only (`reviewed=False`, `unreviewed=181`);
    zero demonstrated, executed, graded, or proof-linked credit.
- **Matrix breakdown:** `0` cases across `635` rows (63 legacy free-text
  top-level `tests/verification/*.tsv` files and 8 `tests/applicability/*.tsv`
  files removed; `199` shared controls, `0` N/A records, `0` case failures, `0` mismatches in both `box=0` and
  `box=1`; `alignmentSummary`: `aligned=0`, `structured=0`, `human_reviewed=0`,
  `rubric=0`, `unverified=0`, `failed=0`):
  - `direct`: 0 cases (0 pass, 0 failed, 0 review, 635 untested, 0 na)
  - `missing`: 0 cases (0 pass, 0 failed, 0 review, 635 untested, 0 na)
  - `backwards`: 0 cases (0 pass, 0 failed, 0 review, 635 untested, 0 na)
  - `compare`: 0 cases (0 pass, 0 failed, 0 review, 635 untested, 0 na)
  - `mistake`: 0 cases (0 pass, 0 failed, 0 review, 635 untested, 0 na)
  - `always`: 0 cases (0 pass, 0 failed, 0 review, 635 untested, 0 na)
  - `cases`: 0 cases (0 pass, 0 failed, 0 review, 635 untested, 0 na)
  - `most`: 0 cases (0 pass, 0 failed, 0 review, 635 untested, 0 na)
  - `pattern`: 0 cases (0 pass, 0 failed, 0 review, 635 untested, 0 na)
- **Human attestation status:** `human_reviewed=0`, `automated_reviewed=0`,
  `pending_human_review=454`, `stale_reviews=0` (`us-fl.best-math-2025` carries
  an empty v2 `attestations.json` skeleton; `rubric_defined=362` reflects defined rubrics only).
- **Pack form verification (uniform fail-closed rules, zero Florida
  exemption):** **`454` of `454` demonstrated records (`298` K-8 + `156` HS) are
  `problem_form_verified=True` (`0` `form_diagnostics`)** under the exact same
  strict `validate_problem_form` rules enforced on CA, MA, and TX
  (`requested_form_verified=69` / `form_verified=69` in `KIT_ANSWER_BOX=1`, `0`
  in `KIT_ANSWER_BOX=0`). All 112 previously
  recorded diagnostics across 96 legacy K-8 packs were audited and resolved:
  40 were validator blind spots fixed cleanly in `dsl_ast.py`/`validators.py`
  (LaTeX fraction/exponent normalization, `Ratio.simplest()`, `solve_linear`,
  `unit_rate`, algebraic unknown equations, smaller-to-larger unit scaling, and
  concrete error phrasing), and 72 were genuine pack errors across 65 packs
  repaired individually (12 authentic `compare`/`missing`/`backwards` rewrites
  plus 2 authoring bug fixes with updated `responses.tsv`, 7 non-direct form
  corrections, and 46 packs verified to retain `>= 3` distinct forms with
  cleaned prompt wordings).

## Gap register

| ID | Priority | Area | Affects | Status |
| --- | --- | --- | --- | --- |
| K8-01 | Blocker | Standards citations, grades, labels, and generated lessons | CA, MA, TX | Closed |
| K8-02 | High | Texas personal financial literacy | TX | Partial: simple/compound interest proved & runtime-enforced, register balance & qualitative rubric landed; loans/savings/budgets & full TX review open |
| K8-03 | High | Statistics spread, quartiles, and proofs | CA, MA, TX | Partial: MAD & exclusive/inclusive quartiles proved (`check_mad`, `check_quartiles`) and pack-level `quartiles` recorded in HTML; mode/outlier/whisker proofs & full review open |
| K8-04 | High | Random sampling and simulation | CA, MA, TX | Partial: deterministic SplitMix64 `sample`/`simulate` with native/WASM bit parity + proved `sample_inference` landed; PRNG distribution tested (not Lean-proved), full review open |
| K8-05 | High | Curved measurement and surface areas | CA, MA, TX | Partial: exact-π circle & cylinder/cone/sphere volume/SA helpers + Lean proofs (`check_circle_measure`, `check_cylinder_measure`, `check_cone_volume_pi`, `check_sphere_measure`) & rendered solid figures landed; general prism/pyramid/net SA helpers open |
| K8-06 | High | Grade-8 advanced algebra and generated lessons | TX (2025 courses); part of CA/MA | Partial: TX 2025 `§111.31(d)` routes & representative packs verified, `isolate`/`power_roots` lessons verified citation-neutral; new generated-lesson templates & `nonlinear`/`transform.function`/`compose`/`.r()` proofs open |
| K8-07 | Medium | Practices, process standards, and Pre-K rubric path | CA, MA, TX | Partial: audited `rubric_only` evidence path enforced fail-closed (`linked=[]`, `examples={}`, observable `look_for`) with CA/MA/TX practice, Pre-K, and qualitative packs; remaining entries await review |
| K8-08 | Medium | Two-way tables, scatter plots, correlation, compound events | CA, MA, TX | Partial: `TwoWay` helper + proved `check_two_way_cell` & degenerate guards, scatter `plane` + `Data.line()`/`.r()`, and compound-event packs landed; `.r()` & general sample-space proofs open |
| K8-09 | Blocker for coverage claims | CA/MA/TX routes and reviewed evidence | CA, MA, TX | Partial: framework-neutral evidence, matrix, map, and export pipeline landed & tested (FL baseline preserved); full per-standard CA/MA/TX catalog review remains open |
| K8-10 | Medium | Unproved K-8-relevant capabilities | TX, CA, MA | Partial: `finance` promoted to runtime-enforced (**64/64 proved capabilities live**, 0 standalone-only; 152 Lean claims / 48 controls); 20 unproved capabilities remain explicitly unproved |

### K8-01. Standards citations, grades, labels, and generated lessons

**Status: closed.** Phase 1 (`920064b`) added the catalog loader, `[cite]` by
framework and code, resolved citation records, `levels`/`course` checks, and
catalog headings and links. Phase 2 (`e628e19`) made generated lessons the same
for any standard or none: citations live in `[cite]` and never reach the engine,
and `math.benchmark` is refused. Phase 3 wrote every sample in format version 2. Verified by
`tests/test_standards_catalogs.py` and `tests/test_k8_capabilities.py`.

### K8-02. Texas personal financial literacy

**Status: partial (core engine primitives proved & runtime-enforced; broader
finance helpers & full TX catalog review open).**

**Landed:**

- `rust/crates/math-engine-core/src/stats.rs`: `simple_interest`,
  `compound_interest` (backed by Lean-proved `school::series::check_simple_interest`
  and `check_compound_interest`), and `register_balance`.
- `rust/crates/math-engine-dsl/src/{builtins,eval}.rs` and `src/pack_file.py`:
  DSL helpers `simple_interest(p, r, t)`, `compound_interest(p, r, t)` /
  `compound_interest(p, r, n, t)`, and `register_balance(opening, txs)` (pairable
  with `money(...)` for proved `check_money_cents`).
- `tools/standard_audit/capabilities.py`: `finance` promoted out of
  `STANDALONE_LIBRARY` (now empty: **64/64 proved capabilities are
  runtime-enforced**).
- Representative TX packs & evidence:
  `tests/fixtures/frameworks/tx/tx_111_27_b_13_E.toml` (simple & compound
  interest), `tests/fixtures/frameworks/tx/tx_111_26_b_14_C.toml` (check
  register), `tests/fixtures/frameworks/tx/tx_111_28_b_12_E.toml` (qualitative
  payment methods rubric-only), `tests/verification/tx/k8.tsv`, and
  `tests/test_k8_capabilities.py`.

**Remaining limits:**

- No dedicated helper or Lean proof yet for loan amortization / total credit
  repayment (`§111.28(b)(12)(A)–(B)`), periodic savings plans
  (`§111.28(b)(12)(G)`), or structured budget/net-worth statements
  (`§111.27(b)(13)(B)–(C)`).
- Only representative TX financial standards are reviewed; the remaining TX
  personal-financial-literacy entries remain `unreviewed`.

### K8-03. Statistics spread, quartiles, and proofs

**Status: partial (MAD and explicit exclusive/inclusive quartiles proved and
recorded in HTML; mode/outlier/whisker proofs open).**

**Landed:**

- `rust/crates/math-engine-core/src/school/stats.rs` & `rust/crates/math-engine-core/src/stats.rs`:
  additive Lean-proved checkers `check_mad` and `check_quartiles` (supporting
  both exclusive and inclusive halves), wired into `stats::mad` and
  `stats::quartiles_with_mode`.
- `tools/standard_audit/rust_proof/{Stats,Claims,Challenge,Proved}.lean` &
  `verify.py`: Lean claims 146–147 (`checked mad`, `checked quartiles`) with
  mutation control 44.
- Pack-level `quartiles = "exclusive" | "inclusive"` validated in Python
  (`src/pack_file.py`) and Rust (`rust/crates/math-engine-schema/src/{types,verify}.rs`),
  propagated via thread-local `in_quartiles` in `math-engine-dsl`, and recorded
  in `kit-page` JSON in `src/build_page.py` when declared.
- DSL helpers `mad(xs)`, `quartiles(xs[, mode])`, and `Data.mad()`/`.q1()`/`.q3()`/`.iqr()`/`.five()`.
- Representative packs & tests: `tests/fixtures/frameworks/ca/6.SP.5.c.toml`,
  `tests/fixtures/frameworks/tx/tx_111_28_b_11_B.toml`,
  `tests/verification/{ca,ma,tx}/k8.tsv`, and `tests/test_k8_capabilities.py`.

**Remaining limits:**

- Mode, IQR outlier fences (`1.5 * IQR`), and whisker selection are computed in
  Rust and tested, but do not yet have dedicated Lean proof claims.
- Reading approximate values off a plotted box plot remains rubric-judged.

### K8-04. Random sampling and simulation

**Status: partial (bounded deterministic seeded helpers with native/WASM bit
parity + proved `sample_inference` landed; PRNG distribution tested, not
Lean-proved).**

**Landed:**

- `rust/crates/math-engine-core/src/stats.rs`: `sample_indices(pool_len, count, seed, replace)`
  using portable SplitMix64 with unbiased rejection sampling, bounded `1..=10_000`
  draws, producing bit-identical results across native 64-bit Rust and `wasm32`.
- `rust/crates/math-engine-dsl/src/{builtins,eval}.rs` & `src/pack_file.py`:
  DSL helpers `sample(pool, n, seed[, mode])` and `simulate(pool, trials, seed)`.
- Existing Lean-proved `sample_inference` + `check_relative_freq` handle sample
  proportion scaling and plausible intervals.
- **Quarantined pack (`us-ca.ccssm-2013` `7.SP.2`):**
  `tests/fixtures/frameworks/ca/7.SP.2.toml` remains deferred on disk and is
  recorded in `tools/standard_audit/frameworks/us-ca.ccssm-2013.review.json` with
  `evidence_kind="quarantined"` and `coverage="quarantined"`. It earns **0
  demonstrated, 0 executed, 0 graded, 0 reviewed, and 0 proof-linked credit**
  (`static_proofs=[]`, `exercised_proofs=[]`) because problem `seeded-sample-prop`
  asks students for an exact SplitMix64 simulation proportion from a seed
  without showing the realized draws; it stays quarantined until redesigned to
  expose visible realized draws.
- `tests/test_k8_capabilities.py` verifies exact native CLI == WASM draw parity
  and fail-closed invalid-input bounds for the engine helpers independently of
  `7.SP.2` coverage credit.

**Remaining limits:**

- `sample` / `simulate` determinism, bounds, and native/WASM parity are tested,
  not Lean-proved; statistical inference claims in packs must still execute
  proved `sample_inference` / `relative_freq`.
- Remaining CA/MA/TX sampling standards (`7.SP.1`, `7.SP.3–4`, `7.SP.7`, TX
  `§111.27(b)(6)`, `§111.28(b)(11)(C)`) remain `unreviewed`.

### K8-05. Curved measurement and surface areas

**Status: partial (circle and cylinder/cone/sphere volume & surface-area
helpers proved and rendered; general prism/pyramid/composite net SA helpers
open).**

**Landed:**

- `rust/crates/math-engine-core/src/school/mensuration.rs` & `geom.rs`:
  additive Lean-proved checkers `check_circle_measure`, `check_cylinder_measure`,
  `check_cone_volume_pi`, and `check_sphere_measure`, wired into exact-π
  `circle_circumference`, `circle_area`, `cylinder_volume`,
  `cylinder_surface_area`, `cone_volume`, `sphere_volume`, and
  `sphere_surface_area`.
- `tools/standard_audit/rust_proof/{Mensuration,Claims,Challenge,Proved}.lean` &
  `verify.py`: Lean claims 149–152 with mutation controls 46–47.
- DSL helpers registered in `math-engine-dsl` and `src/pack_file.py`, supporting
  exact π answers and `rounded(..., step)` approximations, plus rendered `solid`
  SVG diagrams with radius/height/unit labels.
- Representative packs & tests: `tests/fixtures/frameworks/ca/7.G.4.toml`,
  `tests/fixtures/frameworks/ca/8.G.9.toml`,
  `tests/fixtures/frameworks/tx/tx_111_28_b_7_B.toml`,
  `tests/verification/{ca,ma,tx}/k8.tsv`, and `tests/test_k8_capabilities.py`.

**Remaining limits:**

- Named proved surface-area helpers for general non-rectangular prisms,
  pyramids, composite solids, and net-based decomposition remain open.

### K8-06. Grade-8 advanced algebra and generated lessons

**Status: partial (TX 2025 `§111.31(d)` routes & representative packs verified,
generated-lesson citation neutrality verified; additional generated-lesson
families & unproved algebra capabilities open).**

**Landed:**

- TX 2025 Middle School Advanced Mathematics (`§111.31(d)`) routes and reviewed
  packs verified end-to-end with `KIT_ANSWER_BOX=1`:
  `tx_111_31_d_4_A.toml` (rubric-only scatterplot construction and linear/non-linear/no-association
  classification — downgraded from `association`), `tx_111_31_d_5_C.toml`
  (proof-linked linear systems), `tx_111_31_d_8_A.toml` (proof-linked quadratics
  via `P(...).roots()`/`solve` with partial method-step scope), and
  `tx_111_31_d_12_E.toml` (engine-checked & graded unproved arithmetic/geometric
  nth-term formula derivation via `nthTerm` — downgraded from `sequence` proof-link).
- Verified in `tests/test_k8_capabilities.py` that generated lessons
  (`isolate` and `power_roots`) execute identically with TX `§111.31(d)(8)(A)`,
  CA `8.EE.7.b`, MA `8.EE.C.7.b`, or no citation.

**Remaining limits:**

- Generated lessons remain intentionally limited to `isolate` (linear equations/
  inequalities) and `power_roots` (square/cube equations). Quadratics,
  exponentials, systems, polynomials, sequences, and literal equations are
  served via worksheet packs, not generated lessons.
- Proof gaps remain for non-integer rational exponents, `nonlinear` systems /
  quadratic inequalities, `transform.function`, `compose`, symbolic domain/range
  of nonlinear functions, and correlation `.r()`.

### K8-07. Practices, process standards, and Pre-K rubric path

**Status: partial (rubric-only evidence path enforced fail-closed; full
per-entry review across CA/MA/TX practices and Pre-K remains open).**

**Landed:**

- `tools/standard_audit/{standards,examples}.py` and `tools/verification_matrix.py`:
  explicit `rubric_only` classification separating `citable`, `routed`,
  `reviewed`, `executed`, `graded`, `proof_linked`, and `rubric_only`. Practice
  and process entries (`kind == "practice"`) and qualitative/Pre-K rubric
  entries are refused if any review tries to bind capabilities or fabricate
  automatic grades (`linked == []`, `examples == {}`).
- Real rendered packs verified with observable `look_for` criteria and zero
  Tier 1 grader/WASM leakage: `ca/MP.1.toml`, `ma/MP.3.toml`,
  `ma/PK.CC.A.1.toml`, `tx/tx_111_26_b_1_A.toml`, and `tx/tx_111_28_b_12_E.toml`
  (`tests/test_framework_evidence.py`, `tests/test_k8_capabilities.py`).

**Remaining limits:**

- Remaining CA practices (`MP.2`–`MP.8`, `MP.3.1`), MA practices/Pre-K entries
  (12 remaining Pre-K), and TX process standards (83 remaining K-8) remain
  `unreviewed`.

### K8-08. Two-way tables, scatter plots, correlation, and compound events

**Status: partial (`TwoWay` helper + Lean proof, scatter `plane` + regression,
and compound-event packs landed; `.r()` and general sample-space proofs open).**

**Landed:**

- `rust/crates/math-engine-core/src/school/stats.rs` & `stats.rs`: additive
  Lean-proved `check_two_way_cell` (claim 148, control 45) wired into
  `TwoWayTable` (`joint`, `row_cond`, `col_cond`, `row_marginal`,
  `col_marginal`), plus strict degenerate-input rejection (empty, ragged,
  negative counts, zero totals, zero row/column conditioning denominators,
  out-of-bounds indices).
- `rust/crates/math-engine-dsl/src/{builtins,data,eval}.rs` & `src/pack_file.py`:
  `TwoWay(rows)` constructor with `.rowTotals()`, `.colTotals()`, `.total()`,
  `.joint(r,c)`, `.rowCond(r,c)`, `.colCond(r,c)`, `.rowMarginal(r)`,
  `.colMarginal(c)`.
- Representative packs & tests: `tests/fixtures/frameworks/ca/8.SP.4.toml`
  (reading rendered `table` figure directly + two-way construction rubric),
  `tests/fixtures/frameworks/ca/7.SP.8.a.toml` (Grade 7 compound-event
  probability via `binomial_pmf` and `relative_freq`),
  `tests/fixtures/frameworks/tx/tx_111_31_d_4_A.toml` (rubric-only scatterplot
  construction and linear/non-linear/no-association plots),
  `tests/verification/{ca,ma,tx}/k8.tsv`, `tests/test_k8_capabilities.py`, and
  `tests/test_standards_alignment.py`.

**Remaining limits:**

- `Data.r()` computes exact/rationalized correlation but has no Lean proof claim
  yet (`association` proves slope, intercept, and residuals).
- General compound-event sample-space enumeration has no separate Lean proof
  claim beyond `binomial_pmf`/`choose`/`cond_prob`.

### K8-09. CA/MA/TX routes and reviewed evidence

**Status: partial (framework-neutral infrastructure landed & verified; full
per-standard catalog review across CA, MA, and TX remains open).**

**Landed:**

- `tools/standard_audit/{discovery,contract,semantics,dsl_ast,actions,validators,standards,examples,capabilities,files}.py`,
  `tools/verification_matrix.py`, `src/build_map.py`, `web/map.js`:
  framework- and edition-scoped identity `(framework, code)` with data-driven
  manifests and artifacts in `tools/standard_audit/frameworks/<fw>.{manifest.json,routes.tsv,review.json,attestations.json}`,
  `tests/fixtures/frameworks/{fl-early-learning,ca,ma,tx}/`, `tests/verification/{ca,ma,tx}/`, and
  `tests/applicability/{ca,ma,tx}/`.
- Strict licensing & honesty invariants tested in `tests/test_framework_evidence.py`,
  `tests/test_verification_matrix.py`, and `tests/test_codex_blockers.py`:
  `text_on_pages=False` keeps CA and MA verbatim text off exported HTML/JSON/CSV;
  reordered catalogs, duplicate codes across frameworks, bookmarks, missing
  grades, and empty/reused exports all verified; Florida baseline (`454`
  reviewed/demonstrated = `298` K-8 + `156` HS + `181` HS planning-only
  `unreviewed`; `394` executed / `394` graded in `box=1` / `394` proof-linked / `60`
  rubric-only; `partial=309`, `rubric_defined=362`; JSON review + empty v2
  attestations skeleton, `human_reviewed=0`; `problem_form_verified=454` under
  identical fail-closed rules with zero exemption) preserved cleanly.

**Remaining limits:**

- FL-EL is reviewed in full (`23/23`, all `rubric_only`). The other state totals are representative slices (`CA 13/507`
  reviewed + `1` quarantined, `MA 10/823`, `TX 18/1096`), and `human_reviewed=0`
  across all five frameworks (`us-fl.best-math-2025` carries an empty v2
  `attestations.json` skeleton). Authoring and reviewing routes and packs for the
  remaining K-8 entries in each state catalog — plus adding verified human
  attestations and structured Florida matrix cases (the 63 legacy free-text
  top-level `tests/verification/*.tsv` files were removed; `cases=0`,
  `unverified=0`) — is ongoing content/review work.
- A4 (`TX §111.39(c)(8)(A)`: 4 method-execution rubrics + compare rubric,
  narrowed claims — all `18` of `18` TX demonstrated standards now carry
  curated automated `pending_human` findings, `78/78` tasks, `0` missing), A5 (`FL MA.912.DP.3.1`:
  labeled contextual interpretation rubric), and Pi Geometry v4
  (`FL MA.912.GR.1.1`, `.1.3`, `.1.4`, `.1.5`, `coverage="partial"`,
  `rubric_only`, 0 proof credit, 0 human approval) have landed alongside
  multi-action all-or-nothing finding binding and the 5 approved FL
  shared-task mapping removals (39 -> 34 multi-action tasks).

### K8-10. Unproved K-8-relevant capabilities

**Status: partial (`finance` promoted; 64/64 proved capabilities live on
production paths, 152 Lean claims / 48 controls; 20 capabilities remain
unproved).**

- **Closed in this batch:** `finance` removed from `STANDALONE_LIBRARY`
  (`STANDALONE_LIBRARY = frozenset()`), wired to live `simple_interest` /
  `compound_interest` DSL helpers; 7 additive Lean claims added across
  `Stats.lean` (`check_mad`, `check_quartiles`, `check_two_way_cell`) and
  `Mensuration.lean` (`check_circle_measure`, `check_cylinder_measure`,
  `check_cone_volume_pi`, `check_sphere_measure`) with 4 new mutation controls
  (total **152 claims / 48 controls**).
- **Still unproved (20 of 84 capabilities):** `log`, `nonlinear`,
  `transform.function`, `compose`, `construction`, `conic`, `trig`, `polar`,
  `distribution`, `logic`, `induction`, `sets`, `network`, `optimize`, `voting`,
  `limit`, `differentiate`, `integrate`, `diffeq`, and `motion`. Standards
  relying on any of these must not claim proof-linked coverage for the unproved
  operation until proved or explicitly scoped to rubric-only evidence.

## Remaining open product decisions

1. Should remaining K8-02 TX financial topics (loan amortization, periodic
   savings plans, net-worth tables) get dedicated proved helpers or stay in
   general arithmetic/rubric packs?
2. Should a state-level default quartile convention (`exclusive` vs `inclusive`)
   be chosen per framework, or remain explicitly declared per pack via
   `quartiles = "..."`?
3. Should general prism/pyramid/composite net surface-area helpers and `.r()`
   correlation proofs be prioritized before broader CA/MA/TX standard review?
4. Should any 2025 Texas Middle School Advanced Mathematics families (e.g.,
   quadratics or systems) receive new generated-lesson templates beyond
   `isolate` and `power_roots`, or stay worksheet-pack-only?
