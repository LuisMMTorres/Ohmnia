// Breadboard view: the circuit of the schematic assembled on an 830-point breadboard.
import { GLOW_COLORS, type Glow } from "../schematic/symbols";
import {
  MANUAL_SWITCH_KINDS,
  stateDefault,
  switchPosition,
  toggleSwitch,
} from "../schematic/switches";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MouseEvent as ReactMouseEvent } from "react";
import { breadboardApi } from "../api";
import type { Component, Schematic, SymbolDef } from "../schematic/types";
import {
  allHoles,
  BOARD_GAP,
  boardSize,
  COLS,
  holeXY,
  MX,
  MY,
  nearestHole,
  P,
  parseHole,
  placeLegs,
  shift,
  strip,
  WIRE_COLORS,
} from "./geometry";
import type { Orientation } from "./geometry";
import { ScopeMiniature } from "./ScopeMiniature";
import { connectScope } from "./scopeConnections";
import { netAtHole } from "./connections";
import { InstrumentFace } from "./InstrumentFace";
import { supplyAmpsText } from "./instruments";
import { deviceFace } from "./DeviceFaces";
import type { Motion } from "./DeviceFaces";
import { PackageArt, PackagePreview } from "./PackageArt";
import { PartCharacteristics } from "./PartCharacteristics";
import type {
  Breadboard,
  CheckReport,
  PackageSpec,
  PartView,
  PlacedPart,
  ResolveOut,
  Spec,
  Step,
  WireColor,
} from "./types";
import { emptyBreadboard } from "./types";
import { moveLead, moveWire, moveWireEnd, removeWire, replaceWire } from "./wireEdit";

const SIDE_PANELS_KEY = "circuitos.breadboard.sidePanels";

type SidePanels = { left: boolean; right: boolean };

/** Which side panels were left open the last time (both open by default). */
function loadSidePanels(): SidePanels {
  try {
    const raw = localStorage.getItem(SIDE_PANELS_KEY);
    const v = raw ? (JSON.parse(raw) as Partial<SidePanels>) : {};
    return { left: v.left !== false, right: v.right !== false };
  } catch {
    return { left: true, right: true };
  }
}

function saveSidePanels(v: SidePanels): void {
  try {
    localStorage.setItem(SIDE_PANELS_KEY, JSON.stringify(v));
  } catch {
    /* storage unavailable: the choice lasts for this page only */
  }
}

type Pt = [number, number];

type Tool =
  | { kind: "select" }
  | { kind: "scope"; channel: number; terminal: "positive" | "negative" }
  | { kind: "connect"; ref: string; terminal: string }
  | { kind: "place"; ref: string; orient: Orientation }
  | { kind: "lead"; ref: string; legs: Record<string, string> }
  | { kind: "wire"; from: string | null; color: WireColor };

type Sel =
  | { kind: "part"; ref: string }
  | { kind: "wire"; id: string }
  | { kind: "lead"; ref: string; terminal: string }
  | null;

/** A wire being dragged: one end, or the whole wire (from where it was grabbed); or a lead. */
type WireDrag =
  | { kind: "wire"; id: string; end: "a" | "b" | "both"; x0: number; y0: number; moved: boolean }
  | { kind: "lead"; ref: string; terminal: string; x0: number; y0: number; moved: boolean };

interface InstrumentDrag {
  slot: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
  moved: boolean;
}

interface Drag {
  ref: string;
  start: string;
  leg: string | null; // dragging one leg (axial parts) instead of the whole part
}

const ORIGIN_LABEL: Record<PartView["origin"], string> = {
  datasheet: "pinagem do datasheet",
  generico: "genérico",
  sem_pinagem: "sem pinagem",
  sem_montagem: "fora da protoboard",
  implicito: "alimentação",
};
const ORIGIN_CLASS: Record<PartView["origin"], string> = {
  datasheet: "liberado",
  generico: "em_revisao",
  sem_pinagem: "rejeitado",
  sem_montagem: "",
  implicito: "",
};
const ISSUE_LABEL: Record<string, string> = {
  faltando: "Falta ligação",
  sobrando: "Ligação a mais",
  trocada: "Pernas trocadas",
  nao_montado: "Não montado",
  furo: "Furo em conflito",
  fora_do_esquematico: "Fora do esquemático",
  sem_pinagem: "Sem pinagem",
  aviso: "Aviso",
};

interface Props {
  schematic: Schematic;
  onChange: (next: Schematic) => void;
  spec: Spec;
  resolved: ResolveOut | null;
  readOnly?: boolean;
  initialGuide?: Step[];
  /** Shaft speed of each motor after the last simulation (direction of rotation). */
  motion?: Record<string, Motion>;
  /** Parts that would burn in the last simulation, with the reason (tooltip). */
  burnt?: Record<string, string>;
  /** Brightness of each LED after the last simulation. */
  glows?: Record<string, Glow>;
  /** Branch current of each voltage source after the last simulation (A, ngspice sign). */
  supplyCurrents?: Record<string, number>;
  /** A push-button was clicked: the schematic with its new position (simulate it again). */
  onOperate?: (next: Schematic, comp: Component) => void;
  /** Library symbols (defaults of the push-button state). */
  library?: Record<string, SymbolDef>;
}

export function BreadboardView({
  schematic,
  onChange,
  spec,
  resolved,
  readOnly,
  initialGuide,
  motion,
  burnt,
  glows,
  supplyCurrents,
  onOperate,
  library,
}: Props) {
  const bb: Breadboard = schematic.breadboard ?? emptyBreadboard();
  const board = spec.board;
  const pkgs = useMemo(
    () => Object.fromEntries(spec.packages.map((p) => [p.id, p])) as Record<string, PackageSpec>,
    [spec.packages],
  );
  const views = useMemo(
    () =>
      Object.fromEntries((resolved?.parts ?? []).map((p) => [p.ref, p])) as Record<
        string,
        PartView
      >,
    [resolved],
  );
  const [tool, setTool] = useState<Tool>({ kind: "select" });
  const [sel, setSel] = useState<Sel>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  // a bench instrument being dragged: its slot, where it is now and the grab offset
  const [instDrag, setInstDrag] = useState<InstrumentDrag | null>(null);
  // a jumper wire (or an instrument lead) being dragged, and where the pointer is now
  const [wireDrag, setWireDrag] = useState<WireDrag | null>(null);
  const [pointer, setPointer] = useState<Pt | null>(null);
  const [report, setReport] = useState<CheckReport | null>(null);
  const [guide, setGuide] = useState<Step[] | null>(initialGuide ?? null);
  const [mark, setMark] = useState<string[]>([]);
  const [notes, setNotes] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wireColor, setWireColor] = useState<WireColor>("verde");
  const [panels, setPanels] = useState<SidePanels>(loadSidePanels);
  const infoRef = useRef<HTMLElement | null>(null);
  const movedRef = useRef(false); // the last mouse down dragged something (not a plain click)
  const togglePanel = (side: keyof SidePanels) =>
    setPanels((prev) => {
      const next = { ...prev, [side]: !prev[side] };
      saveSidePanels(next);
      return next;
    });
  const [probePositive, setProbePositive] = useState("a1");
  const [probeNegative, setProbeNegative] = useState("0");
  const [probeName, setProbeName] = useState("CH1");
  const [zoom, setZoom] = useState(0.75);
  const svgRef = useRef<SVGSVGElement>(null);
  const size = boardSize(board);
  // channels of one bench supply (same bench_id) share a single front panel
  const slotOf = (ref: string): string =>
    schematic.components.find((c) => c.ref === ref)?.params.bench_id ?? ref;
  const slots = [
    ...new Set(
      bb.parts.filter((p) => pkgs[p.package]?.style === "offboard").map((p) => slotOf(p.ref)),
    ),
  ];
  const instrumentCount = slots.length;
  size.h =
    size.boardH +
    Math.max(1, Math.ceil((instrumentCount + (schematic.bench_scope_channels ? 1 : 0)) / 3)) * 180 +
    40;
  // instruments dragged further down stretch the drawing so they stay reachable
  for (const [, y] of Object.values(bb.instrument_positions ?? {}))
    size.h = Math.max(size.h, y + 200);
  if (instDrag) size.h = Math.max(size.h, instDrag.y + 200);

  const update = useCallback(
    (next: Breadboard) => onChange({ ...schematic, breadboard: next }),
    [onChange, schematic],
  );

  // live check while assembling (debounced)
  const bbKey = JSON.stringify(schematic.breadboard ?? null);
  useEffect(() => {
    if (!schematic.breadboard || !schematic.breadboard.parts.length) {
      setReport(null);
      return;
    }
    const t = setTimeout(() => {
      breadboardApi
        .check(schematic)
        .then((r) => {
          setReport(r);
          setError(null);
        })
        .catch((e: Error) => setError(e.message));
    }, 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bbKey, resolved]);

  const used = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of bb.parts) for (const h of Object.values(p.legs)) m.set(h, p.ref);
    for (const w of bb.wires) {
      m.set(w.a, "fio");
      m.set(w.b, "fio");
    }
    return m;
  }, [bb]);
  const badRefs = useMemo(
    () =>
      new Set(
        (report?.issues ?? [])
          .filter((i) => i.kind !== "aviso" && i.kind !== "sem_pinagem")
          .flatMap((i) => i.refs),
      ),
    [report],
  );

  const toSvg = (e: { clientX: number; clientY: number }): Pt => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return [0, 0];
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    return [p.x, p.y];
  };

  const free = useCallback(
    (holes: string[], except: string | null = null) =>
      holes.every((h) => !used.has(h) || used.get(h) === except),
    [used],
  );

  // ghost of what the current tool or drag would do
  const ghost: PlacedPart | null = useMemo(() => {
    if (!hover) return null;
    if (tool.kind === "place") {
      const pkg = pkgs[views[tool.ref]?.package ?? ""];
      if (!pkg) return null;
      const legs = placeLegs(board, pkg, hover, tool.orient);
      return legs ? { ref: tool.ref, package: pkg.id, legs } : null;
    }
    if (drag) {
      const part = bb.parts.find((p) => p.ref === drag.ref);
      const a = parseHole(board, drag.start);
      const b = parseHole(board, hover);
      if (!part || !a || !b) return null;
      if (drag.leg) return { ...part, legs: { ...part.legs, [drag.leg]: hover } };
      const pkg = pkgs[part.package];
      const dRow = b.row - a.row;
      const dCol =
        pkg?.style === "dip" || pkg?.style === "board"
          ? 0
          : COLS.indexOf(b.col) - COLS.indexOf(a.col);
      const legs: Record<string, string> = {};
      for (const [pin, h] of Object.entries(part.legs)) {
        const shifted = shift(board, h.replace(/^2:/, ""), dRow, dCol);
        const s = shifted && b.board === 2 ? `2:${shifted}` : shifted;
        if (!s) return null;
        legs[pin] = s;
      }
      return { ...part, legs };
    }
    return null;
  }, [hover, tool, drag, bb.parts, board, pkgs, views]);
  const ghostOk = ghost ? free(Object.values(ghost.legs), drag ? drag.ref : null) : false;

  // where the dragged wire or lead would go, and whether the holes there are free
  const wirePreview = useMemo(() => {
    if (!wireDrag?.moved) return null;
    if (wireDrag.kind === "lead") {
      if (!hover) return null;
      return { a: null, b: hover, ok: !!moveLead(bb, wireDrag.ref, wireDrag.terminal, hover) };
    }
    const w = bb.wires.find((x) => x.id === wireDrag.id);
    if (!w) return null;
    if (wireDrag.end === "both") {
      if (!pointer) return null;
      const moved = moveWire(board, bb, w.id, pointer[0] - wireDrag.x0, pointer[1] - wireDrag.y0);
      return moved ? { a: moved.a, b: moved.b, ok: true } : null;
    }
    if (!hover) return null;
    const moved = moveWireEnd(bb, w.id, wireDrag.end, hover);
    const a = wireDrag.end === "a" ? hover : w.a;
    const b = wireDrag.end === "b" ? hover : w.b;
    return { a, b, ok: !!moved };
  }, [wireDrag, hover, pointer, bb, board]);

  const startWireDrag = (e: ReactMouseEvent, d: WireDrag) => {
    if (readOnly || tool.kind !== "select" || e.button !== 0) return;
    setWireDrag(d);
    setPointer([d.x0, d.y0]);
  };

  const onMove = (e: ReactMouseEvent) => {
    const [x, y] = toSvg(e);
    if (wireDrag) {
      setPointer([x, y]);
      if (!wireDrag.moved && Math.hypot(x - wireDrag.x0, y - wireDrag.y0) > 4)
        setWireDrag({ ...wireDrag, moved: true });
    }
    if (instDrag) {
      const nx = Math.min(Math.max(x - instDrag.dx, 8), Math.max(8, size.w - 300));
      const ny = Math.max(y - instDrag.dy, size.boardH + 20);
      if (nx !== instDrag.x || ny !== instDrag.y)
        setInstDrag({ ...instDrag, x: nx, y: ny, moved: true });
      return;
    }
    setHover(nearestHole(board, x, y));
  };

  const onClick = (e: ReactMouseEvent<SVGSVGElement>) => {
    if ((e.target as Element).closest("[data-actuator]")) return; // handled on mouse down
    // the end of a drag (a wire, a lead, a part) is not a click on the board: keep the selection
    if (tool.kind === "select" && movedRef.current) return;
    // a click on a part, wire or instrument selected it on mouse down: keep that selection
    if (tool.kind === "select" && (e.target as Element).closest("[data-bb-item]")) {
      // a plain click on a part or a wire shows its panel (characteristics, Apagar), even
      // with that panel hidden
      if (!movedRef.current && sel && !panels.right) togglePanel("right");
      infoRef.current?.scrollTo({ top: 0 });
      return;
    }
    const hole =
      (e.target as Element).closest("[data-hole]")?.getAttribute("data-hole") ??
      nearestHole(board, ...toSvg(e));
    if (readOnly || !hole) return;
    if (tool.kind === "scope") {
      try {
        if (!resolved) throw new Error("Aguarde o mapeamento das ligações do circuito.");
        onChange(connectScope(schematic, board, resolved, tool.channel, tool.terminal, hole));
        setTool({ kind: "select" });
        setError(null);
      } catch (e) {
        setError((e as Error).message);
      }
      return;
    }
    if (tool.kind === "connect") {
      const part = bb.parts.find((p) => p.ref === tool.ref);
      if (!part) return;
      if (
        !free([hole], part.ref) ||
        Object.entries(part.legs).some(([pin, h]) => pin !== tool.terminal && h === hole)
      ) {
        setError(`O furo ${hole} já está ocupado. Escolha outro furo do mesmo barramento.`);
        return;
      }
      update({
        ...bb,
        parts: bb.parts.map((p) =>
          p.ref === part.ref ? { ...p, legs: { ...p.legs, [tool.terminal]: hole! } } : p,
        ),
      });
      setTool({ kind: "select" });
      setError(null);
      return;
    }
    if (tool.kind === "place") {
      if (ghost && ghostOk) {
        update({ ...bb, parts: [...bb.parts.filter((p) => p.ref !== ghost.ref), ghost] });
        setSel({ kind: "part", ref: ghost.ref });
        setTool({ kind: "select" });
      }
      return;
    }
    if (tool.kind === "lead") {
      const pkg = pkgs[views[tool.ref]?.package ?? ""];
      if (!pkg || !free([hole])) return;
      const terms = pkg.pins.filter((t) => t in (views[tool.ref]?.pinmap ?? {}));
      const legs = { ...tool.legs, [terms[Object.keys(tool.legs).length]!]: hole };
      if (Object.keys(legs).length >= terms.length) {
        update({
          ...bb,
          parts: [
            ...bb.parts.filter((p) => p.ref !== tool.ref),
            { ref: tool.ref, package: pkg.id, legs },
          ],
        });
        setTool({ kind: "select" });
      } else setTool({ ...tool, legs });
      return;
    }
    if (tool.kind === "wire") {
      if (!free([hole])) return;
      if (!tool.from) setTool({ ...tool, from: hole });
      else if (tool.from !== hole) {
        const id = `w${Date.now().toString(36)}`;
        update({ ...bb, wires: [...bb.wires, { id, a: tool.from, b: hole, color: tool.color }] });
        setTool({ ...tool, from: null });
      }
      return;
    }
    setSel(null);
  };

  const onUp = () => {
    movedRef.current = !!(
      instDrag?.moved ||
      wireDrag?.moved ||
      (drag && hover && drag.start !== hover)
    );
    if (wireDrag) {
      if (wireDrag.moved && wirePreview?.ok) {
        if (wireDrag.kind === "lead") {
          const next = moveLead(bb, wireDrag.ref, wireDrag.terminal, wirePreview.b);
          if (next) update(next);
        } else {
          const w = bb.wires.find((x) => x.id === wireDrag.id);
          if (w) update(replaceWire(bb, { ...w, a: wirePreview.a!, b: wirePreview.b }));
        }
      }
      setWireDrag(null);
      setPointer(null);
      return;
    }
    if (instDrag) {
      if (instDrag.moved)
        update({
          ...bb,
          instrument_positions: {
            ...bb.instrument_positions,
            [instDrag.slot]: [Math.round(instDrag.x), Math.round(instDrag.y)],
          },
        });
      setInstDrag(null);
      return;
    }
    if (drag && ghost && ghostOk) {
      update({ ...bb, parts: bb.parts.map((p) => (p.ref === ghost.ref ? ghost : p)) });
    }
    setDrag(null);
  };

  const removeParts = useCallback(
    (refs: string[]) => {
      const gone = new Set(refs);
      update({ ...bb, parts: bb.parts.filter((p) => !gone.has(p.ref)) });
      if (sel?.kind === "part" && gone.has(sel.ref)) setSel(null);
    },
    [bb, sel, update],
  );

  const removeSelected = useCallback(() => {
    if (!sel) return;
    if (sel.kind === "part") update({ ...bb, parts: bb.parts.filter((p) => p.ref !== sel.ref) });
    else update(removeWire(bb, sel));
    setSel(null);
  }, [sel, bb, update]);

  const rotateSelected = useCallback(() => {
    if (sel?.kind !== "part") return;
    const part = bb.parts.find((p) => p.ref === sel.ref);
    const pkg = part && pkgs[part.package];
    if (!part || !pkg || ["dip", "board", "offboard"].includes(pkg.style)) return;
    const a = parseHole(board, part.legs[pkg.pins[0]!] ?? "");
    const b = parseHole(board, part.legs[pkg.pins[1]!] ?? "");
    if (!a || !b) return;
    const orient: Orientation = a.row === b.row ? "h" : "v";
    const legs = placeLegs(board, pkg, part.legs[pkg.pins[0]!]!, orient);
    if (legs && free(Object.values(legs), part.ref))
      update({ ...bb, parts: bb.parts.map((p) => (p.ref === part.ref ? { ...p, legs } : p)) });
  }, [sel, bb, pkgs, board, update, free]);

  useEffect(() => {
    if (readOnly) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "Escape") {
        setTool({ kind: "select" });
        setDrag(null);
        setWireDrag(null);
      } else if (e.key === "Delete" || e.key === "Backspace") removeSelected();
      else if (e.key === "r" || e.key === "R") {
        if (tool.kind === "place") setTool({ ...tool, orient: tool.orient === "h" ? "v" : "h" });
        else rotateSelected();
      } else if (e.key === "w" || e.key === "W")
        setTool({ kind: "wire", from: null, color: wireColor });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [readOnly, tool, removeSelected, rotateSelected, wireColor]);

  const auto = async () => {
    if (bb.parts.length && !window.confirm("Substituir a montagem atual pela automática?")) return;
    setBusy(true);
    try {
      const r = await breadboardApi.auto({ ...schematic, breadboard: null });
      update(r.breadboard);
      setReport(r.report);
      setGuide(r.guide);
      setNotes(r.notes);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const showGuide = async () => {
    try {
      setGuide(await breadboardApi.guide(schematic));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const placed = new Set(bb.parts.map((p) => p.ref));
  const hoverStrip = hover ? strip(board, hover, bb.rails_split) : null;
  const holes = useMemo(() => allHoles(board), [board]);
  const xy = (h: string): Pt => holeXY(board, h);
  const instruments = bb.parts.filter((p) => pkgs[p.package]?.style === "offboard");
  const instrumentAt = (ref: string): Pt => {
    const slot = slotOf(ref);
    if (instDrag?.slot === slot) return [instDrag.x, instDrag.y];
    const at = bb.instrument_positions?.[slot];
    if (at) return at;
    const i = slots.indexOf(slot);
    return [20 + (i % 3) * 320, size.boardH + 24 + Math.floor(i / 3) * 180];
  };
  // terminals of the instruments: where each one sits on its front panel
  const termsOf = (ref: string) =>
    (pkgs[bb.parts.find((q) => q.ref === ref)?.package ?? ""]?.pins ?? []).filter(
      (t) => t in (views[ref]?.pinmap ?? {}),
    );
  const terminalSpot = (ref: string, t: string) => {
    const [bx, by] = instrumentAt(ref);
    const group = instruments.filter((q) => slotOf(q.ref) === slotOf(ref));
    const shared = group.length > 1;
    const face = deviceFace(views[ref]?.kind ?? "");
    const before = group
      .slice(
        0,
        group.findIndex((q) => q.ref === ref),
      )
      .reduce((n, q) => n + termsOf(q.ref).length, 0);
    const n = shared ? group.reduce((m, q) => m + termsOf(q.ref).length, 0) : termsOf(ref).length;
    const i = (shared ? before : 0) + termsOf(ref).indexOf(t);
    const spot = shared ? undefined : face?.terminals[t];
    const tx = spot ? bx + spot.at[0] : bx + 18 + (i * 244) / Math.max(1, n - 1 || 1);
    // generic panels: terminals on the top edge, so that the leads never run over the panel
    const ty = spot ? by + spot.at[1] : by;
    const label: Pt = spot ? [bx + spot.label[0], by + spot.label[1]] : [tx + 10, by - 6];
    return { tx, ty, label, spot: !!spot, vertical: !!spot?.vertical };
  };
  // leads run straight up to a lane in the strip between the boards and the instruments, along
  // it and straight up into their hole; lanes are ordered so that the leads do not cross
  const leadLanes = (() => {
    type L = { key: string; tx: number; hx: number };
    const leads: L[] = [];
    for (const p of instruments)
      for (const t of termsOf(p.ref))
        if (p.legs[t])
          leads.push({
            key: `${p.ref}:${t}`,
            tx: terminalSpot(p.ref, t).tx,
            hx: xy(p.legs[t]!)[0],
          });
    // a must sit above b (smaller y) when b's terminal is under a's run, below when b's hole is
    const above = (a: L, b: L) => {
      const lo = Math.min(a.tx, a.hx);
      const hi = Math.max(a.tx, a.hx);
      return b.tx > lo && b.tx < hi ? 1 : b.hx > lo && b.hx < hi ? -1 : 0;
    };
    const order: L[] = [];
    const rest = [...leads];
    while (rest.length) {
      // next: a lead that no remaining lead must be above of
      const k = rest.findIndex((a) =>
        rest.every((b) => b === a || (above(b, a) !== 1 && above(a, b) !== -1)),
      );
      order.push(...rest.splice(k < 0 ? 0 : k, 1));
    }
    const lanes = new Map<string, number>();
    order.forEach((l, i) =>
      lanes.set(l.key, size.boardH - 24 + (i * 30) / Math.max(1, order.length)),
    );
    return lanes;
  })();
  const startPlacing = (v: PartView) => {
    const pkg = pkgs[v.package ?? ""];
    if (!pkg) return;
    let legs: Record<string, string> | null = pkg.style === "offboard" ? {} : null;
    if (!legs) {
      for (const h of holes.filter((h) => /^(2:)?[a-j]/.test(h))) {
        const candidate = placeLegs(board, pkg, h, "h");
        if (candidate && free(Object.values(candidate))) {
          legs = candidate;
          break;
        }
      }
    }
    if (!legs) {
      setError("Sem espaço livre para este dispositivo.");
      return;
    }
    update({
      ...bb,
      parts: [...bb.parts.filter((p) => p.ref !== v.ref), { ref: v.ref, package: pkg.id, legs }],
    });
    setSel({ kind: "part", ref: v.ref });
    setTool({ kind: "select" });
  };
  const selPart = sel?.kind === "part" ? bb.parts.find((p) => p.ref === sel.ref) : undefined;
  const selView = sel?.kind === "part" ? views[sel.ref] : undefined;
  const selWire = sel?.kind === "wire" ? bb.wires.find((w) => w.id === sel.id) : undefined;
  const leadTerms =
    tool.kind === "lead"
      ? (pkgs[views[tool.ref]?.package ?? ""]?.pins ?? []).filter(
          (t) => t in (views[tool.ref]?.pinmap ?? {}),
        )
      : [];
  const hint =
    tool.kind === "scope"
      ? `CH${tool.channel}: clique no furo da ponteira ${tool.terminal === "positive" ? "+" : "−"}. Esc cancela.`
      : tool.kind === "connect"
        ? `${tool.ref}: clique no furo para conectar o terminal ${tool.terminal === "p" ? "+" : tool.terminal === "n" ? "−" : (views[tool.ref]?.labels[tool.terminal] ?? tool.terminal)}. Esc cancela.`
        : tool.kind === "place"
          ? `Clique no furo da perna 1 de ${tool.ref}${placeHint(pkgs[views[tool.ref]?.package ?? ""])}. R gira, Esc cancela.`
          : tool.kind === "lead"
            ? `${tool.ref}: clique no furo do terminal ${views[tool.ref]?.labels[leadTerms[Object.keys(tool.legs).length] ?? ""] ?? leadTerms[Object.keys(tool.legs).length]}.`
            : tool.kind === "wire"
              ? tool.from
                ? `Fio a partir de ${tool.from}: clique no outro furo. Esc termina.`
                : "Clique no primeiro furo do fio."
              : "Arraste as peças para mover; arraste a perna de um resistor ou diodo para dobrá-la. Del apaga, R gira.";

  const layoutClass = [
    "bb-layout",
    readOnly ? "no-left" : "",
    !readOnly && !panels.left ? "left-hidden" : "",
    !panels.right ? "right-hidden" : "",
  ]
    .filter(Boolean)
    .join(" ");

  // jumper wires, drawn under the parts (as on a real board, a wire runs under a body)
  const renderWire = (w: (typeof bb.wires)[number]) => {
    // flat jumper wire, as pre-cut wires lie on a real board: a straight run, or an L
    // bent at a right angle (along the rows from a, then down the column into b),
    // never a diagonal; the automatic assembly keeps these runs clear of bodies, legs
    // and other wires
    const d = wirePath(xy(w.a), xy(w.b));
    const selected = sel?.kind === "wire" && sel.id === w.id;
    const dragging = wireDrag?.kind === "wire" && wireDrag.id === w.id && wireDrag.moved;
    const grab = (e: ReactMouseEvent, end: "a" | "b" | "both") => {
      if (readOnly) return;
      e.stopPropagation();
      setSel({ kind: "wire", id: w.id });
      const [x0, y0] = toSvg(e);
      startWireDrag(e, { kind: "wire", id: w.id, end, x0, y0, moved: false });
    };
    return (
      <g
        key={w.id}
        data-bb-item={w.id}
        className={readOnly ? undefined : "bb-wire-item"}
        opacity={dragging ? 0.35 : 1}
      >
        {/* a wider, invisible stroke so the thin wire is easy to click */}
        <path d={d} className="bb-wire-hit" onMouseDown={(e) => grab(e, "both")}>
          <title>
            Fio {w.a} → {w.b}: clique para selecionar, arraste para mover
          </title>
        </path>
        <path
          d={d}
          className={`bb-wire${selected ? " selected" : ""}`}
          stroke={WIRE_COLORS[w.color] ?? "#2e8b3c"}
          onMouseDown={(e) => grab(e, "both")}
        />
        {selected &&
          !readOnly &&
          (["a", "b"] as const).map((end) => {
            const [hx, hy] = xy(w[end]);
            return (
              <circle
                key={end}
                cx={hx}
                cy={hy}
                r={5}
                className="bb-wire-end"
                onMouseDown={(e) => grab(e, end)}
              >
                <title>Arraste esta ponta para outro furo ({w[end]})</title>
              </circle>
            );
          })}
      </g>
    );
  };

  return (
    <div className={layoutClass}>
      {!readOnly && !panels.left && (
        <aside className="panel bb-side bb-collapsed" aria-label="Peças do circuito (escondido)">
          <button
            className="secondary small bb-panel-toggle"
            onClick={() => togglePanel("left")}
            title="Mostrar ferramentas e peças"
            aria-label="Mostrar painel de peças"
            aria-expanded={false}
          >
            »<span className="bb-collapsed-label">Peças</span>
          </button>
        </aside>
      )}
      {!readOnly && panels.left && (
        <aside className="panel bb-side" aria-label="Peças do circuito">
          <button
            className="secondary small bb-panel-toggle bb-hide-left"
            onClick={() => togglePanel("left")}
            title="Esconder este painel para a protoboard ganhar espaço"
            aria-expanded={true}
          >
            « Esconder
          </button>
          <div className="tools">
            <button
              className={tool.kind === "select" ? "tool active" : "tool"}
              onClick={() => setTool({ kind: "select" })}
            >
              Selecionar
            </button>
            <button
              className={tool.kind === "wire" ? "tool active" : "tool"}
              onClick={() => setTool({ kind: "wire", from: null, color: wireColor })}
            >
              Fio (W)
            </button>
            <label className="small">
              Cor do fio{" "}
              <select
                value={wireColor}
                onChange={(e) => {
                  const c = e.target.value as WireColor;
                  setWireColor(c);
                  if (tool.kind === "wire") setTool({ ...tool, color: c });
                }}
              >
                {Object.keys(WIRE_COLORS).map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </div>
          <button
            onClick={() => void auto()}
            disabled={busy || !resolved}
            title="Coloca todas as peças já ligadas entre si conforme o esquemático 2D, usando o menor número de fios que encontrar"
          >
            {busy ? "Montando…" : "Montar automaticamente"}
          </button>
          <button
            className="secondary"
            onClick={() => void showGuide()}
            disabled={!bb.parts.length}
          >
            Roteiro de montagem
          </button>
          <button
            className="secondary"
            title="Tira todas as peças da placa e deixa os fios"
            onClick={() =>
              bb.parts.length &&
              window.confirm("Retirar todas as peças da protoboard? Os fios ficam.") &&
              removeParts(bb.parts.map((p) => p.ref))
            }
            disabled={!bb.parts.length}
          >
            Retirar todas as peças
          </button>
          <button
            className="secondary"
            title="Tira peças e fios"
            onClick={() =>
              (bb.parts.length || bb.wires.length) &&
              window.confirm("Apagar a montagem inteira (peças e fios)?") &&
              update(emptyBreadboard())
            }
            disabled={!bb.parts.length && !bb.wires.length}
          >
            Limpar tudo
          </button>
          <label className="small">
            <input
              type="checkbox"
              checked={bb.rails_split}
              onChange={(e) => update({ ...bb, rails_split: e.target.checked })}
            />{" "}
            barramentos cortados ao meio
          </label>
          <h3>Peças</h3>
          {!resolved && <p className="muted small">Lendo as pinagens…</p>}
          <ul className="bb-list">
            {(resolved?.parts ?? [])
              .filter((v) => v.origin !== "sem_montagem")
              .map((v) => (
                <li key={v.ref} className={badRefs.has(v.ref) ? "bad" : ""}>
                  <button className="link" onClick={() => setSel({ kind: "part", ref: v.ref })}>
                    <strong>{v.ref}</strong> <span className="muted">{v.title}</span>
                  </button>
                  <span className={`badge ${ORIGIN_CLASS[v.origin]}`}>
                    {pkgs[v.package ?? ""]?.style === "offboard" && v.origin === "generico"
                      ? "instrumento"
                      : ORIGIN_LABEL[v.origin]}
                  </span>
                  {placed.has(v.ref) ? (
                    <>
                      <span className="small muted"> montado</span>
                      <button
                        className="small secondary"
                        title={`Tirar ${v.ref} da protoboard`}
                        onClick={() => removeParts([v.ref])}
                      >
                        Retirar
                      </button>
                    </>
                  ) : v.package ? (
                    <>
                      <button className="small" onClick={() => startPlacing(v)}>
                        Colocar
                      </button>
                      {pkgs[v.package]?.style !== "offboard" && (
                        <button
                          className="small secondary"
                          title="Siga o ponteiro do mouse e clique no furo do pino 1"
                          onClick={() => {
                            setSel({ kind: "part", ref: v.ref });
                            setTool({ kind: "place", ref: v.ref, orient: "h" });
                          }}
                        >
                          Pelo pino 1
                        </button>
                      )}
                    </>
                  ) : null}
                </li>
              ))}
          </ul>
          {(resolved?.parts ?? []).some((v) => v.origin === "sem_montagem") && (
            <p className="small muted">
              Fora da protoboard (elementos ideais da simulação):{" "}
              {(resolved?.parts ?? [])
                .filter((v) => v.origin === "sem_montagem")
                .map((v) => v.ref)
                .join(", ")}
            </p>
          )}
        </aside>
      )}

      <div className="panel bb-canvas">
        <p className="small muted bb-hint">
          {hint}
          {hover && (
            <span className="bb-hover">
              {" "}
              · furo {hover}
              {used.get(hover) ? ` (${used.get(hover)})` : ""}
            </span>
          )}
        </p>
        <label className="small bb-zoom">
          Zoom{" "}
          <select value={zoom} onChange={(e) => setZoom(Number(e.target.value))}>
            {[0.5, 0.75, 1, 1.3, 1.6, 2, 2.5].map((z) => (
              <option key={z} value={z}>
                {Math.round(z * 100)} %
              </option>
            ))}
          </select>
        </label>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${size.w} ${size.h}`}
          className={`bb-svg${tool.kind !== "select" ? " placing" : ""}`}
          style={{ width: size.w * zoom }}
          onMouseMove={onMove}
          onMouseLeave={() => setHover(null)}
          onClick={onClick}
          onMouseUp={onUp}
          role="img"
          aria-label="Protoboard"
        >
          {[0, BOARD_GAP].map((dy, i) => (
            <g key={dy} transform={`translate(0,${dy})`} className="bb-board-panel">
              <text x={MX} y={18} className="bb-ruler">
                Protoboard {i + 1}
              </text>
              <rect
                x={MX - 28}
                y={6}
                width={size.w - MX + 16}
                height={BOARD_GAP - 26}
                rx={10}
                className="bb-board"
              />
              <rect
                x={MX - 24}
                y={MY + 8.5 * P - 4}
                width={size.w - MX + 8}
                height={8}
                className="bb-channel"
              />
              {(["tp", "tn", "bn", "bp"] as const).map((r) => {
                const y = MY + (board.y[r] ?? 0) * P;
                const off = r === "tp" || r === "bn" ? -P * 0.55 : P * 0.55;
                return (
                  <line
                    key={r}
                    x1={MX - 8}
                    x2={size.w - MX + 8}
                    y1={y + (r === "tp" ? -P * 0.55 : r === "bp" ? P * 0.55 : off * 0)}
                    y2={y + (r === "tp" ? -P * 0.55 : r === "bp" ? P * 0.55 : off * 0)}
                    className={board.rail_polarity[r] === "+" ? "bb-rail-plus" : "bb-rail-minus"}
                  />
                );
              })}
              {[1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 63].map((r) => (
                <text
                  key={r}
                  x={MX + (r - 1) * P}
                  y={MY + 2.15 * P}
                  textAnchor="middle"
                  className="bb-ruler"
                >
                  {r}
                </text>
              ))}
              {"abcdefghij".split("").map((c) => (
                <text
                  key={c}
                  x={MX - 18}
                  y={MY + (board.y[c] ?? 0) * P + 3}
                  textAnchor="middle"
                  className="bb-ruler"
                >
                  {c}
                </text>
              ))}
              {(["tp", "tn", "bn", "bp"] as const).map((r) => (
                <text
                  key={r}
                  x={MX - 18}
                  y={MY + (board.y[r] ?? 0) * P + 3}
                  textAnchor="middle"
                  className="bb-ruler"
                >
                  {board.rail_polarity[r]}
                </text>
              ))}
            </g>
          ))}
          <rect x={8} y={8} width={62} height={MY + 40 * P} rx={8} className="bb-board" />
          <line x1={16} x2={16} y1={MY - 8} y2={MY + 39 * P + 8} className="bb-rail-plus" />
          <line x1={62} x2={62} y1={MY - 8} y2={MY + 39 * P + 8} className="bb-rail-minus" />
          <text x={18} y={19} className="bb-ruler">
            +
          </text>
          <text x={48} y={19} className="bb-ruler">
            −
          </text>
          {holes.map((h) => {
            const [x, y] = xy(h);
            const lit = hoverStrip && strip(board, h, bb.rails_split) === hoverStrip;
            return (
              <rect
                key={h}
                data-hole={h}
                x={x - 3}
                y={y - 3}
                width={6}
                height={6}
                rx={1}
                className={`bb-hole${lit ? " lit" : ""}${h === hover ? " hover" : ""}`}
              />
            );
          })}
          {mark.map((h) => {
            const [x, y] = xy(h);
            return <circle key={`m${h}`} cx={x} cy={y} r={7} className="bb-mark" />;
          })}

          {bb.wires.filter((w) => !(sel?.kind === "wire" && sel.id === w.id)).map(renderWire)}

          {bb.parts.map((p) => {
            const pkg = pkgs[p.package];
            if (!pkg) return null;
            const isGhosted = drag?.ref === p.ref && ghost;
            if (pkg.style === "offboard") {
              const [bx, by] = instrumentAt(p.ref);
              const terms = pkg.pins.filter((t) => t in (views[p.ref]?.pinmap ?? {}));
              const kind = views[p.ref]?.kind ?? "";
              const manual = schematic.components.find(
                (c) => c.ref === p.ref && MANUAL_SWITCH_KINDS.has(c.kind),
              );
              // a multi-channel bench supply: one panel, the terminals of every channel side by side
              const group = instruments.filter((q) => slotOf(q.ref) === slotOf(p.ref));
              const shared = group.length > 1;
              const channel =
                schematic.components.find((c) => c.ref === p.ref)?.params.bench_channel ??
                String(group.indexOf(p) + 1);
              return (
                <g
                  key={p.ref}
                  className={`bb-instrument${sel?.kind === "part" && sel.ref === p.ref ? " selected" : ""}${badRefs.has(p.ref) ? " bad" : ""}${readOnly ? "" : " movable"}`}
                  data-bb-item={p.ref}
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    setSel({ kind: "part", ref: p.ref });
                    // the terminals start a connection; the rest of the panel drags the instrument
                    if (readOnly || tool.kind !== "select" || e.button !== 0) return;
                    if ((e.target as Element).closest('[role="button"]')) return;
                    const [x, y] = toSvg(e);
                    const [ix, iy] = instrumentAt(p.ref);
                    setInstDrag({
                      slot: slotOf(p.ref),
                      x: ix,
                      y: iy,
                      dx: x - ix,
                      dy: y - iy,
                      moved: false,
                    });
                  }}
                >
                  {(!shared || group[0] === p) && (
                    <InstrumentFace
                      x={bx}
                      y={by}
                      title={
                        shared
                          ? `Fonte de bancada · ${group.length} canais (${group.map((q) => q.ref).join(", ")})`
                          : `${p.ref} · ${views[p.ref]?.title ?? pkg.label}`
                      }
                      kind={kind}
                      pressed={
                        manual
                          ? switchPosition(manual, stateDefault(library?.[manual.kind])) ===
                            "pressed"
                          : undefined
                      }
                      onOperate={
                        manual && !readOnly
                          ? () => {
                              const toggled = toggleSwitch(
                                manual,
                                stateDefault(library?.[manual.kind]),
                              );
                              const next = {
                                ...schematic,
                                components: schematic.components.map((c) =>
                                  c.id === toggled.id ? toggled : c,
                                ),
                              };
                              if (onOperate) onOperate(next, toggled);
                              else onChange(next);
                            }
                          : undefined
                      }
                      motion={motion?.[p.ref]}
                      channels={shared ? group.length : 1}
                      readings={(shared ? group : [p]).map((q) => {
                        const v = schematic.components.find((c) => c.ref === q.ref)?.params.dc;
                        const n = v === undefined ? NaN : Number(v);
                        return Number.isFinite(n)
                          ? n.toFixed(Math.abs(n) < 10 ? 2 : 1).replace(".", ",")
                          : "--,--";
                      })}
                      amps={(shared ? group : [p]).map((q) =>
                        supplyAmpsText(supplyCurrents?.[q.ref]),
                      )}
                      terminals={terms.length}
                    />
                  )}
                  {terms.map((t) => {
                    const at = terminalSpot(p.ref, t);
                    const { tx, ty } = at;
                    const spot = at.spot;
                    const [lx, ly] = at.label;
                    const vertical = at.vertical;
                    const [hx, hy] = p.legs[t] ? xy(p.legs[t]!) : [tx, ty + 10];
                    const lane = leadLanes.get(`${p.ref}:${t}`) ?? by - 20;
                    return (
                      <g key={t}>
                        <circle
                          cx={tx}
                          cy={ty}
                          r={spot ? 5.5 : 7}
                          style={{
                            fill: t === "n" ? "#17232f" : "#d32f2f",
                            stroke: "#8496a4",
                            cursor: "pointer",
                          }}
                          role="button"
                          tabIndex={readOnly ? -1 : 0}
                          aria-label={`Conectar terminal ${p.ref}.${t}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!readOnly) setTool({ kind: "connect", ref: p.ref, terminal: t });
                          }}
                          onKeyDown={(e) => {
                            if (!readOnly && (e.key === "Enter" || e.key === " ")) {
                              e.preventDefault();
                              e.stopPropagation();
                              setTool({ kind: "connect", ref: p.ref, terminal: t });
                            }
                          }}
                        >
                          <title>Clique e depois escolha o furo da protoboard</title>
                        </circle>
                        {p.legs[t] &&
                          (() => {
                            const d = `M ${tx} ${ty} V ${lane} H ${hx} V ${hy}`;
                            const selected =
                              sel?.kind === "lead" && sel.ref === p.ref && sel.terminal === t;
                            const grab = (e: ReactMouseEvent) => {
                              if (readOnly) return;
                              e.stopPropagation();
                              setSel({ kind: "lead", ref: p.ref, terminal: t });
                              const [x0, y0] = toSvg(e);
                              startWireDrag(e, {
                                kind: "lead",
                                ref: p.ref,
                                terminal: t,
                                x0,
                                y0,
                                moved: false,
                              });
                            };
                            return (
                              <g className={readOnly ? undefined : "bb-wire-item"}>
                                <path d={d} className="bb-wire-hit" onMouseDown={grab}>
                                  <title>
                                    Cabo {p.ref}.{views[p.ref]?.labels[t] ?? t} → {p.legs[t]}:
                                    clique para selecionar, arraste para outro furo
                                  </title>
                                </path>
                                <path
                                  d={d}
                                  className={`bb-lead-wire${selected ? " selected" : ""}`}
                                  stroke={t === "n" || t === "-" || t === "0" ? "#222" : "#d32f2f"}
                                  onMouseDown={grab}
                                />
                              </g>
                            );
                          })()}
                        <circle
                          cx={hx}
                          cy={hy}
                          r={
                            sel?.kind === "lead" && sel.ref === p.ref && sel.terminal === t ? 5 : 3
                          }
                          className={
                            sel?.kind === "lead" && sel.ref === p.ref && sel.terminal === t
                              ? "bb-clip bb-wire-end"
                              : "bb-clip"
                          }
                          onMouseDown={(e) => {
                            if (readOnly || !p.legs[t]) return;
                            e.stopPropagation();
                            setSel({ kind: "lead", ref: p.ref, terminal: t });
                            const [x0, y0] = toSvg(e);
                            startWireDrag(e, {
                              kind: "lead",
                              ref: p.ref,
                              terminal: t,
                              x0,
                              y0,
                              moved: false,
                            });
                          }}
                        />
                        <text
                          x={lx}
                          y={ly}
                          textAnchor={vertical ? "end" : spot ? "middle" : "start"}
                          transform={vertical ? `rotate(-90 ${lx} ${ly})` : undefined}
                          className="bb-leg-label"
                        >
                          {shared ? `CH${channel} ` : ""}
                          {views[p.ref]?.labels[t] ?? t}
                        </text>
                      </g>
                    );
                  })}
                </g>
              );
            }
            const legs = Object.fromEntries(Object.entries(p.legs).map(([pin, h]) => [pin, xy(h)]));
            const comp = schematic.components.find((c) => c.ref === p.ref);
            const switchState =
              comp && MANUAL_SWITCH_KINDS.has(comp.kind)
                ? switchPosition(comp, stateDefault(library?.[comp.kind])) === "pressed"
                : undefined;
            return (
              <g
                key={p.ref}
                data-bb-item={p.ref}
                className={readOnly ? undefined : "bb-part movable"}
                opacity={isGhosted ? 0.3 : 1}
                onMouseDown={(e) => {
                  if (readOnly) return;
                  e.stopPropagation();
                  if (
                    comp &&
                    switchState !== undefined &&
                    tool.kind === "select" &&
                    (e.target as Element).closest("[data-actuator]")
                  ) {
                    const t = toggleSwitch(comp, stateDefault(library?.[comp.kind]));
                    const next = {
                      ...schematic,
                      components: schematic.components.map((c) => (c.id === t.id ? t : c)),
                    };
                    if (onOperate) onOperate(next, t);
                    else onChange(next);
                    return;
                  }
                  setSel({ kind: "part", ref: p.ref });
                  if (tool.kind !== "select" || e.button !== 0) return;
                  const leg =
                    pkg.style === "axial" && hover
                      ? Object.entries(p.legs).find(([, h]) => h === hover)?.[0]
                      : undefined;
                  // grabbed by the body (over the channel of a chip, say): start from the
                  // nearest leg, so the whole part moves hole by hole with the pointer
                  const [mx, my] = toSvg(e);
                  const start =
                    hover ??
                    Object.values(p.legs).reduce<string | null>((best, h) => {
                      if (!best) return h;
                      const [ax, ay] = xy(h);
                      const [bx2, by2] = xy(best);
                      return Math.hypot(ax - mx, ay - my) < Math.hypot(bx2 - mx, by2 - my)
                        ? h
                        : best;
                    }, null);
                  if (!start) return;
                  setDrag({ ref: p.ref, start, leg: leg ?? null });
                }}
              >
                <PackageArt
                  pkg={pkg}
                  legs={legs}
                  view={views[p.ref]}
                  refName={p.ref}
                  selected={sel?.kind === "part" && sel.ref === p.ref}
                  bad={badRefs.has(p.ref)}
                  showLabels={(sel?.kind === "part" && sel.ref === p.ref) || pkg.style === "inline"}
                  numbersOnly
                  color={GLOW_COLORS[comp?.params.color ?? ""]}
                  glow={glows?.[p.ref]}
                  pressed={switchState}
                />
                {burnt?.[p.ref] && <BurntMark points={Object.values(legs)} title={burnt[p.ref]!} />}
              </g>
            );
          })}

          {!!schematic.bench_scope_channels && (
            <ScopeMiniature
              x={20 + (instruments.length % 3) * 320}
              y={size.boardH + 24 + Math.floor(instruments.length / 3) * 180}
              schematic={schematic}
              board={board}
              readOnly={readOnly}
              onConnect={(channel, terminal) => {
                setSel(null);
                setTool({ kind: "scope", channel, terminal });
              }}
            />
          )}
          {/* the selected wire stays on top, so that its ends can be dragged */}
          {bb.wires.filter((w) => sel?.kind === "wire" && sel.id === w.id).map(renderWire)}
          {wirePreview && wireDrag?.kind === "wire" && wirePreview.a && (
            <path
              d={wirePath(xy(wirePreview.a), xy(wirePreview.b))}
              stroke={WIRE_COLORS[bb.wires.find((x) => x.id === wireDrag.id)?.color ?? ""]}
              className={`bb-wire ghost${wirePreview.ok ? "" : " invalid"}`}
            />
          )}
          {wirePreview && wireDrag?.kind === "lead" && (
            <g className="bb-ghost">
              <circle
                cx={xy(wirePreview.b)[0]}
                cy={xy(wirePreview.b)[1]}
                r={5}
                className={`bb-wire-end${wirePreview.ok ? "" : " invalid"}`}
              />
            </g>
          )}
          {tool.kind === "wire" && tool.from && hover && (
            <path
              d={`M ${xy(tool.from)[0]} ${xy(tool.from)[1]} L ${xy(hover)[0]} ${
                xy(tool.from)[1]
              } L ${xy(hover)[0]} ${xy(hover)[1]}`}
              stroke={WIRE_COLORS[tool.color]}
              className="bb-wire ghost"
            />
          )}
          {ghost && pkgs[ghost.package] && (
            <g className={ghostOk ? "bb-ghost" : "bb-ghost invalid"}>
              <PackageArt
                pkg={pkgs[ghost.package]!}
                legs={Object.fromEntries(
                  Object.entries(ghost.legs).map(([pin, h]) => [pin, xy(h)]),
                )}
                view={views[ghost.ref]}
                refName={ghost.ref}
                showLabels
                numbersOnly
              />
            </g>
          )}
        </svg>
      </div>

      {!panels.right && (
        <aside
          className="panel bb-info bb-collapsed"
          aria-label="Conferência e roteiro (escondido)"
        >
          <button
            className="secondary small bb-panel-toggle"
            onClick={() => togglePanel("right")}
            title="Mostrar ponteiras e conferência"
            aria-label="Mostrar painel de conferência"
            aria-expanded={false}
          >
            «<span className="bb-collapsed-label">Conferência</span>
          </button>
        </aside>
      )}
      {panels.right && (
        <aside ref={infoRef} className="panel bb-info" aria-label="Conferência e roteiro">
          <button
            className="secondary small bb-panel-toggle bb-hide-right"
            onClick={() => togglePanel("right")}
            title="Esconder este painel para a protoboard ganhar espaço"
            aria-expanded={true}
          >
            Esconder »
          </button>
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          {notes.map((n) => (
            <p key={n} className="note small">
              {n}
            </p>
          ))}
          {selPart && selView && (
            <div className="bb-selected">
              <h3>
                {selPart.ref} <span className="muted small">{selView.title}</span>
              </h3>
              {pkgs[selPart.package] && (
                <PackagePreview pkg={pkgs[selPart.package]!} view={selView} />
              )}
              {pkgs[selPart.package] && (
                <PinTable view={selView} pins={pkgs[selPart.package]!.pins} />
              )}
              <PinoutSource view={selView} />
              <PartCharacteristics
                comp={schematic.components.find((c) => c.ref === selPart.ref)}
                def={(() => {
                  const k = schematic.components.find((c) => c.ref === selPart.ref)?.kind;
                  return k ? library?.[k] : undefined;
                })()}
              />
              {!readOnly && (
                <fieldset className="terminal-connections">
                  <legend>Terminais do dispositivo</legend>
                  {(pkgs[selPart.package]?.pins ?? [])
                    .filter((pin) => pin in selView.pinmap)
                    .map((pin) => (
                      <label key={pin}>
                        {selView.labels[pin] ?? pin}
                        <select
                          aria-label={`Terminal ${selPart.ref}.${pin}`}
                          value={selPart.legs[pin] ?? ""}
                          onChange={(e) => {
                            const legs = { ...selPart.legs };
                            if (e.target.value) legs[pin] = e.target.value;
                            else delete legs[pin];
                            update({
                              ...bb,
                              parts: bb.parts.map((p) =>
                                p.ref === selPart.ref ? { ...p, legs } : p,
                              ),
                            });
                          }}
                        >
                          <option value="">Desconectado</option>
                          {holes.map((h) => (
                            <option
                              key={h}
                              value={h}
                              disabled={used.has(h) && used.get(h) !== selPart.ref}
                            >
                              {h}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                </fieldset>
              )}

              {!readOnly && (
                <div className="row">
                  <button className="secondary small" onClick={rotateSelected}>
                    Girar (R)
                  </button>
                  <button className="secondary small" onClick={removeSelected}>
                    Retirar
                  </button>
                </div>
              )}
            </div>
          )}
          {selWire && !readOnly && (
            <div className="bb-selected">
              <h3>
                Fio{" "}
                <span className="muted small">
                  {selWire.a} → {selWire.b}
                </span>
              </h3>
              <p className="small muted">
                Arraste o fio para levá-lo a outro lugar, ou arraste uma das pontas (bolinhas) para
                outro furo. A conferência e a simulação passam a usar a nova ligação.
              </p>
              <label className="small">
                Cor{" "}
                <select
                  value={selWire.color}
                  onChange={(e) =>
                    update(replaceWire(bb, { ...selWire, color: e.target.value as WireColor }))
                  }
                >
                  {Object.keys(WIRE_COLORS).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <div className="row">
                <button className="secondary small" onClick={removeSelected}>
                  Apagar fio (Delete)
                </button>
              </div>
            </div>
          )}
          {sel?.kind === "lead" && !readOnly && (
            <div className="bb-selected">
              <h3>
                Cabo {sel.ref}.{views[sel.ref]?.labels[sel.terminal] ?? sel.terminal}{" "}
                <span className="muted small">
                  → {bb.parts.find((p) => p.ref === sel.ref)?.legs[sel.terminal] ?? "—"}
                </span>
              </h3>
              <p className="small muted">
                Arraste o cabo (ou a garra na ponta) para outro furo da protoboard.
              </p>
              <div className="row">
                <button className="secondary small" onClick={removeSelected}>
                  Desconectar cabo (Delete)
                </button>
              </div>
            </div>
          )}
          {!readOnly && !schematic.bench_scope_channels && (
            <fieldset className="scope-probe-connections">
              <legend>Ponteiras do osciloscópio</legend>
              <label>
                Nome do canal
                <input value={probeName} onChange={(e) => setProbeName(e.target.value)} />
              </label>
              <label>
                Ponteira +
                <select value={probePositive} onChange={(e) => setProbePositive(e.target.value)}>
                  {holes.map((h) => (
                    <option key={h}>{h}</option>
                  ))}
                </select>
              </label>
              <label>
                Referência −
                <select value={probeNegative} onChange={(e) => setProbeNegative(e.target.value)}>
                  <option value="0">Terra do circuito (0)</option>
                  {holes.map((h) => (
                    <option key={h}>{h}</option>
                  ))}
                </select>
              </label>
              <button
                disabled={!resolved || !probeName.trim()}
                onClick={() => {
                  try {
                    if (!resolved) return;
                    const positive = netAtHole(board, bb, resolved, probePositive);
                    const negative =
                      probeNegative === "0" ? "0" : netAtHole(board, bb, resolved, probeNegative);
                    const name = probeName.trim();
                    if (schematic.probes.some((p) => p.name?.toLowerCase() === name.toLowerCase()))
                      throw new Error("Já existe uma ponteira com esse nome.");
                    onChange({
                      ...schematic,
                      probes: [
                        ...schematic.probes,
                        {
                          id: `scope${Date.now()}`,
                          name,
                          kind: "vdiff",
                          target: { net: positive },
                          reference: { net: negative },
                        },
                      ],
                    });
                    setError(null);
                  } catch (e) {
                    setError((e as Error).message);
                  }
                }}
              >
                Conectar ponteira
              </button>
              <p className="small muted">
                O sinal segue os fios e barramentos da montagem atual. Simule novamente após mudar a
                ligação.
              </p>
            </fieldset>
          )}
          <h3>Conferência com o esquemático</h3>
          {!report ? (
            <p className="small muted">
              Monte as peças (ou use a montagem automática): a conferência roda a cada mudança.
            </p>
          ) : (
            <>
              <p className={report.ok ? "bb-ok" : "bb-fail"}>{report.summary}</p>
              <ul className="bb-issues">
                {report.issues.map((i, k) => (
                  <li
                    key={k}
                    className={`issue-${i.kind} clickable`}
                    role="button"
                    tabIndex={0}
                    onClick={() => setMark(i.holes)}
                    title="Mostrar na protoboard"
                  >
                    <strong>{ISSUE_LABEL[i.kind]}:</strong> {i.message}
                  </li>
                ))}
              </ul>
            </>
          )}
          {guide && (
            <>
              <h3>Roteiro de montagem</h3>
              {guide
                .filter((s) => !/^\d+\./.test(s.text))
                .map((s) => (
                  <p key={s.text} className="small muted">
                    {s.text}
                  </p>
                ))}
              <ol className="bb-guide">
                {guide
                  .filter((s) => /^\d+\./.test(s.text))
                  .map((s, k) => (
                    <li
                      key={k}
                      className="clickable"
                      role="button"
                      tabIndex={0}
                      onClick={() => setMark(s.holes)}
                    >
                      {s.text.replace(/^\d+\.\s*/, "")}
                    </li>
                  ))}
              </ol>
            </>
          )}
        </aside>
      )}
    </div>
  );
}

/** A flat jumper: straight, or an L along the row from a and then down the column into b. */
function wirePath([ax, ay]: Pt, [bx, by]: Pt): string {
  return ax === bx || ay === by
    ? `M ${ax} ${ay} L ${bx} ${by}`
    : `M ${ax} ${ay} L ${bx} ${ay} L ${bx} ${by}`;
}

function placeHint(pkg: PackageSpec | undefined): string {
  if (pkg?.style === "dip") return " (coluna f, abaixo da canaleta)";
  if (pkg?.style === "board")
    return ` (coluna ${pkg.cols?.[0] ?? "h"}; a outra barra de pinos fica na coluna ${pkg.cols?.[1] ?? "c"})`;
  return "";
}

/** Where the pinout came from: datasheet page, generic labels or missing. */
/** Number and name of each leg, as in the datasheet (shown under the package drawing). */
export function PinTable({ view, pins }: { view: PartView; pins: readonly string[] }) {
  const rows = pins.filter((p) => view.labels[p] && view.labels[p] !== p);
  if (!rows.length) return null;
  return (
    <table className="params small bb-pin-table">
      <tbody>
        {rows.map((p) => (
          <tr key={p}>
            <td>{/^\d+$/.test(p) ? `pino ${p}` : p}</td>
            <td>{view.labels[p]}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function PinoutSource({ view }: { view: PartView }) {
  return (
    <div className="small">
      {view.origin === "datasheet" && view.source && (
        <p>
          Pinagem: {view.source.document}
          {view.source.page ? `, p. ${view.source.page}` : ""}
          {view.source.location ? ` (${view.source.location})` : ""}
          {view.source.url && (
            <>
              {" "}
              ·{" "}
              <a href={view.source.url} target="_blank" rel="noreferrer">
                datasheet
              </a>
            </>
          )}
          .{" "}
          <span className={`badge ${view.status === "revisado" ? "liberado" : "em_revisao"}`}>
            {view.status}
          </span>
        </p>
      )}
      {view.notes.map((n) => (
        <p key={n} className="muted">
          {n}
        </p>
      ))}
    </div>
  );
}

/** Scorch mark over a part that would burn: dark smudge over its legs and a red label. */
function BurntMark({ points, title }: { points: Pt[]; title: string }) {
  if (!points.length) return null;
  const xs = points.map((q) => q[0]);
  const ys = points.map((q) => q[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const rx = (Math.max(...xs) - Math.min(...xs)) / 2 + 12;
  const ry = (Math.max(...ys) - Math.min(...ys)) / 2 + 12;
  return (
    <g className="bb-burnt" pointerEvents="none">
      <title>{title}</title>
      <ellipse cx={cx} cy={cy - 6} rx={rx} ry={ry} className="bb-burnt-scorch" />
      <text x={cx} y={cy - ry - 10} textAnchor="middle" className="bb-burnt-label">
        QUEIMADO
      </text>
    </g>
  );
}
