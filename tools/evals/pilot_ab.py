"""Tool-vs-no-tool comparison: each problem is asked twice, plain and with the math engine as a tool.

Usage:
    python3 tools/evals/pilot_ab.py --set exact --out results.json
    uv run --with pyarrow python tools/evals/pilot_ab.py --set aime --out results.json
    uv run python tools/evals/pilot_ab.py --set taleem --rows /tmp/k12_test_rows.json --n 40 --out results.json

The evaluated model is fixed to qwen/qwen4-35b-a3b, pinned to OpenRouter's Prime Intellect flex endpoint
(primeintellect/flex) with no fallback. Reasoning is enabled by default and reasoning_details are passed back
on every turn.

Sets: `exact` is the committed seeded set (hard_set.py); `aime` is AIME 2025 and 2026, downloaded from a pinned
revision into --cache and never committed; `taleem` is the stratified TaleemSquare sample of the first pilot.
Both arms get the same system prompt and limits; the tool arm also gets the tool. On its last turn it is told no
call is left, and in either arm a reply with no `FINAL:` line gets one request for it, so the turn cap does not
decide a problem by itself. `exact` and `aime` answers are compared as exact rationals,
without the engine. Each finished request is appended to --log, and a rerun picks up from it.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import random
import re
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from fractions import Fraction
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
EXACT = ROOT / "tools" / "evals" / "fixtures" / "hard_exact.json"
AUTH = os.path.expanduser("~/.pi/agent/auth.json")
URL = "https://openrouter.ai/api/v1/chat/completions"
MODEL = "qwen/qwen4-35b-a3b"
PROVIDER = {"only": ["primeintellect/flex"], "allow_fallbacks": False}
ELIGIBLE = {"integer", "fraction", "number", "expression", "pair", "inequality", "set"}
ARMS = ("plain", "tool")
MAX_TURNS = 8
CLOSE = "No more tool calls are available. Give your answer now, on its own line as: FINAL: <answer>"
AIME = {  # name: (repository, revision, sha256 of the parquet file); CC BY-NC-SA 4.0, so nothing is committed
    "aime2025": ("MathArena/aime_2025", "c94da77eb22bbd6439e62a323bec18493a421302",
                 "9f9066ff48ad2e31f9bf1b1ac6d5e80693195f987985f2859f89dd25ffa51c2d"),
    "aime2026": ("MathArena/aime_2026", "d61f486805306e6e6b5913504c07763a99e1b112",
                 "ae72853349a46c5f08666feb42db2d09fb4ac4fd4768c726b29702df21c7768e"),
}

# Every line of EXAMPLES is run through the engine by tests/test_eval_hard_set.py, so the model is taught what works.
EXAMPLES = (
    "solve(x^2 - 5x + 6 = 0)",
    "solve([x + y + z = 6, 2x - y + z = 3, x + 2y - z = 2])",
    "derivative(4x^4 - x, 3)",
    "integrate(3x^2 + 1, x, 1/3, 5/2)",
    "primes(2047)",
    "choose(52, 5)",
    "1 if mod(17, 2) == 1 else 0",
    "sum(k^2 for k in range(1, 101) if mod(k, 2) == 1)",
)

TOOL = {
    "type": "function",
    "function": {
        "name": "math_engine",
        "description": (
            "Examples:\n" + "\n".join(EXAMPLES) + "\n\n"
            "Evaluate one exact math expression or short program (not full Python or LaTeX). "
            "Accepts textbook notation (2x, x^2, x**2, 1 < x <= 4, factor(n) for prime factors or factor(poly) for polynomials), "
            "2+ equation linear systems (solve([eq1, eq2, ...])), gcd/lcm, "
            "integrals (integrate(expr, var, a, b), integral(expr, var, a, b), integral(f, a, b), integrate(expr, var)), "
            "substitution (f.subs(x, val) or f.subs(x, v1, y, v2)), "
            "strict DSL (P(\"...\"), keep(\"a\", v1, \"b\", v2), keep(\"v\", val, \"decimal\")), "
            "multiline bindings (name = expr or let name = expr, bound once; answer on the last line), "
            "required-else conditionals (a if c else b, if c { a } else { b }, or if(c, a, b)), and single-clause bounded comprehensions "
            "([e for k in range(a, b) if pred] or sum(...); range excludes b). "
            "Disallowed: for/while statements, mutation (+=), def/lambda, import/class, // (use floor(a/b)), and unary log(x) (use ln(x) or log(x, 10)). "
            "Numbers and decimals are exact rationals (no binary floats); use round(expr, digits) or keep(\"v\", round(expr, digits), \"decimal\") for decimal estimates. "
            "Angles: plain numeric trig (sin(30)) uses degrees; symbolic trig (sin(x), sin(P(\"x\"))) and PI multiples use radians; degrees(30) and inDegrees(...) convert explicitly. "
            "Caps: 8,192 bytes, 1,024 tokens, depth 32, 1,024 lowered AST nodes, 50,000 evaluation steps (reduce with sigma(...) or solve(...)), choose(n, k) with n <= 500, and values/powers up to 33,220 bits (10,000 digits). "
            "Rewritten calls echo `interpreted:`, domain/branch/free-parameter notes appear in `(where ...)`, trig calls include `(angles: ...)`, and refusals include a runnable repair hint."
        ),
        "parameters": {"type": "object", "properties": {"expr": {"type": "string"}}, "required": ["expr"]},
    },
}

SYSTEM = ("Solve the math problem. Work carefully, then write the final answer on its own line "
          "as: FINAL: <answer>. Use the exact form asked for (integer, fraction like 3/4, or expression).")


def api_key() -> str:
    """The OpenRouter key, from the Pi auth file, else the environment. It is never written anywhere."""
    if os.path.exists(AUTH):
        key = json.loads(Path(AUTH).read_text()).get("openrouter", {}).get("key")
        if key:
            return key
    return os.environ.get("OPENROUTER_API_KEY", "")


def run_engine(expr: str) -> str:
    try:
        done = subprocess.run(["node", "src/math_engine.mjs", "try", expr], cwd=ROOT,
                              capture_output=True, text=True, timeout=30)
        text = (done.stdout or done.stderr).strip()
        if len(text) > 2000:
            return (
                text[:1800]
                + f"\n... [truncated: {len(text)} chars total; incomplete output — "
                "use round(expr, digits) or select an item]"
            )
        return text
    except Exception as e:
        return f"tool error: {e}"


def chat(body: dict, key: str) -> dict:
    request = urllib.request.Request(URL, data=json.dumps(body).encode(),
                                     headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"})
    for attempt in range(5):
        try:
            with urllib.request.urlopen(request, timeout=600) as r:
                response = json.load(r)
            if response.get("choices") and response["choices"][0].get("finish_reason") != "error":
                return response
            error = RuntimeError(f"no choices: {json.dumps(response.get('error'))[:200]}")
        except urllib.error.HTTPError as e:
            if e.code not in (408, 429, 500, 502, 503, 504, 524):
                raise
            error = e
        except (OSError, json.JSONDecodeError) as e:
            error = e
        time.sleep(3 * 2 ** attempt)
    raise error


def ask(opts, problem: str, use_tool: bool, key: str) -> dict:
    messages = [{"role": "system", "content": SYSTEM}, {"role": "user", "content": problem}]
    tool_calls, usage = [], {"prompt": 0, "completion": 0, "cost": 0.0}

    def send(closed: bool) -> tuple[dict, str]:
        body = {"model": MODEL, "messages": messages, "max_tokens": opts.max_tokens, "temperature": 0,
                "usage": {"include": True}, "provider": PROVIDER}
        if opts.reasoning == "off":
            body["reasoning"] = {"enabled": False}
        elif opts.reasoning in ("", "on"):
            body["reasoning"] = {"enabled": True}
        elif opts.reasoning:
            body["reasoning"] = {"effort": opts.reasoning}
        if use_tool:
            body["tools"] = [TOOL]
            body["tool_choice"] = "none" if closed else "auto"
        response = chat(body, key)
        u = response.get("usage") or {}
        usage["prompt"] += u.get("prompt_tokens", 0)
        usage["completion"] += u.get("completion_tokens", 0)
        usage["cost"] += u.get("cost") or 0.0
        choice = response["choices"][0]
        return choice["message"], choice.get("finish_reason")

    for turn in range(MAX_TURNS):
        closed = turn == MAX_TURNS - 1
        if use_tool and closed:
            messages.append({"role": "user", "content": CLOSE})
        msg, finish = send(closed)
        calls = msg.get("tool_calls") or []
        if not (calls and use_tool and not closed):
            break
        messages.append(msg)
        for c in calls:
            try:
                expr = str(json.loads(c["function"]["arguments"]).get("expr", ""))
            except (ValueError, AttributeError):
                expr = ""
            out = run_engine(expr)
            tool_calls.append({"expr": expr[:500], "out": out[:300]})
            messages.append({"role": "tool", "tool_call_id": c["id"], "content": out})
    followup = not final_line(msg.get("content") or "") and finish != "length"
    if followup:
        assistant = {"role": "assistant", "content": msg.get("content") or "(no answer)"}
        if msg.get("reasoning_details") is not None:
            assistant["reasoning_details"] = msg["reasoning_details"]
        messages.append(assistant)
        messages.append({"role": "user", "content": CLOSE})
        msg, finish = send(True)
    return {"text": msg.get("content") or "", "finish": finish, "turns": turn + 1 + followup, "followup": followup,
            "tool_calls": tool_calls, "usage": usage}


def final_line(text: str) -> str:
    label = r"FINAL(?:\s+ANSWER)?\s*:\**\s*"
    found = re.findall(label + r"(.+)", text or "", re.I)
    if found:
        return re.sub(rf"^(?:\**{label})+", "", found[-1].strip(), flags=re.I)
    boxed = re.findall(r"\\boxed\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}", text or "")
    return boxed[-1].strip() if boxed else ""


def exact_value(line: str) -> Fraction | None:
    """A final line as one rational number, or None. Nothing is evaluated beyond a number or one fraction."""
    s = re.sub(r"</?answer>", "", line).strip().strip("*`").strip().rstrip(".").strip()
    # An equation chain that ends in its boxed result, as `m + n = 186 + 13 = \\boxed{199}`.
    chain = re.search(r"=\s*\\boxed\{([^{}]*)\}\s*\$?$", s)
    if chain:
        s = chain.group(1)
    s = s.replace("\\(", "").replace("\\)", "").replace("\\[", "").replace("\\]", "").strip("$ ")
    boxed = re.fullmatch(r"\\boxed\{(.*)\}", s)
    if boxed:
        s = boxed.group(1)
    s = re.sub(r"\\[dt]?frac\{\s*(-?[\d,{}]+)\s*\}\{\s*(-?[\d,{}]+)\s*\}", r"\1/\2", s)
    s = s.replace("{,}", "").replace("\\,", "").replace("\\!", "").replace("\\$", "").replace("−", "-")
    s = re.sub(r"(?<=\d),(?=\d{3}(?!\d))", "", s)
    s = re.sub(r"^\s*(?:x\s*\+\s*y\s*\+\s*z|[a-zA-Z])\s*=", "", s)
    s = s.replace("$", "").replace(" ", "")
    # A runaway run of digits is no answer: every answer in these sets is far shorter than this.
    if len(s) > 200 or not re.fullmatch(r"-?(?:\d+(?:\.\d+)?)(?:/-?\d+)?", s):
        return None
    top, _, bottom = s.partition("/")
    if bottom and not int(bottom):
        return None
    return Fraction(top) / int(bottom or 1)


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


def load_rows(opts) -> list[dict]:
    if opts.set == "exact":
        return [{"id": i["id"], "group": i["family"], "question": i["question"], "answer": i["answer"]}
                for i in json.loads(EXACT.read_text(encoding="utf-8"))["items"]]
    if opts.set == "aime":
        import pyarrow.parquet as parquet
        cache = Path(opts.cache).expanduser()
        cache.mkdir(parents=True, exist_ok=True)
        rows = []
        for name, (repo, revision, digest) in AIME.items():
            path = cache / f"{name}-{revision[:12]}.parquet"
            if not path.exists():
                url = f"https://huggingface.co/datasets/{repo}/resolve/{revision}/data/train-00000-of-00001.parquet"
                with urllib.request.urlopen(url, timeout=120) as r:
                    path.write_bytes(r.read())
            if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
                raise SystemExit(f"{path} does not match its pinned sha256")
            rows += [{"id": f"{name}-{r['problem_idx']}", "group": name, "question": r["problem"],
                      "answer": str(r["answer"])} for r in parquet.read_table(path).to_pylist()]
        return rows
    rows = [r for r in json.load(open(opts.rows)) if r["answer_type"] in ELIGIBLE and r["answer"]
            and r.get("question_text") and (opts.level == 0 or r.get("level") == opts.level)]
    rng = random.Random(42)
    by_type = {}
    for r in rows:
        by_type.setdefault(r["answer_type"], []).append(r)
    chosen, types, i = [], sorted(by_type), 0
    while len(chosen) < opts.n:
        pool = by_type[types[i % len(types)]]
        if pool:
            chosen.append(pool.pop(rng.randrange(len(pool))))
        i += 1
    return [{"id": r["question_id"], "group": r["answer_type"], "question": r["question_text"],
             "answer": str(r["answer"])} for r in chosen]


def grade(set_name: str, row: dict, text: str) -> bool:
    if set_name == "taleem":
        return grade_answer(row["group"], row["answer"], text)
    value = exact_value(final_line(text))
    return value is not None and value == Fraction(row["answer"])


def wilson(correct: int, total: int) -> list[float]:
    """95% Wilson interval for a proportion."""
    z, p = 1.96, correct / total
    middle, half = p + z * z / (2 * total), z * math.sqrt(p * (1 - p) / total + z * z / (4 * total * total))
    return [round((middle - half) / (1 + z * z / total), 3), round((middle + half) / (1 + z * z / total), 3)]


def mcnemar(only_plain: int, only_tool: int) -> float:
    """Exact two-sided McNemar p: how often a fair coin splits the problems the arms disagree on this unevenly."""
    n = only_plain + only_tool
    if not n:
        return 1.0
    return round(min(1.0, 2 * sum(math.comb(n, i) for i in range(min(only_plain, only_tool) + 1)) / 2 ** n), 6)


def summarize(results: list[dict]) -> dict:
    out = {"n": len({r["id"] for r in results}), "arms": {}}
    for arm in ARMS:
        rows = [r for r in results if r["arm"] == arm]
        correct = sum(r["correct"] for r in rows)
        calls = [c for r in rows for c in r["tool_calls"]]
        out["arms"][arm] = {
            "correct": correct,
            "total": len(rows),
            "accuracy": round(correct / len(rows), 3),
            "ci95": wilson(correct, len(rows)),
            "no_final_answer": sum(not r["final"] for r in rows),
            "cut_off_by_length": sum(r["finish"] == "length" for r in rows),
            "asked_again": sum(r["followup"] for r in rows),
            "problems_using_tool": sum(bool(r["tool_calls"]) for r in rows),
            "tool_calls": len(calls),
            "refused_calls": sum(c["out"].startswith(("refused:", "tool error:")) for c in calls),
            "prompt_tokens": sum(r["usage"]["prompt"] for r in rows),
            "completion_tokens": sum(r["usage"]["completion"] for r in rows),
            "cost_usd": round(sum(r["usage"]["cost"] for r in rows), 4),
        }
    right = {(r["id"], r["arm"]): r["correct"] for r in results}
    ids = sorted({r["id"] for r in results})
    only_plain = sum(right[i, "plain"] and not right[i, "tool"] for i in ids)
    only_tool = sum(right[i, "tool"] and not right[i, "plain"] for i in ids)
    out["paired"] = {"only_plain_right": only_plain, "only_tool_right": only_tool,
                     "mcnemar_p": mcnemar(only_plain, only_tool)}
    out["by_group"] = {}
    for r in results:
        entry = out["by_group"].setdefault(r["group"], {arm: [0, 0] for arm in ARMS})[r["arm"]]
        entry[0] += int(r["correct"])
        entry[1] += 1
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--set", choices=("exact", "aime", "taleem"), default="exact")
    ap.add_argument("--reasoning", choices=("on", "off", "low", "medium", "high"), default="on",
                    help="reasoning setting sent to the model; on enables reasoning by default")
    ap.add_argument("--max-tokens", type=int, default=32000)
    ap.add_argument("--workers", type=int, default=12)
    ap.add_argument("--limit", type=int, default=0, help="only the first N problems, to try a run")
    ap.add_argument("--rows", default="/tmp/k12_test_rows.json")
    ap.add_argument("--n", type=int, default=40)
    ap.add_argument("--level", type=int, default=0)
    ap.add_argument("--cache", default="~/.cache/teacher-kit-evals")
    ap.add_argument("--log", help="resume file, one finished request to a line (default: <out>.log.jsonl)")
    ap.add_argument("--out", required=True)
    opts = ap.parse_args()
    key = api_key()
    rows = load_rows(opts)
    rows = rows[:opts.limit] if opts.limit else rows

    log = Path(opts.log or opts.out + ".log.jsonl")
    done = {}
    settings = [opts.set, MODEL, opts.reasoning, opts.max_tokens]
    if log.exists():
        for line in log.read_text().splitlines():
            entry = json.loads(line)
            if entry["settings"] == settings:
                done[entry["id"], entry["arm"]] = entry
    lock = threading.Lock()

    def run(row, arm):
        entry = {"settings": settings, "id": row["id"], "arm": arm,
                 **ask(opts, row["question"], arm == "tool", key)}
        with lock, log.open("a") as f:
            f.write(json.dumps(entry) + "\n")
        return entry

    jobs = [(row, arm) for row in rows for arm in ARMS if (row["id"], arm) not in done]
    failed = 0
    with ThreadPoolExecutor(max_workers=opts.workers) as ex:
        futures = [ex.submit(run, *job) for job in jobs]
        for i, future in enumerate(as_completed(futures), 1):
            try:
                entry = future.result()
                done[entry["id"], entry["arm"]] = entry
            except Exception as e:
                failed += 1
                print(f"request failed: {type(e).__name__}: {e}", file=sys.stderr)
            if i % 20 == 0:
                print(f"{i}/{len(jobs)}", file=sys.stderr, flush=True)
    if failed:
        raise SystemExit(f"{failed} requests failed; rerun the same command to fill them in")

    results = []
    for row in rows:
        for arm in ARMS:
            entry = done[row["id"], arm]
            # No problem text and no worked solution: AIME's licence, and the files stay small.
            results.append({"id": row["id"], "group": row["group"], "arm": arm, "answer": row["answer"],
                            "final": final_line(entry["text"])[:300], "correct": grade(opts.set, row, entry["text"]),
                            "finish": entry["finish"], "turns": entry["turns"], "followup": entry["followup"],
                            "tool_calls": entry["tool_calls"], "usage": entry["usage"]})
    summary = {"set": opts.set, "model": MODEL, "provider": "primeintellect/flex",
               "reasoning": opts.reasoning, "max_tokens": opts.max_tokens, **summarize(results)}
    Path(opts.out).write_text(json.dumps({"summary": summary, "results": results}, indent=1) + "\n")
    print(json.dumps(summary, indent=1))


if __name__ == "__main__":
    main()
