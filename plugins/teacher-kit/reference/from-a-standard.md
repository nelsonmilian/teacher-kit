# From a standard to what to make

A teacher brings a standard: Florida's, another state's, Common Core, a pre-K framework, another country's
curriculum, or a goal their school wrote. This page goes from its words to the materials that serve it. It does
not tell anyone how to teach. It says what the kit can make for each thing a standard asks of a child, so that you
can offer the teacher choices and build the one they pick.

The kit is a set of tools that combine. The table below is a starting place, not a list of the only things
possible: put settings together to make what the standard and the teacher describe.

## 1. Get the standard's own words

Work from the wording, not from a memory of it.

The kit has the standards of some frameworks in catalogs: `lookup.py frameworks` lists them, each by the id a file
cites it under. A pack or a plan in `format_version = 2` cites a catalog's codes in `[cite]`, under the framework's
id; the kit checks each code against the catalog and links it to its source on the page.

- **Florida's B.E.S.T. mathematics, kindergarten to high school** (`us-fl.best-math-2025`): `lookup.py
  benchmark WORDS --grade N` prints the codes with a one-line description, and `lookup.py links CODE` what each builds on and
  leads to. The search also gives each benchmark's Access Points, for students taught on Florida's alternate
  standards, and Florida's thinking and reasoning practices (`lookup.py benchmark MTR`). All three are cited under
  the same id; a practice is cited beside a standard.
- **Florida's standards for four-year-olds** (`us-fl.early-learning-math-2017`): `lookup.py benchmark WORDS
  --grade PK` prints the 23 Mathematical Thinking standards for age 4 to kindergarten (Florida Division of Early
  Learning 2017). `lookup.py links CODE` gives what each builds on, as this project judges it: Florida publishes no
  links between them.
- **California, Massachusetts and Texas** (`us-ca.ccssm-2013`, `us-ma.frameworks-math-2017`,
  `us-tx.teks-math-2025`): `lookup.py benchmark WORDS --framework ID --grade N` prints the codes with their wording.
  A page prints California's and Massachusetts' codes and links and not their wording, whose terms are not settled.
  Cite the edition the teacher works to: another edition of a framework is not one the kit has.
- **Any other standard:** ask the teacher for its wording, or for the document, and cite it in a `[[standard]]`
  table: its code if it has one, whose it is, and its text. The kit holds no list of these and no program checks
  one, so never write a code or a wording from memory. A code that looks right and is wrong sends the teacher to
  the wrong standard. When the teacher only describes what they need, write their words as the text and leave the
  code out.

A pack or a plan says `format_version = 2` first. One that does not, or that still cites in format version 1's
`benchmarks` and `practices`, is refused with what to write in `[cite]` instead.

`pack-format.md` shows `[cite]` and the table under "Standards"; a plan takes the same.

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
  on. `lookup.py links` does the same for one of Florida's standards for four-year-olds, from this project's own
  links. For any other standard, ask the teacher what the children can already do.

## 3. Choose what to make

These are the forms the kit makes. Say which would fit and why in a few plain lines, and let the teacher choose.

| Form | What it is | It suits |
| --- | --- | --- |
| An activity card, with pages to print | A card for the adult who leads it, and cards, boards or mats to print (`pack-format.md`, "Things to do and things to print") | Acts that happen with things in the hands: counting out, building, sorting, moving along a path, measuring real things, talking. The youngest children. Small groups and centers. |
| A sheet for young children | One direction read aloud and a large picture, answered by circling, coloring, crossing out, joining, drawing or writing one numeral | Children who do not read yet, once they have done the thing with objects. A quick look at what a child can do alone. |
| A worksheet | Problems with a grid to work in, a worked example and a key (`worksheet-types.md` lists the kinds) | Children who read: practice, review, a problem to try first. |
| A lesson to present | An animated lesson or a story lesson, shown by the teacher | Introducing an idea to a group. |
| A lesson plan | The steps, the minutes, the questions and a quick check (`lesson_plan.py --schema` lists the methods) | Planning the whole lesson, with or without any printed page. |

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
| Count how many | `objects` in a `row`, then with `scatter`, and a group of 0 as an empty plate; a `ten_frame`; a `tally`; `dice`, a `domino`, `fingers`, `beads` or a `cube_train`; `choices` or a numeral to write | Real things to count; a `path` to walk a marker along; dice and dominoes |
| Write numerals; count on and back | A numeral to `trace`; a `path` with numbers `missing`, counting on or back with `from` and `step`; a `pattern` of numbers | A number path on the floor; numerals in sand |
| Find how a pattern grows | `growing` figures of tiles with `"?"` for the next; a `table` of the figure and its tiles | Square tiles or cubes to build each figure |
| Count out a group | `objects` with `mark` and `any` ("Color 3 apples"); an `open` problem to draw so many | A `five_frame` or `ten_frame` to print whole (`cut` false) and fill with counters |
| Read and write numerals, and tie each to its amount | `match` numerals to groups; a `path` with `missing` numbers to write | Cards to match: numerals, a `label` for each number word, and dots |
| Count on, skip count and see a pattern in numbers | A `number_chart` with `missing` numbers to write, or with a pattern in `shade` | A `number_chart` printed whole as a board to count along |
| Know what comes next, before and after | A `path` or a `line` with numbers left out; things to `pick` with a `number` to write by each | A `path` as a board, with a `spinner` to say how far to move; number cards to put in order |
| Compare two groups or two numbers | Two groups to `pick` between; `match` to pair them one to one | Two handfuls to pair off; cards to compare |
| Put together and take apart; add and subtract | A `bond`; a `ten_frame` in two colours; `objects` with some `crossed`; a `strip`; a `line` with `hops` | Two-colour counters; counters hidden under a cup; a `bond` printed whole as a mat |
| Work with tens and ones | `blocks`; a `ten_frame` with more `frames` | `blocks` as `pieces` to cut out and build numbers with |
| Copy, extend or fix a pattern | A `pattern` with a place left to draw in; one that shows every thing, with `ask = "unit"` to ring the part that repeats or `ask = "mistake"` to circle the thing that breaks it; `ring = "unit"` to show the part that repeats | Things in colours as `pieces`, to lay out and carry on |
| Name shapes, and tell a shape from what is not one | Things to `pick`, with a `mark` to circle, `cross` or `box` them; a `scene` with shapes of several sizes, turned | Shape cards to sort; shapes to find in the room |
| Sort and classify | Things to `pick` with a list for `mark`: circle one kind and cross out another, or color each kind a colour | Cards to sort onto a mat: a `scene` with a `label` over each side |
| Put shapes together, or share a shape into equal parts | `tiles` set side by side, pattern blocks or the pieces of a tangram, with `show = "outline"` for the shape to make and the tiles themselves on the key; `shaded`; a `shape` with `dashed` lines | Shapes as `pieces` to cut out and fit together; paper to fold |
| Use position words | A `scene` with a `mark` ("Circle what is under the tree"); scenes to `pick` between | Real things to place; the words to say, as the `ask` lines of a card |
| Compare and order by length or height | Things to `pick` with `tall` or `long`, and a `mark`: `color` the longest, or a `number` by each to order them | Strips as `pieces` to cut out and order; real things to stand side by side |
| Measure a length | A `ruler` with `measure`, and `as` for a real thing laid along it; a `span` of cubes or paper clips laid end to end under a thing; a ruler at its true size with `life_size` | Paper clips or cubes along a real thing; a `ruler` with `life_size` to print and cut out |
| Read a measuring tool | A `thermometer`, a `beaker` or a `dial` with its `scale`, read to the nearest mark; a `balance` with a `tilt`; a `line` that is `upright` | A real thermometer, jug or kitchen scale; a balance and things to weigh |
| Read a calendar | A `calendar` of a month with days `marked`; a check works out the day of the week of a date | The classroom calendar; a month as `pieces` to put in order |
| Tell time; count money | A `clock`, as a face or `as = "digital"`, with a.m. and p.m. or on a 24-hour clock; a `line` of times with `hops` for how long; `money` in dollars, euros or pounds, with `values = false` to name a coin by its look; either inside `match` or `pick` | Clocks or coins as `pieces` to match and sort |
| Collect and read data | A `tally`; a `pictograph` with `each`, and part of a picture for what is left over; a `bar_graph` with a `step`, on its side with `flat`, with two bars to a name and a `legend`, `stacked` into one bar or drawn as a `share` of 100%, with bars below 0, or on a scale that starts above 0 with `from`; a `histogram` with its `edges`, and with `density` where the classes are of unequal width; a `line_graph`; a `line_plot`, two of them with `names`, or one of a few hundred values; a `stem_leaf` plot, or two back to back; a `circle_graph`; a `box_plot` over its `scale`, with its `outliers`, or several with `names`; a `normal_curve` with a `shade`; a `table` with `headers`, two-way with names on both sides; a `gantt` chart of jobs | Real things to sort and count; a tally kept by the group; a `bar_graph` with every bar at 0 and a `top`, printed whole to fill in |
| Plot points and graph a relationship | A `plane` with `points`, `segments`, `lines` or `curves`, and names for its `axes`; a `table` of values beside it | An empty `plane` printed whole to plot on |
| Graph and read a function, an equation or an inequality | A `plane` whose `curves` are drawn from the math: a function of x, an equation in x and y, a path traced as t goes on, a polar curve; `rays` and open or closed ends for pieces; `shade` for a region or an area; `rectangles`; a `slope_field`; axes in π, in fractions or with a log `scale`; graphs to `pick` between | A `plane` with its axes and no curve, printed whole to graph on |
| Work with angles in standard position and with polar coordinates | A `unit_circle` with one angle or with several; a `polar` grid with `points` and `curves` | A bare `unit_circle` chart to fill in |
| Decide where a function rises, falls or changes sign | A `sign_chart` with `signs = false` to fill in, and with `arrows` on the key | |
| Place points and vectors in space | `space` with `points` and `segments` | |
| Name, measure and reason about angles, circles and other figures | A `geometry` diagram built from its measures: triangles and polygons from sides and angles, lines against rays, circles with chords, tangents and sectors, with ticks, arrows, right-angle marks and names; a `protractor` with an angle to read, or bare for the child to draw one; a `shape` with `sides` | Paper to fold and a real protractor; a `net` printed whole to cut out and fold |
| Prove, construct, or reason from a diagram | A `geometry` diagram whose points the math engine works out: a midpoint, the foot of a perpendicular, where two lines or circles meet, a tangent, the arcs of a compass; `to_scale = false` for a sketch; a two-column proof, `prove` and `proof`, which the math engine reads line by line, with `proof_show` for the column the student writes | A compass and a straightedge |
| Classify shapes, find lines of symmetry, or say always, sometimes or never | A `shape` by its corners or by name, `shape = "hexagon"`, with `symmetry = true` on the key; a check with `Shape(...)`, `always(...)`, `claim(...)` or `divides(...)`, so the math engine decides the word | Shapes cut out to fold along their lines |
| Move a figure: translate, reflect, rotate, dilate | A `plane` with the figure as `segments` or points, its image on the key; a check with `image(points, moves...)` | Tracing paper over a grid |
| Compare similar figures and solids | Two figures in one `geometry` diagram, or a `solid` that is a `row` of two or three, at one scale | |
| Find a fraction or an equal share | `shaded` as a bar, a circle, a `grid` or another shape, with `unequal` parts to tell from equal ones; a `fraction_wall` to compare; a `strip`; a `line` with `points` | Strips to cut and fold; a fraction wall as `pieces` |
| Show a decimal or a percent | `shaded` hundredths, `"0.37"` or `"37%"`; a `line` with a `unit`; a double number line with `double` | A hundred grid to colour |
| Multiply by parts | An `area_model` of two numbers, two expressions or two fractions, its cells left to fill and worked out on the key; `as = "lattice"` for a lattice | Base-ten blocks laid out as a rectangle; algebra tiles |
| Find area, sides or volume | A `shape` with `grid` or `sides`; a `geometry` diagram with a region shaded and holes cut out of it; a `box` with `fill`, with any edges, with small cubes, with `water`, or two or three joined; a `solid` with its measures written on it, alone or in a `stack` | Tiles and cubes; cans, cones and balls to measure |
| Find surface area; fold and unfold solids | A `net` laid out from the solid's own measures; squares as a `net`, which the check's `folds(figure.net)` says fold into a cube or not; a pyramid with both slant heights | A `net` printed whole to cut out and fold |
| Count cubes and draw views | `cubes`, a solid of unit cubes by its layout, and each `view` of it | Real cubes to build from a view |
| Slice a solid, or turn a region into one | A `solid` with a `cut`, whose shape `cut(figure)` names; a `plane` whose shaded region is turned about a line with `revolve`, with a `slice` or a `shell`; `solid = "slices"`, a solid whose every slice is one shape | |
| Graph an inequality, or show which numbers fit | A `line` with `shade`; or a bare `line`, with the `shade` in the `key_figure` | A number line taped to the floor to stand on |
| Reason about chance | A `spinner` of up to 12 parts, equal or of the `sizes` given, whose parts a `check` can count; a `bar_graph` of the chance of each outcome; a `table` of every outcome of two dice; a `tree` with the chance on each branch, which `Tree(figure.tree)` multiplies along a way, and with `ends` on the key | The `spinner` printed whole, with a tally of the spins; a `tree` with no chances on it, to list the ways |
| Sort into sets, and reason about what sets share | A `venn` diagram of two or three sets with what each part holds `inside`, and the parts a statement names in `shade`; a `table` with `headers = "both"` for a Carroll diagram | Hoops on the floor and cards to sort into them |
| Add and subtract integers; model an expression or an equation | `chips` of the two signs, with zero `pairs` ringed on the key; `algebra_tiles` from an expression, the two sides of an equation on a mat with `as = "equation"`, or two factors and the tiles of their product with `as = "product"` | Two-colour counters; tiles as `pieces` to cut out |
| Find prime factors | A `factor_tree`, whole or with `blank` numbers to write in, which `primes(figure.factor_tree)` checks | |
| Say what a relation or a rule does | A `mapping` diagram of pairs, which `Relation(figure.mapping)` tests for a function; a `machine` with its rules, run forwards and backwards by `Machine(figure.machine)`, with one number or a list `in` and `out` | A box to be the machine, and cards to put through it |
| Match things that are equal | `match` with `as = "text"`: two columns of numbers or expressions, which `pairing(figure.match)` pairs off | Cards to pair |
| Find a shortest tree or way, or plan a project | A `network` of places and roads, with `highlight = "tree"` or `shortest` on the key, which the page finds; a `network` of jobs with `as = "jobs"`, and `critical` on the key | String between pins on a board |
| Work with truth values and circuits | A `circuit` drawn from its statement, a gate for each not, and, or, xor, nand and nor, with values on its `inputs` and a box for `out` | |
| See patterns in sums and in Pascal's triangle | A `number_pyramid` of bricks, each the sum of the two under it, `solved` on the key; `pascal` with numbers left `blank` or tinted with `highlight` | Bricks as `pieces` to fill in and stack |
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

Then say plainly what is left. A picture the kit does not draw from its numbers can sometimes be drawn as a scene,
from a polygon, a circle, an arc, lines and labels. Then every part is placed by you and not by the data, so work each position out
by running code, look at the page, and tell the teacher the picture was placed by hand. If it cannot be drawn
well, say what the kit cannot make and offer the nearest thing it can.

## Check it and hand over

- Every answer on a sheet has a check that works it out. `check_answers.mjs` runs each check, and `build_page.py` runs them
  again as it builds the page, which shows what they found.
- The math engine reads the math in every line of words, works out each equation of numbers there, and reads the LaTeX:
  `check_answers.mjs` says where one does not add up or will not print. A page to print that says `match` or `fair`
  has its sets and its spinners checked, and an open problem's key is held to its words. No program checks the
  wording of anything, what an activity or an open problem asks, or whether a child of that age can do what is
  asked. Build the page, look at every picture, and say which parts no program checked.
- A code in `[cite]` is checked against its framework's catalog; a standard cited in `[[standard]]` is printed as
  given. Say so, and ask the teacher to confirm a `[[standard]]` table's code and wording against their document.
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
