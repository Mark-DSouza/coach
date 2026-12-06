import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import tseslint from "typescript-eslint";

export default tseslint.config(
  // .claude/ holds other git worktrees; linting them from the main checkout is wrong.
  { ignores: ["**/dist/", "**/.wrangler/", "**/node_modules/", ".claude/"] },
  js.configs.recommended,
  tseslint.configs.strict,
  {
    // ADR-0004: core stays portable, so it must not import Cloudflare code.
    // Keep the package names in step with packages/core/test/portability.test.ts.
    files: ["packages/core/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex:
                "^(cloudflare:|@cloudflare/|(wrangler|miniflare|agents)($|/)|workers-)",
              message:
                "packages/core must not depend on Cloudflare (ADR-0004).",
            },
          ],
        },
      ],
    },
  },
  prettier,
);
