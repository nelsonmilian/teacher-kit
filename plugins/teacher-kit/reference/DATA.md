# Reference data and data packs

Teacher Kit keeps tools, schemas, and [`sources.json`](sources.json) in the repository and plugin. Standards catalogs
and optional topics packs live in a user's profile directory (`--profile`, `KIT_PROFILE`, or `~/.teacher-kit/`), never
in this repository. [`data.json`](data.json) lists the metadata manifest shipped with the kit.

## Data packs and profile (`kit_data.py`)

[`sources.json`](sources.json) lists known data packs:

- **Hosted Florida packs** (`standards:us-fl.best-math-2025`, `standards:us-fl.early-learning-math-2017`,
  `alignment:us-fl.best-math-2025`, `prerequisites:us-fl.early-learning-math-2017`) with pinned download URLs,
  SHA-256 digests, byte sizes, and licences.
- **Local-only packs** (`standards:us-ca.ccssm-2013`, `standards:us-ma.frameworks-math-2017`,
  `standards:us-tx.teks-math-2025`, `topics:marble`) with `download_url: null`.

Common commands (run `src/kit_data.py` in a repository checkout or `<kit>/scripts/kit_data.py` in the plugin; only `kit_data.py` downloads data, and only when asked):

- `python3 kit_data.py list` — show installed, hosted, and local-only packs.
- `python3 kit_data.py install --all` — download all hosted Florida packs after printing licence, source, and size.
- `python3 kit_data.py install --framework ID` — install one hosted Florida framework and its link pack.
- `python3 kit_data.py install --from PATH` — validate and install a local-only or custom pack folder or catalog JSON file.
- `python3 kit_data.py check [PATH]` — validate installed packs or inspect one local catalog.
- `python3 kit_data.py use ID` — set the profile's default framework.
- `python3 kit_data.py remove ID` — remove an installed pack.

## The manifest fields (`data.json`)

| Field | What it says |
| --- | --- |
| `id` | The dataset's name, which does not change |
| `files` | Its files |
| `schema` | The JSON Schema (draft 2020-12) each of its files holds to |
| `version` | The version of its shape |
| `edition` | The edition of the source, where it has one |
| `framework` | The framework its codes are from, or null |
| `origin` | `published`: a state's own. `project`: this project's judgement. `third-party`: someone else's |
| `source`, `licence` | Where it is from and its terms. Print `credit` where it has one |
| `joins` | Which field holds another dataset's key |

## Reading installed catalogs

- **A code belongs to a framework.** Keep the framework's id with a code and preserve its casing (e.g. `4.NF.3.a`).
- **Check `text_on_pages`.** Where it is `false`, show the code and its link, not `text` or `cluster`. Local drop-in
  catalogs without an explicit `text_on_pages` field default to `false`.
- **A code's link** is the entry's `url`, or the catalog's `source.url` where it has none.
- **`levels` are grades:** `PK`, `K`, `1` to `12`. A standard with a `course` and no `levels` belongs to a course.
- **`kind`** is `standard`, `access_point` (`parent` names its benchmark), or `practice`.
- **Links between standards:**
  - `alignment` (Florida B.E.S.T.): combines each benchmark's `previous`/`next` with reverse entries and drops links
    that run strictly backward in grade.
  - `prerequisites` (e.g. Florida 4-K): `from` comes before `to` (`hard` needed first, `soft` helps). Show
    `source.name` or `source.note`.
  - `topics`: optional misconception and prerequisite graph (`graph.json` + `topics/*.json`). Treat AI-written notes
    as suggestions, never a verdict on a child.

## Querying with `lookup.py --json`

An assistant or app can run `lookup.py` (`src/lookup.py` in the repository, `<kit>/scripts/lookup.py` in the plugin) with `--json` to get structured JSON on stdout (errors print plain text
to stderr and exit non-zero). Every response carries `json_version` (`1`, distinct from `pack_format_version` for
pack/plan TOML files) and `command`:

| Command | Top-level fields |
| --- | --- |
| `frameworks` | `json_version`, `command`, `pack_format_version`, `frameworks[]` (`id`, `name`, `short_name`, `jurisdiction`, `edition`, `text_on_pages`, `counts`, `has_links`, `source`) |
| `benchmark` | `json_version`, `command`, `pack_format_version`, `query`, `framework`, `framework_name`, `grade`, `text_on_pages`, `source`, `matches[]`, `practices[]` |
| `topic` | `json_version`, `command`, `query`, `source`, `licence`, `topics[]` |
| `links` | `json_version`, `command`, `code`, `framework`, `framework_name`, `has_links`, `before[]`, `after[]` (plus `source`, `listed_by`/`strength`/`why`/`basis`, or `frameworks[]` and `message` when no links exist) |

## A program that reads it

`src/build_map.py` in the repository draws a standards map from installed profile packs as one example. Nothing here
depends on it, and the data inside the page it makes is that page's own and may change.
