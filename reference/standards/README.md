# Standards catalogs

State mathematics standards catalogs prepared for the standards and DSL design in
[`docs/standards-language-design.md`](../../docs/standards-language-design.md).

They use the shared provisional catalog format described there, with the JSON Schema in
[`schema.json`](schema.json). The engine work needed to support their K-8 entries is tracked in
[`docs/k8-state-standards-engine-gaps.md`](../../docs/k8-state-standards-engine-gaps.md). No loader uses these files yet. `reference/lookup.py` and the
page builders still read the Florida JSON files in `reference/`.

| File | Framework | Entries |
| --- | --- | ---: |
| `us-ca.ccssm-2013.json` | California Common Core State Standards: Mathematics (2013) | 498 standards, 9 practices |
| `us-ma.frameworks-math-2017.json` | Massachusetts Curriculum Framework for Mathematics (2017) | 815 standards, 8 practices |
| `us-tx.teks-math-2025.json` | Texas Essential Knowledge and Skills for Mathematics (19 TAC Chapter 111, July 2025 current rules) | 1,096 standards |

Source documents, retrieval dates, corrections and usage terms are in
[`reference/NOTICE.md`](../NOTICE.md#california-massachusetts-and-texas-mathematics-standards).

Notes on the data:

- Entry text is plain text from the official source. Superscripts are flattened where the source
  text layer flattens them. Follow the source link for typeset formulas.
- California identifiers are those of the CDE standards application (for example `K.CC.1`,
  `A-SSE.1.a`). Massachusetts high-school identifiers are the model-course codes in the DESE
  Standards Navigator (for example `AI.A-SSE.A.1`). Texas identifiers are the Texas Administrative
  Code citation for each student expectation (for example `§111.26(b)(2)(A)`).
- High-school entries in Massachusetts and Texas carry `course` and omit `levels` because the
  frameworks assign those standards to courses rather than grades. California high-school entries
  carry the CDE grade range expanded into `levels`.
