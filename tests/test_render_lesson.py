"""render_lesson.py turns a scene file into a video, still pictures to look at, and a layout report."""
import importlib.util
import sys

import pytest

import render_lesson

SCENE = '''
from fractions import Fraction
from manim import FadeIn, UP
from kit_scene import KitScene, frac, value


class AddingFifths(KitScene):
    def construct(self):
        total = Fraction(3, 5) + Fraction(4, 5)
        self.confirm(total == Fraction(7, 5), "3/5 + 4/5 = 7/5")
        self.play(FadeIn(frac(3, 5).shift(UP * 2)))
        self.say("Three fifths.", "Tres quintos.")
        self.play(FadeIn(value(total, "mixed")))
        self.say("Seven fifths is one whole and two fifths.", "Siete quintos es un entero y dos quintos.")
'''


def test_the_scene_to_render_is_the_class_built_on_kitscene():
    assert render_lesson.scene_names(SCENE) == ["AddingFifths"]


def test_a_file_with_no_kit_scene_is_refused(tmp_path):
    plain = tmp_path / "plain.py"
    plain.write_text("from manim import Scene\n\nclass Plain(Scene):\n    pass\n", encoding="utf-8")
    with pytest.raises(render_lesson.RenderError, match="KitScene"):
        render_lesson.render(plain, tmp_path / "out", python=sys.executable)


@pytest.mark.slow
@pytest.mark.skipif(importlib.util.find_spec("manim") is None, reason="needs Manim")
def test_real_render_gives_a_video_a_picture_per_step_and_a_clean_report(tmp_path):
    scene = tmp_path / "adding_fifths.py"
    scene.write_text(SCENE, encoding="utf-8")
    result = render_lesson.render(scene, tmp_path / "out", lang="both", quality="l", python=sys.executable)
    assert result["video"].exists() and result["video"].stat().st_size > 0
    assert result["video"].name == "adding_fifths-both.mp4"
    assert len(result["frames"]) == 2 and all(frame.exists() for frame in result["frames"])
    assert result["problems"] == []
    assert result["confirmed"] == ["3/5 + 4/5 = 7/5"]
