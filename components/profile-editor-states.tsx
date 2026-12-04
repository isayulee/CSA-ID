"use client";

import { catchError, type ErrorInfo } from "next/error";
import styles from "./portal/portal.module.css";

function ProfileHeading({ children }: { children: React.ReactNode }) {
  return <header className={styles.pageHeading}><div><h1>Profile</h1>{children}</div></header>;
}

export function ProfileEditorLoading() {
  return <div className={styles.profileEditor}>
    <ProfileHeading><p role="status">Loading your Draft Profile…</p></ProfileHeading>
    <div className={`${styles.profilePanels} ${styles.profileSkeleton}`} aria-hidden="true">
      <div className={styles.profileFields}><span /><span /><span /><span /></div>
      <div className={styles.profilePreview}><span /></div>
    </div>
  </div>;
}

function ProfileEditorError(_props: object, { retry }: ErrorInfo) {
  return <div className={styles.profileEditor}>
    <ProfileHeading><p role="alert">Your Draft Profile couldn&apos;t load. Nothing was changed.</p></ProfileHeading>
    <button className={styles.button} type="button" onClick={() => retry()}>Try again</button>
  </div>;
}

/** Keeps a failed Profile editor load inside the Adviser Desk frame, with a way to try again. */
export const ProfileEditorErrorBoundary = catchError(ProfileEditorError);
