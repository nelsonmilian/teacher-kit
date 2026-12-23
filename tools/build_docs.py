"""Build the documentation as a static website.

    python3 tools/build_docs.py --out _docs
    python3 tools/build_docs.py --serve [--port 8765]

Every Markdown page in the repository is rendered with its links rewritten to the site, and
the pages it links to are built too: other Markdown pages, linked folders, source files and
images or other attachments. The result is self-contained and needs no network access.

The site uses only the Python standard library. ``--serve`` builds into ``_docs`` (unless
``--out`` says otherwise) and serves it locally until interrupted.
"""
from __future__ import annotations

import argparse
import functools
import html
import posixpath
import re
import shutil
import sys
import urllib.parse
from collections import deque
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# Folders that are not part of the documentation walk. A direct Markdown link to a file in
# one of them still works; these only keep the site scan and folder listings small.
SKIP_DIRS = {
    ".cache", ".claude", ".firecrawl", ".git", ".pytest_cache", ".ruff_cache", ".venv",
    "__pycache__", "_docs", "_site", "dist", "media", "node_modules", "packs", "plugins",
    "students", "target",
}

# Files copied as they are so a link can open or show them in the browser.
ASSET_SUFFIXES = {
    ".css", ".gif", ".htm", ".html", ".ico", ".jpeg", ".jpg", ".mp4", ".pdf", ".png",
    ".svg", ".ttf", ".webm", ".webp", ".woff", ".woff2", ".xml",
}

LIST_RE = re.compile(r"^(\s*)([-*+]|\d+[.)])\s+(.*)$")
FENCE_RE = re.compile(r"^\s{0,3}(`{3,}|~{3,})\s*([^`\s]*)\s*$")
HEADING_RE = re.compile(r"^(#{1,6})\s+(.*?)\s*#*\s*$")
HR_RE = re.compile(r"^\s{0,3}([-*_])(?:\s*\1){2,}\s*$")
TABLE_SEP_RE = re.compile(r"^\s*\|?\s*:?-{1,}:?\s*(?:\|\s*:?-{1,}:?\s*)+\|?\s*$")
RAW_TAG_RE = re.compile(r"</?[A-Za-z][A-Za-z0-9-]*(?:\s[^<>]*)?/?>")
RAW_HTML_START_RE = re.compile(r"^\s{0,3}<(?:!--|/?[A-Za-z][A-Za-z0-9-]*(?:\s|>|/))")
LINK_RE = re.compile(r"(!?)\[([^\]]*)\]\(([^)]*)\)")
CODE_SPAN_RE = re.compile(r"(`+)([^`\n]+?)\1")
ATTR_RE = re.compile(r"(\b(?:src|href|poster)=)([\"'])(.*?)\2")

STYLE = """
:root { --bg: #f5f7f6; --surface: #ffffff; --fg: #17201b; --muted: #5a665f; --line: #d5ddd8;
  --link: #1f5fa0; --code: #eef2ef; --nav: #eaf0ec; --mark: #fff3c4; }
@media (prefers-color-scheme: dark) { :root { --bg: #0e1311; --surface: #161d19; --fg: #e4ebe6;
  --muted: #9daaa2; --line: #2a352f; --link: #8cb8f0; --code: #1c2621; --nav: #131a16; --mark: #4a3f18; color-scheme: dark; } }
* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body { margin: 0; background: var(--bg); color: var(--fg); font: 16px/1.6 system-ui, -apple-system, "Segoe UI", sans-serif; }
a { color: var(--link); text-decoration-thickness: 1px; text-underline-offset: 2px; }
.top { position: sticky; top: 0; z-index: 20; display: flex; align-items: center; gap: 1rem; padding: .6rem 1rem;
  background: var(--surface); border-bottom: 1px solid var(--line); }
.brand { color: var(--fg); font-weight: 700; text-decoration: none; white-space: nowrap; }
#nav-toggle { display: none; border: 1px solid var(--line); background: var(--bg); color: var(--fg);
  border-radius: 6px; padding: .3rem .55rem; cursor: pointer; }
#nav-filter { margin-left: auto; width: min(260px, 45vw); padding: .35rem .6rem; border: 1px solid var(--line);
  border-radius: 7px; background: var(--bg); color: var(--fg); font: inherit; }
.layout { display: grid; grid-template-columns: minmax(240px, 300px) minmax(0, 1fr); max-width: 1440px; margin: 0 auto; }
#nav { position: sticky; top: 51px; align-self: start; max-height: calc(100vh - 51px); overflow: auto;
  padding: .9rem .8rem 3rem; border-right: 1px solid var(--line); background: var(--nav); font-size: .9rem; }
#nav ul { list-style: none; margin: 0; padding-left: .85rem; }
#nav > ul { padding-left: 0; }
#nav li { margin: .05rem 0; }
#nav details { margin: .15rem 0; }
#nav summary { cursor: pointer; font-weight: 600; padding: .12rem 0; }
#nav a { display: block; padding: .12rem .3rem; border-radius: 5px; color: var(--fg); text-decoration: none;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#nav a:hover { background: var(--surface); }
#nav a[aria-current="page"] { background: var(--link); color: #fff; }
#nav .nav-home { margin-bottom: .5rem; font-weight: 600; }
main { min-width: 0; max-width: 1040px; padding: 1.4rem 2.2rem 4rem; }
article { min-width: 0; }
h1, h2, h3, h4 { line-height: 1.25; scroll-margin-top: 70px; }
h1 { margin-top: .2rem; }
.anchor { margin-left: .35rem; color: var(--muted); text-decoration: none; opacity: 0; }
h1:hover .anchor, h2:hover .anchor, h3:hover .anchor, h4:hover .anchor, .anchor:focus { opacity: 1; }
img { max-width: 100%; height: auto; }
.table-wrap { overflow-x: auto; margin: 1rem 0; }
table { border-collapse: collapse; width: 100%; font-size: .93rem; }
th, td { border: 1px solid var(--line); padding: .35rem .55rem; vertical-align: top; text-align: left; }
th { background: var(--nav); }
pre { background: var(--code); padding: .85rem 1rem; border-radius: 8px; overflow: auto; line-height: 1.45;
  font-size: .88rem; tab-size: 4; }
code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: .9em; }
:not(pre) > code { background: var(--code); padding: .1em .3em; border-radius: 4px; }
pre code { background: none; padding: 0; font-size: inherit; }
blockquote { margin: 1rem 0; padding: .1rem 1rem; border-left: 4px solid var(--line); color: var(--muted); }
hr { border: 0; border-top: 1px solid var(--line); margin: 2rem 0; }
.page-toc { background: var(--surface); border: 1px solid var(--line); border-radius: 8px; padding: .7rem 1rem;
  margin: 0 0 1.4rem; font-size: .9rem; }
.page-toc summary { cursor: pointer; font-weight: 600; }
.page-toc ul { list-style: none; margin: .5rem 0 0; padding: 0; }
.page-toc li { margin: .15rem 0; }
.page-toc .toc-3 { padding-left: 1rem; }
.frontmatter { color: var(--muted); font-size: .86rem; }
.source-meta { color: var(--muted); font-size: .88rem; display: flex; align-items: center; gap: .6rem; flex-wrap: wrap; }
.badge { background: var(--nav); border: 1px solid var(--line); border-radius: 999px; padding: .05rem .55rem;
  font-size: .78rem; text-transform: uppercase; letter-spacing: .04em; }
.dir-list { list-style: none; padding: 0; margin: 1rem 0; }
.dir-list li { padding: .35rem .2rem; border-bottom: 1px solid var(--line); display: flex; gap: .8rem;
  justify-content: space-between; align-items: baseline; }
.meta { color: var(--muted); font-size: .85em; white-space: nowrap; }
.page-footer { margin-top: 3rem; padding-top: 1rem; border-top: 1px solid var(--line); color: var(--muted); font-size: .85rem; }
@media (max-width: 820px) {
  #nav-toggle { display: inline-block; }
  .layout { display: block; }
  #nav { display: none; position: fixed; inset: 51px 0 0 0; z-index: 15; max-height: none; border-right: 0; }
  body.nav-open #nav { display: block; }
  main { padding: 1rem 1.1rem 3rem; }
}
@media print {
  .top, #nav, .page-toc { display: none !important; }
  .layout { display: block; }
  main { max-width: none; padding: 0; }
  a { color: inherit; }
}
"""

SCRIPT = """
(function () {
  var filter = document.getElementById("nav-filter");
  if (filter) {
    filter.addEventListener("input", function () {
      var q = filter.value.trim().toLowerCase();
      document.querySelectorAll("#nav details").forEach(function (d) { if (q) { d.open = true; } });
      document.querySelectorAll("#nav li.nav-item").forEach(function (li) {
        li.hidden = !!q && li.textContent.toLowerCase().indexOf(q) < 0;
      });
    });
  }
  var toggle = document.getElementById("nav-toggle");
  if (toggle) {
    toggle.addEventListener("click", function () { document.body.classList.toggle("nav-open"); });
  }
})();
"""


def escape(text: str) -> str:
    return html.escape(text, quote=False)


def plain_inline(text: str) -> str:
    """Strip the little Markdown that appears in headings to get readable title text."""
    text = re.sub(r"!\[([^\]]*)\]\([^)]*\)", r"\1", text)
    text = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", text)
    text = CODE_SPAN_RE.sub(lambda match: match.group(2), text)
    text = re.sub(r"<[^>]+>", "", text)
    text = text.replace("**", "").replace("__", "").replace("*", "").replace("`", "")
    return html.unescape(text).strip()


def slugify(text: str) -> str:
    text = plain_inline(text).lower()
    text = re.sub(r"[^\w\- ]", "", text, flags=re.UNICODE)
    return text.replace(" ", "-") or "section"


def human_size(size: int) -> str:
    value = float(size)
    for unit in ("B", "KB", "MB", "GB"):
        if value < 1024 or unit == "GB":
            return f"{int(value)} {unit}" if unit == "B" else f"{value:.1f} {unit}"
        value /= 1024
    return f"{value:.1f} GB"


def is_text_file(path: Path) -> bool:
    """Best effort: a file whose first block decodes as UTF-8 with no NUL is shown as source."""
    try:
        with path.open("rb") as handle:
            chunk = handle.read(4096)
        if b"\x00" in chunk:
            return False
        chunk.decode("utf-8")
        return True
    except (OSError, UnicodeDecodeError):
        return False


class Markdown:
    """A small Markdown renderer for this repository's documentation."""

    def __init__(self, site: "Site", source: Path, page_rel: str):
        self.site = site
        self.source = source
        self.page_rel = page_rel
        self.slugs: dict[str, int] = {}
        self.inline_calls = 0
        self.headings: list[tuple[int, str, str]] = []
        self.title: str | None = None

    # ---------- inline ----------

    def inline(self, text: str, allow_links: bool = True) -> str:
        tokens: list[str] = []
        self.inline_calls += 1
        prefix = f"\x00{self.inline_calls}:"
        slot = re.compile(re.escape(prefix) + r"(\d+)\x00")

        def stash(value: str) -> str:
            tokens.append(value)
            return f"{prefix}{len(tokens) - 1}\x00"

        def code(match: re.Match) -> str:
            return stash("<code>" + escape(match.group(2).strip()) + "</code>")

        text = CODE_SPAN_RE.sub(code, text)

        if allow_links:
            def link(match: re.Match) -> str:
                bang, label, dest = match.group(1), match.group(2), match.group(3).strip()
                if not dest:
                    return match.group(0)
                if dest.startswith("<") and dest.endswith(">"):
                    dest = dest[1:-1]
                if bang:
                    href = self.site.rewrite_link(self.source, self.page_rel, dest)
                    alt = escape(plain_inline(label))
                    return stash(f'<img src="{html.escape(href, quote=True)}" alt="{alt}" loading="lazy">')
                href = self.site.rewrite_link(self.source, self.page_rel, dest)
                inner = self.inline(label, allow_links=False)
                title = ""
                if dest.startswith('"') and dest.endswith('"'):
                    title = f' title="{escape(dest[1:-1])}"'
                return stash(f'<a href="{html.escape(href, quote=True)}"{title}>{inner}</a>')

            text = LINK_RE.sub(link, text)

        def raw_tag(match: re.Match) -> str:
            return stash(match.group(0))

        text = RAW_TAG_RE.sub(raw_tag, text)
        text = escape(text)
        text = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", text, flags=re.S)
        text = re.sub(r"__(.+?)__", r"<strong>\1</strong>", text, flags=re.S)
        text = re.sub(r"(?<!\*)\*([^*\n]+)\*(?!\*)", r"<em>\1</em>", text)
        text = re.sub(r"(?<!\w)_([^_\n]+)_(?!\w)", r"<em>\1</em>", text)
        text = re.sub(r"~~(.+?)~~", r"<del>\1</del>", text)
        for _ in range(len(tokens) + 2):
            updated = slot.sub(lambda match: tokens[int(match.group(1))], text)
            if updated == text:
                break
            text = updated
        return text

    def raw_html(self, block: str) -> str:
        def fix_attrs(tag: re.Match) -> str:
            def fix_attr(match: re.Match) -> str:
                attr, quote, value = match.groups()
                new = self.site.rewrite_link(self.source, self.page_rel, value)
                return f"{attr}{quote}{html.escape(new, quote=True)}{quote}"
            return ATTR_RE.sub(fix_attr, tag.group(0))
        return RAW_TAG_RE.sub(fix_attrs, block)

    # ---------- lists ----------

    def render_list_block(self, lines: list[str]) -> str:
        def parse(position: int, base_indent: int) -> tuple[str, int]:
            first = LIST_RE.match(lines[position])
            assert first is not None
            ordered = first.group(2)[0].isdigit()
            items: list[list[str]] = []
            while position < len(lines):
                while position < len(lines) and not lines[position].strip():
                    position += 1
                if position >= len(lines):
                    break
                match = LIST_RE.match(lines[position])
                if not match:
                    break
                indent = len(match.group(1))
                if indent != base_indent or (match.group(2)[0].isdigit()) != ordered:
                    break
                content = [match.group(3)]
                position += 1
                while position < len(lines):
                    line = lines[position]
                    if not line.strip():
                        ahead = position + 1
                        while ahead < len(lines) and not lines[ahead].strip():
                            ahead += 1
                        if ahead < len(lines):
                            next_indent = len(lines[ahead]) - len(lines[ahead].lstrip())
                            next_match = LIST_RE.match(lines[ahead])
                            if next_indent > base_indent:
                                content.append("")
                                position += 1
                                continue
                            if next_match and len(next_match.group(1)) == base_indent:
                                break
                        break
                    indent_here = len(line) - len(line.lstrip())
                    if indent_here <= base_indent:
                        break
                    content.append(line)
                    position += 1
                items.append(content)
            parts: list[str] = []
            for content in items:
                rest = content[1:]
                nonblank = [line for line in rest if line.strip()]
                if nonblank:
                    least = min(len(line) - len(line.lstrip()) for line in nonblank)
                    rest = [line[least:] if line.strip() else "" for line in rest]
                body = self.blocks([content[0]] + rest)
                parts.append(f"<li>{body}</li>")
            tag = "ol" if ordered else "ul"
            return f"<{tag}>" + "".join(parts) + f"</{tag}>", position

        rendered, _ = parse(0, len(LIST_RE.match(lines[0]).group(1)))
        return rendered

    # ---------- tables ----------

    @staticmethod
    def split_row(line: str) -> list[str]:
        text = line.strip()
        if text.startswith("|"):
            text = text[1:]
        if text.endswith("|") and not text.endswith("\\|"):
            text = text[:-1]
        cells, current = [], []
        in_code = False
        index = 0
        while index < len(text):
            char = text[index]
            if char == "\\" and index + 1 < len(text) and text[index + 1] == "|":
                current.append("|")
                index += 2
                continue
            if char == "`":
                in_code = not in_code
            if char == "|" and not in_code:
                cells.append("".join(current).strip())
                current = []
            else:
                current.append(char)
            index += 1
        cells.append("".join(current).strip())
        return cells

    def table(self, header: list[str], aligns: list[str], rows: list[list[str]]) -> str:
        def cell(tag: str, value: str, align: str) -> str:
            style = f' style="text-align:{align}"' if align in {"left", "center", "right"} else ""
            return f"<{tag}{style}>{self.inline(value)}</{tag}>"
        out = ['<div class="table-wrap"><table><thead><tr>']
        out += [cell("th", value, aligns[index] if index < len(aligns) else "") for index, value in enumerate(header)]
        out.append("</tr></thead><tbody>")
        for row in rows:
            out.append("<tr>")
            out += [cell("td", row[index] if index < len(row) else "", aligns[index] if index < len(aligns) else "")
                    for index in range(len(header))]
            out.append("</tr>")
        out.append("</tbody></table></div>")
        return "".join(out)

    @staticmethod
    def aligns(separator: str) -> list[str]:
        found = []
        for cell in Markdown.split_row(separator):
            cell = cell.strip()
            if cell.startswith(":") and cell.endswith(":"):
                found.append("center")
            elif cell.endswith(":"):
                found.append("right")
            elif cell.startswith(":"):
                found.append("left")
            else:
                found.append("")
        return found

    # ---------- blocks ----------

    def blocks(self, lines: list[str]) -> str:
        out: list[str] = []
        index = 0
        total = len(lines)
        while index < total:
            line = lines[index]
            if not line.strip():
                index += 1
                continue
            if index == 0 and line.strip() == "---":
                end = next((at for at in range(1, min(total, 60)) if lines[at].strip() == "---"), None)
                if end is not None:
                    content = "\n".join(lines[1:end])
                    out.append(f'<pre class="frontmatter"><code>{escape(content)}</code></pre>')
                    index = end + 1
                    continue
            fence = FENCE_RE.match(line)
            if fence:
                marker, language = fence.group(1), fence.group(2)
                index += 1
                code: list[str] = []
                while index < total and not re.match(r"^\s{0,3}" + re.escape(marker[0]) + "{" + str(len(marker)) + r",}\s*$", lines[index]):
                    code.append(lines[index])
                    index += 1
                if index < total:
                    index += 1
                klass = f' class="language-{html.escape(language)}"' if language else ""
                out.append(f"<pre><code{klass}>{escape(chr(10).join(code))}</code></pre>")
                continue
            if RAW_HTML_START_RE.match(line) and not line.lstrip().startswith(("<http", "<mailto:")):
                raw: list[str] = []
                while index < total and lines[index].strip():
                    raw.append(lines[index])
                    index += 1
                out.append(self.raw_html("\n".join(raw)))
                continue
            heading = HEADING_RE.match(line)
            if heading:
                level = len(heading.group(1))
                raw_text = heading.group(2).strip()
                inline_html = self.inline(raw_text)
                base = slugify(raw_text)
                seen = self.slugs.get(base, 0)
                self.slugs[base] = seen + 1
                slug = base if seen == 0 else f"{base}-{seen}"
                if level == 1 and self.title is None:
                    self.title = plain_inline(raw_text)
                if level in (2, 3):
                    self.headings.append((level, slug, plain_inline(raw_text)))
                out.append(f'<h{level} id="{slug}">{inline_html}'
                           f'<a class="anchor" href="#{slug}" aria-label="Link to this section">#</a></h{level}>')
                index += 1
                continue
            if HR_RE.match(line):
                out.append("<hr>")
                index += 1
                continue
            if line.lstrip().startswith("|") and index + 1 < total and TABLE_SEP_RE.match(lines[index + 1]):
                header = self.split_row(line)
                aligns = self.aligns(lines[index + 1])
                index += 2
                rows = []
                while index < total and lines[index].strip() and lines[index].lstrip().startswith("|"):
                    rows.append(self.split_row(lines[index]))
                    index += 1
                out.append(self.table(header, aligns, rows))
                continue
            if re.match(r"^\s{0,3}>", line):
                quoted: list[str] = []
                while index < total and (re.match(r"^\s{0,3}>", lines[index]) or
                                          (quoted and lines[index].strip() and not HR_RE.match(lines[index]))):
                    quoted.append(re.sub(r"^\s{0,3}>\s?", "", lines[index]))
                    index += 1
                out.append("<blockquote>" + self.blocks(quoted) + "</blockquote>")
                continue
            list_match = LIST_RE.match(line)
            if list_match:
                base_indent = len(list_match.group(1))
                end = index
                while end < total:
                    current = lines[end]
                    if not current.strip():
                        end += 1
                        continue
                    indent = len(current) - len(current.lstrip())
                    if indent <= base_indent and not LIST_RE.match(current):
                        break
                    end += 1
                while end > index and not lines[end - 1].strip():
                    end -= 1
                out.append(self.render_list_block(lines[index:end]))
                index = end
                continue
            paragraph: list[str] = []
            while index < total and lines[index].strip():
                candidate = lines[index]
                if paragraph and (FENCE_RE.match(candidate) or HEADING_RE.match(candidate) or
                                  HR_RE.match(candidate) or LIST_RE.match(candidate) or
                                  candidate.lstrip().startswith("|") or
                                  RAW_HTML_START_RE.match(candidate)):
                    break
                paragraph.append(candidate.strip())
                index += 1
            out.append("<p>" + self.inline("\n".join(paragraph)) + "</p>")
        return "\n".join(out)

    def render(self) -> dict:
        text = self.source.read_text(encoding="utf-8")
        body = self.blocks(text.splitlines())
        title = self.title or self.source.stem.replace("-", " ").replace("_", " ").title()
        return {"body": body, "title": title, "headings": self.headings}


class Site:
    def __init__(self, root: Path, out: Path, documents: list[Path] | None = None):
        self.root = root.resolve()
        self.out = out
        self.pages: dict[str, dict] = {}
        self.assets: dict[str, Path] = {}
        self.queue: deque[str] = deque()
        self.documents = documents

    # ---------- registration ----------

    def rel(self, path: Path) -> str:
        return path.resolve().relative_to(self.root).as_posix()

    def md_output(self, path: Path) -> str:
        rel = self.rel(path)
        if rel == "README.md":
            return "index.html"
        if rel.endswith("/README.md"):
            return rel[: -len("README.md")] + "index.html"
        if rel.endswith(".md"):
            return rel[:-3] + ".html"
        raise ValueError(f"not a Markdown page: {rel}")

    def add_page(self, out_rel: str, kind: str, source: Path) -> str:
        existing = self.pages.get(out_rel)
        if existing is not None:
            if existing["kind"] == kind and existing["source"] == source:
                return out_rel
            if existing["kind"] == "dir" and kind == "md":
                self.pages[out_rel] = {"kind": kind, "source": source}
                self.queue.append(out_rel)
                return out_rel
        self.pages[out_rel] = {"kind": kind, "source": source}
        self.queue.append(out_rel)
        return out_rel

    def register_md(self, path: Path) -> str:
        return self.add_page(self.md_output(path), "md", path)

    def register_source(self, path: Path) -> str:
        return self.add_page(self.rel(path) + ".html", "source", path)

    def register_binary(self, path: Path) -> str:
        return self.add_page(self.rel(path) + ".html", "binary", path)

    def register_asset(self, path: Path) -> str:
        out_rel = self.rel(path)
        if out_rel not in self.pages:
            self.assets[out_rel] = path
        return out_rel

    def register_dir(self, path: Path) -> str:
        readme = path / "README.md"
        if readme.is_file():
            return self.register_md(readme)
        rel_dir = "" if path == self.root else self.rel(path)
        out_rel = (rel_dir + "/index.html").lstrip("/")
        index = path / "index.html"
        if index.is_file():
            self.register_asset(index)
            return out_rel
        return self.add_page(out_rel, "dir", path)

    # ---------- links ----------

    def rewrite_link(self, source: Path, page_rel: str, destination: str) -> str:
        destination = destination.strip()
        if not destination:
            return destination
        parsed = urllib.parse.urlsplit(destination)
        if parsed.scheme == "file":
            target = Path(urllib.parse.unquote(parsed.path)).resolve()
            try:
                target.relative_to(self.root)
            except ValueError:
                return destination
        elif parsed.scheme or destination.startswith("//"):
            return destination
        else:
            path = urllib.parse.unquote(parsed.path)
            if not path:
                return ("#" + parsed.fragment) if parsed.fragment else destination
            target = (source.parent / path).resolve()
            try:
                target.relative_to(self.root)
            except ValueError:
                return destination
        if not target.exists():
            return destination
        if target.is_dir():
            out_rel = self.register_dir(target)
        elif target.suffix.lower() == ".md":
            out_rel = self.register_md(target)
        elif target.suffix.lower() in ASSET_SUFFIXES:
            out_rel = self.register_asset(target)
        elif is_text_file(target):
            out_rel = self.register_source(target)
        else:
            out_rel = self.register_binary(target)
        base = posixpath.dirname(page_rel)
        href = posixpath.relpath(out_rel, base) if base else out_rel
        if parsed.query:
            href += "?" + parsed.query
        if parsed.fragment:
            href += "#" + parsed.fragment
        return urllib.parse.quote(href, safe="/#?=&;%:@+~-._")

    # ---------- page rendering ----------

    def process_queue(self) -> None:
        while self.queue:
            out_rel = self.queue.popleft()
            page = self.pages[out_rel]
            kind, source = page["kind"], page["source"]
            if kind == "md":
                rendered = Markdown(self, source, out_rel).render()
                page.update(rendered)
            elif kind == "source":
                text = source.read_text(encoding="utf-8", errors="replace")
                page["title"] = self.rel(source)
                page["body"] = (
                    f'<p class="source-meta"><span class="badge">source</span> '
                    f'<code>{escape(self.rel(source))}</code><span class="meta">{human_size(source.stat().st_size)}</span></p>'
                    f'<h1>{escape(self.rel(source))}</h1><pre><code>{escape(text)}</code></pre>'
                )
                page["headings"] = []
            elif kind == "binary":
                page["title"] = self.rel(source)
                page["body"] = (
                    f'<p class="source-meta"><span class="badge">binary</span> '
                    f'<code>{escape(self.rel(source))}</code><span class="meta">{human_size(source.stat().st_size)}</span></p>'
                    f'<h1>{escape(self.rel(source))}</h1>'
                    '<p>This file is binary and is not previewed in the documentation website.</p>'
                )
                page["headings"] = []
            elif kind == "dir":
                page["title"] = (self.rel(source) if source != self.root else "") + "/"
                page["body"], page["headings"] = self.render_dir(out_rel, source)
            elif kind == "copy":
                page["title"] = self.rel(source)

    def render_dir(self, out_rel: str, directory: Path) -> tuple[str, list]:
        base = posixpath.dirname(out_rel)
        rows = []
        children = sorted(directory.iterdir(), key=lambda entry: (not entry.is_dir(), entry.name.lower()))
        for child in children:
            if child.name.startswith(".") or child.name in SKIP_DIRS or child.name == "__pycache__":
                continue
            if child.is_dir():
                try:
                    child_out = self.register_dir(child)
                except ValueError:
                    continue
                label = child.name + "/"
                meta = ""
            else:
                suffix = child.suffix.lower()
                try:
                    if suffix == ".md":
                        child_out = self.register_md(child)
                    elif suffix in ASSET_SUFFIXES:
                        child_out = self.register_asset(child)
                    elif is_text_file(child):
                        child_out = self.register_source(child)
                    else:
                        child_out = self.register_binary(child)
                except ValueError:
                    continue
                label = child.name
                meta = human_size(child.stat().st_size)
            if child_out == out_rel:
                continue
            href = posixpath.relpath(child_out, base) if base else child_out
            href = urllib.parse.quote(href, safe="/#?=&;%:@+~-._")
            rows.append(f'<li><a href="{href}">{escape(label)}</a><span class="meta">{escape(meta)}</span></li>')
        rel_dir = self.rel(directory) if directory != self.root else ""
        parent = ""
        if directory != self.root:
            parent_dir = directory.parent
            if (parent_dir / "README.md").is_file():
                parent_out = self.md_output(parent_dir / "README.md")
            elif parent_dir == self.root:
                parent_out = "index.html"
            else:
                parent_out = self.rel(parent_dir) + "/index.html"
            if parent_out in self.pages or parent_out in self.assets:
                parent_href = posixpath.relpath(parent_out, base) if base else parent_out
                parent = f'<p><a href="{urllib.parse.quote(parent_href, safe="/#?=&;%:@+~-._")}">← Parent folder</a></p>'
        title = (rel_dir + "/") if rel_dir else "Repository"
        body = (
            f'<p class="source-meta"><span class="badge">directory</span> <code>{escape(title)}</code></p>'
            f'<h1>{escape(title)}</h1>{parent}<ul class="dir-list">{"".join(rows)}</ul>'
        )
        return body, []

    # ---------- navigation ----------

    def nav_tree(self) -> dict:
        root: dict = {"dirs": {}, "files": []}
        for out_rel, page in self.pages.items():
            if page["kind"] != "md":
                continue
            rel = self.rel(page["source"])
            parts = rel.split("/")
            node = root
            for part in parts[:-1]:
                node = node["dirs"].setdefault(part, {"dirs": {}, "files": []})
            node["files"].append({"name": parts[-1], "out": out_rel, "title": page.get("title") or parts[-1]})
        return root

    def render_nav(self, current: str) -> str:
        tree = self.nav_tree()
        base = posixpath.dirname(current)

        def href(out_rel: str) -> str:
            link = posixpath.relpath(out_rel, base) if base else out_rel
            return urllib.parse.quote(link, safe="/#?=&;%:@+~-._")

        def files_html(files: list[dict]) -> str:
            ordered = sorted(files, key=lambda item: (item["name"] != "README.md", item["name"].lower()))
            items = []
            for item in ordered:
                active = ' aria-current="page"' if item["out"] == current else ""
                items.append(f'<li class="nav-item"><a href="{href(item["out"])}"{active} '
                             f'title="{html.escape(item["title"])}">{escape(item["title"])}</a></li>')
            return "<ul>" + "".join(items) + "</ul>" if items else ""

        def dir_html(name: str, node: dict, prefix: str, depth: int) -> str:
            full = f"{prefix}/{name}" if prefix else name
            active_here = current == full + "/index.html"
            contains_current = current.startswith(full + "/")
            open_attr = " open" if (depth == 0 and name in {"docs", "reference"}) or active_here or contains_current else ""
            inside = files_html(node["files"])
            for subname in sorted(node["dirs"], key=lambda word: word.lower()):
                inside += dir_html(subname, node["dirs"][subname], full, depth + 1)
            return f"<li><details{open_attr}><summary>{escape(name)}/</summary>{inside}</details></li>"

        pieces = ["<ul class='nav-tree'>"]
        root_files = sorted(tree["files"], key=lambda item: (
            0 if item["name"] == "README.md" else 1 if item["name"] == "CONTRIBUTING.md" else 2,
            item["name"].lower()))
        for item in root_files:
            active = ' aria-current="page"' if item["out"] == current else ""
            pieces.append(f'<li class="nav-item"><a href="{href(item["out"])}"{active} '
                          f'title="{html.escape(item["title"])}">{escape(item["title"])}</a></li>')
        preferred = ["docs", "reference", "components", "tools"]
        names = [name for name in preferred if name in tree["dirs"]] + sorted(
            name for name in tree["dirs"] if name not in preferred)
        for name in names:
            pieces.append(dir_html(name, tree["dirs"][name], "", 0))
        pieces.append("</ul>")
        return "".join(pieces)

    def shell(self, out_rel: str, page: dict) -> str:
        base = posixpath.dirname(out_rel)
        home = posixpath.relpath("index.html", base) if base else "index.html"
        title = page.get("title") or out_rel
        body = page.get("body", "")
        toc = ""
        headings = [heading for heading in page.get("headings", []) if heading[0] in (2, 3)]
        if len(headings) >= 3:
            entries = "".join(
                f'<li class="toc-{level}"><a href="#{slug}">{escape(text)}</a></li>'
                for level, slug, text in headings[:40])
            toc = f'<details class="page-toc"><summary>On this page</summary><ul>{entries}</ul></details>'
        origin = self.rel(page["source"]) if page.get("kind") in {"md", "source", "binary", "dir"} else out_rel
        footer = (f'<footer class="page-footer">Teacher Kit documentation · generated from '
                  f'<code>{escape(origin)}</code></footer>')
        return (
            "<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n"
            "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n"
            f"<title>{escape(title)} · Teacher Kit documentation</title>\n<style>{STYLE}</style>\n</head>\n<body>\n"
            f"<header class=\"top\"><a class=\"brand\" href=\"{html.escape(home)}\">Teacher Kit documentation</a>"
            "<button id=\"nav-toggle\" type=\"button\">Contents</button>"
            "<input id=\"nav-filter\" type=\"search\" placeholder=\"Filter pages…\" aria-label=\"Filter pages\"></header>\n"
            f"<div class=\"layout\"><nav id=\"nav\" aria-label=\"Documentation\">{self.render_nav(out_rel)}</nav>"
            f"<main><article>{toc}{body}</article>{footer}</main></div>\n<script>{SCRIPT}</script>\n</body>\n</html>\n"
        )

    # ---------- build ----------

    def build(self) -> int:
        if self.documents is None:
            docs = []
            for path in self.root.rglob("*.md"):
                if any(part in SKIP_DIRS for part in path.relative_to(self.root).parts):
                    continue
                docs.append(path)
        else:
            docs = list(self.documents)
        for path in sorted(docs):
            self.register_md(path)
        self.process_queue()
        self.out.mkdir(parents=True, exist_ok=True)
        for out_rel, page in self.pages.items():
            if page["kind"] == "copy":
                continue
            destination = self.out / out_rel
            destination.parent.mkdir(parents=True, exist_ok=True)
            destination.write_text(self.shell(out_rel, page), encoding="utf-8")
        for out_rel, source in self.assets.items():
            destination = self.out / out_rel
            destination.parent.mkdir(parents=True, exist_ok=True)
            if source.resolve() != destination.resolve():
                shutil.copyfile(source, destination)
        return len(self.pages) + len(self.assets)


def build(out: Path, root: Path = ROOT, documents: list[Path] | None = None) -> int:
    """Write the documentation website into out. Return how many files it wrote."""
    return Site(root, Path(out), documents).build()


def serve(directory: Path, port: int) -> None:
    handler = functools.partial(SimpleHTTPRequestHandler, directory=str(directory))
    with ThreadingHTTPServer(("127.0.0.1", port), handler) as server:
        print(f"Serving {directory} at http://127.0.0.1:{port}/ (Ctrl-C to stop)")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print()


def main(arguments: list[str]) -> int:
    parser = argparse.ArgumentParser(description="Build the documentation as a static website.")
    parser.add_argument("--out", default="_docs", help="folder to write the site into (default: _docs)")
    parser.add_argument("--serve", action="store_true", help="serve the built site after building")
    parser.add_argument("--port", type=int, default=8765, help="port for --serve (default: 8765)")
    options = parser.parse_args(arguments)
    out = Path(options.out)
    if not out.is_absolute():
        out = Path.cwd() / out
    count = build(out)
    print(f"Documentation written to {out}: {count} files.")
    if options.serve:
        serve(out, options.port)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
