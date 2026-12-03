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
  const label = (await k.label("flour : eggs", { size: 26 })).nextTo(row, M.DOWN, 0.25);
  await k.play(new M.Create(row), new M.FadeIn(label));
  await k.say("2 cups of flour for every 3 eggs.");

  // The question.
  let eq = (await k.tex("\\frac{2}{3} = \\frac{c}{9}", { size: 1.5 })).moveTo([0, -0.6, 0]);
  await k.show(eq);
  await k.say("How many cups go with 9 eggs?");

  // Each step is confirmed by code, then the equation morphs into the next one.
  k.confirm(F(3).mul(3).eq(9), "3 x 3 = 9");
  eq = await k.morph(eq, (await k.tex("\\frac{2 \\times 3}{3 \\times 3} = \\frac{c}{9}", { size: 1.5 })).moveTo([0, -0.6, 0]));
  await k.say("9 eggs is 3 times 3 eggs, so multiply the top by 3 too.");

  k.confirm(F(2, 3).eq(F(6, 9)), "2/3 = 6/9");
  eq = await k.morph(eq, (await k.tex("c = 6", { size: 1.5 })).moveTo([0, -0.6, 0]));
  await k.say("6 cups of flour.");
}
```

## What the kit gives you

`M` is manim-web: `Square`, `Circle`, `Rectangle`, `Line`, `Arrow`, `Brace`, `VGroup`, `MathTex`,
`Text`, `Write`, `Create`, `FadeIn`, `FadeOut`, `Transform`, `Indicate`, `LaggedStart`, the directions
`UP`, `DOWN`, `LEFT`, `RIGHT`, and the rest of the Manim API. `k` is the kit:

| Use | For |
| --- | --- |
| `await k.tex(latex, {size, color})` | An equation. `size` 1 is ordinary text; 1.5 suits a main equation. Place it with `.moveTo([x, y, 0])`. |
| `await k.label(text, {size, color})` | A word or two inside the picture. One text per pack language, in `langs` order: `k.label("eggs", "ze", {size: 26})` for `langs = ["en", "ht"]`. It comes out in the language being shown. |
| `await k.show(mobject, "write" \| "fade" \| "create")` | Put something on the stage. |
| `await k.morph(from, to)` | Turn one equation into the next, piece by piece. Returns `to`; keep it: `eq = await k.morph(eq, next)`. |
| `await k.play(...animations)` | Any manim-web animations, played together. |
| `await k.say(text)` | The caption for this step, one text per pack language, in `langs` order. **Every `say` is one step**: the viewer can pause, go back and go forward by steps. |
| `k.confirm(trueOrFalse, "words")` | Every result the lesson shows. An untrue one stops the lesson before it is shown. |
| `k.value(F(7, 5), "mixed")` | A checked value written as LaTeX, to put in `k.tex`. |
| `k.decorate(mobject)` | Something that is meant to sit near or over other things, such as a picture beside an equation. |
| `k.shader({width, height, at, inputs, code})` | A picture painted by a shader, for when the picture itself is the math. See "Shader pictures". |
| `await k.tween(picture, {name: value}, {duration})` | Move a shader's inputs to new values, such as a fill level. |
| `k.F`, `k.colors` | Exact fractions; the theme's colours (`ink`, `accent`, `accent2`, `good`, `bad`, `muted`). |

## Rules

- **Work every number out in code**, and `k.confirm` each result before it appears.
- **Use `k.morph` for every step of algebra**, so the student sees which piece moved where. Give
  the equation the same place on the stage each time.
- **The stage is 14 units wide and 8 tall**, centred on 0: x from -7 to 7, y from -4 to 4. Captions
  sit under the stage, not on it, so the whole stage is yours.
- **Text no smaller than `size` 0.8**, and every word in the picture through `k.label`, in each of the pack's languages.
- **Take things off the stage** with `FadeOut` when you are done with them, so the next step has room.
- **Do not use `p` in an equation.** manim-web draws the italic p wrongly. Use another letter.
- Colour may help, but never let colour alone carry the meaning: also use position, shape or a label.
- Be kind about the mistake. Show it as a reasonable idea that does not quite work, and show why.

## Shader pictures

A shader paints every pixel of a rectangle with a few lines of GLSL. Use one when the picture is the math and
ordinary shapes would do it badly: a solid filling up, a smooth region, a great many unit squares or cubes. Not
for decoration. For most lessons, shapes are enough.

- **`code` defines `vec4 paint(vec2 p)`.** `p` is in stage units from the rectangle's bottom left corner. Return
  `vec4(colour, 1.0)` to paint a pixel, or `vec4(0.0)` to leave it empty. There is no half-transparency.
- **`inputs` are the values the code reads,** each declared for you under its name: a number, a checked fraction,
  a `"#RRGGBB"` colour or a list of 2 to 4 numbers. `kitSize` (the rectangle's width and height) and `iTime`
  (seconds) are there already.
- **Set inputs from the same checked values as the equations,** so the picture cannot disagree with them. Change
  them with `k.tween`.
- **Put it on the stage with `k.add`** and take it off with `k.remove`. `FadeIn` and `FadeOut` do not fade it.
- **It lies under the shapes and words,** whatever order they are added in. The layout check does not look at it,
  so look at it yourself.
- **It moves only while an animation runs,** and holds still while a caption is read.
- **GLSL is strict:** write `2.0`, not `2`, where it wants a decimal. Code that does not compile stops the lesson
  with the compiler's message.

A box filling up, to explain volume:

```js
export default async function lesson(k, M) {
  const { F, colors } = k;

  // A box 4 long, 3 wide and 2 tall, seen a little from above and the right: 1 unit back is 0.5 right and 0.35 up.
  const corner = (x, h, d) => [-5.5 + x + 0.5 * d, -1.5 + h + 0.35 * d, 0];

  // The shader paints the filled part, up to uHeight units. p starts at the box's front bottom left corner.
  const filled = k.shader({
    width: 5.5, height: 3.05, at: [-2.75, 0.025],
    inputs: { uHeight: 0, uColor: colors.accent },
    code: `
      vec4 paint(vec2 p) {
        vec2 lean = vec2(0.5, 0.35);
        if (uHeight <= 0.0) return vec4(0.0);
        if (p.x <= 4.0 && p.y <= uHeight) return vec4(uColor, 1.0);                   // front
        float back = (p.y - uHeight) / lean.y, x = p.x - back * lean.x;
        if (back >= 0.0 && back <= 3.0 && x >= 0.0 && x <= 4.0) return vec4(mix(uColor, vec3(1.0), 0.35), 1.0);  // top
        back = (p.x - 4.0) / lean.x;
        float h = p.y - back * lean.y;
        if (back >= 0.0 && back <= 3.0 && h >= 0.0 && h <= uHeight) return vec4(uColor * 0.7, 1.0);             // side
        return vec4(0.0);
      }`,
  });
  k.add(filled);

  // The box's edges are ordinary lines, drawn over the shader: muted, so the layer line added later stands out.
  const lines = (pairs, color) => {
    const group = new M.VGroup();
    pairs.forEach(([from, to]) => group.add(new M.Line({ start: corner(...from), end: corner(...to), color, strokeWidth: 2 })));
    return k.decorate(group);
  };
  const box = lines([
    ...[0, 2].flatMap((h) => [[[0, h, 0], [4, h, 0]], [[0, h, 3], [4, h, 3]], [[0, h, 0], [0, h, 3]], [[4, h, 0], [4, h, 3]]]),
    ...[0, 4].flatMap((x) => [[[x, 0, 0], [x, 2, 0]], [[x, 0, 3], [x, 2, 3]]]),
  ], colors.muted);
  const number = async (value, [x, y], dx, dy) => (await k.tex(String(value), { size: 1.2 })).moveTo([x + dx, y + dy, 0]);
  const sizes = [
    await number(4, corner(2, 0, 0), 0, -0.45),
    await number(2, corner(0, 1, 0), -0.45, 0),
    await number(3, corner(4, 0, 1.5), 0.45, -0.2),
  ];
  await k.play(new M.Create(box), ...sizes.map((size) => new M.FadeIn(size)));
  await k.say("This box is 4 units long, 3 units wide and 2 units tall. How much space is inside?");

  // The height of the fill comes from the same numbers the equation confirms.
  const layer = F(4).mul(3);
  k.confirm(layer.eq(12), "4 x 3 = 12 cubic units in a layer 1 unit tall");
  await k.tween(filled, { uHeight: F(1) }, { duration: 1.5 });
  let equation = (await k.tex("4 \\times 3 = " + k.value(layer), { size: 1.6 })).moveTo([3.5, 0, 0]);
  await k.show(equation);
  await k.say("A layer 1 unit tall holds 4 times 3 unit cubes, so it takes up 12 cubic units.");

  const volume = layer.mul(2);
  k.confirm(volume.eq(24), "2 layers of 12 = 24 cubic units");
  await k.tween(filled, { uHeight: F(2) }, { duration: 1.5 });
  await k.show(lines([[[0, 1, 0], [4, 1, 0]], [[4, 1, 0], [4, 1, 3]]], colors.ink), "create");
  const whole = (await k.tex("4 \\times 3 \\times 2 = " + k.value(volume), { size: 1.6 })).moveTo([3.5, 0, 0]);
  equation = await k.morph(equation, whole);
  await k.say("The box is 2 units tall, so 2 layers fit. Its volume is 24 cubic units.");
}
```

## Check it, then look

The page checks the lesson as it plays. Its Checks tab lists every statement confirmed by code and
anything the layout check found after each step: text on top of text, text too small to read, or
anything off the stage. Where you can open the page in a browser (Claude Code can), play it through
and look at each step. The layout check cannot tell whether a picture teaches the idea.
