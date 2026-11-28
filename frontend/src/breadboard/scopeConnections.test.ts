import { describe, expect, it } from "vitest";
import { emptySchematic, type Component, type Schematic } from "../schematic/types";
import { removeAllProbes, removeProbe } from "./scopeConnections";

const supply: Component = {
  id: "PS1-1",
  kind: "vdc",
  ref: "V1",
  x: 0,
  y: 0,
  rot: 0,
  mirror: false,
  part_id: null,
  params: { dc: "0", bench_id: "PS1", bench_channel: "1" },
};

const doc = (): Schematic => ({
  ...emptySchematic(),
  components: [supply],
  probes: [
    { id: "p1", kind: "v", target: { at: [1, 2] } },
    { id: "p2", kind: "v", target: { at: [3, 2] } },
    { id: "PS1-i1", kind: "i", component: "V1", pin: "p" },
    { id: "PS1-v1", kind: "v", target: { net: "PS1_ch1" } },
    { id: "bench-scope-ch1", kind: "vdiff", target: { net: "a" }, reference: { net: "0" } },
  ],
  bench_scope_channels: 2,
  bench_scope_connections: { "1": { positive: "a1", negative: "b1" } },
});

describe("probe removal", () => {
  it("removes one probe", () => {
    expect(removeProbe(doc(), "p1").probes.map((p) => p.id)).not.toContain("p1");
  });
  it("unplugs the scope channel when its probe is removed", () => {
    const out = removeProbe(doc(), "bench-scope-ch1");
    expect(out.probes.some((p) => p.id === "bench-scope-ch1")).toBe(false);
    expect(out.bench_scope_connections?.["1"]).toEqual({ positive: null, negative: null });
  });
  it("removes all user probes but keeps the bench supply readings", () => {
    const out = removeAllProbes(doc());
    expect(out.probes.map((p) => p.id)).toEqual(["PS1-i1", "PS1-v1"]);
    expect(out.bench_scope_connections?.["1"]).toEqual({ positive: null, negative: null });
  });
});
