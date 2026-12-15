# A · Add regression tests for solver and graph limits

Work in the current Teacher Kit checkout. Follow `AGENTS.md`. Create only `web/test/linear_limits.test.mjs`. Use Node’s test runner and strict assertions. See the imports and `kit.linearLesson` examples in `web/test/linear_lesson.test.mjs`. Keep all arithmetic exact. No production edits or changed limits.

**Numeric limit.** Use JavaScript BigInt. For `b` in `127n, 128n` set `m = (1n << b) - 1n`, `y = m - 1n` and `z = m - 2n`. Substitute decimal digits into `(1/m)*x-(z/y)=(y/z)`. Test both placements by swapping the two sides of the equality. Each statement has 209 bytes.

- Compute the independent expected bound as `m*(y*y+z*z)/(y*z)`. Build a rational string from that numerator and denominator. Never use integer division to compute the answer.
- At 127 bits the numerator has 382 bits. Require `kit.solveLinear` to return the exact isolated answer, and `kit.verifyLinear(original, derivation)` to accept it.
- At 128 bits the numerator has 385 bits. Require `ok === false`, `status === "limit"` and no derivation. This is a resource refusal for valid math.

**Graph limit.** For `x+1>R` all five direct solves must return the exact right-open ray. Check `kit.linearLesson(statement, {graph:true})` separately.

| R | Endpoint | Expected graph |
|---|---|---|
| 10001 | 10000 | pass |
| 10001.5 | 20001/2 | pass |
| 10002 | 10001 | refuse |
| −9999 | −10000 | pass |
| −9999.5 | −20001/2 | refuse |

Use ASCII minus in the inputs. Check the exact key shade and that its line contains the endpoint on success. Require a graph-specific error and no lesson on refusal. The limit applies to the floor of the endpoint.

Run `node --test web/test/linear_limits.test.mjs` and `python3 tools/check.py`. Return the path, counts and first mismatch in at most 100 words. If behavior differs, preserve the original expectation and report the example. Do not edit claims or commit.
