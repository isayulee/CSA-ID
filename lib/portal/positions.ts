// Board, Column and Task positions are gapped integers, 1024 apart (§15.3), so a move writes one row.

export const POSITION_GAP = 1024;

/**
 * The position for a Task dropped between two neighbours, `null` at either end of a Column. Null comes back
 * when no integer fits between them, which tells the caller to renumber the Column first.
 */
export function positionBetween(previous: number | null, next: number | null): number | null {
  if (previous === null && next === null) return POSITION_GAP;
  if (previous === null) return next! - POSITION_GAP;
  if (next === null) return previous + POSITION_GAP;
  return next - previous < 2 ? null : previous + Math.floor((next - previous) / 2);
}
