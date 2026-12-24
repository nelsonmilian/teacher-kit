# Where the reference data comes from

This folder is data, not code. It has its own licences, which are different from the MIT
licence on the rest of the repository.

## Topics, what they build on, and common mistakes

`topics/*.json` and `graph.json` are an extract of
[Marble's os-taxonomy](https://github.com/withmarbleapp/os-taxonomy), commit
`acac33d2a23bef7d60c462da2cd8ef124c7faa2a` (19 November 2026).

- The topics and the links between them are under the
  [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
- The text (names, descriptions, mastery evidence, common mistakes) is under
  [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

Both licences are share-alike. If you pass this folder on, changed or not, keep it under the
same licences and keep this credit to Marble.

What was changed: only mathematics topics that reach age 5 or older were kept (at this commit, all of
them), and only these
fields: name, age range, description, mastery evidence, prerequisite links and common mistakes.
Some field names were shortened. No wording was changed. `tools/build_reference.py` is the
whole process and can be run again on a newer copy.

How far to trust it: Marble says the common mistakes and teaching moves were written by AI
models and reviewed by another model. Marble calls them "not empirically validated". The kit
treats them as suggestions for a teacher to weigh, never as a verdict on a child.

## Florida B.E.S.T. benchmarks

`standards/us-fl.best-math-2025.json`, Florida's catalog, lists the benchmark codes for kindergarten (MA.K), grades 1 to 8
and high school (MA.912), and the standards and strands they are grouped in, from the Florida Department of Education's "Florida's B.E.S.T. Standards for Mathematics", the edition dated July 2025 that the Department's math page
(https://www.fldoe.org/academics/standards/subject-areas/math-science/mathematics) links, read on 8 December 2026. It numbers
some high school benchmarks differently from the February 2020 edition, and drops some and adds others; kindergarten to
grade 8 are the same in both. `tools/find_pages.py` records each code's page in it. The codes
and the names of the standards and strands are the Department's. Each one-line description was written for this project in our own words
and is under the repository's MIT licence, as is each standard's one-line description. A description is a pointer,
not the standard: read the official document for the full benchmark and its clarifications.

`best-alignment.json` records the "Previous Benchmarks" and "Next Benchmarks" that the Department's B.E.S.T.
Instructional Guides for Mathematics (B1G-M) list for each benchmark, from the fourteen guides named in the file:
kindergarten to grade 8, Algebra 1, Geometry, Algebra 2, Mathematics for Data and Financial Literacy, and
Mathematics for College Statistics. Only the codes are kept. The Department says the lists are not
comprehensive, and a code a guide mistypes is dropped. `tools/find_alignment.py` is the whole process.

## Florida's Access Points and thinking and reasoning practices

Florida's catalog also lists the codes of the Access Points that the Florida Department of Education's "B.E.S.T. Mathematics
Access Points - Alternate Academic Achievement Standards (AP-AAAS), Kindergarten-12" (Rule 6A-1.09401, F.A.C.,
https://cdn.fldoe.org/core/fileparse.php/20573/urlt/5-5.pdf) gives for students taught on Florida's alternate
standards: for each, the benchmark it is the access point of and its page in that document. It also records the page
of each of the seven Mathematical Thinking and Reasoning Standards (MA.K12.MTR) in the standards document above. Only
codes and pages are kept, not the Department's wording: the kit points to the page. The one-line wording of each
practice in the catalog, in English and Spanish, was written for this project in our own words and is under the
repository's MIT licence.
`tools/find_access_points.py` is the whole process. Where the access points document prints a benchmark beside its
access point, the code is taken as printed: it prints MA.912.DP.2.6 with the wording of MA.912.DP.2.7, and its
access point is that of MA.912.DP.2.6.

## Florida's standards for four-year-olds

`standards/us-fl.early-learning-math-2017.json` lists the 23 Mathematical Thinking standards for the age band 4 years to kindergarten
from the "Florida Early Learning and Developmental Standards" (2017), published by the Division of Early Learning
of the Florida Department of Education (https://flbt5.floridaearlylearning.com/standards.html), as the Division's
site listed them on 4 December 2026. A code is the domain, component and number as that site gives them (V.A.1).
Each one-line description was written for this project in our own words and is under the repository's MIT licence.
A description is a pointer, not the standard: read the Division's site for the standard and its examples. These
are not B.E.S.T. benchmarks, and no guide links them to kindergarten's: Florida's kindergarten guide gives "VPK" as
what comes before each benchmark, and names no standard. The kit finds them (`lookup.py benchmark WORDS --grade PK`)
and lets a pack or a plan cite one.

`early-learning-prerequisites.json` is a project-authored prerequisite graph for these 23 standards, not an official
Florida alignment: Florida publishes no links between them. The links, their reasons and the short names were written
for this project and are under the repository's MIT licence. No early childhood specialist has reviewed them. A
reason with a page number draws on Frye and others, "Teaching Math to Young Children" (NCEE 2014-4005, 2013,
https://ies.ed.gov/ncee/wwc/Docs/PracticeGuide/early_math_pg_111313.pdf), whose authors say they found no evidence for
any one order of teaching over another. The other reasons are this project's judgement. None is taken from Marble's topics.

## Benchmarks matched to topics

`best-topics.json` matches each Florida benchmark to up to three topics from the extract above,
so the standards map can show each benchmark's common mistakes as lesson ideas. The matches were
made for this project by reading each benchmark against the topics in its strand and age range.
Seven benchmarks from kindergarten to grade 8 have no good match and are left empty, and so are most
high school benchmarks, which the topics do not reach. Because it is built on Marble's topics, it
is shared under the same ODbL 1.0 terms. A match is a judgement, not an official alignment.

## California, Massachusetts and Texas mathematics standards

The `standards/` directory holds catalogs for three more state mathematics frameworks, prepared on
18 December 2026 in the format of the repository's standards design brief and checked against the
catalog schema beside them. Each entry keeps the state's codes, the standard text as plain text, its
grade or course placement, and its domain or cluster. Superscripts and formulas are flattened where
the source text layer flattens them; follow the linked official document for typeset wording.

The plugin carries these catalogs as reference data, with the attribution below, so that `lookup.py`
can find a code and check one a pack or a plan cites. It is not sold. A page the kit builds prints a
California or Massachusetts code with a link to its source and not the standard's wording
(`text_on_pages` is false in those catalogs) until their terms are confirmed for that; a Texas page
prints the wording, as the rule is state agency material.

### California

`reference/standards/us-ca.ccssm-2013.json` covers the California Common Core State Standards for
Mathematics (adopted August 2010, modified January 2013, April 2014 electronic edition), from the
California Department of Education's standards pages (https://www.cde.ca.gov/be/st/ss/) and the
Department's standards application export (https://www2.cde.ca.gov/cacs/math?dl=1), both read on
18 December 2026. It has 498 content standards and 9 Standards for Mathematical Practice
(MP.1–MP.8 and California's MP.3.1). Identifiers are the Department's own, for example `K.CC.1` and
`A-SSE.1.a`; California additions carry `ca_addition` and modeling standards carry `modeling`. The
export drops some mathematical symbols (shown as `?`) and mislabels a second `Calculus.16.0` record;
those symbols were restored from the official PDF and the second record is `Calculus.17.0` as the
PDF prints it.

The publication notice in the PDF reads "© 2013, 2014 by the California Department of Education.
All rights reserved. Reproduction of this document for resale, in whole or in part, is not
authorized." It also states that the Common Core State Standards appear as published by the Common
Core State Standards Initiative. Confirm reuse terms with the source before redistributing the
text.

### Massachusetts

`reference/standards/us-ma.frameworks-math-2017.json` covers the Massachusetts Curriculum Framework
for Mathematics (2017), from the Department of Elementary and Secondary Education's framework PDF
(https://www.doe.mass.edu/frameworks/math/2017-06.pdf) and the DESE Standards Navigator subject
search (https://www.doe.mass.edu/frameworks/search/SubjectSearch.aspx?L1=Mathematics&L2=All), read
on 18 December 2026. It has 815 content entries: pre-kindergarten through grade 8, and the eight
high-school model courses, whose codes carry a course prefix such as `AI.A-SSE.A.1`. The eight
Standards for Mathematical Practice are numbered `MP.1` to `MP.8` here for reference; the framework
prints them without codes. One symbol lost in the Navigator text in `PC.N-VM.B.5.b` was restored
from the PDF.

The framework states: "© 2017 Massachusetts Department of Elementary and Secondary Education.
Permission is hereby granted to copy any or all parts of this document for non-commercial educational
purposes. Please credit the 'Massachusetts Department of Elementary and Secondary Education.'"

### Texas

`reference/standards/us-tx.teks-math-2025.json` covers the Texas Essential Knowledge and Skills for
Mathematics in 19 Texas Administrative Code Chapter 111, Subchapters A (Elementary), B (Middle
School, including the Middle School Advanced Mathematics courses adopted in 2025) and C (High
School), from the Texas Education Agency's current-rule PDFs linked at
https://tea.texas.gov/laws-and-rules/texas-administrative-code/19-tac-chapter-111, read on 18
December 2026. It has 1,096 student expectations. Codes are Texas Administrative Code citations,
for example `§111.26(b)(2)(A)`; the knowledge-and-skills letter differs by adoption ((b), (c) or
(d)). Subchapter D (AP and IB courses) is omitted because its sections only refer to College Board
or IB content. No copyright notice appears on the TEA rule PDFs; they are Texas state agency
material.

### Related Common Core data

[Marble's os-taxonomy](https://github.com/withmarbleapp/os-taxonomy) has a Common Core
mathematics curriculum (`ccss-math`) with topic alignments. It is not a source for the state
catalogs above: California and Massachusetts add state-specific content, and Texas is not based on
the Common Core. It can be used later to crosswalk shared standards to topics.

## Methods adapted from two agent skills

The lesson-plan skill's interview (rounds of questions, each with a recommended answer, asked once the decisions
they depend on are settled, and nothing written until the teacher confirms) is adapted from the `grilling` skill
in https://github.com/mattpocock/skills. The lesson plan's `socratic` method (a diagnostic first, a skill map of
subskills with levels 0 to 5, one question at a time) is adapted from the `socratic-tutor`
skill in https://github.com/janestreet/agent_skills. Both were rewritten for a teacher planning a lesson; neither
project endorses this kit. Both are under the MIT licence:

    Copyright (c) 2026 Matt Pocock
    Copyright (c) 2026 Jane Street Group, LLC <opensource-contacts@janestreet.com>

    Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
    documentation files (the "Software"), to deal in the Software without restriction, including without limitation
    the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and
    to permit persons to whom the Software is furnished to do so, subject to the following conditions:

    The above copyright notice and this permission notice shall be included in all copies or substantial portions
    of the Software.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO
    THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
    AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF
    CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS
    IN THE SOFTWARE.
