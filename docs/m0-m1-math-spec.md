# Florida B.E.S.T. workbook · M0–M1 math specification

## M0 · Freeze five English items

Use `tests/fixtures/k8/<benchmark>.toml` at `e7f07cc`. Preserve each prompt and work instruction. All five are required, in order, over real x. The Florida review links these packs to linear capabilities. Each worked line still needs its own evidence.

| Benchmark / item / layout | Required work | Answer box |
|---|---|---|
| MA.7.AR.2.2 / shift-scale / direct | 3x+2=5 → 3x=3 → x=1. Check 3·1+2=5. | `1` |
| MA.7.AR.2.1 / negative-scale / direct | 5/6 ≤ (−2/3)x → −5/4 ≥ x → x ≤ −5/4. Explain both reversals. | `x <= -5/4` |
| MA.8.AR.2.1 / rational / backwards | x/2+3=2x−3/2 → 3=3x/2−3/2 → 9/2=3x/2 → 3=x → x=3 | `3` |
| MA.8.AR.2.1 / every / always | 2(x+1)=2x+2 → 2x+2=2x+2 → 2=2 | `all` |
| MA.8.AR.2.1 / none / cases | 2(x+1)=2x+3 → 2x+2=2x+3 → 2=3 | `none` |

## M1 · Required claims in claim_catalogue.json

**1. step_chains.linear.v1 · check_step_chain.** For rational affine rows, simplify by coefficient identity, add/subtract the same term, or scale both sides by a nonzero rational. Reverse order on negative scaling, side swap or subtraction from a common constant. Preserve strictness and the full real solution set. Replay ≤16 linked moves from the frozen row. Independently eliminate to verify the final set and requested form. Check substitution separately. Accept all five traces, reject zero scaling, changed endpoints, missing operations and classification from one sample.

**2. algebraic_roots.sturm.v1 · check_sturm_roots.** Separate kernel pilot. For canonical rational P of degree 1–16, check P=GS, G divides P′, and Bézout coprimality of S,S′. Replay positive-scaled negative remainders from S,S′ with decreasing degrees to a nonzero constant. Ignore zero signs in variation counts. Require nonroot bounds matching variations at ±∞. Ordered disjoint exact roots or open brackets with nonroot endpoints and variation drop one must exhaust the global count. Accept x³−3x+1 in (−2,−1),(0,1),(1,2), (x−1)² once and x²+1 with none. Reject altered P, overlapping or missing brackets, and sign-only evidence.

## Neon review checklist

- [ ] Private certified fields. Decode bounded witnesses only. Recheck version, external task, assumptions, variable and form on Rust/WASM round trips. Reject task replacement even with internally consistent evidence.
- [ ] Reject duplicate or reordered IDs, forged signs and altered operands. Match every printed line, rule and answer to replayed evidence. Require 5/5 with no reader exceptions.
- [ ] Bind each rule to a reviewed theorem and fresh checker build. Both family proofs remain pending. Block publication. Hold M2–M5.
