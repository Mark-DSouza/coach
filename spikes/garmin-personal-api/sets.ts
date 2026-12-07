// Throwaway spike for issue #4: how cheap can reading Sets be without the full FIT SDK decode?
// Walks the raw FIT records and decodes only set messages (global 225), then compares CPU time
// with the SDK. Matters because Workers Free allows 10 ms CPU per request.
//
//   node sets.ts

import { readFileSync } from "node:fs";
import { Decoder, Stream } from "@garmin/fitsdk";
import { unzipSync } from "fflate";

type SetRow = {
  active: boolean;
  reps?: number;
  weightKg?: number;
  category?: number;
};

// set (225) fields: 3 repetitions (uint16), 4 weight (uint16, scale 16 → kg),
// 5 set_type (uint8: 0 rest, 1 active), 7 category (uint16[]).
export function readSets(bytes: Uint8Array): SetRow[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headerSize = bytes[0] ?? 0;
  const dataEnd = headerSize + view.getUint32(4, true);
  const defs = new Map<
    number,
    { global: number; le: boolean; fields: [number, number][]; size: number }
  >();
  const sets: SetRow[] = [];
  let pos = headerSize;
  while (pos < dataEnd) {
    const h = bytes[pos++] ?? 0;
    const local = h & 0x80 ? (h >> 5) & 0x03 : h & 0x0f;
    if (!(h & 0x80) && h & 0x40) {
      const le = bytes[pos + 1] === 0;
      const global = view.getUint16(pos + 2, le);
      const n = bytes[pos + 4] ?? 0;
      pos += 5;
      const fields: [number, number][] = [];
      let size = 0;
      for (let i = 0; i < n; i++, pos += 3) {
        fields.push([bytes[pos] ?? 0, bytes[pos + 1] ?? 0]);
        size += bytes[pos + 1] ?? 0;
      }
      if (h & 0x20) {
        const d = bytes[pos++] ?? 0;
        for (let i = 0; i < d; i++, pos += 3) size += bytes[pos + 1] ?? 0;
      }
      defs.set(local, { global, le, fields, size });
      continue;
    }
    const def = defs.get(local);
    if (!def) throw new Error(`undefined local message type ${local}`);
    if (def.global === 225) {
      const row: SetRow = { active: false };
      let p = pos;
      for (const [num, size] of def.fields) {
        if (num === 5 && size === 1) row.active = bytes[p] === 1;
        const u16 = size >= 2 ? view.getUint16(p, def.le) : 0xffff;
        if (u16 !== 0xffff) {
          if (num === 3) row.reps = u16;
          if (num === 4) row.weightKg = u16 / 16;
          if (num === 7) row.category = u16;
        }
        p += size;
      }
      sets.push(row);
    }
    pos += def.size;
  }
  return sets;
}

const cpuMs = (fn: () => void, runs = 20) => {
  fn(); // warm up
  const t = process.cpuUsage();
  for (let i = 0; i < runs; i++) fn();
  const c = process.cpuUsage(t);
  return ((c.user + c.system) / 1000 / runs).toFixed(2);
};

for (const name of ["strength", "run"]) {
  const zip = new Uint8Array(
    readFileSync(new URL(`./out/fit/${name}.zip`, import.meta.url)),
  );
  const fit = Object.values(unzipSync(zip))[0] ?? new Uint8Array();
  const sets = readSets(fit);
  console.log(
    `${name}: ${(zip.length / 1024).toFixed(0)} KB zip, ${(fit.length / 1024).toFixed(0)} KB fit, ${sets.length} sets, ` +
      `${sets.filter((s) => s.active).length} active, ` +
      `${sets.filter((s) => s.active && s.reps !== undefined).length} active with reps`,
  );
  console.log(`  unzip ${cpuMs(() => unzipSync(zip))} ms CPU`);
  console.log(`  raw set walk ${cpuMs(() => readSets(fit))} ms CPU`);
  console.log(
    `  SDK full decode ${cpuMs(() => new Decoder(Stream.fromByteArray(fit)).read(), 5)} ms CPU`,
  );
}
