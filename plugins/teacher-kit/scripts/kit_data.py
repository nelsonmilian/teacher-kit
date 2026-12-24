"""Manage the Teacher Kit data profile: standards catalogs, links, and optional topics packs.

    python3 kit_data.py list [--profile DIR] [--json]
    python3 kit_data.py install ID... [--profile DIR] [--offline]
    python3 kit_data.py install --framework ID [--profile DIR] [--offline]
    python3 kit_data.py install --all [--profile DIR] [--offline]
    python3 kit_data.py install --from PATH [--profile DIR]
    python3 kit_data.py check [PATH] [--profile DIR]
    python3 kit_data.py remove ID [--force] [--profile DIR]
    python3 kit_data.py use ID [--grade-band BAND] [--profile DIR]

Only this script downloads data, and only when asked. It verifies SHA-256 digests and schemas
before moving any pack into place, keeps broken packs from breaking healthy ones, and refuses
local files that collide with a known kit pack id.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import sys
import tempfile
import urllib.error
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
REFERENCE = HERE.parent / "reference"
PACK_KINDS = ("standards", "alignment", "prerequisites", "topics", "topics-map")
_TYPES = {
    "string": str,
    "integer": int,
    "boolean": bool,
    "array": list,
    "object": dict,
    "null": type(None),
}
_SCHEMA_FILES = {
    "alignment": "alignment.schema.json",
    "prerequisites": "prerequisites.schema.json",
    "topics": "topic-graph.schema.json",
    "topics-map": "benchmark-topics.schema.json",
}
_FRAMEWORK_RE = re.compile(r"^[a-z0-9-]+(\.[a-z0-9-]+)+$")


class DataError(Exception):
    """A data pack, source record, or profile command could not be completed."""


def profile_dir(profile=None) -> Path:
    """Resolve the active profile directory: explicit arg > KIT_PROFILE > ~/.teacher-kit."""
    if profile is not None:
        return Path(profile).expanduser()
    override = os.environ.get("KIT_PROFILE")
    if override:
        return Path(override).expanduser()
    return Path.home() / ".teacher-kit"


def repo_fallback_enabled(profile=None) -> bool:
    """Repository fallback was removed in phase 2; tools read profile packs only."""
    return False


def _read_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def _write_json_atomic(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=f".{path.name}.", dir=str(path.parent))
    tmp_path = Path(tmp_name)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            handle.write(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
        os.replace(tmp_path, path)
    finally:
        if tmp_path.exists():
            tmp_path.unlink(missing_ok=True)


def _sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _sha256_file(path: Path) -> str:
    return _sha256_bytes(path.read_bytes())


def _safe_slug(pack_id: str) -> str:
    slug = pack_id.split(":", 1)[1] if ":" in pack_id else pack_id
    return re.sub(r"[^a-zA-Z0-9._-]+", "-", slug).strip("-") or "pack"


def _schema_check(value, rule, root, at="$") -> list[str]:
    if rule is False:
        return [f"{at} is not allowed"]
    if rule is True:
        return []
    if "$ref" in rule:
        target = rule["$ref"].rsplit("/", 1)[1]
        return _schema_check(value, root["$defs"][target], root, at)
    kinds = [rule["type"]] if isinstance(rule.get("type"), str) else rule.get("type", [])
    if kinds and not any(
        isinstance(value, _TYPES[one]) and not (one == "integer" and isinstance(value, bool))
        for one in kinds
    ):
        return [f"{at} is {type(value).__name__}, expected {kinds}"]
    wrong = []
    if "const" in rule and value != rule["const"]:
        wrong.append(f"{at} is {value!r}, expected {rule['const']!r}")
    if "enum" in rule and value not in rule["enum"]:
        wrong.append(f"{at} is {value!r}, expected one of {rule['enum']}")
    if isinstance(value, str):
        if len(value) < rule.get("minLength", 0):
            wrong.append(f"{at} is too short")
        if "pattern" in rule and not re.search(rule["pattern"], value):
            wrong.append(f"{at} does not match {rule['pattern']}")
    if isinstance(value, int) and not isinstance(value, bool) and value < rule.get("minimum", value):
        wrong.append(f"{at} is {value}, minimum is {rule['minimum']}")
    if isinstance(value, dict):
        fields = rule.get("properties", {})
        more = rule.get("additionalProperties", True)
        for name in rule.get("required", []):
            if name not in value:
                wrong.append(f"{at} is missing {name}")
        if len(value) < rule.get("minProperties", 0):
            wrong.append(f"{at} is empty")
        for name, item in value.items():
            wrong += _schema_check(item, fields.get(name, more), root, f"{at}.{name}")
    if isinstance(value, list):
        if not rule.get("minItems", 0) <= len(value) <= rule.get("maxItems", len(value)):
            wrong.append(f"{at} has {len(value)} items")
        first = rule.get("prefixItems", [])
        for idx, item in enumerate(value):
            item_rule = first[idx] if idx < len(first) else rule.get("items", True)
            wrong += _schema_check(item, item_rule, root, f"{at}[{idx}]")
    return wrong


def schema_problems(value, schema_path: Path) -> list[str]:
    schema = _read_json(schema_path)
    return _schema_check(value, schema, schema)


def load_sources(reference: Path | None = None) -> list[dict]:
    ref = Path(reference) if reference is not None else REFERENCE
    path = ref / "sources.json"
    if not path.is_file():
        return []
    data = _read_json(path)
    return list(data.get("packs") or [])


def sources_by_id(reference: Path | None = None) -> dict[str, dict]:
    return {item["id"]: item for item in load_sources(reference)}


def profile_settings(profile=None) -> dict:
    path = profile_dir(profile) / "profile.json"
    if not path.is_file():
        return {}
    try:
        data = _read_json(path)
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def active_framework(profile=None) -> str | None:
    fw = profile_settings(profile).get("active_framework")
    return fw if isinstance(fw, str) and fw.strip() else None


def installed_records(profile=None) -> dict:
    path = profile_dir(profile) / "installed.json"
    if not path.is_file():
        return {"schema_version": 1, "packs": {}}
    try:
        data = _read_json(path)
        if isinstance(data, dict) and isinstance(data.get("packs"), dict):
            return data
    except (OSError, ValueError):
        pass
    return {"schema_version": 1, "packs": {}}


def cli_command(args: str = "") -> str:
    """Return a kit_data.py invocation matching the caller's layout (src/ vs scripts/)."""
    script = f"{HERE.name}/kit_data.py" if HERE.name in ("src", "scripts") else "kit_data.py"
    return f"python3 {script} {args}".strip()


def is_hosted(target: str) -> bool:
    """True when target is a known pack id with a pinned download URL."""
    src = sources_by_id().get(target)
    return bool(src and src.get("download_url"))


def install_action(target: str) -> str:
    """Accurate install guidance distinguishing hosted, local-only, and unknown pack ids."""
    if is_hosted(target):
        return f"Run `{cli_command(f'install {target}')}`"
    if target in sources_by_id():
        return f"It is local-only (not hosted): run `{cli_command('install --from PATH')}` with your file"
    return f"It is not a hosted pack: run `{cli_command('install --from PATH')}` with a local catalog or pack"


def missing_pack_message(target: str, *, paste_standard: bool = True) -> str:
    tail = ", or paste the standard in `[[standard]]`" if paste_standard else ""
    return f"{target} is not installed. {install_action(target)}{tail}."


def no_standards_message(*, paste_standard: bool = True) -> str:
    tail = ", or paste the standard in `[[standard]]`" if paste_standard else ""
    return (
        f"No standards packs are installed. Run `{cli_command('install --all')}` "
        f"(or `{cli_command('install --framework ID')}`) for hosted Florida packs, "
        f"or `{cli_command('install --from PATH')}` for a local catalog{tail}."
    )


def missing_topics_message() -> str:
    return (
        f"topics:marble is not installed (no topics pack found; local-only, not hosted). "
        f"Run `{cli_command('install --from PATH')}` for a local topics pack."
    )


def _lookup_module():
    if str(HERE) not in sys.path:
        sys.path.insert(0, str(HERE))
    import lookup
    return lookup


def _validate_data_file(kind: str, data_path: Path, *, framework: str | None = None,
                        pack_dir: Path | None = None, catalog_obj=None) -> list[str]:
    try:
        data = _read_json(data_path)
    except (OSError, ValueError) as error:
        return [f"{data_path.name}: could not read JSON ({error})"]
    if kind == "standards":
        lk = _lookup_module()
        return lk.catalog_problems(data, framework)
    schema_name = _SCHEMA_FILES.get(kind)
    if not schema_name:
        return [f"unknown pack kind {kind!r}"]
    schema_path = REFERENCE / "schemas" / schema_name
    wrong = schema_problems(data, schema_path) if schema_path.is_file() else []
    if kind == "prerequisites" and catalog_obj is not None and not wrong:
        lk = _lookup_module()
        wrong += lk.prerequisite_problems(data, catalog_obj)
    if kind == "topics" and pack_dir is not None and not wrong:
        topics_dir = pack_dir / "topics"
        topic_schema = REFERENCE / "schemas" / "topics.schema.json"
        if topics_dir.is_dir() and topic_schema.is_file():
            for tf in sorted(topics_dir.glob("*.json")):
                try:
                    t_data = _read_json(tf)
                except (OSError, ValueError) as error:
                    wrong.append(f"topics/{tf.name}: {error}")
                    continue
                wrong += schema_problems(t_data, topic_schema)
    return wrong


def _check_safe_relative(rel: str, label: str) -> None:
    if (
        not isinstance(rel, str)
        or not rel.strip()
        or "\x00" in rel
        or "\\" in rel
        or rel.startswith("/")
        or ".." in Path(rel).parts
    ):
        raise DataError(f"{label} must be a safe relative path, got {rel!r}.")


def _build_dropin_entry(path: Path, known: dict[str, dict]) -> tuple[dict, dict, Path]:
    try:
        data = _read_json(path)
    except (OSError, ValueError) as error:
        raise DataError(f"{path.name}: invalid JSON ({error})") from None
    if not isinstance(data, dict) or not _FRAMEWORK_RE.match(str(data.get("id", ""))):
        raise DataError(f"{path.name}: not a valid standards catalog (missing valid id).")
    fw_id = data["id"]
    if path.stem != fw_id:
        raise DataError(f"{path.name}: filename stem does not match catalog id {fw_id!r}.")
    pack_id = f"standards:{fw_id}"
    lk = _lookup_module()
    wrong = lk.catalog_problems(data, fw_id)
    if wrong:
        raise DataError(f"{path.name}: {wrong[0]}")
    digest = _sha256_file(path)
    if pack_id in known and known[pack_id].get("download_url"):
        if digest != known[pack_id].get("sha256"):
            raise DataError(
                f"{path.name}: refuses local file using hosted kit id {pack_id!r} with a different SHA-256."
            )
    text_on_pages = data["text_on_pages"] if "text_on_pages" in data else False
    meta = {
        "schema_version": 1,
        "id": pack_id,
        "kind": "standards",
        "version": 1,
        "framework": fw_id,
        "edition": str(data.get("edition", "")),
        "data_file": path.name,
        "joins": [],
        "licence": {
            "name": (data.get("source") or {}).get("license") or "Local user-supplied standards file",
            "url": None,
            "share_alike": False,
            "credit": None,
        },
        "official_url": (data.get("source") or {}).get("url"),
        "text_on_pages": text_on_pages,
        "origin": "local",
    }
    data_copy = dict(data)
    data_copy["text_on_pages"] = text_on_pages
    return meta, {"data_path": path, "pack_dir": path.parent, "sha256": digest, "data": data_copy}, path


def _load_pack_dir(pack_dir: Path, known: dict[str, dict]) -> tuple[dict, dict]:
    pack_file = pack_dir / "pack.json"
    if not pack_file.is_file():
        raise DataError(f"{pack_dir.name}: missing pack.json")
    try:
        meta = _read_json(pack_file)
    except (OSError, ValueError) as error:
        raise DataError(f"{pack_dir.name}/pack.json: invalid JSON ({error})") from None
    pack_schema = REFERENCE / "schemas" / "pack.schema.json"
    if pack_schema.is_file():
        wrong = schema_problems(meta, pack_schema)
        if wrong:
            raise DataError(f"{pack_dir.name}/pack.json: {wrong[0]}")
    _check_safe_relative(meta["data_file"], f"{pack_dir.name}/pack.json data_file")
    data_path = pack_dir / meta["data_file"]
    if not data_path.is_file():
        raise DataError(f"{pack_dir.name}: missing data file {meta['data_file']}")
    pack_id = meta["id"]
    digest = _sha256_file(data_path)
    if pack_id in known and known[pack_id].get("download_url"):
        if digest != known[pack_id].get("sha256"):
            raise DataError(
                f"{pack_dir.name}: refuses pack using hosted kit id {pack_id!r} with a different SHA-256."
            )
    wrong = _validate_data_file(meta["kind"], data_path, framework=meta.get("framework"), pack_dir=pack_dir)
    if wrong:
        raise DataError(f"{pack_dir.name}: {wrong[0]}")
    info = {
        "meta": meta,
        "pack_dir": pack_dir,
        "data_path": data_path,
        "sha256": digest,
        "origin": meta.get("origin") or ("hosted" if pack_id in known and known[pack_id].get("download_url") else "local"),
    }
    return meta, info


_SCAN_CACHE: dict[tuple, dict] = {}


def _stat_sig(path: Path) -> tuple | None:
    try:
        st = path.stat()
    except OSError:
        return None
    return (st.st_ino, st.st_mtime_ns, st.st_size)


def _profile_fingerprint(pdir: Path) -> tuple:
    entries: list[tuple] = [("sources", _stat_sig(REFERENCE / "sources.json"))]
    packs_root = pdir / "packs"
    if packs_root.is_dir():
        for root, dirs, files in os.walk(packs_root):
            dirs[:] = sorted(d for d in dirs if not d.startswith("."))
            rel_root = os.path.relpath(root, packs_root)
            root_path = Path(root)
            entries.append((rel_root, "d", _stat_sig(root_path)))
            for name in sorted(f for f in files if not f.startswith(".")):
                entries.append((os.path.join(rel_root, name), "f", _stat_sig(root_path / name)))
    return tuple(entries)


def scan_profile(profile=None) -> dict:
    """Scan a profile's packs directory, isolating broken packs and refusing id collisions."""
    pdir = profile_dir(profile)
    key = (str(pdir.resolve()), str(REFERENCE), _profile_fingerprint(pdir))
    cached = _SCAN_CACHE.get(key)
    if cached is not None:
        return cached
    packs_root = pdir / "packs"
    known = sources_by_id()
    result = {
        "profile_dir": pdir,
        "packs": {},
        "standards": {},
        "alignment": {},
        "prerequisites": {},
        "topics": None,
        "topics_map": {},
        "broken": [],
    }
    if not packs_root.is_dir():
        if len(_SCAN_CACHE) > 32:
            _SCAN_CACHE.clear()
        _SCAN_CACHE[key] = result
        return result

    candidates: list[tuple[str, Path]] = []
    for entry in sorted(packs_root.iterdir()):
        if entry.name.startswith("."):
            continue
        if entry.is_file() and entry.suffix == ".json":
            candidates.append(("dropin", entry))
        elif entry.is_dir():
            if (entry / "pack.json").is_file():
                candidates.append(("dir", entry))
            elif entry.name in PACK_KINDS:
                for sub in sorted(entry.iterdir()):
                    if sub.name.startswith("."):
                        continue
                    if sub.is_dir():
                        candidates.append(("dir", sub))
                    elif sub.is_file() and sub.suffix == ".json":
                        candidates.append(("dropin", sub))
            else:
                result["broken"].append((entry, f"{entry.name}: missing pack.json"))

    for ctype, path in candidates:
        try:
            if ctype == "dropin":
                meta, extra, _ = _build_dropin_entry(path, known)
                info = {
                    "meta": meta,
                    "pack_dir": extra["pack_dir"],
                    "data_path": extra["data_path"],
                    "sha256": extra["sha256"],
                    "origin": "local",
                }
            else:
                meta, info = _load_pack_dir(path, known)
        except DataError as error:
            result["broken"].append((path, str(error)))
            continue

        pid = meta["id"]
        if pid in result["packs"]:
            result["broken"].append((path, f"collision: duplicate pack id {pid!r} already loaded from {result['packs'][pid]['data_path']}"))
            continue
        result["packs"][pid] = info
        kind = meta["kind"]
        fw = meta.get("framework")
        if kind == "standards" and fw:
            result["standards"][fw] = info
        elif kind == "alignment" and fw:
            result["alignment"][fw] = info
        elif kind == "prerequisites" and fw:
            result["prerequisites"][fw] = info
        elif kind == "topics" and result["topics"] is None:
            result["topics"] = info
        elif kind == "topics-map" and fw:
            result["topics_map"][fw] = info
    if len(_SCAN_CACHE) > 32:
        _SCAN_CACHE.clear()
    _SCAN_CACHE[key] = result
    return result


def _print_source_notice(src: dict) -> None:
    lic = src.get("licence") or {}
    size = src.get("size")
    size_str = f"{size:,} bytes" if isinstance(size, int) else "local file"
    print(f"Pack:     {src['id']} ({src['kind']})")
    print(f"Source:   {src.get('official_url') or 'local'}")
    print(f"Licence:  {lic.get('name', 'unspecified')}")
    if lic.get("credit"):
        print(f"Credit:   {lic['credit']}")
    if lic.get("share_alike"):
        print("Terms:    Share-alike licence applies.")
    if src.get("download_url"):
        print(f"Download: {src['download_url']} ({size_str})")
    else:
        print(f"Download: local-only ({size_str})")


def _download_bytes(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "teacher-kit/kit_data"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        if resp.status != 200:
            raise DataError(f"Download failed ({resp.status}): {url}")
        return resp.read()


def _install_hosted_pack(src: dict, pdir: Path, *, offline: bool, installed: dict) -> bool:
    pid = src["id"]
    expected_sha = src["sha256"]
    dest_dir = pdir / "packs" / src["kind"] / _safe_slug(pid)
    data_file = src["data_file"]
    dest_data = dest_dir / data_file
    if dest_data.is_file() and _sha256_file(dest_data) == expected_sha:
        rec = installed["packs"].get(pid)
        if rec and rec.get("sha256") == expected_sha:
            print(f"Already installed: {pid} (verified).")
            return False
    if offline:
        raise DataError(f"{pid} is not installed and --offline was given.")
    if not src.get("download_url"):
        raise DataError(f"{pid} is local-only (no download URL). Use --from PATH with your own file.")
    _print_source_notice(src)
    try:
        data_bytes = _download_bytes(src["download_url"])
    except (urllib.error.URLError, TimeoutError, OSError) as error:
        raise DataError(f"Could not download {pid}: {error}") from None
    got_sha = _sha256_bytes(data_bytes)
    if got_sha != expected_sha:
        raise DataError(f"SHA-256 mismatch for {pid}: expected {expected_sha}, got {got_sha}. Refused.")
    pack_bytes = None
    if src.get("pack_url"):
        try:
            pack_bytes = _download_bytes(src["pack_url"])
        except (urllib.error.URLError, TimeoutError, OSError) as error:
            raise DataError(f"Could not download pack.json for {pid}: {error}") from None
        if src.get("pack_sha256") and _sha256_bytes(pack_bytes) != src["pack_sha256"]:
            raise DataError(f"SHA-256 mismatch for {pid} pack.json. Refused.")
    if pack_bytes is None:
        pack_doc = {
            "schema_version": 1,
            "id": pid,
            "kind": src["kind"],
            "version": src["version"],
            "framework": src["framework"],
            "edition": src["edition"],
            "data_file": data_file,
            "joins": src["joins"],
            "licence": src["licence"],
            "official_url": src["official_url"],
            "text_on_pages": src["text_on_pages"],
            "origin": "hosted",
        }
        pack_bytes = (json.dumps(pack_doc, indent=2, ensure_ascii=False) + "\n").encode("utf-8")

    dest_parent = dest_dir.parent
    dest_parent.mkdir(parents=True, exist_ok=True)
    tmp_dir = Path(tempfile.mkdtemp(prefix=f".{dest_dir.name}.", dir=str(dest_parent)))
    try:
        (tmp_dir / data_file).write_bytes(data_bytes)
        (tmp_dir / "pack.json").write_bytes(pack_bytes)
        wrong = _validate_data_file(src["kind"], tmp_dir / data_file, framework=src.get("framework"), pack_dir=tmp_dir)
        if wrong:
            raise DataError(f"Schema check failed for {pid}: {wrong[0]}")
        meta = _read_json(tmp_dir / "pack.json")
        pack_schema = REFERENCE / "schemas" / "pack.schema.json"
        if pack_schema.is_file():
            pwrong = schema_problems(meta, pack_schema)
            if pwrong:
                raise DataError(f"pack.json check failed for {pid}: {pwrong[0]}")
        if dest_dir.exists():
            shutil.rmtree(dest_dir)
        os.replace(tmp_dir, dest_dir)
    finally:
        if tmp_dir.exists():
            shutil.rmtree(tmp_dir, ignore_errors=True)

    installed["packs"][pid] = {
        "id": pid,
        "kind": src["kind"],
        "version": src["version"],
        "framework": src["framework"],
        "edition": src["edition"],
        "data_file": data_file,
        "path": str(dest_dir.relative_to(pdir)),
        "sha256": expected_sha,
        "size": len(data_bytes),
        "joins": src["joins"],
        "origin": "hosted",
        "text_on_pages": src["text_on_pages"],
    }
    print(f"Installed: {pid} -> {dest_dir}")
    return True


def _install_from_path(source_path: Path, pdir: Path, installed: dict) -> list[str]:
    known = sources_by_id()
    if not source_path.exists():
        raise DataError(f"Path not found: {source_path}")
    if source_path.is_file():
        if source_path.name == "best-topics.json":
            data_bytes = source_path.read_bytes()
            wrong = _validate_data_file("topics-map", source_path, framework="us-fl.best-math-2025")
            if wrong:
                raise DataError(f"{source_path.name}: {wrong[0]}")
            pid = "topics-map:us-fl.best-math-2025"
            dest_dir = pdir / "packs" / "topics-map" / _safe_slug(pid)
            dest_parent = dest_dir.parent
            dest_parent.mkdir(parents=True, exist_ok=True)
            tmp_dir = Path(tempfile.mkdtemp(prefix=f".{dest_dir.name}.", dir=str(dest_parent)))
            try:
                (tmp_dir / "topics-map.json").write_bytes(data_bytes)
                meta_to_write = {
                    "schema_version": 1,
                    "id": pid,
                    "kind": "topics-map",
                    "version": 1,
                    "framework": "us-fl.best-math-2025",
                    "edition": None,
                    "data_file": "topics-map.json",
                    "joins": ["standards:us-fl.best-math-2025", "topics:marble"],
                    "licence": {
                        "name": "ODbL 1.0",
                        "url": "https://opendatacommons.org/licenses/odbl/1-0/",
                        "share_alike": True,
                        "credit": "Marble os-taxonomy",
                    },
                    "official_url": "https://github.com/withmarbleapp/os-taxonomy",
                    "text_on_pages": True,
                    "origin": "local",
                }
                (tmp_dir / "pack.json").write_text(json.dumps(meta_to_write, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
                if dest_dir.exists():
                    shutil.rmtree(dest_dir)
                os.replace(tmp_dir, dest_dir)
            finally:
                if tmp_dir.exists():
                    shutil.rmtree(tmp_dir, ignore_errors=True)
            installed["packs"][pid] = {
                "id": pid,
                "kind": "topics-map",
                "version": 1,
                "framework": "us-fl.best-math-2025",
                "edition": None,
                "data_file": "topics-map.json",
                "path": str(dest_dir.relative_to(pdir)),
                "sha256": _sha256_bytes(data_bytes),
                "size": len(data_bytes),
                "joins": meta_to_write["joins"],
                "origin": "local",
                "text_on_pages": True,
            }
            print(f"Installed local topics-map: {pid} -> {dest_dir}")
            return [pid]
        meta, extra, _ = _build_dropin_entry(source_path, known)
        pid = meta["id"]
        dest_dir = pdir / "packs" / "standards" / _safe_slug(pid)
        dest_parent = dest_dir.parent
        dest_parent.mkdir(parents=True, exist_ok=True)
        tmp_dir = Path(tempfile.mkdtemp(prefix=f".{dest_dir.name}.", dir=str(dest_parent)))
        try:
            catalog_bytes = (json.dumps(extra["data"], indent=2, ensure_ascii=False) + "\n").encode("utf-8")
            (tmp_dir / "catalog.json").write_bytes(catalog_bytes)
            meta_to_write = {**meta, "data_file": "catalog.json"}
            (tmp_dir / "pack.json").write_text(json.dumps(meta_to_write, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
            if dest_dir.exists():
                shutil.rmtree(dest_dir)
            os.replace(tmp_dir, dest_dir)
        finally:
            if tmp_dir.exists():
                shutil.rmtree(tmp_dir, ignore_errors=True)
        installed["packs"][pid] = {
            "id": pid,
            "kind": "standards",
            "version": 1,
            "framework": meta["framework"],
            "edition": meta["edition"],
            "data_file": "catalog.json",
            "path": str(dest_dir.relative_to(pdir)),
            "sha256": _sha256_file(dest_dir / "catalog.json"),
            "size": (dest_dir / "catalog.json").stat().st_size,
            "joins": [],
            "origin": "local",
            "text_on_pages": meta["text_on_pages"],
        }
        print(f"Installed local catalog: {pid} -> {dest_dir} (text_on_pages={meta['text_on_pages']})")
        return [pid]

    if (source_path / "pack.json").is_file():
        meta, info = _load_pack_dir(source_path, known)
        pid = meta["id"]
        dest_dir = pdir / "packs" / meta["kind"] / _safe_slug(pid)
        dest_parent = dest_dir.parent
        dest_parent.mkdir(parents=True, exist_ok=True)
        tmp_dir = Path(tempfile.mkdtemp(prefix=f".{dest_dir.name}.", dir=str(dest_parent)))
        try:
            shutil.copytree(source_path, tmp_dir, dirs_exist_ok=True)
            if dest_dir.exists():
                shutil.rmtree(dest_dir)
            os.replace(tmp_dir, dest_dir)
        finally:
            if tmp_dir.exists():
                shutil.rmtree(tmp_dir, ignore_errors=True)
        data_file = meta["data_file"]
        installed["packs"][pid] = {
            "id": pid,
            "kind": meta["kind"],
            "version": meta["version"],
            "framework": meta.get("framework"),
            "edition": meta.get("edition"),
            "data_file": data_file,
            "path": str(dest_dir.relative_to(pdir)),
            "sha256": info["sha256"],
            "size": (dest_dir / data_file).stat().st_size,
            "joins": meta.get("joins") or [],
            "origin": info["origin"],
            "text_on_pages": meta.get("text_on_pages", False),
        }
        print(f"Installed pack: {pid} -> {dest_dir}")
        return [pid]

    if (source_path / "graph.json").is_file() and (source_path / "topics").is_dir():
        wrong = _validate_data_file("topics", source_path / "graph.json", pack_dir=source_path)
        if wrong:
            raise DataError(f"{source_path}: {wrong[0]}")
        marble = known.get("topics:marble")
        pid = "topics:marble" if marble else f"topics:{_safe_slug(source_path.name)}"
        meta_to_write = {
            "schema_version": 1,
            "id": pid,
            "kind": "topics",
            "version": 1,
            "framework": None,
            "edition": marble["edition"] if marble else None,
            "data_file": "graph.json",
            "joins": [],
            "licence": marble["licence"] if marble else {
                "name": "Local user-supplied topics pack",
                "url": None,
                "share_alike": False,
                "credit": None,
            },
            "official_url": marble["official_url"] if marble else None,
            "text_on_pages": True,
            "origin": "local",
        }
        dest_dir = pdir / "packs" / "topics" / _safe_slug(pid)
        dest_parent = dest_dir.parent
        dest_parent.mkdir(parents=True, exist_ok=True)
        tmp_dir = Path(tempfile.mkdtemp(prefix=f".{dest_dir.name}.", dir=str(dest_parent)))
        try:
            shutil.copy2(source_path / "graph.json", tmp_dir / "graph.json")
            shutil.copytree(source_path / "topics", tmp_dir / "topics")
            (tmp_dir / "pack.json").write_text(json.dumps(meta_to_write, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
            if dest_dir.exists():
                shutil.rmtree(dest_dir)
            os.replace(tmp_dir, dest_dir)
        finally:
            if tmp_dir.exists():
                shutil.rmtree(tmp_dir, ignore_errors=True)
        digest = _sha256_file(dest_dir / "graph.json")
        installed["packs"][pid] = {
            "id": pid,
            "kind": "topics",
            "version": 1,
            "framework": None,
            "edition": meta_to_write["edition"],
            "data_file": "graph.json",
            "path": str(dest_dir.relative_to(pdir)),
            "sha256": digest,
            "size": (dest_dir / "graph.json").stat().st_size,
            "joins": [],
            "origin": "local",
            "text_on_pages": True,
        }
        print(f"Installed local topics pack: {pid} -> {dest_dir}")
        return [pid]

    installed_ids: list[str] = []
    sub_dirs = sorted(p for p in source_path.rglob("pack.json") if p.is_file())
    if not sub_dirs:
        raise DataError(f"No pack.json found under {source_path}.")
    for pack_file in sub_dirs:
        installed_ids += _install_from_path(pack_file.parent, pdir, installed)
    return installed_ids


def _resolve_install_targets(ids: list[str], framework: str | None, install_all: bool, known: dict[str, dict]) -> list[str]:
    selected: list[str] = []
    if install_all:
        selected = [pid for pid, src in known.items() if src.get("download_url")]
    if framework:
        fw_matches = [pid for pid, src in known.items() if src.get("framework") == framework and src.get("download_url")]
        if not fw_matches:
            raise DataError(f"No downloadable packs found for framework {framework!r}. Run `{cli_command('install --from PATH')}` for local files.")
        selected.extend(fw_matches)
    selected.extend(ids)
    if not selected:
        raise DataError("Specify one or more pack ids, --framework ID, --all, or --from PATH.")
    ordered: list[str] = []
    seen: set[str] = set()

    def add_with_joins(pid: str) -> None:
        if pid in seen:
            return
        if pid not in known:
            raise DataError(f"Unknown pack id {pid!r}. Run `{cli_command('list')}` to see available ids.")
        for dep in known[pid].get("joins") or []:
            add_with_joins(dep)
        seen.add(pid)
        ordered.append(pid)

    for pid in selected:
        add_with_joins(pid)
    return ordered


def _print_catalog_summary(data: dict, label: str, text_on_pages: bool) -> None:
    counts: dict[str, int] = {}
    for entry in data.get("entries", []):
        levels = entry.get("levels") or ([entry["course"]] if entry.get("course") else ["unspecified"])
        for level in levels:
            counts[level] = counts.get(level, 0) + 1
    print(f"OK: {label} ({data['id']}, {len(data.get('entries', []))} entries, text_on_pages={text_on_pages})")
    print("By grade/level: " + ", ".join(f"{k}: {v}" for k, v in sorted(counts.items())))
    print("Sample entries (up to 5):")
    for entry in data.get("entries", [])[:5]:
        text = entry.get("text", "")
        snippet = text if len(text) <= 90 else text[:87] + "..."
        print(f"  {entry['code']}  ({entry['kind']})  {snippet}")


def cmd_list(profile: Path, as_json: bool) -> int:
    known = sources_by_id()
    scanned = scan_profile(profile)
    installed_map = scanned["packs"]
    rows = []
    for pid, src in known.items():
        info = installed_map.get(pid)
        rows.append({
            "id": pid,
            "kind": src["kind"],
            "framework": src.get("framework"),
            "status": "installed" if info else ("available" if src.get("download_url") else "local-only"),
            "source_status": src.get("status"),
            "size": src.get("size"),
            "text_on_pages": info["meta"]["text_on_pages"] if info else src["text_on_pages"],
            "licence": src["licence"]["name"],
        })
    for pid, info in sorted(installed_map.items()):
        if pid not in known:
            rows.append({
                "id": pid,
                "kind": info["meta"]["kind"],
                "framework": info["meta"].get("framework"),
                "status": "installed (local)",
                "source_status": "local",
                "size": info["data_path"].stat().st_size,
                "text_on_pages": info["meta"]["text_on_pages"],
                "licence": (info["meta"].get("licence") or {}).get("name", "local"),
            })
    payload = {
        "profile_dir": str(profile),
        "active_framework": active_framework(profile),
        "packs": rows,
        "broken": [{"path": str(p), "error": e} for p, e in scanned["broken"]],
    }
    if as_json:
        print(json.dumps(payload, indent=2, ensure_ascii=False))
        return 0
    print(f"Profile: {profile}")
    if payload["active_framework"]:
        print(f"Active framework: {payload['active_framework']}")
    for row in rows:
        print(f"  {row['status']:17s}  {row['id']}  ({row['kind']})")
    for path, err in scanned["broken"]:
        print(f"  BROKEN: {path} — {err}", file=sys.stderr)
    return 0


def cmd_install(args) -> int:
    pdir = profile_dir(args.profile)
    installed = installed_records(pdir)
    if args.from_path:
        try:
            _install_from_path(Path(args.from_path), pdir, installed)
            _write_json_atomic(pdir / "installed.json", installed)
            return 0
        except DataError as error:
            print(f"INSTALL FAILED. {error}", file=sys.stderr)
            return 1

    known = sources_by_id()
    try:
        targets = _resolve_install_targets(args.ids, args.framework, args.all, known)
    except DataError as error:
        print(f"INSTALL FAILED. {error}", file=sys.stderr)
        return 1
    skipped_local = [pid for pid, src in known.items() if args.all and not src.get("download_url")]
    changed = False
    for pid in targets:
        try:
            if _install_hosted_pack(known[pid], pdir, offline=args.offline, installed=installed):
                changed = True
        except DataError as error:
            print(f"INSTALL FAILED. {error}", file=sys.stderr)
            return 1
    if changed or not (pdir / "installed.json").is_file():
        _write_json_atomic(pdir / "installed.json", installed)
    if skipped_local:
        print("Skipped local-only packs (use --from PATH): " + ", ".join(skipped_local))
    return 0


def cmd_check(target: str | None, profile: Path) -> int:
    known = sources_by_id()
    if target is not None:
        path = Path(target)
        if not path.exists():
            print(f"CHECK FAILED. Path not found: {path}", file=sys.stderr)
            return 1
        try:
            if path.is_file():
                meta, extra, _ = _build_dropin_entry(path, known)
                _print_catalog_summary(extra["data"], str(path), meta["text_on_pages"])
            else:
                meta, info = _load_pack_dir(path, known)
                if meta["kind"] == "standards":
                    data = _read_json(info["data_path"])
                    _print_catalog_summary(data, str(path), meta["text_on_pages"])
                else:
                    print(f"OK: {meta['id']} ({meta['kind']}, sha256={info['sha256'][:12]}...)")
            return 0
        except DataError as error:
            print(f"CHECK FAILED. {error}", file=sys.stderr)
            return 1

    scanned = scan_profile(profile)
    if not scanned["packs"] and not scanned["broken"]:
        print(f"No data packs installed in {profile}.")
        return 0
    bad = False
    for pid, info in sorted(scanned["packs"].items()):
        deps = info["meta"].get("joins") or []
        missing_deps = [dep for dep in deps if dep not in scanned["packs"]]
        if missing_deps:
            print(f"BROKEN: {pid} is missing joined pack(s): {', '.join(missing_deps)}", file=sys.stderr)
            bad = True
        else:
            print(f"OK: {pid} ({info['meta']['kind']}, sha256={info['sha256'][:12]}...)")
    for path, err in scanned["broken"]:
        print(f"BROKEN: {path} — {err}", file=sys.stderr)
        bad = True
    return 1 if bad else 0


def cmd_remove(pack_id: str, profile: Path, force: bool) -> int:
    scanned = scan_profile(profile)
    info = scanned["packs"].get(pack_id)
    if not info:
        print(f"REMOVE FAILED. {pack_id} is not installed in {profile}.", file=sys.stderr)
        return 1
    dependents = [
        pid for pid, other in scanned["packs"].items()
        if pid != pack_id and pack_id in (other["meta"].get("joins") or [])
    ]
    if dependents and not force:
        print(
            f"REMOVE FAILED. {pack_id} is required by {', '.join(dependents)}. Remove them first or pass --force.",
            file=sys.stderr,
        )
        return 1
    target_path = info["pack_dir"] if info["pack_dir"] != (profile / "packs") else info["data_path"]
    if target_path.is_dir():
        shutil.rmtree(target_path)
    elif target_path.is_file():
        target_path.unlink()
    installed = installed_records(profile)
    installed["packs"].pop(pack_id, None)
    _write_json_atomic(profile / "installed.json", installed)
    settings = profile_settings(profile)
    if settings.get("active_framework") and f"standards:{settings['active_framework']}" == pack_id:
        settings.pop("active_framework", None)
        _write_json_atomic(profile / "profile.json", settings)
    print(f"Removed: {pack_id}")
    return 0


def cmd_use(pack_or_fw: str | None, profile: Path, grade_band: str | None, clear: bool) -> int:
    settings = profile_settings(profile)
    if clear:
        settings.pop("active_framework", None)
        if grade_band is None:
            settings.pop("grade_band", None)
        _write_json_atomic(profile / "profile.json", settings)
        print("Cleared active framework.")
        return 0
    if not pack_or_fw:
        print("USE FAILED. Specify a framework id (or --clear).", file=sys.stderr)
        return 1
    fw_id = pack_or_fw.split(":", 1)[1] if pack_or_fw.startswith("standards:") else pack_or_fw
    scanned = scan_profile(profile)
    if fw_id not in scanned["standards"]:
        print(f"USE FAILED. {missing_pack_message(f'standards:{fw_id}', paste_standard=False)}", file=sys.stderr)
        return 1
    settings["active_framework"] = fw_id
    if grade_band is not None:
        settings["grade_band"] = grade_band
    _write_json_atomic(profile / "profile.json", settings)
    print(f"Active framework set to {fw_id}.")
    return 0


def main(arguments: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Manage Teacher Kit data packs in a local profile.")
    sub = parser.add_subparsers(dest="command", required=True)

    p_list = sub.add_parser("list", help="list installed and available data packs")
    p_list.add_argument("--profile", help="profile directory (default: KIT_PROFILE or ~/.teacher-kit)")
    p_list.add_argument("--json", action="store_true", dest="as_json")

    p_inst = sub.add_parser("install", help="install data packs by id, framework, --all, or --from PATH")
    p_inst.add_argument("ids", nargs="*", help="pack ids to install")
    p_inst.add_argument("--framework", help="install a framework's standards and link packs")
    p_inst.add_argument("--all", action="store_true", help="install all downloadable packs")
    p_inst.add_argument("--from", dest="from_path", help="install a local pack folder or catalog JSON file")
    p_inst.add_argument("--offline", action="store_true", help="refuse network downloads")
    p_inst.add_argument("--profile", help="profile directory")

    p_chk = sub.add_parser("check", help="validate installed packs or one local file/folder")
    p_chk.add_argument("path", nargs="?", help="optional local catalog JSON or pack folder to check")
    p_chk.add_argument("--profile", help="profile directory")

    p_rm = sub.add_parser("remove", help="remove an installed data pack")
    p_rm.add_argument("id", help="pack id to remove")
    p_rm.add_argument("--force", action="store_true", help="remove even if another pack joins it")
    p_rm.add_argument("--profile", help="profile directory")

    p_use = sub.add_parser("use", help="set the default framework in profile.json")
    p_use.add_argument("id", nargs="?", help="installed framework id")
    p_use.add_argument("--grade-band", help="optional default grade band")
    p_use.add_argument("--clear", action="store_true", help="clear active framework")
    p_use.add_argument("--profile", help="profile directory")

    args = parser.parse_args(arguments)
    pdir = profile_dir(getattr(args, "profile", None))
    if args.command == "list":
        return cmd_list(pdir, args.as_json)
    if args.command == "install":
        return cmd_install(args)
    if args.command == "check":
        return cmd_check(args.path, pdir)
    if args.command == "remove":
        return cmd_remove(args.id, pdir, args.force)
    if args.command == "use":
        return cmd_use(args.id, pdir, args.grade_band, args.clear)
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
