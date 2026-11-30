"""Every transcribed pinout names each leg and points to a page of a known datasheet."""

from pathlib import Path

import pytest

from circuitos.breadboard.packages import PACKAGES
from circuitos.components.repository import load_records_file

DATA = Path(__file__).parents[4] / "data/components"
# packages kept in the table only: surface-mount parts that do not go on the breadboard
NOT_DRAWN = {"sot-23", "dpak"}


def _records():
    for path in sorted(DATA.glob("*/*.yaml")):
        for rec in load_records_file(path):
            if rec.pinout is not None:
                yield pytest.param(rec, id=f"{path.stem}:{rec.part_number}")


@pytest.mark.parametrize("rec", list(_records()))
def test_pinout_names_every_leg_of_its_package(rec):
    po = rec.pinout
    assert all(p.name.strip() for p in po.pins)
    assert po.source.page is not None and po.source.location
    if po.package in NOT_DRAWN:
        return
    pkg = PACKAGES[po.package]
    assert {p.pin for p in po.pins} == set(pkg.pins), "um nome para cada perna do encapsulamento"


def test_power_semiconductors_of_the_catalogue_have_a_pinout():
    """Parts whose datasheet could be read now carry their pinout (names next to the numbers)."""
    stems = [
        "mosfet/infineon-irf9540n", "mosfet/infineon-irf540n", "mosfet/infineon-irfz44n",
        "bjt/onsemi-2n3906", "bjt/onsemi-tip120-tip127", "thyristor/ween-bt136-600",
        "regulator/ti-lm7805", "opamp/ti-lm324", "optocoupler/onsemi-moc3021",
    ]  # fmt: skip
    for stem in stems:
        for rec in load_records_file(DATA / f"{stem}.yaml"):
            assert rec.pinout is not None, stem
