"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { OpenReport } from "@/lib/admin";
import styles from "./portal/admin.module.css";

const REASON_LABELS: Record<string, string> = {
  "impersonation": "Impersonation",
  "malicious-link": "Malicious link",
  "prohibited-content": "Prohibited content",
};

type Action = "suspend" | "unsuspend" | "remove-images" | "resolved" | "dismissed";

const ACTIONS: Record<Action, { path: string; pending: string; done: string }> = {
  "suspend": { path: "suspend", pending: "Suspending…", done: "Profile suspended" },
  "unsuspend": { path: "unsuspend", pending: "Lifting…", done: "Suspension lifted. The Profile is a draft again" },
  "remove-images": { path: "remove-images", pending: "Removing images…", done: "Images removed" },
  "resolved": { path: "reports/close", pending: "Resolving…", done: "Report resolved" },
  "dismissed": { path: "reports/close", pending: "Dismissing…", done: "Report dismissed" },
};

const reportDateTime = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Manila",
});

function Heading() {
  return (
    <header className={styles.heading}>
      <h1>Abuse Reports</h1>
      <p>Open reports, newest first. Every action needs a reason and is recorded in the audit log.</p>
    </header>
  );
}

export function AdminReportsLoading() {
  return (
    <div className={styles.page}>
      <Heading />
      <p role="status" className={styles.loadingStatus}>Loading Abuse Reports…</p>
      <div className={styles.skeletonList} aria-hidden="true">
        {[0, 1].map((item) => (
          <div key={item} className={styles.skeletonCard}>
            <span className={styles.skeletonHeading} />
            <span className={styles.skeletonLine} />
            <span className={styles.skeletonControl} />
          </div>
        ))}
      </div>
    </div>
  );
}

function ReportRow({ report }: { report: OpenReport }) {
  const createdAt = new Date(report.createdAt * 1000);
  const resultRef = useRef<HTMLDivElement>(null);
  const [activeAction, setActiveAction] = useState<Action | null>(null);
  const [reason, setReason] = useState("");
  const [outcome, setOutcome] = useState<{ text: string; failed: boolean } | null>(null);
  const [status, setStatus] = useState(report.profileStatus);
  const [closedAs, setClosedAs] = useState<"resolved" | "dismissed" | null>(null);
  const busy = activeAction !== null;
  const closed = closedAs !== null;

  async function run(action: Action) {
    const { path, done } = ACTIONS[action];
    setActiveAction(action);
    setOutcome(null);
    const closing = action === "resolved" || action === "dismissed";
    const body = closing ? { reportId: report.id, outcome: action, reason } : { profileId: report.profileId, reason };
    try {
      const response = await fetch(`/api/admin/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) {
        setOutcome({ text: result.error || "That didn't work. Try again", failed: true });
        return;
      }
      if (action === "suspend") setStatus("suspended");
      if (action === "unsuspend") setStatus("draft");
      if (closing) setClosedAs(action);
      setOutcome({ text: done, failed: false });
      setReason("");
    } catch {
      setOutcome({ text: "That didn't work. Check your connection and try again", failed: true });
    } finally {
      setActiveAction(null);
      resultRef.current?.focus();
    }
  }

  const canAct = !closed && reason.trim().length > 0 && !busy;
  const who = report.displayName ?? "this User";
  return (
    <li className={closedAs ? `${styles.panel} ${styles.closedPanel}` : styles.panel}>
      <div className={styles.cardHead}>
        <strong>{REASON_LABELS[report.reason] ?? report.reason}</strong>
        <div className={styles.meta}>
          {closedAs && <span className={styles.badge}>{closedAs === "resolved" ? "Resolved" : "Dismissed"}</span>}
          <time dateTime={createdAt.toISOString()}>{reportDateTime.format(createdAt)}</time>
        </div>
      </div>
      <p className={styles.meta}>
        {report.profileId
          ? <>
              <span>{report.displayName}</span>
              <span aria-hidden="true">·</span>
              {report.slug
                ? <a href={`/id/${report.slug}`} target="_blank" rel="noreferrer">/id/{report.slug}</a>
                : <span>no address yet</span>}
              <span aria-hidden="true">·</span>
              <span className={styles.badge} data-tone={status === "suspended" ? "suspended" : "pending"}>{status}</span>
            </>
          : "This Profile's account was deleted."}
      </p>
      <p className={styles.bodyText}>{report.details}</p>
      <div className={styles.stack}>
        <label className={styles.field}>Reason for the audit log
          <input value={reason} maxLength={1000} disabled={closed || busy} onChange={(event) => setReason(event.target.value)} />
        </label>
        <div className={styles.actions}>
          {report.profileId && <>
            {status === "suspended"
              ? <button className={styles.button} type="button" disabled={!canAct} aria-label={`Lift suspension for ${who}`} onClick={() => run("unsuspend")}>{activeAction === "unsuspend" ? ACTIONS.unsuspend.pending : "Lift suspension"}</button>
              : <button className={styles.button} type="button" disabled={!canAct} aria-label={`Suspend Profile for ${who}`} onClick={() => run("suspend")}>{activeAction === "suspend" ? ACTIONS.suspend.pending : "Suspend Profile"}</button>}
            <button className={styles.secondary} type="button" disabled={!canAct} aria-label={`Remove images for ${who}`} onClick={() => run("remove-images")}>{activeAction === "remove-images" ? ACTIONS["remove-images"].pending : "Remove images"}</button>
          </>}
          <button className={styles.secondary} type="button" disabled={!canAct} aria-label={`Resolve report about ${who}`} onClick={() => run("resolved")}>{activeAction === "resolved" ? ACTIONS.resolved.pending : "Resolve"}</button>
          <button className={styles.secondary} type="button" disabled={!canAct} aria-label={`Dismiss report about ${who}`} onClick={() => run("dismissed")}>{activeAction === "dismissed" ? ACTIONS.dismissed.pending : "Dismiss"}</button>
        </div>
        <div ref={resultRef} tabIndex={-1}>
          <p role="status" className={styles.statusBanner}>{activeAction ? ACTIONS[activeAction].pending : outcome && !outcome.failed ? outcome.text : ""}</p>
          <p role="alert" className={styles.alertBanner}>{outcome?.failed ? outcome.text : ""}</p>
        </div>
      </div>
    </li>
  );
}

export function AdminReports({ reports }: { reports: OpenReport[] | null }) {
  const router = useRouter();
  if (reports === null) {
    return (
      <div className={styles.page}>
        <Heading />
        <div className={styles.errorPanel}>
          <p role="alert">Could not load Abuse Reports. Try again in a moment.</p>
          <button type="button" className={styles.secondary} onClick={() => router.refresh()}>Try again</button>
        </div>
      </div>
    );
  }
  if (reports.length === 0) {
    return (
      <div className={styles.page}>
        <Heading />
        <div className={styles.emptyPanel}>
          <p>No open Abuse Reports.</p>
        </div>
      </div>
    );
  }
  return (
    <div className={styles.page}>
      <Heading />
      <ul className={styles.list}>{reports.map((report) => <ReportRow key={report.id} report={report} />)}</ul>
    </div>
  );
}
