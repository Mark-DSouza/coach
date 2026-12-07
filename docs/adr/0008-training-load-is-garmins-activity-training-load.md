# Training Load is Garmin's activityTrainingLoad

Every Activity's Training Load is Garmin's own `activityTrainingLoad`. This supersedes ADR-0007 (TRIMP). The spike found the field on 75 of 75 Activities. It matches what the watch shows and costs nothing to compute. TRIMP would add code without giving a better signal from the same heart-rate data (`docs/spikes/garmin-personal-api.md`, Recommendations).

**Consequences:** any heart-rate-based load undervalues Strength Sessions: Garmin's median is 4 for them and 44 for Runs. Until a later decision gives Strength Sessions a volume- or RPE-based load, they keep Garmin's value. The Load Ratio therefore reflects mostly running. An Activity without `activityTrainingLoad` has an `undefined` Training Load; we never estimate one.
