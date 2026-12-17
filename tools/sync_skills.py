"""Copy the tested scripts and the reference data into each skill that uses them.

    python3 tools/sync_skills.py           copy
    python3 tools/sync_skills.py --check   change nothing; exit 1 if any copy differs from its source

Why copies: claude.ai puts one skill folder at a time into its sandbox, so a skill can only count
on files inside its own folder. The source of truth stays in src/ and reference/, where the tests
run. The test suite runs --check, so a copy can never drift from what was tested.
"""
import filecmp
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKILLS = ROOT / "plugins" / "teacher-kit" / "skills"

# skill: (scripts from src/, files and folders from reference/)
# "web" means the page kit in web/ (its tests stay behind); it lands in the skill's scripts/web/.
PAGE = ["pack_file.py", "build_page.py", "check_answers.mjs", "math_engine.mjs", "math_engine_wasm.mjs", "lookup.py", "privacy_scan.py", "web", "web/wasm/math_engine.wasm"]
# What checks a few items given in a chat, with no page: check_answers.mjs --items, which reads them with pack_file.py.
ITEMS = ["check_answers.mjs", "math_engine.mjs", "math_engine_wasm.mjs", "pack_file.py", "lookup.py", "privacy_scan.py", "web/core.js", "web/sval.min.js", "web/sval.LICENSE", "web/wasm/math_engine.wasm"]
NEEDS = {
    "kit-check": (["env_check.py"], []),
    "create-enrichment": (ITEMS, ["pack-format.md"]),
    "create-lesson": (ITEMS, ["pack-format.md"]),
    "spot-the-thinking": (ITEMS, ["topics", "best-math.json", "best-access.json", "early-learning-math.json", "NOTICE.md", "pack-format.md"]),
    # A lesson and a story declare their math in the Rust engine's language too, so their skills carry its guide.
    "lesson-pack": (PAGE, ["topics", "best-math.json", "best-access.json", "early-learning-math.json", "NOTICE.md", "pack-format.md", "animation-guide.md",
                           "worksheet-types.md", "from-a-standard.md", "math-engine.md"]),
    "challenge-set": (PAGE, ["best-math.json", "best-access.json", "early-learning-math.json", "NOTICE.md", "pack-format.md"]),
    # The guide to the Rust engine's language, with what checks a pack or items written in it.
    "rust-checks": (ITEMS, ["pack-format.md", "math-engine.md"]),
    "story-lesson": (PAGE, ["topics", "best-math.json", "best-access.json", "early-learning-math.json", "NOTICE.md", "pack-format.md", "math-engine.md"]),
    "learner-plan": (["learner_plan.py", "lookup.py"], ["topics", "graph.json", "best-math.json", "best-access.json", "early-learning-math.json", "NOTICE.md"]),
    "lesson-plan": (["lesson_plan.py", "pack_file.py", "privacy_scan.py", "lookup.py", "learner_plan.py", "check_answers.mjs", "math_engine.mjs", "math_engine_wasm.mjs", "web", "web/wasm/math_engine.wasm"],
                    ["topics", "graph.json", "best-math.json", "best-access.json", "early-learning-math.json", "best-alignment.json", "NOTICE.md", "from-a-standard.md",
                     "pack-format.md"]),
    "standards-map": (["build_map.py", "lookup.py", "web/map.js", "web/map.css"], ["topics", "best-math.json", "best-access.json", "best-topics.json", "best-alignment.json", "NOTICE.md"]),
}


def pairs():
    """Every (source file, copy) there should be."""
    owners = {"kit-check": SKILLS / "kit-check"}
    for source in sorted((ROOT / "components").glob("*/skills/*/SKILL.md")):
        skill = source.parent.name
        if skill in owners:
            raise ValueError(f"Skill name {skill} is shared by {owners[skill]} and {source}")
        owners[skill] = source
        yield source, SKILLS / skill / "SKILL.md"
    for skill, (scripts, reference) in NEEDS.items():
        for name in scripts:
            if name.startswith("web/"):
                yield ROOT / name, SKILLS / skill / "scripts" / name
            elif name == "web":
                for file in sorted((ROOT / "web").rglob("*")):
                    # The map's own script and styles go only to the standards-map skill. The algebra library
                    # (web/vendor, loaded by algebra.mjs) is a second opinion for tests only and never ships.
                    inside = file.relative_to(ROOT / "web").parts
                    if file.is_file() and "test" not in inside and "vendor" not in inside and "wasm" not in inside and file.name != "algebra.mjs" and not file.name.startswith("map."):
                        yield file, SKILLS / skill / "scripts" / "web" / file.relative_to(ROOT / "web")
            else:
                yield ROOT / "src" / name, SKILLS / skill / "scripts" / name
        for name in reference:
            source = ROOT / "reference" / name
            if not source.exists():
                continue
            for file in ([source] if source.is_file() else sorted(source.rglob("*"))):
                if file.is_file():
                    yield file, SKILLS / skill / "reference" / file.relative_to(ROOT / "reference")


def strays(expected):
    """Files in a skill's scripts or reference folder that have no source."""
    for skill in NEEDS:
        for folder in ("scripts", "reference"):
            for file in sorted((SKILLS / skill / folder).rglob("*")) if (SKILLS / skill / folder).exists() else []:
                if file.is_file() and "__pycache__" not in file.parts and file not in expected:
                    yield file


def main(check):
    wanted = list(pairs())
    wrong = [copy for source, copy in wanted if not (copy.exists() and filecmp.cmp(source, copy, shallow=False))]
    extra = list(strays({copy for _, copy in wanted}))
    if check:
        for file in wrong:
            print(f"differs from its source or is missing: {file.relative_to(ROOT)}")
        for file in extra:
            print(f"has no source: {file.relative_to(ROOT)}")
        return 1 if wrong or extra else 0
    for source, copy in wanted:
        copy.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, copy)
    for file in extra:
        file.unlink()
    print(f"{len(wanted)} files in place, {len(wrong)} of them changed, {len(extra)} removed")
    return 0


if __name__ == "__main__":
    sys.exit(main("--check" in sys.argv[1:]))
