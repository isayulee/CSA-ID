import { DashboardEditor } from "@/components/dashboard-editor";
import { PortalShell } from "@/components/portal/portal-shell";
import { requirePeerAdviser } from "@/lib/portal/access";
import { readCurrentProfileEditor } from "@/lib/profile-editor-data";
import { redirect } from "next/navigation";

export default async function DashboardPage() {
  const initial = await readCurrentProfileEditor();
  if (!initial) redirect("/login");

  const actor = await requirePeerAdviser();

  return (
    <PortalShell area="profile" showTasks={Boolean(actor)} showAdministration={actor?.isAdministrator} preview={false}>
      <DashboardEditor initial={initial} />
    </PortalShell>
  );
}
