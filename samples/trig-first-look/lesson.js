// A first look at trigonometry, for someone who has never met it (high school, MA.912.T.1.1).
// One idea, built from nothing: name the sides of a right triangle from an angle; compare two sides; the comparison is
// the same for every size of triangle with that angle, so it gets a name: sine, cosine, tangent.
// Colours: hypotenuse gold, opposite green, adjacent blue, the angle purple. Equations use the letters O, A and H.
export default async function lesson(k, M) {
  const { F, colors } = k;
  const GOLD = "#E0A030", GREEN = "#4CB86A", BLUE = "#5B9BE0", PURPLE = "#B07CE8", INK = colors.ink;
  const A = [-6.3, -3.2, 0];                                     // the corner with the angle θ
  const theta = Math.atan2(3, 4);

  // Every number the lesson shows, checked first.
  k.confirm(F(3).mul(3).add(F(4).mul(4)).eq(F(5).mul(5)), "3² + 4² = 5²: a right triangle");
  k.confirm(F(6, 10).eq(F(3, 5)), "6/10 = 3/5");
  k.confirm(F(6).mul(6).add(F(8).mul(8)).eq(F(10).mul(10)), "6² + 8² = 10²");
  k.confirm(F(4, 5).eq(F(8, 10)) && F(3, 4).eq(F(6, 8)), "cos and tan are the same for both sizes too");
  k.confirm(F(8).mul(F(3, 4)).eq(F(6)), "8 × 3/4 = 6");

  // A right triangle with its square corner at B: `run` along the ground, `rise` up the far side.
  function triangle(run, rise, u, colours) {
    const B = [A[0] + run * u, A[1], 0], C = [A[0] + run * u, A[1] + rise * u, 0], s = 0.28;
    const line = (a, b, c) => new M.Line({ start: a, end: b, color: c, strokeWidth: 5 });
    const g = new M.VGroup(
      line(A, B, colours.adj), line(B, C, colours.opp), line(A, C, colours.hyp),
      line([B[0] - s, B[1], 0], [B[0] - s, B[1] + s, 0], INK), line([B[0] - s, B[1] + s, 0], [B[0], B[1] + s, 0], INK));
    return { g: k.decorate(g), B, C, run, rise, u };
  }
  const arcAt = (t, r) => k.decorate(new M.Arc({ radius: r, startAngle: 0, angle: Math.atan2(t.rise, t.run), center: A, color: PURPLE, strokeWidth: 5 }));
  const at = (m, x, y) => m.moveTo([x, y, 0]);
  const plain = { adj: INK, opp: INK, hyp: INK };

  // 1. A right triangle.
  const tri = triangle(4, 3, 0.95, plain);
  const corner = at(await k.label("square corner", "esquina cuadrada", { size: 26 }), tri.B[0] + 1.6, tri.B[1] + 0.2);
  await k.play(new M.Create(tri.g));
  await k.play(new M.FadeIn(corner));
  await k.say("Trigonometry starts with a right triangle: a triangle with one square corner, like the corner of a page.",
    "La trigonometría empieza con un triángulo rectángulo: un triángulo con una esquina cuadrada, como la esquina de una hoja.");

  // 2. An angle to stand at.
  const arc = arcAt(tri, 0.75);
  const th = at(await k.tex("\\theta", { color: PURPLE, size: 1.1 }), A[0] + 1.15, A[1] + 0.3);
  await k.play(new M.FadeOut(corner), new M.Create(arc), new M.FadeIn(th));
  k.remove(corner);
  await k.say("Pick one of the other corners and call its angle θ, the Greek letter theta. We will name everything from θ.",
    "Elige una de las otras esquinas y llama θ a su ángulo, la letra griega theta. Vamos a nombrar todo desde θ.");

  // 3, 4, 5. Naming the sides from θ.
  const coloured = triangle(4, 3, 0.95, { adj: BLUE, opp: GREEN, hyp: GOLD });
  const [adjLine, oppLine, hypLine] = coloured.g.submobjects;
  const hypWord = at(await k.label("hypotenuse (H)", "hipotenusa (H)", { size: 26, color: GOLD }), -5.3, -1.05);
  await k.play(new M.Create(k.decorate(hypLine)), new M.FadeIn(hypWord));
  await k.say("The longest side, across from the square corner, is the hypotenuse. Call it H.",
    "El lado más largo, frente a la esquina cuadrada, es la hipotenusa. Llámala H.");

  const oppWord = at(await k.label("opposite (O)", "opuesto (O)", { size: 26, color: GREEN }), -1.1, -1.75);
  await k.play(new M.Create(k.decorate(oppLine)), new M.FadeIn(oppWord));
  await k.say("The side across from θ, the one that does not touch it, is the opposite side. Call it O.",
    "El lado frente a θ, el que no lo toca, es el lado opuesto. Llámalo O.");

  const adjWord = at(await k.label("adjacent (A)", "adyacente (A)", { size: 26, color: BLUE }), -4.4, -3.65);
  await k.play(new M.Create(k.decorate(adjLine)), new M.FadeIn(adjWord));
  await k.say("The side next to θ that is not the hypotenuse is the adjacent side. Call it A.",
    "El lado junto a θ que no es la hipotenusa es el lado adyacente. Llámalo A.");

  // 6. Sizes, and one comparison.
  const n5 = at(await k.tex("5", { color: GOLD }), -4.75, -1.45), n3 = at(await k.tex("3", { color: GREEN }), -2.15, -1.75), n4 = at(await k.tex("4", { color: BLUE }), -4.4, -3.6);
  await k.play(new M.FadeOut(hypWord), new M.FadeOut(oppWord), new M.FadeOut(adjWord));
  k.remove(hypWord, oppWord, adjWord);
  let line1 = at(await k.tex("\\frac{O}{H} = \\frac{3}{5}", { size: 1.3 }), 3.6, 2.6);
  await k.play(new M.FadeIn(n5), new M.FadeIn(n3), new M.FadeIn(n4));
  await k.show(line1);
  await k.say("Say the sides are 3, 4 and 5. Compare two of them: the opposite side over the hypotenuse is 3/5.",
    "Digamos que los lados miden 3, 4 y 5. Compara dos de ellos: el opuesto entre la hipotenusa es 3/5.");

  // 7. A bigger triangle with the same angle: the same comparison.
  const small = triangle(4, 3, 0.55, { adj: BLUE, opp: GREEN, hyp: GOLD });
  const smallArc = arcAt(small, 0.55);
  await k.play(new M.FadeOut(n5), new M.FadeOut(n3), new M.FadeOut(n4), new M.FadeOut(tri.g), new M.FadeOut(arc), new M.FadeOut(th),
    new M.Transform(coloured.g, small.g));
  k.remove(n5, n3, n4, tri.g, arc, th);
  const big = triangle(4, 3, 1.1, { adj: BLUE, opp: GREEN, hyp: GOLD });
  const bigArc = arcAt(big, 0.95);
  const th2 = at(await k.tex("\\theta", { color: PURPLE, size: 1.1 }), A[0] + 1.35, A[1] + 0.32);
  const b10 = at(await k.tex("10", { color: GOLD }), -4.5, -0.95), b6 = at(await k.tex("6", { color: GREEN }), -1.55, -1.55), b8 = at(await k.tex("8", { color: BLUE }), -4.1, -3.6);
  await k.play(new M.Create(big.g), new M.Create(bigArc), new M.FadeIn(smallArc), new M.FadeIn(th2));
  // The small triangle keeps its numbers, so both comparisons can be seen at once.
  const s5a = at(await k.tex("5", { color: GOLD, size: 0.9 }), -5.45, -2.2), s3a = at(await k.tex("3", { color: GREEN, size: 0.9 }), -3.8, -2.7), s4a = at(await k.tex("4", { color: BLUE, size: 0.9 }), -5.2, -3.6);
  await k.play(new M.FadeIn(b10), new M.FadeIn(b6), new M.FadeIn(b8), new M.FadeIn(s5a), new M.FadeIn(s3a), new M.FadeIn(s4a));
  let line2 = at(await k.tex("\\frac{O}{H} = \\frac{6}{10}", { size: 1.3 }), 3.6, 0.9);
  await k.show(line2);
  line2 = await k.morph(line2, at(await k.tex("\\frac{O}{H} = \\frac{6}{10} = \\frac{3}{5}", { size: 1.3 }), 3.6, 0.9));
  await k.say("Now a triangle twice as big, with the same angle θ: sides 6, 8 and 10. Opposite over hypotenuse is 6/10, which is 3/5 again.",
    "Ahora un triángulo el doble de grande, con el mismo ángulo θ: lados 6, 8 y 10. Opuesto entre hipotenusa es 6/10, que vuelve a ser 3/5.");

  // 8. The comparison belongs to the angle, so it gets a name.
  await k.play(new M.FadeOut(line2)); k.remove(line2);
  line1 = await k.morph(line1, at(await k.tex("\\sin\\theta = \\frac{O}{H} = \\frac{3}{5}", { size: 1.3 }), 3.6, 2.6));
  await k.say("Any size of triangle with this angle gives the same 3/5. It depends only on the angle, so it gets a name: the sine of θ, written sin θ.",
    "Cualquier tamaño de triángulo con este ángulo da el mismo 3/5. Solo depende del ángulo, así que tiene nombre: el seno de θ, que se escribe sen θ.");

  // 9. Two more names.
  const cosLine = at(await k.tex("\\cos\\theta = \\frac{A}{H} = \\frac{4}{5}", { size: 1.3 }), 3.6, 0.8);
  const tanLine = at(await k.tex("\\tan\\theta = \\frac{O}{A} = \\frac{3}{4}", { size: 1.3 }), 3.6, -1.0);
  await k.show(cosLine); await k.show(tanLine);
  await k.say("Two more comparisons get names too. Cosine is adjacent over hypotenuse, 4/5. Tangent is opposite over adjacent, 3/4.",
    "Otras dos comparaciones también tienen nombre. El coseno es adyacente entre hipotenusa, 4/5. La tangente es opuesto entre adyacente, 3/4.");

  // 10. A different angle gives different ratios.
  k.confirm(F(4, 5).eq(F(4).div(5)) && F(3, 5).eq(F(3).div(5)) && F(4, 3).eq(F(4).div(3)), "the steeper triangle: sin 4/5, cos 3/5, tan 4/3");
  await k.play(new M.FadeOut(big.g), new M.FadeOut(bigArc), new M.FadeOut(b10), new M.FadeOut(b6), new M.FadeOut(b8), new M.FadeOut(th2), new M.FadeOut(smallArc),
    new M.FadeOut(s5a), new M.FadeOut(s3a), new M.FadeOut(s4a));
  k.remove(big.g, bigArc, b10, b6, b8, th2, smallArc, s5a, s3a, s4a);
  const steep = triangle(3, 4, 0.95, { adj: BLUE, opp: GREEN, hyp: GOLD });
  const steepArc = arcAt(steep, 0.6);
  const th3 = at(await k.tex("\\theta", { color: PURPLE, size: 1.1 }), A[0] + 0.95, A[1] + 0.45);
  await k.play(new M.Transform(coloured.g, steep.g), new M.Create(steepArc), new M.FadeIn(th3));
  const s5 = at(await k.tex("5", { color: GOLD }), -5.3, -1.1), s4 = at(await k.tex("4", { color: GREEN }), -3.1, -1.3), s3 = at(await k.tex("3", { color: BLUE }), -4.85, -3.6);
  await k.play(new M.FadeIn(s5), new M.FadeIn(s4), new M.FadeIn(s3));
  line1 = await k.morph(line1, at(await k.tex("\\sin\\theta = \\frac{O}{H} = \\frac{4}{5}", { size: 1.3 }), 3.6, 2.6));
  let cosNow = await k.morph(cosLine, at(await k.tex("\\cos\\theta = \\frac{A}{H} = \\frac{3}{5}", { size: 1.3 }), 3.6, 0.8));
  let tanNow = await k.morph(tanLine, at(await k.tex("\\tan\\theta = \\frac{O}{A} = \\frac{4}{3}", { size: 1.3 }), 3.6, -1.0));
  await k.say("Make the angle steeper and every comparison changes: now sin θ is 4/5. A new angle gives new ratios. A new size does not.",
    "Haz el ángulo más empinado y cambian todas las comparaciones: ahora sen θ es 4/5. Un ángulo nuevo da razones nuevas. Un tamaño nuevo, no.");

  // 11, 12. What it is for: finding a side you cannot measure.
  await k.play(new M.FadeOut(coloured.g), new M.FadeOut(steepArc), new M.FadeOut(th3), new M.FadeOut(s5), new M.FadeOut(s4), new M.FadeOut(s3),
    new M.FadeOut(line1), new M.FadeOut(cosNow), new M.FadeOut(tanNow));
  k.remove(coloured.g, steepArc, th3, s5, s4, s3, line1, cosNow, tanNow);
  const ramp = triangle(4, 3, 1.05, { adj: BLUE, opp: GREEN, hyp: GOLD });
  const rampArc = arcAt(ramp, 0.85);
  const th4 = at(await k.tex("\\theta", { color: PURPLE, size: 1.1 }), A[0] + 1.25, A[1] + 0.32);
  const run = at(await k.label("8 m", "8 m", { size: 28, color: BLUE }), -4.2, -3.65);
  const rise = at(await k.tex("h", { color: GREEN, size: 1.1 }), -1.75, -1.6);
  await k.play(new M.Create(ramp.g), new M.Create(rampArc), new M.FadeIn(th4), new M.FadeIn(run), new M.FadeIn(rise));
  let eq = at(await k.tex("\\tan\\theta = \\frac{3}{4}", { size: 1.3 }), 3.6, 2.6);
  await k.show(eq);
  eq = await k.morph(eq, at(await k.tex("\\frac{h}{8} = \\frac{3}{4}", { size: 1.3 }), 3.6, 2.6));
  await k.say("A ramp rises at an angle with tan θ = 3/4, and runs 8 m along the ground. How high does it rise? The rise is opposite θ, the run is adjacent: h/8 = 3/4.",
    "Una rampa sube con un ángulo de tan θ = 3/4, y avanza 8 m por el suelo. ¿Cuánto sube? La subida es opuesta a θ y lo que avanza es adyacente: h/8 = 3/4.");

  eq = await k.morph(eq, at(await k.tex("h = 8 \\times \\frac{3}{4}", { size: 1.3 }), 3.6, 2.6));
  eq = await k.morph(eq, at(await k.tex("h = 6", { size: 1.3 }), 3.6, 2.6));
  await k.say("Multiply both sides by 8: h = 6. The ramp rises 6 m. That is what trigonometry is for: from an angle and one side, find a side you cannot measure.",
    "Multiplica los dos lados por 8: h = 6. La rampa sube 6 m. Para eso sirve la trigonometría: con un ángulo y un lado, hallar un lado que no puedes medir.");
}
