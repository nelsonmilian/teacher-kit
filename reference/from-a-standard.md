# From a standard to what to make

A teacher brings a standard: Florida's, another state's, Common Core, a pre-K framework, another country's
curriculum, or a goal their school wrote. This page goes from its words to the materials that serve it. It does
not tell anyone how to teach. It says what the kit can make for each thing a standard asks of a child, so that you
can offer the teacher choices and build the one they pick.

The kit is a set of tools that combine. The table below is a starting place, not a list of the only things
possible: put settings together to make what the standard and the teacher describe.

## 1. Get the standard's own words

Work from the wording, not from a memory of it.

- **Florida's B.E.S.T. mathematics, kindergarten to high school:** `lookup.py benchmark WORDS --grade N` prints the
  codes with a one-line description, and `lookup.py links CODE` what each builds on and leads to. Cite the codes in
  `benchmarks`.
- **Florida's standards for four-year-olds:** `lookup.py benchmark WORDS --grade PK` prints the 23 Mathematical
  Thinking standards for age 4 to kindergarten (Florida Division of Early Learning 2017). They are not B.E.S.T.
  benchmarks: cite one in a `[[standard]]` table.
- **Any other standard:** ask the teacher for its wording, or for the document, and cite it in a `[[standard]]`
  table: its code if it has one, whose it is, and its text. The kit holds no list of these and no program checks
  one, so never write a code or a wording from memory. A code that looks right and is wrong sends the teacher to
  the wrong standard. When the teacher only describes what they need, write their words as the text and leave the
  code out.

`pack-format.md` and `plan-format.md` show the table under "Standards".

## 2. Read what it asks the child to do

Take the standard apart before choosing anything:

- **The act.** What does the child do: count, count out, compare, order, name, sort, match, build, put together,
  take apart, measure, draw, tell, explain? Most standards name one or two acts. Each act is a row of the table
  below.
- **The things and their limits.** Which numbers, shapes or objects, and how far: to 5, to 10, within 20, halves
  and fourths, two attributes. Stay inside the limit unless the teacher asks to go past it.
- **How the child shows it.** With objects, with fingers, by pointing, in words, on paper, with a numeral. A
  standard that says "with objects", "using manipulatives", "through play" or "acting out" asks for things in the
  hands. A sheet of paper alone does not serve it.
- **What comes before it.** For a Florida benchmark, `lookup.py links` and `lookup.py topic` say what it builds
  on. For any other standard, ask the teacher what the children can already do.

## 3. Choose what to make

These are the forms the kit makes. Say which would fit and why in a few plain lines, and let the teacher choose.

| Form | What it is | It suits |
| --- | --- | --- |
| An activity card, with pages to print | A card for the adult who leads it, and cards, boards or mats to print (`pack-format.md`, "Things to do and things to print") | Acts that happen with things in the hands: counting out, building, sorting, moving along a path, measuring real things, talking. The youngest children. Small groups and centers. |
| A sheet for young children | One direction read aloud and a large picture, answered by circling, coloring, crossing out, joining, drawing or writing one numeral | Children who do not read yet, once they have done the thing with objects. A quick look at what a child can do alone. |
| A worksheet | Problems with a grid to work in, a worked example and a key (`worksheet-types.md` lists the kinds) | Children who read: practice, review, a problem to try first. |
| A lesson to present | An animated lesson or a story lesson, shown by the teacher | Introducing an idea to a group. |
| A lesson plan | The steps, the minutes, the questions and a quick check (`teaching-methods.md` lists the methods) | Planning the whole lesson, with or without any printed page. |

A pack can hold a card, pages to print and a sheet together. For pre-K and kindergarten, offer the card and the
pages to print first and the sheet as a second thing: say why (below), and build what the teacher chooses.

What is known, and from whom:

- A federal panel reviewed the research on teaching math to children aged 3 to 6 (Frye et al. 2013). It found
  moderate evidence for one recommendation: teach number and operations along a developmental progression. Its
  other four (geometry, patterns, measurement and data along a progression; checking progress; helping children see
  and describe the world mathematically; time for math each day) rest on minimal evidence, which means the panel
  thought them sound but too few rigorous studies tested them. Its examples are games and tasks with objects that an
  adult leads. It mentions worksheets only in its glossary, as one form an assessment can take.
- Its order for number: recognize 1 to 3 things at a glance; count with one number for each thing and know the
  last number says how many; compare groups by counting; know the number after; compare neighbors in the count;
  know the number after is one more. Numerals come after counting and comparing, and are shown with their dots and
  their word. It suggests a list of the numbers 1 to 10 before a number line.
- Its order elsewhere: for shapes, examples and non-examples, then putting shapes together and taking them apart;
  for patterns, copy, extend, find what is wrong, then make one; for measurement, compare two things directly,
  then order several, then measure with units; for data, sort and count, then tallies and picture graphs.
- A game on a board of ten squares in a row numbered 1 to 10, with a spinner of 1 and 2, where the child says each
  number they move through: in one study 36 children of about four and a half from low-income families played it
  for four sessions of 15 to 20 minutes one-to-one with an adult, and their sense of where numbers lie improved
  where a group who played the same game with colors did not (Siegler & Ramani 2008). A study of 124 children in
  Head Start found gains in comparing numbers, naming numerals and counting as well, still there nine weeks later
  (Ramani & Siegler 2008). A later study found the gains with a board in a line and not with one in a circle
  (Siegler & Ramani 2009). All three are described in one overview (Siegler 2009). They tested that game with
  those children and an adult beside each child, not a page from this kit.
- What most children can do, from the lists pediatricians use: at four, hold a crayon between fingers and thumb
  and name a few colors; at five, count to 10, name some of the numbers 1 to 5, write some letters of their name,
  and attend to an activity for 5 to 10 minutes (Centers for Disease Control and Prevention 2026). So keep a
  pre-K task short, and do not make writing numerals the only way to answer.

None of this overrules a teacher who knows the children. Say what was found and with whom, then build what they
choose.

## From what the child does to the tools

Each row gives tools for a sheet and tools for the hands. Names in code are settings of a pack: `pack-format.md`
explains each one. Things by name come in colours and sizes, and a pack can draw a thing the kit lacks (`things`).

| The standard asks the child to | On a sheet | In the hands |
| --- | --- | --- |
| Say how many at a glance | `objects` with `scatter`, a `five_frame`, a `card`; the child circles one of the `choices` | Dot cards shown for a moment: `pieces` of `objects` or `five_frame`, with `copies` |
| Count how many | `objects` in a `row`, then with `scatter`; a `ten_frame`; a `tally`; `choices` or a numeral to write | Real things to count; a `path` to walk a marker along |
| Count out a group | `objects` with `mark` and `any` ("Color 3 apples"); an `open` problem to draw so many | A `five_frame` or `ten_frame` to print whole (`cut` false) and fill with counters |
| Read and write numerals, and tie each to its amount | `match` numerals to groups; a `path` with `missing` numbers to write | Cards to match: numerals, a `label` for each number word, and dots |
| Count on, skip count and see a pattern in numbers | A `number_chart` with `missing` numbers to write, or with a pattern in `shade` | A `number_chart` printed whole as a board to count along |
| Know what comes next, before and after | A `path` or a `line` with numbers left out; things to `pick` with a `number` to write by each | A `path` as a board, with a `spinner` to say how far to move; number cards to put in order |
| Compare two groups or two numbers | Two groups to `pick` between; `match` to pair them one to one | Two handfuls to pair off; cards to compare |
| Put together and take apart; add and subtract | A `bond`; a `ten_frame` in two colours; `objects` with some `crossed`; a `strip`; a `line` with `hops` | Two-colour counters; counters hidden under a cup; a `bond` printed whole as a mat |
| Work with tens and ones | `blocks`; a `ten_frame` with more `frames` | `blocks` as `pieces` to cut out and build numbers with |
| Copy, extend or fix a pattern | A `pattern` with a place left to draw in | Things in colours as `pieces`, to lay out and carry on |
| Name shapes, and tell a shape from what is not one | Things to `pick`, with a `mark` to circle, `cross` or `box` them; a `scene` with shapes of several sizes, turned | Shape cards to sort; shapes to find in the room |
| Sort and classify | Things to `pick` with a list for `mark`: circle one kind and cross out another, or color each kind a colour | Cards to sort onto a mat: a `scene` with a `label` over each side |
| Put shapes together, or share a shape into equal parts | A `scene` with shapes laid side by side; `shaded`; a `shape` with `dashed` lines | Shapes as `pieces` to cut out and fit together; paper to fold |
| Use position words | A `scene` with a `mark` ("Circle what is under the tree"); scenes to `pick` between | Real things to place; the words to say, as the `ask` lines of a card |
| Compare and order by length or height | Things to `pick` with `tall` or `long`, and a `mark`: `color` the longest, or a `number` by each to order them | Strips as `pieces` to cut out and order; real things to stand side by side |
| Measure a length | A `ruler` with `measure`; a `scene` with a strip and blocks laid along it | Paper clips or cubes along a real thing; a `ruler` to print whole |
| Tell time; count money | A `clock`; `money`; either inside `match` or `pick` | Clocks or coins as `pieces` to match and sort |
| Collect and read data | A `tally`; a `pictograph` with `each`; a `bar_graph` with a `step`, on its side with `flat`, or with two bars to a name and a `legend`; a `line_plot`; a `circle_graph`; a `box_plot` over its `scale`; a `table` with `headers` | Real things to sort and count; a tally kept by the group; a `bar_graph` with every bar at 0 and a `top`, printed whole to fill in |
| Plot points and graph a relationship | A `plane` with `points`, `segments`, `lines` or `curves`, and names for its `axes`; a `table` of values beside it | An empty `plane` printed whole to plot on |
| Name, measure and reason about angles, circles and other figures | A `protractor` with an angle to read, or bare for the child to draw one; a `scene` with an `arc` and its `rays`, a `polygon`, a `circle` and a `dot`, which a `mark` can circle; a `shape` with `sides` | Paper to fold and a real protractor; the faces of a net, each a `polygon` in a `scene`, printed whole to cut out and fold |
| Find a fraction or an equal share | `shaded`; a `strip`; a `line` with `points` | Strips to cut and fold |
| Find area, sides or volume | A `shape` with `grid` or `sides`; a `box` with `fill`; a `solid` with its `radius`, `height`, `slant` or `base` written on it | Tiles and cubes; cans, cones and balls to measure |
| Graph an inequality, or show which numbers fit | A `line` with `shade`; or a bare `line`, with the `shade` in the `key_figure` | A number line taped to the floor to stand on |
| Reason about chance | A `spinner`, whose parts a `check` can count | The `spinner` printed whole, with a tally of the spins |
| Explain, draw, or give an example of their own | An `open` problem with `look_for` lines; a `key_figure` for a finished drawing | The questions to `ask`, and what to `watch` for, on a card |

A check works the answer out from the picture wherever it can (`figure`), so the key cannot disagree with what is
drawn.

## When no tool fits

Before saying the kit cannot do something, try these in order.

1. **Put settings together.** Most activities are a picture, a way to answer and a direction: "Color the tallest
   candle" is things to pick from, heights, and a mark that colors.
2. **A scene.** Set things, labels and lines down where you want them, at any size and turned: a balance, shelves,
   a map of a room, two shapes that make a third. A scene draws geometry too, exactly: a shape through its
   corners, a circle by its radius, an arc for an angle, a dot for a point.
3. **A thing of your own.** Draw the dinosaur, the candle or the cupcake in the pack from a few flat shapes.
4. **An open problem.** The child draws or explains, and the key says what to look for.
5. **An activity card.** What paper cannot show, an adult can lead with real things.

Then say plainly what is left. Today the kit does not draw these from their numbers: a stem-and-leaf plot (a
`table` holds one), a solid that leans or is cut, or two solids joined into one. A scene can draw some of them from a polygon,
a circle, an arc, lines and labels. Then every part is placed by you and not by the data, so work each position out
by running code, look at the page, and tell the teacher the picture was placed by hand. If it cannot be drawn
well, say what the kit cannot make and offer the nearest thing it can.

## Check it and hand over

- Every answer on a sheet has a check that works it out, and the page runs each check when it opens.
- No program checks an activity card, a page to print, an open problem, the wording of anything, or whether a
  child of that age can do what is asked. Build the page, look at every picture, and say which parts no program
  checked.
- A standard cited in `[[standard]]` is printed as given. Say so, and ask the teacher to confirm the code and the
  wording against their document.
- Say what the materials practise and which part of the standard they do not reach. One sheet rarely covers a
  whole standard.

## Sources

Checked in December 2026: the journal records against Crossref, and each finding above against the guide, the
overview or the page itself. The three board-game studies are reported here as the overview describes them.

- Centers for Disease Control and Prevention, Learn the Signs. Act Early. (2026). *Milestones by 4 years* and
  *Milestones by 5 years*, as the pages read in December 2026.
  https://www.cdc.gov/act-early/milestones/4-years.html
- Florida Division of Early Learning, Florida Department of Education. (2017). *Florida Early Learning and
  Developmental Standards: 4 Years Old to Kindergarten*, Mathematical Thinking.
  https://flbt5.floridaearlylearning.com/standards.html
- Frye, D., Baroody, A. J., Burchinal, M., Carver, S. M., Jordan, N. C., & McDowell, J. (2013). *Teaching math to
  young children: A practice guide* (NCEE 2014-4005). Institute of Education Sciences, U.S. Department of
  Education. https://ies.ed.gov/ncee/wwc/PracticeGuide/18
- Ramani, G. B., & Siegler, R. S. (2008). Promoting broad and stable improvements in low-income children's
  numerical knowledge through playing number board games. *Child Development*, 79(2), 375–394.
  https://doi.org/10.1111/j.1467-8624.2007.01131.x
- Siegler, R. S. (2009). Improving the numerical understanding of children from low-income families. *Child
  Development Perspectives*, 3(2), 118–124. https://doi.org/10.1111/j.1750-8606.2009.00090.x
- Siegler, R. S., & Ramani, G. B. (2008). Playing linear numerical board games promotes low-income children's
  numerical development. *Developmental Science*, 11(5), 655–661. https://doi.org/10.1111/j.1467-7687.2008.00714.x
- Siegler, R. S., & Ramani, G. B. (2009). Playing linear number board games, but not circular ones, improves
  low-income preschoolers' numerical understanding. *Journal of Educational Psychology*, 101(3), 545–560.
  https://doi.org/10.1037/a0014239
