import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { boardColumns, boards, peerAdvisers, projectMembers, projects, tasks, users } from "@/lib/db/schema";
import { createTestDb } from "./helpers";

type TestDb = Awaited<ReturnType<typeof createTestDb>>;
const state = vi.hoisted(() => ({ db: null as unknown, current: null as unknown, bindings: {} as Record<string, unknown> }));

vi.mock("@/lib/db", () => ({ getDb: () => state.db }));
vi.mock("@/lib/cloudflare", () => ({ getBindings: () => state.bindings }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentAccount: async () => state.current }));

const routes = {
  createBoard: await import("@/app/api/portal/tasks/boards/create/route"),
  renameBoard: await import("@/app/api/portal/tasks/boards/rename/route"),
  moveBoard: await import("@/app/api/portal/tasks/boards/move/route"),
  archiveBoard: await import("@/app/api/portal/tasks/boards/archive/route"),
  addColumn: await import("@/app/api/portal/tasks/columns/create/route"),
  renameColumn: await import("@/app/api/portal/tasks/columns/rename/route"),
  moveColumn: await import("@/app/api/portal/tasks/columns/move/route"),
  deleteColumn: await import("@/app/api/portal/tasks/columns/delete/route"),
  markDone: await import("@/app/api/portal/tasks/columns/done/route"),
  createTask: await import("@/app/api/portal/tasks/create/route"),
};
const { listProjects } = await import("@/lib/portal/tasks");

let t: TestDb;
const ORIGIN = "http://localhost:3100";
const call = (route: keyof typeof routes, body: unknown, headers: Record<string, string> = { origin: ORIGIN }) =>
  routes[route].POST(new Request(`${ORIGIN}/api/portal/tasks/x`, {
    method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body),
  }));

async function seedUser(id: string) {
  await t.db.insert(users).values({ id, googleSub: `sub-${id}`, email: `${id}@example.test`, name: `${id} name` });
}
async function seedPeerAdviser(id: string, studentAssistant = false) {
  await seedUser(id);
  await t.db.insert(peerAdvisers).values({ userId: id, campusId: "intramuros", studentAssistant });
}
const signIn = async (id: string) => {
  const [user] = await t.db.select().from(users).where(eq(users.id, id));
  state.current = { user, profile: null };
};


let serial = 0;
/** A fresh custom Project with Cara and Sue as members and one other active Board, so archiving is never refused as the last one. */
async function seedProject(archived = false) {
  const projectId = `project-${++serial}`;
  await t.db.insert(projects).values({ id: projectId, name: `Project ${serial}`, archivedAt: archived ? 1 : null });
  await t.db.insert(projectMembers).values([{ projectId, userId: "cara" }, { projectId, userId: "sue" }]);
  await t.db.insert(boards).values({ id: `${projectId}-keep`, projectId, name: "Keep", position: 1024 });
  return projectId;
}
/** A fresh Board with Ready, Spare (empty), In Progress and Done, in its own Project unless one is given. */
async function seedBoard(projectId?: string, archived = false) {
  projectId ??= await seedProject();
  const n = ++serial;
  const boardId = `board-${n}`;
  await t.db.insert(boards).values({ id: boardId, projectId, name: `Board ${n}`, position: 100_000 + n * 1024, archivedAt: archived ? 1 : null });
  const names = ["Ready", "Spare", "In Progress", "Done"];
  await t.db.insert(boardColumns).values(names.map((name, i) => ({
    id: `${boardId}-c${i}`, boardId, name, position: (i + 1) * 1024, isDone: name === "Done",
  })));
  return { boardId, projectId, ready: `${boardId}-c0`, spare: `${boardId}-c1`, inProgress: `${boardId}-c2`, done: `${boardId}-c3` };
}
const columnsOf = async (boardId: string) =>
  t.db.select({ id: boardColumns.id, name: boardColumns.name, isDone: boardColumns.isDone }).from(boardColumns)
    .where(eq(boardColumns.boardId, boardId)).orderBy(asc(boardColumns.position), asc(boardColumns.id));
const activeBoardIds = async (projectId: string) =>
  (await t.db.select({ id: boards.id }).from(boards).where(and(eq(boards.projectId, projectId), sql`${boards.archivedAt} is null`))
    .orderBy(asc(boards.position), asc(boards.id))).map((row) => row.id);
/** Every Board and Column row of a Project, to prove a refused write changed nothing. */
const snapshot = async (projectId: string) => {
  const boardRows = await t.db.select().from(boards).where(eq(boards.projectId, projectId)).orderBy(asc(boards.id));
  const columnRows = boardRows.length
    ? await t.db.select().from(boardColumns).where(inArray(boardColumns.boardId, boardRows.map((b) => b.id))).orderBy(asc(boardColumns.id))
    : [];
  return { boardRows, columnRows };
};

beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
  await seedUser("admin");
  await seedUser("una");
  await seedPeerAdviser("amy");
  await seedPeerAdviser("cara");
  await seedPeerAdviser("sue", true);
  await seedPeerAdviser("sam", true);
  await t.db.insert(projects).values([
    { id: "project-custom", name: "Orientation Week" },
    { id: "project-solo", name: "One Board" },
  ]);
  await t.db.insert(projectMembers).values([
    { projectId: "project-custom", userId: "cara" },
    { projectId: "project-custom", userId: "sue" },
    { projectId: "project-solo", userId: "sue" },
  ]);
});
afterAll(() => t.dispose());
beforeEach(() => {
  state.current = null;
  state.bindings = { ADMIN_GOOGLE_SUBS: "sub-admin" };
});

type Board = Awaited<ReturnType<typeof seedBoard>>;
type Action = { name: string; ok: number; onArchivedBoard: number; body: (board: Board) => Promise<unknown> | unknown };
const order = async (b: Board) => (await columnsOf(b.boardId)).map((c) => c.id);
const actions: Action[] = [
  { name: "create a Board", ok: 201, onArchivedBoard: 201, body: (b) => ({ projectId: b.projectId, name: "Fresh" }) },
  { name: "rename a Board", ok: 200, onArchivedBoard: 403, body: (b) => ({ boardId: b.boardId, name: "Renamed" }) },
  { name: "move a Board", ok: 200, onArchivedBoard: 403, body: async (b) => ({ boardId: b.boardId, afterBoardId: null, expectedOrder: await activeBoardIds(b.projectId) }) },
  { name: "archive a Board", ok: 200, onArchivedBoard: 200, body: (b) => ({ boardId: b.boardId, archived: true }) },
  { name: "unarchive a Board", ok: 200, onArchivedBoard: 200, body: (b) => ({ boardId: b.boardId, archived: false }) },
  { name: "add a Column", ok: 201, onArchivedBoard: 403, body: (b) => ({ boardId: b.boardId, name: "Review" }) },
  { name: "rename a Column", ok: 200, onArchivedBoard: 403, body: (b) => ({ columnId: b.ready, name: "Backlog" }) },
  { name: "move a Column", ok: 200, onArchivedBoard: 403, body: async (b) => ({ columnId: b.done, afterColumnId: null, expectedOrder: await order(b) }) },
  { name: "delete a Column", ok: 200, onArchivedBoard: 403, body: (b) => ({ columnId: b.spare }) },
  { name: "choose the done Column", ok: 200, onArchivedBoard: 403, body: (b) => ({ columnId: b.inProgress }) },
];
const routeOf: Record<string, keyof typeof routes> = {
  "create a Board": "createBoard", "rename a Board": "renameBoard", "move a Board": "moveBoard", "archive a Board": "archiveBoard",
  "unarchive a Board": "archiveBoard", "add a Column": "addColumn", "rename a Column": "renameColumn", "move a Column": "moveColumn",
  "delete a Column": "deleteColumn", "choose the done Column": "markDone",
};

describe("the access table (section 15.2) for Board and Column changes", () => {
  // The status each actor gets when the Board is live; allowed actors' results come from the action itself.
  const actors = [
    { actor: "una", status: 403 },   // not a Peer Adviser or Administrator: refused before the body is read
    { actor: "amy", status: 404 },   // Peer Adviser outside the Project: its existence is not revealed
    { actor: "sam", status: 404 },   // SA outside the Project: SA rights only in their own Projects
    { actor: "cara", status: 403 },  // Peer Adviser member who is not an SA
    { actor: "sue", status: null },  // SA member
    { actor: "admin", status: null },
  ];
  const states = [
    { state: "live", archivedProject: false, archived: false },
    { state: "archived Board", archivedProject: false, archived: true },
    { state: "archived Project", archivedProject: true, archived: false },
  ];

  describe.each(actors)("$actor", ({ actor, status }) => {
    beforeEach(() => signIn(actor));

    describe.each(states)("on a $state", ({ state: where, archivedProject, archived }) => {
      it.each(actions)("$name", async (action) => {
        const project = await seedProject(archivedProject);
        const board = await seedBoard(project, archived);
        const before = await snapshot(project);
        const response = await call(routeOf[action.name], await action.body(board));
        const allowed = status === null;
        const expected = !allowed ? status!
          : where === "archived Project" ? 403
          : where === "archived Board" ? action.onArchivedBoard
          : action.ok;
        expect(response.status).toBe(expected);
        const after = await snapshot(project);
        const noOp = response.status === 200 && ((action.name === "unarchive a Board" && !archived) || (action.name === "archive a Board" && archived));
        if (response.status >= 400 || noOp) expect(after).toEqual(before);
        else expect(after).not.toEqual(before);
      });
    });
  });
});

describe("a new Board", () => {
  it("starts with Ready, In Progress and Done, with Done as the done Column, after the other Boards", async () => {
    await signIn("sue");
    const response = await call("createBoard", { projectId: "project-custom", name: "  Recruitment  " });
    expect(response.status).toBe(201);
    const body = (await response.json()) as { board: { id: string; name: string; boardType: string; archived: boolean }; columns: { name: string; isDone: boolean }[] };
    expect(body.board).toMatchObject({ name: "Recruitment", boardType: "kanban", archived: false });
    expect(body.columns.map((c: { name: string; isDone: boolean }) => [c.name, c.isDone])).toEqual([["Ready", false], ["In Progress", false], ["Done", true]]);
    const [row] = await t.db.select().from(boards).where(eq(boards.id, body.board.id));
    expect(row.createdByUserId).toBe("sue");
    expect((await activeBoardIds("project-custom")).at(-1)).toBe(body.board.id);
  });

  it("is refused past 20 active Boards in a Project, with no Board or Column left behind", async () => {
    await t.db.insert(projects).values({ id: "project-full", name: "Full" });
    await t.db.insert(boards).values(Array.from({ length: 20 }, (_, i) => ({ id: `full-${i}`, projectId: "project-full", name: `B${i}`, position: (i + 1) * 1024 })));
    await signIn("admin");
    const before = await snapshot("project-full");
    const response = await call("createBoard", { projectId: "project-full", name: "One too many" });
    expect(response.status).toBe(409);
    expect(await snapshot("project-full")).toEqual(before);
    expect(await t.db.select().from(boardColumns).where(sql`${boardColumns.boardId} not in (select id from ${boards})`)).toEqual([]);
  });

  it("is refused with a 400 for an empty or overlong name", async () => {
    await signIn("sue");
    expect((await call("createBoard", { projectId: "project-custom", name: "   " })).status).toBe(400);
    expect((await call("createBoard", { projectId: "project-custom", name: "x".repeat(65) })).status).toBe(400);
    expect((await call("createBoard", { projectId: "project-custom", name: "ok", boardType: "list" })).status).toBe(400);
  });
});

describe("archiving a Board", () => {
  it("makes it read-only, leaves it out of the default list, and keeps it readable on the Project", async () => {
    // Sky belongs to this Project only, so the Project list stays small enough to read in one query.
    const board = await seedBoard();
    await seedPeerAdviser("sky", true);
    await t.db.insert(projectMembers).values({ projectId: board.projectId, userId: "sky" });
    await signIn("sky");
    expect((await call("archiveBoard", { boardId: board.boardId, archived: true })).status).toBe(200);
    expect((await call("createTask", { boardId: board.boardId, columnId: board.ready, title: "Late" })).status).toBe(403);
    expect((await call("addColumn", { boardId: board.boardId, name: "Late" })).status).toBe(403);

    const actor = { user: { id: "sky", googleSub: "sub-sky", name: "sky name" }, isPeerAdviser: true, isAdministrator: false };
    const listed = (await listProjects(t.db, actor)).find((p) => p.id === board.projectId)!;
    expect(listed.boards.map((b) => b.id)).not.toContain(board.boardId);
    const { readProject } = await import("@/lib/portal/tasks");
    const read = await readProject(t.db, actor, board.projectId);
    expect((read.body as { boards: { id: string; archived: boolean }[] }).boards.find((b) => b.id === board.boardId)?.archived).toBe(true);
  });

  it("refuses to archive a Project's last active Board, a default Project's included", async () => {
    await t.db.insert(boards).values({ id: "board-solo", projectId: "project-solo", name: "Only", position: 1024 });
    await signIn("sue");
    expect((await call("archiveBoard", { boardId: "board-solo", archived: true })).status).toBe(409);
    await signIn("admin");
    expect((await call("archiveBoard", { boardId: "board-peer-advisers", archived: true })).status).toBe(409);
    const [row] = await t.db.select().from(boards).where(eq(boards.id, "board-peer-advisers"));
    expect(row.archivedAt).toBeNull();
  });

  it("can be undone, putting the Board back at the end of the active Boards", async () => {
    const board = await seedBoard(await seedProject(), true);
    await signIn("sue");
    expect((await call("archiveBoard", { boardId: board.boardId, archived: false })).status).toBe(200);
    expect((await activeBoardIds(board.projectId)).at(-1)).toBe(board.boardId);
    expect((await call("renameBoard", { boardId: board.boardId, name: "Back" })).status).toBe(200);
  });
});

describe("Columns", () => {
  beforeEach(() => signIn("sue"));

  it("refuses to delete a Column that holds Tasks, and the done Column", async () => {
    const board = await seedBoard();
    await t.db.insert(tasks).values({ id: `task-${board.boardId}`, boardId: board.boardId, columnId: board.inProgress, position: 1024, title: "Busy" });
    const holding = await call("deleteColumn", { columnId: board.inProgress });
    expect(holding.status).toBe(409);
    expect(((await holding.json()) as { error: string }).error).toMatch(/still holds Tasks/);
    const done = await call("deleteColumn", { columnId: board.done });
    expect(done.status).toBe(409);
    expect(((await done.json()) as { error: string }).error).toMatch(/done Column/);
    expect((await columnsOf(board.boardId)).map((c) => c.id)).toContain(board.inProgress);
  });

  it("moves the done mark so the Board always has exactly one done Column", async () => {
    const board = await seedBoard();
    expect((await call("markDone", { columnId: board.inProgress })).status).toBe(200);
    expect((await columnsOf(board.boardId)).filter((c) => c.isDone).map((c) => c.id)).toEqual([board.inProgress]);
    expect((await call("markDone", { columnId: board.inProgress })).status).toBe(200);
    expect((await columnsOf(board.boardId)).filter((c) => c.isDone).map((c) => c.id)).toEqual([board.inProgress]);
    expect((await call("deleteColumn", { columnId: board.done })).status).toBe(200);
  });

  it("caps a Board at 12 Columns", async () => {
    const board = await seedBoard();
    for (let i = 4; i < 12; i++) expect((await call("addColumn", { boardId: board.boardId, name: `C${i}` })).status).toBe(201);
    expect((await call("addColumn", { boardId: board.boardId, name: "Thirteenth" })).status).toBe(409);
    expect(await columnsOf(board.boardId)).toHaveLength(12);
  }, 20_000);

  it("refuses a Column from another Board as the place to move after", async () => {
    const board = await seedBoard();
    const other = await seedBoard();
    const response = await call("moveColumn", { columnId: board.done, afterColumnId: other.ready, expectedOrder: await order(board) });
    expect(response.status).toBe(400);
  });
});

describe("reordering (section 15.5)", () => {
  beforeEach(() => signIn("sue"));

  it("moves one Column after another and writes the new order", async () => {
    const board = await seedBoard();
    const response = await call("moveColumn", { columnId: board.done, afterColumnId: board.ready, expectedOrder: await order(board) });
    expect(response.status).toBe(200);
    expect(await order(board)).toEqual([board.ready, board.done, board.spare, board.inProgress]);
  });

  it("refuses a reorder sent from a stale order, changing nothing", async () => {
    const board = await seedBoard();
    const stale = await order(board);
    await call("addColumn", { boardId: board.boardId, name: "Someone else's" });
    const before = await order(board);
    const response = await call("moveColumn", { columnId: board.done, afterColumnId: null, expectedOrder: stale });
    expect(response.status).toBe(409);
    expect(await order(board)).toEqual(before);
  });

  it("lets only one of two reorders from the same page win", async () => {
    const board = await seedBoard();
    const read = await order(board);
    const results = await Promise.all([
      call("moveColumn", { columnId: board.done, afterColumnId: null, expectedOrder: read }),
      call("moveColumn", { columnId: board.ready, afterColumnId: board.done, expectedOrder: read }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  });

  it("renumbers the Columns when no gap is left, keeping the order", async () => {
    const board = await seedBoard();
    await t.db.update(boardColumns).set({ position: sql`case ${boardColumns.id} when ${board.ready} then 1 when ${board.spare} then 2 when ${board.inProgress} then 3 else 4 end` })
      .where(eq(boardColumns.boardId, board.boardId));
    const response = await call("moveColumn", { columnId: board.done, afterColumnId: board.ready, expectedOrder: await order(board) });
    expect(response.status).toBe(200);
    expect(await order(board)).toEqual([board.ready, board.done, board.spare, board.inProgress]);
  });

  it("moves an active Board first among its Project's active Boards", async () => {
    const board = await seedBoard();
    const response = await call("moveBoard", { boardId: board.boardId, afterBoardId: null, expectedOrder: await activeBoardIds(board.projectId) });
    expect(response.status).toBe(200);
    expect((await activeBoardIds(board.projectId))[0]).toBe(board.boardId);
  });
});

describe("default Projects follow roles", () => {
  it("lets an SA manage the Student Assistants Board and refuses a Peer Adviser on the Peer Advisers Board", async () => {
    await signIn("sam");
    expect((await call("addColumn", { boardId: "board-student-assistants", name: "Review" })).status).toBe(201);
    await signIn("amy");
    expect((await call("addColumn", { boardId: "board-peer-advisers", name: "Review" })).status).toBe(403);
    expect((await columnsOf("board-peer-advisers")).map((c) => c.name)).toEqual(["Ready", "In Progress", "Done"]);
  });
});

describe("the database itself", () => {
  it("refuses to delete a Column holding Tasks, a second done Column, and a Task on another Board's Column", async () => {
    const board = await seedBoard();
    await t.db.insert(tasks).values({ id: `raw-${board.boardId}`, boardId: board.boardId, columnId: board.ready, position: 1024, title: "Raw" });
    await expect(t.d1.prepare("delete from board_columns where id = ?").bind(board.ready).run()).rejects.toThrow(/FOREIGN KEY/);
    await expect(t.d1.prepare("update board_columns set is_done = 1 where id = ?").bind(board.ready).run()).rejects.toThrow(/UNIQUE/);
    await expect(t.d1.prepare("insert into tasks (id, board_id, column_id, position, title) values ('cross', 'board-officers', ?, 1, 'x')")
      .bind(board.ready).run()).rejects.toThrow(/FOREIGN KEY/);
  });
});

describe("the mutation guard", () => {
  it("refuses a cross-origin request before reading the body", async () => {
    await signIn("sue");
    const board = await seedBoard();
    const response = await call("addColumn", { boardId: board.boardId, name: "x" }, { origin: "https://evil.example" });
    expect(response.status).toBe(403);
    expect(await columnsOf(board.boardId)).toHaveLength(4);
  });
});
