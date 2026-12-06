"use client";

import Link from "next/link";
import { useState } from "react";
import type { DirectoryEntry } from "@/lib/portal/directory";
import { PortalData, portalRequest } from "./portal-data";
import { Icon, QuickPreview } from "./quick-preview";
import styles from "./adviser-desk.module.css";

const loadDirectory = (signal: AbortSignal) =>
  portalRequest<{ directory: DirectoryEntry[] }>("/api/portal/directory", { signal });

function DirectoryAvatar({ entry, large }: { entry: DirectoryEntry; large?: boolean }) {
  const initials = entry.name.trim().split(/\s+/).slice(0, 2).map((name) => name[0]).join("");
  return <span aria-hidden="true" className={styles.avatar} data-large={large || undefined}
    style={entry.photoUrl ? { backgroundImage: `url("${entry.photoUrl}")` } : undefined}>
    {!entry.photoUrl && initials}
  </span>;
}

function DirectoryPeople({ entries }: { entries: DirectoryEntry[] }) {
  const [selected, setSelected] = useState<DirectoryEntry>();
  const officers = entries.filter(({ officerPosition }) => officerPosition);
  const advisers = entries.filter(({ officerPosition }) => !officerPosition);

  if (!entries.length) return <p className={styles.empty} role="status">No approved Peer Advisers are listed yet.</p>;

  return <>
    <ul className={styles.people}>
      {[...officers, ...advisers].map((entry) => <li key={entry.userId}>
        <button type="button" aria-haspopup="dialog" onClick={() => setSelected(entry)}>
          <DirectoryAvatar entry={entry} />
          <span>
            <strong>{entry.name}</strong>
            <small>{entry.officerPosition || "Peer Adviser"}{entry.studentAssistant && " · Student Assistant"}</small>
          </span>
          <Icon name="arrow" />
        </button>
      </li>)}
    </ul>
    {selected && <QuickPreview title="Profile preview" close={() => setSelected(undefined)}>
      <div className={styles.profileHeader}>
        <DirectoryAvatar entry={selected} large />
        <div>
          <h3>{selected.name}</h3>
          <p>{selected.officerPosition || "Peer Adviser"}{selected.studentAssistant && " · Student Assistant"}</p>
        </div>
      </div>
      {selected.profileUrl
        ? <Link className={styles.textLink} href={selected.profileUrl}>Open Published Profile <Icon name="expand" /></Link>
        : <p className={styles.metadata}>No Published Profile is available.</p>}
    </QuickPreview>}
  </>;
}

export function Directory() {
  return <>
    <header className={styles.heading}><h1>Directory</h1><p>Find Peer Advisers and Officers.</p></header>
    <PortalData label="the Directory" load={loadDirectory}>
      {({ directory }) => <DirectoryPeople entries={directory} />}
    </PortalData>
  </>;
}
