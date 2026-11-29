import { z } from "zod";

export const firstIssue = (error: z.ZodError) => error.issues[0]?.message ?? "Invalid request";

/** A real calendar date as YYYY-MM-DD. */
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Give dates as YYYY-MM-DD").refine((value) => {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}, "That date does not exist");
