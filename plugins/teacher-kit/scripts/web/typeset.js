// Typesetting: LaTeX in, an SVG picture out, by MathJax (Apache 2.0, mathjax.org), loaded from jsdelivr.
//
//   KitTypeset.load().then(function (render) {
//     render("\\frac{1}{2}", { displayMode: false, color: "#1F8A7A" }).then(function (r) { r.svgElement; r.width; r.height; });
//   });
//   KitTypeset.typeset(container, render)   every math span in a container, as the page draws it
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

  // Typeset every math span inside a container. `render` is the MathJax load() gives (LaTeX in, an SVG out).
  function typeset(container, render, color) {
    var spans = Array.prototype.slice.call(container.querySelectorAll(".tex:not(.done)"));
    return Promise.all(spans.map(function (span) {
      var source = span.getAttribute("data-tex");
      // \displaystyle keeps fractions in a sentence full size, so a child can read them on paper.
      return render("{\\displaystyle " + source + "}", { displayMode: false, color: color || "currentColor" }).then(function (result) {
        var svg = result.svgElement;
        if (!svg.getAttribute("width") && result.width) { svg.setAttribute("width", result.width + "ex"); }
        if (!svg.getAttribute("height") && result.height) { svg.setAttribute("height", result.height + "ex"); }
        svg.setAttribute("role", "img");
        svg.setAttribute("aria-label", span.textContent);
        span.textContent = "";
        span.appendChild(svg);
        span.classList.add("done");
      }).catch(function () { span.classList.add("plain"); });
    }));
  }

  return { load: load, typeset: typeset, URL: URL };
});
