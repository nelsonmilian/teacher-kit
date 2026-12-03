// Record the animation menu. Plays the lesson that tools/build_menu.py makes, in headless Chrome, and takes a picture
// whenever the lesson asks: one of each picture, and a run of frames while each motion plays.
//
//   node tools/menu_shots.mjs <page.html> <folder> <chrome>
//
// Pictures are written to the folder under their own names. A motion's frames are written beside them, and clips.json
// lists them with the moment each was taken, so build_menu.py can join them into a clip that plays at the true speed.
//
// Chrome draws the stage slowly here, without a graphics card, so a clip filmed as it plays would be a few uneven
// frames. The page's clock is the recorder's instead: time stands still until the recorder moves it on, one frame's
// worth at a time, and every frame is filmed.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";

const [, , page, folder, chrome] = process.argv;
const WIDTH = 540;       // pixels across, in the pictures
const STEP = 50;         // milliseconds of the lesson from one frame of a clip to the next
// manim-web times its motions by the clock it is handed when a frame is drawn. This hands it the recorder's.
const CLOCK = `(() => {
  let now = performance.now(), waiting = [], asked = 0;
  performance.now = () => now;
  window.requestAnimationFrame = (draw) => { asked += 1; waiting.push([asked, draw]); return asked; };
  window.cancelAnimationFrame = (id) => { waiting = waiting.filter((one) => one[0] !== id); };
  window.kitMenuTick = (ms) => { now += ms; const due = waiting; waiting = []; due.forEach((one) => one[1](now)); };
})()`;
// The limits a page is shown under as an artifact, as in the browser tests.
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net/npm/ https://unpkg.com; "
  + "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; "
  + "img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self'; worker-src 'self' blob:";
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

const server = http.createServer((request, response) => {
  response.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": CSP });
  response.end(fs.readFileSync(page));
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const browser = spawn(chrome, ["--remote-debugging-port=0", "--window-size=1100,900", "--hide-scrollbars",
  "--user-data-dir=" + path.join(folder, "profile"), "about:blank"]);

let failed = null;
try {
  const address = await new Promise((ok, no) => {
    let said = "";
    browser.stderr.on("data", (data) => { said += data; const found = said.match(/DevTools listening on (ws:\S+)/); if (found) { ok(found[1]); } });
    setTimeout(() => no(new Error("Chrome did not start: " + said.slice(0, 300))), 20000);
  });
  const socket = new WebSocket(address);
  await new Promise((ok) => { socket.onopen = ok; });
  let sent = 0, session;
  const waiting = new Map();
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && waiting.has(message.id)) { waiting.get(message.id)(message); waiting.delete(message.id); }
  };
  const send = (method, params = {}) => new Promise((ok, no) => {
    const id = ++sent;
    waiting.set(id, (message) => (message.error ? no(new Error(method + ": " + message.error.message)) : ok(message.result)));
    socket.send(JSON.stringify({ id, method, params, sessionId: session }));
  });
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  session = (await send("Target.attachToTarget", { targetId, flatten: true })).sessionId;
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: CLOCK });
  await send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/` });
  const read = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true })).result.value;

  const tick = (ms) => read("window.kitMenuTick(" + ms + ")");
  // Between clips the page's clock keeps the time of day, near enough.
  let last = Date.now();
  const idle = async () => { await sleep(15); const now = Date.now(); await tick(now - last); last = now; };
  for (let tries = 0; tries < 4000 && !(await read("!!document.getElementById('kit-stage') && document.documentElement.dataset.kitLesson !== undefined")); tries++) { await idle(); }
  await read("document.getElementById('kit-stage').scrollIntoView({ block: 'center' })");
  const stage = JSON.parse(await read("JSON.stringify((() => { const b = document.getElementById('kit-stage').getBoundingClientRect(); return { x: b.x + scrollX, y: b.y + scrollY, width: b.width, height: b.height }; })())"));
  const shot = async (file) => {
    const { data } = await send("Page.captureScreenshot", { format: "png", clip: { ...stage, scale: WIDTH / stage.width } });
    fs.writeFileSync(path.join(folder, file), Buffer.from(data, "base64"));
  };

  const clips = {};
  let done = 0, clip = null;
  const frame = async () => {
    const file = clip.file.replace(/\.gif$/, "") + "-" + String(clip.frames.length).padStart(3, "0") + ".png";
    await shot(file);
    clip.frames.push({ file, at: clip.frames.length * STEP });
  };
  const end = Date.now() + 20 * 60 * 1000;
  for (;;) {
    if (Date.now() > end) { throw new Error("The menu took too long to play."); }
    const [want, state, row] = JSON.parse(await read("JSON.stringify([window.kitMenuWant || null, document.documentElement.dataset.kitLesson || '', document.documentElement.dataset.kitMenuRow || ''])"));
    if (state === "stopped" || state === "failed") {
      throw new Error("The lesson stopped at " + row + ": " + (await read("(document.getElementById('kit-lesson-status') || {}).textContent")));
    }
    if (want && want.id !== done) {
      if (want.finished) { break; }
      if (want.still) {
        await shot(want.file);
      } else if (want.begin) {
        clip = { file: want.file, frames: [] };
        await frame();
      } else if (want.end) {
        clips[clip.file] = clip.frames;
        clip = null;
        last = Date.now();
      }
      done = want.id;
      await read("window.kitMenuDone = " + done);
      continue;
    }
    if (clip) { await tick(STEP); await frame(); } else { await idle(); }
  }
  fs.writeFileSync(path.join(folder, "clips.json"), JSON.stringify(clips));
  socket.close();
} catch (error) {
  failed = error;
} finally {
  browser.kill();
  server.close();
}
if (failed) { console.error(failed.message); process.exit(1); }
