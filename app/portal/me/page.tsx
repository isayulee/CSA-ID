import { PortalShell } from "@/components/portal/portal-shell";
import { Settings } from "@/components/portal/settings";
import { requirePeerAdviserPage } from "@/lib/portal/access";

export const metadata = { title: "Settings", robots: { index: false, follow: false } };

export default async function SettingsPage() {
  await requirePeerAdviserPage();
  return <PortalShell area="me" preview={false} livePortal><Settings /></PortalShell>;
}
