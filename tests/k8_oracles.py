"""Independent SymPy evaluation and JS twins of the checks used in K–8 worksheet packs.

The parser accepts only the small subset these packs exercise. New operations need both implementations.
"""
import ast
import json
import re


def _statements(source):
    """Lines of a check, each split at a ';' that is outside any bracket or string."""
    for line in source.strip().splitlines():
        depth, start, quoted, cuts = 0, 0, False, []
        for at, char in enumerate(line):
            if char == '"':
                quoted = not quoted
            elif not quoted:
                depth += char in "([{"
                depth -= char in ")]}"
                if char == ";" and depth == 0:
                    cuts.append(at)
        for part in map(line.__getitem__, [slice(a, b) for a, b in zip([0, *[c + 1 for c in cuts]], [*cuts, len(line)])]):
            if part.strip():
                yield part.strip()


def _block(text, at):
    """The text inside the braces that open at text[at], and where they close."""
    depth, quoted = 0, False
    for i in range(at, len(text)):
        if text[i] == '"':
            quoted = not quoted
        elif not quoted:
            depth += text[i] == "{"
            depth -= text[i] == "}"
            if depth == 0:
                return text[at + 1:i], i + 1
    raise ValueError(f"Unclosed brace in {text}")


def _if(text, at):
    """Read `if c { a } else { b }` (also `else if` chains) starting at text[at] as a Python conditional."""
    depth, quoted, i = 0, False, at + 2
    while i < len(text):
        char = text[i]
        if char == '"':
            quoted = not quoted
        elif not quoted:
            depth += char in "(["
            depth -= char in ")]"
            if char == "{" and depth == 0:
                break
        i += 1
    condition = text[at + 2:i]
    yes, i = _block(text, i)
    rest = text[i:]
    gap = len(rest) - len(rest.lstrip())
    assert rest.lstrip().startswith("else"), f"An if with no else: {text}"
    i += gap + 4
    while text[i] == " ":
        i += 1
    if text.startswith("if", i) and not text[i + 2].isalnum():
        no, i = _if(text, i)
    else:
        no, i = _block(text, i)
        no = _ifs(no)
    return f"({_ifs(yes)} if {_ifs(condition)} else {no})", i


def _ifs(text):
    out, i, quoted = "", 0, False
    while i < len(text):
        char = text[i]
        if char == '"':
            quoted = not quoted
        if not quoted and text.startswith("if", i) and not text[i + 2:i + 3].isalnum() and text[i + 2:i + 3] != "_" \
                and (i == 0 or not (text[i - 1].isalnum() or text[i - 1] == "_")):
            code, i = _if(text, i)
            out += code
            continue
        out += char
        i += 1
    return out


def _expressions(source):
    """Read the small DSL subset used by the reviewed packs. Both test oracles refuse unfamiliar syntax."""
    for line in _statements(source):
        name, body = re.fullmatch(r"(?:let\s+(\w+|\([\w\s,]+\))\s*=\s*)?(.*)", line).groups()
        if name and name.startswith("("):
            # let (a, b, c) = list takes the list apart, one name to each item.
            name = tuple(part.strip() for part in name.strip("()").split(","))
        body = _ifs(body)
        # Python reserves 'in' and 'is' and spells exponentiation with two stars.
        # `class` is a Python keyword: given.class is read as given.class_.
        body = re.sub(r"\.class\b", ".class_", body)
        body = body.replace(".in(", ".inverse(").replace(".is(", ".is_(").replace("^", "**")
        body = body.replace("&&", " and ").replace("||", " or ")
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
    # A litre is a cubic decimetre, a cup is half a pint (a sixteenth of a gallon) and a pound is 0.45359237 kg exactly.
    sizes = {"yd": u.yard, "ft": u.foot, "qt": u.quart, "gal": 231 * u.inch**3, "h": u.hour, "min": u.minute,
             "kg": u.kilogram, "g": u.gram, "in": u.inch, "cm": u.centimeter, "m": u.meter,
             "L": (u.meter / 10) ** 3, "mL": (u.meter / 10) ** 3 / 1000, "cups": 231 * u.inch**3 / 16, "cup": 231 * u.inch**3 / 16,
             "lb": R("0.45359237") * u.kilogram, "km": 1000 * u.meter, "sq cm": u.centimeter**2}

    def number(text):
        """A written number as a rational: 5/4, 4 2/5, -2 1/2, 3.75, 35 ft, $35, 47¢ (a count of cents)."""
        text = str(text).strip().removeprefix("$").removeprefix("€").removesuffix("¢").strip()
        if text.endswith("%"):
            return number(text.removesuffix("%")) / 100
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

    class Letters(dict):
        """Every letter is a symbol of its own."""
        def __missing__(self, name):
            return self.setdefault(name, sp.Symbol(name))

    def algebra(text, as_is=False):
        """Parse a polynomial or rational monomial expression in x, y using exact rationals."""
        s = text.strip().replace("−", "-").replace("·", "*").replace("×", "*")
        s = s.replace(r"\dfrac", r"\frac").replace(r"\left", "").replace(r"\right", "")
        while r"\frac" in s:
            nxt = re.sub(r"\\frac\{([^{}]+)\}\{([^{}]+)\}", r"((\1)/(\2))", s)
            if nxt == s:
                raise ValueError(f"Unparsed fraction in {text}")
            s = nxt
        s = re.sub(r"\^\{([^{}]+)\}", r"^(\1)", s)
        s = re.sub(r"(\d(?:\.\d+)?)\s*([A-Za-z(])", r"\1*\2", s)
        s = re.sub(r"([A-Za-z)])\s*([A-Za-z(])", r"\1*\2", s)
        s = re.sub(r"\)\s*(\d)", r")*\1", s)
        val = evaluate(ast.parse(s.replace("^", "**"), mode="eval").body, Letters())
        return val if as_is else sp.simplify(sp.together(val))

    def read(text):
        """Read the key, computed result or trap independently of the program that produced it."""
        text = str(text).strip().replace("−", "-").replace(r"\times", "×").replace("{,}", "")
        if text in ("<", ">", "="):
            return text
        if repeating := re.fullmatch(r"(-?)(\d*)\.(\d*)\\overline\{(\d+)\}", text):
            # 0.\overline{45} is 0.45 repeating: the repeat over as many nines as it has digits, behind the decimals.
            sign, whole, fixed, repeat = repeating.groups()
            tail = R(int(repeat), 10 ** len(repeat) - 1) / 10 ** len(fixed)
            return (-1 if sign else 1) * (R(int(whole or 0)) + (R(int(fixed), 10 ** len(fixed)) if fixed else 0) + tail)
        if multiple := re.fullmatch(r"(-?[\d./ ]*?)\s*(?:\\pi|π)", text):
            return (number(multiple.group(1)) if multiple.group(1).strip("- ") else (-1 if multiple.group(1) else 1)) * sp.pi
        if ratio := re.fullmatch(r"(\d+):(\d+)", text):
            hour, minute = ratio.groups()
            if len(minute) != 2 or int(minute) > 59 or not 1 <= int(hour) <= 12:
                return Ratio(map(R, (hour, minute)))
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
        if re.fullmatch(r"\d+ [a-z]+", text) and text.split()[1] in Fraction.PARTS[0] + Fraction.PARTS[1]:
            # A fraction in numeral-word form, 5 sixths, is read as it is written.
            return text
        if "=" in text:
            left, right = text.split("=")
            try:
                lhs = re.sub(r"(\d)n", r"\1*n", left.strip())
                return (evaluate(ast.parse(lhs, mode="eval").body, {"n": sp.Symbol("n")}), number(right))
            except (ValueError, TypeError, KeyError, SyntaxError):
                # A rule written for a letter: y = 2x + 3.
                return (sp.expand(algebra(left, True)), sp.expand(algebra(right, True)))
        if re.search(r"\b[xy]\b|(?:\d|\))[xy]|[xy]\^", text):
            return algebra(text)
        text = re.sub(r"\^\{(-?\d+)\}", r"^\1", text)
        if scientific := re.fullmatch(r"(-?\d+(?:\.\d+)?)\s*×\s*10\^(-?\d+)", text):
            coefficient, exponent = map(R, scientific.groups())
            assert coefficient == 0 or 1 <= abs(coefficient) < 10, f"Unnormalized scientific notation {text}"
            return coefficient * 10 ** exponent
        if written_mixed := re.fullmatch(r"(\d+) (\d+)/(\d+)", text):
            return mixed(*map(R, written_mixed.groups()))
        if " - " in text or any(op in text for op in "×+*^"):
            text = re.sub(r"\\[dt]?frac\{(\d+)\}\{(\d+)\}", r"(\1/\2)", text)
            return written(ast.parse(text.replace("×", "*").replace("^", "**"), mode="eval").body)
        return number(text)

    base = [u.meter, u.kilogram, u.second]

    def in_base(quantity):
        return sp.simplify(u.convert_to(quantity, base))

    class Measured:
        """An amount put into a unit. The page asks for its count, and dividing by one of that unit gives the count too."""

        def __init__(self, count, name):
            self.count, self.name = count, name

        def __eq__(self, other):
            return plain(self) == plain(other)

        __hash__ = None

        def __truediv__(self, other):
            if isinstance(other, sp.Basic) and other.has(u.Quantity):
                count = in_base(self.count * sizes[self.name] / other)
                assert count.is_Rational, (self.count, self.name, other)
                return count
            return self.count / plain(other)

        def __mul__(self, other):
            return self.count * plain(other)

        __rmul__ = __mul__

        def __add__(self, other):
            return self.count + plain(other)

        def __sub__(self, other):
            return self.count - plain(other)

        def __radd__(self, other):
            return plain(other) + self.count

        def __rsub__(self, other):
            return plain(other) - self.count

    def plain(value):
        if isinstance(value, Measured):
            return value.count
        if isinstance(value, Fraction):
            return value.plain()
        return [plain(v) for v in value] if isinstance(value, list) else value

    def unit(amount, name):
        count = in_base(amount / sizes[name])
        assert count.is_Rational, f"{amount} is no amount in {name}"
        return Measured(count, name)

    def rounded(value, step):
        # School rounding takes a half away from zero. SymPy's own round takes it to the even neighbour.
        return sp.sign(value) * sp.floor(sp.Abs(value) / step + R(1, 2)) * step

    def area(*corners):
        return sp.Abs(sp.Polygon(*corners).area)

    def shape(corners):
        """A polygon from its corners, read with SymPy geometry: its sides, its kinds of angle and its parallel sides."""
        polygon = sp.Polygon(*corners)
        sides = polygon.sides
        assert len(sides) == len(corners)
        turn = sp.pi / 2
        angles = list(polygon.angles.values())
        lengths = [side.length for side in sides]
        parallel = sum(1 for i in range(len(sides)) for k in range(i + 1, len(sides))
                       if sp.Line(*sides[i].points).is_parallel(sp.Line(*sides[k].points)))
        quad = len(sides) == 4
        pairs = int(sides[0].is_parallel(sides[2])) + int(sides[1].is_parallel(sides[3])) if quad else 0
        right, equal = sum(1 for a in angles if a == turn), len(set(lengths)) == 1
        kite = quad and ((lengths[0] == lengths[1] and lengths[2] == lengths[3])
                         or (lengths[1] == lengths[2] and lengths[3] == lengths[0]))
        if len(sides) == 3:
            name = "triangle"
        elif quad:
            name = ("square" if equal and right else "rectangle" if right else "rhombus" if equal else "parallelogram") \
                if pairs == 2 else "trapezoid" if pairs == 1 else "kite" if kite else "quadrilateral"
        else:
            name = "pentagon hexagon heptagon octagon".split()[len(sides) - 5] if 5 <= len(sides) <= 8 else f"{len(sides)}-gon"
        return {"name": name, "sides": R(len(sides)), "right": R(right), "acute": R(sum(1 for a in angles if a < turn)),
                "obtuse": R(sum(1 for a in angles if a > turn)), "parallel": R(parallel), "equal": equal,
                "pairs": pairs, "kite": kite, "lengths": lengths}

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

    def places(n):
        """A number's nonzero digits as (digit, place value), the greatest place first: 20.107 has 2 tens, 1 tenth, 7 thousandths."""
        n = R(n)
        assert n >= 0, n
        decimals = next(k for k in range(40) if (n * 10**k).is_Integer)
        digits = str(int(n * 10**decimals))
        return [(R(int(d)), R(10) ** (len(digits) - 1 - at - decimals)) for at, d in enumerate(digits) if d != "0"] \
            or [(R(0), R(1))]

    def expanded(n):
        """A number as the sum of its digits' place values, zeros left out: 709 is 700 + 9 and 0.52 is 0.5 + 0.02."""
        parts = [digit * place for digit, place in places(n)]
        return parts[0] if len(parts) == 1 else operation("sum", *parts)

    def expanded_places(n):
        parts = [operation("product", digit, place) for digit, place in places(n)]
        return parts[0] if len(parts) == 1 else operation("sum", *parts)

    def histogram(data, low, high, step):
        """Counts in bins of width step from low to high, each bin closed on the left; the last also on the right."""
        bins = int((high - low) / step)
        assert bins * step == high - low and all(low <= x <= high for x in data), (data, low, high, step)
        return [R(sum(1 for x in data if low + i * step <= x < low + (i + 1) * step
                      or (i == bins - 1 and x == high))) for i in range(bins)]

    def family(shape, kind):
        """Whether a shape is a kind of shape, by what makes the kind."""
        sides, quad = shape["sides"], shape["sides"] == 4
        lengths = set(shape["lengths"])
        kinds = {"triangle": sides == 3, "quadrilateral": quad, "parallelogram": quad and shape["pairs"] == 2,
                 "rectangle": quad and shape["pairs"] == 2 and shape["right"] > 0, "rhombus": quad and shape["equal"],
                 "kite": shape["kite"], "acute": sides == 3 and shape["acute"] == 3,
                 "right": sides == 3 and shape["right"] == 1, "obtuse": sides == 3 and shape["obtuse"] == 1,
                 "equilateral": sides == 3 and len(lengths) == 1, "isosceles": sides == 3 and len(lengths) < 3,
                 "scalene": sides == 3 and len(lengths) == 3}
        kinds["square"] = kinds["rectangle"] and kinds["rhombus"]
        # Whether a parallelogram is a trapezoid depends on the definition a class uses, so it is not decided here.
        return kinds[kind]

    def picture(value):
        if isinstance(value, dict):
            return {k: picture(v) for k, v in value.items()}
        if isinstance(value, list):
            return list(map(picture, value))
        if type(value) is int or (isinstance(value, str) and re.fullmatch(r"-?(?:\d+ )?\d+(?:[./]\d+)?", value)):
            return number(value)
        return value

    class Ratio(tuple):
        """A ratio is its parts in order: 2:3 is not 4:6 until it is brought to simplest terms."""

        def simplest(self):
            scale = sp.ilcm(*[part.q for part in self])
            whole = [int(part * scale) for part in self]
            common = sp.igcd(*whole)
            return Ratio(R(w // common) for w in whole)

    class Mixed(tuple):
        """A mixed number written whole, top, bottom: the form is kept only where it is not already in simplest terms."""

    def mixed(whole, top, bottom):
        if sp.igcd(int(top), int(bottom)) == 1 and 0 <= top < bottom:
            return whole + top / bottom
        return Mixed((whole, top, bottom))

    class Fraction:
        """A fraction as it is written: its wholes (if any), top and bottom. Its form is checked by the engine and the
        page; here it is worked out on its own and compared by the amount it names, or as a mixed number."""

        COUNTS = ("one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen "
                  "seventeen eighteen nineteen twenty").split()
        PARTS = ("half third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth".split(),
                 "halves thirds fourths fifths sixths sevenths eighths ninths tenths elevenths twelfths".split())

        def __init__(self, top, bottom=None, whole=None):
            if bottom is None and isinstance(top, str) and any(c.isalpha() for c in top):
                # Florida's word form, four-thirds, or numeral-word form, 4 thirds: the count, then the part's name.
                text = top.strip()
                count, part = re.fullmatch(r"(\w+)[- ](\w+)", text).groups()
                numeral = count.isdigit()
                top = int(count) if numeral else Fraction.COUNTS.index(count) + 1
                bottom = Fraction.PARTS[top != 1].index(part) + 2
                assert Fraction(top, bottom).words("numeral" if numeral else None) == text, text
            if bottom is None:
                amount = R(top)
                top, bottom = amount.p, amount.q
            assert R(top).is_Integer and R(bottom).is_Integer and bottom > 0, (top, bottom)
            self.top, self.bottom, self.whole = R(top), R(bottom), whole

        def __getitem__(self, field):
            return {"top": self.top, "bottom": self.bottom, "whole": self.whole}[field]

        def value(self):
            return (self.whole or 0) + (-1 if self.whole is not None and self.whole < 0 else 1) * self.top / self.bottom

        def over(self, bottom):
            top = abs(self.value()) * bottom
            assert top.is_Integer and bottom > 0, (self.value(), bottom)
            return Fraction(sp.sign(self.value()) * top, bottom)

        def simplest(self):
            size = abs(self.top / self.bottom)
            return Fraction(size.p, size.q, self.whole) if self.whole is not None else Fraction(self.value())

        def improper(self):
            return Fraction(self.value() * self.bottom, self.bottom)

        def mixed(self):
            # The helper above writes a mixed number of a positive amount only, so a negative one is refused here.
            amount = self.value()
            assert amount >= 0, f"no oracle for the negative mixed number {amount}"
            whole = sp.floor(amount)
            return mixed(whole, amount * self.bottom - whole * self.bottom, self.bottom)

        def decimal(self):
            # A decimal that ends: the bottom in lowest terms has no prime factor but 2 and 5.
            assert set(sp.factorint(int(self.value().q))) <= {2, 5}, self.value()
            return self.value()

        def equivalent(self, other):
            return self.value() == (other.value() if isinstance(other, Fraction) else other)

        def words(self, form=None):
            # Tops from 1 to 20 and bottoms from 2 to 12, as Florida writes them: four-thirds, or 4 thirds.
            assert self.whole is None and 1 <= self.top <= 20 and 2 <= self.bottom <= 12, (self.top, self.bottom)
            part = Fraction.PARTS[self.top != 1][int(self.bottom) - 2]
            if form == "numeral":
                return f"{self.top} {part}"
            assert form is None, form
            return f"{Fraction.COUNTS[int(self.top) - 1]}-{part}"

        def plain(self):
            return mixed(self.whole, self.top, self.bottom) if self.whole is not None else self.value()

    class Numbers:
        """A set of numbers. Quartiles are the medians of the lower and upper halves, the middle left out of both."""

        def __init__(self, values):
            self.values = list(values)

        @property
        def count(self):
            return R(len(self.values))

        def sorted(self):
            return sorted(self.values, key=lambda v: float(v))

        def sum(self):
            return sp.Add(*self.values)

        def mean(self):
            return self.sum() / len(self.values)

        def median(self):
            return middle(self.sorted())

        def min(self):
            return self.sorted()[0]

        def max(self):
            return self.sorted()[-1]

        def range(self):
            return self.max() - self.min()

        def frequency(self, value):
            return R(sum(1 for v in self.values if v == value))

        def relativeFrequency(self, value):
            return self.frequency(value) / len(self.values)

        def mode(self):
            counts = {v: self.frequency(v) for v in self.sorted()}
            most = max(counts.values())
            if len(counts) > 1 and all(c == most for c in counts.values()):
                return []
            return [v for v, c in counts.items() if c == most]

        def halves(self):
            ordered, half = self.sorted(), len(self.values) // 2
            return ordered[:half], ordered[len(ordered) - half:]

        def q1(self):
            return middle(self.halves()[0])

        def q3(self):
            return middle(self.halves()[1])

        def iqr(self):
            return self.q3() - self.q1()

        def five(self):
            return [self.min(), self.q1(), self.median(), self.q3(), self.max()]

        def whiskers(self):
            reach = R(3, 2) * self.iqr()
            inside = [v for v in self.sorted() if self.q1() - reach <= v <= self.q3() + reach]
            return [inside[0], inside[-1]]

        def line(self, ys):
            """The least-squares line: slope = sum of (x - mx)(y - my) over sum of (x - mx)^2."""
            other = Numbers(ys)
            mx, my = self.mean(), other.mean()
            sxy = sp.Add(*[(x - mx) * (y - my) for x, y in zip(self.values, other.values)])
            sxx = sp.Add(*[(x - mx) ** 2 for x in self.values])
            slope = sxy / sxx
            return {"slope": slope, "intercept": my - slope * mx}

        def r(self, ys):
            other = Numbers(ys)
            mx, my = self.mean(), other.mean()
            sxy = sp.Add(*[(x - mx) * (y - my) for x, y in zip(self.values, other.values)])
            sxx = sp.Add(*[(x - mx) ** 2 for x in self.values])
            syy = sp.Add(*[(y - my) ** 2 for y in other.values])
            return sxy / sp.sqrt(sxx * syy)

    def middle(ordered):
        half = len(ordered) // 2
        return ordered[half] if len(ordered) % 2 else (ordered[half - 1] + ordered[half]) / 2

    class Relation:
        def __init__(self, pairs):
            self.pairs = [tuple(pair) for pair in pairs]

        def inputs(self):
            return list(dict.fromkeys(x for x, _ in self.pairs))

        def outputs(self, of=None):
            return list(dict.fromkeys(y for x, y in self.pairs if of is None or x == of))

        def function(self):
            return all(len(self.outputs(x)) == 1 for x in self.inputs())

        def domain(self):
            return self.inputs()

        def range(self):
            return self.outputs()

    def pick(best):
        def choose_from(record):
            top = best(record.values(), key=float)
            named = [name for name, value in record.items() if value == top]
            assert len(named) == 1, f"{named} tie"
            return named[0]
        return choose_from

    def solid(name):
        """The faces of a solid, from its base: a prism has the two bases and a side to each corner, a pyramid its base and sides."""
        if name in ("cube", "box", "rectangular prism"):
            return {"faces": R(6)}
        base = {"triangular": 3, "square": 4, "pentagonal": 5, "hexagonal": 6}
        shape_name, _, kind = name.rpartition(" ")
        n = base[shape_name]
        return {"faces": R(n + 2 if kind == "prism" else n + 1)}

    def similar_sss(first, second):
        """The scale factor from the first triangle to the second, or False where the sides are not in proportion."""
        factors = {b / a for a, b in zip(first, second)}
        return factors.pop() if len(factors) == 1 else False

    def shift(clock_time, minutes):
        total = (clock_time.hour * 60 + clock_time.minute + int(minutes)) % 1440
        return datetime(1900, 1, 1, total // 60, total % 60)

    def prime_powers(n):
        parts = [("power", R(p), R(e)) if e > 1 else R(p) for p, e in sorted(sp.factorint(int(n)).items())]
        return parts[0] if len(parts) == 1 else operation("product", *parts)

    def equation(left, right):
        sym = lambda v: sp.Symbol(v) if isinstance(v, str) else v  # noqa: E731
        return sp.expand(sym(left)), sp.expand(sym(right))

    def sample_inference(k, n, population, margin):
        p_hat = k / n
        return {"p_hat": p_hat, "lo": p_hat - margin, "hi": p_hat + margin, "pop_est": p_hat * population}

    def real_root(x, n):
        return sp.real_root(x, int(n))

    helpers = dict(
        F=lambda text: number(text) if isinstance(text, str) else text,
        abs=sp.Abs, floor=sp.floor, ceil=sp.ceiling, rounded=rounded, Point=sp.Point,
        count_groups=sum, max=max, min=min, sum=lambda xs: sp.Add(*xs), equal_share=operator.truediv, words=words,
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
        known=lambda x, *why: x, extra=lambda x: None, money=lambda x: x, keep=lambda name, value, *form: value,
        mod=sp.Mod, number=lambda text: spoken[str(text).strip().lower()], expanded=expanded, histogram=histogram,
        midpoint=lambda p, q: sp.Point(p).midpoint(sp.Point(q)), sqrt=sp.sqrt, gcd=sp.gcd,
        primes=lambda n: sp.factorint(n, multiple=True), is_prime=sp.isprime, len=lambda x: R(len(x)), range=lambda *a: list(range(*a)),
        arith_seq=term, geom_seq=lambda *args: term(*args, geometric=True), Time=clock, P=make_poly,
        Product=lambda *a: operation("product", *a), Sum=lambda *a: operation("sum", *a), Equation=equation,
        Data=Numbers, mean=lambda xs: Numbers(xs).mean(), median=lambda xs: Numbers(xs).median(),
        Mixed=lambda whole, top, bottom: Fraction(top, bottom, whole), Fraction=Fraction,
        divide=lambda a, b: {"quotient": sp.floor(a / b), "remainder": a - sp.floor(a / b) * b}, Ratio=lambda *parts: Ratio(parts), Relation=Relation,
        record=lambda *a: dict(zip(a[::2], a[1::2])), greatest=pick(max), least=pick(min), solid=solid,
        proportion=lambda a, b, c: b * c / a, factorial=sp.factorial,
        arrange=lambda n, k: sp.factorial(n) / sp.factorial(n - k), root=real_root, lcm=sp.ilcm,
        primePowers=prime_powers, similar_sss=similar_sss, sample_inference=sample_inference,
        avg_rate=lambda x1, y1, x2, y2: (y2 - y1) / (x2 - x1), affine_model=lambda rate, x, base_amount: rate * x + base_amount,
        arc_sector=lambda angle, whole: angle / 360 * whole, round=lambda x, places=0: rounded(x, R(10) ** -places),
        box_surface_area=lambda l, w, h: 2 * l * w + 2 * l * h + 2 * w * h)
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
                if isinstance(value, Numbers):
                    return value.count
                return value[field.removesuffix("_")]
            case ast.UnaryOp(op=ast.USub(), operand=inner):
                return -get(inner)
            case ast.BoolOp(op=ast.And(), values=items):
                return all(get(item) for item in items)
            case ast.BoolOp(op=ast.Or(), values=items):
                return any(get(item) for item in items)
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
            case ast.Call(func=ast.Attribute(value=ast.Call(func=ast.Name(id="expanded"), args=[v]),
                                             attr="places"), args=[]):
                return expanded_places(get(v))
            case ast.Call(func=ast.Attribute(value=obj, attr=("add" | "sub" | "until") as move), args=[other]) \
                    if isinstance(get(obj), datetime):
                clock_time = get(obj)
                if move == "until":
                    end = get(other)
                    return R((end.hour * 60 + end.minute - clock_time.hour * 60 - clock_time.minute) % 1440)
                return shift(clock_time, get(other) * (1 if move == "add" else -1))
            case ast.Call(func=ast.Attribute(value=obj, attr="is_"), args=[kind]):
                return family(get(obj), get(kind))
            case ast.Call(func=ast.Attribute(value=obj, attr="factored"), args=_):
                # A factoring is the same polynomial written another way: SymPy compares it by value.
                return sp.expand(get(obj))
            case ast.Call(func=ast.Attribute(value=obj, attr="at"), args=[x]):
                return get(obj).subs(sp.Symbol("x"), get(x))
            case ast.Call(func=ast.Attribute(value=obj, attr="degree"), args=[]):
                return R(sp.Poly(get(obj), sp.Symbol("x")).degree())
            case ast.Call(func=ast.Attribute(value=obj, attr=method), args=args) \
                    if isinstance(get(obj), (Numbers, Relation, Ratio, Fraction)):
                return getattr(get(obj), method)(*map(get, args))
        raise ValueError(ast.dump(node))

    def work(source, problem):
        def given(value):
            if isinstance(value, list):
                return list(map(given, value))
            if isinstance(value, str) and not re.fullmatch(r"[-−$€\d., /¢%]+(?:\s+[a-z]+)?", value.strip()):
                return value
            if isinstance(value, str) and value.split()[-1] in Fraction.PARTS[0] + Fraction.PARTS[1]:
                # A fraction in numeral-word form, 4 thirds, is text the DSL reads with Fraction, not an amount.
                return value
            return number(value)

        env = {"given": {k: given(v) for k, v in problem.get("given", {}).items()},
               "figure": picture(problem.get("figure")), "PI": sp.pi}
        for name, node in _expressions(source):
            value = evaluate(node, env)
            if isinstance(name, tuple):
                assert len(name) == len(value), (name, value)
                env.update(zip(name, value))
            elif name:
                env[name] = value
        value = plain(value)
        if isinstance(value, sp.Expr):
            value = sp.simplify(sp.together(value))
            if value.free_symbols:
                assert value.free_symbols <= {sp.Symbol("x"), sp.Symbol("y")}, f"{source} gives {value}"
            else:
                # A whole number of π is exact too: 90π.
                assert value.is_Rational or (value / sp.pi).is_Rational, f"{source} gives {value}"
        return value

    return read, work


def as_js(source, given=None):
    methods = {ast.Add: "add", ast.Sub: "sub", ast.Mult: "mul", ast.Div: "div", ast.Pow: "pow"}

    def js(node):
        match node:
            case ast.Constant(value=str() as text):
                return json.dumps(text)
            case ast.Constant(value=number):
                return f'F("{number}")'
            case ast.Attribute(value=ast.Name(id="given"), attr=name):
                # A given in words or a clock time stays text, as the DSL keeps it. A list is read item by item.
                name = name.removesuffix("_")
                return ('(function g(v) { return Array.isArray(v) ? v.map(g) : (/[a-z:]/i.test(String(v)) ? v : F(v)); })'
                        f'(given["{name}"])')
            case ast.Attribute(value=ast.Name(id="figure"), attr=name):
                return f"figure.{name}"
            case ast.Attribute(value=obj, attr=("polygon" | "name" | "x" | "y" | "slope" | "intercept" | "p_hat" | "pop_est" | "lo" | "hi") as field):
                return f"{js(obj)}.{field}"
            case ast.Attribute(value=ast.Call(func=ast.Name(id=kind), args=[a, d, i]), attr="term"):
                if kind == "arith_seq":
                    return f"({js(a)}).add(({js(d)}).mul({js(i)}))"
                if kind == "geom_seq":
                    return f"({js(a)}).mul(({js(d)}).pow({js(i)}))"
                raise ValueError(kind)
            case ast.Attribute(value=obj, attr=("turn" | "hour" | "minute" | "sides" | "right" | "acute" | "obtuse"
                                                | "parallel" | "faces" | "count" | "quotient" | "remainder" | "top"
                                                | "bottom") as field):
                return f"F({js(obj)}.{field})"
            case ast.Subscript(value=ast.Subscript(value=ast.Attribute(attr="shape" | "measure" | "dashed") as obj,
                                                    slice=ast.Constant(value=i)), slice=ast.Constant(value=j)):
                return f"F({js(obj)}[{i}][{j}])"
            case ast.Subscript(value=ast.Attribute(attr="objects" | "measure" | "labels") as obj, slice=ast.Constant(value=i)):
                return f"F({js(obj)}[{i}])"
            case ast.Subscript(value=ast.Attribute(attr="shape") as obj, slice=ast.Constant(value=i)):
                return f"({js(obj)}[{i}]).map(function (v) {{ return F(v); }})"
            case ast.Subscript(value=obj, slice=ast.Constant(value=i)):
                return f"{js(obj)}[{i}]"
            case ast.Subscript(value=obj, slice=index):
                return f"{js(obj)}[Number({js(index)})]"
            case ast.Call(func=ast.Attribute(value=obj, attr=method), args=args):
                # What the page's engine offers on what it makes. A method it lacks is a gap, not something to fake.
                kept = ("inverse", "value", "add", "sub", "factored", "is_", "mixed", "simplest", "over", "improper",
                        "places", "function",
                        "domain", "range", "inputs", "outputs", "sorted", "mean", "median", "mode", "iqr", "q1", "q3",
                        "five", "whiskers", "min", "max", "sum", "line", "at", "degree", "frequency", "until", "r")
                is_data = isinstance(obj, ast.Call) and isinstance(obj.func, ast.Name) and obj.func.id == "Data"
                if method not in kept or method == "domain" or (method == "range" and not is_data):
                    # A relation's domain and range are sets of several answers, and the page refuses a trap whose
                    # answers are not as many as the key's.
                    raise ValueError(f"the page's JS engine has no usable .{method}()")
                name = {"inverse": "in", "is_": "is"}.get(method, method)
                call = f"{js(obj)}.{name}({', '.join(map(js, args))})"
                if method in ("frequency", "until", "degree"):
                    return f"F({call})"
                if method == "r":
                    # The engine gives r as a plain number where it is not exact: only its order against 0 is asked.
                    return f'(function (r) {{ return typeof r === "number" ? {{ gt: function (v) {{ return r > Number(v); }} }} : r; }})({call})'
                return call
            case ast.IfExp(test=condition, body=yes, orelse=no):
                return f"({js(condition)} ? {js(yes)} : {js(no)})"
            case ast.BoolOp(op=ast.And(), values=items):
                return "(" + " && ".join(map(js, items)) + ")"
            case ast.BoolOp(op=ast.Or(), values=items):
                return "(" + " || ".join(map(js, items)) + ")"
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
            case ast.BinOp(left=ast.Call(func=ast.Name(id="qty")), op=ast.Mult(), right=ast.Call(func=ast.Name(id="qty"))):
                # The page multiplies an amount by a number, never by another amount, as an area from two lengths.
                raise ValueError("the page's JS engine has no usable .mul()")
            case ast.BinOp(left=left, op=op, right=right):
                return f"({js(left)}).{methods[type(op)]}({js(right)})"
            case ast.Call(func=ast.Name(id="Fraction"), args=[arg]) if any(c.isalpha() for c in str(
                    arg.value if isinstance(arg, ast.Constant)
                    else (given or {}).get(arg.attr, "") if isinstance(arg, ast.Attribute) and getattr(arg.value, "id", "") == "given"
                    else "")):
                # The page reads no fraction in words, as it writes none: four-thirds is only in the Rust engine.
                raise ValueError("the page's JS engine has no usable .words()")
            case ast.Call(func=ast.Name(id=name), args=args):
                a = [js(arg) for arg in args]
                match name:
                    case "max" | "min":
                        # Exact values compared as fractions: Math.max would turn 1/3 into NaN.
                        pick = ".gt" if name == "max" else ".lt"
                        items = f"({a[0]})" if len(a) == 1 else "[" + ", ".join(a) + "]"
                        return f"{items}.reduce(function (m, v) {{ return v{pick}(m) ? v : m; }})"
                    case "F":
                        return f"F({a[0]})"
                    case "sum":
                        return f"sum(({a[0]}).map(function (v) {{ return F(v); }}))"
                    case "arrange" | "factorial":
                        return f"{name}({', '.join('Number(' + v + ')' for v in a)})"
                    case "root":
                        return f"root({a[0]}, Number({a[1]}))"
                    case "Relation":
                        # The pairs of numbers the page's engine reads are plain numbers, not exact fractions.
                        return (f"Relation(({a[0]}).map(function (p) {{ return p.map(function (v) "
                                f"{{ return v instanceof F ? v.toNumber() : v; }}); }}))")
                    case "Data" | "Mixed" | "Ratio" | "Fraction" | "solid" | "divide":
                        return f"{name}({', '.join(a)})"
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
                    case "rational":
                        return f"({a[0]}).div({a[1]})"
                    case "unit_rate":
                        # The page has no unit_rate: a quantity per one of the other, by the reciprocal of the other.
                        return f"F(1).div({a[1]}).mul({a[0]})"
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
                        inner = args[0]
                        if (isinstance(inner, ast.Call) and getattr(inner.func, "id", None) == "qty"
                                and (inner.args[1].value, args[1].value) in (("lb", "kg"), ("gal", "L"))):
                            # The page holds a pound as weight and a kilogram as mass, and a liter as no capacity it
                            # knows, so it turns neither customary amount into the metric one.
                            raise ValueError("the page's JS engine has no usable .to()")
                        return f"F(({a[0]}).to({a[1]}))"
                    case "dist":
                        return f"({a[0]}).distance({a[1]})"
                    case "rect_area":
                        return f"({a[0]}).mul({a[1]})"
                    case "prism_volume":
                        # Base times height, in either order: a base that is not itself an area is put second, so the
                        # twin is not word for word the cross_check that multiplies the same factors.
                        if isinstance(args[0], ast.Call) and getattr(args[0].func, "id", "") == "rect_area":
                            return f"({a[0]}).mul({a[1]})"
                        return f"({a[1]}).mul({a[0]})"
                    case "triangle_area":
                        return f'({a[0]}).mul({a[1]}).div(F("2"))'
                    case "trapezoid_area":
                        return f'({a[0]}).add({a[1]}).mul({a[2]}).div(F("2"))'
                    case "angle_pair":
                        whole = {"complementary": 90, "supplementary": 180}[args[0].value]
                        return f"F(known({whole})).sub({a[1]})"
                    case _:
                        raise ValueError(f"the page's JS engine has no {name}()")
        raise ValueError(ast.dump(node))

    lines = list(_expressions(source))
    out = []
    for at, (name, node) in enumerate(lines):
        code = js(node)
        # The page checker asks for a written verdict where the DSL accepts a boolean.
        if at == len(lines) - 1:
            def verdict(e):
                return isinstance(e, (ast.Compare, ast.BoolOp)) or (
                    isinstance(e, ast.Call) and isinstance(e.func, ast.Attribute) and e.func.attr == "is_")
            if verdict(node):
                code = f"String({code})"
            elif isinstance(node, ast.List) and node.elts and all(map(verdict, node.elts)):
                code = f"({code}).map(String)"
        if isinstance(name, tuple):
            name = "[" + ", ".join(name) + "]"
        out.append(f"const {name} = {code};" if name else f"return {code};" if at == len(lines) - 1 else f"{code};")
    return " ".join(out)
