# Teacher Kit as an LLM math tool — prioritized gaps

**Fix answers that lose conditions first.** `solve((ln(P("x"))+P("x")).derivative())` returns `-1`. The function exists only for `x > 0`, where its derivative `1/x + 1` is strictly positive. There is no stationary point. An LLM can quote a successful tool call and teach a false result.

**Next, make existing methods reachable.** The deferred notation reader answered all 21 refused first calls in the hard school pilot and only [one quadratic](../tools/evals/results/aime_qwen35b_off.json#L1496-L1497) among 125 replayed AIME refusals. For contest work, prioritize usable error messages, structured output and bounded counting.

**High** means a plausible false answer or repeated failures that consume a model’s limited calls. **Medium** means a common task needs a workaround. **Low** means narrower demand. Priorities and proposed fixes are judgments. Links to run JSON identify recorded calls. Other examples are local probes on main unless marked deferred.

## What the runs establish

The [eval tool](../tools/evals/pilot_ab.py#L68-L99) takes one `expr`. I ran `node src/math_engine.mjs try '…'` without bindings on [main](../src/math_engine.mjs#L141-L144) at `c39d872` and on the unmerged `codex/deferred-items` at `c21cc4e`. Counts include retries.

| Run | Problems calling / total | Refused / calls | Deferred accepted / replayed refusals |
|---|---:|---:|---:|
| [Mixed pilot · DeepSeek](../tools/evals/pilot_results.json) | 10/40 | 6/13 | 4/6 |
| [Hard pilot · Qwen](../tools/evals/pilot_results_hard.json) | 39/40 | 63/103 | 55/63 |
| [Exact · GPT-OSS](../tools/evals/results/exact_gptoss20b_low.json) | 16/64 | 7/24 | 0/7 |
| [Exact · Haiku](../tools/evals/results/exact_haiku55.json) | 61/64 | 2/70 | 0/2 |
| [Exact · Qwen](../tools/evals/results/exact_qwen35b_off.json) | 59/64 | 15/277 | 0/15 |
| [AIME · GPT-OSS](../tools/evals/results/aime_gptoss20b_low.json) | 5/60 | 7/8 | 0/7 |
| [AIME · Haiku](../tools/evals/results/aime_haiku55.json) | 4/60 | 11/14 | 0/11 |
| [AIME · Qwen](../tools/evals/results/aime_qwen35b_off.json) | 51/60 | 118/286 | 1/107 |

Of 795 recorded calls, 229 were refused. I excluded 19 Qwen AIME inputs at the [500-character logging cap](../tools/evals/pilot_ab.py#L155-L162), including 11 refusals. Main matched the logged text (up to 300 characters) on all 776 replays. Deferred preserved all 558 successful outputs and answered 60 of 218 refusals. No models were rerun, so there is no measured accuracy gain.

- **Hard pilot.** Main answered 18/39 first calls and deferred answered 39/39. The 21 new results matched the keys on seven inequalities, six systems, six derivatives, one equation and one expansion. All six missed questions exhausted five calls with blank finals. Four asked for derivatives, one for a system and one for a linear equation. [The turn limits changed after the pilot.](../tools/evals/README.md#earlier-pilot-taleemsquare)
- **Exact.** Both builds matched all 64 [independently generated answer keys](../tools/evals/hard_set.py#L3-L7) using the [reference programs](../tools/evals/fixtures/hard_exact.json). On [binomial_sum-8](../tools/evals/results/exact_qwen35b_off.json#L3058-L3071) the tool returned the correct `5574098936445717` and Qwen submitted `3203673074603600`. The wrong final answer came after a correct calculation.
- **AIME.** Of Qwen’s 118 refusals, 78 were syntax errors, 20 failed static checks and nine hit the step limit. [GPT-OSS tried Python](../tools/evals/results/aime_gptoss20b_low.json#L2134-L2144) despite the tool description. Refusal rates alone cannot establish how many problems the solvers could finish.

## Notation and input surface

**High · School equations.** [`solve(-7*x - 8 = 41)`](../tools/evals/pilot_results_hard.json#L1317-L1335) hit `expected RParen, found Eq`. Changing to `==` hit unknown `x`. Main’s `isolate("-7x-8=41")` gives `x = -7`. Deferred accepts the original. Qwen spent all five attempts expressing a two-step equation.

**High · Silent reinterpretation.** `7 // 2` returns `7` on both versions of `try`. The [DSL lexer](../rust/crates/math-engine-dsl/src/parser.rs#L125-L132) treats the rest as a comment. Integer division would give 3. [Six recorded attempts](../tools/evals/results/aime_qwen35b_off.json#L2040-L2062) used `//` inside parentheses and failed at end of input. Flag this ambiguity and suggest `floor(7/2)`.

**High · Incompatible readers.** [AIME 2025-9](../tools/evals/results/aime_qwen35b_off.json#L536-L554) hit unknown `pi` and three parse errors with `sqrt(3)` inside `P`. `P("sqrt(3)*x")` fails while `sqrt(3)*P("x")` works. [The polynomial reader](../rust/crates/math-engine-core/src/expression.rs#L785-L821) silently turns `P("pi*x")` into the product `ipx`. Use `PI*P("x")` for πx. Show the parsed expression so a model can catch the change of meaning.

**Medium · Remaining notation gaps on deferred.** In deferred’s `rust/crates/math-engine-dsl/src`, `parser/notation.rs:12–68,106–190` handles glyphs, mixed numbers and selected implicit products. It correctly asks for grouping on `1/2x`. `natural.rs:25–64,117–215` covers polynomial arithmetic, `expand`, one-variable differentiation and real solving, plus two linear equations with a unique intersection. It refuses `1/x=2`, `sqrt(x)=2` and `2^x=8`. Route these to `solve(1/P("x")-2)`, `solve(sqrt(P("x"))-2)` and `solve(2^P("x")-8)` with the existing domain checks. Deferred `math-engine-wasm/src/lib.rs:160–185` retries only eligible parse or static errors. Authored checks stay strict.

## Exact arithmetic and number forms

**High · Rounding and usable output.** [GPT-OSS](../tools/evals/results/exact_gptoss20b_low.json#L1251-L1268) got a long exact fraction for `3759*(1+0.0322)^24`, then an unknown-function error for `float`. All eight initial compound-interest results round correctly to cents. Seven `float` retries failed and all eight finals were wrong. [Haiku’s `round(3759*(1+0.0322)^24,2)`](../tools/evals/results/exact_haiku55.json#L1413-L1421) gives `32171/4`. For cents, suggest [`keep("price",round(3759*(1+0.0322)^24,2),"money")`](../rust/crates/math-engine-dsl/src/eval.rs#L1307-L1354), which also prints `$8042.75`.

**Medium · Written fractions and percents.** `1/3+1/4` gives `7/12`, but `Fraction(1,3)+Fraction(1,4)` requires [like denominators](../rust/crates/math-engine-core/src/writing.rs#L232-L270). A tutor must supply the common-denominator step. `1 1/3 + 1 1/4` fails on main and gives `31/12` on deferred. Both refuse [`15% * 80`](../rust/crates/math-engine-dsl/src/parser.rs#L922-L925) and `\frac{1}{2}+\frac{1}{3}`. Main reads `F("15%")*80` as `12`. Preserve the written form separately from the value when parsing pasted work.

## Symbolic manipulation

**High · Cancellation hides a hole.** `P("x^2-1")/P("x-1")` prints `x + 1`. The [text formatter](../src/math_engine.mjs#L39-L43) omits the exclusion stored in `eval` JSON. The original rejects `.at(1)` and `holes(P("x^2-1"),P("x-1"))` gives `(1,2)`. Copying the displayed simplification silently restores an illegal input. Return `x ≠ 1` with the result.

**Medium · Expand and simplify.** [`expand((x + 8)(x - 8))`](../tools/evals/pilot_results_hard.json#L115-L129) failed. The model compared values at `x=3`, which cannot establish an identity. Main’s `P("(x+8)(x-8)")` and deferred’s `expand` give `x^2 - 64`. `simplify(P("x+x"))` still fails on both. The [DSL](../rust/crates/math-engine-dsl/src/builtins.rs#L47-L133) already collects terms in `P("x+x")`.

**Medium · Real factorization.** `(P("x")^2+2*sqrt(2)*P("x")+2).factored("reals")` refuses because the [coefficients lack a common irrational factor](../rust/crates/math-engine-core/src/algebra/factorization.rs#L20-L40). The same expression’s `.roots()` gives `-√2`. A tutor can get the root but cannot ask the factorizer for `(x+√2)^2`.

## Algebra and equation solving

**High · Lost cases.** `Equation(P("x^2"),4).solvedFor("x")` returns only `x = 2` [by design](../rust/crates/math-engine-core/src/equation.rs#L151-L177). `solve(Equation(P("x^2"),4))` refuses. [Solving a difference](../rust/crates/math-engine-dsl/src/polynomial.rs#L1031-L1036) with `solve(P("x^2")-4)` gives both signs. For `Equation(P("a*x"),0).solvedFor("x")`, the JSON excludes `a = 0`, but [`try`](../src/math_engine.mjs#L39-L43) prints only `x = 0`. Expose the restriction and report that every real x works when `a = 0`. A model must know when it has all solutions.

**Medium · Identities with exclusions.** `solve(P("x")/P("x")-1)` ends in a [zero polynomial error](../rust/crates/math-engine-core/src/solver.rs#L304-L309). `solve_ineq(P("x")/P("x"),1,"=")` returns the right set, all reals except zero. The error alone cannot distinguish this identity from one valid everywhere.

**Medium · Roots beyond exact factoring.** `solve(P("x^3-3x+1"))` and `P("x^3-3x+1").where(">",0)` both fail to represent the three real roots exactly. For [Qwen’s quartic `p`](../tools/evals/results/aime_qwen35b_off.json#L1705-L1715), the [solver’s hint](../rust/crates/math-engine-core/src/solver.rs#L639-L640) led to `zeros(p,-100,1000)` and “Select a result from zeros.” Replaying with [`round(zeros(p,-100,1000),3)`](../rust/crates/math-engine-dsl/src/analysis.rs#L689-L723) finds 69.664. Extending the upper limit to 2000 also finds 1780.411. Give a runnable fallback with precision, interval and completeness stated. A bounded search can miss a root.

## Calculus

In these probes `x` and `k` stand for `P("x")` and `P("k")`, bound with `let` on their own lines.

**High · Derivative domains.** `derivative(ln(x),-1)` correctly refuses. `ln(x).derivative().at(-1)` returns `-1`. [Only the first path checks the source function](../rust/crates/math-engine-dsl/src/eval.rs#L1199-L1206). Preserve its domain through substitution and root finding to prevent the false stationary point above.

**High · Derivative requests.** [`derivative(4x^4 - 6x^3 - 8x^2 + 6x + 3)`](../tools/evals/pilot_results_hard.json#L457-L475) failed on `4x`. Explicit multiplication and new variable names still failed. The last call estimated one slope at 2. Main’s `P("4x^4-6x^3-8x^2+6x+3").derivative()` and the original call on deferred give the requested function `16x^3-18x^2-16x+6`.

**Medium · Spurious singularities.** `derivative(abs(x^2),0)` gives “division by zero.” The [chain rule implementation](../rust/crates/math-engine-dsl/src/analysis.rs#L229-L252) divides by `abs(x^2)`. Here `abs(x^2) = x^2` everywhere and the derivative at zero is 0. A tutor must distinguish a failed formula from a genuine corner like `abs(x)`.

**Medium · Limits.** `limit(x*(sqrt(x^2+1)-x),"inf")` [cannot certify differentiability](../rust/crates/math-engine-dsl/src/limits.rs#L1195-L1203). Rationalizing with the conjugate gives `limit(x/(sqrt(x^2+1)+x),"inf")`, which returns `1/2`. The model has to supply the key algebraic step before the tool can check the limit.

**Medium · Integrals.** `(x*ln(x)).integral()` refuses. [Integration by parts](../rust/crates/math-engine-dsl/src/integration.rs#L192-L202) handles a polynomial times a sine, cosine or exponential here. The model can supply a candidate for `x > 0` and check it. `(x^2*ln(x)/2-x^2/4).derivative().eq(x*ln(x))` returns true. A numerical area would miss the request for a primitive.

**Medium · Infinite series.** `sigma(1/(k*(k+1)),"k",1,"inf")` [requires a geometric term](../rust/crates/math-engine-dsl/src/analysis.rs#L827-L846). Stopping at 10 gives `10/11`. A model still needs to establish convergence. The identity `1/(k(k+1)) = 1/k − 1/(k+1)` gives partial sums `1 − 1/(n+1)` and limit 1.

**Low · Large finite sums.** `sigma(k^2,"k",1,5000)` hits the [iteration cap](../rust/crates/math-engine-dsl/src/analysis.rs#L605-L628), although `sigma(k^2,"k",1,P("n")).at(5000)` gives `41679167500`. Route polynomial sums through the existing formula.

**Low · Taylor polynomials.** `taylor(exp(x),"x",0,4)` and `series(exp(x),0,4)` are [unknown functions](../rust/crates/math-engine-dsl/src/builtins.rs#L45-L133). `sum(map(range(0,5),"k",x^k/factorial(k)))` builds the right polynomial only after the model supplies the coefficients.

## Inequalities and systems

**High · Strict boundaries.** `corners([[1,0,"<",0],[1,0,">=",0],[0,1,">=",0]])` returns `(0,0)` despite contradictory bounds on x. [Drawing logic](../rust/crates/math-engine-dsl/src/data.rs#L302-L338) relaxes strict signs. For `x,y > 0` and `x+y < 4`, `greatest(corners([[1,1,"<",4],[1,0,">",0],[0,1,">",0]]),[1,2])` picks `(0,4)`. The objective `x+2y` has supremum 8 and no maximum. A drawn corner needs a feasibility check before it can serve as a witness.

**High · Standard school input.** [`solve(-6*x - 8 >= 16)`](../tools/evals/pilot_results_hard.json#L229-L239) and [`solve([3*x - 3*y == 0, -x - 5*y == -48])`](../tools/evals/pilot_results_hard.json#L392-L409) hit unknown `x`. Main accepts `isolate("-6x-8>=16")` and `solve([[3,-3,0],[-1,-5,-48]])`. Deferred returns `x ≤ -4` and `(8,8)` directly. Both refuse `-2<x<=5`. The model must express the intersection as `P("x").where(">",-2).and(P("x").where("<=",5))` or similar to get `(-2,5]`.

**Medium · Exponentials.** `solve_ineq(2^P("x"),8,">")` [expects a rational function](../rust/crates/math-engine-dsl/src/eval.rs#L2671-L2745). Solving the equality gives 3. The model must still justify `x > 3` by monotonicity and reverse the direction for a base between 0 and 1.

**Medium · Singular systems.** `solve([[1,1,2],[2,2,4]])` reports “matrix is singular.” Changing the last 4 to 5 gives the same error. [`Matrix(rows).solutionType()`](../rust/crates/math-engine-core/src/matrix.rs#L278-L284) distinguishes infinitely many from none. Return that distinction so a tutor can give the family `(t,2−t)` in the first case.

**Medium · Nonlinear systems.** `Equation(P("x^2+y^2"),5).meets(Equation(P("x+y"),3))` [requires linear equations](../rust/crates/math-engine-core/src/algebra.rs#L755-L762). Deferred also refuses `solve([x^2+y^2=5,x+y=3])`. Even a line and a circle require the model to eliminate a variable and recover both `(1,2)` and `(2,1)`.

## Combinatorics and number theory

**Medium · Factoring by name.** [`factor(2047)`](../tools/evals/results/exact_qwen35b_off.json#L541-L558) hit “unknown function.” Qwen tried `factor` 15 times across exact and AIME, 14 on integers and once on a polynomial. Deferred still refuses `factor(2047)`. Five of the six affected problems still got correct finals. Save the wasted calls by suggesting `primes(2047)` for `[23,89]`, `primePowers(2047)` for `23 × 89` or `P("x^2-9").factored()` for `(x+3)(x−3)`.

**Medium · Bounded counting.** With `let r = range(-100,101)`, [`sum(map(r,"x",len(filter(r,"y",12*x^2-x*y-6*y^2==0))))`](../tools/evals/results/aime_qwen35b_off.json#L249-L279) exceeds [50,000 steps](../rust/crates/math-engine-dsl/src/eval.rs#L24) even with the predicate factored. Two one-dimensional counts in the same trace give `51+67−1=117`. AIME hit the cap 15 times across six problems. Keep the cap and indicate which range to split so a model can cross-check a count.

**Medium · Binomial sums.** [Haiku’s `choose(10000,502*m+r)`](../tools/evals/results/aime_haiku55.json#L1537-L1550) hit the [`n ≤ 500` cap](../rust/crates/math-engine-core/src/stats.rs#L64-L70). Even `choose(10000,2)` refuses despite a result of 49,995,000. [`choose(1,2)`](../tools/evals/results/aime_qwen35b_off.json#L1786-L1803) also refuses in the DSL. For sums that count impossible choices as zero, suggest `if k<=n {choose(n,k)} else {0}` for nonnegative integers.

**Low · Last digits.** `mod(7^100000,10)` hits the [power size limit](../rust/crates/math-engine-core/src/rational.rs#L292-L299) despite the tool description promising [numbers of any size](../tools/evals/pilot_ab.py#L72-L77). The model has to reduce the exponent using the last-digit cycle `7,9,3,1`. The answer is 1.

## Geometry, trig, units and matrices

**High · Two angle conventions.** `round(sin(1),4)` gives `7/400` (0.0175) in [degrees](../rust/crates/math-engine-dsl/src/eval.rs#L2461-L2467). `round(sin(P("x")).at(1),4)` gives `1683/2000` (0.8415) in [radians](../rust/crates/math-engine-dsl/src/analysis.rs#L1). Both follow their contracts. A model checking a symbolic result numerically can silently switch units. Report the angle convention. Both versions reject `sin(30°)` and accept `sin(degrees(30))`.

**Medium · Periodic solutions.** `solve(sin(P("x"))-1/2)` refuses a complete exact solution. [`asin.all(1/2).within(0,2*PI)`](../rust/crates/math-engine-dsl/src/structure.rs#L154-L190) gives `π/6, 5π/6`. Point to that family before a model takes the principal inverse and loses a solution.

**Medium · Exact geometry.** `area(Point(0,0),Point(1,0),Point(0,sqrt(3)))` reports [“vertex must be Point, got structured”](../rust/crates/math-engine-dsl/src/eval.rs#L1968-L1980) instead of `√3/2`, although `dist(Point(0,0),Point(1,sqrt(3)))` gives 2. The model can compute `1*sqrt(3)/2` directly but loses the check against the supplied vertices.

**Medium · Exact units.** `qty(4,"cm")^2` works, but [`PI*qty(4,"cm")^2`](../reference/math-engine.md#units) and [`qty(16*PI,"sq cm")`](../rust/crates/math-engine-dsl/src/eval.rs#L1377-L1397) both refuse. For an exact circle area the model must detach and restore the units itself.

**Medium · Matrices over radicals.** [`solve_linear(Matrix([[1,1],[1,-1]]),[24,12*sqrt(3)])`](../tools/evals/results/aime_qwen35b_off.json#L375-L380) rejects the radical. [A coefficient failed too](../tools/evals/results/aime_qwen35b_off.json#L814-L817). [Both inputs require rationals](../rust/crates/math-engine-dsl/src/eval.rs#L1866-L1911). The model must switch to scalar algebra to keep `r=12+6√3` and `s=12−6√3` exact.

## Step verification and error guidance

The [worksheet audit](math-coverage-gaps.md#what-counts-as-covered) excludes step wording. The [proof map](math-capabilities.md#what-the-proof-does-not-decide) scopes each checker to a specific claim. Neither a computed answer nor a [drawing check](remaining-js-math.md) verifies a derivation.

**High · An equivalent line can be unfinished.** Main’s [`typedWrong("2x+3=11, so 2x=14")`](../src/math_engine_wasm.mjs#L188-L205) returns `[]`, meaning no detected prose error. `verifyProof` with a given and a subtraction reason rejects line 2. Deferred’s separate `chain` command (`natural/chain.rs:101–140`) catches `x^2=4 → x=2`, refuses `x=±2` and accepts `3x+2=5 → 3x=3` as equivalent. Main’s `linearLesson` rejects that unfinished derivation. Give the LLM access to the [task, required form and rule checks](typed-math-implementation.md#the-design-in-one-screen). The eval tool exposes only `try`.

**High · False step verdicts in the dev evaluator.** On synthetic inputs, [`step_check.mjs`](../tools/evals/step_check.mjs#L45-L49) marks `50% = 50` true and `50% = 0.5` false because it strips the percent sign. The [sample](../tools/evals/fixtures/k12_step_sample.summary.json#L2-L16) also leaves 8 of 53 steps symbolic and refuses 4. In the [fixture](../tools/evals/fixtures/k12_step_sample.json) `two-step-equations:1:169` the solution `x = 4` ends with the check `2 × 4 + 5 = 13`. [Last-value extraction](../tools/evals/step_check.mjs#L165-L180) takes 13 and reports a mismatch. Both errors are in the eval harness. Treating those flags as proof would misgrade valid work.

**High · Deferred can make an error less useful.** Of 158 replayed calls refused by both builds, 30 changed messages. For 14 [integer `factor` calls](../tools/evals/results/exact_qwen35b_off.json#L541-L542) and seven [`float` calls](../tools/evals/results/exact_gptoss20b_low.json#L1266-L1267), “unknown function” became “Check the arguments” (deferred `natural.rs:173–215`). Neither function exists there. Retain the original diagnosis and suggest [`primes`](../rust/crates/math-engine-dsl/src/eval.rs#L2281-L2288) or [`round`](../rust/crates/math-engine-dsl/src/eval.rs#L1434-L1449) so the model can change operations.

**High · Give a runnable repair.** [`sum(map(range(0,17),"n",if(n==0,1,0)))`](../tools/evals/results/aime_qwen35b_off.json#L1403-L1405) gives `expected LBrace, found RParen`. Qwen hit `expected LBrace` 31 times on nine AIME problems. Suggest `if n==0 {1} else {0}`, which gives 1 in this call. [An angle error](../tools/evals/pilot_results.json#L1294-L1304) supplied `rounded(inDegrees(atan(4/13)),0.1)` and the next call succeeded.

**High · Lost structure and truncation.** `[[1,2],[3,4]]` and `[1,2,3,4]` both print `list: 1, 2, 3, 4`. [Nested search results](../tools/evals/results/aime_qwen35b_off.json#L2941-L2946) became runs of commas. [`sum(map(range(1,200),"j",2*sqrt(100+j)/10^j))`](../tools/evals/results/aime_qwen35b_off.json#L3000-L3005) produced 46,291 characters on replay. The [runner](../tools/evals/pilot_ab.py#L95-L101) sends only the first 2,000 without warning. Preserve nesting, flag incomplete output and offer selection or rounding before a model copies a fragment as a value.
