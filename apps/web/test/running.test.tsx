import type { RunFigures, TrainingSummary } from "@coach/core";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderDashboard, status, summary, tableRows } from "./render";

const easyRun = (fields: Partial<RunFigures> & { id: number }): RunFigures => ({
  date: "2026-11-25",
  name: "Easy Run",
  distanceMeters: 8000,
  durationSeconds: 2640,
  paceSecondsPerKm: 330,
  averageHeartRate: 140,
  ...fields,
});

const running: Partial<TrainingSummary["running"]> = {
  runCount: 4,
  distanceMeters: 42000,
  weekly: [
    {
      weekStart: "2026-11-09",
      runCount: 0,
      distanceMeters: 0,
      longRunMeters: undefined,
    },
    {
      weekStart: "2026-11-16",
      runCount: 1,
      distanceMeters: 10000,
      longRunMeters: 10000,
    },
    {
      weekStart: "2026-11-23",
      runCount: 3,
      distanceMeters: 32000,
      longRunMeters: 16093.44,
    },
  ],
  longRun: {
    id: 6,
    date: "2026-11-24",
    name: "Long Run",
    distanceMeters: 16093.44,
    durationSeconds: 5400,
    paceSecondsPerKm: 335.5,
    averageHeartRate: 145,
  },
  easyRuns: [
    easyRun({ id: 5, date: "2026-11-21", paceSecondsPerKm: 345 }),
    easyRun({ id: 7, date: "2026-11-25", averageHeartRate: 138 }),
  ],
};

describe("Running", () => {
  it("shows weekly distance, the long-run trend, and Easy Run pace and heart rate", async () => {
    renderDashboard({
      path: "/running",
      routes: { "/api/summary": summary({ running }) },
    });

    expect(await tableRows("Weekly distance")).toEqual([
      ["9 Nov", "0.0 km"],
      ["16 Nov", "10.0 km"],
      ["23 Nov", "32.0 km"],
    ]);
    expect(await tableRows("Long run")).toEqual([
      ["9 Nov", "–"],
      ["16 Nov", "10.0 km"],
      ["23 Nov", "16.1 km"],
    ]);
    expect(await tableRows("Easy Run pace")).toEqual([
      ["21 Nov", "5:45 /km"],
      ["25 Nov", "5:30 /km"],
    ]);
    expect(await tableRows("Easy Run heart rate")).toEqual([
      ["21 Nov", "140 bpm"],
      ["25 Nov", "138 bpm"],
    ]);
  });

  it("follows the units toggle", async () => {
    renderDashboard({
      path: "/running",
      routes: {
        "/api/summary": summary({ running }),
        "/api/status": status({ units: "imperial" }),
      },
    });

    await expect
      .poll(async () => (await tableRows("Long run")).at(-1))
      .toEqual(["23 Nov", "10.0 mi"]);
    expect((await tableRows("Easy Run pace")).at(-1)).toEqual([
      "25 Nov",
      "8:51 /mi",
    ]);
    const longRun = within(screen.getByRole("region", { name: "Longest run" }));
    expect(longRun.getByText("10.0 mi")).toBeInTheDocument();
  });

  it("says so when there are no Easy Runs, rather than drawing an empty chart", async () => {
    renderDashboard({
      path: "/running",
      routes: { "/api/summary": summary({ running: { easyRuns: [] } }) },
    });

    const pace = within(
      await screen.findByRole("region", { name: "Easy Run pace" }),
    );
    expect(pace.getByText(/no Easy Runs in this range/i)).toBeInTheDocument();
  });

  it("picks the date range, 12 weeks by default", async () => {
    const user = userEvent.setup();
    const { requests } = renderDashboard({ path: "/running" });

    const days = (request: string | undefined) => {
      const params = new URLSearchParams(request?.split("?")[1]);
      const ms =
        Date.parse(params.get("end") ?? "") -
        Date.parse(params.get("start") ?? "");
      return Math.round(ms / 86_400_000) + 1;
    };
    const lastSummary = () =>
      requests.filter((r) => r.startsWith("/api/summary")).at(-1);

    await expect.poll(() => days(lastSummary())).toBe(84);

    await user.click(
      within(
        await screen.findByRole("radiogroup", { name: "Range" }),
      ).getByRole("radio", { name: "26 weeks" }),
    );

    await expect.poll(() => days(lastSummary())).toBe(182);
  });
});
