// Central service endpoint configuration.
//
// Resolution order:
//   1. Explicit per-service EXPO_PUBLIC_* override
//   2. Local stack (EXPO_PUBLIC_ENV=local or EXPO_PUBLIC_LOCAL_HOST set)
//   3. Production defaults
//
// The local stack derives every host from one value:
//   EXPO_PUBLIC_LOCAL_HOST=192.168.178.135
//     API       http://192.168.178.135:8080
//     Algorithm http://192.168.178.135:8000
//     CDN       http://192.168.178.135:8090
//     Web app   http://192.168.178.135:8091
//
// Expo inlines only static `process.env.EXPO_PUBLIC_*` references, so all
// environment reads live in this file.

export type ServiceEnvironment = 'local' | 'production';

export type ServiceEnv = {
  environment?: string;
  localHost?: string;
  apiBaseUrl?: string;
  algorithmBaseUrl?: string;
  cdnBaseUrl?: string;
  cdnVideoUrl?: string;
  cdnThumbnailUrl?: string;
  cdnProfileUrl?: string;
  cdnBadgeUrl?: string;
  appBaseUrl?: string;
};

export type ServiceConfig = {
  environment: ServiceEnvironment;
  localHost: string | null;
  apiBaseUrl: string;
  algorithmBaseUrl: string;
  cdnBaseUrl: string;
  cdnVideoUrl: string;
  cdnThumbnailUrl: string;
  cdnProfileUrl: string;
  cdnBadgeUrl: string;
  appBaseUrl: string;
};

const trim = (value: string | undefined) => (value ?? '').trim();
const stripTrailingSlash = (value: string) => value.replace(/\/+$/, '');

function pick(override: string | undefined, fallback: string): string {
  const value = trim(override);
  return stripTrailingSlash(value.length > 0 ? value : fallback);
}

export function resolveServiceConfig(env: ServiceEnv): ServiceConfig {
  const environment = trim(env.environment).toLowerCase();
  const configuredLocalHost = trim(env.localHost);
  const isLocal = environment === 'local' || configuredLocalHost.length > 0;
  const localHost = configuredLocalHost || 'localhost';
  const localOrigin = (port: number) => `http://${localHost}:${port}`;

  const cdnBaseUrl = pick(
    env.cdnBaseUrl,
    isLocal ? localOrigin(8090) : 'https://cdn.dayquest.de',
  );

  return Object.freeze({
    environment: isLocal ? 'local' : 'production',
    localHost: isLocal ? localHost : null,
    apiBaseUrl: pick(
      env.apiBaseUrl,
      isLocal ? localOrigin(8080) : 'https://apiv2.dayquest.de',
    ),
    algorithmBaseUrl: pick(
      env.algorithmBaseUrl,
      isLocal ? localOrigin(8000) : 'https://algorithm.dayquest.de',
    ),
    cdnBaseUrl,
    cdnVideoUrl: pick(env.cdnVideoUrl, `${cdnBaseUrl}/video`),
    cdnThumbnailUrl: pick(env.cdnThumbnailUrl, `${cdnBaseUrl}/thumbnails`),
    cdnProfileUrl: pick(env.cdnProfileUrl, `${cdnBaseUrl}/profile-pictures`),
    cdnBadgeUrl: pick(env.cdnBadgeUrl, `${cdnBaseUrl}/badges`),
    appBaseUrl: pick(
      env.appBaseUrl,
      isLocal ? localOrigin(8091) : 'https://app.dayquest.de',
    ),
  });
}

export const SERVICE_CONFIG = resolveServiceConfig({
  environment: process.env.EXPO_PUBLIC_ENV,
  localHost: process.env.EXPO_PUBLIC_LOCAL_HOST,
  apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL,
  algorithmBaseUrl: process.env.EXPO_PUBLIC_ALGORITHM_URL,
  cdnBaseUrl: process.env.EXPO_PUBLIC_CDN_BASE_URL,
  cdnVideoUrl: process.env.EXPO_PUBLIC_CDN_VIDEO_URL,
  cdnThumbnailUrl: process.env.EXPO_PUBLIC_CDN_THUMBNAIL_URL,
  cdnProfileUrl: process.env.EXPO_PUBLIC_CDN_PROFILE_URL,
  cdnBadgeUrl: process.env.EXPO_PUBLIC_CDN_BADGE_URL,
  appBaseUrl: process.env.EXPO_PUBLIC_APP_URL,
});

export const API_BASE_URL = SERVICE_CONFIG.apiBaseUrl;
export const ALGORITHM_URL = SERVICE_CONFIG.algorithmBaseUrl;
export const CDN_BASE_URL = SERVICE_CONFIG.cdnBaseUrl;
export const CDN_VIDEO_URL = SERVICE_CONFIG.cdnVideoUrl;
export const CDN_THUMBNAIL_URL = SERVICE_CONFIG.cdnThumbnailUrl;
export const CDN_PROFILE_URL = SERVICE_CONFIG.cdnProfileUrl;
export const CDN_BADGE_URL = SERVICE_CONFIG.cdnBadgeUrl;
export const APP_WEB_URL = SERVICE_CONFIG.appBaseUrl;
