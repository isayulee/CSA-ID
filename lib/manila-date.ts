// Asia/Manila is UTC+8 and has no daylight saving time.
const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;

/** The calendar date in Asia/Manila at the given instant, as YYYY-MM-DD. */
export function manilaDate(at: number): string {
  return new Date(at + MANILA_OFFSET_MS).toISOString().slice(0, 10);
}
