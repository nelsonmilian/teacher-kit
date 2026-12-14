# The algebra library the kit carries

`compute-engine-0.212.0.tgz` is the [Compute Engine](https://github.com/cortex-js/compute-engine) by CortexJS,
release 0.212.0, as npm publishes it: the module `dist/esm-min/compute-engine.js` and the 25 modules it loads,
unchanged, with the release's `LICENSE`. It is 5.9 MB of JavaScript, 1.8 MB compressed.

It is here as a second opinion in tests, run on the command line with no network: it works answers out another way,
and the tests compare them with what the kit's own engines give. `web/algebra.mjs` unpacks and loads it. No answer
check calls it, no page loads it, and the skills do not carry it (`tools/sync_skills.py` leaves this folder out). The
owner decided this on 2026-12-14: see "Next step" in `docs/roadmap.md`.
Three tests use it today, as a second opinion: `web/test/algebra.test.mjs` has it work out the kit's exact numbers
with roots and π, its exact sines, cosines and tangents, and its complex numbers another way, and compares.

`python3 tools/get_algebra.py` makes the file again from npm's tarball, after checking the tarball against the hash
npm publishes for the release. `python3 tools/get_algebra.py --check` says whether the file here is that release.
`tools/check.py` runs the check.

## Licence

The Compute Engine is under the MIT licence, Copyright (c) 2019 CortexJS. The licence text is the `LICENSE` file
inside the archive. Its built files include code from two packages it depends on, both under the MIT licence:

- [complex.js](https://github.com/rawify/Complex.js), Copyright (c) 2025 Robert Eisele
- [@arnog/colors](https://github.com/arnog/colors)

# The interpreter the kit carries

`web/sval.min.js` is [sval](https://github.com/Siubaak/sval) by Siubaak, release 0.6.12, as npm publishes it: the
file `dist/sval.min.js`, unchanged, 212 KB. It is JavaScript written in JavaScript. It is in `web/` and not in this
folder because the pages and the skills use it, and `tools/sync_skills.py` leaves this folder out.

Some viewers forbid a page to run code from text (no `eval`). There the interpreter runs the answer checks, a step at
a time. Every page holds it as text and hands it to the worker that checks, so the answers are checked with no
network. `src/check_answers.mjs` runs every check through it as well, beside running it as the computer does, and
refuses a check that would give another answer in such a page. `web/test/everywhere.test.mjs` holds what the kit
expects of it.

`python3 tools/get_interpreter.py` makes the file again from npm's tarball, after checking the tarball against the
hash npm publishes for the release. `python3 tools/get_interpreter.py --check` says whether the copy here is that
release. `tools/check.py` runs the check. The docstring of the tool says how to move to a newer release.

## Licence

sval is under the MIT licence, Copyright (c) 2018 Siubaak. Its built file includes
[acorn](https://github.com/acornjs/acorn) 8.14.1, the parser it reads code with, under the MIT licence,
Copyright (C) 2012-2022 by various contributors. `web/sval.LICENSE` holds both licence texts. It travels with the file
into the skills, and every page prints it above the interpreter it carries.
