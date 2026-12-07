// Domain logic shared by the Coach and the Dashboard. Must not depend on Cloudflare (ADR-0004).
export type * from "./types";
export {
  GarminClient,
  GARMIN_BASE_URL,
  type Fetch,
  type FetchResponse,
  type GarminClientOptions,
} from "./garmin/client";
export { GarminError, type GarminErrorCode } from "./garmin/errors";
export {
  MemoryTokenStore,
  type GarminToken,
  type TokenStore,
} from "./garmin/token-store";
export { readLaps, readSets } from "./garmin/fit";
export { dateRangeProblem, isCalendarDate, MAX_RANGE_DAYS } from "./date-range";
export { addDays } from "./garmin/dates";
export {
  ACUTE_DAYS,
  CHRONIC_DAYS,
  dailyLoad,
  LOAD_RATIO_BANDS,
  dailyLoadRange,
  loadRatio,
  loadRatioRange,
  trainingLoad,
  type DailyLoad,
  type LoadRatio,
} from "./summary/load";
export {
  trainingSummary,
  trainingSummaryRange,
  type ExerciseVolume,
  type RunFigures,
  type RunningSummary,
  type StrengthSummary,
  type TrainingSummary,
  type WeeklyRunning,
  type WeeklyStrength,
} from "./summary/training-summary";
export {
  distance,
  formatMinutesSeconds,
  pace,
  paceFromSpeed,
  weight,
  type Measure,
  type Units,
} from "./summary/units";
