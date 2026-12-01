# DayQuest Frontend

Expo (React Native) client for DayQuest — daily quests, video feed, and social features.

## Quick start

```bash
npm install
npx expo start
```

| Command | Description |
| --- | --- |
| `npm start` / `npx expo start` | Start Metro / Expo Dev Tools |
| `npm run android` | Run on Android |
| `npm run ios` | Run on iOS simulator (macOS) |
| `npm run web` | Run in the browser |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript (`tsc --noEmit`) |
| `npm run doctor` | Expo dependency health check |

Use a [development build](https://docs.expo.dev/develop/development-builds/introduction/) for camera, video, and notifications. Expo Go is limited for those native APIs.

## Backend / API

All service base URLs are resolved in **`src/config/service-config.ts`**. Production is the default; one local switch derives the whole stack:

```bash
# .env.local
EXPO_PUBLIC_ENV=local
EXPO_PUBLIC_LOCAL_HOST=192.168.178.135
```

| Service | Production | Local (`EXPO_PUBLIC_LOCAL_HOST`) |
| --- | --- | --- |
| API | `https://apiv2.dayquest.de` | `http://<host>:8080` |
| Algorithm | `https://algorithm.dayquest.de` | `http://<host>:8000` |
| CDN | `https://cdn.dayquest.de/...` | `http://<host>:8090/...` |
| Web app | `https://app.dayquest.de` | `http://<host>:8091` |

Per-service overrides (`EXPO_PUBLIC_API_BASE_URL`, `EXPO_PUBLIC_ALGORITHM_URL`, `EXPO_PUBLIC_CDN_BASE_URL`, `EXPO_PUBLIC_CDN_VIDEO_URL`, …) win over the derived defaults. See `.env.example`.

The local algorithm instance is expected at `http://<host>:8000` (the same upstream used by the host Nginx config). If the local algorithm runs elsewhere, set `EXPO_PUBLIC_ALGORITHM_URL`.

The client talks to the **microservice gateway** contract (`/auth`, `/users`, `/quests`, `/videos`, …) — not the legacy `/api/...` paths.

Restart Metro after changing env vars (`npx expo start -c`).

**Cutover risk:** If live `apiv2.dayquest.de` still serves the old API, a Store build with this client will fail until the new backend is deployed behind that host. Develop/test against local gateway first.

## Project structure

```
src/
├── app/                 # Expo Router screens (file-based)
│   ├── (auth)/          # Login, register, verify, reset
│   ├── (tabs)/          # Home (quest), video feed, profile
│   ├── camera.tsx
│   ├── camera-publish.tsx
│   ├── settings.tsx
│   ├── reminders.tsx
│   ├── follows.tsx
│   ├── user/[username].tsx
│   └── video/[uuid].tsx
├── components/          # UI, video, quest, profile
├── constants/           # API, theme, fonts, legal
├── hooks/
└── lib/
    ├── api/             # Client, quest / user / video services
    ├── auth/            # Session + auth context
    ├── native/          # Optional native modules
    └── notifications/   # Quest reminders + prefs
```

## Features

- Daily quest + reroll + camera / library capture
- Video feed + detail
- Auth (login / register / email verify / password reset)
- Profile, follows, settings, local reminders
- Dark-first theming

## Platforms

Android · iOS · Web. Primary targets: Android & iOS (dev client).

## Contributing

Take an issue → work on a branch → open a pull request. Direct pushes to `main` are not allowed.

Details: [CONTRIBUTING.md](CONTRIBUTING.md)

## License

See [LICENSE](LICENSE).
