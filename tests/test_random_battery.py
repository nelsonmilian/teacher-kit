"""The random battery, tools/random_battery.mjs: every kind runs, counts, and says so when the engine is wrong."""
from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TOOL = ROOT / "tools" / "random_battery.mjs"
KINDS = ["numbers", "complex", "polynomials", "factoring", "letters", "functions"]
USAGE = "node tools/random_battery.mjs [KIND or all] [SEED or FIRST-LAST] [ROUNDS]"


def battery(*arguments):
    return subprocess.run(["node", str(TOOL), *arguments], cwd=ROOT, capture_output=True, text=True, timeout=300)


def engine(tmp_path, change):
    """A copy of the engine with one thing changed, for --core."""
    wrong = tmp_path / "wrong.cjs"
    wrong.write_text(
        "const K = require(" + json.dumps(str(ROOT / "web" / "core.js")) + ");\n"
        "module.exports = Object.assign({}, K, " + change + ");\n",
        encoding="utf-8",
    )
    return str(wrong)


def test_every_kind_is_one_file_and_the_list_names_them_all():
    assert sorted(path.stem for path in (ROOT / "tools" / "battery").glob("*.mjs")) == sorted(KINDS)
    done = battery("--list")
    assert done.returncode == 0, done.stderr
    lines = done.stdout.splitlines()
    assert [line.split()[0] for line in lines] == KINDS, done.stdout
    # A kind says whether it needs the library, and the ones that say no do not ask for it.
    for kind, line in zip(KINDS, lines):
        source = (ROOT / "tools" / "battery" / (kind + ".mjs")).read_text(encoding="utf-8")
        needs = "export const library = true;" in source
        assert needs == ("ctx.engine()" in source), kind
        assert needs != line.endswith("Runs without the library."), line
    assert [kind for kind, line in zip(KINDS, lines) if line.endswith("Runs without the library.")] == ["complex", "polynomials"]


def test_every_kind_runs_clean_on_the_engine():
    done = battery("all", "301", "2")
    assert done.returncode == 0, done.stdout + done.stderr
    for kind in KINDS:
        assert re.search(r"^== " + kind + ": ", done.stdout, re.M), done.stdout
        assert re.search(r"^" + kind + ": 2 rounds, 0 faults$", done.stdout, re.M), done.stdout
    assert done.stdout.splitlines()[-1] == "every kind: 0 faults", done.stdout
    assert "FAULT" not in done.stdout, done.stdout


def test_one_kind_tallies_every_seed():
    done = battery("functions", "301-302", "4")
    assert done.returncode == 0, done.stdout + done.stderr
    lines = done.stdout.splitlines()
    seeds = [line for line in lines if line.startswith("seed ")]
    assert len(seeds) == 2 and all(re.fullmatch(r"seed 30[12] rounds 4 seconds \d+\.\d faults 0", line) for line in seeds), done.stdout
    assert lines[-1] == "functions: 8 rounds, 0 faults", done.stdout
    # Every round asks for a value, a reading back and a limit, so these three are counted once a round.
    for counted in ("value: agrees", "round trip: read back", "limit: agrees"):
        assert re.search(r"^ +8 " + re.escape(counted) + "$", done.stdout, re.M), done.stdout


def test_a_seed_gives_the_same_things_every_time():
    def tally(text):
        return [line for line in text.splitlines() if not line.startswith("seed ")]

    for kind in ("functions", "polynomials"):
        first = tally(battery(kind, "7", "3").stdout)
        assert len(first) > 3 and first == tally(battery(kind, "7", "3").stdout), kind


def test_every_kind_names_its_faults_and_the_exit_code_is_1_for_an_engine_that_is_wrong(tmp_path):
    # An engine that reads no answer back as itself. --core hands the battery another copy of the engine.
    done = battery("all", "301", "3", "--core", engine(tmp_path, "{ same: () => false }"))
    assert done.returncode == 1, done.stdout + done.stderr
    for kind in KINDS:
        found = re.search(r"^" + kind + r": 3 rounds, (\d+) faults?$", done.stdout, re.M)
        assert found and int(found.group(1)) > 0, kind + "\n" + done.stdout
    assert re.search(r"^FAULT round trip \| .+ is not read back as itself$", done.stdout, re.M), done.stdout
    assert re.fullmatch(r"every kind: \d+ faults", done.stdout.splitlines()[-1]), done.stdout


def test_a_fault_says_what_was_tried_so_it_can_be_run_again_alone(tmp_path):
    # An engine that writes every answer one too large.
    done = battery("functions", "301", "3", "--core", engine(tmp_path, '{ tex: (value) => K.tex(value) + " + 1" }'))
    assert done.returncode == 1, done.stdout + done.stderr
    assert re.search(r"^FAULT value \| .+ => .+ \+ 1 at [\d.]+: library \S+, kit's writing \S+$", done.stdout, re.M), done.stdout
    assert re.search(r"^functions: 3 rounds, \d+ faults?$", done.stdout, re.M) and "3 rounds, 0 faults" not in done.stdout, done.stdout


def test_the_random_battery_refuses_arguments_it_does_not_understand():
    for arguments in (("many",), ("5-2",), ("1", "2", "3"), ("1", "0"), ("--core",), ("functions", "numbers"), ("7", "functions")):
        done = battery(*arguments)
        assert done.returncode == 2, arguments
        assert USAGE in done.stderr and "The kinds: " + ", ".join(KINDS) + "." in done.stderr, arguments
    assert battery("--help").stdout.startswith(USAGE)
