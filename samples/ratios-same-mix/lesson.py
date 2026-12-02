"""Keeping the same mix: why adding the same amount to both parts changes a ratio.

The gap it works on: with 2 blue for every 5 white, a student who needs 15 white says
"white went up by 10, so blue goes up by 10" and uses 12 blue.
"""
from fractions import Fraction

from manim import DOWN, LEFT, RIGHT, UP, WHITE, YELLOW, Circle, Create, FadeIn, FadeOut, Indicate, ManimColor, Square, Text, VGroup, interpolate_color

from kit_scene import KitScene, table, value

BLUE_PAINT = ManimColor("#1E88E5")
WHITE_PAINT = ManimColor("#FAFAFA")


def scoops(blue, white, side=0.42):
    """One row of scoops: the blue ones first, then the white ones."""
    row = [Square(side, color=WHITE, stroke_width=2, fill_color=BLUE_PAINT, fill_opacity=1) for _ in range(blue)]
    row += [Square(side, color=WHITE, stroke_width=2, fill_color=WHITE_PAINT, fill_opacity=1) for _ in range(white)]
    return VGroup(*row).arrange(RIGHT, buff=0.06)


def shade(blue, white):
    """A dab of the paint you get from this mix. More blue in the mix gives a deeper blue."""
    share = float(Fraction(blue, blue + white))
    colour = interpolate_color(WHITE_PAINT, BLUE_PAINT, share)
    return Circle(0.55, color=WHITE, stroke_width=3, fill_color=colour, fill_opacity=1)


class KeepingTheSameMix(KitScene):
    def construct(self):
        blue, white, wanted_white = 2, 5, 15
        batches = Fraction(wanted_white, white)
        needed = batches * blue
        added = blue + (wanted_white - white)   # the "add the same amount to both" idea

        self.confirm(needed == 6, "15 scoops of white need 6 scoops of blue")
        self.confirm(Fraction(added, added + wanted_white) > Fraction(blue, blue + white),
                     "12 blue with 15 white has a bigger share of blue than 2 with 5")
        self.confirm(Fraction(needed, needed + wanted_white) == Fraction(blue, blue + white),
                     "6 blue with 15 white has the same share of blue as 2 with 5")

        # 1. The recipe and the shade it makes
        recipe = scoops(blue, white).move_to(UP * 2.7 + LEFT * 3)
        target = shade(blue, white).move_to(UP * 2.7 + RIGHT * 1.5)
        target_tag = Text(f"{blue} : {white}", font_size=28).next_to(target, DOWN, buff=0.2)
        self.play(Create(recipe))
        self.play(FadeIn(target), FadeIn(target_tag))
        self.say("The recipe: 2 scoops of blue for every 5 scoops of white.",
                 "La receta: 2 cucharadas de azul por cada 5 de blanco.")

        # 2. The question
        rows = [[self.label("Blue", "Azul"), blue, "?"], [self.label("White", "Blanco"), white, wanted_white]]
        grid = table(rows).move_to(DOWN * 0.3 + LEFT * 3)
        unknown = grid.cells[0][2]
        self.play(FadeIn(grid))
        self.say("We have 15 scoops of white. How much blue keeps the same shade?",
                 "Tenemos 15 cucharadas de blanco. ¿Cuánto azul mantiene el mismo tono?")

        # 3. One idea: add the same amount to both
        plus_white = Text("+ 10", font_size=30, color=YELLOW).next_to(grid.cells[1][2], RIGHT, buff=0.7)
        plus_blue = plus_white.copy().set_y(unknown.get_y())
        guess = value(added, font_size=36, color=YELLOW).move_to(unknown)
        self.play(FadeIn(plus_white))
        self.play(FadeIn(plus_blue), FadeOut(unknown), FadeIn(guess))
        self.say("One idea: white went up by 10, so add 10 to blue: 12.",
                 "Una idea: el blanco subió 10, así que suma 10 al azul: 12.")

        # 4. Mix it and look: the shade changed
        wrong = shade(added, wanted_white).move_to(UP * 2.7 + RIGHT * 4.2)
        wrong_tag = Text(f"{added} : {wanted_white}", font_size=28, color=YELLOW).next_to(wrong, DOWN, buff=0.2)
        self.play(FadeIn(wrong), FadeIn(wrong_tag))
        self.say("Mix 12 blue with 15 white and the paint comes out darker.",
                 "Mezcla 12 de azul con 15 de blanco y la pintura sale más oscura.")

        # 5. The idea that works: whole batches
        again = Text("?", font_size=36).move_to(unknown)
        self.play(FadeOut(wrong), FadeOut(wrong_tag), FadeOut(plus_white), FadeOut(plus_blue), FadeOut(guess), FadeIn(again))
        stack = VGroup(*[scoops(blue, white, side=0.34) for _ in range(int(batches))]).arrange(DOWN, buff=0.14)
        stack.move_to(DOWN * 0.3 + RIGHT * 3.4)
        self.play(Create(stack))
        self.say("15 scoops of white is 3 batches of 5.",
                 "15 cucharadas de blanco son 3 tandas de 5.")

        # 6. Each batch brings its own blue
        answer = value(needed, font_size=36).move_to(unknown)
        self.play(Indicate(VGroup(*[row[:blue] for row in stack])))
        self.play(FadeOut(again), FadeIn(answer))
        self.say("Each batch brings its own 2 blue. 3 times 2 is 6.",
                 "Cada tanda trae sus 2 de azul. 3 veces 2 son 6.")

        # 7. Mix it and look: the same shade
        right = shade(needed, wanted_white).move_to(UP * 2.7 + RIGHT * 4.2)
        right_tag = Text(f"{needed} : {wanted_white}", font_size=28).next_to(right, DOWN, buff=0.2)
        self.play(FadeIn(right), FadeIn(right_tag))
        self.say("6 blue with 15 white is exactly the same shade.",
                 "6 de azul con 15 de blanco es exactamente el mismo tono.")
        self.say("Multiply both parts by the same number and the mix stays the same.",
                 "Multiplica las dos partes por el mismo número y la mezcla no cambia.")
        self.say("Your turn: how much blue goes with 20 scoops of white?",
                 "Tu turno: ¿cuánto azul va con 20 cucharadas de blanco?")
