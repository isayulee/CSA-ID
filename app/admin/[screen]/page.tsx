import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { KitDraftReviews, KitDraftReviewsLoading } from "@/components/portal/kit-draft-reviews";
import { PeerAdviserApprovals, PeerAdviserApprovalsLoading } from "@/components/portal/peer-adviser-approvals";
import { PortalShell } from "@/components/portal/portal-shell";
import type { Actor } from "@/lib/admin";
import { getCurrentAdministrator } from "@/lib/auth/current-administrator";
import { getBindings } from "@/lib/cloudflare";
import { getDb } from "@/lib/db";
import { currentPortalAccount, type PortalActor } from "@/lib/portal/access";
import { listPendingKitDrafts } from "@/lib/portal/kits";
import { listPeerAdviserApprovals } from "@/lib/portal/peer-advisers";

export const metadata = { title: "Administrator", robots: { index: false, follow: false } };

async function PeerAdviserQueue({ user }: { user: Actor }) {
  const result = await listPeerAdviserApprovals({ db: getDb(), adminSubs: getBindings().ADMIN_GOOGLE_SUBS }, user).catch((error: unknown) => {
    console.error("Could not load Peer Adviser approvals", error);
    return null;
  });
  return <PeerAdviserApprovals approvals={result?.status === 200 ? result.body : null} />;
}

async function KitDraftQueue({ actor }: { actor: PortalActor }) {
  const result = await listPendingKitDrafts(getDb(), actor).catch((error: unknown) => {
    console.error("Could not load the Kit Draft review queue", error);
    return null;
  });
  return <KitDraftReviews drafts={result?.status === 200 ? result.body.drafts : null} />;
}

export default async function AdminScreenPage({ params }: { params: Promise<{ screen: string }> }) {
  const { screen } = await params;
  if (screen === "peer-advisers") {
    // Anyone who is not an Administrator, signed in or not, sees the plain 404 page.
    const account = await getCurrentAdministrator();
    if (!account) notFound();
    return <PortalShell area="peer-advisers" preview={false} showTasks showAdministration>
      <Suspense fallback={<PeerAdviserApprovalsLoading />}><PeerAdviserQueue user={account.user} /></Suspense>
    </PortalShell>;
  }

  if (screen === "kit-drafts") {
    // Check access before the loading boundary: once streaming starts, the 404 status can no longer be sent.
    const actor = (await currentPortalAccount())?.actor;
    if (!actor?.isAdministrator) notFound();
    return <PortalShell area="kit-drafts" preview={false} showTasks showAdministration>
      <Suspense fallback={<KitDraftReviewsLoading />}><KitDraftQueue actor={actor} /></Suspense>
    </PortalShell>;
  }

  // The sample Assignments screen moved into the Scheduler; it opens in development only.
  if (process.env.NODE_ENV !== "development") notFound();
  if (screen === "assignments") redirect("/portal/scheduler");
  notFound();
}
