import "server-only";
import { and, asc, count, eq, inArray } from "drizzle-orm";
import type { HourSlot } from "@/lib/advising-slots";
import { getDb } from "@/lib/db";
import { advisingRequests, campuses, courses, peerAdviserAvailability, peerAdviserCourses, peerAdvisers, users } from "@/lib/db/schema";
import { rankPeerAdvisers } from "@/lib/matching";
import { requirePeerAdviserPage, type PortalDb } from "./access";
import { findAdvisingRequest, findAdvisingRequests, LIST_FILTER_ERROR, type OpenedAdvisingRequest } from "./advising-requests";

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

export type AssigneeGroup = "suggested" | "campus" | "other";
export type Assignee = { userId: string; name: string | null; group: AssigneeGroup };

/**
 * The Peer Advisers an Administrator may assign the opened request to (#193, #217): everyone but its current claimant,
 * grouped into Matching suggestions (in rank order), remaining Peer Advisers on the request's Campus, and other Campuses.
 */
function assigneesFor(
  request: { campusId: string | null; claimant: { userId: string } | null },
  peerAdviserRows: { userId: string; name: string | null; campusId: string }[],
  matching: MatchingSuggestions | null,
): Assignee[] {
  const eligible = peerAdviserRows.filter(({ userId }) => userId !== request.claimant?.userId);
  const byId = new Map(eligible.map((row) => [row.userId, row]));
  const seen = new Set<string>();
  const suggested: Assignee[] = [];
  if (matching?.ok) {
    for (const { userId } of matching.suggestions) {
      const row = byId.get(userId);
      if (!row || seen.has(userId)) continue;
      seen.add(userId);
      suggested.push({ userId: row.userId, name: row.name, group: "suggested" });
    }
  }
  const campus: Assignee[] = [];
  const other: Assignee[] = [];
  for (const row of eligible) {
    if (seen.has(row.userId)) continue;
    const group: AssigneeGroup = row.campusId === request.campusId ? "campus" : "other";
    (group === "campus" ? campus : other).push({ userId: row.userId, name: row.name, group });
  }
  return [...suggested, ...campus, ...other];
}

type MatchableRequest = Extract<OpenedAdvisingRequest, { slots: unknown }>;

/**
 * Matching for an opened unclaimed request (§14.6): the Peer Advisers who tutor its Course on its Campus, ranked.
 * Computed on every open and never stored; a person still claims or assigns.
 */
async function matchPeerAdvisers(db: PortalDb, request: MatchableRequest) {
  const { courseCode, campusId } = request;
  const tutors = courseCode && campusId
    ? db.select({ userId: peerAdvisers.userId }).from(peerAdvisers)
      .innerJoin(peerAdviserCourses, and(eq(peerAdviserCourses.userId, peerAdvisers.userId), eq(peerAdviserCourses.courseCode, courseCode)))
      .where(eq(peerAdvisers.campusId, campusId))
    : null;
  const [names, availability, claimed] = tutors ? await db.batch([
    db.select({ userId: users.id, name: users.name }).from(users).where(inArray(users.id, tutors)),
    db.select({ userId: peerAdviserAvailability.userId, weekday: peerAdviserAvailability.weekday, hour: peerAdviserAvailability.hour })
      .from(peerAdviserAvailability).where(inArray(peerAdviserAvailability.userId, tutors)),
    db.select({ userId: advisingRequests.claimedByUserId, count: count() }).from(advisingRequests)
      .where(and(inArray(advisingRequests.claimedByUserId, tutors), inArray(advisingRequests.status, ["pending", "rescheduled"])))
      .groupBy(advisingRequests.claimedByUserId),
  ]) : [[], [], []];
  const claimedCount = new Map(claimed.map(({ userId, count }) => [userId, count]));
  const result = rankPeerAdvisers(
    // The schema's checks keep weekdays at 1-6 and hours at 8-16.
    { courseCode, campusId, timesUnclear: request.timesUnclear, slots: request.slots as HourSlot[] },
    names.map(({ userId }) => ({
      userId, campusId: campusId ?? "", courseCodes: courseCode ? [courseCode] : [],
      availability: availability.filter((slot) => slot.userId === userId) as HourSlot[],
      claimedPendingOrRescheduledCount: claimedCount.get(userId) ?? 0,
    })),
  );
  if (!result.ok) return result;
  const nameOf = new Map(names.map(({ userId, name }) => [userId, name]));
  return { ok: true as const, slotCount: request.slots.length, suggestions: result.suggestions.map((suggestion) => ({ ...suggestion, name: nameOf.get(suggestion.userId) ?? "A Peer Adviser" })) };
}

export type MatchingSuggestions = Awaited<ReturnType<typeof matchPeerAdvisers>>;

/** Everything the live `/portal/scheduler` page shows (§14.10). Everyone but a Peer Adviser or Administrator gets the 404. */
export async function loadScheduler(query: SchedulerQuery) {
  const actor = await requirePeerAdviserPage();
  const db = getDb();
  const filters = filtersFrom(query);
  const requestId = typeof query.request === "string" && query.request ? query.request : null;
  const [found, selected, courseOptions, campusOptions, peerAdviserRows] = await Promise.all([
    findAdvisingRequests(db, actor, filters),
    requestId ? findAdvisingRequest(db, actor, requestId) : null,
    db.select({ code: courses.code, title: courses.title }).from(courses).orderBy(asc(courses.code)),
    db.select({ id: campuses.id, name: campuses.name }).from(campuses).orderBy(asc(campuses.name)),
    db.select({ userId: users.id, name: users.name, campusId: peerAdvisers.campusId }).from(peerAdvisers).innerJoin(users, eq(users.id, peerAdvisers.userId)).orderBy(asc(users.name)),
  ]);
  const matching = selected && "slots" in selected && selected.claimant === null ? await matchPeerAdvisers(db, selected) : null;
  return {
    viewer: { userId: actor.user.id, isPeerAdviser: actor.isPeerAdviser, isAdministrator: actor.isAdministrator },
    filters,
    options: { courses: courseOptions, campuses: campusOptions, claimants: peerAdviserRows.map(({ userId, name }) => ({ userId, name })) },
    assignees: actor.isAdministrator && selected ? assigneesFor(selected, peerAdviserRows, matching) : [],
    requests: found?.requests ?? [],
    hasMore: found?.hasMore ?? false,
    filterError: found ? null : LIST_FILTER_ERROR,
    requestId,
    selected,
    matching,
  };
}

export type SchedulerData = Awaited<ReturnType<typeof loadScheduler>>;
