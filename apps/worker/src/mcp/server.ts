// The Coach as an MCP server (ADR-0006). Tools return computed results from @coach/core, not raw
// Garmin responses; the Coaching Principles are the server instructions.
import {
  ACUTE_DAYS,
  CHRONIC_DAYS,
  dateRangeProblem,
  GarminError,
  isCalendarDate,
  MAX_RANGE_DAYS,
  trainingSummary,
  trainingSummaryRange,
  type Activity,
  type GarminClient,
  type Wellness,
} from "@coach/core";
import {
  createMcpHandler,
  McpServer,
  type CallToolResult,
  type McpHttpHandler,
} from "@modelcontextprotocol/server";
import { z } from "zod";
import principles from "../coaching-principles.md";
import { ProfileEditError, readProfile, updateProfile } from "../profile";

export interface CoachDeps {
  garmin: Pick<GarminClient, "listActivities" | "getActivity" | "getWellness">;
  env: Pick<Env, "PROFILE_BUCKET">;
  now?: () => Date;
}

const NULL_MEANS_MISSING =
  "A null field means Garmin did not provide it: say so, never estimate it.";

const date = z
  .string()
  .refine(isCalendarDate, "Use a real date as YYYY-MM-DD")
  .describe("A local calendar date, YYYY-MM-DD");
// The same check as the Dashboard's /api ranges.
const range = z
  .object({
    start: date.describe("First day, inclusive, YYYY-MM-DD"),
    end: date.describe("Last day, inclusive, YYYY-MM-DD"),
  })
  .superRefine((r, ctx) => {
    const problem = dateRangeProblem(r);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  })
  .describe(`At most ${String(MAX_RANGE_DAYS)} days`);

export function createCoachServer(deps: CoachDeps): McpServer {
  const server = new McpServer(
    { name: "coach", version: "1.0.0" },
    { instructions: principles },
  );
  const readOnly = { readOnlyHint: true, openWorldHint: false };

  server.registerTool(
    "get_wellness",
    {
      title: "Wellness",
      description: `The Athlete's daily Wellness for a date range, oldest first: sleep, resting heart rate and HRV. ${NULL_MEANS_MISSING}`,
      inputSchema: z.object({ range }),
      annotations: readOnly,
    },
    ({ range }) =>
      garminCall(async () => {
        const days = await deps.garmin.getWellness(range);
        return { days, missing: missingWellness(days) };
      }),
  );

  server.registerTool(
    "list_activities",
    {
      title: "Activities",
      description: `Activities that started on the range's days (local dates), newest first, optionally only one kind. No laps or Sets: use get_activity for those. Distances in meters, durations in seconds, speeds in m/s. ${NULL_MEANS_MISSING}`,
      inputSchema: z.object({
        range,
        kind: z
          .enum(["run", "strength", "other"])
          .optional()
          .describe("run, strength (Strength Sessions) or other (e.g. soccer)"),
      }),
      annotations: readOnly,
    },
    ({ range, kind }) =>
      garminCall(async () => {
        const all = await deps.garmin.listActivities(range);
        const activities = kind ? all.filter((a) => a.kind === kind) : all;
        return { activities, missing: missingLoad(activities) };
      }),
  );

  server.registerTool(
    "get_activity",
    {
      title: "Activity detail",
      description: `One Activity by id. A Run includes its laps (the splits, e.g. each auto-lap kilometer); a Strength Session includes its Sets (exercise, reps, weight in kg). ${NULL_MEANS_MISSING}`,
      inputSchema: z.object({
        id: z
          .number()
          .int()
          .positive()
          .describe("Activity id from list_activities"),
      }),
      annotations: readOnly,
    },
    ({ id }) =>
      garminCall(async () => {
        const activity = await deps.garmin.getActivity(id);
        return { activity, missing: missingDetail(activity) };
      }),
  );

  server.registerTool(
    "get_training_summary",
    {
      title: "Training Summary",
      description: `The Training Summary for a date range: running distance per week, long run, Easy Run pace and heart rate, strength volume per exercise, and the Load Ratio (${String(ACUTE_DAYS)} days against the weekly average of ${String(CHRONIC_DAYS)}) as of the range's end. Metric units. ${NULL_MEANS_MISSING}`,
      inputSchema: z.object({ range }),
      annotations: readOnly,
    },
    ({ range }) =>
      garminCall(async () => {
        const activities = await deps.garmin.listActivities(
          trainingSummaryRange(range),
        );
        const summary = trainingSummary(activities, range);
        const missing: string[] = [];
        if (summary.loadRatio.ratio === undefined) {
          missing.push(
            `No Load Ratio: there is no Training Load in the ${String(CHRONIC_DAYS)} days. Don't estimate one.`,
          );
        }
        if (summary.loadRatio.activitiesWithoutLoad > 0) {
          missing.push(
            `${String(summary.loadRatio.activitiesWithoutLoad)} Activities in the Load Ratio windows have no Training Load from Garmin and count as 0.`,
          );
        }
        return { summary, missing };
      }),
  );

  server.registerTool(
    "get_profile",
    {
      title: "Athlete Profile",
      description:
        "The Athlete Profile (markdown): goals, goal race, weekly structure, strength split, injuries, preferences, Plan, and `units` (metric or imperial) to answer in. Read it before advising.",
      annotations: readOnly,
    },
    async () => {
      const profile = await readProfile(deps.env);
      return json({
        units: profile.units,
        markdown: profile.markdown,
        ...(profile.isTemplate && {
          note: "No Athlete Profile is saved yet; this is the empty template. Ask the Athlete to fill it in and save it with update_profile.",
        }),
      });
    },
  );

  server.registerTool(
    "update_profile",
    {
      title: "Update Athlete Profile",
      description:
        "Changes the Athlete Profile with exact text replacements, applied in order; each `find` must occur exactly once in the current profile (read it with get_profile first). To switch units, replace `units: metric` with `units: imperial` or back. Every update also keeps a dated copy. Only save what the Athlete agreed to.",
      inputSchema: z.object({
        changes: z
          .array(
            z.object({
              find: z
                .string()
                .min(1)
                .describe("Exact text in the current profile"),
              replace: z.string().describe("Text to put in its place"),
            }),
          )
          .min(1),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async ({ changes }) => {
      try {
        const saved = await updateProfile(deps.env, changes, deps.now?.());
        return json({
          units: saved.units,
          markdown: saved.markdown,
          savedCopy: saved.historyKey,
        });
      } catch (error) {
        if (error instanceof ProfileEditError) return failure(error.message);
        throw error;
      }
    },
  );

  return server;
}

/** A stateless streamable-HTTP handler: a fresh server per request, no sessions to store. */
export function createCoachMcpHandler(deps: CoachDeps): McpHttpHandler {
  return createMcpHandler(() => createCoachServer(deps), {
    legacy: "stateless",
  });
}

function json(value: unknown): CallToolResult {
  // Keep undefined fields as null so a missing value is visible rather than silently absent.
  const text = JSON.stringify(
    value,
    (_key, v: unknown) => (v === undefined ? null : v),
    2,
  );
  return { content: [{ type: "text", text }] };
}

function failure(message: string): CallToolResult {
  return { content: [{ type: "text", text: message }], isError: true };
}

async function garminCall(
  compute: () => Promise<unknown>,
): Promise<CallToolResult> {
  try {
    return json(await compute());
  } catch (error) {
    if (error instanceof GarminError) return failure(garminMessage(error));
    throw error;
  }
}

function garminMessage(error: GarminError): string {
  switch (error.code) {
    case "auth":
      return "Garmin rejected the Personal API key: it is invalid or has expired. The Athlete needs to issue a new key. No data is available until then.";
    case "rate-limited":
      return `Garmin is rate-limiting requests${error.retryAfterSeconds ? `; retry in ${String(error.retryAfterSeconds)} seconds` : ""}. No data was returned.`;
    case "unavailable":
      return "Garmin is unavailable right now. No data was returned; try again later.";
    case "request":
      return `Garmin rejected the request: ${error.message}`;
  }
}

function missingWellness(days: Wellness[]): string[] {
  const without = (label: string, isMissing: (d: Wellness) => boolean) => {
    const dates = days.filter(isMissing).map((d) => d.date);
    return dates.length
      ? [`No ${label} from Garmin for ${dates.join(", ")}.`]
      : [];
  };
  return [
    ...without("sleep", (d) => d.sleep === undefined),
    ...without("HRV", (d) => d.hrv?.lastNightAverageMs === undefined),
    ...without("resting heart rate", (d) => d.restingHeartRate === undefined),
  ];
}

function missingLoad(activities: Activity[]): string[] {
  const ids = activities
    .filter((a) => a.trainingLoad === undefined)
    .map((a) => a.id);
  return ids.length
    ? [`No Training Load from Garmin for Activities ${ids.join(", ")}.`]
    : [];
}

function missingDetail(activity: Activity): string[] {
  const missing = missingLoad([activity]);
  if (activity.kind === "run" && !activity.laps?.length) {
    missing.push("No laps (splits) for this Run.");
  }
  if (activity.kind === "strength" && !activity.sets?.length) {
    missing.push("No Sets recorded for this Strength Session.");
  }
  return missing;
}
