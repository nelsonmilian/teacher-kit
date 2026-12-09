// Film one sample's page for tools/build_sample_pictures.py: pictures of parts of the page, and a run of frames while
// its lesson or story plays from the first step to the last.
//
//   node tools/sample_shots.mjs <job.json> <chrome>
//
// The job names the page, the folder to write to, the pictures to take ({ hash, selector, file }: the part of the
// page the selector finds, once the page is open at that tab) and, for a page with a lesson or a story, the hash its
// lesson opens at, and any tabs to print to PDF ({ hash, file }: printed as a browser's Print prints that tab, on
// the paper the page sets). A lesson's frames are written beside the pictures, and frames.json lists them with the moment of
// the lesson each was taken at. A frame the same as the one before is not kept: the one before is shown for longer.
// A story's stage never stands still, so a story is kept a step at a time instead (steps: true): each step as it
// is just before the next begins, shown for as long as the step lasted.
//
// A picture is taken, or a tab printed, only once the page's answers are confirmed and its math is typeset. A page whose checks fail or
// whose math cannot be drawn is not filmed, and neither is a lesson that stops.
//
// As in menu_shots.mjs, the page's clock is the recorder's while a lesson plays: time stands still until the recorder
// moves it on, one frame's worth at a time, so every frame is filmed however slowly Chrome draws. A lesson holds a
// step for its reading time with setTimeout, and a story keeps its time with setInterval, so the timers run on the
// recorder's clock too.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";

const [, , jobFile, chrome] = process.argv;
const job = JSON.parse(fs.readFileSync(jobFile, "utf-8"));
const STEP = 100;         // milliseconds of the lesson from one frame to the next
const LONGEST = 15 * 60;  // seconds of lesson, past which the lesson is taken to be stuck
const CLOCK = `(() => {
  const realTimeout = window.setTimeout.bind(window);
  let now = performance.now(), asked = 0, frames = [], timers = [];
  performance.now = () => now;
  window.requestAnimationFrame = (draw) => { asked += 1; frames.push([asked, draw]); return asked; };
  window.cancelAnimationFrame = (id) => { frames = frames.filter((one) => one[0] !== id); };
  const later = (run, ms, every, args) => {
    asked += 1;
    const wait = Math.max(every ? 1 : 0, Number(ms) || 0);
    timers.push({ id: asked, at: now + wait, wait, every, run, args });
    return asked;
  };
  window.setTimeout = (run, ms, ...args) => later(run, ms, false, args);
  window.setInterval = (run, ms, ...args) => later(run, ms, true, args);
  window.clearTimeout = window.clearInterval = (id) => { timers = timers.filter((one) => one.id !== id); };
  const settle = () => new Promise((ok) => realTimeout(ok, 0));
  // Moves the clock on by ms: every timer that falls due runs at its own moment, and what it starts is let run
  // before the next, then the stage draws one frame at the new time.
  window.kitSampleTick = async (ms) => {
    const end = now + ms;
    for (let runs = 0; runs < 10000; runs++) {
      let due = null;
      for (const one of timers) { if (one.at <= end && (!due || one.at < due.at || (one.at === due.at && one.id < due.id))) { due = one; } }
      if (!due) { break; }
      now = Math.max(now, due.at);
      if (due.every) { due.at = now + due.wait; } else { timers = timers.filter((one) => one !== due); }
      if (typeof due.run === "function") { try { due.run(...due.args); } catch (error) { console.error(error); } }
      await settle();
    }
    now = end;
    const draw = frames; frames = [];
    for (const one of draw) { try { one[1](now); } catch (error) { console.error(error); } }
    await settle();
  };
})()`;
// The limits a page is shown under as an artifact, as in the browser tests.
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net/npm/ https://unpkg.com; "
  + "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; "
  + "img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self'; worker-src 'self' blob:";
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

const server = http.createServer((request, response) => {
  response.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": CSP });
  response.end(fs.readFileSync(job.page));
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const browser = spawn(chrome, ["--remote-debugging-port=0", "--window-size=1100,900", "--hide-scrollbars",
  "--user-data-dir=" + path.join(job.folder, "profile"), "about:blank"]);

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
  const read = async (expression) => {
    const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (exceptionDetails) { throw new Error(exceptionDetails.exception?.description || exceptionDetails.text); }
    return result.value;
  };
  let opened = 0;
  const open = async (hash) => {
    opened += 1;
    await send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/?open=${opened}#${hash}` });
  };
  const box = (selectors, pad) => read(`JSON.stringify((() => {
    const found = ${JSON.stringify(selectors)}.map((one) => document.querySelector(one)).filter(Boolean);
    if (found.length < ${selectors.length}) { return null; }
    const boxes = found.map((one) => one.getBoundingClientRect());
    const x = Math.min(...boxes.map((b) => b.left)), y = Math.min(...boxes.map((b) => b.top));
    const right = Math.max(...boxes.map((b) => b.right)), bottom = Math.max(...boxes.map((b) => b.bottom));
    if (right - x < 1 || bottom - y < 1) { return null; }
    return { x: x + scrollX - ${pad.x}, y: y + scrollY - ${pad.y}, width: right - x + 2 * ${pad.x}, height: bottom - y + 2 * ${pad.y} };
  })())`).then(JSON.parse);
  const shoot = async (clip, width, file) => {
    const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { ...clip, scale: width / clip.width } });
    if (file) { fs.writeFileSync(path.join(job.folder, file), Buffer.from(data, "base64")); }
    return data;
  };

  // Opens the page at a tab and waits until it says its answers are confirmed, its math is typeset and its fonts
  // and images are in.
  const ready = async (hash, file) => {
    await open(hash);
    const end = Date.now() + 120000;
    for (;;) {
      if (Date.now() > end) { throw new Error(`${file}: the page did not finish drawing.`); }
      const [checks, typeset] = JSON.parse(await read("JSON.stringify(((d) => [d.kitChecks || '', d.kitTypeset || ''])((document.documentElement || {}).dataset || {}))"));
      if (checks === "failed" || checks === "unchecked") { throw new Error(`${file}: the page's checks came out ${checks}.`); }
      if (typeset === "unavailable") { throw new Error(`${file}: the page could not typeset its math.`); }
      if (checks && typeset === "done") { break; }
      await sleep(100);
    }
    await read("document.fonts.ready.then(() => Promise.all([...document.images].map((one) => one.decode().catch(() => null)))).then(() => true)");
    await sleep(400);
  };

  // Pictures of parts of the page.
  for (const still of job.stills) {
    await ready(still.hash, still.file);
    const clip = await box([still.selector], still.pad || { x: 0, y: 0 });
    if (!clip) { throw new Error(`${still.file}: nothing on the page at ${still.selector}.`); }
    await shoot(clip, still.width, still.file);
  }

  // Tabs printed to PDF, on the paper the page's print styles set.
  for (const print of job.prints || []) {
    await ready(print.hash, print.file);
    const { data } = await send("Page.printToPDF", { preferCSSPageSize: true, printBackground: true });
    fs.writeFileSync(path.join(job.folder, print.file), Buffer.from(data, "base64"));
  }

  // The lesson or story, from its first step to its last, on the recorder's clock.
  if (job.lesson) {
    await send("Page.addScriptToEvaluateOnNewDocument", { source: CLOCK });
    await open(job.lesson.hash);
    const tick = (ms) => read("window.kitSampleTick ? window.kitSampleTick(" + ms + ") : null");
    // Until the lesson starts, the page's clock keeps the time of day, near enough, so the page can load.
    let last = Date.now();
    const loading = Date.now() + 120000;
    while (!(await read("!!document.getElementById('kit-stage') && !!((document.documentElement || {}).dataset || {}).kitLesson && !!window.kitSampleTick"))) {
      if (Date.now() > loading) { throw new Error("The lesson did not start."); }
      await sleep(15); const now = Date.now(); await tick(now - last); last = now;
    }
    await read("document.fonts.ready.then(() => true)");
    const clip = await box(["#kit-stage", "#kit-caption"], { x: 0, y: 0 });
    if (!clip) { throw new Error("The lesson's stage is not on the page."); }
    const frames = [], every = job.lesson.every || STEP;
    const keep = (data, from) => {
      const file = `${job.lesson.prefix}-${String(frames.length).padStart(4, "0")}.png`;
      fs.writeFileSync(path.join(job.folder, file), Buffer.from(data, "base64"));
      frames.push({ file, at: from });
    };
    let before = null, held = null, at = 0;
    for (;;) {
      const [state, step] = JSON.parse(await read("JSON.stringify([document.documentElement.dataset.kitLesson || '', document.documentElement.dataset.kitStep || ''])"));
      if (state === "stopped" || state === "failed") {
        throw new Error("The lesson stopped at step " + step + ": " + (await read("(document.getElementById('kit-lesson-status') || {}).textContent")));
      }
      const data = await shoot(clip, job.lesson.width);
      if (job.lesson.steps) {
        // Before its first step the stage is still empty, and that is not kept.
        if (held && held.step !== step) { if (Number(held.step) > 0) { keep(held.data, held.from); } held = null; }
        held = held ? { ...held, data } : { data, step, from: at };
        if (state === "done") { keep(held.data, held.from); }
      } else if (data !== before) {
        keep(data, at);
        before = data;
      }
      if (state === "done") { break; }
      if (at > LONGEST * 1000) { throw new Error(`The lesson ran past ${LONGEST} seconds without ending.`); }
      await tick(every);
      at += every;
    }
    frames.push({ end: at });
    fs.writeFileSync(path.join(job.folder, "frames.json"), JSON.stringify(frames));
  }
  socket.close();
} catch (error) {
  failed = error;
} finally {
  browser.kill();
  server.close();
}
if (failed) { console.error(failed.message); process.exit(1); }
