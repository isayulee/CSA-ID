import { Directory } from "@/components/portal/directory";
import { PortalShell } from "@/components/portal/portal-shell";
import { requirePeerAdviserPage } from "@/lib/portal/access";

export const metadata = { title: "Directory", robots: { index: false, follow: false } };

export default async function DirectoryPage() {
  await requirePeerAdviserPage();
  return <PortalShell area="directory" preview={false} livePortal><Directory /></PortalShell>;
}
