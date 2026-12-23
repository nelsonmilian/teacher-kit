// How the pages look: colours, type, the picture at the top, the strip under it, and what the levels are called.
// A pack picks a theme with  theme = "football" , or a [theme] table that starts from a built-in theme and
// changes its colours or level names. The theme only dresses the page: the problems carry the theme's world.
(function (root, factory) {
  function loadPackRules() {
    if (root.KitPackRules) { return root.KitPackRules; }
    if (root.KitCore && root.KitCore.PACK_RULES) { return root.KitCore.PACK_RULES; }
    if (typeof require === "function") {
      var fs = require("node:fs"), path = require("node:path");
      var candidates = [
        path.join(__dirname, "..", "pack_rules.json"),
        path.join(__dirname, "..", "src", "pack_rules.json")
      ];
      for (var i = 0; i < candidates.length; i++) {
        if (fs.existsSync(candidates[i])) { return JSON.parse(fs.readFileSync(candidates[i], "utf8")); }
      }
    }
    throw new Error("KitPackRules is not loaded (expected pack_rules.json).");
  }
  var api = factory(loadPackRules());
  if (typeof module === "object" && module.exports) { module.exports = api; }
  root.KitThemes = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (PackRules) {
  "use strict";

  var LEVELS = PackRules.levels.slice();
  var BODY_FONT = '"Lexend", "Atkinson Hyperlegible", "Segoe UI", system-ui, sans-serif';
  var HEX = /^#[0-9A-Fa-f]{6}$/;
  var CODE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/;   // a language code: en, es, ht, pt-BR
  var CHANGEABLE = PackRules.theme_settings.slice();
  var FONT = /^[A-Za-z0-9][A-Za-z0-9 ]{1,39}$/;
  var DATA_IMAGE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
  var IMAGE_LIMIT = 2100000;   // ~1.5 MB raw image as base64

  // An image a page carries in itself, PNG, JPEG or WebP, up to so long (a banner's length if not said): the image,
  // or "" for anything else. web/pages.js and web/figures.js take images with it too.
  function dataImage(uri, limit) {
    return typeof uri === "string" && uri.length <= (limit || IMAGE_LIMIT) && DATA_IMAGE.test(uri) ? uri : "";
  }

  function checkBanner(uri) {
    if (!dataImage(uri)) {
      throw new Error("The theme's banner must be an embedded PNG, JPEG or WebP data image.");
    }
    return uri;
  }

  // A theme's picture is a small drawing in simple shapes. Nothing else is allowed into the page:
  // no scripts, no links, no images, no styles, no event handlers.
  var SHAPES = ["svg", "g", "path", "circle", "ellipse", "rect", "line", "polyline", "polygon"];
  var ATTRIBUTES = ["xmlns", "viewbox", "d", "cx", "cy", "r", "rx", "ry", "x", "y", "width", "height", "x1", "y1", "x2", "y2",
    "points", "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "fill-rule", "opacity", "fill-opacity",
    "stroke-opacity", "transform", "aria-hidden"];
  function checkPicture(svg) {
    var refuse = function (why) { throw new Error("The theme's picture " + why + " It may only use svg, g, path, circle, ellipse, rect, line, polyline and polygon, with plain attributes."); };
    if (typeof svg !== "string" || !/^\s*<svg[\s>]/.test(svg) || !/<\/svg>\s*$/.test(svg)) { refuse("must be one <svg> drawing."); }
    if (svg.length > 12000) { refuse("is too long."); }
    var tag = /<\s*(\/?)\s*([a-zA-Z][\w:-]*)([^>]*)>/g, m;
    var rest = svg.replace(tag, "");
    if (rest.trim()) { refuse("has text or markup outside its shapes."); }
    while ((m = tag.exec(svg)) !== null) {
      if (SHAPES.indexOf(m[2].toLowerCase()) < 0) { refuse("uses <" + m[2] + ">."); }
      var attrs = m[3].replace(/\/\s*$/, ""), a, attr = /([a-zA-Z][\w:-]*)\s*=\s*"([^"]*)"/g, seen = attrs.replace(attr, "");
      if (seen.trim()) { refuse("has an attribute it cannot read."); }
      while ((a = attr.exec(attrs)) !== null) {
        if (ATTRIBUTES.indexOf(a[1].toLowerCase()) < 0) { refuse("uses the attribute " + a[1] + "."); }
        if (/url\(|javascript:|[<>&]/i.test(a[2])) { refuse("has a value that points elsewhere."); }
      }
    }
    return svg;
  }

  function footballPicture() {
    return '<svg viewBox="0 0 120 80" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<g transform="rotate(-22 60 40)">' +
      '<ellipse cx="60" cy="40" rx="54" ry="30" fill="#8A4119" stroke="#5B2A0E" stroke-width="2.5"/>' +
      '<path d="M24 17 Q17 40 24 63 M96 17 Q103 40 96 63" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round"/>' +
      '<path d="M42 40 H78 M47 35 V45 M53.5 35 V45 M60 35 V45 M66.5 35 V45 M73 35 V45" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round"/>' +
      "</g></svg>";
  }

  // A ball: a black pentagon in the middle, lines out to the edge, and part-pentagons at the rim.
  function soccerPicture() {
    var c = 40, r = 34;
    function pentagon(x, y, size, turn) {
      var pts = [];
      for (var k = 0; k < 5; k++) {
        var a = (turn + 72 * k) * Math.PI / 180;
        pts.push((x + size * Math.cos(a)).toFixed(1) + "," + (y + size * Math.sin(a)).toFixed(1));
      }
      return pts.join(" ");
    }
    var parts = ['<circle cx="' + c + '" cy="' + c + '" r="' + r + '" fill="#FFFFFF"/>',
                 '<polygon points="' + pentagon(c, c, 12, -90) + '" fill="#1A2328"/>'];
    for (var k = 0; k < 5; k++) {
      var a = (-90 + 72 * k) * Math.PI / 180;
      parts.push('<line x1="' + (c + 12 * Math.cos(a)).toFixed(1) + '" y1="' + (c + 12 * Math.sin(a)).toFixed(1) +
        '" x2="' + (c + r * Math.cos(a)).toFixed(1) + '" y2="' + (c + r * Math.sin(a)).toFixed(1) + '" stroke="#1A2328" stroke-width="2.2"/>');
      var rim = (-90 + 72 * k + 36) * Math.PI / 180;
      parts.push('<polygon points="' + pentagon(c + 33 * Math.cos(rim), c + 33 * Math.sin(rim), 10, -90 + 72 * k + 36) +
        '" fill="#1A2328" clip-path="url(#ball)"/>');
    }
    parts.push('<circle cx="' + c + '" cy="' + c + '" r="' + r + '" fill="none" stroke="#1A2328" stroke-width="3"/>');
    return '<svg viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<defs><clipPath id="ball"><circle cx="' + c + '" cy="' + c + '" r="' + r + '"/></clipPath></defs>' + parts.join("") + "</svg>";
  }

  function pencilPicture() {
    return '<svg viewBox="0 0 120 80" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<g transform="rotate(-28 60 40)">' +
      '<rect x="4" y="31" width="10" height="18" rx="3" fill="#E58C9C"/>' +
      '<rect x="13" y="31" width="10" height="18" fill="#B9C3CE"/>' +
      '<rect x="22" y="31" width="62" height="18" fill="#F2B93B"/>' +
      '<rect x="22" y="31" width="62" height="6" fill="#F7CD6A"/>' +
      '<path d="M84 31 L106 40 L84 49 Z" fill="#EBCB9C"/>' +
      '<path d="M98 36.7 L106 40 L98 43.3 Z" fill="#2B3440"/>' +
      "</g></svg>";
  }

  // The middle of a football field: an end zone, the yard lines from 10 to 50 and back, an end zone.
  function yardLines() {
    var marks = [10, 20, 30, 40, 50, 40, 30, 20, 10].map(function (y) { return "<span>" + y + "</span>"; }).join("");
    return '<div class="strip strip-field" aria-hidden="true"><span class="end"></span>' + marks + '<span class="end"></span></div>';
  }
  function band() { return '<div class="strip strip-band" aria-hidden="true"></div>'; }
  var BAND_CSS = ".strip-band { background: repeating-linear-gradient(135deg, var(--accent) 0 14px, color-mix(in srgb, var(--accent) 78%, #FFFFFF) 14px 28px); }";

  function pitch() { return '<div class="strip strip-pitch" aria-hidden="true"><span class="half"></span><span class="half"></span></div>'; }
  function ruler() {
    var marks = "";
    for (var i = 0; i < 16; i++) { marks += "<span></span>"; }
    return '<div class="strip strip-ruler" aria-hidden="true">' + marks + "</div>";
  }

  var FIELD_CSS = [
    ".strip-field { display: grid; grid-template-columns: 1.2fr repeat(9, 1fr) 1.2fr; background: var(--field); }",
    ".strip-field span { display: grid; place-items: center; border-left: 2px solid rgba(255,255,255,.92); color: #FFFFFF;",
    "  font: 400 8.5pt/1 var(--display); letter-spacing: .04em;",
    "  background-image: repeating-linear-gradient(90deg, rgba(255,255,255,.8) 0 1.5px, transparent 1.5px 20%),",
    "                    repeating-linear-gradient(90deg, rgba(255,255,255,.8) 0 1.5px, transparent 1.5px 20%);",
    "  background-size: 100% 4px, 100% 4px; background-position: 0 0, 0 100%; background-repeat: no-repeat; }",
    ".strip-field .end { background: var(--accent); border-left: 0; }",
    ".strip-field .end:last-child { border-left: 2px solid rgba(255,255,255,.92); }",
    ".theme-football .score { background: var(--accent); color: #FFFFFF; }",
    ".theme-football .score .box { border-color: #FFFFFF; }"
  ].join("\n");

  var PITCH_CSS = [
    ".strip-pitch { position: relative; display: grid; grid-template-columns: 1fr 1fr; border: 2px solid #FFFFFF;",
    "  background: repeating-linear-gradient(90deg, var(--field) 0 .45in, var(--field-alt) .45in .9in); }",
    ".strip-pitch .half { position: relative; }",
    ".strip-pitch .half + .half { border-left: 2px solid #FFFFFF; }",
    '.strip-pitch .half::before { content: ""; position: absolute; top: 18%; bottom: 18%; width: .5in; border: 2px solid #FFFFFF; }',
    ".strip-pitch .half:first-child::before { left: -2px; }",
    ".strip-pitch .half:last-child::before { right: -2px; }",
    '.strip-pitch::after { content: ""; position: absolute; left: 50%; top: 50%; width: .62in; height: .62in;',
    "  border: 2px solid #FFFFFF; border-radius: 50%; transform: translate(-50%, -50%); }"
  ].join("\n");

  var RULER_CSS = [
    ".strip-ruler { display: grid; grid-template-columns: repeat(16, 1fr); background: var(--tint); border: 1.5px solid var(--grid-strong); }",
    ".strip-ruler span { border-left: 1.5px solid var(--grid-strong); padding: 1px 0 0 3px; font: 600 7.5pt/1 var(--body); color: var(--accent);",
    "  background-image: repeating-linear-gradient(90deg, var(--grid-strong) 0 1px, transparent 1px 10%),",
    "                    linear-gradient(90deg, transparent calc(50% - .75px), var(--grid-strong) calc(50% - .75px) calc(50% + .75px), transparent calc(50% + .75px));",
    "  background-size: 100% 28%, 100% 55%; background-position: 0 100%, 0 100%; background-repeat: no-repeat; }",
    ".strip-ruler span:first-child { border-left: 0; }"
  ].join("\n");

  var THEMES = {
    classic: {
      name: "classic", label: { en: "Classic", es: "Clásico" },
      display: '"Fredoka", "Trebuchet MS", system-ui, sans-serif', displayWeight: 600, displayTracking: "0",
      fontQuery: "Fredoka:wght@500;600", badgeRadius: "10px",
      palette: { ink: "#1C2733", muted: "#566372", accent: "#2C64A8", accent2: "#A4471B", tint: "#EEF3FA",
        grid: "#DDE6F1", "grid-strong": "#B7C9DE", desk: "#E3E9F0", field: "#2C64A8", "field-alt": "#2C64A8" },
      stage: { accent: "#7FB2EE", accent2: "#F2A272", background: "#101820" },
      levels: { practice: { en: "Practice", es: "Práctica" }, stretch: { en: "Stretch", es: "Un paso más" },
        challenge: { en: "Challenge", es: "Reto" } },
      score: { en: "Score", es: "Puntos" }, emblem: pencilPicture(), strip: ruler(), css: RULER_CSS
    },
    football: {
      name: "football", label: { en: "American football", es: "Fútbol americano" },
      display: '"Graduate", "Rockwell", "Georgia", serif', displayWeight: 400, displayTracking: ".01em",
      fontQuery: "Graduate", badgeRadius: "7px",
      palette: { ink: "#1E2A20", muted: "#58675A", accent: "#2F6B33", accent2: "#8A4119", tint: "#EDF5EB",
        grid: "#DCE9D8", "grid-strong": "#AFCAA9", desk: "#E2EBE0", field: "#3E8E45", "field-alt": "#3E8E45" },
      stage: { accent: "#7CC383", accent2: "#E0A070", background: "#0B120C" },
      levels: { practice: { en: "Warm-up", es: "Calentamiento" }, stretch: { en: "Game time", es: "Hora del partido" },
        challenge: { en: "Overtime", es: "Tiempo extra" } },
      score: { en: "Score", es: "Marcador" }, emblem: footballPicture(), strip: yardLines(), css: FIELD_CSS
    },
    soccer: {
      name: "soccer", label: { en: "Soccer", es: "Fútbol" },
      display: '"Saira Condensed", "Arial Narrow", "Helvetica Neue", sans-serif', displayWeight: 700, displayTracking: ".01em",
      fontQuery: "Saira+Condensed:wght@600;700", badgeRadius: "50%",
      palette: { ink: "#1A2328", muted: "#55636A", accent: "#0F6E5C", accent2: "#A03A16", tint: "#E9F5F1",
        grid: "#D6EAE3", "grid-strong": "#A7D0C3", desk: "#E0ECE8", field: "#3F9A57", "field-alt": "#4FAA66" },
      stage: { accent: "#5FD0B4", accent2: "#F09A70", background: "#0A1412" },
      levels: { practice: { en: "Warm-up", es: "Calentamiento" }, stretch: { en: "Second half", es: "Segundo tiempo" },
        challenge: { en: "Penalty kicks", es: "Penales" } },
      score: { en: "Score", es: "Marcador" }, emblem: soccerPicture(), strip: pitch(), css: PITCH_CSS
    }
  };

  function copy(value) { return JSON.parse(JSON.stringify(value)); }

  // Turn what a pack says about its theme into a full theme. Throw for anything the kit cannot use.
  function resolve(spec) {
    if (spec === undefined || spec === null) { spec = { base: "classic" }; }
    else if (typeof spec === "string") { spec = { base: spec }; }
    if (typeof spec !== "object" || Array.isArray(spec)) { throw new Error('theme must be a name such as "football", or a [theme] table.'); }
    var unknown = Object.keys(spec).filter(function (k) { return CHANGEABLE.indexOf(k) < 0; }).sort();
    if (unknown.length) { throw new Error("The theme has settings the kit does not know: " + unknown.join(", ") + ". It can change: " + CHANGEABLE.join(", ") + "."); }
    var base = String(spec.base || "classic").trim().toLowerCase();
    if (!THEMES[base]) { throw new Error("There is no theme '" + base + "'. Choose one of: " + Object.keys(THEMES).join(", ") + "."); }
    var theme = copy(THEMES[base]);
    if ("name" in spec) {
      var nm = spec.name || {}, codes = Object.keys(nm);
      if (!codes.length) { throw new Error("The theme's name needs a name in each of the pack's languages, such as en = \"Baking\"."); }
      theme.label = {};
      codes.forEach(function (code) {
        if (!CODE.test(code)) { throw new Error("The theme's name is keyed by language code (en, es, ht, ...), not " + code + "."); }
        if (typeof nm[code] !== "string" || !nm[code].trim() || nm[code].length > 40) { throw new Error("The theme's name in " + code + " must be up to 40 letters."); }
        theme.label[code] = nm[code];
      });
      theme.name = "custom";
    }
    if ("font" in spec) {
      if (typeof spec.font !== "string" || !FONT.test(spec.font)) { throw new Error("The theme's font must be the plain name of a Google font, such as Baloo 2."); }
      theme.display = '"' + spec.font + '", "Trebuchet MS", system-ui, sans-serif';
      theme.displayWeight = 400; theme.displayTracking = "0";
      theme.fontQuery = spec.font.replace(/ /g, "+");
    }
    if ("emblem" in spec) { theme.emblem = checkPicture(spec.emblem); }
    if ("banner" in spec) { theme.banner = checkBanner(spec.banner); }
    if ("strip" in spec) {
      var strips = { ruler: [ruler, RULER_CSS], field: [yardLines, FIELD_CSS], pitch: [pitch, PITCH_CSS], band: [band, BAND_CSS],
        none: [function () { return ""; }, ""] };
      if (!strips[spec.strip]) { throw new Error("The theme's strip must be one of: " + Object.keys(strips).join(", ") + "."); }
      theme.strip = strips[spec.strip][0]();
      theme.css = strips[spec.strip][1];
    }
    ["accent", "accent2", "tint"].forEach(function (key) {
      if (key in spec) {
        if (typeof spec[key] !== "string" || !HEX.test(spec[key])) { throw new Error("The theme's " + key + " must be a colour written like #2C64A8."); }
        theme.palette[key] = spec[key];
      }
    });
    var levels = spec.levels || {};
    Object.keys(levels).forEach(function (level) {
      if (LEVELS.indexOf(level) < 0) { throw new Error("The theme names a level '" + level + "'. The levels are: " + LEVELS.join(", ") + "."); }
      Object.keys(levels[level]).forEach(function (language) {
        var words = levels[level][language];
        if (!CODE.test(language)) { throw new Error("A level name is keyed by language code (en, es, ht, ...), not " + language + "."); }
        if (typeof words !== "string" || !words.length || words.length > 30) {
          throw new Error("Each level name is up to 30 letters (" + level + ", " + language + ").");
        }
        theme.levels[level][language] = words;
      });
    });
    return theme;
  }

  function cssVariables(theme) {
    var palette = Object.keys(theme.palette).map(function (k) { return "--" + k + ": " + theme.palette[k] + "; "; }).join("");
    return ":root { " + palette + "--display: " + theme.display + "; --display-weight: " + theme.displayWeight +
      "; --display-tracking: " + theme.displayTracking + "; --badge-radius: " + theme.badgeRadius + "; --body: " + BODY_FONT + "; }";
  }

  function fontLink(theme) {
    return "https://fonts.googleapis.com/css2?family=Lexend:wght@400;500;600&family=" + theme.fontQuery + "&display=swap";
  }

  // Colours for the animation, which is drawn on a dark stage so it reads on a projector.
  function lessonColors(theme) {
    return { ink: "#F4F7F5", muted: "#9AA8A0", accent: theme.stage.accent, accent2: theme.stage.accent2,
      good: "#7CD992", bad: "#FF8A80", spanish: "#FFD479", background: theme.stage.background };
  }

  return { THEMES: THEMES, LEVELS: LEVELS, resolve: resolve, cssVariables: cssVariables, fontLink: fontLink,
    lessonColors: lessonColors, BODY_FONT: BODY_FONT, HEX: HEX, DATA_IMAGE: DATA_IMAGE, dataImage: dataImage };
});
