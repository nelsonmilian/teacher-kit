"""Build the animation menu: a page of pictures of everything the animation guide offers a lesson.

    python3 tools/build_menu.py

The options are the rows of the tables under "Pictures and motions to choose from" in reference/animation-guide.md.
A row's first cell is its name on the page, and the first sentence of its second cell is what the page says it suits.
This plays every option in the kit's own player, in Chrome, takes a picture of each picture and a short clip of each
motion, and writes them with a README to docs/animation-menu/.

It needs the pinned Chrome (python3 tools/get_chrome.py), Node 22 or newer, ffmpeg for the clips, and the internet,
because the player loads manim-web from jsdelivr. The browser tests play the same lesson without the recording, so
every line of the guide is known to run.
"""
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GUIDE = ROOT / "reference" / "animation-guide.md"
OUT = ROOT / "docs" / "animation-menu"

# The things the guide says its lines are written about. The lesson makes them fresh for every option.
NAMES = ["shape", "other", "group", "eq", "words", "dot", "path", "arrow", "lineA", "lineB", "axes", "number", "solid"]
# What a line brings onto the stage itself is not there beforehand; everything else it names is.
ARRIVES = (r"(?:(?:Create|GrowFromEdge|GrowFromCenter|GrowArrow|DrawBorderThenFill|ShowIncreasingSubsets|AddTextLetterByLetter|k\.show)\("
           r"|ReplacementTransform\(\w+, |LaggedStartMap\(M\.\w+, )(\w+)")
# What a picture is made out of becomes part of it, so it is not on the stage as well.
MADE_OF = r"(?:(?:Union|Difference|Intersection)\((\w+), (\w+)|content: (\w+)|M\.sketch\((\w+))"


def options(text=None):
    """Every row of the guide's tables: its section, name, what it suits, its code, and how the lesson stages it."""
    text = GUIDE.read_text(encoding="utf-8") if text is None else text
    menu = text.split("## Pictures and motions to choose from", 1)[1].split("### Leave these out", 1)[0]
    found, kind = [], ""
    for section in menu.split("\n### ")[1:]:
        title, body = section.split("\n", 1)
        for line in body.splitlines():
            cells = [cell.strip() for cell in line.strip("|").split(" | ")]
            if not line.startswith("| ") or cells[0] == "---":
                continue
            if cells[0] in ("Picture", "Motion"):
                kind = cells[0]
                continue
            codes = re.findall(r"`([^`]+)`", cells[-1])
            joined = " ".join(codes)
            # A name followed by a colon is an option's key, as in { path: ... }, not the thing itself.
            used = [name for name in NAMES if re.search(rf"\b{name}\b(?!\s*:)", joined)]
            apart = set(re.findall(ARRIVES, joined)) if kind == "Motion" else {name for group in re.findall(MADE_OF, joined) for name in group}
            slug = re.sub(r"[^a-z0-9]+", "-", cells[0].lower()).strip("-")
            found.append({
                "section": title.strip(), "name": cells[0], "kind": kind, "codes": codes,
                # The first sentence says what it is good for. The rest tells the assistant how to use it.
                "suits": re.split(r"(?<=\.)\s+", cells[1])[0],
                "file": slug + (".png" if kind == "Picture" else ".gif"),
                "on_stage": [name for name in used if name not in apart],
                # Several pictures made at the same spot are set side by side, unless each sits on something or has a place.
                "spread": kind == "Picture" and len(codes) > 1 and "k.decorate(" not in joined and "center:" not in joined,
                "own_view": "k.zoom(" in joined,
            })
    return found


HEAD = """// Made by tools/build_menu.py from the tables in reference/animation-guide.md: every option, played as it is written.
export default async function lesson(k, M) {
  const { colors } = k;
  const RECORD = __RECORD__;
  const things = async () => {
    const shape = new M.Rectangle({ width: 2.4, height: 1.4, color: colors.ink });
    shape.setFill(colors.accent, 1);
    shape.moveTo([-3.5, 0.4, 0]);
    const other = new M.Circle({ radius: 0.9, color: colors.ink });
    other.setFill(colors.accent2, 1);
    other.moveTo([-2.6, 0.9, 0]);
    const group = new M.VGroup();
    for (let i = 0; i < 6; i++) {
      const square = new M.Square({ sideLength: 0.6, color: colors.ink });
      square.setFill(colors.accent, 1);
      group.add(square);
    }
    group.arrange(M.RIGHT, 0.2).moveTo([0, 2.6, 0]);
    const eq = (await k.tex("12 \\\\div 4 = 3", { size: 1.5 })).moveTo([0, -2.6, 0]);
    const words = (await k.label("12 eggs")).moveTo([-2.2, -0.9, 0]);
    const path = new M.Arc({ radius: 2, startAngle: 0, angle: Math.PI, center: [0, -1.4, 0], color: colors.muted });
    const dot = new M.Dot({ point: [2, -1.4, 0], color: colors.accent2, radius: 0.16 });
    const arrow = new M.Arrow({ start: [-6, -3.3, 0], end: [-3, -3.3, 0], color: colors.accent });
    const lineA = new M.Line({ start: [3.5, -3.4, 0], end: [6.5, -3.4, 0], color: colors.ink });
    const lineB = new M.Line({ start: [3.5, -3.4, 0], end: [3.5, -1.4, 0], color: colors.ink });
    const axes = new M.Axes({ xRange: [0, 6, 1], yRange: [0, 8, 2], xLength: 7, yLength: 4.5, color: colors.ink }).addCoordinates();
    const number = new M.DecimalNumber({ value: 0, numDecimalPlaces: 0, fontSize: 72, color: colors.ink, fontFamily: "Lexend" });
    number.moveTo([-1, 0.4, 0]);
    const solid = new M.Cube({ sideLength: 1.6, center: [-3, 0, 0], color: colors.accent }).rotate(0.45, [1, 0, 0]).rotate(-0.6, [0, 1, 0]);
    return { shape, other, group, eq, words, dot, path, arrow, lineA, lineB, axes, number, solid };
  };
  const camera = k.scene.camera, WHOLE = camera.frameWidth;
  // Moving the view draws nothing by itself, so the stage is drawn again once it has moved.
  const view = (width, x, y) => { camera.frame.scale(width / camera.frameWidth); camera.frame.moveTo([x, y, 0]); k.scene.render(); };
  // An empty stage seen whole, with the things this option starts with.
  const set = async (option) => {
    [...k.scene.mobjects].forEach((m) => k.remove(m));
    view(WHOLE, 0, 0);
    const made = await things();
    // The two shapes overlap, for the pictures made out of both. A motion that needs both needs them apart.
    if (option.onStage.includes("shape") && option.onStage.includes("other")) { made.other.moveTo([0.6, 0.4, 0]); }
    option.onStage.forEach((thing) => k.add(made[thing]));
    return made;
  };
  // Put the pictures an option made on the stage: side by side if they were all made at the same spot.
  const show = (pictures, option) => {
    const on = new Set(k.scene.mobjects), fresh = (pictures || []).filter((m) => !on.has(m));
    if (option.spread) {
      const widths = fresh.map((m) => { const b = m.getBounds(); return b.max.x - b.min.x; });
      let x = -(widths.reduce((sum, width) => sum + width, 0) + 0.6 * (fresh.length - 1)) / 2;
      fresh.forEach((m, i) => { m.moveTo([x + widths[i] / 2, 0, 0]); x += widths[i] + 0.6; });
    }
    fresh.forEach((m) => k.add(m));
  };

  /* ---------- recording, for the menu page ---------- */
  // The box round one thing. A number that can count has no outline to measure, only a middle and a size.
  const boxOf = (m) => {
    try { const b = m.getBounds(); return [b.min.x, b.min.y, b.max.x, b.max.y]; } catch (e) { /* measured below */ }
    try {
      const c = m.getCenter(), w = m.getWidth() / 2, h = m.getHeight() / 2;
      return [c[0] - w, c[1] - h, c[0] + w, c[1] + h];
    } catch (e) { return null; }
  };
  // The box round everything on the stage, and a view that holds a box with room to spare.
  const room = () => {
    let box = null;
    k.scene.mobjects.forEach((m) => {
      const b = boxOf(m);
      if (b && b.every(isFinite)) { box = join(box, b); }
    });
    return box;
  };
  const join = (a, b) => (!a ? b : !b ? a : [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);
  // Several pictures side by side can be wider than the stage, so the view may take in more than the stage.
  const fit = (box) => {
    if (!box) { k.scene.render(); return; }
    const width = Math.min(1.5 * WHOLE, Math.max(5, (box[2] - box[0]) * 1.25, (box[3] - box[1]) * 1.25 * 16 / 9));
    view(width, (box[0] + box[2]) / 2, (box[1] + box[3]) / 2);
  };
  // Hand the recorder a job and wait until it has done it. The page's build plays the lesson through once with no page
  // and no recorder, to read what it shows: there it asks nothing.
  const onPage = typeof document !== "undefined";
  let asked = 0;
  const ask = async (want) => {
    if (!onPage) { return; }
    asked += 1;
    window.kitMenuWant = Object.assign({ id: asked }, want);
    while (window.kitMenuDone !== asked) { await new Promise((ok) => setTimeout(ok, 20)); }
  };
  // Play at once, to learn where a motion ends up before it is filmed.
  const play = k.play;
  const atOnce = (on) => {
    k.play = !on ? play : (...moves) => {
      moves.forEach((move) => { try { move.duration = 0.001; } catch (e) { /* its length is fixed */ } });
      return play(...moves);
    };
  };
  let scenery = false;
  const record = async (option, body) => {
    if (option.ownView) {
      // The option moves the view itself: it needs something to look at, and carries on from the option before.
      if (!scenery) {
        const made = await set(option);
        k.add(new M.NumberLine({ xRange: [-7, 7, 1], length: 14, color: colors.ink, includeNumbers: true }).moveTo([0, -1, 0]), made.group.moveTo([0, 1.6, 0]));
        scenery = true;
      }
      await ask({ file: option.file, begin: true });
      await body({});
      await ask({ file: option.file, end: true });
      return;
    }
    scenery = false;
    let made = await set(option);
    if (option.picture) {
      show(await body(made), option);
      fit(room());
      await ask({ file: option.file, still: true });
      return;
    }
    const before = room();
    atOnce(true);
    await body(made);
    atOnce(false);
    const box = join(before, room());
    made = await set(option);
    fit(box);
    await ask({ file: option.file, begin: true });
    await body(made);
    await ask({ file: option.file, end: true });
  };

  let played = 0;
  const row = async (option, body) => {
    played += 1;
    // If a line throws, the lesson stops and the page still says which option it was on.
    if (onPage) { document.documentElement.dataset.kitMenuRow = played + ". " + option.name; }
    if (RECORD) { return record(option, body); }
    show(await body(await set(option)), option);
  };
"""


def lesson(found, record=False):
    """One lesson that plays every option's code as the guide writes it. With record, it works with tools/menu_shots.mjs."""
    out, section = [HEAD.replace("__RECORD__", "true" if record else "false")], None
    for option in found:
        if section not in (None, option["section"]):
            out.append(f"  await k.say({json.dumps(section)});\n")
        section = option["section"]
        about = {"name": option["name"], "file": option["file"], "picture": option["kind"] == "Picture",
                 "onStage": option["on_stage"], "spread": option["spread"], "ownView": option["own_view"]}
        lines = [f"return [{', '.join(option['codes'])}];"] if option["kind"] == "Picture" else option["codes"]
        out.append(f"  await row({json.dumps(about)}, async ({{ {', '.join(NAMES)} }}) => {{\n"
                   + "".join(f"    {line}\n" for line in lines) + "  });\n")
    out.append(f"  await k.say({json.dumps(section)});\n")
    if record:
        out.append("  if (onPage) { window.kitMenuWant = { id: asked + 1, finished: true }; }\n")
    return "".join(out) + "}\n"


INTRO = """# What an animated lesson can show

Every picture and motion on this page is one that Teacher Kit can put in an animated math lesson. Ask for any of them
by name when you ask for a lesson: “Use a number line, and have a pen draw the hop.” If you don’t choose, the
assistant picks what suits the idea.

The pictures use plain shapes so you can see the motion. In a lesson they carry your numbers, your words and your
theme’s colours.

This page is made from the [animation guide](../../reference/animation-guide.md), which the assistant reads when
it writes a lesson. To change it, edit the guide and run `python3 tools/build_menu.py`.
"""


def page(found):
    """The menu page: each option's picture, its name and what it suits, three to a row under the guide's headings."""
    out, sections = [INTRO], []
    for option in found:
        if option["section"] not in sections:
            sections.append(option["section"])
    for section in sections:
        cells = [f'<td width="33%" valign="top"><img src="{option["file"]}" alt="{option["name"]}" width="270"><br>'
                 f'<b>{option["name"]}</b><br>{option["suits"]}</td>'
                 for option in found if option["section"] == section]
        rows = ["<tr>\n" + "\n".join(cells[i:i + 3]) + "\n</tr>" for i in range(0, len(cells), 3)]
        out.append(f"\n## {section}\n\n<table>\n" + "\n".join(rows) + "\n</table>\n")
    return "".join(out)


def clip(frames, folder, to):
    """A GIF from the frames of one motion, each shown for as long as it was on the stage."""
    shown = [max(0.03, (after["at"] - frame["at"]) / 1000) for frame, after in zip(frames, frames[1:])] + [1.6]
    shown[0] += 0.4
    listing = "".join(f"file '{frame['file']}'\nduration {seconds:.3f}\n" for frame, seconds in zip(frames, shown))
    # ffmpeg honours the last duration only when the last file is named once more.
    (folder / "frames.txt").write_text(listing + f"file '{frames[-1]['file']}'\n", encoding="utf-8")
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", "frames.txt", "-filter_complex",
                    "[0:v]split[a][b];[a]palettegen=max_colors=64:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle",
                    "-fps_mode", "vfr", "-loop", "0", str(to)], cwd=folder, check=True)


def main():
    sys.path.insert(0, str(ROOT / "src"))
    sys.path.insert(0, str(ROOT / "tools"))
    import build_page
    import get_chrome
    chrome = get_chrome.find()
    if chrome is None:
        sys.exit(get_chrome.MISSING)
    for tool in ("node", "ffmpeg"):
        if not shutil.which(tool):
            sys.exit(f"The menu's pictures are recorded with {tool}, which is not installed here.")
    found = options()
    with tempfile.TemporaryDirectory() as work:
        work = Path(work)
        pack = (ROOT / "reference" / "pack-format.md").read_text(encoding="utf-8").split("```toml\n", 1)[1].split("```", 1)[0]
        (work / "pack.toml").write_text(pack, encoding="utf-8")
        (work / "lesson.js").write_text(lesson(found, record=True), encoding="utf-8")
        (work / "page.html").write_text(build_page.build(work / "pack.toml", work / "lesson.js"), encoding="utf-8")
        subprocess.run(["node", str(ROOT / "tools" / "menu_shots.mjs"), str(work / "page.html"), str(work), str(chrome)], check=True)
        clips = json.loads((work / "clips.json").read_text(encoding="utf-8"))
        OUT.mkdir(parents=True, exist_ok=True)
        for old in list(OUT.glob("*.png")) + list(OUT.glob("*.gif")):
            old.unlink()
        for option in found:
            if option["kind"] == "Picture":
                shutil.copy(work / option["file"], OUT / option["file"])
            else:
                clip(clips[option["file"]], work, OUT / option["file"])
    (OUT / "README.md").write_text(page(found), encoding="utf-8")
    print(f"{len(found)} options in {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
