# B3 · Exact answers and complete real solution sets

**Entry gate.** Preserve exclusions when displaying an equation. On main at 4729e24, `Equation(P("x"),P("a^2-1")/P("a-1"))` prints only `x = a + 1`. Require `a ≠ 1` in text and JSON, as already shown by `.solvedFor("x")`. Substitution at 1 must refuse.

## First three, in order

1. **Exact real roots.** For `p=x³−3x+1`, return three ordered algebraic numbers α, β, γ. Represent each by its defining polynomial and a rational isolating interval, respectively (−2,−1), (0,1), (1,2). Certify one root per interval and none elsewhere. Require `p>0` to give (α,β) ∪ (γ,∞). For `p(x−h)` with integer h, shift all roots by h. For `x³−3x+c`, test c=−2, 2, 3 against {−1,2}, {−2,1}, and one root in (−3,−2). Deduplicate repeated roots. Refuse uncertified completeness.
2. **Exponential inequalities.** Require `2^x>8` → (3,∞), `(1/2)^x≥8` → (−∞,−3], `2^x≤0` → ∅ and `1^x=1` → ℝ. Reverse order for decreasing bases. Refuse nonpositive bases in this real monotonicity solver.
3. **Periodic trig.** In radians, `sin(x)=1/2` gives π/6+2πk or 5π/6+2πk, k ∈ ℤ. On [0,2π] require both values with k=0. Check `sin(x)=0` includes both endpoints and π, `sin(x)=2` gives ∅, and `tan(x)=0` gives πk, excluding poles. Refuse mixed angle conventions without explicit conversion.

## Follow-on acceptance cases

4. **Calculus.** As x→+∞, `x(√(x²+1)−x)` → 1/2. Distinguish opposite one-sided limits of 1/x at zero. Differentiate `x² ln(x)/2−x²/4+C` back to x ln(x) on x>0. Certify Σ from k=1 to ∞ of 1/[k(k+1)] = 1 by partial sums n/(n+1). Report harmonic divergence.
5. **Exact quantities.** Triangle (0,0),(1,0),(0,√3) has area √3/2. Radius 4 cm gives 16π cm². Reject cm + cm². Solve r+s=24, r−s=12√3 as (12+6√3,12−6√3). Verify both residuals exactly.
6. **Bounds.** Require choose(10000,2)=49,995,000 and 7^100000 mod 10=1 via modular powering. Reject modulus zero and over-budget work before allocating oversized intermediates.
7. **Steps.** Reject x²=4 → x=2 for losing −2. Accept x=±2. Mark 3x+2=5 → 3x=3 equivalent but unfinished when asked to solve. Refuse unsupported justifications.

**Release gate.** Match exact values, conditions, completeness and refusals across Rust and WASM. Never substitute rounded samples for proof.
