import { simplify } from "./geometry";
import { spiceNumber } from "./sourceConfig";
import type { Schematic } from "./types";

/** Drop wires that collapsed to a single point (a zero-length wire left by an edit): the
 * backend requires at least two points per wire. Returns the same object when nothing changes. */
export function dropDegenerateWires(s: Schematic): Schematic {
  if (!Array.isArray(s.wires)) return s;
  let changed = false;
  const wires = s.wires.flatMap((w) => {
    const points = Array.isArray(w.points) ? simplify(w.points) : [];
    if (points.length >= 2 && points.length === w.points.length) return [w];
    changed = true;
    return points.length >= 2 ? [{ ...w, points }] : [];
  });
  return changed ? { ...s, wires } : s;
}

/** Bring a circuit saved by an older version up to date:
 * - transformer: the turns ratio was Ns/Np in "n"; it is now Np/Ns in "ratio" (= 1/n).
 *   A non-numeric "n" (a {parameter} expression) stays, and the netlist still reads it.
 * - wires with fewer than two distinct points are removed (they made the simulation fail).
 * Sources saved with the peak-to-peak field are read as RMS by sourceSettings. */
export function upgradeSchematic(saved: Schematic): Schematic {
  const s = dropDegenerateWires(saved);
  let changed = false;
  const components = s.components.map((c) => {
    if (c.kind !== "transformer" || c.params.ratio || !c.params.n) return c;
    const n = spiceNumber(c.params.n, NaN);
    if (!Number.isFinite(n) || n <= 0) return c;
    changed = true;
    const params: Record<string, string> = {
      ...c.params,
      ratio: String(Number((1 / n).toPrecision(9))),
    };
    delete params.n;
    return { ...c, params };
  });
  return changed ? { ...s, components } : s;
}
