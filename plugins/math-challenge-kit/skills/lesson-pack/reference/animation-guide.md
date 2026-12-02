# How to write a teaching animation

A lesson is one Python file with one class built on `KitScene`. `scripts/render_lesson.py` renders
it with Manim, saves a still picture for each caption, and reports what the layout check found.

## Shape of a lesson

Keep it to one idea and 30 to 90 seconds. A good shape for a misconception:

1. The situation, shown as a picture.
2. The student's own wrong step, shown respectfully as "one idea".
3. Why it breaks: a picture in which the wrong step visibly fails.
4. The idea that works, built from the picture.
5. The same idea once more with new numbers, for the viewer to try.

## A complete small lesson

```python
from fractions import Fraction

from manim import DOWN, UP, Circle, Create, FadeIn, FadeOut, Indicate, Square, VGroup

from kit_scene import KitScene, table, value


class ScalingARecipe(KitScene):
    def construct(self):
        flour, eggs, wanted_eggs = 2, 3, 9
        batches = Fraction(wanted_eggs, eggs)
        answer = batches * flour
        self.confirm(answer == 6, "9 eggs need 6 cups of flour")

        batch = VGroup(*[Square(0.4) for _ in range(flour)], *[Circle(0.2) for _ in range(eggs)]).arrange(buff=0.15)
        batch.move_to(UP * 2)
        self.play(Create(batch))
        self.say("One batch: 2 cups of flour for every 3 eggs.", "Una tanda: 2 tazas de harina por cada 3 huevos.")

        rows = [[self.label("Flour", "Harina"), flour, "?"], [self.label("Eggs", "Huevos"), eggs, wanted_eggs]]
        grid = table(rows).move_to(DOWN * 0.3)
        self.play(FadeIn(grid))
        self.say("How much flour goes with 9 eggs?", "¿Cuánta harina va con 9 huevos?")

        self.play(Indicate(grid.cells[1][2]))
        self.say("9 eggs is 3 batches, so we need 3 times the flour.", "9 huevos son 3 tandas: hace falta 3 veces la harina.")

        result = value(answer, font_size=36).move_to(grid.cells[0][2])
        self.play(FadeOut(grid.cells[0][2]), FadeIn(result))
        self.say("3 times 2 cups is 6 cups.", "3 veces 2 tazas son 6 tazas.")
```

## What KitScene gives you

| Use | For |
| --- | --- |
| `self.say(english, spanish)` | A caption at the bottom. It replaces the last one and waits long enough to be read. Always give both languages; the render decides which is shown. |
| `self.label(english, spanish)` | Every word inside the picture that is not a caption: a row heading, a name on a shape. It comes out in the language of the render. |
| `self.confirm(comparison, "words")` | Every equation or result the animation shows. Pass a comparison that code works out. An untrue one stops the render. |
| `value(number, form)` | Drawing a number that code worked out. `form` may be `"mixed"`, `"decimal"`, `"money"`, `"percent"`. Never type a result as text. |
| `frac(top, bottom)` | A fraction, one number over the other. |
| `table(rows)` | A grid such as a ratio table. `table(...).cells[row][column]` is one entry. |
| Anything in Manim | Shapes, arrows, colours, movement: `Square`, `Circle`, `Arrow`, `Brace`, `NumberLine`, `Create`, `FadeIn`, `Transform`, `Indicate`. |

## Rules

- **Never use `Tex`, `MathTex` or anything that needs LaTeX.** Teachers do not have LaTeX. That
  includes `Brace(...).get_tex`, `DecimalNumber`, `Integer`, `MathTable` and axis numbers on
  `NumberLine` or `Axes` (use `include_numbers=False` and add `Text` labels yourself).
- **Work every number out in code**, then draw it with `value()`. Call `confirm()` for each result
  before it appears.
- **Keep the bottom of the screen for captions.** Put content above y = -2. The screen is about
  14 units wide and 8 tall, centred on 0.
- **One caption, at most 14 words, per step.** If a caption needs more, it is two steps.
- **Take things off the screen** when you are done with them (`FadeOut`), so the next step has room.
- **Text no smaller than font size 24.** It has to be read from the back of a classroom.
- Colour may help, but never let colour alone carry the meaning: also use position, shape or a label.
- Be kind about the mistake. Show it as a reasonable idea that does not quite work, and show why.

## Render, then look

```
python3 scripts/render_lesson.py lesson.py --out FOLDER --lang both
```

`--lang` is `en`, `es` or `both`. `--quality l` is quick for drafts; the default `m` is for handing over.

The command exits with 1 and lists what it found when text overlaps other text, runs off the
screen or is too small. Fix the scene and render again. Then open every still picture it lists
and look: the layout check cannot tell whether a picture is clear, whether shapes collide, or
whether the picture teaches the idea. Do not hand over a video whose stills you have not looked at.
