// Run every answer check in a pack, the same checks the page runs when it opens.
//
//     node check_answers.mjs PACK.toml [PACK.toml ...]
//     node check_answers.mjs --plan PLAN.toml     (a lesson plan's quick check)
//
// Needs Node and Python 3.11 or newer (Python reads the TOML file). Exits with 1 if any answer is not confirmed.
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

// figure: the picture the problem draws, or null, which a check may read.
function sandboxed(code, figure) {
  try {
    const context = vm.createContext({ F: Core.F, range: Core.range, sum: Core.sum, figure });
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
    pack = JSON.parse(execFileSync("python3", [join(here, reader[0]), reader[1], path], { encoding: "utf8" }));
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
    console.log(`  ${r.open ? "open" : r.ok ? "ok  " : "FAIL"}  ${r.id}${r.trap !== undefined ? `   (the gap gives ${r.trap})` : ""}`);
    for (const note of r.notes) console.log(`        ${note}`);
  }
  // An open problem states no answer, so it is not counted among the answers confirmed.
  const checked = results.filter((r) => !r.open), open = results.length - checked.length;
  const wrong = checked.filter((r) => !r.ok).length;
  const unread = open ? ` ${open} open problem${open > 1 ? "s have" : " has"} no answer to check: the teacher reads the response.` : "";
  console.log(`  ${checked.length - wrong} of ${checked.length} answers confirmed.${unread}${wrong ? (plans ? " Fix the plan's check." : " Do not hand this pack out.") : ""}`);
  failed += wrong;
}
process.exit(failed ? 1 : 0);
