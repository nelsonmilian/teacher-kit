"""The guide to kinds of worksheet: what each is for, what research found, and what the kit makes today."""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "src"))
import lesson_plan  # noqa: E402

GUIDE = ROOT / "reference" / "worksheet-types.md"
PARTS = ("**What it is.**", "**When it fits.**", "**On the sheet.**", "**Evidence.**", "**The kit today.**")
YEAR = r"\b(?:19|20)\d{2}\b"


def text():
    return GUIDE.read_text(encoding="utf-8")


def section(heading):
    return text().split(f"\n## {heading}\n", 1)[1].split("\n## ", 1)[0]


def sheets():
    """Each kind of sheet the guide describes: its name, and what the guide says about it."""
    found = re.split(r"\n### ", "\n" + section("The sheets"))[1:]
    return {part.split("\n", 1)[0].strip(): part for part in found}


def part(sheet, name):
    """One part of a sheet's entry, such as what follows **When it fits.**, up to the next part."""
    return re.split(r"\n\*\*[A-Z][^*]*\.\*\*", sheet.split(name, 1)[1], maxsplit=1)[0]


def cited():
    """Every work the guide cites in its text, as (first author, year): `(Rohrer et al. 2020; Pashler et al. 2007, ...)`."""
    before = text().split("\n## Sources\n", 1)[0]
    found = set()
    for bracket in re.findall(r"\(([^()]*)\)", before):
        for piece in bracket.split(";"):
            work = re.match(rf"\s*([A-Z][\w'-]+)[^;]*?({YEAR})", piece)
            if work:
                found.add(work.groups())
    return found


def listed():
    """Every work in the guide's list of sources: its entry, keyed by (first author, year)."""
    entries = re.split(r"\n- ", "\n" + section("Sources"))[1:]
    return {(entry.split(",", 1)[0], re.search(rf"\(({YEAR})\)", entry).group(1)): " ".join(entry.split()) for entry in entries}


def test_the_guide_describes_every_sheet_in_the_same_parts_and_in_the_same_order():
    assert len(sheets()) >= 6
    for name, sheet in sheets().items():
        places = [sheet.find(part_name) for part_name in PARTS]
        assert -1 not in places, f"{name} lacks {PARTS[places.index(-1)]}"
        assert places == sorted(places), f"{name}: its parts are out of order"


def test_each_sheet_names_the_steps_of_a_plan_it_serves_and_only_steps_the_planner_has():
    for name, sheet in sheets().items():
        steps = re.findall(r"`([^`]+)`", part(sheet, "**When it fits.**"))
        assert steps, f"{name} names no step of a plan"
        for step in steps:
            assert step in lesson_plan.PHASES, f"{name}: {step} is not a step the planner has"


def test_every_work_the_guide_cites_is_in_its_list_of_sources_and_nothing_is_listed_unused():
    assert cited(), "the guide cites its evidence"
    assert cited() == set(listed()), (sorted(cited() - set(listed())), sorted(set(listed()) - cited()))


def test_every_source_has_a_link_a_reader_can_follow():
    for work, entry in listed().items():
        assert re.search(r"https://(doi\.org|eric\.ed\.gov|ies\.ed\.gov)/\S+", entry), work


def test_every_sheet_says_what_its_evidence_is_or_that_it_has_none():
    for name, sheet in sheets().items():
        evidence = part(sheet, "**Evidence.**")
        assert re.search(YEAR, evidence) or "cites no study" in evidence, name


def test_the_table_for_choosing_names_every_sheet_and_no_other():
    rows = [line for line in section("Which sheet fits where").splitlines() if line.startswith("|")][2:]
    chosen = [row.strip("|").split("|")[-1].strip() for row in rows]
    assert sorted(chosen) == sorted(sheets()), chosen


def test_the_guide_names_the_skill_behind_each_sheet_the_kit_makes_today():
    today = {name: part(sheet, "**The kit today.**") for name, sheet in sheets().items()}
    assert "`lesson-pack`" in today["Practice on one skill"]
    assert "`challenge-set`" in today["Challenge set"]
    for name, says in today.items():
        for skill in re.findall(r"`([a-z]+-[a-z]+)` skill", says):
            assert (ROOT / "plugins" / "teacher-kit" / "skills" / skill / "SKILL.md").is_file(), f"{name}: {skill}"
