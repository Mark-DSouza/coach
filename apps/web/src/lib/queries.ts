// Data hooks: one per /api endpoint. Views call these and hand the result to <QueryState>,
// which shows loading, sign-in and Garmin error states. Ranges are the Athlete's local dates.
import type {
  Activity,
  DateRange,
  TrainingSummary,
  Units,
  Wellness,
} from "@coach/core";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import type { Api, ApiError } from "./api";

export const ApiContext = createContext<Api | null>(null);

export function useApi(): Api {
  const api = useContext(ApiContext);
  if (!api) throw new Error("useApi needs an <ApiContext> provider");
  return api;
}

/** GET /api/status (apps/worker/src/api/status.ts). */
export interface Status {
  units: Units;
  garminKey: { expiresOn: string | null; daysLeft: number | null };
}

export type ApiQuery<T> = UseQueryResult<T, ApiError>;

function useGet<T>(path: string, enabled = true): ApiQuery<T> {
  const api = useApi();
  return useQuery<T, ApiError>({
    queryKey: [path],
    queryFn: () => api.get<T>(path),
    enabled,
  });
}

const withRange = (path: string, { start, end }: DateRange) =>
  `${path}?${new URLSearchParams({ start, end }).toString()}`;

export function useStatus(): ApiQuery<Status> {
  return useGet<Status>("/api/status");
}

/** One Wellness per day of the range, oldest first. */
export function useWellness(range: DateRange): ApiQuery<Wellness[]> {
  return useGet<Wellness[]>(withRange("/api/wellness", range));
}

/** The range's Activities, newest first, without laps or Sets. */
export function useActivities(range: DateRange): ApiQuery<Activity[]> {
  return useGet<Activity[]>(withRange("/api/activities", range));
}

/** One Activity with its detail: laps for a Run, Sets for a Strength Session. */
export function useActivity(id: number | undefined): ApiQuery<Activity> {
  return useGet<Activity>(`/api/activities/${id ?? ""}`, id !== undefined);
}

/** The Training Summary for the range, Load Ratio as of its last day. */
export function useSummary(range: DateRange): ApiQuery<TrainingSummary> {
  return useGet<TrainingSummary>(withRange("/api/summary", range));
}
