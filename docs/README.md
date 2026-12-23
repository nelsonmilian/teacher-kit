# Teacher Kit documentation

Read this documentation as a website: run `python3 tools/build_docs.py --out _docs` and open `_docs/index.html`, or run `python3 tools/build_docs.py --serve` to build and serve it locally.

[Capabilities and upcoming work](capabilities/README.md)

- [Planning and authoring](capabilities/authoring.md)
- [Math engine](capabilities/math-engine.md)
- [Grading and verification](capabilities/verification.md)
- [Rendering](capabilities/rendering.md)

## Current work

Start with the [current implementation plan](typed-math-implementation.md)
and [session handoff](handoff-claude.md). Both stay at the top level so
running sessions can keep using the same paths.

## Earlier plans

The current implementation plan takes precedence over these notes.

- [CAS simplification audit](plans/cas-simplification-plan.md)
- [Verifying proposed solution steps](plans/verified-steps-plan.md)
- [Validation consolidation](plans/consolidation-plan.md)
- [Standards evidence](plans/generalization-implementation-plan.md)
- [Five-phase implementation](plans/overnight-five-phase-plan.md)

## Reviews

- [Code reduction and migration](reviews/code-reduction-review.md)
- [Math engine proofs and runtime checks](reviews/math-engine-proof-wiring-review.md)
- [Claude follow-up](reviews/claude-followup.md)

## Specifications

- [Teacher Kit MCP](specs/mcp.md)

## Deferred ideas

- [Download standards from their source](future/standards-sources-and-import.md)
- [ML, AI and transformer curriculum](future/future-ml-curriculum.md)
