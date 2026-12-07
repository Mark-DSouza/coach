import {
  distance,
  formatMinutesSeconds,
  pace,
  type RunFigures,
  type TrainingSummary,
  type Units,
} from "@coach/core";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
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
import { useSummary } from "@/lib/queries";
import { useUnits } from "@/lib/units-context";
import { formatDistance, formatPace } from "@/lib/units";
import { View } from "./view";

/** Default range for trends. */
export const TREND_WEEKS = 12;

const distanceUnit = (units: Units) => distance(0, units).unit;
const bpm = (value: number | undefined) =>
  value === undefined ? MISSING : `${Math.round(value)} bpm`;

export function Running() {
  const [weeks, setWeeks] = useRange(WEEK_OPTIONS, TREND_WEEKS);
  const summary = useSummary(lastWeeks(weeks));
  return (
    <View title="Running">
      <RangePicker options={WEEK_OPTIONS} value={weeks} onChange={setWeeks} />
      <QueryState query={summary}>
        {(data) => <RunningCharts running={data.running} />}
      </QueryState>
    </View>
  );
}

function RunningCharts({ running }: { running: TrainingSummary["running"] }) {
  const { units } = useUnits();
  const unit = distanceUnit(units);
  const toDistance = (m: number | undefined) =>
    m === undefined ? null : distance(m, units).value;
  const toPace = (secPerKm: number | undefined) =>
    secPerKm === undefined ? null : pace(secPerKm, units).value;

  const weekly = running.weekly.map((w) => ({
    weekStart: w.weekStart,
    distance: toDistance(w.distanceMeters),
    longRun: toDistance(w.longRunMeters),
  }));
  const easy = running.easyRuns.map((run: RunFigures) => ({
    date: run.date,
    pace: toPace(run.paceSecondsPerKm),
    heartRate: run.averageHeartRate ?? null,
  }));
  const noEasyRuns = easy.length === 0 && "No Easy Runs in this range.";
  const paceUnit = pace(0, units).unit;
  const showDistance = (value: number) => `${value.toFixed(1)} ${unit}`;
  const showPace = (value: number) =>
    `${formatMinutesSeconds(value)} ${paceUnit}`;

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatTile
          label="Distance"
          value={formatDistance(running.distanceMeters, units)}
        />
        <StatTile label="Runs" value={String(running.runCount)} />
        <StatTile
          label="Longest run"
          value={
            running.longRun &&
            formatDistance(running.longRun.distanceMeters, units)
          }
          missing="No Runs in this range"
        >
          {running.longRun && (
            <p>
              {formatShortDate(running.longRun.date)},{" "}
              {formatPace(running.longRun.paceSecondsPerKm, units)}
            </p>
          )}
        </StatTile>
      </div>

      <ChartCard
        title="Weekly distance"
        description={`${unit} per week, Monday to Sunday`}
        table={{
          columns: ["Week of", "Distance"],
          rows: running.weekly.map((w) => [
            formatShortDate(w.weekStart),
            formatDistance(w.distanceMeters, units),
          ]),
        }}
      >
        <BarChart data={weekly}>
          <CartesianGrid {...gridProps} />
          <XAxis dataKey="weekStart" {...dateAxisProps} />
          <YAxis {...valueAxisProps} />
          <Tooltip content={valueTooltip(showDistance)} cursor={false} />
          <Bar dataKey="distance" fill={SERIES_1} {...barProps} />
        </BarChart>
      </ChartCard>

      <ChartCard
        title="Long run"
        description={`The longest Run of each week, ${unit}`}
        table={{
          columns: ["Week of", "Long run"],
          rows: running.weekly.map((w) => [
            formatShortDate(w.weekStart),
            formatDistance(w.longRunMeters, units),
          ]),
        }}
      >
        <LineChart data={weekly}>
          <CartesianGrid {...gridProps} />
          <XAxis dataKey="weekStart" {...dateAxisProps} />
          <YAxis {...valueAxisProps} />
          <Tooltip content={valueTooltip(showDistance)} />
          <Line
            dataKey="longRun"
            stroke={SERIES_1}
            fill={SERIES_1}
            {...lineProps}
          />
        </LineChart>
      </ChartCard>

      <ChartCard
        title="Easy Run pace"
        description={`Each Easy Run's average pace, ${paceUnit}; faster is higher`}
        empty={noEasyRuns}
        table={{
          columns: ["Date", "Pace"],
          rows: running.easyRuns.map((run) => [
            formatShortDate(run.date),
            formatPace(run.paceSecondsPerKm, units),
          ]),
        }}
      >
        <LineChart data={easy}>
          <CartesianGrid {...gridProps} />
          <XAxis dataKey="date" {...dateAxisProps} />
          <YAxis
            {...valueAxisProps}
            reversed
            domain={["dataMin - 15", "dataMax + 15"]}
            tickFormatter={(value: number) => formatMinutesSeconds(value)}
          />
          <Tooltip content={valueTooltip(showPace)} />
          <Line
            dataKey="pace"
            stroke={SERIES_1}
            fill={SERIES_1}
            {...lineProps}
          />
        </LineChart>
      </ChartCard>

      <ChartCard
        title="Easy Run heart rate"
        description="Each Easy Run's average heart rate, bpm"
        empty={noEasyRuns}
        table={{
          columns: ["Date", "Heart rate"],
          rows: running.easyRuns.map((run) => [
            formatShortDate(run.date),
            bpm(run.averageHeartRate),
          ]),
        }}
      >
        <LineChart data={easy}>
          <CartesianGrid {...gridProps} />
          <XAxis dataKey="date" {...dateAxisProps} />
          <YAxis {...valueAxisProps} domain={["dataMin - 5", "dataMax + 5"]} />
          <Tooltip content={valueTooltip(bpm)} />
          <Line
            dataKey="heartRate"
            stroke={SERIES_1}
            fill={SERIES_1}
            {...lineProps}
          />
        </LineChart>
      </ChartCard>
    </>
  );
}
