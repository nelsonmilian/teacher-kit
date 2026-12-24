"""The answer box, the page students answer on screen, is kept as it is and off by default (docs/architecture-tiers.md).
Its tests, marked answer_box, run only with it on: KIT_ANSWER_BOX=1, or tools/check.py --answer-box. Off, each is
skipped and says why, so a run shows how many it left out."""
import fcntl
import hashlib
import os
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

_TESTS_DIR = str(Path(__file__).resolve().parent)
_SRC_DIR = str(Path(__file__).resolve().parent.parent / "src")
for _p in (_TESTS_DIR, _SRC_DIR):
    if _p not in sys.path:
        sys.path.insert(0, _p)
import data_helpers  # noqa: E402


def pytest_collection_modifyitems(config, items):
    answer_box_on = os.environ.get("KIT_ANSWER_BOX") == "1"
    off = pytest.mark.skip(reason="the answer box is off: KIT_ANSWER_BOX=1 (tools/check.py --answer-box) runs it")
    scan = None
    for item in items:
        if not answer_box_on and "answer_box" in item.keywords:
            item.add_marker(off)
        data_markers = list(item.iter_markers(name="data"))
        if data_markers:
            if scan is None:
                import kit_data
                scan = kit_data.scan_profile()
            needed = []
            for marker in data_markers:
                if marker.args:
                    needed.extend(marker.args)
                else:
                    needed.append(f"standards:{data_helpers.FL}")
            missing = [spec for spec in dict.fromkeys(needed) if not data_helpers.has_pack(spec, scan)]
            if missing:
                item.add_marker(
                    pytest.mark.skip(
                        reason=f"data pack(s) not installed: {', '.join(missing)} — "
                        "run 'python3 src/kit_data.py install --all' (or '--from PATH' for local-only packs)"
                    )
                )


def _cli_path():
    target = os.environ.get("CARGO_TARGET_DIR") or Path(__file__).resolve().parents[1] / "rust" / "target"
    return Path(target).resolve() / "debug" / "math-engine"


@pytest.fixture
def cli_path():
    return _cli_path


def _ensure_engine_cli(target_dir: Path, session_dir: Path, root: Path, build_fn=None) -> Path:
    """Build math-engine-cli once per session/target_dir and stage an immutable copy for xdist workers."""
    resolved_target = target_dir.resolve()
    key = hashlib.sha256(str(resolved_target).encode("utf-8")).hexdigest()[:16]
    session_dir.mkdir(parents=True, exist_ok=True)
    lock_path = session_dir / f"math-engine-cli-{key}.lock"
    staged = session_dir / f"math-engine-{key}"
    ready = session_dir / f"math-engine-{key}.ready"
    with lock_path.open("a+") as session_lock:
        fcntl.flock(session_lock.fileno(), fcntl.LOCK_EX)
        if ready.is_file() and staged.is_file():
            return staged
        resolved_target.mkdir(parents=True, exist_ok=True)
        binary = resolved_target / "debug" / "math-engine"
        build_lock_path = resolved_target / ".math-engine-cli.build.lock"
        with build_lock_path.open("a+") as build_lock:
            fcntl.flock(build_lock.fileno(), fcntl.LOCK_EX)
            if build_fn is not None:
                build_fn(resolved_target, binary)
            else:
                subprocess.run(
                    ["cargo", "build", "-q", "--manifest-path", str(root / "rust/Cargo.toml"),
                     "--target-dir", str(resolved_target), "-p", "math-engine-cli"],
                    cwd=root, env=dict(os.environ, CARGO_INCREMENTAL="0"), check=True,
                )
        if not binary.is_file():
            raise FileNotFoundError(f"Expected built math-engine binary at {binary}")
        tmp = session_dir / f"math-engine-{key}.{os.getpid()}.tmp"
        ready_tmp = session_dir / f"math-engine-{key}.{os.getpid()}.ready.tmp"
        try:
            shutil.copy2(binary, tmp)
            os.replace(tmp, staged)
        except BaseException:
            tmp.unlink(missing_ok=True)
            raise
        try:
            ready_tmp.write_text(f"{binary}\n", encoding="utf-8")
            os.replace(ready_tmp, ready)
        except BaseException:
            ready_tmp.unlink(missing_ok=True)
            raise
        return staged


@pytest.fixture(scope="session")
def engine_cli(tmp_path_factory, request):
    """Build math-engine-cli once per session and share a staged copy across xdist workers."""
    root = Path(__file__).resolve().parents[1]
    base = tmp_path_factory.getbasetemp()
    session_dir = base.parent if hasattr(request.config, "workerinput") else base
    target_dir = _cli_path().parents[1]
    return _ensure_engine_cli(target_dir, session_dir, root)
