// Throwaway spike for issue #4: latency and status summary of every call in out/calls.jsonl.
//
//   node stats.ts

import { readFileSync } from "node:fs";

type Call = {
  name: string;
  status: number;
  ms: number;
  bytes: number;
  limitHeaders: Record<string, string>;
};

const calls = readFileSync(
  new URL("./out/calls.jsonl", import.meta.url),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => JSON.parse(line) as Call);

const pct = (sorted: number[], p: number) =>
  sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];

function summarise(label: string, subset: Call[]) {
  const ms = subset.map((c) => c.ms).sort((a, b) => a - b);
  console.log(
    `${label.padEnd(28)} n=${String(subset.length).padStart(3)}  p50=${pct(ms, 50)}ms  p95=${pct(ms, 95)}ms  max=${ms.at(-1)}ms`,
  );
}

const statuses: Record<number, number> = {};
for (const c of calls) statuses[c.status] = (statuses[c.status] ?? 0) + 1;
console.log("status counts:", JSON.stringify(statuses));
console.log(
  "calls with rate-limit headers:",
  calls.filter((c) => Object.keys(c.limitHeaders).length).length,
);
summarise("all", calls);
summarise(
  "200 only",
  calls.filter((c) => c.status === 200),
);
summarise(
  "200, >100 KB",
  calls.filter((c) => c.status === 200 && c.bytes > 100_000),
);
summarise(
  "activity downloads",
  calls.filter((c) => c.name.startsWith("download-")),
);

// Activity list coverage behind the ADR-0007 recommendation.
type Listed = {
  activityType: { typeKey: string };
  activityTrainingLoad?: number | null;
  directWorkoutRpe?: number | null;
  summarizedExerciseSets?: unknown[] | null;
};
const listed = JSON.parse(
  readFileSync(
    new URL("./out/json/activities-search-100.json", import.meta.url),
    "utf8",
  ),
) as Listed[];
const RUN_TYPES = ["running", "treadmill_running", "track_running"];
const groups: Record<string, Listed[]> = {
  "all Activities": listed,
  Runs: listed.filter((a) => RUN_TYPES.includes(a.activityType.typeKey)),
  "Strength Sessions": listed.filter(
    (a) => a.activityType.typeKey === "strength_training",
  ),
};
for (const [label, group] of Object.entries(groups)) {
  const loads = group
    .map((a) => a.activityTrainingLoad)
    .filter((l): l is number => typeof l === "number")
    .sort((a, b) => a - b);
  const has = (pick: (a: Listed) => unknown) =>
    group.filter((a) => pick(a) != null).length;
  console.log(
    `${label}: n=${group.length}, activityTrainingLoad on ${loads.length}, ` +
      `load ${Math.round(loads[0] ?? 0)}–${Math.round(loads.at(-1) ?? 0)} ` +
      `(median ${Math.round(loads[Math.floor(loads.length / 2)] ?? 0)}), ` +
      `directWorkoutRpe on ${has((a) => a.directWorkoutRpe)}, ` +
      `summarizedExerciseSets on ${has((a) => a.summarizedExerciseSets)}`,
  );
}
