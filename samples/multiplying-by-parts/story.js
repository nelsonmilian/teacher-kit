// Multiplying by parts: a story lesson at the chalkboard (grade 4, MA.4.NSO.2.2 and MA.4.NSO.2.5).
// The gap: the student multiplies each digit and writes the answers side by side, so 23 × 4 becomes 8 and 12: 812.
// The board does the teaching: an estimate shows 812 is far too big, then an area model splits 23 into 20 and 3,
// and the two parts are added. One colour per part: tens blue, ones yellow, the mistake pink.
// The teacher is drawn in ink (line-art figures, after line-art-animation); the board is chalk (after anidoodle).
export default function story(S) {
  const { F, span, clamp, lerp, ease } = S;

  /* ---------- every number, checked before it is shown ---------- */
  S.confirm(F(2).mul(4).eq(F(8)) && F(3).mul(4).eq(F(12)), "2 × 4 = 8 and 3 × 4 = 12");
  S.confirm(F(20).mul(4).eq(F(80)) && F(25).mul(4).eq(F(100)), "20 × 4 = 80 and 25 × 4 = 100");
  S.confirm(F(812).gt(F(100)), "812 is more than 100, far too big for 23 × 4");
  S.confirm(F(20).add(3).eq(F(23)), "23 = 20 + 3");
  S.confirm(F(80).add(12).eq(F(92)), "80 + 12 = 92");
  S.confirm(F(23).mul(4).eq(F(92)), "23 × 4 = 92");

  /* ---------- colour = concept, in chalk ---------- */
  const C = { chalk: "#F4F0E6", tens: "#A9D3E8", ones: "#F6E6A4", wrong: "#F3A6B8", wall: ["#EFE2C8", "#E2CDA6"], floor: "#B98654" };

  /* ---------- the classroom (1280 x 720 at zoom 1; floor at y 600) ---------- */
  const FLOOR = 600, BOARD = { x: 300, y: 90, w: 880, h: 420 };
  const AREA = { x: 370, y: 372, h: 104, tens: 360, ones: 54 };     // 20 and 3, at the same scale
  const TIGHT = { strut: false };      // 20 and 3, at the same scale
  const R = S.rng(9);
  const MOTES = Array.from({ length: 90 }, () => ({ x: R() * 1400 - 60, y: 60 + R() * 520, v: 6 + R() * 9, r: 1.8 + R() * 2.6, ph: R() * 6.28 }));
  // When the teacher is writing, an arm points at the board.
  const WRITING = [[4.6, 7.4], [9.0, 13.6], [16.6, 22.6], [25.8, 33.4], [35.0, 40.4], [44.6, 50.6]];
  const writing = (t) => WRITING.some(([a, b]) => t >= a && t <= b);

  function room(g, a) {
    const wall = g.createLinearGradient(0, 0, 0, FLOOR);
    wall.addColorStop(0, C.wall[0]); wall.addColorStop(1, C.wall[1]);
    g.fillStyle = wall; g.fillRect(-300, -200, 1900, FLOOR + 200);
    g.fillStyle = C.floor; g.fillRect(-300, FLOOR, 1900, 300);
    g.fillStyle = "#A87648"; for (let y = FLOOR + 18; y < 900; y += 22) { g.fillRect(-300, y, 1900, 2); }
    // a window with a tree swaying outside
    g.fillStyle = "#BFE0F2"; S.rrect(g, 40, 130, 170, 210, 6);
    g.save(); g.beginPath(); g.rect(40, 130, 170, 210); g.clip();
    g.fillStyle = "#6E8A4E"; g.save(); g.translate(130, 340); g.rotate(Math.sin(a * 0.9) * 0.05);
    S.rrect(g, -7, -120, 14, 120, 5); g.fillStyle = "#7FA65A"; S.circle(g, -20, -130, 46); S.circle(g, 26, -118, 40); S.circle(g, 0, -170, 42); g.restore();
    g.restore();
    g.fillStyle = "#8A6A4E"; g.fillRect(122, 130, 6, 210); g.fillRect(40, 232, 170, 6);
    // a wall clock ticking
    g.fillStyle = "#5C4430"; S.circle(g, 125, 60, 30); g.fillStyle = "#FFF8EA"; S.circle(g, 125, 60, 25);
    g.save(); g.translate(125, 60); g.strokeStyle = "#2A2420"; g.lineCap = "round";
    g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -15); g.stroke();
    g.rotate(Math.floor(a) * Math.PI / 30); g.lineWidth = 1.5; g.strokeStyle = "#C23B2E"; g.beginPath(); g.moveTo(0, 4); g.lineTo(0, -20); g.stroke(); g.restore();
  }
  function lightAndDust(g, a) {                                  // a beam from the window, with dust drifting in it
    g.save(); g.fillStyle = "rgba(255,246,220,0.13)"; g.beginPath(); g.moveTo(40, 130); g.lineTo(210, 130); g.lineTo(560, FLOOR); g.lineTo(150, FLOOR); g.closePath(); g.fill(); g.restore();
    for (const d of MOTES) {
      const x = ((d.x + a * d.v) % 1400 + 1400) % 1400 - 60, y = d.y + Math.sin(a * 0.8 + d.ph) * 10;
      g.fillStyle = "rgba(255,250,235,0.6)"; S.circle(g, x, y, d.r);
    }
  }

  function board(g, t, a, lang) {
    S.board(g, BOARD.x, BOARD.y, BOARD.w, BOARD.h, 11);
    const chalk = true;
    // The question, and the student's answer with how it was made.
    S.math(g, "q", 340, 140, 48, { reveal: span(t, 4.8, 1.6), chalk });
    S.math(g, "wrong", 340, 214, 48, { reveal: span(t, 9.2, 1.8), chalk });
    S.math(g, "w2", 340, 270, 34, { reveal: span(t, 11.4, 0.9), chalk });
    S.math(g, "w3", 340, 314, 34, { reveal: span(t, 12.4, 0.9), chalk });
    // The estimate, later wiped off with the eraser.
    const wipe = span(t, 24.4, 0.9), keep = 1 - wipe;
    if (keep > 0 && t > 16.6) {
      g.save(); g.globalAlpha *= keep;
      S.chalkWords(g, lang === "es" ? "Estima:" : "Estimate:", 840, 135, 30, C.chalk, "left", span(t, 16.8, 0.8));
      S.math(g, "e20", 840, 192, 40, { reveal: span(t, 17.8, 1.2), chalk });
      S.math(g, "e25", 840, 250, 40, { reveal: span(t, 19.2, 1.2), chalk });
      S.chalkWords(g, lang === "es" ? "¡812 es demasiado!" : "812 is far too big!", 840, 305, 28, C.wrong, "left", span(t, 20.8, 1.0));
      g.restore();
    }
    if (wipe > 0 && wipe < 1) {                                  // the felt eraser sweeping across
      const ex = lerp(830, 1150, wipe), ey = 215 + Math.sin(wipe * 18) * 70;
      g.fillStyle = "#4A4038"; S.rrect(g, ex - 30, ey - 14, 60, 28, 4); g.fillStyle = "#B9A27A"; S.rrect(g, ex - 30, ey + 6, 60, 8, 3);
    }
    // 812 crossed out, once the estimate shows it is far too big.
    const cross = span(t, 22.0, 0.5);
    if (cross > 0) {
      const w = S.mathWidth("wrong", 48), x0 = 340 + w - w * 0.27, x1 = 340 + w + 6, y0 = 214;
      S.chalkLine(g, [[x0, y0 - 28], [x1, y0 + 28]], C.wrong, 4.5, cross * 2, 5);
      S.chalkLine(g, [[x1, y0 - 28], [x0, y0 + 28]], C.wrong, 4.5, cross * 2 - 1, 6);
    }
    // The area model: 23 split into 20 and 3, each part 4 tall.
    const box = (x, w) => [[x, AREA.y], [x + w, AREA.y], [x + w, AREA.y + AREA.h], [x, AREA.y + AREA.h]];
    const tensBox = box(AREA.x, AREA.tens), onesBox = box(AREA.x + AREA.tens, AREA.ones);
    S.chalkLine(g, box(AREA.x, AREA.tens + AREA.ones).concat([[AREA.x, AREA.y]]), C.chalk, 3, span(t, 26.0, 1.4), 7);
    S.chalkLine(g, [[AREA.x + AREA.tens, AREA.y], [AREA.x + AREA.tens, AREA.y + AREA.h]], C.chalk, 3, span(t, 27.6, 0.5), 8);
    S.chalkFill(g, tensBox, C.tens, span(t, 28.4, 1.8), 21);
    S.chalkFill(g, onesBox, C.ones, span(t, 30.4, 0.8), 22);
    const centre = (key, h, cx) => cx - S.mathWidth(key, h) / 2;
    S.math(g, "l20", centre("l20", 34, AREA.x + AREA.tens / 2), AREA.y - 24, 34, { reveal: span(t, 31.4, 0.6), chalk });
    S.math(g, "l3", centre("l3", 34, AREA.x + AREA.tens + AREA.ones / 2), AREA.y - 24, 34, { reveal: span(t, 32.0, 0.5), chalk });
    S.math(g, "l4", AREA.x - S.mathWidth("l4", 34) - 12, AREA.y + AREA.h / 2, 34, { reveal: span(t, 32.6, 0.5), chalk });
    // The two partial products, inside their parts.
    S.math(g, "p80", centre("p80", 38, AREA.x + AREA.tens / 2), AREA.y + AREA.h / 2, 38, { reveal: span(t, 35.4, 1.6), chalk });
    S.math(g, "p12", centre("p12", 32, AREA.x + AREA.tens + AREA.ones / 2), AREA.y + AREA.h / 2, 32, { reveal: span(t, 37.6, 0.8), chalk });
    // The sum, where the estimate was, and a box round the answer.
    let x = 830; const SUM_H = 44, SUM_Y = AREA.y + AREA.h / 2;
    for (const [k, at] of [["s80", 45.0], ["plus", 45.6], ["s12", 46.0], ["eq92", 47.0]]) {
      S.math(g, k, x, SUM_Y, SUM_H, { reveal: span(t, at, 0.6), chalk }); x += S.mathWidth(k, SUM_H) + 12;
    }
    const ring = span(t, 48.4, 1.2);
    if (ring > 0) {
      const right = x - 12, left = right - S.mathWidth("n92", SUM_H) - 12;
      S.chalkLine(g, [[left, SUM_Y - 34], [right + 12, SUM_Y - 36], [right + 14, SUM_Y + 34], [left - 2, SUM_Y + 36], [left, SUM_Y - 36]], C.ones, 3.5, ring, 12);
    }
  }

  return {
    look: "paper",
    beats: [
      { dur: 8, en: "Today's question on the board: 23 × 4.", es: "La pregunta de hoy en el pizarrón: 23 × 4." },
      { dur: 8, en: "A student multiplied each digit by 4: 2 × 4 = 8 and 3 × 4 = 12, and wrote them side by side: 812.",
        es: "Un estudiante multiplicó cada dígito por 4: 2 × 4 = 8 y 3 × 4 = 12, y los escribió uno al lado del otro: 812." },
      { dur: 9, en: "Estimate first. 23 is between 20 and 25, so the answer is between 80 and 100. 812 is far too big.",
        es: "Estima primero. 23 está entre 20 y 25, así que la respuesta está entre 80 y 100. 812 es demasiado grande." },
      { dur: 9, en: "Draw 23 × 4 as a rectangle 23 long and 4 tall, and split 23 into its tens and ones: 20 and 3.",
        es: "Dibuja 23 × 4 como un rectángulo de 23 de largo y 4 de alto, y separa 23 en decenas y unidades: 20 y 3." },
      { dur: 10, en: "The 2 in 23 is really 2 tens. So the tens part is 20 × 4 = 80, and the ones part is 3 × 4 = 12.",
        es: "El 2 de 23 son en realidad 2 decenas. Así que la parte de las decenas es 20 × 4 = 80, y la de las unidades 3 × 4 = 12." },
      { dur: 8, en: "Add the parts: 80 + 12 = 92. That is between 80 and 100, just as the estimate said.",
        es: "Suma las partes: 80 + 12 = 92. Está entre 80 y 100, como dijo la estimación." },
      { dur: 8, en: "Multiply each part by its real value, tens as tens and ones as ones, then add the parts.",
        es: "Multiplica cada parte por su valor real, las decenas como decenas y las unidades como unidades, y luego suma las partes." },
    ],
    camera: [
      [0, 640, 360, 1.0], [4.4, 640, 360, 1.0], [5.6, 540, 200, 1.55],             // push in to the question
      [16.0, 540, 200, 1.55], [17.0, 740, 250, 1.15],                              // pull back: the 812 beside its estimate
      [25.4, 740, 250, 1.15], [26.6, 560, 420, 1.5],                               // glide down to the area model
      [44.0, 560, 420, 1.5], [45.0, 640, 360, 1.0],                                // pull out: the whole board
      [52.0, 640, 360, 1.0], [56.0, 640, 368, 0.95, "longTail"],
    ],
    math: {
      // Whole numbers only on this board, so every piece drops the fraction-height strut and its digits fill its height.
      q: ["23 \\times 4 = ?", C.chalk, TIGHT], wrong: ["23 \\times 4 = 812", C.wrong, TIGHT],
      w2: ["2 \\times 4 = 8", C.wrong, TIGHT], w3: ["3 \\times 4 = 12", C.wrong, TIGHT],
      e20: ["20 \\times 4 = 80", C.chalk, TIGHT], e25: ["25 \\times 4 = 100", C.chalk, TIGHT],
      l20: ["20", C.tens, TIGHT], l3: ["3", C.ones, TIGHT], l4: ["4", C.chalk, TIGHT],
      p80: ["20 \\times 4 = 80", C.chalk, TIGHT], p12: ["12", C.chalk, TIGHT],
      s80: ["80", C.tens, TIGHT], plus: ["+", C.chalk, TIGHT], s12: ["12", C.ones, TIGHT], eq92: ["= 92", C.chalk, TIGHT], n92: ["92", C.chalk, TIGHT],
    },
    draw(g, t, a, lang, cam) {
      g.fillStyle = C.wall[0]; g.fillRect(0, 0, 1280, 720);
      S.layer(g, cam, 1, () => {
        room(g, a); board(g, t, a, lang); lightAndDust(g, a);
        const me = S.walker(g, { x0: -90, x1: 230, y: FLOOR, start: 0.8, t, a, height: 215, point: writing(t), shirt: "#3D6E8F", trousers: "#2F3540", skin: "#C98E64", hair: "#2A1D14" });
        if (writing(t)) {
          for (let k = 0; k < 8; k++) { const q = (a * 0.9 + k / 8) % 1; g.fillStyle = `rgba(244,240,230,${0.7 * (1 - q)})`; S.circle(g, me.hand[0] + Math.sin(k * 7 + a) * 6, me.hand[1] + q * 70, 2.2); }
        }
      });
    },
  };
}
