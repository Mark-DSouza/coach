import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: {
        // Test-only stand-ins for the Worker secrets set in #7.
        bindings: {
          GOOGLE_CLIENT_ID: "test-google-client-id",
          GOOGLE_CLIENT_SECRET: "test-google-client-secret",
          COOKIE_ENCRYPTION_KEY:
            "test-cookie-key-0123456789abcdef0123456789abcdef",
          ALLOWED_GOOGLE_EMAIL: "athlete@example.com",
        },
      },
    }),
  ],
});
