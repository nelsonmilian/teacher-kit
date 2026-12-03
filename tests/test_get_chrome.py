"""The browser tests run in one pinned build of chrome-headless-shell, so every machine tests the same browser."""
import os
import sys
from pathlib import Path

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "tools"))

import get_chrome  # noqa: E402


def fake_shell(cache, version=None):
    """Make an empty file where the installer puts the pinned shell on this machine."""
    path = get_chrome.shell_path(cache, version or get_chrome.VERSION)
    path.parent.mkdir(parents=True)
    path.write_text("")
    return path


def test_a_browser_named_in_KIT_CHROME_wins(tmp_path):
    own = tmp_path / "my-chrome"
    own.write_text("")
    fake_shell(tmp_path / "cache")
    assert get_chrome.find(tmp_path / "cache", {"KIT_CHROME": str(own)}) == own


def test_otherwise_the_pinned_shell_is_used(tmp_path):
    shell = fake_shell(tmp_path / "cache")
    assert get_chrome.find(tmp_path / "cache", {}) == shell


def test_a_shell_of_another_version_is_not_used(tmp_path):
    fake_shell(tmp_path / "cache", "1.0.0.0")
    assert get_chrome.find(tmp_path / "cache", {}) is None


def test_without_either_there_is_no_browser_and_the_reason_says_how_to_get_one(tmp_path):
    assert get_chrome.find(tmp_path / "cache", {}) is None
    assert "python3 tools/get_chrome.py" in get_chrome.MISSING


def test_the_shell_is_found_where_the_installer_puts_it_on_mac_and_linux(tmp_path):
    mac = get_chrome.shell_path(tmp_path, "158.0.8127.107", "mac_arm")
    linux = get_chrome.shell_path(tmp_path, "158.0.8127.107", "linux")
    assert mac.relative_to(tmp_path).as_posix() == \
        "chrome-headless-shell/mac_arm-158.0.8127.107/chrome-headless-shell-mac-arm64/chrome-headless-shell"
    assert linux.relative_to(tmp_path).as_posix() == \
        "chrome-headless-shell/linux-158.0.8127.107/chrome-headless-shell-linux64/chrome-headless-shell"


def test_the_cache_is_never_committed():
    assert ".cache/" in (ROOT / ".gitignore").read_text(encoding="utf-8").split()
