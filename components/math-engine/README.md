# The math engine's language

The math engine is the Rust code that works out each answer in a pack, a lesson plan or a few items checked in a chat, and holds the key to it. It works with exact numbers, units that travel with their numbers and real domains. It is built to WebAssembly, so it runs under Node with nothing to install.

Every check is written in the engine's small language. A `checker = "dsl"` line at the top of a file names it and may be left out; a JavaScript check is refused. A check names each value with `let`, the last line is the answer, and helpers such as `sum`, `range`, `solve` and `lcm` stand where a loop would. The `math-engine` skill teaches that language to an assistant, and every skill that writes checks points to it.

- [The guide to the language](../../reference/math-engine.md): worked items, the way to move an older file's JavaScript checks and what each message means.
- [How it replaced the JavaScript checker](../../docs/cutover-parity.md).
- [The engine for contributors](../../CONTRIBUTING.md#the-math-engine): its commands, its proofs and the tiers.

Try a line from the repository's root: `node src/math_engine.mjs try 'given.top / 4' '{"given":{"top":3}}'` prints `rational: 3/4`.

The skill's source is its `SKILL.md` in [skills](skills). `python3 tools/sync_skills.py` copies it into the plugin.
