import { MAX_RECORD_SECONDS } from '@/components/video/recorder-shared';

/** Shortest part the editor keeps (matches the server floor of 0.5s). */
export const MIN_SEGMENT_SECONDS = 0.5;
/** Most parts one video can be cut into (matches the server). */
export const MAX_SEGMENTS = 20;

/** One kept part, in seconds of the original clip. */
export type Segment = { start: number; end: number };

/** Kept parts in order (sorted, non-overlapping) plus whether the sound is dropped. */
export type VideoEdit = { segments: Segment[]; muted: boolean };

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
const len = (s: Segment) => s.end - s.start;

/** The whole clip, or its first MAX_RECORD_SECONDS when longer (the server cap). */
export function initialEdit(duration: number): VideoEdit {
  return { segments: [{ start: 0, end: Math.min(Math.max(0, duration), MAX_RECORD_SECONDS) }], muted: false };
}

/** Seconds that end up in the posted video. */
export function keptLength(edit: VideoEdit): number {
  return edit.segments.reduce((sum, s) => sum + len(s), 0);
}

/** Index of the part that contains `t`, or -1 when `t` is in a cut-out gap. */
export function segmentIndexAt(edit: VideoEdit, t: number): number {
  return edit.segments.findIndex((s) => t >= s.start && t <= s.end);
}

/** True when there's anything to cut at all. */
export function canEdit(duration: number | null): duration is number {
  return duration != null && Number.isFinite(duration) && duration >= MIN_SEGMENT_SECONDS * 2;
}

/** Splits the part under `t` in two. Null when `t` is too close to an edge or in a gap. */
export function splitAt(edit: VideoEdit, t: number): VideoEdit | null {
  const i = segmentIndexAt(edit, t);
  if (i < 0 || edit.segments.length >= MAX_SEGMENTS) return null;
  const s = edit.segments[i];
  if (t - s.start < MIN_SEGMENT_SECONDS || s.end - t < MIN_SEGMENT_SECONDS) return null;
  const segments = [...edit.segments];
  segments.splice(i, 1, { start: s.start, end: t }, { start: t, end: s.end });
  return { ...edit, segments };
}

/** Removes one part. Null when it's the last one (something has to stay). */
export function removeSegment(edit: VideoEdit, index: number): VideoEdit | null {
  if (edit.segments.length <= 1 || index < 0 || index >= edit.segments.length) return null;
  return { ...edit, segments: edit.segments.filter((_, i) => i !== index) };
}

/**
 * Moves one edge of one part to `t`, keeping it at least MIN_SEGMENT_SECONDS
 * long, clear of its neighbours, inside the clip, and the whole video within
 * MAX_RECORD_SECONDS.
 */
export function moveEdge(
  edit: VideoEdit,
  index: number,
  edge: 'start' | 'end',
  t: number,
  duration: number,
): VideoEdit {
  const s = edit.segments[index];
  if (!s) return edit;
  const prev = edit.segments[index - 1];
  const next = edit.segments[index + 1];
  const others = keptLength(edit) - len(s);
  const budget = MAX_RECORD_SECONDS - others;

  let moved: Segment;
  if (edge === 'start') {
    const lo = Math.max(prev ? prev.end : 0, s.end - budget);
    const hi = s.end - MIN_SEGMENT_SECONDS;
    moved = { start: clamp(t, lo, Math.max(lo, hi)), end: s.end };
  } else {
    const lo = s.start + MIN_SEGMENT_SECONDS;
    const hi = Math.min(next ? next.start : duration, s.start + budget);
    moved = { start: s.start, end: clamp(t, lo, Math.max(lo, hi)) };
  }
  const segments = [...edit.segments];
  segments[index] = moved;
  return { ...edit, segments };
}

/**
 * Where playback should jump when it's at `t`, so the preview plays only the
 * kept parts and loops. Null means "keep playing".
 */
export function playbackJump(edit: VideoEdit, t: number): number | null {
  const { segments } = edit;
  if (segments.length === 0) return null;
  if (segments.some((s) => t >= s.start - 0.02 && t < s.end - 0.03)) return null;
  const next = segments.find((s) => s.start > t);
  return (next ?? segments[0]).start;
}

/** Position in the finished video for source time `t` (for the "0:04 / 0:14" clock). */
export function editedTime(edit: VideoEdit, t: number): number {
  let acc = 0;
  for (const s of edit.segments) {
    if (t <= s.start) return acc;
    if (t <= s.end) return acc + (t - s.start);
    acc += len(s);
  }
  return acc;
}

/** True when the upload should carry a cut (50ms slack for float noise). */
export function isEdited(edit: VideoEdit | null, duration: number | null): boolean {
  if (!edit) return false;
  if (edit.muted || edit.segments.length !== 1) return true;
  const [s] = edit.segments;
  return s.start > 0.05 || (duration != null && s.end < duration - 0.05);
}

/** "0.000-2.500,4.000-9.250": the route param and the upload field. */
export function serializeSegments(segments: Segment[]): string {
  return segments.map((s) => `${s.start.toFixed(3)}-${s.end.toFixed(3)}`).join(',');
}

/** Inverse of serializeSegments; null for anything malformed. */
export function parseSegments(raw: string): Segment[] | null {
  if (!raw.trim()) return null;
  const out: Segment[] = [];
  for (const part of raw.split(',')) {
    const m = /^\s*(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)\s*$/.exec(part);
    if (!m) return null;
    const s = { start: Number(m[1]), end: Number(m[2]) };
    const prev = out[out.length - 1];
    if (len(s) < MIN_SEGMENT_SECONDS || (prev && s.start < prev.end)) return null;
    out.push(s);
  }
  return out.length <= MAX_SEGMENTS ? out : null;
}
