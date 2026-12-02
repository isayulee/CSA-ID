"use client";

import { useState, type FormEvent } from "react";
import { courseCategories, type CourseCategory } from "@/lib/course-categories";
import { AvailabilityGrid } from "./people";
import { PortalData, portalRequest } from "./portal-data";
import styles from "./portal.module.css";

type Campus = { id: string; name: string };
type Availability = { weekday: number; hour: number };
type Preferences = { studentAssistant: boolean; campusId: string; courseCategories: CourseCategory[]; availability: Availability[] };

async function loadSettings(signal: AbortSignal) {
  const [settings, campuses] = await Promise.all([
    portalRequest<{ peerAdviser: Preferences | null }>("/api/portal/me", { signal }),
    portalRequest<{ campuses: Campus[] }>("/api/portal/campuses", { signal }),
  ]);
  return { ...settings, ...campuses };
}

function save<T>(url: string, body: object) {
  return portalRequest<T>(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function SettingsForm({ title, button, onSave, children }: {
  title: string;
  button: string;
  onSave: (data: FormData) => Promise<void>;
  children: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setFailed(false);
    setMessage("Saving…");
    try {
      await onSave(data);
      setMessage(`${title} saved.`);
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Could not save. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return <form className={styles.panel} onSubmit={submit}>
    <fieldset className={styles.fieldset} style={{ minWidth: 0 }} disabled={busy}>
      <legend><h2>{title}</h2></legend>
      <div className={styles.stack}>
        {children}
        <div><button className={styles.button} type="submit">{button}</button></div>
      </div>
    </fieldset>
    <p role="status" className={failed ? styles.error : undefined}>{message}</p>
  </form>;
}

function SettingsPanels({ peerAdviser, campuses }: { peerAdviser: Preferences; campuses: Campus[] }) {
  return <div className={styles.stack}>
    <SettingsForm title="Campus" button="Save Campus" onSave={async (data) => {
      await save("/api/portal/me/campus", { campusId: data.get("campus") });
    }}>
      <label className={styles.field}>Your Campus
        <select name="campus" defaultValue={peerAdviser.campusId} required>
          <option value="" disabled>Choose a Campus</option>
          {campuses.map((campus) => <option key={campus.id} value={campus.id}>{campus.name}</option>)}
        </select>
      </label>
    </SettingsForm>
    <SettingsForm title="Courses taught" button="Save Courses" onSave={async (data) => {
      await save("/api/portal/me/course-categories", { courseCategories: data.getAll("category") });
    }}>
      <div className={styles.courseChoices}>
        {courseCategories.map((category) => <label key={category} className={styles.courseChoice}>
          <input type="checkbox" name="category" value={category} defaultChecked={peerAdviser.courseCategories.includes(category)} />
          <span>{category}</span>
        </label>)}
      </div>
    </SettingsForm>
    <SettingsForm title="Weekly Availability" button="Save Availability" onSave={async (data) => {
      const slots = data.getAll("slot").map((slot) => {
        const [day, hour] = String(slot).split("-").map(Number);
        return { weekday: day + 1, hour };
      });
      await save("/api/portal/me/availability", { slots });
    }}>
      <AvailabilityGrid slots={peerAdviser.availability.map(({ weekday, hour }) => `${weekday - 1}-${hour}`)} />
    </SettingsForm>
  </div>;
}

export function Settings() {
  return <>
    <header className={styles.pageHeading}><h1>Settings</h1></header>
    <PortalData label="Settings" load={loadSettings}>
      {({ peerAdviser, ...choices }) => peerAdviser
        ? <>{peerAdviser.studentAssistant && <p className={styles.badge}>Student Assistant</p>}<SettingsPanels peerAdviser={peerAdviser} {...choices} /></>
        : <p role="status">Peer Adviser approval is required to save Campus, Courses and Availability.</p>}
    </PortalData>
  </>;
}
