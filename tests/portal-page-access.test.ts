import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import AdminScreenPage from "@/app/admin/[screen]/page";
import DashboardPage from "@/app/dashboard/page";
import PortalPage from "@/app/portal/[[...screen]]/page";
import DirectoryPage from "@/app/portal/directory/page";
import TeachingKitPage from "@/app/portal/kits/[id]/page";
import EditKitDraftPage from "@/app/portal/kits/[id]/edit/page";
import NewKitDraftPage from "@/app/portal/kits/new/page";
import TeachingKitsPage from "@/app/portal/kits/page";
import SettingsPage from "@/app/portal/me/page";
import { createSession, SESSION_COOKIE } from "@/lib/auth/session";
import { prepareSignIn } from "@/lib/auth/sign-in-landing";
import { findOrCreateUser } from "@/lib/auth/users";
import { createTestDb } from "./helpers";

let session: string | undefined;
let database: Awaited<ReturnType<typeof createTestDb>>;
let plainUserSession: string;

vi.mock("@/lib/db", () => ({ getDb: () => database.db }));
vi.mock("@/lib/cloudflare", () => ({ getBindings: () => ({ ADMIN_GOOGLE_SUBS: "administrator" }) }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    get: (name: string) => name === SESSION_COOKIE && session
      ? { name, value: session }
      : undefined,
  }),
}));

beforeAll(async () => {
  database = await createTestDb();
  const user = await findOrCreateUser(database.db, { sub: "plain-user", email: "user@example.test" });
  await prepareSignIn(database.db, user.id, { displayName: "Plain User", roleTitle: "", bio: "" });
  plainUserSession = await createSession(database.db, user.id);
});

afterAll(async () => database?.dispose());

function portal(screen: string[], searchParams: Awaited<Parameters<typeof PortalPage>[0]["searchParams"]> = {}) {
  return () => PortalPage({ params: Promise.resolve({ screen }), searchParams: Promise.resolve(searchParams) });
}

const pages = [
  { path: "/portal", load: portal([]) },
  { path: "/portal/scheduler", load: portal(["scheduler"]) },
  { path: "/portal/scheduler?manage=1", load: portal(["scheduler"], { manage: "1" }) },
  { path: "/portal/tasks", load: portal(["tasks"]) },
  { path: "/portal/tasks/board-id", load: portal(["tasks", "board-id"]) },
  { path: "/portal/directory", load: DirectoryPage },
  { path: "/portal/me", load: SettingsPage },
  { path: "/portal/kits", load: TeachingKitsPage },
  { path: "/portal/kits/kit-id", load: () => TeachingKitPage({ params: Promise.resolve({ id: "kit-id" }) }) },
  { path: "/portal/kits/new", load: NewKitDraftPage },
  { path: "/portal/kits/kit-id/edit", load: () => EditKitDraftPage({ params: Promise.resolve({ id: "kit-id" }) }) },
  { path: "/admin/peer-advisers", load: () => AdminScreenPage({ params: Promise.resolve({ screen: "peer-advisers" }) }) },
];

describe("live Portal page access", () => {
  it.each(pages)("$path returns 404 for signed-out Users and Users without Portal access", async ({ load }) => {
    session = undefined;
    await expect(load()).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
    session = plainUserSession;
    await expect(load()).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
  });

  it("keeps the Profile editor available to signed-in Users outside the Portal", async () => {
    session = undefined;
    await expect(DashboardPage()).rejects.toMatchObject({ message: "NEXT_REDIRECT" });
    session = plainUserSession;
    await expect(DashboardPage()).resolves.toMatchObject({
      props: { area: "profile", showTasks: false },
    });
  });
});
