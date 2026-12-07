// Throwaway spike for issue #4: turn raw responses in ./out/ into anonymised
// fixtures under packages/core/test/fixtures/garmin/.
//
// JSON: drops identities (IDs, names, avatars, device and serial numbers), GPS
// coordinates and place names. Training and Wellness values are kept.
// FIT: blanks positions, serial numbers and user-profile body fields in place
// (FIT "invalid" values), then rewrites the file CRC.
//
//   node fixtures.ts

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { CrcCalculator, Profile } from "@garmin/fitsdk";
import { decodeFit } from "./fit.ts";

const OUT = new URL("./out/", import.meta.url).pathname;
const DEST = new URL(
  "../../packages/core/test/fixtures/garmin/",
  import.meta.url,
).pathname;
mkdirSync(DEST, { recursive: true });

// ---- JSON -----------------------------------------------------------------

const ZERO_UUID = "00000000-0000-0000-0000-000000000000";
const ID_KEYS =
  /^(userProfilePk|userProfilePK|userProfileId|ownerId|deviceId)$/;
const NAME_KEYS =
  /^(displayName|displayname|fullname|ownerDisplayName|ownerFullName)$/;
const DROP_KEYS =
  /(ProfileImageUrl|profileImageUrl)|^(geoPolylineDTO|polyline|locationName|lat|lon|minLat|maxLat|minLon|maxLon)$|(Latitude|Longitude)$|serial/i;

const activityIds = new Map<number, number>();
const fakeActivityId = (id: number) => {
  if (!activityIds.has(id))
    activityIds.set(id, 1_000_000_001 + activityIds.size);
  return activityIds.get(id);
};

let placeNames: string[] = [];

function scrub(value: unknown, key = ""): unknown {
  if (DROP_KEYS.test(key)) return null; // before recursing, so whole objects (geoPolylineDTO) go
  if (Array.isArray(value)) return value.map((v) => scrub(v, key));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, scrub(v, k)]),
    );
  }
  if (value === null) return null;
  if (key === "activityId" && typeof value === "number")
    return fakeActivityId(value);
  if (ID_KEYS.test(key)) return 1;
  if (key === "uuid" || key === "activityUUID") return ZERO_UUID;
  if (NAME_KEYS.test(key)) return "athlete";
  if (typeof value === "string")
    return placeNames.reduce((s, place) => s.replaceAll(place, "City"), value);
  return value;
}

// /details streams carry coordinates as metric columns, not keys.
function scrubDetails(details: {
  metricDescriptors: { key: string; metricsIndex: number }[];
  activityDetailMetrics: { metrics: unknown[] }[];
}) {
  const gps = details.metricDescriptors
    .filter((d) => /latitude|longitude/i.test(d.key))
    .map((d) => d.metricsIndex);
  for (const row of details.activityDetailMetrics)
    for (const i of gps) row.metrics[i] = null;
  return details;
}

function collectPlaceNames(value: unknown) {
  const found = new Set<string>();
  const walk = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") {
      for (const [k, x] of Object.entries(v)) {
        if (k === "locationName" && typeof x === "string") found.add(x);
        walk(x);
      }
    }
  };
  walk(value);
  return [...found];
}

const read = (name: string) =>
  JSON.parse(readFileSync(`${OUT}json/${name}.json`, "utf8")) as unknown;

type Listed = { activityType: { typeKey: string } };
const search = read("activities-search-100") as Listed[];
placeNames = collectPlaceNames(search);

// The full list is ~285 KB; keep the first two Activities of each type.
const perType = new Map<string, number>();
const sample = search.filter((a) => {
  const n = perType.get(a.activityType.typeKey) ?? 0;
  perType.set(a.activityType.typeKey, n + 1);
  return n < 2;
});

const fixtures: Record<string, unknown> = {
  "activities-search": sample,
  "activity-run": read("activity-run"),
  "activity-run-workouts": read("activity-run-workouts"),
  "activity-run-details": scrubDetails(
    read("x-activity-run-details") as Parameters<typeof scrubDetails>[0],
  ),
  "activity-strength": read("activity-strength"),
  "activity-strength-workouts": read("activity-strength-workouts"),
  "daily-summaries": read("daily-summaries-7d"),
  "sleep-summaries": read("sleep-summaries-7d"),
  "hrv-summaries": read("hrv-summaries-7d"),
  "body-battery": read("body-battery-7d"),
  vo2max: read("vo2max-30d"),
  "heart-rate-zones": read("heart-rate-zones"),
  "profile-settings": read("profile-settings"),
};

for (const [name, data] of Object.entries(fixtures)) {
  writeFileSync(
    `${DEST}${name}.json`,
    `${JSON.stringify(scrub(data), null, 2)}\n`,
  );
}
console.log(
  `wrote ${Object.keys(fixtures).length} JSON fixtures; place names replaced: ${placeNames.length}`,
);

// ---- FIT ------------------------------------------------------------------

// Allowlist, not denylist: undocumented messages carried body data (79: age,
// height, weight, max HR) and a paired sensor's name and Bluetooth address (147).
// Only these message types survive, and within them only fields documented in
// the FIT profile, minus the identifying ones listed. Every other field is blanked.
const KEEP: Record<number, { name: string; blank: number[] }> = {
  0: { name: "file_id", blank: [3] }, // serial_number
  12: { name: "sport", blank: [] },
  18: { name: "session", blank: [3, 4, 29, 30, 31, 32, 38, 39] }, // positions, bounding box
  19: { name: "lap", blank: [3, 4, 5, 6, 27, 28, 29, 30] }, // positions, bounding box
  20: { name: "record", blank: [0, 1] }, // position_lat/long
  21: { name: "event", blank: [] },
  23: { name: "device_info", blank: [3, 19, 21] }, // serial_number, descriptor, ant_device_number
  26: { name: "workout", blank: [] },
  27: { name: "workout_step", blank: [] },
  34: { name: "activity", blank: [] },
  49: { name: "file_creator", blank: [] },
  162: { name: "timestamp_correlation", blank: [] },
  216: { name: "time_in_zone", blank: [] },
  225: { name: "set", blank: [] },
  264: { name: "exercise_title", blank: [] },
  312: { name: "split", blank: [21, 22, 23, 24] }, // positions
  313: { name: "split_summary", blank: [] },
};

const isDocumented = (globalNum: number, fieldNum: number) =>
  fieldNum === 253 || // timestamp, common to all messages
  (
    Profile.messages as Record<
      number,
      { fields: Record<number, unknown> } | undefined
    >
  )[globalNum]?.fields[fieldNum] !== undefined;

const shouldBlank = (globalNum: number, fieldNum: number) => {
  const keep = KEEP[globalNum];
  return (
    !keep || keep.blank.includes(fieldNum) || !isDocumented(globalNum, fieldNum)
  );
};

// Invalid value per base type, as little-endian bytes of one element.
function invalidBytes(
  baseType: number,
  size: number,
  bigEndian: boolean,
): number[] {
  const type = baseType & 0x1f;
  const element: Record<number, number[]> = {
    0x00: [0xff], // enum
    0x01: [0x7f], // sint8
    0x02: [0xff], // uint8
    0x03: [0xff, 0x7f], // sint16
    0x04: [0xff, 0xff], // uint16
    0x05: [0xff, 0xff, 0xff, 0x7f], // sint32
    0x06: [0xff, 0xff, 0xff, 0xff], // uint32
    0x07: [0x00], // string
    0x08: [0xff, 0xff, 0xff, 0xff], // float32
    0x09: [0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff], // float64
    0x0a: [0x00], // uint8z
    0x0b: [0x00, 0x00], // uint16z
    0x0c: [0x00, 0x00, 0x00, 0x00], // uint32z
    0x0d: [0xff], // byte
    0x0e: [0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x7f], // sint64
    0x0f: [0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff], // uint64
    0x10: [0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00], // uint64z
  };
  const one = element[type] ?? [0xff];
  const ordered = bigEndian ? [...one].reverse() : one;
  const out: number[] = [];
  while (out.length < size) out.push(...ordered);
  return out.slice(0, size);
}

type Definition = {
  globalNum: number;
  bigEndian: boolean;
  fields: { num: number; size: number; baseType: number }[];
  devSize: number;
};

type FieldVisitor = (
  globalNum: number,
  field: Definition["fields"][number],
  offset: number,
  def: Definition,
) => void;

// Walks every data-message field of a FIT file in place.
function walkFit(bytes: Uint8Array, visit: FieldVisitor): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headerSize = bytes[0] ?? 0;
  const dataEnd = headerSize + view.getUint32(4, true);
  const definitions = new Map<number, Definition>();
  let pos = headerSize;
  while (pos < dataEnd) {
    const header = bytes[pos++] ?? 0;
    const compressed = (header & 0x80) !== 0;
    const local = compressed ? (header >> 5) & 0x03 : header & 0x0f;
    if (!compressed && header & 0x40) {
      const bigEndian = bytes[pos + 1] === 1;
      const globalNum = view.getUint16(pos + 2, !bigEndian);
      const count = bytes[pos + 4] ?? 0;
      pos += 5;
      const fields = [];
      for (let i = 0; i < count; i++, pos += 3) {
        fields.push({
          num: bytes[pos] ?? 0,
          size: bytes[pos + 1] ?? 0,
          baseType: bytes[pos + 2] ?? 0,
        });
      }
      let devSize = 0;
      if (header & 0x20) {
        const devCount = bytes[pos++] ?? 0;
        for (let i = 0; i < devCount; i++, pos += 3)
          devSize += bytes[pos + 1] ?? 0;
      }
      definitions.set(local, { globalNum, bigEndian, fields, devSize });
      continue;
    }
    const def = definitions.get(local);
    if (!def)
      throw new Error(
        `data message for undefined local type ${local} at byte ${pos - 1}`,
      );
    for (const field of def.fields) {
      visit(def.globalNum, field, pos, def);
      pos += field.size;
    }
    pos += def.devSize;
  }
  return dataEnd;
}

const isString = (baseType: number) => (baseType & 0x1f) === 0x07;
const decodeString = (bytes: Uint8Array, offset: number, size: number) =>
  new TextDecoder()
    .decode(bytes.subarray(offset, offset + size))
    .replace(/\0.*$/s, "");

// Every distinct string field value, as "message:field = value", for auditing.
function fitStrings(bytes: Uint8Array): string[] {
  const found = new Set<string>();
  walkFit(bytes, (globalNum, field, offset) => {
    if (!isString(field.baseType)) return;
    const value = decodeString(bytes, offset, field.size);
    if (value) found.add(`${globalNum}:${field.num} = ${value}`);
  });
  return [...found].sort();
}

export function anonymiseFit(input: Uint8Array): {
  bytes: Uint8Array;
  blanked: number;
} {
  const bytes = new Uint8Array(input);
  let blanked = 0;
  const dataEnd = walkFit(bytes, (globalNum, field, offset, def) => {
    if (!shouldBlank(globalNum, field.num)) return;
    bytes.set(invalidBytes(field.baseType, field.size, def.bigEndian), offset);
    blanked++;
  });
  new DataView(bytes.buffer).setUint16(
    dataEnd,
    CrcCalculator.calculateCRC(bytes, 0, dataEnd),
    true,
  );
  return { bytes, blanked };
}

// Fails if any decoded message still carries a position, serial number or user-profile body field.
function assertAnonymous(
  bytes: Uint8Array,
  original: Uint8Array,
  name: string,
) {
  const { messages, errors } = decodeFit(bytes);
  if (errors.length)
    throw new Error(`${name}: decode errors ${String(errors)}`);
  const leaks: string[] = [];
  for (const [type, list] of Object.entries(
    messages as Record<string, Record<string, unknown>[]>,
  )) {
    for (const mesg of list) {
      for (const [k, v] of Object.entries(mesg)) {
        if (v === undefined || v === null) continue;
        if (/(Lat|Long)$|serialNumber|friendlyName/.test(k))
          leaks.push(`${type}.${k}`);
        if (
          type === "userProfileMesgs" &&
          /^(gender|age|height|weight)$/.test(k)
        )
          leaks.push(`${type}.${k}`);
      }
    }
  }
  if (leaks.length)
    throw new Error(
      `${name}: still identifying: ${[...new Set(leaks)].join(", ")}`,
    );
  const before = decodeFit(original).messages as Record<string, unknown[]>;
  const after = messages as Record<string, unknown[]>;
  for (const type of Object.keys(before)) {
    if (before[type]?.length !== after[type]?.length)
      throw new Error(`${name}: ${type} count changed`);
  }
}

// Every field that still holds a valid value, as "message.field", to audit by eye.
function survivingFields(bytes: Uint8Array): Map<string, Set<string>> {
  const messages = Profile.messages as Record<
    number,
    { name: string; fields: Record<number, { name: string }> } | undefined
  >;
  const out = new Map<string, Set<string>>();
  walkFit(bytes, (globalNum, field, offset, def) => {
    const value = [...bytes.subarray(offset, offset + field.size)];
    const invalid = invalidBytes(field.baseType, field.size, def.bigEndian);
    if (value.every((b, i) => b === invalid[i])) return;
    const mesg = messages[globalNum];
    const key = mesg?.name ?? `unknown${globalNum}`;
    const fieldName =
      field.num === 253
        ? "timestamp"
        : (mesg?.fields[field.num]?.name ?? `field${field.num}`);
    if (!out.has(key)) out.set(key, new Set());
    out.get(key)?.add(fieldName);
  });
  return out;
}

for (const name of ["run", "strength"]) {
  const original = new Uint8Array(readFileSync(`${OUT}fit/${name}.fit`));
  const { bytes, blanked } = anonymiseFit(original);
  assertAnonymous(bytes, original, name);
  const surviving = survivingFields(bytes);
  const unknown = [...surviving.keys()].filter((k) => k.startsWith("unknown"));
  if (unknown.length)
    throw new Error(
      `${name}: undocumented messages survive: ${unknown.join(", ")}`,
    );
  writeFileSync(`${DEST}${name}.fit`, bytes);
  console.log(
    `${name}.fit: blanked ${blanked} fields, ${bytes.length} bytes. Fields left:`,
  );
  for (const [mesg, fields] of surviving)
    console.log(`  ${mesg}: ${[...fields].join(", ")}`);
  console.log("  strings:", fitStrings(bytes).join(" | "));
}
