"""Data-driven framework discovery, lossless identities, and collision-safe path resolution.

Replaces hardcoded framework registries across audit and alignment checks.
Any installed catalog in reference/standards/ works by adding data files alone:
  - optional manifest: tools/standard_audit/frameworks/<framework>.manifest.json
  - optional routes:   tools/standard_audit/frameworks/<framework>.routes.tsv
  - optional review:   tools/standard_audit/frameworks/<framework>.review.json
  - optional attestations: tools/standard_audit/frameworks/<framework>.attestations.json
  - optional packs:    tests/fixtures/frameworks/<framework>/

Existing repository layouts (including Florida's legacy files) are expressed as data
manifests rather than scattered code tables.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import sys
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import quote, unquote

from files import ROOT

sys.path.insert(0, str(ROOT / "src"))
import lookup  # noqa: E402

MANIFEST_SCHEMA_VERSION = 1
MANIFEST_FIELDS = frozenset({
    "schema_version",
    "framework",
    "edition",
    "routes",
    "review",
    "attestations",
    "packs_dir",
    "responses",
    "topics",
    "alignment",
    "pack_files",
    "require_all_routes",
})


def data_root(root: Path | None = None) -> Path:
    """Resolve the active repository/data root (supports KIT_DATA_ROOT for data-only isolation)."""
    if root is not None:
        return Path(root)
    override = os.environ.get("KIT_DATA_ROOT")
    return Path(override) if override else ROOT


def standards_folder(root: Path | None = None, standards_dir: Path | None = None) -> Path:
    """Resolve where standards catalogs live for a given root without mutating globals."""
    if standards_dir is not None:
        return Path(standards_dir)
    if root is not None:
        return Path(root) / "reference" / "standards"
    env_std = os.environ.get("KIT_STANDARDS_DIR")
    if env_std:
        return Path(env_std)
    env_root = os.environ.get("KIT_DATA_ROOT")
    if env_root:
        return Path(env_root) / "reference" / "standards"
    return lookup.STANDARDS


def canonical_id(
    framework: str,
    edition: str,
    code: str,
    task_id: str | None = None,
    subpart_id: str | None = None,
) -> str:
    """Lossless, reversible UTF-8 percent-encoded identity across framework, edition, code, task, and subpart."""
    parts = [framework, edition, code]
    if task_id is not None:
        parts.append(task_id)
    if subpart_id is not None:
        if task_id is None:
            raise ValueError("subpart_id requires task_id")
        parts.append(subpart_id)
    return "/".join(quote(part, safe="") for part in parts)


def parse_canonical_id(token: str) -> dict[str, str | None]:
    """Invert canonical_id losslessly back into its exact component strings."""
    raw = token.split("/")
    if not (3 <= len(raw) <= 5) or any(seg == "" for seg in raw):
        raise ValueError(f"Malformed canonical identity: {token!r}")
    decoded = [unquote(seg) for seg in raw]
    return {
        "framework": decoded[0],
        "edition": decoded[1],
        "code": decoded[2],
        "task_id": decoded[3] if len(decoded) >= 4 else None,
        "subpart_id": decoded[4] if len(decoded) >= 5 else None,
    }


def safe_code_filename(code: str, ext: str = ".toml") -> str:
    """Lossless, collision-safe ASCII lowercase filename for any standard code.

    Distinct codes (including A:B, A/B, A_B, a_b, β, É/α, and NFC vs NFD spellings)
    always produce distinct lowercase ASCII filenames with zero path-escape characters
    and zero macOS/Windows case-folding or Unicode normalization collisions.
    """
    if not isinstance(code, str) or not code:
        raise ValueError("Code must be a non-empty string")
    if not ext.startswith(".") or "/" in ext or "\\" in ext or ".." in ext:
        raise ValueError(f"Invalid filename extension: {ext!r}")
    # ASCII readable hint + exact raw UTF-8 SHA-256 suffix.
    ascii_hint = re.sub(r"[^a-z0-9]+", "-", code.lower()).strip("-")[:36] or "code"
    digest = hashlib.sha256(code.encode("utf-8")).hexdigest()[:12]
    return f"{ascii_hint}__{digest}{ext}"


def safe_rel_path(base: Path, rel: str, *, label: str = "path") -> Path:
    """Resolve a relative path strictly inside base, refusing traversal, absolute paths, and symlink escapes."""
    if not isinstance(rel, str) or not rel.strip():
        raise ValueError(f"{label} must be a non-empty relative path string")
    if "\x00" in rel or "\\" in rel or rel.startswith("/") or re.match(r"^[A-Za-z]:", rel):
        raise ValueError(f"Path escape or absolute path refused for {label}: {rel!r}")
    parts = Path(rel).parts
    if any(part in ("", ".", "..") for part in parts):
        raise ValueError(f"Path traversal refused for {label}: {rel!r}")
    base_resolved = base.resolve()
    target = (base_resolved / rel).resolve()
    if target != base_resolved and not target.is_relative_to(base_resolved):
        raise ValueError(f"Symlink or path escape outside {base_resolved} refused for {label}: {rel!r}")
    return base / rel


def _norm_key(text: str) -> str:
    return unicodedata.normalize("NFC", text).casefold()


def load_json_strict(path: Path, *, check_top_code_collisions: bool = False) -> dict:
    """Load a JSON object while rejecting duplicate keys (exact, and optionally NFC/casefold at top level)."""
    def _hook(pairs: list[tuple[str, object]]) -> dict:
        obj: dict = {}
        for k, v in pairs:
            if k in obj:
                raise ValueError(f"{path.name}: duplicate JSON key {k!r}")
            obj[k] = v
        return obj

    text = path.read_text(encoding="utf-8")
    data = json.loads(text, object_pairs_hook=_hook)
    if not isinstance(data, dict):
        raise ValueError(f"{path.name}: expected a JSON object")
    if check_top_code_collisions:
        seen_norm: dict[str, str] = {}
        for key in data:
            nk = _norm_key(key)
            if nk in seen_norm and seen_norm[nk] != key:
                raise ValueError(
                    f"{path.name}: code {key!r} collides under case-folding/NFC normalization with {seen_norm[nk]!r}"
                )
            seen_norm[nk] = key
    return data


def validate_filename_map(
    pack_files: dict[str, str],
    packs_dir: Path,
    *,
    valid_codes: set[str] | None = None,
    label: str = "pack_files",
) -> dict[str, str]:
    """Validate an explicit code -> relative filename mapping against escapes, duplicates, and case/NFC collisions."""
    if not isinstance(pack_files, dict):
        raise ValueError(f"{label} must be a JSON object mapping code -> filename")
    normalized_codes: dict[str, str] = {}
    normalized_paths: dict[str, tuple[str, str]] = {}
    cleaned: dict[str, str] = {}
    for code, filename in pack_files.items():
        if not isinstance(code, str) or not code.strip():
            raise ValueError(f"{label}: code key must be a non-empty string")
        if valid_codes is not None and code not in valid_codes:
            raise ValueError(f"{label}: unknown catalog code {code!r}")
        nk_code = _norm_key(code)
        if nk_code in normalized_codes and normalized_codes[nk_code] != code:
            raise ValueError(
                f"{label}: code {code!r} collides under case-folding/NFC with {normalized_codes[nk_code]!r}"
            )
        normalized_codes[nk_code] = code
        if not isinstance(filename, str) or not filename.strip():
            raise ValueError(f"{label}[{code!r}]: filename must be a non-empty string")
        rel = filename if filename.endswith(".toml") else f"{filename}.toml"
        safe_rel_path(packs_dir, rel, label=f"{label}[{code!r}]")
        nk_path = _norm_key(rel)
        if nk_path in normalized_paths:
            prev_code, prev_rel = normalized_paths[nk_path]
            raise ValueError(
                f"{label}: filename {rel!r} for {code!r} collides under case-folding/NFC normalization "
                f"with {prev_rel!r} for {prev_code!r}"
            )
        normalized_paths[nk_path] = (code, rel)
        cleaned[code] = rel
    return cleaned


@dataclass(frozen=True)
class FrameworkLayout:
    framework: str
    edition: str
    root: Path
    standards_dir: Path | None
    catalog_path: Path
    manifest_path: Path | None
    routes_path: Path
    review_path: Path | None
    attestations_path: Path
    packs_dir: Path
    responses_path: Path
    topics_path: Path | None
    alignment_path: Path | None
    pack_files: dict[str, str] = field(default_factory=dict)
    require_all_routes: bool = False

    def pack_path(self, code: str, explicit_name: str | None = None) -> Path:
        """Resolve a standard's authored pack path safely with collision-safe default fallback."""
        if explicit_name is not None:
            rel = explicit_name if explicit_name.endswith(".toml") else f"{explicit_name}.toml"
            return safe_rel_path(self.packs_dir, rel, label=f"pack({code})")
        if code in self.pack_files:
            return safe_rel_path(self.packs_dir, self.pack_files[code], label=f"pack_files[{code}]")
        return self.packs_dir / safe_code_filename(code, ".toml")


def _check_manifest_directory_collisions(fw_dir: Path) -> None:
    if not fw_dir.is_dir():
        return
    seen: dict[str, str] = {}
    for p in sorted(fw_dir.iterdir()):
        if not p.is_file():
            continue
        nk = _norm_key(p.name)
        if nk in seen and seen[nk] != p.name:
            raise ValueError(f"{fw_dir}: filename {p.name!r} collides under case-folding/NFC with {seen[nk]!r}")
        seen[nk] = p.name


def resolve(
    framework: str,
    *,
    root: Path | None = None,
    standards_dir: Path | None = None,
) -> FrameworkLayout:
    """Discover a framework's exact data layout from its installed catalog and optional manifest."""
    base_root = data_root(root)
    if standards_dir is not None or os.environ.get("KIT_STANDARDS_DIR"):
        explicit = True
        std_dir = standards_folder(root, standards_dir)
    elif root is not None and (Path(root) / "reference" / "standards" / "index.json").is_file():
        explicit = True
        std_dir = Path(root) / "reference" / "standards"
    elif os.environ.get("KIT_DATA_ROOT") and (Path(os.environ["KIT_DATA_ROOT"]) / "reference" / "standards" / "index.json").is_file():
        explicit = True
        std_dir = Path(os.environ["KIT_DATA_ROOT"]) / "reference" / "standards"
    else:
        explicit = False
        std_dir = None
    book = lookup.catalog(framework, std_dir)
    edition = str(book.data["edition"])
    if explicit:
        catalog_path = std_dir / f"{framework}.json"
    else:
        prof = lookup._profile_scan()["standards"].get(framework)
        catalog_path = prof["data_path"] if prof else (lookup.STANDARDS / f"{framework}.json")
    valid_codes = set(book.by_code)

    fw_dir = base_root / "tools" / "standard_audit" / "frameworks"
    _check_manifest_directory_collisions(fw_dir)
    manifest_file = fw_dir / f"{framework}.manifest.json"

    if manifest_file.is_file():
        raw = load_json_strict(manifest_file)
        if unknown := set(raw) - MANIFEST_FIELDS:
            raise ValueError(f"{manifest_file.name}: unknown manifest fields {sorted(unknown)}")
        if raw.get("schema_version") != MANIFEST_SCHEMA_VERSION:
            raise ValueError(
                f"{manifest_file.name}: schema_version must be {MANIFEST_SCHEMA_VERSION}, got {raw.get('schema_version')!r}"
            )
        if raw.get("framework") != framework:
            raise ValueError(
                f"{manifest_file.name}: manifest framework {raw.get('framework')!r} does not match {framework!r}"
            )
        if str(raw.get("edition", "")) != edition:
            raise ValueError(
                f"{manifest_file.name}: manifest edition {raw.get('edition')!r} does not match catalog edition {edition!r}"
            )
        routes_path = (
            safe_rel_path(base_root, raw["routes"], label="routes")
            if "routes" in raw
            else fw_dir / f"{framework}.routes.tsv"
        )
        review_val = raw.get("review")
        if review_val == "legacy:florida":
            raise ValueError(
                f"{manifest_file.name}: legacy review adapter {review_val!r} has been removed; use a review JSON path"
            )
        elif isinstance(review_val, str):
            review_path = safe_rel_path(base_root, review_val, label="review")
        elif review_val is None:
            review_path = fw_dir / f"{framework}.review.json"
        else:
            raise ValueError(f"{manifest_file.name}: invalid review field {review_val!r}")
        attestations_path = (
            safe_rel_path(base_root, raw["attestations"], label="attestations")
            if "attestations" in raw
            else fw_dir / f"{framework}.attestations.json"
        )
        packs_dir = (
            safe_rel_path(base_root, raw["packs_dir"], label="packs_dir")
            if "packs_dir" in raw
            else base_root / "tests" / "fixtures" / "frameworks" / framework
        )
        responses_path = (
            safe_rel_path(base_root, raw["responses"], label="responses")
            if "responses" in raw
            else packs_dir / "responses.tsv"
        )
        topics_path = safe_rel_path(base_root, raw["topics"], label="topics") if "topics" in raw else None
        alignment_path = safe_rel_path(base_root, raw["alignment"], label="alignment") if "alignment" in raw else None
        pack_files = validate_filename_map(
            raw.get("pack_files", {}),
            packs_dir,
            valid_codes=valid_codes,
            label=f"{manifest_file.name}: pack_files",
        )
        require_all_routes = bool(raw.get("require_all_routes", False))
        return FrameworkLayout(
            framework=framework,
            edition=edition,
            root=base_root,
            standards_dir=std_dir,
            catalog_path=catalog_path,
            manifest_path=manifest_file,
            routes_path=routes_path,
            review_path=review_path,
            attestations_path=attestations_path,
            packs_dir=packs_dir,
            responses_path=responses_path,
            topics_path=topics_path,
            alignment_path=alignment_path,
            pack_files=pack_files,
            require_all_routes=require_all_routes,
        )

    # Zero-manifest pure data discovery for any installed catalog/edition.
    packs_dir = base_root / "tests" / "fixtures" / "frameworks" / framework
    return FrameworkLayout(
        framework=framework,
        edition=edition,
        root=base_root,
        standards_dir=std_dir,
        catalog_path=catalog_path,
        manifest_path=None,
        routes_path=fw_dir / f"{framework}.routes.tsv",
        review_path=fw_dir / f"{framework}.review.json",
        attestations_path=fw_dir / f"{framework}.attestations.json",
        packs_dir=packs_dir,
        responses_path=packs_dir / "responses.tsv",
        topics_path=None,
        alignment_path=None,
    )


def discover_frameworks(
    *,
    root: Path | None = None,
    standards_dir: Path | None = None,
) -> list[FrameworkLayout]:
    """Discover audited frameworks: installed repo-manifest frameworks in default profile mode
    (ignoring user-only profile packs), or every catalog in an explicit standards_dir / KIT_STANDARDS_DIR / root."""
    explicit = standards_dir is not None or root is not None or bool(os.environ.get("KIT_STANDARDS_DIR")) or bool(os.environ.get("KIT_DATA_ROOT"))
    if explicit:
        std_dir = standards_folder(root, standards_dir)
        return [resolve(fw, root=root, standards_dir=std_dir) for fw in lookup.installed(std_dir)]
    fw_dir = data_root(root) / "tools" / "standard_audit" / "frameworks"
    manifest_ids = sorted(
        p.name[: -len(".manifest.json")]
        for p in fw_dir.glob("*.manifest.json")
        if p.is_file()
    )
    installed = lookup.installed()
    ordered = [fw for fw in installed if fw in manifest_ids]
    if not ordered:
        raise lookup.CatalogError(
            "No audited standards data packs are installed in the active profile. "
            "Run `python3 src/kit_data.py install --all` (and `--from PATH` for local-only frameworks)."
        )
    return [resolve(fw, root=root) for fw in ordered]
