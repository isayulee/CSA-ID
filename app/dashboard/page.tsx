import { Suspense } from "react";
import { DashboardEditor } from "@/components/dashboard-editor";
import { PortalShell } from "@/components/portal/portal-shell";
import { ProfileEditorErrorBoundary, ProfileEditorLoading } from "@/components/profile-editor-states";
import { getCurrentAccount } from "@/lib/auth/current-user";
import { requirePeerAdviser } from "@/lib/portal/access";
import { readCurrentProfileEditor } from "@/lib/profile-editor-data";
import { redirect } from "next/navigation";

async function ProfileEditor() {
  const initial = await readCurrentProfileEditor();
  if (!initial) redirect("/login");
  return <DashboardEditor initial={initial} />;
}

export default async function DashboardPage() {
  if (!(await getCurrentAccount())) redirect("/login");

  const actor = await requirePeerAdviser();

  return (
    <PortalShell area="profile" showTasks={Boolean(actor)} showAdministration={actor?.isAdministrator} preview={false}>
      <ProfileEditorErrorBoundary>
        <Suspense fallback={<ProfileEditorLoading />}><ProfileEditor /></Suspense>
      </ProfileEditorErrorBoundary>
    </PortalShell>
  );
}
