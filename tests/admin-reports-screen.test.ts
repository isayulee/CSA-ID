import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import type { ReactElement, ReactNode } from "react";
import { abuseReports, peerAdvisers, profiles, reservedSlugs, users } from "@/lib/db/schema";
import { createTestDb } from "./helpers";

type TestDb = Awaited<ReturnType<typeof createTestDb>>;
const state = vi.hoisted(() => ({
  db: null as unknown,
  current: null as unknown,
  bindings: {} as Record<string, unknown>,
  failQueue: false,
}));

vi.mock("@/lib/db", () => ({ getDb: () => state.db }));
vi.mock("@/lib/admin", async (importOriginal) => {
  const admin = await importOriginal<typeof import("@/lib/admin")>();
  return {
    ...admin,
    listOpenReports: (...args: Parameters<typeof admin.listOpenReports>) =>
      state.failQueue ? Promise.reject(new Error("D1 down")) : admin.listOpenReports(...args),
  };
});
vi.mock("@/lib/cloudflare", () => ({ getBindings: () => state.bindings }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentAccount: async () => state.current }));

const { AdminReports, AdminReportsLoading } = await import("@/components/admin-reports");
const { PortalShell } = await import("@/components/portal/portal-shell");

let t: TestDb;

async function seedUser(id: string, name = id) {
  await t.db.insert(users).values({ id, googleSub: `sub-${id}`, email: `${id}@example.test`, name });
}

beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
  await seedUser("admin", "Admin");
  await seedUser("ana", "Ana Reyes");
  await t.db.insert(peerAdvisers).values({ userId: "ana", campusId: "intramuros" });
  await seedUser("una", "Una Cruz");
  await seedUser("reported", "Reported User");
  await t.db.insert(reservedSlugs).values({ slug: "reported-user" });
  await t.db.insert(profiles).values({
    id: "profile-reported",
    userId: "reported",
    slug: "reported-user",
    status: "published",
    displayName: "Reported User",
  });
  await t.db.insert(abuseReports).values([
    {
      id: "report-older",
      profileId: "profile-reported",
      slug: "reported-user",
      reason: "impersonation",
      details: "Older open report",
      status: "open",
      createdAt: 1000,
    },
    {
      id: "report-newer",
      profileId: "profile-reported",
      slug: "reported-user",
      reason: "malicious-link",
      details: "Newer open report",
      status: "open",
      createdAt: 2000,
    },
    {
      id: "report-closed",
      profileId: "profile-reported",
      slug: "reported-user",
      reason: "prohibited-content",
      details: "Already resolved",
      status: "resolved",
      createdAt: 3000,
    },
  ]);
});

afterAll(() => t.dispose());

beforeEach(() => {
  state.current = null;
  state.failQueue = false;
  state.bindings = { ADMIN_GOOGLE_SUBS: "sub-admin", KV: { delete: vi.fn() } };
});

const open = async () => {
  const { default: Page } = await import("@/app/admin/page");
  return Page();
};

const signIn = async (id: string) => {
  const [user] = await t.db.select().from(users).where(eq(users.id, id));
  state.current = { user, profile: null };
};

type Element = ReactElement<{
  area?: string;
  preview?: boolean;
  showTasks?: boolean;
  showAdministration?: boolean;
  children?: ReactNode;
  fallback?: ReactNode;
}>;

async function content(page: Element) {
  const boundary = page.props.children as Element;
  const queue = boundary.props.children as ReactElement<object, (props: object) => Promise<ReactElement>>;
  return { fallback: boundary.props.fallback as ReactElement, queue: await queue.type(queue.props) };
}

describe("/admin", () => {
  it("shows the plain 404 page to a signed-out visitor, a plain User, and a Peer Adviser", async () => {
    await expect(open()).rejects.toMatchObject({ digest: expect.stringContaining("404") });
    await signIn("una");
    await expect(open()).rejects.toMatchObject({ digest: expect.stringContaining("404") });
    await signIn("ana");
    await expect(open()).rejects.toMatchObject({ digest: expect.stringContaining("404") });
  });

  it("opens inside PortalShell for an Administrator with loading fallback and open reports", async () => {
    await signIn("admin");
    const page = (await open()) as Element;
    expect(page.type).toBe(PortalShell);
    expect(page.props).toMatchObject({
      area: "reports",
      preview: false,
      showTasks: true,
      showAdministration: true,
    });
    const { fallback, queue } = await content(page);
    expect(fallback.type).toBe(AdminReportsLoading);
    expect(queue.type).toBe(AdminReports);
    expect((queue.props as { reports: unknown[] }).reports).toMatchObject([
      { id: "report-newer", reason: "malicious-link", details: "Newer open report", displayName: "Reported User" },
      { id: "report-older", reason: "impersonation", details: "Older open report", displayName: "Reported User" },
    ]);
  });

  it("passes null reports when loading Abuse Reports fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await signIn("admin");
      state.failQueue = true;
      const { queue } = await content((await open()) as Element);
      expect(queue.type).toBe(AdminReports);
      expect(queue.props).toMatchObject({ reports: null });
    } finally {
      errorSpy.mockRestore();
    }
  });
});
