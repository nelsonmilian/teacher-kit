// The random battery: answers made at random, worked by the kit's engine and set beside a second opinion. It looks
// for answers the engine gets wrong, prints in a way it would not read back, or takes for one another when they
// differ. Each kind is one file in tools/battery/, and its first lines say what it asks.
//
//   node tools/random_battery.mjs                        every kind, seed 1, each kind's usual number of rounds
//   node tools/random_battery.mjs --list                 the kinds, and what each sets the engine beside
//   node tools/random_battery.mjs functions              one kind
//   node tools/random_battery.mjs functions 7 300        seed 7, 300 rounds
//   node tools/random_battery.mjs factoring 1-5          five seeds, one after another, with one tally
//   node tools/random_battery.mjs all 3                  every kind, seed 3
//   ... --core old.js     another copy of the engine, such as an earlier commit's
//   ... --past            also print each thing the engine refused as past what it works out
//   ... --sweep           also try what a kind keeps for a long run: every exact trig value takes four minutes
//   ... --slow            also print each step that took more than 150 ms
//
// Each fault prints one line that starts with FAULT and has what was tried, so it can be run again alone. A kind's
// tally comes after its seeds: how many times each thing was asked and came out right, and each kind of refusal.
// The exit code is 1 where any fault was found. A seed gives the same things every time. A clean run is a sample
// and not a proof: it says nothing of what it did not happen to make.
//
// The second opinion is the Compute Engine (web/algebra.mjs) for four kinds, and plain decimal arithmetic done
// another way for the other two, which run without the library.
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, "..");
// In the order the kit came to them.
const KINDS = ["numbers", "complex", "polynomials", "factoring", "letters", "functions"];
const USAGE = "node tools/random_battery.mjs [KIND or all] [SEED or FIRST-LAST] [ROUNDS] [--core PATH] [--past] [--slow] [--sweep] [--list]\n" +
  "The kinds: " + KINDS.join(", ") + ".";
const args = process.argv.slice(2), flags = { core: path.join(ROOT, "web", "core.js"), past: false, slow: false, sweep: false }, plain = [];
let chosen = null, list = false;
function stop(why) { console.error((why ? why + "\n" : "") + USAGE); process.exit(2); }
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--help" || args[i] === "-h") { console.log(USAGE); process.exit(0); }
  else if (args[i] === "--list") { list = true; }
  else if (args[i] === "--core" && args[i + 1]) { flags.core = path.resolve(args[++i]); }
  else if (args[i] === "--past") { flags.past = true; }
  else if (args[i] === "--slow") { flags.slow = true; }
  else if (args[i] === "--sweep") { flags.sweep = true; }
  else if ((args[i] === "all" || KINDS.includes(args[i])) && !chosen && !plain.length) { chosen = args[i]; }
  else if (/^\d+(-\d+)?$/.test(args[i]) && plain.length < 2) { plain.push(args[i]); }
  else { stop("Not understood: " + args[i]); }
}
const [FIRST, LAST = FIRST] = (plain[0] || "1").split("-").map(Number);
if (/-/.test(plain[1] || "") || LAST < FIRST || LAST - FIRST > 999 || (plain[1] !== undefined && Number(plain[1]) < 1)) { stop(""); }
const kinds = !chosen || chosen === "all" ? KINDS : [chosen];
const modules = {};
for (const kind of KINDS) { modules[kind] = await import(pathToFileURL(path.join(HERE, "battery", kind + ".mjs")).href); }
if (list) {
  for (const kind of KINDS) { console.log(kind.padEnd(12) + modules[kind].about + ". " + modules[kind].usual + " rounds." + (modules[kind].library ? "" : " Runs without the library.")); }
  process.exit(0);
}

const K = createRequire(import.meta.url)(flags.core);
let algebra = null;
// A Compute Engine of a kind's own, so that what one kind sets on it does not reach the next.
async function engine() {
  algebra = algebra || await (await import(pathToFileURL(path.join(ROOT, "web", "algebra.mjs")).href)).loadAlgebra();
  return new algebra.ComputeEngine();
}

const SHOWN = 40;   // fault lines printed for one kind: an engine that is wrong everywhere would print thousands
let everyFault = 0;
for (const kind of kinds) {
  const tally = {}, rounds = Number(plain[1] || modules[kind].usual);
  let faults = 0;
  const count = (name, by = 1) => { tally[name] = (tally[name] || 0) + by; };
  const fault = (what, said) => { faults += 1; count("FAULT " + what); if (faults <= SHOWN) { console.log("FAULT", what, "|", said); } };
  const timed = (label, work) => {
    const began = Date.now();
    try { return work(); } finally { const took = Date.now() - began; if (flags.slow && took > 150) { console.log("SLOW", took, "ms", String(label).slice(0, 300)); } }
  };
  console.log("== " + kind + ": " + modules[kind].about);
  const made = await modules[kind].make({ K, engine, count, fault, timed, flags });
  for (let seed = FIRST; seed <= LAST; seed++) {
    const started = Date.now(), before = faults;
    made.run(seed, rounds);
    console.log("seed", seed, "rounds", rounds, "seconds", ((Date.now() - started) / 1000).toFixed(1), "faults", faults - before);
  }
  // What a kind tries that is not made at random: the same every run, and tried once.
  if (made.once) { const before = faults; made.once(); console.log("the fixed cases: faults", faults - before); }
  if (made.sweep && flags.sweep) { const started = Date.now(), before = faults; made.sweep(); console.log("the sweep: seconds", ((Date.now() - started) / 1000).toFixed(1), "faults", faults - before); }
  if (faults > SHOWN) { console.log("... and " + (faults - SHOWN) + " more faults, not printed"); }
  Object.keys(tally).sort().forEach((name) => console.log(String(tally[name]).padStart(6), name));
  console.log(kind + ": " + (LAST - FIRST + 1) * rounds + " rounds, " + (faults === 1 ? "1 fault" : faults + " faults"));
  everyFault += faults;
}
if (kinds.length > 1) { console.log("every kind: " + (everyFault === 1 ? "1 fault" : everyFault + " faults")); }
process.exit(everyFault ? 1 : 0);
