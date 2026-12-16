# Checked Grade 8 algebra lessons

Teacher Kit can generate and check lessons for each of the three benchmarks under Florida MA.8.AR.2 within the boundaries below. The student can work in English or Spanish. The same Rust engine powers the CLI, student page and teacher key.

[Try a problem](../dist/standard-audit/solve.html) · [Student practice](../dist/standard-audit/grade-eight/practice.html) · [Teacher key](../dist/standard-audit/grade-eight/teacher.html#key) · [Print worksheet](../dist/standard-audit/grade-eight/worksheet.html) · [Pack source](../tests/fixtures/ma8_ar2.toml)

Run these from the repository root. The [reproduction guide](../tools/standard_audit/README.md) explains how to rebuild the local pages.

```sh
node src/kit_check.mjs teach '3x+2=5x+6'
node src/kit_check.mjs teach '2(x+1)=2x+3'
node src/kit_check.mjs teach '1/2>=-2/3(x-1)' '{"graph":true}'
node src/kit_check.mjs teach 'x^2=12'
node src/kit_check.mjs teach '-16=t^3' '{"lang":"es"}'
```

## What the student needs to do

[Florida B.E.S.T., printed pages 89–90](https://cpalmsmediaprod.blob.core.windows.net/uploads/docs/standards/best/ma/mathbeststandardsfinal.pdf#page=94) specifies the three tasks. Keep the wording of the assigned problem separate from the proposed solution. Use `checker = "dsl"`. Supply one `math` table per problem and let the engine generate the answer, checks, hints and solution.

| Benchmark | Example `math` field | What makes the result complete |
|---|---|---|
| MA.8.AR.2.1 | `math = { operation = "isolate", statement = "3x+2=5x+6" }` | Subtract `5x`, subtract 2 and divide by −2 to get `x = −2`. If the variable cancels, show a numerical equality and explain why it means all or no solutions. |
| MA.8.AR.2.2 | `math = { operation = "isolate", statement = "1/2>=-2/3(x-1)", graph = true }` | Exchanging sides and dividing by a negative each reverse the comparison. The result is `x ≥ 1/4` and a closed point at 1/4 shaded to the right. Both representations are required. |
| MA.8.AR.2.3 | `math = { operation = "power_roots", statement = "x^2=225" }` | Give both −15 and 15. A zero target has one root. A cube has one real root, including for negative targets. Require exact values and reject duplicate answers. |

The root clarification emphasizes perfect squares through 225 and perfect cubes from −125 through 125. The solver also handles nonperfect targets exactly. For example, `x²=12` gives `|x|=√12`. Since `12=2²·3`, the distance from zero is `2√3`. Both signs work. The check substitutes each exact value back into the original relation.

## What the model can propose

For a calculation alone, write `isolate("3x+2=5x+6")` or `power_roots("t^3=-125")`. For instruction, preserve the original assignment. A model can propose a different linear route, such as subtracting `3x` first. This command checks the proposal before generating the lesson.

```sh
node src/kit_check.mjs teach '3x+2=5x+6' '{"steps":[{"rule":"subtract_term","operand":"3","after":["2","=","2x+6"]},{"rule":"swap","operand":null,"after":["2x+6","=","2"]},{"rule":"subtract","operand":"6","after":["2x","=","-4"]},{"rule":"divide","operand":"2","after":["x","=","-2"]}]}'
```

Give `after` as three strings. The full JSON certificate uses `operand: null` for `swap` and `simplify`. Omit that field in TOML. Use `subtract_term` with just the coefficient of the variable term. The kit checks the action on both sides. A proposal ending in the right answer with an unjustified intermediate line fails. Power lessons use fixed checked solution steps.

## Replay a saved answer

The solver downloads the actual typed answer. To check it independently, keep the assignment in a separate argument. The first command needs just Node. The second uses the [shared Lean and Mathlib environment](../tools/standard_audit/README.md#prepare-mathlib-once).

```sh
node src/kit_check.mjs roots 'x^2=12' | node src/kit_check.mjs verify-roots 'x^2=12'
node src/kit_check.mjs roots 'x^2=12' | python3 tools/standard_audit/prove.py --statement 'x^2=12' --stdin
```

For a downloaded file, use `python3 tools/standard_audit/prove.py --statement 'x^2=12' --stdin < roots.json`. Enter the original spelling. The verifier recomputes the complete response. A changed variable, omitted sign or substituted problem fails. The student grader separately accepts equivalent exact notation.

The [independent checker](../tools/standard_audit/Powers.lean) reads `x ^ 2 = 12 | -2 3 | 2 3`. Each pair gives a signed coefficient and a radicand, here −2√3 and 2√3. A radicand of 1 encodes an integer. Lean proves that membership in an accepted answer is equivalent to satisfying the equation for every value of the variable in a linearly ordered field. Mathlib’s `sq_eq_sq₀` gives uniqueness on nonnegative inputs. `Odd.pow_inj` gives cube uniqueness for either sign. The two terms of a positive square answer are distinct. Over the reals, `real_value` identifies each signed radical with the coefficient times the root from `NNReal.powOrderIso`. `real_exact_set` proves that the resulting list contains exactly the solutions. The JSON reader, exporter and prose remain outside that theorem.

## Evidence and boundaries

The [shared proof map](math-capabilities.md) links the first two benchmarks to the same linear solver as Grade 7. The [linear](../tools/standard_audit/rust_proof/AllAssigned.lean) and [power](../tools/standard_audit/rust_proof/AllRead.lean) results classify every byte slice passed to the specialized Rust readers. Bounds on the size of displayed results and on intermediate calculations are separate.

- **Linear equations.** The [two-sided proof](../tools/standard_audit/rust_proof/Taught.lean) covers the compact encoding of `ax+b=cx+d`, including equal slopes, with reduced components up to 95 bits. The typed reasoning also works after normalization of more general affine equations. The wider parser handles decimals, repeated variables and longer expressions in tests. Those inputs lack the same byte-level proof. Lessons for this benchmark use symbolic prompts.
- **Inequalities.** The [compact proof](../tools/standard_audit/rust_proof/Classroom.lean) covers each of `px±q` and `p(x±q)` with nonzero scale, four comparators, either placement and reduced rational components up to 127 bits. The ray denotes exactly the real solutions. Actual number-line display requires the floor of the endpoint between −10,000 and 10,000. Use symbols or `prompt = "words"`.
- **Powers.** [PowerInput.lean](../tools/standard_audit/rust_proof/PowerInput.lean) starts with either order of the compact ASCII equation. The variable is one Latin letter. Whole-number square targets and signed integer cube targets have magnitude at most 4,294,967,295. [PowerReal.lean](../tools/standard_audit/rust_proof/PowerReal.lean) proves all and only the real roots. Formatting, simplifying radicals, the wider spellings, and grading remain tested separately.
- **Lesson audit.** [grade_eight.py](../tools/standard_audit/grade_eight.py) checks 686 equations (547 with one solution, 47 all-real and 92 empty) and 1,728 inequalities. Every linear trace is replayed in Lean. [The power test](../tools/standard_audit/roots.mjs) exercises 477 targets in both orders, including 54 cases with integer results and 900 with radicals. It checks an independent polynomial route, the serialized lesson and the student grader. Python reconstructs each exact set by integer factorization. Lean replays all 954 root sets, checks nine named results and rejects 16 corruptions. These counts include multiple spellings of equivalent questions.

Run `python3 tools/standard_audit/grade_eight.py` with `KIT_MATHLIB` set to save the classroom evidence. The [Rust translation proof](../tools/standard_audit/rust_proof/README.md) uses the same Mathlib root operation. Neither result certifies arbitrary prose, every classroom notation, or a student's written justification.
