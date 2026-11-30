import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { adviseeContacts, advisingNotes, advisingRequests, courses, peerAdvisers, users } from "@/lib/db/schema";
import { createTestDb } from "./helpers";

// The live Scheduler page (#190): who may open it, and what each viewer sees on it.

type TestDb = Awaited<ReturnType<typeof createTestDb>>;
const state = vi.hoisted(() => ({ db: null as unknown, current: null as unknown, bindings: {} as Record<string, unknown> }));

vi.mock("@/lib/db", () => ({ getDb: () => state.db }));
vi.mock("@/lib/cloudflare", () => ({ getBindings: () => state.bindings }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentAccount: async () => state.current }));

const { loadScheduler } = await import("@/lib/portal/scheduler");
const { default: PortalPage } = await import("@/app/portal/[[...screen]]/page");
const openPage = (screen: string[], query: Record<string, string> = {}) =>
  PortalPage({ params: Promise.resolve({ screen }), searchParams: Promise.resolve(query) });

let t: TestDb;
const NOT_FOUND = { digest: expect.stringContaining("404") };

async function seedUser(id: string, peerAdviser: boolean) {
  await t.db.insert(users).values({ id, googleSub: `sub-${id}`, email: `${id}@example.test`, name: `${id} name` });
  if (peerAdviser) await t.db.insert(peerAdvisers).values({ userId: id, campusId: "intramuros" });
}
const signIn = async (id: string | null) => {
  if (id === null) return void (state.current = null);
  const [user] = await t.db.select().from(users).where(eq(users.id, id));
  state.current = { user, profile: null };
};

let seq = 0;
async function seedRequest(overrides: Partial<typeof advisingRequests.$inferInsert> = {}) {
  const id = `req-${++seq}`;
  await t.db.insert(advisingRequests).values({
    id, intakeKey: String(seq).padStart(64, "0"), submittedAt: 1_700_000_000 + seq, campusText: "Intramuros", campusId: "intramuros",
    courseText: "Calculus 1/MATH146", courseCode: "MATH146", topic: "Limits", availableDayText: "Monday", availableTimeText: "1-2pm", ...overrides,
  });
  await t.db.insert(adviseeContacts).values({ requestId: id, fullName: `Advisee of ${id}`, studentNumber: "2024000000", email: `${id}@advisee.example.test`, cardinalMail: `${id}@mymail.example.test` });
  return id;
}

beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
  state.bindings = { ADMIN_GOOGLE_SUBS: "sub-admin" };
  await seedUser("amy", true);
  await seedUser("ben", true);
  await seedUser("una", false);
  await seedUser("admin", false);
  await t.db.insert(courses).values([{ code: "MATH146", title: "Calculus 1" }, { code: "CS101", title: "Programming 1" }]);
});
afterAll(() => t.dispose());
beforeEach(() => {
  state.current = null;
});

describe("who opens the Scheduler", () => {
  it("answers the /portal/scheduler page itself with the 404 before any of the Portal shows", async () => {
    await expect(openPage(["scheduler"])).rejects.toMatchObject(NOT_FOUND);
    await signIn("una");
    await expect(openPage(["scheduler"])).rejects.toMatchObject(NOT_FOUND);
    await signIn("amy");
    await expect(openPage(["scheduler"])).resolves.toBeTruthy();
  });

  it("shows a signed-out visitor and a User who isn't a Peer Adviser the 404 page", async () => {
    await expect(loadScheduler({})).rejects.toMatchObject(NOT_FOUND);
    await signIn("una");
    await expect(loadScheduler({})).rejects.toMatchObject(NOT_FOUND);
  });
});

describe("filters", () => {
  it("narrow real Advising Requests by status, Course, Campus and claimant", async () => {
    const mine = await seedRequest({ claimedByUserId: "amy", claimedAt: 1, status: "rescheduled" });
    const open = await seedRequest({ courseCode: "CS101", courseText: "CS101", campusId: "makati", campusText: "Makati" });
    const bens = await seedRequest({ claimedByUserId: "ben", claimedAt: 1 });
    await signIn("amy");
    const ids = async (query: Record<string, string>) => (await loadScheduler(query)).requests.map(({ id }) => id);

    expect(await ids({})).toEqual([bens, open, mine]);
    expect(await ids({ status: "rescheduled" })).toEqual([mine]);
    expect(await ids({ course: "CS101" })).toEqual([open]);
    expect(await ids({ campus: "makati" })).toEqual([open]);
    expect(await ids({ claimant: "me" })).toEqual([mine]);
    expect(await ids({ claimant: "none" })).toEqual([open]);
    expect(await ids({ claimant: "ben" })).toEqual([bens]);
  });

  it("ignore a filter that isn't a real choice instead of breaking the page", async () => {
    await signIn("amy");
    const result = await loadScheduler({ status: "made-up" });
    expect(result.filterError).toBe("Filter by a status, Course, campus or claimant");
    expect(result.requests).toEqual([]);
  });
});

describe("an open Advising Request", () => {
  it("shows the Advisee's contact and notes to the claimant only", async () => {
    const amys = await seedRequest({ claimedByUserId: "amy", claimedAt: 1 });
    await t.db.insert(advisingNotes).values({ id: "note-1", requestId: amys, authorUserId: "amy", body: "Prefers mornings" });

    await signIn("ben");
    const seenByBen = (await loadScheduler({ request: amys })).selected;
    expect(seenByBen).toMatchObject({ id: amys, access: "claimed", claimant: { userId: "amy" } });
    expect(JSON.stringify(seenByBen)).not.toContain(`Advisee of ${amys}`);
    expect(JSON.stringify(seenByBen)).not.toContain("Prefers mornings");

    await signIn("amy");
    const seenByAmy = (await loadScheduler({ request: amys })).selected;
    expect(seenByAmy).toMatchObject({
      access: "full",
      contact: { fullName: `Advisee of ${amys}`, email: `${amys}@advisee.example.test` },
      notes: [{ body: "Prefers mornings", authorName: "amy name" }],
    });
  });

  it("shows an unclaimed request's times to any Peer Adviser, without the Advisee's contact", async () => {
    const open = await seedRequest();
    await signIn("ben");
    const seen = (await loadScheduler({ request: open })).selected;
    expect(seen).toMatchObject({ access: "open", availableTimeText: "1-2pm" });
    expect(seen).not.toHaveProperty("contact");
  });

  it("shows an Administrator who isn't a Peer Adviser the full request, without a way to claim it (§14.2)", async () => {
    const bens = await seedRequest({ claimedByUserId: "ben", claimedAt: 1 });
    await signIn("admin");
    const { viewer, selected } = await loadScheduler({ request: bens });
    expect(viewer.isPeerAdviser).toBe(false);
    expect(selected).toMatchObject({ access: "full", contact: { fullName: `Advisee of ${bens}` } });
  });

  it("offers an Administrator every Peer Adviser to assign, the request's Campus first, without the current claimant (#193)", async () => {
    await seedUser("cara", false);
    await t.db.insert(peerAdvisers).values({ userId: "cara", campusId: "makati" });
    const makati = await seedRequest({ campusId: "makati", campusText: "Makati", claimedByUserId: "ben", claimedAt: 1 });
    const noCampus = await seedRequest({ campusId: null, campusText: "Somewhere" });

    await signIn("admin");
    expect((await loadScheduler({ request: makati })).assignees).toEqual([
      { userId: "cara", name: "cara name", sameCampus: true },
      { userId: "amy", name: "amy name", sameCampus: false },
    ]);
    expect((await loadScheduler({ request: noCampus })).assignees.map((a) => [a.userId, a.sameCampus])).toEqual([
      ["amy", false], ["ben", false], ["cara", false],
    ]);
    expect((await loadScheduler({})).assignees).toEqual([]);
  });

  it("offers a Peer Adviser who isn't an Administrator nobody to assign", async () => {
    const open = await seedRequest();
    await signIn("amy");
    const result = await loadScheduler({ request: open });
    expect(result.viewer.isAdministrator).toBe(false);
    expect(result.assignees).toEqual([]);
  });

  it("opens nothing for a request that doesn't exist", async () => {
    await signIn("amy");
    expect((await loadScheduler({ request: "req-missing" })).selected).toBeNull();
  });
});
