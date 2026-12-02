"use client";

import Link from "next/link";
import type { DirectoryEntry } from "@/lib/portal/directory";
import { PortalData, portalRequest } from "./portal-data";
import styles from "./portal.module.css";

const loadDirectory = (signal: AbortSignal) =>
  portalRequest<{ directory: DirectoryEntry[] }>("/api/portal/directory", { signal });

function DirectoryGroup({ title, entries }: { title: string; entries: DirectoryEntry[] }) {
  if (!entries.length) return null;
  return <section>
    <div className={styles.sectionHeading}><h2>{title}</h2></div>
    <ul className={styles.cards} style={{ listStyle: "none", margin: 0, padding: 0 }}>
      {entries.map((entry) => <li key={entry.userId} className={styles.panel}>
        <div className={styles.flex}>
          {entry.photoUrl && (
            // Published avatars are already resized by the upload route.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={entry.photoUrl} alt="" className="avatar avatarSmall" />
          )}
          <div>
            <h3>{entry.profileUrl ? <Link href={entry.profileUrl}>{entry.name}</Link> : entry.name}</h3>
            {entry.studentAssistant && <small>Student Assistant</small>}
            {entry.officerPosition && <small>{entry.officerPosition}</small>}
          </div>
        </div>
      </li>)}
    </ul>
  </section>;
}

export function Directory() {
  return <>
    <header className={styles.pageHeading}><h1>Directory</h1></header>
    <PortalData label="the Directory" load={loadDirectory}>
      {({ directory }) => directory.length ? <>
        <DirectoryGroup title="Officers" entries={directory.filter((entry) => entry.officerPosition)} />
        <DirectoryGroup title="Peer Advisers" entries={directory.filter((entry) => !entry.officerPosition)} />
      </> : <p role="status">No Peer Advisers are listed yet.</p>}
    </PortalData>
  </>;
}
