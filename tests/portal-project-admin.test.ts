import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { and, asc, eq, sql } from "drizzle-orm";
import { adminAuditLog, boardColumns, boards, peerAdvisers, projectMembers, projects, taskAssignees, tasks, users } from "@/lib/db/schema";
import { createTestDb } from "./helpers";

type TestDb = Awaited<ReturnType<typeof createTestDb>>;
const state = vi.hoisted(() => ({ db: null as unknown, current: null as unknown, bindings: {} as Record<string, unknown> }));

vi.mock("@/lib/db", () => ({ getDb: () => state.db }));
vi.mock("@/lib/cloudflare", () => ({ getBindings: () => state.bindings }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentAccount: async () => state.current }));

const routes = {
  create: await import("@/app/api/admin/projects/create/route"),
  rename: await import("@/app/api/admin/projects/rename/route"),
  archive: await import("@/app/api/admin/projects/archive/route"),
  members: await import("@/app/api/admin/projects/members/route"),
};
const { loadProjectManagement } = await import("@/lib/portal/project-admin");
const { listProjects } = await import("@/lib/portal/tasks");

let t: TestDb;
const ORIGIN = "http://localhost:3100";
const call = async (route: keyof typeof routes, body: unknown) => {
  const response = await routes[route].POST(new Request(`${ORIGIN}/api/admin/projects/${route}`, {
    method: "POST", headers: { "content-type": "application/json", origin: ORIGIN }, body: JSON.stringify(body),
  }));
  return { status: response.status, body: await response.json() as Record<string, unknown> };
};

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
const membersOf = async (projectId: string) =>
  (await t.db.select({ userId: projectMembers.userId }).from(projectMembers).where(eq(projectMembers.projectId, projectId))).map((r) => r.userId).sort();
const projectRow = async (projectId: string) => (await t.db.select().from(projects).where(eq(projects.id, projectId)))[0];
const auditFor = (projectId: string) => t.db.select({ action: adminAuditLog.action, actor: adminAuditLog.actorGoogleSub, label: adminAuditLog.targetLabel })
  .from(adminAuditLog).where(and(eq(adminAuditLog.targetType, "project"), eq(adminAuditLog.targetId, projectId))).orderBy(sql`rowid`);
const portalActor = (id: string, roles: { isPeerAdviser: boolean; isAdministrator: boolean }) => ({ user: { id, googleSub: `sub-${id}`, name: id }, ...roles });

let serial = 0;
async function createProject(memberIds: string[] = ["pam", "sue"]) {
  await signIn("admin");
  const { status, body } = await call("create", { name: `Outreach ${++serial}`, memberIds });
  expect(status).toBe(200);
  return body.projectId as string;
}

beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
  await seedUser("admin");
  await seedUser("una");
  await seedPeerAdviser("pam");
  await seedPeerAdviser("sue", true);
  await seedPeerAdviser("ray");
});
afterAll(() => t.dispose());
beforeEach(() => {
  state.current = null;
  state.bindings = { ADMIN_GOOGLE_SUBS: "sub-admin" };
});

describe("create a custom Project", () => {
  it("stores its members and a starter Board, and audits it in the same batch", async () => {
    await signIn("admin");
    const { status, body } = await call("create", { name: "  Freshmen Orientation ", memberIds: ["pam", "sue", "pam"] });
    expect(status).toBe(200);
    const projectId = body.projectId as string;
    expect(await projectRow(projectId)).toMatchObject({ name: "Freshmen Orientation", defaultKey: null, archivedAt: null, createdByUserId: "admin" });
    expect(await membersOf(projectId)).toEqual(["pam", "sue"]);
    const [board] = await t.db.select().from(boards).where(eq(boards.projectId, projectId));
    const columns = await t.db.select({ name: boardColumns.name, isDone: boardColumns.isDone }).from(boardColumns)
      .where(eq(boardColumns.boardId, board.id)).orderBy(asc(boardColumns.position));
    expect(columns).toEqual([{ name: "Ready", isDone: false }, { name: "In Progress", isDone: false }, { name: "Done", isDone: true }]);
    expect(await auditFor(projectId)).toEqual([{ action: "create_project", actor: "sub-admin", label: "Freshmen Orientation" }]);
  });

  it("shows the Project to its members and hides it from everyone else", async () => {
    const projectId = await createProject(["pam"]);
    const names = async (id: string) => (await listProjects(t.db, portalActor(id, { isPeerAdviser: true, isAdministrator: false }))).map((p) => p.id);
    expect(await names("pam")).toContain(projectId);
    expect(await names("ray")).not.toContain(projectId);
  });

  it("refuses a member who is not a Peer Adviser and writes nothing", async () => {
    await signIn("admin");
    const before = await t.db.select().from(projects);
    const { status, body } = await call("create", { name: "Mixed", memberIds: ["pam", "una"] });
    expect(status).toBe(400);
    expect(body.error).toMatch(/Peer Advisers/);
    expect(await t.db.select().from(projects)).toEqual(before);
  });

  it("refuses an empty or overlong name", async () => {
    await signIn("admin");
    expect((await call("create", { name: "   ", memberIds: [] })).status).toBe(400);
    expect((await call("create", { name: "x".repeat(65), memberIds: [] })).status).toBe(400);
  });
});

describe("rename a Project", () => {
  it("renames a default Project, which is still found by its default_key", async () => {
    await signIn("admin");
    expect((await call("rename", { projectId: "project-peer-advisers", name: "All Advisers" })).status).toBe(200);
    expect(await projectRow("project-peer-advisers")).toMatchObject({ name: "All Advisers", defaultKey: "peer_advisers" });
    const pam = await listProjects(t.db, portalActor("pam", { isPeerAdviser: true, isAdministrator: false }));
    expect(pam.find((p) => p.defaultKey === "peer_advisers")?.name).toBe("All Advisers");
    expect(await auditFor("project-peer-advisers")).toEqual([{ action: "rename_project", actor: "sub-admin", label: "All Advisers" }]);
  });

  it("renames a custom Project", async () => {
    const projectId = await createProject();
    expect((await call("rename", { projectId, name: "Renamed" })).status).toBe(200);
    expect((await projectRow(projectId)).name).toBe("Renamed");
    expect((await auditFor(projectId)).map((e) => e.action)).toEqual(["create_project", "rename_project"]);
  });

  it("answers 404 for a missing Project and 409 for an archived one, auditing neither", async () => {
    const projectId = await createProject();
    expect((await call("rename", { projectId: "nope", name: "X" })).status).toBe(404);
    await call("archive", { projectId });
    expect((await call("rename", { projectId, name: "X" })).status).toBe(409);
    expect((await auditFor(projectId)).map((e) => e.action)).toEqual(["create_project", "archive_project"]);
    expect(await auditFor("nope")).toEqual([]);
  });
});

describe("archive a Project", () => {
  it("archives a custom Project, which leaves the members' Project list", async () => {
    const projectId = await createProject(["pam"]);
    const { name } = await projectRow(projectId);
    expect((await call("archive", { projectId })).status).toBe(200);
    expect((await projectRow(projectId)).archivedAt).not.toBeNull();
    const pam = await listProjects(t.db, portalActor("pam", { isPeerAdviser: true, isAdministrator: false }));
    expect(pam.map((p) => p.id)).not.toContain(projectId);
    expect(await auditFor(projectId)).toEqual([
      { action: "create_project", actor: "sub-admin", label: name },
      { action: "archive_project", actor: "sub-admin", label: name },
    ]);
  });

  it("refuses a default Project and changes nothing", async () => {
    await signIn("admin");
    for (const projectId of ["project-peer-advisers", "project-student-assistants", "project-officers"]) {
      const before = await projectRow(projectId);
      const { status, body } = await call("archive", { projectId });
      expect(status).toBe(409);
      expect(body.error).toMatch(/Default Projects cannot be archived/);
      expect(await projectRow(projectId)).toEqual(before);
      expect((await auditFor(projectId)).map((e) => e.action)).not.toContain("archive_project");
    }
  });

  it("refuses a Project that is already archived without a second entry", async () => {
    const projectId = await createProject();
    await call("archive", { projectId });
    expect((await call("archive", { projectId })).status).toBe(409);
    expect((await auditFor(projectId)).filter((e) => e.action === "archive_project")).toHaveLength(1);
  });
});

describe("pick a custom Project's members", () => {
  it("adds and removes members to match the list, in one audited batch", async () => {
    const projectId = await createProject(["pam", "sue"]);
    expect((await call("members", { projectId, memberIds: ["sue", "ray"] })).status).toBe(200);
    expect(await membersOf(projectId)).toEqual(["ray", "sue"]);
    expect((await auditFor(projectId)).at(-1)).toEqual({ action: "update_project_members", actor: "sub-admin", label: "2 members" });
    expect((await call("members", { projectId, memberIds: [] })).status).toBe(200);
    expect(await membersOf(projectId)).toEqual([]);
  });

  it("drops a removed member's assignments on this Project's Tasks only, and keeps the Tasks", async () => {
    const projectId = await createProject(["pam", "sue"]);
    const otherId = await createProject(["pam"]);
    const taskOn = async (project: string, id: string) => {
      const [board] = await t.db.select({ id: boards.id }).from(boards).where(eq(boards.projectId, project));
      const [column] = await t.db.select({ id: boardColumns.id }).from(boardColumns).where(eq(boardColumns.boardId, board.id)).limit(1);
      await t.db.insert(tasks).values({ id, boardId: board.id, columnId: column.id, position: 1024, title: id });
      await t.db.insert(taskAssignees).values([{ taskId: id, userId: "pam" }, ...(project === projectId ? [{ taskId: id, userId: "sue" }] : [])]);
    };
    await taskOn(projectId, "task-here");
    await taskOn(otherId, "task-elsewhere");
    expect((await call("members", { projectId, memberIds: ["sue"] })).status).toBe(200);
    const assignees = await t.db.select({ taskId: taskAssignees.taskId, userId: taskAssignees.userId }).from(taskAssignees).orderBy(asc(taskAssignees.taskId), asc(taskAssignees.userId));
    expect(assignees).toEqual([{ taskId: "task-elsewhere", userId: "pam" }, { taskId: "task-here", userId: "sue" }]);
    expect((await t.db.select({ id: tasks.id }).from(tasks)).map((r) => r.id).sort()).toEqual(["task-elsewhere", "task-here"]);
  });

  it("refuses a User who is not a Peer Adviser and changes nothing", async () => {
    const projectId = await createProject(["pam"]);
    expect((await call("members", { projectId, memberIds: ["pam", "una"] })).status).toBe(400);
    expect(await membersOf(projectId)).toEqual(["pam"]);
    expect((await auditFor(projectId)).map((e) => e.action)).toEqual(["create_project"]);
  });

  it("refuses a default, archived or missing Project", async () => {
    await signIn("admin");
    const { status, body } = await call("members", { projectId: "project-officers", memberIds: ["pam"] });
    expect(status).toBe(409);
    expect(body.error).toMatch(/roles/);
    expect(await membersOf("project-officers")).toEqual([]);
    const projectId = await createProject(["pam"]);
    await call("archive", { projectId });
    expect((await call("members", { projectId, memberIds: ["ray"] })).status).toBe(409);
    expect(await membersOf(projectId)).toEqual(["pam"]);
    expect((await call("members", { projectId: "nope", memberIds: [] })).status).toBe(404);
  });

  it("handles more members than D1 binds parameters in one statement", async () => {
    const many = Array.from({ length: 150 }, (_, i) => `pa-${i}`);
    // json_each takes the whole list as one parameter, so seed it the same way.
    await t.d1.prepare(`INSERT INTO users (id, google_sub, email, name) SELECT value, 'sub-' || value, value || '@example.test', value FROM json_each(?)`).bind(JSON.stringify(many)).run();
    await t.d1.prepare(`INSERT INTO peer_advisers (user_id, campus_id) SELECT value, 'intramuros' FROM json_each(?)`).bind(JSON.stringify(many)).run();
    const projectId = await createProject(many);
    expect(await membersOf(projectId)).toHaveLength(150);
    expect((await call("members", { projectId, memberIds: many.slice(50) })).status).toBe(200);
    expect(await membersOf(projectId)).toHaveLength(100);
  });
});

describe("only Administrators manage Projects", () => {
  it("only exposes the member picker data to Administrators and scopes membership to active custom Projects", async () => {
    const peerAdviser = portalActor("pam", { isPeerAdviser: true, isAdministrator: false });
    const administrator = portalActor("admin", { isPeerAdviser: false, isAdministrator: true });
    const first = await createProject(["pam", "sue"]);
    const second = await createProject(["ray"]);
    const archived = await createProject(["pam"]);
    expect((await call("archive", { projectId: archived })).status).toBe(200);

    expect(await loadProjectManagement(t.db, peerAdviser)).toBeNull();

    const management = await loadProjectManagement(t.db, administrator);
    const candidateIds = management?.candidates.map(({ userId }) => userId);
    expect(candidateIds).toEqual(expect.arrayContaining(["pam", "ray", "sue"]));
    expect(candidateIds).not.toContain("admin");
    expect(candidateIds).not.toContain("una");
    expect(management?.membersByProject.get(first)).toEqual(["pam", "sue"]);
    expect(management?.membersByProject.get(second)).toEqual(["ray"]);
    expect(management?.membersByProject.has(archived)).toBe(false);
  });

  const attempts = (projectId: string) => [
    ["create", { name: "Mine", memberIds: ["sue"] }],
    ["rename", { projectId, name: "Mine" }],
    ["archive", { projectId }],
    ["members", { projectId, memberIds: ["sue"] }],
  ] as const;

  it("refuses SAs, Peer Advisers, other Users and signed-out visitors, and writes nothing", async () => {
    const projectId = await createProject(["pam", "sue"]);
    const before = { projects: await t.db.select().from(projects), members: await membersOf(projectId), audit: await t.db.select().from(adminAuditLog) };
    for (const who of ["sue", "pam", "una", null]) {
      if (who) await signIn(who); else state.current = null;
      for (const [route, body] of attempts(projectId)) expect((await call(route, body)).status).toBe(401);
    }
    expect(await t.db.select().from(projects)).toEqual(before.projects);
    expect(await membersOf(projectId)).toEqual(before.members);
    expect(await t.db.select().from(adminAuditLog)).toEqual(before.audit);
  });

  it("gives a member no way to leave a Project", async () => {
    const projectId = await createProject(["pam", "sue"]);
    for (const who of ["pam", "sue"]) {
      await signIn(who);
      expect((await call("members", { projectId, memberIds: ["pam", "sue"].filter((id) => id !== who) })).status).toBe(401);
    }
    expect(await membersOf(projectId)).toEqual(["pam", "sue"]);
  });

  it("refuses a cross-site request even from an Administrator", async () => {
    await signIn("admin");
    const response = await routes.create.POST(new Request(`${ORIGIN}/api/admin/projects/create`, {
      method: "POST", headers: { "content-type": "application/json", origin: "https://evil.example" }, body: JSON.stringify({ name: "X", memberIds: [] }),
    }));
    expect(response.status).toBe(403);
  });
});
