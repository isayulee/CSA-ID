import { notFound, redirect } from "next/navigation";
import { AdminPortalPreview } from "@/components/portal/admin-portal-preview";
import { PeerAdviserApprovals } from "@/components/portal/peer-adviser-approvals";
import { PortalShell } from "@/components/portal/portal-shell";
import { getCurrentAdministrator } from "@/lib/auth/current-administrator";
import { getBindings } from "@/lib/cloudflare";
import { getDb } from "@/lib/db";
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
    return <PortalShell area="peer-advisers" preview={false} showTasks showAdministration>
      <PeerAdviserApprovals {...result.body} />
    </PortalShell>;
  }

  // The other Administrator screens still show sample data, in development only.
  if (process.env.NODE_ENV !== "development") notFound();
  if (screen === "assignments") redirect("/portal/scheduler");
  if (screen !== "kit-drafts") notFound();
  return <AdminPortalPreview area={screen} />;
}
