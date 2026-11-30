"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import styles from "./scheduler.module.css";

/** Claims or gives back one Advising Request through its Portal endpoint, then reloads the page's data. */
export function SchedulerAction({ action, requestId }: { action: "claim" | "give-back"; requestId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [sending, setSending] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const busy = sending || refreshing;
  const reload = () => startRefresh(() => router.refresh());

  async function send() {
    setError(null);
    setStale(false);
    setSending(true);
    try {
      const response = await fetch(`/api/portal/advising-requests/${action}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ requestId }),
      });
      if (response.ok) return reload();
      const body = await response.json().catch(() => ({})) as { error?: string };
      setError(body.error ?? "That didn't work. Try again.");
      // Someone else changed the request. Reloading now would remove this message with the button,
      // so the Peer Adviser reloads when they've read it.
      setStale(response.status === 409 || response.status === 403 || response.status === 404);
    } catch {
      setError("You're offline or the Portal didn't answer. Try again.");
    } finally {
      setSending(false);
    }
  }

  if (stale) {
    return <div className={styles.action}>
      <p className={styles.actionError} role="alert">{error}</p>
      <button type="button" className="buttonSecondary" onClick={reload} disabled={refreshing}>{refreshing ? "Reloading…" : "Reload this request"}</button>
    </div>;
  }
  return <div className={styles.action}>
    <button type="button" className={action === "claim" ? "button" : "buttonSecondary"} onClick={send} disabled={busy} aria-busy={busy || undefined}>
      {busy ? (action === "claim" ? "Claiming…" : "Giving back…") : action === "claim" ? "Claim this request" : "Give this request back"}
    </button>
    <p className={styles.actionError} role="alert">{error}</p>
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
