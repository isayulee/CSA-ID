"use client";

import { catchError, type ErrorInfo } from "next/error";
import styles from "./scheduler.module.css";

function SchedulerError(_props: object, { retry }: ErrorInfo) {
  return <div className={styles.scheduler}>
    <header className={styles.heading}><h1>Peer Advising Scheduler</h1></header>
    <div className={styles.error} role="alert">
      <p>The Peer Advising Scheduler couldn&apos;t load Advising Requests. Nothing was changed.</p>
    </div>
    <div><button type="button" className="button" onClick={() => retry()}>Try again</button></div>
  </div>;
}

/** Keeps a failed Scheduler load inside the Portal frame, with a way to try again. */
export const SchedulerErrorBoundary = catchError(SchedulerError);
