// Run every answer check in a pack, the same checks build_page.py runs as it builds the page.
//
//     node check_answers.mjs PACK.toml [PACK.toml ...]
//     node check_answers.mjs --plan PLAN.toml     (a lesson plan: its quick check, and the math in its words)
//     node check_answers.mjs --items ITEMS.toml   (items written in a chat and not on a page, each with its check)
//     node check_answers.mjs PACK.toml --lesson LESSON.js   or   --story STORY.js
//                                                 (and the math the page's lesson or story shows)
//
// Needs Node and Python 3.11 or newer (Python reads the TOML file). Exits with 1 if any answer is not confirmed,
// or if a number nothing checked is to be looked at again: one a check uses that its problem does not state and has
// not marked as known, or one typed on the key's picture.
//
// build_page.py and lesson_plan.py hand it a pack or a plan on stdin with --page or --plan-page: it checks the
// answers and draws the page's tabs from what they worked out, so the page itself runs no check.
//
// Each check is run twice: as this computer runs it, and in the interpreter (web/sval.min.js), which counts the
// check's turns so that one that never ends is stopped the same way on every computer. Where the two differ, or the
// interpreter cannot read the check or follow it to its end, the check is refused, so the key comes out the same
// whichever computer builds the page. A check that never ends is stopped after 2 seconds.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { loadKitWasm, reportToKitResults } from "./kit_check.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const web = existsSync(join(here, "web")) ? join(here, "web") : join(here, "..", "web");
let wasmKitPromise = null;
// A pack whose answers the Rust engine checks (checker = "dsl"): what its page draws and typesets is still checked
// by the engine that draws it, and said beside the answers.
async function checkWithWasm(text) {
  wasmKitPromise = wasmKitPromise || loadKitWasm();
  const wasm = await wasmKitPromise;
  const results = reportToKitResults(wasm.checkPackJson(text), JSON.parse(text));
  return JSON.parse(kit.drawn(text, JSON.stringify(results)));
}

// One sandbox holds the engine, the interpreter and every check, with nothing of Node in it. A check is handed its
// names the way a page hands them, so it reads them as fast as it does there, and a list it makes is a list to the
// engine: `instanceof Array` is true here as it is in a page.
const context = vm.createContext({});
for (const file of ["core.js", "sval.min.js"]) vm.runInContext(readFileSync(join(web, file), "utf8"), context, { filename: file });
const kit = vm.runInContext(`KitRun = (function () {
  var slot = { code: "", names: null, out: null }, interpreted = KitCore.interpreter(Sval);
  return {
    slot: slot,
    here: function () { slot.out = KitCore.runIn(slot.code, slot.names); },
    there: function () { slot.out = interpreted(slot.code, slot.names); },
    both: function (first, second) { return KitCore.bothWays(first, second); },
    check: function (text, run) { return KitCore.checkPack(JSON.parse(text), run); },
    drawn: function (text, results) { var done = JSON.parse(results); return JSON.stringify(KitCore.withDrawn(done, KitCore.drawnChecks(JSON.parse(text), done))); },
    // A page, drawn from its pack and the results of its checks: each tab in each language it shows (web/view.js).
    page: function (text, results, plays, layoutFn) {
      return JSON.stringify(KitView.page(JSON.parse(text), results, { lesson: plays, layout: layoutFn || null }));
    },
    // A lesson plan's page: its quick check's words and picture, its teaching figures and its answer.
    plan: function (text, results) { return JSON.stringify(KitView.plan(JSON.parse(text), results)); },
    off: function () { KitCore.steadyOff(true); }
  };
})()`, context);
const HERE = new vm.Script("KitRun.here()"), THERE = new vm.Script("KitRun.there()");

// One run of one check, stopped if it goes on too long. The interpreter counts a check's turns and stops it by the
// count, the same on every computer: its limit here is for what no count sees.
function timed(script, code, names, seconds) {
  Object.assign(kit.slot, { code, names, out: null });
  try {
    script.runInContext(context, { timeout: seconds * 1000 });
    return kit.slot.out;
  } catch (error) {
    kit.off();   // a check stopped where it stood put nothing back
    return { error: error && error.code === "ERR_SCRIPT_EXECUTION_TIMEOUT"
      ? `It was stopped after ${seconds} seconds${script === THERE ? " in the interpreter" : ""}: it may never end. A loop needs a turn at which it stops.`
      : (error && error.message) || String(error) };
  }
}
// names: what a check can use, from the core: F, range, sum, the problem's picture, its given numbers and the rest.
const bothWays = kit.both((code, names) => timed(HERE, code, names, 2), (code, names) => timed(THERE, code, names, 30));

// A lesson or a story the page plays: --lesson LESSON.js or --story STORY.js, anywhere after the pack.
const shows = [];
const args = process.argv.slice(2).filter((arg, at, all) => {
  if (arg === "--lesson" || arg === "--story") { shows.push({ kind: arg.slice(2), path: all[at + 1] }); return false; }
  return !(at > 0 && (all[at - 1] === "--lesson" || all[at - 1] === "--story"));
});
process.argv = process.argv.slice(0, 2).concat(args);
const plans = process.argv[2] === "--plan", items = process.argv[2] === "--items";
// --page: for build_page.py. The pack, as build_page.py reads it, comes on stdin and its checks run as above. Then the
// page is drawn, each of its tabs in each language it shows, with what the checks found (web/view.js), and printed as
// JSON: results, page, and ok, which says whether every answer is confirmed with nothing to look at again, with said
// saying why where it is not. The page carries what is drawn here, and of the engine only what a lesson, a story or
// answers typed on screen work out as they run.
// --plays: the page plays a lesson or a story. --layout LAYOUT.js: a book's own layout.
// --plan-page: the same for lesson_plan.py, from the data its page carries: its quick check, pictures and answer.
if (process.argv[2] === "--page" || process.argv[2] === "--plan-page") {
  for (const file of ["themes.js", "figures.js", "pages.js", "view.js"]) vm.runInContext(readFileSync(join(web, file), "utf8"), context, { filename: file });
  let layoutFn = null;
  const atLayout = process.argv.indexOf("--layout");
  if (atLayout >= 0 && process.argv[atLayout + 1]) {
    const src = readFileSync(process.argv[atLayout + 1], "utf8").replace(
      /^\s*export\s+default\s+function\s+layout\s*\(\s*([A-Za-z_$][\w$]*)(?:\s*,\s*([A-Za-z_$][\w$]*))?\s*\)/m,
      (_, a, b) => `globalThis.__kitLayout = function layout(${a}${b ? ", " + b : ""})`
    );
    vm.runInContext(src, context, { filename: process.argv[atLayout + 1] });
    layoutFn = context.__kitLayout || null;
  }
  const text = readFileSync(0, "utf8");
  const parsed = JSON.parse(text);
  const results = parsed.checker === "dsl" ? await checkWithWasm(text) : kit.check(text, bothWays);
  const said = results.filter((r) => !r.ok || (r.doubts || []).length).map((r) => `${r.id}: ${(r.ok ? r.doubts : r.notes).join(" ")}`);
  let out;
  try {
    const drawn = process.argv[2] === "--plan-page" ? kit.plan(text, results) : kit.page(text, results, process.argv.includes("--plays"), layoutFn);
    out = { ok: !said.length, said, results, page: JSON.parse(drawn) };
  } catch (error) { out = { ok: false, said: said.concat([error.message]), results }; }
  // A page drawn is larger than a pipe holds: Node ends only once all of it is written.
  process.stdout.write(JSON.stringify(out), () => process.exit(0));
  await new Promise(() => {});
}
// With no file there is nothing to check, and saying nothing would read as nothing being wrong.
const USAGE = `usage: node check_answers.mjs PACK.toml [PACK.toml ...] [--lesson LESSON.js | --story STORY.js]
       node check_answers.mjs --items ITEMS.toml      (items written in a chat, each with its check)
       node check_answers.mjs --plan PLAN.toml        (a lesson plan's quick check and the math in its words)`;
const named = process.argv.slice(plans || items ? 3 : 2);
if (named.includes("--help") || named.includes("-h")) { console.log(USAGE); process.exit(0); }
if (!named.length) { console.log(`No file to check.\n${USAGE}`); process.exit(2); }
const reader = plans ? ["lesson_plan.py", "--json"] : items ? ["pack_file.py", "--items"] : ["pack_file.py", "--json"];
let failed = 0;
for (const path of named) {
  let pack;
  try {
    pack = execFileSync("python3", [join(here, reader[0]), reader[1], path], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
    JSON.parse(pack);
  } catch (error) {
    console.log(`${path}: ${String(error.stdout || error.message).trim()}`);
    failed += 1;
    continue;
  }
  // A pack with versions is checked in each: the one read above, and each of the others in turn.
  const runs = [[path, pack]], read = JSON.parse(pack);
  for (const letter of (read.versions || []).filter((one) => one !== read.version)) {
    runs.push([`${path} (version ${letter})`, execFileSync("python3", [join(here, reader[0]), reader[1], "--version", letter, path], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 })]);
  }
  for (const [label, text] of runs) {
    const parsedRun = JSON.parse(text);
    const results = parsedRun.checker === "dsl" ? await checkWithWasm(text) : kit.check(text, bothWays);
    console.log(label);
    // The words outside the problems, the pack's own, an activity card's, a page to print's or a plan's, come as results
    // of their own, marked words: they are not answers, and are not counted as answers.
    const answers = results.filter((r) => !r.words), words = results.filter((r) => r.words);
    for (const r of results) {
      const doubts = r.ok ? r.doubts || [] : [];
      // What each known mistake leads to: one answer, or one for each mistake, and in each language where the answer is.
      const gives = (r.traps !== undefined ? r.traps : r.trap !== undefined ? [r.trap] : [])
        .map((one) => (one && typeof one === "object" ? Object.values(one).join(" / ") : String(one)));
      console.log(`  ${!r.ok ? "FAIL" : doubts.length ? "look" : r.open ? "open" : "ok  "}  ${r.id}${gives.length ? `   (the gap gives ${gives.join("; ")})` : ""}`);
      // The engine speaks of a pack: a plan's quick check and an item are stated by the plan and the item.
      for (const note of r.notes) console.log(`        ${plans || items ? note.replace(/\bThe pack states\b/g, plans ? "The plan states" : "The item states") : note}`);
      for (const doubt of doubts) console.log(`        ${doubt}`);
      // What the check kept for the steps of the solution, and what it took as known, for whoever reads this.
      const kept = Object.entries(r.kept || {});
      if (r.ok && kept.length) console.log(`        keeps ${kept.map(([name, value]) => `${name} = ${value.text}`).join(", ")}`);
      if (r.ok && (r.known || []).length) console.log(`        takes as known: ${r.known.join(", ")}`);
    }
    // An open problem states no answer, so it is not counted among the answers confirmed.
    const checked = answers.filter((r) => !r.open), open = answers.length - checked.length;
    const wrong = checked.filter((r) => !r.ok).length;
    const doubted = checked.filter((r) => r.ok && (r.doubts || []).length).length;
    const openLook = answers.filter((r) => r.open && r.ok && (r.doubts || []).length).length;
    const wordsWrong = words.filter((r) => !r.ok).length, wordsLook = words.filter((r) => r.ok && (r.doubts || []).length).length;
    const unread = open ? ` ${open} open problem${open > 1 ? "s have" : " has"} no answer to check: the teacher reads the response.` : "";
    const again = doubted ? ` ${doubted} problem${doubted > 1 ? "s have" : " has"} a number nothing checked: look at ${doubted > 1 ? "them" : "it"} again before you build the page.` : "";
    const openAgain = openLook ? ` ${openLook} open problem${openLook > 1 ? "s show" : " shows"} something nothing checked: look at ${openLook > 1 ? "them" : "it"} again.` : "";
    const wordsAgain = wordsWrong + wordsLook ? ` The words outside the problems have ${wordsWrong ? "math that will not print" : "a line to look at"}: see ${words.filter((r) => !r.ok || (r.doubts || []).length).map((r) => r.id).join(", ")}.` : "";
    if (!plans && !items && !answers.length) {
      console.log(`  No answers to check: this pack has no worksheet. The math in its cards and pages to print was read.${wordsAgain}`);
    } else {
      const fix = plans ? " Fix the plan." : items ? " Put them right before you give them." : " Do not hand this pack out.";
      console.log(`  ${checked.length - wrong} of ${checked.length} answers confirmed.${unread}${wrong || wordsWrong ? fix : ""}${again}${openAgain}${wordsAgain}`);
    }
    failed += wrong + doubted + openLook + wordsWrong + wordsLook;
  }
}

// The strings a lesson's code writes, as the code has them, each with the code just before it: '...', "..." and
// `...`, where a ${ } that works something out stands as a place nothing is read in.
function literals(source) {
  const out = [];
  const unescape = (text) => text.replace(/\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|[\s\S])/g, (all, e) => {
    if (e[0] === "u" && e.length > 1) return String.fromCodePoint(parseInt(e.replace(/[u{}]/g, ""), 16));
    if (e[0] === "x" && e.length === 3) return String.fromCharCode(parseInt(e.slice(1), 16));
    return { n: "\n", t: "\t", r: "", b: "\b", f: "\f", v: "\v", 0: "\0", "\n": "" }[e] ?? e;
  });
  let at = 0;
  while (at < source.length) {
    const c = source[at];
    if (c === "/" && source[at + 1] === "/") { at = source.indexOf("\n", at); if (at < 0) break; continue; }
    if (c === "/" && source[at + 1] === "*") { at = source.indexOf("*/", at + 2); if (at < 0) break; at += 2; continue; }
    if (c !== "'" && c !== '"' && c !== "`") { at += 1; continue; }
    let end = at + 1, text = "";
    while (end < source.length && source[end] !== c) {
      if (source[end] === "\\") { text += source.slice(end, end + 2); end += 2; continue; }
      if (c === "`" && source[end] === "$" && source[end + 1] === "{") {
        let depth = 1; end += 2;
        while (end < source.length && depth) { if (source[end] === "{") depth += 1; else if (source[end] === "}") depth -= 1; end += 1; }
        text += "\u0000"; continue;
      }
      text += source[end]; end += 1;
    }
    out.push({ text: unescape(text), before: source.slice(Math.max(0, at - 24), at), after: source.slice(end + 1, end + 80) });
    at = end + 1;
  }
  return out;
}
// What a lesson or a story would show that is not true or will not print. A story is built here as the page builds
// it, and its math and captions are read; S.confirm takes only true or false. A lesson needs a browser to play, so
// the strings its code writes are read: those it hands k.tex as LaTeX, the rest as words with math in \( \). What it
// works out as it plays is read by the player itself, which stops on an equation that does not hold.
function showNotes(kind, path, langs) {
  const source = readFileSync(path, "utf8");
  const sandbox = vm.createContext({});
  for (const file of ["core.js", "stage.js"]) vm.runInContext(readFileSync(join(web, file), "utf8"), sandbox, { filename: file });
  if (kind === "story") {
    const code = source.replace(/^\s*export\s+default\s+function\s+story\s*\(\s*S\s*\)/m, "KIT_STORY = function story(S)");
    try {
      vm.runInContext(code, sandbox, { filename: path, timeout: 5000 });
      sandbox.KIT_LANGS = langs;
      return vm.runInContext("(function () { var S = KitStage.makeKit(KitCore), spec = KIT_STORY(S); " +
        "return S.failed.map(function (one) { return 'S.confirm: ' + one; }).concat(KitStage.storyNotes(spec, KIT_LANGS, KitCore)); })()", sandbox, { timeout: 5000 });
    } catch (error) { return [`The story could not be built here to read its math: ${error.message}`]; }
  }
  const core = vm.runInContext("KitCore", sandbox), out = [];
  for (const one of literals(source)) {
    // A mistake shown on purpose says so beside it: k.tex(latex, { mistake: true }).
    const tex = /\.tex\(\s*$/.test(one.before), shown = /^\s*,\s*\{[^}]*\bmistake\s*:\s*true/.test(one.after);
    const read = tex ? `\\(${one.text}\\)` : one.text;
    if (!shown) for (const said of core.typedWrong(read)) out.push(`"${one.text.replace(/\u0000/g, "${…}")}" shows ${said}`);
    if (tex || read.includes("\\(")) for (const said of core.texWrong(read)) out.push(`"${one.text.replace(/\u0000/g, "${…}")}" has LaTeX that will not typeset: ${said}`);
  }
  return [...new Set(out)];
}
if (shows.length) {
  let langs = ["en"];
  try { langs = JSON.parse(execFileSync("python3", [join(here, "pack_file.py"), "--json", args[0]], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 })).langs || langs; } catch (error) { /* the pack was said above */ }
  for (const show of shows) {
    if (!show.path || !existsSync(show.path)) { console.log(`--${show.kind} needs the path of its file.`); failed += 1; continue; }
    const notes = showNotes(show.kind, show.path, langs);
    console.log(show.path);
    for (const note of notes) console.log(`  FAIL  ${note}`);
    console.log(notes.length ? `  Fix the ${show.kind} before you build the page: it would stop there.` : `  Every equation of numbers the ${show.kind} writes holds, and its LaTeX typesets.`);
    failed += notes.length;
  }
}
process.exit(failed ? 1 : 0);
