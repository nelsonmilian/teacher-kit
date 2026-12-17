"""Mathematical statements and response requirements in checked packs and standalone items."""
import json
import subprocess
from pathlib import Path

import pytest
import sympy as sp

import pack_file


def checked(**options):
    item = dict(text="Write three fourths in twelfths.", answer="9/12", check="3 / 4")
    return pack_file.check_items({"checker": "dsl", "item": [{**item, **options}]})["problem"][0]


@pytest.mark.parametrize("response", [
    {"kind": "fraction", "denominator": 12},
    {"kind": "fraction", "simplified": True},
    {"kind": "decimal"}, {"kind": "set"}, {"kind": "list"},
])
def test_response_rules_survive_normalization(response):
    assert checked(response=response)["response"] == response


@pytest.mark.parametrize("response", [
    {}, "set", {"kind": "unrecognized"}, {"kind": "decimal", "denominator": 12},
    {"kind": "list", "simplified": True}, {"kind": "fraction", "simplified": "yes"},
    {"kind": "fraction", "denominator": True}, {"kind": "fraction", "denominator": 0},
    {"kind": "fraction", "denominator": 2.5}, {"kind": "fraction", "denominator": 12, "simplified": True},
    {"kind": "set", "order": "ascending"},
])
def test_response_rejects_ambiguous_settings(response):
    with pytest.raises(pack_file.PackError, match="response"):
        checked(response=response)


def test_tolerances_are_positional():
    with pytest.raises(pack_file.PackError, match="within"):
        checked(answer="1, 2", response={"kind": "set"}, within="0.1")


def equation(left, right=0, **options):
    return {"operation": "solve", "domain": "real", "variable": "x",
            "statement": ["Equal", left, right], **options}


def test_printed_statement_retains_the_denominator_and_domain():
    x3 = ["Subtract", "x", 3]
    math = equation(["Divide", ["Power", x3, 2], x3], requires=[["NotEqual", "x", -1]])
    item = checked(math=math, text="Solve {math}.", answer="∅", check="solve(P(1, 0, 1))")
    assert item["math"] == math
    assert item["text"]["en"] == r"Solve \(\frac{(x - 3)^{2}}{x - 3} = 0,\quad x \ne -1\)."


def test_the_same_given_supplies_the_statement_and_check():
    expression = ["Rational", ["Given", "top"], 4]
    item = checked(math={"operation": "evaluate", "statement": expression}, given={"top": 3},
                   text="Write {math} in twelfths.", check="given.top / 4")
    assert item["text"]["en"] == r"Write \(\frac{{given.top}}{4}\) in twelfths."


@pytest.mark.parametrize("math", [
    {}, {"operation": "evaluate", "statement": "x"}, {"operation": "evaluate", "statement": True},
    {"operation": "evaluate", "statement": 1.25}, {"operation": "evaluate", "statement": ["Call", 2, 3]},
    {"operation": "evaluate", "statement": ["Rational", 3, 0]}, {"operation": "evaluate", "statement": 10**15},
    equation("y"), equation("x", domain="complex"), equation("x", variable="xx"),
    equation(["Divide", 3]), equation(["Power", "x", 10000]), equation(["Power", "x", -1]),
    equation("x", requires=[["Greater", "x", 1]]), equation("x", typo=True), equation(["Given", "../x"]),
])
def test_malformed_or_unsupported_math_is_rejected(math):
    with pytest.raises(pack_file.PackError, match="math"):
        checked(math=math)


def test_math_limits_are_checked_before_evaluation():
    term = 1
    for _ in range(24):
        term = ["Add", 1, term]
    with pytest.raises(pack_file.PackError, match="math"):
        checked(math={"operation": "evaluate", "statement": term})


def test_both_engines_check_against_the_original_domain_with_sympy_as_oracle():
    # Construct the factors independently in each notation. Solve the numerator and exclusions
    # separately so SymPy cannot silently cancel a denominator before it has been inspected.
    x = sp.Symbol("x", real=True)
    cases = []

    def add(math, roots, bad):
        for correct, values in [(True, roots), (False, bad)]:
            assert values != roots or correct
            # Force the ordinary calculation to agree even with a wrong key. Only math can catch it.
            poly = sp.prod(x - v for v in values) if values else x**2 + 1
            coefficients = ",".join(map(str, sp.Poly(poly, x).all_coeffs()))
            js = f"P({coefficients}).roots()"
            item = {"id": "q", "text": {"en": "Solve the equation."}, "math": math,
                    "answer": ", ".join(map(str, sorted(values))) or "∅", "response": {"kind": "set"}}
            if not values:
                item["show_as"] = "math"
                js = f"SetOf({js})"
            cases.append((item, f"return {js};", f"solve(P({coefficients}))", correct))

    for a in range(-3, 4):
        b = 1 - a
        left, right = ["Subtract", "x", a], ["Subtract", "x", b]
        for multiplicity in (1, 2, 4):
            top = ["Multiply", ["Power", left, multiplicity], right]
            roots = sp.solveset((x-a)**multiplicity * (x-b), x, sp.S.Reals)
            holes = sp.solveset(x-a, x, sp.S.Reals)
            add(equation(["Divide", top, left]), roots - holes, roots)
            add(equation(top, requires=[["NotEqual", left, 0]]), roots - holes, roots)
        add(equation(["Divide", 1, ["Divide", 1, left]]), sp.EmptySet, holes)
        add(equation(["Multiply", left, right]), roots, roots - holes)

    runner = """
    import fs from 'node:fs';
    import K from './web/core.js';
    import {loadMathEngineWasm, reportToKitResults} from './src/math_engine.mjs';
    const wasm = await loadMathEngineWasm();
    const results = JSON.parse(fs.readFileSync(0, 'utf8')).map(([item, js, dsl]) => {
      function verify(check, math) {
        const pack = {langs: ['en'], problem: [{...item, check, math}]};
        const [r] = check === js ? K.checkPack(pack) : reportToKitResults(wasm.checkPackJson(pack));
        return r.ok ? 'ok' : r.notes.join(' ');
      }
      return [js, dsl].map(check => [verify(check), verify(check, item.math)]);
    });
    console.log(JSON.stringify(results));
    """
    done = subprocess.run(["node", "--input-type=module", "-e", runner], cwd=Path(__file__).parents[1],
                          input=json.dumps(cases), text=True, capture_output=True, check=True)
    for (item, _, _, correct), verdicts in zip(cases, json.loads(done.stdout), strict=True):
        for engine, (plain, checked_key) in zip(("js", "wasm"), verdicts, strict=True):
            assert plain == "ok", (engine, item, plain)
            assert (checked_key == "ok") == correct, (engine, item, checked_key)
            assert correct or "math" in checked_key.lower(), (engine, item, checked_key)


def test_guide_examples_print_and_verify_the_same_statement(tmp_path):
    root = Path(__file__).parents[1]
    guide = (root / "reference/pack-format.md").read_text(encoding="utf-8")
    section = guide.split("### Check the original expression", 1)[1]
    code = section.split("```toml\n", 1)[1].split("```", 1)[0]
    for checker in ("dsl", "js"):
        if checker == "js":
            code = (code.replace('checker = "dsl"', 'checker = "js"')
                    .replace('check = "given.top / 4"', 'check = "return F(given.top, 4);"')
                    .replace('check = "if given.a == given.b { set() } else { set(given.b) }"',
                             'check = "return given.a === given.b ? SetOf([]) : P(1, -given.b).roots();"'))
        source = tmp_path / f"{checker}.toml"
        source.write_text(code, encoding="utf-8")
        result = subprocess.run(["node", "src/check_answers.mjs", "--items", str(source)], cwd=root,
                                capture_output=True, text=True)
        assert result.returncode == 0 and "2 of 2" in result.stdout, result.stdout + result.stderr
