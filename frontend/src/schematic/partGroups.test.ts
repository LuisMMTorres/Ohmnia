import { describe, expect, it } from "vitest";
import { groupByKind, OTHER_KIND } from "./partGroups";

describe("groupByKind", () => {
  it("keeps the server order and puts parts without a kind last", () => {
    const groups = groupByKind([
      { id: "a", group: "Cerâmico classe 2 (X7R, X5R, Y5V)" },
      { id: "b", group: "" },
      { id: "c", group: "Eletrolítico de alumínio" },
      { id: "d", group: "Eletrolítico de alumínio" },
    ]);
    expect(groups.map((g) => g.label)).toEqual([
      "Cerâmico classe 2 (X7R, X5R, Y5V)",
      "Eletrolítico de alumínio",
      OTHER_KIND,
    ]);
    expect(groups[1]?.parts.map((p) => p.id)).toEqual(["c", "d"]);
  });

  it("leaves a list of one kind flat", () => {
    const parts = [{ id: "a" }, { id: "b", group: "" }];
    expect(groupByKind(parts)).toEqual([{ label: null, parts }]);
    expect(groupByKind([])).toEqual([]);
  });
});
