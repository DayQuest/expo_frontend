import { useEffect } from 'react';

import { APP_WEB_URL, CDN_PROFILE_URL } from '@/constants/api';

export type WebMetaConfig = {
  title: string;
  description: string;
  url: string;
  image: string;
  type: string;
  twitterCard: 'summary' | 'summary_large_image';
};

const DEFAULT_META: WebMetaConfig = {
  title: 'DayQuest — Daily Video Quests',
  description:
    'Every day brings a new quest. Record short videos, discover the community, and build your streak.',
  url: APP_WEB_URL,
  image: `${APP_WEB_URL}/icon-512.png`,
  type: 'website',
  twitterCard: 'summary_large_image',
};

/** Build Open Graph & Twitter Card metadata for a shared video route. */
export function buildVideoMeta(input: {
  uuid: string;
  title?: string;
  username?: string;
  thumbnailUrl?: string;
}): WebMetaConfig {
  const cleanTitle = input.title?.trim();
  const cleanUser = input.username?.trim();

  let pageTitle = 'DayQuest Video · DayQuest';
  if (cleanTitle && cleanUser) {
    pageTitle = `${cleanTitle} (@${cleanUser}) · DayQuest`;
  } else if (cleanTitle) {
    pageTitle = `${cleanTitle} · DayQuest`;
  } else if (cleanUser) {
    pageTitle = `@${cleanUser} · DayQuest`;
  }

  const description = cleanUser
    ? `Watch ${cleanTitle ? `"${cleanTitle}"` : 'this quest video'} by @${cleanUser} on DayQuest.`
    : 'Watch this daily quest video on DayQuest.';

  return {
    title: pageTitle,
    description,
    url: `${APP_WEB_URL}/video/${encodeURIComponent(input.uuid)}`,
    image: input.thumbnailUrl?.trim() || `${APP_WEB_URL}/icon-512.png`,
    type: 'video.other',
    twitterCard: 'summary_large_image',
  };
}

/** Build Open Graph & Twitter Card metadata for a user profile route. */
export function buildProfileMeta(input: { username: string }): WebMetaConfig {
  const cleanUser = input.username.trim();
  return {
    title: `@${cleanUser} · DayQuest`,
    description: `Check out @${cleanUser}'s daily quest videos, streaks, and badges on DayQuest.`,
    url: `${APP_WEB_URL}/user/${encodeURIComponent(cleanUser)}`,
    image: `${CDN_PROFILE_URL}/${encodeURIComponent(cleanUser)}`,
    type: 'profile',
    twitterCard: 'summary',
  };
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string) {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

/** Synchronize document title and Open Graph / Twitter Card tags on Web. */
export function applyWebMeta(meta: WebMetaConfig) {
  if (typeof document === 'undefined') return;
  document.title = meta.title;
  upsertCanonical(meta.url);
  upsertMeta('name', 'description', meta.description);
  upsertMeta('property', 'og:type', meta.type);
  upsertMeta('property', 'og:title', meta.title);
  upsertMeta('property', 'og:description', meta.description);
  upsertMeta('property', 'og:url', meta.url);
  upsertMeta('property', 'og:image', meta.image);
  upsertMeta('name', 'twitter:card', meta.twitterCard);
  upsertMeta('name', 'twitter:title', meta.title);
  upsertMeta('name', 'twitter:description', meta.description);
  upsertMeta('name', 'twitter:image', meta.image);
}

/** Update Web SEO metadata for the current screen and restore defaults on unmount. */
export function useWebMeta(meta: WebMetaConfig | null) {
  const title = meta?.title;
  const description = meta?.description;
  const url = meta?.url;
  const image = meta?.image;
  const type = meta?.type;
  const twitterCard = meta?.twitterCard;

  useEffect(() => {
    if (!title || !description || !url || !image || !type || !twitterCard) return;
    applyWebMeta({ title, description, url, image, type, twitterCard });
    return () => {
      applyWebMeta(DEFAULT_META);
    };
  }, [description, image, title, twitterCard, type, url]);
}
