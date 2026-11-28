import { describe, expect, it } from "vitest";
import { errorText } from "./apiErrors";

describe("errorText", () => {
  it("explains a one-point wire in Portuguese instead of raw JSON", () => {
    const detail = [
      {
        type: "too_short",
        loc: ["body", "schematic", "wires", 13, "points"],
        msg: "List should have at least 2 items after validation, not 1",
        input: [[-4, 6]],
        ctx: { field_type: "List", min_length: 2, actual_length: 1 },
      },
    ];
    const text = errorText(detail);
    expect(text).toContain("Fio nº 14, pontos: tem só um ponto");
    expect(text).not.toContain("too_short");
  });
  it("keeps plain messages", () => {
    expect(errorText("Netlist vazia")).toBe("Netlist vazia");
  });
  it("falls back to JSON for unknown shapes", () => {
    expect(errorText({ a: 1 })).toBe('{"a":1}');
  });
});
