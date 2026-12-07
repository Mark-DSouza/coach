import { readFileSync } from "node:fs";

const FIXTURES = new URL("../fixtures/garmin/", import.meta.url);

/** Raw bytes of an anonymised fixture, e.g. `fixtureBytes("strength.fit")`. */
export function fixtureBytes(name: string): Uint8Array {
  return new Uint8Array(readFileSync(new URL(name, FIXTURES)));
}

/** Parsed JSON of an anonymised fixture, e.g. `fixtureJson("activities-search.json")`. */
export function fixtureJson(name: string): unknown {
  return JSON.parse(readFileSync(new URL(name, FIXTURES), "utf8"));
}
