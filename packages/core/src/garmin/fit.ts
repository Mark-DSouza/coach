// Lean .FIT reader (ADR-0009). It walks the records once and decodes only the
// messages we use, skipping everything else, so it stays well within Workers
// Free CPU. Tests check it against Garmin's SDK on the fixture files.

import { strFromU8 } from "fflate";
import type { Lap, StrengthSet } from "../types";

const MESG_LAP = 19;
const MESG_SET = 225;
const MESG_EXERCISE_TITLE = 264;

/** Seconds between the Unix epoch and the FIT epoch (1989-12-31T00:00:00Z). */
const FIT_EPOCH_OFFSET = 631_065_600;

type FieldValue = number | string | undefined;
type Fields = ReadonlyMap<number, FieldValue>;

interface Definition {
  global: number;
  littleEndian: boolean;
  fields: { num: number; size: number; baseType: number }[];
  size: number;
}

/** Calls `onMessage` with the decoded fields of every message whose global number is in `wanted`. */
function walk(
  fit: Uint8Array,
  wanted: ReadonlySet<number>,
  onMessage: (global: number, fields: Fields) => void,
): void {
  const view = new DataView(fit.buffer, fit.byteOffset, fit.byteLength);
  const headerSize = fit[0] ?? 0;
  if (fit.length < 12 || strFromU8(fit.subarray(8, 12), true) !== ".FIT") {
    throw new Error("Not a FIT file");
  }
  const dataEnd = Math.min(headerSize + view.getUint32(4, true), fit.length);
  const definitions = new Map<number, Definition>();
  let pos = headerSize;

  while (pos < dataEnd) {
    const header = fit[pos++] ?? 0;
    const compressedTimestamp = (header & 0x80) !== 0;
    const local = compressedTimestamp ? (header >> 5) & 0x03 : header & 0x0f;

    if (!compressedTimestamp && (header & 0x40) !== 0) {
      const littleEndian = fit[pos + 1] === 0;
      const global = view.getUint16(pos + 2, littleEndian);
      const count = fit[pos + 4] ?? 0;
      pos += 5;
      const fields: Definition["fields"] = [];
      let size = 0;
      for (let i = 0; i < count; i++, pos += 3) {
        const field = {
          num: fit[pos] ?? 0,
          size: fit[pos + 1] ?? 0,
          baseType: fit[pos + 2] ?? 0,
        };
        fields.push(field);
        size += field.size;
      }
      if ((header & 0x20) !== 0) {
        const devCount = fit[pos++] ?? 0;
        for (let i = 0; i < devCount; i++, pos += 3) size += fit[pos + 1] ?? 0;
      }
      definitions.set(local, { global, littleEndian, fields, size });
      continue;
    }

    const def = definitions.get(local);
    if (!def) throw new Error(`FIT data message uses undefined type ${local}`);
    if (wanted.has(def.global)) {
      const values = new Map<number, FieldValue>();
      let p = pos;
      for (const field of def.fields) {
        values.set(
          field.num,
          decodeField(fit, view, p, field, def.littleEndian),
        );
        p += field.size;
      }
      onMessage(def.global, values);
    }
    pos += def.size;
  }
}

/** Decodes a field's first element. Returns `undefined` for FIT's "invalid" value and unused types. */
function decodeField(
  fit: Uint8Array,
  view: DataView,
  pos: number,
  field: { size: number; baseType: number },
  littleEndian: boolean,
): FieldValue {
  switch (field.baseType & 0x1f) {
    case 0x00: // enum
    case 0x02: // uint8
    case 0x0d: {
      // byte
      const v = fit[pos];
      return v === 0xff ? undefined : v;
    }
    case 0x0a: {
      // uint8z
      const v = fit[pos];
      return v === 0 ? undefined : v;
    }
    case 0x04: // uint16
    case 0x0b: {
      // uint16z
      if (field.size < 2) return undefined;
      const v = view.getUint16(pos, littleEndian);
      return v === 0xffff || ((field.baseType & 0x1f) === 0x0b && v === 0)
        ? undefined
        : v;
    }
    case 0x06: // uint32
    case 0x0c: {
      // uint32z
      if (field.size < 4) return undefined;
      const v = view.getUint32(pos, littleEndian);
      return v === 0xffffffff || ((field.baseType & 0x1f) === 0x0c && v === 0)
        ? undefined
        : v;
    }
    case 0x07: {
      // string, null-terminated UTF-8
      const bytes = fit.subarray(pos, pos + field.size);
      const end = bytes.indexOf(0);
      const text = strFromU8(end === -1 ? bytes : bytes.subarray(0, end));
      return text === "" ? undefined : text;
    }
    default:
      return undefined;
  }
}

const num = (fields: Fields, n: number): number | undefined => {
  const v = fields.get(n);
  return typeof v === "number" ? v : undefined;
};

const scaled = (v: number | undefined, scale: number) =>
  v === undefined ? undefined : v / scale;

export const fitTime = (v: number | undefined): string | undefined =>
  v === undefined
    ? undefined
    : new Date((v + FIT_EPOCH_OFFSET) * 1000).toISOString();

/** Reads the laps of a Run's .FIT file, in order. */
export function readLaps(fit: Uint8Array): Lap[] {
  const laps: Lap[] = [];
  walk(fit, new Set([MESG_LAP]), (_, f) => {
    laps.push({
      startTime: fitTime(num(f, 2)),
      durationSeconds: scaled(num(f, 8), 1000),
      distanceMeters: scaled(num(f, 9), 100),
      // enhanced_avg_speed (110) supersedes avg_speed (13) when present.
      averageSpeedMetersPerSecond: scaled(num(f, 110) ?? num(f, 13), 1000),
      averageHeartRate: num(f, 15),
      maxHeartRate: num(f, 16),
      elevationGainMeters: num(f, 21),
    });
  });
  return laps;
}

/** Reads the active Sets of a Strength Session's .FIT file, in order. Rest periods are left out. */
export function readSets(fit: Uint8Array): StrengthSet[] {
  const active: { fields: Fields; category: number | undefined }[] = [];
  const titles = new Map<string, string>();
  const titleKey = (
    category: number | undefined,
    subtype: number | undefined,
  ) => `${category}/${subtype}`;

  walk(fit, new Set([MESG_SET, MESG_EXERCISE_TITLE]), (global, f) => {
    if (global === MESG_EXERCISE_TITLE) {
      const name = f.get(2);
      if (typeof name === "string")
        titles.set(titleKey(num(f, 0), num(f, 1)), name);
    } else if (num(f, 5) === 1) {
      // set_type: 0 rest, 1 active
      active.push({ fields: f, category: num(f, 7) });
    }
  });

  // Titles can come after the sets in the file, so name the sets once all are read.
  return active.map(({ fields: f, category }) => ({
    startTime: fitTime(num(f, 6)),
    durationSeconds: scaled(num(f, 0), 1000),
    category:
      category === undefined ? undefined : EXERCISE_CATEGORIES[category],
    categorySubtype: num(f, 8),
    exerciseName: titles.get(titleKey(category, num(f, 8))),
    reps: num(f, 3),
    weightKg: scaled(num(f, 4), 16),
  }));
}

// FIT profile `exercise_category`, in Garmin's JSON spelling.
const EXERCISE_CATEGORIES: Record<number, string> = {
  0: "BENCH_PRESS",
  1: "CALF_RAISE",
  2: "CARDIO",
  3: "CARRY",
  4: "CHOP",
  5: "CORE",
  6: "CRUNCH",
  7: "CURL",
  8: "DEADLIFT",
  9: "FLYE",
  10: "HIP_RAISE",
  11: "HIP_STABILITY",
  12: "HIP_SWING",
  13: "HYPEREXTENSION",
  14: "LATERAL_RAISE",
  15: "LEG_CURL",
  16: "LEG_RAISE",
  17: "LUNGE",
  18: "OLYMPIC_LIFT",
  19: "PLANK",
  20: "PLYO",
  21: "PULL_UP",
  22: "PUSH_UP",
  23: "ROW",
  24: "SHOULDER_PRESS",
  25: "SHOULDER_STABILITY",
  26: "SHRUG",
  27: "SIT_UP",
  28: "SQUAT",
  29: "TOTAL_BODY",
  30: "TRICEPS_EXTENSION",
  31: "WARM_UP",
  32: "RUN",
  33: "BIKE",
  34: "CARDIO_SENSORS",
  35: "MOVE",
  36: "POSE",
  37: "BANDED_EXERCISES",
  38: "BATTLE_ROPE",
  39: "ELLIPTICAL",
  40: "FLOOR_CLIMB",
  41: "INDOOR_BIKE",
  42: "INDOOR_ROW",
  43: "LADDER",
  44: "SANDBAG",
  45: "SLED",
  46: "SLEDGE_HAMMER",
  47: "STAIR_STEPPER",
  49: "SUSPENSION",
  50: "TIRE",
  52: "RUN_INDOOR",
  53: "BIKE_OUTDOOR",
  65534: "UNKNOWN",
};
