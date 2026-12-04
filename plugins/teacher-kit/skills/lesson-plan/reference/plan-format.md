# The lesson plan file

A plan is one TOML file, `plan.toml`. It holds what the teacher decided in the interview, in the order they will
teach it. `lesson_plan.py check plan.toml` says whether it holds together; `lesson_plan.py build plan.toml` makes the
page. Write it only after the teacher has confirmed the plan in the conversation.

## The fields

| Field | What it holds |
| --- | --- |
| `grade` | The grade of the content: `"PK"` for pre-K, `"K"` for kindergarten, 1 to 8, or 912 for high school. |
| `benchmarks` | Florida B.E.S.T. benchmark codes, from `lookup.py benchmark`. Leave out when the plan works only to a standard from somewhere else. |
| `[[standard]]` | A standard from anywhere else, one to six: `from`, `text`, and `code` if it has one. See "Standards" below. A plan needs a benchmark or one of these. |
| `practices` | The thinking and reasoning practices the lesson really uses, two or three of `MA.K12.MTR.1.1` to `MA.K12.MTR.7.1`. |
| `langs` | The teacher's language, as a code: `["en"]`, `["es"]`, `["ht"]`, `["pt"]` and so on; two side by side if asked. Every text below needs each language listed. |
| `who` | `class`, `group` or `one`. |
| `minutes` | The whole lesson. The steps' minutes must add up to it exactly. |
| `method` | `explicit`, `worked-examples`, `problem-first`, `socratic` or `cra` (see `teaching-methods.md`). |
| `[title]` | A short name for the lesson. |
| `[goal]` | One sentence: what students can do by the end that they could not at the start. |
| `[success]` | A list: what you will see or hear that shows the goal was met. |
| `[start]` | Where they start: what is already secure, and what the lesson rests on. |
| `[materials]` | A list of what the lesson needs: the board, paper, objects, whiteboards. Name a kit page (worksheet and key, an animated or story lesson) only if the teacher chose one. |
| `[[subskill]]` | Socratic tutoring only, 2 to 10 of them: the text, a `target` level (0 to 5, usually 4), and `start` if the diagnostic has placed it. |
| `[[step]]` | In order. `phase`, `minutes`, `do` (what the teacher does), and optionally `ask` (a list of questions, word for word) and `listen` (what a right or wrong answer sounds like). |
| `[[mistake]]` | At least one: `seen` (what it looks like in work or talk) and `move` (what the teacher does then). |
| `[support]`, `[stretch]` | For a student who is stuck, and for one who finishes early. |
| `[check]` | The quick check at the end: `text`, `answer`, `show_as`, and a `check` that works the answer out in code, exactly as in a pack (`pack-format.md`). |
| `[next]` | What the next lesson takes up. |

Phases: `open`, `review`, `diagnose`, `teach`, `examples`, `explore`, `discuss`, `guided`, `questions`, `concrete`,
`pictures`, `symbols`, `independent`, `check`. The last step's phase is always `check`. Each method has its own order,
which the checker holds the plan to (see `teaching-methods.md`).

Write LaTeX inside `\( ... \)` in single-quoted strings (`'...'`), where a backslash stays a backslash. Never write a
student's name, or anything about a student's family, health or home.

## A complete example

A class, explicit instruction, 45 minutes, in English. A plan in another language uses that language's code for
every text line, in place of `en`. The kit ships the page's own words (Goal, Materials, the method and phase names)
in English and Spanish; for any other language, add a `[words.<code>]` table. `lesson_plan.py check` lists the words
the plan needs: the page's headings (`benchmarks` only when the plan has Florida codes, `standards` and `from` only
when it has a `[[standard]]`), `language`, `grade` (with `{}` for the number), `highSchool`, `kindergarten`
when the plan's grade is `"K"`, `preK` when it is `"PK"`, and the name of
the plan's method, its `who`, each phase it uses and each practice it names, each keyed by its id or code.

```toml
grade = 5
benchmarks = ["MA.5.FR.2.1"]
practices = ["MA.K12.MTR.2.1", "MA.K12.MTR.6.1"]
langs = ["en"]
who = "class"
minutes = 45
method = "explicit"

[title]
en = "Adding fractions with different denominators"

[goal]
en = 'Add two fractions with different denominators by renaming them as fractions with the same denominator first.'

[success]
en = [
  "Renames both fractions before adding, without being reminded.",
  "Explains why halves and thirds cannot be added as they are.",
  'Gets \(\frac{2}{3} + \frac{1}{4}\) right alone.',
]

[start]
en = "They add fractions with the same denominator and find equivalent fractions. Ten minutes of the opening checks both."

[materials]
en = ["Fraction strips for every pair", "Mini whiteboards", "The quick check on a slip of paper"]

[[step]]
phase = "review"
minutes = 6
do.en = 'Two warm-ups on whiteboards: \(\frac{2}{8} + \frac{3}{8}\), and a fraction equal to \(\frac{1}{2}\) with 6 as its denominator.'
listen.en = "Anyone who adds the denominators in the first one will do it again today. Note who."

[[step]]
phase = "teach"
minutes = 10
do.en = 'Lay a half strip and a third strip end to end. Think aloud: they are different sizes of piece, so we cannot count them together yet. Find a piece size both can be cut into: sixths. Rename and add: \(\frac{3}{6} + \frac{2}{6} = \frac{5}{6}\).'
ask.en = ["Can we add one half and one third as they are? Why not?", "Which piece size could both strips be cut into?"]

[[step]]
phase = "guided"
minutes = 12
do.en = 'Three problems together, every student answering on a whiteboard after each step: \(\frac{1}{2} + \frac{1}{4}\), \(\frac{1}{3} + \frac{1}{6}\), \(\frac{2}{3} + \frac{1}{4}\). Go on only when most boards are right.'
ask.en = ["What will you rename both fractions as?", "How do you know the new fraction is equal to the old one?"]
listen.en = "A board that says 2/7 for 1/3 + 1/4 shows the top-and-bottom mistake below."

[[step]]
phase = "independent"
minutes = 12
do.en = "Six problems alone, the last two with a mixed number. Walk the room; strips stay available."

[[step]]
phase = "check"
minutes = 5
do.en = "The quick check on a slip, alone. Sort the slips into got it, nearly, and not yet, for tomorrow's groups."

[[mistake]]
seen.en = 'Adds the tops and adds the bottoms: \(\frac{1}{2} + \frac{1}{3} = \frac{2}{5}\).'
move.en = 'Ask whether \(\frac{2}{5}\) is more or less than \(\frac{1}{2}\), and how adding something to a half could make it smaller. Then back to the strips.'

[[mistake]]
seen.en = "Renames one fraction but not the other, or changes the denominator without changing the numerator."
move.en = "Ask them to show with strips that the new fraction is the same size as the old one."

[support]
en = "Keep the strips out, and start with pairs where one denominator is a multiple of the other (halves and quarters)."

[stretch]
en = "Add three fractions with different denominators, and find a smaller common denominator than multiplying them all."

[check]
text.en = 'What is \(\frac{2}{3} + \frac{1}{4}\)?'
answer = "11/12"
show_as = "fraction"
check = 'return F(2, 3).add(F(1, 4));'

[next]
en = "Subtracting fractions with different denominators, and mixed numbers."
```

## Standards

A plan says which standards the lesson works to, and the page prints them. Florida's B.E.S.T. mathematics codes,
from kindergarten to high school, go in `benchmarks`: the kit holds that list and the checker refuses a code that
is not on it. A standard from anywhere else (another state's, Common Core, a pre-K framework, another country's
curriculum, a school's own goal) goes in a `[[standard]]` table, with whose it is and its wording:

```toml
[[standard]]
code = "K.CC.B.4"                  # as its own document writes it. Leave out when the standard has no code
from = "Common Core State Standards for Mathematics"
text = "Understand the relationship between numbers and quantities; connect counting to cardinality."
```

The kit holds no list of these, so no program checks one and the page prints it as given. Take the code and the
wording from the teacher or from the document they give you, and never write one from memory. When the teacher only
describes what they need, leave `code` out and put their words in `text`. Florida's standards for four-year-olds
come with the kit: `lookup.py benchmark WORDS --grade PK` prints them, with the name of their document for `from`.
The thinking and reasoning practices (`practices`) are Florida's: leave them out of a plan that works to another
standard, unless the teacher asks for them.
