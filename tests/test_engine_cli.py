"""The native math engine reads the JSON src/pack_file.py writes, as the page's engine does: every version of a pack.

The path tested is the real one: pack_file.py --json writes a file, and the command line reads it. Python keeps a
version's letter and the letters of the others in that JSON, since check_answers.mjs checks every version from them.
"""
import concurrent.futures
import importlib.util
import json
import os
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = ROOT / "tests" / "fixtures" / "versions_pack.toml"
pytestmark = pytest.mark.skipif(not shutil.which("cargo"), reason="the native command line is built with cargo")


def handed(pack, version, folder):
    """What pack_file.py --json writes for one version, as a file."""
    out = subprocess.run([sys.executable, str(ROOT / "src" / "pack_file.py"), "--json", "--version", version, str(pack)],
                         capture_output=True, text=True, check=True).stdout
    path = folder / f"{pack.stem}-{version}.json"
    path.write_text(out, encoding="utf-8")
    return path, json.loads(out)


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_native_engine_reads_each_version_python_writes(engine_cli, tmp_path):
    for version, answers in (("A", ["84", "9"]), ("B", ["104", "12"])):
        path, sent = handed(FIXTURE, version, tmp_path)
        assert sent["version"] == version and sent["versions"] == ["A", "B"], "Python keeps both for check_answers.mjs"
        assert [p["answer"] for p in sent["problem"]] == answers
        valid = subprocess.run([str(engine_cli), "validate", str(path)], capture_output=True, text=True)
        assert valid.returncode == 0 and valid.stdout.startswith("ok "), valid.stdout + valid.stderr
        report = subprocess.run([str(engine_cli), "pack", str(path)], capture_output=True, text=True)
        assert report.returncode == 0, report.stdout[-1500:] + report.stderr
        assert [r["ok"] for r in json.loads(report.stdout)["results"]] == [True, True, True]


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_wrong_answer_in_one_version_alone_is_caught_by_every_checker(engine_cli, tmp_path):
    wrong = tmp_path / "versions_pack.toml"
    wrong.write_text(FIXTURE.read_text(encoding="utf-8").replace('answer = "104"', 'answer = "105"'), encoding="utf-8")
    path, _ = handed(wrong, "A", tmp_path)
    assert subprocess.run([str(engine_cli), "pack", str(path)], capture_output=True, text=True).returncode == 0
    path, _ = handed(wrong, "B", tmp_path)
    report = subprocess.run([str(engine_cli), "pack", str(path)], capture_output=True, text=True)
    assert report.returncode == 1 and "105" in report.stdout, report.stdout[-1500:] + report.stderr
    for checker in (ROOT / "src" / "check_answers.mjs", ROOT / "plugins" / "teacher-kit" / "scripts" / "check_answers.mjs"):
        done = subprocess.run(["node", str(checker), str(wrong)], capture_output=True, text=True)
        said = done.stdout + done.stderr
        assert done.returncode != 0 and "version B" in said and "105" in said, (checker, said[-1500:])
        assert subprocess.run(["node", str(checker), str(FIXTURE)], capture_output=True, text=True).returncode == 0


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_native_engine_still_refuses_a_field_it_does_not_know(engine_cli, tmp_path):
    path, sent = handed(FIXTURE, "A", tmp_path)
    for field, value in (
        ("unknown_field", ["x"]),
        ("benchmarks", ["MA.4.FR.2.2"]),
        ("practices", ["MA.K12.MTR.1.1"]),
        ("cite", {"us-fl.best-math-2025": ["MA.4.FR.2.2"]}),
        ("format_version", 2),
        ("standard", [{"from": "California", "text": "Solve."}]),
        ("citations", {"groups": []}),
        ("layout", "bogus_layout"),
        ("dsl_verified", True),
    ):
        path.write_text(json.dumps(dict(sent, **{field: value})), encoding="utf-8")
        for command in ("validate", "pack"):
            done = subprocess.run([str(engine_cli), command, str(path)], capture_output=True, text=True)
            assert done.returncode != 0 and (field in done.stdout + done.stderr or "invalid type" in done.stdout + done.stderr), (
                field, command, done.stdout + done.stderr)


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_native_engine_preserves_figure_templates_and_custom_target_dir(engine_cli, tmp_path, cli_path, monkeypatch):
    pack = tmp_path / "templated.toml"
    pack.write_text(
        'format_version = 2\nchecker = "dsl"\ngrade = 4\nlangs = ["en"]\nexample = false\n'
        '[cite]\n"us-fl.best-math-2025" = ["MA.4.GR.2.1"]\n'
        '[title]\nen = "Rectangles"\n'
        '[[problem]]\nid = "p1"\nlevel = "practice"\nform = "direct"\n'
        'given = { long = 8, wide = 7 }\n'
        'figure = { shape = [[0, 0], [8, 0], [8, 7], [0, 7]], sides = ["{given.long} cm", "{given.wide} cm", "", ""] }\n'
        'text = { en = "Find the area of the rectangle shown." }\n'
        'answer = "56"\n'
        'check = \'F(split(figure.sides[0], " ")[0]) * F(split(figure.sides[1], " ")[0])\'\n'
        'work = { en = "Multiply length and width." }\n'
        'hints = { en = ["Read length.", "Read width.", "Multiply."] }\n'
        'solution = { en = ["The area is {} sq cm."] }\n',
        encoding="utf-8",
    )
    out = subprocess.run([sys.executable, str(ROOT / "src" / "pack_file.py"), "--json", str(pack)],
                         capture_output=True, text=True, check=True).stdout
    assert "_figure_template" in json.loads(out)["problem"][0]
    path = tmp_path / "templated.json"
    path.write_text(out, encoding="utf-8")
    done = subprocess.run([str(engine_cli), "pack", str(path)], capture_output=True, text=True)
    assert done.returncode == 0, done.stdout + done.stderr
    report = json.loads(done.stdout)
    assert report["ok"] and not report["results"][0]["doubts"], report
    monkeypatch.setenv("CARGO_TARGET_DIR", str(tmp_path / "custom-target"))
    assert cli_path() == tmp_path / "custom-target" / "debug" / "math-engine"


@pytest.mark.skipif(not shutil.which("node"), reason="needs Node")
@pytest.mark.data("standards:us-fl.best-math-2025")
def test_math_engine_mjs_runs_through_a_symlinked_path_and_catches_version_b_errors(tmp_path):
    link = tmp_path / "linked-repo"
    link.symlink_to(ROOT)
    script = link / "src" / "math_engine.mjs"
    wrong = tmp_path / "wrong_versions.toml"
    wrong.write_text(FIXTURE.read_text(encoding="utf-8").replace('answer = "104"', 'answer = "105"'), encoding="utf-8")
    for pack, version, expect_ok in ((FIXTURE, "A", True), (FIXTURE, "B", True), (wrong, "B", False)):
        handed_json = subprocess.run(
            [sys.executable, str(ROOT / "src" / "pack_file.py"), "--json", "--version", version, str(pack)],
            capture_output=True, text=True, check=True,
        ).stdout
        done = subprocess.run(["node", str(script), "pack-json"], input=handed_json, capture_output=True, text=True)
        assert done.stdout.strip(), f"math_engine.mjs produced empty output through symlink {script}"
        results = json.loads(done.stdout)
        assert (done.returncode == 0) == expect_ok and all(r["ok"] for r in results) == expect_ok, (version, results)


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_native_engine_reads_a_plans_json_with_its_lines_and_catches_a_wrong_quick_check(engine_cli, tmp_path):
    plans = sorted((ROOT / "samples").glob("*/plan.toml"))
    assert len(plans) == 2
    wrong = tmp_path / "plan.toml"
    # Its pictures (a cover) sit beside it, as they do in the sample's own folder.
    if (plans[-1].parent / "assets").is_dir():
        shutil.copytree(plans[-1].parent / "assets", tmp_path / "assets")
    wrong.write_text(plans[-1].read_text(encoding="utf-8").replace('answer = "8/17"', 'answer = "8/15"'), encoding="utf-8")
    for plan, ok in [(plans[0], True), (plans[1], True), (wrong, False)]:
        out = subprocess.run([sys.executable, str(ROOT / "src" / "lesson_plan.py"), "--json", str(plan)],
                             capture_output=True, text=True, check=True).stdout
        assert "lines" in json.loads(out)
        path = tmp_path / "plan.json"
        path.write_text(out, encoding="utf-8")
        done = subprocess.run([str(engine_cli), "pack", str(path)], capture_output=True, text=True)
        assert (done.returncode == 0) == ok, (plan, done.stdout[-1500:] + done.stderr)


@pytest.mark.skipif(not shutil.which("node"), reason="needs Node")
def test_native_cli_and_wasm_grader_agree(engine_cli):
    cases = [
        ({"problem": {"answer": "2x + 2", "show_as": "math"}, "typed": "2(x+1)"}, "right"),
        ({"problem": {"answer": "2x + 2", "show_as": "math"}, "typed": "(2x^2+2x)/x"}, "notYet"),
        ({"problem": {"answer": "(x+1)^2", "show_as": "math", "response": {"kind": "factored"}}, "typed": "x^2+2x+1"}, "factored"),
        ({"problem": {"answer": "6/8", "response": {"kind": "fraction", "denominator": 8}}, "typed": "3/4"}, "denominator"),
        ({"problem": {"answer": "x", "show_as": "math", "letters": {"x": "positive"}}, "typed": "sqrt(x^2)"}, "right"),
        ({"problem": {"answer": "x", "show_as": "math"}, "typed": "sqrt(x^2)"}, "notYet"),
        ({"problem": {"answer": "4", "open": True}, "typed": "4"}, None),
    ]
    node_script = (
        "const G = require('./web/grader.js');"
        "const cases = JSON.parse(require('fs').readFileSync(0,'utf8'));"
        "console.log(JSON.stringify(cases.map(c => G.gradeTyped(c.problem, c.typed, c.options))));"
    )
    wasm_out = json.loads(
        subprocess.run(["node", "-e", node_script], input=json.dumps([c[0] for c in cases]),
                       cwd=ROOT, capture_output=True, text=True, check=True).stdout
    )
    for (req, expected), wasm_grade in zip(cases, wasm_out, strict=True):
        cli_run = subprocess.run([str(engine_cli), "grade", "-"], input=json.dumps(req),
                                 capture_output=True, text=True, check=True)
        cli_grade = json.loads(cli_run.stdout)["grade"]
        assert cli_grade == expected and wasm_grade == expected, (req, cli_grade, wasm_grade, expected)
    ep_cli = json.loads(
        subprocess.run([str(engine_cli), "endpoint", "-"], input=json.dumps({"text": "-5/4"}),
                       capture_output=True, text=True, check=True).stdout
    )
    assert ep_cli["ok"] is True and ep_cli["exact"] == "-5/4" and abs(ep_cli["value"] + 1.25) < 1e-12


def _load_repo_conftest():
    spec = importlib.util.spec_from_file_location("repo_tests_conftest", ROOT / "tests" / "conftest.py")
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_ensure_engine_cli_builds_once_concurrently_and_retries_after_failure(tmp_path):
    conftest_mod = _load_repo_conftest()
    ensure = conftest_mod._ensure_engine_cli
    target_dir = tmp_path / "target"
    session_dir = tmp_path / "session"
    counter_file = tmp_path / "build_count.txt"
    counter_file.write_text("0", encoding="utf-8")
    barrier = threading.Barrier(4)
    lock = threading.Lock()

    def build_once(tdir, binary):
        with lock:
            count = int(counter_file.read_text(encoding="utf-8")) + 1
            counter_file.write_text(str(count), encoding="utf-8")
        time.sleep(0.05)
        binary.parent.mkdir(parents=True, exist_ok=True)
        binary.write_text("#!/bin/sh\necho ok\n", encoding="utf-8")
        binary.chmod(0o755)
        assert tdir == target_dir.resolve()

    def worker(_):
        barrier.wait(timeout=5)
        return ensure(target_dir, session_dir, ROOT, build_fn=build_once)

    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        paths = list(pool.map(worker, range(4)))

    assert int(counter_file.read_text(encoding="utf-8")) == 1
    assert len(set(paths)) == 1
    assert paths[0].is_file() and os.access(paths[0], os.X_OK)
    assert paths[0].parent == session_dir

    # A failing build must raise without creating a .ready marker, allowing retry.
    fail_target = tmp_path / "fail-target"
    fail_session = tmp_path / "fail-session"
    attempts = []

    def fail_then_succeed(tdir, binary):
        attempts.append(tdir)
        if len(attempts) == 1:
            raise RuntimeError("simulated cargo failure")
        binary.parent.mkdir(parents=True, exist_ok=True)
        binary.write_text("#!/bin/sh\necho retried\n", encoding="utf-8")
        binary.chmod(0o755)

    with pytest.raises(RuntimeError, match="simulated cargo failure"):
        ensure(fail_target, fail_session, ROOT, build_fn=fail_then_succeed)
    assert not list(fail_session.glob("*.ready"))
    retried = ensure(fail_target, fail_session, ROOT, build_fn=fail_then_succeed)
    assert len(attempts) == 2
    assert retried.is_file() and len(list(fail_session.glob("*.ready"))) == 1


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_engine_cli_xdist_cold_and_warm_parallel_runs(tmp_path):
    suite = tmp_path / "suite"
    suite.mkdir()
    isolated_target = tmp_path / "isolated-target"
    shared_binary = ROOT / "rust" / "target" / "debug" / "math-engine"
    shared_mtime_before = shared_binary.stat().st_mtime_ns if shared_binary.exists() else None
    (suite / "conftest.py").write_text(
        "import importlib.util\n"
        "from pathlib import Path\n"
        f"_spec = importlib.util.spec_from_file_location('teacher_kit_conftest', Path({str(ROOT / 'tests' / 'conftest.py')!r}))\n"
        "_mod = importlib.util.module_from_spec(_spec)\n"
        "_spec.loader.exec_module(_mod)\n"
        "engine_cli = _mod.engine_cli\n",
        encoding="utf-8",
    )
    (suite / "test_worker.py").write_text(
        "import json\n"
        "import os\n"
        "import subprocess\n"
        "from pathlib import Path\n"
        "def test_endpoint(engine_cli, worker_id):\n"
        "    report_dir = Path(os.environ['REPORT_DIR'])\n"
        "    report_dir.mkdir(parents=True, exist_ok=True)\n"
        "    done = subprocess.run([str(engine_cli), 'endpoint', '-'], input=json.dumps({'text': '-5/4'}),\n"
        "                          capture_output=True, text=True, check=True)\n"
        "    payload = json.loads(done.stdout)\n"
        "    assert payload['ok'] is True and payload['exact'] == '-5/4'\n"
        "    (report_dir / f'{worker_id}.json').write_text(\n"
        "        json.dumps({'worker': worker_id, 'path': str(engine_cli)}), encoding='utf-8')\n",
        encoding="utf-8",
    )

    for phase in ("cold", "warm"):
        report_dir = tmp_path / f"reports-{phase}"
        basetemp = tmp_path / f"basetemp-{phase}"
        env = dict(os.environ, CARGO_TARGET_DIR=str(isolated_target), REPORT_DIR=str(report_dir))
        done = subprocess.run(
            [sys.executable, "-m", "pytest", "-q", "-n", "4", "--dist=each",
             f"--basetemp={basetemp}", str(suite)],
            cwd=suite, env=env, capture_output=True, text=True,
        )
        assert done.returncode == 0, f"{phase} failed:\n{done.stdout}\n{done.stderr}"
        assert (isolated_target / "debug" / "math-engine").is_file()
        reports = [json.loads(p.read_text(encoding="utf-8")) for p in sorted(report_dir.glob("*.json"))]
        assert sorted(r["worker"] for r in reports) == ["gw0", "gw1", "gw2", "gw3"]
        paths = {Path(r["path"]) for r in reports}
        assert len(paths) == 1, paths
        staged = next(iter(paths))
        assert staged.is_file() and staged.parent == basetemp.resolve()
        assert staged != isolated_target.resolve() / "debug" / "math-engine"

    if shared_mtime_before is not None:
        assert shared_binary.stat().st_mtime_ns == shared_mtime_before
