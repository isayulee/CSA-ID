"use client";

import { useRouter } from "next/navigation";
import styles from "./admin.module.css";

export function AdminHeading({ title, lead }: { title: string; lead: string }) {
  return (
    <header className={styles.heading}>
      <h1>{title}</h1>
      <p>{lead}</p>
    </header>
  );
}

export function AdminLoadingSkeleton({ title, lead, status }: { title: string; lead: string; status: string }) {
  return (
    <div className={styles.page}>
      <AdminHeading title={title} lead={lead} />
      <p role="status" className={styles.loadingStatus}>{status}</p>
      <div className={styles.skeletonList} aria-hidden="true">
        {[0, 1].map((item) => (
          <div key={item} className={styles.skeletonCard}>
            <span className={styles.skeletonHeading} />
            <span className={styles.skeletonLine} />
            <span className={styles.skeletonControl} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminLoadError({ title, lead, message }: { title: string; lead: string; message: string }) {
  const router = useRouter();
  return (
    <div className={styles.page}>
      <AdminHeading title={title} lead={lead} />
      <div className={styles.errorPanel}>
        <p role="alert">{message}</p>
        <button type="button" className={styles.secondary} onClick={() => router.refresh()}>Try again</button>
      </div>
    </div>
  );
}
