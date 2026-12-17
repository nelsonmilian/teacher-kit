# K–8 worksheet pack review

The 100 K–8 rows with an empty review column in [the routes](../../tools/standard_audit/capability_routes.tsv) make up the calculation pool. The dash is a planning tag. Some of these benchmarks still require a physical action, a spoken answer or a drawing. [Florida’s July 2025 edition](https://cpalmsmediaprod.blob.core.windows.net/uploads/docs/standards/best/ma/mathbeststandardsfinal.pdf) determines the actions.

[The pack inventory](../../tests/test_example_contract.py) records the capabilities that the [shipped checker actually exercised](../../tools/standard_audit/README.md#bind-a-benchmark-through-a-worksheet-pack). [The reviews](../../tools/standard_audit/reviewed.py) map problems to required actions and state the limits of each link. Two of the five lesson-linked benchmarks are in this pool, MA.8.AR.2.1 and MA.8.AR.2.3.

| Band | In pool | Packs | Generated lessons | Unlinked | Pack problems |
|---|---:|---:|---:|---:|---:|
| K–2 | 37 | 33 | 0 | 4 | 132 |
| 3–5 | 31 | 28 | 0 | 3 | 115 |
| 6–8 | 32 | 26 | 2 | 4 | 116 |
| **Total** | **100** | **87** | **2** | **11** | **363** |

The tables below list all 11 unlinked codes across the three K–8 grade bands.

## Kindergarten through grade 2

| Benchmark | Evidence still needed |
|---|---|
| MA.K.M.1.1 | Identify a measurable attribute of one object without having to measure it. A units calculation works on an attribute already selected. It cannot judge whether length, weight or capacity is a reasonable choice for that object. |
| MA.K.GR.1.3 | Compare and sort spheres, cubes, cones and cylinders by their properties and positions. The proved triangle and quadrilateral classifiers cannot check this sort of solids. |
| MA.1.M.2.2 | Recognize both sides of the four coins, write each value with ¢ and state the count for a dollar. The money checker runs during formatting. A coin lookup cannot certify recognition and the grader accepts a missing symbol. |
| MA.1.M.2.3 | Sum separate combinations of coins and bills and use ¢ and $ correctly without decimals. The sum checker runs, but the money checker is outside the calculation. The answer box took bare 16 for both 16¢ and $16. |

## Grades 3–5

| Benchmark | Evidence still needed |
|---|---|
| MA.3.M.1.1 | Choose the right tool and read its scale for length, liquid volume and temperature at the stated precision. The unit checkers verify dimensions and conversions. Neither verifies the tool choice or the position of a mark. |
| MA.4.M.1.1 | Select and use a tool for the attribute, including digital readings and scales that are not straight. Converting a supplied value leaves tool choice and measurement unchecked. |
| MA.5.GR.1.2 | Identify and classify right prisms, pyramids, cylinders, cones and spheres by their attributes. The two proved shape classifiers operate on triangles and quadrilaterals. A plane face cannot certify the class of the solid. |

## Grades 6–8

| Benchmark | Evidence still needed |
|---|---|
| MA.6.AR.1.4 | Generate equivalent algebraic expressions with integer coefficients using the associative, commutative and distributive properties. Its sole target (`rewrite`) is carried only by `check_poly_eq`, which in the shipped WASM fires only when polynomial normalization drops a trailing zero (leading-term cancellation). Non-cancelling distributive, commutative and associative rewrites (`5(3x + 1)`, `-2(3x - 4)`, `2x + 3x`, `(x + 5) + 3`) emit no `rewrite` carrier, and the grader accepts an unrewritten input without `response = {kind = "expanded"}` while rejecting non-simplified equivalent rewrites when `expanded` is set. |
| MA.7.DP.2.1 | Determine the sample space for a simple experiment (coin, die, card, marbles, spinner) by listing every outcome without duplicates. The proved checkers of `enumerate` (`check_factorial`, `check_perm_comb`) certify scalar counts only, not an enumerated set of outcomes, completeness, duplicate-freeness or non-numeric labels; `SetOf` emits no proved checker. |
| MA.8.AR.1.3 | Factor a common monomial from a sum of two algebraic expressions without requiring the greatest common factor (e.g., `99x - 11x^3` rewritten as `11x(9 - x^2)`, `-11x(-9 + x^2)`, `x(99 - 11x^2)` or `11(9x - x^3)`). In the shipped engine `factored("gcf")` enforces GCF-only grading and rejects valid partial common-monomial factorizations with verdict `"factored"`, and it emits neither `check_poly_eq` nor any `polynomial` carrier. |
| MA.8.DP.2.1 | Determine the sample space for a repeated experiment (coin tosses or two repetitions of a die, card/marble draw with replacement or spinner) using an organized list, table or tree diagram where order matters. The proved checkers of `enumerate` (`check_factorial`, `check_perm_comb`) certify scalar counts only, not enumerated ordered outcomes, and `Tree(...)` emits no `enumerate` carrier. |
