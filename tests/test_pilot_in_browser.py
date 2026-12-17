"""The pilot packs on a real page: the answer box, in a browser, grades what a student types as the review expects.

Each pack is built into the page students use on screen. For every problem the page is given the stated answer, the
wrong answer its known mistake leads to, each other right way to write the answer and each answer to refuse, all from
the pack and tests/fixtures/k8/responses.tsv. Nothing here reads the engine: the page grades with what it was built with.
"""
import html
import json
import re
import sys
from pathlib import Path

import pytest

import build_page
from test_example_contract import PACKS
from test_pages_in_browser import CHROME, open_page

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import get_chrome  # noqa: E402
sys.path.insert(0, str(ROOT / "tools/standard_audit"))
import examples  # noqa: E402
sys.path.pop(0)

pytestmark = [pytest.mark.browser]

PROBE = """<script>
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
</script>"""


@pytest.mark.parametrize("code", sorted(PACKS))
def test_the_page_grades_right_wrong_and_misconception_answers(tmp_path, code):
    if CHROME is None:
        pytest.fail(get_chrome.MISSING, pytrace=False)
    found = examples.reports(PACKS)[code]
    typed, expected, grades = {}, {}, {}
    for problem, said in found["report"]["problems"].items():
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
                assert ("alone" if grade == "isolated" else "right value") in said, (problem, text, grade, said)
    assert results.keys() == typed.keys()
