"""Export any Teacher Kit lesson plan (plan.toml) to a print-ready PDF using Chrome.

    python3 tools/render_plan_pdf.py aquarium-surface-and-volume
    python3 tools/render_plan_pdf.py path/to/plan.toml --out lesson-plan.pdf

Validates the plan and its quick check first, builds the self-contained plan HTML, opens it
in headless Chrome until MathJax typesetting and answer checks finish, and prints to PDF.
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


def resolve_plan_inputs(target, out_arg):
    """Resolve a sample folder name, directory, or explicit plan.toml into (plan_path, out_path)."""
    candidate = Path(target)
    if candidate.is_dir():
        plan_path = candidate / "plan.toml"
        out_path = Path(out_arg) if out_arg else candidate / "plan.pdf"
    elif (SAMPLES / target / "plan.toml").exists():
        sample = SAMPLES / target
        plan_path = sample / "plan.toml"
        out_path = Path(out_arg) if out_arg else sample / "plan.pdf"
    else:
        plan_path = candidate
        out_path = Path(out_arg) if out_arg else plan_path.with_suffix(".pdf")
    if not plan_path.exists():
        raise FileNotFoundError(f"No plan.toml found at {plan_path}")
    return plan_path.resolve(), out_path.resolve()


def parse_args(argv):
    parser = argparse.ArgumentParser(description="Export a Teacher Kit plan.toml to a print-ready PDF.")
    parser.add_argument("target", help="Sample name under samples/, sample folder, or path to plan.toml")
    parser.add_argument("--out", help="Output PDF path (defaults to sibling plan.pdf)")
    parser.add_argument("--layout", choices=("editorial", "guide", "edition"), help="Override plan layout template")
    return parser.parse_args(argv)


def render_plan_pdf(plan_path, out_path, layout=None):
    """Validate, build, and print plan_path to out_path via Chrome Page.printToPDF."""
    sys.path.insert(0, str(ROOT / "src"))
    sys.path.insert(0, str(ROOT / "tools"))
    import get_chrome
    import lesson_plan

    chrome = get_chrome.find()
    if chrome is None:
        raise RuntimeError(get_chrome.MISSING)
    if not shutil.which("node"):
        raise RuntimeError("Rendering a plan PDF requires node, which is not installed here.")

    subprocess.run(["node", str(ROOT / "src" / "check_answers.mjs"), "--plan", str(plan_path)], check=True)

    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        work = Path(tmp)
        html_path = work / "plan.html"
        html_path.write_text(lesson_plan.build(plan_path, layout=layout), encoding="utf-8")
        job_path = work / "job.json"
        job_path.write_text(
            json.dumps({
                "page": str(html_path),
                "folder": str(work),
                "stills": [],
                "prints": [{"hash": "", "file": "plan.pdf"}],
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
            raise RuntimeError((done.stderr or done.stdout or "Plan PDF render failed.").strip())
        built = work / "plan.pdf"
        if not built.exists() or built.stat().st_size == 0:
            raise RuntimeError("Chrome did not write plan.pdf.")
        out_path.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(built, out_path)
    return out_path


def main(argv=None):
    args = parse_args(sys.argv[1:] if argv is None else argv)
    try:
        plan_path, out_path = resolve_plan_inputs(args.target, args.out)
        render_plan_pdf(plan_path, out_path, layout=args.layout)
    except Exception as error:
        sys.exit(f"Plan PDF render failed: {error}")
    size_kb = out_path.stat().st_size / 1024
    print(f"Wrote {out_path} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
