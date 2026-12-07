import { describe, expect, test } from "vitest";
import {
  distance,
  formatMinutesSeconds,
  pace,
  paceFromSpeed,
  weight,
} from "../src/index";

describe("distance", () => {
  test("shows meters as kilometers in metric", () => {
    expect(distance(13040.5, "metric")).toEqual({ value: 13.0405, unit: "km" });
  });

  test("shows meters as miles in imperial", () => {
    expect(distance(1609.344, "imperial")).toEqual({ value: 1, unit: "mi" });
    expect(distance(42195, "imperial").value).toBeCloseTo(26.2188, 4);
  });
});

describe("pace", () => {
  test("keeps seconds per kilometer in metric", () => {
    expect(pace(300, "metric")).toEqual({ value: 300, unit: "/km" });
  });

  test("shows seconds per mile in imperial", () => {
    // 5:00/km × 1.609344 km/mi = 482.8032 s ≈ 8:03/mi
    expect(pace(300, "imperial")).toEqual({ value: 482.8032, unit: "/mi" });
  });

  test("turns a speed into seconds per kilometer", () => {
    // 1000 m ÷ 2.5 m/s = 400 s
    expect(paceFromSpeed(2.5)).toBe(400);
  });

  test("formats as minutes and seconds, rounded to the second", () => {
    expect(formatMinutesSeconds(482.8032)).toBe("8:03");
    expect(formatMinutesSeconds(683.99)).toBe("11:24");
    expect(formatMinutesSeconds(359.6)).toBe("6:00");
    expect(formatMinutesSeconds(65)).toBe("1:05");
  });
});

describe("weight", () => {
  test("keeps kilograms in metric", () => {
    expect(weight(63.5, "metric")).toEqual({ value: 63.5, unit: "kg" });
  });

  test("shows pounds in imperial", () => {
    expect(weight(0.45359237, "imperial")).toEqual({ value: 1, unit: "lb" });
    expect(weight(100, "imperial").value).toBeCloseTo(220.462, 3);
  });
});
