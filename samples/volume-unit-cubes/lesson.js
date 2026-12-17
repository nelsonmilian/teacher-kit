// Filling a box: a lesson on the volume of a right rectangular prism (grade 5, MA.5.GR.3.1 and MA.5.GR.3.2).
// The gap: the student adds the three edge lengths, so a 4 by 3 by 2 box comes out as 9 cubic units.
// The picture does the teaching: 9 unit cubes do not even cover the floor. The cubes are painted by a shader
// (k.shader), and every count it draws is one the Rust engine worked out when the page was built.

// Unit cubes in a box, seen from the front, a little above and to the right. uSize is length, width, height.
// The box fills one layer at a time, back row first, so each cube is painted over those behind and below it.
const CUBES = `
const vec2 DEPTH = vec2(0.5, 0.35);   // one unit back moves a point this far right and up

float segment(vec2 p, vec2 a, vec2 b) {
  vec2 ab = b - a;
  return length(p - a - ab * clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0));
}
vec2 corner(float x, float h, float d) { return vec2(x, h) + d * DEPTH; }
bool within01(vec2 v) { return all(greaterThanEqual(v, vec2(0.0))) && all(lessThanEqual(v, vec2(1.0))); }
float edgeGap(vec2 v, vec2 scale) { vec2 gap = min(v, 1.0 - v) * scale; return min(gap.x, gap.y); }

vec4 paint(vec2 at) {
  vec2 p = (at - uOrigin) / uUnit;    // in unit lengths, from the box's front bottom left corner
  float soft = fwidth(p.x);
  float thin = 0.02 / uUnit;
  float L = uSize.x, W = uSize.y, H = uSize.z;

  // Behind the cubes: the squares on the floor, and the three box edges that meet at the hidden back corner.
  float grid = 1e5;
  for (float x = 0.0; x <= L; x += 1.0) grid = min(grid, segment(p, corner(x, 0.0, 0.0), corner(x, 0.0, W)));
  for (float d = 0.0; d <= W; d += 1.0) grid = min(grid, segment(p, corner(0.0, 0.0, d), corner(L, 0.0, d)));
  vec3 hidden = vec3(0.0, 0.0, W);                                            // x, h, d of that corner
  float behind = min(segment(p, corner(hidden.x, hidden.y, hidden.z), corner(L, 0.0, W)),
                     min(segment(p, corner(hidden.x, hidden.y, hidden.z), corner(0.0, 0.0, 0.0)),
                         segment(p, corner(hidden.x, hidden.y, hidden.z), corner(0.0, H, W))));

  // The floor is tinted, so a square with no cube on it is plain to see.
  float back = p.y / DEPTH.y, along = p.x - back * DEPTH.x;
  vec3 color = along >= 0.0 && along <= L && back >= 0.0 && back <= W ? mix(uBack, uWire, 0.3) : uBack;
  color = mix(color, uWire, 0.75 * (1.0 - smoothstep(thin - soft, thin + soft, grid)));
  color = mix(color, uWire, 1.0 - smoothstep(thin - soft, thin + soft, behind));

  int across = int(L), perLayer = int(L) * int(W);
  for (int i = 0; i < int(ceil(uCount)); i++) {
    int layer = i / perLayer;
    float x = float(i % across);
    float d = W - 1.0 - float((i % perLayer) / across);                       // back row first
    float lift = float(i) < floor(uCount) ? 0.0 : (1.0 - fract(uCount)) * 1.2; // the newest cube drops in
    vec2 q = p - corner(x, float(layer) + lift, d);
    vec3 base = layer % 2 == 0 ? uLayerA : uLayerB;                            // layers take turns, to be counted
    float top = (q.y - 1.0) / DEPTH.y, side = (q.x - 1.0) / DEPTH.x;
    vec2 onTop = vec2(q.x - top * DEPTH.x, top);
    vec2 onSide = vec2(side, q.y - side * DEPTH.y);
    vec3 face;
    float gap;
    if (within01(q)) { face = base; gap = edgeGap(q, vec2(1.0)); }
    else if (within01(onTop)) { face = mix(base, vec3(1.0), 0.35); gap = edgeGap(onTop, vec2(1.0, DEPTH.y)); }
    else if (within01(onSide)) { face = base * 0.68; gap = edgeGap(onSide, vec2(DEPTH.x, 1.0)); }
    else { continue; }
    color = mix(face, uBack, 1.0 - smoothstep(thin - soft, thin + soft, gap));
  }

  // Over the cubes: the nine edges you can see on a box, so the cubes read as being inside it.
  float front = 1e5;
  for (float h = 0.0; h <= H; h += H) front = min(front, segment(p, corner(0.0, h, 0.0), corner(L, h, 0.0)));   // front face
  for (float x = 0.0; x <= L; x += L) front = min(front, segment(p, corner(x, 0.0, 0.0), corner(x, H, 0.0)));
  front = min(front, segment(p, corner(0.0, H, 0.0), corner(0.0, H, W)));                                       // top
  front = min(front, segment(p, corner(L, H, 0.0), corner(L, H, W)));
  front = min(front, segment(p, corner(0.0, H, W), corner(L, H, W)));
  front = min(front, segment(p, corner(L, 0.0, 0.0), corner(L, 0.0, W)));                                       // right side
  front = min(front, segment(p, corner(L, 0.0, W), corner(L, H, W)));
  // A dark rim around a light line, so the box stays clear against both the stage and the cubes.
  color = mix(color, uBack, 1.0 - smoothstep(2.6 * thin - soft, 2.6 * thin + soft, front));
  color = mix(color, uInk, 1.0 - smoothstep(1.2 * thin - soft, 1.2 * thin + soft, front));
  return vec4(color, 1.0);
}
`;

// The two boxes the lesson draws, as length, width and height, and the counts the Rust engine works out from them when
// the page is built. The cubes the lesson pours in, and the numbers it writes, come from those counts.
const BIG = [4, 3, 2], NEXT = [3, 2, 3];
export const checked = {
  values: {
    added: BIG.join(" + "),
    layer: BIG.slice(0, 2).join(" * "),
    volume: BIG.join(" * "),
    tower: NEXT.join(" * "),
  },
  facts: [
    ["4 + 3 + 2 == 9", "4 + 3 + 2 = 9"],
    ["4 * 3 - 9 == 3", "9 cubes leave 3 of the 12 floor squares empty."],
    ["4 * 3 == 12", "4 x 3 = 12 cubes in one layer"],
    ["12 * 2 == 24", "2 layers of 12 cubes = 24 cubes"],
    ["3 * 2 * 3 == 18", "3 x 2 x 3 = 18"],
  ],
};

export default async function lesson(k, M) {
  const { colors, values } = k;
  const unit = 1.05;
  const right = 3.6;

  // A box of the given length, width and height, with its front bottom left corner at [left, bottom] on the stage,
  // holding `count` cubes. `point` finds a place on the box: x along its length, h up, d back.
  function box([length, width, height], [left, bottom], size, count = 0) {
    const margin = 0.12;
    const wide = (length + 0.5 * width) * size + 2 * margin;
    const tall = (height + 0.35 * width + 1.2) * size + 2 * margin;   // 1.2: room for a cube dropping in
    const picture = k.shader({
      width: wide,
      height: tall,
      at: [left - margin + wide / 2, bottom - margin + tall / 2],
      inputs: { uCount: count, uUnit: size, uOrigin: [margin, margin], uSize: [length, width, height],
        uLayerA: colors.accent, uLayerB: colors.accent2, uWire: colors.muted, uInk: colors.ink, uBack: colors.background },
      code: CUBES,
    });
    const point = (x, h, d) => [left + (x + 0.5 * d) * size, bottom + (h + 0.35 * d) * size, 0];
    return { picture, point };
  }

  // The three edge lengths, written beside the edges they measure.
  async function edges({ point }, [length, width, height]) {
    const place = async (number, [x, y], dx, dy) => (await k.tex(String(number), { size: 1.2 })).moveTo([x + dx, y + dy, 0]);
    return [
      await place(length, point(length / 2, 0, 0), 0, -0.42),
      await place(height, point(0, height / 2, 0), -0.42, 0),
      await place(width, point(length, 0, width / 2), 0.4, -0.2),
    ];
  }

  const heading = async (...texts) => (await k.label(...texts, { size: 32 })).moveTo([right, 2.4, 0]);
  const math = async (tex, y = 0.5) => (await k.tex(tex, { size: 1.75 })).moveTo([right, y, 0]);

  const big = BIG;
  const crate = box(big, [-6.0, -2.0], unit);
  const bigEdges = await edges(crate, big);
  let title = await heading("Space inside");
  k.add(crate.picture);
  await k.play(...bigEdges.map((number) => new M.FadeIn(number)), new M.FadeIn(title));
  await k.say("This box is 4 units long, 3 units wide and 2 units tall. Its volume is the amount of space inside. How could we measure that space?");

  const one = box([1, 1, 1], [right - 1.05, -1.2], 1.4, 1);
  k.add(one.picture);
  const oneName = (await k.label("1 cubic unit", { size: 30 })).moveTo([right, -1.9, 0]);
  await k.show(oneName, "fade");
  await k.say("Here is a unit cube: 1 unit long, 1 wide and 1 tall. It takes up 1 cubic unit. Volume counts the unit cubes that fill the box, with no gaps and no overlaps.");

  k.remove(one.picture);
  await k.play(new M.FadeOut(oneName), new M.FadeOut(title));
  title = await heading("One idea: add");
  let sum = await math("4 + 3 + 2 = " + values.added.text);
  await k.play(new M.FadeIn(title), new M.Write(sum));
  await k.say("One idea is to add the three edge lengths: 4 plus 3 plus 2 makes 9. Let us put 9 unit cubes in the box and look.");

  await k.tween(crate.picture, { uCount: values.added.number }, { duration: 3 });
  await k.say("The 9 cubes do not even cover the floor. Three floor squares are still empty, and so is everything above. Adding measures lengths along the edges, not the space inside.");

  await k.play(new M.FadeOut(sum), new M.FadeOut(title));
  title = await heading("Fill one layer");
  await k.play(new M.FadeIn(title));
  await k.tween(crate.picture, { uCount: values.layer.number }, { duration: 1.5 });
  let product = await math("4 \\times 3 = " + values.layer.text);
  await k.show(product);
  await k.say("Now fill the floor: 3 rows with 4 cubes in each row. That is 4 times 3, so one layer holds 12 cubes.");

  await k.play(new M.FadeOut(title));
  title = await heading("Stack the layers");
  await k.show(title, "fade");
  await k.tween(crate.picture, { uCount: values.volume.number }, { duration: 3 });
  product = await k.morph(product, await math("12 \\times 2 = " + values.volume.text));
  await k.say("The box is 2 units tall, so a second layer fits exactly on the first. 2 layers of 12 cubes make 24 cubes.");

  product = await k.morph(product, await math("4 \\times 3 \\times 2 = " + values.volume.text));
  const rule = (await k.label("length × width × height", { size: 30 })).moveTo([right, -0.9, 0]);
  await k.show(rule, "fade");
  await k.say("Length times width counts one layer. Times height counts all the layers. So the volume is 24 cubic units.");

  await k.play(...[title, product, rule, ...bigEdges].map((item) => new M.FadeOut(item)));
  k.remove(crate.picture);
  const next = NEXT;
  const tower = box(next, [-5.2, -2.4], unit);
  const towerEdges = await edges(tower, next);
  title = await heading("Your turn");
  k.add(tower.picture);
  await k.play(...towerEdges.map((number) => new M.FadeIn(number)), new M.FadeIn(title));
  await k.say("Your turn. This box is 3 units long, 2 wide and 3 tall. How many cubes are in one layer? How many layers are there? Say the volume before the next step.");

  await k.tween(tower.picture, { uCount: values.tower.number }, { duration: 3 });
  await k.show(await math("3 \\times 2 \\times 3 = " + values.tower.text));
  await k.say("One layer holds 3 times 2, which is 6 cubes. There are 3 layers, so the volume is 18 cubic units.");
}
