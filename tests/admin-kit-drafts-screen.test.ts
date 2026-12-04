import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import type { ReactElement, ReactNode } from "react";
import { courses, kitVersions, peerAdvisers, teachingKits, users } from "@/lib/db/schema";
import { createTestDb } from "./helpers";

type TestDb = Awaited<ReturnType<typeof createTestDb>>;
const state = vi.hoisted(() => ({ db: null as unknown, current: null as unknown, bindings: {} as Record<string, unknown>, failQueue: false }));

vi.mock("@/lib/db", () => ({ getDb: () => state.db }));
vi.mock("@/lib/portal/kits", async (importOriginal) => {
  const kits = await importOriginal<typeof import("@/lib/portal/kits")>();
  return {
    ...kits,
    listPendingKitDrafts: (...args: Parameters<typeof kits.listPendingKitDrafts>) =>
      state.failQueue ? Promise.reject(new Error("D1 down")) : kits.listPendingKitDrafts(...args),
  };
});
vi.mock("@/lib/cloudflare", () => ({ getBindings: () => state.bindings }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentAccount: async () => state.current }));

const { KitDraftReviews, KitDraftReviewsLoading } = await import("@/components/portal/kit-draft-reviews");

let t: TestDb;

async function seedUser(id: string, name = id) {
  await t.db.insert(users).values({ id, googleSub: `sub-${id}`, email: `${id}@example.test`, name });
}

beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
  await seedUser("admin", "Admin");
  await seedUser("ana", "Ana Reyes");
  await seedUser("ben", "Ben Cruz");
  await t.db.insert(peerAdvisers).values([{ userId: "ana", campusId: "intramuros" }, { userId: "ben", campusId: "makati" }]);
  await seedUser("una", "Una Cruz");
  await t.db.insert(courses).values({ code: "MATH146", title: "Calculus 1" });
  // v1 is approved; Ana's draft builds on v1 and Ben's on an older base, so only Ben's is out of date.
  await t.db.insert(teachingKits).values({ id: "kit-1", courseCode: "MATH146", academicYear: 2026, term: 1 });
  await t.db.insert(kitVersions).values([
    { id: "v0", kitId: "kit-1", status: "approved", title: "Old", authorUserId: "ana", createdAt: 1, reviewedAt: 1 },
    { id: "v1", kitId: "kit-1", baseVersionId: "v0", status: "approved", title: "Limits", authorUserId: "ana", createdAt: 2, reviewedAt: 2 },
    { id: "ana-draft", kitId: "kit-1", baseVersionId: "v1", title: "Limits, revised", authorUserId: "ana", createdAt: 3 },
    { id: "ben-draft", kitId: "kit-1", baseVersionId: "v0", title: "Limits, Ben's take", authorUserId: "ben", createdAt: 4 },
  ]);
  await t.db.update(teachingKits).set({ currentVersionId: "v1" }).where(eq(teachingKits.id, "kit-1"));
});
afterAll(() => t.dispose());
beforeEach(() => {
  state.current = null;
  state.failQueue = false;
  state.bindings = { ADMIN_GOOGLE_SUBS: "sub-admin" };
});

const open = async () => {
  const { default: Page } = await import("@/app/admin/[screen]/page");
  return Page({ params: Promise.resolve({ screen: "kit-drafts" }) });
};
const signIn = async (id: string) => {
  const [user] = await t.db.select().from(users).where(eq(users.id, id));
  state.current = { user, profile: null };
};
type Element = ReactElement<{ children?: ReactNode; fallback?: ReactNode }>;
/**
 * The page's content inside the Portal shell: a loading boundary around the queue.
 * Returns the fallback and the queue as rendered once its data arrives.
 */
async function content(page: Element) {
  const boundary = page.props.children as Element;
  const queue = boundary.props.children as ReactElement<object, (props: object) => Promise<ReactElement>>;
  return { fallback: boundary.props.fallback as ReactElement, queue: await queue.type(queue.props) };
}

describe("/admin/kit-drafts", () => {
  it("shows the plain 404 page to a signed-out visitor, a plain User and a Peer Adviser", async () => {
    await expect(open()).rejects.toMatchObject({ digest: expect.stringContaining("404") });
    await signIn("una");
    await expect(open()).rejects.toMatchObject({ digest: expect.stringContaining("404") });
    await signIn("ana");
    await expect(open()).rejects.toMatchObject({ digest: expect.stringContaining("404") });
  });

  it("lists pending Kit Drafts outside development for an Administrator, flagging the out-of-date one", async () => {
    expect(process.env.NODE_ENV).not.toBe("development");
    await signIn("admin");
    const { fallback, queue: reviews } = await content(await open());
    expect(fallback.type).toBe(KitDraftReviewsLoading);
    expect(reviews.type).toBe(KitDraftReviews);
    expect((reviews.props as { drafts: unknown[] }).drafts).toMatchObject([
      { versionId: "ana-draft", kitId: "kit-1", authorName: "Ana Reyes", stale: false },
      { versionId: "ben-draft", kitId: "kit-1", authorName: "Ben Cruz", stale: true },
    ]);
  });

  it("says the queue could not load when the database fails", async () => {
    await signIn("admin");
    state.failQueue = true;
    const { queue: reviews } = await content(await open());
    expect(reviews.type).toBe(KitDraftReviews);
    expect(reviews.props).toMatchObject({ drafts: null });
  });
});
