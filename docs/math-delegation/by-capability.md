# Work through every standard by capability

**Lean proves the Rust engine, and the assistant that makes a lesson calls the engine for every calculation, so it can be certain the calculation is right.** That is the one system. The route to it: prove the arithmetic and the evaluator once, and have every other kind of answer pass a small checker that Lean has proved before the engine returns it. Pi makes the wide, checkable jobs fast: reading the standards, writing programs and wrong answers for a script to score. It does not shorten the two jobs that set the pace, which are stating what a correct answer is and proving the checker that decides it. So run four lanes at the same time, give Pi the two it can fill, and spend the strongest model only on the other two.

[Coordinator guide](README.md) · [Capability map](../math-capabilities.md) · [Audit commands](../../tools/standard_audit/README.md)

## Where the work stands

Counts from December 16, 2026. Each one has a command, so run it again before you plan from it.

| What | Count | Command |
|---|---:|---|
| Benchmarks in standards | 635 in 144 | `standards.py` |
| Capabilities they need | 84 | `standards.py --priorities` |
| Capabilities with a proof of the Rust code | 28 | `standards.py --order` |
| Benchmarks whose every capability is proved | 170 | `standards.py --order` |
| Benchmarks with reviewed requirements | 635 | `standards.py` |
| Benchmarks with a Pi draft of their requirements | 635 | `dispatch.py` |

A reviewed requirement says what a benchmark asks. Only the fourth row says the engine is proved for it.

## Four lanes

| Lane | Who | One unit of work | Passes when |
|---|---|---|---|
| **1. Read** | Pi drafts, the strongest model approves | One standard: what the student must do, and within what limits | The reviewer’s entry is in [reviewed.py](../../tools/standard_audit/reviewed.py) and the tests pass |
| **2. Specify** | The strongest model | One kind of answer: its inputs, its domain, what makes it correct, and the checker that decides that | The contract is a statement in Lean, and a wrong answer is shown to fail it |
| **3. Exercise** | Pi writes, the test suites run | One checker: wrong answers it must refuse, right answers in other forms it must accept, values at the limits | The new tests pass in `python3 tools/check.py` |
| **4. Prove** | The strongest model, with Lean | One checker: the Rust checker accepts exactly the correct answers, for every input in the contract. The engine returns nothing the checker has not accepted | [The proof runner](../../tools/standard_audit/rust_proof/README.md) passes and rejects the mutations |

**Lane 1 is finished for all 144 standards.** Pi drafted each one, and all but one twice. The strongest model then read Florida’s text and approved every entry. It changed the structure of 87 of the 618 drafts. Lanes 3 and 4 start when lane 2 has a contract. Lane 3 is the cheap test of a contract: a refused fixture or an accepted wrong answer sends it back before any proof is written.

**One capability is one packet.** Give a session one capability and the files it owns: its Lean modules, its fixtures and its tests. Two tables are shared by every packet: `REVIEW` in `reviewed.py` and the bindings in [capabilities.py](../../tools/standard_audit/capabilities.py). Let one integrator merge changes to those, or two sessions will overwrite each other.

## Which capability next

`python3 tools/standard_audit/standards.py --order` ranks the unproved capabilities by how many benchmarks each next proof would complete. It reads the proposed routes, so the order moves as reviews correct them.

| Next proofs | Benchmarks complete |
|---|---:|
| Today’s 28 | 170 |
| The next 5 (`finance`, `shape`, `function`, `line`, `differentiate`) | 249 |
| The next 10 (through `polynomial`) | 307 |
| The next 25 (through `plot.data`) | 452 |
| The next 40 (through `construction`) | 569 |
| All 56 remaining | 635 |

The base rational arithmetic (`add`, `multiply`) and the first 18 foundational capabilities (`order`, `equivalence`, `absolute`, `divide.remainder`, `factors`, `ratio`, `percent`, `round`, `place`, `represent`, `count`, `partition`, `expr`, `truth`, `missing`, `units`, `time`, `money`) are now proved and wired into the Rust runtime, taking proved capabilities from 8 to 28 and benchmarks whose every capability is proved from 6 to 170. [The sort by kind of answer](#what-the-work-is-now) says what the remaining 56 capabilities need.

The first eight solver/reader capabilities took 57 Lean files in `rust_proof`, because their solvers and readers were proved line by line. Proving the next 20 capabilities on the checker-on-a-proved-base pattern took only 8 Lean files (`Arithmetic`, `ArithEval`, `Order`, `Divisibility`, `Proportion`, `Numeration`, `SubstEval`, `Measure`), confirming that checkers are far smaller than full solver proofs.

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
| Lean proves the Rust code that finds the answer | Every input in the stated grammar, under the stated assumptions. | High. The proved core is 1,028 lines of Rust and took 57 Lean files. The math and DSL crates hold 42,000 lines. |
| Lean proves a small Rust checker, and the engine returns only what the checker accepts | Every answer returned, for every input. A solver with a bug can only refuse. | One proof for each kind of claim, shared by every capability that makes it. |

**The owner chose the third, on a proved base,** on December 15, 2026. It was the intent from the start. The first two rows are what had been built instead. The first was then removed, so the repository holds one system.

1. **Prove the base for every input:** the exact fraction arithmetic and standalone rational evaluators in [fraction.rs](../../rust/crates/kit-math/src/school/fraction.rs), [arith.rs](../../rust/crates/kit-math/src/school/arith.rs), and [subst.rs](../../rust/crates/kit-math/src/school/subst.rs) (now proved and connected to [rational.rs](../../rust/crates/kit-math/src/rational.rs) and the pure-rational fast paths in [kit-dsl/src/lib.rs](../../rust/crates/kit-dsl/src/lib.rs); general non-rational DSL paths remain to prove or check). Checking a sum is as hard as finding it, so no checker can stand in for these. Everything else rests on them.
2. **Prove one checker for each kind of claim.** A root is checked by substitution and a count of roots. A factorization is checked by multiplying back. A quotient is checked by `a = bq + r` with `0 ≤ r < b`. An ordering is checked by sortedness and equal contents. The engine returns an answer only after its checker accepts it. The 74-line step checker in [replay.rs](../../rust/crates/kit-math/src/school/replay.rs) already has such a proof.
3. **Let tests stay tests.** The Rust, Node and Python suites find a solver that refuses too much. Never count a passing example as a guarantee.

Four things stay outside under any choice: whether the engine finds an answer at all, which tests measure. The compiler and the WebAssembly runtime. The translation from Rust to Lean. Whether a story was modelled faithfully.

### What exists today

Be exact about this, because “Grades 7 and 8 are done” has been said and is wrong.

- **Five benchmarks have reviewed lesson-linked proof evidence:** MA.7.AR.2.1, MA.7.AR.2.2, MA.8.AR.2.1, MA.8.AR.2.2 and MA.8.AR.2.3. They cover one-step and two-step linear equations and inequalities, and `x² = n` and `x³ = n`. Lean proved the Rust that reads and solves those forms, the second row of the table. The linear core computes with [the kit’s own proved fractions](../../rust/crates/kit-math/src/school/fraction.rs) from raw input bytes through solving, teaching and step checking (conditional on the Rust calls returning); display reduction, size capping and the general reader remain outside the proof.
- **28 of 84 capabilities now have proved Rust checkers or solvers** (completing every capability dependency for **170 of 635 benchmarks** in `standards.py --order`, though reviewed lesson examples and benchmark-level links in [reviewed.py](../../tools/standard_audit/reviewed.py) remain at those 5 benchmarks until lesson-level checks are reviewed). Proved checkers now run in the product across linear steps, exact rational arithmetic, ordering/absolute value, Euclidean division/GCD/LCM/factor product/parity, proportions/unit rates/percents/rounding, place value/mixed numbers/decimals/counts/partitions, pure-rational substitution and relations, and units/dimensions/clock/elapsed time/money.
- **The other 56 capabilities (465 benchmarks in `--order`) remain unproved.** Ordinary tests cover their calculations.
- **What is proved is one list:** [Claims.lean](../../tools/standard_audit/rust_proof/Claims.lean) states 68 claims, each with its meaning in plain words, and every proof run has Lean’s own judge accept them. Forty-one of them hold directly for [the kit’s own fractions](../../rust/crates/kit-math/src/school/fraction.rs) and machine-integer/rational checkers and evaluators, including the end-to-end linear lesson claim and the pure-rational expression/substitution evaluators. Two hold for every exact implementation of numbers. The earlier 25 use a mathematical fraction model in place of the number type. The standards map cites these claims and nothing else. A capability counts as proved when its claims are in that list.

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

The first two fit together: the runner is the gate, the kept install is the workbench. The runner is not built. It cannot be tested without pushing, and adding it to a public repository is the owner’s decision.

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
