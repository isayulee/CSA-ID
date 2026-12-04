import { asc } from "drizzle-orm";
import { KitDraftForm } from "@/components/portal/kit-draft";
import { PortalShell } from "@/components/portal/portal-shell";
import { getDb } from "@/lib/db";
import { courses } from "@/lib/db/schema";
import { requirePeerAdviserPage } from "@/lib/portal/access";

export const metadata = { title: "New Kit Draft", robots: { index: false, follow: false } };

export default async function NewKitDraftPage() {
  const actor = await requirePeerAdviserPage();
  const choices = await getDb().select({ code: courses.code, title: courses.title }).from(courses).orderBy(asc(courses.code)).catch(() => null);
  return <PortalShell area="kits" preview={false} showTasks showAdministration={actor.isAdministrator}>
    {choices ? <>
      {!choices.length && <p role="status">No Courses are available for a Kit Draft.</p>}
      <KitDraftForm courses={choices} />
    </> : <><h1>New Kit Draft</h1><p role="alert">Could not load Courses. Reload to try again.</p></>}
  </PortalShell>;
}
