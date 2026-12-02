import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

import { Palettes, THEME_STORAGE_KEY } from '@/constants/theme';

const THEME_COLORS = Object.fromEntries(
  Object.entries(Palettes).map(([mode, p]) => [
    mode,
    { base: p.base, shell: p.shell, scheme: p.isDark ? 'dark' : 'light' },
  ]),
);

/**
 * Runs before the bundle loads: applies the stored theme's colors so a
 * light-theme user never sees a dark first paint.
 */
const THEME_BOOT_SCRIPT = `
(function () {
  var colors = ${JSON.stringify(THEME_COLORS)};
  var mode = 'dark';
  try {
    var stored = window.localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});
    if (stored && colors[stored]) mode = stored;
  } catch (e) {}
  var c = colors[mode];
  var root = document.documentElement;
  root.style.setProperty('--dq-shell', c.shell);
  root.style.colorScheme = c.scheme;
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', c.base);
})();
`;

const REGISTER_SW_SCRIPT = `
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/sw.js').catch(function () {});
  });
}
`;

export default function Root({ children }: PropsWithChildren) {
  const appUrl = (process.env.EXPO_PUBLIC_APP_URL ?? 'https://app.dayquest.de').replace(/\/+$/, '');
  const defaultOgImage = `${appUrl}/icon-512.png`;
  const defaultTitle = 'DayQuest — Daily Video Quests';
  const defaultDescription =
    'Every day brings a new quest. Record short videos, discover the community, and build your streak.';

  return (
    <html lang="de">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover"
        />
        <meta name="theme-color" content={Palettes.dark.base} />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="DayQuest" />
        <meta name="description" content={defaultDescription} />
        <title>DayQuest</title>
        <link rel="canonical" href={appUrl} />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="DayQuest" />
        <meta property="og:title" content={defaultTitle} />
        <meta property="og:description" content={defaultDescription} />
        <meta property="og:url" content={appUrl} />
        <meta property="og:image" content={defaultOgImage} />
        <meta property="og:locale" content="en_US" />
        <meta property="og:locale:alternate" content="de_DE" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={defaultTitle} />
        <meta name="twitter:description" content={defaultDescription} />
        <meta name="twitter:image" content={defaultOgImage} />
        <link rel="manifest" href="/manifest.json" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="icon" href="/favicon.ico" />
        <ScrollViewStyleReset />
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        <style>{`
          html, body, #root {
            height: 100%;
            margin: 0;
            background-color: var(--dq-shell, ${Palettes.dark.shell});
          }
        `}</style>
      </head>
      <body>
        {children}
        <script dangerouslySetInnerHTML={{ __html: REGISTER_SW_SCRIPT }} />
      </body>
    </html>
  );
}
