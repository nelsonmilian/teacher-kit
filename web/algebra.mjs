// The algebra library, for the command line, where there is no CDN: the copy the kit carries.
//
//     import { loadAlgebra } from "./web/algebra.mjs";
//     const { ComputeEngine } = await loadAlgebra();
//
// The copy is web/vendor/compute-engine-VERSION.tgz, made and checked by tools/get_algebra.py: the Compute Engine's
// own built files, compressed. It is unpacked into a new folder of this run's own, which is taken away when the run
// ends, so nothing another program left behind is ever loaded. Only tests load it, as a second opinion: no answer
// check calls it and no page loads it (decided 2026-12-14). web/vendor/README.md says more.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";

export const VERSION = "0.212.0";
const COPY = join(dirname(fileURLToPath(import.meta.url)), "vendor", `compute-engine-${VERSION}.tgz`);
const NAME = /^[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*$/;

// The files in a tar archive: [name, bytes] for each. A file's header is 512 bytes, with its name in the first 100
// and its size, in base 8, from byte 124. Its bytes follow, filled out to a multiple of 512.
function filesIn(tar) {
  const out = [];
  for (let at = 0; at + 512 <= tar.length && tar[at] !== 0;) {
    const text = (from, to) => tar.subarray(at + from, at + to).toString("latin1").replace(/\0.*$/s, "");
    const name = text(0, 100), size = parseInt(text(124, 136).trim(), 8), kind = text(156, 157);
    if ((kind === "0" || kind === "") && NAME.test(name) && !name.split("/").includes("..")) out.push([name, tar.subarray(at + 512, at + 512 + size)]);
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return out;
}

let loading = null;
export function loadAlgebra() {
  loading = loading || (async () => {
    const folder = mkdtempSync(join(tmpdir(), "teacher-kit-algebra-"));
    process.on("exit", () => { try { rmSync(folder, { recursive: true, force: true }); } catch { /* the system clears it */ } });
    for (const [name, bytes] of filesIn(gunzipSync(readFileSync(COPY)))) {
      mkdirSync(dirname(join(folder, name)), { recursive: true });
      writeFileSync(join(folder, name), bytes);
    }
    return import(pathToFileURL(join(folder, "compute-engine.js")).href);
  })();
  return loading;
}
