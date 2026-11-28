"""Assembly guide of the free schematic: bill of materials and drawings."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from circuitos.api.app import app
from circuitos.reports.assembly import clean_svg, value_text
from circuitos.schematic.model import Component
from tests.unit.breadboard.circuits import bridge, common_emitter, inverting

SVG = (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">'
    '<rect width="10" height="10" fill="#123456"/></svg>'
)


@pytest.fixture(scope="module")
def client(reviewed_catalogue):
    with TestClient(app) as c:
        app.state.components = reviewed_catalogue
        yield c


def _part_id(client, kind: str, part: str) -> str:
    rows = client.get("/api/v1/schematic/parts", params={"kind": kind, "text": part}).json()
    return str(next(r["id"] for r in rows if r["part_number"] == part))


def _html(client, sch, **svgs) -> str:
    r = client.post(
        "/api/v1/breadboard/assembly-guide.html", json={"schematic": sch.model_dump(), **svgs}
    )
    assert r.status_code == 200, r.text[:300]
    return r.text


def test_value_text_prints_the_values_with_units():
    r = Component(id="r", kind="resistor", ref="R1", x=0, y=0, params={"value": "4.7k"})
    assert value_text(r) == "4,7 kΩ · tol. 5 %"
    c = Component(
        id="c", kind="capacitor", ref="C1", x=0, y=0, params={"value": "470u", "v_rated": "25"}
    )
    assert value_text(c).startswith("470 µF · tensão 25 V")


def test_clean_svg_drops_scripts_and_handlers():
    dirty = '<svg onload="x()"><script>alert(1)</script><a href="javascript:x()"><g/></a></svg>'
    out = clean_svg(dirty)
    assert out is not None
    assert "script" not in out and "onload" not in out and "javascript" not in out
    assert clean_svg("not a drawing") is None


def test_guide_of_a_drawn_circuit_lists_parts_and_drawings(client):
    # the board was never assembled: the guide uses the automatic assembly and says so
    html = _html(client, common_emitter(), schematic_svg=SVG, breadboard_svg=SVG)
    assert "Lista de materiais" in html
    assert "Passo a passo" not in html  # left out at the user's request (2026-11-28)
    assert "montagem automática" in html
    assert "R1, R2" not in html  # different values stay on different lines
    assert "47 kΩ" in html and "amarelo-violeta-vermelho" in html  # RC = 4,7 kΩ, colour code
    assert "#123456" in html  # the drawings sent by the editor
    assert "Instrumentos e fontes de bancada" in html and "Fonte CC" in html


def test_generic_part_names_a_real_part_only_with_the_same_pinout(client):
    html = _html(client, common_emitter())
    # generic NPN drawn E-B-C in a TO-92: the catalogue parts with that datasheet pinout
    row = next(line for line in html.split("<tr>") if "Transistor NPN" in line)
    assert "genérica" in row and "Modelo real" in row
    assert "2N3904" in row
    assert "P2N2222A" not in row  # its pinout is C-B-E, not the drawn one


def test_catalogue_part_shows_manufacturer_and_pinout_source(client):
    html = _html(client, common_emitter(_part_id(client, "npn", "P2N2222A")))
    row = next(line for line in html.split("<tr>") if "Transistor NPN" in line)
    assert "P2N2222A" in row and "onsemi" in row.lower()
    assert "P2N2222A/D" in row and "p. 7" in row


def test_groups_identical_parts_and_lists_the_implicit_supply(client):
    html = _html(client, bridge())
    assert "D1, D2, D3, D4" in html
    html = _html(client, inverting(_part_id(client, "opamp", "LM358P")))
    assert "ALIM" in html and "alimentação dos integrados" in html


def test_pdf_has_the_same_guide(client):
    sch = common_emitter()
    r = client.post(
        "/api/v1/breadboard/assembly-guide.pdf",
        json={"schematic": sch.model_dump(), "schematic_svg": SVG, "breadboard_svg": SVG},
    )
    assert r.status_code == 200 and r.content[:4] == b"%PDF"
    import pymupdf

    with pymupdf.open(stream=r.content, filetype="pdf") as doc:
        text = "".join(p.get_text() for p in doc)
        assert any(p.get_images() for p in doc)  # the drawings went in as images
    assert "Lista de materiais" in text and "Guia de montagem" in text


def test_empty_circuit_is_refused(client):
    from circuitos.schematic.model import Schematic

    r = client.post(
        "/api/v1/breadboard/assembly-guide.html",
        json={"schematic": Schematic(title="vazio").model_dump()},
    )
    assert r.status_code == 422 and "vazio" in r.json()["detail"]


def test_each_line_shows_the_part_alone_with_its_legs(client):
    part = SVG.replace("#123456", "#abcdef")
    html = _html(client, common_emitter(), part_svgs={"Q1": part, "R1": SVG})
    row = next(line for line in html.split("<tr>") if "Transistor NPN" in line)
    assert "#abcdef" in row
    r = client.post(
        "/api/v1/breadboard/assembly-guide.pdf",
        json={"schematic": common_emitter().model_dump(), "part_svgs": {"Q1": part}},
    )
    import pymupdf

    with pymupdf.open(stream=r.content, filetype="pdf") as doc:
        assert doc[0].get_images()  # the drawing of Q1 sits in the table on the first page
