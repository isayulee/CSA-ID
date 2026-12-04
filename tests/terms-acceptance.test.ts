import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { profiles, publishedProfiles, reservedSlugs, users } from "@/lib/db/schema";
import { TERMS_VERSION } from "@/lib/legal";
import { loadPublishedProfile } from "@/lib/public/published-profile";
import { createTestDb } from "./helpers";

const state = vi.hoisted(() => ({ db: null as unknown, current: null as unknown }));

vi.mock("@/lib/db", () => ({ getDb: () => state.db }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentAccount: async () => state.current }));
vi.mock("@/lib/edge-cache", () => ({ purgeProfilePage: async () => {} }));

const termsRoute = await import("@/app/api/profile/terms/route");
const publishRoute = await import("@/app/api/profile/publish/route");

let t: Awaited<ReturnType<typeof createTestDb>>;
const ORIGIN = "http://localhost:3100";
const post = (path: string, body?: unknown) =>
  new Request(`${ORIGIN}${path}`, { method: "POST", headers: { "content-type": "application/json", origin: ORIGIN }, body: body === undefined ? undefined : JSON.stringify(body) });

async function seed(id: string, values: Partial<typeof profiles.$inferInsert> = {}) {
  await t.db.insert(users).values({ id: `u-${id}`, googleSub: `sub-${id}`, email: `${id}@example.test`, name: id });
  await t.db.insert(reservedSlugs).values({ slug: id });
  await t.db.insert(profiles).values({ id, userId: `u-${id}`, slug: id, displayName: id, roleTitle: "Peer Adviser", evaluationUrl: "https://forms.example/e", ...values });
}

async function signInAs(id: string) {
  const [user] = await t.db.select().from(users).where(eq(users.id, `u-${id}`));
  const [profile] = await t.db.select().from(profiles).where(eq(profiles.id, id));
  state.current = { user, profile };
}

const termsOf = async (id: string) =>
  (await t.db.select({ version: profiles.termsVersion, acceptedAt: profiles.termsAcceptedAt, status: profiles.status }).from(profiles).where(eq(profiles.id, id)))[0];

beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
});
afterAll(() => t.dispose());
beforeEach(() => { state.current = null; });

describe("accepting the Terms", () => {
  it("records the version and time on the signed-in User's Profile only", async () => {
    await seed("amy");
    await seed("ben");
    await signInAs("amy");
    const response = await termsRoute.POST(post("/api/profile/terms", { version: TERMS_VERSION }));
    expect(response.status).toBe(200);
    expect(await termsOf("amy")).toMatchObject({ version: TERMS_VERSION, acceptedAt: expect.any(Number) });
    expect(await termsOf("ben")).toMatchObject({ version: null, acceptedAt: null });
  });

  it("refuses a version other than the current one and writes nothing", async () => {
    await seed("cal");
    await signInAs("cal");
    const response = await termsRoute.POST(post("/api/profile/terms", { version: "2000-01-01" }));
    expect(response.status).toBe(409);
    expect(await termsOf("cal")).toMatchObject({ version: null, acceptedAt: null });
  });

  it("refuses a signed-out request", async () => {
    const response = await termsRoute.POST(post("/api/profile/terms", { version: TERMS_VERSION }));
    expect(response.status).toBe(401);
  });
});

describe("publishing needs the current Terms", () => {
  it("refuses a User who has not accepted them and publishes nothing", async () => {
    await seed("dee");
    await signInAs("dee");
    const response = await publishRoute.POST(post("/api/profile/publish"));
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "Accept the current Terms of Use before publishing" });
    expect((await termsOf("dee")).status).toBe("draft");
    expect(await loadPublishedProfile(t.db, "dee")).toBeNull();
  });

  it("publishes once the User accepts", async () => {
    await seed("eve");
    await signInAs("eve");
    await termsRoute.POST(post("/api/profile/terms", { version: TERMS_VERSION }));
    await signInAs("eve");
    const response = await publishRoute.POST(post("/api/profile/publish"));
    expect(response.status).toBe(200);
    expect(await loadPublishedProfile(t.db, "eve")).toMatchObject({ displayName: "eve" });
  });

  it("asks again after the Terms change, and keeps the live Profile up until then", async () => {
    await seed("fay", { status: "published", termsVersion: "2000-01-01", termsAcceptedAt: 946_684_800 });
    await t.db.insert(publishedProfiles).values({ profileId: "fay", slug: "fay", displayName: "fay", roleTitle: "Peer Adviser", bio: "", accentColor: "#B5121B", evaluationUrl: "https://forms.example/e" });
    await signInAs("fay");
    expect((await publishRoute.POST(post("/api/profile/publish"))).status).toBe(403);
    expect(await loadPublishedProfile(t.db, "fay")).toMatchObject({ displayName: "fay" });

    await termsRoute.POST(post("/api/profile/terms", { version: TERMS_VERSION }));
    await signInAs("fay");
    expect((await publishRoute.POST(post("/api/profile/publish"))).status).toBe(200);
    expect((await termsOf("fay")).version).toBe(TERMS_VERSION);
  });
});
