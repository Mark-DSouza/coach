import { render } from "@testing-library/react";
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

/** Answers for every endpoint the views use, so a test only overrides what it is about. */
export const DEFAULT_ROUTES: Routes = {
  "/api/status": status(),
  "/api/wellness": ok([]),
  "/api/activities": ok([]),
  "/api/summary": ok({}),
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
