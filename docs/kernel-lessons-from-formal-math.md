# Kernel lessons from formal math

**Decision.** Keep one pinned proof library. Review claims independently by family. Give the right to mark an answer verified only to a checker proved sound for that exact claim.

## Observed in the local copies

- **OpenAI** describes 821 manuscripts in 386 families as raw research, with about 42% of top-line results formalized. Its Lean README recommends selective builds of one library. Its v0.4 catalogue lists sources and declarations and records review as unchecked. Comparator instructions specify additional verification. A catalogue entry alone establishes no verification result.
- **Anthropic** documents isolated Lake projects with separate pins and changed-project CI. Its comparator workflow uses lean4export, nanoda and landrun. In `zeta23`, Challenge fixes 17 statements, Solution proves them, and comparator.json lists theorems and allowed axioms. The catalogue reports author review of the statements. The repository explicitly exempts one project from automatic verification.

These are repository observations. No external proof builds were replayed.

## Adopt in Teacher Kit

1. **Freeze the claim first.** Keep Challenge and Proved separate. Require independent math review of definitions, quantifiers, domains and completeness before accepting changes. Compare named theorems against the reviewed statements. Allow only propext, Quot.sound and Classical.choice. Ban sorry outside trusted challenges. Keep independent kernel replay and sandbox untrusted proof builds on Linux.
2. **Check the actual answer.** Search emits a versioned witness bound to the typed problem, assumptions, result and claimed scope. Prove in Lean that acceptance by the translated production Rust checker implies that claim. Replay locally in WASM, including after deserialization. Only the checker can construct a verified value. Failed checks return unknown. Show the interpreted input and preserve conditions through rendering.
3. **Pilot with Sturm.** Verify square-free reduction, signed remainders, endpoint and infinity variations, one root per disjoint interval and total coverage. Reject a missing interval or altered polynomial. Opposite endpoint signs alone cannot certify uniqueness.
4. **Publish by claim.** Link each textbook statement and student action to a stable family/claim ID, Lean declaration and comparator config in a catalogue. Keep checker version, build hashes and replay evidence alongside it. Generate worked steps from checked instances. Track statement review, theorem replay, instance checks and prose review separately. A proved answer cannot certify a diagram or explanation.
5. **Gate releases.** Recheck changed families and all dependents on pull requests. Invalidate stale evidence on shared changes. Require clean full replay and mutation controls before publication. Skip per-exercise Lake projects, manual-only release exceptions, classroom Lean installs and chapter-wide proof badges.
