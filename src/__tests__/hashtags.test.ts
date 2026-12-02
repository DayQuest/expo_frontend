import { extractHashtags } from '@/lib/hashtags';

describe('inline hashtags', () => {
  it('pulls tags out of the description text', () => {
    expect(extractHashtags('Sonnenaufgang am See #früh #Draußen #früh')).toEqual(['früh', 'draußen']);
  });

  it('ignores mid-word hashes, entities and number-only tags', () => {
    expect(extractHashtags('C#sharp a&#39; Platz #1 #top10')).toEqual(['top10']);
  });

  it('stops at the max', () => {
    const text = Array.from({ length: 15 }, (_, i) => `#t${i}`).join(' ');
    expect(extractHashtags(text)).toHaveLength(10);
  });
});
