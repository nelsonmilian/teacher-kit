"""Copy the tested scripts and the reference data into the plugin: one copy, which every skill in it reaches.

    python3 tools/sync_skills.py           copy
    python3 tools/sync_skills.py --check   change nothing; exit 1 if any copy differs from its source

The plugin is plugins/teacher-kit. Its skills/ holds each skill's SKILL.md, and beside skills/ are scripts/ and
reference/, the copies every skill uses. A SKILL.md reaches them at <skill-dir>/../.., the plugin folder, which it
calls <kit>. That holds wherever the plugin is used whole: Claude Code and Codex install the whole folder, and
claude.ai and chatgpt.com put all of it in the sandbox, where one skill ran a file that another carried (tried on
2026-12-17). Until then each skill carried copies of its own, eight of them of the checker.

NEEDS is the packaging manifest: for each skill, the scripts it runs and the reference files it reads. The plugin
carries what some skill needs and nothing else, and the tests hold each SKILL.md to its own entry. The sources stay
in src/, web/ and reference/, where the tests run them. The test suite runs --check, so a copy can never drift from
what was tested.
"""
import filecmp
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
KIT = ROOT / "plugins" / "teacher-kit"
SKILLS = KIT / "skills"

# skill: (scripts from src/, files and folders from reference/)
# "web" means the page kit in web/, which lands in scripts/web/. Its tests stay behind.
PAGE = ["pack_file.py", "pack_figures", "pack_rules.json", "shared.py", "build_page.py", "check_answers.mjs", "play_rules.json", "math_engine.mjs", "math_engine_wasm.mjs", "lookup.py", "kit_data.py", "privacy_scan.py", "web",
        "web/wasm/math_engine.wasm", "web/wasm/math_grader.wasm"]
# What checks a few items given in a chat, with no page: check_answers.mjs --items, which reads them with pack_file.py.
ITEMS = ["check_answers.mjs", "play_rules.json", "pack_rules.json", "math_engine.mjs", "math_engine_wasm.mjs", "pack_file.py", "pack_figures", "shared.py", "lookup.py", "kit_data.py", "privacy_scan.py", "web/core.js",
         "web/wasm/math_engine.wasm"]
# The standards catalogs, which lookup.py reads to check what a pack, a plan or an items file cites: every skill
# whose scripts read a citation has them.
STANDARDS = "standards"
PACK_META = ("sources.json", "schemas")
NEEDS = {
    "kit-check": (["env_check.py", "kit_data.py"], [*PACK_META]),
    "create-enrichment": (ITEMS, [STANDARDS, *PACK_META, "pack-format.md"]),
    "create-lesson": (ITEMS, [STANDARDS, *PACK_META, "pack-format.md"]),
    "spot-the-thinking": (ITEMS, [STANDARDS, *PACK_META, "topics", "NOTICE.md", "pack-format.md"]),
    # A lesson and a story declare their math in the math engine's language too, so their skills read its guide.
    "lesson-pack": (PAGE, [STANDARDS, *PACK_META, "topics", "NOTICE.md", "pack-format.md", "animation-guide.md",
                           "worksheet-types.md", "from-a-standard.md", "math-engine.md"]),
    "challenge-set": (PAGE, [STANDARDS, *PACK_META, "NOTICE.md", "pack-format.md"]),
    # The guide to the math engine's language, with what checks a pack or items written in it.
    "math-engine": (ITEMS, [STANDARDS, *PACK_META, "pack-format.md", "math-engine.md"]),
    "story-lesson": (PAGE, [STANDARDS, *PACK_META, "topics", "NOTICE.md", "pack-format.md", "math-engine.md"]),
    "learner-plan": (["learner_plan.py", "lookup.py", "kit_data.py"], [STANDARDS, *PACK_META, "topics", "graph.json", "NOTICE.md"]),
    "lesson-plan": (["lesson_plan.py", "pack_file.py", "pack_figures", "pack_rules.json", "shared.py", "privacy_scan.py", "lookup.py", "kit_data.py", "learner_plan.py", "check_answers.mjs", "play_rules.json", "math_engine.mjs", "math_engine_wasm.mjs", "web", "web/wasm/math_engine.wasm"],
                    [STANDARDS, *PACK_META, "topics", "graph.json", "best-alignment.json", "early-learning-prerequisites.json", "NOTICE.md", "from-a-standard.md",
                     "pack-format.md"]),
    "standards-map": (["shared.py", "lookup.py", "kit_data.py"], ["data.json", "DATA.md", *PACK_META, STANDARDS, "topics", "graph.json", "best-topics.json", "best-alignment.json", "early-learning-prerequisites.json", "NOTICE.md"]),
}


def script_files(name):
    """The (source, copy) pairs one entry of a skill's scripts stands for."""
    if name.startswith("web/"):
        yield ROOT / name, KIT / "scripts" / name
    elif name == "web":
        for file in sorted((ROOT / "web").rglob("*")):
            # The map's own script and styles stay in the repository (not bundled); web/wasm comes in by name.
            inside = file.relative_to(ROOT / "web").parts
            if file.is_file() and "test" not in inside and "wasm" not in inside and not file.name.startswith("map."):
                yield file, KIT / "scripts" / "web" / file.relative_to(ROOT / "web")
    else:
        source = ROOT / "src" / name
        if source.is_dir():
            for file in sorted(source.rglob("*.py")):
                if "__pycache__" not in file.parts:
                    yield file, KIT / "scripts" / file.relative_to(ROOT / "src")
        else:
            yield source, KIT / "scripts" / name


def reference_files(name):
    """The (source, copy) pairs one entry of a skill's reference stands for."""
    source = ROOT / "reference" / name
    for file in ([source] if source.is_file() else sorted(source.rglob("*"))):
        if file.is_file():
            yield file, KIT / "reference" / file.relative_to(ROOT / "reference")


def pairs():
    """Every (source file, copy) there should be, each once."""
    owners, found = {}, {}
    for source in sorted((ROOT / "components").glob("*/skills/*/SKILL.md")):
        skill = source.parent.name
        if skill in owners:
            raise ValueError(f"Skill name {skill} is shared by {owners[skill]} and {source}")
        owners[skill] = source
        found[SKILLS / skill / "SKILL.md"] = source
    for skill, (scripts, reference) in NEEDS.items():
        if skill not in owners:
            raise ValueError(f"NEEDS names {skill}, which has no SKILL.md under components/")
        for name in scripts:
            found.update((copy, source) for source, copy in script_files(name))
        for name in reference:
            if not (ROOT / "reference" / name).exists():
                raise ValueError(f"NEEDS gives {skill} reference/{name}, which does not exist")
            found.update((copy, source) for source, copy in reference_files(name))
    return [(source, copy) for copy, source in found.items()]


def strays(expected):
    """Files in the plugin's copies that have no source, and anything in a skill's folder but its SKILL.md."""
    places = [KIT / "scripts", KIT / "reference"] + [path for path in sorted(SKILLS.iterdir()) if path.is_dir()]
    for place in places:
        for file in sorted(place.rglob("*")) if place.exists() else []:
            if file.is_file() and "__pycache__" not in file.parts and file not in expected:
                yield file


def main(check):
    wanted = pairs()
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
    # Python's caches, and the folders a removed copy leaves empty, go too: the plugin is what a teacher installs.
    for cache in sorted(KIT.rglob("__pycache__"), reverse=True):
        shutil.rmtree(cache)
    for folder in sorted((path for path in KIT.rglob("*") if path.is_dir()), key=lambda path: len(path.parts), reverse=True):
        if not any(folder.iterdir()):
            folder.rmdir()
    print(f"{len(wanted)} files in place, {len(wrong)} of them changed, {len(extra)} removed")
    return 0


if __name__ == "__main__":
    sys.exit(main("--check" in sys.argv[1:]))
