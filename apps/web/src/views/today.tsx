import type { Wellness } from "@coach/core";
import { QueryState } from "@/components/query-state";
import { StatTile } from "@/components/stat-tile";
import { lastDays } from "@/lib/dates";
import { formatDay, formatHours, humanize, mean } from "@/lib/format";
import { useWellness } from "@/lib/queries";
import { View } from "./view";

/** Last night against the 7 days before it. */
export const TODAY_DAYS = 8;

interface Figure {
  label: string;
  /** Last night's value, or undefined when Garmin has none. */
  value: number | undefined;
  /** The mean over the 7 days before, or undefined with none of them. */
  baseline: number | undefined;
  format: (value: number) => string;
  /** How a difference reads: "30m more" / "30m less", "4 bpm above" / "4 bpm below". */
  more: string;
  less: string;
}

function figure(
  days: Wellness[],
  label: string,
  read: (day: Wellness) => number | undefined,
  format: (value: number) => string,
  [more, less]: [string, string],
): Figure {
  const lastNight = days.at(-1);
  return {
    label,
    value: lastNight && read(lastNight),
    baseline: mean(days.slice(0, -1).map(read)),
    format,
    more,
    less,
  };
}

function Comparison({ value, baseline, format, more, less }: Figure) {
  if (baseline === undefined) return <p>No 7-day baseline yet</p>;
  const difference = value === undefined ? undefined : value - baseline;
  const same =
    difference !== undefined && format(Math.abs(difference)) === format(0);
  return (
    <>
      {difference !== undefined && (
        <p>
          {same
            ? "Same as baseline"
            : `${format(Math.abs(difference))} ${difference > 0 ? more : less} baseline`}
        </p>
      )}
      <p>7-day baseline {format(baseline)}</p>
    </>
  );
}

const bpm = (value: number) => `${Math.round(value)} bpm`;
const ms = (value: number) => `${Math.round(value)} ms`;
const hours = (value: number) => formatHours(value);

export function Today() {
  const wellness = useWellness(lastDays(TODAY_DAYS));
  return (
    <View title="Today">
      <QueryState query={wellness}>
        {(days) => {
          const lastNight = days.at(-1);
          const sleep = figure(
            days,
            "Sleep",
            (d) => d.sleep?.durationSeconds,
            hours,
            ["more than", "less than"],
          );
          const restingHr = figure(
            days,
            "Resting HR",
            (d) => d.restingHeartRate,
            bpm,
            ["above", "below"],
          );
          const hrv = figure(
            days,
            "HRV",
            (d) => d.hrv?.lastNightAverageMs,
            ms,
            ["above", "below"],
          );
          const score = lastNight?.sleep?.score;
          const hrvStatus = lastNight?.hrv?.status;
          return (
            <>
              {lastNight && (
                <p className="text-sm text-muted-foreground">
                  Last night, {formatDay(lastNight.date)}, against the 7 days
                  before.
                </p>
              )}
              <div className="grid gap-3 sm:grid-cols-3">
                {[sleep, restingHr, hrv].map((f) => (
                  <StatTile
                    key={f.label}
                    label={f.label}
                    value={
                      f.value === undefined ? undefined : f.format(f.value)
                    }
                  >
                    <Comparison {...f} />
                    {f === sleep && score !== undefined && (
                      <p>Sleep score {score}</p>
                    )}
                    {f === hrv && hrvStatus !== undefined && (
                      <p>Garmin status: {humanize(hrvStatus)}</p>
                    )}
                  </StatTile>
                ))}
              </div>
            </>
          );
        }}
      </QueryState>
    </View>
  );
}
