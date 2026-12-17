"""The answer box, the page students answer on screen, is kept as it is and off by default (docs/architecture-tiers.md).
Its tests, marked answer_box, run only with it on: KIT_ANSWER_BOX=1, or tools/check.py --answer-box. Off, each is
skipped and says why, so a run shows how many it left out."""
import os

import pytest


def pytest_collection_modifyitems(config, items):
    if os.environ.get("KIT_ANSWER_BOX") == "1":
        return
    off = pytest.mark.skip(reason="the answer box is off: KIT_ANSWER_BOX=1 (tools/check.py --answer-box) runs it")
    for item in items:
        if "answer_box" in item.keywords:
            item.add_marker(off)
