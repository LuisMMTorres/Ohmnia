"""Assembly guide of a free schematic: bill of materials and drawings for the bench.

The document a student takes to the bench. It gathers what the system already knows:

* the bill of materials, one line per group of identical parts, with the real part (part
  number, manufacturer, datasheet and page of the pinout) or, for a generic part, the real
  part of reference: a catalogue part whose transcribed pinout is the same as the one drawn on
  the breadboard (rule 1: nothing is guessed, a part is named only when its datasheet pinout
  matches), the reference part of the potentiometers, or a plain statement that there is none;
* the bench instruments and supplies, with their settings;
* beside each line, the part alone as it sits on the board with every leg named, and the
  schematic and the breadboard, as drawn by the editor (SVG sent by the browser);
* the result of the automatic check of the assembly.

Rendered as printable HTML and as PDF (PyMuPDF Story, as the design report).
"""

from __future__ import annotations

import io
import re
import struct
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any

from jinja2 import Environment, FileSystemLoader, select_autoescape

from circuitos.breadboard.check import CheckReport
from circuitos.breadboard.layout import Breadboard
from circuitos.breadboard.packages import PACKAGES, package
from circuitos.breadboard.pinout import Resolved, resolve
from circuitos.breadboard.reference import ALIM, Reference
from circuitos.components.models import ComponentRecord
from circuitos.core.units import format_eng, ureg
from circuitos.schematic.cosim_symbols import POT_REFERENCE, TRIMPOT_REFERENCE, symbol_takes
from circuitos.schematic.library import SYMBOLS, param
from circuitos.schematic.model import Component, Schematic
from circuitos.schematic.values import try_parse

_ENV = Environment(
    loader=FileSystemLoader(Path(__file__).parent / "templates"),
    autoescape=select_autoescape(["html", "j2"]),
)

# parameters printed in the "valor" column, the first one without its name
_KEY_PARAMS: dict[str, tuple[str, ...]] = {
    "resistor": ("value", "tol", "p_rated"),
    "capacitor": ("value", "v_rated", "tol"),
    "inductor": ("value", "i_rated"),
    "potentiometer": ("r",),
    "trimpot": ("r",),
    "vdc": ("dc",),
    "idc": ("dc",),
    "vsin": ("amplitude", "freq", "offset"),
    "isin": ("amplitude", "freq", "offset"),
    "vpulse": ("v1", "v2", "period", "width"),
    "lamp": ("vn", "pn"),
    "led": ("color",),
    "zener": ("vz",),
    "opamp": ("vcc", "vee"),
    "relay": ("vnom",),
}
_UNITS = {"Ω": "ohm", "F": "F", "H": "H", "V": "V", "A": "A", "W": "W", "Hz": "Hz", "s": "s"}
_SHORT = {"tol": "tol.", "p_rated": "P", "v_rated": "tensão", "i_rated": "corrente", "freq": "f"}
# parts whose pinout does not matter (two legs, no polarity): no part of reference is searched
_NON_POLAR = {"resistor", "capacitor", "inductor", "lamp", "tact_switch", "push_nc"}
_REFERENCE_POTS = {"potentiometer": POT_REFERENCE, "trimpot": TRIMPOT_REFERENCE}

Search = Callable[[str], Iterable[ComponentRecord]]


def _quantity(text: str, unit: str) -> str:
    v = try_parse(text)
    if v is None:
        return text
    if unit == "%":
        return f"{v:g} %".replace(".", ",")
    name = _UNITS.get(unit)
    if name is None:
        return f"{v:g} {unit}".replace(".", ",").strip()
    return format_eng(ureg.Quantity(v, name))


def value_text(comp: Component) -> str:
    """The values a buyer needs: ``"10 kΩ · tol. 5 %"``, ``"470 µF · tensão 25 V"``."""
    sym = SYMBOLS.get(comp.kind)
    if sym is None:
        return ""
    out = []
    for i, name in enumerate(_KEY_PARAMS.get(comp.kind, ())):
        try:
            pdef = sym.param(name)
        except KeyError:
            continue
        raw = param(comp, name)
        if not raw:
            continue
        text = _quantity(raw, pdef.unit) if pdef.unit else raw
        out.append(text if i == 0 else f"{_SHORT.get(name, pdef.label.lower())} {text}")
    return " · ".join(out)


@dataclass
class Material:
    designators: list[str]
    kind: str  # symbol label: "Resistor", "Transistor NPN"
    value: str
    part: str  # part number, or "genérica"
    manufacturer: str
    package: str  # package label on the breadboard
    origin: str  # datasheet / generico / sem_pinagem
    pinout: str = ""  # where the pinout comes from (datasheet, page), for catalogue parts
    datasheet: str | None = None
    reference: str = ""  # generic part: the real part of reference, or why there is none
    notes: list[str] = field(default_factory=list)
    drawing: str | None = None  # the part alone as it sits on the board, legs named (SVG)

    @property
    def quantity(self) -> int:
        return len(self.designators)

    @property
    def designator(self) -> str:
        return ", ".join(self.designators)


@dataclass
class Instrument:
    ref: str
    name: str
    setting: str


def _natural(ref: str) -> tuple[str, int, str]:
    m = re.match(r"([A-Za-z_]*)(\d*)(.*)", ref)
    assert m is not None
    return (m.group(1).upper(), int(m.group(2) or 0), m.group(3))


def _source_text(r: Resolved) -> tuple[str, str | None]:
    if r.source is None:
        return "", None
    ds = r.datasheet
    doc = r.source.datasheet_id
    if ds is not None:
        doc = " ".join(x for x in (ds.manufacturer, ds.document_number, ds.revision) if x)
    where = ", ".join(
        x for x in (f"p. {r.source.page}" if r.source.page else "", r.source.location or "") if x
    )
    status = "revisada" if r.status == "revisado" else "transcrita, a revisar"
    text = f"{doc}{f', {where}' if where else ''} ({status})"
    return text, str(ds.url) if ds is not None and ds.url else None


def reference_part(comp: Component, generic: Resolved, search: Search) -> str:
    """Real part of reference of a generic part, named only when its pinout is the drawn one."""
    if comp.kind in _REFERENCE_POTS:
        return (
            f"Desenhado como a peça de referência {_REFERENCE_POTS[comp.kind]} (pinagem do "
            "datasheet): use uma peça da mesma série com o valor do circuito."
        )
    if comp.kind in _NON_POLAR or generic.package is None:
        return ""
    if package(generic.package).style in ("board", "module"):
        return ""  # a development board or a module is drawn as the real board itself
    sym = SYMBOLS.get(comp.kind)
    if sym is None or not sym.catalogue:
        return ""
    drawn = {k: v.lower() for k, v in generic.pinmap.items()}
    same: list[tuple[bool, str]] = []
    others = 0
    for cat in sym.catalogue:
        for rec in search(cat):
            if not symbol_takes(comp.kind, rec):
                continue
            real = resolve(comp, rec)
            if real.origin != "datasheet":
                continue
            others += 1
            if (
                real.package == generic.package
                and {k: v.lower() for k, v in real.pinmap.items()} == drawn
            ):
                src, _ = _source_text(real)
                src = src.removeprefix(f"{rec.manufacturer} ")
                same.append(
                    (not rec.selectable, f"{rec.part_number} da {rec.manufacturer} ({src})")
                )
    if same:
        names = [t for _, t in sorted(same)[:3]]
        return (
            "Peça real com a mesma pinagem do desenho, no catálogo: "
            + "; ".join(names)
            + ". Confira se as especificações atendem ao circuito."
        )
    if others:
        return (
            "Nenhuma peça do catálogo tem exatamente a pinagem desenhada: escolha a peça no "
            "esquemático (Propriedades) para montar pela pinagem do datasheet dela."
        )
    return (
        "Sem peça deste tipo com pinagem transcrita no catálogo: confira a pinagem no datasheet "
        "da peça que for usar."
    )


def materials(
    sch: Schematic,
    ref: Reference,
    records: Mapping[str, ComponentRecord | None],
    search: Search,
) -> tuple[list[Material], list[Instrument], list[str]]:
    """Bill of materials, bench instruments and the parts that do not go to the bench."""
    lines: dict[tuple[str, ...], Material] = {}
    instruments: list[Instrument] = []
    ideal: list[str] = []
    refs_cache: dict[tuple[str, str], str] = {}
    cached: dict[str, list[ComponentRecord]] = {}

    def cached_search(cat: str) -> list[ComponentRecord]:
        if cat not in cached:
            cached[cat] = list(search(cat))
        return cached[cat]

    for comp in sorted(sch.components, key=lambda c: _natural(c.ref)):
        if comp.kind == "ground":
            continue
        r = ref.parts.get(comp.ref)
        if r is None:
            continue
        sym = SYMBOLS.get(comp.kind)
        label = sym.label if sym else comp.kind
        if r.origin == "sem_montagem":
            ideal.append(f"{comp.ref} ({label})")
            continue
        pkg = package(r.package) if r.package in PACKAGES else None
        value = value_text(comp)
        if pkg is not None and pkg.style == "offboard":
            instruments.append(Instrument(comp.ref, r.title or label, value))
            continue
        rec = records.get(comp.ref)
        notes = list(dict.fromkeys(r.notes))
        if r.bands:
            notes.insert(0, "Faixas: " + "-".join(r.bands) + ".")
        pinout, url = _source_text(r)
        reference = ""
        if rec is None:
            key = (comp.kind, value)
            if key not in refs_cache:
                refs_cache[key] = reference_part(comp, r, cached_search)
            reference = refs_cache[key]
        line = Material(
            designators=[comp.ref],
            kind=label,
            value=value,
            part=rec.part_number if rec else "genérica",
            manufacturer=rec.manufacturer if rec else "",
            package=pkg.label if pkg else "",
            origin=r.origin,
            pinout=pinout,
            datasheet=url or (str(rec.datasheets[0].url) if rec and rec.datasheets else None),
            reference=reference,
            notes=notes,
        )
        group = (label, value, line.part, line.manufacturer, line.package, " ".join(notes))
        if group in lines:
            lines[group].designators.append(comp.ref)
        else:
            lines[group] = line
    alim = ref.parts.get(ALIM)
    if alim is not None:
        setting = ", ".join(f"{t}: {v}" for t, v in alim.labels.items() if t != "0")
        instruments.append(Instrument(ALIM, alim.title, setting + " (alimentação dos integrados)"))
    return list(lines.values()), instruments, ideal


_SCRIPT = re.compile(r"<\s*(script|foreignObject)\b.*?<\s*/\s*\1\s*>", re.I | re.S)
_EVENTS = re.compile(r"\s on[a-z]+\s*=\s*(\"[^\"]*\"|'[^']*')", re.I | re.X)
_HREF_JS = re.compile(r"(href\s*=\s*[\"'])\s*javascript:[^\"']*", re.I)


def clean_svg(svg: str | None) -> str | None:
    """The drawing sent by the browser, without scripts or event handlers."""
    if not svg or "<svg" not in svg:
        return None
    s = svg[svg.index("<svg") :]
    s = _SCRIPT.sub("", s)
    s = _EVENTS.sub("", s)
    return _HREF_JS.sub(r"\1#", s)


def context(
    sch: Schematic,
    ref: Reference,
    records: Mapping[str, ComponentRecord | None],
    search: Search,
    bb: Breadboard,
    report: CheckReport,
    *,
    automatic: bool,
    layout_notes: list[str],
    schematic_svg: str | None,
    breadboard_svg: str | None,
    part_svgs: Mapping[str, str] | None = None,
) -> dict[str, Any]:
    mats, instruments, ideal = materials(sch, ref, records, search)
    for m in mats:
        m.drawing = clean_svg((part_svgs or {}).get(m.designators[0]))
    return {
        "title": sch.title or "Circuito",
        "generated": datetime.now().strftime("%d/%m/%Y %H:%M"),
        "materials": mats,
        "total": sum(m.quantity for m in mats),
        "instruments": instruments,
        "ideal": ideal,
        "schematic_svg": clean_svg(schematic_svg),
        "breadboard_svg": clean_svg(breadboard_svg),
        "report": report,
        "automatic": automatic,
        "layout_notes": layout_notes,
        "wires": len(bb.wires),
        "warnings": list(dict.fromkeys(ref.warnings)),
    }


def render_html(ctx: dict[str, Any]) -> str:
    return _ENV.get_template("assembly.html.j2").render(**ctx, pdf=False)


_CSS = """
* { font-family: sans-serif; font-size: 9px; color: #1f2937; }
h1 { font-size: 16px; margin: 0; }
h2 { font-size: 12px; margin-top: 12px; border-bottom: 0.5px solid #9ca3af; }
table { border-collapse: collapse; width: 100%; }
th, td { border: 0.5px solid #d1d5db; padding: 2px 3px; vertical-align: top; }
th { font-weight: bold; border-bottom: 1px solid #9ca3af; }
.muted { color: #6b7280; font-size: 8px; }
.ok { color: #15803d; } .fail { color: #b91c1c; }
.warn { color: #92400e; border-left: 2px solid #d97706; padding: 3px; }
.step { padding: 2px 0; }
.box { border: 0.5px solid #d1d5db; padding: 1px; }
"""


def render_pdf(ctx: dict[str, Any]) -> bytes:
    import pymupdf

    from circuitos.reports.pdf import svg_to_png

    archive = pymupdf.Archive()
    images: dict[str, dict[str, Any] | None] = {}
    for name in ("schematic", "breadboard"):
        svg = ctx[f"{name}_svg"]
        images[name] = None
        if not svg:
            continue
        try:
            png = svg_to_png(svg, dpi=150)
        except Exception:  # an SVG MuPDF cannot read: the PDF says so instead of failing
            continue
        archive.add((png, f"{name}.png"))
        # the text width of the page; a tall drawing is limited to most of the page height
        w_px, h_px = struct.unpack(">II", png[16:24])
        w = 520.0
        h = w * h_px / w_px
        if h > 600:
            w, h = w * 600 / h, 600.0
        images[name] = {"src": f"{name}.png", "width": f"{w:.0f}", "height": f"{h:.0f}"}
    for i, m in enumerate(ctx["materials"]):
        images[f"part{i}"] = None
        if not m.drawing:
            continue
        try:
            png = svg_to_png(m.drawing, dpi=200)
        except Exception:
            continue
        archive.add((png, f"part{i}.png"))
        w_px, h_px = struct.unpack(">II", png[16:24])
        w, h = w_px * 72 / 200, h_px * 72 / 200
        scale = min(1.0, 130 / w, 90 / h)  # fits the column of the table
        images[f"part{i}"] = {
            "src": f"part{i}.png",
            "width": f"{w * scale:.0f}",
            "height": f"{h * scale:.0f}",
        }
    html = _ENV.get_template("assembly.html.j2").render(**ctx, pdf=True, images=images)
    story = pymupdf.Story(html=html, user_css=_CSS, archive=archive)
    buf = io.BytesIO()
    writer = pymupdf.DocumentWriter(buf)
    page = pymupdf.paper_rect("a4")
    where = pymupdf.Rect(page.x0 + 36, page.y0 + 36, page.x1 - 36, page.y1 - 44)
    more = True
    while more:
        device = writer.begin_page(page)
        more, _ = story.place(where)
        story.draw(device)
        writer.end_page()
    writer.close()
    from circuitos.reports.pdf import _number_pages

    return _number_pages(buf.getvalue(), f"Guia de montagem · {ctx['title']}")


__all__ = [
    "Instrument",
    "Material",
    "clean_svg",
    "context",
    "materials",
    "reference_part",
    "render_html",
    "render_pdf",
    "value_text",
]
