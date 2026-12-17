// Every claim, a fact the Rust engine confirms when the page is built.
export const checked = {
  facts: [
    ["15 / 3 == 5", "15 eggs are 5 batches of 3"],
    ["5 * 2 == 10", "5 batches of 2 cups are 10 cups"],
    ["2/3 == 10/15", "2/3 = 10/15"],
    ["(2 + 12)/(3 + 12) != 2/3", "adding 12 to both changes the recipe: 14/15 is not 2/3"],
  ],
};

export default function story(S) {
  const { span, clamp, lerp, ease } = S;

  const EGG = "#D9622B", CUP = "#2C64A8", WRONG = "#C23B2E", INK = "#2A2420";
  const SAY = { en: { batch: "batch" } };   // every word drawn in the picture, one entry per pack language
  const R = S.rng(3);
  const FLOUR = Array.from({ length: 40 }, () => ({ x: R() * 1400 - 60, y: 80 + R() * 520, v: 4 + R() * 8, r: 1.5 + R() * 2.5 }));
  const TRAY_Y = 560, trayX = (i) => 160 + i * 190;
  const shown = (i, t) => (i === 0 ? ease.backOut(span(t, 1.2, 0.6)) : ease.backOut(span(t, 16.2 + i * 0.45, 0.5)));

  function tray(g, i, t, lang) {
    const p = shown(i, t);
    if (p <= 0) { return; }
    const x = trayX(i);
    g.save(); g.translate(x, TRAY_Y); g.scale(p, p);
    g.fillStyle = "#B98A5E"; S.rrect(g, -80, -50, 160, 100, 14);
    for (const dx of [-42, 0, 42]) { g.fillStyle = "#FFF6E8"; S.circle(g, dx, -18, 17); g.fillStyle = EGG; S.circle(g, dx, -18, 6); }
    for (const dx of [-24, 24]) { g.fillStyle = CUP; S.rrect(g, dx - 17, 6, 34, 30, 6); g.fillStyle = "#F4F7FB"; S.rrect(g, dx - 14, 8, 28, 9, 4); }
    g.restore();
    if (p > 0.95) { S.words(g, SAY[lang].batch + " " + (i + 1), x, TRAY_Y + 76, 22, INK); }
  }
  function card(g, t) {
    g.fillStyle = "#3E2E22"; S.rrect(g, 990, 120, 270, 300, 12);
    g.fillStyle = "#F7F0E1"; S.rrect(g, 1000, 130, 250, 280, 8);
    S.math(g, "question", 1020, 195, 50, { reveal: span(t, 8.4, 1.2) });
    S.math(g, "wrong", 1020, 270, 50, { reveal: span(t, 10.2, 1.4) });
    const strike = span(t, 25.4, 0.4);
    if (strike > 0) { g.save(); g.translate(1014, 292); g.rotate(-0.14); g.fillStyle = WRONG; g.fillRect(0, -2, 226 * ease.expoOut(strike), 4); g.restore(); }
    S.math(g, "times-5", 1020, 350, 50, { alpha: ease.smooth(span(t, 26.0, 0.6)) });
    const land = ease.backOut(span(t, 27.4, 0.45));
    if (land > 0) { S.math(g, "answer", 1028 + S.mathWidth("times-5", 50), 350, 50, { alpha: clamp(land * 1.5) }); }
  }

  return {
    beats: [
      { dur: 7, en: "One batch of dough uses 2 cups of flour for every 3 eggs." },
      { dur: 8, en: "The baker has 15 eggs. The card says: add 12 eggs, so add 12 cups too. That makes 14 cups." },
      { dur: 10, en: "Lay the eggs out in batches of 3: that is 5 batches. Each batch needs 2 cups, so 5 batches need 10 cups, not 14." },
      { dur: 8, en: "The same recipe five times over: 2/3 = 10/15. Adding the same amount to both changes the recipe." },
    ],
    camera: [
      [0, 640, 360, 1], [1.4, 640, 360, 1], [3.2, 330, 470, 1.5],            // push in to the first batch
      [7.0, 330, 470, 1.5], [8.2, 1125, 270, 1.6],                           // glide to the recipe card
      [15.0, 1125, 270, 1.6], [16.4, 600, 430, 0.95, "longTail"],            // pull out: all the batches
      [25.0, 600, 430, 0.95], [26.0, 1125, 270, 1.6],                        // glide back to the card
    ],
    math: {
      question: ["\\frac{\\color{#2C64A8}{2}}{\\color{#D9622B}{3}} = \\frac{?}{\\color{#D9622B}{15}}", INK],
      wrong: ["\\frac{2+12}{3+12} = \\frac{14}{15}", WRONG],
      "times-5": ["\\frac{\\color{#2C64A8}{2} \\times 5}{\\color{#D9622B}{3} \\times 5} =", INK],
      answer: ["\\frac{\\color{#2C64A8}{10}}{\\color{#D9622B}{15}}", INK],
    },
    draw(g, t, a, lang, cam) {
      const wall = g.createLinearGradient(0, 0, 0, 720);
      wall.addColorStop(0, "#F6E3C8"); wall.addColorStop(1, "#EBCDA6");
      g.fillStyle = wall; g.fillRect(0, 0, 1280, 720);
      S.layer(g, cam, 0.4, () => {                                          // the window: sky and a drifting cloud
        g.fillStyle = "#BFE0F2"; S.rrect(g, 120, 90, 300, 220, 10);
        g.fillStyle = "#FFFFFF"; const cx = 150 + ((a * 12) % 300);
        for (const [dx, r] of [[0, 18], [22, 24], [46, 16]]) { S.circle(g, Math.min(cx + dx, 400), 160, r); }
        g.fillStyle = "#8A6A4E"; g.fillRect(266, 90, 8, 220); g.fillRect(120, 196, 300, 8);
      });
      S.layer(g, cam, 1, () => {
        g.fillStyle = "#7A5A3E"; S.circle(g, 640, 170, 52); g.fillStyle = "#FFF6E8"; S.circle(g, 640, 170, 44);
        g.save(); g.translate(640, 170); g.rotate(a * 1.05); g.fillStyle = INK; g.fillRect(-2, -38, 4, 38); g.restore();   // the clock ticks on
        g.fillStyle = "#C49A6C"; g.fillRect(-300, 480, 1900, 300);                                                          // the counter
        g.fillStyle = "#A87D52"; g.fillRect(-300, 480, 1900, 14);
        for (let i = 0; i < 5; i++) { tray(g, i, t, lang); }
        g.save(); g.translate(1125, 40); g.rotate(Math.sin(a * 1.6) * 0.12);                                              // a lamp swaying over the card
        g.fillStyle = "#5C4430"; g.fillRect(-2, 0, 4, 46); g.fillStyle = "#E0A030"; S.poly(g, [[-34, 76], [-18, 44], [18, 44], [34, 76]]);
        g.fillStyle = "rgba(255,226,150,0.35)"; S.poly(g, [[-34, 76], [34, 76], [70, 150], [-70, 150]]); g.restore();
        card(g, t);
        for (const d of FLOUR) {
          const x = ((d.x + a * d.v) % 1400 + 1400) % 1400 - 60, y = d.y + Math.sin(a * 0.8 + d.x) * 8;
          g.fillStyle = "rgba(255,255,255,0.5)"; S.circle(g, x, y, d.r);
        }
      });
    },
  };
}
