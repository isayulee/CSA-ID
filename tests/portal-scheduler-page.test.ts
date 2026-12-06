import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import {
  adviseeContacts, advisingNotes, advisingRequests, advisingRequestSlots, campuses, courses, peerAdviserAvailability, peerAdviserCourses, peerAdvisers, users,
} from "@/lib/db/schema";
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

  it("offers an Administrator every Peer Adviser to assign, marking the request's Campus, without the current claimant (#193)", async () => {
    await seedUser("cara", false);
    await t.db.insert(peerAdvisers).values({ userId: "cara", campusId: "makati" });
    const makati = await seedRequest({ campusId: "makati", campusText: "Makati", claimedByUserId: "ben", claimedAt: 1 });
    const noCampus = await seedRequest({ campusId: null, campusText: "Somewhere" });

    await signIn("admin");
    expect((await loadScheduler({ request: makati })).assignees).toEqual([
      { userId: "cara", name: "cara name", group: "campus" },
      { userId: "amy", name: "amy name", group: "other" },
    ]);
    expect((await loadScheduler({ request: noCampus })).assignees.map((a) => [a.userId, a.group])).toEqual([
      ["amy", "other"], ["ben", "other"], ["cara", "other"],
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

describe("Matching on an open Advising Request (§14.6)", () => {
  beforeAll(async () => {
    await t.db.insert(campuses).values([{ id: "intramuros", name: "Intramuros" }, { id: "makati", name: "Makati" }]).onConflictDoNothing();
    await seedUser("cal", true);
    await t.db.update(peerAdvisers).set({ campusId: "makati" }).where(eq(peerAdvisers.userId, "cal"));
    await t.db.insert(peerAdviserCourses).values([
      { userId: "amy", courseCode: "MATH146" }, { userId: "ben", courseCode: "MATH146" }, { userId: "cal", courseCode: "MATH146" },
    ]);
    await t.db.insert(peerAdviserAvailability).values([
      { userId: "amy", weekday: 1, hour: 9 },
      { userId: "ben", weekday: 1, hour: 9 }, { userId: "ben", weekday: 1, hour: 10 },
      { userId: "cal", weekday: 1, hour: 9 }, { userId: "cal", weekday: 1, hour: 10 },
    ]);
  });
  const withSlots = async (overrides: Partial<typeof advisingRequests.$inferInsert> = {}) => {
    const id = await seedRequest(overrides);
    await t.db.insert(advisingRequestSlots).values([{ requestId: id, weekday: 1, hour: 9 }, { requestId: id, weekday: 1, hour: 10 }]);
    return id;
  };

  it("ranks the Peer Advisers who tutor the Course on the request's Campus by the hours they are free", async () => {
    const open = await withSlots();
    for (const viewer of ["amy", "admin"]) {
      await signIn(viewer);
      const { matching } = await loadScheduler({ request: open });
      expect(matching).toMatchObject({
        ok: true,
        slotCount: 2,
        suggestions: [{ userId: "ben", name: "ben name", matchingSlots: 2 }, { userId: "amy", name: "amy name", matchingSlots: 1 }],
      });
    }
  });

  it("breaks a tie by the fewest pending or rescheduled requests claimed, ignoring finished ones", async () => {
    await signIn("amy");
    const before = (await loadScheduler({ request: await withSlots() })).matching;
    if (!before?.ok) throw new Error("expected suggestions");
    const counts = new Map(before.suggestions.map(({ userId, claimedPendingOrRescheduledCount }) => [userId, claimedPendingOrRescheduledCount]));
    await seedRequest({ claimedByUserId: "amy", claimedAt: 1, status: "done" });
    for (let i = 0; i <= (counts.get("amy") ?? 0); i++) await seedRequest({ claimedByUserId: "ben", claimedAt: 1, status: "rescheduled" });

    // One slot both are free for: a tie on hours, so open requests decide.
    const open = await seedRequest();
    await t.db.insert(advisingRequestSlots).values({ requestId: open, weekday: 1, hour: 9 });
    const { matching } = await loadScheduler({ request: open });
    expect(matching).toMatchObject({ ok: true, slotCount: 1, suggestions: [
      { userId: "amy", matchingSlots: 1, claimedPendingOrRescheduledCount: counts.get("amy") },
      { userId: "ben", matchingSlots: 1, claimedPendingOrRescheduledCount: (counts.get("ben") ?? 0) + (counts.get("amy") ?? 0) + 1 },
    ] });
  });

  it("says why there are no suggestions when the request has no Course, no Campus or unclear times", async () => {
    await signIn("amy");
    const reasonsFor = async (overrides: Partial<typeof advisingRequests.$inferInsert>) =>
      (await loadScheduler({ request: await withSlots(overrides) })).matching;
    expect(await reasonsFor({ courseCode: null })).toEqual({ ok: false, reasons: ["course_missing"] });
    expect(await reasonsFor({ campusId: null })).toEqual({ ok: false, reasons: ["campus_missing"] });
    expect(await reasonsFor({ timesUnclear: true })).toEqual({ ok: false, reasons: ["times_unclear"] });
    expect(await reasonsFor({ courseCode: null, campusId: null, timesUnclear: true }))
      .toEqual({ ok: false, reasons: ["course_missing", "campus_missing", "times_unclear"] });
  });

  it("shows an empty list when no Peer Adviser on the Campus tutors the Course", async () => {
    const open = await withSlots({ courseCode: "CS101" });
    await signIn("amy");
    expect((await loadScheduler({ request: open })).matching).toEqual({ ok: true, slotCount: 2, suggestions: [] });
  });

  it("suggests no one for a claimed request", async () => {
    const claimed = await withSlots({ claimedByUserId: "ben", claimedAt: 1 });
    for (const viewer of ["ben", "amy", "admin"]) {
      await signIn(viewer);
      expect((await loadScheduler({ request: claimed })).matching).toBeNull();
    }
  });

  it("lists Matching suggestions first in the assign picker, then same-campus, then other campuses (#217)", async () => {
    await seedUser("dan", true);
    const open = await withSlots();
    await signIn("admin");

    const { assignees } = await loadScheduler({ request: open });
    const makatiIds = (await t.db.select({ userId: peerAdvisers.userId }).from(peerAdvisers).where(eq(peerAdvisers.campusId, "makati")))
      .map(({ userId }) => userId)
      .sort();
    expect(makatiIds).toContain("cal");

    expect(assignees).toEqual([
      { userId: "ben", name: "ben name", group: "suggested" },
      { userId: "amy", name: "amy name", group: "suggested" },
      { userId: "dan", name: "dan name", group: "campus" },
      ...makatiIds.map((userId) => ({ userId, name: `${userId} name`, group: "other" as const })),
    ]);
    expect(new Set(assignees.map((a) => a.userId)).size).toBe(assignees.length);

    const claimed = await withSlots({ claimedByUserId: "ben", claimedAt: 1 });
    const claimedAssignees = (await loadScheduler({ request: claimed })).assignees;
    expect(claimedAssignees.some((a) => a.group === "suggested")).toBe(false);
    expect(claimedAssignees.some((a) => a.userId === "ben")).toBe(false);
    expect(claimedAssignees).toEqual([
      { userId: "amy", name: "amy name", group: "campus" },
      { userId: "dan", name: "dan name", group: "campus" },
      ...makatiIds.map((userId) => ({ userId, name: `${userId} name`, group: "other" as const })),
    ]);
  });
});
