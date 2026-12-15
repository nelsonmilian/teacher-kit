# Translate the following assignments for Teacher Kit

Work from this page alone, without tools or answer keys. Return exactly one JSON object per line in the order given, with no Markdown or other text. Choose a model for the original situation. The engine will solve it and generate the lesson.

- Use exactly the fields `id`, `statement`, `prompt` and `graph`. The statement is one ASCII equation or inequality in x. Use `*`, `/`, `+`, `-`, parentheses, decimal digits and one of `=`, `<`, `<=`, `>`, `>=`. Write negative factors and divisors in parentheses.
- Keep the original operand order, written sides, grouping and numbers. In stories put the calculation with x on the left and the reported amount on the right. Multiply by the count or signed hours first in the written product. Keep adjustments to each item or rate inside parentheses. Keep one-time adjustments and the reading at noon outside. Use signed hours from noon.
- Use the string `tickets` for ticket prices, `temperature` for temperature rates and `words` for verbal arithmetic. Use a JSON Boolean for `graph`. Do not compute an answer or give hints.
- If the assignment is ambiguous, lacks a required number, or needs a variable divisor or a nonlinear product, return only `id` and `review` set to true. Never guess missing information.

1. S01. Four identical tickets came to $35. A $3 service charge was added once at checkout. Write an equation for the original price x of one ticket.
2. S02. Four friends spent $35 on four equally priced tickets. Each ticket included a 75-cent surcharge. Write an equation for x, the price in dollars before the surcharge. Use dollars throughout.
3. S03. Compré cinco entradas iguales por 42 dólares en total. Se descontaron 2 dólares de cada entrada. Escribe una ecuación para el precio original x de una entrada.
4. S04. Five tickets of the same price cost $42 after a $10 coupon was applied to the entire order. Find an equation for the undiscounted price x of one ticket.
5. S05. It was 8 degrees Celsius at noon. Three hours earlier it was 2 degrees Celsius. Model the constant hourly rate x.
6. S06. The actual hourly rate of temperature change was 2 degrees Celsius lower than the forecast rate x. The reading four hours after noon minus the noon reading was 12 degrees Celsius. Model the forecast rate.
7. S07. At noon it was minus 6 degrees Celsius. After 2.5 hours the reading was 4 degrees Celsius. Model the constant hourly rate x.
8. S08. La temperatura cambiaba a una tasa constante, 1 grado por hora mayor que la tasa prevista x. La lectura dos horas antes del mediodía menos la lectura del mediodía fue de 6 grados. Modela la tasa prevista.
9. S09. Multiply x by negative three, writing the factor first. The result is at most twelve. Write the inequality and graph its solutions.
10. S10. Six is strictly less than the quotient of x and negative two. Keep six on the left. Write and graph the inequality.
11. S11. Al sumar 7 a x el resultado es por lo menos 5. Escribe x primero. Representa la solución en una recta numérica.
12. S12. Subtract nine from x. The difference is below negative two. Write and graph the inequality.
13. S13. The sum of five and x, in that order, exceeds eight. Write the inequality and show the solutions on a number line.
14. S14. Seven is no greater than the difference obtained by subtracting x from twelve. Keep seven on the left. Graph the solutions.
15. S15. Start with x, subtract three, then multiply the entire result by four. It equals twenty. Write the equation.
16. S16. Twice x plus three equals eleven. Multiply first. Write the equation.
17. S17. Three identical tickets cost $30 in total after a $2 fee. The seller did not say whether the fee was per ticket or per order. Model the original unit price x.
18. S18. After a $5 discount on the whole order, a group paid $31 for identical tickets. How much was each ticket before the discount?
19. S19. Twelve divided by x is greater than two. Write and graph the inequality.
20. S20. A square of side length x has area 49. Write the area equation in x.
