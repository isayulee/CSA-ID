import "server-only";
import { and, asc, eq, inArray, isNull, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { isAdministrator, type Actor } from "@/lib/admin";
import { adminAuditLog, boardColumns, boards, peerAdvisers, projectMembers, projects, taskAssignees, tasks, users } from "@/lib/db/schema";
import { auditColumns } from "./audit";
import { portalFail, type PortalActor, type PortalAdminDeps, type PortalDb, type PortalResult } from "./access";
import { inIds } from "./batch";
import { firstIssue } from "./input";
import { POSITION_GAP } from "./positions";

// Administrator Project management (§15.1, §15.2, §15.7). Each write and its audit entry go in one batch.

export async function loadProjectManagement(db: PortalDb, actor: PortalActor) {
  if (!actor.isAdministrator) return null;
  const [candidates, members] = await Promise.all([
    db.select({ userId: users.id, name: users.name }).from(peerAdvisers)
      .innerJoin(users, eq(users.id, peerAdvisers.userId)).orderBy(asc(users.name), asc(users.id)),
    db.select({ projectId: projectMembers.projectId, userId: projectMembers.userId }).from(projectMembers)
      .innerJoin(projects, eq(projects.id, projectMembers.projectId))
      .where(and(isNull(projects.archivedAt), isNull(projects.defaultKey)))
      .orderBy(asc(projectMembers.userId)),
  ]);
  const membersByProject = new Map<string, string[]>();
  for (const { projectId, userId } of members) {
    const memberIds = membersByProject.get(projectId) ?? [];
    memberIds.push(userId);
    membersByProject.set(projectId, memberIds);
  }
  return { candidates, membersByProject };
}

const UNAUTHORIZED = portalFail(401, "Unauthorized");
const NOT_FOUND = portalFail(404, "Not found");
const OK = { status: 200, body: { ok: true } } satisfies PortalResult;

/** Most member IDs one request may name; a 16 KiB body holds this many with room to spare. */
export const MAX_PROJECT_MEMBERS = 300;

const projectIdInput = z.string().min(1).max(64);
const projectName = z.string().trim().min(1, "Name the Project").max(64, "Keep the Project name to 64 characters");
const memberIdsInput = z.array(z.string().min(1).max(64)).max(MAX_PROJECT_MEMBERS, `Pick at most ${MAX_PROJECT_MEMBERS} members`)
  .transform((ids) => [...new Set(ids)]);

const createInput = z.object({ name: projectName, memberIds: memberIdsInput });
const renameInput = z.object({ projectId: projectIdInput, name: projectName });
const archiveInput = z.object({ projectId: projectIdInput });
const membersInput = z.object({ projectId: projectIdInput, memberIds: memberIdsInput });


const NOT_PEER_ADVISERS = portalFail(400, "Only Peer Advisers can be Project members");

/** True when every ID belongs to a Peer Adviser (§15.1). The writes filter on `peer_advisers` again inside the batch. */
async function allPeerAdvisers(db: PortalDb, userIds: string[]) {
  if (userIds.length === 0) return true;
  const [row] = await db.select({ count: sql<number>`count(*)` }).from(peerAdvisers).where(inIds(peerAdvisers.userId, userIds));
  return row.count === userIds.length;
}

/** Adds the Peer Advisers among `memberIds` to the Project, skipping those already in it. */
const insertMembers = (db: PortalDb, projectId: string, memberIds: string[], where?: SQL) =>
  db.insert(projectMembers).select(db.select({ projectId: sql<string>`${projectId}`.as("project_id"), userId: peerAdvisers.userId, addedAt: sql<number>`unixepoch()`.as("added_at") })
    .from(peerAdvisers).where(and(inIds(peerAdvisers.userId, memberIds), where))).onConflictDoNothing();

/** Matches the Project while it is open, that is not archived. */
const openProject = (projectId: string) => and(eq(projects.id, projectId), isNull(projects.archivedAt));
/** Matches the Project while it is an open custom Project: the only kind whose archive state and members change. */
const openCustomProject = (projectId: string) => and(openProject(projectId), isNull(projects.defaultKey));

const STALE_PROJECT = portalFail(409, "That Project changed; reload and try again");

/**
 * Re-reads the Project to explain why a guarded write changed nothing: it is gone, archived, or a
 * default Project, which gets `defaultProjectRefusal`.
 */
async function explainUnchangedProject(db: PortalDb, projectId: string, defaultProjectRefusal = STALE_PROJECT) {
  const [row] = await db.select({ defaultKey: projects.defaultKey, archivedAt: projects.archivedAt }).from(projects).where(eq(projects.id, projectId)).limit(1);
  if (!row) return NOT_FOUND;
  if (row.archivedAt !== null) return portalFail(409, "That Project is archived");
  return row.defaultKey !== null ? defaultProjectRefusal : STALE_PROJECT;
}

const STARTER_COLUMNS = ["Ready", "In Progress", "Done"] as const;

/** Creates a custom Project with its members and one kanban Board, like the default Projects' seed (§15.3). */
export async function createProject({ db, adminSubs }: PortalAdminDeps, actor: Actor, raw: unknown): Promise<PortalResult> {
  if (!isAdministrator(actor, adminSubs)) return UNAUTHORIZED;
  const parsed = createInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, firstIssue(parsed.error));
  const { name, memberIds } = parsed.data;
  if (!(await allPeerAdvisers(db, memberIds))) return NOT_PEER_ADVISERS;
  const projectId = crypto.randomUUID();
  const boardId = crypto.randomUUID();
  await db.batch([
    db.insert(projects).values({ id: projectId, name, createdByUserId: actor.id }),
    insertMembers(db, projectId, memberIds),
    db.insert(boards).values({ id: boardId, projectId, name: "Board", position: POSITION_GAP, createdByUserId: actor.id }),
    db.insert(boardColumns).values(STARTER_COLUMNS.map((column, i) => ({
      id: crypto.randomUUID(), boardId, name: column, position: (i + 1) * POSITION_GAP, isDone: column === "Done",
    }))),
    db.insert(adminAuditLog).values({ id: crypto.randomUUID(), actorGoogleSub: actor.googleSub, action: "create_project", targetType: "project", targetId: projectId, targetLabel: name }),
  ]);
  return { status: 200, body: { ok: true, projectId } };
}

/** Renames any Project that isn't archived, default ones included; they are found by `default_key`, never by name. */
export async function renameProject({ db, adminSubs }: PortalAdminDeps, actor: Actor, raw: unknown): Promise<PortalResult> {
  if (!isAdministrator(actor, adminSubs)) return UNAUTHORIZED;
  const parsed = renameInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, firstIssue(parsed.error));
  const { projectId, name } = parsed.data;
  const [entry] = await db.batch([
    db.insert(adminAuditLog).select(db.select(auditColumns({ actorGoogleSub: actor.googleSub, action: "rename_project", targetType: "project", targetId: projectId, targetLabel: name }))
      .from(projects).where(openProject(projectId))),
    db.update(projects).set({ name, updatedAt: sql`(unixepoch())` }).where(openProject(projectId)),
  ]);
  return entry.meta.changes ? OK : explainUnchangedProject(db, projectId);
}

/** Archives a custom Project. Default Projects are never archived, and nothing deletes a Project. */
export async function archiveProject({ db, adminSubs }: PortalAdminDeps, actor: Actor, raw: unknown): Promise<PortalResult> {
  if (!isAdministrator(actor, adminSubs)) return UNAUTHORIZED;
  const parsed = archiveInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, firstIssue(parsed.error));
  const { projectId } = parsed.data;
  const [project] = await db.select({ name: projects.name }).from(projects).where(eq(projects.id, projectId)).limit(1);
  if (!project) return NOT_FOUND;
  const [entry] = await db.batch([
    db.insert(adminAuditLog).select(db.select(auditColumns({ actorGoogleSub: actor.googleSub, action: "archive_project", targetType: "project", targetId: projectId, targetLabel: project.name }))
      .from(projects).where(openCustomProject(projectId))),
    db.update(projects).set({ archivedAt: sql`(unixepoch())`, updatedAt: sql`(unixepoch())` }).where(openCustomProject(projectId)),
  ]);
  return entry.meta.changes ? OK : explainUnchangedProject(db, projectId, portalFail(409, "Default Projects cannot be archived"));
}

/**
 * Sets a custom Project's members to exactly `memberIds`: adds the new ones, removes the rest and drops
 * their assignments on this Project's Tasks.
 * Only an Administrator does this; members never leave on their own (§15.1).
 */
export async function updateProjectMembers({ db, adminSubs }: PortalAdminDeps, actor: Actor, raw: unknown): Promise<PortalResult> {
  if (!isAdministrator(actor, adminSubs)) return UNAUTHORIZED;
  const parsed = membersInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, firstIssue(parsed.error));
  const { projectId, memberIds } = parsed.data;
  if (!(await allPeerAdvisers(db, memberIds))) return NOT_PEER_ADVISERS;
  const stillOpenCustom = sql`exists (select 1 from ${projects} where ${openCustomProject(projectId)})`;
  const label = `${memberIds.length} ${memberIds.length === 1 ? "member" : "members"}`;
  const [entry] = await db.batch([
    db.insert(adminAuditLog).select(db.select(auditColumns({ actorGoogleSub: actor.googleSub, action: "update_project_members", targetType: "project", targetId: projectId, targetLabel: label }))
      .from(projects).where(openCustomProject(projectId))),
    // Assignees must be members (§15.2), so a removed member's assignments on this Project's Tasks go too, as on revocation (§15.3).
    db.delete(taskAssignees).where(and(sql`not ${inIds(taskAssignees.userId, memberIds)}`, stillOpenCustom,
      inArray(taskAssignees.taskId, db.select({ id: tasks.id }).from(tasks).innerJoin(boards, eq(boards.id, tasks.boardId)).where(eq(boards.projectId, projectId))))),
    db.delete(projectMembers).where(and(eq(projectMembers.projectId, projectId), sql`not ${inIds(projectMembers.userId, memberIds)}`, stillOpenCustom)),
    insertMembers(db, projectId, memberIds, stillOpenCustom),
  ]);
  return entry.meta.changes ? OK : explainUnchangedProject(db, projectId, portalFail(409, "Default Projects take their members from roles"));
}
