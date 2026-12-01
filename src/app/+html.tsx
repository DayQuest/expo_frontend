import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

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
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover"
        />
        <meta name="theme-color" content="#0C0C0C" />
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
        <style>{`
          html, body, #root {
            height: 100%;
            margin: 0;
            background-color: #050505;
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
