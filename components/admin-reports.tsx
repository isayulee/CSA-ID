"use client";

import { useRef, useState } from "react";
import type { OpenReport } from "@/lib/admin";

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

function ReportRow({ report }: { report: OpenReport }) {
  const createdAt = new Date(report.createdAt * 1000);
  const resultRef = useRef<HTMLParagraphElement>(null);
  const [activeAction, setActiveAction] = useState<Action | null>(null);
  const [reason, setReason] = useState("");
  const busy = activeAction !== null;
  const [notice, setNotice] = useState("");
  const [status, setStatus] = useState(report.profileStatus);
  const [closed, setClosed] = useState(false);

  async function run(action: Action) {
    const { path, pending, done } = ACTIONS[action];
    setActiveAction(action);
    resultRef.current?.focus();
    setNotice(pending);
    const closing = action === "resolved" || action === "dismissed";
    const body = closing ? { reportId: report.id, outcome: action, reason } : { profileId: report.profileId, reason };
    try {
      const response = await fetch(`/api/admin/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) return setNotice(result.error || "That didn't work. Try again");
      if (action === "suspend") setStatus("suspended");
      if (action === "unsuspend") setStatus("draft");
      if (closing) setClosed(true);
      setNotice(done);
      setReason("");
    } catch {
      setNotice("That didn't work. Check your connection and try again");
    } finally {
      setActiveAction(null);
    }
  }

  const canAct = !closed && reason.trim().length > 0 && !busy;
  const who = report.displayName ?? "this User";
  return (
    <li className="adminReport">
      <div className="adminReportHead">
        <strong>{REASON_LABELS[report.reason] ?? report.reason}</strong>
        <time dateTime={createdAt.toISOString()}>{reportDateTime.format(createdAt)}</time>
      </div>
      <p className="adminReportProfile">
        {report.profileId
          ? <>{report.displayName} · {report.slug ? <a href={`/id/${report.slug}`} target="_blank" rel="noreferrer">/id/{report.slug}</a> : "no address yet"} · <span className="statusBadge">{status}</span></>
          : "This Profile's account was deleted."}
      </p>
      <p className="adminReportDetails">{report.details}</p>
      <div className="adminReportActions">
        <label className="field">Reason for the audit log
          <input value={reason} maxLength={1000} disabled={closed} onChange={(event) => setReason(event.target.value)} />
        </label>
        <div className="buttonRow">
          {report.profileId && <>
            {status === "suspended"
              ? <button className="button buttonSmall" type="button" disabled={!canAct} aria-label={`Lift suspension for ${who}`} onClick={() => run("unsuspend")}>{activeAction === "unsuspend" ? ACTIONS.unsuspend.pending : "Lift suspension"}</button>
              : <button className="button buttonSmall" type="button" disabled={!canAct} aria-label={`Suspend Profile for ${who}`} onClick={() => run("suspend")}>{activeAction === "suspend" ? ACTIONS.suspend.pending : "Suspend Profile"}</button>}
            <button className="buttonSecondary buttonSmall" type="button" disabled={!canAct} aria-label={`Remove images for ${who}`} onClick={() => run("remove-images")}>{activeAction === "remove-images" ? ACTIONS["remove-images"].pending : "Remove images"}</button>
          </>}
          <button className="buttonSecondary buttonSmall" type="button" disabled={!canAct} aria-label={`Resolve report about ${who}`} onClick={() => run("resolved")}>{activeAction === "resolved" ? ACTIONS.resolved.pending : "Resolve"}</button>
          <button className="buttonSecondary buttonSmall" type="button" disabled={!canAct} aria-label={`Dismiss report about ${who}`} onClick={() => run("dismissed")}>{activeAction === "dismissed" ? ACTIONS.dismissed.pending : "Dismiss"}</button>
        </div>
        <p className="formStatus" role="status" ref={resultRef} tabIndex={-1}>{notice}</p>
      </div>
    </li>
  );
}

export function AdminReports({ reports }: { reports: OpenReport[] }) {
  if (reports.length === 0) return <p>No open Abuse Reports.</p>;
  return <ul className="adminReportList">{reports.map((report) => <ReportRow key={report.id} report={report} />)}</ul>;
}
