"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import styles from "./scheduler.module.css";

/**
 * Posts to one Advising Request endpoint, then reloads the page's data. `stale` means someone else changed
 * the request (409), it left the viewer's hands (403) or it is gone (404): reloading at once would remove the
 * message with the control, so the Peer Adviser reloads when they've read it.
 */
export function useRequestPost(endpoint: string) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [sending, setSending] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const reload = () => startRefresh(() => router.refresh());

  async function post(body: object) {
    setError(null);
    setStale(false);
    setSending(true);
    try {
      const response = await fetch(`/api/portal/advising-requests/${endpoint}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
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

  return { post, error, setError, stale, reload, refreshing, busy: sending || refreshing };
}

/** The message and Reload button shown in place of a control once the request changed under it. */
export function StaleRequest({ error, reload, refreshing }: Pick<ReturnType<typeof useRequestPost>, "error" | "reload" | "refreshing">) {
  return <div className={styles.action}>
    <p className={styles.actionError} role="alert">{error}</p>
    <button type="button" className="buttonSecondary" onClick={reload} disabled={refreshing}>{refreshing ? "Reloading…" : "Reload this request"}</button>
  </div>;
}

/** Claims or gives back one Advising Request through its Portal endpoint, then reloads the page's data. */
export function SchedulerAction({ action, requestId }: { action: "claim" | "give-back"; requestId: string }) {
  const request = useRequestPost(action);
  if (request.stale) return <StaleRequest {...request} />;
  return <div className={styles.action}>
    <button type="button" className={action === "claim" ? "button" : "buttonSecondary"} onClick={() => request.post({ requestId })} disabled={request.busy} aria-busy={request.busy || undefined}>
      {request.busy ? (action === "claim" ? "Claiming…" : "Giving back…") : action === "claim" ? "Claim this request" : "Give this request back"}
    </button>
    <p className={styles.actionError} role="alert">{request.error}</p>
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
