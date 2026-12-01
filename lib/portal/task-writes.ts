import "server-only";
import { and, asc, eq, exists, inArray, ne, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { z } from "zod";
import { boardColumns, boards, peerAdvisers, projectMembers, taskAssignees, tasks, users } from "@/lib/db/schema";
import { portalFail, type PortalActor, type PortalDb, type PortalResult } from "./access";
import { firstIssue, isoDate } from "./input";
import { isMember, projectAccess, type ProjectAccess, type TaskView } from "./tasks";

// The write path of the Tasks board (§15.2, §15.4, §15.5): creating, editing, assigning, moving and deleting Tasks.

export const POSITION_GAP = 1024;
const MAX_ASSIGNEES = 20;

const id = z.string().min(1).max(64);
const title = z.string().trim().min(1, "Give the Task a title").max(200, "Titles are at most 200 characters");
const description = z.string().max(4000, "Descriptions are at most 4000 characters");
const version = z.number().int().min(1);
const assigneeIds = z.array(id).max(100).transform((ids) => [...new Set(ids)])
  .refine((ids) => ids.length <= MAX_ASSIGNEES, `A Task has at most ${MAX_ASSIGNEES} assignees`);

const createInput = z.object({
  boardId: id, columnId: id, title, description: description.optional(), dueOn: isoDate.nullable().optional(), assigneeIds: assigneeIds.optional(),
}).strict();
const updateInput = z.object({
  taskId: id, version, title: title.optional(), description: description.optional(), dueOn: isoDate.nullable().optional(), assigneeIds: assigneeIds.optional(),
}).strict().refine((input) => [input.title, input.description, input.dueOn, input.assigneeIds].some((value) => value !== undefined), "Change the title, description, due date or assignees");
const moveInput = z.object({ taskId: id, version, columnId: id, afterTaskId: id.nullable() }).strict();
const deleteInput = z.object({ taskId: id, version }).strict();

const NOT_FOUND = portalFail(404, "Not found");
const ARCHIVED = portalFail(403, "This Board is archived, so its Tasks can't change");
const MANAGE_ONLY = portalFail(403, "Only a Student Assistant or an Administrator can change Tasks");
const NOT_ASSIGNED = portalFail(403, "You can only move Tasks assigned to you");
const CHANGED = portalFail(409, "This Task changed while you were editing it. Reload and try again.");
const BAD_COLUMN = portalFail(400, "Choose a Column on this Board");
const BAD_ASSIGNEES = portalFail(400, "Assign Peer Advisers who are members of this Project");

const now = () => Math.floor(Date.now() / 1000);

export type BoardContext = { board: typeof boards.$inferSelect; access: ProjectAccess };

/** Board then Project access, from the Session's User only. Null answers a missing Board and a hidden one alike. */
export async function boardContext(db: PortalDb, actor: PortalActor, boardId: string): Promise<BoardContext | null> {
  const [board] = await db.select().from(boards).where(eq(boards.id, boardId)).limit(1);
  if (!board) return null;
  const access = await projectAccess(db, actor, board.projectId);
  return access ? { board, access } : null;
}

async function taskContext(db: PortalDb, actor: PortalActor, taskId: string) {
  const [task] = await db.select().from(tasks).where(eq(tasks.id, taskId)).limit(1);
  if (!task) return null;
  const context = await boardContext(db, actor, task.boardId);
  return context ? { ...context, task } : null;
}

/** The one write gate: archived Boards and Projects are read-only, and everything but a move needs `manage`. */
function writeGate({ board, access }: BoardContext, needsManage: boolean): PortalResult | null {
  if (board.archivedAt !== null || access.project.archivedAt !== null) return ARCHIVED;
  return needsManage && !access.manage ? MANAGE_ONLY : null;
}

async function columnOnBoard(db: PortalDb, boardId: string, columnId: string) {
  const [column] = await db.select({ id: boardColumns.id }).from(boardColumns)
    .where(and(eq(boardColumns.id, columnId), eq(boardColumns.boardId, boardId))).limit(1);
  return Boolean(column);
}

/** True when any id is not a Peer Adviser who is a member of the Project (§15.1). Administrators without a `peer_advisers` row never are. */
async function hasInvalidAssignee(db: PortalDb, project: ProjectAccess["project"], ids: string[]) {
  if (ids.length === 0) return false;
  const [advisers, members] = await db.batch([
    db.select({ userId: peerAdvisers.userId, studentAssistant: peerAdvisers.studentAssistant, officerPosition: peerAdvisers.officerPosition })
      .from(peerAdvisers).where(inArray(peerAdvisers.userId, ids)),
    db.select({ userId: projectMembers.userId }).from(projectMembers)
      .where(and(eq(projectMembers.projectId, project.id), inArray(projectMembers.userId, ids))),
  ]);
  const customMembers = new Set(members.map((member) => member.userId));
  const roles = new Map(advisers.map((row) => [row.userId, { studentAssistant: row.studentAssistant, officer: row.officerPosition !== null }]));
  return ids.some((userId) => !isMember(project, roles.get(userId) ?? null, customMembers.has(userId) ? new Set([project.id]) : new Set()));
}

export type WrittenTask = TaskView & { columnId: string };

async function writtenTask(db: PortalDb, taskId: string, status = 200): Promise<PortalResult> {
  const [[row], assignees] = await db.batch([
    db.select({
      id: tasks.id, columnId: tasks.columnId, title: tasks.title, description: tasks.description,
      dueOn: tasks.dueOn, position: tasks.position, version: tasks.version,
    }).from(tasks).where(eq(tasks.id, taskId)).limit(1),
    db.select({ userId: taskAssignees.userId, name: users.name }).from(taskAssignees)
      .innerJoin(users, eq(users.id, taskAssignees.userId)).where(eq(taskAssignees.taskId, taskId))
      .orderBy(asc(users.name), asc(users.id)),
  ]);
  if (!row) return NOT_FOUND;
  const task: WrittenTask = { ...row, assignees };
  return { status, body: { task } };
}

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

/**
 * Why a versioned write may not go ahead, read fresh: the Task is gone (404), a Peer Adviser who isn't an SA
 * isn't assigned to it (403), or its version moved on (409). Null when none applies.
 */
async function refusalFor(db: PortalDb, actor: PortalActor, manage: boolean, taskId: string, expected: number): Promise<PortalResult | null> {
  const [row] = await db.select({
    version: tasks.version,
    assigned: sql<number>`exists(select 1 from ${taskAssignees} where ${taskAssignees.taskId} = ${tasks.id} and ${taskAssignees.userId} = ${actor.user.id})`,
  }).from(tasks).where(eq(tasks.id, taskId)).limit(1);
  if (!row) return NOT_FOUND;
  if (!manage && !row.assigned) return NOT_ASSIGNED;
  return row.version === expected ? null : CHANGED;
}

export async function createTask(db: PortalDb, actor: PortalActor, raw: unknown): Promise<PortalResult> {
  const parsed = createInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, firstIssue(parsed.error));
  const input = parsed.data;
  const context = await boardContext(db, actor, input.boardId);
  if (!context) return NOT_FOUND;
  const refused = writeGate(context, true);
  if (refused) return refused;
  if (!await columnOnBoard(db, input.boardId, input.columnId)) return BAD_COLUMN;
  const assignees = input.assigneeIds ?? [];
  if (await hasInvalidAssignee(db, context.access.project, assignees)) return BAD_ASSIGNEES;

  const taskId = crypto.randomUUID();
  const stamp = now();
  const endOfColumn = sql<number>`(select coalesce(max(${tasks.position}), 0) + ${POSITION_GAP} from ${tasks} where ${tasks.columnId} = ${input.columnId})`;
  await db.batch([
    db.insert(tasks).values({
      id: taskId, boardId: input.boardId, columnId: input.columnId, position: endOfColumn, title: input.title,
      description: input.description ?? "", dueOn: input.dueOn ?? null,
      createdByUserId: actor.user.id, updatedByUserId: actor.user.id, createdAt: stamp, updatedAt: stamp,
    }),
    ...assignees.map((userId) => db.insert(taskAssignees).values({ taskId, userId })),
  ]);
  return writtenTask(db, taskId, 201);
}

export async function updateTask(db: PortalDb, actor: PortalActor, raw: unknown): Promise<PortalResult> {
  const parsed = updateInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, firstIssue(parsed.error));
  const input = parsed.data;
  const context = await taskContext(db, actor, input.taskId);
  if (!context) return NOT_FOUND;
  const refused = writeGate(context, true);
  if (refused) return refused;
  if (input.assigneeIds && await hasInvalidAssignee(db, context.access.project, input.assigneeIds)) return BAD_ASSIGNEES;

  // The assignee statements run before the Task row's version bumps, so each guards on the version still matching.
  const current = and(eq(tasks.id, input.taskId), eq(tasks.version, input.version));
  const replaceAssignees: BatchItem<"sqlite">[] = input.assigneeIds === undefined ? [] : [
    db.delete(taskAssignees).where(and(eq(taskAssignees.taskId, input.taskId), exists(db.select({ id: tasks.id }).from(tasks).where(current)))),
    ...input.assigneeIds.map((userId) => db.insert(taskAssignees).select(
      db.select({ taskId: sql<string>`${input.taskId}`.as("task_id"), userId: sql<string>`${userId}`.as("user_id") }).from(tasks).where(current))),
  ];
  const bumpTask = db.update(tasks).set({
    title: input.title, description: input.description, dueOn: input.dueOn,
    version: sql`${tasks.version} + 1`, updatedAt: now(), updatedByUserId: actor.user.id,
  }).where(current);
  const statements: BatchItem<"sqlite">[] = [...replaceAssignees, bumpTask];
  const results = await db.batch(statements as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]]);
  if (!results[results.length - 1].meta.changes) return await refusalFor(db, actor, true, input.taskId, input.version) ?? CHANGED;
  return writtenTask(db, input.taskId);
}

export async function deleteTask(db: PortalDb, actor: PortalActor, raw: unknown): Promise<PortalResult> {
  const parsed = deleteInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, firstIssue(parsed.error));
  const { taskId, version: expected } = parsed.data;
  const context = await taskContext(db, actor, taskId);
  if (!context) return NOT_FOUND;
  const refused = writeGate(context, true);
  if (refused) return refused;
  const result = await db.delete(tasks).where(and(eq(tasks.id, taskId), eq(tasks.version, expected)));
  if (!result.meta.changes) return await refusalFor(db, actor, true, taskId, expected) ?? CHANGED;
  return { status: 200, body: { ok: true } };
}

export async function moveTask(db: PortalDb, actor: PortalActor, raw: unknown): Promise<PortalResult> {
  const parsed = moveInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, firstIssue(parsed.error));
  const { taskId, version: expected, columnId, afterTaskId } = parsed.data;
  const context = await taskContext(db, actor, taskId);
  if (!context) return NOT_FOUND;
  const refused = writeGate(context, false);
  if (refused) return refused;
  const { manage } = context.access;
  if (afterTaskId === taskId || !await columnOnBoard(db, context.task.boardId, columnId)) return BAD_COLUMN;

  // Refuse before any renumbering write. The update below still enforces both checks itself.
  const early = await refusalFor(db, actor, manage, taskId, expected);
  if (early) return early;

  let siblings = await db.select({ id: tasks.id, position: tasks.position }).from(tasks)
    .where(and(eq(tasks.columnId, columnId), ne(tasks.id, taskId))).orderBy(asc(tasks.position), asc(tasks.id));
  const after = afterTaskId === null ? -1 : siblings.findIndex((sibling) => sibling.id === afterTaskId);
  if (after === -1 && afterTaskId !== null) return BAD_COLUMN;
  const between = () => positionBetween(siblings[after]?.position ?? null, siblings[after + 1]?.position ?? null);

  let position = between();
  if (position === null) {
    siblings = siblings.map((sibling, index) => ({ ...sibling, position: POSITION_GAP * (index + 1) }));
    const [first, ...rest] = siblings.map((sibling) => db.update(tasks).set({ position: sibling.position }).where(eq(tasks.id, sibling.id)));
    await db.batch([first, ...rest]);
    position = between()!;
  }

  const assignedToActor = exists(db.select({ taskId: taskAssignees.taskId }).from(taskAssignees)
    .where(and(eq(taskAssignees.taskId, taskId), eq(taskAssignees.userId, actor.user.id))));
  const result = await db.update(tasks).set({
    columnId, position, version: sql`${tasks.version} + 1`, updatedAt: now(), updatedByUserId: actor.user.id,
  }).where(and(eq(tasks.id, taskId), eq(tasks.version, expected), manage ? undefined : assignedToActor));
  if (!result.meta.changes) return await refusalFor(db, actor, manage, taskId, expected) ?? CHANGED;
  return writtenTask(db, taskId);
}
