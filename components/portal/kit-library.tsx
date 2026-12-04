"use client";

import Link from "next/link";
import { useCallback, useState, type FormEvent } from "react";
import { PortalData, portalRequest } from "./portal-data";
import styles from "./portal.module.css";

type Kit = { id: string; courseCode: string; academicYear: number; term: number };
type Item = { kind: "pdf" | "drive" | "youtube"; label: string; fileId: string | null; url: string | null };
type Draft = { kitId: string; versionId: string; title: string; status: string; reviewNote: string | null };
type Version = { title: string; body: string; items: Item[] };
type KitDetail = { kit: Kit; current: Version | null; myDraft: (Version & { status: string; reviewNote: string | null }) | null };

export function academicTerm({ academicYear, term }: Pick<Kit, "academicYear" | "term">) {
  return `${academicYear}–${academicYear + 1} · Term ${term}`;
}

export function KitLibrary() {
  const [query, setQuery] = useState("");
  const load = useCallback((signal: AbortSignal) =>
    portalRequest<{ kits: (Kit & { title: string })[]; myDrafts: Draft[] }>(`/api/portal/kits?${query}`, { signal }), [query]);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const filters = new URLSearchParams();
    new FormData(event.currentTarget).forEach((value, name) => {
      const filter = String(value).trim();
      if (filter) filters.set(name, filter);
    });
    setQuery(filters.toString());
  }

  return <>
    <header className={styles.pageHeading}><h1>Teaching Kits</h1><Link className={styles.button} href="/portal/kits/new">New Kit Draft</Link></header>
    <form className={styles.filters} onSubmit={search}>
      <label className={styles.field}>Course code<input name="course" placeholder="e.g. MATH146" maxLength={32} /></label>
      <label className={styles.field}>Academic year begins<input name="year" type="number" min={2000} max={2100} placeholder="e.g. 2026" /></label>
      <label className={styles.field}>Academic Term<select name="term">
        <option value="">All terms</option>
        {[1, 2, 3, 4].map((term) => <option key={term} value={term}>Term {term}</option>)}
      </select></label>
      <div className={styles.flex} style={{ alignSelf: "end" }}><button className={styles.button} type="submit">Search Teaching Kits</button></div>
    </form>
    <PortalData label="Teaching Kits" load={load}>
      {({ kits, myDrafts }) => <>{kits.length ? <ul className={styles.kitsGrid} style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {kits.map((kit) => <li key={kit.id}><Link className={styles.kitTile} href={`/portal/kits/${encodeURIComponent(kit.id)}`}>
          <div><h2>{kit.title}</h2><small>{kit.courseCode}</small></div>
          <small>{academicTerm(kit)}</small>
        </Link></li>)}
      </ul> : <p role="status">No approved Teaching Kits match your search.</p>}
        <section className={styles.panel} aria-label="Your Kit Drafts">
          <h2>Your Kit Drafts</h2>
          {myDrafts.length ? <ul>{myDrafts.map((draft) => <li key={draft.versionId}>
            <Link href={`/portal/kits/${encodeURIComponent(draft.kitId)}`}>{draft.title}</Link>
            {" · "}{draft.status === "pending" ? "Pending review" : "Rejected"}
            <p><Link href={`/portal/kits/${encodeURIComponent(draft.kitId)}/edit`}>{draft.status === "pending" ? "Edit Kit Draft" : "Revise Kit Draft"}</Link></p>
          </li>)}</ul> : <p>You have no Kit Drafts.</p>}
        </section>
      </>}
    </PortalData>
  </>;
}

/** A version's body and material links; `newTab` keeps the current page, such as a half-written review note. */
export function Materials({ version, newTab = false }: { version: Version; newTab?: boolean }) {
  return <>
    {version.body && <p className={styles.materialBody}>{version.body}</p>}
    {version.items.length > 0 && <ul>
      {version.items.map((item, index) => {
        const href = item.kind === "pdf" && item.fileId ? `/api/portal/kit-files/${encodeURIComponent(item.fileId)}` : item.url;
        const kind = { pdf: "PDF", drive: "Google Drive", youtube: "YouTube" }[item.kind];
        return href && <li key={index}><a href={href} {...newTab && { target: "_blank", rel: "noreferrer" }}>{item.label} ({kind})</a></li>;
      })}
    </ul>}
  </>;
}

export function KitContents({ detail }: { detail: KitDetail }) {
  const { kit, current, myDraft } = detail;
  return <>
    <header className={styles.pageHeading}><div>
      <h1>{current?.title || "Teaching Kit"}</h1>
      <p>{kit.courseCode} · {academicTerm(kit)}</p>
    </div></header>
    <section className={styles.panel} aria-label="Approved version">
      {current ? <Materials version={current} /> : <p>No approved version yet.</p>}
    </section>
    {current && !myDraft && <Link className={styles.button} href={`/portal/kits/${encodeURIComponent(kit.id)}/edit`}>Write a Kit Draft</Link>}
    {myDraft && <section className={styles.panel} aria-label="Your Kit Draft">
      <h2>Your Kit Draft</h2>
      <h3>{myDraft.title}</h3>
      <p>{myDraft.status === "pending" ? "Pending review" : "Rejected"}</p>
      {myDraft.reviewNote && <p>{myDraft.reviewNote}</p>}
      <Materials version={myDraft} />
      <Link className={styles.button} href={`/portal/kits/${encodeURIComponent(kit.id)}/edit`}>{myDraft.status === "pending" ? "Edit Kit Draft" : "Revise Kit Draft"}</Link>
    </section>}
  </>;
}
