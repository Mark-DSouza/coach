# Garmin Personal API fixtures

Real responses from the Athlete's account, captured on 2026-12-07 by the spike in
`spikes/garmin-personal-api/` (see `docs/spikes/garmin-personal-api.md`). They were
regenerated with `pnpm --filter @coach/spike-garmin-personal-api fixtures`.

## Anonymisation

- **JSON:**
  - Profile, owner and device IDs become `1`. UUIDs become the zero UUID.
  - Activity IDs are remapped to `1000000001…`.
  - Names become `athlete`. Avatar URLs are dropped.
  - GPS coordinates and polylines are dropped, including the latitude and longitude columns of `/details`.
  - Place names become `City`.
- **FIT:** the anonymiser uses an allowlist. It keeps the training message types: file and device identity, session, lap, record, split, event, workout, set, exercise title and time in zone. Within those it keeps only fields documented in the FIT profile. Every other field is overwritten with the FIT "invalid" value, and the file CRC is rewritten. That removes:
  - positions
  - serial numbers and ANT IDs
  - the user profile and user metrics (name, age, height, weight)
  - paired sensors (name, Bluetooth address)
  - all undocumented fields

  The files still decode with `@garmin/fitsdk`, with the same message counts. `fixtures.ts` prints every surviving field for audit.

Training and Wellness values, timestamps and the time zone are kept.

## Files

| File                              | Endpoint                                                           |
| --------------------------------- | ------------------------------------------------------------------ |
| `activities-search.json`          | `GET /activitylist-service/activities/search/activities` (sample)  |
| `activity-run.json`               | `GET /activity-service/activity/{id}`                              |
| `activity-run-workouts.json`      | `GET /activity-service/activity/{id}/workouts`                     |
| `activity-run-details.json`       | `GET /activity-service/activity/{id}/details` (default 272 points) |
| `activity-strength.json`          | `GET /activity-service/activity/{id}`                              |
| `activity-strength-workouts.json` | `GET /activity-service/activity/{id}/workouts` (planned steps)     |
| `daily-summaries.json`            | `GET /usersummary-service/v2/dailysummaries`                       |
| `sleep-summaries.json`            | `GET /sleep-service/sleep/dailySleepSummariesByDate`               |
| `hrv-summaries.json`              | `GET /hrv-service/hrv/daily/{start}/{end}`                         |
| `body-battery.json`               | `GET /wellness-service/wellness/bodyBattery/reports/daily`         |
| `vo2max.json`                     | `GET /metrics-service/metrics/maxmet/daily/{start}/{end}`          |
| `heart-rate-zones.json`           | `GET /biometric-service/heartRateZones/v2`                         |
| `profile-settings.json`           | `GET /userprofile-service/userprofile/settings`                    |
| `run.fit`                         | `GET /download-service/files/activity/{id}` (unzipped)             |
| `strength.fit`                    | `GET /download-service/files/activity/{id}` (unzipped)             |
