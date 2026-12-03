// Dino dig: a story lesson for adding fractions with different denominators (grade 5, MA.5.FR.2.1).
// The gap: the student adds the tops and the bottoms, so 1/2 + 1/3 comes out as 2/5.
// The world does the teaching: a tail of 6 equal bones makes sixths the natural piece, so "count the bones"
// is the common denominator. One colour per idea: Monday teal, Tuesday orange, the wrong idea red.
export default function story(S) {
  const { F, ease, span, clamp, lerp } = S;
  const smooth = ease.smooth, expoOut = ease.expoOut, backOut = ease.backOut;
  const value = (f) => Number(f.n) / Number(f.d);

  /* ---------- every number, checked before it is shown ---------- */
  const BONES = 6, half = F(1, 2), third = F(1, 3), sixth = F(1, 6), wrong = F(1 + 1, 2 + 3);
  S.confirm(F(3, BONES).eq(half), "3 of 6 bones is 1/2");
  S.confirm(F(2, BONES).eq(third), "2 of 6 bones is 1/3");
  S.confirm(wrong.eq(F(2, 5)), "(1+1)/(2+3) = 2/5");
  S.confirm(wrong.lt(half), "2/5 < 1/2");
  S.confirm(half.add(third).eq(F(5, 6)), "1/2 + 1/3 = 5/6");
  S.confirm(F(3, 6).add(F(2, 6)).eq(F(5, 6)), "3/6 + 2/6 = 5/6");
  S.confirm(F(1).sub(F(5, 6)).eq(sixth), "1 - 5/6 = 1/6");

  /* ---------- colour = concept ---------- */
  const C = {
    monday: "#1F8A7A", mondayLight: "#7FD1C3", tuesday: "#D9622B", tuesdayLight: "#F2A57E", wrong: "#C23B2E",
    ink: "#2A2420", paper: "#F7F0E1", rule: "#D8CDB6", bone: "#F1E6CC", boneShade: "#D9C7A0",
    dirt: "#A66C47", dirtDark: "#9A623F", tape: "#F2C94C", tapeDark: "#B8922A", white: "#FFFFFF",
  };

  /* ---------- the world: 1280 x 720 at zoom 1, ground at y 430 ---------- */
  const SURFACE = 430, BW = 88, BGAP = 14, LEFT = 250, BONE_Y = 600;
  const boneX = (i) => LEFT + BW / 2 + i * (BW + BGAP);
  const TAIL_L = LEFT, TAIL_LEN = BONES * BW + (BONES - 1) * BGAP;
  const REVEAL = [10.6, 11.7, 12.8, 18.3, 19.5];          // when each bone's rock comes off; the last bone stays
  const R = S.rng(7);
  const DUST = Array.from({ length: 46 }, () => ({ x: R() * 1700 - 200, y: 120 + R() * 560, r: 1.5 + R() * 2.5, v: 5 + R() * 10, ph: R() * 6.28 }));
  const TUFTS = Array.from({ length: 30 }, () => ({ x: R() * 1500 - 100, h: 10 + R() * 14, ph: R() * 6.28 }));
  const PEBBLES = Array.from({ length: 70 }, () => ({ x: R() * 1500 - 100, y: SURFACE + 8 + R() * 560, r: 2 + R() * 5, s: R() }));
  const CLOUDS = [{ x: 150, y: 110, s: 1 }, { x: 640, y: 70, s: 0.7 }, { x: 1050, y: 130, s: 0.85 }];
  // Rock over each bone: a slab cracked into pieces that share their corners, so it reads as one piece of rock.
  const CHUNKS = Array.from({ length: BONES }, (_, i) => {
    const r = S.rng(100 + i), cols = 3, rows = 2, w = (BW + 16) / cols, h = 112 / rows, x0 = boneX(i) - (BW + 16) / 2, y0 = BONE_Y - 64;
    const pt = [];
    for (let row = 0; row <= rows; row++) {
      pt.push([]);
      for (let col = 0; col <= cols; col++) {
        const edge = col === 0 || col === cols || row === 0 || row === rows;
        pt[row].push([x0 + col * w + (r() - 0.5) * (edge ? 6 : 16), y0 + row * h + (r() - 0.5) * (edge ? 6 : 14)]);
      }
    }
    const out = [];
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
      out.push({ pts: [pt[row][col], pt[row][col + 1], pt[row + 1][col + 1], pt[row + 1][col]], cx: x0 + (col + 0.5) * w, cy: y0 + (row + 0.5) * h,
        vx: (r() - 0.5) * 140, spin: (r() - 0.5) * 4, delay: r() * 0.35, shade: r() });
    }
    return out;
  });

  function sky(g) {
    const grad = g.createLinearGradient(0, 0, 0, 720);
    grad.addColorStop(0, "#F9D9A6"); grad.addColorStop(0.55, "#F5B98A"); grad.addColorStop(1, "#EE9F78");
    g.fillStyle = grad; g.fillRect(0, 0, 1280, 720);
  }
  function far(g, cam, a) {
    S.layer(g, cam, 0.12, () => {
      const glow = g.createRadialGradient(1040, 170, 10, 1040, 170, 190);
      glow.addColorStop(0, "rgba(255,244,214,0.95)"); glow.addColorStop(0.35, `rgba(255,226,170,${0.5 + 0.06 * Math.sin(a * 1.3)})`); glow.addColorStop(1, "rgba(255,210,150,0)");
      g.fillStyle = glow; g.fillRect(800, -60, 480, 460);
      g.fillStyle = "#FFF3D6"; S.circle(g, 1040, 170, 46);
      for (const c of CLOUDS) {
        const x = ((c.x + a * 9 * c.s + 300) % 1700) - 300;
        g.fillStyle = "rgba(255,247,232,0.85)";
        for (const [dx, dy, rad] of [[0, 0, 34], [34, -12, 40], [72, 0, 30], [36, 10, 32]]) { S.circle(g, x + dx * c.s, c.y + dy * c.s, rad * c.s); }
      }
    });
    S.layer(g, cam, 0.3, () => {                          // a hawk circling, and the far mesas
      const ang = a * 0.35, hx = 330 + Math.cos(ang) * 120, hy = 150 + Math.sin(ang) * 40, flap = Math.sin(a * 7) * 7;
      g.fillStyle = "#5B3A2E"; S.poly(g, [[hx - 22, hy - flap], [hx, hy + 4], [hx + 22, hy - flap], [hx, hy - 2]]);
      g.fillStyle = "#D7896B"; S.poly(g, [[-200, 470], [-40, 300], [160, 290], [300, 470]]); S.poly(g, [[880, 470], [980, 320], [1160, 330], [1260, 470]]);
    });
    S.layer(g, cam, 0.55, () => {
      g.fillStyle = "#C46F55"; S.poly(g, [[-120, 470], [20, 360], [250, 350], [360, 470]]); S.poly(g, [[700, 470], [800, 380], [960, 372], [1050, 470]]);
    });
  }
  function ground(g, a) {
    g.fillStyle = "#D99A68"; g.fillRect(-400, SURFACE, 2200, 90);
    g.fillStyle = "#B97A52"; g.fillRect(-400, SURFACE + 90, 2200, 170);
    g.fillStyle = "#9A6243"; g.fillRect(-400, SURFACE + 260, 2200, 400);
    for (const p of PEBBLES) { g.fillStyle = p.s < 0.5 ? "rgba(90,55,35,0.25)" : "rgba(255,230,200,0.18)"; S.circle(g, p.x, p.y, p.r); }
    for (const tuft of TUFTS) {
      const sway = Math.sin(a * 1.8 + tuft.ph) * 4;
      g.fillStyle = "#8E8A3E";
      for (const dx of [-5, 0, 5]) { S.poly(g, [[tuft.x + dx - 2, SURFACE + 1], [tuft.x + dx + sway + dx * 0.6, SURFACE - tuft.h], [tuft.x + dx + 2, SURFACE + 1]]); }
    }
  }
  function bone(g, i, glow) {                              // a cartoon bone: a shaft with two knobs at each end
    const x = boneX(i), y = BONE_Y, halfLen = BW / 2 - 13;
    if (glow) { g.save(); g.shadowColor = glow; g.shadowBlur = 26; }
    g.fillStyle = C.bone; S.rrect(g, x - halfLen, y - 11, halfLen * 2, 22, 8);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) { S.circle(g, x + sx * halfLen, y + sy * 10, 14); }
    if (glow) { g.restore(); }
    g.fillStyle = C.boneShade; S.rrect(g, x - halfLen + 6, y + 2, halfLen * 2 - 12, 7, 3.5);
  }
  function rock(g, i, t, see) {
    for (const ch of CHUNKS[i]) {
      const s = REVEAL[i] === undefined ? -1 : t - REVEAL[i] - ch.delay;
      if (s > 1.1) { continue; }
      g.save();
      if (s > 0) { g.translate(ch.cx + ch.vx * s, ch.cy + 380 * s * s); g.rotate(ch.spin * s); g.translate(-ch.cx, -ch.cy); g.globalAlpha = 1 - clamp(s / 1.1); }
      g.fillStyle = ch.shade < 0.5 ? C.dirt : C.dirtDark; g.globalAlpha *= see; S.poly(g, ch.pts);
      g.strokeStyle = "rgba(70,40,25,0.45)"; g.lineWidth = 1.6; g.stroke(); g.restore();
    }
  }
  function puffs(g, t) {                                  // dust bursting off each bone as it is cleaned
    REVEAL.forEach((at, i) => {
      const s = t - at; if (s < 0 || s > 1.3) { return; }
      const r = S.rng(500 + i);
      for (let k = 0; k < 16; k++) {
        const ang = r() * 6.283, d = (30 + r() * 70) * expoOut(s / 1.3);
        g.fillStyle = `rgba(240,214,180,${0.55 * (1 - s / 1.3)})`;
        S.circle(g, boneX(i) + Math.cos(ang) * d, BONE_Y - 20 + Math.sin(ang) * d * 0.6 - s * 30, 4 + r() * 8);
      }
    });
  }
  function brush(g, t) {
    for (const [t0, t1, from, to] of [[10.2, 13.4, 0, 2], [17.9, 20.0, 3, 4]]) {
      if (t < t0 - 0.25 || t > t1 + 0.3) { continue; }
      const p = smooth((t - t0) / (t1 - t0)), x = lerp(boneX(from) - 30, boneX(to) + 30, p) + Math.sin(t * 15) * 12, y = BONE_Y - 70 + Math.sin(t * 30) * 4;
      g.save(); g.globalAlpha = clamp((t - t0 + 0.25) / 0.25) * (1 - clamp((t - t1) / 0.3));
      g.translate(x, y); g.rotate(-0.35 + Math.sin(t * 15) * 0.08);
      g.fillStyle = "#8A5A35"; S.rrect(g, -8, -90, 16, 80, 6);
      g.fillStyle = "#3E3A36"; S.rrect(g, -16, -14, 32, 14, 3);
      g.fillStyle = "#E8D7A2"; for (let k = -3; k <= 3; k++) { S.rrect(g, k * 4.5 - 2, -2, 4, 26, 2); }
      g.restore();
    }
  }
  // A dig flag planted above its bones: the day and its fraction land on it.
  function flag(g, t, at, x, color, day, key, a, fracFirst) {
    const p = t - at; if (p < 0) { return; }
    const y = lerp(SURFACE - 260, SURFACE, backOut(clamp(p / 0.55))), wave = Math.sin(a * 2.4 + x) * 5;
    g.fillStyle = "#4A3A2C"; S.rrect(g, x - 3, y - 150, 6, 160, 3);
    g.fillStyle = color;
    g.beginPath(); g.moveTo(x + 3, y - 150); g.quadraticCurveTo(x + 80, y - 150 + wave, x + 162, y - 146); g.lineTo(x + 162, y - 66 + wave * 0.6);
    g.quadraticCurveTo(x + 80, y - 72 - wave, x + 3, y - 70); g.closePath(); g.fill();
    if (fracFirst) { S.math(g, key, x + 16, y - 110, 54); S.words(g, day, x + 54, y - 110, 22, C.white, "left"); }
    else { const w = S.words(g, day, x + 12, y - 110, 22, C.white, "left"); S.math(g, key, x + 20 + w, y - 110, 54); }
  }
  // The measuring tape along the tail: how much of the tail a fraction is. Its label sits at the tape's end.
  function tape(g, t, t0, frac, y, color, key, label, out, below) {
    const p = smooth(span(t, t0, 1.3)) * (1 - expoOut(span(t, out, 0.35)));
    if (p <= 0) { return; }
    const end = TAIL_L + TAIL_LEN * frac * p;
    g.fillStyle = C.tape; S.rrect(g, TAIL_L, y - 9, end - TAIL_L, 18, 4);
    g.fillStyle = C.tapeDark; for (let x = TAIL_L + 10; x < end - 4; x += 17) { g.fillRect(x, y - 9, 2, (x - TAIL_L) % 85 < 17 ? 12 : 7); }
    g.fillStyle = color; S.rrect(g, end - 7, y - 14, 14, 28, 4);
    const show = smooth(span(t, t0 + 1.0, 0.4)) * p;
    if (show <= 0) { return; }
    g.font = '600 20px "Lexend"';
    const tw = label ? g.measureText(label).width + 12 : 0, bw = tw + S.mathWidth(key, 40) + 24, by = below ? y + 22 : y - 72;
    g.save(); g.globalAlpha = show; g.fillStyle = color; S.rrect(g, end - bw / 2, by, bw, 50, 10);
    S.poly(g, below ? [[end - 8, by + 1], [end, by - 9], [end + 8, by + 1]] : [[end - 8, by + 49], [end, by + 59], [end + 8, by + 49]]);
    if (label) { S.words(g, label, end - bw / 2 + 12, by + 25, 20, C.white, "left"); }
    S.math(g, key, end - bw / 2 + 12 + tw, by + 25, 40); g.restore();
  }
  // The field notebook on its easel: where the arithmetic is written down.
  const NB = { x: 1080, y: 175, w: 300, h: 250 };
  function notebook(g, t, lang) {
    g.fillStyle = "#5C4430";
    for (const [dx, rot] of [[40, 0.12], [NB.w - 40, -0.12]]) { g.save(); g.translate(NB.x + dx, NB.y + NB.h - 10); g.rotate(rot); S.rrect(g, -4, 0, 8, 70, 3); g.restore(); }
    g.fillStyle = "#3E2E22"; S.rrect(g, NB.x - 10, NB.y - 10, NB.w + 20, NB.h + 20, 12);
    g.fillStyle = C.paper; S.rrect(g, NB.x, NB.y, NB.w, NB.h, 6);
    g.fillStyle = C.rule; for (let y = NB.y + 40; y < NB.y + NB.h - 6; y += 34) { g.fillRect(NB.x + 12, y, NB.w - 24, 1.5); }
    g.fillStyle = "rgba(194,59,46,0.35)"; g.fillRect(NB.x + 36, NB.y + 6, 1.5, NB.h - 12);
    const H = 38, L1 = NB.y + 40, L2 = NB.y + 106, L3 = NB.y + 200, X = NB.x + 48, GAP = 10;
    const place = (keys) => { const at = {}; let x = X; for (const k of keys) { at[k] = x; x += S.mathWidth(k, H) + GAP; } at.end = x; return at; };
    // Line 1: the question.
    const one = place(["mon-1/2", "plus", "tue-1/3", "eq", "q"]), q = span(t, 25.6, 1.6);
    if (q > 0) { for (const k of ["mon-1/2", "plus", "tue-1/3", "eq", "q"]) { S.math(g, k, one[k], L1, H, { reveal: clamp(q * 1.4 - (one[k] - X) / 260) }); } }
    // Line 2: the tempting idea, then crossed out.
    const two = place(["eq", "wrong-sum", "eq2", "wrong-2/5"]), w2 = span(t, 28.4, 2.2), total = two.end - X;
    if (w2 > 0) {
      for (const k of ["eq", "wrong-sum", "eq2", "wrong-2/5"]) { S.math(g, k, two[k], L2, H, { reveal: (w2 * total - (two[k] - X)) / S.mathWidth(k, H) }); }
      const note = span(t, 30.6, 0.5);
      if (note > 0) { g.save(); g.globalAlpha = note; S.words(g, lang === "es" ? "¿suma arriba, suma abajo?" : "add tops, add bottoms?", X + 2, L2 + 40, 15, "#7A6A58", "left", 400); g.restore(); }
      const strike = span(t, 47.9, 0.45);
      if (strike > 0) { g.fillStyle = C.wrong; g.save(); g.translate(X - 6, L2 + 2); g.rotate(-0.05); g.fillRect(0, -2, total * expoOut(strike), 4); g.restore(); }
    }
    // Line 3: copies of the half and the third travel down from line 1 and turn into sixths on the way.
    const three = place(["mon-3/6", "plus", "tue-2/6", "eq", "sum-5/6"]), mv = span(t, 48.2, 1.3);
    if (mv > 0) {
      const e = smooth(mv);
      for (const [from, to] of [["mon-1/2", "mon-3/6"], ["tue-1/3", "tue-2/6"]]) {
        const x = lerp(one[from], three[to], e), y = lerp(L1, L3, e);
        S.math(g, from, x, y, H, { alpha: 1 - smooth(span(mv, 0.35, 0.4)) });
        S.math(g, to, x, y, H, { alpha: smooth(span(mv, 0.45, 0.45)) });
      }
      S.math(g, "plus", three.plus, L3, H, { alpha: smooth(span(t, 49.3, 0.4)) });
      const done = span(t, 50.3, 0.9);
      if (done > 0) {
        S.math(g, "eq", three.eq, L3, H, { reveal: done * 2 });
        const land = backOut(span(t, 50.8, 0.45));
        g.save(); g.translate(three["sum-5/6"] + 18, L3); g.scale(lerp(1.5, 1, land), lerp(1.5, 1, land));
        S.math(g, "sum-5/6", -18, 0, H, { alpha: clamp(land * 1.6) }); g.restore();
      }
    }
  }

  return {
    beats: [
      { dur: 9, en: "Out in the badlands, a dinosaur tail lies buried in the rock. It has 6 bones, all about the same size.",
        es: "En las tierras baldías, la cola de un dinosaurio está enterrada en la roca. Tiene 6 huesos, todos más o menos del mismo tamaño." },
      { dur: 8, en: "On Monday the team brushes the dirt off half the tail. Half of 6 bones is 3 bones.",
        es: "El lunes el equipo quita la tierra de la mitad de la cola. La mitad de 6 huesos son 3 huesos." },
      { dur: 7, en: "On Tuesday they clean 1/3 of the tail more. A third of 6 bones is 2 bones.",
        es: "El martes limpian 1/3 más de la cola. Un tercio de 6 huesos son 2 huesos." },
      { dur: 9, en: "In the field notebook, someone adds the tops and adds the bottoms, and writes that 2/5 of the tail is clean. Is that right?",
        es: "En la libreta de campo, alguien suma los numeradores y suma los denominadores, y escribe que 2/5 de la cola está limpio. ¿Es correcto?" },
      { dur: 10, en: "Measure it. 2/5 of the tail is shorter than Monday's half by itself. Two days of brushing can't clean less than one day, so 2/5 is wrong.",
        es: "Mídelo. 2/5 de la cola es más corto que la mitad del lunes sola. Dos días de trabajo no pueden limpiar menos que un día, así que 2/5 está mal." },
      { dur: 11, en: "Count in bones instead. Every bone is 1/6 of the tail: Monday is 3/6 and Tuesday is 2/6. Same-size pieces add up: 5/6 is clean.",
        es: "Mejor cuenta en huesos. Cada hueso es 1/6 de la cola: el lunes son 3/6 y el martes 2/6. Las piezas del mismo tamaño se suman: 5/6 está limpio." },
      { dur: 9, en: "One bone is still in the rock: 1/6 of the tail, for tomorrow. Halves and thirds are different-sized pieces. Cut them into sixths first, then add.",
        es: "Un hueso sigue en la roca: 1/6 de la cola, para mañana. Los medios y los tercios son piezas de distinto tamaño. Córtalos en sextos primero y luego suma." },
    ],
    camera: [
      [0, 640, 230, 1.0], [2.2, 640, 230, 1.0], [5.0, 640, 470, 1.0],                 // tilt down to the dig
      [9.0, 640, 470, 1.0], [10.0, 480, 505, 1.35],                                   // push in: Monday
      [17.0, 480, 505, 1.35], [17.9, 640, 505, 1.35],                                 // glide: Tuesday
      [24.0, 640, 505, 1.35], [25.4, 1230, 300, 1.7],                                 // glide to the notebook
      [33.0, 1230, 300, 1.7], [34.2, 490, 555, 1.15],                                 // back to the tail, wider
      [38.0, 490, 555, 1.15], [38.3, 505, 600, 1.5, "expoOut"],                       // punch: the gap
      [40.6, 505, 600, 1.5], [41.4, 490, 555, 1.15],                                  // and out again
      [46.6, 490, 555, 1.15], [47.8, 1230, 300, 1.7],                                 // glide to the notebook
      [54.0, 1230, 300, 1.7], [55.0, 900, 600, 1.8],                                  // push: the last bone, below the flags
      [58.0, 900, 600, 1.8], [61.0, 560, 430, 1.2, "longTail"],                       // pull out: the tail and its three flags
    ],
    math: {
      "mon-1/2": ["\\frac{1}{2}", C.monday], "tue-1/3": ["\\frac{1}{3}", C.tuesday], plus: ["+", C.ink], eq: ["=", C.ink], eq2: ["=", C.ink], q: ["?", C.ink],
      "wrong-sum": ["\\frac{1+1}{2+3}", C.wrong], "wrong-2/5": ["\\frac{2}{5}", C.wrong],
      "mon-3/6": ["\\frac{3}{6}", C.monday], "tue-2/6": ["\\frac{2}{6}", C.tuesday], "sum-5/6": ["\\frac{5}{6}", C.ink],
      "white-1/2": ["\\frac{1}{2}", C.white], "white-1/3": ["\\frac{1}{3}", C.white], "white-1/6": ["\\frac{1}{6}", C.white], "white-2/5": ["\\frac{2}{5}", C.white],
    },
    draw(g, t, a, lang, cam) {
      const mon = lang === "es" ? "lunes" : "Monday", tue = lang === "es" ? "martes" : "Tuesday";
      sky(g); far(g, cam, a);
      S.layer(g, cam, 1, () => {
        ground(g, a);
        // Step 1: a light sweeps the rock and the 6 bones show through, one by one.
        const scan = span(t, 5.4, 2.6);
        for (let i = 0; i < BONES; i++) {
          const lit = scan > 0 && scan < 1 ? Math.exp(-Math.pow((scan * (BONES + 1) - i - 0.5) * 1.6, 2)) : 0;
          const fresh = REVEAL[i] !== undefined && t > REVEAL[i] && t < REVEAL[i] + 1.6;
          bone(g, i, fresh ? (i < 3 ? C.mondayLight : C.tuesdayLight) : lit > 0.25 ? "rgba(255,240,200,0.9)" : null);
          rock(g, i, t, 1 - 0.55 * lit);
          if (lit > 0.1) { g.save(); g.globalAlpha = lit; S.words(g, String(i + 1), boneX(i), BONE_Y - 82, 26, "#FFF4DC"); g.restore(); }
        }
        if (t > 55) { g.save(); g.globalAlpha = 0.35 * (0.5 + 0.5 * Math.sin(a * 3)) * smooth(span(t, 55, 0.8)); g.fillStyle = "#FFE9B8"; S.circle(g, boneX(5), BONE_Y - 10, 60); g.restore(); }
        puffs(g, t); brush(g, t);
        flag(g, t, 13.7, boneX(1) - 70, C.monday, mon, "white-1/2", a);
        flag(g, t, 20.4, boneX(3) + 10, C.tuesday, tue, "white-1/3", a);
        flag(g, t, 58.6, boneX(5) - 22, "#6A5A4C", lang === "es" ? "queda" : "left", "white-1/6", a, lang !== "es");
        // Step 5: Monday's half on one tape, the notebook's 2/5 on another, and the stretch 2/5 falls short.
        const TOP = SURFACE + 100, LOW = BONE_Y + 62;
        tape(g, t, 34.4, value(half), TOP, C.monday, "white-1/2", mon, 43.0, false);
        tape(g, t, 36.0, value(wrong), LOW, C.wrong, "white-2/5", null, 43.0, true);
        const gap = span(t, 38.2, 0.5) * (1 - expoOut(span(t, 43.0, 0.3)));
        if (gap > 0) {
          const x0 = TAIL_L + TAIL_LEN * value(wrong), x1 = TAIL_L + TAIL_LEN * value(half);
          g.save(); g.globalAlpha = gap; g.strokeStyle = C.monday; g.lineWidth = 3; g.setLineDash([6, 8]);
          g.beginPath(); g.moveTo(x1, TOP + 14); g.lineTo(x1, LOW - 12); g.stroke();
          g.globalAlpha = gap * (0.7 + 0.3 * Math.sin(a * 5)); g.strokeStyle = C.wrong; g.lineWidth = 4; g.setLineDash([10, 7]);
          g.beginPath(); g.roundRect(x0 + 4, LOW - 9, (x1 - x0 - 4) * expoOut(gap), 18, 4); g.stroke(); g.restore();
        }
        // Step 6: every bone gets a chip in its day's colour: each one is 1/6.
        for (let i = 0; i < 5; i++) {
          const pop = backOut(span(t, 43.6 + i * 0.32, 0.4)) * (1 - expoOut(span(t, 61.5, 0.3)));
          if (pop <= 0) { continue; }
          g.save(); g.translate(boneX(i), BONE_Y + 2); g.scale(pop, pop);
          g.fillStyle = i < 3 ? C.monday : C.tuesday; S.circle(g, 0, 0, 32);
          S.math(g, "white-1/6", -S.mathWidth("white-1/6", 46) / 2, 0, 46); g.restore();
        }
        notebook(g, t, lang);
        for (const d of DUST) {
          const x = ((d.x + a * d.v) % 1700 + 1700) % 1700 - 200, y = d.y + Math.sin(a * 0.7 + d.ph) * 10;
          g.fillStyle = "rgba(255,240,215,0.32)"; S.circle(g, x, y, d.r);
        }
      });
    },
  };
}
