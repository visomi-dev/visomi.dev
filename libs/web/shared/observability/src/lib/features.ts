export const telemetryFeatures = [
  'api',
  'app',
  'auth',
  'blog',
  'contact',
  'observability',
  'realtime',
  'site',
  'social_images',
] as const;

export type TelemetryFeature = (typeof telemetryFeatures)[number];
