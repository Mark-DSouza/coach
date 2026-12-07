import type { Lap, StrengthSet } from "@coach/core";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { activity, renderDashboard, status, tableRows } from "./render";

const recent = [
  activity({
    id: 3,
    kind: "other",
    name: "Soccer",
    startTimeLocal: "2026-11-29T17:40:00",
    durationSeconds: 3600,
    trainingLoad: 80.8,
  }),
  activity({
    id: 2,
    kind: "run",
    name: "Tempo Run",
    startTimeLocal: "2026-11-27T17:45:00",
    distanceMeters: 9833,
    durationSeconds: 2950,
    trainingLoad: 147,
  }),
  activity({
    id: 1,
    kind: "strength",
    name: "Leg Workout",
    startTimeLocal: "2026-11-26T17:37:00",
    activeSets: 12,
    durationSeconds: 3000,
    trainingLoad: 1.2,
  }),
];

const listed = () =>
  within(screen.getByRole("list", { name: "Activities" }))
    .getAllByRole("link")
    .map((link) => link.textContent);

describe("Activity list", () => {
  it("lists recent Activities, newest first, with their figures", async () => {
    renderDashboard({
      path: "/activities",
      routes: { "/api/activities": () => Response.json(recent) },
    });

    await screen.findByRole("list", { name: "Activities" });
    const [soccer, run, lift] = listed();
    expect(soccer).toMatch(/Soccer.*Sun 29 Nov.*1:00:00.*Training Load 81/);
    expect(run).toMatch(/Tempo Run.*Fri 27 Nov.*9\.8 km.*Training Load 147/);
    expect(lift).toMatch(/Leg Workout.*Thu 26 Nov.*12 Sets.*Training Load 1/);
  });

  it("filters by type", async () => {
    const user = userEvent.setup();
    renderDashboard({
      path: "/activities",
      routes: { "/api/activities": () => Response.json(recent) },
    });
    const type = within(
      await screen.findByRole("radiogroup", { name: "Type" }),
    );

    await user.click(type.getByRole("radio", { name: "Runs" }));
    expect(listed()).toEqual([expect.stringMatching(/Tempo Run/)]);

    await user.click(type.getByRole("radio", { name: "Strength Sessions" }));
    expect(listed()).toEqual([expect.stringMatching(/Leg Workout/)]);

    await user.click(type.getByRole("radio", { name: "All" }));
    expect(listed()).toHaveLength(3);
  });

  it("says when there are none of a type", async () => {
    renderDashboard({ path: "/activities?type=run" });

    expect(
      await screen.findByText(/no Runs in the last 28 days/i),
    ).toBeInTheDocument();
  });

  it("opens an Activity's detail", async () => {
    const user = userEvent.setup();
    renderDashboard({
      path: "/activities",
      routes: {
        "/api/activities": () => Response.json(recent),
        "/api/activities/2": () => Response.json(recent[1]),
      },
    });

    await user.click(await screen.findByRole("link", { name: /Tempo Run/ }));

    expect(
      await screen.findByRole("heading", { name: "Tempo Run" }),
    ).toBeInTheDocument();
  });
});

const lap = (fields: Partial<Lap>): Lap => ({
  startTime: undefined,
  durationSeconds: 300,
  distanceMeters: 1000,
  averageSpeedMetersPerSecond: 1000 / 300,
  averageHeartRate: 150,
  maxHeartRate: undefined,
  elevationGainMeters: undefined,
  ...fields,
});

const set = (fields: Partial<StrengthSet>): StrengthSet => ({
  startTime: undefined,
  durationSeconds: 40,
  category: "SQUAT",
  categorySubtype: 0,
  exerciseName: "Leg Press",
  reps: 10,
  weightKg: 100,
  ...fields,
});

describe("Activity detail", () => {
  const run = activity({
    id: 6,
    kind: "run",
    name: "Long Run",
    startTimeLocal: "2026-11-24T18:54:00",
    distanceMeters: 2500,
    durationSeconds: 765,
    averageSpeedMetersPerSecond: 2500 / 765,
    averageHeartRate: 148,
    trainingLoad: 56.9,
    laps: [
      lap({}),
      lap({ durationSeconds: 290, averageSpeedMetersPerSecond: 1000 / 290 }),
      lap({
        distanceMeters: 500,
        durationSeconds: 175,
        averageSpeedMetersPerSecond: 500 / 175,
        averageHeartRate: undefined,
      }),
    ],
  });

  it("shows a Run's laps and splits", async () => {
    renderDashboard({
      path: "/activities/6",
      routes: { "/api/activities/6": () => Response.json(run) },
    });

    expect(await tableRows("Laps")).toEqual([
      ["1", "1.0 km", "5:00", "5:00 /km", "150 bpm"],
      ["2", "1.0 km", "4:50", "4:50 /km", "150 bpm"],
      ["3", "0.5 km", "2:55", "5:50 /km", "–"],
    ]);
    const pace = within(screen.getByRole("region", { name: "Pace" }));
    expect(pace.getByText("5:06 /km")).toBeInTheDocument();
  });

  it("shows laps in the units chosen", async () => {
    renderDashboard({
      path: "/activities/6",
      routes: {
        "/api/activities/6": () => Response.json(run),
        "/api/status": status({ units: "imperial" }),
      },
    });

    await expect
      .poll(async () => (await tableRows("Laps"))[0])
      .toEqual(["1", "0.6 mi", "5:00", "8:03 /mi", "150 bpm"]);
  });

  it("shows a Strength Session's Sets", async () => {
    renderDashboard({
      path: "/activities/1",
      routes: {
        "/api/activities/1": () =>
          Response.json(
            activity({
              id: 1,
              kind: "strength",
              name: "Leg Workout",
              sets: [
                set({}),
                set({ reps: 8, weightKg: 110 }),
                set({
                  category: "PLANK",
                  exerciseName: undefined,
                  reps: undefined,
                  weightKg: undefined,
                }),
              ],
            }),
          ),
      },
    });

    expect(await tableRows("Sets")).toEqual([
      ["1", "Leg Press", "10", "100 kg"],
      ["2", "Leg Press", "8", "110 kg"],
      ["3", "Plank", "–", "–"],
    ]);
  });

  it("says when Garmin has no laps for a Run", async () => {
    renderDashboard({
      path: "/activities/6",
      routes: {
        "/api/activities/6": () => Response.json({ ...run, laps: [] }),
      },
    });

    expect(
      await screen.findByText(/Garmin has no laps for this Run/),
    ).toBeInTheDocument();
  });
});
