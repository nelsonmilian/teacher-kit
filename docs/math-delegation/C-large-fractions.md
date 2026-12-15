# C · Exercise every shape with large exact fractions

In the current Teacher Kit checkout follow `AGENTS.md`. Add only `tests/test_linear_large_fractions.py`. Use Python `fractions.Fraction` and a single Node subprocess with a JSON array on stdin. In Node call `loadKitWasm` from `./src/kit_check.mjs`, `kit.solveLinear(statement)` and `kit.verifyLinear(statement,d)`. The existing grid in `tools/standard_audit/audit.py` shows the forms. Leave its inputs and all existing counts intact.

Set `M = 2**127 - 1`. Test both `p = (M-1)/M` and `p = -(M-1)/M`. Use `q = (M-2)/(M-1)` and `r = -M/(M-2)`. Construct these values as fractions of integers. Parenthesize each fraction, use explicit multiplication, and preserve grouping. Construct the expected results from the formulas below, independently of the solver.

| Expression | Relation on the left | Bound | Reverses order on isolation |
|---|---|---|---|
| `px+q`, `px-q` | `= r` | `(r-q)/p`, `(r+q)/p` | — |
| `p(x+q)`, `p(x-q)` | `= r` | `r/p-q`, `r/p+q` | — |
| `px`, `x/p` | compare with q | `q/p`, `q*p` | if p is negative |
| `x+p`, `x-p`, `p+x` | compare with q | `q-p`, `q+p`, `q-p` | never |
| `p-x` | compare with q | `p-q` | always |

Use `<`, `<=`, `>`, `>=`. Also put the variable expression on the right, keeping the written comparator unchanged. In this placement reverse the comparison once more when calculating the expected isolated answer. Verify the exact rational answer, sign, ray direction and inclusion, original input and successful replay. For equations require no ray. This is a solver test. Do not request a graph lesson.

Assert 112 distinct statements, 16 equations, 96 inequalities, 56 shape/sign/side combinations each with both signs of p. No skipped or truncated results. Run `uv run --frozen python -m pytest -q tests/test_linear_large_fractions.py` and `python3 tools/check.py`. Return counts and the smallest failing input in at most 100 words. Leave any counterexample visible. No production edits, claim changes or commits.
