import { expect, test } from "vitest";
import pkg from "../package.json" with { type: "json" };

type DependencyLists = Partial<
  Record<
    "dependencies" | "devDependencies" | "peerDependencies",
    Record<string, string>
  >
>;

const CLOUDFLARE_PACKAGE = /^(@cloudflare\/|wrangler$|agents$|workers-)/;

test("core declares no Cloudflare dependencies (ADR-0004)", () => {
  const { dependencies, devDependencies, peerDependencies }: DependencyLists =
    pkg;
  const declared = Object.keys({
    ...dependencies,
    ...devDependencies,
    ...peerDependencies,
  });

  expect(declared.filter((name) => CLOUDFLARE_PACKAGE.test(name))).toEqual([]);
});
