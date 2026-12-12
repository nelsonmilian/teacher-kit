"""Unit tests for tools/render_plan_pdf.py argument parsing and path resolution."""
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "tools"))

import render_plan_pdf


def test_resolve_plan_inputs_from_sample_name():
    plan_path, out_path = render_plan_pdf.resolve_plan_inputs("aquarium-surface-and-volume", None)
    sample = (ROOT / "samples" / "aquarium-surface-and-volume").resolve()
    assert plan_path == sample / "plan.toml"
    assert out_path == sample / "plan.pdf"


def test_resolve_plan_inputs_from_explicit_path_and_override(tmp_path):
    plan_file = tmp_path / "my-plan.toml"
    out_file = tmp_path / "exports" / "lesson.pdf"
    plan_file.write_text("", encoding="utf-8")

    plan_path, out_path = render_plan_pdf.resolve_plan_inputs(str(plan_file), str(out_file))
    assert plan_path == plan_file.resolve()
    assert out_path == out_file.resolve()


def test_resolve_plan_inputs_raises_for_missing_plan(tmp_path):
    with pytest.raises(FileNotFoundError, match="plan.toml"):
        render_plan_pdf.resolve_plan_inputs(str(tmp_path / "missing.toml"), None)


def test_parse_args_accepts_optional_layout_override():
    args = render_plan_pdf.parse_args(["aquarium-surface-and-volume", "--layout", "guide"])
    assert args.target == "aquarium-surface-and-volume"
    assert args.layout == "guide"
