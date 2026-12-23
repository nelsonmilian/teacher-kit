"""Reusable canonical mathematical action registry, AST action derivation, unit dimensionality,
and explicit Rust-checker-to-Lean-claim tracing.

Shared across packs, verification matrix rows, and audit exports. Never trusts copied labels
between layers — derives mathematical actions directly from live DSL ASTs, executed Rust
reports (worked.kind, certified), visible figures, and declared units.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Iterable

import capabilities
import dsl_ast
from rust_proof.verify import CLAIMS

# check_same runs whenever a value leaves proved code and proves no specific capability.
EVERYWHERE_CHECKERS = frozenset({"check_same"})
EVAL_OPERATIONS = {"add": {"add", "sub"}, "multiply": {"mul", "div"}}


def _build_checker_to_claims() -> dict[str, tuple[str, ...]]:
    """Derive exact Rust-checker -> Lean-claim label mapping directly from verify.CLAIMS."""
    mapping: dict[str, list[str]] = {}
    for raw_name, (module, theorem) in CLAIMS.items():
        label = raw_name.replace("_", " ")
        if module == "ArithEval":
            if theorem == "eval_fractions_ok":
                mapping.setdefault("eval_fractions", []).append(label)
            elif theorem == "eval_ok":
                mapping.setdefault("eval_arith", []).append(label)
            elif theorem == "parse_ok":
                mapping.setdefault("parse_arith", []).append(label)
            elif theorem == "parse_digit_add":
                mapping.setdefault("digit_add", []).append(label)
        elif module == "SubstEval" and theorem == "eval_subst_ok":
            mapping.setdefault("eval_subst", []).append(label)
        elif theorem.endswith("_ok"):
            checker = theorem.removesuffix("_ok")
            if checker not in EVERYWHERE_CHECKERS:
                mapping.setdefault(checker, []).append(label)
    return {k: tuple(dict.fromkeys(v)) for k, v in mapping.items()}


CHECKER_TO_CLAIMS: dict[str, tuple[str, ...]] = _build_checker_to_claims()

# The proved solver's paths, as example_report.mjs names them from the solver's own certificate: the capability each
# one carries, and the claims that are about that path. Refusals and grammar misses are never exercised by an answer.
SOLVER_PATHS: dict[str, tuple[str, tuple[str, ...]]] = {
    "linear_solution": ("linear.solve", ("own fractions exact", "answer any number", "answer own fractions", "affine row",
        "exact lesson", "one unknown", "linear dispatch", "each step", "each step any number", "each step own fractions")),
    "linear_solution_compact": ("linear.solve", ("linear grammar", "unique interpretation", "lesson own fractions")),
    "linear_one_side": ("linear.solve", ("grade seven",)),
    "linear_one_side_compact": ("linear.solve", ("compact grade seven",)),
    "linear_both_sides": ("linear.balance", ("both sides", "two slopes")),
    "linear_both_sides_compact": ("linear.balance", ("compact two slopes",)),
    "linear_ray": ("linear.ray", ("exact ray",)),
    "linear_ray_compact": ("linear.ray", ()),
    "linear_two_step_ray": ("linear.ray", ("inequality and ray",)),
    "linear_two_step_ray_compact": ("linear.ray", ("compact inequality and ray",)),
    "power_roots": ("roots.solve", ("power grammar", "power dispatch", "power solutions", "compact powers", "integer extraction")),
    "power_roots_zero": ("roots.solve", ("power grammar", "power dispatch", "power solutions", "compact powers")),
}


def capability_carriers(capability: str) -> set[str]:
    """Proved Rust checker functions that carry a capability (excluding generic check_same)."""
    names: set[str] = set()
    for label in capabilities.IMPLEMENTATION.get(capability, ()):
        module, theorem = CLAIMS[label.replace(" ", "_")]
        if module == "ArithEval" and theorem == "eval_fractions_ok":
            names.add("eval_fractions")
        elif module == "SubstEval" and theorem == "eval_subst_ok":
            names.add("eval_subst")
        elif theorem.endswith("_ok"):
            names.add(theorem.removesuffix("_ok"))
    names.update(path for path, (carried, _) in SOLVER_PATHS.items() if carried == capability)
    return names - EVERYWHERE_CHECKERS


def exercised_checkers(capability: str, passed: Iterable[str]) -> list[str]:
    """Checkers among `passed` that directly exercise `capability`'s own proved code."""
    own = capability_carriers(capability)
    wanted = EVAL_OPERATIONS.get(capability)
    found: list[str] = []
    for name in passed:
        base, _, op = name.partition(":")
        if base not in own:
            continue
        if base.startswith("eval_") and (op not in wanted if wanted else op):
            continue
        found.append(name)
    return found


def claims_for_exercised_checkers(
    bound_capabilities: Iterable[str],
    passed: Iterable[str],
) -> tuple[dict[str, list[str]], list[str]]:
    """Trace executed Rust checkers -> exact Lean claim labels for bound capabilities.

    Returns (exercised_by_capability, exercised_claim_labels). Only claims whose own
    Rust checker actually executed in `passed` appear in exercised_claim_labels; static
    dependencies stay separate.
    """
    by_cap: dict[str, list[str]] = {}
    claims: list[str] = []
    seen_claims: set[str] = set()
    for cap in bound_capabilities:
        cap_claims = set(capabilities.IMPLEMENTATION.get(cap, ()))
        hits = exercised_checkers(cap, passed)
        if hits:
            by_cap[cap] = sorted(set(hits))
        for hit in hits:
            base, _, _ = hit.partition(":")
            path = SOLVER_PATHS.get(base)
            for lbl in path[1] if path else CHECKER_TO_CLAIMS.get(base, ()):
                if (path or lbl in cap_claims) and lbl not in seen_claims:
                    seen_claims.add(lbl)
                    claims.append(lbl)
    return by_cap, claims


def capabilities_of_checker(checker_name: str) -> set[str]:
    """Return every capability whose own carriers include this executed checker."""
    base, _, op = checker_name.partition(":")
    if base in EVERYWHERE_CHECKERS:
        return set()
    out: set[str] = set()
    for cap in capabilities.IMPLEMENTATION:
        if exercised_checkers(cap, (checker_name,)):
            out.add(cap)
    return out


# ---------------------------------------------------------------------------
# Unit Dimensionality (language-neutral symbols + EN/ES wording)
# ---------------------------------------------------------------------------

_UNIT_3D = re.compile(
    r"(?:\b(?:cu|cubic|cúbic\w*)\b|\b(?:cm|mm|m|km|in|ft|yd|mi|u|unit\w*|pulg\w*)\s*(?:\^3|³))",
    re.I,
)
_UNIT_2D = re.compile(
    r"(?:\b(?:sq|square|cuadrad\w*)\b|\b(?:cm|mm|m|km|in|ft|yd|mi|u|unit\w*|pulg\w*)\s*(?:\^2|²))",
    re.I,
)
_UNIT_1D = re.compile(
    r"^\s*(?:cm|mm|m|km|in|inch(?:es)?|ft|feet|foot|yd|yard(?:s)?|mi|mile(?:s)?|pulg(?:adas?)?|pies?|metros?|unidades?)\s*$",
    re.I,
)
_UNIT_MONEY = re.compile(r"(?:\$|€|£|\b(?:dollars?|cents?|dólares?|centavos?|usd)\b)", re.I)


def unit_dimension(unit_text: str | None) -> str | None:
    """Classify a unit string into '1d', '2d', '3d', 'money', or None (count/dimensionless/other)."""
    if not unit_text or not isinstance(unit_text, str):
        return None
    txt = unit_text.strip()
    if not txt:
        return None
    if _UNIT_3D.search(txt):
        return "3d"
    if _UNIT_2D.search(txt):
        return "2d"
    if _UNIT_MONEY.search(txt):
        return "money"
    if _UNIT_1D.match(txt):
        return "1d"
    return None


# ---------------------------------------------------------------------------
# Canonical Action Specs
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class ActionSpec:
    id: str
    concept: str
    capabilities: tuple[str, ...] = ()
    unit_dim: str | None = None
    requires_open: bool = False
    worked_kinds: tuple[str, ...] = ()
    family_group: str = ""


ACTION_SPECS: dict[str, ActionSpec] = {
    # Circles (strictly separating circumference vs area vs derivation)
    "circle.circumference": ActionSpec("circle.circumference", "circle", ("circle",), unit_dim="1d", family_group="circle"),
    "circle.area": ActionSpec("circle.area", "circle", ("circle",), unit_dim="2d", family_group="circle"),
    "circle.compare_area": ActionSpec("circle.compare_area", "circle", ("circle",), unit_dim="2d", family_group="circle"),
    "circle.derive_area_circumference": ActionSpec("circle.derive_area_circumference", "circle", (), requires_open=True, family_group="circle"),
    # Polygons & 2D/3D mensuration
    "polygon.area": ActionSpec("polygon.area", "area", ("area",), unit_dim="2d", family_group="area"),
    "geometry.perimeter": ActionSpec("geometry.perimeter", "perimeter", ("perimeter",), unit_dim="1d", family_group="perimeter"),
    "geometry.units_reasoning": ActionSpec("geometry.units_reasoning", "units", (), requires_open=True, family_group="units"),
    "solid.prism_volume": ActionSpec("solid.prism_volume", "solid", ("solid", "multiply"), unit_dim="3d", family_group="solid"),
    "solid.box_surface_area": ActionSpec("solid.box_surface_area", "solid", ("solid",), unit_dim="2d", family_group="solid"),
    "solid.cylinder_volume": ActionSpec("solid.cylinder_volume", "solid", ("solid",), unit_dim="3d", family_group="solid"),
    "solid.cylinder_surface_area": ActionSpec("solid.cylinder_surface_area", "solid", ("solid",), unit_dim="2d", family_group="solid"),
    "solid.cylinder_lateral_surface_area": ActionSpec("solid.cylinder_lateral_surface_area", "solid", ("solid", "circle"), unit_dim="2d", family_group="solid"),
    "solid.cone_volume": ActionSpec("solid.cone_volume", "solid", ("solid",), unit_dim="3d", family_group="solid"),
    "solid.sphere_volume": ActionSpec("solid.sphere_volume", "solid", ("solid",), unit_dim="3d", family_group="solid"),
    "solid.sphere_surface_area": ActionSpec("solid.sphere_surface_area", "solid", ("solid",), unit_dim="2d", family_group="solid"),
    "solid.pyramid_volume": ActionSpec("solid.pyramid_volume", "solid", ("solid",), unit_dim="3d", family_group="solid"),
    "solid.compare_volume": ActionSpec("solid.compare_volume", "solid", ("solid",), unit_dim="3d", family_group="solid"),
    "solid.compare_surface_area": ActionSpec("solid.compare_surface_area", "solid", ("solid",), unit_dim="2d", family_group="solid"),
    "solid.compare_curved_volumes": ActionSpec("solid.compare_curved_volumes", "solid", (), requires_open=True, family_group="solid"),
    "solid.net_explanation": ActionSpec("solid.net_explanation", "solid", (), requires_open=True, family_group="solid"),
    # Summary statistics (strictly separating mean, median, MAD, IQR, range)
    "stats.mean": ActionSpec("stats.mean", "summary", ("summary",), family_group="summary"),
    "stats.median": ActionSpec("stats.median", "summary", ("summary",), family_group="summary"),
    "stats.center": ActionSpec("stats.center", "summary", ("summary",), family_group="summary"),
    "stats.mad": ActionSpec("stats.mad", "summary", ("summary",), family_group="summary"),
    "stats.iqr": ActionSpec("stats.iqr", "summary", ("summary", "plot.data", "frequency"), family_group="summary"),
    "stats.range": ActionSpec("stats.range", "summary", ("summary",), family_group="summary"),
    "stats.spread": ActionSpec("stats.spread", "summary", ("summary",), family_group="summary"),
    "stats.compare_measures": ActionSpec("stats.compare_measures", "summary", ("summary",), family_group="summary"),
    "stats.interpret_distribution": ActionSpec("stats.interpret_distribution", "summary", (), requires_open=True, family_group="summary"),
    # Sampling & inference
    "inference.population_estimate": ActionSpec("inference.population_estimate", "inference", ("inference",), family_group="inference"),
    "inference.interval_bound": ActionSpec("inference.interval_bound", "inference", ("inference",), family_group="inference"),
    "inference.sample_proportion": ActionSpec("inference.sample_proportion", "inference", ("inference", "frequency"), family_group="inference"),
    "inference.simulation": ActionSpec("inference.simulation", "inference", (), family_group="inference"),
    "inference.evaluate_bias": ActionSpec("inference.evaluate_bias", "inference", (), requires_open=True, family_group="inference"),
    # Financial math
    "finance.simple_interest": ActionSpec("finance.simple_interest", "finance", ("finance",), family_group="finance"),
    "finance.compound_interest": ActionSpec("finance.compound_interest", "finance", ("finance",), family_group="finance"),
    "finance.compare_interest": ActionSpec("finance.compare_interest", "finance", ("finance",), family_group="finance"),
    "finance.register_balance": ActionSpec("finance.register_balance", "finance", ("money", "add"), family_group="finance"),
    "finance.qualitative_payment": ActionSpec("finance.qualitative_payment", "finance", (), requires_open=True, family_group="finance"),
    "finance.explain_compounding": ActionSpec("finance.explain_compounding", "finance", (), requires_open=True, family_group="finance"),
    # Sequences (strictly separating formula derivation from parameter-based term evaluation)
    "sequence.derive_nth_term_arithmetic": ActionSpec(
        "sequence.derive_nth_term_arithmetic", "sequence", (), worked_kinds=("poly",), family_group="sequence"
    ),
    "sequence.derive_nth_term_geometric": ActionSpec(
        "sequence.derive_nth_term_geometric", "sequence", (), worked_kinds=("function",), family_group="sequence"
    ),
    "sequence.term_eval": ActionSpec("sequence.term_eval", "sequence", ("sequence",), worked_kinds=("rational",), family_group="sequence"),
    "sequence.compare_growth": ActionSpec("sequence.compare_growth", "sequence", (), requires_open=True, family_group="sequence"),
    # Bivariate data & scatterplots
    "bivariate.construct_scatterplot": ActionSpec("bivariate.construct_scatterplot", "bivariate", (), requires_open=True, family_group="bivariate"),
    "bivariate.describe_linear": ActionSpec("bivariate.describe_linear", "bivariate", (), requires_open=True, family_group="bivariate"),
    "bivariate.describe_nonlinear": ActionSpec("bivariate.describe_nonlinear", "bivariate", (), requires_open=True, family_group="bivariate"),
    "bivariate.describe_no_association": ActionSpec("bivariate.describe_no_association", "bivariate", (), requires_open=True, family_group="bivariate"),
    "bivariate.trend_line": ActionSpec("bivariate.trend_line", "association", ("association", "line", "ratio", "function"), family_group="association"),
    "bivariate.predict": ActionSpec("bivariate.predict", "association", ("association", "line", "ratio", "function"), family_group="association"),
    "bivariate.inverse_predict": ActionSpec("bivariate.inverse_predict", "association", ("association", "line", "ratio", "function"), family_group="association"),
    "bivariate.correlation": ActionSpec("bivariate.correlation", "association", (), family_group="association"),
    "bivariate.interpret_trend": ActionSpec("bivariate.interpret_trend", "association", (), requires_open=True, family_group="association"),
    # Two-way categorical tables
    "twoway.joint": ActionSpec("twoway.joint", "frequency", ("frequency",), family_group="frequency"),
    "twoway.row_cond": ActionSpec("twoway.row_cond", "frequency", ("frequency",), family_group="frequency"),
    "twoway.col_cond": ActionSpec("twoway.col_cond", "frequency", ("frequency",), family_group="frequency"),
    "twoway.conditional": ActionSpec("twoway.conditional", "frequency", ("frequency",), family_group="frequency"),
    "twoway.marginal": ActionSpec("twoway.marginal", "frequency", ("frequency",), family_group="frequency"),
    "twoway.construct": ActionSpec("twoway.construct", "frequency", (), requires_open=True, family_group="frequency"),
    "twoway.assess_association": ActionSpec("twoway.assess_association", "frequency", (), requires_open=True, family_group="frequency"),
    # Probability
    "probability.compound": ActionSpec("probability.compound", "probability", ("probability", "frequency"), family_group="probability"),
    "probability.conditional": ActionSpec("probability.conditional", "probability", ("probability",), family_group="probability"),
    "probability.tree_compare": ActionSpec("probability.tree_compare", "probability", (), requires_open=True, family_group="probability"),
    # Algebra
    "algebra.linear_solve": ActionSpec("algebra.linear_solve", "linear", ("linear.solve", "linear.balance", "add", "multiply"), family_group="linear"),
    "algebra.system_solve": ActionSpec("algebra.system_solve", "system", ("system", "matrix"), family_group="system"),
    "algebra.system_cases": ActionSpec("algebra.system_cases", "system", (), requires_open=True, family_group="system"),
    "algebra.quadratic_solve": ActionSpec("algebra.quadratic_solve", "quadratic", ("quadratic", "polynomial", "roots.solve", "complex"), family_group="quadratic"),
    "algebra.quadratic_compare_methods": ActionSpec("algebra.quadratic_compare_methods", "quadratic", (), requires_open=True, family_group="quadratic"),
    # Generic rubric / practice / Pre-K
    "rubric.practice": ActionSpec("rubric.practice", "practice", (), requires_open=True, family_group="practice"),
    "rubric.oral_counting": ActionSpec("rubric.oral_counting", "count", (), requires_open=True, family_group="count"),
    "rubric.qualitative_explanation": ActionSpec("rubric.qualitative_explanation", "explain", (), requires_open=True, family_group="explain"),
}

# Hierarchical specialization: derived specific action satisfies its broader family action.
ACTION_PARENTS: dict[str, tuple[str, ...]] = {
    "stats.mean": ("stats.center",),
    "stats.median": ("stats.center",),
    "stats.mad": ("stats.spread",),
    "stats.iqr": ("stats.spread",),
    "stats.range": ("stats.spread",),
    "twoway.row_cond": ("twoway.conditional",),
    "twoway.col_cond": ("twoway.conditional",),
    "circle.compare_area": ("circle.area",),
    "solid.compare_volume": ("solid.cylinder_volume", "solid.cone_volume", "solid.sphere_volume"),
    "solid.cylinder_lateral_surface_area": ("solid.cylinder_surface_area",),
    "bivariate.predict": ("bivariate.trend_line",),
    "bivariate.inverse_predict": ("bivariate.trend_line",),
}


def action_satisfies(derived: set[str], required_action: str) -> bool:
    """Whether independently derived action(s) satisfy a required canonical action."""
    if required_action in derived:
        return True
    for act in derived:
        if required_action in ACTION_PARENTS.get(act, ()):
            return True
    return False


def _terms_from_call(analysis: dsl_ast.DslAnalysis, given: dict | None) -> list[float] | None:
    """Extract observed sequence terms passed to nthTerm(...) from literal or given."""
    for name, args in analysis.live_calls:
        if name != "nthTerm" or not args:
            continue
        arg0 = args[0]
        if isinstance(arg0, dsl_ast.ListLit):
            nums = [dsl_ast._extract_numeric(x) for x in arg0.items]
            if nums and all(v is not None for v in nums):
                return [float(v) for v in nums if v is not None]
        if isinstance(arg0, dsl_ast.Attr) and isinstance(arg0.obj, dsl_ast.Ident) and arg0.obj.name == "given":
            val = (given or {}).get(arg0.name)
            if isinstance(val, list) and all(isinstance(x, (int, float)) for x in val):
                return [float(x) for x in val]
    return None


def _is_arithmetic_terms(terms: list[float]) -> bool:
    if len(terms) < 3:
        return False
    diffs = [b - a for a, b in zip(terms, terms[1:])]
    return max(diffs) - min(diffs) < 1e-9 and abs(diffs[0]) > 1e-9


def _is_geometric_terms(terms: list[float]) -> bool:
    if len(terms) < 3 or any(abs(t) < 1e-12 for t in terms):
        return False
    ratios = [b / a for a, b in zip(terms, terms[1:])]
    return max(ratios) - min(ratios) < 1e-9 and abs(ratios[0] - 1.0) > 1e-9


def derive_task_actions(
    analysis: dsl_ast.DslAnalysis | None,
    *,
    worked: dict | None = None,
    certified: Iterable[str] = (),
    figure: dict | None = None,
    key_figure: dict | None = None,
    open_item: bool = False,
    given: dict | None = None,
    unit: str | None = None,
) -> set[str]:
    """Independently derive canonical mathematical action(s) from actual task artifacts."""
    derived: set[str] = set()
    cert = set(certified or ())
    worked_kind = (worked or {}).get("kind") if isinstance(worked, dict) else None

    if analysis is not None:
        calls = analysis.live_call_names
        methods = analysis.live_method_pairs
        fields = analysis.live_field_pairs

        # Circles (strictly separated)
        if "circle_circumference" in calls:
            derived.add("circle.circumference")
        if "circle_area" in calls:
            derived.add("circle.area")
            if analysis.has_two_operand_comparison:
                derived.add("circle.compare_area")

        # Polygons & perimeter
        if calls & {"triangle_area", "trapezoid_area", "rect_area", "polygon_area"}:
            derived.add("polygon.area")
        if "polygon_perimeter" in calls:
            derived.add("geometry.perimeter")

        # Solids
        if "prism_volume" in calls:
            derived.add("solid.prism_volume")
        elif "box_surface_area" in calls:
            derived.add("solid.box_surface_area")
        if "cylinder_volume" in calls:
            derived.add("solid.cylinder_volume")
        if "cone_volume" in calls:
            derived.add("solid.cone_volume")
        if "sphere_volume" in calls:
            derived.add("solid.sphere_volume")
        if "sphere_surface_area" in calls:
            derived.add("solid.sphere_surface_area")
        if "pyramid_volume" in calls:
            derived.add("solid.pyramid_volume")
        if "cylinder_surface_area" in calls:
            if "circle_area" in calls and "-" in analysis.live_binary_ops:
                derived.add("solid.cylinder_lateral_surface_area")
            else:
                derived.add("solid.cylinder_surface_area")
        elif "circle_circumference" in calls and "*" in analysis.live_binary_ops and unit_dimension(unit) == "2d":
            derived.add("solid.cylinder_lateral_surface_area")
        if analysis.has_two_operand_comparison:
            if len(calls & {"cylinder_volume", "cone_volume", "sphere_volume", "prism_volume", "pyramid_volume"}) >= 2:
                derived.add("solid.compare_volume")
            if len(calls & {"box_surface_area", "cylinder_surface_area", "sphere_surface_area"}) >= 2:
                derived.add("solid.compare_surface_area")
        # Inverse prism height/base recovery (V / B) when unit is 1d/2d or given has volume & base
        if not derived and analysis.has_inverse_or_missing_structure and "/" in analysis.live_binary_ops:
            if given and ({"vol", "volume", "V"} & set(given)) and ({"base", "base_area", "B", "h", "height"} & set(given)):
                derived.add("solid.prism_volume")

        # Summary stats (strictly separated)
        if "mean" in calls or ("Data", "mean") in methods:
            derived.add("stats.mean")
            derived.add("stats.center")
        if "median" in calls or ("Data", "median") in methods:
            derived.add("stats.median")
            derived.add("stats.center")
        if "mad" in calls or ("Data", "mad") in methods:
            derived.add("stats.mad")
            derived.add("stats.spread")
        if "quartiles" in calls or any(m in ("iqr", "q1", "q3", "five") for _, m in methods):
            derived.add("stats.iqr")
            derived.add("stats.spread")
        if ("Data", "range") in methods:
            derived.add("stats.range")
            derived.add("stats.spread")
        if analysis.has_two_operand_comparison and (derived & {"stats.mean", "stats.median", "stats.mad", "stats.iqr", "stats.range"}):
            derived.add("stats.compare_measures")

        # Sampling & inference
        if "sample_inference" in calls:
            if ("sample_inference", "pop_est") in fields:
                derived.add("inference.population_estimate")
            if ("sample_inference", "hi") in fields or ("sample_inference", "lo") in fields:
                derived.add("inference.interval_bound")
            if ("sample_inference", "p_hat") in fields:
                derived.add("inference.sample_proportion")
        if calls & {"simulate", "sample"}:
            derived.add("inference.simulation")

        # Financial math
        if "simple_interest" in calls:
            derived.add("finance.simple_interest")
        if "compound_interest" in calls:
            derived.add("finance.compound_interest")
        if "simple_interest" in calls and "compound_interest" in calls and analysis.has_two_operand_comparison:
            derived.add("finance.compare_interest")
        if "register_balance" in calls or "check_money_cents" in cert:
            if "register_balance" in calls:
                derived.add("finance.register_balance")
            elif not (calls & {"simple_interest", "compound_interest"}):
                # Missing register entry computed from balance + transactions
                if given and ({"opening", "start", "ending", "end", "balance"} & set(given)):
                    derived.add("finance.register_balance")

        # Sequences: strictly separate formula derivation from term evaluation
        if "nthTerm" in calls:
            terms = _terms_from_call(analysis, given)
            if worked_kind == "poly" or (worked_kind is None and terms and _is_arithmetic_terms(terms)):
                derived.add("sequence.derive_nth_term_arithmetic")
            elif worked_kind == "function" or (worked_kind is None and terms and _is_geometric_terms(terms)):
                derived.add("sequence.derive_nth_term_geometric")
        if calls & {"arith_seq", "geom_seq"}:
            derived.add("sequence.term_eval")

        # Bivariate regression / correlation
        if "linreg" in calls or ("Data", "line") in methods:
            derived.add("bivariate.trend_line")
            if ("Regression", "at") in methods or any(m == "at" for _, m in methods):
                derived.add("bivariate.predict")
            elif analysis.has_inverse_or_missing_structure:
                derived.add("bivariate.inverse_predict")
        if ("Data", "r") in methods:
            derived.add("bivariate.correlation")

        # Two-way categorical tables
        if ("TwoWay", "joint") in methods:
            derived.add("twoway.joint")
        if ("TwoWay", "rowCond") in methods:
            derived.add("twoway.row_cond")
            derived.add("twoway.conditional")
        if ("TwoWay", "colCond") in methods:
            derived.add("twoway.col_cond")
            derived.add("twoway.conditional")
        if ("TwoWay", "rowMarginal") in methods or ("TwoWay", "colMarginal") in methods:
            derived.add("twoway.marginal")

        # Probability (strictly separate Grade 7 compound vs HS conditional)
        if "cond_prob" in calls:
            derived.add("probability.conditional")
        if calls & {"binomial_pmf", "binomial_cdf", "relative_freq"} or ("Tree", "chance") in methods:
            if not derived or "inference.sample_proportion" not in derived:
                if "cond_prob" not in calls and not (calls & {"simulate", "sample", "sample_inference"}):
                    derived.add("probability.compound")

        # Algebra
        if "isolate" in calls:
            derived.add("algebra.linear_solve")
        if "solve_linear" in calls or ("Equation", "meets") in methods or ("Matrix", "inverse") in methods or ("Matrix", "solutionType") in methods:
            derived.add("algebra.system_solve")
        has_quad_cert = bool(cert & {"check_quadratic_root", "check_quadratic_disc", "check_quadratic_vieta"})
        has_other_domain = bool(calls & {"poly_deriv", "integral", "Point", "Matrix", "floor", "ceil"}) or any(
            m in ("integral", "derivative") for _, m in methods
        )
        if has_quad_cert and not has_other_domain:
            derived.add("algebra.quadratic_solve")
        elif not cert and not has_other_domain:
            # Static inspection when executed cert is unavailable: only pure degree-2 P(...) quadratic solves.
            for name, args in analysis.live_calls:
                if name == "solve" and len(args) == 1 and isinstance(args[0], dsl_ast.Call) and isinstance(args[0].func, dsl_ast.Ident) and args[0].func.name == "P":
                    if args[0].args and isinstance(args[0].args[0], dsl_ast.StringLit):
                        s = args[0].args[0].value
                        if "^2" in s and "^3" not in s and "^4" not in s:
                            derived.add("algebra.quadratic_solve")
            for recv, m, _ in analysis.live_methods:
                if recv == "P" and m in ("roots", "complexRoots") and "solve" not in calls:
                    # Only classify as quadratic if a P("...^2...") literal is directly present.
                    for cname, cargs in analysis.live_calls:
                        if cname == "P" and cargs and isinstance(cargs[0], dsl_ast.StringLit):
                            s = cargs[0].value
                            if "^2" in s and "^3" not in s and "^4" not in s:
                                derived.add("algebra.quadratic_solve")

    # Open / representation-derived actions
    if open_item:
        fig = figure or {}
        kfig = key_figure or {}
        if isinstance(fig, dict) and fig.get("table") and not fig.get("points") and isinstance(kfig, dict) and kfig.get("points"):
            derived.add("bivariate.construct_scatterplot")
        if isinstance(fig, dict) and isinstance(fig.get("points"), list):
            # Exact geometric classification is performed by validators.classify_bivariate_points
            pass

    return derived


def derived_capabilities(derived_actions: set[str], certified: Iterable[str] = ()) -> set[str]:
    """Capabilities implied by the independently derived actions and executed Rust checkers."""
    caps: set[str] = set()
    for act in derived_actions:
        spec = ACTION_SPECS.get(act)
        if spec:
            caps.update(spec.capabilities)
    for chk in certified:
        caps.update(capabilities_of_checker(chk))
    return caps


# Complete DSL builtin/method/constant -> canonical capability mapping covering all 84 capabilities.
_DSL_CALL_TO_CAPS: dict[str, tuple[str, ...]] = {
    "count_groups": ("count",), "Groups": ("count",), "ordinal": ("count",),
    "expanded": ("place",),
    "Fraction": ("represent", "equivalence"), "Mixed": ("represent",), "F": ("represent", "add", "multiply"),
    "rounded": ("round",), "round": ("round",), "nearest": ("round",), "significant": ("round",),
    "floor": ("round",), "ceil": ("round",),
    "abs": ("absolute",),
    "mod": ("divide.remainder",), "divide": ("divide.remainder",),
    "gcd": ("factors",), "lcm": ("factors",), "primes": ("factors",), "divisors": ("factors",),
    "claim_divisors": ("factors",), "primePowers": ("factors",), "is_prime": ("factors",),
    "equal_share": ("partition",), "partition": ("partition",), "cut": ("partition",),
    "Ratio": ("ratio",), "proportion": ("ratio",), "unit_rate": ("ratio",),
    "pow": ("power",), "sqrt": ("power", "radical", "real.order"), "root": ("power", "radical", "real.order"),
    "log": ("log",), "ln": ("log",), "exp": ("power", "log"),
    "Complex": ("complex",), "re": ("complex",), "im": ("complex",), "conj": ("complex",),
    "Vector": ("vector",), "dot": ("vector",), "cross": ("vector",),
    "Matrix": ("matrix",), "det": ("matrix",), "inv": ("matrix",), "transpose": ("matrix",),
    "isolate": ("linear.solve", "linear.balance", "linear.ray"),
    "solve_ineq": ("linear.solve", "linear.ray", "compound"),
    "solve_linear": ("system", "matrix"),
    "power_roots": ("roots.solve", "power"),
    "solve": ("quadratic", "polynomial", "nonlinear", "roots.solve", "complex", "rational.expr"),
    "solve_complex": ("complex", "quadratic", "polynomial"),
    "Interval": ("compound", "sets"), "Every": ("compound", "trig"),
    "Line": ("line",), "slope": ("line",), "line_through": ("line",), "line_relation": ("line",),
    "Equation": ("line", "system", "linear.solve"), "Inequality": ("halfplane", "linear.ray", "compound"),
    "P": ("polynomial", "rewrite", "quadratic", "rational.expr", "function"),
    "poly_eval": ("polynomial",), "poly_gcd": ("polynomial",), "poly_deriv": ("differentiate", "polynomial"),
    "poly_int": ("integrate", "polynomial"), "poly_anti": ("integrate", "polynomial"),
    "rational": ("rational.expr", "polynomial"), "holes": ("rational.expr",), "asymptotes": ("rational.expr",),
    "nthTerm": ("sequence",), "arith_seq": ("sequence",), "geom_seq": ("sequence",),
    "Pattern": ("sequence",), "Sigma": ("sequence",), "Sum": ("add", "sequence"),
    "Relation": ("function",), "Piecewise": ("function",), "Machine": ("missing", "function"),
    "avg_rate": ("function", "line"), "affine_model": ("express", "line", "function"),
    "zero": ("function", "nonlinear", "limit"), "zeros": ("function", "polynomial", "nonlinear"),
    "qty": ("units",), "unit": ("units",), "Amount": ("money", "units"),
    "Time": ("time",), "weekday": ("time",),
    "money": ("money", "finance"), "register_balance": ("money", "finance"),
    "simple_interest": ("finance",), "compound_interest": ("finance",),
    "Shape": ("shape",), "triangle_class": ("shape",),
    "angle_pair": ("angle",), "polygon_angle_sum": ("angle",),
    "polygon_perimeter": ("perimeter",),
    "rect_area": ("area",), "triangle_area": ("area",), "trapezoid_area": ("area",), "polygon_area": ("area",),
    "prism_volume": ("solid",), "box_surface_area": ("solid",), "pyramid_volume": ("solid",),
    "cylinder_volume": ("solid",), "cylinder_surface_area": ("solid",), "cone_volume": ("solid",),
    "sphere_volume": ("solid",), "sphere_surface_area": ("solid",),
    "Point": ("plane", "line", "transform"), "dist": ("plane", "pythagoras"),
    "midpoint": ("plane",), "section_point": ("plane",),
    "hypotenuse": ("pythagoras",),
    "image": ("transform",), "translate": ("transform",), "reflect": ("transform",),
    "rotate": ("transform",), "dilate": ("transform",),
    "similar_sss": ("similar",),
    "circle_circumference": ("circle", "perimeter"), "circle_area": ("circle", "area"),
    "point_on_circle": ("circle", "conic"), "arc_sector": ("circle",),
    "sin": ("trig",), "cos": ("trig",), "tan": ("trig",), "sec": ("trig",), "csc": ("trig",), "cot": ("trig",),
    "asin": ("trig",), "acos": ("trig",), "atan": ("trig",), "degrees": ("trig",), "inDegrees": ("trig",),
    "in_degrees": ("trig",), "deg": ("trig",),
    "TwoWay": ("frequency",), "relative_freq": ("frequency",),
    "Data": ("summary", "frequency", "plot.data", "association"),
    "mean": ("summary",), "median": ("summary",), "mode": ("summary",),
    "mad": ("summary",), "quartiles": ("summary",), "variance": ("summary",), "sample_variance": ("summary",),
    "linreg": ("association",),
    "histogram": ("plot.data", "frequency"),
    "binomial": ("probability", "distribution"), "binomial_pmf": ("probability", "distribution"),
    "binomial_cdf": ("probability", "distribution"), "cond_prob": ("probability",),
    "is_independent": ("probability",), "Tree": ("probability", "enumerate"), "normal": ("distribution",),
    "factorial": ("enumerate",), "choose": ("enumerate",), "arrange": ("enumerate",),
    "sample_inference": ("inference",), "sample": ("inference",), "simulate": ("inference",),
    "Logic": ("logic",), "always": ("logic", "truth"), "claim": ("logic", "truth"),
    "SetOf": ("sets",), "intersect": ("sets",),
    "Network": ("network",), "Schedule": ("network", "optimize"), "corners": ("optimize",), "packed": ("optimize",),
    "Election": ("voting",), "apportion": ("voting",),
    "limit": ("limit",), "derivative": ("differentiate", "motion"),
    "Integral": ("integrate", "motion"), "integral": ("integrate", "motion"),
}

_DSL_METHOD_TO_CAPS: dict[str, tuple[str, ...]] = {
    "derivative": ("differentiate", "motion"), "antiderivative": ("integrate",), "integral": ("integrate", "motion"),
    "vertex": ("quadratic", "function"), "vertexForm": ("quadratic",), "turningPoints": ("function", "differentiate"),
    "inflections": ("differentiate",), "maxima": ("optimize", "differentiate"), "minima": ("optimize", "differentiate"),
    "complexRoots": ("complex", "quadratic", "polynomial"), "roots": ("quadratic", "polynomial"),
    "factored": ("polynomial", "rewrite"), "polar": ("polar", "complex"), "arg": ("complex", "polar"),
    "meets": ("system", "line"), "line": ("association",), "r": ("association",),
    "mean": ("summary",), "median": ("summary",), "mad": ("summary",), "iqr": ("summary",),
    "q1": ("summary",), "q3": ("summary",), "five": ("summary", "plot.data"), "whiskers": ("summary", "plot.data"),
    "outliers": ("summary", "plot.data"), "sd": ("summary",), "variance": ("summary",),
    "joint": ("frequency",), "rowCond": ("frequency",), "colCond": ("frequency",),
    "rowMarginal": ("frequency",), "colMarginal": ("frequency",), "relativeFrequency": ("frequency",),
    "chance": ("probability",), "paths": ("enumerate", "probability"),
    "above": ("distribution",), "below": ("distribution",), "between": ("distribution",), "cutoff": ("distribution",),
    "in": ("missing", "function"), "out": ("function",), "domain": ("function",), "range": ("function", "summary"),
    "function": ("function",), "oneToOne": ("function", "compose"),
    "det": ("matrix",), "inverse": ("matrix", "system"), "rank": ("matrix",), "solutionType": ("system", "matrix"),
    "transpose": ("matrix",), "dot": ("vector",), "cross": ("vector",),
    "distance": ("plane", "pythagoras"), "midpoint": ("plane",), "slope": ("line",),
    "colors": ("network",), "shortest": ("network",), "tree": ("network",), "critical": ("network", "optimize"),
    "borda": ("voting",), "condorcet": ("voting",), "plurality": ("voting",), "runoff": ("voting",),
    "places": ("place",), "inDegrees": ("trig",), "within": ("trig", "compound"),
    "subsets": ("sets", "enumerate"), "union": ("sets", "compound"), "intersect": ("sets", "compound"),
}


def derive_task_capabilities(
    analysis: dsl_ast.DslAnalysis | None,
    *,
    worked: dict | None = None,
    certified: Iterable[str] = (),
    derived_actions: Iterable[str] = (),
) -> set[str]:
    """Derive canonical capabilities across the full 84-capability registry from live AST, worked, and certified."""
    caps = derived_capabilities(set(derived_actions), ())
    if analysis is not None:
        for name in analysis.live_call_names:
            caps.update(_DSL_CALL_TO_CAPS.get(name, ()))
        for recv, meth in analysis.live_method_pairs:
            caps.update(_DSL_METHOD_TO_CAPS.get(meth, ()))
            if recv in _DSL_CALL_TO_CAPS:
                caps.update(_DSL_CALL_TO_CAPS[recv])
        if "^" in analysis.live_binary_ops:
            caps.add("power")
        if "I" in analysis.live_idents:
            caps.add("complex")
        if "E" in analysis.live_idents:
            caps.add("log")
        if "PI" in analysis.live_idents and not (caps & {"circle", "solid", "trig", "polar"}):
            caps.update(("circle", "trig"))
        if analysis.live_binary_ops & {"+", "-"}:
            caps.add("add")
        if analysis.live_binary_ops & {"*", "/"}:
            caps.add("multiply")
        if analysis.live_binary_ops & {"<", "<=", ">", ">=", "==", "!="}:
            caps.add("order")
    if isinstance(worked, dict):
        wk = worked.get("kind")
        if wk == "complex":
            caps.add("complex")
        elif wk == "matrix":
            caps.add("matrix")
        elif wk == "interval":
            caps.add("compound")
        elif wk == "money":
            caps.add("money")
        elif wk == "time":
            caps.add("time")
    # Include proved checkers except generic arithmetic/ubiquitous noise when higher-level AST caps exist.
    for chk in certified:
        caps.update(capabilities_of_checker(chk))
    return caps
