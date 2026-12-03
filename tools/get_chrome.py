"""Get the browser the browser tests run in: one pinned build of chrome-headless-shell.

    python3 tools/get_chrome.py          install it into .cache/chrome (once; about 100 MB)
    python3 tools/get_chrome.py --path   print where it is, if it is installed

For development only: teachers using the plugin never need it. chrome-headless-shell is Google's Chrome for
Testing without a window. It starts in about half a second where the full Chrome app takes eight, and it works
the same on macOS and Linux with no Chrome installed. Pinning the version means every machine tests the same
browser. It is downloaded with Puppeteer's installer (npx @puppeteer/browsers), so it needs Node.
To test in another browser instead, set KIT_CHROME to its path.
"""
from __future__ import annotations

import os
import platform
import subprocess
import sys
from pathlib import Path

VERSION = "158.0.8127.107"
CACHE = Path(__file__).resolve().parent.parent / ".cache" / "chrome"
MISSING = ("The browser tests need chrome-headless-shell. Install it once with: python3 tools/get_chrome.py "
           "(or set KIT_CHROME to a Chrome to test in).")

# Where Puppeteer's installer puts the shell, by platform: (folder prefix, build folder, file name).
_LAYOUT = {
    "mac_arm": ("mac_arm", "chrome-headless-shell-mac-arm64", "chrome-headless-shell"),
    "mac": ("mac", "chrome-headless-shell-mac-x64", "chrome-headless-shell"),
    "linux": ("linux", "chrome-headless-shell-linux64", "chrome-headless-shell"),
    "win64": ("win64", "chrome-headless-shell-win64", "chrome-headless-shell.exe"),
}


def this_platform():
    system, machine = platform.system(), platform.machine().lower()
    if system == "Darwin":
        return "mac_arm" if machine in ("arm64", "aarch64") else "mac"
    if system == "Windows":
        return "win64"
    return "linux"


def shell_path(cache=CACHE, version=VERSION, where=None):
    prefix, build, name = _LAYOUT[where or this_platform()]
    return Path(cache) / "chrome-headless-shell" / f"{prefix}-{version}" / build / name


def find(cache=CACHE, environ=os.environ):
    """The browser to test in: KIT_CHROME if it is set, else the pinned shell if it is installed, else None."""
    own = environ.get("KIT_CHROME")
    if own and Path(own).exists():
        return Path(own)
    shell = shell_path(cache)
    return shell if shell.exists() else None


def install():
    subprocess.run(["npx", "--yes", "@puppeteer/browsers@2", "install", f"chrome-headless-shell@{VERSION}",
                    "--path", str(CACHE)], check=True)
    return shell_path()


def main(arguments):
    if arguments[:1] == ["--path"]:
        found = find()
        print(found if found else MISSING)
        return 0 if found else 1
    print(f"Installed: {install()}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
