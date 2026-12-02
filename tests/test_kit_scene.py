"""Animations are built on KitScene, which looks at its own layout after every step.

Models writing Manim code most often get the layout wrong: text on top of text, or off the screen.
These tests need Manim. They are skipped where it is not installed.
"""
import json
from fractions import Fraction

import pytest

manim = pytest.importorskip("manim")

import kit_scene  # noqa: E402


def perform(scene_class, tmp_path, monkeypatch, lang="both", report=None):
    """Run a scene without writing a video, and hand back the scene object."""
    monkeypatch.setenv("KIT_LANG", lang)
    if report:
        monkeypatch.setenv("KIT_LAYOUT_REPORT", str(report))
    else:
        monkeypatch.delenv("KIT_LAYOUT_REPORT", raising=False)
    with manim.tempconfig({"dry_run": True, "media_dir": str(tmp_path), "verbosity": "ERROR", "progress_bar": "none"}):
        scene = scene_class()
        scene.render()
    return scene


def kinds(scene):
    return [problem["kind"] for problem in scene.layout_problems]


def test_text_on_top_of_other_text_is_reported(tmp_path, monkeypatch):
    class Piled(kit_scene.KitScene):
        def construct(self):
            self.play(manim.FadeIn(manim.Text("three fifths")), manim.FadeIn(manim.Text("four fifths")))
    scene = perform(Piled, tmp_path, monkeypatch)
    assert kinds(scene) == ["overlap"]
    assert sorted(scene.layout_problems[0]["what"]) == ["four fifths", "three fifths"]


def test_text_running_off_the_screen_is_reported(tmp_path, monkeypatch):
    class Lost(kit_scene.KitScene):
        def construct(self):
            self.play(manim.FadeIn(manim.Text("a long label").shift(manim.RIGHT * 7)))
    assert kinds(perform(Lost, tmp_path, monkeypatch)) == ["off screen"]


def test_text_too_small_to_read_from_the_back_of_a_room_is_reported(tmp_path, monkeypatch):
    class Tiny(kit_scene.KitScene):
        def construct(self):
            self.play(manim.FadeIn(manim.Text("fine print", font_size=10)))
    assert kinds(perform(Tiny, tmp_path, monkeypatch)) == ["too small"]


def test_tidy_scene_reports_nothing(tmp_path, monkeypatch):
    class Tidy(kit_scene.KitScene):
        def construct(self):
            self.play(manim.FadeIn(manim.Text("left").shift(manim.LEFT * 3)), manim.FadeIn(manim.Text("right").shift(manim.RIGHT * 3)))
    assert perform(Tidy, tmp_path, monkeypatch).layout_problems == []


def test_fraction_is_one_number_over_another_with_no_latex():
    fraction = kit_scene.frac(3, 5)
    assert kit_scene.texts_in(fraction) == ["3", "5"]
    assert fraction[0].get_center()[1] > fraction[2].get_center()[1]


def test_a_shown_fraction_does_not_trip_the_layout_check(tmp_path, monkeypatch):
    class OneFraction(kit_scene.KitScene):
        def construct(self):
            self.play(manim.FadeIn(kit_scene.frac(3, 5)))
    assert perform(OneFraction, tmp_path, monkeypatch).layout_problems == []


def test_value_draws_a_computed_number_in_the_form_asked_for():
    assert kit_scene.texts_in(kit_scene.value(Fraction(3, 5) + Fraction(4, 5), "mixed")) == ["1", "2", "5"]
    assert kit_scene.texts_in(kit_scene.value(Fraction(6, 2))) == ["3"]


def test_untrue_statement_stops_the_animation(tmp_path, monkeypatch):
    class Wrong(kit_scene.KitScene):
        def construct(self):
            self.confirm(Fraction(3, 5) + Fraction(4, 5) == Fraction(7, 10), "3/5 + 4/5 = 7/10")
    with pytest.raises(kit_scene.ClaimError, match="7/10"):
        perform(Wrong, tmp_path, monkeypatch)


def test_true_statement_is_remembered_for_the_report(tmp_path, monkeypatch):
    class Right(kit_scene.KitScene):
        def construct(self):
            self.confirm(Fraction(3, 5) + Fraction(4, 5) == Fraction(7, 5), "3/5 + 4/5 = 7/5")
    assert perform(Right, tmp_path, monkeypatch).confirmed == ["3/5 + 4/5 = 7/5"]


def test_caption_is_in_the_language_asked_for(tmp_path, monkeypatch):
    class Spoken(kit_scene.KitScene):
        def construct(self):
            self.say("Count the fifths.", "Cuenta los quintos.")
    spanish = perform(Spoken, tmp_path, monkeypatch, lang="es")
    assert kit_scene.texts_in(spanish.caption) == ["Cuenta los quintos."]
    both = perform(Spoken, tmp_path, monkeypatch, lang="both")
    assert kit_scene.texts_in(both.caption) == ["Count the fifths.", "Cuenta los quintos."]


def test_long_caption_is_shrunk_to_stay_on_the_screen(tmp_path, monkeypatch):
    class Wordy(kit_scene.KitScene):
        def construct(self):
            self.say("This is a very long sentence that would never fit across the screen at the usual size " * 2,
                     "Esta es una frase muy larga que nunca cabria en la pantalla con el tamano habitual " * 2)
    assert "off screen" not in kinds(perform(Wordy, tmp_path, monkeypatch))


def test_new_caption_replaces_the_old_one(tmp_path, monkeypatch):
    class TwoSteps(kit_scene.KitScene):
        def construct(self):
            self.say("First.", "Primero.")
            self.say("Second.", "Segundo.")
    scene = perform(TwoSteps, tmp_path, monkeypatch, lang="en")
    assert kit_scene.texts_in(scene.caption) == ["Second."]
    assert scene.layout_problems == []
    assert len(scene.moments) == 2


def test_report_file_is_written_when_asked_for(tmp_path, monkeypatch):
    class Piled(kit_scene.KitScene):
        def construct(self):
            self.confirm(1 + 1 == 2, "1 + 1 = 2")
            self.play(manim.FadeIn(manim.Text("one")), manim.FadeIn(manim.Text("two")))
    perform(Piled, tmp_path, monkeypatch, report=tmp_path / "report.json")
    report = json.loads((tmp_path / "report.json").read_text(encoding="utf-8"))
    assert report["confirmed"] == ["1 + 1 = 2"]
    assert report["problems"][0]["kind"] == "overlap"


def test_table_puts_each_entry_in_its_own_box_in_reading_order():
    made = kit_scene.table([["Flour", 2, 4], ["Eggs", 3, Fraction(12, 2)]])
    assert kit_scene.texts_in(made) == ["Flour", "2", "4", "Eggs", "3", "6"]
    assert kit_scene.texts_in(made.cells[1][2]) == ["6"]


def test_table_columns_line_up():
    made = kit_scene.table([["Flour", 2, 4], ["Eggs", 3, 6]])
    assert abs(made.cells[0][1].get_center()[0] - made.cells[1][1].get_center()[0]) < 0.01
    assert made.cells[0][1].get_center()[1] > made.cells[1][1].get_center()[1]


def test_a_shown_table_does_not_trip_the_layout_check(tmp_path, monkeypatch):
    class OneTable(kit_scene.KitScene):
        def construct(self):
            self.play(manim.FadeIn(kit_scene.table([["Flour (cups)", 2, 4, 6], ["Eggs", 3, 6, 9]])))
    assert perform(OneTable, tmp_path, monkeypatch).layout_problems == []


def test_a_word_inside_the_picture_follows_the_language_too(tmp_path, monkeypatch):
    class Labelled(kit_scene.KitScene):
        def construct(self):
            self.made = self.label("Blue", "Azul")
    assert kit_scene.texts_in(perform(Labelled, tmp_path, monkeypatch, lang="en").made) == ["Blue"]
    assert kit_scene.texts_in(perform(Labelled, tmp_path, monkeypatch, lang="es").made) == ["Azul"]
    assert kit_scene.texts_in(perform(Labelled, tmp_path, monkeypatch, lang="both").made) == ["Blue / Azul"]


def test_a_caption_too_long_for_one_line_is_split_into_centred_lines(tmp_path, monkeypatch):
    class Wordy(kit_scene.KitScene):
        def construct(self):
            self.say("This caption is a little too long to sit on one line of the screen, so it has to be split in two.",
                     "Este texto es demasiado largo para una sola linea de la pantalla, asi que hay que partirlo en dos.")
    scene = perform(Wordy, tmp_path, monkeypatch, lang="en")
    lines = [part for part in scene.caption.get_family() if isinstance(part, manim.Text)]
    assert len(lines) == 2
    assert all(abs(line.get_center()[0]) < 0.01 for line in lines)
    assert scene.layout_problems == []


def test_text_is_drawn_in_a_plain_sans_font_that_every_system_has():
    assert manim.Text("Blue").font == "Sans"
