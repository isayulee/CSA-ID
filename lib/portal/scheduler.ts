import "server-only";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { campuses, courses, peerAdvisers, users } from "@/lib/db/schema";
import { requirePeerAdviserPage } from "./access";
import { findAdvisingRequest, findAdvisingRequests, LIST_FILTER_ERROR } from "./advising-requests";

/** The page's search params, as Next passes them. */
export type SchedulerQuery = Record<string, string | string[] | undefined>;
const FILTERS = ["status", "course", "campus", "claimant"] as const;
export type SchedulerFilters = Partial<Record<(typeof FILTERS)[number], string>>;

/** The filters from the page's address, without empty or repeated ones. */
function filtersFrom(query: SchedulerQuery) {
  const filters: SchedulerFilters = {};
  for (const key of FILTERS) {
    const value = query[key];
    if (typeof value === "string" && value) filters[key] = value;
  }
  return filters;
}

/** Everything the live `/portal/scheduler` page shows (§14.10). Everyone but a Peer Adviser or Administrator gets the 404. */
export async function loadScheduler(query: SchedulerQuery) {
  const actor = await requirePeerAdviserPage();
  const db = getDb();
  const filters = filtersFrom(query);
  const requestId = typeof query.request === "string" && query.request ? query.request : null;
  const [found, selected, courseOptions, campusOptions, claimantOptions] = await Promise.all([
    findAdvisingRequests(db, actor, filters),
    requestId ? findAdvisingRequest(db, actor, requestId) : null,
    db.select({ code: courses.code, title: courses.title }).from(courses).orderBy(asc(courses.code)),
    db.select({ id: campuses.id, name: campuses.name }).from(campuses).orderBy(asc(campuses.name)),
    db.select({ userId: users.id, name: users.name }).from(peerAdvisers).innerJoin(users, eq(users.id, peerAdvisers.userId)).orderBy(asc(users.name)),
  ]);
  return {
    viewer: { userId: actor.user.id, isPeerAdviser: actor.isPeerAdviser },
    filters,
    options: { courses: courseOptions, campuses: campusOptions, claimants: claimantOptions },
    requests: found?.requests ?? [],
    hasMore: found?.hasMore ?? false,
    filterError: found ? null : LIST_FILTER_ERROR,
    requestId,
    selected,
  };
}

export type SchedulerData = Awaited<ReturnType<typeof loadScheduler>>;
