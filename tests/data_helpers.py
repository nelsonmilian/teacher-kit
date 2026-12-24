"""Shared helpers for data-pack-dependent tests."""
from __future__ import annotations

import json
import shutil
from pathlib import Path

import kit_data
import lookup

FL = "us-fl.best-math-2025"
EARLY = "us-fl.early-learning-math-2017"
CA = "us-ca.ccssm-2013"
MA = "us-ma.frameworks-math-2017"
TX = "us-tx.teks-math-2025"
ALL_FRAMEWORKS = (FL, EARLY, CA, MA, TX)
HOSTED_PACKS = (
    f"standards:{FL}",
    f"standards:{EARLY}",
    f"alignment:{FL}",
    f"prerequisites:{EARLY}",
)


def has_pack(spec: str, scan: dict | None = None) -> bool:
    """True when the requested data pack is installed in the active profile."""
    if scan is None:
        scan = kit_data.scan_profile()
    if spec == "topics":
        return scan.get("topics") is not None
    if spec in scan["packs"]:
        return True
    if ":" not in spec and spec in scan["standards"]:
        return True
    return False


def missing_packs(specs: tuple[str, ...]) -> list[str]:
    scan = kit_data.scan_profile()
    return [spec for spec in specs if not has_pack(spec, scan)]


def materialize_standards_dir(dest: Path, frameworks: tuple[str, ...] | list[str] = ALL_FRAMEWORKS) -> Path:
    """Copy installed profile catalogs into dest/<id>.json + index.json for tests that mutate a catalog folder."""
    scan = kit_data.scan_profile()
    dest.mkdir(parents=True, exist_ok=True)
    written: list[str] = []
    for fw in frameworks:
        info = scan["standards"].get(fw)
        if not info:
            raise lookup.CatalogError(kit_data.missing_pack_message(f"standards:{fw}"))
        shutil.copy2(info["data_path"], dest / f"{fw}.json")
        written.append(fw)
    (dest / "index.json").write_text(
        json.dumps({"schema_version": 1, "frameworks": written}, indent=2) + "\n",
        encoding="utf-8",
    )
    return dest
