"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import type { PendingKitDraft } from "@/lib/portal/kits";
import { academicTerm, Materials } from "./kit-library";
import { portalRequest } from "./portal-data";
import styles from "./portal.module.css";

/** The Administrator's Kit Draft review queue (§14.9). `drafts` is null when the queue could not load. */
export function KitDraftReviews({ drafts }: { drafts: PendingKitDraft[] | null }) {
  const router = useRouter();
  const result = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<{ text: string; failed: boolean } | null>(null);
  const [noteMissing, setNoteMissing] = useState<string | null>(null);

  async function review(event: FormEvent<HTMLFormElement>, draft: PendingKitDraft) {
    event.preventDefault();
    const reject = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "reject";
    const note = String(new FormData(event.currentTarget).get("note") ?? "").trim();
    setOutcome(null);
    setNoteMissing(reject && !note ? draft.versionId : null);
    if (reject && !note) return;
    setBusy(draft.versionId);
    try {
      await portalRequest(`/api/admin/kit-drafts/${reject ? "reject" : "approve"}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(reject ? { versionId: draft.versionId, note } : { versionId: draft.versionId }),
      });
      setOutcome({ text: reject ? `Rejected “${draft.title}”. Its author can read your note.` : `Approved “${draft.title}”. Peer Advisers now see it.`, failed: false });
    } catch (failure) {
      setOutcome({ text: `Could not review “${draft.title}”. ${failure instanceof Error ? failure.message : "Try again in a moment."}`, failed: true });
    } finally {
      // Reload the queue either way: a failure may mean another Administrator already reviewed this Kit Draft.
      router.refresh();
      setBusy(null);
      // The form may leave the list, so keep keyboard focus on the result.
      result.current?.focus();
    }
  }

  return <>
    <Heading />
    {/* Live regions stay mounted so screen readers announce what changes in them. */}
    <div ref={result} tabIndex={-1}>
      <p role="status">{outcome && !outcome.failed && outcome.text}</p>
      <p role="alert" className={styles.error}>{outcome?.failed && outcome.text}</p>
    </div>
    {drafts === null ? <p role="alert" className={styles.panel}>Could not load the Kit Drafts. Reload to try again.</p>
      : drafts.length === 0 ? <p className={styles.panel}>No Kit Drafts are waiting for review.</p>
      : <div className={styles.stack}>{drafts.map((draft) => {
        const headingId = `draft-${draft.versionId}`;
        return <form key={draft.versionId} aria-labelledby={headingId} className={`${styles.panel} ${styles.stack}`} onSubmit={(event) => review(event, draft)}>
          <span className={styles.badge} data-status="pending">Pending review</span>
          <h2 id={headingId}>{draft.title}</h2>
          <small>{draft.courseCode} · {academicTerm(draft)} · by {draft.authorName ?? "a former Peer Adviser"}</small>
          {draft.stale && <p><strong>Out of date.</strong> This Kit Draft was written against an older approved version. Approving it replaces the newer content.</p>}
          <Materials version={draft} newTab />
          <Link href={`/portal/kits/${encodeURIComponent(draft.kitId)}`}>Open the Teaching Kit</Link>
          <label className={styles.field}>Note for the author (needed to reject)
            <textarea name="note" maxLength={1000} rows={2} />
          </label>
          {noteMissing === draft.versionId && <p role="alert" className={styles.error}>Write a note for the author before rejecting.</p>}
          <div className={styles.flex}>
            <button className={styles.button} value="approve" disabled={busy !== null}>{busy === draft.versionId ? "Saving…" : "Approve"}</button>
            <button className={styles.secondary} value="reject" disabled={busy !== null}>Reject</button>
          </div>
        </form>;
      })}</div>}
  </>;
}

function Heading() {
  return <header className={styles.pageHeading}><div>
    <h1>Kit Draft reviews</h1>
    <p>Approve a Kit Draft to make it the Teaching Kit Peer Advisers see, or reject it with a note for its author. Every review is recorded in the audit log.</p>
  </div></header>;
}

/** Shown while the queue loads; the heading stays put so the page does not jump. */
export function KitDraftReviewsLoading() {
  return <>
    <Heading />
    <p role="status" className={styles.panel}>Loading Kit Drafts…</p>
  </>;
}
