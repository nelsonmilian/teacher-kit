// Soccer lesson: a percent is a part of a whole, not a number of things.
// The gap: a student says 25% of 40 shots is 25 shots, or that 15 saves out of 20 shots is 15%.
// Every claim the lesson makes is a fact the Rust engine confirms when the page is built.
export const checked = {
  facts: [
    ["10 * 4 == 40", "10 groups of 4 is 40 shots"],
    ["25 > 40/2", "25 is more than half of 40"],
    ["25/100 == 1/4", "25/100 = 1/4"],
    ["1/4 * 40 == 10", "1/4 of 40 is 10"],
    ["20 * 5 == 100", "20 x 5 = 100"],
    ["15/20 == 75/100", "15/20 = 75/100"],
  ],
};

export default async function lesson(k, M) {
  const { colors } = k;
  const SHOT = "#FFFFFF", GOAL = colors.accent2;

  // 40 shots, in 10 groups of 4.
  const groups = new M.VGroup();
  for (let g = 0; g < 10; g++) {
    const group = new M.VGroup();
    for (let s = 0; s < 4; s++) {
      const ball = new M.Circle({ radius: 0.16, color: "#1A2328", strokeWidth: 2 });
      ball.setFill(SHOT, 1);
      group.add(ball);
    }
    groups.add(group.arrange(M.DOWN, 0.08));
  }
  groups.arrange(M.RIGHT, 0.32).moveTo([0, 2.2, 0]);

  // 1. The situation
  await k.play(new M.Create(groups));
  await k.say("The Flamingos took 40 shots. 25% of them were goals. How many goals?");

  // 2. The idea that does not work
  const idea = (await k.tex("25\\% \\text{ of } 40 = 25 \\, ?", { color: colors.bad, size: 1.2 })).moveTo([0, -0.6, 0]);
  await k.show(idea, "fade");
  await k.say("One idea: 25% means 25 shots. But 25 is more than half of all 40 shots. That cannot be a quarter.");
  await k.play(new M.FadeOut(idea));

  // 3. Percent means out of 100
  let eq = (await k.tex("25\\% = \\frac{25}{100}", { size: 1.5 })).moveTo([0, -0.8, 0]);
  await k.show(eq);
  await k.say("Percent means out of 100. 25% is 25 out of every 100.");

  eq = await k.morph(eq, (await k.tex("25\\% = \\frac{25}{100} = \\frac{1}{4}", { size: 1.5 })).moveTo([0, -0.8, 0]));
  await k.say("25 out of 100 is the same as 1 out of 4.");

  // 4. One shot in every 4 was a goal
  const goals = groups.submobjects.map((group) => group.submobjects[0]);
  await k.play(...goals.map((ball) => new M.Indicate(ball, { duration: 0.8 })));
  goals.forEach((ball) => ball.setFill(GOAL, 1));
  await k.say("So 1 shot in every group of 4 was a goal.");

  eq = await k.morph(eq, (await k.tex("\\frac{1}{4} \\times 40 = \\frac{40}{4} = 10", { size: 1.5 })).moveTo([0, -0.8, 0]));
  await k.say("A quarter of 40 is 40 divided by 4: 10 goals, one in each group.");

  // 5. The other way round: from a count to a percent
  await k.play(new M.FadeOut(eq), new M.FadeOut(groups));
  let save = (await k.tex("\\frac{15}{20}", { size: 1.6 })).moveTo([0, 0.4, 0]);
  await k.show(save);
  await k.say("Goalkeeper Valentina saved 15 of 20 shots. What percent is that? Not 15%: 15% is out of 100.");

  save = await k.morph(save, (await k.tex("\\frac{15 \\times 5}{20 \\times 5}", { size: 1.6 })).moveTo([0, 0.4, 0]));
  await k.say("Make the bottom 100: 20 times 5 is 100, so multiply the top by 5 too.");

  save = await k.morph(save, (await k.tex("\\frac{75}{100} = 75\\%", { size: 1.6 })).moveTo([0, 0.4, 0]));
  await k.say("75 out of 100 is 75%. She saved 75% of the shots.");

  await k.say("Your turn: a match lasts 90 minutes. How many minutes is 60% of the match?");
}
