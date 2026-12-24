"""The plugin folder is what teachers install. These tests hold it to the rules of both claude.ai and Claude Code."""
import json
import re
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).parent.parent
PLUGIN = ROOT / "plugins" / "teacher-kit"
sys.path.insert(0, str(ROOT / "tools"))
from sync_skills import NEEDS  # noqa: E402  the packaging manifest: what each skill runs and reads
SKILLS = sorted(path for path in (PLUGIN / "skills").iterdir() if path.is_dir())
# claude.ai refuses a skill whose SKILL.md has any other field at the top.
ALLOWED_FIELDS = {"name", "description", "license", "compatibility", "metadata", "allowed-tools"}


def fields(skill):
    top = (skill / "SKILL.md").read_text(encoding="utf-8").split("---")[1]
    return dict(line.split(":", 1) for line in top.strip().splitlines())


# Each skill's source, grouped by what it is for (docs/skills.md): the interviews and the setup check every subject
# shares, the math workflows, and the skill that teaches the math engine's language. The plugin's skills/ is flat.
GROUPS = {
    "shared": {"create-lesson", "create-enrichment", "kit-check"},
    "math": {"challenge-set", "learner-plan", "lesson-pack", "lesson-plan", "spot-the-thinking", "standards-map", "story-lesson"},
    "math-engine": {"math-engine"},
}


def test_each_skill_has_one_source_in_its_group_and_the_plugin_copies_it():
    found = {group.parent.name: {path.parent.name for path in group.glob("*/SKILL.md")}
             for group in (ROOT / "components").glob("*/skills")}
    assert found == GROUPS
    for group, names in GROUPS.items():
        for name in names:
            source = ROOT / "components" / group / "skills" / name / "SKILL.md"
            assert source.read_bytes() == (PLUGIN / "skills" / name / "SKILL.md").read_bytes(), name


def test_the_plugin_holds_every_skill_and_nothing_else():
    assert {skill.name for skill in SKILLS} == set().union(*GROUPS.values())


def test_each_skill_is_named_after_its_folder_and_says_when_to_use_it():
    for skill in SKILLS:
        found = fields(skill)
        assert found["name"].strip() == skill.name
        assert "Use when" in found["description"] and len(found["description"]) <= 1024


def test_no_skill_uses_a_field_that_claude_ai_refuses():
    for skill in SKILLS:
        assert set(fields(skill)) <= ALLOWED_FIELDS, skill.name


def test_each_skill_folder_holds_its_skill_alone_and_says_where_the_kit_is():
    # The plugin carries one copy of the scripts and the reference data, beside skills/, and every skill reaches it.
    # claude.ai and chatgpt.com put the whole plugin in the sandbox, and Claude Code and Codex install it whole.
    for skill in SKILLS:
        assert sorted(path.name for path in skill.iterdir() if path.name != "__pycache__") == ["SKILL.md"], skill.name
        text = (skill / "SKILL.md").read_text(encoding="utf-8")
        assert "<skill-dir>" not in text, skill.name
        if "<kit>" in text:
            assert "Replace `<kit>` with the plugin folder, `../..` from this `SKILL.md`'s directory" in text, skill.name
    assert [path.relative_to(PLUGIN) for path in PLUGIN.rglob("math_engine.wasm")] == [Path("scripts/web/wasm/math_engine.wasm")]


def test_every_script_a_skill_tells_claude_to_run_is_in_the_plugin_and_in_its_entry():
    for skill in SKILLS:
        scripts, _ = NEEDS.get(skill.name, ([], []))
        for script in set(re.findall(r"scripts/(\w+\.(?:py|mjs))", (skill / "SKILL.md").read_text(encoding="utf-8"))):
            assert (PLUGIN / "scripts" / script).exists(), f"{skill.name} mentions {script}"
            assert script in scripts, f"{skill.name} runs {script}: add it to the skill's entry in tools/sync_skills.py"


def test_every_reference_file_a_skill_points_to_is_in_the_plugin_and_in_its_entry():
    for skill in SKILLS:
        _, reference = NEEDS.get(skill.name, ([], []))
        for name in set(re.findall(r"reference/([\w.-]+\.(?:md|json))", (skill / "SKILL.md").read_text(encoding="utf-8"))):
            assert (PLUGIN / "reference" / name).exists(), f"{skill.name} mentions {name}"
            assert name in reference, f"{skill.name} reads {name}: add it to the skill's entry in tools/sync_skills.py"


def test_the_plugins_copies_match_the_tested_source():
    done = subprocess.run([sys.executable, str(ROOT / "tools" / "sync_skills.py"), "--check"], capture_output=True, text=True)
    assert done.returncode == 0, f"{done.stdout}Run: python3 tools/sync_skills.py"


def test_there_is_no_bin_folder_because_claude_ai_would_refuse_the_plugin():
    assert not (PLUGIN / "bin").exists()


def test_plugin_and_marketplace_agree_on_the_name():
    plugin = json.loads((PLUGIN / ".claude-plugin" / "plugin.json").read_text(encoding="utf-8"))
    market = json.loads((ROOT / ".claude-plugin" / "marketplace.json").read_text(encoding="utf-8"))
    assert market["name"] == plugin["name"] == "teacher-kit"
    entry, = market["plugins"]
    assert entry["name"] == plugin["name"]
    assert (ROOT / entry["source"]).resolve() == PLUGIN


def test_marketplace_and_host_manifests_match_the_portable_package():
    market = json.loads((ROOT / ".agents/plugins/marketplace.json").read_text())
    entry, = market["plugins"]
    assert entry["source"]["source"] == "local"
    plugin_dir = (ROOT / entry["source"]["path"]).resolve()
    assert plugin_dir == PLUGIN
    codex = json.loads((plugin_dir / ".codex-plugin/plugin.json").read_text())
    claude = json.loads((PLUGIN / ".claude-plugin/plugin.json").read_text())
    portable = json.loads((plugin_dir / "plugin.json").read_text())
    assert portable["$schema"] == "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json"
    assert entry["name"] == portable["name"] == codex["name"] == claude["name"]
    assert portable["version"] == codex["version"] == claude["version"]
    assert portable["extensions"]["com.openai"]["interface"] == codex["interface"]
    assert (plugin_dir / codex["skills"]).resolve() == PLUGIN / "skills"


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_plugins_copy_builds_a_page(tmp_path):
    script = PLUGIN / "scripts" / "build_page.py"
    sample = ROOT / "samples" / "football-game-plan"
    out = tmp_path / "page.html"
    done = subprocess.run([sys.executable, str(script), str(sample / "pack.toml"), "--lesson", str(sample / "lesson.js"),
                           "--out", str(out)], capture_output=True, text=True)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "KitLesson" in out.read_text(encoding="utf-8")


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_plugins_copy_builds_a_story_page(tmp_path):
    script = PLUGIN / "scripts" / "build_page.py"
    sample = ROOT / "samples" / "fractions-dino-dig"
    out = tmp_path / "story.html"
    done = subprocess.run([sys.executable, str(script), str(sample / "pack.toml"), "--story", str(sample / "story.js"), "--out", str(out)],
                          capture_output=True, text=True)
    assert done.returncode == 0, done.stdout + done.stderr
    page = out.read_text(encoding="utf-8")
    assert "KitStage" in page and "window.KIT_STORY = function story(S)" in page


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_plugins_copy_checks_and_builds_a_plan(tmp_path):
    scripts = PLUGIN / "scripts"
    plan = ROOT / "samples" / "trig-first-look" / "plan.toml"
    done = subprocess.run([sys.executable, str(scripts / "lesson_plan.py"), "check", str(plan)], capture_output=True, text=True)
    assert done.returncode == 0, done.stdout + done.stderr
    out = tmp_path / "plan.html"
    done = subprocess.run([sys.executable, str(scripts / "lesson_plan.py"), "build", str(plan), "--out", str(out)], capture_output=True, text=True)
    assert done.returncode == 0, done.stdout + done.stderr
    page = out.read_text(encoding="utf-8")
    assert 'id="kit-plan"' in page and '"drawn"' in page and "MA.912.T.1.1" in page and "Skill map" in page


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_plugins_copy_tries_a_line_and_checks_a_file_as_the_math_engine_skill_says(tmp_path):
    # What the skill tells an assistant to run has to run with nothing but the plugin's folder.
    scripts = PLUGIN / "scripts"
    done = subprocess.run(["node", str(scripts / "math_engine.mjs"), "try", "given.top / 4", '{"given":{"top":3}}'], capture_output=True, text=True)
    assert done.returncode == 0 and done.stdout.strip() == "rational: 3/4   (LaTeX: \\frac{3}{4})", done.stdout + done.stderr
    refused = subprocess.run(["node", str(scripts / "math_engine.mjs"), "try", "return 4 * 6;"], capture_output=True, text=True)
    assert refused.returncode == 1 and "this reads as JavaScript" in refused.stdout, refused.stdout + refused.stderr
    pack = ROOT / "samples" / "aquarium-surface-and-volume" / "pack.toml"
    assert 'checker = "dsl"' in pack.read_text(encoding="utf-8")
    done = subprocess.run([sys.executable, str(scripts / "pack_file.py"), str(pack)], capture_output=True, text=True)
    assert done.returncode == 0, done.stdout + done.stderr
    done = subprocess.run(["node", str(scripts / "check_answers.mjs"), str(pack)], capture_output=True, text=True)
    assert done.returncode == 0 and "8 of 8 answers confirmed." in done.stdout, done.stdout + done.stderr
    explanation = subprocess.check_output(["node", str(scripts / "math_engine.mjs"), "teach", "3x+2=5"],
                                          text=True, cwd=tmp_path)
    assert "3x = 3" in explanation and "x = 1" in explanation and "3(1)+2 = 5" in explanation
    lesson = ROOT / "tests/fixtures/ma7_linear.toml"
    answers = subprocess.check_output(["node", str(scripts / "check_answers.mjs"), str(lesson)],
                                      text=True, cwd=tmp_path)
    assert "11 of 11 answers confirmed." in answers
    # The guide's own worked items, from the plugin's copy.
    guide = (PLUGIN / "reference" / "math-engine.md").read_text(encoding="utf-8")
    items = tmp_path / "items.toml"
    worked = [block.split("```")[0] for block in guide.split("```toml\n")[1:] if "[[item]]" in block.split("```")[0]]
    items.write_text(worked[0], encoding="utf-8")
    done = subprocess.run(["node", str(scripts / "check_answers.mjs"), "--items", str(items)], capture_output=True, text=True)
    assert done.returncode == 0 and "9 of 9 answers confirmed." in done.stdout, done.stdout + done.stderr


def test_every_skill_that_writes_checks_names_the_skill_that_teaches_the_math_engines_language():
    said = "Every check is written in the math engine's language"
    told = [skill.name for skill in SKILLS if said in (skill / "SKILL.md").read_text(encoding="utf-8")]
    assert len(told) == 7 and "math-engine" not in told and any(skill.name == "math-engine" for skill in SKILLS)
    for name in told:
        assert "the `math-engine` skill teaches it in full." in (PLUGIN / "skills" / name / "SKILL.md").read_text(encoding="utf-8"), name
    assert "The `math-engine` skill teaches this language in full" in (ROOT / "reference" / "pack-format.md").read_text(encoding="utf-8")


def test_the_plugin_ships_tools_and_schemas_without_data_or_map_builder():
    scripts = PLUGIN / "scripts"
    ref = PLUGIN / "reference"
    assert not (scripts / "build_map.py").exists()
    assert not (scripts / "web" / "map.js").exists()
    assert not (scripts / "web" / "map.css").exists()
    assert (ref / "data.json").is_file()
    assert (ref / "DATA.md").is_file()
    assert (ref / "sources.json").is_file()
    assert (ref / "standards" / "schema.json").is_file()
    assert (scripts / "kit_data.py").is_file()
    assert (scripts / "lookup.py").is_file()
    # Zero pre-bundled state catalogs or Marble data.
    assert list((ref / "standards").glob("us-*.json")) == []
    assert not (ref / "standards" / "index.json").exists()
    assert not (ref / "topics").exists()
    for removed in ("graph.json", "best-topics.json", "best-alignment.json", "early-learning-prerequisites.json"):
        assert not (ref / removed).exists(), removed
    # With an empty profile, lookup.py frameworks reports none installed cleanly and exits 0.
    empty = subprocess.run([sys.executable, str(scripts / "lookup.py"), "frameworks", "--profile", str(PLUGIN.parent.parent / ".nonexistent-profile")],
                           capture_output=True, text=True)
    assert empty.returncode == 0 and "None installed" in empty.stdout, empty.stdout + empty.stderr


def test_the_plugin_carries_the_mit_licence_that_the_repository_has():
    # Teachers install the plugin folder (or a zip of it), so the notice has to travel inside it.
    licence = (ROOT / "LICENSE").read_text(encoding="utf-8")
    assert licence.startswith("MIT License")
    assert (PLUGIN / "LICENSE").read_text(encoding="utf-8") == licence


def test_every_skill_declares_its_licence():
    # A host lists each skill on its own, so each SKILL.md says what licence it is under.
    for skill in SKILLS:
        assert fields(skill).get("license", "").strip().startswith("MIT"), skill.name
