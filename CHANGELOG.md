# Changelog

## Unreleased

- The repo carries an algebra library for the gaps the kit's own engine cannot close: the Compute Engine 0.212.0 (MIT), compressed, in `web/vendor/`. `tools/get_algebra.py` makes the copy from npm's release and checks it, `tools/check.py` runs that check, and `web/algebra.mjs` loads it on the command line with no network. No answer check calls it yet, pages do not load it, and the skills do not carry it. Three tests do, as a second opinion: they have the library work out thirty of the engine's exact numbers, 391 of its exact sines, cosines and tangents, and eleven of its complex numbers another way, and compare.
- Added exact numbers with more than one root or π in them, in the kit's own engine. A check's number can hold two different roots at once (`root(41).add(root(26))`), π beside a root or itself (`PI.mul(root(3))`, `PI.pow(2)`), a cube root or any root up to the 60th (`root(20, 3)`; `F(5).pow(F(3, 4))` is the fourth root of 125), the root of a number that has a root in it (`root(F(3).add(root(8)))` is 1 + √2, and `root(F(4).add(root(8)))` stays √(4 + 2√2)), and π or roots under a fraction (`F(10).div(PI.mul(2))` is 5/π, and `F(1).div(root(2).add(root(3)))` is √3 − √2). Every root comes out simplified, like roots combine (`root(16, 3).add(root(54, 3))` is 5∛2), and two such numbers are compared exactly, with no rounding: `root(10).gt(PI)`. These used to stop with "Cannot add √41 and √26 and stay exact", "Cannot multiply π by π", "is not a fraction" and "Cannot divide by a number with π in it".
- A stated answer with roots or π in it matches however it is written out: its terms in any order, and a fraction in front or over all. `16\pi + 64`, `\frac{25}{4}\pi`, `6.25\pi`, `2\pi - 4` and `\frac{\sqrt{5} - 1}{2}` used to be refused for their order or their fraction. It still has to be written out: a root with something left to take out (`\sqrt{12}`, `\sqrt[3]{54}`, `\sqrt{3 + 2\sqrt{2}}`), like terms left apart, a fraction not in lowest terms (`\frac{10}{2\pi}`) and a root of a number below the line (`\frac{6}{\sqrt{3}}`) are refused with what the check gives.
- `F(8).pow(F(1, 2))` is 2√2, where a power that is not a fraction used to be refused. Roots and π have `pow` and `toNumber()`, and `sum()` adds roots, π and polynomials as well as fractions. "The cube root" in a problem's words states the 3 that `root(n, 3)` writes. Math typed with plain marks reads `∛20`, `∜5` and `π^2/2` (π squared, over 2).
- What these numbers do not do: the root of a sum is taken apart only where it comes out as square roots, so `root(PI.add(3).pow(2))` stays √(9 + 6π + π²). It is still proved to be π + 3 where the two are compared or the answer is stated. A number with two such roots in it can be refused with "Too close to tell which side of zero ... is on", and dividing by a number with many different roots in it is refused. Nothing is guessed from digits.
- Added complex numbers, in the kit's own engine. `I` is i and `Complex(3, 2)` is 3 + 2i, each part an exact number: a fraction, or a number with roots or π in it. They add, subtract, multiply, divide and take whole powers, and a result with no imaginary part left is the real number again. `conj()`, `abs()`, `re()`, `im()` and `arg()` give the conjugate, the size, the two parts and the angle. `Complex.root(-12)` is 2i√3, the square root of any number, and `Complex.polar(2, PI.div(3))` is 1 + i√3. `P(1, -2, 5).complexRoots()` is every root of a polynomial, 1 − 2i and 1 + 2i, where `roots()` stays the real ones. A stated answer matches written out as a + bi in any usual way: `\frac{1}{2} + \frac{5}{2}i`, `\frac{1 + 5i}{2}`, `0.5 + 2.5i`, `2\sqrt{3}i`. A quotient left undivided, a power of i and `\sqrt{-12}` are refused with what the check gives. `root(-4)` is still refused, and its message names `Complex.root`.
- Added exact sines, cosines and tangents. An angle is a number in radians, `PI.div(6)`, and `degrees(30)` is the same angle; `inDegrees()` goes back. `sin`, `cos`, `tan`, `sec`, `csc` and `cot` are exact at every multiple of 3° and at those halved once or twice: `sin(PI.div(3))` is √3/2, `cos(degrees(15))` is (√6 + √2)/4 and `tan(PI.div(8))` is √2 − 1. `asin`, `acos` and `atan` give the angle back, and only when its sine, worked out exactly, is the number given: `asin(F(1, 2))` is π/6. Any other angle or number is refused with the decimal way to do it, and so is `sin(30)`, since 30 radians is not 30°.
- Added every solution of a trigonometric equation. `asin.all(F(1, 2))` is every angle whose sine is 1/2, and `acos.all` and `atan.all` go the same way; each takes a list too, such as the roots of a quadratic in sin x. `.within(0, PI.mul(2))` lists the ones with 0 ≤ x < 2π, `.add`, `.sub`, `.mul` and `.div` move and scale them (`asin.all(F(1, 2)).div(2)` is every x with sin 2x = 1/2), `.and()` joins two, and `.inDegrees()` turns the whole into degrees. Returned whole it is the general solution, π/6 + 2πk and 5π/6 + 2πk, and `Every(start, step)` builds one outright. A stated general solution matches when it names the same set of angles: the families in any order, `2k\pi` or `2\pi k`, any letter, `x =` in front, `\pm \frac{\pi}{3} + 2\pi k` for two families, two families where one would do, and `k \in \mathbb{Z}` or `\text{ for any integer } k` after. One in degrees carries its degree signs: `30° + 360°k`.
- Two answers that differ by a sign can be stated as one, with `\pm` or `±`, wherever a check returns a list or a set: `1 \pm 2i`, `\frac{-1 \pm \sqrt{5}}{2}`, `\pm 7`. Math typed with plain marks typesets `±`, `°`, `∈` and `ℤ`, and stacks π over a number (`5π/6`), in an answer and among words. Read as plain words, what follows a fraction keeps a space, so `\frac{5}{2}i` is 5/2 i and not 5/2i.
- Added what is done with a polynomial, in the kit's own engine. Long division: `p.quotient(d)`, `p.remainder(d)`, and `p.dividedBy(d)` for the whole answer, x² + 2x + 5/(x − 2), stated that way or as `x^2 + 2x R 5`. Zeros that repeat: `p.multiplicity(3)`, and `factored()` and `roots()` now take a factor that repeats whatever its degree, so (x² + 3)² and the zeros ±√2 of (x² − 2)² come out where they were refused. Parts: `.degree()`, `.leading()`, `.constant()`, `.coef()`, `.termCount()` and `.name()` for `cubic trinomial` (`.name("es")` in Spanish). Calculus: `.derivative("y")` in one letter of several, `.integral()` for every antiderivative with its `+ C`, `.turningPoints()`, `.maxima()`, `.minima()`, `.inflections()`, and for a quadratic `.vertex()` and `.vertexForm()`. Limits of a polynomial or of one over another: `limit(f, 2)` exact at a hole, `limit(f, Infinity)` far out, `limit(f, 3, "-")` from one side, with `\infty`, `-\infty` and `does not exist` as answers; `asymptotes(f)` gives the vertical, horizontal and slant ones as equations, and `holes(top, bottom)` the points. `nthTerm([4, 11, 22, 37, 56])` is the rule 2n² + n + 1, and refuses terms that do not show a polynomial rule. `factorial`, `choose` and `arrange` take a letter: `factorial(n.add(1)).div(factorial(n.sub(1)))` is n² + n. `.at({ x: 3 })` keeps the letters it is not given, where it stopped for want of a value, so with an expression for a letter a difference quotient is `f.at({ x: x.add(h) }).sub(f).div(h)`. `.pow(-2)` is one over the square. `sigma(P("i").pow(2), "i", 1, P("n"))` adds up a polynomial in a counting letter, as a formula in n or as a number, so 1 + 2 + … + n is `\frac{n(n + 1)}{2}` and a Riemann sum is one fraction in n whose `limit` far out is the area.
- Added complete factoring, in the kit's own engine. `factored()` factors a polynomial all the way over the whole numbers, whatever its degree and with one letter or several. In one letter a quartic or higher with no zero that is a fraction used to stop with "what is left has degree 4 and no root that is a fraction": now x⁴ + 5x² + 4 is (x² + 1)(x² + 4), x⁴ + 4 is (x² − 2x + 2)(x² + 2x + 2) and x⁶ − 64 is (x + 2)(x − 2)(x² − 2x + 4)(x² + 2x + 4). In several letters it used to stop with "Cannot factor a polynomial in x and y: that takes one letter": now 12x²y + 18xy² is 6xy(2x + 3y), 4x² − 25y² is (2x + 5y)(2x − 5y), x² − 2xy − 15y² is (x + 3y)(x − 5y), 8x³ + 27y³ is (2x + 3y)(4x² − 6xy + 9y²), 3ax + 6ay − 2bx − 4by is (3a − 2b)(x + 2y) and a² + b² + c² + 2ab + 2bc + 2ac is (a + b + c)². Each factor left does not factor with whole numbers, and the factors are multiplied back before they are handed over.
- `factored` takes a word for how far to go. `factored("gcf")` takes out only what every term shares, 6x(x² − 4). In one letter `factored("reals")` goes on to factors with a root in them, (x + 2√3)(x − 2√3) and (x − 1 + √2)(x − 1 − √2), and `factored("complex")` to the letter less a number every time, (x + 3 + 2i)(x + 3 − 2i). A stated factoring matches as those factors and no others, its brackets in any order and each either way round, and a bracket with a root or i in it has its number written out in simplest form.
- `roots()` and `complexRoots()` work from the complete factoring, so they reach past a quadratic factor: the four zeros of x⁴ − 7x² + 10, the cube root 3∛2 for x³ = 54, a fourth root, √3 + √2 for x⁴ − 10x² + 1, and −2 alone for x⁵ + 32, whose other factor is never zero. `complexRoots()` gives the roots of 1 and of any number where their angles are kept exact, and lists them in one order: the real ones, then by real part and imaginary part, so the roots of x⁴ + 5x² + 4 are −2i, −i, i, 2i. Refused with the reason: a factor that cannot be factored and whose zeros are not written with roots (x³ − 3x + 1), an angle that is not kept exact (the seventh roots of 1), `"reals"` and `"complex"` in more than one letter, and a polynomial too large to factor (one letter past degree 160; several letters whose degrees, each plus one, multiply to more than 161).
- A form a check builds takes polynomials and exact numbers as its parts: `p.as(Product(P(1, 2), P(1, -2)))`, `Product(found)` for a list of factors, and `Product(Sum("x", root(2)), Difference("x", root(2)))`. So a second way that finds factors one at a time hands them back as a product, stated in any order. `.as()` multiplies a form with a root in it out and compares it like any other, and sets a form with i in it beside a polynomial in one letter by its value, worked out exactly at enough whole numbers to tell the two apart.
- Added π or a root beside a letter, in the kit's own engine. A polynomial takes any exact number in front of a letter: `P("r").pow(2).mul(PI)` is πr², `P("s").pow(2).mul(root(3)).div(4)` is (√3/4)s² and `P("x").mul(root(18))` is 3√2x, where each used to be refused with "not a root or π". They add, multiply, take powers, divide, take a value, a derivative and an integral exactly, so (x + √2)(x − √2) is x² − 2. One over another is in lowest terms with no root left below: 2πr over πr² is 2/r, x over √2y is √2x/(2y), and V = πr²h solved for h is h = V/(πr²). `Line`, `Equation` and `.where` take a root or π among their numbers. `factored()` puts in front the number every term holds (2πr(h + r), π(R + r)(R − r), (2 + π)r), and `roots()` solves degree 1 and 2 exactly (±5√2/√π for πr² = 50). A stated answer matches in its usual writings, `\frac{4\pi}{3}r^3`, `\frac{4}{3}\pi r^3`, `\frac{4\pi r^3}{3}`, `3x\sqrt{2}`, `(2 + \pi)r`, and not with a root unsimplified, a fraction not in lowest terms, a root left below, a decimal, or π dropped. A fixture pack of twelve checked problems covers it, in pytest and in the browser, and a new test sets 172 values beside the Compute Engine's.
- `factored("reals")` writes a factor with a root beside its letter, where it used to refuse: x⁴ + 1 is (x² − √2x + 1)(x² + √2x + 1), x³ − 2 is (x − ∛2)(x² + ∛2x + ∛4), and x⁶ + 1 and x⁵ − 1 factor all the way. `.as()` takes a form with a root beside a letter in any number of letters, and says what a wrong form comes to: "it comes to x² + √3x − 6". A factor whose number has several terms is stated a term at a time or with the number as one, `x^2 + \frac{1 - \sqrt{5}}{2}x + 1`. `asymptotes` writes a vertical asymptote at a root, x = −√2 and x = √2 for 1/(x² − 2), where it was refused.
- What changes with it: a polynomial whose number has several terms is written and counted a term at a time, so (2 + π)r prints `2r + \pi r` and is a binomial. Work that is done in whole numbers and fractions refuses a root or π beside a letter by name: `roots()` past degree 2, `factored()` of what is left once the shared number is out, `quotient`, `remainder`, `turningPoints`, `vertex`, `multiplicity`, `limit`, `asymptotes`, `holes` and `standard()` of an equation. A limit, an asymptote or a hole that is refused names the fraction as it is written. A root or π read where the engine takes a fraction now stops with "This takes a whole number or a fraction, and √2 is neither", in place of going on with nothing.
- Added Greek letters, and letters with a number below. `P("\\theta")` or `P("θ")` is a letter like any other, stated `\theta` or `θ`; `\varphi` and `\phi` are one letter; `P("x_1")` and `P("v_0")` are their own letters. `.at`, `.solvedFor`, `.derivative`, `Sum`/`Product`/`Power`, an interval and an inequality take them. An expression is written with its Latin letters first and its Greek ones after (rθ), and Δ before them all (Δx), and is stated in any order. `P("\\pi")` is refused, since π is the number `PI`. So is a name whose backslash was written once: `"\theta"` is a tab and then heta, `"\nu"` a new line and u, which used to come out as the letter u. Read as plain words, a Greek letter is its own mark and π has no space after it: rθ, Δx, 4πx^2.
- A given written into math prints as the expression reads. In front of a letter, a bracket, a root or π a 1 is left out and −1 is a minus sign, so `{given.a}x^2 + {given.b}x` with 1 and 5 prints x² + 5x where it printed 1x² + 5x. A number below zero stands in brackets after a sign of operation, after what it multiplies and before a power: 5 + (−3) where it printed 5 + -3, and (−3)² where it printed -3², which reads as −9. A fraction before a power and a number in scientific notation beside × or ÷ stand in brackets too. A kept value that is one number or one expression prints the same way, and a kept sum stands in brackets where it is multiplied, divided, taken away or raised to a power: `2{kept.sum}` prints 2(x + 1) where it printed 2x + 1. A given under a root of any order is the whole number: `\sqrt[3]{given.n}` with 243 prints ∛243, where the root took the 2 alone. A 0 in front of a letter, which prints a term that is not there, is reported by `check_answers.mjs`. A pack that wrote brackets itself, or a sign and the size of the number, prints as before. A kept value still stays out of the problem's text.
- Added functions of a letter, in the kit's own engine: an answer that is not a polynomial. `sin`, `cos`, `tan`, `sec`, `csc`, `cot`, `asin`, `acos` and `atan` take an expression as well as an angle, so `sin(P("x").mul(2))` is sin 2x, where it was refused with "sin takes a number". `ln(x)` is the natural log and `log(x, 2)` the log to a base, `exp(x)` is eˣ and `E` is e, `pow(2, x)` is 2ˣ, `root(x)` is √x (`root(x, 3)` its cube root), `x.pow(F(3, 2))` is x√x, and `abs(x)` is |x|. They add, multiply, divide, take powers and values like a polynomial, stand on a side of an `Equation`, and come out simplified: sin²x + cos²x is 1, tan x · cos x is sin x, `ln(E.pow(2))` is 2, `root(x.pow(3).mul(12))` is 2x√(3x). A letter under a root or in a log is taken to be above zero. `.at()` gives the exact value where there is one, `sin(x).at(PI.div(6))` is 1/2, and leaves ln 2 as it is.
- Added the calculus of these functions. `.derivative()` takes the product, quotient and chain rules. `.integral()` is every antiderivative with its `+ C`: powers and roots of x, 1/x, eˣ and aˣ, sines and cosines, substitution of a line or a power of x, parts with eˣ, sin x, cos x or ln x, and partial fractions, which give logs and an arctan. Each is proved by taking its derivative before it is handed back, and what is past that is refused by name. `.integral(a, b)` is the exact area, 3 ln 3 for 3/x from 2 to 6; it refuses an area across a place where the function breaks off, takes `Infinity` as an end and says when an area grows without end. `limit(f, 0)` is exact for these too: sin x / x is 1 and (1 + 1/x)ˣ far out is e. `zero`, `zeros`, `minimum`, `maximum`, `derivative(f, at)` and `integral(f, low, high)` take them for decimals.
- `Equation(...).solvedFor("x")` undoes a power, a root, a log, a power with the letter in it and an inverse sine, cosine or tangent: 2ˣ = 11 gives x = log₂ 11, 800(1.05)ᵗ = 1600 gives t = ln 2 / ln 1.05, and A = πr² gives r = √(A/π). A letter that was squared used to be refused; it now gives the root above zero. A letter inside a sine or | | is refused, with what to do.
- `log(5, 3)` is log₃ 5, exact, where it was refused as not a fraction. It is stated `\log_3 5`, `\frac{\ln 5}{\ln 3}` or `\frac{\log 5}{\log 3}`, and never as a decimal. A log takes a root or π, `log(root(2), 2)` is ½, and a decimal as it is typed, `log(2, 1.05)`. A decimal the computer worked out is refused at once and by name, `log(3, Math.E)`, where the search for a fraction took seconds: e is `E`, and the log to that base is `ln`.
- `sigma` adds up terms that grow by one ratio: `sigma(pow(2, P("k")).mul(3), "k", 0, P("n").sub(1))` is 3 · 2ⁿ − 3, and with `Infinity` at the top it is the sum of the whole series, or a refusal where the terms do not shrink. `nthTerm([5, 10, 20, 40])` is 5 · 2ⁿ⁻¹ and `nthTerm([1, 5, 17, 53])` is 2 · 3ⁿ⁻¹ − 1, the closed form of aₙ = 3aₙ₋₁ + 2; both were refused as showing no polynomial rule.
- Added an integral and a sum left as they are written, for "write the integral" and "write it in sigma notation": `Integral(f, "x", 2, 5)` and `Sigma(f, "i", 1, P("n"))`. A stated one matches in any letter, a sum with its range moved as well, and never its value. `.value()` works it out.
- A stated answer with a function in it matches in its usual writings: its terms in any order, factored or multiplied out, `\sin 2x` or `\sin(2x)`, `x\sqrt{x}` or `x^{3/2}`, `4(1.5)^x` or `4\left(\frac{3}{2}\right)^x`, `3\ln 3` or `\ln 27`, `\ln|x| + C` or `\ln x + C`, and typed with plain marks, `2 sin(x) + 1`. An antiderivative matches any other that differs by a number. It does not match as the question restated (`\csc x\cos x` for cot x, `\sqrt{12x^3}`), as a decimal, with no `+ C`, with logs of numbers left apart, with a number or a π that the top and bottom of a fraction share, or as one piece of a function with bars (`2 - x` for 4 − |x + 2|).
- What these do not do: no one call finds every zero of such a function exactly, so where a derivative is zero is found by `solvedFor`, by dividing eˣ out, or by proving an angle with `.at`, and in decimals with `zeros`. An antiderivative past the list above is refused (sin⁴x, e^(x²)). A check that gives cos 2x matches `\cos 2x` alone, so the check builds the form its problem asks for. A complex number left in trigonometric form is still not an answer the kit builds.
- Added `tools/random_battery.mjs`, the random battery that found faults while the answer checks were built. It makes answers at random from a seed, has the engine work each one, and sets it beside a second opinion, with the answer read back as printed and a changed one refused. There are six kinds, one file each in `tools/battery/`: `numbers` (roots and π, beside the Compute Engine's digits to 40 places), `complex` (complex numbers, exact trig values and families of solutions, beside plain decimals and counting), `polynomials` (division, repeated factors, sequences, limits, turning points and forms, beside decimals), `factoring` (beside the library's factors and roots found as decimals), `letters` (a root or π beside a letter) and `functions` (values, derivatives, antiderivatives, areas and limits beside the library's). `node tools/random_battery.mjs` runs them all in about four minutes, `node tools/random_battery.mjs functions 301-310 150` runs ten seeds of one kind, and `--list` says what each asks. A fault prints what was tried so it can be run again alone, and the exit code is 1. `--core` runs it on another copy of the engine, such as an earlier commit's. `complex` and `polynomials` run without the library.
- A root or π times a large number rounds exactly. `rounded(root(3).mul(3e9))` is 5,196,152,423 and `rounded(PI.mul(3e11), 1000)` is 942,477,796,000, with `floor`, `ceil`, `"up"` and `"down"` the same; these said "Could not round". A large number of π is told from the whole number next to it, where the check stopped with "Too close to tell which side of zero". The root of a square is equal to the number however long the sum under it: with x = 1/(π + ∛20 + ∛29), √(x²) was said not to equal x. `toNumber()` is right where large parts all but cancel, and for a fraction whose top and bottom are too long for a plain decimal. The battery's first full run found all four.
- The browser tests no longer race the page's 5-second limit on its checks. Chrome's virtual time ran those 5 seconds off while the worker was still at work, so a busy machine or a pack with more to work out failed with "The checks were stopped". The test server now holds virtual time back until a page's checks have reported.
- Fixed an answer stated with `\text{ or }` or `\text{ and }`, as the engine itself writes two stretches of an inequality: the page wrapped the word a second time and the key showed an error in place of the answer. Words already set as words are left as they are.
- An equation takes a name with a mark on it on one side: `Equation("f'(x)", f.derivative())`, `"y'"`, `"\\hat{y}"` for a line of best fit (stated `\hat{y}` or `ŷ`) and `"dy/dx"` (stated `\frac{dy}{dx}` or `dy/dx`). An implicit slope is `Equation("dy/dx", f.derivative("x").neg().div(f.derivative("y")))`.
- A stated polynomial matches with its terms in any order and its fractions either way: `7 - 2x + 3x^3`, `\frac{x}{2} + \frac{2}{3}`, `0.5x + \frac{2}{3}`, `\frac{3x + 4}{6}` and `2.5x + 10` used to be refused for their order, their fraction or their decimal. A stated factoring matches as its factors, the brackets in any order and the terms in each either way round: `(2 + x)(x - 2)`, `-(2 - x)(x + 2)` and `\frac{n(n - 1)}{2}`. Each still has to be finished: like terms left apart, a doubled sign (`3x + -2`), a bracket multiplied out, a factor written twice where its power goes and a fraction not in lowest terms are refused with what the check gives. **A pack that counted on term order being checked now says so with `.standard()`**, which asks for standard form. `.as(form)` asks for a form the check builds, such as `3 + 4(n - 1)`, and refuses one that does not come to the polynomial; `.anyForm()` takes any way of writing the same thing, for when the form is not what is asked.
- `*`, `-`, `/` and `<` on an expression with a letter are refused, and so is a loop that counts up to one. They used to go on with nothing: `for (k = 1; k <= n; k++)` ran no times and handed back 1 for n!. A decimal typed bare where an exact number goes (`P(2.5, 10)`, or a given `rate = 2.5`) is told to go in quotes. A polynomial or an equation writes its numbers as decimals when asked, `keep("line", p, "decimal")` or `p.tex("decimal")`, and what a check or a gap gives is said in decimals where the pack states its answer in them. An expression a check builds with `Sum`, `Product` and `Power` prints a letter or a bracket next to what multiplies it, `3(x + 2)^{2} + 7`, where it printed `3 \times (x + 2)^{2} + 7`.
- Added one polynomial over another (a rational expression), in lowest terms. `P(1, 0, -9).div(P(1, 5, 6))` is (x − 3)/(x + 2): what the top and the bottom share is taken out exactly, in one letter or several, and where nothing is left under it the result is a polynomial or a number again. It adds, subtracts, multiplies and divides, has a value (`at`), a `top()`, a `bottom()` and a `derivative()`. A stated answer matches when it is the same fraction written as one fraction in lowest terms, multiplied out or in factors; a fraction with a factor left in, or a sum of fractions, is refused with the lowest terms the check gives. `P(...).div(P(...))` used to stop with "div takes a number". `Equation(...).solvedFor("q")` now solves for a letter that has letters beside it or stands under a fraction, and `.solvedFor("y", "f^{-1}(x)")` names an inverse.
- A check has to work its answer out from the numbers its problem states. `check_answers.mjs` now prints `look` and exits with 1 when `check` uses a number that is not in the problem's text, picture or given, and the page lists it on the Checks tab. The answer itself still checked, so the page does not hide the sheets. A number written in words, a digit or a place value of a stated number, 0, 1, 2 and the powers of ten all count as stated. A fact the problem takes as known is marked `known(60)`. This catches a check that skips a step worked out in someone's head, such as `return F(8).div(15);` for a problem that states 8 and 17, and a check that solves a different equation from the one printed.
- A written answer is refused however it is dressed: behind a comment, in brackets, in a list, or handed from one name to another. A trap may still read a wrong number straight off the problem, as a student with the gap does.
- A problem can name the numbers it gives: `[problem.given]` with lines such as `eggs = 9`. Its text prints each at `{given.eggs}` and its checks read `given.eggs`, so the words and the code cannot give different numbers. Every given has to be printed in the text of each language, and a check cannot change one.
- A check can keep the values it works out on the way: `keep("difference", 17 * 17 - 8 * 8)`. Hints and solution steps print them at `{kept.difference}`, so a step cannot state a number other than the one the check found. If a cross-check keeps the same name, both have to give the same value.
- Added exact answers with a letter, a root or π in them, stated in LaTeX with `show_as = "math"`. `P("x")` and `P(1, -5, 6)` are polynomials that add, subtract, multiply, factor completely and give every real root; `root(12)` is 2√3; `PI` is π. Each writes itself one way only, so an answer left as `2x + 6 + 4x`, `2(x^2 - 4)` or `\sqrt{12}` does not match. A check can return a list of answers, which is stated in any order and cannot leave one out: `x^2 = 3x` gives 0 and 3.
- The key can draw its picture from the answer: `"{}"` in `key_figure` where a number goes, such as a bar's height or how many counters, is the checked answer. An answer typed there by hand is refused, and any other number typed on the key's picture that the problem does not state and the check did not keep gets a `look`.
- Fixed the trigonometry sample's last problem, whose check wrote the adjacent side, 15, instead of working it out from 8 and 17. Its solution now prints the values its check keeps. Three more sample checks that used a number their problem did not state are fixed the same way.
- A check can find a logarithm exactly and answer with a rounded decimal. `log(8, 2)` is 3 and `log(F(1, 32), 4)` is -5/2: the power is proved in whole numbers, and a log that is not a fraction is refused. `F(8).pow(F(2, 3))` is 4, with whole powers, powers below zero and fractions of one. `rounded(Math.log10(6), 0.001)` is 0.778, exactly: it rounds to the nearest of whatever it is told (0.001, 100, a quarter, or a whole number), takes a fraction, a root or π as well, and refuses a worked decimal too near a half to call. A check that returns an unrounded decimal is told to round it, and a mismatch is now printed in the form the problem prints its answer in, `25.5` and not `51/2`. Rounding a number that was typed rounded already counts as writing the answer down.
- Fixed pictures that printed hollow. Since 0.24.0's custom fills, the style rule that leaves a shape unfilled outranked the rules that fill one by its class, so counters, plotted points, the closed end of an inequality, parts of a spinner, slices of a circle graph, bars, coins and blocks all printed as outlines. A browser test now measures the fill of every such shape.
- Fixed a number line labelled `all` that reaches 10,000: its last label, printed with a comma, was read back as a number and the worksheet and key did not draw.
- A whole number past 9,007,199,254,740,991 from plain arithmetic is refused, where it used to be confirmed with its last digits wrong (`3 ** 40`). The message names the exact way: `F(3).pow(40)`. A given that large has to be written in quotes, since a bare one lost digits on the way to the page.
- The key prints an answer in the form the pack states it in: `"0.75"` stays a decimal and `"1 3/4"` a mixed number, where both used to print as fractions when `show_as` was left out. An answer can be stated as people write it: `"$13.21"`, `"40%"`, `"34,206"`, a true minus sign, `".75"`. These used to be refused with a note that showed the same value twice.
- A percent and money are stated with their sign. An answer of `"40"` with `show_as = "percent"` used to be confirmed and printed as 4000%; it is now refused with what it would print and what to write. **A pack that states a bare number with `show_as = "percent"` or `"money"` has to add the sign.**
- What a check returns as text is compared as text. A date a check returned as `6/12` used to match a stated `1/2`, and the key printed the right date as one half. Text that also reads as a number takes `show_as = "text"`, and the key prints it as written. In the words of such a problem, `6/1` is printed as written too, where it used to be stacked as a fraction.
- A field name the kit does not know is refused in a pack, a problem, the worked example and a lesson plan, with the nearest name offered: `show_ass`, `cross_chek` and `[problem.hint]` used to be dropped without a word. `--schema` lists the fields.
- A picture's labels take the problem's own values: `"{given.long} cm"`, and `"{given.long}"` alone where the picture takes a number, which is then drawn from it. A label on the key's picture can print a value the check kept: `"{kept.around} cm"`. These used to print as typed, braces and all. A given printed in the picture counts as stated.
- A page whose checks leave something to look at again says so on the key, in place of "Every answer here was worked out by code and matched", and its `data-kit-checks` is `look`, not `ok`.
- A check may name something of its own after a helper (`const P = ...`, `let sum = ...`). This worked on the command line and failed in a page opened from a file.
- Where a page runs checks in the sval interpreter, a function made on each turn of a `for (let ...)` loop now keeps its own turn, as in JavaScript. The interpreter gave every one the last turn, so the key could print other kept values and another gap answer than the command line had. The same interpreter loses a `return` or a `break` that passes through a `finally`, so a check that uses `finally` is refused.
- An answer can be more than one number or one expression, and its check builds it as what it is: a point or a vector (`Point`, `Vector`), a set (`SetOf`), an inequality or an interval (`Interval`, `poly.where(">=", 1)`), an equation (`Equation`, `Line`), numbers left unworked (`Sum`, `Product`, `Power`, `primes`, `expanded`), answers in a set order (`Ordered`), a time of day (`Time`), an amount in units (`Amount`), a quotient with what is left (`divide`), a ratio (`Ratio`), things sorted into groups (`Groups`), a matrix (`Matrix`), a statement in logic (`Logic`), a number in words in English or Spanish (`words`, `ordinal`, `number`) and a Roman numeral (`roman`). The stated answer matches however it is usually written: `(0.5, 3)` and `\left(\frac{1}{2}, 3\right)`, `x >= 5/3` and `[5/3, ∞)`, `x + 2y = 6` and `y = -\frac{1}{2}x + 3`, `1:10 p.m.` and `1:10 PM`. These used to be text a check spelled by hand, compared character for character.
- Added two forms for a number: `"scientific"` (`1.6 \times 10^{8}`) and `"repeating"` (`0.\overline{45}`), each read from the stated answer. A percent with no exact decimal is stated `33 1/3%`.
- Added standard methods a check calls, so it does not carry them itself: the measures of a set of data with the line of best fit and r (`Data`), `factorial`, `arrange`, `choose` and `binomial`, areas and cutoffs of the normal, t, chi-square and F curves, `floor`, `ceil`, `mod` and rounding up or down, `solve` for equations of the first degree and `corners` for the region of a linear program, `zero`, `zeros`, `minimum`, `maximum`, `derivative` and `integral` for any curve, and `show` and `tex` to write a number inside built text. For discrete mathematics: `Network` (shortest tree, shortest way, fewest colours), `Schedule` (the critical path), `packed` (bin packing), `apportion` (five methods), `Election` (five methods) and `power` (Banzhaf and Shapley-Shubik). Where two answers are equally right, as with a tied vote or two shortest trees, the method refuses and says so.
- A given can be a list of up to 60 values, as a set of data is: `times = [9, 72, 105]`. The text prints it whole and each value counts as stated.
- `known( )` marks everything written inside its brackets, so `known(F(4, 3))` marks both numbers of a formula's constant, and a fact marked once is known wherever the check writes it again. A number in a line a check writes out for `Network`, `Schedule` or `Election`, as in `"AB 4"`, is weighed like any other number the check writes.
- `Math.floor`, `Math.ceil` and `Math.round` in a check refuse a decimal the computer worked out that lies too near the line to call: `Math.floor(0.7 / 0.1)` used to give 6. `sort()` with nothing in its brackets is refused, since it puts 105 before 64.
- Math in an answer or a gap's answer is typeset from plain marks as well as LaTeX (`x >= 5/3`, `~q -> ~p`), and the Checks tab reads it as plain words (`x ≥ 7/2`) where it used to print the LaTeX. A time stated with a.m. or p.m. is drawn on the key's clock.
- Not checked still: the words of a step, and any number in one that is typed and not printed from `{}`, `{given.NAME}` or `{kept.NAME}`. Where the key's picture differs from the worksheet's in more than one place, no program compares it with the answer.
- A check that is right is no longer refused or sent back to be looked at for how its problem states a number. A percent states its decimal and what an amount grows or shrinks by, so `F("0.045")` and `F("1.05")` are stated where the text says 4.5% and 5%. The name of a shape states the number in it, in English and Spanish: pentagon 5, hexagonal 6, octaedro 8. A number said in several words is one number (`one hundred twenty`, `dos mil quinientos`), and fraction words go past tenths (`twelfths`, `veinteavos`, `hundredths`). A number set in type is read: `x³`, `2½`, `12 500`, and an answer may be stated `7½` or `13 000`.
- A pack in a language other than English and Spanish gives its own number words in `[number_words.<code>]`, each in quotes: `"três" = 3`, `"vinte e cinco" = 25`. The answer checks read them in that language's text, on the command line and on the page.
- A check is read as the code it is. Work inside a template's `${ }` counts as work, and a number written there is seen like any other. `1e-12` is one number, a power of ten. The end of a range is stated where the number before it is: `range(1, 7)` for faces 1 to 6.
- Text a check returns is compared with what changes nothing left out of account: the room around a sign or a comma, which minus sign was typed, and how a.m. is dotted. `300+20+5` matches `300 + 20 + 5` and `7:45 AM` matches `7:45 a.m.`. Words keep their letters and digits their places.
- Added facts the kit owns, for a check to look up in place of typing them: `sides("hexagon")`, `polygon(5)`, `solid("cube").faces` with `.edges`, `.vertices`, `.flat`, `.curved` and `.rolls`, and `coin("dime")` in cents, the same values the money picture prints. A shape or a solid is named in English or Spanish. A check that is `known(6)` alone is still refused, and its note names the lookups.
- Added `significant(value, figures)`: a value rounded to that many significant figures, exactly, with `"up"` or `"down"` as a third argument. `significant(F(1, 13983816), 3)` is 0.0000000715.
- A problem that asks for its one number in another form hands it back as the problem writes it: `return F(5, 8);` for 5/8 as a decimal, `return F("0.35");` as a fraction, `return F(6, 8);` in simplest form. The kit confirms the answer equals it. With a second number in the problem's text, or with the answer written as the check writes it, this is still the answer written down.
- With one letter, `.at` takes an expression: `P(1, 3, 0).at(P("a").add(1))` is a² + 5a + 4, for a polynomial and for one polynomial over another.
- Where the order is the answer, `check` and `trap` return `Ordered(list)`. A trap that only turns a plain list round is told so, where it was told that it gives the right answer.
- A worked example may be worded like a problem. The two are compared as the page prints them, each with its own givens written in, and two pictures that differ are two problems. The same words with the same numbers are still refused.
- An answer stated `x = 5` against a check that gives the number 5 is told that the value is the same, and that the check returns `Equation(P("x"), value)` for the key to print the letter.

## 0.24.0

- A pack or a lesson plan can work to any standard, not only Florida's B.E.S.T. benchmarks: another state's, Common Core, a pre-K framework, another country's curriculum, or a goal a school wrote. Each goes in a `[[standard]]` table with whose it is (`from`), its wording (`text`) and its code if it has one. The page prints it at the foot of each sheet and in full on the key or the plan. The kit holds no list of these, so no program checks one: the assistant is told to take the code and the wording from the teacher or their document and never from memory. A plan now needs a benchmark or one of these, and can be for pre-K (`grade = "PK"`).
- Florida's 23 Mathematical Thinking standards for four-year-olds are in the reference, each with a one-line description in our own words: `lookup.py benchmark WORDS --grade PK`. They are not B.E.S.T. benchmarks, so a pack or a plan cites one in a `[[standard]]` table.
- A pack can hold things to do with the hands. An activity card (`[[activity]]`) is a page for the adult who leads it: what it practises, what to gather, what to do step by step, and optionally what to ask, what to watch for, how to make it easier or harder, and about how long it takes. A page to print (`[[material]]`) is a set of pieces drawn with the same pictures a problem uses: cards to cut apart along dashed lines, or a board or a mat to use whole. A piece is a thing by name, a numeral, a word or any picture. The page shows a tab for each.
- A pack can have no worksheet at all, only cards and pages to print. Its page then shows no worksheet, key or checks, and `check_answers.mjs` says there are no answers to check.
- A child can mark things in more ways. `mark` takes `"box"`, a colour by name (`"blue"`), or `"number"` (a box by each thing to write a number in, for putting things in order), and it takes a list of two or three ways, so one picture can say "Circle the triangles. Cross out the squares." or "Color the longest blue and the shortest red." `any` is how many to mark when any so many will do ("Color 3 apples"), and the check reads it from the picture. Objects to count can be marked too.
- Added a scene: a picture where the pack sets things, labels and lines down wherever it wants them, at any size and turned by any angle, for whatever no other picture draws: a ball under a table, two shapes that make a third, a strip with blocks laid along it, a mat to sort onto. A scene can be marked like things to pick from, and can stand among things to pick from.
- Added a spinner: a circle in two to eight equal parts, each a number, a colour or a thing, to spin a paper clip on.
- Added graphs drawn from their data, on worksheets, keys and pages to print: a bar graph with a scale that counts in steps (`bar_graph`, and with `joined` a histogram), a line plot with whole numbers or fractions (`line_plot`), a circle graph (`circle_graph`) and a box plot (`box_plot`). A bar of 0 or an empty line plot leaves the graph for the student to draw, and the key can draw it finished.
- Added a plane with two axes (`plane`): one quadrant or four, a grid that counts in steps, and on it points, segments, lines drawn to its edges, and curves from a polynomial's numbers or through points.
- Added a chart of numbers (`number_chart`): a hundred chart or any other range, with numbers left out to write and numbers shaded to show a pattern.
- A scene can draw geometry exactly: a shape through its corners (`polygon`), a circle by its radius, an arc for an angle with its sides and a square for a right angle, and a dot for a point. With these it draws an angle with its size, a circle with its radius, a triangle with its marks, or the net of a solid, and a child can circle one of them.
- A bar graph can lie on its side (`flat`), and can stand two or three bars to a name with a `legend`, in tones that tell apart on a printer with no colour.
- A number line can show an inequality (`shade`): a ray or a stretch drawn heavy, with a filled dot or a hollow one at each end.
- Added a protractor with both its scales and an angle to read on it (`protractor`): from either end of the baseline, or with neither side on 0, or bare for the student to draw one.
- Added solids other than a box (`solid`): a cylinder, a cone, a sphere, a pyramid and a prism on a triangle, drawn in proportion with each measurement written on them and `"?"` for the one asked for. A slant height that the other measurements do not make is refused.
- A check can read a fraction from its picture: `F("3/4")`, `F("1 1/4")` and `F("0.25")` are exact numbers. A check that only wraps a written answer in `F` is still refused.
- Added a grade 3 sample, “Graphs from the school garden”, whose checks read a bar graph, a line plot and a circle graph.
- Added `reference/from-a-standard.md`: how to go from the words of any standard to what to make. It lists what the kit can make for each thing a standard asks a child to do, on a sheet and in the hands, what a federal panel and four board-game papers found and with whom, and what the kit does not draw. The lesson-pack skill now asks, for pre-K to grade 2, whether the teacher wants something to do, something on paper, or both.
- Added a pre-K sample, “Triangles and other shapes”: two activity cards, shape cards to sort, a sorting mat, shapes to cut out and put together, and a short sheet.
- No program checks an activity card, a page to print or a standard given in a `[[standard]]` table. The page and the skills say so.
- Added `docs/not-built-yet.md`, the one list of what the kit cannot make today and what to use until then. It is kept in step with the code.
- Not built yet: a stem-and-leaf plot other than as a table, a solid that leans or is cut, two solids joined into one, and samples for grade 1 and grade 2. A circle graph needs a colour printer. A scene is checked for where its things are set down, not for how it looks: only a person can see whether the ball is under the tree, or whether a label says what an arc shows.

## 0.23.0

- A pack can ask for a sheet for young children, who do not read yet: `sheet = "young"`. Under each number it prints one short direction for an adult to read aloud and a large picture, and at its foot a line for the adult saying what the sheet practises and how to use it. It prints no worked example, level, grid, answer line or score. The child answers by doing: circling one of a few choices, writing one numeral in a large box, drawing in an empty box, or answering on the picture itself.
- Three new pictures are answered on. A child marks the things that fit in a row (`pick`), draws a line from each thing in one row to its partner in another (`match`), or draws what comes next in a pattern (`pattern`). The key shows each one finished, from the answer the program worked out: the things marked, the lines drawn, the next thing in its box. They work on the sheet for older children too, where they take the place of the answer line.
- The settings of things to pick from combine, so an activity does not have to be one the kit was built for. `mark` is how the child marks them: a circle, `"color"` (the things are drawn with no colour, and the key colours the right ones in) or `"cross"`. `tall` or `long` gives each thing a height or a length to compare: with `tall` they stand on one line, and with `long` they lie one under another with their ends in line. “Color the tallest candle” is `pick`, `tall` and `mark = "color"`.
- A pack can draw a thing of its own, `[things.NAME]`, when the kit's list lacks it: a candle, a pencil, a cupcake. It is made of the same parts as the kit's pictures (paths, circles and ovals, each filled with the thing's colour, a shade of it, a colour by name, white, ink or only a line), takes a colour and a size like any other thing, and can name the part of it that grows when it is drawn taller or longer, so that a taller candle has more wax under the same flame. `reference/pack-format.md` has a section on drawing one a child knows at a glance. The checker refuses anything in a thing but shapes inside its square, and the page draws nothing else from one. No program judges a drawing, so the assistant is told to look at the page and to say which things it drew.
- Objects to count can be more than five plain shapes. A picture can draw twelve flat shapes, four solids and twenty-two small pictures of real things, such as an apple, a fish, a frog and a car, each in one of eleven colours and big or small: `as = "big blue fish"`. The pictures are the kit's own, drawn from a few plain shapes. `reference/pack-format.md` lists them.
- Added a five frame, a number card (a numeral over that many dots) and a number path, with numbers left out for the child to write.
- A young sheet needs far less in its pack: no level, form, work line, solution or worked example, and hints are optional. Every answer still has a check, which reads the answer off the picture.
- A pack can say `grade = "PK"`, and its pages say “Pre-K content”. The kit holds no standards for four-year-olds, so a pre-K pack names no benchmark.
- A check may hand a number back as text, which one that lists the places to circle does when there is only one.
- Added a kindergarten sample, “Count to five at the pond”, on the young sheet.
- Not built yet: a bar graph, standards for pre-K, and samples for grade 1 and grade 2. A page that asks about colour needs a colour printer. Of the kit's own things only the tree, the house and the cylinder have a part made to grow, and the rest are stretched whole when drawn taller or longer. Whether a child of a given age can do what a direction asks is for the teacher to judge.

## 0.22.0

- Worksheets and answer keys can draw the pictures the early years use, each from the problem's own numbers: objects to count (in rows, in an array, or scattered; as circles, squares, triangles, stars or hearts; with the last ones crossed out), a ten frame, base-ten blocks, a number bond, tally marks and a tally chart, a pictograph, a clock, coins and bills, and a ruler with something to measure. `reference/pack-format.md` shows each one.
- An empty ten frame, a clock with no hands, a number bond with an empty circle or a chart row of 0 leaves the picture for the student to finish, and the key can draw it finished (`key_figure`).
- A check can read its problem's picture, as `figure`. A problem that asks what a picture shows (how many objects, what time, how long) takes its answer from the numbers the picture is drawn from, so the key cannot disagree with what is drawn. Before, such a problem could not pass the check, which refuses an answer that is only written down.
- Coins are plain discs in proportion to the real ones, with their values printed on them. They do not show the faces of real coins. The ruler is a picture and is not life-size.
- Worksheets are still laid out for grade 3 and up. A layout for young children, with large type and short pictured items, is not built yet, and neither is a bar graph.

## 0.21.0

- The standards data now starts at kindergarten. Florida's 75 benchmarks for kindergarten, grade 1 and grade 2 are in the reference, each with a one-line description in our own words and its page in the official document, so the kit now holds all 640 from kindergarten through high school.
- The Standards Map has a column each for kindergarten, grade 1 and grade 2. Florida's links between benchmarks now come from fourteen instructional guides, kindergarten included, so a standard's chain can be followed back to where it starts.
- The topics, with what each builds on and the mistakes children commonly make, now reach down to age 5: 583 topics, up from 543. All but one of the new benchmarks are matched to topics for their ages.
- `lookup.py benchmark WORDS --grade K` narrows a search to kindergarten. A pack or a plan can name a kindergarten to grade 2 benchmark, and one with `grade = "K"` prints “Kindergarten content”. A pack or plan in a language the kit does not ship gives that word, `kindergarten`, only when it is for kindergarten.
- Worksheets are still designed for grade 3 and up. Pictures and a layout for young children are not built yet.

## 0.20.0

- Worksheets and answer keys can draw more pictures from a problem's numbers: a number line with points and hops, a strip diagram, a fraction shaded on bars or circles, a table, and a flat shape with labelled sides, dashed lines and a grid of unit squares to count. A narrow picture sits beside the space to work in and a wide one above it. Words on a picture can be given in each of the pack's languages.
- The answer key can draw the finished picture, `key_figure`: the bars shaded, the table filled in, the hop's landing marked. Where its labels have `{}`, the key prints the answer the program worked out, so the picture cannot disagree with the key.
- The answer key now shows how each problem is solved. Every problem with an answer has a solution in numbered steps, `[problem.solution]`, printed under its hints. Its last step ends on `{}`, where the key prints the checked answer, so a solution cannot end on a different one. The steps before the answer are written by the assistant and are not checked by a program, and the key says so. A pack without solutions is refused: a pack made with an earlier version needs one added to each problem, and `solution` is now a list of steps, not one line of text. Every sample has them.
- A problem can be open: one that asks for an explanation, a drawing or an example. It has no answer for a program to work out. The worksheet gives it more room, the key prints what to look for and says that no program checked it, and the checks list it as open without counting it as a confirmed answer.
- A problem can show a solution on the sheet, to study, to finish where it has blanks, or to correct where it has a mistake. The key can print it finished, `key_steps`: every blank filled in, or the mistake put right.
- A pack can say `example = false` for a sheet where students try a problem before being shown how. A pack that only forgets its worked example is still refused.
- Added a guide to kinds of sheet, `reference/worksheet-types.md`: what each is, when it fits, what studies found and with whom, and what the kit makes today. The `lesson-pack` skill offers them when a teacher asks for something other than practice on one gap, and leaves the choice with the teacher.
- Added a grade 6 sample, a sheet for trying triangle area on a grid before the formula is taught, and pictures in the fractions and ratios samples.

## 0.19.0

- Animated lessons can show solids: a box, a cube, a prism, a cylinder, a cone, a sphere, and a box built from unit cubes. The player lights the stage so their faces show.
- Animated lessons can move the view. `k.zoom` shows one place bigger, moves along at that size, and goes back to the whole stage. A lesson that is played again starts from the whole stage.
- The animation guide lists the pictures and motions that have been tried in the player, what each one suits, and what to leave out, so that lessons on different ideas do not look alike.
- Added a pictured menu of those options for teachers, [What an animated lesson can show](docs/animation-menu/README.md), with a picture or a short clip of each. `python3 tools/build_menu.py` records it from the guide's tables.

## 0.18.1

- Narrowed the descriptions that decide when the Standards Map and setup check skills are used.
- The README opens with the two teaching interviews, and the math details moved to a new math guide, `components/math/README.md`.
- Removed the README's instructions for a private repository.

## 0.18.0

- Worksheets and answer keys can draw a box beside the space to work in. A pack gives the measurements, such as `figure = { box = [5, 2, 3] }`, and says whether to show all its unit cubes, one layer or none. A height of `"?"` is drawn open, so the answer cannot be measured off the page.
- Animated lessons can draw shader pictures. `k.shader` draws a picture from the lesson's numbers, under its shapes and words, and `k.tween` moves those numbers. A shader that does not compile stops the lesson and says why.
- Added a grade 5 volume sample. A box fills with unit cubes layer by layer, and its worksheet and key draw the boxes.

## 0.17.0

- Added two shared teacher interviews. `create-lesson` guides a first introduction and `create-enrichment` builds a follow-up for a specific sticking point.
- Added a beginner decimals animation and practice sheet. Learners connect equal strips to tenths, read a decimal from a picture, and draw a picture for a decimal.

## 0.16.0

- Added Codex marketplace installation for the same eight skills available in Claude.

- Renamed the plugin and marketplace to Teacher Kit. The seven teaching skills form its first subject component, Math. The environment check is shared across the kit.

- The browser tests run in one pinned build of chrome-headless-shell (158.0.8127.107), installed once with
  `python3 tools/get_chrome.py` into `.cache/chrome`, which is never committed. It works the same on macOS and Linux
  with no Chrome installed, and starts in about half a second where the Chrome app took eight. The browser suite now
  takes about a minute instead of five. `KIT_CHROME` still picks another browser. Without a browser the tests fail
  and say how to get one, instead of being skipped.

## 0.15.2

- The paper look draws about five times faster. The grain pattern is made once per canvas instead of once per shape
  every frame; the grain is laid by filling the shape's path again instead of clipping to it (the same pixels); and
  pieces smaller than 24 px, such as grass blades and petals, get no grain, which on them was a few specks no one
  could see. The multiplication-garden page, which draws hundreds of such pieces, now plays through its browser test
  in about 14 seconds instead of 35-47. That test had failed once under the load of a full run.
- The plugin's description, shown when installing, describes the toolkit as it is: any language, the answer key
  checked by code, lesson plans and the standards map, and an animated or story lesson only when wanted.
- The README's test section is headed "For developers" and says teachers never run the tests.

## 0.15.1

- The key shows a trap's answer in the problem's own form: a mixed-number problem's trap reads 1 5/7, not 12/7.

## 0.15.0

- Traps. A problem can carry a `trap`: code that works out the answer a student with the gap would give, the way
  they would. The page runs it with the other checks and refuses a trap that gives the right answer, since that
  problem could not show the gap. The key prints what each trap gives under the right answer ("The gap gives: 19"),
  and `check_answers.mjs` and the Checks tab show it too. A pack aimed at a gap (one with `[focus]`) needs at least
  two problems with a trap.
- Forms. Every problem names its `form`: `direct`, `missing`, `backwards`, `compare`, `mistake`, `always`, `cases`,
  `most` or `pattern`. A set uses at least three different forms (one per problem when it has fewer than three). The
  Checks tab lists each problem's form.
- A pack aimed at a gap has at least one `practice`, one `stretch` and one `challenge` problem. A challenge set leaves
  out `[focus]` and may be all `challenge`.
- The lesson-pack skill asks how many problems and what mix, offering six (three, two, one) as the default. The
  challenge-set skill names each problem's twist as its form.
- The samples carry forms and traps. Four problems were rewritten so each sample asks its idea in at least three
  forms: the dino-dig painting problem now has a missing part, the ribbon problem is worked backwards, Marco and
  Ana's sunflowers are compared, and the school-hall chairs are compared with the 400 people coming.
- The pack guide's example has three problems, one per level, and sections on the mix, the forms and traps.
- The words a sheet prints gain `trap` ("The gap gives" / "El error da"); a pack in another language gives it in
  `[words.<code>]`.

## 0.14.0

- Any language, not English and Spanish together. A pack, a story, an animated lesson and a lesson plan are written in
  the language the students read, named by its code in `langs` (`["en"]`, `["ht"]`, `["pt"]`, ...). One language is
  the default; two side by side remain possible for a student learning English. A pack without `langs` is English.
- The words a sheet prints itself (Name, Date, Answer, Hint, the level names) ship in English and Spanish; for any
  other language the pack gives them in `[words.<code>]`, and `pack_file.py` lists any that are missing. Lesson plans
  work the same way, including the names of the method, the phases and the practices they use.
- The page builds its language buttons from the pack: none for one language; each language and both, for two.
  `--lang` takes any of the pack's codes, or `both`.
- Animated lessons: `k.say` and `k.label` take one text per pack language, in `langs` order. Story beats carry a
  caption per language code, and `draw` (and now `S.lang`) gets the code of the language drawn in the picture. This
  also fixes the multiplication-garden story, whose "6 in each row" stayed English on Spanish pages.
- Custom themes are named in the pack's own languages. The Standards Map asks, in a text box, what language the
  students read.
- The skills ask what language the students read, and say which languages no fluent speaker has read yet. The guides'
  examples and all the samples are in English alone.

## 0.13.2

- The MIT licence now travels with the plugin: `plugins/math-challenge-kit/LICENSE` is a copy of the repository's,
  and every skill declares `license: MIT` in its header (pointing to `reference/NOTICE.md` for the data's own
  licences). Tests hold both to the repository's licence.
- README rewritten around the kit as a toolkit, with sections for lesson plans and the Standards Map, corrected
  facts (565 benchmark codes; stories typeset by MathJax; no hosted CI; the sample site is not published) and
  credits for the two adapted skills. The opening picture is a fresh worksheet; the old lesson picture is removed.

## 0.13.1

- The kit is a toolkit: an animated lesson is made only when the teacher wants one. The lesson-pack skill now makes a
  worksheet and key by default and asks once whether to add an animated lesson. The lesson-plan skill recommends
  materials the lesson needs on its own (the board, paper, objects) and adds a kit page only if the teacher says yes.
- The sample trigonometry plan no longer depends on the animation: it uses cut-out 3-4-5, 6-8-10 and 9-12-15
  triangles.
- A browser test for the default pack page: worksheet and key, no lesson.

## 0.13.0

- A new skill, **lesson-plan**. It interviews the teacher in rounds: each round asks every decision that is ready
  (whose own prerequisites are settled), numbered, with a recommended answer, so "yes" accepts it. Claude looks up
  facts itself and asks only for decisions, and writes nothing until the teacher confirms the lesson. The interview is
  adapted from Matt Pocock's `grilling` skill (MIT).
- Five teaching methods to choose from, with when each fits and its sources (`reference/teaching-methods.md`):
  explicit instruction (Rosenshine 2012), worked examples (What Works Clearinghouse algebra guide), problem first then
  discuss (Sinha & Kapur 2021; Smith & Stein's five practices), Socratic tutoring (adapted from Jane Street's
  `socratic-tutor` skill, MIT) and concrete, pictures, symbols.
- `lesson_plan.py` checks a plan (the minutes add up, the steps follow the method's order, Socratic tutoring is for one
  student or a small group and starts with a diagnostic, the benchmarks and Florida's thinking practices are real, every
  text is in each language listed, nothing identifies a student) and builds a printable page. The plan's quick check is
  worked out by code when the page opens, and by `check_answers.mjs --plan`.
- `lookup.py links CODE` gives what a benchmark builds on and leads to, from Florida's instructional guides.
- The answer-check runner moved from `web/app.js` to `web/checks.js`, so pack pages and plan pages share it.
- Sample: a 45-minute Socratic plan for one student starting trigonometry, using the animated lesson.

## 0.12.0

- A new sample, *A first look at trigonometry* (high school, MA.912.T.1.1), an animated manim-web lesson for someone
  who has never met trigonometry. It names the sides of a right triangle from an angle θ, shows that a triangle twice
  as big with the same angle gives the same comparison (6/10 = 3/5), names sine, cosine and tangent, changes the angle
  to show the ratios change with it, and uses tangent to find a ramp's height.

## 0.11.0

- A new sample, *How tall is the tree?* (high school, MA.912.T.1.1 and MA.912.T.1.2): a stick and an oak cast
  shadows at the same sun angle, so their right triangles have the same shape. The oak's height comes from the
  stick's ratio, the ratio gets its name (tan θ), sine and cosine follow from the sunbeam, and when the sun sinks the
  angle and the ratio change together. Every ratio is exact (a 3-4-5 triangle).
- High school content is called high school on the page and the worksheet, not "grade 912".

## 0.10.0

- **Math is typeset by MathJax** (3.2.2, Apache 2.0, from jsdelivr) on the worksheet, the answer key and in story
  lessons, instead of manim-web's typesetter. `\color` now works, so part of a fraction can carry its own colour, and
  a story page no longer loads manim-web (3 MB) at all. Animated lessons still run on manim-web.

## 0.9.1

- Story text is big enough to read: the layout check reports words and math too small where they land on screen,
  math can drop the fraction-height strut so whole numbers fill their height, and the chalkboard sample is re-laid out.
- Fixed: chalk math was skipped by the layout check after its grain was lightened.

## 0.9.0

- **People in ink:** `S.walker` draws a person in the line-art way who walks at their own speed with planted feet
  (a gait solver ported from line-art-animation, MIT), stops, breathes, and can point at what they face.
- **A chalkboard that writes itself:** a slate board, and chalk lines, fills, words and math that can be drawn
  part-way, after anidoodle's chalkboard style. Chalk works in any look, and `chalk` is also a look of its own.
- A new sample, *Multiplying by parts* (grade 4): a teacher walks to the board, where 23 × 4 = 812 is shown far too
  big by an estimate, then worked out with an area model as 80 + 12 = 92.

## 0.8.0

- **Looks for story lessons:** the same story drawn flat, as a hand-drawn sketch (Rough.js) or in cut paper. A story
  names the look it opens in, and the teacher can switch looks on the page while it plays. Words and math are never
  restyled.
- A new sample, *Rows of plants* (grade 3, multiplying equal rows), told in a garden seen from above: 4 rows of 6
  counted by sixes, 6 + 6 + 6 + 6 turning into 4 × 6, and the same garden counted by columns as 6 × 4.

## 0.7.0

- **Story lessons,** a new skill (`story-lesson`). The lesson is told in the student's world as a living scene:
  ambient motion that never stops, a camera that pushes, glides and pulls out, one colour per idea, and the math
  landing on things in the world. Every number is checked before it is shown. It plays in the Lesson tab of the
  usual page, beside the worksheet and the key.
- The story stage checks every story before it plays: no step may stand still, and no word or piece of math may
  sit on top of another or be cut by the edge of the picture while at rest.
- A new sample, *Dino dig* (grade 5, adding fractions with different denominators), with a story lesson.
- Lesson labels measure the room below their letters in the browser drawing them, so no browser cuts the bottoms
  off g, j, p, q and y.

## 0.6.0

The first version packaged for use.

- **Standards Map.** A card for every Florida B.E.S.T. math standard from grade 3 through high school,
  each with a short description and a link to its page in Florida's official document. A Connections
  view shows how the standards build on one another, from Florida's own Instructional Guides; choosing
  a standard lights up everything it rests on and everything it opens up.
- **Themes for any interest.** A pack can set its own name, colours, title font, picture, strip and
  level names. American football and soccer are ready-made examples.
- **Every worksheet shows what to do:** a worked example, checked like the problems, and a line on each
  problem saying what work to show.
- **High school.** Lesson packs can name any benchmark from grade 3 through high school.
- An icon for the plugin.
