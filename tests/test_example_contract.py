"""A worksheet pack is evidence for a benchmark's proof link only when it passes every rule of the contract."""
import copy
import json
import re
import subprocess
import sys
from pathlib import Path

import pytest

pytestmark = pytest.mark.data("standards:us-fl.best-math-2025")

from k8_oracles import oracle

ROOT = Path(__file__).resolve().parents[1]
HERE = ROOT / "tools/standard_audit"
sys.path.insert(0, str(HERE))
import examples
import standards
sys.path.pop(0)

# No benchmarks remain linked through legacy generated lessons.
LESSONS = set()
# Linked through a pack of its own: the capabilities bound, each one a proposed target of the benchmark.
PACKS = {
    # Kindergarten through grade 2
    "MA.K.NSO.1.1": ["count"],
    "MA.K.NSO.1.2": ["count"],
    "MA.K.NSO.1.3": ["count"],
    "MA.K.NSO.1.4": ["count", "order"],
    "MA.K.NSO.2.1": ["count"],
    "MA.K.NSO.2.2": ["place"],
    "MA.K.NSO.2.3": ["order"],
    "MA.K.NSO.3.1": ["add"],
    "MA.K.NSO.3.2": ["add"],
    "MA.K.AR.1.1": ["missing", "add"],
    "MA.K.AR.1.2": ["add"],
    "MA.K.AR.1.3": ["add"],
    "MA.K.AR.2.1": ["truth"],
    "MA.K.M.1.2": ["units"],
    "MA.K.GR.1.1": ["shape"],
    "MA.K.GR.1.2": ["shape"],
    "MA.K.GR.1.4": ["shape"],
    "MA.K.DP.1.1": ["count"],
    "MA.1.NSO.1.1": ["count"],
    "MA.1.NSO.1.2": ["place"],
    "MA.1.NSO.1.3": ["place"],
    "MA.1.NSO.1.4": ["order"],
    "MA.1.NSO.2.1": ["add"],
    "MA.1.NSO.2.2": ["add"],
    "MA.1.NSO.2.3": ["add"],
    "MA.1.NSO.2.4": ["add"],
    "MA.1.NSO.2.5": ["add"],
    "MA.1.FR.1.1": ["partition"],
    "MA.1.AR.1.1": ["add"],
    "MA.1.AR.1.2": ["add"],
    "MA.1.AR.2.1": ["missing"],
    "MA.1.AR.2.2": ["truth", "add"],
    "MA.1.AR.2.3": ["missing", "add"],
    "MA.1.M.1.1": ["units"],
    "MA.1.M.1.2": ["order"],
    "MA.1.M.2.1": ["time"],
    "MA.1.M.2.2": ["money"],
    "MA.1.M.2.3": ["money", "add"],
    "MA.1.GR.1.1": ["shape"],
    "MA.1.GR.1.3": ["shape"],
    "MA.1.GR.1.4": ["shape"],
    "MA.1.DP.1.1": ["plot.data"],
    "MA.1.DP.1.2": ["add", "order"],
    "MA.2.NSO.1.1": ["place"],
    "MA.2.NSO.1.2": ["place"],
    "MA.2.NSO.1.3": ["order"],
    "MA.2.NSO.1.4": ["round"],
    "MA.2.NSO.2.1": ["add"],
    "MA.2.NSO.2.2": ["place", "add"],
    "MA.2.NSO.2.3": ["add"],
    "MA.2.NSO.2.4": ["add"],
    "MA.2.FR.1.1": ["partition"],
    "MA.2.FR.1.2": ["partition"],
    "MA.2.AR.1.1": ["add"],
    "MA.2.AR.2.1": ["truth", "add"],
    "MA.2.AR.2.2": ["missing", "add"],
    "MA.2.AR.3.1": ["partition"],
    "MA.2.AR.3.2": ["multiply"],
    "MA.2.M.1.1": ["units"],
    "MA.2.M.1.2": ["units", "add"],
    "MA.2.M.1.3": ["add", "units"],
    "MA.2.M.2.1": ["time"],
    "MA.2.M.2.2": ["money", "add"],
    "MA.2.GR.1.1": ["shape"],
    "MA.2.GR.1.2": ["shape"],
    "MA.2.GR.1.3": ["transform"],
    "MA.2.GR.2.1": ["perimeter"],
    "MA.2.GR.2.2": ["perimeter"],
    "MA.2.DP.1.2": ["add"],
    # Grades 3–5
    "MA.3.NSO.1.1": ["place"],
    "MA.3.NSO.1.2": ["place"],
    "MA.3.NSO.1.3": ["order"],
    "MA.3.NSO.1.4": ["round"],
    "MA.3.NSO.2.1": ["add"],
    "MA.3.NSO.2.2": ["multiply"],
    "MA.3.NSO.2.3": ["multiply"],
    "MA.3.NSO.2.4": ["multiply"],
    "MA.3.FR.1.1": ["partition"],
    "MA.3.FR.1.2": ["partition"],
    "MA.3.FR.1.3": ["represent"],
    "MA.3.FR.2.1": ["order"],
    "MA.3.FR.2.2": ["equivalence"],
    "MA.3.AR.1.1": ["multiply"],
    "MA.3.AR.1.2": ["add", "multiply"],
    "MA.3.AR.2.1": ["multiply"],
    "MA.3.AR.2.2": ["truth", "multiply"],
    "MA.3.AR.2.3": ["missing", "multiply"],
    "MA.3.AR.3.1": ["factors"],
    "MA.3.AR.3.2": ["factors"],
    "MA.3.AR.3.3": ["sequence"],
    "MA.3.M.1.1": ["units"],
    "MA.3.M.1.2": ["add", "multiply", "units"],
    "MA.3.M.2.1": ["time"],
    "MA.3.M.2.2": ["time"],
    "MA.3.GR.1.1": ["shape"],
    "MA.3.GR.1.2": ["shape"],
    "MA.3.GR.2.1": ["area"],
    "MA.3.GR.2.2": ["area", "multiply"],
    "MA.3.GR.2.3": ["perimeter", "area"],
    "MA.3.GR.2.4": ["area", "perimeter"],
    "MA.3.DP.1.1": ["plot.data"],
    "MA.3.DP.1.2": ["plot.data"],
    "MA.4.NSO.1.2": ["place"],
    "MA.4.NSO.1.3": ["order"],
    "MA.4.NSO.1.4": ["round"],
    "MA.4.NSO.1.5": ["order"],
    "MA.4.NSO.2.1": ["multiply"],
    "MA.4.NSO.2.2": ["multiply"],
    "MA.4.NSO.2.3": ["multiply"],
    "MA.4.NSO.2.4": ["divide.remainder"],
    "MA.4.NSO.2.5": ["multiply", "round"],
    "MA.4.NSO.2.6": ["add", "place"],
    "MA.4.NSO.2.7": ["add"],
    "MA.4.FR.1.1": ["equivalence", "represent"],
    "MA.4.FR.1.2": ["represent", "equivalence"],
    "MA.4.FR.1.3": ["equivalence"],
    "MA.4.FR.1.4": ["order"],
    "MA.4.FR.2.1": ["partition", "add"],
    "MA.4.FR.2.2": ["add"],
    "MA.4.FR.2.3": ["add"],
    "MA.4.FR.2.4": ["multiply"],
    "MA.4.AR.1.1": ["multiply", "divide.remainder"],
    "MA.4.AR.1.2": ["add"],
    "MA.4.AR.1.3": ["multiply"],
    "MA.4.AR.2.1": ["truth", "add", "multiply"],
    "MA.4.AR.2.2": ["multiply"],
    "MA.4.AR.3.1": ["factors"],
    "MA.4.AR.3.2": ["sequence"],
    "MA.4.M.1.1": ["units"],
    "MA.4.M.1.2": ["units"],
    "MA.4.M.2.1": ["add", "multiply", "time"],
    "MA.4.M.2.2": ["add", "money"],
    "MA.4.GR.1.1": ["angle"],
    "MA.4.GR.1.2": ["add"],
    "MA.4.GR.1.3": ["angle"],
    "MA.4.GR.2.1": ["perimeter", "area", "missing"],
    "MA.4.GR.2.2": ["perimeter", "area"],
    "MA.4.DP.1.1": ["frequency"],
    "MA.4.DP.1.2": ["summary"],
    "MA.4.DP.1.3": ["summary"],
    "MA.5.NSO.1.1": ["place"],
    "MA.5.NSO.1.2": ["place"],
    "MA.5.NSO.1.3": ["place"],
    "MA.5.NSO.1.4": ["order"],
    "MA.5.NSO.1.5": ["round"],
    "MA.5.NSO.2.1": ["multiply"],
    "MA.5.NSO.2.2": ["divide.remainder"],
    "MA.5.NSO.2.3": ["add"],
    "MA.5.NSO.2.4": ["round", "multiply"],
    "MA.5.NSO.2.5": ["multiply", "place"],
    "MA.5.FR.1.1": ["represent"],
    "MA.5.FR.2.1": ["add"],
    "MA.5.FR.2.2": ["multiply"],
    "MA.5.FR.2.3": ["multiply"],
    "MA.5.FR.2.4": ["multiply"],
    "MA.5.AR.1.1": ["add", "multiply", "divide.remainder"],
    "MA.5.AR.1.2": ["add", "multiply"],
    "MA.5.AR.1.3": ["multiply"],
    "MA.5.AR.2.2": ["expr"],
    "MA.5.AR.2.3": ["truth", "add", "multiply"],
    "MA.5.AR.2.4": ["missing"],
    "MA.5.AR.3.1": ["sequence"],
    "MA.5.M.1.1": ["units"],
    "MA.5.M.2.1": ["money"],
    "MA.5.GR.1.1": ["shape"],
    "MA.5.GR.1.2": ["shape"],
    "MA.5.GR.2.1": ["perimeter", "area"],
    "MA.5.GR.3.1": ["solid"],
    "MA.5.GR.3.2": ["solid"],
    "MA.5.GR.3.3": ["solid"],
    "MA.5.DP.1.1": ["frequency"],
    "MA.5.DP.1.2": ["summary"],
    # Grades 6–8
    "MA.6.NSO.1.1": ["order"],
    "MA.6.NSO.1.2": ["add", "order"],
    "MA.6.NSO.1.3": ["absolute"],
    "MA.6.NSO.1.4": ["absolute", "order"],
    "MA.6.NSO.2.1": ["multiply"],
    "MA.6.NSO.2.2": ["multiply"],
    "MA.6.NSO.2.3": ["add", "multiply"],
    "MA.6.NSO.3.1": ["factors"],
    "MA.6.NSO.3.2": ["factors"],
    "MA.6.NSO.3.3": ["power"],
    "MA.6.NSO.3.4": ["factors", "power"],
    "MA.6.NSO.3.5": ["percent"],
    "MA.6.NSO.4.1": ["add"],
    "MA.6.NSO.4.2": ["multiply"],
    "MA.6.AR.1.1": ["express"],
    "MA.6.AR.1.3": ["expr"],
    "MA.6.AR.1.4": ["rewrite"],
    "MA.6.AR.2.1": ["truth"],
    "MA.6.AR.2.2": ["add"],
    "MA.6.AR.2.3": ["multiply"],
    "MA.6.AR.2.4": ["missing", "add", "multiply"],
    "MA.6.AR.3.1": ["ratio"],
    "MA.6.AR.3.2": ["ratio"],
    "MA.6.AR.3.3": ["ratio"],
    "MA.6.AR.3.4": ["ratio"],
    "MA.6.AR.3.5": ["ratio", "units"],
    "MA.6.GR.1.1": ["transform"],
    "MA.6.GR.1.2": ["plane"],
    "MA.6.GR.1.3": ["plane", "perimeter", "area"],
    "MA.6.GR.2.1": ["area"],
    "MA.6.GR.2.2": ["area"],
    "MA.6.GR.2.3": ["solid"],
    "MA.6.GR.2.4": ["solid"],
    "MA.6.DP.1.2": ["summary"],
    "MA.6.DP.1.4": ["plot.data", "summary"],
    "MA.6.DP.1.5": ["summary", "plot.data"],
    "MA.6.DP.1.6": ["summary"],
    "MA.7.NSO.1.1": ["power"],
    "MA.7.NSO.1.2": ["percent"],
    "MA.7.NSO.2.1": ["power", "absolute"],
    "MA.7.NSO.2.2": ["add", "multiply"],
    "MA.7.NSO.2.3": ["add", "multiply"],
    "MA.7.AR.1.1": ["polynomial", "rewrite"],
    "MA.7.AR.1.2": ["rewrite"],
    "MA.7.AR.2.1": ["linear.solve", "linear.ray"],
    "MA.7.AR.2.2": ["linear.solve"],
    "MA.7.AR.3.1": ["percent", "ratio"],
    "MA.7.AR.3.2": ["ratio"],
    "MA.7.AR.3.3": ["units", "ratio"],
    "MA.7.AR.4.1": ["ratio"],
    "MA.7.AR.4.2": ["ratio"],
    "MA.7.AR.4.4": ["ratio"],
    "MA.7.AR.4.5": ["ratio"],
    "MA.7.GR.1.1": ["area"],
    "MA.7.GR.1.2": ["area"],
    "MA.7.GR.1.3": ["ratio"],
    "MA.7.GR.1.4": ["circle", "area"],
    "MA.7.GR.1.5": ["area", "similar"],
    "MA.7.GR.2.3": ["solid"],
    "MA.7.DP.1.1": ["summary"],
    "MA.7.DP.1.2": ["summary"],
    "MA.7.DP.1.3": ["ratio", "inference"],
    "MA.7.DP.1.4": ["ratio"],
    "MA.7.DP.1.5": ["plot.data"],
    "MA.7.DP.2.1": ["enumerate"],
    "MA.7.DP.2.2": ["probability", "order"],
    "MA.7.DP.2.3": ["probability"],
    "MA.7.DP.2.4": ["probability", "order"],
    "MA.8.NSO.1.1": ["real.order", "round"],
    "MA.8.NSO.1.2": ["real.order"],
    "MA.8.NSO.1.3": ["power"],
    "MA.8.NSO.1.4": ["round", "ratio"],
    "MA.8.NSO.1.5": ["add", "multiply"],
    "MA.8.NSO.1.6": ["add", "multiply"],
    "MA.8.NSO.1.7": ["power"],
    "MA.8.F.1.1": ["function"],
    "MA.8.F.1.2": ["function", "line"],
    "MA.8.F.1.3": ["function"],
    "MA.8.AR.1.1": ["power"],
    "MA.8.AR.1.2": ["polynomial"],
    "MA.8.AR.1.3": ["rewrite", "polynomial"],
    "MA.8.AR.2.1": ["linear.solve", "linear.balance"],
    "MA.8.AR.2.2": ["linear.solve", "linear.ray"],
    "MA.8.AR.2.3": ["roots.solve"],
    "MA.8.AR.3.1": ["ratio", "line"],
    "MA.8.AR.3.2": ["line"],
    "MA.8.AR.3.3": ["line"],
    "MA.8.AR.3.5": ["line"],
    "MA.8.AR.4.1": ["truth", "system"],
    "MA.8.AR.4.2": ["system"],
    "MA.8.AR.4.3": ["system"],
    "MA.8.GR.1.1": ["pythagoras"],
    "MA.8.GR.1.2": ["pythagoras"],
    "MA.8.GR.1.3": ["add", "truth", "pythagoras"],
    "MA.8.GR.1.4": ["angle"],
    "MA.8.GR.1.5": ["angle"],
    "MA.8.GR.1.6": ["angle"],
    "MA.8.GR.2.1": ["transform"],
    "MA.8.GR.2.2": ["transform"],
    "MA.8.GR.2.3": ["transform"],
    "MA.8.GR.2.4": ["similar", "ratio"],
    "MA.8.DP.1.2": ["association"],
    "MA.8.DP.2.1": ["enumerate"],
    "MA.8.DP.2.2": ["probability"],
    "MA.8.DP.2.3": ["probability"],
    # High school
    "MA.912.AR.1.2": ["rewrite"],
    "MA.912.AR.1.3": ["polynomial"],
    "MA.912.AR.1.4": ["polynomial"],
    "MA.912.AR.1.5": ["polynomial"],
    "MA.912.AR.1.6": ["polynomial"],
    "MA.912.AR.2.2": ["line"],
    "MA.912.AR.2.3": ["line"],
    "MA.912.AR.2.4": ["line", "function"],
    "MA.912.AR.2.5": ["line", "function"],
    "MA.912.AR.2.6": ["compound"],
    "MA.912.AR.3.1": ["quadratic"],
    "MA.912.AR.3.2": ["quadratic", "complex"],
    "MA.912.AR.3.3": ["quadratic", "compound"],
    "MA.912.AR.3.4": ["quadratic"],
    "MA.912.AR.3.5": ["quadratic"],
    "MA.912.AR.3.6": ["quadratic"],
    "MA.912.AR.3.7": ["quadratic"],
    "MA.912.AR.3.8": ["quadratic"],
    "MA.912.AR.4.1": ["absolute"],
    "MA.912.AR.4.2": ["absolute", "compound"],
    "MA.912.AR.4.3": ["absolute", "function"],
    "MA.912.AR.4.4": ["absolute", "function"],
    "MA.912.AR.5.1": ["power"],
    "MA.912.AR.5.2": ["truth"],
    "MA.912.AR.5.3": ["power", "function"],
    "MA.912.AR.5.4": ["power", "function"],
    "MA.912.AR.5.5": ["power", "percent"],
    "MA.912.AR.6.1": ["polynomial"],
    "MA.912.AR.6.2": ["polynomial"],
    "MA.912.AR.6.3": ["polynomial"],
    "MA.912.AR.6.4": ["polynomial"],
    "MA.912.AR.6.5": ["polynomial"],
    "MA.912.AR.6.6": ["polynomial", "function"],
    "MA.912.AR.7.1": ["radical", "truth"],
    "MA.912.AR.7.2": ["radical"],
    "MA.912.AR.7.3": ["radical", "function"],
    "MA.912.AR.7.4": ["radical", "function"],
    "MA.912.F.1.1": ["function"],
    "MA.912.F.1.2": ["function", "expr"],
    "MA.912.F.1.3": ["line", "function"],
    "MA.912.F.1.4": ["function", "line"],
    "MA.912.F.1.5": ["line", "function"],
    "MA.912.F.1.6": ["line"],
    "MA.912.DP.3.1": ["frequency"],
    "MA.912.NSO.1.1": ["power"],
    "MA.912.NSO.1.2": ["rewrite", "power"],
    "MA.912.NSO.1.4": ["radical"],
    "MA.912.NSO.2.1": ["complex"],
    "MA.912.NSO.2.2": ["complex"],
    "MA.912.NSO.2.3": ["complex", "plane"],
    "MA.912.NSO.2.4": ["complex"],
    "MA.912.NSO.3.1": ["vector"],
    "MA.912.NSO.3.2": ["vector"],
    "MA.912.NSO.3.3": ["vector"],
    "MA.912.NSO.3.4": ["vector"],
    "MA.912.NSO.3.6": ["vector"],
    "MA.912.NSO.3.7": ["vector"],
    "MA.912.NSO.3.8": ["vector"],
    "MA.912.NSO.4.1": ["matrix"],
    "MA.912.NSO.4.2": ["system", "matrix"],
    "MA.912.NSO.4.3": ["matrix"],
    "MA.912.NSO.4.4": ["matrix"],
    "MA.912.GR.2.1": ["transform"],
    "MA.912.GR.2.2": ["transform"],
    "MA.912.GR.2.3": ["transform", "similar"],
    "MA.912.GR.2.4": ["transform"],
    "MA.912.GR.2.6": ["transform", "similar"],
    "MA.912.GR.2.7": ["transform"],
    "MA.912.GR.2.8": ["transform", "similar"],
    "MA.912.GR.2.9": ["transform", "similar"],
    "MA.912.GR.3.1": ["summary", "plane"],
    "MA.912.GR.3.2": ["plane", "shape", "circle"],
    "MA.912.GR.3.3": ["plane", "line", "circle", "shape"],
    "MA.912.GR.3.4": ["plane", "perimeter", "area"],
    "MA.912.DP.1.2": ["frequency"],
    "MA.912.DP.1.3": ["association"],
    "MA.912.DP.1.4": ["inference", "summary"],
    "MA.912.DP.2.1": ["summary"],
    "MA.912.DP.2.2": ["summary"],
    "MA.912.DP.2.4": ["association", "line"],
    "MA.912.DP.2.5": ["association"],
    "MA.912.DP.2.6": ["association"],
    "MA.912.DP.2.7": ["association"],
    "MA.912.DP.2.8": ["quadratic"],
    "MA.912.DP.2.9": ["association"],
    "MA.912.DP.3.2": ["frequency"],
    "MA.912.DP.3.3": ["frequency"],
    "MA.912.DP.3.4": ["frequency"],
    "MA.912.DP.3.5": ["frequency"],
    "MA.912.DP.4.2": ["probability"],
    "MA.912.DP.4.3": ["probability"],
    "MA.912.DP.4.4": ["probability"],
    "MA.912.DP.4.5": ["frequency", "probability"],
    "MA.912.DP.4.7": ["probability"],
    "MA.912.DP.4.8": ["probability"],
    "MA.912.DP.4.9": ["enumerate", "probability"],
    "MA.912.DP.5.4": ["inference"],
    "MA.912.DP.5.5": ["inference"],
    "MA.912.T.1.2": ["pythagoras"],
    "MA.912.T.1.4": ["area"],
    "MA.912.FL.1.1": ["percent", "finance", "money"],
    "MA.912.FL.1.2": ["ratio", "money"],
    "MA.912.FL.1.3": ["summary"],
    "MA.912.FL.2.4": ["ratio", "money"],
    "MA.912.FL.2.5": ["money"],
    "MA.912.FL.2.6": ["percent", "money"],
    "MA.912.FL.3.1": ["finance"],
    "MA.912.FL.3.2": ["finance"],
    "MA.912.FL.3.3": ["finance", "money"],
    "MA.912.FL.3.6": ["finance", "percent", "money"],
    "MA.912.FL.3.7": ["finance", "money"],
    "MA.912.FL.3.8": ["finance", "money"],
    "MA.912.FL.3.11": ["finance"],
    "MA.912.FL.4.1": ["money"],
    "MA.912.FL.4.2": ["money"],
    "MA.912.FL.4.3": ["finance"],
    "MA.912.FL.4.6": ["money"],
}
# Reviewed through a pack a reader judges in full: no checked problem, so no capability is bound and no claim
# is linked. Each problem is open, with what to look for.
RUBRIC_PACKS = {
    # Kindergarten through grade 2
    "MA.K.M.1.1",
    "MA.K.M.1.3",
    "MA.K.GR.1.3",
    "MA.K.GR.1.5",
    "MA.1.GR.1.2",
    "MA.2.DP.1.1",
    # Grades 3–5
    "MA.3.GR.1.3",
    "MA.4.NSO.1.1",
    "MA.5.AR.2.1",
    "MA.5.AR.3.2",
    "MA.5.GR.4.1",
    "MA.5.GR.4.2",
    # Grades 6–8
    "MA.6.AR.1.2",
    "MA.6.DP.1.1",
    "MA.6.DP.1.3",
    "MA.7.AR.4.3",
    "MA.7.GR.2.1",
    "MA.7.GR.2.2",
    "MA.8.AR.3.4",
    "MA.8.DP.1.1",
    "MA.8.DP.1.3",
    # High school
    "MA.912.GR.1.1",
    "MA.912.GR.1.3",
    "MA.912.GR.1.4",
    "MA.912.GR.1.5",
    "MA.912.GR.2.5",
    "MA.912.F.2.1",
    "MA.912.F.2.2",
    "MA.912.F.2.4",
    "MA.912.F.2.5",
    "MA.912.F.3.1",
    "MA.912.F.3.2",
    "MA.912.F.3.3",
    "MA.912.F.3.4",
    "MA.912.F.3.5",
    "MA.912.T.2.1",
    "MA.912.T.2.2",
    "MA.912.T.2.3",
    "MA.912.T.2.4",
    "MA.912.T.2.5",
    "MA.912.T.3.1",
    "MA.912.T.3.2",
    "MA.912.T.3.3",
    "MA.912.T.4.1",
    "MA.912.T.4.2",
    "MA.912.T.4.3",
    "MA.912.T.4.4",
    "MA.912.T.4.5",
    "MA.912.T.4.6",
    "MA.912.T.4.7",
    "MA.912.FL.2.1",
    "MA.912.FL.2.2",
    "MA.912.FL.2.3",
    "MA.912.FL.3.4",
    "MA.912.FL.3.5",
    "MA.912.FL.3.9",
    "MA.912.FL.3.10",
    "MA.912.FL.3.12",
    "MA.912.FL.4.4",
    "MA.912.FL.4.5",
}


@pytest.fixture(scope="module")
def index():
    return standards.checked_index()


@pytest.fixture
def fraction(index):
    """One bound benchmark, its bound capabilities and what the shipped checker said of its pack, free to change."""
    row = copy.deepcopy(next(r for r in index["rows"] if r["code"] == "MA.4.FR.2.2"))
    found = copy.deepcopy(examples.reports(PACKS)["MA.4.FR.2.2"])
    return row, ["add"], found


def refused(row, bound, found, why):
    with pytest.raises(ValueError, match=why):
        examples.check(row, bound, found)


def test_the_pilot_binds_each_benchmark_to_what_its_pack_ran(index):
    rows = {r["code"]: r for r in index["rows"]}
    assert {c for c, r in rows.items() if r.get("links")} == LESSONS | set(PACKS)
    assert not set(PACKS) & RUBRIC_PACKS
    reports = examples.reports(set(PACKS) | RUBRIC_PACKS)
    for code, bound in PACKS.items():
        row = rows[code]
        assert row["plan"]["linked"] == bound and set(bound) <= set(row["plan"]["targets"]), code
        assert row["fixture"] == f"tests/fixtures/k8/{code}.toml" and (examples.ROOT/row["fixture"]).is_file()
        named = [problem for ids in row["examples"].values() for problem in ids]
        assert set(row["assignments"]) == set(named) and named, code
        fixture = reports[code]
        problems = {p["id"]: p for p in fixture["pack"]["problem"]}
        assert len(problems) >= 3 and len({p["form"] for p in problems.values()}) >= 3, code
        # Code checks every problem but the open ones, which a reader judges through the rubric and never types.
        assert set(named) == {pid for pid, p in problems.items() if not p.get("open")}, code
        rubric = {pid for ids in row["rubric"].values() for pid in ids}
        assert {pid for pid, p in problems.items() if p.get("open")} <= rubric, code
        assert rubric or not row["plan"]["review"], code
        assert row.get("criteria", {}).keys() == rubric and all(row.get("criteria", {}).values()), code
        # Every bound capability shows a proved checker of its own that a check passed, and no other name.
        assert row["exercised"].keys() == set(bound), code
        for capability, names in row["exercised"].items():
            assert names and {n.partition(":")[0] for n in names} <= examples.carriers(capability), code
        assert "readers" not in row
        assert index["runtime"]["fixtures"][f"k8/{code}.toml"]
    # A pack a reader judges in full binds nothing and links no claim, however many capabilities it might touch.
    for code in RUBRIC_PACKS:
        row, fixture = rows[code], reports[code]
        problems = {p["id"]: p for p in fixture["pack"]["problem"]}
        assert row["fixture"] == f"tests/fixtures/k8/{code}.toml" and index["runtime"]["fixtures"][f"k8/{code}.toml"]
        assert row["links"] == [] and row["plan"]["linked"] == [] and row["examples"] == {}, code
        assert "assignments" not in row and "exercised" not in row and not fixture["responses"], code
        assert all(p.get("open") for p in problems.values()) and len(problems) >= 3, code
        assert {pid for ids in row["rubric"].values() for pid in ids} == set(problems) == row["criteria"].keys(), code
    assert index["runtime"]["fixtures"]["k8/responses.tsv"]
    # Every band of K-8 has a benchmark, and a lesson-linked benchmark keeps the evidence it had.
    grades = {rows[code]["grade"] for code in PACKS}
    assert grades & {0, 1, 2} and grades & {3, 4, 5} and grades & {6, 7, 8}
    assert rows["MA.8.AR.2.3"]["assignments"]["square"] == 'power_roots("x^2=225") gives -15, 15'
    assert rows["MA.8.AR.2.3"]["exercised"] == {"roots.solve": ["power_roots", "power_roots_zero"]}
    # A pack in the folder is evidence only when a review names it.
    assert {p.stem for p in examples.PACKS.glob("*.toml")} == set(PACKS) | RUBRIC_PACKS


@pytest.mark.answer_box
def test_with_the_answer_box_on_each_checked_problem_has_what_a_student_might_type(index):
    # responses.tsv holds, for each problem code checks, the other right ways to write its answer and the answers to
    # refuse. Only the answer box reads it, so it is held to the packs only with the box on.
    rows = {r["code"]: r for r in index["rows"]}
    reports = examples.reports(set(PACKS) | RUBRIC_PACKS)
    for code in PACKS:
        named = [problem for ids in rows[code]["examples"].values() for problem in ids]
        assert set(reports[code]["responses"]) == set(named), code
    assert not any(reports[code]["responses"] for code in RUBRIC_PACKS)
    assert set(examples.responses()) == set(PACKS)


def test_with_the_answer_box_off_the_evidence_asks_it_nothing(fraction):
    row, bound, found = fraction
    # The report asks the box for grades only when it is on.
    assert (found["report"]["problems"]["sum"]["grades"] is None) == (not examples.answer_box()) == (not found["answer_box"])
    off = copy.deepcopy(found)
    off.update(answer_box=False, responses={})
    off["report"]["problems"]["sum"]["grades"] = None
    examples.check(row, bound, off)
    # What the Rust engine says still holds: each checked problem needs a trap, which its report lists.
    off["report"]["problems"]["sum"].update(traps=[])
    refused(row, bound, off, "sum needs a trap")


def test_a_capability_is_exercised_only_by_its_own_proved_checkers():
    assert examples.carriers("add") >= {"check_sum", "check_difference", "eval_fractions", "eval_subst"}
    assert "check_same" not in examples.carriers("add") | examples.carriers("multiply") | examples.carriers("equivalence")
    assert examples.carriers("perimeter") == {"check_perimeter"}
    # Solver paths carry linear.solve and roots.solve; reader-only capabilities have no pack carrier.
    assert examples.carriers("linear.solve") == {
        "linear_solution", "linear_solution_compact", "linear_one_side", "linear_one_side_compact",
    }
    assert examples.carriers("roots.solve") == {"power_roots", "power_roots_zero"}
    assert not examples.carriers("linear.read") and not examples.carriers("roots.read")
    assert not examples.carriers("no such capability")
    assert examples.exercised("add", ["check_sum", "check_product"]) == ["check_sum"]
    assert examples.exercised("add", ["check_same", "check_product", "check_quotient", "check_perimeter"]) == []
    # A proved evaluator carries a capability named for an operation only where it worked that operation.
    assert examples.exercised("add", ["eval_subst", "eval_subst:mul", "eval_subst:div"]) == []
    assert examples.exercised("add", ["eval_subst", "eval_subst:sub"]) == ["eval_subst:sub"]
    assert examples.exercised("add", ["eval_fractions:add"]) == ["eval_fractions:add"]
    assert examples.exercised("multiply", ["eval_subst:add", "eval_subst:div"]) == ["eval_subst:div"]
    assert examples.exercised("multiply", ["eval_subst:neg"]) == []
    assert examples.exercised("expr", ["eval_subst", "eval_subst:add"]) == ["eval_subst"]
    assert examples.exercised("round", ["check_sum", "check_round_half_away"]) == ["check_round_half_away"]


def test_a_binding_is_refused_where_no_check_runs_the_capability(fraction):
    row, bound, found = fraction
    assert examples.check(row, bound, found)[1] == {
        "add": ["check_difference", "check_sum", "eval_subst:add", "eval_subst:sub"]}
    refused(row, ["perimeter"], found, "the check of sum passes no proved checker of perimeter")
    refused(row, ["add", "round"], found, "no example exercises round")
    refused(row, ["linear.solve"], found, "the check of sum passes no proved checker of linear.solve")
    refused(row, ["linear.read"], found, "linear.read has no proved checker a check could pass")
    # One problem that runs none of the bound capabilities is refused, though the others run them.
    found["report"]["problems"]["regroup"]["certified"] = ["check_same", "check_product"]
    refused(row, bound, found, "the check of regroup passes no proved checker of add")


def test_every_required_action_needs_a_problem_and_every_problem_a_review(fraction):
    row, bound, found = fraction
    row["examples"] = {"add": ["sum", "mixed-sum", "difference", "regroup"]}
    refused(row, bound, found, "no example for the required action subtract")
    row["examples"] = {"add": ["sum", "mixed-sum"], "subtract": []}
    refused(row, bound, found, "no example for the required action subtract")
    row["examples"] = {"add": ["sum", "mixed-sum"], "subtract": ["difference", "regroup"], "divide": ["sum"]}
    refused(row, bound, found, "which the review does not require")
    row["examples"] = {"add": ["sum"], "subtract": ["difference", "regroup"]}
    refused(row, bound, found, "the review names .* and the pack holds")
    row["examples"] = {"add": ["sum", "mixed-sum", "other"], "subtract": ["difference", "regroup"]}
    refused(row, bound, found, "the review names .* and the pack holds")
    row["requires"] = [["add"], ["subtract"], ["graph"]]
    row["examples"] = {"add": ["sum", "mixed-sum"], "subtract": ["difference", "regroup"], "graph": ["sum"]}
    refused(row, bound, found, "a required graph needs a derivation")


def test_the_pack_is_the_benchmarks_own_and_the_shipped_checker_confirms_all_of_it(fraction):
    row, bound, found = fraction
    fl = "us-fl.best-math-2025"
    assert found["cites"] == [(fl, "MA.4.FR.2.2")] and "benchmarks" not in found["pack"]
    for change, why in [
        # What the pack cites is read from its file: the math engine is never handed it.
        (lambda f: f.update(cites=[(fl, "MA.4.FR.2.2"), (fl, "MA.5.FR.2.1")]), "has to cite this benchmark of .* alone"),
        (lambda f: f.update(cites=[(fl, "MA.5.FR.2.1")]), "has to cite this benchmark of .* alone"),
        (lambda f: f.update(cites=None), "cites no standard. It has to cite this benchmark of .* alone"),
        # The same code of another framework is not Florida's benchmark: the review never lends it Florida's evidence.
        (lambda f: f.update(cites=[("us-xx.same-codes-2026", "MA.4.FR.2.2")]),
         "cites MA.4.FR.2.2 of us-xx.same-codes-2026. It has to cite this benchmark of us-fl.best-math-2025 alone"),
        (lambda f: f["pack"].update(checker="js"), 'needs checker = "dsl"'),
        (lambda f: f["pack"]["problem"][0].update(part=[{"answer": "1"}]), "a problem in parts"),
        (lambda f: f["report"].update(schema=["TOML schema error"]), "the shipped checker refuses the pack"),
        (lambda f: f["report"].update(ok=False), "the shipped checker refuses the pack"),
        (lambda f: f["report"]["problems"].pop("sum"), "the shipped checker refuses the pack"),
        (lambda f: f["report"]["problems"]["sum"].update(ok=False, errors=["The pack states 5/4 but check gives 5/8."]),
         "sum is not confirmed. The pack states 5/4 but check gives 5/8."),
        (lambda f: f["report"]["problems"]["sum"].update(doubts=["A number nothing checked."]), "sum is not confirmed"),
        (lambda f: f["pack"]["problem"][0].pop("cross_check"), "sum needs a cross_check"),
        (lambda f: f["report"]["problems"]["sum"].update(traps=[]), "sum needs a trap"),
    ]:
        broken = copy.deepcopy(found)
        change(broken)
        refused(row, bound, broken, why)


@pytest.mark.answer_box
def test_the_answer_box_has_to_grade_each_response_as_the_review_expects(fraction):
    row, bound, found = fraction
    missing = copy.deepcopy(found)
    missing["responses"].pop("sum")
    refused(row, bound, missing, "sum has no line in responses.tsv")
    grades = found["report"]["problems"]["sum"]["grades"]
    assert grades["answer"] == "right" and grades["traps"] == {"5/8": "notYet"}
    assert set(grades["also"].values()) == {"right"} and set(grades["avoid"].values()) == {"notYet"}
    for change, why in [
        (lambda g: g.update(answer="notYet"), "does not take the stated answer of sum"),
        (lambda g: g.update(traps={"5/8": "right"}), "does not refuse what the trap of sum gives"),
        (lambda g: g.update(traps={"5/8": "simplify"}), "does not refuse what the trap of sum gives"),
        (lambda g: g["also"].update({"10/8": "notYet"}), r"does not take \['10/8'\] for sum"),
        (lambda g: g["also"].update({"10/8": "simplify"}), r"does not take \['10/8'\] for sum"),
        (lambda g: g["avoid"].update({"10/16": "right"}), r"the answer box takes \['10/16'\] for sum"),
    ]:
        broken = copy.deepcopy(found)
        change(broken["report"]["problems"]["sum"]["grades"])
        refused(row, bound, broken, why)
    # A problem that asks for a form has to show the form is asked for: a right value in another form is not taken.
    asked = copy.deepcopy(found)
    asked["report"]["problems"]["sum"]["response"] = {"kind": "fraction", "simplified": True}
    refused(row, bound, asked, "sum asks for a form")
    asked["report"]["problems"]["sum"]["grades"]["avoid"]["10/8"] = "simplify"
    examples.check(row, bound, asked)


@pytest.fixture
def explained(index):
    """A benchmark checked by code and read by a person: three checked problems and one open explanation."""
    row = copy.deepcopy(next(r for r in index["rows"] if r["code"] == "MA.1.AR.2.2"))
    found = copy.deepcopy(examples.reports(PACKS)["MA.1.AR.2.2"])
    return row, ["truth", "add"], found


@pytest.mark.answer_box
def test_with_the_answer_box_on_an_open_problem_takes_no_typed_answers(explained):
    row, bound, found = explained
    typed = copy.deepcopy(found)
    typed["responses"]["why"] = {"also": ["true"], "avoid": []}
    refused(row, bound, typed, "open problem why has no answer to type")


def test_a_reader_judges_the_open_problem_and_code_checks_the_rest(explained):
    row, bound, found = explained
    assert row["plan"]["review"] == ["explain"]
    assert row["rubric"] == {"explain": ["why"]} and row["criteria"]["why"][0].startswith("Shows that 6 and 4")
    assignments, exercised = examples.check(row, bound, found)
    # The open problem is no checked example: nothing was worked out for it, and no proved checker is credited to it.
    assert sorted(assignments) == ["both-sides", "florida", "total-left"] and exercised.keys() == {"truth", "add"}
    for change, why in [
        (lambda r: r.update(rubric={}), "no example for the required action explain"),
        (lambda r: r.update(rubric={"explain": []}), "no example for the required action explain"),
        # A benchmark Florida asks a person to judge in part needs a reader's criteria, even where code covers each action.
        (lambda r: (r.update(rubric={}), r["examples"].update({"explain": ["florida"]})),
         "a review-tagged benchmark needs rubric evidence"),
        (lambda r: r.update(rubric=["why"]), "rubric needs a table of actions and problem ids"),
        (lambda r: r.update(rubric={"explain": ["why"], "draw": ["why"]}), "which the review does not require"),
        (lambda r: r["examples"].update({"explain": ["why"]}), r"open problems \['why'\] belong in rubric"),
        (lambda r: r.update(rubric={"classify as true or false": ["florida"]}), "no example for the required action explain"),
        # A checked problem named only for a reader would escape every rule a checked example is held to.
        (lambda r: (r["examples"].update({"classify as true or false": ["florida", "total-left"]}),
                    r.update(rubric={"explain": ["why", "both-sides"]})),
         r"checked problems \['both-sides'\] belong in examples"),
        (lambda r: r.update(examples={}, rubric={"classify as true or false": ["florida", "total-left", "both-sides"],
                                                 "explain": ["why"]}), "bound capabilities need checked examples"),
    ]:
        broken = copy.deepcopy(row)
        change(broken)
        refused(broken, bound, found, why)
    # A checked problem may be named under a reader's action too, when a reader also judges its working.
    both = copy.deepcopy(row)
    both["rubric"] = {"explain": ["why", "total-left"]}
    refused(both, bound, found, "total-left needs substantive look_for criteria")
    looked = copy.deepcopy(found)
    item = next(p for p in looked["pack"]["problem"] if p["id"] == "total-left")
    item["look_for"] = {"en": ["Says that 12 is the same amount as 7 + 5, wherever the total stands."]}
    examples.check(both, bound, looked)


def test_an_open_problem_needs_what_to_look_for_and_takes_no_typed_answer(explained):
    row, bound, found = explained
    why = next(p for p in found["pack"]["problem"] if p["id"] == "why")
    for change, reason in [
        (lambda p: p.pop("look_for"), "why needs substantive look_for criteria"),
        (lambda p: p.update(look_for={"en": ["Says it."]}), "why needs substantive look_for criteria"),
        (lambda p: p.update(look_for={"en": ["Shows that 6 and 4 together make 10"]}), "why needs substantive look_for"),
        (lambda p: p.update(look_for={"es": ["Muestra que 6 y 4 juntos hacen 10."]}), "why needs substantive look_for"),
        (lambda p: p.pop("work"), "why needs a work line"),
        (lambda p: p.update(hints={"en": []}), "why needs hints"),
    ]:
        broken = copy.deepcopy(found)
        change(next(p for p in broken["pack"]["problem"] if p["id"] == "why"))
        refused(row, bound, broken, reason)
    # The shipped checker still reads the open problem's words and picture, and a doubt about them refuses the pack.
    assert found["report"]["problems"]["why"]["ok"] and why["open"]
    doubted = copy.deepcopy(found)
    doubted["report"]["problems"]["why"]["doubts"] = ["The words writes 6 + 4 = 9."]
    refused(row, bound, doubted, "why is not confirmed")


def test_a_pack_a_reader_judges_in_full_links_no_claim(index):
    row = copy.deepcopy(next(r for r in index["rows"] if r["code"] == "MA.K.GR.1.3"))
    found = copy.deepcopy(examples.reports(RUBRIC_PACKS)["MA.K.GR.1.3"])
    assert examples.check(row, [], found) == ({}, {})
    assert row["links"] == [] and row["plan"]["linked"] == [] and row["plan"]["targets"] == ["shape"]
    # Binding a capability needs a checked example that runs it: a rubric is never machine evidence.
    refused(row, ["shape"], found, "bound capabilities need checked examples")
    # Each problem is accounted for, each required action has one, and a pack of open problems still needs three forms.
    for change, why in [
        (lambda r, f: r.update(rubric={"compare": ["alike"], "sort": ["sort"]}), "the review names .* and the pack holds"),
        (lambda r, f: r.update(rubric={"compare": ["alike", "where", "sort"]}), "no example for the required action sort"),
        (lambda r, f: f["pack"].update(problem=f["pack"]["problem"][:2]), "at least three problems"),
        (lambda r, f: [p.update(form="direct") for p in f["pack"]["problem"]], "at least three different forms"),
    ]:
        broken_row, broken = copy.deepcopy(row), copy.deepcopy(found)
        change(broken_row, broken)
        refused(broken_row, [], broken, why)
    # A required graph is never a free check, and a reader may judge it.
    row["requires"] = [["compare"], ["sort"], ["graph"]]
    row["rubric"] = {"compare": ["alike"], "sort": ["sort"], "graph": ["where"]}
    assert examples.check(row, [], found) == ({}, {})


def test_the_review_table_keeps_rubric_evidence_apart_from_proof_links(tmp_path, monkeypatch):
    import json
    fl_fw = standards.lookup.FLORIDA
    rev_data = json.loads(standards.framework_review_path(fl_fw).read_text(encoding="utf-8"))
    tmp_rev = tmp_path / "fl.review.json"
    orig_rev_path = standards.framework_review_path
    monkeypatch.setattr(standards, "framework_review_path", lambda fw, *a, **kw: tmp_rev if fw == fl_fw else orig_rev_path(fw, *a, **kw))
    tmp_rev.write_text(json.dumps(rev_data), encoding="utf-8")
    rows = {r["code"]: r for r in standards.build()["rows"]}
    assert rows["MA.K.GR.1.3"]["rubric"] and rows["MA.K.GR.1.3"]["links"] == []
    assert rows["MA.1.AR.2.2"]["rubric"] == {"explain": ["why"]} and rows["MA.1.AR.2.2"]["links"]
    # Rubric evidence comes only with a pack of the benchmark's own.
    assert all(r["rubric"] == {} for r in rows.values() if not isinstance(r.get("examples"), dict))
    bad_rubric = {**rev_data, "MA.K.GR.1.3": {**rev_data["MA.K.GR.1.3"], "rubric": ["alike"]}}
    tmp_rev.write_text(json.dumps(bad_rubric), encoding="utf-8")
    with pytest.raises(ValueError, match="rubric must be a JSON object"):
        standards.build()
    bad_bound = {**rev_data, "MA.K.GR.1.3": {**rev_data["MA.K.GR.1.3"], "rubric": {"compare": ["alike"]}, "bound": ["shape"]}}
    tmp_rev.write_text(json.dumps(bad_bound), encoding="utf-8")
    with pytest.raises(ValueError, match="rubric_only"):
        standards.build()


PERIMETER = '''checker = "dsl"
example = false
grade = 2
format_version = 2
cite = { "us-fl.best-math-2025" = ["MA.2.GR.2.2"] }
langs = ["en"]

[title]
en = "Perimeter"
'''

PROBLEM = '''
[[problem]]
id = "{id}"
level = "practice"
form = "{form}"
answer = "{answer}"
unit = {{ en = "cm" }}
given = {{ a = 8, b = 6, c = 11 }}
check = "{check}"
cross_check = "{cross}"
trap = "given.a + given.b"
text = {{ en = "{text}" }}
work = {{ en = "Write the sides you added." }}
hints = {{ en = ["Perimeter is the distance all the way around.", "Add all three sides.", "8 and 6 make 14."] }}
solution = {{ en = ["Add the three sides.", "The perimeter is {{}} cm."] }}
'''


def shipped(tmp_path, monkeypatch, problems):
    """Hold a pack written here to the contract, through the loader and the shipped checker."""
    code = "MA.2.GR.2.2"
    default_texts = {
        "direct": "A triangle has sides of {given.a} cm, {given.b} cm and {given.c} cm. Find its perimeter.",
        "missing": "A triangle has sides of {given.a} cm, {given.b} cm and {given.c} cm. What is the missing total perimeter?",
        "mistake": "A student forgot the third side of a triangle ({given.a} cm, {given.b} cm, {given.c} cm) and got 14 cm. Find the true perimeter.",
    }
    filled = [dict(text=default_texts.get(p["form"], default_texts["direct"]), **p) for p in problems]
    body = PERIMETER + "".join(PROBLEM.format(**p) for p in filled)
    (tmp_path/f"{code}.toml").write_text(body, encoding="utf8")
    lines = ["\t".join(examples.COLUMNS)] + [f"{code}\t{p['id']}\t-\t14" for p in problems]
    (tmp_path/"responses.tsv").write_text("\n".join(lines) + "\n", encoding="utf8")
    monkeypatch.setattr(examples, "PACKS", tmp_path)
    monkeypatch.setattr(examples, "RESPONSES", tmp_path/"responses.tsv")
    row = dict(code=code, requires=[["find the perimeter"]],
               examples={"find the perimeter": [p["id"] for p in problems]})
    return row, examples.reports([code])[code]


def test_a_sum_worked_by_hand_does_not_bind_the_proved_perimeter_checker(tmp_path, monkeypatch):
    helper = "polygon_perimeter([given.a, given.b, given.c])"
    by_hand = "given.a + given.b + given.c"
    forms = ("direct", "missing", "mistake")
    problems = [dict(id=f"p{i}", form=form, answer="25", check=helper, cross=by_hand) for i, form in enumerate(forms)]
    row, found = shipped(tmp_path, monkeypatch, problems)
    assert examples.check(row, ["perimeter"], found)[1] == {"perimeter": ["check_perimeter"]}
    # The same answers, reached by adding the sides in the check itself: right, and no evidence for the capability.
    problems[1].update(check=by_hand, cross=helper)
    row, found = shipped(tmp_path, monkeypatch, problems)
    assert found["report"]["problems"]["p1"]["ok"]
    refused(row, ["perimeter"], found, "the check of p1 passes no proved checker of perimeter")
    # It does run the proved evaluator's addition, which is a different capability.
    assert examples.exercised("add", found["report"]["problems"]["p1"]["certified"]) == ["eval_subst:add"]


def test_a_pack_the_shipped_checker_refuses_is_no_evidence(tmp_path, monkeypatch):
    helper = "polygon_perimeter([given.a, given.b, given.c])"
    forms = ("direct", "missing", "mistake")
    problems = [dict(id=f"p{i}", form=form, answer="25", check=helper, cross="given.a + given.b + given.c")
                for i, form in enumerate(forms)]
    problems[2]["answer"] = "24"
    row, found = shipped(tmp_path, monkeypatch, problems)
    refused(row, ["perimeter"], found, "p2 is not confirmed. .*25")
    # A pack the loader refuses never reaches the checker.
    (tmp_path/"MA.2.GR.2.2.toml").write_text(PERIMETER, encoding="utf8")
    with pytest.raises(ValueError, match="The pack for MA.2.GR.2.2 is not ready"):
        examples.reports(["MA.2.GR.2.2"])
    (tmp_path/"MA.2.GR.2.2.toml").unlink()
    with pytest.raises(ValueError, match="No pack at"):
        examples.reports(["MA.2.GR.2.2"])


def test_the_review_table_cannot_bind_without_examples_or_past_its_targets(tmp_path, monkeypatch):
    import json
    fl_fw = standards.lookup.FLORIDA
    rev_data = json.loads(standards.framework_review_path(fl_fw).read_text(encoding="utf-8"))
    tmp_rev = tmp_path / "fl.review.json"
    orig_rev_path = standards.framework_review_path
    monkeypatch.setattr(standards, "framework_review_path", lambda fw, *a, **kw: tmp_rev if fw == fl_fw else orig_rev_path(fw, *a, **kw))
    # No examples: the binding is refused before any pack is read.
    no_ex = {**rev_data, "MA.2.GR.2.2": {**rev_data["MA.2.GR.2.2"], "examples": {}}}
    tmp_rev.write_text(json.dumps(no_ex), encoding="utf-8")
    with pytest.raises(ValueError, match="requires non-empty bound and examples"):
        standards.build()
    # A capability the benchmark's route does not propose.
    past_targets = {
        **rev_data,
        "MA.2.GR.2.2": {
            "evidence_kind": "proof_linked",
            "requires": ["find the perimeter"],
            "scope": "s",
            "remaining": "r",
            "bound": ["perimeter", "area"],
            "examples": {"find the perimeter": ["triangle"]},
            "rubric": {},
        },
    }
    tmp_rev.write_text(json.dumps(past_targets), encoding="utf-8")
    with pytest.raises(ValueError, match="Review the evidence for MA.2.GR.2.2"):
        standards.build()


def test_sympy_agrees_with_every_pilot_answer_and_trap():
    read, work = oracle()
    found, seen = examples.reports(PACKS), 0
    for code in PACKS:
        said = found[code]["report"]["problems"]
        for problem in found[code]["pack"]["problem"]:
            if problem.get("open"):
                continue
            where = f"{code} {problem['id']}"
            answer = read(problem["answer"])
            assert work(problem["check"], problem) == answer, where
            assert work(problem["cross_check"], problem) == answer, where
            assert read(said[problem["id"]]["computed"]) == answer, where
            wrong = work(problem["trap"], problem)
            assert wrong != answer, where
            assert [read(text) for text in said[problem["id"]]["traps"]] == [wrong], where
            seen += 1
    assert (len(found), seen) == (394, 1470)
