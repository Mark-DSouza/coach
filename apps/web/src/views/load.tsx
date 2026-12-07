import {
  ACUTE_DAYS,
  CHRONIC_DAYS,
  dailyLoad,
  dailyLoadRange,
  LOAD_RATIO_BANDS,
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

const { steadyLow, risingFast, rampingTooFast } = LOAD_RATIO_BANDS;

/** How the Coach would read a Load Ratio. */
export function describeRatio(ratio: number): string {
  if (ratio > rampingTooFast) return "Ramping too fast: cut back this week";
  if (ratio > risingFast) return "Rising fast: hold or ease off";
  if (ratio >= steadyLow) return "Steady building";
  return "Below your recent load";
}

const showRatio = (ratio: number | undefined) =>
  ratio === undefined ? MISSING : ratio.toFixed(2);
const showLoad = (load: number) => String(Math.round(load));

export function Load() {
  const [weeks, setWeeks] = useRange(WEEK_OPTIONS, TREND_WEEKS);
  const range = lastWeeks(weeks);
  // Reaches back before the first day shown, so its Load Ratio has its window too.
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
      missing={`No Training Load in the last ${current.chronicDays} days`}
    >
      {current.ratio !== undefined && <p>{describeRatio(current.ratio)}</p>}
      <p>
        {showLoad(current.acuteLoad)} in the last {current.acuteDays} days
        against {showLoad(current.chronicLoad)} a week over the last{" "}
        {current.chronicDays}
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
    rampingTooFast + 0.5,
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
        description={`Last ${ACUTE_DAYS} days against the weekly average of the last ${CHRONIC_DAYS}. ${steadyLow}–${risingFast} is steady building; above ${risingFast} is rising fast; above ${rampingTooFast} is ramping too fast.`}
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
            y1={risingFast}
            y2={rampingTooFast}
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
            y1={rampingTooFast}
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
