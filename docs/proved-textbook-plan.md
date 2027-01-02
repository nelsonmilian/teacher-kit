# Proved textbook plan

Status: 2027-01-02. Goal: generate a textbook whose answers and worked steps are proved or
certificate-checked, suitable as an answer key. The strict DSL and exact engine remain the
foundation; the proof kernel is extended deliberately, not bypassed.

## 1. Objective and boundary

Every textbook item has:
- a frozen task: givens, assumptions, units, requested form, allowed operations;
- worked steps: each names a rule, operand identities, result as written, exact value,
  domain conditions and certificate;
- a final answer checked against the stated answer and form;
- a status: `proved`, `certificate-checked`, `refused`, or `reader-judged`.

"Fully proved" means every mathematical answer and step is covered by a proved checker or an
accepted certificate. Reader judgment is reserved for nonmathematical content only; every
mathematical assertion in the key requires fresh replay against a proved checker. Pending
approvals, stale proofs and unknown verdicts block publication. Prose, diagrams and pedagogy
are reviewed separately and labelled.

Non-goals: per-exercise Lean projects, blanket chapter-wide "proved" badges, classroom Lean
installs, manual-only release exceptions, general CAS claims, and deciding undecidable
`exp`/`log` zero-equivalence.

## 2. Kernel architecture

Boundary: **untrusted search -> typed certificate -> independently verified checker ->
immutable certified value**.

1. **Claim catalogue.** One catalogue entry per claim family: stable ID, mathematical
   statement, domain/assumptions, Lean declaration, checker, allowed axioms
   (`propext`, `Quot.sound`, `Classical.choice`), comparator/replay configuration, build
   hashes, review state. Review states are separate: statement review, theorem replay,
   instance checks, prose review.
2. **Challenge / Proved separation.** Keep the reviewed statement (Challenge) separate from
   the proof/checker (Proved). No `sorry` outside trusted challenge files. Statement changes
   require independent math review before acceptance.
3. **Typed certificates.** Certificate structs have private fields, no derived
   deserialization, and validating constructors only. Deserialization runs the checker.
   The evaluator accepts certified types, not raw tuples. Failed checks return unknown or
   refusal.
4. **Proved checkers in the kernel.** Rust checkers are translated/proved through the
   existing Aeneas/Lean path; runtime uses the same production checkers. Lean proves:
   accepted certificate implies the stated mathematical property.
5. **Replay.** Replay certificates in native Rust and WASM, including after serialization.
   An independent kernel/sandbox (comparator-style: `lean4export`, independent checker,
   sandbox) is used for release proof replay where applicable.
6. **Freshness.** Any shared-kernel change invalidates dependent evidence. Recheck changed
   families and dependents; full replay and mutation controls before publication.
7. **Proof record.** Lean reruns need owner approval. Stale evidence is recorded as pending,
   never presented as current.

## 3. Certificate families (order)

| Order | Family | Certificate / checker |
| --- | --- | --- |
| 1 | Step chains (textbook first) | Typed rule replay bound to frozen givens, assumptions, preceding step IDs and the exact displayed operation; check every transition and derive the complete answer independently of the supplied key; reject swapped steps, substituted tasks and altered rendered signs |
| 2 | Algebraic roots | Square-free reduction, Sturm recurrence, endpoint/infinity variations, one root per disjoint interval, total coverage; reject missing interval or altered polynomial |
| 3 | Periodic trig | Exact residues, period, branch completeness, typed exclusions enforced by membership |
| 4 | Exponential inequalities | Base positivity, monotonicity direction, threshold identity, endpoint inclusion |
| 5 | Polynomial algebra | Expanded form, factor product, factor completeness; existing product checker extended |
| 6 | Step chains (general) | Typed rule replay, operand identity, domain preservation, solution-set equivalence, final-form completeness |
| 7 | Calculus | Derivative identity, antiderivative/definite integral, guarded limit transformation, convergence/remainder witnesses |
| 8 | Geometry/units/matrices | Dimensional consistency, exact conversion factors, algebraic identities, matrix residuals and rank |
| 9 | Bounds | Binomial recurrence, modular repeated-squaring trace, resource bounds |

B3 batch 1 (exact roots, exponential inequalities, periodic trig) is currently untrusted
search until these certificates land. No new math family is added without its certificate.

## 4. Textbook pipeline

1. **Item schema.** Task binding, steps, answer, conditions, units, requested form,
   certificate references, review status, localisation keys.
2. **Step rules.** A rule catalogue with specification, inputs, result form, domain
   preconditions, witness and proved checker. A correct final value with a wrong operation
   or missing required intermediate form gets no step credit.
3. **Generator.** Author writes item plus solution skeleton; engine checks each step and
   emits typed certificates; generator produces the teacher key only when every step is
   certified or explicitly reader-judged.
4. **Answer key.** Teacher edition includes per-step rule, exact value, conditions and
   certificate ID; student edition omits keys. No unlabelled steps.
5. **Prose.** Generate step wording from accepted operations and localise from templates;
   unchecked prose stays outside verified lines. Diagrams are checked by their own rules.
6. **Refusal path.** Missing certificate, lost root, missing condition, wrong form, dead
   work or unrelated computation fails the build with a specific diagnostic.

## 5. Topic rollout

- **Unit 1 (pilot):** grade 6-8 arithmetic, fractions, decimals, percent, and one-variable
  linear equations/inequalities. Must reach 100% proved-step coverage before expanding.
- **Unit 2:** expressions, polynomials, expand/factor, exponents and roots.
- **Unit 3:** linear systems, inequalities, proportional reasoning.
- **Unit 4:** geometry, measurement, units, data/statistics.
- **Unit 5:** functions, calculus identities, series (certificate-checked).
Each family enters only when its checkers are proved, mutation-tested, replayed in
Rust/WASM, and catalogued.

## 6. Roles

- **Orchestrator (me):** plan, contracts, claim catalogue, integration, gates, evaluation,
  heartbeat monitoring.
- **Neon (builder):** certificate types, checkers, generator, schema, tests, WASM/CLI.
- **Astra (math expert):** statement review, domain/completeness rules, independent
  mathematical validation, edge cases; budget-aware short turns.
- **Owner:** approves Lean reruns/release gate; resolves policy decisions.

## 7. Milestones

- **M0 (now):** freeze B3 expansion; review/commit existing search work as untrusted;
  adopt kernel lessons; write claim catalogue skeleton.
- **M1:** certificate architecture; step-chain certificate first for the textbook pilot,
  then the Sturm root certificate checker; adversarial tests reject swapped/substituted
  steps, missing/extra/wrong roots; replay in WASM.
- **M2:** textbook schema, step-rule catalogue and generator on Unit 1; every step carries
  certificate or reader-judged label.
- **M3:** Unit 1 answer key generated and gated at 100% proved-step coverage; proof record
  fresh after owner approval.
- **M4:** Unit 2 families (polynomial algebra, exponents/roots) with certificates.
- **M5:** Units 3-5 in order; each gated by claim catalogue and release checks.

## 8. Gates and metrics

Gates before publication:
- full `KIT_PROFILE=/tmp/kit-empty-profile python3 tools/check.py`;
- Rust/WASM parity and replay after deserialization;
- mutation controls for every new checker; all kill;
- independent oracle (SymPy) on generated families;
- claim catalogue complete for every shipped step; no stale evidence;
- no `sorry` outside trusted challenge files; allowed axioms only.

Metrics:
- proved-step coverage per unit and per benchmark;
- claim coverage and statement-review state;
- mutation kill rate; refusal rate; oracle agreement;
- eval accuracy and refusal rate on pinned qwen4 runs, reported separately from proof coverage.

## 8a. Review amendments (Astra, 2027-01-02)

1. **Publication loophole:** reader judgment covers nonmathematical content only. Every
   mathematical assertion in the key needs fresh replay against a proved checker; block
   pending, stale and unknown verdicts.
2. **Step-chain certification first for the textbook pilot:** bind witnesses to frozen
   givens, assumptions, preceding step IDs and the exact displayed operation; check every
   transition and derive the complete answer independently of the supplied key; reject
   swapped steps, substituted tasks and altered rendered signs.
3. **Catalogue individual claims:** version each rule, hypotheses, conclusion, completeness
   guarantee, theorem and checker. Require independent statement approval and matching
   source, proof and shipped artifact hashes.
4. **Freeze Unit 1 before generation:** enumerate supported layouts and required forms;
   include unlike denominators, percent bases, rounding ties, negative scaling, all/no
   solutions. Count every planned item; missing or refused items block 100% coverage.
5. **Strengthen family contracts:** check original polynomial signs across repeated roots;
   handle exponential base one and nonpositive targets; specify factorization domain and
   irreducibility; require integrability across the whole interval before endpoint
   subtraction.

## 9. Immediate next actions

1. Keep B3 batch 1 as untrusted search; do not advertise it as proved.
2. Build the certificate boundary and prove the Sturm root checker first (Astra's pilot).
3. Create the claim catalogue skeleton and Unit 1 step-rule list.
4. Review the plan with Astra; adjust before implementation.
