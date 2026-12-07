import { weight, type ExerciseVolume, type TrainingSummary } from "@coach/core";
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { ChartCard } from "@/components/chart-card";
import {
  barProps,
  dateAxisProps,
  gridProps,
  SERIES_1,
  valueAxisProps,
  valueTooltip,
} from "@/components/chart-parts";
import { QueryState } from "@/components/query-state";
import { RangePicker, useRange, WEEK_OPTIONS } from "@/components/range-picker";
import { StatTile } from "@/components/stat-tile";
import { lastWeeks } from "@/lib/dates";
import { formatShortDate, humanize } from "@/lib/format";
import { useSummary } from "@/lib/queries";
import { useUnits } from "@/lib/units-context";
import { formatVolume } from "@/lib/units";
import { View } from "./view";
import { TREND_WEEKS } from "./running";

/** How many of the highest-volume exercises count as the main exercises. */
export const MAIN_EXERCISES = 6;

/** Garmin's exercise name, or its category when it gives only that. */
export const exerciseName = (
  exercise: Pick<ExerciseVolume, "category" | "subCategory">,
) => humanize(exercise.subCategory ?? exercise.category);

export function Strength() {
  const [weeks, setWeeks] = useRange(WEEK_OPTIONS, TREND_WEEKS);
  const summary = useSummary(lastWeeks(weeks));
  return (
    <View title="Strength">
      <RangePicker options={WEEK_OPTIONS} value={weeks} onChange={setWeeks} />
      <QueryState query={summary}>
        {(data) => <StrengthCharts strength={data.strength} />}
      </QueryState>
    </View>
  );
}

function StrengthCharts({
  strength,
}: {
  strength: TrainingSummary["strength"];
}) {
  const { units } = useUnits();
  const unit = weight(0, units).unit;
  const main = strength.exercises
    .filter((e) => e.volumeKg > 0)
    .slice(0, MAIN_EXERCISES);
  const exercises = main.map((e) => ({
    name: exerciseName(e),
    volume: Math.round(weight(e.volumeKg, units).value),
  }));
  const weekly = strength.weekly.map((w) => ({
    weekStart: w.weekStart,
    strengthSessions: w.strengthSessionCount,
  }));
  const strengthSessionsText = (n: number) =>
    `${n} ${n === 1 ? "Strength Session" : "Strength Sessions"}`;

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <StatTile
          label="Strength Sessions"
          value={String(strength.strengthSessionCount)}
        />
        <StatTile label="Volume" value={formatVolume(strength.volumeKg, units)}>
          <p>Reps × weight, every exercise</p>
        </StatTile>
      </div>

      <ChartCard
        title="Strength Sessions per week"
        description="Monday to Sunday"
        table={{
          columns: ["Week of", "Strength Sessions"],
          rows: strength.weekly.map((w) => [
            formatShortDate(w.weekStart),
            String(w.strengthSessionCount),
          ]),
        }}
      >
        <BarChart data={weekly}>
          <CartesianGrid {...gridProps} />
          <XAxis dataKey="weekStart" {...dateAxisProps} />
          <YAxis {...valueAxisProps} allowDecimals={false} />
          <Tooltip
            content={valueTooltip(strengthSessionsText)}
            cursor={false}
          />
          <Bar dataKey="strengthSessions" fill={SERIES_1} {...barProps} />
        </BarChart>
      </ChartCard>

      <ChartCard
        title="Volume per main exercise"
        description={`The ${MAIN_EXERCISES} exercises with the most volume (reps × weight), ${unit}`}
        empty={main.length === 0 && "No exercise volume in this range."}
        height={Math.max(160, exercises.length * 36)}
        table={{
          columns: ["Exercise", "Volume"],
          rows: main.map((e) => [
            exerciseName(e),
            formatVolume(e.volumeKg, units),
          ]),
        }}
      >
        <BarChart data={exercises} layout="vertical" margin={{ left: 8 }}>
          <CartesianGrid {...gridProps} vertical horizontal={false} />
          <XAxis type="number" {...valueAxisProps} axisLine={false} />
          <YAxis
            type="category"
            dataKey="name"
            width={120}
            tick={{ fill: "var(--chart-ink)", fontSize: 12 }}
            tickLine={false}
            axisLine={{ stroke: "var(--chart-axis)" }}
          />
          <Tooltip
            content={({ active, payload }) => {
              const row = payload[0]?.payload as
                (typeof exercises)[number] | undefined;
              if (!active || !row) return null;
              return (
                <div className="rounded-md border bg-popover px-3 py-2 text-sm shadow-sm">
                  <div className="font-semibold text-popover-foreground">
                    {row.volume.toLocaleString("en-GB")} {unit}
                  </div>
                  <div className="text-muted-foreground">{row.name}</div>
                </div>
              );
            }}
            cursor={false}
          />
          <Bar
            dataKey="volume"
            fill={SERIES_1}
            {...barProps}
            radius={[0, 4, 4, 0]}
          />
        </BarChart>
      </ChartCard>
    </>
  );
}
