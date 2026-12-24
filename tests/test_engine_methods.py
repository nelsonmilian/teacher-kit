"""Engine control tests ported from the removed verification matrix operations/*.tsv files.

Covers the eight Rust DSL methods that had no other test caller:
.iff, .implies, .nand, .nor, .named, .outside, .le, and .cmp.
"""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# Ported verbatim from tests/operations/*.tsv (backup: teacher-kit-removed-matrix-2026-12-23):
# (code, method, prompt, answer, reject, dsl, show_as)
CASES = (
    ("Logic.iff", ".iff", "Give the truth values of p IFF q for rows TT, TF, FT, FF in order.",
     "T, F, F, T", "T, T, F, T", 'Logic("p").iff("q").table()', "text"),
    ("Logic.implies", ".implies", "Give the truth values of p IMPLIES q for rows TT, TF, FT, FF in order.",
     "T, F, T, T", "T, F, F, T", 'Logic("p").implies("q").table()', "text"),
    ("Logic.nand", ".nand", "Give the truth values of p NAND q for rows TT, TF, FT, FF in order.",
     "F, T, T, T", "T, F, T, F", 'Logic("p").nand("q").table()', "text"),
    ("Logic.nor", ".nor", "Give the truth values of p NOR q for rows TT, TF, FT, FF in order.",
     "F, F, F, T", "T, T, F, F", 'Logic("p").nor("q").table()', "text"),
    ("Election.named", ".named",
     "Ballots rank candidates best to worst with 12 ABC, 8 BCA and 5 CAB. Which candidate label is recorded as “ B ” after trimming spaces?",
     "B", "A", 'Election(["12 ABC","8 BCA","5 CAB"]).named(" B ")', "text"),
    ("normal.outside", ".outside",
     "A normal score has mean 50 and standard deviation 5. Find the probability outside 45 to 60 to the nearest 0.0001.",
     "0.1814", "0.8186", "rounded(normal(50,5).outside(45,60),0.0001)", "decimal"),
    ("F.cmp", ".cmp", "Does a yearly factor of 0.92 mean growth or decay?",
     "decay", "growth", 'if F("0.92").cmp(1) < 0 { "decay" } else { "growth" }', "text"),
    ("F.le", ".le", "Is 8/15 at most 16/30?",
     "yes", "no", 'if F(8,15).le(F(16,30)) { "yes" } else { "no" }', "text"),
    ("root.cmp", ".cmp", "Compare √11 with 10/3. Use −1, 0 or 1 for less, equal or greater.",
     "-1", "1", "root(11).cmp(F(10,3))", ""),
    ("root.le", ".le", "Is √5 at most 2.23?",
     "no", "yes", 'if root(5).le(F("2.23")) { "yes" } else { "no" }', "text"),
    ("Amount.cmp", ".cmp", "Compare 45 cm with 5 m, giving −1, 0 or 1 for less, equal or greater.",
     "-1", "1", 'Amount(45,"cm").cmp(Amount(5,"m"))', ""),
)

EXPECTED_METHODS = {".iff", ".implies", ".nand", ".nor", ".named", ".outside", ".le", ".cmp"}


def test_ported_matrix_control_methods_accept_right_and_refuse_wrong():
    assert len(CASES) == 11
    assert {row[1] for row in CASES} == EXPECTED_METHODS

    payload = [
        {"code": code, "prompt": prompt, "answer": answer, "reject": reject, "dsl": dsl, "show": show}
        for code, _method, prompt, answer, reject, dsl, show in CASES
    ]
    script = """
import {readFileSync} from "node:fs";
import {loadMathEngineWasm, reportToKitResults} from "./src/math_engine.mjs";
const wasm = await loadMathEngineWasm();
const cases = JSON.parse(readFileSync(0, "utf8"));
function check(c, answer) {
  const item = {id: "verify", form: "direct", text: {en: c.prompt}, answer, check: c.dsl};
  if (c.show) item.show_as = c.show;
  const pack = {checker: "dsl", langs: ["en"], problem: [item]};
  const results = reportToKitResults(wasm.checkPackJson(pack));
  if (results.length !== 1 || results[0].id !== "verify") {
    throw new Error(results.flatMap(r => r.notes || []).join(" ") || "No individual result");
  }
  return results[0];
}
const out = cases.map(c => {
  const right = check(c, c.answer);
  const wrong = check(c, c.reject);
  return {
    code: c.code,
    ok: right.ok === true,
    doubts: right.doubts || [],
    notes: right.notes || [],
    wrongRejected: wrong.ok === false,
  };
});
process.stdout.write(JSON.stringify(out));
"""
    done = subprocess.run(
        ["node", "--input-type=module", "-e", script],
        input=json.dumps(payload),
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    assert done.returncode == 0, done.stderr
    results = json.loads(done.stdout)
    assert len(results) == len(CASES)
    for row in results:
        assert row["ok"] is True, row
        assert row["doubts"] == [], row
        assert row["notes"] == [], row
        assert row["wrongRejected"] is True, row
