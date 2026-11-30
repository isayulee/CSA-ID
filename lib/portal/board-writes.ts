import "server-only";
import { and, asc, eq, exists, isNull, notExists, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { z } from "zod";
import { boardColumns, boards, projects, tasks } from "@/lib/db/schema";
import { portalFail, type PortalActor, type PortalDb } from "./access";
import { boardContext, projectAccess } from "./tasks";

const id = z.string().min(1).max(64);
const boardName = z.string().trim().min(1).max(64);
const columnName = z.string().trim().min(1).max(32);
const direction = z.union([z.literal(-1), z.literal(1)]);
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create-board"), projectId: id, name: boardName }),
  z.object({ action: z.literal("rename-board"), boardId: id, name: boardName }),
  z.object({ action: z.literal("archive-board"), boardId: id }),
  z.object({ action: z.literal("move-board"), boardId: id, direction }),
  z.object({ action: z.literal("add-column"), boardId: id, name: columnName }),
  z.object({ action: z.literal("rename-column"), boardId: id, columnId: id, name: columnName }),
  z.object({ action: z.literal("move-column"), boardId: id, columnId: id, direction }),
  z.object({ action: z.literal("delete-column"), boardId: id, columnId: id }),
  z.object({ action: z.literal("done-column"), boardId: id, columnId: id }),
]);

const missing = () => portalFail(404, "Not found");
const forbidden = () => portalFail(403, "Only a Student Assistant or an Administrator can manage Boards and Columns");
const archived = () => portalFail(403, "Archived Boards and Projects are read-only");

export async function writeBoard(db: PortalDb, actor: PortalActor, raw: unknown) {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return portalFail(400, "Enter a valid Board or Column name and action");
  const change = parsed.data;
  const context = change.action === "create-board" ? null : await boardContext(db, actor, change.boardId);
  const access = change.action === "create-board" ? await projectAccess(db, actor, change.projectId) : context?.access;
  if (!access) return missing();
  if (!access.manage) return forbidden();
  if (access.project.archivedAt !== null || (context && context.board.archivedAt !== null)) return archived();

  if (change.action === "create-board") {
    const boardId = crypto.randomUUID();
    await db.batch([
      db.insert(boards).values({
        id: boardId, projectId: access.project.id, name: change.name, createdByUserId: actor.user.id,
        position: sql`(select coalesce(max(position), 0) + 1024 from boards where project_id = ${access.project.id})`,
      }),
      db.insert(boardColumns).values(["Ready", "In Progress", "Done"].map((name, index) => ({
        id: crypto.randomUUID(), boardId, name, position: (index + 1) * 1024, isDone: index === 2,
      }))),
    ]);
    return { status: 201, body: { boardId } };
  }

  const { boardId } = change;
  const projectOpen = exists(db.select({ id: projects.id }).from(projects)
    .where(and(eq(projects.id, access.project.id), isNull(projects.archivedAt))));
  const boardOpen = and(eq(boards.id, boardId), isNull(boards.archivedAt), projectOpen);
  const columnOnOpenBoard = and(eq(boardColumns.boardId, boardId), exists(db.select({ id: boards.id }).from(boards).where(boardOpen)));
  const done = { status: 200, body: { boardId } };

  if (change.action === "rename-board" || change.action === "archive-board") {
    const updatedAt = Math.floor(Date.now() / 1000);
    const fields = change.action === "rename-board" ? { name: change.name } : { archivedAt: updatedAt };
    const result = await db.update(boards).set({ ...fields, updatedAt }).where(boardOpen);
    return result.meta.changes ? done : archived();
  }

  if (change.action === "move-board") {
    const list = await db.select({ id: boards.id, position: boards.position }).from(boards)
      .where(and(eq(boards.projectId, access.project.id), isNull(boards.archivedAt))).orderBy(asc(boards.position), asc(boards.id));
    const index = list.findIndex(({ id }) => id === boardId);
    const current = list[index], neighbor = list[index + change.direction];
    if (!current || !neighbor) return done;
    const snapshotBoard = alias(boards, "snapshot_board");
    const unchanged = db.select({ count: sql`count(*)` }).from(snapshotBoard)
      .where(and(isNull(snapshotBoard.archivedAt), or(
        and(eq(snapshotBoard.id, current.id), eq(snapshotBoard.position, current.position)),
        and(eq(snapshotBoard.id, neighbor.id), eq(snapshotBoard.position, neighbor.position)),
      )));
    const result = await db.update(boards).set({ position: sql`case when ${boards.id} = ${boardId} then ${neighbor.position} else ${current.position} end` })
      .where(and(projectOpen, isNull(boards.archivedAt), sql`${boards.id} in (${boardId}, ${neighbor.id})`, sql`(${unchanged}) = 2`));
    return result.meta.changes === 2 ? done : portalFail(409, "The Board order changed. Reload and try again.");
  }

  if (change.action === "add-column") {
    const result = await db.run(sql`
      insert into board_columns (id, board_id, name, position)
      select ${crypto.randomUUID()}, ${boardId}, ${change.name},
        (select coalesce(max(position), 0) + 1024 from board_columns where board_id = ${boardId})
      where exists (select 1 from boards where ${boardOpen})
    `);
    return result.meta.changes ? done : archived();
  }

  const list = await db.select().from(boardColumns).where(eq(boardColumns.boardId, boardId))
    .orderBy(asc(boardColumns.position), asc(boardColumns.id));
  const index = list.findIndex(({ id }) => id === change.columnId);
  const column = list[index];
  if (!column) return missing();
  const targetColumn = and(columnOnOpenBoard, eq(boardColumns.id, column.id));
  if (change.action === "rename-column") {
    const result = await db.update(boardColumns).set({ name: change.name }).where(targetColumn);
    return result.meta.changes ? done : archived();
  }
  if (change.action === "move-column") {
    const neighbor = list[index + change.direction];
    if (!neighbor) return done;
    const snapshotColumn = alias(boardColumns, "snapshot_column");
    const unchanged = db.select({ count: sql`count(*)` }).from(snapshotColumn)
      .where(or(
        and(eq(snapshotColumn.id, column.id), eq(snapshotColumn.position, column.position)),
        and(eq(snapshotColumn.id, neighbor.id), eq(snapshotColumn.position, neighbor.position)),
      ));
    const result = await db.update(boardColumns).set({
      position: sql`case when ${boardColumns.id} = ${column.id} then ${neighbor.position} else ${column.position} end`,
    }).where(and(columnOnOpenBoard, sql`${boardColumns.id} in (${column.id}, ${neighbor.id})`, sql`(${unchanged}) = 2`));
    return result.meta.changes === 2 ? done : portalFail(409, "The Column order changed. Reload and try again.");
  }
  if (change.action === "done-column") {
    const targetExists = exists(db.select({ id: boardColumns.id }).from(boardColumns)
      .where(and(eq(boardColumns.boardId, boardId), eq(boardColumns.id, column.id))));
    await db.batch([
      db.update(boardColumns).set({ isDone: false }).where(and(columnOnOpenBoard, targetExists, eq(boardColumns.isDone, true))),
      db.update(boardColumns).set({ isDone: true }).where(targetColumn),
    ]);
    return done;
  }
  const result = await db.delete(boardColumns).where(and(targetColumn, eq(boardColumns.isDone, false),
    notExists(db.select({ id: tasks.id }).from(tasks).where(eq(tasks.columnId, column.id)))));
  if (result.meta.changes) return done;
  if (column.isDone) return portalFail(409, "Choose a different Done Column before deleting this one.");
  return portalFail(409, "Move the Tasks out of this Column before deleting it.");
}
