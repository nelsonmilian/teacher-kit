# Future work — download standards from their source

**Status: deferred; design not started.** This records a change to how standards frameworks
enter Teacher Kit. It does not change the current catalogs or release checks.

## The decision

Standards frameworks should not be stored in the repository or bundled in the plugin. They
should be downloaded from their official source into a local cache on the teacher's or
developer's machine, then read from that cache.

An agent should do the import when a teacher asks to bring in a framework: read the
official document or URL, extract the entries, validate them, and save them locally. The
teacher should not have to build a catalog by hand, and the repository should not hold the
state's wording.

## What exists today

- `reference/standards/` holds the catalogs for Florida, California, Massachusetts and
  Texas, their `index.json` and their `schema.json`.
- `tools/sync_skills.py` copies `reference/standards` into the plugin, so the plugin also
  carries the catalogs.
- `src/lookup.py` resolves catalogs from `reference/standards`, unless an explicit folder
  or `KIT_STANDARDS_DIR` is given. `tools/standard_audit/discovery.py` also reads
  `KIT_STANDARDS_DIR` and `KIT_DATA_ROOT`.
- `reference/standards/README.md` says a new framework is added with its catalog file and a
  line in `index.json`, with nothing in the code.
- `tests/test_synthetic_framework_onboarding.py` already checks data-only onboarding in a
  temporary data root, but the real catalogs still live in the repository.
- A teacher with a one-off standard can still use a `[[standard]]` table in a pack or plan.
  That path stays useful for a standard the kit has no catalog for.

## Desired shape

### Local cache, not repository data

Standards live outside the repository, for example in a workspace cache such as
`.teacher-kit/standards/` or a user cache, selectable with `KIT_STANDARDS_DIR`:

```text
teacher-kit/standards/
  index.json
  us-xx.framework-2026.json        # normalized catalog, matching the existing schema
  sources/
    us-xx.framework-2026/
      manifest.json                # source URL, edition, retrieved date, sha256, license/terms
      <downloaded source>          # kept locally only when the terms allow it
```

The repository and plugin keep only:

- the catalog schema;
- lookup/fetch/validation code;
- the agent skill instructions for importing a framework;
- tests built on small synthetic catalogs, not real state standards.

### Teacher and developer workflow

1. A teacher or developer provides an official URL, document or file, or asks for a named
   state framework and its source is found.
2. The agent checks the local cache first.
3. If it is missing, the agent downloads the official source into the cache, records the
   source provenance, extracts the entries and validates the catalog.
4. Later `lookup.py`, `pack_file.py`, `build_map.py` and lesson-plan commands read the
   cached framework. Building a page uses the cache and does not need the network.
5. If the source is missing, unreadable or ambiguous, the agent stops and asks. It never
   reconstructs codes or wording from memory.

### Boundaries

- No real state standards wording or catalogs in `git`, `plugins/`, or test fixtures.
- Keep the source URL, edition, retrieval date, checksum and terms with each download.
- Honor `text_on_pages` and the source's reproduction terms; a page may print codes and
  links without showing restricted wording.
- The Standards Map shows frameworks present in the local cache.
- The teacher still has `[[standard]]` for a single standard from a framework that has not
  been imported.

## Work needed

- [ ] Decide the default cache location for a teacher workspace versus a developer
      machine, and how `KIT_STANDARDS_DIR` overrides it.
- [ ] Add a fetch/import path that turns an official source into the existing catalog
      schema and records provenance.
- [ ] Add a teacher/developer agent skill for bringing in a framework: find or accept the
      official source, confirm edition and terms, extract, validate, cache, and report what
      was saved and what remains unread.
- [ ] Remove `reference/standards/*.json` from version control and stop copying standards
      through `tools/sync_skills.py`.
- [ ] Make `lookup.py`, `build_map.py`, `pack_file.py`, `lesson_plan.py` and the lesson-plan
      and standards-map skills read the local cache, with a clear message when a framework
      has not been downloaded.
- [ ] Move catalog-dependent tests to synthetic fixtures and add explicit tests for the
      cache/import path; keep real-source fetches out of the offline default gate.
- [ ] Revisit standards audit evidence (`tools/standard_audit/frameworks/`, fixture packs
      and verification cases) now that the catalogs are local.

## Open questions

- Should the default cache be per teacher workspace so it follows their files, or per user
  machine so all their sessions share it?
- Should the kit ship source recipes for known frameworks, or should the agent read each
  official source directly? State documents differ too much for one generic parser.
- How do offline builds, the proof/audit fixtures and release checks work when the real
  catalogs are not checked in?
- Should existing projects keep their own citations if a framework is re-fetched with a
  newer edition, or be checked against the edition they were written for?
