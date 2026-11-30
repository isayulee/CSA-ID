"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import styles from "./scheduler.module.css";

/**
 * Posts to one Scheduler endpoint, then reloads the page's data, and answers whether it worked. A refusal
 * because someone else changed the request (403, 404, 409) turns `stale` on: for a claim, reloading at once
 * would remove the message with the button, so the person reloads when they've read it.
 */
function useSchedulerPost(path: string) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [sending, setSending] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const reload = () => startRefresh(() => router.refresh());

  async function send(body: unknown) {
    setError(null);
    setStale(false);
    setSending(true);
    try {
      const response = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      if (response.ok) {
        reload();
        return true;
      }
      const answer = await response.json().catch(() => ({})) as { error?: string };
      setError(answer.error ?? "That didn't work. Try again.");
      setStale(response.status === 409 || response.status === 403 || response.status === 404);
    } catch {
      setError("You're offline or the Portal didn't answer. Try again.");
    } finally {
      setSending(false);
    }
    return false;
  }
  return { send, reload, error, stale, refreshing, busy: sending || refreshing };
}

function StaleNotice({ error, reload, refreshing }: { error: string | null; reload: () => void; refreshing: boolean }) {
  return <div className={styles.action}>
    <p className={styles.actionError} role="alert">{error}</p>
    <button type="button" className="buttonSecondary" onClick={reload} disabled={refreshing}>{refreshing ? "Reloading…" : "Reload this request"}</button>
  </div>;
}

/** Claims or gives back one Advising Request through its Portal endpoint, then reloads the page's data. */
export function SchedulerAction({ action, requestId }: { action: "claim" | "give-back"; requestId: string }) {
  const { send, reload, error, stale, refreshing, busy } = useSchedulerPost(`/api/portal/advising-requests/${action}`);
  if (stale) return <StaleNotice error={error} reload={reload} refreshing={refreshing} />;
  return <div className={styles.action}>
    <button type="button" className={action === "claim" ? "button" : "buttonSecondary"} onClick={() => send({ requestId })} disabled={busy} aria-busy={busy || undefined}>
      {busy ? (action === "claim" ? "Claiming…" : "Giving back…") : action === "claim" ? "Claim this request" : "Give this request back"}
    </button>
    <p className={styles.actionError} role="alert">{error}</p>
  </div>;
}

type Assignee = { userId: string; name: string | null; sameCampus: boolean };

/**
 * An Administrator's picker that assigns the opened request to a Peer Adviser (#193), or reassigns it
 * from its current claimant. Peer Advisers on the request's Campus come first.
 */
export function AssignAction({ requestId, assignees, claimantName }: { requestId: string; assignees: Assignee[]; claimantName: string | null }) {
  const { send, reload, error, stale, busy } = useSchedulerPost("/api/admin/advising-requests/assign");
  // The picker stays on the page whoever holds the request, so a refusal reloads the data at once and keeps
  // its message beside the refreshed list instead of waiting behind a Reload button.
  useEffect(() => {
    if (stale) reload();
  }, [stale]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!assignees.length) return <p className={styles.note}>There&apos;s no other Peer Adviser to assign this request to.</p>;

  const verb = claimantName ? "Reassign" : "Assign";
  const option = ({ userId, name }: Assignee) => <option key={userId} value={userId}>{name ?? "Peer Adviser without a name"}</option>;
  const near = assignees.filter((a) => a.sameCampus);
  const others = assignees.filter((a) => !a.sameCampus);
  return <form className={styles.action} onSubmit={async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (await send({ requestId, userId: new FormData(form).get("userId") })) form.reset();
  }}>
    <label className={styles.assign}>
      {verb} to
      <select name="userId" required defaultValue="" disabled={busy} aria-describedby={claimantName ? "assign-hint" : undefined}>
        <option value="" disabled>Choose a Peer Adviser</option>
        {near.length ? <>
          <optgroup label="On this request's campus">{near.map(option)}</optgroup>
          {others.length > 0 && <optgroup label="Other campuses">{others.map(option)}</optgroup>}
        </> : others.map(option)}
      </select>
    </label>
    {claimantName && <p id="assign-hint" className={styles.note}>{claimantName} will no longer have this request.</p>}
    <button type="submit" className="buttonSecondary" disabled={busy} aria-busy={busy || undefined}>{busy ? `${verb}ing…` : verb}</button>
    <p className={styles.actionError} role="alert">{error}</p>
  </form>;
}

/**
 * The opened request's heading. It takes focus when it appears and again when the request changes hands
 * (`claimantId`), since claiming or giving back removes the button that had focus. Keyboard and
 * screen-reader users stay on the request they opened.
 */
export function OpenedRequestHeading({ id, claimantId, children }: { id: string; claimantId: string | null; children: React.ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), [claimantId]);
  return <h2 id={id} ref={heading} tabIndex={-1}>{children}</h2>;
}
