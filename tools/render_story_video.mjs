// Record a Teacher Kit story (or lesson) from a built page.html straight into an H.264 MP4 via Chrome + ffmpeg.
//
//   node tools/render_story_video.mjs <job.json> <chrome>
//
// Job fields:
//   page     path to the built page.html
//   out      path to the output .mp4 file
//   profile  temporary directory for Chrome's user profile
//   fps      frames per second (default 30)
//   width    output pixel width, forced even (default 1280)
//   hold     seconds of live ambient motion to keep recording after the story finishes (default 2.5)
//   crf      x264 quality factor, lower is sharper (default 18)
//   hash     page tab hash (default "lesson")
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";

const [, , jobFile, chrome] = process.argv;
const job = JSON.parse(fs.readFileSync(jobFile, "utf-8"));
const FPS = Math.max(1, Math.min(60, Number(job.fps) || 30));
const WIDTH = Math.max(320, Math.min(1920, Math.round((Number(job.width) || 1280) / 2) * 2));
const HOLD = Math.max(0, Math.min(15, job.hold === undefined ? 2.5 : Number(job.hold)));
const CRF = Math.max(10, Math.min(32, Number(job.crf) || 18));
const HASH = job.hash || "lesson";
const LONGEST = 15 * 60;

// Deterministic virtual clock so every 1/fps frame is filmed cleanly regardless of encode speed.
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
  window.kitSampleTick = async (ms) => {
    const end = now + ms;
    for (let runs = 0; runs < 10000; runs++) {
      let due = null;
      for (const one of timers) {
        if (one.at <= end && (!due || one.at < due.at || (one.at === due.at && one.id < due.id))) { due = one; }
      }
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

const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net/npm/ https://unpkg.com; "
  + "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; "
  + "img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self'; worker-src 'self' blob:";
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

const server = http.createServer((request, response) => {
  response.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": CSP });
  response.end(fs.readFileSync(job.page));
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));

const browser = spawn(chrome, [
  "--remote-debugging-port=0",
  "--window-size=1440,1080",
  "--hide-scrollbars",
  "--user-data-dir=" + job.profile,
  "about:blank",
]);

let failed = null;
let encoder = null;
try {
  const address = await new Promise((ok, no) => {
    let said = "";
    browser.stderr.on("data", (data) => {
      said += data;
      const found = said.match(/DevTools listening on (ws:\S+)/);
      if (found) { ok(found[1]); }
    });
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

  await send("Page.addScriptToEvaluateOnNewDocument", { source: CLOCK });
  await send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/#${HASH}` });

  const tick = (ms) => read(`window.kitSampleTick ? window.kitSampleTick(${ms}) : null`);
  let last = Date.now();
  const loading = Date.now() + 120000;
  while (!(await read("!!document.getElementById('kit-stage') && !!((document.documentElement || {}).dataset || {}).kitLesson && !!window.kitSampleTick"))) {
    if (Date.now() > loading) { throw new Error("The lesson did not start."); }
    await sleep(15);
    const now = Date.now();
    await tick(now - last);
    last = now;
  }
  await read("document.fonts.ready.then(() => true)");

  // Lock stage at 1280px and dock the black caption bar flush against the bottom of the stage with zero gap.
  await read(`(() => {
    const style = document.createElement("style");
    style.textContent = [
      ".kit-wrap { max-width: 1320px !important; }",
      ".kit-panel { gap: 0 !important; }",
      "#kit-stage { width: 1280px !important; max-width: 1280px !important; margin: 0 auto !important; border-radius: 12px 12px 0 0 !important; }",
      "#kit-caption { width: 1280px !important; max-width: 1280px !important; box-sizing: border-box !important; margin: 0 auto !important; border-radius: 0 0 12px 12px !important; padding: 16px 28px 20px !important; line-height: 1.62 !important; display: flex !important; flex-direction: column !important; justify-content: center !important; }",
    ].join(" ");
    document.head.appendChild(style);
    window.dispatchEvent(new Event("resize"));
    return true;
  })()`);
  // Let ResizeObserver refit the canvas at full crisp 1280px width and redraw frame 0.
  await tick(0);
  await sleep(60);
  await tick(0);

  const clip = JSON.parse(await read(`JSON.stringify((() => {
    const found = ["#kit-stage", "#kit-caption"].map((s) => document.querySelector(s)).filter(Boolean);
    if (found.length < 2) { return null; }
    const boxes = found.map((el) => el.getBoundingClientRect());
    const x = Math.min(...boxes.map((b) => b.left));
    const y = Math.min(...boxes.map((b) => b.top));
    const right = Math.max(...boxes.map((b) => b.right));
    const bottom = Math.max(...boxes.map((b) => b.bottom));
    return { x: x + scrollX, y: y + scrollY, width: right - x, height: bottom - y };
  })())`));
  if (!clip || clip.width < 1 || clip.height < 1) {
    throw new Error("The lesson stage and caption box could not be measured.");
  }

  fs.mkdirSync(path.dirname(path.resolve(job.out)), { recursive: true });
  encoder = spawn("ffmpeg", [
    "-y", "-v", "error",
    "-f", "image2pipe", "-vcodec", "mjpeg", "-framerate", String(FPS), "-i", "-",
    "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", String(CRF), "-preset", "medium",
    "-movflags", "+faststart",
    job.out,
  ], { stdio: ["pipe", "inherit", "pipe"] });
  let ffErr = "";
  encoder.stderr.on("data", (d) => { ffErr += d; });
  const encoderDone = new Promise((ok, no) => {
    encoder.on("error", no);
    encoder.on("close", (code) => (code === 0 ? ok() : no(new Error(`ffmpeg exited ${code}: ${ffErr}`))));
  });

  const scale = WIDTH / clip.width;
  const writeFrame = async () => {
    const { data } = await send("Page.captureScreenshot", {
      format: "jpeg",
      quality: 94,
      captureBeyondViewport: true,
      clip: { ...clip, scale },
    });
    const buf = Buffer.from(data, "base64");
    if (!encoder.stdin.write(buf)) { await once(encoder.stdin, "drain"); }
  };

  const stepMs = 1000 / FPS;
  let elapsedMs = 0, frameCount = 0;
  for (;;) {
    const [state, step, problems] = JSON.parse(await read(
      "JSON.stringify([document.documentElement.dataset.kitLesson || '', document.documentElement.dataset.kitStep || '', document.documentElement.dataset.kitProblems || ''])"
    ));
    if (state === "stopped" || state === "failed") {
      throw new Error("The lesson stopped at step " + step + ": " + (await read("(document.getElementById('kit-lesson-status') || {}).textContent")));
    }
    if (problems) {
      throw new Error("The story failed layout/motion checks: " + problems);
    }
    await writeFrame();
    frameCount += 1;
    if (state === "done") { break; }
    if (elapsedMs > LONGEST * 1000) { throw new Error(`The lesson ran past ${LONGEST} seconds without ending.`); }
    await tick(stepMs);
    elapsedMs += stepMs;
  }

  // Keep ambient motion alive (swimming fish, rising bubbles, sunlight shimmer) for HOLD seconds at the end.
  const holdFrames = Math.round(HOLD * FPS);
  for (let i = 0; i < holdFrames; i++) {
    await tick(stepMs);
    await writeFrame();
    frameCount += 1;
  }

  encoder.stdin.end();
  await encoderDone;
  socket.close();
  console.log(JSON.stringify({ out: job.out, frames: frameCount, fps: FPS, seconds: Number((frameCount / FPS).toFixed(2)) }));
} catch (error) {
  failed = error;
  if (encoder && !encoder.killed) {
    try { encoder.stdin.end(); } catch {}
    encoder.kill();
  }
} finally {
  browser.kill();
  server.close();
}
if (failed) { console.error(failed.message); process.exit(1); }
