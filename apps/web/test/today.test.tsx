import type { Wellness } from "@coach/core";
import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderDashboard } from "./render";

function day(date: string, fields: Partial<Wellness> = {}): Wellness {
  return {
    date,
    restingHeartRate: undefined,
    sleep: undefined,
    hrv: undefined,
    ...fields,
  };
}

const sleep = (hours: number, score?: number) => ({
  durationSeconds: hours * 3600,
  deepSeconds: undefined,
  lightSeconds: undefined,
  remSeconds: undefined,
  awakeSeconds: undefined,
  score,
  averageHeartRate: undefined,
});

const hrv = (lastNightAverageMs: number, status?: string) => ({
  lastNightAverageMs,
  weeklyAverageMs: undefined,
  status,
  baselineLowMs: undefined,
  baselineHighMs: undefined,
});

/** Seven nights of 7 h, resting HR 50 and HRV 60 ms, then last night. */
function week(lastNight: Partial<Wellness>): Wellness[] {
  const days = ["01", "02", "03", "04", "05", "06", "07"].map((d) =>
    day(`2026-12-${d}`, {
      restingHeartRate: 50,
      sleep: sleep(7),
      hrv: hrv(60),
    }),
  );
  return [...days, day("2026-12-08", lastNight)];
}

const wellness = (days: Wellness[]) => () => Response.json(days);

async function tile(name: string) {
  return within(await screen.findByRole("region", { name }));
}

describe("Today", () => {
  it("compares last night's sleep, resting HR and HRV with the 7-day baseline", async () => {
    renderDashboard({
      routes: {
        "/api/wellness": wellness(
          week({
            restingHeartRate: 54,
            sleep: sleep(7.5, 82),
            hrv: hrv(52, "UNBALANCED"),
          }),
        ),
      },
    });

    const sleepTile = await tile("Sleep");
    expect(sleepTile.getByText("7h 30m")).toBeInTheDocument();
    expect(sleepTile.getByText(/30m more than/)).toBeInTheDocument();
    expect(sleepTile.getByText(/7-day baseline 7h 00m/)).toBeInTheDocument();
    expect(sleepTile.getByText(/score 82/i)).toBeInTheDocument();

    const restingHr = await tile("Resting HR");
    expect(restingHr.getByText("54 bpm")).toBeInTheDocument();
    expect(restingHr.getByText(/4 bpm above/)).toBeInTheDocument();
    expect(restingHr.getByText(/7-day baseline 50 bpm/)).toBeInTheDocument();

    const hrvTile = await tile("HRV");
    expect(hrvTile.getByText("52 ms")).toBeInTheDocument();
    expect(hrvTile.getByText(/8 ms below/)).toBeInTheDocument();
    expect(hrvTile.getByText(/unbalanced/i)).toBeInTheDocument();
  });

  it("says when Garmin doesn't provide HRV, rather than hiding it", async () => {
    renderDashboard({
      routes: {
        "/api/wellness": wellness(
          week({ restingHeartRate: 50, sleep: sleep(7) }),
        ),
      },
    });

    const hrvTile = await tile("HRV");
    expect(hrvTile.getByText("HRV not provided by Garmin")).toBeInTheDocument();
  });

  it("says when last night hasn't synced yet, and when there is no baseline", async () => {
    renderDashboard({
      routes: {
        "/api/wellness": wellness([
          day("2026-12-07", { restingHeartRate: 50 }),
          day("2026-12-08"),
        ]),
      },
    });

    expect(
      (await tile("Sleep")).getByText("Sleep not provided by Garmin"),
    ).toBeInTheDocument();
    expect(
      (await tile("Resting HR")).getByText("Resting HR not provided by Garmin"),
    ).toBeInTheDocument();
    expect(
      (await tile("Resting HR")).getByText(/7-day baseline 50 bpm/),
    ).toBeInTheDocument();
    expect(
      (await tile("HRV")).getByText(/no 7-day baseline yet/i),
    ).toBeInTheDocument();
  });
});
