// Aquarium studio: a Grade 6 story lesson on surface area from nets (MA.6.GR.2.4)
// and volume of right rectangular prisms with fractional edge lengths (MA.6.GR.2.3).
// Story frame: you've been hired to build a custom reef aquarium for the Harbor Science Center
// and must place two separate supply orders—flat glass panels (surface area) and saltwater (volume).
// One colour per face pair: teal top/bottom, coral front/back, gold ends.
/* ---------- every number, worked out by the Rust engine when the page is built ---------- */
// The area written on each face of the net is a value the build works out. Each claim the story makes is a fact the
// engine confirms, with the units it is in.
export const checked = {
  values: { faceTB: "3 * 2", faceFB: ["3 * 3/2", "decimal"], faceLR: "2 * 3/2" },
  facts: [
    ['qty(3, "ft") * qty(2, "ft") == qty(6, "sq ft")', "bottom or top face is 3 x 2 = 6 sq ft"],
    ['qty(3, "ft") * qty(3/2, "ft") == qty(9/2, "sq ft")', "front or back face is 3 x 3/2 = 9/2 sq ft"],
    ['qty(2, "ft") * qty(3/2, "ft") == qty(3, "sq ft")', "left or right face is 2 x 3/2 = 3 sq ft"],
    ["2 * 6 == 12", "top and bottom pair is 2 x 6 = 12 sq ft"],
    ["2 * 9/2 == 9", "front and back pair is 2 x 9/2 = 9 sq ft"],
    ["2 * 3 == 6", "left and right pair is 2 x 3 = 6 sq ft"],
    ["12 + 9 + 6 == 27", "total surface area is 12 + 9 + 6 = 27 sq ft"],
    ['qty(3, "ft") * qty(2, "ft") * qty(3/2, "ft") == qty(9, "cu ft")', "volume is 3 x 2 x 3/2 = 9 cu ft"],
    ["9 < 27", "9 sq ft of glass is far short of 27 sq ft"],
    ["3 / (1/2) == 6 && 2 / (1/2) == 4 && (3/2) / (1/2) == 3", "6 by 4 by 3 half-foot cubes fit inside"],
    ["6 * 4 * 3 == 72", "6 x 4 x 3 = 72 half-foot cubes"],
    ["1 / (1/2)^3 == 8", "8 half-foot cubes make 1 cu ft"],
    ["72 / 8 == 3 * 2 * 3/2", "72 / 8 = 9 cu ft matches l x w x h"],
  ],
};

export default function story(S) {
  const { ease, span, clamp, lerp } = S;
  const smooth = ease.smooth, expoOut = ease.expoOut, backOut = ease.backOut;

  /* ---------- colour = concept ---------- */
  const C = {
    tb: "#0D6E7A", tbSoft: "#CBECEF",
    fb: "#C85A17", fbSoft: "#FBE3D3",
    lr: "#B57B14", lrSoft: "#F9ECC8",
    wrong: "#B83227", wrongFill: "rgba(184,50,39,0.68)",
    water: "#1FA6B8", waterTop: "#7AE3ED",
    navy: "#123745", ink: "#1B2E36", muted: "#4E6873",
    tape: "#F2C94C", tapeDark: "#A97D16",
    card: "rgba(252,250,245,0.95)", cardBorder: "#C9D8DC", white: "#FFFFFF",
  };
  const TIGHT = { strut: false };

  /* ---------- ambient coastal studio particles & bubbles ---------- */
  const R = S.rng(29);
  const MOTES = Array.from({ length: 36 }, () => ({
    x: R() * 1240 + 20, y: R() * 440 + 40, r: 2 + R() * 3.5, vx: 16 + R() * 22, ph: R() * 6.28,
  }));
  const BUBBLES = Array.from({ length: 24 }, () => ({
    u: 0.06 + R() * 0.88, ph: R(), r: 2.8 + R() * 5.2, speed: 0.30 + R() * 0.28,
  }));
  const WAVES = Array.from({ length: 10 }, (_, i) => ({
    x: 140 + i * 108, y: 228 + (i % 3) * 34, w: 66 + (i % 2) * 38, v: 28 + (i % 3) * 12,
  }));
  const SPLASH = Array.from({ length: 14 }, (_, i) => ({
    vx: (R() - 0.5) * 95, vy: -45 - R() * 55, ph: i / 14, r: 2.5 + R() * 3.5,
  }));

  /* ---------- cabinet-axonometric 3D tank helper ---------- */
  const PX = 112, DX = 48, DY = -32, PZ = -112;
  function tankPt(ox, oy, lx, wy, hz) {
    return [ox + lx * PX + wy * DX, oy + wy * DY + hz * PZ];
  }
  function drawPoly(g, pts, fill, stroke, lw, dash) {
    g.save();
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
    g.closePath();
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) {
      g.strokeStyle = stroke; g.lineWidth = lw || 2.2;
      if (dash) { g.setLineDash(dash); }
      g.stroke();
    }
    g.restore();
  }
  function drawSegment(g, a, b, progress, color, lw) {
    const p = clamp(progress);
    if (p <= 0) { return; }
    g.save();
    g.strokeStyle = color; g.lineWidth = lw; g.lineCap = "round";
    g.beginPath();
    g.moveTo(a[0], a[1]);
    g.lineTo(lerp(a[0], b[0], p), lerp(a[1], b[1], p));
    g.stroke();
    g.restore();
  }
  function drawOrbArc(g, from, to, arcH, p, color, radius) {
    if (p <= 0 || p >= 1) { return; }
    const x = lerp(from[0], to[0], p);
    const y = lerp(from[1], to[1], p) - Math.sin(p * Math.PI) * arcH;
    g.save();
    for (let k = 1; k <= 4; k++) {
      const q = clamp(p - k * 0.035);
      const tx = lerp(from[0], to[0], q);
      const ty = lerp(from[1], to[1], q) - Math.sin(q * Math.PI) * arcH;
      g.globalAlpha = 0.28 * (1 - k / 5);
      g.fillStyle = color;
      S.circle(g, tx, ty, radius * (1 - k * 0.16));
    }
    g.globalAlpha = 1;
    g.shadowColor = color; g.shadowBlur = 18;
    g.fillStyle = color; S.circle(g, x, y, radius);
    g.fillStyle = C.white; S.circle(g, x, y, radius * 0.48);
    g.restore();
  }

  function drawOceanBackdrop(g, cam, a) {
    const sky = g.createLinearGradient(0, 0, 0, 720);
    sky.addColorStop(0, "#D8F0F4"); sky.addColorStop(0.7, "#EBF7F8"); sky.addColorStop(1, "#D2A778");
    g.fillStyle = sky; g.fillRect(0, 0, 1280, 720);
    S.layer(g, cam, 0.25, () => {
      S.image(g, "bg", -130, -82, 1540, 884, { fit: "cover" });
      for (const wv of WAVES) {
        const x = 150 + (((wv.x - 150 + a * wv.v) % 980) + 980) % 980;
        const pulse = 0.28 + 0.16 * Math.sin(a * 2.2 + wv.x * 0.02);
        g.fillStyle = `rgba(255,255,255,${pulse.toFixed(3)})`;
        S.rrect(g, x, wv.y + Math.sin(a * 1.5 + wv.x) * 4, wv.w, 6, 3);
      }
      for (let i = 0; i < 3; i++) {
        const bx = 250 + i * 295 + Math.sin(a * 0.7 + i * 2.1) * 62;
        g.save();
        g.globalAlpha = 0.12 + 0.04 * Math.sin(a * 1.3 + i);
        g.fillStyle = "#FFFDF4";
        S.poly(g, [[bx, 0], [bx + 94, 0], [bx - 42, 520], [bx - 138, 520]]);
        g.restore();
      }
    });
    for (const m of MOTES) {
      const x = ((m.x + a * m.vx) % 1240 + 1240) % 1240 + 20;
      const y = m.y + Math.sin(a * 1.6 + m.ph) * 14;
      g.fillStyle = "rgba(255,252,235,0.44)";
      S.circle(g, x, y, m.r);
    }
  }

  function card(g, x, y, w, h, title, headerColor, alpha) {
    if (alpha <= 0) { return; }
    g.save();
    g.globalAlpha *= alpha;
    g.fillStyle = "rgba(18,55,69,0.16)"; S.rrect(g, x + 5, y + 7, w, h, 18);
    g.fillStyle = C.card; S.rrect(g, x, y, w, h, 18);
    g.strokeStyle = C.cardBorder; g.lineWidth = 2; g.beginPath(); g.roundRect(x, y, w, h, 18); g.stroke();
    g.fillStyle = headerColor;
    g.beginPath(); g.roundRect(x, y, w, 58, [18, 18, 0, 0]); g.fill();
    if (title) { S.words(g, title, x + w / 2, y + 30, 26, C.white, "center", 700); }
    g.restore();
  }

  function topPill(g, text, alpha) {
    if (alpha <= 0) { return; }
    g.save();
    g.globalAlpha *= alpha;
    g.font = '700 28px "Lexend"';
    const tw = g.measureText(text).width + 64, x = 640 - tw / 2;
    g.fillStyle = "rgba(18,55,69,0.92)"; S.rrect(g, x, 26, tw, 54, 27);
    S.words(g, text, 640, 54, 28, C.white, "center", 700);
    g.restore();
  }

  /* ---------- Architectural double-headed dimension arrow + color-coded pill badge ---------- */
  function dimArrow(g, a, b, color, tickLen) {
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
    const head = 9, wing = 5.5, tk = tickLen || 9;
    g.save();
    g.strokeStyle = color; g.fillStyle = color; g.lineWidth = 3.2; g.lineCap = "round";
    // Extension ticks at both ends.
    for (const pt of [a, b]) {
      g.beginPath(); g.moveTo(pt[0] - nx * tk, pt[1] - ny * tk); g.lineTo(pt[0] + nx * tk, pt[1] + ny * tk); g.stroke();
    }
    // Shaft between arrowheads.
    g.beginPath(); g.moveTo(a[0] + ux * (head - 2), a[1] + uy * (head - 2)); g.lineTo(b[0] - ux * (head - 2), b[1] - uy * (head - 2)); g.stroke();
    // Arrowheads at both ends.
    S.poly(g, [a, [a[0] + ux * head + nx * wing, a[1] + uy * head + ny * wing], [a[0] + ux * head - nx * wing, a[1] + uy * head - ny * wing]]);
    S.poly(g, [b, [b[0] - ux * head + nx * wing, b[1] - uy * head + ny * wing], [b[0] - ux * head - nx * wing, b[1] - uy * head - ny * wing]]);
    g.restore();
  }
  function dimPill(g, text, cx, cy, size, color, solid) {
    g.save();
    g.font = `700 ${size}px "Lexend"`;
    const padX = solid ? 18 : 13, h = Math.round(size * 1.56), w = g.measureText(text).width + padX * 2;
    const x = cx - w / 2, y = cy - h / 2;
    g.fillStyle = "rgba(18,55,69,0.16)"; S.rrect(g, x + 2, y + 3, w, h, h / 2);
    g.fillStyle = solid ? color : "rgba(255,253,248,0.96)"; S.rrect(g, x, y, w, h, h / 2);
    g.strokeStyle = solid ? "rgba(255,255,255,0.65)" : color; g.lineWidth = solid ? 2 : 2.8;
    g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.stroke();
    S.words(g, text, cx, cy + 1, size, solid ? C.white : color, "center", 700);
    g.restore();
  }

  /* ---------- Golden carpenter's tape measure sweep (Beat 1) ---------- */
  function tapeSweep(g, a, b, p, perpX, perpY) {
    if (p <= 0) { return; }
    const ex = lerp(a[0], b[0], p), ey = lerp(a[1], b[1], p);
    const fullLen = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const len = fullLen * p;
    g.save();
    g.strokeStyle = C.tape; g.lineWidth = 10; g.lineCap = "butt";
    g.beginPath(); g.moveTo(a[0] + perpX, a[1] + perpY); g.lineTo(ex + perpX, ey + perpY); g.stroke();
    g.strokeStyle = C.tapeDark; g.lineWidth = 1.6;
    const dx = (b[0] - a[0]) / fullLen, dy = (b[1] - a[1]) / fullLen;
    const nx = -dy, ny = dx;
    for (let d = 12; d < len - 6; d += 18) {
      const tx = a[0] + perpX + dx * d, ty = a[1] + perpY + dy * d;
      const tick = d % 54 < 18 ? 6 : 3.5;
      g.beginPath(); g.moveTo(tx - nx * 5, ty - ny * 5); g.lineTo(tx - nx * (5 - tick), ty - ny * (5 - tick)); g.stroke();
    }
    g.fillStyle = C.fb; S.circle(g, ex + perpX, ey + perpY, 5.5);
    g.restore();
  }

  /* ---------- 3D tank renderer (briefing, contrast, rookie tiles, cubes, or living reef) ---------- */
  function drawTank(g, ox, oy, t, a, mode, alpha) {
    if (alpha <= 0) { return; }
    const p = (lx, wy, hz) => tankPt(ox, oy, lx, wy, hz);
    const b00 = p(0, 0, 0), b30 = p(3, 0, 0), b32 = p(3, 2, 0), b02 = p(0, 2, 0);
    const t00 = p(0, 0, 1.5), t30 = p(3, 0, 1.5), t32 = p(3, 2, 1.5), t02 = p(0, 2, 1.5);

    // Beat 1 panel-by-panel assembly from the studio blueprint (solid 1.0 in Beats 2-7).
    const botA = mode === "briefing" ? backOut(span(t, 0.9, 0.7)) : 1;
    const wallA = mode === "briefing" ? smooth(span(t, 1.55, 0.85)) : 1;
    const lidA = mode === "briefing" ? backOut(span(t, 2.3, 0.7)) : 1;
    const hNow = 1.5 * clamp(wallA, 0, 1);

    g.save();
    g.globalAlpha *= alpha;

    // Beat 1: Exact axonometric blueprint footprint mat beneath the assembling tank.
    if (mode === "briefing") {
      const bp = smooth(span(t, 0.5, 0.6)) * (1 - smooth(span(t, 9.6, 0.5)));
      if (bp > 0.02) {
        g.save(); g.globalAlpha *= bp;
        drawPoly(g, [
          p(-0.22, -0.22, 0), p(3.22, -0.22, 0),
          p(3.22, 2.22, 0), p(-0.22, 2.22, 0),
        ], "rgba(13,110,122,0.16)", "#0D6E7A", 2, [8, 6]);
        g.restore();
      }
    }

    if (botA > 0.05) {
      g.save(); g.globalAlpha *= clamp(botA);
      drawPoly(g, [
        [b00[0] + 8, b00[1] + 10], [b30[0] + 8, b30[1] + 10],
        [b32[0] + 8, b32[1] + 10], [b02[0] + 8, b02[1] + 10],
      ], "rgba(25,35,40,0.22)");
      g.restore();
    }

    const dropY = mode === "briefing" ? (1 - clamp(botA, 0, 1.05)) * -52 : 0;
    if (botA > 0.02) {
      drawPoly(g, [
        [b00[0], b00[1] + dropY], [b30[0], b30[1] + dropY],
        [b32[0], b32[1] + dropY], [b02[0], b02[1] + dropY],
      ], "rgba(182,226,232,0.52)", "#3B8796", 2.0);
    }
    if (mode === "briefing" && t > 1.4 && t < 2.2) {
      const pf = span(t, 1.4, 0.8);
      g.save(); g.globalAlpha *= (1 - pf) * 0.45; g.fillStyle = "#FFF4DC";
      for (let i = 0; i < 8; i++) {
        const px = lerp(b00[0], b30[0], i / 7) + (i - 3.5) * pf * 14;
        S.circle(g, px, b00[1] + 6 - pf * 14, 5 + (i % 3) * 3);
      }
      g.restore();
    }

    if (wallA > 0.01) {
      const bt02 = p(0, 2, hNow), bt32 = p(3, 2, hNow), bt00 = p(0, 0, hNow);
      drawPoly(g, [b02, b32, bt32, bt02], "rgba(198,236,242,0.44)", "#5AA4B2", 1.8);
      drawPoly(g, [b00, b02, bt02, bt00], "rgba(176,224,234,0.40)", "#5AA4B2", 1.8);
    }

    // Beat 2: Contrast outside glass (coral tint + laser trace 11.4-14.6s) vs inside water swell (14.6-18.8s)!
    if (mode === "contrast") {
      const glassTint = smooth(span(t, 11.4, 0.5)) * (1 - smooth(span(t, 14.2, 0.5)));
      if (glassTint > 0.02) {
        g.save(); g.globalAlpha *= glassTint * 0.24;
        drawPoly(g, [b00, b30, t30, t00], C.fb);
        drawPoly(g, [b30, b32, t32, t30], C.fb);
        drawPoly(g, [t00, t30, t32, t02], C.fb);
        g.restore();
      }
      const swell = smooth(span(t, 14.7, 1.0)) * (1 - smooth(span(t, 18.8, 0.4)));
      if (swell > 0.01) {
        const wl = swell * 1.18;
        const w00 = p(0, 0, wl), w30 = p(3, 0, wl), w32 = p(3, 2, wl), w02 = p(0, 2, wl);
        const wv = Math.sin(a * 4.2) * 3.8 * swell;
        drawPoly(g, [b02, b32, w32, w02], "rgba(31,166,184,0.34)");
        drawPoly(g, [b00, b30, w30, w00], "rgba(31,166,184,0.42)");
        drawPoly(g, [b30, b32, w32, w30], "rgba(13,110,122,0.46)");
        for (const bub of BUBBLES.slice(0, 12)) {
          const prog = (bub.ph + a * bub.speed) % 1;
          const bx = ox + 28 + bub.u * 292;
          const by = lerp(oy - 12, w00[1] + 10, prog);
          g.fillStyle = `rgba(255,255,255,${(0.6 * swell * (1 - prog * 0.5)).toFixed(2)})`;
          S.circle(g, bx, by, bub.r * 0.85);
        }
        drawPoly(g, [
          [w00[0], w00[1] + wv], [w30[0], w30[1] - wv],
          [w32[0], w32[1] - wv * 0.6], [w02[0], w02[1] + wv * 0.6],
        ], "rgba(122,227,237,0.62)", "#9FF3FA", 1.8);
      }
    }

    // Beat 3 (19-29s): Physical stack of 9 coral-red 1x1 glass tiles flying one-by-one onto the tank!
    if (mode === "rookie") {
      const targets = [
        { lx: 0, wy: 1, hz: 0 }, { lx: 1, wy: 1, hz: 0 }, { lx: 2, wy: 1, hz: 0 },
        { lx: 0, wy: 0, hz: 0 }, { lx: 1, wy: 0, hz: 0 }, { lx: 2, wy: 0, hz: 0 },
        { lx: 0, wy: 1, hz: 1.5 }, { lx: 0, wy: 0, hz: 1.5 }, { lx: 1, wy: 1, hz: 1.5 },
      ];
      const stackX = ox + 492, stackY = oy + 84;
      const tilePoly = (x, y, s) => [
        [x, y], [x + s * PX, y],
        [x + s * PX + s * DX, y + s * DY], [x + s * DX, y + s * DY],
      ];
      const stackIn = backOut(span(t, 21.4, 0.7));
      const launched = targets.filter((_, idx) => t >= 22.6 + idx * 0.30).length;
      const leftInStack = Math.max(0, 9 - launched);
      if (stackIn > 0.02) {
        g.save(); g.globalAlpha *= clamp(stackIn);
        drawPoly(g, tilePoly(stackX - 6, stackY + 4, 0.78), "rgba(184,50,39,0.12)", C.wrong, 1.8, [6, 5]);
        for (let s = 0; s < leftInStack; s++) {
          drawPoly(g, tilePoly(stackX, stackY - s * 7.5, 0.68), C.wrongFill, "#7B1D16", 1.8);
        }
        g.restore();
      }
      targets.forEach((slot, idx) => {
        const fly = smooth(span(t, 22.6 + idx * 0.30, 0.48));
        if (fly <= 0) { return; }
        const dst = [
          p(slot.lx, slot.wy, slot.hz),
          p(slot.lx + 1, slot.wy, slot.hz),
          p(slot.lx + 1, slot.wy + 1, slot.hz),
          p(slot.lx, slot.wy + 1, slot.hz),
        ];
        const src = tilePoly(stackX, stackY - 18, 0.68);
        const lift = Math.sin(fly * Math.PI) * 95;
        const pts = dst.map((d, k) => [lerp(src[k][0], d[0], fly), lerp(src[k][1], d[1], fly) - lift]);
        drawPoly(g, pts, C.wrongFill, "#7B1D16", 2.0);
      });
      const warn = smooth(span(t, 25.9, 0.5));
      if (warn > 0) {
        const pulse = 0.60 + 0.40 * Math.sin(a * 6.5);
        g.save(); g.globalAlpha *= warn * pulse;
        g.lineDashOffset = -a * 48;
        drawPoly(g, [b00, b30, t30, t00], "rgba(184,50,39,0.11)", C.wrong, 4.2, [11, 7]);
        drawPoly(g, [b30, b32, t32, t30], "rgba(184,50,39,0.11)", C.wrong, 4.2, [11, 7]);
        drawPoly(g, [p(1, 0, 1.5), t30, t32, p(2, 2, 1.5), p(2, 1, 1.5), p(1, 1, 1.5)], "rgba(184,50,39,0.11)", C.wrong, 4.2, [11, 7]);
        g.restore();
      }
    }

    // Beat 6 (49-60s): Overhead dropper packs 72 aqua half-foot cubes + lifts glowing 2x2x2 (= 1 cu ft) corner block!
    if (mode === "cubes") {
      const layerStarts = [50.45, 52.05, 53.65];
      const pouring = smooth(span(t, 50.3, 0.35)) * (1 - smooth(span(t, 55.1, 0.35)));
      if (pouring > 0) {
        const railX = ox + 170 + Math.sin(t * 4.2) * 145;
        g.save(); g.globalAlpha *= pouring;
        g.fillStyle = C.tb; S.rrect(g, railX - 24, t02[1] - 46, 48, 20, 8);
        g.fillStyle = "rgba(122,227,237,0.45)";
        S.poly(g, [[railX - 14, t02[1] - 26], [railX + 14, t02[1] - 26], [railX + 26, t02[1] + 22], [railX - 26, t02[1] + 22]]);
        g.restore();
      }

      const pullOut = smooth(span(t, 55.3, 0.7)) * (1 - smooth(span(t, 57.5, 0.7)));
      for (let iz = 0; iz < 3; iz++) {
        for (let iy = 3; iy >= 0; iy--) {
          for (let ix = 0; ix < 6; ix++) {
            const idx = (3 - iy) * 6 + ix;
            const pCube = backOut(span(t, layerStarts[iz] + idx * 0.042, 0.34));
            if (pCube <= 0) { continue; }
            const isUnit = ix < 2 && iy < 2 && iz < 2 && t > 55.2;
            const drop = (1 - pCube) * 0.72;
            const liftX = isUnit ? -0.18 * pullOut : 0;
            const liftZ = isUnit ? 0.24 * pullOut : 0;
            const x0 = ix * 0.5 + liftX, x1 = x0 + 0.5;
            const y0 = iy * 0.5, y1 = y0 + 0.5;
            const z0 = iz * 0.5 + drop + liftZ, z1 = z0 + 0.5;
            const unitPulse = isUnit ? 0.5 + 0.5 * Math.sin(a * 5.2) : 0;
            const fCol = isUnit ? `rgba(242,158,56,${(0.78 + 0.16 * unitPulse).toFixed(2)})` : "rgba(38,176,194,0.70)";
            const tCol = isUnit ? `rgba(255,212,126,${(0.88 + 0.10 * unitPulse).toFixed(2)})` : "rgba(128,230,240,0.84)";
            const rCol = isUnit ? `rgba(202,114,24,${(0.80 + 0.14 * unitPulse).toFixed(2)})` : "rgba(16,126,144,0.76)";
            const edge = isUnit ? "#7D4109" : "rgba(12,78,92,0.52)";
            drawPoly(g, [p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1)], tCol, edge, 1.1);
            drawPoly(g, [p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), p(x1, y0, z1)], rCol, edge, 1.1);
            drawPoly(g, [p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1)], fCol, edge, 1.1);
          }
        }
      }

      const sweepL = smooth(span(t, 57.8, 0.55));
      const sweepW = smooth(span(t, 58.3, 0.55));
      const sweepH = smooth(span(t, 58.8, 0.55));
      if (sweepL > 0) { drawSegment(g, b00, b30, sweepL, "#F5B82E", 5.5); }
      if (sweepW > 0) { drawSegment(g, b30, b32, sweepW, "#F5B82E", 5.5); }
      if (sweepH > 0) { drawSegment(g, b32, t32, sweepH, "#F5B82E", 5.5); }
    }

    // Beat 7 (60-70s): Brushed-steel saltwater pour stream + coral bloom + figure-8 swimming clownfish!
    if (mode === "reef") {
      const fillProg = smooth(span(t, 60.3, 2.0));
      const fillLevel = lerp(0.06, 1.32, fillProg);
      const w00 = p(0, 0, fillLevel), w30 = p(3, 0, fillLevel), w32 = p(3, 2, fillLevel), w02 = p(0, 2, fillLevel);
      drawPoly(g, [b00, b30, b32, b02], "#E8C994", "#C9A56B", 1.5);
      for (let k = 0; k < 5; k++) {
        const cx = ox + 65 + k * 62 + Math.sin(a * 2.4 + k * 1.4) * 18;
        const cy = oy - 18 + Math.cos(a * 1.9 + k * 1.9) * 8;
        g.fillStyle = `rgba(255,250,220,${(0.22 + 0.14 * Math.sin(a * 3.5 + k)).toFixed(2)})`;
        g.beginPath(); g.ellipse(cx, cy, 22, 6, -0.1, 0, Math.PI * 2); g.fill();
      }
      drawPoly(g, [b02, b32, w32, w02], "rgba(18,142,162,0.52)");
      drawPoly(g, [b30, b32, w32, w30], "rgba(14,116,136,0.56)");
      const wGrad = g.createLinearGradient(0, w00[1], 0, b00[1]);
      wGrad.addColorStop(0, "rgba(62,202,216,0.44)"); wGrad.addColorStop(1, "rgba(13,110,122,0.62)");
      drawPoly(g, [b00, b30, w30, w00], wGrad);

      const pourOn = smooth(span(t, 60.3, 0.25)) * (1 - smooth(span(t, 62.2, 0.35)));
      if (pourOn > 0.01) {
        const spoutX = ox + 108, spoutTop = t02[1] - 58, hitY = w00[1] - 12;
        g.save(); g.globalAlpha *= pourOn;
        const wob = Math.sin(a * 18) * 3;
        g.fillStyle = "rgba(74,218,232,0.78)";
        S.poly(g, [[spoutX - 11, spoutTop], [spoutX + 11, spoutTop], [spoutX + 15 + wob, hitY], [spoutX - 15 + wob, hitY]]);
        g.fillStyle = "rgba(218,252,255,0.82)";
        S.poly(g, [[spoutX - 4, spoutTop], [spoutX + 4, spoutTop], [spoutX + 5 - wob * 0.5, hitY], [spoutX - 5 - wob * 0.5, hitY]]);
        g.fillStyle = "#2E5B68"; S.rrect(g, spoutX - 17, spoutTop - 16, 34, 18, 6);
        g.fillStyle = "#5F96A4"; S.rrect(g, spoutX - 11, spoutTop - 12, 22, 6, 3);
        for (const sp of SPLASH) {
          const lp = (sp.ph + a * 2.2) % 1;
          const sx = spoutX + sp.vx * lp * 0.45;
          const sy = hitY + sp.vy * lp + 150 * lp * lp;
          g.fillStyle = `rgba(205,250,255,${(0.85 * (1 - lp)).toFixed(2)})`;
          S.circle(g, sx, sy, sp.r * (1 - lp * 0.4));
        }
        g.restore();
      }

      g.save();
      g.beginPath();
      g.moveTo(b00[0] + 4, b00[1] - 2); g.lineTo(b30[0] - 4, b30[1] - 2);
      g.lineTo(b32[0] - 4, b32[1] - 2); g.lineTo(w32[0] - 4, w32[1] + 4);
      g.lineTo(w02[0] + 4, w02[1] + 4); g.lineTo(w00[0] + 4, w00[1] + 4);
      g.closePath(); g.clip();

      const coralGrow = backOut(span(t, 61.1, 0.9));
      const sway = Math.sin(a * 2.1) * 0.045;
      if (coralGrow > 0.02) {
        g.save();
        g.translate(ox + 96, oy - 4); g.scale(1, clamp(coralGrow, 0.05, 1.08)); g.translate(-(ox + 96), -(oy - 4));
        S.image(g, "coral", ox + 20, oy - 134, 154, 140, { fit: "contain", rotate: sway });
        g.restore();
        g.save();
        g.translate(ox + 286, oy - 10); g.scale(1, clamp(coralGrow, 0.05, 1.08)); g.translate(-(ox + 286), -(oy - 10));
        S.image(g, "coral", ox + 230, oy - 118, 114, 104, { fit: "contain", flipX: true, rotate: -sway * 0.9, alpha: 0.9 });
        g.restore();
      }

      const fishIn = smooth(span(t, 61.8, 0.8));
      if (fishIn > 0.02) {
        const swimPhase = (t - 61.8) * 1.15 + a * 0.25;
        const fx = lerp(ox + 390, ox + 176 + Math.sin(swimPhase) * 108, fishIn);
        const fy = oy - 96 + Math.sin(swimPhase * 2) * 24;
        const dxDt = Math.cos(swimPhase) * 108;
        const facingLeft = fishIn < 0.7 ? true : dxDt < 0;
        const tilt = Math.cos(swimPhase * 2) * 0.12 * (facingLeft ? -1 : 1);
        const wag = 1 + 0.045 * Math.sin(a * 11);
        S.image(g, "fish", fx, fy, 112 * wag, 74 / wag, { anchor: "center", flipX: facingLeft, rotate: tilt });
      }

      for (const bub of BUBBLES) {
        const prog = (bub.ph + a * bub.speed) % 1;
        const bx = ox + 22 + bub.u * 304 + Math.sin(a * 3.4 + bub.ph * 12) * 7;
        const by = lerp(oy - 12, w00[1] + 8, prog);
        g.fillStyle = `rgba(255,255,255,${(0.72 * (1 - prog * 0.45)).toFixed(2)})`;
        S.circle(g, bx, by, bub.r);
      }
      g.restore();

      const wave1 = Math.sin(a * 3.6) * 4.5, wave2 = Math.cos(a * 2.9) * 3.5;
      drawPoly(g, [
        [w00[0], w00[1] + wave1], [w30[0], w30[1] - wave1],
        [w32[0], w32[1] - wave2], [w02[0], w02[1] + wave2],
      ], "rgba(130,236,246,0.58)", "#C2F8FD", 2.2);
    }

    if (wallA > 0.01) {
      const ft00 = p(0, 0, hNow), ft30 = p(3, 0, hNow), ft32 = p(3, 2, hNow);
      drawPoly(g, [b00, b30, ft30, ft00], "rgba(255,255,255,0.10)", "#114D5C", 2.8);
      drawPoly(g, [b30, b32, ft32, ft30], "rgba(220,248,252,0.16)", "#114D5C", 2.8);
    }
    if (lidA > 0.02) {
      const lidDrop = mode === "briefing" ? (1 - clamp(lidA, 0, 1.05)) * -44 : 0;
      drawPoly(g, [
        [t00[0], t00[1] + lidDrop], [t30[0], t30[1] + lidDrop],
        [t32[0], t32[1] + lidDrop], [t02[0], t02[1] + lidDrop],
      ], "rgba(255,255,255,0.18)", "#114D5C", 2.8);
    }

    if (wallA > 0.85) {
      const sheenX = ox + 35 + ((a * 48) % 270);
      g.save();
      g.beginPath(); g.rect(b00[0] + 2, t00[1] + 2, 332, 164); g.clip();
      g.fillStyle = "rgba(255,255,255,0.19)";
      S.poly(g, [[sheenX, t00[1]], [sheenX + 30, t00[1]], [sheenX - 24, b00[1]], [sheenX - 54, b00[1]]]);
      g.restore();
    }

    // Beat 2: Coral perimeter laser tracing all outside glass edges when "Order 1: Glass" arrives (11.3 - 14.6s)!
    if (mode === "contrast" && t > 11.3 && t < 14.7) {
      const trace = smooth(span(t, 11.3, 1.4)) * (1 - smooth(span(t, 14.1, 0.5)));
      const edges = [[b00, b30], [b30, t30], [t30, t00], [t00, b00], [t00, t02], [t02, t32], [t32, t30], [b30, b32], [b32, t32]];
      edges.forEach((e, i) => drawSegment(g, e[0], e[1], clamp(trace * 3.5 - i * 0.22), C.fb, 4.5));
    }

    // Beat 7: Orbiting coral glass-edge glint emphasizing Surface Area around the outside of the living reef tank!
    if (mode === "reef" && t > 62.0) {
      const loop = [b00, b30, b32, t32, t02, t00, b00];
      const u = ((a * 0.28) % 1) * (loop.length - 1);
      const seg = Math.floor(u), frac = u - seg;
      const gx = lerp(loop[seg][0], loop[seg + 1][0], frac);
      const gy = lerp(loop[seg][1], loop[seg + 1][1], frac);
      g.save();
      g.shadowColor = C.fb; g.shadowBlur = 16;
      g.fillStyle = C.fb; S.circle(g, gx, gy, 6.5);
      g.fillStyle = C.white; S.circle(g, gx, gy, 3);
      g.restore();
    }

    // Beat 1: Golden carpenter's tape sweeps all three blueprint dimensions (3.1 - 5.9s)!
    if (mode === "briefing" && t > 3.0 && t < 6.4) {
      const fadeTape = 1 - smooth(span(t, 5.8, 0.55));
      g.save(); g.globalAlpha *= fadeTape;
      tapeSweep(g, b00, b30, smooth(span(t, 3.05, 0.7)), 0, 12);
      tapeSweep(g, b30, b32, smooth(span(t, 3.75, 0.65)), 10, 10);
      tapeSweep(g, b32, t32, smooth(span(t, 4.35, 0.65)), 12, 0);
      g.restore();
    }

    const lAlpha = mode === "briefing" ? backOut(span(t, 3.45, 0.45)) : 1;
    const wAlpha = mode === "briefing" ? backOut(span(t, 4.05, 0.45)) : 1;
    const hAlpha = mode === "briefing" ? backOut(span(t, 4.65, 0.45)) : 1;
    const dimFade = mode === "reef" ? 0.96 : 1;
    const named = mode === "briefing";
    // Length (3 ft) — bold teal dimension arrow + high-contrast pill below front edge.
    if (lAlpha > 0.02) {
      g.save(); g.globalAlpha *= clamp(lAlpha) * dimFade;
      dimArrow(g, [b00[0], b00[1] + 18], [b30[0], b30[1] + 18], C.tb, 8);
      dimPill(g, named ? "Length: 3 ft" : "3 ft", ox + 168, oy + (named ? 56 : 48), named ? 25 : 26, C.tb, named);
      g.restore();
    }
    // Width / Depth (2 ft) — bold coral dimension arrow + high-contrast pill along slanted depth edge.
    if (wAlpha > 0.02) {
      g.save(); g.globalAlpha *= clamp(wAlpha) * dimFade;
      dimArrow(g, [b30[0] + 15, b30[1] + 12], [b32[0] + 15, b32[1] + 12], C.fb, 8);
      if (named) {
        dimPill(g, "Width: 2 ft", b30[0] + 162, b30[1] + 8, 25, C.fb, true);
      } else {
        dimPill(g, "2 ft", b30[0] + 92, b30[1] - 4, 26, C.fb, false);
      }
      g.restore();
    }
    // Height (1 1/2 ft) — bold golden-amber vertical arrow + prominent framed badge beside far-right edge.
    if (hAlpha > 0.02) {
      g.save(); g.globalAlpha *= clamp(hAlpha) * dimFade;
      const ax = t32[0] + 18, midY = (t32[1] + b32[1]) / 2;
      dimArrow(g, [ax, t32[1]], [ax, b32[1]], C.lr, 8);
      if (named) {
        const bx = ax + 16, bw = 136, bh = 104, by = midY - bh / 2;
        g.fillStyle = "rgba(18,55,69,0.16)"; S.rrect(g, bx + 3, by + 4, bw, bh, 14);
        g.fillStyle = "rgba(255,253,248,0.97)"; S.rrect(g, bx, by, bw, bh, 14);
        g.strokeStyle = C.lr; g.lineWidth = 2.8; g.beginPath(); g.roundRect(bx, by, bw, bh, 14); g.stroke();
        g.fillStyle = C.lr; g.beginPath(); g.roundRect(bx, by, bw, 38, [14, 14, 0, 0]); g.fill();
        S.words(g, "Height", bx + bw / 2, by + 20, 24, C.white, "center", 700);
        const mw = S.mathWidth("dim-h", 48);
        S.math(g, "dim-h", bx + (bw - mw) / 2, by + 72, 48);
      } else {
        const mw = S.mathWidth("dim-h", 46);
        const bx = ax + 10, bw = mw + 18, bh = 54, by = midY - bh / 2;
        g.fillStyle = "rgba(18,55,69,0.14)"; S.rrect(g, bx + 2, by + 3, bw, bh, 14);
        g.fillStyle = "rgba(255,253,248,0.96)"; S.rrect(g, bx, by, bw, bh, 14);
        g.strokeStyle = C.lr; g.lineWidth = 2.6; g.beginPath(); g.roundRect(bx, by, bw, bh, 14); g.stroke();
        S.math(g, "dim-h", bx + 9, midY, 46);
      }
      g.restore();
    }

    g.restore();
  }

  /* ---------- Beats 4 & 5 (29 - 49s): Flat 6-panel glass net with pair bridges & square-by-square scan ---------- */
  function drawNet(g, t, a, alpha) {
    if (alpha <= 0) { return; }
    const U = 66, Lpx = 3 * U, Wpx = 2 * U, Hpx = 1.5 * U;
    const bx = 211, by = 300;
    const unfold = smooth(span(t, 29.6, 2.4));
    const showNames = smooth(span(t, 31.8, 0.45)) * (1 - smooth(span(t, 39.0, 0.38)));
    const showAreas = smooth(span(t, 39.5, 0.45));

    const pairBeat4 =
      t >= 32.6 && t < 34.4 ? "tb" :
      t >= 34.4 && t < 36.2 ? "fb" :
      t >= 36.2 && t < 38.0 ? "lr" : null;
    const pairBeat5 =
      t >= 39.4 && t < 41.8 ? "tb" :
      t >= 41.8 && t < 44.0 ? "fb" :
      t >= 44.0 && t < 46.2 ? "lr" :
      t >= 46.55 ? "all" : null;

    g.save();
    g.globalAlpha *= alpha;
    g.fillStyle = "rgba(252,250,245,0.93)"; S.rrect(g, 36, 120, 694, 465, 20);
    g.strokeStyle = C.cardBorder; g.lineWidth = 2; g.beginPath(); g.roundRect(36, 120, 694, 465, 20); g.stroke();

    const panels = [
      { id: "bottom", pair: "tb", x: bx, y: by, w: Lpx, h: Wpx, color: C.tb, name: "Bottom", area: S.values.faceTB.text, cols: 3, rows: 2, p: backOut(span(t, 29.55, 0.55)), hinge: "center" },
      { id: "back", pair: "fb", x: bx, y: by - Hpx, w: Lpx, h: Hpx, color: C.fb, name: "Back", area: S.values.faceFB.text, cols: 3, rows: 1.5, p: backOut(span(t, 29.95, 0.7)), hinge: "bottom" },
      { id: "front", pair: "fb", x: bx, y: by + Wpx, w: Lpx, h: Hpx, color: C.fb, name: "Front", area: S.values.faceFB.text, cols: 3, rows: 1.5, p: backOut(span(t, 30.35, 0.7)), hinge: "top" },
      { id: "left", pair: "lr", x: bx - Hpx, y: by, w: Hpx, h: Wpx, color: C.lr, name: "Left", area: S.values.faceLR.text, cols: 1.5, rows: 2, p: backOut(span(t, 30.75, 0.7)), hinge: "right" },
      { id: "right", pair: "lr", x: bx + Lpx, y: by, w: Hpx, h: Wpx, color: C.lr, name: "Right", area: S.values.faceLR.text, cols: 1.5, rows: 2, p: backOut(span(t, 30.95, 0.7)), hinge: "left" },
      { id: "top", pair: "tb", x: bx + Lpx + Hpx, y: by, w: Lpx, h: Wpx, color: C.tb, name: "Top", area: S.values.faceTB.text, cols: 3, rows: 2, p: backOut(span(t, 31.35, 0.75)), hinge: "left" },
    ];

    for (const f of panels) {
      const s = clamp(f.p, 0, 1.04);
      if (s <= 0.01) { continue; }
      const isLit = pairBeat4 === f.pair || pairBeat5 === f.pair || pairBeat5 === "all";
      g.save();
      if (f.hinge === "center") { g.translate(f.x + f.w / 2, f.y + f.h / 2); g.scale(s, s); g.translate(-(f.x + f.w / 2), -(f.y + f.h / 2)); }
      else if (f.hinge === "bottom") { g.translate(f.x, f.y + f.h); g.scale(1, s); g.translate(-f.x, -(f.y + f.h)); }
      else if (f.hinge === "top") { g.translate(f.x, f.y); g.scale(1, s); g.translate(-f.x, -f.y); }
      else if (f.hinge === "right") { g.translate(f.x + f.w, f.y); g.scale(s, 1); g.translate(-(f.x + f.w), -f.y); }
      else if (f.hinge === "left") { g.translate(f.x, f.y); g.scale(s, 1); g.translate(-f.x, -f.y); }

      if (isLit) {
        g.save();
        g.shadowColor = f.color; g.shadowBlur = 18 * (0.72 + 0.28 * Math.sin(a * 6));
        g.fillStyle = f.color; g.fillRect(f.x, f.y, f.w, f.h);
        g.restore();
      } else {
        g.fillStyle = f.color; g.fillRect(f.x, f.y, f.w, f.h);
      }

      const scanStart = f.pair === "tb" ? 39.5 : f.pair === "fb" ? 41.9 : 44.1;
      if (t >= scanStart && t < scanStart + 2.2) {
        const cCount = Math.ceil(f.cols), rCount = Math.ceil(f.rows);
        let idx = 0;
        for (let r = 0; r < rCount; r++) {
          for (let c = 0; c < cCount; c++) {
            const cw = Math.min(1, f.cols - c) * U, ch = Math.min(1, f.rows - r) * U;
            const lit = smooth(span(t, scanStart + idx * 0.14, 0.28)) * (1 - smooth(span(t, scanStart + 1.45, 0.55)));
            if (lit > 0.02) {
              g.fillStyle = `rgba(255,255,255,${(0.36 * lit).toFixed(2)})`;
              g.fillRect(f.x + c * U + 2, f.y + r * U + 2, cw - 4, ch - 4);
            }
            idx++;
          }
        }
      }

      g.strokeStyle = "rgba(255,255,255,0.32)"; g.lineWidth = 1.5;
      for (let gx = 1; gx < f.cols; gx++) {
        g.beginPath(); g.moveTo(f.x + gx * U, f.y); g.lineTo(f.x + gx * U, f.y + f.h); g.stroke();
      }
      for (let gy = 1; gy < f.rows; gy++) {
        g.beginPath(); g.moveTo(f.x, f.y + gy * U); g.lineTo(f.x + f.w, f.y + gy * U); g.stroke();
      }

      const sheen = ((a * 82 + f.x * 0.45) % (f.w + 180)) - 90;
      g.save();
      g.beginPath(); g.rect(f.x, f.y, f.w, f.h); g.clip();
      g.fillStyle = "rgba(255,255,255,0.16)";
      S.poly(g, [[f.x + sheen, f.y], [f.x + sheen + 34, f.y], [f.x + sheen - 12, f.y + f.h], [f.x + sheen - 46, f.y + f.h]]);
      g.restore();

      g.strokeStyle = C.white; g.lineWidth = 2.6; g.strokeRect(f.x, f.y, f.w, f.h);

      if (showNames > 0.05 && s > 0.88) {
        g.save(); g.globalAlpha *= showNames;
        S.words(g, f.name, f.x + f.w / 2, f.y + f.h / 2, 24, C.white, "center", 700);
        g.restore();
      }
      if (showAreas > 0.05 && s > 0.88) {
        const pairReady =
          f.pair === "tb" ? backOut(span(t, 40.3, 0.45)) :
          f.pair === "fb" ? backOut(span(t, 42.5, 0.45)) :
          backOut(span(t, 44.7, 0.45));
        if (pairReady > 0.05) {
          g.save(); g.globalAlpha *= clamp(pairReady);
          S.words(g, f.area, f.x + f.w / 2, f.y + f.h / 2, 28, C.white, "center", 700);
          g.restore();
        }
      }
      g.restore();
    }

    if (pairBeat4 === "tb") {
      const p = smooth(span(t, 32.7, 0.55));
      g.save(); g.strokeStyle = C.tb; g.lineWidth = 4; g.setLineDash([8, 6]); g.lineDashOffset = -a * 42;
      g.beginPath(); g.moveTo(310, 294); g.quadraticCurveTo(458, 198, lerp(310, 607, p), 294); g.stroke();
      g.restore();
    } else if (pairBeat4 === "fb") {
      const p = smooth(span(t, 34.5, 0.55));
      g.save(); g.strokeStyle = C.fb; g.lineWidth = 4; g.setLineDash([8, 6]); g.lineDashOffset = -a * 42;
      g.beginPath(); g.moveTo(418, 250); g.quadraticCurveTo(468, 366, 418, lerp(250, 482, p)); g.stroke();
      g.restore();
    } else if (pairBeat4 === "lr") {
      const p = smooth(span(t, 36.3, 0.55));
      g.save(); g.strokeStyle = C.lr; g.lineWidth = 4; g.setLineDash([8, 6]); g.lineDashOffset = -a * 42;
      g.beginPath(); g.moveTo(161, 438); g.quadraticCurveTo(310, 560, lerp(161, 458, p), 438); g.stroke();
      g.restore();
    }

    if (unfold > 0.8) {
      g.save(); g.strokeStyle = "rgba(255,255,255,0.88)"; g.lineWidth = 2.4; g.setLineDash([7, 6]);
      g.beginPath();
      g.moveTo(bx, by); g.lineTo(bx + Lpx, by);
      g.moveTo(bx, by + Wpx); g.lineTo(bx + Lpx, by + Wpx);
      g.moveTo(bx, by); g.lineTo(bx, by + Wpx);
      g.moveTo(bx + Lpx, by); g.lineTo(bx + Lpx, by + Wpx);
      g.moveTo(bx + Lpx + Hpx, by); g.lineTo(bx + Lpx + Hpx, by + Wpx);
      g.stroke(); g.restore();
    }

    if (unfold > 0.85) {
      const dm = smooth(span(t, 32.0, 0.5));
      g.save(); g.globalAlpha *= dm;
      // Color-coded architectural arrows + pills matching the 3D tank (teal = Length, coral = Width, gold = Height).
      dimArrow(g, [bx, by - Hpx - 12], [bx + Lpx, by - Hpx - 12], C.tb, 7);
      dimPill(g, "3 ft", bx + Lpx / 2, by - Hpx - 44, 24, C.tb, false);

      dimArrow(g, [bx - Hpx - 12, by], [bx - Hpx - 12, by + Wpx], C.fb, 7);
      dimPill(g, "2 ft", bx - Hpx - 46, by + Wpx / 2, 24, C.fb, false);

      const hAx = bx - 14, hMid = by - Hpx / 2;
      dimArrow(g, [hAx, by - Hpx], [hAx, by], C.lr, 7);
      const mw = S.mathWidth("dim-h", 46);
      const hBx = hAx - mw - 26, hBw = mw + 16, hBh = 52;
      g.fillStyle = "rgba(255,253,248,0.96)"; S.rrect(g, hBx, hMid - hBh / 2, hBw, hBh, 12);
      g.strokeStyle = C.lr; g.lineWidth = 2.4; g.beginPath(); g.roundRect(hBx, hMid - hBh / 2, hBw, hBh, 12); g.stroke();
      S.math(g, "dim-h", hBx + 8, hMid, 46);
      g.restore();
    }

    g.restore();
  }

  return {
    images: {
      bg: "assets/story-workshop.jpg",
      fish: "assets/story-coral-fish.png",
      coral: "assets/story-reef-coral.png",
    },
    beats: [
      { dur: 10, en: "You've been hired to build a custom reef aquarium for the Harbor Science Center! It must be \\(3\\text{ ft}\\) long, \\(2\\text{ ft}\\) wide, and \\(1\\frac{1}{2}\\text{ ft}\\) tall—and you need two supply orders: glass panels and saltwater." },
      { dur: 9, en: "Glass and water measure two completely different things. Flat glass panels wrap the outside faces in square feet (surface area), while saltwater fills the 3D space inside in cubic feet (volume)." },
      { dur: 10, en: "First up: Order 1, the glass panels. A rookie multiplies \\(3 \\times 2 \\times 1\\frac{1}{2} = 9\\) and orders \\(9\\text{ sq ft}\\) of glass. Watch those 9 square-foot tiles fly on: they cover only the bottom and half the top—all four walls are still bare!" },
      { dur: 10, en: "To order the exact glass needed, unfold the aquarium frame into a flat 6-panel net. Opposite faces match in three pairs: top and bottom, front and back, and left and right." },
      { dur: 10, en: "Count the square feet in each pair of glass panels: \\(12\\text{ sq ft}\\) for top and bottom, \\(9\\text{ sq ft}\\) for front and back, and \\(6\\text{ sq ft}\\) for the two ends. Order 1 is ready: \\(12 + 9 + 6 = 27\\text{ sq ft}\\) of glass." },
      { dur: 11, en: "Now fold the tank back up for Order 2: saltwater! Pack the inside with \\(\\frac{1}{2}\\)-ft cubes: \\(6 \\times 4 \\times 3 = 72\\) small cubes. Since 8 small cubes make \\(1\\text{ cu ft}\\), \\(\\frac{72}{8} = 9\\text{ cu ft}\\)—matching \\(3 \\times 2 \\times 1\\frac{1}{2} = 9\\)." },
      { dur: 10, en: "Both supply orders are complete—pour the \\(9\\text{ cu ft}\\) of saltwater and welcome the reef fish to the Harbor Science Center! Unfold a net for surface area (\\(27\\text{ sq ft}\\)), and pack cubes or use \\(V = l \\times w \\times h\\) for volume (\\(9\\text{ cu ft}\\))." },
    ],
    camera: [
      [0, 640, 292, 1.07], [2.2, 640, 360, 1.0, "longTail"], [10.0, 640, 360, 1.0],
      [19.0, 640, 360, 1.0], [20.2, 636, 362, 1.01], [25.8, 636, 362, 1.01],
      [26.3, 622, 366, 1.035, "expoOut"], [27.6, 622, 366, 1.035], [28.6, 640, 360, 1.0],
      [29.0, 640, 360, 1.0], [39.0, 640, 360, 1.0],
      [40.2, 646, 360, 1.015], [46.2, 646, 360, 1.015], [46.8, 640, 360, 1.0, "backOut"], [49.0, 640, 360, 1.0],
      [50.4, 640, 360, 1.0], [55.3, 640, 360, 1.0],
      [56.0, 624, 366, 1.03, "expoOut"], [57.4, 624, 366, 1.03], [58.4, 640, 360, 1.0],
      [60.0, 640, 360, 1.0], [62.2, 640, 358, 1.01, "longTail"], [70.0, 640, 358, 1.01],
    ],
    math: {
      "dim-h": ["1\\frac{1}{2}\\text{ ft}", C.lr],
      "rookie-prod": ["3 \\times 2 \\times 1\\frac{1}{2} = 9", C.ink],
      "rookie-wrong": ["\\text{Glass} = 9\\text{ sq ft?}", C.wrong, { strut: false, mistake: true }],
      "sa-tb": ["2(3 \\times 2) = 12", C.tb, TIGHT],
      "sa-fb": ["2(3 \\times 1\\frac{1}{2}) = 9", C.fb],
      "sa-lr": ["2(2 \\times 1\\frac{1}{2}) = 6", C.lr],
      "sa-tot": ["12 + 9 + 6 = 27\\text{ sq ft}", C.navy, TIGHT],
      "vol-cubes": ["6 \\times 4 \\times 3 = 72", C.tb, TIGHT],
      "vol-div": ["\\frac{72}{8} = 9\\text{ cu ft}", C.navy],
      "vol-form": ["3 \\times 2 \\times 1\\frac{1}{2} = 9\\text{ cu ft}", C.tb],
      "final-sa": ["27\\text{ sq ft}", C.fb, TIGHT],
      "final-vol": ["9\\text{ cu ft}", C.tb, TIGHT],
    },
    draw(g, t, a, lang, cam) {
      drawOceanBackdrop(g, cam, a);
      S.layer(g, cam, 1, () => {
        /* ---------- Beat 1: Mission Briefing — Harbor Science Center Build Order (0 - 10s) ---------- */
        const b1 = 1 - smooth(span(t, 10.0, 0.5));
        if (b1 > 0) {
          topPill(g, "Your Mission: Build a Reef Aquarium", smooth(span(t, 0.3, 0.5)) * b1);
          const cardP = backOut(span(t, 0.5, 0.75));
          const cx = lerp(-80, 38, cardP) - (1 - b1) * 90;
          const cy = 122, cw = 496, ch = 466;
          card(g, cx, cy, cw, ch, "Harbor Science Center", C.navy, clamp(cardP) * b1);
          g.save(); g.globalAlpha *= clamp(cardP) * b1;
          S.words(g, "Build Order: Closed Reef Tank", cx + cw / 2, 218, 24, C.tb, "center", 700);
          S.words(g, "Length 3 ft · Width 2 ft · Height 1.5 ft", cx + cw / 2, 276, 23, C.ink, "center", 600);
          g.strokeStyle = C.cardBorder; g.lineWidth = 2;
          g.beginPath(); g.moveTo(cx + 28, 316); g.lineTo(cx + cw - 28, 316); g.stroke();

          // Order 1 row slides in cleanly (4.2s)
          const o1 = backOut(span(t, 4.2, 0.6));
          if (o1 > 0.02) {
            const ox1 = lerp(28, 0, clamp(o1));
            g.save(); g.globalAlpha *= clamp(o1);
            g.fillStyle = C.fbSoft; S.rrect(g, cx + 26 + ox1, 344, cw - 52, 66, 12);
            g.fillStyle = C.fb; S.rrect(g, cx + 26 + ox1, 344, 12, 66, 6);
            S.words(g, "Order 1: Glass Panels", cx + 54 + ox1, 378, 24, C.ink, "left", 700);
            S.words(g, "? sq ft", cx + cw - 42 + ox1, 378, 24, C.fb, "right", 700);
            g.restore();
          }

          // Order 2 row slides in cleanly (6.0s)
          const o2 = backOut(span(t, 6.0, 0.6));
          if (o2 > 0.02) {
            const ox2 = lerp(28, 0, clamp(o2));
            g.save(); g.globalAlpha *= clamp(o2);
            g.fillStyle = C.tbSoft; S.rrect(g, cx + 26 + ox2, 430, cw - 52, 66, 12);
            g.fillStyle = C.tb; S.rrect(g, cx + 26 + ox2, 430, 12, 66, 6);
            S.words(g, "Order 2: Saltwater", cx + 54 + ox2, 464, 24, C.ink, "left", 700);
            S.words(g, "? cu ft", cx + cw - 42 + ox2, 464, 24, C.tb, "right", 700);
            g.restore();
          }

          const askIn = smooth(span(t, 7.6, 0.5));
          if (askIn > 0) {
            g.save(); g.globalAlpha *= askIn;
            S.words(g, "Find both totals before you build!", cx + cw / 2, 544, 24, C.navy, "center", 700);
            g.restore();
          }
          g.restore();
        }

        /* ---------- Beat 2: Two Different Jobs — Outside Glass vs Inside Water (10 - 19s) ---------- */
        const b2 = smooth(span(t, 10.35, 0.55)) * (1 - smooth(span(t, 19.0, 0.45)));
        if (b2 > 0) {
          topPill(g, "Two Supply Orders, Two Measurements", b2);
          const leftP = backOut(span(t, 11.1, 0.65));
          const leftIn = clamp(leftP) * b2;
          if (leftIn > 0.02) {
            const lx = lerp(-120, 34, leftP);
            card(g, lx, 210, 300, 214, "Order 1: Glass", C.fb, leftIn);
            g.save(); g.globalAlpha *= leftIn;
            S.words(g, "Surface Area", lx + 150, 316, 26, C.fb, "center", 700);
            S.words(g, "Outside panels (sq ft)", lx + 150, 374, 24, C.ink, "center", 500);
            g.restore();
          }
          const rightP = backOut(span(t, 14.5, 0.65));
          const rightIn = clamp(rightP) * b2;
          if (rightIn > 0.02) {
            const rx = lerp(1100, 946, rightP);
            card(g, rx, 210, 300, 214, "Order 2: Water", C.tb, rightIn);
            g.save(); g.globalAlpha *= rightIn;
            S.words(g, "Volume", rx + 150, 316, 26, C.tb, "center", 700);
            S.words(g, "Space inside (cu ft)", rx + 150, 374, 24, C.ink, "center", 500);
            g.restore();
          }
        }

        /* ---------- 3D Tank (Beats 1, 2 & 3: smooth carrier gliding right -> center -> left!) ---------- */
        if (t < 29.55) {
          const toCenter = smooth(span(t, 10.0, 1.1));
          const toLeft = smooth(span(t, 19.0, 1.0));
          const ox = lerp(lerp(608, 398, toCenter), 146, toLeft);
          const fadeOut = 1 - smooth(span(t, 29.0, 0.5));
          const mode = t >= 21.2 ? "rookie" : t >= 10.2 ? "contrast" : "briefing";
          drawTank(g, ox, 544, t, a, mode, fadeOut);
        }

        /* ---------- Beat 3: Rookie clipboard + flying 9-tile demo (19 - 29s) ---------- */
        const b3 = smooth(span(t, 19.4, 0.6)) * (1 - smooth(span(t, 29.0, 0.5)));
        if (b3 > 0) {
          topPill(g, "Does Volume Measure the Glass?", b3);
          const clipSlide = backOut(span(t, 19.4, 0.65));
          const cx = lerp(890, 742, clipSlide);
          card(g, cx, 128, 474, 374, "Rookie Glass Order", C.wrong, b3);
          g.save(); g.globalAlpha *= b3;
          const l1 = smooth(span(t, 20.2, 1.0));
          if (l1 > 0) {
            const w1 = S.mathWidth("rookie-prod", 54);
            S.math(g, "rookie-prod", cx + 237 - w1 / 2, 246, 54, { reveal: l1 });
          }
          const l2 = smooth(span(t, 21.4, 0.9));
          if (l2 > 0) {
            const w2 = S.mathWidth("rookie-wrong", 42);
            S.math(g, "rookie-wrong", cx + 237 - w2 / 2, 342, 42, { reveal: l2 });
            const strike = expoOut(span(t, 26.0, 0.45));
            if (strike > 0) {
              g.strokeStyle = C.wrong; g.lineWidth = 5; g.lineCap = "round";
              g.beginPath();
              g.moveTo(cx + 237 - w2 / 2 - 14, 352);
              g.lineTo(cx + 237 - w2 / 2 - 14 + (w2 + 28) * strike, 330);
              g.stroke();
            }
          }
          const warnTxt = smooth(span(t, 26.1, 0.45));
          if (warnTxt > 0) {
            g.save(); g.globalAlpha *= warnTxt;
            S.words(g, "4 walls still have zero glass!", cx + 237, 444, 24, C.wrong, "center", 700);
            g.restore();
          }
          g.restore();
        }

        /* ---------- Beats 4 & 5: Flat 6-panel net & Glass Cutting Sheet (29 - 49s) ---------- */
        const netAlpha = smooth(span(t, 29.4, 0.6)) * (1 - smooth(span(t, 49.0, 0.5)));
        if (netAlpha > 0) {
          topPill(g, t < 39.0 ? "Order 1: Unfold the 6-Panel Glass Net" : "Order 1: Add All Three Face Pairs", netAlpha);
          drawNet(g, t, a, netAlpha);
          card(g, 756, 120, 476, 465, "Glass Cutting Sheet", C.navy, netAlpha);

          const b4List = 1 - smooth(span(t, 39.0, 0.4));
          if (b4List > 0 && t >= 32.5) {
            const rows = [
              { at: 32.6, y: 242, col: C.tb, name: "Top & Bottom", dims: "3 ft by 2 ft" },
              { at: 34.4, y: 344, col: C.fb, name: "Front & Back", dims: "3 ft by 1.5 ft" },
              { at: 36.2, y: 446, col: C.lr, name: "Left & Right", dims: "2 ft by 1.5 ft" },
            ];
            for (const row of rows) {
              const rp = backOut(span(t, row.at, 0.55));
              if (rp <= 0.02) { continue; }
              const dx = lerp(34, 0, clamp(rp));
              g.save(); g.globalAlpha *= clamp(rp) * b4List * netAlpha;
              g.fillStyle = row.col; S.rrect(g, 782 + dx, row.y - 16, 26, 32, 6);
              S.words(g, row.name, 822 + dx, row.y, 24, C.ink, "left", 700);
              S.words(g, row.dims, 1204 + dx, row.y, 24, C.muted, "right", 600);
              g.restore();
            }
            const footIn = smooth(span(t, 37.6, 0.5)) * b4List * netAlpha;
            if (footIn > 0) {
              g.save(); g.globalAlpha *= footIn;
              S.words(g, "6 glass panels in 3 pairs", 994, 534, 24, C.navy, "center", 700);
              g.restore();
            }
          }

          if (t >= 39.4 && t < 49.5) {
            drawOrbArc(g, [607, 366], [793, 240], 78, smooth(span(t, 40.1, 0.65)), C.tb, 9);
            drawOrbArc(g, [310, 250], [793, 326], 62, smooth(span(t, 42.3, 0.65)), C.fb, 9);
            drawOrbArc(g, [458, 366], [793, 412], 54, smooth(span(t, 44.5, 0.65)), C.lr, 9);
          }

          const b5List = smooth(span(t, 39.4, 0.4)) * (1 - smooth(span(t, 49.0, 0.5)));
          if (b5List > 0) {
            g.save(); g.globalAlpha *= b5List;
            const r1 = smooth(span(t, 40.65, 0.75));
            if (r1 > 0) {
              g.fillStyle = C.tb; S.rrect(g, 782, 224, 22, 32, 6);
              S.math(g, "sa-tb", 822, 240, 38, { reveal: r1 });
            }
            const r2 = smooth(span(t, 42.85, 0.75));
            if (r2 > 0) {
              g.fillStyle = C.fb; S.rrect(g, 782, 310, 22, 32, 6);
              S.math(g, "sa-fb", 822, 326, 52, { reveal: r2 });
            }
            const r3 = smooth(span(t, 45.05, 0.75));
            if (r3 > 0) {
              g.fillStyle = C.lr; S.rrect(g, 782, 396, 22, 32, 6);
              S.math(g, "sa-lr", 822, 412, 52, { reveal: r3 });
            }
            const divP = expoOut(span(t, 46.5, 0.45));
            if (divP > 0) {
              g.strokeStyle = C.cardBorder; g.lineWidth = 3;
              g.beginPath(); g.moveTo(784, 472); g.lineTo(lerp(784, 1204, divP), 472); g.stroke();
            }
            const r4 = backOut(span(t, 46.65, 0.65));
            if (r4 > 0) {
              const wt = S.mathWidth("sa-tot", 40);
              S.math(g, "sa-tot", 994 - wt / 2, 526, 40, { reveal: clamp(r4 * 1.4), alpha: clamp(r4) });
            }
            g.restore();
          }
        }

        /* ---------- Beat 6: Order 2 — Pack 72 half-foot cubes & unit-cube pull-out (49 - 60s) ---------- */
        const b6 = smooth(span(t, 49.4, 0.6)) * (1 - smooth(span(t, 60.0, 0.5)));
        if (b6 > 0) {
          topPill(g, "Order 2: Pack Inside With 1/2-ft Cubes", b6);
          drawTank(g, 146, 506, t, a, "cubes", b6);

          const fillRatio = smooth(span(t, 50.5, 4.6));
          if (fillRatio > 0 && t < 55.5) {
            const barFade = b6 * (1 - smooth(span(t, 55.0, 0.4)));
            g.save(); g.globalAlpha *= barFade;
            g.fillStyle = "rgba(18,55,69,0.16)"; S.rrect(g, 146, 588, 336, 12, 6);
            g.fillStyle = C.tb; S.rrect(g, 146, 588, Math.max(12, 336 * fillRatio), 12, 6);
            g.restore();
          }

          const keyP = backOut(span(t, 55.25, 0.55));
          const keyIn = clamp(keyP) * b6;
          if (keyIn > 0.02) {
            const ky = lerp(652, 616, keyP);
            g.save(); g.globalAlpha *= keyIn;
            g.fillStyle = "rgba(255,244,224,0.95)"; S.rrect(g, 114, ky, 430, 56, 14);
            g.strokeStyle = "#C87A19"; g.lineWidth = 2.5; g.beginPath(); g.roundRect(114, ky, 430, 56, 14); g.stroke();
            S.words(g, "Orange block: 8 cubes = 1 cu ft", 329, ky + 29, 24, "#8A4A08", "center", 700);
            g.restore();
          }
          card(g, 738, 120, 482, 465, "Order 2: Water Volume", C.tb, b6);
          g.save(); g.globalAlpha *= b6;
          const v1 = smooth(span(t, 51.8, 0.8));
          if (v1 > 0) {
            const wv1 = S.mathWidth("vol-cubes", 38);
            S.math(g, "vol-cubes", 979 - wv1 / 2, 238, 38, { reveal: v1 });
            S.words(g, "half-foot cubes", 979, 290, 24, C.muted, "center", 600);
          }
          const v2 = smooth(span(t, 55.4, 0.8));
          if (v2 > 0) {
            const wv2 = S.mathWidth("vol-div", 56);
            S.math(g, "vol-div", 979 - wv2 / 2, 382, 56, { reveal: v2 });
          }
          const v3 = smooth(span(t, 57.6, 0.8));
          if (v3 > 0) {
            const dv = expoOut(span(t, 57.4, 0.45));
            g.strokeStyle = C.cardBorder; g.lineWidth = 2.5;
            g.beginPath(); g.moveTo(772, 444); g.lineTo(lerp(772, 1186, dv), 444); g.stroke();
            const wv3 = S.mathWidth("vol-form", 54);
            S.math(g, "vol-form", 979 - wv3 / 2, 514, 54, { reveal: v3 });
          }
          g.restore();
        }

        /* ---------- Beat 7: Harbor Science Center Grand Opening — Both Orders Complete! (60 - 70s) ---------- */
        const b7 = smooth(span(t, 60.3, 0.65));
        if (b7 > 0) {
          topPill(g, "Exhibit Ready: Harbor Science Center", b7);
          const glide = smooth(span(t, 60.1, 1.0));
          drawTank(g, lerp(280, 398, glide), 544, t, a, "reef", b7);

          const cardsP = backOut(span(t, 61.6, 0.7));
          const cardsIn = clamp(cardsP);
          if (cardsIn > 0.02) {
            const lx = lerp(-120, 34, cardsP);
            const rx = lerp(1100, 946, cardsP);
            card(g, lx, 186, 300, 258, "Order 1: Glass", C.fb, cardsIn);
            card(g, rx, 186, 300, 258, "Order 2: Water", C.tb, cardsIn);
            g.save(); g.globalAlpha *= cardsIn;
            S.words(g, "Surface Area (Net)", lx + 150, 294, 24, C.ink, "center", 600);
            const wsa = S.mathWidth("final-sa", 46);
            S.math(g, "final-sa", lx + 150 - wsa / 2, 376, 46);

            S.words(g, "Volume (Inside)", rx + 150, 294, 24, C.ink, "center", 600);
            const wvl = S.mathWidth("final-vol", 46);
            S.math(g, "final-vol", rx + 150 - wvl / 2, 376, 46);
            g.restore();
          }
        }
      });
    },
  };
}
