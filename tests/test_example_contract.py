"""A worksheet pack is evidence for a benchmark's proof link only when it passes every rule of the contract."""
import copy
import json
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
HERE = ROOT / "tools/standard_audit"
sys.path.insert(0, str(HERE))
import examples
import standards
sys.path.pop(0)

# Linked through lessons the engine generates and classifies itself.
LESSONS = {"MA.7.AR.2.1", "MA.7.AR.2.2", "MA.8.AR.2.1", "MA.8.AR.2.2", "MA.8.AR.2.3"}
# Linked through a pack of its own: the capabilities bound, each one a proposed target of the benchmark.
PACKS = {
    "MA.K.NSO.3.2": ["add"], "MA.2.NSO.1.4": ["round"], "MA.2.GR.2.2": ["perimeter"],
    "MA.3.NSO.2.4": ["multiply"], "MA.4.FR.2.2": ["add"], "MA.4.M.1.2": ["units"], "MA.5.FR.2.1": ["add"],
    "MA.5.FR.2.2": ["multiply"],
    "MA.6.NSO.3.3": ["power"], "MA.6.NSO.4.1": ["add"], "MA.6.GR.1.2": ["plane"], "MA.7.NSO.2.2": ["add", "multiply"],
    "MA.7.GR.1.1": ["area"], "MA.8.GR.1.4": ["angle"],
}


@pytest.fixture(scope="module")
def index():
    return standards.checked_index()


@pytest.fixture
def fraction(index):
    """One bound benchmark, its bound capabilities and what the shipped checker said of its pack, free to change."""
    row = copy.deepcopy(next(r for r in index["rows"] if r["code"] == "MA.4.FR.2.2"))
    found = copy.deepcopy(examples.reports(PACKS)["MA.4.FR.2.2"])
    return row, ["add"], found


def refused(row, bound, found, why):
    with pytest.raises(ValueError, match=why):
        examples.check(row, bound, found)


def test_the_pilot_binds_each_benchmark_to_what_its_pack_ran(index):
    rows = {r["code"]: r for r in index["rows"]}
    assert {c for c, r in rows.items() if r.get("links")} == LESSONS | set(PACKS)
    for code, bound in PACKS.items():
        row = rows[code]
        assert row["plan"]["linked"] == bound and set(bound) <= set(row["plan"]["targets"]), code
        assert row["fixture"] == f"tests/fixtures/k8/{code}.toml" and (examples.ROOT/row["fixture"]).is_file()
        named = [problem for ids in row["examples"].values() for problem in ids]
        assert sorted(row["assignments"]) == sorted(named) and len(named) >= 3, code
        # Every bound capability shows a proved checker of its own that a check passed, and no other name.
        assert row["exercised"].keys() == set(bound), code
        for capability, names in row["exercised"].items():
            assert names and {n.partition(":")[0] for n in names} <= examples.carriers(capability), code
        assert "readers" not in row
        assert index["runtime"]["fixtures"][f"k8/{code}.toml"]
    assert index["runtime"]["fixtures"]["k8/responses.tsv"]
    # Every band of K-8 has a benchmark, and a lesson-linked benchmark keeps the evidence it had.
    grades = {rows[code]["grade"] for code in PACKS}
    assert grades & {0, 1, 2} and grades & {3, 4, 5} and grades & {6, 7, 8}
    assert rows["MA.8.AR.2.3"]["assignments"]["square"] == "x^2=225" and "exercised" not in rows["MA.8.AR.2.3"]
    # A pack in the folder is evidence only when a review binds it.
    assert {p.stem for p in examples.PACKS.glob("*.toml")} == set(PACKS)
    assert set(examples.responses()) == set(PACKS)


def test_a_capability_is_exercised_only_by_its_own_proved_checkers():
    assert examples.carriers("add") >= {"check_sum", "check_difference", "eval_fractions", "eval_subst"}
    assert "check_same" not in examples.carriers("add") | examples.carriers("multiply") | examples.carriers("equivalence")
    assert examples.carriers("perimeter") == {"check_perimeter"}
    # A lesson the engine generates is proved as a whole, with no checker a free check could pass.
    assert not examples.carriers("linear.solve") and not examples.carriers("roots.solve")
    assert not examples.carriers("no such capability")
    assert examples.exercised("add", ["check_sum", "check_product"]) == ["check_sum"]
    assert examples.exercised("add", ["check_same", "check_product", "check_quotient", "check_perimeter"]) == []
    # A proved evaluator carries a capability named for an operation only where it worked that operation.
    assert examples.exercised("add", ["eval_subst", "eval_subst:mul", "eval_subst:div"]) == []
    assert examples.exercised("add", ["eval_subst", "eval_subst:sub"]) == ["eval_subst:sub"]
    assert examples.exercised("add", ["eval_fractions:add"]) == ["eval_fractions:add"]
    assert examples.exercised("multiply", ["eval_subst:add", "eval_subst:div"]) == ["eval_subst:div"]
    assert examples.exercised("multiply", ["eval_subst:neg"]) == []
    assert examples.exercised("expr", ["eval_subst", "eval_subst:add"]) == ["eval_subst"]
    assert examples.exercised("round", ["check_sum", "check_round_half_away"]) == ["check_round_half_away"]


def test_a_binding_is_refused_where_no_check_runs_the_capability(fraction):
    row, bound, found = fraction
    assert examples.check(row, bound, found)[1] == {
        "add": ["check_difference", "check_sum", "eval_subst:add", "eval_subst:sub"]}
    refused(row, ["perimeter"], found, "the check of sum passes no proved checker of perimeter")
    refused(row, ["add", "round"], found, "no example exercises round")
    refused(row, ["linear.solve"], found, "linear.solve has no proved checker a check could pass")
    # One problem that runs none of the bound capabilities is refused, though the others run them.
    found["report"]["problems"]["regroup"]["certified"] = ["check_same", "check_product"]
    refused(row, bound, found, "the check of regroup passes no proved checker of add")


def test_every_required_action_needs_a_problem_and_every_problem_a_review(fraction):
    row, bound, found = fraction
    row["examples"] = {"add": ["sum", "mixed-sum", "difference", "regroup"]}
    refused(row, bound, found, "no example for the required action subtract")
    row["examples"] = {"add": ["sum", "mixed-sum"], "subtract": []}
    refused(row, bound, found, "no example for the required action subtract")
    row["examples"] = {"add": ["sum", "mixed-sum"], "subtract": ["difference", "regroup"], "divide": ["sum"]}
    refused(row, bound, found, "which the review does not require")
    row["examples"] = {"add": ["sum"], "subtract": ["difference", "regroup"]}
    refused(row, bound, found, "the review names .* and the pack holds")
    row["examples"] = {"add": ["sum", "mixed-sum", "other"], "subtract": ["difference", "regroup"]}
    refused(row, bound, found, "the review names .* and the pack holds")
    row["requires"] = [["add"], ["subtract"], ["graph"]]
    row["examples"] = {"add": ["sum", "mixed-sum"], "subtract": ["difference", "regroup"], "graph": ["sum"]}
    refused(row, bound, found, "a required graph needs a derivation")


def test_the_pack_is_the_benchmarks_own_and_the_shipped_checker_confirms_all_of_it(fraction):
    row, bound, found = fraction
    for change, why in [
        (lambda f: f["pack"].update(benchmarks=["MA.4.FR.2.2", "MA.5.FR.2.1"]), "has to cite this benchmark alone"),
        (lambda f: f["pack"].update(benchmarks=["MA.5.FR.2.1"]), "has to cite this benchmark alone"),
        (lambda f: f["pack"].update(checker="js"), 'needs checker = "dsl"'),
        (lambda f: f["pack"]["problem"][0].update(part=[{"answer": "1"}]), "a problem in parts"),
        (lambda f: f["report"].update(schema=["TOML schema error"]), "the shipped checker refuses the pack"),
        (lambda f: f["report"].update(ok=False), "the shipped checker refuses the pack"),
        (lambda f: f["report"]["problems"].pop("sum"), "the shipped checker refuses the pack"),
        (lambda f: f["report"]["problems"]["sum"].update(ok=False, errors=["The pack states 5/4 but check gives 5/8."]),
         "sum is not confirmed. The pack states 5/4 but check gives 5/8."),
        (lambda f: f["report"]["problems"]["sum"].update(doubts=["A number nothing checked."]), "sum is not confirmed"),
        (lambda f: f["pack"]["problem"][0].pop("cross_check"), "sum needs a cross_check"),
        (lambda f: f["report"]["problems"]["sum"]["grades"].update(traps={}), "sum needs a trap"),
        (lambda f: f["responses"].pop("sum"), "sum has no line in responses.tsv"),
    ]:
        broken = copy.deepcopy(found)
        change(broken)
        refused(row, bound, broken, why)


def test_the_answer_box_has_to_grade_each_response_as_the_review_expects(fraction):
    row, bound, found = fraction
    grades = found["report"]["problems"]["sum"]["grades"]
    assert grades["answer"] == "right" and grades["traps"] == {"5/8": "notYet"}
    assert set(grades["also"].values()) == {"right"} and set(grades["avoid"].values()) == {"notYet"}
    for change, why in [
        (lambda g: g.update(answer="notYet"), "does not take the stated answer of sum"),
        (lambda g: g.update(traps={"5/8": "right"}), "does not refuse what the trap of sum gives"),
        (lambda g: g.update(traps={"5/8": "simplify"}), "does not refuse what the trap of sum gives"),
        (lambda g: g["also"].update({"10/8": "notYet"}), r"does not take \['10/8'\] for sum"),
        (lambda g: g["also"].update({"10/8": "simplify"}), r"does not take \['10/8'\] for sum"),
        (lambda g: g["avoid"].update({"10/16": "right"}), r"the answer box takes \['10/16'\] for sum"),
    ]:
        broken = copy.deepcopy(found)
        change(broken["report"]["problems"]["sum"]["grades"])
        refused(row, bound, broken, why)
    # A problem that asks for a form has to show the form is asked for: a right value in another form is not taken.
    asked = copy.deepcopy(found)
    asked["report"]["problems"]["sum"]["response"] = {"kind": "fraction", "simplified": True}
    refused(row, bound, asked, "sum asks for a form")
    asked["report"]["problems"]["sum"]["grades"]["avoid"]["10/8"] = "simplify"
    examples.check(row, bound, asked)


PERIMETER = '''checker = "dsl"
example = false
grade = 2
benchmarks = ["MA.2.GR.2.2"]
langs = ["en"]

[title]
en = "Perimeter"
'''

PROBLEM = '''
[[problem]]
id = "{id}"
level = "practice"
form = "{form}"
answer = "{answer}"
unit = {{ en = "cm" }}
given = {{ a = 8, b = 6, c = 11 }}
check = "{check}"
cross_check = "{cross}"
trap = "given.a + given.b"
text = {{ en = "A triangle has sides of {{given.a}} cm, {{given.b}} cm and {{given.c}} cm. Find its perimeter." }}
work = {{ en = "Write the sides you added." }}
hints = {{ en = ["Perimeter is the distance all the way around.", "Add all three sides.", "8 and 6 make 14."] }}
solution = {{ en = ["Add the three sides.", "The perimeter is {{}} cm."] }}
'''


def shipped(tmp_path, monkeypatch, problems):
    """Hold a pack written here to the contract, through the loader and the shipped checker."""
    code = "MA.2.GR.2.2"
    body = PERIMETER + "".join(PROBLEM.format(**p) for p in problems)
    (tmp_path/f"{code}.toml").write_text(body, encoding="utf8")
    lines = ["\t".join(examples.COLUMNS)] + [f"{code}\t{p['id']}\t-\t14" for p in problems]
    (tmp_path/"responses.tsv").write_text("\n".join(lines) + "\n", encoding="utf8")
    monkeypatch.setattr(examples, "PACKS", tmp_path)
    monkeypatch.setattr(examples, "RESPONSES", tmp_path/"responses.tsv")
    row = dict(code=code, requires=[["find the perimeter"]],
               examples={"find the perimeter": [p["id"] for p in problems]})
    return row, examples.reports([code])[code]


def test_a_sum_worked_by_hand_does_not_bind_the_proved_perimeter_checker(tmp_path, monkeypatch):
    helper = "polygon_perimeter([given.a, given.b, given.c])"
    by_hand = "given.a + given.b + given.c"
    forms = ("direct", "missing", "mistake")
    problems = [dict(id=f"p{i}", form=form, answer="25", check=helper, cross=by_hand) for i, form in enumerate(forms)]
    row, found = shipped(tmp_path, monkeypatch, problems)
    assert examples.check(row, ["perimeter"], found)[1] == {"perimeter": ["check_perimeter"]}
    # The same answers, reached by adding the sides in the check itself: right, and no evidence for the capability.
    problems[1].update(check=by_hand, cross=helper)
    row, found = shipped(tmp_path, monkeypatch, problems)
    assert found["report"]["problems"]["p1"]["ok"]
    refused(row, ["perimeter"], found, "the check of p1 passes no proved checker of perimeter")
    # It does run the proved evaluator's addition, which is a different capability.
    assert examples.exercised("add", found["report"]["problems"]["p1"]["certified"]) == ["eval_subst:add"]


def test_a_pack_the_shipped_checker_refuses_is_no_evidence(tmp_path, monkeypatch):
    helper = "polygon_perimeter([given.a, given.b, given.c])"
    forms = ("direct", "missing", "mistake")
    problems = [dict(id=f"p{i}", form=form, answer="25", check=helper, cross="given.a + given.b + given.c")
                for i, form in enumerate(forms)]
    problems[2]["answer"] = "24"
    row, found = shipped(tmp_path, monkeypatch, problems)
    refused(row, ["perimeter"], found, "p2 is not confirmed. .*25")
    # A pack the loader refuses never reaches the checker.
    (tmp_path/"MA.2.GR.2.2.toml").write_text(PERIMETER, encoding="utf8")
    with pytest.raises(ValueError, match="The pack for MA.2.GR.2.2 is not ready"):
        examples.reports(["MA.2.GR.2.2"])
    (tmp_path/"MA.2.GR.2.2.toml").unlink()
    with pytest.raises(ValueError, match="No pack at"):
        examples.reports(["MA.2.GR.2.2"])


def test_the_review_table_cannot_bind_without_examples_or_past_its_targets(monkeypatch):
    review = dict(standards.REVIEW)
    monkeypatch.setattr(standards, "REVIEW", review)
    # No examples: the binding is refused before any pack is read.
    review["MA.2.GR.2.2"] = dict(review["MA.2.GR.2.2"], examples={})
    with pytest.raises(ValueError, match="Review the evidence for MA.2.GR.2.2"):
        standards.build()
    # A capability the benchmark's route does not propose.
    review["MA.2.GR.2.2"] = dict(standards.entry(1, ["find the perimeter"], "s", "r", bound=["perimeter", "area"],
                                                 examples={"find the perimeter": ["triangle"]}),
                                 page=review["MA.2.GR.2.2"]["page"])
    with pytest.raises(ValueError, match="Review the evidence for MA.2.GR.2.2"):
        standards.build()


# A second opinion on the pilot's arithmetic from outside the kit: SymPy works the same checks with its own rational
# numbers, its own unit tables and its own geometry. A cross_check is a second way to the answer in the same engine.
# This shares no code with either engine.
def _oracle():
    import re

    import sympy as sp
    from sympy.physics import units as u

    R = sp.Rational
    # SymPy has no gallon. U.S. law defines one as 231 cubic inches.
    sizes = {"yd": u.yard, "ft": u.foot, "qt": u.quart, "gal": 231 * u.inch**3, "h": u.hour, "min": u.minute,
             "kg": u.kilogram, "g": u.gram}

    def number(text):
        """A written number as a rational: 5/4, 4 2/5, -2 1/2, 3.75, 35 ft."""
        text = re.sub(r"\s*[A-Za-z°].*$", "", str(text).replace("−", "-").replace(",", "").strip())
        whole, _, part = text.lstrip("-").strip().rpartition(" ")
        return (-1 if text.startswith("-") else 1) * ((R(whole) if whole else 0) + R(part))

    def unit(amount, name):
        count = sp.simplify(u.convert_to(amount / sizes[name], [u.meter, u.kilogram, u.second]))
        assert count.is_Rational, f"{amount} is no amount in {name}"
        return count

    def rounded(value, step):
        # School rounding takes a half away from zero. SymPy's own round takes it to the even neighbour.
        return sp.sign(value) * sp.floor(sp.Abs(value) / step + R(1, 2)) * step

    def area(*corners):
        return sp.Abs(sp.Polygon(*corners).area)

    helpers = dict(
        R=R, abs=sp.Abs, floor=sp.floor, ceil=sp.ceiling, rounded=rounded, Point=sp.Point,
        dist=lambda p, q: p.distance(q), polygon_perimeter=lambda sides: sp.Add(*sides),
        qty=lambda count, name: count * sizes[name], unit=unit,
        rect_area=lambda a, b: area((0, 0), (a, 0), (a, b), (0, b)),
        triangle_area=lambda b, h: area((0, 0), (b, 0), (0, h)),
        trapezoid_area=lambda a, b, h: area((0, 0), (a, 0), (b, h), (0, h)),
        angle_pair=lambda kind, a: {"complementary": 90, "supplementary": 180}[kind] - a,
        known=lambda x: x, extra=lambda x: None)

    def work(source, given):
        names = dict(helpers, G={k: number(v) for k, v in given.items()})
        source = re.sub(r"(?<![\w.])\d+(?:\.\d+)?", lambda m: f'R("{m.group()}")', source)
        source = re.sub(r"\bgiven\.(\w+)", r'G["\1"]', source).replace("^", "**")
        lines = [re.sub(r"^let\s+", "", line.strip()) for line in source.strip().splitlines() if line.strip()]
        exec("\n".join(lines[:-1]), names)
        value = sp.nsimplify(eval(lines[-1], names))
        assert value.is_Rational, f"{source} gives {value}"
        return value

    return number, work


def test_sympy_agrees_with_every_pilot_answer_and_trap():
    number, work = _oracle()
    found, seen = examples.reports(PACKS), 0
    for code in PACKS:
        said = found[code]["report"]["problems"]
        for problem in found[code]["pack"]["problem"]:
            where, given = f"{code} {problem['id']}", problem["given"]
            answer = number(problem["answer"])
            assert work(problem["check"], given) == answer, where
            assert work(problem["cross_check"], given) == answer, where
            assert number(said[problem["id"]]["computed"]) == answer, where
            wrong = work(problem["trap"], given)
            assert wrong != answer, where
            assert [number(text) for text in said[problem["id"]]["grades"]["traps"]] == [wrong], where
            seen += 1
    assert (len(found), seen) == (14, 58)


# Temporary, until the Rust engine is the default: the page's JS engine on the same problems. Each DSL check is
# rewritten as the JS check a pack without checker = "dsl" would carry, using that engine's own fractions, amounts
# and points. Remove this test and _as_js with the JS checker. The SymPy test above stays.
def _as_js(source):
    import ast
    import re

    methods = {ast.Add: "add", ast.Sub: "sub", ast.Mult: "mul", ast.Div: "div", ast.Pow: "pow"}

    def js(node):
        match node:
            case ast.Constant(value=str() as text):
                return json.dumps(text)
            case ast.Constant(value=number):
                return f'F("{number}")'
            case ast.Attribute(value=ast.Name(id="given"), attr=name):
                return f"F(given.{name})"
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
                    case "abs" | "known" | "Point":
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
                    case "rect_area":
                        return f"({a[0]}).mul({a[1]})"
                    case "triangle_area":
                        return f'({a[0]}).mul({a[1]}).div(F("2"))'
                    case "trapezoid_area":
                        return f'({a[0]}).add({a[1]}).mul({a[2]}).div(F("2"))'
                    case "angle_pair":
                        whole = {"complementary": 90, "supplementary": 180}[args[0].value]
                        return f"F(known({whole})).sub({a[1]})"
        raise ValueError(ast.dump(node))

    lines = [line.strip() for line in source.strip().splitlines() if line.strip()]
    out = []
    for at, line in enumerate(lines):
        name, body = re.fullmatch(r"(?:let\s+(\w+)\s*=\s*)?(.*)", line).groups()
        code = js(ast.parse(body.replace("^", "**"), mode="eval").body)
        out.append(f"const {name} = {code};" if name else f"return {code};" if at == len(lines) - 1 else f"{code};")
    return " ".join(out)


JS_ENGINE = """
const K = require(process.argv[1]);
let text = "";
process.stdin.on("data", chunk => text += chunk).on("end", () => {
  const out = {};
  for (const [code, pack] of Object.entries(JSON.parse(text))) out[code] = K.checkPack(pack);
  console.log(JSON.stringify(out));
});
"""


def test_the_page_js_engine_agrees_with_the_rust_engine_on_every_pilot_problem():
    number, _ = _oracle()
    found = examples.reports(PACKS)

    def twins(wrong):
        packs = {}
        for code in PACKS:
            pack = json.loads(json.dumps(found[code]["pack"]))
            del pack["checker"]
            for problem in pack["problem"]:
                for key in ("check", "cross_check", "trap"):
                    problem[key] = _as_js(problem[key])
                if wrong:
                    problem["answer"] = next(iter(found[code]["report"]["problems"][problem["id"]]["grades"]["traps"]))
            packs[code] = pack
        ran = subprocess.run(["node", "-e", JS_ENGINE, str(ROOT/"web/core.js")], input=json.dumps(packs),
                             text=True, capture_output=True, check=True)
        return json.loads(ran.stdout)

    seen = 0
    for code, results in twins(wrong=False).items():
        rust = found[code]["report"]["problems"]
        assert [r["id"] for r in results] == list(rust), code
        for result in results:
            where = f"{code} {result['id']}"
            # Both engines confirm the stated answer two ways, with nothing left to look at.
            assert result["ok"] and not result["notes"] and not result["doubts"], (where, result)
            # Both follow the known mistake to the same wrong answer.
            assert [number(result["trap"])] == [number(t) for t in rust[result["id"]]["grades"]["traps"]], where
            seen += 1
    assert seen == 58
    # With the mistake's answer stated in place of the right one, the JS engine refuses every problem, as Rust would.
    for code, results in twins(wrong=True).items():
        assert all(not r["ok"] and any("check gives" in note for note in r["notes"]) for r in results), (code, results)
