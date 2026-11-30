import { useEffect, useRef } from "react";
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";
import { formatEng } from "../format";
import { PlotFrame, readoutDigits, tickLabels, usePlotController, xTickSpace } from "./plotTools";

export interface Trace {
  name: string;
  unit: string;
  values: (number | null)[];
  /** Draw markers only (e.g. datasheet points), no line. */
  points?: boolean;
  /** Dash pattern of the line, in pixels (e.g. [6, 4]). */
  dash?: number[];
  /** Colour of the line (default: next colour of the palette). */
  color?: string;
  /** Line width in pixels (default 1,5). */
  width?: number;
}

interface Props {
  x: number[];
  xUnit: string;
  xLabel: string;
  xLog?: boolean;
  yLog?: boolean;
  traces: Trace[];
  height?: number;
  /** Fixed range of the (first) vertical scale; default: automatic. */
  yRange?: [number, number];
  /** Base of the file names of the PNG/CSV export. */
  filename?: string;
}

// Categorical palette with good contrast on light and dark backgrounds.
function isDecade(v: number): boolean {
  const e = Math.log10(v);
  return Math.abs(e - Math.round(e)) < 1e-6;
}

export const COLORS = ["#2a7de1", "#e5533d", "#2fa36b", "#9b59d0", "#d99a00", "#1fa3b5", "#c2417e"];

export function SignalPlot({
  x,
  xUnit,
  xLabel,
  xLog = false,
  yLog = false,
  traces,
  height = 360,
  yRange,
  filename,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const tools = usePlotController();

  useEffect(() => {
    const el = container.current;
    if (!el || traces.length === 0) return;
    const units = [...new Set(traces.map((t) => t.unit))];
    const opts: uPlot.Options = {
      width: el.clientWidth,
      height,
      scales: {
        ...Object.fromEntries(
          [...new Set(traces.map((t) => t.unit || "1"))].map((u, i) => [
            u,
            {
              distr: yLog ? 3 : 1,
              auto: tools.yAuto(u),
              ...(i === 0 && yRange ? { range: () => yRange as uPlot.Range.MinMax } : {}),
            },
          ]),
        ),
        x: {
          time: false,
          distr: xLog ? 3 : 1,
          // Exact data range: uPlot would otherwise round a log axis out to whole decades.
          range: (_u, min, max) => [min, max],
        },
      },
      axes: [
        {
          label: `${xLabel} (${xUnit})`,
          stroke: "currentColor",
          grid: { stroke: "rgba(128,128,128,0.2)" },
          // On log axes, label only whole decades (uPlot passes null for unlabelled ticks).
          // On log axes, label only whole decades; digits grow with the zoom so ticks differ.
          values: (_u, splits) => tickLabels(splits, xUnit, (v) => xLog && !isDecade(v)),
          ...(xLog ? {} : { space: xTickSpace(xUnit) }),
        },
        ...units.map((unit, i) => ({
          scale: unit || "1",
          side: i === 0 ? 3 : 1,
          size: 70,
          stroke: "currentColor",
          grid: { show: i === 0, stroke: "rgba(128,128,128,0.2)" },
          values: (_u: uPlot, splits: number[]) =>
            tickLabels(splits, unit, (v) => yLog && !isDecade(v)),
        })),
      ],
      series: [
        {
          label: xLabel,
          value: (u, v) => (v == null ? "—" : formatEng(v, xUnit, readoutDigits(u, "x"))),
        },
        ...traces.map((t, i) => ({
          label: t.name,
          scale: t.unit || "1",
          stroke: t.color ?? COLORS[i % COLORS.length],
          width: t.points ? 0 : (t.width ?? 1.5),
          ...(t.dash ? { dash: t.dash } : {}),
          ...(t.points
            ? {
                paths: () => null,
                points: { show: true, size: 9, fill: t.color ?? COLORS[i % COLORS.length] },
              }
            : {}),
          value: (_u: uPlot, v: number | null) => (v == null ? "—" : formatEng(v, t.unit, 4)),
        })),
      ],
      cursor: { drag: { x: true, y: false } },
      plugins: [tools.plugin()],
    };
    const data = [x, ...traces.map((t) => t.values)] as uPlot.AlignedData;
    const plot = new uPlot(opts, data, el);
    const detach = tools.install(plot, el, height, {
      units: [xUnit, ...traces.map((t) => t.unit)],
    });
    return () => {
      detach();
      plot.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [x, xUnit, xLabel, xLog, yLog, traces, height, yRange?.[0], yRange?.[1]]);

  return (
    <PlotFrame controller={tools} filename={filename ?? "grafico"}>
      <div ref={container} className="signal-plot" />
    </PlotFrame>
  );
}
