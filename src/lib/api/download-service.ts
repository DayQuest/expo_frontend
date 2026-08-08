import { tryRequire } from '@/lib/native/optional-native';

type FileSystemMod = typeof import('expo-file-system/legacy');
type SharingMod = typeof import('expo-sharing');

/**
 * Download a remote video to cache, then open the system share sheet.
 * Degrades when native FileSystem/Sharing are missing (outdated Dev Client).
 */
export async function downloadAndShareVideo(opts: {
  url: string;
  title: string;
  uuid: string;
}): Promise<{ ok: boolean; message: string }> {
  const FileSystem = tryRequire<FileSystemMod>(() => require('expo-file-system/legacy'));
  const Sharing = tryRequire<SharingMod>(() => require('expo-sharing'));

  if (!FileSystem?.cacheDirectory || !FileSystem.downloadAsync) {
    return {
      ok: false,
      message: 'Download needs a rebuilt Dev Client (expo-file-system).',
    };
  }

  try {
    const safeId = opts.uuid.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'video';
    const target = `${FileSystem.cacheDirectory}dayquest-${safeId}.mp4`;

    const result = await FileSystem.downloadAsync(opts.url, target);
    if (result.status !== 200) {
      return { ok: false, message: `Download failed (${result.status}).` };
    }

    if (!Sharing?.isAvailableAsync || !Sharing.shareAsync) {
      return {
        ok: true,
        message: 'Downloaded to cache. Share needs a rebuilt Dev Client.',
      };
    }

    if (!(await Sharing.isAvailableAsync())) {
      return { ok: true, message: 'Downloaded to app cache.' };
    }

    await Sharing.shareAsync(result.uri, {
      mimeType: 'video/mp4',
      dialogTitle: opts.title || 'DayQuest video',
    });
    return { ok: true, message: 'Ready to save / share.' };
  } catch {
    return { ok: false, message: 'Download failed.' };
  }
}
