"""Which symbol parameters a catalogue part fixes, and which the user still sets.

A real part placed with a symbol takes some values from its datasheet (rule 1) and leaves the
rest to the schematic: a resistor, capacitor or inductor series takes the tolerance and the
ratings but not the value; a potentiometer takes its resistance but not the wiper position; a
sensor takes its sensitivity but not the measured quantity. The properties panel shows the
first group as read-only datasheet values and keeps the second group editable.

Semiconductor models (diode, BJT, MOSFET, op-amp...) replace the whole parameter set; for
those :func:`fixed_params` returns ``None`` and the panel keeps its own short list.
"""

from __future__ import annotations

from circuitos.components.models import ComponentRecord, Parameter
from circuitos.core.units import Q_, parse_unit
from circuitos.schematic import transformers
from circuitos.schematic.cosim_symbols import COSIM_KINDS, catalogue_value
from circuitos.schematic.library import SYMBOLS
from circuitos.schematic.values import format_value

# symbol parameter -> (record key, SI unit) of the passive series
PASSIVE_VALUE = {"resistor": ("R", "ohm"), "capacitor": ("C", "F"), "inductor": ("L", "H")}
PASSIVE_RATING = {"resistor": ("p_rated", "P_rated", "W"), "capacitor": ("v_rated", "V_rated", "V"),
                  "inductor": ("i_rated", "I_rms", "A")}  # fmt: skip
_TRANSFORMER_4 = {"vp": ("V_pri@2", "V"), "vs": ("V_sec@2", "V"), "sn": ("S_rated", "VA")}


def _single(p: Parameter | None, unit: str) -> float | None:
    """The one value of a parameter (typical, or min = max); None for a range or no value."""
    if p is None:
        return None
    x: float | None = None
    if p.typ is not None and p.min is None and p.max is None:
        x = p.typ
    elif p.min is not None and p.min == p.max:
        x = p.min
    elif p.typ is None and (p.min is None) != (p.max is None):
        x = p.max if p.max is not None else p.min
    if x is None:
        return None
    return float(Q_(float(x), parse_unit(p.unit)).m_as(unit))


def tolerance_range(rec: ComponentRecord) -> tuple[float, float] | None:
    """Tolerance (%) a passive series is sold with: (lowest, highest); None if not stated.

    A single figure (``max: 20``) gives (20, 20); a range (``min: 1, max: 5``) means the series
    is offered in several tolerances, and the schematic picks one inside it."""
    p = rec.parameters.get("tol")
    if p is None:
        return None
    xs = [float(Q_(float(x), parse_unit(p.unit)).m_as("percent"))
          for x in (p.min, p.typ, p.max) if x is not None]  # fmt: skip
    if not xs:
        return None
    return min(xs), max(xs)


def _passive(kind: str, rec: ComponentRecord) -> tuple[dict[str, str], dict[str, str]]:
    fixed: dict[str, str] = {}
    defaults: dict[str, str] = {}
    key, unit = PASSIVE_VALUE[kind]
    nominal = _single(rec.parameters.get(key), unit)
    if nominal is not None:  # a single-value part: start from its value, still editable
        defaults["value"] = format_value(nominal)
    tol = tolerance_range(rec)
    if tol is not None:
        if tol[0] == tol[1]:
            fixed["tol"] = f"{tol[1]:g}"
        else:
            defaults["tol"] = f"{tol[1]:g}"
    name, rkey, runit = PASSIVE_RATING[kind]
    rating = _single(rec.parameters.get(rkey), runit)
    if rating is not None:
        fixed[name] = format_value(rating)
    return fixed, defaults


def _transformer(kind: str, rec: ComponentRecord) -> dict[str, str]:
    if kind == "transformer_1ph_4":
        out = {}
        for name, (key, unit) in _TRANSFORMER_4.items():
            x = _single(rec.parameters.get(key), unit)
            if x is None:
                p = rec.parameters.get(key)
                v = None if p is None else next((y for y in (p.typ, p.max, p.min) if y), None)
                x = None if v is None or p is None else float(Q_(v, parse_unit(p.unit)).m_as(unit))
            if x is not None:
                out[name] = format_value(x)
        return out
    try:
        plate, _ = transformers.catalogue_params(kind, rec, "")
    except transformers.TransformerError:
        return {}
    return {name: format_value(x) for name, x in plate.items()}


_MISSING = "\x00"


def _cosim(kind: str, rec: ComponentRecord) -> dict[str, str]:
    value = catalogue_value(kind, rec, lambda _name: _MISSING)
    out: dict[str, str] = {}
    for d in SYMBOLS[kind].params:
        try:
            v = value(d.name)
        except (ArithmeticError, KeyError, ValueError, TypeError, AttributeError):
            continue  # derived value the record cannot give: the symbol value stays
        if v != _MISSING:
            out[d.name] = v
    return out


def fixed_params(kind: str, rec: ComponentRecord) -> tuple[dict[str, str] | None, dict[str, str]]:
    """(parameters fixed by the datasheet → value, values to start the editable fields with).

    ``None`` for the first item: the part's model replaces the symbol parameters."""
    if kind in PASSIVE_VALUE:
        return _passive(kind, rec)
    if kind in ("transformer_1ph", "transformer_3ph", "transformer_1ph_4", "autotransformer"):
        return _transformer(kind, rec), {}
    if kind in COSIM_KINDS:
        return _cosim(kind, rec), {}
    return None, {}
