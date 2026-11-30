import { describe, expect, it } from "vitest";
import { tickLabels } from "./plotTools";

describe("tickLabels", () => {
  it("keeps three digits when they already tell the ticks apart", () => {
    expect(tickLabels([0, 0.002, 0.004], "s")).toEqual(["0 s", "2 ms", "4 ms"]);
  });

  it("adds digits at a deep zoom so no two ticks read the same", () => {
    const splits = [9.0502e-3, 9.0504e-3, 9.0506e-3, 9.0508e-3];
    const labels = tickLabels(splits, "s");
    expect(new Set(labels).size).toBe(labels.length);
    expect(labels).toEqual(["9,0502 ms", "9,0504 ms", "9,0506 ms", "9,0508 ms"]);
  });

  it("leaves skipped and missing ticks blank", () => {
    expect(tickLabels([1, null, 10], "Hz", (v) => v === 1)).toEqual(["", "", "10 Hz"]);
  });
});
