"""Data profile, kit_data bootstrap CLI, absent-pack behavior, and zero-pack authoring."""
from __future__ import annotations

import hashlib
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path
from unittest import mock

import pytest

import kit_data

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
SYNTH = ROOT / "tests" / "fixtures" / "synthetic-data"
DATA_SHA = "9e0bb1f01b0ecf822c5f2456d7ccb857b459ef88"
node = pytest.mark.skipif(not shutil.which("node"), reason="node is not installed")


def _isolated_env(profile: Path) -> dict[str, str]:
    env = dict(os.environ)
    env["KIT_PROFILE"] = str(profile)
    env.pop("KIT_STANDARDS_DIR", None)
    return env


def _run_py(script: Path, *args: str, env: dict[str, str]) -> subprocess.CompletedProcess[str]:
    return subprocess.run([sys.executable, str(script), *args], capture_output=True, text=True, env=env, cwd=ROOT)


def _sha256(bytes_data: bytes) -> str:
    return hashlib.sha256(bytes_data).hexdigest()


def test_sources_manifest_schema_and_local_only_entries():
    sources = json.loads((ROOT / "reference" / "sources.json").read_text(encoding="utf-8"))
    schema = ROOT / "reference" / "schemas" / "sources.schema.json"
    assert kit_data.schema_problems(sources, schema) == []
    by_id = {p["id"]: p for p in sources["packs"]}
    assert set(by_id) == {
        "standards:us-fl.best-math-2025",
        "standards:us-fl.early-learning-math-2017",
        "alignment:us-fl.best-math-2025",
        "prerequisites:us-fl.early-learning-math-2017",
        "standards:us-ca.ccssm-2013",
        "standards:us-ma.frameworks-math-2017",
        "standards:us-tx.teks-math-2025",
        "topics:marble",
    }
    for pid in (
        "standards:us-fl.best-math-2025",
        "standards:us-fl.early-learning-math-2017",
        "alignment:us-fl.best-math-2025",
        "prerequisites:us-fl.early-learning-math-2017",
    ):
        rec = by_id[pid]
        assert rec["download_url"].startswith(f"https://raw.githubusercontent.com/nelsonmilian/teacher-kit-data/{DATA_SHA}/")
        assert rec["sha256"] and len(rec["sha256"]) == 64 and rec["size"] > 0
    for pid in (
        "standards:us-ca.ccssm-2013",
        "standards:us-ma.frameworks-math-2017",
        "standards:us-tx.teks-math-2025",
        "topics:marble",
    ):
        assert by_id[pid]["download_url"] is None
        assert by_id[pid]["status"] == "local-only"
    assert by_id["topics:marble"]["kind"] == "topics"
    assert by_id["topics:marble"]["joins"] == []


def test_kit_data_install_from_check_use_remove_and_local_defaults(tmp_path):
    profile = tmp_path / "profile"
    env = _isolated_env(profile)
    cli = SRC / "kit_data.py"

    inst = _run_py(cli, "install", "--from", str(SYNTH / "data-packs"), env=env)
    assert inst.returncode == 0, inst.stdout + inst.stderr
    assert (profile / "installed.json").is_file()

    chk = _run_py(cli, "check", env=env)
    assert chk.returncode == 0 and "standards:us-zz.sample-2026" in chk.stdout, chk.stdout + chk.stderr

    lst = _run_py(cli, "list", "--json", env=env)
    assert lst.returncode == 0, lst.stderr
    ids = {row["id"] for row in json.loads(lst.stdout)["packs"] if row["status"].startswith("installed")}
    assert {"standards:us-zz.sample-2026", "prerequisites:us-zz.sample-2026", "topics:synthetic"} <= ids

    wa_check = _run_py(cli, "check", str(SYNTH / "us-wa.local-2026.json"), env=env)
    assert wa_check.returncode == 0 and "text_on_pages=False" in wa_check.stdout and "4: 1" in wa_check.stdout
    wa_inst = _run_py(cli, "install", "--from", str(SYNTH / "us-wa.local-2026.json"), env=env)
    assert wa_inst.returncode == 0 and "text_on_pages=False" in wa_inst.stdout

    use_res = _run_py(cli, "use", "us-zz.sample-2026", env=env)
    assert use_res.returncode == 0, use_res.stderr
    assert json.loads((profile / "profile.json").read_text(encoding="utf-8"))["active_framework"] == "us-zz.sample-2026"

    links_res = _run_py(SRC / "lookup.py", "links", "ZZ.4.FRC.1", "--json", env=env)
    assert links_res.returncode == 0, links_res.stdout + links_res.stderr
    links_data = json.loads(links_res.stdout)
    assert links_data["has_links"] is True and links_data["before"][0]["code"] == "ZZ.3.NUM.1"

    topic_res = _run_py(SRC / "lookup.py", "topic", "fractions", env=env)
    assert topic_res.returncode == 0 and "Adding like fractions" in topic_res.stdout

    rm_blocked = _run_py(cli, "remove", "standards:us-zz.sample-2026", env=env)
    assert rm_blocked.returncode == 1 and "required by" in rm_blocked.stderr
    assert _run_py(cli, "remove", "prerequisites:us-zz.sample-2026", env=env).returncode == 0
    assert _run_py(cli, "remove", "standards:us-zz.sample-2026", env=env).returncode == 0
    assert "active_framework" not in json.loads((profile / "profile.json").read_text(encoding="utf-8"))


def test_kit_data_hosted_install_prints_licence_verifies_sha_and_is_idempotent(tmp_path, capsys, monkeypatch):
    profile = tmp_path / "profile"
    monkeypatch.setenv("KIT_PROFILE", str(profile))

    synth_cat_path = SYNTH / "data-packs/standards/us-zz.sample-2026/catalog.json"
    cat_bytes = synth_cat_path.read_bytes()
    cat_sha = _sha256(cat_bytes)
    fake_source = {
        "id": "standards:us-zz.sample-2026",
        "kind": "standards",
        "version": 1,
        "framework": "us-zz.sample-2026",
        "edition": "2026",
        "data_file": "catalog.json",
        "joins": [],
        "licence": {"name": "MIT (synthetic)", "url": None, "share_alike": False, "credit": None},
        "official_url": "https://example.org/sample-standards",
        "download_url": "https://example.org/catalog.json",
        "pack_url": None,
        "sha256": cat_sha,
        "pack_sha256": None,
        "size": len(cat_bytes),
        "text_on_pages": True,
        "status": "maintained",
    }

    with mock.patch.object(kit_data, "sources_by_id", return_value={"standards:us-zz.sample-2026": fake_source}):
        assert kit_data.main(["install", "standards:us-zz.sample-2026", "--offline", "--profile", str(profile)]) == 1
        assert "--offline" in capsys.readouterr().err

        with mock.patch.object(kit_data, "_download_bytes", return_value=b'{"bad": true}'):
            rc = kit_data.main(["install", "standards:us-zz.sample-2026", "--profile", str(profile)])
        assert rc == 1
        assert "SHA-256 mismatch" in capsys.readouterr().err

        with mock.patch.object(kit_data, "_download_bytes", return_value=cat_bytes) as m_fetch:
            rc = kit_data.main(["install", "standards:us-zz.sample-2026", "--profile", str(profile)])
            assert rc == 0
            captured = capsys.readouterr().out
            assert "Licence:" in captured and "Source:" in captured and "bytes" in captured
            assert m_fetch.call_count == 1
            rc2 = kit_data.main(["install", "standards:us-zz.sample-2026", "--profile", str(profile)])
            assert rc2 == 0 and "Already installed" in capsys.readouterr().out
            assert m_fetch.call_count == 1


def test_collision_with_hosted_id_and_broken_pack_isolation(tmp_path):
    profile = tmp_path / "profile"
    env = _isolated_env(profile)
    assert _run_py(SRC / "kit_data.py", "install", "--from", str(SYNTH / "data-packs/standards/us-zz.sample-2026"), env=env).returncode == 0

    bad_dir = profile / "packs" / "standards" / "broken-pack"
    bad_dir.mkdir(parents=True)
    (bad_dir / "pack.json").write_text("{not valid json", encoding="utf-8")

    # Spoof a hosted kit ID (us-fl.best-math-2025) with synthetic content (wrong SHA-256).
    spoof = json.loads((SYNTH / "data-packs/standards/us-zz.sample-2026/catalog.json").read_text(encoding="utf-8"))
    spoof["id"] = "us-fl.best-math-2025"
    spoof["name"] = "Tampered Florida"
    spoof_path = tmp_path / "us-fl.best-math-2025.json"
    spoof_path.write_text(json.dumps(spoof), encoding="utf-8")
    refuse = _run_py(SRC / "kit_data.py", "install", "--from", str(spoof_path), env=env)
    assert refuse.returncode == 1 and "refuses" in refuse.stderr.lower()

    shutil.copy2(spoof_path, profile / "packs" / "us-fl.best-math-2025.json")
    fw_res = _run_py(SRC / "lookup.py", "frameworks", env=env)
    assert fw_res.returncode == 0
    assert "us-zz.sample-2026" in fw_res.stdout
    assert "us-fl.best-math-2025" not in fw_res.stdout
    assert "broken-pack" in fw_res.stderr and "us-fl.best-math-2025.json" in fw_res.stderr


@node
def test_absent_pack_behavior_and_zero_pack_pasted_standard_build(tmp_path):
    profile = tmp_path / "empty-profile"
    env = _isolated_env(profile)

    fw = _run_py(SRC / "lookup.py", "frameworks", env=env)
    assert fw.returncode == 0 and "None installed" in fw.stdout and "Traceback" not in fw.stderr
    fw_json = _run_py(SRC / "lookup.py", "frameworks", "--json", env=env)
    assert fw_json.returncode == 0 and json.loads(fw_json.stdout)["frameworks"] == []

    for args in (("benchmark", "ratio"), ("links", "MA.6.AR.3.2"), ("topic", "fractions")):
        res = _run_py(SRC / "lookup.py", *args, env=env)
        combined = res.stdout + res.stderr
        assert res.returncode == 1 and "Traceback" not in res.stderr and "installed" in combined and "kit_data.py install" in combined

    plan_file = tmp_path / "plan-S07.json"
    assert _run_py(SRC / "learner_plan.py", "new", "S07", str(plan_file), env=env).returncode == 0
    assert _run_py(SRC / "learner_plan.py", "likes", str(plan_file), "chess", env=env).returncode == 0
    show = _run_py(SRC / "learner_plan.py", "show", str(plan_file), env=env)
    assert show.returncode == 0 and "Likes: chess" in show.stdout
    for args in (("mark", str(plan_file), "t1", "secure"), ("next", str(plan_file)), ("before", "t1")):
        res = _run_py(SRC / "learner_plan.py", *args, env=env)
        assert res.returncode == 1 and "Traceback" not in res.stderr and "not installed" in res.stdout

    mp = _run_py(SRC / "build_map.py", "--out", str(tmp_path / "map.html"), env=env)
    assert mp.returncode == 1 and "No standards packs are installed" in mp.stdout and "Traceback" not in mp.stderr

    aud = _run_py(ROOT / "tools/standard_audit/standards.py", "--summary", env=env)
    assert aud.returncode == 1 and "AUDIT NOT RUN" in aud.stderr and "Traceback" not in aud.stderr

    # check.py --release refuses immediately on an empty profile and never downloads.
    rel = _run_py(ROOT / "tools/check.py", "--release", env=env)
    assert rel.returncode == 1 and "RELEASE CHECK REFUSED" in rel.stderr and not profile.exists()

    pack = tmp_path / "pack.toml"
    pack.write_text('''format_version = 2
grade = 4
langs = ["en"]
example = false

[[standard]]
code = "4.NF.B.3.a"
from = "Washington State K-12 Learning Standards for Mathematics"
text = "Understand addition and subtraction of fractions as joining and separating parts."

[title]
en = "Adding fourths"

[[problem]]
id = "p1"
level = "practice"
form = "direct"
answer = "3/4"
check = "F(1, 4) + F(2, 4)"
[problem.text]
en = "Find 1/4 + 2/4."
[problem.hints]
en = ["Both have denominator 4.", "Add the numerators.", "What is 1 + 2 over 4?"]
[problem.work]
en = "Shade 1 fourth and 2 fourths on one bar."
[problem.solution]
en = ["1 fourth plus 2 fourths is 3 fourths: {}."]
''', encoding="utf-8")
    assert _run_py(SRC / "pack_file.py", str(pack), env=env).returncode == 0
    chk = subprocess.run(["node", str(SRC / "check_answers.mjs"), str(pack)], capture_output=True, text=True, env=env)
    assert chk.returncode == 0 and "1 of 1 answers confirmed." in chk.stdout, chk.stdout + chk.stderr
    page_out = tmp_path / "wa.html"
    bld = _run_py(SRC / "build_page.py", str(pack), "--out", str(page_out), env=env)
    assert bld.returncode == 0 and "Washington State K-12 Learning Standards" in page_out.read_text(encoding="utf-8")

    bad_pack = tmp_path / "bad.toml"
    bad_pack.write_text(pack.read_text(encoding="utf-8").replace(
        'example = false',
        'example = false\ncite = { "us-fl.best-math-2025" = ["MA.4.FR.2.2"] }',
    ), encoding="utf-8")
    bad = _run_py(SRC / "pack_file.py", str(bad_pack), env=env)
    assert bad.returncode == 1 and "not installed" in bad.stdout and "kit_data.py install" in bad.stdout


def test_build_map_with_synthetic_pack_and_no_topics_pack(tmp_path):
    profile = tmp_path / "syn-profile"
    env = _isolated_env(profile)
    assert _run_py(SRC / "kit_data.py", "install", "--from", str(SYNTH / "data-packs/standards/us-zz.sample-2026"), env=env).returncode == 0
    out = tmp_path / "syn-map.html"
    done = _run_py(SRC / "build_map.py", "--out", str(out), env=env)
    assert done.returncode == 0, done.stdout + done.stderr
    html = out.read_text(encoding="utf-8")
    assert "us-zz.sample-2026" in html and "ZZ.4.FRC.1" in html


@pytest.mark.data("standards:us-fl.early-learning-math-2017")
def test_discovery_resolve_uses_profile_catalog_path():
    audit_dir = str(ROOT / "tools" / "standard_audit")
    if audit_dir not in sys.path:
        sys.path.insert(0, audit_dir)
    import discovery

    lay = discovery.resolve("us-fl.early-learning-math-2017")
    expected = kit_data.scan_profile()["standards"]["us-fl.early-learning-math-2017"]["data_path"]
    assert lay.catalog_path == expected and lay.catalog_path.is_file()
    assert lay.standards_dir is None


def test_missing_pack_guidance_distinguishes_hosted_local_only_and_layout(tmp_path):
    empty_profile = tmp_path / "empty-profile"
    env = _isolated_env(empty_profile)
    plugin_scripts = ROOT / "plugins" / "teacher-kit" / "scripts"
    plan_file = tmp_path / "plan-S09.json"
    _run_py(SRC / "learner_plan.py", "new", "S09", str(plan_file), env=env)

    # Repo layout (src/kit_data.py): never advises scripts/kit_data.py.
    fl = _run_py(SRC / "lookup.py", "benchmark", "ratio", "--framework", "us-fl.best-math-2025", env=env)
    assert fl.returncode == 1
    assert "python3 src/kit_data.py install standards:us-fl.best-math-2025" in fl.stdout
    assert "scripts/kit_data.py" not in fl.stdout

    for local_fw in ("us-ca.ccssm-2013", "us-ma.frameworks-math-2017", "us-tx.teks-math-2025"):
        res = _run_py(SRC / "lookup.py", "benchmark", "ratio", "--framework", local_fw, env=env)
        assert res.returncode == 1, local_fw
        assert "local-only" in res.stdout and "python3 src/kit_data.py install --from PATH" in res.stdout
        assert "[[standard]]" in res.stdout
        assert f"install standards:{local_fw}" not in res.stdout
        assert "scripts/kit_data.py" not in res.stdout

    wa = _run_py(SRC / "lookup.py", "benchmark", "ratio", "--framework", "us-wa.k12-2026", env=env)
    assert wa.returncode == 1
    assert "not a hosted pack" in wa.stdout and "python3 src/kit_data.py install --from PATH" in wa.stdout
    assert "[[standard]]" in wa.stdout and "install standards:us-wa.k12-2026" not in wa.stdout
    assert "scripts/kit_data.py" not in wa.stdout

    for script, args in (
        (SRC / "lookup.py", ("frameworks",)),
        (SRC / "lookup.py", ("benchmark", "ratio")),
        (SRC / "lookup.py", ("links", "MA.6.AR.3.2")),
        (SRC / "lookup.py", ("topic", "fractions")),
        (SRC / "learner_plan.py", ("next", str(plan_file))),
        (SRC / "build_map.py", ("--out", str(tmp_path / "map.html"))),
        (ROOT / "tools/standard_audit/standards.py", ("--framework", "us-ca.ccssm-2013", "--summary")),
    ):
        res = _run_py(script, *args, env=env)
        combined = res.stdout + res.stderr
        assert "python3 src/kit_data.py" in combined, (script, args, combined)
        assert "scripts/kit_data.py" not in combined, (script, args, combined)

    # Plugin layout (scripts/kit_data.py): never advises src/kit_data.py.
    p_fl = _run_py(plugin_scripts / "lookup.py", "benchmark", "ratio", "--framework", "us-fl.best-math-2025", env=env)
    assert p_fl.returncode == 1
    assert "python3 scripts/kit_data.py install standards:us-fl.best-math-2025" in p_fl.stdout
    assert "src/kit_data.py" not in p_fl.stdout

    p_ca = _run_py(plugin_scripts / "lookup.py", "benchmark", "ratio", "--framework", "us-ca.ccssm-2013", env=env)
    assert p_ca.returncode == 1
    assert "local-only" in p_ca.stdout and "python3 scripts/kit_data.py install --from PATH" in p_ca.stdout
    assert "install standards:us-ca.ccssm-2013" not in p_ca.stdout and "src/kit_data.py" not in p_ca.stdout

    p_wa = _run_py(plugin_scripts / "lookup.py", "benchmark", "ratio", "--framework", "us-wa.k12-2026", env=env)
    assert p_wa.returncode == 1
    assert "not a hosted pack" in p_wa.stdout and "python3 scripts/kit_data.py install --from PATH" in p_wa.stdout
    assert "install standards:us-wa.k12-2026" not in p_wa.stdout and "src/kit_data.py" not in p_wa.stdout

    for script, args in (
        (plugin_scripts / "lookup.py", ("topic", "fractions")),
        (plugin_scripts / "learner_plan.py", ("next", str(plan_file))),
    ):
        res = _run_py(script, *args, env=env)
        assert res.returncode == 1
        assert "python3 scripts/kit_data.py install --from PATH" in res.stdout
        assert "src/kit_data.py" not in res.stdout

    # With one framework installed, requesting missing CA or WA hits the `if known:` branch in lookup.catalog().
    one_profile = tmp_path / "one-profile"
    one_env = _isolated_env(one_profile)
    assert _run_py(SRC / "kit_data.py", "install", "--from", str(SYNTH / "data-packs/standards/us-zz.sample-2026"), env=one_env).returncode == 0
    for fw, phrase in (("us-ca.ccssm-2013", "local-only"), ("us-wa.k12-2026", "not a hosted pack")):
        res = _run_py(SRC / "lookup.py", "benchmark", "ratio", "--framework", fw, env=one_env)
        assert res.returncode == 1
        assert "It has us-zz.sample-2026" in res.stdout
        assert phrase in res.stdout and "python3 src/kit_data.py install --from PATH" in res.stdout
        assert f"install standards:{fw}" not in res.stdout and "scripts/kit_data.py" not in res.stdout
