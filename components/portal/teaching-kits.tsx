"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { academicTerm, peerId, updatePreview, type Course, type Kit, type KitDraft } from "./model";
import styles from "./portal.module.css";

const allowedLinkHosts = ["drive.google.com", "docs.google.com", "www.youtube.com", "youtu.be"];
export function validMaterialLink(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && allowedLinkHosts.includes(url.hostname);
  } catch { return false; }
}

export function KitDraftDialog({ kit, draft, availableCourses }: {
  kit?: Kit;
  draft?: KitDraft;
  availableCourses: readonly Course[];
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const initial = draft ?? kit;

  useEffect(() => { dialog.current?.showModal(); }, []);
  function close() { router.replace(initial ? `/portal/kits/${initial.id}` : "/portal/kits"); }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const fields = new FormData(event.currentTarget);
    const title = String(fields.get("title")).trim();
    const body = String(fields.get("body")).trim();
    const link = String(fields.get("link")).trim();
    if (!title) { setError("Enter a Teaching Kit title."); return; }
    if (link && !validMaterialLink(link)) { setError("Use an HTTPS link from Google Drive or YouTube."); return; }
    setError("");
    setSaving(true);
    try {
      const file = fields.get("pdf");
      let pdf = initial?.pdf ?? "";
      if (file instanceof File && file.size > 0) {
        if (file.size > 5 * 1024 * 1024 || await file.slice(0, 5).text() !== "%PDF-") {
          setError("Choose a PDF of 5 MiB or less."); return;
        }
        pdf = file.name;
      }
      if (!body && !link && !pdf) { setError("Add notes, a link, or a PDF to the Kit Draft."); return; }
      updatePreview((state) => {
        const course = initial?.course ?? String(fields.get("course"));
        const year = initial?.year ?? Number(fields.get("year"));
        const term = initial?.term ?? Number(fields.get("term"));
        const existingKit = state.kits.find((item) => item.course === course && item.year === year && item.term === term);
        const pending = state.drafts.find((item) => item.course === course && item.year === year && item.term === term && item.author === peerId && item.state === "pending");
        const next: KitDraft = {
          id: existingKit?.id ?? pending?.id ?? initial?.id ?? crypto.randomUUID(),
          course, year, term, title, body, link, pdf, author: peerId, state: "pending", note: "",
          base: pending?.base ?? existingKit?.revision ?? existingKit?.id ?? "",
        };
        return { ...state, drafts: [...state.drafts.filter((item) => item !== pending), next] };
      });
      router.replace("/portal/kits");
    } catch {
      setError("The PDF could not be read. Choose it again.");
    } finally {
      setSaving(false);
    }
  }

  return <dialog className={styles.kitDialog} ref={dialog} aria-labelledby="kit-draft-heading" onClose={close} onCancel={(event) => { event.preventDefault(); close(); }}>
    <header><h2 id="kit-draft-heading">{initial ? "Edit Kit Draft" : "Add a Teaching Kit"}</h2><p>Your Kit Draft goes to an Administrator for review.</p></header>
    <button className={styles.close} type="button" aria-label="Close Kit Draft" onClick={close}>×</button>
    <form className={styles.stack} onSubmit={submit}>
      <label className={styles.field}>Title<input name="title" required maxLength={128} defaultValue={initial?.title} /></label>
      {initial ? <small>{initial.course} · {academicTerm(initial.year, initial.term)}</small> :
        <div className={styles.formGrid}>
          <label className={styles.field}>Course<select name="course" required>{availableCourses.map((course) => <option value={course.code} key={course.code}>{course.code} · {course.title}</option>)}</select></label>
          <label className={styles.field}>Academic year starts<input name="year" required type="number" min={2000} max={2100} defaultValue={2026} /></label>
          <label className={styles.field}>Term<select name="term">{[1, 2, 3, 4].map((term) => <option key={term}>{term}</option>)}</select></label>
        </div>}
      <label className={styles.field}>Teaching notes<textarea name="body" rows={5} maxLength={20000} defaultValue={initial?.body} /></label>
      <label className={styles.field}>Google Drive or YouTube URL<input name="link" type="url" maxLength={500} defaultValue={initial?.link} /></label>
      <label className={`${styles.field} ${styles.attachment}`}>
        <strong>PDF attachment</strong>
        <input name="pdf" type="file" accept="application/pdf,.pdf" />
        <small>{initial?.pdf ? `Selected: ${initial.pdf}. ` : ""}Up to 5 MiB. The local preview keeps the file name.</small>
      </label>
      <p role="alert" className={styles.error}>{error}</p>
      <div className={styles.flex}>
        <button className={styles.secondary} type="button" onClick={close}>Cancel</button>
        <button className={styles.button} disabled={saving}>{saving ? "Checking draft…" : "Submit Kit Draft"}</button>
      </div>
    </form>
  </dialog>;
}
