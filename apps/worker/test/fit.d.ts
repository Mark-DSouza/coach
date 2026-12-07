// core's .FIT fixtures, imported as base64 data URLs (assetsInclude in vitest.config.ts).
declare module "*.fit?inline" {
  const dataUrl: string;
  export default dataUrl;
}
