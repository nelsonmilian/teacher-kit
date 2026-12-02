"""A theme sets how a worksheet looks and what its levels are called. The problems carry the theme's world."""
import pytest

import check_pack
import themes


def test_a_pack_with_no_theme_gets_the_classic_look():
    assert themes.resolve(None)["name"] == "classic"


def test_every_theme_names_all_three_levels_in_both_languages():
    for theme in themes.THEMES.values():
        for level in check_pack.LEVELS:
            assert theme["levels"][level]["en"] and theme["levels"][level]["es"]


def test_football_calls_its_hardest_level_overtime():
    football = themes.resolve("football")
    assert football["levels"]["challenge"] == {"en": "Overtime", "es": "Tiempo extra"}


def test_there_is_a_soccer_theme_because_futbol_means_soccer_in_spanish():
    assert themes.resolve("soccer")["label"]["es"] == "Fútbol"


def test_theme_names_ignore_capitals():
    assert themes.resolve("Football")["name"] == "football"


def test_unknown_theme_is_refused_and_the_choices_are_listed():
    with pytest.raises(check_pack.PackError, match="football"):
        themes.resolve("dinosaurs")


def test_a_built_in_theme_can_take_its_own_colours():
    theme = themes.resolve({"base": "football", "accent": "#AA3300"})
    assert theme["name"] == "football" and theme["palette"]["accent"] == "#AA3300"


def test_a_colour_that_is_not_a_hex_code_is_refused():
    with pytest.raises(check_pack.PackError, match="accent"):
        themes.resolve({"base": "classic", "accent": "red; background: url(x)"})


def test_level_names_can_be_changed_one_at_a_time():
    theme = themes.resolve({"base": "classic", "levels": {"challenge": {"en": "Boss level", "es": "Nivel jefe"}}})
    assert theme["levels"]["challenge"]["en"] == "Boss level"
    assert theme["levels"]["practice"]["en"] == "Practice"


def test_a_setting_the_kit_does_not_know_is_refused():
    with pytest.raises(check_pack.PackError, match="font"):
        themes.resolve({"base": "classic", "font": "Comic Sans"})


def test_each_theme_brings_its_own_picture_and_field_strip():
    for name in themes.THEMES:
        theme = themes.resolve(name)
        assert theme["emblem"].startswith("<svg") and 'class="strip' in theme["strip"]


def test_the_football_strip_is_marked_like_a_field():
    strip = themes.resolve("football")["strip"]
    assert all(f">{yards}<" in strip for yards in (10, 20, 30, 40, 50))
