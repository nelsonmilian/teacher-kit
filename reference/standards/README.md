# Standards catalogs

Teacher Kit does not store standards catalogs in this repository or bundle them inside the plugin. Instead, each
framework lives in a data pack inside your profile directory (`--profile`, `KIT_PROFILE`, or `~/.teacher-kit/`).
[`schema.json`](schema.json) defines the catalog shape that `scripts/kit_data.py` and `scripts/lookup.py` validate
against.

- **Hosted packs:** Florida B.E.S.T. (`us-fl.best-math-2025`) and Florida Early Learning 4-K
  (`us-fl.early-learning-math-2017`) plus their link packs are listed in [`sources.json`](../sources.json) with pinned
  URLs, SHA-256 digests, and licences. Install them with `python3 src/kit_data.py install --all`.
- **Local-only packs:** California (`us-ca.ccssm-2013`), Massachusetts (`us-ma.frameworks-math-2017`), Texas
  (`us-tx.teks-math-2025`), and any other state or district catalog (e.g. Washington) are supplied by the user with
  `python3 src/kit_data.py install --from PATH`.
- **No catalog needed:** A pack or lesson plan can always paste a standard's code, source, and wording directly in
  `[[standard]]` with zero data packs installed.

What a page prints for a cited code depends on the catalog's `text_on_pages` setting. Local catalogs without an
explicit `text_on_pages` field default to `false`, so only the code and official source link appear on printed pages.
For dataset metadata and `lookup.py --json` shapes, see [`DATA.md`](../DATA.md).
