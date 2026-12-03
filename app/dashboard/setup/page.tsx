import { redirect } from "next/navigation";
import { PortalShell } from "@/components/portal/portal-shell";
import { SetupWizard } from "@/components/setup-wizard";
import { requirePeerAdviser } from "@/lib/portal/access";
import { readCurrentProfileEditor } from "@/lib/profile-editor-data";

export default async function SetupWizardPage() {
  const initial = await readCurrentProfileEditor();
  if (!initial) redirect("/login");
  if (initial.profile.status !== "draft") redirect("/dashboard");

  const actor = await requirePeerAdviser();

  return (
    <PortalShell area="profile" preview={false} showTasks={Boolean(actor)} showAdministration={actor?.isAdministrator}>
      <SetupWizard initial={initial} />
    </PortalShell>
  );
}
