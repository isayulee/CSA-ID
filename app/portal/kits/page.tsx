import { PortalShell } from "@/components/portal/portal-shell";
import { KitLibrary } from "@/components/portal/kit-library";
import { requirePeerAdviserPage } from "@/lib/portal/access";

export const metadata = { title: "Teaching Kits", robots: { index: false, follow: false } };

export default async function TeachingKitsPage() {
  const actor = await requirePeerAdviserPage();
  return <PortalShell area="kits" preview={false} showTasks showAdministration={actor.isAdministrator}><KitLibrary /></PortalShell>;
}
