import type { ExerciseVolume, TrainingSummary } from "@coach/core";
import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderDashboard, status, summary, tableRows } from "./render";

const exercise = (
  subCategory: string | undefined,
  volumeKg: number,
  category = "SQUAT",
): ExerciseVolume => ({
  category,
  subCategory,
  strengthSessionCount: 2,
  sets: 6,
  reps: 30,
  volumeKg,
  maxWeightKg: 100,
});

const strength: Partial<TrainingSummary["strength"]> = {
  strengthSessionCount: 3,
  volumeKg: 12000,
  weekly: [
    { weekStart: "2026-11-09", strengthSessionCount: 0, volumeKg: 0 },
    { weekStart: "2026-11-16", strengthSessionCount: 1, volumeKg: 4000 },
    { weekStart: "2026-11-23", strengthSessionCount: 2, volumeKg: 8000 },
  ],
  // Highest volume first, as the summary ranks them.
  exercises: [
    exercise("BARBELL_BACK_SQUAT", 3900),
    exercise("ROMANIAN_DEADLIFT", 2000, "DEADLIFT"),
    exercise("BARBELL_BENCH_PRESS", 1800, "BENCH_PRESS"),
    exercise(undefined, 1500, "ROW"),
    exercise("PULL_UP", 1000, "PULL_UP"),
    exercise("OVERHEAD_PRESS", 900, "SHOULDER_PRESS"),
    exercise("CALF_RAISE", 400, "CALF_RAISE"),
  ],
};

describe("Strength", () => {
  it("shows Strength Sessions per week and volume per main exercise", async () => {
    renderDashboard({
      path: "/strength",
      routes: { "/api/summary": summary({ strength }) },
    });

    expect(await tableRows("Strength Sessions per week")).toEqual([
      ["9 Nov", "0"],
      ["16 Nov", "1"],
      ["23 Nov", "2"],
    ]);
    // The top six by volume; an exercise Garmin names only by category uses the category.
    expect(await tableRows("Volume per main exercise")).toEqual([
      ["Barbell back squat", "3,900 kg"],
      ["Romanian deadlift", "2,000 kg"],
      ["Barbell bench press", "1,800 kg"],
      ["Row", "1,500 kg"],
      ["Pull up", "1,000 kg"],
      ["Overhead press", "900 kg"],
    ]);
    const strengthSessions = within(
      screen.getByRole("region", { name: "Strength Sessions" }),
    );
    expect(strengthSessions.getByText("3")).toBeInTheDocument();
  });

  it("follows the units toggle", async () => {
    renderDashboard({
      path: "/strength",
      routes: {
        "/api/summary": summary({ strength }),
        "/api/status": status({ units: "imperial" }),
      },
    });

    await expect
      .poll(async () => (await tableRows("Volume per main exercise"))[0])
      .toEqual(["Barbell back squat", "8,598 lb"]);
    const volume = within(screen.getByRole("region", { name: "Volume" }));
    expect(volume.getByText("26,455 lb")).toBeInTheDocument();
  });

  it("says so when no exercise has volume, rather than drawing an empty chart", async () => {
    renderDashboard({ path: "/strength" });

    const exercises = within(
      await screen.findByRole("region", { name: "Volume per main exercise" }),
    );
    expect(
      exercises.getByText(/no exercise volume in this range/i),
    ).toBeInTheDocument();
  });
});
