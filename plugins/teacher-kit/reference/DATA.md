# The reference as data

This folder is for a program to read as much as for an assistant: a teacher's app, a page or a chat table can be built
on it, and how it looks is up to whoever builds it. [`data.json`](data.json) lists every dataset. Start there, and
reach files by the paths it gives, which are from this folder.

An app reads these files directly. An assistant answering one question should run `scripts/lookup.py`, which reads the
same files and follows the rules below (pass `--json` for structured output instead of text); where it cannot run,
search the files using `data.json` and the schemas rather than reading a whole catalog.

## The manifest

| Field | What it says |
| --- | --- |
| `id` | The dataset's name, which does not change |
| `files` | Its files. `topics` has one for each domain; read them all as one list |
| `schema` | The JSON Schema (draft 2020-12) each of its files holds to |
| `version` | The version of its shape. See "What may change" |
| `edition` | The edition of the source, where it has one |
| `framework` | The framework its codes are from, or null |
| `origin` | `published`: a state's own. `project`: this project's judgement. `third-party`: someone else's |
| `source`, `licence` | Where it is from and its terms. Print `credit` where it has one |
| `joins` | Which field holds another dataset's key |

In `joins`, `[]` is each item of a list, `{key}` and `{value}` are each key and each value of an object, and `[0]` is
the first item.

## Reading it

- **A code belongs to a framework.** California and Massachusetts both have `MP.1`. Keep the framework's id with a code,
  and keep its capitals: `4.NF.3.a`.
- **Look at `text_on_pages` before showing a catalog's text.** Where it is false (California and Massachusetts), show
  the code and its link, and not `text` or `cluster`. Left out, it is true.
- **A code's link** is the entry's `url`, or the catalog's `source.url` where it has none.
- **`levels` are grades:** `PK`, `K`, `1` to `12`. A standard for several has them all. A standard with a `course` and no
  `levels` belongs to a course, not a grade. Where an entry has both, it is that course at that grade.
- **`kind`** is `standard`, `access_point` (for students taught on alternate standards; `parent` is its benchmark) or
  `practice`.
- **Groups.** Group standards by `levels` or `course`, then `domain`, then `cluster` (`cluster` may be missing). Florida's catalog also lists its
  groups in `clusters`, each with its own code: an entry is in the one with its `levels`, its `domain` and, as `name`,
  its `cluster`.

## Links between standards

- **`alignment`** (Florida, kindergarten to high school): `previous` and `next` do not mirror each other. To find what a
  benchmark builds on, take its own `previous` and every benchmark that has it in `next`, and drop any link that runs
  backward in grade (a higher grade leading to a lower one, as Florida's geometry guide does for `MA.912.GR.2.5` to
  `MA.7.AR.2.2`). A benchmark that is not listed has no list in the guides, which is not the same as building on nothing.
- **`prerequisites:us-fl.early-learning-math-2017`** (Florida, age 4): `from` comes before `to`. `hard` is needed first,
  `soft` helps. Show `source.name` or `source.note` with them: Florida publishes no such links, and these are this
  project's.
- **`topics`** and **`topic-graph`** hold the same links between topics. In `topics` a need is an object with `strength`;
  in `topic-graph` it is a pair, `[id, strength]`.
- California, Massachusetts and Texas have no links here.

## What may change

A dataset's `id`, and the meaning of its fields, stay the same within a `version`. A field may be added without a new
version, so ignore one you do not know. The schemas list every field and are updated with the data: validate against the
schema shipped beside it, not a saved copy. Removing or renaming a field, or changing what it means, raises `version`.
The data itself, such as a corrected link or a new framework, changes with any release of the kit.

## Querying with `lookup.py --json`

Apps should read `data.json` and the files directly. Clients that run `scripts/lookup.py` for single questions can pass
`--json` to get structured JSON on stdout (errors print plain text to stderr and exit non-zero). Every response carries
`json_version` (`1`, distinct from `pack_format_version` for pack/plan TOML files; new fields may be added within a
version) and `command`:

| Command | Top-level fields |
| --- | --- |
| `frameworks` | `json_version`, `command`, `pack_format_version`, `frameworks[]` (`id`, `name`, `short_name`, `jurisdiction`, `edition`, `text_on_pages`, `counts`, `has_links`, `source`) |
| `benchmark` | `json_version`, `command`, `pack_format_version`, `query`, `framework`, `framework_name`, `grade`, `text_on_pages`, `source`, `matches[]` (`code`, `kind`, `text`, `link`, `where`, optional `levels`/`course`/`domain`/`cluster`, `access_points[]`, optional `parent`/`parent_text`), `practices[]` |
| `topic` | `json_version`, `command`, `query`, `source` (`name`, `url`, `edition`, `note`), `licence` (`name`, `url`, `urls`, `share_alike`, `credit`), `topics[]` (raw records from `topics`) |
| `links` | `json_version`, `command`, `code`, `framework`, `framework_name`, `has_links`, `before[]`, `after[]`. Florida B.E.S.T. adds `source` (and `parent` for access points), with `listed_by` (`"own"` or `"other"`) on each link. Pre-K adds `source`, with `strength`, `why`, and `basis` on each link. Frameworks without links set `has_links: false` and add `frameworks[]` and `message`. |

## Data packs and profile (`kit_data.py`)

[`sources.json`](sources.json) lists known data packs (hosted Florida packs with pinned download URLs and SHA-256 digests,
plus local-only packs for California, Massachusetts, Texas, and Marble topics). Run `python3 scripts/kit_data.py list` to
see what is installed in the profile (`--profile`, `KIT_PROFILE`, or `~/.teacher-kit`), `install --framework ID` or
`install --all` to download hosted packs after printing their licence and source, `install --from PATH` for local packs
or a teacher's own catalog JSON, `check [PATH]` to validate, `use ID` to set the default framework, and `remove ID` to
uninstall. Only `kit_data.py` downloads data, and only when asked.

## A program that reads it

`src/build_map.py` in the repository draws a standards map from these files, as one example. Nothing here depends on it, and the data
inside the page it makes is that page's own and may change.
