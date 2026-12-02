/** Most tags one video carries; extra ones in the text are ignored. */
export const MAX_HASHTAGS = 10;
const MAX_TAG_LENGTH = 30;

// Letters (incl. German umlauts / accented Latin), digits, underscore. No \p{L}:
// keep it to plain ranges so every JS engine we ship (Hermes, browsers) agrees.
const TAG = /(^|[^A-Za-z0-9_À-ɏ&])#([A-Za-z0-9_À-ɏ]+)/g;

/**
 * Hashtags written inline in a description ("Sonnenaufgang #früh #draußen"),
 * lowercased, without "#", de-duplicated in order of appearance.
 */
export function extractHashtags(text: string, max = MAX_HASHTAGS): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const match of text.matchAll(TAG)) {
    const tag = match[2].toLowerCase().slice(0, MAX_TAG_LENGTH);
    // A tag of only digits is almost always "#1" style text, not a topic.
    if (/^\d+$/.test(tag) || seen.has(tag)) continue;
    seen.add(tag);
    tags.push(tag);
    if (tags.length >= max) break;
  }
  return tags;
}
