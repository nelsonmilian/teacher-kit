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


def test_math_is_a_generated_lessons_and_evaluate_and_solve_are_refused_by_name():
    for operation, what in (("evaluate", "expression"), ("solve", "equation")):
        with pytest.raises(pack_file.PackError, match=f'math.operation "{operation}" is not read: write the {what} in the text'):
            checked(math={"operation": operation, "statement": ["Rational", 3, 4]})
    for math in ({}, {"operation": "simplify"}, "x + 1"):
        with pytest.raises(pack_file.PackError, match="math is the statement of a lesson the kit generates"):
            checked(math=math)


def coefficients(poly, x):
    return ", ".join(map(str, sp.Poly(sp.expand(poly), x).all_coeffs()))


def test_the_check_language_keeps_what_the_original_denominator_excludes_with_sympy_as_oracle():
    # SymPy solves the numerator and the exclusions separately, so it cannot cancel a denominator before it is read.
    # The engine's ratio solver is handed the top and the bottom as they are written, and a key that keeps the hole
    # is refused.
    x = sp.Symbol("x", real=True)
    cases = []
    for a in range(-3, 4):
        b = 1 - a
        for multiplicity in (1, 2, 4):
            top = (x - a) ** multiplicity * (x - b)
            roots = sp.solveset(top, x, sp.S.Reals)
            kept = roots - sp.solveset(x - a, x, sp.S.Reals)
            check = f'solve("ratio", P({coefficients(top, x)}), P(1, {-a}), 0)'
            for values, correct in ((kept, True), (roots, False)):
                answer = ", ".join(map(str, sorted(values)))
                cases.append(({"id": "q", "text": {"en": "Solve the equation."}, "answer": answer,
                               "response": {"kind": "set"}, "check": check}, correct))
            # The hole itself: where the original is undefined, and the value the simplified one takes there.
            hole = sp.limit(top / (x - a), x, a)
            cases.append(({"id": "q", "text": {"en": "Find the hole."}, "answer": f"({a}, {hole})",
                           "check": f"holes(P({coefficients(top, x)}), P(1, {-a}))"}, True))

    runner = """
    import fs from 'node:fs';
    import {loadMathEngineWasm, reportToKitResults} from './src/math_engine.mjs';
    const wasm = await loadMathEngineWasm();
    const results = JSON.parse(fs.readFileSync(0, 'utf8')).map((item) => {
      const pack = {checker: 'dsl', langs: ['en'], problem: [item]};
      const [r] = reportToKitResults(wasm.checkPackJson(pack));
      return r.ok ? 'ok' : r.notes.join(' ');
    });
    console.log(JSON.stringify(results));
    """
    done = subprocess.run(["node", "--input-type=module", "-e", runner], cwd=Path(__file__).parents[1],
                          input=json.dumps([item for item, _ in cases]), text=True, capture_output=True, check=True)
    for (item, correct), said in zip(cases, json.loads(done.stdout), strict=True):
        assert (said == "ok") == correct, (item, said)


def test_guide_examples_print_and_verify_the_same_statement(tmp_path):
    root = Path(__file__).parents[1]
    guide = (root / "reference/pack-format.md").read_text(encoding="utf-8")
    section = guide.split("### Keep what the original denominator excludes", 1)[1]
    code = section.split("```toml\n", 1)[1].split("```", 1)[0]
    source = tmp_path / "items.toml"
    source.write_text(code, encoding="utf-8")
    result = subprocess.run(["node", "src/check_answers.mjs", "--items", str(source)], cwd=root,
                            capture_output=True, text=True)
    assert result.returncode == 0 and "2 of 2" in result.stdout, result.stdout + result.stderr


def test_nested_reciprocals_identities_and_cross_check_catch_cancelled_denominators():
    # Nested reciprocal 1 / (1 / (x - 3)) = 0 has x = 3 excluded -> empty set; wrong key "3" fails.
    # Identity (x - 3) / (x - 3) = 1 has infinitely many solutions -> refused.
    # Wrong key "2, 3" with an agreeing cancelled check is caught when cross_check preserves the original denominator.
    cases = [
        ({"id": "recip_ok", "text": {"en": "Solve the equation."}, "answer": "∅", "show_as": "math",
          "response": {"kind": "set"}, "check": 'solve(P(1).div(P(1).div(P(1, -3))))'}, True),
        ({"id": "recip_bad", "text": {"en": "Solve the equation."}, "answer": "3",
          "response": {"kind": "set"}, "check": 'solve(P(1).div(P(1).div(P(1, -3))))'}, False),
        ({"id": "identity", "text": {"en": "Solve the equation."}, "answer": "3",
          "response": {"kind": "set"}, "check": 'solve("ratio", P(1, -3), P(1, -3), 1)'}, False),
        ({"id": "cancelled_caught_by_cross", "text": {"en": "Solve the equation."}, "answer": "2, 3",
          "response": {"kind": "set"}, "check": "solve(P(1, -5, 6))",
          "cross_check": 'solve("ratio", P(1, -5, 6), P(1, -3), 0)'}, False),
        ({"id": "duplicate_cancelled_rejected", "text": {"en": "Solve the equation."}, "answer": "2, 3",
          "response": {"kind": "set"}, "check": "solve(P(1, -5, 6))",
          "cross_check": "solve(P(1, -5, 6))"}, False),
    ]
    runner = """
    import fs from 'node:fs';
    import {loadMathEngineWasm, reportToKitResults} from './src/math_engine.mjs';
    const wasm = await loadMathEngineWasm();
    const results = JSON.parse(fs.readFileSync(0, 'utf8')).map((item) => {
      const pack = {checker: 'dsl', langs: ['en'], problem: [item]};
      const [r] = reportToKitResults(wasm.checkPackJson(pack));
      return r.ok ? 'ok' : r.notes.join(' ');
    });
    console.log(JSON.stringify(results));
    """
    done = subprocess.run(["node", "--input-type=module", "-e", runner], cwd=Path(__file__).parents[1],
                          input=json.dumps([item for item, _ in cases]), text=True, capture_output=True, check=True)
    for (item, expected_ok), said in zip(cases, json.loads(done.stdout), strict=True):
        assert (said == "ok") == expected_ok, (item["id"], said)
