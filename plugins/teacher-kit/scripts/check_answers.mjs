// Run every answer check in a pack, the same checks build_page.py runs as it builds the page.
//
//     node check_answers.mjs PACK.toml [PACK.toml ...]
//     node check_answers.mjs --plan PLAN.toml     (a lesson plan: its quick check, and the math in its words)
//     node check_answers.mjs --items ITEMS.toml   (items written in a chat and not on a page, each with its check)
//     node check_answers.mjs PACK.toml --lesson LESSON.js   or   --story STORY.js
//                                                 (and the math the page's lesson or story shows: the values and facts
//                                                 it declares in checked, worked out by the Rust engine, and every text
//                                                 it shows, read)
//
// Needs Node and Python 3.11 or newer (Python reads the TOML file). Exits with 1 if any answer is not confirmed,
// or if a number nothing checked is to be looked at again: one a check uses that its problem does not state and has
// not marked as known, or one typed on the key's picture.
//
// build_page.py and lesson_plan.py hand it a pack or a plan on stdin with --page or --plan-page: it checks the
// answers and draws the page's tabs from what they worked out, so the page itself runs no check.
//
// Every check is written in the math engine's language and worked out by the Rust engine (web/wasm/math_engine.wasm).
// What a page draws and typesets is checked by the code that draws it (web/core.js), and said beside the answers.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { loadMathEngineWasm, parseJsonPreserveUnsafeInts, reportToKitResults } from "./math_engine.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const web = existsSync(join(here, "web")) ? join(here, "web") : join(here, "..", "web");
let wasmKitPromise = null;
// How a lesson's and a story's files begin, and the math each declares beside its function: in play_rules.json, which
// build_page.py reads for the same rules. Shared pack rule vocabularies live in pack_rules.json.
const PLAY_RULES = JSON.parse(readFileSync(join(here, "play_rules.json"), "utf8"));
const PACK_RULES = JSON.parse(readFileSync(join(here, "pack_rules.json"), "utf8"));
const LESSON_HEAD = new RegExp(PLAY_RULES.lesson.head, "m");
const STORY_HEAD = new RegExp(PLAY_RULES.story.head, "m");
const CHECKED_HEAD = new RegExp(PLAY_RULES.checked, "m");
const IDENT = PLAY_RULES.ident.js;
function compilePlay(pattern, flags = "u") {
  const expanded = pattern.replaceAll("{<}", `(?<![${IDENT}])`).replaceAll("{>}", `(?![${IDENT}])`).replaceAll("{ID}", IDENT);
  return new RegExp(expanded, flags);
}
const PLAY = Object.fromEntries(Object.entries(PLAY_RULES.patterns).map(([name, pattern]) => [name, compilePlay(pattern, "gu")]));
const PLAY_TEST = Object.fromEntries(Object.entries(PLAY_RULES.patterns).map(([name, pattern]) => [name, compilePlay(pattern, "u")]));
const BANNED_MANIM = compilePlay(`{<}(${PLAY_RULES.banned_manim.join("|")}){>}`, "gu");
const STORY_RETURNS = Object.fromEntries(PLAY_RULES.story.returns.map((key) => [key, compilePlay(`{<}${key}{>}`, "u")]));
// What the rules say of a lesson or a story that breaks one, with its {names} filled in.
function says(rule, fields = {}) {
  let words = PLAY_RULES.says[rule];
  for (const [name, value] of Object.entries(fields)) words = words.split(`{${name}}`).join(String(value));
  return words;
}
// A lesson's or a story's code with its comments and the text of its strings taken out, for a rule about what the code
// calls: F( in a string is a word, not a call. What a template string works out in ${ } stays, with its own comments
// taken out. keepStrings: take out the comments alone. build_page.py's _code_only reads code the same way.
function codeOnly(source, keepStrings = false) { return scanCode(source, 0, keepStrings, false)[0]; }
// From at. inside: the code of a ${ }, which ends at the } that closes it; gives the code and where that } is.
function scanCode(source, at, keepStrings, inside) {
  const out = [], n = source.length;
  let depth = 0;
  while (at < n) {
    const char = source[at];
    if (source.startsWith("//", at)) {
      at = source.indexOf("\n", at);
      if (at < 0) at = n;
    } else if (source.startsWith("/*", at)) {
      const end = source.indexOf("*/", at + 2);
      at = end < 0 ? n : end + 2;
    } else if (char === "'" || char === '"') {
      let end = at + 1;
      while (end < n && source[end] !== char) end += source[end] === "\\" ? 2 : 1;
      out.push(keepStrings ? source.slice(at, end + 1) : char + char);
      at = end + 1;
    } else if (char === "`") {
      const text = ["`"], worked = [];
      let end = at + 1;
      while (end < n && source[end] !== "`") {
        if (source[end] === "\\") { text.push(source.slice(end, end + 2)); end += 2; }
        else if (source.startsWith("${", end)) {
          let code;
          [code, end] = scanCode(source, end + 2, keepStrings, true);
          text.push("${" + code + "}");
          worked.push(" " + code + " ");
          end += 1;
        } else { text.push(source[end]); end += 1; }
      }
      out.push(keepStrings ? text.join("") + (end < n ? "`" : "") : worked.join("") + "``");
      at = end + 1;
    } else if (inside && char === "}" && !depth) {
      return [out.join(""), at];
    } else {
      if (inside) depth += char === "{" ? 1 : char === "}" ? -1 : 0;
      out.push(char);
      at += 1;
    }
  }
  return [out.join(""), n];
}
// What is wrong with a lesson's or a story's code before it runs: the rules of play_rules.json, in its order, each said
// once, the first of them what build_page.py says. langCount: the languages the pack is written in.
function playNotes(kind, source, langCount) {
  if (!(kind === "story" ? STORY_HEAD : LESSON_HEAD).test(source)) return [PLAY_RULES[kind].needs];
  const notes = [], code = codeOnly(source, true), all = (pattern, text) => [...text.matchAll(pattern)];
  const sorted = (names) => [...new Set(names)].sort();
  if (kind === "lesson") {
    const banned = sorted(all(BANNED_MANIM, code).map((m) => m[1]));
    if (banned.length) notes.push(says("banned", { names: banned.join(", ") }));
    const direct = sorted(all(PLAY.direct_text, code).map((m) => m[1]));
    if (direct.length) notes.push(says("direct_text", { names: direct.map((name) => `M.${name}`).join(", ") }));
    if (PLAY_TEST.camera.test(code) && !source.includes(PLAY_RULES.camera_made_by)) notes.push(says("camera"));
    if (all(PLAY.tex_call, code).some((m) => PLAY_TEST.tex_p.test(m[2].replace(PLAY.tex_text, "").replace(PLAY.tex_command, ""))))
      notes.push(says("tex_p"));
    if (langCount > 1 && PLAY_TEST.say_single.test(code)) notes.push(says("say_single", { count: langCount }));
  } else {
    for (const key of PLAY_RULES.story.returns) if (!STORY_RETURNS[key].test(code)) notes.push(says("story_returns", { key }));
    const look = all(PLAY.story_look, code).find((m) => !PLAY_RULES.story_looks.includes(m[1]));
    if (look) notes.push(says("story_look", { value: look[1], list: PLAY_RULES.story_looks.join(", ") }));
    const ease = all(PLAY.camera_ease, code).find((m) => !PLAY_RULES.story_eases.includes(m[1]));
    if (ease) notes.push(says("camera_ease", { value: ease[1], list: PLAY_RULES.story_eases.join(", ") }));
  }
  const bare = codeOnly(source), file = `${kind}.js`;
  const used = sorted(all(PLAY.engine, bare).map((m) => m[0].trim()));
  if (used.length) notes.push(says("engine", { file, names: used.join(", ") }));
  if (PLAY_TEST.other_export.test(bare)) notes.push(says("other_export", { file }));
  return notes;
}
// A pack's answers, checked by the Rust engine, with what its page draws and typesets checked beside them.
async function checkWithWasm(text) {
  wasmKitPromise = wasmKitPromise || loadMathEngineWasm();
  const wasm = await wasmKitPromise;
  context.KitUnitTrig = (deg) => wasm.exactUnitTrig(deg);
  context.KitPlot = (req) => wasm.plotValue(req);
  const renderPack = forRendering(parseJsonPreserveUnsafeInts(text));
  // The text goes to the engine as it came, so every number stays exact. The engine reads none of what the pack cites:
  // it drops the citations the page prints, and reads format version 1's citation fields into fields it ignores.
  const results = reportToKitResults(wasm.checkPackJson(text));
  return JSON.parse(kit.drawn(JSON.stringify(renderPack), JSON.stringify(results)));
}

// Only the math engine needs the original figure templates. All drawing uses the filled,
// validated figures, including any label normalization done by the Python reader.
function forRendering(pack) {
  const examples = Array.isArray(pack.example) ? pack.example : [pack.example];
  const problems = Array.isArray(pack.problem) ? pack.problem : [];
  for (const item of [...examples, ...problems]) {
    if (item && typeof item === "object") delete item._figure_template;
  }
  return pack;
}

// One sandbox holds the code that draws the page, with nothing of Node in it.
const context = vm.createContext({ KitPackRules: PACK_RULES });
vm.runInContext(readFileSync(join(web, "core.js"), "utf8"), context, { filename: "core.js" });
const kit = vm.runInContext(`KitRun = (function () {
  return {
    drawn: function (text, results) { var done = JSON.parse(results); return JSON.stringify(KitCore.withDrawn(done, KitCore.drawnChecks(JSON.parse(text), done))); },
    // A page, drawn from its pack and the results of its checks: each tab in each language it shows (web/view.js).
    page: function (text, results, plays, layoutFn) {
      return JSON.stringify(KitView.page(JSON.parse(text), results, { lesson: plays, layout: layoutFn || null }));
    },
    // A lesson plan's page: its quick check's words and picture, its teaching figures and its answer.
    plan: function (text, results) { return JSON.stringify(KitView.plan(JSON.parse(text), results)); }
  };
})()`, context);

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
// saying why where it is not. The page carries what is drawn here, and of the engine only what answers typed on screen
// read as they are typed. A pack built to answer on screen (on_screen) is drawn with web/onscreen_draw.js too, loaded
// for it alone.
// --lesson LESSON.js or --story STORY.js: the page plays it. Its math is worked out and its texts read here (readPlay,
// below), and the page carries what came out: values, facts and read; plays says what is wrong with it, if anything.
// --layout LAYOUT.js: a book's own layout.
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
  const parsed = parseJsonPreserveUnsafeInts(text);
  if (parsed.on_screen) vm.runInContext(readFileSync(join(web, "onscreen_draw.js"), "utf8"), context, { filename: "onscreen_draw.js" });
  const results = await checkWithWasm(text);
  const said = results.filter((r) => !r.ok || (r.doubts || []).length).map((r) => `${r.id}: ${(r.ok ? r.doubts : r.notes).join(" ")}`);
  let out;
  try {
    const renderText = JSON.stringify(forRendering(parsed));
    const drawn = process.argv[2] === "--plan-page" ? kit.plan(renderText, results) : kit.page(renderText, results, shows.length > 0, layoutFn);
    out = { ok: !said.length, said, results, page: JSON.parse(drawn) };
  } catch (error) { out = { ok: false, said: said.concat([error.message]), results }; }
  if (out.page && shows.length) {
    const show = shows[0], langs = parsed.langs || ["en"];
    const play = await readPlay(show.kind, show.path, langs, parsed.written_in || langs, out.page.theme && out.page.theme.lesson);
    Object.assign(out.page, { values: play.values || {}, facts: play.facts || [], read: play.read || [] });
    out.plays = play.notes;
  }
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
    parseJsonPreserveUnsafeInts(pack);
  } catch (error) {
    console.log(`${path}: ${String(error.stdout || error.message).trim()}`);
    failed += 1;
    continue;
  }
  // A pack with versions is checked in each: the one read above, and each of the others in turn.
  const runs = [[path, pack]], read = parseJsonPreserveUnsafeInts(pack);
  for (const letter of (read.versions || []).filter((one) => one !== read.version)) {
    runs.push([`${path} (version ${letter})`, execFileSync("python3", [join(here, reader[0]), reader[1], "--version", letter, path], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 })]);
  }
  for (const [label, text] of runs) {
    const results = await checkWithWasm(text);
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
    // An open problem states no answer, so it is not counted among the answers confirmed, unless something it draws
    // or prints fails: then it is counted among the answers, and fails.
    const checked = answers.filter((r) => !r.open || !r.ok), open = answers.length - checked.length;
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

// A lesson's or a story's own math, worked out by the Rust engine as the page is built: the values and the facts it
// declares in checked. A value is an expression in the math engine's language, or [expression, form]; it comes out as text written
// in its form, LaTeX, and a number to draw with. A fact is [expression, words], and must be true.
async function workedOut(checked) {
  const values = {}, facts = [], notes = [];
  if (checked === undefined) return { values, facts, notes };
  if (!checked || typeof checked !== "object" || Array.isArray(checked)) return { values, facts, notes: ["checked is { values: { ... }, facts: [ ... ] }."] };
  const other = Object.keys(checked).filter((key) => key !== "values" && key !== "facts");
  if (other.length) notes.push(`checked holds values and facts, and not ${other.join(", ")}.`);
  if (checked.values !== undefined && (!checked.values || typeof checked.values !== "object" || Array.isArray(checked.values))) notes.push("checked.values is { name: expression, ... }.");
  if (checked.facts !== undefined && !Array.isArray(checked.facts)) notes.push("checked.facts is a list: [[expression, words], ...].");
  if (notes.length) return { values, facts, notes };
  wasmKitPromise = wasmKitPromise || loadMathEngineWasm();
  const wasm = await wasmKitPromise;
  for (const [name, entry] of Object.entries(checked.values || {})) {
    const pair = typeof entry === "string" ? [entry] : entry;
    if (!Array.isArray(pair) || !pair.length || pair.length > 2 || pair.some((part) => typeof part !== "string")) {
      notes.push(`checked.values.${name} is an expression, or [expression, form]: "4 * 3", or ["7/5", "mixed"].`);
      continue;
    }
    const got = wasm.evalDsl(pair[0], pair.length > 1 ? { show_as: pair[1] } : {});
    if (!got.ok) notes.push(`checked.values.${name}: ${pair[0]} could not be worked out: ${got.error}`);
    else if (got.value.kind === "bool") notes.push(`checked.values.${name}: ${pair[0]} is true or false. Put it in checked.facts, with the words that say it.`);
    else values[name] = { text: got.formatted, latex: got.latex ?? got.formatted, number: numberOf(got.value) };
  }
  for (const fact of checked.facts || []) {
    if (!Array.isArray(fact) || fact.length !== 2 || fact.some((part) => typeof part !== "string")) {
      notes.push(`each of checked.facts is [expression, words]: ["3/6 == 1/2", "3 of 6 bones is 1/2"].`);
      continue;
    }
    const [expression, words] = fact, got = wasm.evalDsl(expression);
    if (!got.ok) notes.push(`the fact "${words}": ${expression} could not be worked out: ${got.error}`);
    else if (got.value.kind !== "bool") notes.push(`the fact "${words}": ${expression} gives ${got.formatted}, not true or false.`);
    else if (got.value.value !== true) notes.push(`the fact "${words}" is not true: ${expression} is false.`);
    else facts.push(words);
  }
  return { values, facts, notes };
}
// A value as a number to draw with: a fraction, or a quantity's amount. Nothing else has one.
function numberOf(value) {
  const exact = value.kind === "rational" ? value.value : value.kind === "quantity" ? value.value.amount : null;
  if (typeof exact !== "string") return null;
  const [top, bottom = "1"] = exact.split("/");
  return Number(top) / Number(bottom);
}

// What a lesson or a story shows, read as the page is built. Its checked values and facts are worked out by the Rust
// engine. A story is then run, as the page runs it, and each piece of its math and each caption is read. A lesson is
// played through once with nothing drawn (KitLesson.dryRun), in each language the page shows, and each text it hands
// k.tex (as LaTeX), k.say and k.label (as words with math in \( \)) is read. Reading finds an equation of numbers that
// does not hold, and LaTeX that will not typeset. Before any of it, the file is held to the rules of play_rules.json
// (playNotes). langs: the languages the page shows; order: the pack's, which a lesson writes its texts in. Gives { values, facts, read, notes }: read is every text read, the only ones the page
// will show, and notes say what is wrong.
async function readPlay(kind, path, langs, order, colors) {
  const source = readFileSync(path, "utf8"), head = kind === "story" ? STORY_HEAD : LESSON_HEAD;
  // The rules a file is held to before it runs, as build_page.py holds it: a file that breaks one is not run.
  const broken = playNotes(kind, source, order.length);
  if (broken.length) return { notes: broken };
  const sandbox = vm.createContext({ KitPackRules: PACK_RULES }, { microtaskMode: "afterEvaluate" });
  vm.runInContext("var window = globalThis;", sandbox);
  for (const file of ["core.js", kind === "story" ? "stage.js" : "lesson.js"]) vm.runInContext(readFileSync(join(web, file), "utf8"), sandbox, { filename: file });
  const code = source.replace(CHECKED_HEAD, "$1$2").replace(head, kind === "story" ? "KIT_STORY = function story(S)" : "KIT_LESSON = async function lesson(k, M)");
  try { vm.runInContext(code, sandbox, { filename: path, timeout: 5000 }); } catch (error) { return { notes: [`The ${kind} could not be read: ${error.message}`] }; }
  const { values, facts, notes } = await workedOut(vm.runInContext("typeof checked === 'undefined' ? undefined : checked", sandbox));
  if (notes.length) return { values, facts, notes };
  wasmKitPromise = wasmKitPromise || loadMathEngineWasm();
  const wasm = await wasmKitPromise;
  sandbox.KIT_TYPED_WRONG = (text, marks) => wasm.typedWrong(text, marks);
  sandbox.KIT_IN = JSON.stringify({ values, langs, order, colors: colors || null });
  let shown;
  if (kind === "story") {
    try {
      const out = JSON.parse(vm.runInContext("(function () { var o = JSON.parse(KIT_IN), spec = KIT_STORY(KitStage.makeKit(o.values)); " +
        "return JSON.stringify({ notes: KitStage.storyNotes(spec, o.langs, { typedWrong: KIT_TYPED_WRONG, texWrong: KitCore.texWrong }), texts: KitStage.storyTexts(spec, o.langs) }); })()", sandbox, { timeout: 5000 }));
      notes.push(...out.notes);
      shown = out.texts.map((text) => ({ what: "the story", text }));
    } catch (error) { return { values, facts, notes: [`The story could not be run here to read its math: ${error.message}`] }; }
  } else {
    shown = [];
    for (const lang of langs.length === 2 ? [...langs, "both"] : langs) {
      sandbox.KIT_LANG = lang;
      sandbox.KIT_DONE = null;
      try {
        vm.runInContext("(function () { var o = JSON.parse(KIT_IN); o.lang = KIT_LANG; KitLesson.dryRun(KIT_LESSON, o).then(" +
          "function (r) { KIT_DONE = JSON.stringify(r); }, function (e) { KIT_DONE = JSON.stringify({ error: String(e && e.message || e) }); }); })()",
          sandbox, { timeout: 5000 });
      } catch (error) { sandbox.KIT_DONE = JSON.stringify({ error: error.message }); }
      const done = sandbox.KIT_DONE ? JSON.parse(sandbox.KIT_DONE)
        : { error: "it did not come to its end. A lesson waits only on the kit, which a dry run answers at once." };
      if (done.error) return { values, facts, notes: [`The lesson could not be played through here to read what it shows (${lang}): ${done.error}`] };
      shown.push(...done.shown);
    }
    // A text the dry run cannot make the same way the page does: from where a shape landed or how big it is.
    for (const one of shown) {
      if (/NaN|\[object /.test(one.text)) notes.push(`${one.what} was handed "${one.text}", made from the picture as it plays, which the build cannot read. Make it from k.values.`);
    }
  }
  const core = vm.runInContext("KitCore", sandbox), read = new Set();
  for (const one of shown) {
    read.add(one.text);
    if (kind === "story") continue;   // storyNotes read the story's math and captions above
    const text = one.latex ? `\\(${one.text}\\)` : one.text;
    if (!one.mistake) for (const said of wasm.typedWrong(text)) notes.push(`${one.what} "${one.text}" shows ${said}`);
    for (const said of core.texWrong(text)) notes.push(`${one.what} "${one.text}" has LaTeX that will not typeset: ${said}`);
  }
  return { values, facts, read: [...read], notes: [...new Set(notes)] };
}
if (shows.length) {
  let langs = ["en"];
  try { langs = JSON.parse(execFileSync("python3", [join(here, "pack_file.py"), "--json", args[0]], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 })).langs || langs; } catch (error) { /* the pack was said above */ }
  for (const show of shows) {
    if (!show.path || !existsSync(show.path)) { console.log(`--${show.kind} needs the path of its file.`); failed += 1; continue; }
    const play = await readPlay(show.kind, show.path, langs, langs);
    console.log(show.path);
    for (const note of play.notes) console.log(`  FAIL  ${note}`);
    for (const words of play.facts || []) console.log(`  ok    ${words}`);
    console.log(play.notes.length ? `  Fix the ${show.kind} before you build the page: it is not built.`
      : `  The Rust engine confirms its ${(play.facts || []).length} fact${(play.facts || []).length === 1 ? "" : "s"} and works out its ${Object.keys(play.values || {}).length} value${Object.keys(play.values || {}).length === 1 ? "" : "s"}. Every equation of numbers the ${show.kind} shows holds, and its LaTeX typesets.`);
    failed += play.notes.length;
  }
}
process.exit(failed ? 1 : 0);
