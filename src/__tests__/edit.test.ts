import {
  canEdit,
  editedTime,
  initialEdit,
  isEdited,
  keptLength,
  MIN_SEGMENT_SECONDS,
  moveEdge,
  parseSegments,
  playbackJump,
  removeSegment,
  serializeSegments,
  splitAt,
  type VideoEdit,
} from '@/lib/edit';

const two: VideoEdit = {
  segments: [
    { start: 0, end: 4 },
    { start: 6, end: 10 },
  ],
  muted: false,
};

describe('video edit', () => {
  it('starts with the whole clip, capped at 90s', () => {
    expect(initialEdit(20).segments).toEqual([{ start: 0, end: 20 }]);
    expect(initialEdit(300).segments).toEqual([{ start: 0, end: 90 }]);
    expect(canEdit(0.6)).toBe(false);
    expect(canEdit(Infinity)).toBe(false);
    expect(canEdit(5)).toBe(true);
  });

  it('splits at the playhead, not too close to an edge or in a gap', () => {
    expect(splitAt(initialEdit(10), 3)!.segments).toEqual([
      { start: 0, end: 3 },
      { start: 3, end: 10 },
    ]);
    expect(splitAt(initialEdit(10), 0.2)).toBeNull();
    expect(splitAt(two, 5)).toBeNull();
  });

  it('deletes a part but never the last one', () => {
    expect(removeSegment(two, 0)!.segments).toEqual([{ start: 6, end: 10 }]);
    expect(removeSegment(initialEdit(10), 0)).toBeNull();
  });

  it('moves edges without overlapping neighbours or going too short', () => {
    expect(moveEdge(two, 0, 'end', 8, 10).segments[0].end).toBe(6);
    expect(moveEdge(two, 1, 'start', 1, 10).segments[1].start).toBe(4);
    expect(moveEdge(two, 1, 'start', 9.9, 10).segments[1].start).toBe(10 - MIN_SEGMENT_SECONDS);
    expect(moveEdge(two, 1, 'end', 50, 10).segments[1].end).toBe(10);
  });

  it('keeps the whole video within 90s', () => {
    const e: VideoEdit = {
      segments: [
        { start: 0, end: 50 },
        { start: 60, end: 100 },
      ],
      muted: false,
    };
    expect(keptLength(moveEdge(e, 1, 'end', 200, 300))).toBe(90);
  });

  it('plays only the kept parts and loops', () => {
    expect(playbackJump(two, 2)).toBeNull();
    expect(playbackJump(two, 3.99)).toBe(6);
    expect(playbackJump(two, 5)).toBe(6);
    expect(playbackJump(two, 9.99)).toBe(0);
  });

  it('maps source time to the finished video clock', () => {
    expect(editedTime(two, 2)).toBe(2);
    expect(editedTime(two, 5)).toBe(4);
    expect(editedTime(two, 7)).toBe(5);
    expect(editedTime(two, 12)).toBe(8);
  });

  it('only reports an edit when something changed', () => {
    expect(isEdited(initialEdit(10), 10)).toBe(false);
    expect(isEdited({ segments: [{ start: 0, end: 9.99 }], muted: false }, 10)).toBe(false);
    expect(isEdited({ ...initialEdit(10), muted: true }, 10)).toBe(true);
    expect(isEdited(two, 10)).toBe(true);
    expect(isEdited(null, 10)).toBe(false);
  });

  it('round-trips segments through the route/upload format', () => {
    const raw = serializeSegments(two.segments);
    expect(raw).toBe('0.000-4.000,6.000-10.000');
    expect(parseSegments(raw)).toEqual(two.segments);
    expect(parseSegments('4-9,0-2')).toBeNull();
    expect(parseSegments('0-0.2')).toBeNull();
    expect(parseSegments('-1-4')).toBeNull();
    expect(parseSegments('')).toBeNull();
  });
});
