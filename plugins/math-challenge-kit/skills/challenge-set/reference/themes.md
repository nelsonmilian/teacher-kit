# Themes: writing a pack around what a student loves

A student who loves something works harder on a page about it. A theme can be anything the teacher
or the student chooses: dinosaurs, baking, basketball, music, horses, space, a video game world.
A theme has two halves:

1. **The world.** The problems happen in it. This half matters most, and it is all writing.
2. **The look.** A `[theme]` table sets the page's name, colours, title font, picture, strip and the
   names of the three levels.

The kit has two ready-made looks, `football` (American football) and `soccer`. They are examples of
what a theme can be, not a menu. For anything else, make the theme for it.

## Making a theme for any interest

```toml
[theme]
base = "classic"                 # start from classic; football and soccer can be a base too
accent = "#8E3B5E"               # headings, number badges, level tags. Dark enough to read as text on white
accent2 = "#B5541C"              # a second language's title and text, when a pack has two side by side
tint = "#FBEFF3"                 # light backgrounds: the worked example, level tags
font = "Baloo 2"                 # any Google font, by its plain name, for the title and badges
strip = "band"                   # the strip under the title: band, ruler, field or pitch
emblem = '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><polygon points="25,55 75,55 68,92 32,92" fill="#C98B4E"/><ellipse cx="50" cy="48" rx="30" ry="18" fill="#F7B6C8"/><circle cx="50" cy="26" r="7" fill="#C62828"/></svg>'

[theme.name]
en = "Baking"

[theme.levels.practice]
en = "Mix"
[theme.levels.stretch]
en = "Bake"
[theme.levels.challenge]
en = "Decorate"
```

- **The picture** (`emblem`) is a small drawing you write in SVG, about 100 by 100, in a few flat
  shapes: a cupcake, a dinosaur's head, a basketball, a guitar, a rocket. It may only use `svg`, `g`,
  `path`, `circle`, `ellipse`, `rect`, `line`, `polyline` and `polygon`, with plain attributes such as
  `fill`, `stroke`, `points`, `d` and `transform`. No text, images, links, styles or scripts. Keep
  it simple and recognisable at the size of a thumb. Write it in single quotes.
- **The font** is any Google font. Pick one that suits the world (a rounded one for baking, a blocky
  one for video games) and is easy for children to read. If a font cannot load, the page falls back
  to a plain one.
- **Level names** are three short steps that feel like the world: Mix, Bake, Decorate; Warm-up,
  Game time, Overtime; Launch, Orbit, Deep space. Up to 30 letters each, in each of the pack's languages (the name too): one line per language code.
- **Colours** are `#RRGGBB`. Keep `accent` dark enough to read as text on white.
- Leave out anything you do not want to change: it keeps the base theme's choice.

## Writing the world

**The math stays the point.** Pick the gap and the benchmark first, exactly as for any pack.
The theme supplies the situation, never the difficulty. A student who knows nothing about the
interest must still be able to solve every problem from what the problem says.

**Every fact must be true to the world.** A student who loves a subject knows it, and one wrong fact
loses them. If you are not sure of a fact, leave it out. For the ready-made sports, the facts are below.

**No real people, teams, brands or characters.** Invent names and places with a local flavour (the
Miami Pelicans, the Flamingos, Abuela's bakery). Give people varied first names. Never use a
student's own name. A video game or film world gets its own invented version, not its real names.

**Use the world's own measures.** Baking has cups, batches, oven minutes and dozens. Sports have
points, minutes and percentages. Music has beats, measures and tempo. These make natural rates,
ratios, fractions and percents.

**One theme per pack.** Every problem, the worked example and the lesson live in the same world.

### American football facts

- A touchdown is 6 points. After it: a kick for 1 more point, or a two-point conversion. A field goal is 3 points. A safety is 2.
- The field is 100 yards between the goal lines, with a 10-yard end zone at each end. It is 53 1/3 yards wide.
- A team has 4 downs to gain 10 yards. Gaining them earns a new first down.
- 11 players per side on the field. Flag football is usually played 5 or 7 a side, with no tackling.
- Professional and college games have four 15-minute quarters. High school quarters are usually 12 minutes.
- In Spanish: fútbol americano, anotación (touchdown), gol de campo, yarda, mariscal de campo, corredor, pateador or pateadora, pase completo, acarreo, jugada de pase, jugada de carrera.

### Soccer facts

- A goal is 1. A match is 90 minutes: two halves of 45, plus stoppage time.
- 11 players per side, one of them the goalkeeper. Youth games are often smaller, such as 7 or 9 a side.
- A penalty kick is taken from 11 meters (12 yards). A shootout is 5 kicks each, then one at a time.
- League tables usually give 3 points for a win, 1 for a draw and 0 for a loss.
- In Spanish: fútbol, gol, tiro, tiro a puerta, atajada, portero or portera, asistencia, posesión, saque de esquina, penal, cancha, partido, empate.

**"Football" means two sports.** In the United States it means American football. For many
families, and always in Spanish, *fútbol* means soccer. Ask which one when it is not clear.

## Ask, or use what the plan says

A learner plan can record what the student likes (`learner_plan.py likes`). If the teacher has
a plan file, read its likes and offer a theme from them. Otherwise ask in one short question,
alongside the other things you need: "Is there something the student loves that the problems
could be about?" If the answer is no, use `classic` and keep the situations everyday.
