import { describe, expect, it } from "vitest";
import { dropDegenerateWires, upgradeSchematic } from "./migrate";
import type { Component, Schematic } from "./types";

const trafo = (params: Record<string, string>): Component => ({
  id: "t1",
  ref: "T1",
  kind: "transformer",
  x: 0,
  y: 0,
  rot: 0,
  mirror: false,
  part_id: null,
  params,
});
const sch = (c: Component) => ({ components: [c] }) as unknown as Schematic;

describe("saved circuits", () => {
  it("turns the old Ns/Np ratio into Np/Ns", () => {
    const up = upgradeSchematic(sch(trafo({ lp: "100m", n: "0.1" })));
    expect(up.components[0]!.params).toEqual({ lp: "100m", ratio: "10" });
  });
  it("keeps circuits already in Np/Ns and parameter expressions", () => {
    const now = sch(trafo({ ratio: "5" }));
    expect(upgradeSchematic(now)).toBe(now);
    const expr = sch(trafo({ n: "{N}" }));
    expect(upgradeSchematic(expr)).toBe(expr);
  });
});

describe("zero-length wires", () => {
  it("are removed from saved circuits (the simulator needs two points per wire)", () => {
    const saved = {
      components: [],
      wires: [
        {
          id: "ok",
          points: [
            [0, 0],
            [2, 0],
          ],
        },
        { id: "dot", points: [[-4, 6]] },
        {
          id: "same",
          points: [
            [1, 1],
            [1, 1],
          ],
        },
      ],
    } as unknown as Schematic;
    expect(upgradeSchematic(saved).wires.map((w) => w.id)).toEqual(["ok"]);
    expect(dropDegenerateWires(saved).wires.map((w) => w.id)).toEqual(["ok"]);
  });
  it("leave a clean circuit untouched", () => {
    const clean = {
      components: [],
      wires: [
        {
          id: "ok",
          points: [
            [0, 0],
            [2, 0],
          ],
        },
      ],
    };
    expect(dropDegenerateWires(clean as unknown as Schematic)).toBe(clean);
  });
});
