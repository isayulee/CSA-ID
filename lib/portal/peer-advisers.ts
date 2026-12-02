import "server-only";
import { and, asc, eq, exists, inArray, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { isAdministrator, type Actor } from "@/lib/admin";
import { adminAuditLog, advisingRequests, campuses, courses, peerAdvisers, projectMembers, taskAssignees, users } from "@/lib/db/schema";
import { portalFail, type PortalAdminDeps, type PortalDb, type PortalResult } from "./access";
import { auditColumns } from "./audit";
import { constraintFailed } from "./batch";

const userId = z.string().min(1).max(64);
const campusId = z.string().min(2).max(32);
const reason = z.string().trim().min(1).max(1000);

const approveInput = z.object({ userId, campusId });
const revokeInput = z.object({ userId, reason });
export const campusInput = z.object({ userId, campusId });
// Clearing the flag needs a reason (§14.2); granting it takes none.
const studentAssistantInput = z.discriminatedUnion("studentAssistant", [
  z.object({ userId, studentAssistant: z.literal(true) }),
  z.object({ userId, studentAssistant: z.literal(false), reason }),
]);

const UNAUTHORIZED = portalFail(401, "Unauthorized");
const NOT_A_PEER_ADVISER = portalFail(404, "This User is not a Peer Adviser");
const OK = { status: 200, body: { ok: true } };

async function loadUser(db: PortalDb, id: string) {
  const [user] = await db.select({ id: users.id, email: users.email }).from(users).where(eq(users.id, id)).limit(1);
  return user ?? null;
}

export async function loadCampus(db: PortalDb, id: string) {
  const [campus] = await db.select().from(campuses).where(eq(campuses.id, id)).limit(1);
  return campus ?? null;
}

async function loadPeerAdviser(db: PortalDb, id: string) {
  const [row] = await db.select({ userId: peerAdvisers.userId, campusId: peerAdvisers.campusId, email: users.email })
    .from(peerAdvisers).innerJoin(users, eq(users.id, peerAdvisers.userId)).where(eq(peerAdvisers.userId, id)).limit(1);
  return row ?? null;
}

const peerAdviserRow = (id: string) => eq(peerAdvisers.userId, id);
const stillApproved = (db: PortalDb, id: string) => exists(db.select({ userId: peerAdvisers.userId }).from(peerAdvisers).where(peerAdviserRow(id)));

const caseless = (column: typeof users.name | typeof campuses.name) => sql`${column} collate nocase`;

type ApprovalsUser = { id: string; name: string; email: string };

/** What the Peer Adviser approvals screen shows (§14.10). */
export type PeerAdviserApprovals = {
  /** Every User who isn't a Peer Adviser yet. */
  unapprovedUsers: ApprovalsUser[];
  advisers: (ApprovalsUser & { campusId: string; officerPosition: string | null; officerOrder: number | null; studentAssistant: boolean })[];
  campuses: { id: string; name: string }[];
  /** The shared Course list, for editing, merging and deleting Courses. */
  courses: { code: string; title: string }[];
};

/** The Peer Adviser approvals screen's data, each list by name. Administrators only. */
export async function listPeerAdviserApprovals({ db, adminSubs }: PortalAdminDeps, actor: Actor):
  Promise<{ status: 401; body: { error: string } } | { status: 200; body: PeerAdviserApprovals }> {
  if (!isAdministrator(actor, adminSubs)) return { status: 401, body: { error: "Unauthorized" } };
  const person = { id: users.id, name: users.name, email: users.email };
  const [campusRows, unapprovedUsers, advisers, courseRows] = await Promise.all([
    db.select({ id: campuses.id, name: campuses.name }).from(campuses).orderBy(caseless(campuses.name)),
    db.select(person).from(users).leftJoin(peerAdvisers, eq(peerAdvisers.userId, users.id))
      .where(isNull(peerAdvisers.userId)).orderBy(caseless(users.name), users.email),
    db.select({ ...person, campusId: peerAdvisers.campusId, officerPosition: peerAdvisers.officerPosition, officerOrder: peerAdvisers.officerOrder, studentAssistant: peerAdvisers.studentAssistant })
      .from(peerAdvisers).innerJoin(users, eq(users.id, peerAdvisers.userId)).orderBy(caseless(users.name), users.email),
    db.select({ code: courses.code, title: courses.title }).from(courses).orderBy(asc(courses.code)),
  ]);
  return { status: 200, body: { campuses: campusRows, unapprovedUsers, advisers, courses: courseRows } };
}

/** Approves a User as a Peer Adviser on a Campus: the `peer_advisers` row and its audit entry in one batch (§14.2). */
export async function approvePeerAdviser({ db, adminSubs }: PortalAdminDeps, actor: Actor, raw: unknown): Promise<PortalResult> {
  if (!isAdministrator(actor, adminSubs)) return UNAUTHORIZED;
  const parsed = approveInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, "Choose a User and a Campus");
  const [user, campus, existing] = await Promise.all([loadUser(db, parsed.data.userId), loadCampus(db, parsed.data.campusId), loadPeerAdviser(db, parsed.data.userId)]);
  if (!user) return portalFail(404, "User not found");
  if (!campus) return portalFail(400, "Choose a Campus from the list");
  const ALREADY = portalFail(409, "This User is already a Peer Adviser");
  if (existing) return ALREADY;
  try {
    // A racing second approval fails on the primary key, and the batch rolls its audit entry back with it.
    await db.batch([
      db.insert(peerAdvisers).values({ userId: user.id, campusId: campus.id }),
      db.insert(adminAuditLog).values({ id: crypto.randomUUID(), actorGoogleSub: actor.googleSub, action: "approve_peer_adviser", targetType: "user", targetId: user.id, targetLabel: `${user.email} · ${campus.name}`.slice(0, 128) }),
    ]);
  } catch (error) {
    if (constraintFailed(error, "UNIQUE")) return ALREADY;
    throw error;
  }
  return OK;
}

/**
 * Revokes a Peer Adviser in one batch (§14.2): the audit entry with its reason,
 * giving back their `pending` and `rescheduled` Advising Requests, removing them
 * from every Task's assignees and every Project's members (their Tasks stay), then deleting
 * the `peer_advisers` row, which cascades to their courses taught and
 * Availability. Every statement is conditional on that row, so a racing second
 * revocation writes nothing.
 */
export async function revokePeerAdviser({ db, adminSubs }: PortalAdminDeps, actor: Actor, raw: unknown): Promise<PortalResult> {
  if (!isAdministrator(actor, adminSubs)) return UNAUTHORIZED;
  const parsed = revokeInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, "Choose a Peer Adviser and give a reason of 1 to 1000 characters");
  const target = await loadPeerAdviser(db, parsed.data.userId);
  if (!target) return NOT_A_PEER_ADVISER;
  const [entry] = await db.batch([
    db.insert(adminAuditLog).select(db.select(auditColumns({ actorGoogleSub: actor.googleSub, action: "revoke_peer_adviser", targetType: "user", targetId: target.userId, targetLabel: target.email, reason: parsed.data.reason }))
      .from(peerAdvisers).where(peerAdviserRow(target.userId))),
    db.update(advisingRequests).set({ claimedByUserId: null, claimedAt: null, updatedAt: Math.floor(Date.now() / 1000) }).where(and(
      eq(advisingRequests.claimedByUserId, target.userId),
      inArray(advisingRequests.status, ["pending", "rescheduled"]),
      stillApproved(db, target.userId),
    )),
    db.delete(taskAssignees).where(and(eq(taskAssignees.userId, target.userId), stillApproved(db, target.userId))),
    db.delete(projectMembers).where(and(eq(projectMembers.userId, target.userId), stillApproved(db, target.userId))),
    db.delete(peerAdvisers).where(peerAdviserRow(target.userId)),
  ]);
  if (!entry.meta.changes) return NOT_A_PEER_ADVISER;
  return OK;
}

/** Moves a Peer Adviser to another Campus, with its audit entry in the same batch. */
export async function updatePeerAdviserCampus({ db, adminSubs }: PortalAdminDeps, actor: Actor, raw: unknown): Promise<PortalResult> {
  if (!isAdministrator(actor, adminSubs)) return UNAUTHORIZED;
  const parsed = campusInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, "Choose a Peer Adviser and a Campus");
  const [target, campus] = await Promise.all([loadPeerAdviser(db, parsed.data.userId), loadCampus(db, parsed.data.campusId)]);
  if (!target) return NOT_A_PEER_ADVISER;
  if (!campus) return portalFail(400, "Choose a Campus from the list");
  const changesCampus = and(peerAdviserRow(target.userId), ne(peerAdvisers.campusId, campus.id));
  await db.batch([
    db.insert(adminAuditLog).select(db.select(auditColumns({ actorGoogleSub: actor.googleSub, action: "update_peer_adviser", targetType: "user", targetId: target.userId, targetLabel: `${target.email} · Campus: ${campus.name}` }))
      .from(peerAdvisers).where(changesCampus)),
    db.update(peerAdvisers).set({ campusId: campus.id }).where(changesCampus),
  ]);
  return OK;
}

const officerInput = z.union([
  z.object({ userId, officerPosition: z.string().trim().min(1).max(64), officerOrder: z.number().int().min(1).max(99) }),
  z.object({ userId, officerPosition: z.null(), officerOrder: z.null() }),
]);

/**
 * Sets or clears a Peer Adviser's Officer position and Directory order, with its
 * audit entry in the same batch. Both are set together or cleared together, as
 * the `peer_advisers` check requires. A request that changes nothing writes nothing.
 */
export async function updatePeerAdviserOfficer({ db, adminSubs }: PortalAdminDeps, actor: Actor, raw: unknown): Promise<PortalResult> {
  if (!isAdministrator(actor, adminSubs)) return UNAUTHORIZED;
  const parsed = officerInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, "Give an Officer position of 1 to 64 characters and a Directory order from 1 to 99, or clear both");
  const { officerPosition, officerOrder } = parsed.data;
  const target = await loadPeerAdviser(db, parsed.data.userId);
  if (!target) return NOT_A_PEER_ADVISER;
  const changesOfficer = and(peerAdviserRow(target.userId),
    sql`(${peerAdvisers.officerPosition} is not ${officerPosition} or ${peerAdvisers.officerOrder} is not ${officerOrder})`);
  const label = officerPosition === null ? "Officer position cleared" : `Officer: ${officerPosition} (#${officerOrder})`;
  await db.batch([
    db.insert(adminAuditLog).select(db.select(auditColumns({ actorGoogleSub: actor.googleSub, action: "update_peer_adviser", targetType: "user", targetId: target.userId, targetLabel: `${target.email} · ${label}` }))
      .from(peerAdvisers).where(changesOfficer)),
    db.update(peerAdvisers).set({ officerPosition, officerOrder }).where(changesOfficer),
  ]);
  return OK;
}

/**
 * Sets or clears a Peer Adviser's Student Assistant flag (§15), with its audit
 * entry in the same batch. Both statements are conditional on the flag
 * changing, so a repeat or racing request writes nothing.
 */
export async function setStudentAssistant({ db, adminSubs }: PortalAdminDeps, actor: Actor, raw: unknown): Promise<PortalResult> {
  if (!isAdministrator(actor, adminSubs)) return UNAUTHORIZED;
  const parsed = studentAssistantInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, "Choose a Peer Adviser, and give a reason of 1 to 1000 characters to clear Student Assistant");
  const target = await loadPeerAdviser(db, parsed.data.userId);
  if (!target) return NOT_A_PEER_ADVISER;
  const { studentAssistant } = parsed.data;
  const auditReason = "reason" in parsed.data ? parsed.data.reason : null;
  const changesFlag = and(peerAdviserRow(target.userId), ne(peerAdvisers.studentAssistant, studentAssistant));
  await db.batch([
    db.insert(adminAuditLog).select(db.select(auditColumns({ actorGoogleSub: actor.googleSub, action: "update_peer_adviser", targetType: "user", targetId: target.userId, targetLabel: `Student Assistant: ${studentAssistant ? "on" : "off"}`, reason: auditReason }))
      .from(peerAdvisers).where(changesFlag)),
    db.update(peerAdvisers).set({ studentAssistant }).where(changesFlag),
  ]);
  return OK;
}
