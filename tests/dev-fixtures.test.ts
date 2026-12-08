import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { isAdministrator } from "@/lib/admin";
import {
  abuseReports,
  adminAuditLog,
  advisingRequests,
  courses,
  kitVersions,
  peerAdvisers,
  profiles,
  publishedProfiles,
  reservedSlugs,
  tasks,
  teachingKits,
  users,
} from "@/lib/db/schema";
import { assertDevFixtureEnvironment, resetDevFixtures, seedDevFixtures } from "@/lib/dev/fixtures";
import {
  DEV_ADMIN_GOOGLE_SUBS,
  DEV_CANARIES,
  DEV_IDS,
  DEV_PRINCIPALS,
  DEV_PRINCIPALS_BY_ID,
  type SignedInPrincipalId,
} from "@/lib/dev/principals";
import { listProjects, projectAccess } from "@/lib/portal/tasks";
import { createTestDb } from "./helpers";

type TestDb = Awaited<ReturnType<typeof createTestDb>>;

const state = vi.hoisted(() => ({
  db: null as unknown,
  current: null as unknown,
  bindings: { ADMIN_GOOGLE_SUBS: "" } as { ADMIN_GOOGLE_SUBS?: string },
}));

vi.mock("@/lib/db", () => ({ getDb: () => state.db }));
vi.mock("@/lib/cloudflare", () => ({ getBindings: () => state.bindings }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentAccount: async () => state.current }));

const { requirePeerAdviser } = await import("@/lib/portal/access");

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
  state.bindings = { ADMIN_GOOGLE_SUBS: DEV_ADMIN_GOOGLE_SUBS };
});

afterAll(async () => {
  await t.dispose();
});

beforeEach(() => {
  state.current = null;
  state.bindings = { ADMIN_GOOGLE_SUBS: DEV_ADMIN_GOOGLE_SUBS };
});

async function signInAs(principalId: SignedInPrincipalId) {
  const [user] = await t.db.select().from(users).where(eq(users.id, DEV_IDS.users[principalId])).limit(1);
  expect(user).toBeDefined();
  state.current = { user, profile: null };
  return user;
}

describe("dev fixtures (#285)", () => {
  it("seeds all principals and domain fixtures idempotently when called twice", async () => {
    const first = await seedDevFixtures(t.db);
    const second = await seedDevFixtures(t.db);

    expect(second).toEqual(first);
    expect(DEV_PRINCIPALS).toHaveLength(9);

    const seededUsers = await t.db.select().from(users);
    expect(seededUsers).toHaveLength(8);
    const adviserRows = await t.db
      .select()
      .from(peerAdvisers)
      .where(eq(peerAdvisers.userId, DEV_IDS.users["administrator-peer-adviser"]));
    expect(adviserRows).toHaveLength(1);

    const [draftProfile] = await t.db
      .select()
      .from(profiles)
      .where(eq(profiles.id, DEV_IDS.profiles["user-draft"]));
    expect(draftProfile?.status).toBe("draft");
    expect(draftProfile?.slug).toBeNull();
    expect(draftProfile?.bio).toBe(DEV_CANARIES.userDraftBio);

    const [publishedDraft] = await t.db
      .select()
      .from(profiles)
      .where(eq(profiles.id, DEV_IDS.profiles["user-published"]));
    const [publishedSnapshot] = await t.db
      .select()
      .from(publishedProfiles)
      .where(eq(publishedProfiles.profileId, DEV_IDS.profiles["user-published"]));
    expect(publishedDraft?.status).toBe("published");
    expect(publishedDraft?.bio).toBe(DEV_CANARIES.userPublishedDraftBio);
    expect(publishedSnapshot?.slug).toBe("dev-user-published");
    expect(publishedSnapshot?.bio).not.toContain(DEV_CANARIES.userPublishedDraftBio);

    const [task2] = await t.db.select().from(tasks).where(eq(tasks.id, DEV_IDS.tasks.unassigned));
    expect(task2?.description).toBe(DEV_CANARIES.projectATaskDescription);

    const [report] = await t.db.select().from(abuseReports).where(eq(abuseReports.id, DEV_IDS.abuseReport));
    expect(report?.status).toBe("open");
    expect(report?.details).toBe(DEV_CANARIES.abuseReportDetails);
  });

  it("resets mutated fixture state without deleting non-fixture users or tripping append-only/no-delete tables", async () => {
    await seedDevFixtures(t.db);

    // Insert a non-fixture local-demo user that must survive resetDevFixtures.
    await t.db
      .insert(users)
      .values({
        id: "non-fixture-local-demo",
        googleSub: "local-demo",
        email: "local-demo@csa.example",
        name: "Alex Santos",
      })
      .onConflictDoNothing();

    // Mutate fixture rows across multiple tables (including FKs and append-only audit log).
    await t.db
      .update(profiles)
      .set({ bio: "Mutated bio" })
      .where(eq(profiles.id, DEV_IDS.profiles["user-draft"]));
    await t.db
      .update(kitVersions)
      .set({ status: "approved", reviewedAt: 1_700_000_123 })
      .where(eq(kitVersions.id, DEV_IDS.kitDraft));
    await t.db
      .update(teachingKits)
      .set({ currentVersionId: DEV_IDS.kitDraft })
      .where(eq(teachingKits.id, DEV_IDS.teachingKit));
    await t.db
      .update(abuseReports)
      .set({ status: "resolved" })
      .where(eq(abuseReports.id, DEV_IDS.abuseReport));
    await t.db.insert(adminAuditLog).values({
      id: "audit-entry-before-reset",
      actorGoogleSub: DEV_PRINCIPALS_BY_ID.administrator.googleSub!,
      action: "resolve_report",
      targetType: "abuse_report",
      targetId: DEV_IDS.abuseReport,
      targetLabel: "dev-user-published",
      reason: "Test resolution before reset",
    });
    await t.db.insert(tasks).values({
      id: "extra-task-in-project-a",
      boardId: DEV_IDS.boardA,
      columnId: DEV_IDS.columns.ready,
      position: 4096,
      title: "Temporary task added during test",
    });
    await t.db
      .update(courses)
      .set({ title: "Mutated Course Title" })
      .where(eq(courses.code, DEV_IDS.courseCode));
    await t.db
      .update(advisingRequests)
      .set({ status: "done" })
      .where(eq(advisingRequests.id, DEV_IDS.advisingRequest));

    await resetDevFixtures(t.db);

    // Non-fixture user is untouched.
    const [demoUser] = await t.db.select().from(users).where(eq(users.googleSub, "local-demo"));
    expect(demoUser?.id).toBe("non-fixture-local-demo");

    // reserved_slugs and admin_audit_log rows remain intact.
    const [slugRow] = await t.db.select().from(reservedSlugs).where(eq(reservedSlugs.slug, "dev-user-published"));
    expect(slugRow).toBeDefined();
    const [auditRow] = await t.db.select().from(adminAuditLog).where(eq(adminAuditLog.id, "audit-entry-before-reset"));
    expect(auditRow).toBeDefined();

    // Fixture state is restored cleanly.
    const [draftProfile] = await t.db
      .select()
      .from(profiles)
      .where(eq(profiles.id, DEV_IDS.profiles["user-draft"]));
    expect(draftProfile?.bio).toBe(DEV_CANARIES.userDraftBio);

    const [kit] = await t.db.select().from(teachingKits).where(eq(teachingKits.id, DEV_IDS.teachingKit));
    expect(kit?.currentVersionId).toBeNull();
    const [draft] = await t.db.select().from(kitVersions).where(eq(kitVersions.id, DEV_IDS.kitDraft));
    expect(draft?.status).toBe("pending");

    const [report] = await t.db.select().from(abuseReports).where(eq(abuseReports.id, DEV_IDS.abuseReport));
    expect(report?.status).toBe("open");

    const [extraTask] = await t.db.select().from(tasks).where(eq(tasks.id, "extra-task-in-project-a"));
    expect(extraTask).toBeUndefined();

    const [course] = await t.db.select().from(courses).where(eq(courses.code, DEV_IDS.courseCode));
    expect(course?.title).toBe("Introduction to Computer Science");

    const [request] = await t.db
      .select()
      .from(advisingRequests)
      .where(eq(advisingRequests.id, DEV_IDS.advisingRequest));
    expect(request?.status).toBe("pending");
  });

  it("computes the exact expected Portal, Admin, and Project rights for every seeded Principal", async () => {
    await resetDevFixtures(t.db);

    for (const plainId of ["user-draft", "user-published", "user-suspended"] as const) {
      const user = await signInAs(plainId);
      expect(isAdministrator(user, DEV_ADMIN_GOOGLE_SUBS)).toBe(false);
      expect(await requirePeerAdviser()).toBeNull();
    }

    const peerAdviserUser = await signInAs("peer-adviser");
    expect(isAdministrator(peerAdviserUser, DEV_ADMIN_GOOGLE_SUBS)).toBe(false);
    const peerAdviserActor = await requirePeerAdviser();
    expect(peerAdviserActor).toMatchObject({ isPeerAdviser: true, isAdministrator: false });
    const peerAdviserAccess = await projectAccess(t.db, peerAdviserActor!, DEV_IDS.projectA);
    expect(peerAdviserAccess).not.toBeNull();
    expect(peerAdviserAccess?.manage).toBe(false);

    const outsiderUser = await signInAs("peer-adviser-outsider");
    expect(isAdministrator(outsiderUser, DEV_ADMIN_GOOGLE_SUBS)).toBe(false);
    const outsiderActor = await requirePeerAdviser();
    expect(outsiderActor).toMatchObject({ isPeerAdviser: true, isAdministrator: false });
    expect(await projectAccess(t.db, outsiderActor!, DEV_IDS.projectA)).toBeNull();
    const outsiderProjects = await listProjects(t.db, outsiderActor!);
    const officersProject = outsiderProjects.find((project) => project.defaultKey === "officers");
    expect(officersProject).toBeDefined();
    expect(officersProject?.manage).toBe(false);

    const saUser = await signInAs("student-assistant");
    expect(isAdministrator(saUser, DEV_ADMIN_GOOGLE_SUBS)).toBe(false);
    const saActor = await requirePeerAdviser();
    expect(saActor).toMatchObject({ isPeerAdviser: true, isAdministrator: false });
    const saAccess = await projectAccess(t.db, saActor!, DEV_IDS.projectA);
    expect(saAccess).not.toBeNull();
    expect(saAccess?.manage).toBe(true);

    const adminUser = await signInAs("administrator");
    expect(isAdministrator(adminUser, DEV_ADMIN_GOOGLE_SUBS)).toBe(true);
    const adminActor = await requirePeerAdviser();
    expect(adminActor).toMatchObject({ isPeerAdviser: false, isAdministrator: true });
    const adminAccess = await projectAccess(t.db, adminActor!, DEV_IDS.projectA);
    expect(adminAccess).not.toBeNull();
    expect(adminAccess?.manage).toBe(true);

    const adminAdviserUser = await signInAs("administrator-peer-adviser");
    expect(isAdministrator(adminAdviserUser, DEV_ADMIN_GOOGLE_SUBS)).toBe(true);
    const adminAdviserActor = await requirePeerAdviser();
    expect(adminAdviserActor).toMatchObject({ isPeerAdviser: true, isAdministrator: true });
  });

  it.each([undefined, "production"])("refuses to run outside Vitest when NODE_ENV is %s", async (nodeEnv) => {
    vi.stubEnv("VITEST", undefined);
    vi.stubEnv("NODE_ENV", nodeEnv);
    try {
      expect(() => assertDevFixtureEnvironment()).toThrow(/development|Vitest/i);
      await expect(seedDevFixtures(t.db)).rejects.toThrow(/development|Vitest/i);
      await expect(resetDevFixtures(t.db)).rejects.toThrow(/development|Vitest/i);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
