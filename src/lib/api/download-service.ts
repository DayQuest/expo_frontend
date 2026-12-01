import { Platform, Share } from 'react-native';

import { APP_WEB_URL } from '@/constants/api';
import { copyToClipboard } from '@/lib/clipboard';
import { tSync } from '@/lib/i18n';
import { logger } from '@/lib/logger';
import { tryRequire } from '@/lib/native/optional-native';

type FileSystemMod = typeof import('expo-file-system/legacy');
type SharingMod = typeof import('expo-sharing');

export function buildVideoShareUrl(uuid: string): string {
  const clean = uuid.trim().replace(/\.mp4$/i, '');
  return `${APP_WEB_URL}/video/${encodeURIComponent(clean)}`;
}

export async function shareVideoLink(opts: {
  uuid: string;
  title?: string;
  username?: string;
}): Promise<{
  ok: boolean;
  method: 'web-share' | 'clipboard' | 'native-share' | 'cancelled';
  message: string;
}> {
  const shareUrl = buildVideoShareUrl(opts.uuid);
  const title = opts.title?.trim() || 'DayQuest';
  const text = opts.username
    ? `${title} — @${opts.username} on DayQuest`
    : `${title} — DayQuest`;

  if (Platform.OS === 'web') {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text, url: shareUrl });
        return { ok: true, method: 'web-share', message: tSync('share.linkCopied') };
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return { ok: false, method: 'cancelled', message: tSync('video.shareCancelled') };
        }
        // Fall through to clipboard copy when navigator.share is blocked or fails
      }
    }

    const copied = await copyToClipboard(shareUrl);
    return copied
      ? { ok: true, method: 'clipboard', message: tSync('share.webShareFallbackCopied') }
      : { ok: false, method: 'cancelled', message: tSync('video.shareCancelled') };
  }

  try {
    await Share.share({
      title,
      message: `${text}\n${shareUrl}`,
      url: shareUrl,
    });
    return { ok: true, method: 'native-share', message: tSync('share.linkCopied') };
  } catch {
    return { ok: false, method: 'cancelled', message: tSync('video.shareCancelled') };
  }
}

/**
 * Download a remote video on Web (Blob + anchor download) or to native cache + share sheet.
 * Degrades cleanly when native FileSystem/Sharing are missing (outdated Dev Client).
 */
export async function downloadAndShareVideo(opts: {
  url: string;
  title: string;
  uuid: string;
}): Promise<{ ok: boolean; message: string }> {
  const safeId = opts.uuid.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'video';
  const fileName = `dayquest-${safeId}.mp4`;

  if (Platform.OS === 'web') {
    if (typeof document === 'undefined' || typeof URL === 'undefined') {
      return { ok: false, message: tSync('download.webUnsupported') };
    }

    try {
      const response = await fetch(opts.url);
      if (!response.ok) {
        logger.warn('download', 'Web video fetch failed', { status: response.status });
        return { ok: false, message: tSync('download.failedStatus', { status: response.status }) };
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = fileName;
      anchor.style.display = 'none';
      document.body?.appendChild(anchor);
      anchor.click();
      document.body?.removeChild(anchor);
      setTimeout(() => {
        URL.revokeObjectURL(objectUrl);
      }, 1000);
      logger.info('download', 'Web video download started', { uuid: opts.uuid });
      return { ok: true, message: tSync('download.webStarted') };
    } catch (err) {
      logger.error('download', 'Web video download failed', {
        error: err instanceof Error ? err.message : 'unknown',
      });
      return { ok: false, message: tSync('download.failed') };
    }
  }

  const FileSystem = tryRequire<FileSystemMod>(() => require('expo-file-system/legacy'));
  const Sharing = tryRequire<SharingMod>(() => require('expo-sharing'));

  if (!FileSystem?.cacheDirectory || !FileSystem.downloadAsync) {
    return {
      ok: false,
      message: tSync('download.needsDevClient'),
    };
  }

  try {
    const target = `${FileSystem.cacheDirectory}${fileName}`;

    const result = await FileSystem.downloadAsync(opts.url, target);
    if (result.status !== 200) {
      logger.warn('download', 'Native video download status', { status: result.status });
      return { ok: false, message: tSync('download.failedStatus', { status: result.status }) };
    }

    if (!Sharing?.isAvailableAsync || !Sharing.shareAsync) {
      return {
        ok: true,
        message: tSync('download.downloadedNeedsShare'),
      };
    }

    if (!(await Sharing.isAvailableAsync())) {
      return { ok: true, message: tSync('download.downloadedToCache') };
    }

    await Sharing.shareAsync(result.uri, {
      mimeType: 'video/mp4',
      dialogTitle: opts.title || 'DayQuest',
    });
    return { ok: true, message: tSync('download.readyToShare') };
  } catch (err) {
    logger.error('download', 'Native video download failed', {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, message: tSync('download.failed') };
  }
}
