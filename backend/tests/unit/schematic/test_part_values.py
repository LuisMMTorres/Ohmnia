"""Value of a passive with a real part, and the parameters a part leaves to the schematic
(2026-11-30).

A resistor, capacitor or inductor from the catalogue keeps the value typed in the schematic;
the tolerance for Monte Carlo comes from the datasheet. The values checked below are the ones
transcribed in data/components (Nichicon CAT.8100M p. 1 and 3; Yageo MFR-25; Bourns PTV09),
not new datasheet figures.
"""

from pathlib import Path

import pytest

from circuitos.components.repository import ComponentRepository
from circuitos.schematic import stress
from circuitos.schematic.netlist import build_netlist
from circuitos.schematic.part_params import fixed_params, tolerance_range

from .helpers import Builder

CATALOG = Path(__file__).parents[4] / "data" / "components"


@pytest.fixture(scope="module")
def repo():
    r = ComponentRepository()
    r.import_directory(CATALOG)
    return r


def part(repo, number):
    return next(r for r in repo.search(text=number) if r.part_number == number)


def rc(cap_id: str, value: str, **extra: str) -> Builder:
    b = Builder("rc")
    b.add("vdc", "V1", ["in", "0"], dc="10")
    b.add("resistor", "R1", ["in", "out"], value="1k")
    b.add("capacitor", "C3", ["out", "0"], part_id=cap_id, value=value, **extra)
    b.analysis("tran", tstop="1m")
    return b


def test_capacitor_part_keeps_the_schematic_value(repo):
    uvr = part(repo, "UVR 100uF 50V")
    b = rc(str(uvr.id), "47u")
    nl = build_netlist(b.sch, {str(uvr.id): uvr})
    line = next(ln for ln in nl.text.splitlines() if ln.startswith("C3 "))
    assert line.split()[-1] == "47u"
    # 47 µF is not what UVR 100uF 50V is: the user is told, the value is not changed
    assert any("fora da faixa da série UVR 100uF 50V" in w for w in nl.warnings)


def test_capacitor_part_spread_uses_datasheet_tolerance(repo):
    """UVR: ±20 % (CAT.8100M p. 1), whatever the schematic's tol field says."""
    uvr = part(repo, "UVR 100uF 50V")
    nl = build_netlist(rc(str(uvr.id), "100u", tol="5").sch, {str(uvr.id): uvr})
    sp = nl.spreads["C3"]
    assert (sp.lo, sp.nom, sp.hi) == pytest.approx((80e-6, 100e-6, 120e-6))
    assert "datasheet" in sp.source


def test_series_with_tolerance_range_takes_the_typed_one(repo):
    """A series sold in several tolerances: the schematic's choice inside the range is kept;
    one outside is replaced by the widest, with a warning."""
    rec = next(r for r in repo.search(category="resistor.fixed") if tolerance_range(r) and
               tolerance_range(r)[0] < tolerance_range(r)[1])  # fmt: skip
    lo, hi = tolerance_range(rec)
    b = Builder("r")
    b.add("vdc", "V1", ["a", "0"], dc="1")
    b.add("resistor", "R1", ["a", "0"], part_id=str(rec.id), value="1", tol=f"{lo:g}")
    b.analysis("op")
    nl = build_netlist(b.sch, {str(rec.id): rec})
    assert nl.spreads["R1"].hi == pytest.approx(1 + lo / 100)
    b.sch.components[1].params["tol"] = f"{hi * 10:g}"
    nl = build_netlist(b.sch, {str(rec.id): rec})
    assert nl.spreads["R1"].hi == pytest.approx(1 + hi / 100)
    assert any("fora das oferecidas" in w for w in nl.warnings)


def test_fixed_params_of_passives(repo):
    uvr = part(repo, "UVR 100uF 50V")
    fixed, defaults = fixed_params("capacitor", uvr)
    assert fixed == {"tol": "20", "v_rated": "50"}
    assert defaults == {"value": "100u"}
    series = part(repo, "MFR-25")
    fixed, defaults = fixed_params("resistor", series)
    assert "value" not in fixed and "value" not in defaults  # a series: the value is typed


def test_fixed_params_of_a_potentiometer_leave_the_wiper(repo):
    pot = part(repo, "PTV09A-4020F-B103")
    fixed, _ = fixed_params("potentiometer", pot)
    assert fixed == {"r": "10000"}  # 10 kΩ from the datasheet; "pos" stays editable


def test_semiconductor_part_replaces_the_parameters(repo):
    d = next(iter(repo.search(category="diode.rectifier")))
    assert fixed_params("diode", d) == (None, {})


def test_series_rating_range_falls_back_to_the_typed_rating(repo):
    """K 100nF (Vishay) gives V_rated as a range over the series: the 63 V typed in the
    schematic is checked instead."""
    k = part(repo, "K 100nF")
    p = k.parameters.get("V_rated")
    if p is None or p.min is None or p.max is None or p.min == p.max:
        pytest.skip("K 100nF does not give V_rated as a range")
    b = rc(str(k.id), "100n", v_rated="63")
    comp = b.sch.components[-1]
    lims = stress.limits_for(comp, {"1": "out", "2": "0"}, k, {}, None)
    assert [(lim.quantity, lim.limit) for lim in lims] == [("V", 63.0)]
