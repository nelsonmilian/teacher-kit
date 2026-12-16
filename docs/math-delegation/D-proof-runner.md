# D · Make the existing Lean prototype reproducible from source

> This is the archived 14-result assignment. For current work use the [19-result runner](../../tools/standard_audit/coverage/README.md) and [shared Mathlib environment](../../tools/standard_audit/README.md#prepare-mathlib-once).

Use an implementation model comfortable with Python. Follow `AGENTS.md` in the current Teacher Kit checkout. Work only under `tools/standard_audit/coverage/` and in `tests/test_ma7_coverage_runner.py`. Leave the production engine and `tools/check.py` unchanged.

**Inputs.** Use the verified prototype from `dist/ma7-coverage/` or the matching `ma7-coverage.zip` supplied with this task. Check `SHA256SUMS` from the extracted directory and compare `Linear.lean` byte for byte with `tools/standard_audit/Linear.lean`. Stop on missing inputs, mismatches or absent Lean 4.26.0. Report the specific prerequisite. Never recreate a missing proof from memory.

1. Copy `Families.lean`, `Verified.lean`, `Grid.lean`, `Compare.lean`, `Replay.lean` and `compare.mjs` byte for byte. Keep the original `Linear.lean` in the parent directory as the single source. Do not copy generated outputs.
2. Adapt the supplied `verify.py` into `tools/standard_audit/coverage/verify.py`. Resolve the checkout from the script location. Load `Linear.lean` from its parent directory. Preserve the temporary build, exact theorem inventory, axiom whitelist, version check, independently generated inputs, both replays, negative controls and binary hash. Make the default command run **all** checks without reading `dist`. A proof-only run, if retained, must require an explicit flag.
3. Give the directory a short README with the exact command, assumptions and proof limits. Add offline Python tests that the command fails on a missing theorem, an extra axiom, an incomplete replay and a nonzero subprocess exit. Use synthetic subprocess output in these tests so the default repository suite never requires Lean.
4. Run `python3 tools/standard_audit/coverage/verify.py` with Lean 4.26.0 and `python3 tools/check.py`. Expect 14 audited theorems, 9,720 statements, 9,648 accepted Rust traces without fallback, 72 refused undefined inputs and 10 rejected bad proposals. Confirm all six copied files remain byte-identical. Validate results from new execution, never by copying the supplied log.

Report the changed paths, counts, Wasm hash and first discrepancy in at most 120 words. Escalate any proposed theorem change. No weakening checks, new proof claims, dependency installs or commits.
