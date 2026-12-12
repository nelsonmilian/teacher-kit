"""Export any Teacher Kit pack (pack.toml) to print-ready worksheet.pdf and answer-key.pdf using Chrome.

    python3 tools/render_worksheet_pdf.py aquarium-surface-and-volume
    python3 tools/render_worksheet_pdf.py path/to/pack.toml --out-dir out/

Validates every answer first, builds the self-contained page with clickable Florida B.E.S.T.
standard links, opens it in headless Chrome until MathJax typesetting and answer checks finish,
and prints the Worksheet and Answer Key tabs to PDF.
"""
import argparse
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SAMPLES = ROOT / "samples"


def resolve_pack_inputs(target, out_dir_arg):
    """Resolve a sample folder name, directory, or explicit pack.toml into (pack_path, out_dir)."""
    candidate = Path(target)
    if candidate.is_dir():
        pack_path = candidate / "pack.toml"
        out_dir = Path(out_dir_arg) if out_dir_arg else candidate
    elif (SAMPLES / target / "pack.toml").exists():
        sample = SAMPLES / target
        pack_path = sample / "pack.toml"
        out_dir = Path(out_dir_arg) if out_dir_arg else sample
    else:
        pack_path = candidate
        out_dir = Path(out_dir_arg) if out_dir_arg else pack_path.parent
    if not pack_path.exists():
        raise FileNotFoundError(f"No pack.toml found at {pack_path}")
    return pack_path.resolve(), out_dir.resolve()


def parse_args(argv):
    parser = argparse.ArgumentParser(description="Export a Teacher Kit pack.toml to print-ready worksheet and answer-key PDFs.")
    parser.add_argument("target", help="Sample name under samples/, sample folder, or path to pack.toml")
    parser.add_argument("--out-dir", help="Output folder for PDFs (defaults to the pack's folder)")
    parser.add_argument("--lang", help="Language tab to print (e.g. en, es, or both)")
    parser.add_argument("--worksheet-only", action="store_true", help="Only export worksheet.pdf")
    parser.add_argument("--key-only", action="store_true", help="Only export answer-key.pdf")
    return parser.parse_args(argv)


def render_worksheet_pdfs(pack_path, out_dir, lang=None, worksheet=True, key=True):
    """Validate, build, and print pack_path to worksheet.pdf and/or answer-key.pdf via Chrome."""
    sys.path.insert(0, str(ROOT / "src"))
    sys.path.insert(0, str(ROOT / "tools"))
    import build_page
    import get_chrome

    if not worksheet and not key:
        raise ValueError("Nothing to render: pass worksheet=True and/or key=True.")

    chrome = get_chrome.find()
    if chrome is None:
        raise RuntimeError(get_chrome.MISSING)
    if not shutil.which("node"):
        raise RuntimeError("Rendering worksheet PDFs requires node, which is not installed here.")

    subprocess.run(["node", str(ROOT / "src" / "check_answers.mjs"), str(pack_path)], check=True)

    prints = []
    if worksheet:
        prints.append({"hash": "worksheet", "file": "worksheet.pdf"})
    if key:
        prints.append({"hash": "key", "file": "answer-key.pdf"})

    written = []
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        work = Path(tmp)
        html_path = work / "page.html"
        html_path.write_text(build_page.build(pack_path, lang=lang), encoding="utf-8")
        job_path = work / "job.json"
        job_path.write_text(
            json.dumps({
                "page": str(html_path),
                "folder": str(work),
                "stills": [],
                "prints": prints,
                "lesson": None,
            }),
            encoding="utf-8",
        )
        done = subprocess.run(
            ["node", str(ROOT / "tools" / "sample_shots.mjs"), str(job_path), str(chrome)],
            capture_output=True,
            text=True,
        )
        if done.returncode != 0:
            raise RuntimeError((done.stderr or done.stdout or "Worksheet PDF render failed.").strip())
        out_dir.mkdir(parents=True, exist_ok=True)
        for item in prints:
            built = work / item["file"]
            if not built.exists() or built.stat().st_size == 0:
                raise RuntimeError(f"Chrome did not write {item['file']}.")
            dest = out_dir / item["file"]
            shutil.copyfile(built, dest)
            written.append(dest)
    return written


def main(argv=None):
    args = parse_args(sys.argv[1:] if argv is None else argv)
    if args.worksheet_only and args.key_only:
        sys.exit("Pass at most one of --worksheet-only and --key-only.")
    try:
        pack_path, out_dir = resolve_pack_inputs(args.target, args.out_dir)
        written = render_worksheet_pdfs(
            pack_path,
            out_dir,
            lang=args.lang,
            worksheet=not args.key_only,
            key=not args.worksheet_only,
        )
    except Exception as error:
        sys.exit(f"Worksheet PDF render failed: {error}")
    for path in written:
        size_kb = path.stat().st_size / 1024
        print(f"Wrote {path} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
