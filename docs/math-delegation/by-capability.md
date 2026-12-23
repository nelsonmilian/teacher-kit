# Work through every standard by capability

**Lean proves the Rust engine, and the assistant that makes a lesson calls the engine for every calculation, so it can be certain the calculation is right.** That is the one system. The route to it: prove the arithmetic and the evaluator once, and have every other kind of answer pass a small checker that Lean has proved before the engine returns it. Pi makes the wide, checkable jobs fast: reading the standards, writing programs and wrong answers for a script to score. It does not shorten the two jobs that set the pace, which are stating what a correct answer is and proving the checker that decides it. So run four lanes at the same time, give Pi the two it can fill, and spend the strongest model only on the other two.

[Coordinator guide](README.md) · [Capability map](../math-capabilities.md) · [Audit commands](../../tools/standard_audit/README.md)

## Where the work stands

Counts from December 20, 2026. Each one has a command, so run it again before you plan from it.

| What | Count | Command |
|---|---:|---|
| Benchmarks in standards | 635 in 144 | `standards.py` |
| Capabilities they need | 84 | `standards.py --priorities` |
| Capabilities with a proof of the Rust code | 64 (all 64 strictly runtime-enforced) | `standards.py --order` |
| Benchmarks in the route closure (all capabilities proved) | 471 (298/298 K–8; 173/337 9–12) | `standards.py --order` |
| Benchmarks in the route closure (all capabilities strictly runtime-enforced) | 471 (298/298 K–8; 173/337 9–12) | `capabilities.py` |
| Benchmarks with reviewed example-linked proof evidence | 277 K–8 (all worksheet packs; 5 migrated from legacy generated lessons) | `us-fl.best-math-2025.review.json` |
| Benchmarks reviewed through a pack a reader judges in full (no proof link) | 21 K–8 | `us-fl.best-math-2025.review.json` |
| Benchmarks with reviewed requirements | 635 | `standards.py` |
| Benchmarks with a Pi draft of their requirements | 635 | `dispatch.py` |

A reviewed requirement says what a benchmark asks. Route closure counts benchmarks whose proposed capability dependencies in `capability_routes.tsv` all have Lean proofs; it is not runtime coverage and not reviewed lesson evidence. Keep all four counts separate: proved claims (152), strictly runtime-enforced capabilities (64, gated by a production-only call-site test requiring every distinctive checker live), route-closure benchmarks (471 proved and strictly runtime-enforced, including 298/298 K–8), and reviewed example-linked K–8 benchmarks (277 proof-linked packs plus 21 rubric-only packs, zero legacy generated lessons).

## Four lanes

| Lane | Who | One unit of work | Passes when |
|---|---|---|---|
| **1. Read** | Pi drafts, the strongest model approves | One standard: what the student must do, and within what limits | The reviewer’s entry is in [us-fl.best-math-2025.review.json](../../tools/standard_audit/frameworks/us-fl.best-math-2025.review.json) and the tests pass |
| **2. Specify** | The strongest model | One kind of answer: its inputs, its domain, what makes it correct, and the checker that decides that | The contract is a statement in Lean, and a wrong answer is shown to fail it |
| **3. Exercise** | Pi writes, the test suites run | One checker: wrong answers it must refuse, right answers in other forms it must accept, values at the limits | The new tests pass in `python3 tools/check.py` |
| **4. Prove** | The strongest model, with Lean | One checker: the Rust checker accepts exactly the correct answers, for every input in the contract. The engine returns nothing the checker has not accepted | [The proof runner](../../tools/standard_audit/rust_proof/README.md) passes and rejects the mutations |

**Lane 1 is finished for all 144 standards.** Pi drafted each one, and all but one twice. The strongest model then read Florida’s text and approved every entry. It changed the structure of 87 of the 618 drafts. Lanes 3 and 4 start when lane 2 has a contract. Lane 3 is the cheap test of a contract: a refused fixture or an accepted wrong answer sends it back before any proof is written.

**One capability is one packet.** Give a session one capability and the files it owns: its Lean modules, its fixtures and its tests. Two tables are shared by every packet: [us-fl.best-math-2025.review.json](../../tools/standard_audit/frameworks/us-fl.best-math-2025.review.json) and the bindings in [capabilities.py](../../tools/standard_audit/capabilities.py). Let one integrator merge changes to those, or two sessions will overwrite each other.

## Which capability next

`python3 tools/standard_audit/standards.py --order` ranks the unproved capabilities by how many benchmarks each next proof would complete. It reads the proposed routes, so the order moves as reviews correct them.

| Next proofs | Benchmarks in route closure |
|---|---:|
| Today’s 64 (100% of K–8) | 471 |
| The next 5 (`logic`, `trig`, `differentiate`, `limit`, `integrate`) | 541 |
| The next 10 (through `polar`) | 586 |
| The next 15 (through `log`) | 614 |
| All 20 remaining (9–12 only, through `diffeq`) | 635 |

The base rational arithmetic (`add`, `multiply`), all 18 Tier 1 foundational capabilities, and all 36 Tier 2 capabilities (covering 100% of K–8 dependencies) now have Lean-proved Rust checkers or solvers, taking proved capabilities from 8 to 64 (**all 64 strictly runtime-enforced** across `math-engine-core` and `math-engine-dsl` — including **100% of K–8 (298 / 298)** — with no standalone-only checkers) and benchmarks in the route closure from 6 to **471 of 635** (all 471 strictly runtime-enforced). Only **20 high-school-only capabilities** remain unproved (`logic`, `trig`, `differentiate`, `limit`, `integrate`, `nonlinear`, `compose`, `conic`, `distribution`, `polar`, `sets`, `optimize`, `construction`, `induction`, `log`, `network`, `transform.function`, `motion`, `voting`, `diffeq`).

The first eight solver/reader capabilities took 57 Lean files in `rust_proof`, because their solvers and readers were proved line by line. Proving the next 56 capabilities on the checker-on-a-proved-base pattern took only 18 Lean files (`Arithmetic`, `ArithEval`, `Order`, `Divisibility`, `Proportion`, `Numeration`, `SubstEval`, `Measure`, plus the 10 Tier 2 modules `Complex`, `LinAlg`, `Poly`, `Geometry`, `Mensuration`, `Shapes`, `Exponents`, `Stats`, `Data`, `Series`), confirming that checkers are far smaller than full solver proofs.

## What a proof does not settle

**490 of the 635 benchmarks ask for something a calculation cannot decide.** The routes flag modelling a situation in 199, explaining in 138, a graph or diagram in 137, a named method in 87, a notation in 69, a construction in 48 and collected data in 17. For these, the proof covers the computed answer.

**A strong model does the rest.** It writes the model for a story, writes or grades the explanation and reads a graph a student drew. Three rules keep that honest.

1. **The engine still checks every number.** The model’s equation for a story goes to the engine as a DSL program, and the answer shown comes from the engine.
2. **A graph is mostly the engine’s work.** Its points, its endpoint and whether that endpoint is open are data the engine can check, as the Grade 8 ray proof does. The model is needed to choose the graph for a story and to read one drawn by hand.
3. **The map keeps two verdicts apart:** proved in Lean, and judged by a model. A count of proofs never includes the second.

## What makes the engine sound

The aim is a sound engine: whatever it returns as the answer is right, for every input. Three kinds of evidence were built or weighed, and they differ on exactly this point.

| Evidence | What it guarantees | Cost |
|---|---|---|
| Lean checks a returned result | That one result. Lean does not run in the browser, so an answer computed in a classroom is never checked this way. It is a test and no guarantee. | Low. The tools that did this for 749 results were removed on December 15, 2026. |
| Lean proves the Rust code that finds the answer | Every input in the stated grammar, under the stated assumptions. | High. The original linear/power solver core took 57 Lean files; today the translated `school` core totals **4,535 lines translated** across 25 files (**9,306 lines with tests**), compared to ~52,000 lines in `math-engine-core` and `math-engine-dsl`. |
| Lean proves a small Rust checker, and the engine returns only what the checker accepts | Every answer returned, for every input. A solver with a bug can only refuse. | One proof for each kind of claim, shared by every capability that makes it. |

**The owner chose the third, on a proved base,** on December 15, 2026. It was the intent from the start. The first two rows are what had been built instead. The first was then removed, so the repository holds one system.

1. **Prove the base for every input:** the exact fraction arithmetic and standalone rational evaluators in [fraction.rs](../../rust/crates/math-engine-core/src/school/fraction.rs), [arith.rs](../../rust/crates/math-engine-core/src/school/arith.rs), and [subst.rs](../../rust/crates/math-engine-core/src/school/subst.rs) compute end-to-end on `Ratio` for linear lessons and pure single-line rational DSL fast paths in [math-engine-dsl/src/lib.rs](../../rust/crates/math-engine-dsl/src/lib.rs). Across the wider `Rational` runtime, [rational.rs](../../rust/crates/math-engine-core/src/rational.rs) computes with `num-bigint`/`BigRational` and certifies each result through the proved checkers (at measured release WASM cost of **0.031 ms/op** on the pure-rational fast path, **0.044 ms/op** on general DSL rational ops, and **5.15 ms/pack** across all 17 sample packs). Checking a sum is as hard as finding it, so no checker can stand in for the base. Everything else rests on it.
2. **Prove one checker for each kind of claim.** A root is checked by substitution and a count of roots. A factorization is checked by multiplying back. A quotient is checked by `a = bq + r` with `0 ≤ r < b`. An ordering is checked by sortedness and equal contents. The engine returns an answer only after its checker accepts it. The 74-line step checker in [replay.rs](../../rust/crates/math-engine-core/src/school/replay.rs) already has such a proof.
3. **Let tests stay tests.** The Rust, Node and Python suites find a solver that refuses too much. Never count a passing example as a guarantee.

Four things stay outside under any choice: whether the engine finds an answer at all, which tests measure. The compiler and the WebAssembly runtime. The translation from Rust to Lean. Whether a story was modelled faithfully.

### What exists today

Be exact about this, because “Grades 7 and 8 are done” has been said and is wrong.

- **Five grade 7–8 linear and roots benchmarks moved to worksheet packs:** MA.7.AR.2.1, MA.7.AR.2.2, MA.8.AR.2.1, MA.8.AR.2.2 and MA.8.AR.2.3 cover one-step and two-step linear equations and inequalities, and `x² = n` and `x³ = n`. Their `check` calls `isolate` and `power_roots`, and `example_report.mjs` reads the shipped WASM solver's certificate so each benchmark binds its proved solver capability without the removed legacy lesson audit path (22 problems total: 18 checked with recorded `responses.tsv` lines and 4 judged by a teacher). The linear core computes with [the math engine’s own proved fractions](../../rust/crates/math-engine-core/src/school/fraction.rs) from raw input bytes through solving, teaching and step checking (conditional on the Rust calls returning); display reduction, size capping and the general reader remain outside the proof.
- **272 more K–8 benchmarks also have reviewed pack-linked proof evidence**, 96 of them from the 100 in the K–8 calculation pool. [The inventory](../../tests/test_example_contract.py) identifies each benchmark and its capabilities. Those 272 packs hold 1,401 problems (1,061 checked, 340 reader-judged), and 21 rubric-only K–8 packs have no proof link. Under [the contract](../../tools/standard_audit/README.md#bind-a-benchmark-through-a-worksheet-pack), the shipped binary confirms every answer two ways, every bound capability has a proved checker or solver certificate that ran during a check, and the answer box grades the reviewed responses. Each review says what the problems leave open. [The band totals and remaining gaps](k8-pack-gaps.md) distinguish checked examples from proposed routes.
- **64 of 84 capabilities now have Lean-proved Rust checkers or solvers**, completing the route closure for **471 of 635 benchmarks** in `standards.py --order` (**298 / 298** K–8 and **173 / 337** 9–12). Reviewed examples and benchmark-level links in [us-fl.best-math-2025.review.json](../../tools/standard_audit/frameworks/us-fl.best-math-2025.review.json) stand at 298 K–8 benchmarks across 277 proof-linked packs and 21 rubric-only packs (zero legacy generated lessons).
  - **All 64 capabilities are strictly runtime-enforced** (every distinctive bound checker has a live call site in comment/test-stripped production Rust code and every calling file is fingerprinted in `verify.RUNTIME`, enforced by `test_runtime_enforced_capabilities_have_live_callers_and_no_dead_wrappers` in [test_capability_audit.py](../../tests/test_capability_audit.py), completing the route closure for **471 / 635 benchmarks**, including **298 / 298 (100%) of K–8** and **100 / 100** pure-calculation K–8 benchmarks): all K–8 arithmetic, algebra, geometry, mensuration, data, statistics, probability, transformations, sequences, functions, and real-root ordering paths, with output-guarding per-value histogram (`check_histogram`), expanded-form total/digit (`check_place_value`/`check_decimal_rep`), non-tautological independence (`is_independent`), irrational hypotenuse/distance (`check_radical_product`), multi-point (`D + 1`) polynomial/quotient identities, complete zero-skip cell-decomposition region checks, unbounded interval checks, actual-root rational/irrational/complex quadratic checks, `n × n` matrix inverse checks, and arbitrary-precision `Ratio` fallbacks above `u128`. The few remaining explicit numeric/scope windows (`pow_i32` `|exp| > 32`, `format_scientific` `|exp| > 64`, `matrix::det` `n ≥ 3`, 3D/4D `coordinates`) are documented in [capabilities.tsv](../../tools/standard_audit/capabilities.tsv) and [rust_proof/README.md](../../tools/standard_audit/rust_proof/README.md#where-trust-remains).
- **The other 20 high-school-only capabilities (164 remaining benchmarks in `--order`) remain unproved.** Ordinary tests cover their calculations.
- **What is proved is one list:** [Claims.lean](../../tools/standard_audit/rust_proof/Claims.lean) states **152 claims**, each with its meaning in plain words, and every proof run has Lean’s own judge accept them across all 6 kernel checkers. One hundred and twenty-one of them hold directly for [the math engine’s own fractions](../../rust/crates/math-engine-core/src/school/fraction.rs) (`Ratio`) and machine-integer/rational checkers and evaluators, including the end-to-end linear lesson claim, the pure-rational expression/substitution evaluators, and the complete per-value histogram checker. Four more hold directly for the fractions in `Fractions.lean` and `FractionLesson.lean`, and two hold for every exact implementation of numbers. The earlier 25 use a mathematical fraction model in place of the number type. The standards map cites these claims and nothing else. A capability counts as proved when its claims are in that list, and counts as runtime-enforced only when its `enforcement` status in [capabilities.py](../../tools/standard_audit/capabilities.py) is `"enforced"`.

### What the work is now

A first sort of the 76 unproved capabilities, made from their names and scopes and not yet from the Rust:

| Kind of answer | Capabilities | What makes it sound | Benchmarks whose calculation is then covered |
|---|---:|---|---:|
| A calculation with whole numbers and fractions: sums, ratios, percents, areas, counts, means | 32 | Prove the fraction arithmetic and the evaluator once. No checker can be simpler than the calculation | 239 |
| An answer that is easier to check than to find: a root, a factorization, a system, an antiderivative | 19 | One proved checker for each kind: substitute, multiply back, differentiate back | 341 |
| A calculation with roots, π, logarithms or trigonometric values | 14 | Prove the exact-value arithmetic, then as the first row | 459 |
| An answer with no cheap check yet: a limit, the range of a function, a classification, an inference | 11 | Design each one. Some will need the code proved directly | 635 |

So the order is: fraction arithmetic and the evaluator, then the checkers by how many benchmarks each one opens. Lane 2 states what makes each kind of answer correct and names its checker. Lane 4 proves the base and the checkers, and no longer proves each solver.

## Where Lean lives

The pinned Lean, Mathlib, Aeneas and Rust nightly take 6.3 GiB once installed. The setup script downloads them into a temporary folder and removes them, unless `--keep` names a folder for them to stay in.

| Option | What it takes | What you get |
|---|---|---|
| **Hosted runner on the repository** | Port [the macOS script](../../tools/standard_audit/rust_proof/reproduce_macos.py) to Linux and cache the Mathlib build by its pinned revision. Both pinned releases publish Linux archives. | Every push runs the proof. No session needs Lean on its own machine. Free for a public repository. |
| **One kept install** | Run [the setup](../../tools/standard_audit/rust_proof/README.md#prove-it-again) once with `--fetch --keep`. | A fast loop for whoever writes proofs. One download. `python3 tools/check.py --proof` then proves the Rust code and downloads nothing. |
| **Temporary install each time** | Nothing new. | Downloads 6.3 GiB on every run. Slowest. |

The first two fit together: the runner is the gate, the kept install is the workbench. The runner is not built. It cannot be tested without pushing, and adding it to a public repository is the owner’s decision. Because each parallel Lean compile of the ~10k-line `School.lean` uses ~2.3 GiB RAM, a 16 GiB laptop caps control workers at 4 (~24–30 minutes for all 48 controls); a larger 32–64 GiB machine or hosted Linux runner (8–12 workers) is the long-term fix to run the full 48-control gate in ~6–8 minutes. Locally, `--if-stale` skips no-change reruns in < 0.5 s, and `--module`, `--controls`, and `--changed-since` restrict iteration to touched controls while keeping the full 48-control `--report` gate explicit.

On December 16, 2026 the owner decided against a Linux runner: the judge runs on the development Mac. The gate before a release is `python3 tools/check.py --release` there. It runs every check with the browser gate and the full browser sweep, proves again where the record is stale, and builds the maps from the fresh record.

On December 15, 2026 the owner chose a kept install on the development Mac. The first run took 12 minutes, download included. A run from the kept tools downloads nothing: it translated the Rust, checked 222 theorems under three standard axioms and rejected 20 mutations of the Rust. Keep 10 GiB free before starting one: a disk that fills during the download stops other work on the machine.

## What to hand Pi

Give Pi a job when a script can check the result and a wrong result costs nothing. Results from this repository’s runs:

| Job | Result |
|---|---|
| Draft the requirements of all 144 standards | All 144 in 20 minutes for $0.21. Sixteen of 17 reviewed benchmarks got the reviewed structure |
| Read every waiting standard a second time | Two readings differ on 61 of 608 benchmarks. Approval changed 33 of those 61 and 54 of the other 557 |
| Translate 56 symbolic assignments into the DSL | 56 of 56 on the first try |
| Translate 20 story problems in English and Spanish | 19 strict matches. The other kept the operations and the answer |
| Supply 8 alternative solution routes | 0 of 8 well formed, then 8 of 8 after one example of the format |
| Draft test files against the repository’s own API | Needed corrections each time |

The three translation rows were scored by tools since removed. They stand as measurements from December 15, 2026. Four habits come out of those runs. Show one example of the output format, taken from an unrelated task. Close the worker’s input: Pi waits forever on an open pipe. Send a failed job again before reading anything into it: about one reply in twenty came back empty. Ask twice and read the disagreements first.

Keep with the strongest model: the contract, the proof, any change to a trusted part such as a translator or a grammar, and every decision that a benchmark is covered.

## Decisions

The owner answered these on December 15, 2026.

1. **What finishes a standard.** Every answer the engine returns for it has passed [a proved checker on a proved base](#what-makes-the-engine-sound). An example checked in Lean is a test and finishes nothing. The tools that checked examples were removed the same day, so Lean’s one job here is to prove the Rust code.
2. **Where Lean runs.** In [a kept install](#where-lean-lives) on the development Mac. That is done. The hosted runner is still open.
3. **Who approves the drafts.** The strongest model. That is done for all 635 benchmarks.
4. **Who does what a calculation cannot decide.** A strong model, under [three rules](#what-a-proof-does-not-settle).
