"""Kind of each catalogue part in the pickers (components/grouping.py).

The groups come from what the YAML records transcribe from the datasheets (dielectric,
technology, core, sensing element...); these tests use the real catalogue records.
"""

import pytest

from circuitos.api.catalog import open_repository
from circuitos.components.grouping import NO_GROUP, part_group


@pytest.fixture(scope="module")
def groups() -> dict[str, str]:
    repo = open_repository()
    return {r.part_number: part_group(r).label for r in repo.search()}


@pytest.mark.parametrize(
    ("part", "group"),
    [
        # capacitors: dielectric attribute
        ("K 10pF-1nF", "Cerâmico classe 1 (C0G/NP0)"),
        ("K 100nF", "Cerâmico classe 2 (X7R, X5R, Y5V)"),
        ("MKS2", "Filme de poliéster (MKS/MKT)"),
        ("MKP4", "Filme de polipropileno (MKP)"),
        ("B32922 X2", "Supressão de interferência (classe X/Y)"),
        ("UVR 100uF 50V", "Eletrolítico de alumínio"),
        ("LGU 470uF 400V", "Eletrolítico de alumínio"),
        ("TAP 10uF 35V", "Tântalo"),
        # resistors: technology attribute
        ("CFR-25", "Filme de carbono"),
        ("MFR-25", "Filme metálico"),
        ("WH25", "Fio enrolado (wirewound)"),
        ("SQP10A", "Cimento (alta potência)"),
        ("ULR", "Shunt para medição de corrente"),
        ("4608X", "Rede de resistores (SIP/DIP)"),
        ("3296W-1-103LF", "Trimpot multivoltas"),
        ("3386P-1-103LF", "Trimpot de volta única"),
        ("PTV09A-4020F-B103", "Rotativo de carbono"),
        ("PTA4543-2015DPB103", "Deslizante (slider)"),
        # inductors: core attribute
        ("2100LL", "Toroidal"),
        ("SRR1260", "Ferrite blindado"),
        ("RLB0914", "Ferrite sem blindagem (tambor/carretel)"),
        ("B82721", "Choke de modo comum"),
        # semiconductors: category or package
        ("1N4007", "Retificador de uso geral"),
        ("UF4007", "Recuperação rápida / ultrarrápida"),
        ("1N5819", "Schottky"),
        ("1N4733A", "Potência 1,3 W"),
        ("1N5231B", "Potência 500 mW"),
        ("BC547B", "Baixa potência (TO-92, SOT-23, TO-18)"),
        ("BD139", "Média potência (TO-126, TO-225)"),
        ("TIP31CG", "Potência (TO-220, TO-247, D²PAK)"),
        ("TIP122", "Darlington"),
        ("MAC97A6", "Baixa potência (TO-92, SOT-23, TO-18)"),
        # sensors and others
        ("TR10-A", "Termorresistência (Pt100, Pt1000)"),
        ("MAX6675", "CI digital (1-Wire, SPI)"),
        ("LM35DZ", "CI analógico (saída em tensão)"),
        ("SCT-013-000", "Transformador de corrente (TC)"),
        ("ACS712", "Hall integrado (CI com condutor interno)"),
        ("LA 55-P", "Hall malha fechada (compensado)"),
        ("B3F-1000", "Táctil (push-button)"),
        ("219-8LPST", "DIP"),
        ("TLHR5400", "Vermelho"),
        ("64210", "Halógena"),
        ("Arduino Uno R3", "AVR 8 bits (ATmega)"),
    ],
)
def test_group_from_catalogue_data(groups: dict[str, str], part: str, group: str) -> None:
    assert groups[part] == group


def test_part_without_stated_kind_has_no_group() -> None:
    repo = open_repository()
    (rec,) = [r for r in repo.search(category="opamp") if r.part_number == "LM741CP"]
    assert part_group(rec) == NO_GROUP


def test_schematic_picker_lists_parts_grouped() -> None:
    from fastapi.testclient import TestClient

    from circuitos.api.app import app

    with TestClient(app) as client:
        parts = client.get("/api/v1/schematic/parts", params={"kind": "capacitor"}).json()
    labels = [p["group"] for p in parts]
    assert all(labels), "every catalogue capacitor states its dielectric"
    # each group is contiguous (one optgroup per kind) and ceramics come before electrolytics
    firsts = [g for i, g in enumerate(labels) if i == 0 or labels[i - 1] != g]
    assert len(firsts) == len(set(firsts))
    assert labels.index("Cerâmico classe 2 (X7R, X5R, Y5V)") < labels.index(
        "Eletrolítico de alumínio"
    )
