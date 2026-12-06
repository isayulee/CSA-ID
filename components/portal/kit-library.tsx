"use client";

import Link from "next/link";
import { useCallback, useState, type FormEvent } from "react";
import { PortalData, portalRequest } from "./portal-data";
import { Icon, QuickPreview } from "./quick-preview";
import styles from "./adviser-desk.module.css";
import materialStyles from "./portal.module.css";

type Kit = { id: string; courseCode: string; academicYear: number; term: number };
type Item = { kind: "pdf" | "drive" | "youtube"; label: string; fileId: string | null; url: string | null };
type Draft = { kitId: string; versionId: string; title: string; status: string; reviewNote: string | null };
type Version = { title: string; body: string; items: Item[] };
type ApprovedKit = Kit & { title: string };
type KitDetail = { kit: Kit; current: Version | null; myDraft: (Version & { status: string; reviewNote: string | null }) | null };

export function academicTerm({ academicYear, term }: Pick<Kit, "academicYear" | "term">) {
  return `${academicYear}–${academicYear + 1} · Term ${term}`;
}

function KitPreview({ kit, close }: { kit: ApprovedKit; close: () => void }) {
  const href = `/portal/kits/${encodeURIComponent(kit.id)}`;
  const load = useCallback((signal: AbortSignal) =>
    portalRequest<KitDetail>(`/api${href}`, { signal }), [href]);

  return <QuickPreview title={kit.title} close={close}
    action={<Link className={styles.iconButton} href={href} onClick={close} aria-label="Open full Teaching Kit"><Icon name="expand" /></Link>}>
    <p className={styles.metadata}>{kit.courseCode} · {academicTerm(kit)}</p>
    <PortalData label="the Teaching Kit preview" load={load}>
      {({ current }) => current
        ? <ApprovedMaterials version={current} />
        : <p role="status">This Teaching Kit has no approved version.</p>}
    </PortalData>
    <Link className={styles.textLink} href={href} onClick={close}>Open full Teaching Kit <Icon name="expand" /></Link>
  </QuickPreview>;
}

export function KitLibrary() {
  const [query, setQuery] = useState("");
  const [selectedKit, setSelectedKit] = useState<ApprovedKit>();
  const [showDrafts, setShowDrafts] = useState(false);
  const load = useCallback((signal: AbortSignal) =>
    portalRequest<{ kits: ApprovedKit[]; myDrafts: Draft[] }>(`/api/portal/kits?${query}`, { signal }), [query]);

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
    <header className={styles.libraryHeading}>
      <div className={styles.heading}><h1>Teaching Kits</h1><p>Browse approved materials by Course and Academic Term.</p></div>
      <Link className={styles.primary} href="/portal/kits/new">New Kit Draft</Link>
    </header>
    <div className={styles.sheetControls}>
      <div className={styles.tabs} role="group" aria-label="Teaching Kit views">
        <button type="button" aria-pressed={!showDrafts} onClick={() => setShowDrafts(false)}>Approved Teaching Kits</button>
        <button type="button" aria-pressed={showDrafts} onClick={() => setShowDrafts(true)}>My Kit Drafts</button>
      </div>
    </div>
    <form className={`${styles.filters} ${styles.libraryFilters} ${styles.liveKitFilters}`} onSubmit={search} hidden={showDrafts}>
      <label>Course code<input name="course" type="search" placeholder="e.g. MATH146" maxLength={32} /></label>
      <label>Academic year begins<input name="year" type="number" min={2000} max={2100} placeholder="e.g. 2026" /></label>
      <label>Academic Term<select name="term">
        <option value="">All terms</option>
        {[1, 2, 3, 4].map((term) => <option key={term} value={term}>Term {term}</option>)}
      </select></label>
      <div><button className={styles.primary} type="submit">Search Teaching Kits</button></div>
    </form>
    <PortalData label="Teaching Kits" load={load}>
      {({ kits, myDrafts }) => showDrafts ? (
        myDrafts.length ? <div className={styles.settings}>{myDrafts.map((draft) => <article className={styles.panel} key={draft.versionId}>
          <h2><Link className={styles.textLink} href={`/portal/kits/${encodeURIComponent(draft.kitId)}`}>{draft.title}</Link></h2>
          <p>{draft.status === "pending" ? "Pending review" : "Rejected"}</p>
          <Link className={styles.textLink} href={`/portal/kits/${encodeURIComponent(draft.kitId)}/edit`}>
            {draft.status === "pending" ? "Edit Kit Draft" : "Revise Kit Draft"}
          </Link>
        </article>)}</div> : <p className={styles.empty} role="status">You have no Kit Drafts.</p>
      ) : kits.length ? <ul className={styles.kitList}>
        {kits.map((kit) => <li key={kit.id}><button type="button" aria-haspopup="dialog" onClick={() => setSelectedKit(kit)}>
          <span className={styles.kitIcon}><Icon name="book" /></span>
          <span className={styles.kitTitle}><strong>{kit.title}</strong><small>{kit.courseCode} · {academicTerm(kit)}</small></span>
          <Icon name="arrow" />
        </button></li>)}
      </ul> : <p className={styles.empty} role="status">No approved Teaching Kits match your search.</p>}
    </PortalData>
    {selectedKit && <KitPreview kit={selectedKit} close={() => setSelectedKit(undefined)} />}
  </>;
}

/** A version's body and material links; `newTab` keeps the current page, such as a half-written review note. */
export function Materials({ version, newTab = false }: { version: Version; newTab?: boolean }) {
  return <>
    {version.body && <p className={materialStyles.materialBody}>{version.body}</p>}
    {version.items.length > 0 && <ul>
      {version.items.map((item, index) => {
        const href = item.kind === "pdf" && item.fileId ? `/api/portal/kit-files/${encodeURIComponent(item.fileId)}` : item.url;
        const kind = { pdf: "PDF", drive: "Google Drive", youtube: "YouTube" }[item.kind];
        return href && <li key={index}><a href={href} {...newTab && { target: "_blank", rel: "noreferrer" }}>{item.label} ({kind})</a></li>;
      })}
    </ul>}
  </>;
}

function ApprovedMaterials({ version }: { version: Version }) {
  return <div className={styles.kitContents}>
    <details className={styles.resource} open>
      <summary><Icon name="file" /> Teaching notes</summary>
      <p className={materialStyles.materialBody}>{version.body || "No teaching notes in this kit."}</p>
    </details>
    {version.items.length > 0 && <div className={styles.resource}>
      <h3>Attachments and links</h3>
      <Materials version={{ ...version, body: "" }} />
    </div>}
  </div>;
}

export function KitContents({ detail }: { detail: KitDetail }) {
  const { kit, current, myDraft } = detail;
  return <>
    <header className={styles.heading}><div>
      <h1>{current?.title || "Teaching Kit"}</h1>
      <p>{kit.courseCode} · {academicTerm(kit)}</p>
    </div></header>
    <section className={styles.panel} aria-label="Approved version">
      {current ? <><h2>Resources</h2><ApprovedMaterials version={current} /></> : <p role="status">No approved version yet.</p>}
    </section>
    {current && !myDraft && <Link className={styles.primary} href={`/portal/kits/${encodeURIComponent(kit.id)}/edit`}>Write a Kit Draft</Link>}
    {myDraft && <section className={styles.panel} aria-label="Your Kit Draft">
      <h2>Your Kit Draft</h2>
      <h3>{myDraft.title}</h3>
      <p>{myDraft.status === "pending" ? "Pending review" : "Rejected"}</p>
      {myDraft.reviewNote && <p>{myDraft.reviewNote}</p>}
      <Materials version={myDraft} />
      <Link className={styles.primary} href={`/portal/kits/${encodeURIComponent(kit.id)}/edit`}>{myDraft.status === "pending" ? "Edit Kit Draft" : "Revise Kit Draft"}</Link>
    </section>}
  </>;
}
