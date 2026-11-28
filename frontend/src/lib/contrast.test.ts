import { describe, expect, it } from "vitest";
import { contrastRatio, passesAA } from "./contrast";
import { ORG_COLOR_PRESETS } from "../mocks/orgProfile";

describe("contrast", () => {
  it("computes the WCAG extremes", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#fff", "#fff")).toBeCloseTo(1, 5);
  });

  it("rejects invalid colors", () => {
    expect(() => contrastRatio("navy", "#fff")).toThrow();
  });

  it("flags low-contrast pairs", () => {
    expect(passesAA("#ffffff", "#f5d90a")).toBe(false);
  });

  it("every institutional color preset passes AA against white text", () => {
    expect(ORG_COLOR_PRESETS).toHaveLength(6);
    for (const preset of ORG_COLOR_PRESETS) {
      expect(passesAA("#ffffff", preset.hex), preset.key).toBe(true);
    }
  });
});
