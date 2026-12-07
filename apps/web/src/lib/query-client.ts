import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "./api";

/**
 * Garmin data changes a few times a day, so answers stay fresh for 5 minutes. Only a dropped
 * connection is retried: retrying a rate limit or an expired key just makes it worse.
 */
export function createQueryClient({
  retry = true,
}: { retry?: boolean } = {}): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 5 * 60_000,
        refetchOnWindowFocus: false,
        retry: (failures, error) =>
          retry &&
          failures < 2 &&
          error instanceof ApiError &&
          error.status === 0,
      },
    },
  });
}
