# Standards catalogs

The standards frameworks the kit can cite, one JSON file for each framework and edition, named by its id. A pack, a
plan or a chapter cites a catalog's codes in `[cite]`, under the framework's id (`reference/pack-format.md`,
"Standards"). `scripts/lookup.py` reads them: it checks each catalog against [`schema.json`](schema.json) when it
first opens it, refuses one that is missing or does not hold to it, and checks every cited code against its catalog.
[`index.json`](index.json) lists the frameworks the kit has, in the order a page prints them.

| File | Framework | Entries |
| --- | --- | ---: |
| `us-fl.best-math-2025.json` | Florida's B.E.S.T. Standards for Mathematics | 635 benchmarks, 484 access points, 7 practices |
| `us-fl.early-learning-math-2017.json` | Florida Early Learning and Developmental Standards, 4 Years Old to Kindergarten: Mathematical Thinking | 23 standards |
| `us-ca.ccssm-2013.json` | California Common Core State Standards: Mathematics (2013) | 498 standards, 9 practices |
| `us-ma.frameworks-math-2017.json` | Massachusetts Curriculum Framework for Mathematics (2017) | 815 standards, 8 practices |
| `us-tx.teks-math-2025.json` | Texas Essential Knowledge and Skills for Mathematics (19 TAC Chapter 111, July 2025 current rules) | 949 standards, 147 practices |

The two Florida catalogs are the kit's Florida data itself: no other file holds it. Their text is the kit's short
summary of each standard. Florida's B.E.S.T. catalog also lists its strands (`domains`) and its standards
(`clusters`), each benchmark's standard being the one of its grade, strand and name, with each standard's page in
Florida's document; `tools/find_pages.py` and `tools/find_access_points.py` in the kit's repository record the pages
and the access points in it from Florida's documents. A catalog that lists no `domains` or `clusters` has its own
grouped by each entry's `domain` and `cluster` names. The design is in `docs/standards-language-design.md` in the repository, and the
engine work the California, Massachusetts and Texas K-8 entries need in `docs/k8-state-standards-engine-gaps.md`.

What a page prints of a catalog: each code, linked to `url` where the entry has one and to the source's `url` where
it does not, under the catalog's `headings`, in English and Spanish. Where `text_on_pages` is false, as it is for
California and Massachusetts, whose terms for their wording are not settled, a page prints the codes and links and
not the text. An entry's `translations` give its text in another language; `parent` names the standard an access
point is for.

Source documents, retrieval dates, corrections and usage terms are in
[`reference/NOTICE.md`](../NOTICE.md#california-massachusetts-and-texas-mathematics-standards).

Notes on the data:

- California, Massachusetts and Texas entry text is plain text from the official source. Superscripts are flattened where the source
  text layer flattens them. Follow the source link for typeset formulas.
- California identifiers are those of the CDE standards application (for example `K.CC.1`,
  `A-SSE.1.a`). Massachusetts high-school identifiers are the model-course codes in the DESE
  Standards Navigator (for example `AI.A-SSE.A.1`). Texas identifiers are the Texas Administrative
  Code citation for each student expectation (for example `§111.26(b)(2)(A)`).
- High-school entries in Massachusetts and Texas carry `course` and omit `levels` because the
  frameworks assign those standards to courses rather than grades, so no grade is held against
  them. California high-school entries carry the CDE grade range expanded into `levels`, which a
  pack's `grade = "HS"` (or Florida's `912`) matches.
- Texas' mathematical process standards (the "(1)" expectations of every grade and course: 84 in
  K-8, 63 in the high school courses) are kind `practice`, printed under their own heading, like
  California's and Massachusetts' Standards for Mathematical Practice. A lesson plan cites at least
  one standard beside them.
- `jurisdiction` is an ISO 3166 country code, alone or with a subdivision (`US`, `US-TX`,
  `GB-ENG`). A framework the kit does not ship is added with its catalog file, a line in
  `index.json`, and nothing in the code. One the kit ships also has a dataset in
  [`data.json`](../data.json), which lists the reference for a program to read
  ([`DATA.md`](../DATA.md)).
