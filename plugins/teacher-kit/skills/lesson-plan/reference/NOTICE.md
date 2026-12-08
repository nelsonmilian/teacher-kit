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

`best-math.json` lists the benchmark codes for kindergarten (MA.K), grades 1 to 8 and high school (MA.912) from the Florida Department
of Education's "Florida's B.E.S.T. Standards for Mathematics", the edition dated July 2025 that the Department's math page
(https://www.fldoe.org/academics/standards/subject-areas/math-science/mathematics) links, read on 8 December 2026. It numbers
some high school benchmarks differently from the February 2020 edition, and drops some and adds others; kindergarten to
grade 8 are the same in both. `tools/find_pages.py` records each code's page in it. The codes
are the Department's. Each one-line description was written for this project in our own words
and is under the repository's MIT licence. A description is a pointer, not the standard: read
the official document for the full benchmark and its clarifications.

`best-alignment.json` records the "Previous Benchmarks" and "Next Benchmarks" that the Department's B.E.S.T.
Instructional Guides for Mathematics (B1G-M) list for each benchmark, from the fourteen guides named in the file:
kindergarten to grade 8, Algebra 1, Geometry, Algebra 2, Mathematics for Data and Financial Literacy, and
Mathematics for College Statistics. Only the codes are kept. The Department says the lists are not
comprehensive, and a code a guide mistypes is dropped. `tools/find_alignment.py` is the whole process.

## Florida's Access Points and thinking and reasoning practices

`best-access.json` lists the codes of the Access Points that the Florida Department of Education's "B.E.S.T. Mathematics
Access Points - Alternate Academic Achievement Standards (AP-AAAS), Kindergarten-12" (Rule 6A-1.09401, F.A.C.,
https://cdn.fldoe.org/core/fileparse.php/20573/urlt/5-5.pdf) gives for students taught on Florida's alternate
standards: for each, the benchmark it is the access point of and its page in that document. It also records the page
of each of the seven Mathematical Thinking and Reasoning Standards (MA.K12.MTR) in the standards document above. Only
codes and pages are kept, not the Department's wording: the kit points to the page. The one-line wording of each
practice in `lookup.py` was written for this project in our own words and is under the repository's MIT licence.
`tools/find_access_points.py` is the whole process. Where the access points document prints a benchmark beside its
access point, the code is taken as printed: it prints MA.912.DP.2.6 with the wording of MA.912.DP.2.7, and its
access point is that of MA.912.DP.2.6.

## Florida's standards for four-year-olds

`early-learning-math.json` lists the 23 Mathematical Thinking standards for the age band 4 years to kindergarten
from the "Florida Early Learning and Developmental Standards" (2017), published by the Division of Early Learning
of the Florida Department of Education (https://flbt5.floridaearlylearning.com/standards.html), as the Division's
site listed them on 4 December 2026. A code is the domain, component and number as that site gives them (V.A.1).
Each one-line description was written for this project in our own words and is under the repository's MIT licence.
A description is a pointer, not the standard: read the Division's site for the standard and its examples. These
are not B.E.S.T. benchmarks, and no guide links them to kindergarten's, so the kit only finds them
(`lookup.py benchmark WORDS --grade PK`) and lets a pack or a plan cite one.

## Benchmarks matched to topics

`best-topics.json` matches each Florida benchmark to up to three topics from the extract above,
so the standards map can show each benchmark's common mistakes as lesson ideas. The matches were
made for this project by reading each benchmark against the topics in its strand and age range.
Seven benchmarks from kindergarten to grade 8 have no good match and are left empty, and so are most
high school benchmarks, which the topics do not reach. Because it is built on Marble's topics, it
is shared under the same ODbL 1.0 terms. A match is a judgement, not an official alignment.

## Methods adapted from two agent skills

The lesson-plan skill's interview (rounds of questions, each with a recommended answer, asked once the decisions
they depend on are settled, and nothing written until the teacher confirms) is adapted from the `grilling` skill
in https://github.com/mattpocock/skills. The `socratic` method in `teaching-methods.md` (a diagnostic first, a skill
map with levels 0 to 5, one question at a time, levels earned by two checks) is adapted from the `socratic-tutor`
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
