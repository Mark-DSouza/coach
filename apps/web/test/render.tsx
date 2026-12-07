import type {
  Activity,
  OtherActivity,
  Run,
  StrengthSession,
  TrainingSummary,
} from "@coach/core";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { vi } from "vitest";
import { App } from "@/App";
import { createApi } from "@/lib/api";
import { createQueryClient } from "@/lib/query-client";

/** A fake Worker: `/api/...` path (without query) to the Response it gives. */
export type Routes = Record<string, () => Response>;

export const status = (
  overrides: { units?: string; daysLeft?: number | null } = {},
) => {
  const daysLeft = overrides.daysLeft === undefined ? 200 : overrides.daysLeft;
  return () =>
    Response.json({
      units: overrides.units ?? "metric",
      garminKey: {
        expiresOn: daysLeft === null ? null : "2027-01-15",
        daysLeft,
      },
    });
};

const ok = (body: unknown) => () => Response.json(body);

/** A Training Summary with nothing in it, its parts overridden by `parts`. */
export const summary = (
  parts: {
    running?: Partial<TrainingSummary["running"]>;
    strength?: Partial<TrainingSummary["strength"]>;
    loadRatio?: Partial<TrainingSummary["loadRatio"]>;
  } = {},
) =>
  ok({
    range: { start: "2026-09-07", end: "2026-11-29" },
    running: {
      runCount: 0,
      distanceMeters: 0,
      weekly: [],
      longRun: undefined,
      easyRuns: [],
      ...parts.running,
    },
    strength: {
      strengthSessionCount: 0,
      volumeKg: 0,
      weekly: [],
      exercises: [],
      ...parts.strength,
    },
    loadRatio: {
      asOf: "2026-11-29",
      acuteDays: 7,
      chronicDays: 28,
      acuteLoad: 0,
      chronicLoad: 0,
      ratio: undefined,
      activitiesWithoutLoad: 0,
      ...parts.loadRatio,
    },
  } satisfies TrainingSummary);

/** Answers for every endpoint the views use, so a test only overrides what it is about. */
export const DEFAULT_ROUTES: Routes = {
  "/api/status": status(),
  "/api/wellness": ok([]),
  "/api/activities": ok([]),
  "/api/summary": summary(),
};

/** Renders the Dashboard at `path`, its /api answered by `routes`. */
export function renderDashboard({
  path = "/",
  routes = {},
}: { path?: string; routes?: Routes } = {}) {
  const all = { ...DEFAULT_ROUTES, ...routes };
  const requests: string[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input), "https://coach.test");
    requests.push(url.pathname + url.search);
    const respond = all[url.pathname];
    return respond
      ? respond()
      : Response.json({ error: "not_found" }, { status: 404 });
  });
  const onUnauthorized = vi.fn();
  const api = createApi({ fetch, onUnauthorized });

  const view = render(
    <MemoryRouter initialEntries={[path]}>
      <App api={api} queryClient={createQueryClient({ retry: false })} />
    </MemoryRouter>,
  );
  return { ...view, requests, onUnauthorized };
}

/** The rows of a chart's table view (or any table in the region), as text, without the header. */
export async function tableRows(region: string): Promise<string[][]> {
  const found = within(await screen.findByRole("region", { name: region }));
  const rows = within(found.getByRole("table")).getAllByRole("row");
  return rows.slice(1).map((row) =>
    within(row)
      .getAllByRole("cell")
      .map((cell) => cell.textContent ?? ""),
  );
}

/** A hand-made Activity of any kind, with every field it doesn't set left undefined. */
export function activity(
  fields: { id: number } & (
    | (Partial<Run> & Pick<Run, "kind">)
    | (Partial<StrengthSession> & Pick<StrengthSession, "kind">)
    | (Partial<OtherActivity> & Pick<OtherActivity, "kind">)
  ),
): Activity {
  const base = {
    name: undefined,
    sport: { run: "running", strength: "strength_training", other: "soccer" }[
      fields.kind
    ],
    startTime: "",
    startTimeLocal: "2026-11-25T07:00:00",
    durationSeconds: undefined,
    trainingLoad: undefined,
    averageHeartRate: undefined,
    maxHeartRate: undefined,
  };
  switch (fields.kind) {
    case "run":
      return {
        ...base,
        distanceMeters: undefined,
        averageSpeedMetersPerSecond: undefined,
        elevationGainMeters: undefined,
        averageCadenceStepsPerMinute: undefined,
        aerobicTrainingEffect: undefined,
        trainingEffectLabel: undefined,
        laps: undefined,
        ...fields,
        kind: "run",
      };
    case "strength":
      return {
        ...base,
        activeSets: undefined,
        totalReps: undefined,
        exercises: undefined,
        sets: undefined,
        ...fields,
        kind: "strength",
      };
    case "other":
      return { ...base, distanceMeters: undefined, ...fields, kind: "other" };
  }
}

export const garminError = (
  code: string,
  status: number,
  extra: Record<string, unknown> = {},
) => {
  return () =>
    Response.json(
      { error: "garmin", code, message: "from Garmin", ...extra },
      { status },
    );
};
