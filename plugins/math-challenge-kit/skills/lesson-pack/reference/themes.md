# Themes: writing a pack around what a student loves

A student who loves football will work harder on a page about football. A theme has two halves:

1. **The look.** One line in the pack, `theme = "football"`, changes the colours, the type, the
   picture at the top, the strip under it and the names of the three levels.
2. **The world.** The problems themselves are about the thing the student loves. This half is
   yours to write, and it matters more than the look.

## The built-in looks

| `theme =` | For | The three levels |
| --- | --- | --- |
| `"classic"` | anything; the default | Practice, Stretch, Challenge |
| `"football"` | American football, flag football | Warm-up, Game time, Overtime |
| `"soccer"` | soccer, fútbol | Warm-up, Second half, Penalty kicks |

**"Football" means two sports.** In the United States it means American football. For many
families, and always in Spanish, *fútbol* means soccer. When a teacher says "football", ask
which one, unless the conversation already makes it clear.

For any other interest (dinosaurs, music, space, horses, video games, cooking), start from
`classic` and change its colours and level names in a `[theme]` table:

```toml
[theme]
base = "classic"
accent = "#6A3FB5"      # headings, number badges, level tags
accent2 = "#9C2F5E"     # the Spanish title, and Spanish text beside English
tint = "#F1ECFA"        # light backgrounds
[theme.levels.practice]
en = "Launch"
es = "Despegue"
[theme.levels.stretch]
en = "Orbit"
es = "Órbita"
[theme.levels.challenge]
en = "Deep space"
es = "Espacio profundo"
```

Colours are written `#RRGGBB`. Keep `accent` dark enough to read as text on white. A level
name is at most 30 letters, in both languages.

## Writing the world

**The math stays the point.** Pick the gap and the benchmark first, exactly as for any pack.
The theme supplies the situation, never the difficulty. A student who knows nothing about the
sport must still be able to solve every problem from what the problem says.

**Every number must be true to the world.** A student who loves a sport knows its rules, and
one wrong fact loses them. Use the facts below. When you are not sure of one, leave it out.

**No real people, teams, leagues or brands.** Invent teams with a local flavour (the Miami
Pelicans, the Flamingos) and give players varied first names, girls and boys, on every team.
Never use a student's own name.

**Use the world's own measures.** Football has yards, downs, carries, completions and points.
Soccer has minutes, shots, saves, goals and league points. These make natural rates, ratios
and percents, which is why they suit grades 5 to 8.

**One theme per pack.** Do not mix a football problem into a soccer pack.

### American football facts

- A touchdown is 6 points. After it: a kick for 1 more point, or a two-point conversion. A field goal is 3 points. A safety is 2.
- The field is 100 yards between the goal lines, with a 10-yard end zone at each end. It is 53 1/3 yards wide.
- A team has 4 downs to gain 10 yards. Gaining them earns a new first down.
- 11 players per side on the field. Flag football is usually played 5 or 7 a side, with no tackling.
- Professional and college games have four 15-minute quarters. High school quarters are usually 12 minutes.
- Words: passing play, running play, carry, completion, quarterback, running back, kicker, playbook, drive.
- In Spanish: fútbol americano, anotación (touchdown), gol de campo, yarda, mariscal de campo, corredor, pateador or pateadora, pase completo, acarreo, jugada de pase, jugada de carrera.

### Soccer facts

- A goal is 1. A match is 90 minutes: two halves of 45, plus stoppage time.
- 11 players per side, one of them the goalkeeper. Youth games are often smaller, such as 7 or 9 a side.
- A penalty kick is taken from 11 meters (12 yards). A shootout is 5 kicks each, then one at a time.
- League tables usually give 3 points for a win, 1 for a draw and 0 for a loss.
- Words: shot, shot on target, save, assist, possession, corner kick, penalty kick, clean sheet.
- In Spanish: fútbol, gol, tiro, tiro a puerta, atajada, portero or portera, asistencia, posesión, saque de esquina, penal, cancha, partido, empate.

## Ask, or use what the plan says

A learner plan can record what the student likes (`learner_plan.py likes`). If the teacher has
a plan file, read its likes and offer a theme from them. Otherwise ask in one short question,
alongside the other things you need: "Is there something the student loves that the problems
could be about?" If the answer is no, use `classic` and keep the situations everyday.
