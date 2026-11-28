import { describe, expect, it } from "vitest";
import { svgPaint } from "./assemblyGuide";

describe("svgPaint", () => {
  it("writes computed colours as SVG paint", () => {
    expect(svgPaint("rgb(27, 94, 32)")).toEqual({ color: "#1b5e20" });
    expect(svgPaint("rgba(0, 0, 0, 0)")).toEqual({ color: "none" });
    expect(svgPaint("rgba(40, 110, 220, 0.12)")).toEqual({ color: "#286edc", alpha: 0.12 });
    expect(svgPaint('url("#grid")')).toEqual({ color: "url(#grid)" });
    expect(svgPaint('url("http://localhost:8000/#grad")')).toEqual({ color: "url(#grad)" });
    expect(svgPaint("none")).toEqual({ color: "none" });
  });
});
