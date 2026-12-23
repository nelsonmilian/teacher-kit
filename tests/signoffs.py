"""What the live attestations files say a person has signed, read from the JSON alone, so the tests compare the audit's
counts with the files and not with a fixed number."""
import json
import tomllib
from pathlib import Path

import discovery

ROOT = Path(__file__).resolve().parent.parent


def signed(index):
    """The codes whose every pack problem has a person's approval on file."""
    path = discovery.resolve(index["framework"]).attestations_path
    file = json.loads(path.read_text(encoding="utf-8")) if path.is_file() else {"decisions": {}}
    assert not [name for name in file.get("reviewers") or () if name.upper().startswith("TEST ONLY")], "a test reviewer is in a live file"
    codes = set()
    for row in index["rows"]:
        records = file["decisions"].get(row["code"], {})
        if not records or not row.get("demonstrated"):
            continue
        ids = {p["id"] for p in tomllib.loads((ROOT / row["fixture"]).read_text(encoding="utf-8"))["problem"]}
        if all(records.get(i, {}).get("reviewer_kind") == "human" and records[i]["decision"] == "approved" for i in ids):
            codes.add(row["code"])
    return codes
