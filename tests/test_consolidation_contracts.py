"""Independent regression controls for Teacher Kit validation consolidation.

Tests fixed, independent expectations (never imported from shared rule files,
except the explicit Phase 3 vocabulary equality check) across Python authoring
(`pack_file.check`), Rust CLI (`math-engine validate`), and shipped WASM
(`math_engine_wasm.mjs` -> `checkPackJson`), separating parse/schema/answer phases.
"""
from __future__ import annotations

import ast
import copy
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tomllib
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src"
if str(SRC) not in sys.path:
    sys.path.insert(0, str(SRC))

import pack_file  # noqa: E402

BOOK_SAMPLE = ROOT / "samples" / "princess-drawing-book" / "pack.toml"
BOOK_DIR = BOOK_SAMPLE.parent
PLAN_SAMPLE = ROOT / "samples" / "aquarium-surface-and-volume" / "plan.toml"
HAS_CARGO = bool(shutil.which("cargo"))


def _load_toml(path: Path) -> dict: return tomllib.loads(path.read_text(encoding="utf-8"))
def _book_pair() -> tuple[dict, dict]: return _load_toml(BOOK_SAMPLE), pack_file.for_engine(pack_file.load(BOOK_SAMPLE))
def _prob_by_id(pack_obj: dict, pid: str) -> dict: return next(p for p in pack_obj["problem"] if p["id"] == pid)
def _mini_pack(problems: list[dict], **extra) -> dict: return {"checker": "dsl", "langs": ["en"], "problem": problems, **extra}
def _p(pid: str, text: str, **kw) -> dict: return {"id": pid, "text": {"en": text}, **kw}
def _mini_ws(problem: dict, *, grade: int = 2, cite: str = "MA.2.NSO.2.1", example: dict | bool = False) -> dict:
    return {"format_version": 2, "checker": "dsl", "grade": grade, "langs": ["en"],
            "standard": [{"code": cite, "from": "Synthetic Contract Fixture", "text": "Contract fixture standard."}],
            "title": {"en": "Contract Fixture"},
            "example": example, "problem": [problem]}


def _garden_raw() -> dict:
    return _mini_ws(_p("garden", "A garden is {given.long} m long and {given.wide} m wide.", level="practice", form="direct",
                       given={"long": 8, "wide": 5}, work={"en": "Label each part."}, hints={"en": ["A.", "B.", "C."]},
                       solution={"en": ["The fence is {answer.a} m.", "The area is {answer.b} square metres."]},
                       part=[
                           {"answer": "26", "check": "2 * (given.long + given.wide)", "trap": "given.long + given.wide", "text": {"en": "How long is its fence?"}},
                           {"answer": "40", "check": "given.long * given.wide", "text": {"en": "What is its area?"}},
                           {"open": True, "text": {"en": "Which is more? Explain."}, "look_for": {"en": ["Says they measure different things."]}},
                       ]), grade=4, cite="MA.4.GR.2.1")


def _splice_answers_per_page(base_json_obj: dict, raw_token: str | None) -> str:
    """Splice exact raw JSON token for layout.answers_per_page (keeps tokens like `6.0`)."""
    obj = copy.deepcopy(base_json_obj)
    layout = obj.setdefault("layout", {})
    if raw_token is None:
        layout.pop("answers_per_page", None)
        return json.dumps(obj, ensure_ascii=False)
    sentinel = "__RAW_ANSWERS_PER_PAGE_TOKEN__"
    layout["answers_per_page"] = sentinel
    replaced = json.dumps(obj, ensure_ascii=False).replace(f'"{sentinel}"', raw_token, 1)
    assert sentinel not in replaced
    return replaced


def _run_node(script: str, payload: object = None, root: Path = ROOT, *, esm: bool = True) -> str:
    cmd = ["node", "--input-type=module", "-e", script] if esm else ["node", "-e", script]
    inp = None if payload is None else json.dumps(payload)
    return subprocess.run(cmd, input=inp, cwd=str(root), capture_output=True, text=True, check=True).stdout


def _run_cli_validate(engine_cli: Path, raw_json: str, tmp_path: Path, tag: str) -> dict:
    path = tmp_path / f"{tag}.json"
    path.write_text(raw_json, encoding="utf-8")
    proc = subprocess.run([str(engine_cli), "validate", str(path)], capture_output=True, text=True)
    combined = (proc.stdout + "\n" + proc.stderr).strip()
    phase = "ok" if proc.returncode == 0 else ("parse" if any(k in combined.lower() for k in ("cannot read", "invalid type", "invalid value", "unknown field")) else "schema")
    return {"ok": proc.returncode == 0, "phase": phase, "output": combined}


def _run_cli_pack(engine_cli: Path, raw_json: str, tmp_path: Path, tag: str) -> dict:
    path = tmp_path / f"{tag}.json"
    path.write_text(raw_json, encoding="utf-8")
    proc = subprocess.run([str(engine_cli), "pack", str(path)], capture_output=True, text=True)
    stdout = proc.stdout.strip()
    report = json.loads(stdout) if stdout.startswith("{") else {"ok": False, "schema_errors": [stdout or proc.stderr.strip()], "results": []}
    return {"returncode": proc.returncode, "stderr": proc.stderr.strip(), **report}


_WASM_BATCH_JS = (
    'import {readFileSync} from "node:fs"; import {loadMathEngineWasm} from "./src/math_engine.mjs";\n'
    'const wasm = await loadMathEngineWasm(); const out = {};\n'
    'for (const [name, raw] of JSON.parse(readFileSync(0, "utf8"))) {\n'
    '  try {\n'
    '    const r = wasm.checkPackJson(raw), se = r.schema_errors || [];\n'
    '    const bad = (r.results || []).filter((x) => !x.ok || (x.doubts || []).length);\n'
    '    const phase = se.length ? (se.some((e) => /invalid type|invalid value|cannot read|unknown field|expected u8|parse/i.test(e)) ? "parse" : "schema") : (!r.ok || bad.length ? "answer" : "ok");\n'
    '    const results = (r.results || []).map((x) => ({id: x.id, ok: !!x.ok, computed: x.computed ?? null, errors: x.errors || [], doubts: x.doubts || [], ...(x.derivation ? {derivation: x.derivation} : {}), ...(x.lesson ? {lesson: x.lesson} : {})}));\n'
    '    out[name] = {ok: !!r.ok && !se.length && !bad.length, report_ok: !!r.ok, phase, schema_errors: se, failed_items: bad.map((x) => ({id: x.id, notes: x.notes, doubts: x.doubts})), results};\n'
    '  } catch (e) { out[name] = {ok: false, report_ok: false, phase: "parse", schema_errors: [String(e?.message || e)], failed_items: [], results: []}; }\n'
    '}\nprocess.stdout.write(JSON.stringify(out));'
)


def _run_wasm_batch(cases: list[tuple[str, str]], root: Path = ROOT) -> dict[str, dict]:
    return json.loads(_run_node(_WASM_BATCH_JS, cases, root))


def _check_words(label: str, text: str, words: tuple[str, ...], any_words: tuple[str, ...]) -> None:
    low = text.lower()
    assert all(w in low for w in words), f"{label}: {text}"
    assert not any_words or any(w in low for w in any_words), f"{label}: {text}"


def _assert_all_paths(engine_cli: Path, tmp_path: Path, prefix: str, cases: list[dict]) -> None:
    """Verify each case independently through Python, Rust CLI validate, and WASM checkPackJson."""
    wasm_inputs = []
    for c in cases:
        name, ok, phase = c["name"], c["expect_ok"], c.get("expect_phase", "ok" if c["expect_ok"] else "schema")
        words, any_words = c.get("expect_words", ()), c.get("expect_any_words", ())
        if "raw" in c:
            if ok:
                pack_file.check(copy.deepcopy(c["raw"]), c.get("name_tag", "pack.toml"), base_dir=c.get("base_dir"))
            else:
                with pytest.raises(pack_file.PackError) as exc:
                    pack_file.check(copy.deepcopy(c["raw"]), c.get("name_tag", "pack.toml"), base_dir=c.get("base_dir"))
                _check_words(f"PY {name}", str(exc.value), words, any_words)
        raw_json = c["engine_json"] if isinstance(c["engine_json"], str) else json.dumps(c["engine_json"], ensure_ascii=False)
        cli = _run_cli_validate(engine_cli, raw_json, tmp_path, f"{prefix}_{name}")
        assert cli["ok"] is ok and cli["phase"] == phase, f"CLI {name}: {cli}"
        if not ok and phase != "parse": _check_words(f"CLI {name}", cli["output"], words, any_words)
        wasm_inputs.append((name, raw_json))
    wasm_out = _run_wasm_batch(wasm_inputs)
    for c in cases:
        name, ok, phase = c["name"], c["expect_ok"], c.get("expect_phase", "ok" if c["expect_ok"] else "schema")
        got = wasm_out[name]
        assert got["ok"] is ok and got["phase"] == phase, f"WASM {name}: {got}"
        if not ok and phase != "parse": _check_words(f"WASM {name}", " ".join(got["schema_errors"]), c.get("expect_words", ()), c.get("expect_any_words", ()))


_RENDER_BOOK_JS = (
    'import {readFileSync} from "node:fs"; import {createRequire} from "node:module"; import vm from "node:vm";\n'
    'const require = createRequire(import.meta.url); const {pack, customLayoutJs} = JSON.parse(readFileSync(0, "utf8"));\n'
    'for (const [k, f] of [["KitCore","core"],["KitThemes","themes"],["KitFigures","figures"]]) globalThis[k] = require(`./web/${f}.js`);\n'
    'let fn = null; if (customLayoutJs) { const c = vm.createContext({}); vm.runInContext("globalThis.__l=" + customLayoutJs, c); fn = c.__l; }\n'
    'process.stdout.write(require("./web/pages.js").worksheet(pack, "en", null, fn ? {layout: fn} : undefined));'
)


def _answer_page_groups(pack_obj: dict, custom_layout_js: str | None = None, root: Path = ROOT) -> list[dict]:
    html = _run_node(_RENDER_BOOK_JS, {"pack": pack_obj, "customLayoutJs": custom_layout_js}, root)
    out = []
    for body in re.findall(r'<section class="page answers">(.*?)</section>', html, flags=re.S):
        m = re.search(r'--ans-cols:\s*(\d+);\s*--ans-rows:\s*(\d+)', body)
        assert m, f"missing --ans-cols/--ans-rows in {body[:200]}"
        out.append({"cols": int(m.group(1)), "rows": int(m.group(2)), "count": len(re.findall(r'<li><span class="num">', body))})
    return out


# ---------------------------------------------------------------------------
# Probe 1 & Phase 1: Book layout.answers_per_page independent contracts
# ---------------------------------------------------------------------------

LAYOUT_CASES = [
    ("omit", "__OMIT__", None, True, "ok"), ("int_4", 4, "4", True, "ok"),
    ("int_6", 6, "6", True, "ok"), ("int_9", 9, "9", True, "ok"),
    ("int_5", 5, "5", False, "schema"), ("int_0", 0, "0", False, "schema"),
    ("int_256", 256, "256", False, "parse"), ("bool_true", True, "true", False, "parse"),
    ("float_6_0", 6.0, "6.0", False, "parse"), ("str_6", "6", '"6"', False, "parse"),
]


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_probe1_answers_per_page_ten_cases_across_python_cli_and_wasm(engine_cli, tmp_path):
    raw_toml, base_engine = _book_pair()
    cases = []
    for name, py_val, raw_tok, ok, phase in LAYOUT_CASES:
        mut = copy.deepcopy(raw_toml)
        mut.setdefault("layout", {}).pop("answers_per_page", None) if py_val == "__OMIT__" else mut.setdefault("layout", {}).__setitem__("answers_per_page", py_val)
        if ok:
            checked = pack_file.check(copy.deepcopy(mut), "princess-drawing-book", base_dir=BOOK_DIR)
            assert ("answers_per_page" not in (checked.get("layout") or {})) if py_val == "__OMIT__" else (checked["layout"]["answers_per_page"] == py_val)
        cases.append({"name": name, "raw": mut, "name_tag": "princess-drawing-book", "base_dir": BOOK_DIR,
                      "engine_json": _splice_answers_per_page(base_engine, raw_tok),
                      "expect_ok": ok, "expect_phase": phase, "expect_words": () if ok else ("answers_per_page",)})
    _assert_all_paths(engine_cli, tmp_path, "layout", cases)


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_answers_per_page_rejected_on_non_book_across_all_paths(engine_cli, tmp_path):
    sample = ROOT / "tests" / "fixtures" / "versions_pack.toml"
    raw_toml, engine_json = _load_toml(sample), pack_file.for_engine(pack_file.load(sample))
    raw_toml["layout"] = engine_json["layout"] = {"answers_per_page": 6}
    _assert_all_paths(engine_cli, tmp_path, "nonbook", [{
        "name": "answers_per_page", "raw": raw_toml, "name_tag": sample.name, "base_dir": sample.parent,
        "engine_json": engine_json, "expect_ok": False, "expect_words": ("[layout].answers_per_page", "book"),
    }])


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_book_pagination_orientation_defaults_valid_layouts_and_custom_overrides():
    loaded = pack_file.load(BOOK_SAMPLE)
    total = len(loaded["problem"])
    assert total > 9

    for orientation, explicit, per, cols, rows in (("portrait", None, 9, 3, 3), ("landscape", None, 6, 3, 2), ("portrait", 4, 4, 2, 2), ("portrait", 6, 6, 2, 3), ("portrait", 9, 9, 3, 3)):
        pack = copy.deepcopy(loaded)
        pack.setdefault("layout", {})["orientation"] = orientation
        pack["layout"].pop("answers_per_page", None) if explicit is None else pack["layout"].__setitem__("answers_per_page", explicit)
        groups = _answer_page_groups(pack)
        assert len(groups) == math.ceil(total / per) and sum(g["count"] for g in groups) == total
        assert all(g["cols"] == cols and g["rows"] == rows for g in groups) and all(g["count"] == per for g in groups[:-1])

    pack = copy.deepcopy(loaded)
    pack["layout"].update({"orientation": "portrait", "answers_per_page": 6})
    for cb, expect_per in ((4, 4), (5, 6)):
        groups = _answer_page_groups(pack, f"function(m, kit) {{ return kit.answers({cb}); }}")
        assert len(groups) == math.ceil(total / expect_per) and groups[0]["count"] == expect_per


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_invalid_answers_per_page_caught_with_unselected_pack_version():
    raw_toml = _load_toml(BOOK_SAMPLE)
    _prob_by_id(raw_toml, "dice")["version"] = [{"figure": {"dice": [6, 1]}, "answer": "7"}]
    ok = pack_file.check(copy.deepcopy(raw_toml), "princess-drawing-book", base_dir=BOOK_DIR, version="A")
    assert ok["version"] == "A" and ok["versions"] == ["A", "B"]

    for target, pattern in (("top", r"\[layout\].*answers_per_page"), ("ver", r"version B.*answers_per_page")):
        mut = copy.deepcopy(raw_toml)
        (mut["layout"] if target == "top" else _prob_by_id(mut, "dice")["version"][0])["answers_per_page"] = 5
        with pytest.raises(pack_file.PackError, match=pattern):
            pack_file.check(mut, "princess-drawing-book", base_dir=BOOK_DIR, version="A")


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_installed_plugin_reads_pack_rules_without_repo_access(tmp_path):
    isolated, scripts, book_copy = tmp_path / "standalone-plugin", tmp_path / "standalone-plugin" / "scripts", tmp_path / "book_copy"
    shutil.copytree(ROOT / "plugins" / "teacher-kit", isolated)
    shutil.copytree(BOOK_DIR, book_copy)
    schema = json.loads(subprocess.run([sys.executable, str(scripts / "pack_file.py"), "--schema"], cwd=str(tmp_path), capture_output=True, text=True, check=True).stdout)
    assert schema["layout"]["answers_per_page"] == [4, 6, 9]
    assert _run_node("process.stdout.write(String(typeof require('./scripts/web/pages.js').worksheet));", root=isolated, esm=False) == "function"
    out_plugin, out_source = tmp_path / "plugin_book.html", tmp_path / "source_book.html"
    subprocess.run([sys.executable, str(scripts / "build_page.py"), str(book_copy / "pack.toml"), "--out", str(out_plugin)], cwd=str(tmp_path), capture_output=True, text=True, check=True)
    subprocess.run([sys.executable, str(ROOT / "src" / "build_page.py"), str(book_copy / "pack.toml"), "--out", str(out_source)], cwd=str(ROOT), capture_output=True, text=True, check=True)
    assert out_plugin.read_bytes() == out_source.read_bytes()


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_mutating_pack_rules_propagates_to_python_js_and_rust(tmp_path):
    iso_src, iso_web = tmp_path / "src", tmp_path / "web"
    iso_src.mkdir(); iso_web.mkdir()
    for name in ("pack_file.py", "shared.py", "lookup.py", "kit_data.py", "privacy_scan.py"):
        shutil.copy2(ROOT / "src" / name, iso_src / name)
    shutil.copytree(ROOT / "src" / "pack_figures", iso_src / "pack_figures")
    for name in ("core.js", "themes.js", "figures.js", "pages.js", "view.js"):
        shutil.copy2(ROOT / "web" / name, iso_web / name)
    shutil.copytree(ROOT / "reference", tmp_path / "reference")

    mutated = json.loads((ROOT / "src" / "pack_rules.json").read_text(encoding="utf-8"))
    mutated["layout"]["answers_per_page"] = [4, 8]
    mutated["figures"]["dice"]["max"] = 8
    (iso_src / "pack_rules.json").write_text(json.dumps(mutated, indent=2) + "\n", encoding="utf-8")

    py_script = (
        f"import copy, sys, tomllib; from pathlib import Path; sys.path.insert(0, {str(iso_src)!r}); import pack_file\n"
        f"assert pack_file.schema()['layout']['answers_per_page'] == [4, 8]\n"
        f"raw = tomllib.loads(Path({str(BOOK_SAMPLE)!r}).read_text())\n"
        f"ok8 = copy.deepcopy(raw); ok8['layout']['answers_per_page'] = 8\n"
        f"assert pack_file.check(ok8, 'book', base_dir=Path({str(BOOK_DIR)!r}))['layout']['answers_per_page'] == 8\n"
        f"for bad in (6, 9):\n"
        f"  m = copy.deepcopy(raw); m['layout']['answers_per_page'] = bad\n"
        f"  try: pack_file.check(m, 'book', base_dir=Path({str(BOOK_DIR)!r}))\n"
        f"  except pack_file.PackError as e: assert 'answers_per_page' in str(e) and '4, 8' in str(e), e\n"
        f"  else: raise AssertionError(bad)\n"
        f"pack_file.check_figure({{'dice': [1, 8]}}, 'Problem p1', ['en'])\n"
        f"try: pack_file.check_figure({{'dice': [1, 9]}}, 'Problem p1', ['en'])\n"
        f"except pack_file.PackError as e: assert '1 to 8' in str(e), e\n"
        f"else: raise AssertionError('expected dice 9 rejection')\nprint('PY_OK')"
    )
    py_res = subprocess.run([sys.executable, "-c", py_script], capture_output=True, text=True)
    assert py_res.returncode == 0 and "PY_OK" in py_res.stdout, py_res.stdout + py_res.stderr

    loaded = pack_file.load(BOOK_SAMPLE)
    total = len(loaded["problem"])
    for per, cb, expect_per in ((8, None, 8), (6, None, 9), (8, 8, 8), (8, 6, 8)):
        p = copy.deepcopy(loaded)
        p["layout"].update({"orientation": "portrait", "answers_per_page": per})
        groups = _answer_page_groups(p, f"function(m, kit) {{ return kit.answers({cb}); }}" if cb else None, root=tmp_path)
        assert len(groups) == math.ceil(total / expect_per) and groups[0]["count"] == expect_per

    if HAS_CARGO:
        iso_rust, iso_crates = tmp_path / "rust", tmp_path / "rust" / "crates"
        iso_crates.mkdir(parents=True)
        shutil.copy2(ROOT / "rust" / "Cargo.lock", iso_rust / "Cargo.lock")
        shutil.copytree(ROOT / "rust" / "crates" / "math-engine-schema", iso_crates / "math-engine-schema")
        for sibling in ("math-engine-core", "math-engine-dsl"):
            (iso_crates / sibling).symlink_to(ROOT / "rust" / "crates" / sibling)
        iso_manifest = iso_rust / "Cargo.toml"
        iso_manifest.write_text(re.sub(
            r'members\s*=\s*\[[^\]]*\]', 'members = ["crates/math-engine-core", "crates/math-engine-dsl", "crates/math-engine-schema"]',
            (ROOT / "rust" / "Cargo.toml").read_text(encoding="utf-8"), flags=re.S), encoding="utf-8")
        (iso_crates / "math-engine-schema" / "tests" / "mutated_rules_probe.rs").write_text(
            'use math_engine_schema::{validate_pack_schema, Pack}; use serde_json::json;\n'
            '#[test] fn mutated_answers_per_page_rules_take_effect() {\n'
            '  let make = |n: u8| -> Pack { serde_json::from_value(json!({"checker":"dsl","sheet":"book","langs":["en"],"layout":{"answers_per_page":n},"problem":[]})).unwrap() };\n'
            '  assert!(validate_pack_schema(&make(4)).is_empty() && validate_pack_schema(&make(8)).is_empty());\n'
            '  for n in [6, 9] { let e = validate_pack_schema(&make(n)); assert!(e.iter().any(|s| s.contains("answers_per_page") && s.contains("4 or 8")), "{e:?}"); }\n'
            '  let md = |f| -> Pack { serde_json::from_value(json!({"checker":"dsl","langs":["en"],"problem":[{"id":"d1","open":true,"text":{"en":"Look"},"figure":{"dice":f}}]})).unwrap() };\n'
            '  assert!(validate_pack_schema(&md(json!([1,8]))).is_empty());\n'
            '  let e = validate_pack_schema(&md(json!([1,9]))); assert!(e.iter().any(|s| s.contains("figure.dice") && s.contains("1 to 8")), "{e:?}"); }\n',
            encoding="utf-8")
        cargo_res = subprocess.run(
            ["cargo", "test", "--offline", "-q", "--manifest-path", str(iso_manifest), "-p", "math-engine-schema", "--test", "mutated_rules_probe"],
            capture_output=True, text=True, env=dict(os.environ, CARGO_INCREMENTAL="0", CARGO_TARGET_DIR=str(tmp_path / "cargo_target")))
        assert cargo_res.returncode == 0, cargo_res.stdout + cargo_res.stderr


# ---------------------------------------------------------------------------
# Probe 2 & New Probes A, B, C
# ---------------------------------------------------------------------------

@pytest.mark.data("standards:us-fl.best-math-2025")
def test_probe2_same_sum_dice_across_python_cli_and_wasm(engine_cli, tmp_path):
    raw_toml, base_engine = _book_pair()
    cases = []
    for name, faces, ok in (("valid_3_4", [3, 4], True), ("valid_6_1", [6, 1], True),
                            ("invalid_0_7", [0, 7], False), ("invalid_seven_ones", [1] * 7, False)):
        assert sum(faces) == 7
        r, e = copy.deepcopy(raw_toml), copy.deepcopy(base_engine)
        _prob_by_id(r, "dice")["figure"] = {"dice": faces}
        p_json = _prob_by_id(e, "dice")
        p_json["figure"] = {"dice": faces}
        p_json.pop("_figure_template", None)
        cases.append({"name": name, "raw": r, "name_tag": "princess-drawing-book", "base_dir": BOOK_DIR,
                      "engine_json": e, "expect_ok": ok, "expect_words": () if ok else ("dice",)})
    _assert_all_paths(engine_cli, tmp_path, "dice", cases)


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_probe_a_key_figure_placeholders_and_positive_controls(engine_cli, tmp_path):
    raw_book, eng_book = _book_pair()
    cases = []
    for name, val, ok, any_words in (
        ("slot", "{}", False, ("dice",)), ("qmark", "?", False, ("dice",)),
        ("kept_fake", "{kept.fake}", False, ("kept.fake", "key_figure", "dice")),
        ("answer_b", "{answer.b}", False, ("answer.b", "key_figure", "dice")),
        ("die_7", 7, False, ("dice",)), ("die_6", 6, True, ()),
    ):
        r, e = copy.deepcopy(raw_book), copy.deepcopy(eng_book)
        _prob_by_id(r, "dice")["key_figure"] = _prob_by_id(e, "dice")["key_figure"] = {"dice": val}
        cases.append({"name": name, "raw": r, "name_tag": "princess-drawing-book", "base_dir": BOOK_DIR,
                      "engine_json": e, "expect_ok": ok, "expect_any_words": any_words})

    die_ok = _mini_ws(_p("d6", "Find the total of the dice.", level="practice", form="direct",
                         answer="6", check="sum(figure.dice)", figure={"dice": [2, 4]}, key_figure={"dice": "{}"},
                         work={"en": "Add."}, hints={"en": ["First.", "Second.", "Add."]}, solution={"en": ["2 + 4 = {}."]}))
    kept_ok = _mini_ws(_p("tbl", "Double {given.a} in the table.", level="practice", form="direct",
                          given={"a": 3}, answer="6", check='let d = given.a * 2\nkeep("doubled", d)\nd',
                          figure={"table": [["a", "{given.a}"], ["double", "?"]]},
                          key_figure={"table": [["a", "{given.a}"], ["double", "{kept.doubled}"]]},
                          work={"en": "Show doubling."}, hints={"en": ["Read {given.a}.", "Double it.", "Write it."]},
                          solution={"en": ["Twice {given.a} is {kept.doubled}, so the answer is {}."]}),
                       grade=4, cite="MA.4.AR.1.1")
    kept_checked = pack_file.check(copy.deepcopy(kept_ok), "tbl.toml")
    assert kept_checked["problem"][0]["key_figure"]["table"][1] == ["double", "{kept.doubled}"]
    garden_kf = _garden_raw()
    garden_kf["problem"][0]["key_figure"] = {"table": [["fence", "{answer.a}"], ["area", "{answer.b}"]]}

    for name, raw, checked in (
        ("pos_slot_6", die_ok, pack_file.check(copy.deepcopy(die_ok), "d6.toml")),
        ("pos_given_kept", kept_ok, kept_checked),
        ("pos_multipart_kf", garden_kf, pack_file.check(copy.deepcopy(garden_kf), "gkf.toml")),
    ):
        cases.append({"name": name, "raw": raw, "engine_json": pack_file.for_engine(checked), "expect_ok": True})
    _assert_all_paths(engine_cli, tmp_path, "probe_a", cases)


def test_probe_b_multipart_and_list_answer_slots(engine_cli, tmp_path):
    garden = _garden_raw()
    garden_eng = pack_file.for_engine(pack_file.check(copy.deepcopy(garden), "garden.toml"))
    cases = []
    for name, slot, ok in (("garden_base", "", True), ("garden_open_c", "c", False), ("garden_missing_d", "d", False), ("garden_num_1", "1", False)):
        r, e = copy.deepcopy(garden), copy.deepcopy(garden_eng)
        if slot:
            for obj in (r, e): obj["problem"][0]["solution"]["en"][-1] += f" Also {{answer.{slot}}}."
        cases.append({"name": name, "raw": r, "engine_json": e, "expect_ok": ok, "expect_words": () if ok else (f"answer.{slot}",)})
    split = _mini_ws(_p("split", "Split {given.whole} into {given.part1} and another part.", level="practice", form="direct",
                        given={"whole": 24, "part1": 9}, answer="9, 15", check="[given.part1, given.whole - given.part1]",
                        figure={"bond": [24, "?", "?"]}, key_figure={"bond": [24, "{answer.1}", "{answer.2}"]},
                        work={"en": "Write both parts."}, hints={"en": ["Start at 9.", "Count up.", "Write both."]},
                        solution={"en": ["First part is {answer.1}.", "Second part is {answer.2}."]}), grade=3, cite="MA.3.NSO.2.1")
    split_eng = pack_file.for_engine(pack_file.check(copy.deepcopy(split), "split.toml"))
    bad_r, bad_e = copy.deepcopy(split), copy.deepcopy(split_eng)
    for obj in (bad_r, bad_e): obj["problem"][0]["solution"]["en"][-1] += " Also {answer.3}."
    cases += [{"name": "list_base", "raw": split, "engine_json": split_eng, "expect_ok": True},
              {"name": "list_bad_3", "raw": bad_r, "engine_json": bad_e, "expect_ok": False, "expect_words": ("answer.3",)}]
    _assert_all_paths(engine_cli, tmp_path, "probe_b", cases)


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_probe_c_version_b_choices_die_and_figure_template_isolation(engine_cli, tmp_path):
    raw_book, eng_book = _book_pair()
    cases = []
    for name, val, ok in (("v6_choices_ok", 6, True), ("v7_choices_bad", 7, False)):
        e = copy.deepcopy(eng_book)
        _prob_by_id(e, "dice")["version"] = [{"figure": {"dice": [4, 2]}, "answer": "6", "choices": [{"dice": val}, {"dice": 2}]}]
        # Object choices are rejected by Python authoring unconditionally; pin Rust direct-JSON CLI & WASM version B check.
        cases.append({"name": name, "engine_json": e, "expect_ok": ok, "expect_words": () if ok else ("version b", "dice")})

    for name, faces, ok in (("v_fig_ok", [6, 1], True), ("v_fig_bad", [0, 7], False)):
        r, e = copy.deepcopy(raw_book), copy.deepcopy(eng_book)
        ver = [{"figure": {"dice": faces}, "answer": "7"}]
        _prob_by_id(r, "dice")["version"] = ver
        _prob_by_id(e, "dice")["version"] = copy.deepcopy(ver)
        cases.append({"name": name, "raw": r, "name_tag": "princess-drawing-book", "base_dir": BOOK_DIR,
                      "engine_json": e, "expect_ok": ok, "expect_words": () if ok else ("version b", "dice")})

    ver_ws = _mini_ws(_p("dv", "Find the sum of the two dice ({given.a} and {given.b}).", level="practice", form="direct",
                         given={"a": 2, "b": 4}, figure={"dice": ["{given.a}", "{given.b}"]},
                         answer="6", check="given.a + given.b", work={"en": "Add."},
                         hints={"en": ["First.", "Second.", "Add."]}, solution={"en": ["The sum is {}."]},
                         version=[{"given": {"a": 3, "b": 5}, "figure": {"dice": [3, 5]}, "answer": "8"}]))
    ver_checked = pack_file.check(copy.deepcopy(ver_ws), "dv.toml")
    ver_eng = pack_file.for_engine(ver_checked)
    ver_eng["problem"][0]["version"] = [{"given": {"a": 3, "b": 5}, "figure": {"dice": [3, 5]}, "answer": "8"}]
    assert ver_eng["problem"][0]["_figure_template"] == {"dice": ["{given.a}", "{given.b}"]}
    cases.append({"name": "ver_b_no_stale_tmpl", "raw": ver_ws, "engine_json": ver_eng, "expect_ok": True})
    _assert_all_paths(engine_cli, tmp_path, "probe_c", cases)


# ---------------------------------------------------------------------------
# Phase 2: One-way figure architecture, shapes/bounds, contexts, templates
# ---------------------------------------------------------------------------

def test_phase2_one_way_figure_dependencies_and_public_api():
    import pack_figures

    for rel in ("src/lesson_plan.py", "src/build_page.py"):
        assert not re.findall(r"\bpack_file\._[A-Za-z0-9_]+", (ROOT / rel).read_text(encoding="utf-8")), rel
    for py_file in sorted((ROOT / "src" / "pack_figures").glob("*.py")) + [ROOT / "src" / "shared.py"]:
        text = py_file.read_text(encoding="utf-8")
        if py_file.parent.name == "pack_figures":
            assert "_WHOLE.update" not in text and "_PICTURE_CHECKS.update" not in text, py_file
        for node in ast.walk(ast.parse(text)):
            assert not (isinstance(node, ast.Import) and any(a.name == "pack_file" for a in node.names)), py_file
            assert not (isinstance(node, ast.ImportFrom) and node.module == "pack_file"), py_file
    pf_imports = 0
    for node in ast.walk(ast.parse((ROOT / "src" / "pack_file.py").read_text(encoding="utf-8"))):
        if isinstance(node, ast.Import) and any(a.name == "pack_figures" or a.name.startswith("pack_figures.") for a in node.names):
            pf_imports += 1
        elif isinstance(node, ast.ImportFrom) and node.module and (node.module == "pack_figures" or node.module.startswith("pack_figures.")):
            pf_imports += 1
            assert not [a.name for a in node.names if a.name.startswith("_") or (a.asname and a.asname.startswith("_"))]
    assert pf_imports <= 2, f"pack_file.py has {pf_imports} pack_figures imports"
    assert set(pack_figures.PICTURE_CHECKS) == set(pack_figures.PICTURES) and set(pack_figures.WHOLE_ONLY) <= set(pack_figures.WHOLE)
    assert all((fn is None) if k in pack_figures.WHOLE_ONLY else callable(fn) for k, fn in pack_figures.PICTURE_CHECKS.items())


def test_phase2_dice_domino_and_bounded_figures_shapes_bounds_nesting_alt_and_translations(engine_cli, tmp_path):
    for fig in (
        {"dice": 5, "alt": {"en": "A die showing five", "es": "Un dado mostrando cinco"}},
        {"dice": [3, 4], "alt": {"en": "Two dice", "es": "Dos dados"}},
        {"domino": [0, 9], "alt": {"en": "One domino", "es": "Un dominó"}},
        {"domino": [[3, 5], [0, 2], [9, 9], [1, 4]]}, {"beads": 12}, {"beads": [7, 5, 4, 4]},
        {"cube_train": [10, 10], "upright": True}, {"five_frame": 0}, {"card": 10},
        {"pick": [{"dice": 3}, {"domino": [2, 4]}], "mark": "circle"},
    ):
        pack_file.check_figure(copy.deepcopy(fig), "Problem p1", ["en", "es"])
    for bad_alt in ({"en": "Five"}, "Five"):
        with pytest.raises(pack_file.PackError, match="alt"):
            pack_file.check_figure({"dice": 5, "alt": bad_alt}, "Problem p1", ["en", "es"])

    bad_figures = (
        ("dice_empty", {"dice": []}, "dice"), ("dice_bool", {"dice": True}, "dice"),
        ("dice_float", {"dice": 3.0}, "dice"), ("dice_str", {"dice": "3"}, "dice"),
        ("dice_nested", {"dice": [[3, 4]]}, "dice"), ("domino_scalar", {"domino": 4}, "domino"),
        ("domino_triple", {"domino": [1, 2, 3]}, "domino"), ("domino_high", {"domino": [3, 10]}, "domino"),
        ("domino_neg", {"domino": [-1, 4]}, "domino"),
        ("domino_five_tiles", {"domino": [[1, 2], [2, 3], [3, 4], [4, 5], [5, 6]]}, "domino"),
        ("beads_over_total", {"beads": [12, 9]}, "beads"),
        ("cube_train_five_groups", {"cube_train": [1, 2, 3, 4, 5]}, "cube_train"),
        ("five_frame_high", {"five_frame": 6}, "five_frame"),
        ("nested_pick_bad_dice", {"pick": [{"dice": [0, 7]}, {"dice": 3}], "mark": "circle"}, "dice"),
        ("nested_match_bad_domino", {"match": [[{"domino": [0, 10]}, {"dice": 2}], ["ten", "two"]]}, "domino"),
    )
    cases = []
    for tag, fig, word in bad_figures:
        with pytest.raises(pack_file.PackError) as exc:
            pack_file.check_figure(copy.deepcopy(fig), "Problem p1", ["en"])
        assert word in str(exc.value).lower(), (tag, exc.value)
        cases.append({"name": tag, "expect_ok": False, "expect_words": (word,),
                      "engine_json": _mini_pack([_p("p1", "Look.", open=True, work={"en": "Explain."},
                                                    look_for={"en": ["Names count."]}, figure=fig)])})
    _assert_all_paths(engine_cli, tmp_path, "fig", cases)


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_phase2_figure_contexts_problem_example_cover_key_figure_chat_items_and_plans(engine_cli, tmp_path):
    import lesson_plan

    raw_book, eng_book = _book_pair()
    raw_book["cover"] = eng_book["cover"] = {"figure": {"dice": [0, 7]}}
    base_ws = _mini_ws(
        _p("p1", "Find the sum of the dice.", level="practice", form="direct", answer="7",
           check="sum(figure.dice)", figure={"dice": [3, 4]}, work={"en": "Show."},
           hints={"en": ["First.", "Second.", "Add."]}, solution={"en": ["3 + 4 = {}."]}),
        example={"text": {"en": "Find the sum."}, "answer": "5", "check": "sum(figure.dice)",
                 "figure": {"dice": [2, 3]}, "steps": {"en": ["Count 2 and 3.", "Add to get 5."]}},
    )
    valid_ws = pack_file.check(copy.deepcopy(base_ws), "ws.toml")
    assert valid_ws["example"]["figure"] == {"dice": [2, 3]}
    valid_eng = pack_file.for_engine(copy.deepcopy(valid_ws))

    bad_ex_r, bad_ex_e = copy.deepcopy(base_ws), copy.deepcopy(valid_eng)
    bad_ex_r["example"]["figure"] = bad_ex_e["example"]["figure"] = {"dice": [0, 7]}
    bad_kf_r, bad_kf_e = copy.deepcopy(base_ws), copy.deepcopy(valid_eng)
    bad_kf_r["problem"][0]["key_figure"] = bad_kf_e["problem"][0]["key_figure"] = {"domino": [0, 10]}
    _assert_all_paths(engine_cli, tmp_path, "ctx", [
        {"name": "cover", "raw": raw_book, "name_tag": "book", "base_dir": BOOK_DIR, "engine_json": eng_book, "expect_ok": False, "expect_words": ("dice",)},
        {"name": "example", "raw": bad_ex_r, "engine_json": bad_ex_e, "expect_ok": False, "expect_words": ("dice",)},
        {"name": "key_figure", "raw": bad_kf_r, "engine_json": bad_kf_e, "expect_ok": False, "expect_words": ("domino",)},
    ])

    good_items = {"format_version": 2, "checker": "dsl", "langs": ["en"],
                  "item": [_p("c1", "Count.", answer="7", check="sum(figure.dice)", figure={"dice": [3, 4]})]}
    assert pack_file.check_items(copy.deepcopy(good_items), "items.toml")["problem"][0]["figure"] == {"dice": [3, 4]}
    bad_items = copy.deepcopy(good_items)
    bad_items["item"][0]["figure"] = {"dice": [1] * 7}
    with pytest.raises(pack_file.PackError, match="dice"):
        pack_file.check_items(bad_items, "items.toml")

    raw_plan = _load_toml(PLAN_SAMPLE)
    for mutate, pat in (
        (lambda d: d.__setitem__("visual", [{"caption": {k: "Dice" for k in d["langs"]}, "figure": {"dice": [0, 7]}}]), "dice"),
        (lambda d: d["check"].__setitem__("figure", {"domino": [3, 10]}), "domino"),
    ):
        bad = copy.deepcopy(raw_plan)
        mutate(bad)
        with pytest.raises(lesson_plan.PlanError, match=pat):
            lesson_plan.check(bad, base_dir=PLAN_SAMPLE.parent)


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_phase2_figure_template_provenance_and_metadata_stripping(tmp_path):
    import build_page
    import lesson_plan

    pack_toml = (
        'format_version = 2\nchecker = "dsl"\ngrade = 2\nlangs = ["en", "es"]\n[cite]\n"us-fl.best-math-2025" = ["MA.2.NSO.2.1"]\n'
        '[title]\nen = "Dice"\nes = "Dados"\n[example]\ngiven = { a = 3, b = 4 }\nanswer = "7"\ncheck = "sum(figure.dice)"\n'
        'figure = { dice = ["{given.a}", "{given.b}"] }\ntext = { en = "Total.", es = "Total." }\n'
        'steps = { en = ["Count {given.a}, {given.b}.", "Add to 7."], es = ["Cuenta {given.a}, {given.b}.", "Suma 7."] }\n'
        '[[problem]]\nid = "multi"\nlevel = "practice"\nform = "direct"\ngiven = { a = 2, b = 5 }\nfigure = { dice = ["{given.a}", "{given.b}"] }\n'
        'text = { en = "Use dice.", es = "Usa dados." }\nwork = { en = "Show.", es = "Muestra." }\n'
        'hints = { en = ["Both.", "Add {given.a}, {given.b}.", "Diff."], es = ["Ambos.", "Suma {given.a}, {given.b}.", "Dif."] }\n'
        'solution = { en = ["Sum {answer.a}; diff {answer.b}."], es = ["Suma {answer.a}; dif {answer.b}."] }\n'
        '[[problem.part]]\ntext = { en = "Sum.", es = "Suma." }\nanswer = "7"\ncheck = "sum(figure.dice)"\n'
        '[[problem.part]]\ntext = { en = "Diff.", es = "Dif." }\nanswer = "3"\ncheck = "figure.dice[1] - figure.dice[0]"\n'
    )
    pack_path = tmp_path / "templated_pack.toml"
    pack_path.write_text(pack_toml, encoding="utf-8")
    loaded = pack_file.load(pack_path)
    assert loaded["example"]["_figure_template"] == loaded["problem"][0]["_figure_template"] == {"dice": ["{given.a}", "{given.b}"]}
    assert loaded["example"]["figure"] == {"dice": [3, 4]} and loaded["problem"][0]["figure"] == {"dice": [2, 5]}

    unconsumed = copy.deepcopy(pack_file.for_engine(loaded))
    for part in unconsumed["problem"][0]["part"]:
        part["check"], part["answer"] = "figure.dice[0]", "2"
    got = _run_wasm_batch([("unconsumed", json.dumps(unconsumed))])["unconsumed"]
    assert not got["ok"] and got["phase"] == "answer", got
    assert "_figure_template" not in build_page.build(pack_path)

    for key in ("problem", "example"):
        raw = tomllib.loads(pack_toml)
        (raw["problem"][0] if key == "problem" else raw["example"])["_figure_template"] = {"dice": [2, 5]}
        with pytest.raises(pack_file.PackError, match="_figure_template"):
            pack_file.check(raw, "bad.toml")

    raw_plan = _load_toml(PLAN_SAMPLE)
    raw_plan["check"]["_figure_template"] = {"dice": [3, 4]}
    with pytest.raises(lesson_plan.PlanError, match="_figure_template"):
        lesson_plan.check(raw_plan, base_dir=PLAN_SAMPLE.parent)
    assert "_figure_template" not in lesson_plan.build(PLAN_SAMPLE)


# ---------------------------------------------------------------------------
# Phase 3 & Phase 4: Shared vocabularies, rule exceptions, dead JS cleanup
# ---------------------------------------------------------------------------

def test_phase3_shared_vocabularies_and_behavioral_rule_exceptions(engine_cli, tmp_path):
    import lesson_plan

    rules = json.loads((ROOT / "src" / "pack_rules.json").read_text(encoding="utf-8"))
    for actual, expected in (
        (pack_file.LEVELS, rules["levels"]), (pack_file.FORMS, rules["forms"]), (pack_file.SHOW_AS, rules["show_as"]),
        (pack_file.RESPONSE_KINDS, rules["response_kinds"]), (pack_file.QUARTILE_METHODS, rules["quartiles"]),
        (pack_file.PAPERS, rules["papers"]), (pack_file.CHECKERS, rules["checkers"]), (lesson_plan.CHECKERS, rules["checkers"]),
        (pack_file.LETTER_KINDS, rules["letter_kinds"]), (pack_file.STRIPS, rules["strips"]),
        (pack_file.THEME_SETTINGS, rules["theme_settings"]), (pack_file.ORIENTATIONS, rules["layout"]["orientations"]),
        (pack_file.WORK_SPACES, rules["layout"]["work_spaces"]), (pack_file.BOOK_STYLES, rules["layout"]["book_styles"]),
        (pack_file.BOOK_FRAMES, rules["layout"]["book_frames"]), (pack_file.ART_POSITIONS, rules["layout"]["art_positions"]),
        (pack_file.BOOK_LAYOUT_FIELDS, rules["layout"]["book_only_fields"]), (lesson_plan.LAYOUTS, rules["plan"]["layouts"]),
    ):
        assert list(actual) == expected

    js_vocab = json.loads(_run_node(
        "const C=require('./web/core.js'),T=require('./web/themes.js');"
        "process.stdout.write(JSON.stringify({coreLevels:C.LEVELS,showAs:C.SHOW_AS,themeLevels:T.LEVELS}));", esm=False))
    assert js_vocab == {"coreLevels": rules["levels"], "showAs": rules["show_as"], "themeLevels": rules["levels"]}

    two_parts = [{"text": {"en": "a"}, "answer": "2", "check": "1+1"}, {"text": {"en": "b"}, "answer": "4", "check": "2+2"}]
    for tag, obj, ok, word in (
        ("q_excl", _mini_pack([_p("q1", "1+1", answer="2", check="1+1")], quartiles="exclusive"), True, ""),
        ("q_incl", _mini_pack([_p("q1", "1+1", answer="2", check="1+1")], quartiles="inclusive"), True, ""),
        ("q_bad", _mini_pack([_p("q1", "1+1", answer="2", check="1+1")], quartiles="median_split"), False, "quartiles"),
        ("cc_missing", _mini_pack([_p("c1", "2+3", level="challenge", answer="5", check="2+3")]), False, ""),
        ("cc_ok", _mini_pack([_p("c1", "2+3", level="challenge", answer="5", check="2+3", cross_check="3+2")]), True, ""),
        ("cc_open", _mini_pack([_p("c1", "Explain.", level="challenge", open=True)]), True, ""),
        ("cc_proof", _mini_pack([_p("c1", "Prove.", level="challenge", prove={"en": "x=2"}, proof=[["x+1=3", "given"], ["x=2", "sub 1"]])]), True, ""),
        ("cc_drill", _mini_pack([_p("c1", "2+3=", level="challenge", answer="5", check="2+3")], sheet="drill"), True, ""),
        ("cc_young", _mini_pack([_p("c1", "Count.", level="challenge", answer="5", check="2+3")], sheet="young"), True, ""),
        ("cc_multi", _mini_pack([_p("c1", "Both.", level="challenge", part=[{"text": {"en": "Add."}, "answer": "5", "check": "2+3"}, {"text": {"en": "Sub."}, "answer": "1", "check": "3-2"}])]), True, ""),
        ("dup_id", _mini_pack([_p("p1", "1+1", answer="2", check="1+1"), _p("p1", "2+2", answer="4", check="2+2")]), False, "duplicate"),
        ("hints_2_bad", _mini_pack([_p("p1", "1+1", answer="2", check="1+1", hints={"en": ["One.", "Two."]})]), False, "3 hints"),
        ("hints_2_young", _mini_pack([_p("p1", "1+1", answer="2", check="1+1", hints={"en": ["One.", "Two."]})], sheet="young"), True, ""),
        ("sol_no_slot", _mini_pack([_p("p1", "1+1", answer="2", check="1+1", solution={"en": ["The answer is 2."]})]), False, "{}"),
        ("sol_no_b", _mini_pack([_p("p1", "Two.", solution={"en": ["Part a is {answer.a}."]}, part=two_parts)]), False, "{answer.b}"),
        ("sol_bare", _mini_pack([_p("p1", "Two.", solution={"en": ["a={answer.a}, b={answer.b}, total={}."]}, part=two_parts)]), False, "{answer.a}"),
        ("sol_ok", _mini_pack([_p("p1", "Two.", solution={"en": ["a={answer.a}, b={answer.b}."]}, part=two_parts)]), True, ""),
    ):
        cli = _run_cli_validate(engine_cli, json.dumps(obj), tmp_path, f"p3_{tag}")
        assert cli["ok"] is ok and (not word or word in cli["output"]), (tag, cli)

    resp_cases = (
        ("expanded_needs_math", _p("r1", "Expand.", answer="2x+2", show_as="decimal", check="P('2x+2')", response={"kind": "expanded"}), False),
        ("expanded_no_within", _p("r1", "Expand.", answer="2x+2", show_as="math", within="0.1", check="P('2x+2')", response={"kind": "expanded"}), False),
        ("expanded_ok", _p("r1", "Expand \\(2(x + 1)\\).", answer="2x + 2", show_as="math",
                           given={"a": 2, "b": 1}, check='P("x").add(given.b).mul(given.a)', response={"kind": "expanded"}), True),
        ("fraction_conflict_show_as", _p("r1", "Frac.", answer="3/4", show_as="decimal", check="F(3,4)", response={"kind": "fraction"}), False),
        ("fraction_denom_and_simplified", _p("r1", "Frac.", answer="3/4", show_as="fraction", check="F(3,4)", response={"kind": "fraction", "denominator": 4, "simplified": True}), False),
        ("fraction_denom_zero", _p("r1", "Frac.", answer="3/4", show_as="fraction", check="F(3,4)", response={"kind": "fraction", "denominator": 0}), False),
        ("sci_figures_21", _p("r1", "Sci.", answer="1.2 × 10^3", show_as="scientific", check="1200", response={"kind": "scientific", "figures": 21}), False),
        ("isolated_digit_var", _p("r1", "Solve.", answer="x = 2", show_as="math", check="isolate('x+1=3')", response={"kind": "isolated", "variable": "1"}), False),
        ("set_with_within", _p("r1", "Set.", answer="1, 2", within="0.1", check="SetOf(1, 2)", response={"kind": "set"}), False),
        ("response_with_varies", _p("r1", "Any.", answer="2", varies=True, check="2 == 2", response={"kind": "decimal"}), False),
    )
    _assert_all_paths(engine_cli, tmp_path, "resp", [
        {"name": tag, "engine_json": _mini_pack([prob]), "expect_ok": ok, "expect_phase": "ok" if ok else "schema"}
        for tag, prob, ok in resp_cases
    ])


def test_phase4_dead_js_checker_helpers_stay_removed_and_live_helpers_remain():
    core_text = (ROOT / "web" / "core.js").read_text(encoding="utf-8")
    assert all(f"{sym}" not in core_text for sym in (
        "function vertexOf", "Poly.prototype.vertexForm", "Poly.prototype.standard",
        "function floorOfReal", "function everyAngle", "function repeatingOf", "Repeating.prototype.tex",
        "typedWrong", "function Fn(", "dslReportToResults", "function shownLike", "function decimalsFor",
        "Poly.prototype.factored", "function Factored(",
        "function Numbers(", "function dataLists", "function boxPlotDoubts"))
    assert all(live in core_text for live in ("drawnChecks", "withDrawn", "texWrong", "PACK_RULES"))
    assert not (ROOT / "web" / "figures_dice.js").exists()
    engine_mjs = (ROOT / "src" / "math_engine.mjs").read_text(encoding="utf-8")
    assert "core.js" not in engine_mjs and "reportToKitResults" in engine_mjs
    assert (ROOT / "web" / "test" / "helpers.mjs").is_file()


# ---------------------------------------------------------------------------
# Phase 0 (typed-math-implementation.md): Direct-JSON version/template/lang fixes
# ---------------------------------------------------------------------------

def test_phase0_version_id_change_cannot_hide_wrong_answer(engine_cli, tmp_path):
    """A version overriding `id` must be rejected and never hide a wrong answer."""
    def _pack(version_b: dict) -> dict:
        return _mini_ws(
            _p(
                "dv",
                "Find the total on the dice.",
                level="practice",
                form="direct",
                answer="6",
                figure={"dice": [2, 4]},
                check="sum(figure.dice)",
                version=[version_b],
            ),
            grade=1,
            cite="MA.1.NSO.2.1",
        )

    # Bad: version B alters `id` AND states a wrong answer (15 instead of 8).
    renamed_wrong = _pack({"id": "other", "figure": {"dice": [3, 5]}, "answer": "15"})
    raw_bad = json.dumps(pack_file.for_engine(renamed_wrong))

    # Python author path already rejects `id` in [[problem.version]].
    with pytest.raises(pack_file.PackError, match="id"):
        pack_file.check(copy.deepcopy(renamed_wrong), "renamed_wrong")

    # Positive control: same version B without `id` fails the answer check (15 != 8).
    control_wrong = _pack({"figure": {"dice": [3, 5]}, "answer": "15"})
    raw_ctrl = json.dumps(pack_file.for_engine(control_wrong))
    ctrl_pack = _run_cli_pack(engine_cli, raw_ctrl, tmp_path, "p0_id_ctrl")
    assert not ctrl_pack["ok"] and any("dv (version B)" in r["id"] and not r["ok"] for r in ctrl_pack["results"]), ctrl_pack

    # Native CLI validate must reject `id` override.
    cli_val = _run_cli_validate(engine_cli, raw_bad, tmp_path, "p0_id_bad")
    # Native CLI pack must fail with schema_errors mentioning `id` and never silently pass.
    cli_pack = _run_cli_pack(engine_cli, raw_bad, tmp_path, "p0_id_bad")
    # Shipped WASM must fail with schema_errors mentioning `id`.
    wasm_bad = _run_wasm_batch([("p0_id_bad", raw_bad)])["p0_id_bad"]

    failures = []
    if cli_val["ok"] or "id" not in cli_val["output"].lower():
        failures.append(f"CLI validate missed id override: {cli_val}")
    if cli_pack["ok"] or not any("id" in e.lower() for e in cli_pack.get("schema_errors", [])):
        failures.append(f"CLI pack missed id override: {cli_pack}")
    if wasm_bad["ok"] or not any("id" in e.lower() for e in wasm_bad.get("schema_errors", [])):
        failures.append(f"WASM missed id override: {wasm_bad}")
    assert not failures, "\n".join(failures)


def _result_by_id(report: dict, rid: str) -> dict:
    matches = [r for r in report.get("results", []) if r.get("id") == rid]
    assert len(matches) == 1, f"expected single result {rid!r}, got {[r.get('id') for r in report.get('results', [])]}"
    return matches[0]


def test_phase0_version_override_allowlist_and_part_validation(engine_cli, tmp_path):
    """Restrict version/part overrides across Python, CLI validate/pack, and shipped WASM."""
    def _single(version_b: dict) -> dict:
        return _mini_ws(
            _p(
                "dv",
                "Find the total on the dice.",
                level="practice",
                form="direct",
                answer="6",
                figure={"dice": [2, 4]},
                check="sum(figure.dice)",
                work={"en": "Add."},
                hints={"en": ["Read first.", "Read second.", "Add them."]},
                solution={"en": ["The total is {}."]},
                version=[version_b],
            ),
            grade=1,
            cite="MA.1.NSO.2.1",
        )

    def _multi(version_b: dict) -> dict:
        return _mini_ws(
            _p(
                "mp",
                "Use {given.a} and {given.b}.",
                level="practice",
                form="direct",
                given={"a": 2, "b": 4},
                work={"en": "Show both."},
                hints={"en": ["First.", "Second.", "Check."]},
                solution={"en": ["Part a is {answer.a}, part b is {answer.b}."]},
                part=[
                    {"text": {"en": "First number?"}, "answer": "2", "check": "given.a"},
                    {"text": {"en": "Second number?"}, "answer": "4", "check": "given.b"},
                ],
                version=[version_b],
            ),
            grade=2,
            cite="MA.2.NSO.2.1",
        )

    bad_cases = [
        ("id_right_ans", _single({"id": "other", "figure": {"dice": [3, 5]}, "answer": "8"}), ("id",)),
        ("check_mutate", _single({"figure": {"dice": [3, 5]}, "answer": "8", "check": "1+7"}), ("check",)),
        ("bogus_field", _single({"figure": {"dice": [3, 5]}, "answer": "8", "bogus": 1}), ("bogus",)),
        ("internal_tmpl", _single({"figure": {"dice": [3, 5]}, "answer": "8", "_figure_template": {"dice": [3, 5]}}), ("_figure_template",)),
        ("part_str", _multi({"given": {"a": 3, "b": 5}, "part": "nope"}), ("part",)),
        ("part_empty", _multi({"given": {"a": 3, "b": 5}, "part": []}), ("part",)),
        ("part_short", _multi({"given": {"a": 3, "b": 5}, "part": [{"answer": "3"}]}), ("part",)),
        ("part_surplus", _multi({"given": {"a": 3, "b": 5}, "part": [{"answer": "3"}, {"answer": "5"}, {"choices": [{"dice": 7}]}]}), ("part", "dice")),
        ("part_check", _multi({"given": {"a": 3, "b": 5}, "part": [{"answer": "3", "check": "1+2"}, {"answer": "5"}]}), ("part", "check")),
    ]
    wasm_inputs = []
    for name, raw_pack, any_words in bad_cases:
        with pytest.raises(pack_file.PackError) as exc:
            pack_file.check(copy.deepcopy(raw_pack), f"{name}.toml")
        _check_words(f"PY {name}", str(exc.value), (), any_words)

        raw_json = json.dumps(pack_file.for_engine(copy.deepcopy(raw_pack)))
        cli_val = _run_cli_validate(engine_cli, raw_json, tmp_path, f"p0_{name}")
        assert not cli_val["ok"], f"CLI validate {name}: {cli_val}"
        _check_words(f"CLI validate {name}", cli_val["output"], (), any_words)

        cli_pack = _run_cli_pack(engine_cli, raw_json, tmp_path, f"p0_{name}")
        assert not cli_pack["ok"] and cli_pack["schema_errors"], f"CLI pack {name}: {cli_pack}"
        _check_words(f"CLI pack {name}", " ".join(cli_pack["schema_errors"]), (), any_words)
        wasm_inputs.append((name, raw_json))

    single_ok = _single({"figure": {"dice": [3, 5]}, "answer": "8"})
    single_wrong = _single({"figure": {"dice": [3, 5]}, "answer": "15"})
    multi_ok = _multi({"given": {"a": 3, "b": 5}, "part": [{"answer": "3"}, {"answer": "5"}]})
    multi_wrong_b = _multi({"given": {"a": 3, "b": 5}, "part": [{"answer": "3"}, {"answer": "9"}]})
    for name, raw_pack in (
        ("single_ok", single_ok), ("single_wrong", single_wrong),
        ("multi_ok", multi_ok), ("multi_wrong_b", multi_wrong_b),
    ):
        pack_file.check(copy.deepcopy(raw_pack), f"{name}.toml")
        raw_json = json.dumps(pack_file.for_engine(copy.deepcopy(raw_pack)))
        cli_val = _run_cli_validate(engine_cli, raw_json, tmp_path, f"p0_{name}")
        assert cli_val["ok"], f"CLI validate {name}: {cli_val}"
        wasm_inputs.append((name, raw_json))

    wasm_out = _run_wasm_batch(wasm_inputs)
    for name, _, any_words in bad_cases:
        got = wasm_out[name]
        assert not got["report_ok"] and not got["ok"] and got["schema_errors"], f"WASM {name}: {got}"
        _check_words(f"WASM {name}", " ".join(got["schema_errors"]), (), any_words)

    for name, raw_pack, check_fn in (
        ("single_ok", single_ok, lambda r: (
            r["ok"] and not r["schema_errors"]
            and _result_by_id(r, "dv (version B)")["ok"]
            and _result_by_id(r, "dv (version B)")["computed"] == "8"
        )),
        ("single_wrong", single_wrong, lambda r: (
            not r["ok"] and not r["schema_errors"]
            and not _result_by_id(r, "dv (version B)")["ok"]
            and _result_by_id(r, "dv (version B)")["computed"] == "8"
        )),
        ("multi_ok", multi_ok, lambda r: (
            r["ok"] and not r["schema_errors"]
            and _result_by_id(r, "mp.a (version B)")["ok"]
            and _result_by_id(r, "mp.b (version B)")["ok"]
        )),
        ("multi_wrong_b", multi_wrong_b, lambda r: (
            not r["ok"] and not r["schema_errors"]
            and _result_by_id(r, "mp.a (version B)")["ok"]
            and not _result_by_id(r, "mp.b (version B)")["ok"]
        )),
    ):
        raw_json = json.dumps(pack_file.for_engine(copy.deepcopy(raw_pack)))
        cli_pack = _run_cli_pack(engine_cli, raw_json, tmp_path, f"p0_{name}")
        wasm_res = wasm_out[name]
        assert check_fn(cli_pack), f"CLI pack {name}: {cli_pack}"
        assert check_fn({**wasm_res, "ok": wasm_res["report_ok"]}), f"WASM {name}: {wasm_res}"


def test_phase0_given_only_template_refill_and_metadata_stripping(engine_cli, tmp_path):
    """Given-only versions refill _figure_template, never guess it, and strip metadata from output."""
    base_raw = _mini_ws(
        _p(
            "dv",
            "Find the sum of the two dice ({given.a} and {given.b}).",
            level="practice",
            form="direct",
            given={"a": 2, "b": 4},
            figure={"dice": ["{given.a}", "{given.b}"]},
            answer="6",
            check="sum(figure.dice)",
            work={"en": "Add."},
            hints={"en": ["First.", "Second.", "Add."]},
            solution={"en": ["The sum is {}."]},
        ),
        grade=1,
        cite="MA.1.NSO.2.1",
    )
    base_checked = pack_file.check(copy.deepcopy(base_raw), "dv.toml")
    base_eng = pack_file.for_engine(base_checked)
    assert base_eng["problem"][0]["figure"] == {"dice": [2, 4]}
    assert base_eng["problem"][0]["_figure_template"] == {"dice": ["{given.a}", "{given.b}"]}

    def _with_ver(eng_obj: dict, version_b: dict, *, keep_template: bool = True) -> str:
        mut = copy.deepcopy(eng_obj)
        if not keep_template:
            mut["problem"][0].pop("_figure_template", None)
        mut["problem"][0]["version"] = [version_b]
        return json.dumps(mut)

    # Python structural checks for raw TOML versions.
    py_good = copy.deepcopy(base_raw)
    py_good["problem"][0]["version"] = [{"given": {"a": 3, "b": 5}, "answer": "8"}]
    assert pack_file.check(py_good, "dv_good.toml", version="B")["problem"][0]["figure"] == {"dice": [3, 5]}
    py_die7 = copy.deepcopy(base_raw)
    py_die7["problem"][0]["version"] = [{"given": {"a": 1, "b": 7}, "answer": "8"}]
    with pytest.raises(pack_file.PackError, match="dice"):
        pack_file.check(py_die7, "dv_die7.toml")

    cases = [
        ("good", _with_ver(base_eng, {"given": {"a": 3, "b": 5}, "answer": "8"}), True, True, True, "8", (), ()),
        ("stale", _with_ver(base_eng, {"given": {"a": 3, "b": 5}, "answer": "6"}), True, False, False, "8", (), ()),
        ("die_7", _with_ver(base_eng, {"given": {"a": 1, "b": 7}, "answer": "8"}), False, False, False, None, ("dice",), ()),
        # Without _figure_template, version B keeps concrete [2, 4] (never guesses a template), so computed is "6"
        # and the engine honestly reports unused given.a/given.b doubts (item ok=True, pack ok=False).
        ("no_tmpl_keeps_a", _with_ver(base_eng, {"given": {"a": 3, "b": 5}, "answer": "6"}, keep_template=False), True, False, True, "6", (), ("no check reads them",)),
        ("no_tmpl_wrong_8", _with_ver(base_eng, {"given": {"a": 3, "b": 5}, "answer": "8"}, keep_template=False), True, False, False, "6", (), ("no check reads them",)),
    ]
    wasm_out = _run_wasm_batch([(name, raw) for name, raw, *_ in cases])
    for name, raw_json, val_ok, pack_ok, item_ok, expect_comp, words, doubt_words in cases:
        cli_val = _run_cli_validate(engine_cli, raw_json, tmp_path, f"p0_tpl_{name}")
        assert cli_val["ok"] is val_ok, f"CLI validate {name}: {cli_val}"
        if not val_ok:
            _check_words(f"CLI validate {name}", cli_val["output"], words, ())

        cli_pack = _run_cli_pack(engine_cli, raw_json, tmp_path, f"p0_tpl_{name}")
        wasm_res = wasm_out[name]
        assert cli_pack["ok"] is pack_ok, f"CLI pack {name}: {cli_pack}"
        assert wasm_res["report_ok"] is pack_ok, f"WASM {name}: {wasm_res}"
        if not val_ok:
            assert cli_pack["schema_errors"] and wasm_res["schema_errors"], (name, cli_pack, wasm_res)
            _check_words(f"CLI pack {name}", " ".join(cli_pack["schema_errors"]), words, ())
            _check_words(f"WASM {name}", " ".join(wasm_res["schema_errors"]), words, ())
        else:
            assert not cli_pack["schema_errors"] and not wasm_res["schema_errors"], (name, cli_pack, wasm_res)
            cli_b = _result_by_id(cli_pack, "dv (version B)")
            wasm_b = _result_by_id(wasm_res, "dv (version B)")
            assert cli_b["computed"] == expect_comp and cli_b["ok"] is item_ok, cli_b
            assert wasm_b["computed"] == expect_comp and wasm_b["ok"] is item_ok, wasm_b
            if doubt_words:
                _check_words(f"CLI doubt {name}", " ".join(cli_b["doubts"]), doubt_words, ())
                _check_words(f"WASM doubt {name}", " ".join(wasm_b["doubts"]), doubt_words, ())
            else:
                assert not cli_b["doubts"] and not wasm_b["doubts"], (name, cli_b, wasm_b)

    # Internal metadata must be stripped from page rendering data.
    stripped = copy.deepcopy(base_eng)
    stripped["example"] = {"_figure_template": {"dice": [2, 4]}, "figure": {"dice": [2, 4]}}
    pack_file.forget_figure_templates(stripped)
    assert "_figure_template" not in stripped["problem"][0]
    assert "_figure_template" not in stripped["example"]

    proc = subprocess.run(
        ["node", str(ROOT / "src" / "check_answers.mjs"), "--page"],
        input=json.dumps(base_checked),
        cwd=str(ROOT),
        capture_output=True,
        text=True,
        check=True,
    )
    rendered = json.loads(proc.stdout)
    assert rendered["ok"] is True, rendered
    assert "_figure_template" not in proc.stdout


def test_phase0_multilingual_slots_order_invariant(engine_cli, tmp_path):
    """Answer slot and key_figure checks behave identically when langs order is reversed."""
    def _ml_pack(langs: list[str], prob: dict) -> str:
        return json.dumps({"checker": "dsl", "langs": langs, "problem": [prob]}, ensure_ascii=False)

    def _ml_list(sol_line: str) -> dict:
        return {
            "id": "q",
            "text": {"en": "Count.", "es": "Cuenta."},
            "hints": {"en": ["One.", "Two.", "Three."], "es": ["Uno.", "Dos.", "Tres."]},
            "answer": {"en": "1, 2, 3", "es": "1, 2"},
            "solution": {"en": [sol_line], "es": [sol_line]},
            "check": "[1, 2, 3]",
        }

    def _ml_kf(ans: dict[str, str]) -> dict:
        return {
            "id": "d",
            "text": {"en": "Total?", "es": "¿Total?"},
            "hints": {"en": ["One.", "Two.", "Three."], "es": ["Uno.", "Dos.", "Tres."]},
            "figure": {"dice": [2, 4]},
            "key_figure": {"dice": "{}"},
            "answer": ans,
            "solution": {"en": ["The sum is {}."], "es": ["La suma es {}."]},
            "check": "sum(figure.dice)",
        }

    def _ml_multi_kf() -> dict:
        return {
            "id": "mp",
            "text": {"en": "Roll.", "es": "Tira."},
            "hints": {"en": ["One.", "Two.", "Three."], "es": ["Uno.", "Dos.", "Tres."]},
            "figure": {"dice": [2, 4]},
            "key_figure": {"dice": "{answer.a}"},
            "solution": {"en": ["Part a is {answer.a}."], "es": ["Parte a es {answer.a}."]},
            "part": [{"text": {"en": "a", "es": "a"}, "answer": {"en": "6", "es": "7"}, "check": "sum(figure.dice)"}],
        }

    cases = [
        ("list_bad_3", _ml_list("{answer.1} {answer.2} {answer.3} {}"), False, ("answer.3",)),
        ("list_ok_2", _ml_list("{answer.1} {answer.2} {}"), True, ()),
        ("kf_bad_7", _ml_kf({"en": "6", "es": "7"}), False, ("dice",)),
        ("kf_ok_6", _ml_kf({"en": "6", "es": "6"}), True, ()),
        ("mp_kf_bad_7", _ml_multi_kf(), False, ("dice",)),
    ]
    wasm_inputs = []
    for name, prob, expect_ok, words in cases:
        for order in (["en", "es"], ["es", "en"]):
            tag = f"{name}_{'_'.join(order)}"
            raw = _ml_pack(order, prob)
            cli_val = _run_cli_validate(engine_cli, raw, tmp_path, f"p0_ml_{tag}")
            cli_pack = _run_cli_pack(engine_cli, raw, tmp_path, f"p0_ml_{tag}")
            assert cli_val["ok"] is expect_ok, f"CLI validate {tag}: {cli_val}"
            assert bool(not cli_pack["schema_errors"]) is expect_ok, f"CLI pack {tag}: {cli_pack}"
            if not expect_ok:
                _check_words(f"CLI validate {tag}", cli_val["output"], words, ())
                _check_words(f"CLI pack {tag}", " ".join(cli_pack["schema_errors"]), words, ())
            wasm_inputs.append((tag, raw))

    wasm_out = _run_wasm_batch(wasm_inputs)
    for name, _, expect_ok, words in cases:
        en_es = wasm_out[f"{name}_en_es"]
        es_en = wasm_out[f"{name}_es_en"]
        assert bool(not en_es["schema_errors"]) is expect_ok, f"WASM {name} en/es: {en_es}"
        assert bool(not es_en["schema_errors"]) is expect_ok, f"WASM {name} es/en: {es_en}"
        if not expect_ok:
            _check_words(f"WASM {name} en/es", " ".join(en_es["schema_errors"]), words, ())
            _check_words(f"WASM {name} es/en", " ".join(es_en["schema_errors"]), words, ())


def test_phase0_passing_item_with_doubts_fails_pack(engine_cli, tmp_path):
    """An item whose computed answer matches but has doubts must still fail the full pack."""
    raw = json.dumps(_mini_pack([_p("unstated", "Add the two numbers.", answer="7", check="3 + 4")]))

    cli_val = _run_cli_validate(engine_cli, raw, tmp_path, "p0_doubts")
    assert cli_val["ok"], cli_val

    cli_pack = _run_cli_pack(engine_cli, raw, tmp_path, "p0_doubts")
    assert cli_pack["returncode"] != 0 and cli_pack["ok"] is False and not cli_pack["schema_errors"], cli_pack
    cli_item = _result_by_id(cli_pack, "unstated")
    assert cli_item["ok"] is True and cli_item["computed"] == "7" and not cli_item["errors"], cli_item
    assert cli_item["doubts"] and any("which the problem does not state" in d for d in cli_item["doubts"]), cli_item

    wasm_res = _run_wasm_batch([("p0_doubts", raw)])["p0_doubts"]
    assert wasm_res["report_ok"] is False and wasm_res["ok"] is False and not wasm_res["schema_errors"], wasm_res
    wasm_item = _result_by_id(wasm_res, "unstated")
    assert wasm_item["ok"] is True and wasm_item["computed"] == "7" and not wasm_item["errors"], wasm_item
    assert wasm_item["doubts"] and any("which the problem does not state" in d for d in wasm_item["doubts"]), wasm_item


def test_plot_value_cli_matches_wasm_and_rejects_bad_inputs(engine_cli):
    """All 7 plot ops match across native CLI `math-engine plot -` and shipped WASM `plotValue`."""
    requests = [
        {"op": "number", "value": "3/4"},
        {"op": "number", "value": "1 1/2"},
        {"op": "number", "value": 500000},
        {"op": "number", "value": "π/2"},
        {"op": "number", "value": "cbrt(-8)"},
        {"op": "number", "value": "three"},
        {"op": "number", "value": 9007199254740992},
        {"op": "label", "value": "0.25", "decimal": True},
        {"op": "step_label", "base": "0", "step": "π/2", "n": 3, "decimal": False},
        {"op": "step_label", "base": 0, "step": 50000, "n": 10, "decimal": False},
        {"op": "ratio_label", "base": "2π", "num": 3, "den": 12, "decimal": False},
        {"op": "ratio_label", "base": 360, "num": 1, "den": 8, "decimal": False},
        {"op": "ratio_label", "num": 1, "den": 0},
        {"op": "angle", "value": "150°"},
        {"op": "angle", "value": "5π/6"},
        {"op": "unit", "value": "150°"},
        {"op": "unit", "value": "15°"},
        {"op": "unit", "value": "18°"},
        {"op": "unit", "value": "45/2°"},
        {"op": "unit", "value": "40°"},
        {"op": "unit", "value": "1"},
        {"op": "signs", "expr": "3x^2 - 6x - 9", "at": [3, -1]},
        {"op": "signs", "expr": "cbrt(x)", "at": [-8, 0]},
        {"op": "signs", "expr": "cos(x)", "at": ["π/2"], "from": 0, "to": "2π"},
        {"op": "signs", "expr": "x + y", "at": [0]},
        {"op": "signs", "expr": "(x-1)*(x-1001/1000)*(x+2)", "at": ["-2", "1"]},
        {"op": "signs", "expr": "(x-1)*(x-1001/1000)*(x+2)", "at": ["-2", "1", "1001/1000"]},
        {"op": "signs", "expr": "(x-3)^2", "at": []},
        {"op": "signs", "expr": "0", "at": []},
        {"op": "signs", "expr": "5", "at": []},
        {"op": "signs", "expr": "-3", "at": []},
        {"op": "signs", "expr": "(x^2 - 1)/(x - 1)", "at": ["-1"]},
        {"op": "signs", "expr": "1/(x - 2)", "at": []},
        {"op": "signs", "expr": "1/(x - 2)^2", "at": []},
        {"op": "signs", "expr": "sin(x)", "at": []},
        {"op": "signs", "expr": "tan(x)", "at": [], "from": 0, "to": "π"},
        {"op": "signs", "expr": "x - π", "at": []},
    ]
    script = r"""
import { readFileSync } from "node:fs";
import { loadMathEngineWasm } from "./src/math_engine.mjs";
const wasm = await loadMathEngineWasm();
const reqs = JSON.parse(readFileSync(0, "utf8"));
const out = reqs.map(r => wasm.plotValue(r));
process.stdout.write(JSON.stringify(out));
"""
    done = subprocess.run(
        ["node", "--input-type=module", "-e", script],
        input=json.dumps(requests),
        cwd=ROOT,
        text=True,
        capture_output=True,
        check=True,
    )
    wasm_out = json.loads(done.stdout)
    assert len(wasm_out) == len(requests)

    for req, w in zip(requests, wasm_out):
        cli_done = subprocess.run(
            [str(engine_cli), "plot", "-"],
            input=json.dumps(req),
            cwd=ROOT,
            text=True,
            capture_output=True,
            check=True,
        )
        c = json.loads(cli_done.stdout)
        # JS findUnsafeNumber and Rust check_safe_i64 may word the unsafe-int error slightly differently.
        if req == {"op": "number", "value": 9007199254740992}:
            assert c["ok"] is False and w["ok"] is False
            assert "safe" in c["error"].lower() and "safe" in w["error"].lower()
            continue
        assert c["ok"] == w["ok"], (req, c, w)
        if not c["ok"]:
            assert c["error"] == w["error"], (req, c, w)
            continue
        assert c["op"] == w["op"], (req, c, w)
        for key in c:
            if isinstance(c[key], float):
                assert abs(c[key] - w[key]) < 1e-12, (req, key, c[key], w[key])
            else:
                assert c[key] == w[key], (req, key, c[key], w[key])


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_bilingual_versioned_plot_tier1_source_matches_bundle_without_wasm(tmp_path):
    """Bilingual versioned Tier 1 pack with graph, unit circle, box plot, and sign chart matches source vs bundle."""
    pack_toml = """
format_version = 2
grade = 8
langs = ["en", "es"]
cite = { "us-fl.best-math-2025" = ["MA.8.AR.3.1"] }

[numbers.es]
decimal = ","
thousands = "."

[title]
en = "Plots and Data"
es = "Gráficas y datos"

[[example]]
answer = "2"
given = { m = 2 }
check = "given.m"
text = { en = "A line has slope {given.m}.", es = "Una recta tiene pendiente {given.m}." }
steps = { en = ["Read the coefficient of x.", "The slope is {}."], es = ["Lee el coeficiente de x.", "La pendiente es {}."] }

[[problem]]
id = "g1"
level = "practice"
form = "direct"
answer = "2"
given = { m = 2 }
check = "given.m"
figure = { plane = [[-2, 4], [-2, 6]], curves = [{ fn = "2x" }] }
text = { en = "Find the slope of y = {given.m}x.", es = "Halla la pendiente de y = {given.m}x." }
hints = { en = ["Read the slope.", "Look at x.", "Write the number."], es = ["Lee la pendiente.", "Mira x.", "Escribe el número."] }
solution = { en = ["The slope is {}."], es = ["La pendiente es {}."] }
work = { en = "Read slope from the equation.", es = "Lee la pendiente de la ecuación." }
[[problem.version]]
given = { m = 3 }
answer = "3"
figure = { plane = [[-2, 4], [-2, 6]], curves = [{ fn = "3x" }] }

[[problem]]
id = "u1"
level = "practice"
form = "missing"
answer = "1/2"
given = { a = 150 }
check = "sin(degrees(given.a))"
figure = { unit_circle = "{given.a}°", coordinates = true }
text = { en = "What is sin({given.a}°)?", es = "¿Cuánto es sen({given.a}°)?" }
hints = { en = ["Use the unit circle.", "Read y.", "Simplify."], es = ["Usa el círculo unitario.", "Lee y.", "Simplifica."] }
solution = { en = ["sin(150°) = {}."], es = ["sen(150°) = {}."] }
work = { en = "Read the y-coordinate on the unit circle.", es = "Lee la coordenada y en el círculo unitario." }

[[problem]]
id = "b1"
level = "challenge"
form = "compare"
answer = "75"
given = { times = [61, 70, 72, 75, 80, 84, 90] }
check = "Data(given.times).median()"
cross_check = '''let s = Data(given.times).sorted()
s[3]'''
figure = { box_plot = [61, 70, 75, 84, 90], scale = [60, 90] }
text = { en = "Find the median of {given.times}.", es = "Halla la mediana de {given.times}." }
hints = { en = ["Order the data.", "Find the middle.", "Read the box plot."], es = ["Ordena los datos.", "Halla el centro.", "Lee el diagrama."] }
solution = { en = ["The median is {}."], es = ["La mediana es {}."] }
work = { en = "Read the median line in the box plot.", es = "Lee la línea mediana en el diagrama." }

[[problem]]
id = "s1"
level = "practice"
form = "direct"
answer = "3"
given = { r = 3 }
check = "given.r"
figure = { sign_chart = "x - 3", at = [3] }
text = { en = "Where is x - {given.r} equal to 0?", es = "¿Dónde es x - {given.r} igual a 0?" }
hints = { en = ["Check the sign chart.", "Find 0.", "Write the value."], es = ["Revisa la tabla de signos.", "Halla 0.", "Escribe el valor."] }
solution = { en = ["It is zero at x = {}."], es = ["Es cero en x = {}."] }
work = { en = "Solve x - 3 = 0.", es = "Resuelve x - 3 = 0." }
"""
    pack_path = tmp_path / "plots_bilingual.toml"
    pack_path.write_text(pack_toml, encoding="utf-8")
    bundled_build = ROOT / "plugins" / "teacher-kit" / "scripts" / "build_page.py"
    src_build = ROOT / "src" / "build_page.py"
    for ver in ("A", "B"):
        src_out = tmp_path / f"src_{ver}.html"
        bun_out = tmp_path / f"bun_{ver}.html"
        for script, dest in ((src_build, src_out), (bundled_build, bun_out)):
            done = subprocess.run(
                [sys.executable, str(script), "--version", ver, str(pack_path), "--out", str(dest)],
                cwd=ROOT,
                text=True,
                capture_output=True,
            )
            assert done.returncode == 0, f"{script.name} v{ver}: {done.stdout}\n{done.stderr}"
        src_html = src_out.read_text(encoding="utf-8")
        bun_html = bun_out.read_text(encoding="utf-8")
        assert src_html == bun_html, f"source vs bundled HTML differed for version {ver}"
        for forbidden in ("math_engine.wasm", "math_grader.wasm", "web/core.js", "kit-grader-wasm"):
            assert forbidden not in src_html, f"{forbidden} leaked into Tier 1 version {ver}"
        assert "Some answers were not confirmed" not in src_html, f"checks failed in version {ver}"
        for needle in ("1/2", "√3/2"):
            assert needle in src_html or needle.replace("/", r"\/") in src_html or needle.encode("unicode_escape").decode() in src_html, (ver, needle)


def test_wrong_and_mutated_drawings_fail_closed(engine_cli, tmp_path):
    """Wrong box plot, outlier, sign-chart missing root, invalid plot number, and wrong number-line ray fail closed."""
    base_cases = [
        ("bad_box_plot", {
            "id": "bp", "level": "practice", "form": "direct", "answer": "75",
            "given": {"times": [61, 70, 72, 75, 80, 84, 90]},
            "check": "Data(given.times).median()",
            "key_figure": {"box_plot": [61, 72, 75, 84, 90], "scale": [60, 90]},
            "text": {"en": "Find the median of {given.times}."},
        }, "box plot"),
        ("bad_outlier", {
            "id": "bo", "level": "practice", "form": "direct", "answer": "10, 85",
            "given": {"d": [10, 30, 34, 38, 40, 42, 44, 46, 48, 50, 52, 56, 60, 85]},
            "check": "Data(given.d).outliers()",
            "figure": {"box_plot": [30, 38, 45, 52, 60], "outliers": [10], "scale": [0, 90], "step": 10},
            "text": {"en": "Which scores in {given.d} are outliers?"},
        }, "beyond them"),
        ("bad_ray", {
            "id": "nr", "level": "practice", "form": "direct", "answer": "x > 3", "show_as": "math",
            "check": 'P("x").mul(2).where(">", 6)',
            "figure": {"line": [-5, 5], "labels": "all"},
            "key_figure": {"line": [-5, 5], "labels": "all", "shade": [[3, "left", "closed"]]},
            "text": {"en": "Solve 2x > 6 and graph it."},
        }, "shades"),
    ]
    for name, prob, needle in base_cases:
        raw = json.dumps(_mini_pack([prob]))
        report = _run_cli_pack(engine_cli, raw, tmp_path, name)
        item = _result_by_id(report, prob["id"])
        joined = " ".join(item.get("errors", []) + item.get("doubts", []))
        assert not report["ok"] and needle in joined.lower(), (name, report)

    script = r"""
import { loadMathEngineWasm } from "./src/math_engine.mjs";
const wasm = await loadMathEngineWasm();
const signMissing = wasm.plotValue({ op: "signs", expr: "3x^2 - 6x - 9", at: [-1] });
const badNum = wasm.plotValue({ op: "number", value: "three" });
process.stdout.write(JSON.stringify({ signMissing, badNum }));
"""
    out = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", script], cwd=ROOT, text=True))
    assert out["signMissing"]["ok"] is True and out["signMissing"]["trouble"] is not None
    assert "changes sign" in out["signMissing"]["trouble"]
    assert out["badNum"]["ok"] is False and "not a number" in out["badNum"]["error"]


def test_teaching_verification_pairs_native_and_wasm(engine_cli, tmp_path):
    """Cross-client parity for R1a, R1, R2, R3, R4, and fraction no-op protections."""
    cases = [
        ("circ_sole_given", _mini_pack([_p("c", "Given x = 4, prove x = 4.", prove="x = 4", proof=[["x = 4", "Given"]])]), False),
        ("circ_second_given", _mini_pack([_p("c", "Given 2x + 3 = 11 and x = 4, prove x = 4.", prove="x = 4", proof=[["2x + 3 = 11", "Given"], ["x = 4", "Given"]])]), False),
        ("circ_cosmetic_given", _mini_pack([_p("c", "Given x = 8/2, prove x = 4.", prove="x = 4", proof=[["x = 8/2", "Given"]])]), False),
        ("forward_proof_ok", _mini_pack([_p("c", "Given 2x + 3 = 11, prove x = 4.", prove="x = 4", proof=[["2x + 3 = 11", "Given"], ["2x = 8", "Subtraction by 3"], ["x = 4", "Division by 2"]])]), True),
        ("backward_proof_ok", _mini_pack([_p("c", "Given x = 4, prove 2x + 3 = 11.", prove="2x + 3 = 11", proof=[["x = 4", "Given"], ["2x = 8", "Multiplication by 2"], ["2x + 3 = 11", "Addition by 3"]])]), True),
        ("sym_segments_ok", _mini_pack([_p("c", "Given AB = CD, prove CD = AB.", prove="CD = AB", proof=[["AB = CD", "Given"], ["CD = AB", "Symmetric Property of Equality"]])]), True),
        ("pure_simplification_ok", _mini_pack([_p("c", "Given 2(x + 3) + x = 12, prove 3x + 6 = 12.", prove="3x + 6 = 12", proof=[["2(x + 3) + x = 12", "Given"], ["2x + 6 + x = 12", "Distributive Property"], ["3x + 6 = 12", "Combine like terms"]])]), True),
        ("subst_goal_like_given_ok", _mini_pack([_p("c", "Given y = 2(x + 1), prove y = 2x + 2.", prove="y = 2x + 2", proof=[["y = 2(x + 1)", "Given"], ["y = 2x + 2", "Distributive Property"]])]), True),
        ("cosmetic_parens_rejected", _mini_pack([_p("c", "Given (x) = (4), prove x = 4.", prove="x = 4", proof=[["(x) = (4)", "Given"], ["x = 4", "Simplify"]])]), False),
        ("cosmetic_coeff_one_rejected", _mini_pack([_p("c", "Given 1x = 4, prove x = 4.", prove="x = 4", proof=[["1x = 4", "Given"], ["x = 4", "Simplify"]])]), False),
        ("sym_vague_algebra_rejected", _mini_pack([_p("c", "Given AB = CD, prove CD = AB.", prove="CD = AB", proof=[["AB = CD", "Given"], ["CD = AB", "Algebra"]])]), False),
        ("lin_auto_id_only", {"checker": "dsl", "langs": ["en"], "problem": [{"id": "l", "level": "practice", "form": "direct", "math": {"operation": "isolate", "statement": "x+0=5"}}]}, False),
        ("lin_auto_2x_plus_0", {"checker": "dsl", "langs": ["en"], "problem": [{"id": "l", "level": "practice", "form": "direct", "math": {"operation": "isolate", "statement": "2x+0=6"}}]}, True),
        ("lin_explicit_add_0", {"checker": "dsl", "langs": ["en"], "problem": [{"id": "l", "level": "practice", "form": "direct", "math": {"operation": "isolate", "statement": "3x+2=5", "require_steps": True, "steps": [{"rule": "add", "operand": "0", "after": ["3x+2", "=", "5"]}, {"rule": "subtract", "operand": "2", "after": ["3x", "=", "3"]}, {"rule": "divide", "operand": "3", "after": ["x", "=", "1"]}]}}]}, False),
        ("lin_divide_neg_1", {"checker": "dsl", "langs": ["en"], "problem": [{"id": "l", "level": "practice", "form": "direct", "math": {"operation": "isolate", "statement": "-x=3", "require_steps": True, "steps": [{"rule": "divide", "operand": "-1", "after": ["x", "=", "-3"]}]}}]}, True),
        ("lin_subst_checked", {"checker": "dsl", "langs": ["en", "es"], "problem": [{"id": "l", "level": "practice", "form": "direct", "math": {"operation": "isolate", "statement": "4x=2", "require_steps": True, "steps": [{"rule": "divide", "operand": "4", "after": ["x", "=", "2/4"]}]}}]}, True),
        ("frac_noop_simplest", {"checker": "dsl", "langs": ["en"], "problem": [{"id": "f", "level": "practice", "form": "direct", "given": {"a": 1, "b": 2, "d": 5}, "math": {"operation": "add_like_fractions", "left": ["a", "d"], "right": ["b", "d"], "form": "reduced", "strict": True, "proposal": "let x = Fraction(given.a, given.d)\nlet y = Fraction(given.b, given.d)\n(x + y).simplest()"}}]}, False),
        ("frac_mixed_9_6_ok", {"checker": "dsl", "langs": ["en"], "problem": [{"id": "f", "level": "practice", "form": "direct", "given": {"a": 4, "b": 5, "d": 6}, "math": {"operation": "add_like_fractions", "left": ["a", "d"], "right": ["b", "d"], "form": "mixed", "strict": True, "proposal": "let x = Fraction(given.a, given.d)\nlet y = Fraction(given.b, given.d)\n(x + y).mixed().simplest()"}}]}, True),
    ]
    wasm_out = _run_wasm_batch([(name, json.dumps(pack)) for name, pack, _ in cases])
    for name, pack, expect_ok in cases:
        cli = _run_cli_pack(engine_cli, json.dumps(pack), tmp_path, f"teach_{name}")
        w = wasm_out[name]
        assert cli["ok"] is expect_ok, (name, cli)
        assert w["ok"] is expect_ok, (name, w)
        if name == "lin_auto_2x_plus_0":
            assert [s["rule"] for s in cli["results"][0]["derivation"]["steps"]] == ["divide"]
            assert [s["rule"] for s in w["results"][0]["derivation"]["steps"]] == ["divide"]
        if name == "lin_subst_checked":
            for lang in ("en", "es"):
                assert "4(1/2) = 2" in cli["results"][0]["lesson"]["solution"][lang][0]
                assert "4(1/2) = 2" in w["results"][0]["lesson"]["solution"][lang][0]


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_sign_chart_drawing_checks_and_bundle_parity(tmp_path):
    """Exact sign-chart checks reject incomplete/unverified charts and match source vs bundled scripts."""
    good_toml = """
format_version = 2
grade = 11
langs = ["en"]
cite = { "us-fl.best-math-2025" = ["MA.912.AR.6.5"] }

[title]
en = "Exact Sign Charts"

[[example]]
answer = "1"
given = { a = 1 }
check = "given.a"
text = { en = "Cut the sign chart at every zero and break. Check {given.a}." }
steps = { en = ["Find all zeros.", "Answer: {}."] }

[[problem]]
id = "sc1"
level = "practice"
form = "direct"
answer = "1"
given = { a = 1 }
check = "given.a"
figure = { sign_chart = "(x-1)*(x-1001/1000)*(x+2)", at = ["-2", "1", "1001/1000"] }
text = { en = "Cut the sign chart at every zero and break. Confirm {given.a} zero." }
hints = { en = ["Check each cut.", "Find the sign.", "Confirm all zeros."] }
solution = { en = ["Complete cuts give -, +, -, +. Check {}."] }
work = { en = "Factor and mark all three zeros." }
"""
    good_path = tmp_path / "good_sign.toml"
    good_path.write_text(good_toml, encoding="utf-8")
    src_check = ROOT / "src" / "check_answers.mjs"
    bun_check = ROOT / "plugins" / "teacher-kit" / "scripts" / "check_answers.mjs"
    src_build = ROOT / "src" / "build_page.py"
    bun_build = ROOT / "plugins" / "teacher-kit" / "scripts" / "build_page.py"

    for script in (src_check, bun_check):
        done = subprocess.run(["node", str(script), str(good_path)], cwd=ROOT, text=True, capture_output=True)
        assert done.returncode == 0, f"{script}: {done.stdout}\n{done.stderr}"
        assert "2 of 2 answers confirmed" in done.stdout, done.stdout

    src_out = tmp_path / "src_sign.html"
    bun_out = tmp_path / "bun_sign.html"
    for script, dest in ((src_build, src_out), (bun_build, bun_out)):
        done = subprocess.run([sys.executable, str(script), str(good_path), "--out", str(dest)], cwd=ROOT, text=True, capture_output=True)
        assert done.returncode == 0, f"{script}: {done.stdout}\n{done.stderr}"
    assert src_out.read_text(encoding="utf-8") == bun_out.read_text(encoding="utf-8")

    bad_cases = [
        ("missing_1001", '(x-1)*(x-1001/1000)*(x+2)', '["-2", "1"]', "1.001"),
        ("missing_even", '(x-3)^2', '[]', "zero at 3"),
        ("zero_poly", '0', '[]', "zero everywhere"),
        ("hole", '(x^2 - 1)/(x - 1)', '["-1"]', "no value at 1"),
        ("unverified_tan", 'tan(x)', '[]', "cannot be verified completely"),
    ]
    for name, expr, at_toml, needle in bad_cases:
        extra = ', from = 0, to = "π"' if name == "unverified_tan" else ""
        bad_path = tmp_path / f"{name}.toml"
        bad_path.write_text(
            good_toml.replace(
                'figure = { sign_chart = "(x-1)*(x-1001/1000)*(x+2)", at = ["-2", "1", "1001/1000"] }',
                f'figure = {{ sign_chart = "{expr}", at = {at_toml}{extra} }}',
            ),
            encoding="utf-8",
        )
        for script in (src_check, bun_check):
            done = subprocess.run(["node", str(script), str(bad_path)], cwd=ROOT, text=True, capture_output=True)
            assert done.returncode == 1, f"{name} {script}: {done.stdout}\n{done.stderr}"
            assert needle in (done.stdout + done.stderr), (name, script, done.stdout, done.stderr)


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_unicode_minus_linear_cli_wasm_and_bilingual_bundle_parity(engine_cli, tmp_path):
    """Cross-client CLI/WASM parity for U+2212 in linear statements, steps, operands, reversals, and EN/ES bundles."""
    cases = [
        ("stmt_eq", {"checker": "dsl", "langs": ["en"], "problem": [{"id": "l", "level": "practice", "form": "direct", "math": {"operation": "isolate", "statement": "3x−2=5"}}]}, True, None),
        ("stmt_ineq", {"checker": "dsl", "langs": ["en"], "problem": [{"id": "l", "level": "practice", "form": "direct", "math": {"operation": "isolate", "statement": "−2/3*x≥5/6"}}]}, True, None),
        ("steps_frac", {"checker": "dsl", "langs": ["en", "es"], "problem": [{"id": "l", "level": "practice", "form": "direct", "math": {"operation": "isolate", "statement": "4x−3=−6", "require_steps": True, "steps": [{"rule": "add", "operand": "3", "after": ["4x", "=", "−3"]}, {"rule": "divide", "operand": "4", "after": ["x", "=", "−3/4"]}]}}]}, True, None),
        ("op_uminus_add", {"checker": "dsl", "langs": ["en"], "problem": [{"id": "l", "level": "practice", "form": "direct", "math": {"operation": "isolate", "statement": "3x+2=5", "require_steps": True, "steps": [{"rule": "add", "operand": "−2", "after": ["3x", "=", "3"]}, {"rule": "divide", "operand": "3", "after": ["x", "=", "1"]}]}}]}, True, None),
        ("op_uminus_div_flip", {"checker": "dsl", "langs": ["en", "es"], "problem": [{"id": "l", "level": "practice", "form": "direct", "math": {"operation": "isolate", "statement": "−2x<6", "require_steps": True, "steps": [{"rule": "divide", "operand": "−2", "after": ["x", ">", "−3"]}]}}]}, True, "reverse"),
        ("wrong_no_flip", {"checker": "dsl", "langs": ["en"], "problem": [{"id": "l", "level": "practice", "form": "direct", "math": {"operation": "isolate", "statement": "−2x<6", "require_steps": True, "steps": [{"rule": "divide", "operand": "−2", "after": ["x", "<", "−3"]}]}}]}, False, None),
        ("wrong_arith", {"checker": "dsl", "langs": ["en"], "problem": [{"id": "l", "level": "practice", "form": "direct", "math": {"operation": "isolate", "statement": "3x+2=−4", "require_steps": True, "steps": [{"rule": "subtract", "operand": "2", "after": ["3x", "=", "−2"]}, {"rule": "divide", "operand": "3", "after": ["x", "=", "−2/3"]}]}}]}, False, None),
        ("noop_uminus", {"checker": "dsl", "langs": ["en"], "problem": [{"id": "l", "level": "practice", "form": "direct", "math": {"operation": "isolate", "statement": "3x-2=5x-6", "require_steps": True, "steps": [{"rule": "simplify", "operand": None, "after": ["3x−2", "=", "5x−6"]}, {"rule": "subtract_term", "operand": "3", "after": ["−2", "=", "2x−6"]}, {"rule": "swap", "operand": None, "after": ["2x−6", "=", "−2"]}, {"rule": "add", "operand": "6", "after": ["2x", "=", "4"]}, {"rule": "divide", "operand": "2", "after": ["x", "=", "2"]}]}}]}, False, None),
    ]
    wasm_out = _run_wasm_batch([(name, json.dumps(pack)) for name, pack, _, _ in cases])
    for name, pack, expect_ok, check_word in cases:
        cli = _run_cli_pack(engine_cli, json.dumps(pack), tmp_path, f"uminus_{name}")
        w = wasm_out[name]
        assert cli["ok"] is expect_ok, (name, cli)
        assert w["ok"] is expect_ok, (name, w)
        if expect_ok:
            assert cli["results"][0]["computed"] == w["results"][0]["computed"], (name, cli, w)
            assert cli["results"][0]["derivation"]["steps"] == w["results"][0]["derivation"]["steps"], name
            for step in cli["results"][0]["derivation"]["steps"]:
                assert "−" not in (step.get("operand") or ""), (name, step)
                assert all("−" not in part for part in step["after"]), (name, step)
        if check_word == "reverse":
            assert "negative" in cli["results"][0]["lesson"]["solution"]["en"][0].lower()
            assert "negativo" in cli["results"][0]["lesson"]["solution"]["es"][0].lower()
            assert cli["results"][0]["lesson"]["solution"] == w["results"][0]["lesson"]["solution"]

    bilingual_toml = """
format_version = 2
grade = 8
langs = ["en", "es"]
cite = { "us-fl.best-math-2025" = ["MA.8.AR.2.1"] }

[title]
en = "Inequalities with Unicode Minus"
es = "Desigualdades con menos Unicode"

[[example]]
answer = "1"
given = { a = 1 }
check = "given.a"
text = { en = "Solve x = {given.a}.", es = "Resuelve x = {given.a}." }
steps = { en = ["Read x.", "x = {}."], es = ["Lee x.", "x = {}."] }

[[problem]]
id = "u1"
level = "practice"
form = "direct"
math = { operation = "isolate", statement = "−2x < 6", require_steps = true, steps = [{ rule = "divide", operand = "−2", after = ["x", ">", "−3"] }] }
"""
    p = tmp_path / "uminus_bilingual.toml"
    p.write_text(bilingual_toml, encoding="utf-8")
    src_out = tmp_path / "uminus_src.html"
    bun_out = tmp_path / "uminus_bun.html"
    for script, dest in ((ROOT / "src" / "build_page.py", src_out), (ROOT / "plugins" / "teacher-kit" / "scripts" / "build_page.py", bun_out)):
        done = subprocess.run([sys.executable, str(script), str(p), "--out", str(dest)], cwd=ROOT, text=True, capture_output=True)
        assert done.returncode == 0, f"{script}: {done.stdout}\n{done.stderr}"
    src_html = src_out.read_text(encoding="utf-8")
    assert src_html == bun_out.read_text(encoding="utf-8")
    assert "reverse the inequality" in src_html.lower()
    assert "invierte la desigualdad" in src_html.lower()


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_equation_form_and_remediated_k8_packs_cli_wasm_and_bundle_parity(engine_cli, tmp_path):
    """D1–D4 & D6: CLI/WASM parity on equation response grading, remediated K–8 packs, bundle parity, and matrix labels."""
    def load_pack_json(rel):
        return json.loads(subprocess.check_output([sys.executable, str(ROOT / "src/pack_file.py"), "--json", str(ROOT / rel)], cwd=ROOT, text=True))

    # 1. Check all 4 remediated K-8 packs on native CLI, shipped WASM, source & bundled check_answers.mjs and build_page.py.
    for rel, expected_ok in (
        ("tests/fixtures/k8/MA.3.AR.2.1.toml", True),
        ("tests/fixtures/k8/MA.3.NSO.2.2.toml", True),
        ("tests/fixtures/k8/MA.4.AR.3.2.toml", True),
        ("tests/fixtures/k8/MA.4.GR.1.2.toml", True),
    ):
        pack_path = ROOT / rel
        pack_json = load_pack_json(rel)
        cli = _run_cli_pack(engine_cli, json.dumps(pack_json), tmp_path, pack_path.stem)
        w = _run_wasm_batch([(pack_path.stem, json.dumps(pack_json))])[pack_path.stem]
        assert cli["ok"] is expected_ok and w["ok"] is expected_ok, (rel, cli, w)
        assert len(cli["results"]) == len(w["results"])
        for c_item, w_item in zip(cli["results"], w["results"], strict=True):
            assert c_item["id"] == w_item["id"] and c_item["ok"] == w_item["ok"]
            assert c_item.get("computed") == w_item.get("computed")
            assert c_item.get("doubts") == w_item.get("doubts")

        for script in (ROOT / "src/check_answers.mjs", ROOT / "plugins/teacher-kit/scripts/check_answers.mjs"):
            done = subprocess.run(["node", str(script), str(pack_path)], cwd=ROOT, text=True, capture_output=True)
            assert done.returncode == 0, f"{rel} {script}: {done.stdout}\n{done.stderr}"

        src_out = tmp_path / f"{pack_path.stem}_src.html"
        bun_out = tmp_path / f"{pack_path.stem}_bun.html"
        for script, dest in ((ROOT / "src/build_page.py", src_out), (ROOT / "plugins/teacher-kit/scripts/build_page.py", bun_out)):
            done = subprocess.run([sys.executable, str(script), str(pack_path), "--out", str(dest)], cwd=ROOT, text=True, capture_output=True)
            assert done.returncode == 0, f"{rel} {script}: {done.stdout}\n{done.stderr}"
        assert src_out.read_text(encoding="utf-8") == bun_out.read_text(encoding="utf-8"), rel

    # 2. Native `math-engine grade` checks on MA.3.AR.2.1 (with rule) and ordinary equation (no rule).
    #    Cross-client CLI/WASM/browser parity lives in tests/test_grader_correctness.py (per tests/test_tiers.py).
    ar21 = load_pack_json("tests/fixtures/k8/MA.3.AR.2.1.toml")
    ar21_rep = _run_cli_pack(engine_cli, json.dumps(ar21), tmp_path, "ar21_grade")
    plain_ar21 = json.loads(json.dumps(ar21))
    plain_ar21["problem"][0].pop("response")

    grade_cases = []
    for pid, attempts in (
        ("rows", [("6n=24", "right"), ("n*6=24", "right"), ("6 × n = 24", "right"), ("24=6n", "right"), ("n=4", "equation"), ("n=24/6", "equation"), ("12n=48", "equation"), ("6n-24=0", "equation"), ("4", "notYet"), ("24n=6", "notYet")]),
        ("boxes", [("5n=30", "right"), ("n*5=30", "right"), ("30=5n", "equation"), ("n=6", "equation"), ("10n=60", "equation"), ("6", "notYet")]),
        ("bags", [("12n=36", "right"), ("36=12n", "right"), ("n=3", "equation"), ("24n=72", "equation"), ("3", "notYet")]),
    ):
        prob = next(p for p in ar21["problem"] if p["id"] == pid)
        res = _result_by_id(ar21_rep, pid)
        for typed, expected in attempts:
            grade_cases.append((pid, prob, res, typed, expected))
    rows_plain = plain_ar21["problem"][0]
    rows_res = _result_by_id(ar21_rep, "rows")
    for typed in ("n=4", "12n=48", "24=6n"):
        grade_cases.append(("rows_plain", rows_plain, rows_res, typed, "right"))

    for name, prob, res, typed, expected in grade_cases:
        req = {"problem": prob, "typed": typed, "options": {"language": "en", "sourceLanguage": "en", "result": res}}
        cli_out = json.loads(
            subprocess.check_output([str(engine_cli), "grade", "-"], input=json.dumps(req), cwd=ROOT, text=True)
        )
        assert cli_out["grade"] == expected, (name, typed, cli_out, expected)


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_region_match_and_equation_key_tie_cli_wasm_and_bundle_parity(engine_cli, tmp_path):
    """S1 & Redteam F1: exact Rust region_match parity (CLI == WASM) + strict-boundary mutant caught by source & bundled check_answers.mjs; altered equation keys refused."""
    # 1. S1 CLI == WASM parity for `plot region_match`.
    region_cases = [
        (["y <= 2x + 1"], [r"y \le 2x + 1"], True, True, None),
        (["2x + 1 >= y"], [r"y \le 2x + 1"], True, True, None),
        (["2y <= 4x + 2"], [r"y \le 2x + 1"], True, True, None),
        (["-y >= -2x - 1"], [r"y \le 2x + 1"], True, True, None),
        (["y < 2x + 1"], [r"y \le 2x + 1"], True, False, "strictness"),
        (["y <= 2x + 1"], ["y < 2x + 1"], True, False, "strictness"),
        (["y >= 2x + 1"], [r"y \le 2x + 1"], True, False, "side"),
        (["y <= 2x + 100"], [r"y \le 2x + 1"], True, False, "boundary"),
        (["y < 2x + 1", "x >= 0"], [r"y \le 2x + 1, x \ge 0"], True, False, "strictness"),
        (["y <= x^2"], [r"y \le x^2"], True, True, None),
        (["y <= x^2 + 1.01"], [r"y \le x^2 + 1"], False, False, None),
        (["y <= 2x + 1", "y < 2x + 1"], ["y < 2x + 1"], True, False, "strictness"),
    ]
    reqs = [{"op": "region_match", "drawn": d, "answer": a} for d, a, *_ in region_cases]
    node_js = (
        'import {loadMathEngineWasm} from "./src/math_engine.mjs";\n'
        'const wasm = await loadMathEngineWasm();\n'
        'const reqs = JSON.parse(process.argv[1]);\n'
        'process.stdout.write(JSON.stringify(reqs.map((r) => wasm.plotValue(r))));'
    )
    wasm_outs = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", node_js, json.dumps(reqs)], cwd=ROOT, text=True))
    for (drawn, answer, want_sup, want_mat, want_kind), req, w in zip(region_cases, reqs, wasm_outs, strict=True):
        cli = json.loads(subprocess.check_output([str(engine_cli), "plot", "-"], input=json.dumps(req), cwd=ROOT, text=True))
        assert cli == w, (drawn, answer, cli, w)
        assert cli["ok"] is True
        assert cli["supported"] is want_sup, (drawn, answer, cli)
        assert cli["matches"] is want_mat, (drawn, answer, cli)
        assert cli.get("kind") == want_kind, (drawn, answer, cli)

    # 1b. R2/R3 windowed linear polygon + nonlinear region_match CLI == WASM parity.
    r23_cases = [
        (["5x + 3y <= 60", "x >= 0", "y >= 0"], [r"5x + 3y \le 60"], [[0, 14], [0, 22]], True, True, None),
        (["5x + 3y < 60", "x >= 0", "y >= 0"], [r"5x + 3y \le 60"], [[0, 14], [0, 22]], True, False, "strictness"),
        (["5x + 3y <= 60", "x > 0", "y > 0"], [r"5x + 3y \le 60"], [[0, 14], [0, 22]], True, False, "strictness"),
        (["y < 2x + 1", "y < 100"], [r"y \le 2x + 1"], [[-5, 5], [-5, 5]], True, False, "strictness"),
        (["y < x^2 + 1"], [r"y \le x^2 + 1"], [[-5, 5], [-5, 5]], True, False, "strictness"),
        (["y <= x^2 + 1.01"], [r"y \le x^2 + 1"], [[-5, 5], [-5, 5]], False, False, None),
        # Visible-boundary parity: extra/missing/wrong-style vs off-window, clipped axes, redundant multi-constraint answers.
        (["y <= 2x + 1", "y <= 2x + 3"], [r"y \le 2x + 1"], [[-5, 5], [-5, 5]], True, False, "boundary"),
        (["y <= 2x + 1", "y < 2x + 3"], [r"y \le 2x + 1"], [[-5, 5], [-5, 5]], True, False, "boundary"),
        (["y <= 2x + 1", "y < x + 8"], [r"y \le 2x + 1"], [[-5, 5], [-5, 5]], True, False, "boundary"),
        (["5x + 3y <= 60", "x >= 0", "y >= 0", "x < 13"], [r"5x + 3y \le 60"], [[0, 14], [0, 22]], True, False, "boundary"),
        (["y <= 2x + 1"], ["y <= 2x + 1", "y <= 2x + 3"], [[-5, 5], [-5, 5]], True, False, "boundary"),
        (["y <= 2x + 1", "y < 2x + 3"], ["y <= 2x + 1", "y <= 2x + 3"], [[-5, 5], [-5, 5]], True, False, "strictness"),
        (["y <= 2x + 1", "y < 2x + 1"], ["y < 2x + 1"], [[-5, 5], [-5, 5]], True, False, "strictness"),
        (["y <= 2x + 1", "x < 7"], [r"y \le 2x + 1"], [[-5, 5], [-5, 5]], True, True, None),
        (["y <= 2x + 1", "x >= -5"], [r"y \le 2x + 1"], [[-5, 5], [-5, 5]], True, True, None),
        (["5x + 3y <= 60", "x <= 13", "x >= 0", "y >= 0"], ["5x + 3y <= 60", "x <= 13"], [[0, 14], [0, 22]], True, True, None),
    ]
    r23_reqs = [{"op": "region_match", "drawn": d, "answer": a, "window": win} for d, a, win, *_ in r23_cases]
    r23_wasm = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", node_js, json.dumps(r23_reqs)], cwd=ROOT, text=True))
    for (drawn, answer, win, want_sup, want_mat, want_kind), req, w in zip(r23_cases, r23_reqs, r23_wasm, strict=True):
        cli = json.loads(subprocess.check_output([str(engine_cli), "plot", "-"], input=json.dumps(req), cwd=ROOT, text=True))
        assert cli == w, (drawn, answer, win, cli, w)
        assert cli["supported"] is want_sup and cli["matches"] is want_mat and cli.get("kind") == want_kind, (drawn, answer, cli)

    # 2. Strict-boundary key_figure mutant caught by BOTH source & bundled check_answers.mjs.
    mutant_pack = tmp_path / "strict_region_mutant.toml"
    mutant_pack.write_text(
        '''format_version = 2
checker = "dsl"
example = false
grade = 9
langs = ["en"]

[title]
en = "Linear inequality region"

[[problem]]
id = "r1"
level = "practice"
form = "direct"
answer = "y \\\\le 2x + 1"
show_as = "math"
check = 'Inequality(Line(Point(0, 1), 2), "<=")'
figure = { plane = [[-4, 4], [-4, 6]], step = [1, 1] }
key_figure = { plane = [[-4, 4], [-4, 6]], step = [1, 1], shade = [{ where = ["y < 2x + 1"] }] }
text = { en = "Graph \\\\(y \\\\le 2x + 1\\\\)." }
work = { en = "Draw the boundary and shade." }
hints = { en = ["Find the intercept.", "Use the slope.", "Check the boundary line."] }
solution = { en = ["Solid boundary with lower half-plane shaded.", "Answer: {}."] }
''',
        encoding="utf-8",
    )
    for script in (ROOT / "src/check_answers.mjs", ROOT / "plugins/teacher-kit/scripts/check_answers.mjs"):
        done = subprocess.run(["node", str(script), str(mutant_pack)], cwd=ROOT, text=True, capture_output=True)
        assert done.returncode == 1, f"{script}: {done.stdout}\n{done.stderr}"
        assert "dashed (< or >) instead of solid" in done.stdout + done.stderr, done.stdout + done.stderr

    # 2b. Extra-dashed-line visible boundary mutants on region and tickets caught by source & bundled check_answers.mjs.
    graphs_src = (ROOT / "tests/fixtures/graphs_pack.toml").read_text(encoding="utf-8")
    r_extra = tmp_path / "region_extra_dashed.toml"
    r_extra.write_text(
        graphs_src.replace(
            'figure = { plane = [[-5, 5], [-5, 5]], shade = [{ where = ["y {given.side} {given.m}x + {given.b}"] }] }',
            'figure = { plane = [[-5, 5], [-5, 5]], shade = [{ where = ["y {given.side} {given.m}x + {given.b}"] }] }\n'
            'key_figure = { plane = [[-5, 5], [-5, 5]], shade = [{ where = ["y <= 2x + 1", "y < 2x + 3"] }] }',
            1,
        ),
        encoding="utf-8",
    )
    t_extra = tmp_path / "tickets_extra_dashed.toml"
    t_extra.write_text(
        graphs_src.replace(
            'key_figure = { plane = [[0, 14], [0, 22]], step = [2, 2], axes = ["Adult tickets", "Child tickets"], shade = [{ where = ["{}"] }] }',
            'key_figure = { plane = [[0, 14], [0, 22]], step = [2, 2], axes = ["Adult tickets", "Child tickets"], shade = [{ where = ["5x + 3y <= 60", "x >= 0", "y >= 0", "x < 13"] }] }',
            1,
        ),
        encoding="utf-8",
    )
    for mp in (r_extra, t_extra):
        for script in (ROOT / "src/check_answers.mjs", ROOT / "plugins/teacher-kit/scripts/check_answers.mjs"):
            done = subprocess.run(["node", str(script), str(mp)], cwd=ROOT, text=True, capture_output=True)
            assert done.returncode == 1, f"{mp.name} {script}: {done.stdout}\n{done.stderr}"
            assert "extra visible boundary line" in done.stdout + done.stderr, done.stdout + done.stderr

    # 3. Redteam F1: altered-quantity equation keys refused on CLI, WASM, and both check_answers.mjs copies.
    base_eq = json.loads(subprocess.check_output([sys.executable, str(ROOT / "src/pack_file.py"), "--json", str(ROOT / "tests/fixtures/k8/MA.3.AR.2.1.toml")], cwd=ROOT, text=True))
    for bad_ans in ("3n = 12", "12n = 48"):
        altered = json.loads(json.dumps(base_eq))
        altered["problem"][0]["answer"] = bad_ans
        cli = _run_cli_pack(engine_cli, json.dumps(altered), tmp_path, f"eq_{bad_ans.replace(' ', '')}")
        w = _run_wasm_batch([("eq", json.dumps(altered))])["eq"]
        assert cli["ok"] is False and w["ok"] is False, (bad_ans, cli, w)
        assert cli["results"][0]["ok"] is False and w["results"][0]["ok"] is False

    # Valid equivalent with side="right" passes even when check writes product on the left.
    good_eq = json.loads(json.dumps(base_eq))
    good_eq["problem"][0]["answer"] = "24 = 6n"
    good_eq["problem"][0]["response"]["side"] = "right"
    cli_ok = _run_cli_pack(engine_cli, json.dumps(good_eq), tmp_path, "eq_right_ok")
    w_ok = _run_wasm_batch([("eq", json.dumps(good_eq))])["eq"]
    assert cli_ok["ok"] is True and w_ok["ok"] is True, (cli_ok, w_ok)

    bad_toml = tmp_path / "altered_3n_12.toml"
    bad_toml.write_text(
        (ROOT / "tests/fixtures/k8/MA.3.AR.2.1.toml").read_text(encoding="utf-8").replace("answer = '6n = 24'", "answer = '3n = 12'", 1),
        encoding="utf-8",
    )
    for script in (ROOT / "src/check_answers.mjs", ROOT / "plugins/teacher-kit/scripts/check_answers.mjs"):
        done = subprocess.run(["node", str(script), str(bad_toml)], cwd=ROOT, text=True, capture_output=True)
        assert done.returncode == 1, f"{script}: {done.stdout}\n{done.stderr}"

    # 4. S5: slope_intercept & proportional author-key validation parity across CLI and WASM.
    s5_si = json.loads(subprocess.check_output([sys.executable, str(ROOT / "src/pack_file.py"), "--json", str(ROOT / "tests/fixtures/k8/MA.8.AR.3.3.toml")], cwd=ROOT, text=True))
    s5_prop = json.loads(subprocess.check_output([sys.executable, str(ROOT / "src/pack_file.py"), "--json", str(ROOT / "tests/fixtures/k8/MA.7.AR.4.4.toml")], cwd=ROOT, text=True))
    s5_cases = [
        ("si_ok", s5_si, True),
        ("prop_ok", s5_prop, True),
    ]
    si_bad_form = json.loads(json.dumps(s5_si))
    si_bad_form["problem"][0]["answer"] = "2x - y = -3"
    s5_cases.append(("si_bad_form", si_bad_form, False))
    si_bad_side = json.loads(json.dumps(s5_si))
    si_bad_side["problem"][3]["answer"] = "3x - 2 = y"
    s5_cases.append(("si_bad_side", si_bad_side, False))
    si_bad_neg_group = json.loads(json.dumps(s5_si))
    si_bad_neg_group["problem"][2]["answer"] = "y = -(3x - 4)"
    s5_cases.append(("si_bad_neg_group", si_bad_neg_group, False))
    prop_bad_var = json.loads(json.dumps(s5_prop))
    prop_bad_var["problem"][0]["answer"] = "x = y/7"
    s5_cases.append(("prop_bad_var", prop_bad_var, False))
    wasm_s5 = _run_wasm_batch([(name, json.dumps(obj)) for name, obj, _ in s5_cases])
    for name, obj, want_ok in s5_cases:
        cli = _run_cli_pack(engine_cli, json.dumps(obj), tmp_path, f"s5_{name}")
        w = wasm_s5[name]
        assert cli["ok"] is want_ok and w["ok"] is want_ok, (name, want_ok, cli, w)


def test_result_identity_collisions_blocked_and_noncollisions_allowed(engine_cli, tmp_path):
    """D1: example/example2 and generated result ID collisions fail across Python, CLI, WASM, and --page."""
    def _ex(eggs: int, ans: str) -> dict:
        return {
            "answer": ans,
            "check": f'let groups = {eggs} / 3\nkeep("groups", groups)\ngroups * 2',
            "text": {"en": f"A recipe uses 2 cups for every 3 eggs. How many cups go with {eggs} eggs?"},
            "steps": {"en": ["There are {kept.groups} groups of eggs.", "Each takes 2 cups."]},
        }

    def _prob(pid: str, ans: str, check: str, *, form: str = "direct", groups: int | None = None, **extra) -> dict:
        sol = ["There are {kept.groups} groups, so {}."] if groups is not None else ["Work it out.", "The answer is {}."]
        return {
            "id": pid, "level": "practice", "form": form, "answer": ans, "check": check,
            "text": {"en": f"Compute {pid}: {check}?" if groups is None else "There are 24 eggs in groups of 3. Each group takes 2 cups. How many cups?"},
            "hints": {"en": ["Look at the numbers.", "Think of the operation.", "Work it out."]},
            "work": {"en": "Show it."}, "solution": {"en": sol}, **extra,
        }

    def _multi(pid: str) -> dict:
        return {
            "id": pid, "level": "practice", "form": "direct",
            "text": {"en": f"Parts of {pid}."},
            "hints": {"en": ["Look.", "Think.", "Solve."]},
            "work": {"en": "Show it."},
            "solution": {"en": ["Parts are {answer.a} and {answer.b}."]},
            "part": [
                {"answer": "4", "check": "2 + 2", "text": {"en": "2 + 2?"}},
                {"answer": "6", "check": "3 + 3", "text": {"en": "3 + 3?"}},
            ],
        }

    def _pack(example, problems: list[dict]) -> dict:
        return {
            "checker": "dsl", "grade": 6, "langs": ["en"],
            "title": {"en": "T"}, "example": example, "problem": problems,
        }

    def _write_toml_and_load(name: str, obj: dict) -> dict:
        lines = [
            "format_version = 2",
            'checker = "dsl"',
            f'grade = {obj["grade"]}',
            f'langs = {json.dumps(obj["langs"])}',
        ]
        ex = obj["example"]
        if ex is False:
            lines.append("example = false")
        lines.append('[title]\nen = "T"')
        if isinstance(ex, list):
            for one in ex:
                lines.append("[[example]]")
                lines.append(f'answer = "{one["answer"]}"')
                lines.append(f"check = '''\n{one['check']}\n'''")
                lines.append(f'[example.text]\nen = {json.dumps(one["text"]["en"])}')
                lines.append(f'[example.steps]\nen = {json.dumps(one["steps"]["en"])}')
        elif ex is not False:
            lines.append("[example]")
            lines.append(f'answer = "{ex["answer"]}"')
            lines.append(f"check = '''\n{ex['check']}\n'''")
            lines.append(f'[example.text]\nen = {json.dumps(ex["text"]["en"])}')
            lines.append(f'[example.steps]\nen = {json.dumps(ex["steps"]["en"])}')
        for p in obj["problem"]:
            lines.append("[[problem]]")
            for k in ("id", "level", "form"):
                lines.append(f'{k} = {json.dumps(p[k])}')
            if "part" in p:
                lines.append(f'[problem.text]\nen = {json.dumps(p["text"]["en"])}')
                lines.append(f'[problem.hints]\nen = {json.dumps(p["hints"]["en"])}')
                lines.append(f'[problem.work]\nen = {json.dumps(p["work"]["en"])}')
                lines.append(f'[problem.solution]\nen = {json.dumps(p["solution"]["en"])}')
                for part in p["part"]:
                    lines.append("[[problem.part]]")
                    lines.append(f'answer = {json.dumps(part["answer"])}')
                    lines.append(f'check = {json.dumps(part["check"])}')
                    lines.append(f'[problem.part.text]\nen = {json.dumps(part["text"]["en"])}')
            else:
                lines.append(f'answer = {json.dumps(p["answer"])}')
                lines.append(f"check = '''\n{p['check']}\n'''")
                if "given" in p:
                    lines.append(f"given = {{ a = {p['given']['a']} }}")
                lines.append(f'[problem.text]\nen = {json.dumps(p["text"]["en"])}')
                lines.append(f'[problem.hints]\nen = {json.dumps(p["hints"]["en"])}')
                lines.append(f'[problem.work]\nen = {json.dumps(p["work"]["en"])}')
                lines.append(f'[problem.solution]\nen = {json.dumps(p["solution"]["en"])}')
                if "version" in p:
                    for v in p["version"]:
                        lines.append("[[problem.version]]")
                        lines.append(f'answer = {json.dumps(v["answer"])}')
                        lines.append(f"given = {{ a = {v['given']['a']} }}")
        path = tmp_path / f"{name}.toml"
        path.write_text("\n".join(lines) + "\n", encoding="utf-8")
        return pack_file.load(path)

    def _run_page(raw_json: str) -> dict:
        proc = subprocess.run(
            ["node", str(ROOT / "src/check_answers.mjs"), "--page"],
            input=raw_json, cwd=ROOT, text=True, capture_output=True, check=True,
        )
        return json.loads(proc.stdout)

    # 1. Python authoring rejects actual collisions and accepts noncollision IDs.
    py_neg = [
        ("py_coll_example", _pack(_ex(15, "10"), [_prob("example", "16", 'let groups = 24 / 3\nkeep("groups", groups)\ngroups * 2', groups=8)]), "collides with the worked example"),
        ("py_coll_example2", _pack([_ex(15, "10"), _ex(18, "12")], [_prob("example2", "16", "8 * 2")]), "collides with worked example 2"),
        ("py_coll_multi_example", _pack(_ex(15, "10"), [_multi("example")]), "collides with the worked example"),
        ("py_dup_p1", _pack(False, [_prob("p1", "4", "2 + 2"), _prob("p1", "5", "2 + 3", form="missing")]), "share the id p1"),
    ]
    for name, obj, pattern in py_neg:
        with pytest.raises(pack_file.PackError, match=pattern):
            _write_toml_and_load(name, obj)

    py_pos = [
        ("ok_p9", _pack(_ex(15, "10"), [
            _prob("p9", "16", 'let groups = 24 / 3\nkeep("groups", groups)\ngroups * 2', groups=8),
            _prob("m1", "12", "7 + 5", form="missing"),
            _prob("m2", "14", "9 + 5", form="backwards"),
        ])),
        ("ok_false_example", _pack(False, [_prob("example", "4", "2 + 2"), _prob("example2", "6", "3 + 3", form="missing")])),
        ("ok_one_ex_example2", _pack(_ex(15, "10"), [_prob("example2", "6", "3 + 3")])),
        ("ok_one_ex_multi_example2", _pack(_ex(15, "10"), [_multi("example2")])),
        ("ok_two_ex_example3", _pack([_ex(15, "10"), _ex(18, "12")], [_prob("example3", "6", "3 + 3")])),
    ]
    for name, obj in py_pos:
        loaded = _write_toml_and_load(name, obj)
        assert loaded["problem"], name

    # 2. Direct JSON (bypassing Python) across CLI validate, CLI pack, shipped WASM, and --page.
    neg_direct = [
        ("coll_example", _pack(_ex(15, "10"), [
            _prob("example", "16", 'let groups = 24 / 3\nkeep("groups", groups)\ngroups * 2', groups=8),
            _prob("m1", "12", "7 + 5", form="missing"),
            _prob("m2", "14", "9 + 5", form="backwards"),
        ]), "collides with a worked example"),
        ("coll_example2", _pack([_ex(15, "10"), _ex(18, "12")], [_prob("example2", "16", "8 * 2")]), "collides with a worked example"),
        ("coll_multi_example", _pack(_ex(15, "10"), [_multi("example")]), "collides with a worked example"),
        ("dup_p1", _pack(False, [_prob("p1", "4", "2 + 2"), _prob("p1", "5", "2 + 3", form="missing")]), "duplicate problem id 'p1'"),
        ("multipart_p1_dot_a", _pack(False, [_multi("p1"), _prob("p1.a", "4", "2 + 2", form="missing")]), "duplicate generated result id 'p1.a'"),
        ("versioned_example", _pack(_ex(15, "10"), [_prob("example", "4", "given.a + 2", given={"a": 2}, version=[{"given": {"a": 3}, "answer": "5"}])]), "collides with a worked example"),
    ]
    wasm_neg = _run_wasm_batch([(name, json.dumps(obj)) for name, obj, _ in neg_direct])
    for name, obj, pattern in neg_direct:
        raw = json.dumps(obj)
        val = _run_cli_validate(engine_cli, raw, tmp_path, f"val_{name}")
        assert val["ok"] is False and pattern in val["output"], (name, val)
        cli_p = _run_cli_pack(engine_cli, raw, tmp_path, f"pack_{name}")
        assert cli_p["ok"] is False and any(pattern in e for e in cli_p["schema_errors"]), (name, cli_p)
        assert wasm_neg[name]["ok"] is False and any(pattern in e for e in wasm_neg[name]["schema_errors"]), (name, wasm_neg[name])
        page = _run_page(raw)
        assert page["ok"] is False and page["page"]["status"] == "failed", (name, page["ok"], page["page"]["status"])
        assert "8 groups of eggs" not in page["page"]["modes"]["en"]["worksheet"], name

    # 3. Positive end-to-end: p9 prints 5 groups in worked example and 8 groups in key; noncollisions pass.
    p9_raw = json.dumps(py_pos[0][1])
    assert _run_cli_validate(engine_cli, p9_raw, tmp_path, "val_ok_p9")["ok"] is True
    p9_page = _run_page(p9_raw)
    assert p9_page["ok"] is True and p9_page["page"]["status"] == "ok", p9_page["said"]
    assert "There are 5 groups of eggs." in p9_page["page"]["modes"]["en"]["worksheet"]
    assert "There are 8 groups of eggs." not in p9_page["page"]["modes"]["en"]["worksheet"]
    assert "There are 8 groups" in p9_page["page"]["modes"]["en"]["key"]

    for name, obj in (py_pos[1], py_pos[2]):
        raw = json.dumps(obj)
        assert _run_cli_validate(engine_cli, raw, tmp_path, f"val_{name}")["ok"] is True, name
        page = _run_page(raw)
        assert page["ok"] is True and page["page"]["status"] == "ok", (name, page["said"])

    # 4. Defense in depth: web/view.js refuses status="ok" on duplicate result IDs.
    dup_view_out = json.loads(_run_node(
        'import {createRequire} from "node:module";\n'
        'const V = createRequire(import.meta.url)("./web/view.js");\n'
        'const pack = {format_version:2, langs:["en"], grade:6, title:{en:"T"}, example:false, problem:[{id:"p1", level:"practice", form:"direct", answer:"4", check:"2+2", text:{en:"2+2?"}, hints:{en:["a","b","c"]}, work:{en:"w"}, solution:{en:["{}"]}}]};\n'
        'const res = [{id:"p1", ok:true, notes:[], doubts:[]}, {id:"p1", ok:true, notes:[], doubts:[]}];\n'
        'process.stdout.write(JSON.stringify(V.page(pack, res, {}).status));'
    ))
    assert dup_view_out == "failed", dup_view_out


def test_key_plots_d2_d3_rendered_pack_contracts(tmp_path):
    """End-to-end check_answers.mjs and --page contracts for key points, curves, lines, and helpers (D2/D3)."""
    def _toml_pack(name: str, *, text: str, answer: str, check: str, figure: str, key_figure: str, solution: str = '["Work it out.", "The answer is {}."]') -> tuple[Path, str]:
        src = (
            'format_version = 2\n'
            'langs = ["en"]\n'
            'grade = 8\n'
            'checker = "dsl"\n'
            'example = false\n'
            '[title]\nen = "Key Plot Contract"\n'
            '[[problem]]\n'
            'id = "q"\nlevel = "practice"\nform = "direct"\nshow_as = "math"\n'
            f'answer = {json.dumps(answer)}\n'
            f'check = {json.dumps(check)}\n'
            f'figure = {figure}\n'
            f'key_figure = {key_figure}\n'
            f'[problem.text]\nen = {json.dumps(text)}\n'
            '[problem.hints]\nen = ["Look.", "Think.", "Check."]\n'
            '[problem.work]\nen = "Show it."\n'
            f'[problem.solution]\nen = {solution}\n'
            '[[problem]]\nid = "m1"\nlevel = "practice"\nform = "missing"\nanswer = "4"\ncheck = "2 + 2"\n'
            '[problem.text]\nen = "What is 2 + 2?"\n[problem.hints]\nen = ["a", "b", "c"]\n[problem.work]\nen = "w"\n[problem.solution]\nen = ["{}"]\n'
            '[[problem]]\nid = "m2"\nlevel = "practice"\nform = "backwards"\nanswer = "6"\ncheck = "3 + 3"\n'
            '[problem.text]\nen = "What is 3 + 3?"\n[problem.hints]\nen = ["a", "b", "c"]\n[problem.work]\nen = "w"\n[problem.solution]\nen = ["{}"]\n'
        )
        path = tmp_path / f"{name}.toml"
        path.write_text(src, encoding="utf-8")
        return path, json.dumps(pack_file.load(path))

    pts_base = dict(
        text="Reflect A(1, 2) and B(3, 4) over the y-axis. Write the two new points and plot them.",
        answer="(-1, 2), (-3, 4)",
        check="[Point(0 - 1, 2), Point(0 - 3, 4)]",
        figure="{ plane = [[-5, 5], [-5, 8]] }",
    )
    line_base = dict(
        text="A line has slope 2 and meets the y axis at 1. Write its equation and graph it.",
        answer="y = 2x + 1",
        check="Line(Point(0, 1), 2)",
        figure="{ plane = [[-5, 5], [-5, 8]] }",
    )
    cases = [
        ("d2_right", {**pts_base, "key_figure": "{ plane = [[-5, 5], [-5, 8]], points = [[-1, 2], [-3, 4]] }"}, 0, "ok", None),
        ("d2_none", {**pts_base, "key_figure": "{ plane = [[-5, 5], [-5, 8]], points = [] }"}, 0, "ok", None),
        ("d2_origin_helper", {**pts_base, "key_figure": '{ plane = [[-5, 5], [-5, 8]], points = [[0, 0, "O"]] }'}, 0, "ok", None),
        ("d2_lone_wrong", {**pts_base, "key_figure": "{ plane = [[-5, 5], [-5, 8]], points = [[-3, 2]] }"}, 1, "FAIL", "not one of the answer's points"),
        ("d2_extra_wrong", {**pts_base, "key_figure": "{ plane = [[-5, 5], [-5, 8]], points = [[-1, 2], [-3, 4], [-1, 4]] }"}, 1, "FAIL", "(-1, 4)"),
        ("d2_dup_hides_missing", {**pts_base, "key_figure": "{ plane = [[-5, 5], [-5, 8]], points = [[-1, 2], [-1, 2]] }"}, 1, "FAIL", "more than once"),
        ("d2_partial", {**pts_base, "key_figure": "{ plane = [[-5, 5], [-5, 8]], points = [[-1, 2]] }"}, 1, "look", "only 1 of the 2"),
        ("d3_two_curves_one_wrong", {**line_base, "key_figure": '{ plane = [[-5, 5], [-5, 8]], curves = [{ fn = "2x + 1" }, { fn = "x" }] }'}, 1, "look", "also draws y = x"),
        ("d3_two_lines_one_wrong", {**line_base, "key_figure": "{ plane = [[-5, 5], [-5, 8]], lines = [[0, 1, 2, 5], [0, 0, 1, 1]] }"}, 1, "look", "also draws y = x"),
        ("d3_two_curves_both_wrong", {**line_base, "key_figure": '{ plane = [[-5, 5], [-5, 8]], curves = [{ fn = "x + 1" }, { fn = "x" }] }'}, 1, "FAIL", "none of them is the answer"),
        ("d3_companion_in_solution", {**line_base, "solution": r'["Compare with \\(y = x\\).", "The answer is {}."]', "key_figure": '{ plane = [[-5, 5], [-5, 8]], curves = [{ fn = "2x + 1" }, { fn = "x" }] }'}, 0, "ok", None),
        ("d3_piecewise_valid", {
            "text": "Graph the equation.",
            "answer": "y = |x|",
            "check": 'if 1 == 1 { "y = |x|" } else { "" }',
            "figure": "{ plane = [[-5, 5], [-5, 5]] }",
            "key_figure": '{ plane = [[-5, 5], [-5, 5]], curves = [{ fn = "-x", to = 0 }, { fn = "x", from = 0 }] }',
        }, 0, "ok", None),
    ]
    for name, kwargs, expect_rc, expect_tag, expect_sub in cases:
        path, raw_json = _toml_pack(name, **kwargs)
        cli = subprocess.run(["node", str(ROOT / "src/check_answers.mjs"), str(path)], cwd=ROOT, text=True, capture_output=True)
        assert cli.returncode == expect_rc, (name, cli.returncode, cli.stdout, cli.stderr)
        assert f"  {expect_tag} " in cli.stdout, (name, expect_tag, cli.stdout)
        if expect_sub:
            assert expect_sub in cli.stdout, (name, expect_sub, cli.stdout)
        page_proc = subprocess.run(
            ["node", str(ROOT / "src/check_answers.mjs"), "--page"],
            input=raw_json, cwd=ROOT, text=True, capture_output=True, check=True,
        )
        page = json.loads(page_proc.stdout)
        assert page["ok"] is (expect_rc == 0), (name, page["ok"], page["said"])
        assert (page["page"]["status"] == "ok") is (expect_rc == 0), (name, page["page"]["status"])
