"use client";

import { useId, useState, type FormEvent } from "react";
import { teamsNotice, type NotifiableRequest } from "@/lib/portal/teams-chat-link";
import { statuses } from "./model";
import { AvailabilityGrid } from "./people";
import { StaleNotice, useSchedulerPost } from "./scheduler-action";
import styles from "./scheduler.module.css";

type Slot = { weekday: number; onDate: string; hour: number };
type EditableRequest = NotifiableRequest & { id: string; status: keyof typeof statuses; slots: Slot[] };

/** One form that posts to an Advising Request endpoint and says whether it saved. */
function RequestForm({ title, endpoint, button, busyLabel, read, children }: {
  title: string; endpoint: string; button: string; busyLabel: string;
  /** Turns the form into the request body, or a message saying what to fix. */
  read: (data: FormData) => object | string;
  children: React.ReactNode;
}) {
  const request = useSchedulerPost(`/api/portal/advising-requests/${endpoint}`);
  const [saved, setSaved] = useState(false);
  const headingId = useId();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaved(false);
    const form = event.currentTarget;
    const body = read(new FormData(form));
    if (typeof body === "string") return request.setError(body);
    if (await request.send(body)) {
      setSaved(true);
      if (endpoint === "notes") form.reset();
    }
  }

  if (request.stale) return <StaleNotice error={request.error} reload={request.reload} refreshing={request.refreshing} />;
  return <form className={styles.editor} onSubmit={submit} aria-labelledby={headingId}>
    <h3 id={headingId}>{title}</h3>
    {children}
    <div className={styles.action}>
      <button type="submit" className="buttonSecondary" disabled={request.busy} aria-busy={request.busy || undefined}>{request.busy ? busyLabel : button}</button>
      <p className={styles.actionError} role="alert">{request.error}</p>
      <p className={styles.note} role="status">{saved && !request.busy ? "Saved." : ""}</p>
    </div>
  </form>;
}

/** Opens a Teams chat with the Advisee, or says why it can't yet. Only the claimant sees it (§14.7). */
function NotifyOnTeams({ request, viewerId }: { request: EditableRequest; viewerId: string }) {
  const reasonId = useId();
  const notice = teamsNotice(request, viewerId);
  if (!notice) return null;
  if ("reason" in notice) {
    return <div className={styles.action}>
      <button type="button" className={`button ${styles.unavailable}`} disabled aria-describedby={reasonId}>Notify on Teams</button>
      <p id={reasonId} className={styles.note}>{notice.reason}</p>
    </div>;
  }
  return <div className={styles.action}>
    <a className="button" href={notice.href} target="_blank" rel="noopener noreferrer">
      Notify on Teams<span className={styles.srOnly}> (opens Microsoft Teams)</span>
    </a>
  </div>;
}

/**
 * The claimant's (or an Administrator's) controls on an opened request: status and schedule, the Advisee's
 * weekly hours, a note, and the Teams link. Setting hours clears "times unclear" on the server (§14.5).
 */
// The fields hold what was last saved, so a save keeps them and its "Saved." note. The Scheduler keys
// this editor by request, so opening another request starts fresh.
export function RequestEditor({ request, viewerId }: { request: EditableRequest; viewerId: string }) {
  // Dated slots have no place on the weekly grid, so saving the grid keeps them as they are.
  const datedSlots = request.slots.filter((slot) => slot.onDate).map(({ onDate, hour }) => ({ onDate, hour }));
  const weeklySlots = request.slots.filter((slot) => !slot.onDate).map((slot) => `${slot.weekday - 1}-${slot.hour}`);

  return <div className={styles.editors}>
    <NotifyOnTeams request={request} viewerId={viewerId} />
    <RequestForm title="Status and schedule" endpoint="update" button="Save status and schedule" busyLabel="Saving…" read={(data) => {
      const on = String(data.get("on") ?? "");
      const start = String(data.get("start") ?? "");
      if (start && !on) return "Set a date with the start time.";
      return { requestId: request.id, status: data.get("status"), schedule: on ? { on, start: start || null } : null };
    }}>
      <div className={styles.fields}>
        <label>Status
          <select name="status" defaultValue={request.status}>
            {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label>Date<input type="date" name="on" defaultValue={request.scheduledOn ?? ""} /></label>
        <label>Start<input type="time" name="start" step={60} defaultValue={request.scheduledStart ?? ""} /></label>
      </div>
    </RequestForm>
    <RequestForm title="Hours the Advisee can meet" endpoint="update" button="Save hours" busyLabel="Saving…" read={(data) => {
      const weekly = data.getAll("slot").map((slot) => {
        const [day, hour] = String(slot).split("-").map(Number);
        return { weekday: day + 1, hour };
      });
      const slots = [...weekly, ...datedSlots];
      return slots.length ? { requestId: request.id, slots } : "Pick at least one hour.";
    }}>
      <AvailabilityGrid slots={weeklySlots} />
    </RequestForm>
    <RequestForm title="Add a note" endpoint="notes" button="Add note" busyLabel="Adding…" read={(data) => {
      const body = String(data.get("body") ?? "").trim();
      return body ? { requestId: request.id, body } : "Write a note first.";
    }}>
      <label className={styles.noteField}>Note
        <textarea name="body" rows={3} maxLength={2000} />
      </label>
    </RequestForm>
  </div>;
}
