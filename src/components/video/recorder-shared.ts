/** Longest quest video the recorder allows, in seconds (matches the gallery picker). */
export const MAX_RECORD_SECONDS = 90;
/** Stop is ignored before this, so a double tap can't produce an empty file. */
export const MIN_RECORD_MS = 1000;

export type RecordedVideo = {
  uri: string;
  fileName: string;
  fileSize: number | null;
  /** Seconds of footage, when the recorder knows it (browser webm files often don't say). */
  durationSec?: number | null;
};

export type QuestRecorderProps = {
  questTitle?: string;
  onClose: () => void;
  onRecorded: (video: RecordedVideo) => void;
};

/** 75 -> "1:15" */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Keeps the real extension (iOS records .mov) so upload sends the right type. */
export function fileNameFromUri(uri: string, fallbackExt = 'mp4'): string {
  const last = uri.split('?')[0].split('/').pop() ?? '';
  const ext = last.includes('.') ? last.split('.').pop()!.toLowerCase() : fallbackExt;
  return `quest.${ext || fallbackExt}`;
}
