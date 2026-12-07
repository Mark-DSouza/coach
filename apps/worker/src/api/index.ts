// Dashboard API: thin JSON wrappers around core. Only reached with a valid session (see app.ts).
// Every response is `no-store`: it is the Athlete's live Garmin data.
import { trainingSummary, trainingSummaryRange } from "@coach/core";
import { garminClient } from "../garmin";
import type { Session } from "../session";
import { apiErrorResponse, errorResponse } from "./errors";
import { dateRange } from "./range";
import { status } from "./status";

/** Default ranges when the Dashboard doesn't send `start`/`end`. */
const DEFAULT_DAYS = { wellness: 14, activities: 28, summary: 84 } as const;

function json(body: unknown): Response {
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}

async function route(
  request: Request,
  env: Env,
  session: Session,
): Promise<Response> {
  const url = new URL(request.url);
  const { pathname } = url;
  if (request.method !== "GET") {
    return errorResponse({ error: "not_found" }, 404);
  }

  switch (pathname) {
    case "/api/me":
      return json({ email: session.email });
    case "/api/status":
      return json(await status(env));
    case "/api/wellness":
      return json(
        await garminClient(env).getWellness(
          dateRange(url, DEFAULT_DAYS.wellness),
        ),
      );
    case "/api/activities":
      return json(
        await garminClient(env).listActivities(
          dateRange(url, DEFAULT_DAYS.activities),
        ),
      );
    case "/api/summary": {
      const range = dateRange(url, DEFAULT_DAYS.summary);
      // Listed, not fetched one by one: only the list carries strength totals. The range is
      // stretched so the Load Ratio's 28 days are covered.
      const activities = await garminClient(env).listActivities(
        trainingSummaryRange(range),
      );
      return json(trainingSummary(activities, range));
    }
  }

  const activity = /^\/api\/activities\/(\d+)$/.exec(pathname);
  if (activity) {
    return json(await garminClient(env).getActivity(Number(activity[1])));
  }

  return errorResponse({ error: "not_found" }, 404);
}

export async function handleApi(
  request: Request,
  env: Env,
  session: Session,
): Promise<Response> {
  try {
    return await route(request, env, session);
  } catch (error) {
    return apiErrorResponse(error);
  }
}
