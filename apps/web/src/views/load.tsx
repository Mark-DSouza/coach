import {
  dailyLoad,
  dailyLoadRange,
  loadRatio,
  type Activity,
  type DateRange,
  type LoadRatio,
} from "@coach/core";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartCard } from "@/components/chart-card";
import {
  barProps,
  dateAxisProps,
  gridProps,
  lineProps,
  SERIES_1,
  valueAxisProps,
  valueTooltip,
} from "@/components/chart-parts";
import { QueryState } from "@/components/query-state";
import { RangePicker, useRange, WEEK_OPTIONS } from "@/components/range-picker";
import { StatTile } from "@/components/stat-tile";
import { lastWeeks } from "@/lib/dates";
import { formatShortDate, MISSING } from "@/lib/format";
import { useActivities } from "@/lib/queries";
import { View } from "./view";
import { TREND_WEEKS } from "./running";

// Load Ratio bands, from the Coaching Principles (apps/worker/src/coaching-principles.md).
export const STEADY_LOW = 0.8;
export const RISING_FAST = 1.3;
export const RAMPING_TOO_FAST = 1.5;

/** How the Coach would read a Load Ratio. */
export function describeRatio(ratio: number): string {
  if (ratio > RAMPING_TOO_FAST) return "Ramping too fast: cut back this week";
  if (ratio > RISING_FAST) return "Rising fast: hold or ease off";
  if (ratio >= STEADY_LOW) return "Steady building";
  return "Below your recent load";
}

const showRatio = (ratio: number | undefined) =>
  ratio === undefined ? MISSING : ratio.toFixed(2);
const showLoad = (load: number) => String(Math.round(load));

export function Load() {
  const [weeks, setWeeks] = useRange(WEEK_OPTIONS, TREND_WEEKS);
  const range = lastWeeks(weeks);
  // 28 more days than shown, so the first day's Load Ratio has its window too.
  const activities = useActivities(dailyLoadRange(range));
  return (
    <View title="Load">
      <RangePicker options={WEEK_OPTIONS} value={weeks} onChange={setWeeks} />
      <QueryState query={activities}>
        {(list) => <LoadCharts activities={list} range={range} />}
      </QueryState>
    </View>
  );
}

function CurrentRatio({ current }: { current: LoadRatio }) {
  const without = current.activitiesWithoutLoad;
  return (
    <StatTile
      label="Load Ratio"
      value={current.ratio === undefined ? undefined : showRatio(current.ratio)}
      missing="No Training Load in the last 28 days"
    >
      {current.ratio !== undefined && <p>{describeRatio(current.ratio)}</p>}
      <p>
        {showLoad(current.acuteLoad)} in the last 7 days against{" "}
        {showLoad(current.chronicLoad)} a week over the last 28
      </p>
      {without > 0 && (
        <p>
          {without} {without === 1 ? "Activity" : "Activities"} without Training
          Load from Garmin, counted as 0
        </p>
      )}
    </StatTile>
  );
}

function LoadCharts({
  activities,
  range,
}: {
  activities: Activity[];
  range: DateRange;
}) {
  const days = dailyLoad(activities, range);
  const current = loadRatio(activities, range.end);
  const chartDays = days.map((d) => ({
    date: d.date,
    trainingLoad: d.trainingLoad,
    loadRatio: d.loadRatio ?? null,
  }));
  const top = Math.max(
    RAMPING_TOO_FAST + 0.5,
    ...days.map((d) => d.loadRatio ?? 0),
  );

  return (
    <>
      <CurrentRatio current={current} />

      <ChartCard
        title="Training Load per day"
        description="Garmin's Training Load, all Activities added up"
        table={{
          columns: ["Date", "Training Load"],
          rows: days.map((d) => [
            formatShortDate(d.date),
            showLoad(d.trainingLoad),
          ]),
        }}
      >
        <BarChart data={chartDays}>
          <CartesianGrid {...gridProps} />
          <XAxis dataKey="date" {...dateAxisProps} />
          <YAxis {...valueAxisProps} />
          <Tooltip content={valueTooltip(showLoad)} cursor={false} />
          <Bar dataKey="trainingLoad" fill={SERIES_1} {...barProps} />
        </BarChart>
      </ChartCard>

      <ChartCard
        title="Load Ratio over time"
        description={`Last 7 days against the weekly average of the last 28. ${STEADY_LOW}–${RISING_FAST} is steady building; above ${RISING_FAST} is rising fast; above ${RAMPING_TOO_FAST} is ramping too fast.`}
        table={{
          columns: ["Date", "Load Ratio"],
          rows: days.map((d) => [
            formatShortDate(d.date),
            showRatio(d.loadRatio),
          ]),
        }}
      >
        <LineChart data={chartDays}>
          <CartesianGrid {...gridProps} />
          <ReferenceArea
            y1={RISING_FAST}
            y2={RAMPING_TOO_FAST}
            fill="var(--status-warning)"
            fillOpacity={0.12}
            ifOverflow="extendDomain"
            label={{
              value: "Rising fast",
              position: "insideTopLeft",
              fill: "var(--chart-ink)",
              fontSize: 11,
            }}
          />
          <ReferenceArea
            y1={RAMPING_TOO_FAST}
            y2={top}
            fill="var(--status-critical)"
            fillOpacity={0.1}
            ifOverflow="extendDomain"
            label={{
              value: "Ramping too fast",
              position: "insideTopLeft",
              fill: "var(--chart-ink)",
              fontSize: 11,
            }}
          />
          <ReferenceLine y={1} stroke="var(--chart-axis)" />
          <XAxis dataKey="date" {...dateAxisProps} />
          <YAxis
            {...valueAxisProps}
            domain={[0, top]}
            tickFormatter={(v: number) => v.toFixed(1)}
          />
          <Tooltip content={valueTooltip((v) => v.toFixed(2))} />
          <Line
            dataKey="loadRatio"
            stroke={SERIES_1}
            {...lineProps}
            dot={false}
          />
        </LineChart>
      </ChartCard>
    </>
  );
}
