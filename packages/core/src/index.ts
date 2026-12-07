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
