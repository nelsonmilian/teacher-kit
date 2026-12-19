# K-8 state standards: engine gaps to track

Status: open. K8-01 is closed: the three phases of `docs/standards-language-design.md`
are built (catalogs and `[cite]`, neutral generated lessons, the samples in format
version 2). Last inspected against the current engine and the three new catalogs
in `reference/standards/`, after the JavaScript-to-DSL cutover (`0536ead`). Recheck
engine symbols before starting work.

Related documents:

- `docs/standards-language-design.md` — standards catalogs, citations, and engine neutrality
- `reference/standards/README.md` — the new state catalogs and their counts
- `docs/math-capabilities.md` — current proof map and capability counts
- `docs/math-delegation/k8-pack-gaps.md` — Florida K-8 evidence, including reader-judged cases

## Scope

Catalogs now present:

| Framework | K-8 content | Extra entries |
| --- | --- | --- |
| `us-ca.ccssm-2013` | 289 standards | 9 practices (MP.1–MP.8, MP.3.1) |
| `us-ma.frameworks-math-2017` | 330 standards, plus 13 Pre-K | 8 practices (MP.1–MP.8) |
| `us-tx.teks-math-2025` | 449 entries from the 2012 K-8 TEKS and 198 entries from the 2025 Middle School Advanced Mathematics courses | 84 process-standard entries (catalog kind `practice`) and 62 personal-financial-literacy entries across the K-8 levels |

The engine already has broad K-8 arithmetic, fraction, geometry, measurement,
probability, and linear-algebra helpers. The 84-capability map reports 64 proved
capabilities and 298 of 298 Florida K-8 benchmarks with reviewed examples. The
items below are the gaps exposed by the California, Massachusetts, and Texas K-8
content, not a rewrite of existing capability types.

## Gap register

| ID | Priority | Area | Affects | Status |
| --- | --- | --- | --- | --- |
| K8-01 | Blocker | Standards citations, grades, labels, and generated lessons | CA, MA, TX | Closed |
| K8-02 | High | Texas personal financial literacy | TX | Open |
| K8-03 | High | Statistics spread, quartiles, and proofs | CA, MA, TX | Open |
| K8-04 | High | Random sampling and simulation | CA, MA, TX | Open |
| K8-05 | High | Curved measurement and surface areas | CA, MA, TX | Open |
| K8-06 | High | Grade-8 advanced algebra and generated lessons | TX (2025 courses); part of CA/MA | Open |
| K8-07 | Medium | Practices, process standards, and Pre-K rubric path | CA, MA, TX | Partly done: kinds and levels; rubric path open |
| K8-08 | Medium | Two-way tables, scatter plots, correlation, compound events | CA, MA, TX | Open |
| K8-09 | Blocker for coverage claims | CA/MA/TX routes and reviewed evidence | CA, MA, TX | Open |
| K8-10 | Medium | Unproved K-8-relevant capabilities | TX, CA, MA | Open |

### K8-01. Standards citations, grades, labels, and generated lessons

**Status: closed.** Phase 1 (`920064b`) added the catalog loader, `[cite]` by
framework and code, resolved citation records, `levels`/`course` checks, and
catalog headings and links. Phase 2 (`e628e19`) made generated lessons the same
for any standard or none: `math.benchmark` is a citation and the engine reads no
code. Phase 3 wrote every sample in format version 2. A CA-only, MA-only, TX-only
and a made-up framework's pack, page and plan are tested
(`tests/test_standards_catalogs.py`); `PK` (Massachusetts `PK.CC.A.1`) and `HS`
grades validate, and a high school course entry has no grade held against it. The
one-step equation is admitted (`x + 3 = 7` gets a generated lesson). The record of
the state before is kept below.

**State before.**

- `src/pack_file.py` accepts only Florida B.E.S.T. codes in `benchmarks`, Florida
  MTR codes in `practices`, and at most six free-text `[[standard]]` entries. It
  has no loader for the three new catalogs.
- `src/lookup.py`, `grade_and_benchmarks`, `schema()`, headings, source links, and
  chapter/book coverage are Florida-only.
- `grade` handling assumes `PK`, `K`, `1–8`, `912`. The new catalogs use levels and
  courses such as `Model Algebra I (Traditional Pathway)` and `Algebra I`.
- `math-engine-schema/src/linear.rs` and `power.rs` enforce Florida codes. The
  generated-lesson path rejects one-step equations because their derived code is
  `None`, and a pack cannot cite a CA/MA/TX standard inside `math.benchmark`.
- `src/pack_file.py` `schema()` hard-codes Florida codes and `en`/`es`.

**Work.**

- Implement Phase 1 of `docs/standards-language-design.md`: catalog loading,
  framework-scoped `[cite]`, resolved citation records, `levels`/`course` data,
  catalog headings and links, and fail-closed unknown framework/code errors.
- Remove Florida benchmark gating from generated lessons. Admission should depend
  on mathematical support, not a state code. Move graph/prompt requirements to
  reviewed alignment rules or explicit lesson settings.
- Add `PK`, `HS`, and course-aware grade checks.

**Done when:** a CA-only, MA-only, or TX-only pack validates, renders its framework
heading and source links, and its `math.operation = "isolate"` works with no
Florida benchmark. Existing Florida packs are unchanged.

### K8-02. Texas personal financial literacy

**Affects:** 62 K-8 entries in `us-tx.teks-math-2025`, including the 2012 TEKS and
the 2025 Middle School Advanced Mathematics courses.

**Current state.**

- `money`, `coin`, `Amount`, percent arithmetic, and `show_as = "money"` cover
  coins, change, tax-rate arithmetic, and money formatting.
- `school/series.rs` contains proved `check_simple_interest` and
  `check_compound_interest`, but no DSL helper exposes them.
- `finance` is listed as `STANDALONE_LIBRARY` in
  `tools/standard_audit/capabilities.py` and has no runtime caller or K-8 route.
- Compound interest is written today with the general language and no helper:
  `1000 * (1 + F(5, 100)) ^ 3`, a different rate each year with
  `prod(map(...))`, the first year past a goal with `filter`
  (`rust/crates/math-engine-dsl/tests/expressiveness.rs`). Exposing the proved
  checkers is a matter of routing these through them, not of a new function.
- No helper or capability covers loan amortization or total credit cost, periodic
  savings plans, budgets, check registers, net-worth statements, or college savings
  calculations.

**Representative expectations.**

- `§111.27(b)(13)(E)` and `§111.28(b)(12)(D)`: calculate and compare simple and
  compound interest.
- `§111.28(b)(12)(A)–(B)`: compare interest rate and loan length, and total loan
  repayment cost.
- `§111.26(b)(14)(C)`: balance a check register.
- `§111.27(b)(13)(B)–(C)`: budget categories and percentages, net-worth statement.
- `§111.28(b)(12)(G)` and equivalents: college cost and periodic savings plan.

Many other financial entries are qualitative (`identify`, `explain`, `compare`) and
belong in rubric evidence.

**Work.**

- Expose `simpleInterest` and `compoundInterest` helpers backed by the proved
  `check_simple_interest` and `check_compound_interest` checkers, and make `finance`
  runtime-enforced.
- Add helper/proof plans for loan repayment and periodic savings growth. Decide
  whether budget/ledger/net-worth tasks need named helpers or plain arithmetic plus
  table checks.
- Add K-8 `finance` routes and reviewed examples after the helpers exist.

**Done when:** the computational TX K-8 finance expectations can be checked by the
DSL with proved claims, and qualitative entries have a rubric classification.

### K8-03. Statistics spread, quartiles, and proofs

**Affects:** CA `6.SP.5.c`, MA `6.SP.B.5.c`, TX `§111.26(b)(12)(C)` and
`§111.28(b)(11)(B)`, plus box-plot standards.

**Current state.**

- `Data(list).mad()`, `.q1()`, `.q3()`, `.iqr()`, `.five()`, `.outliers()`,
  `.whiskers()`, and `.mode()` exist in `rust/crates/math-engine-dsl/src/data.rs`.
- The `summary` capability proves only `check_mean`, `check_sorted_median`, and
  `check_variance`. No proved checker is bound for MAD, quartiles, IQR, outlier
  rules, whiskers, or mode.
- `stats::quartiles` in `math-engine-core/src/stats.rs` uses the exclusive split and
  has no `certified!` call. `Data.q1("inclusive")` accepts the other method, but
  there is no pack-level convention setting or artifact record.
- The box-plot validator accepts either quartile method. Florida's review leaves
  some box-plot reading to a reader.

**Work.**

- Add proved checkers and capability claims for MAD, quartiles/IQR, outlier and
  whisker rules, and mode. The quartile claim should cover the method used.
- Add an explicit conventional choice for quartile method and record it in the
  built page.
- Decide whether reading values from a plotted box plot remains rubric-only.

**Done when:** a check of MAD, IQR, box-plot values, outliers, or mode earns a
specific proved claim and states its quartile convention.

### K8-04. Random sampling and simulation

**Affects:** CA `7.SP.1–7.SP.4`, `7.SP.7`, `7.SP.8`; MA `7.SP.A.2`,
`7.SP.B.4`, `7.SP.C.7`, `7.SP.C.8`; TX `§111.27(b)(6)(B),(F)`,
`§111.28(b)(11)(C)`.

**Current state.**

- `reference/math-engine.md` lists random numbers as something the DSL lacks.
- The removed JavaScript checker had `random(seed)`. The Rust/DSL checker does not
  provide it, and `docs/cutover-parity.md` lists a seeded helper as still open.
- `sampling()` and `study()` describe a sample design. `sample_inference` checks a
  result from given counts. Neither generates a random sample or runs a simulation.

**Work.**

- Add a deterministic seeded sampling/simulation helper with bounded work and a
  recorded seed. It must produce the same results on every device.
- Decide whether simulations are checked against a generated deterministic sample
  or treated as rubric/open problems with fixed given data.
- Add proved claims for whatever deterministic helper becomes part of a check.

**Done when:** a K-8 sampling or simulation problem can use a bounded, reproducible
engine helper or is explicitly rubric-only for a stated reason.

### K8-05. Curved measurement and surface areas

**Affects:** CA `7.G.4`, `7.G.6`, `8.G.9`; MA `7.G.B.4`, `7.G.B.6`, `8.G.C.9`;
TX `§111.27(b)(8)(C)`, `§111.27(b)(9)(B),(D)`, `§111.28(b)(7)(A),(B)`.

**Current state.**

- The engine draws cylinders, cones, spheres, nets, and cuts, and computes π
  arithmetic with exact values and `rounded`.
- Proved helpers cover `prism_volume`, `pyramid_volume`, `box_surface_area`, and
  polygon area/perimeter.
- Capability scopes in `capabilities.tsv` explicitly exclude curved regions,
  circumference with π, curved solids, and nets from proofs.
- There is no named helper or proved checker for circle circumference/area,
  cylinder/cone/sphere volume or surface area, or general prism/pyramid surface
  area. Florida's K-8 review already notes “no cylinder surface area checker”
  (`docs/math-delegation/k8-pack-gaps.md`).
- A check of these is written today with the general language and no helper:
  `PI * r ^ 2 * h`, `F(1, 3) * PI * r ^ 2 * h`, `sum(map(...))` for a composite
  solid, exact in π and `rounded` where the problem asks
  (`rust/crates/math-engine-dsl/tests/expressiveness.rs`). What is missing is a
  proof claim for them, not a function.

**Work.**

- Add helpers and proved checkers for circle circumference and area.
- Add helpers and proved checkers for cylinder, cone, and sphere volume and surface
  area.
- Add surface-area helpers for prisms, pyramids, and composite solids, including
  net-based checks where practical.
- Extend capability scopes when checkers are proved.

**Done when:** curved and composite measurement expectations either have named
proved helpers or are explicitly rubric-only.

### K8-06. Grade-8 advanced algebra and generated lessons

**Affects:** TX 2025 Middle School Advanced Mathematics (grades 6–8), especially
`§111.31(d)`, plus grade-8 function/advanced work in CA and MA.

**Current state.**

- The check DSL supports many operations: `solve`, `solve_linear`, `P`, polynomial
  helpers, `nthTerm`, `Equation.solvedFor`, `Data.line()`, `.r()`, and others.
  `Equation.solvedFor` gives only the root above zero for a squared variable, so
  use `solve` when both roots are needed. Sequence terms like `a_{n-1}` now read
  as their own letter.
- Generated lessons support only `isolate` (linear) and `power_roots` (square/cube
  equations). There is no generated-lesson schema for general quadratic equations,
  exponential functions, systems, polynomials, sequences, or literal equations.
- Proof-scope gaps: non-integer rational powers are outside `power`; nonlinear
  systems and quadratic inequalities are outside `nonlinear`; `transform.function`
  and `compose` have no proof bindings; symbolic domain/range of quadratic and
  exponential functions has no general helper; `.r()` has no proved correlation
  claim.
- Relevant 2025 Texas expectations include `§111.31(d)(5)` systems,
  `(6)` quadratic functions and domain/range, `(7)` graphs and parent-function
  transformations, `(8)` solving quadratic equations, `(9)` exponential functions,
  `(10)–(11)` polynomials and rational exponents, and `(12)` sequences and literal
  equations.

**Work.**

- Decide which of these need generated lessons versus worksheet packs.
- Add generated-lesson operations or templates for the chosen families.
- Add helpers and proved claims for function transformations, domain/range where
  applicable, correlation, and the existing unproved capabilities that these
  standards need.

**Done when:** the grade-8 advanced Texas content is either checkable with proved
claims or explicitly routed to worksheet/rubric evidence; generated-lesson limits
are documented.

### K8-07. Practices, process standards, and Pre-K rubric path

**Affects:** CA MP.1–MP.8 and MP.3.1; MA MP.1–MP.8 and 13 Pre-K standards; TX's
84 K-8 mathematical-process-standard entries.

**Current state.**

- No answer checker can verify “explain”, “justify”, “construct”, “draw”, “model”,
  or “use multiple representations”.
- The engine already supports `open = true`, `look_for`, `work`, `hints`, figures,
  and young-learner pictures. The missing piece is the alignment/audit
  classification: these entries must be marked as practice or reader-judged
  evidence, not engine capabilities.
- MA Pre-K is held to its `PK` level now: a pre-K pack may cite `PK.CC.A.1`, and
  a grade 4 pack citing it is refused.
- Texas' mathematical process standards (84 K-8 entries, and 63 more in the high
  school courses) are catalog kind `practice`, printed under "Texas mathematical
  process standards"; a plan citing only them is refused, as one citing only
  practices of any framework is.

**Work.**

- Done: practice/process kinds in the catalogs, and `PK` levels.
- Add a reader-judged evidence path to the audit model.
- Align Pre-K standards with existing early-learning pictures and open problems.
- Ensure reports separate “citable”, “engine-checked”, and “reader-judged”.

**Done when:** practices and process standards do not appear as unexplained
uncovered capabilities, and Pre-K citations validate with a documented rubric path.

### K8-08. Two-way tables, scatter plots, correlation, and compound events

**Affects:** CA `7.SP.8`, `8.SP.1–8.SP.4`; MA `7.SP.C.8`, `8.SP.A.1–A.4`;
TX `§111.27(b)(6)`, `§111.28(b)(5)(C)–(D)`, `(11)(A)`, `§111.31(d)(4)`.

**Current state.**

- A two-way `table` figure exists, and `relative_freq` checks single-variable
  frequencies. There is no helper for joint, marginal, or conditional relative
  frequencies in a two-way table.
- Scatter plots can be drawn as `plane` points; there is no dedicated scatter-plot
  figure type.
- `Data.line()` and `.r()` compute regression; the `association` proof binds slope,
  intercept, and residuals, not correlation.
- `Tree` builds chance trees, and `cond_prob`/independence are proved. General
  compound-event/sample-space enumeration has no separate proof claim.
- Joint, marginal and conditional relative frequencies of a two-way table are
  written today with the general language and no helper: `sum(map(t, "row",
  sum(row)))`, `t[0][0] / sum(t[0])`, a missing cell from `Equation(...).solvedFor`
  (`rust/crates/math-engine-dsl/tests/expressiveness.rs`).

**Work.**

- Add helper/checker support for two-way table totals and relative frequencies.
- Add or document a scatter plot representation and a proved correlation claim if
  these are expected to be proof-linked.
- Add proof claims for compound-event/sample-space enumeration if required.

**Done when:** bivariate/categorical and compound-event standards have either named
proved helpers or documented rubric treatment.

### K8-09. CA/MA/TX routes and reviewed evidence

**Affects:** every K-8 entry in the three new catalogs.

**Current state.**

- `tools/standard_audit/capability_routes.tsv` and `reviewed.py` are keyed to the
  635 Florida benchmarks. There are no CA/MA/TX routes, requirements, or reviewed
  example packs.
- The catalogs load through `src/lookup.py`, and the audit's example reader
  (`tools/standard_audit/examples.py`) reads what a pack cites in either format
  version through it. The routes, the requirements, the standards map
  (`src/build_map.py`, `web/map.js`) and the verification matrix still read
  Florida's code grammar (parent benchmarks, strands, alignment): no other
  catalog has parent codes or strands yet.

**Work.**

- After catalog loading and the needed capabilities exist, add routes from each
  K-8 process/domain to capabilities and reviewed requirements.
- Add reviewed example packs for each proof-linked standard, following the existing
  evidence contract. Keep rubric-only standards explicitly marked.
- Keep Florida's 298 K-8 audit counts unchanged.

**Done when:** published coverage for CA/MA/TX links each standard to either a
reviewed example with proved claims or a stated rubric reason.

### K8-10. Unproved K-8-relevant capabilities

**Current state.** 64 of 84 capabilities have proof bindings; `finance` is proved
but standalone. The 20 without proof bindings are `log`, `nonlinear`,
`transform.function`, `compose`, `construction`, `conic`, `trig`, `polar`,
`distribution`, `logic`, `induction`, `sets`, `network`, `optimize`, `voting`,
`limit`, `differentiate`, `integrate`, `diffeq`, and `motion`.

K-8 standards touch at least:

- `finance` (TX personal financial literacy)
- `nonlinear` (grade-8 advanced equations/systems)
- `transform.function` (TX parent-function transformations)
- `compose` (if function composition appears in grade-8 advanced work)
- `construction` (drawing/constructions in CA/MA grade 7)
- `sets` (TX grade 8 sets and subsets of real numbers)

**Work:** classify each as proof target or rubric-only before promising proof-linked
coverage for the relevant standards. Any proof target goes through the normal Lean
cycle and one batched `python3 tools/check.py --release`.

## Already covered; do not rebuild

- Whole-number, decimal, fraction, and integer arithmetic; order; factors and
  multiples; prime factorization; ratios, rates, proportions, and percent.
- Place value, expanded forms, number words, scientific notation, estimation and
  rounding with `within`.
- Money and coins, time and clocks, units and conversions, temperature.
- Coordinate plane, transformations on rational points, similarity, Pythagorean
  theorem, polygon area/perimeter, prism and pyramid volume, box surface area,
  solids/nets/cuts.
- Data displays: tally, pictograph, bar graph, line plot, histogram, stem-and-leaf,
  box plot, circle graph, tables, scatter-like planes.
- Linear expressions/equations/inequalities, one-step through linear systems,
  roots/power equations, polynomials, rational expressions, exact functions,
  sequences, probability helpers already covered by proved capabilities.
- CA's six K-8 additions (time relationships, skip counting, estimation strategies,
  shape classification, decimal comparison, prime factorization) map to existing
  capabilities or rubric; they do not need new arithmetic helpers.
- MA money/time additions map to `money` and time helpers.

## Suggested order

1. K8-01 (catalog loader, citations, neutral generated lessons). Done.
2. K8-03 and K8-04 (statistics proofs/convention and deterministic simulation).
3. K8-02 (finance helpers), K8-05 (curved measure), and K8-08 (bivariate helpers).
4. K8-06 (grade-8 advanced algebra and generated lessons), then K8-07 (rubric and
   Pre-K paths).
5. K8-09 and K8-10 routes/proofs, with one proof record restamp after the Rust batch.

## Acceptance checks for the first working slice

- A CA-only, MA-only, and TX-only K-8 pack validate with catalog headings and
  framework-scoped citations.
- The same math problem with a CA, MA, TX, or no citation gives identical answers,
  hints, and solution math.
- `PK` and high-school course citations validate without a Florida benchmark.
- A finance check using simple or compound interest runs without a standalone-only
  warning.
- A MAD or IQR check earns a specific proved capability claim and records its
  quartile convention.
- A simulation check is reproducible from its seed, or the problem is explicitly
  rubric-only.
- Practice/process standards appear as reader-judged, not as missing capabilities.
- The Florida K-8 audit counts and existing samples stay unchanged.

## Open decisions

1. Should curved-solid and circle measurement be proof targets or rubric-only?
2. Which quartile convention should be the default for each framework, and how is
   it recorded?
3. Should simulation use a seeded engine helper or given deterministic samples?
4. Are the 2025 Texas Middle School Advanced Mathematics courses in scope for
   K-8 support or routed mainly through grade 8/worksheet evidence?
5. Do practices/process standards get their own catalog `kind`, or remain standards
   tagged by reviewed requirements as reader-judged?
6. Should K-8 coverage for CA/MA/TX be reported per framework or normalized to shared
   capabilities first?
