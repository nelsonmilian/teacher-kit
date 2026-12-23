"""Shared structured semantic model for deterministic multi-language prompt rendering
and independent live DSL AST + operand verification.

No parallel math evaluation, no fixture IDs, no standard-code tables, and no state
exceptions. All mathematical evaluation stays in Rust; Python parses the DSL AST via
`dsl_ast` and checks structural equivalence and exact operand binding against the
structured semantic spec.
"""
from __future__ import annotations

import json
import math
import re
from typing import Iterable

import actions as action_mod
import contract
import dsl_ast

SUPPORTED_LANGS = frozenset({"en", "es", "fr"})
SEMANTICS_FIELDS = frozenset({
    "action",
    "form",
    "lang",
    "operands",
    "variant",
    "actor",
    "unit",
    "exact_pi",
    "mistake",
    "compare",
    "context",
})

_ACTION_ALIASES = {
    "solid.prism_missing_height": "solid.prism_volume",
    "stats.compare_iqr": "stats.compare_measures",
    "polygon.trapezoid_area": "polygon.area",
}


def canonical_action_id(spec_action: str) -> str:
    """Map specialized semantic action names to their canonical `actions.ACTION_SPECS` ID."""
    return _ACTION_ALIASES.get(spec_action, spec_action)


def parse_semantics(raw: str, where: str = "") -> dict | None:
    """Parse and strictly validate a JSON structured semantics spec string.

    Returns `None` for empty/whitespace-only strings. Rejects duplicate JSON keys,
    non-object values, unknown fields outside `SEMANTICS_FIELDS`, unsupported languages,
    unknown actions, or malformed required fields.
    """
    if not raw or not raw.strip():
        return None
    prefix = f"{where}: " if where else ""

    def _no_dup_hook(pairs: list[tuple[str, object]]) -> dict:
        obj: dict = {}
        for k, v in pairs:
            if k in obj:
                raise ValueError(f"{prefix}duplicate JSON key {k!r} in semantics")
            obj[k] = v
        return obj

    try:
        data = json.loads(raw, object_pairs_hook=_no_dup_hook)
    except json.JSONDecodeError as exc:
        raise ValueError(f"{prefix}invalid semantics JSON: {exc}") from exc

    if not isinstance(data, dict):
        raise ValueError(f"{prefix}semantics must be a JSON object")

    unknown = set(data) - SEMANTICS_FIELDS
    if unknown:
        raise ValueError(f"{prefix}unknown semantics field(s): {sorted(unknown)}")

    action = data.get("action")
    if not isinstance(action, str) or not action.strip():
        raise ValueError(f"{prefix}semantics.action must be a non-empty string")
    canon = canonical_action_id(action)
    if canon not in action_mod.ACTION_SPECS:
        raise ValueError(f"{prefix}unknown semantics.action {action!r} (canonical {canon!r})")

    form = data.get("form")
    if not isinstance(form, str) or not form.strip():
        raise ValueError(f"{prefix}semantics.form must be a non-empty string")

    lang = data.get("lang")
    if not isinstance(lang, str) or lang not in SUPPORTED_LANGS:
        raise ValueError(f"{prefix}semantics.lang must be one of {sorted(SUPPORTED_LANGS)}, got {lang!r}")

    operands = data.get("operands")
    if not isinstance(operands, dict):
        raise ValueError(f"{prefix}semantics.operands must be a JSON object")

    for str_key in ("variant", "actor", "unit"):
        if str_key in data and data[str_key] is not None and not isinstance(data[str_key], str):
            raise ValueError(f"{prefix}semantics.{str_key} must be a string")
    if "exact_pi" in data and data["exact_pi"] is not None and not isinstance(data["exact_pi"], bool):
        raise ValueError(f"{prefix}semantics.exact_pi must be a boolean")
    for obj_key in ("mistake", "compare", "context"):
        if obj_key in data and data[obj_key] is not None and not isinstance(data[obj_key], dict):
            raise ValueError(f"{prefix}semantics.{obj_key} must be a JSON object")

    return data


# ---------------------------------------------------------------------------
# Formatting helpers for deterministic multi-language prompt rendering
# ---------------------------------------------------------------------------


def _opt(spec: dict, ops: dict, key: str, default=None):
    if key in spec and spec[key] is not None:
        return spec[key]
    if key in ops and ops[key] is not None:
        return ops[key]
    return default


def _fmt_num(val: int | float) -> str:
    if isinstance(val, bool):
        return str(val)
    if isinstance(val, int):
        return str(val)
    if isinstance(val, float) and val.is_integer():
        return str(int(val))
    return f"{val:g}"


def _fmt_money(val: int | float, *, decimals: int | None = None) -> str:
    if decimals == 2:
        return f"${val:,.2f}"
    if decimals == 0:
        return f"${val:,.0f}"
    if isinstance(val, float) and not val.is_integer():
        return f"${val:,.2f}"
    return f"${val:,.0f}"


def _fmt_list(vals: Iterable[int | float], sep: str = ", ") -> str:
    return sep.join(_fmt_num(v) for v in vals)


def _fmt_table(table: list[list[int | float]]) -> str:
    return "[" + ",".join("[" + ",".join(_fmt_num(x) for x in row) + "]" for row in table) + "]"


def _fmt_points(points: list[list[int | float]] | list[tuple[int | float, int | float]]) -> str:
    return ",".join(f"({_fmt_num(p[0])},{_fmt_num(p[1])})" for p in points)


def _fmt_unit_area(unit: str, lang: str) -> str:
    if lang == "en":
        return f"sq {unit}"
    return f"{unit}²"


def _fmt_unit_vol(unit: str, lang: str) -> str:
    if lang == "en":
        return f"cu {unit}"
    return f"{unit}³"


def _fmt_rate_pct(rate: int | float | dict | list) -> str:
    if isinstance(rate, (int, float)):
        pct = rate * 100 if 0 < abs(rate) < 1 else rate
        return _fmt_num(round(pct, 6))
    if isinstance(rate, list) and len(rate) == 2:
        return _fmt_num(round((rate[0] / rate[1]) * 100, 6))
    if isinstance(rate, dict) and "num" in rate and "den" in rate:
        return _fmt_num(round((rate["num"] / rate["den"]) * 100, 6))
    return str(rate)


def _fmt_solid_desc(solid: dict, lang: str) -> tuple[str, str]:
    shape = solid["shape"]
    unit = solid.get("unit", "cm")
    r = _fmt_num(solid["radius"]) if "radius" in solid else ""
    h = _fmt_num(solid["height"]) if "height" in solid else ""
    if lang == "es":
        if shape == "cylinder":
            return f"cilindro (radio {r} {unit}, altura {h} {unit})", "cilindro"
        if shape == "cone":
            return f"cono (radio {r} {unit}, altura {h} {unit})", "cono"
        if shape == "sphere":
            return f"esfera (radio {r} {unit})", "esfera"
        return shape, shape
    if lang == "fr":
        if shape == "cylinder":
            return f"cylindre (rayon {r} {unit}, hauteur {h} {unit})", "cylindre"
        if shape == "cone":
            return f"cône (rayon {r} {unit}, hauteur {h} {unit})", "cône"
        if shape == "sphere":
            return f"sphère (rayon {r} {unit})", "sphère"
        return shape, shape
    if shape == "cylinder":
        return f"cylinder (radius {r} {unit}, height {h} {unit})", "cylinder"
    if shape == "cone":
        return f"cone (radius {r} {unit}, height {h} {unit})", "cone"
    if shape == "sphere":
        return f"sphere (radius {r} {unit})", "sphere"
    return shape, shape


def _mode_label(mode: str, lang: str) -> str:
    if lang == "es":
        return {"exclusive": "exclusivos", "inclusive": "inclusivos"}.get(mode, mode)
    if lang == "fr":
        return {"exclusive": "exclusifs", "inclusive": "inclusifs"}.get(mode, mode)
    return mode


def _default_actor(lang: str) -> str:
    return {"en": "A student", "es": "Un estudiante", "fr": "Un élève"}[lang]


def _render_register_transactions(transactions: list[int | float], labels: list[dict] | None, lang: str) -> str:
    parts: list[str] = []
    for idx, amt in enumerate(transactions):
        meta = labels[idx] if labels and idx < len(labels) else None
        kind = meta.get("kind") if isinstance(meta, dict) else None
        target = meta.get("target") if isinstance(meta, dict) else None
        mag = _fmt_money(abs(amt), decimals=2)
        if kind == "transfer":
            if lang == "es":
                parts.append(f"transfiere {mag} a {target}" if target else f"transfiere {mag}")
            elif lang == "fr":
                parts.append(f"transfère {mag} vers {target}" if target else f"transfère {mag}")
            else:
                parts.append(f"transfer {mag} to {target}" if target else f"transfer {mag}")
        elif kind == "deposit" or (kind is None and amt >= 0):
            if lang == "es":
                parts.append(f"deposita {mag}")
            elif lang == "fr":
                parts.append(f"dépose {mag}")
            else:
                parts.append(f"deposit {mag}")
        else:
            if lang == "es":
                parts.append(f"retira {mag}")
            elif lang == "fr":
                parts.append(f"retire {mag}")
            else:
                parts.append(f"withdraw {mag}")
    return ", ".join(parts)


# ---------------------------------------------------------------------------
# Deterministic multi-language prompt renderer
# ---------------------------------------------------------------------------


def render_prompt(spec: dict) -> str:
    """Deterministically render a student prompt in en/es/fr from a structured semantics spec."""
    action = spec.get("action", "")
    canon = canonical_action_id(action)
    form = spec.get("form", "direct")
    lang = spec.get("lang", "en")
    if lang not in SUPPORTED_LANGS:
        raise ValueError(f"Unsupported semantics language {lang!r}")
    ops = spec.get("operands") or {}
    variant = _opt(spec, ops, "variant")
    actor = _opt(spec, ops, "actor") or _default_actor(lang)
    unit = _opt(spec, ops, "unit") or ""
    exact_pi = _opt(spec, ops, "exact_pi", True)
    mistake = spec.get("mistake") or {}
    compare = spec.get("compare") or {}
    ctx = spec.get("context") or {}

    # --- Circles ---
    if canon == "circle.circumference":
        if "diameter" in ops and "radius" not in ops:
            d = _fmt_num(ops["diameter"])
            u = f" {unit}" if unit else ""
            if lang == "es":
                tail = " en términos de pi" if exact_pi else ""
                return f"Halla la circunferencia exacta de un círculo con diámetro {d}{u}{tail}."
            if lang == "fr":
                tail = " en fonction de pi" if exact_pi else ""
                return f"Trouve la circonférence exacte d'un cercle de diamètre {d}{u}{tail}."
            tail = " in terms of pi" if exact_pi else ""
            return f"Find the exact circumference of a circle with diameter {d}{u}{tail}."
        r = _fmt_num(ops["radius"])
        u = f" {unit}" if unit else ""
        if lang == "es":
            tail = " en términos de pi" if exact_pi else ""
            return f"Halla la circunferencia exacta de un círculo con radio {r}{u}{tail}."
        if lang == "fr":
            tail = " en fonction de pi" if exact_pi else ""
            return f"Trouve la circonférence exacte d'un cercle de rayon {r}{u}{tail}."
        tail = " in terms of pi" if exact_pi else ""
        return f"Find the exact circumference of a circle with radius {r}{u}{tail}."

    if canon == "circle.area":
        if form == "mistake" and "diameter" in ops:
            d = _fmt_num(ops["diameter"])
            u = f" {unit}" if unit else ""
            au = f" {_fmt_unit_area(unit, lang)}" if unit else ""
            wrong = _fmt_num(mistake.get("got", ops["diameter"] ** 2))
            if lang == "es":
                return f"{actor} elevó al cuadrado el diámetro {d}{u} y escribió {wrong}π{au} para el área de un círculo. Halla el área exacta en términos de pi."
            if lang == "fr":
                return f"{actor} a élevé le diamètre {d}{u} au carré et a écrit {wrong}π{au} pour l'aire d'un cercle. Trouve l'aire exacte en fonction de pi."
            return f"{actor} squared the diameter {d}{u} and wrote {wrong}π{au} for the area of a circle. Find the exact area in terms of pi."
        r = _fmt_num(ops["radius"])
        u = f" {unit}" if unit else ""
        if lang == "es":
            tail = " en términos de pi" if exact_pi else ""
            return f"Halla el área exacta de un círculo con radio {r}{u}{tail}."
        if lang == "fr":
            tail = " en fonction de pi" if exact_pi else ""
            return f"Trouve l'aire exacte d'un cercle de rayon {r}{u}{tail}."
        tail = " in terms of pi" if exact_pi else ""
        return f"Find the exact area of a circle with radius {r}{u}{tail}."

    # --- Polygons ---
    if canon == "polygon.area":
        shape = ops.get("shape") or ("trapezoid" if action == "polygon.trapezoid_area" else "triangle")
        if shape == "trapezoid":
            b1, b2 = ops["bases"]
            h = _fmt_num(ops["height"])
            sb1, sb2 = _fmt_num(b1), _fmt_num(b2)
            if lang == "es":
                return f"Halla el área de un trapecio con bases {sb1} y {sb2} y altura {h}."
            if lang == "fr":
                return f"Trouve l'aire d'un trapèze de bases {sb1} et {sb2} et de hauteur {h}."
            return f"Find the area of a trapezoid with bases {sb1} and {sb2} and height {h}."
        if shape == "triangle":
            b, h = _fmt_num(ops["base"]), _fmt_num(ops["height"])
            if lang == "es":
                return f"Halla el área de un triángulo con base {b} y altura {h}."
            if lang == "fr":
                return f"Trouve l'aire d'un triangle de base {b} et de hauteur {h}."
            return f"Find the area of a triangle with base {b} and height {h}."
        if shape == "rectangle":
            w, h = _fmt_num(ops["width"]), _fmt_num(ops["height"])
            if lang == "es":
                return f"Halla el área de un rectángulo con ancho {w} y altura {h}."
            if lang == "fr":
                return f"Trouve l'aire d'un rectangle de largeur {w} et de hauteur {h}."
            return f"Find the area of a rectangle with width {w} and height {h}."
        raise ValueError(f"Unsupported polygon shape {shape!r}")

    # --- Solids ---
    if action == "solid.prism_missing_height" or (canon == "solid.prism_volume" and form == "missing"):
        base_area = _fmt_num(ops["base_area"])
        volume = _fmt_num(ops["volume"])
        u = unit or "cm"
        au = _fmt_unit_area(u, lang)
        vu = _fmt_unit_vol(u, lang)
        if lang == "es":
            return f"Un prisma recto tiene un área de la base de {base_area} {au} y un volumen de {volume} {vu}. Halla su altura faltante."
        if lang == "fr":
            return f"Un prisme droit a une aire de base de {base_area} {au} et un volume de {volume} {vu}. Trouve sa hauteur manquante."
        return f"A right prism has base area {base_area} {au} and volume {volume} {vu}. Find its missing height."

    if canon == "solid.box_surface_area":
        l, w, h = (_fmt_num(x) for x in ops["dimensions"])
        wrong = _fmt_num(mistake["got"]) if "got" in mistake else ""
        if form == "mistake":
            if variant == "multiplied_dims":
                if lang == "es":
                    return f"{actor} multiplicó {l} × {w} × {h} = {wrong} para hallar el área superficial de un prisma rectangular de {l} por {w} por {h}. Halla el área superficial verdadera."
                if lang == "fr":
                    return f"{actor} a multiplié {l} × {w} × {h} = {wrong} pour trouver l'aire totale d'un prisme rectangulaire de {l} par {w} par {h}. Trouve la vraie aire totale."
                return f"{actor} multiplied {l} × {w} × {h} = {wrong} to find the surface area of a {l} by {w} by {h} rectangular prism. Find the true surface area."
            if lang == "es":
                return f"{actor} sumó solo tres caras de un prisma rectangular de {l} por {w} por {h} y obtuvo {wrong}. Halla el área superficial verdadera de las seis caras."
            if lang == "fr":
                return f"{actor} a additionné seulement trois faces d'un prisme rectangulaire de {l} par {w} par {h} et a obtenu {wrong}. Trouve la vraie aire totale des six faces."
            return f"{actor} added only three faces of a {l} by {w} by {h} rectangular prism and got {wrong}. Find the true surface area of all six faces."
        if lang == "es":
            return f"Halla el área superficial de un prisma rectangular de {l} por {w} por {h}."
        if lang == "fr":
            return f"Trouve l'aire totale d'un prisme rectangulaire de {l} par {w} par {h}."
        return f"Find the surface area of a {l} by {w} by {h} rectangular prism."

    if canon == "solid.cylinder_volume":
        r, h = _fmt_num(ops["radius"]), _fmt_num(ops["height"])
        u = f" {unit}" if unit else ""
        if lang == "es":
            return f"Halla el volumen exacto de un cilindro con radio {r}{u} y altura {h}{u}."
        if lang == "fr":
            return f"Trouve le volume exact d'un cylindre de rayon {r}{u} et de hauteur {h}{u}."
        return f"Find the exact volume of a cylinder with radius {r}{u} and height {h}{u}."

    if canon == "solid.cone_volume":
        r, h = _fmt_num(ops["radius"]), _fmt_num(ops["height"])
        u = f" {unit}" if unit else ""
        vu = f" {_fmt_unit_vol(unit, lang)}" if unit else ""
        if form == "mistake":
            wrong = _fmt_num(mistake["got"])
            if variant == "short":
                if lang == "es":
                    return f"{actor} usó πr²h = {wrong}π para un cono de radio {r}{u} y altura {h}{u}. Halla el volumen exacto del cono en términos de pi."
                if lang == "fr":
                    return f"{actor} a utilisé πr²h = {wrong}π pour un cône de rayon {r}{u} et de hauteur {h}{u}. Trouve le volume exact du cône en fonction de pi."
                return f"{actor} used πr²h = {wrong}π for a cone of radius {r}{u} and height {h}{u}. Find the exact cone volume in terms of pi."
            if lang == "es":
                return f"{actor} usó la fórmula del cilindro πr²h y obtuvo {wrong}π{vu} para un cono de radio {r}{u} y altura {h}{u}. Halla el volumen exacto del cono en términos de pi."
            if lang == "fr":
                return f"{actor} a utilisé la formule du cylindre πr²h et a obtenu {wrong}π{vu} pour un cône de rayon {r}{u} et de hauteur {h}{u}. Trouve le volume exact du cône en fonction de pi."
            return f"{actor} used the cylinder formula πr²h and got {wrong}π{vu} for a cone of radius {r}{u} and height {h}{u}. Find the exact cone volume in terms of pi."
        if lang == "es":
            return f"Halla el volumen exacto de un cono con radio {r}{u} y altura {h}{u}."
        if lang == "fr":
            return f"Trouve le volume exact d'un cône de rayon {r}{u} et de hauteur {h}{u}."
        return f"Find the exact volume of a cone with radius {r}{u} and height {h}{u}."

    if canon == "solid.sphere_volume":
        r = _fmt_num(ops["radius"])
        u = f" {unit}" if unit else ""
        if lang == "es":
            return f"Halla el volumen exacto de una esfera con radio {r}{u}."
        if lang == "fr":
            return f"Trouve le volume exact d'une sphère de rayon {r}{u}."
        return f"Find the exact volume of a sphere with radius {r}{u}."

    if canon == "solid.cylinder_surface_area":
        r, h = _fmt_num(ops["radius"]), _fmt_num(ops["height"])
        u = f" {unit}" if unit else ""
        if lang == "es":
            return f"Halla el área superficial total exacta de un cilindro cerrado con radio {r}{u} y altura {h}{u}."
        if lang == "fr":
            return f"Trouve l'aire totale exacte d'un cylindre fermé de rayon {r}{u} et de hauteur {h}{u}."
        return f"Find the exact total surface area of a closed cylinder with radius {r}{u} and height {h}{u}."

    if canon == "solid.compare_volume":
        left_desc, left_name = _fmt_solid_desc(ops["left"], lang)
        right_desc, _ = _fmt_solid_desc(ops["right"], lang)
        if lang == "es":
            return f"Compara un {left_desc} y una {right_desc}: ¿cuánto mayor es el volumen exacto del {left_name}?" if ops["right"]["shape"] == "sphere" else f"Compara un {left_desc} y un {right_desc}: ¿cuánto mayor es el volumen exacto del {left_name}?"
        if lang == "fr":
            return f"Compare un {left_desc} et une {right_desc} : de combien le volume exact du {left_name} est-il plus grand ?" if ops["right"]["shape"] == "sphere" else f"Compare un {left_desc} et un {right_desc} : de combien le volume exact du {left_name} est-il plus grand ?"
        return f"Compare a {left_desc} and a {right_desc}: how much greater is the {left_name}'s exact volume?"

    # --- Summary statistics ---
    if canon == "stats.mean":
        data_str = _fmt_list(ops["data"])
        if lang == "es":
            return f"Halla la media de {data_str}."
        if lang == "fr":
            return f"Trouve la moyenne de {data_str}."
        return f"Find the mean of {data_str}."

    if canon == "stats.median":
        data_str = _fmt_list(ops["data"])
        if form == "mistake":
            pair = mistake["pair"]
            p0, p1 = _fmt_num(pair[0]), _fmt_num(pair[1])
            got = _fmt_num(mistake["got"])
            if lang == "es":
                return f"{actor} olvidó ordenar {data_str} y promedió los dos números centrales ({p0} y {p1}) para obtener {got}. Halla la mediana verdadera."
            if lang == "fr":
                return f"{actor} a oublié de trier {data_str} et a fait la moyenne des deux nombres centraux ({p0} et {p1}) pour obtenir {got}. Trouve la vraie médiane."
            return f"{actor} forgot to sort {data_str} and averaged the middle two numbers ({p0} and {p1}) to get {got}. Find the true median."
        if lang == "es":
            return f"Halla la mediana de {data_str}."
        if lang == "fr":
            return f"Trouve la médiane de {data_str}."
        return f"Find the median of {data_str}."

    if canon == "stats.mad":
        data_str = _fmt_list(ops["data"])
        if lang == "es":
            return f"Halla la desviación media absoluta de {data_str}."
        if lang == "fr":
            return f"Trouve l'écart moyen absolu de {data_str}."
        return f"Find the mean absolute deviation of {data_str}."

    if canon == "stats.iqr":
        data_str = _fmt_list(ops["data"])
        mode = ops.get("mode", "exclusive")
        ml = _mode_label(mode, lang)
        if variant == "short":
            if lang == "es":
                return f"Halla el rango intercuartílico {ml} de {data_str}."
            if lang == "fr":
                return f"Trouve l'écart interquartile {ml} de {data_str}."
            return f"Find the {mode} interquartile range of {data_str}."
        if lang == "es":
            return f"Halla el rango intercuartílico (mitades {ml}) de {data_str}."
        if lang == "fr":
            return f"Trouve l'écart interquartile (moitiés {ml}) de {data_str}."
        return f"Find the interquartile range ({mode} halves) of {data_str}."

    if canon == "stats.compare_measures":
        if "modes" in ops:
            m1, m2 = ops["modes"]
            data_str = _fmt_list(ops["data"])
            if lang == "es":
                return f"Compara el RIC ({_mode_label(m1, lang)}) y el RIC ({_mode_label(m2, lang)}) de {data_str}: ¿cuánto mayor es el RIC {m1}?"
            if lang == "fr":
                return f"Compare l'écart interquartile ({_mode_label(m1, lang)}) et ({_mode_label(m2, lang)}) de {data_str} : de combien le premier est-il plus grand ?"
            return f"Compare the {m1}-half IQR and {m2}-half IQR of {data_str}: how much greater is the {m1} IQR?"
        mode = ops.get("mode", "exclusive")
        da = _fmt_list(ops["data_a"])
        db = _fmt_list(ops["data_b"])
        if lang == "es":
            return f"Compara los RIC {_mode_label(mode, lang)} del Conjunto A [{da}] y el Conjunto B [{db}]: ¿cuánto mayor es el RIC del Conjunto A?"
        if lang == "fr":
            return f"Compare les écarts interquartiles {_mode_label(mode, lang)} de l'Ensemble A [{da}] et de l'Ensemble B [{db}] : de combien celui de A est-il plus grand ?"
        return f"Compare the {mode} IQRs of Set A [{da}] and Set B [{db}]: how much larger is Set A's IQR?"

    # --- Sampling & inference ---
    if canon == "inference.population_estimate":
        n = _fmt_num(ops["sample_size"])
        k = _fmt_num(ops["successes"])
        pop = _fmt_num(ops["population"])
        group = ctx.get("group", "students")
        pred = ctx.get("predicate", "walk to school")
        pred_short = ctx.get("predicate_short", "walk")
        if lang == "es":
            return f"En una muestra aleatoria de {n} {group}, {k} {pred}. Estima cuántos de {pop} {group} {pred_short}."
        if lang == "fr":
            return f"Dans un échantillon aléatoire de {n} {group}, {k} {pred}. Estime combien sur {pop} {group} {pred_short}."
        return f"In a random sample of {n} {group}, {k} {pred}. Estimate how many of {pop} {group} {pred_short}."

    if canon == "inference.interval_bound":
        n = _fmt_num(ops["sample_size"])
        k = _fmt_num(ops["successes"])
        moe = _fmt_num(ops["margin_of_error"])
        bound = ops.get("bound", "hi")
        label = ctx.get("label", "items")
        group = ctx.get("group", "items")
        if form == "mistake":
            wrong = _fmt_num(mistake["got"])
            if bound == "lo":
                if lang == "es":
                    return f"Para {k} {label} de {n} {group} con margen de error {moe}, {actor} sumó {moe} en lugar de restarlo y obtuvo {wrong} para el límite inferior. Halla el límite inferior correcto."
                if lang == "fr":
                    return f"Pour {k} {label} sur {n} {group} avec une marge d'erreur de {moe}, {actor} a ajouté {moe} au lieu de le soustraire et a obtenu {wrong} pour la borne inférieure. Trouve la borne inférieure correcte."
                return f"For {k} {label} out of {n} {group} with margin of error {moe}, {actor} added {moe} instead of subtracting it and got {wrong} for the lower bound. Find the correct lower bound."
            if lang == "es":
                return f"Para {k} {label} de {n} {group} con margen de error {moe}, {actor} restó {moe} en lugar de sumarlo y obtuvo {wrong} para el límite superior. Halla el límite superior correcto."
            if lang == "fr":
                return f"Pour {k} {label} sur {n} {group} avec une marge d'erreur de {moe}, {actor} a soustrait {moe} au lieu de l'ajouter et a obtenu {wrong} pour la borne supérieure. Trouve la borne supérieure correcte."
            return f"For {k} {label} out of {n} {group} with margin of error {moe}, {actor} subtracted {moe} instead of adding it and got {wrong} for the upper bound. Find the correct upper bound."
        bound_word = {"hi": "upper", "lo": "lower"}[bound]
        if lang == "es":
            bw = {"hi": "superior", "lo": "inferior"}[bound]
            return f"Para {k} {label} de {n} {group} con margen de error {moe}, halla el límite {bw}."
        if lang == "fr":
            bw = {"hi": "supérieure", "lo": "inférieure"}[bound]
            return f"Pour {k} {label} sur {n} {group} avec une marge d'erreur de {moe}, trouve la borne {bw}."
        return f"For {k} {label} out of {n} {group} with margin of error {moe}, find the {bound_word} bound."

    # --- Probability ---
    if canon == "probability.compound":
        event = ctx.get("event", "")
        if form == "mistake":
            p1, p2 = ops["probs"]
            s1 = f"{p1[0]}/{p1[1]}" if isinstance(p1, list) else _fmt_num(p1)
            s2 = f"{p2[0]}/{p2[1]}" if isinstance(p2, list) else _fmt_num(p2)
            wrong = mistake["got"]
            sw = f"{wrong[0]}/{wrong[1]}" if isinstance(wrong, list) else str(wrong)
            if lang == "es":
                return f"{actor} sumó {s1} + {s2} = {sw} para hallar la probabilidad de {event}. Halla la probabilidad compuesta exacta."
            if lang == "fr":
                return f"{actor} a additionné {s1} + {s2} = {sw} pour trouver la probabilité de {event}. Trouve la probabilité composée exacte."
            return f"{actor} added {s1} + {s2} = {sw} to find the probability of {event}. Find the exact compound probability."
        if not event:
            event = f"{ops.get('successes', '')} successes in {ops.get('trials', '')} trials"
        if lang == "es":
            return f"Halla la probabilidad de {event}."
        if lang == "fr":
            return f"Trouve la probabilité de {event}."
        return f"Find the probability of {event}."

    # --- Two-way tables ---
    if canon == "twoway.joint":
        tbl = _fmt_table(ops["table"])
        r, c = ops["row"], ops["col"]
        if lang == "es":
            return f"Para la tabla {tbl}, halla la frecuencia relativa conjunta de la celda ({r},{c})."
        if lang == "fr":
            return f"Pour le tableau {tbl}, trouve la fréquence relative conjointe de la cellule ({r},{c})."
        return f"For table {tbl}, find the joint relative frequency of cell ({r},{c})."

    if canon == "twoway.row_cond":
        table = ops["table"]
        tbl = _fmt_table(table)
        r, c = ops["row"], ops["col"]
        if form == "mistake":
            cell = table[r][c]
            row_total = sum(table[r])
            col_total = sum(row[c] for row in table)
            if lang == "es":
                return f"Usando la tabla {tbl}, {actor} dividió {cell} entre el total de la columna {col_total} en lugar del total de la fila {row_total} para hallar la proporción de la fila {r} en la columna {c}. Halla la frecuencia relativa condicional de fila correcta."
            if lang == "fr":
                return f"À partir du tableau {tbl}, {actor} a divisé {cell} par le total de la colonne {col_total} au lieu du total de la ligne {row_total} pour trouver la proportion de la ligne {r} dans la colonne {c}. Trouve la bonne fréquence relative conditionnelle de ligne."
            return f"Using table {tbl}, {actor} divided {cell} by column total {col_total} instead of row total {row_total} to find the proportion of row {r} in col {c}. Find the correct row-conditional relative frequency."
        if lang == "es":
            return f"Para la tabla {tbl}, halla la frecuencia relativa condicional de fila de la celda ({r},{c})."
        if lang == "fr":
            return f"Pour le tableau {tbl}, calculez la fréquence relative conditionnelle de ligne de la cellule ({r},{c})."
        return f"For table {tbl}, find the row conditional relative frequency of cell ({r},{c})."

    if canon == "twoway.col_cond":
        tbl = _fmt_table(ops["table"])
        r, c = ops["row"], ops["col"]
        if lang == "es":
            return f"Para la tabla {tbl}, halla la frecuencia relativa condicional de columna de la celda ({r},{c})."
        if lang == "fr":
            return f"Pour le tableau {tbl}, calculez la fréquence relative conditionnelle de colonne de la cellule ({r},{c})."
        return f"For table {tbl}, find the column-conditional relative frequency of cell ({r},{c})."

    # --- Algebra ---
    if canon == "algebra.linear_solve":
        eq = ops["equation"]
        var = ops.get("var", "x")
        if lang == "es":
            return f"Resuelve {eq} para {var}."
        if lang == "fr":
            return f"Résous {eq} pour {var}."
        return f"Solve {eq} for {var}."

    if canon == "algebra.system_solve":
        eq1, eq2 = ops["equations"]
        story = ctx.get("story", "")
        if lang == "es":
            return f"{story}Resuelve {eq1} y {eq2}."
        if lang == "fr":
            return f"{story}Résous {eq1} et {eq2}."
        return f"{story}Solve {eq1} and {eq2}."

    if canon == "algebra.quadratic_solve":
        expr = ops["expression"]
        rhs = _fmt_num(ops.get("rhs", 0))
        if lang == "es":
            return f"Resuelve {expr} = {rhs} para todas las raíces reales."
        if lang == "fr":
            return f"Résous {expr} = {rhs} pour toutes les racines réelles."
        return f"Solve {expr} = {rhs} for all real roots."

    # --- Finance ---
    if canon == "finance.register_balance":
        opening = _fmt_money(ops["opening"], decimals=2)
        tx = _render_register_transactions(ops["transactions"], ctx.get("labels"), lang)
        if lang == "es":
            return f"Empieza con {opening}, {tx}. Halla el saldo final."
        if lang == "fr":
            return f"Commence à {opening}, {tx}. Trouve le solde final."
        return f"Start at {opening}, {tx}. Find the ending balance."

    if canon == "finance.simple_interest":
        principal = _fmt_money(ops["principal"], decimals=0)
        rate = _fmt_rate_pct(ops["rate"])
        years = _fmt_num(ops["years"])
        if lang == "es":
            return f"Halla el interés simple ganado sobre {principal} al {rate}% durante {years} años."
        if lang == "fr":
            return f"Trouve l'intérêt simple gagné sur {principal} à {rate} % pendant {years} ans."
        return f"Find the simple interest earned on {principal} at {rate}% for {years} years."

    if canon == "finance.compare_interest":
        principal = _fmt_money(ops["principal"], decimals=0)
        rate = _fmt_rate_pct(ops["rate"])
        years = _fmt_num(ops["years"])
        if lang == "es":
            return f"Compara {principal} invertidos al {rate}% durante {years} años: ¿cuánto interés más genera la capitalización anual que el interés simple?"
        if lang == "fr":
            return f"Compare {principal} placés à {rate} % pendant {years} ans : combien d'intérêt en plus la capitalisation annuelle rapporte-t-elle par rapport à l'intérêt simple ?"
        return f"Compare {principal} invested at {rate}% for {years} years: how much more interest does annual compounding earn than simple interest?"

    # --- Bivariate ---
    if canon == "bivariate.predict":
        pts = _fmt_points(ops["points"])
        x = _fmt_num(ops["x"])
        if lang == "es":
            return f"Halla la predicción de la recta de tendencia en x = {x} para los puntos {pts}."
        if lang == "fr":
            return f"Trouve la prédiction de la droite de tendance en x = {x} pour les points {pts}."
        return f"Find the trend-line prediction at x = {x} for points {pts}."

    # --- Sequences ---
    if canon == "sequence.derive_nth_term_arithmetic":
        terms = _fmt_list(ops["terms"])
        if lang == "es":
            return f"Escribe una fórmula explícita para el enésimo término (n >= 1) de la sucesión aritmética {terms}."
        if lang == "fr":
            return f"Écris une formule explicite pour le n-ième terme (n >= 1) de la suite arithmétique {terms}."
        return f"Write an explicit formula for the nth term (n >= 1) of the arithmetic sequence {terms}."

    if canon == "sequence.derive_nth_term_geometric":
        terms = _fmt_list(ops["terms"])
        if form == "mistake":
            wrong = mistake["got"]
            if lang == "es":
                return f"Para la sucesión geométrica {terms} (n >= 1), {actor} escribió {wrong} en lugar de desplazar el exponente. Escribe la fórmula correcta del enésimo término."
            if lang == "fr":
                return f"Pour la suite géométrique {terms} (n >= 1), {actor} a écrit {wrong} au lieu de décaler l'exposant. Écris la bonne formule du n-ième terme."
            return f"For the geometric sequence {terms} (n >= 1), {actor} wrote {wrong} instead of shifting the exponent. Write the correct nth-term formula."
        if lang == "es":
            return f"Escribe una fórmula explícita para el enésimo término (n >= 1) de la sucesión geométrica {terms}."
        if lang == "fr":
            return f"Écris une formule explicite pour le n-ième terme (n >= 1) de la suite géométrique {terms}."
        return f"Write an explicit formula for the nth term (n >= 1) of the geometric sequence {terms}."

    raise ValueError(f"No prompt template for semantics action {action!r} (canonical {canon!r})")


# ---------------------------------------------------------------------------
# AST Structural & Operand Verification (zero parallel math evaluation)
# ---------------------------------------------------------------------------


_NUM_TOL = 1e-9


def _close(a: float, b: float) -> bool:
    return math.isclose(a, b, rel_tol=1e-9, abs_tol=_NUM_TOL)


def _norm_ws(text: str) -> str:
    return " ".join(text.split())


def _norm_expr_str(text: str) -> str:
    return re.sub(r"\s+", "", text).lower()


def _build_env(analysis: dsl_ast.DslAnalysis) -> dict[str, object]:
    env: dict[str, object] = {}
    for stmt in analysis.program.statements:
        if isinstance(stmt, dsl_ast.LetStmt) and len(stmt.names) == 1:
            env[stmt.names[0]] = stmt.value
    return env


def _unwrap(node: object, env: dict[str, object], seen: frozenset[str] = frozenset()) -> object:
    while True:
        if isinstance(node, dsl_ast.Ident) and node.name in env and node.name not in seen:
            seen = seen | {node.name}
            node = env[node.name]
            continue
        if (
            isinstance(node, dsl_ast.Call)
            and isinstance(node.func, dsl_ast.Ident)
            and node.func.name in {"rounded", "round", "money", "qty", "unit", "abs", "known", "nearest", "significant"}
            and node.args
        ):
            node = node.args[0]
            continue
        return node


def _extract_num(node: object, env: dict[str, object], given: dict | None = None) -> float | None:
    node = _unwrap(node, env)
    if isinstance(node, dsl_ast.NumberLit):
        try:
            return float(node.raw)
        except ValueError:
            return None
    if isinstance(node, dsl_ast.UnaryOp):
        inner = _extract_num(node.operand, env, given)
        if inner is None:
            return None
        if node.op == "-":
            return -inner
        if node.op == "+":
            return inner
    if isinstance(node, dsl_ast.Attr) and isinstance(node.obj, dsl_ast.Ident) and node.obj.name == "given":
        val = (given or {}).get(node.name)
        if isinstance(val, (int, float)) and not isinstance(val, bool):
            return float(val)
    if (
        isinstance(node, dsl_ast.Call)
        and isinstance(node.func, dsl_ast.Ident)
        and node.func.name == "F"
        and len(node.args) == 2
    ):
        a = _extract_num(node.args[0], env, given)
        b = _extract_num(node.args[1], env, given)
        if a is not None and b is not None and b != 0:
            return a / b
    return None


def _extract_num_or_div(node: object, env: dict[str, object], given: dict | None = None) -> float | None:
    val = _extract_num(node, env, given)
    if val is not None:
        return val
    node = _unwrap(node, env)
    if isinstance(node, dsl_ast.BinaryOp) and node.op == "/":
        a = _extract_num_or_div(node.left, env, given)
        b = _extract_num_or_div(node.right, env, given)
        if a is not None and b is not None and b != 0:
            return a / b
    return None


def _extract_num_list(node: object, env: dict[str, object], given: dict | None = None) -> list[float] | None:
    node = _unwrap(node, env)
    if isinstance(node, dsl_ast.ListLit):
        vals = [_extract_num(item, env, given) for item in node.items]
        if all(v is not None for v in vals):
            return [float(v) for v in vals if v is not None]
        return None
    if isinstance(node, dsl_ast.Attr) and isinstance(node.obj, dsl_ast.Ident) and node.obj.name == "given":
        val = (given or {}).get(node.name)
        if isinstance(val, list) and all(isinstance(x, (int, float)) and not isinstance(x, bool) for x in val):
            return [float(x) for x in val]
    return None


def _extract_table(node: object, env: dict[str, object], given: dict | None = None) -> list[list[float]] | None:
    node = _unwrap(node, env)
    if isinstance(node, dsl_ast.ListLit):
        rows: list[list[float]] = []
        for item in node.items:
            row = _extract_num_list(item, env, given)
            if row is None:
                return None
            rows.append(row)
        return rows
    if isinstance(node, dsl_ast.Attr) and isinstance(node.obj, dsl_ast.Ident) and node.obj.name == "given":
        val = (given or {}).get(node.name)
        if isinstance(val, list) and all(isinstance(r, list) and all(isinstance(x, (int, float)) for x in r) for r in val):
            return [[float(x) for x in r] for r in val]
    return None


def _extract_str(node: object, env: dict[str, object]) -> str | None:
    node = _unwrap(node, env)
    if isinstance(node, dsl_ast.StringLit):
        return node.value
    return None


def _same_list(actual: list[float] | None, expected: list[int | float], *, order_matters: bool = True) -> bool:
    if actual is None or len(actual) != len(expected):
        return False
    exp = [float(x) for x in expected]
    if order_matters:
        return all(_close(a, b) for a, b in zip(actual, exp))
    return all(_close(a, b) for a, b in zip(sorted(actual), sorted(exp)))


def _same_table(actual: list[list[float]] | None, expected: list[list[int | float]]) -> bool:
    if actual is None or len(actual) != len(expected):
        return False
    return all(_same_list(ar, er, order_matters=True) for ar, er in zip(actual, expected))


def _is_pi(node: object, env: dict[str, object]) -> bool:
    node = _unwrap(node, env)
    return isinstance(node, dsl_ast.Ident) and node.name == "PI"


def _flatten_mul_factors(node: object, env: dict[str, object], given: dict | None = None) -> tuple[bool, float, int, list[tuple[str, float]]] | None:
    """Decompose a product/division-by-constant/power AST into (has_pi, const_coeff, pi_count, var_factors).

    Actually returns `(const_coeff, pi_power, numeric_non_pi_factors_list)` — or better:
    we track exact symbolic factors with multiplicities as a tuple:
      `("pi", count)` and `("num", value)` multiplied out into `(const_coeff, pi_power, raw_num_powers)`.
    Wait: for circle/cylinder/cone/sphere AST equivalence checks we need to distinguish
    `2 * PI * r` from `PI * r ^ 2` even when `r == 2`! So DO NOT fold `r` into `const_coeff`
    when it's raised to a power or separated as a factor; preserve raw `(value, exponent)` pairs!
    """
    node = _unwrap(node, env)
    if _is_pi(node, env):
        return True, 1.0, 1, []
    num = _extract_num(node, env, given)
    if num is not None:
        return False, 1.0, 0, [("num", num)]
    if isinstance(node, dsl_ast.BinaryOp) and node.op == "^":
        base = _unwrap(node.left, env)
        exp = _extract_num(node.right, env, given)
        if exp is None or not exp.is_integer() or exp < 0 or exp > 6:
            return None
        e = int(exp)
        if _is_pi(base, env):
            return True, 1.0, e, []
        bval = _extract_num_or_div(base, env, given)
        if bval is not None:
            return False, 1.0, 0, [("pow", bval)] * e
        return None
    if isinstance(node, dsl_ast.BinaryOp) and node.op == "*":
        lf = _flatten_mul_factors(node.left, env, given)
        rf = _flatten_mul_factors(node.right, env, given)
        if lf is None or rf is None:
            return None
        return (lf[0] or rf[0]), lf[1] * rf[1], lf[2] + rf[2], lf[3] + rf[3]
    if isinstance(node, dsl_ast.BinaryOp) and node.op == "/":
        lf = _flatten_mul_factors(node.left, env, given)
        div_val = _extract_num_or_div(node.right, env, given)
        if lf is None or div_val is None or div_val == 0:
            return None
        return lf[0], lf[1] / div_val, lf[2], lf[3]
    return None


def _flatten_sum_terms(node: object, env: dict[str, object], given: dict | None = None) -> list[float] | None:
    """Flatten a `+` (and unary/binary `-`) sum into a list of literal numeric terms."""
    node = _unwrap(node, env)
    num = _extract_num(node, env, given)
    if num is not None:
        return [num]
    if isinstance(node, dsl_ast.BinaryOp) and node.op == "+":
        lt = _flatten_sum_terms(node.left, env, given)
        rt = _flatten_sum_terms(node.right, env, given)
        if lt is not None and rt is not None:
            return lt + rt
    if isinstance(node, dsl_ast.BinaryOp) and node.op == "-":
        lt = _flatten_sum_terms(node.left, env, given)
        rt = _flatten_sum_terms(node.right, env, given)
        if lt is not None and rt is not None:
            return lt + [-x for x in rt]
    if isinstance(node, dsl_ast.Call) and isinstance(node.func, dsl_ast.Ident) and node.func.name == "sum" and len(node.args) == 1:
        lst = _extract_num_list(node.args[0], env, given)
        if lst is not None:
            return lst
    return None


def _flatten_signed_terms_ast(node: object, env: dict[str, object], sign: int = 1) -> list[tuple[int, object]]:
    """Flatten top-level `+`/`-` AST into `(sign, subnode)` pairs."""
    node = _unwrap(node, env)
    if isinstance(node, dsl_ast.BinaryOp) and node.op == "+":
        return _flatten_signed_terms_ast(node.left, env, sign) + _flatten_signed_terms_ast(node.right, env, sign)
    if isinstance(node, dsl_ast.BinaryOp) and node.op == "-":
        return _flatten_signed_terms_ast(node.left, env, sign) + _flatten_signed_terms_ast(node.right, env, -sign)
    return [(sign, node)]


def _matches_multiset_with_factor(values: list[float], expected: list[float]) -> bool:
    if len(values) != len(expected):
        return False
    return all(_close(a, b) for a, b in zip(sorted(values), sorted(expected)))


def _is_circle_circumference_expr(node: object, env: dict[str, object], given: dict | None) -> tuple[bool, float | None]:
    """Check if AST matches `circle_circumference(x)` or `2 * PI * r` / `PI * d` / `PI*r + PI*r`.

    Returns `(is_circumference_shape, matched_radius_or_None)`.
    """
    node = _unwrap(node, env)
    if isinstance(node, dsl_ast.Call) and isinstance(node.func, dsl_ast.Ident) and node.func.name == "circle_circumference" and len(node.args) == 1:
        return True, _extract_num_or_div(node.args[0], env, given)
    if isinstance(node, dsl_ast.BinaryOp) and node.op == "+":
        lf = _flatten_mul_factors(node.left, env, given)
        rf = _flatten_mul_factors(node.right, env, given)
        if lf and rf and lf[2] == 1 and rf[2] == 1 and _close(lf[1], 1.0) and _close(rf[1], 1.0):
            lv = [v for _, v in lf[3]]
            rv = [v for _, v in rf[3]]
            if len(lv) == 1 and len(rv) == 1 and _close(lv[0], rv[0]):
                return True, lv[0]
    flat = _flatten_mul_factors(node, env, given)
    if flat is not None:
        _, scale, pi_pow, factors = flat
        if pi_pow == 1:
            pows = [v for k, v in factors if k == "pow"]
            nums = [v for k, v in factors if k == "num"]
            if pows:
                return False, None  # e.g. PI * r^2
            if _close(scale, 1.0) and len(nums) == 2 and any(_close(n, 2.0) for n in nums):
                other = [n for n in nums if not _close(n, 2.0)]
                r = other[0] if other else 2.0
                return True, r
            if _close(scale, 1.0) and len(nums) == 1:
                # PI * d form
                return True, nums[0] / 2.0
    return False, None


def _is_circle_area_expr(node: object, env: dict[str, object], given: dict | None) -> tuple[bool, float | None]:
    """Check if AST matches `circle_area(x)` or `PI * r^2` / `PI * r * r`."""
    node = _unwrap(node, env)
    if isinstance(node, dsl_ast.Call) and isinstance(node.func, dsl_ast.Ident) and node.func.name == "circle_area" and len(node.args) == 1:
        return True, _extract_num_or_div(node.args[0], env, given)
    flat = _flatten_mul_factors(node, env, given)
    if flat is not None:
        _, scale, pi_pow, factors = flat
        if pi_pow == 1 and _close(scale, 1.0):
            pows = [v for k, v in factors if k == "pow"]
            nums = [v for k, v in factors if k == "num"]
            if len(pows) == 2 and not nums and _close(pows[0], pows[1]):
                return True, pows[0]
            if not pows and len(nums) == 2 and _close(nums[0], nums[1]):
                return True, nums[0]
            # Handle PI * (d/2)^2 where d/2 is extracted as pow
            if len(nums) == 1 and not pows:
                return False, None
    return False, None


def _expected_circle_radius(ops: dict) -> float:
    if "radius" in ops:
        return float(ops["radius"])
    return float(ops["diameter"]) / 2.0


def _match_rate(node: object, env: dict[str, object], given: dict | None, expected_rate: float | list | dict) -> bool:
    val = _extract_num_or_div(node, env, given)
    if val is None:
        return False
    if isinstance(expected_rate, list) and len(expected_rate) == 2:
        exp = float(expected_rate[0]) / float(expected_rate[1])
    elif isinstance(expected_rate, dict) and "num" in expected_rate and "den" in expected_rate:
        exp = float(expected_rate["num"]) / float(expected_rate["den"])
    else:
        exp = float(expected_rate)
    return _close(val, exp)


def _match_prob(node: object, env: dict[str, object], given: dict | None, expected_p: float | list) -> bool:
    return _match_rate(node, env, given, expected_p)


def _match_denom(node: object, env: dict[str, object], given: dict | None, expected_terms: list[float]) -> bool:
    """True if `node` equals `sum(expected_terms)` directly OR as an explicit `+` sum of `expected_terms`."""
    expected_sum = sum(expected_terms)
    direct = _extract_num(node, env, given)
    if direct is not None:
        return _close(direct, expected_sum)
    terms = _flatten_sum_terms(node, env, given)
    if terms is not None:
        if _matches_multiset_with_factor(terms, expected_terms):
            return True
        if len(terms) == 1 and _close(terms[0], expected_sum):
            return True
    return False


def _is_cylinder_vol(node: object, env: dict[str, object], given: dict | None) -> tuple[bool, float | None, float | None]:
    node = _unwrap(node, env)
    if isinstance(node, dsl_ast.Call) and isinstance(node.func, dsl_ast.Ident) and node.func.name == "cylinder_volume" and len(node.args) == 2:
        return True, _extract_num_or_div(node.args[0], env, given), _extract_num_or_div(node.args[1], env, given)
    flat = _flatten_mul_factors(node, env, given)
    if flat is not None:
        _, scale, pi_pow, factors = flat
        pows = [v for k, v in factors if k == "pow"]
        nums = [v for k, v in factors if k == "num"]
        if pi_pow == 1 and _close(scale, 1.0) and len(pows) == 2 and _close(pows[0], pows[1]) and len(nums) == 1:
            return True, pows[0], nums[0]
    return False, None, None


def _is_cone_vol(node: object, env: dict[str, object], given: dict | None) -> tuple[bool, float | None, float | None]:
    node = _unwrap(node, env)
    if isinstance(node, dsl_ast.Call) and isinstance(node.func, dsl_ast.Ident) and node.func.name == "cone_volume" and len(node.args) == 2:
        return True, _extract_num_or_div(node.args[0], env, given), _extract_num_or_div(node.args[1], env, given)
    flat = _flatten_mul_factors(node, env, given)
    if flat is not None:
        _, scale, pi_pow, factors = flat
        pows = [v for k, v in factors if k == "pow"]
        nums = [v for k, v in factors if k == "num"]
        if pi_pow == 1 and len(pows) == 2 and _close(pows[0], pows[1]):
            if _close(scale, 1.0 / 3.0) and len(nums) == 1:
                return True, pows[0], nums[0]
            if _close(scale, 1.0) and len(nums) == 2:
                # F(1,3) * PI * r^2 * h
                for i, n in enumerate(nums):
                    if _close(n, 1.0 / 3.0):
                        return True, pows[0], nums[1 - i]
    return False, None, None


def _is_sphere_vol(node: object, env: dict[str, object], given: dict | None) -> tuple[bool, float | None]:
    node = _unwrap(node, env)
    if isinstance(node, dsl_ast.Call) and isinstance(node.func, dsl_ast.Ident) and node.func.name == "sphere_volume" and len(node.args) == 1:
        return True, _extract_num_or_div(node.args[0], env, given)
    flat = _flatten_mul_factors(node, env, given)
    if flat is not None:
        _, scale, pi_pow, factors = flat
        pows = [v for k, v in factors if k == "pow"]
        nums = [v for k, v in factors if k == "num"]
        if pi_pow == 1 and len(pows) == 3 and _close(pows[0], pows[1]) and _close(pows[1], pows[2]):
            if _close(scale, 4.0 / 3.0) and not nums:
                return True, pows[0]
            if _close(scale, 1.0) and len(nums) == 1 and _close(nums[0], 4.0 / 3.0):
                return True, pows[0]
            if _close(scale, 1.0 / 3.0) and len(nums) == 1 and _close(nums[0], 4.0):
                return True, pows[0]
    return False, None


def _verify_solid_node(node: object, expected: dict, env: dict[str, object], given: dict | None) -> list[tuple[str, str]]:
    shape = expected["shape"]
    if shape == "cylinder":
        ok, r, h = _is_cylinder_vol(node, env, given)
        if not ok:
            return [("semantics_dsl_mismatch", "expected cylinder volume expression")]
        if r is None or h is None or not _close(r, float(expected["radius"])) or not _close(h, float(expected["height"])):
            return [("semantics_operand_mismatch", f"cylinder operands ({r}, {h}) do not match ({expected['radius']}, {expected['height']})")]
        return []
    if shape == "cone":
        ok, r, h = _is_cone_vol(node, env, given)
        if not ok:
            return [("semantics_dsl_mismatch", "expected cone volume expression")]
        if r is None or h is None or not _close(r, float(expected["radius"])) or not _close(h, float(expected["height"])):
            return [("semantics_operand_mismatch", f"cone operands ({r}, {h}) do not match ({expected['radius']}, {expected['height']})")]
        return []
    if shape == "sphere":
        ok, r = _is_sphere_vol(node, env, given)
        if not ok:
            return [("semantics_dsl_mismatch", "expected sphere volume expression")]
        if r is None or not _close(r, float(expected["radius"])):
            return [("semantics_operand_mismatch", f"sphere radius {r} does not match {expected['radius']}")]
        return []
    return [("semantics_dsl_mismatch", f"unsupported solid shape {shape!r}")]


def _is_isolate_prism_height(eq_str: str, volume: float, base_area: float) -> bool | None:
    """Return True if equation encodes `base_area * h = volume`, False if wrong numbers, None if unrelated."""
    if "=" not in eq_str:
        return None
    parts = eq_str.split("=")
    if len(parts) != 2:
        return None
    pat_term = re.compile(r"^\s*(\d+(?:\.\d+)?)\s*\*?\s*([A-Za-z])\s*$")
    pat_term_rev = re.compile(r"^\s*([A-Za-z])\s*\*\s*(\d+(?:\.\d+)?)\s*$")
    pat_num = re.compile(r"^\s*(\d+(?:\.\d+)?)\s*$")
    for lhs, rhs in ((parts[0], parts[1]), (parts[1], parts[0])):
        m_num = pat_num.match(rhs)
        m_t = pat_term.match(lhs)
        m_tr = pat_term_rev.match(lhs)
        coeff_str = m_t.group(1) if m_t else (m_tr.group(2) if m_tr else None)
        if coeff_str is not None and m_num is not None:
            coeff = float(coeff_str)
            rhs_val = float(m_num.group(1))
            return _close(coeff, base_area) and _close(rhs_val, volume)
    return None


def _is_data_method(node: object, method: str, env: dict[str, object], given: dict | None) -> tuple[bool, list[float] | None, tuple[object, ...]]:
    node = _unwrap(node, env)
    if (
        isinstance(node, dsl_ast.Call)
        and isinstance(node.func, dsl_ast.Attr)
        and node.func.name == method
        and isinstance(node.func.obj, dsl_ast.Call)
        and isinstance(node.func.obj.func, dsl_ast.Ident)
        and node.func.obj.func.name == "Data"
        and len(node.func.obj.args) == 1
    ):
        return True, _extract_num_list(node.func.obj.args[0], env, given), node.args
    return False, None, ()


def _is_func_data_call(node: object, func_name: str, env: dict[str, object], given: dict | None) -> tuple[bool, list[float] | None]:
    node = _unwrap(node, env)
    if isinstance(node, dsl_ast.Call) and isinstance(node.func, dsl_ast.Ident) and node.func.name == func_name and len(node.args) == 1:
        return True, _extract_num_list(node.args[0], env, given)
    return False, None


def _is_iqr_call(node: object, env: dict[str, object], given: dict | None) -> tuple[bool, list[float] | None, str | None]:
    ok, data, args = _is_data_method(node, "iqr", env, given)
    if not ok:
        return False, None, None
    mode = _extract_str(args[0], env) if args else "exclusive"
    return True, data, mode


def _is_interest_field(node: object, func_name: str, env: dict[str, object], given: dict | None) -> tuple[bool, str | None, tuple[object, ...]]:
    node = _unwrap(node, env)
    if (
        isinstance(node, dsl_ast.Attr)
        and isinstance(node.obj, dsl_ast.Call)
        and isinstance(node.obj.func, dsl_ast.Ident)
        and node.obj.func.name == func_name
        and len(node.obj.args) >= 3
    ):
        return True, node.name, node.obj.args
    return False, None, ()


def _is_twoway_method(node: object, env: dict[str, object], given: dict | None) -> tuple[str | None, list[list[float]] | None, float | None, float | None]:
    node = _unwrap(node, env)
    if (
        isinstance(node, dsl_ast.Call)
        and isinstance(node.func, dsl_ast.Attr)
        and node.func.name in ("joint", "rowCond", "colCond")
        and len(node.args) == 2
        and isinstance(node.func.obj, dsl_ast.Call)
        and isinstance(node.func.obj.func, dsl_ast.Ident)
        and node.func.obj.func.name == "TwoWay"
        and len(node.func.obj.args) == 1
    ):
        tbl = _extract_table(node.func.obj.args[0], env, given)
        r = _extract_num(node.args[0], env, given)
        c = _extract_num(node.args[1], env, given)
        return node.func.name, tbl, r, c
    return None, None, None, None


def _verify_twoway(canon: str, ops: dict, result: object, env: dict[str, object], given: dict | None) -> list[tuple[str, str]]:
    table = ops["table"]
    row = int(ops["row"])
    col = int(ops["col"])
    cell = float(table[row][col])
    row_vals = [float(x) for x in table[row]]
    col_vals = [float(r[col]) for r in table]
    all_vals = [float(x) for r in table for x in r]

    expected_method = {"twoway.joint": "joint", "twoway.row_cond": "rowCond", "twoway.col_cond": "colCond"}[canon]
    expected_den_terms = {"twoway.joint": all_vals, "twoway.row_cond": row_vals, "twoway.col_cond": col_vals}[canon]

    meth, tbl, r, c = _is_twoway_method(result, env, given)
    if meth is not None:
        if meth != expected_method:
            return [("semantics_dsl_mismatch", f"DSL uses TwoWay.{meth} but semantics requires {canon}")]
        if not _same_table(tbl, table) or r is None or c is None or not _close(r, float(row)) or not _close(c, float(col)):
            return [("semantics_operand_mismatch", f"TwoWay.{meth} table/cell operands do not match semantics ({row},{col})")]
        return []

    # Equivalent fraction/division form: cell / denominator
    node = _unwrap(result, env)
    if isinstance(node, dsl_ast.BinaryOp) and node.op == "/":
        num = _extract_num(node.left, env, given)
        if num is None or not _close(num, cell):
            return [("semantics_operand_mismatch", f"two-way numerator {num} does not match cell ({row},{col}) value {cell}")]
        if _match_denom(node.right, env, given, expected_den_terms):
            return []
        # Distinguish wrong conditional/joint denominator clearly.
        for other_action, other_terms in (
            ("twoway.joint", all_vals),
            ("twoway.row_cond", row_vals),
            ("twoway.col_cond", col_vals),
        ):
            if other_action != canon and _match_denom(node.right, env, given, other_terms):
                return [("semantics_dsl_mismatch", f"denominator matches {other_action} instead of {canon}")]
        return [("semantics_operand_mismatch", f"two-way denominator does not match {canon} total {sum(expected_den_terms):g}")]

    return [("semantics_dsl_mismatch", f"DSL expression does not match {canon}")]


def _eq_pair_from_node(node: object, env: dict[str, object]) -> tuple[str, float] | None:
    node = _unwrap(node, env)
    if (
        isinstance(node, dsl_ast.Call)
        and isinstance(node.func, dsl_ast.Ident)
        and node.func.name == "Equation"
        and len(node.args) == 2
        and isinstance(node.args[0], dsl_ast.Call)
        and isinstance(node.args[0].func, dsl_ast.Ident)
        and node.args[0].func.name == "P"
        and len(node.args[0].args) == 1
    ):
        lhs = _extract_str(node.args[0].args[0], env)
        rhs = _extract_num(node.args[1], env)
        if lhs is not None and rhs is not None:
            return _norm_expr_str(lhs), rhs
    return None


def _norm_equation_str(eq: str) -> tuple[str, float] | None:
    if "=" not in eq:
        return None
    lhs, rhs = eq.split("=", 1)
    try:
        return _norm_expr_str(lhs), float(rhs.strip())
    except ValueError:
        return None


def _is_arithmetic_seq(terms: list[int | float]) -> bool:
    if len(terms) < 3:
        return False
    diffs = [b - a for a, b in zip(terms, terms[1:])]
    return max(diffs) - min(diffs) < 1e-9 and abs(diffs[0]) > 1e-9


def _is_geometric_seq(terms: list[int | float]) -> bool:
    if len(terms) < 3 or any(abs(t) < 1e-12 for t in terms):
        return False
    ratios = [b / a for a, b in zip(terms, terms[1:])]
    return max(ratios) - min(ratios) < 1e-9 and abs(ratios[0] - 1.0) > 1e-9


def _extract_sample_inf_attr(node: object, env: dict[str, object]) -> tuple[str | None, tuple[object, ...]]:
    node = _unwrap(node, env)
    if (
        isinstance(node, dsl_ast.Attr)
        and isinstance(node.obj, dsl_ast.Call)
        and isinstance(node.obj.func, dsl_ast.Ident)
        and node.obj.func.name == "sample_inference"
    ):
        return node.name, node.obj.args
    return None, ()


def verify_dsl_and_operands(
    spec: dict,
    analysis: dsl_ast.DslAnalysis | None,
    *,
    worked: dict | None = None,
    certified: Iterable[str] = (),
    given: dict | None = None,
) -> list[tuple[str, str]]:
    """Independently verify that a live DSL AST implements `spec['action']` on `spec['operands']`.

    Accepts both canonical DSL helpers and mathematically equivalent AST forms while
    strictly rejecting wrong-action expressions and operand mismatches. Zero parallel
    math evaluation is performed.
    """
    action = spec["action"]
    canon = canonical_action_id(action)
    ops = spec["operands"]

    if analysis is None:
        return [("semantics_dsl_mismatch", f"missing DSL AST for semantic action {action!r}")]

    env = _build_env(analysis)
    result = _unwrap(analysis.program.result, env)

    # --- Circles ---
    if canon == "circle.circumference":
        exp_r = _expected_circle_radius(ops)
        ok_area, _ = _is_circle_area_expr(result, env, given)
        if ok_area:
            return [("semantics_dsl_mismatch", "DSL computes circle area but semantics requires circle.circumference")]
        ok, got_r = _is_circle_circumference_expr(result, env, given)
        if not ok:
            return [("semantics_dsl_mismatch", "DSL expression does not compute circle circumference")]
        if got_r is None or not _close(got_r, exp_r):
            return [("semantics_operand_mismatch", f"circle circumference radius {got_r} does not match expected {exp_r}")]
        return []

    if canon == "circle.area":
        exp_r = _expected_circle_radius(ops)
        ok_circ, _ = _is_circle_circumference_expr(result, env, given)
        if ok_circ:
            return [("semantics_dsl_mismatch", "DSL computes circle circumference but semantics requires circle.area")]
        ok, got_r = _is_circle_area_expr(result, env, given)
        if not ok:
            return [("semantics_dsl_mismatch", "DSL expression does not compute circle area")]
        if got_r is None or not _close(got_r, exp_r):
            return [("semantics_operand_mismatch", f"circle area radius {got_r} does not match expected {exp_r}")]
        return []

    # --- Two-way tables ---
    if canon in ("twoway.joint", "twoway.row_cond", "twoway.col_cond"):
        return _verify_twoway(canon, ops, result, env, given)

    # --- Prism missing height ---
    if action == "solid.prism_missing_height" or (canon == "solid.prism_volume" and spec.get("form") == "missing"):
        exp_v = float(ops["volume"])
        exp_b = float(ops["base_area"])
        if isinstance(result, dsl_ast.Call) and isinstance(result.func, dsl_ast.Ident):
            if result.func.name == "prism_volume":
                return [("semantics_dsl_mismatch", "DSL computes prism_volume instead of missing height (volume / base_area)")]
            if result.func.name == "unit_rate" and len(result.args) == 2:
                v = _extract_num(result.args[0], env, given)
                b = _extract_num(result.args[1], env, given)
                if v is None or b is None or not _close(v, exp_v) or not _close(b, exp_b):
                    return [("semantics_operand_mismatch", f"unit_rate({v}, {b}) does not match (volume={exp_v}, base_area={exp_b})")]
                return []
            if result.func.name == "isolate" and len(result.args) == 1:
                eq = _extract_str(result.args[0], env)
                matched = _is_isolate_prism_height(eq, exp_v, exp_b) if eq else None
                if matched is True:
                    return []
                if matched is False:
                    return [("semantics_operand_mismatch", f"isolate equation {eq!r} does not match base_area={exp_b}, volume={exp_v}")]
                return [("semantics_dsl_mismatch", f"isolate equation {eq!r} does not represent base_area * h = volume")]
        if isinstance(result, dsl_ast.BinaryOp) and result.op == "/":
            v = _extract_num(result.left, env, given)
            b = _extract_num(result.right, env, given)
            if v is None or b is None or not _close(v, exp_v) or not _close(b, exp_b):
                return [("semantics_operand_mismatch", f"division {v}/{b} does not match volume={exp_v} / base_area={exp_b}")]
            return []
        return [("semantics_dsl_mismatch", "DSL does not compute missing prism height (volume / base_area)")]

    # --- Summary stats ---
    if canon == "stats.mean":
        exp_data = [float(x) for x in ops["data"]]
        ok, data = _is_func_data_call(result, "mean", env, given)
        if not ok:
            ok, data, _ = _is_data_method(result, "mean", env, given)
        if ok:
            if not _same_list(data, exp_data, order_matters=False):
                return [("semantics_operand_mismatch", f"mean data {data} does not match expected {exp_data}")]
            return []
        # Equivalent sum(data)/n or (x1 + x2 + ... + xn) / n
        if isinstance(result, dsl_ast.BinaryOp) and result.op == "/":
            den = _extract_num(result.right, env, given)
            terms = _flatten_sum_terms(result.left, env, given)
            if terms is not None and den is not None:
                if not _matches_multiset_with_factor(terms, exp_data):
                    return [("semantics_operand_mismatch", f"mean numerator terms {terms} do not match expected data {exp_data}")]
                if not _close(den, float(len(exp_data))):
                    return [("semantics_operand_mismatch", f"mean divisor {den} does not match data count {len(exp_data)}")]
                return []
        return [("semantics_dsl_mismatch", "DSL expression does not compute arithmetic mean")]

    if canon == "stats.median":
        exp_data = [float(x) for x in ops["data"]]
        ok, data = _is_func_data_call(result, "median", env, given)
        if not ok:
            ok, data, _ = _is_data_method(result, "median", env, given)
        if not ok:
            return [("semantics_dsl_mismatch", "DSL expression does not compute median")]
        if not _same_list(data, exp_data, order_matters=False):
            return [("semantics_operand_mismatch", f"median data {data} does not match expected {exp_data}")]
        return []

    if canon == "stats.mad":
        exp_data = [float(x) for x in ops["data"]]
        ok, data = _is_func_data_call(result, "mad", env, given)
        if not ok:
            ok, data, _ = _is_data_method(result, "mad", env, given)
        if not ok:
            return [("semantics_dsl_mismatch", "DSL expression does not compute mean absolute deviation")]
        if not _same_list(data, exp_data, order_matters=False):
            return [("semantics_operand_mismatch", f"mad data {data} does not match expected {exp_data}")]
        return []

    if canon == "stats.iqr":
        exp_data = [float(x) for x in ops["data"]]
        exp_mode = ops.get("mode", "exclusive")
        ok, data, mode = _is_iqr_call(result, env, given)
        if not ok:
            return [("semantics_dsl_mismatch", "DSL expression does not compute IQR")]
        if not _same_list(data, exp_data, order_matters=False):
            return [("semantics_operand_mismatch", f"IQR data {data} does not match expected {exp_data}")]
        if mode != exp_mode:
            return [("semantics_operand_mismatch", f"IQR mode {mode!r} does not match expected {exp_mode!r}")]
        return []

    if canon == "stats.compare_measures":
        if not isinstance(result, dsl_ast.BinaryOp) or result.op != "-":
            return [("semantics_dsl_mismatch", "stats comparison must subtract two summary measures")]
        ok_l, data_l, mode_l = _is_iqr_call(result.left, env, given)
        ok_r, data_r, mode_r = _is_iqr_call(result.right, env, given)
        if not (ok_l and ok_r):
            return [("semantics_dsl_mismatch", "expected comparison of two IQR calls")]
        if "modes" in ops:
            exp_data = [float(x) for x in ops["data"]]
            m1, m2 = ops["modes"]
            if not _same_list(data_l, exp_data, order_matters=False) or not _same_list(data_r, exp_data, order_matters=False):
                return [("semantics_operand_mismatch", "compared IQR datasets do not match semantics.operands.data")]
            if (mode_l, mode_r) != (m1, m2):
                return [("semantics_operand_mismatch", f"compared IQR modes {(mode_l, mode_r)} do not match {(m1, m2)}")]
            return []
        exp_a = [float(x) for x in ops["data_a"]]
        exp_b = [float(x) for x in ops["data_b"]]
        exp_mode = ops.get("mode", "exclusive")
        if not _same_list(data_l, exp_a, order_matters=False) or not _same_list(data_r, exp_b, order_matters=False):
            return [("semantics_operand_mismatch", "compared IQR datasets do not match (data_a, data_b)")]
        if mode_l != exp_mode or mode_r != exp_mode:
            return [("semantics_operand_mismatch", f"compared IQR modes {(mode_l, mode_r)} do not match {exp_mode!r}")]
        return []

    # --- Sampling & inference ---
    if canon == "inference.population_estimate":
        k_exp, n_exp, pop_exp = float(ops["successes"]), float(ops["sample_size"]), float(ops["population"])
        attr, args = _extract_sample_inf_attr(result, env)
        if attr is not None:
            if attr != "pop_est":
                return [("semantics_dsl_mismatch", f"sample_inference.{attr} does not match population_estimate (.pop_est)")]
            if len(args) < 3:
                return [("semantics_operand_mismatch", "sample_inference missing required arguments")]
            k = _extract_num(args[0], env, given)
            n = _extract_num(args[1], env, given)
            pop = _extract_num(args[2], env, given)
            if k is None or n is None or pop is None or not (_close(k, k_exp) and _close(n, n_exp) and _close(pop, pop_exp)):
                return [("semantics_operand_mismatch", f"sample_inference operands ({k},{n},{pop}) do not match ({k_exp},{n_exp},{pop_exp})")]
            return []
        return [("semantics_dsl_mismatch", "DSL expression does not compute population estimate")]

    if canon == "inference.interval_bound":
        k_exp, n_exp = float(ops["successes"]), float(ops["sample_size"])
        moe_exp = float(ops["margin_of_error"])
        bound = ops.get("bound", "hi")
        attr, args = _extract_sample_inf_attr(result, env)
        if attr is not None:
            if attr != bound:
                return [("semantics_dsl_mismatch", f"sample_inference.{attr} does not match expected bound .{bound}")]
            if len(args) < 4:
                return [("semantics_operand_mismatch", "sample_inference missing margin of error argument")]
            k = _extract_num(args[0], env, given)
            n = _extract_num(args[1], env, given)
            moe = _extract_num_or_div(args[3], env, given)
            if k is None or n is None or moe is None or not (_close(k, k_exp) and _close(n, n_exp) and _close(moe, moe_exp)):
                return [("semantics_operand_mismatch", f"sample_inference operands ({k},{n},moe={moe}) do not match ({k_exp},{n_exp},moe={moe_exp})")]
            return []
        return [("semantics_dsl_mismatch", "DSL expression does not compute plausible interval bound")]

    # --- Probability ---
    if canon == "probability.compound":
        if "probs" in ops:
            exp_probs = ops["probs"]
            if isinstance(result, dsl_ast.BinaryOp) and result.op == "+":
                return [("semantics_dsl_mismatch", "compound probability must multiply independent probabilities, not add")]
            if isinstance(result, dsl_ast.BinaryOp) and result.op == "*":
                factors = [result.left, result.right]
                if len(exp_probs) == 2:
                    extracted: list[float] = []
                    for f in factors:
                        fn = _unwrap(f, env)
                        if isinstance(fn, dsl_ast.Call) and isinstance(fn.func, dsl_ast.Ident) and fn.func.name == "binomial_pmf" and len(fn.args) == 3:
                            n = _extract_num(fn.args[0], env, given)
                            k = _extract_num(fn.args[1], env, given)
                            p = _extract_num_or_div(fn.args[2], env, given)
                            if n is not None and k is not None and _close(n, 1.0) and _close(k, 1.0) and p is not None:
                                extracted.append(p)
                                continue
                        val = _extract_num_or_div(fn, env, given)
                        if val is not None:
                            extracted.append(val)
                    if len(extracted) == 2:
                        exp_vals = [p[0] / p[1] if isinstance(p, list) else float(p) for p in exp_probs]
                        if _matches_multiset_with_factor(extracted, exp_vals):
                            return []
                        return [("semantics_operand_mismatch", f"compound probability factors {extracted} do not match {exp_vals}")]
            return [("semantics_dsl_mismatch", "DSL expression does not compute compound probability product")]
        if isinstance(result, dsl_ast.Call) and isinstance(result.func, dsl_ast.Ident) and result.func.name == "binomial_pmf" and len(result.args) == 3:
            n = _extract_num(result.args[0], env, given)
            k = _extract_num(result.args[1], env, given)
            if (
                n is None or k is None
                or not _close(n, float(ops["trials"]))
                or not _close(k, float(ops["successes"]))
                or not _match_prob(result.args[2], env, given, ops["p"])
            ):
                return [("semantics_operand_mismatch", "binomial_pmf operands do not match semantics")]
            return []
        return [("semantics_dsl_mismatch", "DSL expression does not compute compound probability")]

    # --- Polygons ---
    if canon == "polygon.area":
        shape = ops.get("shape") or ("trapezoid" if action == "polygon.trapezoid_area" else "triangle")
        if shape == "trapezoid":
            b1, b2 = float(ops["bases"][0]), float(ops["bases"][1])
            h_exp = float(ops["height"])
            if isinstance(result, dsl_ast.Call) and isinstance(result.func, dsl_ast.Ident) and result.func.name == "trapezoid_area" and len(result.args) == 3:
                gb1 = _extract_num(result.args[0], env, given)
                gb2 = _extract_num(result.args[1], env, given)
                gh = _extract_num(result.args[2], env, given)
                if gb1 is None or gb2 is None or gh is None:
                    return [("semantics_operand_mismatch", "trapezoid_area has non-numeric operands")]
                if not _matches_multiset_with_factor([gb1, gb2], [b1, b2]) or not _close(gh, h_exp):
                    return [("semantics_operand_mismatch", f"trapezoid_area({gb1},{gb2},{gh}) does not match bases {ops['bases']}, height {h_exp}")]
                return []
            return [("semantics_dsl_mismatch", "DSL expression does not compute trapezoid area")]
        if shape == "triangle":
            b_exp, h_exp = float(ops["base"]), float(ops["height"])
            if isinstance(result, dsl_ast.Call) and isinstance(result.func, dsl_ast.Ident) and result.func.name == "triangle_area" and len(result.args) == 2:
                gb = _extract_num(result.args[0], env, given)
                gh = _extract_num(result.args[1], env, given)
                if gb is None or gh is None or not _close(gb, b_exp) or not _close(gh, h_exp):
                    return [("semantics_operand_mismatch", f"triangle_area({gb},{gh}) does not match ({b_exp},{h_exp})")]
                return []
            if isinstance(result, dsl_ast.BinaryOp) and result.op == "/" and _close(_extract_num(result.right, env, given) or 0.0, 2.0):
                if isinstance(result.left, dsl_ast.BinaryOp) and result.left.op == "*":
                    ga = _extract_num(result.left.left, env, given)
                    gb = _extract_num(result.left.right, env, given)
                    if ga is not None and gb is not None and _matches_multiset_with_factor([ga, gb], [b_exp, h_exp]):
                        return []
            return [("semantics_dsl_mismatch", "DSL expression does not compute triangle area")]
        if shape == "rectangle":
            w_exp, h_exp = float(ops["width"]), float(ops["height"])
            if isinstance(result, dsl_ast.Call) and isinstance(result.func, dsl_ast.Ident) and result.func.name == "rect_area" and len(result.args) == 2:
                gw = _extract_num(result.args[0], env, given)
                gh = _extract_num(result.args[1], env, given)
                if gw is not None and gh is not None and _matches_multiset_with_factor([gw, gh], [w_exp, h_exp]):
                    return []
                return [("semantics_operand_mismatch", f"rect_area({gw},{gh}) does not match ({w_exp},{h_exp})")]
            return [("semantics_dsl_mismatch", "DSL expression does not compute rectangle area")]
        return [("semantics_dsl_mismatch", f"unsupported polygon shape {shape!r}")]

    # --- Solids ---
    if canon == "solid.box_surface_area":
        exp_dims = [float(x) for x in ops["dimensions"]]
        if isinstance(result, dsl_ast.Call) and isinstance(result.func, dsl_ast.Ident) and result.func.name == "box_surface_area" and len(result.args) == 3:
            got_dims = [_extract_num(a, env, given) for a in result.args]
            if any(d is None for d in got_dims) or not _matches_multiset_with_factor([float(d) for d in got_dims if d is not None], exp_dims):
                return [("semantics_operand_mismatch", f"box_surface_area dimensions {got_dims} do not match {exp_dims}")]
            return []
        return [("semantics_dsl_mismatch", "DSL expression does not compute box surface area")]

    if canon == "solid.cylinder_volume":
        ok, r, h = _is_cylinder_vol(result, env, given)
        if not ok:
            return [("semantics_dsl_mismatch", "DSL expression does not compute cylinder volume")]
        if r is None or h is None or not _close(r, float(ops["radius"])) or not _close(h, float(ops["height"])):
            return [("semantics_operand_mismatch", f"cylinder_volume({r},{h}) does not match ({ops['radius']},{ops['height']})")]
        return []

    if canon == "solid.cone_volume":
        ok, r, h = _is_cone_vol(result, env, given)
        if not ok:
            return [("semantics_dsl_mismatch", "DSL expression does not compute cone volume")]
        if r is None or h is None or not _close(r, float(ops["radius"])) or not _close(h, float(ops["height"])):
            return [("semantics_operand_mismatch", f"cone_volume({r},{h}) does not match ({ops['radius']},{ops['height']})")]
        return []

    if canon == "solid.sphere_volume":
        ok, r = _is_sphere_vol(result, env, given)
        if not ok:
            return [("semantics_dsl_mismatch", "DSL expression does not compute sphere volume")]
        if r is None or not _close(r, float(ops["radius"])):
            return [("semantics_operand_mismatch", f"sphere_volume({r}) does not match {ops['radius']}")]
        return []

    if canon == "solid.cylinder_surface_area":
        if isinstance(result, dsl_ast.Call) and isinstance(result.func, dsl_ast.Ident) and result.func.name == "cylinder_surface_area" and len(result.args) == 2:
            r = _extract_num(result.args[0], env, given)
            h = _extract_num(result.args[1], env, given)
            if r is None or h is None or not _close(r, float(ops["radius"])) or not _close(h, float(ops["height"])):
                return [("semantics_operand_mismatch", f"cylinder_surface_area({r},{h}) does not match ({ops['radius']},{ops['height']})")]
            return []
        return [("semantics_dsl_mismatch", "DSL expression does not compute cylinder total surface area")]

    if canon == "solid.compare_volume":
        if not isinstance(result, dsl_ast.BinaryOp) or result.op != "-":
            return [("semantics_dsl_mismatch", "solid volume comparison must subtract two solid volumes")]
        return _verify_solid_node(result.left, ops["left"], env, given) + _verify_solid_node(result.right, ops["right"], env, given)

    # --- Algebra ---
    if canon == "algebra.linear_solve":
        exp_eq = _norm_expr_str(ops["equation"])
        if isinstance(result, dsl_ast.Call) and isinstance(result.func, dsl_ast.Ident) and result.func.name == "isolate" and len(result.args) == 1:
            got_eq = _extract_str(result.args[0], env)
            if got_eq is None or _norm_expr_str(got_eq) != exp_eq:
                return [("semantics_operand_mismatch", f"isolate equation {got_eq!r} does not match {ops['equation']!r}")]
            return []
        return [("semantics_dsl_mismatch", "DSL expression does not isolate a linear equation")]

    if canon == "algebra.system_solve":
        exp_pairs = [_norm_equation_str(e) for e in ops["equations"]]
        if (
            isinstance(result, dsl_ast.Call)
            and isinstance(result.func, dsl_ast.Attr)
            and result.func.name == "meets"
            and len(result.args) == 1
        ):
            p1 = _eq_pair_from_node(result.func.obj, env)
            p2 = _eq_pair_from_node(result.args[0], env)
            if p1 is None or p2 is None or any(p is None for p in exp_pairs):
                return [("semantics_operand_mismatch", "linear system equations could not be matched")]
            got_set = sorted([p1, p2], key=lambda x: x[0])
            exp_set = sorted([p for p in exp_pairs if p is not None], key=lambda x: x[0])
            if all(g[0] == e[0] and _close(g[1], e[1]) for g, e in zip(got_set, exp_set)):
                return []
            return [("semantics_operand_mismatch", f"system equations {got_set} do not match {exp_set}")]
        return [("semantics_dsl_mismatch", "DSL expression does not solve a linear system")]

    if canon == "algebra.quadratic_solve":
        exp_expr = _norm_expr_str(ops["expression"])
        node = result
        if isinstance(node, dsl_ast.Call) and isinstance(node.func, dsl_ast.Ident) and node.func.name == "SetOf" and len(node.args) == 1:
            node = _unwrap(node.args[0], env)
        if (
            isinstance(node, dsl_ast.Call)
            and isinstance(node.func, dsl_ast.Attr)
            and node.func.name == "roots"
            and isinstance(node.func.obj, dsl_ast.Call)
            and isinstance(node.func.obj.func, dsl_ast.Ident)
            and node.func.obj.func.name == "P"
            and len(node.func.obj.args) == 1
        ):
            got_expr = _extract_str(node.func.obj.args[0], env)
            if got_expr is None or _norm_expr_str(got_expr) != exp_expr:
                return [("semantics_operand_mismatch", f"quadratic expression {got_expr!r} does not match {ops['expression']!r}")]
            return []
        return [("semantics_dsl_mismatch", "DSL expression does not solve quadratic roots")]

    # --- Finance ---
    if canon == "finance.register_balance":
        exp_open = float(ops["opening"])
        exp_tx = [float(x) for x in ops["transactions"]]
        if isinstance(result, dsl_ast.Call) and isinstance(result.func, dsl_ast.Ident) and result.func.name == "register_balance" and len(result.args) == 2:
            got_open = _extract_num(result.args[0], env, given)
            got_tx = _extract_num_list(result.args[1], env, given)
            if got_open is None or not _close(got_open, exp_open) or not _same_list(got_tx, exp_tx, order_matters=True):
                return [("semantics_operand_mismatch", f"register_balance({got_open},{got_tx}) does not match ({exp_open},{exp_tx})")]
            return []
        terms = _flatten_sum_terms(result, env, given)
        if terms is not None and _matches_multiset_with_factor(terms, [exp_open] + exp_tx):
            return []
        return [("semantics_dsl_mismatch", "DSL expression does not compute register balance")]

    if canon == "finance.simple_interest":
        exp_p, exp_y = float(ops["principal"]), float(ops["years"])
        exp_field = ops.get("field", "interest")
        ok, field, args = _is_interest_field(result, "simple_interest", env, given)
        if ok:
            if field != exp_field:
                return [("semantics_dsl_mismatch", f"simple_interest.{field} does not match expected .{exp_field}")]
            p = _extract_num(args[0], env, given)
            y = _extract_num(args[2], env, given)
            if p is None or y is None or not _close(p, exp_p) or not _close(y, exp_y) or not _match_rate(args[1], env, given, ops["rate"]):
                return [("semantics_operand_mismatch", "simple_interest operands do not match semantics")]
            return []
        return [("semantics_dsl_mismatch", "DSL expression does not compute simple interest")]

    if canon == "finance.compare_interest":
        exp_p, exp_y = float(ops["principal"]), float(ops["years"])
        exp_field = ops.get("field", "interest")
        if not isinstance(result, dsl_ast.BinaryOp) or result.op != "-":
            return [("semantics_dsl_mismatch", "interest comparison must subtract simple from compound interest")]
        ok_c, fc, ac = _is_interest_field(result.left, "compound_interest", env, given)
        ok_s, fs, as_ = _is_interest_field(result.right, "simple_interest", env, given)
        if not (ok_c and ok_s) or fc != exp_field or fs != exp_field:
            return [("semantics_dsl_mismatch", "expected compound_interest - simple_interest comparison")]
        for label, args in (("compound_interest", ac), ("simple_interest", as_)):
            p = _extract_num(args[0], env, given)
            y = _extract_num(args[2], env, given)
            if p is None or y is None or not _close(p, exp_p) or not _close(y, exp_y) or not _match_rate(args[1], env, given, ops["rate"]):
                return [("semantics_operand_mismatch", f"{label} operands do not match semantics")]
        return []

    # --- Bivariate ---
    if canon == "bivariate.predict":
        pts = ops["points"]
        exp_xs = [float(p[0]) for p in pts]
        exp_ys = [float(p[1]) for p in pts]
        exp_x = float(ops["x"])
        if (
            isinstance(result, dsl_ast.Call)
            and isinstance(result.func, dsl_ast.Attr)
            and result.func.name == "at"
            and len(result.args) == 1
            and isinstance(result.func.obj, dsl_ast.Call)
            and isinstance(result.func.obj.func, dsl_ast.Attr)
            and result.func.obj.func.name == "line"
            and len(result.func.obj.args) == 1
            and isinstance(result.func.obj.func.obj, dsl_ast.Call)
            and isinstance(result.func.obj.func.obj.func, dsl_ast.Ident)
            and result.func.obj.func.obj.func.name == "Data"
            and len(result.func.obj.func.obj.args) == 1
        ):
            xs = _extract_num_list(result.func.obj.func.obj.args[0], env, given)
            ys = _extract_num_list(result.func.obj.args[0], env, given)
            x_val = _extract_num(result.args[0], env, given)
            if not _same_list(xs, exp_xs) or not _same_list(ys, exp_ys) or x_val is None or not _close(x_val, exp_x):
                return [("semantics_operand_mismatch", "trend-line points or prediction x do not match semantics")]
            return []
        return [("semantics_dsl_mismatch", "DSL expression does not compute trend-line prediction")]

    # --- Sequences ---
    if canon in ("sequence.derive_nth_term_arithmetic", "sequence.derive_nth_term_geometric"):
        exp_terms = [float(x) for x in ops["terms"]]
        if isinstance(result, dsl_ast.Call) and isinstance(result.func, dsl_ast.Ident) and result.func.name == "nthTerm" and len(result.args) == 1:
            got_terms = _extract_num_list(result.args[0], env, given)
            if not _same_list(got_terms, exp_terms, order_matters=True):
                return [("semantics_operand_mismatch", f"nthTerm terms {got_terms} do not match {exp_terms}")]
            if canon == "sequence.derive_nth_term_arithmetic" and not _is_arithmetic_seq(exp_terms):
                return [("semantics_dsl_mismatch", "semantics claims arithmetic sequence but terms are not arithmetic")]
            if canon == "sequence.derive_nth_term_geometric" and not _is_geometric_seq(exp_terms):
                return [("semantics_dsl_mismatch", "semantics claims geometric sequence but terms are not geometric")]
            return []
        return [("semantics_dsl_mismatch", f"DSL expression does not derive {canon}")]

    # Fallback check using actions.derive_task_actions for any other canonical action.
    derived = action_mod.derive_task_actions(analysis, worked=worked, certified=certified, given=given)
    if not action_mod.action_satisfies(derived, canon):
        return [("semantics_dsl_mismatch", f"derived actions {sorted(derived)} do not satisfy {canon}")]
    return []


def validate_semantics_for_case(
    spec: dict,
    task: contract.AuthoredTask,
    analysis: dsl_ast.DslAnalysis | None,
    *,
    worked: dict | None = None,
    certified: Iterable[str] = (),
) -> tuple[str, list[tuple[str, str]]]:
    """Validate prompt, form, DSL action, and operands for one authored matrix case.

    Returns `(canonical_action_id, diagnostics)`.
    """
    canon = canonical_action_id(spec["action"])
    diags: list[tuple[str, str]] = []

    expected_prompt = render_prompt(spec)
    actual_prompt = task.primary_prompt()
    if _norm_ws(actual_prompt) != _norm_ws(expected_prompt):
        diags.append((
            "prompt_semantics_mismatch",
            f"prompt does not match rendered semantics for {spec['action']!r}: "
            f"got {actual_prompt!r}, expected {expected_prompt!r}",
        ))

    if spec["form"] != task.form:
        diags.append((
            "semantics_form_mismatch",
            f"semantics.form {spec['form']!r} does not match task form {task.form!r}",
        ))

    diags.extend(
        verify_dsl_and_operands(
            spec,
            analysis,
            worked=worked,
            certified=certified,
            given=task.given,
        )
    )
    return canon, diags
