# Story lessons: the idea told in the student's world

A story lesson teaches the same idea as an animated lesson, but inside a world: a dig site, a kitchen, a
stadium. The world is alive the whole time, a camera moves through it, and the math happens on things in
the world: a flag, a measuring tape, a recipe card. It plays in the Lesson tab of the pack's page, beside the
worksheet and the key, and every number it shows is checked by code first.

Choose a story when the pack has a theme and the world can make the idea concrete. The best stories find a
thing in the world that *is* the math: a tail of 6 equal bones makes sixths the natural piece, so "count the
bones" is the common denominator; trays of 3 eggs and 2 cups make a ratio something you can lay out.

## The shape of a story

Five to eight steps, 45 to 90 seconds in all.

1. **The world and the goal.** Open wide, then move to where the story happens. Say what is being done.
2. **The pieces.** Show the quantities as things: bones, eggs, cups, laps.
3. **The tempting wrong idea,** written in the world: on a notebook, a recipe card, a chalkboard. Never a drawn
   person saying it, and never the student.
4. **The world shows it cannot be right.** Measure it, count it, lay it out. The picture, not the caption, makes
   the point: a tape that falls short, a batch that does not fit.
5. **The fix, in the world's own pieces,** then the same fix written as math beside it, each step turning into
   the next.
6. **The payoff,** and the idea in one sentence a student could repeat.

## Rules

These come from studying how good explainer animation works, in particular the method notes of
[huashu-art-motion](https://github.com/alchaincyf/huashu-art-motion) (MIT).

- **Never still.** Every scene has small things that keep moving: dust, clouds, steam, a clock, grass. Use the
  ambient time `a` for them, so they keep moving when the teacher pauses. The page measures it: a step where
  less than 0.3% of the picture changes in half a second is reported as "too still".
- **A camera with a reason.** Move it only when the eye must go somewhere new: push in to a detail, pull out to
  show where it is, glide from one thing to the next (0.6 to 1.5 seconds). Save the quick push (0.3 seconds,
  `"expoOut"`) for the one moment that matters most. After pushing in, pull out or glide; never push in three
  times in a row.
- **One focus at a time.** Bring in one thing, let it land, then the next. Things arrive slowly and leave fast,
  and after a number lands, hold it about a second.
- **One colour per idea, everywhere.** Monday's colour is on Monday's bones, its flag, its tape and its 1/2.
  Two or three idea colours at most, plus one for the wrong idea. Colour part of a piece of math with
  `\color{#2C64A8}{2}`: the 2 cups in blue over the 3 eggs in orange. Math that fails to typeset stops the story.
- **Numbers land on things in the world:** a flag, a tag, a card, a chip on a bone. Not floating in the sky.
- **People only in ink.** Blocky people drawn from boxes and circles look crude. When a story needs a person, use
  `S.walker` or `S.figure`, drawn in ink; otherwise let tools and objects tell the story: a brush, a notebook, a tape.
  Never use a real person, team, brand or character.
- **Flat shapes, no outlines,** in layers: a far layer moves least with the camera (`S.layer(g, cam, 0.2, ...)`),
  the ground the story stands on moves fully (`S.layer(g, cam, 1, ...)`).
- **Big enough to read from the back of a room,** where it lands on screen: the page reports any word under 22
  units tall, and any math under 44 (28 without the strut), counting the camera's zoom. A wide shot at the end shrinks
  everything in it; frame it so small print leaves the picture rather than shrinking.
- **Every number is checked** with `S.confirm` before the story returns. A false one stops the story.

## Looks: any art style

The same story can be drawn in different hands. Every filled shape a story draws with `S.poly`, `S.rrect` or
`S.circle` is drawn in the current look:

- `"flat"`: plain fills, exactly as written.
- `"sketch"`: hand-drawn with [Rough.js](https://roughjs.com): wobbly ink lines and hatched fills.
- `"paper"`: cut paper: a torn edge, a soft shadow and paper grain, like a pop-up book.
- `"chalk"`: chalk on a slate: the side of the chalk dragged across each shape, an outline broken by the board's
  grain. Use it for a story that happens entirely on a board.

The story names the look it opens in (`look: "paper"`), and the teacher can switch looks on the page while it
plays. Words and math are never restyled, so they stay easy to read. Only shapes drawn with `S.poly`, `S.rrect` and
`S.circle` change: draw everything you want in the look with them, and keep raw canvas calls (`fillRect`,
gradients, `ellipse`) for backgrounds and effects that should stay as they are, such as a sky or a cloud's shadow.
Specks smaller than 7 units stay flat in every look. A look is a way of drawing, so a story can also bring its own:
a chalkboard, a watercolour wash, pixels. Draw it in `draw` and say so in a comment.

## A board that writes itself

`S.board(g, x, y, w, h)` draws a slate in a wooden frame, with a ledge, chalk, an eraser and the faint ghosts of old
lessons. Chalk works in any look, so a classroom can be paper while its board is chalk:

- `S.chalkLine(g, points, colour, width, progress)`: a chalk line, broken by the board's grain, with a haze of dust.
- `S.chalkFill(g, points, colour, progress)`: the side of the chalk dragged across a shape, run by run.
- `S.chalkWords(g, text, x, y, size, colour, align, progress)`: words in chalk.
- `S.math(g, key, x, y, h, { chalk: true, reveal })`: math in chalk.

`progress` (0 to 1) draws a mark part-way, so give each mark its own moment with `S.span` and the board fills in
as the story goes, one mark at a time. Pale chalk colours read best on the slate: white, a pale blue, a pale yellow,
a pale pink.

## People, drawn in ink

`S.walker(g, { x0, x1, y, start, t, a, height, ... })` draws a person in ink, in the style of line-art animation:
limbs drawn as two open pen lines with cloth between them. The person walks from `x0` to `x1` along the floor at `y`
from story time `start`, at their own walking speed, so their feet stay planted, then stops and stands on both feet.
Pass the ambient time `a` and they breathe and sway a little when standing. `point: true` raises the front arm toward
what they face, `kind: "run"` makes them run, and `shirt`, `trousers`, `skin`, `hair` set the colours. It returns
`{ x, arrived, hand }`: `hand` is where the hand is, for chalk dust or a held object. `S.figure(g, x, y, options)`
draws a person standing still. Invent who they are; never a real person.

## What the kit gives a story

```
export default function story(S) {
  // check every number first, with S.F (exact fractions) and S.confirm(trueOrFalse, "words")
  return { look, beats, camera, math, draw };
}
```

- `look`: `"flat"`, `"sketch"`, `"paper"` or `"chalk"`, the look the story opens in. Leave it out for flat.

- `beats`: the steps, `[{ dur: seconds, en: "caption", es: "subtítulo" }]`. Captions are short sentences.
- `camera`: keys `[time, x, y, zoom, "ease"]`. The world is 1280 by 720 at zoom 1, with (640, 360) in the middle.
  Eases: `"sineInOut"` (the default), `"smooth"`, `"expoOut"`, `"backOut"`, `"longTail"`, `"linear"`. Zoom moves evenly.
- `math`: every piece of math the story draws, `{ key: [latex, colour] }`. Each piece is typeset once, against an
  invisible fraction-height strut, so a "+" keeps its true size beside a fraction. Where a line has no fractions
  (a board of whole numbers, a scoreboard), add `{ strut: false }` (`[latex, colour, { strut: false }]`): the digits
  then fill the piece's height, and the same height reads twice as big.
- `draw(g, t, a, lang, cam)`: draws one frame on the canvas `g`. `t` is story time, `a` is ambient time, `lang`
  is `"en"` or `"es"`, `cam` is the camera now. What is drawn must depend only on `t` and `a`: the teacher can
  jump to any moment.

`S` has:

| | |
| --- | --- |
| `S.F(n, d)`, `S.confirm(ok, words)` | exact fractions (`add`, `sub`, `mul`, `div`, `eq`, `lt`; `n` and `d` are whole numbers, use `Number(f.n) / Number(f.d)` to draw a length) and the check |
| `S.ease.*`, `S.span(t, start, length)`, `S.clamp`, `S.lerp` | how far an action has got, from 0 to 1, and its shape |
| `S.rng(seed)` | random numbers that are the same every time, for dust, pebbles, stars |
| `S.layer(g, cam, depth, fn)` | draw a layer that moves `depth` of the camera's move |
| `S.poly(g, points)`, `S.rrect(g, x, y, w, h, r)`, `S.circle(g, x, y, r)` | filled shapes in the current colour, drawn in the current look |
| `S.words(g, text, x, y, size, colour, align, weight)` | words, measured by the layout check; returns the width |
| `S.math(g, key, x, y, height, { alpha, reveal })` | a piece of math: x is its left, y its middle; `reveal` writes it left to right |
| `S.mathWidth(key, height)` | how wide a piece of math is at that height |

## A complete small story

It goes with the example pack in `pack-format.md` (a recipe: 2 cups of flour for every 3 eggs; the gap is
adding the same amount to both).

```js
export default function story(S) {
  const { F, span, clamp, lerp, ease } = S;
  // Every number, checked first.
  S.confirm(F(15, 3).eq(F(5)), "15 eggs are 5 batches of 3");
  S.confirm(F(5).mul(F(2)).eq(F(10)), "5 batches of 2 cups are 10 cups");
  S.confirm(F(2, 3).eq(F(10, 15)), "2/3 = 10/15");
  S.confirm(!F(2 + 12, 3 + 12).eq(F(2, 3)), "adding 12 to both changes the recipe: 14/15 is not 2/3");

  const EGG = "#D9622B", CUP = "#2C64A8", WRONG = "#C23B2E", INK = "#2A2420";
  const R = S.rng(3);
  const FLOUR = Array.from({ length: 40 }, () => ({ x: R() * 1400 - 60, y: 80 + R() * 520, v: 4 + R() * 8, r: 1.5 + R() * 2.5 }));
  const TRAY_Y = 560, trayX = (i) => 160 + i * 190;
  const shown = (i, t) => (i === 0 ? ease.backOut(span(t, 1.2, 0.6)) : ease.backOut(span(t, 16.2 + i * 0.45, 0.5)));

  function tray(g, i, t, lang) {
    const p = shown(i, t);
    if (p <= 0) { return; }
    const x = trayX(i);
    g.save(); g.translate(x, TRAY_Y); g.scale(p, p);
    g.fillStyle = "#B98A5E"; S.rrect(g, -80, -50, 160, 100, 14);
    for (const dx of [-42, 0, 42]) { g.fillStyle = "#FFF6E8"; S.circle(g, dx, -18, 17); g.fillStyle = EGG; S.circle(g, dx, -18, 6); }
    for (const dx of [-24, 24]) { g.fillStyle = CUP; S.rrect(g, dx - 17, 6, 34, 30, 6); g.fillStyle = "#F4F7FB"; S.rrect(g, dx - 14, 8, 28, 9, 4); }
    g.restore();
    if (p > 0.95) { S.words(g, (lang === "es" ? "tanda " : "batch ") + (i + 1), x, TRAY_Y + 76, 22, INK); }
  }
  function card(g, t) {
    g.fillStyle = "#3E2E22"; S.rrect(g, 990, 120, 270, 300, 12);
    g.fillStyle = "#F7F0E1"; S.rrect(g, 1000, 130, 250, 280, 8);
    S.math(g, "question", 1020, 195, 50, { reveal: span(t, 8.4, 1.2) });
    S.math(g, "wrong", 1020, 270, 50, { reveal: span(t, 10.2, 1.4) });
    const strike = span(t, 25.4, 0.4);
    if (strike > 0) { g.save(); g.translate(1014, 292); g.rotate(-0.14); g.fillStyle = WRONG; g.fillRect(0, -2, 226 * ease.expoOut(strike), 4); g.restore(); }
    S.math(g, "times-5", 1020, 350, 50, { alpha: ease.smooth(span(t, 26.0, 0.6)) });
    const land = ease.backOut(span(t, 27.4, 0.45));
    if (land > 0) { S.math(g, "answer", 1028 + S.mathWidth("times-5", 50), 350, 50, { alpha: clamp(land * 1.5) }); }
  }

  return {
    beats: [
      { dur: 7, en: "One batch of dough uses 2 cups of flour for every 3 eggs.", es: "Una tanda de masa usa 2 tazas de harina por cada 3 huevos." },
      { dur: 8, en: "The baker has 15 eggs. The card says: add 12 eggs, so add 12 cups too. That makes 14 cups.", es: "El panadero tiene 15 huevos. La tarjeta dice: suma 12 huevos, así que suma 12 tazas también. Eso da 14 tazas." },
      { dur: 10, en: "Lay the eggs out in batches of 3: that is 5 batches. Each batch needs 2 cups, so 5 batches need 10 cups, not 14.", es: "Pon los huevos en tandas de 3: son 5 tandas. Cada tanda necesita 2 tazas, así que 5 tandas necesitan 10 tazas, no 14." },
      { dur: 8, en: "The same recipe five times over: 2/3 = 10/15. Adding the same amount to both changes the recipe.", es: "La misma receta cinco veces: 2/3 = 10/15. Sumar lo mismo a las dos cantidades cambia la receta." },
    ],
    camera: [
      [0, 640, 360, 1], [1.4, 640, 360, 1], [3.2, 330, 470, 1.5],            // push in to the first batch
      [7.0, 330, 470, 1.5], [8.2, 1125, 270, 1.6],                           // glide to the recipe card
      [15.0, 1125, 270, 1.6], [16.4, 600, 430, 0.95, "longTail"],            // pull out: all the batches
      [25.0, 600, 430, 0.95], [26.0, 1125, 270, 1.6],                        // glide back to the card
    ],
    math: {
      question: ["\\frac{\\color{#2C64A8}{2}}{\\color{#D9622B}{3}} = \\frac{?}{\\color{#D9622B}{15}}", INK],
      wrong: ["\\frac{2+12}{3+12} = \\frac{14}{15}", WRONG],
      "times-5": ["\\frac{\\color{#2C64A8}{2} \\times 5}{\\color{#D9622B}{3} \\times 5} =", INK],
      answer: ["\\frac{\\color{#2C64A8}{10}}{\\color{#D9622B}{15}}", INK],
    },
    draw(g, t, a, lang, cam) {
      const wall = g.createLinearGradient(0, 0, 0, 720);
      wall.addColorStop(0, "#F6E3C8"); wall.addColorStop(1, "#EBCDA6");
      g.fillStyle = wall; g.fillRect(0, 0, 1280, 720);
      S.layer(g, cam, 0.4, () => {                                          // the window: sky and a drifting cloud
        g.fillStyle = "#BFE0F2"; S.rrect(g, 120, 90, 300, 220, 10);
        g.fillStyle = "#FFFFFF"; const cx = 150 + ((a * 12) % 300);
        for (const [dx, r] of [[0, 18], [22, 24], [46, 16]]) { S.circle(g, Math.min(cx + dx, 400), 160, r); }
        g.fillStyle = "#8A6A4E"; g.fillRect(266, 90, 8, 220); g.fillRect(120, 196, 300, 8);
      });
      S.layer(g, cam, 1, () => {
        g.fillStyle = "#7A5A3E"; S.circle(g, 640, 170, 52); g.fillStyle = "#FFF6E8"; S.circle(g, 640, 170, 44);
        g.save(); g.translate(640, 170); g.rotate(a * 1.05); g.fillStyle = INK; g.fillRect(-2, -38, 4, 38); g.restore();   // the clock ticks on
        g.fillStyle = "#C49A6C"; g.fillRect(-300, 480, 1900, 300);                                                          // the counter
        g.fillStyle = "#A87D52"; g.fillRect(-300, 480, 1900, 14);
        for (let i = 0; i < 5; i++) { tray(g, i, t, lang); }
        g.save(); g.translate(1125, 40); g.rotate(Math.sin(a * 1.6) * 0.12);                                              // a lamp swaying over the card
        g.fillStyle = "#5C4430"; g.fillRect(-2, 0, 4, 46); g.fillStyle = "#E0A030"; S.poly(g, [[-34, 76], [-18, 44], [18, 44], [34, 76]]);
        g.fillStyle = "rgba(255,226,150,0.35)"; S.poly(g, [[-34, 76], [34, 76], [70, 150], [-70, 150]]); g.restore();
        card(g, t);
        for (const d of FLOUR) {
          const x = ((d.x + a * d.v) % 1400 + 1400) % 1400 - 60, y = d.y + Math.sin(a * 0.8 + d.x) * 8;
          g.fillStyle = "rgba(255,255,255,0.5)"; S.circle(g, x, y, d.r);
        }
      });
    },
  };
}
```

## Check it, then look

Build the page with the story instead of a lesson:

```
python3 ${CLAUDE_SKILL_DIR}/scripts/build_page.py pack.toml --story story.js --out page.html
```

Before the story plays, the page checks it. The **Checks** tab lists:

- **Confirmed by code:** every `S.confirm`. A false one stops the story with the words you gave.
- **too still:** a step where almost nothing moves. Add ambient motion: dust, a flicker, something swaying.
- **overlap:** two words or pieces of math on top of each other while at rest. Move one.
- **cut by the edge:** a word or piece of math that the edge of the picture cuts while at rest. Reframe the
  camera so it is wholly in or wholly out. Words passing through during a camera move are not counted.

Then watch it at normal speed, from the start. Stills cannot show whether the camera feels smooth or the pace
is right. Look for: a step that drags, a camera move that feels sudden, a number that is hard to read.
