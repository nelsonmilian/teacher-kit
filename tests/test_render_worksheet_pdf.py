"""Unit tests for tools/render_worksheet_pdf.py and clickable Florida B.E.S.T. standard links."""
import json
import re
import sys
from pathlib import Path

import pytest

pytestmark = pytest.mark.data("standards:us-fl.best-math-2025")

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "src"))
sys.path.insert(0, str(ROOT / "tools"))

import build_page
import render_worksheet_pdf


def test_resolve_pack_inputs_from_sample_name():
    pack_path, out_dir = render_worksheet_pdf.resolve_pack_inputs("aquarium-surface-and-volume", None)
    sample = (ROOT / "samples" / "aquarium-surface-and-volume").resolve()
    assert pack_path == sample / "pack.toml"
    assert out_dir == sample


def test_resolve_pack_inputs_from_explicit_path_and_override(tmp_path):
    pack_file = tmp_path / "my-pack.toml"
    out_dir = tmp_path / "exports"
    pack_file.write_text("", encoding="utf-8")

    resolved_pack, resolved_out = render_worksheet_pdf.resolve_pack_inputs(str(pack_file), str(out_dir))
    assert resolved_pack == pack_file.resolve()
    assert resolved_out == out_dir.resolve()


def test_resolve_pack_inputs_raises_for_missing_pack(tmp_path):
    with pytest.raises(FileNotFoundError, match="pack.toml"):
        render_worksheet_pdf.resolve_pack_inputs(str(tmp_path / "missing.toml"), None)


def test_build_page_attaches_clickable_benchmark_and_practice_links():
    sample = ROOT / "samples" / "aquarium-surface-and-volume" / "pack.toml"
    built = build_page.build(sample)
    match = re.search(r'<script type="application/json" id="kit-page">(.*?)</script>', built, re.S)
    assert match
    sheet = json.loads(match.group(1).replace("<\\/", "</"))["modes"]["en"]["worksheet"]
    # Each benchmark on the sheet links to its page of the standards.
    links = dict((code, href) for href, code in re.findall(r'<a class="cite-link" href="([^"]+)"[^>]*>([^<]+)</a>', sheet))
    assert links["MA.6.GR.2.3"].endswith("mathbeststandardsfinal.pdf#page=80")
    assert links["MA.6.GR.2.4"].endswith("mathbeststandardsfinal.pdf#page=80")
    assert links["MA.K12.MTR.2.1"].endswith("mathbeststandardsfinal.pdf#page=14")
    assert links["MA.K12.MTR.4.1"].endswith("mathbeststandardsfinal.pdf#page=15")
    assert links["MA.K12.MTR.7.1"].endswith("mathbeststandardsfinal.pdf#page=16")


def test_aquarium_pdfs_have_one_problem_per_page_and_clickable_standard_uris():
    sample = ROOT / "samples" / "aquarium-surface-and-volume"
    for name in ("worksheet.pdf", "answer-key.pdf"):
        pdf_bytes = (sample / name).read_bytes()
        pages = len(re.findall(rb"/Type\s*/Page\b", pdf_bytes))
        uris = {m.decode("latin1") for m in re.findall(rb"/URI\s*\(([^)]+)\)", pdf_bytes)}
        assert pages == 7, f"{name} should be 1 intro page + 6 one-per-page problems, got {pages}"
        assert any(u.endswith("#page=80") for u in uris), f"{name} missing MA.6.GR.2.3/2.4 link"
        assert any(u.endswith("#page=14") for u in uris), f"{name} missing MTR.2.1 link"
