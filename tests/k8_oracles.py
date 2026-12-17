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
        name, body = re.fullmatch(r"(?:let\s+(\w+)\s*=\s*)?(.*)", line.strip()).groups()
        if choice := re.fullmatch(r"if (.+) \{ (.+) \} else \{ (.+) \}", body):
            condition, yes, no = choice.groups()
            body = f"({yes} if {condition} else {no})"
        # Python reserves 'in' and spells exponentiation with two stars.
        body = body.replace(".in(", ".inverse(").replace("^", "**").replace("&&", "and")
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
        """A written number as a rational: 5/4, 4 2/5, -2 1/2, 3.75, 35 ft."""
        text = re.sub(r"\s+(?:" + "|".join(sizes) + ")$", "", str(text).replace("−", "-").replace(",", "").strip())
        whole, _, part = text.lstrip("-").strip().rpartition(" ")
        return (-1 if text.startswith("-") else 1) * ((R(whole) if whole else 0) + R(part))

    def clock(hour, minute=None, half=None):
        if minute is None:
            return datetime.strptime(hour, "%I:%M")
        return datetime.strptime(f"{hour}:{int(minute):02} {half.replace('.', '')}", "%I:%M %p")

    def operation(name, *items):
        # Commuting children preserves a written form. Folding the operation to its total would lose it.
        return name, tuple(sorted(items, key=str))

    def read(text):
        """Read the key, computed result or trap independently of the program that produced it."""
        text = str(text).strip().replace("−", "-").replace(r"\times", "×")
        if ":" in text:
            return datetime.strptime(text.replace(".", ""), "%I:%M %p")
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
        if " - " in text:
            return ("difference", *map(read, text.split(" - ")))
        if "×" in text or "+" in text or "*" in text:
            if "+" in text:
                return operation("sum", *map(read, text.split("+")))
            return operation("product", *map(read, re.split("[×*]", text)))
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
                point = point.translate(*map(int, move.removeprefix("translate ").split(",")))
            else:
                point = point.reflect(sp.Line((0, 0), axes[move]))
        return point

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
        assert 0 <= n <= 100 and n.is_Integer
        if n == 100:
            return "one hundred"
        if n < 20:
            return small[n]
        return tens[n // 10] + ("-" + small[n % 10] if n % 10 else "")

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
        Difference=lambda a, b: ("difference", a, b),
        dist=lambda p, q: p.distance(q), polygon_perimeter=lambda sides: sp.Add(*sides),
        qty=lambda count, name: count * sizes[name], unit=unit,
        rect_area=lambda a, b: area((0, 0), (a, 0), (a, b), (0, b)),
        triangle_area=lambda b, h: area((0, 0), (b, 0), (0, h)),
        trapezoid_area=lambda a, b, h: area((0, 0), (a, 0), (b, h), (0, h)),
        prism_volume=operator.mul,
        angle_pair=lambda kind, a: {"complementary": 90, "supplementary": 180}[kind] - a,
        known=lambda x: x, extra=lambda x: None, sqrt=sp.sqrt, gcd=sp.gcd,
        primes=lambda n: sp.factorint(n, multiple=True), is_prime=sp.isprime, len=lambda x: R(len(x)), range=lambda *a: list(range(*a)),
        arith_seq=term, geom_seq=lambda *args: term(*args, geometric=True), Time=clock, P=sp.Symbol,
        Product=lambda *a: operation("product", *a), Sum=lambda *a: operation("sum", *a), Equation=lambda a, b: (a, b))
    ops = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul, ast.Div: operator.truediv,
           ast.Pow: operator.pow, ast.Eq: operator.eq, ast.Lt: operator.lt, ast.Gt: operator.gt, ast.LtE: operator.le}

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
        raise ValueError(ast.dump(node))

    def work(source, problem):
        env = {"given": {k: number(v) for k, v in problem.get("given", {}).items()},
               "figure": picture(problem.get("figure"))}
        for name, node in _expressions(source):
            value = evaluate(node, env)
            if name:
                env[name] = value
        if isinstance(value, sp.Expr):
            value = sp.simplify(value)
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
                return f"F(given.{name})"
            case ast.Attribute(value=ast.Name(id="figure"), attr=name):
                return f"figure.{name}"
            case ast.Attribute(value=obj, attr=("polygon" | "name") as field):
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
            case ast.Subscript(value=ast.Attribute(attr="objects" | "measure") as obj, slice=ast.Constant(value=i)):
                return f"F({js(obj)}[{i}])"
            case ast.Subscript(value=obj, slice=ast.Constant(value=i)):
                return f"{js(obj)}[{i}]"
            case ast.Subscript(value=obj, slice=index):
                return f"{js(obj)}[Number({js(index)})]"
            case ast.Call(func=ast.Attribute(value=obj, attr=method), args=args):
                name = {"inverse": "in", "value": "value", "add": "add"}[method]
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
            case ast.Compare(left=a, ops=[op], comparators=[b]):
                method = {ast.Eq: "eq", ast.Lt: "lt", ast.Gt: "gt", ast.LtE: "le"}[type(op)]
                return f"({js(a)}).{method}({js(b)})"
            case ast.Name(id=name):
                return name
            case ast.List(elts=items):
                return "[" + ", ".join(map(js, items)) + "]"
            case ast.UnaryOp(op=ast.USub(), operand=inner):
                return f"({js(inner)}).neg()"
            case ast.BinOp(left=left, op=op, right=right):
                return f"({js(left)}).{methods[type(op)]}({js(right)})"
            case ast.Call(func=ast.Name(id=name), args=args):
                a = [js(arg) for arg in args]
                match name:
                    case "max" | "min":
                        return f"F(Math.{name}({', '.join('Number(' + v + ')' for v in a)}))"
                    case "count_groups":
                        return f"F(sum({a[0]}))"
                    case "ordinal" | "words" | "Difference" | "Shape" | "image":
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
                    case "abs" | "known" | "Point" | "P" | "Product" | "Sum" | "Equation" | "Time" | "Machine" | "expanded":
                        return f"{name}({', '.join(a)})"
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
        if isinstance(node, ast.Compare) and at == len(lines) - 1:
            code = f"String({code})"
        out.append(f"const {name} = {code};" if name else f"return {code};" if at == len(lines) - 1 else f"{code};")
    return " ".join(out)
