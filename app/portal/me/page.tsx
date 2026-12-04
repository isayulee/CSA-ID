import { PortalShell } from "@/components/portal/portal-shell";
import { Settings } from "@/components/portal/settings";
import { requirePeerAdviserPage } from "@/lib/portal/access";

export const metadata = { title: "Settings", robots: { index: false, follow: false } };

export default async function SettingsPage() {
  const actor = await requirePeerAdviserPage();
  return <PortalShell area="me" preview={false} showTasks showAdministration={actor.isAdministrator}><Settings /></PortalShell>;
}
