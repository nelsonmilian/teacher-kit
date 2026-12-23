# The standards map and the proof of the Rust engine

[The plan](../../docs/math-delegation/by-capability.md) · [What Lean proves about the Rust code](rust_proof/README.md) · [The capability map](../../docs/math-capabilities.md) · [MA.7.AR.2](../../docs/ma7-ar2.md) · [MA.8.AR.2](../../docs/ma8-ar2.md)

**Lean proves the Rust engine, and the assistant that makes a lesson calls the engine for every calculation.** That is the one system for the engine’s correctness. This folder holds what it needs: a map that says what each Florida benchmark requires and which proofs it rests on, and the proofs. Nothing here checks one answer at a time. A check of examples is a test, and the tests live in `tests/`, `web/test/` and the Rust crates.

| Part | Files | What it does |
|---|---|---|
| The map | [standards.py](standards.py), [us-fl.best-math-2025.review.json](frameworks/us-fl.best-math-2025.review.json), [capabilities.py](capabilities.py), [capabilities.tsv](capabilities.tsv), [capability_routes.tsv](capability_routes.tsv) | Says what each of the 635 benchmarks requires, which of 84 capabilities it needs, and which theorems about the Rust code it rests on |
| The evidence | [examples.py](examples.py), [example_report.mjs](example_report.mjs), [the packs](../../tests/fixtures/k8) | Holds a benchmark’s worksheet pack to the contract below before a review may bind a proved capability to it |
| The proofs | [rust_proof](rust_proof/README.md) | Translates the Rust source into Lean on every run, checks 360 named results about the Rust code plus 16 results of the specification, and has Lean’s judge accept [the 152 claims](rust_proof/Claims.lean) the map cites |
| The drafts | [dispatch.py](dispatch.py) | Has Pi draft what a standard requires, for a reviewer to correct |

Run from the repository root with Python 3.11+ and Node 20+. Generated files go under the ignored `dist/` folder.

## See what is proved and what comes next

```sh
python3 tools/standard_audit/standards.py
python3 tools/standard_audit/standards.py --plan MA.7.AR.2 MA.8.AR.2
python3 tools/standard_audit/standards.py --impact linear.solve
python3 tools/standard_audit/standards.py --order
python3 tools/standard_audit/standards.py --export dist/proof-map
```

The first command checks the index and writes `dist/standard-audit/standards.json`. To keep the implementation proof metadata in that file, add `--rust-report dist/standard-audit/rust-proof.json`. Without a report, the command writes an index with no implementation proof metadata. For a check that leaves the saved map alone, use `--plan`, `--impact` or `--order`. `--plan` gives the union of the work for the codes named. `--impact` lists every benchmark that uses one capability. `--order` ranks the unproved capabilities by how many benchmarks each next proof would complete. `--export` writes `capabilities.html`, `standards.json`, `benchmark-plan.csv` and `capabilities.csv`, a map that opens without the repository.

A benchmark has a proof link only when [us-fl.best-math-2025.review.json](frameworks/us-fl.best-math-2025.review.json) binds it to a capability and [capabilities.py](capabilities.py) binds that capability to named theorems. Of 635 benchmarks, **278 have links**. Five use lessons the engine generates and 273 use their own worksheet packs (88 checked in full and 185 with a rubric). Twenty more have a pack [a reader judges in full](#a-reader-judges-what-code-cannot), which links no claim. Across these 293 packs, code works out 1,064 answers and a reader judges 425 open problems. All 298 K–8 benchmarks have reviewed examples, and the [K–8 review](../../docs/math-delegation/k8-pack-gaps.md) gives the evidence by grade band and why each of the 20 rests on a reader. A proposed route in [capability_routes.tsv](capability_routes.tsv) earns no credit on its own.

## Bind a benchmark through a worksheet pack

A link says this much and no more: for the problems the review names, the answer the key prints was worked out by Rust code that passed a Lean-proved checker of the bound capability. With the answer box on, it also says the answer box’s grader takes or refuses the listed responses as the review expects. It does not say the benchmark is covered. Each entry’s `remaining` says what the examples leave open.

The evidence is one pack for one benchmark, `tests/fixtures/k8/<code>.toml`, with `checker = "dsl"`, and a line for each checked problem in [responses.tsv](../../tests/fixtures/k8/responses.tsv) for the answer box. Name the file under `pack_files` in `frameworks/us-fl.best-math-2025.manifest.json`. In `frameworks/us-fl.best-math-2025.review.json` the entry names the pack’s problems under the actions Florida requires:

```python
bound=["add"], examples={"add": ["sum", "mixed-sum"], "subtract": ["difference", "regroup"]}
```

`standards.py` refuses the binding unless every rule holds.

The answer box, the page students answer on screen, is kept as it is and off by default ([the tiers](../../docs/architecture-tiers.md)). The rules marked *with the box on* hold only with `KIT_ANSWER_BOX=1`, which `python3 tools/check.py --answer-box` sets. Off, no grade is asked, `responses.tsv` is not read, and its tests are skipped with a reason. The Rust checker still refuses a trap the key would take as right.

| Rule | What refuses it |
|---|---|
| The pack is the benchmark’s own | It cites another benchmark, or holds a problem the review does not name |
| Every required action group has a problem | A group under `requires` with no checked or rubric example, or an example under an action Florida does not require |
| The pack gives a range of examples | Fewer than three problems or three different forms, or a problem in parts |
| The shipped checker confirms all of it | Any problem with an error or a doubt, in the WebAssembly binary the page ships |
| Two ways reach the answer | A checked problem with no `cross_check` |
| A known mistake leads elsewhere | A checked problem with no `trap`; with the box on, a trap value the answer box takes |
| With the box on: the answer box grades as reviewed | A checked problem with no line in `responses.tsv`, a stated answer or an `also` response it does not take, or an `avoid` response it takes |
| With the box on: a form that is asked for is enforced | A checked problem with `response` and no right value in another form among its `avoid` responses |
| The check ran the capability | A checked problem whose `check` passes no proved checker of a bound capability, or a bound capability that no checked problem exercises |

The last rule reads what the engine reports. As a check runs, the engine records each proved checker its work passes, by the name the Rust source calls it, and the report gives them for each problem under `certified`. A proved evaluator that works a whole expression names each operation it carried, as `eval_subst:add`. For a capability tied to a particular operation, the operation must appear in the trace. Reading a written number names nothing. A capability counts as exercised when one of its own checkers is there: the Rust function each of its claims is about, `check_same` left out because every value passes it on leaving the proved code.

What a check passed is where a binding starts and never where it ends. A helper passes the checks of the sums it works with inside, so `rounded(65, 10)` names `check_sum` too. The names show the proved code ran. The reviewer still says what the problem is about, and binds nothing the problem is not about.

Tests also stand beside the contract, in [test_example_contract.py](../../tests/test_example_contract.py) and [test_pilot_in_browser.py](../../tests/test_pilot_in_browser.py). A `cross_check` is a second way to the answer in the same engine, so SymPy works the check, cross-check and trap of every checked problem again with its own numbers, units and geometry. With the box on, each pack is built into the page students use, where a browser types the right answers, the trap answers and the answers to refuse into the answer box. For every pack with open problems, a browser opens the teacher's key and finds what to look for under each open problem. The browser gate covers two packs (one checked in full and one with a rubric). The remaining pack tests run in the browser sweep, which `python3 tools/check.py --sweep` and `--release` run.

### A reader judges what code cannot

Some of what Florida asks is not a value a check can work out: a drawing, a sort, a spoken count, an explanation, a point on a graph. Such a problem is marked `open = true` in the pack, and the entry names it under `rubric` instead of `examples`:

```python
bound=["add"], examples={"solve": ["sum", "difference"]}, rubric={"explain": ["why"]}
```

An open problem has no answer to type and no line in `responses.tsv`. In the pack's language it gives the `work` a student does, the `hints` and a `look_for` list of what a reader checks the answer against. `standards.py` copies those lines into the entry's `criteria`, and the key prints them under **What to look for**. An open problem may ask for a graph. Binding a required graph as a checked example needs a derivation. A checked problem may also be named in the rubric when a reader judges its working and it gives substantive criteria.

Each benchmark's evidence takes one of three forms, and the [capability map](capability_map.html) keeps them apart:

| Evidence | `bound` | `examples` | `rubric` | What it shows |
|---|---|---|---|---|
| A pack | one or more capabilities | every problem | none | Code worked every answer |
| A pack and a rubric | one or more capabilities | the checked problems | the open problems | Code worked the checked answers, and a reader judges the rest |
| A rubric alone | `[]` | `{}` | every problem | A reader judges every answer, and no proof claim is linked |

The contract holds the line between them. A checked problem must be named in `examples`, where its check is held to the rules above, and an open problem only in `rubric`. A `review` tag such as `explain` or `graph` needs a rubric. A pack with no checked problem binds nothing, so a rubric alone never earns a proof link.

For `linear.solve`, `linear.balance`, `linear.ray` and `roots.solve`, `example_report.mjs` asks the shipped WebAssembly solver for the certificate of an `isolate(...)` or `power_roots(...)` statement called in `check`. It names a path from `actions.SOLVER_PATHS` only when the solver accepts the statement, the problem text prints the same statement in math delimiters, and the answer rests on the live solver call (a call in a comment or discarded binding counts for nothing). Reader-only capabilities such as `linear.read` and `roots.read` have no checker a pack check can pass.

## Prove the Rust engine

On Apple silicon macOS, install the pinned Lean, Mathlib, Aeneas and Rust nightly once. They take 6 to 8 GiB.

```sh
python3 tools/standard_audit/rust_proof/reproduce_macos.py --fetch --keep
```

After that, this runs the regular checks and then the proof, and downloads nothing.

```sh
python3 tools/check.py --proof
python3 tools/check.py --release
```

`--release` is the gate before a release. It runs every check with the browser gate and the full browser sweep, then the full proof with its 48 controls, written to `dist/standard-audit/rust-proof.json`, then builds the maps from that record. The record names every file it was proved from, the runtime that calls the checkers included, so a record that is still fresh is not proved again and takes under a second. A changed file makes it stale, and the gate proves again, about half an hour on a 16 GiB Mac. The maps refuse a record that does not match the checkout. Edit no proved or runtime file while a proof runs.

To save a record of a run and show it in the map:

```sh
python3 tools/standard_audit/rust_proof/reproduce_macos.py --keep --report dist/standard-audit/rust-proof.json
python3 tools/standard_audit/standards.py --export dist/proof-map --rust-report dist/standard-audit/rust-proof.json
```

[The proof guide](rust_proof/README.md) says what is proved, for which inputs, and where trust remains.

## Draft what each standard requires

**A draft is a proposal for a reviewer.** [The dispatcher](dispatch.py) gives Pi one standard at a time with Florida’s own text and asks what the student must do. It checks the shape of each reply here and keeps every reply in `dist/math-work`. Nothing is sent without `--run`.

```sh
python3 tools/standard_audit/dispatch.py --fetch
python3 tools/standard_audit/dispatch.py --run --limit 144 --max-cost 0.60
python3 tools/standard_audit/dispatch.py --run --retry
python3 tools/standard_audit/dispatch.py --run --second --limit 144
python3 tools/standard_audit/dispatch.py --review
python3 tools/standard_audit/dispatch.py --sheet --parents MA.4.FR.2 --include-reviewed
python3 tools/standard_audit/dispatch.py --entries MA.4.FR.2
```

The first command downloads the pinned July 2025 edition and counts the saved replies. It needs `pdftotext` from Poppler. The second sends the standards that have no reply yet, four at a time. It starts no new round once the reported spending reaches the limit, and it stops when a whole round gets no reply. The third sends again the ones with no well-formed reply. The fourth asks once more for each standard that has one draft, so there are two readings to compare. The configured Pi provider receives Florida’s text and the fixed instructions. It receives nothing from the checkout.

`--review` writes `dist/math-work/review.html`. The page sets each draft beside Florida’s text, clarification by clarification. It marks a benchmark when the two readings count the required actions or choices differently. Start with the marked benchmarks: Pi read the same text two ways. A reply to an earlier wording of the instructions is kept as history and never compared. `--sheet` prints the same review as plain text, for a reviewer that is a model. `--entries` prints a standard’s drafts as JSON records for [us-fl.best-math-2025.review.json](frameworks/us-fl.best-math-2025.review.json). `--review` and `--sheet` show only standards that wait for a review unless you add `--include-reviewed`.

To move a standard into the index, paste its JSON entries into [us-fl.best-math-2025.review.json](frameworks/us-fl.best-math-2025.review.json) and correct each one against Florida’s text. Rewrite the line marked `DRAFT` as what a check must still establish. The index refuses an entry that still carries the mark, so a pasted draft never counts as a review. A standard is in the index when all of its benchmarks are.

### How the reviewer decides

Florida’s text is the authority. Read it first, then the draft.

- **One group for each product the student hands in or decides.** Verbs make groups and objects make scope: “add and subtract fractions” is `add` and `subtract`, and “find the area of rectangles and triangles” is `find the area`.
- **One verb in one clause with several answers of one kind is one group:** `identify domain and range`. A repeated verb or a new sentence makes another group. Different forms of one answer are separate groups: `symbols` and `graph`.
- **A choice is only what Florida lets the student choose.** An “or” that lists what is given, or cases the task sets, is not a choice.
- **What is given and every condition go in scope.** So do the number limits, each checked against the text.
- **A clarification adds a group only when it says what the student must produce or decide.** “Instruction includes” describes teaching. An example illustrates.
- **`remaining` is the reviewer’s own sentence:** what a check must still establish beyond a computed answer. Say so when a reader must judge the product, and when Florida leaves a convention open.

### What the first full run showed

On December 15, 2026 the strongest model approved all 618 waiting benchmarks this way. It kept the structure of Pi’s draft for 531 and changed it for 87. Where Pi’s two readings differed, 33 of 61 drafts changed. Where they agreed, 54 of 557 did. So read twice and start with the disagreements. The control line now compares every draft with its approved entry, and it compares only how many actions are required and how many choices each allows.

Before the instructions separated conditions and given inputs from actions, drafts matched 9 of the 17 benchmarks reviewed earlier. After, they matched 16.

## Human sign-off

[signoff.py](signoff.py) and [signoff_page.html](signoff_page.html) let a registered human reviewer read each problem with its real worksheet and answer key, record structured approvals, and write them safely into `tools/standard_audit/frameworks/<framework>.attestations.json`.

```sh
python3 tools/standard_audit/signoff.py --framework us-fl.early-learning-math-2017 --page
python3 tools/standard_audit/signoff.py --framework us-fl.early-learning-math-2017 --check answers.json
python3 tools/standard_audit/signoff.py --framework us-fl.early-learning-math-2017 --apply answers.json
python3 tools/standard_audit/signoff.py --framework us-fl.early-learning-math-2017 --withdraw-stale
```

- **What a signature means:** a named person read the problem, its instructions, hints, rubric criteria (when open), and rendered worksheet/key, and confirmed it matches the standard. It does **not** mean the problem was tried with children.
- **What gets published:** this repository is public. Reviewer names, dates, provenance notes, and optional notes are committed to `attestations.json`. Signers must choose the name they want published and **must not mention students**.
- **Registering reviewers:** `--apply` never adds a reviewer name automatically. The owner adds each real person to top-level `"reviewers"` in its own commit. Words blocked by the automated-reviewer guard (such as `system`, `audit`, `self`, `Claude`, `Pi`, `Bot`) are refused in names and provenance; reword them (for example, avoid `"school system office"`).
- **No pre-filled approvals or rejections:** the offline page (`dist/signoff/<framework>.html`, ignored by git) starts with nothing ticked or quoted and has no "approve all" button. A `rejected` record stops the audit, so the tool refuses `rejected` and instead records **Needs a fix** entries in `dist/signoff/to-fix.md` (removing any prior approval for that problem so the audit stays green).
- **Withdrawing stale signatures:** editing a signed problem or requirement causes `stale_review`. Run `--withdraw-stale` to list and remove stale human signatures so the audit passes again until re-signed.
- **Freeze during signing:** freeze packs, routes, review records, catalog text, and `CONTRACT_VERSION` while a framework is being signed — changing any of them voids the corresponding signatures.
- **Rebuild maps after signing:** the maps and verification matrix record the hash of `attestations.json`, so after real signatures land run `python3 tools/standard_audit/standards.py --export dist/standard-audit --rust-report dist/standard-audit/rust-proof.json`.
