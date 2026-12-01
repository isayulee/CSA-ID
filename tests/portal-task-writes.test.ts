import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { asc, eq } from "drizzle-orm";
import { boardColumns, boards, peerAdvisers, projectMembers, projects, taskAssignees, tasks, users } from "@/lib/db/schema";
import { createTestDb } from "./helpers";

type TestDb = Awaited<ReturnType<typeof createTestDb>>;
const state = vi.hoisted(() => ({ db: null as unknown, current: null as unknown, bindings: {} as Record<string, unknown> }));

vi.mock("@/lib/db", () => ({ getDb: () => state.db }));
vi.mock("@/lib/cloudflare", () => ({ getBindings: () => state.bindings }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentAccount: async () => state.current }));

const structureRoute = await import("@/app/api/portal/tasks/structure/route");
const createRoute = await import("@/app/api/portal/tasks/create/route");
const updateRoute = await import("@/app/api/portal/tasks/update/route");
const moveRoute = await import("@/app/api/portal/tasks/move/route");
const deleteRoute = await import("@/app/api/portal/tasks/delete/route");
const { positionBetween } = await import("@/lib/portal/task-writes");

let t: TestDb;
const ORIGIN = "http://localhost:3100";
const post = (path: string, body: unknown, headers: Record<string, string> = { origin: ORIGIN }) =>
  new Request(`${ORIGIN}/api/portal/tasks/${path}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
const create = (body: unknown) => createRoute.POST(post("create", body));
const update = (body: unknown) => updateRoute.POST(post("update", body));
const move = (body: unknown) => moveRoute.POST(post("move", body));
const remove = (body: unknown) => deleteRoute.POST(post("delete", body));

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
async function seedTask(assignees: string[] = [], where: { boardId?: string; columnId?: string; position?: number } = {}) {
  const id = `task-${++serial}`;
  await t.db.insert(tasks).values({
    id, boardId: where.boardId ?? "board-custom", columnId: where.columnId ?? "column-custom-ready",
    position: where.position ?? 1024 * serial, title: `Task ${serial}`,
  });
  if (assignees.length) await t.db.insert(taskAssignees).values(assignees.map((userId) => ({ taskId: id, userId })));
  return id;
}
const readTask = async (id: string) => (await t.db.select().from(tasks).where(eq(tasks.id, id)))[0];
const assigneesOf = async (id: string) =>
  (await t.db.select({ userId: taskAssignees.userId }).from(taskAssignees).where(eq(taskAssignees.taskId, id)).orderBy(asc(taskAssignees.userId))).map((r) => r.userId);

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
    { id: "project-archived", name: "Old Drive", archivedAt: 1 },
  ]);
  await t.db.insert(projectMembers).values([
    { projectId: "project-custom", userId: "cara" },
    { projectId: "project-custom", userId: "sue" },
    { projectId: "project-archived", userId: "cara" },
  ]);
  await t.db.insert(boards).values([
    { id: "board-custom", projectId: "project-custom", name: "Plan", position: 1024 },
    { id: "board-frozen", projectId: "project-custom", name: "Frozen", position: 2048, archivedAt: 1 },
    { id: "board-in-archived", projectId: "project-archived", name: "Plan", position: 1024 },
  ]);
  await t.db.insert(boardColumns).values([
    { id: "column-custom-ready", boardId: "board-custom", name: "Ready", position: 1024 },
    { id: "column-custom-other", boardId: "board-custom", name: "Other", position: 2048 },
    { id: "column-custom-tight", boardId: "board-custom", name: "Tight", position: 3072 },
    { id: "column-custom-done", boardId: "board-custom", name: "Done", position: 4096, isDone: true },
    { id: "column-frozen", boardId: "board-frozen", name: "Ready", position: 1024 },
    { id: "column-in-archived", boardId: "board-in-archived", name: "Ready", position: 1024 },
  ]);
});
afterAll(() => t.dispose());
beforeEach(() => {
  state.current = null;
  state.bindings = { ADMIN_GOOGLE_SUBS: "sub-admin" };
});

describe("positionBetween", () => {
  it("opens a gap of 1024 at either end of a Column, and an empty one", () => {
    expect(positionBetween(null, null)).toBe(1024);
    expect(positionBetween(2048, null)).toBe(3072);
    expect(positionBetween(null, 2048)).toBe(1024);
  });

  it("takes the midpoint between two neighbours", () => {
    expect(positionBetween(1024, 2048)).toBe(1536);
    expect(positionBetween(1, 4)).toBe(2);
  });

  it("returns null when no integer fits, so the Column gets renumbered", () => {
    expect(positionBetween(1, 2)).toBeNull();
    expect(positionBetween(5, 5)).toBeNull();
  });
});

describe("the access table (section 15.2) on a custom Project", () => {
  type Row = { actor: string; create: number; edit: number; assign: number; remove: number; moveOwn: number; moveOther: number };
  const rows: Row[] = [
    { actor: "una", create: 403, edit: 403, assign: 403, remove: 403, moveOwn: 403, moveOther: 403 },
    { actor: "amy", create: 404, edit: 404, assign: 404, remove: 404, moveOwn: 404, moveOther: 404 },
    { actor: "sam", create: 404, edit: 404, assign: 404, remove: 404, moveOwn: 404, moveOther: 404 },
    { actor: "cara", create: 403, edit: 403, assign: 403, remove: 403, moveOwn: 200, moveOther: 403 },
    { actor: "sue", create: 201, edit: 200, assign: 200, remove: 200, moveOwn: 200, moveOther: 200 },
    { actor: "admin", create: 201, edit: 200, assign: 200, remove: 200, moveOwn: 200, moveOther: 200 },
  ];

  describe.each(rows)("$actor", (row) => {
    beforeEach(() => signIn(row.actor));

    it(`create gets ${row.create}`, async () => {
      const response = await create({ boardId: "board-custom", columnId: "column-custom-ready", title: "New" });
      expect(response.status).toBe(row.create);
    });

    it(`edit gets ${row.edit}`, async () => {
      const id = await seedTask();
      const response = await update({ taskId: id, version: 1, title: "Renamed" });
      expect(response.status).toBe(row.edit);
      expect((await readTask(id)).title).toBe(row.edit === 200 ? "Renamed" : `Task ${serial}`);
    });

    it(`assign gets ${row.assign}`, async () => {
      const id = await seedTask();
      const response = await update({ taskId: id, version: 1, assigneeIds: ["cara"] });
      expect(response.status).toBe(row.assign);
      expect(await assigneesOf(id)).toEqual(row.assign === 200 ? ["cara"] : []);
    });

    it(`delete gets ${row.remove}`, async () => {
      const id = await seedTask();
      const response = await remove({ taskId: id, version: 1 });
      expect(response.status).toBe(row.remove);
      expect(Boolean(await readTask(id))).toBe(row.remove !== 200);
    });

    it(`moving a Task assigned to them gets ${row.moveOwn}`, async () => {
      const id = await seedTask([row.actor === "una" || row.actor === "admin" ? "sue" : row.actor]);
      const response = await move({ taskId: id, version: 1, columnId: "column-custom-other", afterTaskId: null });
      expect(response.status).toBe(row.moveOwn);
      expect((await readTask(id)).columnId).toBe(row.moveOwn === 200 ? "column-custom-other" : "column-custom-ready");
    });

    it(`moving a Task assigned to someone else gets ${row.moveOther}`, async () => {
      const id = await seedTask(["sue"]);
      const response = await move({ taskId: id, version: 1, columnId: "column-custom-other", afterTaskId: null });
      expect(response.status).toBe(row.moveOther);
      expect((await readTask(id)).columnId).toBe(row.moveOther === 200 ? "column-custom-other" : "column-custom-ready");
    });
  });
});

describe("default Projects follow roles", () => {
  it("lets a Peer Adviser move only their own Task on the Peer Advisers Board, and an SA manage it", async () => {
    const ready = { boardId: "board-peer-advisers", columnId: "column-peer-advisers-ready" };
    const mine = await seedTask(["amy"], ready);
    const hers = await seedTask(["cara"], ready);
    await signIn("amy");
    expect((await move({ taskId: hers, version: 1, columnId: "column-peer-advisers-done", afterTaskId: null })).status).toBe(403);
    expect((await move({ taskId: mine, version: 1, columnId: "column-peer-advisers-done", afterTaskId: null })).status).toBe(200);
    expect((await update({ taskId: mine, version: 2, title: "Mine now" })).status).toBe(403);
    await signIn("sam");
    expect((await update({ taskId: mine, version: 2, title: "Retitled" })).status).toBe(200);
  });

  it("hides the Student Assistants Board from a Peer Adviser who is not an SA", async () => {
    const id = await seedTask(["amy"], { boardId: "board-student-assistants", columnId: "column-student-assistants-ready" });
    await signIn("amy");
    expect((await move({ taskId: id, version: 1, columnId: "column-student-assistants-done", afterTaskId: null })).status).toBe(404);
  });
});

describe("what a Peer Adviser who is not an SA can change", () => {
  it("is the Column and position of their own Task, and nothing else", async () => {
    const id = await seedTask(["cara"]);
    await signIn("cara");
    expect((await update({ taskId: id, version: 1, title: "Mine" })).status).toBe(403);
    expect((await update({ taskId: id, version: 1, description: "More" })).status).toBe(403);
    expect((await update({ taskId: id, version: 1, assigneeIds: [] })).status).toBe(403);
    const response = await move({ taskId: id, version: 1, columnId: "column-custom-done", afterTaskId: null });
    expect(response.status).toBe(200);
    const row = await readTask(id);
    expect(row).toMatchObject({ columnId: "column-custom-done", title: `Task ${serial}`, version: 2, updatedByUserId: "cara" });
    expect(await assigneesOf(id)).toEqual(["cara"]);
  });
});

describe("creating a Task", () => {
  beforeEach(() => signIn("sue"));

  it("appends to the end of the Column and returns the Task with its assignees", async () => {
    const last = await seedTask([], { columnId: "column-custom-other", position: 5000 });
    const response = await create({
      boardId: "board-custom", columnId: "column-custom-other", title: "  Plan the tour  ", description: "Bring maps",
      dueOn: "2026-12-24", assigneeIds: ["cara", "cara", "sue"],
    });
    expect(response.status).toBe(201);
    const { task } = await response.json() as { task: Record<string, unknown> };
    expect(task).toMatchObject({
      title: "Plan the tour", description: "Bring maps", dueOn: "2026-12-24", columnId: "column-custom-other", position: 6024, version: 1,
      assignees: [{ userId: "cara", name: "cara name" }, { userId: "sue", name: "sue name" }],
    });
    const row = await readTask(task.id as string);
    expect(row).toMatchObject({ createdByUserId: "sue", updatedByUserId: "sue", boardId: "board-custom" });
    expect((await readTask(last)).position).toBe(5000);
  });

  it("starts an empty Column at 1024", async () => {
    await t.db.insert(boardColumns).values({ id: "column-empty", boardId: "board-custom", name: "Empty", position: 9000 });
    const response = await create({ boardId: "board-custom", columnId: "column-empty", title: "First" });
    expect((await response.json() as { task: { position: number } }).task.position).toBe(1024);
  });

  it.each([
    ["an empty title", { title: "   " }],
    ["a title over 200 characters", { title: "x".repeat(201) }],
    ["a description over 4000 characters", { description: "x".repeat(4001) }],
    ["a date that does not exist", { dueOn: "2026-02-30" }],
    ["an unknown field", { status: "done" }],
  ])("refuses %s", async (_label, extra) => {
    const response = await create({ boardId: "board-custom", columnId: "column-custom-ready", title: "Ok", ...extra });
    expect(response.status).toBe(400);
  });

  it("refuses a Column that belongs to another Board, without a 500", async () => {
    const response = await create({ boardId: "board-custom", columnId: "column-peer-advisers-ready", title: "Stray" });
    expect(response.status).toBe(400);
  });

  it("answers 404 for a Board that does not exist", async () => {
    expect((await create({ boardId: "nope", columnId: "column-custom-ready", title: "Ghost" })).status).toBe(404);
  });
});

describe("editing a Task", () => {
  beforeEach(() => signIn("sue"));

  it("changes the given fields, replaces the assignees, and bumps the version", async () => {
    const id = await seedTask(["cara"]);
    const response = await update({ taskId: id, version: 1, description: "Notes", dueOn: "2026-12-01", assigneeIds: ["sue"] });
    expect(response.status).toBe(200);
    const { task } = await response.json() as { task: Record<string, unknown> };
    expect(task).toMatchObject({ id, title: `Task ${serial}`, description: "Notes", dueOn: "2026-12-01", version: 2, assignees: [{ userId: "sue", name: "sue name" }] });
    expect(await assigneesOf(id)).toEqual(["sue"]);
    expect(await readTask(id)).toMatchObject({ updatedByUserId: "sue" });
  });

  it("clears the due date and every assignee when asked", async () => {
    const id = await seedTask(["cara"]);
    await t.db.update(tasks).set({ dueOn: "2026-12-01" }).where(eq(tasks.id, id));
    expect((await update({ taskId: id, version: 1, dueOn: null, assigneeIds: [] })).status).toBe(200);
    expect((await readTask(id)).dueOn).toBeNull();
    expect(await assigneesOf(id)).toEqual([]);
  });

  it("refuses an edit that changes nothing", async () => {
    const id = await seedTask();
    expect((await update({ taskId: id, version: 1 })).status).toBe(400);
  });

  it("answers 404 for a Task that does not exist", async () => {
    expect((await update({ taskId: "nope", version: 1, title: "Ghost" })).status).toBe(404);
  });
});

describe("assignee validation", () => {
  beforeEach(() => signIn("admin"));

  it("refuses a Peer Adviser who is not a member of the Project", async () => {
    const id = await seedTask(["cara"]);
    expect((await update({ taskId: id, version: 1, assigneeIds: ["amy"] })).status).toBe(400);
    expect(await assigneesOf(id)).toEqual(["cara"]);
    expect((await readTask(id)).version).toBe(1);
  });

  it("refuses an Administrator who has no Peer Adviser row, and a User who does not exist", async () => {
    const id = await seedTask();
    expect((await update({ taskId: id, version: 1, assigneeIds: ["admin"] })).status).toBe(400);
    expect((await update({ taskId: id, version: 1, assigneeIds: ["ghost"] })).status).toBe(400);
    expect((await create({ boardId: "board-custom", columnId: "column-custom-ready", title: "x", assigneeIds: ["una"] })).status).toBe(400);
  });

  it("accepts default Project members by role and refuses others", async () => {
    const id = await seedTask([], { boardId: "board-student-assistants", columnId: "column-student-assistants-ready" });
    expect((await update({ taskId: id, version: 1, assigneeIds: ["amy"] })).status).toBe(400);
    expect((await update({ taskId: id, version: 1, assigneeIds: ["sam", "sue"] })).status).toBe(200);
  });

  it("allows 20 assignees and refuses 21", async () => {
    const id = await seedTask();
    const ids: string[] = [];
    for (let i = 0; i < 21; i++) {
      await seedPeerAdviser(`bulk${i}`);
      await t.db.insert(projectMembers).values({ projectId: "project-custom", userId: `bulk${i}` });
      ids.push(`bulk${i}`);
    }
    expect((await update({ taskId: id, version: 1, assigneeIds: ids })).status).toBe(400);
    expect(await assigneesOf(id)).toEqual([]);
    expect((await update({ taskId: id, version: 1, assigneeIds: [...ids.slice(0, 20), ids[0]] })).status).toBe(200);
    expect(await assigneesOf(id)).toHaveLength(20);
  });
});

describe("stale versions", () => {
  beforeEach(() => signIn("sue"));

  it("answer 409 on update, move and delete and leave the row unchanged", async () => {
    const id = await seedTask(["cara"]);
    expect((await update({ taskId: id, version: 1, title: "First" })).status).toBe(200);
    const before = await readTask(id);

    expect((await update({ taskId: id, version: 1, title: "Second", assigneeIds: ["sue"] })).status).toBe(409);
    expect((await move({ taskId: id, version: 1, columnId: "column-custom-other", afterTaskId: null })).status).toBe(409);
    expect((await remove({ taskId: id, version: 1 })).status).toBe(409);

    expect(await readTask(id)).toEqual(before);
    expect(await assigneesOf(id)).toEqual(["cara"]);
  });

  it("answer 409 to a Peer Adviser moving their own Task from a stale page", async () => {
    const id = await seedTask(["cara"]);
    await update({ taskId: id, version: 1, description: "Changed" });
    await signIn("cara");
    expect((await move({ taskId: id, version: 1, columnId: "column-custom-other", afterTaskId: null })).status).toBe(409);
    expect((await readTask(id)).columnId).toBe("column-custom-ready");
  });
});

describe("moving a Task", () => {
  beforeEach(() => signIn("sue"));

  async function order(columnId: string) {
    return (await t.db.select({ id: tasks.id, position: tasks.position }).from(tasks).where(eq(tasks.columnId, columnId)).orderBy(asc(tasks.position), asc(tasks.id)));
  }

  it("changes only the moved Task's row and puts it after the chosen Task", async () => {
    const column = "column-after";
    await t.db.insert(boardColumns).values({ id: column, boardId: "board-custom", name: "After", position: 9100 });
    const first = await seedTask([], { columnId: column, position: 1024 });
    const second = await seedTask([], { columnId: column, position: 2048 });
    const mover = await seedTask();
    const response = await move({ taskId: mover, version: 1, columnId: column, afterTaskId: first });
    expect(response.status).toBe(200);
    const { task } = await response.json() as { task: Record<string, unknown> };
    expect(task).toMatchObject({ id: mover, columnId: column, position: 1536, version: 2 });
    expect((await order(column)).map((r) => r.id)).toEqual([first, mover, second]);
    expect((await readTask(first)).version).toBe(1);
    expect((await readTask(second)).position).toBe(2048);
  });

  it("puts a Task at the top of the Column when afterTaskId is null", async () => {
    const column = "column-top";
    await t.db.insert(boardColumns).values({ id: column, boardId: "board-custom", name: "Top", position: 9200 });
    const existing = await seedTask([], { columnId: column, position: 1024 });
    const mover = await seedTask();
    expect((await move({ taskId: mover, version: 1, columnId: column, afterTaskId: null })).status).toBe(200);
    expect((await order(column)).map((r) => r.id)).toEqual([mover, existing]);
  });

  it("renumbers just that Column when no gap is left, then lands the Task between", async () => {
    const column = "column-custom-tight";
    const a = await seedTask([], { columnId: column, position: 1 });
    const b = await seedTask([], { columnId: column, position: 2 });
    const bystander = await seedTask([], { columnId: "column-custom-other", position: 7 });
    const mover = await seedTask();
    const response = await move({ taskId: mover, version: 1, columnId: column, afterTaskId: a });
    expect(response.status).toBe(200);
    const rows = await order(column);
    expect(rows.map((r) => r.id)).toEqual([a, mover, b]);
    expect(rows.find((r) => r.id === a)!.position).toBe(1024);
    expect(rows.find((r) => r.id === b)!.position).toBe(2048);
    expect(rows.find((r) => r.id === mover)!.position).toBe(1536);
    expect((await readTask(bystander)).position).toBe(7);
  });

  it("refuses a Column of another Board, a neighbour outside the Column, and a Task placed after itself", async () => {
    const mover = await seedTask();
    const elsewhere = await seedTask([], { columnId: "column-custom-other" });
    expect((await move({ taskId: mover, version: 1, columnId: "column-peer-advisers-ready", afterTaskId: null })).status).toBe(400);
    expect((await move({ taskId: mover, version: 1, columnId: "column-custom-done", afterTaskId: elsewhere })).status).toBe(400);
    expect((await move({ taskId: mover, version: 1, columnId: "column-custom-done", afterTaskId: mover })).status).toBe(400);
    expect(await readTask(mover)).toMatchObject({ columnId: "column-custom-ready", version: 1 });
  });
});

describe("archived Boards and Projects", () => {
  it("refuse every Task write and leave the rows unchanged", async () => {
    await signIn("admin");
    const frozen = await seedTask([], { boardId: "board-frozen", columnId: "column-frozen" });
    const inArchived = await seedTask([], { boardId: "board-in-archived", columnId: "column-in-archived" });
    const before = [await readTask(frozen), await readTask(inArchived)];
    for (const [id, boardId, columnId] of [[frozen, "board-frozen", "column-frozen"], [inArchived, "board-in-archived", "column-in-archived"]]) {
      expect((await create({ boardId, columnId, title: "Into archive" })).status).toBe(403);
      expect((await update({ taskId: id, version: 1, title: "Renamed" })).status).toBe(403);
      expect((await move({ taskId: id, version: 1, columnId, afterTaskId: null })).status).toBe(403);
      expect((await remove({ taskId: id, version: 1 })).status).toBe(403);
    }
    expect([await readTask(frozen), await readTask(inArchived)]).toEqual(before);
    expect(await t.db.select().from(tasks).where(eq(tasks.title, "Into archive"))).toEqual([]);
  });

  it("refuse a Peer Adviser's move of their own Task", async () => {
    const id = await seedTask(["cara"], { boardId: "board-in-archived", columnId: "column-in-archived" });
    await signIn("cara");
    expect((await move({ taskId: id, version: 1, columnId: "column-in-archived", afterTaskId: null })).status).toBe(403);
  });
});

describe("the mutation guard", () => {
  it("refuses a bad Origin and a missing Session before reading the body", async () => {
    await signIn("sue");
    const body = { boardId: "board-custom", columnId: "column-custom-ready", title: "Blocked" };
    expect((await createRoute.POST(post("create", body, { origin: "https://evil.example" }))).status).toBe(403);
    state.current = null;
    expect((await create(body)).status).toBe(401);
    expect(await t.db.select().from(tasks).where(eq(tasks.title, "Blocked"))).toEqual([]);
  });
});

describe("Board and Column management", () => {
  const structure = (body: unknown) => structureRoute.POST(post("structure", body));

  it.each([["amy", 404], ["sam", 404], ["cara", 403]])("refuses Board and Column changes for %s", async (actor, status) => {
    await signIn(actor);
    const boardId = "board-custom";
    const columnId = "column-custom-other";
    for (const action of [
      { action: "create-board", projectId: "project-custom", name: "Unauthorized" },
      { action: "rename-board", boardId, name: "Unauthorized" },
      { action: "move-board", boardId, direction: 1 },
      { action: "archive-board", boardId },
      { action: "add-column", boardId, name: "Unauthorized" },
      { action: "rename-column", boardId, columnId, name: "Unauthorized" },
      { action: "move-column", boardId, columnId, direction: 1 },
      { action: "delete-column", boardId, columnId },
      { action: "done-column", boardId, columnId },
    ]) {
      expect((await structure(action)).status).toBe(status);
    }
  });

  it("creates the default Columns and keeps an archived Board read-only", async () => {
    await signIn("sue");
    const created = await structure({ action: "create-board", projectId: "project-custom", name: "New Board" });
    expect(created.status).toBe(201);
    const data = await created.json();
    if (!data || typeof data !== "object" || !("boardId" in data) || typeof data.boardId !== "string") {
      throw new Error("Expected the new Board ID");
    }
    const { boardId } = data;
    expect((await structure({ action: "move-board", boardId, direction: -1 })).status).toBe(200);
    const orderedBoards = await t.db.select().from(boards).where(eq(boards.projectId, "project-custom")).orderBy(asc(boards.position));
    expect(orderedBoards.filter(({ archivedAt }) => archivedAt === null).map(({ id }) => id)).toEqual([boardId, "board-custom"]);
    const columns = await t.db.select().from(boardColumns).where(eq(boardColumns.boardId, boardId)).orderBy(asc(boardColumns.position));
    expect(columns.map(({ name, isDone }) => [name, isDone])).toEqual([
      ["Ready", false], ["In Progress", false], ["Done", true],
    ]);
    const columnId = columns[0].id;
    await seedTask([], { boardId, columnId });
    expect((await structure({ action: "delete-column", boardId, columnId })).status).toBe(409);
    expect((await structure({ action: "add-column", boardId, name: "Review" })).status).toBe(200);
    expect((await structure({ action: "move-column", boardId, columnId, direction: 1 })).status).toBe(200);
    const orderedColumns = await t.db.select().from(boardColumns).where(eq(boardColumns.boardId, boardId)).orderBy(asc(boardColumns.position));
    expect(orderedColumns.map(({ name }) => name)).toEqual(["In Progress", "Ready", "Done", "Review"]);
    expect((await structure({ action: "done-column", boardId, columnId })).status).toBe(200);
    expect((await t.db.select().from(boardColumns).where(eq(boardColumns.boardId, boardId))).filter(({ isDone }) => isDone)
      .map(({ id }) => id)).toEqual([columnId]);
    expect((await structure({ action: "archive-board", boardId })).status).toBe(200);
    expect((await structure({ action: "add-column", boardId, name: "Archived" })).status).toBe(403);
  });
});
