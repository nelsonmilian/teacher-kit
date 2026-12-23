"""Phase 4 data-only synthetic framework & second-edition onboarding test suite.

Verifies without touching any production files or monkeypatching any framework registry:
1. Lossless, collision-safe canonical identities and filenames + path/JSON/catalog security guards
   + shared band formatting (9-12 -> 9–12, Pre-Calculus preserved, missing grade, non-English courses).
2. Data-only onboarding of `us-zz.synth-math-2026` (text_on_pages=False) and a second edition
   `us-zz.synth-math-2027` (text_on_pages=True) sharing identical tricky codes
   (`A:B`, `A/B`, `A_B`, `β`, `É/α`, plus practice `PR:1`, missing-grade `NG:1`,
   `Pre-Calculus` `PC:1`, and non-English `Cálculo I` `CL:1`):
   - Stage 1: catalog JSON + index.json only (no evidence, licensing, fresh & reused exports).
   - Stage 2: pure convention data files only (no manifest) — real build_page (Tier 1 & --on-screen),
     standards.checked_index in both KIT_ANSWER_BOX modes, verification_matrix build/export in fresh
     and reused folders switching between 2026 and 2027.
   - Stage 3: complete second-edition isolation + edition mismatch refusal in manifest.
3. Per-framework fingerprinting isolation vs shared control / grader asset invalidation.
"""
from __future__ import annotations

import copy
import csv
import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
sys.path.insert(0, str(ROOT / "tools"))
sys.path.insert(0, str(ROOT / "tools" / "standard_audit"))

import build_map  # noqa: E402
import build_page  # noqa: E402
import contract  # noqa: E402
import discovery  # noqa: E402
import examples as audit_examples  # noqa: E402
import lookup  # noqa: E402
import standards as audit_standards  # noqa: E402
import verification_matrix as matrix  # noqa: E402

FW26 = "us-zz.synth-math-2026"
FW27 = "us-zz.synth-math-2027"
FW_OTHER = "us-yy.other-math-2026"

TRICKY_CODES = ("A:B", "A/B", "A_B", "β", "É/α")
NFD_E_ALPHA = "E\u0301/α"

MATRIX_CSV_FILES = {
    "matrix.csv": ("code", "grade", "strand", "standard", "summary", "page", "topicCount",
                   *matrix.FORMS, "reviewForms"),
    "grades.csv": ("grade", *matrix.COUNTS, *matrix.FORMS),
    "standards.csv": ("standard", "grade", "strand", "summary", *matrix.COUNTS, *matrix.FORMS),
    "operations.csv": ("helper", "group", "examples", "passed", *matrix.SAMPLE),
    "methods.csv": ("helper", "group", "examples", "passed", *matrix.SAMPLE),
    "forms.csv": ("form", "cases", "applicable", *matrix.LABELS),
    "not_applicable.csv": ("source", *matrix.NA_FIELDS),
    "cases.csv": ("source", *matrix.FIELDS, "given", "state", "alignment", "aligned", *(f"rust.{n}" for n in matrix.RUST)),
    "controls.csv": ("source", *matrix.FIELDS, "given", "state", "alignment", "aligned", *(f"rust.{n}" for n in matrix.RUST)),
}


def _synth_catalog(
    framework: str,
    edition: str,
    *,
    text_on_pages: bool,
    marker: str,
    reversed_order: bool = False,
) -> dict:
    entries = [
        {
            "code": "A:B",
            "kind": "standard",
            "text": f"{marker}_COLON Determine exact circumference and area of circles from radius or diameter.",
            "levels": ["7"],
            "domain": "Geometry",
            "cluster": "Circles",
            "url": f"https://example.org/{framework}/{edition}#page=1",
        },
        {
            "code": "A/B",
            "kind": "standard",
            "text": f"{marker}_SLASH Compute area of rectangles and right triangles with positive dimensions.",
            "levels": ["6"],
            "domain": "Geometry",
            "cluster": "Polygons",
            "url": f"https://example.org/{framework}/{edition}#page=2",
        },
        {
            "code": "A_B",
            "kind": "standard",
            "text": f"{marker}_UNDER Solve proportional reasoning problems in contexts.",
            "levels": ["7"],
            "domain": "Ratios",
            "cluster": "Proportions",
            "url": f"https://example.org/{framework}/{edition}#page=3",
        },
        {
            "code": "β",
            "kind": "standard",
            "text": f"{marker}_BETA Summarize numerical data sets using mean, median, and interquartile range.",
            "levels": ["6"],
            "domain": "Statistics",
            "cluster": "Center and Spread",
            "url": f"https://example.org/{framework}/{edition}#page=4",
        },
        {
            "code": "É/α",
            "kind": "standard",
            "text": f"{marker}_EALPHA Solve linear equations in one variable with rational coefficients.",
            "levels": ["8"],
            "domain": "Algebra",
            "cluster": "Linear Equations",
            "url": f"https://example.org/{framework}/{edition}#page=5",
        },
        {
            "code": "NG:1",
            "kind": "standard",
            "text": f"{marker}_NOGRADE Apply foundational measurement reasoning across contexts.",
            "domain": "Measurement",
            "cluster": "General Measurement",
            "url": f"https://example.org/{framework}/{edition}#page=6",
        },
        {
            "code": "PC:1",
            "kind": "standard",
            "text": f"{marker}_PRECALC Analyze rational and trigonometric functions in Pre-Calculus.",
            "course": "Pre-Calculus",
            "domain": "Functions",
            "cluster": "Pre-Calculus Analysis",
            "url": f"https://example.org/{framework}/{edition}#page=7",
        },
        {
            "code": "CL:1",
            "kind": "standard",
            "text": f"{marker}_CALCULO Evaluate limits and derivatives in introductory calculus.",
            "course": "Cálculo I",
            "domain": "Análisis",
            "cluster": "Límites",
            "url": f"https://example.org/{framework}/{edition}#page=8",
        },
        {
            "code": "PR:1",
            "kind": "practice",
            "text": f"{marker}_PRACTICE Make sense of mathematical problems and justify entry strategies.",
            "domain": "Practices",
            "url": f"https://example.org/{framework}/{edition}#page=9",
        },
    ]
    if reversed_order:
        entries = list(reversed(entries))
    return {
        "schema_version": 1,
        "id": framework,
        "name": f"Synthetic Math {edition}",
        "short_name": f"Synth {edition}",
        "jurisdiction": "US-ZZ",
        "edition": edition,
        "text_on_pages": text_on_pages,
        "headings": {
            "standards": {"en": "Standards"},
            "practices": {"en": "Practices"},
        },
        "source": {
            "document": f"Synthetic Math Standards ({edition})",
            "url": f"https://example.org/{framework}/{edition}",
            "retrieved": "2026-12-20",
        },
        "entries": entries,
    }


def _install_catalogs(root: Path, catalogs: list[dict]) -> Path:
    std_dir = root / "reference" / "standards"
    std_dir.mkdir(parents=True, exist_ok=True)
    index = {"schema_version": 1, "frameworks": [c["id"] for c in catalogs]}
    (std_dir / "index.json").write_text(json.dumps(index, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    for cat in catalogs:
        (std_dir / f"{cat['id']}.json").write_text(json.dumps(cat, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return std_dir


def _circle_pack_toml(framework: str) -> str:
    return f"""format_version = 2
checker = "dsl"
example = false
grade = 7
langs = ["en"]

[cite]
"{framework}" = ["A:B"]

[title]
en = "Circumference and area of circles"

[[problem]]
id = "circle-circ-exact"
level = "practice"
form = "direct"
answer = "14π"
show_as = "math"
unit = {{ en = "cm" }}
given = {{ r = 7 }}
check = 'circle_circumference(given.r)'
cross_check = '2 * PI * given.r'
trap = 'circle_area(given.r)'
text = {{ en = "A circular plate has a radius of {{given.r}} cm. Find its exact circumference in terms of π." }}
work = {{ en = "Use C = 2πr with r = 7 cm." }}
hints = {{ en = ["Circumference is distance around the circle: C = 2πr.", "Multiply 2 by the radius 7.", "Keep π exact instead of multiplying by 3.14."] }}
solution = {{ en = ["C = 2 × π × 7 = 14π.", "The exact circumference is {{}} cm."] }}

[[problem]]
id = "diameter-area-trap"
level = "practice"
form = "mistake"
answer = "25π"
show_as = "math"
unit = {{ en = "sq in" }}
given = {{ d = 10 }}
check = 'circle_area(given.d / 2)'
cross_check = 'PI * (given.d / 2)^2'
trap = 'circle_area(given.d)'
text = {{ en = "A circular pizza has a diameter of {{given.d}} inches. Morgan squared the diameter and wrote 100π sq in for the area. Find the exact area in terms of π." }}
work = {{ en = "Halve the diameter first to find the radius, then apply A = πr²." }}
hints = {{ en = ["The radius is half the diameter: r = 10 ÷ 2 = 5 in.", "Square the radius, not the diameter.", "A = π × 5²."] }}
solution = {{ en = ["With r = 5 in, A = π × 5² = 25π.", "The exact area is {{}} sq in."] }}

[[problem]]
id = "circle-compare"
level = "stretch"
form = "compare"
answer = "15.71"
show_as = "decimal"
unit = {{ en = "sq m" }}
given = {{ r1 = 3, r2 = 2 }}
check = 'rounded(circle_area(given.r1) - circle_area(given.r2), 0.01)'
cross_check = 'rounded(PI * given.r1^2 - PI * given.r2^2, 0.01)'
trap = 'rounded(circle_area(given.r1 - given.r2), 0.01)'
text = {{ en = "Compare two circular fountains with radii {{given.r1}} m and {{given.r2}} m. To the nearest hundredth of a square meter, how much greater is the area of the larger fountain than the smaller fountain?" }}
work = {{ en = "Compute each exact circle area (9π and 4π), subtract them to get 5π, and round to the nearest hundredth." }}
hints = {{ en = ["Area of the larger circle is π(3²) = 9π; area of the smaller is π(2²) = 4π.", "Subtract exact areas: 9π − 4π = 5π.", "Approximate 5π ≈ 15.70796 and round to two decimal places."] }}
solution = {{ en = ["9π − 4π = 5π ≈ 15.71.", "The larger fountain has {{}} sq m more area."] }}

[[problem]]
id = "circle-derivation"
level = "stretch"
form = "cases"
open = true
given = {{ r = 5 }}
check = '''
keep("c", circle_circumference(given.r))
keep("half_c", circle_circumference(given.r) / 2)
keep("a", circle_area(given.r))
'''
text = {{ en = "Give an informal derivation connecting circumference and area by explaining how slicing a circle of radius {{given.r}} ft into equal wedges and rearranging them into an approximate parallelogram leads to A = πr². Then compare two scaling cases: what happens to circumference versus area when the radius doubles." }}
work = {{ en = "Identify the base (half the circumference) and height (radius) of the rearranged wedges, then test doubling the radius." }}
hints = {{ en = ["Half the wedges form the top edge and half form the bottom edge, so the base is C/2 = πr.", "The height of the rearranged parallelogram is the radius r, giving base × height = (πr)(r).", "Compare how 2π(2r) and π(2r)² scale relative to 2πr and πr²."] }}
look_for = {{ en = ["Derives A = (C/2) × r = πr² by rearranging sliced wedges into an approximate parallelogram of base {{kept.half_c}} ft (half of {{kept.c}} ft) and height {{given.r}} ft, matching area {{kept.a}} sq ft.", "Contrasts both scaling cases: doubling the radius doubles circumference (×2) while quadrupling area (×4)."] }}
"""


def _practice_pack_toml(framework: str) -> str:
    return f"""format_version = 2
checker = "dsl"
example = false
grade = 6
langs = ["en"]

[cite]
"{framework}" = ["PR:1"]

[title]
en = "Making sense of problems and persevering"

[[problem]]
id = "plan-entry"
level = "practice"
form = "direct"
open = true
given = {{ p = 36 }}
text = {{ en = "A school garden needs {{given.p}} feet of edging around a rectangular plot whose length is twice its width. Before calculating, write an entry plan showing what is given, what is unknown, and how a diagram or table can help you start." }}
work = {{ en = "Sketch the plot, label unknown lengths, and state your first step." }}
hints = {{ en = ["Draw a rectangle and mark two opposite sides twice as long as the other two.", "Perimeter adds all four sides.", "Decide whether a guess-and-check table or an equation fits best."] }}
look_for = {{ en = ["Identifies the perimeter of {{given.p}} feet and the twice-as-long length-to-width relationship from the prompt.", "Proposes a valid entry strategy such as labeling width w and length 2w or testing organized pairs in a table."] }}

[[problem]]
id = "reasonableness-check"
level = "practice"
form = "mistake"
open = true
given = {{ p = 36, w = 12, l = 24 }}
check = 'keep("claimed", 2 * (given.w + given.l))'
text = {{ en = "For the {{given.p}}-foot perimeter garden with length twice the width, a student says the width is {{given.w}} feet and the length is {{given.l}} feet. Explain how to test whether that answer makes sense without re-solving from scratch." }}
work = {{ en = "Substitute the proposed dimensions back into the perimeter condition." }}
hints = {{ en = ["Add all four side lengths of the proposed rectangle.", "Compare your total with the given perimeter.", "Notice what the student forgot when splitting the perimeter."] }}
look_for = {{ en = ["Checks {{given.w}} + {{given.l}} + {{given.w}} + {{given.l}} = {{kept.claimed}} feet and shows {{kept.claimed}} feet exceeds the given {{given.p}} feet.", "Identifies that the student used only half the perimeter (length plus width) instead of all four sides."] }}

[[problem]]
id = "two-methods"
level = "stretch"
form = "compare"
open = true
given = {{ p = 36 }}
check = '''
let w = given.p / 6
keep("w", w)
keep("l", 2 * w)
'''
text = {{ en = "Solve the {{given.p}}-foot garden problem (length twice the width) using two different strategies (for example, a bar diagram and an equation), then explain how the two methods match each other." }}
work = {{ en = "Show both methods step by step and link the equal parts." }}
hints = {{ en = ["How many width-sized pieces make the full perimeter?", "Write an equation for the total perimeter in terms of the width.", "Point out where the equal parts appear in both representations."] }}
look_for = {{ en = ["Finds width {{kept.w}} feet and length {{kept.l}} feet using two distinct valid representations.", "Explicitly connects the six equal width units in the diagram or table to the equation 6w = {{given.p}}."] }}
"""


def _load_pack_json(path: Path, std_dir: Path) -> dict:
    env = dict(os.environ)
    env["KIT_STANDARDS_DIR"] = str(std_dir)
    proc = subprocess.run(
        [sys.executable, str(ROOT / "src" / "pack_file.py"), "--json", str(path)],
        capture_output=True,
        text=True,
        env=env,
        check=True,
    )
    return json.loads(proc.stdout)


def _write_framework_data(root: Path, std_dir: Path, framework: str, edition: str, *, include_na: bool = True) -> dict[str, Path]:
    """Write pure convention data files (no manifest) for a synthetic framework."""
    fw_dir = root / "tools" / "standard_audit" / "frameworks"
    fw_dir.mkdir(parents=True, exist_ok=True)
    packs_dir = root / "tests" / "fixtures" / "frameworks" / framework
    packs_dir.mkdir(parents=True, exist_ok=True)
    ver_dir = root / "tests" / "verification" / framework
    ver_dir.mkdir(parents=True, exist_ok=True)
    na_dir = root / "tests" / "applicability" / framework
    if include_na:
        na_dir.mkdir(parents=True, exist_ok=True)

    routes_path = fw_dir / f"{framework}.routes.tsv"
    routes_path.write_text(
        "code\ttargets\treview\n"
        "A:B\tcircle\tunits\n"
        "A/B\tarea\t-\n"
        "β\tsummary\t-\n"
        "É/α\tlinear.solve\t-\n"
        "PR:1\t-\texplain\n",
        encoding="utf-8",
    )

    ab_pack = packs_dir / discovery.safe_code_filename("A:B")
    ab_pack.write_text(_circle_pack_toml(framework), encoding="utf-8")
    pr_pack = packs_dir / discovery.safe_code_filename("PR:1")
    pr_pack.write_text(_practice_pack_toml(framework), encoding="utf-8")

    responses_path = packs_dir / "responses.tsv"
    responses_path.write_text(
        "code\tproblem\talso\tavoid\n"
        "A:B\tcircle-circ-exact\t14*pi¦14\\pi\t49π¦7π\n"
        "A:B\tdiameter-area-trap\t25*pi¦25\\pi\t100π¦10π\n"
        "A:B\tcircle-compare\t15.71 sq m¦15.71 m^2\t3.14¦28.27\n",
        encoding="utf-8",
    )

    review = {
        "A:B": {
            "evidence_kind": "proof_linked",
            "coverage": "partial",
            "requires": [
                "find circumference",
                "find circle area",
                "compare circle areas",
                "derive circumference area relationship",
            ],
            "action_specs": {
                "find circumference": {"action": "circle.circumference", "unit_dim": "1d", "assessment": "auto_checked"},
                "find circle area": {"action": "circle.area", "unit_dim": "2d", "assessment": "auto_checked"},
                "compare circle areas": {"action": "circle.compare_area", "unit_dim": "2d", "assessment": "auto_checked"},
                "derive circumference area relationship": {"action": "circle.derive_area_circumference", "assessment": "rubric"},
            },
            "scope": "Exact circumference and area of circles plus informal wedge derivation.",
            "remaining": "Exact circumference and area checks run via circle capabilities; wedge derivation stays rubric-reviewed.",
            "bound": ["circle"],
            "examples": {
                "find circumference": ["circle-circ-exact"],
                "find circle area": ["diameter-area-trap"],
                "compare circle areas": ["circle-compare"],
            },
            "rubric": {
                "derive circumference area relationship": ["circle-derivation"],
            },
        },
        "PR:1": {
            "evidence_kind": "rubric_only",
            "coverage": "rubric_only",
            "requires": [
                "plan a solution path",
                "check reasonableness",
                "justify strategies",
            ],
            "action_specs": {
                "plan a solution path": {"action": "rubric.practice", "assessment": "rubric"},
                "check reasonableness": {"action": "rubric.practice", "assessment": "rubric"},
                "justify strategies": {"action": "rubric.practice", "assessment": "rubric"},
            },
            "scope": "Process practice evaluated strictly by teacher rubric criteria.",
            "remaining": "Rubric-only practice standard; no automatic grading or Lean proof claims.",
            "bound": [],
            "examples": {},
            "rubric": {
                "plan a solution path": ["plan-entry"],
                "check reasonableness": ["reasonableness-check"],
                "justify strategies": ["two-methods"],
            },
        },
        "É/α": {
            "evidence_kind": "planning",
            "coverage": "planning",
            "requires": ["solve linear equation"],
            "scope": "Planned linear equation coverage with no demonstrated tasks yet.",
            "remaining": "Planning record only; earns zero demonstration, execution, or review credit.",
            "bound": [],
            "examples": {},
            "rubric": {},
        },
    }
    review_path = fw_dir / f"{framework}.review.json"
    review_path.write_text(json.dumps(review, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # Build verified human reviewer attestations bound to BOTH exact task semantic hashes AND requirement hashes.
    built_idx = audit_standards.build(framework, root=root, standards_dir=std_dir)
    req_hashes = {r["code"]: r.get("requirement_hash") for r in built_idx["rows"]}
    typed = audit_examples.responses(responses_path)
    decisions: dict[str, dict[str, dict]] = {}
    for code, pack_file_path, rubric_ids in (
        ("A:B", ab_pack, {"circle-derivation"}),
        ("PR:1", pr_pack, {"plan-entry", "reasonableness-check", "two-methods"}),
    ):
        pack_data = _load_pack_json(pack_file_path, std_dir)
        decisions[code] = {}
        for prob in pack_data["problem"]:
            pid = prob["id"]
            task = contract.task_from_pack_problem(
                framework=framework,
                edition=edition,
                code=code,
                pack=pack_data,
                problem=prob,
                source_ref=str(pack_file_path),
                typed_responses=typed.get(code, {}).get(pid),
                in_rubric=(pid in rubric_ids),
                answer_box=False,
            )
            spec_by_pid = {
                "circle-circ-exact": "circle.circumference",
                "diameter-area-trap": "circle.area",
                "circle-compare": "circle.compare_area",
                "circle-derivation": "circle.derive_area_circumference",
                "plan-entry": "rubric.practice",
                "reasonableness-check": "rubric.practice",
                "two-methods": "rubric.practice",
            }
            finding = {
                "action": spec_by_pid[pid],
                "prompt_quote": task.primary_prompt()[:48],
                "verdict": "match",
                "mismatch": None,
            }
            aspects = ["prompt_matches_action", "form_matches_prompt"]
            if task.open:
                aspects.append("rubric_criteria")
                finding["rubric_quote"] = task.look_for["en"][0][:48]
            decisions[code][pid] = {
                "reviewer": "Prof. Sofia Patel (Curriculum Lead)",
                "reviewer_kind": "human",
                "decision": "approved",
                "reviewed_at": "2026-12-20",
                "provenance": f"faculty-panel-{edition}#{code}",
                "content_hash": task.semantic_hash(),
                "requirement_hash": req_hashes[code],
                "verified_aspects": aspects,
                "finding": finding,
                "evidence_source": f"faculty-panel-{edition}#{code}/{pid}",
                "note": f"Approved {framework} ({edition}) {code} task {pid}.",
            }
    att_path = fw_dir / f"{framework}.attestations.json"
    att_path.write_text(
        json.dumps(
            {
                "schema_version": contract.ATTESTATION_SCHEMA_VERSION,
                "framework": framework,
                "edition": edition,
                "reviewers": {
                    "Prof. Sofia Patel (Curriculum Lead)": {"role": "Curriculum Lead"},
                },
                "decisions": decisions,
            },
            ensure_ascii=False,
            indent=2,
        ) + "\n",
        encoding="utf-8",
    )

    rad = 6 if edition == "2026" else 8
    circ_ans, circ_rej = ("12π", "36π") if rad == 6 else ("16π", "64π")
    circ_also = f"{2 * rad}*pi¦{2 * rad}\\pi"
    mean_data = [4, 6, 7, 9] if edition == "2026" else [10, 12, 14, 16]
    mean_ans, mean_rej = ("6.5", "26") if edition == "2026" else ("13", "52")
    mean_also = "13/2¦6 1/2" if edition == "2026" else "13.0"
    sem_circ = json.dumps({"action": "circle.circumference", "form": "direct", "lang": "en", "operands": {"radius": rad, "unit": "cm", "exact_pi": True}})
    sem_mean = json.dumps({"action": "stats.mean", "form": "direct", "lang": "en", "operands": {"data": mean_data}})
    cases_path = ver_dir / "cases.tsv"
    cases_path.write_text(
        "\t".join((*matrix.FIELDS, "given", "semantics")) + "\n"
        f"A:B\tdirect\tCircle circumference\tFind the exact circumference of a circle with radius {rad} cm in terms of pi.\t{circ_ans}\t{circ_rej}\tcircle_circumference({rad})\tmath\t{circ_also}\t\t\t\t\t{sem_circ}\n"
        f"A/B\tdirect\tRectangle area\t[{edition}] Find the area of a rectangle with length 7 cm and width 4 cm.\t28\t22\t7 * 4\t\t\t\t\t\t\t\n"
        f"β\tdirect\tSummary center\tFind the mean of {', '.join(str(x) for x in mean_data)}.\t{mean_ans}\t{mean_rej}\tmean({json.dumps(mean_data, separators=(',', ':'))})\tdecimal\t{mean_also}\t\t\t\t\t{sem_mean}\n",
        encoding="utf-8",
    )

    na_path = na_dir / "na.tsv"
    if include_na:
        na_path.write_text(
            "code\tform\treason\n"
            f"A:B\tpattern\t[{edition}] Circle circumference and area calculations do not ask for a continuing rule or sequence pattern.\n"
            f"β\tpattern\t[{edition}] Numeric data summary measures do not ask for generating a continuing rule or pattern.\n",
            encoding="utf-8",
        )

    return {
        "routes": routes_path,
        "review": review_path,
        "attestations": att_path,
        "ab_pack": ab_pack,
        "pr_pack": pr_pack,
        "responses": responses_path,
        "cases": cases_path,
        "na": na_path,
    }


def _read_csv(path: Path) -> tuple[list[str], list[dict[str, str]]]:
    with path.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        return list(reader.fieldnames or ()), list(reader)


def _assert_all_matrix_csvs(folder: Path, *, expected_case_count: int) -> None:
    for fname, expected_cols in MATRIX_CSV_FILES.items():
        path = folder / fname
        assert path.is_file(), f"Missing exported CSV {fname}"
        cols, rows = _read_csv(path)
        assert tuple(cols) == expected_cols, f"{fname} headers mismatch: {cols} != {expected_cols}"
        if fname == "cases.csv":
            assert len(rows) == expected_case_count, f"cases.csv expected {expected_case_count} rows, got {len(rows)}"


# ---------------------------------------------------------------------------
# 1. Identities, filenames, security guards, and band formatting
# ---------------------------------------------------------------------------


def test_canonical_id_and_safe_code_filename_lossless_and_collision_safe():
    all_codes = (*TRICKY_CODES, "a_b", NFD_E_ALPHA)
    for code in all_codes:
        tok = discovery.canonical_id(FW26, "2026", code)
        assert discovery.parse_canonical_id(tok) == {
            "framework": FW26,
            "edition": "2026",
            "code": code,
            "task_id": None,
            "subpart_id": None,
        }
        tok_full = discovery.canonical_id(FW26, "2026", code, "task/1:a", "part/α")
        assert discovery.parse_canonical_id(tok_full) == {
            "framework": FW26,
            "edition": "2026",
            "code": code,
            "task_id": "task/1:a",
            "subpart_id": "part/α",
        }

    with pytest.raises(ValueError, match="subpart_id requires task_id"):
        discovery.canonical_id(FW26, "2026", "A:B", subpart_id="p1")
    with pytest.raises(ValueError, match="Malformed canonical identity"):
        discovery.parse_canonical_id("only/two")
    with pytest.raises(ValueError, match="Malformed canonical identity"):
        discovery.parse_canonical_id("a/b//d")

    names = [discovery.safe_code_filename(c) for c in all_codes]
    assert len(set(names)) == len(all_codes), f"Filename collision among {all_codes}: {names}"
    assert len({n.casefold() for n in names}) == len(all_codes), "Case-folding collision in safe_code_filename"
    for name in names:
        assert name == name.lower()
        assert name.isascii()
        assert name.endswith(".toml")
        assert not any(bad in name for bad in ("/", "\\", ":", ".."))


def test_safe_rel_path_refuses_escapes_and_symlinks(tmp_path):
    base = tmp_path / "base"
    base.mkdir()
    outside = tmp_path / "outside.toml"
    outside.write_text("secret", encoding="utf-8")
    link = base / "escape_link.toml"
    link.symlink_to(outside)

    valid = discovery.safe_rel_path(base, "sub/ok.toml")
    assert valid == base / "sub/ok.toml"

    for bad in ("../escape.toml", "/etc/passwd", "a/../b", r"sub\escape.toml", "ok\x00.toml", "escape_link.toml"):
        with pytest.raises(ValueError):
            discovery.safe_rel_path(base, bad, label="test_path")


def test_validate_filename_map_refuses_collisions_unknown_and_escapes(tmp_path):
    packs_dir = tmp_path / "packs"
    packs_dir.mkdir()
    valid_codes = {"A_B", "a_b", "É", "E\u0301", "A:B"}

    # Valid distinct explicit map passes.
    cleaned = discovery.validate_filename_map({"A_B": "one.toml", "A:B": "two"}, packs_dir, valid_codes=valid_codes)
    assert cleaned == {"A_B": "one.toml", "A:B": "two.toml"}

    # Case-folding filename collision refused.
    with pytest.raises(ValueError, match="collides"):
        discovery.validate_filename_map({"A_B": "A_B.toml", "a_b": "a_b.toml"}, packs_dir, valid_codes=valid_codes)

    # NFC/NFD filename collision refused.
    with pytest.raises(ValueError, match="collides"):
        discovery.validate_filename_map({"É": "É.toml", "E\u0301": "E\u0301.toml"}, packs_dir, valid_codes=valid_codes)

    # Unknown code refused.
    with pytest.raises(ValueError, match="unknown catalog code"):
        discovery.validate_filename_map({"UNKNOWN": "x.toml"}, packs_dir, valid_codes=valid_codes)

    # Path escape refused.
    with pytest.raises(ValueError, match="refused"):
        discovery.validate_filename_map({"A:B": "../escape.toml"}, packs_dir, valid_codes=valid_codes)


def test_load_json_strict_and_catalog_problems_refuse_duplicates_and_collisions(tmp_path):
    dup = tmp_path / "dup.json"
    dup.write_text('{"A": 1, "A": 2}', encoding="utf-8")
    with pytest.raises(ValueError, match="duplicate JSON key"):
        discovery.load_json_strict(dup)

    case_col = tmp_path / "case.json"
    case_col.write_text('{"A_B": {}, "a_b": {}}', encoding="utf-8")
    with pytest.raises(ValueError, match="collides"):
        discovery.load_json_strict(case_col, check_top_code_collisions=True)

    nfc_col = tmp_path / "nfc.json"
    nfc_col.write_text(json.dumps({"É/α": {}, NFD_E_ALPHA: {}}, ensure_ascii=False), encoding="utf-8")
    with pytest.raises(ValueError, match="collides"):
        discovery.load_json_strict(nfc_col, check_top_code_collisions=True)

    base_cat = _synth_catalog(FW26, "2026", text_on_pages=False, marker="M")
    dup_cat = copy.deepcopy(base_cat)
    dup_cat["entries"].append(copy.deepcopy(dup_cat["entries"][0]))
    assert any("before it" in msg for msg in lookup.catalog_problems(dup_cat, FW26))

    nfc_cat = copy.deepcopy(base_cat)
    nfd_entry = copy.deepcopy(next(e for e in nfc_cat["entries"] if e["code"] == "É/α"))
    nfd_entry["code"] = NFD_E_ALPHA
    nfc_cat["entries"].append(nfd_entry)
    assert any("collides" in msg for msg in lookup.catalog_problems(nfc_cat, FW26))


def test_shared_band_label_and_band_name():
    assert lookup.band_label("9-12") == "9–12"
    assert lookup.band_name("9-12") == "high school"
    assert lookup.band_label("Pre-Calculus") == "Pre-Calculus"
    assert lookup.band_name("Pre-Calculus") == "Pre-Calculus"
    assert lookup.band_label("Pre-Calculus: 11-12") == "Pre-Calculus: 11–12"
    assert lookup.band_name("Pre-Calculus: 11-12") == "Pre-Calculus, grades 11 to 12"
    assert lookup.band_label("") == "Standards"
    assert lookup.band_name("") == "standards"
    assert lookup.band_label("Cálculo I") == "Cálculo I"
    assert lookup.band_name("Cálculo I") == "Cálculo I"


# ---------------------------------------------------------------------------
# 2. Data-only onboarding: Stage 1 -> Stage 2 -> Stage 3
# ---------------------------------------------------------------------------


def test_stage1_catalog_only_onboarding_and_licensing(tmp_path):
    cat26 = _synth_catalog(FW26, "2026", text_on_pages=False, marker="SYNTH26_SECRET")
    cat26_rev = _synth_catalog(FW26, "2026", text_on_pages=False, marker="SYNTH26_SECRET", reversed_order=True)
    cat27 = _synth_catalog(FW27, "2027", text_on_pages=True, marker="SYNTH27_VISIBLE")
    cat_other = _synth_catalog(FW_OTHER, "2026", text_on_pages=True, marker="OTHER_FW_TEXT")

    root = tmp_path / "repo"
    std_dir = _install_catalogs(root, [cat26, cat27, cat_other])

    root_rev = tmp_path / "repo_rev"
    std_dir_rev = _install_catalogs(root_rev, [cat26_rev, cat27])

    # Reordered catalog preserves stable lossless keys & unique bookmarks for all tricky codes.
    map_a = {fw["id"]: fw for fw in build_map.data(frameworks=[FW26, FW27], standards_dir=std_dir)["frameworks"]}
    map_b = {fw["id"]: fw for fw in build_map.data(frameworks=[FW26, FW27], standards_dir=std_dir_rev)["frameworks"]}

    keys_a = {b["code"]: map_a[FW26]["details"][b["standard"]]["key"] for b in map_a[FW26]["benchmarks"]}
    keys_b = {b["code"]: map_b[FW26]["details"][b["standard"]]["key"] for b in map_b[FW26]["benchmarks"]}
    assert keys_a == keys_b
    assert len(set(keys_a.values())) == len(keys_a)
    for tricky in TRICKY_CODES:
        assert tricky in keys_a

    # Missing grade & Pre-Calculus & non-English course handled properly on map.
    assert "" in map_a[FW26]["grades"]
    assert map_a[FW26]["gradeNames"][""] == "standards"
    assert "Pre-Calculus" in map_a[FW26]["grades"]
    assert "Pre–Calculus" not in map_a[FW26]["gradeNames"]["Pre-Calculus"]
    assert "Cálculo I" in map_a[FW26]["grades"]

    # Licensing: 2026 (text_on_pages=False) keeps verbatim prose off map HTML; 2027 includes it.
    map_html = build_map.build(frameworks=[FW26, FW27], standards_dir=std_dir)
    assert "SYNTH26_SECRET_" not in map_html
    assert "SYNTH27_VISIBLE_COLON" in map_html

    # Stage 1 audit: zero credit across every evidence dimension & zero verbatim text leaked.
    idx = audit_standards.checked_index(framework=FW26, root=root)
    summary = audit_standards.status_summary(idx, standards_dir=std_dir)
    assert summary["reviewed"] == 0
    assert summary["demonstrated"] == 0
    assert summary["executed"] == 0
    assert summary["graded"] == 0
    assert summary["proof_linked"] == 0
    assert summary["rubric_only"] == 0
    assert summary["routed"] == 0

    audit_out = tmp_path / "audit_out"
    audit_standards.export_map(audit_out, framework=FW26, root=root)
    for fname in ("standards.json", "capabilities.html", "benchmark-plan.csv"):
        assert "SYNTH26_SECRET_" not in (audit_out / fname).read_text(encoding="utf-8")

    # Stage 1 matrix: fresh export AND reused export pre-populated with another framework.
    data26 = matrix.build(FW26, root=root)
    assert data26["cases"] == []
    by_code = {r["code"]: r for r in data26["rows"]}
    assert by_code["PC:1"]["grade"] == "Pre-Calculus"
    assert by_code["NG:1"]["grade"] == "Standards"
    assert by_code["CL:1"]["grade"] == "Cálculo I"

    fresh_dir = tmp_path / "matrix_fresh"
    matrix.export(data26, fresh_dir)
    _assert_all_matrix_csvs(fresh_dir, expected_case_count=0)
    for fname in ("evidence.json", "index.html", "matrix.csv", "standards.csv"):
        assert "SYNTH26_SECRET_" not in (fresh_dir / fname).read_text(encoding="utf-8")

    # Reused folder pre-populated with another framework's CSVs must be cleanly overwritten.
    reused_dir = tmp_path / "matrix_reused"
    other_data = matrix.build(FW_OTHER, root=root)
    other_data["cases"].append({
        "source": "stale.tsv#2", "code": "A:B", "form": "direct", "family": "Other",
        "prompt": "STALE_OTHER_FRAMEWORK_PROMPT", "answer": "1", "reject": "2",
        "dsl": "1", "show": "", "also": "", "rule": "", "avoid": "", "review": "",
        "given": "", "state": "pass", "rust": {"pass": True},
    })
    matrix.export(other_data, reused_dir)
    assert "STALE_OTHER_FRAMEWORK_PROMPT" in (reused_dir / "cases.csv").read_text(encoding="utf-8")

    matrix.export(data26, reused_dir)
    _assert_all_matrix_csvs(reused_dir, expected_case_count=0)
    assert "STALE_OTHER_FRAMEWORK_PROMPT" not in (reused_dir / "cases.csv").read_text(encoding="utf-8")
    assert "SYNTH26_SECRET_" not in (reused_dir / "matrix.csv").read_text(encoding="utf-8")


def test_stage2_and_stage3_data_only_onboarding_isolation_and_manifest_guard(tmp_path, monkeypatch):
    root = tmp_path / "repo"
    std_dir = _install_catalogs(root, [
        _synth_catalog(FW26, "2026", text_on_pages=False, marker="SYNTH26_SECRET"),
        _synth_catalog(FW27, "2027", text_on_pages=True, marker="SYNTH27_VISIBLE"),
    ])
    files26 = _write_framework_data(root, std_dir, FW26, "2026", include_na=True)

    # Pure convention discovery (NO manifest file required).
    lay26 = discovery.resolve(FW26, root=root)
    assert lay26.manifest_path is None
    assert lay26.pack_path("A:B") == files26["ab_pack"]
    assert lay26.pack_path("PR:1") == files26["pr_pack"]

    # Real build_page.build with KIT_STANDARDS_DIR: Tier 1 clean AND text_on_pages=False enforced.
    monkeypatch.setenv("KIT_STANDARDS_DIR", str(std_dir))
    tier1_html = build_page.build(files26["ab_pack"])
    assert "kit-grader" not in tier1_html
    assert "math_grader.wasm" not in tier1_html
    assert "core.js" not in tier1_html
    assert "WebAssembly" not in tier1_html
    assert "SYNTH26_SECRET_" not in tier1_html
    assert "A:B" in tier1_html

    onscreen_html = build_page.build(files26["ab_pack"], students=True, on_screen=True)
    assert 'id="kit-grader"' in onscreen_html
    assert 'id="kit-grader-wasm"' in onscreen_html
    assert 'id="kit-pack"' in onscreen_html
    assert "SYNTH26_SECRET_" not in onscreen_html

    # Stage 2 standards.checked_index in BOTH KIT_ANSWER_BOX=0 and KIT_ANSWER_BOX=1.
    for mode, expected_graded in (("0", 0), ("1", 1)):
        monkeypatch.setenv("KIT_ANSWER_BOX", mode)
        idx26 = audit_standards.checked_index(framework=FW26, root=root)
        s26 = audit_standards.status_summary(idx26, standards_dir=std_dir)
        assert s26["reviewed"] == 2
        assert s26["demonstrated"] == 2
        assert s26["planned"] == 1
        assert s26["executed"] == 1
        assert s26["graded"] == expected_graded
        assert s26["proof_linked"] == 1
        assert s26["rubric_only"] == 1
        assert s26["human_reviewed"] == 2
        assert s26["stale_reviews"] == 0
        # Honest planning entry É/α earns ZERO credit.
        ea_row = next(r for r in idx26["rows"] if r["code"] == "É/α")
        assert ea_row["evidence_kind"] == "planning"
        assert ea_row["reviewed"] is False
        assert ea_row["demonstrated"] is False
        assert not ea_row.get("assignments")
        assert not ea_row.get("exercised_proofs")

    # Stage 3 (before adding 2027 data): 2027 borrows ZERO evidence from 2026 despite identical codes.
    monkeypatch.setenv("KIT_ANSWER_BOX", "0")
    idx27_empty = audit_standards.checked_index(framework=FW27, root=root)
    s27_empty = audit_standards.status_summary(idx27_empty, standards_dir=std_dir)
    assert s27_empty["routed"] == 0
    assert s27_empty["reviewed"] == 0
    assert s27_empty["demonstrated"] == 0
    assert s27_empty["planned"] == 0
    assert s27_empty["executed"] == 0
    assert s27_empty["proof_linked"] == 0
    assert s27_empty["rubric_only"] == 0

    m27_empty = matrix.build(FW27, root=root)
    assert m27_empty["cases"] == []
    assert m27_empty["notApplicable"] == []

    # Stage 2/3 matrix build & export switching 2026 <-> 2027 in both fresh & reused folders.
    m26 = matrix.build(FW26, root=root)
    assert list(matrix.case_failures(m26["cases"], m26["controls"], answer_box=m26["answerBox"])) == []
    assert list(matrix.mismatches(m26)) == []
    assert len(m26["cases"]) == 3
    assert len(m26["notApplicable"]) == 2
    assert {c["code"] for c in m26["cases"]} == {"A:B", "A/B", "β"}

    out_shared = tmp_path / "matrix_shared"
    matrix.export(m26, out_shared)
    _assert_all_matrix_csvs(out_shared, expected_case_count=3)
    assert "[2026]" in (out_shared / "cases.csv").read_text(encoding="utf-8")
    assert "SYNTH26_SECRET_" not in (out_shared / "index.html").read_text(encoding="utf-8")

    # Overwrite with 2027 (empty): zero leakage from 2026.
    matrix.export(m27_empty, out_shared)
    _assert_all_matrix_csvs(out_shared, expected_case_count=0)
    assert "[2026]" not in (out_shared / "cases.csv").read_text(encoding="utf-8")
    assert "SYNTH27_VISIBLE_COLON" in (out_shared / "matrix.csv").read_text(encoding="utf-8")

    # Manifest edition mismatch refused for 2027.
    fw_dir = root / "tools" / "standard_audit" / "frameworks"
    manifest27 = fw_dir / f"{FW27}.manifest.json"
    manifest27.write_text(
        json.dumps({"schema_version": 1, "framework": FW27, "edition": "2026"}, indent=2) + "\n",
        encoding="utf-8",
    )
    with pytest.raises(ValueError, match="edition"):
        discovery.resolve(FW27, root=root)

    # Fix edition to 2027 and add independent 2027 data -> passes cleanly with zero leakage.
    manifest27.write_text(
        json.dumps({"schema_version": 1, "framework": FW27, "edition": "2027"}, indent=2) + "\n",
        encoding="utf-8",
    )
    _write_framework_data(root, std_dir, FW27, "2027", include_na=True)
    m27 = matrix.build(FW27, root=root)
    assert list(matrix.case_failures(m27["cases"], m27["controls"], answer_box=m27["answerBox"])) == []
    assert list(matrix.mismatches(m27)) == []
    assert any("[2027]" in c["prompt"] for c in m27["cases"])
    assert any("radius 8 cm" in c["prompt"] and c["aligned"] is True for c in m27["cases"])
    assert all("[2026]" not in c["prompt"] and "radius 6 cm" not in c["prompt"] for c in m27["cases"])
    assert m27["alignmentSummary"]["structured"] == 2 and m27["alignmentSummary"]["unverified"] == 1

    matrix.export(m27, out_shared)
    _assert_all_matrix_csvs(out_shared, expected_case_count=3)
    cases_txt = (out_shared / "cases.csv").read_text(encoding="utf-8")
    assert "[2027]" in cases_txt and "radius 8 cm" in cases_txt and "[2026]" not in cases_txt and "radius 6 cm" not in cases_txt

    matrix.export(m26, out_shared)
    _assert_all_matrix_csvs(out_shared, expected_case_count=3)
    cases_txt = (out_shared / "cases.csv").read_text(encoding="utf-8")
    assert "[2026]" in cases_txt and "radius 6 cm" in cases_txt and "[2027]" not in cases_txt and "radius 8 cm" not in cases_txt


# ---------------------------------------------------------------------------
# 3. Complete fingerprinting isolation
# ---------------------------------------------------------------------------


def test_fingerprinting_isolation_and_shared_asset_invalidation(tmp_path, monkeypatch):
    root = tmp_path / "repo"
    std_dir = _install_catalogs(root, [
        _synth_catalog(FW26, "2026", text_on_pages=False, marker="SYNTH26"),
        _synth_catalog(FW27, "2027", text_on_pages=True, marker="SYNTH27"),
        _synth_catalog(FW_OTHER, "2026", text_on_pages=True, marker="OTHER26"),
    ])
    files26 = _write_framework_data(root, std_dir, FW26, "2026", include_na=True)
    _write_framework_data(root, std_dir, FW27, "2027", include_na=True)
    _write_framework_data(root, std_dir, FW_OTHER, "2026", include_na=True)

    fw_dir = root / "tools" / "standard_audit" / "frameworks"
    manifests = {}
    for fw, ed in ((FW26, "2026"), (FW27, "2027"), (FW_OTHER, "2026")):
        mp = fw_dir / f"{fw}.manifest.json"
        mp.write_text(json.dumps({"schema_version": 1, "framework": fw, "edition": ed}, indent=2) + "\n", encoding="utf-8")
        manifests[fw] = mp

    monkeypatch.setenv("KIT_ANSWER_BOX", "0")
    base_matrix = {fw: matrix.build(fw, root=root) for fw in (FW26, FW27, FW_OTHER)}
    base_idx = {fw: audit_standards.checked_index(framework=fw, root=root) for fw in (FW26, FW27, FW_OTHER)}

    def _check_only_2026_changed(expected_stale_key: str, *, check_mapping: bool, check_runtime_fixture: bool) -> None:
        reasons26 = list(matrix.stale_reasons(base_matrix[FW26], FW26, root=root))
        reasons27 = list(matrix.stale_reasons(base_matrix[FW27], FW27, root=root))
        reasons_other = list(matrix.stale_reasons(base_matrix[FW_OTHER], FW_OTHER, root=root))
        assert expected_stale_key in " ".join(reasons26), f"Expected {expected_stale_key} in {reasons26}"
        assert reasons27 == [], f"FW27 poisoned: {reasons27}"
        assert reasons_other == [], f"FW_OTHER poisoned: {reasons_other}"

        live26 = audit_standards.checked_index(framework=FW26, root=root)
        live27 = audit_standards.checked_index(framework=FW27, root=root)
        live_other = audit_standards.checked_index(framework=FW_OTHER, root=root)
        assert live27["mapping"] == base_idx[FW27]["mapping"]
        assert live27["runtime"] == base_idx[FW27]["runtime"]
        assert live_other["mapping"] == base_idx[FW_OTHER]["mapping"]
        assert live_other["runtime"] == base_idx[FW_OTHER]["runtime"]
        if check_mapping:
            assert live26["mapping"] != base_idx[FW26]["mapping"]
        if check_runtime_fixture:
            assert live26["runtime"]["fixtures"] != base_idx[FW26]["runtime"]["fixtures"]

    mutations = [
        ("manifest", manifests[FW26], lambda s: json.dumps({**json.loads(s), "require_all_routes": False}, indent=2) + "\n", True, True),
        ("routes", files26["routes"], lambda s: s + "NG:1\t-\texplain\n", True, False),
        ("review", files26["review"], lambda s: s + "\n", False, True),
        ("attestations", files26["attestations"], lambda s: s + "\n", True, True),
        ("fixtures", files26["cases"], lambda s: s + "\n", False, False),
        ("applicability", files26["na"], lambda s: s + "\n", False, False),
    ]
    for stale_key, target_path, mutate, chk_map, chk_fix in mutations:
        original = target_path.read_text(encoding="utf-8")
        try:
            target_path.write_text(mutate(original), encoding="utf-8")
            _check_only_2026_changed(stale_key, check_mapping=chk_map, check_runtime_fixture=chk_fix)
        finally:
            target_path.write_text(original, encoding="utf-8")

    # Mutate a shared control file in a temp copy -> ALL frameworks become stale.
    tmp_controls = tmp_path / "operations"
    tmp_controls.mkdir()
    orig_control = sorted((ROOT / "tests" / "operations").glob("*.tsv"))[0]
    copied_control = tmp_controls / orig_control.name
    copied_control.write_bytes(orig_control.read_bytes())
    with monkeypatch.context() as patch:
        patch.setattr(matrix, "CONTROLS", tmp_controls)
        # Re-baseline against tmp_controls, then mutate the copy.
        fresh_matrix = {fw: matrix.build(fw, root=root) for fw in (FW26, FW27, FW_OTHER)}
        copied_control.write_text(copied_control.read_text(encoding="utf-8") + "\n", encoding="utf-8")
        for fw in (FW26, FW27, FW_OTHER):
            reasons = list(matrix.stale_reasons(fresh_matrix[fw], fw, root=root))
            assert "stale fingerprint for fixtures" in reasons, f"{fw} missed shared control mutation: {reasons}"

    # Mutate a shared grader asset in a temp copy -> ALL frameworks become stale.
    tmp_grader = tmp_path / "grader.js"
    tmp_grader.write_bytes((ROOT / "web" / "grader.js").read_bytes() + b"\n// mutated\n")
    with monkeypatch.context() as patch:
        patch.setattr(matrix, "GRADER", tmp_grader)
        patch.setattr(audit_standards, "GRADER", tmp_grader)
        for fw in (FW26, FW27, FW_OTHER):
            reasons = list(matrix.stale_reasons(base_matrix[fw], fw, root=root))
            assert "stale fingerprint for grader" in reasons, f"{fw} missed shared grader mutation: {reasons}"
            live_idx = audit_standards.checked_index(framework=fw, root=root)
            assert live_idx["runtime"]["grader"] != base_idx[fw]["runtime"]["grader"]
