import Link from "next/link";
import { ReportForm } from "@/components/report-form";
import styles from "@/components/desk-page.module.css";
import { getBindings } from "@/lib/cloudflare";

export const dynamic = "force-dynamic";

export default async function ReportPage({ searchParams }: { searchParams: Promise<{ profile?: string }> }) {
  const { profile } = await searchParams;
  const siteKey = profile ? (getBindings() as CloudflareEnv & { TURNSTILE_SITE_KEY?: string }).TURNSTILE_SITE_KEY ?? "" : "";
  return (
    <main className={styles.page}>
      <section className={styles.panel}>
        {profile ? <ReportForm profile={profile} siteKey={siteKey} /> : <>
          <h1>Report a profile</h1>
          <p>Open the report link on the profile you want to report.</p>
          <Link className="textLink" href="/">Back to home</Link>
        </>}
      </section>
    </main>
  );
}
