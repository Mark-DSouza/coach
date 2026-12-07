import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Lets tests import core's .FIT fixtures (`?inline` gives a base64 data URL).
  assetsInclude: ["**/*.fit"],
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
          GARMIN_PERSONAL_API_KEY: "test-garmin-key",
          GARMIN_PERSONAL_API_KEY_EXPIRES_ON: "2027-12-01",
        },
      },
    }),
  ],
});
