/**
 * Expo Router search params may be string | string[].
 * Always normalize before reading.
 */
export function firstParam(value: string | string[] | undefined | null): string {
  if (Array.isArray(value)) return (value[0] ?? '').trim();
  return (value ?? '').trim();
}
