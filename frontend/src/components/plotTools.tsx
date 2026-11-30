/**
 * Shared chart tools for every uPlot chart of the app: a toolbar with full screen, zoom in/out
 * on each axis, Y autoscale, zoom reset, drag mode (zoom X, box zoom, pan) and PNG/CSV export,
 * plus mouse-wheel zoom (Ctrl: time axis, Shift: vertical axis; plain wheel in full screen).
 *
 * A chart component owns its uPlot instance and hands it to a `PlotController`
 * (`install`), adds `controller.plugin()` to the uPlot options and `controller.yAuto(key)` to
 * each vertical scale, and wraps its host element in `<PlotFrame>`.
 */
import { type ReactNode, useEffect, useRef, useState } from "react";
import type uPlot from "uplot";
import { download } from "../api";
import { formatEng } from "../format";

export type DragMode = "x" | "box" | "pan";

/**
 * Tick labels with as many significant digits as needed to tell them apart: at a deep zoom
 * (9,0500 ms … 9,0508 ms) three digits would print the same label on every tick.
 */
export function tickLabels(
  splits: (number | null)[],
  unit: string,
  skip?: (v: number) => boolean,
): string[] {
  let out: string[] = [];
  for (let digits = 3; digits <= 12; digits++) {
    out = splits.map((v) => (v == null || skip?.(v) ? "" : formatEng(v, unit, digits)));
    const shown = out.filter((s) => s !== "");
    if (new Set(shown).size === shown.length) return out;
  }
  return out;
}

/**
 * Minimum distance between ticks of a horizontal axis (uPlot `space`): wide enough for the
 * longer labels a deep zoom needs (9,99975 ms), so they never overlap.
 */
export function xTickSpace(unit: string): uPlot.Axis.Space {
  return (_u, _axis, min, max) => {
    const span = Math.abs(max - min);
    const mag = Math.max(Math.abs(min), Math.abs(max));
    let digits = 3;
    if (span > 0 && mag > 0)
      digits = Math.floor(Math.log10(mag)) - Math.floor(Math.log10(span / 10)) + 1;
    digits = Math.min(12, Math.max(3, digits));
    const chars = Math.max(
      formatEng(min, unit, digits).length,
      formatEng(max, unit, digits).length,
    );
    return Math.max(50, chars * 7 + 18);
  };
}

/** Significant digits for a value read on a scale (cursor legend): enough for the zoom level. */
export function readoutDigits(u: uPlot, key: string, base = 4): number {
  const sc = u.scales[key];
  if (!sc || sc.min == null || sc.max == null || sc.distr === 3) return base;
  const span = Math.abs(sc.max - sc.min);
  const mag = Math.max(Math.abs(sc.min), Math.abs(sc.max));
  if (!(span > 0) || !(mag > 0)) return base;
  const need = Math.floor(Math.log10(mag)) - Math.floor(Math.log10(span)) + 3;
  return Math.min(12, Math.max(base, need));
}

/** XY chart (uPlot mode 2: every series has its own x vector). */
const isXY = (u: uPlot) => (u as unknown as { mode?: number }).mode === 2;

const toLin = (v: number, log: boolean) => (log ? Math.log10(v) : v);
const fromLin = (v: number, log: boolean) => (log ? 10 ** v : v);

function finiteExtent(values: ArrayLike<number | null>): [number, number] | null {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v == null || !Number.isFinite(v)) continue;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  return lo <= hi ? [lo, hi] : null;
}

function csvNumber(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "";
  return String(Number(v.toPrecision(10))).replace(".", ",");
}

interface InstallOptions {
  /** Called by "Restaurar zoom" and double click (e.g. clear a zoom shared with other charts). */
  onReset?: () => void;
  /** Unit of each column (x first, then one per trace) for the CSV header. */
  units?: string[];
}

/** Drives one uPlot chart from the toolbar; survives the chart being re-created. */
export class PlotController {
  plot: uPlot | null = null;
  private host: HTMLElement | null = null;
  private height = 300;
  private opts: InstallOptions = {};
  full = false;
  mode: DragMode = "x";
  /** Vertical scales the user zoomed by hand (kept when the time axis changes). */
  private manualY = new Set<string>();
  /** Manual vertical ranges carried over when the chart is re-created with new data. */
  private keepY = new Map<string, [number, number]>();

  /** `auto` option of a vertical scale: off while the user holds a manual range on it. */
  yAuto(key: string): () => boolean {
    return () => !this.manualY.has(key);
  }

  /** uPlot plugin: box zoom on the vertical axes marks those scales as manual. */
  plugin(): uPlot.Plugin {
    return {
      hooks: {
        setSelect: [
          (u: uPlot) => {
            if (this.mode !== "box") return;
            const plotHeight = u.over.clientHeight;
            if (u.select.height > 0 && u.select.height < plotHeight - 1)
              for (const k of this.yKeys()) this.manualY.add(k);
          },
        ],
      },
    };
  }

  /** Attach to a freshly created chart; returns the cleanup for the chart's effect. */
  install(plot: uPlot, host: HTMLElement, height: number, opts: InstallOptions = {}): () => void {
    this.plot = plot;
    this.host = host;
    this.height = height;
    this.opts = opts;
    this.manualY.clear();
    this.applyMode();
    this.refit();
    // same chart with fresher data (e.g. the detail of a zoomed window): keep the manual Y zoom
    const kept = [...this.keepY].filter(([k]) => plot.scales[k] != null);
    this.keepY.clear();
    if (kept.length)
      plot.batch(() => {
        for (const [k, [min, max]] of kept) {
          this.manualY.add(k);
          plot.setScale(k, { min, max });
        }
      });

    const over = plot.over;
    const wheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.shiftKey || this.full)) return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.25 : 1 / 1.25;
      if (e.shiftKey) this.zoomY(factor, e.offsetY);
      else this.zoomX(factor, plot.posToVal(e.offsetX, "x"));
    };
    let pan: { x: number; y: number; scales: Record<string, [number, number]> } | null = null;
    const move = (e: MouseEvent) => {
      if (!pan) return;
      const dx = e.clientX - pan.x;
      const dy = e.clientY - pan.y;
      const start = pan.scales;
      plot.batch(() => {
        for (const [k, [lo, hi]] of Object.entries(start)) {
          const log = plot.scales[k]?.distr === 3;
          const a = toLin(lo, log);
          const b = toLin(hi, log);
          const shift =
            k === "x" ? (-dx * (b - a)) / over.clientWidth : (dy * (b - a)) / over.clientHeight;
          if (k !== "x") this.manualY.add(k);
          plot.setScale(k, { min: fromLin(a + shift, log), max: fromLin(b + shift, log) });
        }
      });
    };
    const up = () => {
      pan = null;
      over.style.cursor = this.mode === "pan" ? "grab" : "";
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
    };
    const down = (e: MouseEvent) => {
      if (this.mode !== "pan" || e.button !== 0) return;
      const scales: Record<string, [number, number]> = {};
      for (const k of ["x", ...this.yKeys()]) {
        const sc = plot.scales[k];
        if (sc?.min != null && sc.max != null) scales[k] = [sc.min, sc.max];
      }
      pan = { x: e.clientX, y: e.clientY, scales };
      over.style.cursor = "grabbing";
      document.addEventListener("mousemove", move);
      document.addEventListener("mouseup", up);
    };
    const dbl = () => this.reset();
    over.addEventListener("wheel", wheel, { passive: false });
    over.addEventListener("mousedown", down);
    over.addEventListener("dblclick", dbl);
    const observer = new ResizeObserver(() => this.refit());
    observer.observe(host);
    return () => {
      for (const k of this.manualY) {
        const sc = plot.scales[k];
        if (sc?.min != null && sc.max != null) this.keepY.set(k, [sc.min, sc.max]);
      }
      observer.disconnect();
      up();
      over.removeEventListener("wheel", wheel);
      over.removeEventListener("mousedown", down);
      over.removeEventListener("dblclick", dbl);
      if (this.plot === plot) this.plot = null;
    };
  }

  /** Fit the chart to its box: the given height, or the whole screen in full-screen mode. */
  refit(): void {
    const u = this.plot;
    const host = this.host;
    if (!u || !host) return;
    let height = this.height;
    if (this.full) {
      const legend = host.querySelector<HTMLElement>(".u-legend");
      height = Math.max(160, host.clientHeight - (legend?.offsetHeight ?? 0) - 8);
    }
    const width = host.clientWidth;
    if (width > 0 && (u.width !== width || u.height !== height)) u.setSize({ width, height });
  }

  setMode(mode: DragMode): void {
    this.mode = mode;
    this.applyMode();
  }

  private applyMode(): void {
    const u = this.plot;
    if (!u) return;
    const drag = u.cursor.drag;
    if (drag) {
      drag.x = this.mode !== "pan";
      drag.y = this.mode === "box";
    }
    u.over.style.cursor = this.mode === "pan" ? "grab" : "";
  }

  private yKeys(): string[] {
    const u = this.plot;
    if (!u) return [];
    return Object.keys(u.scales).filter((k) => {
      const sc = u.scales[k];
      return k !== "x" && sc != null && sc.min != null && sc.max != null && !sc.from;
    });
  }

  private dataExtent(): [number, number] | null {
    const u = this.plot;
    if (!u) return null;
    if (!isXY(u)) return finiteExtent(u.data[0] as ArrayLike<number | null>);
    // XY charts: every curve has its own x vector
    const all: number[] = [];
    for (const facet of (u.data as unknown as (number[][] | null)[]).slice(1)) {
      const e = facet ? finiteExtent(facet[0] ?? []) : null;
      if (e) all.push(...e);
    }
    return all.length ? [Math.min(...all), Math.max(...all)] : null;
  }

  /** Zoom the time (horizontal) axis by `factor` (> 1: closer) around `center`. */
  zoomX(factor: number, center?: number): void {
    const u = this.plot;
    const sc = u?.scales.x;
    if (!u || sc?.min == null || sc.max == null) return;
    const log = sc.distr === 3;
    const a = toLin(sc.min, log);
    const b = toLin(sc.max, log);
    const c = center != null && Number.isFinite(center) ? toLin(center, log) : (a + b) / 2;
    let lo = c - (c - a) / factor;
    let hi = c + (b - c) / factor;
    const ext = this.dataExtent();
    if (ext && factor < 1) {
      // zooming out stops at the whole record
      const ea = toLin(ext[0], log);
      const eb = toLin(ext[1], log);
      if (hi - lo >= eb - ea) [lo, hi] = [ea, eb];
      else if (lo < ea) [lo, hi] = [ea, ea + (hi - lo)];
      else if (hi > eb) [lo, hi] = [eb - (hi - lo), eb];
    }
    u.setScale("x", { min: fromLin(lo, log), max: fromLin(hi, log) });
  }

  /** Zoom every vertical axis by `factor` around the pixel row `centerPx` (default: middle). */
  zoomY(factor: number, centerPx?: number): void {
    const u = this.plot;
    if (!u) return;
    u.batch(() => {
      for (const k of this.yKeys()) {
        const sc = u.scales[k]!;
        const log = sc.distr === 3;
        const a = toLin(sc.min!, log);
        const b = toLin(sc.max!, log);
        const c = centerPx != null ? toLin(u.posToVal(centerPx, k), log) : (a + b) / 2;
        this.manualY.add(k);
        u.setScale(k, {
          min: fromLin(c - (c - a) / factor, log),
          max: fromLin(c + (b - c) / factor, log),
        });
      }
    });
  }

  /** Vertical axes back to automatic, fitting the signals in the current time window. */
  autoY(): void {
    const u = this.plot;
    const sc = u?.scales.x;
    if (!u || sc?.min == null || sc.max == null) return;
    this.manualY.clear();
    u.setScale("x", { min: sc.min, max: sc.max });
  }

  /** Whole record on the time axis and automatic vertical axes. */
  reset(): void {
    const u = this.plot;
    const ext = this.dataExtent();
    this.manualY.clear();
    this.keepY.clear();
    if (u && ext) u.setScale("x", { min: ext[0], max: ext[1] });
    this.opts.onReset?.();
  }

  /** PNG of the chart as shown (axes, traces and a legend line), on the page background. */
  exportPng(filename: string): void {
    const u = this.plot;
    const host = this.host;
    if (!u || !host) return;
    const src = u.ctx.canvas;
    const dpr = src.width / Math.max(1, u.width);
    const series = u.series
      .map((s, i) => ({ s, i }))
      .filter(({ s, i }) => i > 0 && s.show !== false && typeof s.label === "string");
    const showLegend = series.length > 0 && series.length <= 12;
    const legendH = showLegend ? Math.round(26 * dpr) : 0;
    const out = document.createElement("canvas");
    out.width = src.width;
    out.height = src.height + legendH;
    const ctx = out.getContext("2d");
    if (!ctx) return;
    const style = getComputedStyle(host);
    let bg = getComputedStyle(document.body).backgroundColor;
    if (!bg || bg === "rgba(0, 0, 0, 0)" || bg === "transparent") bg = "#ffffff";
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, out.width, out.height);
    if (showLegend) {
      ctx.font = `${12 * dpr}px sans-serif`;
      ctx.textBaseline = "middle";
      let x = 12 * dpr;
      const y = legendH / 2;
      for (const { s, i } of series) {
        const stroke = typeof s.stroke === "function" ? s.stroke(u, i) : s.stroke;
        ctx.fillStyle = typeof stroke === "string" ? stroke : style.color;
        ctx.fillRect(x, y - 2 * dpr, 18 * dpr, 4 * dpr);
        x += 24 * dpr;
        ctx.fillStyle = style.color;
        const label = String(s.label);
        ctx.fillText(label, x, y);
        x += ctx.measureText(label).width + 18 * dpr;
      }
    }
    ctx.drawImage(src, 0, legendH);
    out.toBlob((blob) => blob && download(blob, `${filename}.png`), "image/png");
  }

  private exportXyCsv(filename: string): void {
    if (!this.plot) return;
    const text = xyCsv(this.plot, this.opts.units ?? []);
    download(new Blob([text], { type: "text/csv" }), `${filename}.csv`);
  }

  /** CSV (";" and decimal comma) of the points inside the current time window. */
  exportCsv(filename: string): void {
    const u = this.plot;
    if (!u) return;
    if (isXY(u)) return this.exportXyCsv(filename);
    const xs = u.data[0] as ArrayLike<number>;
    const lo = u.scales.x?.min ?? -Infinity;
    const hi = u.scales.x?.max ?? Infinity;
    const units = this.opts.units ?? [];
    const head = u.series.map((s, i) => {
      const name = typeof s.label === "string" ? s.label : `série ${i}`;
      const unit = units[i];
      return unit ? `${name} (${unit})` : name;
    });
    const rows = [head.map((h) => `"${h.replace(/"/g, '""')}"`).join(";")];
    for (let j = 0; j < xs.length; j++) {
      const x = xs[j]!;
      if (x < lo || x > hi) continue;
      rows.push(u.data.map((col) => csvNumber((col as ArrayLike<number | null>)[j])).join(";"));
    }
    download(new Blob([rows.join("\n") + "\n"], { type: "text/csv" }), `${filename}.csv`);
  }
}

/** Pairs of columns (x; y) per curve of an XY chart. */
function xyCsv(u: uPlot, units: string[]): string {
  const facets = (u.data as unknown as (number[][] | null)[]).slice(1);
  const head: string[] = [];
  facets.forEach((_f, k) => {
    const name = String(u.series[k + 1]?.label ?? `curva ${k + 1}`);
    head.push(`"${name}: x${units[0] ? ` (${units[0]})` : ""}"`);
    head.push(`"${name}: y${units[1] ? ` (${units[1]})` : ""}"`);
  });
  const n = Math.max(0, ...facets.map((f) => f?.[0]?.length ?? 0));
  const rows = [head.join(";")];
  for (let j = 0; j < n; j++)
    rows.push(facets.flatMap((f) => [csvNumber(f?.[0]?.[j]), csvNumber(f?.[1]?.[j])]).join(";"));
  return rows.join("\n") + "\n";
}

/** One controller per chart component, kept across renders. */
export function usePlotController(): PlotController {
  const ref = useRef<PlotController | null>(null);
  if (!ref.current) ref.current = new PlotController();
  return ref.current;
}

interface FrameProps {
  controller: PlotController;
  /** Base of the exported file names. */
  filename?: string;
  children: ReactNode;
}

const MODES: { mode: DragMode; label: string; title: string }[] = [
  { mode: "x", label: "↔ Zoom X", title: "Arrastar no gráfico aproxima o eixo horizontal" },
  {
    mode: "box",
    label: "⬚ Zoom em caixa",
    title: "Arrastar um retângulo aproxima os dois eixos (arrasto quase horizontal: só o X)",
  },
  { mode: "pan", label: "✋ Mover", title: "Arrastar desloca o gráfico (sem mudar o zoom)" },
];

/** Toolbar + full-screen box around one chart. */
export function PlotFrame({ controller, filename = "grafico", children }: FrameProps) {
  const frame = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  const [mode, setMode] = useState<DragMode>(controller.mode);

  useEffect(() => {
    controller.full = full;
    // leaving the full-screen box (button or Esc) also leaves the browser's full screen
    if (!full && frame.current && document.fullscreenElement === frame.current)
      void document.exitFullscreen().catch(() => undefined);
    // let the layout settle (full-screen box or back in the page) before resizing the chart
    const id = requestAnimationFrame(() => controller.refit());
    return () => cancelAnimationFrame(id);
  }, [full, controller]);

  useEffect(() => {
    if (!full) return;
    const onChange = () => {
      if (document.fullscreenElement !== frame.current) setFull(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFull(false);
    };
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("keydown", onKey);
    };
  }, [full]);

  const toggleFull = () => {
    const el = frame.current;
    if (!full) {
      setFull(true);
      // real full screen when the browser allows it; otherwise the box fills the window
      el?.requestFullscreen?.().catch(() => undefined);
    } else {
      setFull(false);
    }
  };

  const pick = (m: DragMode) => {
    controller.setMode(m);
    setMode(m);
  };

  return (
    <div ref={frame} className={`plot-frame${full ? " is-full" : ""}`}>
      <div className="plot-toolbar" role="toolbar" aria-label="Ferramentas do gráfico">
        <button
          type="button"
          className="secondary"
          onClick={toggleFull}
          title={full ? "Voltar ao tamanho normal (Esc)" : "Mostrar o gráfico na tela inteira"}
        >
          {full ? "⤡ Sair da tela cheia" : "⛶ Tela cheia"}
        </button>
        <span className="plot-toolbar-sep" />
        <button
          type="button"
          className="secondary"
          onClick={() => controller.zoomX(2)}
          title="Aproxima o eixo horizontal (Ctrl + roda do mouse)"
        >
          Zoom +
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => controller.zoomX(0.5)}
          title="Afasta o eixo horizontal (Ctrl + roda do mouse)"
        >
          Zoom −
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => controller.zoomY(2)}
          title="Aproxima o eixo vertical (Shift + roda do mouse)"
        >
          Y +
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => controller.zoomY(0.5)}
          title="Afasta o eixo vertical (Shift + roda do mouse)"
        >
          Y −
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => controller.autoY()}
          title="Ajusta o eixo vertical aos sinais visíveis"
        >
          Autoescala Y
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => controller.reset()}
          title="Volta ao registro inteiro (também com duplo clique no gráfico)"
        >
          ⟲ Restaurar zoom
        </button>
        <span className="plot-toolbar-sep" />
        <span className="plot-toolbar-group" role="group" aria-label="Ação de arrastar">
          {MODES.map((m) => (
            <button
              key={m.mode}
              type="button"
              className={mode === m.mode ? "" : "secondary"}
              aria-pressed={mode === m.mode}
              onClick={() => pick(m.mode)}
              title={m.title}
            >
              {m.label}
            </button>
          ))}
        </span>
        <span className="plot-toolbar-sep" />
        <button
          type="button"
          className="secondary"
          onClick={() => controller.exportPng(filename)}
          title="Salva a imagem do gráfico como está na tela"
        >
          PNG
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => controller.exportCsv(filename)}
          title="Salva os pontos do trecho visível (separador ; e vírgula decimal)"
        >
          CSV
        </button>
      </div>
      {children}
    </div>
  );
}
