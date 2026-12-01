"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import styles from "./scheduler.module.css";

/**
 * Posts to one Scheduler endpoint, then reloads the page's data, and answers whether it worked. A refusal
 * because someone else changed the request (403, 404, 409) turns `stale` on: reloading at once could remove
 * the message with the control, so the person reloads when they've read it. The reload clears the message
 * in the same transition, so the control comes back with the fresh data if the request still offers it.
 */
export function useSchedulerPost(path: string) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [sending, setSending] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const reload = () => startRefresh(() => {
    setError(null);
    setStale(false);
    router.refresh();
  });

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
  return { send, reload, error, setError, stale, refreshing, busy: sending || refreshing };
}

/** The message and Reload button shown in place of a control once the request changed under it. */
export function StaleNotice({ error, reload, refreshing }: { error: string | null; reload: () => void; refreshing: boolean }) {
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
  const { send, reload, error, stale, refreshing, busy } = useSchedulerPost("/api/admin/advising-requests/assign");
  const hintId = useId();
  const verb = claimantName ? "Reassign" : "Assign";
  const option = ({ userId, name }: Assignee) => <option key={userId} value={userId}>{name ?? "Peer Adviser without a name"}</option>;
  const near = assignees.filter((a) => a.sameCampus);
  const others = assignees.filter((a) => !a.sameCampus);
  return <div>
    <h3>{verb}</h3>
    {stale ? <StaleNotice error={error} reload={reload} refreshing={refreshing} />
      : !assignees.length ? <p className={styles.note}>There&apos;s no other Peer Adviser to assign this request to.</p>
      : <form className={styles.action} onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        if (await send({ requestId, userId: new FormData(form).get("userId") })) form.reset();
      }}>
        <label className={styles.assign}>
          {verb} to
          <select name="userId" required defaultValue="" disabled={busy} aria-describedby={claimantName ? hintId : undefined}>
            <option value="" disabled>Choose a Peer Adviser</option>
            {near.length ? <>
              <optgroup label="On this request's campus">{near.map(option)}</optgroup>
              {others.length > 0 && <optgroup label="Other campuses">{others.map(option)}</optgroup>}
            </> : others.map(option)}
          </select>
        </label>
        {claimantName && <p id={hintId} className={styles.note}>{claimantName} will no longer have this request.</p>}
        <button type="submit" className="buttonSecondary" disabled={busy} aria-busy={busy || undefined}>{busy ? `${verb}ing…` : verb}</button>
        <p className={styles.actionError} role="alert">{error}</p>
      </form>}
  </div>;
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
