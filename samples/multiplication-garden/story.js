// Rows of plants: a story lesson for multiplying equal rows (grade 3, MA.3.NSO.2.2 and MA.3.AR.1.1).
// The gap: the student adds the number of rows and the number in each row, so 4 rows of 6 comes out as 10.
// The world does the teaching: a garden bed seen from above is an array. Watering row by row counts by sixes,
// and two rows already pass 10. One colour per number: 4 (the rows) is blue, 6 (in each row) is green.
export default function story(S) {
  const { F, span, clamp, lerp, ease } = S;
  const ROWS = 4, PER = 6;

  /* ---------- every number, checked before it is shown ---------- */
  const total = F(ROWS).mul(PER);
  S.confirm(F(ROWS + PER).eq(F(10)), "the sign's sum: 4 + 6 = 10");
  S.confirm(F(PER).add(PER).gt(F(10)), "two rows already make 12, more than 10");
  S.confirm([1, 2, 3, 4].every((r) => F(PER).mul(r).eq(F([6, 12, 18, 24][r - 1]))), "counting by sixes: 6, 12, 18, 24");
  S.confirm(F(PER).add(PER).add(PER).add(PER).eq(total), "6 + 6 + 6 + 6 = 24");
  S.confirm(total.eq(F(24)), "4 × 6 = 24");
  S.confirm(F(PER).mul(ROWS).eq(total), "6 × 4 = 24: the same garden counted by columns");
  S.confirm([1, 2, 3, 4, 5, 6].every((c) => F(ROWS).mul(c).eq(F(4 * c))), "counting by fours: 4, 8, 12, 16, 20, 24");

  /* ---------- colour = concept ---------- */
  const C = {
    rows: "#2C64A8", per: "#2F8F46", wrong: "#C23B2E", ink: "#26221E", white: "#FFFFFF",
    lawn: "#8CC66B", lawnDark: "#7AB45B", soil: "#8A5A3B", furrow: "#6E4529", leaf: "#4E9A3A", leafLight: "#7CC35E",
    seed: "#4A3020", board: "#3E4A3A", frame: "#7A5434", can: "#7F8C99", water: "#6FB4E6", petal: ["#F2B632", "#E8737A", "#B98AE0", "#FFFFFF"],
  };

  /* ---------- the garden, seen from above (1280 x 720 at zoom 1) ---------- */
  const BED = { x: 320, y: 170, w: 640, h: 400 };
  const rowY = (r) => 230 + r * 95, colX = (c) => 390 + c * 90;
  const SEED_AT = (r, c) => (r === 0 ? 2.0 + c * 0.22 : 4.0 + (r - 1) * 0.7 + c * 0.08);
  const WATER = [[18.0, 0], [21.0, 1], [27.6, 2], [30.0, 3]];          // when the can passes along each row
  const sproutAt = (r, c) => { const w = WATER.find((x) => x[1] === r); return w ? w[0] + 0.3 + c * 0.25 : 1e9; };
  const tallyAt = (r) => sproutAt(r, PER - 1) + 0.5;                  // the row's running total lands on its tag
  const SIGN = { x: 1010, y: 170, w: 250, h: 330 };
  const R = S.rng(5);
  const TUFTS = Array.from({ length: 70 }, () => ({ x: R() * 1500 - 100, y: R() * 720, ph: R() * 6.28 }));
  const FLOWERS = Array.from({ length: 26 }, (_, i) => ({ x: 40 + i * 50 + R() * 20, y: i % 2 ? 640 + R() * 40 : 80 + R() * 40, c: C.petal[i % 4], ph: R() * 6.28 }));
  const FLYERS = [{ cx: 200, cy: 380, rx: 140, ry: 90, sp: 0.35, c: "#F2B632" }, { cx: 1150, cy: 600, rx: 120, ry: 60, sp: 0.5, c: "#E8737A" }];

  function lawn(g, a) {
    g.fillStyle = C.lawn; g.fillRect(-400, -300, 2100, 1400);
    for (const t of TUFTS) {
      const sway = Math.sin(a * 1.6 + t.ph) * 3;
      g.fillStyle = C.lawnDark;
      for (const dx of [-4, 0, 4]) { S.poly(g, [[t.x + dx - 2, t.y + 6], [t.x + dx + sway, t.y - 8], [t.x + dx + 2, t.y + 6]]); }
    }
    for (const f of FLOWERS) {                                       // a border of flowers, bobbing
      const bob = Math.sin(a * 2 + f.ph) * 2;
      g.fillStyle = f.c; for (let k = 0; k < 5; k++) { const ang = k * 1.2566 + a * 0.2; S.circle(g, f.x + Math.cos(ang) * 8, f.y + bob + Math.sin(ang) * 8, 7); }
      g.fillStyle = "#F7E37A"; S.circle(g, f.x, f.y + bob, 5);
    }
  }
  function cloudShadows(g, a) {                                      // shadows of clouds drifting over the garden
    g.save(); g.fillStyle = "rgba(30,60,30,0.10)";
    for (const [x0, y, r] of [[0, 260, 150], [700, 520, 190]]) {
      const x = ((x0 + a * 14) % 1900) - 300;
      g.beginPath(); g.ellipse(x, y, r * 1.4, r, 0, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }
  function bed(g) {
    g.fillStyle = C.frame; S.rrect(g, BED.x - 12, BED.y - 12, BED.w + 24, BED.h + 24, 26);
    g.fillStyle = C.soil; S.rrect(g, BED.x, BED.y, BED.w, BED.h, 20);
    g.fillStyle = C.furrow; for (let r = 0; r < ROWS; r++) { S.rrect(g, 344, rowY(r) - 14, 552, 28, 14); }
  }
  function seedsAndSprouts(g, t, a) {
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < PER; c++) {
      const x = colX(c), y = rowY(r), seed = ease.backOut(span(t, SEED_AT(r, c), 0.3)), grow = ease.backOut(span(t, sproutAt(r, c), 0.5));
      if (seed > 0 && grow < 0.5) { g.fillStyle = C.seed; S.circle(g, x, y, 5 * seed); }
      if (grow <= 0) { continue; }
      g.save(); g.translate(x, y); g.rotate(Math.sin(a * 1.8 + r + c * 0.7) * 0.08); g.scale(grow, grow);
      g.fillStyle = C.leaf; S.rrect(g, -3, -26, 6, 28, 3);
      g.fillStyle = C.leafLight; S.poly(g, [[0, -22], [-26, -34], [-30, -22], [-12, -16]]); S.poly(g, [[0, -24], [26, -38], [30, -26], [12, -18]]);
      g.restore();
    }
  }
  function can(g, t) {                                                // the watering can passes along a row, raining
    for (const [t0, r] of WATER) {
      const p = span(t, t0 - 0.3, 2.0);
      if (p <= 0 || p >= 1) { continue; }
      const x = lerp(330, 960, ease.smooth(p)), y = rowY(r) - 70;
      g.save(); g.globalAlpha = clamp(p * 6) * clamp((1 - p) * 6);
      g.fillStyle = C.water;
      for (let k = 0; k < 7; k++) { const q = (t * 3 + k / 7) % 1; S.circle(g, x - 46 + k * 5, y + 30 + q * 46, 3); }
      g.fillStyle = C.can; S.rrect(g, x - 20, y - 26, 64, 46, 10);
      S.poly(g, [[x - 18, y - 10], [x - 58, y + 20], [x - 50, y + 26], [x - 14, y + 6]]);
      g.fillStyle = "#5E6B77"; S.rrect(g, x + 2, y - 44, 26, 12, 6);
      g.restore();
    }
  }
  // Row markers (how many rows: blue) on the left, and each row's running total on a tag at the right.
  function markers(g, t) {
    for (let r = 0; r < ROWS; r++) {
      const p = ease.backOut(span(t, 4.6 + r * 0.5, 0.4));
      if (p <= 0) { continue; }
      g.save(); g.translate(290, rowY(r)); g.scale(p, p); g.fillStyle = C.rows; S.circle(g, 0, 0, 20); g.restore();
      if (p > 0.98) { S.words(g, String(r + 1), 290, rowY(r), 22, C.white, "center", 700); }
      const tag = ease.backOut(span(t, tallyAt(r), 0.45)) * (1 - span(t, 45.0, 0.3));
      if (tag > 0) {
        g.save(); g.translate(932, rowY(r)); g.scale(tag, tag); g.fillStyle = "#FFF8E6"; S.rrect(g, -24, -20, 48, 40, 9); g.restore();
        if (tag > 0.98) { S.words(g, String(PER * (r + 1)), 932, rowY(r), 24, C.per, "center", 700); }
      }
    }
    const brace = ease.smooth(span(t, 7.0, 0.6)) * (1 - span(t, 17.0, 0.3));   // "6 in each row" over the first row
    if (brace > 0) {
      g.save(); g.globalAlpha = brace; g.fillStyle = C.per;
      g.fillRect(352, 196, 536 * ease.expoOut(brace), 4); g.fillRect(352, 190, 4, 12); g.fillRect(884, 190, 4, 12);
      g.restore();
      S.words(g, S.lang === "es" ? "6 en cada fila" : "6 in each row", 620, 184, 20, C.per);
    }
  }
  // Step 6: the same garden counted by columns. Each column lights up and its running total lands below.
  function columns(g, t) {
    for (let c = 0; c < PER; c++) {
      const on = span(t, 47.6 + c * 0.55, 0.35) * (1 - span(t, 61.0, 0.4));
      if (on <= 0) { continue; }
      g.save(); g.globalAlpha = 0.32 * on; g.fillStyle = "#DCEBFF"; S.rrect(g, colX(c) - 38, 200, 76, 360, 12); g.restore();
      const tag = ease.backOut(span(t, 47.8 + c * 0.55, 0.4)) * (1 - span(t, 61.0, 0.4));
      if (tag > 0.98) { S.words(g, String(ROWS * (c + 1)), colX(c), 602, 24, C.rows, "center", 700); }
    }
  }
  // The garden sign: where the arithmetic is written.
  function sign(g, t) {
    g.fillStyle = C.frame; S.rrect(g, SIGN.x + SIGN.w / 2 - 6, SIGN.y + SIGN.h - 4, 12, 70, 4);
    S.rrect(g, SIGN.x - 10, SIGN.y - 10, SIGN.w + 20, SIGN.h + 20, 14);
    g.fillStyle = C.board; S.rrect(g, SIGN.x, SIGN.y, SIGN.w, SIGN.h, 8);
    const H = 56, X = SIGN.x + 18, line = (n) => SIGN.y + 48 + n * 78;
    const row = (keys, y, t0, dur, alphaOf) => {
      let x = X, total = 0; for (const k of keys) { total += S.mathWidth(k, H) + 8; }
      for (const k of keys) {
        S.math(g, k, x, y, H, { reveal: t0 === null ? 1 : (span(t, t0, dur) * total - (x - X)) / S.mathWidth(k, H), alpha: alphaOf ? alphaOf(k) : 1 });
        x += S.mathWidth(k, H) + 8;
      }
      return total;
    };
    // Line 1: the sign's claim, later crossed out.
    const w1 = row(["four", "plus", "six", "eq", "ten"], line(0), 10.0, 1.6);
    if (t > 24.6) {
      const x = ease.expoOut(span(t, 24.6, 0.4));
      g.save(); g.strokeStyle = C.wrong; g.lineWidth = 5; g.lineCap = "round";
      const tx = X + w1 - S.mathWidth("ten", H) - 4, ty = line(0);
      g.beginPath(); g.moveTo(tx, ty - 18); g.lineTo(tx + 36 * x, ty - 18 + 36 * x); g.moveTo(tx + 36, ty - 18); g.lineTo(tx + 36 - 36 * x, ty - 18 + 36 * x); g.stroke(); g.restore();
    }
    if (t > 37.6) { row(["sixes", "eq", "n24"], line(1), 37.6, 1.6); }
    if (t > 40.0) {
      const p = ease.smooth(span(t, 40.0, 0.9));                     // 6 + 6 + 6 + 6 turns into 4 × 6
      row(["four", "times", "six", "eq", "n24"], line(2), 40.0, 1.4);
      if (p < 1) { g.save(); g.globalAlpha = 0.35 * Math.sin(p * Math.PI); g.fillStyle = C.per; S.rrect(g, X - 6, line(1) - 26, SIGN.w - 32, 52, 10); g.restore(); }
    }
    if (t > 54.0) { row(["six", "times", "four", "eq", "n24"], line(3), 54.0, 1.4); }
  }
  function sunflowers(g, a) {                                        // two tall sunflowers by the sign, swaying
    for (const [x, y, h, ph] of [[985, 600, 150, 0], [1300, 470, 190, 1.7]]) {
      g.save(); g.translate(x, y); g.rotate(Math.sin(a * 1.3 + ph) * 0.06);
      g.fillStyle = C.leaf; S.rrect(g, -4, -h, 8, h, 4); S.poly(g, [[0, -h * 0.45], [-30, -h * 0.6], [-6, -h * 0.38]]);
      g.fillStyle = "#F2B632"; for (let k = 0; k < 10; k++) { const ang = k * 0.628 + a * 0.1; S.circle(g, Math.cos(ang) * 22, -h + Math.sin(ang) * 22, 11); }
      g.fillStyle = "#6B4423"; S.circle(g, 0, -h, 15); g.restore();
    }
  }
  function flyers(g, a) {                                              // two butterflies, always about
    for (const f of FLYERS) {
      const ang = a * f.sp, x = f.cx + Math.cos(ang) * f.rx, y = f.cy + Math.sin(ang * 2) * f.ry, flap = 0.35 + 0.65 * Math.abs(Math.sin(a * 9));
      g.save(); g.translate(x, y); g.fillStyle = f.c;
      S.poly(g, [[0, 0], [-18 * flap, -14], [-16 * flap, 6]]); S.poly(g, [[0, 0], [18 * flap, -14], [16 * flap, 6]]);
      g.fillStyle = C.ink; g.fillRect(-1.5, -8, 3, 14); g.restore();
    }
  }

  return {
    look: "paper",
    beats: [
      { dur: 9, en: "A gardener is planting a new bed: 4 rows, with 6 seeds in each row.",
        es: "Una jardinera siembra un cantero nuevo: 4 filas, con 6 semillas en cada fila." },
      { dur: 8, en: "The garden sign says 4 + 6 = 10 seeds. Is that right?",
        es: "El letrero del huerto dice 4 + 6 = 10 semillas. ¿Es correcto?" },
      { dur: 10, en: "Water the first row: 6 sprouts. Water the second: 12 already, more than 10, and two rows are still dry. So 4 + 6 can't be right.",
        es: "Riega la primera fila: 6 brotes. Riega la segunda: ya son 12, más de 10, y quedan dos filas secas. Así que 4 + 6 no puede ser." },
      { dur: 9, en: "Keep watering and counting by sixes: 6, 12, 18, 24. There are 24 plants.",
        es: "Sigue regando y contando de seis en seis: 6, 12, 18, 24. Hay 24 plantas." },
      { dur: 10, en: "4 rows of 6 is 6 + 6 + 6 + 6. That is 4 times 6: 4 × 6 = 24.",
        es: "4 filas de 6 es 6 + 6 + 6 + 6. Eso es 4 por 6: 4 × 6 = 24." },
      { dur: 10, en: "Count the same garden by columns: 6 columns, with 4 plants in each. 6 × 4 is 24 too.",
        es: "Cuenta el mismo huerto por columnas: 6 columnas, con 4 plantas en cada una. 6 × 4 también es 24." },
      { dur: 8, en: "Multiply the rows by how many are in each row. Adding 4 + 6 counts one row and the row markers, not every plant.",
        es: "Multiplica las filas por cuántas hay en cada fila. Sumar 4 + 6 cuenta una fila y los marcadores, no todas las plantas." },
    ],
    camera: [
      [0, 700, 360, 1.0], [1.4, 700, 360, 1.0], [3.0, 640, 370, 1.2],              // push in to the bed
      [9.0, 640, 370, 1.2], [10.0, 1135, 320, 1.6],                                // glide to the sign
      [17.0, 1135, 320, 1.6], [18.0, 700, 360, 1.0],                               // back to the whole garden
      [36.4, 700, 360, 1.0], [37.4, 1135, 330, 1.6],                               // the sign: the fix
      [46.0, 1135, 330, 1.6], [47.2, 700, 360, 1.0],                               // the garden, counted by columns
      [58.0, 700, 360, 1.0], [61.0, 690, 360, 0.94, "longTail"],                   // a slow pull out
    ],
    math: {
      four: ["4", "#8CB8F0"], six: ["6", "#8FD99E"], plus: ["+", C.white], eq: ["=", C.white], times: ["\\times", C.white],
      ten: ["10", "#F28C82"], sixes: ["6+6+6+6", "#8FD99E"], n24: ["24", C.white],
    },
    draw(g, t, a, lang, cam) {
      S.lang = lang;
      g.fillStyle = C.lawn; g.fillRect(0, 0, 1280, 720);
      S.layer(g, cam, 1, () => {
        lawn(g, a); cloudShadows(g, a); bed(g); seedsAndSprouts(g, t, a); columns(g, t); can(g, t); markers(g, t); sunflowers(g, a); sign(g, t); flyers(g, a);
      });
    },
  };
}
