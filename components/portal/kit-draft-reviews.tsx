"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import type { PendingKitDraft } from "@/lib/portal/kits";
import { AdminHeading, AdminLoadError, AdminLoadingSkeleton } from "./admin-states";
import { academicTerm, Materials } from "./kit-library";
import { portalRequest } from "./portal-data";
import styles from "./admin.module.css";

const TITLE = "Kit Draft reviews";
const LEAD = "Approve a Kit Draft to make it the Teaching Kit Peer Advisers see, or reject it with a note for its author. Every review is recorded in the audit log.";

type ReviewAction = "approve" | "reject";

/** The Administrator's Kit Draft review queue (§14.9). `drafts` is null when the queue could not load. */
export function KitDraftReviews({ drafts }: { drafts: PendingKitDraft[] | null }) {
  const router = useRouter();
  const result = useRef<HTMLDivElement>(null);
  const inFlightRef = useRef(new Set<string>());
  const [inFlight, setInFlight] = useState<ReadonlyMap<string, ReviewAction>>(() => new Map());
  const [outcome, setOutcome] = useState<{ text: string; failed: boolean } | null>(null);
  const [noteMissing, setNoteMissing] = useState<string | null>(null);

  if (drafts === null) {
    return <AdminLoadError title={TITLE} lead={LEAD} message="Could not load the Kit Drafts. Reload to try again." />;
  }

  async function review(event: FormEvent<HTMLFormElement>, draft: PendingKitDraft) {
    event.preventDefault();
    if (inFlightRef.current.has(draft.versionId)) return;
    const action: ReviewAction = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "reject" ? "reject" : "approve";
    const note = String(new FormData(event.currentTarget).get("note") ?? "").trim();
    setOutcome(null);
    setNoteMissing(action === "reject" && !note ? draft.versionId : null);
    if (action === "reject" && !note) return;
    inFlightRef.current.add(draft.versionId);
    setInFlight((current) => new Map(current).set(draft.versionId, action));
    try {
      await portalRequest(`/api/admin/kit-drafts/${action}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(action === "reject" ? { versionId: draft.versionId, note } : { versionId: draft.versionId }),
      });
      setOutcome({ text: action === "reject" ? `Rejected “${draft.title}”. Its author can read your note.` : `Approved “${draft.title}”. Peer Advisers now see it.`, failed: false });
    } catch (failure) {
      setOutcome({ text: `Could not review “${draft.title}”. ${failure instanceof Error ? failure.message : "Try again in a moment."}`, failed: true });
    } finally {
      // Reload the queue either way: a failure may mean another Administrator already reviewed this Kit Draft.
      router.refresh();
      inFlightRef.current.delete(draft.versionId);
      setInFlight((current) => {
        const next = new Map(current);
        next.delete(draft.versionId);
        return next;
      });
      // The form may leave the list, so keep keyboard focus on the result.
      result.current?.focus();
    }
  }

  return <div className={styles.page}>
    <AdminHeading title={TITLE} lead={LEAD} />
    {/* Live regions stay mounted so screen readers announce what changes in them. */}
    <div ref={result} tabIndex={-1} className={styles.stickyStatus}>
      <p role="status" className={styles.statusBanner}>{inFlight.size > 0 ? "Saving review…" : outcome && !outcome.failed ? outcome.text : ""}</p>
      <p role="alert" className={styles.alertBanner}>{outcome?.failed ? outcome.text : ""}</p>
    </div>
    {drafts.length === 0 ? <div className={styles.emptyPanel}>
      <p>No Kit Drafts are waiting for review.</p>
      <Link className={styles.textLink} href="/portal/kits">Browse Teaching Kits</Link>
    </div>
      : <div className={styles.stack}>{drafts.map((draft) => {
        const headingId = `draft-${draft.versionId}`;
        const pendingAction = inFlight.get(draft.versionId);
        const busy = pendingAction !== undefined;
        return <form key={draft.versionId} aria-labelledby={headingId} className={styles.panel} onSubmit={(event) => review(event, draft)}>
          <div className={styles.cardHead}>
            <h2 id={headingId}>{draft.title}</h2>
            <span className={styles.badge} data-tone="highlight">Pending review</span>
          </div>
          <p className={styles.meta}>{draft.courseCode} · {academicTerm(draft)} · by {draft.authorName ?? "a former Peer Adviser"}</p>
          {draft.stale && <p className={styles.callout}><strong>Out of date.</strong> This Kit Draft was written against an older approved version. Approving it replaces the newer content.</p>}
          <div className={styles.materials}><Materials version={draft} newTab /></div>
          <Link className={styles.textLink} href={`/portal/kits/${encodeURIComponent(draft.kitId)}`}>Open the Teaching Kit</Link>
          <label className={styles.field}>Note for the author (needed to reject)
            <textarea name="note" maxLength={1000} rows={2} />
          </label>
          {noteMissing === draft.versionId && <p role="alert" className={styles.fieldAlert}>Write a note for the author before rejecting.</p>}
          <div className={styles.actions}>
            <button className={styles.button} value="approve" disabled={busy}>{pendingAction === "approve" ? "Approving…" : "Approve"}</button>
            <button className={styles.secondary} value="reject" disabled={busy}>{pendingAction === "reject" ? "Rejecting…" : "Reject"}</button>
          </div>
        </form>;
      })}</div>}
  </div>;
}

/** Shown while the queue loads; the heading stays put so the page does not jump. */
export function KitDraftReviewsLoading() {
  return <AdminLoadingSkeleton title={TITLE} lead={LEAD} status="Loading Kit Drafts…" />;
}
