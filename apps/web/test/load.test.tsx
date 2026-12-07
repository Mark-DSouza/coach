import type { Activity } from "@coach/core";
import { screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { activity, renderDashboard, tableRows } from "./render";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 10, 29, 12) });
});
afterEach(() => {
  vi.useRealTimers();
});

const activities: Activity[] = [
  activity({
    id: 1,
    kind: "run",
    startTimeLocal: "2026-11-10T07:00:00",
    trainingLoad: 100,
  }),
  activity({
    id: 2,
    kind: "run",
    startTimeLocal: "2026-11-27T07:00:00",
    trainingLoad: 150,
  }),
  activity({ id: 3, kind: "strength", startTimeLocal: "2026-11-28T07:00:00" }),
];

describe("Load", () => {
  it("fetches far enough back that every day shown has its Load Ratio", async () => {
    const { requests } = renderDashboard({ path: "/load?range=4" });

    // Shows 11-02..11-29; the 28 days ending on 11-02 start on 10-06.
    await screen.findByRole("heading", { name: "Load" });
    await expect
      .poll(() => requests.find((r) => r.startsWith("/api/activities")))
      .toBe("/api/activities?start=2026-10-06&end=2026-11-29");
  });

  it("shows Training Load per day and the Load Ratio over time", async () => {
    renderDashboard({
      path: "/load?range=4",
      routes: { "/api/activities": () => Response.json(activities) },
    });

    const load = await tableRows("Training Load per day");
    expect(load).toHaveLength(28);
    expect(load[0]).toEqual(["2 Nov", "0"]);
    expect(load.slice(-3)).toEqual([
      ["27 Nov", "150"],
      ["28 Nov", "0"],
      ["29 Nov", "0"],
    ]);

    const ratio = await tableRows("Load Ratio over time");
    // 11-09: nothing in the 28 days before, so no ratio.
    expect(ratio[7]).toEqual(["9 Nov", "–"]);
    // 11-29: 150 in 7 days against (100 + 150) ÷ 4 = 62.5 a week.
    expect(ratio.at(-1)).toEqual(["29 Nov", "2.40"]);
  });

  it("marks the current Load Ratio as ramping too fast above 1.5", async () => {
    renderDashboard({
      path: "/load?range=4",
      routes: { "/api/activities": () => Response.json(activities) },
    });

    const current = within(
      await screen.findByRole("region", { name: "Load Ratio" }),
    );
    expect(current.getByText("2.40")).toBeInTheDocument();
    expect(current.getByText(/ramping too fast/i)).toBeInTheDocument();
    expect(current.getByText(/150 in the last 7 days/)).toBeInTheDocument();
    expect(current.getByText(/63 a week over the last 28/)).toBeInTheDocument();
    // The strength session on 11-28 has no Training Load from Garmin.
    expect(
      current.getByText(/1 Activity without Training Load/),
    ).toBeInTheDocument();

    const chart = within(
      screen.getByRole("region", { name: "Load Ratio over time" }),
    );
    expect(
      chart.getByText(/above 1.5 is ramping too fast/i),
    ).toBeInTheDocument();
  });

  it("calls a Load Ratio between 0.8 and 1.3 steady", async () => {
    renderDashboard({
      path: "/load?range=4",
      routes: {
        "/api/activities": () =>
          Response.json(
            ["2026-11-08", "2026-11-15", "2026-11-22", "2026-11-29"].map(
              (date, i) =>
                activity({
                  id: i,
                  kind: "run",
                  startTimeLocal: `${date}T07:00:00`,
                  trainingLoad: 50,
                }),
            ),
          ),
      },
    });

    const current = within(
      await screen.findByRole("region", { name: "Load Ratio" }),
    );
    expect(current.getByText("1.00")).toBeInTheDocument();
    expect(current.getByText(/steady/i)).toBeInTheDocument();
  });

  it("says there is no Load Ratio without Training Load in the last 28 days", async () => {
    renderDashboard({ path: "/load" });

    const current = within(
      await screen.findByRole("region", { name: "Load Ratio" }),
    );
    expect(
      current.getByText(/no Training Load in the last 28 days/i),
    ).toBeInTheDocument();
  });
});
