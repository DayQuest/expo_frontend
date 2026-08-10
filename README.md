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

Production defaults (no `.env` needed):

- API: `https://apiv2.dayquest.de`
- Algorithm: `https://algorithm.dayquest.de`
- CDN: `https://cdn.dayquest.de/...`

The client talks to the **microservice gateway** contract (`/auth`, `/users`, `/quests`, `/videos`, …) — not the legacy `/api/...` paths.

For local backend (`backend-development` on gateway port `8080`), copy `.env.example` to `.env`:

```bash
EXPO_PUBLIC_API_BASE_URL=http://localhost:8080
# Android emulator:
# EXPO_PUBLIC_API_BASE_URL=http://10.0.2.2:8080
```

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
