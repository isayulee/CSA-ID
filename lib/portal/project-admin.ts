import "server-only";
import { and, eq, isNull, sql, type SQL } from "drizzle-orm";
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core";
import { z } from "zod";
import { isAdministrator, type Actor } from "@/lib/admin";
import { adminAuditLog, boardColumns, boards, peerAdvisers, projectMembers, projects } from "@/lib/db/schema";
import { auditColumns } from "./audit";
import { portalFail, type PortalAdminDeps, type PortalDb, type PortalResult } from "./access";

// Administrator Project management (§15.1, §15.2, §15.7). Each write and its audit entry go in one batch.

const UNAUTHORIZED = portalFail(401, "Unauthorized");
const NOT_FOUND = portalFail(404, "Not found");
const OK = { status: 200, body: { ok: true } } satisfies PortalResult;
const firstIssue = (error: z.ZodError) => error.issues[0]?.message ?? "Invalid request";

/** Most member IDs one request may name; a 16 KiB body holds this many with room to spare. */
export const MAX_PROJECT_MEMBERS = 300;

const projectId = z.string().min(1).max(64);
const projectName = z.string().trim().min(1, "Name the Project").max(64, "Keep the Project name to 64 characters");
const memberIds = z.array(z.string().min(1).max(64)).max(MAX_PROJECT_MEMBERS, `Pick at most ${MAX_PROJECT_MEMBERS} members`)
  .transform((ids) => [...new Set(ids)]);

const createInput = z.object({ name: projectName, memberIds });
const renameInput = z.object({ projectId, name: projectName });
const archiveInput = z.object({ projectId });
const membersInput = z.object({ projectId, memberIds });

/**
 * `column in (the IDs)`, with the IDs bound as one JSON array, so the list never runs into
 * D1's limit of 100 bound parameters per statement.
 */
const inIds = (column: AnySQLiteColumn, ids: string[]) => sql`${column} in (select value from json_each(${JSON.stringify(ids)}))`;

const NOT_PEER_ADVISERS = portalFail(400, "Only Peer Advisers can be Project members");

/** True when every ID belongs to a Peer Adviser (§15.1). The writes filter on `peer_advisers` again inside the batch. */
async function allPeerAdvisers(db: PortalDb, ids: string[]) {
  if (ids.length === 0) return true;
  const [row] = await db.select({ count: sql<number>`count(*)` }).from(peerAdvisers).where(inIds(peerAdvisers.userId, ids));
  return row.count === ids.length;
}

/** Adds the Peer Advisers among `ids` to the Project, skipping those already in it. */
const insertMembers = (db: PortalDb, id: string, ids: string[], where?: SQL) =>
  db.insert(projectMembers).select(db.select({ projectId: sql<string>`${id}`.as("project_id"), userId: peerAdvisers.userId, addedAt: sql<number>`unixepoch()`.as("added_at") })
    .from(peerAdvisers).where(and(inIds(peerAdvisers.userId, ids), where))).onConflictDoNothing();

/** Why a guarded Project write changed nothing: the Project is gone, archived, or a default one. */
async function refusal(db: PortalDb, id: string, defaultMessage: string) {
  const [row] = await db.select({ defaultKey: projects.defaultKey, archivedAt: projects.archivedAt }).from(projects).where(eq(projects.id, id)).limit(1);
  if (!row) return NOT_FOUND;
  if (row.archivedAt !== null) return portalFail(409, "That Project is archived");
  if (row.defaultKey !== null) return portalFail(409, defaultMessage);
  return portalFail(409, "That Project changed; reload and try again");
}

const STARTER_COLUMNS = ["Ready", "In Progress", "Done"] as const;

/** Creates a custom Project with its members and one kanban Board, like the default Projects' seed (§15.3). */
export async function createProject({ db, adminSubs }: PortalAdminDeps, actor: Actor, raw: unknown): Promise<PortalResult> {
  if (!isAdministrator(actor, adminSubs)) return UNAUTHORIZED;
  const parsed = createInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, firstIssue(parsed.error));
  const { name, memberIds: ids } = parsed.data;
  if (!(await allPeerAdvisers(db, ids))) return NOT_PEER_ADVISERS;
  const id = crypto.randomUUID();
  const boardId = crypto.randomUUID();
  await db.batch([
    db.insert(projects).values({ id, name, createdByUserId: actor.id }),
    insertMembers(db, id, ids),
    db.insert(boards).values({ id: boardId, projectId: id, name: "Board", position: 1024, createdByUserId: actor.id }),
    db.insert(boardColumns).values(STARTER_COLUMNS.map((column, i) => ({
      id: crypto.randomUUID(), boardId, name: column, position: (i + 1) * 1024, isDone: column === "Done",
    }))),
    db.insert(adminAuditLog).values({ id: crypto.randomUUID(), actorGoogleSub: actor.googleSub, action: "create_project", targetType: "project", targetId: id, targetLabel: name }),
  ]);
  return { status: 200, body: { ok: true, projectId: id } };
}

/** Renames any Project that isn't archived, default ones included; they are found by `default_key`, never by name. */
export async function renameProject({ db, adminSubs }: PortalAdminDeps, actor: Actor, raw: unknown): Promise<PortalResult> {
  if (!isAdministrator(actor, adminSubs)) return UNAUTHORIZED;
  const parsed = renameInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, firstIssue(parsed.error));
  const { projectId: id, name } = parsed.data;
  const target = and(eq(projects.id, id), isNull(projects.archivedAt));
  const [entry] = await db.batch([
    db.insert(adminAuditLog).select(db.select(auditColumns({ actorGoogleSub: actor.googleSub, action: "rename_project", targetType: "project", targetId: id, targetLabel: name }))
      .from(projects).where(target)),
    db.update(projects).set({ name, updatedAt: sql`(unixepoch())` }).where(target),
  ]);
  return entry.meta.changes ? OK : refusal(db, id, "That Project changed; reload and try again");
}

/** Archives a custom Project. Default Projects are never archived, and nothing deletes a Project. */
export async function archiveProject({ db, adminSubs }: PortalAdminDeps, actor: Actor, raw: unknown): Promise<PortalResult> {
  if (!isAdministrator(actor, adminSubs)) return UNAUTHORIZED;
  const parsed = archiveInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, firstIssue(parsed.error));
  const { projectId: id } = parsed.data;
  const [project] = await db.select({ name: projects.name }).from(projects).where(eq(projects.id, id)).limit(1);
  if (!project) return NOT_FOUND;
  const target = and(eq(projects.id, id), isNull(projects.defaultKey), isNull(projects.archivedAt));
  const [entry] = await db.batch([
    db.insert(adminAuditLog).select(db.select(auditColumns({ actorGoogleSub: actor.googleSub, action: "archive_project", targetType: "project", targetId: id, targetLabel: project.name }))
      .from(projects).where(target)),
    db.update(projects).set({ archivedAt: sql`(unixepoch())`, updatedAt: sql`(unixepoch())` }).where(target),
  ]);
  return entry.meta.changes ? OK : refusal(db, id, "Default Projects cannot be archived");
}

/**
 * Sets a custom Project's members to exactly `memberIds`: adds the new ones and removes the rest.
 * Only an Administrator does this; members never leave on their own (§15.1).
 */
export async function updateProjectMembers({ db, adminSubs }: PortalAdminDeps, actor: Actor, raw: unknown): Promise<PortalResult> {
  if (!isAdministrator(actor, adminSubs)) return UNAUTHORIZED;
  const parsed = membersInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, firstIssue(parsed.error));
  const { projectId: id, memberIds: ids } = parsed.data;
  if (!(await allPeerAdvisers(db, ids))) return NOT_PEER_ADVISERS;
  const target = and(eq(projects.id, id), isNull(projects.defaultKey), isNull(projects.archivedAt));
  const editable = sql`exists (select 1 from ${projects} where ${target})`;
  const label = `${ids.length} ${ids.length === 1 ? "member" : "members"}`;
  const [entry] = await db.batch([
    db.insert(adminAuditLog).select(db.select(auditColumns({ actorGoogleSub: actor.googleSub, action: "update_project_members", targetType: "project", targetId: id, targetLabel: label }))
      .from(projects).where(target)),
    db.delete(projectMembers).where(and(eq(projectMembers.projectId, id), sql`not ${inIds(projectMembers.userId, ids)}`, editable)),
    insertMembers(db, id, ids, editable),
  ]);
  return entry.meta.changes ? OK : refusal(db, id, "Default Projects take their members from roles");
}
