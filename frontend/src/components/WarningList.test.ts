import { describe, expect, it } from "vitest";
import { componentRef, groupByComponent } from "./WarningList";

describe("WarningList grouping", () => {
  it("takes the component reference before the colon", () => {
    expect(componentRef("D1: VF do datasheet é máximo (1 V); o modelo usa esse valor.")).toBe("D1");
    expect(componentRef("M1: MOSFET de nível 1 sem capacitâncias nem diodo de corpo.")).toBe("M1");
    expect(componentRef("Passo máximo reduzido para 1 µs.")).toBe("");
    expect(componentRef("Atenção: algo")).toBe("");
    expect(componentRef("Nota: algo")).toBe("");
    expect(componentRef("U1A: saída saturada")).toBe("U1A");
  });

  it("groups messages per component, keeping the first-seen order", () => {
    const g = groupByComponent([
      { text: "D1: a" },
      { text: "D2: b" },
      { text: "D1: c" },
      { text: "sem referência" },
    ]);
    expect(g.map(([ref, its]) => [ref, its.length])).toEqual([
      ["D1", 2],
      ["D2", 1],
      ["", 1],
    ]);
  });
});
