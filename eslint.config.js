import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["**/dist/", "**/.wrangler/", "**/node_modules/"] },
  js.configs.recommended,
  tseslint.configs.strict,
  {
    // ADR-0004: core stays portable, so it must not import Cloudflare code.
    files: ["packages/core/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(cloudflare:|@cloudflare/|wrangler$|agents($|/))",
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
