"use client";

import { catchError, type ErrorInfo } from "next/error";
import { SchedulerHeader, type SchedulerMode } from "./scheduler-header";
import deskStyles from "./adviser-desk.module.css";
import styles from "./scheduler.module.css";

export function SchedulerErrorView({ mode = "sheet", onRetry }: { mode?: SchedulerMode; onRetry: () => void }) {
  return (
    <div className={styles.scheduler}>
      <SchedulerHeader mode={mode} />
      <section className={`${deskStyles.panel} ${styles.errorPanel}`} role="alert">
        <p>The Peer Advising Scheduler couldn&apos;t load Advising Requests. Nothing was changed.</p>
        <div>
          <button type="button" className={deskStyles.primary} onClick={onRetry}>
            Try again
          </button>
        </div>
      </section>
    </div>
  );
}

function SchedulerError({ mode = "sheet" }: { mode?: SchedulerMode }, { retry }: ErrorInfo) {
  return <SchedulerErrorView mode={mode} onRetry={() => retry()} />;
}

export const SchedulerErrorBoundary = catchError(SchedulerError);
