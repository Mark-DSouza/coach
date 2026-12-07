import { describe, expect, it } from "vitest";
import { formatDistance, formatPace, formatWeight } from "@/lib/units";

describe("formatDistance", () => {
  it("shows kilometres or miles to one decimal", () => {
    expect(formatDistance(21097.5, "metric")).toBe("21.1 km");
    expect(formatDistance(21097.5, "imperial")).toBe("13.1 mi");
  });
});

describe("formatPace", () => {
  it("shows minutes and seconds per kilometre or mile", () => {
    expect(formatPace(300, "metric")).toBe("5:00 /km");
    expect(formatPace(300, "imperial")).toBe("8:03 /mi");
  });
});

describe("formatWeight", () => {
  it("shows whole kilograms or pounds", () => {
    expect(formatWeight(100, "metric")).toBe("100 kg");
    expect(formatWeight(100, "imperial")).toBe("220 lb");
  });
});

describe("missing values", () => {
  it("shows a dash instead of a made-up number", () => {
    expect(formatDistance(undefined, "metric")).toBe("–");
    expect(formatPace(undefined, "metric")).toBe("–");
    expect(formatWeight(undefined, "imperial")).toBe("–");
  });
});
