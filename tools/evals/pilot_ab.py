"""Tool-vs-no-tool pilot on a stratified sample of the TaleemSquare K-12 test split.

Usage:
    uv run --with pyarrow python tools/evals/pilot_ab.py [--n 40] [--model deepseek/deepseek-v4.1-flash-1214]

Reads /tmp/k12_test_rows.json (or --rows), runs each problem twice (plain, tool), and grades
the final answer with the math engine. Writes tools/evals/pilot_results.json.
"""
from __future__ import annotations

import argparse
import json
import os
import random
import re
import subprocess
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
AUTH = os.path.expanduser("~/.pi/agent/auth.json")
KEY = (json.load(open(AUTH))["openrouter"]["key"] if os.path.exists(AUTH) else None) or os.environ.get("OPENROUTER_API_KEY", "")
URL = "https://openrouter.ai/api/v1/chat/completions"
ELIGIBLE = {"integer", "fraction", "number", "expression", "pair", "inequality", "set"}

TOOL = {
    "type": "function",
    "function": {
        "name": "math_engine",
        "description": "Evaluate an exact math expression in the Teacher Kit DSL. Use for arithmetic, fractions, radicals, pi, polynomials, equations, solve(), derivative(), integral(). Example: '1/4 + 1/3', 'sqrt(12)', 'solve(P(1, -5, 6))'.",
        "parameters": {"type": "object", "properties": {"expr": {"type": "string"}}, "required": ["expr"]},
    },
}

SYSTEM = ("You are solving a K-12 math problem. Work carefully, then write the final answer on its own line "
          "as: FINAL: <answer>. Use the exact form asked for (integer, fraction like 3/4, or expression).")


def run_engine(expr: str) -> str:
    try:
        done = subprocess.run(["node", "src/math_engine.mjs", "try", expr], cwd=ROOT,
                              capture_output=True, text=True, timeout=20)
        return (done.stdout or done.stderr).strip()[:800]
    except Exception as e:
        return f"tool error: {e}"


def chat(model: str, messages: list[dict], tools: list | None) -> dict:
    body = {"model": model, "messages": messages, "max_tokens": 1600, "temperature": 0}
    if tools:
        body["tools"] = tools
        body["tool_choice"] = "auto"
    req = urllib.request.Request(URL, data=json.dumps(body).encode(),
                                 headers={"Authorization": f"Bearer {KEY}", "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.load(r)


def ask(model: str, problem: str, use_tool: bool) -> dict:
    messages = [{"role": "system", "content": SYSTEM}, {"role": "user", "content": problem}]
    tool_calls = []
    usage = {"prompt": 0, "completion": 0}
    for _ in range(5):
        resp = chat(model, messages, [TOOL] if use_tool else None)
        u = resp.get("usage") or {}
        usage["prompt"] += u.get("prompt_tokens", 0)
        usage["completion"] += u.get("completion_tokens", 0)
        msg = resp["choices"][0]["message"]
        calls = msg.get("tool_calls") or []
        if calls and use_tool:
            messages.append(msg)
            for c in calls:
                fn = c["function"]["name"]
                try:
                    args = json.loads(c["function"]["arguments"])
                except Exception:
                    args = {}
                expr = args.get("expr", "")
                out = run_engine(expr)
                tool_calls.append({"expr": expr, "out": out[:300]})
                messages.append({"role": "tool", "tool_call_id": c["id"], "content": out})
            continue
        return {"text": msg.get("content") or "", "tool_calls": tool_calls, "usage": usage}
    return {"text": "", "tool_calls": tool_calls, "usage": usage}


def normalize_answer(text: str) -> str:
    s = (text or "").strip()
    m = re.findall(r"FINAL:\s*(.+)", s, re.I)
    if m:
        s = m[-1].strip()
    else:
        lines = [l.strip() for l in s.splitlines() if l.strip()]
        s = lines[-1] if lines else s
    s = s.strip().strip("$").strip()
    s = re.sub(r"^\\\((.*)\\\)$", r"\1", s)
    s = s.replace("−", "-").replace("–", "-").replace("×", "*").replace("÷", "/").replace("π", "PI")
    s = s.replace("≤", "<=").replace("≥", ">=").replace("²", "^2").replace("³", "^3")
    s = s.replace("°", "").replace("$", "")
    s = re.sub(r"\\frac\{([^{}]*)\}\{([^{}]*)\}", r"(\1)/(\2)", s)
    s = re.sub(r"\\sqrt\{([^{}]*)\}", r"sqrt(\1)", s)
    s = re.sub(r"\\left|\\right", "", s)
    # Mixed number 2 7/12 -> (2+7/12), before spaces are removed
    s = re.sub(r"(?<![\d/(])(\d+)\s+(\d+)/(\d+)", r"(\1+\2/\3)", s)
    s = s.replace("\\pi", "PI").replace(" ", "")
    # Strip an answer label the model added: f'(x)=..., (x,y)=..., y=...
    s = re.sub(r"^(?:f'?\(x\)|f′\(x\)|dy/dx|\(x,y\)|x,y|y|x)\s*=\s*", "", s, flags=re.I)
    # Thousands separators in a number
    s = re.sub(r"(?<=\d),(?=\d{3}(?:\D|$))", "", s)
    # Drop a trailing prose note in parentheses, e.g. "(tenthousandsplace)"
    s = re.sub(r"\([^()]*[a-zA-Z]{2,}[^()]*\)\s*$", "", s)
    return s


def _sympy_value(text: str):
    import sympy as sp
    s = normalize_answer(text)
    s = s.replace("PI", "pi").replace("^", "**")
    try:
        return sp.sympify(s, locals={"pi": sp.pi, "e": sp.E})
    except Exception:
        # Fall back to the leading number/expression when a note or extra text trails it
        m = re.match(r"[-+]?\d+(?:\.\d+)?(?:/\d+)?", s)
        if m:
            try:
                return sp.sympify(m.group(0))
            except Exception:
                return None
        return None


def _split_values(text: str):
    """Values from an equation/set/pair answer: 'x = -6 or x = 7', 'x=7,-6', '(-4,6)', '±9'."""
    s = normalize_answer(text)
    if (s.startswith("(") and s.endswith(")")) or (s.startswith("[") and s.endswith("]")):
        s = s[1:-1]
    if s.startswith("±") or s.startswith("+-"):
        body = s[1:] if s.startswith("±") else s[2:]
        return {_sympy_value(body), _sympy_value("-" + body)} - {None}
    parts = re.split(r"or|,|;", s, flags=re.I)
    out = []
    for part in parts:
        part = part.strip()
        if not part:
            continue
        if "=" in part:
            part = part.split("=", 1)[1].strip()
        v = _sympy_value(part)
        if v is not None:
            out.append(v)
    return set(out)


def grade_answer(answer_type: str, answer: str, typed: str) -> bool:
    import sympy as sp
    a, t = normalize_answer(answer), normalize_answer(typed)
    if not t:
        return False
    if a.lower() == t.lower():
        return True
    if answer_type == "inequality":
        return a.replace(" ", "") == t.replace(" ", "")
    if answer_type in ("pair", "set") or " or " in a.lower() or "," in a:
        sa, st = _split_values(answer), _split_values(typed)
        if sa and st:
            if answer_type == "pair":
                # ordered pair/tuple: compare as ordered sequences
                oa, ot = sorted(sa, key=lambda v: (sp.default_sort_key(v))), sorted(st, key=lambda v: sp.default_sort_key(v))
                return len(oa) == len(ot) and all(sp.simplify(x - y) == 0 for x, y in zip(oa, ot))
            if len(sa) == len(st) and all(any(sp.simplify(x - y) == 0 for y in st) for x in sa):
                return True
    va, vt = _sympy_value(answer), _sympy_value(typed)
    if va is not None and vt is not None:
        try:
            return sp.simplify(va - vt) == 0
        except Exception:
            return False
    return False


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--rows", default="/tmp/k12_test_rows.json")
    ap.add_argument("--n", type=int, default=40)
    ap.add_argument("--model", default="deepseek/deepseek-v4.1-flash-1214")
    ap.add_argument("--level", type=int, default=0)
    ap.add_argument("--out", default=str(ROOT / "tools/evals/pilot_results.json"))
    args = ap.parse_args()
    rows = [r for r in json.load(open(args.rows)) if r["answer_type"] in ELIGIBLE and r["answer"] and r.get("question_text")
            and (args.level == 0 or r.get("level") == args.level)]
    rng = random.Random(42)
    by_type = {}
    for r in rows:
        by_type.setdefault(r["answer_type"], []).append(r)
    chosen, types, i = [], sorted(by_type), 0
    while len(chosen) < args.n:
        pool = by_type[types[i % len(types)]]
        if pool:
            chosen.append(pool.pop(rng.randrange(len(pool))))
        i += 1

    jobs = [(row, arm) for row in chosen for arm in ("plain", "tool")]
    def run(job):
        row, arm = job
        res = ask(args.model, row["question_text"], arm == "tool")
        return {**row, "arm": arm, **res}
    with ThreadPoolExecutor(max_workers=8) as ex:
        results = list(ex.map(run, jobs))

    for r in results:
        r["final"] = normalize_answer(r["text"])
        r["correct"] = grade_answer(r["answer_type"], str(r["answer"]), r["text"])

    summary = {"model": args.model, "n": len(chosen), "arms": {}}
    for arm in ("plain", "tool"):
        arm_rows = [r for r in results if r["arm"] == arm]
        summary["arms"][arm] = {
            "correct": sum(r["correct"] for r in arm_rows),
            "total": len(arm_rows),
            "accuracy": round(sum(r["correct"] for r in arm_rows) / max(1, len(arm_rows)), 3),
            "tool_calls": sum(len(r["tool_calls"]) for r in arm_rows),
            "prompt_tokens": sum(r["usage"]["prompt"] for r in arm_rows),
            "completion_tokens": sum(r["usage"]["completion"] for r in arm_rows),
        }
    summary["by_type"] = {}
    for r in results:
        key = f"{r['answer_type']}:{r['arm']}"
        entry = summary["by_type"].setdefault(key, {"correct": 0, "total": 0})
        entry["total"] += 1
        entry["correct"] += int(r["correct"])
    Path(args.out).write_text(json.dumps({"summary": summary, "results": results}, indent=1))
    print(json.dumps(summary, indent=1))

if __name__ == "__main__":
    main()
