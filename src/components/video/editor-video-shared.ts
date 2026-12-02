import type { VideoEdit } from '@/lib/edit';

/**
 * Declarative player for the editor and the publish preview. It plays only the
 * kept parts of `edit` and loops; seeks go through `seek` (bump `n` to repeat one).
 */
export type EditorVideoProps = {
  uri: string;
  edit: VideoEdit | null;
  playing: boolean;
  /** While true, playback never jumps (the user is dragging). */
  scrubbing?: boolean;
  seek?: { t: number; n: number } | null;
  onDuration?: (seconds: number) => void;
  onTime?: (seconds: number) => void;
  onPlayingChange?: (playing: boolean) => void;
};
