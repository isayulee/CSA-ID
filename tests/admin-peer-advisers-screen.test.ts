import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import type { ReactElement, ReactNode } from "react";
import { courses, peerAdvisers, users } from "@/lib/db/schema";
import { createTestDb } from "./helpers";

type TestDb = Awaited<ReturnType<typeof createTestDb>>;
const state = vi.hoisted(() => ({ db: null as unknown, current: null as unknown, bindings: {} as Record<string, unknown>, failQueue: false }));

vi.mock("@/lib/db", () => ({ getDb: () => state.db }));
vi.mock("@/lib/portal/peer-advisers", async (importOriginal) => {
  const peerAdvisersMod = await importOriginal<typeof import("@/lib/portal/peer-advisers")>();
  return {
    ...peerAdvisersMod,
    listPeerAdviserApprovals: (...args: Parameters<typeof peerAdvisersMod.listPeerAdviserApprovals>) =>
      state.failQueue ? Promise.reject(new Error("D1 down")) : peerAdvisersMod.listPeerAdviserApprovals(...args),
  };
});
vi.mock("@/lib/cloudflare", () => ({ getBindings: () => state.bindings }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentAccount: async () => state.current }));

const { PeerAdviserApprovals, PeerAdviserApprovalsLoading } = await import("@/components/portal/peer-adviser-approvals");
const { listPeerAdviserApprovals } = await import("@/lib/portal/peer-advisers");

let t: TestDb;
const ADMIN_SUBS = "sub-admin";

async function seedUser(id: string, name = id) {
  await t.db.insert(users).values({ id, googleSub: `sub-${id}`, email: `${id}@example.test`, name });
  const [user] = await t.db.select().from(users).where(eq(users.id, id));
  return user;
}

beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
  await seedUser("admin", "Admin");
  await seedUser("ana", "Ana Reyes");
  await t.db.insert(peerAdvisers).values({ userId: "ana", campusId: "intramuros" });
  await seedUser("ren", "Ren Mendoza");
  await t.db.insert(peerAdvisers).values({ userId: "ren", campusId: "makati", officerPosition: "Coordinator", officerOrder: 1 });
  await seedUser("una", "Una Cruz");
  await seedUser("bo", "bo Lim");
  await t.db.insert(courses).values([{ code: "MATH146", title: "Calculus 1" }, { code: "CS210", title: "Data Structures" }]);
});
afterAll(() => t.dispose());
beforeEach(() => {
  state.current = null;
  state.failQueue = false;
  state.bindings = { ADMIN_GOOGLE_SUBS: ADMIN_SUBS };
});

type Element = ReactElement<{ children?: ReactNode; fallback?: ReactNode }>;
/**
 * The page's content inside the Portal shell: a loading boundary around the approvals queue.
 * Returns the fallback and the queue as rendered once its data arrives.
 */
async function content(page: Element) {
  const boundary = page.props.children as Element;
  const queue = boundary.props.children as ReactElement<object, (props: object) => Promise<ReactElement>>;
  return { fallback: boundary.props.fallback as ReactElement, queue: await queue.type(queue.props) };
}

describe("/admin/peer-advisers", () => {
  const open = async () => {
    const { default: Page } = await import("@/app/admin/[screen]/page");
    return Page({ params: Promise.resolve({ screen: "peer-advisers" }) });
  };
  const signIn = async (id: string) => {
    const [user] = await t.db.select().from(users).where(eq(users.id, id));
    state.current = { user, profile: null };
  };

  it("shows the plain 404 page to a signed-out visitor, a plain User and a Peer Adviser", async () => {
    await expect(open()).rejects.toMatchObject({ digest: expect.stringContaining("404") });
    await signIn("una");
    await expect(open()).rejects.toMatchObject({ digest: expect.stringContaining("404") });
    await signIn("ana");
    await expect(open()).rejects.toMatchObject({ digest: expect.stringContaining("404") });
  });

  it("opens outside development for an Administrator with a loading boundary and approvals data", async () => {
    expect(process.env.NODE_ENV).not.toBe("development");
    await signIn("admin");
    const { fallback, queue: screen } = await content(await open());
    expect(fallback.type).toBe(PeerAdviserApprovalsLoading);
    expect(screen.type).toBe(PeerAdviserApprovals);
    expect(screen.props).toMatchObject({
      approvals: {
        campuses: [{ id: "intramuros", name: "Intramuros" }, { id: "makati", name: "Makati" }],
        unapprovedUsers: [
          { id: "admin", name: "Admin", email: "admin@example.test" },
          { id: "bo", name: "bo Lim", email: "bo@example.test" },
          { id: "una", name: "Una Cruz", email: "una@example.test" },
        ],
        advisers: [
          { id: "ana", name: "Ana Reyes", email: "ana@example.test", campusId: "intramuros", officerPosition: null, officerOrder: null, studentAssistant: false },
          { id: "ren", name: "Ren Mendoza", email: "ren@example.test", campusId: "makati", officerPosition: "Coordinator", officerOrder: 1, studentAssistant: false },
        ],
        courses: [{ code: "CS210", title: "Data Structures" }, { code: "MATH146", title: "Calculus 1" }],
      },
    });
  });

  it("passes null approvals when the database fails", async () => {
    await signIn("admin");
    state.failQueue = true;
    const { queue: screen } = await content(await open());
    expect(screen.type).toBe(PeerAdviserApprovals);
    expect(screen.props).toMatchObject({ approvals: null });
  });
});

describe("listPeerAdviserApprovals", () => {
  const actor = (id: string) => ({ id, googleSub: `sub-${id}` });

  it("refuses everyone who isn't an Administrator, a Peer Adviser included", async () => {
    expect(await listPeerAdviserApprovals({ db: t.db, adminSubs: ADMIN_SUBS }, actor("ana"))).toEqual({ status: 401, body: { error: "Unauthorized" } });
    expect(await listPeerAdviserApprovals({ db: t.db, adminSubs: ADMIN_SUBS }, actor("una"))).toMatchObject({ status: 401 });
  });

  it("lists Users awaiting approval, approved Peer Advisers with Campus and Officer position, the Campuses by name, and the Courses by code", async () => {
    const result = await listPeerAdviserApprovals({ db: t.db, adminSubs: ADMIN_SUBS }, actor("admin"));
    expect(result).toEqual({
      status: 200,
      body: {
        campuses: [{ id: "intramuros", name: "Intramuros" }, { id: "makati", name: "Makati" }],
        unapprovedUsers: [
          { id: "admin", name: "Admin", email: "admin@example.test" },
          { id: "bo", name: "bo Lim", email: "bo@example.test" },
          { id: "una", name: "Una Cruz", email: "una@example.test" },
        ],
        advisers: [
          { id: "ana", name: "Ana Reyes", email: "ana@example.test", campusId: "intramuros", officerPosition: null, officerOrder: null, studentAssistant: false },
          { id: "ren", name: "Ren Mendoza", email: "ren@example.test", campusId: "makati", officerPosition: "Coordinator", officerOrder: 1, studentAssistant: false },
        ],
        courses: [{ code: "CS210", title: "Data Structures" }, { code: "MATH146", title: "Calculus 1" }],
      },
    });
  });
});
