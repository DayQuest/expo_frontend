import { resolveServiceConfig } from '@/config/service-config';

describe('Central service config', () => {
  it('keeps production defaults when no local environment is configured', () => {
    const config = resolveServiceConfig({});

    expect(config).toMatchObject({
      environment: 'production',
      localHost: null,
      apiBaseUrl: 'https://apiv2.dayquest.de',
      algorithmBaseUrl: 'https://algorithm.dayquest.de',
      cdnBaseUrl: 'https://cdn.dayquest.de',
      cdnVideoUrl: 'https://cdn.dayquest.de/video',
      cdnThumbnailUrl: 'https://cdn.dayquest.de/thumbnails',
      cdnProfileUrl: 'https://cdn.dayquest.de/profile-pictures',
      cdnBadgeUrl: 'https://cdn.dayquest.de/badges',
      appBaseUrl: 'https://app.dayquest.de',
    });
  });

  it('derives the whole local stack from one local host', () => {
    const config = resolveServiceConfig({
      environment: 'local',
      localHost: '192.168.178.135',
    });

    expect(config).toMatchObject({
      environment: 'local',
      localHost: '192.168.178.135',
      apiBaseUrl: 'http://192.168.178.135:8080',
      algorithmBaseUrl: 'http://192.168.178.135:8000',
      cdnBaseUrl: 'http://192.168.178.135:8090',
      cdnVideoUrl: 'http://192.168.178.135:8090/video',
      cdnThumbnailUrl: 'http://192.168.178.135:8090/thumbnails',
      cdnProfileUrl: 'http://192.168.178.135:8090/profile-pictures',
      cdnBadgeUrl: 'http://192.168.178.135:8090/badges',
      appBaseUrl: 'http://192.168.178.135:8091',
    });
  });

  it('falls back to localhost when only EXPO_PUBLIC_ENV=local is set', () => {
    const config = resolveServiceConfig({ environment: 'local' });

    expect(config.localHost).toBe('localhost');
    expect(config.apiBaseUrl).toBe('http://localhost:8080');
    expect(config.algorithmBaseUrl).toBe('http://localhost:8000');
  });

  it('lets an explicit service override win and strips trailing slashes', () => {
    const config = resolveServiceConfig({
      environment: 'local',
      localHost: '192.168.178.135',
      algorithmBaseUrl: ' http://localhost:9000/ ',
      cdnBaseUrl: 'http://localhost:9999/',
    });

    expect(config.algorithmBaseUrl).toBe('http://localhost:9000');
    expect(config.cdnBaseUrl).toBe('http://localhost:9999');
    expect(config.cdnVideoUrl).toBe('http://localhost:9999/video');
  });
});
