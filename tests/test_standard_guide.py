"""The guide from a standard to what to make: it places every picture the kit draws, names only settings a pack
has, and says where each finding comes from."""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "src"))
sys.path.insert(0, str(ROOT / "tools"))
import pack_file  # noqa: E402
import sync_skills  # noqa: E402

GUIDE = ROOT / "reference" / "from-a-standard.md"
YEAR = r"\b(?:19|20)\d{2}\b"
# Words of a pack that are not a picture or one of its settings.
PACK_WORDS = {"figure", "key_figure", "choices", "open", "check", "answer", "look_for", "label", "thing", "things", "sheet",
              "benchmarks", "standard", "activity", "material", "problem", "from", "text", "code", "practices"}


def text():
    return GUIDE.read_text(encoding="utf-8")


def section(heading):
    return text().split(f"\n## {heading}\n", 1)[1].split("\n## ", 1)[0]


def test_the_guide_places_every_picture_the_kit_draws():
    table = section("From what the child does to the tools")
    for kind in pack_file.PICTURES:
        assert f"`{kind}`" in table, f"the guide does not say what a {kind} picture is for"


def test_every_setting_the_guide_names_is_one_a_pack_has():
    known = (set(pack_file.PICTURES) | {setting for settings in pack_file.PICTURES.values() for setting in settings}
             | set(pack_file.MATERIAL) | set(pack_file.ACTIVITY) | set(pack_file.WAYS) | set(pack_file.SCENE_PARTS) | {setting for settings in pack_file.SCENE_PARTS.values() for setting in settings} | PACK_WORDS
             | set(pack_file.PROBLEM_FIELDS))
    named = set(re.findall(r"`([a-z_]+)`", section("From what the child does to the tools")))
    assert len(named) > 25 and named <= known, sorted(named - known)


def test_the_guide_says_how_to_bring_in_any_standard_and_never_to_invent_a_code():
    first = section("1. Get the standard's own words")
    assert "--grade PK" in first and "[[standard]]" in first and "never" in first.lower()
    assert "lookup.py benchmark" in first


def test_the_guide_says_what_the_kit_does_not_draw_and_what_no_program_checks():
    assert "does not draw" in section("When no tool fits")
    assert "No program" in section("Check it and hand over")


def test_every_work_the_guide_cites_is_in_its_sources_with_a_link_and_none_is_listed_unused():
    before, sources = text().split("\n## Sources\n", 1)
    entries = re.split(r"\n- ", "\n" + sources)[1:]
    listed = {(entry.split(",", 1)[0].split(" ")[0], re.search(rf"\(({YEAR})\)", entry).group(1)) for entry in entries}
    cited = set()
    for bracket in re.findall(r"\(([^()]*)\)", before):
        for piece in bracket.split(";"):
            work = re.match(rf"\s*([A-Z][\w'-]+)[^;]*?({YEAR})", piece)
            if work:
                cited.add(work.groups())
    assert cited and cited == listed, (sorted(cited - listed), sorted(listed - cited))
    for entry in entries:
        assert re.search(r"https://(doi\.org|ies\.ed\.gov|www\.cdc\.gov|flbt5\.floridaearlylearning\.com)/\S+", entry), entry[:60]


def test_the_guide_ships_with_the_skills_that_make_materials_and_plans():
    for skill in ("lesson-pack", "lesson-plan"):
        assert "from-a-standard.md" in sync_skills.NEEDS[skill][1], skill
