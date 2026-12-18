"""Independent controls on the problem checker and the response grader."""
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))


def test_the_checker_agrees_with_independent_classroom_results():
    import oracle_classroom as oracle

    reports = oracle.run(seed=2026, rounds=5)
    counts = Counter(item["family"] for item in reports)
    assert len(counts) >= 103 and min(counts.values()) == 5
    problems = list(oracle.matrix.failures({"cases": reports}))
    assert not problems, "\n".join(problems[:20])
    assert all(row["state"] == "pass" for row in reports)
