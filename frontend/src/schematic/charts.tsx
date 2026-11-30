/**
 * Result charts: XY curves and spectrum stems (uPlot, with the shared zoom/full-screen toolbar)
 * and histograms (SVG); engineering tick labels.
 */
import { useEffect, useRef } from "react";
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";
import {
  PlotController,
  PlotFrame,
  readoutDigits,
  tickLabels,
  usePlotController,
  xTickSpace,
} from "../components/plotTools";
import { formatEng } from "../format";
import { TRACE_COLORS } from "./Scope";

const W = 720;
const H = 340;
const M = { l: 72, r: 16, t: 14, b: 42 };

function ticks(min: number, max: number, n = 6): number[] {
  if (!(max > min)) return [min];
  const raw = (max - min) / n;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) out.push(v);
  return out;
}

function frame(
  xr: [number, number],
  yr: [number, number],
  xUnit: string,
  yUnit: string,
  xLabel: string,
  yLabel: string,
) {
  const sx = (x: number) => M.l + ((x - xr[0]) / (xr[1] - xr[0] || 1)) * (W - M.l - M.r);
  const sy = (y: number) => H - M.b - ((y - yr[0]) / (yr[1] - yr[0] || 1)) * (H - M.t - M.b);
  const axes = (
    <g className="chart-axes">
      {ticks(xr[0], xr[1]).map((v) => (
        <g key={`x${v}`}>
          <line x1={sx(v)} x2={sx(v)} y1={M.t} y2={H - M.b} className="grid" />
          <text x={sx(v)} y={H - M.b + 16} textAnchor="middle">
            {formatEng(v, xUnit, 3)}
          </text>
        </g>
      ))}
      {ticks(yr[0], yr[1]).map((v) => (
        <g key={`y${v}`}>
          <line x1={M.l} x2={W - M.r} y1={sy(v)} y2={sy(v)} className="grid" />
          <text x={M.l - 6} y={sy(v) + 4} textAnchor="end">
            {formatEng(v, yUnit, 3)}
          </text>
        </g>
      ))}
      <rect x={M.l} y={M.t} width={W - M.l - M.r} height={H - M.t - M.b} className="box" />
      <text x={(W + M.l) / 2} y={H - 6} textAnchor="middle">
        {xLabel}
      </text>
      <text
        x={14}
        y={(H - M.b) / 2}
        transform={`rotate(-90 14 ${(H - M.b) / 2})`}
        textAnchor="middle"
      >
        {yLabel}
      </text>
    </g>
  );
  return { sx, sy, axes };
}

export interface XYCurve {
  name: string;
  x: number[];
  y: number[];
}

/** Line through the points in their own order (XY curves may go back and forth in x). */
const xyPath: uPlot.Series.PathBuilder = (u, sidx) => {
  const facet = (u.data as unknown as (number[][] | null)[])[sidx];
  const stroke = new Path2D();
  if (facet) {
    const [xs = [], ys = []] = facet;
    let pen = false;
    for (let k = 0; k < xs.length; k++) {
      const x = xs[k];
      const y = ys[k];
      if (x == null || y == null || !Number.isFinite(x) || !Number.isFinite(y)) {
        pen = false;
        continue;
      }
      const px = u.valToPos(x, "x", true);
      const py = u.valToPos(y, "y", true);
      if (pen) stroke.lineTo(px, py);
      else stroke.moveTo(px, py);
      pen = true;
    }
  }
  return { stroke };
};

/** Vertical stems from zero to each value (spectrum lines). */
const stemPath: uPlot.Series.PathBuilder = (u, sidx, i0, i1) => {
  const xs = u.data[0] as ArrayLike<number>;
  const ys = u.data[sidx] as ArrayLike<number | null>;
  const stroke = new Path2D();
  const { top, height } = u.bbox;
  const clamp = (p: number) => Math.min(top + height, Math.max(top, p));
  const base = clamp(u.valToPos(0, "y", true));
  for (let i = i0; i <= i1; i++) {
    const y = ys[i];
    if (y == null) continue;
    const px = u.valToPos(xs[i]!, "x", true);
    stroke.moveTo(px, base);
    stroke.lineTo(px, clamp(u.valToPos(y, "y", true)));
  }
  return { stroke };
};

function axesFor(xUnit: string, yUnit: string, xLabel: string, yLabel: string): uPlot.Axis[] {
  return [
    {
      label: xLabel,
      stroke: "currentColor",
      grid: { stroke: "rgba(128,128,128,0.2)" },
      values: (_u, splits) => tickLabels(splits, xUnit),
      space: xTickSpace(xUnit),
    },
    {
      label: yLabel,
      size: 72,
      stroke: "currentColor",
      grid: { stroke: "rgba(128,128,128,0.2)" },
      values: (_u, splits) => tickLabels(splits, yUnit),
    },
  ];
}

/** Host element of a uPlot chart with the shared toolbar (zoom, full screen, export). */
function useUPlot(
  build: (tools: PlotController, width: number) => [uPlot.Options, uPlot.AlignedData],
  deps: unknown[],
  height: number,
  units: string[],
) {
  const el = useRef<HTMLDivElement>(null);
  const tools = usePlotController();
  useEffect(() => {
    const host = el.current;
    if (!host) return;
    const [opts, data] = build(tools, host.clientWidth);
    const plot = new uPlot(opts, data, host);
    const detach = tools.install(plot, host, height, { units });
    return () => {
      detach();
      plot.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, height]);
  return { el, tools };
}

export function XYPlot({
  curves,
  xUnit,
  yUnit,
  xLabel,
  yLabel,
  height = 340,
}: {
  curves: XYCurve[];
  xUnit: string;
  yUnit: string;
  xLabel: string;
  yLabel: string;
  height?: number;
}) {
  const { el, tools } = useUPlot(
    (t, width) => [
      {
        mode: 2,
        width,
        height,
        scales: { x: { time: false }, y: { auto: t.yAuto("y") } },
        axes: axesFor(xUnit, yUnit, xLabel, yLabel),
        series: [
          {},
          ...curves.map((c, i) => ({
            label: c.name,
            stroke: TRACE_COLORS[i % TRACE_COLORS.length],
            width: 1.4,
            paths: xyPath,
            points: { show: false },
          })),
        ],
        cursor: { drag: { x: true, y: false } },
        legend: { show: curves.length <= 12, live: false },
        plugins: [t.plugin()],
      },
      [null, ...curves.map((c) => [c.x, c.y])] as unknown as uPlot.AlignedData,
    ],
    [curves, xUnit, yUnit, xLabel, yLabel],
    height,
    [xUnit, yUnit],
  );
  return (
    <PlotFrame controller={tools} filename="curva-xy">
      <div ref={el} className="signal-plot" />
    </PlotFrame>
  );
}

export function StemPlot({
  x,
  y,
  xUnit,
  yUnit,
  marks = [],
  height = 340,
}: {
  x: number[];
  y: number[];
  xUnit: string;
  yUnit: string;
  marks?: number[];
  height?: number;
}) {
  const { el, tools } = useUPlot(
    (t, width) => {
      const top = Math.max(...y, 1e-30);
      const markSet = new Set(marks.map((m) => Math.round(m)));
      // lines under 10⁻⁴ of the largest one are noise floor: not drawn
      const shown = y.map((v) => (v > top * 1e-4 ? v : null));
      const harmonic = shown.map((v, k) => (markSet.has(Math.round(x[k]!)) ? v : null));
      const other = shown.map((v, k) => (markSet.has(Math.round(x[k]!)) ? null : v));
      const value = (_u: uPlot, v: number | null) => (v == null ? "—" : formatEng(v, yUnit, 4));
      return [
        {
          width,
          height,
          scales: {
            x: { time: false, range: (_u, min, max) => [Math.min(0, min), max] },
            y: { auto: t.yAuto("y"), range: (_u, _min, max) => [0, (max || 1e-30) * 1.08] },
          },
          axes: axesFor(xUnit, yUnit, "frequência", "amplitude (pico)"),
          series: [
            {
              label: "f",
              value: (u, v) => (v == null ? "—" : formatEng(v, xUnit, readoutDigits(u, "x"))),
            },
            {
              label: "harmônicas",
              stroke: TRACE_COLORS[1],
              width: 1.5,
              paths: stemPath,
              points: { show: false },
              value,
            },
            {
              label: "demais linhas",
              stroke: TRACE_COLORS[0],
              width: 1.5,
              paths: stemPath,
              points: { show: false },
              value,
            },
          ],
          cursor: { drag: { x: true, y: false } },
          plugins: [t.plugin()],
        },
        [x, harmonic, other] as uPlot.AlignedData,
      ];
    },
    [x, y, xUnit, yUnit, marks],
    height,
    [xUnit, yUnit, yUnit],
  );
  return (
    <PlotFrame controller={tools} filename="espectro">
      <div ref={el} className="signal-plot" />
    </PlotFrame>
  );
}

export function Histogram({
  edges,
  counts,
  unit,
  nominal,
  label,
}: {
  edges: number[];
  counts: number[];
  unit: string;
  nominal: number | null;
  label: string;
}) {
  const xr: [number, number] = [edges[0] ?? 0, edges[edges.length - 1] ?? 1];
  const yr: [number, number] = [0, Math.max(...counts, 1) * 1.1];
  const { sx, sy, axes } = frame(xr, yr, unit, "", label, "execuções");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="Histograma">
      {axes}
      {counts.map((n, k) => (
        <rect
          key={k}
          x={sx(edges[k]!) + 1}
          y={sy(n)}
          width={Math.max(sx(edges[k + 1]!) - sx(edges[k]!) - 2, 1)}
          height={sy(0) - sy(n)}
          fill={TRACE_COLORS[0]}
          opacity={0.75}
        />
      ))}
      {nominal != null && (
        <line
          x1={sx(nominal)}
          x2={sx(nominal)}
          y1={M.t}
          y2={H - M.b}
          stroke={TRACE_COLORS[1]}
          strokeDasharray="6 4"
          strokeWidth={1.5}
        />
      )}
    </svg>
  );
}
