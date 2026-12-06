# The algebra library the kit carries

`compute-engine-0.212.0.tgz` is the [Compute Engine](https://github.com/cortex-js/compute-engine) by CortexJS,
release 0.212.0, as npm publishes it: the module `dist/esm-min/compute-engine.js` and the 25 modules it loads,
unchanged, with the release's `LICENSE`. It is 5.9 MB of JavaScript, 1.8 MB compressed.

It is here so that algebra the kit's own engine cannot do can be worked on the command line with no network. A page
would load the same release from a CDN. `web/algebra.mjs` unpacks and loads it. No answer check calls it yet, and the
skills do not carry it yet (`tools/sync_skills.py` leaves this folder out): `docs/roadmap.md` says what it is for.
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
