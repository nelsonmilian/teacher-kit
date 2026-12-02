"""Check every answer in a problem pack by running Python. Uses only what ships with Python."""
from __future__ import annotations

import ast
import builtins
import itertools
import json
import math
import re
import subprocess
import sys
import tomllib
from dataclasses import dataclass
from decimal import Decimal
from fractions import Fraction
from pathlib import Path

REFERENCE = Path(__file__).resolve().parent.parent / "reference"


class PackError(Exception):
    """Something in the pack file itself is wrong."""


class CheckError(Exception):
    """A check could not be run, or what it produced cannot be used as an answer."""


_MIXED = re.compile(r"^(-?)(\d+) (\d+)/(\d+)$")
_NUMBER = re.compile(r"^-?\d+(\.\d+)?$|^-?\d+/\d+$")


def parse_answer(text):
    """Read a stated answer. A number comes back as an exact fraction. Anything else stays as words."""
    text = text.strip()
    try:
        mixed = _MIXED.match(text)
        if mixed:
            sign, whole, top, bottom = mixed.groups()
            value = int(whole) + Fraction(int(top), int(bottom))
            return -value if sign else value
        if _NUMBER.match(text):
            return Fraction(text)
    except ZeroDivisionError:
        raise PackError(f"The answer {text!r} divides by zero.") from None
    return text


SHOW_AS = ("integer", "fraction", "mixed", "decimal", "money", "percent", "text")


def _decimal_text(value):
    places = 0
    while (10 ** places) % value.denominator:
        places += 1
        if places > 12:
            raise PackError(f"{value} has no exact decimal form.")
    digits = str(abs(value.numerator) * 10 ** places // value.denominator).rjust(places + 1, "0")
    text = f"{digits[:-places]}.{digits[-places:]}" if places else digits
    return ("-" if value < 0 else "") + text


def show(value, form=None):
    """Write a checked answer the way the key should print it. The key never prints a hand-typed answer."""
    if form is not None and form not in SHOW_AS:
        raise PackError(f"show_as is {form!r}. Use one of: {', '.join(SHOW_AS)}.")
    if isinstance(value, str):
        return value
    sign = "-" if value < 0 else ""
    top, bottom = abs(value.numerator), value.denominator
    if form == "decimal":
        return _decimal_text(value)
    if form == "percent":
        return _decimal_text(value * 100) + "%"
    if form == "money":
        cents = value * 100
        if cents.denominator != 1:
            raise PackError(f"{value} dollars is not a whole number of cents.")
        return f"{sign}${abs(cents.numerator) // 100}.{abs(cents.numerator) % 100:02d}"
    if bottom == 1:
        return f"{value.numerator:,}" if top >= 10000 else str(value.numerator)
    if form == "integer":
        raise PackError(f"{value} is not a whole number, so it cannot be shown as integer.")
    if form == "mixed" and top > bottom:
        return f"{sign}{top // bottom} {top % bottom}/{bottom}"
    return f"{sign}{top}/{bottom}"


# Everything a check may use. There is no way to open a file, reach the network or import a module:
# a check only does arithmetic. This guards against accidents. It is not a security wall.
_ALLOWED_BUILTINS = (
    "abs", "all", "any", "bool", "dict", "divmod", "enumerate", "filter", "frozenset", "int", "len", "list",
    "map", "max", "min", "next", "pow", "range", "reversed", "round", "set", "sorted", "str", "sum", "tuple", "zip",
)


def _refuse_what_a_check_may_not_do(code):
    try:
        tree = ast.parse(code)
    except SyntaxError as error:
        raise CheckError(f"SyntaxError: {error.msg} (line {error.lineno})") from None
    for node in ast.walk(tree):
        if isinstance(node, (ast.Import, ast.ImportFrom)):
            raise CheckError("A check may not import anything. Fraction, Decimal, math and itertools are already there.")
        name = node.attr if isinstance(node, ast.Attribute) else node.id if isinstance(node, ast.Name) else ""
        if name.startswith("_"):
            raise CheckError(f"A check may not use a name that starts with an underscore ({name}).")
    return tree


def only_restates(code):
    """True when a check just writes an answer down. A check has to work it out: add, count, compare, loop."""
    try:
        tree = ast.parse(code)
    except SyntaxError:
        return False
    for node in ast.walk(tree):
        if isinstance(node, (ast.BinOp, ast.Compare, ast.For, ast.While, ast.comprehension, ast.FunctionDef)):
            return False
        if isinstance(node, ast.Call) and getattr(node.func, "id", "") not in ("Fraction", "Decimal", "int", "str"):
            return False
    return True


def _run_here(code):
    """Run a check in this process and return its answer. Only the short-lived child process calls this."""
    tree = _refuse_what_a_check_may_not_do(code)
    space = {
        "__builtins__": {name: getattr(builtins, name) for name in _ALLOWED_BUILTINS},
        "Fraction": Fraction, "Decimal": Decimal, "math": math, "itertools": itertools,
    }
    try:
        exec(compile(tree, "<check>", "exec"), space)
    except Exception as error:
        raise CheckError(f"{type(error).__name__}: {error}") from None
    if "answer" not in space:
        raise CheckError("The check must store its result in a variable named answer.")
    value = space["answer"]
    if isinstance(value, bool):
        raise CheckError("The answer must be a number or text, not True or False.")
    if isinstance(value, float):
        raise CheckError("The answer is a float, which is not exact. Use Fraction: Fraction(7, 5) in place of 7 / 5.")
    if isinstance(value, (int, Fraction, Decimal)):
        return Fraction(value)
    if isinstance(value, str):
        return value
    raise CheckError(f"The answer must be a number or text, not {type(value).__name__}.")


def run_check(code, timeout=10):
    """Work out an answer by running a check in a separate Python, so an endless loop cannot hang the kit."""
    try:
        child = subprocess.run([sys.executable, "-I", __file__, "--run-one"], input=json.dumps(code),
                               capture_output=True, text=True, timeout=timeout)
    except subprocess.TimeoutExpired:
        raise CheckError(f"The check was stopped after {timeout} seconds.") from None
    try:
        reply = json.loads(child.stdout)
    except json.JSONDecodeError:
        raise CheckError(f"The check crashed: {child.stderr.strip()[-300:]}") from None
    if "error" in reply:
        raise CheckError(reply["error"])
    return Fraction(reply["number"]) if "number" in reply else reply["text"]


def _child_main():
    """The other end of run_check: read one check, run it, print what it gave."""
    try:
        value = _run_here(json.loads(sys.stdin.read()))
        reply = {"number": str(value)} if isinstance(value, Fraction) else {"text": value}
    except CheckError as error:
        reply = {"error": str(error)}
    print(json.dumps(reply))


LEVELS = ("practice", "stretch", "challenge")


@dataclass
class Result:
    """What checking one problem found. notes is empty when the stated answer is confirmed."""
    id: str
    ok: bool
    notes: list


def _same(stated, worked_out):
    if isinstance(stated, str) and isinstance(worked_out, str):
        return stated.strip().casefold() == worked_out.strip().casefold()
    return stated == worked_out


def check_problem(problem):
    """Run every check a problem carries and compare each with the answer the pack states."""
    stated = parse_answer(problem["answer"])
    notes = []
    try:
        show(stated, problem.get("show_as"))
    except PackError as error:
        notes.append(str(error))
    if problem["level"] == "challenge" and "cross_check" not in problem:
        notes.append("A challenge problem needs a cross_check: a second, different way of working the answer out.")
    if "".join(problem.get("cross_check", "").split()) == "".join(problem["check"].split()):
        notes.append("cross_check repeats check. It has to reach the answer a different way.")
    for name in ("check", "cross_check"):
        if name not in problem:
            continue
        if only_restates(problem[name]):
            notes.append(f"{name} only writes the answer down. It has to work the answer out from the numbers in the problem.")
            continue
        try:
            worked_out = run_check(problem[name])
        except CheckError as error:
            notes.append(f"{name} could not be used. {error}")
            continue
        if not _same(stated, worked_out):
            notes.append(f"The pack states {stated} but {name} gives {worked_out}.")
    return Result(problem["id"], not notes, notes)


def load_pack(path):
    """Read a pack file and make sure it has the parts every pack needs. Raise PackError if it does not."""
    try:
        with open(path, "rb") as file:
            pack = tomllib.load(file)
    except tomllib.TOMLDecodeError as error:
        raise PackError(f"{path} is not valid TOML. {error}") from None
    problems = pack.get("problem")
    if not problems:
        raise PackError(f"{path} has no problems in it.")
    seen = set()
    for number, problem in enumerate(problems, 1):
        for key in ("id", "level", "answer", "check"):
            if key not in problem:
                raise PackError(f"Problem {number} has no {key}.")
        if problem["level"] not in LEVELS:
            raise PackError(f"Problem {problem['id']} has level {problem['level']!r}. Use one of: {', '.join(LEVELS)}.")
        if problem["id"] in seen:
            raise PackError(f"Two problems share the id {problem['id']}.")
        seen.add(problem["id"])
        answer = problem["answer"]
        if isinstance(answer, float):
            raise PackError(f"Problem {problem['id']}: write the answer in quotes, \"{answer}\", so it is read exactly.")
        problem["answer"] = str(answer)
    _refuse_unknown_benchmarks(pack.get("benchmarks", []))
    return pack


def _refuse_unknown_benchmarks(codes):
    """A pack may only name benchmarks that are in the kit's map, so a made-up code cannot reach a teacher."""
    map_file = REFERENCE / "best-math-3-8.json"
    if not codes or not map_file.exists():
        return
    known = {benchmark["code"] for benchmark in json.loads(map_file.read_text(encoding="utf-8"))["benchmarks"]}
    unknown = [code for code in codes if code not in known]
    if unknown:
        raise PackError(f"Not a Florida B.E.S.T. math benchmark for grades 3 to 8: {', '.join(unknown)}.")


def check_file(path):
    """Check every problem in a pack file. Raise PackError when the file itself is not usable."""
    return [check_problem(problem) for problem in load_pack(path)["problem"]]


def main(arguments):
    if arguments == ["--run-one"]:
        _child_main()
        return 0
    if len(arguments) != 1:
        print("usage: python3 check_pack.py PACK.toml")
        return 2
    try:
        results = check_file(arguments[0])
    except (PackError, OSError) as error:
        print(f"PACK NOT CHECKED. {error}")
        return 1
    for result in results:
        print(f"{'ok  ' if result.ok else 'FAIL'}  {result.id}")
        for note in result.notes:
            print(f"      {note}")
    wrong = sum(not result.ok for result in results)
    print(f"\n{len(results) - wrong} of {len(results)} answers confirmed." + (" Do not hand this pack out." if wrong else ""))
    return 1 if wrong else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
