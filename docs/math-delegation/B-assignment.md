# B · Test what the student may rewrite

Work in the current Teacher Kit checkout. Follow `AGENTS.md`. Create only `web/test/linear_assignment.test.mjs`. Read the imports and the `lesson` and `exercise` helpers in `web/test/linear_lesson.test.mjs`. Use the same Wasm → pack → `reportToKitResults` → JSON round trip → `Core.gradeTyped` path. Do not modify the shared grader.

Generate three bilingual `prompt:"tickets"` problems.

| ID | Original | Required story | Default moves |
|---|---|---|---|
| A | `3(x+2)=24` | $2 per ticket | divide, subtract |
| B | `3x+6=24` | one $6 fee per order | subtract, divide |
| C | `2x+12=24` | one $12 fee per order | subtract, divide |

Check all of the following.

1. All keys are `x = 6`. Verify the dollar amount and per-ticket versus order wording in English and Spanish using short phrases. Check the move order.
2. Cross all three original statements with all three **full derivations** using `kit.verifyLinear(statement, derivation)`. Only the three original pairings should pass. A full derivation carries the assigned input.
3. Cross the three assignments with the three **student models** using answer `x=6` and `meaning:"price"`. A and B accept each other. C only accepts C. Require five `right` grades and four `model` grades. For each assignment check that `x=6` as the model fails and the wrong meaning fails even with a correct model.
4. Swap the English text fields of A and B in separate copies of their materialized packs. The author check must reject each change. Preserve the original fixtures.

Run `node --test web/test/linear_assignment.test.mjs` and `python3 tools/check.py`. Return the path, two pass counts and the first unexpected pairing in at most 100 words. If behavior differs, keep the expected policy and report the mismatch. No production edits, claim changes or commits.
