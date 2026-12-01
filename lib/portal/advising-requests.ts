import "server-only";
import { and, asc, desc, eq, exists, inArray, isNull, lt, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { isAdministrator, type Actor } from "@/lib/admin";
import { adminAuditLog, adviseeContacts, advisingNotes, advisingRequests, advisingRequestSlots, campuses, peerAdviserAvailability, peerAdviserCourses, peerAdvisers, users } from "@/lib/db/schema";
import { portalFail, type PortalActor, type PortalAdminDeps, type PortalDb, type PortalResult } from "./access";
import { auditColumns } from "./audit";
import { chunk } from "./batch";
import { firstIssue, isoDate } from "./input";

// The server side of the Peer Advising Scheduler (§14.2, §14.10): reading, claiming, giving back,
// updating, noting and assigning Advising Requests.

type AdvisingRequest = typeof advisingRequests.$inferSelect;
const STATUSES = advisingRequests.status.enumValues;

/**
 * What a viewer may see of one request (§14.2). `full` is the claimant or an Administrator; `open` is any
 * Peer Adviser on an unclaimed request; `claimed` is a Peer Adviser looking at someone else's request.
 */
type Access = "full" | "open" | "claimed";

function accessTo(actor: PortalActor, claimedByUserId: string | null): Access {
  if (actor.isAdministrator || claimedByUserId === actor.user.id) return "full";
  return claimedByUserId === null ? "open" : "claimed";
}

const columns = {
  id: advisingRequests.id,
  submittedAt: advisingRequests.submittedAt,
  status: advisingRequests.status,
  courseCode: advisingRequests.courseCode,
  courseText: advisingRequests.courseText,
  campusId: advisingRequests.campusId,
  campusText: advisingRequests.campusText,
  topic: advisingRequests.topic,
  attendeeCount: advisingRequests.attendeeCount,
  availableDayText: advisingRequests.availableDayText,
  availableTimeText: advisingRequests.availableTimeText,
  timesUnclear: advisingRequests.timesUnclear,
  claimedByUserId: advisingRequests.claimedByUserId,
  claimantName: users.name,
  claimedAt: advisingRequests.claimedAt,
  scheduledOn: advisingRequests.scheduledOn,
  scheduledStart: advisingRequests.scheduledStart,
  sheetPeerAdviser: advisingRequests.sheetPeerAdviser,
  sheetRemarks: advisingRequests.sheetRemarks,
};
const selectRequests = (db: PortalDb) =>
  db.select(columns).from(advisingRequests).leftJoin(users, eq(users.id, advisingRequests.claimedByUserId));
type Row = Awaited<ReturnType<typeof selectRequests>>[number];

// One request cut down to what each kind of access allows; each view adds to the one before it.
const claimedView = (row: Row) => ({
  access: "claimed" as const, id: row.id, status: row.status, courseCode: row.courseCode, courseText: row.courseText,
  campusId: row.campusId, campusText: row.campusText,
  claimant: row.claimedByUserId === null ? null : { userId: row.claimedByUserId, name: row.claimantName },
});
const openView = (row: Row) => ({
  ...claimedView(row), access: "open" as const, submittedAt: row.submittedAt, topic: row.topic, attendeeCount: row.attendeeCount,
  availableDayText: row.availableDayText, availableTimeText: row.availableTimeText, timesUnclear: row.timesUnclear,
});
const fullView = (row: Row) => ({
  ...openView(row), access: "full" as const, claimedAt: row.claimedAt, scheduledOn: row.scheduledOn, scheduledStart: row.scheduledStart,
  sheetPeerAdviser: row.sheetPeerAdviser, sheetRemarks: row.sheetRemarks,
});

/** One request cut down to what `access` allows. */
function shape(row: Row, access: Access) {
  if (access === "claimed") return claimedView(row);
  return access === "open" ? openView(row) : fullView(row);
}

const LIST_LIMIT = 100;

/** The sheet includes only request fields and Availability matches the viewer may see. */
export async function loadScheduler(db: PortalDb, actor: PortalActor) {
  const [rows, campusRows, availability] = await db.batch([
    selectRequests(db).orderBy(desc(advisingRequests.submittedAt), asc(advisingRequests.id)).limit(LIST_LIMIT + 1),
    db.select({ id: campuses.id, name: campuses.name }).from(campuses).orderBy(asc(campuses.name)),
    db.select({
      id: peerAdvisers.userId, name: users.name, campus: peerAdvisers.campusId,
      course: peerAdviserCourses.courseCode, weekday: peerAdviserAvailability.weekday, hour: peerAdviserAvailability.hour,
    }).from(peerAdviserCourses)
      .innerJoin(peerAdvisers, eq(peerAdvisers.userId, peerAdviserCourses.userId))
      .innerJoin(users, eq(users.id, peerAdvisers.userId))
      .innerJoin(peerAdviserAvailability, eq(peerAdviserAvailability.userId, peerAdvisers.userId)),
  ]);
  const visibleRows = rows.slice(0, LIST_LIMIT);
  const visibleIds = visibleRows.filter((row) => accessTo(actor, row.claimedByUserId) !== "claimed").map(({ id }) => id);
  const slots = visibleIds.length ? await db.select({
    id: advisingRequestSlots.requestId, weekday: advisingRequestSlots.weekday, hour: advisingRequestSlots.hour,
  }).from(advisingRequestSlots).where(inArray(advisingRequestSlots.requestId, visibleIds))
    .orderBy(asc(advisingRequestSlots.weekday), asc(advisingRequestSlots.hour)) : [];
  const campusNames = new Map(campusRows.map(({ id, name }) => [id, name]));
  const requests = visibleRows.map((row) => {
    const restricted = accessTo(actor, row.claimedByUserId) === "claimed";
    const date = restricted ? null : row.scheduledOn;
    const time = restricted ? null : row.scheduledStart;
    const requestedSlots = restricted ? [] : date && time
      ? [{ weekday: new Date(`${date}T00:00:00Z`).getUTCDay(), hour: Number(time.slice(0, 2)) }]
      : row.timesUnclear ? [] : slots.filter(({ id }) => id === row.id);
    const slotKeys = new Set(requestedSlots.map(({ weekday, hour }) => `${weekday - 1}-${hour}`));
    const matches = new Map<string, { id: string; name: string; slots: string[] }>();
    if (slotKeys.size && row.courseCode && row.campusId) {
      for (const adviser of availability) {
        if (adviser.campus !== row.campusId || adviser.course !== row.courseCode) continue;
        const slot = `${adviser.weekday - 1}-${adviser.hour}`;
        if (!slotKeys.has(slot)) continue;
        const match = matches.get(adviser.id) ?? { id: adviser.id, name: adviser.name, slots: [] };
        match.slots.push(slot);
        matches.set(adviser.id, match);
      }
    }
    return {
      id: row.id,
      course: row.courseCode ?? row.courseText,
      campus: (row.campusId && campusNames.get(row.campusId)) || row.campusText,
      topic: restricted ? (row.claimantName ? `Claimed by ${row.claimantName}` : "Claimed request") : row.topic || "Advising Request",
      sheet: date || restricted ? "schedule" as const : "plan-ahead" as const,
      status: row.status,
      date: date ?? "",
      time: time ?? "",
      slots: [...slotKeys],
      restricted,
      matches: [...matches.values()].sort((a, b) => b.slots.length - a.slots.length || a.name.localeCompare(b.name)),
    };
  });
  return {
    requests,
    courseOptions: [...new Set(requests.map(({ course }) => course).filter(Boolean))].sort(),
    campusOptions: [...new Set([...campusNames.values(), ...requests.map(({ campus }) => campus).filter(Boolean)])].sort(),
    hasMore: rows.length > LIST_LIMIT,
  };
}

const listQuery = z.object({
  status: z.enum(STATUSES).optional(),
  course: z.string().min(1).max(32).optional(),
  campus: z.string().min(1).max(32).optional(),
  // "me", "none" (unclaimed), or a claimant's User ID.
  claimant: z.string().min(1).max(64).optional(),
  // Pages back by `submittedAt`: pass the oldest `submittedAt` from the previous page.
  before: z.coerce.number().int().positive().optional(),
});

/** One request as a viewer may see it in the list. */
export type ListedAdvisingRequest = ReturnType<typeof shape>;
export const LIST_FILTER_ERROR = "Filter by a status, Course, campus or claimant";

/** `GET /api/portal/advising-requests`: newest first, filterable by status, Course, campus and claimant. */
export async function listAdvisingRequests(db: PortalDb, actor: PortalActor, url: URL): Promise<PortalResult> {
  const found = await findAdvisingRequests(db, actor, Object.fromEntries(url.searchParams));
  return found ? { status: 200, body: found } : portalFail(400, LIST_FILTER_ERROR);
}

/** The requests matching `query`, or null when a filter isn't a valid choice. Shared by the endpoint and the Scheduler page. */
export async function findAdvisingRequests(db: PortalDb, actor: PortalActor, query: Record<string, string>) {
  const parsed = listQuery.safeParse(query);
  if (!parsed.success) return null;
  const { status, course, campus, claimant, before } = parsed.data;
  const conditions: (SQL | undefined)[] = [
    status ? eq(advisingRequests.status, status) : undefined,
    course ? eq(advisingRequests.courseCode, course) : undefined,
    campus ? eq(advisingRequests.campusId, campus) : undefined,
    claimant === "none" ? isNull(advisingRequests.claimedByUserId)
      : claimant ? eq(advisingRequests.claimedByUserId, claimant === "me" ? actor.user.id : claimant) : undefined,
    before === undefined ? undefined : lt(advisingRequests.submittedAt, before),
  ];
  const rows = await selectRequests(db).where(and(...conditions))
    .orderBy(desc(advisingRequests.submittedAt), asc(advisingRequests.id)).limit(LIST_LIMIT + 1);
  return { requests: rows.slice(0, LIST_LIMIT).map((row) => shape(row, accessTo(actor, row.claimedByUserId))), hasMore: rows.length > LIST_LIMIT };
}

const REQUEST_NOT_FOUND = portalFail(404, "Advising Request not found");

/**
 * `GET /api/portal/advising-requests/[id]`. The advisee's contact and the notes go only to the claimant and
 * Administrators; the free-time slots to anyone who may see the times.
 */
export async function readAdvisingRequest(db: PortalDb, actor: PortalActor, id: string): Promise<PortalResult> {
  const request = await findAdvisingRequest(db, actor, id);
  return request ? { status: 200, body: { request } } : REQUEST_NOT_FOUND;
}

/** One request as `readAdvisingRequest` gives it. */
export type OpenedAdvisingRequest = NonNullable<Awaited<ReturnType<typeof findAdvisingRequest>>>;

/** One request cut down to what the actor may see, or null when it doesn't exist. Shared by the endpoint and the Scheduler page. */
export async function findAdvisingRequest(db: PortalDb, actor: PortalActor, id: string) {
  const [row] = await selectRequests(db).where(eq(advisingRequests.id, id)).limit(1);
  if (!row) return null;
  const access = accessTo(actor, row.claimedByUserId);
  if (access === "claimed") return claimedView(row);
  const slots = await db.select({ weekday: advisingRequestSlots.weekday, onDate: advisingRequestSlots.onDate, hour: advisingRequestSlots.hour })
    .from(advisingRequestSlots).where(eq(advisingRequestSlots.requestId, id))
    .orderBy(asc(advisingRequestSlots.onDate), asc(advisingRequestSlots.weekday), asc(advisingRequestSlots.hour));
  if (access === "open") return { ...openView(row), slots };
  const [[contact], notes] = await db.batch([
    db.select({ fullName: adviseeContacts.fullName, studentNumber: adviseeContacts.studentNumber, programYear: adviseeContacts.programYear, email: adviseeContacts.email, cardinalMail: adviseeContacts.cardinalMail })
      .from(adviseeContacts).where(eq(adviseeContacts.requestId, id)),
    db.select({ id: advisingNotes.id, body: advisingNotes.body, authorUserId: advisingNotes.authorUserId, authorName: users.name, createdAt: advisingNotes.createdAt })
      .from(advisingNotes).leftJoin(users, eq(users.id, advisingNotes.authorUserId))
      .where(eq(advisingNotes.requestId, id)).orderBy(asc(advisingNotes.createdAt), asc(advisingNotes.id)),
  ]);
  return { ...fullView(row), slots, contact: contact ?? null, notes };
}

const now = () => Math.floor(Date.now() / 1000);
const requestId = z.string().min(1).max(64);
const hour = z.number().int().min(8, "Slots run from 08:00").max(16, "The last slot starts at 16:00");

/** A weekly slot gives its weekday; a dated slot gives its date, and its weekday comes from the date. Sundays are refused. */
const slotInput = z.union([
  z.object({ weekday: z.number().int().min(1).max(6), hour }).strict().transform((slot) => ({ ...slot, onDate: "" })),
  z.object({ onDate: isoDate, hour }).strict().transform((slot) => ({ weekday: new Date(`${slot.onDate}T00:00:00Z`).getUTCDay(), ...slot })),
]).refine((slot) => slot.weekday !== 0, "Slots run Monday to Saturday");

const claimInput = z.object({ requestId });
const noteInput = z.object({ requestId, body: z.string().trim().min(1, "Write a note").max(2000, "Notes are at most 2000 characters") });
const assignInput = z.object({ requestId, userId: z.string().min(1).max(64) });
const updateInput = z.object({
  requestId,
  status: z.enum(STATUSES).optional(),
  // null clears the schedule; a start time needs a date (§14.3).
  schedule: z.object({ on: isoDate, start: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "Give the start as HH:MM").nullable() }).nullable().optional(),
  // Replaces every slot and clears "times unclear" (§14.5).
  slots: z.array(slotInput).min(1, "Pick at least one slot").max(100).optional(),
}).refine((input) => input.status !== undefined || input.schedule !== undefined || input.slots !== undefined, "Change the status, schedule or slots");

const NOT_YOURS = portalFail(403, "Only the Peer Adviser who claimed this request, or an Administrator, can change it");
const CHANGED = portalFail(409, "This request changed while you were editing it. Reload and try again.");
const OK = { status: 200, body: { ok: true } };

async function loadClaimant(db: PortalDb, id: string) {
  const [row] = await db.select({ claimedByUserId: advisingRequests.claimedByUserId }).from(advisingRequests).where(eq(advisingRequests.id, id)).limit(1);
  return row ?? null;
}

/** The request when the actor may change it: its claimant, or any request for an Administrator (§14.2). */
const editable = (actor: PortalActor, id: string) =>
  actor.isAdministrator ? eq(advisingRequests.id, id) : and(eq(advisingRequests.id, id), eq(advisingRequests.claimedByUserId, actor.user.id));
const editableExists = (db: PortalDb, actor: PortalActor, id: string) =>
  exists(db.select({ id: advisingRequests.id }).from(advisingRequests).where(editable(actor, id)));

/** Checks before writing, so the answer can say why; the writes check again, so a racing change can't slip through. */
async function checkEditable(db: PortalDb, actor: PortalActor, id: string) {
  const request = await loadClaimant(db, id);
  if (!request) return REQUEST_NOT_FOUND;
  if (accessTo(actor, request.claimedByUserId) !== "full") return NOT_YOURS;
  return null;
}

/**
 * Claims an unclaimed request as one guarded update (§14.2), so two Peer Advisers claiming at once produce
 * one winner. Claiming a request you already hold succeeds and changes nothing.
 */
export async function claimAdvisingRequest(db: PortalDb, actor: PortalActor, raw: unknown): Promise<PortalResult> {
  if (!actor.isPeerAdviser) return portalFail(403, "Only Peer Advisers claim Advising Requests; an Administrator assigns them");
  const parsed = claimInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, "Choose an Advising Request");
  const id = parsed.data.requestId;
  const at = now();
  const result = await db.update(advisingRequests).set({ claimedByUserId: actor.user.id, claimedAt: at, updatedAt: at }).where(and(
    eq(advisingRequests.id, id),
    isNull(advisingRequests.claimedByUserId),
    exists(db.select({ userId: peerAdvisers.userId }).from(peerAdvisers).where(eq(peerAdvisers.userId, actor.user.id))),
  ));
  if (result.meta.changes) return OK;
  const request = await loadClaimant(db, id);
  if (!request) return REQUEST_NOT_FOUND;
  if (request.claimedByUserId === actor.user.id) return OK;
  return portalFail(409, "Another Peer Adviser already claimed this request");
}

/** Gives a claimed request back, only where the claimant is the Session User (§14.2). */
export async function giveBackAdvisingRequest(db: PortalDb, actor: PortalActor, raw: unknown): Promise<PortalResult> {
  const parsed = claimInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, "Choose an Advising Request");
  const id = parsed.data.requestId;
  const result = await db.update(advisingRequests).set({ claimedByUserId: null, claimedAt: null, updatedAt: now() })
    .where(and(eq(advisingRequests.id, id), eq(advisingRequests.claimedByUserId, actor.user.id)));
  if (result.meta.changes) return OK;
  const request = await loadClaimant(db, id);
  if (!request) return REQUEST_NOT_FOUND;
  return portalFail(403, "Only the Peer Adviser who claimed this request can give it back");
}

/** Sets the status, the schedule, or the slots of a request the actor may change, in one batch. */
export async function updateAdvisingRequest(db: PortalDb, actor: PortalActor, raw: unknown): Promise<PortalResult> {
  const parsed = updateInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, firstIssue(parsed.error));
  const { requestId: id, status, schedule, slots } = parsed.data;
  const refused = await checkEditable(db, actor, id);
  if (refused) return refused;

  const changes: Partial<AdvisingRequest> & { updatedAt: number } = { updatedAt: now() };
  if (status !== undefined) changes.status = status;
  if (schedule !== undefined) Object.assign(changes, { scheduledOn: schedule?.on ?? null, scheduledStart: schedule?.start ?? null });
  if (slots !== undefined) changes.timesUnclear = false;
  const unique = slots && [...new Map(slots.map((slot) => [`${slot.weekday} ${slot.onDate} ${slot.hour}`, slot])).values()];
  const [updated] = await db.batch([
    db.update(advisingRequests).set(changes).where(editable(actor, id)),
    ...(unique ? [
      db.delete(advisingRequestSlots).where(and(eq(advisingRequestSlots.requestId, id), editableExists(db, actor, id))),
      // D1 binds at most 100 parameters per statement: 3 per slot plus the request's conditions.
      ...chunk(unique, 25).map((part) => db.insert(advisingRequestSlots).select(db.select({
        requestId: advisingRequests.id,
        weekday: sql<number>`slot.column1`.as("weekday"),
        onDate: sql<string>`slot.column2`.as("on_date"),
        hour: sql<number>`slot.column3`.as("hour"),
      }).from(advisingRequests)
        .innerJoin(sql`(values ${sql.join(part.map((slot) => sql`(${slot.weekday}, ${slot.onDate}, ${slot.hour})`), sql`, `)}) as slot`, sql`true`)
        .where(editable(actor, id)))),
    ] : []),
  ]);
  return updated.meta.changes ? OK : CHANGED;
}

/** Adds a note to a request the actor may change. Notes are append-only (§14.3). */
export async function addAdvisingNote(db: PortalDb, actor: PortalActor, raw: unknown): Promise<PortalResult> {
  const parsed = noteInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, firstIssue(parsed.error));
  const { requestId: id, body } = parsed.data;
  const refused = await checkEditable(db, actor, id);
  if (refused) return refused;
  const noteId = crypto.randomUUID();
  const result = await db.insert(advisingNotes).select(db.select({
    id: sql<string>`${noteId}`.as("id"),
    requestId: advisingRequests.id,
    authorUserId: sql<string>`${actor.user.id}`.as("author_user_id"),
    body: sql<string>`${body}`.as("body"),
    createdAt: sql<number>`unixepoch()`.as("created_at"),
  }).from(advisingRequests).where(editable(actor, id)));
  return result.meta.changes ? { status: 200, body: { noteId } } : CHANGED;
}

/**
 * Assigns a request to a Peer Adviser, replacing any claimant, with its audit entry in the same batch (§14.2).
 * Both statements require the target's `peer_advisers` row, so a racing revocation writes neither.
 */
export async function assignAdvisingRequest({ db, adminSubs }: PortalAdminDeps, actor: Actor, raw: unknown): Promise<PortalResult> {
  if (!isAdministrator(actor, adminSubs)) return portalFail(401, "Unauthorized");
  const parsed = assignInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, "Choose an Advising Request and a Peer Adviser");
  const { requestId: id, userId } = parsed.data;
  const [[request], [target]] = await db.batch([
    db.select({ courseCode: advisingRequests.courseCode, courseText: advisingRequests.courseText }).from(advisingRequests).where(eq(advisingRequests.id, id)).limit(1),
    db.select({ email: users.email }).from(peerAdvisers).innerJoin(users, eq(users.id, peerAdvisers.userId)).where(eq(peerAdvisers.userId, userId)).limit(1),
  ]);
  if (!request) return REQUEST_NOT_FOUND;
  if (!target) return portalFail(404, "This User is not a Peer Adviser");
  const targetIsPeerAdviser = exists(db.select({ userId: peerAdvisers.userId }).from(peerAdvisers).where(eq(peerAdvisers.userId, userId)));
  const at = now();
  const [audit] = await db.batch([
    db.insert(adminAuditLog).select(db.select(auditColumns({
      actorGoogleSub: actor.googleSub, action: "assign_advising_request", targetType: "advising_request", targetId: id,
      targetLabel: `${request.courseCode ?? request.courseText} · ${target.email}`,
    })).from(advisingRequests).where(and(eq(advisingRequests.id, id), targetIsPeerAdviser))),
    db.update(advisingRequests).set({ claimedByUserId: userId, claimedAt: at, updatedAt: at }).where(and(eq(advisingRequests.id, id), targetIsPeerAdviser)),
  ]);
  return audit.meta.changes ? OK : portalFail(404, "This User is not a Peer Adviser");
}
