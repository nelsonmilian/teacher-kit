"""Independent SymPy evaluation and JS twins of the checks used in K–8 worksheet packs.

The parser accepts only the small subset these packs exercise. New operations need both implementations.
"""
import ast
import json
import re


def _expressions(source):
    """Read the small DSL subset used by the reviewed packs. Both test oracles refuse unfamiliar syntax."""
    for line in source.strip().splitlines():
        if not line.strip():
            continue
        name, body = re.fullmatch(r"(?:let\s+(\w+|\([\w\s,]+\))\s*=\s*)?(.*)", line.strip()).groups()
        if name and name.startswith("("):
            # let (a, b, c) = list takes the list apart, one name to each item.
            name = tuple(part.strip() for part in name.strip("()").split(","))
        if choice := re.fullmatch(r"if (.+) \{ (.+) \} else \{ (.+) \}", body):
            condition, yes, no = choice.groups()
            body = f"({yes} if {condition} else {no})"
        # Python reserves 'in' and 'is' and spells exponentiation with two stars.
        body = body.replace(".in(", ".inverse(").replace(".is(", ".is_(").replace("^", "**").replace("&&", "and")
        yield name, ast.parse(body, mode="eval").body


# A second opinion from outside the kit. SymPy works the checks with its own rationals, units and geometry.
# Lists keep their order, clocks keep the half of the day, and an unevaluated sum or product keeps its operations.
def oracle():
    import operator
    from datetime import datetime, timedelta

    import sympy as sp
    from sympy.physics import units as u

    R = sp.Rational
    # SymPy has no gallon. U.S. law defines one as 231 cubic inches.
    sizes = {"yd": u.yard, "ft": u.foot, "qt": u.quart, "gal": 231 * u.inch**3, "h": u.hour, "min": u.minute,
             "kg": u.kilogram, "g": u.gram, "in": u.inch, "cm": u.centimeter, "m": u.meter}

    def number(text):
        """A written number as a rational: 5/4, 4 2/5, -2 1/2, 3.75, 35 ft, $35, 47¢ (a count of cents)."""
        text = str(text).strip().removeprefix("$").removesuffix("¢").strip()
        text = re.sub(r"\s+(?:" + "|".join(sizes) + ")$", "", str(text).replace("−", "-").replace(",", "").strip())
        whole, _, part = text.lstrip("-").strip().rpartition(" ")
        return (-1 if text.startswith("-") else 1) * ((R(whole) if whole else 0) + R(part))

    def clock(hour, minute=None, half=None):
        # A clock face has no half of the day: 7:30 is read without a.m. or p.m.
        if minute is None:
            return datetime.strptime(hour, "%I:%M")
        if half is None:
            return datetime.strptime(f"{hour}:{int(minute):02}", "%I:%M")
        return datetime.strptime(f"{hour}:{int(minute):02} {half.replace('.', '')}", "%I:%M %p")

    def operation(name, *items):
        # Commuting and regrouping children preserve a written form. Folding to the total would lose it.
        flat = [part for item in items
                for part in (item[1] if isinstance(item, tuple) and len(item) == 2 and item[0] == name else (item,))]
        return name, tuple(sorted(flat, key=str))

    def written(node):
        match node:
            case ast.BinOp(left=a, op=ast.Add(), right=b):
                return operation("sum", written(a), written(b))
            case ast.BinOp(left=a, op=ast.Mult(), right=b):
                return operation("product", written(a), written(b))
            case ast.BinOp(left=a, op=ast.Sub(), right=b):
                return "difference", written(a), written(b)
            case ast.BinOp(left=a, op=ast.Pow(), right=b):
                return "power", written(a), written(b)
            case ast.UnaryOp(op=ast.USub(), operand=a):
                return -written(a)
            case ast.Constant(value=v):
                return R(str(v))
            case ast.BinOp(left=a, op=ast.Div(), right=b):
                return written(a) / written(b)
        raise ValueError(ast.dump(node))

    def algebra(text):
        """Parse a polynomial or rational monomial expression in x, y using exact rationals."""
        s = text.replace("−", "-").replace("·", "*").replace("×", "*")
        s = s.replace(r"\dfrac", r"\frac").replace(r"\left", "").replace(r"\right", "")
        while r"\frac" in s:
            nxt = re.sub(r"\\frac\{([^{}]+)\}\{([^{}]+)\}", r"((\1)/(\2))", s)
            if nxt == s:
                raise ValueError(f"Unparsed fraction in {text}")
            s = nxt
        s = re.sub(r"\^\{([^{}]+)\}", r"^(\1)", s)
        s = re.sub(r"(\d(?:\.\d+)?)\s*([xy(])", r"\1*\2", s)
        s = re.sub(r"([xy)])\s*([xy(])", r"\1*\2", s)
        s = re.sub(r"\)\s*(\d)", r")*\1", s)
        val = evaluate(ast.parse(s.replace("^", "**"), mode="eval").body,
                       {"x": sp.Symbol("x"), "y": sp.Symbol("y")})
        return sp.simplify(sp.together(val))

    def read(text):
        """Read the key, computed result or trap independently of the program that produced it."""
        text = str(text).strip().replace("−", "-").replace(r"\times", "×")
        if ":" in text:
            text = text.replace(".", "")
            return datetime.strptime(text, "%I:%M %p" if text[-1] in "Mm" else "%I:%M")
        if "," in text and not re.fullmatch(r"-?\d{1,3}(,\d{3})+", text):
            parts = [v.strip() for v in text.split(",")]
            if all(v.rpartition(" ")[2] in sizes for v in parts):
                return [number(v) * sizes[v.rpartition(" ")[2]] for v in parts]
            return [read(v) for v in parts]
        if text.lower() in ("true", "false"):
            return text.lower() == "true"
        if re.fullmatch("[A-Za-z][A-Za-z -]*", text):
            return text
        if "=" in text:
            left, right = text.split("=")
            lhs = re.sub(r"(\d)n", r"\1*n", left.strip())
            return (evaluate(ast.parse(lhs, mode="eval").body, {"n": sp.Symbol("n")}), number(right))
        if re.search(r"\b[xy]\b|(?:\d|\))[xy]|[xy]\^", text):
            return algebra(text)
        text = re.sub(r"\^\{(-?\d+)\}", r"^\1", text)
        if scientific := re.fullmatch(r"(-?\d+(?:\.\d+)?)\s*×\s*10\^(-?\d+)", text):
            coefficient, exponent = map(R, scientific.groups())
            assert 1 <= abs(coefficient) < 10, f"Unnormalized scientific notation {text}"
            return coefficient * 10 ** exponent
        if " - " in text or any(op in text for op in "×+*^"):
            return written(ast.parse(text.replace("×", "*").replace("^", "**"), mode="eval").body)
        return number(text)

    def unit(amount, name):
        count = sp.simplify(u.convert_to(amount / sizes[name], [u.meter, u.kilogram, u.second]))
        assert count.is_Rational, f"{amount} is no amount in {name}"
        return count

    def rounded(value, step):
        # School rounding takes a half away from zero. SymPy's own round takes it to the even neighbour.
        return sp.sign(value) * sp.floor(sp.Abs(value) / step + R(1, 2)) * step

    def area(*corners):
        return sp.Abs(sp.Polygon(*corners).area)

    def shape(corners):
        polygon = sp.Polygon(*corners)
        sides = polygon.sides
        assert len(sides) == len(corners)
        if len(sides) == 3:
            name = "triangle"
        elif len(sides) == 4 and all(angle == sp.pi / 2 for angle in polygon.angles.values()):
            name = "square" if len({s.length for s in sides}) == 1 else "rectangle"
        else:
            raise ValueError(f"Unreviewed polygon {corners}")
        return {"name": name, "sides": R(len(sides))}

    def image(point, *moves):
        axes = {"reflect over the x-axis": (1, 0), "reflect over the y-axis": (0, 1),
                "reflect over y = x": (1, 1)}
        point = sp.Point(point)
        for move in moves:
            if move.startswith("translate "):
                point = point.translate(*map(number, move.removeprefix("translate ").split(",")))
            elif rot := re.fullmatch(r"rotate\s+(90|180|270)(?:\s+about\s+\(([^,]+),\s*([^)]+)\))?", move):
                deg, cx, cy = rot.groups()
                center = sp.Point(number(cx), number(cy)) if cx is not None else sp.Point(0, 0)
                dx, dy = point.x - center.x, point.y - center.y
                rx, ry = {"90": (-dy, dx), "180": (-dx, -dy), "270": (dy, -dx)}[deg]
                point = sp.Point(center.x + rx, center.y + ry)
            elif dil := re.fullmatch(r"dilate\s+([^\s]+)(?:\s+about\s+\(([^,]+),\s*([^)]+)\))?", move):
                factor, cx, cy = dil.groups()
                k = number(factor)
                center = sp.Point(number(cx), number(cy)) if cx is not None else sp.Point(0, 0)
                point = sp.Point(center.x + k * (point.x - center.x), center.y + k * (point.y - center.y))
            else:
                point = point.reflect(sp.Line((0, 0), axes[move]))
        return point

    def triangle_class(a, b, c):
        assert a > 0 and b > 0 and c > 0 and a + b > c and a + c > b and b + c > a, (a, b, c)
        if a == b == c:
            return "equilateral"
        return "isosceles" if len({a, b, c}) == 2 else "scalene"

    def make_poly(*args):
        if len(args) == 1 and isinstance(args[0], str):
            return sp.Symbol(args[0])
        x = sp.Symbol("x")
        return sum(c * x**i for i, c in enumerate(reversed(args)))

    def inverse(rule, result):
        op, amount = rule.split()
        operand = number(amount)
        return {"+": operator.sub, "-": operator.add, "×": operator.truediv, "÷": operator.mul}[op](result, operand)

    def term(first, step, index, *, geometric=False):
        # Walk from the first term rather than using the engine's closed form.
        for _ in range(index):
            first = first * step if geometric else first + step
        return {"term": first}

    def words(n):
        small = ("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen "
                 "fifteen sixteen seventeen eighteen nineteen").split()
        tens = "zero ten twenty thirty forty fifty sixty seventy eighty ninety".split()
        n = int(n)
        assert 0 <= n <= 1000
        if n == 1000:
            return "one thousand"
        if n >= 100:
            # American style: no "and" after the hundreds.
            return small[n // 100] + " hundred" + (" " + words(n % 100) if n % 100 else "")
        if n < 20:
            return small[n]
        return tens[n // 10] + ("-" + small[n % 10] if n % 10 else "")

    spoken = {words(n): R(n) for n in range(1001)}

    def expanded(n):
        """A whole number as the sum of its digits' place values, zeros left out: 709 is 700 + 9."""
        assert n.is_Integer and 0 <= n, n
        parts = [R(int(d)) * 10 ** at for at, d in enumerate(reversed(str(int(n)))) if d != "0"][::-1]
        return parts[0] if len(parts) == 1 else operation("sum", *parts)

    def histogram(data, low, high, step):
        """Counts in bins of width step from low to high, each bin closed on the left; the last also on the right."""
        bins = int((high - low) / step)
        assert bins * step == high - low and all(low <= x <= high for x in data), (data, low, high, step)
        return [R(sum(1 for x in data if low + i * step <= x < low + (i + 1) * step
                      or (i == bins - 1 and x == high))) for i in range(bins)]

    def family(shape, kind):
        # A square is also a rectangle, a rhombus and a parallelogram.
        wider = {"square": {"square", "rectangle", "rhombus", "parallelogram", "quadrilateral"},
                 "rectangle": {"rectangle", "parallelogram", "quadrilateral"}, "triangle": {"triangle"}}
        return kind in wider[shape["name"]]

    def picture(value):
        if isinstance(value, dict):
            return {k: picture(v) for k, v in value.items()}
        if isinstance(value, list):
            return list(map(picture, value))
        if type(value) is int or (isinstance(value, str) and re.fullmatch(r"-?(?:\d+ )?\d+(?:[./]\d+)?", value)):
            return number(value)
        return value

    helpers = dict(
        abs=sp.Abs, floor=sp.floor, ceil=sp.ceiling, rounded=rounded, Point=sp.Point,
        count_groups=sum, max=max, min=min, equal_share=operator.truediv, words=words,
        ordinal=lambda n: dict(enumerate("first second third fourth fifth".split(), 1))[n], Shape=shape, image=image,
        Difference=lambda a, b: ("difference", a, b), Power=lambda a, b: ("power", a, b),
        dist=lambda p, q: p.distance(q), polygon_perimeter=lambda sides: sp.Add(*sides),
        qty=lambda count, name: count * sizes[name], unit=unit,
        rect_area=lambda a, b: area((0, 0), (a, 0), (a, b), (0, b)),
        triangle_area=lambda b, h: area((0, 0), (b, 0), (0, h)),
        trapezoid_area=lambda a, b, h: area((0, 0), (a, 0), (b, h), (0, h)),
        prism_volume=operator.mul,
        angle_pair=lambda kind, a: {"complementary": 90, "supplementary": 180}[kind] - a,
        polygon_angle_sum=lambda n: R(int(n) - 2) * 180,
        triangle_class=triangle_class, hypotenuse=lambda a, b: sp.sqrt(a**2 + b**2),
        poly_eval=lambda p, x: sp.expand(p).subs(sp.Symbol("x"), x),
        rational=operator.truediv, unit_rate=lambda n, d: n / d,
        slope=lambda p, q: (q.y - p.y) / (q.x - p.x),
        Matrix=sp.Matrix, solve_linear=lambda A, b: list(A.LUsolve(sp.Matrix(b))),
        choose=sp.binomial,
        binomial_pmf=lambda n, k, p: R(0) if k > n else sp.binomial(n, k) * (p ** k) * ((1 - p) ** (n - k)),
        known=lambda x: x, extra=lambda x: None, money=lambda x: x, keep=lambda name, value, *form: value,
        mod=sp.Mod, number=lambda text: spoken[str(text).strip().lower()], expanded=expanded, histogram=histogram,
        midpoint=lambda p, q: sp.Point(p).midpoint(sp.Point(q)), sqrt=sp.sqrt, gcd=sp.gcd,
        primes=lambda n: sp.factorint(n, multiple=True), is_prime=sp.isprime, len=lambda x: R(len(x)), range=lambda *a: list(range(*a)),
        arith_seq=term, geom_seq=lambda *args: term(*args, geometric=True), Time=clock, P=make_poly,
        Product=lambda *a: operation("product", *a), Sum=lambda *a: operation("sum", *a), Equation=lambda a, b: (a, b))
    ops = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul, ast.Div: operator.truediv,
           ast.Pow: operator.pow, ast.Eq: operator.eq, ast.NotEq: operator.ne,
           ast.Lt: operator.lt, ast.Gt: operator.gt, ast.LtE: operator.le, ast.GtE: operator.ge}

    def evaluate(node, env):
        def get(item):
            return evaluate(item, env)

        match node:
            case ast.Constant(value=str() as s):
                return s
            case ast.Constant(value=v):
                return R(str(v))
            case ast.Name(id=name):
                return env[name]
            case ast.List(elts=items):
                return list(map(get, items))
            case ast.Subscript(value=items, slice=index):
                return get(items)[get(index)]
            case ast.Attribute(value=obj, attr=field):
                value = get(obj)
                if isinstance(value, datetime) and field in ("hour", "minute"):
                    return R(value.hour % 12 or 12) if field == "hour" else R(value.minute)
                if isinstance(value, sp.Point) and field in ("x", "y"):
                    return value.x if field == "x" else value.y
                return value[field]
            case ast.UnaryOp(op=ast.USub(), operand=inner):
                return -get(inner)
            case ast.BoolOp(op=ast.And(), values=items):
                return all(map(get, items))
            case ast.BinOp(left=a, op=op, right=b) | ast.Compare(left=a, ops=[op], comparators=[b]):
                return ops[type(op)](get(a), get(b))
            case ast.IfExp(test=condition, body=yes, orelse=no):
                return get(yes) if get(condition) else get(no)
            case ast.Call(func=ast.Name(id=name), args=args):
                return helpers[name](*map(get, args))
            case ast.Call(func=ast.Attribute(value=ast.Call(func=ast.Name(id="Machine"), args=[rule]),
                                             attr="inverse"), args=[output]):
                return inverse(get(rule), get(output))
            case ast.Call(func=ast.Attribute(value=ast.Call(func=ast.Name(id="expanded"), args=[v]),
                                             attr="value"), args=[]):
                return get(v)
            case ast.Call(func=ast.Attribute(value=obj, attr="add"), args=[minutes]):
                return get(obj) + timedelta(minutes=int(get(minutes)))
            case ast.Call(func=ast.Attribute(value=obj, attr="is_"), args=[kind]):
                return family(get(obj), get(kind))
            case ast.Call(func=ast.Attribute(value=obj, attr="factored"), args=_):
                # A factoring is the same polynomial written another way: SymPy compares it by value.
                return sp.expand(get(obj))
        raise ValueError(ast.dump(node))

    def work(source, problem):
        def given(value):
            if isinstance(value, list):
                return list(map(given, value))
            if isinstance(value, str) and not re.fullmatch(r"[-−$\d., /¢]+(?:\s+[a-z]+)?", value.strip()):
                return value
            return number(value)

        env = {"given": {k: given(v) for k, v in problem.get("given", {}).items()},
               "figure": picture(problem.get("figure"))}
        for name, node in _expressions(source):
            value = evaluate(node, env)
            if isinstance(name, tuple):
                assert len(name) == len(value), (name, value)
                env.update(zip(name, value))
            elif name:
                env[name] = value
        if isinstance(value, sp.Expr):
            value = sp.simplify(sp.together(value))
            if value.free_symbols:
                assert value.free_symbols <= {sp.Symbol("x"), sp.Symbol("y")}, f"{source} gives {value}"
            else:
                assert value.is_Rational, f"{source} gives {value}"
        return value

    return read, work


def as_js(source):
    methods = {ast.Add: "add", ast.Sub: "sub", ast.Mult: "mul", ast.Div: "div", ast.Pow: "pow"}

    def js(node):
        match node:
            case ast.Constant(value=str() as text):
                return json.dumps(text)
            case ast.Constant(value=number):
                return f'F("{number}")'
            case ast.Attribute(value=ast.Name(id="given"), attr=name):
                # A given in words or a clock time stays text, as the DSL keeps it.
                return f"(/[a-z:]/i.test(String(given.{name})) ? given.{name} : F(given.{name}))"
            case ast.Attribute(value=ast.Name(id="figure"), attr=name):
                return f"figure.{name}"
            case ast.Attribute(value=obj, attr=("polygon" | "name" | "x" | "y") as field):
                return f"{js(obj)}.{field}"
            case ast.Attribute(value=ast.Call(func=ast.Name(id=kind), args=[a, d, i]), attr="term"):
                if kind == "arith_seq":
                    return f"({js(a)}).add(({js(d)}).mul({js(i)}))"
                if kind == "geom_seq":
                    return f"({js(a)}).mul(({js(d)}).pow({js(i)}))"
                raise ValueError(kind)
            case ast.Attribute(value=obj, attr=("turn" | "hour" | "minute" | "sides") as field):
                return f"F({js(obj)}.{field})"
            case ast.Subscript(value=ast.Subscript(value=ast.Attribute(attr="shape" | "measure" | "dashed") as obj,
                                                    slice=ast.Constant(value=i)), slice=ast.Constant(value=j)):
                return f"F({js(obj)}[{i}][{j}])"
            case ast.Subscript(value=ast.Attribute(attr="objects" | "measure" | "labels") as obj, slice=ast.Constant(value=i)):
                return f"F({js(obj)}[{i}])"
            case ast.Subscript(value=obj, slice=ast.Constant(value=i)):
                return f"{js(obj)}[{i}]"
            case ast.Subscript(value=obj, slice=index):
                return f"{js(obj)}[Number({js(index)})]"
            case ast.Call(func=ast.Attribute(value=obj, attr=method), args=args):
                name = {"inverse": "in", "value": "value", "add": "add", "factored": "factored", "is_": "is"}[method]
                return f"{js(obj)}.{name}({', '.join(map(js, args))})"
            case ast.IfExp(test=condition, body=yes, orelse=no):
                return f"({js(condition)} ? {js(yes)} : {js(no)})"
            case ast.BoolOp(op=ast.And(), values=items):
                return "(" + " && ".join(map(js, items)) + ")"
            case ast.Compare(left=a, ops=[ast.Eq()], comparators=[ast.Constant(value=str()) as b]):
                return f"({js(a)} === {js(b)})"
            case ast.Compare(left=ast.Call(func=ast.Name(id="image")) as a, ops=[ast.Eq()], comparators=[b]):
                return ("(function(p, q) { return p.x.eq(q.x) && p.y.eq(q.y); })"
                        f"({js(a)}, {js(b)})")
            case ast.Compare(left=ast.Call(func=ast.Name(id="qty")) as a, ops=[op], comparators=[b]):
                symbol = {ast.Lt: "<", ast.Gt: ">", ast.Eq: "==="}[type(op)]
                return f"({js(a)}.cmp({js(b)}) {symbol} 0)"
            case ast.Compare(left=a, ops=[ast.NotEq()], comparators=[b]):
                return f"(!({js(a)}).eq({js(b)}))"
            case ast.Compare(left=a, ops=[op], comparators=[b]):
                method = {ast.Eq: "eq", ast.Lt: "lt", ast.Gt: "gt", ast.LtE: "le", ast.GtE: "ge"}[type(op)]
                return f"({js(a)}).{method}({js(b)})"
            case ast.Name(id=name):
                return name
            case ast.List(elts=items):
                return "[" + ", ".join(map(js, items)) + "]"
            case ast.UnaryOp(op=ast.USub(), operand=inner):
                return f"({js(inner)}).neg()"
            case ast.BinOp(left=left, op=ast.Pow(), right=right):
                return (f"(function(a, b) {{ return a.pow(typeof a.at === 'function' || a.above !== undefined"
                        f" ? Number(b) : b); }})({js(left)}, {js(right)})")
            case ast.BinOp(left=left, op=op, right=right):
                return f"({js(left)}).{methods[type(op)]}({js(right)})"
            case ast.Call(func=ast.Name(id=name), args=args):
                a = [js(arg) for arg in args]
                match name:
                    case "max" | "min":
                        return f"F(Math.{name}({', '.join('Number(' + v + ')' for v in a)}))"
                    case "count_groups":
                        return f"F(sum({a[0]}))"
                    case "ordinal" | "words" | "Difference" | "Power" | "Shape" | "image":
                        return f"{name}({', '.join(a)})"
                    case "equal_share":
                        return f"({a[0]}).div({a[1]})"
                    case "range":
                        return f"range({', '.join('Number(' + value + ')' for value in a)})"
                    case "len":
                        return f"F({a[0]}.length)"
                    case "sqrt":
                        return f"root({a[0]})"
                    case "primes":
                        return f"primes({a[0]}).list().map(x => F(x))"
                    case "is_prime":
                        return f"(primes({a[0]}).list().length === 1)"
                    case "gcd":
                        return ("(function(a, b) { while (!b.eq(0)) { const r = mod(a, b); a = b; b = r; }"
                                f" return a; }})({a[0]}, {a[1]})")
                    case "number":
                        return f"F(number({a[0]}))"
                    case "midpoint":
                        return f"({a[0]}).midpoint({a[1]})"
                    case "money":
                        # The page engine holds an amount as a plain number and reads its sign from the answer.
                        return f"({a[0]})"
                    case "abs" | "known" | "Point" | "P" | "Product" | "Sum" | "Equation" | "Time" | "Machine" | "expanded" | "Matrix" | "mod" | "keep":
                        return f"{name}({', '.join(a)})"
                    case "poly_eval":
                        return f"(function(p, x) {{ return typeof p.at === 'function' ? p.at(x) : p; }})({a[0]}, {a[1]})"
                    case "rational" | "unit_rate":
                        return f"({a[0]}).div({a[1]})"
                    case "slope":
                        return f"({a[0]}).slope({a[1]})"
                    case "solve_linear":
                        return (f"(function(A, b) {{ return solve(A.rows.map(function(r, i) {{ return r.concat([b[i]]); }})); }})"
                                f"({a[0]}, {a[1]})")
                    case "triangle_class":
                        return (f"(function(a, b, c) {{ if (!(a.gt(0) && b.gt(0) && c.gt(0) && a.add(b).gt(c) &&"
                                f" a.add(c).gt(b) && b.add(c).gt(a))) throw new Error('not a triangle');"
                                f" return a.eq(b) && b.eq(c) ? 'equilateral' : (a.eq(b) || b.eq(c) || a.eq(c)"
                                f" ? 'isosceles' : 'scalene'); }})({a[0]}, {a[1]}, {a[2]})")
                    case "hypotenuse":
                        return f"root(({a[0]}).mul({a[0]}).add(({a[1]}).mul({a[1]})))"
                    case "polygon_angle_sum":
                        return f"({a[0]}).sub(F('2')).mul(F(known(180)))"
                    case "choose":
                        return f"choose(Number({a[0]}), Number({a[1]}))"
                    case "binomial_pmf":
                        return f"binomial(Number({a[0]}), {a[2]}).exactly(Number({a[1]}))"
                    case "floor" | "ceil" | "rounded":
                        return f"F({name}({', '.join(a)}))"
                    case "extra":
                        return f"extra(given.{args[0].attr})"
                    case "polygon_perimeter":
                        return f"F(sum({a[0]}))"
                    case "qty":
                        return f"Amount({a[0]}, {a[1]})"
                    case "unit":
                        return f"F(({a[0]}).to({a[1]}))"
                    case "dist":
                        return f"({a[0]}).distance({a[1]})"
                    case "rect_area" | "prism_volume":
                        return f"({a[0]}).mul({a[1]})"
                    case "triangle_area":
                        return f'({a[0]}).mul({a[1]}).div(F("2"))'
                    case "trapezoid_area":
                        return f'({a[0]}).add({a[1]}).mul({a[2]}).div(F("2"))'
                    case "angle_pair":
                        whole = {"complementary": 90, "supplementary": 180}[args[0].value]
                        return f"F(known({whole})).sub({a[1]})"
        raise ValueError(ast.dump(node))

    lines = list(_expressions(source))
    out = []
    for at, (name, node) in enumerate(lines):
        code = js(node)
        # The page checker asks for a written verdict where the DSL accepts a boolean.
        if at == len(lines) - 1:
            if isinstance(node, ast.Compare):
                code = f"String({code})"
            elif isinstance(node, ast.List) and node.elts and all(
                    isinstance(e, (ast.Compare, ast.BoolOp)) for e in node.elts):
                code = f"({code}).map(String)"
        if isinstance(name, tuple):
            name = "[" + ", ".join(name) + "]"
        out.append(f"const {name} = {code};" if name else f"return {code};" if at == len(lines) - 1 else f"{code};")
    return " ".join(out)
