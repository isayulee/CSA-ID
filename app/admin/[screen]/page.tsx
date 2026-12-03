import { notFound, redirect } from "next/navigation";
import { KitDraftReviews } from "@/components/portal/kit-draft-reviews";
import { PeerAdviserApprovals } from "@/components/portal/peer-adviser-approvals";
import { PortalShell } from "@/components/portal/portal-shell";
import { getCurrentAdministrator } from "@/lib/auth/current-administrator";
import { getBindings } from "@/lib/cloudflare";
import { getDb } from "@/lib/db";
import { currentPortalAccount } from "@/lib/portal/access";
import { listPendingKitDrafts } from "@/lib/portal/kits";
import { listPeerAdviserApprovals } from "@/lib/portal/peer-advisers";

export const metadata = { title: "Administrator", robots: { index: false, follow: false } };

export default async function AdminScreenPage({ params }: { params: Promise<{ screen: string }> }) {
  const { screen } = await params;
  if (screen === "peer-advisers") {
    // Anyone who is not an Administrator, signed in or not, sees the plain 404 page.
    const account = await getCurrentAdministrator();
    if (!account) notFound();
    const result = await listPeerAdviserApprovals({ db: getDb(), adminSubs: getBindings().ADMIN_GOOGLE_SUBS }, account.user);
    if (result.status !== 200) notFound();
    return <PortalShell area="peer-advisers" preview={false}>
      <PeerAdviserApprovals {...result.body} />
    </PortalShell>;
  }

  if (screen === "kit-drafts") {
    const actor = (await currentPortalAccount())?.actor;
    if (!actor?.isAdministrator) notFound();
    const result = await listPendingKitDrafts(getDb(), actor).catch((error: unknown) => {
      console.error("Could not load the Kit Draft review queue", error);
      return null;
    });
    return <PortalShell area="kit-drafts" preview={false}>
      <KitDraftReviews drafts={result?.status === 200 ? result.body.drafts : null} />
    </PortalShell>;
  }

  // The sample Assignments screen moved into the Scheduler; it opens in development only.
  if (process.env.NODE_ENV !== "development") notFound();
  if (screen === "assignments") redirect("/portal/scheduler");
  notFound();
}
