import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminReports, AdminReportsLoading } from "@/components/admin-reports";
import { PortalShell } from "@/components/portal/portal-shell";
import { listOpenReports, type Actor } from "@/lib/admin";
import { getCurrentAdministrator } from "@/lib/auth/current-administrator";
import { getBindings } from "@/lib/cloudflare";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "Abuse Reports", robots: { index: false, follow: false } };

async function AbuseReportQueue({ user }: { user: Actor }) {
  const { KV, ADMIN_GOOGLE_SUBS } = getBindings();
  const result = await listOpenReports({ db: getDb(), kv: KV, adminSubs: ADMIN_GOOGLE_SUBS }, user).catch((error: unknown) => {
    console.error("Could not load Abuse Reports", error);
    return null;
  });
  return <AdminReports reports={result && "reports" in result.body ? result.body.reports : null} />;
}

export default async function AdminPage() {
  // Check access before the loading boundary: once streaming starts, the 404 status can no longer be sent.
  const account = await getCurrentAdministrator();
  if (!account) notFound();
  return (
    <PortalShell area="reports" preview={false} showTasks showAdministration>
      <Suspense fallback={<AdminReportsLoading />}>
        <AbuseReportQueue user={account.user} />
      </Suspense>
    </PortalShell>
  );
}
