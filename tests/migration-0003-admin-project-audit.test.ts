import { afterAll, beforeAll, expect, it } from "vitest";
import { applyMigration, createTestDb } from "./helpers";

// migrations/0003 rebuilds admin_audit_log to add the Project actions (§15.7).
const MIGRATION = "0003_admin_project_audit.sql";

let t: Awaited<ReturnType<typeof createTestDb>>;
const run = (query: string) => t.d1.prepare(query).run();

beforeAll(async () => {
  t = await createTestDb({ before: MIGRATION });
  await run("INSERT INTO admin_audit_log (id, actor_google_sub, action, target_type, target_id, target_label, reason, created_at) VALUES ('a1', 'admin-sub', 'suspend', 'profile', 'p-x', 'x', 'Impersonation', 1700000000)");
  await run("INSERT INTO admin_audit_log (id, actor_google_sub, action, target_type, target_id, target_label, created_at) VALUES ('a2', 'admin-sub', 'add_campus', 'campus', 'makati', 'Makati', 1700000001)");
  await applyMigration(t.d1, MIGRATION);
});
afterAll(() => t.dispose());

it("keeps every audit entry written before it", async () => {
  const { results } = await t.d1.prepare("SELECT id, actor_google_sub, action, target_type, target_id, target_label, reason, created_at FROM admin_audit_log ORDER BY id").all();
  expect(results).toEqual([
    { id: "a1", actor_google_sub: "admin-sub", action: "suspend", target_type: "profile", target_id: "p-x", target_label: "x", reason: "Impersonation", created_at: 1700000000 },
    { id: "a2", actor_google_sub: "admin-sub", action: "add_campus", target_type: "campus", target_id: "makati", target_label: "Makati", reason: null, created_at: 1700000001 },
  ]);
});

it("keeps the log append-only", async () => {
  await expect(run("UPDATE admin_audit_log SET reason = 'edited' WHERE id = 'a1'")).rejects.toThrow(/append-only/);
  await expect(run("DELETE FROM admin_audit_log WHERE id = 'a1'")).rejects.toThrow(/append-only/);
});

it("accepts the Project actions against a project target only", async () => {
  for (const action of ["create_project", "rename_project", "archive_project", "update_project_members"]) {
    await run(`INSERT INTO admin_audit_log (id, actor_google_sub, action, target_type, target_id) VALUES ('${action}', 'admin-sub', '${action}', 'project', 'project-1')`);
  }
  await expect(run("INSERT INTO admin_audit_log (id, actor_google_sub, action, target_type, target_id) VALUES ('bad', 'admin-sub', 'rename_project', 'course', 'x')"))
    .rejects.toThrow(/admin_audit_log_target_matches_action_check/);
  await expect(run("INSERT INTO admin_audit_log (id, actor_google_sub, action, target_type, target_id) VALUES ('bad2', 'admin-sub', 'suspend', 'project', 'x')"))
    .rejects.toThrow(/admin_audit_log_target_matches_action_check/);
});
