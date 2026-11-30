/**
 * Oscilloscope view: several traces on one or two vertical axes (one per unit), zoom by
 * dragging (double click resets), two measurement cursors (click: A, Shift+click: B) and the
 * shared chart toolbar (full screen, zoom buttons, pan, export).
 */
import { useEffect, useRef } from "react";
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";
import { formatEng } from "../format";
import {
  PlotFrame,
  readoutDigits,
  tickLabels,
  usePlotController,
  xTickSpace,
} from "../components/plotTools";

export const TRACE_COLORS = [
  "#2a7de1",
  "#e5533d",
  "#2fa36b",
  "#9b59d0",
  "#d99a00",
  "#1fa3b5",
  "#c2417e",
  "#6b7a8f",
];

export interface ScopeTrace {
  name: string;
  unit: string;
  x: number[];
  y: (number | null)[];
  color?: string;
  width?: number;
  /** Vector the trace comes from (the legend name may be renamed). */
  key?: string;
  /** Plot (run) the trace comes from, to fetch the detail of a zoomed window. */
  source?: string;
}

export interface Cursors {
  a: number | null;
  b: number | null;
}

interface Props {
  traces: ScopeTrace[];
  xUnit: string;
  xLabel: string;
  xLog?: boolean;
  height?: number;
  cursors: Cursors;
  onCursor: (which: "a" | "b", x: number) => void;
  onZoom?: (range: [number, number] | null) => void;
  /** Shared x range: several scopes zoom together (null: the whole record). */
  xRange?: [number, number] | null;
  /** Base of the file names of the PNG/CSV export. */
  filename?: string;
}

/** Unit as shown on screen (pint spelling → usual notation). */
export function shownUnit(unit: string): string {
  return unit.replace("/Hz^0.5", "/√Hz");
}

function isDecade(v: number): boolean {
  const e = Math.log10(v);
  return Math.abs(e - Math.round(e)) < 1e-6;
}

/** Align traces with different x grids (adaptive transient steps) on one shared x. */
export function align(traces: ScopeTrace[]): uPlot.AlignedData {
  const first = traces[0]!;
  const sameX = traces.every((t) => t.x === first.x);
  if (sameX) return [first.x, ...traces.map((t) => t.y)] as uPlot.AlignedData;
  return uPlot.join(traces.map((t) => [t.x, t.y] as uPlot.AlignedData));
}

export function Scope({
  traces,
  xUnit,
  xLabel,
  xLog = false,
  height = 380,
  cursors,
  onCursor,
  onZoom,
  xRange,
  filename,
}: Props) {
  const el = useRef<HTMLDivElement>(null);
  const tools = usePlotController();
  const plotRef = useRef<uPlot | null>(null);
  const cursorRef = useRef(cursors);
  cursorRef.current = cursors;
  const cb = useRef({ onCursor, onZoom });
  cb.current = { onCursor, onZoom };

  useEffect(() => {
    const host = el.current;
    if (!host || traces.length === 0) return;
    const units = [...new Set(traces.map((t) => t.unit || "1"))].slice(0, 2);
    const drawCursors = (u: uPlot) => {
      const ctx = u.ctx;
      const { top, height: h } = u.bbox;
      for (const [k, color] of [
        ["a", "#e5533d"],
        ["b", "#2fa36b"],
      ] as const) {
        const v = cursorRef.current[k];
        if (v == null) continue;
        const x = u.valToPos(v, "x", true);
        ctx.save();
        ctx.strokeStyle = color;
        ctx.setLineDash([6, 4]);
        ctx.lineWidth = 1.5 * devicePixelRatio;
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x, top + h);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.font = `${12 * devicePixelRatio}px sans-serif`;
        ctx.fillText(k.toUpperCase(), x + 4 * devicePixelRatio, top + 14 * devicePixelRatio);
        ctx.restore();
      }
    };
    const opts: uPlot.Options = {
      width: host.clientWidth,
      height,
      scales: {
        x: { time: false, distr: xLog ? 3 : 1, range: (_u, min, max) => [min, max] },
        ...Object.fromEntries(units.map((u) => [u, { auto: tools.yAuto(u) }])),
      },
      axes: [
        {
          label: `${xLabel} (${xUnit})`,
          stroke: "currentColor",
          grid: { stroke: "rgba(128,128,128,0.2)" },
          values: (_u, splits) => tickLabels(splits, xUnit, (v) => xLog && !isDecade(v)),
          ...(xLog ? {} : { space: xTickSpace(xUnit) }),
        },
        ...units.map((unit, i) => ({
          scale: unit,
          side: i === 0 ? 3 : 1,
          size: Math.max(72, 44 + 7 * shownUnit(unit).length),
          stroke: "currentColor",
          grid: { show: i === 0, stroke: "rgba(128,128,128,0.2)" },
          values: (_u: uPlot, splits: number[]) =>
            tickLabels(splits, unit === "1" ? "" : shownUnit(unit)),
        })),
      ],
      series: [
        {
          label: xLabel,
          value: (u, v) => (v == null ? "—" : formatEng(v, xUnit, readoutDigits(u, "x"))),
        },
        ...traces.map((t, i) => ({
          label: t.name,
          scale: units.includes(t.unit || "1") ? t.unit || "1" : units[0],
          stroke: t.color ?? TRACE_COLORS[i % TRACE_COLORS.length],
          width: t.width ?? 1.5,
          spanGaps: true,
          value: (_u: uPlot, v: number | null) =>
            v == null ? "—" : formatEng(v, shownUnit(t.unit), 4),
        })),
      ],
      cursor: { drag: { x: true, y: false } },
      // many runs (Monte Carlo, STEP): the per-series legend would bury the plot
      legend: { show: traces.length <= 12 },
      plugins: [tools.plugin()],
      hooks: {
        draw: [drawCursors],
        setScale: [
          (u, k) => {
            if (k !== "x") return;
            const min = u.scales.x?.min;
            const max = u.scales.x?.max;
            if (min != null && max != null) cb.current.onZoom?.([min, max]);
          },
        ],
      },
    };
    const plot = new uPlot(opts, align(traces), host);
    plotRef.current = plot;
    let down: [number, number] | null = null;
    const over = plot.over;
    const md = (e: MouseEvent) => (down = [e.clientX, e.clientY]);
    const mu = (e: MouseEvent) => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 3) return;
      const x = plot.posToVal(e.offsetX, "x");
      cb.current.onCursor(e.shiftKey ? "b" : "a", x);
    };
    over.addEventListener("mousedown", md);
    over.addEventListener("mouseup", mu);
    // toolbar, wheel, pan, size; "Restaurar zoom" and double click also clear the shared zoom
    const detach = tools.install(plot, host, height, {
      onReset: () => cb.current.onZoom?.(null),
      units: [xUnit, ...traces.map((t) => (t.unit === "1" ? "" : shownUnit(t.unit)))],
    });
    return () => {
      detach();
      over.removeEventListener("mousedown", md);
      over.removeEventListener("mouseup", mu);
      plot.destroy();
      plotRef.current = null;
    };
  }, [traces, xUnit, xLabel, xLog, height, tools]);

  useEffect(() => {
    plotRef.current?.redraw(false);
  }, [cursors.a, cursors.b]);

  // follow the zoom of the other scopes (the same time axis on every chart)
  useEffect(() => {
    const u = plotRef.current;
    if (!u || xRange === undefined) return;
    const xs = u.data[0];
    const target = xRange ?? (xs.length ? [xs[0]!, xs[xs.length - 1]!] : null);
    if (!target) return;
    const min = u.scales.x?.min;
    const max = u.scales.x?.max;
    const eps = Math.abs(target[1] - target[0]) * 1e-9;
    if (
      min != null &&
      max != null &&
      Math.abs(min - target[0]) <= eps &&
      Math.abs(max - target[1]) <= eps
    )
      return;
    u.setScale("x", { min: target[0], max: target[1] });
  }, [xRange, traces]);

  return (
    <PlotFrame controller={tools} filename={filename ?? "osciloscopio"}>
      <div ref={el} className="signal-plot scope" />
    </PlotFrame>
  );
}

/** Value of a trace at x (linear interpolation; the trace x must be increasing). */
export function valueAt(t: ScopeTrace, x: number): number | null {
  const xs = t.x;
  if (!xs.length || x < xs[0]! || x > xs[xs.length - 1]!) return null;
  let lo = 0;
  let hi = xs.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (xs[mid]! <= x) lo = mid;
    else hi = mid;
  }
  const y0 = t.y[lo];
  const y1 = t.y[hi];
  if (y0 == null || y1 == null) return y0 ?? y1 ?? null;
  const span = xs[hi]! - xs[lo]!;
  return span ? y0 + ((y1 - y0) * (x - xs[lo]!)) / span : y0;
}
