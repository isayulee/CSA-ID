import Link from "next/link";
import { notFound } from "next/navigation";
import { KitContents } from "@/components/portal/kit-library";
import { PortalShell } from "@/components/portal/portal-shell";
import styles from "@/components/portal/adviser-desk.module.css";
import { getDb } from "@/lib/db";
import { requirePeerAdviserPage } from "@/lib/portal/access";
import { readKit } from "@/lib/portal/kits";

export const metadata = { title: "Teaching Kit", robots: { index: false, follow: false } };

export default async function TeachingKitPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePeerAdviserPage();
  const { id } = await params;
  const result = await readKit(getDb(), actor, id).catch(() => null);
  if (result?.status === 404) notFound();

  return <PortalShell area="kits" preview={false} showTasks showAdministration={actor.isAdministrator}>
    <Link className={styles.back} href="/portal/kits">← All Teaching Kits</Link>
    {result && "kit" in result.body ? <KitContents detail={result.body} /> :
      <section className={styles.heading}>
        <h1>Teaching Kit</h1>
        <p role="alert">Could not load the Teaching Kit. Reload to try again.</p>
      </section>}
  </PortalShell>;
}
