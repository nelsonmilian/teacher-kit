# How to write a teaching animation

A lesson is one JavaScript file, `lesson.js`, with one function. It runs in the page, in the
viewer's browser, with [manim-web](https://github.com/maloyan/manim-web): the Manim API in
JavaScript. Nothing is installed and no video is rendered. `scripts/build_page.py` puts the lesson
into the page with the worksheet and the key.

## Shape of a lesson

Keep it to one idea and 6 to 12 steps. A good shape for a misconception:

1. The situation, shown as a picture.
2. The question, as an equation.
3. The student's own wrong step, shown respectfully as "one idea", and why it breaks.
4. The idea that works, built from the picture, one equation step at a time.
5. The same idea once more with new numbers, for the viewer to try.

## A complete small lesson

```js
export default async function lesson(k, M) {
  const { F, colors } = k;

  // A picture: 2 cups of flour for every 3 eggs.
  const row = new M.VGroup();
  for (let i = 0; i < 5; i++) {
    const block = new M.Square({ sideLength: 0.45, color: "#FFFFFF", strokeWidth: 2 });
    block.setFill(i < 2 ? colors.accent2 : colors.accent, 1);
    row.add(block);
  }
  row.arrange(M.RIGHT, 0.08).moveTo([0, 2.6, 0]);
  const label = (await k.label("flour : eggs", "harina : huevos", { size: 26 })).nextTo(row, M.DOWN, 0.25);
  await k.play(new M.Create(row), new M.FadeIn(label));
  await k.say("2 cups of flour for every 3 eggs.", "2 tazas de harina por cada 3 huevos.");

  // The question.
  let eq = (await k.tex("\\frac{2}{3} = \\frac{c}{9}", { size: 1.5 })).moveTo([0, -0.6, 0]);
  await k.show(eq);
  await k.say("How many cups go with 9 eggs?", "¿Cuántas tazas van con 9 huevos?");

  // Each step is confirmed by code, then the equation morphs into the next one.
  k.confirm(F(3).mul(3).eq(9), "3 x 3 = 9");
  eq = await k.morph(eq, (await k.tex("\\frac{2 \\times 3}{3 \\times 3} = \\frac{c}{9}", { size: 1.5 })).moveTo([0, -0.6, 0]));
  await k.say("9 eggs is 3 times 3 eggs, so multiply the top by 3 too.", "9 huevos son 3 veces 3, así que multiplica arriba por 3.");

  k.confirm(F(2, 3).eq(F(6, 9)), "2/3 = 6/9");
  eq = await k.morph(eq, (await k.tex("c = 6", { size: 1.5 })).moveTo([0, -0.6, 0]));
  await k.say("6 cups of flour.", "6 tazas de harina.");
}
```

## What the kit gives you

`M` is manim-web: `Square`, `Circle`, `Rectangle`, `Line`, `Arrow`, `Brace`, `VGroup`, `MathTex`,
`Text`, `Write`, `Create`, `FadeIn`, `FadeOut`, `Transform`, `Indicate`, `LaggedStart`, the directions
`UP`, `DOWN`, `LEFT`, `RIGHT`, and the rest of the Manim API. `k` is the kit:

| Use | For |
| --- | --- |
| `await k.tex(latex, {size, color})` | An equation. `size` 1 is ordinary text; 1.5 suits a main equation. Place it with `.moveTo([x, y, 0])`. |
| `await k.label(english, spanish, {size, color})` | A word or two inside the picture. It comes out in the language being shown. |
| `await k.show(mobject, "write" \| "fade" \| "create")` | Put something on the stage. |
| `await k.morph(from, to)` | Turn one equation into the next, piece by piece. Returns `to`; keep it: `eq = await k.morph(eq, next)`. |
| `await k.play(...animations)` | Any manim-web animations, played together. |
| `await k.say(english, spanish)` | The caption for this step. **Every `say` is one step**: the viewer can pause, go back and go forward by steps. |
| `k.confirm(trueOrFalse, "words")` | Every result the lesson shows. An untrue one stops the lesson before it is shown. |
| `k.value(F(7, 5), "mixed")` | A checked value written as LaTeX, to put in `k.tex`. |
| `k.decorate(mobject)` | Something that is meant to sit near or over other things, such as a picture beside an equation. |
| `k.F`, `k.colors` | Exact fractions; the theme's colours (`ink`, `accent`, `accent2`, `good`, `bad`, `muted`). |

## Rules

- **Work every number out in code**, and `k.confirm` each result before it appears.
- **Use `k.morph` for every step of algebra**, so the student sees which piece moved where. Give
  the equation the same place on the stage each time.
- **The stage is 14 units wide and 8 tall**, centred on 0: x from -7 to 7, y from -4 to 4. Captions
  sit under the stage, not on it, so the whole stage is yours.
- **Text no smaller than `size` 0.8**, and every word in the picture through `k.label`, in both languages.
- **Take things off the stage** with `FadeOut` when you are done with them, so the next step has room.
- **Do not use `p` in an equation.** manim-web draws the italic p wrongly. Use another letter.
- Colour may help, but never let colour alone carry the meaning: also use position, shape or a label.
- Be kind about the mistake. Show it as a reasonable idea that does not quite work, and show why.

## Check it, then look

The page checks the lesson as it plays. Its Checks tab lists every statement confirmed by code and
anything the layout check found after each step: text on top of text, text too small to read, or
anything off the stage. Where you can open the page in a browser (Claude Code can), play it through
and look at each step. The layout check cannot tell whether a picture teaches the idea.
