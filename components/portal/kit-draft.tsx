"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { portalRequest } from "./portal-data";
import styles from "./portal.module.css";

type Course = { code: string; title: string };
type Item = { kind: "pdf" | "drive" | "youtube"; label: string; url: string | null; fileId: string | null };
export type KitDraftSeed = {
  courseCode: string; academicYear: number; term: number;
  title: string; body: string; items: Item[];
  reviewNote: string | null; baseVersionId: string | null; pendingVersionId?: string;
};

export function KitDraftForm({ courses, initial }: { courses: Course[]; initial?: KitDraftSeed }) {
  const router = useRouter();
  const inFlight = useRef(false);
  const [items, setItems] = useState(initial?.items ?? []);
  const [pending, setPending] = useState<"upload" | "save" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function run(action: "upload" | "save", work: () => Promise<void>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(action);
    setError("");
    setNotice("");
    try { await work(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Try again in a moment."); }
    finally { inFlight.current = false; setPending(null); }
  }

  function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = new FormData(form).get("pdf");
    if (!(file instanceof File) || !file.size) return;
    void run("upload", async () => {
      const { fileId } = await portalRequest<{ fileId: string }>("/api/portal/kit-files", { method: "POST", body: file });
      setItems((current) => [...current, { kind: "pdf", label: file.name.slice(0, 128), fileId, url: null }]);
      setNotice(`${file.name} added to the draft.`);
      form.reset();
    });
  }

  function addLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const url = String(fields.get("url")).trim();
    const label = String(fields.get("label")).trim();
    const kind = fields.get("kind") === "youtube" ? "youtube" : "drive";
    if (!label) { setError("Enter a link label."); return; }
    try {
      const link = new URL(url);
      const hosts = kind === "youtube" ? ["www.youtube.com", "youtu.be"] : ["drive.google.com", "docs.google.com"];
      if (link.protocol !== "https:" || link.username || link.password || link.port || !hosts.includes(link.hostname) || link.href.length > 500) {
        throw new Error();
      }
      setItems((current) => [...current, { kind, label, url: link.href, fileId: null }]);
      setError("");
      setNotice(`${label} added to the draft.`);
      event.currentTarget.reset();
    } catch {
      setError(kind === "youtube" ? "Enter a YouTube HTTPS link up to 500 characters." : "Enter a Google Drive or Google Docs HTTPS link up to 500 characters.");
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void run("save", async () => {
      const { kitId } = await portalRequest<{ kitId: string }>("/api/portal/kit-drafts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          courseCode: initial?.courseCode ?? fields.get("course"),
          academicYear: initial?.academicYear ?? Number(fields.get("year")),
          term: initial?.term ?? Number(fields.get("term")),
          title: fields.get("title"),
          body: fields.get("body"),
          items,
          baseVersionId: initial?.baseVersionId,
          pendingVersionId: initial?.pendingVersionId,
        }),
      });
      router.push(`/portal/kits/${encodeURIComponent(kitId)}`);
    });
  }

  return <>
    <header className={styles.pageHeading}><div>
      <Link href="/portal/kits">All Teaching Kits</Link>
      <h1>{initial ? "Edit Kit Draft" : "New Kit Draft"}</h1>
    </div></header>
    {initial?.reviewNote && <p className={styles.panel}><strong>Review note</strong> {initial.reviewNote}</p>}
    <div className={styles.panel}>
      <form id="kit-draft" onSubmit={save}>
        <fieldset className={`${styles.stack} ${styles.fieldset}`} disabled={pending !== null}>
          {initial ? <p>{initial.courseCode} · {initial.academicYear}–{initial.academicYear + 1} · Term {initial.term}</p> :
            <div className={styles.formGrid}>
              <label className={styles.field}>Course<select name="course" required defaultValue="">
                <option value="">Choose a Course</option>
                {courses.map(({ code, title }) => <option key={code} value={code}>{code} · {title}</option>)}
              </select></label>
              <label className={styles.field}>Academic year begins<input name="year" type="number" min={2000} max={2100} required /></label>
              <label className={styles.field}>Academic Term<select name="term" required defaultValue="">
                <option value="">Choose a term</option>
                {[1, 2, 3, 4].map((term) => <option key={term} value={term}>Term {term}</option>)}
              </select></label>
            </div>}
          <label className={styles.field}>Title<input name="title" maxLength={128} defaultValue={initial?.title} required /></label>
          <label className={styles.field}>Notes<textarea name="body" rows={6} maxLength={20000} defaultValue={initial?.body} /></label>
        </fieldset>
      </form>
    </div>
    <section className={`${styles.panel} ${styles.stack}`} aria-label="Materials">
      <h2>Materials</h2>
      {items.length ? <ul className={styles.stack}>
        {items.map((item, index) => <li key={`${item.fileId ?? item.url}-${index}`}>
          {item.label} · {{ pdf: "PDF", drive: "Google Drive", youtube: "YouTube" }[item.kind]}{" "}
          <button className={styles.secondary} type="button" disabled={pending !== null} aria-label={`Remove ${item.label}`}
            onClick={() => setItems((current) => current.filter((_, position) => index !== position))}>Remove</button>
        </li>)}
      </ul> : <p>No materials added.</p>}
      <form onSubmit={upload}>
        <fieldset className={`${styles.stack} ${styles.fieldset}`} disabled={pending !== null || items.length >= 50}>
          <label className={styles.field}>PDF (up to 5 MiB)<input type="file" name="pdf" accept="application/pdf,.pdf" required /></label>
          <div><button className={styles.secondary}>Add PDF</button></div>
        </fieldset>
      </form>
      <form onSubmit={addLink}>
        <fieldset className={`${styles.stack} ${styles.fieldset}`} disabled={pending !== null || items.length >= 50}>
          <div className={styles.formGrid}>
            <label className={styles.field}>Link type<select name="kind"><option value="drive">Google Drive or Docs</option><option value="youtube">YouTube</option></select></label>
            <label className={styles.field}>Link label<input name="label" maxLength={128} required /></label>
            <label className={styles.field}>Link URL<input name="url" type="url" maxLength={500} required /></label>
          </div>
          <div><button className={styles.secondary}>Add link</button></div>
        </fieldset>
      </form>
    </section>
    <p role="alert">{error}</p>
    <p role="status">{pending === "upload" ? "Uploading PDF…" : pending === "save" ? "Saving Kit Draft…" : notice}</p>
    <div><button form="kit-draft" className={styles.button} disabled={pending !== null || (!initial && !courses.length)}>Save Kit Draft</button></div>
  </>;
}
