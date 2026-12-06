// Run every answer check in a pack, the same checks the page runs when it opens.
//
//     node check_answers.mjs PACK.toml [PACK.toml ...]
//     node check_answers.mjs --plan PLAN.toml     (a lesson plan's quick check)
//
// Needs Node and Python 3.11 or newer (Python reads the TOML file). Exits with 1 if any answer is not confirmed,
// or if a number nothing checked is to be looked at again: one a check uses that its problem does not state and has
// not marked as known, or one typed on the key's picture.
// Each check runs in its own sandbox with a 2-second limit, so a check that never ends is stopped.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const here = dirname(fileURLToPath(import.meta.url));
const web = existsSync(join(here, "web")) ? join(here, "web") : join(here, "..", "web");
const Core = createRequire(import.meta.url)(join(web, "core.js"));

// names: what a check can use, from the core: F, range, sum, the problem's picture, its given numbers and the rest.
function sandboxed(code, names) {
  try {
    const context = vm.createContext({ ...names });
    return Core.judge(vm.runInContext(`(function () { "use strict";\n${code}\n})()`, context, { timeout: 2000 }));
  } catch (error) {
    return { error: error.message || String(error) };
  }
}

const plans = process.argv[2] === "--plan";
const reader = plans ? ["lesson_plan.py", "--json"] : ["pack_file.py", "--json"];
let failed = 0;
for (const path of process.argv.slice(plans ? 3 : 2)) {
  let pack;
  try {
    pack = JSON.parse(execFileSync("python3", [join(here, reader[0]), reader[1], path], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 }));
  } catch (error) {
    console.log(`${path}: ${String(error.stdout || error.message).trim()}`);
    failed += 1;
    continue;
  }
  const results = Core.checkPack(pack, sandboxed);
  console.log(path);
  if (!plans && !results.length) {
    console.log("  No answers to check: this pack has no worksheet. No program checks an activity card or a page to print.");
    continue;
  }
  for (const r of results) {
    const doubts = r.ok ? r.doubts || [] : [];
    console.log(`  ${r.open ? "open" : !r.ok ? "FAIL" : doubts.length ? "look" : "ok  "}  ${r.id}${r.trap !== undefined ? `   (the gap gives ${r.trap})` : ""}`);
    for (const note of r.notes) console.log(`        ${note}`);
    for (const doubt of doubts) console.log(`        ${doubt}`);
    // What the check kept for the steps of the solution, and what it took as known, for whoever reads this.
    const kept = Object.entries(r.kept || {});
    if (r.ok && kept.length) console.log(`        keeps ${kept.map(([name, value]) => `${name} = ${value.text}`).join(", ")}`);
    if (r.ok && (r.known || []).length) console.log(`        takes as known: ${r.known.join(", ")}`);
  }
  // An open problem states no answer, so it is not counted among the answers confirmed.
  const checked = results.filter((r) => !r.open), open = results.length - checked.length;
  const wrong = checked.filter((r) => !r.ok).length;
  const doubted = checked.filter((r) => r.ok && (r.doubts || []).length).length;
  const unread = open ? ` ${open} open problem${open > 1 ? "s have" : " has"} no answer to check: the teacher reads the response.` : "";
  const again = doubted ? ` ${doubted} problem${doubted > 1 ? "s have" : " has"} a number nothing checked: look at ${doubted > 1 ? "them" : "it"} again before you build the page.` : "";
  console.log(`  ${checked.length - wrong} of ${checked.length} answers confirmed.${unread}${wrong ? (plans ? " Fix the plan's check." : " Do not hand this pack out.") : ""}${again}`);
  failed += wrong + doubted;
}
process.exit(failed ? 1 : 0);
