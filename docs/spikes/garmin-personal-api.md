# Spike: Garmin Personal API with a real key

Issue #4, probed on 2026-12-07 against the Athlete's own account. The scripts are in `spikes/garmin-personal-api/`. Anonymised responses are in `packages/core/test/fixtures/garmin/`.

The Athlete's account starts on 2026-06-17. It holds 75 Activities: 30 Strength Sessions and 39 Runs (running, treadmill and track), plus 6 others.

Where the figures come from (all scripts are in `spikes/garmin-personal-api/`):

| Script               | Produces                                                                                                                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `probe.ts <section>` | the raw responses and the call log in `out/` (git-ignored). Sections: `wellness`, `activities`, `history`, `earliest`, `ranges`, `refine`, `details`, `date-filter`, `auth`, `burst`, `expired`. |
| `stats.ts`           | latency, status counts, and per-type load and field coverage                                                                                                                                     |
| `fit.ts`             | FIT message types, laps, records and Sets                                                                                                                                                        |
| `sets.ts`            | CPU cost of unzipping and reading Sets                                                                                                                                                           |
| `fixtures.ts`        | the anonymised fixtures                                                                                                                                                                          |

## Verdict

- **ADR-0003 (no database): holds.**
  - A 12-week Training Summary needs **2 API calls**, about 1 s in total.
  - Strength volume comes from the activity list, so no file downloads are needed.
- **ADR-0007 (TRIMP): should change.**
  - Garmin's own per-Activity Training Load is on every Activity we can read.
  - Use it instead of computing TRIMP.
  - Neither measure gives Strength Sessions a meaningful load, so that question stays open (see below).

## How the API works

- **Base URL:** `https://personal.connectapi.garmin.com`.
- **Endpoints:** taken from Garmin's official client, [`garmin/connect-personal-api-python`](https://github.com/garmin/connect-personal-api-python). The Swagger page builds itself in the browser, so its raw spec couldn't be fetched.
- **Token exchange:** `POST /personalapitoken-service/personal-api/personal-api-key/token` with the header `Authorization: ApiKey <key>`.
  - It returns a bare JWT as `text/plain`, with no `expires_in` field. Read the expiry from the JWT's `exp` claim.
  - Then call endpoints with `Authorization: Bearer <jwt>`.
- **Token scope:** `CONNECT_READ`, `PERSONAL_API_FITNESS_READ`, `PERSONAL_API_NUTRITION_READ`, `PERSONAL_API_USER_READ`, `PERSONAL_API_WELLNESS_READ`.
- **Empty data comes in three shapes.** Handle all three:

  | Response                      | Example                                                     |
  | ----------------------------- | ----------------------------------------------------------- |
  | `204` with no body            | HRV for a day with no reading                               |
  | `200` with every field `null` | daily heart rate or sleep for a day the watch hasn't synced |
  | `200` with `[]`               |                                                             |

- **Sync lag:** data appears only after the watch syncs. At probe time the last two days were still empty.

## 1. Wellness coverage

| Metric               | Present                        | Where                                                                                                            |
| -------------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Sleep                | ✅                             | `sleep/dailySleepSummariesByDate`: stages, score, sleep need, average overnight HR                               |
| Resting HR           | ✅                             | `usersummary-service/v2/dailysummaries` → `heartRate.restingValue`, also `wellness/dailyHeartRate`               |
| HRV                  | ✅ (gaps)                      | `hrv/daily/{start}/{end}`: last-night average, weekly average, baseline band, status. Present on 91 of 162 days. |
| Body Battery         | ✅                             | daily summaries → `bodyBattery.*`, with detail in `wellness/bodyBattery/reports/daily`                           |
| Training Readiness   | ❌ (probably)                  | not in Garmin's client. Our guess at the path, Garmin Connect's own, returns `404`. Confirm on the Swagger page. |
| VO2 max              | ✅ (Runs only)                 | `metrics/maxmet/daily/{start}/{end}`: 13 values since July, updated only after qualifying Runs                   |
| Garmin training load | ✅ per Activity, ❌ aggregates | `activityTrainingLoad` on every Activity. Acute/chronic load and training-status paths return `404`.             |

Two other things showed up:

- Garmin's own ratio judgement leaks into sleep data, for example `sleepNeed.trainingFeedback: "HIGH_ACWR"`. The ratio itself isn't exposed.
- Fitness age, stress, SpO2, steps, respiration, hydration, weight and nutrition are also available.

## 2. Strength Sessions

- **JSON, activity list:** each Strength Session has `summarizedExerciseSets`, one entry per exercise category. Weights are in grams, and `volume` is reps × weight. Example:

  ```json
  {
    "category": "CALF_RAISE",
    "reps": 24,
    "sets": 3,
    "volume": 762000,
    "maxWeight": 31750
  }
  ```

  The summary also has `activeSets` and `totalExerciseReps`. This is enough for the strength volume in a Training Summary.

- **JSON, per Activity:** `/activity-service/activity/{id}/workouts` returns the _planned_ workout steps, with exercise and notes. These are not the performed Sets. `/exerciseSets` and `/splits` return `404`.
- **FIT:** individual Sets are only in the original file, `GET /download-service/files/activity/{id}`, which returns a zip holding one `.fit`.
  - Garmin's JS FIT SDK (`@garmin/fitsdk` 21.223) parses them: `setMesgs` carry `setType` (active or rest), `category`, `categorySubtype`, `repetitions`, `weight` (kg) and `duration`.
  - Exercise names the Athlete gave come from `exerciseTitleMesgs`.
  - Some active Sets have no reps (9 of 13 active Sets had reps in the sample), so the data is only as complete as what the Athlete logs.
- **Cost on Workers Free (10 ms CPU per request):** measured in Node, so treat these as relative.

  | Step                                                | Strength file (14 KB zip, 45 KB FIT)           |
  | --------------------------------------------------- | ---------------------------------------------- |
  | unzip                                               | 4.5 ms CPU                                     |
  | **SDK full decode**                                 | **53 ms CPU** (279 ms for the 685 KB Run file) |
  | raw walk that decodes only set messages (`sets.ts`) | 2.3 ms CPU                                     |

  Per-Set answers fit within the CPU limit only if we use a lean reader, not the SDK's full decode.

## 3. Runs

| Data                                                                                   | JSON                                                                                                                                           | FIT                                                |
| -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| Summary: distance, duration, pace, average and max HR, cadence, power, training effect | ✅ `activity/{id}` and the activity list                                                                                                       | ✅                                                 |
| Laps                                                                                   | ❌. Only `lapCount` and `splitSummaries` (totals per split type). `/splits` returns `404`.                                                     | ✅ 10 laps, with distance, time, HR and speed      |
| HR, pace and elevation stream                                                          | ✅ `/activity-service/activity/{id}/details`. 272 points by default, or full 1 Hz with `?maxChartSize=100000` (2,709 of 2,709 points, 472 KB). | ✅ 8,923 one-second records, all with HR and speed |
| GPS track                                                                              | ✅ in `/details` (`geoPolylineDTO`)                                                                                                            | ✅                                                 |

`/details` isn't wrapped by Garmin's client, but it works with this token, maybe because of the `CONNECT_READ` scope. Check the Swagger page before depending on it.

## 4. History depth

- **Depth:** every endpoint served data back to the account's first day, 2026-06-17, about 5½ months. Queries 1 to 10 years back return empty rather than an error. We couldn't test deeper history because the account is new.
- **Range limits per call:** too long a range returns `400` with body `{}`, and no message.

  | Endpoint                                       | Largest range accepted                                          |
  | ---------------------------------------------- | --------------------------------------------------------------- |
  | Stress                                         | 28 days                                                         |
  | Body Battery report                            | 31 days                                                         |
  | Sleep summaries                                | 32 days                                                         |
  | Daily summaries, HRV, VO2 max, activity search | no limit found: 366 days and the whole account returned in full |

- **Paging:** activity search returned all 75 Activities whatever the `limit` (200 to 5000), and also with no `start` or `limit` given. The maximum page size is unknown, so page by `start` anyway. The `startDate`/`endDate` filter really narrows results: a 28-day search returned 18 Activities, none before the start date.

## 5. Latency and limits

- **Latency:** 166 logged calls in total. Median about 330 ms, p95 about 960 ms, maximum 2.3 s.

  | Call                          | Typical time        |
  | ----------------------------- | ------------------- |
  | Token exchange                | 1.6 s               |
  | Large responses (over 100 KB) | about 800 ms median |
  | Activity file download        | about 1.3 s         |

- **Rate limits:** none seen. No rate-limit or retry headers on any response. 30 back-to-back calls produced no `429`.
- **12-week Training Summary: 2 calls.**
  - One activity search covering 16 weeks: 12 weeks plus 4 for the Load Ratio's longer window. It gives distance, long run, easy-run pace and HR, strength volume and Training Load.
  - One heart-rate-zones call, to classify easy Runs.
- **Wellness for the same 12 weeks: 6 calls.** That's 1 daily-summaries call, 1 HRV call, 3 sleep calls (because of the 32-day limit) and 1 VO2 max call.
- **Workers Free limits:** both totals fit easily within 50 subrequests per invocation.

## 6. Token

- **Lifetime:** confirmed at 24 hours. The JWT's `exp − iat` is exactly 86,400 s, and there's no refresh token. Re-exchange the key, as Garmin's client does when less than an hour remains.
- **Error shapes:**

  | Request                   | Response                                                                                                                                                                |
  | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | Tampered signature        | `401` with an empty body                                                                                                                                                |
  | No `Authorization` header | `400` `{"error":"Authentication missing","status":400}`                                                                                                                 |
  | Unknown path              | `404` `{"error":"NOT_FOUND","status":404}`                                                                                                                              |
  | Expired token             | **not yet observed.** Expected to be `401` like a bad signature, because both fail the same JWT check. Confirm with `node probe.ts expired` after 2026-12-08 04:33 UTC. |

## Recommendations

### ADR-0003: no database for training data

It **holds**. Training Summaries and Wellness questions are a handful of sub-second calls, with no rate limiting seen. Three caveats for later issues:

1. Cache the bearer token for 24 hours, as ADR-0003 already allows.
2. Per-Set questions, like "what did I leg-press last week?", need one file download per Strength Session (about 1.3 s each). Use a lean set-only FIT reader, not the SDK's full decode, to stay within Workers Free CPU. **This conflicts with ADR-0004**, which says to read .FIT files with Garmin's JS FIT SDK. Either amend ADR-0004 when Sets are built, or accept the SDK and keep per-Set questions rare. If those questions become common, caching the extracted Sets per Activity would be safe, because a recorded Activity doesn't change.
3. Endpoints have different range limits (28, 31 and 32 days), so the Garmin client in `core` should split ranges per endpoint.

### ADR-0007: Training Load is TRIMP

It **should be superseded**:

- **Runs:** `activityTrainingLoad` is on 75 of 75 Activities. It matches what the watch shows, and it costs nothing to compute. TRIMP adds code and gets no better signal from the same HR data.
- **Strength Sessions:** any HR-based load undervalues them.

  | Activity             | Garmin load range | Median |
  | -------------------- | ----------------- | ------ |
  | 30 Strength Sessions | 1–19              | 4      |
  | 39 Runs              | 0–261             | 44     |

  TRIMP would be just as low, because the sample Strength Session averaged 70 bpm. Session-RPE would help, but RPE is recorded only when the watch prompts for it. The Run had `directWorkoutRpe`, the Strength Session didn't, and the activity list doesn't carry it.

Proposed replacement for ADR-0007: **Training Load is Garmin's `activityTrainingLoad`. Strength Sessions get a volume- or RPE-based load in a later decision.** The Load Ratio stays meaningful for running. Whether strength counts towards it is still a domain question for the Athlete.

## Follow-ups

- Run `probe.ts expired` after 2026-12-08 04:33 UTC to record the expired-token error.
- Check the Swagger page in a browser to see whether `/details` is part of the documented Personal API.
