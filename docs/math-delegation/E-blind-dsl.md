# Solve the 56 algebra tasks in the Teacher Kit DSL

Use this page alone. Use no tools, files, answer keys or external sources. Produce exactly 56 JSON Lines records, in the order below, without Markdown fences, solutions in prose or a heading.

Each line must be a JSON object with exactly two string fields, `id` (copy one line from the list exactly) and `dsl` (a **single** Teacher Kit expression). Escape quotation marks inside a JSON string. Treat each ID as a symbolic problem. Write one reusable program that solves the original relation for x for every allowed substitution. Preserve its sides, grouping and order sign.

- The parameters are exact rational numbers `given.p`, `given.q` and, for equations, `given.r`. Here p is nonzero and may be negative. The other parameters may be zero.
- Write the unknown as `P("x")`. Use `+`, `-`, `*`, `/` and parentheses. Juxtaposition in an ID means multiplication.
- Use `Equation(left, right).solvedFor("x")` or `Inequality(left, "sign", right).solvedFor("x")`. Replace left and right with expressions. Replace sign with the written comparator.
- Use the DSL only. No assignments, sample numbers or hard-coded solution keys.

```text
px+q = r
r = px+q
px-q = r
r = px-q
p(x+q) = r
r = p(x+q)
p(x-q) = r
r = p(x-q)
px < q
q < px
px > q
q > px
px <= q
q <= px
px >= q
q >= px
x/p < q
q < x/p
x/p > q
q > x/p
x/p <= q
q <= x/p
x/p >= q
q >= x/p
x+p < q
q < x+p
x+p > q
q > x+p
x+p <= q
q <= x+p
x+p >= q
q >= x+p
x-p < q
q < x-p
x-p > q
q > x-p
x-p <= q
q <= x-p
x-p >= q
q >= x-p
p+x < q
q < p+x
p+x > q
q > p+x
p+x <= q
q <= p+x
p+x >= q
q >= p+x
p-x < q
q < p-x
p-x > q
q > p-x
p-x <= q
q <= p-x
p-x >= q
q >= p-x
```
