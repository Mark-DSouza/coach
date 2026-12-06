import { expect, test } from "vitest";
import pkg from "../package.json" with { type: "json" };

type DependencyLists = Partial<
  Record<
    "dependencies" | "devDependencies" | "peerDependencies",
    Record<string, string>
  >
>;

// Keep in step with the no-restricted-imports rule for core in eslint.config.js.
const CLOUDFLARE_PACKAGE_PATTERN =
  /^(@cloudflare\/|wrangler$|miniflare$|agents$|workers-)/;

test("core declares no Cloudflare dependencies (ADR-0004)", () => {
  const { dependencies, devDependencies, peerDependencies }: DependencyLists =
    pkg;
  const declared = Object.keys({
    ...dependencies,
    ...devDependencies,
    ...peerDependencies,
  });

  expect(
    declared.filter((name) => CLOUDFLARE_PACKAGE_PATTERN.test(name)),
  ).toEqual([]);
});
