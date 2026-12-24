# Notices

This repository carries Teacher Kit's tools, skills, guides, and JSON schemas—not standards catalogs or third-party topic databases. Optional data packs live in a user's local profile directory (default `~/.teacher-kit/`); each pack's source, licence, and attribution are recorded in [`sources.json`](sources.json) and in the installed pack's own `pack.json`.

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
