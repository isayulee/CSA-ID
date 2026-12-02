import "server-only";
import { and, asc, eq, inArray, isNull, sql, type SQL } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { z } from "zod";
import { boardColumns, boards, tasks } from "@/lib/db/schema";
import { portalFail, type PortalActor, type PortalDb, type PortalResult } from "./access";
import { firstIssue } from "./input";
import { boardContext, type BoardContext } from "./task-writes";
import { POSITION_GAP, positionBetween } from "./positions";
import { projectAccess, readBoard, readProject } from "./tasks";

// The Board and Column writes of the Tasks board (§15.2, §15.3, §15.5): SAs and Administrators create, rename,
// reorder, archive and unarchive Boards, and add, rename, reorder and delete Columns and choose the done one.

const MAX_ACTIVE_BOARDS = 20;
const MAX_COLUMNS = 12;
const DEFAULT_COLUMNS = [{ name: "Ready", isDone: false }, { name: "In Progress", isDone: false }, { name: "Done", isDone: true }];

const id = z.string().min(1).max(64);
const boardName = z.string().trim().min(1, "Give the Board a name").max(64, "Board names are at most 64 characters");
const columnName = z.string().trim().min(1, "Give the Column a name").max(32, "Column names are at most 32 characters");
const order = z.array(id).max(MAX_COLUMNS + MAX_ACTIVE_BOARDS);

const createBoardInput = z.object({ projectId: id, name: boardName }).strict();
const renameBoardInput = z.object({ boardId: id, name: boardName }).strict();
const moveBoardInput = z.object({ boardId: id, afterBoardId: id.nullable(), expectedOrder: order }).strict();
const archiveBoardInput = z.object({ boardId: id, archived: z.boolean() }).strict();
const addColumnInput = z.object({ boardId: id, name: columnName }).strict();
const renameColumnInput = z.object({ columnId: id, name: columnName }).strict();
const moveColumnInput = z.object({ columnId: id, afterColumnId: id.nullable(), expectedOrder: order }).strict();
const columnInput = z.object({ columnId: id }).strict();

const NOT_FOUND = portalFail(404, "Not found");
const PROJECT_ARCHIVED = portalFail(403, "This Project is archived, so its Boards can't change");
const BOARD_ARCHIVED = portalFail(403, "This Board is archived, so it can't change");
const MANAGE_ONLY = portalFail(403, "Only a Student Assistant or an Administrator can change Boards and Columns");
const ORDER_CHANGED = portalFail(409, "The order changed while you were editing it. Reload and try again.");
const BAD_AFTER = portalFail(400, "Choose a place in this list");
const TOO_MANY_BOARDS = portalFail(409, `A Project has at most ${MAX_ACTIVE_BOARDS} active Boards`);
const TOO_MANY_COLUMNS = portalFail(409, `A Board has at most ${MAX_COLUMNS} Columns`);
const LAST_BOARD = portalFail(409, "A Project keeps at least one active Board");
const DONE_COLUMN = portalFail(409, "This is the done Column. Make another Column the done one first.");
const NOT_EMPTY = portalFail(409, "This Column still holds Tasks. Move or delete them first.");

const now = () => Math.floor(Date.now() / 1000);

/**
 * The gate for Board and Column writes: archived Projects are read-only, archived Boards too unless the write is
 * the unarchive itself, and every write needs `manage` (an SA member or an Administrator).
 */
function gate({ board, access }: BoardContext, allowArchivedBoard = false): PortalResult | null {
  if (access.project.archivedAt !== null) return PROJECT_ARCHIVED;
  if (board.archivedAt !== null && !allowArchivedBoard) return BOARD_ARCHIVED;
  return access.manage ? null : MANAGE_ONLY;
}

async function columnContext(db: PortalDb, actor: PortalActor, columnId: string) {
  const [column] = await db.select().from(boardColumns).where(eq(boardColumns.id, columnId)).limit(1);
  if (!column) return null;
  const context = await boardContext(db, actor, column.boardId);
  return context ? { ...context, column } : null;
}

// Every Column write also re-checks in SQL that its Board is still live, so an archive racing it wins.
const boardLive = (boardId: string) => sql`exists (select 1 from ${boards} where ${boards.id} = ${boardId} and ${boards.archivedAt} is null)`;
const activeBoards = (projectId: string) => and(eq(boards.projectId, projectId), isNull(boards.archivedAt));
const columnsOrder = (boardId: string) =>
  sql`(select group_concat(${boardColumns.id}, ',' order by ${boardColumns.position}, ${boardColumns.id}) from ${boardColumns} where ${boardColumns.boardId} = ${boardId})`;
const boardsOrder = (projectId: string) =>
  sql`(select group_concat(${boards.id}, ',' order by ${boards.position}, ${boards.id}) from ${boards} where ${boards.projectId} = ${projectId} and ${boards.archivedAt} is null)`;

type Sibling = { id: string; position: number };

/** `position = case id when … then … end`, so a whole new order lands in one statement. */
const positionsCase = (idColumn: typeof boards.id | typeof boardColumns.id, positions: Sibling[]) =>
  sql`case ${idColumn} ${sql.join(positions.map(({ id, position }) => sql`when ${id} then ${position}`), sql` `)} end`;

/**
 * Moves one item to just after `afterId` (first when null) among `siblings`, the list the caller read fresh
 * (§15.4, §15.5). `expected` is the order the page read: the write runs only while `fingerprint` still equals it,
 * so of two people reordering from the same page one wins and the other gets a 409. Moving into a gap writes one
 * row; a full gap renumbers the whole list in the same single guarded statement, since row-by-row updates would
 * change the order, and so the fingerprint, between rows.
 */
async function moveWithin(
  db: PortalDb,
  { itemId, afterId, expected, siblings, fingerprint, setPositions }: {
    itemId: string; afterId: string | null; expected: string[]; siblings: Sibling[]; fingerprint: SQL;
    setPositions: (positions: Sibling[], guard: SQL) => BatchItem<"sqlite">;
  },
): Promise<PortalResult | null> {
  if (siblings.map((sibling) => sibling.id).join(",") !== expected.join(",")) return ORDER_CHANGED;
  if (afterId === itemId) return BAD_AFTER;
  const others = siblings.filter((sibling) => sibling.id !== itemId);
  const after = afterId === null ? -1 : others.findIndex((sibling) => sibling.id === afterId);
  if (after === -1 && afterId !== null) return BAD_AFTER;
  const guard = sql`${fingerprint} = ${expected.join(",")}`;

  const position = positionBetween(others[after]?.position ?? null, others[after + 1]?.position ?? null);
  const positions = position !== null
    ? [{ id: itemId, position }]
    : [...others.slice(0, after + 1).map((s) => s.id), itemId, ...others.slice(after + 1).map((s) => s.id)]
      .map((id, index) => ({ id, position: POSITION_GAP * (index + 1) }));
  const [result] = await db.batch([setPositions(positions, guard)]);
  return result.meta.changes ? null : ORDER_CHANGED;
}

export async function createBoard(db: PortalDb, actor: PortalActor, raw: unknown): Promise<PortalResult> {
  const parsed = createBoardInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, firstIssue(parsed.error));
  const { projectId, name } = parsed.data;
  const access = await projectAccess(db, actor, projectId);
  if (!access) return NOT_FOUND;
  if (access.project.archivedAt !== null) return PROJECT_ARCHIVED;
  if (!access.manage) return MANAGE_ONLY;

  // One batch: the Board goes in only while the Project is under its cap, and its Columns only if the Board did.
  const boardId = crypto.randomUUID();
  const stamp = now();
  // A raw select must list every column in table order: id, project_id, name, board_type, position,
  // archived_at, created_by_user_id, created_at, updated_at; and id, board_id, name, position, is_done.
  const [inserted] = await db.batch([
    db.insert(boards).select(sql`select ${boardId}, ${projectId}, ${name}, 'kanban', coalesce(max(${boards.position}), 0) + ${POSITION_GAP},
      null, ${actor.user.id}, ${stamp}, ${stamp}
      from ${boards} where ${boards.projectId} = ${projectId}
      having (select count(*) from ${boards} where ${activeBoards(projectId)}) < ${MAX_ACTIVE_BOARDS}`),
    ...DEFAULT_COLUMNS.map((column, index) => db.insert(boardColumns).select(sql`select ${crypto.randomUUID()}, ${boardId}, ${column.name},
      ${POSITION_GAP * (index + 1)}, ${column.isDone ? 1 : 0}
      where exists (select 1 from ${boards} where ${boards.id} = ${boardId})`)),
  ]);
  if (!inserted.meta.changes) return TOO_MANY_BOARDS;
  const result = await readBoard(db, actor, boardId);
  return { ...result, status: 201 };
}

export async function renameBoard(db: PortalDb, actor: PortalActor, raw: unknown): Promise<PortalResult> {
  const parsed = renameBoardInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, firstIssue(parsed.error));
  const { boardId, name } = parsed.data;
  const context = await boardContext(db, actor, boardId);
  if (!context) return NOT_FOUND;
  const refused = gate(context);
  if (refused) return refused;
  const result = await db.update(boards).set({ name, updatedAt: now() }).where(and(eq(boards.id, boardId), isNull(boards.archivedAt)));
  if (!result.meta.changes) return BOARD_ARCHIVED;
  return readProject(db, actor, context.board.projectId);
}

export async function moveBoard(db: PortalDb, actor: PortalActor, raw: unknown): Promise<PortalResult> {
  const parsed = moveBoardInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, firstIssue(parsed.error));
  const { boardId, afterBoardId, expectedOrder } = parsed.data;
  const context = await boardContext(db, actor, boardId);
  if (!context) return NOT_FOUND;
  const refused = gate(context);
  if (refused) return refused;
  const { projectId } = context.board;
  const siblings = await db.select({ id: boards.id, position: boards.position }).from(boards)
    .where(activeBoards(projectId)).orderBy(asc(boards.position), asc(boards.id));
  const moved = await moveWithin(db, {
    itemId: boardId, afterId: afterBoardId, expected: expectedOrder, siblings, fingerprint: boardsOrder(projectId),
    setPositions: (positions, guard) => db.update(boards).set({ position: positionsCase(boards.id, positions) })
      .where(and(inArray(boards.id, positions.map((p) => p.id)), eq(boards.projectId, projectId), isNull(boards.archivedAt), guard)),
  });
  return moved ?? readProject(db, actor, projectId);
}

/** Archives a Board, or with `archived: false` brings it back. A Project always keeps one active Board. */
export async function archiveBoard(db: PortalDb, actor: PortalActor, raw: unknown): Promise<PortalResult> {
  const parsed = archiveBoardInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, firstIssue(parsed.error));
  const { boardId, archived } = parsed.data;
  const context = await boardContext(db, actor, boardId);
  if (!context) return NOT_FOUND;
  const refused = gate(context, true);
  if (refused) return refused;
  const { projectId } = context.board;
  const activeCount = sql`(select count(*) from ${boards} where ${activeBoards(projectId)})`;

  if (archived) {
    if (context.board.archivedAt !== null) return readProject(db, actor, projectId);
    const result = await db.update(boards).set({ archivedAt: now(), updatedAt: now() })
      .where(and(eq(boards.id, boardId), isNull(boards.archivedAt), sql`${activeCount} > 1`));
    if (!result.meta.changes) return LAST_BOARD;
  } else {
    if (context.board.archivedAt === null) return readProject(db, actor, projectId);
    // Back at the end of the active Boards, so it doesn't land between two the SA ordered since.
    const result = await db.update(boards).set({
      archivedAt: null, updatedAt: now(),
      position: sql`(select coalesce(max(${boards.position}), 0) + ${POSITION_GAP} from ${boards} where ${activeBoards(projectId)})`,
    }).where(and(eq(boards.id, boardId), sql`${boards.archivedAt} is not null`, sql`${activeCount} < ${MAX_ACTIVE_BOARDS}`));
    if (!result.meta.changes) return TOO_MANY_BOARDS;
  }
  return readProject(db, actor, projectId);
}

export async function addColumn(db: PortalDb, actor: PortalActor, raw: unknown): Promise<PortalResult> {
  const parsed = addColumnInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, firstIssue(parsed.error));
  const { boardId, name } = parsed.data;
  const context = await boardContext(db, actor, boardId);
  if (!context) return NOT_FOUND;
  const refused = gate(context);
  if (refused) return refused;
  const result = await db.run(sql`insert into ${boardColumns} (id, board_id, name, position, is_done)
    select ${crypto.randomUUID()}, ${boardId}, ${name}, coalesce(max(${boardColumns.position}), 0) + ${POSITION_GAP}, 0
    from ${boardColumns} where ${boardColumns.boardId} = ${boardId}
    having count(*) < ${MAX_COLUMNS} and ${boardLive(boardId)}`);
  if (!result.meta.changes) return await liveRefusal(db, boardId) ?? TOO_MANY_COLUMNS;
  const read = await readBoard(db, actor, boardId);
  return { ...read, status: 201 };
}

export async function renameColumn(db: PortalDb, actor: PortalActor, raw: unknown): Promise<PortalResult> {
  const parsed = renameColumnInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, firstIssue(parsed.error));
  const { columnId, name } = parsed.data;
  const context = await columnContext(db, actor, columnId);
  if (!context) return NOT_FOUND;
  const refused = gate(context);
  if (refused) return refused;
  const { boardId } = context.column;
  const result = await db.update(boardColumns).set({ name }).where(and(eq(boardColumns.id, columnId), boardLive(boardId)));
  if (!result.meta.changes) return await liveRefusal(db, boardId) ?? NOT_FOUND;
  return readBoard(db, actor, boardId);
}

export async function moveColumn(db: PortalDb, actor: PortalActor, raw: unknown): Promise<PortalResult> {
  const parsed = moveColumnInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, firstIssue(parsed.error));
  const { columnId, afterColumnId, expectedOrder } = parsed.data;
  const context = await columnContext(db, actor, columnId);
  if (!context) return NOT_FOUND;
  const refused = gate(context);
  if (refused) return refused;
  const { boardId } = context.column;
  const siblings = await db.select({ id: boardColumns.id, position: boardColumns.position }).from(boardColumns)
    .where(eq(boardColumns.boardId, boardId)).orderBy(asc(boardColumns.position), asc(boardColumns.id));
  const moved = await moveWithin(db, {
    itemId: columnId, afterId: afterColumnId, expected: expectedOrder, siblings, fingerprint: columnsOrder(boardId),
    setPositions: (positions, guard) => db.update(boardColumns).set({ position: positionsCase(boardColumns.id, positions) })
      .where(and(inArray(boardColumns.id, positions.map((p) => p.id)), eq(boardColumns.boardId, boardId), boardLive(boardId), guard)),
  });
  if (moved) return await liveRefusal(db, boardId) ?? moved;
  return readBoard(db, actor, boardId);
}

/** Deletes an empty Column. The done Column and a Column holding Tasks are refused; the foreign key backs this up. */
export async function deleteColumn(db: PortalDb, actor: PortalActor, raw: unknown): Promise<PortalResult> {
  const parsed = columnInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, firstIssue(parsed.error));
  const { columnId } = parsed.data;
  const context = await columnContext(db, actor, columnId);
  if (!context) return NOT_FOUND;
  const refused = gate(context);
  if (refused) return refused;
  const { boardId } = context.column;
  const holdsTasks = sql`exists (select 1 from ${tasks} where ${tasks.columnId} = ${columnId})`;
  const result = await db.delete(boardColumns).where(and(
    eq(boardColumns.id, columnId), eq(boardColumns.isDone, false), sql`not ${holdsTasks}`, boardLive(boardId),
  ));
  if (!result.meta.changes) {
    const [row] = await db.select({ isDone: boardColumns.isDone, holdsTasks: sql<number>`${holdsTasks}` })
      .from(boardColumns).where(eq(boardColumns.id, columnId)).limit(1);
    if (!row) return NOT_FOUND;
    return await liveRefusal(db, boardId) ?? (row.isDone ? DONE_COLUMN : NOT_EMPTY);
  }
  return readBoard(db, actor, boardId);
}

/**
 * Makes a Column the Board's done Column (§15.3). The partial unique index allows one done Column per Board and
 * SQLite checks it row by row, so the old mark is cleared before the new one is set, in one batch, both under the
 * same guard: the Board keeps exactly one done Column whatever happens between the reads and the write.
 */
export async function markDoneColumn(db: PortalDb, actor: PortalActor, raw: unknown): Promise<PortalResult> {
  const parsed = columnInput.safeParse(raw);
  if (!parsed.success) return portalFail(400, firstIssue(parsed.error));
  const { columnId } = parsed.data;
  const context = await columnContext(db, actor, columnId);
  if (!context) return NOT_FOUND;
  const refused = gate(context);
  if (refused) return refused;
  const { boardId } = context.column;
  const guard = and(boardLive(boardId), sql`exists (select 1 from ${boardColumns} where ${boardColumns.id} = ${columnId} and ${boardColumns.boardId} = ${boardId})`);
  const [, marked] = await db.batch([
    db.update(boardColumns).set({ isDone: false })
      .where(and(eq(boardColumns.boardId, boardId), eq(boardColumns.isDone, true), sql`${boardColumns.id} <> ${columnId}`, guard)),
    db.update(boardColumns).set({ isDone: true }).where(and(eq(boardColumns.id, columnId), guard)),
  ]);
  // No change means the Board was archived or the Column deleted since the reads above.
  if (!marked.meta.changes) return await liveRefusal(db, boardId) ?? NOT_FOUND;
  return readBoard(db, actor, boardId);
}

/** After a guarded write changed nothing: the archived refusal when the Board was archived meanwhile, else null. */
async function liveRefusal(db: PortalDb, boardId: string): Promise<PortalResult | null> {
  const [board] = await db.select({ archivedAt: boards.archivedAt }).from(boards).where(eq(boards.id, boardId)).limit(1);
  if (!board) return NOT_FOUND;
  return board.archivedAt === null ? null : BOARD_ARCHIVED;
}
