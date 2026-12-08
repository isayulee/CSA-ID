"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import type { Assignee, AssigneeGroup } from "@/lib/portal/scheduler";
import deskStyles from "./adviser-desk.module.css";
import styles from "./scheduler.module.css";

// A refusal because someone else changed the request (403, 404, 409) turns `stale` on: reloading at once
// could remove the message with the control, so the viewer reloads after reading it.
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

export function StaleNotice({ error, reload, refreshing }: { error: string | null; reload: () => void; refreshing: boolean }) {
  return (
    <div className={styles.action}>
      <p className={styles.actionError} role="alert">{error}</p>
      <button type="button" className={styles.secondaryButton} onClick={reload} disabled={refreshing}>
        {refreshing ? "Reloading…" : "Reload this request"}
      </button>
    </div>
  );
}

export function SchedulerAction({ action, requestId }: { action: "claim" | "give-back"; requestId: string }) {
  const { send, reload, error, stale, refreshing, busy } = useSchedulerPost(`/api/portal/advising-requests/${action}`);
  if (stale) return <StaleNotice error={error} reload={reload} refreshing={refreshing} />;
  return (
    <div className={styles.action}>
      <button
        type="button"
        className={action === "claim" ? deskStyles.primary : styles.secondaryButton}
        onClick={() => send({ requestId })}
        disabled={busy}
        aria-busy={busy || undefined}
      >
        {busy ? (action === "claim" ? "Claiming…" : "Giving back…") : action === "claim" ? "Claim this request" : "Give this request back"}
      </button>
      <p className={styles.actionError} role="alert">{error}</p>
    </div>
  );
}

const ASSIGNEE_GROUPS: readonly { group: AssigneeGroup; label: string }[] = [
  { group: "suggested", label: "Suggested Peer Advisers" },
  { group: "campus", label: "On this request's campus" },
  { group: "other", label: "Other campuses" },
];

export function AssignAction({ requestId, assignees, claimantName }: { requestId: string; assignees: Assignee[]; claimantName: string | null }) {
  const { send, reload, error, stale, refreshing, busy } = useSchedulerPost("/api/admin/advising-requests/assign");
  const hintId = useId();
  const verb = claimantName ? "Reassign" : "Assign";
  const option = ({ userId, name }: Assignee) => <option key={userId} value={userId}>{name ?? "Peer Adviser without a name"}</option>;
  const groups = ASSIGNEE_GROUPS
    .map(({ group, label }) => ({ group, label, items: assignees.filter((a) => a.group === group) }))
    .filter(({ items }) => items.length > 0);
  const useOptgroups = groups.some(({ group }) => group !== "other");
  return (
    <div>
      <h3>{verb}</h3>
      {stale ? (
        <StaleNotice error={error} reload={reload} refreshing={refreshing} />
      ) : !assignees.length ? (
        <p className={styles.note}>There&apos;s no other Peer Adviser to assign this request to.</p>
      ) : (
        <form className={styles.action} onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          if (await send({ requestId, userId: new FormData(form).get("userId") })) form.reset();
        }}>
          <label className={styles.assign}>
            {verb} to
            <select name="userId" required defaultValue="" disabled={busy} aria-describedby={claimantName ? hintId : undefined}>
              <option value="" disabled>Choose a Peer Adviser</option>
              {useOptgroups
                ? groups.map(({ group, label, items }) => <optgroup key={group} label={label}>{items.map(option)}</optgroup>)
                : assignees.map(option)}
            </select>
          </label>
          {claimantName && <p id={hintId} className={styles.note}>{claimantName} will no longer have this request.</p>}
          <button type="submit" className={deskStyles.primary} disabled={busy} aria-busy={busy || undefined}>
            {busy ? `${verb}ing…` : verb}
          </button>
          <p className={styles.actionError} role="alert">{error}</p>
        </form>
      )}
    </div>
  );
}

// Moves focus to the opened request heading when it appears or changes hands, since claiming or giving back
// removes the button that held focus.
export function OpenedRequestHeading({ id, claimantId, children }: { id: string; claimantId: string | null; children: React.ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), [claimantId]);
  return <h2 id={id} ref={heading} tabIndex={-1}>{children}</h2>;
}
