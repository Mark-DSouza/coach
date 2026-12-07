// Bindings from wrangler.jsonc plus the Worker secrets listed in issue #7.
declare namespace Cloudflare {
  interface Env {
    PUBLIC_ORIGIN: string;
    ASSETS: Fetcher;
    OAUTH_KV: KVNamespace;
    PROFILE_BUCKET: R2Bucket;
    GOOGLE_CLIENT_ID: string;
    GOOGLE_CLIENT_SECRET: string;
    COOKIE_ENCRYPTION_KEY: string;
    ALLOWED_GOOGLE_EMAIL: string;
    GARMIN_PERSONAL_API_KEY: string;
    /** The Garmin key's expiry date, `YYYY-MM-DD`. The Dashboard warns 30 days before. */
    GARMIN_PERSONAL_API_KEY_EXPIRES_ON: string;
    /** Injected by OAuthProvider for the default handler (not a binding). */
    OAUTH_PROVIDER: import("@cloudflare/workers-oauth-provider").OAuthHelpers;
  }
  interface GlobalProps {
    mainModule: typeof import("./index");
  }
}

type Env = Cloudflare.Env;

// Markdown is bundled as text (wrangler.jsonc `rules`): the Coaching Principles and the profile template.
declare module "*.md" {
  const text: string;
  export default text;
}
