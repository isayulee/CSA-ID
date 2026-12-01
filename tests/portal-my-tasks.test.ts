import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, like } from "drizzle-orm";
import { boardColumns, boards, peerAdvisers, projectMembers, projects, taskAssignees, tasks, users } from "@/lib/db/schema";
import { chunk } from "@/lib/portal/batch";
import type { MyTask } from "@/lib/portal/tasks";
import { createTestDb } from "./helpers";

type TestDb = Awaited<ReturnType<typeof createTestDb>>;
const state = vi.hoisted(() => ({ db: null as unknown, current: null as unknown, bindings: {} as Record<string, unknown> }));

vi.mock("@/lib/db", () => ({ getDb: () => state.db }));
vi.mock("@/lib/cloudflare", () => ({ getBindings: () => state.bindings }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentAccount: async () => state.current }));

const myTasksRoute = await import("@/app/api/portal/tasks/mine/route");

let t: TestDb;
const getMyTasks = () => myTasksRoute.GET(new Request("http://localhost:3100/api/portal/tasks/mine"));


async function seedUser(id: string) {
  await t.db.insert(users).values({ id, googleSub: `sub-${id}`, email: `${id}@example.test`, name: `${id} name` });
}
async function seedPeerAdviser(id: string, roles: { studentAssistant?: boolean } = {}) {
  await seedUser(id);
  await t.db.insert(peerAdvisers).values({ userId: id, campusId: "intramuros", studentAssistant: roles.studentAssistant ?? false });
}
const signIn = async (id: string) => {
  const [user] = await t.db.select().from(users).where(eq(users.id, id));
  state.current = { user, profile: null };
};
const myTaskIds = async (id: string) => {
  await signIn(id);
  const response = await getMyTasks();
  expect(response.status).toBe(200);
  const body = await response.json() as { tasks: MyTask[] };
  return body.tasks.map((task) => task.id);
};
const assign = (taskId: string, ...userIds: string[]) => t.db.insert(taskAssignees).values(userIds.map((userId) => ({ taskId, userId })));

beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
  await seedUser("admin");
  await seedUser("una");
  await seedPeerAdviser("amy");
  await seedPeerAdviser("sam", { studentAssistant: true });

  // A custom Project Sam belongs to, with a live Board and an archived one, and an archived Project.
  await t.db.insert(projects).values([
    { id: "project-custom", name: "Orientation Week" },
    { id: "project-archived", name: "Old Drive", archivedAt: 1 },
  ]);
  await t.db.insert(projectMembers).values([
    { projectId: "project-custom", userId: "sam" },
    { projectId: "project-archived", userId: "sam" },
  ]);
  await t.db.insert(boards).values([
    { id: "board-custom", projectId: "project-custom", name: "Plan", position: 1024 },
    { id: "board-custom-old", projectId: "project-custom", name: "Last term", position: 2048, archivedAt: 1 },
    { id: "board-archived", projectId: "project-archived", name: "Plan", position: 1024 },
  ]);
  await t.db.insert(boardColumns).values([
    { id: "column-custom-todo", boardId: "board-custom", name: "To do", position: 1024 },
    { id: "column-custom-done", boardId: "board-custom", name: "Done", position: 2048, isDone: true },
    { id: "column-custom-old", boardId: "board-custom-old", name: "To do", position: 1024 },
    { id: "column-archived", boardId: "board-archived", name: "To do", position: 1024 },
  ]);

  await t.db.insert(tasks).values([
    { id: "task-undated", boardId: "board-peer-advisers", columnId: "column-peer-advisers-ready", position: 1024, title: "Undated" },
    { id: "task-later", boardId: "board-custom", columnId: "column-custom-todo", position: 1024, title: "Later", dueOn: "2026-12-20" },
    { id: "task-today", boardId: "board-student-assistants", columnId: "column-student-assistants-in-progress", position: 1024, title: "Today", dueOn: "2026-12-02" },
    { id: "task-past", boardId: "board-peer-advisers", columnId: "column-peer-advisers-ready", position: 2048, title: "Past", dueOn: "2026-12-01" },
    { id: "task-finished", boardId: "board-custom", columnId: "column-custom-done", position: 1024, title: "Finished", dueOn: "2026-11-01" },
    { id: "task-old-board", boardId: "board-custom-old", columnId: "column-custom-old", position: 1024, title: "Old board" },
    { id: "task-old-project", boardId: "board-archived", columnId: "column-archived", position: 1024, title: "Old project" },
    { id: "task-amy", boardId: "board-peer-advisers", columnId: "column-peer-advisers-ready", position: 3072, title: "Amy only" },
  ]);
  await assign("task-undated", "sam");
  await assign("task-later", "sam");
  await assign("task-today", "sam");
  await assign("task-past", "sam", "amy");
  await assign("task-finished", "sam");
  await assign("task-old-board", "sam");
  await assign("task-old-project", "sam");
  await assign("task-amy", "amy");
});
afterAll(() => t.dispose());
beforeEach(() => {
  state.current = null;
  state.bindings = { ADMIN_GOOGLE_SUBS: "sub-admin" };
  // 00:30 on 2 December in Asia/Manila, still 1 December in UTC.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-01T16:30:00Z"));
});
afterEach(() => vi.useRealTimers());

describe("GET /api/portal/tasks/mine", () => {
  it("lists the viewer's open Tasks across Projects by due date, undated last, flagging overdue ones by Manila's date", async () => {
    await signIn("sam");
    const response = await getMyTasks();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const body = await response.json() as { tasks: MyTask[] };
    expect(body.tasks.map((task) => [task.id, task.dueOn, task.overdue])).toEqual([
      ["task-past", "2026-12-01", true],
      ["task-today", "2026-12-02", false],
      ["task-later", "2026-12-20", false],
      ["task-undated", null, false],
    ]);
    expect(body.tasks[1]).toEqual({
      id: "task-today", title: "Today", dueOn: "2026-12-02", overdue: false,
      project: { id: "project-student-assistants", name: "Student Assistants" },
      board: { id: "board-student-assistants", name: "Board" },
      column: { id: "column-student-assistants-in-progress", name: "In Progress" },
    });
  });

  it("never returns another person's Tasks", async () => {
    expect(await myTaskIds("amy")).toEqual(["task-past", "task-amy"]);
  });

  it("drops Tasks from a Project the viewer no longer belongs to", async () => {
    await t.db.update(peerAdvisers).set({ studentAssistant: false }).where(eq(peerAdvisers.userId, "sam"));
    await t.db.delete(projectMembers).where(eq(projectMembers.projectId, "project-custom"));
    try {
      expect(await myTaskIds("sam")).toEqual(["task-past", "task-undated"]);
    } finally {
      await t.db.update(peerAdvisers).set({ studentAssistant: true }).where(eq(peerAdvisers.userId, "sam"));
      await t.db.insert(projectMembers).values({ projectId: "project-custom", userId: "sam" });
    }
  });

  it("is empty for an Administrator with no assigned Tasks", async () => {
    expect(await myTaskIds("admin")).toEqual([]);
  });

  it("reaches past D1's 100-parameter cap when the viewer can reach more than 100 Projects", async () => {
    await seedPeerAdviser("ada");
    state.bindings = { ADMIN_GOOGLE_SUBS: "sub-ada" };
    const many = Array.from({ length: 120 }, (_, i) => `project-bulk-${i}`);
    for (const ids of chunk(many, 40)) await t.db.insert(projects).values(ids.map((id) => ({ id, name: id })));
    await t.db.insert(boards).values({ id: "board-bulk", projectId: many[119], name: "Plan", position: 1024 });
    await t.db.insert(boardColumns).values({ id: "column-bulk", boardId: "board-bulk", name: "To do", position: 1024 });
    await t.db.insert(tasks).values({ id: "task-bulk", boardId: "board-bulk", columnId: "column-bulk", position: 1024, title: "Bulk" });
    await assign("task-bulk", "ada");
    try {
      expect(await myTaskIds("ada")).toEqual(["task-bulk"]);
    } finally {
      await t.db.delete(tasks).where(eq(tasks.id, "task-bulk"));
      await t.db.delete(projects).where(like(projects.id, "project-bulk-%"));
    }
  });

  it("reaches nothing for a User who is neither a Peer Adviser nor an Administrator", async () => {
    await signIn("una");
    expect((await getMyTasks()).status).toBe(403);
    state.current = null;
    expect((await getMyTasks()).status).toBe(401);
  });
});
