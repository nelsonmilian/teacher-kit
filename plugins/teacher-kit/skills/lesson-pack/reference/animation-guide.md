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
`UP`, `DOWN`, `LEFT`, `RIGHT`, and much more of the Manim API. Not all of it draws well here: "Pictures and
motions to choose from" lists what has been tried. `k` is the kit:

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
| `await k.zoom(times, [x, y], {duration})` | Show one place that many times bigger: `k.zoom(2.5, [2, -1])`. `k.zoom(1)` shows the whole stage again. See "Moving the view". |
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

## Pictures and motions to choose from

Two lessons on different ideas should not look alike. Before you write, choose the picture a teacher would draw
for this idea, then choose how each step moves. Do not copy the choices in this guide's examples.

- **Choose each motion for what it means.** The tables say what each one fits. A motion that means nothing is a
  distraction.
- **One way for each job in a lesson.** If a pen draws the first shape, a pen draws them all. Lessons differ from
  each other; one lesson stays consistent.
- **Wrap anything that sits on something else in `k.decorate`:** a dot on a number line, a graph on its axes, a
  box round an equation. Otherwise the layout check reports an overlap.
- **Words and numbers still go through `k.label` and `k.tex`.** Parts that write their own words (`BraceLabel`,
  `LabeledLine`) use another font and only one language.
- **A motion takes 1 second.** To slow one down, give it a `duration`:
  `new M.Rotate(shape, { angle: Math.PI / 2, duration: 2 })`.

Every line in these tables has been played in the kit's player, and comes out the same when the viewer goes
back a step. In them, `shape` and `other` are shapes you have made, `group` is a `VGroup` of shapes, `eq` is an
equation or a number from `k.tex`, `words` is a label from `k.label`, `dot` is a `Dot`, `path` is an `Arc` or a
`Line`, `arrow` is an `Arrow`, `lineA` and `lineB` are two `Line`s that meet at a corner, `axes` is an `Axes`,
`number` is a `DecimalNumber` and `solid` is a solid such as a `Cube`. Fill any shape with
`shape.setFill(colors.accent, 1)`.

### Pictures

| Picture | Fits | Code |
| --- | --- | --- |
| Number line | Counting on and back, negative numbers, rounding. `line.numberToPoint(7)` is where 7 sits. | `new M.NumberLine({ xRange: [-5, 10, 1], length: 12, color: colors.ink, includeNumbers: true })` |
| Line with ticks only | Fractions and decimals. Put your own `k.tex` labels at `line.numberToPoint(...)`. | `new M.NumberLine({ xRange: [0, 1, 0.125], length: 9, color: colors.ink })` |
| Axes | A graph, a table of values, a rate. `axes.c2p(2, 5)` is the point (2, 5). | `new M.Axes({ xRange: [0, 6, 1], yRange: [0, 8, 2], xLength: 7, yLength: 4.5, color: colors.ink }).addCoordinates()` |
| Graph of a rule | A line or curve, drawn on axes you have made. | `k.decorate(axes.plot((x) => x + 1, { color: colors.accent }))` |
| Point on the axes | A data point, a pair from a table, the top of a bar. | `k.decorate(new M.Dot({ point: axes.c2p(2, 5), color: colors.accent2 }))` |
| Coordinate grid | Plotting points, moving shapes. `plane.c2p(2, 1)` is the point (2, 1). | `k.decorate(new M.NumberPlane({ xRange: [-6, 6, 1], yRange: [-3, 3, 1], xLength: 12, yLength: 6 }))` |
| Table | A ratio table, the values of a rule. | `new M.Table({ data: [[await k.tex("2"), await k.tex("4")], [await k.tex("3"), await k.tex("6")]], rowLabels: [await k.label("flour"), await k.label("eggs")], lineColor: colors.ink, includeOuterLines: true })` |
| Brace | Naming the size of a group or a length. Put a `k.tex` label next to it. | `new M.Brace(group, { direction: M.DOWN, color: colors.ink })` |
| Angle marks | An angle, a square corner. | `k.decorate(new M.Angle({ line1: lineA, line2: lineB }, { radius: 0.7, color: colors.accent2 }))` `k.decorate(new M.RightAngle({ line1: lineA, line2: lineB }, { size: 0.3, color: colors.ink }))` |
| Arrow, dashed line | A direction, a jump, a hidden or helper line. | `new M.Arrow({ start: [-2, 0, 0], end: [2, 0, 0], color: colors.accent })` `new M.DashedLine({ start: [-2, 0, 0], end: [2, 0, 0], color: colors.muted })` |
| Polygon | Any shape, from its corners. | `new M.Polygon({ vertices: [[0, 0, 0], [3, 0, 0], [0, 2, 0]], color: colors.ink })` |
| Other shapes | Naming and sorting shapes, tiling, a ring. | `new M.RegularPolygon({ numSides: 6, radius: 1, color: colors.ink })` `new M.Star({ numPoints: 5, outerRadius: 1, color: colors.ink })` `new M.Ellipse({ width: 3, height: 1.5, color: colors.ink })` `new M.RoundedRectangle({ width: 3, height: 1.5, cornerRadius: 0.3, color: colors.ink })` `new M.Annulus({ innerRadius: 0.5, outerRadius: 1, color: colors.ink })` |
| Slice of a circle | Fractions of a whole, angles, a pie chart. | `new M.Sector({ radius: 2, startAngle: 0, angle: Math.PI / 4, color: colors.ink })` |
| Shapes joined or cut | The area of an L-shape, a shape with a hole, an overlap. | `new M.Union(shape, other, { color: colors.ink, fillColor: colors.accent, fillOpacity: 0.8 })` `new M.Difference(shape, other, { color: colors.ink, fillColor: colors.accent, fillOpacity: 0.8 })` `new M.Intersection(shape, other, { color: colors.ink, fillColor: colors.accent, fillOpacity: 0.8 })` |
| Rows and columns | An array for multiplication, a ten frame. | `group.arrangeInGrid(2, 3, 0.3, 0.3)` |
| Number that can count | A running total, a measurement that changes. | `new M.DecimalNumber({ value: 0, numDecimalPlaces: 0, fontSize: 72, color: colors.ink, fontFamily: "Lexend" })` |
| Dice | Chance. | `new M.DiceFace({ value: 5, size: 1.6 })` |
| Speech bubble | A student's idea, said kindly. | `new M.SpeechBubble({ content: words, color: colors.ink, fillColor: colors.background, fillOpacity: 1, pointAt: [-4, -2.5, 0] })` |
| Box round a part | Marking the part that matters, or a right answer. | `k.decorate(new M.SurroundingRectangle(eq, { color: colors.good, buff: 0.2 }))` |
| Underline | Marking a key word or number. | `k.decorate(new M.Underline(eq, { color: colors.accent2 }))` |
| Cross | Marking a wrong step. | `k.decorate(new M.Cross(eq, { color: colors.bad }))` |
| Hand-drawn look | A sketch, a first try, a student's own drawing. | `M.sketch(shape)` |
| Your own drawing | The thing the lesson is about: a coin, an apple, a slice. Give it a height and a place, because it arrives in the outline's own units. | `new M.VMobjectFromSVGPath({ pathData: "M 10,30 A 20,20 0,0,1 50,30 A 20,20 0,0,1 90,30 Q 90,60 50,90 Q 10,60 10,30 z", color: colors.ink, fillColor: colors.bad, fillOpacity: 1 }).scaleToFitHeight(2).moveTo([0, 0, 0])` |

### Bringing something in

`k.show` fades, writes or draws an outline. These say more:

| Motion | Fits | Code |
| --- | --- | --- |
| A pen draws it | Something the student could draw with a pencil: a shape, a graph, a hop. Clearest on an outline. | `const pen = new M.WritingPen({ color: colors.ink }); await k.play(new M.WriteWithPen(pen, [new M.Create(shape), new M.PenFollowStroke(pen, shape)]));` |
| Rises from its base | An amount growing: a bar, a column, a stack. | `await k.play(new M.GrowFromEdge(shape, { edge: M.DOWN }));` |
| Grows from its centre | Something arriving whole: a point, a counter. | `await k.play(new M.GrowFromCenter(shape));` |
| An arrow grows from its tail | A direction, a jump, a change. | `await k.play(new M.GrowArrow(arrow));` |
| Outline, then fill | A region whose edge comes first, such as the area inside a perimeter. | `await k.play(new M.DrawBorderThenFill(shape));` |
| One at a time | Counting. | `await k.play(new M.ShowIncreasingSubsets(group));` |
| In a ripple | Many equal parts, such as the rows of an array. `k.add(group)` comes first: parts played without their group on the stage are drawn where the group was made, not where it was moved to. | `k.add(group); await k.play(new M.LaggedStartMap(M.GrowFromCenter, group.submobjects, { lagRatio: 0.1 }));` |
| Letter by letter | Words that someone is saying or writing. | `await k.play(new M.AddTextLetterByLetter(words));` |

### Changing something

| Motion | Fits | Code |
| --- | --- | --- |
| One shape turns into another | The same amount in a new form. | `await k.play(new M.ReplacementTransform(shape, other));` |
| Slides, and can grow or shrink | A translation, an enlargement, moving a part to where it is used. | `await k.play(shape.animate.shift([3, 0, 0]).scale(0.5));` |
| Turns about a point | A rotation. | `await k.play(new M.Rotate(shape, { angle: Math.PI / 2, aboutPoint: [0, 0, 0] }));` |
| Reflects over a line | A reflection, symmetry. | `await k.play(new M.ApplyMatrix(shape, { matrix: [[-1, 0], [0, 1]], aboutPoint: [0, 0, 0] }));` |
| Flips over like a card | Two sides of one thing, a reveal. | `await k.play(new M.Rotate(shape, { angle: Math.PI, axis: [0, 1, 0] }));` |
| Leans over | Same base and height, so the same area. | `await k.play(new M.ApplyMatrix(shape, { matrix: [[1, 0.8], [0, 1]], aboutPoint: [0, 0, 0] }));` |
| Changes colour | Marking a result, or one part of a whole. `FadeToColor` shows a filled shape in its outline's colour first. | `await k.play(shape.animate.setColor(colors.good));` |
| Moves along a path | A hop on a number line, a point on a curve. | `await k.play(new M.MoveAlongPath(dot, { path }));` |
| A number counts | A total building up, a value changing. | `await k.play(new M.ChangeDecimalToValue(number, { targetValue: 24 }));` |
| Two things swap | Order does not matter: 3 × 5 and 5 × 3. | `await k.play(new M.Swap(shape, other));` |

### Pointing at something

| Motion | Fits | Code |
| --- | --- | --- |
| Swells and glows | Look here. | `await k.play(new M.Indicate(eq, { color: colors.accent2 }));` |
| Wiggles | Something here is not right yet. | `await k.play(new M.Wiggle(eq));` |
| A box is drawn round it | This part is the answer, or the part to change next. | `await k.show(k.decorate(new M.SurroundingRectangle(eq, { color: colors.good, buff: 0.2 })), "create");` |

### Joining the picture to the equation

| Motion | Fits | Code |
| --- | --- | --- |
| A copy flies across | This number in the equation is that number in the picture. Both ends from `k.tex`, or both from `k.label`: a label does not arrive in an equation, and a shape stops the lesson. | `const copy = (await k.tex("12", { size: 1.4 })).moveTo([4, 2.6, 0]); await k.play(new M.TransformFromCopy(eq, copy));` |
| The picture and its number change together | The number is the amount shown. | `await k.play(new M.GrowFromEdge(shape, { edge: M.DOWN }), new M.ChangeDecimalToValue(number, { targetValue: 24 }));` |
| A point moves as its path is drawn | The path is the move: a hop, a slide, a turn. | `await k.play(new M.Create(path), new M.MoveAlongPath(dot, { path }));` |

### Solids

The stage is lit, so a solid shows its faces in light and shade. Seen from the front a box is only a rectangle, so
turn each solid a little as you make it: `.rotate(0.45, [1, 0, 0]).rotate(-0.6, [0, 1, 0])` shows its front, its top and its right side.
Place it with `center`, and put its measurements beside its edges with `k.tex`.

| Picture | Fits | Code |
| --- | --- | --- |
| Box | Volume, surface area, length by width by height. | `new M.Box3D({ width: 4, height: 2, depth: 3, center: [0, 0, 0], color: colors.accent }).rotate(0.45, [1, 0, 0]).rotate(-0.6, [0, 1, 0])` |
| Cube | A unit cube, a cube number, a die. | `new M.Cube({ sideLength: 1.6, center: [0, 0, 0], color: colors.accent }).rotate(0.45, [1, 0, 0]).rotate(-0.6, [0, 1, 0])` |
| Prism | A prism on any base, such as a triangular prism. `sides` is how many sides the base has. | `new M.Prism({ sides: 3, radius: 1, height: 1.8, center: [0, 0, 0], color: colors.accent2 }).rotate(0.45, [1, 0, 0]).rotate(-0.6, [0, 1, 0])` |
| Cylinder, cone | Round solids, and how a cone compares with its cylinder. | `new M.Cylinder({ radius: 0.8, height: 1.8, center: [-2, 0, 0], color: colors.accent }).rotate(0.45, [1, 0, 0]).rotate(-0.6, [0, 1, 0])` `new M.Cone({ radius: 0.8, height: 1.8, center: [2, 0, 0], color: colors.accent2 }).rotate(0.45, [1, 0, 0]).rotate(-0.6, [0, 1, 0])` |
| Sphere | A ball. It looks the same from every side, so it needs no turn. | `new M.Sphere({ radius: 1, center: [0, 0, 0], color: colors.accent })` |
| See-through solid | What is inside: a hidden edge, a solid within a solid. | `new M.Box3D({ width: 4, height: 2, depth: 3, color: colors.accent, opacity: 0.4 }).rotate(0.45, [1, 0, 0]).rotate(-0.6, [0, 1, 0])` |
| Unit cubes as one box | Counting the cubes in a box. Turn the group, not each cube. It comes, goes and turns as one piece. | `new M.Group(...[0, 1, 2].flatMap((x) => [0, 1].flatMap((y) => [0, 1].map((z) => new M.Cube({ sideLength: 0.95, center: [x - 1, y - 0.5, z - 0.5], color: colors.accent }))))).rotate(0.45, [1, 0, 0]).rotate(-0.6, [0, 1, 0])` |

| Motion | Fits | Code |
| --- | --- | --- |
| A solid fades in | Putting a solid on the stage. | `await k.show(solid, "fade");` |
| A solid grows from its centre | Something that gets bigger: scaling a solid up. | `await k.play(new M.GrowFromCenter(solid));` |
| A solid turns | A solid has faces that cannot be seen from one side. `[0, 0.9, 0.435]` is the upright of a solid turned as above. | `await k.play(new M.Rotate(solid, { angle: Math.PI / 2, axis: [0, 0.9, 0.435], duration: 2 }));` |
| A solid slides | Moving a solid to where it is used. The line starts where the solid is. | `await k.play(new M.MoveAlongPath(solid, { path: new M.Line({ start: [-3, 0, 0], end: [3, 0, 0] }) }));` |
| A solid changes colour | Marking one solid. A group of solids does not change. | `await k.play(new M.FadeToColor(solid, { color: colors.good }));` |
| A solid leaves | Taking a solid off the stage. | `await k.play(new M.FadeOut(solid));` |

Do not use `.animate` on a solid: it leaves a copy of the solid behind. Do not move one cube of a group by itself:
it loses the group's turn.

### Moving the view

`k.zoom` brings one part of the stage closer, for a detail too small to read from the back of the room. Each zoom
is counted from the whole stage, so `k.zoom(2.5, ...)` twice is still 2.5 times bigger. Use it in place of the
camera (`k.scene.camera`), and go back to the whole stage before the picture changes somewhere else.

| Motion | Fits | Code |
| --- | --- | --- |
| Zoom in on one place | The marks between two numbers, one corner of a shape, one term of an equation. | `await k.zoom(2.5, [2, -1]);` |
| Move along at the same size | Following a long number line, or a row of things, from one end to the other. | `await k.zoom(2.5, [5, -1], { duration: 3 });` |
| Back to the whole stage | Before the next thing happens anywhere else. | `await k.zoom(1);` |

### Leave these out

Do not use these. Each was tried in the kit's player:

- **They draw nothing, or draw wrongly:** `Circumscribe`, `Flash`, `FocusOn`, `ShowPassingFlash`, `Broadcast`,
  `DoubleArrow`, `CurvedArrow`, `ArcBetweenPoints`, `BulletedList`, `setColorByGradient`, the size an `Angle` can
  write beside itself, and a `Graph` laid out as a tree.
- **The ready-made charts:** `Histogram`, `BoxPlot` and `ScatterPlot` put no numbers on their scales. `BarChart`
  and `PieChart` write their labels in another font, and the bar chart ran off the stage. Build a data picture on
  `Axes` from your own dots and bars.
- **They come out wrong when the viewer goes back a step:** anything that follows a value frame by frame
  (`ValueTracker`, `alwaysRedraw`, `addUpdater`, `TracedPath`). Play the two changes together in one `k.play`
  instead.
- **A lesson is shown by the teacher, and no step waits for a student:** dragging, sliders and taps
  (`makeDraggable`, `makeSlider`, `makeClickable`).

### A lesson that looks different

A number line, a hop that is the subtraction, and the answer carried from the picture into the equation:

```js
export default async function lesson(k, M) {
  const { F, colors } = k;

  // The picture a teacher would draw: a number line that runs below zero.
  const line = new M.NumberLine({ xRange: [-5, 5, 1], length: 10, color: colors.ink, includeNumbers: true }).moveTo([0, -2, 0]);
  const place = (n) => line.numberToPoint(n);
  const dot = k.decorate(new M.Dot({ point: place(3), color: colors.accent2, radius: 0.16 }));
  await k.show(line, "create");
  await k.play(new M.GrowFromCenter(dot));
  await k.say("Start at 3 on the number line.");

  const question = (await k.tex("3 - 5 =", { size: 1.5 })).moveTo([-0.6, 2.4, 0]);
  await k.show(question);
  await k.say("What is 3 take away 5? Taking away is a move to the left.");

  // The hop is the subtraction: the dot travels the 5 steps as the arc is drawn.
  const answer = F(3).sub(5);
  k.confirm(answer.eq(-2), "3 - 5 = -2");
  const [from, to] = [place(3), place(answer.toNumber())];
  const hop = k.decorate(new M.Arc({ radius: (from[0] - to[0]) / 2, startAngle: 0, angle: Math.PI, center: [(from[0] + to[0]) / 2, from[1], 0], color: colors.accent2 }));
  await k.play(new M.Create(hop), new M.MoveAlongPath(dot, { path: hop }));
  const landed = (await k.tex(k.value(answer), { size: 1.2, color: colors.accent2 })).moveTo([to[0] - 0.7, to[1] + 0.7, 0]);
  await k.show(landed, "fade");
  await k.say("Five steps to the left pass zero and land on negative 2.");

  // The answer is carried from where the dot landed into the equation.
  const result = (await k.tex(k.value(answer), { size: 1.5, color: colors.accent2 })).nextTo(question, M.RIGHT, 0.3);
  await k.play(new M.TransformFromCopy(landed, result));
  await k.say("So 3 take away 5 is negative 2.");
}
```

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
