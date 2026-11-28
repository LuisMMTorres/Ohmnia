/* Drawings of the assembly guide: the schematic and the breadboard as standalone SVG.
 *
 * The editors draw with CSS classes (and, in dark mode, light strokes on a dark canvas). The guide
 * is printed on white paper, so each drawing is rendered off screen in light colours, and the
 * computed styles are written as SVG presentation attributes: the file then looks the same in
 * any browser and in the server's PDF renderer, with no style sheet. */
import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";

/** Light theme of the app (styles.css :root), applied to the off-screen host. */
const LIGHT: Record<string, string> = {
  "--bg": "#edf2f6",
  "--panel": "#ffffff",
  "--text": "#20394d",
  "--muted": "#5d7283",
  "--border": "#d4e0e9",
  "--accent": "#087d9f",
  "--accent-text": "#ffffff",
  "--accent-soft": "#e9f6fb",
  "--canvas": "#fcfcfd",
  "color-scheme": "light",
};

const INHERITED = [
  "fill",
  "stroke",
  "stroke-width",
  "stroke-dasharray",
  "stroke-linecap",
  "stroke-linejoin",
  "fill-opacity",
  "stroke-opacity",
  "font-size",
  "font-family",
  "font-weight",
  "font-style",
  "text-anchor",
  "dominant-baseline",
  "visibility",
] as const;

/** "rgb(1, 2, 3)" -> "#010203"; "rgba(…, a)" -> colour and opacity; "url(\"#x\")" -> "url(#x)". */
export function svgPaint(value: string): { color: string; alpha?: number } {
  const m = value.match(
    /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)$/,
  );
  if (m) {
    const hex = [m[1], m[2], m[3]]
      .map((v) => Math.round(Number(v)).toString(16).padStart(2, "0"))
      .join("");
    const a =
      m[4] === undefined ? 1 : m[4].endsWith("%") ? Number(m[4].slice(0, -1)) / 100 : Number(m[4]);
    if (a === 0) return { color: "none" };
    return a < 1 ? { color: `#${hex}`, alpha: a } : { color: `#${hex}` };
  }
  const url = value.match(/url\(\s*["']?[^#"')]*(#[^"')]+)["']?\s*\)/);
  if (url) return { color: `url(${url[1]})` };
  return { color: value };
}

/** Editing marks of the schematic: open pins, cursor, wire being drawn, selection box (and,
 * below, the simulation probes, marked data-probe). */
const ON_SCREEN_ONLY = ["pins", "cursor-dot", "preview", "select-box", "diff-start"];

function inline(src: Element, dst: Element, parent: CSSStyleDeclaration | null): void {
  const cs = getComputedStyle(src);
  if (
    cs.display === "none" ||
    ON_SCREEN_ONLY.some((c) => src.classList.contains(c)) ||
    src.hasAttribute("data-probe")
  ) {
    dst.remove();
    return;
  }
  const own: Record<string, string> = {};
  for (const prop of INHERITED) {
    const v = cs.getPropertyValue(prop);
    if (!v || (parent && parent.getPropertyValue(prop) === v)) continue;
    if (prop === "fill" || prop === "stroke") {
      const p = svgPaint(v);
      own[prop] = p.color;
      if (p.alpha !== undefined) own[`${prop}-opacity`] = String(p.alpha);
    } else own[prop] = v;
  }
  if (cs.opacity !== "1") own.opacity = cs.opacity;
  // a halo drawn under the text (paint-order: stroke) is not read by every SVG renderer, which
  // would paint it over the letters; on white paper the text needs no halo
  if (
    src.tagName.toLowerCase() === "text" &&
    cs.getPropertyValue("paint-order").startsWith("stroke")
  )
    own.stroke = "none";
  for (const [k, v] of Object.entries(own)) dst.setAttribute(k, v);
  dst.removeAttribute("class");
  // the parts that move and the hover marks carry no meaning on paper
  dst.removeAttribute("tabindex");
  const a = Array.from(src.children);
  const b = Array.from(dst.children);
  a.forEach((child, i) => {
    if (b[i]) inline(child, b[i], cs);
  });
}

/** Standalone SVG text of an element drawn on the page, styles written as attributes. */
export function standalone(
  src: SVGElement,
  viewBox: string,
  width: number,
  height: number,
): string {
  const clone = src.cloneNode(true) as SVGElement;
  inline(src, clone, null);
  if (src.tagName.toLowerCase() !== "svg") clone.removeAttribute("transform");
  let svg: Element = clone;
  if (src.tagName.toLowerCase() !== "svg") {
    svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.appendChild(clone);
  }
  svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  svg.setAttribute("viewBox", viewBox);
  svg.setAttribute("width", String(Math.round(width)));
  svg.setAttribute("height", String(Math.round(height)));
  svg.removeAttribute("style");
  svg.removeAttribute("role");
  return new XMLSerializer().serializeToString(svg);
}

const frame = () => new Promise<void>((done) => requestAnimationFrame(() => done()));

/** Renders a drawing off screen, in the light theme, and hands its host to `pick`. */
export async function offscreen<T = string | null>(
  node: ReactNode,
  pick: (host: HTMLElement) => T,
  width = 1400,
): Promise<T> {
  const host = document.createElement("div");
  host.className = "guide-capture";
  host.setAttribute("aria-hidden", "true");
  Object.assign(host.style, {
    position: "fixed",
    left: "-20000px",
    top: "0",
    width: `${width}px`,
    pointerEvents: "none",
  });
  for (const [k, v] of Object.entries(LIGHT)) host.style.setProperty(k, v);
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    flushSync(() => root.render(node));
    await frame();
    await frame();
    return pick(host);
  } finally {
    root.unmount();
    host.remove();
  }
}

/** The schematic, cropped to the drawing (no grid, no open-pin marks). */
export function pickSchematic(host: HTMLElement): string | null {
  const canvas = host.querySelector<SVGSVGElement>("svg.schematic-canvas");
  const g = canvas?.querySelector<SVGGElement>(":scope > g[transform]");
  if (!canvas || !g) return null;
  const box = g.getBBox();
  if (!box.width || !box.height) return null;
  const pad = 16;
  // the pan/zoom of the editor is dropped: the viewBox frames the drawing
  return standalone(
    g,
    `${box.x - pad} ${box.y - pad} ${box.width + 2 * pad} ${box.height + 2 * pad}`,
    box.width + 2 * pad,
    box.height + 2 * pad,
  );
}

/** The whole breadboard view (board, parts, wires and bench instruments). */
export function pickBreadboard(host: HTMLElement): string | null {
  const svg = host.querySelector<SVGSVGElement>("svg.bb-svg");
  const vb = svg?.getAttribute("viewBox");
  if (!svg || !vb) return null;
  const [, , w, h] = vb.split(/\s+/).map(Number);
  return standalone(svg, vb, w ?? 1000, h ?? 600);
}

/** Each part alone, as it sits on the board, with every leg named (wrappers `data-guide-part`). */
export function pickParts(host: HTMLElement): Record<string, string> {
  const out: Record<string, string> = {};
  for (const box of host.querySelectorAll<HTMLElement>("[data-guide-part]")) {
    const svg = box.querySelector<SVGSVGElement>("svg.bb-preview");
    const vb = svg?.getAttribute("viewBox");
    if (!svg || !vb) continue;
    // the names written outwards may run past the preview's frame: frame the whole drawing
    const b = svg.getBBox();
    const pad = 4;
    const x = b.x - pad;
    const y = b.y - pad;
    const w = b.width + 2 * pad;
    const h = b.height + 2 * pad;
    out[box.dataset.guidePart!] = standalone(svg, `${x} ${y} ${w} ${h}`, w * 1.7, h * 1.7);
  }
  return out;
}
