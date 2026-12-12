"""Unit tests for tools/render_story_mp4.py argument parsing and path resolution."""
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "tools"))

import render_story_mp4


def test_resolve_inputs_from_sample_name():
    pack, story, out = render_story_mp4.resolve_inputs("aquarium-surface-and-volume", None, None)
    sample = (ROOT / "samples" / "aquarium-surface-and-volume").resolve()
    assert pack == sample / "pack.toml"
    assert story == sample / "story.js"
    assert out == sample / "story.mp4"


def test_resolve_inputs_from_explicit_pack_and_overrides(tmp_path):
    pack_file = tmp_path / "pack.toml"
    story_file = tmp_path / "custom-story.js"
    out_file = tmp_path / "renders" / "out.mp4"
    pack_file.write_text("", encoding="utf-8")
    story_file.write_text("", encoding="utf-8")

    pack, story, out = render_story_mp4.resolve_inputs(str(pack_file), str(story_file), str(out_file))
    assert pack == pack_file.resolve()
    assert story == story_file.resolve()
    assert out == out_file.resolve()


def test_resolve_inputs_raises_for_missing_files(tmp_path):
    with pytest.raises(FileNotFoundError, match="pack.toml"):
        render_story_mp4.resolve_inputs(str(tmp_path / "missing.toml"), None, None)
    pack_file = tmp_path / "pack.toml"
    pack_file.write_text("", encoding="utf-8")
    with pytest.raises(FileNotFoundError, match="story.js"):
        render_story_mp4.resolve_inputs(str(pack_file), None, None)


def test_parse_args_defaults_and_flags():
    args = render_story_mp4.parse_args(["aquarium-surface-and-volume", "--fps", "24", "--width", "960", "--hold", "1.5"])
    assert args.target == "aquarium-surface-and-volume"
    assert args.fps == 24
    assert args.width == 960
    assert args.hold == 1.5
    assert args.crf == 18
