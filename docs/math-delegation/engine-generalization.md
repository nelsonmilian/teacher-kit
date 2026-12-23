# Engine generalization and capability consolidation — deferred note

Recorded 2026-12-22. Do this after the current coverage work (five-state K-12 delivery) is finished. Not started.

## Context

During the Florida high-school pilots (MA.912.NSO.1-4, AR.1) six standards stayed planning-only because the engine computes the values but no proved capability certifies the work:
- MA.912.NSO.1.3, 1.5: algebraic radicals and rational exponents (no proved equivalence checker with domain and absolute-value handling; multi-term radical sums outside the proof).
- MA.912.NSO.1.6, 1.7: logarithms (`log` has no implementation proof; no log checker).
- MA.912.NSO.3.5: 3D vectors (proved vector checkers are 2D only).
- MA.912.AR.1.1: identifying and interpreting expression parts (context meaning is teacher-judged; keep rubric).

Other recorded gaps (not proved-checker gaps): picture checks for number lines, shading, data displays, piecewise, polar graphs; answer-box form limits (e.g. complex `1/2+5/2i`, tuple `(2, 1)`).

## Goal

Prefer a few generalized proved checkers in Rust (with Lean proofs and the runtime call-site audit) over one checker per standard, so one proof unlocks many standards across FL, CA, MA and TX.

## Observations

- The 84 capabilities (64 proved) are curriculum labels/routes; the underlying Rust checker families are already fewer (`check_same`, `check_poly_eq`, `check_int_pow`, `check_order`, `check_dot_eq`, `check_vec2_*`, `check_mat2_*`, `check_system_2x2`, `check_slope`, `check_dist_sq`, `check_interval_mem`, ...). Consolidating labels is a map refactor (`capability_routes.tsv`, `us-fl.best-math-2025.review.json`, `capabilities.tsv`, docs), not a Lean job.
- Candidate primitive families (~8-12 instead of 84 labels):
  1. exact-value equality on `Ratio` (count, place, represent, add, multiply, remainder, factors, round, absolute, ratio, percent, units, money, time, scientific, missing, truth)
  2. ordering and intervals (order, real.order, inequalities, rays, halfplanes, compound, optimize)
  3. symbolic identity: polynomial identity generalized to rational functions, radicals, rational exponents and logs with domain guards (expr, rewrite, power, polynomial, quadratic, radical, rational.expr, equivalence, express, plus the log/radical gaps)
  4. linear algebra: dot, matrix, system, vector (line, linear.solve/balance/ray/read/step/row, system, matrix, vector, transform)
  5. geometry: distance, slope, dot, angle, area/volume (shape, angle, perimeter, area, solid, plane, pythagoras, similar, circle, conic, trig, polar, motion)
  6. data/statistics (frequency, summary, association, probability, enumerate, distribution, inference, plot.data)
  7. logic and sets (truth, logic, induction, sets, network, voting)
  8. calculus (limit, differentiate, integrate, diffeq)
  9. sequences and functions (sequence, function, transform.function, compose, roots.solve/read, nonlinear)
- Proof economics: one generic checker proved once (rational-function identity, domain-aware exponent/log equivalence, n-D vector ops) replaces several special-case proofs and unlocks the gaps above. Each generalized checker still needs its Lean proof and the runtime call-site audit, and the map must be updated so credit accounting stays honest.

## Next step when resumed

Produce a consolidation map: group the 84 capabilities by underlying proved checker, count how many standards each group carries across the five catalogs, name the minimal primitive set, and rank the 2-3 generalizations worth proving first (by standards unlocked per proof). Then the owner picks which to build in Rust + Lean.

## Open-problem evaluation: interactive prototype (deferred)

Recorded 2026-12-22. Not started.

Many open / rubric-only problems ask for a making, drawing, sorting or measuring action rather than a single typed answer (e.g. MA.2.DP.1.1 fish-row tally marks, MA.5.AR.3.2 make-table, MA.K.GR.1.3 sort, MA.8.DP.1.3 draw-fit, MA.K.M.1.3 crayon-cubes). An interactive widget (game / active simulation) can turn such an action into structured state (marks placed, table cells, group assignments, snapped line endpoints, placed unit blocks) that the existing checker can read and verify against the kept values, giving proof credit without inventing a typed-answer fiction. "Explain why" criteria stay rubric-graded or need a judge (see the Claude-teacher / Pi-student loop pilot, /tmp/kit-delivery.0XJfOe/judge-pilot/REPORT.md).

Next step: prototype 2-3 widgets in scratch (tally grid, table fill, shape sort) and have the engine check the produced state against the existing kept values. Do not let a simulation replace a stronger required action (a "draw and explain" task keeps the explanation teacher-graded). This is product/engine work, not a pack edit.
