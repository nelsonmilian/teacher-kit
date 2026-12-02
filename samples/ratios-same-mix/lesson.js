// Keeping the same mix: why adding the same amount to both parts changes a ratio.
// The gap: with 2 blue for every 5 white, a student who needs 15 white says "white went up by 10,
// so blue goes up by 10" and uses 12 blue. The paint dabs are mixed in proportion, so the darker
// shade on screen is the real result of the wrong mix.
export default async function lesson(k, M) {
  const { F, colors } = k;
  const BLUE = "#1E88E5", WHITE = "#FAFAFA";

  function scoops(blue, white, size) {
    const row = new M.VGroup();
    for (let i = 0; i < blue + white; i++) {
      const s = new M.Square({ sideLength: size, color: "#FFFFFF", strokeWidth: 2 });
      s.setFill(i < blue ? BLUE : WHITE, 1);
      row.add(s);
    }
    return row.arrange(M.RIGHT, size * 0.14);
  }
  // A dab of the paint this mix makes: the share of blue sets how deep the blue is.
  function shade(blue, white) {
    const share = F(blue, blue + white).toNumber();
    const mix = (a, b) => Math.round(parseInt(a, 16) + (parseInt(b, 16) - parseInt(a, 16)) * share).toString(16).padStart(2, "0");
    const colour = "#" + [1, 3, 5].map((i) => mix(WHITE.slice(i, i + 2), BLUE.slice(i, i + 2))).join("");
    const dab = new M.Circle({ radius: 0.55, color: "#FFFFFF", strokeWidth: 3 });
    dab.setFill(colour, 1);
    return dab;
  }

  // 1. The recipe and the shade it makes
  const recipe = scoops(2, 5, 0.42).moveTo([-3.2, 2.7, 0]);
  const target = shade(2, 5).moveTo([2.2, 2.7, 0]);
  const targetTag = (await k.tex("2 : 5", { size: 0.8 })).nextTo(target, M.DOWN, 0.2);
  await k.play(new M.Create(recipe), new M.FadeIn(target), new M.FadeIn(targetTag));
  await k.say("The recipe: 2 scoops of blue for every 5 scoops of white.", "La receta: 2 cucharadas de azul por cada 5 de blanco.");

  // 2. The question
  let eq = (await k.tex("\\frac{2}{5} = \\frac{b}{15}", { size: 1.4 })).moveTo([-2.6, -0.2, 0]);
  await k.show(eq);
  await k.say("We have 15 scoops of white. How much blue, b, keeps the same shade?",
              "Tenemos 15 cucharadas de blanco. ¿Cuánto azul, b, mantiene el mismo tono?");

  // 3. One idea: add the same amount to both
  k.confirm(F(12, 12 + 15).gt(F(2, 2 + 5)), "12 blue with 15 white has a bigger share of blue than 2 with 5");
  const idea = (await k.tex("2 + 10 = 12", { color: colors.bad, size: 1 })).moveTo([-2.6, -2.3, 0]);
  await k.show(idea, "fade");
  await k.say("One idea: white went up by 10, so add 10 to blue. That makes 12.",
              "Una idea: el blanco subió 10, así que suma 10 al azul. Eso da 12.");

  // 4. Mix it and look: the shade changed
  const wrong = shade(12, 15).moveTo([4.8, 2.7, 0]);
  const wrongTag = (await k.tex("12 : 15", { size: 0.8, color: colors.bad })).nextTo(wrong, M.DOWN, 0.2);
  await k.play(new M.FadeIn(wrong), new M.FadeIn(wrongTag));
  await k.say("Mix 12 blue with 15 white and the paint comes out darker.", "Mezcla 12 de azul con 15 de blanco y la pintura sale más oscura.");

  // 5. The idea that works: whole batches
  await k.play(new M.FadeOut(idea), new M.FadeOut(wrong), new M.FadeOut(wrongTag));
  const batches = new M.VGroup();
  for (let r = 0; r < 3; r++) { batches.add(scoops(2, 5, 0.3)); }
  batches.arrange(M.DOWN, 0.1).moveTo([3.4, -0.4, 0]);
  await k.play(new M.Create(batches));
  k.confirm(F(15, 5).eq(3), "15 white is 3 batches of 5");
  eq = await k.morph(eq, (await k.tex("\\frac{2 \\times 3}{5 \\times 3} = \\frac{b}{15}", { size: 1.4 })).moveTo([-2.6, -0.2, 0]));
  await k.say("15 scoops of white is 3 batches of 5. Each batch brings its own 2 blue.",
              "15 cucharadas de blanco son 3 tandas de 5. Cada tanda trae sus 2 de azul.");

  // 6. Work it out
  k.confirm(F(2, 5).eq(F(6, 15)), "2/5 = 6/15");
  eq = await k.morph(eq, (await k.tex("\\frac{6}{15} = \\frac{b}{15}", { size: 1.4 })).moveTo([-2.6, -0.2, 0]));
  await k.say("2 times 3 is 6, and 5 times 3 is 15.", "2 por 3 son 6, y 5 por 3 son 15.");
  eq = await k.morph(eq, (await k.tex("b = 6", { size: 1.4 })).moveTo([-2.6, -0.2, 0]));

  // 7. Mix it and look: the same shade
  k.confirm(F(6, 6 + 15).eq(F(2, 2 + 5)), "6 blue with 15 white has the same share of blue as 2 with 5");
  const right = shade(6, 15).moveTo([4.8, 2.7, 0]);
  const rightTag = (await k.tex("6 : 15", { size: 0.8, color: colors.good })).nextTo(right, M.DOWN, 0.2);
  await k.play(new M.FadeIn(right), new M.FadeIn(rightTag));
  await k.say("6 blue with 15 white is exactly the same shade.", "6 de azul con 15 de blanco es exactamente el mismo tono.");
  await k.say("Multiply both parts by the same number and the mix stays the same.",
              "Multiplica las dos partes por el mismo número y la mezcla no cambia.");
  await k.say("Your turn: how much blue goes with 20 scoops of white?", "Tu turno: ¿cuánto azul va con 20 cucharadas de blanco?");
}
