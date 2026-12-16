"""Use the pinned Mathlib directly on exact results from the shipped Rust DSL.

Translate closed arithmetic and univariate polynomial expressions. There is no second calculator.
Each denominator and negative power generates a separate domain obligation.
"""
from __future__ import annotations

import argparse
import ast
from collections import defaultdict
from dataclasses import dataclass
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

from audit import HERE, OUT, ROOT, WASM, digest, write_json
import polynomial_claims
from polynomial_claims import LITERAL, OPS
from lean_checks import (LEAN_VERSION, MATHLIB, VerificationError, check_log, prepare,
                         validate_axioms, validate_theorem_inventory)

sys.path.insert(0, str(ROOT / "tools"))
try:
    import verification_matrix as matrix
finally:
    sys.path.pop(0)

LIBRARY = HERE / "mathlib" / "Library.lean"
SIMPLE = re.compile(r"(?:[0-9 .+*/^(),\[\]\-]|greatest|least|floor|abs|gcd|lcm|choose|mod|"
                    r"Data|min|max|mean|range|sum|pow|F)+")
MAX_EXPONENT = 100


@dataclass
class Expression:
    text: str
    actions: set[str]
    guards: list[str]
    degree: int | None = None
    vector: bool = False
    real: bool = False
    variable: str | None = None

    @staticmethod
    def rational(value):
        if not isinstance(value, dict) or value.get("kind") != "rational":
            raise ValueError("Expected an exact rational result")
        result = value.get("value")
        if not isinstance(result, str) or not re.fullmatch(r"-?(0|[1-9][0-9]{0,499})(/[1-9][0-9]{0,499})?", result):
            raise ValueError("Invalid rational result")
        return result.replace("/", " / ")

    def claim(self, value):
        if self.real:
            if not self.variable:
                equation = f"({self.text} : ℝ) = ({self.rational(value)} : ℝ)"
            else:
                p = value.get("value") if isinstance(value, dict) and value.get("kind")=="poly" else None
                if not isinstance(p,dict) or p.get("var") != self.variable:
                    raise ValueError("Expected a polynomial in the assigned variable")
                coeffs = p.get("coeffs")
                if not isinstance(coeffs,list) or len(coeffs)>64:
                    raise ValueError("Invalid polynomial result")
                result = polynomial_claims.coefficients(self.rational({"kind":"rational","value":v}) for v in coeffs)
                equation = f"(∀ x : ℝ, ({self.text} : ℝ) = {result})"
            return " ∧ ".join([*self.guards, equation])
        if self.vector:
            entries = value.get("value") if isinstance(value, dict) and value.get("kind")=="list" else None
            if not isinstance(entries, list) or not 1 <= len(entries) <= 64:
                raise ValueError("Expected a bounded list of exact rational results")
            terms = ", ".join(self.rational(v) for v in entries)
            return " ∧ ".join([*self.guards, f"{self.text} = ([{terms}] : List ℚ)"])
        result = self.rational(value)
        if self.degree is not None:
            if not result.isdecimal():
                raise ValueError("This power contract requires a nonnegative integer result")
            return (f"(NNReal.powOrderIso {self.degree} (by decide)).symm {self.text}"
                    f" = ({result} : NNReal)")
        return " ∧ ".join([*self.guards, f"{self.text} = ({result} : ℚ)"])


def expression(dsl: str) -> Expression:
    """Use Python's expression grammar for grouping only. Never run its code."""
    if "P(" in dsl:
        term, actions, guards = polynomial_claims.polynomial(dsl)
        return Expression(term.text, actions, guards, real=True, variable=term.var)
    if not SIMPLE.fullmatch(dsl) or "**" in dsl or "//" in dsl or len(dsl) > 512:
        raise ValueError("Outside the closed arithmetic grammar")
    # A nonnegative base and a positive integral denominator give one
    # nonnegative root. Use the very same Mathlib isomorphism as PowerReal.
    root = re.fullmatch(r"([1-9][0-9]{0,8})\^\(([1-9][0-9]?)/([1-9][0-9]?)\)", dsl)
    if not root:
        root = re.fullmatch(r"pow\(([1-9][0-9]{0,8}),F\(([1-9][0-9]?),([1-9][0-9]?)\)\)", dsl)
    if root:
        a, p, q = root.groups()
        return Expression(f"(({a} : NNReal) ^ {p})", {"power"}, [], int(q))
    text = dsl.strip().replace("^", "**")
    try:
        tree = ast.parse(text, mode="eval")
    except (SyntaxError, ValueError) as exc:
        raise ValueError("Invalid arithmetic notation") from exc
    actions, guards = set(), []

    def exponent(node):
        # Preserve subtraction in exponents. Type ℤ avoids truncated subtraction.
        if isinstance(node, ast.Constant) and type(node.value) is int and 0 <= node.value <= MAX_EXPONENT:
            return str(node.value), False
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.USub) and isinstance(node.operand, ast.Constant):
            return "-" + exponent(node.operand)[0], True
        if (isinstance(node, ast.BinOp) and isinstance(node.op, ast.Sub)
                and isinstance(node.left, ast.Constant) and isinstance(node.right, ast.Constant)):
            return f"{exponent(node.left)[0]} - {exponent(node.right)[0]}", True
        raise ValueError("Requires a separate exponent contract")

    def call(node):
        if node.keywords:
            raise ValueError("Unsupported keyword")
        args = node.args
        method = node.func
        if isinstance(method, ast.Name):
            name = method.id
            if name in ("floor","abs") and len(args) == 1:
                arg = render(args[0])
                if name == "abs":
                    actions.add("absolute")
                    return f"(|{arg}|)"
                actions.add("round")
                return f"((⌊{arg}⌋ : ℤ) : ℚ)"
            if name in ("choose","mod","gcd","lcm") and len(args) == 2 and all(
                    isinstance(n, ast.Constant) and type(n.value) is int for n in args):
                a, b = (n.value for n in args)
                if max(a,b) > 1000000 or (name=="choose" and max(a,b)>12) or (name=="mod" and b==0):
                    raise ValueError("Outside natural-number function bounds")
                actions.add({"choose":"enumerate","mod":"divide.remainder"}.get(name,"factors"))
                term = f"{a} % {b}" if name == "mod" else f"Nat.{name} {a} {b}"
                return f"(({term} : ℕ) : ℚ)"
            if name in ("greatest","least","sum","mean") and len(args) == 1:
                if name == "mean":
                    actions.add("summary")
                return aggregate(args[0], {"greatest":"max","least":"min"}.get(name,name))
            if name in ("min","max") and len(args)==2:
                actions.add("order")
                return f"({name} {render(args[0])} {render(args[1])})"
        if isinstance(method, ast.Attribute) and not args:
            base = method.value
            if (isinstance(base, ast.Call) and isinstance(base.func, ast.Name)
                    and base.func.id == "Data" and len(base.args)==1 and not base.keywords):
                actions.add("summary")
                return aggregate(base.args[0], method.attr)
        raise ValueError("Unsupported function")

    def aggregate(node, op):
        if not isinstance(node, ast.List) or not 1 <= len(node.elts) <= 40:
            raise ValueError("Expected a nonempty list")
        values = ", ".join(render(n) for n in node.elts)
        items = f"([{values}] : List ℚ)"
        if op in ("sum","mean"):
            actions.add("add")
            if op == "sum":
                return f"{items}.sum"
            actions.add("multiply")
            return f"({items}.sum / {len(node.elts)})"
        actions.add("order")
        low, high = (f"({items}.{m} (by simp))" for m in ("min","max"))
        if op == "range":
            actions.add("add")
            return f"({high} - {low})"
        if op in ("min","max"):
            return low if op == "min" else high
        raise ValueError("Unsupported data operation")

    def render(node):
        if isinstance(node, ast.Call):
            return call(node)
        if isinstance(node, ast.Constant):
            literal = ast.get_source_segment(text, node)
            if literal and LITERAL.fullmatch(literal):
                return f"({literal} : ℚ)"
        elif isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.USub):
            return f"(-{render(node.operand)})"
        elif isinstance(node, ast.BinOp):
            left = render(node.left)
            if isinstance(node.op, ast.Pow):
                if "power" in actions and isinstance(node.left, ast.BinOp) and isinstance(node.left.op, ast.Pow):
                    raise ValueError("Nested exponent")
                exp, signed = exponent(node.right)
                actions.add("power")
                if signed or exp == "0":
                    guards.append(f"(({exp} : ℤ) ≤ 0 → {left} ≠ 0)")
                return f"({left} ^ ({exp} : {'ℤ' if signed else 'ℕ'}))"
            if type(node.op) in OPS:
                sign, action = OPS[type(node.op)]
                right = render(node.right)
                actions.add(action)
                if sign == "/":
                    guards.append(f"{right} ≠ 0")
                return f"({left} {sign} {right})"
        raise ValueError("Unrecognized operator or literal")

    top = tree.body
    if isinstance(top, ast.List) and 1 <= len(top.elts) <= 64:
        result = "([" + ", ".join(render(n) for n in top.elts) + "] : List ℚ)"
        if not actions:
            raise ValueError("No arithmetic operation")
        return Expression(result, actions, list(dict.fromkeys(guards)), vector=True)
    if (isinstance(top, ast.Call) and isinstance(top.func, ast.Name) and top.func.id=="range"
            and len(top.args)==2 and not top.keywords):
        start, stop = (render(n) for n in top.args)
        actions.add("count")
        guards.extend([f"(⌊{x}⌋₊ : ℚ) = {x}" for x in [start, stop]])
        guards.extend([f"{start} < {stop}", f"{stop} - {start} ≤ 64"])
        result = f"((List.range' ⌊{start}⌋₊ (⌊{stop}⌋₊ - ⌊{start}⌋₊)).map (fun n => (n : ℚ)))"
        return Expression(result, actions, guards, vector=True)
    result = render(top)
    if not actions:
        raise ValueError("No arithmetic operation")
    return Expression(result, actions, list(dict.fromkeys(guards)))


def evaluate(expressions):
    # No answer or benchmark is supplied to the Rust evaluator.
    js = """
      import { readFileSync } from 'node:fs';
      import { loadKitWasm } from './src/kit_check.mjs';
      const kit = await loadKitWasm();
      const outputs = JSON.parse(readFileSync(0,'utf8')).map(q => {
        const r = kit.evalDsl(q, {});
        return r.ok ? r.value : null;
      });
      process.stdout.write(JSON.stringify(outputs));
    """
    return json.loads(subprocess.check_output(
        ["node","--input-type=module","-e",js], input=json.dumps(expressions), cwd=ROOT, text=True))


def select():
    codes = {r["code"] for r in json.loads((ROOT/"reference/best-math.json").read_text())["benchmarks"]}
    sources, omitted = defaultdict(list), []
    for case in matrix.load_cases(matrix.FIXTURES, codes):
        dsl = case["dsl"]
        use = {key: case[key] for key in ("code","form","source")}
        try:
            if not dsl:
                raise ValueError("No executable DSL expression")
            if case["given"]:
                raise ValueError("Depends on given inputs")
            expression(dsl)
        except ValueError as error:
            omitted.append(dict(use, reason=str(error)))
        else:
            sources[dsl].append(use)
    return calculate(sources), omitted


def calculate(sources):
    """Evaluate each program once, irrespective of the number of benchmark uses."""
    tasks = []
    for dsl, result in zip(sources, evaluate(list(sources)), strict=True):
        expr = expression(dsl)
        try:
            claim = expr.claim(result)
        except ValueError as error:
            raise VerificationError(f"Missing exact result for {dsl}") from error
        name = "calc_" + hashlib.sha256(dsl.encode()).hexdigest()[:16]
        tasks.append(dict(name=name, dsl=dsl, uses=sources[dsl], actions=sorted(expr.actions),
                          result=result, claim=claim))
    if not tasks or len({t["name"] for t in tasks}) != len(tasks):
        raise VerificationError("Empty or duplicate arithmetic tasks")
    return tasks


def bindings():
    """Read the actual library queries. Keep each upstream declaration in one place."""
    result = defaultdict(list)
    use, seen = [], set()
    for line in LIBRARY.read_text().splitlines():
        if line.startswith("-- Used by "):
            use = line.split()[3:]
            if not use or len(set(use)) != len(use):
                raise VerificationError(f"Invalid library capability list: {line}")
        elif line.startswith("#library_fact "):
            if not use:
                raise VerificationError("Missing capability for a library declaration")
            match = re.fullmatch(r"#library_fact ([\w.']+)", line)
            if not match:
                raise VerificationError(f"Invalid library query: {line}")
            name = match[1]
            if name in seen:
                raise VerificationError(f"Duplicate library declaration {name}. Share one entry across capabilities.")
            seen.add(name)
            for key in use:
                result[key].append(name)
        elif use and line.strip() and not line.startswith("--"):
            raise VerificationError(f"Unexpected command among library queries: {line}")
    return dict(result)


def imports():
    return {n for group in bindings().values() for n in group}


def preamble():
    """Pin the Lean imports and query macro independently of the curriculum tags."""
    return LIBRARY.read_text().partition("-- Used by ")[0].rstrip()


def source(tasks, declarations=None):
    # Only queries follow the preamble. Changing a tag or moving a declaration
    # cannot change the mathematics of any other query or calculation.
    declarations = imports() if declarations is None else declarations
    facts = "\n".join(f"#library_fact {name}" for name in sorted(declarations))
    proofs = [preamble(), facts, "namespace TeacherKit.Calculations"]
    for t in tasks:
        expr = expression(t["dsl"])
        if expr.claim(t["result"]) != t["claim"]:
            raise VerificationError("The generated claim differs from the DSL result")
        proof = "decide +kernel" if expr.vector or re.search(r"[a-zA-Z]", t["dsl"]) else "norm_num"
        if expr.real:
            proof = "norm_num"
            if expr.variable:
                proof = "refine ⟨by norm_num, ?_⟩\n  " * len(expr.guards) + "intro x\n  ring"
        if expr.degree is not None:
            proof = ("rw [OrderIso.symm_apply_eq]\n  "
                     f"change {expr.text} = ({t['result']['value']} : NNReal) ^ {expr.degree}\n  norm_num")
        proofs.append(f"theorem {t['name']} : {t['claim']} := by\n  {proof}\n#print axioms {t['name']}")
    proofs.append("end TeacherKit.Calculations")
    return "\n\n".join(proofs) + "\n"


def validate_statements(found, expected):
    if not isinstance(found, dict) or set(found) != set(expected):
        raise VerificationError("Incomplete library declaration inventory")
    for key, statement in found.items():
        if not isinstance(statement, str) or statement.partition(" ")[0].partition(".{")[0] != key:
            raise VerificationError(f"Missing type for {key}")


def statements(log, expected):
    """Capture Lean's actual #check output with the hypotheses for each declaration."""
    found, lines = {}, []
    for line in log.splitlines():
        if line.startswith("'"):
            name = line[1:line.rfind("'")]
            if name in expected:
                found[name] = "\n".join(lines)
            lines = []
        elif line.strip():
            lines.append(line)
    validate_statements(found, expected)
    return found


def missing(tasks, previous):
    return [t for t in tasks if previous.get(t["name"]) != t["claim"]]


# Each false claim is compiled as its own declaration. In particular, Lean
# defines 1/0 to be zero, so the domain condition must prevent that answer.
CONTROLS = [(dsl, {"kind":"rational","value":v}) for dsl,v in [
    ("2+3*4","20"), ("-4/3","4/3"), ("1/(7-7)","0"), ("0^(-2)","0"), ("0^0","1")
]] + [('P("x+3").mul(P("x-2"))', {"kind":"poly","value":{"var":"x","coeffs":["-5","1","1"]}})]


def identity():
    return {"mathlib":MATHLIB, "lean":LEAN_VERSION, "runner":digest(HERE/"lean_checks.py"),
            "preamble":hashlib.sha256(preamble().encode()).hexdigest(),
            "checker":digest(Path(__file__)), "polynomial":digest(HERE/"polynomial_claims.py"),
            "syntax":digest(HERE/"structure.py")}


def record(tasks, omitted, facts, checked, new, types, new_facts=None):
    return dict(environment=identity(), wasm=digest(WASM), tasks=tasks, omitted=omitted, facts=facts,
                facts_checked_now=len(facts) if new_facts is None else new_facts,
                checked=checked, checked_now=new, controls=[list(c) for c in CONTROLS], statements=types,
                file=hashlib.sha256(source(tasks).encode()).hexdigest())


def validate_saved(data, *, cache=False):
    # A cache must match its original inventory and full source digest. Only
    # a report with the complete current inventory can be used by the map.
    declarations = set(data["facts"]) if cache else imports()
    validate_statements(data.get("statements"), declarations)
    tasks = data["tasks"]
    names = [t["name"] for t in tasks]
    if (data.get("environment") != identity() or not tasks or len(set(names)) != len(names)
            or data.get("file") != hashlib.sha256(source(tasks, declarations).encode()).hexdigest()
            or data.get("controls") != [list(c) for c in CONTROLS]
            or not 0 <= data.get("facts_checked_now", -1) <= len(declarations)
            or not 0 <= data["checked_now"] <= len(tasks)):
        raise VerificationError("Stale or incomplete Mathlib evidence")
    for expected, group in [(declarations,"facts"), (names,"checked")]:
        found = list(data[group].items())
        validate_theorem_inventory(found, frozenset(expected))
        validate_axioms(found)


def validate_record(data, tasks, omitted):
    if data.get("tasks") != tasks or data.get("omitted") != omitted or data.get("wasm") != digest(WASM):
        raise VerificationError("Recheck the current Rust DSL inputs and outputs")
    validate_saved(data)


def verify(tasks, backend, declarations):
    env, _ = prepare(backend)
    with tempfile.TemporaryDirectory(prefix="kit-mathlib-") as work:
        path = Path(work)/"Calculations.lean"
        path.write_text(source(tasks, declarations))
        run = subprocess.run(["lean", "-j1", path.name], cwd=work, env=env, text=True,
                             stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=360)
        if run.returncode:
            errors = [line for line in run.stdout.splitlines() if "error" in line]
            raise VerificationError("\n".join(errors[:16]) or run.stdout[-800:])
        prefix = "TeacherKit.Calculations."
        report = check_log(run.stdout, declarations | {prefix+t["name"] for t in tasks})
        types = statements(run.stdout, declarations)
        goals = {t["name"]: report.pop(prefix+t["name"]) for t in tasks}
        # An invalid import or syntax error must never count as a rejection.
        text = LIBRARY.read_text().split("/-")[0]
        targets = set()
        for i, (dsl, bad) in enumerate(CONTROLS):
            expr = expression(dsl)
            false = expr.claim(bad)
            tactic = "intro x; ring" if expr.real else "norm_num"
            targets.add(text.count("\n")+1)
            text += f"theorem false_{i} : {false} := by {tactic}\n"
        path.write_text(text)
        run = subprocess.run(["lean","-j1",path.name],cwd=work,env=env,text=True,
                             stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=120)
        lines = [line for line in run.stdout.splitlines() if "error" in line]
        caught = {int(m[1]) for line in lines if (m := re.fullmatch(
            r"Calculations\.lean:(\d+):\d+: error: unsolved goals", line))}
        if run.returncode != 1 or caught != targets or len(lines) != len(targets):
            raise VerificationError("Review negative arithmetic controls\n" + run.stdout[-900:])
        return report, goals, types


def check(tasks, omitted, backend, cache):
    previous, checked, facts, types = {}, {}, {}, {}
    if cache and cache.exists():
        saved = json.loads(cache.read_text())
        validate_saved(saved, cache=True)
        previous = {t["name"]:t["claim"] for t in saved["tasks"]}
        checked, facts, types = saved["checked"], saved["facts"], saved["statements"]
    new = missing(tasks, previous)
    required = imports()
    new_facts = required - facts.keys()
    if new or new_facts:
        if not backend:
            missing_items = [f"{n} new {kind}{'s' if n != 1 else ''}"
                             for n, kind in ((len(new), "calculation"), (len(new_facts), "declaration")) if n]
            raise VerificationError("Set KIT_MATHLIB or pass --backend to check " + " and ".join(missing_items))
        additions, updated, signatures = verify(new, backend.resolve(), new_facts)
        facts.update(additions)
        types.update(signatures)
        checked.update(updated)
    checked = {t["name"]:checked[t["name"]] for t in tasks}
    facts = {name:facts[name] for name in sorted(required)}
    types = {name:types[name] for name in sorted(required)}
    data = record(tasks, omitted, facts, checked, len(new), types, len(new_facts))
    validate_record(data, tasks, omitted)
    return data


def query(programs, backend=None, cache=None):
    """Verify one-off LLM expressions without writing to the curriculum record."""
    sources = {}
    for dsl in programs:
        expression(dsl)
        sources[dsl] = []
    return check(calculate(sources), [], backend, cache)


def build(out, backend=None, reuse=False):
    tasks, omitted = select()
    data = check(tasks, omitted, backend, out if reuse else None)
    out.parent.mkdir(exist_ok=True, parents=True)
    write_json(out, data)
    out.with_suffix(".lean").write_text(source(tasks))
    count = data["checked_now"]
    print(f"{len(data['facts'])} library declarations ({data['facts_checked_now']} checked now). "
          f"{len(tasks)} distinct calculations from "
          f"{sum(len(t['uses']) for t in tasks)} examples, {count} new proofs, "
          f"{len(tasks)-count} reused, {len(omitted)} fixture rows outside this check.")
    return data


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--backend",type=Path,default=os.environ.get("KIT_MATHLIB"),help="Lake project using the pinned Mathlib, or its prepared checkout")
    parser.add_argument("--out",type=Path,default=OUT/"mathlib.json")
    parser.add_argument("--reuse",action="store_true",help="Reuse trusted local evidence for identical claims")
    parser.add_argument("--dsl",action="append",help="Check an expression without updating the fixture record. Repeatable.")
    args = parser.parse_args()
    try:
        if args.dsl:
            data = query(args.dsl, args.backend, args.out if args.reuse else None)
            print(json.dumps({k:data[k] for k in ("tasks","environment","wasm","checked","checked_now")},
                             ensure_ascii=False, indent=2))
        else:
            build(args.out, args.backend, args.reuse)
    except (VerificationError, ValueError) as error:
        parser.error(str(error))
