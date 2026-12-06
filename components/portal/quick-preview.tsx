"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import styles from "./adviser-desk.module.css";

const icons = {
  home: "m3 10 9-7 9 7v10H3z M9 20v-6h6v6",
  calendar: "M4 6h16v14H4z M8 3v6m8-6v6M4 11h16m-12 4h3m2 0h3",
  tasks: "M4 5h16M4 12h10M4 19h16m-4-8 2 2 3-4",
  book: "M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1v14",
  people: "M4 20v-2a4 4 0 0 1 4-4h3a4 4 0 0 1 4 4v2M16 14a4 4 0 0 1 4 4v2M13 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Zm3-3a3.5 3.5 0 0 1 0 7",
  settings: "M4 7h16M4 17h16M8 4v6m8 4v6",
  profile: "M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM7 17a6 6 0 0 1 10 0",
  moon: "M20.6 14A8.5 8.5 0 0 1 10 3.4 8.5 8.5 0 1 0 20.6 14Z",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  back: "M20 12H5m6-6-6 6 6 6",
  close: "m6 6 12 12M18 6 6 18",
  expand: "M14 4h6v6m0-6-6 6M10 20H4v-6m0 6 6-6",
  file: "M6 3h8l4 4v14H6z M14 3v5h4M9 12h6m-6 4h6",
} as const;

export function Icon({ name }: { name: keyof typeof icons }) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]} /></svg>;
}

export function QuickPreview({ title, close, children, action }: {
  title: string; close: () => void; children: ReactNode; action?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
  }, []);
  return <dialog ref={ref} className={styles.dialog} aria-labelledby={titleId} onClose={close}>
    <header className={styles.dialogBar}>
      <h2 id={titleId}>{title}</h2>
      <div>{action}<button type="button" className={styles.iconButton} aria-label="Close preview" onClick={() => ref.current?.close()}><Icon name="close" /></button></div>
    </header>
    <div className={styles.dialogBody}>{children}</div>
  </dialog>;
}
