import "server-only";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { boardColumns, boards, peerAdvisers, projectMembers, projects, taskAssignees, tasks, users } from "@/lib/db/schema";
import { manilaDate } from "@/lib/manila-date";
import { portalFail, type PortalActor, type PortalDb, type PortalResult } from "./access";

type Project = typeof projects.$inferSelect;

/**
 * What the viewer may do in one Project (§15.2): `read` for every member, `manage` for an SA member
 * or an Administrator. Later tickets add the move, Task, Board and Column checks on top of `manage`.
 */
export type ProjectAccess = { project: Project; manage: boolean };

/** The viewer's own Peer Adviser roles, read from the Session's User and never from the request. */
async function loadRoles(db: PortalDb, actor: PortalActor) {
  if (!actor.isPeerAdviser) return null;
  const [row] = await db.select({ studentAssistant: peerAdvisers.studentAssistant, officerPosition: peerAdvisers.officerPosition })
    .from(peerAdvisers).where(eq(peerAdvisers.userId, actor.user.id)).limit(1);
  return row ? { studentAssistant: row.studentAssistant, officer: row.officerPosition !== null } : null;
}

export type Roles = Awaited<ReturnType<typeof loadRoles>>;

/** Default membership comes from roles (§15.1); custom membership from `project_members`, Peer Advisers only. */
export function isMember(project: Project, roles: Roles, customMemberships: Set<string>) {
  if (!roles) return false;
  switch (project.defaultKey) {
    case "peer_advisers": return true;
    case "student_assistants": return roles.studentAssistant;
    case "officers": return roles.officer;
    default: return customMemberships.has(project.id);
  }
}

async function customMembershipsOf(db: PortalDb, userId: string, projectIds?: string[]) {
  const rows = await db.select({ projectId: projectMembers.projectId }).from(projectMembers)
    .where(projectIds ? and(eq(projectMembers.userId, userId), inArray(projectMembers.projectId, projectIds)) : eq(projectMembers.userId, userId));
  return new Set(rows.map((row) => row.projectId));
}

function accessFor(project: Project, actor: PortalActor, roles: Roles, customMemberships: Set<string>): ProjectAccess | null {
  if (actor.isAdministrator) return { project, manage: true };
  if (!isMember(project, roles, customMemberships)) return null;
  return { project, manage: Boolean(roles?.studentAssistant) };
}

/**
 * The one access check every Tasks read and write calls (§15.2). Null when the Project doesn't exist or
 * the viewer isn't a member and isn't an Administrator, so callers answer both with the same 404.
 */
export async function projectAccess(db: PortalDb, actor: PortalActor, projectId: string): Promise<ProjectAccess | null> {
  const [project] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
  if (!project) return null;
  const [roles, memberships] = await Promise.all([loadRoles(db, actor), customMembershipsOf(db, actor.user.id, [projectId])]);
  return accessFor(project, actor, roles, memberships);
}

export type BoardSummary = { id: string; name: string; boardType: string; position: number };
export type ProjectSummary = { id: string; name: string; defaultKey: Project["defaultKey"]; manage: boolean; boards: BoardSummary[] };

/** The Projects that aren't archived and that the viewer can reach (§15.2). */
async function reachableProjects(db: PortalDb, actor: PortalActor): Promise<ProjectAccess[]> {
  const [all, roles, memberships] = await Promise.all([
    db.select().from(projects).where(isNull(projects.archivedAt)),
    loadRoles(db, actor),
    customMembershipsOf(db, actor.user.id),
  ]);
  return all.flatMap((project) => accessFor(project, actor, roles, memberships) ?? []);
}

/** The viewer's Projects that aren't archived, defaults first, each with its Boards that aren't archived, in position order. */
export async function listProjects(db: PortalDb, actor: PortalActor): Promise<ProjectSummary[]> {
  const visible = await reachableProjects(db, actor);
  if (visible.length === 0) return [];
  const boardRows = await db.select({ id: boards.id, projectId: boards.projectId, name: boards.name, boardType: boards.boardType, position: boards.position })
    .from(boards)
    .where(and(inArray(boards.projectId, visible.map(({ project }) => project.id)), isNull(boards.archivedAt)))
    .orderBy(asc(boards.position), asc(boards.id));
  const defaultOrder = (project: Project) => ["peer_advisers", "student_assistants", "officers"].indexOf(project.defaultKey ?? "");
  return visible
    .sort((a, b) => {
      const [x, y] = [defaultOrder(a.project), defaultOrder(b.project)];
      if (x !== y) return (x === -1 ? Infinity : x) - (y === -1 ? Infinity : y);
      return a.project.name.localeCompare(b.project.name, "en", { sensitivity: "base" });
    })
    .map(({ project, manage }) => ({
      id: project.id,
      name: project.name,
      defaultKey: project.defaultKey,
      manage,
      boards: boardRows.filter((board) => board.projectId === project.id)
        .map((board) => ({ id: board.id, name: board.name, boardType: board.boardType, position: board.position })),
    }));
}

export async function readProjects(db: PortalDb, actor: PortalActor): Promise<PortalResult> {
  return { status: 200, body: { projects: await listProjects(db, actor) } };
}

export type MyTask = {
  id: string; title: string; dueOn: string | null; overdue: boolean;
  project: { id: string; name: string }; board: { id: string; name: string }; column: { id: string; name: string };
};

/**
 * My Tasks (§15.6): the viewer's open Tasks, outside a done Column, on a Board and Project that aren't archived
 * and that the viewer can still reach. Sorted by due date with undated Tasks last; overdue when due before
 * today's date in Asia/Manila.
 */
export async function listMyTasks(db: PortalDb, actor: PortalActor): Promise<MyTask[]> {
  const reachable = new Set((await reachableProjects(db, actor)).map(({ project }) => project.id));
  if (reachable.size === 0) return [];
  // Reach is filtered here, not in SQL: an Administrator reaches every Project, and D1 binds at most
  // 100 parameters per statement. The rows are only the viewer's own assignments, so the list stays small.
  const rows = await db.select({
    id: tasks.id, title: tasks.title, dueOn: tasks.dueOn,
    projectId: projects.id, projectName: projects.name,
    boardId: boards.id, boardName: boards.name,
    columnId: boardColumns.id, columnName: boardColumns.name,
  })
    .from(taskAssignees)
    .innerJoin(tasks, eq(tasks.id, taskAssignees.taskId))
    .innerJoin(boardColumns, eq(boardColumns.id, tasks.columnId))
    .innerJoin(boards, eq(boards.id, tasks.boardId))
    .innerJoin(projects, eq(projects.id, boards.projectId))
    .where(and(
      eq(taskAssignees.userId, actor.user.id),
      eq(boardColumns.isDone, false),
      isNull(boards.archivedAt),
    ))
    .orderBy(sql`${tasks.dueOn} is null`, asc(tasks.dueOn), asc(tasks.title), asc(tasks.id));
  const today = manilaDate(Date.now());
  return rows.filter((row) => reachable.has(row.projectId)).map((row) => ({
    id: row.id,
    title: row.title,
    dueOn: row.dueOn,
    overdue: row.dueOn !== null && row.dueOn < today,
    project: { id: row.projectId, name: row.projectName },
    board: { id: row.boardId, name: row.boardName },
    column: { id: row.columnId, name: row.columnName },
  }));
}

export async function readMyTasks(db: PortalDb, actor: PortalActor): Promise<PortalResult> {
  return { status: 200, body: { tasks: await listMyTasks(db, actor) } };
}

const NOT_FOUND = () => portalFail(404, "Not found");

/** One Project with its Boards, archived ones included and marked, since a member may still read them. */
export async function readProject(db: PortalDb, actor: PortalActor, projectId: string): Promise<PortalResult> {
  const access = await projectAccess(db, actor, projectId);
  if (!access) return NOT_FOUND();
  const boardRows = await db.select({ id: boards.id, name: boards.name, boardType: boards.boardType, position: boards.position, archivedAt: boards.archivedAt })
    .from(boards).where(eq(boards.projectId, projectId)).orderBy(asc(boards.position), asc(boards.id));
  const { project, manage } = access;
  return {
    status: 200,
    body: {
      project: { id: project.id, name: project.name, defaultKey: project.defaultKey, archived: project.archivedAt !== null, manage },
      boards: boardRows.map(({ archivedAt, ...board }) => ({ ...board, archived: archivedAt !== null })),
    },
  };
}

export type TaskView = {
  id: string;
  title: string;
  description: string;
  dueOn: string | null;
  position: number;
  version: number;
  assignees: { userId: string; name: string }[];
};

export async function boardContext(db: PortalDb, actor: PortalActor, boardId: string) {
  const [board] = await db.select().from(boards).where(eq(boards.id, boardId)).limit(1);
  if (!board) return null;
  const access = await projectAccess(db, actor, board.projectId);
  return access ? { board, access } : null;
}

export async function taskAssigneeOptions(db: PortalDb, projectId: string) {
  const [[project], candidates, members] = await Promise.all([
    db.select().from(projects).where(eq(projects.id, projectId)).limit(1),
    db.select({ userId: users.id, name: users.name, studentAssistant: peerAdvisers.studentAssistant, officerPosition: peerAdvisers.officerPosition })
      .from(peerAdvisers).innerJoin(users, eq(users.id, peerAdvisers.userId)).orderBy(asc(users.name), asc(users.id)),
    db.select({ userId: projectMembers.userId }).from(projectMembers).where(eq(projectMembers.projectId, projectId)),
  ]);
  if (!project) return [];
  const memberIds = new Set(members.map(({ userId }) => userId));
  const membership = new Set([projectId]);
  const noMembership = new Set<string>();
  return candidates.filter((candidate) => isMember(project,
    { studentAssistant: candidate.studentAssistant, officer: candidate.officerPosition !== null },
    memberIds.has(candidate.userId) ? membership : noMembership,
  )).map(({ userId, name }) => ({ userId, name }));
}

export async function loadBoard(db: PortalDb, actor: PortalActor, boardId: string) {
  const context = await boardContext(db, actor, boardId);
  return context ? loadAccessibleBoard(db, context) : null;
}

export async function loadAccessibleBoard(db: PortalDb, context: NonNullable<Awaited<ReturnType<typeof boardContext>>>) {
  const { board, access } = context;
  const boardId = board.id;

  const [columnRows, taskRows, assigneeRows] = await db.batch([
    db.select({ id: boardColumns.id, name: boardColumns.name, position: boardColumns.position, isDone: boardColumns.isDone })
      .from(boardColumns).where(eq(boardColumns.boardId, boardId)).orderBy(asc(boardColumns.position), asc(boardColumns.id)),
    db.select({
      id: tasks.id, columnId: tasks.columnId, title: tasks.title, description: tasks.description,
      dueOn: tasks.dueOn, position: tasks.position, version: tasks.version,
    }).from(tasks).where(eq(tasks.boardId, boardId)).orderBy(asc(tasks.position), asc(tasks.id)),
    db.select({ taskId: taskAssignees.taskId, userId: taskAssignees.userId, name: users.name })
      .from(taskAssignees)
      .innerJoin(tasks, eq(tasks.id, taskAssignees.taskId))
      .innerJoin(users, eq(users.id, taskAssignees.userId))
      .where(eq(tasks.boardId, boardId))
      .orderBy(asc(users.name), asc(users.id)),
  ]);

  const assignees = new Map<string, TaskView["assignees"]>();
  for (const { taskId, userId, name } of assigneeRows) {
    const list = assignees.get(taskId) ?? [];
    list.push({ userId, name });
    assignees.set(taskId, list);
  }
  const tasksByColumn = new Map<string, TaskView[]>();
  for (const { columnId, ...task } of taskRows) {
    const list = tasksByColumn.get(columnId) ?? [];
    list.push({ ...task, assignees: assignees.get(task.id) ?? [] });
    tasksByColumn.set(columnId, list);
  }

  const { project, manage } = access;
  return {
    project: { id: project.id, name: project.name, archived: project.archivedAt !== null, manage },
    board: { id: board.id, name: board.name, boardType: board.boardType, archived: board.archivedAt !== null },
    columns: columnRows.map((column) => ({ ...column, tasks: tasksByColumn.get(column.id) ?? [] })),
  };
}

/** One Board with its Columns and their Tasks, each in position order. A 404 when the viewer can't reach its Project. */
export async function readBoard(db: PortalDb, actor: PortalActor, boardId: string): Promise<PortalResult> {
  const body = await loadBoard(db, actor, boardId);
  return body ? { status: 200, body } : NOT_FOUND();
}
