# Load Ratio is 7 days against 28, and Garmin's training effect picks Easy Runs

The Load Ratio compares the total Training Load of the last 7 days with the average weekly Training Load of the last 28 days (the 28-day total divided by 4). Both windows end on the same day and count Activities by the Athlete's local date. The 28 days include the 7, the common rolling-average form. A ratio above 1 means load is ramping up. With no Training Load in the 28 days there is no ratio. An Activity without Training Load (ADR-0008) counts as 0, and the result reports how many there were.

An Easy Run is a Run whose Garmin training effect label is `AEROBIC_BASE` or `RECOVERY`. Garmin already sets this label from heart rate, so we don't need our own heart-rate zones. A Run without a label is not an Easy Run.

**Consequences:** Strength Sessions carry little Training Load (ADR-0008), so the Load Ratio mostly tracks running. The windows are the constants `ACUTE_DAYS` and `CHRONIC_DAYS` in `packages/core/src/summary/load.ts`. Callers fetch Activities with `trainingSummaryRange` or `loadRatioRange` so the 28 days are covered.
