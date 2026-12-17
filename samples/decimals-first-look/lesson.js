// The decimals the lesson writes are worked out by the Rust engine when the page is built, and each claim it makes is a
// fact the engine confirms. Each fraction it shows counts the strips it shaded, so a picture that disagrees with its
// decimal would put a false equation on the stage, and the build would stop there.
export const checked = {
  values: {
    three: ["3/10", "decimal"],
    six: ["6/10", "decimal"],
    eight: ["8/10", "decimal"],
  },
  facts: [
    ["10 * (1/10) == 1", "Ten equal tenths make one whole."],
    ["1/10 + 2/10 == 3/10", "One shaded tenth and two more shaded tenths make three tenths."],
    ["3/10 == 0.3", "Three tenths is written 0.3."],
    ["6/10 == 0.6", "Six shaded strips out of ten equal strips cover 0.6 of the square."],
    ["8/10 == 0.8", "Eight tenths is written 0.8."],
  ],
};

export default async function lesson(k, M) {
  const { colors, values } = k;
  const parts = 10;
  const side = 5;
  const left = -5.5;
  const width = side / parts;
  const center = [left + side / 2, 0, 0];
  const heading = async (text) => (await k.label(text, { size: 32 })).moveTo([3, 1.35, 0]);
  const math = async (tex) => (await k.tex(tex, { size: 1.75 })).moveTo([3, -0.1, 0]);
  const fraction = (count) => "\\frac{" + count + "}{" + parts + "}";

  // The outline stays in place while ink is added inside individual strips.
  function shade(columns) {
    return columns.map((column) => {
      const ink = new M.Rectangle({ width: width - 0.045, height: side - 0.06, strokeWidth: 0 });
      ink.setFill(colors.accent, 1).moveTo([left + (column + 0.5) * width, 0, 0]);
      return k.decorate(ink);
    });
  }

  const whole = new M.Square({ sideLength: side, color: colors.ink, strokeWidth: 4 }).moveTo(center);
  let title = await heading("One whole square");
  let value = await math("1");
  await k.play(new M.Create(whole), new M.FadeIn(title), new M.FadeIn(value));
  await k.say("Trace the outside of this square with your finger. The entire square counts as one whole. How could we describe just a piece of it?");

  const cuts = new M.VGroup();
  for (let i = 1; i < parts; i++) {
    const x = left + i * width;
    cuts.add(new M.Line({ start: [x, -side / 2, 0], end: [x, side / 2, 0], color: colors.ink, strokeWidth: 2 }));
  }
  k.decorate(cuts);
  await k.show(cuts, "create");
  await k.say("Run your finger across the square and count the spaces between the lines. There are ten strips. Each is the same size, and together they still make one whole.");

  const first = shade([0]);
  await k.play(new M.FadeOut(title), new M.FadeOut(value), new M.FadeIn(first[0]));
  title = await heading("One tenth");
  value = await math(fraction(first.length));
  await k.play(new M.FadeIn(title), new M.FadeIn(value));
  await k.say("One of the ten equal strips is shaded. We call that one tenth. In the fraction, the bottom 10 counts all the equal strips. The top 1 counts the shaded strip.");

  const twoMore = shade([1, 2]);
  const shaded = first.length + twoMore.length;
  for (const strip of twoMore) { await k.show(strip, "fade", { duration: 0.35 }); }
  await k.play(new M.FadeOut(title));
  title = await heading("Three tenths");
  await k.show(title, "fade");
  value = await k.morph(value, await math(fraction(shaded)));
  await k.say("Count the shaded strips now. One, two, three. The top number becomes 3. The bottom stays 10 because the whole still has ten equal parts. We read this fraction as three tenths.");

  const decimal = values.three.text;
  value = await k.morph(value, await math(fraction(shaded) + " = " + decimal));
  await k.say("There is another way to write three tenths. It uses a decimal point, the little dot in 0.3. Look at the square. The shaded amount stayed exactly the same.");

  value = await k.morph(value, await math(decimal));
  const meaning = (await k.label("0 wholes     3 tenths", { size: 27 })).moveTo([3, -1.4, 0]);
  await k.show(meaning, "fade");
  await k.say("The 0 tells us we have shaded zero whole squares. The first place to the right of the point counts tenths. The 3 in that place means three shaded tenths.");

  await k.play(...[title, value, meaning, ...first, ...twoMore].map((item) => new M.FadeOut(item)));
  const fresh = shade([0, 1, 3, 5, 7, 8]);
  title = await heading("Read the picture");
  await k.play(new M.FadeIn(title), ...fresh.map((strip) => new M.FadeIn(strip)));
  await k.say("Your turn. The shaded strips are spread out. Count them. How many tenths are shaded? Say the fraction and write the decimal before you look at the next step.");

  value = await math(fraction(fresh.length) + " = " + values.six.text);
  await k.show(value);
  await k.say("Six strips are shaded. Each is one tenth, wherever it sits in the square. Six tenths is 6 over 10, which we can write as 0.6.");

  await k.play(...[title, value, ...fresh].map((item) => new M.FadeOut(item)));
  title = await heading("Draw the decimal");
  const target = values.eight.text;
  value = await math(target);
  await k.play(new M.FadeIn(title), new M.FadeIn(value));
  await k.say("Now go the other way. Draw a square for one whole and split it into ten equal strips. Shade enough to show 0.8. How did the digit after the point guide you?");

  const drawing = shade([0, 1, 2, 3, 4, 5, 6, 7]);
  await k.play(...drawing.map((strip) => new M.FadeIn(strip)));
  await k.morph(value, await math(target + " = " + fraction(drawing.length)));
  await k.say("The 8 tells you to shade eight tenths. Check your drawing. Are there ten equal strips in all and eight shaded? You can shade any eight. They cover the same amount.");
}
