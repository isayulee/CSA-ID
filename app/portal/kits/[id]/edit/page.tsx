import { notFound } from "next/navigation";
import { KitDraftForm } from "@/components/portal/kit-draft";
import { PortalShell } from "@/components/portal/portal-shell";
import { getDb } from "@/lib/db";
import { requirePeerAdviserPage } from "@/lib/portal/access";
import { readKit } from "@/lib/portal/kits";

export const metadata = { title: "Edit Kit Draft", robots: { index: false, follow: false } };

export default async function EditKitDraftPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePeerAdviserPage();
  const { id } = await params;
  const result = await readKit(getDb(), actor, id).catch(() => null);
  if (!result) return <PortalShell area="kits" preview={false} showTasks showAdministration={actor.isAdministrator}>
    <h1>Edit Kit Draft</h1><p role="alert">Could not load the Kit Draft. Reload to try again.</p>
  </PortalShell>;
  if (!("kit" in result.body)) notFound();

  const { kit, current, myDraft } = result.body;
  const version = myDraft ?? current;
  if (!version) notFound();
  return <PortalShell area="kits" preview={false} showTasks showAdministration={actor.isAdministrator}>
    <KitDraftForm key={version.versionId} courses={[]} initial={{
      ...kit,
      title: version.title,
      body: version.body,
      items: version.items,
      reviewNote: myDraft?.reviewNote ?? null,
      baseVersionId: myDraft ? myDraft.baseVersionId : current?.versionId ?? null,
      pendingVersionId: myDraft?.status === "pending" ? myDraft.versionId : undefined,
    }} />
  </PortalShell>;
}
