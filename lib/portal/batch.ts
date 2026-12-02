import "server-only";
import { sql } from "drizzle-orm";
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core";

/** D1 binds at most 100 parameters per statement, so multi-row inserts go in chunks. */
export function chunk<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}

/** True when a D1 statement failed on the named SQLite constraint, such as "UNIQUE" or "FOREIGN KEY". */
export function constraintFailed(error: unknown, kind: "UNIQUE" | "FOREIGN KEY") {
  const pattern = new RegExp(`${kind} constraint failed`, "i");
  for (let e: unknown = error; e instanceof Error; e = e.cause) if (pattern.test(e.message)) return true;
  return false;
}

/**
 * `column in (the IDs)`, with the IDs bound as one JSON array, so the list never runs into
 * D1's limit of 100 bound parameters per statement.
 */
export const inIds = (column: AnySQLiteColumn, ids: string[]) => sql`${column} in (select value from json_each(${JSON.stringify(ids)}))`;
