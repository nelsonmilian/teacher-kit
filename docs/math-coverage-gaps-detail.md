# What Teacher Kit's math does not cover: every gap in detail

The list, its grouping and how it was made are in [math-coverage-gaps.md](math-coverage-gaps.md). Here each gap has what an auditor found, what the agent told to disprove it found, an example, the run, what an assistant can do today, and the Florida benchmarks it touches. The examples are the auditors' own.

**Benchmark codes.** The audit's high school codes follow the February 2020 edition of Florida's standards. On 2026-12-08 the kit moved to the July 2025 edition that Florida's math page links, which numbers some high school benchmarks differently, drops 25 and adds 20 (`reference/NOTICE.md`). A high school code named in this audit may now be another benchmark: `lookup.py benchmark CODE` gives what it is today. Kindergarten to grade 8 are the same in both.

## 1. Algebra beyond a polynomial in one letter at a time

The engine holds a polynomial with whole-number or fraction coefficients, expanded or fully factored. An expression with a letter in a denominator, under a root, in an exponent or inside a function has no type, so a check can only paste text together.

### G03. Rational expressions (polynomial over polynomial)

*Confirmed · most sheets on the topic · high school · found by: high-school algebra, high-school functions and trigonometry, high-school calculus, answer forms*

No quotient-of-polynomials type; P divides only by a number. Simplify, add, multiply, divide, (f/g)(x), inverse of a rational function, literal equations with the letter in a denominator, quotient-rule results cannot be worked out.

**After the attempt to disprove it:** As stated. In addition: when a check pastes numerator and denominator into \\frac text, the math engine confirms answers that are not simplified, and the actual factored() error reads 'P(...).factored(...).div is not a function'.

**Example:** Simplify (x^2 - 9)/(x^2 + x - 6): (x - 3)/(x - 2).

**The run:** P(1,0,-9).div(P(1,1,-6)): 'div takes a number. To take a factor out, use factored().' factored().div: 'top.div is not a function'.

**Today:** Cancel by hand and build '\\frac{..}{..}' text (unchecked).

**Benchmarks:** MA.912.AR.1.8, MA.912.AR.1.9, MA.912.AR.8.1, MA.912.AR.8.2, MA.912.F.3.1, MA.912.C.2.5

**Fixed on 2026-12-06, after the audit.** `P(1, 0, -9).div(P(1, 1, -6))` is `\frac{x - 3}{x - 2}`: one polynomial over another, in lowest terms, in one letter or several. It adds, subtracts, multiplies and divides, has a value, a top, a bottom and a derivative, and is a polynomial again where nothing is left under it. A stated answer matches as one fraction in lowest terms, multiplied out or in factors, and one with a factor left in is refused. `Equation(...).solvedFor(letter)` solves for a letter under a fraction or with letters beside it, which gives the inverse of a rational function and a formula solved for a letter. Solving a rational equation for its numbers has no helper of its own: a check takes the roots of the top of one side less the other, and leaves out any where a bottom the problem gives is zero.

### G05. π or a root beside a letter (4πx^2, (√3/4)s^2, 3√2x)

*Confirmed · most sheets on the topic · 7-12 · found by: grade 8 and high-school number, high-school geometry, answer forms*

Polynomial coefficients must be fractions, so formulas in terms of a letter with π or a radical cannot be built.

**After the attempt to disprove it:** As stated. When π or the root comes first, the error is the less helpful 'Cannot make a number from x^2' / 'from s'. The only workaround is a text paste, which covers a single term and refuses other orders.

**Example:** A sphere has radius x. Surface area: 4πx^2.

**The run:** P('x').pow(2).mul(4).mul(PI): 'An expression with a letter takes whole numbers and fractions beside it, not a root or π.'

**Today:** Factor π out by hand: '\\pi(' + poly + ')' text.

**Benchmarks:** MA.912.GR.4.4, MA.912.GR.4.5, MA.912.NSO.1.3, MA.912.NSO.1.5, MA.7.GR.1.2

**Since the audit (2026-12-06):** fixed. A polynomial takes any exact number in front of a letter: `P("x").pow(2).mul(4).mul(PI)` is 4πx^2, `P("s").pow(2).mul(root(3)).div(4)` is (√3/4)s^2, and `PI.mul(P("r").pow(2))` works with π first. Sums, products, powers, values, derivatives and integrals are exact, so (x + √2)(x - √2) is x^2 - 2. One over another is in lowest terms with no root left below: x/(√2y) is √2x/(2y). `solvedFor`, `Line`, `.where` and `asymptotes` take them: V = πr^2h solved for h is h = V/(πr^2). `factored()` puts the number every term holds in front, 2πr(h + r), and `roots()` solves degree 1 and 2. A stated answer matches in its usual writings (`\frac{4\pi}{3}r^3`, `\frac{4}{3}\pi r^3`, `\frac{4\pi r^3}{3}`, `3x\sqrt{2}`) and not with a root unsimplified, a fraction not in lowest terms, a root left below, a decimal, or π dropped. A number of several terms is written a term at a time, (2 + π)r as 2r + πr, and is stated either way. Not reached, and refused by name: what is worked out in whole numbers and fractions when a root or π is still beside a letter once the shared number is out. That is `roots()` past degree 2, complete factoring (πx^2 + √2x + 1), long division with a remainder, turning points, a zero's multiplicity, limits, and `standard()` of an equation. An equation matches any equation that says the same thing, as before, so a root not simplified inside one (x = √12) is not refused.

### G08. Trigonometric expressions and equations as answers (identities, shifts, models, polar equations)

*Confirmed · most sheets on the topic · high school · found by: high-school functions and trigonometry*

cos x, y = 3 sin(πx/6) + 10, r = 6 sin θ cannot be worked out. A literal is refused; only sampling at angles (look on each) or pasting numbers into text passes, and equivalent forms are refused.

**After the attempt to disprove it:** As stated. One refinement: a model's numeric parameters (amplitude, midline, and B as an exact π multiple) can be worked out exactly and pasted with no look. The trig form, any identity simplification and any equivalent writing are still unchecked or refused. The sampling route's look also flags 12 from 1e-12.

**Example:** Simplify sin x cot x: cos x.

**The run:** return '\\\\cos x': 'only writes the answer down'. Sampled at 0.3, 0.7, 1.1: CONFIRMED with look 0.3, 0.7, 1.1, 12.

**Today:** Sample values or hand text.

**Benchmarks:** MA.912.T.1.5, MA.912.T.1.7, MA.912.T.3.3, MA.912.T.4.2

**Since the audit (2026-12-06):** the numbers of this topic are covered: exact values, the angle back from one, solutions in a stretch and every solution with a whole number k (G07, G42), and a complex number's size and angle (G06). An answer that is itself a trigonometric expression or equation, such as cos x, a model or a polar equation, and a complex number left in trigonometric form, are as the audit found.

**Since the audit (2026-12-07):** fixed. `sin`, `cos` and the rest take an expression, so the answer is built as what it is. `sin(x).mul(cot(x))` is cos x, `Equation(P("y"), sin(P("x").mul(PI).div(6)).mul(3).add(10))` is the model y = 3 sin(πx/6) + 10, and `Equation(P("r"), sin(P("\\theta")).mul(6))` is the polar equation. Each is simplified by the identities: sin^2 x + cos^2 x, the quotients and the reciprocals. A stated answer matches in its usual writings, `\cos x` or `\cos(x)`, the terms of a model in any order, and not as the question restated: `\sin x\cot x` is refused for cos x, and `\frac{\sin x}{\cos x}` for tan x. Where an identity gives several writings of one length they all match: a check built as cos^2 x - sin^2 x takes that, 1 - 2sin^2 x and 2cos^2 x - 1. Not reached: a check that gives cos 2x matches `\cos 2x` alone, so the check builds the form the problem asks for; proving an identity belongs to part 4; and a complex number left in trigonometric form is not built.

### G10. Calculus numbers for non-polynomial functions come only from a closed form derived by hand

*Confirmed · most sheets on the topic · high school · found by: high-school calculus*

The math engine cannot differentiate, integrate or take limits of √x, 1/x, trig, e^x or ln x. A check evaluates the assistant's derivation, so a wrong one passes green.

**After the attempt to disprove it:** Accurate as stated. One refinement to the workaround: a numeric cross\_check through rounded() cannot confirm an exact answer by itself. It has to compute the typed exact value and assert that it rounds the same as the numeric estimate, which is testing a typed answer. Also, P has no derivative or antiderivative method even for polynomials, though a short coef() loop covers that case.

**Example:** lim x-\>0 (√(x+5) - √5)/x = √5/10.

**The run:** Wrong derivation 'return F(1).div(root(given.a))' with answer √5/5: CONFIRMED.

**Today:** Hand numeric cross\_check through rounded().

**Benchmarks:** MA.912.C.1.7, MA.912.C.2.4, MA.912.C.3.2, MA.912.C.3.10, MA.912.C.4.6

**Since the audit (2026-12-07):** fixed. `.derivative()`, `.integral()`, `.integral(a, b)` and `limit()` work exactly on √x, 1/x, sines and cosines, e^x and ln x. The audit's example is `limit(root(x.add(5)).sub(root(5)).div(x), 0)`, which is √5/10, and the wrong derivation's √5/5 is no longer confirmed. An antiderivative comes from powers, 1/x, e^x and a^x, sines and cosines, substitution, parts and partial fractions, and each is proved by taking its derivative before it is handed back. What is past those is refused by name (sin^4 x, e^(x^2)), with the way to work the area in decimals. An area across a place where the function breaks off is refused, an end can be `Infinity`, and an area that grows without end is refused as divergent. Not reached: no one call finds every zero of such a function exactly. Where a derivative is zero comes from `solvedFor` (ln x + 1 = 0 gives x = e^-1), from dividing e^x out and taking the roots of the polynomial left, or from an angle that `.at` proves, and from `zeros` in decimals.

### G27. Decimal coefficients in expressions print as fractions (2.5x + 10, 18.75π, regression lines)

*Confirmed · most sheets on the topic · 6-12 · found by: grades 6 and 7, grade 8 and high-school number, high-school data and probability, answer forms*

P and π multiples write coefficients as \\frac; the decimal form is refused. A text workaround prints as upright plain text (no ŷ, caret shows) and compares space for space.

**After the attempt to disprove it:** The 'upright plain text, caret shows' part holds only with show\_as text. With show\_as math, a hand-built string such as '\\hat{y} = 5.15x + 54.83' is typeset properly. The gap still holds: P and π multiples cannot print decimal coefficients, and every term (with its sign) must be formatted by hand into a string that is compared space for space.

**Example:** $10 plus $2.50 a game: y = 2.5x + 10. Least-squares line: y = 5.31x + 56.73.

**The run:** P(F('2.50'), 10) -\> \\frac{5}{2}x + 10; "2.5x + 10" refused. "18.75\\pi" -\> \\frac{75\\pi}{4}. P(rounded(m,0.01),..) -\> \\frac{531}{100}x. d2 printed \\text{y = 119.39(1.50)\\^x}.

**Today:** Hand-format each term with toFixed (text).

**Benchmarks:** MA.6.AR.1.1, MA.7.AR.1.1, MA.7.GR.1.4, MA.8.AR.3.3, MA.912.DP.2.3, MA.912.DP.2.8, MA.912.FL.3.1

**Since the audit (2026-12-06):** fixed. A number with π states its coefficient as a decimal (`18.75\pi`), and so does a letter: `2.5x + 10` matches and the key prints it as stated. A decimal reaches a polynomial in quotes (`F("2.5")`, a given `rate = "2.50"`), and one typed bare is told so. `keep("line", p, "decimal")` prints a kept polynomial or equation with decimals, and what a check or a gap gives is said in decimals where the pack states them. A line of best fit is `Equation("\\hat{y}", P(rounded(m, 0.01), rounded(b, 0.01)))`, stated `\hat{y} = 5.31x + 56.73`. A model with the letter in a power, y = 119.39(1.50)^x, is G14.


### G33. The constant of integration lands mid-expression

*Confirmed · most sheets on the topic · high school · found by: high-school calculus*

C is a letter in P, so '+ C' sorts among the terms and '... + 5x + C' is refused; the text workaround is compared with exact spacing.

**After the attempt to disprove it:** As claimed. Also, the math engine has no integrate or derivative helper, so each check writes its own loop. And a 1/3 coefficient prints as \\frac{1}{3}x^3, so '\\dfrac{x^3}{3} + ...' is refused as well.

**Example:** ∫(3x^2 - 4x + 5) dx = x^3 - 2x^2 + 5x + C.

**The run:** G.add(P('C')) -\> 'check gives x^3 - 2x^2 + C + 5x'. G.tex() + ' + C': CONFIRMED; 'x^3-2x^2+5x+C' refused.

**Today:** poly.tex() + ' + C' text, exact spacing.

**Benchmarks:** MA.912.C.4.9, MA.912.C.5.1, MA.912.C.5.2

**Since the audit (2026-12-06):** fixed. `.integral()` with no ends is the whole family, stated with `+ C` wherever it is written (`C + 5x - 2x^2 + x^3`, with `c`, `K` or `k` as well) and with a fraction either way (`\dfrac{x^3}{3}` or `\frac{1}{3}x^3`). With no constant it is refused.

### G04. Negative or fractional exponents on letters, monomial quotients, polynomial ÷ monomial

*Holds in part · most sheets on the topic · 8-12 · found by: grade 8 and high-school number, high-school algebra, high-school calculus, answer forms*

P takes whole powers 0 to 20 and divides only by numbers, so exponent laws with letters, -6/x^4, 3/(2√x) and implicit dy/dx = -x/y cannot be worked out.

**After the attempt to disprove it:** Holds for negative and fractional exponents, a letter in a denominator, coefficient over a power (-6/x^4), 3/(2√x) and implicit dy/dx = -x/y. Only pasted text works, and equivalent forms (x^{-3} vs \\frac{1}{x^3}) are refused. Does not hold for a monomial quotient whose result has whole non-negative powers, or for a polynomial ÷ monomial that divides exactly: short checks run clean (subtract the exponents in x.pow(a - b); rebuild from coef()). In those the check, not the math engine, does the division, so a wrong exponent law passes just as well.

**Example:** Simplify x^2 / x^5: 1/x^3.

**The run:** P('x').pow(-3): 'pow takes a whole number from 0 to 20.' (12x^5y^3)/(4x^3y^2): 'div takes a number.' F(-6).div(P('x').pow(4)): 'Cannot make a number from x^4.'

**Today:** Subtract exponents by hand, build text.

**Benchmarks:** MA.8.AR.1.1, MA.912.NSO.1.2, MA.912.AR.1.4, MA.912.C.2.4, MA.912.C.2.11

**Since the audit (2026-12-06):** fixed for whole powers. `P("x").pow(-3)` is 1/x^3, a quotient of monomials and a polynomial ÷ monomial are `.div()`, and -6/x^4 and dy/dx = -x/y are rational expressions (G03, G53). The answer is stated as one fraction, `.as(Power("x", -3))` asks for `x^{-3}`, and `.anyForm()` takes either. A fraction as a power of a letter and a letter under a root (x^{1/2}, 3/(2√x)) were left for G11.

**Since the audit (2026-12-07):** the rest is fixed. `P("x").pow(F(1, 2))` is √x and `x.pow(F(3, 2))` is x√x, and `F(3).div(root(x).mul(2))` is 3/(2√x), stated that way, as `\frac{3\sqrt{x}}{2x}` or as `\frac{3}{2}x^{-1/2}`. The laws of exponents hold with fractions: x^(1/3) · x^(5/3) is x^2.

### G23. Equivalent forms of algebraic answers are refused: only expanded or fully factored

*Holds in part · most sheets on the topic · 6-12 · found by: grades 6 and 7, high-school algebra, high-school functions and trigonometry, high-school calculus, answer forms*

Math matches the engine's single form (expanded, rationalized, its term order, fraction coefficients in front). ±, vertex form, (x+5)/3, x/2, GCF-only, 3 + 4(n - 1), 6x(x^2+1)^2, Taylor in powers of (x - a) or rising order, the form the words give: all refused and unprintable.

**After the attempt to disprove it:** As math, only the engine's one form matches (expanded or fully factored, fraction coefficients in front, rationalized, its own term order). There is no test of whether two forms are equal. Other forms are not unprintable: a check can build vertex form, ±, (x + 5)/3, GCF-only or powers of (x - a) as text, with P doing the arithmetic. But then one fixed form is compared word for word, even spaces and \\dfrac, every check carries its own template, and a second usual form of the same answer is still refused.

**Example:** Inverse of f(x) = 3x - 5: (x + 5)/3. Solve x^2 + 6x + 2 = 0: -3 ± √7.

**The run:** "\\frac{x + 5}{3}" refused (check gives \\frac{1}{3}x + \\frac{5}{3}). "2(x - 3)^2 + 1" refused. "-3 \\pm \\sqrt{7}" refused. "6(n - 2) + 7" -\> 6n - 5. Taylor of x^3 about 1 -\> 'check gives x^3'. \\frac{5}{\\sqrt{74}} refused.

**Today:** Accept the engine's form, or hand-build text (compared verbatim).

**Benchmarks:** MA.6.AR.1.1, MA.7.AR.1.1, MA.912.AR.1.7, MA.912.AR.3.4, MA.912.AR.3.5, MA.912.F.3.7, MA.912.NSO.1.4, MA.912.AR.10.1, MA.912.C.2.7

**Since the audit (2026-12-06):** fixed. A polynomial matches with its terms in any order and a fraction either way (`\frac{x + 5}{3}`, `\frac{x}{2}`, rising powers), and a factoring with its brackets in any order (`6x(x^2 + 1)^2` is what `factored()` gives now). `.vertexForm()` is vertex form, ± states two answers as one (part 2), and `.as(form)` asks for a form the check builds with `Sum`, `Product` and `Power`, such as `3 + 4(n - 1)`, `2(x^2 - 4)` or powers of (x - 1), and refuses one that does not come to the polynomial. `.anyForm()` takes any way of writing the same thing, `\frac{5}{\sqrt{74}}` among them. `.standard()` asks for standard form. No helper writes a polynomial in powers of (x - a) by itself: the check builds that form and `.as()` proves it.

### G53. Derivatives and antiderivatives of polynomials (critical points, extrema, areas, motion)

*Holds in part · most sheets on the topic · high school · found by: high-school algebra, high-school calculus, answer forms*

P has no derivative, integral or partial derivative; every calculus or turning-point check carries a coefficient loop; implicit slopes read internal .terms; typed derivative coefficients trip look.

**After the attempt to disprove it:** For polynomials in one letter, these are covered by one-line checks using degree, coef, range, at and roots, with no look: f'(x), antiderivatives, definite integrals, critical and turning points, extrema, velocity, and an implicit slope at a point. What is missing is a built-in derivative or integral, a partial derivative of a polynomial in several letters, and any way to state an implicit derivative as a reduced expression (dy/dx = -x/y).

**Example:** f(x) = 3x^4 - 2x + 5: f'(x) = 12x^3 - 2. Turning points of x^3 - 3x: (-1, 2), (1, -2).

**The run:** typeof f.derivative/.integral: undefined. Hand loop: CONFIRMED. P(3,-4,-1) typed: 'look: check uses 4'.

**Today:** One-line loop per check.

**Benchmarks:** MA.912.C.2.4, MA.912.C.3.4, MA.912.C.4.6, MA.912.C.5.1, MA.912.AR.6.3, MA.912.AR.6.5

**Since the audit (2026-12-06):** fixed. `.derivative()` takes the letter when there are several (`.derivative("y")`), `.integral()` is every antiderivative with its `+ C` and `.integral(a, b)` the area, and `.turningPoints()`, `.maxima()`, `.minima()` and `.inflections()` are lists of points. One polynomial over another has `.derivative()` too. An implicit slope is stated as a reduced expression: `Equation("dy/dx", f.derivative("x").neg().div(f.derivative("y")))` is dy/dx = -x/y. Functions that are not polynomials or one over another are G10.

### G54. Limits at a hole, one-sided and infinite limits, slant asymptotes

*Holds in part · most sheets on the topic · high school · found by: high-school calculus*

No rational-function type, gcd or limit helper: 0/0 needs hand L'Hopital (fails at double roots), ∞ needs sampling.

**After the attempt to disprove it:** The math engine has no limit or rational-function helper. A 0/0 limit at a hole, even at a double root, takes a 2-3 line h-shift (P.at with x = a + h, then the ratio of the lowest nonzero coefficients). Limits at infinity take one line. Neither needs L'Hopital or sampling. One-sided infinite limits are exact but need about 5 lines of hand sign and parity logic. The example's limit is 3/2, not 1/2.

**Example:** lim x-\>1 (x^3 - 3x + 2)/(x^3 - x^2 - x + 1) = 1/2.

**The run:** n.div(P(1,-3)): 'div takes a number.' One-step L'Hopital: 'divides by zero'. ∞ limit only via a - 1/1000000.

**Today:** Hand L'Hopital or synthetic division.

**Benchmarks:** MA.912.C.1.3, MA.912.C.1.5, MA.912.C.1.6, MA.912.C.1.11

**Since the audit (2026-12-06):** fixed. `limit(f, a)` is exact at a hole, a double root included (the example's limit is 3/2), `limit(f, Infinity)` is the limit far out, and `limit(f, a, "-")` takes one side, with `\infty`, `-\infty` and `does not exist` as answers. `asymptotes(f)` gives the vertical ones and the horizontal or slant one as equations, and `holes(top, bottom)` the points. All of it is for a polynomial or one over another: other functions are G10.

### G55. Dividing a polynomial by a polynomial (long or synthetic division, remainder)

*Holds in part · most sheets on the topic · high school · found by: high-school algebra, answer forms*

P.div takes only a number, so quotient and remainder, slant asymptotes and hole values need hand synthetic division.

**After the attempt to disprove it:** There is no division of one polynomial by another. The quotient needs a hand algorithm: 2 lines for x - a (shift trick), or a 2-line long-division loop for any divisor. The Q + R/D answer is assembled and signed by hand and compared as written. A remainder alone (N.at(a)) and hole values need no division. A \[quotient, remainder\] list is unsafe, because the order is not checked.

**Example:** Divide x^3 - x - 1 by x - 2: x^2 + 2x + 3 + 5/(x - 2).

**The run:** 'div takes a number. To take a factor out, use factored().' A 6-line hand division: CONFIRMED.

**Today:** Hand division per check.

**Benchmarks:** MA.912.AR.1.5, MA.912.AR.1.6, MA.912.AR.6.2, MA.912.AR.8.2

**Since the audit (2026-12-06):** fixed. `p.quotient(d)` and `p.remainder(d)` are the two results of long division in one letter, and `p.dividedBy(d)` is the whole answer as one kind, so the quotient and what is left cannot change places. It is stated `x^2 + 2x + 3 + \frac{5}{x - 2}` or `x^2 + 2x + 3 R 5`, and the undivided fraction is refused. `asymptotes(f)` gives a slant asymptote and `holes(top, bottom)` a hole. Division with a remainder takes one letter; where one polynomial goes into another exactly, `.div()` divides in any number of letters.

### G11. A letter under a root (√(12x^3), solving A = πr^2 for r)

*Confirmed · common · high school · found by: grade 8 and high-school number, high-school algebra, answer forms*

A root holds a number only and P holds no root, so radicals with variables cannot be simplified or produced.

**After the attempt to disprove it:** Accurate. The only 'workaround' is a hand-glued string built from the undocumented Surd fields .b and .unit plus hand-written exponent halving. It is not checked: wrong forms pass, and it is compared as literal text.

**Example:** Simplify √(12x^3) for x ≥ 0: 2x√(3x).

**The run:** root(P(12,0,0,0)): 'Cannot make a number from 12x^3.' root(18).mul(P('x')): 'Cannot make a number from x.'

**Today:** None except testing a typed answer.

**Benchmarks:** MA.912.AR.1.2, MA.912.AR.7.1, MA.912.NSO.1.3, MA.912.NSO.1.4

**Since the audit (2026-12-07):** fixed. `root(P("x").pow(3).mul(12))` is 2x√(3x), with the letter taken to be above zero, and `root(18).mul(P("x"))` is 3√2x. `Equation(P("A"), r.pow(2).mul(PI)).solvedFor("r")` is r = √(A/π), the root above zero, and V = πr^2h gives r = √(V/(πh)). A stated answer matches as `x\sqrt{x}` or `x^{3/2}`, and is refused with a factor left under the root (`\sqrt{12x^3}`, `2\sqrt{3x^3}`) or with a number the top and the bottom under a root share. `abs(x)` is |x| where the problem does not take the letter above zero.

### G12. Factoring with two or more letters

*Confirmed · common · 6-12 · found by: grades 6 and 7, grade 8 and high-school number, high-school algebra*

factored() takes one letter, so a GCF in several letters, x^2 - 9y^2, trinomials in x and y and grouping are refused.

**After the attempt to disprove it:** Accurate. A GCF-only answer can be glued from a hand-written gcd and P for the inner factor without a look. Difference of squares, trinomials and grouping in two letters have only fragile string hacks on one-letter factoring. Any glued result is literal text, so factor order is not free as it is for factored().

**Example:** Factor 12x^2y + 18xy^2: 6xy(2x + 3y).

**The run:** 'Cannot factor a polynomial in x and y: that takes one letter.'

**Today:** Find the factor by hand, verify with P.mul, return text.

**Benchmarks:** MA.6.AR.1.4, MA.7.AR.1.1, MA.8.AR.1.3, MA.912.AR.1.7

**Since the audit (2026-12-06):** fixed. `factored()` takes any number of letters. What every term shares comes out first, its number and its letters, and the rest is factored completely: 12x^2y + 18xy^2 is 6xy(2x + 3y), x^2 - 9y^2 is (x + 3y)(x - 3y), x^2 - 2xy - 15y^2 is (x + 3y)(x - 5y), 8x^3 + 27y^3 is (2x + 3y)(4x^2 - 6xy + 9y^2), 3ax + 6ay - 2bx - 4by is (3a - 2b)(x + 2y) by grouping, and a^2 + b^2 + c^2 + 2ab + 2bc + 2ac is (a + b + c)^2. Each factor left does not factor with whole numbers, and the factors are multiplied back before they are handed over. `factored("gcf")` takes out only what the terms share, for a problem that asks for that step alone. A stated factoring matches with its brackets in any order and each either way round, as in one letter. Not reached: a polynomial in several letters that is too large is refused with 'This is too large to factor here.' (its degrees in the letters, each plus one, multiply to more than 161 once what the terms share is out: a product of four trinomials in three letters, say), and `factored("reals")` and `factored("complex")` take one letter.

### G13. Exact answers with a logarithm that is not a fraction, or with e

*Confirmed · common · 8-12 · found by: grade 8 and high-school number, high-school algebra, high-school calculus*

log() refuses logs that are not fractions and there is no e, so log\_3 5, ln 3, e - 1, e^3, -ln2/6 cannot be exact; log with base Math.E takes 4.5 s to refuse.

**After the attempt to disprove it:** The gap holds. The timing detail is inaccurate. log(given.b, Math.E) with an ordinary number such as 3 refuses instantly. The slow case is a float power of e as the number, as in log(Math.exp(k), Math.E): about 0.34 s at k=3, 0.65 s at k=4 and 3.2 s at k=8 under Node. The command line stops at 2 s for larger k (reproduced at k=8), and the page's interpreter would be far slower. Exact log/ln answers can only be glued text such as '\\log\_{3} 5', which nothing checks and which is compared literally.

**Example:** Solve 3^x = 5 exactly: log\_3 5. ∫1..3 dx/x = ln 3.

**The run:** log(5, 3): 'not a fraction'. log(given.b, Math.E): 'log base 543656365691809/200000000000000 of 3 is not a fraction'. CLI: 'stopped after 2 seconds'.

**Today:** Rounded decimals.

**Benchmarks:** MA.912.AR.5.2, MA.912.AR.5.4, MA.912.AR.10.2, MA.912.C.4.6, MA.912.C.5.3, MA.912.NSO.1.6

**Since the audit (2026-12-07):** fixed. `log(5, 3)` is log_3 5 and stays exact, `ln(3)` is ln 3, and `E` is e: `E.sub(1)`, `E.pow(3)` and `ln(2).neg().div(6)` are e - 1, e^3 and -(ln 2)/6. `F(1).div(x).integral(1, 3)` is ln 3. A log simplifies where it can: `ln(E.pow(2))` is 2 and `ln(8).div(ln(2))` is 3. It is stated `\log_3 5`, `\frac{\ln 5}{\ln 3}` or `\frac{\log 5}{\log 3}`, and `3\ln 3` or `\ln 27`; a decimal and logs of numbers left apart are refused. `log(Math.exp(8), Math.E)` is refused at once, since Math.E is a decimal and not e, where it took seconds to refuse.

### G14. Formulas with the variable in an exponent (a·b^x, geometric nth term, compound-interest function, closed forms)

*Confirmed · common · high school · found by: high-school algebra, high-school functions and trigonometry, high-school finance, logic and discrete*

Parameters can be worked out, but the formula is only a string with numbers pasted in; nothing evaluates it and other forms are refused.

**After the attempt to disprove it:** Accurate. The parameters (a, r, b, the fixed point) can be worked out exactly. The formula is a hand-glued string that nothing evaluates, and is compared literally. Gluing an F prints fractions as '2/3' and negatives without brackets, so formulas that read wrongly (27·2/3^{n−1}, 3·−2^{n−1}, \\frac{2}{3}^{n−1}) pass as CONFIRMED.

**Example:** 5, 10, 20, ...: a\_n = 5·2^(n-1). a\_0 = 1, a\_n = 3a\_{n-1} + 2: 2·3^n − 1.

**The run:** 'return given.a + " \\\\cdot " + given.r + "^{n - 1}"': CONFIRMED by string assembly. 'y = ' + a + '(' + b + ')^x': CONFIRMED.

**Today:** Hand-built string.

**Benchmarks:** MA.912.AR.10.2, MA.912.AR.5.4, MA.912.F.1.7, MA.912.FL.1.3, MA.912.LT.1.2

**Since the audit (2026-12-07):** fixed. `pow(2, P("n").sub(1)).mul(5)` is 5·2^(n-1), an expression that takes a value and matches however it is stated: `5(2)^{n-1}` or `\frac{5}{2} \cdot 2^n`. A fraction or a number below zero that a power stands on prints in brackets, 27(2/3)^(n-1) and 3(-2)^(n-1), so a formula that reads wrongly is no longer confirmed. `nthTerm([5, 10, 20])` finds the rule from the terms, and `nthTerm([1, 5, 17, 53], 0)` is 2·3^n - 1, the closed form of a_n = 3a_{n-1} + 2, which `.at` proves against the recurrence. `sigma` adds a geometric sequence to n terms or without end. `Equation(P("A"), pow(F(104, 100), P("t")).mul(1500))` is the growth function A = 1500 · 1.04^t, and `solvedFor("t")` gives t = ln 2 / ln 1.04 for the time to double.

### G72. Multiplicity of each zero

*Confirmed · common · high school · found by: high-school algebra*

roots() drops repeats; multiplicity only through the undocumented .factors of factored().

**After the attempt to disprove it:** Nothing documented gives multiplicity. roots() drops repeats. The undocumented .factors route is unsafe: it silently misreads an irreducible quadratic factor as a root. The only sound workaround is a 3-statement derivative routine built from the undocumented coef()/degree(). A repeated irrational zero, as in (x^2 - 2)^2, cannot be worked out at all.

**Example:** x^3 - 3x^2 + 4: 2 (multiplicity 2), -1.

**The run:** roots() gives '-1, 2'. Text from factored().factors: CONFIRMED.

**Today:** Read .factors.

**Benchmarks:** MA.912.AR.6.4, MA.912.AR.6.3

**Since the audit (2026-12-06):** fixed. `p.multiplicity(2)` counts a zero, an irrational or complex one too (`multiplicity(root(2))`), and is 0 for a number that is not one. `factored()` writes a factor that repeats with its power, and it and `roots()` now take one of any degree: (x^2 - 2)^2 gives ±√2 and (x^2 + 3)^2 factors, where both were refused. One answer that lists every zero beside its multiplicity is not a kind of its own: ask for the factored form, or for one zero's count.

### G19. Function expressions with \|x\| or a root of x (transformed parents, inverses of quadratics)

*Holds in part · common · high school · found by: high-school functions and trigonometry*

No type holds y = -\|x + 2\| + 4 or √(x - 4) + 1; a check only pastes numbers into a string, proving nothing about the transformation.

**After the attempt to disprove it:** No type holds \|·\| or √ of an expression, so the engine never builds the transformed function itself and treats no two forms as equal. A check can work out the inside and outside pieces exactly with P, using a stand-in letter, and splice in \|·\| or \\sqrt{} (no look, both runtimes). But the answer is then fixed-form text compared word for word: 4 - \|x + 2\|, a 'y = ' prefix or a change of spacing is refused, and the template a·f(x - h) + k is written by hand in every check.

**Example:** \|x\| reflected, 2 left, 4 up: y = -\|x + 2\| + 4.

**The run:** '-\|x + ' + given.h + '\| + ' + given.k: CONFIRMED; '\|x - ' passes the same way. Inverse built with P(1,-2,5).at(1): CONFIRMED with look 5.

**Today:** Hand-built string, unchecked.

**Benchmarks:** MA.912.F.2.2, MA.912.F.2.3, MA.912.F.3.7, MA.912.AR.4.3, MA.912.AR.7.2

**Since the audit (2026-12-07):** fixed. `abs(x.add(2)).neg().add(4)` is 4 - |x + 2| and `root(x.sub(4)).add(1)` is √(x - 4) + 1, built as what they are. A stated answer matches with its terms in any order, `y = -|x + 2| + 4` or `y = 4 - |x + 2|`, and with what multiplies the bars inside them. The other shift, |x - 2|, is refused, and so is one piece alone, 2 - x: the two are compared on each side of every place where what is in the bars is zero. The inverse of a quadratic on its right half is built from the vertex, `root(x.sub(v.y)).add(v.x)` with `v = f.vertex()`, and `f.at({ x: inverse })` comes back to x.

### G20. The derivative from its limit definition

*Holds in part · common · high school · found by: high-school calculus*

(f(x+h) - f(x))/h cannot be formed because a polynomial cannot be divided by h; at a point only a coefficient trick works, and 1/x or √x has nothing.

**After the attempt to disprove it:** For polynomials the answer can be worked out exactly from the definition, with no power-rule shortcut. A short loop cancels h with (x+h)^n - x^n = h·Σ(x+h)^k x^(n-1-k) and then sets h = 0. The same loop gives the simplified difference quotient, but only in the engine's letter order (3h + 6x - 5). What is missing: no division by a letter, no difference-quotient or derivative helper (the loop is hand-written), and no type at all for 1/x, √x or other rational and radical functions, so their derivatives by definition cannot be worked out.

**Example:** By the definition, f(x) = 3x^2 - 5x + 1: f'(x) = 6x - 5.

**The run:** f.at({x: x.add(h)}).sub(f).div(h): 'div takes a number.' coef(1) at x = 2: CONFIRMED 7.

**Today:** Power rule called the definition, or coefficient trick.

**Benchmarks:** MA.912.C.2.2, MA.912.C.2.3, MA.912.C.2.5, MA.912.C.3.8

**Since the audit (2026-12-06):** fixed for polynomials and for one polynomial over another. `f.at({ x: x.add(h) }).sub(f).div(h)` is the difference quotient, divided by h exactly and stated in any order, and `.at({ h: 0 })` after it is the derivative; 1/x goes the same way. A root of x has no type yet: that is G11 and G19.

### G41. Givens print as written inside expressions (1x + -3)

*Holds in part · common · 6-12 · found by: answer forms, wrong answers that pass*

{given.x} is pasted raw, so built equations print '1x + -3 = 5' and '3x + -5'; kept values may not appear in the text.

**After the attempt to disprove it:** What holds: {given.x} is pasted exactly as written. Nothing handles a coefficient of 1 or a negative after '+', so a naive template prints '1x + -3 = 5' and every tool passes it with no warning. Nothing prints a polynomial built in the check in the problem text: {kept.\*} is refused there. What does not hold: this leaves no kind of problem uncovered. Each problem is written by hand, so writing the operation sign in the text and giving the size of the number checks and prints the usual form cleanly. It is a silent formatting trap to warn about, not a coverage gap.

**Example:** Solve {given.a}x + {given.c} = {given.d} with 1, -3, 5.

**The run:** fill() -\> 'Solve \\(1x + -3 = 5\\)'. {kept.total} in text: refused.

**Today:** Type the numbers by hand (loses the given link).

**Benchmarks:** MA.6.AR.1.3, MA.7.AR.2.2, MA.912.AR.3.1

**Since the audit (2026-12-06):** fixed. In math a given prints as the expression reads. In front of a letter, a bracket, a root or π a 1 is left out and -1 is a minus sign, so the example prints 'Solve \\(x + (-3) = 5\\)'. A number below zero stands in brackets after a sign of operation, after what it multiplies and before a power: (-3)^2, where -3^2 was printed and reads as -9. A fraction before a power and a number in scientific notation beside × or ÷ stand in brackets too. A given under a root of any order is the whole number, where \\sqrt[3]{given.n} gave the root the first digit alone. A 0 in front of a letter prints a term that is not there, and the checker reports it. A kept value that is one number or one expression prints the same way, and a kept sum stands in brackets where it is multiplied, divided, taken away or raised to a power. Left as it was, on purpose: {kept.\*} stays out of the problem's text, since a problem states its givens and its check reads the same ones. And x + (-3) is not turned into x - 3, because on a sheet about adding integers the brackets are what is asked: for x - 3 the text writes the minus sign and the given is the size of the number.

### G74. Fitting a polynomial to sequence terms (finite differences)

*Holds in part · common · high school · found by: high-school finance, logic and discrete*

Works with P but each check carries its own Lagrange or difference algebra.

**After the attempt to disprove it:** There is no helper that fits a polynomial to terms. Quadratic sequences, the usual school case, can be worked out in a short 3-line check that follows the second-difference method students are taught. Cubic and higher need a Newton or Lagrange loop of about 5 lines written into each check.

**Example:** 2, 10, 30, 68, 130: n^3 + n.

**The run:** 6-line Lagrange loop: CONFIRMED.

**Today:** Hand interpolation.

**Benchmarks:** MA.912.LT.1.2, MA.912.LT.1.1

**Since the audit (2026-12-06):** fixed. `nthTerm([2, 10, 30, 68, 130])` is n^3 + n, from the differences, with the first term at n = 1 or, as `nthTerm(terms, 0)`, at n = 0. It refuses terms that do not show a polynomial rule, since any five numbers fit a polynomial of degree 4: the differences have to come out the same at least once. `sigma(f, "i", 1, n)` adds a polynomial up to n as a formula. A rule with n in a power is G14, closed on 2026-12-07: `nthTerm([5, 10, 20, 40])` is 5·2^(n-1).

### G22. Answers in sigma or integral notation, Riemann sums as a formula in n

*Confirmed · occasional · high school · found by: high-school finance, logic and discrete, high-school calculus*

No sum, integral or limit-expression type and no division by n, so 'write this limit of a sum as an integral' and closed forms in n are only text.

**After the attempt to disprove it:** The integration bounds, or the count and step of a sum, can be worked out from the problem's numbers into the text, so the answer is not wholly unchecked. But integrand and notation are pasted in and compared word for word. A Riemann sum's exact limit (26/3) is covered; its formula in n is not.

**Example:** Write lim Σ (1 + 2i/n)^2 (2/n) as an integral: ∫\_1^3 x^2 dx.

**The run:** (n+1)(2n+1)·8/(6n^2): 'div takes a number.' '\\\\int\_' + a + ... : CONFIRMED as unchecked text.

**Today:** Text, unchecked.

**Benchmarks:** MA.912.C.4.1, MA.912.C.4.2, MA.912.C.4.3, MA.912.LT.1.1

**Since the audit (2026-12-06):** the closed form can be worked out. `sigma(f, "i", 1, n)` adds a polynomial in i up to n as a formula in n, with n anywhere else in the terms, so a Riemann sum is one fraction in n and `limit(sum, Infinity)` is its area (26/3 for the example). An answer that is itself written with Σ or ∫ is still text, as the audit found.

**Since the audit (2026-12-07):** fixed. `Integral(P("x").pow(2), "x", 1, 3)` is the integral left as it is written, and `Sigma(f, "i", 1, P("n"))` a sum in sigma notation. A stated one matches when it is the same integral or sum, in any letter, and a sum with its range moved as well. Its value, 26/3, does not match it, and neither does another integrand or other ends. `.value()` works it out. A Riemann sum as a formula in n was closed with the polynomials (2026-12-06): `sigma` takes n under a fraction, and `limit(sum, Infinity)` is the area.

### A13. Factorials and binomial coefficients of a letter ((n+2)!/n!, C(n,2), ratio-test terms)

*Holds in part · occasional · high school (Algebra 2, Precalculus, AP Calculus BC) · found by: critic, other curricula*

There is no factorial for P, so expressions with n! or C(n,k) cannot be simplified by code. A natural loop on P silently gives 1, and only a hand-expanded result confirms, right or wrong.

**After the attempt to disprove it:** There is no factorial or binomial helper for P. A factorial loop bounded by a P silently returns 1. (n+k)!/n! and C(n,k) can be worked out with a one-line product loop on P, and a wrong statement is refused, so the claim that "only a hand-expanded result confirms, right or wrong" is wrong. What does not work: (1) results that are not polynomials, such as the ratio-test a\_{n+1}/a\_n = 3/(n+1) or (n-1)!/(n+1)! = 1/(n(n+1)), because P cannot divide by a letter; (2) C(n,2) printed as \\frac{n(n-1)}{2}, because the math engine writes \\frac{1}{2}n^2 - \\frac{1}{2}n and refuses the usual form.

**Example:** Simplify (n+2)!/n!. Answer: n² + 3n + 2.

**The run:** A factorial loop on P('n') returned 1: 'states n^{2} + 3n + 2 but check gives 1'. A hand-typed n.add(2).mul(n.add(1)) CONFIRMED. A wrong hand-typed n.add(2).mul(n) = n^2 + 2n also CONFIRMED.

**Today:** Type the simplified product into P. The derivation is unchecked.

**Benchmarks:** MA.912.DP.4.9, MA.912.AR.1.10

**Since the audit (2026-12-06):** fixed. `factorial`, `choose` and `arrange` take a polynomial in a letter: `factorial(n.add(2)).div(factorial(n))` is n^2 + 3n + 2, `factorial(n.sub(1)).div(factorial(n.add(1)))` is 1/(n^2 + n), and `choose(n, 2).factored()` is stated `\frac{n(n - 1)}{2}`. A loop that counts up to a letter is refused, where it ran no times and gave 1. In a ratio test the factorials divide this way; a power with n in it, such as 3^n, is G14.

### A14. Reading parts of a polynomial: degree, leading coefficient, number of terms, a named coefficient

*Holds in part · occasional · 8-12 · found by: critic, other curricula*

Naming a polynomial (cubic trinomial), its leading coefficient or its constant term works only through P methods the guide never mentions (degree(), coef()) or the internal .terms. The documented path is to glue strings, which passes the guard.

**After the attempt to disprove it:** The math engine can already work these out exactly. P has degree() and coef(power) (coef works for one letter only), and the term count comes from Object.keys(p.terms).length. None of this is in pack-format.md or the skills, there is no documented way to count terms, and the words (cubic, trinomial) need a small lookup table in the check. The documented route fails differently: the onlyRestates guard accepts words glued with +, so a wrong name such as "quartic binomial" confirms.

**Example:** Name 4x³ − 2x + 7 by degree and number of terms. Answer: cubic trinomial.

**The run:** grep finds no degree(), .coef or .terms in pack-format.md or the skills. 'return "cubic trinomial";' is refused as only writing it down. 'return "cubic" + " " + "trinomial";' CONFIRMED. P(4,0,-2,7).degree() with Object.keys(p.terms).length CONFIRMED, as did p.coef(p.degree()) = -5.

**Today:** Use the undocumented degree()/coef()/terms, or glue the words, which proves nothing.

**Benchmarks:** MA.912.AR.1.1, MA.912.AR.6.4

**Since the audit (2026-12-06):** fixed. `.degree()` (`.degree("x")` in one letter of several), `.leading()`, `.constant()`, `.coef(1)`, `.termCount()` and `.name()` are in the guide, and `.name()` gives `cubic trinomial` (`.name("es")` in Spanish), so the words come from the polynomial. A check that glues words together by hand still gets past the guard: that is part 10's.

### A27. Expressions in Greek or subscripted letters (θ, x₁, y₁, b₁, v₀)

*Holds in part · occasional · 8-12 · found by: critic, by task*

P takes one Latin letter only. Formulas with subscripts or Greek letters cannot be built: point-slope solved for y, rearranging A = ½h(b₁ + b₂) or v = v₀ + at, and expressions in θ.

**After the attempt to disprove it:** The math engine's documented P takes one Latin letter only, so x\_1, y\_1, v\_0 and θ cannot be made with it. A short route through P("x").constructor builds such letters and compares them as math, but it relies on undocumented internals. The spare-letter workaround with .tex().replace() is compared as text, where spaces matter and the chosen letters decide the term order. The rearrangements named (A = 1/2 h(b\_1 + b\_2) for b\_1, v = v\_0 + at for a or t) are blocked mainly because P cannot divide by a letter, not because of the subscripts.

**Example:** Solve y − y₁ = m(x − x₁) for y. Answer: y = mx − mx₁ + y₁.

**The run:** P('x\_1') gives "check could not be used. Cannot make a number from x\_1." P('θ') gives "Cannot make a number from θ."

**Today:** Use a spare Latin letter in the check and swap it back by hand in a text answer, which is then compared verbatim.

**Benchmarks:** MA.912.AR.1.2, MA.912.AR.2.2, MA.912.AR.2.3, MA.912.T.2.1

**Since the audit (2026-12-06):** fixed. A Greek letter is a letter: `P("\\theta")` or `P("θ")`, stated `\theta` or `θ`, with `\varphi` and `\phi` one letter and π never a letter. A letter with a number or a letter below it is its own letter (`x_1`, `v_0`, `\theta_0`): in `P`, in `Sum`, `Product` and `Power`, in `.at`, `.solvedFor` and `.derivative`, and in an interval or an inequality. The example is `Equation(...).solvedFor("y")`, y = mx - mx_1 + y_1, stated that way or as y = m(x - x_1) + y_1; A = ½h(b_1 + b_2) is solved for b_1 and v = v_0 + at for a or t. An expression is written with its Latin letters first, then its Greek ones, and Δ before them all, and is stated in any order. A name whose backslash was written once (`"\theta"` is a tab and then heta) is refused with the reason.

### G21. Factoring and solving when a degree-4+ piece has no rational root; factoring over the reals

*Holds in part · occasional · high school · found by: high-school algebra, high-school calculus*

After rational roots are removed, factored() and roots() refuse degree 4 or more (biquadratics, x^4 + 4, x^6 - 1, chain-rule results like 6x(x^2+1)^2). x^2 - 2 is not factored over the reals.

**After the attempt to disprove it:** Roots of a biquadratic whose u = x^2 roots are fractions are covered (u-substitution, short, both runtimes). What is missing: factored() and roots() refuse any rational-root-free part of degree 4 or more. A check can still build factors by hand (u-substitution, sum or difference of cubes, completing the square for x^4 + 4), but only as text in one fixed order compared word for word, and the math engine cannot confirm the factoring is complete (x^4 + x^2 + 1). Biquadratic roots with an irrational u are blocked (root of a root), and factoring over the reals exists only as hand-joined text.

**Example:** Factor x^4 + 5x^2 + 4: (x^2 + 1)(x^2 + 4).

**The run:** 'Cannot be sure this is factored completely: what is left has degree 4'. Roots of x^4-5x^2+6: 'Cannot find these roots exactly'. (x - √2)(x + √2): 'check gives x^2 - 2'.

**Today:** Substitute u = x^2 by hand for roots; text for factoring.

**Benchmarks:** MA.912.AR.1.7, MA.912.AR.6.1, MA.912.AR.6.4, MA.912.C.2.7

**Since the audit (2026-12-06):** fixed. `factored()` factors completely over the whole numbers whatever the degree: x^4 + 5x^2 + 4 is (x^2 + 1)(x^2 + 4), x^4 + 4 is (x^2 - 2x + 2)(x^2 + 2x + 2), x^6 - 1 is (x + 1)(x - 1)(x^2 - x + 1)(x^2 + x + 1), and x^4 + x^2 + 1 is (x^2 - x + 1)(x^2 + x + 1), so that a factoring is complete is worked out and not taken on trust. A factor that repeats is found whatever its degree, (x^2 + 3)^2 and 6x(x^2 + 1)^2. `roots()` and `complexRoots()` work from that factoring: the four roots of x^4 - 5x^2 + 6, a biquadratic whose u is not a fraction (x^4 - 10x^2 + 1 has √3 + √2 and the three like it), a cube root or any root (x^3 = 54 has 3∛2), and nothing from a factor that is never zero (x^5 + 32 has -2 alone). `factored("reals")` is (x + √2)(x - √2) for x^2 - 2 and `factored("complex")` is (x + 2i)(x - 2i) for x^2 + 4, each stated with its brackets in any order and its number written out. Over the reals a factor with a root beside its letter is written since G05 was closed: x^4 + 1 is (x^2 - √2x + 1)(x^2 + √2x + 1) and x^3 - 2 is (x - ∛2)(x^2 + ∛2x + ∛4). Not reached, and refused with the reason: the roots of a factor that cannot be factored and are not written with roots, as x^3 - 3x + 1 (`zeros()` gives them as decimals); for `complexRoots()` an angle that is not kept exact, as the seventh roots of 1; and one letter past degree 160.

## 2. Exact numbers beyond a fraction, one square root or π

A root keeps one radical, or π, at a time. There are no complex numbers, no exact trigonometric values, no cube roots that do not come out, and no number with two different irrationals in it.

### G06. Complex numbers

*Confirmed · most sheets on the topic · high school · found by: grade 8 and high-school number, high-school algebra*

No complex type. roots() of a quadratic with no real roots returns an empty list, which is refused; a + bi arithmetic needs a hand formatter; i^n trips look.

**After the attempt to disprove it:** No complex type: roots() refuses a quadratic with no real roots, and a + bi needs a hand formatter in every check, with equivalent forms refused. A list of hand-built complex roots prints on the key as \\text{...}, not as math. The 'look' on i^n is avoidable with known(4) (or by multiplying out), so that part of the claim is not a real block.

**Example:** Divide (3 + 2i) by (1 − i): 1/2 + 5/2 i.

**The run:** P(1,-2,5).roots(): 'The check returned an empty list.' P('i') trick gives '\\frac{5}{2}i + \\frac{1}{2}'. n % 4: 'look: check uses 4'.

**Today:** Hand a + bi formatter in each check.

**Benchmarks:** MA.912.NSO.2.1, MA.912.NSO.2.3, MA.912.NSO.2.4, MA.912.AR.3.2

**Fixed on 2026-12-06, after the audit.** `I` is i and `Complex(3, 2)` is 3 + 2i, each part an exact number of any kind. `Complex(3, 2).div(Complex(1, -1))` is `\frac{1}{2} + \frac{5}{2}i`, `I.pow(23)` is `-i` with no `look`, and a result with no imaginary part left is the real number again. `conj()`, `abs()`, `re()`, `im()` and `arg()` give its parts, `Complex.root(-12)` is `2i\sqrt{3}`, and `Complex.polar(2, PI.div(3))` is `1 + i\sqrt{3}`. `P(1, -2, 5).complexRoots()` is `1 - 2i, 1 + 2i`, where `roots()` stays the real ones. A stated answer matches written out as a + bi in any usual way: `\frac{1 + 5i}{2}`, `0.5 + 2.5i`, `2\sqrt{3}i`, and `1 \pm 2i` for the two roots. A quotient left undivided, a power of i and `\sqrt{-12}` are refused with what the check gives. The key typesets it as math.

Not done: a complex number takes whole powers only, a polynomial does not take complex coefficients, and a number written in trigonometric form, 2(cos 60° + i sin 60°), is not read as a stated answer (see G08).

### G07. Exact trig values at special angles, exact inverse trig, exact trig solutions and vector components

*Confirmed · most sheets on the topic · high school · found by: grade 8 and high-school number, high-school functions and trigonometry*

No exact sin/cos/tan of multiples of π/6 or π/4 and no exact arcsin. 'cos 60° = 1/2' is refused; floats give 0.5000000000000001; rounding asin to π/12 confirms wrong answers.

**After the attempt to disprove it:** As stated. The rounding workarounds avoid 'look' with known(180)/known(4)/known(12), but they confirm wrong exact values for angles that are not special, so they are worse than a table.

**Example:** Solve 2 sin x - 1 = 0 on \[0, 2π): π/6, 5π/6. Vector length 8 at 60°: ⟨4, 4√3⟩.

**The run:** return F(1, 2) for cos 60°: 'only writes the answer down'. PI.mul(rounded(Math.asin(v)/Math.PI, F(1,12))) on 5 sin x - 1 = 0: CONFIRMED π/12. F(8).mul(Math.cos(...)): 'not a whole number'.

**Today:** Hand special-triangle table with known(45), known(180).

**Benchmarks:** MA.912.T.1.2, MA.912.T.1.8, MA.912.T.2.2, MA.912.T.3.2, MA.912.NSO.3.2, MA.912.NSO.2.5

**Fixed on 2026-12-06, after the audit.** `sin`, `cos`, `tan`, `sec`, `csc` and `cot` take an angle in radians, `PI.div(6)`, or `degrees(30)`, and are exact at every multiple of 3° and at those halved once or twice: `cos(degrees(60))` is 1/2, `sin(PI.div(3))` is `\frac{\sqrt{3}}{2}`, `sin(degrees(75))` is `\frac{\sqrt{2} + \sqrt{6}}{4}` and `tan(PI.div(8))` is `-1 + \sqrt{2}`. `asin`, `acos` and `atan` give the angle back only when its sine, worked out exactly, is the number given: `asin(F(1, 2))` is `\frac{\pi}{6}`, and `asin(F(1, 5))`, which the audit's rounding step confirmed as π/12, is refused with the decimal way to do it. `asin.all(F(1, 2)).within(0, PI.mul(2))` is `\frac{\pi}{6}, \frac{5\pi}{6}`, every solution in the stretch, and it takes the roots of a quadratic in sin x. `Vector(cos(a).mul(8), sin(a).mul(8))` with `a = degrees(60)` is `\langle 4, 4\sqrt{3} \rangle`. For a complex number, `abs()` and `arg()` give the polar form's two numbers.

Not done: any other angle has no exact value here, and most have none in square roots at all. `sin(30)` is refused, since 30 radians is not 30°, and the message names `degrees(30)`.

### G42. All solutions with an integer parameter (x = π/6 + 2πk)

*Confirmed · common · high school · found by: high-school functions and trigonometry*

P cannot hold π beside a letter, so general solutions are hand text compared verbatim.

**After the attempt to disprove it:** π (or a root) cannot sit beside a letter, so a general solution in radians can only be text that the check puts together and that is compared word for word: spaces and 'k\\pi' against '\\pi k' are refused. The base angles π/6 and 5π/6 cannot be worked out exactly either, because there is no exact inverse trig, so the check needs a hand-picked rounding step. In degrees, P can hold '360k + 30', but with no ° and with the k term first.

**Example:** Every solution of 2 sin x - 1 = 0: π/6 + 2πk, 5π/6 + 2πk.

**The run:** PI.div(6).add(P('k').mul(PI.mul(2))): 'An expression with a letter takes whole numbers and fractions ... not a root or π.'

**Today:** PI.tex() + ' + 2\\\\pi k' text.

**Benchmarks:** MA.912.T.1.8, MA.912.T.3.7

**Fixed on 2026-12-06, after the audit.** `asin.all(F(1, 2))` is every angle whose sine is 1/2, an answer of its own kind: `\frac{\pi}{6} + 2\pi k, \frac{5\pi}{6} + 2\pi k`. `acos.all` and `atan.all` go the same way, `Every(start, step)` builds one outright, and `.add`, `.sub`, `.mul`, `.div` and `.and` move, scale and join them: `asin.all(F(1, 2)).div(2)` is every x with sin 2x = 1/2. It is a set of numbers, written with the fewest starts and the shortest step that say it, and a stated answer matches when it names the same set: the families in any order, `2k\pi` or `2\pi k`, any letter, `x =` in front, `\pm \frac{\pi}{3} + 2\pi k` for two families, two families where one would do, and `k \in \mathbb{Z}` or `\text{ for any integer } k` after. `.inDegrees()` gives `30^\circ + 360^\circ k, 150^\circ + 360^\circ k`, with its degree signs and the start first, and a stated `30° + 360°k` matches it.

Not done: the steps of the families have to fit together, each a fraction of the others, which they do for the solutions of one equation.

### G43. Answers in terms of π follow one order and fraction form

*Confirmed · common · 7 · found by: grades 6 and 7*

The plain part prints first and π goes in the numerator; 16π + 64 and (25/4)π are refused.

**After the attempt to disprove it:** Accurate, and wider than stated. An answer with π (or a root) is accepted and printed in one form only: the plain part first, everything over one denominator, fraction coefficients. Besides the two refusals listed, a negative plain part is forced to print as '-4 + 2\\pi', where a teacher writes 2π − 4. The same goes for \\frac{-1 + \\sqrt{5}}{2} against \\frac{\\sqrt{5} - 1}{2}. A decimal coefficient such as 6.25π cannot be printed at all.

**Example:** Square of side 8 with two half circles: 64 + 16π.

**The run:** "16\\pi + 64" -\> 'check gives 64 + 16\\pi'. "\\frac{25}{4}\\pi" -\> '\\frac{25\\pi}{4}'.

**Today:** Copy the check's form.

**Benchmarks:** MA.7.GR.1.3, MA.7.GR.1.4, MA.7.GR.2.2

**Fixed on 2026-12-06, after the audit.** A stated answer with π or a root in it is compared by its value, which is exact, and has to be written out. Its terms go in any order and its fraction in front or over all: `16\pi + 64`, `\frac{25}{4}\pi`, `6.25\pi`, `2\pi - 4` and `\frac{\sqrt{5} - 1}{2}` all match, and the key prints each as the pack states it. `\sqrt{12}` is still refused, with `2\sqrt{3}` named.


### G15. Two different irrationals at once (√41 + √26, π√3, π^2, comparing √10 and π)

*Holds in part · common · 8-12 · found by: grade 8 and high-school number, high-school geometry, high-school calculus*

Exact values hold one root or π at a time, so polygon perimeters on a plane, segment areas, cone areas with irrational slant, π^2/2 volumes and comparisons of different irrationals are refused.

**After the attempt to disprove it:** Comparing different irrationals is covered: compare with floats or rounded() and return the exact root() or PI, which confirms cleanly. Still a gap: any exact value combining two different radicals, or π with a root or with π (π√3, π², segment areas, cone areas with an irrational slant). Sums of distinct radicals can be glued as text with join(' + '), but like radicals are not combined, nothing is simplified, and the order must match exactly.

**Example:** Perimeter of (1,1), (6,1), (2,6): 5 + √41 + √26. Which is greater, √10 or π?

**The run:** 'Cannot add √41 and √26 and stay exact'. PI.mul(PI): 'Cannot multiply π by π'. root(10).gt(PI): 'Cannot subtract √10 and π'.

**Today:** Rounded decimals with Math.sqrt and Math.PI.

**Benchmarks:** MA.8.NSO.1.2, MA.912.GR.3.4, MA.912.GR.6.4, MA.912.C.5.7, MA.912.NSO.1.4

**Fixed on 2026-12-06, after the audit.** `root(41).add(root(26)).add(5)` is `5 + \sqrt{26} + \sqrt{41}`, `PI.mul(root(3))` is `\pi\sqrt{3}`, `PI.pow(2)` is `\pi^2`, and `root(10).gt(PI)` is true. A number is a sum of terms, each a fraction times powers of π and of primes, so two numbers are equal only when their terms are, and one is told from another with no rounding. Like roots combine and every root is simplified. The answer is stated in any order: `5 + \sqrt{41} + \sqrt{26}`.


### G16. Cube roots, nth-root radical form and fractional powers of numbers

*Holds in part · common · 8-12 · found by: grade 8 and high-school number, high-school algebra*

∛20, ∜125 and 5^(3/4) cannot be found or written exactly.

**After the attempt to disprove it:** Narrower than stated. Perfect nth roots and exact fractional powers work (27^(1/3) = 3, (−8)^(1/3) = −2), though 'cube root of 27' raises a false look for 3. A radical form such as ∜125 CAN be written: the check works out 125 = 5^3 and 4 and glues '\\sqrt\[4\]{125}', which confirms. What holds: there is no exact value type for a non-perfect nth root. So ∛20 or 5^(3/4) cannot be held, combined or compared (∛2·∛4, ∛16 + ∛54), simplification such as ∛54 = 3∛2 needs a hand-written loop, and the glued form is compared as literal text, so equivalent forms are refused.

**Example:** Write 5^(3/4) as a radical: ∜125.

**The run:** F(5).pow(F(3,4)) and F(2).pow(F(1,3)): 'is not a fraction'.

**Today:** None exact; round or type by hand.

**Benchmarks:** MA.912.NSO.1.1, MA.912.NSO.1.3, MA.8.NSO.1.7, MA.912.AR.7.1

**Fixed on 2026-12-06, after the audit.** `root(20, 3)` is `\sqrt[3]{20}`, and any root up to the 60th goes the same way. `F(5).pow(F(3, 4))` is `\sqrt[4]{125}`, `root(54, 3)` is `3\sqrt[3]{2}`, `root(16, 3).add(root(54, 3))` is `5\sqrt[3]{2}` and `root(2, 3).mul(root(4, 3))` is 2. A stated root has to have nothing left to take out and be of the lowest kind that will do; `5^{3/4}` stands for `\sqrt[4]{125}`. "The cube root" in a problem's words states the 3.


### G17. A square root of a number that already has a root (substituting an irrational solution back in)

*Holds in part · common · high school · found by: high-school algebra*

Checking a candidate like (3 - √5)/2 in a radical equation needs root() of a root value, which is refused.

**After the attempt to disprove it:** Radical equations with irrational solutions are covered: a check finds the candidates with roots() and keeps those with x - 1 ≥ 0 and (x - 1)^2 = x, both exact. What is missing: root() refuses any value that already holds a root, and two different roots cannot be added. So nested radicals are not covered: half-angle values (cos 15° = √(2+√3)/2, or (√6+√2)/4), distances or magnitudes with irrational coordinates (√(4+2√2)), denesting (√(3+2√2) = 1+√2), and x = ±√u when u is irrational.

**Example:** Solve √x = x - 1: (3 + √5)/2.

**The run:** root(x) for x = (3 - √5)/2: 'Cannot make a number from \\frac{3 - \\sqrt{5}}{2}'.

**Today:** Test the sign condition x - 1 ≥ 0 instead.

**Benchmarks:** MA.912.AR.7.1

**Fixed on 2026-12-06, after the audit.** `root()` takes a number that already has a root or π in it. `root(F(3).sub(root(5)).div(2))` is `\frac{-1 + \sqrt{5}}{2}`, `root(F(3).add(root(8)))` is `1 + \sqrt{2}`, and the half-angle value `root(F(2).add(root(3))).div(2)` is `\frac{\sqrt{2} + \sqrt{6}}{4}`. One that does not come out as square roots is kept whole and is a number like any other: `root(F(4).add(root(8)))` is `\sqrt{4 + 2\sqrt{2}}`, and its square is 4 + 2√2. What is left: the root of a sum is taken apart only into square roots. `root(PI.add(3).pow(2))` stays `\sqrt{9 + 6\pi + \pi^2}`. It is still proved to be π + 3 where the two are compared or the answer is stated. A number with two such roots in it can be refused with "Too close to tell which side of zero ... is on".


### G18. Exact answers with π in the denominator (5/π, 1/π, 2/π)

*Holds in part · common · 7-12 · found by: high-school geometry, high-school calculus*

Dividing by a number with π is refused: radius from circumference, turns of a wheel, related rates for spheres and cones, average value of sin x.

**After the attempt to disprove it:** There is no exact type for a number divided by π. A check can still work out the fraction in front with F and write it over π as text with a one-line formatter, and it checks in both runtimes. What is missing: (1) the answer is text compared word for word, so \\dfrac, an extra space or 5/\\pi is refused, which math answers would forgive; (2) every check has to carry its own formatter; (3) mixed forms such as 1/(π+1), (π+2)/π or 5/π + 1 need still more hand-built text.

**Example:** Circumference 10 cm. Radius in terms of π: 5/π.

**The run:** F(given.c).div(PI.mul(2)): 'Cannot divide by a number with π in it and stay exact.'

**Today:** Round with Math.PI.

**Benchmarks:** MA.912.GR.4.4, MA.912.GR.6.4, MA.912.C.3.10, MA.912.C.5.6

**Fixed on 2026-12-06, after the audit.** `F(10).div(PI.mul(2))` is `\frac{5}{\pi}`, `F(1).div(PI.add(1))` is `\frac{1}{1 + \pi}`, `PI.add(2).div(PI)` is `\frac{2 + \pi}{\pi}` and `F(5).div(PI).add(1)` is `\frac{5 + \pi}{\pi}`. Dividing by roots works too: `F(1).div(root(2).add(root(3)))` is `\sqrt{3} - \sqrt{2}`. The answer is stated as math, so `\dfrac`, spacing and `5/\pi` all match, and `\frac{10}{2\pi}` is refused as not in lowest terms.


### G76. Exact values passed to Math give NaN

*Holds in part · occasional · high school · found by: high-school functions and trigonometry*

F and root values do not coerce; root has no toNumber(); the NaN error does not say why.

**After the attempt to disprove it:** The facts are right: F, root and PI values do not turn into numbers inside Math or with + (F + F joins them as text), root and PI have no toNumber(), and the error says only NaN. But no kind of problem is left uncovered. Plain JavaScript numbers, or F's undocumented toNumber(), reach the rounded answer cleanly in both runtimes. The narrow gap is that a value already worked out exactly with root() or PI cannot be handed to Math, so it has to be worked again with Math.sqrt or Math.PI, and the NaN message gives no reason.

**Example:** sin 30° with F(30)/180 of π: 0.5.

**The run:** Math.sin(F(30).div(known(180)) \* Math.PI): 'the work came to NaN'. Math.asin(root(F(1,2))): NaN.

**Today:** .toNumber() on F; Math.sqrt by hand.

**Benchmarks:** MA.912.T.1.2, MA.912.T.3.7

**Fixed on 2026-12-06, after the audit.** A root, π and any number made of them has `toNumber()`, as a fraction has: `Math.asin(root(F(1, 2)).toNumber())`. It is in the pack guide. Where the work comes to NaN the message now says that `Math` takes a decimal and names `toNumber()`.


### L09. Exact-arithmetic helpers stop short: sum(), pow() and decimals beside exact values

*Holds in part · occasional · 4-12 · found by: critic, last pass*

sum() refuses roots, π and polynomials. Roots and π have no pow(), and P.pow stops at 20. F's methods refuse a decimal written in the check (0.4), though rounded() and log() accept one. Each case needs a hand loop or F("0.4").

**After the attempt to disprove it:** These are rough edges, not uncovered problems. sum() takes only whole numbers and fractions. Roots have no .pow. P.pow is capped at 20. F's methods refuse a decimal written in the check (rounded and log accept one). Each case runs clean with a one-line .reduce(add), root(k).mul(sum(...)), a one-line .mul loop, or F('0.4'). Givens are quoted strings, so F(given.x) always works. One trap: F(0.4)'s error message points to F(2,5), which draws a look. Separate from helpers, these limits are real: any power of π above 1 cannot be represented (PI.mul(PI) gives 'Cannot multiply π by π and stay exact'), and roots other than square roots cannot be represented (F(16).pow(F(1,3)) is refused, so 2∛2 cannot be stated).

**Example:** A path has straight parts of 2√2, 3√2 and 4√2 m. Total 9√2 m.

**The run:** sum of root(2).mul(k): 'Cannot make a number from 2\\sqrt{2}'. Sum of PI multiples: '...from 2\\pi'. Sum of P: '...from x + 1'. root(2).pow(3): 'root(...).pow is not a function'. P(1,1).pow(25): 'pow takes a whole number from 0 to 20'. F(3,8).lt(0.4): '0.4 is not a whole number'.

**Today:** reduce with .add, repeated .mul, or F("0.4"). A few lines each, which the guide does not mention.

**Benchmarks:** MA.912.NSO.1.4, MA.912.AR.1.10, MA.6.NSO.1.1, MA.4.FR.1.4

**Fixed in part on 2026-12-06, after the audit.** `sum()` adds roots, π and polynomials. Roots and π have `pow`, with whole powers, powers below zero and fractions: `root(2).pow(3)` is `2\sqrt{2}`. `PI.pow(2)` and `root(16, 3)` are numbers the engine holds. Still as the audit found: `P.pow` stops at 20, and a fraction's methods refuse a decimal written in the check, `F(3, 8).lt(0.4)`.


## 3. Answers with structure: equations, inequalities, points, sets and the like

Anything that is not a number, a polynomial or a plain list is text, compared character for character. The check decides the notation by hand, and the same answer written another usual way is refused.

### G25. Points, ordered pairs and vectors as answers

*Confirmed · most sheets on the topic · 5-12 · found by: grades 3 to 5, grades 6 and 7, grade 8 and high-school number, high-school algebra, high-school geometry, high-school calculus, answer forms*

**Fixed on 2026-12-05, after the audit.** `Point(1, 2)` and `Vector(4, 1)` are answers. A stated `(1/2, 3)`, `(0.5, 3)` and `\left(\frac{1}{2}, 3\right)` are the same point, `(3, 1/2)` is another, and several points are stated in any order. They give `.midpoint`, `.distance` (exact), `.slope`, `.add`, `.dot` and `.length()`.

No point or tuple type. The check joins '(' + x + ', ' + y + ')', compared letter for letter; fractions print flat as 7/2 unless built with an undocumented P(v).tex(); (x, y) as a list is unordered. Piecewise definitions likewise only text.

**After the attempt to disprove it:** Accurate. Two additions: (1) a point returned as a list is order-free, so the swapped point (3, 1/2) is accepted for the midpoint (1/2, 3), which passes when wrong; (2) a string answer bypasses all LaTeX normalising, so (\\frac{1}{2}, 3) vs \\left(\\frac{1}{2}, 3\\right) and a missing space after the comma are refused, even though they typeset the same.

**Example:** Midpoint of A(-3, 4) and B(4, 2): (1/2, 3).

**The run:** "(1/2,3)" refused vs '(1/2, 3)'; "(0.5, 3)" refused; "(\\frac{1}{2}, 3)" refused vs '\\left(\\frac{1}{2}, 3\\right)'. Critical points '(-1,9), (3,-23)' refused for spacing.

**Today:** Join exact text per check; P(v).tex() for \\frac.

**Benchmarks:** MA.5.GR.4.1, MA.8.AR.4.3, MA.912.GR.3.2, MA.912.GR.7.3, MA.912.AR.9.1, MA.912.NSO.3.4, MA.912.C.3.4

### G26. Answers that are sets

*Confirmed · most sheets on the topic · 6-12 · found by: grade 8 and high-school number, high-school data and probability, high-school finance, logic and discrete, answer forms*

**Fixed on 2026-12-05, after the audit.** `SetOf([...])` is an answer, stated in any order with its braces: `{3, 1, 2}`, `\{1, 2, 3\}`, `∅`. It takes numbers, words and sets, and gives `.union`, `.intersect`, `.minus` and `.subsets()`.

Braces are refused; a list prints without them; text needs exact element order and spacing; the empty set is an error.

**After the attempt to disprove it:** 'Braces are refused' applies only when the check returns a list. With braces the answer must be text the check builds, and then element order and spacing must match exactly. There is no form that is both order-free and printed with braces.

**Example:** A = {1, 2, 3}, B = {3, 4, 5}. A ∪ B = {1, 2, 3, 4, 5}.

**The run:** "{HH, HT, TH, TT}" refused ('check gives HH, HT, TH, TT'). "{5, 4, 3, 2, 1}" refused vs sorted text. Empty list: 'The check returned an empty list'.

**Today:** Sort in the check and copy its text; ∅ as text.

**Benchmarks:** MA.912.LT.5.1, MA.912.LT.5.4, MA.912.DP.4.1, MA.912.DP.4.7

### G28. Scientific notation

*Confirmed · most sheets on the topic · 8-12 · found by: grade 8 and high-school number, high-school data and probability, answer forms*

**Fixed on 2026-12-05, after the audit.** `"scientific"` is a form. A check returns the number, and the stated `1.6 \times 10^{8}` or `1.6 × 10^8` is read as it, checked by value and printed that way. A given in scientific notation is typeset in the problem's words. `scientific(x)` gives the mantissa and the power.

No show\_as for it; mantissas come out as 21/5, tiny values print as long decimals and huge ones as 25-digit strings; a stated 7.15 × 10^-8 is refused.

**After the attempt to disprove it:** Accurate. Also, because the hand-built form is a string, LaTeX spellings that typeset identically (10^8 vs 10^{8}) are refused.

**Example:** (3.2 × 10^4)(5 × 10^3) = 1.6 × 10^8.

**The run:** Normalising check gives '21/5 \\times 10^{-5}'. "7.15 \\times 10^{-8}" refused ('check gives 143/2000000000'). 1.204×10^24 prints '1,204,000,000,000,000,000,000,000'.

**Today:** Hand normalise loop, String(Number()), show\_as math (6-8 lines).

**Benchmarks:** MA.8.NSO.1.4, MA.8.NSO.1.5, MA.8.NSO.1.6, MA.912.DP.4.10

### G57. Matrices

*Confirmed · most sheets on the topic · high school · found by: grade 8 and high-school number, answer forms*

**Fixed on 2026-12-05, after the audit.** `Matrix(rows)` is an answer with `.add`, `.sub`, `.mul`, `.transpose()`, `.det()` and `.inverse()`, all exact. It is stated as `bmatrix`, `pmatrix` or nested brackets, and compared entry by entry by value.

No matrix type; nested lists refused; multiplication, inverse and elimination by hand; a bmatrix string by hand, or a flat list in any order.

**After the attempt to disprove it:** Accurate as stated. A 2x2 inverse takes about 4 lines including the bmatrix formatter (P(x).tex() writes each entry). A 3x3 inverse or elimination takes about 9 lines. The bmatrix string has to match the check's spacing exactly.

**Example:** Inverse of \[\[2, 2\], \[3, 4\]\]: \[\[2, −1\], \[−3/2, 1\]\].

**The run:** 'A list of answers holds numbers, words or math, not other lists.' bmatrix hand string: CONFIRMED.

**Today:** 10-15 lines of hand loops and formatter.

**Benchmarks:** MA.912.NSO.4.1, MA.912.NSO.4.2, MA.912.NSO.4.3, MA.912.NSO.4.5

### G62. Times of day, elapsed time, mixed units and remainders as written answers

*Confirmed · most sheets on the topic · 1-6 · found by: pre-K to grade 2, grades 3 to 5, answer forms*

**Fixed on 2026-12-05, after the audit.** `Time("11:35 a.m.").add(95)` is a time of day, matched however a.m. and p.m. are written, and drawn on the key's clock. `Amount(205, "min").as("h", "min")` is 3 h 25 min, matched under any of a unit's names in English and Spanish. `divide(23, 3)` is 7 R 2. Left: a problem states one answer for both languages of a pack, which is part 6.

No time or compound-unit type: parse, add, wrap at 12, a.m./p.m., padding, '3 ft 5 in', '7 R 2' by hand with known(60)/known(12); text compared exactly; the key clock refuses a.m./p.m.

**After the attempt to disprove it:** Accurate. Text is compared trimmed and lowercased, so "P.M." matches "p.m.", but "PM" vs "p.m." and "R2" vs "R 2" do not. In a two-language pack the answer is one string, so "p.m." cannot also be the Spanish "p. m.".

**Example:** Starts 11:35 a.m., lasts 95 minutes: 1:10 p.m.

**The run:** 5-line check: CONFIRMED; each bare 60: look. key clock "{}" with '1:10 p.m.': refused. '1:10 PM' vs '1:10 p.m.' differ. "7 R2" refused vs "7 R 2".

**Today:** Hand time code with var hour = known(60).

**Benchmarks:** MA.1.M.2.1, MA.2.M.2.1, MA.3.M.2.2, MA.4.M.2.1, MA.4.M.1.2, MA.4.NSO.2.4, MA.5.M.1.1

### G02. Equation or expression that models a situation

*Holds in part · most sheets on the topic · 3-5 · found by: grades 3 to 5*

**Fixed on 2026-12-05, after the audit.** `Equation(Product(given.bags, "n"), given.apples)` is the equation 6 × n = 48. A stated `n × 6 = 48`, `6n = 48` or `48 ÷ n = 6` matches, and `6 + n = 48` does not. `Sum`, `Product`, `Difference` and `Quotient` match an expression by how it is put together.

Write an equation with a letter, an expression for words, the distributive form, parentheses. The check can only paste the text together, so nothing verifies it models the words, and equivalent forms are refused.

**After the attempt to disprove it:** Holds for equations (anything with '='): there is no equation type. A check can only paste text, nothing verifies the model (a wrong '6 + n = 48' passes), and other orders, sides or spacing are refused. Holds in part for expressions: n/4 can only print as \\frac{1}{4}n, other term orders (5 + 2n) are refused, and numeric distributive forms (2(8 + 7), 2 × (8 + 7)) are text only. Does not hold for an expression from words whose answer is a polynomial in standard form (2n + 5) or in factored form with one factor (3(n + 4) via .factored()): those work out cleanly from the given numbers.

**Example:** 6 bags hold 48 apples. Equation with n apples per bag: 6 × n = 48.

**The run:** 'return given.bags + " × n = " + given.apples': CONFIRMED. "n × 6 = 48" refused. "2 \\times (8 + 7)" refused against '(8 + 7) \\times 2'.

**Today:** String concatenation, no real check.

**Benchmarks:** MA.3.AR.1.1, MA.4.AR.2.2, MA.5.AR.2.1, MA.5.AR.2.4, MA.5.AR.3.1

### G09. Logic formulas, recursive formulas and set-builder notation as answers

*Holds in part · most sheets on the topic · high school · found by: high-school finance, logic and discrete*

**Fixed on 2026-12-05, after the audit.** `Logic("p -> q").contrapositive()` is a statement in logic, matched whatever its signs (`\lnot`, `\neg`, `~`, `not`), with `.converse()`, `.inverse()`, `.not()`, `.table()` and `.equivalent()`. `Equation("a_n", P("a_{n-1}").add(4))` is a recursive rule, and an interval matches set-builder notation. Left: a rule with a letter in a power, such as a_n = 3 · 2^(n - 1), and one defined in pieces, which are part 1.

**Since the audit (2026-12-07):** nothing is left. A letter in a power is `pow` (G14), and the rule of a function in pieces is `Piecewise([rule, where it holds], ...)`, stated as cases or in a line, built with part 8a.

No type; a literal is refused, gluing pieces passes without deriving anything, and equivalent notation (\\rightarrow, \\lnot, parts swapped) is refused.

**After the attempt to disprove it:** There is no type for logic, sets or recurrences, so these answers are text compared character for character (only trimmed and lower-cased, and even spacing counts). For logic formulas the claim holds in full: a literal is refused, any glued string passes even when wrong (the converse passed as the contrapositive), and notation variants are refused. For recursive formulas and set-builder sets of linear inequalities, 'without deriving anything' is too strong. The numbers inside, and the direction of the inequality, can be worked out in a short check (d = b - a, boundary = (c - b)/a). What remains: the form is a hand-written template, variants and spacing are refused, and a glued fraction prints as 7/3 instead of \\frac{7}{3}.

**Example:** Contrapositive of p → q in symbols: ¬q → ¬p.

**The run:** 'return "r \\\\to c"': 'only writes the answer down'. a + ' \\\\to ' + b: CONFIRMED. "r \\rightarrow c" refused.

**Today:** Glue the string or make it open.

**Benchmarks:** MA.912.LT.4.1, MA.912.LT.4.3, MA.912.LT.4.4, MA.912.LT.1.2, MA.912.LT.5.1

### G24. Inequality and interval answers (domain, range, increasing intervals, third side, confidence intervals)

*Holds in part · most sheets on the topic · 6-12 · found by: grades 6 and 7, grade 8 and high-school number, high-school algebra, high-school functions and trigonometry, high-school geometry, high-school data and probability, high-school calculus, answer forms*

**Fixed on 2026-12-05, after the audit.** `Interval(low, high, ends)` and `poly.where(">=", value)` are answers. An inequality, an interval, a union and set-builder notation that say the same thing all match: `x >= 5/3`, `x \ge \frac{5}{3}`, `[5/3, ∞)`. Inequalities of the first and second degree are solved, and intervals join, meet and leave numbers out.

No interval or inequality type. The check hand-builds text, flips signs by hand, cannot write \\frac, and compares verbatim, so interval vs inequality form, \\geq vs \\ge, brackets for a two-number interval are refused; nothing works out the region.

**After the attempt to disprove it:** There is no interval or inequality type. A check works out the endpoints exactly and can write \\frac (P(v).tex()) or decimals (toNumber()). But it decides by hand which way the sign points, which ends are open and how a union splits, and it joins one fixed notation as text compared word for word. So \\geq vs \\ge, interval vs inequality form and \\left\[ … \\right) are refused, and toNumber() drops trailing zeros (0.550 becomes 0.55).

**Example:** Solve 3x − 4 ≥ 1: x ≥ 5/3. Domain of √(x - 3)/(x - 5): \[3, 5) ∪ (5, ∞).

**The run:** 'x \\\\ge ' + F(5,3) -\> 'x \\ge 5/3'. "x \\geq 3" refused vs "x \\ge 3". "(3, 11)" refused vs '3 \< x \< 11'. "(0.489, 0.551)" refused; as a list it prints without brackets.

**Today:** Hand-built string in one fixed form.

**Benchmarks:** MA.6.AR.1.2, MA.7.AR.2.1, MA.8.AR.2.2, MA.912.AR.2.6, MA.912.F.1.6, MA.912.GR.1.3, MA.912.C.3.3, MA.912.DP.1.5

### G29. Repeating decimals and non-terminating percents

*Holds in part · most sheets on the topic · 6-8 · found by: grades 6 and 7, grade 8 and high-school number, answer forms*

**Fixed on 2026-12-05, after the audit.** `"repeating"` is a form: a check returns the fraction and the stated `0.\overline{27}` is read as it and printed with its bar. A percent with no exact decimal is stated `33 1/3%`.

Decimal and percent forms refuse non-terminating values; no bar notation; a stated 0.\\overline{18} never equals 2/11.

**After the attempt to disprove it:** The repeating-decimal half holds in full: no bar notation, and a long-division algorithm must be hand-written. The fractional-percent half is narrower: 33 1/3 percent can be checked as a number and printed as 33⅓ % via show\_as mixed with unit "%" (or "percent"). Only show\_as percent refuses it, and the unit adds a space before %.

**Example:** 3/11 as a decimal: 0.\\overline{27}. 1/3 as a percent: 33 1/3%.

**The run:** '4/11 has no exact decimal form.' '100/3 has no exact decimal form.' A hand long-division loop returning '\\overline' text: CONFIRMED.

**Today:** Hand long division (about 8 lines), show\_as math.

**Benchmarks:** MA.7.NSO.1.2, MA.8.NSO.1.1, MA.6.NSO.3.5, MA.7.AR.3.1

### G52. Equations as answers (lines in any form, circles, conics, tangent lines, asymptotes, x = 7)

*Holds in part · most sheets on the topic · 6-12 · found by: grades 6 and 7, grade 8 and high-school number, high-school algebra, high-school geometry, high-school calculus, answer forms*

**Fixed on 2026-12-05, after the audit.** `Equation(left, right)` and `Line(point, point or slope)` are answers. Any equation that says the same thing of its letters matches, so the pack states the form the problem asks for: `x + 2y = 6` or `y = -\frac{1}{2}x + 3`, a circle or a conic expanded or not, `x = 7`. `.standard()`, `.solvedFor("y")` and `.meets(other)` rewrite and cross lines. Left: an equation with a function in it, such as y = 2 sin x, which is part 1.

No equation type; P gives one side and expands (no (x - h)^2). Each check hand-formats y =, signs, zeros, gcd for standard form, compared verbatim; one form only.

**After the attempt to disprove it:** There is no equation type. A check can build any equation in 1 to 4 lines, using P(...).tex() for signs, zeros and fractions and a P("u")-substitution for (x - h)^2 forms. Standard form takes 4 lines, not 15, and the vertex template need not print '- -2'. What remains is this. Text answers are compared as written (spaces and ^{2} vs ^2 matter, case does not). Only one form is accepted. The check's author must handle edge cases such as h = 0.

**Example:** Line through (2, 2) and (6, 0) in standard form: x + 2y = 6. Circle with diameter (-3,4)-(4,2).

**The run:** 'y = 4x - 4' refused vs P '4x - 4'. Standard form needed 15 lines. Vertex template 'y = (x - -2)^{2} + -1' CONFIRMED and printed. '(x - 2)^{2} + (y + 1)^{2} = 9' refused vs expanded.

**Today:** Paste a hand formatter per check.

**Benchmarks:** MA.8.AR.3.3, MA.912.AR.2.2, MA.912.AR.3.5, MA.912.GR.7.2, MA.912.GR.7.4, MA.912.C.3.2, MA.6.AR.2.2

### G63. Number words: to and from words, ordinals, other languages

*Holds in part · most sheets on the topic · K-5 · found by: pre-K to grade 2, grades 3 to 5, answer forms*

**Fixed on 2026-12-05, after the audit.** `words(325)` is three hundred twenty-five and `words(325, "es")` is trescientos veinticinco; `ordinal(3)` is third; `number("forty-six")` is 46. A stated answer matches with or without its hyphens and its "and". Left: a problem states one answer for both languages of a pack, which is part 6.

No helper; each check carries word tables (per language), and reading words back trips look on every table value; F writes 0.04 as 1/25.

**After the attempt to disprove it:** Converting to and from words in one language is a 3-line check with word lists indexed by position: no look, clean in both runtimes. 0.04 prints as 0.04 with show\_as = "decimal". The real gap: answer is one string and the check has no language, so in a two-language pack a words answer (or any text answer that differs by language) cannot be given in both languages. pack\_file also accepts an {en, es} answer table without complaint and turns it into its Python text, which then fails.

**Example:** 325 in words: three hundred twenty-five. Forty-six in digits: 46.

**The run:** Words to number: 'look: check uses 3, 4, 5, 6, 7, 8, 9, 20, 30, 40, 50'. Words function 6-8 lines.

**Today:** Hand tables with known().

**Benchmarks:** MA.1.NSO.1.2, MA.2.NSO.1.1, MA.3.NSO.1.1, MA.4.NSO.1.2, MA.5.NSO.1.2, MA.K.NSO.1.3

### G36. Numeric expressions left unevaluated (power form, prime factorization, exponent notation, expanded form)

*Confirmed · common · 1-8 · found by: pre-K to grade 2, grades 3 to 5, grades 6 and 7, answer forms*

**Fixed on 2026-12-05, after the audit.** `Power(10, 3)`, `primes(360)` and `expanded(3425)` are answers left unworked, matched in any order of their parts and never by their value: `2^3 \times 3^2 \times 5`, `3,000 + 400 + 20 + 5`.

No type for an unevaluated numeric expression: 10^3 prints 1000, 10 + 4 becomes 14. The check carries the algorithm and builds LaTeX compared character for character (2^5 vs 2^{5}).

**After the attempt to disprove it:** As claimed. Writing a single power is a one-line string check, using log(). Prime factorisation and expanded form need hand-written loops. Every one of these is compared as exact text, so ^{n} vs ^n, \\cdot vs \\times, spacing and thousands commas all cause refusals.

**Example:** Write 360 as prime powers: 2^3 × 3^2 × 5. Write 10 × 10 × 10 as a power: 10^3.

**The run:** "10^3" -\> 'check gives 1000'. "2^3 \\cdot 3^2 \\cdot 5" refused vs '\\times'. "5^{7}" refused vs '5^7'. P(10).add(4) -\> 14.

**Today:** Factoring loop plus exact-spelling text.

**Benchmarks:** MA.5.NSO.1.3, MA.6.NSO.3.2, MA.6.NSO.3.4, MA.7.NSO.1.1, MA.1.NSO.2.2

### A25. Answers that are several groups: sort into categories, partitions, equivalence classes, power sets

*Holds in part · occasional · K-5, high school · found by: critic, by task*

**Fixed on 2026-12-05, after the audit.** `Groups({ even: [...], odd: [...] })` and `Groups([[1, 4], [2, 5]])` are answers, matched in any order of the groups and of what is in each. `SetOf(list).subsets()` is a power set.

A check cannot return a list of lists. The only way is text the check joins ("2, 3, 5; 4, 6"), compared character for character, so the same groups in another order are refused. A power set's empty subset is an error. (G26 covers sets of single elements, not groups of groups.)

**After the attempt to disprove it:** A check cannot return a list of lists, but it can return a list of strings, one per group, each in brackets or braces, such as "primes (2, 3, 5)" or "{1, 4, 7}". The groups then match in any order, and the empty set ("{}" or "∅") works. What stays wrong: - Within a group, order and spacing are compared as plain text, so {5, 3, 2} is not {2, 3, 5}. - Groups left without brackets are refused with a note that looks identical to the answer. - Groups of math items need the check to write the LaTeX by hand. - None of this is in pack-format.md.

**Example:** Sort 2, 3, 4, 5, 6 into primes and composites. Answer: primes 2, 3, 5; composites 4, 6.

**The run:** return \[primes, composites\] gives "A list of answers holds numbers, words or math, not other lists." Stated "1, 4, 7; 2, 5, 8; 3, 6, 9" against the check's "3, 6, 9; 1, 4, 7; 2, 5, 8" is not confirmed. A power-set check gives "The check returned an empty list."

**Today:** Text joined in one fixed order, with that order spelled out in the question. Braces are not allowed.

**Benchmarks:** MA.K.DP.1.1, MA.2.GR.1.2, MA.5.GR.1.1, MA.5.GR.1.2, MA.912.LT.5.1, MA.912.LT.5.3

### G46. Ratios a:b

*Holds in part · occasional · 6-12 · found by: grades 6 and 7, high-school geometry, answer forms*

**Fixed on 2026-12-05, after the audit.** `Ratio(12, 20)` is an answer, with `.simplest()`, `.times(k)`, `.total()` and `.share(whole)`. It is stated `3:5`, `3 to 5` or `3/5` and compared part by part, so `6:10` is not `3:5`.

No ratio form: '2:3' is text compared letter for letter; '2 : 3' refused; a ratio 12:20 prints reduced.

**After the attempt to disprove it:** What holds: there is no ratio type. 'a:b' is text, compared character for character, so '2 : 3' and '2 to 3' are refused. Whether an equivalent ratio (3:5 against 12:20) is accepted depends only on the string the check builds. The fraction form prints a 2:1 ratio as '2', and a three-part ratio in simplest form needs a hand-written gcd. What is inaccurate: '12:20 prints reduced' happens only when the check reduces it through F. A check that builds the text from the givens keeps and prints 12:20, and '2:3' prints correctly as text.

**Example:** Volumes 8 to 27: heights 2:3.

**The run:** k.n + ':' + k.d: CONFIRMED; "2 : 3" refused.

**Today:** Text, or ask for a scale factor.

**Benchmarks:** MA.6.AR.3.1, MA.912.GR.1.6, MA.912.GR.4.3

### G48. Numerals in other bases get thousands commas or lose leading zeros

*Holds in part · occasional · 4-12 · found by: high-school finance, logic and discrete, answer forms*

**Fixed on 2026-12-05, after the audit.** The fix to L02 covers this: text a check returns is compared as text, so with `show_as = "text"` a numeral such as `101101` prints as written, with no commas and with its leading zeros.

An all-digit answer is parsed as a number even with show\_as text.

**After the attempt to disprove it:** What holds: any all-digit answer, with show\_as text, integer or math, is read as a number. The key prints thousands commas once it reaches 10000 (101,101) and drops leading zeros. The comparison drops them too, so a stated '110' passes against a check giving '0110', with no warning. This also hits any digit-string answer such as a code or a fixed-width bit pattern. What does not hold: the problem kind is not uncovered. The usual subscript form ('101101\_2', show\_as math, with the check appending '\_' + base) checks and prints cleanly, leading zeros included.

**Example:** 45 in base 2: 101101.

**The run:** Key '101,101'; '10,110,011,001'; '0110' -\> '110'.

**Today:** show\_as math with a subscript, or text with a non-digit.

### G78. Roman numerals

*Holds in part · rare · 3-5 · found by: grades 3 to 5, answer forms*

**Fixed on 2026-12-05, after the audit.** `roman(29)` is XXIX and `roman("XXIX")` is 29, from 1 to 3,999. A numeral not written the usual way is refused.

No conversion; each check carries a table with known() on every value (UK years 3-5).

**After the attempt to disprove it:** The math engine has no Roman numeral helper, so every check carries its own converter of 4–5 lines in each direction. The check does not need known() on every value: a digit-pattern converter runs with no look.

**Example:** 44 in Roman numerals: XLIV.

**The run:** Greedy table: CONFIRMED with 'look: check uses 9, 5'.

**Today:** Hand table.

## 4. Answers that are a word, a judgment or a proof

No numbers lead to the word, so a check that returns it is refused as only writing it down, while a table or a flag holding the assistant's own belief passes.

### G01. Answers that name or classify from definitions (shape hierarchy, cross-section, study type, sampling method, rule of inference)

*Confirmed · most sheets on the topic · 3-12 · found by: grades 3 to 5, high-school geometry, high-school data and probability, high-school finance, logic and discrete*

**Since the audit (2026-12-08):** fixed. The math engine works the word out and a check calls it. `always("square", "rhombus")` says whether a shape of one kind is always, sometimes or never one of another, from the definition of each kind (polygons by their sides up to 12, triangles by sides and by angles, the quadrilaterals, regular polygons), in English or Spanish; where a trapezoid is one of the kinds and the answer turns on its definition, the check says `"inclusive"` or `"exclusive"` and the math engine refuses to guess. `Shape(corners)` names a shape from its corners, the most exact name first. `study({ assigned: true })` is an experiment, and a census, a survey or an observational study from what was done; `sampling(...)` names a simple random, systematic, stratified, cluster, convenience or voluntary response sample from how it was drawn. `inference(premises, conclusion)` names the rule (modus ponens, modus tollens, hypothetical and disjunctive syllogism, the dilemmas and the rest) or one of the two fallacies, from the forms of the statements, and `follows` tests any argument by its truth table. A check that returns always, sometimes or never without calling the math engine is sent back. Cross-sections of solids are named with `solid` and `cut`, closed in part 8b.

No numbers lead to the word. Returning it is refused as only writing it down, while a lookup table or flag holding the assistant's own belief passes, even when wrong. Only an open problem is honest.

**After the attempt to disprove it:** Holds for names that come only from definitions: always/sometimes/never about shape classes, names of cross-sections, study type, sampling method, names of rules of inference. Nothing leads from numbers to the word, a literal is refused, and a flag or table of the assistant's belief passes even when it is wrong. It does not cover naming a specific figure from its coordinates or side lengths, or a valid/invalid verdict from a truth table: a short check works those out.

**Example:** Is a square always, sometimes or never a rhombus? always. Record sleep without changing anything: observational study.

**The run:** return 'always' / 'statistic' / 'modus tollens': 'only writes the answer down'. var assigned = true; return assigned ? 'experiment' : ... with wrong answer: CONFIRMED. table\[solid\]\[cut\] -\> 'rectangle': CONFIRMED.

**Today:** open = true with look\_for (unchecked).

**Benchmarks:** MA.3.GR.1.2, MA.5.GR.1.2, MA.912.GR.4.1, MA.912.DP.5.1, MA.912.DP.1.3, MA.912.LT.4.6

### G154. Proofs and written explanations

*Holds in part · most sheets on the topic · high school · found by: high-school geometry, answer forms*

**Since the audit (2026-12-08):** fixed for a proof in two columns. A problem with `prove` and `proof` gives the proof as statements and reasons, and the math engine reads each line: a statement is an equation in measures and letters or two triangles congruent or similar; a reason it knows (given, a linear pair, vertical, alternate and corresponding angles, the triangle sum, angle and segment addition, a midpoint, a bisector, a right angle, reflexive, the properties of equality, substitution, transitive, distributive, SSS, SAS, ASA, AAS, HL, AA and CPCTC, in English and Spanish) has to give the statement's form or follow from the lines before it, and the proof has to end on what it proves. A line that does not follow is refused with its number, and so is SSA. A reason the math engine does not know, a statement in words and similarity by sides in proportion send the proof back to be read. The worksheet prints the table with the statements, the reasons or neither for the student to write (`proof_show`), and the key prints it whole. The math engine reads the proof and not the picture: which angles form a linear pair is the proof's word. A sequence of moves is checked by its result with `image`. A written explanation stays open.

Proofs and rigid-motion sequences can only be open; no code checks the math in their statements and reasons.

**After the attempt to disprove it:** A proof's statements and reasons, and an open-ended 'describe a sequence of transformations' (where many sequences are correct), can only be open problems. No code checks their math, and false key\_steps build green. When the problem fixes the form of the sequence (for example, a reflection over an axis and then a translation), or asks for the result of an algebraic argument, it can be a checked problem: the check works out the answer from the figure's points or with P, with no look.

**Example:** Prove vertical angles are congruent.

**The run:** key\_steps 'm∠1 + m∠3 = 190': built as 'open ... no answer to check'.

**Today:** Teacher review.

**Benchmarks:** MA.912.GR.1.1, MA.912.GR.1.2, MA.912.GR.2.6, MA.912.LT.4.8, MA.912.LT.1.3

### G155. A proof problem cannot carry a check of the fact it rests on

*Holds in part · most sheets on the topic · high school · found by: high-school finance, logic and discrete*

**Since the audit (2026-12-08):** fixed. A proof problem is checked, not open, and an identity its step rests on is a line of it: `["k^2 + 2k + 1 = (k + 1)^2", "Factor"]` is read as polynomials, and a line that does not follow from the inductive hypothesis by algebra is refused. A sum written with dots is written as a letter, s, in the proof.

Open problems may not have a check, so the identity in an induction step cannot be verified even though P could.

**After the attempt to disprove it:** An open problem may not carry a check. A proof problem can still verify the identity its step rests on if it is written as a non-open problem: the steps and key\_steps hold the proof, and the checked answer is the step's result, for example (k + 1)^2 from P(...).factored(). The cost: the text has to ask for that result, and the key prints it as 'Answer'. The rest of the proof's lines stay unchecked.

**Example:** Induction step: k^2 + 2k + 1 = (k + 1)^2.

**The run:** 'Problem p1 is open, so it has no answer for a program to work out: take out check.'

**Today:** A separate non-open problem.

**Benchmarks:** MA.912.LT.1.3, MA.912.LT.4.8

### G64. No table of facts children take as known (coin values, sides of shapes, faces of solids, shape names)

*Holds in part · most sheets on the topic · PK-2 · found by: pre-K to grade 2, answer forms*

Coin values, a square's 4 sides, a cube's faces, which solids roll, and the name for N sides are typed per check and flagged look unless each is known().

**After the attempt to disprove it:** look is not unavoidable: known() is the math engine's designed route, and side counts and shape names can come from figure.shape.length and a list indexed by n. What holds: the kit draws coins, shapes and solids by name but owns none of their facts (coin values, faces, which solids roll, names by sides). Every check types them, and a value typed wrong passes: wrapped in known() it is only listed, and a wrong 10 for a nickel is not flagged at all.

**Example:** Quarter, dime, nickel and penny: 41 cents.

**The run:** cents table: 'look: check uses 5, 25'. side \* 4: look 4. {3:"triangle",...}\[n\]: look 3, 4, 5, 8.

**Today:** Hand table with known() on each value.

**Benchmarks:** MA.1.M.2.2, MA.2.M.2.2, MA.K.GR.1.2, MA.1.GR.1.1, MA.2.GR.2.2

**Since the audit (2026-12-07):** fixed. The math engine owns the facts and a check looks them up. `coin("quarter")` is 25 cents, and the same four values are the ones the money picture prints on its coins, so `sum(figure.money.map(function (name) { return coin(name); }))` adds a picture up. `sides("square")` is 4 and `polygon(5)` is `"pentagon"`, in English or Spanish. `solid("cube")` has `.faces`, `.edges` and `.vertices`, for prisms, pyramids and the five regular solids, and `.rolls` says which have a curved surface. A cylinder, a cone and a sphere give `.flat` and `.curved` and refuse `.faces` and `.edges`, since books count those in different ways. A value typed wrong can no longer pass: the check no longer types it.

### G65. Repeating patterns: next item, unit of repeat, broken pattern

*Holds in part · most sheets on the topic · PK-K · found by: pre-K to grade 2*

**Since the audit (2026-12-08):** fixed. `Pattern(figure.pattern)` gives `.unit`, `.period`, `.missing`, `.next`, `.at(k)`, `.mistake` (the place of the one thing that breaks the pattern) and `.belongs` (what goes there), for things by name or numbers, so no check carries a period search. A pattern takes 3 to 12 things. `ask = "unit"` and `ask = "mistake"` show every thing and the child rings the part that repeats or circles the mistake; the key rings the checked answer. `ring = "unit"` or `"mistake"` rings it where the math engine finds it, to show a child what to look for, and a ring the pattern has no place for is refused.

Next item needs the period, and writing it trips look (a pattern of things states no numbers); unit or mistake finding needs nested loops.

**After the attempt to disprove it:** Nothing trips look and nothing is slow. The next item and the unit take a two-statement period search with no look. Finding the mistake takes a three-statement nested search. Only two things hold. The math engine has no period helper, so every pattern check carries this search: the kit's own sample hard-codes '- 2', and a pattern that repeats every 3 written the same way trips look. Also, unit and mistake questions cannot use the pattern picture: they need pick (at most 6 things) or a scene laid out by hand.

**Example:** star, heart, heart, star, heart, heart, ?: star.

**The run:** 'return p\[at - 3\]': look 3. 10-line mistake finder: confirmed.

**Today:** Paste a period-search loop.

**Benchmarks:** V.C.1, V.C.2, V.C.3

### G66. Naming shapes and counting lines of symmetry from a drawing

*Holds in part · most sheets on the topic · 2-5 · found by: pre-K to grade 2, grades 3 to 5*

**Since the audit (2026-12-08):** fixed. `Shape(corners)` gives the name (`.name`, `.is("rhombus")`), `.symmetry` (lines of symmetry), `.turns`, `.regular`, `.convex`, `.parallel`, `.bySides` and `.byAngles`, exactly, with no classifier in the check. `symmetry = true` on a shape draws its lines of symmetry, worked out by the math engine, so a line drawn wrong cannot be typed in. `shape = "hexagon"` draws a regular polygon by name, from a triangle to a dodecagon, standing on a side.

A quadrilateral classifier is about 15 lines; an exact symmetry counter about 30; symmetry lines on the key are unchecked.

**After the attempt to disprove it:** Symmetry counting is covered: an exact 3-statement check, no look, fast in sval. Two things hold. (1) Naming a quadrilateral from its corners needs a hand-written branching classifier of about 7 statements in every check. (2) Symmetry lines drawn on key\_figure are typed by hand and never checked: wrong lines, the diagonals of a rectangle, pass silently. Smaller point: regular polygons cannot be drawn as shape (corners must be whole numbers or halves). They need a scene polygon with decimal corners and a tolerance compare in the check.

**Example:** Lines of symmetry of a 6 by 4 rectangle: 2. Name (0,0), (5,0), (8,4), (3,4): rhombus.

**The run:** 15-line classifier: CONFIRMED 'rhombus'. 30-line counter: CONFIRMED 2 (sval 125 ms).

**Today:** Carry the routine in each check.

**Benchmarks:** MA.2.GR.1.3, MA.3.GR.1.2, MA.3.GR.1.3, MA.4.GR.1.1, MA.5.GR.1.1

### A18. Universal claims: always, sometimes or never; true for every n?

*Holds in part · occasional · 3-12 (challenge sets), high school logic · found by: critic, by task*

**Since the audit (2026-12-08):** fixed for polynomials, and as far as trying cases can go otherwise. `claim(P("x^2"), ">", P("x"), domain)` decides always, sometimes or never exactly over the reals, the integers, whole, counting, even, odd, positive or negative numbers, or an interval, for any polynomial in one letter, and for an identity in several. `divides(3, P("n^3 - n"), "integer")` decides divisibility by residues. `claim(test, domain)` tries cases: a case each way proves sometimes, and over a finite list or span it decides any verdict; over numbers without end, every case true is refused, since it proves nothing. A check that returns the word itself is sent back. Claims such as 2^n > n for every n, which need induction, are proved in two columns (G155).

The math engine has its own form "always" for asking whether a claim holds for all numbers. A check can prove the claim only when it reduces to a polynomial identity or a finite case split. Anything else (primality, inequalities, divisibility) can only be sampled over a range, and a sampled check confirms a false "always" with no look.

**After the attempt to disprove it:** Some claims can be decided exactly: a counterexample search proves "sometimes", a residue case split proves divisibility of a polynomial, and the discriminant settles a quadratic inequality. Claims that need induction or anything outside polynomials cannot be proved for all n. Examples: 2^n \> n, "prime for every n", and inequalities over a restricted domain such as fractions below 1. For these a sampled "always" is confirmed with no look, even when it is false.

**Example:** Is n² + n + 41 prime for every whole number n? Answer always, sometimes or never. Answer: sometimes (n = 40 gives 1681 = 41²).

**The run:** critic/asn.toml (level challenge, form always): check and cross\_check both test n in range(0, 10) and return "always". check\_answers prints "ok p1 / 1 of 1 answers confirmed", exit 0, no look.

**Today:** A P identity proves some claims (the probe's check that (2a+1)+(2b+1) halves to whole coefficients returned "always" and was confirmed). Otherwise the assistant finds a counterexample itself and the check tests only that one. This proves "sometimes" but can never prove "always" or "never".

**Benchmarks:** MA.912.LT.4.10, MA.912.LT.4.6, MA.912.LT.1.3

## 5. Standard methods the kit does not own

These can be worked out today, but each check has to carry the method itself, written by hand every time.

### G56. Systems of three linear equations and linear-programming vertices

*Confirmed · most sheets on the topic · high school · found by: grade 8 and high-school number, high-school algebra*

**Fixed on 2026-12-05, after the audit.** `solve(rows)` solves equations of the first degree exactly, each row the numbers in front of the letters and what they come to. `corners(rows)` gives the corners of a region of inequalities as points, and `greatest(list, by)` picks the best.

No solver; Gauss-Jordan and vertex enumeration with constraints typed twice live in each check; loop bounds trip look.

**After the attempt to disprove it:** There is no solver. A 3×3 system needs a hand-written determinant (Cramer's rule, about 4 lines) or Gauss-Jordan in the check. An LP needs hand vertex enumeration with a feasibility filter (about 7 lines). Answers such as (2, -1, 3) or '34 at (6, 4)' are text compared as written. A look from a loop bound is avoidable (.length or .map) and is not part of the gap.

**Example:** Max P = 3x + 4y with x + y ≤ 10, x + 2y ≤ 14: 34 at (6, 4).

**The run:** Hand Gauss-Jordan (10 lines): CONFIRMED '(2, -1, 3)'. 'c \< 3': 'look: check uses 3'.

**Today:** Long hand algorithm.

**Benchmarks:** MA.912.AR.9.8, MA.912.AR.9.7, MA.912.AR.9.5

### G59. Normal-distribution probabilities and percentiles

*Confirmed · most sheets on the topic · high school · found by: high-school data and probability*

**Fixed on 2026-12-05, after the audit.** `normal(mean, sd)` gives `.below(x)`, `.above(x)`, `.between(a, b)` and `.cutoff(area)`, to the places of a printed table once rounded. Left: a picture of the curve, which is part 8.

**Since the audit (2026-12-07):** the picture is `normal_curve`, with regions shaded (G86).

No erf or distribution function; each check carries a series and bisection; the usual approximation trips seven look warnings.

**After the attempt to disprove it:** Accurate, except that the look warnings can be avoided. A power series plus a tolerance bisection (about 3 lines) runs clean and fast in both runtimes. It is still a numerical algorithm written by hand in every check. A normal curve with a shaded area cannot be drawn.

**Example:** N(70, 4): 90th percentile 75.1. P(Z \< 1.23) = 0.8907.

**The run:** Abramowitz-Stegun: look 0.3275911, 1.061405429, ... Series plus 100-step bisection 307 ms in sval.

**Today:** Hand Taylor series and bisection (4-8 lines).

**Benchmarks:** MA.912.DP.2.2

### G58. No statistics helpers (median, quartiles, mode, MAD, SD, r, regression)

*Holds in part · most sheets on the topic · 4-12 · found by: grades 6 and 7, high-school data and probability, pictures*

**Fixed on 2026-12-05, after the audit.** `Data(list)` gives the mean, median, mode, range, quartiles, IQR, five-number summary, outliers, MAD, variance and standard deviation exactly, the line of best fit and r. `sd` and `variance` ask which kind, sample or population. A given can be a list, so the data is typed once. `sort()` with nothing in its brackets is refused. A box plot, on the key or the worksheet, is compared with the list its problem gives since part 9 was closed (G164).

Every measure past the mean is hand sort-and-index or normal equations (3-12 lines); quartile convention not tied to box\_plot; default .sort() orders as text and a wrong median checks out.

**After the attempt to disprove it:** There are no statistics helpers, but each measure is 1-4 lines and runs clean. What holds: (a) the default .sort() orders numbers as text and a wrong median checks; (b) a box plot on the key is five numbers typed by hand that nothing compares with the data or the check's quartiles; (c) regression equations cannot be stated or printed with decimal coefficients as math, because P writes fractions. The claimed 621 ms in sval was not reproduced (25 ms).

**Example:** Times 9, 72, 105, 64, 8: median 64. IQR of 2, 4, 5, 6, 7, 8, 9, 10, 12: 5.

**The run:** \[9,72,105,64,8\].sort(); d\[2\] -\> 72, CONFIRMED with 72. Quadratic regression 621 ms in sval. Line plot median needed a lt/gt comparator.

**Today:** Hand formulas with F and a numeric comparator.

**Benchmarks:** MA.6.DP.1.2, MA.6.DP.1.3, MA.6.DP.1.5, MA.7.DP.1.2, MA.912.DP.2.1, MA.912.DP.2.4, MA.912.DP.2.7, MA.4.DP.1.2

### G60. Counting: factorial, nPr, nCr

*Holds in part · most sheets on the topic · high school · found by: high-school data and probability*

**Fixed on 2026-12-05, after the audit.** `factorial(n)`, `arrange(n, r)` and `choose(n, r)` are exact however large, and `binomial(n, p)` gives exact probabilities.

No helper; the obvious plain-number factorial is refused (155117519.99999997) or silently wrong for large n.

**After the attempt to disprove it:** There is no named helper, but exact counting is a one-line product of F over range(), clean in both runtimes. The real gap: judge() accepts any whole Number, so a factorial or product past 2^53 done in plain numbers checks with a wrong value and nothing warns. Also, a BigInt literal (1n) passes on the command line and fails in the page where eval is forbidden.

**Example:** Choose 15 of 30 players: 155,117,520.

**The run:** fact(30)/(fact(15)\*fact(15)): 'not exact'. F loop: CONFIRMED.

**Today:** F loop per check.

**Benchmarks:** MA.912.DP.4.9, MA.912.DP.4.10

### G61. Discrete algorithms (spanning trees, shortest paths, critical path, coloring, bin packing, voting, power indices, apportionment)

*Holds in part · most sheets on the topic · high school · found by: high-school finance, logic and discrete*

**Fixed on 2026-12-05, after the audit.** `Network(roads)` gives the shortest tree, the shortest way, the fewest colours and each place's degree. `Schedule(jobs)` gives the least time and the critical path. `packed(sizes, room)` packs bins four ways. `Election(ballots)` counts by plurality, Borda, runoff, pairwise and Condorcet. `apportion` shares seats by five methods, and `power` gives the Banzhaf and Shapley-Shubik indexes. A network, a schedule and a set of ballots are each given as a list, so the problem states their numbers. Where two answers are equally right, the helper refuses.

Each takes 5-15 lines per check; numbering vertices trips look; quota floors need BigInt.

**After the attempt to disprove it:** Holds: there are no helpers, so each check hand-writes the algorithm the student is learning (2-4 lines in my tests). Inaccurate: 5-15 lines (2-4 sufficed). Numbering vertices need not cause look: letter names or index brackets avoid it. Quota floors do not need BigInt: Math.floor(p \* seats / total) and p \* seats % total are exact. A network can be drawn with scene, by hand, and its key marks are unchecked.

**Example:** Pack 7, 6, 5, 4, 4, 3, 2, 2 lb into 10-lb bins first-fit decreasing: 4 bins.

**The run:** All ran; chromatic with vertices 0..7: 'look: check uses 3, 4, 5, 6, 7'. Hamilton needed x.n/x.d and BigInt(1).

**Today:** Hand algorithm each time.

**Benchmarks:** MA.912.LT.2.1, MA.912.LT.2.2, MA.912.LT.2.3, MA.912.LT.3.1, MA.912.LT.3.3, MA.912.LT.3.4

### G68. Numeric equation solving (approximate zeros, intersections, rates such as APR and IRR)

*Confirmed · common · high school · found by: high-school algebra, high-school functions and trigonometry, high-school finance, logic and discrete, high-school calculus*

**Fixed on 2026-12-05, after the audit.** `zero(f, low, high)` and `zeros(f, low, high)` find where a function or a polynomial is zero, to be rounded by the check. A rate such as an APR is the zero of what the payments come to.

roots() refuses irreducible cubics and there is no root finder; P refuses decimal coefficients; each check carries bisection whose iteration counts trip look.

**After the attempt to disprove it:** There is no root finder. roots() refuses an irreducible cubic, so every approximate zero, intersection, APR or IRR check carries its own bracket scan and bisection (4-6 statements). Two details are wrong. Bisection need not trip look: stopping on a power-of-ten width, or on the two ends rounding alike, uses no unstated number. P refuses only a raw float such as 11.47; it takes '11.47' or F('11.47'), though it then prints the coefficient as a fraction.

**Example:** Zeros of x^3 - 3x + 1 to the hundredth: -1.88, 0.35, 1.53. $10,000 repaid with 36 × $305: APR 6.17%.

**The run:** 'Cannot find these roots exactly: what is left has degree 3'. Bisection: CONFIRMED with 'look: check uses 200' / '0.5, 60'. P(-16, 11.47...): 'not a whole number'.

**Today:** Hand bisection with known().

**Benchmarks:** MA.912.AR.6.1, MA.912.AR.9.2, MA.912.F.1.6, MA.912.T.1.8, MA.912.FL.2.12, MA.912.FL.3.12

### A01. Probabilities and critical values from t, chi-square and other non-normal distributions

*Holds in part · common · high school (AP Statistics, IB) · found by: critic, other curricula*

**Fixed on 2026-12-05, after the audit.** `tDist(df)`, `chiSquare(df)` and `fDist(df1, df2)` give the same areas and cutoffs as `normal`, and `.beyond(x)` is both tails.

P-values and critical values for t, chi-square or F tests need the distribution's area. The math engine has no such function, so each check carries its own integrator or series, and its constants trip look. G59 covers only the normal distribution.

**After the attempt to disprove it:** The math engine has no t, chi-square or F distribution function (CDF or inverse). A check can work out a p-value or critical value for integer df in 3 to 6 lines of closed-form code (t: arctan plus a finite cosine sum; chi-square: a Poisson sum for even df, an erf series for odd df). It runs clean with no look if loop bounds are written as 100 rather than 1e-12. But the formula is hand-written in every check, nothing verifies it, and it grows for critical values (bisection) and for F.

**Example:** A one-sample t test gives t = 2.10 with 15 degrees of freedom. Find the two-sided p-value to three decimal places. Answer: 0.053.

**The run:** t: a check of about 11 statements (gamma ratio plus Simpson integration of the t density) gave 53/1000, CONFIRMED with 'look: check uses 4'. Chi-square 7.2 with df 3 by an erf series gave 0.066, CONFIRMED with 'look: check uses 15' (from 1e-15).

**Today:** State the p-value or t\* in the problem and use known('2.131'), or carry 10+ lines of numerical code per check and mark its constants known(). Nothing checks that code.

**Benchmarks:** MA.912.DP.1.5, MA.912.DP.5.9, MA.912.DP.5.10, MA.912.DP.5.11

### G67. No way inside a check to write a number in a built answer (tex, show, decimal)

*Holds in part · common · 3-12 · found by: grades 3 to 5, grades 6 and 7, grade 8 and high-school number, high-school data and probability*

**Fixed on 2026-12-05, after the audit.** `show(x, form)` and `tex(x)` write a number inside text a check builds, as the key would print it, and a fraction has `.show(form)` and `.tex()`. Text that is math matches however its signs are spelled.

Checks have no tex() or show(); F prints 5/3; toNumber() leaks float noise. Every compound text answer formats numbers and signs by hand; joining a list loses decimal and comma formatting.

**After the attempt to disprove it:** Checks have no show() or tex(), F has no tex(), and F prints '5/3'. So when a check joins numbers into text, it has to format each one itself: toNumber() for decimals, P(v).tex() for stacked fractions, toLocaleString for commas, and percent, money, mixed numbers and signs by hand. A joined list of F gives '1/4, 3/10, 2/5' and is refused against decimals. Math built as a string is compared as exact text, so a spacing difference is refused. Not true: toNumber() leaking float noise. It prints school decimals exactly; only values below about 1e-6 (exponent form) or with more than 15 digits go wrong. Each example takes one or two statements, with no look.

**Example:** Project ⟨4, 1⟩ onto ⟨2, 3⟩: ⟨22/13, 33/13⟩. 52% ± 3.1%.

**The run:** v.tex: 'not a function'; show/KitShow: 'not defined'. 'y = ' + (0.3/3) + 'x' -\> 'y = 0.09999999999999999x'. Joined list gives '1/4, 3/10, 2/5'.

**Today:** P(x).tex() trick, toFixed, hand signs.

**Benchmarks:** MA.8.AR.4.3, MA.912.NSO.3.4, MA.912.DP.1.5, MA.912.DP.2.3, MA.4.NSO.1.5

### G69. Numeric integration and optimisation

*Holds in part · common · high school · found by: high-school calculus*

**Fixed on 2026-12-05, after the audit.** `integral(f, low, high)`, `minimum`, `maximum` and `derivative(f, at)` work on a function or a polynomial, to be rounded. A polynomial also has `.derivative()`, `.antiderivative()` and `.integral(a, b)`, exact.

No integrator or minimiser; Simpson's 4, ternary search's 3 and loop counts trip look; 100,000 steps take 8 s in the page interpreter.

**After the attempt to disprove it:** There is no integrator, minimiser, derivative or antiderivative helper, so each check carries a short numeric loop of 2-4 statements. The math engine does not judge whether that method's error is small enough for the rounding asked: rounded() guards only float noise near a half. Not true: look is not forced (midpoint n = 1000, Simpson weights written 2\*(1 + i%2) with known(3), a bisection minimiser with power-of-ten widths), and n = 1000 is fast in sval.

**Example:** ∫0..1 e^{-x^2} dx to three places: 0.747.

**The run:** Simpson: CONFIRMED with look 4. Ternary search: look 200, 3. Midpoint n = 100000: sval 8072 ms.

**Today:** Hand loops, known(), n ≤ 1000.

**Benchmarks:** MA.912.C.1.12, MA.912.C.3.7, MA.912.C.4.4, MA.912.C.4.10

### G71. Coordinate-geometry building blocks (distance, slope, parallel and perpendicular, intersection, area from corners)

*Holds in part · common · 6-12 · found by: high-school geometry, pictures*

**Fixed on 2026-12-05, after the audit.** A point gives distance, midpoint and slope exactly, `Line` builds a line through two points or with a slope, `.meets` crosses two lines, and `area(points)` is the area inside corners. Left: naming a quadrilateral from its corners, which is G66.

No point type or helpers; each check writes d2(), sl(), a shoelace loop and branches.

**After the attempt to disprove it:** Distance, slope, midpoint, parallel and perpendicular, intersection, polygon area and triangle type each take one or two exact statements with no look, so these are covered. What holds is narrower: there is no point type, and naming a quadrilateral from its corners needs a hand-written classifier of about 7 statements in each check (the same as G66).

**Example:** Classify A(0,0), B(3,4), C(8,4), D(5,0): rhombus.

**The run:** About 12 statements before CONFIRMED; shoelace loop over figure.points: ok 24.

**Today:** Helpers inside each check.

**Benchmarks:** MA.912.GR.3.1, MA.912.GR.3.2, MA.912.GR.3.4, MA.6.GR.1.3

### G73. Rounding up or down, whole parts and mod

*Holds in part · common · 4-12 · found by: high-school finance, logic and discrete*

**Fixed on 2026-12-05, after the audit.** `floor`, `ceil` and `mod` are exact on fractions, and `rounded(x, to, "up")` or `"down"` rounds one way. `Math.floor`, `Math.ceil` and `Math.round` refuse a decimal the computer worked out that lies too near the line to call.

rounded() rounds to nearest only and F has no floor or ceiling; Math.floor on floats is accepted as exact; -17 % 5 gives -2.

**After the attempt to disprove it:** There is no floor, ceiling, whole-number division or mod helper, and rounded() rounds to nearest only. Still, a one-line check gets floor or ceiling exactly in both runtimes, through F's toNumber() or BigInt q.n / q.d. Neither is documented for checks. What actually holds: (1) the natural check Math.floor(given.a / given.b) on decimal givens quietly gives 6 for 0.70/0.10, and a pack stating 6 passes with no warning; (2) JavaScript's % gives -2 for -17 % 5, so the ((a % b) + b) % b idiom is needed; (3) the BigInt workaround written with a literal such as 1n fails in the page interpreter.

**Example:** Stamps cost $0.10. How many for $0.70? 7.

**The run:** F(...).floor: 'not a function'. Math.floor(0.70/0.10) -\> 6 accepted as exact. x.n / x.d + 0: 'Cannot mix BigInt'.

**Today:** BigInt x.n / x.d or a loop.

**Benchmarks:** MA.912.FL.3.11, MA.912.FL.3.5, MA.912.LT.3.3, MA.4.NSO.2.4

### G77. Constants that belong to a formula trip look (b^2 - 4ac, Simpson's 4, sphere's 4/3)

*Holds in part · occasional · high school · found by: high-school algebra, high-school calculus, answer forms*

**Fixed on 2026-12-05, after the audit.** `known( )` marks everything written inside its brackets, so `known(F(4, 3))` marks both numbers of a formula's constant, and a fact marked once is known wherever the check writes it again.

Formula constants count as unstated; only known(), meant for world facts, clears them, and known(F(4, 3)) still warns.

**After the attempt to disprove it:** Coverage is refuted. Wrapping each formula constant in known(n), the math engine's documented way to mark a number the problem takes as known, clears the look in both runtimes, and so does naming the formula in the text. Two narrow parts hold. known() clears only a bare number written directly inside it, so known(F(4, 3)) still warns about 4. And the guide describes known() for facts about the world (60 minutes), not for constants in a formula.

**Example:** Discriminant of 3x^2 - 5x + 1: 13.

**The run:** 5\*5 - 4\*3\*1: 'look: check uses 4'. PI.mul(known(F(4,3))): look 4.

**Today:** known(4), F(known(4), known(3)).

**Benchmarks:** MA.912.AR.3.1, MA.912.AR.3.2, MA.912.GR.4.4

## 6. One answer, in one form, in one language, for each problem

A problem states one answer and one known mistake. Parts (a), (b), (c), a choice among options, an answer that may vary, an answer within a tolerance and a word answer in two languages have no place to go.

**Now:** all eleven rows are closed, on 2026-12-07. What each fix does, and what it does not reach, is under its gap below.

### G165. Answers whose order matters match in any order when the check returns a list

*Confirmed · most sheets on the topic · K-12 · found by: pre-K to grade 2, grades 3 to 5, grades 6 and 7, grade 8 and high-school number, high-school algebra, high-school functions and trigonometry, high-school geometry, high-school data and probability, high-school finance, logic and discrete, answer forms, wrong answers that pass*

Lists compare as sets and the key prints the stated order, so orderings, (x, y), quotient then remainder, tens then ones, five-number summaries, next terms, truth-table columns, seats per state are confirmed when swapped. Only text the check joins keeps order, and nothing warns.

**After the attempt to disprove it:** The guide (pack-format.md line 646) documents the join path: 'Text a check joins itself is compared as written, for when the order is the answer.' Nothing warns when a list is returned for an ordered answer, and the multiset match confirms a wrong order. 'Loses formatting' is only partly true. A stated comma list is printed as plain text either way, so for integers and fractions a joined answer prints exactly like a list. The cost appears where String(F) is not the wanted form, and the check must format by hand: mixed numbers (the join gives 5/4, 3/2, 7/4 and '1 1/4, ...' is NOT CONFIRMED), decimals (the join gives 1/4, 2/5, 1/2 unless the check maps .toNumber()), money and percent.

**Example:** Order 3/4, 1/2, 2/3 from least: 1/2, 2/3, 3/4. Solve x + y = 2, x - y = 4: 3, -1.

**The run:** "15, 7, 12" vs sorted check: CONFIRMED. "-1, 3" for \[3, -1\]: CONFIRMED, key prints -1, 3. Five-number summary '64, 85, 77, 71, 87': key prints it. p→q 'T, T, F, T': CONFIRMED.

**Today:** Return .join(', ') text (loses formatting).

**Benchmarks:** MA.K.NSO.2.3, MA.3.NSO.1.3, MA.4.FR.1.4, MA.6.GR.1.1, MA.8.AR.4.3, MA.912.AR.9.1, MA.912.GR.2.4, MA.912.T.4.6, MA.912.DP.2.1, MA.912.LT.3.3, MA.912.LT.4.2

**Since the audit (2026-12-07):** fixed. A list a check builds, `[a, b]`, is stated in the order it is built: an ordering, x then y of a system, a five-number summary, the terms that come next. Stated in another order it is refused, and the note says so and names the two ways out. Solutions come in no order, so a list the math engine works out itself is stated in any: `roots()`, `complexRoots()`, `zeros`, `turningPoints()`, `within`, `mode()`, `outliers()`, `corners` and their like. `AnyOrder([a, b])` says the same of any other list, and `Ordered` puts one of the math engine's lists in order. This changes what a pack written before can rely on: a list of solutions built by hand needs `AnyOrder`, as two of the kit's own fixtures did. A list made with `map` or `filter` from one of the math engine's is in the order it was made.

### G183. Answers with several parts: a dropped root, a typed sign, a tie

*Confirmed · common · K-12 · found by: wrong answers that pass*

Nothing knows how many answers a question has.

**Example:** Solve x^2 = 49: 'return root(given.n)' gives only 7.

**The run:** ok, key 7. '"x \> " + ...' for -2x \> 6 gives 'x \> -3', ok. Tallest of two equal trees: ok.

**Today:** roots() for polynomials.

**Benchmarks:** MA.6.AR.1.2, MA.7.AR.2.1, MA.912.AR.3.1, MA.K.M.1.2

**Since the audit (2026-12-06):** two answers that differ by a sign can be stated as one, `\pm 7` or `1 \pm 2i`, against a check that returns both, and `complexRoots()` gives every root of a polynomial where `roots()` gives the real ones. A check that returns one answer of two still passes, as the audit found.

**Since the audit (2026-12-07):** fixed, as two things `check_answers.mjs` sends back to be looked at and one it refuses. Where the problem's words ask to solve, or for the solutions, roots or zeros (in English or Spanish), its text holds an equation in one letter of degree two or more that the math engine solves, and the answer is one of its several solutions, the result is `look`, with the solutions named. Words that ask for one stop it: positive, negative, greater, least, `x > 0`, "is not 0". A check that returns an inequality in a letter as text, with signs typed that point one way only, is sent back too; choosing the sign in the code, or building the inequality with `where`, is not. `greatest` and `least` refuse a tie between two different things, and take what a tie gives: `greatest({ Rosa: a, Theo: b }, "Same")`. Not reached: an equation that is not a polynomial in one letter (a trigonometric one has `asin.all`), an equation that stands only in a picture, and a comparison a check writes by hand with `?:`, which still takes one of two equal things without a word.

### G190. Multiple-choice and select-all on worksheets

*Confirmed · common · 3-12 · found by: grades 3 to 5*

choices only on young sheets; options live in text and nothing checks exactly one is right.

**Example:** Greatest of 5/8, 3/4, 1/2, 6/8: B (but D ties).

**The run:** choices on grade 4: refused. Two correct options: CONFIRMED 'B'.

**Today:** Check every option and throw on ties.

**Benchmarks:** MA.3.FR.2.2, MA.4.FR.1.4, MA.5.FR.2.3

**Since the audit (2026-12-07):** fixed. `choices` on a sheet with a grid gives two to six answers to choose from, as numbers, math or words. The sheet letters them A, B, C in place of the answer line; the key prints the letter of the answer and of what each trap leads to, and fills the right one in. Exactly one choice has to be the answer: none, or a second one equal to it (6/8 beside 3/4), is refused. A problem that asks for every choice that fits states them all, and the key prints each letter. Word choices are given in each language, in one order. The numbers the choices print count as numbers the problem states. Not reached: a choice that is a picture on a sheet with a grid (a young sheet has those), and more than six choices.

### G228. Multi-part questions on one stem and one picture

*Confirmed · common · high school · found by: high-school calculus*

No parts (a), (b), (c); AP-style questions split and repeat the stem and figure; a list prints without labels and in any order.

**After the attempt to disprove it:** There is no way to have parts (a), (b), (c) share one stem and one picture with a checked, labelled answer for each part. An unknown 'parts' key is accepted silently. A list answer is matched in any order, and the key prints the STATED order, so a multi-part list with the parts in the wrong order passes and prints wrong. Text a check joins itself keeps the order and labels, but prints as plain text (fractions as 3/2, roots as raw LaTeX) under a single show\_as. The remaining workaround is one problem per part, repeating the stem and figure.

**Example:** s(t) = t^2 - 4t + 3: s(0) = 3; v(4) = 4; rest at t = 2.

**The run:** No parts field; '5, 3' vs \[3, 5\]: CONFIRMED.

**Today:** One problem per part.

**Benchmarks:** MA.912.C.3.6, MA.912.C.3.9

**Since the audit (2026-12-07):** fixed. A problem gives two to eight `[[problem.part]]` tables, lettered (a), (b), (c) in the order given. The problem keeps the stem, the givens, the picture, the hints, the work line and one solution; each part has its text and its own answer, check, cross-check, trap, unit, choices and what to look for, or is open. Each part is checked alone and listed as `id.a`, so one wrong part fails alone. The sheet letters the parts and gives each room to work and a place to answer; the key prints each part's answer under its letter, and the solution states them at `{answer.a}`, `{answer.b}`. An unknown `parts` key is refused, as every unknown key now is. Not reached: a part has no picture, hints or solution of its own; parts do not nest, (a)(i); and a part's check cannot read another part's answer, so a later part works the earlier one out again from the givens. A young sheet has no parts.

### G38. A key picture cannot show an answer of more than one number

*Confirmed · common · PK-12 · found by: pre-K to grade 2, grades 6 and 7, high-school functions and trigonometry, high-school finance, logic and discrete, answer forms, pictures*

Each "{}" in key\_figure is replaced by the whole answer, so two bond parts, two bars, several table cells or points print the full list in every blank.

**After the attempt to disprove it:** Accurate, except the example. 'Two same numbers make 8' works with answer '4', because every '{}' gets the same single value. The gap is for blanks that need different values (bond parts, table cells, an (x, y) point, bars). The workarounds are worse than 'unchecked': wrong typed values beside a '{}' pass with no warning, and {kept.name} in key\_figure is not filled and is not refused.

**Example:** Two same numbers make 8: 4 and 4 in the bond.

**The run:** key bond \[8, "{}", "{}"\] with "4, 4": confirmed, each part shows '4, 4'. Three "{}" table cells each print '3, 1, 3'. Point with a list: 'x is a number ... not 2, -1'.

**Today:** One-blank problems, or typed values (unchecked).

**Benchmarks:** MA.K.AR.1.2, MA.1.NSO.1.3, MA.6.AR.3.3, MA.912.F.2.5, MA.912.FL.2.6

**Since the audit (2026-12-07):** fixed. `{answer.1}` to `{answer.9}` is the first to the ninth thing a list answer states, and `{answer.a}` the answer of a part. Each goes in `key_figure`, as a label or where the picture takes a number (the two parts of a bond, a bar, a cell, the x and y of a point), and in the steps of a solution. `{}` is still the whole answer. A place for a thing the answer does not state is refused. Not reached: an answer that is one thing with several numbers in it, such as the point (2, −1), a ratio or a quotient with what is left, is not taken apart. Where the picture needs its numbers one at a time, the check returns them as a list.

### G40. Word answers in a two-language pack print in one language

*Confirmed · common · K-12 · found by: answer forms*

answer is one string, so day names, true/false and 'no solution' print the same under both languages; a unit in one language only passes and drops on the other side.

**After the attempt to disprove it:** As claimed, and wider. The validator requires {} in the last solution step in every language, so the Spanish solution also ends on the English word. A word in given prints the same in both languages. A per-language answer table is not accepted. A unit missing in one language is not caught.

**Example:** Monday plus 4 days: Friday / viernes.

**The run:** Spanish key: 'Respuesta: Friday', 'Respuesta: true'. Unit only en = "degrees": Spanish key 'Respuesta: 55'.

**Today:** One pack per language.

**Benchmarks:** MA.1.M.2.1, MA.3.M.2.2, MA.912.LT.4.2

**Since the audit (2026-12-07):** fixed. An answer that is a word is stated in each language of the pack, `answer = { en = "Friday", es = "viernes" }`. Its check is run once for each and is handed `language`, so each is worked out and neither is only typed; a trap is run the same way. The key, the list at its top, the last step of each language's solution and the worked example print each language's own. Choices that are words are given in each language. A word the problem itself gives goes in `given` in each language, `start = { en = "Monday", es = "lunes" }`, so each text prints its own and the check reads the one being checked. A unit given in one language and not the other is refused. An answer in each language is for words: a number is stated once, and `[numbers.<code>]` says how a language writes it. Not reached: a word given in each language is printed in the text only, not on a picture, whose labels are the same in every language unless the picture takes one in each.

### L06. Several known mistakes on one problem (diagnostic distractors)

*Confirmed · common · 3-12 · found by: critic, last pass*

A problem has one trap. A trap that returns a list prints as one unlabelled plain line, so the key cannot say which mistake gives which answer. A list that holds the right answer is not refused.

**After the attempt to disprove it:** As described. The right-answer guard in trapped() compares with same(), which needs the list and the answer to have the same length, so a list trap that holds the right answer slips past it.

**Example:** 1/4 + 1/3 = 7/12. Adding tops and bottoms gives 2/7; adding tops over the product of the bottoms gives 2/12 = 1/6.

**The run:** A trap returning \[F(a.n+b.n, a.d+b.d), F(a.n+b.n, a.d\*b.d)\]: the key prints 'The gap gives: 2/7, 1/6' (not typeset). A trap returning \[a.add(b), 2/7\] is CONFIRMED with 'trap gives: 7/12, 2/7'.

**Today:** One trap per problem. Describe the other mistakes in the solution's words, unchecked.

**Benchmarks:** MA.5.FR.2.1

**Since the audit (2026-12-07):** fixed. A problem gives up to four `[[problem.trap]]` tables, each with `gives`, the code for what the mistake leads to, and `mistake`, the words for it in each language. The key prints each on a line of its own, set in type as the answer is, with its words beside it. A trap that gives the right answer is refused, alone or inside a list; so are two traps that lead to one answer, and a `trap` that returns more answers than the problem has, which is told to give each mistake its table. One mistake that does lead to several answers is one table.

### L07. Solve and explain: a checked problem cannot say what to look for in the explanation

*Confirmed · common · K-12 · found by: critic, last pass*

look\_for is allowed only on open problems. A problem with a checked answer that also asks the student to explain or justify gets no guide on the key for the explanation. This is the converse of G155, where an open proof cannot carry a check.

**After the attempt to disprove it:** Holds. The checked problem's solution steps ('One way to solve it') still print on the key and can carry one expected line of reasoning as unchecked words. What is missing is a 'What to look for' list of acceptable explanations on a problem that also has a checked answer.

**Example:** There are 3 rows of 4 seats. How many seats are there? Explain how you know. Answer 12; look for equal groups or 3 × 4.

**The run:** pack\_file: 'Problem p1: look\_for is for an open problem (open = true). This one has an answer and a check.'

**Today:** Split it into a checked problem and an open one. That repeats the stem (see G228).

**Benchmarks:** MA.K.AR.2.1, MA.1.AR.2.2, MA.2.AR.2.1, MA.3.FR.1.1

**Since the audit (2026-12-07):** fixed. `look_for` goes on a checked problem, and on a checked part. The key prints it under the answer, with a line that says a program checked the answer and not the explanation. A pack in a language of its own gives the words for the two (`lookFor`, `explanation`) only when a problem needs them.

### G37. Problems with many right answers

*Holds in part · common · K-12 · found by: pre-K to grade 2, high-school functions and trigonometry, high-school finance, logic and discrete, answer forms*

One stated answer must equal the check's own pick and prints as 'Answer:'; no 'any of', 'for example' or answers-vary wording. Restricted domains, counterexamples, colorings, numbers between two values all affected.

**After the attempt to disprove it:** The math engine has no 'answers vary' or 'any of' answer kind. A text check can still print 'Answers vary, for example 2/5' or 'x ≥ 3 or x ≤ 3' with the example worked out, so it is not impossible. But that text is compared exactly, prints fractions as plain slashes, and comes in one language.

**Example:** Write a fraction between 1/3 and 1/2: any, e.g. 2/5. Restrict (x - 3)^2 to invert: x ≥ 3 or x ≤ 3.

**The run:** range(a + 1, b) key prints '31, 32, ..., 39'. "x \\le 3" refused vs 'x \\ge 3'. Counterexample "41" refused vs 40.

**Today:** Word it to one answer, or open with look\_for.

**Benchmarks:** MA.1.NSO.1.3, MA.4.FR.1.3, MA.8.NSO.1.2, MA.912.F.3.8, MA.912.LT.4.10, MA.912.LT.2.3

**Since the audit (2026-12-07):** fixed. `varies = true` says many answers are right. The pack states one, lists one to six that are wrong in `wrong`, and its check tests an answer in place of working one out: it is handed `answer` and returns true or false, and `fits(value)` says whether the answer being tested is that value, for a problem with a few right answers. The check has to take the stated answer and refuse every answer listed as wrong and what each trap gives; one that does not look at the answer is refused. The key prints "Answers vary. For example:" and the answer, set in type and in each language's words, and `look_for` says what every right answer has. Not reached: the key shows one example and does not list every right answer; and the check is tried only on the wrong answers the pack lists, so one too loose in a way none of them shows still passes.

### G44. Approximate answers with a tolerance (line of fit by eye, estimates, readings)

*Holds in part · common · K-12 · found by: pre-K to grade 2, grade 8 and high-school number*

Every answer is one exact value; no 'about 85' or 'any line close to'. Strength of association needs a threshold that trips look.

**After the attempt to disprove it:** What holds: every answer is one exact value. There is no 'about' and no accepted range (a line of fit by eye, an estimate read between gridlines), short of making the problem open with nothing checked. Also, a computed line of fit cannot be printed as y = 3.9x + 47.9: P prints \\frac{39}{10}x + \\frac{479}{10}. The regression and r have to be written by hand in the check. What does not hold: the threshold for strength of association does not have to trip look. known(0.8), or stating the cut-off in the problem, runs clean.

**Example:** Draw a line of fit and write it: about y = 3.4x + 49.

**The run:** Hand least squares (about 12 lines) gives one line; threshold 0.8: 'look: check uses 0.8'.

**Today:** One computed line, or open.

**Benchmarks:** MA.8.DP.1.2, MA.8.DP.1.3, MA.1.M.1.1, MA.2.M.1.1

**Since the audit (2026-12-07):** fixed for an answer that is a number or a list of numbers. `within = "50"` beside `answer = "900"` takes 850 to 950: the check works out the exact value, which has to land in that range and may be a decimal there, a trap has to land outside it, and the key prints "about 900 (accept 850 to 950)". A list takes one distance for all or one for each, so a line of fit by eye is its slope and its intercept, each with how far off it may be. A computed line of best fit already printed with decimals (`Data(xs).line(ys).equation()`, part 5), and a threshold a problem takes as known is marked `known(0.8)`. Not reached: an equation or an expression has no tolerance of its own.

### A29. Two worked examples, or two methods side by side

*Holds in part · occasional · K-12 · found by: critic, by task*

A pack holds exactly one \[example\], and a second one is refused. Comparing two methods for one problem (the "examples to study" sheet) can only print one method after the other in a problem's steps. worksheet-types.md notes they are not side by side.

**After the attempt to disprove it:** The pack still allows only one \[example\]. Two methods can be shown side by side, but only as a two-column table figure on a problem, which still carries hints, a work line and a grid. Each cell is at most 30 characters, there are at most 5 step rows, and the numbers are typed by hand: a {kept.name} in a cell is not filled in and prints literally, with no warning from the validator or the checker.

**Example:** Find 25 × 12 two ways: by partial products and by doubling and halving. Answer: 300.

**The run:** \[\[example\]\] given twice gives "PACK NOT READY. The pack needs a worked example: an \[example\] table with answer, check, text and steps".

**Today:** Put the second method in a problem's steps. It prints below the first, not beside it.

**Since the audit (2026-12-07):** fixed. `[[example]]` given twice is two worked examples, each checked and each with its own numbers. One example can solve its problem two ways: two `[[example.method]]` tables in place of `steps`, each with a name and two to five steps, which the sheet prints side by side over the one checked answer, with what the check kept written in. Not reached: more than two examples or two methods, and methods side by side on a problem, whose steps still print one under the other.

## 7. How an answer prints

show_as is a short list of forms. What a teacher expects to see on a key often differs from what it prints.

### G172. Fractions whose written form is the answer print reduced; unsimplified or wrong-denominator answers pass

*Confirmed · most sheets on the topic · 3-7 · found by: grades 3 to 5, grades 6 and 7, answer forms, wrong answers that pass*

**Since the audit (2026-12-07):** fixed. A check's number says nothing of how it is written, so the writing is now something a check builds: `Fraction(9, 12)`, `Fraction(3, 4).over(12)`, `Fraction(F("2.6")).over(10).mixed()`, `Mixed(2, 6, 10)`, with `.improper()`, `.simplest()` and `.value()`. The key prints it as built, 9/12 or 2 6/10 or 4/1, and the stated answer has to be written that way: 3/4 against `Fraction(3, 4).over(12)` fails. Against a check that gives only a number, a stated fraction that is not in lowest terms is refused, and the note names `Fraction` and `Mixed`; in a list too. So 12/20 on a "simplest form" task no longer passes. A kept value built this way prints as built.

The key reparses the stated answer and reduces it (even show\_as text, kept values too), so 30/100, 9/12, 2 6/10, 4/1 print reduced, and an unreduced answer on a 'simplest form' task is confirmed.

**After the attempt to disprove it:** Accurate as stated, with one note. In the 'simplest form' case (stated 12/20) the key still prints the correct 3/5, so only the stated answer is sloppy and nothing wrong reaches the key. The real harm is in tasks whose answer is the unreduced form (equivalent fractions with a given denominator, hundredths, mixed numbers in tenths, n/1): there the key prints the reduced form, which is the wrong answer for the task, even with show\_as text and even when the check returns the unreduced text.

**Example:** 3/4 with denominator 12: 9/12. Write 12/20 in simplest form: 3/5.

**The run:** "30/100": CONFIRMED, key 3/10. "1/2" for 'with denominator 8': CONFIRMED. "12/20": CONFIRMED. keep F(9,12) prints 3/4.

**Today:** Hand '\\\\frac{9}{12}' with show\_as math.

**Benchmarks:** MA.3.FR.1.3, MA.4.FR.1.1, MA.4.FR.1.3, MA.4.FR.2.3, MA.5.FR.2.1, MA.6.AR.3.1, MA.6.NSO.3.5

### G30. Thousands separators: money and decimals ≥ 1,000 and 4-digit integers print without commas

*Confirmed · most sheets on the topic · 3-12 · found by: grades 3 to 5, grades 6 and 7, high-school algebra, high-school finance, logic and discrete, answer forms*

**Since the audit (2026-12-07):** fixed. Money always has its commas ($1,628.89), a decimal has them from 10,000 (12,345.5), and a number stated with a comma keeps it and gives it to what is printed beside it: stated 4,206, the gap's 3,794 has one too. A bare 4206 stays as it is, as a year does. A given prints as the pack writes it, so `price = "12,500.50"` prints with its comma and is read as the number.

show\_as money prints $1628.89; decimals print 12345.5; integers below 10,000 get no comma while 10,000+ do; a money given with cents prints 12500.50 next to 12,500.

**After the attempt to disprove it:** Accurate. Also: an answer stated with commas ("34,206") or with $ under show\_as money is refused with a message showing two identical strings. A given written with a comma passes the validator but cannot be read by F.

**Example:** $1,000 at 5% yearly for 10 years: $1,628.89.

**The run:** Key prints '$1628.89', '$12345.50', '4206' beside '34,206'. fill() of given "12500.50" -\> '$12500.50'.

**Today:** Accept no comma, or toLocaleString('en-US') text.

**Benchmarks:** MA.3.NSO.1.1, MA.4.M.2.2, MA.6.NSO.2.3, MA.912.AR.5.7, MA.912.FL.2.4, MA.912.FL.3.4

### G31. Currencies other than dollars, and amounts in cents

*Holds in part · most sheets on the topic · 1-12 · found by: pre-K to grade 2, grades 3 to 5, grades 6 and 7, high-school finance, logic and discrete*

**Since the audit (2026-12-07):** fixed. Money is stated with its sign, in its place, and prints so: `€230.30`, `£3.20`, `2.50 €`, `R$ 5.00`, `MX$250`, and `47¢` in cents. The amount is checked as a number whatever the sign. A currency written as a word (`kr`, `CHF`, `pesos`) is a unit.

show\_as money always prints $ with dollars; € or pesos cannot print, and 47¢ cannot print as cents.

**After the attempt to disprove it:** The cents part does not hold: integer with unit "cents" prints "47 cents", checked as a number (and "47¢" works as one-line text). The non-dollar part holds: show\_as money always prints $, and decimal drops the trailing zero. Euros or pesos print only as text the check formats by hand (toNumber().toFixed(2), not documented). Locale formatting inserts a no-break space, so an identical-looking stated answer is refused.

**Example:** Convert $250 at 0.9212 euros per dollar: €230.30.

**The run:** show\_as money -\> '$230.30'; show\_as decimal -\> '230.3'. "2,50 €" -\> 'check gives $2.50'. 47 cents -\> '$0.47'.

**Today:** toLocaleString with a currency as text, or a unit.

**Benchmarks:** MA.912.FL.3.13, MA.1.M.2.2, MA.2.M.2.2, MA.4.M.2.2

### G32. Angle answers with a degree sign

*Holds in part · most sheets on the topic · 4-12 · found by: high-school functions and trigonometry, high-school geometry, answer forms*

**Since the audit (2026-12-07):** fixed. `72°` and `72^\circ` are numbers with a degree sign, checked against the number a check gives and printed with the sign against the number, typeset as 72°. A unit that is a sign stands against its number too (`°`, `%`). A check that puts the number and the sign together as text is told to return the number.

"72°" and "72^\\circ" are refused; a ° unit prints after a space ("53.1 °"); text built from rounded() prints 531/10°.

**After the attempt to disprove it:** The typography holds: no number answer prints with an attached degree sign, unit "°" adds a space, and text from rounded() needs the undocumented .toNumber(). It is not a coverage gap: angle answers are checked as numbers and printed as "72 degrees" via unit, or as "72°" via a one-line text check, the same on every runtime.

**Example:** Third angle of a triangle with 48° and 60°: 72°.

**The run:** 'The pack states 72° but check gives 72'. Key '1 72 °' (pages.js adds ' ' + unit). rounded(...) + '°' -\> '531/10°'.

**Today:** unit = "degrees", or toFixed text + '°'.

**Benchmarks:** MA.4.GR.1.2, MA.7.GR.2.1, MA.8.GR.1.3, MA.912.GR.1.1, MA.912.T.1.2

**Since the audit (2026-12-06):** a general solution in degrees is written and read with its degree signs, `30° + 360°k` (G42), and a `°` typed in a math answer is typeset as `^\circ`. A single angle stated with its degree sign is as the audit found.

### A19. Money in whole dollars prints with cents ($35.00)

*Confirmed · common · 1-5 · found by: critic, by task*

**Since the audit (2026-12-07):** fixed. Money prints the cents it is stated with: `$35` prints $35, and what its gap gives prints $30. `$35.00` still prints $35.00, and an amount with cents beside whole dollars shows them ($30.50).

show\_as money always prints two decimal places. Whole-dollar answers (counting bills, estimates to the nearest dollar or ten dollars) print as $35.00, $13.00 or $130.00 where a key reads $35, $13 or $130.

**After the attempt to disprove it:** Besides the forced .00, show\_as money never puts commas in thousands ($12500.00). It also refuses a stated answer written with the $ sign ("$35").

**Example:** Mia has a $20 bill, a $10 bill and a $5 bill. How much money does she have? Answer: $35.

**The run:** probe, show\_as money: 'return given.a + given.b + given.c;' prints "$35.00"; 'return rounded(F("4.89").add(F("7.75")), 1);' prints "$13.00"; 'rounded(F("126.40"), 10)' prints "$130.00".

**Today:** show\_as text with a check that returns '$' + the number. The cost: it is compared as text and gets no comma formatting.

**Benchmarks:** MA.2.M.2.2, MA.1.M.2.3, MA.4.M.2.2, MA.5.M.2.1

### G175. Percent and cents scale: an answer stated as 40 prints 4000%, cents print as dollars

*Confirmed · common · 6-8 · found by: grades 6 and 7, answer forms, wrong answers that pass*

**Fixed on 2026-12-05, after the audit.** A percent and money are stated with their sign (`"40%"`, `"$3.50"`), and a bare number with `show_as = "percent"` or `"money"` is refused with what it would print. The guide now says that a check returns a percent as a fraction of the whole and money in dollars.

show\_as percent multiplies by 100 and money assumes dollars; a check and answer both in percent or cents confirm and print 100 times too big. The guide never says percent takes 0.4.

**After the attempt to disprove it:** pack-format.md never says in words that show\_as percent takes the fraction (0.4) or that money is in dollars. It hints at the convention only through the keep example keep("rate", F(1, 4), "percent"), and samples/soccer-percent-of-the-whole uses answer "3/4" with show\_as percent. On top of the scale gap, the forms a teacher naturally writes, "40%" and "$3.50", are refused with a note that names the same value on both sides.

**Example:** 2/5 as a percent: 40%.

**The run:** answer "40", check .mul(100): CONFIRMED, key 4000%. 10 pens at 35 cents: '$350.00'.

**Today:** State 0.4 and return the fraction.

**Benchmarks:** MA.6.NSO.3.5, MA.6.AR.3.4, MA.7.NSO.1.2, MA.7.AR.3.1

### G176. With no show\_as, decimals and money print as fractions and mixed numbers as improper

*Confirmed · common · 3-8 · found by: wrong answers that pass*

**Fixed on 2026-12-05, after the audit.** With no `show_as`, the key prints the form the answer is stated in: `0.75` stays a decimal, `1 3/4` a mixed number, `$3.50` money.

The key reprints the stated answer in another form without warning.

**Example:** 2 snacks at $1.75: 3.50; key prints 7/2.

**The run:** "0.75" -\> 3/4, "3.50" -\> 7/2, "1 3/4" -\> 7/4, all CONFIRMED.

**Today:** Always set show\_as.

**Benchmarks:** MA.4.FR.1.2, MA.4.M.2.2, MA.5.M.2.1

### G187. {given.name} in a picture label prints raw

*Confirmed · common · 2-12 · found by: grades 3 to 5, grades 6 and 7, grade 8 and high-school number, pictures, wrong answers that pass*

**Fixed on 2026-12-05, after the audit.** A picture's label prints the given at `{given.name}`, and `"{given.name}"` alone where the picture takes a number is drawn from it. A given printed in the picture counts as stated.

Labels are not filled from given; validator and checker are green and the braces print.

**Example:** Rectangle sides '{given.l} cm'.

**The run:** SVG prints '{given.l} cm \| {given.w} cm'.

**Today:** Type numbers, losing the tie.

**Benchmarks:** MA.3.GR.2.2, MA.6.GR.2.2, MA.8.GR.1.1

### G191. Hand-built LaTeX without show\_as = "math" confirms and prints raw code

*Confirmed · common · 4-12 · found by: answer forms*

**Since the audit (2026-12-07):** fixed. Any answer written in LaTeX that a check returns as text is refused unless the problem has `show_as = "math"` (or `"text"`, to print it as written): "The answer \frac{9}{12} is written in LaTeX. Add show_as = "math", so the key typesets it."

The note asking for math fires only for P, root and PI objects.

**Example:** 3/4 with denominator 12 as '\\frac{9}{12}' text.

**The run:** Key '\\text{\\\\frac\\{9\\}\\{12\\}}'.

**Today:** Remember show\_as math.

**Benchmarks:** MA.4.FR.1.3, MA.8.AR.3.3

### G192. Plain-text √3/2 prints as √ beside a stacked 3/2

*Confirmed · common · high school · found by: high-school functions and trigonometry*

Any a/b in text, hints and table cells is stacked, so √3/2 reads as √(3/2).

**Example:** sin 60° = √3/2; tan 60°: √3.

**The run:** segments -\> \[{text:'... √'},{tex:'\\frac{3}{2}'}\].

**Today:** \\(\\frac{\\sqrt{3}}{2}\\).

**Benchmarks:** MA.912.T.1.1, MA.912.T.2.2

**Fixed on 2026-12-06, after the audit.** Among words, a root over a number is stacked whole: `√3/2`, `5√3/2` and `∛5/2`. A slash after a power is left as typed, so `x^2/3` is no longer set as x to the power 2/3. The reader of a stated answer takes both the same way.


### G35. Rounded decimals and percents lose trailing zeros

*Confirmed · common · 4-12 · found by: grades 3 to 5, high-school geometry, high-school finance, logic and discrete, high-school calculus, answer forms, wrong answers that pass*

**Since the audit (2026-12-07):** fixed. A number keeps the places it is stated to: `4.0`, `3.00`, `112.0`, `2.010` and `6.10%` print as stated, and are still compared as numbers. The places belong to the stated answer: what a gap gives beside it prints its own.

The key prints the shortest form, so 4.0, 3.00, 112.0, 2.010 and 6.10% lose the place the problem asked for.

**After the attempt to disprove it:** Stronger than stated for decimals: any answer that reads as a number prints in shortest form, whatever show\_as says (decimal, text and math all print '4'). So a toFixed text check does not help a decimal, and only a LaTeX hack such as '4{.}0' gets around it. A percent can keep its zeros through a toFixed text check with '%', compared as exact text. Money is not affected.

**Example:** Round 3.96 to the nearest tenth: 4.0.

**The run:** answer "4.0" with rounded(F(given.n), 0.1): CONFIRMED, key '4' (also with show\_as text and math). "172.0" prints '172'. 6.10% prints '6.1%'.

**Today:** None numeric; toFixed text loses number comparison.

**Benchmarks:** MA.4.FR.1.2, MA.5.NSO.1.5, MA.912.GR.4.4, MA.912.FL.2.12, MA.912.C.4.4

### G34. List answers ignore show\_as: money, percents, decimals, mixed numbers and fractions print as typed

*Holds in part · common · 3-12 · found by: grades 3 to 5, grades 6 and 7, grade 8 and high-school number, high-school algebra, high-school data and probability, high-school finance, logic and discrete, answer forms, wrong answers that pass*

**Since the audit (2026-12-07):** fixed. A list of numbers is read and printed item by item, each in its form: `$1.25, $2.50`, `25%, 50%`, `1/2, 3/4` stacked, mixed numbers, and `show_as` applied to each item. What the gap gives is written like the stated item in its place. A list is written with a space after each comma, which is what tells `7, 5` from a number with a comma in it.

A list prints exactly as stated, with no $, %, cents or stacked fractions; '$1.25, $2.50' and '25%, 50%' cannot be stated; \\frac in a list is refused and a slash appears inside typeset math.

**After the attempt to disprove it:** The math engine never applies show\_as to a list: the key prints the stated list as typed. So money lists print with no $, percent lists print as decimals, and fraction and mixed lists print with slashes, as plain text or inside typeset math. The forms can be stated and printed only if the check formats each item as text itself (with $, toFixed, or \\frac strings). Those items are then compared as exact text, not as numbers. Decimal lists are not affected when typed as decimals.

**Example:** Juice $1.25, sandwich twice as much: $1.25, $2.50.

**The run:** "$1.25, $2.50": 'check gives 5/4, 5/2'. show\_as money "1.5, -0.75" prints '1.5, -0.75'. show\_as percent prints '0.25, 0.5'. show\_as decimal prints '2, 9/2, 7'. '-3, \\frac{1}{2}' refused; key 'data-tex="-1/2, 1 + \\sqrt{3}"'.

**Today:** One problem per value, or hand-formatted text.

**Benchmarks:** MA.4.M.2.2, MA.5.M.2.1, MA.6.DP.1.3, MA.8.DP.2.2, MA.912.AR.3.1, MA.912.DP.3.2, MA.912.FL.2.3

### G195. {kept.name} in a key picture prints literally

*Confirmed · occasional · high school · found by: high-school functions and trigonometry, high-school finance, logic and discrete, high-school calculus, pictures*

**Fixed on 2026-12-05, after the audit.** A label or a cell of the key's picture prints a kept value at `{kept.name}`. Where the key's picture takes a number (a point, a bar's height), a kept value is still refused, now with a message that says so: only the answer, `{}`, can be drawn from.

Validator and checker accept it in text cells but the key draws the placeholder; numeric slots refuse it.

**Example:** Table of g(x) = 2(x - 1)^2 + 1 with {kept.y0}.

**The run:** Key '\<td\>{kept.y0}\</td\>'. Point y '{kept.y}': refused.

**Today:** Type numbers, unchecked.

**Benchmarks:** MA.912.F.2.5, MA.912.FL.2.6

**Since part 10 (2026-12-07):** a number typed where the key's picture takes one is no longer unchecked. The checks hold it to the answer, to a value the check kept and to the numbers the problem gives, and a number that is none of them is a `look`. So a kept value in a point or a bar is typed and checked, and the refusal of `{kept.name}` there says so.

### G47. Money to a fraction of a cent (unit prices)

*Confirmed · occasional · 6-12 · found by: grades 6 and 7, high-school finance, logic and discrete*

**Since the audit (2026-12-07):** fixed. Money prints past the cent when its value goes there: `$0.129` for an ounce. Money that never ends as a decimal is refused, with `rounded(value, 0.01)` named.

show\_as money refuses values that are not whole cents.

**After the attempt to disprove it:** Accurate. Only the $ form is missing for a fraction of a cent ($0.129, $3.459). Unit prices can still be checked and printed as cents with a decimal ('12.9' + unit 'cents per ounce') or as decimal dollars with a unit. For gas prices the cents route is not a usual form.

**Example:** 30 oz for $3.87: $0.129 per ounce.

**The run:** 0.129 money: '129/1000 dollars is not a whole number of cents.'

**Today:** show\_as decimal with a unit.

**Benchmarks:** MA.6.AR.3.2, MA.7.AR.3.1, MA.912.FL.3.13

### G50. Lesson-plan page prints a math answer as raw LaTeX

*Confirmed · occasional · 8-12 · found by: where checks run*

**Since the audit (2026-12-07):** fixed. The plan page prints the answer as a key prints it and typesets it once it is confirmed, and says its math is done only after that.

The quick check's answer is set with textContent, so show\_as math prints source.

**Example:** Square of area 12, side: 2√3.

**The run:** '\<span id="kit-plan-answer-value"\>2\\sqrt{3}\</span\>' with checks ok.

**Today:** Number-valued quick checks only.

**Benchmarks:** MA.8.NSO.1.1, MA.912.NSO.1.4

### A09. Answer unit word does not agree with the number (1 hours)

*Holds in part · occasional · K-12 · found by: critic, other curricula*

**Since the audit (2026-12-07):** fixed. `unit` takes a word for each count the language tells apart, `en = { one = "hour", other = "hours" }`, chosen by the language's own rule: `zero`, `one`, `two`, `few`, `many`, `other`, so Arabic's six all work. Beside the blank on the worksheet the word is `other`. A fraction below one written as a fraction takes `one`, or `fraction` when given.

\[problem.unit\] is one fixed string per language, printed after any answer. An answer of 1, or of a fraction, takes the plural.

**After the attempt to disprove it:** Each problem has one unit string per language, and the kit prints it after the key's answer, after the trap's wrong answer and beside the worksheet's blank or box. The author can pick the singular when the answer is 1 or a fraction below 1. That fixes the key's answer line, but then the trap value prints with the singular ("144 hour") and the worksheet blank ("\_\_\_\_ hour") reveals that the answer is singular. The plural gives "1 hours". The unit cannot change with the value printed beside it.

**Example:** A boat goes 12 miles at 12 miles an hour. How long does the trip take? Answer: 1 hour.

**The run:** unit en = 'hours' with answer 1: pages.answerKey printed 'Answer: 1 hours' and '1 hours' in Answers at a glance (Spanish would print '1 horas').

**Today:** Leave the unit out and say 'in hours' in the text, or use a symbol such as 'h'.

### A10, A22. Right-to-left languages and non-Latin digits

*Holds in part · occasional · K-12 · found by: critic, other curricula*

**Since the audit (2026-12-07):** fixed. A language written from right to left is laid out that way, on the sheet, the key, the cards and the plan's answer: the kit knows Arabic, Hebrew, Persian, Urdu and their like, and a pack says `direction = "rtl"` in `[words.<code>]` for another. Math and pictures stay left to right, and beside a left-to-right language each column runs its own way. `[numbers.ar]` with `digits = "٠١٢٣٤٥٦٧٨٩"` makes the language's digits numbers: answers and givens are stated in them, the text is read in them, and the sheet prints them, the numbers of the problems, the hints and the steps included. A pack that states `١٢` without the table is told how to say it.

An Arabic (or Hebrew, Urdu) pack validates and builds but is laid out left to right. Eastern Arabic digits cannot be stated as answers and are not read as stated numbers. Givens and answers always print Western digits.

**After the attempt to disprove it:** Arabic, Hebrew and Urdu pages are laid out left to right: there is no dir="rtl", the page says lang="en", and nothing in a pack can change that. Eastern Arabic digits are not numbers to the math engine: the lint cannot read them, they cannot be stated as numeric answers, show\_as integer, fraction, decimal and so on do not apply, and a numeric given prints Western digits. They can be used only as text: a given written as a string prints as written, and an answer stated with show\_as text confirms if every check, trap and cross\_check carries its own hand-written digit converter.

**Example:** يوجد ٣ صفوف، في كل صف ٤ مقاعد. كم عدد المقاعد؟ Answer: ١٢ (12).

**The run:** langs = \['ar'\] with \[words.ar\] gave validate, check and build all OK. The page has no dir="rtl" (grep count 0). The screenshot shows Arabic left-aligned, with the name and date labels and the final period in left-to-right order. Probe: answer '١٢' gave 'states ١٢ but check gives 12', and text with ٣ and ٤ gave 'look: check uses 3, 4'.

**Today:** none for layout; Western digits only

**Also reported as A22:** Any language is accepted with \[words.\<code\>\], but the page never sets dir="rtl". An Arabic sheet is laid out left to right: inline math moves to the wrong end of the sentence, the period of the work line shows at the start, and the answer line reads "units \_\_\_ Answer".

### G45. Decimal comma

*Holds in part · occasional · 3-12 · found by: grades 3 to 5, grades 6 and 7, answer forms, wrong answers that pass*

**Since the audit (2026-12-07):** fixed. `[numbers.es]` with `decimal = ","` says the language writes 1.234,5. Answer and given are then written that way, the language's text is read that way (2,5 is one number, 12.500 is twelve thousand five hundred), and the sheet, the key and the pictures print that way; a list takes semicolons. Each language of a sheet prints its own way. A check writes its numbers one way, `F("1.5")`. A pack that states `7,5` without the table is told how to say it.

Numbers are read and printed with a point in every language: a given '2,5' cannot be read, '2,5' in text raises look (read as 2 and 5), the answer is refused and the Spanish key prints 2.5.

**After the attempt to disprove it:** There is no decimal comma anywhere in the number forms. The decimal, money, percent and fraction forms, kept values and picture labels all print a point. A given '2,5' cannot go straight into F. The lint reads '2,5' as 2 and 5, and reads '2,500' as two thousand five hundred. A text answer can be made to work: the check reads given.x.replace(',', '.') and returns String(value.toNumber()).replace('.', ','). That reads, checks and prints '7,5' with no look. But it is compared as text, so '7,50' is refused. Each check has to carry the trick, and pictures and number forms still use a point.

**Example:** Una botella tiene 2,5 litros. ¿4 botellas? 10.

**The run:** 'Cannot make a number from 2,5'. answer "2,5": 'check gives 2.5'. Lint: 'check uses 2.5'.

**Today:** Decimal points in every language.

**Benchmarks:** MA.4.NSO.1.5, MA.5.NSO.1.2, MA.4.M.2.2, MA.5.NSO.2.3

### G49. Math in picture labels: key labels print raw LaTeX, SVG labels cannot typeset

*Holds in part · occasional · 8-12 · found by: high-school functions and trigonometry, pictures*

**Since the audit (2026-12-07):** fixed. A picture's labels are plain type, so math in one is drawn with its signs: `x^{2} + 5x + 6` is x² + 5x + 6, `\sqrt{3}/2` is √3/2, `a_1` is a₁, in a label the pack writes and in a math answer the key puts there at `{}`. The validator counts a label as it is drawn. A label is still at most 12 characters, so (-√3/2, -1/2), which is 13, does not fit beside a point: that is a matter for the pictures of the plane (part 8a).

A math answer put on a picture through "{}" prints x^{2} raw; SVG and scene labels never typeset (√3/2 coordinates unwritable); only table cells written as \\({}\\) work.

**After the attempt to disprove it:** Labels in SVG pictures (shape sides, dashed lines, plane points, scene labels) are plain SVG text. A math answer filled in through "{}" goes through mathPlain, which converts only \\sqrt, \\pi and \\frac. Powers therefore print raw ('x^{2} + 5x + 6' or 'x^2'). LaTeX typed in an SVG label is accepted by the validator if it is 12 characters or fewer, and is printed raw. Only table cells written '\\({}\\)' are typeset. Root and fraction coordinates are not unwritable: "({})" on the key prints (-√3/2, -1/2), and a compact Unicode label of up to 12 characters works on the worksheet.

**Example:** Area x + 3 by x + 2 on the key: x² + 5x + 6.

**The run:** Shape side "{}" prints 'x^{2} + 5x + 6'. Scene label "(-√3/2, -1/2)": 'at most 12 characters', LaTeX refused.

**Today:** \\({}\\) in tables; Unicode typed in SVG.

**Benchmarks:** MA.8.AR.1.2, MA.912.AR.1.3, MA.912.T.2.1

### L14. Line breaks in a problem's text are lost

*Holds in part · occasional · 3-12 · found by: critic, last pass*

**Since the audit (2026-12-07):** fixed. A line break in a problem's words is kept and an empty line leaves a gap, on the sheet and on the key.

A problem's text prints as one paragraph. A newline in it stays in the HTML, but the sheet CSS collapses it, so lists of conditions, two plans to compare, clues or a column of number sentences run together.

**After the attempt to disprove it:** A newline in a problem's text (or its work line) is dropped without a warning, and no other way to break a line or start a paragraph inside the text exists. Structured conditions can still be shown with a table figure (6 rows at most), with LaTeX, or with steps/key\_steps. Steps print as a numbered list under the question, and the guide offers them only for a solution to study, finish or correct. So lines that come before the question, unnumbered lines, and a list of clues written as prose cannot be laid out as intended.

**Example:** Plan A: $21 plus $5 a game. Plan B: $8 a game. After how many games do they cost the same? Answer 7.

**The run:** The rendered sheet has '\<p lang="en"\>... for 11 days.\\nOn what date is it due?\\nWrite it as month/day.\</p\>'. The sheet CSS has no white-space: pre-line.

**Today:** Use a table figure (6 rows at most) or LaTeX aligned in \\( \\), which puts structure into math.

### G51. Terminating decimals over 12 places refused as not exact

*Confirmed · rare · 8 · found by: grade 8 and high-school number, answer forms*

**Since the audit (2026-12-07):** fixed. A decimal that ends is printed however long it is, up to 40 places: 0.0000000000004. Past that the key asks for `show_as = "scientific"`.

decimalText stops at 12 places.

**Example:** 4 × 10^-13 as a decimal: 0.0000000000004.

**The run:** '1/2500000000000 has no exact decimal form.'

**Today:** Scientific notation text.

**Benchmarks:** MA.8.NSO.1.4, MA.8.NSO.1.5

## 8a. Pictures: graphs on the plane

The plane draws points, segments, lines, polynomial curves up to degree 4 and straight pieces through points.

**Now:** all 22 rows are closed, on 2026-12-07; G137 was closed with part 8b. A plane draws a curve from the math itself, shades regions, draws rectangles and slope fields, and counts its axes in fractions, in π or in powers of ten; six pictures are new (`line_graph`, `polar`, `unit_circle`, `normal_curve`, `sign_chart`, `space`); and any of them can be a thing to pick or to match. The engine reads the math of a picture where it reads a check, and refuses what the page could not draw. Two kinds of answer were built with the graphs: `Inequality` and `Piecewise`. What each fix does is under its gap below.

### G80. Open (hollow) dots and pieces on a restricted domain (piecewise, step, holes, jumps, rays)

*Confirmed · most sheets on the topic · 8-12 · found by: grade 8 and high-school number, high-school algebra, high-school functions and trigonometry, high-school calculus, pictures*

**Since the audit (2026-12-07):** fixed. A curve drawn from its function takes a stretch and what stands at each end: `curves = [{ fn = "x + 1", to = 2, ends = ["arrow", "open"] }, { fn = "5", from = 2, ends = ["closed", "arrow"] }]` is the example, with a hollow dot at (2, 3) and a filled one at (2, 5). A function is broken where it has no value or jumps, so a step and a hole need no hand work. A point is `[x, y, "open"]`, a ray is `rays = [[x1, y1, x2, y2, "open"]]`, and a segment takes a dot at either end. A number line shades the whole of itself with `shade = [["all"]]`. Filled and hollow dots print differently: the fill fault was fixed with the twelve. A check reads the pieces, `P(figure.curves[0].fn)` and `figure.curves[0].to`, and the rule itself can be the answer: `Piecewise([P(line.fn), x.where("<", line.to)], [5, x.where(">=", 2)])`, stated as cases.

Plane points are always filled; poly curves span the whole plane; lines run edge to edge with no rays; a number-line shade always ends in a dot.

**After the attempt to disprove it:** Plane points have no open or closed choice, poly curves always span the whole plane, there are no rays (segments have no arrowhead; lines run edge to edge with arrowheads at both ends), and a number-line shade must end in a dot, so the whole line cannot be shaded. The claim that plane points are always filled is wrong for the built page. There, plane points, number-line points and closed shade ends all render unfilled because of a CSS specificity bug, already present in HEAD. Closed and open dots differ only in a white versus transparent centre, so in print x ≥ a looks like x \> a, and no filled dot can be shown.

**Example:** f(x) = x + 1 for x \< 2 and 5 for x ≥ 2: open dot at (2, 3).

**The run:** \[2,3,"","open"\]: 'a point is \[x, y\] or \[x, y, name\]'. poly with from/to: 'a curve is { poly } or { through }'. rays refused.

**Today:** Hand through-points; scene circle r 0.15; unchecked.

**Benchmarks:** MA.912.AR.9.9, MA.912.AR.2.5, MA.912.F.1.5, MA.912.C.1.10, MA.912.C.1.11, MA.8.F.1.3

### G82. Shaded regions on a plane (two-variable inequalities, systems, feasible regions)

*Confirmed · most sheets on the topic · high school · found by: high-school algebra, pictures*

**Since the audit (2026-12-07):** fixed. `shade = [{ where = ["y <= 2x + 1", "y > -x"] }]` fills where every inequality holds, up to 4 regions of up to 6 inequalities each, with the edge of ≤ and ≥ solid and the edge of < and > dashed (`edges = false` draws none). An edge can be a curve: `where = ["x^2 + y^2 < 4"]`. The inequality is a kind of answer, `Inequality(Line(Point(0, 1), 2), "<=")`, matched however it is arranged; a system is a list of them; `.has(Point(1, 3))` says whether a point fits. On the key `where = ["{}"]` shades where the answer holds, and a region typed there by hand is compared with the answer.

The plane has no shading or polygon fill.

**Example:** Shade y ≤ 2x + 1 and y \> -x.

**The run:** plane shade = "above": 'takes plane, step, points, segments, lines, curves and axes only'.

**Today:** Scene polygon fill by hand, unchecked.

**Benchmarks:** MA.912.AR.2.8, MA.912.AR.3.10, MA.912.AR.9.4, MA.912.AR.9.7

### G86. Normal curves with a shaded region

*Confirmed · most sheets on the topic · high school · found by: high-school data and probability, pictures*

**Since the audit (2026-12-07):** fixed. `normal_curve = [70, 4]` with `shade = [74, 78]` is the example: the bell over three standard deviations each way, marked in values or in z, with up to 4 regions, each with a label, and `"-inf"` and `"inf"` for the tails. The share is `normal(70, 4).between(74, 78)`, which is 0.136 to three places.

No normal curve and no shading; heights must be scaled to whole axes.

**Example:** Shade N(70, 4) between 74 and 78: 13.5%.

**The run:** normal\_curve: 'a figure names one picture to draw'. plane shade refused.

**Today:** Hand points, unshaded.

**Benchmarks:** MA.912.DP.2.2

### G89. Parametric curves with direction of motion

*Confirmed · most sheets on the topic · high school · found by: high-school functions and trigonometry, high-school calculus, pictures*

**Since the audit (2026-12-07):** fixed. `curves = [{ x = "t + 1", y = "t^2 - 3", t = [-2, 2], arrows = true }]` is the example: the path is traced by the math engine and its arrows point the way t goes on.

Plane curves carry no arrows and a scene cannot hold a plane.

**Example:** x = t + 1, y = t^2 - 3 for -2 ≤ t ≤ 2 with direction.

**The run:** arrows key: refused; plane inside scene refused.

**Today:** Through-points, direction in words.

**Benchmarks:** MA.912.T.4.5, MA.912.T.4.7

### G79. Curves that are not polynomials of degree ≤ 4 (rational, radical, exponential, trig, circles, conics, semicircles, degree 5+)

*Holds in part · most sheets on the topic · high school · found by: high-school algebra, high-school functions and trigonometry, high-school geometry, high-school calculus, pictures*

**Since the audit (2026-12-07):** fixed. A curve is drawn from the math: `{ fn = "1/(x - 2) + 1" }` breaks at its asymptote, `{ relation = "(x - 1)^2 + (y + 1)^2 = 9" }` is the circle, and `{ fn = "2 sin(x)" }` is smooth on an axis counted in π (`plane = [["-2π", "2π"], [-3, 3]]`, `step = ["π/2", 1]`). The math engine traces each one and clips it to the plane. `poly` goes to degree 11, `through` to 200 points, and a plane holds 8 curves. An expression the math engine cannot read, or a curve none of which is on the plane, is refused where the answers are checked. A check reads the function from the picture, `P(figure.curves[0].fn)`, and on the key `fn = "{}"` or `relation = "{}"` draws the answer.

The plane draws poly curves of degree ≤ 4; anything else is up to 60 hand-computed decimal points on the plane joined by straight pieces, unchecked, clipped by hand. Circles and arcs cannot sit on a plane.

**After the attempt to disprove it:** From the function itself, the math engine draws only polynomials of degree 4 or less. Every other curve is a through polyline of at most 60 points per curve, at most 3 curves, computed outside the math engine and clipped to the plane by hand. Nothing checks those points unless each check carries its own verifier. A plane cannot hold a circle or an arc, a dashed asymptote, or an axis marked in π. At 30–60 points the drawings look acceptable; the zigzag in the original evidence did not reproduce.

**Example:** Graph y = 1/(x - 2) + 1; (x - 1)^2 + (y + 1)^2 = 9; y = 2 sin x.

**The run:** poly of 6 numbers: 'poly lists 2 to 5 numbers'. circles on plane: 'takes plane, step, points, segments, lines, curves and axes only'. 'the point (3, 9) is not on the plane'. Sine drawn as a zigzag.

**Today:** 30-60 hand points, unchecked.

**Benchmarks:** MA.912.AR.5.6, MA.912.AR.7.2, MA.912.AR.8.2, MA.912.GR.7.2, MA.912.GR.7.7, MA.912.T.3.4, MA.912.C.1.6, MA.912.C.4.7

### G81. Dashed lines and curves on a plane (asymptotes, strict boundaries, pre-image vs image)

*Holds in part · most sheets on the topic · 8-12 · found by: grade 8 and high-school number, high-school algebra, high-school functions and trigonometry, high-school calculus, pictures*

**Since the audit (2026-12-07):** fixed. `"dashed"` after the numbers of a line, a segment or a ray draws it dashed, and a curve takes `dashed = true`: `lines = [[2, 0, 2, 1, "dashed", "x = 2"]]` is an asymptote with its name. The edge of a region shaded with < or > is dashed by the math engine, and a dashed edge shares the picture with its region.

Lines, segments and curves have one solid style.

**After the attempt to disprove it:** The plane has no dashed style for lines, segments or curves. A dashed line, asymptote or pre-image outline can only be faked by typing up to 12 short segments by hand. Those 12 are shared with every other segment in the picture. There is no dashed curve and no dashed infinite line, and a dashed boundary cannot share the picture with a shaded region.

**Example:** Graph y \> 2x - 1 with a dashed boundary; asymptote x = 2.

**The run:** lines \[\[0,1,1,3,"dashed"\]\]: 'a line is \[x1, y1, x2, y2\]'. segments 'dashed' field refused.

**Today:** Scene redraw by hand.

**Benchmarks:** MA.912.AR.2.8, MA.912.AR.9.6, MA.912.C.1.6, MA.8.GR.2.1

### G83. Shaded area under or between curves

*Holds in part · most sheets on the topic · high school · found by: high-school calculus, pictures*

**Since the audit (2026-12-07):** fixed. `shade = [{ between = ["x^2", "x + 1"] }]` is the example: with no ends given, the region the two graphs close in, from where they first cross to where they last do. `from` and `to` cut it elsewhere, with an upright side at each, and `between = ["x^2/2", 0]` is the area under a curve.

No fill on the plane, so the region for an area or volume cannot be shown.

**After the attempt to disprove it:** The plane has no filled shading. A region between or under polynomial curves can be shown as up to 12 hand-placed hatch segments, which a check can verify from figure.segments. A solid-shaded region cannot be drawn.

**Example:** Region between y = x^2 and y = x + 1: 5√5/6.

**The run:** shade = \[\[0,2\]\] on plane: refused.

**Today:** Curves plus end segments, unshaded.

**Benchmarks:** MA.912.C.4.3, MA.912.C.4.6, MA.912.C.5.5, MA.912.C.5.7

### G84. Riemann and trapezoid rectangles (more than 5, unfilled)

*Holds in part · most sheets on the topic · high school · found by: high-school calculus, pictures*

**Since the audit (2026-12-07):** fixed. `rectangles = { fn = "x^2 + 1", from = 0, to = 6, count = 6, at = "right" }` is the example: up to 50, filled, each as tall as the function at its `"left"` side, its `"right"` side or its `"middle"`, or `"trapezoid"` for trapezoids. A check reads the same numbers, `figure.rectangles.count` and `P(figure.rectangles.fn)`, so the sum is the picture's.

At most 12 segments, so 5 rectangles, typed by hand with unchecked heights.

**After the attempt to disprove it:** More than 5 rectangles can be drawn: one \`through\` path holds up to 19 (3n+1 ≤ 60 points), and the check can verify their heights by reading \`figure\`. What remains is that the rectangles are outlines only, with no fill or shading.

**Example:** 6 right rectangles under y = x^2 + 1 on \[0, 6\].

**The run:** 13 segments: 'segments is up to 12'. 4 left rectangles: ok (unchecked).

**Today:** ≤ 5 rectangles by hand.

**Benchmarks:** MA.912.C.4.1, MA.912.C.4.2, MA.912.C.4.4, MA.912.C.4.10

### G85. Slope fields

*Holds in part · most sheets on the topic · high school · found by: high-school calculus, pictures*

**Since the audit (2026-12-07):** fixed. `slope_field = "x - y"` draws a short mark at every crossing of the grid, as steep as dy/dx is there: 25 marks on the example's 5 by 5 grid, and up to 441 on the largest plane. It can be written `"dy/dx = x - y"`.

A field needs many short marks; the plane allows 12 segments.

**After the attempt to disprove it:** A slope field is limited to at most 15 marks (12 segments plus 3 two-point curves), typed by hand on the key and checked by nothing. The 9- or 12-point AP format can be drawn, with the slopes themselves checked as a list from figure.points. Fields of 25 or more marks cannot be drawn.

**Example:** dy/dx = x - y on a 5×5 grid.

**The run:** 13 segments refused.

**Today:** None.

**Benchmarks:** MA.912.C.5.4

### G87. Vectors as arrows on a coordinate plane (sums, scalar multiples, 3D axes)

*Holds in part · most sheets on the topic · high school · found by: grade 8 and high-school number, pictures*

**Since the audit (2026-12-07):** fixed. `segments = [[0, 0, 3, 4, "arrow", "u"], [3, 4, 5, 1, "arrow", "v"], [0, 0, 5, 1, "arrow", "dashed", "u + v"]]` is the example, head to tail, each vector with its name. `space = [4, 4, 4]` draws x, y and z axes, with points found by dashed lines and vectors as arrows.

Plane segments have no arrowheads; scene arrows have no axes and are placed by hand; no 3D axes.

**After the attempt to disprove it:** There is no arrowhead option on the plane. 2D vectors can still be drawn on axes as \`through\` paths with hand-computed barbs, up to about 7 arrows. 3D axes and 3D vectors cannot be drawn.

**Example:** u = ⟨3, 4⟩, v = ⟨2, −3⟩ head to tail: ⟨5, 1⟩.

**The run:** segment \[0,0,3,2,"arrow"\]: 'a segment is \[x1, y1, x2, y2\]'.

**Today:** Scene arrows on a grid, unchecked.

**Benchmarks:** MA.912.NSO.3.1, MA.912.NSO.3.6, MA.912.NSO.3.8, MA.912.NSO.2.5

### G88. Polar grids and polar curves

*Holds in part · most sheets on the topic · high school · found by: grade 8 and high-school number, high-school functions and trigonometry, high-school calculus, pictures*

**Since the audit (2026-12-07):** fixed. `polar = 5` is a polar grid with rings and spokes, marked in radians or in degrees: `points = [[3, "2π/3", "A"]]` plots the example's point and `curves = [{ r = "2 + 2 cos(θ)" }]` its curve, traced by the math engine. A plane draws a polar curve on x and y axes the same way.

No polar picture; grids only as hand scene circles, curves only as hand through-points.

**After the attempt to disprove it:** There is no polar picture. A polar grid with plotted points can be hand-built as a scene, with the trigonometry for each position done by hand. A polar curve cannot be drawn smoothly on a polar grid: the scene allows only a polygon of at most 12 corners, and the smooth version only works on a Cartesian plane, as up to 60 hand-computed points.

**Example:** Plot (3, 2π/3); sketch r = 2 + 2 cos θ.

**The run:** polar = 5: 'a figure names one picture to draw'. curves { polar }: refused.

**Today:** Hand scene or points, unchecked.

**Benchmarks:** MA.912.T.4.1, MA.912.T.4.3, MA.912.T.4.4, MA.912.NSO.2.5

### G90. Unit circle with an angle in standard position

*Holds in part · most sheets on the topic · high school · found by: high-school functions and trigonometry, pictures*

**Since the audit (2026-12-07):** fixed. `unit_circle = "150°"` draws the angle in standard position, and with `coordinates = true` the math engine works out the point and writes it: (-√3/2, 1/2), and (-√3/2, -1/2) at 210°, with no limit of 12 characters. `triangle = true` draws the reference triangle, and a list of up to 16 angles is the whole chart. Coordinates are exact where the math engine holds the sine and cosine exactly, and to three places elsewhere.

Only a hand scene; terminal point computed by hand; labels ≤ 12 characters without LaTeX.

**After the attempt to disprove it:** There is no unit-circle kind, and the plane cannot serve (it takes only whole-number spans, so a unit circle comes out tiny and its circle is through-points typed by hand). In a hand scene the math engine does draw the terminal side at the exact angle, ending on the circle (arc with rays equal to the radius). Only a dot at P, and where its label goes, need cos and sin worked by hand. Labels are plain text of at most 12 characters, with no LaTeX and no stacked radicals. That fits the 150 degree label '(-√3/2, 1/2)' (12 characters) but refuses third-quadrant ones such as '(-√3/2, -1/2)'.

**Example:** Mark 150° and label (-√3/2, 1/2).

**The run:** Scene validates; label '(-√3/2, -1/2)': 'at most 12 characters'.

**Today:** Hand scene, short labels.

**Benchmarks:** MA.912.T.2.1, MA.912.T.2.2, MA.912.T.3.1

### G130. Fractional, π-labelled or small-range plane scales

*Confirmed · common · 5-12 · found by: grades 3 to 5, grades 6 and 7, grade 8 and high-school number, high-school algebra, high-school functions and trigonometry, high-school calculus, pictures*

**Since the audit (2026-12-07):** fixed. A step and an end can be a fraction or a number of π: `step = ["1/2", "1/2"]` with `points = [["1/2", "3/2", "A"], ["1/2", "-1/2", "B"]]` is the example, and `plane = [["-2π", "2π"], [-3, 3]]` with `step = ["π/2", 1]` marks the axis in π. A plane of fewer than 6 steps is drawn larger, so [0, 2] by [0, 1] in quarters is read with ease.

Bounds and steps are whole, so no grid in halves, quarters or tenths, no π/2 ticks; a \[0,2\]×\[0,1\] plane renders 1.2 in wide with no inner ticks.

**Example:** A(0.5, 1.5) and B(0.5, -0.5) on a half grid: 2 apart.

**The run:** step \['1/2','1/2'\]: 'whole numbers from 1 up'. plane \[\[0,2\],\[0,1\]\] width '1.21in'. plane\_pi ticks 1-7.

**Today:** Rescale and relabel in text.

**Benchmarks:** MA.6.GR.1.1, MA.7.AR.4.2, MA.912.T.3.4, MA.912.C.4.2, MA.5.GR.4.2

### G132. Scatter plots with more than 12 points

*Confirmed · common · 8-12 · found by: grade 8 and high-school number, high-school data and probability, pictures*

**Since the audit (2026-12-07):** fixed. A plane holds 60 points, and an axis name 30 characters: the example's 15 students with `axes = ["Hours of practice", "Score on the test"]` and a line of fit.

A plane holds 12 points; axis names ≤ 16 characters.

**Example:** 15 students' hours vs scores with a line of fit.

**The run:** 'points is up to 12 points'. 'Hours of practice': 'at most 16 characters'.

**Today:** Cut to 12 points.

**Benchmarks:** MA.8.DP.1.1, MA.8.DP.1.3, MA.912.DP.2.4, MA.912.DP.2.5

### G133. Names, legends and more than three curves on a plane

*Confirmed · common · high school · found by: high-school algebra, high-school functions and trigonometry, high-school calculus, pictures*

**Since the audit (2026-12-07):** fixed. A line and a curve take a name, `{ fn = "x^2", name = "f" }`, set beside it by the math engine where no other line is as near, and a plane holds 8 curves. The example's four are told apart by their names and by `dashed = true`. Left: the curves are one colour, and there is no legend box.

Lines and curves cannot be named (f, g, an equation); at most 3 curves.

**Example:** Graph f and its three shifted copies, labelled.

**The run:** curve name: 'a curve is { poly } or { through }'. 4 curves: 'up to 3 curves'.

**Today:** A labelled point beside the curve.

**Benchmarks:** MA.912.F.2.5, MA.912.AR.9.1, MA.912.C.2.1

### G138. Line graphs with named periods on the axis (months, days, years)

*Confirmed · common · 3-12 · found by: grades 3 to 5, high-school finance, logic and discrete, pictures*

**Since the audit (2026-12-07):** fixed. `line_graph = [["Jan", 12], ["Feb", 14], ["Mar", 13], ["Apr", 16], ["May", 18]]` is the example: a dot over each name, joined in turn, with up to three lines and a `legend`, a `step`, a `top`, a scale that starts above 0 with `from`, and `""` for a value the student plots. A check reads the same rows.

Plane ticks are numbers only.

**After the attempt to disprove it:** A line graph can only be drawn on \`plane\`. Its x ticks are numbers, with no way to name a tick. Point names sit beside the dots and run into the line. The x and y spans must be whole numbers from -1000 to 1000, so year values such as 2020 to 2025 are refused too.

**Example:** Prices Jan-May: rise $6.

**The run:** Month line graph shows x ticks 0-6. Mon-Fri temperature: 1-5.

**Today:** Number the periods in text.

**Benchmarks:** MA.912.FL.3.11, MA.5.DP.1.1, MA.3.DP.1.1

### G128. Choosing among several graphs (which is f', which scatter plot has r = -0.9)

*Holds in part · common · 8-12 · found by: high-school data and probability, high-school calculus*

**Since the audit (2026-12-07):** fixed. A `pick` or a `match` holds any picture but a box, a pick, a match and a pattern, so four planes, each with its curve, are four things to choose from, and box plots or bar graphs are matched to numbers. Each is drawn small enough for two side by side. A curve has a name, and a plane 8 curves.

pick and match cannot hold planes or data displays; curves cannot be named.

**After the attempt to disprove it:** Choosing among scatter plots can be done with pick of scenes (dots plus axis lines), and a check can compute r from the drawn dots, though the r formula is hand-written because the math engine has no statistics helper. Up to 3 curves on one plane can be named by labelled points. What holds: pick and match cannot hold plane, bar\_graph, line\_plot, box\_plot, circle\_graph or a number line, and a scene cannot draw curves or scales. So 'which of graphs A to D is f′' (4 separate function graphs), 'which box plot or histogram matches' and similar have no direct form. A plane allows at most 3 curves, all one colour, with no name or legend on a curve.

**Example:** Which graph is the derivative of x^3 - 3x? B.

**The run:** pick of planes: 'one of: objects, ten\_frame, ..., scene'.

**Today:** One problem per graph.

**Benchmarks:** MA.912.DP.2.6, MA.912.C.2.1, MA.912.C.3.6, MA.912.C.5.4

### G129. Sign charts for derivative tests

*Holds in part · common · high school · found by: high-school calculus*

**Since the audit (2026-12-07):** fixed. `sign_chart = "3x^2 - 6x - 9"` with `at = [-1, 3]` is the example: the math engine works out the sign over each stretch, +, − and +, and what happens at each number, and refuses a chart that leaves out a number where the sign changes. `signs = false` leaves them for the student, `arrows = true` draws how the function rises and falls, and `at = "{}"` on the key cuts the chart at the numbers of the checked answer.

No number line with +/− over intervals; only hop arcs labelled '+' and '−'.

**After the attempt to disprove it:** The kit has no sign-chart picture of its own: nothing draws a chart from f' or from the critical numbers the check finds. But the kit's table and scene pictures can both show a sign chart, so the claim that only labelled hop arcs exist is wrong. What does hold: the critical numbers and the +/− signs in such a chart are labels typed by hand. "{}" can put the checked answer in only one place, so the signs on the key's chart are not tied to the check, and a key chart with the wrong signs still passes.

**Example:** f'(x) = 3x^2 - 6x - 9: +, -, +.

**The run:** hops \[\[-4,-1,"+"\],...\]: validates as arcs only.

**Today:** Hops, unchecked.

**Benchmarks:** MA.912.C.3.3, MA.912.C.3.4, MA.912.C.3.5

### G131. Plane axes beyond ±1000 (years, money, population)

*Holds in part · common · 5-12 · found by: grades 3 to 5, grade 8 and high-school number, high-school algebra, high-school data and probability, pictures*

**Since the audit (2026-12-07):** fixed. An end of an axis is any number up to a billion: `plane = [[2018, 2024], [0, 50000]]` with `step = [1, 10000]`, and `curves = [{ fn = "1000(1.05)^x" }]` on `plane = [[0, 20], [0, 3000]]`. A bar stands for a number up to a billion. Left: an axis has at most 20 steps.

Ends are whole numbers within ±1000 with at most 20 steps.

**After the attempt to disprove it:** The plane (line graphs, scatter plots, graphs of functions) refuses an end past ±1000 or more than 20 steps along an axis, so it cannot plot over calendar years or values in the thousands, for example A = 1000(1.05)^t. Bar graphs take years as bar names and bars up to 10000, so the trees-per-year example works as a bar graph. A bar over 10000, such as a population, is refused, and so is a line graph over years.

**Example:** Trees planted 2019-2022: most in 2021. A = 1000(1.05)^t.

**The run:** plane \[\[2018,2024\],...\] and y to 50000: 'whole numbers from -1000 to 1000'. 21 steps: 'at most 20'.

**Today:** Years since 2018, thousands of dollars.

**Benchmarks:** MA.5.DP.1.1, MA.8.DP.1.1, MA.912.AR.5.7, MA.912.DP.2.4

### G137. Related-rates diagrams (ladder, shadow, water level in a cone)

*Holds in part · common · high school · found by: high-school calculus*

**Since the audit (2026-12-07):** fixed, with part 8b. A ladder against a wall and a lamp post with a shadow are `geometry` diagrams, built from their measures with a right-angle mark the math engine holds to the drawing, and a cone of water is `solid = "cone"` with `flip = true` and `water = ["h", "r"]`.

Only hand scene parts.

**After the attempt to disprove it:** The standard 2D related-rates diagrams can be drawn from numbers with \`shape\`, using side labels, extra corners to split a side, and up to 4 labelled dashed lines. Cases that drew cleanly: the ladder triangle, the lamppost and shadow triangle with the person, and a cone cross-section with its water level. What is missing: pictorial diagrams (wall, ground, ladder, lamp, person), a 3D cone point-down with water inside (solid cone is apex-up only), right-angle marks and motion arrows in \`shape\`, and more than 4 interior lines.

**Example:** Ladder sliding down a wall.

**The run:** No kind; scene parts only.

**Today:** Hand scene.

**Benchmarks:** MA.912.C.3.10

### A03. Logarithmic-scale axes (semi-log and log-log plots)

*Holds in part · occasional · high school (AP Precalculus, IB AI) · found by: critic, other curricula*

**Since the audit (2026-12-07):** fixed. `scale = ["linear", "log"]` is a y axis that counts in powers of ten, with the lines between them, and `["log", "log"]` both axes: `plane = [[0, 5], [1, 1000]]` with `points = [[0, 10], [1, 20], [2, 40], [3, 80]]` is the example, each point placed by the math engine.

The plane has linear axes only, with whole-number ends within ±1000. A semi-log plot used to linearise exponential data cannot be drawn.

**After the attempt to disprove it:** The plane has linear axes only, and no picture places values on a log scale from the numbers. A hand scene can draw power-of-ten gridlines and labels, but each point's height is a logarithm computed outside the math engine and typed in unchecked, and minor log ticks do not fit in the 40-part scene.

**Example:** A count doubles each year from 10. On a semi-log graph, what is the height of year 3? Answer: 80 (log10 80 ≈ 1.90).

**The run:** plane with scale = \['linear', 'log'\] gives 'a plane picture takes plane, step, points, segments, lines, curves and axes only'. plane \[\[0, 5\], \[0, 10000\]\] gives 'whole numbers from -1000 to 1000'. Plotting the log values on an axis named 'log of count' passes, but the ticks read 0-4, not 1, 10, 100.

**Today:** Plot log values on a linear plane and name the axis. The ticks cannot show powers of ten.

**Benchmarks:** MA.912.DP.2.8, MA.912.AR.5.8, MA.912.AR.5.9, MA.912.F.1.7

### G141. Graphs whose scale does not start at zero (truncated axes)

*Holds in part · occasional · 6-12 · found by: high-school data and probability*

**Since the audit (2026-12-07):** fixed. `bar_graph = [["2020", 520], ["2021", 540]]` with `from = 500` is the example: the scale starts at 500, the break is marked on the axis, and a check reads the two bars. A line graph takes `from` too.

Bar scales always start at 0.

**After the attempt to disprove it:** A truncated scale is impossible for bar\_graph only. A line graph on \`plane\` can start its y axis at any whole number, as long as the span is within -1000 to 1000 and has at most 20 steps. Truncated bar graphs (except unfilled outlines drawn by hand on a plane) and truncated scales above 1000 are not available.

**Example:** Sales 520 and 540 on an axis from 500: real rise 3.8%.

**The run:** from = 500: refused.

**Today:** Hand scene.

**Benchmarks:** MA.912.DP.5.12, MA.912.DP.1.2

## 8b. Pictures: geometry diagrams and solids

Shapes are drawn from their corners and five solids from their measures. Marks, constructions, circle parts and most solids can only be placed by hand in a scene, where nothing checks them against the numbers.

**Now:** all 18 rows are closed, on 2026-12-07, and G137 of part 8a with them. `geometry` builds a diagram from its measures and holds its marks and labels to what is drawn; a box takes any edges, small cubes, diagonals, water and other boxes; solids gained seven more kinds, a lean, water, cuts, stacks and rows; and `cubes`, `net`, `tiles`, the cells about sites and a region turned about a line are new. Each entry below says what closed it.

### G103. Solids of revolution, washers and known-cross-section solids

*Confirmed · most sheets on the topic · high school · found by: high-school calculus, pictures*

**Since the audit (2026-12-07):** fixed. A plane turns what it shades about a line: `shade = [{ between = ["sqrt(x)", 0], from = 0, to = 4 }]` with `revolve = "x-axis"` is the example, drawn with its mirror image beyond the axis and the rim its wide end sweeps out. `slice = 3` adds a slice across the axis with its disc, or its washer where the region stands clear of the axis, and `shell = 1` a strip along the axis with its shell; the line is `"x-axis"`, `"y-axis"`, `"y = -1"` or `"x = 2"`. A solid with known cross-sections is `solid = "slices"` with `between`, `from`, `to` and `slice`: a square, a semicircle, a triangle or a right triangle on every slice. A slice or a strip that stands clear of what is shaded is refused. The volume is the check's integral, `P("x").integral(0, 4)` times π: 8π for the example. Left: other shapes of slice.

A flat region cannot be turned about a line; no washer or slices.

**Example:** y = √x on \[0, 4\] about the x-axis: 8π.

**The run:** solid = "revolution" / "washer": refused.

**Today:** Draw the region and axis on a plane.

**Benchmarks:** MA.912.C.5.7, MA.912.GR.7.1

### G94. Marks on polygons: angle arcs and sizes, vertex names, equal-side ticks, parallel arrows, right-angle squares, lines vs rays

*Confirmed · most sheets on the topic · 3-12 · found by: grades 3 to 5, grades 6 and 7, grade 8 and high-school number, high-school functions and trigonometry, high-school geometry, pictures*

**Since the audit (2026-12-07):** fixed. `geometry` builds a diagram from its measures: `{ segment = "AB", ticks = 1 }` and the same on another side mark them equal, `arrows = 1` marks sides parallel, `{ right = "ABC" }` is the square of a right angle, `{ angle = "BAC", label = "50°", arcs = 1 }` an angle with its arc and size, and a capital letter is printed beside its point. `{ line = "AB" }` runs on past both points with arrowheads, `{ ray = "AC" }` past one, and `{ segment = "AB" }` stops at both. The math engine holds every mark to the drawing: ticks on sides that are not equal, arrows on sides that are not parallel and a right-angle mark on any other angle are refused.

shape takes sides, grid and dashed only; every mark is a hand scene part with hand arc directions; a scene line has one arrowhead; nothing ties marks to the shape.

**Example:** Triangle ABC with ∠A = 40°, ∠B = 75°: ∠C = 65°.

**The run:** shape with names or angles: 'takes shape, grid, sides and dashed only'. Rhombus with 4 hand tick lines: rendered.

**Today:** Hand scene of 5-15 parts.

**Benchmarks:** MA.3.GR.1.1, MA.4.GR.1.3, MA.8.GR.1.4, MA.912.GR.1.1, MA.912.GR.1.3, MA.912.T.1.1

### G100. Rectangular prisms with fraction, decimal or large edges, units, or an unknown length

*Holds in part · most sheets on the topic · 5-6 · found by: grades 6 and 7, pictures*

**Since the audit (2026-12-07):** fixed. `box = ["2 1/2", 3, 4]` with `unit = "ft"` is the example: a box takes any edges up to 10000, a fraction or a decimal, a letter, or `"?"` for any one of them, and is drawn in proportion with each edge written beside it. `cube = "1/2"` rules it into the small cubes it is packed with. A box of whole edges from 1 to 20 is still drawn as unit cubes, with `fill`.

box takes whole numbers 1-20 with bare labels and only the height may be '?'.

**After the attempt to disprove it:** The box picture limits are accurate. It takes whole numbers from 1 to 20 with bare labels and no unit, and only the height may be "?". The listed workaround, "None", is wrong. A scene of three filled polygons with labels draws a labelled rectangular prism with fraction edges, units, and "?" on any edge. The check works out the answer from given (30, or 2 1/2) with no look. What still holds: its corners are placed by hand rather than drawn from the edges, so it is not in proportion unless the assistant computes the corners. The labels are not tied to the check. Nothing can draw the fractional unit cubes that MA.6.GR.2.3's picture model needs.

**Example:** 2 1/2 ft by 3 ft by 4 ft: 30 cubic feet.

**The run:** box = \['2 1/2', 3, 4\] and \[25, 20, 15\]: 'three whole numbers from 1 to 20'. unit: 'takes box and fill only'.

**Today:** None.

**Benchmarks:** MA.5.GR.3.2, MA.5.GR.3.3, MA.6.GR.2.3, MA.6.GR.2.4

### G101. Nets of solids

*Holds in part · most sheets on the topic · 5-7 · found by: grades 3 to 5, grades 6 and 7, pictures*

**Since the audit (2026-12-07):** fixed. `net = "box"` with `edges = [2, 3, 4]` is the example: the six faces laid flat from the box's own measures, with a dashed line at each of the five folds, and a check works out 52 from `figure.edges`. There are nets of a cube, a cylinder (its side as long as 2πr), a cone, a pyramid on a square, a rectangle or a regular base, and a prism on a triangle. Squares joined edge to edge are `net = [[0, 1, 0], [1, 1, 1], [0, 1, 0], [0, 1, 0]]`, and `folds(figure.net)` says whether they fold into a cube.

No net kind; shape allows 4 dashed folds; scene nets by hand are not tied to the solid.

**After the attempt to disprove it:** There is no net picture, and none comes from the solid's measurements. A box or cube net has 5 folds, so it cannot be a shape, which allows at most 4 dashed folds. Nothing checks that a net folds into the solid named, and curved nets (a cylinder's 2πr side) need lengths rounded by hand. But a 5-face solid's net (a triangular prism or square pyramid) fits a shape with 4 dashed folds. A box net can be a scene of 6 rectangles on a grid, with plain lines for the folds. In both, the check can work out the surface area from the drawn faces, so the answer is tied to the net on the page.

**Example:** Net of a 2 by 3 by 4 box: surface area 52.

**The run:** 5 dashed folds: 'dashed is up to 4 lines'. Hand scene validates.

**Today:** Hand scene of 6-12 parts.

**Benchmarks:** MA.6.GR.2.4, MA.7.GR.2.1, MA.5.GR.1.2

### G102. Cross-sections of solids

*Holds in part · most sheets on the topic · high school · found by: high-school geometry, pictures*

**Since the audit (2026-12-07):** fixed. `cut = "parallel"`, `"perpendicular"` or `"slanted"` on a solid draws the flat sheet and the shape it leaves, and `cut(figure)` names that shape for the check: a circle for a cone cut level with its base, a triangle through its tip, an ellipse on a slant; a hexagon for a hexagonal pyramid cut level; a rectangle for any prism cut square to its base. `cut("cone", "parallel")` names one with no picture, in English or Spanish. Left: a slanted cut of a solid with flat faces, whose shape depends on where it runs.

A solid cannot be cut by a plane.

**After the attempt to disprove it:** The solid picture cannot show a cutting plane or the cut face, and the math engine cannot work out the shape of a cut. A check can only return the shape's name from a table the assistant types, which is the answer in disguise. Two narrower things do work. First, a numeric cross-section measure can be worked out exactly from the solid picture's numbers, for example the area of a cut level with the base: 9π. Second, a rough cut can be drawn by hand: a scene with the built-in cone, cylinder or cube thing and a dashed parallelogram. Nothing ties the plane's position to the solid, there are no pyramid or prism things, and no cut face is drawn. So the listed workaround, "None", is too strong.

**Example:** Cone cut parallel to its base: circle.

**The run:** cut = "vertical" / slice: 'a solid picture takes solid, radius, ... unit only'.

**Today:** None.

**Benchmarks:** MA.912.GR.4.1, MA.912.GR.4.2

### G95. Angle diagrams from measures (intersecting lines, parallels and a transversal, exterior angles)

*Holds in part · most sheets on the topic · 7-12 · found by: grade 8 and high-school number, high-school geometry*

**Since the audit (2026-12-07):** fixed. Angles are drawn from their measures: `{ point = "C", from = "A", turn = 50, far = 5 }` sets a ray at 50°, `{ point = "X", meet = ["AB", "CD"] }` is where two lines cross, and each `{ angle = "BAC", label = "50°" }` is held to the angle drawn, within half a degree. Parallels take `arrows`, and a transversal is a line through a point on each.

Only a scene; intersections and label positions computed by hand; drawn angle not tied to its label.

**After the attempt to disprove it:** There is no angle-diagram kind, and labels are not tied to the drawn angles. Hand trig is needed only in some layouts. Rays from arc parts give exact angles from a chosen point, so parallels cut by an axis-aligned transversal can be drawn exactly with no computation. With horizontal parallels and a slanted transversal, the second intersection (for its arc mark) needs tan worked by hand. Rays built this way carry no arrowheads and come with arc marks of at least 0.2 units.

**Example:** Parallels cut by a transversal: 110° and (2x + 10)°: x = 50.

**The run:** Scene labelled 110° on a drawn 120° angle: validates.

**Today:** Hand scene with trig in the head.

**Benchmarks:** MA.8.GR.1.4, MA.8.GR.1.5, MA.912.GR.1.1

### G96. A 2-D circle with radius, chords, tangents, inscribed angles, sectors; composites with semicircles

*Holds in part · most sheets on the topic · 7-12 · found by: grades 6 and 7, high-school geometry, pictures*

**Since the audit (2026-12-07):** fixed. `{ circle = "O", radius = 3 }` with points `on` it, `{ segment = "AB" }` for a chord, `{ point = "T", tangent = ["P", "O"] }` for where a tangent from P touches, `{ angle = "ACB" }` for an inscribed angle, and `{ arc = "AOB" }` or `{ sector = "AOB", fill = true }` for a part of the circle. A semicircle on a side is a sector of 180°, filled.

No circle kind; scene circles, arcs and labels by hand; chord ends computed on the circle outside the math engine.

**After the attempt to disprove it:** There is no circle kind, but a scene draws a circle with its centre and radius, a sector outline (an arc whose size equals its rays), and shapes with half circles, all exactly from numbers with no work outside the math engine. What is missing: shaded sectors and segments (an arc takes no fill), and chords, tangents and inscribed angles. Those need points on the circle chosen or worked out by hand, angle directions worked with trig, and lengths that are not to scale with their labels.

**Example:** Circumference of a circle of radius 5 cm: 10π cm. Chords AE = 4, ED = 3, BE = 2: EC = 6.

**The run:** { circle = 5 }: 'a figure names one picture'. Sector part: refused. Chord scene points (3.072, 7.298) worked out outside.

**Today:** Hand scene.

**Benchmarks:** MA.7.GR.1.3, MA.7.GR.1.4, MA.912.GR.6.1, MA.912.GR.6.2, MA.912.GR.6.4

### G97. Compass and straightedge constructions

*Holds in part · most sheets on the topic · high school · found by: high-school geometry*

**Since the audit (2026-12-07):** fixed. The math engine works a construction out: `{ point = "M", mid = "AB" }`, `{ point = "F", foot = ["C", "AB"] }`, `{ point = "X", meet = ["circle A", "circle B"], which = 1 }` for where two compass circles cross, and `{ arc = "A", through = "X", wide = 40 }` for the mark the compass leaves. A circle to build with and not to draw takes `as = "hidden"`.

Constructions are open; the key is scene arcs at hand-computed positions, unchecked.

**After the attempt to disprove it:** There is no construction picture that the math engine works out from the construction. A scene can draw full circles centred on the given points, and with "{}" in a scene line it can draw the bisector at the checked answer. So the perpendicular bisector of a level segment can be drawn without placing anything by hand, and it checks a number (where the bisector crosses). The compass marks in key\_figure are still typed by hand and nothing checks them: a wrong key passes. Constructions whose arcs are centred where an earlier arc crosses a ray need centres worked out by hand, often irrational: angle bisector, copying an angle, a perpendicular from a point, an inscribed hexagon, a tangent. The plane picture has no circles or arcs at all.

**Example:** Perpendicular bisector of A(1, 2), B(7, 2).

**The run:** Open problem with four hand arcs and a dashed line: green as 'open'.

**Today:** Open problem with hand scene.

**Benchmarks:** MA.912.GR.5.1, MA.912.GR.5.2, MA.912.GR.5.3, MA.912.GR.5.4

### G117. Solids beyond cylinder, cone, sphere, square pyramid and isosceles triangular prism

*Confirmed · common · 5-12 · found by: grades 3 to 5, high-school geometry, pictures*

**Since the audit (2026-12-07):** fixed. A `solid` is also a `hemisphere`, a `frustum`, a pyramid on a regular base (`sides = 3`, 5, 6 or 8), and a prism on any triangle (`triangle = [4, 5, 3]`), on a trapezoid or standing on a regular base. `oblique = true` leans one and `flip = true` turns a cone or a dome over. `solid = "stack"` stands two or three one on another, a cone under a hemisphere or a cube under a pyramid, at one scale with what they share written once, and `box = [[4, 3, 5], [6, 3, 2]]` joins boxes.

No hemisphere, frustum, triangular pyramid, other prisms, oblique or composite solids, measures as letters.

**After the attempt to disprove it:** Accurate, with these corrections: pyramid also takes a rectangular base, e.g. \[8, 6\]. A rectangular prism can only be drawn as a box with whole edges from 1 to 20, so a 2.5 × 4 × 6 box or one with 30 cm edges cannot be drawn either. Besides words, a hand-drawn custom thing is a possible workaround, but it is not drawn from the numbers.

**Example:** Hemisphere of radius 3 on a cone of height 8: 42π.

**The run:** 'solid is one of: cylinder, cone, sphere, pyramid, prism'. box = \[\[4,3,2\],\[3,2,1\]\]: refused. radius = "x": refused.

**Today:** Words or real solids.

**Benchmarks:** MA.5.GR.1.2, MA.5.GR.3.3, MA.912.GR.4.3, MA.912.GR.4.5, MA.912.GR.4.6

### G123. Composing and decomposing shapes (pattern blocks, tangrams)

*Confirmed · common · PK-1 · found by: pre-K to grade 2*

**Since the audit (2026-12-07):** fixed. `tiles` sets pattern blocks and the pieces of a tangram side by side: `tiles = [{ tile = "small triangle" }, { tile = "small triangle", join = [1, 2, 2] }]` is the example's square, the second tile set against side 2 of the first. The math engine works out where each tile lies and the outline of the shape they make, and refuses tiles that overlap, leave a gap, lie apart or meet only at a corner, unless `loose = true`. `show = "outline"` draws the shape to make, and the key draws the tiles. The seven pieces of a tangram are tested to make its square.

Pieces are hand scene polygons; nothing tests they tile the outline.

**Example:** Triangles that make this square: 2.

**The run:** Two triangles with a wide gap: ok.

**Today:** Compute coordinates and inspect.

**Benchmarks:** V.D.3, MA.K.GR.1.5, MA.1.GR.1.3

### G114. Polygons from side lengths or angles; regular polygons

*Holds in part · common · 6-12 · found by: grades 6 and 7, grade 8 and high-school number, high-school functions and trigonometry, high-school geometry*

**Since the audit (2026-12-07):** fixed. `{ triangle = "ABC", sides = [3, 4, 5] }`, `{ triangle = "ABC", sides = [3, 4], angle = 90 }` and `{ triangle = "ABC", side = 6, angles = [40, 75] }` build a triangle from its measures, and sides that make no triangle are refused. `{ regular = "ABCDEF", side = 2 }` is a regular polygon, and `{ polygon = "ABCD" }` joins points the diagram has made.

Corners are whole or half units 0-24, so equilateral triangles, regular hexagons or a triangle from its angles need hand coordinates and are only approximate.

**After the attempt to disprove it:** Regular pentagons, hexagons and octagons are exact scene things, and scene polygons take any decimal, so the drawings are not "only approximate" in any visible way. What holds: no kind builds a polygon from its side lengths or angles. The assistant works out the corners (and arc directions) by trigonometry by hand. shape, the only kind that labels sides itself, takes halves and cannot mark angles. Scene things have no side labels, and the "triangle" thing is isosceles, not equilateral.

**Example:** Triangle with angles 45° and 60°: third 75°.

**The run:** corner "1.732" / 6.25: 'whole numbers or halves'.

**Today:** Scene with approximate corners.

**Benchmarks:** MA.8.GR.1.6, MA.912.GR.1.4, MA.912.GR.5.4

### G115. Two figures at one scale (similar figures, dilations, similar solids)

*Holds in part · common · 7-12 · found by: grade 8 and high-school number, high-school geometry, pictures*

**Since the audit (2026-12-07):** fixed. Every figure of a `geometry` diagram is drawn at one scale, so a triangle with a base of 8 beside one with a base of 24 is a third as wide. `solid = "row"` draws two or three solids side by side at one scale: of two cylinders, one twice the other, the larger is drawn twice as wide and twice as high.

Each inset scales to fit, so a figure and its 3× image look equal; a scene cannot hold solids.

**After the attempt to disprove it:** This holds for solids: each solid is drawn about 150 px whatever its size, and neither a scene nor a pick can hold a solid, so similar solids cannot be shown at one scale. It also holds for flat figures off the grid once a figure is wider than 5.2 units (or its shape needs coordinates that are not halves): insets are rescaled to 208 px, so the assistant must place scene polygons at a shared scale by hand. It does not hold for dilations and similar figures on a coordinate plane: plane with curves through draws both at one scale, and the check reads the coordinates. It also does not hold for small shape insets.

**Example:** Similar triangles 8 and 24: match of 6 is 18.

**The run:** Two insets with bases 8 and 24 drawn the same size.

**Today:** Scene polygons at a shared scale.

**Benchmarks:** MA.8.GR.2.2, MA.8.GR.2.4, MA.912.GR.1.6, MA.912.GR.4.3

### G116. Shaded flat regions (sector, segment, ring, square minus circle, cut-outs)

*Holds in part · common · 6-12 · found by: high-school geometry, pictures*

**Since the audit (2026-12-07):** fixed. A triangle, a polygon, a circle and a sector take `fill`, and `less` for what is cut out of them: `{ polygon = "ABCD", fill = true, less = ["circle O"] }` is a square less a circle, and a circle less a smaller one is a ring. The cut-outs are drawn as holes.

Shapes have no fill or holes; arcs take no fill; rings only by layering white over blue by hand.

**After the attempt to disprove it:** There is no kind for shaded regions, and the claimed workaround of layering white over a fill does not work for circles in the current tree: scene circle fills, and plain circle and oval things, render unfilled because of a CSS rule added in commit a65ecbb. Cut-outs, rings, sectors and segments can be drawn exactly only by hand, as custom-thing vector paths (a hole made by drawing it in reverse), or approximately as scene polygons of up to 12 corners. None of these is drawn from the problem's numbers, and none can be read by the check.

**Example:** 10 by 10 square with radius-5 circle cut out: 100 - 25π.

**The run:** arc fill: 'an arc takes arc, at, size, rays and as only'. shape fill/hole: refused.

**Today:** Layered scene fills by hand.

**Benchmarks:** MA.6.GR.2.2, MA.912.GR.3.4, MA.912.GR.4.4, MA.912.GR.6.4

### G145. A box with its space diagonal

*Confirmed · occasional · 8-12 · found by: grade 8 and high-school number, high-school geometry*

**Since the audit (2026-12-07):** fixed. `box = [4, 3, 12]` with `diagonal = "?"` and `floor_diagonal = "5"` is the example: the line from a corner to the one furthest from it, the line across the floor under it, and the right angle where the two meet an edge. A diagonal's label that is a number has to be the one the edges make: 13 here.

box takes dimensions and fill only.

**Example:** 4 by 3 by 12: diagonal 13.

**The run:** 'a box picture takes box and fill only'.

**Today:** Hand oblique scene.

**Benchmarks:** MA.8.GR.1.1

### A04. Solids built from unit cubes that are not boxes, and their plan and elevation views

*Holds in part · occasional · 3-8 · found by: critic, other curricula*

**Since the audit (2026-12-07):** fixed. `cubes = [[2, 1, 1]]` is the example: the layout of the solid, rows from the back to the front with how many cubes stand at each spot, drawn joined on the slant of isometric paper with each cube's faces. `view = "front"`, `"side"` or `"top"` draws the squares seen from there, worked out from the same layout. A check counts with `building(figure.cubes)`: `.cubes` is 4, and `.front`, `.side`, `.top`, `.seen` and `.surface` are the rest. Left: a cube that hangs in the air.

box draws only one cuboid. L-shapes, steps and towers of unit cubes (count the cubes, draw the front, side and top views) cannot be drawn. This extends G117's 'composite solids' to cube buildings on isometric paper.

**After the attempt to disprove it:** No picture draws a cube building from a layout. A scene of built-in cubes at size 22/14, one unit apart and listed back-to-front, does draw a joined oblique solid with hidden back cubes, and a check can count its cubes from the figure. Missing: the math engine does not place or order the cubes, there is no isometric view, there are at most 40 cubes, and plan and elevation views are typed shapes not tied to the solid.

**Example:** A solid is 3 cubes in a row with 1 more cube on top of the left end. How many cubes is it, and what does its front view look like? Answer: 4.

**The run:** box = \[\[3,1,1\],\[1,1,2\]\] gives 'box is three whole numbers from 1 to 20 ... Only the height may be "?"'. A scene of four 'cube' things validated and checked (scene.length = 4) but rendered as separate cube icons with gaps (screenshot), not a joined solid.

**Today:** Hand scenes of cube icons, which do not join or hide back cubes. Views as grid shapes. Nothing ties the two together.

**Benchmarks:** MA.5.GR.3.1, MA.5.GR.3.2, MA.6.GR.2.3, MA.912.GR.4.5

### A05. Containers partly filled with liquid (water level in a tank or cylinder)

*Holds in part · occasional · 5-8 (Singapore P5-P6 heavily) · found by: critic, other curricula*

**Since the audit (2026-12-07):** fixed. `water` is how deep the water stands: `box = [20, 15, 30]` with `water = 20`, or a cylinder, a cone, a frustum or a bowl with the same. The surface is drawn as wide as the solid is at that depth, and `water = ["h", "r"]` names the depth and the radius of the surface with letters.

No box or solid can show a liquid level at a height. 'Water is 20 cm deep, how much does it rise' problems have no picture.

**After the attempt to disprove it:** No box or solid takes a water depth, and box stops at 20. A hand scene of filled polygons (rectangular tank) or a custom thing (cylinder) does draw a container with water at a level. But its proportions are placed by hand, and its labels can disagree with the givens unchecked.

**Example:** A tank 20 cm by 15 cm holds water 20 cm deep. How many cubic centimetres of water are in it? Answer: 6000.

**The run:** box with fill = 'water', water = 20 gives 'a box picture takes box and fill only'. A cylinder solid with water = 12 gives 'a solid picture takes solid, radius, diameter, height, slant, base, length and unit only'. Usual tank edges (40 × 30) are also over box's limit of 20 (G100).

**Today:** none (text only)

**Benchmarks:** MA.5.GR.3.3, MA.6.GR.2.3, MA.7.GR.2.3, MA.912.GR.4.5

### G144. Pyramid and prism pictures lack measures for surface area

*Holds in part · occasional · 6-7 · found by: grades 6 and 7, pictures*

**Since the audit (2026-12-07):** fixed. A pyramid on a base that is not square takes both slant heights, `slant = [5, "5.66"]` with `base = [8, 6]`, each drawn on its face and each held to the one the height makes. A prism is given by the three sides of its triangle, `triangle = [4, 5, 3]`, all written on it.

Rectangular pyramid takes one slant; triangular prism is isosceles with no slanted-side label or right-triangle base.

**After the attempt to disprove it:** The \`solid\` pictures are as claimed: one slant on a rectangular pyramid, an isosceles prism with its apex centred, no slanted-side label, and no right-triangle base. In addition, a pyramid must show a height, and a slant given as a list is silently accepted and printed as '5,5.66 cm'. A net drawn with \`shape\` handles any triangular prism, which suits Florida's net-based benchmark MA.6.GR.2.4. A rectangular pyramid with two slant heights cannot be drawn cleanly either as a solid or as a net.

**Example:** Pyramid 8 by 6 with slants 5 and 5.66.

**The run:** one 'slant'; 'base is the base of its triangle, one number'; apex always centred.

**Today:** Measures in text.

**Benchmarks:** MA.6.GR.2.4, MA.7.GR.2.2

### A08. Voronoi diagrams

*Confirmed · rare · high school (IB Applications and Interpretation) · found by: critic, other curricula*

**Since the audit (2026-12-07):** fixed. `cells = true` on a plane draws the cell about each of its points, up to 12: every place nearer that point than any other, worked out by the math engine from the sites. `nearest(figure.points, [7, 4])[2]` is "B" for the example, and `voronoi(figure.points).vertices` gives where the cells meet, (5, 17/4), exactly.

There is no picture that builds Voronoi cells from sites. The edges must be computed by hand and typed as plane segments (at most 12), which nothing checks against the sites.

**Example:** Wells A(2,2), B(8,2) and C(5,8). Which well is nearest the house at (7,4)? Answer: B.

**The run:** A plane with three sites and hand-computed edges from (5, 4.25) to (5, 0), (0, 6.75) and (10, 6.75) validated, checked (nearest site by distances) and built. The edges came from outside the math engine and nothing compares them with the sites.

**Today:** Hand-computed plane segments, at most 12 edges. Unchecked.

## 8c. Pictures: data displays

Bar graphs, line plots, circle graphs, box plots, pictographs and tables are drawn from their data, within fixed limits.

**Now:** all 12 rows are closed, on 2026-12-07. `histogram`, `stem_leaf` and `gantt` are new pictures, and the table, the bar graph, the circle graph, the box plot, the line plot, the pictograph and the spinner take what they refused. Each entry below says what closed it.

### G91. Two distributions on one scale (parallel box plots, double dot plots, back-to-back)

*Holds in part · most sheets on the topic · 6-12 · found by: grades 6 and 7, high-school data and probability, pictures*

**Since the audit (2026-12-07):** fixed. `box_plot = [[2, 4, 7, 9, 12], [4, 5, 8, 11, 14]]` with `names = ["Class A", "Class B"]` draws two box plots over one number line, the first at the top, and up to four. `line_plot = [[1, 2, 2, 3], [2, 3, 3, 4, 5]]` with `names` draws two or three line plots, each over its own copy of the one scale. `stem_leaf = [[34, 41, 45], [38, 47, 47]]` with `names` is a back-to-back plot. A check reads each list from the picture: `const [a, b] = figure.box_plot; return (b[3] - b[1]) - (a[3] - a[1]);` is the example's. Beside as many lists as it has plots, each box plot is compared with its own list.

A problem has one picture; box\_plot and line\_plot take one data set; a scene cannot hold them.

**After the attempt to disprove it:** No picture kind holds two distributions on one scale. Parallel box plots and double dot plots exist only as a hand-built scene (lines, polygons and labels, at most 40 parts, scaled by hand unless the data fit 0..14). A back-to-back stem-and-leaf plot is covered: a table with headers draws it, and the check can read the leaves from figure.table.

**Example:** Box plots of two classes: which IQR is larger?

**The run:** box\_plot \[\[...\],\[...\]\]: 'box\_plot is its five numbers in order'. line\_plot of two sets refused.

**Today:** Two problems with matching scales.

**Benchmarks:** MA.6.DP.1.4, MA.7.DP.1.2, MA.912.DP.2.1, MA.912.DP.5.9

### G110. Tables longer than 6 rows or wider than 10 cells

*Confirmed · common · 3-12 · found by: grades 3 to 5, grade 8 and high-school number, high-school data and probability, pictures*

**Since the audit (2026-12-07):** fixed. A table has 2 to 13 rows of 2 to 13 cells, so a multiplication chart to 12 and the grid of two dice both fit with their names. `headers = "both"` names the rows and the columns, as a two-way table does. A table of more than 8 rows or 10 cells across is drawn with smaller cells, and in one more than 10 cells wide a cell holds up to 8 characters. The example's check counts the cells that are 8: `F(sums.filter((sum) => Number(sum) === 8).length, sums.length)` is 5/36.

10×10 and 12×12 multiplication charts, the 7×7 two-dice grid, binomial tables and larger two-way tables are refused.

**Example:** Two dice sum grid: P(sum 8) = 5/36.

**The run:** 'table is 2 to 6 rows of 2 to 10 cells'.

**Today:** Split, transpose or drop headers.

**Benchmarks:** MA.3.NSO.2.4, MA.4.NSO.2.1, MA.8.DP.2.1, MA.912.DP.3.1, MA.912.DP.4.3

### G134. Dot plots of large or wide data sets (simulations)

*Confirmed · common · 6-12 · found by: high-school data and probability, pictures*

**Since the audit (2026-12-07):** fixed. A line plot takes up to 300 values and 40 over one number. A tall stack is drawn closer and its marks become dots, so 100 runs of a simulation are 100 dots. The scale has up to 60 steps, and past 24 it is drawn closer with a number at every second, fourth or fifth tick, so data from −5 to 5 in steps of 0.25 has a tick for each value. A value still sits on a tick.

line\_plot: 40 values, 10 marks over a number, 24 ticks, values on ticks.

**Example:** 100 simulated differences: fraction ≥ 2.5.

**The run:** 50 values: 'up to 40 numbers'. 11 marks: 'at most 10'.

**Today:** Histogram of counts.

**Benchmarks:** MA.912.DP.1.4, MA.912.DP.5.4, MA.912.DP.5.10

### G135. Box plots with outliers marked

*Confirmed · common · 6-12 · found by: high-school data and probability, pictures*

**Since the audit (2026-12-07):** fixed. `box_plot = [30, 38, 45, 52, 60]` with `outliers = [10, 85]` draws the two as dots beyond the whiskers. The math engine holds the picture to its own numbers: a value marked as an outlier is more than 1.5 times the width of the box beyond it, and a whisker ends within that reach. Beside the list the problem gives, the plot is compared with the list's quartiles, its outliers and where its whiskers then end, which `Data(list).whiskers()` finds for a check. A box plot whose median is not a value of the list no longer gets a `look` for showing a number the words do not state.

Exactly five numbers; whiskers always to the extremes.

**Example:** 12, 40, ..., 95: outliers 12 and 95.

**The run:** box\_plot of 6 numbers: 'box\_plot is its five numbers in order'.

**Today:** Note outliers in words.

**Benchmarks:** MA.912.DP.2.1, MA.6.DP.1.3

### G108. Bar and circle-graph values must be whole numbers 0-10,000 (decimals, cents, negatives, relative frequency, probability)

*Holds in part · common · 3-12 · found by: grades 3 to 5, high-school data and probability, high-school finance, logic and discrete, pictures*

**Since the audit (2026-12-07):** fixed. A bar stands for any number up to a billion, above 0 or below it: `["1", "3/8"]` on `step = "1/8"` is the example, a decimal is written in quotes, and a bar below 0 hangs from the line at 0 on a scale that runs below it. `unit = "$"` writes every number of the scale as money, `$1,000` or `$950.50`, and any other unit goes after the number (`"%"`, `"°C"`). A part of a circle graph is any number above 0, `["Rent", "62.5"]`, printed with its `unit`.

Relative-frequency and probability histograms, money with cents or over 10,000, negative bars and parts like 62.5% are refused; scale steps are whole.

**After the attempt to disprove it:** Bar graphs cannot show fractions, decimals, cents, negatives or values over 10,000, and their scale counts only in whole numbers. Relative-frequency and probability histograms are therefore not drawable. A circle graph can draw any rational shares exactly by scaling them to whole weights with numbers=false. Only its printed numbers cannot be decimals or money; those must be typed into the part names (at most 16 characters), and nothing checks them.

**Example:** Heads in 3 flips: 1/8, 3/8, 3/8, 1/8.

**The run:** 'a bar stands for a whole number from 0 to 10000'. circle\_graph 12.5 and '450.50': refused. step 0.5: refused.

**Today:** Scale to counts and explain.

**Benchmarks:** MA.3.DP.1.1, MA.5.DP.1.1, MA.912.DP.6.1, MA.912.DP.3.4, MA.912.FL.3.1, MA.912.FL.3.10

### G109. Histograms with more than 8 bins or labelled bin edges

*Holds in part · common · 6-12 · found by: high-school data and probability, pictures*

**Since the audit (2026-12-07):** fixed. `histogram = [3, 7, 12, 9, 4]` with `edges = [140, 145, 150, 155, 160, 165]` is a new picture: a bar over each class, the bars touching, and each edge named under the scale. It has 2 to 20 classes, and where the names of the edges would run together every second, fourth or fifth is named. A count can be a share of the whole, in quotes. `""` leaves a bar for the student to draw, and the key draws it as tall as the answer: `histogram = [3, 7, "{}", 9, 4]`. A check reads `figure.histogram` and `figure.edges`.

2-8 bars, bins labelled by name rather than edges.

**After the attempt to disprove it:** bar\_graph allows only 2-8 bars named by category. A histogram with up to 13 bins (20 without dividers) and labelled edges can be drawn on a plane as a step outline from its counts, and checked from that outline with no look. It has no fill, and it has no student-draws-the-bar key.

**Example:** 10-bin histogram of heights.

**The run:** 'bar\_graph is 2 to 8 bars'. hist\_edges refused.

**Today:** Merge bins.

**Benchmarks:** MA.912.DP.1.2, MA.6.DP.1.5

### G111. Stem-and-leaf plots

*Holds in part · common · 4-12 · found by: grades 3 to 5, high-school data and probability, pictures*

**Since the audit (2026-12-07):** fixed. `stem_leaf = [34, 41, 45, 52, 58, 58, 63]` is a new picture, built from the data: the math engine sorts the values, sets the last digit of each beside what stands before it, leaves a stem with no leaves empty, and writes the key under the plot, `3 | 4 = 34`. `leaf = "0.1"` makes 3.4 the stem 3 and the leaf 4, and `leaf` can be 10, 100 or `"0.01"` too. Two lists with `names` stand back to back. A check reads the data as given: `Data(figure.stem_leaf).median()`. Up to 15 stems and 20 leaves to a stem on a side.

No kind; a table stands in with ≤ 5 stems, no key line or back-to-back form; checks parse leaf strings.

**After the attempt to disprove it:** There is no stem-and-leaf kind. A table holds one with at most 6 stems (5 with a title row), back-to-back included as a 3-column table. The key can only be written in the text, cells are boxed, and the check must parse the leaf strings and work the median out by hand. 7 or more stems are refused.

**Example:** 34, 41, 52, ..., 90: median 72.

**The run:** 7 stems: 'table is 2 to 6 rows'. Guide: 'the kit does not draw ... a stem-and-leaf plot'.

**Today:** Table, key in text.

**Benchmarks:** MA.4.DP.1.1, MA.4.DP.1.3, MA.912.DP.1.1

### G125. Segmented (stacked or 100%) bar graphs

*Holds in part · common · high school · found by: high-school data and probability, pictures*

**Since the audit (2026-12-07):** fixed. `stacked = true` sets the numbers of a name one on another in one bar, two to four of them, each in its own tone with a `legend`, against a scale of counts. `share = true` draws every such bar as 100%, each part its share, on a scale of percent. Both stand upright or lie on their side with `flat`, for 2 to 8 names. The example's check reads the parts: `F(row[1], row[1] + row[2])`.

Bars stand side by side only.

**After the attempt to disprove it:** A horizontal 100% segmented bar for at most 3 groups can be drawn with strip and read by the check. What holds: no stacked bar\_graph (vertical, with a percent or count scale and a legend); no segmented bars for 4 or more groups; strip segments all share one tint, so categories are told apart only by the text inside each segment, which will not fit a narrow segment; and there are no stacked count bars against a scale.

**Example:** Pets by grade: 41%/59% and 71%/29%.

**The run:** stacked = true: refused.

**Today:** Side-by-side bars.

**Benchmarks:** MA.912.DP.3.3, MA.912.DP.3.4

### G126. Gantt charts (bars that start after zero)

*Holds in part · common · high school · found by: high-school finance, logic and discrete, pictures*

**Since the audit (2026-12-07):** fixed. `gantt = [["Dig", 0, 3], ["Pour", 3, 5], ["Frame", 5, 12]]` is a new picture: a bar for each job from when it starts to when it ends, over a scale of time with its `unit`. Jobs given as `Schedule` takes them, `gantt = ["A 3", "B 2 A", "C 4 A", "D 5 B C"]`, are set out by the math engine, each as soon as the jobs before it are done, and `critical = true` draws the jobs with no time to spare in a darker tone. The check reads the same jobs, `Schedule(figure.gantt).length()`, which is 12 for the example. Jobs in a ring, or one that waits on a job that is not there, are refused. Up to 12 jobs.

Bars always start at 0.

**After the attempt to disprove it:** The Gantt chart can be drawn, but not as the kit's own chart. A plane gives thin segments over a numbered task axis, with task names only as point labels. Bars that start after 0 exist only as a hand-laid scene: every bar, name and tick is placed by hand (at most 40 items, at most 14 units wide), and nothing ties the picture to the check. bar\_graph has no start value. Benchmark: MA.912.LT.2.1.

**Example:** Tasks A-D: project 12 days.

**The run:** flat bar\_graph draws every bar from 0.

**Today:** Hand scene.

**Benchmarks:** MA.912.LT.2.1

### G136. Scaled pictographs with part of a picture

*Holds in part · common · 3 · found by: grades 3 to 5, pictures*

**Since the audit (2026-12-07):** fixed. A count that is not a whole number of pictures is drawn with part of one: 7 at 2 each is three stars and the left half of a fourth, and a quarter and three quarters of a picture are drawn the same way. A count that is none of those, 5 at 3 each, is still refused.

A count that is not a multiple of the key is refused.

**After the attempt to disprove it:** The pictograph picture refuses a count that is not a multiple of each. A scaled pictograph with half a picture can still be drawn as a scene with a custom half-picture thing (a \[things.NAME\] path written by hand). But each picture is then placed by hand, and the math engine does not draw them from the counts.

**Example:** Each star is 2 votes; red 7: 3 1/2 stars.

**The run:** '7 is not a whole number of pictures at 2 each.'

**Today:** Multiples only.

**Benchmarks:** MA.3.DP.1.1, MA.3.DP.1.2

### A02. Histograms with unequal class widths (frequency density)

*Holds in part · occasional · high school (UK GCSE, IB) · found by: critic, other curricula*

**Since the audit (2026-12-07):** fixed. `histogram = [30, 40, 25]` with `edges = [0, 10, 30, 35]` and `density = true` is the example: each bar is as wide as its class and as tall as its count for each unit of its width, 3, 2 and 5, so its area is its count. The bars are filled, the scale counts in any step, an axis name has 24 characters, and classes of unequal width are refused without `density`.

Bars of a joined bar\_graph are always equal width, so a histogram whose classes differ in width cannot be drawn. G109 covers bin count and edge labels, not width.

**After the attempt to disprove it:** bar\_graph bars are always equal width. An unequal-width histogram can be drawn on a plane as a \`through\` outline (up to 60 points) plus segments, and a check can read the heights from the figure. But there is no fill, the axis name is capped at 16 characters ('Frequency density' is refused, 'Freq. density' passes), the y step is a whole number (no 0.2 ticks), and a histogram drawn on the key from a frequency table is typed by hand and unchecked.

**Example:** Classes 0-10, 10-30 and 30-35 minutes hold 30, 40 and 25 people. Find the frequency density of the 10-30 class. Answer: 2.

**The run:** bar\_graph with widths = \[10, 20, 5\] gives 'a bar\_graph picture takes bar\_graph, step, top, title, axes, joined, flat and legend only'. The plane workaround refused the axis name 'Frequency density' (more than 16 characters).

**Today:** Outline 3 or 4 unfilled bars with hand-placed plane segments (at most 12) and a short axis name. Heights are typed by hand and not checked.

**Benchmarks:** MA.912.DP.1.1, MA.912.DP.1.2

### G142. Spinners with more than 8 or unequal parts

*Holds in part · occasional · 6-12 · found by: high-school data and probability, pictures*

**Since the audit (2026-12-07):** fixed. A spinner has 2 to 12 parts, so `spinner = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]` is the example's, and a check counts its parts. `sizes = [3, 2, 1]` makes the parts a half, a third and a sixth of the circle, still with the pin and with each part in its colour or holding its number. A part of less than a fortieth of the circle is refused as too thin to see.

2-8 equal parts only.

**After the attempt to disprove it:** Spinners and circle graphs are both capped at 8 parts, so a 0-9 digit spinner cannot be drawn. Unequal chances with a common denominator of 8 or less can be drawn by repeating equal parts. Truly unequal sectors only come from circle\_graph, which has no pin, places its names outside the circle and colours parts by position, not by name.

**Example:** Digit spinner 0-9: P(prime) = 2/5.

**The run:** 'spinner lists its 2 to 8 equal parts'.

**Today:** Describe in words.

**Benchmarks:** MA.7.DP.2.3, MA.912.DP.6.5

## 8d. Pictures: diagrams of structure

Sets, networks, trees, mappings and tiles had no picture of their own.

**Now:** all 8 rows are closed, on 2026-12-08. `network`, `venn`, `chips`, `algebra_tiles`, `tree`, `factor_tree`, `mapping`, `machine`, `circuit`, `number_pyramid` and `pascal` are new pictures, each set out by the math engine from what its check reads, and `match` takes two columns of written things. Each entry below says what closed it.

### G93. Vertex-edge graphs and networks (weighted, directed, project networks)

*Confirmed · most sheets on the topic · high school · found by: high-school finance, logic and discrete, pictures*

**Since the audit (2026-12-08):** fixed. `network = ["AB 7", "AC 9", "AF 14", "BC 10", "BD 15", "CD 11", "CF 2", "DE 6", "EF 9"]` is a new picture, drawn from the same roads a check gives to `Network`: a circle for each place, a line for each road, and its length on it. The picture and the check read one list, so a length drawn is the length used. `arrows = true` makes each road one-way, `weights = false` leaves the lengths off, and `places` says where each place stands; left out, they stand round a circle. On the key `highlight = "tree"` draws the shortest tree heavy and `shortest = ["A", "E"]` the shortest way, both found by the page, and `highlight = ["AB", "CF"]` the roads it names. With `as = "jobs"` the list is the jobs of a project as `Schedule` takes them, drawn as a box for each job with its time and an arrow from each job it waits on, and `critical = true` marks the longest chain. A network has up to 12 places and 24 roads, or 12 jobs. A road or a place that a setting names and the network lacks, two roads between the same places, a road drawn through a third place, a tie for the shortest tree or way and jobs that wait on each other in a ring are refused. The example's check is `Network(figure.network).tree().weight`, 33 for these six towns.

No picture of vertices and edges; scene parts by hand (3 per edge) are not tied to the edge list the check uses.

**After the attempt to disprove it:** Same claim, with one detail fixed: an edge takes 2 scene parts (a line and a weight label), not 3, plus a dot for each vertex. The math engine has no graph algorithms, so a minimum-tree or path check is hand-written. Tying it to the drawing also means parsing the scene by hand.

**Example:** Minimum spanning tree of six towns: 15.

**The run:** Drawn weight '40' while the check uses 4: ok, no look.

**Today:** Hand scene, unchecked.

**Benchmarks:** MA.912.LT.2.1, MA.912.LT.2.2, MA.912.LT.2.3, MA.912.LT.2.4

### G92. Venn and Carroll diagrams (counts, shaded regions, sorting)

*Holds in part · most sheets on the topic · K-12 · found by: pre-K to grade 2, grades 3 to 5, grades 6 and 7, high-school data and probability, high-school finance, logic and discrete, pictures*

**Since the audit (2026-12-08):** fixed. `venn = ["Soccer", "Basketball"]` with `inside = { A = 15, AB = 7, B = 11, none = "?" }` is a new picture: a circle for each of two or three sets in a box, the name of each by its circle (up to 16 characters, so "multiples of 4" fits), and what each part holds written in it, a number, a label or a list of up to 8 things. A check calls the sets A, B and C and reads the same numbers: `given.all - v.A - v.AB - v.B` is the example's 7, so a 14 drawn where 15 belongs changes the answer the check gives. `shade` shades the parts a statement names, `"A and not B"`, `"A and B"` (the lens alone), `"not (A or B)"`, `"(A or B) and not C"`, or the parts by name. A part or a set the diagram does not have is refused. A Carroll diagram is a `table` with `headers = "both"`, and the guide says so. Nothing adds up what the parts hold against a total: that is the check's work.

No kind; circles, region counts and labels hand-placed in a scene, labels ≤ 12 characters, no region shading, membership tested with hand code.

**After the attempt to disprove it:** There is no Venn kind. Circles and region numbers are placed by hand in a scene, scene labels are at most 12 characters, and a wrong region number in the picture goes unchecked. Shading by layering filled and white shapes can show A only, B only, A union B and the outside. A lens (the A and B overlap) alone cannot be shaded. Carroll diagrams are covered by table, and membership tests are a one-line range().filter().

**Example:** 40 students: 22 soccer, 18 basketball, 7 both. Neither: 7.

**The run:** '14' drawn where 15 belongs: ok. Label 'multiples of 4': 'at most 12 characters'.

**Today:** Hand scene, unchecked.

**Benchmarks:** MA.K.DP.1.1, MA.4.AR.3.1, MA.6.NSO.3.1, MA.912.LT.5.5, MA.912.DP.4.1, MA.912.DP.4.7

### A06. Algebra tiles, integer chips and equation mats

*Holds in part · common · 6-9 · found by: critic, other curricula*

**Since the audit (2026-12-08):** fixed. `chips = [4, 2]` is a new picture, 4 positive chips over 2 negative ones, each in the colour of its sign with the sign on it, and `pairs = 2` rings two zero pairs, as the key does; the example's check reads `figure.chips[0] - figure.chips[1]`. `algebra_tiles = "x^2 - 3x + 4"` is a new picture too: the math engine reads the expression and draws its squares, strips and units, each in the colour of its sign, so the tiles are the expression. A list sets each expression in a row; `as = "equation"` sets two on the sides of a mat; and `as = "product"` sets two factors along the edges of a rectangle with the tiles of their product inside, each tile the sign of the two it stands between, or with `inside = false` an empty rectangle to fill. There are up to 20 chips of a sign, and 4 squares, 10 strips and 20 units; an expression in two letters, of a higher degree or with a fraction in it is refused. The fills this entry found lost were restored with G171.

There is no picture of sign-coloured manipulatives: x² tiles, x tiles, unit tiles, positive and negative chips, zero pairs. A hand scene approximates them, but nothing ties the tiles to the expression or the givens.

**After the attempt to disprove it:** Chips, algebra tiles and simple equation mats can be drawn as custom things in objects or scene pictures, and a check can read their counts and signs from the figure. Missing: built-in manipulatives, showing zero pairs removed (crossed is for one group only), and a checked area-model arrangement. Scene circle fills are lost because of a CSS specificity regression (a65ecbb) that also hollows counters, dots, plane points and closed number-line endpoints.

**Example:** The mat shows 4 positive and 2 negative chips. Remove the zero pairs. What number is left? Answer: 2.

**The run:** A scene of 6 circles labelled + and − (fill yellow and red) plus polygons labelled x² and x validated, checked and built (16 parts). The circles printed unfilled (colour lost). The 4 and 2 drawn are not compared with given.pos and given.neg.

**Today:** Hand scenes of circles, labels and filled polygons, at most 40 parts. Chip colour is lost and the count is unchecked.

**Benchmarks:** MA.6.NSO.4.1, MA.6.NSO.4.2, MA.6.AR.1.4, MA.7.AR.1.1, MA.912.AR.1.7

### A28. Matching columns of math items (expressions, equations, values) on a worksheet

*Holds in part · common · 3-12 · found by: critic, by task*

**Since the audit (2026-12-08):** fixed. `match = [["2(x + 3)", "x + x", "3/4"], ["2x", "0.75", "2x + 6"]]` with `as = "text"` sets two columns of numbers or expressions side by side, a dot by each, 2 to 8 on a side and up to 30 characters each, with a fraction stacked and math written in LaTeX drawn with its signs. The answer says which goes with which, `"3, 1, 2"`, and the key draws the lines from the checked answer. `pairing(figure.match)` is a new fact that works the pairing out from the printed things: it joins each on the left to the one on the right equal to it, as a number or as an expression, and refuses a thing with no match or with more than one, so the pairing is one to one. The guide shows it.

match and pick take pictures (things, cards, frames, shapes, scenes) and refuse text. "Match each expression to an equivalent one" or "match each fraction to its decimal" cannot be laid out, so the columns live in the problem text and the answer is hand-joined text. This is the matching counterpart of G190 (multiple choice and select-all).

**After the attempt to disprove it:** match and pick refuse text and math items, so there is no matching picture with lines joining math items. A table figure does lay out two columns of typeset math items with a blank column to answer in. For number items (fraction to decimal), the check can read the cells with F and work the pairing out from the printed values. What is missing: - a key that fills each blank, or draws the joining lines, from the checked answer: "{}" puts the whole answer in every cell; - room for more than 5 pairs of short items (6 rows of 30-character cells); - any mention of this layout in the guide.

**Example:** Match 2(x + 3) and x + x with 2x and 2x + 6. Answer: 2, 1.

**The run:** On a grade 7 sheet, figure = { match = \[\["2(x + 3)", "x + x"\], \["2x", "2x + 6"\]\] } gives "'3)' is not a thing the kit draws", and pick = \["2x + 6", "2(x + 3)", "x + 6"\] gives "'6' is not a thing the kit draws". Matching number cards on the same sheet validates.

**Today:** Put the columns in the text. The check rebuilds each item in P, not tied to the printed text, and joins the pairing as text. Nothing checks that the pairing is one-to-one.

**Benchmarks:** MA.6.AR.1.4, MA.7.AR.1.2, MA.6.NSO.3.5

### G112. Tree diagrams (probability trees, factor trees, rooted and decision trees)

*Holds in part · common · 6-12 · found by: grades 6 and 7, grade 8 and high-school number, high-school data and probability, high-school finance, logic and discrete, pictures*

**Since the audit (2026-12-08):** fixed. `tree = [{ to = "R", p = "3/5", then = [...] }, { to = "B", p = "2/5", then = [...] }]` is a new picture: the math engine sets out the branches, stage after stage, with where each leads and the chance on it, up to 4 stages and 16 ends, and a tree to count ways leaves the chances out. `Tree(figure.tree)` is a new fact that reads the same branches: `.chance("R", "R")` is 3/10, `.chance(function (path) { return path[0] !== path[1]; })` adds up the ways a rule picks, and `.leaves` counts the ends. Every branch is held to account, on the way the check uses or off it: the chances from one point add up to 1, and a tree where they do not is refused. `"?"` is a chance to find, and on the key `ends = true` writes the chance of each whole way through at its end. `factor_tree = 60` is a new picture as well, split down to its primes by the math engine, each in a circle, with `split` for the first split and `blank = "ends"` or `"all"` for numbers to write in; `primes(figure.factor_tree)` checks it.

No kind; scene lines and labels by hand; branch probabilities not tied to the problem.

**After the attempt to disprove it:** There is no tree kind; a tree is a hand-placed scene. It draws cleanly and checks with no look. A cross\_check can read the branch labels, so a wrong label on the path the check uses is caught. Labels off that path stay unchecked, and the layout is by hand.

**Example:** Draw twice without replacement from 3 red, 2 blue: P(two red) = 3/10.

**The run:** Tree scene of 6 lines, 6 labels validates; no tree kind in schema.

**Today:** Hand scene.

**Benchmarks:** MA.6.NSO.3.4, MA.7.DP.2.1, MA.8.DP.2.1, MA.912.DP.4.8, MA.912.LT.2.1

### G113. Mapping diagrams and function machines

*Holds in part · common · 7-12 · found by: grade 8 and high-school number, high-school functions and trigonometry, high-school finance, logic and discrete, pictures*

**Since the audit (2026-12-08):** fixed. `mapping = [[1, 4], [2, 5], [1, 6]]` is a new picture: the inputs in one oval and the outputs in another, each written once, an arrow with its head for each pair, and `names` over the ovals, so one input with two outputs shows as two arrows from it. `Relation(figure.mapping)` is a new fact that reads the same pairs: `.function()`, `.oneToOne()`, `.domain()`, `.range()`. `machine = ["× 3", "+ 2"]` with `in = 4, out = "?"` is a new picture, a box for each rule with what goes in and what comes out, or several numbers one under another through a machine whose rule is asked for. `Machine(figure.machine)` runs the rules forwards with `.out(4)` and backwards with `.in(14)`, and takes a letter. A machine that shows a number coming out that its rules do not give is refused.

No kind; match expects partner answers and draws cards; ovals and arrows hand-placed.

**After the attempt to disprove it:** The diagram can be drawn and checked today as a hand-placed scene. What is missing is a kind that draws a mapping diagram or function machine from its pairs. Today every oval, number and arrow is placed by hand at coordinates. Tying the check to the picture needs a short nearest-label routine in the check, which a kind could own. match cannot show given arrows, arrowheads, or one input with two outputs.

**Example:** Does 1→4, 2→5, 1→6 show a function? no.

**The run:** match \[\[1,2,3\],\[4,5,6\]\]: 'its answer gives one number for each thing above'.

**Today:** Hand scene or pairs in text.

**Benchmarks:** MA.8.F.1.1, MA.912.F.1.1, MA.912.LT.5.2

### G127. Logic circuit diagrams

*Holds in part · common · high school · found by: high-school finance, logic and discrete*

**Since the audit (2026-12-08):** fixed. `circuit = "(p and q) nor r"` is a new picture, drawn from the statement a check gives to `Logic`: an input for each letter, a gate of the usual shape for each not, and, or, xor, nand and nor, and wires as the statement is put together, so the wiring cannot differ from what the check works out. `inputs = { p = 1, q = 0, r = 0 }` writes a value on each input, `out` is a box or a name where the circuit ends, and `names = true` writes each gate's name in it. `Logic` now reads `xor`, `nand` and `nor` and takes 1 and 0 as truth values, so the example's check is `Logic(figure.circuit).value(figure.inputs) ? 1 : 0`. A circuit that shows an output its gates do not give is refused, on the worksheet and on the key with the answer written in. A circuit has up to 8 inputs and 5 gates in a row, and none for if-then.

No gate symbols or wiring.

**After the attempt to disprove it:** A circuit can be drawn, but only as custom gate things plus hand-wired scene lines. Pin positions must be worked out from the thing's internal coordinates (size/22), and the check reads \`given\`, not the drawing, so a wrongly wired picture still passes. The kit has no gate symbols and no circuit picture tied to the check. Note: MA.912.LT.4.4 names the operations (XOR, NOR, AND, OR, NOT), not circuit diagrams.

**Example:** p=1, q=0 through AND then NOR: 0.

**The run:** "'gate' is not a thing the kit draws".

**Today:** Custom things plus scene lines.

**Benchmarks:** MA.912.LT.4.4

### A07, A21. Staggered number layouts: number pyramids, Pascal's triangle, addition triangles

*Holds in part · occasional · 1-5 and high school · found by: critic, other curricula*

**Since the audit (2026-12-08):** fixed. `number_pyramid = [["?"], ["", ""], [3, 5, 4]]` is a new picture: rows of bricks from the top down, each set half a brick in from the row under it, 2 to 6 rows. `bricks(figure.number_pyramid)` is a new fact that works out every brick from the ones given, wherever they stand, and refuses bricks that leave more than one pyramid or that none has; the example's check is `bricks(figure.number_pyramid)[0][0]`, 17. On the key `solved = true` writes every brick in, so none is typed by hand; a brick that holds the answer (`"{}"`) is read as the answer; and bricks a key does type in are held to the pyramid: 9 and 8 where 8 and 9 belong is refused. `pascal = 6` draws six rows of Pascal's triangle, up to 13, with numbers left out by `blank = [[5, 2]]` or tinted by `highlight`, and a check reads one with `choose(5, 2)`.

No picture stacks numbers in offset bricks. A table with blank cells is the only stand-in, and it is capped at 6 rows by 10 cells. The key's bricks are typed by hand.

**After the attempt to disprove it:** There is no number-pyramid or Pascal picture, but a hand scene of rectangles and labels draws both, and a check can read the bottom row from the figure while the key draws the asked brick with '{}'. Missing: the layout is placed by hand, the 40-part cap limits size (pyramid at most 5 rows with bricks), and the key's intermediate bricks are typed by hand and unchecked.

**Example:** A number pyramid has 3, 5, 4 on the bottom row, and each brick is the sum of the two under it. What is the top? Answer: 17.

**The run:** Pascal's triangle rows 0-5 as an 11-cell staggered table gives 'table is 2 to 6 rows of 2 to 10 cells'. A 3-row pyramid as a table built, but drew a ruled grid with a shaded first column (screenshot). The key's typed middle bricks 8 and 9 raised no look.

**Today:** A small table with blank cells. Middle bricks are typed on the key and unchecked (G164).

**Benchmarks:** MA.912.AR.1.10, MA.912.DP.4.9, MA.3.AR.1.2

**Also reported as A21:** No picture stacks numbers in staggered rows. table needs 2-6 rows of 2-10 cells, so a brick pyramid or Pascal's triangle can only be a rectangle with blank cells, and its cells reach the check as text.

## 8e. Pictures: number and measurement models for the younger grades

The young sheets drew a good deal. These were the models, tools and limits they stopped at.

**Now:** all 21 rows are closed, on 2026-12-08. Number lines take times, units, `upright`, `blank`, `double` and 12 points with names that never collide; clocks are digital or tell a.m. from p.m.; coins have no value on them with `values = false` and come in three moneys; rulers print at their true size and lay a real thing along them; `span`, `fraction_wall`, `area_model`, `thermometer`, `beaker`, `dial`, `balance`, `calendar`, `dice`, `domino`, `fingers`, `beads`, `cube_train`, `trace` and `growing` are new pictures; and `weekday` and a time's `.as` are new facts. Each row says what changed.

### G98. Measuring length: nothing life-size, units laid end to end placed by hand

*Holds in part · most sheets on the topic · PK-2 · found by: pre-K to grade 2*

**Since the audit (2026-12-08):** fixed. `ruler = 6, marks = "1/8", life_size = "in"` prints the ruler at its true size, an inch to the inch, and `life_size = "cm"` in centimetres: the drawing's width is set from the real length and a young sheet does not enlarge it, so a student can lay a real thing on it or check it with a real ruler (up to 6 in or 15 cm, printed at 100%). `as = "crayon"` lays a thing by name along the ruler's edge as long as `measure` says, so the picture of a real thing is tied to its length; a thing that is long and thin stays thin. `span = 5, of = "crayon", with = "cube"` is a new picture: a thing so many units long, and that many units under it, touching, from one end to the other, so the count is the length and a check reads `figure.span`. A crayon and a paper clip are new things to draw, to measure and to measure with.

Rulers and objects are not to scale; N cubes under an object are a hand scene not tied to its length.

**After the attempt to disprove it:** Nothing prints life-size. A 6-inch ruler prints 3.42 in wide, and 6.156 in on a young sheet (zoom 1.8). A scene unit is 0.45 in, but this is undocumented and gets zoomed, so a picture is never sized to measure with a real ruler. Units laid end to end: the strip picture draws equal units end to end on the same scale as a bar, straight from numbers, and the check counts them. That only works with bars, though. A picture of a real object (a pencil thing) cannot be tied to N units. In a hand scene, a long=5 bar over 4 gapped units still checks.

**Example:** Measure the pencil with your ruler: 5 inches.

**The run:** ruler = 6, unit = "in" prints 3.42 in wide (6.156 in on a young sheet). Bar over 4 gapped units: ok.

**Today:** Hand scene plus real objects.

**Benchmarks:** V.F.1, MA.K.M.1.3, MA.1.M.1.1, MA.2.M.1.1

### G99. Coins drawn with their value written on them, US coins only

*Holds in part · most sheets on the topic · 1-2 · found by: pre-K to grade 2, grades 3 to 5*

**Since the audit (2026-12-08):** fixed. Coins are drawn in proportion to the real ones and in their metal: a penny in copper, a dollar coin in gold, a dime and a quarter with milled edges. `values = false` leaves the value off each coin, so naming a coin by its look is the task and nothing gives it away. The half dollar and the dollar coin are coins, and `currency = "euro"` or `"pound"` takes that money's coins, from 1c to €2 and 1p to £2, with the seven sides of a 20p and a 50p and the two metals of a €1 and a £1, and its notes. `coin("50c")` and `coin("£2")` are what each is worth, so a check adds up any picture of coins.

Each coin is a disc labelled 5¢, so identifying coins by look gives the answer away; no half-dollar, dollar coin or other countries.

**After the attempt to disprove it:** The built-in money picture works as claimed. Each coin is a disc with its value written on it (1¢, 10¢, 5¢). Only penny, nickel, dime and quarter are allowed, so a half dollar, a dollar coin or a pound is refused. But coins that show no value can be drawn as the pack's own things (the guide's "A thing of your own"), at their true relative sizes and in any currency. These can be pick or match items, and the check reads which item is which from the picture, so naming a coin by its look is checked. What still holds: a coin of the pack's own cannot go in money. Adding up a set of coins needs a name-to-value table with known() in the check, and so does the built-in money picture. The coin artwork is the assistant's own drawing.

**Example:** Circle the dime: 2.

**The run:** Discs labelled '5¢', '10¢', '1¢'. money \["pound"\] or \["half dollar"\]: refused.

**Today:** Custom coin things, unchecked.

**Benchmarks:** MA.1.M.2.2, MA.1.M.2.3, MA.2.M.2.2

### G106. Vertical number lines

*Confirmed · common · PK-7 · found by: pre-K to grade 2, grades 3 to 5, grades 6 and 7, pictures*

**Since the audit (2026-12-08):** fixed. `upright = true` stands a number line on end, its numbers going up the page at its left and its points, hops and names at its right, as a thermometer or sea level is read; shade runs along it.

A number line cannot stand upright (thermometer, sea level).

**Example:** Sea level 0, diver at -12: plot on a vertical line.

**The run:** vertical = true: 'a line picture takes line, step, labels, points, hops and shade only'.

**Today:** Plane \[\[0,1\],\[-10,10\]\] with a stray x-axis.

**Benchmarks:** MA.6.NSO.1.2, MA.6.NSO.1.1, MA.3.M.1.2, V.F.2

### G104. Time pictures beyond a 12-hour analog face (digital, 24-hour, a.m./p.m., time number line, time as a choice)

*Holds in part · common · 1-4 · found by: pre-K to grade 2, grades 3 to 5, pictures*

**Since the audit (2026-12-08):** fixed. A clock takes `"7:15 p.m."`, written under the face, and `"15:40"`, a 24-hour time, whose hands stand where they would for 3:40; `as = "digital"` shows the time on a display, with a.m. or p.m. beside it, and `""` is an empty one to write in. A number line runs from one time to another, `line = ["9:45", "11:20"]`, counting in minutes, a tick every 5 unless `step` says, and writes each tick as a time; a line through noon runs on past 12 on a 12-hour clock, and a line whose end is 0, past 12 or written with a leading 0 is a 24-hour one. Points, hops and shade take times. A clock is a thing to pick or to match, and so is a time written out, `{ label = "3:00" }`. `Time("7:15 p.m.").as("24")` writes 19:15, and `.as("12")` the other way.

No digital clock; clock takes 'h:mm' only; a time cannot be a pick or match item; a number line cannot be labelled with times.

**After the attempt to disprove it:** The clock picture shows only a 12-hour analog face in h:mm, with no a.m./p.m. and no 24-hour time. There is no built-in digital clock. A bare time string cannot be a pick or match item, and number-line ends must be numbers. But a clock picture can be a pick or match item. A digital clock can be drawn as a small scene (a box with a time label), and that scene can be a match item. So "match the clock to 6:30" checks, and "2:35 p.m." can be read off a scene label. A time line can be a minutes line with times as point names (up to 6) and hops labelled in minutes. The check works out 95 minutes from the given times with known(60). What remains: the digital clock is drawn by hand, and the ticks of a time line are minutes rather than clock times.

**Example:** Match the clock to 6:30. Show 9:45 to 11:20 on a time line: 95 minutes.

**The run:** match \[..., "3:00"\]: "'3:00' is not a thing". clock = "3:47 p.m." and "14:35": refused. line = \["9:45", "11:20"\]: 'an end of the line is a number'.

**Today:** Scene labels; minutes-after-start line.

**Benchmarks:** MA.1.M.2.1, MA.2.M.2.1, MA.3.M.2.1, MA.3.M.2.2, MA.4.M.2.1

### G105. Measuring tools other than ruler, clock and protractor (thermometer, beaker, scale, balance, hanger)

*Holds in part · common · PK-7 · found by: pre-K to grade 2, grades 3 to 5, pictures*

**Since the audit (2026-12-08):** fixed. `thermometer`, `beaker` (a measuring jug) and `dial` are new pictures of a tool that is read: each has a `scale` from one number to another, a number every `step` and smaller marks cutting each step into `marks` parts, its reading drawn as the liquid's height or the needle's place, and `""` for one with no reading to draw. `as = "scale"` makes the dial a weighing scale with a pan on top. `balance` is a new picture of two pans, what lies in each (things by name, or weights with words on them, "x" or "5 kg") and the side that goes down, `tilt`. A check reads the reading, `figure.thermometer`, and the tilt.

No kind for these; a balance is hand lines with a hand tilt.

**After the attempt to disprove it:** There is no kind for a thermometer, a beaker or measuring jug, or a dial scale. These can only be hand scenes whose check turns coordinates back into a reading. A balance comparison and a hanger equation can be drawn as short scenes whose check reads the tilt or counts the things, so those two are covered.

**Example:** Read the thermometer: 23 °C. Circle the heavier thing: the apple.

**The run:** thermometer, beaker, scale\_dial: 'a figure names one picture to draw'. Scene balance validates.

**Today:** Hand scene or custom things.

**Benchmarks:** V.F.2, MA.K.M.1.2, MA.3.M.1.1, MA.3.M.1.2, MA.4.M.1.1, MA.6.AR.2.2

### G107. Double number lines and number lines labelled with money

*Holds in part · common · 2-7 · found by: grades 6 and 7, pictures*

**Since the audit (2026-12-08):** fixed. `double = [0, 5]` draws a second scale under the line along the same ticks, with `double_labels` (a list, or "all"), `double_blank` for its boxes, `double_unit` and `names` for the two scales at the left. `unit = "$"` writes every number as money and `"%"`, `"°C"` or another short unit after each number.

One line per picture, no line inside a scene, ticks plain numbers only.

**After the attempt to disprove it:** A second, separately scaled line and money signs on tick labels cannot be drawn. A double number line or a money line with up to 6 upper values can be drawn as one line with named points above it, and the key fills the asked point from "{}". What remains is cosmetic and size limits: a dot at each value, no row names, typed upper labels.

**Example:** 3 cups for 12 eggs: cups for 20 eggs? 5.

**The run:** double line refused; line\_money: "not '$0'". Hand scene of 18 parts validates.

**Today:** Two-row strip or ratio table.

**Benchmarks:** MA.6.AR.3.2, MA.6.AR.3.5, MA.7.AR.3.2, MA.2.M.2.2

### G118. Equal parts in other arrangements and unequal parts as non-examples

*Holds in part · common · 1-3 · found by: pre-K to grade 2, grades 3 to 5, pictures*

**Since the audit (2026-12-08):** fixed. `shaded` takes `as = "grid"`, rows and columns, with `across` for how many columns (fourths as 2 by 2, or 12 parts as 4 by 3), and a shape of equal sides, `"triangle"`, `"square"`, `"pentagon"`, `"hexagon"` or `"octagon"`, cut from its middle to its corners and the middles of its sides, so a square in halves is cut corner to corner. `unequal = true` cuts any of them into parts that are not equal, a non-example a check reads from `figure.unequal`.

shaded draws equal strips or slices up to 24 parts; 2×2 grids, diagonal halves, parts of other shapes and unequal cuts need hand scenes and hand geometry.

**After the attempt to disprove it:** Equal parts in other arrangements, and unequal non-examples, can be drawn with plain scene polygons and simple coordinates, and the check can work out from the picture which ones are equal. What holds: no kind cuts a shape into equal parts in another arrangement from a fraction. Each piece is a hand-placed polygon, and the check carries a shoelace area routine the math engine could own. Curved unequal parts (a circle cut unequally) need polygons of up to 12 corners or a hand-drawn custom thing. shaded stops at 24 parts.

**Example:** Fourths of a rectangle two ways: strips or a 2×2 grid.

**The run:** as = "grid": 'as is bar or circle'. shaded 1/25: 'at most 24 parts'.

**Today:** Scene polygons with fills.

**Benchmarks:** MA.1.FR.1.1, MA.2.FR.1.1, MA.2.FR.1.2, MA.3.FR.1.1

### G119. Hundredths grids (10 × 10) for decimals and percents

*Holds in part · common · 4-7 · found by: grades 3 to 5, grades 6 and 7, pictures*

**Since the audit (2026-12-08):** fixed. `shaded = "0.37"` and `shaded = "37%"` are hundredths, 37 of 100 small squares on a grid, filled a column of ten at a time, and `"0.7"` is tenths; a decimal past 1 runs on into a second grid. A grid takes up to 100 parts. `F(figure.shaded)` is the amount, whichever way it is written.

shaded allows 24 parts; objects 20; only a number\_chart trick with 100 typed missing numbers fakes a grid.

**After the attempt to disprove it:** The number-chart trick is not the only route: a scene of one polygon and 22 lines draws a true square hundredths grid, and the check can read the shaded amount from it. What holds: no kind takes 37/100 or 0.37 and draws the grid. Every route needs a long hand-written figure: 137 typed numbers with non-square cells, or 23 scene items plus a shoelace routine in the check. Also, a percent answer written "37%" is refused with a note that reads as if the two values match.

**Example:** Shade 0.37: 37 of 100 squares.

**The run:** "43/100": 'at most 24 parts'. number\_chart missing 1-100, shade 1-37: validates.

**Today:** number\_chart trick.

**Benchmarks:** MA.4.FR.1.1, MA.4.FR.1.2, MA.4.NSO.1.5, MA.6.NSO.3.5, MA.7.NSO.1.2

### G120. Area models (partial products, fraction × fraction, binomials, lattice)

*Holds in part · common · 3-12 · found by: grades 3 to 5, pictures*

**Since the audit (2026-12-08):** fixed. `area_model = [23, 14]` is a new picture: the math engine takes each side apart, a whole number and a decimal by their places, a mixed number into its whole and its fraction, an expression into its terms, or a list of parts as given, and draws a column and a row for each part with every product in its cell, worked out by the math engine; the worksheet leaves the cells empty unless `products = true`, and the key shows them, so no partial product is typed by hand. Two fractions, `["2/3", "1/4"]`, are a square cut both ways, one shaded and one hatched, and the key rings the part they share. `as = "lattice"` is the lattice of two whole numbers, with each cell's tens over its ones on the key and the product down the left and along the bottom. Up to 4 parts a side.

shape takes 4 dashed lines and no inner labels or shading; shaded cuts one way; hand scenes with typed partial products.

**After the attempt to disprove it:** Area models can be drawn: with shape for whole-number models with part labels (two dividers), or with a scene for inner labels and fills in several colours, not one. A check can also verify partial products shown on the worksheet. What holds: there is no area-model kind, and inner cells and labels are placed by hand. The key cannot fill the cells with checked partial products: "{}" carries only the one answer, so partial products typed into a key picture are never checked, and a wrong one passes. Lattice multiplication also needs hand-placed lines and digits.

**Example:** 23 × 14 by area model: 322.

**The run:** 5 dashed: 'up to 4 lines'. 2/3 × 1/4 needed 12 hand polygons, one fill colour.

**Today:** Hand scene, unchecked.

**Benchmarks:** MA.3.AR.1.1, MA.4.NSO.2.2, MA.5.NSO.2.2, MA.5.FR.2.2, MA.912.AR.1.3

### G124. Tracing numerals and shapes

*Holds in part · common · PK-K · found by: pre-K to grade 2, pictures*

**Since the audit (2026-12-08):** fixed. `trace = 3` is a new picture: a numeral in dots to go over with a pencil, a dot where the pencil starts, on a line to write on, `times` over (up to 8). Each digit is one stroke drawn the way it is written. Any other character, `trace = "A"`, is its outline in dots. A young sheet adds no box to write in, since the child writes on the picture.

No dotted numeral or shape to trace.

**After the attempt to disprove it:** Tracing shapes is covered: scene circle or polygon with as = "dashed" on an open problem. The gap that holds is tracing numerals and letters. The kit has no traceable numeral, and a scene label or card prints only solid type. Each digit has to be hand-drawn as an SVG path in a custom thing with the 'dashed' paint. Relevant: PK V.A.7, MA.K.NSO.1.1.

**Example:** Trace the 3s.

**The run:** trace = 3: 'a figure names one picture'.

**Today:** Custom dashed-path things per numeral.

**Benchmarks:** V.A.7, MA.K.NSO.1.1, MA.K.GR.1.1

### G140. Number-line labels collide for nearby points

*Confirmed · occasional · 7-8 · found by: grade 8 and high-school number*

**Since the audit (2026-12-08):** fixed. Names over dots that would run into one another are set out in a row over the middle of their dots, a little higher, with a thin line from each name to its dot; a cluster that then reaches its neighbour joins it. Where every tick has a number, the line is as long as its numbers need, and on a line too short for them they thin out to every second, fifth or tenth tick, with the two ends kept.

Names do not stagger; π, √10 and 2√2 overlap.

**Example:** Order 2√2, π, √10.

**The run:** Rendered '2√2√π10'.

**Today:** Zoom the line.

**Benchmarks:** MA.8.NSO.1.1, MA.8.NSO.1.2

### A20. Fraction walls: more than four fraction bars on one picture

*Holds in part · occasional · 3-4 · found by: critic, by task*

**Since the audit (2026-12-08):** fixed. `fraction_wall = [1, 2, 3, 4, 6, 8, 12]` is a new picture: one whole in each row, every row the same length, cut into that many equal parts, each with its name in it (or only the first with `labels = "first"`, or none). `shade = ["1/6", "3/8"]` shades so many parts of a row. Up to 12 rows of up to 16 parts.

shaded takes one fraction or a list of up to four. A fraction wall (one whole, then halves, thirds and so on to twelfths), or five or more fractions compared on wholes of one size, is refused. No label goes inside a part.

**After the attempt to disprove it:** No picture kind is a fraction wall. Labels inside every part come only from strip, which allows three rows. A scene of shaded pieces draws a clean wall of up to about 9-10 rows, with one label per row. A wall to twelfths, or a labelled part in every piece of a tall wall, cannot be drawn cleanly.

**Example:** Use the fraction wall (halves to eighths): which is greater, 1/6 or 1/8? Answer: 1/6.

**The run:** figure = { shaded = \["1/1","1/2","1/3","1/4","1/5","1/6"\] } gives "PACK NOT READY ... shaded is a fraction of equal parts ... or a list of up to four." The same happens with 12 bars.

**Today:** A scene holding several shaded = "0/d" pieces placed by hand at \[x, y\] validates and draws (wall-scene.toml, 8 bars). Spacing and widths are set by hand and nothing checks that they line up. Parts carry no labels.

**Benchmarks:** MA.3.FR.1.1, MA.3.FR.2.1, MA.3.FR.2.2, MA.4.FR.1.3, MA.4.FR.1.4

### G139. Number lines with more than 6 points

*Holds in part · occasional · 6-7 · found by: grades 6 and 7, pictures*

**Since the audit (2026-12-08):** fixed. A number line takes up to 12 points.

Ordering 7+ rationals on one line is refused.

**After the attempt to disprove it:** Dots, named or not, are capped at 6 per number line. Seven or more values can still go on one line as unnamed X marks with \`line\_plot\`, up to 40 values. Every value must sit on a tick, the scale allows at most 24 ticks, and every tick is numbered. So named points, values between ticks (such as 0.6 on a quarter scale) and finer scales cannot be shown.

**Example:** Plot -2, -1 1/2, -3/4, 0, 0.5, 1 1/4, 2, 2.5.

**The run:** 'points is up to 6 dots on the line'.

**Today:** Split across problems.

**Benchmarks:** MA.6.NSO.1.1, MA.6.NSO.1.2, MA.6.NSO.1.3

### G143. Calendars

*Holds in part · occasional · K-2 · found by: pre-K to grade 2, pictures*

**Since the audit (2026-12-08):** fixed. `calendar = "2027-03"` is a new picture: the math engine works out the day of the week of the month's first day and sets the weeks out, six rows where a month needs them, with the month and the days named in the sheet's language; `marked` rings days, `start = "monday"` begins the week on Monday, and `calendar = [30, "wednesday"]` is any month of so many days. `weekday(figure.calendar, 12)` is a new fact that gives the day of the week of a day of it, and `weekday("2027-03-12")` of a date.

A month needs 7 rows; weekday lookup is hand code and cells reach the check as text.

**After the attempt to disprove it:** Only months that need 6 week rows are refused (about a quarter of months), because a header plus 6 rows is 7 rows and the table allows 6. A 5-week month with a weekday header draws, and the weekday lookup is a one-line check with no 'look' warning. Cells arrive as strings, so a lookup must compare with String(given.date); comparing with the number fails visibly instead of passing wrong.

**Example:** What day is the 12th? Tuesday.

**The run:** 7 rows: 'table is 2 to 6 rows'. indexOf(given.date) finds nothing.

**Today:** 5-week months, String() on lookups.

### G147. An empty group (zero objects)

*Holds in part · occasional · K · found by: pre-K to grade 2*

**Since the audit (2026-12-08):** fixed. `objects` takes 0, alone or in a list: every group then lies on a plate, and the empty group is an empty plate.

objects runs 1-20.

**After the attempt to disprove it:** Only the objects picture cannot hold zero. So two groups of loose things where one is empty (objects = \[n, 0\], as for MA.K.NSO.1.4 'from 0 to 20') needs a small hand scene. An empty group itself can be drawn: an empty plate as a scene circle with nothing in it, inside a pick, counted by the check; or ten\_frame, five\_frame or card = 0.

**Example:** Fewer apples: the empty plate.

**The run:** 'objects is a whole number from 1 to 20'.

**Today:** five\_frame = 0.

**Benchmarks:** MA.K.NSO.1.1, MA.K.NSO.1.4

### G148. Number sequences other than counting up by ones (counting back, numeral patterns)

*Holds in part · occasional · PK-2 · found by: pre-K to grade 2*

**Since the audit (2026-12-08):** fixed. A `path` takes `from` and `step`: it counts on or back from any number, by ones, fives or any whole step, and on a key the numbers left `missing` are written in, so a sequence with two blanks has a right key. A young sheet adds no box to write in where the child writes on the path or on a number line's boxes. A `pattern` can be numbers, written as numerals, with "?" for those to write.

path from 1 only, number\_chart upward only, pattern takes things only.

**After the attempt to disprove it:** Counting back, skip counting and numeral patterns can be drawn and worked out as a strip of equal boxes. The gap is narrower: (1) on a young sheet, a sequence with two or more blanks can't get a correct key picture. "{}" puts the whole answer in every blank, and numbers typed by hand into key\_figure pass unchecked. (2) The young sheet also adds a one-numeral write box to such a problem. (3) number\_chart, path and pattern themselves count up only, or take things only.

**Example:** 20, 19, 18, \_\_, \_\_: 17, 16.

**The run:** number\_chart = \[20, 11\]: refused. pattern \["1",...\]: "'1' is not a thing".

**Today:** Number line with labels left out.

**Benchmarks:** MA.K.NSO.2.1, MA.1.NSO.1.1, V.C.1

### G149. Dot dice, dominoes, fingers, bead strings, cube trains

*Holds in part · occasional · PK-1 · found by: pre-K to grade 2*

**Since the audit (2026-12-08):** fixed. `dice`, `domino`, `fingers`, `beads` and `cube_train` are new pictures, each drawn from its numbers, so a check counts the dots, fingers, beads and cubes from the figure: dice of 1 to 6, dominoes of 0 to 9 a half, fingers 0 to 10 on one or two hands, a string of beads that changes colour every five, and cubes snapped together in a colour for each group, or standing as a tower. Dots print solid.

No kinds; hand scenes with dots that print hollow.

**After the attempt to disprove it:** There are no built-in kinds for die faces, dominoes, fingers, bead strings or cube trains. Each is a hand scene (or custom things for fingers, with nothing tying the drawn fingers to a number). But 'dots print hollow' is not unavoidable. A one-part custom pip thing prints solid dots, custom beads keep their colour, and cube things make a train, all counted from the figure. The hollow printing is a wider CSS bug: scene circles with fill, scene dots, ten-frame counters and circle/square things all print as hollow outlines.

**Example:** Dots on the die: 5.

**The run:** Scene square plus 5 dots: confirmed; dots render hollow.

**Today:** Hand scenes or custom things.

**Benchmarks:** V.A.1, MA.K.NSO.1.1, MA.K.NSO.2.2

### G150. Open figures and curved-sided shapes to sort

*Holds in part · occasional · PK-2 · found by: pre-K to grade 2*

**Since the audit (2026-12-08):** fixed. A `shape` takes `open = true`, its last corner not joined back to its first, and `curved = true`, its sides curves through its corners; together they make an open curve. A check reads `figure.open` and `figure.curved` to sort them.

shape is always closed and straight; others are hand scene lines and arcs.

**After the attempt to disprove it:** shape is closed and straight only, and there is no kind for open figures. Closed or open and curved or straight figures can still be drawn and sorted with small scenes in a pick: polygon or circle for closed; an arc without rays for an open curve; an arc with rays for a closed curved-and-straight shape, such as a semicircle. The check reads closure from the item kinds in one line. Only an open figure made of straight lines needs the check to carry its own endpoint test, or else it trusts the drawing.

**Example:** Circle the closed shape: 1.

**The run:** pick of two 3-line scenes with hand closure check: confirmed.

**Today:** Hand scenes in pick.

**Benchmarks:** MA.1.GR.1.1, MA.2.GR.1.2, V.D.1

### G151. Young pictures that cannot be choices or matched (number lines, rulers, pyramids, boxes, words)

*Holds in part · occasional · PK-2 · found by: pre-K to grade 2*

**Since the audit (2026-12-08):** fixed. Something written is a thing to pick or to match, `{ label = "three" }`, up to 16 characters, and so is a box, `{ box = [4, 3, 2] }`. Number lines, rulers, pyramids and every other picture already stood among things to pick or to match, drawn small enough for two side by side.

pick and match take only objects, frames, cards, blocks, tally, clock, money, shaded, shape and scene.

**After the attempt to disprove it:** pick and match items can't be number lines, rulers, solid pictures, boxes, strips or charts. Words work through one-label scenes, and pyramids or boxes through custom things (cube, cone, cylinder and sphere are built in). So what remains is number lines (only as about 24-item hand scenes with a nearly invisible dot) and rulers or measured bars as choices.

**Example:** Circle the number line with a dot on 7.

**The run:** pick of lines or rulers: 'a thing to pick or to match is ...'. match \[{label="three"}\]: refused.

**Today:** Scene labels; separate problems.

**Benchmarks:** MA.K.GR.1.1, MA.K.NSO.2.3, MA.1.NSO.1.2, V.A.7

### G152. Growing patterns of tiles

*Holds in part · occasional · 3-5 · found by: grades 3 to 5*

**Since the audit (2026-12-08):** fixed. `growing = [[1], [1, 3, 1], [1, 1, 5, 1, 1], "?"]` is a new picture: each figure of a pattern that grows is its columns of square tiles, standing on one line or, with `align = "middle"`, about its middle, its number under it, and "?" for room to draw the next. The numbers draw the tiles, so a check reads how many tiles each figure has, `sum(figure.growing[2])`, and works the next out from them.

Each tile is a hand scene polygon (≤ 40); nothing ties it to the rule.

**After the attempt to disprove it:** There is no growing-pattern kind, and every figure's tiles are placed by hand. But tile counts can be tied to the drawing: grid shapes in a scene (area by a one-line shoelace in the check) or objects in a scene (rows, arrays, staircases), and the check works out the next term from them. Limits remain: a shape has at most 12 corners and must be connected; objects tiles have gaps and print hollow; nothing checks that the later figures follow the same rule unless the check tests every difference.

**Example:** 1 tile, adding 4 each figure: figure 4 has 13.

**The run:** 6 hand polygons: valid, unchecked.

**Today:** Hand scene or objects arrays.

**Benchmarks:** MA.3.AR.3.3, MA.4.AR.3.2, MA.5.AR.3.1

### G153. Other picture caps (ten frames 20, tally 30, coins 12, rulers 20 units without 1/16, strips 3 rows, scenes 40 parts)

*Holds in part · occasional · K-8 · found by: pictures*

**Since the audit (2026-12-08):** fixed. A tally reaches 60 and a tally chart's row 60; a strip has up to 6 rows; a scene up to 80 parts; a ruler up to 30 units and 320 marks, with sixteenths. Ten frames, coins and tallies past these were already drawn several to a scene.

Fixed caps below what ordinary problems need.

**After the attempt to disprove it:** These caps really do stop ordinary problems: no 1/16-inch marks at all; a ruler can be at most 20 units, so there is no 30 cm ruler; a millimetre ruler can be at most 16 cm (the 160-mark cap); a tally CHART row can hold at most 30; a strip (tape diagram) can have at most 3 rows, and no other picture can stack more; a scene can have at most 40 parts. Not real gaps: more than 12 coins, more than 20 counters in ten frames, and a single tally count over 30. A scene can hold several money, ten\_frame or tally pictures, so each of these draws from numbers and checks clean.

**Example:** Measure to the nearest 1/16 inch.

**The run:** ten\_frame\_21, tally\_31, money\_13, ruler\_21, ruler\_16, strip\_4rows: refused.

**Today:** Split or use smaller numbers.

**Benchmarks:** MA.2.M.1.1, MA.2.M.2.2, MA.3.DP.1.1

## 8f. Pictures that print wrong

Faults in what is drawn today.

### G171, L01. Fills are dropped: coloured circles, squares, ovals, hearts, two-colour counters, bond circles, dots and scene circles print unfilled

*Confirmed · most sheets on the topic · PK-12 · found by: pre-K to grade 2, high-school finance, logic and discrete*

**Fixed on 2026-12-05, after the audit.** The rule that leaves a shape unfilled no longer outranks the rules that fill one by its class, so every such shape prints filled. A browser test measures the fill of each kind.

In web/figures.js (line 1545) '.figure path:not(\[fill\]), rect:not(\[fill\]), circle:not(\[fill\]), ellipse:not(\[fill\]) { fill: none }' outranks .thing, .counter, .bond, .dot and .filled; colours vanish and bond links cross numerals.

**After the attempt to disprove it:** The fill rule drops fills far more widely than the listed things. Measured in Chrome, every circle, rect, ellipse or path that has no fill attribute and only a one-class fill rule renders unfilled. Beyond the listed cases (coloured circle/square/oval/heart things, counters, bonds, dots, scene circles), this also hits: spinner sectors (red/blue/yellow lost, so 'chance of red' problems cannot be read); circle\_graph sectors (colours lost); bar\_graph columns; pictograph circles; point dots on number lines and coordinate planes (hollow); the CLOSED endpoint of an inequality on a number line (circle.end =\> none, so '-1 \< x \<= 3' shows two hollow endpoints, with the heavy line running through the 'closed' one); blocks; dime/quarter coins; bills; ruler; clock face and pin; solid bodies and center dots; protractor body; ten-frame cells. Still filled: polygons, part-drawn things (.m/.l/.h), elements with two classes (.counter.second, .part.on, .cell.on, .end.open, .coin.copper) and custom parts with a hex fill attribute.

**Example:** red, blue, red, blue, ?: red circle; four identical outlines.

**The run:** ten\_frame \[7, 5\]: 12 identical rings. Scene circle fill blue: white in Chrome. Die dots hollow. All checks ok.

**Today:** Colour only polygons and part-drawn things.

**Benchmarks:** V.C.1, V.D.1, MA.K.GR.1.2, MA.K.NSO.3.1, MA.1.NSO.2.2, MA.912.LT.5.5

**Also reported as L01:** The CSS rule named in G171 also beats .end, .point and .sector. A closed endpoint on a number-line inequality prints as hollow as an open one. Number-line and plane points print as rings, colour spinner parts and circle-graph slices print blank, and the bars of a single-series bar graph print as outlines. The covered list counts these pictures as working, and G80's 'plane points are always filled' is the reverse of what prints.

### G182. Number lines labelled 'all' that reach 10,000 break the page

*Confirmed · common · 3-5 · found by: grades 3 to 5, pictures*

**Fixed on 2026-12-05, after the audit.** The line keeps each label's place as a number, so a label printed with a comma is never read back as one.

Labels get commas, are re-read as numbers and throw; validator, checker and build stay green while the worksheet and key do not render.

**Example:** Line 9,000 to 10,000 by hundreds: A is 9400.

**The run:** 'exact(...).toNumber is not a function'; build 'f2\_ok.html (342 KB)'.

**Today:** List the labels.

**Benchmarks:** MA.3.NSO.1.3, MA.4.NSO.1.3

### L05. Pictures that tell things apart only by colour are lost on a black-and-white copy

*Confirmed · common · PK-7 · found by: critic, last pass*

**Since the audit (2026-12-08):** fixed. Where a picture has two or more colours that a pack names, each colour carries a texture as well, drawn in fine ink over the colour: lines one way for red, dots for blue, lines across for green, upright lines for orange, crossed lines for purple, rings for pink and a grid for brown; yellow, gray, black and white differ in how light they are. It takes in the parts of a spinner, things by colour wherever they stand (to count, to pick, in a pattern, in a scene) and shapes and regions filled with a colour. On a grey copy each colour then reads apart, and on a colour copy the colour still shows under it. A colour a thing has of itself, an apple's red, is not textured, and nor is a picture of one colour. `in_colour = true`, a line at the top of a pack, leaves the textures off a sheet that is copied in colour. Bars of a graph and other pictures that tell series apart by tone are not in this row and are unchanged.

Spinner parts and objects named by colour carry no letter, pattern or label. The kit's red, blue, purple and brown are nearly the same grey, so on the usual school photocopier a colour question cannot be answered. This holds even once the G171 fill bug is fixed.

**After the attempt to disprove it:** Holds as stated. One workaround is accepted: a spinner or objects can pair each colour with a different shape, for example spinner = \["red circle", "blue star", "red circle", "green square"\]. The validator passes it and a check can read the colour word. The shapes then tell the parts apart on a grey copy, but the colour itself is still never labelled. Today circle and square things also print hollow because of the L01 rule (computed fill=none), and only the polygon 'blue star' fills.

**Example:** A spinner with parts red, blue, red, green: P(blue) = 1/4.

**The run:** Spinner SVG: sectors carry only the classes c-red, c-blue and c-green, with no \<text\>. Relative luminance: red \#E5484D 0.218, blue \#3F88E0 0.240, purple 0.190, brown 0.198 (0.44 to 0.49 at the kit's 55% tint).

**Today:** Use numbers or things on spinners and shapes for objects. This loses the colour context.

**Benchmarks:** MA.K.DP.1.1, MA.7.DP.2.3, MA.7.DP.2.2

## 9. The text, the picture and the check are not tied to one another

A check proves that some code gives the stated answer. Nothing compares what the code works out with what the text asks, what the picture shows, or what the second language says.

**Now:** ten of the eleven rows are closed, on 2026-12-07, and G170 is narrowed: no program can decide whether a check answers the question the words ask. What each fix does, and what it does not reach, is under its gap below.

### G164. Key pictures with several values, or answers shown by position or shape, are typed by hand and not compared with the answer

*Confirmed · most sheets on the topic · PK-12 · found by: pre-K to grade 2, grades 3 to 5, grades 6 and 7, grade 8 and high-school number, high-school algebra, high-school functions and trigonometry, high-school geometry, high-school data and probability, high-school finance, logic and discrete, high-school calculus, answer forms, pictures, wrong answers that pass*

Only a key\_figure differing from the sheet in one number is tied to the answer; checks cannot read key\_figure. Filled tables, bars, tallies, hops, coins, plotted points, graphed lines and curves, shaded rays, images of figures, box plots, histograms, symmetry lines and Riemann rectangles pass when wrong.

**After the attempt to disprove it:** Narrower than the evidence says: a key\_figure that differs from the sheet in exactly one plain number is linted. tally1 (one row, 0 to 7, answer 6) printed 'look: key\_figure has 7 where the worksheet's picture has 0...'. That lint misses a wrong number that happens to be stated in the problem: table1 typed 3 (a stated number) where 7 belongs and got ok. Not tied to the answer: keys with several values, non-number settings (ray direction, open or closed end), positions of points, lines and coins, and the shape of drawn marks. Neither '{}' nor '{kept.x}' can fill more than one value.

**Example:** Solve 2x \> 6 and graph it; key shades left from a closed dot at 3.

**The run:** tally key red 7 for 6: ok. key shade \[\[-4,'left','closed'\]\] for x \> -4: ok. key line through (0,4),(1,1) for y = 2x + 1: ok. box\_plot Q1 70 for 71: ok. Point \[2,5,"{}"\] labelled (1, 3): ok. Table cell 7 for 3: ok.

**Today:** Inspect every key picture by eye.

**Benchmarks:** MA.1.DP.1.1, MA.2.GR.1.3, MA.5.GR.4.1, MA.6.AR.1.2, MA.6.AR.3.3, MA.8.AR.3.4, MA.912.AR.2.6, MA.912.GR.2.4, MA.912.DP.3.1, MA.912.F.2.5, MA.912.FL.2.6, MA.912.C.3.2

**Since the audit (2026-12-07):** fixed where the answer has a shape the math engine can set beside a picture. What `key_figure` adds is compared with the answer the check gives, and a key that shows another is refused: a ray or a stretch shaded on a number line is the inequality, with its end, its direction and whether the end is open (the audit's closed dot at 3 going left for x > 3 prints `key_figure shades x ≤ 3, and the answer is x > 3`); a point plotted on a plane is the point, and each line drawn there passes through it; where the answer is several points, as the corners of a reflected triangle are, the points the key plots and the ends of the segments that join them are those; a line through two points and a curve from its numbers are the equation or the polynomial; a box plot is the five numbers of the list the problem gives, with its quartiles found either way a book finds them. A list answer written into the blanks of a table or another picture has to be in its order: 5, 3, 7 for 3, 5, 7 gets a `look` that names `{answer.1}`, `{answer.2}`. The rest of a key's picture is read as part 10 left it: every number it adds or changes is the answer, a kept value, a given or a stated number, or it gets a `look`. What is left: the ties are for a problem with one answer, not for the parts of a problem; a histogram's bars, a line of symmetry and Riemann rectangles are numbers read that way and not shapes compared; and a value the check kept still cannot be written where the key's picture takes a number, a bar's height or a point, which is G195. Until then such a number is typed, and the `look` of part 10 is what stands behind it.

### G166. A picture's numbers, labels and marks are not tied to the text, the givens, the check or the drawing

*Confirmed · most sheets on the topic · K-12 · found by: grades 3 to 5, grades 6 and 7, grade 8 and high-school number, high-school algebra, high-school geometry, high-school calculus, pictures, wrong answers that pass*

Side, angle, strip and probability labels are free text; drawn bars, curves and plot medians are typed separately; nothing compares them with the givens, the printed equation or the geometry (scale, right-angle marks, impossible triangles).

**Example:** Text 8 cm by 4 cm, picture labelled 6 cm and 4 cm: 32.

**The run:** label\_vs\_given: ok. Strip parts 12 + 18 under '35': ok. Parabola x^2 + 2x - 3 beside text x^2 - 2x - 3: ok. Arc 35° labelled 45°: ok. 3, 4, 10 triangle: ok. Right-angle mark on a non-right vertex: ok.

**Today:** Have the check read the figure, or proofread.

**Benchmarks:** MA.3.GR.2.3, MA.4.GR.1.3, MA.6.GR.2.2, MA.7.GR.1.5, MA.8.GR.1.1, MA.912.GR.1.3, MA.912.GR.6.2, MA.912.AR.3.7, MA.3.DP.1.2, MA.6.DP.1.3, MA.912.LT.5.5

**Since the audit (2026-12-07):** fixed, but for how true to scale a drawing is. A picture that shows numbers the words do not state, while the words state numbers the picture does not show, has to be read by a check (`figure`) or have one of its numbers used by one; otherwise it gets a `look` that names both sets, 6 in the picture and 8 in the words for the audit's rectangle. A label written from a given, `"{given.long} cm"`, cannot differ. A picture that shows every number of the words and more, as a ratio table does, is left alone. What a picture says of itself is checked and refused where it does not hold: the labels of a strip's parts add up to its total (12 + 18 under 35), three numbers on a triangle's sides can be a triangle's (3, 4, 10 cannot), and a right-angle mark in a scene stands where two sides meet at 90°. An angle labelled 45° and drawn at 35° gets a `look`, and so does a curve or a line drawn beside a graph the words print when it is a sign or a number away from it (x² + 2x − 3 beside a printed x² − 2x − 3). The corners of a shape drawn off a grid no longer count as numbers the problem states. Not compared: whether a side labelled 8 is drawn twice as long as one labelled 4, the heights of bars against words that describe them, and an angle label in a scene that also draws a polygon, where the arc cannot be told from the corner it marks.

### G167. Expressions and equations printed in the problem are not tied to the one the check uses

*Confirmed · most sheets on the topic · 6-12 · found by: grades 6 and 7, high-school finance, logic and discrete, high-school calculus, answer forms*

given holds plain numbers; P cannot read text; the LaTeX the student reads and the P(...) the check builds are typed separately, so a sign, term or operation slip passes. Logic formulas have no numbers to lint at all.

**Example:** Factor x^2 - 5x + 6; the check uses P(1, 5, 6): (x + 2)(x + 3) confirmed.

**The run:** 3(2x - 4) + 5x vs check 3(2x + 4) + 5x: CONFIRMED 11x + 12. P(given.e): 'Cannot make a number from 3(2x - 4) + 5x.' (p ∧ q) → p vs (p ∨ q) → p: CONFIRMED.

**Today:** Every coefficient a given (≤ 12) with sign handling.

**Benchmarks:** MA.6.AR.1.3, MA.7.AR.2.2, MA.912.AR.1.7, MA.912.AR.3.1, MA.912.C.2.4, MA.912.LT.4.5

**Since the audit (2026-12-07):** fixed. An expression can be a given: `e = "3(2x - 4) + 5x"` under `[problem.given]`, `\({given.e}\)` in the text and `P(given.e)` in the check, so the two cannot differ. `P` reads what a problem prints: a product with no sign, brackets, a power, a fraction, one polynomial over another, several letters. Inside math such a given is set as the expression it is, with its brackets as typed. A statement of logic is given the same way, `s = "(p and q) -> p"`, and read with `Logic(given.s)`. For a check that still types its own: an expression typed whole, `P("3(2x + 4) + 5x")`, is the answer written down and is refused, with the given named as the way out; one built from numbers, `P(1, 5, 6)`, is compared with the math the text prints, and where it is a sign or one number away from an expression printed there it gets a `look` (the audit's x² + 5x + 6 beside a printed x² − 5x + 6); a statement of logic typed in a check that is not the one printed gets a `look` too. Limits: only math inside `\( ... \)` is read; "near" means the same degree and letter with one coefficient or its sign changed, so an expression that differs in two places is taken for another expression built on the way; a given holds 40 characters and no backslash, so a long expression or one with `\frac` is still typed in both places.

### G170. A check that works out a different problem from its text

*Confirmed · most sheets on the topic · K-12 · found by: wrong answers that pass*

Any operation on the stated numbers confirms; nothing compares what is computed with what is asked; same for lesson-plan quick checks.

**Example:** 3 rows of 4 seats; check adds them: 7.

**The run:** 'return given.rows + given.seats;' answer 7: ok; key says every answer was worked out and matched.

**Today:** Truly independent cross\_check, not enforced.

**Since 2026-12-08:** fixed where the words name the operation. Where the words of a problem of two numbers name what to do with them, the check's answer is set beside their sum, difference, product and quotient, and an answer that comes from another operation than the one named is a `look` that names both and gives the right result. The words read are "3 rows of 4", "each" with "in all", "times as many", "how many more", "how much longer", "left", "shared equally", "in each", "teams of 4" with "how many teams", "how many times", and the area or the perimeter of a figure of two measures, in English and in Spanish; a plan's quick check is read the same way. The audit's example, `return given.rows + given.seats;` for 3 rows of 4 seats, is sent back: `The en words ask for a product ("3 rows of 4"), and the check's answer, 7, is the sum of 3 and 4. Their product is 12.` So is the guide's, a perimeter worked out where the words ask for the area of a rectangle 6 by 4. Read on 426 problems in the repo's packs, it reads an operation in 29 and sends none back, since their checks are right, and a right check of other phrasings ("if each box holds 6", "gives 3 to each friend", "$8 per hour") is left alone. What words alone cannot say is still the writer's: a problem of several steps, or one whose words name no operation. The second way of working, required on a challenge problem, stands behind those.

**Since the audit (2026-12-07):** narrowed, not closed. No program can decide whether a check answers the question the words ask: `return given.rows + given.seats;` reads every given, works its answer out and matches the stated 7. What this part and part 10 added catches the slips that leave a trace: a given the check never reads (G184), a picture it ignores or contradicts (G166), an expression typed apart from the printed one (G167), a unit that is not the one asked for (G186), a second language that states other numbers (G185), a second way that is the first again and a trap that gives the same answer (G169). A check that reads everything and does the wrong operation leaves none. The guide now says so under "Rules only you can keep": read the question, then read what the check returns. This is the line the kit draws on purpose: code gives the answer of the computation, and the writer chooses the computation.

### G162. Benchmarks, grade, level and form are not compared with the problems

*Confirmed · common · PK-12 · found by: wrong answers that pass*

A code need only exist; standard text prints as typed.

**Example:** Grade 3 seats problem citing MA.912.T.1.1.

**The run:** 'The pack is well formed', 'ok p1'.

**Today:** None.

**Since the audit (2026-12-07):** fixed for the grade. A pack or a lesson plan that states a grade has to cite at least one Florida benchmark of that grade: `grade = 3` with only `MA.912.T.1.1` is refused, with the grade of each benchmark named. Benchmarks of two grades may stand together, as a skill and the one it builds on do; pre-K and a pack with no grade are left alone. Whether a problem is the work its benchmark, its level or its form names is not something code can say, so `pack_file.py` prints each benchmark in short when the pack is well formed, to be read against the problems, and the guide lists it among the rules only the writer can keep.

### G181. Numbers in a number bond, table or strip label reach the check as text

*Confirmed · common · PK-8 · found by: pre-K to grade 2, pictures*

The validator turns cells, bond numbers and labels into strings; adding two joins digits, so the right total is refused and the joined digits are confirmed.

**After the attempt to disprove it:** The validator turns three things into text: bond numbers, table cells (including headers='top' tables) and strip part labels, even labels written as numbers. Strip part sizes, bar\_graph, circle\_graph, tally, objects, ten\_frame, line\_plot, box\_plot and number\_chart keep their numbers (checked with kinds.toml).

**Example:** Bond parts 5 and 3: 8.

**The run:** 'figure.bond\[1\] + figure.bond\[2\]': 'check gives 53'; answer "53": confirmed. Table cells: 'check gives 48'.

**Today:** Number() or F() on every read; undocumented.

**Benchmarks:** MA.K.NSO.3.1, MA.1.AR.1.2, MA.1.NSO.2.1, MA.2.DP.1.2, MA.5.AR.3.2, MA.6.AR.3.3

**Since the audit (2026-12-07):** fixed. A check is run twice where it reads its picture and the picture writes plain numbers as text: once as the pack has them, and once with those read as numbers. Where the two runs give different results the check is refused, and told why: `figure.bond[1] + figure.bond[2]` gives 53 with text and 8 with numbers, so it has to say which is meant, `Number(figure.bond[1])` or `F(figure.bond[1])`. The stated answer does not matter: 53 is refused as 8 is. A cell handed back as it is, a cell compared with text to find a row, and a blank looked for give one result either way and pass. The guide documents it.

### G184. A given or picture the check never reads

*Confirmed · common · 3-12 · found by: wrong answers that pass*

Givens must be printed but need not be used.

**Example:** 2 shirts at $20 with 8% tax: check ignores tax, $40.00.

**The run:** tax\_ignored CONFIRMED; figure\_ignored CONFIRMED.

**Today:** None.

**Benchmarks:** MA.6.AR.3.4, MA.7.AR.3.1

**Since the audit (2026-12-07):** fixed. A given that no `check` or `cross_check` reads, by its name, whole, through the picture it is printed in, or as its number written out, gets a `look`: the audit's tax that the check ignores prints `The problem gives tax, and no check reads it`. A number that is there to be left out, as in a problem that asks which number is not needed, is marked in the check, `extra(given.tax);`, and then nothing is said. A word the problem gives is not a number to work from. For a problem with parts, a given read by any part is read. A picture the check ignores is G166.

### G185. Second-language text is not compared with the first

*Confirmed · common · PK-12 · found by: wrong answers that pass*

Numbers, roles of givens, number words and units can differ; the lint pools both languages.

**Example:** en 24 apples among 6 children; es 6 manzanas entre 24 niños: 4.

**The run:** Spanish key prints the swapped text with 'Respuesta: 4'.

**Today:** None.

**Since the audit (2026-12-07):** fixed for what can be counted. Where a pack has two languages, the numbers each text states are compared: a number in digits in one has to be in the other, in digits or in words, and each prints the same givens. The same numbers in another order, 24 among 6 and 6 among 24, get a `look` that names givens as the cure. An amount keeps its unit: 7 cm in one and 7 m in the other gets a `look`, for a unit the math engine knows by its name in English or Spanish or by its sign. The unit of the answer is one unit in both (G186). A language that writes numbers another way is read its own way. Not compared: what the sentences mean, the roles of two numbers each language states in the same order, and unit names in a language other than English and Spanish.

### G186. Units are free text, never compared with the question

*Confirmed · common · 3-8 · found by: wrong answers that pass*

An area in cm, km when meters were asked, or no unit all pass.

**Example:** 7 cm by 4 cm area with unit 'cm': '28 cm'.

**The run:** glance '28 cm'; Spanish '250 km' under '¿Cuántos metros?'.

**Today:** None.

**Benchmarks:** MA.3.M.1.2, MA.4.M.1.2, MA.6.GR.2.2

**Since the audit (2026-12-07):** fixed for the units the math engine knows. Where the words ask "how many hours" or "in meters?" and the unit of the answer is another unit the math engine holds, it gets a `look`. Where they ask for an area or a volume and the unit is a length that is not square or cubic, it gets one too, with the unit to write: `cm²`. In two languages the unit has to be the same one in each, `meters` and `metros`. Not judged: a thing counted that is not a unit (`goals`), a missing unit, an abbreviation the math engine's table does not hold, and a question in a language other than English and Spanish.

### G189. The number in a 'color N things' direction is not tied to the picture

*Confirmed · common · PK-K · found by: pre-K to grade 2*

Count-out tasks require answer = figure.any; the N in the text is never compared.

**Example:** Color 3 apples (6 drawn): 3.

**The run:** Text 'Color 4 apples.' with any = 3: confirmed.

**Today:** given n and 'return given.n'.

**Benchmarks:** V.A.5, MA.K.NSO.1.2

**Since the audit (2026-12-07):** fixed. Where the picture says how many to mark, `any = 3`, and the check reads it, the words of each language have to say that number, in digits or in words: "Color 4 apples." with `any = 3` is refused, and names both numbers. Words that say no number leave the count to the picture.

### L04. A worksheet picture that shows the answer is not caught

*Confirmed · common · K-12 · found by: critic, last pass*

The guide says never let a picture give the answer away ('?' where asked). Nothing compares the sheet's figure with the answer, so a strip, shape, number line, table or bar that already shows the number asked passes. Neighbour of G166, which is about pictures disagreeing with the problem.

**After the attempt to disprove it:** Almost nothing compares the worksheet's picture with the answer. There are two narrow exceptions. A box of unknown height drawn full is refused ('a box of unknown height cannot be drawn full, which would show the answer'). A '{}' (the key's answer marker) in the worksheet figure is refused. A number written into a strip, line, table, bar or other picture that equals the answer passes.

**Example:** A class of 30 has 12 walkers; the rest ride the bus. How many ride? The strip is labelled 12 and 18. Answer 18.

**The run:** figure = { strip = \[{ parts = \[\[12, "12"\], \[18, "18"\]\], total = "30" }\] } with check given.total - given.part: the validator passes, check\_answers prints 'ok p1', exit 0.

**Today:** The assistant must write '?' by hand. Nothing checks it.

**Since the audit (2026-12-07):** fixed where the picture writes the answer. A worksheet picture that prints the answer as one of its numbers gets a `look` that asks for `"?"` there and `"{}"` on the key: the audit's strip labelled 12 and 18 under 30 prints `The worksheet's picture shows 18, and that is the answer`. Left alone: a picture with a `"?"` or a blank in it, a problem whose check only reads the value off the picture, as from a table or a graph, a number the words state as well, the answers 0, 1 and 2, and a worked example. Not read: a value a picture draws and does not write, such as how many counters are in a row, where the count is often what the problem gives.

### G174. Data sets cannot be givens, so the check retypes them and a slip passes

*Holds in part · common · 6-12 · found by: grades 6 and 7, high-school data and probability, high-school finance, logic and discrete*

**Fixed on 2026-12-05, after the audit.** A given can be a list of up to 60 values: `times = [9, 72, 105]`. The text prints it whole, the check reads the list, and each value counts as stated. The guide says so.

given holds ≤ 12 single values; data, weights or a preference schedule in the text are retyped in the check, and a dropped or doubled value raises no look.

**After the attempt to disprove it:** Data sets can be givens, as a quoted comma-separated string of at most 40 characters (12 givens at most). The check splits it, the text prints it, and the retyping slip cannot happen. What holds: the guide never says this (it describes a given value as 'a whole number, or in quotes a fraction, a mixed number, a decimal or a word'); a list value is refused; one string holds only about 10 two-digit values, so a longer set must be split across several givens or put in a table figure. When the assistant takes the documented path and retypes data from the text, a dropped, doubled or mistyped value raises no look as long as the wrong number appears somewhere in the problem.

**Example:** Scores 2, 4, 5, ..., 12: mean 7.

**The run:** 10 typed as 12: CONFIRMED 65/9, no look. 13 givens: 'at most 12'. weights \[4,2,2,1\]: 'A value is a whole number'.

**Today:** Read the data from a figure.

**Benchmarks:** MA.6.DP.1.2, MA.7.DP.1.1, MA.912.DP.2.1, MA.912.LT.3.1

## 10. Guards that a wrong check gets past

The rule against writing the answer down and the warning about unstated numbers read the code's words and numbers one by one. Each has ways through.

**Now:** every row is closed, the last nine on 2026-12-07. What each fix does, and what reading code cannot reach, is under its gap below.

### G168. Any operation passes the 'only writes the answer down' guard (decoy sums, + 0, reading a part, gluing string literals)

*Confirmed · most sheets on the topic · K-12 · found by: grades 3 to 5, grade 8 and high-school number, high-school algebra, high-school calculus, wrong answers that pass*

The guard is syntactic: a check that reads figure or given, adds 0, or glues literals with + can return a typed word, number or equation. This is the easy path for kinds the math engine cannot work out.

**After the attempt to disprove it:** The number lint is a partial backstop for numbers only: 'return 47 + 0;' with 47 not stated printed look. A typed number therefore escapes only when it is stated in the problem, read from given or figure, or hidden (the hex literal 0x2A splits into the number 0 and the word x2A). Typed words, equations and LaTeX in string literals have no lint at all.

**Example:** Most specific name of (0,0), (5,0), (8,4), (3,4): typed 'square' passes.

**The run:** 'var c = figure.shape; return "square";': CONFIRMED. 'var m = F(0 - 2, 6 - 2); return "2x + y = 6";': CONFIRMED. 'return 0x2A + 0;': ok. 'x^3 - 2x^2 + 4x' + ' + C': CONFIRMED.

**Today:** A reviewer reads every check.

**Benchmarks:** MA.3.GR.1.2, MA.5.GR.1.1, MA.8.AR.3.3, MA.912.AR.2.3, MA.912.C.4.9

**Since the audit (2026-12-07):** fixed, as far as reading the code goes. Adding 0, taking 0 away, multiplying or dividing by 1, and two typed texts joined with `+` no longer count as work, so `return 47 + 0;` and `'x^3 - 2x^2 + 4x' + ' + C'` are the answer written down. A number in another base is read as the number it is, so `0x2A + 0` is 42 written down. And what a check returns has to come from its work: the statements tied to the `return` by the names they share are kept, the rest are left out, and what is left is judged. `var c = figure.shape; return "square";` and `var m = F(0 - 2, 6 - 2); return "2x + y = 6";` are refused with a note of their own. `cross_check` and each trap are held to the same rule. Not reached, and not reachable by reading code: a check with several `return`s of its own, or one inside an `if` or a loop, is not read for unused work; work tied to the answer by a name that changes nothing (`return c ? "square" : "square";`) passes; and a number the problem states can be returned behind a real sum of stated numbers. Reading a given or a part of the picture and returning it is still taken as work, since that answer is in the problem.

### G169. cross\_check and trap can be typed by hand, are not linted, and stretch problems need none

*Confirmed · most sheets on the topic · 3-12 · found by: wrong answers that pass*

A cross\_check need only differ by more than whitespace and give the same value; a trap need only differ from the answer; only challenge level needs one.

**Example:** 3 rows of 4: cross\_check 'return 12 + 0;', trap 'return 13 + 0;'.

**The run:** Both CONFIRMED, key 'The gap gives: 13'. Stretch problem with no cross\_check: CONFIRMED.

**Today:** None.

**Since the audit (2026-12-07):** fixed. `cross_check` and each trap are weighed for numbers the problem does not state, exactly as `check` is, and a fact one of them marks with `known` is known in the others. `return 12 + 0;` and `return 13 + 0;` are the answer and the wrong answer written down. A `cross_check` is refused where it is `check` again: the same code whatever its comments, its spacing and the names it gives its values, or one sum or one product with its numbers in another order. The kit's own samples had second ways with numbers worked out in someone's head (a common multiple, a renamed fraction, 60% as 6 tenths), and each now works them out. Not changed, by design: only a challenge problem has to have a `cross_check`; on the others it is offered. And two ways that are one way in other words, the same arithmetic regrouped, cannot be told from two ways.

### G173. Numbers the lint does not see: inside string literals, template literals, hex or binary

*Confirmed · common · all · found by: grades 3 to 5, high-school algebra, high-school calculus, wrong answers that pass, where checks run*

Digits inside text a check builds, inside ${}, or in 0x46 / 0b111 escape 'look', so typed intercepts or invented factors pass.

**After the attempt to disprove it:** The exact example 'return \`${h \* 70} minutes\`;' is refused: the whole template counts as text, so the check 'only writes the answer down'. The gap still holds once there is any operation outside the template, for example 'var m = \`${given.h \* 70}\`; return m + " minutes";', which confirms with no look. Octal (0o7) and .length on a string escape the lint too.

**Example:** 3 hours in minutes, stated 210: '\`${h \* 70} minutes\`'.

**The run:** Template version: CONFIRMED, no look. 'given.h \* 0x46': no look. '"y = " + ... + " + 9"' (true 7): CONFIRMED. parseInt("7 days"): no look.

**Today:** None in tools.

**Benchmarks:** MA.4.M.1.2, MA.912.AR.2.3

**Since the audit (2026-12-07):** fixed. The check's code is read for every way a number can be written: `0x46`, `0b1000110`, `0o106`, `1_000`, `.5`, `1e-12` and `12n`, and the note says how it was written, `70 (written 0x46)`. Text a check writes is read for its numbers wherever it goes: put together with `+`, inside a template, handed to `parseInt` or `Number`, or in a line for `Network`. The length of a text or a list typed out, `"sevenss".length`, is a number too. Left alone, since they are not numbers of the problem: a place in a list, the name of a part of something or of a kept value, a digit that ends a name (`x_1`, `A2`) and the words of a message. Not reached: a number made from the shape of the code in some other way, such as how many times a statement is repeated or the code of a character.

### G177. Rounding outside rounded() passes misrounded answers, and the rounding place is not compared with the text

*Confirmed · common · 2-12 · found by: grades 3 to 5, answer forms, wrong answers that pass*

**Fixed in part on 2026-12-05, after the audit.** `Math.round`, `Math.floor`, `Math.ceil` and `Math.trunc` in a check refuse a decimal the computer worked out that lies too near the line to call, so `Math.round(1.005 * 100)` and `Math.round(-2.5)` no longer pass. Left: text from `toFixed` or `String`, and comparing the rounding place with the problem's words.

toFixed, String, Math.round, floor and ceil on floats are accepted; halves round wrong; float tails are accepted as text; a check rounding to hundredths for 'nearest tenth' passes.

**After the attempt to disprove it:** A float result is still refused when it is not whole. 'Math.round(x\*100)/100' giving 1.24 got 'not exact', and 'Math.floor(x\*10)/10' giving 4.7 got 'not exact'. Rounding outside rounded() gets through in three ways: the result happens to be a whole number (Math.round, floor or ceil to an integer, as in the $1.00 case); it is wrapped in F(Math.round(...), 100); or it is returned as text (toFixed, String). Text answers also print without the money or decimal form (key shows '1.00', not '$1.00'). Nothing compares the rounding place in the text ('nearest tenth') with the step given to rounded().

**Example:** Round 2.675 to the hundredth: 2.68.

**The run:** toFixed(2) with '2.67': CONFIRMED. Math.round(1.005\*100)/100 -\> $1.00 CONFIRMED. String(0.1 + 0.2) with '0.30000000000000004': CONFIRMED. Math.round(-2.5) -\> -2. Tenth asked, rounded 0.01: ok.

**Today:** rounded(F(given.x), to); compare place by eye.

**Benchmarks:** MA.3.NSO.1.4, MA.4.NSO.1.4, MA.5.NSO.1.5, MA.7.AR.3.1, MA.912.FL.3.1

**Since the audit (2026-12-07):** the rest is fixed. `toFixed` and `toPrecision` are refused in any check, with the exact way to round. Text that holds a number as the computer holds it, thirteen places or more after its point, is refused. And the place a problem names, "to the nearest tenth", "two decimal places", "a la centena más cercana", "to the nearest 5", is compared with the place each `rounded( )` in `check` and `cross_check` rounds to: where none of them is the place named, `check_answers.mjs` prints `look`. A percent's place is read as a fraction of the whole. Not reached: a place named in other words than those, in a language other than English or Spanish, or a step that is worked out in the check and not written.

### G178. Conversion factors and known facts: 2, powers of ten and anything in known() are never questioned

*Confirmed · common · 3-7 · found by: wrong answers that pass*

A wrong factor (decimal time, ×10 for feet, 14 oz to a pound, a head-worked 70%) confirms with exit 0.

**Example:** 135 minutes in hours: 2.25; check divides by 100: 1.35.

**The run:** 'F(given.minutes, 100)': ok. 'given.pounds \* known(14)': ok, 'takes as known: 14'. known(70) for 25% off: CONFIRMED.

**Today:** Read every known() and 10/100/1000 factor.

**Benchmarks:** MA.3.M.2.2, MA.4.M.1.2, MA.5.M.1.1, MA.6.AR.3.4, MA.7.AR.3.1

**Since the audit (2026-12-07):** fixed where the math engine holds the fact. The words of a problem are read for the facts they name: two units of one kind (minutes and hours, feet and inches, pounds and ounces, metres and millimetres), in English or Spanish, in the text and in `unit`; and a nickel, a dime or a quarter. Where the code never uses that fact's number, never has the math engine look it up (`Amount`, `coin`), and puts in its place a number it takes as known without a name, or a power of ten the problem does not state, `check_answers.mjs` prints `look` and names the fact: 135 minutes over 100, feet times 10 and `known(14)` beside pounds and ounces are all sent back. `known(16, "ounces in a pound")` says which fact a number is; a named fact the math engine holds is checked, and `known(14, "ounces in a pound")` is refused. A name also settles the doubt where the number is some other fact. Not reached: a fact the math engine has no table for. `known(70)` for what is left after 25% off is the pack's word, printed in the run as `takes as known: 70` for whoever reads it. Units are read by their full names only, since `m`, `s` and `in` are words and letters of their own.

### G179. The lint counts every digit and place-value part of a stated number as stated

*Confirmed · common · K-12 · found by: pictures, wrong answers that pass*

A stated 60 also states 6; 15 states 1, 5 and 10; head-worked partials pass. The same rule lets a typed key number pass when its digits appear elsewhere.

**Example:** 15% of 60: check 'return 6 + 2;' with 8 passes.

**The run:** a5\_head\_digits: ok, no look. Key bar 30 beside 35: ok.

**Today:** None.

**Benchmarks:** MA.6.AR.3.4, MA.7.AR.3.1

**Since the audit (2026-12-07):** fixed. A stated number states itself, and a decimal the number after its point. Its digits, and what each stands for, are stated only to a check that takes the whole number apart, each digit there as itself or as its value: `40 + 6` and `4 + 6` for 46, `23 * 10 + 23 * 4` for 23 times 14. A number with one digit that is not 0 has nothing to take apart, so a stated 60 no longer states 6, and `return 6 + 2;` for 15% of 60 gets a `look`. The key's picture is held to the same rule. Not reached: a number counts as taken apart when each of its digits is written somewhere in the code, whatever for.

### G180. Layout numbers in a picture count as stated and silence look

*Confirmed · common · K-12 · found by: high-school geometry, pictures, wrong answers that pass*

Scene positions, sizes, plane ranges and through-points count as stated, digit by digit.

**Example:** Chords 4, 3, 2: 'return 9 - 3;' gets no look when a scene sits at 3.072, 7.298.

**The run:** Without figure: 'look: check uses 9'. With scene: none. Circle at \[3,3\] lets a made-up 3 pass.

**Today:** None.

**Benchmarks:** MA.912.GR.6.1, MA.7.GR.1.4

**Since the audit (2026-12-07):** fixed. A picture states what it writes and shows: its labels, its values, the points and lines on a plane, the numbers along a number line or the side of a graph. Where a thing is drawn in a scene, how large it is, which way it is turned, the lines, polygons, circles and arcs a scene is drawn with, the room it is drawn in, and how far the axes of a plane run and by what step, state nothing. A number in a picture is also one number now, where a position such as 3.072 stated 3, 72 and each of its digits. Kept as stated, since a student reads them off: the corners of a shape on a grid and the points a line on a plane passes through.

### G188. A typed key number with a unit or degree sign escapes the key guard

*Confirmed · common · 6-12 · found by: high-school geometry*

Only bare-number labels are read, so '81°' or '13 cm' on the key passes.

**After the attempt to disprove it:** Only key labels that are a bare number (WRITTEN\_NUMBER) are read by typedOnKey, so a wrong label such as '81°' or '13 cm' passes. A correct hand-typed label such as '72°' also passes. The validator's hand-typed guard refuses only a label that equals the answer string exactly, so '72°' is not asked to become '{}°'.

**Example:** Angles 48° and 60°: 72; key label '81°'.

**The run:** '81°': ok. '81': look. Side '13 cm' for 12: ok.

**Today:** Write "{}°".

**Benchmarks:** MA.912.GR.1.3, MA.912.GR.4.4

**Since the audit (2026-12-07):** fixed, at both ends. `check_answers.mjs` reads a number on the key's picture with its sign or unit as it reads a bare one, so `81°`, `13 cm` and `$81.50` where the answer is 72, 12 or another get a `look`. And the pack file refuses the answer typed by hand with its sign or unit, `72°` where the answer is 72, and says what to write: `"{}°"`. A place the page fills, `{}` or `{kept.third}`, and the digit that ends a name are not numbers.

### G193. Whole numbers above 2^53 from plain JavaScript arithmetic are taken as exact

*Confirmed · occasional · 6-12 · found by: high-school data and probability, high-school finance, logic and discrete, answer forms, where checks run*

**Fixed on 2026-12-05, after the audit.** A whole number past 9,007,199,254,740,991 from plain arithmetic is refused, as an answer and inside `F`, `log` and `rounded`, and the message names the exact way: `F(3).pow(40)`.

A float that is whole is accepted; powers and factorials past 9,007,199,254,740,992 are wrong, the true value is refused and the wrong one printed.

**Example:** 3^40 = 12,157,665,459,056,928,801.

**The run:** given.a \*\* given.b: 'check gives ...928,768'; stated ...768: CONFIRMED. 23! by reduce: ...978,212,864.

**Today:** F(3).pow(40).

**Benchmarks:** MA.8.NSO.1.4, MA.912.DP.4.9, MA.912.LT.1.1

### G194. The page shows a pack flagged 'look' as fully confirmed

*Confirmed · occasional · K-12 · found by: wrong answers that pass, where checks run*

**Fixed on 2026-12-05, after the audit.** The key opens with a warning that names the problems to look at again, in place of saying every answer was confirmed, and the page's state is `look`, not `ok`.

build\_page runs no checks; the page shows the key whenever answers are ok and puts doubts only in the Checks tab.

**Example:** Minutes in 3 hours stated 210 (check × 70).

**The run:** CLI look, exit 1; build ok; key 'Every answer here was worked out by code and matched', 'Answer: 210'.

**Today:** Heed the CLI exit code.

**Benchmarks:** MA.3.M.2.2, MA.4.M.1.2

### G196. A single typed key number passes when it is any stated number, 0, 1, 2 or a power of ten

*Confirmed · occasional · 2-8 · found by: grades 6 and 7, pictures*

Only unstated typed numbers get a look.

**After the attempt to disprove it:** Broader than stated. (1) When the key's picture differs from the sheet's in exactly one place, a typed number there passes with no look when it is any number the problem states (text, given, the sheet's picture), any digit or place-value part of one, or 0, 1, 2 or a power of ten. Only an unstated other number gets a look. The right answer typed by hand is refused, but a wrong typed number is not. (2) When the key differs from the sheet in two or more places, typedOnKey() skips the problem entirely, so any typed numbers pass with no look at all.

**Example:** Ratio table eggs 3, 6, ?: 9; key cell '10'.

**The run:** '10': ok; '6': ok; '8': look.

**Today:** Always "{}".

**Benchmarks:** MA.6.AR.3.3, MA.2.DP.1.1

**Since the audit (2026-12-07):** fixed. Every place the key's picture differs from the worksheet's is read, however many there are, and so is every number of a key's picture that has no picture under it. Where the worksheet's picture leaves a blank, the key's number is the answer, the answer added to what was there, a value the check kept, or one of the problem's givens: a number the problem only states, a digit of one, and 0, 1, 2 or a power of ten no longer pass there. Where the key adds a thing or changes a number, it may also be a number the problem states, or the parts of one taken apart whole. The key of a problem in parts takes the answer of any part. A longer number line, another scale and where a thing is drawn claim nothing. One of the kit's samples filled a ratio table's cells by hand; its check now keeps each cell and the key writes them as `{kept.name}`. Not reached: a given typed into the wrong blank, and a label the key adds that is wrong and happens to be a number the problem states.

### L02. Dates written with a slash are read as fractions

*Confirmed · occasional · 3-5, financial literacy · found by: critic, last pass*

**Fixed on 2026-12-05, after the audit.** Text a check returns is compared as text, so the date `6/12` no longer matches `1/2`, and with `show_as = "text"` the key prints it as written. In the words of such a problem `6/1` is printed as written too. In a problem with any other answer a bare `6/1` in the words is still stacked: the guide says to write `June 1` or `6/1/2026`.

A date written month/day (or day/month, the Spanish-speaking order) in an answer or in the text is parsed as a fraction. The text typesets it stacked, the key reduces it, and a wrong date that is the same fraction is confirmed. Neighbour of G172, which covers real fractions only.

**After the attempt to disprove it:** The gap holds for month/day (and day/month) written without a year. A full date with a year is safe. '6/1/2026' in the text is not typeset (PLAIN\_FRACTION skips it). An answer '6/12/2026' is compared as text: a stated '1/2/2026' is refused with 'The pack states 1/2/2026 but check gives 6/12/2026.' Month names also need no hand-written table: d.toLocaleDateString('en-US', {month:'long', day:'numeric'}) gives 'June 12' and 'es' gives '12 de junio'. Both are CONFIRMED in Node and in sval.

**Example:** Ana borrows a book on 6/1 for 11 days. On what date (month/day) is it due? Answer 6/12.

**The run:** The check returns (d.getMonth()+1)+'/'+d.getDate() = '6/12'. A stated '1/2' is CONFIRMED. Rendered sheet: 6/1 as data-tex="\\frac{6}{1}". The key's last step and the glance print the due date as data-tex="\\frac{1}{2}". (With year and month as givens, no look.)

**Today:** Write dates with month names ('June 12') and build them from a hand-written month table. Compared as exact text.

**Benchmarks:** MA.3.M.2.2, MA.4.M.2.1, MA.4.M.1.2

### L03. Misspelled or unknown pack and problem fields are ignored without a word

*Confirmed · occasional · K-12 · found by: critic, last pass*

**Fixed on 2026-12-05, after the audit.** A field the kit does not know is refused in a pack, a problem, the worked example and a lesson plan, with the nearest name offered.

pack\_file refuses unknown picture and theme settings. It accepts any unknown key at the top of a pack or in a problem, so a slip such as show\_ass, units, key\_figur or lang drops the setting while the validator, the checker and the build stay green. G75 covers this only for lesson plans.

**After the attempt to disprove it:** As described. The keys ignored without a word also include trapp, cross\_chek, themee and a singular \[problem.hint\]. pack\_file checks only some nested tables (theme settings, words, picture settings).

**Example:** Answer 12.5 dollars written with show\_ass = "money".

**The run:** typo.toml with show\_ass = "money", units = "dollars", key\_figur = {...} and points = 2 printed 'The pack is well formed', then 'ok p1', exit 0. The key glance prints \\frac{25}{2} dollars. A top-level lang = \["es"\] is accepted and the pack stays English.

**Today:** none from the kit. The assistant has to proofread every field name.

### A11. Text answers are compared without regard to case

*Holds in part · occasional · 6-12 · found by: critic, other curricula*

sameOne lowercases both sides, so an answer whose case is the meaning is confirmed in the wrong case, and the key prints the wrong one. Examples: side a vs vertex A, set A vs element a, mL vs ML, variable R vs r.

**After the attempt to disprove it:** Text answers (show\_as text) are compared without regard to case, and the key prints the stated case. So mL/ML, a word, or a set or vertex name stated as text confirms in the wrong case. A one-letter name (side a, vertex A, variable R) can be compared with case if the check returns P("a") and show\_as = "math", but the guide does not say so. There is no case-exact path for symbols of more than one letter, such as mL, kg or Pa.

**Example:** In triangle ABC, a = 7, b = 5, c = 4. Name the longest side by its small letter. Answer: a.

**The run:** Stated 'A', check returns 'a': CONFIRMED. The key prints the stated 'A'.

**Today:** none; the stated case is never compared

**Benchmarks:** MA.912.GR.1.1

**Since the audit (2026-12-07):** fixed. Capitals count where they are the meaning: in a name of one letter, so side `a` is not vertex `A` and `r` is not `R`, and inside a word, so `mL` is not `ML`. The note says that capitals are the only difference. A whole word may still be stated small, with a capital first or all in capitals, and so may the word a phrase opens with, `a.m.` after a time and the T and F of a truth table. Not reached: a symbol whose only difference is all capitals against all small letters, `KG` for `kg`, is taken for the same word.

### G198. Big whole-number givens are silently rounded

*Confirmed · rare · 5-12 · found by: where checks run*

**Fixed on 2026-12-05, after the audit.** A bare whole-number given that large is refused, with the fix: write it in quotes, which `F` reads exactly.

TOML integers above 2^53 lose digits through JSON; the sheet prints another number.

**Example:** Double 12345678901234567.

**The run:** Sheet 'Double 12,345,678,901,234,568.' answer ...136 confirmed.

**Today:** Quote big givens and use F().

**Benchmarks:** MA.8.NSO.1.4

## 11. Math on a page that no code reads

Apart from the wording of steps, which the owner accepts as the assistant's own.

### G156. Equations in hints, steps, worked examples, key\_steps and look\_for are not evaluated

*Confirmed · most sheets on the topic · 3-12 · found by: wrong answers that pass*

**Since the audit (2026-12-08):** fixed for equations of numbers. Every line a problem prints (text, hints, solution, steps, key_steps, look_for, work, an example's steps) is read once its `{given.name}`, `{kept.name}` and `{}` are written in, and each equation made of numbers, in words or in math, is worked out: `9 - 3 = 3` gets a `look` that says 9 - 3 is 6. Fractions, mixed numbers, decimals, percents, money, units the same on each side, ×, ÷, roots and powers are read, and a language that writes 2,5 is read its way. A rounded number is written with ≈. An equation with a letter in it, with units that differ, or with words between its numbers is left alone. A mistake shown on purpose is left alone in a trap, choices, wrong, focus and a `form = "mistake"` problem's text and steps, and anywhere in quotation marks, as someone's words. The words of a step outside its numbers are still the writer's.

Only {} and {kept.x} are filled; the equations around them print even when false, though made only of givens and kept values.

**After the attempt to disprove it:** This is close to the exclusion the owner accepts (the words of steps and hints). The part that is a gap in its own right: an equation whose every number is a {given.x} or {kept.x} placeholder (for example '{given.eggs} - {given.per} = {kept.groups}' printing '9 - 3 = 3') could be evaluated mechanically, and is not. Typed equations on the sheet, in the worked example's steps and in hints are not evaluated either.

**Example:** Step '{given.eggs} - {given.per} = {kept.groups}' prints '9 - 3 = 3'.

**The run:** Sheet '3 × 6 = 15'; key '3 × 4 = 12 eggs' beside 'Answer: 15'; hint '5 + 5 + 5 = 16'. All ok.

**Today:** Read every line.

### A15. Follow-up and first-lesson material from create-enrichment and create-lesson is unchecked

*Confirmed · common · K-12 · found by: critic, other curricula*

**Since the audit (2026-12-08):** fixed. `check_answers.mjs --items items.toml` checks a few items given in a chat with no page: each `[[item]]` has text, answer and a check, read as a problem is, and `lines` holds the other words whose math is read. create-enrichment and create-lesson carry the checker and are told to run it on the guided item, the retry, the model and the transfer check before giving them. The pack format guide shows the file under "Items without a page".

create-enrichment writes a guided item and an independent retry. create-lesson writes a model, a guided turn and a transfer check. Both go straight into chat with no checker, unless the assistant routes them to lesson-pack or lesson-plan.

**After the attempt to disprove it:** The guided item, retry, model and transfer check that create-enrichment and create-lesson write in chat are not checked. The skills send only "formal math outputs" or "math deliverables" to checked skills. Routing costs less than a full pack: a pack of one checked \[example\] plus one problem is valid, and check\_answers.mjs checks it without building a page. The problem still needs 3 hints, a solution and a work line. Routing to lesson-plan checks only its closing quick check.

**Example:** Retry after a sticking point on 3/4 + 1/8: find 2/3 + 1/6. Answer: 5/6 (stated by the assistant, not computed).

**The run:** plugins/teacher-kit/skills/create-enrichment ships only scripts/privacy\_scan.py, and create-lesson ships no script. grep for check\_answers or check in both SKILL.md files returns 0.

**Today:** Route the items into a pack or plan so they get checked. That costs a full pack for one or two items.

### G157. Open problems check nothing: key drawing and look\_for can contradict the text, and computable problems can be marked open

*Confirmed · common · PK-12 · found by: pre-K to grade 2, pictures, wrong answers that pass*

**Since the audit (2026-12-08):** fixed for numbers and graphs. An open problem's key is held to its words: a number in `look_for` or `key_figure` that the problem does not state, that no check kept and that no true equation on its line works out gets a `look` (the five frame of 3 beside "draw 4 dots", and 381 for 17 × 23). An open problem may have a check that keeps what its key shows, written `{kept.name}`, and a check on one must keep something. A line or a curve a key adds on a plane, open or checked, is one of the graphs the problem's words print, in its text, solution, key steps or look_for, or it gets a `look`. A problem with one answer is told to have answer and check, and one with `answer` and `open` is refused. A drawing that is not a number or a graph, such as a shape the child makes, is the teacher's to read.

open = true skips every check and refuses "{}" in key\_figure.

**After the attempt to disprove it:** Accurate as stated. Wider than claimed: a drawing added to the key of a checked problem (lines or segments on a plane) is not compared with the answer or the givens either.

**Example:** Draw 4 dots (key shows 3). 17 × 23 marked open, look\_for '381'.

**The run:** five\_frame = 3 key: 'open'. Graph key through (1,5) for y = 2x - 3: 'open'. 'The answer is 381.' printed.

**Today:** Make it a checked problem with "{}" when one number.

**Benchmarks:** V.A.5, MA.K.NSO.1.2, MA.8.AR.3.4, MA.912.GR.5.1

### G158. Activity cards and printed materials

*Confirmed · common · PK-5 · found by: pictures, wrong answers that pass*

**Since the audit (2026-12-08):** fixed for what can be worked out. `match = 2` (up to 4) says a page's pieces come in sets to match, one after another; the math engine reads the number, amount of money or time each piece shows (numerals, number words, fractions, cents, times, ten and five frames, cards, objects, tally marks, blocks, money, shaded parts and clocks) and refuses a set that shows two things or a piece it cannot read. `fair = true` says each spinner on the page gives each outcome the same chance, and one that does not is refused. The words of activity cards and pages to print are read for their math as a problem's are. Whether a game works, or a card teaches what it says, is still read by a person.

Card sets, boards and spinners are never checked; mismatched pairs or an unfair spinner build green.

**Example:** Fraction cards whose pictures do not match.

**The run:** 'No program checks an activity card or a page to print'.

**Today:** Inspect by hand.

**Benchmarks:** MA.K.NSO.1.1, MA.3.FR.1.1, V.A.7

### G159. LaTeX in text, hints and steps is never parsed

*Confirmed · common · all · found by: where checks run*

**Since the audit (2026-12-08):** fixed. The LaTeX in every line a page prints is read before the page is built: a brace or a `\(` left open, a bare % or #, `\left` without `\right`, an environment not closed or not known, & outside a table, two exponents or subscripts on one base, `\frac` and `\sqrt` without their parts, and a command MathJax does not know fail the problem with where it is. The commands and environments are the 1,127 and 65 that MathJax 3.2.2, as the page loads it, handles: asked of MathJax in a browser, and set against MathJax on 65 cases, where the math engine and MathJax agree but for a bare % (which MathJax reads as the start of a comment, hiding the rest, and the math engine refuses). A command the pack defines with `\newcommand` is known.

Unbalanced braces, unknown macros, a bare % or an unclosed \\( print as errors or raw text while everything reports done.

**Example:** Find \\(\\frac{25}{100\\) of 80.

**The run:** data-mjx-error='Extra open brace'; checks ok, typeset done.

**Today:** Read every page in a browser.

### G160. Animated and story lessons show hand-typed math

*Confirmed · common · 3-12 · found by: wrong answers that pass*

**Since the audit (2026-12-08):** fixed. A lesson's `k.tex`, `k.label` and `k.say` and a story's math and captions are read as they are about to be shown: an equation of numbers that does not hold, or LaTeX that will not typeset, stops the lesson there with what it was about to show. A wrong idea shown on purpose says so: `k.tex(latex, { mistake: true })`, a story's math `{ mistake: true }`, or words in quotation marks. `S.confirm` takes only true or false, so a fraction passed without `.eq` fails. `check_answers.mjs pack.toml --lesson lesson.js` and `--story story.js` read a lesson's and a story's math before the page is built.

Equations shown are typed; k.confirm and S.confirm test a separate statement, S.confirm accepts any truthy value, and no command runs them.

**After the attempt to disprove it:** Accurate. Details: only S.confirm takes any truthy value, and that includes a fraction object passed by mistake without .eq. k.confirm demands exactly true, but it still tests a statement separate from the LaTeX shown. A lesson can build the shown result from computed values with k.value (the animation guide does this), and a story has no such helper. Nothing requires either, and no command plays a lesson or story before the page is built.

**Example:** Shows '2/3 + 1/3 = 3/6' after confirming 2/3 + 1/3 = 1.

**The run:** build\_page exits 0; S.confirm(5) and ('yes') pass.

**Today:** None.

### G161. Lesson-plan steps, questions and mistakes carry unread math

*Confirmed · common · K-12 · found by: wrong answers that pass*

**Since the audit (2026-12-08):** fixed. `check_answers.mjs --plan` reads every line of a plan (title, goal, success, start, materials, each step's do, ask and listen, subskills, mistakes, support, stretch, next) as a problem's words are, and the page does too. A mistake the plan describes under `mistake.seen` is left as it is.

Only the quick check runs.

**Example:** A step saying 3/6 + 2/6 = 5/12.

**The run:** 'The plan holds together: 5 steps, 45 minutes.'

**Today:** None.

### G163. Spot-the-thinking reports' math is not checked

*Confirmed · common · 3-12 · found by: wrong answers that pass*

**Since the audit (2026-12-08):** fixed. spot-the-thinking carries the checker and solves the problem with it: the problem as an `[[item]]` with its right answer and a check, the report's lines with math in `lines`, and the student's work in quotation marks, as their words.

The skill ships no checker and tells the assistant to solve in its own Python.

**Example:** Report: 2/3 + 1/4 'should get 11/12'.

**The run:** scripts hold only lookup.py and privacy\_scan.py.

**Today:** Run a one-problem pack.

### G75. A lesson plan's quick check cannot use givens, a picture or a unit

*Confirmed · common · K-12 · found by: wrong answers that pass*

**Since the audit (2026-12-08):** fixed. A plan's quick check takes `given`, `figure` and `unit` as a pack's problem does: the numbers print at `{given.name}` (on the page before its script runs, too), the picture is drawn beside the question, and a given the text does not print is refused.

lesson\_plan.py accepts \[check.given\] silently but passes on only answer, check, text, show\_as and cross\_check.

**Example:** Quick check \\frac{{given.a}}{{given.b}} + ... with a given table.

**The run:** lesson\_plan: 'holds together'. --plan: 'check reads given.a, and the problem's given has no a'.

**Today:** Type numbers in text and check.

## 12. Correct checks that are refused or warned about

False alarms. Each teaches an assistant to work around a guard.

### G212. Answers written with %, $, thousands commas, a Unicode minus, a leading point or 'x =' are refused with a note showing equal values

*Confirmed · most sheets on the topic · 2-12 · found by: grades 3 to 5, grades 6 and 7, high-school algebra, high-school data and probability, high-school finance, logic and discrete, answer forms*

**Fixed on 2026-12-05, after the audit.** `$13.21`, `40%` and `34,206` are read as the numbers they are, as are a true minus sign, `.75` and a given written with commas. An answer with a letter is an equation, which a check builds (G52): where a pack states `x = 5` and its check gives the number 5, the note says the value is the same and that the check returns `Equation(P("x"), value)` for the key to print the letter (2026-12-07).

Only bare numbers parse; usual marks make text, and the note reads 'states 40% but check gives 40%'. Givens with commas fail too.

**Example:** Tax 7% on $12.35: $13.21. 15% decay: 15%.

**The run:** 'The pack states $13.21 but check gives $13.21'; '305,026 ... 305,026'; "−4" and ".75" refused; given "4,206": 'Cannot make a number'; "5.12" read as 512%.

**Today:** State bare decimals and rely on show\_as.

**Benchmarks:** MA.3.NSO.1.1, MA.4.M.2.2, MA.6.NSO.3.5, MA.7.AR.3.1, MA.912.AR.5.3, MA.912.DP.4.9, MA.912.FL.1.2, MA.912.FL.3.6

### G213. A stated percent written in the check as its decimal or growth factor gets look

*Confirmed · most sheets on the topic · 6-12 · found by: high-school finance, logic and discrete*

0.045 or 1.05 counts as unstated when the text says 4.5% or 5%.

**Example:** $1,000 at 4.5% monthly for 2 years: $1,093.99.

**The run:** 'look: check uses 0.045'; 'look: check uses 1.05'.

**Today:** rate / 100.

**Benchmarks:** MA.912.FL.1.2, MA.912.FL.2.6, MA.7.AR.3.1

**Since the audit (2026-12-07):** fixed. A percent states its decimal and what an amount grows or shrinks by at that rate: `4.5%` states 0.045, 1.045 and 0.955, written with the sign, with `percent` or with `por ciento`. The five checks of this row pass as written. A number with no percent sign states no rate, and another rate than the one stated is still looked at. The 12 of interest added each month is a fact: `Amount(1, "year").to("months")` looks it up, or `known(12)` marks it.

### A23. A worked example worded like the problems is refused even when its numbers or picture differ

*Confirmed · common · K-12 · found by: critic, by task*

The validator compares the example's raw text with each problem's text before {given.\*} is filled in, and ignores the picture. A template example with its own givens, or a picture question with a different picture, is refused with "Give the worked example its own numbers".

**After the attempt to disprove it:** The false alarm is real. For template text, writing the example's numbers literally avoids it without losing the parallel wording. Only a picture question asked in identical words (different figures) has to be reworded.

**Example:** Example: 3 rows of 4 seats (12). Problem: 5 rows of 7 seats (35). Both read "There are {given.rows} rows of {given.seats} seats. How many seats are there?"

**The run:** critic/ex3.toml gives "PACK NOT READY. Problem p1 has the same text as the worked example in en. Give the worked example its own numbers." The same happens for "What fraction of the bar is shaded?" with shaded "3/4" against "2/5" (ex.toml).

**Today:** Reword the example's text. This loses the parallel wording a worked example is meant to model.

**Since the audit (2026-12-07):** fixed. The example and each problem are compared as the page prints them, each with its own givens written in, and two pictures that differ are two problems whatever the words. The same words with the same numbers, or over the same picture, are still refused.

### G215. Short text answers are compared character for character

*Confirmed · common · K-2 · found by: pre-K to grade 2*

Times, expanded forms, sentences and lists accept one spelling; '10 + 4' cannot be math.

**After the attempt to disprove it:** Text is compared after trimming and lowercasing only, so '7:45 am' does match '7:45 AM'. Spacing, punctuation and Unicode minus are compared exactly. The claim that '10 + 4' cannot be math is not quite right. It cannot be a math object, because P(10).add(4) collapses to 14. But a check can return the string "10 + 4" with show\_as = "math", and the key typesets it; it is still compared character for character. The '7,12,15' refusal happens when the check joins text, which the guide prescribes for ordered answers. A check that returns a list accepts '7,12,15', but in any order: '15, 7, 12' also passes for an ordering problem.

**Example:** 14 as a ten and ones: 10 + 4.

**The run:** '7:45 AM' vs 'a.m.', '300+20+5', '7,12,15', '8 − 3 = 5': refused.

**Today:** Copy the check's spelling.

**Benchmarks:** MA.K.NSO.2.2, MA.1.NSO.1.2, MA.2.NSO.1.1, MA.1.AR.2.1

**Since the audit (2026-12-07):** fixed. Text is compared with what changes nothing left out of account: capitals, the room around a sign or a comma, which minus sign was typed, and how a.m. and p.m. are dotted. `300+20+5`, `7,12,15`, `8 − 3 = 5` and `7:45 AM` for `7:45 a.m.` match. Words keep their letters and digits their places: `300+2+5`, `30 0+20+5` and `7:45 p.m.` do not.

### G216. LaTeX strings a check builds are compared raw (spaces, \\dfrac, \\left, \\geq, \\rightarrow)

*Confirmed · common · high school · found by: high-school functions and trigonometry, high-school geometry*

Math objects get normalised but strings do not.

**Example:** Circle centre (3, -2) r 5: (x-3)^2+(y+2)^2=25.

**The run:** Respaced form refused; \\dfrac and \\rightarrow refused.

**Today:** Copy the string exactly.

**Benchmarks:** MA.912.GR.7.2, MA.912.T.4.2, MA.912.F.2.6

**Since the audit (2026-12-07):** fixed, by the work on parts 1 and 3: under `show_as = "math"` text a check builds is compared as math, so another spacing, `\dfrac`, `\left( \right)`, `\geq` and `\rightarrow` match. A test now holds this row's cases, and a wrong sign in the circle's equation is still refused.

### G217. Number words for geometric counts (cube, hexagon, pentagon, octagon) are not read as stated

*Confirmed · common · 6-12 · found by: grade 8 and high-school number, high-school geometry*

Polygon names and cube/cubed do not state numbers; a given for them is refused as not printed.

**After the attempt to disprove it:** Also true for 'triangle' (3) and for a cube's 6 faces, not only pentagon, hexagon, octagon and cube/cubed. A given is refused unless {given.x} is printed in the text, so the number a shape's name implies can never be a given. The only clean route is known(n), or writing the number as a digit in the text.

**Example:** Interior angle of a regular pentagon: 108.

**The run:** 'look: check uses 5'; cube root: look 3; given n with 'pentagon': 'not printed in its text'.

**Today:** known(5) or '5-sided'.

**Benchmarks:** MA.8.GR.1.6, MA.8.NSO.1.7, MA.912.GR.4.4

**Since the audit (2026-12-06):** `cube`, `cubed` and `cubic` state 3 (`cubo`, `cúbica`, `cúbico` in Spanish), so a cube root or a third power draws no `look`. The names of polygons are as the audit found.

**Since the audit (2026-12-07):** fixed. The name of a shape states the number in it, in English and in Spanish: triangle 3, quadrilateral 4, pentagon 5 and so on to dodecagon 12, the words made from them (`hexagonal`, `triangular`), and tetrahedron 4, octahedron 8, dodecahedron 12, icosahedron 20. `cube`, `cubed` and `cubic` state the 3 of a third power. What is not in a name is looked up: `solid("cube").faces` is 6 and `sides("square")` is 4 (G214). The 180 of an angle sum is a fact to mark, `known(180)`.

### G218. Evaluating a polynomial at an expression, f(a + 1), fails with a misleading error

*Confirmed · common · high school · found by: high-school algebra, high-school functions and trigonometry*

.at(P(...)) says 'No value was given for x'; only .at({ x: ... }) works.

**Example:** f(x) = x^2 + 3x: f(a + 1) = a^2 + 5a + 4.

**The run:** 'No value was given for x.' Object form: CONFIRMED.

**Today:** .at({ x: g }).

**Benchmarks:** MA.912.AR.1.3, MA.912.F.3.4

**Since the audit (2026-12-07):** fixed. With one letter, `.at` takes an expression: `P(1, 3, 0).at(P("a").add(1))` is a^2 + 5a + 4, for a polynomial and for one polynomial over another, and the expression may be a sine or a quotient. With several letters the math engine asks for a value for each by name. Between the audit and this fix the same call had come to hand the polynomial back unchanged, on this branch only and never on `main`, so a pack stating x^2 + 3x for f(a + 1) was confirmed; a test holds that it is refused.

### G214. An answer that is a known fact or the ordinal the direction names is refused

*Holds in part · common · PK-2 · found by: pre-K to grade 2*

'return known(6)' for a hexagon's sides or 3 for 'the third fish' is refused as only writing it down.

**After the attempt to disprove it:** The part that holds: when the answer is a bare known fact with nothing drawn, the honest check \`return known(6)\` (or known(7)) is refused as 'only writes the answer down'. Only a dressed-up form passes, such as the lookup \`{ hexagon: known(6) }.hexagon\`. \`known(3) \* 2\` also passes. The ordinal part is refuted: a one-line check that counts along the picture to the named thing works the answer out and runs clean. Where the shape is drawn, \`figure.shape.length\` works out its sides.

**Example:** Sides of a hexagon: 6.

**The run:** known(6), F(3), known(7): 'only writes the answer down'; known(3) \* 2 passes.

**Today:** Fake arithmetic or word lookup.

**Benchmarks:** V.D.2, MA.K.NSO.1.3, MA.K.GR.1.3, MA.1.GR.1.1

**Since the audit (2026-12-07):** fixed, by looking the fact up in place of typing it. `sides("hexagon")` is 6, `solid("cube").faces` is 6, `coin("dime")` is 10 and `Amount(1, "week").to("days")` is 7. Each is a call that works something out, so it is not refused, and the math engine owns the value, so a pack that states 5 sides for a hexagon fails. `return known(6);` alone is still refused, since it would confirm whatever number was typed, and its note names the lookups.

### A12. Typographic number forms the lint cannot read: superscript digits, vulgar fractions, space as thousands separator

*Confirmed · occasional · K-12 · found by: critic, other curricula*

Only ASCII digits (and listed English or Spanish words) count as stated. x³, 2½ and 12 500 (SI and many languages' thousands style) leave the check's numbers flagged, so a correct check gets look. Neighbour of G45 (decimal comma) and G224 (number words).

**After the attempt to disprove it:** The lint reads only ASCII digits and the English or Spanish number words. Superscript digits (x³), vulgar fractions (2½, 3¾) and space or narrow-space thousands (12 500) typed in the text leave the check's numbers flagged as look. The sheet can still look the same: LaTeX powers and ASCII fractions are typeset as superscripts and stacked fractions, and a given string "12 500" prints with its space. The answer itself cannot be stated as "13 000" or "7½". The key always prints thousands with a comma from 10,000 up (13,000), and in comma-decimal languages that reads as a decimal.

**Example:** A stadium holds 12 500 people and 500 seats are added. How many now? Answer: 13 000.

**The run:** 'Expand (x + 1)³' with P('x').add(1).pow(3) gave 'look: check uses 3'. '12 500 people' with 12500 + 500 gave 'look: check uses 12500'. '2½ cups' with F(5, 2).mul(3) gave 'look: check uses 5'.

**Today:** Write LaTeX powers, ASCII fractions ('2 1/2') and comma thousands. The sheet cannot use those forms.

**Since the audit (2026-12-07):** fixed. A raised digit states its number (`x³` a 3, `x¹⁰` a 10), a one-piece fraction is read as the fraction (`2½` is 2 1/2), and a space in thousands joins the number: `12 500` with a non-breaking or a thin space is 12,500, and with a plain space it states 12,500 and also 12 and 500. A stated answer `13 000` or `7½` is read as the number. A check still writes the mixed number as the problem does, `F("2 1/2")`: `F(5, 2)` is looked at, as it is for a mixed number typed with a slash.

### G219. A trap that only gets the order wrong is refused

*Confirmed · occasional · 3-7 · found by: grades 6 and 7, wrong answers that pass*

Lists match in any order, so an order trap 'gives the right answer'.

**After the attempt to disprove it:** The root cause is that a List answer matches in any order (core.js same(), lines 1037-1047). So a list check for an ordering problem also passes a stated answer in the wrong order (passes\_when\_wrong), and the trap refusal is only a symptom. Joined text fixes ordering. Separately, show() ignores show\_as for a List: a list under show\_as decimal prints '1/2, 9/20, 81/200' on the key. A joined list of fractions prints as \\text{1/2, 9/20, 81/200}, not typeset fractions.

**Example:** Order 0.45, 0.5, 0.405: gap gives 0.5, 0.45, 0.405.

**The run:** 'The trap gives the right answer, 1/2, 9/20, 81/200'.

**Today:** Joined strings for check and trap.

**Benchmarks:** MA.4.NSO.1.5, MA.5.NSO.1.4

**Since the audit (2026-12-07):** fixed for the trap. Where the order is the answer, check and trap each return `Ordered(list)`: it matches in its own order only, the trap in the reverse order is taken as a different answer, and a pack that states the wrong order fails. A trap that only turns a plain list round is told so, with `Ordered` named, in place of being told that it gives the right answer. That a plain list still matches in any order is G165 (part 6), and that a list ignores `show_as` on the key is G34 (part 7): the trap's answer above prints as 1/2, 9/20, 81/200.

### G220. A fraction stated in LaTeX under show\_as = math is refused

*Confirmed · occasional · high school · found by: high-school algebra, high-school calculus*

\\frac{28}{3} fails; it must be typed 28/3.

**After the attempt to disprove it:** parseAnswer never reads a LaTeX fraction, so a rational value stated as \\frac{a}{b} is refused under every show\_as. Under show\_as math this forces mixed notation in one answer: rational parts typed as a/b, irrational or π parts typed as LaTeX (e.g. '2/3, \\sqrt{2}, -\\sqrt{2}' but '\\frac{9\\pi}{2}').

**Example:** Total distance: 28/3.

**The run:** 'states \\frac{28}{3} but check gives 28/3'.

**Today:** Type 28/3.

**Benchmarks:** MA.912.C.4.6, MA.912.AR.3.1

**Since the audit (2026-12-07):** fixed, by the work on parts 2 and 3: `\frac{28}{3}` and `\dfrac{3}{4}` are read as the numbers they are under every `show_as` and with none, alone and in a list, and with a minus sign in front. A test now holds this row's cases.

### G221. Code-shaped numbers trip look (range end, tolerances, loop counts)

*Confirmed · occasional · 7-12 · found by: grades 6 and 7, high-school functions and trigonometry*

range(1, 7), 1e-12 read as 12 and 60 iterations count as unstated.

**After the attempt to disprove it:** Holds as stated. range's end is exclusive (core.js line 639), so an inclusive 'a to b' always needs b + 1 written out. The exponent of scientific notation is read as a number. Loop counts that are not 0, 1, 2 or a power of ten are flagged. The tolerance and iteration cases are rarely needed, because exact F and Math.cbrt/rounded exist.

**Example:** Even on a 1-6 cube: 1/2.

**The run:** 'check uses 7'; '... 12'; 'look: 60'.

**Today:** range(1, n + 1), known().

**Benchmarks:** MA.7.DP.2.3, MA.912.AR.10.3

**Since the audit (2026-12-07):** fixed, but for a loop's count. The end of a range is taken as stated where the number before it is: `range(1, 7)` passes for faces 1 to 6, and with a step below zero it is the number after. `1e-12` is read as one number, a power of ten, where it was read as a 1 and a 12. How many times a loop turns is still looked at: it can be a quantity of the problem, and the math engine cannot tell a count that only makes a method settle from one that is. Such a check marks it, `known(60)`, or works to a tolerance.

### G222. A check whose only work is F(a, b) with literal numbers is refused

*Confirmed · occasional · 6-12 · found by: grades 6 and 7, grade 8 and high-school number, high-school geometry*

F counts as a wrapper, so the division is not seen as work.

**After the attempt to disprove it:** This covers the whole family of form-conversion problems: fraction to decimal or percent, improper to mixed and back, simplest form, and decimal to fraction. In these the problem's own number is the only input and show\_as does the conversion. F is in WRAPS (core.js line 836), so F(problem numbers) counts as writing the answer down, while the equivalent F(5).div(8) passes.

**Example:** 5/8 as a decimal: 0.625.

**The run:** 'return F(5, 8);': 'only writes the answer down'; F(5).div(8) passes.

**Today:** .div or givens.

**Benchmarks:** MA.6.NSO.3.5, MA.8.NSO.1.1, MA.912.GR.2.3

**Since the audit (2026-12-07):** fixed. A problem that asks for its own number in another form has nothing to work out but the form, so its check hands the number back as the problem writes it: `F(5, 8)` for 5/8 as a decimal, `F("0.35")` as a fraction, `F(6, 8)` in simplest form, `F(7, 4)` as a mixed number, `F(3, 5)` as a percent. The math engine confirms the answer equals it. This holds where that is the only number in the problem's text and the answer is written another way. `F(7, 5)` for an answer stated 7/5, a number the problem does not state, and one of two numbers in a problem are each still the answer written down.

### G223. known() clears only a literal directly inside it (known(F(3, 2)), a later bare 60, table keys)

*Confirmed · occasional · 3-12 · found by: high-school data and probability, answer forms*

**Fixed on 2026-12-05, after the audit.** `known( )` marks everything written inside its brackets, however deep: `known(F(3, 2))`, a table of facts. A fact marked once is known wherever the check writes it again.

Exact constants and repeated facts still warn.

**After the attempt to disprove it:** known() clears only a bare literal or quoted number written directly as its single argument. Literals nested in F(), in an expression, or in an object or array inside known() still warn, and so does each later bare use of the same fact. The workarounds are known() inside F(), known() on each entry, or storing the known value in a variable and reusing it.

**Example:** Outliers by 1.5 × IQR: 12, 95.

**The run:** known(F(3,2)): look 3; bare 60 after known(60): look.

**Today:** F(known('1.5')).

**Benchmarks:** MA.912.DP.2.1, MA.3.M.2.2

### G224. Number words past tenths or 99 (twelfths, one hundred twenty) are not read

*Confirmed · occasional · 3-5 · found by: grades 3 to 5*

A correct check gets look.

**After the attempt to disprove it:** Fraction words for denominators above 10 (eleventh to twentieth, except hundredth) and compound number words of 100 or more are not read, in both English and Spanish. Workaround: digits in the text, or known(n), which wrongly marks a stated number as an outside fact.

**Example:** Five twelfths plus two twelfths: 7/12.

**The run:** 'look: check uses 12'; 'check uses 120'.

**Today:** known(12).

**Benchmarks:** MA.3.FR.1.3, MA.4.FR.1.3, MA.4.NSO.1.2

**Since the audit (2026-12-07):** fixed, in English and in Spanish. A number said in several words is one number: `one hundred twenty`, `two thousand five hundred`, `one million two hundred thousand and six`, `dos mil quinientos`, `setecientos cuarenta y dos`. Fraction words go past tenths: `twelfths`, `fifteenths`, `twentieths`, `twenty-fifths`, `hundredths`, `doceavos`, `veinteavos`, `centésimos`. Two numbers side by side stay two: `two three-digit numbers` states a 2 and a 3, not 5 and not 23.

### G225. Number words in languages other than English and Spanish raise look

*Confirmed · occasional · K-8 · found by: wrong answers that pass*

Portuguese and Haitian Creole words count as unstated.

**After the attempt to disprove it:** Number words in ANY language other than en and es (pt, ht, fr tested) count as unstated, so the CLI prints look and exits 1. It only happens when no en or es text in the same pack states the number, because a bilingual en+pt pack states it through the English. The workaround is digits, or putting the numbers in given, which counts as stated whatever the text says.

**Example:** Três caixas de cinco: 15.

**The run:** 'check uses 3, 5'.

**Today:** Digits or givens.

**Since the audit (2026-12-07):** fixed. A pack in a language other than English and Spanish gives its own number words in `[number_words.<code>]`, one word or several, each in quotes: `"três" = 3`, `"vinte e cinco" = 25`. The answer checks read them in that language's text, whole words only, on the command line and on the page. The validator refuses a table for a language the pack is not in, for English or Spanish, and a word or a number that is not one.

### G226. A check that does its work inside a template literal is refused

*Confirmed · occasional · all · found by: grades 3 to 5, where checks run*

The whole template counts as quoted text.

**After the attempt to disprove it:** A check that does ALL its work inside a template literal is refused as 'only writes the answer down'. Work done outside the template, or with +, passes. Also, any number written inside ${...} is hidden from the unstated-number (look) lint, so an unstated number there gets no warning.

**Example:** 13 ÷ 4: 3 R 1.

**The run:** 'only writes the answer down'; + version CONFIRMED.

**Today:** + concatenation.

**Benchmarks:** MA.4.NSO.2.4

**Since the audit (2026-12-07):** fixed. What stands in a template's `${ }` is read as the code it is: work there is work, so the check is not refused, and a number written there is seen like any other, where before it was hidden from the check on stated numbers. A template with no work in it, with a place or without, is still the answer written down.

### G227. rounded() with a tiny float step is refused

*Confirmed · rare · 8-12 · found by: high-school data and probability*

Math.pow(10, -10) is '1e-10' and cannot be read.

**After the attempt to disprove it:** Any decimal below 0.000001 given as a JS number (a literal such as 0.0000001, 1e-10, or Math.pow(10, -10)) is refused as a rounded() step, and also as a log() argument, with 'Cannot make a number from 1e-7' (the error does not suggest a fix). Exact steps (F(10).pow(-10), F(1, 10 \*\* 10), the string '0.0000000001') work. There is no significant-figures helper, so the check must choose the step by hand.

**Example:** 6 of 49 lottery to 3 significant figures.

**The run:** 'Cannot make a number from 1e-10.'

**Today:** F(10).pow(k).

**Benchmarks:** MA.912.DP.4.10

**Since the audit (2026-12-07):** fixed. A step as small as you like rounds, whether written `1e-10`, `0.0000000001`, `Math.pow(10, -10)` or `F(10).pow(-10)`, and `log(1e-7, 10)` is −7. `significant(value, figures)` rounds to a number of significant figures and finds the step itself: `significant(F(1, 13983816), 3)` is 0.0000000715. It is exact on fractions, roots and π, and rounding up into the next power of ten keeps the count: 9.996 to three figures is 10.

## 13. Three places to run, three behaviours

The command line, the page where eval is allowed and the page where it is not (an artifact viewer) do not always agree.

**Now:** all fourteen rows are closed, on 2026-12-07, G208 with a limit: math is still not drawn without a network. The command line runs every check twice, as the computer runs it and in the interpreter, and refuses a difference. What each fix does, and what it does not reach, is under its gap below.

### G200. Local names that shadow a check helper break the page when eval is allowed

*Confirmed · common · 3-12 · found by: where checks run*

**Fixed on 2026-12-05, after the audit.** The check runs as a function of its own inside the one that is handed the helpers, as it does on the command line. A browser test opens a page under no artifact rules.

let/const/class P, sum, range, root, F, figure, given... pass CLI and sval but fail natively (file:// pages), hiding worksheet and key.

**After the attempt to disprove it:** Applies to let/const/class declarations of any of the 12 check names (F range sum P root PI log rounded figure given keep known). var and function declarations of those names work everywhere. CLI and sval pass. Native (the page with eval allowed: file:// or a normal server) fails with "Identifier 'X' has already been declared", because core's runIn passes the names as Function parameters and the check body is in the same scope.

**Example:** Perimeter 3 by 4: 'const P = 2 \* (...)'.

**The run:** native: 'Identifier 'P' has already been declared'; CLI ok.

**Today:** var or other names.

**Benchmarks:** MA.3.GR.2.3, MA.6.DP.1.2

### A24. Float results from Math differ between Node/Chrome and Safari, so a check passes in one and fails in the other

*Confirmed · occasional · 8-12 · found by: critic, by task*

V8 (the command line and Chrome) and JavaScriptCore (Safari and iPad, where both the worker and sval call it) round Math.hypot, Math.log, trig and pow differently in the last bit. A float that lands on a whole number counts as exact in one engine and "not exact" in the other, and floor or ceil of such a float gives different whole numbers.

**Example:** A ramp rises 20 cm over a run of 99 cm. How long is the ramp? Answer: 101 cm.

**The run:** 'return Math.hypot(given.rise, given.run);' with 20 and 99: Node cli, native and sval give "100.99999999999999 is not exact", while checkProblem under jsc gives CONFIRMED. 'return Math.floor(Math.log(given.v) / Math.log(given.b));' with 243 and 3: Node OK (5), jsc gives "The pack states 5 but check gives 4". hypot(35, 120) and the log ratio for 196 and 14 also differ.

**Today:** Use root(), log() or rounded(). Nothing warns when a check relies on a float landing on a whole number.

**Benchmarks:** MA.8.GR.1.1, MA.8.GR.1.2, MA.912.AR.5.1

**Since the audit (2026-12-07):** fixed. The `Math` a check is handed is the math engine's own: `sin`, `cos`, `tan`, their inverses, `exp`, `log`, `log2`, `log10`, `pow`, `hypot`, `cbrt` and the hyperbolic functions are worked out in whole-number arithmetic and rounded once, to the number nearest the true value. That number is the same on every device, since it depends on nothing a device does its own way. `sqrt`, `abs`, `floor` and the others a device already rounds correctly are the device's. The audit's `Math.hypot(20, 99)` is 101 and is confirmed everywhere, and so is `hypot(35, 120)`. `Math.floor(Math.log(243) / Math.log(3))` is refused in every place with the same words: the quotient is 4.999999999999999, too near 5 to settle, and the note names `log(243, 3)`, which is exactly 5. The results were compared with a reference library of arbitrary precision on 12,098 inputs, and every one was the correctly rounded number. **Limit:** this was tested in Node and Chrome. It was not run in Safari, where it holds by construction and not by test.

### G199. Newer JavaScript syntax than ES2019 fails only in the page interpreter

*Confirmed · occasional · all · found by: grades 3 to 5, high-school functions and trigonometry, high-school finance, logic and discrete, answer forms, where checks run*

Beyond BigInt literals: ?., ??, logical assignment, numeric separators (1\_000\_000), class fields, regex d/v pass Node and are syntax errors in sval.

**Example:** return given?.a \* given.b: 12.

**The run:** sval: 'Unexpected token (2:13)', 'Identifier directly after number', 'Invalid regular expression flag'.

**Today:** ES2019 only; guide never says.

**Benchmarks:** MA.4.NSO.1.2

**Since the audit (2026-12-07):** fixed. `?.`, `??`, `||=` and `&&=`, a number written `12n` or `1_000`, and a look-behind in a pattern are each refused by name in every place a check runs, with the older way to write it: the audit's `given?.a * given.b` gets `check uses ?. to read a part that may not be there. ... Write it out: value && value.part.` What the math engine does not name (a field declared in a class, a pattern's `d` or `v` flag) is refused on the command line, which runs every check in the interpreter: `It is written in JavaScript that not every place a check runs can read`. The guide now says that a check is written in the JavaScript of 2019. **Limit:** a page that runs code itself would still run a class field; the command line is where it is refused.

### G201. Brute-force checks run out of the page's 5-second budget

*Confirmed · occasional · 4-12 · found by: high-school finance, logic and discrete, high-school calculus, where checks run*

sval runs about 1.2 M steps/s and the 5 s covers the whole pack plus the sval download; all problems are then marked stopped without naming the slow one.

**After the attempt to disprove it:** Only brute-force (about O(n^3)) checks hit this, in the page where eval is forbidden (sval). The 5 s covers the whole pack plus the sval download, and when it runs out every problem gets the same 'stopped' note. An O(n^2) check for the same problem fits.

**Example:** Right triangles with hypotenuse ≤ 200: 127.

**The run:** Triples to 200: 3277 ms; 8-city routes 4094 ms; pack stopped. CLI ok.

**Today:** Keep packs small.

**Benchmarks:** MA.8.GR.1.1, MA.912.DP.4.9, MA.912.LT.2.3

**Since the audit (2026-12-07):** fixed. Three things changed. The page carries the interpreter, so none of a check's time goes to a download. Each problem has its own time, counted from when the checks are ready: a problem that runs past it is stopped and named, `Its checks were stopped after 5 seconds: one of them may never end. The other problems were still checked.`, and a new worker checks the problems after it. And the interpreter counts a check's turns: past 1,000,000 turns of its loops and calls, the check is refused in every place the interpreter runs and on the command line, with the shorter way. The audit's triples up to 200, tried three sides at a time, take 1.3 million turns and are refused so; the same count worked from two sides takes 20,000 and is confirmed. **Limit:** a page that runs code itself does not count turns. It gives each problem 5 seconds.

### G202. Time-zone and locale dependence (dates, DST, toLocaleString)

*Confirmed · occasional · 3-12 · found by: answer forms, wrong answers that pass, where checks run*

Date parsing and day counts use the host zone and toLocaleString the host locale, so CLI and browser can disagree.

**Example:** Weekday of 2025-07-04: Friday.

**The run:** UTC Friday, New York Thursday; DST day count 34.958; es '1234,5', de '12.500'.

**Today:** Date.UTC and explicit locale.

**Benchmarks:** MA.3.M.2.2, MA.4.M.2.1, MA.912.FL.3.2

**Since the audit (2026-12-07):** fixed. The `Date` a check is handed has no time zone and no now. `new Date("2025-07-04")`, `new Date("2025-07-04T14:30")` and `new Date(2025, 6, 4)` are that date as written, `getDay()` and the other parts read it back the same way, and the audit's 4th of July 2025 is a Friday on every device. A count of days across the day the clocks change is a whole number. `new Date()` and `Date.now()` are refused, and so is a date not written year first (`"July 4, 2025"`), which devices read differently; the 30th of February is no date. `toLocaleString`, `toLocaleDateString`, `localeCompare`, `toLocaleUpperCase` and `Intl` are refused: the key writes a number each language's way itself. **Limit:** a date written with a zone, `"2025-07-04T14:30+02:00"`, is moved to the same moment with no zone, so its hour reads 12.

### G203. Random checks flip between runs; no seeded helper

*Confirmed · occasional · 7-12 · found by: high-school data and probability, where checks run*

Math.random is allowed and unflagged.

**Example:** Proportion of heads in 1000 flips: 0.5.

**The run:** 12 runs: 8 CONFIRMED, 4 NOT ('check gives 0.48').

**Today:** Fixed data in a figure.

**Benchmarks:** MA.7.DP.2.4, MA.912.DP.1.4, MA.912.DP.5.4

**Since the audit (2026-12-07):** fixed. `Math.random` is refused: `Math.random gives another number every time, and a check gives the same answer every time it runs.` For a simulation, `random(seed)` gives numbers that look random and are the same on every run and every device: `var draw = random(7);` then `draw()`, `draw.whole(1, 6)`, `draw.pick(list)` and `draw.shuffled(list)`. The seed is a number the problem states or gives.

### G204. A boolean sort comparator gives different results by engine

*Confirmed · occasional · 4-12 · found by: wrong answers that pass*

Node leaves it unsorted, Safari sorts; a wrong median passes the CLI.

**After the attempt to disprove it:** In V8 (the Node CLI and Chrome or Edge pages) a wrong median is confirmed and the right one refused. In Safari/JavaScriptCore it is the other way round.

**Example:** Median of 12, 7, 15, 3, 9, 20, 1: 9.

**The run:** Node CONFIRMED 3; JavaScriptCore 'check gives 9'.

**Today:** Numeric comparator.

**Benchmarks:** MA.6.DP.1.2, MA.912.DP.2.1

**Since the audit (2026-12-07):** fixed. While a check runs, `sort` refuses a comparison that answers with anything but a number: `sort was handed a way to compare that answers true or false. It has to answer with a number ...`. The audit's median with `a > b` is refused in every place, where one engine confirmed a wrong median and another the right one. `sort()` with nothing in its brackets was already refused.

### G205. BigInt arithmetic fails in the artifact page even without literals

*Confirmed · occasional · 6-12 · found by: where checks run*

\*\* and ++ on BigInt throw in sval.

**After the attempt to disprove it:** Only the power operators (\*\*, \*\*=) and the step operators (++, --) on BigInt throw in sval, the page where eval is forbidden. Other BigInt arithmetic works there, and BigInt literals (12n) do not parse at ecmaVer 2019. The CLI and pages with eval allowed accept all of it.

**Example:** Outcomes of 64 flips.

**The run:** 'Cannot convert a BigInt value to a number'; 'Cannot mix BigInt'.

**Today:** F(2).pow(64).

**Benchmarks:** MA.8.NSO.1.4, MA.912.DP.4.9

**Since the audit (2026-12-07):** fixed. `**` is refused by name in every place, with `F(2).pow(64)` and `Math.pow` in its place. `++` and `--` on a BigInt are refused on the command line, which runs the check in the interpreter and says what it cannot do: `It works where the device runs the check itself and fails in the interpreter ..., which cannot raise a BigInt to a power or step one with ++`. `12n` is refused by name (G199). `F` is exact at any size.

### G206. A slow CDN connection fails a pack of instant checks

*Confirmed · occasional · all · found by: where checks run*

The 5 s timer starts before the sval download.

**After the attempt to disprove it:** This applies only where eval is forbidden and sval has to be downloaded. A page with eval allowed fetches nothing before it checks.

**Example:** Any pack on a slow school network.

**The run:** 5.2 s delay: all 'stopped after 5 seconds'.

**Today:** Reopen on a faster network.

**Since the audit (2026-12-07):** fixed. The page carries the interpreter as text (212 KB, under its licence and its parser's) and hands it to the worker that checks, so nothing is downloaded before an answer is checked. The time for a problem starts when the worker says it is ready. A page served with every address outside itself refused still confirms every answer.

### G207. The command-line vm makes global reads slow, failing correct loops

*Confirmed · occasional · 4-12 · found by: where checks run*

Each read of Math or given goes through the context; 2 s limit hit.

**Example:** Squares up to 3,000,000: 1732.

**The run:** CLI timed out; page 765 ms. Math.sqrt 1e6: 1610 ms vs 9 ms.

**Today:** Copy names to locals.

**Benchmarks:** MA.8.GR.1.1

**Since the audit (2026-12-07):** fixed. On the command line the names a check reads are now its own, as in a page, so a read of `Math` or `given` no longer goes through the sandbox. A count of the squares up to 900,000 takes a third of a second, and is confirmed. **What changed for the audit's example:** a loop of 3,000,000 turns is past the count of 1,000,000 that the interpreter allows (G201), so it is refused on the command line and wherever the interpreter runs, with the shorter way, and not by a clock that a slow computer loses.

### G208. With no network, sheets print raw LaTeX, the key is hidden and the page misreports

*Holds in part · occasional · all · found by: where checks run*

MathJax and sval come from jsdelivr; typeset reports done; Checks tab says worksheet hidden while shown.

**After the attempt to disprove it:** Offline, MathJax cannot load. In every viewer the worksheet and key then print raw LaTeX, and data-kit-typeset still says 'done', because sheets() sets it whether or not MathJax loaded. Only where eval is also forbidden (artifact-like viewers, where sval cannot load) is the key hidden, the worksheet shown with a 'could not be checked' note, the Checks tab wrongly saying both are hidden, and the failure listed under id '?'. A page opened offline with eval allowed checks natively and shows the key.

**Example:** \\dfrac{3}{4} of 1.

**The run:** Offline: 'What is \\dfrac{3}{4} of 1?' printed raw.

**Today:** A network that reaches jsdelivr.

**Since the audit (2026-12-07):** fixed in part. Fixed: the answers are checked with no network, since the page carries the interpreter (G206), so the key is no longer hidden for want of one. Where the typesetter cannot be loaded, the page reports `data-kit-typeset="unavailable"` in place of `done`, and each sheet with math on it says at its top that its math could not be drawn and to open the page again with a connection before printing. The Checks tab no longer says the worksheet is hidden while it is shown, and a failure that belongs to no problem is listed without a `?` for its name. **Not fixed:** the math itself. The page draws math with a typesetter it loads from the network, and without it math shows as it was written, such as `\frac{3}{4}`. Carrying the typesetter in every page would add about 2 MB to each, which is the owner's to decide.

### G197. The artifact page prints kept values and trap answers the command line never produced

*Confirmed · rare · all · found by: where checks run*

**Fixed on 2026-12-05, after the audit.** Before the interpreter runs a check, each `for (let ...)` loop is rewritten so that every turn has its own variable, as in JavaScript. The same interpreter loses a `return` or `break` that passes through a `finally`, so a check that uses `finally` is refused.

sval's for-let closure bug changes kept values and traps while the answer matches.

**Example:** 3 rows of 4: kept 'first'.

**The run:** CLI 'keeps first = 4', 'gap gives 7'; sval page 16 and 8.

**Today:** Avoid closures in for-let loops.

### G209. The artifact interpreter runs some JavaScript differently (finally, for-let closures, this)

*Confirmed · rare · all · found by: where checks run*

return in try with finally gives undefined; for-let shares one binding; this is global.

**Example:** try { return log(8, 2); } finally {}: 3.

**The run:** sval: 'must end by returning'; 'check gives 20' for 10.

**Today:** Avoid these.

**Since the audit (2026-12-07):** fixed. The loop was fixed and `finally` refused on 2026-12-05 (G197). The rest is closed by running both ways: the command line runs every check as the computer runs it and in the interpreter, and refuses one whose answer or kept values differ. The audit's `this` outside an object gets `It gives 20 where the device runs the check itself and 10 in the interpreter ... The two read some JavaScript differently: this outside an object, a function made inside a loop, a name that is never declared.` A check that passes the command line therefore prints the same key in every page.

### G210. Recursion deeper than about 500 calls fails in the artifact page

*Confirmed · rare · high school · found by: where checks run*

sval overflows near 600; Node takes thousands.

**After the attempt to disprove it:** In a real browser worker the limit is lower than claimed. In headless Chrome 158, a check run alone recursing \`function s(n){return n===0?0:n+s(n-1);}\` passes at depth 330 and fails at 360: 'check could not be used. Maximum call stack size exceeded'. Run after other checks, it reached 395 once and failed at 355 once. Sval hosted in Node reaches about 790, and native or CLI about 8,870. So the threshold in the no-eval page is about 350, not 500 to 600.

**Example:** Recursive sum 1 to 600: 180300.

**The run:** 'Maximum call stack size exceeded'.

**Today:** Loops.

**Benchmarks:** MA.912.AR.10.5, MA.912.LT.1.1

**Since the audit (2026-12-07):** fixed. Where the interpreter runs a check, how deep it calls itself is counted, and past 100 the check is refused with the same words on every device: `It calls itself more than 100 deep. ... Use a loop in place of a function that calls itself that many times.` The command line refuses it too. The audit's sum from 1 to 600 is refused so; a function 100 deep is confirmed in a worker and in the page, in Chrome. **Limit:** a page that runs code itself does not count depth, and goes as deep as the browser lets it.

### G211. The command line refuses checks the page accepts (other realm, missing globals)

*Confirmed · rare · all · found by: high-school algebra, where checks run*

instanceof Array/Error and .constructor differ across the vm realm; structuredClone, URL, atob missing on the CLI.

**After the attempt to disprove it:** \`instanceof Array\`, \`.constructor === Array\` and \`instanceof Error\` fail only on the CLI; both page modes accept them. Of the missing globals, URL is missing only on the CLI. structuredClone and atob are missing on the CLI and also in the no-eval (sval) page, so for those two only the eval page accepts the check.

**Example:** Solve x^2 - 5x + 6 = 0 with r instanceof Array.

**The run:** CLI 'check gives none'; page '2, 3'.

**Today:** Array.isArray.

**Benchmarks:** MA.912.AR.3.1

**Since the audit (2026-12-07):** fixed. On the command line the engine and the check now run in one sandbox and share its built-in types, so `r instanceof Array`, `.constructor === Array` and `instanceof Error` are true there as in a page; the audit's roots of x² − 5x + 6 are confirmed. Names that only some places have are refused in all of them by name: `structuredClone` (with `list.slice()` in its place), `URL`, `atob`, `console`, `setTimeout`, `fetch`, `window`, `globalThis`, `process`, `require` and the rest of the list in `web/core.js`. A name a check declares itself, `var window = ...`, is its own.

### G229. A viewer without workers runs checks in the page with no interpreter or time limit

*Confirmed · rare · all · found by: where checks run*

Under no-eval every check fails with a CSP error reported as unconfirmed; with eval a never-ending check freezes the page.

**After the attempt to disprove it:** This happens only where new Worker is missing or throws synchronously. Chrome with a CSP that blocks workers, and a sandboxed iframe, do not trigger it; WebKit's CSP behaviour is unverified. There, under no-eval, every check fails with the CSP eval error. The page then hides the worksheet and key and tells the teacher the answers need fixing, which is wrong because the answers are correct. With eval allowed, the checks run on the main thread with no time limit, so a check that never ends (or a slow pack) freezes the page.

**Example:** Any pack where Worker is undefined.

**The run:** checked-with=page; 'violates the following Content Security Policy directive'.

**Today:** None.

**Since the audit (2026-12-07):** fixed. A viewer with no workers checks in the page with the interpreter the page carries. Where the page may run code, the check runs as the device runs it with its turns counted, so one that never ends is stopped at 1,000,000 turns and the page is not left frozen; where it may not, the interpreter runs it. Both give the key the other places give. Where nothing at all may run a check, the page reports `data-kit-checks="unchecked"`, says that the answers could not be checked in this viewer, hides only the key and shows the worksheet. It no longer says the answers need fixing.

## 14. Sheets and settings the kit does not offer

Outside the correctness of answers. The last critic was asked to look at the kit as a tool for a teacher, and found these.

### A16, A26. Fact-fluency drills and sheets of many short items

*Confirmed · common · K-8 · found by: critic, other curricula*

Every problem needs 3 hints, a solution and a work prompt, and gets its own block with a work grid. A pack must use at least 3 forms, so a 40-fact timed sheet or a column of 20 short exercises cannot be made compactly, and there is no score chart. worksheet-types.md says the kit does not make this sheet.

**After the attempt to disprove it:** There is no compact sheet of many short items: every problem gets its own block with 3 hints, a solution, a work line and a grid, a pack needs at least 3 forms once it has 3 or more problems, and there is no score chart. The facts can be checked if they are packed into one problem as an ordered text list, but the sheet then prints them as a paragraph with a single answer blank.

**Example:** Forty multiplication facts such as 7 × 9 = ?, done in 3 minutes. Answer: 63, and so on.

**The run:** A 40-fact pack in one form gave 'PACK NOT READY. The problems use only 1 form: direct. Use at least 3 different forms'. Relabelled across 3 forms it built, but at about 4 facts per screen, each with 'Show your work' and a grid (screenshot). Dropping hints and solutions gave 'Problem f0 needs a solution'.

**Today:** Mislabel forms and write 3 hints and a solution per fact. That is about 10 pages and 120 hints for 40 facts.

**Benchmarks:** MA.3.NSO.2.1, MA.3.NSO.2.4, MA.4.NSO.2.1, MA.5.NSO.2.2, MA.7.NSO.2.2

**Also reported as A26:** Every non-young problem needs three hints, a solution, a work line and a grid, and a pack of three or more problems must use three forms. A page of 20-40 facts of one form is refused, and there is no score chart. reference/worksheet-types.md itself says the kit does not make this sheet.

**Since the audit (2026-12-08):** fixed. A pack with `sheet = "drill"` is a drill sheet: up to 100 facts, each a line of at most 40 characters with its answer and check, and no hints, solution, work line or forms asked of it. The sheet sets the facts in columns with a line for each answer, gives the time in `minutes` (1 to 20), and ends with a chart for eight scores. The key is the answers at a glance. Every fact is checked as any problem is. `tests/fixtures/drill_pack.toml` is 16 facts done in 3 minutes.

### L11. Handing a sheet to students on a screen: no student-only page and no answering on screen

*Confirmed · common · K-12 · found by: critic, last pass*

Every built page carries the Key and Checks tabs and the pack with its answers, solutions and traps, and build\_page has no student-only option. The worksheet has no place to type an answer and have it checked, so a sheet can only be printed or shared together with its key.

**Example:** Post the seat problem to a class site for students to do on tablets.

**The run:** The built t.html embeds "answer": "12" and the solution text. app.js renders the key tab on every page. The page has no \<input\> or \<textarea\>. build\_page.py --help lists only --lesson, --story, --out, --fragment and --lang.

**Today:** Print the Worksheet tab to PDF and share that. There is no checking on screen.

**Since the audit (2026-12-08):** fixed. `build_page.py --students` builds a page to hand to students: the lesson, if there is one, and the worksheet, with no key, no checks and nothing for the adult. Its worksheet is drawn when the page is built, and the page carries none of the pack's answers, checks, hints or solutions. It is built only from a pack whose every answer `check_answers.mjs` confirms. `--students --on-screen` gives each problem a box to type an answer and a Check button: it says right or not yet, reading the answer as the math engine reads a stated one (`7/5`, `1 2/5` and `1.4` are the same; a letter is taken for a choice), and each wrong try shows the next hint. That page carries the whole pack, so its answers are in its source: it is for practice, not a test, and the guide says so. A young sheet is answered on paper and is not built on screen.

### L08. Florida's Mathematical Thinking and Reasoning standards and Access Points cannot be looked up or cited

*Holds in part · common · K-12 · found by: critic, last pass*

The reference holds only the B.E.S.T. content benchmarks. MA.K12.MTR, which every B.E.S.T. lesson is to use, and the Access Points for students on alternate standards cannot be found. The validator refuses them as 'Not a Florida B.E.S.T. math benchmark' and sends them to \[\[standard\]\], which needs the teacher's own wording. The map and learner plan omit them.

**After the attempt to disprove it:** MTR can be cited in lesson plans: the practices field takes MA.K12.MTR.1.1 to 7.1, with built-in English and Spanish wording, and no teacher wording is needed. What holds: worksheet packs (lesson-pack, challenge-set) have no way to cite an MTR standard. benchmarks refuses it, and a practices key is silently ignored. lookup.py cannot find MTR. Access Points (for example MA.5.NSO.2.AP.1) are refused everywhere and can only go in \[\[standard\]\] with the teacher's wording. The standards map and the learner plan include neither.

**Example:** A sheet on MA.5.NSO.2.1 that also works MA.K12.MTR.6.1 (assess the reasonableness of answers).

**The run:** benchmarks = \["MA.5.NSO.2.1", "MA.K12.MTR.6.1"\] gives 'PACK NOT READY. Not a Florida B.E.S.T. math benchmark ... MA.K12.MTR.6.1'. lookup.py benchmark 'MTR' and 'reasonableness' both print 'Nothing found'. MA.5.NSO.2.AP.1 is refused the same way.

**Today:** Cite it in \[\[standard\]\] with wording the teacher pastes. Nothing in the map or the learner plan covers it.

**Benchmarks:** MA.K12.MTR.1.1, MA.K12.MTR.3.1, MA.K12.MTR.4.1, MA.K12.MTR.5.1, MA.K12.MTR.6.1

**Since the audit (2026-12-08):** fixed. `lookup.py benchmark MTR` lists the seven practices and `lookup.py benchmark reasonableness` finds MA.K12.MTR.6.1, each with a link to its page in Florida's standards. A pack cites them in `practices`, beside the benchmarks, and the key prints them; one in `benchmarks` is sent there. The Access Points come from Florida's Access Points document (`reference/best-access.json`, 484 codes, with their pages and not their wording): a benchmark's search lists its own, a code with `.AP` finds them, and a pack or a lesson plan cites one in `benchmarks`, with its benchmark's grade and a link to its page. The standards map lists each benchmark's access points and the seven practices. While this was built the kit's high school benchmarks were found to follow Florida's 2020 numbering; they now follow the July 2025 edition (see the note at the top).

### A17. No second version of a sheet (form A/B, new numbers for a retake)

*Confirmed · occasional · K-12 · found by: critic, other curricula*

Givens could renumber a problem, but there is no way to build a parallel version with new numbers. The diagnostic-check and retake use is not served.

**After the attempt to disprove it:** No option or skill guidance builds a parallel version. Hand-copying costs less than the gap says: text, work, hints, solution and steps written with {given.\*}/{kept.\*} follow the new givens without rewriting, and the CLI reports the new answer to copy in. Still done by hand: the stated answer, any number typed literally, and every number in a figure. A figure left with form A's numbers passes silently.

**Example:** Quiz version B: the same 8 problems with different numbers. Answers worked out again.

**The run:** build\_page.py --help lists only --lesson, --story, --out, --fragment and --lang, with no seed or version option. worksheet-types.md says 'There is no check sheet of its own and no second version.'

**Today:** Copy the pack and change every given by hand, then re-run the checks. Hints and steps need rewriting too.

**Since the audit (2026-12-08):** fixed. A problem gives versions B, C and D in `[[problem.version]]` tables: its own givens, the answer they lead to, and its figure, key figure, choices or part answers where they hold numbers. Its words, hints and steps are the problem's and follow the givens. `pack_file.py` and `check_answers.mjs` check every version, each answer against its own check; `build_page.py --version B` builds one, and its sheet and key name the version on the masthead. `tests/fixtures/versions_pack.toml` is a two-problem pack in versions A and B.

### L12. Paper size is fixed at US Letter

*Confirmed · occasional · K-12 · found by: critic, last pass*

The sheet CSS sets @page { size: letter }, so A4 cannot be chosen. On A4 the printer driver shrinks or crops the page, which most teachers in the countries of the kit's other languages use.

**Example:** Any pack printed in Spain or Latin America.

**The run:** The built page's CSS has '@page { size: letter; margin: .45in .5in; }'. Chrome print-to-PDF of the page gives MediaBox \[0 0 612 792\].

**Today:** Rely on the printer's fit-to-page. Sizes set in inches (work space) shrink.

**Since the audit (2026-12-08):** fixed. The sheets set no paper size, so they print on the printer's own, letter or A4, and fit its width. A pack for one kind of paper says `paper = "a4"` or `paper = "letter"`, and `build_page.py --paper a4` does the same for one build.

### L10. Sheets in more than two languages

*Holds in part · occasional · K-12 · found by: critic, last pass*

langs takes one or two languages. A class with English, Spanish and Haitian Creole readers needs separate packs whose numbers and checks can drift apart.

**After the attempt to disprove it:** No single page or sheet can show three languages, and the pair a page shows cannot be picked at build time: build\_page --lang only picks among langs, so the langs line has to be edited. One pack file can carry the text of a third language beside the same given and check, so the numbers do not drift. But that text is not checked until its language is switched into langs.

**Example:** The seat problem (3 rows of 4 = 12) in en, es and ht.

**The run:** langs = \["en", "es", "ht"\] gives 'PACK NOT READY. langs lists the one or two languages the pages are in'.

**Today:** Make two packs (en+es and en+ht) and check each. Nothing ties them together.

**Since the audit (2026-12-08):** fixed. `langs` takes up to four languages, and every text in each is checked, with the numbers of each compared with the first language's. A page shows one of them or two side by side: `build_page.py pack.toml --langs en,ht` builds the English and Haitian Creole page from the same pack as the English and Spanish one, with the same givens and checks. A lesson gives each line in each of the pack's languages, in its order, and a page says the ones it shows.

### L13. Pictures have no text alternative that says what they show

*Holds in part · rare · K-12 · found by: critic, last pass*

Each picture's aria-label gives only its range or a count: a plane gives its axis ranges with no points or lines, a number line its two ends, a scene or pick a count. A student using a screen reader cannot read the picture, while the labels of a clock and a shaded fraction state the answer.

**After the attempt to disprove it:** Some kinds of picture have no text alternative that says what they show: plane (only its axis ranges, no points, segments or lines), number line and number chart (only their ends), path (its range), and scene, pick, spinner, pattern and match (only counts). The pack has no way to supply one. Clock and shaded state their value, which on a reading question is the answer. bar\_graph, box\_plot, circle\_graph, line\_plot, shape, ruler, money, objects, ten\_frame, blocks, bond, protractor and solid labels do describe their data, and tables are real HTML tables.

**Example:** What are the coordinates of point A? A is at (2, 3).

**The run:** Figures.draw aria-labels: plane 'x -5 – 5, y -5 – 5'; line '0 – 2'; scene '2'; pick '3'; spinner '4'; clock '3:30'; shaded '3/5'.

**Today:** Describe the picture in the problem text, which then states the data twice.

**Since the audit (2026-12-08):** fixed. A plane's label gives its points and segments at their coordinates, a number line's its points and hops, a number path its numbers and a number chart the numbers round each one left out: `x -5 – 5, y -5 – 5; A (2, 3)`. On the worksheet, a label that would say the problem's own answer says "?" there: a clock to read is "?", the key says its time. Any picture but a table takes `alt`, what it shows in words in each of the pack's languages, which is said in place of the kit's label: for a scene, a spinner or things to match, and for a reading question that should describe the hands of a clock without the time.

## Probed and found covered

Kinds of problem the auditors ran and found fully covered, in their own words, by the slice each looked at.

### Pre-k to grade 2

- Counting objects, five and ten frames, number cards and tallies to one numeral, with choices or a write box (V.A.1, V.A.3, V.A.4, MA.K.NSO.1.1); colours aside
- Marking which ones with pick or a scene: circle, cross, box, colour, several marks at once (shape and colour sorting)
- Comparing two groups by pick or one-to-one match
- Add and subtract facts and word problems within 1000; missing number in any position; bonds and strips with one unknown (read with Number())
- Make ten: key ten\_frame \[7, "{}"\] (except that both counter colours look the same)
- Place value: blocks of hundreds, tens and ones, tens and ones read from blocks, ten more and ten less
- Number line: reading a point, placing a number with key points \["{}"\], a single hop, rounding to the nearest ten with rounded(n, 10) (45 to 50)
- Counting on from any start with number\_chart \[37, 42\] and missing numbers, key filled by the math engine
- Even or odd, true or false, and \<, \> or = as text, or a number sentence with show\_as math
- Fact families and all the ways to make n, as a list in any order
- Analog clock: reading, drawing the hands with key "{}", 5-minute hour-hand position (7:45)
- Counting bills; counting coins with known() values
- Tally, pictograph (with each) and bar graph reading: totals, the most, how many more
- Ordering 3 to 6 things by height or length with tall or long and a number mark
- Position words (under, between) and grid-map directions read from scene coordinates in a short check
- Perimeter of a grid shape from its corners; sides counted on a drawn polygon
- Arrays and repeated-addition equations; equal sharing with key objects \["{}", "{}", "{}"\]
- Halves, thirds and fourths shaded as equal strips or slices, with key shaded "{}"
- Cube, sphere, cone and cylinder to pick from; rolls or stacks via a hand table
- Drawing N dots as a checked problem: given n, key five\_frame "{}"
- Young sheets for grade 1 are allowed
- Column (vertical) addition can be typeset with LaTeX array in the text (MathJax tex-svg-full); not rendered here because MathJax loads from the network

### Grades 3 to 5

- Whole-number arithmetic and one- or two-step word problems (integer answers)
- Division with remainder as a mixed number (246 4/5) or 'R' text; remainders read in context (ceil/floor)
- Rounding whole numbers and fractions exactly with rounded() (when no trailing zero is needed), and estimating by rounding
- Fraction and mixed-number arithmetic: like and unlike denominators, whole × fraction, fraction × fraction, unit fraction ÷ whole; show\_as fraction/mixed
- Decimal addition and subtraction, × and ÷ by 0.1 and 0.01, one tenth or hundredth more or less; money answers with $ (single amounts)
- Compare (\<, \>, =), true/false equations, even/odd, multiple-of, prime/composite as text
- Missing number in an equation; factors and factor pairs as unordered lists
- Unit conversions inside one system with known() facts
- Rectangle area and perimeter, unknown side; area and perimeter of rectilinear shapes from corners (shoelace, about 4 lines)
- Rectangular prism volume with box (fill layer/full, '?' height)
- Reading a 12-hour analog clock to the minute; protractor 0-180; ruler to 1/8 in or mm; US coins and bills
- Reading bar graphs, whole-symbol pictographs, tally charts, circle graphs, tables, line plots with fractions
- Median, mode (several modes as a list, 'no mode'), range, mean, including fraction data (a few lines each)
- Number lines with fractions, mixed numbers, decimals to thousandths, whole numbers under 10,000; one plotted point with '{}' on the key
- Plotting or reading one first-quadrant point
- Input-output rule as an expression with P (3n + 2)
- Angle kind from its measure; triangle kind from given sides; unknown angle read from scene arcs; reflex arc in a scene
- Strip (tape) diagrams; shaded bars and circles up to 24 parts and 4 wholes; equivalent fraction with the missing numerator
- Place-value chart as a table (thousands to thousandths)
- All of the above give the same result on the command line and in sval, well under the time limits

### Grades 6 and 7

- Arithmetic on integers, fractions, mixed numbers (negative too) and terminating decimals; order of operations with exponents; powers of rationals (F.pow)
- Evaluating expressions at values (P.at); expanding and simplifying with integer or fraction coefficients in canonical form; equivalent-or-not (P.eq); taking out a GCF in one letter (6(2x + 3), -4(x - 3), 2x(x + 4))
- One- and two-step equations with rational solutions stated as a number; testing a set of values against an equation or inequality (list, any order)
- GCF and LCM as numbers (short loop, or a / F(a,b).n); quotient and remainder as text
- Ratios as a fraction or a:b text built from F (2- and 3-part); unit rates; percent of, part, whole; percent change (negative too), percent error, tax, tip, simple interest with rounded() and money/percent
- Repeating decimal to fraction (F(rep).div(F(100).sub(1)))
- Unit conversions within and across systems with known(), temperature, rounded results; compound-unit text answers
- Areas of triangles, parallelograms, trapezoids and composite polygons with the shape picture (halves); distance and area from plane points
- Circle circumference and area in terms of π, with 3.14 or 22/7, rounded; radius from circumference or area; cylinder surface area and volume with the cylinder picture (decimal radius, units)
- Scale factors, scale drawings and real area from map scale; two shapes in a scene for a scale copy (check reads them)
- Mean, median, mode(s), range, IQR, MAD and outliers as numbers (with hand-written code); reading box plots, line plots, histograms (joined bar graph), circle graphs and spinners from figure; circle graph sector degrees with known(360)
- Theoretical and experimental probability, compound events by enumeration, sample space as an unordered list, likelihood words, '1 in n', predictions from a sample
- Plotting one number on a number line on the key with "{}"; inequality boundary number with "{}"; hops for absolute value distance; plane with points, segments and lines for proportional graphs and reading k
- CLI and in-page native runs gave identical outcomes on all ~150 probes (the sval interpreter could not be run offline)

### Grade 8 and high-school number

- Integer-exponent evaluation with rational bases (2^-3·2^5, (2/3)^-3) and rational exponents with rational results (27^(2/3), 16^(-3/4), 32^0.4)
- Power-form answers ('write as a single power' 5^{-4}) as a one-line hand string
- Order of operations with exponents, square roots and cube roots of perfect cubes
- Square roots: simplify, rationalise a one-radical or conjugate denominator, (√8)^3 = 16√2 via root products
- Estimating a square root between two integers or to a decimal place (rounded(root(50), 0.1))
- Ordering mixed rational and single-radical numbers as a hand-joined text string
- Multiplying linear expressions with fraction coefficients; products and powers of monomials with whole exponents; two-letter products
- Factoring out a one-letter GCF (fraction or negative GCF) and a common binomial factor
- Multi-step linear equations with rational coefficients; no solution / infinitely many via a one-line branch
- x^2 = n and x^3 = n with rational or one-radical solutions, stated as a list
- Slope from a table, graph or words; slope-intercept equation via 'y = ' + P(m, b) with fraction slopes
- Is a relation a function, domain as a list or set, function evaluation f(a)
- Pythagorean theorem: whole-number, exact-root and rounded sides; distance between two points
- Triangle inequality range (hand string), polygon interior-angle sums and sides from angle with known(180)/known(360)
- Theoretical probability of repeated events as fraction or percent; predictions from probability
- Scientific-notation 'how many times bigger' as a plain number
- Vector magnitude, dot product, angle between vectors (rounded, known(180)), cross product and sums as hand ⟨⟩ strings
- 2×2 and 3×3 determinants by formula
- Sheet pictures: scatter plot of ≤12 points with a line of fit, two-way table, lines and polynomial curves on a plane, number line with shaded inequality, complex-plane axes named Re/Im
- Timing: hand-written matrix, elimination and least-squares checks run in under 0.5 ms natively, well inside the page budget

### High-school algebra

- Adding, subtracting and multiplying polynomials, in one letter or two, with fraction coefficients (AR.1.3, 1.6)
- Binomial expansion, one of its terms, one of its coefficients, and two-letter binomials (AR.1.10)
- Factoring in one letter with rational roots: GCF, trinomials with a leading coefficient, perfect squares, sum and difference of cubes, grouping, negative leading coefficient, fraction in front (AR.1.7)
- Remainder theorem and the factor test (AR.6.2)
- Multi-step linear equations, and 'no solution' as words (AR.2.1)
- Quadratic and polynomial equations with rational roots or one square root, rounded roots, 'no real solution', and an irrational leftover quadratic in a cubic (AR.3.1, 6.1)
- Radical, rational and absolute-value equations that drop extraneous roots by testing (AR.4.1, 7.1, 8.1, 5.2)
- Exponential equations through exact logs, and log equations with an extraneous root (AR.5.1, 5.2)
- Exponential and log models rounded: compound interest (yearly, monthly, continuous), doubling time, half-life, pH, Richter ratio (AR.5.7, 5.9)
- Growth or decay as words, and the percent rate when stated as a decimal (AR.5.3)
- Sequences and series as numbers: nth term, which term, arithmetic and geometric sums, infinite sums, repeating decimals; the arithmetic explicit rule as a polynomial in n (AR.10.1-10.4)
- Quadratic through three table points (a short P loop) or from intercepts in standard form; line or parabola equations read from a pictured graph (AR.2.2, 3.4, 3.5)
- Vertex, axis, average rate of change, excluded values, asymptotes x = a and y = b as text (AR.3.6, 8.2)
- Projectile landing time and greatest height with decimal coefficients (AR.3.8)
- Rationalizing denominators, and sums of like square roots
- Composition f(g(x)) through P.at({ x: ... })
- Plane pictures of lines (vertical ones included), polynomials of degree 4 or less, V shapes through points, points with fraction coordinates; number-line shading with fraction endpoints and unions

### High-school functions and trigonometry

- Evaluating function notation at numbers: polynomial, rational, radical (exact root), absolute value, exponential with whole or fractional base, piecewise, greatest integer; also f(√2) for a polynomial
- Sums, differences and products of polynomial functions; composition and f(a+1) through .at({ x: g }); even/odd test of a polynomial; checking inverses by composing
- Average rate of change from an equation or table; limits at infinity of rational functions from leading coefficients
- Classifying linear, quadratic or exponential from a table read off the figure; whether a relation is a function; when an exponential overtakes a linear (loop)
- Vertex, extreme value, exact zeros and intercepts of quadratics (as numbers, or joined into text)
- Inverse of a linear function in the engine's expanded form; inverse values f^-1(k) in context
- Right-triangle sides and angles rounded with Math and known(180); law of sines and law of cosines rounded; ambiguous case as a list or 'no triangle'; SAS area rounded or exact; exact law of cosines when the cosine is a given fraction
- Trig ratios from triangle sides (fractions, rationalized roots); Pythagorean identity with quadrant sign; double and half angle from a given ratio; cos(arcsin(3/5))
- Degrees to radians and back, arc length, sector area, coterminal angles exact in π; period and b exactly in π; amplitude and midline values; zeros of sin(bx) as multiples of π; Ferris-wheel times rounded; degrees-minutes-seconds as text
- Polar to rectangular with roots (list or text) and rectangular to polar rounded; number of petals of a rose; eliminating a parameter to a polynomial y in x
- Arithmetic nth term in expanded form; finite and infinite geometric sums; sigma sums
- All of the above confirmed the same in the page's sval interpreter (except the ES2020-syntax and BigInt cases)
- A degree-axis trig graph drawn from hand points validates and builds (the curve is unchecked)

### High-school geometry

- Angle measures from vertical, supplementary, corresponding and alternate angles, and solving for x in angle or segment expressions (known(180) and known(360) for the sums)
- Triangle and polygon angle sums, exterior angles, interior angle of a regular n-gon given as a number
- Circle angle and arc rules: inscribed, central, angles outside or inside a circle, including half degrees shown as decimals
- Intersecting chords, secant-secant and tangent-secant lengths, including a quadratic's positive root and a root with a radical
- Similar figures: missing side by proportion, scale factor as a fraction, cube root of a perfect-cube volume ratio
- Midpoint, point dividing a segment in a ratio, and image under a dilation about any centre, as joined text
- Translation rule read from figure points, rotation rule as joined text, and congruence criterion and statement worked out from the given parts (order fixed by the wording)
- Classifying triangles and quadrilaterals from coordinates, and polygon area by shoelace from figure.points (hand code)
- Distance as an exact root, distance from a point to a line in rationalised form, eccentricity, foci with ± as text
- Exact π answers: area, volume, arc length, sector area, radians, composites a + bπ, sphere and cone volumes (with known())
- Exact radical answers: regular hexagon area, special right triangles; rounded answers from Math for trig areas, regular polygon areas and perimeters
- Exact and rounded answers together as a list (16π, 50.27)
- Equations of lines, circles and conics as hand-built strings (works, with the caveats listed)
- Transformations on the plane: figure and image from segments and named points (the sheet; the key is not checked)
- Triangle with side labels and a dashed height; cylinder, cone, sphere, square or rectangular pyramid and triangular prism with labels and a slant consistency check
- Net of a box as scene polygons: a check can read the drawn polygons and compute the surface area
- Two flat shapes side by side in one scene (not to a shared scale)

### High-school data and probability

- Mean, including a weighted mean from a frequency table read from a table figure (exact F, printed as decimal)
- Median, IQR, range and outliers by the 1.5 x IQR rule, from data read from the picture, with the comparator and rule written by hand
- Population and sample standard deviation kept exact with root(F) and then rounded (root size limit not reached by realistic data), or worked with Math.sqrt and rounded
- z-scores (exact or rounded) and empirical-rule percents when the problem states 68-95-99.7 (percent shown via show\_as with the answer stated as a decimal)
- Joint, marginal and conditional probabilities from a two-way table figure, and 'independent / not independent' decided by the product rule as text
- Addition and multiplication rules, draws without replacement, probability fractions reduced
- Binomial P(X = k) and P(at least one) exact with F, then rounded; binomial SD exact (\\frac{\\sqrt{210}}{10}) or rounded
- Expected value as a single money, fraction or decimal answer, negative money printed -$0.25; comparing strategies as text
- Counting with an F loop (nCr, multinomial arrangements), card-hand probabilities as fractions
- Margin of error with known('1.96') or 1/sqrt(n); sample-size ceiling; MOE as twice the SD of simulated proportions read from a dot plot
- Correlation r, slope, residual and prediction as rounded decimals (with hand formulas)
- Odds as text '3:5'; outcomes as a list of ordered pairs; an empty event as words
- Single box plot (whole or decimal scale), dot plot up to 40 values, histogram up to 8 whole-count bins with a '{}' bar on the key, scatter up to 12 points with a fitted line drawn through two on-plane points, residual plot, two-way table up to 6x10 including relative-frequency cells, a quadratic fit curve with decimal coefficients
- Command line versus the sval interpreter: every check above gave the same result in sval (BigInt literal excepted, already known); inverse-normal checks took about 0.2-0.3 s each and a 7-problem pack with cross\_checks about 1 s

### High-school finance, logic and discrete

- Simple, compound and continuous interest, future and present value, to the cent: exact F or Math.exp with rounded, show\_as money
- Loan and mortgage payment formula, total paid, and balloon balance by a 360-month loop with interest rounded each month (0.44 s in sval)
- Effective annual rate, percent gain, weighted portfolio return and CAGR, stated as decimal fractions with show\_as percent
- CPI and inflation-adjusted price as rounded decimals; break-even units; net worth with negative money
- Insurance out-of-pocket with deductible, coinsurance and cap; tax by brackets; average-daily-balance finance charge; declining-balance depreciation
- Exchange-rate conversion as a number, and the inverse rate to 4 places
- Truth value, tautology, equivalence and validity by a truth-table loop in the check (text answer); truth table with LaTeX headers drawn as a table
- Counting: nCr with F, multinomial with a word given, inclusion-exclusion (3 sets), power-set size, mod of nonnegative numbers
- Sequences: arithmetic explicit formula with P("n"), finite and infinite geometric sums, sigma evaluation, Tower of Hanoi recursion
- Game theory: 2x2 mixed strategy as a fraction; payoff matrix and preference schedule as tables
- Integer answers of discrete algorithms (election winner, minimum spanning tree weight, critical path length, first-fit decreasing bin count) once the algorithm is written in the check
- Bin packing drawn as strips; cash-flow timeline as a number line with short labels; price line graph with numbered months
- Binary and hex answers as text

### High-school calculus

- Limits by direct substitution into polynomial or rational functions (exact fractions)
- Limits at infinity of rational functions from degrees and leading coefficients; ±∞ and 'does not exist' as text built from a computed condition
- One-sided limits of piecewise functions at the break (a number or 'does not exist')
- Squeeze-theorem limits with polynomial bounds (each bound evaluated at the point)
- Finding k that makes a piecewise function continuous (roots of a polynomial in the letter k)
- Riemann sums (left, right, midpoint) from a polynomial formula or a table, exact or rounded; trapezoid rule from a table with unequal widths
- Net change and integral-property arithmetic from given integral values
- Chain and product rule values from a table of f, g, f', g' (the check reads figure.table)
- Composition of polynomials, e.g. FTC part 1 with a polynomial integrand (at({x: poly}))
- Once the check carries a hand derivative or antiderivative loop, polynomial MVT c, absolute extrema with radicals, area between curves with irrational limits, washer volumes (fraction times π), equilateral cross-sections (fraction times √3), total distance, average value, position from velocity with an initial condition, and an inverse-function derivative when f(x) = b has a root that is a fraction: all exact, identical in sval
- Euler's method with exact fraction steps; Newton's method on polynomials
- Exponential growth and decay values, half-lives and non-polynomial optimisation as rounded decimals (Math plus rounded)
- The slope of a differential equation at a point
- Geometric series sums and Taylor remainder bounds as fractions
- A whole 15-problem calculus pack runs in 0.7 s in the page's interpreter; MathJax (full build) typesets \\int, \\lim, \\infty and \\ln in text and keys
- A plane can carry polynomial curves up to degree 4, a tangent line through two (fraction) points, and one answer number written as '{}' in a point, coefficient or label

### Answer forms

- negative integers and negative fractions
- proper and improper fractions (any stated form, printed reduced), mixed numbers including negative
- terminating decimals without significant trailing zeros
- money under $1,000, negative money, cents as integer with a unit
- percent stated as the fraction with show\_as percent, and rounded percents (33.3%)
- rounded decimals via rounded(), including roots and pi
- probability as a fraction or rounded decimal; odds as text
- single square roots, rationalized denominators including binomial denominators, products of roots
- degrees to radians as multiples of pi, arc length in pi
- polynomials in one or several letters with whole or fraction coefficients (expand, simplify, compose, linear inverse)
- factored polynomials in any factor order; real roots including irrational quadratic roots, as an unordered list
- 'no solution', 'all real numbers', 'no real solution' via branching
- arithmetic sequence explicit term as a polynomial in n; nth term values
- factorials, permutations and combinations with F or small numbers
- mean, median, mode(s), MAD and rounded standard deviation (short code)
- unordered sets of numbers or letters (modes, prime-factor list, several right multiple-choice letters)
- multiple-choice letter, true/false as text, a comparison sign, single-language word answers
- time 3:05 drawn on a clock key, quotient with remainder, ratio a:b (with hand formatting)
- vector magnitude, 2x2 determinant, definite integral of a polynomial
- units per language via \[problem.unit\], Unicode compound units (cm², m/s)
- dates via new Date(y, m, d) in both runtimes

### Pictures

- Lines through two points, polynomials up to degree 4 (fraction or decimal coefficients), absolute value as straight pieces, and systems of two lines on the plane. Checks read slope, intercept, vertex and intersection from figure.lines or figure.curves.
- Points on a plane, named. The check reads them for distance (root(29)), midpoint and transformed coordinates. A key point at one coordinate from "{}" (x-intercept 3/2).
- Number lines: integers, fractions, mixed numbers, decimals to 0.001, hops, one-variable inequalities as rays or stretches with open or closed ends (up to 3). A key point drawn at the answer.
- Strip (tape) diagrams up to 3 rows with brackets for totals, and comparison rows.
- Shaded fraction bars and circles up to 24 parts and 4 wholes, and comparisons. Key shading from a fraction answer (a decimal answer is refused).
- Tables (input-output, ratio, truth tables, place-value charts) up to 6×10, with LaTeX in cells. Key cell from "{}".
- Whole-number bar graphs (joined bars for histograms, flat, double or triple bars with a legend), line plots with fractions or decimals, five-number box plots, whole-number circle graphs, tally charts, pictographs with whole pictures. Key bar, mark, value or part from "{}".
- Objects up to 20 (colours, sizes, scatter, crossed out), ten frames, five frames, number cards, number paths, hundred charts with missing or shaded numbers, number bonds, base-ten blocks to 999. Key counts from "{}".
- 12-hour clocks to the minute, two clocks in a scene for elapsed time, key hands from "{}". Coins (penny to quarter) and bills. Rulers in halves, quarters, eighths and tenths with things to measure, key length from "{}". Protractor readings, key angle from "{}".
- Cylinders, cones, spheres, square or rectangular pyramids, isosceles triangular prisms, and boxes with whole edges up to 20. A slant height is checked against height and radius. Key measurement from "{}".
- Polygons on or off a grid with side labels and dashed heights. Area and perimeter read from corners (shoelace, hypot) confirmed.
- Young-sheet pictures answered on the picture (pick, match, pattern, marked objects and scenes), with the key marked from the checked answer. "Draw 4 dots" as a non-open problem with key five\_frame "{}".
- Spinners with up to 8 equal parts. Complex numbers plotted as points on Re and Im axes. A Riemann sum with up to 5 outlined rectangles computed from the curve's coefficients. A fuzz of 9,650 accepted figures drew without NaN or errors, apart from the 10,000-label number line.

### Wrong answers that pass

- A check that only writes the answer down, such as return (48);, is refused
- A cross\_check equal to the check up to whitespace is refused
- A trap that gives the right answer is refused
- A float returned as the answer (0.3 - 0.2) is refused
- rounded() on a float too near a half (1.005 to hundredths) is refused; rounded(F("1.005"), 0.01) gives 1.01
- An unstated fact that matches no stated digit or layout number (7 days in a week) raises look
- A single unstated number typed on the key picture raises look (strip label 13 where the answer is 18)
- The answer typed on the key picture where {} belongs is refused by pack\_file
- {kept.x} in a problem's text is refused; given.x read without a given is a note
- A stated answer that differs from the check's value fails, so a disagreement between head and code shows
- A false story S.confirm(false) stops the story; a lesson's k.confirm demands exactly true

### Where checks run

- Syntax that sval (ES2019) and the command line both accept: exponent operator on numbers, spread, object spread, destructuring (including in for-of), arrow functions, let/const, classes with static methods, getters/setters and super, extending Error and Array, tagged templates, default and rest parameters, generators and yield\*, for-of, for-in, labeled break/continue, optional catch binding, async functions, computed keys, Symbol.iterator, Map/Set spread, matchAll, and regex lookbehind, named groups, \\p{} and the s and y flags
- Newer built-in methods such as flat, at, fromEntries, toSorted, Object.groupBy, Set.union and iterator helpers: they work in Node 24 and Chrome 158 (older teacher browsers not testable here)
- Values crossing the worker boundary: fractions, roots, pi, polynomials, factored forms, lists, kept values in every form (fraction, root, polynomial, factored, text, percent), known numbers and math traps come out the same on the command line, in the native page and in sval, and the key typesets them
- A page opened from file:// in Chrome checks natively in a blob worker, and so does a page inside a sandboxed iframe with an opaque origin
- Artifact-like CSP: checks fall back to sval and confirm; a blocked blob worker falls to the 'could not be checked' path
- A check that never ends is stopped (2 s on the command line, 5 s in the page); an endless promise chain does not hang the command line
- Frozen given is refused the same way in all three runners
- Key pictures that take {} are validated with the stated answer substituted in, so a misfit answer is refused before the page
- Printing: only the tab on show prints, the math SVGs print, and a failing pack prints only its message
- Kit helpers (root of 12-digit numbers, factored, roots, log) run at native speed even in sval
