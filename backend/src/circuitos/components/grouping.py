"""Kind of a catalogue part (technology, construction, sensing principle) for part pickers.

The picker of a schematic symbol lists every catalogue part the symbol takes; a flat list
mixes, for a capacitor, ceramic, film, aluminium electrolytic and tantalum parts. This module
puts each part in a group named after its kind, read from what the catalogue already holds
(the ``dieletrico``, ``tecnologia``, ``nucleo``, ``tipo``, ``elemento``, ``principio`` or
``saida`` attribute transcribed from the datasheet, the package and the family). Nothing is
guessed: a part whose data does not name its kind falls in no group (``order`` -1, empty
label) and the picker shows it under "Outros".

Rules are tried in order and the first match wins; the attribute text is tried first and,
only when no rule matches it, the package, family and notes. The group order in the picker is
the rule order of the category.
"""

from __future__ import annotations

import unicodedata
from collections.abc import Mapping
from dataclasses import dataclass

from circuitos.components.models import ComponentRecord
from circuitos.core.units import Q_, format_eng


@dataclass(frozen=True)
class Rule:
    label: str  # pt-BR group name shown in the picker
    keywords: tuple[str, ...]  # any of them (lower case, no accents) in the text


@dataclass(frozen=True)
class PartGroup:
    order: int  # position of the group in the picker; -1 = no group
    label: str


NO_GROUP = PartGroup(-1, "")

# power class of discrete semiconductors, read from the package
_PACKAGE_RULES: tuple[Rule, ...] = (
    Rule(
        "Baixa potência (TO-92, SOT-23, TO-18)",
        ("to-92", "to-226", "sot-23", "sot23", "to-18", "sot54", "sot-323"),
    ),
    Rule("Média potência (TO-126, TO-225)", ("to-126", "to-225", "sot32", "sot82", "to-202")),
    Rule(
        "Potência (TO-220, TO-247, D²PAK)",
        ("to-220", "to-247", "to-3p", "d2pak", "d2-pak", "to-262", "sot78", "to-264"),
    ),
)

# attributes that name the kind of part, per category prefix (first match of the prefix)
_ATTRIBUTES: dict[str, tuple[str, ...]] = {
    "capacitor": ("dieletrico",),
    "resistor.fixed": ("tecnologia",),
    "resistor.variable": ("tipo",),
    "inductor": ("nucleo",),
    "sensor.temperature": ("elemento", "saida"),
    "sensor.current": ("principio",),
    "sensor.magnetic": ("saida",),
    "sensor.pressure": ("saida", "principio"),
    "sensor.proximity": ("saida",),
    "sensor.humidity": ("saida",),
    "switch": ("tipo",),
    "relay.electromechanical": ("contatos",),
    "optoelectronic.led": ("cor",),
    "lamp": ("tecnologia",),
    "magnetic.transformer": ("aplicacao",),
    "board.mcu": ("microcontrolador",),
    "motor.stepper": ("ligacao",),
}

_RULES: dict[str, tuple[Rule, ...]] = {
    "capacitor": (
        Rule("Cerâmico classe 1 (C0G/NP0)", ("c0g", "np0", "classe 1")),
        Rule("Cerâmico classe 2 (X7R, X5R, Y5V)", ("x7r", "x5r", "y5v", "z5u", "classe 2")),
        Rule("Filme de poliéster (MKS/MKT)", ("poliester", "mks", "mkt")),
        Rule("Filme de polipropileno (MKP)", ("polipropileno", "mkp")),
        Rule("Supressão de interferência (classe X/Y)", ("classe x", "supressao")),
        Rule("Eletrolítico de alumínio", ("eletrolitico de aluminio", "aluminum electrolytic")),
        Rule("Tântalo", ("tantalo", "tantalum")),
        Rule("Supercapacitor", ("supercap", "dupla camada")),
    ),
    "resistor.fixed": (
        Rule("Filme de carbono", ("filme de carbono", "carbon film")),
        Rule("Filme metálico", ("filme metalico", "metal film")),
        Rule("Filme espesso (thick film)", ("filme espesso", "thick film")),
        Rule("Óxido metálico", ("oxido metalico", "metal oxide")),
        Rule("Fio enrolado (wirewound)", ("wirewound", "fio enrolado", "fio/liga")),
        Rule("Cimento (alta potência)", ("cimento", "cement")),
        Rule(
            "Shunt para medição de corrente",
            ("shunt", "sensoriamento de corrente", "medicao de corrente", "deteccao de corrente"),
        ),
        Rule("Rede de resistores (SIP/DIP)", ("rede", "network")),
    ),
    "resistor.variable": (
        Rule("Trimpot multivoltas", ("trimpot multivoltas",)),
        Rule("Trimpot de volta única", ("trimpot",)),
        Rule("Multivoltas de precisão", ("multivoltas", "10 voltas")),
        Rule("Deslizante (slider)", ("deslizante",)),
        Rule("Rotativo de precisão", ("precisao", "plastico condutivo")),
        Rule("Rotativo de carbono", ("carbono",)),
        Rule("Rotativo de fio", ("elemento de fio", "wirewound")),
    ),
    "inductor": (
        Rule("Choke de modo comum", ("modo comum", "common mode")),
        Rule("Toroidal", ("toroid",)),
        Rule("Ferrite blindado", ("blindado", "shielded")),
        Rule("Ferrite sem blindagem (tambor/carretel)", ("ferrite",)),
        Rule("Núcleo de ar", ("nucleo de ar", "air core")),
    ),
    "diode": (),  # grouped by category below
    "bjt": (Rule("Darlington", ("darlington",)), *_PACKAGE_RULES),
    "mosfet": _PACKAGE_RULES,
    "jfet": _PACKAGE_RULES,
    "igbt": _PACKAGE_RULES,
    "thyristor": _PACKAGE_RULES,
    "sensor.temperature": (
        Rule("Termorresistência (Pt100, Pt1000)", ("pt100", "pt1000", "pt500", "rtd")),
        Rule("Termopar", ("termopar", "thermocouple")),
        Rule("Termistor NTC", ("ntc",)),
        Rule("Silício (KTY)", ("silicio",)),
        Rule("CI analógico (saída em tensão)", ("ci ",)),
        Rule("CI digital (1-Wire, SPI)", ("digital",)),
    ),
    "sensor.current": (
        Rule(
            "Transformador de corrente (TC)",
            ("transformador de corrente", "usa tc", "tc de", "(tc)"),
        ),
        Rule("Hall malha fechada (compensado)", ("malha fechada", "closed loop")),
        Rule("Hall integrado (CI com condutor interno)", ("condutor",)),
        Rule("Hall malha aberta (módulo)", ("hall",)),
    ),
    "sensor.magnetic": (
        Rule("Hall linear (analógico)", ("linear",)),
        Rule("Dente de engrenagem / quadratura", ("gear tooth", "quadratura")),
        Rule("Industrial (PNP/NPN, 2 ou 3 fios)", ("pnp", "npn", "3 fios", "2 fios")),
        Rule("Chave Hall (coletor aberto)", ("coletor aberto",)),
    ),
    "sensor.pressure": (
        Rule("CI digital (I²C/SPI)", ("i2c", "spi")),
        Rule("Transmissor 4–20 mA", ("4-20", "4 a 20", "4 ... 20", "4...20")),
        Rule("Saída em tensão", ("tensao", "0 a 10 v", "ratiometric")),
    ),
    "sensor.proximity": (
        Rule("Módulo com pulso de eco (TTL)", ("echo", "ttl")),
        Rule("NAMUR (2 fios)", ("namur",)),
        Rule("Saída analógica", ("analogica",)),
        Rule("Saída PNP/NPN (CC, 3 ou 4 fios)", ("pnp", "npn")),
        Rule("Saída a 2 fios (CA/CC)", ("2 fios",)),
    ),
    "sensor.humidity": (
        Rule("Digital I²C/SPI", ("i2c", "spi")),
        Rule("Barramento de um fio (DHT)", ("um fio", "single-bus", "barramento unico")),
    ),
    "switch": (
        Rule("Táctil (push-button)", ("tactil", "tactile")),
        Rule("Microchave (fim de curso)", ("microchave", "basic switch")),
        Rule("Alavanca (toggle)", ("alavanca", "toggle")),
        Rule("Gangorra (rocker)", ("gangorra", "rocker")),
        Rule("DIP", ("dip",)),
        Rule("Deslizante (slide)", ("deslizante",)),
        Rule("Encoder rotativo", ("encoder",)),
    ),
    "relay.electromechanical": (
        Rule("Um contato reversível (SPDT)", ("spdt", "1c", "forma c", "form c")),
        Rule("Dois contatos reversíveis (DPDT)", ("dpdt", "2 co")),
        Rule("Um contato NA (SPST-NO)", ("form a", "spst-no")),
    ),
    "optoelectronic.led": (
        Rule("Infravermelho", ("infravermelho",)),
        Rule("RGB / multicor", ("rgb", "piscante")),
        Rule("Vermelho", ("vermelho",)),
        Rule("Laranja", ("laranja",)),
        Rule("Amarelo", ("amarelo",)),
        Rule("Verde", ("verde",)),
        Rule("Azul", ("azul",)),
        Rule("Branco", ("branco",)),
    ),
    "lamp": (
        Rule("Incandescente comum", ("incandescente",)),
        Rule("Halógena", ("halogena",)),
        Rule("Sinalização automotiva", ("sinalizacao",)),
        Rule("Forno", ("forno",)),
    ),
    "magnetic.transformer": (
        Rule("Força (alimentação)", ("forca",)),
        Rule("Transformador de corrente", ("transformador de corrente",)),
    ),
    "board.mcu": (
        Rule("AVR 8 bits (ATmega)", ("atmega",)),
        Rule("ARM Cortex-M", ("cortex", "rp2040")),
        Rule("DSP TI C2000", ("c2000", "delfino", "tms320")),
    ),
    "motor.stepper": (
        Rule("Bipolar (4 fios)", ("bipolar, 4 fios",)),
        Rule("Vários tipos de ligação", ("unipolar",)),
        Rule("5 fases", ("5 fios", "5 fases")),
    ),
}

# rules tried before the others although shown after them: X/Y capacitors before the film
# they are made of, the special lamps before the plain incandescent one, the digital ICs (a
# thermocouple converter) before the thermocouple, networks and cement resistors before the
# film or wire they are made of
_MATCH_FIRST: dict[str, tuple[str, ...]] = {
    "resistor.fixed": ("Rede de resistores (SIP/DIP)", "Cimento (alta potência)"),
    "capacitor": ("Supressão de interferência (classe X/Y)",),
    "lamp": ("Halógena", "Sinalização automotiva", "Forno"),
    "sensor.temperature": ("CI digital (1-Wire, SPI)",),
}

_SEMICONDUCTORS = ("bjt", "mosfet", "jfet", "igbt", "thyristor")

_DIODE_LABEL: dict[str, str] = {
    "diode.rectifier": "Retificador de uso geral",
    "diode.fast": "Recuperação rápida / ultrarrápida",
    "diode.schottky": "Schottky",
    "diode.signal": "Sinal (comutação rápida)",
}


def _plain(text: str) -> str:
    """Lower case without accents, so "Metálico" and "metalico" match."""
    norm = unicodedata.normalize("NFKD", text)
    return "".join(c for c in norm if not unicodedata.combining(c)).lower()


def _prefix(category: str, table: Mapping[str, object]) -> str | None:
    """Longest key of the table that is the category or a dotted prefix of it."""
    best: str | None = None
    for key in table:
        if (category == key or category.startswith(key + ".")) and (
            best is None or len(key) > len(best)
        ):
            best = key
    return best


def _match(rules: tuple[Rule, ...], text: str, first: tuple[str, ...]) -> PartGroup | None:
    ordered = sorted(range(len(rules)), key=lambda i: rules[i].label not in first)
    for i in ordered:
        if any(k in text for k in rules[i].keywords):
            return PartGroup(i, rules[i].label)
    return None


def _zener_group(rec: ComponentRecord) -> PartGroup:
    """Zeners by the total power dissipation of the datasheet (0,5 W, 1,3 W, 5 W...)."""
    p = rec.parameters.get("Ptot")
    value = None if p is None else next((v for v in (p.max, p.typ) if v is not None), None)
    if p is None or value is None:
        return NO_GROUP
    power = Q_(value, p.unit)
    return PartGroup(round(power.m_as("mW")), f"Potência {format_eng(power)}")


def part_group(rec: ComponentRecord) -> PartGroup:
    """Group of the part in a picker (its kind), or NO_GROUP when its data does not say."""
    cat = rec.category
    if cat in _DIODE_LABEL:
        return PartGroup(list(_DIODE_LABEL).index(cat), _DIODE_LABEL[cat])
    if cat == "diode.zener":
        return _zener_group(rec)
    key = _prefix(cat, _RULES)
    if key is None:
        return NO_GROUP
    rules = _RULES[key]
    first = _MATCH_FIRST.get(key, ())
    everything = _plain(
        " ".join(
            [
                *(str(a.value) for a in rec.attributes.values()),
                rec.package or "",
                rec.family or "",
                rec.part_number,
                *rec.notes,
            ]
        )
    )
    if key in _SEMICONDUCTORS:
        # the package tells the power class; a Darlington is said in the datasheet text
        if key == "bjt" and "darlington" in everything:
            return PartGroup(0, rules[0].label)
        own = rec.package or ""
    else:
        attr_key = _prefix(cat, _ATTRIBUTES)
        names = _ATTRIBUTES[attr_key] if attr_key else ()
        values = [str(rec.attributes[n].value) for n in names if n in rec.attributes]
        own = " ".join([*values, rec.family or ""])
    found = _match(rules, _plain(own), first) if own.strip() else None
    return found or _match(rules, everything, first) or NO_GROUP
