// Typesetting: LaTeX in, an SVG picture out, by MathJax (Apache 2.0, mathjax.org), loaded from jsdelivr.
//
//   KitTypeset.load().then(function (render) {
//     render("\\frac{1}{2}", { displayMode: false, color: "#1F8A7A" }).then(function (r) { r.svgElement; r.width; r.height; });
//   });
//
// The worksheet, the answer key and story lessons typeset with it. Animated lessons draw their own equations with
// manim-web. This build (tex-svg-full) carries every TeX extension, \color included, so nothing more is fetched while
// the page runs. The glyphs are kept inside each picture (fontCache "local"), so a picture stands on its own when it
// is copied into a canvas.
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) { module.exports = api; } else { root.KitTypeset = api; }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var URL = "https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-svg-full.js";
  var ready = null;

  function render(latex, o) {
    o = o || {};
    return window.MathJax.tex2svgPromise(latex, { display: !!o.displayMode }).then(function (node) {
      var svg = node.querySelector("svg");
      if (o.color && o.color !== "currentColor") { svg.setAttribute("color", o.color); svg.style.color = o.color; }
      return { svgElement: svg, width: parseFloat(svg.getAttribute("width")) || 0, height: parseFloat(svg.getAttribute("height")) || 0 };
    });
  }

  function load() {
    if (ready) { return ready; }
    ready = new Promise(function (resolve, reject) {
      if (window.MathJax && window.MathJax.tex2svgPromise) { resolve(render); return; }
      window.MathJax = {
        tex: { packages: { "[+]": ["color"] } },
        svg: { fontCache: "local" },
        startup: {
          typeset: false,
          ready: function () { window.MathJax.startup.defaultReady(); window.MathJax.startup.promise.then(function () { resolve(render); }, reject); }
        }
      };
      var script = document.createElement("script");
      script.src = URL; script.async = true;
      script.onerror = function () { reject(new Error("MathJax could not be loaded from jsdelivr.")); };
      document.head.appendChild(script);
    });
    return ready;
  }

  return { load: load, URL: URL };
});
