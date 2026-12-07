// Throwaway spike for issue #4: can Garmin's JS FIT SDK read Sets and Run data
// from the original activity file the Personal API returns?
//
//   node fit.ts out/fit/run.zip out/fit/strength.zip   (or .fit files)

import { readFileSync, writeFileSync } from "node:fs";
import { Decoder, Stream } from "@garmin/fitsdk";
import { unzipSync } from "fflate";

type Mesg = Record<string, unknown>;

export function readFit(path: string): Uint8Array {
  const bytes = new Uint8Array(readFileSync(path));
  if (!path.endsWith(".zip")) return bytes;
  const entries = Object.entries(unzipSync(bytes));
  console.log(
    `${path}: zip entries ${entries.map(([name, data]) => `${name} (${data.length}B)`).join(", ")}`,
  );
  const fit = entries.find(([name]) => name.toLowerCase().endsWith(".fit"));
  if (!fit) throw new Error(`no .fit file in ${path}`);
  writeFileSync(path.replace(/\.zip$/, ".fit"), fit[1]);
  return fit[1];
}

export function decodeFit(bytes: Uint8Array) {
  const decoder = new Decoder(Stream.fromByteArray(bytes));
  if (!decoder.isFIT()) throw new Error("not a FIT file");
  if (!decoder.checkIntegrity()) throw new Error("FIT integrity check failed");
  return decoder.read();
}

const fieldsPresent = (mesgs: Mesg[] = []) =>
  [
    ...new Set(
      mesgs.flatMap((m) =>
        Object.keys(m).filter((k) => m[k] !== undefined && m[k] !== null),
      ),
    ),
  ].sort();

function report(path: string) {
  const { messages, errors } = decodeFit(readFit(path));
  const m = messages as Record<string, Mesg[] | undefined>;
  console.log(`\n### ${path}`);
  if (errors.length) console.log("decode errors:", errors);
  console.log(
    "message types:",
    Object.entries(m)
      .map(([k, v]) => `${k}(${v?.length ?? 0})`)
      .join(" "),
  );
  const session = m.sessionMesgs?.[0] ?? {};
  console.log(
    "sport:",
    session.sport,
    session.subSport,
    "| totalTimerTime:",
    session.totalTimerTime,
  );

  console.log("lap fields:", fieldsPresent(m.lapMesgs).join(", "));
  console.log("record fields:", fieldsPresent(m.recordMesgs).join(", "));
  const records = m.recordMesgs ?? [];
  const withHr = records.filter((r) => typeof r.heartRate === "number").length;
  const withSpeed = records.filter(
    (r) => typeof r.enhancedSpeed === "number" || typeof r.speed === "number",
  ).length;
  console.log(
    `records: ${records.length}, with HR: ${withHr}, with speed: ${withSpeed}`,
  );
  for (const lap of (m.lapMesgs ?? []).slice(0, 3)) {
    console.log(
      "  lap:",
      JSON.stringify({
        totalDistance: lap.totalDistance,
        totalTimerTime: lap.totalTimerTime,
        avgHeartRate: lap.avgHeartRate,
        enhancedAvgSpeed: lap.enhancedAvgSpeed,
      }),
    );
  }

  const sets = m.setMesgs ?? [];
  if (sets.length) {
    console.log("set fields:", fieldsPresent(sets).join(", "));
    const titles = m.exerciseTitleMesgs ?? [];
    console.log(
      "exercise titles:",
      titles
        .map(
          (t) =>
            `${String(t.exerciseCategory)}/${String(t.exerciseName)}=${String(t.wktStepName)}`,
        )
        .join("; "),
    );
    for (const s of sets) {
      console.log(
        "  set:",
        JSON.stringify({
          setType: s.setType,
          category: s.category,
          categorySubtype: s.categorySubtype,
          repetitions: s.repetitions,
          weight: s.weight,
          weightDisplayUnit: s.weightDisplayUnit,
          duration: s.duration,
        }),
      );
    }
  }
}

if (import.meta.main) {
  const paths = process.argv.slice(2);
  for (const p of paths.length
    ? paths
    : ["out/fit/run.zip", "out/fit/strength.zip"])
    report(p);
}
