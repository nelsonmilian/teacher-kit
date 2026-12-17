// Football lesson: keep the ratio, and solve the overtime problem with symbols.
// The gap: with 3 passing plays for every 4 running plays, a student plans 19 passing plays for 20 running plays,
// because both went up by 16. The equation steps are morphs, so the student sees each piece move.
// Every claim the lesson makes is a fact the Rust engine confirms when the page is built.
export const checked = {
  facts: [
    ["(3 + 16)/20 > 3/4", "19 to 20 is a bigger share of passing than 3 to 4"],
    ["4 * 5 == 20", "4 x 5 = 20"],
    ["3/4 == 15/20", "3/4 = 15/20"],
    ["20/4 * 3 == 15 && 15/20 == 3/4", "n = 15"],
    ["5 * 12 - 3 * 12 == 24", "with k = 12, running is 24 more than passing"],
    ["5 - 3 == 2", "5k - 3k = 2k"],
    ["24/2 == 12", "24 / 2 = 12"],
    ["8 * 12 == 96 && 5 * 12 + 3 * 12 == 96", "8 x 12 = 96 plays"],
  ],
};

export default async function lesson(k, M) {
  const { colors } = k;
  const PASS = colors.accent2, RUN = colors.accent;

  // A row of play blocks: passing plays first, then running plays.
  function plays(passing, running, size) {
    const row = new M.VGroup();
    for (let i = 0; i < passing + running; i++) {
      const block = new M.Square({ sideLength: size, color: "#FFFFFF", strokeWidth: 2 });
      block.setFill(i < passing ? PASS : RUN, 1);
      row.add(block);
    }
    return row.arrange(M.RIGHT, size * 0.18);
  }

  // 1. The playbook
  const set = plays(3, 4, 0.42).moveTo([0, 2.7, 0]);
  const passWord = (await k.label("passing", { size: 26, color: PASS })).nextTo(set, M.LEFT, 0.3);
  const runWord = (await k.label("running", { size: 26, color: RUN })).nextTo(set, M.RIGHT, 0.3);
  await k.play(new M.Create(set), new M.FadeIn(passWord), new M.FadeIn(runWord));
  await k.say("The playbook: 3 passing plays for every 4 running plays.");

  // 2. The question, as an equation
  let eq = (await k.tex("\\frac{3}{4} = \\frac{n}{20}", { size: 1.5 })).moveTo([0, -0.4, 0]);
  await k.show(eq);
  await k.say("Saturday's plan has 20 running plays. How many passing plays, n, keep the same ratio?");

  // 3. The idea that does not work
  const wrong = (await k.tex("3 + 16 = 19", { color: colors.bad, size: 1 })).moveTo([0, -2.5, 0]);
  await k.show(wrong, "fade");
  await k.say("One idea: running went up by 16, so add 16 passes. But 19 to 20 is a different game plan.");
  await k.play(new M.FadeOut(wrong));

  // 4. Multiply the top and bottom by the same number
  eq = await k.morph(eq, (await k.tex("\\frac{3 \\times 5}{4 \\times 5} = \\frac{n}{20}", { size: 1.5 })).moveTo([0, -0.4, 0]));
  const sets = new M.VGroup();
  for (let r = 0; r < 5; r++) { sets.add(plays(3, 4, 0.26)); }
  sets.arrange(M.DOWN, 0.08).moveTo([4.6, -0.4, 0]);
  k.decorate(sets);
  await k.play(new M.FadeOut(passWord), new M.FadeOut(runWord), new M.Transform(set, sets));
  await k.say("20 running plays is 5 sets of 4. Each set brings its own 3 passing plays, so multiply the top by 5 too.");

  // 5. Work out the top and bottom
  eq = await k.morph(eq, (await k.tex("\\frac{15}{20} = \\frac{n}{20}", { size: 1.5 })).moveTo([0, -0.4, 0]));
  await k.say("3 times 5 is 15, and 4 times 5 is 20.");

  // 6. Read off the answer
  eq = await k.morph(eq, (await k.tex("n = 15", { size: 1.5 })).moveTo([0, -0.4, 0]));
  await k.say("The bottoms match, so the tops match: 15 passing plays.");

  // 7. Overtime: the season problem, with symbols
  await k.play(new M.FadeOut(eq), new M.FadeOut(set));
  let season = (await k.tex("5k - 3k = 24", { size: 1.5 })).moveTo([0, 0.4, 0]);
  await k.show(season);
  await k.say("Overtime. For the season, running plays are 5k and passing plays are 3k. Running is 24 more.");

  season = await k.morph(season, (await k.tex("2k = 24", { size: 1.5 })).moveTo([0, 0.4, 0]));
  await k.say("5k take away 3k is 2k.");

  season = await k.morph(season, (await k.tex("\\frac{2k}{2} = \\frac{24}{2}", { size: 1.5 })).moveTo([0, 0.4, 0]));
  await k.say("Divide both sides by 2.");

  season = await k.morph(season, (await k.tex("k = 12", { size: 1.5 })).moveTo([0, 0.4, 0]));
  await k.say("So k is 12.");

  season = await k.morph(season, (await k.tex("5k + 3k = 8k = 8 \\times 12 = 96", { size: 1.3 })).moveTo([0, 0.4, 0]));
  await k.say("All the plays: 5k + 3k is 8k, and 8 times 12 is 96.");
}
