"""The website is built from the samples by the same code that makes a teacher's pages."""
import sys
from pathlib import Path

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "tools"))

import build_site  # noqa: E402


def test_site_has_a_front_page_that_links_every_sample(tmp_path):
    build_site.build(ROOT / "samples", tmp_path)
    front = (tmp_path / "index.html").read_text(encoding="utf-8")
    assert "Keeping the same mix" in front and "Adding and subtracting with the same denominator" in front
    assert 'href="ratios-same-mix/en/worksheet.html"' in front


def test_each_sample_gets_a_worksheet_and_key_in_english_spanish_and_both(tmp_path):
    build_site.build(ROOT / "samples", tmp_path)
    for language in ("en", "es", "both"):
        for page in ("worksheet.html", "answer-key.html"):
            assert (tmp_path / "ratios-same-mix" / language / page).exists()


def test_front_page_says_how_many_answers_were_confirmed(tmp_path):
    import check_pack
    total = sum(len(check_pack.load_pack(path)["problem"]) for path in (ROOT / "samples").glob("*/pack.toml"))
    assert build_site.build(ROOT / "samples", tmp_path) == total
    assert f"{total} answers" in (tmp_path / "index.html").read_text(encoding="utf-8")


def test_a_rendered_video_is_published_and_linked_when_there_is_one(tmp_path):
    videos = tmp_path / "videos" / "ratios-same-mix"
    videos.mkdir(parents=True)
    (videos / "lesson-both.mp4").write_bytes(b"not a real video")
    build_site.build(ROOT / "samples", tmp_path / "site", videos=tmp_path / "videos")
    assert (tmp_path / "site" / "ratios-same-mix" / "lesson-both.mp4").exists()
    assert "lesson-both.mp4" in (tmp_path / "site" / "index.html").read_text(encoding="utf-8")


def test_front_page_does_not_offer_a_video_that_was_not_rendered(tmp_path):
    build_site.build(ROOT / "samples", tmp_path)
    assert ".mp4" not in (tmp_path / "index.html").read_text(encoding="utf-8")


def test_lessons_are_rendered_for_the_site_when_asked(tmp_path):
    import importlib.util
    import pytest
    if importlib.util.find_spec("manim") is None:
        pytest.skip("needs Manim")
    build_site.render_videos(ROOT / "samples", tmp_path, languages=("en",), quality="l")
    assert (tmp_path / "ratios-same-mix" / "lesson-en.mp4").stat().st_size > 0


def test_the_video_shows_a_picture_from_the_lesson_before_it_is_played(tmp_path):
    videos = tmp_path / "videos" / "ratios-same-mix"
    (videos / "frames").mkdir(parents=True)
    (videos / "lesson-both.mp4").write_bytes(b"not a real video")
    for number in (1, 2, 3):
        (videos / "frames" / f"lesson-both-0{number}.png").write_bytes(f"picture {number}".encode())
    build_site.build(ROOT / "samples", tmp_path / "site", videos=tmp_path / "videos")
    assert (tmp_path / "site" / "ratios-same-mix" / "poster.png").read_bytes() == b"picture 2"
    assert 'poster="ratios-same-mix/poster.png"' in (tmp_path / "site" / "index.html").read_text(encoding="utf-8")
