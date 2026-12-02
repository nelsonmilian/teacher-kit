// Run every answer check in a pack, the same checks the page runs when it opens.
//
//     node check_answers.mjs PACK.toml [PACK.toml ...]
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

function sandboxed(code) {
  try {
    const context = vm.createContext({ F: Core.F, range: Core.range, sum: Core.sum });
    return Core.judge(vm.runInContext(`(function () { "use strict";\n${code}\n})()`, context, { timeout: 2000 }));
  } catch (error) {
    return { error: error.message || String(error) };
  }
}

let failed = 0;
for (const path of process.argv.slice(2)) {
  let pack;
  try {
    pack = JSON.parse(execFileSync("python3", [join(here, "pack_file.py"), "--json", path], { encoding: "utf8" }));
  } catch (error) {
    console.log(`${path}: ${String(error.stdout || error.message).trim()}`);
    failed += 1;
    continue;
  }
  const results = Core.checkPack(pack, sandboxed);
  console.log(path);
  for (const r of results) {
    console.log(`  ${r.ok ? "ok  " : "FAIL"}  ${r.id}`);
    for (const note of r.notes) console.log(`        ${note}`);
  }
  const wrong = results.filter((r) => !r.ok).length;
  console.log(`  ${results.length - wrong} of ${results.length} answers confirmed.${wrong ? " Do not hand this pack out." : ""}`);
  failed += wrong;
}
process.exit(failed ? 1 : 0);
