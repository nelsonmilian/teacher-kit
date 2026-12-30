"""The pilot packs on a real page: the teacher's key shows what to look for, and the answer box, in a browser, grades
what a student types as the review expects.

The answer box is kept as it is and off by default (docs/architecture-tiers.md): its test runs only with
KIT_ANSWER_BOX=1 (tools/check.py --answer-box). For it, each pack is built into the page students use on screen. For every problem the page is given the stated answer, the
wrong answer its known mistake leads to, each other right way to write the answer and each answer to refuse, all from
the pack and tests/fixtures/k8/responses.tsv. A problem a reader judges gets no box. Nothing here reads the engine: the
page grades with what it was built with.

The browser gate runs two packs: GRADED, whose every problem is checked, with known mistakes, other ways to write an
answer and answers to refuse, some for their form; and RUBRIC, with a problem a reader judges beside its checked ones.
Every other reviewed pack, one test each, is the sweep (marked sweep): python3 tools/check.py --sweep runs it, and
--release does. tests/test_example_contract.py holds every reviewed pack to its review on every gate.
"""
import html
import json
import re
import sys
from pathlib import Path

import data_helpers
import pytest

import build_page
from test_example_contract import PACKS, RUBRIC_PACKS
from test_pages_in_browser import CHROME, open_page

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import get_chrome  # noqa: E402
sys.path.insert(0, str(ROOT / "tools/standard_audit"))
import examples  # noqa: E402
sys.path.pop(0)

pytestmark = [pytest.mark.browser, pytest.mark.data("standards:us-fl.best-math-2025")]
REVIEWED = sorted(set(PACKS) | RUBRIC_PACKS)
GRADED, RUBRIC = "MA.7.AR.1.1", "MA.5.NSO.1.1"


def smoke(codes):
    """The packs the browser gate runs; each other one is marked for the sweep."""
    return [code if code in (GRADED, RUBRIC) else pytest.param(code, marks=pytest.mark.sweep) for code in codes]

PROBE = """<script>
(async () => {
if (window.KitGrader && window.KitGrader.readyPromise) await window.KitGrader.readyPromise;
const typed = %s;
const results = {};
for (const [id, answers] of Object.entries(typed)) {
  const box = document.querySelector('.on-screen[data-item="' + id + '"]');
  results[id] = answers.map(text => {
    if (!box) return ['missing', ''];
    const field = box.querySelector('.typed-answer') || box.querySelector('input');
    field.value = text;
    field.dispatchEvent(new Event('input', {bubbles: true}));
    box.querySelector('.check-typed').click();
    return [box.dataset.right, box.querySelector('.said').textContent,
            box.querySelector('.hints-shown').textContent.length > 0];
  });
}
document.documentElement.dataset.probe = JSON.stringify(results);
document.documentElement.dataset.boxes = JSON.stringify(Array.from(document.querySelectorAll('.on-screen'), box => box.dataset.item));
})();
</script>"""


@pytest.mark.answer_box
@pytest.mark.parametrize("code", smoke(REVIEWED))
def test_the_page_grades_right_wrong_and_misconception_answers(tmp_path, code):
    if CHROME is None:
        pytest.fail(get_chrome.MISSING, pytrace=False)
    found = examples.reports(REVIEWED)[code]
    opened = {p["id"] for p in found["pack"]["problem"] if p.get("open")}
    typed, expected, grades = {}, {}, {}
    for problem, said in found["report"]["problems"].items():
        if problem in opened:
            continue
        right = [said["answer"], *found["responses"][problem]["also"]]
        wrong = [*said["grades"]["traps"], *found["responses"][problem]["avoid"]]
        typed[problem] = wrong + right
        expected[problem] = ["no"] * len(wrong) + ["yes"] * len(right)
        grades[problem] = [
            *said["grades"]["traps"].values(),
            *(said["grades"]["avoid"][text] for text in found["responses"][problem]["avoid"]),
            "right",
            *("right" for _ in found["responses"][problem]["also"]),
        ]
    page = build_page.build(examples.pack_path(code), students=True, on_screen=True)
    target = tmp_path / f"{code}.html"
    target.write_text(page.replace("</body>", PROBE % json.dumps(typed) + "</body>"), encoding="utf-8")
    attrs, errors, dom = open_page(target.as_uri() + "#worksheet")
    assert not errors and attrs.get("checks") == "ok", (errors, attrs)
    results = json.loads(html.unescape(re.search(r'data-probe="([^"]+)"', dom)[1]))
    for problem, rows in results.items():
        assert [row[0] for row in rows] == expected[problem], (problem, typed[problem], rows)
        for (right, said, hint), text, grade in zip(rows, typed[problem], grades[problem], strict=True):
            # Wrong values show a hint; form prompts ask for the requested form without showing a hint; right answers clear hints.
            assert said and hint == (grade == "notYet"), (problem, text, grade, said)
            if grade in examples.FORMS:
                expected_phrase = {"isolated": "alone", "equation": "equivalent equation"}.get(grade, "right value")
                assert expected_phrase in said, (problem, text, grade, said)
    assert results.keys() == typed.keys()
    # A problem a reader judges has no answer to type: the page draws it no box.
    boxes = json.loads(html.unescape(re.search(r'data-boxes="([^"]+)"', dom)[1]))
    assert not opened & set(boxes), (opened, boxes)


@pytest.mark.parametrize(
    "code",
    smoke([
        code for code in REVIEWED
        if data_helpers.has_pack("standards:us-fl.best-math-2025")
        and any(p.get("open") for p in examples.reports(REVIEWED)[code]["pack"]["problem"])
    ]),
)
def test_the_key_shows_what_to_look_for_on_each_problem_a_reader_judges(tmp_path, code):
    """A problem a reader judges has no answer to type: the teacher's key gives the criteria the review names."""
    if CHROME is None:
        pytest.fail(get_chrome.MISSING, pytrace=False)
    found = examples.reports(REVIEWED)[code]
    target = tmp_path / f"{code}.html"
    target.write_text(build_page.build(examples.pack_path(code)), encoding="utf-8")
    attrs, errors, dom = open_page(target.as_uri() + "#key")
    assert not errors and attrs.get("checks") == "ok", (errors, attrs)
    text = html.unescape(re.sub(r"<[^>]+>", " ", dom))
    text = re.sub(r"\s+", " ", text)
    opened = [p for p in found["pack"]["problem"] if p.get("open")]
    assert text.count("What to look for") >= len(opened), code
    for problem in opened:
        for line in problem["look_for"]["en"]:
            # Math, including a plain fraction such as 1/6 or 2 1/2 (STACKED in web/core.js), is typeset and {given.a} or
            # {kept.x} prints its value, so only the words around them read back as written.
            for words in re.split(r"\\\(.*?\\\)|\{[^{}]*\}|(?:\d*[√∛∜]\d+|\d*π|(?:\d+ )?\d+)/\d+", line):
                words = re.sub(r"\s+", " ", words).strip(" ,.;:")
                assert len(words) < 4 or words in text, (code, problem["id"], words)
