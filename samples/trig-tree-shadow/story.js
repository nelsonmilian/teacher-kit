// How tall is the tree? A story lesson for trigonometric ratios (high school, MA.912.T.1.1 and MA.912.T.1.2).
// The gap: SOH CAH TOA recited without seeing that each ratio is fixed by the angle, so the student cannot pick the
// ratio, does not trust it on a bigger triangle, and names opposite and adjacent from the right angle.
// The world does the teaching: at one moment the sun's rays meet the ground at the same angle everywhere, so a short
// stick and a tall oak make right triangles of the same shape. A 3-4-5 triangle keeps every ratio exact.
// One colour per idea: opposite green, adjacent blue, hypotenuse gold, the angle purple, the wrong idea red.
export default function story(S) {
  const { F, span, clamp, lerp, ease } = S;
  const M = 20;                                                   // 20 world units to the metre

  /* ---------- every number, checked before it is shown ---------- */
  const stickH = F(12, 10), stickShadow = F(9, 10), treeShadow = F(18);
  const ratio = stickH.div(stickShadow);
  S.confirm(ratio.eq(F(4, 3)), "1.2 / 0.9 = 4/3");
  const treeH = treeShadow.mul(ratio);
  S.confirm(treeH.eq(F(24)), "18 × 4/3 = 24");
  S.confirm(treeH.mul(treeH).add(treeShadow.mul(treeShadow)).eq(F(900)), "24² + 18² = 30²: the sunbeam is 30 m");
  S.confirm(stickH.mul(stickH).add(stickShadow.mul(stickShadow)).eq(F(225, 100)), "1.2² + 0.9² = 1.5²");
  S.confirm(F(24, 30).eq(F(4, 5)) && F(12, 15).eq(F(4, 5)), "sin θ = 24/30 = 1.2/1.5 = 4/5");
  S.confirm(F(18, 30).eq(F(3, 5)) && F(9, 15).eq(F(3, 5)), "cos θ = 18/30 = 0.9/1.5 = 3/5");
  const lowShadow = F(16, 10);
  S.confirm(stickH.div(lowShadow).eq(F(3, 4)), "later: 1.2 / 1.6 = 3/4");
  S.confirm(Math.abs(Math.atan(4 / 3) * 180 / Math.PI - 53.13) < 0.01 && Math.abs(Math.atan(3 / 4) * 180 / Math.PI - 36.87) < 0.01,
    "the sun's angle: about 53° at first, about 37° later");

  /* ---------- colour = concept ---------- */
  const C = { opp: "#2F8F46", adj: "#2C64A8", hyp: "#D99A1E", ang: "#7A3DB0", wrong: "#C23B2E", ink: "#26221E",
    sky: ["#BFE0F2", "#F3E7C8"], lawn: "#8CC66B", lawnDark: "#79B35A", bark: "#6B4423", leaf: ["#4E9A3A", "#5FAE48", "#3F8A33"] };

  /* ---------- the park (1280 x 720 at zoom 1; ground at y 560) ---------- */
  const GROUND = 560, TREE = { x: 220, h: 24 }, STICK = { x: 900, h: 1.2 };
  // The sun's angle above the ground: tan = 4/3 until late afternoon, then it sinks to tan = 3/4.
  const SINK = [58.6, 4.0];
  const tanSun = (t) => { const p = ease.smooth(span(t, SINK[0], SINK[1])); return Math.tan(lerp(Math.atan(4 / 3), Math.atan(3 / 4), p)); };
  const shadowLen = (hMetres, t) => hMetres / tanSun(t) * M;
  const R = S.rng(21);
  const TUFTS = Array.from({ length: 60 }, () => ({ x: R() * 1500 - 100, y: GROUND + 8 + R() * 140, ph: R() * 6.28 }));
  const CANOPY = [[0, 0, 70], [-60, 30, 55], [60, 34, 58], [-30, 70, 52], [34, 76, 50], [0, 110, 46]].map((c, i) => ({ dx: c[0], dy: c[1], r: c[2], ph: i * 1.3 }));
  const CLOUDS = [{ x: 300, y: 70, s: 1 }, { x: 900, y: 120, s: 0.8 }];
  const BIRDS = [{ x: 0, y: 150, v: 38, ph: 0 }, { x: 400, y: 190, v: 30, ph: 2 }];

  function sky(g, cam, a, t) {
    const grad = g.createLinearGradient(0, 0, 0, 720);
    const late = ease.smooth(span(t, SINK[0], SINK[1]));
    grad.addColorStop(0, late > 0 ? "rgb(" + Math.round(lerp(191, 236, late)) + "," + Math.round(lerp(224, 190, late)) + "," + Math.round(lerp(242, 170, late)) + ")" : C.sky[0]);
    grad.addColorStop(1, C.sky[1]);
    g.fillStyle = grad; g.fillRect(0, 0, 1280, 720);
    S.layer(g, cam, 0.15, () => {
      const elev = Math.atan(tanSun(t)), sx = 640 - Math.cos(elev) * 760, sy = GROUND - Math.sin(elev) * 520;   // the sun, up and to the left
      g.fillStyle = "rgba(255,236,170,0.45)"; S.circle(g, sx, sy, 70); g.fillStyle = "#F6C343"; S.circle(g, sx, sy, 42);
      for (const c of CLOUDS) {
        const x = ((c.x + a * 8 * c.s) % 1700) - 200; g.fillStyle = "rgba(255,255,255,0.9)";
        for (const [dx, dy, r] of [[0, 0, 30], [32, -10, 36], [66, 0, 26]]) { S.circle(g, x + dx * c.s, c.y + dy * c.s, r * c.s); }
      }
      for (const b of BIRDS) {
        const x = ((b.x + a * b.v) % 1700) - 200, y = b.y + Math.sin(a * 0.8 + b.ph) * 12, f = Math.sin(a * 8 + b.ph) * 6;
        g.strokeStyle = "#3A3A3A"; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 10, y - f); g.lineTo(x, y); g.lineTo(x + 10, y - f); g.stroke();
      }
    });
  }
  function ground(g, a) {
    g.fillStyle = C.lawn; g.fillRect(-400, GROUND, 2200, 400);
    for (const t of TUFTS) {
      const sway = Math.sin(a * 1.7 + t.ph) * 3; g.fillStyle = C.lawnDark;
      for (const dx of [-4, 0, 4]) { S.poly(g, [[t.x + dx - 2, t.y + 5], [t.x + dx + sway, t.y - 8], [t.x + dx + 2, t.y + 5]]); }
    }
  }
  function shadows(g, t) {                                         // shadows stay flat in every look
    g.save(); g.fillStyle = "rgba(30,60,30,0.28)";
    const tl = shadowLen(TREE.h, t), sl = shadowLen(STICK.h, t);
    g.beginPath(); g.moveTo(TREE.x - 12, GROUND); g.lineTo(TREE.x + tl * 0.55, GROUND - 4); g.lineTo(TREE.x + tl * 0.55, GROUND + 4); g.closePath(); g.fill();
    g.beginPath(); g.ellipse(TREE.x + tl * 0.8, GROUND, tl * 0.22, 9, 0, 0, Math.PI * 2); g.fill();
    if (t > 10.4) { const p = ease.smooth(span(t, 10.4, 0.6)); g.fillRect(STICK.x, GROUND - 1.2, sl * p, 2.4); }
    g.restore();
  }
  function tree(g, a) {
    g.fillStyle = C.bark; S.rrect(g, TREE.x - 13, GROUND - 340, 26, 340, 8);
    S.poly(g, [[TREE.x - 4, GROUND - 260], [TREE.x - 70, GROUND - 330], [TREE.x - 60, GROUND - 336], [TREE.x + 2, GROUND - 280]]);
    CANOPY.forEach((c, i) => {
      const rustle = Math.sin(a * 1.4 + c.ph) * 3;
      g.fillStyle = C.leaf[i % 3]; S.circle(g, TREE.x + c.dx + rustle, GROUND - TREE.h * M + c.r + c.dy * 0.9, c.r);
    });
  }
  function stick(g, t) {
    const p = ease.backOut(span(t, 9.8, 0.5));
    if (p <= 0) { return; }
    g.save(); g.translate(STICK.x, GROUND); g.scale(1, p);
    g.fillStyle = "#C98B4E"; S.rrect(g, -1.4, -STICK.h * M, 2.8, STICK.h * M, 1); g.restore();
  }
  // The right triangle at a shadow: opposite (up the object), adjacent (along the shadow), hypotenuse (the sunbeam).
  function triangle(g, x, hM, t, show, scale) {
    const top = [x, GROUND - hM * M], tip = [x + shadowLen(hM, t), GROUND], w = scale;
    g.save(); g.lineCap = "round";
    if (show.hyp > 0) { g.globalAlpha = show.hyp; g.strokeStyle = C.hyp; g.lineWidth = 3 * w; g.beginPath(); g.moveTo(top[0], top[1]); g.lineTo(tip[0], tip[1]); g.stroke(); }
    if (show.opp > 0) { g.globalAlpha = show.opp; g.strokeStyle = C.opp; g.lineWidth = 4 * w; g.beginPath(); g.moveTo(x, GROUND); g.lineTo(top[0], top[1]); g.stroke(); }
    if (show.adj > 0) { g.globalAlpha = show.adj; g.strokeStyle = C.adj; g.lineWidth = 4 * w; g.beginPath(); g.moveTo(x, GROUND); g.lineTo(tip[0], tip[1]); g.stroke(); }
    if (show.ang > 0) {
      g.globalAlpha = show.ang; g.strokeStyle = C.ang; g.lineWidth = 3 * w;
      g.beginPath(); g.arc(tip[0], tip[1], 34 * w, Math.PI, Math.PI + Math.atan(tanSun(t))); g.stroke();
    }
    g.restore();
    return { top, tip };
  }
  // The park's sign: where the arithmetic is written, a page at a time.
  const SIGN = { x: 980, y: 110, w: 290, h: 360 };
  function sign(g, t, lang) {
    g.fillStyle = "#7A5434"; S.rrect(g, SIGN.x + SIGN.w / 2 - 7, SIGN.y + SIGN.h - 6, 14, GROUND - SIGN.y - SIGN.h + 6, 4);
    S.rrect(g, SIGN.x - 10, SIGN.y - 10, SIGN.w + 20, SIGN.h + 20, 12);
    g.fillStyle = "#FBF6EA"; S.rrect(g, SIGN.x, SIGN.y, SIGN.w, SIGN.h, 6);
    const X = SIGN.x + 20, H = 64;
    const page = (from, to) => clamp(span(t, from, 0.4)) * (1 - span(t, to, 0.4));
    const A = page(24.0, 38.0), B = page(38.4, 48.0), Cp = page(48.4, 58.2), D = page(62.4, 1e9);
    if (A > 0) {
      g.save(); g.globalAlpha *= A;
      S.words(g, lang === "es" ? "Árbol más grande," : "Bigger tree,", X, SIGN.y + 44, 26, C.wrong, "left");
      S.words(g, lang === "es" ? "¿razón más grande?" : "bigger ratio?", X, SIGN.y + 82, 26, C.wrong, "left");
      const cross = ease.expoOut(span(t, 35.6, 0.5));
      if (cross > 0) { g.fillStyle = C.wrong; g.save(); g.translate(X - 4, SIGN.y + 66); g.rotate(-0.12); g.fillRect(0, -2, 230 * cross, 4); g.restore(); }
      S.math(g, "hEq", X, SIGN.y + 172, H, { reveal: span(t, 29.0, 1.2) });
      S.math(g, "h24", X, SIGN.y + 278, H, { reveal: span(t, 31.4, 1.0) });
      g.restore();
    }
    if (B > 0) {
      g.save(); g.globalAlpha *= B;
      S.math(g, "tanDef", X, SIGN.y + 80, H, { reveal: span(t, 38.6, 1.2) });
      S.math(g, "tanVal", X, SIGN.y + 180, H, { reveal: span(t, 43.6, 1.2) });
      g.restore();
    }
    if (Cp > 0) {
      g.save(); g.globalAlpha *= Cp;
      S.math(g, "sin", X, SIGN.y + 100, H, { reveal: span(t, 50.6, 1.2) });
      S.math(g, "cos", X, SIGN.y + 220, H, { reveal: span(t, 53.6, 1.2) });
      g.restore();
    }
    if (D > 0) { g.save(); g.globalAlpha *= D; S.math(g, "tanLow", X, SIGN.y + 120, H, { reveal: span(t, 62.6, 1.4) }); g.restore(); }
  }

  return {
    look: "sketch",
    beats: [
      { dur: 9, en: "How tall is this oak? Far too tall for a tape measure. But it is a sunny afternoon, and everything casts a shadow.",
        es: "¿Qué altura tiene este roble? Demasiado alto para una cinta métrica. Pero es una tarde de sol, y todo da sombra." },
      { dur: 9, en: "Stand a 1.2 m stick upright. Its shadow is 0.9 m long. Height to shadow is 1.2 to 0.9, which is 4 to 3.",
        es: "Clava un palo de 1,2 m derecho. Su sombra mide 0,9 m. Altura a sombra es 1,2 a 0,9, o sea 4 a 3." },
      { dur: 10, en: "The oak's shadow is 18 m. The sun's rays are parallel, so they meet the ground at the same angle, θ, at the stick and at the oak.",
        es: "La sombra del roble mide 18 m. Los rayos del sol son paralelos, así que llegan al suelo con el mismo ángulo, θ, en el palo y en el roble." },
      { dur: 10, en: "Is the big tree's ratio bigger? No: the same angle makes the same shape. So h/18 = 4/3, and the oak is 24 m tall.",
        es: "¿La razón del árbol grande es mayor? No: el mismo ángulo da la misma forma. Así que h/18 = 4/3, y el roble mide 24 m." },
      { dur: 10, en: "That ratio belongs to the angle. Looking from θ, the height is opposite and the shadow is adjacent: tan θ = opposite / adjacent = 4/3.",
        es: "Esa razón es del ángulo. Mirando desde θ, la altura es el opuesto y la sombra el adyacente: tan θ = opuesto / adyacente = 4/3." },
      { dur: 10, en: "The sunbeam is the hypotenuse: 30 m for the oak, 1.5 m for the stick. For both, sin θ = 4/5 and cos θ = 3/5.",
        es: "El rayo de sol es la hipotenusa: 30 m para el roble, 1,5 m para el palo. Para los dos, sen θ = 4/5 y cos θ = 3/5." },
      { dur: 10, en: "Later the sun sinks and the shadows stretch: the stick's is now 1.6 m, so tan θ = 3/4. A new angle gives a new ratio. A bigger triangle does not.",
        es: "Más tarde el sol baja y las sombras se alargan: la del palo mide ahora 1,6 m, así que tan θ = 3/4. Un ángulo nuevo da una razón nueva. Un triángulo más grande, no." },
    ],
    camera: [
      [0, 640, 360, 1.0], [9.0, 640, 360, 1.0], [10.0, 900, 524, 4.0],            // push in: the stick
      [17.8, 900, 524, 4.0], [19.0, 640, 360, 1.0, "longTail"],                   // pull out: the oak and its shadow
      [39.0, 640, 360, 1.0], [40.0, 420, 345, 1.35],                              // lean in on the oak's triangle
      [44.6, 420, 345, 1.35], [45.6, 640, 360, 1.0],                              // and back to the sign
    ],
    math: {
      hEq: ["\\frac{\\color{#2F8F46}{h}}{\\color{#2C64A8}{18}} = \\frac{4}{3}", C.ink],
      h24: ["\\color{#2F8F46}{h} = 24 \\text{ m}", C.ink],
      tanDef: ["\\tan\\theta = \\frac{\\color{#2F8F46}{\\text{opp}}}{\\color{#2C64A8}{\\text{adj}}}", C.ink],
      tanVal: ["= \\frac{\\color{#2F8F46}{24}}{\\color{#2C64A8}{18}} = \\frac{4}{3}", C.ink],
      sin: ["\\sin\\theta = \\frac{\\color{#2F8F46}{24}}{\\color{#D99A1E}{30}} = \\frac{4}{5}", C.ink],
      cos: ["\\cos\\theta = \\frac{\\color{#2C64A8}{18}}{\\color{#D99A1E}{30}} = \\frac{3}{5}", C.ink],
      tanLow: ["\\tan\\theta = \\frac{\\color{#2F8F46}{1.2}}{\\color{#2C64A8}{1.6}} = \\frac{3}{4}", C.ink],
      theta: ["\\theta", C.ang, { strut: false }],
    },
    draw(g, t, a, lang, cam) {
      sky(g, cam, a, t);
      S.layer(g, cam, 1, () => {
        ground(g, a); shadows(g, t); tree(g, a); stick(g, t);
        // Step 2: the stick's measurements, close up.
        const near = span(t, 11.0, 0.5) * (1 - span(t, 17.2, 0.5));
        if (near > 0) {
          g.save(); g.globalAlpha *= near;
          g.fillStyle = C.opp; g.fillRect(STICK.x - 6, GROUND - STICK.h * M, 1.2, STICK.h * M);
          S.words(g, "1.2 m", STICK.x - 8, GROUND - 12, 7, C.opp, "right");
          if (t > 12.0) { g.fillStyle = C.adj; g.fillRect(STICK.x, GROUND + 3, shadowLen(STICK.h, t), 1.2); S.words(g, "0.9 m", STICK.x + 9, GROUND + 10, 7, C.adj); }
          if (t > 13.4) { S.words(g, "1.2 : 0.9 = 4 : 3", STICK.x + 2, GROUND - 46, 7, C.ink); }
          g.restore();
        }
        // Step 3 on: the oak's shadow measured, and the sunbeams at the same angle.
        const tape = ease.smooth(span(t, 19.4, 1.4)) * (1 - span(t, 58.2, 0.4));
        if (tape > 0) {
          g.fillStyle = "#F2C94C"; S.rrect(g, TREE.x, GROUND + 6, shadowLen(TREE.h, t) * tape, 10, 3);
          if (tape > 0.98) { S.words(g, "18 m", TREE.x + shadowLen(TREE.h, t) / 2, GROUND + 34, 26, C.adj); }
        }
        const fade = 1 - span(t, 58.2, 0.4);
        const beams = ease.smooth(span(t, 21.2, 0.8)) * fade, angles = ease.smooth(span(t, 22.4, 0.6)) * fade;
        const oak = triangle(g, TREE.x, TREE.h, t, { hyp: beams, opp: ease.smooth(span(t, 40.4, 0.6)) * fade, adj: ease.smooth(span(t, 41.4, 0.6)) * fade, ang: angles }, 1);
        triangle(g, STICK.x, STICK.h, t, { hyp: beams, opp: 0, adj: 0, ang: angles }, 0.35);
        if (angles > 0.5) { S.math(g, "theta", oak.tip[0] - 70, oak.tip[1] - 18, 32); }
        // Step 4: the oak's height, found.
        const up = ease.smooth(span(t, 32.4, 1.2)) * fade;
        if (up > 0) {
          g.fillStyle = "#F2C94C"; S.rrect(g, TREE.x - 34, GROUND - TREE.h * M * up, 10, TREE.h * M * up, 3);
          if (up > 0.98) { S.words(g, "24 m", TREE.x - 44, GROUND - 230, 26, C.opp, "right"); }
        }
        // Step 5: naming the sides from θ.
        const names = ease.smooth(span(t, 41.6, 0.6)) * (1 - span(t, 48.0, 0.4));
        if (names > 0) {
          g.save(); g.globalAlpha *= names;
          S.words(g, lang === "es" ? "opuesto" : "opposite", TREE.x - 44, GROUND - 270, 24, C.opp, "right");
          S.words(g, lang === "es" ? "adyacente" : "adjacent", TREE.x + 190, GROUND - 22, 24, C.adj);
          g.restore();
        }
        // Step 6: the sunbeam is the hypotenuse.
        const hyp = ease.smooth(span(t, 49.0, 0.6)) * fade;
        if (hyp > 0) {
          g.save(); g.globalAlpha *= hyp;
          S.words(g, (lang === "es" ? "hipotenusa " : "hypotenuse ") + "30 m", 480, 290, 24, C.hyp, "left");
          g.restore();
        }
        sign(g, t, lang);
        S.walker(g, { x0: 760, x1: 872, y: GROUND, start: 0.6, t, a, height: 1.7 * M, shirt: "#C2563B", trousers: "#2F3540", skin: "#8D5A3B", hair: "#1E1410", point: t > 9.4 && t < 13.8 });
      });
    },
  };
}
