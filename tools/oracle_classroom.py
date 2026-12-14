"""Independent end-to-end checks for classroom calculations and student grading.

    uv run --frozen python tools/oracle_classroom.py --seed 42 --rounds 40

Seeds generate mathematical examples, independently worked answers and wrong
responses. They exercise the same two paths as the curriculum matrix, without
claiming any new curriculum links. All computation is local.
"""
from __future__ import annotations

import argparse
import calendar
import datetime as dt
import itertools
import json
import math
import random
import sys
from collections import Counter
from fractions import Fraction
from pathlib import Path

import mpmath as mp
import sympy as sp

import verification_matrix as matrix


def compact(values):
    return json.dumps(values, separators=(",", ":"))


def poly(expression):
    return str(sp.expand(expression)).replace("**", "^").replace(" ", "")


def fixed(value, places):
    """Decimal rounding of high-precision positive or negative references, ties away from zero."""
    n = int(mp.floor(abs(value) * 10**places + mp.mpf("0.5")))
    digits = str(n).zfill(places + 1)
    return ("-" if value < 0 and n else "") + digits[:-places] + "." + digits[-places:]


def graph_oracle(edges):
    # Exhaust the tiny edge subsets and simple paths independently of the
    # implementations' spanning tree and shortest path algorithms.
    def connected(selected):
        reached = {"A"}
        for _ in range(3):
            for ends, _ in selected:
                if reached.intersection(ends):
                    reached.update(ends)
        return len(reached) == 4

    trees = [sum(w for _, w in t) for t in itertools.combinations(edges, 3) if connected(t)]
    weights = dict(edges)
    routes = ["AD", "ABD", "ACD", "ABCD", "ACBD"]
    distances = [sum(weights["".join(sorted((a, b)))] for a, b in itertools.pairwise(route)) for route in routes]
    return min(trees), min(distances)


def generate(rng, index):
    rows = []

    def case(family, js, answer, reject=None, *, dsl=None, show="", rule="", also="", avoid=""):
        if reject is None:
            reject = Fraction(answer) + 1
        row = dict.fromkeys(matrix.FIELDS, "")
        expr = dsl or js
        row.update(code="oracle", family=family, form="direct", answer=str(answer), reject=str(reject),
                   prompt=f"Use the given inputs for {family}. {js.replace(',', ', ')}", js=js, dsl=expr, show=show,
                   rule=rule, also=also, avoid=avoid, source=f"round {index} / {family}")
        assert row["answer"] != row["reject"]
        rows.append(row)

    def rounded(family, expression, expected, places=5):
        answer = fixed(expected, places)
        wrong = fixed(expected + mp.mpf(1) / 10**places, places)
        case(family, f"rounded({expression},0.{'0'*(places-1)}1)", answer, wrong,
             show="decimal")

    a, b, c, d = rng.sample(range(3, 20), 4)
    case("Rational arithmetic", f"F({a},{b}).add(F({c},{d}))", Fraction(a, b) + Fraction(c, d),
         dsl=f"{a}/{b}+{c}/{d}")
    case("Function machines", f'Machine(["+ {b}","× {c}","- {d}"]).in({a})',
         Fraction(a + d, c) - b)
    case("Pairing", f'pairing([["{a}x+{a*b}", "{c}/{d}"],["{c*2}/{d*2}", "{a}(x+{b})"]])',
         "2, 1", "1, 2", rule="list")
    year, month = rng.randrange(1600, 2600), rng.randint(1, 12)
    day = rng.randint(1, calendar.monthrange(year, month)[1])
    date = dt.date(year, month, day)
    weekdays = "Monday Tuesday Wednesday Thursday Friday Saturday Sunday".split()
    case("Weekdays", f'weekday("{date}")', weekdays[date.weekday()], weekdays[(date.weekday()+1)%7], show="text")
    n = rng.randrange(10_000, 1_000_000)
    step = 10**(len(str(n)) - 2)
    case("Significant figures", f"significant({n},2)", (n + step//2)//step*step)

    x, y = sp.symbols("x y", real=True)
    p = (x-a)*(x+b)
    polynomial = poly(p)
    expr = f'P("{polynomial}")'
    case("Polynomial equivalence", f'{expr}.add(0)', polynomial, poly(p+1), show="math",
         also=f"(x-{a})(x+{b})¦{poly(p).replace('^2','²')}",
         avoid=f"({polynomial})*(x-{c})/(x-{c})¦{polynomial}+y-y")
    factors = f"(x-{a})(x+{b})"
    case("Factored forms", expr+".factored()", factors, f"(x-{a})(x-{b})", show="math",
         rule="factored", also=f"({b}+x)(x-{a})", avoid=polynomial)
    q = (x**2+a)*(x**2+b)
    case("Quadratic factors", f'P("{poly(q)}").factored()', f"(x^2+{a})(x^2+{b})",
         f"(x^2+{a})(x^2-{b})", show="math", avoid=poly(q))
    r = a*x**2+b*x*y+c*y**2
    case("Two variables", f'P("{poly(r)}").derivative("x")', poly(sp.diff(r, x)), poly(sp.diff(r, y)),
         show="math", also=f"{b}y+{2*a}x", avoid=f"{b}y-{2*a}x")
    # Include non-monomial common factors, including ones independent of
    # the lowest-degree variable. SymPy computes the reduced integer pair.
    z = sp.Symbol("z", real=True)
    factor = (x-y, x*y+z, (x+y)*(z-d), x**2+a*x*y+c*y**2, (a*x-b*y)**2)[index % 5]
    numerator = (a*x + b*y + 1)*factor
    denominator = (x - d*y + c)*factor
    reduced = sp.cancel(numerator/denominator)
    top, bottom = sp.fraction(reduced)
    frac = f'P("{poly(numerator)}").div(P("{poly(denominator)}"))'
    key = f"({poly(top)})/({poly(bottom)})"
    case("Multivariate cancellation", frac, key, f"({poly(top+1)})/({poly(bottom)})", show="math",
         also=f"({poly(top*2)})/({poly(bottom*2)})¦({poly(top*bottom)})/({poly(bottom)})^2",
         avoid=f"{key}+0/x¦{key}+0/(x-y)")
    # No singular substitution, including in the original cancellation factor.
    environment = {x:a+1, y:-1, z:d+a+3}
    assert factor.subs(environment) != 0 and denominator.subs(environment) != 0
    obs = {str(k):v for k,v in environment.items() if k in numerator.free_symbols | denominator.free_symbols}
    record = ",".join(f'"{name}",{value}' for name,value in obs.items())
    case("Multi-input substitution", f'{frac}.at({compact(obs)})', reduced.subs(environment),
         dsl=f'{frac}.at(record({record}))')
    e = (a*x + b*y + 1)/(x-d*y+c)
    expression = f'P("{poly(sp.numer(e))}").div(P("{poly(sp.denom(e))}"))'
    value = sp.cancel(sp.diff(e, y))
    num, den = sp.fraction(value)
    case("Partial quotient rule", expression+'.derivative("y")', f"({poly(num)})/({poly(den)})",
         f"({poly(num+1)})/({poly(den)})", show="math",
         also=f"({poly(num)})/({poly(sp.denom(e))})^2")
    rule = (a*y+b)/(y-c)
    solved = sp.solve(x-rule,y)[0]
    num, den = sp.fraction(sp.cancel(solved))
    case("Isolate a variable", f'Equation(P("x"),P("{poly(a*y+b)}").div(P("y-{c}"))).solvedFor("y")',
         f"y=({poly(num)})/({poly(den)})", f"y=({poly(num+1)})/({poly(den)})", show="math",
         also=f"y=({poly(-num)})/({poly(-den)})")
    case("Indexed coordinates", f'P("x_1").mul({a}).add(P("x_2").mul({b})).at({{"x_1":{c},"x_2":{d}}})', a*c+b*d,
         dsl=f'P("{a}x_1+{b}x_2").at(record("x_1",{c},"x_2",{d}))')
    # Irrational coefficients must cancel before comparison. Neither
    # exact identity uses floating-point inputs, approximations or tolerances.
    radical = (2, 3, 5, 7, 11)[index % 5]
    binomial = (a*x + sp.sqrt(radical)*y)*(a*x - sp.sqrt(radical)*y)
    case("Radical conjugates", f'P("x").mul({a}).add(P("y").mul(root({radical})))'
         f'.mul(P("x").mul({a}).sub(P("y").mul(root({radical}))))',
         poly(binomial), poly(binomial+1), show="math", also=f"{a*a}x²-{radical}y²",
         avoid=f"{a*a}x²+{radical}y²")
    case("Area with pi", f'P("r").pow(2).mul(PI).mul({a}).at({b}).div(PI)', a*b*b)
    # The larger root is known exactly and positive. An unsorted list or
    # selecting the negative branch by mistake fails this control.
    case("Positive radius", f'P("r").pow(2).mul(PI).sub({radical*a*a}).roots()[1].mul(root(PI)).div(root({radical}))',
         a, -a)
    case("Root order", f'P("x").pow(2).mul(root({radical})).sub(root({radical}).mul({a*a})).roots()[1]', a, -a)
    case("Exact slope", f'Line(Point(0,{a}),root({radical}))',
         f"y=√{radical}x+{a}", f"y=√{radical}x-{a}", show="math",
         also=f"y={a}+x*√{radical}", avoid=f"y={radical}x+{a}")
    case("Irrational threshold", f'P("x").mul(root({radical})).where("<=",{radical*a})',
         f"x≤{a}√{radical}", f"x<{a}√{radical}", show="math",
         also=f"{a}√{radical}≥x", avoid=f"x≥{a}√{radical}")
    case("Definite integral", expr+f".integral(0,{d})", sp.integrate(p, (x, 0, d)))
    case("Derivative", expr+f".derivative().at({c})", sp.diff(p, x).subs(x, c))
    case("Interval endpoints", expr+'.where("<=",0)', f"-{b} ≤ x ≤ {a}", f"-{b} < x ≤ {a}",
         show="math", also=f"[-{b},{a}]¦{a} ≥ x ≥ -{b}", avoid=f"(-{b},{a})¦[-{b},{a})")
    cubic = p*(x-c)
    roots = sorted(sp.solveset(cubic, x, sp.S.Reals))
    case("Cubic solution sets", f'P("{poly(cubic)}").roots()', ", ".join(map(str, roots)),
         ", ".join(map(str, roots[1:])), rule="set", also=",".join(map(str, reversed(roots))),
         avoid=", ".join(map(str, roots + [roots[0]])))
    # This hole and this pole are different points even after cancellation.
    height = Fraction(a+b,a-c)
    case("Removable discontinuity", f'holes(P("{poly(p)}"),P("{poly((x-a)*(x-c))}"))',
         f"({a}, {height})", f"({c}, {height})", show="math")
    case("One-sided limit", f'limit(P("{polynomial}").div(P("x-{a}")),{a})',
         sp.limit(p/(x-a), x, a, dir="+"), dsl=f'limit(P("{polynomial}")/P("x-{a}"),{a})')
    case("Piecewise boundary", f'Piecewise([P("x+{b}"),P("x").where("<",{a})],'
         f'[P("x-{c}"),P("x").where(">=",{a})]).at({a})', a-c, a+b)
    case("Periodic solutions", f'Every({a},{b}).within(0,{b*4})',
         ", ".join(str(i) for i in range(b*4) if (i-a)%b==0),
         ", ".join(str(i) for i in range(b*4) if (i-a-1)%b==0), rule="list")

    m = sp.Matrix([[a, b, 1], [c, d, 2], [a+c, b+d, 3 if index%2 else 4]])
    values = [[int(k) for k in line] for line in m.tolist()]
    case("Matrix rank", f"Matrix({compact(values)}).rank()", m.rank())
    case("Matrix determinant", f"Matrix({compact(values)}).det()", m.det())
    u, v = sp.Matrix([a, b, c]), sp.Matrix([b, -c, d])
    case("Cross products", f"Vector({a},{b},{c}).cross(Vector({b},-{c},{d})).z", u.cross(v)[2])

    samples = [rng.randint(1, 20) for _ in range(7)]
    count = len(samples)
    data = f"Data({compact(samples)})"
    mean = Fraction(sum(samples), count)
    variance = sum((z-mean)**2 for z in samples)/(count-1)
    case("Sample variance", data+'.variance("sample")', variance)
    case("Quartiles", data+".iqr()", sorted(samples)[-2]-sorted(samples)[1])
    xx = list(range(1, count+1))
    slope = Fraction(count*sum(i*z for i,z in zip(xx,samples))-sum(xx)*sum(samples),
                     count*sum(i*i for i in xx)-sum(xx)**2)
    case("Regression slope", f"Data({compact(xx)}).line({compact(samples)}).slope", slope)

    k = rng.randrange(a+1)
    prob = Fraction(b, b+c)
    case("Binomial mass", f"binomial({a},F({b},{b+c})).exactly({k})",
         math.comb(a,k)*prob**k*(1-prob)**(a-k), dsl=f"binomial({a},{b}/{b+c}).exactly({k})")
    branch = [{"to":"R","p":str(prob)}, {"to":"B","p":str(1-prob)}]
    tree = [{**item, "then":branch} for item in branch]
    case("Conditional paths", f'Tree({compact(tree)}).chance("R","B")',prob*(1-prob),
         dsl=f'let b=[record("to","R","p",{prob}), record("to","B","p",{1-prob})];'
             f'Tree([record("to","R","p",{prob},"then",b),record("to","B","p",{1-prob},"then",b)]).chance("R","B")')
    z = mp.mpf(a)/10
    rounded("Normal CDF", f"normal().below({a/10})", (1+mp.erf(z/mp.sqrt(2)))/2)
    rounded("Student t tail", f"tDist({b}).above({a/10})", mp.betainc(mp.mpf(b)/2, mp.mpf("0.5"), 0, b/(b+z*z), regularized=True)/2)
    rounded("Chi-square CDF", f"chiSquare({b}).below({a})", mp.gammainc(mp.mpf(b)/2, 0, mp.mpf(a)/2, regularized=True))
    rounded("F CDF", f"fDist({b},{c}).below({a/10})", mp.betainc(mp.mpf(b)/2,mp.mpf(c)/2,0,b*z/(b*z+c),regularized=True))
    rounded("Normal quantile", f"normal().cutoff({b/100})", mp.sqrt(2)*mp.erfinv(mp.mpf(b)/50-1),4)

    weights = rng.sample([1,2,4,8,16,32], 6)
    edges = list(zip(["AB","AC","AD","BC","BD","CD"], weights))
    graph = 'Network('+compact([f"{e} {w}" for e,w in edges])+')'
    tree_weight, distance = graph_oracle(edges)
    case("Minimum spanning tree",graph+".tree().weight",tree_weight)
    case("Shortest path",graph+'.shortest("A","D").length',distance)
    jobs = [f"A {a}", f"B {b} A", f"C {c} A", f"D {d} B C"]
    case("Critical path",f"Schedule({compact(jobs)}).length()",max(a+b+d,a+c+d))
    case("Schedule slack",f'Schedule({compact(jobs)}).slack("B")',max(0,c-b))
    ballots = [(a,"ABC"), (b,"CBA"), (c,"BAC"), (d,"BCA")]
    election = "Election("+compact([f"{n} {order}" for n,order in ballots])+")"
    case("Pairwise voting",election+'.prefer("A","C")',sum(n for n,order in ballots if order.index("A")<order.index("C")))
    # Additional exact controls use the original inputs or a separate
    # construction. None reads the checker result to determine the answer.
    shifted = x**2 + a
    power = index % 3 + 2
    base = shifted**power
    formula = f"(x^2+{a})^{power}"
    case("Antiderivative families", f'P("{poly(sp.diff(base, x))}").integral()', formula+"+C", formula,
         show="math", also=poly(base-base.subs(x,0))+"+K¦k+"+formula, avoid=formula+"+x+C¦"+formula+"+2C")
    case("Missing domain point", f'P("x+{a}").anyForm()', f"x+{a}", f"x+{b}", show="math",
         also=f"({poly((x+a)*(x*x+c))})/(x²+{c})", avoid=f"({poly((x+a)*(x-b))})/(x-{b})")
    case("Inequality union", expr+'.where(">",0)', f"x < -{b} or x > {a}", f"x > {a}", show="math",
         also=f"(-∞,-{b})∪({a},∞)¦x>{a} or x<-{b}", avoid=f"(-∞,-{b}]∪({a},∞)")
    case("Standard polynomial form", f'P("x-{a}").mul(P("x+{b}")).standard()', polynomial,
         poly(p+1), show="math", avoid=f"(x-{a})(x+{b})¦-{a*b}+x^2{b-a:+d}x")
    case("Vertex form", f'P("{poly((x-b)**2+c)}").vertexForm()', f"(x-{b})^2+{c}",
         f"(x+{b})^2+{c}", show="math", also=f"{c}+(x-{b})²", avoid=poly((x-b)**2+c))
    case("Conditional root", f'solve("sqrt",P("x+{a*(a+1)}"),P("x"))', a+1, -a, avoid=f"-{a},{a+1}")
    case("Exclude canceled roots", f'solve("ratio",P("{poly((x-a)**2*(x-b))}"),P("x-{a}"),0)',
         b, a, avoid=f"{a},{b}")
    case("Rational arithmetic precedence", f'P("x").div({a*b})', f"x/{a*b}", f"{b}x/{a}",
         show="math", also=f"x/{a}/{b}", avoid=f"x/({a}/{b})")
    case("Multivariate antiderivative", f'P("{poly(r)}").antiderivative("y").derivative("y").at({{x:{a},y:{d}}})',
         r.subs({x:a,y:d}), dsl=f'P("{poly(r)}").antiderivative("y").derivative("y").at(record("x",{a},"y",{d}))')
    lo, hi = sorted((a,b))
    case("Finite polynomial series", f'sigma(P("k^2+{d}"),"k",{lo},{hi})', sum(i*i+d for i in range(lo,hi+1)))
    case("Infinite geometric series", f'sigma(pow(F(1,{b}),P("j")).mul({a}),"j",0,Infinity)',
         Fraction(a*b,b-1), dsl=f'sigma({a}*(1/{b})^P("j"),"j",0,"inf")')
    case("Factorial ratio", f'factorial(P("n+3")).div(factorial(P("n"))).at({b})', math.factorial(b+3)//math.factorial(b))
    case("Symbolic combinations", f'choose(P("n"),3).at({b})', math.comb(b,3))
    case("Symbolic permutations", f'arrange(P("n"),3).at({c})', math.perm(c,3))
    case("Signed rational modulo", f'mod(F(-{a},{b}),{c})', Fraction(-a,b) % c)
    # The constructed system has determinant -ad - bc, which cannot be zero.
    sol = [a*d-b*c, c*d+d*c]
    system = [[a,b,sol[0]],[c,-d,sol[1]]]
    case("Linear system", f"solve({compact(system)})", f"{d}, -{c}", f"-{c}, {d}", rule="list")
    sign = 1 if index % 2 else -1
    case("Principal complex root",f"Complex.root(Complex({a*a-b*b},{sign*2*a*b}))",
         f"{a}{sign*b:+d}i", f"{-a}{-sign*b:+d}i", show="math", avoid=f"{a}{-sign*b:+d}i")
    n = 1000 + n % 9000
    case("Imaginary cycle", f"I.pow({n})", ["1","i","-1","-i"][n % 4],
         ["1","i","-1","-i"][(n+1)%4], show="math")
    case("Unit polar product", f'Complex.polar({a},PI.div(3)).mul(Complex.polar({b},PI.div(6)))',
         f"{a*b}i", f"{a+b}i", show="math")
    h, minute = 1 + a % 11, (b*d) % 60
    case("Time of day",f'Time({h},0,"p.m.").add({minute})',f"{h}:{minute:02d} p.m.",f"{h}:{minute:02d} a.m.",
         show="text",also=f"{h+12}:{minute:02d}",avoid=f"{h}:{minute:02d}")
    case("Variable rounding step",f'rounded(zero(P("x^2-{a}"),0,{b+5}),0.05)',
         Fraction(int(mp.floor(mp.sqrt(a)*20+mp.mpf("0.5"))),20))
    # Exact elementary identities and domain controls. Values at special
    # angles are generated from definitions, separately from both engines.
    case("Chain rule", f'asin(P("{a}x")).derivative().at(0)', a)
    case("Inverse tangent derivative",f'atan(P("{a}x")).derivative().at({b})',
         Fraction(a,1+(a*b)**2))
    case("Absolute value derivative", f'abs(P("{a}x-{b}")).derivative().at(0)', -a, a)
    case("Odd root derivative", f'root(P("x"),3).derivative().at(-{a**3})', Fraction(1,3*a*a))
    case("Logarithm derivative", f'log(P("x"),{a}).derivative().at({b}).mul(ln({a}))',
         Fraction(1,b), Fraction(1,a))
    case("Exponential second derivative",f'exp(P("{a}x")).derivative().derivative().at(0)',a*a,a)
    case("Parameter in a derivative", f'exp(P("x").mul(P("t"))).derivative("x").at({{t:{a},x:0}})',
         a,1,dsl=f'exp(P("xt")).derivative("x").at(record("t",{a},"x",0))')
    case("Derivative grouping",f'P("x^{a}").mul(sin(P("x"))).derivative()',
         f'{a}x^{a-1} sin(x)+x^{a} cos(x)', f'{a}x^{a-1} cos(x)',show="math",
         also=f'x^{a-1}*({a}sin(x)+x*cos(x))',avoid=f'x^{a-1}*({a}sin(x)+x*cos(x))+0/x')
    case("Constant multiple integral", f'exp(P("x")).mul(P("t")).integral(0,ln({a}),"x").at({b})',
         b*(a-1), a*b)
    case("Sine integral",f'sin(P("{a}x")).integral(0,PI.div({a}))', Fraction(2,a))
    case("Change of variable in an integral",f'exp(P("{a}x")).integral(0,ln({b}).div({a}))',
         Fraction(b-1,a),Fraction(b,a))
    rounded("Logarithmic integral",f'P(1).div(P("x+{a}")).integral(0,{b})',mp.log1p(mp.mpf(b)/a))
    case("Inverse tangent integral",f'P({a}).div(P("x^2+{a*a}")).integral(0,{a})',
         "π/4","π/2",show="math",also="pi/4")
    case("Half-period shift",f'sin(P("x").mul(PI).div({a}))',f'sin(π*x/{a})',f'sin(π*x/{b})',
         show="math",also=f'cos(pi*x/{a}-pi/2)', avoid=f'cos(pi*x/{a}+pi/2)¦sin(pi*x/{a})*x/x')
    case("Tangent domain",f'tan(P("{a}x"))',f'tan({a}x)',f'cot({a}x)',
         show="math",also=f'sin({a}x)/cos({a}x)',avoid=f'tan({a}x)+0/(x-{b})')
    case("Doubling an angle",f'cos(P("2x")).mul({a})',f'{a}cos(2x)',f'{a}sin(2x)',show="math",
         also=f'{a}*(1-2sin(x)^2)¦{2*a}cos(x)^2-{a}',avoid=f'{a}cos(x)^2')
    case("Positive radical domain",f'root(P("x+{a}"))',f'√(x+{a})',f'√(x-{a})',
         show="math",also=f'(x+{a})^(1/2)',avoid=f'-sqrt(x+{a})¦sqrt((x+{a})*x/x)')
    case("Principal radius formula",f'Equation(P("A"),P("r").pow(2).mul(PI).mul({a*a})).solvedFor("r")',
         f'r=√(A/π)/{a}', f'r=-√(A/π)/{a}',show="math",
         also=f'r=√(A/({a*a}π))¦r=1/{a}√(A/π)',avoid=f'r=√(A/π)/{a*a}')
    # A printed key must simplify a rational logarithm. One prime gives
    # the only possible exponent ratio. Check the entire integer identity.
    prime, multiplicity = next(iter(sp.factorint(a).items()))
    exponent = Fraction(sp.factorint(b).get(prime, 0), multiplicity)
    key = (str(exponent) if a**exponent.numerator == b**exponent.denominator
           else f'log_{{{a}}}({b})')
    case("Change of logarithm base",f'Equation(pow({a},P("x")),{b}).solvedFor("x")',
         f'x={key}',f'x=log_{{{b}}}({a})',show="math",also=f'x=ln({b})/ln({a})',
         avoid=f'x=ln({a})/ln({b})')
    case("Real factor pair",f'P("x^2-{radical}").factored("reals")',
         f'(x-√{radical})(x+√{radical})', f'(x-√{radical})^2',show="math",rule="factored",
         also=f'(√{radical}+x)(x-√{radical})',avoid=f'x^2-{radical}')
    case("Complex factor pair",f'P("x^2+{radical}").factored("complex")',
         f'(x+i√{radical})(x-i√{radical})', f'(x+i√{radical})^2', show="math",rule="factored",
         also=f'(x-i√{radical})(x+i√{radical})',avoid=f'x^2+{radical}')
    case("Exact common factor", f'P("x^2+{a}x").mul(PI).factored()',
         f'πx(x+{a})', f'πx(x-{a})', show="math",rule="factored",avoid=f'πx²+{a}πx')
    case("Strict inequality membership", f'P("{a}x").where(">",{a*b}).has({b})?"yes":"no"',
         "no","yes",dsl=f'if P("{a}x").where(">",{a*b}).has({b}) {{ "yes" }} else {{ "no" }}',show="text")
    case("Point and displacement", f'Point({a},{b}).add(Vector(-{c},{d}))',
         f"({a-c}, {b+d})",f"({a+c}, {b+d})",show="math",avoid=f"({b+d}, {a-c})" if b+d!=a-c else "")
    case("Parameter interval", f'Interval({a},{a+b},"()").and(Interval({a-1},{a+c},"[]"))',
         f"({a}, {a+min(b,c)}"+(")" if b<c else "]"),
         f"[{a}, {a+min(b,c)}]",show="math",
         also=f"{a}<x"+("<" if b<c else "≤")+str(a+min(b,c)),
         avoid=f"{{x : {a}<y<{a+min(b,c)}}}")
    # Independent truth tables, enumeration, descriptive statistics and
    # path counting. New draws here do not affect earlier families.
    op, truth = (
        ("and", lambda p,q: p and q), ("or", lambda p,q: p or q), ("xor", lambda p,q: p != q),
        ("iff", lambda p,q: p == q), ("implies", lambda p,q: not p or q),
        ("nand", lambda p,q: not (p and q)), ("nor", lambda p,q: not (p or q))
    )[index % 7]
    bits = [truth(p,q) for p,q in itertools.product((True, False),repeat=2)]
    case("Truth tables",f'Logic("p").{op}("q").table()',
         ", ".join("T" if t else "F" for t in bits), ", ".join("F" if t else "T" for t in bits),show="text")
    case("Periodic bounds",f'Every({a},{b}).within(0,{3*b},"[]")',
         ", ".join(str(i) for i in range(3*b+1) if (i-a)%b==0),f"{a}",rule="list")
    case("Relation domain",f'Relation([[{a},{b}],[{c},{d}],[{a},{d}]]).domain()',
         f"{a}, {c}",f"{b}, {d}",rule="set",also=f"{{{c},{a}}}",avoid=f"{a},{c},{a}")
    case("Mean absolute deviation",data+'.mad()',sum(abs(z-mean) for z in samples)/count)
    case("Population variance",data+'.variance("population")',variance*(count-1)/count)
    masses = [math.comb(a,i)*prob**i*(1-prob)**(a-i) for i in range(a+1)]
    case("Binomial right tail",f'binomial({a},F({b},{b+c})).atLeast({k})',sum(masses[k:]))
    case("Binomial left tail",f'binomial({a},F({b},{b+c})).atMost({k})',sum(masses[:k+1]))
    rounded("Normal two-sided tail",f"normal().beyond({a/10})",mp.erfc(z/mp.sqrt(2)))
    case("Borda scores",election+'.points("B")',sum(n*(3-order.index("B")) for n,order in ballots))
    case("Schedule latest start",f'Schedule({compact(jobs)}).late("B")',a+max(b,c)-b)
    case("Unique critical path",f'Schedule({compact(jobs)}).critical()',
         "A, B, D" if b>c else "A, C, D", "A, C, D" if b>c else "A, B, D", rule="list")
    return rows


def run(seed, rounds):
    if not 1 <= rounds <= 1000:
        raise ValueError("Use 1 to 1000 rounds.")
    rng = random.Random(seed)
    results = []
    with mp.workdps(65):
        for start in range(0, rounds, 10):
            inputs = [item for i in range(start, min(start+10,rounds)) for item in generate(rng, i)]
            results.extend(matrix.execute(inputs))
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--rounds", type=int, default=25)
    parser.add_argument("--out", type=Path, help="Directory for reproducible JSON and per-family CSV")
    args = parser.parse_args()
    results = run(args.seed, args.rounds)
    errors = list(matrix.failures({"cases":results}))
    families = sorted({item["family"] for item in results})
    totals = []
    for family in families:
        cases = [r for r in results if r["family"]==family]
        totals.append(dict(family=family,cases=len(cases),both=sum(c["state"]=="both" for c in cases),
                           js=sum(c["jsCheck"]["pass"] for c in cases),rust=sum(c["rust"]["pass"] for c in cases)))
    print(f"Seed {args.seed}, {args.rounds} rounds, {len(families)} families, {len(results)} cases")
    print("Results",dict(Counter(item["state"] for item in results)))
    if args.out:
        args.out.mkdir(parents=True, exist_ok=True)
        matrix.write_csv(args.out / "oracles.csv", list(totals[0]), totals)
        evidence = dict(seed=args.seed,rounds=args.rounds, fingerprints=matrix.fingerprints(), results=results)
        (args.out/"oracles.json").write_text(json.dumps(evidence,ensure_ascii=False,separators=(",",":"))+"\n")
    for error in errors[:30]:
        print(error, file=sys.stderr)
    return int(bool(errors))


if __name__ == "__main__":
    sys.exit(main())
