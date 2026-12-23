"""The documentation website renders Markdown, rewrites links, and stays self-contained."""
import re
import sys
import urllib.parse
from pathlib import Path

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "tools"))

import build_docs  # noqa: E402


def write(root: Path, name: str, text: str) -> Path:
    path = root / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")
    return path


def test_the_documentation_site_renders_pages_sources_folders_and_assets(tmp_path):
    repo = tmp_path / "repo"
    write(repo, "README.md", """# Demo Kit

See the [guide](docs/guide.md#one) and the [tool](src/app.py).
The [docs folder](docs/) and [extra](docs/extra.md) are linked too.

![A picture](docs/pic.svg)

| Where | What |
| --- | --- |
| [guide](docs/guide.md) | a table cell |

1. First
   - nested item
2. Second
""")
    write(repo, "docs/README.md", "# Documentation\n\nRead the [guide](guide.md).\n")
    write(repo, "docs/guide.md", """# Guide

## One

A paragraph with `code` and a [source file](../src/app.py).

```
print("<not html>")
```
""")
    write(repo, "docs/extra.md", "# Extra\n\nNever linked by the guide.\n")
    write(repo, "docs/pic.svg", '<svg xmlns="http://www.w3.org/2000/svg"></svg>')
    write(repo, "src/app.py", 'print("hi")\n')
    out = tmp_path / "site"

    count = build_docs.build(out, root=repo)

    assert count >= 6
    index = (out / "index.html").read_text(encoding="utf-8")
    assert "Demo Kit" in index
    assert 'href="docs/guide.html#one"' in index
    assert 'href="src/app.py.html"' in index
    assert 'href="docs/index.html"' in index
    assert 'href="docs/extra.html"' in index
    assert 'src="docs/pic.svg"' in index
    assert (out / "docs" / "pic.svg").read_bytes() == (repo / "docs" / "pic.svg").read_bytes()
    assert (out / "docs" / "extra.html").exists()

    guide = (out / "docs" / "guide.html").read_text(encoding="utf-8")
    assert 'id="one"' in guide and 'href="../src/app.py.html"' in guide
    assert '<pre><code>print("&lt;not html&gt;")</code></pre>' in guide
    assert '<table>' in index and "<ol>" in index and "<ul>" in index

    source = (out / "src" / "app.py.html").read_text(encoding="utf-8")
    assert 'print("hi")' in source and "source" in source


def test_a_page_linked_from_markdown_is_generated_even_when_not_listed_initially(tmp_path):
    repo = tmp_path / "repo"
    write(repo, "README.md", "# Home\n\n[Only linked](docs/only.md)\n")
    write(repo, "docs/only.md", "# Only\n\nText.\n")
    out = tmp_path / "site"
    build_docs.build(out, root=repo, documents=[repo / "README.md"])
    assert (out / "docs" / "only.html").exists()
    assert "Only" in (out / "docs" / "only.html").read_text(encoding="utf-8")


def _markdown_files():
    return [
        path for path in sorted(ROOT.rglob("*.md"))
        if not any(part in build_docs.SKIP_DIRS for part in path.relative_to(ROOT).parts)
    ]


def _heading_slugs(path: Path) -> set[str]:
    text = path.read_text(encoding="utf-8", errors="replace")
    seen: dict[str, int] = {}
    slugs: set[str] = set()
    in_fence = False
    for line in text.splitlines():
        if line.strip().startswith("```"):
            in_fence = not in_fence
            continue
        if in_fence:
            continue
        match = re.match(r"^(#{1,6})\s+(.*?)\s*#*\s*$", line)
        if not match:
            continue
        base = build_docs.slugify(match.group(2))
        count = seen.get(base, 0)
        seen[base] = count + 1
        slugs.add(base if count == 0 else f"{base}-{count}")
    return slugs


def test_every_local_documentation_link_and_anchor_resolves():
    link = re.compile(r"!?\[[^\]]*\]\(([^)]+)\)")
    missing = []
    for path in _markdown_files():
        text = path.read_text(encoding="utf-8", errors="replace")
        in_fence = False
        for number, line in enumerate(text.splitlines(), 1):
            if line.strip().startswith("```"):
                in_fence = not in_fence
                continue
            if in_fence:
                continue
            for match in link.finditer(line):
                target = match.group(1).strip()
                if target.startswith(("http://", "https://", "mailto:", "#", "file:")):
                    continue
                address, _, fragment = target.partition("#")
                address = urllib.parse.unquote(address)
                if not address:
                    continue
                resolved = (path.parent / address).resolve()
                relative = path.relative_to(ROOT)
                if not resolved.exists():
                    missing.append(f"{relative}:{number} missing {target}")
                elif fragment and resolved.is_file() and resolved.suffix == ".md":
                    if fragment not in _heading_slugs(resolved):
                        missing.append(f"{relative}:{number} anchor {target}")
    assert not missing, "\n".join(missing)
