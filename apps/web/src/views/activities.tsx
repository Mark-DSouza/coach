import {
  formatMinutesSeconds,
  pace,
  paceFromSpeed,
  type Activity,
  type Lap,
  type Run,
  type StrengthSession,
  type Units,
} from "@coach/core";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { ChartCard, DataTable } from "@/components/chart-card";
import {
  barProps,
  gridProps,
  SERIES_1,
  valueAxisProps,
} from "@/components/chart-parts";
import { QueryState } from "@/components/query-state";
import { DAY_OPTIONS, RangePicker, useRange } from "@/components/range-picker";
import { StatTile } from "@/components/stat-tile";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { lastDays } from "@/lib/dates";
import { formatDay, formatDuration, humanize, MISSING } from "@/lib/format";
import { useActivities, useActivity } from "@/lib/queries";
import { useUnits } from "@/lib/units-context";
import { formatDistance, formatPace, formatWeight } from "@/lib/units";
import { View } from "./view";

export const RECENT_DAYS = 28;

type Filter = "all" | Activity["kind"];

const FILTERS: { value: Filter; label: string; plural: string }[] = [
  { value: "all", label: "All", plural: "Activities" },
  { value: "run", label: "Runs", plural: "Runs" },
  {
    value: "strength",
    label: "Strength Sessions",
    plural: "Strength Sessions",
  },
  { value: "other", label: "Other", plural: "other Activities" },
];

const isFilter = (value: string | null): value is Filter =>
  FILTERS.some((f) => f.value === value);

const bpm = (value: number | undefined) =>
  value === undefined ? MISSING : `${Math.round(value)} bpm`;

const speedPace = (speed: number | undefined) =>
  speed ? paceFromSpeed(speed) : undefined;

/** The figure that says most about an Activity at a glance. */
function headline(activity: Activity, units: Units): string {
  switch (activity.kind) {
    case "run":
      return formatDistance(activity.distanceMeters, units);
    case "strength":
      return activity.activeSets === undefined
        ? formatDuration(activity.durationSeconds)
        : `${activity.activeSets} Sets`;
    case "other":
      return formatDuration(activity.durationSeconds);
  }
}

const KIND_LABEL: Record<Activity["kind"], string> = {
  run: "Run",
  strength: "Strength Session",
  other: "Activity",
};

const title = (activity: Activity) =>
  activity.name ?? humanize(activity.sport ?? KIND_LABEL[activity.kind]);

export function Activities() {
  const [days, setDays] = useRange(DAY_OPTIONS, RECENT_DAYS);
  const [params, setParams] = useSearchParams();
  const asked = params.get("type");
  const filter: Filter = isFilter(asked) ? asked : "all";
  const activities = useActivities(lastDays(days));
  const { units } = useUnits();

  const setFilter = (next: Filter) => {
    setParams(
      (current) => {
        const updated = new URLSearchParams(current);
        if (next === "all") updated.delete("type");
        else updated.set("type", next);
        return updated;
      },
      { replace: true },
    );
  };
  const plural =
    FILTERS.find((f) => f.value === filter)?.plural ?? "Activities";

  return (
    <View title="Activities">
      <div className="flex flex-wrap gap-2">
        <RangePicker options={DAY_OPTIONS} value={days} onChange={setDays} />
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          aria-label="Type"
          value={filter}
          onValueChange={(next) => {
            if (isFilter(next)) setFilter(next);
          }}
        >
          {FILTERS.map((f) => (
            <ToggleGroupItem key={f.value} value={f.value} aria-label={f.label}>
              {f.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <QueryState query={activities}>
        {(list) => {
          const shown = list.filter(
            (a) => filter === "all" || a.kind === filter,
          );
          if (shown.length === 0) {
            return (
              <p className="text-sm text-muted-foreground">
                No {plural} in the last {days} days.
              </p>
            );
          }
          return (
            <ul
              aria-label="Activities"
              className="flex flex-col divide-y rounded-lg border bg-card"
            >
              {shown.map((activity) => (
                <li key={activity.id}>
                  <Link
                    to={`/activities/${activity.id}`}
                    className="flex items-center gap-3 px-4 py-3 hover:bg-accent"
                  >
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-medium">
                        {title(activity)}
                      </span>
                      <span className="text-sm text-muted-foreground">
                        {formatDay(activity.startTimeLocal.slice(0, 10))} ·{" "}
                        {KIND_LABEL[activity.kind]}
                      </span>
                    </span>
                    <span className="flex flex-col items-end text-sm tabular-nums">
                      <span>{headline(activity, units)}</span>
                      <span className="text-muted-foreground">
                        Training Load{" "}
                        {activity.trainingLoad === undefined
                          ? MISSING
                          : Math.round(activity.trainingLoad)}
                      </span>
                    </span>
                    <ChevronRight
                      className="size-4 text-muted-foreground"
                      aria-hidden
                    />
                  </Link>
                </li>
              ))}
            </ul>
          );
        }}
      </QueryState>
    </View>
  );
}

export function ActivityDetail() {
  const id = Number(useParams().id);
  const activity = useActivity(Number.isInteger(id) ? id : undefined);
  return (
    <QueryState query={activity}>
      {(detail) => (
        <View title={title(detail)}>
          {detail.startTimeLocal && (
            <p className="text-sm text-muted-foreground">
              {formatDay(detail.startTimeLocal.slice(0, 10))} ·{" "}
              {KIND_LABEL[detail.kind]}
            </p>
          )}
          {detail.kind === "run" && <RunDetail run={detail} />}
          {detail.kind === "strength" && <StrengthDetail session={detail} />}
          {detail.kind === "other" && (
            <>
              <Figures activity={detail} />
              <p className="text-sm text-muted-foreground">
                Garmin gives no laps or Sets for this Activity.
              </p>
            </>
          )}
        </View>
      )}
    </QueryState>
  );
}

function Figures({
  activity,
  children,
}: {
  activity: Activity;
  children?: ReactNode;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {children}
      <StatTile label="Time" value={formatDuration(activity.durationSeconds)} />
      <StatTile label="Heart rate" value={bpm(activity.averageHeartRate)} />
      <StatTile
        label="Training Load"
        value={
          activity.trainingLoad === undefined
            ? MISSING
            : String(Math.round(activity.trainingLoad))
        }
      />
    </div>
  );
}

function RunDetail({ run }: { run: Run }) {
  const { units } = useUnits();
  const laps = run.laps ?? [];
  const paceUnit = pace(0, units).unit;
  const lapPace = (lap: Lap) => speedPace(lap.averageSpeedMetersPerSecond);
  const chartLaps = laps.map((lap, i) => {
    const secPerKm = lapPace(lap);
    return {
      lap: String(i + 1),
      pace: secPerKm === undefined ? null : pace(secPerKm, units).value,
    };
  });
  return (
    <>
      <Figures activity={run}>
        <StatTile
          label="Distance"
          value={formatDistance(run.distanceMeters, units)}
        />
        <StatTile
          label="Pace"
          value={formatPace(speedPace(run.averageSpeedMetersPerSecond), units)}
        />
      </Figures>
      {laps.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Garmin has no laps for this Run.
        </p>
      ) : (
        <>
          <section
            aria-labelledby="laps-heading"
            className="flex flex-col gap-2 rounded-lg border bg-card p-4"
          >
            <h2 id="laps-heading" className="text-base font-medium">
              Laps
            </h2>
            <p className="text-sm text-muted-foreground">
              The watch's laps, usually one per{" "}
              {units === "metric" ? "km" : "mile"} split.
            </p>
            <DataTable
              columns={["Lap", "Distance", "Time", "Pace", "Heart rate"]}
              rows={laps.map((lap, i) => [
                String(i + 1),
                formatDistance(lap.distanceMeters, units),
                formatDuration(lap.durationSeconds),
                formatPace(lapPace(lap), units),
                bpm(lap.averageHeartRate),
              ])}
            />
          </section>
          <ChartCard
            title="Pace per lap"
            description={`${paceUnit}; faster is higher`}
            height={180}
            table={{
              columns: ["Lap", "Pace"],
              rows: laps.map((lap, i) => [
                String(i + 1),
                formatPace(lapPace(lap), units),
              ]),
            }}
          >
            <BarChart data={chartLaps}>
              <CartesianGrid {...gridProps} />
              <XAxis
                dataKey="lap"
                tick={{ fill: "var(--chart-ink)", fontSize: 12 }}
                tickLine={false}
                axisLine={{ stroke: "var(--chart-axis)" }}
              />
              <YAxis
                {...valueAxisProps}
                reversed
                domain={["dataMin - 20", "dataMax + 20"]}
                tickFormatter={(v: number) => formatMinutesSeconds(v)}
              />
              <Tooltip
                cursor={false}
                content={({ active, payload, label }) => {
                  const value = payload[0]?.value;
                  if (!active || typeof value !== "number") return null;
                  return (
                    <div className="rounded-md border bg-popover px-3 py-2 text-sm shadow-sm">
                      <div className="font-semibold text-popover-foreground">
                        {formatMinutesSeconds(value)} {paceUnit}
                      </div>
                      <div className="text-muted-foreground">Lap {label}</div>
                    </div>
                  );
                }}
              />
              {/* Reversed axis: bars hang from the top, so round the bottom end. */}
              <Bar
                dataKey="pace"
                fill={SERIES_1}
                {...barProps}
                radius={[0, 0, 4, 4]}
              />
            </BarChart>
          </ChartCard>
        </>
      )}
    </>
  );
}

function StrengthDetail({ session }: { session: StrengthSession }) {
  const { units } = useUnits();
  const sets = session.sets ?? [];
  return (
    <>
      <Figures activity={session} />
      {sets.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Garmin has no Sets for this Strength Session.
        </p>
      ) : (
        <section
          aria-labelledby="sets-heading"
          className="flex flex-col gap-2 rounded-lg border bg-card p-4"
        >
          <h2 id="sets-heading" className="text-base font-medium">
            Sets
          </h2>
          <DataTable
            columns={["Set", "Exercise", "Reps", "Weight"]}
            rows={sets.map((set, i) => [
              String(i + 1),
              set.exerciseName ??
                (set.category ? humanize(set.category) : MISSING),
              set.reps === undefined ? MISSING : String(set.reps),
              formatWeight(set.weightKg, units),
            ])}
          />
        </section>
      )}
    </>
  );
}
