// Fractions lesson: adding fifths. The bottom number names the piece, so it stays the same.
// The gap: a student adds the denominators too, 3/5 + 4/5 = 7/10.
export default async function lesson(k, M) {
  const { F, colors } = k;

  // A bar for one mile, cut into 5 equal pieces, with some of them shaded.
  function bar(shaded) {
    const row = new M.VGroup();
    for (let i = 0; i < 5; i++) {
      const piece = new M.Rectangle({ width: 1, height: 0.5, color: "#FFFFFF", strokeWidth: 2 });
      piece.setFill(i < shaded ? colors.accent : "#24313D", 1);
      row.add(piece);
    }
    return row.arrange(M.RIGHT, 0);
  }

  // 1. The situation
  const first = bar(3).moveTo([-1.6, 3.0, 0]);
  const second = bar(4).moveTo([-1.6, 1.6, 0]);
  const firstTag = (await k.tex("\\frac{3}{5}", { size: 0.9 })).nextTo(first, M.RIGHT, 0.4);
  const secondTag = (await k.tex("\\frac{4}{5}", { size: 0.9 })).nextTo(second, M.RIGHT, 0.4);
  await k.play(new M.Create(first), new M.FadeIn(firstTag));
  await k.play(new M.Create(second), new M.FadeIn(secondTag));
  await k.say("Maya ran 3/5 of a mile before school and 4/5 of a mile after.",
              "Maya corrió 3/5 de milla antes de la escuela y 4/5 de milla después.");

  // 2. The question
  let eq = (await k.tex("\\frac{3}{5} + \\frac{4}{5}", { size: 1.5 })).moveTo([0, -0.4, 0]);
  await k.show(eq);
  await k.say("How far did she run in all?", "¿Cuánto corrió en total?");

  // 3. The idea that does not work
  k.confirm(F(7, 10).lt(F(4, 5)), "7/10 is less than 4/5");
  const idea = (await k.tex("\\frac{3 + 4}{5 + 5} = \\frac{7}{10}", { color: colors.bad, size: 1.1 })).moveTo([0, -2.4, 0]);
  await k.show(idea, "fade");
  await k.say("One idea: add the tops and add the bottoms. But 7/10 is less than the 4/5 she ran after school alone.",
              "Una idea: sumar arriba y sumar abajo. Pero 7/10 es menos que los 4/5 que corrió solo después de la escuela.");
  await k.play(new M.FadeOut(idea));

  // 4. The bottom names the piece
  eq = await k.morph(eq, (await k.tex("\\frac{3 + 4}{5}", { size: 1.5 })).moveTo([0, -0.4, 0]));
  await k.say("The 5 says what the pieces are: fifths of a mile. 3 fifths and 4 more fifths: count the fifths.",
              "El 5 dice qué son las piezas: quintos de milla. 3 quintos y 4 quintos más: cuenta los quintos.");

  k.confirm(F(3, 5).add(F(4, 5)).eq(F(7, 5)), "3/5 + 4/5 = 7/5");
  eq = await k.morph(eq, (await k.tex("\\frac{7}{5}", { size: 1.5 })).moveTo([0, -0.4, 0]));
  await k.say("7 fifths of a mile.", "7 quintos de milla.");

  // 5. More than one whole mile
  const whole = bar(5).moveTo([-1.6, 3.0, 0]);
  const extra = bar(2).moveTo([-1.6, 1.6, 0]);
  await k.play(new M.Transform(first, whole), new M.Transform(second, extra), new M.FadeOut(firstTag), new M.FadeOut(secondTag));
  k.confirm(F(7, 5).eq(F(1).add(F(2, 5))), "7/5 = 1 2/5");
  eq = await k.morph(eq, (await k.tex("\\frac{7}{5} = 1\\frac{2}{5}", { size: 1.5 })).moveTo([0, -0.4, 0]));
  await k.say("5 fifths make one whole mile, and 2 fifths are left: 1 and 2/5 miles.",
              "5 quintos forman una milla entera, y sobran 2 quintos: 1 y 2/5 millas.");

  await k.say("Your turn: a ribbon is 2 and 3/8 feet long. Cut off 7/8 of a foot. How long is it now?",
              "Tu turno: una cinta mide 2 y 3/8 pies. Corta 7/8 de pie. ¿Cuánto mide ahora?");
}
