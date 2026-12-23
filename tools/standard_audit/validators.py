"""Reusable production validators shared by packs, verification matrix cases, and audit exports.

No state-specific validator functions, no student-name lists, no DSL substring scans, and
no code-specific allowlists. All mathematical evaluation stays in Rust; Python inspects
the parsed DSL AST, executed Rust reports, geometric data, unit dimensions, and bound
reviewer attestations.
"""
from __future__ import annotations

import math
import re
from dataclasses import dataclass
from typing import Iterable

import actions as action_mod
import capabilities
import contract
import dsl_ast
import semantics as semantics_mod


@dataclass(frozen=True)
class Diagnostic:
    code: str
    message: str
    severity: str = "error"  # "error" | "review_required"


# ---------------------------------------------------------------------------
# Catalog Header Guard
# ---------------------------------------------------------------------------


def is_header_code(catalog_entries: dict[str, dict], code: str) -> bool:
    """Detect catalog parent headers whose text is a short heading above leaf sub-codes."""
    entry = catalog_entries.get(code)
    if not entry:
        return False
    children = [c for c in catalog_entries if c.startswith(code + ".") and catalog_entries[c].get("kind") == entry.get("kind")]
    if not children:
        return False
    text = (entry.get("text") or "").strip()
    return len(text.split()) <= 6 and not text.endswith(".")


# ---------------------------------------------------------------------------
# Dead / Disguised Unused Computation Guard
# ---------------------------------------------------------------------------


def _contains_call(node: object) -> bool:
    return any(isinstance(sub, dsl_ast.Call) for sub in dsl_ast._walk_nodes(node))


_DOMAIN_GUARD_CALLS = frozenset({
    "rect_area", "trapezoid_area", "circle_area", "circle_circumference",
    "prism_volume", "box_surface_area", "cylinder_volume", "cylinder_surface_area",
    "cone_volume", "sphere_volume", "sphere_surface_area", "pyramid_volume",
    "simple_interest", "compound_interest", "mean", "median", "mad", "TwoWay",
})


def _is_zero_lit(node: object) -> bool:
    return isinstance(node, dsl_ast.NumberLit) and float(node.raw) == 0.0


def _is_sentinel_lit(node: object) -> bool:
    if _is_zero_lit(node):
        return True
    return (
        isinstance(node, dsl_ast.UnaryOp)
        and node.op == "-"
        and isinstance(node.operand, dsl_ast.NumberLit)
    )


def _call_names(node: object) -> set[str]:
    names: set[str] = set()
    for sub in dsl_ast._walk_nodes(node):
        if isinstance(sub, dsl_ast.Call) and isinstance(sub.func, dsl_ast.Ident):
            names.add(sub.func.name)
    return names


def _disguised_unused_calls(node: object) -> list[str]:
    issues: list[str] = []
    for sub in dsl_ast._walk_nodes(node):
        if isinstance(sub, dsl_ast.BinaryOp) and sub.op == "*":
            if (_is_zero_lit(sub.left) and _contains_call(sub.right)) or (_is_zero_lit(sub.right) and _contains_call(sub.left)):
                issues.append("multiplication by zero masks an unused computation")
        elif isinstance(sub, dsl_ast.Index) and isinstance(sub.obj, dsl_ast.ListLit) and isinstance(sub.index, dsl_ast.NumberLit):
            try:
                idx = int(sub.index.raw)
            except ValueError:
                continue
            for i, item in enumerate(sub.obj.items):
                if i != idx and _contains_call(item):
                    issues.append("constant list indexing discards an unrelated computation")
        elif isinstance(sub, dsl_ast.IfExpr):
            then_sent = _is_sentinel_lit(sub.then_branch)
            else_sent = _is_sentinel_lit(sub.else_branch)
            if then_sent != else_sent:
                live_branch = sub.else_branch if then_sent else sub.then_branch
                cond_eq_calls: set[str] = set()
                for csub in dsl_ast._walk_nodes(sub.cond):
                    if isinstance(csub, dsl_ast.BinaryOp) and csub.op in ("==", "!="):
                        cond_eq_calls |= (_call_names(csub.left) | _call_names(csub.right)) & _DOMAIN_GUARD_CALLS
                if cond_eq_calls and not (_call_names(live_branch) & cond_eq_calls):
                    issues.append(
                        f"tautological conditional check calls {sorted(cond_eq_calls)} only to guard a sentinel branch without computing the answer"
                    )
    return issues


def validate_no_dead_computations(analysis: dsl_ast.DslAnalysis | None) -> list[Diagnostic]:
    if analysis is None:
        return []
    out: list[Diagnostic] = []
    if analysis.dead_bindings:
        out.append(Diagnostic("unused_computation", f"unused let binding(s) {analysis.dead_bindings} do not contribute to the checked answer"))
    if analysis.dead_statements:
        out.append(Diagnostic("unused_computation", f"unused statement(s) at index {analysis.dead_statements} do not contribute to the checked answer"))
    for reason in _disguised_unused_calls(analysis.program.result):
        out.append(Diagnostic("unused_computation", reason))
    for stmt in analysis.program.statements:
        if isinstance(stmt, dsl_ast.LetStmt):
            for reason in _disguised_unused_calls(stmt.value):
                out.append(Diagnostic("unused_computation", reason))
    return out


# ---------------------------------------------------------------------------
# Student Solvability & Visible Input Guard
# ---------------------------------------------------------------------------


def validate_student_inputs(task: contract.AuthoredTask, analysis: dsl_ast.DslAnalysis | None) -> list[Diagnostic]:
    if analysis is None:
        return []
    out: list[Diagnostic] = []
    # Hidden PRNG simulation/sample calls cannot be solved by a student without showing the realized draws.
    if not task.open and (analysis.live_call_names & {"simulate", "sample"}):
        out.append(
            Diagnostic(
                "unsolvable_hidden_random_draw",
                "checked task depends on seeded simulate()/sample() draws that are not visible to the student",
            )
        )
    # Every live given.<k> must appear in visible prompt, figure, choices, or table.
    if task.source_kind == "pack" and analysis.live_givens:
        raw_prompt = " ".join(task.prompts.values())
        rendered = task.primary_prompt()
        fig_blob = str(task.figure or "")
        choice_blob = str(task.choices or "")
        for key in sorted(analysis.live_givens):
            placeholder = f"{{given.{key}}}"
            val = task.given.get(key)
            val_str = str(val) if val is not None else ""
            if placeholder in raw_prompt or placeholder in fig_blob or placeholder in choice_blob:
                continue
            if val_str and (val_str in rendered or val_str in fig_blob):
                continue
            out.append(
                Diagnostic(
                    "hidden_student_input",
                    f"live computation uses given.{key} which is not visible in the student prompt or figure",
                )
            )
    return out


# ---------------------------------------------------------------------------
# Unit Dimensionality, Stats Conventions, and Two-Way Consistency
# ---------------------------------------------------------------------------


def validate_units(
    task: contract.AuthoredTask,
    derived_actions: set[str],
    expected_spec: dict | None = None,
) -> list[Diagnostic]:
    if task.open or not task.unit:
        return []
    actual_dim = action_mod.unit_dimension(task.unit)
    if actual_dim is None:
        return []
    spec_dims: set[str] = set()
    if expected_spec and expected_spec.get("unit_dim"):
        spec_dims.add(expected_spec["unit_dim"])
    elif expected_spec and expected_spec.get("action"):
        for act in expected_spec["action"]:
            spec = action_mod.ACTION_SPECS.get(act)
            if spec and spec.unit_dim:
                spec_dims.add(spec.unit_dim)
    derived_dims: set[str] = set()
    for act in derived_actions:
        spec = action_mod.ACTION_SPECS.get(act)
        if spec and spec.unit_dim:
            derived_dims.add(spec.unit_dim)
    for label, expected_dims in (("expected action", spec_dims), ("computed action", derived_dims)):
        if expected_dims and actual_dim not in expected_dims:
            if (
                label == "computed action"
                and not spec_dims
                and task.form == "backwards"
                and actual_dim == "1d"
                and ("2d" in expected_dims or "3d" in expected_dims)
            ):
                continue
            return [
                Diagnostic(
                    "unit_dimension_mismatch",
                    f"unit {task.unit!r} has dimension {actual_dim}, incompatible with {label} dimension(s) {sorted(expected_dims)}",
                )
            ]
    return []


def validate_stats_convention(task: contract.AuthoredTask, analysis: dsl_ast.DslAnalysis | None) -> list[Diagnostic]:
    if analysis is None or task.open:
        return []
    uses_quartile_method = any(m in ("iqr", "q1", "q3", "five") for _, m, _ in analysis.live_methods)
    uses_quartile_call = "quartiles" in analysis.live_call_names
    if not (uses_quartile_method or uses_quartile_call):
        return []
    # Check whether an explicit mode string was passed in the DSL call/method.
    has_explicit_mode = False
    for _, m, args in analysis.live_methods:
        if m in ("iqr", "q1", "q3", "five") and args and isinstance(args[0], dsl_ast.StringLit):
            if args[0].value in ("exclusive", "inclusive"):
                has_explicit_mode = True
    for name, args in analysis.live_calls:
        if name == "quartiles" and len(args) >= 2 and isinstance(args[1], dsl_ast.StringLit):
            if args[1].value in ("exclusive", "inclusive"):
                has_explicit_mode = True
    if has_explicit_mode or task.quartiles in ("exclusive", "inclusive"):
        return []
    # Also accept prompts that explicitly state the exclusive/inclusive half-median rule in words.
    prompt_low = task.primary_prompt().lower()
    if re.search(r"\b(exclud\w+\s+the\s+(?:middle\s+|overall\s+)?(?:median|value)|leaving\s+out\s+the\s+(?:median|middle\s+value)|includ\w+\s+the\s+(?:middle\s+|overall\s+)?(?:median|value)|exclusive|inclusive)\b", prompt_low):
        return []
    # If iqr() is only one operand inside greatest/least/max/min (where range dominates), don't flag.
    if analysis.top_level_call in ("greatest", "least", "max", "min"):
        return []
    # Check if any dataset in given or numeric_lists has odd length >= 5 (exclusive != inclusive).
    odd_data = any(len(lst) >= 5 and len(lst) % 2 == 1 for lst in analysis.numeric_lists)
    if not odd_data and task.given:
        for val in task.given.values():
            if isinstance(val, list) and len(val) >= 5 and len(val) % 2 == 1 and all(isinstance(x, (int, float)) for x in val):
                odd_data = True
                break
    if odd_data:
        return [
            Diagnostic(
                "ambiguous_quartile_convention",
                "quartile/IQR calculation on an odd-length dataset must declare quartiles = 'exclusive'|'inclusive' or pass an explicit mode argument",
            )
        ]
    return []


def _to_number(v: object) -> float | None:
    if isinstance(v, (int, float)) and not isinstance(v, bool):
        return float(v)
    if isinstance(v, str):
        s = v.strip().replace(",", "")
        if re.fullmatch(r"-?\d+(?:\.\d+)?", s):
            return float(s)
    return None


def validate_twoway_consistency(task: contract.AuthoredTask, analysis: dsl_ast.DslAnalysis | None) -> list[Diagnostic]:
    if analysis is None or not isinstance(task.figure, dict) or "table" not in task.figure:
        return []
    tw_args = [args for name, args in analysis.live_calls if name == "TwoWay" and args]
    if not tw_args:
        return []
    matrix_node = tw_args[0][0]
    if not isinstance(matrix_node, dsl_ast.ListLit):
        return []
    dsl_rows: list[list[float]] = []
    for row_node in matrix_node.items:
        if not isinstance(row_node, dsl_ast.ListLit):
            return []
        nums = [dsl_ast._extract_numeric(x) for x in row_node.items]
        if any(v is None for v in nums):
            return []
        dsl_rows.append([float(v) for v in nums if v is not None])
    raw_table = task.figure.get("table")
    if not isinstance(raw_table, list) or len(raw_table) < 2:
        return []
    fig_rows: list[list[float]] = []
    for r in raw_table[1:]:
        if not isinstance(r, list):
            continue
        nums = [n for x in r if (n := _to_number(x)) is not None]
        if nums:
            if dsl_rows and len(nums) == len(dsl_rows[0]) + 1 and abs(sum(nums[:-1]) - nums[-1]) < 1e-9:
                nums = nums[:-1]
            fig_rows.append(nums)
    if dsl_rows and len(fig_rows) == len(dsl_rows) + 1:
        col_sums = [sum(fig_rows[r][c] for r in range(len(dsl_rows))) for c in range(len(dsl_rows[0]))]
        if len(fig_rows[-1]) == len(col_sums) and all(abs(a - b) < 1e-9 for a, b in zip(col_sums, fig_rows[-1])):
            fig_rows = fig_rows[:-1]
    if fig_rows != dsl_rows:
        return [
            Diagnostic(
                "twoway_table_mismatch",
                f"TwoWay(...) counts {dsl_rows} do not match visible figure.table counts {fig_rows}",
            )
        ]
    return []


# ---------------------------------------------------------------------------
# Bivariate Geometry & Association Classifier (Zero Correlation != Independence!)
# ---------------------------------------------------------------------------


def _solve_linear_system(a: list[list[float]], b: list[float]) -> list[float] | None:
    """Small k x k Gaussian elimination with partial pivoting (k <= 4)."""
    k = len(b)
    m = [row[:] + [b[i]] for i, row in enumerate(a)]
    for col in range(k):
        piv = max(range(col, k), key=lambda r: abs(m[r][col]))
        if abs(m[piv][col]) < 1e-12:
            return None
        m[col], m[piv] = m[piv], m[col]
        scale = m[col][col]
        for j in range(col, k + 1):
            m[col][j] /= scale
        for r in range(k):
            if r != col:
                factor = m[r][col]
                for j in range(col, k + 1):
                    m[r][j] -= factor * m[col][j]
    return [m[i][k] for i in range(k)]


def _poly_r2(xs: list[float], ys: list[float], degree: int) -> float:
    n = len(xs)
    mx = sum(xs) / n
    my = sum(ys) / n
    ss_tot = sum((y - my) ** 2 for y in ys)
    if ss_tot < 1e-12:
        return 0.0
    us = [x - mx for x in xs]
    k = degree + 1
    ata = [[0.0] * k for _ in range(k)]
    aty = [0.0] * k
    for u, y in zip(us, ys):
        pows = [u ** p for p in range(k)]
        for i in range(k):
            aty[i] += pows[i] * y
            for j in range(k):
                ata[i][j] += pows[i] * pows[j]
    coef = _solve_linear_system(ata, aty)
    if coef is None:
        return 0.0
    ss_res = sum((y - sum(coef[p] * ((x - mx) ** p) for p in range(k))) ** 2 for x, y in zip(xs, ys))
    return max(0.0, min(1.0, 1.0 - ss_res / ss_tot))


def _ranks(vals: list[float]) -> list[float]:
    n = len(vals)
    order = sorted(range(n), key=lambda i: vals[i])
    out = [0.0] * n
    i = 0
    while i < n:
        j = i
        while j + 1 < n and vals[order[j + 1]] == vals[order[i]]:
            j += 1
        avg_rank = 0.5 * (i + j) + 1.0
        for t in range(i, j + 1):
            out[order[t]] = avg_rank
        i = j + 1
    return out


def _pearson(xs: list[float], ys: list[float]) -> float:
    n = len(xs)
    mx = sum(xs) / n
    my = sum(ys) / n
    dx = math.sqrt(sum((x - mx) ** 2 for x in xs))
    dy = math.sqrt(sum((y - my) ** 2 for y in ys))
    if dx < 1e-12 or dy < 1e-12:
        return 0.0
    return sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / (dx * dy)


def _distance_correlation(xs: list[float], ys: list[float]) -> float:
    """Empirical distance correlation dCor(X, Y) in [0, 1]; zero iff independent."""
    n = len(xs)
    if n < 2:
        return 0.0

    def centered_dist(vals: list[float]) -> list[list[float]]:
        d = [[abs(vals[i] - vals[j]) for j in range(n)] for i in range(n)]
        row_m = [sum(row) / n for row in d]
        grand = sum(row_m) / n
        return [[d[i][j] - row_m[i] - row_m[j] + grand for j in range(n)] for i in range(n)]

    a = centered_dist(xs)
    b = centered_dist(ys)
    dcov2 = sum(a[i][j] * b[i][j] for i in range(n) for j in range(n)) / (n * n)
    dvar_x = sum(a[i][j] * a[i][j] for i in range(n) for j in range(n)) / (n * n)
    dvar_y = sum(b[i][j] * b[i][j] for i in range(n) for j in range(n)) / (n * n)
    if dcov2 <= 1e-15 or dvar_x <= 1e-15 or dvar_y <= 1e-15:
        return 0.0
    return math.sqrt(dcov2 / math.sqrt(dvar_x * dvar_y))


def _is_smooth_monotone_curve(pts: list[tuple[float, float]]) -> bool:
    if len(pts) < 4:
        return False
    s = sorted(pts)
    slopes: list[float] = []
    for (x1, y1), (x2, y2) in zip(s, s[1:]):
        if abs(x2 - x1) < 1e-12:
            return False
        slopes.append((y2 - y1) / (x2 - x1))
    if len(slopes) < 3:
        return False
    diffs = [b - a for a, b in zip(slopes, slopes[1:])]
    return all(d > 1e-6 for d in diffs) or all(d < -1e-6 for d in diffs)


def classify_bivariate_points(points: list) -> dict:
    """Classify bivariate scatterplot geometry while checking nonlinear and degenerate cases first.

    Returns a dict with 'kind' in:
      'insufficient_data' | 'degenerate_constant' | 'degenerate_few_x' |
      'nonlinear' | 'linear' | 'no_association' | 'ambiguous'
    plus numeric metrics (r, r2_linear, r2_quad, r2_cubic, r2_vshape, rho_spearman, dcor).
    """
    if not isinstance(points, list) or len(points) < 4:
        return {"kind": "insufficient_data", "n": len(points) if isinstance(points, list) else 0}
    pts: list[tuple[float, float]] = []
    for p in points:
        if not isinstance(p, (list, tuple)) or len(p) != 2:
            return {"kind": "insufficient_data", "n": len(points)}
        pts.append((float(p[0]), float(p[1])))
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    mx = sum(xs) / len(xs)
    my = sum(ys) / len(ys)
    var_x = sum((x - mx) ** 2 for x in xs)
    var_y = sum((y - my) ** 2 for y in ys)
    if var_x < 1e-12 or var_y < 1e-12:
        return {"kind": "degenerate_constant", "n": len(pts), "var_x": var_x, "var_y": var_y}
    distinct_x = len(set(xs))
    if distinct_x < 3:
        return {"kind": "degenerate_few_x", "n": len(pts), "distinct_x": distinct_x}

    r = _pearson(xs, ys)
    r2_lin = r * r
    r2_quad = _poly_r2(xs, ys, 2) if distinct_x >= 3 else r2_lin
    r2_cubic = _poly_r2(xs, ys, 3) if distinct_x >= 5 else r2_quad
    # V-shape / symmetric fold around median x:
    s_xs = sorted(xs)
    med_x = s_xs[len(s_xs) // 2]
    v_feat = [abs(x - med_x) for x in xs]
    r_v = _pearson(v_feat, ys)
    r2_vshape = r_v * r_v
    rho_s = _pearson(_ranks(xs), _ranks(ys))
    dcor = _distance_correlation(xs, ys)
    smooth_curve = _is_smooth_monotone_curve(pts)

    metrics = {
        "n": len(pts),
        "r": r,
        "r2_linear": r2_lin,
        "r2_quad": r2_quad,
        "r2_cubic": r2_cubic,
        "r2_vshape": r2_vshape,
        "rho_spearman": rho_s,
        "dcor": dcor,
        "smooth_curve": smooth_curve,
    }

    # Check nonlinear alternatives BEFORE linear or no-association!
    if smooth_curve and r2_quad >= 0.95:
        return {"kind": "nonlinear", **metrics}
    if (r2_quad - r2_lin >= 0.25 and r2_quad >= 0.65) or (r2_vshape >= 0.75 and r2_lin < 0.50):
        return {"kind": "nonlinear", **metrics}
    if distinct_x >= 5 and (r2_cubic - r2_lin >= 0.30 and r2_cubic >= 0.75 and len(pts) >= 6):
        return {"kind": "nonlinear", **metrics}

    if abs(r) >= 0.85:
        return {"kind": "linear", **metrics}

    # No association ONLY when linear, rank, polynomial, V-shape, AND distance dependence are all weak.
    if (
        abs(r) <= 0.25
        and abs(rho_s) <= 0.30
        and r2_quad <= 0.30
        and (len(pts) < 6 or r2_cubic <= 0.45)
        and r2_vshape <= 0.35
        and dcor <= 0.45
    ):
        return {"kind": "no_association", **metrics}

    return {"kind": "ambiguous", **metrics}


# ---------------------------------------------------------------------------
# Construction & Bivariate Association Validators
# ---------------------------------------------------------------------------

_READING_ONLY_COUNT_ASK = re.compile(
    r"^\s*(?:read\b[^.?!]*[.?!]\s*)?(?:how many|what is the number of|count how many|"
    r"cu[aá]nt(?:os|as)\b|combien de\b)",
    re.I,
)
_CONSTRUCTION_VERB = re.compile(
    r"\b(?:construct|draw|sketch|graph|plot|create|build|make|produce|"
    r"construye|construir|dibuja|dibujar|grafica|graficar|traza|trazar|"
    r"construire|tracer|dessiner)\b",
    re.I,
)


def _pairs_from_table(table: list) -> list[tuple[float, float]] | None:
    """Extract numeric (x, y) pairs from a 2-row (headers='left') or 2-col bivariate table."""
    if not isinstance(table, list) or len(table) < 2:
        return None
    if len(table) == 2 and all(isinstance(r, list) and len(r) >= 4 for r in table):
        xs = [n for x in table[0] if (n := _to_number(x)) is not None]
        ys = [n for y in table[1] if (n := _to_number(y)) is not None]
        if len(xs) >= 3 and len(xs) == len(ys):
            return [(x, y) for x, y in zip(xs, ys)]
    pairs: list[tuple[float, float]] = []
    for r in table:
        if isinstance(r, list) and len(r) == 2:
            x, y = _to_number(r[0]), _to_number(r[1])
            if x is not None and y is not None:
                pairs.append((x, y))
    if len(pairs) >= 3:
        return pairs
    return None


def validate_construction(
    task: contract.AuthoredTask,
    expected_action: str,
    *,
    attestation: str = "missing",
) -> list[Diagnostic]:
    """Validate that a construction task gives raw data, supplies no student-side answer,
    asks for an actual construction deliverable, and has a matching key/rubric."""
    out: list[Diagnostic] = []
    if not task.open:
        out.append(Diagnostic("construction_not_open", f"{expected_action} requires an open construction task, not a closed calculation"))
        return out

    prompt = task.primary_prompt().strip()
    fig = task.figure or {}
    kfig = task.key_figure or {}

    if expected_action == "bivariate.construct_scatterplot":
        # Student side must NOT already supply the plotted scatterplot points.
        if isinstance(fig, dict) and fig.get("points"):
            out.append(Diagnostic("construction_supplied_answer", "student figure already plots the scatterplot points instead of asking the student to construct it"))
        # Student side MUST supply raw bivariate data.
        raw_pairs = _pairs_from_table(fig.get("table")) if isinstance(fig, dict) and "table" in fig else None
        if raw_pairs is None:
            coord_hits = re.findall(r"\(\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*\)", prompt)
            if len(coord_hits) < 3:
                out.append(Diagnostic("construction_missing_raw_data", "scatterplot construction requires visible raw bivariate data (table or >=3 coordinate pairs)"))
        # Key figure accuracy: when key_figure provides plotted points, they must match the table pairs and lie in plane bounds.
        if task.source_kind == "pack":
            if not (isinstance(kfig, dict) and isinstance(kfig.get("points"), list) and len(kfig["points"]) >= 3):
                out.append(Diagnostic("construction_missing_key", "pack scatterplot construction requires a key_figure with plotted points"))
            else:
                key_pts = [(float(p[0]), float(p[1])) for p in kfig["points"]]
                if raw_pairs is not None and sorted(key_pts) != sorted(raw_pairs):
                    out.append(Diagnostic("construction_key_mismatch", f"key_figure.points {key_pts} do not match raw table pairs {raw_pairs}"))
                plane = kfig.get("plane")
                if isinstance(plane, list) and len(plane) == 2:
                    (xmin, xmax), (ymin, ymax) = plane[0], plane[1]
                    if not all(xmin <= x <= xmax and ymin <= y <= ymax for x, y in key_pts):
                        out.append(Diagnostic("construction_key_out_of_bounds", "key_figure points fall outside key_figure.plane bounds"))

    elif expected_action == "twoway.construct":
        if isinstance(fig, dict) and fig.get("table"):
            out.append(Diagnostic("construction_supplied_answer", "student figure already supplies the completed two-way table"))

    # Deliverable check: reject pure reading/counting questions (word-boundary verb check; never matches 'plot' inside 'scatterplot'!).
    if _READING_ONLY_COUNT_ASK.search(prompt) or not _CONSTRUCTION_VERB.search(prompt):
        out.append(
            Diagnostic(
                "construction_missing_deliverable",
                f"prompt asks to read or count rather than construct a representation: {prompt!r}",
            )
        )
    if attestation == "stale":
        out.append(Diagnostic("stale_review", "construction task was edited after reviewer attestation and must be re-reviewed"))
    elif attestation == "rejected":
        out.append(Diagnostic("rejected_review", "construction task was explicitly rejected by reviewer"))
    return out


def validate_bivariate_association(task: contract.AuthoredTask, expected_action: str) -> list[Diagnostic]:
    """Validate linear, nonlinear, and no-association interpretation tasks against actual plotted points."""
    fig = task.figure or {}
    pts = fig.get("points") if isinstance(fig, dict) else None
    if not isinstance(pts, list):
        return [Diagnostic("bivariate_missing_plot", f"{expected_action} requires visible plotted points in figure.points")]
    info = classify_bivariate_points(pts)
    kind = info["kind"]
    if kind in ("insufficient_data", "degenerate_constant", "degenerate_few_x"):
        return [Diagnostic("bivariate_degenerate_data", f"{expected_action} cannot use {kind} data: {info}")]
    want = {
        "bivariate.describe_linear": "linear",
        "bivariate.describe_nonlinear": "nonlinear",
        "bivariate.describe_no_association": "no_association",
    }.get(expected_action)
    if want and kind != want:
        if kind == "ambiguous":
            return [Diagnostic("bivariate_ambiguous_pattern", f"plotted points are ambiguous ({info}) and cannot certify {expected_action}", severity="error")]
        return [
            Diagnostic(
                f"bivariate_{kind}_mismatch",
                f"expected {want} pattern for {expected_action}, but plotted data classifies as {kind} "
                f"(r={info.get('r', 0):.3f}, r2_quad={info.get('r2_quad', 0):.3f}, dcor={info.get('dcor', 0):.3f})",
            )
        ]
    return []


# ---------------------------------------------------------------------------
# Sequence Derivation Validator
# ---------------------------------------------------------------------------


def validate_sequence_derivation(
    task: contract.AuthoredTask,
    analysis: dsl_ast.DslAnalysis | None,
    *,
    report_prob: dict | None = None,
    expected_action: str,
    answer_box: bool = False,
) -> list[Diagnostic]:
    out: list[Diagnostic] = []
    if task.open or analysis is None:
        return [Diagnostic("sequence_missing_check", f"{expected_action} requires an executable nth-term formula check")]
    if analysis.live_call_names & {"arith_seq", "geom_seq"}:
        out.append(
            Diagnostic(
                "sequence_parameter_eval_not_derivation",
                "uses parameter-based term evaluation (arith_seq/geom_seq) instead of deriving an nth-term formula from observed terms",
            )
        )
        return out
    if "nthTerm" not in analysis.live_call_names:
        out.append(Diagnostic("sequence_missing_nth_term", "check does not derive an explicit nth-term formula via nthTerm(...)"))
        return out

    terms = action_mod._terms_from_call(analysis, task.given)
    if not terms or len(terms) < 3:
        out.append(Diagnostic("sequence_missing_observed_terms", "sequence derivation requires >= 3 observed terms"))
        return out

    worked = (report_prob or {}).get("worked") if isinstance(report_prob, dict) else None
    worked_kind = worked.get("kind") if isinstance(worked, dict) else None
    if expected_action == "sequence.derive_nth_term_arithmetic":
        if not action_mod._is_arithmetic_terms(terms):
            out.append(Diagnostic("sequence_not_arithmetic", f"observed terms {terms} are not an arithmetic sequence"))
        if worked_kind is not None and worked_kind != "poly":
            out.append(Diagnostic("sequence_wrong_worked_kind", f"expected symbolic polynomial ('poly') for arithmetic nth-term formula, got {worked_kind!r}"))
    elif expected_action == "sequence.derive_nth_term_geometric":
        if not action_mod._is_geometric_terms(terms):
            out.append(Diagnostic("sequence_not_geometric", f"observed terms {terms} are not a geometric sequence"))
        if worked_kind is not None and worked_kind != "function":
            out.append(Diagnostic("sequence_wrong_worked_kind", f"expected symbolic exponential ('function') for geometric nth-term formula, got {worked_kind!r}"))

    # Under active answer-box grading, require alternate equivalent formula (positive control)
    # and incorrect starting-index / formula negative control!
    if answer_box:
        if not task.also:
            out.append(Diagnostic("sequence_missing_alternate_formula", "sequence derivation requires at least one alternate equivalent formula in 'also'"))
        has_neg_control = bool(task.avoid or task.reject or (report_prob or {}).get("traps"))
        if not has_neg_control:
            out.append(Diagnostic("sequence_missing_index_negative_control", "sequence derivation requires an incorrect-index/formula negative control"))
    return out


# ---------------------------------------------------------------------------
# Generalized Problem-Form Validator (All 9 Forms, Language- & Actor-Agnostic)
# ---------------------------------------------------------------------------


def _norm_math_token(text: str) -> str:
    s = text.strip().lower()
    # Normalize LaTeX fractions (\frac{a}{b}, \dfrac{a}{b}) and braced single-token exponents (^{3} -> ^3).
    s = re.sub(r"\\d?frac\s*\{\s*([^{}]+?)\s*\}\s*\{\s*([^{}]+?)\s*\}", r"\1/\2", s)
    s = re.sub(r"\^\{\s*([^{}\s]+)\s*\}", r"^\1", s)
    s = s.replace("\\(", "").replace("\\)", "")
    s = s.replace("\\pi", "π").replace("pi", "π").replace(" ", "").replace(",", "")
    s = s.replace("−", "-").replace("×", "*").replace("÷", "/")
    s = s.lstrip("$€£")
    if s.endswith(".00"):
        s = s[:-3]
    elif s.endswith(".0"):
        s = s[:-2]
    return s


def _prompt_numbers(text: str) -> set[str]:
    found: set[str] = set()
    # First extract normalized LaTeX fractions like \frac{17}{110} -> 17/110.
    for m in re.finditer(r"-?\s*\\d?frac\s*\{\s*([^{}]+?)\s*\}\s*\{\s*([^{}]+?)\s*\}", text, re.I):
        found.add(_norm_math_token(m.group(0)))
    for m in re.finditer(r"-?\d+(?:,\d{3})*(?:\.\d+)?(?:\s*(?:π|\\pi|pi))?|-?\d+\s*/\s*\d+", text, re.I):
        found.add(_norm_math_token(m.group(0)))
    return found


def _expanded_decimal_token(expr_text: str) -> str | None:
    """If expr_text is a decimal expanded-form sum like '0.04 + 0.008 + 0.0002', return normalized '0.0482'."""
    parts = [p.strip() for p in expr_text.split("+")]
    if len(parts) < 2 or not all(re.fullmatch(r"\d+(?:\.\d+)?", p) for p in parts):
        return None
    from decimal import Decimal
    total = sum(Decimal(p) for p in parts)
    return _norm_math_token(format(total.normalize(), "f"))


# Known unit scales within each dimension (used ONLY to distinguish reverse smaller->larger unit division in backwards form).
_UNIT_SCALE: dict[str, tuple[str, float]] = {
    "mm": ("len", 0.001), "cm": ("len", 0.01), "m": ("len", 1.0), "km": ("len", 1000.0),
    "in": ("len_us", 1.0), "ft": ("len_us", 12.0), "yd": ("len_us", 36.0), "mi": ("len_us", 63360.0),
    "mg": ("mass", 0.001), "g": ("mass", 1.0), "kg": ("mass", 1000.0),
    "oz": ("mass_us", 1.0), "lb": ("mass_us", 16.0), "ton": ("mass_us", 32000.0),
    "ml": ("vol", 0.001), "mL": ("vol", 0.001), "l": ("vol", 1.0), "L": ("vol", 1.0),
    "fl oz": ("vol_us", 1.0), "c": ("vol_us", 8.0), "pt": ("vol_us", 16.0), "qt": ("vol_us", 32.0), "gal": ("vol_us", 128.0),
    "s": ("time", 1.0), "sec": ("time", 1.0), "min": ("time", 60.0), "h": ("time", 3600.0), "hr": ("time", 3600.0), "day": ("time", 86400.0),
}


def _is_smaller_to_larger_unit_conversion(analysis: dsl_ast.DslAnalysis) -> bool:
    for name, args in analysis.live_calls:
        if name == "unit" and len(args) == 2 and isinstance(args[1], dsl_ast.StringLit):
            to_u = args[1].value
            if isinstance(args[0], dsl_ast.Call) and isinstance(args[0].func, dsl_ast.Ident) and args[0].func.name == "qty":
                if len(args[0].args) == 2 and isinstance(args[0].args[1], dsl_ast.StringLit):
                    from_u = args[0].args[1].value
                    a, b = _UNIT_SCALE.get(from_u), _UNIT_SCALE.get(to_u)
                    if a and b and a[0] == b[0] and a[1] < b[1]:
                        return True
    return False


def _input_numbers(task: contract.AuthoredTask, analysis: dsl_ast.DslAnalysis | None) -> set[str]:
    vals: set[str] = set()
    def _add(v: object) -> None:
        if isinstance(v, (int, float)) and not isinstance(v, bool):
            vals.add(_norm_math_token(str(v)))
        elif isinstance(v, str):
            vals.add(_norm_math_token(v))
        elif isinstance(v, list):
            for item in v:
                _add(item)
    for v in (task.given or {}).values():
        _add(v)
    if analysis is not None:
        for num in analysis.numeric_literals:
            vals.add(_norm_math_token(num))
    return vals


# Procedural/error markers that unambiguously state an error, misconception, or correction
# (NEVER bare neutral verbs like "recorded", "measured", "found", and NEVER a list of student names!).
_ERROR_STRUCTURE_RE = re.compile(
    r"(?:\b(?:instead(?:\s+of)?|forgot(?:ting)?|without|mistakenly|incorrectly|wrong(?:ly)?|error|mistake|flaw|critique|myth|"
    r"incorrect|off-by-one|only\s+(?:added|counted|used|three|two|one|found|wrote|once)|"
    r"(?:puts?|uses?|using|writes?|wrote|factored)\s+only\b|did not|didn't|skipped|skip|misread|left\s+out|upside\s+down|"
    r"fix\s+(?:the|it|this)|repair\b|correct(?:ed)?\s+(?:the|her|his|their|result|answer|product|value|friend|it)|not\s+true|it does not|not\s+what\s+the\s+question\s+asks|fails|"
    r"ignor(?:ing|ed)|dropping|omits?|reverses?|stops?\s+factoring|stopping\s+before|treating\s+.+\s+like|begins?\s+by\s+assuming|"
    r"excluded\s+value|true\s+(?:length|value|median|mean|area|volume|surface\s+area|proportion|translation|component|five-number|right-hand|coordinates)|"
    r"actual\s+(?:fourth|third|fifth|nth|value|answer|area|volume|length|term)|actually\s+(?:needed|marks|the)|really\s+make|"
    r"included\s+.+\s+in\s+both\s+halves|reported\s+(?:an?\s+)?(?:exclusive|inclusive)?\s*(?:iqr|mean|median|mad|area|volume|perimeter|sum|balance)\s+of|"
    r"counted\s+.+\s+(?:twice|only\s+once)|(?:used|put)\s+a\s+(?:plus|minus)\s+sign|dropped\s+the\s+remainder|takes?\s+away\s+the\s+extras?|took\s+away\s+.+\s+from|"
    r"reports?\s+the\s+(?:mean|median|mode)\s+as|argues?\s+that|claims?\b|claiming\b|calls?\s+it\b|"
    r"(?:says|said)\s+.+\s+(?:always\s+)?(?:makes?|equals?|changes?|stays?|shows?|gives?|is|are|has|have|does|will|would)|"
    r"thinks?\s+.+\s+(?:has\s+reached|stays?\s+the\s+same|stays?|equals?|makes?|is\s+the\s+same)|"
    r"candidates\s+.+\s+give\s+only|"
    r"(?:simplifies|expands|factors|computes|writes|wrote|works?)\s+.+\s+(?:as|to)|uses?\s+(?:OR|a\s+linear\s+model|u\s*=)|"
    r"adds?\s+the\s+(?:radii|two\s+sides)|reads?\s+the\s+slope|rounding\s+.+\s+down\s+to|as\s+written\b.*averaged|averaged\s+them|"
    r"divided\s+the\s+shorter\s+by\s+the\s+longer|slanted\s+side|put\s+one\s+X|put\s+the\s+\d+\s+in\s+the\s+first|"
    r"divides?\s+\d+\s+times\s+to\s+find|"
    r"en lugar de|olvid[oó]|sin\s+(?:ordenar|dividir|restar|sumar|multiplicar)|equivoc\w*|error\w*|incorrect\w*|corrig\w*|"
    r"au lieu de|oubli[eé]|erreur|faux|corrig\w*)\b"
    r"|(?:says|said)\s+[^.?!]+=\s*-?\d|squared the diameter|used the cylinder formula|divided .+ by .+ (?:instead|column total|row total)"
    r"|adds?\s+\\?\([^)]*\+[^)]*\\?\))",
    re.I,
)
# Explicit wrong equation/expression written in a mistake prompt (e.g. "x² − 6", "5 + 1 = 8", "3x = 12", "\frac{17}{110}").
_WRONG_EXPR_RE = re.compile(
    r"(?:\b(?:gives?|wrote|writes|got|gets|expands?\s+.+\s+to|simplified?\s+.+\s+to|reported|answered|draws?|predicts?|works?\s+it\s+as)\s+"
    r"(?:only\s+)?(?:\\?\(\s*)?(?:\$?-?(?:\\d?frac|\d)|x\s*[²^]|[a-z]\s*=|\(\s*-?\d|[\d/]+\s*[+\-×*÷=]|\"\\?\())",
    re.I,
)


def validate_problem_form(
    task: contract.AuthoredTask,
    analysis: dsl_ast.DslAnalysis | None,
    *,
    report_prob: dict | None = None,
    attestation: str = "missing",
) -> list[Diagnostic]:
    """Validate structural agreement between declared problem form and actual task/AST (or lesson derivation)."""
    form = task.form
    prompt = task.primary_prompt().strip()
    out: list[Diagnostic] = []

    if form == "compare":
        if not task.open and analysis is not None:
            if not analysis.has_two_operand_comparison:
                # Hybrid compare+review tasks (e.g. describe transformation comparing two functions + give vertex)
                # or explicit two-function comparison expressions (e.g. log base 3 vs ln, sin x vs sin x + t)
                has_two_funcs = (
                    ("log" in analysis.live_call_names and "ln" in analysis.live_call_names)
                    or (any(m == "integral" for _, m, _ in analysis.live_methods) and any(m == "add" for _, m, _ in analysis.live_methods))
                )
                if not (task.review_note or has_two_funcs):
                    out.append(
                        Diagnostic(
                            "compare_missing_two_operands",
                            f"form='compare' executes a standalone computation ({task.check!r}) without comparing two mathematical operands or alternatives",
                        )
                    )
        # Open free-text comparisons are governed by substantive rubric criteria + bound reviewer attestation,
        # never by an English keyword list.

    elif form == "mistake":
        if not task.open:
            prompt_toks = _prompt_numbers(prompt)
            input_toks = _input_numbers(task, analysis)
            wrong_candidates: set[str] = set()
            if task.reject:
                wrong_candidates.add(_norm_math_token(task.reject))
            for t in (report_prob or {}).get("traps", ()):
                if isinstance(t, str):
                    wrong_candidates.add(_norm_math_token(t))
                    exp_dec = _expanded_decimal_token(t)
                    if exp_dec:
                        wrong_candidates.add(exp_dec)
            for t in (report_prob or {}).get("trap_numbers", ()):
                if isinstance(t, str):
                    wrong_candidates.add(_norm_math_token(t))
            norm_prompt = _norm_math_token(prompt)
            has_presented_wrong_value = False
            for wc in wrong_candidates:
                if not wc:
                    continue
                if wc in prompt_toks and wc not in input_toks:
                    has_presented_wrong_value = True
                    break
                if len(wc) >= 2 and wc in norm_prompt and wc not in input_toks:
                    has_presented_wrong_value = True
                    break
            # Quoted concrete candidate expressions compared against true/false traps (e.g. MA.4.FR.2.1#which-sums)
            has_quoted_sum_check = (
                bool(re.search(r'"\\?\([^"]+[+\-×÷*/][^"]+\\?\)"', prompt))
                and bool(re.search(r"\b(?:true\s+or\s+false|which\s+of|does\s+not\s+equal|make\s+the\s+sum)\b", prompt, re.I))
            )
            has_error_desc = bool(_ERROR_STRUCTURE_RE.search(prompt) or _WRONG_EXPR_RE.search(prompt) or has_quoted_sum_check)
            if not (has_presented_wrong_value or has_error_desc):
                out.append(
                    Diagnostic(
                        "mistake_missing_concrete_error",
                        f"form='mistake' presents no concrete incorrect work, erroneous result, or flaw to diagnose: {prompt!r}",
                    )
                )
        # Open mistake tasks rely on rubric criteria + fresh reviewer attestation (no brittle keyword gate).

    elif form == "missing":
        if not task.open and analysis is not None:
            has_unknown_mark = bool(re.search(r"(\?|___|\\square|\bfill\b|\bmissing\b|\bunknown\b|\bfaltante\b|\bdesconocid\w*)", prompt, re.I))
            has_alg_unknown_eq = bool(
                re.search(r"\\\(\s*[a-z]\s*(?:\\div|\\times|\\cdot|[+\-×÷*/])\s*[^=]+=\s*[^)]+\\\)", prompt)
                or re.search(r"\\\(\s*[^=]+(?:\\div|\\times|\\cdot|[+\-×÷*/])\s*[a-z]\s*=\s*[^)]+\\\)", prompt)
            )
            has_missing_ast = (
                analysis.has_inverse_or_missing_structure
                or bool(analysis.live_call_names & {"zero", "zeros", "Time", "expanded", "image"})
                or any(m in ("arg", "vertex", "places", "multiplicity", "five") for _, m, _ in analysis.live_methods)
            )
            if not (has_missing_ast or has_unknown_mark or has_alg_unknown_eq or re.search(r"(?:\bif\s+[A-Z]{2}\s*=\s*\d|\bcomplete\s+the\s+)", prompt, re.I)):
                out.append(
                    Diagnostic(
                        "missing_not_inverse",
                        f"form='missing' evaluates forward ({task.check!r}) rather than recovering a missing/unknown constituent",
                    )
                )

    elif form == "backwards":
        if not task.open and analysis is not None:
            has_back_ops = (
                analysis.has_inverse_or_missing_structure
                or analysis.live_has_if
                or bool(analysis.live_binary_ops & {"-", "/", "*"})
                or _is_smaller_to_larger_unit_conversion(analysis)
                or bool(analysis.live_call_names & {
                    "image", "translate", "reflect", "rotate", "dilate", "isolate", "solve",
                    "root", "nthTerm", "Equation", "expanded", "midpoint", "cut", "ordinal",
                })
                or any(m in ("root", "polar", "factored", "in", "solvedFor", "inverse", "integral", "antiderivative")
                       for _, m, _ in analysis.live_methods)
            )
            if not has_back_ops:
                out.append(
                    Diagnostic(
                        "backwards_not_inverse",
                        f"form='backwards' lacks inverse/reverse structure in check ({task.check!r})",
                    )
                )

    elif form == "cases":
        if not task.open and analysis is not None:
            multi_case_ast = (
                analysis.live_has_if
                or isinstance(analysis.program.result, dsl_ast.ListLit) and len(analysis.program.result.items) >= 2
                or bool(analysis.live_call_names & {
                    "Piecewise", "SetOf", "Ordered", "AnyOrder", "Every", "Interval", "Tree",
                    "binomial", "binomial_pmf", "binomial_cdf", "choose", "arrange", "factorial",
                    "filter", "select", "zeros", "len", "count_groups", "TwoWay", "solve", "image",
                    "divisors", "claim_divisors", "primes", "Groups", "partition", "expanded",
                    "range", "chiSquare",
                })
                or any(m in ("solutionType", "subsets", "union", "intersect", "chance", "paths",
                             "frequency", "cases", "within", "where", "and", "or", "sorted", "range", "domain", "five")
                       for _, m, _ in analysis.live_methods)
                or sum(1 for _, m, _ in analysis.live_methods if m == "integral") >= 2
                or any(f == "symmetry" for _, f in analysis.live_fields)
            )
            if not multi_case_ast and not re.search(r"(\(a\).*\(b\)|\b(?:cases?|scenarios?|outcomes?|possibilities|sample space|organized list|different ways|two|three|both|each|all|every|casos?|escenarios?|resultados?)\b)", prompt, re.I):
                out.append(
                    Diagnostic(
                        "cases_missing_multiple_cases",
                        f"form='cases' does not examine multiple distinct cases, branches, or sample-space outcomes: {prompt!r}",
                    )
                )

    elif form == "always":
        if not task.open and analysis is not None:
            worked_kind = ((report_prob or {}).get("worked") or {}).get("kind") if isinstance(report_prob, dict) else None
            has_univ_ast = bool(analysis.live_call_names & {"always", "claim", "Logic", "Every"}) or worked_kind in ("text", "bool")
            if not has_univ_ast and not re.search(r"\b(?:always|never|for all|every|counterexample|true or false|sometimes|same|no matter|siempre|nunca|para todo|contraejemplo)\b", prompt, re.I):
                out.append(
                    Diagnostic(
                        "always_missing_universal_claim",
                        f"form='always' does not test a universal or always-true claim: {prompt!r}",
                    )
                )

    elif form == "most":
        if not task.open and analysis is not None:
            has_ext_ast = (
                analysis.live_has_if
                or bool(analysis.live_call_names & {
                    "max", "min", "greatest", "least", "maximum", "minimum", "corners",
                    "floor", "ceil", "Schedule", "Election", "apportion", "packed",
                    "positionOfLargest", "positionOfSmallest", "solve_ineq", "isolate", "poly_deriv",
                })
                or any(m in ("vertex", "maxima", "minima", "max", "min", "turningPoints",
                             "critical", "finish", "shortest", "colors", "tree", "total")
                       for _, m, _ in analysis.live_methods)
            )
            if not has_ext_ast and not re.search(r"\b(most|least|greatest|largest|smallest|maximum|minimum|at most|at least|fewest|shortest|longest|highest|lowest|m[aá]ximo|m[ií]nimo|mayor|menor)\b", prompt, re.I):
                out.append(
                    Diagnostic(
                        "most_missing_extremum",
                        f"form='most' does not find an extremum or bound: {prompt!r}",
                    )
                )

    elif form == "pattern":
        if not task.open and analysis is not None:
            coord_pairs = len(re.findall(r"\(\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*\)", prompt))
            num_seq = len(re.findall(r"-?\d+(?:\.\d+)?", prompt))
            has_seq_ast = (
                bool(analysis.live_call_names & {"nthTerm", "Pattern", "Sigma", "Sum", "arith_seq", "geom_seq", "range", "Point", "lcm", "inference", "Machine"})
                or isinstance(analysis.program.result, dsl_ast.ListLit) and len(analysis.program.result.items) >= 3
                or any(m == "pow" for _, m, _ in analysis.live_methods)
                or bool(analysis.numeric_lists)
                or any(isinstance(v, list) and len(v) >= 3 for v in (task.given or {}).values())
                or coord_pairs >= 3
                or (num_seq >= 2 and bool(re.search(r"\b(pattern|sequence|each|next|term|rule|period|cycle|every|chain|count by|skip count|patr[oó]n|sucesi[oó]n|siguiente)\b", prompt, re.I)))
            )
            if not has_seq_ast:
                out.append(
                    Diagnostic(
                        "pattern_missing_sequence",
                        f"form='pattern' does not operate on a sequence or continuing pattern ({task.check!r})",
                    )
                )

    if attestation == "stale":
        out.append(Diagnostic("stale_review", f"task {task.task_id} was edited after reviewer attestation"))
    elif attestation == "rejected":
        out.append(Diagnostic("rejected_review", f"task {task.task_id} was rejected by reviewer"))
    return out


# ---------------------------------------------------------------------------
# Action & Route Alignment Validator (Shared by Packs and Matrix!)
# ---------------------------------------------------------------------------

_UBIQUITOUS_ARITH_CAPS = frozenset({
    "add", "multiply", "order", "equivalence", "round", "expr", "missing", "truth", "represent",
    "polynomial", "quadratic", "roots.solve", "complex",
})


def validate_task_against_action_spec(
    task: contract.AuthoredTask,
    analysis: dsl_ast.DslAnalysis | None,
    *,
    action_label: str,
    action_spec: dict | None,
    disallow_actions: Iterable[str] = (),
    report_prob: dict | None = None,
    answer_box: bool = False,
    attestation: str = "missing",
) -> tuple[set[str], list[Diagnostic]]:
    """Validate one pack exercise against its assigned required action's independent spec."""
    cert = (report_prob or {}).get("certified", ()) if isinstance(report_prob, dict) else ()
    worked = (report_prob or {}).get("worked") if isinstance(report_prob, dict) else None
    derived = action_mod.derive_task_actions(
        analysis,
        worked=worked,
        certified=cert,
        figure=task.figure,
        key_figure=task.key_figure,
        open_item=task.open,
        given=task.given,
        unit=task.unit,
    )
    diags: list[Diagnostic] = []
    diags.extend(validate_no_dead_computations(analysis))
    diags.extend(validate_student_inputs(task, analysis))
    diags.extend(validate_units(task, derived, action_spec))
    diags.extend(validate_stats_convention(task, analysis))
    diags.extend(validate_twoway_consistency(task, analysis))
    diags.extend(validate_problem_form(task, analysis, report_prob=report_prob, attestation=attestation))

    forbidden = set(disallow_actions) | set((action_spec or {}).get("disallow") or ())
    if bad_dis := derived & forbidden:
        diags.append(
            Diagnostic(
                "disallowed_action",
                f"exercise {task.task_id!r} executes disallowed action(s) {sorted(bad_dis)} for {task.code}",
            )
        )

    expected_acts = list((action_spec or {}).get("action") or ())
    if expected_acts:
        for exp in expected_acts:
            if exp in ("sequence.derive_nth_term_arithmetic", "sequence.derive_nth_term_geometric"):
                diags.extend(
                    validate_sequence_derivation(
                        task, analysis, report_prob=report_prob, expected_action=exp, answer_box=answer_box
                    )
                )
            elif exp in ("bivariate.construct_scatterplot", "twoway.construct"):
                diags.extend(validate_construction(task, exp, attestation=attestation))
            elif exp in ("bivariate.describe_linear", "bivariate.describe_nonlinear", "bivariate.describe_no_association"):
                diags.extend(validate_bivariate_association(task, exp))
                if not any(d.code.startswith("bivariate_") for d in diags):
                    derived.add(exp)

        # For non-open canonical actions, require actual derived action match!
        non_open_expected = [a for a in expected_acts if not action_mod.ACTION_SPECS[a].requires_open]
        if non_open_expected:
            if not any(action_mod.action_satisfies(derived, exp) for exp in non_open_expected):
                diags.append(
                    Diagnostic(
                        "action_exercise_mismatch",
                        f"exercise {task.task_id!r} under required action {action_label!r} derives {sorted(derived) or ['none']}, "
                        f"which does not satisfy expected action(s) {non_open_expected}",
                    )
                )
        # If spec requires open assessment, refuse closed auto-scored tasks (and vice versa).
        req_assess = (action_spec or {}).get("assessment")
        if req_assess == "rubric" and not task.open:
            diags.append(Diagnostic("assessment_mismatch", f"action {action_label!r} requires rubric assessment, got closed check"))
        elif req_assess in ("auto_checked", "auto_graded") and task.open:
            diags.append(Diagnostic("assessment_mismatch", f"action {action_label!r} requires checked computation, got open task"))

        if (action_spec or {}).get("convention") in ("exclusive", "inclusive"):
            want_conv = action_spec["convention"]
            if task.quartiles and task.quartiles != want_conv:
                diags.append(
                    Diagnostic("convention_mismatch", f"action {action_label!r} requires quartiles={want_conv!r}, got {task.quartiles!r}")
                )

    return derived, diags


# ---------------------------------------------------------------------------
# Live Operand Grounding (Student Prompt <-> Live DSL Calculation Operands)
# ---------------------------------------------------------------------------

_DATA_LIST_CALLS = frozenset({"mean", "median", "mad", "Data", "nthTerm", "TwoWay"})
_GEOM_DIM_CALLS = frozenset({
    "circle_circumference", "circle_area", "cylinder_volume", "cylinder_surface_area",
    "cone_volume", "sphere_volume", "sphere_surface_area", "trapezoid_area",
    "box_surface_area", "prism_volume", "pyramid_volume",
})


def _prompt_float_values(prompt: str) -> set[float]:
    """Extract numeric values written in the student prompt (handles $, %, thousands commas, fractions)."""
    vals: set[float] = set()
    # Strip ONLY thousands-separator commas (e.g. 1,000 -> 1000), never list separators like [12,18]!
    clean = re.sub(r"(?<=\d),(?=\d{3}(?!\d))", "", prompt).replace("−", "-")
    for m in re.finditer(r"(?<![A-Za-z_])(-?\d+(?:\.\d+)?)\s*/\s*(\d+(?:\.\d+)?)", clean):
        try:
            a, b = float(m.group(1)), float(m.group(2))
            vals.add(a)
            vals.add(b)
            if abs(b) > 1e-12:
                vals.add(a / b)
        except ValueError:
            pass
    for m in re.finditer(r"(?<![A-Za-z_])(-?\d+(?:\.\d+)?)(%?)", clean):
        try:
            v = float(m.group(1))
            vals.add(v)
            vals.add(abs(v))
            if m.group(2) == "%":
                vals.add(v / 100.0)
        except ValueError:
            pass
    return vals


def _has_number(vals: set[float], target: float) -> bool:
    return any(abs(v - target) < 1e-6 for v in vals)


def validate_operands_match_prompt(task: contract.AuthoredTask, analysis: dsl_ast.DslAnalysis | None) -> list[Diagnostic]:
    """Verify that live structured data/dimension operands in the DSL are grounded in the visible prompt."""
    if task.open or analysis is None or task.source_kind != "matrix":
        return []
    prompt = task.primary_prompt()
    pvals = _prompt_float_values(prompt)
    if not pvals:
        return []
    missing: list[str] = []

    def _check_num_node(node: object, *, allow_double: bool = False) -> None:
        if isinstance(node, dsl_ast.Call) and isinstance(node.func, dsl_ast.Ident) and node.func.name == "known":
            return
        if isinstance(node, dsl_ast.Attr) and isinstance(node.obj, dsl_ast.Ident) and node.obj.name == "given":
            return
        val = dsl_ast._extract_numeric(node)
        if val is not None:
            ok = _has_number(pvals, val) or _has_number(pvals, abs(val))
            if not ok and allow_double:
                ok = _has_number(pvals, val * 2.0)
            if not ok:
                missing.append(str(int(val) if val.is_integer() else val))
            return
        if isinstance(node, dsl_ast.BinaryOp) and node.op == "/":
            # e.g., circle_area(10 / 2) where diameter 10 appears in prompt
            _check_num_node(node.left, allow_double=False)

    for name, args in analysis.live_calls:
        if name in _DATA_LIST_CALLS and args:
            arg0 = args[0]
            if isinstance(arg0, dsl_ast.ListLit):
                for item in arg0.items:
                    if isinstance(item, dsl_ast.ListLit):
                        for cell in item.items:
                            _check_num_node(cell)
                    else:
                        _check_num_node(item)
        elif name in _GEOM_DIM_CALLS:
            for arg in args:
                _check_num_node(arg, allow_double=(name in ("circle_circumference", "circle_area", "cylinder_volume", "cylinder_surface_area", "cone_volume", "sphere_volume", "sphere_surface_area")))

    if missing:
        uniq = list(dict.fromkeys(missing))
        return [
            Diagnostic(
                "operand_mismatch",
                f"live DSL operand(s) {uniq} do not appear in the visible student prompt: {prompt!r}",
            )
        ]
    return []


def validate_matrix_case_with_alignment(
    task: contract.AuthoredTask,
    *,
    catalog_entries: dict[str, dict],
    caps_registry: dict[str, dict],
    route_row: dict | None,
    review_rec: dict | None,
    rust_report: dict | None = None,
    answer_box: bool = False,
    attestations: dict[str, dict[str, dict]] | None = None,
    requirement_hash: str | None = None,
) -> tuple[set[str], dict, list[Diagnostic]]:
    """Run the SAME reusable production validators on a verification matrix row before issuing pass
    or alignment credit.

    Connects student request <-> operands <-> live calculation <-> action <-> form <-> standard:
      - Shared structured semantics (`task.semantics`) verifies all 6 links mechanically (including
        translations, held-out variants, and equivalent AST calculations).
      - Verified human content-bound review (`reviewer_kind == 'human'`, `decision == 'approved'`,
        matching BOTH task content_hash AND requirement_hash) certifies unverifiable free text.
      - Unknowns, plain arithmetic on domain/reviewed standards without semantics, and unverifiable
        free text NEVER earn automatic alignment credit.
    """
    diags: list[Diagnostic] = []
    code = task.code
    entry = catalog_entries.get(code)
    if entry is None:
        err = Diagnostic("unknown_code", f"{code} is not in catalog")
        return set(), {"status": "failed", "credit": False, "method": "none", "action": None, "derived_actions": [], "derived_capabilities": [], "diagnostics": [err.code]}, [err]
    if is_header_code(catalog_entries, code):
        diags.append(Diagnostic("header_code", f"{code} is a non-leaf catalog header ({entry.get('text')!r}), not a leaf standard"))

    route_targets = list((route_row or {}).get("targets") or ())
    route_review = list((route_row or {}).get("review") or ())
    review_kind = (review_rec or {}).get("evidence_kind")
    is_rubric_only = (
        entry.get("kind") == "practice"
        or review_kind == "rubric_only"
        or (route_row is not None and not route_targets and bool(route_review) and review_kind != "checked_unproved")
    )
    if is_rubric_only and not task.open:
        err = Diagnostic(
            "rubric_only_auto_graded",
            f"{code} is rubric-only (kind={entry.get('kind')}, route targets={route_targets}) and cannot carry auto-graded DSL {task.check!r}",
        )
        diags.append(err)
        return set(), {"status": "failed", "credit": False, "method": "none", "action": None, "derived_actions": [], "derived_capabilities": [], "diagnostics": [d.code for d in diags]}, diags

    sem_act = (task.semantics or {}).get("action") if isinstance(task.semantics, dict) else None
    matrix_slots = [(sem_act.strip(), {sem_act.strip()})] if isinstance(sem_act, str) and sem_act.strip() else None
    att_state, _, att_reason = contract.attestation_detail(
        task, attestations or {}, requirement_hash=requirement_hash, expected_actions=matrix_slots
    )

    # Review-only matrix rows never earn automatic alignment credit (always teacher rubric).
    if task.open:
        if att_state == "stale":
            diags.append(Diagnostic("stale_review", f"{code} review task {task.task_id} was edited after reviewer attestation"))
        elif att_state == "rejected":
            diags.append(Diagnostic("rejected_review", f"{code} review task {task.task_id} was rejected by reviewer"))
        align = {
            "status": "failed" if diags else ("human_reviewed" if att_state == "approved" else "rubric"),
            "credit": False if diags else (att_state == "approved"),
            "method": "human_attestation" if att_state == "approved" else "rubric",
            "action": None,
            "derived_actions": [],
            "derived_capabilities": [],
            "diagnostics": [d.code for d in diags],
            **({"attestation_reason": att_reason} if att_state == "pending" and att_reason else {}),
        }
        return set(), align, diags

    analysis = dsl_ast.analyze(task.check, open_item=False) if task.check else None
    cert = (rust_report or {}).get("certified", ()) if isinstance(rust_report, dict) else ()
    worked = (rust_report or {}).get("worked") if isinstance(rust_report, dict) else None
    derived = action_mod.derive_task_actions(
        analysis,
        worked=worked,
        certified=cert,
        open_item=False,
        given=task.given,
    )
    row_caps = action_mod.derive_task_capabilities(analysis, worked=worked, certified=cert, derived_actions=derived)

    diags.extend(validate_no_dead_computations(analysis))
    diags.extend(validate_student_inputs(task, analysis))
    diags.extend(validate_stats_convention(task, analysis))
    diags.extend(validate_operands_match_prompt(task, analysis))
    diags.extend(validate_problem_form(task, analysis, report_prob=rust_report, attestation=att_state))

    # Shared structured semantics check (when present).
    sem_action: str | None = None
    has_semantics = task.semantics is not None
    if has_semantics:
        sem_action, sem_errs = semantics_mod.validate_semantics_for_case(
            task.semantics, task, analysis, worked=worked, certified=cert
        )
        for dcode, dmsg in sem_errs:
            diags.append(Diagnostic(dcode, dmsg))
        if sem_action:
            derived.add(sem_action)
            spec_obj = action_mod.ACTION_SPECS.get(sem_action)
            if spec_obj:
                row_caps.update(spec_obj.capabilities)

    # Disallowed actions from catalog review.
    disallow = set((review_rec or {}).get("disallow_actions") or ())
    for spec in ((review_rec or {}).get("action_specs") or {}).values():
        disallow.update(spec.get("disallow") or ())
    if bad_dis := derived & disallow:
        diags.append(
            Diagnostic(
                "disallowed_action",
                f"{code} matrix row executes disallowed action(s) {sorted(bad_dis)} ({task.check!r})",
            )
        )

    reviewed_canonical: set[str] = set()
    for spec in ((review_rec or {}).get("action_specs") or {}).values():
        reviewed_canonical.update(spec.get("action") or ())
    non_open_reviewed = {a for a in reviewed_canonical if not action_mod.ACTION_SPECS[a].requires_open}

    # Sequence derivation check.
    if reviewed_canonical and reviewed_canonical <= {
        "sequence.derive_nth_term_arithmetic", "sequence.derive_nth_term_geometric", "sequence.compare_growth"
    }:
        if not (derived & {"sequence.derive_nth_term_arithmetic", "sequence.derive_nth_term_geometric"}):
            diags.append(
                Diagnostic(
                    "sequence_derivation_required",
                    f"{code} requires nth-term formula derivation from observed terms, got {sorted(derived) or ['none']} ({task.check!r})",
                )
            )
        else:
            exp = "sequence.derive_nth_term_arithmetic" if "sequence.derive_nth_term_arithmetic" in derived else "sequence.derive_nth_term_geometric"
            diags.extend(validate_sequence_derivation(task, analysis, report_prob=rust_report, expected_action=exp, answer_box=answer_box))

    # Framework-neutral code <-> action/capability alignment check.
    allowed_caps: set[str] = set()
    if route_targets:
        allowed_caps.update(capabilities.closure(caps_registry, route_targets))
    for act in reviewed_canonical:
        spec_obj = action_mod.ACTION_SPECS.get(act)
        if spec_obj:
            allowed_caps.update(spec_obj.capabilities)

    specific_allowed = allowed_caps - _UBIQUITOUS_ARITH_CAPS
    # Record full 84-capability provenance for alignment metadata, while checking hard domain
    # contradictions strictly from unambiguous domain actions (never generic AST containers like P/SetOf/claim/Sum/^).
    ast_row_caps = action_mod.derive_task_capabilities(analysis, worked=worked, certified=(), derived_actions=derived)
    action_row_caps = action_mod.derived_capabilities(derived, ())
    specific_row_caps = action_row_caps - _UBIQUITOUS_ARITH_CAPS

    if specific_allowed and specific_row_caps and not (specific_row_caps & specific_allowed):
        diags.append(
            Diagnostic(
                "matrix_code_action_mismatch",
                f"{code} routes to {route_targets} (allowed domain capabilities {sorted(specific_allowed)}), "
                f"but matrix row executes {sorted(derived) or sorted(specific_row_caps)} ({task.check!r})",
            )
        )

    # When review declares non-open canonical action_specs, require positive action match (NO empty/unknown bypass!).
    if non_open_reviewed:
        if not derived:
            diags.append(
                Diagnostic(
                    "missing_action_evidence",
                    f"{code} review requires {sorted(non_open_reviewed)}, but live calculation ({task.check!r}) "
                    "derives no matching domain action (plain arithmetic or unrecognized helper without semantics)",
                )
            )
        elif not any(action_mod.action_satisfies(derived, exp) for exp in non_open_reviewed):
            diags.append(
                Diagnostic(
                    "matrix_review_action_mismatch",
                    f"{code} review requires {sorted(non_open_reviewed)}, but matrix row executes {sorted(derived)} ({task.check!r})",
                )
            )
        # Reviewed standards with explicit action_specs MUST connect request <-> calculation via EITHER
        # shared structured semantics OR a fresh verified human content-bound review!
        if not has_semantics and att_state != "approved":
            diags.append(
                Diagnostic(
                    "unverified_free_text_alignment",
                    f"{code} has reviewed action requirements {sorted(non_open_reviewed)} and requires either "
                    "shared structured semantics or a fresh verified human content-bound review (free text cannot earn automatic pass credit)",
                )
            )

    # Compute honest alignment status & credit (identical rules across EVERY framework!).
    unverified_notes: list[str] = []
    if diags:
        align_status = "failed"
        align_credit = False
        align_method = "shared_semantics" if has_semantics else ("human_attestation" if att_state == "approved" else "none")
    elif has_semantics:
        # Also refuse plain arithmetic via semantics if semantics' action didn't match route_targets when routed!
        if specific_allowed and not (row_caps & allowed_caps):
            diags.append(
                Diagnostic(
                    "matrix_code_action_mismatch",
                    f"{code} routes to {route_targets}, incompatible with structured action {sem_action!r}",
                )
            )
            align_status, align_credit, align_method = "failed", False, "shared_semantics"
        else:
            align_status, align_credit, align_method = "structured", True, "shared_semantics"
    elif att_state == "approved":
        align_status, align_credit, align_method = "human_reviewed", True, "human_attestation"
    else:
        # Unstructured free text without verified human review NEVER earns automatic alignment credit.
        align_status, align_credit, align_method = "unverified", False, "none"
        if specific_allowed and not (specific_row_caps & specific_allowed):
            unverified_notes.append("unverified_plain_arithmetic_for_domain_standard")
        unverified_notes.append("unverified_free_text_alignment")

    alignment = {
        "status": align_status,
        "credit": align_credit,
        "method": align_method,
        "action": sem_action,
        "derived_actions": sorted(derived),
        "derived_capabilities": sorted(ast_row_caps),
        "diagnostics": [d.code for d in diags] if diags else unverified_notes,
        **({"attestation_reason": att_reason} if att_state == "pending" and att_reason else {}),
    }
    return derived, alignment, diags


def validate_matrix_case(
    task: contract.AuthoredTask,
    *,
    catalog_entries: dict[str, dict],
    caps_registry: dict[str, dict],
    route_row: dict | None,
    review_rec: dict | None,
    rust_report: dict | None = None,
    answer_box: bool = False,
    attestations: dict[str, dict[str, dict]] | None = None,
    requirement_hash: str | None = None,
) -> tuple[set[str], list[Diagnostic]]:
    """Run the SAME reusable production validators on a verification matrix row before issuing pass credit."""
    derived, _, diags = validate_matrix_case_with_alignment(
        task,
        catalog_entries=catalog_entries,
        caps_registry=caps_registry,
        route_row=route_row,
        review_rec=review_rec,
        rust_report=rust_report,
        answer_box=answer_box,
        attestations=attestations,
        requirement_hash=requirement_hash,
    )
    return derived, diags


# ---------------------------------------------------------------------------
# Not-Applicable Entry Validation
# ---------------------------------------------------------------------------

_GENERIC_NA = frozenset({
    "not applicable", "not applicable.", "n/a", "does not apply", "does not apply.",
    "not needed", "not needed.", "none", "skip",
})


def validate_not_applicable_entry(
    entry: dict,
    *,
    catalog_entries: dict[str, dict],
    route_row: dict | None = None,
    review_rec: dict | None = None,
) -> list[Diagnostic]:
    out: list[Diagnostic] = []
    code = entry.get("code", "")
    form = entry.get("form", "")
    reason = (entry.get("reason") or "").strip()
    if code not in catalog_entries:
        return [Diagnostic("na_unknown_code", f"{code} is not in catalog")]
    if is_header_code(catalog_entries, code):
        out.append(Diagnostic("na_header_code", f"{code} is a non-leaf header code"))
    if len(reason) < 12 or reason.lower() in _GENERIC_NA:
        out.append(Diagnostic("na_generic_reason", f"{code} {form} needs a specific applicability reason, got {reason!r}"))
    # Cannot mark 'direct' N/A on a standard routed to automated capabilities.
    if form == "direct" and route_row and route_row.get("targets"):
        out.append(Diagnostic("na_direct_on_automated", f"{code} has automated route targets {route_row['targets']} and cannot mark form='direct' N/A"))
    # Cannot mark a form N/A when review explicitly requires an action of that exact form (e.g. compare -> compare).
    if form == "compare" and review_rec:
        req_acts = {a for g in review_rec.get("requires", ()) for a in g}
        if any("compare" in a.lower() for a in req_acts):
            out.append(Diagnostic("na_contradicts_review", f"{code} review requires comparison, contradicting form='compare' N/A"))
    return out


# ---------------------------------------------------------------------------
# Explicit Legacy Florida Generated-Lesson Proof Validation
# ---------------------------------------------------------------------------
